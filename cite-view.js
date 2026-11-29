/* cite-view.js: render a record's citations of printed scholarship, with the
 * resolved page beside each one.
 *
 * Reads the markup the corpus actually uses,
 *
 *   <div type="bibliography">
 *     <listBibl type="transcription">
 *       <bibl type="modern">
 *         <idno type="citekey">Chavannes1910</idno>
 *         <citedRange>fig. 27</citedRange>
 *       </bibl>
 *
 * and hands each citekey plus locus to cite-resolve.js. Where that places the
 * citation in a digitised volume the reader gets three ways in; where it cannot,
 * the citation keeps its citekey and locus alone, which is how every one of them
 * read before this existed. Nothing is ever guessed.
 *
 * The three ways in follow the rights split, which is the whole reason this is
 * not one button:
 *
 *   the page at Toyo Bunko   a link. Their licence covers personal use and
 *                            requires permission for copying, so their images
 *                            are never pulled into our viewer.
 *   their own viewer         opened in a separate window, which is navigation.
 *   the Internet Archive     a link to the leaf, and, because IA permits it,
 *                            the one thing that may go on the comparison bar.
 *
 * window.EpiCiteView:
 *   groupsFrom(scope)   -> [{type, items[]}] read out of a <div type="bibliography">
 *   host(groups)        -> the preview section, with the groups carried in it
 *   fill(view)          -> render inside that section and wire its buttons
 *   setCompare({has, toggle})  -> let the compare button reach the page's bar
 *
 * host() plus fill() exists so a preview builder can stay synchronous: the
 * markup carries its own data, and this module is the only thing that has to
 * know whether digitised-books.json has arrived yet.
 */
