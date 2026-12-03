// Start-up and the tab bar. Each tab is an object in FH.tabs (see the tab-*.js files):
//   { label, init(panelElement) once, render(panelElement) every time it is shown or data changed,
//     keydown(event) optional, leave() optional }
(function (FH) {
  'use strict';
  var order = FH.config.tabOrder, panels = {}, buttons = {}, active = null;
  var app = FH.app = {};

  app.active = function () { return active; };

  // Re-draws the active tab and the storage warning. Call after any data change made outside the tab.
  app.refresh = function () {
    var w = document.getElementById('storage-warning');
    w.textContent = (FH.store.loadError ? FH.store.loadError + ' ' : '') + FH.settings.warningText();
    if (active) FH.tabs[active].render(panels[active]);
  };

  app.show = function (id, focus) {
    if (active && active !== id && FH.tabs[active].leave) FH.tabs[active].leave();
    active = id;
    order.forEach(function (t) {
      var on = t === id;
      buttons[t].setAttribute('aria-selected', on ? 'true' : 'false');
      buttons[t].tabIndex = on ? 0 : -1;
      panels[t].hidden = !on;
    });
    if (FH.state.meta.tab !== id) { FH.state.meta.tab = id; FH.ui.save(); }
    FH.tabs[id].render(panels[id]);
    if (focus) buttons[id].focus();
  };

  function start() {
    FH.data = JSON.parse(document.getElementById('fh-data').textContent);
    var storage = null;
    try { storage = window.localStorage; if (storage) { storage.getItem(FH.config.STORAGE_KEY); } } catch (e) { storage = null; }
    FH.store.load(storage, FH.clock.now());
    FH.settings.applyTheme();
    FH.settings.init();
    var list = document.getElementById('tablist'), main = document.getElementById('panels');
    order.forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.id = 'tab-' + id; b.textContent = FH.tabs[id].label;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel-' + id);
      b.addEventListener('click', function () { app.show(id); });
      list.appendChild(b); buttons[id] = b;
      var p = document.createElement('section');
      p.id = 'panel-' + id; p.className = 'panel'; p.hidden = true;
      p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'tab-' + id);
      main.appendChild(p); panels[id] = p;
      FH.tabs[id].init(p);
    });
    // Arrow keys, Home, and End move between tabs.
    list.addEventListener('keydown', function (e) {
      var i = order.indexOf(active), n = order.length, next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % n;
      if (e.key === 'ArrowLeft') next = (i + n - 1) % n;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = n - 1;
      if (next !== null) { e.preventDefault(); app.show(order[next], true); }
    });
    document.addEventListener('keydown', function (e) {
      if (document.getElementById('settings-dialog').open) return;
      if (active && FH.tabs[active].keydown) FH.tabs[active].keydown(e);
    });
    // Any topic picker: "Other" reveals its text box.
    document.addEventListener('change', function (e) {
      if (e.target.hasAttribute && e.target.hasAttribute('data-topic-select')) {
        var other = e.target.form.elements.topicOther;
        other.hidden = e.target.value !== '__other';
        if (!other.hidden) other.focus();
      }
    });
    // Another tab saved: take its data, draw it, and say so.
    window.addEventListener('storage', function (e) {
      if (e.key !== FH.config.STORAGE_KEY || e.storageArea !== FH.store.storage) return;
      if (FH.store.reload(FH.clock.now())) {
        FH.settings.applyTheme(); app.refresh(); FH.ui.banner(FH.store.CONFLICT);
      }
    });
    app.show(order.indexOf(FH.state.meta.tab) >= 0 ? FH.state.meta.tab : order[0]);
    app.refresh();
    if (FH.store.blocked) FH.ui.banner(FH.store.BLOCKED, true);
    FH.readyAt = performance.now();
  }

  start();
})(globalThis.FH = globalThis.FH || {});
