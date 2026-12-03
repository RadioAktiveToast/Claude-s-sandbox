// H05 themes, keyboard, tap targets, phone width. H06 text rules: American English, no em dashes,
// no en dashes used as dashes, no double hyphens, in every tab and dialog.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openApp, loadFH, memoryStorage, root } from './helpers.mjs';

function seeded() {
  const FH = loadFH();
  const now = Date.now() - 5 * 86400000;
  FH.store.load(memoryStorage(), now);
  const s = FH.state;
  for (const cls of ['math-aa-hl', 'chem-hl', 'bm-sl']) {
    const topic = FH.util.topicsFor(cls)[1].id;
    s.errors.push(FH.log.makeError({ classId: cls, topic, source: 'Claude-written practice', questionRef: 'Q1', marksLost: 2, cause: 'misread', fix: 'Read the question twice' }, now),
      FH.log.makeError({ classId: cls, topic: 'A long free text topic name that has to wrap on a phone screen without scrolling sideways', marksLost: 1, cause: 'careless', questionRef: 'averyveryverylongquestionreferencewithoutanyspacesatallinit_0123456789' }, now));
    s.cards.push(Object.assign(FH.cards.make({ classId: cls, topic, type: 'basic', fields: { q: 'Question for ' + cls, a: 'Answer' } }, now), { lapses: 5, passed: true }));
  }
  s.rewrites.push(FH.log.makeRewrite({ classId: 'eng-lit-hl', promptId: 'EP01', criterionId: 'P1-B', scoredLowest: 'Analysis', changed: 'Linked device to effect' }, now),
    FH.log.makeRewrite({ classId: 'ds-sl', promptId: 'DS01', criterionId: 'P2-Q4', scoredLowest: 'Evaluation', changed: 'Added a counterclaim' }, now));
  s.cards.push(FH.cards.make({ classId: 'ds-sl', topic: '3.1', type: 'example', fields: { claim: 'Claim', evidence: 'Evidence', url: 'https://example.org/a/very/long/path/that/keeps/going/and/going/and/going/index.html', accessed: '2026-11-16' } }, now),
    FH.cards.make({ classId: 'eng-lit-hl', topic: 'F2', type: 'quote', fields: { work: 'Work', moment: 'Moment', quote: 'Quote', note: '' } }, now));
  return JSON.parse(JSON.stringify(s));
}

// Visits every screen of the app in turn and calls check(name) on each.
async function everyScreen(page, check) {
  for (const cls of ['math-aa-hl', 'chem-hl', 'bm-sl', 'eng-lit-hl', 'ds-sl']) {
    await page.click('#tab-log');
    await page.selectOption('#log-class', cls);
    if (cls === 'chem-hl') { await page.selectOption('#error-form [name=source]', 'Claude-written practice'); await page.click('[data-act=make-card]'); }
    await check('log ' + cls);
  }
  await page.click('#tab-cards');
  for (const key of ['bulk', 'anki']) await page.click('details[data-open=' + key + '] summary');
  for (const s of await page.$$('#panel-cards [data-class] summary')) await s.click();
  await check('cards home');
  await page.click('[data-act=open-deck]');
  await check('cards deck');
  await page.click('[data-act=edit]');
  await check('cards form basic');
  await page.click('[data-act=cancel-form]');
  await page.click('[data-act=home]');
  for (const [cls, type] of [['ds-sl', 'example'], ['eng-lit-hl', 'quote'], ['chem-hl', 'cloze']]) {
    await page.click('[data-act=add-card]:not([data-class])');
    await page.selectOption('#card-form [name=classId]', cls);
    await page.selectOption('#card-form [name=type]', type);
    await page.click('#card-form button[type=submit]');   // shows a validation message
    await check('cards form ' + type);
    await page.click('[data-act=cancel-form]');
  }
  await page.click('[data-act=study][data-class=math-aa-hl]:not([data-topic])');
  await check('session front with leech prompt');
  await page.keyboard.press('Space');
  await check('session back');
  await page.keyboard.press('3');
  await check('done for today');
  await page.click('[data-act=home]');
  await page.click('#tab-weak');
  for (const cls of ['math-aa-hl', 'chem-hl', 'bm-sl', 'eng-lit-hl', 'ds-sl']) { await page.selectOption('#weak-class', cls); await check('weak spots ' + cls); }
  await practiceScreens(page, check);
  await page.click('#open-settings');
  await page.fill('#settings-form [name=causes]', '');
  await page.click('#settings-form button[type=submit]');   // shows a validation message
  for (const s of await page.$$('#settings-dialog summary')) await s.click();
  await check('settings dialog');
  await page.click('#settings-dialog [data-act=close]');
}

