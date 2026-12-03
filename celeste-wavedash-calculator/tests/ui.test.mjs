// C04, C05, C06, C07: page tests in a real browser, loaded from file:// with no server.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { getChromium, pageUrl, html, M } from './load-model.mjs';

let browser, page;
const requests = [], errors = [];

before(async () => {
  browser = await (await getChromium()).launch();
  page = await browser.newPage();
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pageUrl);
});
after(async () => { await browser.close(); });

async function set(values) {
  for (const [id, v] of Object.entries(values)) {
    const tag = await page.$eval('#' + id, (el) => el.tagName + ':' + el.type);
    if (tag.startsWith('SELECT')) await page.selectOption('#' + id, v);
    else if (tag.endsWith('checkbox')) await page.setChecked('#' + id, v);
    else await page.fill('#' + id, String(v));
  }
}
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim());
const defaults = { height: 8, direction: 'down-right', jumpFrame: 7, numbering: 'active', frameTime: 'fna', diagonal: 'unit', subpixel: 0, hold: 'forward', followFrames: 20, preDuck: false };

test('C04 inputs exist with labels: height, direction, jump frame; convention is stated', async () => {
  for (const id of ['height', 'direction', 'jumpFrame', 'numbering'])
    assert.equal(await page.$$eval('label[for="' + id + '"]', (l) => l.length), 1, 'label for ' + id);
  const conv = await text('#convention');
  assert.match(conv, /frame 0 is the frame you press dash/);
  assert.match(conv, /freezes the game for 3 frames \(length unverified\)/);
});

test('C04 outputs for a wavedash from 8 px: window, split, verdict, speeds in px/s and px/frame', async () => {
  await set(defaults);
  assert.match(await text('#technique'), /wavedash/);
  assert.match(await text('#o-window'), /frames 5 to 11, 7 frames/);
  assert.match(await text('#o-plain'), /frames 5 to 6, 2 frames/);
  assert.match(await text('#o-ext'), /frames 7 to 11, 5 frames/);
  assert.match(await text('#o-land'), /land during frame 4/);
  assert.match(await text('#verdict'), /Boosted jump and dash refilled/);
  assert.match(await text('#o-vx'), /325 px\/s to the right \(5\.417 px\/frame\)/);
  assert.match(await text('#o-vy'), /52\.5 px\/s upward \(0\.875 px\/frame\)/);
  assert.match(await text('#o-dash'), /^Refilled/);
  assert.match(await text('#o-follow'), /238\.33 px\/s/);
  assert.equal(await page.getAttribute('#simcheck', 'data-ok'), 'yes');
  assert.match(await text('#simcheck'), /Matches simulation: yes/);
});

test('C04 verdict changes with the frame: too early, plain, extended, too late', async () => {
  const expected = { 0: /Too early.*dash input itself/, 3: /Too early.*not landed.*may remember an early press.*unverified/, 5: /plain part/, 6: /plain part/, 7: /extended/, 11: /extended/, 12: /Too late.*ordinary jump/ };
  for (const [frame, re] of Object.entries(expected)) {
    await set({ ...defaults, jumpFrame: frame });
    assert.match(await text('#verdict'), re, 'frame ' + frame);
    assert.equal(await page.getAttribute('#simcheck', 'data-ok'), 'yes');
  }
  await set({ ...defaults, direction: 'down-left', jumpFrame: 6 });
  assert.match(await text('#o-vx'), /325 px\/s to the left/);
  assert.match(await text('#o-dash'), /^Not refilled/);
});

test('C04 displayed values equal the closed form for a spread of inputs', async () => {
  for (const height of [0, 3, 14, 27]) for (const jumpFrame of [2, 6, 9]) {
    await set({ ...defaults, height, jumpFrame });
    const c = M.closedForm({ ...defaults, height, jumpFrame });
    const win = await text('#o-window');
    assert.ok(win.includes('frames ' + c.window.first + ' to ' + c.window.last) || win.includes('frame ' + c.window.first + ','), win);
    const refilled = (await text('#o-dash')).startsWith('Refilled');
    if (c.outcome.vx !== null) assert.equal(refilled, c.outcome.dashRefilled);
  }
});

test('C04 freeze-counted numbering shifts the window by 3', async () => {
  await set({ ...defaults, height: 0, numbering: 'real', jumpFrame: 10 });
  assert.match(await text('#o-window'), /frames 5 to 14, 10 frames \(game frames 2 to 11\)/);
  assert.match(await text('#verdict'), /extended/);
  await set({ jumpFrame: 2 });
  assert.match(await text('#verdict'), /freeze frame/);
});

