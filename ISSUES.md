# Epiwen: findings catalogue

Weaknesses of this app, each with the evidence that established it and a proposed fix. Written
2026-12-02. **Nothing listed here has been changed**: the catalogue exists so the work can be
decided rather than started, and so that what has already been settled is not rediscovered.

Every number carries the command that produced it. Re-run it rather than trust it: three of the
figures in the first draft of this file were wrong because a grep matched more than it looked
like it matched.

Severity key:

| | meaning |
| --- | --- |
| **defect** | the code does something other than what it says |
| **gap** | something absent that the project needs |
| **dependency** | a reliance on something outside these repositories, undocumented |
| **drift** | documentation and reality have parted |
| **hazard** | a trap that fails silently and will be stepped in again |
| **closed** | found and fixed; kept here with the lesson |
| **declined** | considered and rejected, with the reason |

| id | severity | title |
| --- | --- | --- |
| EPI-001 | defect | `V.OBJECT_TYPES` is assigned twice, and the support list is unreachable |
| EPI-002 | gap | 57 citekeys resolve to no bibliography record, and nothing checks |
| EPI-003 | gap | 177 internal pointers resolve to no `xml:id` |
| EPI-004 | dependency | 555 image references name a store outside these repositories |
| EPI-005 | gap | the controlled vocabulary reaches the rubbing form only, and seven tables reach nothing |
| EPI-006 | gap | vocabulary is code rather than data, beside 4,402 authority records that do the same job |
| EPI-007 | gap | no region model: `<zone>` and `<surface>` are used nowhere |
| EPI-008 | gap | only one private add-on collection can be loaded at a time |
| EPI-009 | gap | three volumes of 金石索 were read through a band too narrow to see every heading |
| EPI-010 | drift | `CLAUDE.md` names directories the data repository does not have |
| EPI-011 | hazard | a changed data file served stale, silently, unless every `?v=` is bumped |
| EPI-012 | closed | a four-gram index cannot see a three-character name |
| EPI-013 | closed | the affine page model, refused twice |
| EPI-014 | declined | render-side pipelines |

---

## EPI-001 defect: `V.OBJECT_TYPES` is assigned twice, and the support list is unreachable

**Evidence**

```bash
grep -nE "V\.(OBJECT_TYPES|COPY)" vocab.js; grep -n "OBJECT_TYPES" *.js | grep -v ^vocab.js
```

`vocab.js` assigns `V.OBJECT_TYPES` at line 34 and again at line 255. The first holds nine
physical support types from the OpenTheso th770 "Type of support" hierarchy: 摩崖, 碑, 石柱/經幢,
洞壁, 石碑, 墓志铭, 摩崖石刻, 刻字景觀, 造像碑. The second replaces the whole name with three
copy types: 拓片, 石印, 珂羅版. In JavaScript the later assignment wins.

**Consequence**

The nine-entry support list cannot be reached by any caller. Nothing looks broken, because the
only consumer, `rubbing-app.js:412`, wants the copy types that the second assignment provides.
The damage is latent: the support list is dead, and the first caller that wants it will silently
get three kinds of reproduction instead.

**Proposed fix**

Rename the line 255 table to `V.COPY_TYPES`, point `rubbing-app.js:412` at it, and leave
`V.OBJECT_TYPES` holding the support list. Two lines. See EPI-006 for why a keyed store cannot
have this failure at all.

**Files**: `vocab.js`, `rubbing-app.js`

---

## EPI-002 gap: 57 citekeys resolve to no bibliography record, and nothing checks

**Evidence**

Measured over the 196 record files in `corpus/` and the data repository's `collections/`, against
the 5,835 records in `biblio/`. The method and the full list are in `REFERENCE-INTEGRITY.md` in
`epiwen/epiwen-data`, which is private because the table names files in the stonesutras
collection.

| | |
| --- | --- |
| `<ref target="citekey">` uses | 4,034 |
| distinct keys | 628 |
| resolve to a record in `biblio/` | 571 |
| **dangle** | **57 keys, 385 citations** |

They are ordinary citekeys of published scholarship: `FS_SJ2000` (32 citations),
`Guangyuan_huangzesi_bwg2004b` (30), `LaiFei2003c` (28), `ZhangZong2003a` (25), `Yang_Hao2006b`
(24) and 52 more.

