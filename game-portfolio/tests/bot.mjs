// A simple rule-based player that runs inside the page through the test hooks.
// It only uses what an ordinary player can do: move, jump, flare, and the action at the top.
// Returned as a string-free function so tests can pass it to page.evaluate.
export function runBot(opts) {
  const g = window.__game, lv = g.level, PW = 6, PH = 10;
  const maxSteps = opts.maxSteps || 60 * 60 * 12;
  // clumsy mode (opts.clumsy = seed): a seeded player who jumps late or short, stops at random, and never flares
  let rs = ((opts.clumsy || 0) + 1) * 2654435761 >>> 0;
  const rnd = () => { rs = (rs + 0x6D2B79F5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clumsy = opts.clumsy !== undefined;
  let stall = 0, delay = 0;
  const hj = (n) => { if (!clumsy) return n; delay = rnd() < 0.35 ? Math.floor(rnd() * rnd() * 11) : 0; return rnd() < 0.2 ? 5 + Math.floor(rnd() * 10) : n; };
  const log = { finished: false, steps: 0, failInjected: false, respawn: null, checkpointAtFail: null };
  let failPhase = opts.forceFail ? 0 : -1; // 0 waiting, 1 burning fuel, 2 done
  let failsBefore = 0, prevAction = false;
  g.reset(); g.step(1); // reseed so the run never depends on how many title frames the browser happened to render
  g.press('start'); g.step(2);
  if (g.state !== 'play') return { error: 'did not start', state: g.state };
  function solidUnder(p) {
    let best = -1;
    for (let i = 0; i < lv.solids.length; i++) {
      const s = lv.solids[i];
      if (s.x > p.x + PW) break;
      if (s.x + s.w > p.x && Math.abs(s.y - (p.y + PH)) < 0.6) best = i; // rightmost solid under the feet
    }
    return best;
  }
  function ledgeUnder(p) {
    for (let i = 0; i < lv.ledges.length; i++) { const s = lv.ledges[i]; if (s.x < p.x + PW && s.x + s.w > p.x && Math.abs(s.y - (p.y + PH)) < 0.6) return s; }
    return null;
  }
  let target = null, climbT = null, holdJump = 0, dunks = 0; log.dunkAt = []; log.nightMinFuel = 1; log.actSeconds = [0, 0, 0];
  for (let n = 0; n < maxSteps; n++) {
    const p = g.player, cx = p.x + 3, st = g.state;
    let x = 0, jump = false, action = false;
    if (st === 'done') { log.finished = true; break; }
    if ((opts.stopState && st === opts.stopState) || (opts.stopX && cx >= opts.stopX)) break;
    if (st === 'play') {
      log.actSeconds[g.act - 1] += 1 / 60;
      if (g.act === 2 && g.fuel < log.nightMinFuel) log.nightMinFuel = g.fuel;
      // optional: burn the light on purpose once, in the night, to prove the checkpoint works
      if (failPhase === 0 && g.act === 2 && g.checkpoint >= 1 && cx > lv.cairns[g.checkpoint].x + 300) { failPhase = 1; failsBefore = g.stats.fails; log.checkpointAtFail = g.checkpoint; log.burnX = p.x; }
      if (failPhase === 1) {
        if (g.stats.fails > failsBefore) {
          failPhase = 2; log.failInjected = true;
          const xFail = log.burnX;
          let guard = 0; while (g.state === 'fade' && guard++ < 400) { g.setInput({}); g.step(1); } // wait out the fade
          const c = lv.cairns[g.checkpoint];
          log.respawn = { state: g.state, xFail, x: g.player.x, cairnX: c.x, fuel: g.fuel, checkpoint: g.checkpoint };
          continue;
        }
        else { action = !prevAction; prevAction = action; g.setInput({ x: 0, jump: false, action }); g.step(1); continue; }
      }
      const inTower = cx > lv.towerX - 60;
      if (!inTower) {
        x = 1;
        if (p.grounded) {
          const i = solidUnder(p), cur = i >= 0 ? lv.solids[i] : null, nxt = cur ? lv.solids[i + 1] : null;
          target = nxt;
          if (cur && nxt) {
            const gap = nxt.x - (cur.x + cur.w), higher = nxt.y < cur.y - 0.5;
            if (gap > 0.5 && p.x + PW >= cur.x + cur.w - 2) holdJump = hj(24);
            else if (gap <= 0.5 && higher && p.x + PW >= nxt.x - 3) holdJump = hj(24);
          }
        } else if (target) {
          const aim = target.x + Math.min(target.w / 2, 14);
          x = cx < aim - 1 ? 1 : (cx > aim + 2 ? -1 : 0);
        }
        // a shade is winding up nearby: answer with a flare if there is light to spare
        const sh = g.shades;
        let threat = false;
        for (let k = 0; k < sh.length; k++) if (sh[k].state === 2 && Math.abs(sh[k].x - cx) < 80) threat = true;
        if (threat && g.fuel > 0.3 && !prevAction && !clumsy) action = true;
        if (clumsy) { if (stall > 0) { stall--; x = 0; } else if (p.grounded && rnd() < 0.0025) stall = 15 + Math.floor(rnd() * 70); }
      } else {
        // climb: aim for the lowest ledge above the feet
        const feet = p.y + PH;
        let t = null;
        if (!p.grounded && climbT) t = climbT; // keep the same goal for the whole jump
        else { for (let i = 0; i < lv.ledges.length; i++) { const s = lv.ledges[i]; if (s.x < lv.towerX - 20) continue; if (s.y < feet - 2 && (!t || s.y > t.y)) t = s; } climbT = t; }
        if (!t) {
          // on the top platform: walk to the brazier and light it
          const dx = lv.brazierX - cx;
          x = dx > 3 ? 1 : (dx < -3 ? -1 : 0);
          if (g.nearBrazier && !prevAction) action = true;
        } else {
          const aim = Math.max(t.x + 5, Math.min(cx, t.x + t.w - 5));
          const dx = aim - cx;
          x = dx > 1.5 ? 1 : (dx < -1.5 ? -1 : 0);
          if (p.grounded && Math.abs(dx) < 16 && feet - t.y < 27) holdJump = hj(26);
        }
      }
      if (holdJump > 0 && delay > 0) delay--;
      else if (holdJump > 0) { jump = true; holdJump--; if (p.vy > 0 && !p.grounded) holdJump = 0; }
    }
    prevAction = action;
    g.setInput({ x, jump, action });
    g.step(1);
    if (g.stats.dunks > dunks) { dunks = g.stats.dunks; if (log.dunkAt.length < 12) log.dunkAt.push(Math.round(p.x)); }
  }
  log.steps = g.steps; log.playSeconds = g.playSeconds; log.stats = g.stats; log.state = g.state; log.act = g.act;
  log.player = g.player; log.fuel = g.fuel; log.checkpoint = g.checkpoint;
  return log;
}
