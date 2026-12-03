/*
 * Renderer for the Gravity Pile effect (`./gravity.js`).
 */
'use strict';

const vscode = require('vscode');
const gravity = require('./gravity');

const MARGIN = 6;

function hashRanges(list) {
  let h = list.length;
  for (const r of list) {
    h = (Math.imul(h, 31) + r.start.line * 131 + r.start.character) | 0;
    h = (Math.imul(h, 31) + r.end.line * 17 + r.end.character) | 0;
  }
  return h;
}

class GravityRenderer {
  /** @param {{ghostOpacity: number, flash: boolean}} opts */
  constructor(opts) {
    this.kind = 'gravity';
    this.opts = opts;
    this.seed = 1;
    this.entries = new Map();
    this.message = null;
    this.types = [];
    for (let i = 0; i < gravity.TYPE_COUNT; i++) {
      this.types.push(vscode.window.createTextEditorDecorationType(gravity.stageOptions(i, opts.ghostOpacity)));
    }
    this.flashTypes = [];
    for (let i = 0; i < gravity.FLASH; i++) {
      this.flashTypes.push(vscode.window.createTextEditorDecorationType(gravity.flashOptions(i)));
    }
    this.vecYTypes = new Map();
    this.msgType = vscode.window.createTextEditorDecorationType({
      before: {
        color: new vscode.ThemeColor('editorCodeLens.foreground'),
        fontStyle: 'italic',
        margin: '0 0 0 6ch'
      }
    });
  }

  get duration() { return gravity.DURATION; }

  begin(seed, editors) {
    this.seed = seed;
    this.entries.clear();
    this.message = null;
    editors.forEach((e) => this.add(e));
  }

  add(editor) {
    if (this.entries.has(editor)) return;
    this.entries.set(editor, {
      cache: new Map(),
      winKey: '',
      vecHash: new Map(),
      last: new Array(gravity.TYPE_COUNT).fill(0),
      lastFlash: -2,
      lastMsg: null
    });
  }

  sync(editors) {
    for (const ed of [...this.entries.keys()]) if (!editors.includes(ed)) this.entries.delete(ed);
    editors.forEach((e) => this.add(e));
  }

  invalidate(document) {
    for (const [ed, entry] of this.entries) {
      if (ed.document === document) { entry.cache.clear(); entry.winKey = ''; }
    }
  }

  setMessage(text) { this.message = text; }

  _vecYType(vy) {
    let t = this.vecYTypes.get(vy);
    if (!t) {
      t = vscode.window.createTextEditorDecorationType(gravity.vecYOptions(vy));
      this.vecYTypes.set(vy, t);
    }
    return t;
  }

  render(t) {
    for (const [ed, entry] of this.entries) {
      try {
        this._renderEditor(ed, entry, t);
      } catch (err) {
        this.entries.delete(ed);
      }
    }
  }

  _renderEditor(ed, entry, t) {
    const doc = ed.document;
    const vr = ed.visibleRanges;
    if (!vr.length || doc.lineCount === 0) return;
    const last = doc.lineCount - 1;
    const first = vr[0].start.line;
    const end = vr[vr.length - 1].end.line;
    const lo = Math.max(0, first - MARGIN);
    const hi = Math.min(last, end + MARGIN);
    const floorLine = Math.max(first, Math.min(last, end - 1));

    const lines = [];
    for (let line = lo; line <= hi; line++) {
      const key = `${floorLine}:${line}`;
      let chunks = entry.cache.get(key);
      if (!chunks) {
        chunks = gravity.lineChunks(doc.lineAt(line).text, line, this.seed, floorLine, first);
        entry.cache.set(key, chunks);
      }
      lines.push([line, chunks]);
    }

    const winKey = `${floorLine}|${lo}:${hi}`;
    if (winKey !== entry.winKey) {
      const groups = new Map();
      for (const [line, chunks] of lines) {
        for (const c of chunks) {
          const type = this._vecYType(c.vy);
          let ranges = groups.get(type);
          if (!ranges) { ranges = []; groups.set(type, ranges); }
          ranges.push(new vscode.Range(line, c.start, line, c.end));
        }
      }
      for (const [type] of entry.vecHash) if (!groups.has(type)) { ed.setDecorations(type, []); entry.vecHash.delete(type); }
      for (const [type, ranges] of groups) {
        const h = hashRanges(ranges);
        if (entry.vecHash.get(type) !== h) { ed.setDecorations(type, ranges); entry.vecHash.set(type, h); }
      }
      entry.winKey = winKey;
    }

    const buckets = Array.from({ length: gravity.TYPE_COUNT }, () => []);
    for (const [line, chunks] of lines) {
      for (const c of chunks) {
        const s = gravity.chunkState(c, t);
        if (s >= 0) buckets[s].push(new vscode.Range(line, c.start, line, c.end));
      }
    }
    if (t > 0) {
      if (lo > 0) buckets[gravity.GONE].push(new vscode.Range(0, 0, lo - 1, doc.lineAt(lo - 1).text.length));
      if (hi < last) buckets[gravity.GONE].push(new vscode.Range(hi + 1, 0, last, doc.lineAt(last).text.length));
    }
    for (let i = 0; i < gravity.TYPE_COUNT; i++) {
      const h = hashRanges(buckets[i]);
      if (h !== entry.last[i]) { ed.setDecorations(this.types[i], buckets[i]); entry.last[i] = h; }
    }

    const level = this.opts.flash ? gravity.flashLevel(t) : -1;
    if (level !== entry.lastFlash) {
      const whole = [new vscode.Range(lo, 0, hi, 0)];
      this.flashTypes.forEach((type, i) => ed.setDecorations(type, i === level ? whole : []));
      entry.lastFlash = level;
    }

    const msgKey = this.message ? `${this.message}@${first}` : null;
    if (msgKey !== entry.lastMsg) {
      if (this.message) {
        const mid = Math.min(last, Math.floor((first + end) / 2));
        ed.setDecorations(this.msgType, [{
          range: new vscode.Range(mid, 0, mid, 0),
          renderOptions: { before: { contentText: this.message } }
        }]);
      } else {
        ed.setDecorations(this.msgType, []);
      }
      entry.lastMsg = msgKey;
    }
  }

  clear() {
    for (const [ed, entry] of this.entries) {
      try {
        this.types.forEach((type) => ed.setDecorations(type, []));
        this.flashTypes.forEach((type) => ed.setDecorations(type, []));
        for (const [type] of entry.vecHash) ed.setDecorations(type, []);
        ed.setDecorations(this.msgType, []);
      } catch (err) { /* editor gone */ }
    }
    this.entries.clear();
  }

  dispose() {
    this.clear();
    this.types.forEach((d) => d.dispose());
    this.flashTypes.forEach((d) => d.dispose());
    this.vecYTypes.forEach((d) => d.dispose());
    this.vecYTypes.clear();
    this.msgType.dispose();
  }
}

module.exports = { GravityRenderer };