test('C04 diagram: inline SVG with one cell per frame, window colors, and a marker on the entered frame', async () => {
  await set(defaults);
  assert.equal(await page.$$eval('#timeline svg', (s) => s.length), 1);
  assert.equal(await page.$$eval('#timeline .c-plain', (r) => r.length), 2);
  assert.equal(await page.$$eval('#timeline .c-ext', (r) => r.length), 5);
  assert.equal(await page.$$eval('#timeline .c-freeze', (r) => r.length), 3);
  assert.equal(await page.$$eval('#timeline .mark', (r) => r.length), 1);
  const svgText = await text('#timeline svg');
  for (const w of ['your jump', 'land', 'dash refills', 'dash ends']) assert.ok(svgText.includes(w), w);
  const box = await page.$eval('#timeline svg', (s) => s.getBoundingClientRect().width);
  assert.ok(box > 300);
});

test('C05 three modes: wavedash, hyperdash contrast, horizontal contrast; no ultra mode', async () => {
  await set({ ...defaults, height: 0, jumpFrame: 4 });
  assert.match(await text('#technique'), /hyperdash/);
  assert.match(await text('#o-window'), /frames 2 to 11, 10 frames/);
  assert.match(await text('#o-plain'), /frames 2 to 6, 5 frames/);
  assert.match(await text('#o-ext'), /frames 7 to 11, 5 frames/);
  assert.match(await text('#verdict'), /hyperdash with the dash not refilled/);
  await set({ jumpFrame: 9 });
  assert.match(await text('#verdict'), /extended hyperdash/);
  await set({ jumpFrame: 1 });
  assert.match(await text('#verdict'), /without the crouch boost/);
  assert.match(await text('#o-vx'), /260 px\/s/);
  await set({ direction: 'right', jumpFrame: 5, height: 12 });
  assert.match(await text('#technique'), /contrast case/);
  assert.match(await text('#verdict'), /Contrast case/);
  assert.match(await text('#o-vx'), /260 px\/s/);
  assert.match(await text('#o-vy'), /105 px\/s upward/);
  assert.match(await text('#notes'), /height was ignored/);
  const options = await page.$$eval('#direction option', (o) => o.map((x) => x.textContent));
  assert.equal(options.length, 4);
  assert.ok(!options.join(' ').toLowerCase().includes('ultra'));
  assert.match(await text('#assumptions'), /Not covered: ultras/);
});

test('C05 frame time is shown as unverified with the effect of the alternative', async () => {
  await set({ ...defaults, height: 0 });
  assert.match(await text('label[for="frameTime"]'), /unverified/i);
  assert.match(await text('#ft-note'), /1\/60 s as a 32-bit float instead.*window 2 to 12, extended from 8.*Currently: window 2 to 11, extended from 7/);
  await set({ frameTime: 'sixtieth', jumpFrame: 7 });
  assert.match(await text('#verdict'), /plain part/);
  assert.equal(await page.getAttribute('#simcheck', 'data-ok'), 'yes');
  assert.ok((await page.$$eval('.unv', (e) => e.length)) >= 6);
  assert.equal(await page.getAttribute('#assumptions ~ p a', 'href'), 'constants.md');
});

