/* cite-resolve.js: turn a bibliographic citation into a link to the page itself.
 *
 * "Chavannes 1909, Pl. XXIV" becomes a link to that plate, and "Chavannes 1910,
 * p. 138" to that page, in two places at once: the Toyo Bunko scan (better
 * quality, link only) and the Internet Archive canvas (embeddable in our own
 * IIIF viewer).
 *
 * Reads digitised-books.json, built by epiwen-public/harvest/books/. No auth
 * and no GitHub round-trip; the file ships with the app.
 *
 * window.EpiCite:
 *   load()                      -> Promise<void>, fetches the register once
 *   work(citekey)               -> the work record, or null
 *   parseLocus(text)            -> {unit, volume, key, from, to, raw} or null
 *   resolve(citekey, locus)     -> see below, or null
 *   volumeLinks(citekey)        -> [{volume, viewer, doi, pages, plates, …}]
 *
 * resolve() returns
 *   { citekey, workTitle, unit, volume, key, label,
 *     tbPageUrl, tbScan, tbViewerUrl, doi,     Toyo Bunko: LINK ONLY
 *     iaCanvasUrl, iaCanvasIndex, iaManifest,  Internet Archive: embeddable
 *     iaPageUrl, iaDetailsUrl, embeddable }
 *
 * RIGHTS. Toyo Bunko's licence confines use to personal use and requires
 * permission for copying (https://dsr.nii.ac.jp/toyobunko/license/). This
 * module therefore never returns a Toyo Bunko image or manifest for embedding.
 * tbPageUrl and tbViewerUrl are links to open, tbViewerUrl in a separate
 * window. Anything handed to Mirador comes from iaManifest or iaCanvasUrl.
 *
 * THE LOCUS GRAMMAR is what the corpus and the volumes actually contain, taken
 * from every distinct <citedRange> in epidoc-cn. A citation there is
 *
 *   <bibl type="modern"><idno type="citekey">Chavannes1910</idno>
 *     <citedRange>fig. 27</citedRange></bibl>
 *
 * and the loci in use are
 *
 *   40                 a page               63-64            a range, EN DASH
 *   8: 72              volume, page         4: 753-754
 *   1: no. 3: 56       volume, item, page   1: fig. 107      volume, figure
 *   1: 46, 47; 2: 4-21 several places       9: 44-45; 67
 *   fig. 27            a figure             Plates 11: 75    a series and volume
 *   Text 11: 72        the parallel series  Culai Shan: 1-17 a named section
 *   4:                 a volume alone
 *   528c-536b          a Taishō register locus, NOT a book page
 *
 * plus the forms the Chavannes volumes print in their own page indexes:
 *
 *   Pl. CLVIII      Mission archéologique, plates across volumes 2 to 5
 *   Pl. CCXIV-A     a foldout photographed in halves
 *   Est. 12         La Sculpture sur Pierre indexes its plates as estampages
 *   Fig. 40 bis     Le T'ai Chan
 *   xlii            front matter, paginated in Roman
 *
 * WHAT IT REFUSES, rather than guessing. A Taishō-style locus (digits with a
 * register letter glued on) is refused instead of being read as page 528. So is
 * a locus qualified by a section name, because "Culai Shan" is not something the
 * register models, and so is a volume with no page. A qualifier naming a series
 * IS read, because the register models those: 支那文化史蹟 has twelve 圖版 and
 * twelve 解說 volumes, so "Plates 11" and "Text 11" are a series and a volume.
 * Several places in one locus resolve to the first, with truncated set. null
 * means the citation renders exactly as it does today.
 *
 * WHY A BARE PAGE OFTEN STILL WORKS. Mission archéologique paginates straight
 * through its two text volumes, V-1 covering 1 to 290 and V-2 291 to 614, so a
 * page number names exactly one volume. resolve() searches the volumes and only
 * refuses when more than one claims the same label.
 */
