(function () {
  "use strict";

  // Top navigation: each group is a disclosure button with a list of links.
  // It opens on click or Enter/Space (never on hover alone), reports its state
  // through aria-expanded, and closes on Escape, on an outside click, or when
  // focus leaves it. Once one menu is open, pointing at another group's button
  // switches to that menu, as in a desktop menu bar.

  function init() {
    var groups = Array.from(document.querySelectorAll(".nav-group"));
    var seq = 0;

    function buttonOf(group) { return group.querySelector(".nav-group-btn"); }

    function setOpen(group, open) {
      group.classList.toggle("open", open);
      var btn = buttonOf(group);
      if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function closeAll(except) {
      groups.forEach(function (g) { if (g !== except) setOpen(g, false); });
    }

    function anyOpen() {
      return groups.some(function (g) { return g.classList.contains("open"); });
    }

    groups.forEach(function (group) {
      var btn = buttonOf(group);
      var menu = group.querySelector(".nav-group-dropdown");
      if (!btn) return;

      btn.setAttribute("type", "button");
      if (menu) {
        if (!menu.id) menu.id = "nav-menu-" + (++seq);
        btn.setAttribute("aria-controls", menu.id);
      }
      setOpen(group, false);

      // Mark the button of the group holding the current page, and the link itself.
      var active = group.querySelector(".sitenav-link.active");
      if (active) {
        btn.classList.add("has-active");
        active.setAttribute("aria-current", "page");
      }

      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var isOpen = group.classList.contains("open");
        closeAll(group);
        setOpen(group, !isOpen);
      });

      btn.addEventListener("mouseenter", function () {
        if (anyOpen() && !group.classList.contains("open")) {
          closeAll(group);
          setOpen(group, true);
        }
      });

      // Close when keyboard focus moves to an element outside the group. A null
      // relatedTarget (Safari does not focus a clicked link) is left to the
      // outside-click handler, or the menu would close before the click lands.
      group.addEventListener("focusout", function (e) {
        if (e.relatedTarget && !group.contains(e.relatedTarget)) setOpen(group, false);
      });
    });

    document.addEventListener("click", function () { closeAll(null); });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var open = groups.filter(function (g) { return g.classList.contains("open"); })[0];
      if (!open) return;
      var hadFocus = open.contains(document.activeElement);
      setOpen(open, false);
      if (hadFocus) buttonOf(open).focus();
    });
  }

  // Page band: on the list-and-detail pages (.about-layout) the list's own
  // heading moves into a dark band above the page, as on the catalogue. The
  // heading is moved, not copied, so it is announced once, and it becomes the
  // page's h1. The band's small line names the menu the page belongs to.
  var ZH = {
    Sites: "遺址", Persons: "人物", Places: "地點", Institutions: "機構",
    Bibliography: "書目", Authorities: "規範", Glyphs: "字形", Characters: "文字",
    Ontology: "本體", Graph: "關係圖", Bookmarks: "書籤", Favorites: "收藏",
    Epigraphers: "金石學家", Vocabularies: "詞表"
  };
  function pageBand() {
    if (document.querySelector(".cat-band")) return;
    var layout = document.querySelector(".about-layout");
    var h2 = layout && layout.querySelector(".catalog-head h2");
    if (!h2) { collectionBand() || textBand(); return; }
    var band = document.createElement("div");
    band.className = "cat-band";
    var groupBtn = document.querySelector(".nav-group-btn.has-active");
    if (groupBtn) {
      var eyebrow = document.createElement("p");
      eyebrow.className = "cat-band-eyebrow";
      eyebrow.textContent = groupBtn.textContent.trim();
      band.appendChild(eyebrow);
    }
    var h1 = document.createElement("h1");
    h1.className = "cat-band-title cat-band-title-solo";
    while (h2.firstChild) h1.appendChild(h2.firstChild);
    var word = (h1.firstChild && h1.firstChild.nodeType === 3) ? h1.firstChild.nodeValue.trim().split(/\s+/)[0] : "";
    if (ZH[word]) {
      var cn = document.createElement("span");
      cn.className = "cn"; cn.lang = "zh-Hant"; cn.textContent = ZH[word];
      h1.insertBefore(cn, h1.firstChild.nextSibling);
    }
    band.appendChild(h1);
    h2.parentNode.removeChild(h2);
    var before = document.getElementById("collections-bar") || layout;
    before.parentNode.insertBefore(band, before);
  }

  // The database overview pages (a sidebar and .coll-main) already have an
  // h1 that changes with the selection. They get the band too, titled from
  // the document title, as a paragraph so the page keeps a single h1.
  function collectionBand() {
    var main = document.querySelector(".coll-main");
    if (!main) return false;
    var shell = main.parentNode;
    var parts = document.title.split(" · ");
    var band = document.createElement("div");
    band.className = "cat-band";
    var groupBtn = document.querySelector(".nav-group-btn.has-active") || document.querySelector(".nav-group-btn");
    if (groupBtn) {
      var eyebrow = document.createElement("p");
      eyebrow.className = "cat-band-eyebrow";
      eyebrow.textContent = groupBtn.textContent.trim();
      band.appendChild(eyebrow);
    }
    var title = document.createElement("p");
    title.className = "cat-band-title cat-band-title-solo";
    title.textContent = parts[parts.length - 1];
    band.appendChild(title);
    shell.parentNode.insertBefore(band, shell);
    return true;
  }

  // Text and overview pages (about, contribute, books, issues, changelog,
  // harvest): their first h1 moves into the band.
  function textBand() {
    var main = document.querySelector("main.docs-pane, main.bk-main, main.issues-main, main.logs-main, main.hv-main");
    var h = main && main.querySelector("h1");
    if (!h) return false;
    var band = document.createElement("div");
    band.className = "cat-band";
    var groupBtn = document.querySelector(".nav-group-btn.has-active");
    if (groupBtn) {
      var eyebrow = document.createElement("p");
      eyebrow.className = "cat-band-eyebrow";
      eyebrow.textContent = groupBtn.textContent.trim();
      band.appendChild(eyebrow);
    }
    h.classList.add("cat-band-title", "cat-band-title-solo");
    band.appendChild(h);
    main.parentNode.insertBefore(band, main);
    return true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { init(); pageBand(); });
  } else {
    init(); pageBand();
  }
})();
