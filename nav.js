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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
