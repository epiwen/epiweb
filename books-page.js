/* books-page.js: the register of digitised books (books.html).
 *
 * Reads digitised-books.json, the file cite-resolve.js resolves citations
 * against, and shows what is in it: one block per work, one row per volume,
 * with how many printed labels of each kind that volume's own index yielded.
 * A volume with no resolvable page is shown as such rather than hidden, because
 * the gap is the useful fact.
 *
 * The Toyo Bunko column links and opens their viewer in a separate window; the
 * Internet Archive column is the embeddable one. That split is their licences,
 * not a design preference, and the page says so.
 */
(function () {
  "use strict";
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function el(id) { return document.getElementById(id); }
  function n(x) { return (x || 0).toLocaleString(); }
  function count(o) { return o ? Object.keys(o).length : 0; }

  function volRow(v) {
    var tb = v.toyobunko || {};
    var pages = count(v.page_map), plates = count(v.plate_map);
    var figs = count(v.figure_map), roman = count(v.roman_map);
    function cell(k) { return k ? '<td class="num">' + n(k) + "</td>" : '<td class="num bk-zero">–</td>'; }
    return "<tr>" +
      // v.label reads "<work> : vol.N", which the block heading already says.
      "<td>" + esc(v.volume) + "</td>" +
      '<td class="num">' + n(v.canvases) + "</td>" +
      cell(pages) + cell(plates) + cell(figs) + cell(roman) +
      "<td>" +
        (tb.volume_url ? '<a href="' + esc(tb.volume_url) + '" target="_blank" rel="noopener">volume ↗</a>' : "") +
        (tb.viewer ? ' <button class="cit-detach" type="button" data-url="' + esc(tb.viewer) +
          '" data-name="' + esc(v.volume) + '">⧉ viewer</button>' : "") +
        (tb.doi ? '<div class="bk-zero">doi:' + esc(tb.doi) + "</div>" : "") +
      "</td></tr>";
  }

  var SERIES_JA = { text: "解說", plates: "圖版", jin: "金索", shi: "石索" };

  function iaRow(it) {
    var part = it.series ? (SERIES_JA[it.series] || it.series) + " " + it.vol : "";
    return "<tr>" +
      '<td colspan="2">' + (part ? "<strong>" + esc(part) + "</strong> " : "") +
        '<a href="' + esc(it.details_url) + '" target="_blank" rel="noopener">' +
        esc(it.identifier) + " ↗</a></td>" +
      '<td class="num">' + n(count(it.page_map)) + "</td>" +
      '<td colspan="3" class="bk-zero">' +
        (it.page_map_verified ? "page concordance verified against the manifest"
                              : esc(it.page_map_problem || "no usable page concordance")) +
      "</td>" +
      '<td>' + n(it.canvases) + " canvases, embeddable</td></tr>";
  }

  function ndlRow(i) {
    var anchors = count(i.page_map), plates = count(i.plate_refs);
    // A link-only volume has no concordance to report, and saying so plainly is
    // more use than four dashes: the reader needs to know it asks them to sign in.
    if (i.link_only) {
      return "<tr>" +
        "<td>" + esc("vol. " + i.vol) + "</td>" +
        '<td class="num">' + (i.canvases ? n(i.canvases) : '<span class="bk-zero">\u2013</span>') + "</td>" +
        '<td colspan="4" class="bk-zero">no manifest is served, so no page can be linked ' +
        "and nothing is embedded</td>" +
        '<td><a href="' + esc(i.item_url) + '" target="_blank" rel="noopener">item \u2197</a>' +
        '<div class="bk-zero">doi:' + esc(i.doi) + " \u00b7 NDL account</div></td></tr>";
    }
    return "<tr>" +
      "<td>" + esc((i.series ? i.series + " " : "") + "vol. " + i.vol) + "</td>" +
      '<td class="num">' + n(i.canvases) + "</td>" +
      '<td class="num">' + (anchors ? n(anchors) : '<span class="bk-zero">\u2013</span>') + "</td>" +
      '<td class="num">' + (plates ? n(plates) : '<span class="bk-zero">\u2013</span>') + "</td>" +
      '<td colspan="2" class="bk-zero">' +
        (anchors
          ? "section starts, " + n(i.toc_checked_pages) + " cross-checked against the Lab index"
          : i.series === "plates" ? "plate volume: the index names sites, not plate numbers"
          : "this volume\u2019s index carries no printed pages") +
        (plates ? "; " + n(plates) + " plates placed in their discussion" : "") +
      "</td>" +
      '<td><a href="' + esc(i.item_url) + '" target="_blank" rel="noopener">item \u2197</a>' +
        '<div class="bk-zero">doi:' + esc(i.doi) + " \u00b7 " + esc(i.access) + "</div></td></tr>";
  }

  function workBlock(w) {
    var vols = w.volumes || [], ias = w.ia_items || [], ndl = w.ndl_items || [];
    var ndlOpen = ndl.filter(function (i) { return !i.link_only; });
    var ndlLink = ndl.filter(function (i) { return i.link_only; });
    var counts = [];
    if (vols.length) counts.push(vols.length + " Toyo Bunko volume" + (vols.length === 1 ? "" : "s"));
    if (ndlOpen.length) counts.push(ndlOpen.length + " NDL volume" + (ndlOpen.length === 1 ? "" : "s"));
    if (ndlLink.length) counts.push(ndlLink.length + " NDL volume" + (ndlLink.length === 1 ? "" : "s") +
      ", link only");
    if (ias.length) counts.push(ias.length + " Internet Archive item" + (ias.length === 1 ? "" : "s"));
    var head = '<div class="bk-work"><h3 class="bk-wt">' + esc(w.work_title) +
      ' <span class="bk-key">' + esc(w.citekey) + "</span></h3>" +
      '<p class="bk-sub">' + counts.join(" \u00b7 ") + "</p>";
    function band(label) {
      return '<tr><th colspan="7" style="padding-top:.6rem">' + esc(label) + "</th></tr>";
    }
    var table = '<table class="bk-table"><thead><tr>' +
      "<th>Volume</th><th>Scans</th><th>Pages</th><th>Plates</th><th>Figures</th><th>Roman</th><th>Links</th>" +
      "</tr></thead><tbody>" +
      vols.map(volRow).join("") +
      (ndlOpen.length ? band("National Diet Library \u00b7 public domain, embeddable") +
                        ndlOpen.map(ndlRow).join("") : "") +
      (ndlLink.length ? band("National Diet Library \u00b7 \u56f3\u66f8\u9928\u30fb\u500b\u4eba\u9001\u4fe1\u5bfe\u8c61: link only, an NDL account opens it") +
                        ndlLink.map(ndlRow).join("") : "") +
      (ias.length ? band("Internet Archive") + ias.map(iaRow).join("") : "") +
      "</tbody></table>";
    var rights = [];
    if (vols.length) rights.push("Toyo Bunko: links only, personal-use licence.");
    if (ndlOpen.length) rights.push("NDL: Public Domain Mark, embeddable. Page anchors are the " +
      "library\u2019s own table of contents, so a page that is not a section start is placed at " +
      "the nearest section and marked \u2248.");
    if (ndlLink.length) rights.push("NDL \u56f3\u66f8\u9928\u30fb\u500b\u4eba\u9001\u4fe1\u5bfe\u8c61: " +
      "the library serves no manifest, so this is a link to the item page and nothing more. " +
      "It opens for a reader signed in to the NDL.");
    if (ias.length) rights.push("Internet Archive: embeddable.");
    return head + table + '<p class="bk-rights">' + rights.join(" ") + "</p></div>";
  }

  function resolveBox() {
    var k = el("bk-key").value.trim(), l = el("bk-loc").value.trim(), out = el("bk-out");
    if (!k) { out.innerHTML = '<span class="bk-zero">Give a citekey.</span>'; return; }
    var r = window.EpiCite ? window.EpiCite.resolve(k, l) : null;
    if (!r) {
      var known = window.EpiCite && window.EpiCite.work(k);
      out.innerHTML = '<span class="bk-zero">' +
        (known ? "That locus could not be placed in this work. A citation like this renders plain."
               : "No digitised volumes registered for “" + esc(k) + "”.") + "</span>";
      return;
    }
    out.innerHTML = window.EpiCiteView
      ? window.EpiCiteView.html([{ type: "", items: [{ citekey: k, range: l }] }])
      : esc(r.label);
    if (window.EpiCiteView) window.EpiCiteView.wire(out);
  }

  // The entity browser: book-entities.json, searched by name. It is loaded only
  // when someone searches, because it is half a megabyte and the register above
  // does not need it.
  function entityBox() {
    var q = el("bx-q").value.trim(), kind = el("bx-kind").value;
    var headOnly = el("bx-head").checked, handOnly = el("bx-hand").checked;
    var out = el("bx-out");
    if (!window.EpiBookIndex) { out.innerHTML = '<span class="bk-zero">Index unavailable.</span>'; return; }
    out.innerHTML = '<span class="bk-zero">Loading the index\u2026</span>';
    window.EpiBookIndex.load().then(function () {
      var r = window.EpiBookIndex.search(q, kind, 400, handOnly);
      var rows = headOnly ? r.rows.filter(function (m) { return m.heading; }) : r.rows;
      if (!rows.length) {
        out.innerHTML = '<span class="bk-zero">' +
          (handOnly ? "No leaf read by hand matches."
           : r.total ? "No name of that kind matches."
           : "No name matches \u201c" + esc(q) + "\u201d.") +
          "</span>";
        return;
      }
      // The hand-read set is deliberately small and is meant to be read whole,
      // since together it is a volume's table of contents. Cutting it at sixty
      // would defeat that, so only the OCR candidates are capped.
      var shown = rows.slice(0, handOnly ? 400 : 60);
      out.innerHTML = '<p class="bk-sub">' +
        (handOnly ? n(r.total) + (r.total === 1 ? " leaf" : " leaves") + " read by hand"
                  : n(r.total) + " name" + (r.total === 1 ? "" : "s") +
                    " match" + (r.total === 1 ? "es" : "")) +
        (headOnly ? ", " + n(rows.length) + " of them headings" : "") +
        (shown.length < rows.length ? "; showing the first " + shown.length : "") + ".</p>" +
        '<ul class="bx-list">' + shown.map(window.EpiBookIndex.matchHtml).join("") + "</ul>";
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("bk-go").addEventListener("click", resolveBox);
    el("bx-go").addEventListener("click", entityBox);
    el("bx-q").addEventListener("keydown", function (e) { if (e.key === "Enter") entityBox(); });
    el("bx-kind").addEventListener("change", entityBox);
    el("bx-head").addEventListener("change", entityBox);
    el("bx-hand").addEventListener("change", entityBox);
    el("bk-loc").addEventListener("keydown", function (e) { if (e.key === "Enter") resolveBox(); });
    el("bk-key").addEventListener("keydown", function (e) { if (e.key === "Enter") resolveBox(); });

    fetch("digitised-books.json?v=2")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var works = (d && d.works) || [];
        if (!works.length) { el("bk-list").innerHTML = '<p class="catalog-loading">No digitised books registered.</p>'; return; }
        var totals = works.reduce(function (t, w) {
          (w.volumes || []).forEach(function (v) {
            t.pages += count(v.page_map); t.plates += count(v.plate_map); t.figs += count(v.figure_map);
          });
          (w.ndl_items || []).forEach(function (i) { t.anchors += count(i.page_map); });
          return t;
        }, { pages: 0, plates: 0, figs: 0, anchors: 0 });
        el("bk-list").innerHTML =
          '<p class="bk-sub">' + works.length + " works · " + n(totals.pages) + " resolvable pages · " +
          n(totals.plates) + " plates · " + n(totals.figs) + " figures · " +
          n(totals.anchors) + " NDL section anchors · harvested " +
          esc(d.generated || "") + "</p>" +
          works.map(workBlock).join("");
        if (window.EpiCiteView) window.EpiCiteView.wire(el("bk-list"));
      })
      .catch(function () {
        el("bk-list").innerHTML = '<p class="catalog-loading">Could not load digitised-books.json.</p>';
      });
  });
})();
