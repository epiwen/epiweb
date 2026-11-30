/* book-entities.js: what the digitised surveys document, looked up by name.
 *
 * The two Sekino and Tokiwa surveys are the standard photographic record of
 * Chinese monuments, and thirty of their volumes are in the register. Reading
 * their OCR for the run of characters that ends at a classifying word (碑 銘
 * 造像 寺 窟 塔 拓本 and the rest) yields the names each volume treats, and the
 * frame each name sits on. This module puts that beside a record, so a reader
 * looking at an inscription can see which volume photographs it and open that
 * page.
 *
 * WHAT A MATCH IS, AND IS NOT. The index holds names read out of OCR; the
 * catalogue holds titles given by an editor. The two agree often and not
 * always, and deciding that 唐孔子廟堂碑 in a 1939 volume is the same stone as
 * a record's 孔子廟堂碑 is an identity judgement. So nothing here is stored in
 * the data and nothing is asserted: the app matches on the characters, says
 * plainly how each candidate matched, and leaves the judgement to the reader.
 * That is why the panel is headed "candidates" and why `how` is always shown.
 *
 * HOW IT MATCHES. Four ways, in descending confidence:
 *
 *   exact        the two names are the same string
 *   contains     one name contains the other, the shorter being four
 *                characters or more
 *   shares       they share a run of at least five characters
 *                (唐少林寺戒壇銘 against 少林寺戒壇銘記)
 *
 * Candidates come from a four-gram index built once at load, so a lookup costs
 * the query's length rather than the file's size.
 *
 * window.EpiBookIndex:
 *   load()            -> Promise, fetches and indexes book-entities.json once
 *   lookup(title)     -> [match], best first; [] before load() resolves
 *   host(title)       -> the placeholder section, carrying its own title
 *   fill(scope)       -> load, then render into any placeholder inside scope
 *   search(q, kind, limit, handOnly)
 *                     -> plain substring browsing over the names
 *   data()            -> the raw file, for the browser on books.html
 */