(function (w) {
  // Versioned, because GitHub Pages serves this file with a long cache and a
  // reader holding yesterday's copy would silently resolve against yesterday's
  // register. Bump it whenever the built file changes.
  var URL_REGISTER = "digitised-books.json?v=2";
  var IIIF_IA = "https://iiif.archive.org/iiif/";

  var reg = null;        // the parsed register
  var pending = null;    // in-flight load, so concurrent callers share one fetch

  function load() {
    if (reg) return Promise.resolve();
    if (pending) return pending;
    pending = fetch(URL_REGISTER)
      .then(function (r) { return r.ok ? r.json() : { works: [] }; })
      .then(function (d) { reg = d && d.works ? d : { works: [] }; })
      .catch(function () { reg = { works: [] }; });
    return pending;
  }

  function work(citekey) {
    if (!reg || !citekey) return null;
    var k = String(citekey).trim();
    for (var i = 0; i < reg.works.length; i++) {
      if (reg.works[i].citekey === k) return reg.works[i];
    }
    return null;
  }

  /* ---- locus parsing ------------------------------------------------------ */

  var ROMAN_ONLY = /^[IVXLCDM]+$/i;

  function romanToInt(s) {
    var m = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }, t = 0, p = 0;
    s = s.toUpperCase();
    for (var i = s.length - 1; i >= 0; i--) {
      var v = m[s[i]] || 0;
      t += v < p ? -v : v;
      if (v > p) p = v;
    }
    return t;
  }

  // The map a unit is looked up in. Keys in those maps are exactly the printed
  // labels as the harvest normalised them: "138", "CLVIII", "CCXIV-A", "40bis".
  var MAP_FOR = {
    page: "page_map", plate: "plate_map", figure: "figure_map", roman: "roman_map"
  };

  // A qualifier naming one of a work’s parallel series. 支那文化史蹟 is twelve
  // 圖版 volumes beside twelve 解說 volumes, and the corpus writes "Plates 11: 75"
  // and "Text 11: 72" for them. The register models that split, so the qualifier
  // is read rather than refused.
  var SERIES_WORD = [
    [/^(?:plates?|pl)$/i, "plates"], [/^(?:圖版|図版)$/, "plates"],
    [/^(?:text|txt)$/i, "text"], [/^(?:解說|解説|評解)$/, "text"],
    // 金石索 is 金索 (bronzes) 1-6 beside 石索 (stone) 1-6, so a volume number
    // alone does not say which book is meant.
    [/^(?:金索|jin)$/i, "jin"], [/^(?:石索|shi)$/i, "shi"]
  ];

  function seriesOf(word) {
    for (var i = 0; i < SERIES_WORD.length; i++) {
      if (SERIES_WORD[i][0].test(word)) return SERIES_WORD[i][1];
    }
    return "";
  }

  // Classify what is left once a volume has been taken off the front.
  function classifyTail(s, volume, raw, truncated, series) {
    function out(unit, key, from, to) {
      // A bare number inside a plate series is a plate, not a page.
      if (series === "plates" && unit === "page") unit = "plate";
      return { unit: unit, volume: volume, key: key, from: from, to: to,
               series: series || "", raw: raw, truncated: !!truncated };
    }

    // plate, including the -A / -B halves of a foldout and "bis"
    var pl = s.match(/^(?:pl|planche|plate|est|taf)\.?\s*([IVXLCDM]+|\d+)\s*(?:-\s*([AB])|\s*(bis))?$/i);
    if (pl) {
      var key = pl[1].toUpperCase();
      if (pl[2]) key += "-" + pl[2].toUpperCase();
      else if (pl[3]) key += "bis";
      var n = /^\d+$/.test(pl[1]) ? +pl[1] : romanToInt(pl[1]);
      return out("plate", key, n, n);
    }

    // figure
    var fig = s.match(/^(?:fig|figs|abb)\.?\s*(\d+)\s*(bis)?$/i);
    if (fig) return out("figure", fig[1] + (fig[2] ? "bis" : ""), +fig[1], +fig[1]);

    // bare Roman: front matter
    if (ROMAN_ONLY.test(s)) return out("roman", s.toUpperCase(), romanToInt(s), romanToInt(s));

    s = s.replace(/^(?:pp?\.|S\.|seite|pages?)\s*/i, "");

    var rng = s.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rng) return out("page", rng[1], +rng[1], +rng[2]);
    var one = s.match(/^(\d+)$/);
    if (one) return out("page", one[1], +one[1], +one[1]);
    return null;
  }

  function parseLocus(text) {
    if (text == null) return null;
    var raw = String(text).trim();
    if (!raw) return null;

    // Normalise the dashes the corpus uses: en dash, em dash, hyphen.
    var s = raw.replace(/[\u2013\u2014]/g, "-").replace(/\s+/g, " ").trim();

    // A Taishō or canonical register locus: digits with a column letter glued
    // on ("528c-536b", "731a11"). Not a book page.
    if (/\d[a-c]\d*\b/.test(s)) return null;

    // A citation may name several places at once ("1: 46, 47; 2: 4-21").
    // Resolve the first and mark the rest as dropped, so the caller can say so.
    var first = s.split(";")[0].split(",")[0].trim();
    var truncated = first !== s;
    s = first;

    // A volume with no locus at all ("4:") names nothing resolvable.
    if (/:\s*$/.test(s)) return null;

    var volume = null, series = "";
    var parts = s.split(":").map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length > 1) {
      var lead = parts[0];
      if (!/^\d+$/.test(lead)) {
        // "Plates 11" names a series and a volume, both of which the register
        // models. "Culai Shan" names a section, which it does not, so that is
        // still refused rather than read as a volume.
        var q = lead.match(/^(\S+)\s*(\d+)$/);
        series = q ? seriesOf(q[1]) : "";
        if (!series) return null;
        volume = +q[2];
      } else {
        volume = +lead;
      }
      // A further item level ("1: no. 3: 56"): the last segment is the locus.
      s = parts[parts.length - 1];
    }

    return classifyTail(s, volume, raw, truncated, series);
  }

  /* ---- Toyo Bunko ---------------------------------------------------------
   * Their printed-label index names every leaf, so a hit here is exact. Their
   * licence covers personal use and requires permission for copying, so nothing
   * of theirs is ever offered for embedding.
   */

  function numeralValue(s) {
    if (/^\d+$/.test(s)) return +s;
    if (ROMAN_ONLY.test(s)) return romanToInt(s);
    return null;
  }

  // Plate numbers are printed in more than one shape, and a citation need not
  // use the volume's. Mission archéologique numbers its last plate CCCCLXXXVIII
  // where a citation may write CDLXXXVIII, and La Sculpture sur Pierre indexes
  // its plates as "Est. 2" where the plate itself reads PLANCHE II. So when the
  // literal key misses, match on the numeral's value.
  function valueLookup(map, key) {
    var want = numeralValue(key);
    if (want == null) return null;
    for (var k in map) {
      if (numeralValue(k) === want) return { scan: map[k], key: k };
    }
    return null;
  }

  // Look the key up in the map for its unit, trying the -A half for a plate
  // cited without one, since a foldout's first half carries the plate number.
  function lookup(vol, unit, key) {
    var map = vol[MAP_FOR[unit]] || {};
    if (map[key] != null) return { scan: map[key], key: key };
    if (unit === "plate" && map[key + "-A"] != null) {
      return { scan: map[key + "-A"], key: key + "-A" };
    }
    if (unit === "plate" || unit === "roman") return valueLookup(map, key);
    return null;
  }

  function pickVolume(wk, loc) {
    if (!wk || !wk.volumes || !wk.volumes.length) return null;
    var i, hit;
    if (loc.volume != null) {
      for (i = 0; i < wk.volumes.length; i++) {
        if (wk.volumes[i].volume === "V-" + loc.volume) {
          hit = lookup(wk.volumes[i], loc.unit, loc.key);
          return hit ? { vol: wk.volumes[i], hit: hit } : null;
        }
      }
      return null;                        // asked for a volume we do not have
    }
    // No volume given: search. Unique claim wins; a contested label is
    // ambiguous and refused.
    var found = [];
    for (i = 0; i < wk.volumes.length; i++) {
      hit = lookup(wk.volumes[i], loc.unit, loc.key);
      if (hit) found.push({ vol: wk.volumes[i], hit: hit });
    }
    return found.length === 1 ? found[0] : null;
  }

  function pad4(n) { return ("000" + n).slice(-4); }

  function toyobunkoSide(wk, loc) {
    var chosen = pickVolume(wk, loc);
    if (!chosen) return null;
    var vol = chosen.vol, hit = chosen.hit, tb = vol.toyobunko || {};
    return {
      source: "toyobunko",
      sourceLabel: "Toyo Bunko",
      kind: "leaf",
      volume: vol.volume,
      series: "",
      key: hit.key,
      exact: true,
      embeddable: false,                  // never, by licence
      pageUrl: tb.page_url_template ? tb.page_url_template.replace("{scan:04d}", pad4(hit.scan)) : null,
      viewerUrl: tb.viewer || null,
      manifest: null,                     // withheld on purpose: not for embedding
      canvasUrl: null,
      canvasIndex: null,
      scan: hit.scan,
      doi: tb.doi || "",
      note: ""
    };
  }

  /* ---- Internet Archive ---------------------------------------------------
   * Embeddable. Its scandata gives printed pages only, and only where the item
   * covers the same span as the volume cited.
   */

  function iaFor(wk, loc) {
    if (!wk.ia_items || !wk.ia_items.length) return null;

    // A work whose IA items name parallel series (金石索: 金索 1-6 beside
    // 石索 1-6) is only addressable when the citation says which series. A bare
    // "4: 753" names a volume of something, and sending it to 金索 4 would be a
    // guess, so it is refused. This is also what keeps a locus belonging to
    // another edition out: the biblio record for 金石索 is a 1963 reprint in
    // four 册 with running pagination, and that is not this book's numbering.
    var split = false, i;
    for (i = 0; i < wk.ia_items.length; i++) if (wk.ia_items[i].series) split = true;
    if (split) {
      if (!loc || !loc.series) return null;
      for (i = 0; i < wk.ia_items.length; i++) {
        var it = wk.ia_items[i];
        if (it.series !== loc.series) continue;
        if (loc.volume != null && String(it.vol) !== String(loc.volume)) continue;
        return { item: it, pageSafe: false };
      }
      return null;
    }

    var safe = wk.volumes.length <= 1 || wk.ia_items.length >= wk.volumes.length;
    for (i = 0; i < wk.ia_items.length; i++) {
      if (wk.ia_items[i].page_map_verified) return { item: wk.ia_items[i], pageSafe: safe };
    }
    return { item: wk.ia_items[0], pageSafe: false };
  }

  function iaSide(wk, loc) {
    var ia = iaFor(wk, loc);
    if (!ia) return null;
    var side = {
      source: "ia",
      sourceLabel: "Internet Archive",
      kind: "volume",
      volume: ia.item.vol || "", series: ia.item.series || "", key: loc.key,
      exact: false,
      embeddable: !!ia.item.embed,
      pageUrl: ia.item.details_url || null,
      viewerUrl: ia.item.details_url || null,
      manifest: ia.item.manifest || null,
      canvasUrl: null, canvasIndex: null, scan: null,
      doi: "",
      note: "the volume, not this page"
    };
    var idx = (ia.pageSafe && loc.unit === "page" && ia.item.page_map)
      ? ia.item.page_map[loc.key] : null;
    if (idx != null) {
      side.exact = true;
      side.kind = "leaf";
      side.canvasIndex = idx;
      side.canvasUrl = IIIF_IA + ia.item.identifier + "$" + idx + "/canvas";
      // Their own reader, deep-linked to the same leaf: /page/n<N> counts the
      // images of the access format, the sequence the manifest's canvases follow.
      side.pageUrl = "https://archive.org/details/" + ia.item.identifier +
                     "/page/n" + idx + "/mode/1up";
      side.note = "";
    }
    return side;
  }

  /* ---- National Diet Library ----------------------------------------------
   * PDM, so embeddable. Canvas labels are frame numbers, and the concordance is
   * the library's own table of contents: section starts only. A page that is a
   * section start is exact; any other page is placed at the nearest preceding
   * section and says which one, because nothing between two anchors is
   * interpolated.
   *
   * A multi-part work is modelled by series plus volume, not by a qualifier in
   * the locus: 支那文化史蹟 is twelve 圖版 volumes and twelve 解說 volumes, so a
   * page goes to the text series and a plate to the plate series, and a citation
   * needs no "Text" or "Plates" in front of it.
   */

  var NDL_SERIES = { page: "text", roman: "text", plate: "plates", figure: "plates" };
  var MAX_SECTION_GAP = 10;   // pages; see frameFor()

  function ndlPick(wk, loc) {
    var items = wk.ndl_items || [];
    if (!items.length) return null;
    var want = loc.series || NDL_SERIES[loc.unit] || "";
    var pool = items.filter(function (i) { return !i.series || i.series === want; });
    if (!pool.length) pool = items;
    if (loc.volume != null) {
      var byVol = pool.filter(function (i) { return String(i.vol) === String(loc.volume); });
      return byVol.length === 1 ? byVol[0] : null;
    }
    return pool.length === 1 ? pool[0] : null;   // otherwise the volume is unknown
  }

  function frameFor(item, loc) {
    if (loc.unit !== "page" || !item.page_map) return null;
    if (item.page_map[loc.key] != null) {
      return { frame: item.page_map[loc.key], exact: true, section: "" };
    }
    // Nearest preceding section start. Never interpolated, always named, and
    // only when it is actually near: across these 30 volumes 93 per cent of the
    // gaps between sections are five pages or less and 97 per cent ten or less,
    // but the worst is 63, and a reader sent sixty pages early is misled rather
    // than helped. Beyond the cap the volume is offered instead.
    var best = null, secs = item.sections || [];
    for (var i = 0; i < secs.length; i++) {
      var s = secs[i];
      if (s.page != null && s.page <= loc.from && (!best || s.page > best.page)) best = s;
    }
    if (!best || loc.from - best.page > MAX_SECTION_GAP) return null;
    return { frame: best.frame, exact: false, section: best.label, sectionPage: best.page };
  }

  function ndlBase(item, loc) {
    return {
      source: "ndl",
      sourceLabel: "National Diet Library",
      volume: item.vol ? "vol. " + item.vol : "",
      series: item.series || "",
      kind: "volume",
      key: loc.key,
      exact: false,
      // A link-only volume is 図書館・個人送信対象: the library serves no
      // manifest for it, so there is nothing to embed and nothing to place a
      // page in. Saying so is the whole of what this side can offer.
      embeddable: !!item.embed,
      restricted: !!item.link_only,
      pageUrl: item.item_url,
      viewerUrl: item.item_url,
      manifest: item.embed ? (item.manifest || null) : null,
      canvasUrl: null, canvasIndex: null, scan: null,
      doi: item.doi || "",
      note: item.link_only
        ? "the volume at the NDL; readable with an NDL account"
        : "the volume, not this page"
    };
  }

  function atFrame(side, item, frame) {
    side.scan = frame;
    side.pageUrl = item.frame_url_template.replace("{frame}", frame);
    side.canvasUrl = item.canvas_url_template.replace("{frame}", frame);
    side.canvasIndex = frame;
    return side;
  }

  // The text volume of the same number, which is where a plate is discussed.
  function textMate(wk, item) {
    var items = wk.ndl_items || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].series === "text" && String(items[i].vol) === String(item.vol)) return items[i];
    }
    return null;
  }

  function ndlSides(wk, loc) {
    var item = ndlPick(wk, loc);
    if (!item) return [];
    var out = [], side = ndlBase(item, loc);

    // Nothing about a link-only volume can be made exact: no manifest, no table
    // of contents, no frames. The volume, and the reader takes it from there.
    if (item.link_only) return [side];

    if (loc.unit === "page" || loc.unit === "roman") {
      var f = frameFor(item, loc);
      if (f) {
        atFrame(side, item, f.frame);
        side.kind = "leaf";
        side.exact = f.exact;
        side.note = f.exact ? ""
          : "nearest section start: " + f.section + ", p. " + f.sectionPage;
      }
      out.push(side);
      return out;
    }

    // A plate. The plate volume cannot be addressed plate by plate, so this
    // side is the volume, and beside it goes the passage in the text volume
    // that discusses this very plate, which the book states outright.
    out.push(side);
    var mate = textMate(wk, item);
    var ref = mate && mate.plate_refs ? mate.plate_refs[loc.key] : null;
    if (ref) {
      var d = ndlBase(mate, loc);
      d.kind = "discussion";
      d.exact = true;          // the text says so; it is not an approximation
      d.sourceLabel = "National Diet Library, text volume";
      atFrame(d, mate, ref.frame);
      d.note = "where this plate is discussed" + (ref.caption ? ": " + ref.caption : "");
      d.caption = ref.caption || "";
      out.push(d);
    }
    return out;
  }

  /* ---- resolve ------------------------------------------------------------ */

  var UNIT_WORD = { page: "p. ", plate: "Pl. ", figure: "Fig. ", roman: "p. " };

  function resolve(citekey, locus) {
    var wk = work(citekey);
    if (!wk) return null;
    var loc = parseLocus(locus);
    if (!loc || !MAP_FOR[loc.unit]) return null;

    var sides = [];
    var tb = toyobunkoSide(wk, loc);
    if (tb) sides.push(tb);
    ndlSides(wk, loc).forEach(function (x) { sides.push(x); });
    // Where a work has another source, the Internet Archive only stands beside a
    // Toyo Bunko hit: on its own it would offer the volume for every citation,
    // which is noise. Where IA is the only source there is nothing else to show,
    // so it stands alone, and what keeps that from being noise is iaFor()'s own
    // refusal of a locus the work's volume scheme cannot interpret.
    var ia, soleSource = !(wk.volumes || []).length && !(wk.ndl_items || []).length;
    if (tb || soleSource) { ia = iaSide(wk, loc); if (ia) sides.push(ia); }
    if (!sides.length) return null;

    var firstNdl = sides.filter(function (x) { return x.source === "ndl"; })[0];
    var vol = tb ? tb.volume.replace("V-", "vol. ")
                 : (firstNdl && firstNdl.volume ? firstNdl.volume : "");
    var many = (wk.volumes && wk.volumes.length > 1) || (wk.ndl_items && wk.ndl_items.length > 1);
    var key = tb ? tb.key : loc.key;

    return {
      citekey: wk.citekey,
      workTitle: wk.work_title,
      unit: loc.unit,
      key: key,
      from: loc.from,
      to: loc.to,
      raw: loc.raw,
      truncated: !!loc.truncated,
      label: (many && vol ? vol + ", " : "") + UNIT_WORD[loc.unit] + key +
             (loc.unit === "page" && loc.to !== loc.from ? "-" + loc.to : ""),
      exact: sides.some(function (s) { return s.exact; }),
      embeddable: sides.some(function (s) { return s.embeddable; }),
      sides: sides
    };
  }

  function volumeLinks(citekey) {
    var wk = work(citekey);
    if (!wk) return [];
    var out = (wk.volumes || []).map(function (v) {
      return {
        source: "toyobunko",
        volume: v.volume,
        canvases: v.canvases,
        doi: v.toyobunko.doi,
        volume_url: v.toyobunko.volume_url,
        viewer: v.toyobunko.viewer,
        pages: Object.keys(v.page_map || {}).length,
        plates: Object.keys(v.plate_map || {}).length,
        figures: Object.keys(v.figure_map || {}).length,
        figureScans: (v.figure_scans || []).length
      };
    });
    return out.concat((wk.ndl_items || []).map(function (i) {
      return {
        source: "ndl",
        volume: (i.series ? i.series + " " : "") + "vol. " + i.vol,
        canvases: i.canvases,
        doi: i.doi,
        volume_url: i.item_url,
        viewer: i.item_url,
        pages: Object.keys(i.page_map || {}).length,
        plates: 0, figures: 0, figureScans: 0
      };
    }));
  }

  w.EpiCite = {
    load: load,
    work: work,
    parseLocus: parseLocus,
    resolve: resolve,
    volumeLinks: volumeLinks
  };
})(window);
