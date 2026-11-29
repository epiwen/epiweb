/* favorites.js — personal saved rubbing comparisons.
 *
 * A "favorite" is a named set of IIIF manifests (a comparison) the user wants to
 * keep and re-open in the IIIF viewer. Stored per-browser in localStorage
 * (key "epiwen_favorites"); no server round-trip. Shared by catalog.js (the
 * compare bar), viewer.html (the Save button), and favorites.html (the page).
 *
 * window.EpiFavorites:
 *   list()                       -> [{id, name, manifests[], titles[], created}]
 *   save(name, manifests, titles)-> the saved favorite (newest first), or null
 *   remove(id)                   -> void
 *   viewerHref(manifests)        -> "viewer.html?manifest=…&manifest=…"
 *   detach(manifests)            -> open the viewer in a detached popup window
 *   detachExternal(url, name)    -> the same popup for a viewer we do not host
 */
(function (w) {
  var KEY = "epiwen_favorites";

  function read() {
    try { var a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  // returns false on failure (quota exceeded, or Safari/Firefox private mode where
  // setItem throws) so callers can tell the user instead of silently losing the save.
  function write(a) {
    try { localStorage.setItem(KEY, JSON.stringify(a)); return true; }
    catch (e) { return false; }
  }

  function viewerHref(manifests) {
    return "viewer.html?" + manifests.map(function (m) {
      return "manifest=" + encodeURIComponent(m);
    }).join("&");
  }

  w.EpiFavorites = {
    list: read,

    save: function (name, manifests, titles) {
      if (!manifests || !manifests.length) return null;
      var a = read();
      var fav = {
        id: "fav-" + Date.now().toString(36),
        name: (name || "Untitled comparison").trim() || "Untitled comparison",
        manifests: manifests.slice(),
        titles: (titles || []).slice(),
        created: new Date().toISOString()
      };
      a.unshift(fav);
      write(a);
      return fav;
    },

    remove: function (id) {
      write(read().filter(function (f) { return f.id !== id; }));
    },

    viewerHref: viewerHref,

    /* Open the comparison in a DETACHED popup window (not a browser tab), so it
     * floats free of the catalog window — resize/move it beside other windows. */
    detach: function (manifests) {
      var name = "epiwen-viewer-" + Date.now().toString(36);
      return w.open(viewerHref(manifests), name,
        "popup=yes,width=1500,height=950,scrollbars=yes,resizable=yes");
    },

    /* The same popup for a viewer we do NOT host: at present Toyo Bunko's, whose
     * licence covers reading but not copying, so the app opens their viewer on
     * their own site instead of pulling their images into ours. A second call
     * with the same name reuses the window rather than stacking popups.
     * window.opener is severed: the page is someone else's. */
    detachExternal: function (url, name) {
      if (!url) return null;
      var win = "epiwen-ext-" + String(name || "viewer").replace(/[^A-Za-z0-9_-]/g, "-");
      var p = w.open(url, win,
        "popup=yes,width=1500,height=950,scrollbars=yes,resizable=yes");
      try { if (p) p.opener = null; } catch (e) { /* cross-origin, already severed */ }
      return p;
    }
  };
})(window);