**Consequence**

Nine percent of the distinct keys the corpus cites point at nothing. `cite-resolve.js` returns
null and the citation renders as plain text, so the failure is invisible: a reader cannot tell a
citation with no digitised copy from a citation with no record at all. And nothing prevents the
next one.

**Proposed fix**

`test/integrity-test.js`, in the shape of the existing `test/cite-resolve-test.js`: walk the
records, classify every `@target` and `@ref`, report the buckets, and exit non-zero on a dangling
reference that is not in a committed baseline. The baseline keeps these 57 from failing the build
on day one while making the fifty-eighth fail. Then stub records for the 57, with every
unverified field **empty and marked `{verify}`**, per the standing rule against inventing
bibliographic data. No guessed years, publishers or ISBNs.

**Files**: new `test/integrity-test.js` and a baseline file; new records in
`epiwen-data/biblio/<letter>/`

---

## EPI-003 gap: 177 internal pointers resolve to no `xml:id`

**Evidence**

Same measurement. `<ptr target="…">` is used 2,210 times. 555 distinct values are image file
names (EPI-004), 63 resolve to one of the 1,132 `xml:id` values the records define, and **177
dangle across 474 uses**.

They are the publication's own apparatus: variant readings (`JSY_1_fewer_1`,
`omit14characters`), named discussions (`HuangAoDiscussion`, `RuanYuanDiscussion`) and section
handles (`shouzhexiang_1`).

**Consequence**

Every one of these is a cross-reference in the edition that leads nowhere. In an edition that is
the point of the apparatus, not a cosmetic defect.

**Proposed fix**

Report, do not repair. Deciding what each anchor should point at is editorial work on the site
files, and a script that guessed would corrupt the apparatus quietly. The integrity test of
EPI-002 should list them in their own bucket, per file, so the editorial pass has a worklist.

**Files**: `test/integrity-test.js` (reporting only)

---

## EPI-004 dependency: 555 image references name a store outside these repositories

**Evidence**

```bash
# the 555 distinct names, and a check against everything present in the three repos
# full method and the per-file table: REFERENCE-INTEGRITY.md in epiwen-data
```

1,642 uses, 555 distinct image file names, across 53 record files. **None** of them exists in
`epiwen/epiweb`, in `epiwen/epiwen-data` or in `epiwen/epiwen-data-public`.

**Consequence**

The stonesutras publication is only fully readable with the image store of the older
installation present. That is a reasonable state of affairs, but it is nowhere written down, so
it reads as breakage and will be investigated again.

**Proposed fix**

Write the dependency down in the collection's own notes, then decide: either the references
resolve to the rubbings collection plus a IIIF base and are rewritten once, or the publication is
documented as requiring that store. Not a code change until that decision is made.

**Files**: documentation first; then possibly `collections.js` and the collection's records

---

## EPI-005 gap: the controlled vocabulary reaches the rubbing form only, and seven tables reach nothing

**Evidence**

```bash
grep -l 'src="vocab.js' *.html          # -> rubbing.html, and nothing else
grep -c "V\." app.js epidoc-cn.js object-app.js rubbing-app.js
for t in MATERIALS SCRIPTS ERAS DYNASTIES SUTRAS LANGS INSCRIPTION_TYPES; do
  grep -l "V\.$t\|VOCAB\.$t" *.js *.html | grep -v ^vocab.js; done
```

`vocab.js` is 368 lines carrying 77 OpenTheso th770 concept URIs. It is loaded by **one** page,
`rubbing.html`, and read by **one** script, `rubbing-app.js` (22 references). `app.js`,
`epidoc-cn.js` and `object-app.js` contain **zero** references to it.

Reachable: `OBJECT_TYPES` (the overwritten copy-type list, see EPI-001), `LICENCES`,
`RUBBING_FORMATS`, `INKING_*`, `AGENT_ROLES`, `TITLE_TYPES`, `PLACE_TYPES`, `MARK_TYPES`,
`PAPER_TYPES`, `RUBBED_OBJECT_TYPES`, `OTHER_COPY_TECHNIQUES`.

Unreachable, defined and read by nothing: **`MATERIALS`, `SCRIPTS`, `LANGS`,
`INSCRIPTION_TYPES`, `SUTRAS`, `DYNASTIES`, `ERAS`**, plus the shadowed support list of EPI-001.