// Practice tab: home, bank browser, calibration, and every step of the timed flow.
async function practiceScreens(page, check) {
  await page.click('#tab-practice'); await check('practice home english');
  await page.click('details[data-open=bank] summary'); await check('practice bank english');
  await page.selectOption('#practice-class', 'ds-sl'); await check('practice bank digital societies');
  await page.click('details[data-open=bank] summary');
  await page.selectOption('#practice-class', 'eng-lit-hl');
  await page.selectOption('#kind-select', 'p1set');
  await page.click('#next-unseen'); await check('practice target');
  await page.click('[data-flow=to-plan]'); await check('practice plan before timer');
  await page.click('[data-flow=start-plan]'); await check('practice plan');
  await page.click('[data-flow=to-write]'); await check('practice write');
  await page.click('[data-flow=finish-write]'); await check('practice self-mark locked');
  for (const f of await page.$$('[data-score=self]')) await f.fill('3');
  await check('practice self-mark unlocked');
  await page.click('#to-prompt'); await check('practice prompt');
  await page.click('[data-flow=to-paste]');
  const ids = await page.evaluate(() => FH.flow.session().itemIds);
  const block = (id) => id + ' | Time taken: 20\nScores: P1-A: 3/5 P1-B: 2/5 P1-C: 3/5 P1-D: 4/5\nNext target: P1-B\n';
  await page.fill('#reply', block(ids[0]) + '\n' + block(ids[1]));
  await page.click('[data-flow=parse]'); await check('practice paste parsed');
  await page.click('[data-flow=save-marks]'); await check('practice rewrite');
  await page.fill('#flow-rewrite-form [name=changed]', 'Tightened the opening claim');
  await page.click('#flow-rewrite-form button[type=submit]'); await check('practice next target');
  await page.click('[data-flow=save-next]'); await check('practice done');
  await page.click('[data-flow=leave]'); await check('practice home with calibration');
  await page.click('#next-unseen'); await page.click('[data-flow=cancel]'); await check('practice discard confirmation');
  await page.click('[data-flow=cancel-yes]');
}