(function (w) {
  "use strict";

  var URL_JSON = "book-entities.json?v=2";
  var MIN_GRAM = 4;          // shortest run that may propose a candidate
  var MIN_SHORT = 3;         // shortest whole name kept in the exact short map
  var MIN_SHARE = 5;         // shortest shared run that may be reported as one
  var MAX_SHOW = 10;

  var KIND_LABEL = { i: "inscription", s: "site", r: "rubbing" };
  var HAN = /[㐀-䶿一-鿿豈-﫿]/;

  var state = null;          // {file, grams, byName}
  var pending = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Only Han characters take part in matching: a title's punctuation, Latin and
  // kana say nothing about whether two names are the same stone.
  function han(s) {
    var out = "", i;
    for (i = 0; i < (s || "").length; i++) if (HAN.test(s[i])) out += s[i];
    return out;
  }

  function grams(s, n) {
    var out = [], i;
    for (i = 0; i + n <= s.length; i++) out.push(s.substr(i, n));
    return out;
  }

  // The longest run of characters the two strings share.
  function sharedRun(a, b) {
    var best = 0, i, n;
    for (i = 0; i < a.length; i++) {
      for (n = best + 1; i + n <= a.length; n++) {
        if (b.indexOf(a.substr(i, n)) < 0) break;
        best = n;
      }
    }
    return best;
  }

  // A three-character name produces no four-gram, so the gram index cannot see
  // it at all. That is not a rare case: the catalogue titles real steles 受禪表
  // and 孔羨碑, and forty-one of the hand-read anchors' aliases are short names
  // of exactly that shape (石門頌, 郙閣頌, 婁壽碑 …). They go in a second, exact
  // map, which the lookup consults for a short query and for every three-
  // character run of a long one. Two characters are deliberately not indexed:
  // 孔廟 or 石闕 would pull in half the register.
  function index(file) {
    var g = Object.create(null), byName = Object.create(null),
        short = Object.create(null), i, j, k, n, gs;
    for (i = 0; i < file.entities.length; i++) {
      var e = file.entities[i];
      e._h = han(e.n);
      // A hand-read anchor may carry the names this project uses for the same
      // monument, because the 1821 book's spelling and the catalogue's title
      // need not share a character. All of them are matched against.
      e._hs = [e._h];
      for (n = 0; n < (e.a || []).length; n++) e._hs.push(han(e.a[n]));
      byName[e.n] = e;
      for (n = 0; n < e._hs.length; n++) {
        if (e._hs[n].length >= MIN_SHORT && e._hs[n].length < MIN_GRAM) {
          k = e._hs[n];
          if (!short[k]) short[k] = [];
          if (short[k][short[k].length - 1] !== i) short[k].push(i);
        }
        gs = grams(e._hs[n], MIN_GRAM);
        for (j = 0; j < gs.length; j++) {
          k = gs[j];
          if (!g[k]) g[k] = [];
          if (g[k][g[k].length - 1] !== i) g[k].push(i);
        }
      }
    }
    return { file: file, grams: g, byName: byName, short: short };
  }

  function load() {
    if (state) return Promise.resolve(state);
    if (pending) return pending;
    pending = fetch(URL_JSON, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("book-entities.json: HTTP " + r.status);
        return r.json();
      })
      .then(function (file) { state = index(file); return state; })
      .catch(function (err) {
        // A missing index is not an error the reader needs: the panel simply
        // does not appear, exactly as before this file existed.
        if (w.console) w.console.warn("book index unavailable:", err.message);
        state = index({ volumes: [], entities: [], note: "" });
        return state;
      });
    return pending;
  }

  function volumesOf(e) {
    var vols = state.file.volumes, out = [], i;
    for (i = 0; i < e.v.length; i++) {
      var v = vols[e.v[i][0]];
      if (!v) continue;
      out.push({
        label: v.label, pid: v.pid, citekey: v.citekey,
        series: v.series, vol: v.vol, embed: v.embed,
        unit: v.unit || "frame", source: v.source || "",
        frames: e.v[i][1],
        urls: e.v[i][1].map(function (f) {
          // Each volume carries the shape of its own page URL, because the two
          // libraries number and address their scans differently.
          var t = v.url_template || "https://dl.ndl.go.jp/pid/" + v.pid + "/1/{n}";
          return { frame: f, url: t.replace("{n}", f) };
        })
      });
    }
    return out;
  }

  function lookup(title) {
    if (!state) return [];
    var q = han(title);
    if (q.length < MIN_SHORT) return [];
    var seen = Object.create(null), cand = [], gs = grams(q, MIN_GRAM), i, j, list;
    for (i = 0; i < gs.length; i++) {
      list = state.grams[gs[i]];
      if (!list) continue;
      for (j = 0; j < list.length; j++) if (!seen[list[j]]) { seen[list[j]] = 1; cand.push(list[j]); }
    }
    // Short names and short aliases live outside the gram index, so every run
    // of two or three characters in the query is looked up there as well. The
    // scoring below is unchanged: a candidate found this way still has to be
    // equal to, contain, or be contained in the query to count.
    var sn, slen, sub;
    for (slen = MIN_SHORT; slen < MIN_GRAM; slen++) {
      for (sn = 0; sn + slen <= q.length; sn++) {
        sub = q.substr(sn, slen);
        list = state.short[sub];
        if (!list) continue;
        for (j = 0; j < list.length; j++) if (!seen[list[j]]) { seen[list[j]] = 1; cand.push(list[j]); }
      }
    }
    // An exact title is not necessarily a four-gram candidate of itself when it
    // is shorter, so it is looked up directly as well.
    if (state.byName[title]) {
      var ix = state.file.entities.indexOf(state.byName[title]);
      if (ix >= 0 && !seen[ix]) cand.push(ix);
    }

    var out = [];
    for (i = 0; i < cand.length; i++) {
      var e = state.file.entities[cand[i]], how = "", score = 0, run, j2, s2, via = "";
      for (j2 = 0; j2 < e._hs.length; j2++) {
        s2 = e._hs[j2];
        var h2 = "", sc2 = 0;
        if (s2 === q) { h2 = "exact"; sc2 = 100; }
        else if (s2.indexOf(q) >= 0) { h2 = "the volume’s name contains this title"; sc2 = 70 + q.length; }
        else if (q.indexOf(s2) >= 0) { h2 = "this title contains the volume’s name"; sc2 = 65 + s2.length; }
        else {
          run = sharedRun(q, s2);
          if (run < MIN_SHARE) continue;
          h2 = "share " + run + " characters";
          sc2 = 20 + run * 3;
        }
        if (sc2 > score) { score = sc2; how = h2; via = j2 ? e.a[j2 - 1] : ""; }
      }
      if (!score) continue;
      // Matching through an alias is stated, because the alias is a person's
      // identification rather than something the characters say.
      if (via) how += ", as " + via;
      if (e.src === "anchor") score += 25; // someone opened the leaf and read it
      if (e.h) score += 6;                 // the book heads a section with it
      score += Math.min(e.v.length, 6);
      out.push({
        name: e.n, kind: e.k, kindLabel: KIND_LABEL[e.k] || e.k,
        heading: !!e.h, mentions: e.m, how: how, score: score,
        anchor: e.src === "anchor", en: e.en || "", shows: e.shows || "",
        verified: e.verified || "",
        volumes: volumesOf(e)
      });
    }
    out.sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name); });
    return out;
  }

  // A plain substring search over the names, for browsing rather than matching
  // a record: any query length, and the kind may be narrowed. `handOnly` keeps
  // the leaves someone opened and read, which is the only way to see them as a
  // set: there are few of them, they are the best evidence in the index, and
  // with an empty query they are what comes back.
  function search(q, kind, limit, handOnly) {
    if (!state) return { total: 0, rows: [] };
    var needle = han(q || ""), out = [], i;
    for (i = 0; i < state.file.entities.length; i++) {
      var e = state.file.entities[i];
      if (kind && e.k !== kind) continue;
      if (handOnly && e.src !== "anchor") continue;
      if (needle) {
        // An anchor's aliases are searched too, or a name the catalogue uses
        // would not find the leaf someone read under the book's own spelling.
        var found = false;
        for (var j = 0; j < e._hs.length; j++) {
          if (e._hs[j].indexOf(needle) >= 0) { found = true; break; }
        }
        if (!found) continue;
      }
      out.push(e);
    }
    out.sort(function (a, b) {
      // Hand-read leaves sort in leaf order, because read together they are a
      // volume's table of contents and an alphabet would scramble it. Everything
      // else sorts by how much the index knows about it.
      var aa = a.src === "anchor", ba = b.src === "anchor";
      if (aa && ba) {
        return (a.v[0][0] - b.v[0][0]) || (a.v[0][1][0] - b.v[0][1][0]);
      }
      if (aa !== ba) return aa ? -1 : 1;
      return (b.h - a.h) || (b.v.length - a.v.length) || (b.m - a.m) || a.n.localeCompare(b.n);
    });
    return {
      total: out.length,
      rows: out.slice(0, limit || 50).map(function (e) {
        return { name: e.n, kind: e.k, kindLabel: KIND_LABEL[e.k] || e.k,
                 heading: !!e.h, mentions: e.m, how: "",
                 anchor: e.src === "anchor", en: e.en || "", shows: e.shows || "",
                 verified: e.verified || "", volumes: volumesOf(e) };
      })
    };
  }

  // ---- display ------------------------------------------------------------

  function host(title) {
    var q = han(title || "");
    if (q.length < MIN_SHORT) return "";
    return '<section class="hp-section bx-host" data-title="' + esc(title) + '"></section>';
  }

  function matchHtml(m) {
    var vols = m.volumes.map(function (v) {
      var frames = v.urls.slice(0, 6).map(function (u) {
        return '<a href="' + esc(u.url) + '" target="_blank" rel="noopener">' + u.frame + "</a>";
      }).join(", ");
      var more = v.frames.length > 6 ? " +" + (v.frames.length - 6) : "";
      return '<li><span class="bx-vol">' + esc(v.label) + "</span> " +
             '<span class="bx-frames">' + esc(v.unit) + " " + frames + more + "</span></li>";
    }).join("");
    var badge = m.anchor
      ? '<span class="bx-badge bx-anchor" title="a leaf opened and read by hand on ' +
        esc(m.verified || "") + '">read by hand</span>'
      : (m.heading ? '<span class="bx-badge" title="the book heads a section with this name">heading</span>' : "");
    return '<li class="bx-match">' +
      '<div class="bx-head"><span class="bx-name">' + esc(m.name) + "</span>" +
      (m.en ? '<span class="bx-en">' + esc(m.en) + "</span>" : "") +
      '<span class="bx-kind">' + esc(m.kindLabel) + "</span>" + badge +
      '<span class="bx-how">' + esc(m.how) + "</span></div>" +
      (m.shows ? '<p class="bx-shows">' + esc(m.shows) + "</p>" : "") +
      '<ul class="bx-vols">' + vols + "</ul></li>";
  }

  function render(section) {
    var title = section.getAttribute("data-title") || "";
    var ms = lookup(title);
    if (!ms.length) { section.innerHTML = ""; return; }
    var shown = ms.slice(0, MAX_SHOW);
    var rest = ms.length - shown.length;
    section.innerHTML =
      '<h4 class="hp-st">In the digitised surveys <span class="bx-note">candidates, not identifications</span></h4>' +
      '<ul class="bx-list">' + shown.map(matchHtml).join("") + "</ul>" +
      (rest > 0 ? '<p class="bx-more">' + rest + " further name" + (rest === 1 ? "" : "s") +
                  " share characters with this title.</p>" : "") +
      '<p class="bx-foot">Names read out of the surveys’ OCR and matched on characters alone. ' +
      "Whether a name is this stone is for you to judge.</p>";
  }

  function fill(scope) {
    var hosts = (scope || document).querySelectorAll(".bx-host");
    if (!hosts.length) return Promise.resolve();
    return load().then(function () {
      Array.prototype.forEach.call(hosts, render);
    });
  }

  w.EpiBookIndex = {
    load: load, lookup: lookup, search: search, host: host, fill: fill,
    matchHtml: matchHtml,
    data: function () { return state ? state.file : null; },
    han: han
  };
})(window);
