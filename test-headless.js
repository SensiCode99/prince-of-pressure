/* Headless tests for Prince of Pressure.
   Loads the game's <script> in a Node vm with DOM/canvas/audio stubs,
   then drives it through the window.PW test hooks.
   Run: node test-headless.js   (exit 0 = all pass) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error('FAIL: no <script> block found'); process.exit(1); }
const SRC = m[1];

/* ---------------- stubs ---------------- */
function makeCtx(canvas) {
  const t = {
    canvas,
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(t, {
    get(o, k) { if (k in o) return o[k]; return function () {}; },
    set(o, k, v) { o[k] = v; return true; },
  });
}
function makeEl(id) {
  const el = {
    id, style: {}, textContent: '', innerHTML: '', width: 920, height: 640,
    _cls: new Set(),
    _listeners: {},
    classList: {
      add: c => el._cls.add(c),
      remove: c => el._cls.delete(c),
      toggle: (c, f) => { if (f === undefined) f = !el._cls.has(c); f ? el._cls.add(c) : el._cls.delete(c); },
      contains: c => el._cls.has(c),
    },
    addEventListener: (ev, fn) => { (el._listeners[ev] = el._listeners[ev] || []).push(fn); },
    getContext: () => el._ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 920, height: 640 }),
    setPointerCapture: () => {},
  };
  el._ctx = makeCtx(el);
  return el;
}
function makeGame(src) {
  const els = {};
  const docListeners = {};
  const sandbox = {
    console, Math, JSON, Float32Array, Uint8Array,
    innerWidth: 920, innerHeight: 640,
    localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } },
    requestAnimationFrame: () => 0,   /* tests drive PW.step() manually */
    addEventListener: () => {},
    document: {
      hidden: false,
      getElementById: id => (els[id] = els[id] || makeEl(id)),
      addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
      createElement: () => makeEl('anon'),
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'game-script.js' });
  return sandbox.PW;
}

/* ---------------- tiny assert kit ---------------- */
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ FAIL: ' + name); }
}
function stepN(PW, n, dt) { for (let i = 0; i < n; i++) PW.step(dt || 0.05); }

/* ---------------- 1. clean boot ---------------- */
console.log('boot:');
let PW = makeGame(SRC);
ok(!!PW, 'PW test hooks exposed');
ok(PW.state().mode === 'menu', 'boots to menu');
PW.start();
let s = PW.state();
ok(s.mode === 'playing', 'start() enters playing');
ok(s.pct < 1, 'roof starts dirty (pct < 1)');
ok(s.paused === false, 'not paused at start');
ok(s.totalDirt > 100, 'grime present on the roof');

/* ---------------- 2. spraying actually cleans ---------------- */
console.log('cleaning:');
PW = makeGame(SRC); PW.start();
const dirtBefore = PW.state().totalDirt;
PW.setSpray(true);
/* work three fresh patches of roof, 1s each — like a real player moving around */
[[460, 560], [200, 320], [700, 320]].forEach(function(pos){
  PW.moveTo(pos[0], pos[1]);
  PW.setAim(pos[0], pos[1] - 260);   /* spray up the roof */
  stepN(PW, 20, 0.05);
});
s = PW.state();
ok(s.spraying === true, 'spray is on while held');
ok(s.totalDirt < dirtBefore - 5, 'spray removed real grime (' + dirtBefore.toFixed(1) + ' -> ' + s.totalDirt.toFixed(1) + ')');
ok(s.pct > 2, 'percent cleaned rose above 2% (got ' + s.pct.toFixed(2) + '%)');

/* negative control A: no spray -> no cleaning */
console.log('negative control (no spray):');
PW = makeGame(SRC); PW.start();
const d0 = PW.state().totalDirt;
PW.moveTo(460, 320); PW.setAim(460, 60);
stepN(PW, 60, 0.05);           /* 3 seconds, washer never squeezed */
s = PW.state();
ok(Math.abs(s.totalDirt - d0) < 1e-9, 'dirt unchanged without spray');
ok(s.pct < 1, 'percent cleaned stays at 0 without spray');

/* ---------------- 3. pressure meter ---------------- */
console.log('pressure:');
PW = makeGame(SRC); PW.start();
PW.moveTo(460, 320); PW.setAim(460, 60); PW.setSpray(true);
stepN(PW, 20, 0.05);           /* 1s spraying */
const pDrain = PW.state().pressure;
ok(pDrain < 100, 'pressure drains while spraying (' + pDrain.toFixed(0) + ')');
PW.setSpray(false);
stepN(PW, 20, 0.05);           /* 1s idle */
ok(PW.state().pressure > pDrain, 'pressure recharges while idle');

/* ---------------- 4. win at threshold ---------------- */
console.log('win:');
PW = makeGame(SRC); PW.start();
PW.debugSetDirt(0.001);        /* a breath of grime left: ~99.9% clean */
ok(PW.state().mode === 'playing', 'still playing before the step that crosses 98%');
PW.step(0.05);
ok(PW.state().mode === 'won', 'win triggers at >= 98% cleaned');
ok(PW.state().score > 0, 'score computed on win (' + PW.state().score + ')');

