/* Node test for cite-resolve.js.
 *
 *   node test/cite-resolve-test.js
 *
 * The locus cases are the <citedRange> values that actually occur in
 * epiwen-public/collections/epidoc-cn, not invented ones, plus the plate forms
 * the Chavannes plate volumes print. The resolve cases run against the real
 * digitised-books.json, so this also guards the harvest output: the page and
 * plate maps come from Toyo Bunko's own printed-label index, and if a re-harvest
 * loses them these checks fail.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const register = JSON.parse(fs.readFileSync(path.join(ROOT, "digitised-books.json"), "utf8"));

// cite-resolve.js is browser code: give it a window and a fetch that serves the
// register from disk, then run it.
const win = {};
global.window = win;
global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(register) });
new Function("window", fs.readFileSync(path.join(ROOT, "cite-resolve.js"), "utf8"))(win);
const C = win.EpiCite;

let fail = 0;
function check(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log(`  FAIL ${name}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`); }
  else console.log(`  ok   ${name}`);
}

console.log("parseLocus, on the forms the corpus really contains");
const p = (s) => { const r = C.parseLocus(s); return r && { unit: r.unit, volume: r.volume, key: r.key, from: r.from, to: r.to }; };
check('"40"',            p("40"),            { unit: "page", volume: null, key: "40", from: 40, to: 40 });
check('"63–64" en dash', p("63–64"),         { unit: "page", volume: null, key: "63", from: 63, to: 64 });
check('"8: 72"',         p("8: 72"),         { unit: "page", volume: 8, key: "72", from: 72, to: 72 });
check('"2: 162–163"',    p("2: 162–163"),    { unit: "page", volume: 2, key: "162", from: 162, to: 163 });
check('"1: no. 3: 56"',  p("1: no. 3: 56"),  { unit: "page", volume: 1, key: "56", from: 56, to: 56 });
check('"p. 138"',        p("p. 138"),        { unit: "page", volume: null, key: "138", from: 138, to: 138 });
check('"pp. 12-14"',     p("pp. 12-14"),     { unit: "page", volume: null, key: "12", from: 12, to: 14 });
check('"fig. 27"',       p("fig. 27"),       { unit: "figure", volume: null, key: "27", from: 27, to: 27 });
check('"Fig. 54 bis"',   p("Fig. 54 bis"),   { unit: "figure", volume: null, key: "54bis", from: 54, to: 54 });
check('"Pl. XXIV"',      p("Pl. XXIV"),      { unit: "plate", volume: null, key: "XXIV", from: 24, to: 24 });
check('"Pl. CCXIV-A"',   p("Pl. CCXIV-A"),   { unit: "plate", volume: null, key: "CCXIV-A", from: 214, to: 214 });
check('"Est. 12"',       p("Est. 12"),       { unit: "plate", volume: null, key: "12", from: 12, to: 12 });
check('"pl. 7"',         p("pl. 7"),         { unit: "plate", volume: null, key: "7", from: 7, to: 7 });
check('"xlii" roman',    p("xlii"),          { unit: "roman", volume: null, key: "XLII", from: 42, to: 42 });
check('"1: fig. 107"',   p("1: fig. 107"),   { unit: "figure", volume: 1, key: "107", from: 107, to: 107 });
check('"4: 753–754"',    p("4: 753–754"),    { unit: "page", volume: 4, key: "753", from: 753, to: 754 });
// Several places in one locus: the first resolves, the rest are reported dropped.
check('"1: 46, 47; 2: 4–21" takes the first',
  p("1: 46, 47; 2: 4–21"), { unit: "page", volume: 1, key: "46", from: 46, to: 46 });
check('"1: 46, 47; 2: 4–21" marked truncated',
  C.parseLocus("1: 46, 47; 2: 4–21").truncated, true);
check('"9: 44–45; 67" takes the first range',
  p("9: 44–45; 67"), { unit: "page", volume: 9, key: "44", from: 44, to: 45 });
check('"40" not truncated', C.parseLocus("40").truncated, false);
// Qualifiers that are not volume numbers, and a volume with no page: all refused
// rather than read as a page. Every one of these occurs in the corpus.
// A series qualifier IS read, because the register models the series: 支那文化史蹟
// is twelve 圖版 volumes beside twelve 解說 volumes.
check('"Plates 11: 75" is a plate in the plate series',
  p("Plates 11: 75"), { unit: "plate", volume: 11, key: "75", from: 75, to: 75 });
check('"Plates 11: 75" series', C.parseLocus("Plates 11: 75").series, "plates");
check('"Text 11: 72" series',   C.parseLocus("Text 11: 72").series, "text");
check('"Text 11: 72" is a page',
  p("Text 11: 72"), { unit: "page", volume: 11, key: "72", from: 72, to: 72 });
// A section name is still refused: nothing models it.
check('"Culai Shan: 1–17" refused', C.parseLocus("Culai Shan: 1–17"), null);
check('"4:" refused',               C.parseLocus("4:"),               null);
// A Taishō register locus must be refused, not read as page 528.
check('"528c–536b" refused', C.parseLocus("528c–536b"), null);
check('"731a11" refused',    C.parseLocus("731a11"),    null);
check('empty refused',       C.parseLocus("  "),        null);

console.log("\nresolve, against the real register");
return (async () => {
  await C.load();

  // A small helper: the side from one source, or null.
  const side = (r, src) => (r && r.sides || []).filter((s) => s.source === src)[0] || null;

  // ---- Toyo Bunko, exact by the library's own printed-label index ----------
  // Le T'ai Chan: one volume, both sides verified. The harvest cross-check said
  // printed p.138 is Toyo Bunko scan 154 and IA canvas 151.
  const t = C.resolve("Chavannes1910", "p. 138");
  check("Chavannes1910 p.138 Toyo Bunko scan", side(t, "toyobunko").scan, 154);
  check("Chavannes1910 p.138 Toyo Bunko exact", side(t, "toyobunko").exact, true);
  check("Chavannes1910 p.138 IA canvas index", side(t, "ia").canvasIndex, 151);
  check("Chavannes1910 p.138 IA embeddable",   side(t, "ia").embeddable, true);
  check("Chavannes1910 p.138 page URL",
    /\/page\/0154\.html\.en$/.test(side(t, "toyobunko").pageUrl || ""), true);
  check("Chavannes1910 p.138 canvas URL", side(t, "ia").canvasUrl,
    "https://iiif.archive.org/iiif/letaichanessaide00chav_0$151/canvas");
  check("Chavannes1910 doi", side(t, "toyobunko").doi, "10.20676/00000293");

  const f = C.resolve("Chavannes1910", "fig. 27");
  check("Chavannes1910 fig.27 scan",  side(f, "toyobunko").scan, 117);
  check("Chavannes1910 fig.27 label", f.label, "Fig. 27");

  // Five Toyo Bunko volumes, one bound IA item: no IA canvas, because the
  // volumes' page labels repeat inside that single item.
  const m = C.resolve("Chavannes1909", "2: 300");
  check("Chavannes1909 2:300 volume", side(m, "toyobunko").volume, "V-2");
  check("Chavannes1909 2:300 scan",   side(m, "toyobunko").scan, 24);
  check("Chavannes1909 2:300 IA not exact", side(m, "ia").exact, false);
  check("Chavannes1909 2:300 label",  m.label, "vol. 2, p. 300");

  const b = C.resolve("Chavannes1909", "42");
  check("Chavannes1909 bare p.42 finds V-1", side(b, "toyobunko").volume, "V-1");
  check("Chavannes1909 bare p.42 scan",      side(b, "toyobunko").scan, 56);
  check("Chavannes1909 bare p.10 refused", C.resolve("Chavannes1909", "10"), null);
  check("Chavannes1909 vol 9 refused",     C.resolve("Chavannes1909", "9: 42"), null);
  check("Chavannes1909 3:42 refused",      C.resolve("Chavannes1909", "3: 42"), null);

  const pl = C.resolve("Chavannes1909", "Pl. CLVIII");
  check("Chavannes1909 Pl.CLVIII volume", side(pl, "toyobunko").volume, "V-4");
  check("Chavannes1909 Pl.CLVIII scan",   side(pl, "toyobunko").scan, 9);
  check("Chavannes1909 Pl.CLVIII label",  pl.label, "vol. 4, Pl. CLVIII");
  check("Chavannes1909 pl. 158 is Pl. CLVIII",
    side(C.resolve("Chavannes1909", "pl. 158"), "toyobunko").scan, 9);
  check("Pl. CCCCLXXXVIII resolves",
    side(C.resolve("Chavannes1909", "Pl. CCCCLXXXVIII"), "toyobunko").scan, 375);
  check("Pl. CDLXXXVIII is the same",
    side(C.resolve("Chavannes1909", "Pl. CDLXXXVIII"), "toyobunko").scan, 375);
  check("Chavannes1893 Est. 2 is scan 150",
    side(C.resolve("Chavannes1893", "Est. 2"), "toyobunko").scan, 150);
  check("Chavannes1893 Pl. II is the same scan",
    side(C.resolve("Chavannes1893", "Pl. II"), "toyobunko").scan, 150);

  // ---- National Diet Library ----------------------------------------------
  // 支那文化史蹟: twelve plate volumes and twelve text volumes, all PDM. The
  // corpus cites "Text 11: 72", which is 徂徠山 映佛巖, the Culai Shan cliff the
  // CLS records are about. Verified against the page image: frame 48 carries
  // that section heading and its reference to plates 75 and 76.
  const n = C.resolve("Tokiwa_Sekino1939-1941", "11: 72");
  check("Tokiwa 11:72 has an NDL side", !!side(n, "ndl"), true);
  check("Tokiwa 11:72 is exact",        side(n, "ndl").exact, true);
  check("Tokiwa 11:72 frame",           side(n, "ndl").scan, 48);
  check("Tokiwa 11:72 page URL",        side(n, "ndl").pageUrl,
    "https://dl.ndl.go.jp/pid/1902772/1/48");
  check("Tokiwa 11:72 embeddable",      side(n, "ndl").embeddable, true);
  check("Tokiwa 11:72 doi",             side(n, "ndl").doi, "10.11501/1902772");
  check("Tokiwa 11:72 label",           n.label, "vol. 11, p. 72");
  // A page goes to the text series, a plate to the plate series, so the corpus
  // needs no "Text" or "Plates" qualifier in the locus.
  check("Tokiwa 11:72 picked the text volume",  side(n, "ndl").series, "text");
  // The form the corpus actually writes, resolved end to end.
  const nc = C.resolve("Tokiwa_Sekino1939-1941", "Text 11: 72");
  check("corpus form 'Text 11: 72' resolves", side(nc, "ndl").pageUrl,
    "https://dl.ndl.go.jp/pid/1902772/1/48");
  const ncp = C.resolve("Tokiwa_Sekino1939-1941", "Plates 11: 75");
  check("corpus form 'Plates 11: 75' finds the plate volume",
    side(ncp, "ndl").pageUrl, "https://dl.ndl.go.jp/pid/1902716");
  check("corpus form 'Plates 11: 75' is a plate", ncp.unit, "plate");
  const np = C.resolve("Tokiwa_Sekino1939-1941", "11: Pl. 75");
  check("Tokiwa 11:Pl.75 picked the plate volume", side(np, "ndl").series, "plates");
  // A plate volume cannot be addressed leaf by leaf, so that side is the volume.
  check("Tokiwa 11:Pl.75 is the volume", side(np, "ndl").pageUrl,
    "https://dl.ndl.go.jp/pid/1902716");
  check("Tokiwa 11:Pl.75 volume side is not a leaf", side(np, "ndl").kind, "volume");
  // Beside it, the passage the text volume devotes to that plate. 解說 第十一卷
  // frame 48 carries 徂徠山 映佛巖 and its reference to plates 75 and 76, which was
  // read off the page image, and the table of contents puts p. 72 on the same
  // frame. Two derivations, one answer.
  const disc = (np.sides || []).filter((x) => x.kind === "discussion")[0];
  check("Tokiwa 11:Pl.75 has a discussion side", !!disc, true);
  check("Tokiwa 11:Pl.75 discussion frame", disc && disc.pageUrl,
    "https://dl.ndl.go.jp/pid/1902772/1/48");
  check("Tokiwa 11:Pl.75 discussion is in the text volume", disc && disc.series, "text");
  check("Tokiwa 11:Pl.75 discussion is exact about what it claims",
    disc && disc.exact, true);
  check("Tokiwa 11:Pl.75 discussion carries the caption",
    disc && /\u5f82\u5fa0\u5c71/.test(disc.caption || ""), true);
  check("the discussion frame is the frame the contents give for p. 72",
    disc && disc.scan, side(C.resolve("Tokiwa_Sekino1939-1941", "Text 11: 72"), "ndl").scan);
  // A plate number the volume never mentions gets no discussion side.
  check("an unknown plate has no discussion",
    (C.resolve("Tokiwa_Sekino1939-1941", "Plates 11: 999").sides || [])
      .filter((x) => x.kind === "discussion").length, 0);
  // A page that is not a section start: the nearest preceding section, named.
  const na = C.resolve("Sekino_Tokiwa1925_31", "2: 140");
  check("Sekino 2:140 approximate",  side(na, "ndl").exact, false);
  check("Sekino 2:140 names the section",
    /少室山/.test(side(na, "ndl").note || ""), true);
  check("Sekino 2:140 still lands on a frame",
    /\/1\/\d+$/.test(side(na, "ndl").pageUrl || ""), true);
  // Too far from any section start: the volume, not a misleading frame.
  check("Sekino 2:162 falls back to the volume",
    side(C.resolve("Sekino_Tokiwa1925_31", "2: 162-163"), "ndl").pageUrl,
    "https://dl.ndl.go.jp/pid/966738");
  check("Tokiwa vol 99 refused", C.resolve("Tokiwa_Sekino1939-1941", "99: 1"), null);

  // Single-volume work, both sides.
  const d = C.resolve("Chavannes1902", "p. 10");
  check("Chavannes1902 p.10 resolves",
    !!(side(d, "toyobunko").pageUrl && side(d, "ia").canvasUrl), true);

  check("unknown citekey refused", C.resolve("Nope2020", "40"), null);
  check("absent plate refused",    C.resolve("Chavannes1910", "Pl. XXIV"), null);
  check("Taishō locus refused",    C.resolve("Chavannes1910", "528c–536b"), null);

  console.log("\nrights invariant");
  const all = JSON.stringify(register);
  check("no Toyo Bunko image URL in the register",
    /dsr\.nii\.ac\.jp[^"]*\.(?:jpg|jpeg|png|tiff?)/.test(all), false);
  const anyEmbed = register.works.some((w) => w.volumes.some((v) => v.toyobunko.embed));
  check("no Toyo Bunko volume marked embeddable", anyEmbed, false);
  // No Toyo Bunko side may ever be offered for embedding, and none may carry a
  // manifest, which is the only thing the viewer would take.
  const everyTb = ["Chavannes1910 p. 138", "Chavannes1909 Pl. CLVIII", "Chavannes1893 Est. 2"]
    .map((x) => { const i = x.indexOf(" "); return C.resolve(x.slice(0, i), x.slice(i + 1)); })
    .map((r) => side(r, "toyobunko"));
  check("every Toyo Bunko side refuses embedding",
    everyTb.every((s) => s && s.embeddable === false && s.manifest === null), true);
  // Every manifest that IS offered belongs to a service that permits it.
  const manifests = [t, m, n, np, d].flatMap((r) => (r.sides || []))
    .filter((s) => s.embeddable && s.manifest).map((s) => s.manifest);
  check("embeddable manifests are IA or NDL only",
    manifests.length > 0 && manifests.every((u) => /archive\.org|dl\.ndl\.go\.jp/.test(u)), true);
  // Two NDL tiers reach the register, and each must keep to its own terms: an
  // embeddable volume is PDM, and a link-only volume carries no manifest, which
  // is what stops a closed item's images from ever being requested.
  const ndlAll = register.works.flatMap((w) => w.ndl_items || []);
  const ndlOpen = ndlAll.filter((i) => i.embed);
  const ndlLink = ndlAll.filter((i) => i.link_only);
  check("every embeddable NDL item is PDM",
    ndlOpen.length > 0 && ndlOpen.every((i) => i.access === "PDM"), true);
  check("every NDL item is embeddable or link-only, never both",
    ndlAll.every((i) => !!i.embed !== !!i.link_only), true);
  check("no link-only NDL item carries a manifest",
    ndlLink.every((i) => !i.manifest && !i.canvas_url_template && !i.frame_url_template), true);

  console.log("\nthe restricted tier");
  if (ndlLink.length) {
    const sz = C.resolve("ShodoZenshu1930_32", "5: 12");
    check("a restricted work resolves to its volume", !!sz, true);
    const szs = sz && side(sz, "ndl");
    check("the side is the volume, not a page", szs && szs.kind, "volume");
    check("it is marked restricted", szs && szs.restricted, true);
    check("it offers nothing to embed",
      szs && szs.embeddable === false && szs.manifest === null, true);
    check("it links the item page",
      !!(szs && /dl\.ndl\.go\.jp\/pid\/\d+$/.test(szs.pageUrl)), true);
    check("a volume the set does not have is refused",
      C.resolve("ShodoZenshu1930_32", "99: 1"), null);
  }

  console.log("\n金石索: parallel series, and the edition guard");
  const jsWork = C.work("Jinshisuo");
  if (jsWork) {
    check("twelve volumes registered", (jsWork.ia_items || []).length, 12);
    const shi = C.resolve("Jinshisuo", "石索 5: 12");
    check("石索 5 resolves", !!shi, true);
    check("to the right identifier",
      side(shi, "ia").pageUrl.indexOf("02090584.cn") >= 0, true);
    // Nothing is claimed about the leaf: there is no concordance, so the side is
    // the volume and says so.
    check("as the volume, not the leaf", side(shi, "ia").kind, "volume");
    check("offering nothing exact", side(shi, "ia").exact, false);
    check("shi 5 reads the same",
      side(C.resolve("Jinshisuo", "shi 5: 12"), "ia").pageUrl.indexOf("02090584.cn") >= 0, true);
    check("金索 4 is a different volume",
      side(C.resolve("Jinshisuo", "金索 4: 3"), "ia").pageUrl.indexOf("02090577.cn") >= 0, true);
    check("a volume the set does not have is refused",
      C.resolve("Jinshisuo", "石索 13: 1"), null);
    // The guard. "4: 753-754" is how CLS_1 cites it, in the running pagination
    // of a 1963 four-volume reprint. Volume 4 of THIS edition is 金索 4, a book
    // of bronzes, and page 753 exists in neither. Refusing is the only honest
    // answer: a wrong link would be worse than none.
    check("a bare volume number is refused", C.resolve("Jinshisuo", "4: 753–754"), null);
    check("so is a bare volume", C.resolve("Jinshisuo", "4"), null);
  }

  console.log(fail ? `\n${fail} failure(s)` : "\nall passed");
  process.exit(fail ? 1 : 0);
})();
