/*
 * Gravity Pile effect: pure core (no `vscode` import). Shared by the extension,
 * unit tests, and the browser preview.
 *
 * Each 1-3 character chunk detaches from the bottom up, tumbles downward with
 * slight horizontal jitter, bounces on the bottom line of the visible editor,
 * and fades out into the rest state. Reverse play rewinds the pile back up.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GravityCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const VARIANTS = 4;
  const STAGES = 20;
  const GONE = VARIANTS * STAGES;
  const TYPE_COUNT = GONE + 1;
  const NORMAL = -1;
  const FLASH = 4;
  const FLASH_TIME = 0.25;
  const DURATION = 3.2;

  const DX = [-3.6, -1.3, 1.3, 3.6];
  const ROT = [-34, -14, 14, 34];

  function hash2(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const fix = (v, d = 3) => Number(v.toFixed(d));

  function bounceProgress(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    if (p < 0.65) {
      const q = p / 0.65;
      return q * q;
    }
    if (p < 0.83) {
      const q = (p - 0.65) / 0.18;
      return 1 - 0.14 * Math.sin(q * Math.PI);
    }
    const q = (p - 0.83) / 0.17;
    return 1 - 0.045 * Math.sin(q * Math.PI);
  }

  /**
   * Split one line into 1-3 char non-space chunks with drop distance `vy`
   * to `floorLine` and deterministic timing.
   */
  function lineChunks(text, line, seed, floorLine, firstLine) {
    const out = [];
    const rand = mulberry32(Math.floor(hash2(line, 37, seed) * 4294967296));
    const n = text.length;
    const maxLen = n > 600 ? Math.ceil(n / 200) : 3;
    const span = Math.max(1, floorLine - firstLine);
    const normFromBottom = Math.min(1, Math.max(0, (floorLine - line) / span));
    let i = 0;
    while (i < n) {
      if (text[i] === ' ' || text[i] === '\t') { i++; continue; }
      let j = i;
      while (j < n && text[j] !== ' ' && text[j] !== '\t') j++;
      let k = i;
      while (k < j) {
        const len = Math.min(j - k, 1 + Math.floor(rand() * maxLen));
        const r1 = rand();
        const r2 = rand();
        const delay = 0.05 + normFromBottom * 0.85 + r1 * 0.35;
        const life = 1.2 + r2 * 0.65;
        const variant = Math.floor(rand() * VARIANTS);
        const rawVy = Math.max(0.25, (floorLine - line) - r2 * 1.5);
        const vy = Math.round(rawVy * 4) / 4;
        out.push({ start: k, end: k + len, vy, delay, life, variant });
        k += len;
      }
      i = j;
    }
    return out;
  }

  function chunkState(c, t) {
    if (t >= c.delay + c.life) return GONE;
    if (t >= c.delay) {
      const p = (t - c.delay) / c.life;
      return c.variant * STAGES + Math.min(STAGES - 1, Math.floor(p * STAGES));
    }
    return NORMAL;
  }

  function vecYOptions(vy) {
    return { textDecoration: `none; --gp-y: ${fix(vy, 2)}lh` };
  }

  function stageOptions(i, ghostOpacity) {
    if (i === GONE) return { opacity: String(ghostOpacity), textDecoration: 'none' };
    const v = Math.floor(i / STAGES);
    const k = i % STAGES;
    const p = (k + 0.5) / STAGES;
    const b = bounceProgress(p);
    const dx = DX[v] * Math.min(1, p * 1.2);
    const rot = ROT[v] * Math.min(1, p * 1.25);
    const opacity = p < 0.72 ? 1 : Math.max(0, (1 - p) / 0.28);
    return {
      opacity: String(fix(Math.max(opacity, ghostOpacity), 3)),
      textDecoration: `none; display: inline-block; ` +
        `translate: ${fix(dx, 2)}ch calc(${fix(b, 3)} * var(--gp-y, 0px)); ` +
        `rotate: ${fix(rot, 1)}deg`
    };
  }

  function flashLevel(t) {
    if (t <= 0 || t >= FLASH_TIME) return -1;
    return Math.min(FLASH - 1, Math.floor((t / FLASH_TIME) * FLASH));
  }

  function flashOptions(level) {
    const alpha = [0.1, 0.06, 0.035, 0.015][level];
    return { isWholeLine: true, backgroundColor: `rgba(200, 220, 255, ${alpha})` };
  }

  return {
    VARIANTS, STAGES, GONE, TYPE_COUNT, NORMAL, FLASH, DURATION,
    lineChunks, chunkState, vecYOptions, stageOptions, flashLevel, flashOptions
  };
});