**Consequence**

The EpiDoc editor has no material list, no script list and no era picker: `app.js:472` offers
`notBefore` and `notAfter` as free text inputs. So the reign-era table, which `vocab.js`'s own
header presents as the project's distinguishing feature ("picking an era fills
`@notBefore`/`@notAfter`, and a reign year computes an exact `@when`"), was never wired into the
form it was written for. Dates in the main editor are typed by hand, with nothing to check them
against, in a corpus whose dating is one of its hardest problems.

**Proposed fix**

Decide which it is, because the two answers are different pieces of work. Either the era picker
and the material and script lists belong in the EpiDoc editor, in which case wire `vocab.js` into
`editor.html` and the object and site editors and add the pickers; or they were superseded, in
which case delete the seven unreachable tables so the file stops advertising a feature that does
not exist. Leaving it as it is costs the most: the header documents behaviour no user can find.

**Files**: `vocab.js`, `app.js`, `editor.html`, `object-editor.html`, `site-editor.html`

---

## EPI-006 gap: vocabulary is code rather than data, beside 4,402 authority records that do the same job

**Evidence**

Two mechanisms for the same task. `epiwen-data/authority/` holds 4,402 MADS records, typed,
carrying wikidata, viaf, gnd, dila and cbdb identifiers, indexed as `data/authority-index.json`
(1.0 MB, 4,380 entries), searched by `authority-lookup.js` and browsed through
`authority-browser.js` with `table-view.js`. `vocab.js` holds about twenty tables as hard-coded
JavaScript with `ref` URIs into th770 and AAT, rendered by `vocabularies.html` as static tables.

**Consequence**

A new material, a new reign era or a corrected concept URI is a code change, a commit and a
deploy. The terms cannot be searched, filtered or linked alongside the registers that have the
same shape, and `vocabularies.html` can only ever show what was compiled into the page. EPI-001
is the characteristic failure of this arrangement: two tables under one name, which a keyed store
cannot have.

**Proposed fix**

Move the tables into the data store as records of the same kind as the authorities, keeping the
th770 or AAT URI as the identity link, and build `vocab-index.json` in the shape of
`authority-index.json` so `authority-lookup.js` serves both. Keep the **rules** in code: the era
arithmetic stays JavaScript, only its table becomes data. Render `vocabularies.html` through
`table-view.js` like the other registers. Settle EPI-005 first, since there is no point moving
seven tables that nothing reads.

Watch the load order: `rubbing-app.js:9` takes `window.VOCAB` synchronously at parse time, while
an index arrives asynchronously. Pre-warm on `DOMContentLoaded` as `authority-lookup.js` already
does, or keep a built-in fallback. A form must not render with empty pickers.

**Files**: `vocab.js`, `vocabularies.html`, `rubbing-app.js`, new records and index in
`epiwen-data`

---

## EPI-007 gap: no region model, `<zone>` and `<surface>` are used nowhere

**Evidence**

```bash
grep -rohF "<zone" corpus ../epiwen-data/collections | wc -l      # 0
grep -rohF "<surface" corpus ../epiwen-data/collections | wc -l   # 0
grep -rohF "<graphic" ../epiwen-data/collections | wc -l          # 716
```

**Consequence**

Images are attached to records 716 times, and no part of an image can be pointed at. A glyph, a
column, a damaged passage or a cartouche cannot be tied to the text that discusses it, although
EpiDoc already defines the vocabulary for exactly that: `<facsimile><surface><zone ulx uly lrx
lry>`, referenced from the transcription with `@facs`.

**Proposed fix**

Model first, in the record, so the TEI stays the source of truth and nothing lives in a side
store. Draw with Leaflet, which is already vendored in `leaflet/` and already drives `map.html`
and the viewer: a rectangle on a rubbing is an `L.Rectangle` over the image or IIIF layer, and
rectangles are what glyph crops need. Hold Annotorious back: it earns its place for polygons,
freehand and W3C Web Annotation output, and it would be the first ESM dependency in an app with
no build step.

**Files**: `epidoc-cn.js`, `viewer.html`, `rubbing-app.js`

---

## EPI-008 gap: only one private add-on collection can be loaded at a time