test('H05 tap targets are at least 44 px and nothing scrolls sideways at 360 px width, on every screen', async () => {
  const app = await openApp({ store: seeded(), viewport: { width: 360, height: 740 } });
  const { page } = app;
  try {
    let measured = 0;
    await everyScreen(page, async (name) => {
      const r = await page.evaluate(() => {
        const scope = document.querySelector('dialog[open]') || document.body;
        const small = [];
        let count = 0;
        for (const el of scope.querySelectorAll('button, select, input, textarea, summary, [role=tab]')) {
          const b = el.getBoundingClientRect();
          if (b.width === 0 && b.height === 0) continue;   // hidden
          count += 1;
          if (b.height < 44 || b.width < 44) small.push(el.tagName + ' ' + (el.id || el.name || el.textContent.trim().slice(0, 30)) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
          if (b.right > window.innerWidth + 0.5 || b.left < -0.5) small.push('off screen: ' + el.tagName + ' ' + (el.name || el.textContent.trim().slice(0, 30)));
        }
        const d = document.querySelector('dialog[open]');
        return { small, count, pageWidth: document.documentElement.scrollWidth, dialogOverflow: d ? d.scrollWidth - d.clientWidth : 0, vw: window.innerWidth };
      });
      measured += r.count;
      assert.deepEqual(r.small, [], name + ': controls smaller than 44 px or off screen');
      assert.ok(r.pageWidth <= r.vw, name + ': page is ' + r.pageWidth + ' px wide in a ' + r.vw + ' px window');
      assert.ok(r.dialogOverflow <= 0, name + ': dialog scrolls sideways');
    });
    assert.ok(measured > 150, 'measured ' + measured + ' controls');
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H05 light and dark themes follow the system setting; the manual switch wins and is remembered', async () => {
  const app = await openApp({ colorScheme: 'light' });
  const { page } = app;
  try {
    const look = () => page.evaluate(() => { const c = getComputedStyle(document.body); return { bg: c.backgroundColor, text: c.color, btn: getComputedStyle(document.querySelector('.tab')).backgroundColor }; });
    const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const light = await look();
    assert.ok(lum(light.bg) > 200 && lum(light.text) < 80, 'light: ' + JSON.stringify(light));
    await page.emulateMedia({ colorScheme: 'dark' });
    const dark = await look();
    assert.ok(lum(dark.bg) < 60 && lum(dark.text) > 190, 'dark follows the system: ' + JSON.stringify(dark));
    // Manual switch to light while the system is dark.
    await page.click('#open-settings');
    assert.deepEqual(await page.$$eval('#settings-form [name=theme] option', (o) => o.map((x) => x.textContent)), ['Follow system', 'Light', 'Dark']);
    await page.selectOption('#settings-form [name=theme]', 'light');
    await page.click('#settings-form button[type=submit]');
    assert.deepEqual(await look(), light);
    await page.reload(); await page.waitForFunction(() => globalThis.FH && FH.readyAt);
    assert.deepEqual(await look(), light, 'remembered after a reload');
    // Manual dark while the system is light.
    await page.emulateMedia({ colorScheme: 'light' });
    await page.click('#open-settings');
    await page.selectOption('#settings-form [name=theme]', 'dark');
    await page.click('#settings-form button[type=submit]');
    assert.deepEqual(await look(), dark);
    // Back to following the system.
    await page.click('#open-settings');
    await page.selectOption('#settings-form [name=theme]', 'system');
    await page.click('#settings-form button[type=submit]');
    assert.deepEqual(await look(), light);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H05 keyboard: arrow keys move between tabs, focus ring is visible, forms submit with Enter, Escape closes the dialog', async () => {
  const app = await openApp({ store: seeded() });
  const { page } = app;
  try {
    const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.name || document.activeElement.tagName);
    const selected = () => page.$eval('[role=tab][aria-selected=true]', (e) => e.id);
    // Tab from the top of the page reaches the settings button, then the selected tab.
    await page.keyboard.press('Tab');
    assert.equal(await active(), 'open-settings');
    await page.keyboard.press('Tab');
    assert.equal(await active(), 'tab-log');
    const ring = await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return { style: c.outlineStyle, width: parseFloat(c.outlineWidth), matches: document.activeElement.matches(':focus-visible') }; });
    assert.ok(ring.matches && ring.style === 'solid' && ring.width >= 3, 'focus ring: ' + JSON.stringify(ring));
    for (const [key, want] of [['ArrowRight', 'tab-cards'], ['ArrowRight', 'tab-weak'], ['ArrowRight', 'tab-practice'], ['ArrowRight', 'tab-log'], ['ArrowLeft', 'tab-practice'], ['Home', 'tab-log'], ['End', 'tab-practice'], ['ArrowLeft', 'tab-weak'], ['ArrowLeft', 'tab-cards']]) {
      await page.keyboard.press(key);
      assert.equal(await selected(), want); assert.equal(await active(), want);
      assert.equal(await page.isVisible('#panel-' + want.slice(4)), true);
    }
    assert.deepEqual(await page.$$eval('[role=tab]', (t) => t.map((x) => x.tabIndex)), [-1, 0, -1, -1], 'one tab stop for the tab bar');
    // Tab goes from the tab bar into the panel; a whole card session runs from the keyboard.
    await page.keyboard.press('Tab');
    assert.equal(await active(), 'card-minutes');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');                    // Start daily session
    await page.waitForSelector('#card-front');
    await page.keyboard.press('Space');
    await page.waitForSelector('#card-back');
    await page.keyboard.press('Tab');                      // grade buttons are reachable with Tab too
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-act')), 'grade');
    await page.keyboard.press('4');
    assert.equal(await page.evaluate(() => FH.state.cards.filter((c) => c.reviews === 1).length), 1);
    assert.equal(await active(), 'show-answer', 'focus lands on Show answer for the next card');
    await page.keyboard.press('Enter');                    // a focused button also works with Enter
    await page.waitForSelector('#card-back');
    // The settings dialog opens from the keyboard, keeps focus inside, and closes with Escape.
    await page.focus('#open-settings');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.getElementById('settings-dialog').open), true);
    assert.equal(await page.evaluate(() => document.getElementById('settings-dialog').contains(document.activeElement)), true);
    await page.keyboard.press('1');                        // card keys are off while the dialog is open
    assert.equal(await page.evaluate(() => FH.state.cards.filter((c) => c.reviews === 1).length), 1);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('settings-dialog').open), false);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