(function (w) {
  "use strict";
  var NS = "http://www.tei-c.org/ns/1.0";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function qns(node, tag) { return Array.prototype.slice.call(node.getElementsByTagNameNS(NS, tag)); }
  function first(node, tag) { return node.getElementsByTagNameNS(NS, tag)[0] || null; }
  function txt(el) { return el ? el.textContent.trim() : ""; }

  // digitised-books.json is a static file in the app, fetched once. Until it
  // lands the citations render plain and are repainted after.
  var loaded = false;
  var ready = (w.EpiCite ? w.EpiCite.load() : Promise.resolve())
    .then(function () { loaded = true; })
    .catch(function () { loaded = true; });

  var compare = null;   // {has(manifest), toggle(manifest)}, set by the page

  var GROUP_LABEL = {
    transcription: "Transcriptions", illustration: "Illustrations",
    discussion: "Discussion", edition: "Editions", translation: "Translations"
  };

  /* ---- reading the markup ------------------------------------------------ */

  function items(listBibl) {
    var out = [];
    qns(listBibl, "bibl").forEach(function (b) {
      if (b.parentNode !== listBibl) return;
      if (b.getAttribute("type") === "canonical") return;   // CBETA / Taishō ids
      var key = "";
      qns(b, "idno").forEach(function (i) {
        if (!key && i.getAttribute("type") === "citekey") key = txt(i);
      });
      // <citedRange unit="plate">CLVIII</citedRange>, and the @from/@to form,
      // are the shape new records use. Normalise them into the same string the
      // older bare loci are written in, so there is one parser and not two.
      var rangeEl = first(b, "citedRange");
      var range = txt(rangeEl), locus = range;
      if (rangeEl) {
        var unit = rangeEl.getAttribute("unit") || "";
        var from = rangeEl.getAttribute("from") || "", to = rangeEl.getAttribute("to") || "";
        if (from) { locus = to && to !== from ? from + "-" + to : from; if (!range) range = locus; }
        // The unit word goes in front of the locus, but AFTER any volume:
        // "11: 75" with unit plate becomes "11: Pl. 75", which the parser reads
        // as volume 11, plate 75.
        if (unit === "plate" || unit === "figure") {
          var word = unit === "plate" ? "Pl. " : "fig. ";
          var c = locus.lastIndexOf(":");
          locus = c >= 0 ? locus.slice(0, c + 1) + " " + word + locus.slice(c + 1).trim()
                         : word + locus;
        }
      }
      if (!key && !range) {
        var t = txt(b);                      // a bibl in some other shape
        if (t) out.push({ text: t });
        return;
      }
      out.push({ citekey: key, range: range, locus: locus,
                 note: txt(first(b, "note")), kind: b.getAttribute("type") || "" });
    });
    return out;
  }

  function groupsFrom(scope) {
    var groups = [];
    if (!scope) return groups;
    qns(scope, "listBibl").forEach(function (lb) {
      var ty = lb.getAttribute("type") || "";
      if (ty === "canonical") return;
      var its = items(lb);
      if (its.length) groups.push({ type: ty, items: its });
    });
    return groups;
  }

  /* ---- rendering --------------------------------------------------------- */

  // One chip per place the citation was found. cite-resolve.js decides what
  // those places are and whether each is exact; this only draws them, and it
  // never hides an approximation behind a plain link.
  var SOURCE_SHORT = { toyobunko: "Toyo Bunko", ia: "Internet Archive", ndl: "NDL" };

  // What a chip says depends on what it points at. A plate in an NDL volume
  // cannot be addressed leaf by leaf, but the text volume states which plates
  // show what, so the second chip is that passage: precise about something
  // else, and it says so rather than passing for the plate itself.
  function chipLabel(s) {
    var name = SOURCE_SHORT[s.source] || s.source;
    // A restricted volume says so on the chip rather than in a tooltip: the
    // reader should know before clicking that it asks them to sign in.
    if (s.restricted) return name + " \u00b7 sign-in";
    if (s.kind === "discussion") return name + " \u00b7 discussion";
    if (s.kind === "volume") return name + " \u00b7 volume";
    return name + (s.exact ? "" : " \u2248");
  }

  function sideHtml(r, s) {
    var out = [];
    var where = s.kind === "leaf" && s.exact && s.scan ? " \u00b7 scan " + s.scan : "";
    var title = r.workTitle + ", " + r.label + " \u00b7 " + s.sourceLabel + where +
                (s.note ? " \u00b7 " + s.note : "");
    if (s.pageUrl) {
      out.push('<a class="cit-go' + (s.kind === "leaf" && s.exact ? "" : " cit-approx") +
        '" href="' + esc(s.pageUrl) + '" target="_blank" rel="noopener" title="' + esc(title) +
        '">' + esc(chipLabel(s)) + " \u2197</a>");
    }
    if (s.source === "toyobunko" && s.viewerUrl) {
      out.push('<button class="cit-detach" type="button" data-url="' + esc(s.viewerUrl) +
        '" data-name="' + esc(r.citekey + "-" + (s.volume || "1")) +
        '" title="Toyo Bunko\u2019s own high-resolution viewer, in a separate window">\u29c9</button>');
    }
    if (s.embeddable && s.manifest && compare) {
      out.push('<button class="cit-compare" type="button" data-manifest="' + esc(s.manifest) +
        '">' + (compare.has(s.manifest) ? "\u2713" : "\u2295") + "</button>");
    }
    return out.join(" ");
  }

  function controls(r) {
    if (!r || !r.sides || !r.sides.length) return "";
    var chips = r.sides.map(function (s) { return sideHtml(r, s); }).filter(Boolean);
    if (!chips.length) return "";
    // The approximation marker rides on the chip it belongs to, so there is no
    // second one here: one citation, one statement about how exact it is.
    return '<span class="cit-res"><span class="cit-label">' + esc(r.label) + "</span>" +
      chips.join(' <span class="cit-sep">·</span> ') +
      (r.truncated ? ' <span class="cit-more">first of several places cited</span>' : "") +
      "</span>";
  }

  function html(groups) {
    if (!groups || !groups.length) return "";
    return groups.map(function (g) {
      // An untyped listBibl gets no heading: there is nothing to call it.
      var head = GROUP_LABEL[g.type] ||
        (g.type ? g.type.charAt(0).toUpperCase() + g.type.slice(1) : "");
      return '<div class="cit-group">' +
        (head ? '<h5 class="cit-gh">' + esc(head) + "</h5>" : "") + '<ul class="cit-list">' +
        g.items.map(function (it) {
          if (it.text) return '<li class="cit">' + esc(it.text) + "</li>";
          var r = w.EpiCite ? w.EpiCite.resolve(it.citekey, it.locus || it.range) : null;
          return '<li class="cit">' +
            '<a class="cit-key" href="bibliography.html?q=' +
              encodeURIComponent(it.citekey || "") + '">' + esc(it.citekey) + "</a>" +
            (it.range ? ' <span class="cit-range">' + esc(it.range) + "</span>" : "") +
            (it.note ? ' <span class="cit-note">' + esc(it.note) + "</span>" : "") +
            controls(r) + "</li>";
        }).join("") + "</ul></div>";
    }).join("");
  }

  function host(groups) {
    if (!groups || !groups.length) return "";
    return '<section class="hp-section"><h4 class="hp-st">Bibliography</h4>' +
           '<div class="hp-bibl-host" data-groups="' + esc(JSON.stringify(groups)) + '"></div></section>';
  }

  function wire(hostEl) {
    Array.prototype.forEach.call(hostEl.querySelectorAll(".cit-detach"), function (b) {
      b.addEventListener("click", function () {
        var url = b.getAttribute("data-url");
        if (w.EpiFavorites && w.EpiFavorites.detachExternal) {
          w.EpiFavorites.detachExternal(url, b.getAttribute("data-name"));
        } else {
          w.open(url, "_blank", "noopener");
        }
      });
    });
    Array.prototype.forEach.call(hostEl.querySelectorAll(".cit-compare"), function (b) {
      b.addEventListener("click", function () {
        if (!compare) return;
        var m = b.getAttribute("data-manifest");
        compare.toggle(m);
        var on = compare.has(m);
        b.textContent = on ? "✓ in comparison" : "⊕ compare";
        b.classList.toggle("on", on);
      });
    });
  }

  function fill(view) {
    if (!view) return;
    var hostEl = view.querySelector(".hp-bibl-host");
    if (!hostEl) return;
    var groups;
    try { groups = JSON.parse(hostEl.getAttribute("data-groups") || "[]"); }
    catch (e) { return; }
    function paint() { hostEl.innerHTML = html(groups); wire(hostEl); }
    paint();
    if (!loaded) ready.then(function () { if (hostEl.parentNode) paint(); });
  }

  w.EpiCiteView = {
    groupsFrom: groupsFrom,
    host: host,
    html: html,
    fill: fill,
    wire: wire,
    setCompare: function (api) { compare = api || null; }
  };
})(window);
