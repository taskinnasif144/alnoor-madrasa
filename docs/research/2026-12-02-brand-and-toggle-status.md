# Research Note: Why the live site still showed "Al-Noor" and the Eng/বাং button did nothing

**Date: 2026-12-02**
**Site:** https://taskinnasif144.github.io/alnoor-madrasa/

## Findings

**1. Local repo state.** The repo had exactly **1 commit** — `7e3e76e` "Initial commit: Al-Noor madrasa website prototype" — on `main`, fully synced with `origin/main`, **no uncommitted changes, no stashes, no other branches** (`git log --oneline -10`, `git status -sb`, `git stash list`, `git log --all --oneline`). No rebrand work existed anywhere locally.

**2. Old brand count.** Case-insensitive `alnoor` matches only email addresses: **11 occurrences in 8 files** (e.g. `contact-us.html:45`, `index.html:360`, `about-us.html:66` — all `info@alnoor.example`). The brand itself is hyphenated: **`Al-Noor` appears 86 times in 10 files** (e.g. `index.html:6` `<title>Al-Noor Madrasa…`, `style.css:2` comment, `main.js:2` comment). A search for `alnoor` without the hyphen undercounts the brand.

**3. Toggle was a stub.** `assets\js\main.js:342-353`: comment `/* --- Language Toggle (visual stub) --- */`; `initLangToggle()` only called `preventDefault()`, removed `.active` from all pills, added it to the clicked one. No DOM/text translation logic existed in `main.js`.

**4. Translation machinery absent (verified).** `data-bn`: **0 matches** repo-wide. `Noto Sans Bengali`: **0 matches** repo-wide (style.css used `var(--body-font)`/`var(--title-font)` only). `Khagatua`/`Jame Masjid`: **0 matches** in HTML.

**5. Deployed bytes matched local exactly.**
- `https://taskinnasif144.github.io/alnoor-madrasa/` — "Al-Noor" ×15, `data-bn` ×0, `Khagatua` ×0.
- `assets/js/main.js?v=2` — 11,393 bytes (local: 11,393); stub at the same lines 342/343; `data-bn` ×0.
- `assets/css/style.css?v=2` — 39,131 bytes (local: 39,131); "Noto Sans Bengali" ×0.

**6. GitHub API.** `GET /repos/taskinnasif144/alnoor-madrasa/commits?per_page=10` → **one commit**: `7e3e76e7494af87864afefa0e0c963ca408b6e14`, 2026-11-05T15:50:21Z. `GET .../branches/main` → same SHA. `GET .../pages/builds` → latest build commit `7e3e76e…`, built 2026-11-05T15:50:55Z. **Deployed commit = latest = initial; zero commits after deploy.**

## Conclusion (root cause chain)

The rebrand and `data-bn` toggle were planned (requirement-grill, 2026-12-02) but **never implemented at investigation time**: the repo contained a single initial commit of the original prototype, a clean working tree, and no translation/font machinery anywhere. The site was deployed from that sole commit (`7e3e76e`) and never rebuilt since. Because `initLangToggle()` only swapped the `.active` class, the Eng/বাং button moved the pill and translated nothing. **No bug, no failed deploy — the site faithfully served the only commit that existed.**

## Update (2026-12-02, same day)

Implemented per the approved plan: full rename to **Khagatua Kendriyo Jame Masjid / খাগাতুয়া কেন্দ্রীয় জামে মসজিদ** across all 8 pages; working Eng/বাং toggle (`data-bn` attributes, Noto Sans Bengali font, `localStorage` persistence, `<html lang>` flip); cache-bust to `?v=3`; regression suite `scripts/verify.ps1`. Verified with `scripts/verify.ps1` (all checks green) plus a headless-browser behavior test, then pushed to GitHub Pages.

## Sources checked

- Local: `git log/status/stash/branch`, `assets/js/main.js:342-353`, `index.html:6,64`, repo-wide regex counts
- Live: `https://taskinnasif144.github.io/alnoor-madrasa/`, `…/assets/js/main.js?v=2`, `…/assets/css/style.css?v=2`
- GitHub API: `commits?per_page=10`, `branches/main`, `pages`, `pages/builds`, repo metadata (`pushed_at` 2026-11-05T15:50:39Z)