const BRITISH = /\b(colou?r(?<!color)\w*|\w*isation\w*|\w*ise[ds]?\b(?<!\b(?:exerc|otherw|prec|conc|prom|rev|adv|surpr|ra|r|w|no|po|compr|pra|cho|clockw|likew|pre|exp|ba|ca|cha|pha|phra|purcha|relea|increa|decrea|ea|plea|the|tho|u|clo|lo|suppo|purpo|propo|compo|expo|cour|cau|becau|respon|sen|ten|den|inten|defen|expen|licen|fal|el|pul|impul|ver|rever|diver|wor|hor|nur|cur|hou|mou|u|abu|accu|excu|refu|confu|diffu|pau|clau|mi|pri|ari|ri|gui|disgui|franchi|merchandi|enterpri|demi|compromi)ise[ds]?)|behaviour|favou?rite(?<!favorite)|centre[ds]?|metre[ds]?|grey|analysed?|programme[ds]?|practise[ds]?|defence|licence|travelled|labelled|modelling|cancelled|whilst|learnt|judgement|catalogue|organis\w+|recognis\w+|summaris\w+|memoris\w+|emphasis(?:e|ed|es|ing)\b)\b/gi;

test('H06 every tab and dialog: no em dash, no en dash used as a dash, no double hyphen, American spelling', async () => {
  const app = await openApp({ store: seeded() });
  const { page } = app;
  try {
    const FH = loadFH();
    // Official names (guide titles, topic names, source URLs) are quoted as published, so they are left
    // out of the spelling check only. The dash checks apply to everything.
    const official = [];
    for (const c of Object.values(FH.data.topics)) { official.push(c.guide.title, c.guide.url); for (const t of c.topics) official.push(t.name, t.group); }
    official.sort((a, b) => b.length - a.length);
    const screens = [];
    let total = 0;
    await everyScreen(page, async (name) => {
      const text = await page.evaluate(() => {
        const scope = document.querySelector('dialog[open]') || document.body;
        // Bank passages are quoted public-domain text and keep their own punctuation: leave only them out.
        const hidden = [...scope.querySelectorAll('.passage')].map((el) => [el, el.style.display]);
        hidden.forEach(([el]) => { el.style.display = 'none'; });
        const parts = [scope.innerText, document.title, document.getElementById('toast').textContent];
        for (const el of scope.querySelectorAll('option, optgroup')) parts.push(el.label || el.textContent);
        for (const el of scope.querySelectorAll('[placeholder], [aria-label], [title]')) parts.push(el.getAttribute('placeholder') || '', el.getAttribute('aria-label') || '', el.getAttribute('title') || '');
        for (const el of scope.querySelectorAll('textarea:not([data-answer]), input[type=text]')) {
          let v = el.value;
          if (el.id === 'prompt-text') {   // the marking prompt quotes the passages as published: leave only those out
            FH.flow.session().itemIds.forEach((id) => {
              const it = FH.practice.itemById(FH.data.bank, id);
              (it.kind === 'case' ? it.sources.map((x) => x.text) : [it.text]).forEach((t) => { v = v.split(t).join(' '); });
            });
          }
          parts.push(v);
        }
        hidden.forEach(([el, d]) => { el.style.display = d; });
        return parts.join('\n');
      });
      screens.push(name); total += text.length;
      const where = (i) => name + ': "' + text.slice(Math.max(0, i - 40), i + 40).replace(/\n/g, ' ') + '"';
      assert.equal(text.indexOf('—'), -1, 'em dash in ' + where(text.indexOf('—')));
      assert.equal(text.indexOf('–'), -1, 'en dash in ' + where(text.indexOf('–')));
      assert.equal(text.indexOf('‒'), -1); assert.equal(text.indexOf('―'), -1);
      const noUrls = text.replace(/https?:\/\/\S+/g, '');
      assert.equal(noUrls.indexOf('--'), -1, 'double hyphen in ' + where(text.indexOf('--')));
      assert.ok(!/\s-\s?-\s/.test(noUrls), name + ': spaced double hyphen');
      let own = noUrls;
      for (const o of official) own = own.split(o).join(' ');
      const british = own.match(BRITISH);
      assert.equal(british, null, name + ': British spelling ' + JSON.stringify(british));
    });
    assert.ok(screens.length >= 35 && total > 20000, screens.length + ' screens, ' + total + ' characters scanned');
    // Sanity: the scanner itself catches what it should.
    for (const bad of ['colour', 'organise', 'practise', 'summarised', 'behaviour', 'centre']) assert.ok(bad.match(BRITISH), bad);
    for (const good of ['color', 'organize', 'practice', 'exercise', 'otherwise', 'precise', 'revise', 'promise', 'raise', 'emphasis']) assert.equal(good.match(BRITISH), null, good);
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});

test('H06 source text: no em or en dash anywhere in the app source, and none in confirm or toast strings', () => {
  const dir = path.join(root, 'src');
  const files = ['index.html', 'style.css', ...fs.readdirSync(path.join(dir, 'js')).map((f) => 'js/' + f)];
  assert.ok(files.length >= 17);
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/[‒-―]/.test(text), f + ' contains a dash character');
    if (!f.endsWith('.js')) continue;
    // String literals shown to the student (toasts, confirms, errors): no double hyphen, no British spelling.
    for (const m of text.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      assert.ok(!m[1].includes('--'), f + ': double hyphen in string ' + m[0]);
      assert.equal(m[1].match(BRITISH), null, f + ': British spelling in string ' + m[0]);
    }
  }
});

