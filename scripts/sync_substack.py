#!/usr/bin/env python3
"""Sync published posts from Leonard Engmann's Substack RSS feed into site/data.json.

Zero external dependencies (Python 3.12 standard library only).
Preserves manually curated strand tags, language badges, and external writing items.
"""

from __future__ import annotations

import email.utils
import html
import json
import re
import sys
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
    if any(k in haystack for k in ("moe", "mixture-of-experts", "expert", "routing", "interpretability", "ablation", "relearning", "unlearning")):
        return "interp"
    if any(k in haystack for k in ("dulling", "throttl", "epoch", "frontier ai", "restraint", "foundation ownership", "holdback", "governance")):
        return "governance"
    return "policy"


def slug_from_url(url: str) -> str:
    clean = url.rstrip("/")
    slug = clean.rsplit("/", 1)[-1]
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", slug).strip("-") or "substack-post"


def fetch_rss_posts(feed_url: str) -> tuple[str, list[dict]]:
    req = urllib.request.Request(
        feed_url,
        headers={
            "User-Agent": "callmeloui.github.io-rss-sync/1.0 (+https://callmeloui.github.io)"
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        xml_bytes = resp.read()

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
                dt = dt.astimezone(timezone.utc)
            except Exception:
                dt = None

        iso_date = dt.strftime("%Y-%m-%d") if dt else datetime.now(timezone.utc).strftime("%Y-%m-%d")
        display_date = dt.strftime("%b %d, %Y").replace(" 0", " ") if dt else iso_date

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


def main() -> int:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    feed_url = data.get("meta", {}).get("substack_feed_url")
    if not feed_url:
        print("Error: meta.substack_feed_url missing in site/data.json", file=sys.stderr)
        return 1

    channel_desc, fetched_posts = fetch_rss_posts(feed_url)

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
            # Preserve manual curation (strand, language, source_label) while refreshing title/desc/date
            merged = dict(post)
            for keep_key in ("id", "strand", "language", "source_label"):
                if prev.get(keep_key):
                    merged[keep_key] = prev[keep_key]
            merged_substack.append(merged)
        else:
            merged_substack.append(post)

    # Keep any manually listed older Substack posts no longer in the RSS window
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
