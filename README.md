# callmeloui.github.io

Personal research hub, empirical artifacts index, writing archive, and printable CV for **Leonard Engmann** — hosted at `https://callmeloui.github.io/`.

Designed as a zero-build static site (`HTML` + `CSS` + `JS` + `site/data.json`) harmonized with the editorial system of [The Dulling Index](https://callmeloui.github.io/dulling-index/).

## Structure

```text
callmeloui.github.io/
├── .github/workflows/
│   ├── pages.yml              # Deploys site/ to GitHub Pages on push to main
│   └── sync-content.yml       # Daily Substack RSS sync -> commits & redeploys on new posts
├── scripts/
│   └── sync_substack.py       # Python 3.12 stdlib-only RSS sync for Substack
└── site/
    ├── index.html             # Strand hub, featured artifact, filterable works, writing, CV
    ├── cv.html                # Printable standalone CV (Print -> Save as PDF)
    ├── styles.css             # Editorial stylesheet + @media print rules
    ├── app.js                 # Zero-dependency renderer
    ├── data.json              # Single source of truth for all content
    └── .nojekyll
```

## Updating Content

Everything on both `index.html` and `cv.html` renders from `site/data.json`:

- **Substack posts**: run `python3 scripts/sync_substack.py` locally (pulls `https://leonardengmann.substack.com/feed` while preserving manual strand tags, language badges, and external articles like *Der Wiarda-Blog*), commit `site/data.json`, and push. *(Note: Substack's Cloudflare WAF returns HTTP 403 to GitHub Actions' Azure IP range, so scheduled polling from GitHub runners is disabled; `.github/workflows/sync-content.yml` supports instant push-based updates via GitHub's manual **Run workflow** form or an IFTTT/Zapier/Make RSS → `repository_dispatch` webhook.)*
- **Publishing an upcoming preprint** (e.g., *Offset, Not Barrier*):
  1. In `site/data.json`, find `"id": "offset-not-barrier"`.
  2. Change `"status"` from `"forthcoming"` to `"published"` and `"status_label"` to `"Preprint · Dec 2026"`.
  3. Add your arXiv URL, code repo, and optional plain-language explainer PDF (e.g. drop the PDF in `site/artifacts/` and link `"./artifacts/offset-not-barrier-explainer.pdf"`) inside `"links"`.
  4. Paste the final `"abstract"` and `"bibtex"`, commit, and push to `main`.
- **Hiding a work-in-progress item**: set `"status": "draft"` on any entry in `"works"` to keep it staged in `data.json` without rendering it live.

## Local Preview

```bash
python3 scripts/sync_substack.py
python3 -m http.server -d site 8000
```

Then open `http://localhost:8000/` (and `http://localhost:8000/cv.html` for the printable CV).