test('H05 Weak spots and Practice screens are readable in both themes: text contrast of at least 4.5 to 1', async () => {
  for (const scheme of ['light', 'dark']) {
    const app = await openApp({ store: seeded(), colorScheme: scheme, viewport: { width: 420, height: 800 } });
    const { page } = app;
    try {
      const measure = (name) => page.evaluate((where) => {
        const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
        const bgOf = (el) => {
          let layers = [];
          for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.a > 0) layers.push(c); if (c.a === 1) break; }
          let out = { r: 255, g: 255, b: 255 };
          if (!layers.length || layers[layers.length - 1].a < 1) out = parse(getComputedStyle(document.body).backgroundColor);
          for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i]; out = { r: l.r * l.a + out.r * (1 - l.a), g: l.g * l.a + out.g * (1 - l.a), b: l.b * l.a + out.b * (1 - l.a) }; }
          return out;
        };
        const bad = [];
        const walker = document.createTreeWalker(document.querySelector('.panel:not([hidden])'), NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          if (!n.textContent.trim()) continue;
          const el = n.parentElement, b = el.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(el).visibility === 'hidden' || el.closest('button:disabled, [hidden]')) continue;
          const fg = parse(getComputedStyle(el).color), bg = bgOf(el);
          const l1 = lum(fg), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          if (ratio < 4.5) bad.push(where + ': ' + el.tagName + '.' + el.className + ' "' + n.textContent.trim().slice(0, 30) + '" ' + ratio.toFixed(2));
        }
        return bad;
      }, name);
      const check = async (name) => assert.deepEqual(await measure(scheme + ' ' + name), []);
      await page.click('#tab-weak');
      for (const cls of ['chem-hl', 'eng-lit-hl']) { await page.selectOption('#weak-class', cls); await check('weak ' + cls); }
      await page.click('#tab-practice'); await check('practice home');
      await page.click('details[data-open=bank] summary'); await check('practice bank');
      await page.click('details[data-open=bank] summary');
      await page.click('#next-unseen'); await check('target');
      await page.click('[data-flow=to-plan]'); await page.click('[data-flow=start-plan]'); await check('plan');
      await page.click('[data-flow=to-write]'); await check('write');
      await page.click('[data-flow=finish-write]'); await check('self-mark');
      assert.deepEqual(app.errors, []);
    } finally { await app.browser.close(); }
  }
});

test('F15 source links in the bank browser are at least 44 px high at 360 px width', async () => {
  const app = await openApp({ viewport: { width: 360, height: 740 } });
  const { page } = app;
  try {
    await page.click('#tab-practice');
    for (const cls of ['eng-lit-hl', 'ds-sl']) {
      await page.selectOption('#practice-class', cls);
      await page.evaluate(() => { document.querySelector('details[data-open=bank]').open = true; });
      const heights = await page.$$eval('[data-bank] a', (els) => els.map((a) => a.getBoundingClientRect().height));
      if (cls === 'eng-lit-hl') assert.ok(heights.length >= 15, cls + ': ' + heights.length + ' links');   // Digital Societies items are mostly fictional, with no URL
      assert.ok(heights.every((h) => h >= 44), cls + ': smallest link ' + Math.min(...heights));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      assert.ok(wide, 'no sideways scroll');
    }
    assert.deepEqual(app.errors, []);
  } finally { await app.browser.close(); }
});
