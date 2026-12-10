#!/usr/bin/env python3
"""Sync published posts from Leonard Engmann's Substack into site/data.json.

Zero external dependencies (Python 3.12 standard library only).
Tries the Substack RSS feed first (via curl / urllib) and falls back to
Substack's public /api/v1/archive JSON endpoint if RSS is blocked.
Preserves manually curated strand tags, language badges, and external writing items.
"""

from __future__ import annotations

import email.utils
import html
import json
import re
import subprocess
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "site" / "data.json"


def clean_text(raw: str) -> str:
    text = html.unescape(raw or "")
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def infer_strand(title: str, description: str) -> str:
    haystack = f"{title} {description}".lower()
    if any(
        k in haystack
        for k in (
            "moe",
            "mixture-of-experts",
            "expert",
            "routing",
            "interpretability",
            "ablation",
            "relearning",
            "unlearning",
        )
    ):
        return "interp"
    if any(
        k in haystack
        for k in (
            "dulling",
            "throttl",
            "epoch",
            "frontier ai",
            "restraint",
            "foundation ownership",
            "holdback",
            "governance",
            "rsi",
        )
    ):
        return "governance"
    return "policy"


def slug_from_url(url: str) -> str:
    clean = url.rstrip("/")
    slug = clean.rsplit("/", 1)[-1]
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", slug).strip("-") or "substack-post"


def format_dates(dt: datetime | None) -> tuple[str, str]:
    if dt is None:
        dt = datetime.now(timezone.utc)
    dt = dt.astimezone(timezone.utc)
    return dt.strftime("%Y-%m-%d"), dt.strftime("%b %d, %Y").replace(" 0", " ")


def http_get_bytes(url: str, accept: str) -> bytes:
    # Prefer curl when available (HTTP/2 + standard TLS stack); fall back to urllib
    try:
        res = subprocess.run(
            [
                "curl",
                "-fsSL",
                "--max-time",
                "20",
                "-H",
                f"Accept: {accept}",
                "-A",
                "Mozilla/5.0 (compatible; RSSReader/1.0)",
                url,
            ],
            check=True,
            capture_output=True,
        )
        return res.stdout
    except Exception:
        req = urllib.request.Request(
            url,
            headers={
                "Accept": accept,
                "User-Agent": "Mozilla/5.0 (compatible; RSSReader/1.0)",
            },
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.read()


def fetch_rss_posts(feed_url: str) -> tuple[str, list[dict]]:
    xml_bytes = http_get_bytes(
        feed_url, "application/rss+xml, application/xml;q=0.9, */*;q=0.8"
    )
    root = ET.fromstring(xml_bytes)
    channel = root.find("./channel")
    if channel is None:
        raise RuntimeError("Invalid RSS feed: missing <channel>")

    channel_desc = clean_text(channel.findtext("description", ""))
    posts: list[dict] = []

    for item in channel.findall("item"):
        title = clean_text(item.findtext("title", ""))
        link = (item.findtext("link", "") or "").strip()
        desc = clean_text(item.findtext("description", ""))
        pub_raw = (item.findtext("pubDate", "") or "").strip()

        if not title or not link:
            continue

        dt = None
        if pub_raw:
            try:
                dt = email.utils.parsedate_to_datetime(pub_raw)
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
            except Exception:
                dt = None

        iso_date, display_date = format_dates(dt)
        posts.append(
            {
                "id": slug_from_url(link),
                "source": "substack",
                "source_label": "Substack",
                "strand": infer_strand(title, desc),
                "language": "EN",
                "date": iso_date,
                "date_display": display_date,
                "title": title,
                "description": desc,
                "url": link,
            }
        )

    return channel_desc, posts


def fetch_archive_api_posts(feed_url: str) -> tuple[str, list[dict]]:
    parsed = urllib.parse.urlparse(feed_url)
    api_url = f"{parsed.scheme}://{parsed.netloc}/api/v1/archive?sort=new&limit=20"
    raw = http_get_bytes(api_url, "application/json, */*;q=0.8")
    items = json.loads(raw.decode("utf-8"))

    posts: list[dict] = []
    for item in items:
        title = clean_text(item.get("title", ""))
        link = (item.get("canonical_url") or "").strip()
        if not link and item.get("slug"):
            link = f"{parsed.scheme}://{parsed.netloc}/p/{item['slug']}"
        desc = clean_text(item.get("subtitle") or item.get("description") or "")
        if not title or not link:
            continue

        dt = None
        pub_raw = item.get("post_date") or ""
        if pub_raw:
            try:
                dt = datetime.fromisoformat(pub_raw.replace("Z", "+00:00"))
            except Exception:
                dt = None

        iso_date, display_date = format_dates(dt)
        lang = (item.get("language") or "en").upper()[:2]
        posts.append(
            {
                "id": item.get("slug") or slug_from_url(link),
                "source": "substack",
                "source_label": "Substack",
                "strand": infer_strand(title, desc),
                "language": lang,
                "date": iso_date,
                "date_display": display_date,
                "title": title,
                "description": desc,
                "url": link,
            }
        )

    return "", posts


def fetch_substack_posts(feed_url: str) -> tuple[str, list[dict]]:
    errors: list[str] = []
    for label, fn in (("RSS", fetch_rss_posts), ("Archive JSON API", fetch_archive_api_posts)):
        try:
            desc, posts = fn(feed_url)
            if posts:
                print(f"Fetched {len(posts)} post(s) via {label}.")
                return desc, posts
            errors.append(f"{label}: 0 posts returned")
        except Exception as exc:
            errors.append(f"{label}: {exc}")
    raise RuntimeError("All Substack fetch methods failed: " + " | ".join(errors))


def main() -> int:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    feed_url = data.get("meta", {}).get("substack_feed_url")
    if not feed_url:
        print("Error: meta.substack_feed_url missing in site/data.json", file=sys.stderr)
        return 1

    channel_desc, fetched_posts = fetch_substack_posts(feed_url)

    existing_posts = data.get("writing", {}).get("posts", [])
    existing_by_url = {p.get("url", "").rstrip("/"): p for p in existing_posts}
    external_posts = [p for p in existing_posts if p.get("source") != "substack"]

    merged_substack: list[dict] = []
    seen_urls: set[str] = set()

    for post in fetched_posts:
        norm_url = post["url"].rstrip("/")
        seen_urls.add(norm_url)
        prev = existing_by_url.get(norm_url)
        if prev:
            merged = dict(post)
            for keep_key in ("id", "strand", "language", "source_label"):
                if prev.get(keep_key):
                    merged[keep_key] = prev[keep_key]
            merged_substack.append(merged)
        else:
            merged_substack.append(post)

    for prev in existing_posts:
        if prev.get("source") == "substack":
            norm_url = prev.get("url", "").rstrip("/")
            if norm_url not in seen_urls:
                merged_substack.append(prev)

    all_posts = merged_substack + external_posts
    all_posts.sort(key=lambda p: p.get("date", ""), reverse=True)

    data.setdefault("writing", {})["posts"] = all_posts
    if channel_desc and not data["writing"].get("substack_description"):
        data["writing"]["substack_description"] = channel_desc

    now_utc = datetime.now(timezone.utc)
    data.setdefault("meta", {})["substack_synced_at_utc"] = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    data["meta"]["last_updated"] = now_utc.strftime("%B %Y")

    DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Synced {len(fetched_posts)} Substack post(s); total writing entries: {len(all_posts)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