test('C06 single static file: no external resources, no network requests, how-to panel present', async () => {
  assert.ok(!/<script[^>]+src=/i.test(html));
  assert.ok(!/<link\b/i.test(html));
  assert.ok(!/<img\b|url\(|@import|fetch\(|XMLHttpRequest/i.test(html));
  assert.deepEqual(requests.filter((u) => !u.startsWith('file://')), []);
  assert.equal(requests.length, 1, 'only the page itself is loaded');
  const how = await text('#howto');
  for (const w of ['What a frame is', 'The window', 'Extended', 'Wavedash', 'Hyperdash', 'unverified']) assert.ok(how.includes(w), w);
  assert.equal(await page.$eval('#howto', (d) => d.open), true);
});

test('C06 works at phone width without sideways page scroll', async () => {
  await page.setViewportSize({ width: 375, height: 700 });
  await set(defaults);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, 'overflow ' + overflow);
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('C07 edge inputs never throw and never show NaN, undefined, or Infinity', async () => {
  const heights = ['0', '-5', '-0', '1e9', '999999999999999999999', '27', '28', 'abc', '', '  ', '3.7', '1,5', 'NaN', 'Infinity', '-Infinity', '0x10', '<b>'];
  const frames = ['7', '0', '-1', '-99999', '2.5', '6.5', '1e9', '99999999', 'abc', '', 'NaN', 'Infinity', '-0', '11', '12', '600'];
  const extras = [{}, { numbering: 'real' }, { direction: 'left' }, { frameTime: 'sixtieth', diagonal: 'full' },
    { subpixel: 'x', followFrames: '-3' }, { subpixel: '9', followFrames: '1e99' }, { subpixel: '-0.5', followFrames: '', preDuck: true }];
  let n = 0;
  for (const height of heights) for (const jumpFrame of frames) {
    const extra = extras[n % extras.length]; n += 1;
    await set({ ...defaults, ...extra, height, jumpFrame });
    const body = await page.evaluate(() => document.body.innerText + ' ' + document.querySelector('#timeline').innerHTML);
    assert.ok(!/NaN|undefined|Infinity|\bnull\b|not available/.test(body), 'bad text for height "' + height + '" frame "' + jumpFrame + '": ' + (body.match(/.{30}(NaN|undefined|Infinity|null|not available).{30}/s) || [''])[0]);
    assert.ok(!/Something went wrong/.test(body), 'render failed for "' + height + '" / "' + jumpFrame + '"');
    assert.equal(await page.getAttribute('#simcheck', 'data-ok'), 'yes', 'sim check for "' + height + '" / "' + jumpFrame + '"');
    assert.ok((await text('#verdict')).length > 10);
  }
  assert.deepEqual(errors, []);
});

test('C07 edge inputs are explained in plain words', async () => {
  await set({ ...defaults, height: '-5' });
  assert.match(await text('#notes'), /negative height would be inside the ground/);
  await set({ ...defaults, height: 'abc' });
  assert.match(await text('#notes'), /not a number/);
  await set({ ...defaults, height: '5000' });
  assert.match(await text('#o-window'), /None\. The dash ends .* before you reach the ground/);
  assert.match(await text('#verdict'), /still in the air/);
  await set({ jumpFrame: '99999' });
  assert.match(await text('#verdict'), /outside this model/);
  assert.match(await text('#notes'), /limited to 600 frames/);
  await set({ ...defaults, jumpFrame: '' });
  assert.match(await text('#verdict'), /Enter a jump frame/);
  assert.match(await text('#o-window'), /frames 5 to 11/);
  await set({ ...defaults, jumpFrame: '-3' });
  assert.match(await text('#verdict'), /before the dash input/);
  await set({ ...defaults, jumpFrame: '6.5' });
  assert.match(await text('#notes'), /rounded to the nearest whole frame/);
  assert.deepEqual(errors, []);
});

test('fixes: floor snap shown for 1 and 2 px, float dash length, buffer wording, freeze unverified, hex input, scroll cue', async () => {
  for (const height of ['1', '2']) {
    await set({ ...defaults, height, jumpFrame: 1 });
    assert.match(await text('#technique'), /hyperdash/);
    assert.match(await text('#o-land'), /pulls you down onto it.*dash floor snapping/);
    assert.match(await text('#notes'), /pulled onto it by the dash/);
    assert.match(await text('#o-window'), /frames 2 to 11/);
    assert.match(await text('#verdict'), /without the crouch boost/);
    assert.equal(await page.getAttribute('#simcheck', 'data-ok'), 'yes');
  }
  await set({ ...defaults, height: '3', jumpFrame: 1 });
  assert.match(await text('#technique'), /wavedash/);
  await set({ ...defaults, height: '0', frameTime: 'sixtieth', jumpFrame: 12 });
  assert.match(await text('#verdict'), /extended/);
  assert.match(await text('#o-window'), /frames 2 to 12/);
  assert.match(await text('#ft-note'), /window 2 to 11, extended from 7/);
  await set({ ...defaults, jumpFrame: 3 });
  assert.ok(!/does nothing/.test(await text('#verdict')));
  const how = await page.$eval('#howto', (e) => e.innerHTML);
  assert.ok(!/nothing useful happens/.test(how));
  assert.match(how, /freezes for 3 frames[^<]*\(the freeze code is not public, so this length is <span class="unv">unverified/);
  assert.match(how, /may remember an early press/);
  assert.match(await text('#assumptions'), /169\.7 px\/s/);
  for (const bad of ['0x10', '0b11', '0o7']) {
    await set({ ...defaults, height: bad });
    assert.match(await text('#notes'), /not a number/, bad);
    await set({ ...defaults, height: '5', jumpFrame: bad });
    assert.match(await text('#verdict'), /Enter a jump frame/, bad);
  }
  await page.setViewportSize({ width: 360, height: 700 });
  await set(defaults);
  assert.equal(await page.$eval('.scrollhint', (e) => getComputedStyle(e).display), 'block');
  assert.ok(await page.$eval('#timeline', (e) => e.scrollWidth > e.clientWidth));
  assert.equal(await page.$eval('#timeline', (e) => e.tabIndex), 0);
  await page.setViewportSize({ width: 1280, height: 720 });
  assert.equal(await page.$eval('.scrollhint', (e) => getComputedStyle(e).display), 'none');
  assert.deepEqual(errors, []);
});