/* negative control B: mutated build with an unreachable threshold must NOT win */
console.log('negative control (mutated win threshold):');
const MUT = SRC.replace('var WIN_PCT = 98;', 'var WIN_PCT = 101;');
ok(MUT !== SRC, 'mutation applied to source copy');
PW = makeGame(MUT); PW.start();
PW.debugSetDirt(0.001);
PW.step(0.05);
ok(PW.state().mode === 'playing', 'mutated build (WIN_PCT=101) does not falsely win');

/* ---------------- 5. pause freezes state ---------------- */
console.log('pause:');
PW = makeGame(SRC); PW.start();
PW.moveTo(300, 300); PW.setAim(300, 40); PW.setSpray(true);
stepN(PW, 10, 0.05);
PW.setPaused(true);
const fz = PW.state();
ok(fz.paused === true, 'paused flag set');
stepN(PW, 30, 0.05);           /* 1.5s of frames while paused */
const fz2 = PW.state();
ok(Math.abs(fz2.elapsed - fz.elapsed) < 1e-9, 'timer frozen while paused');
ok(Math.abs(fz2.totalDirt - fz.totalDirt) < 1e-9, 'grime frozen while paused');
ok(Math.abs(fz2.eric.x - fz.eric.x) < 1e-9 && Math.abs(fz2.eric.y - fz.eric.y) < 1e-9, 'Eric frozen while paused');
ok(Math.abs(fz2.pressure - fz.pressure) < 1e-9, 'pressure frozen while paused');
PW.setPaused(false);
stepN(PW, 10, 0.05);
ok(PW.state().elapsed > fz.elapsed, 'timer runs again after resume');
PW.togglePause();
ok(PW.state().paused === true, 'togglePause pauses');
PW.togglePause();
ok(PW.state().paused === false, 'togglePause resumes');

/* ---------------- 6. movement ---------------- */
console.log('movement:');
PW = makeGame(SRC); PW.start();
const x0 = PW.state().eric.x;
PW.setMove(1, 0);
stepN(PW, 10, 0.05);
ok(PW.state().eric.x > x0 + 20, 'Eric moves with input (' + x0.toFixed(0) + ' -> ' + PW.state().eric.x.toFixed(0) + ')');
PW.setMove(0, 0);

/* ---------------- 7. nozzles ---------------- */
console.log('nozzles:');
PW = makeGame(SRC); PW.start();
ok(PW.state().nozzle === 0, 'starts on the Fan nozzle');
PW.setNozzle(1);
ok(PW.state().nozzle === 1, 'setNozzle(1) selects Jet');
PW.setNozzle(2);
ok(PW.state().nozzle === 2, 'setNozzle(2) selects Turbo');
PW.setNozzle(9);
ok(PW.state().nozzle === 2, 'out-of-range nozzle ignored');
PW.setNozzle(0);
/* Jet bites a single stubborn tile harder than Fan: same tile, same
   dirt, same stubborn flag, measured per-tile so cone width can't
   blur the comparison (Fan wins on total area, Jet wins on bite). */
function tileCutWith(nozzleIdx) {
  const G = makeGame(SRC); G.start();
  G.debugTile(11, 6, 2.0, 1);           /* one known stubborn tile on a live roof */
  G.setNozzle(nozzleIdx);
  G.moveTo(11 * 40 + 20, 6 * 40 + 20 + 80);  /* park Eric 80px below it */
  G.setAim(11 * 40 + 20, 6 * 40 + 20);       /* aim dead at it */
  G.setSpray(true);
  stepN(G, 10, 0.05);                   /* half a second */
  return 2.0 - G.dirtAt(11, 6);
}
const fanCut = tileCutWith(0), jetCut = tileCutWith(1);
ok(jetCut > fanCut * 1.3, 'Jet bites stubborn grime harder than Fan (' +
  fanCut.toFixed(2) + ' vs ' + jetCut.toFixed(2) + ' in 0.5s)');
/* Jet also drinks the tank faster */
PW = makeGame(SRC); PW.start();
PW.setNozzle(1);
PW.moveTo(460, 320); PW.setAim(460, 60); PW.setSpray(true);
stepN(PW, 20, 0.05);
const jetPressure = PW.state().pressure;
PW = makeGame(SRC); PW.start();
PW.moveTo(460, 320); PW.setAim(460, 60); PW.setSpray(true);
stepN(PW, 20, 0.05);
ok(jetPressure < PW.state().pressure, 'Jet drains pressure faster than Fan');

/* ---------------- 8. live score + sparkles ---------------- */
console.log('score & juice:');
PW = makeGame(SRC); PW.start();
ok(PW.state().score === 0, 'score starts at 0');
[[460, 560], [200, 320], [700, 320]].forEach(function(pos){
  PW.moveTo(pos[0], pos[1]);
  PW.setAim(pos[0], pos[1] - 260);
  PW.setSpray(true);
  stepN(PW, 20, 0.05);
});
ok(PW.state().score > 0, 'cleaning tiles pays live score (' + PW.state().score + ')');
ok(PW.state().particles > 0, 'spray/sparkle particles are alive while working');

/* negative control C: no spray -> no score, no milestones */
PW = makeGame(SRC); PW.start();
stepN(PW, 40, 0.05);
ok(PW.state().score === 0, 'no score without spraying');
ok(PW.state().milestonesHit === 0, 'no milestones without progress');

/* ---------------- summary ---------------- */
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
