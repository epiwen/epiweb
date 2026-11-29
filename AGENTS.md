# AGENTS.md: Epiwen app

This repository is the **Epiwen app** (`epiwen/epiweb`): a dependency-free,
client-side platform (HTML / CSS / JavaScript, no build step) for cataloguing
and editing TEI-EpiDoc records of Chinese stone inscriptions. It is deployed on
**GitHub Pages** at **https://epiwen.github.io/epiweb/**.

The three core repositories moved to the **`epiwen` organisation** and two were
renamed in August 2026. The old `pleuston/epiwen` and `pleuston/epiwen-public`
names are dead; two add-on repositories stayed behind under `pleuston`, and they
are listed below.

---

## The three repositories

| | Repo | Visibility | Holds |
| --- | --- | --- | --- |
| **App** | `epiwen/epiweb` (this repo) | public | HTML/CSS/JS, Leaflet, `examples/`, and the bundled workshop corpus under `corpus/` |
| **Data** | `epiwen/epiwen-data` | **private** | `records/`, `authority/`, `biblio/`, `catalog/`, `publication/`, `data/*.json` indices, `collections/stonesutras/` |
| **Public data** | `epiwen/epiwen-data-public` | public | `collections/rubbings/`, `collections/epidoc-cn/`, and `harvest/`: the pipelines and their schema notes |

Formerly `pleuston/epiwen` and `pleuston/epiwen-public` respectively for the
first and third.

### Two tiers of reading, and they are not the same

**The private core is token-only.** The app reads `epiwen-data` through the
**GitHub Contents API with the signed-in user's token**, via the shared client
**`data.js`** (`window.EpiData.fetch / text / json / list`). `OWNER` and `REPO`
come from `localStorage`, defaulting to `epiwen` / `epiwen-data`. There are no
anonymous reads of this repository: a user must sign in (`auth.js`, token at
`localStorage.epiwen_gh_token`) with a token that can read it, or the catalog
comes back empty (404). That was a deliberate choice: keep the data private,
authenticate every read.

**The public corpora are read without a token.** `collections.js` fetches the
`epiwen-data-public` packages over `raw.githubusercontent.com` and adds an
`Authorization` header only when a token happens to exist, so the rubbings and
the EpiDoc-CN corpus load for anyone. The bundled `corpus/` in this repo loads
the same way, which is what makes the app work out of the box in a workshop.

So the old claim that the app performs no anonymous reads and no
`raw.githubusercontent.com` fetches is **no longer true**, and has not been
since the public corpora arrived. It holds for `epiwen-data` alone.

There is **no second copy of the app** and **no `cp` sync step**: the app is
maintained only here.

### Data flow, private core

```
sign in (auth.js) → epiwen_gh_token
   → EpiData.token()  (data.js)
   → Authorization: Bearer <token>
   → GitHub Contents API on epiwen/epiwen-data  → records / authority / biblio / sites / indices
```

Writes (the editor's "Save to GitHub") target `epiwen-data` too: `github.js`
defaults to it, and `login.html` pre-seeds `epiwen_gh_owner = epiwen` and
`epiwen_gh_repo = epiwen-data`.

### Add-on collections

Beyond the core backend, `collections.js` loads further packages, private ones
through the Contents API with the token (no access → 404 → privacy enforced by
GitHub). Layout: `collections/<package>/*.xml` plus an optional
`_package.json`. Open via catalog → Collections….

Three repositories did **not** move to the organisation and still read
`pleuston`:

- `pleuston/epiwen-stonesutras-data` (private), an opt-in collection.
- `pleuston/epiwen-zezhou-data` (private), another one.
- `pleuston/epiwen-workshop` (public), the write target of `workshop.html`,
  which still names `pleuston` in its own code.

`collections.js` can hold **one** private add-on repo at a time, so the
stonesutras and zezhou collections cannot be loaded together.

---

## What belongs here

- **Platform code**: `*.html`, `styles.css`, the app `*.js` (including `data.js`,
  `auth.js`, `collections.js`, `github.js`, `catalog.js`, the editors, `map.js`,
  the browsers), `leaflet/`.
- **Built data files the app reads directly**, copied from a harvest in
  `epiwen-data-public`: `digitised-books.json`, `book-entities.json`,
  `modern-corpora.json`, `premodern.json` and the rest. They are outputs, not
  sources: change the harvester, re-run it, copy the result.
- **The workshop corpus** under `corpus/`, about fifty records loaded without a
  token so the app has something to show before anyone signs in.
- **A few example records** under `examples/`.

## What does NOT belong here

- The research catalog: records, authority files, bibliography, publication,
  the OSGeo atlas. Those live in `epiwen/epiwen-data`, and the public corpora in
  `epiwen/epiwen-data-public`.
- Harvester source. It lives in `epiwen-data-public/harvest/`, with one schema
  note per source under `harvest/schemas/`. Only its JSON output is copied here.

---

## Where a change goes

- **App behaviour / UI / data-reading logic** → here (`epiwen/epiweb`).
  Adding a new data reader? Route it through `EpiData` in `data.js`, and add
  `<script src="data.js"></script>` (after `auth.js`) on any new page that uses
  it. A data file fetched by URL needs a `?v=N` that you bump, because GitHub
  Pages caches it and a stale copy fails silently.
- **Records / authorities / bibliography / site files / indices** →
  `epiwen/epiwen-data` (usually written by the editor; hand-edits are fine, keep
  the XML well-formed and regenerate `data/*.json` if you add or rename records).
- **Public corpora, and anything harvested** → `epiwen/epiwen-data-public`,
  then copy the built JSON here and bump its version.

## Local clones

- `/Users/sassmann/repos/GitHub/epiwen` → remote `epiwen/epiweb` (this app)
- `/Users/sassmann/repos/GitHub/epiwen-data` → remote `epiwen/epiwen-data`
- `/Users/sassmann/repos/GitHub/epiwen-public` → remote `epiwen/epiwen-data-public`

The local directory names are the old ones and do not match the remotes. That is
expected; go by the remote.

## Session orientation

```bash
cd /Users/sassmann/repos/GitHub/epiwen   # the app (remote: epiwen/epiweb)
git log --oneline -5
git status --short
```