`collections.js` holds a single private add-on repository, so `pleuston/epiwen-stonesutras-data`
and `pleuston/epiwen-zezhou-data` cannot be loaded together. Known, and a fix was already
planned. Recorded here so it is tracked with the rest.

**Files**: `collections.js`

---

## EPI-009 gap: three volumes of 金石索 were read through a band too narrow to see every heading

The hand-read leaf anchors for 石索 二, 三 and 五 were found by fetching only the rightmost 27 %
of each leaf, on the reasoning that an entry's first column is its rightmost. Re-reading 石索 四
across the full width then found six headings that band cannot see: four set horizontally across
the top of a wide plate, one standing in the second column, and the opening leaf, where the
heading sits beside the volume title. Those three volumes may therefore be incomplete. The method
and the measurement are in `harvest/schemas/jinshisuo.md` in `epiwen/epiwen-data-public`.

**Proposed fix**

An OCR-led re-sweep rather than a second blind pass. The NDL's 次世代デジタルライブラリー serves
real OCR for all twelve 卷, and measured against the hand-read anchors it names 22 of 33 in
石索 四 and 13 of 28 in 石索 二. Its positives are therefore leads worth following and its
silence proves nothing, which still makes it far cheaper than re-reading 560 leaves by eye.

**Files**: `epiwen-data-public/harvest/books/ia-anchors.tsv` and its schema note

---

## EPI-010 drift: `CLAUDE.md` names directories the data repository does not have

`CLAUDE.md` describes `epiwen/epiwen-data` as holding `records/`, `authority/`, `biblio/`,
`catalog/`, `publication/`, `data/*.json` and `collections/stonesutras/`. It holds `authority/`,
`biblio/`, `collections/`, `data/` and `examples/`. There is no `records/` and no top-level
`catalog/` or `publication/`; the publication lives inside `collections/stonesutras/`.

**Proposed fix**: correct the description. **Files**: `CLAUDE.md`

---

## EPI-011 hazard: a changed data file served stale, silently, unless every `?v=` is bumped

GitHub Pages caches the built data files and the scripts. A changed `*.json` or `*.js` whose
version parameter was not bumped at **every** fetch site and **every** script tag is served from
cache, and the failure is silent: the page renders with the old data and reports nothing.

Checklist when a built file changes: bump `?v=N` at each `fetch` or `EpiData` call that names it;
bump the `<script src="…?v=N">` on every page that loads the consuming script, not only the page
under test; then confirm in the browser that the network panel shows the new query string and no
404.

---

## EPI-012 closed: a four-gram index cannot see a three-character name

`book-entities.js` indexed four-character runs and rejected any query shorter than four, so 41
three-character aliases (受禪表, 孔羨碑, 石門頌, 郙閣頌, 婁壽碑 and the rest) were unreachable
even though they were in the data. Fixed with a second exact map at `MIN_SHORT = 3`, consulted
for short queries and for every three-character run of a longer one. Two-character keys stay out
deliberately: 孔廟 would match half the register.

**Lesson**: an index whose minimum unit exceeds the shortest real key loses those keys in
silence. Check the length distribution of the keys, not only of the queries.

---

## EPI-013 closed: the affine page model, refused twice

A page or leaf number predicted from the scan index by a linear rule has now been tested twice
and refused twice. First for the NDL text volumes, where it fitted volume 12 perfectly and failed
in ten of twelve. Then for the NDL 金石索 frames, where `leaf = 2·frame − 4` held for all sixteen
clean hits in 石索 四 and held for 8 of 28 in 石索 二, with the error growing to three frames by
the end of the volume because that copy carries frames ours does not.

**Lesson**: a model that fits one volume of a set is not a model. A concordance is harvested from
the library's own index, or read by hand and dated, or not shipped.

---

## EPI-014 declined: render-side pipelines

Assemble first, then transform, is already the arrangement where it matters: `harvest/` assembles
and transforms, the app reads the built JSON, and each pipeline has a schema note beside it. On
the render side, a page that fetches and renders directly is the simpler architecture for an app
with no build step, and reworking it would buy structure at the cost of the property that makes
this app maintainable by one person.

What is genuinely missing is the other direction, and it is worth its own entry when someone
wants it: **a single export path** that can take a selection of records and emit TEI, CSV or RDF,
which this app has no equivalent of. It would also be the natural home for an export into another
system's model, should an outside instance ever matter.
