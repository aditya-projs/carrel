// The small pleasures: welcome back, a gold mark for a finished book, dust on neglected ones, sticky notes and
// reading statistics.
import * as THREE from 'three';
import * as store from './store.js';
import { makePageMaterial } from './bookmats.js';

const DAY = 864e5;
const PAPER = ['#f7e27c', '#f4abba', '#c2e29f', '#abd4ef'];
const SIDE = 0.23; // a note's width, as a share of the page's
const PRESS = 260; // ms for a new one to be pressed down
const SOFT = { candle: 1, oil: 1.2, desk: 1.6, sun: 2, fire: 2.6, rain: 3.5 }; // the wider the source, the softer its shadows
const get = (k, d) => localStorage.getItem('carrel.' + k) ?? d;
const set = (k, v) => localStorage.setItem('carrel.' + k, v);
const el = (tag, cls, parent = document.body) => parent.appendChild(Object.assign(document.createElement(tag), { className: cls }));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const dayKey = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** 0 … 1: how dusty a book left alone this long is (none for two weeks). */
export const dustOf = (meta, now = Date.now()) => Math.max(0, Math.min(1, (now - (meta.openedAt || meta.addedAt || now) - 14 * DAY) / (46 * DAY)));

/** Totals out of the days' records. days: { 'YYYY-MM-DD': { sec, pages, books: { id: sec } } } */
export function totals(days, from = '') {
  const t = { sec: 0, pages: 0, books: {} };
  for (const [k, d] of Object.entries(days)) {
    if (k < from) continue;
    t.sec += d.sec;
    t.pages += d.pages;
    for (const [id, s] of Object.entries(d.books)) t.books[id] = (t.books[id] || 0) + s;
  }
  return t;
}
/** Days read in a row, up to today (or yesterday, today not being over). */
export function streak(days, now = new Date()) {
  const t = new Date(now);
  if (!days[dayKey(t)]) t.setDate(t.getDate() - 1);
  let n = 0;
  while (days[dayKey(t)]) {
    n++;
    t.setDate(t.getDate() - 1);
  }
  return n;
}

export class Delight {
  constructor(app) {
    this.app = app;
    this.days = JSON.parse(get('stats', '{}'));
    this.dust = new Map();
    this.lastInput = this.lastSec = this.lastPoll = 0;
    this.sheets = new Map(); // the notes of a page, painted: what is on them → texture
    this.born = new Map(); // note id → when it was stuck on
    this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.blank.needsUpdate = true;
    const last = [...app.metas].filter((m) => m.openedAt).sort((a, b) => b.openedAt - a.openedAt)[0];
    if (last) this.welcome(last.id);
    for (const type of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(type, () => (this.lastInput = performance.now()), { capture: true, passive: true });
    window.addEventListener('pointerdown', (e) => this.press(e), true);
    document.getElementById('shelf-delete').onclick = () => this.askDelete();
    document.getElementById('rb-note').onclick = () => this.setPlacing(!this.placing);
    // (the lamp that used to light itself after sunset goes out once)
    if (get('autoLamp', '') === '1') {
      set('autoLamp', '');
      if (app.lighting.room === 'desk') app.lighting.toggle('desk', false);
    }
    const loop = () => {
      this.tick(performance.now());
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  welcome(id) {
    this.last = id;
    this.app.shelf.pulled = id;
    this.tag?.remove();
    this.tag = el('button', 'welcome');
    this.tag.innerHTML = 'Continue reading';
    this.tag.onclick = () => this.app.openSelected();
    this.app.invalidate();
  }

  tick(now) {
    const { app } = this;
    const r = app.reader;
    if (r.active && !this.open) this.opened(r.entry);
    this.open = r.active;
    this.turns(r);
    // white behind the pop-ups (the page, or out of a book the wall): they are tinted black, to stand out
    document.body.classList.toggle('on-white', r.isOpen ? !this.app.lighting.dark : this.app.theme === 'light');
    this.placeTag();
    if (now - this.lastSec >= 1000) {
      this.lastSec = now;
      if (r.active && r.phase === 'reading' && !document.hidden && now - this.lastInput < 180e3) this.count(1, 0, r.meta.id);
    }
    if (now - this.lastPoll >= 500) {
      this.lastPoll = now;
      this.dressShelf();
    }
  }

  opened(entry) {
    if (this.tag) this.tag.remove();
    this.tag = null;
    this.app.shelf.pulled = null;
    this.was = null;
    const dust = this.dust.get(entry.meta.id);
    if (dust) this.puff(this.app.shelf.coverRect(entry), dust);
    this.dust.delete(entry.meta.id);
    this.strip(entry.model); // (or it is still on the shelf's copy when the book is put back)
  }

  placeTag() {
    if (!this.tag) return;
    const { shelf, reader } = this.app;
    const e = shelf.entries[shelf.selected];
    const box = e && e.meta.id === this.last && !reader.active ? shelf.coverRect(e) : null;
    this.tag.hidden = !box;
    if (box) Object.assign(this.tag.style, { left: `${(box.left + box.right) / 2}px`, top: `${Math.min(window.innerHeight - 48, box.bottom + 10)}px` });
  }

  // ------------------------------------------------------------------ pages counted, the last page
  turns(r) {
    if (!r.active || r.phase !== 'reading' || r.s === this.was) return;
    const step = this.was == null ? 0 : r.s - this.was;
    this.was = r.s;
    if (step) this.edit(null);
    if (Math.abs(step) !== 1) return;
    this.count(0, 2, r.meta.id);
    const { left, right } = r.spreadPages();
    // (read to, not jumped to)
    if (step === 1 && !r.meta.finishedAt && (r.s >= r.d.leaves || left === r.d.pages || right === r.d.pages)) {
      r.meta.finishedAt = Date.now();
      store.putBook(r.meta).catch(() => {});
      this.app.ui.toast('Finished! A gold mark for its spine', 3000);
    }
  }

  count(sec, pages, id) {
    const d = (this.days[dayKey()] ||= { sec: 0, pages: 0, books: {} });
    d.sec += sec;
    d.pages += pages;
    d.books[id] = (d.books[id] || 0) + sec;
    set('stats', JSON.stringify(this.days));
  }

  // ------------------------------------------------------------------ on the shelf: gold marks and dust
  dressShelf() {
    const { app } = this;
    for (const e of app.shelf.entries) {
      if (e === app.reader.entry) continue;
      const dust = dustOf(e.meta);
      if (dust) this.dust.set(e.meta.id, dust);
      else this.dust.delete(e.meta.id);
      if (!e.model) continue;
      const key = `${e.meta.finishedAt ? 1 : 0}|${dust.toFixed(1)}`;
      if (e.model.worn === key) continue;
      this.strip(e.model);
      e.model.worn = key;
      const extras = (e.model.extras = []);
      const box = new THREE.Box3();
      for (const m of e.model.group.children) {
        if (!m.isMesh) continue;
        m.updateMatrix();
        m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix));
      }
      if (box.isEmpty()) continue;
      const { d } = e;
      const thick = box.max.z - box.min.z;
      const add = (geo, mat, x, y, z, turn = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.rotation.y = turn;
        e.model.group.add(m);
        extras.push(m);
      };
      const spine = box.min.x - 0.04;
      const mid = (box.min.z + box.max.z) / 2;
      if (e.meta.finishedAt) add(new THREE.CircleGeometry(Math.min(0.55, thick * 0.3), 24), new THREE.MeshBasicMaterial({ color: 0xe0b04a }), spine - 0.02, -d.Hc / 2 + 2, mid, -Math.PI / 2);
      if (dust) {
        const veil = (w, h) => new THREE.MeshBasicMaterial({ map: specks(w / h), transparent: true, depthWrite: false, opacity: 0.25 + 0.5 * dust });
        add(new THREE.PlaneGeometry(thick * 0.8, d.Hc * 0.96), veil(thick, d.Hc), spine, 0, mid, -Math.PI / 2);
        add(new THREE.PlaneGeometry(d.Wc * 0.96, d.Hc * 0.96), veil(d.Wc, d.Hc), d.jb + d.Wc / 2, 0, box.max.z + 0.04);
      }
      app.invalidate();
    }
  }

  strip(model) {
    if (!model) return;
    for (const m of model.extras || []) this.drop(m);
    model.extras = [];
    model.worn = '';
  }

  drop(m) {
    m.removeFromParent();
    m.geometry.dispose();
    m.material.map?.dispose();
    m.material.dispose();
  }

  /** The dust blows off. */
  puff(box, amount) {
    if (!box) return;
    const c = el('canvas', 'puff');
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const x = c.getContext('2d');
    const bits = Array.from({ length: Math.round(200 + 400 * amount) }, () => ({ x: box.left + Math.random() * (box.right - box.left), y: box.top + Math.random() * (box.bottom - box.top), vx: 120 + Math.random() * 380, vy: -90 + Math.random() * 140, r: 0.7 + Math.random() * 2.4 }));
    const t0 = performance.now();
    const step = (now) => {
      const t = (now - t0) / 1000;
      if (t > 1.3) return c.remove();
      x.clearRect(0, 0, c.width, c.height);
      x.fillStyle = `rgba(196,184,164,${0.8 * (1 - t / 1.3)})`;
      for (const b of bits) {
        x.beginPath();
        x.arc(b.x + b.vx * t, b.y + b.vy * t + 60 * t * t, b.r * (1 + t), 0, 7);
        x.fill();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------ sticky notes
  // A note is a square of paper on the leaf itself: its own little grid follows the leaf's, so it bends and turns over
  // with the page, on whichever face it was stuck to.
  setPlacing(on) {
    this.placing = on;
    document.body.classList.toggle('placing', on);
    document.getElementById('rb-note').setAttribute('aria-pressed', String(on));
    if (on) this.app.ui.toast('Click a page to stick a note', 2200);
  }

  /** The note under a point of a page. */
  noteAt(hit) {
    const { d, meta } = this.app.reader;
    return [...(meta.notes || [])].reverse().find((n) => n.page === hit.page && Math.abs(hit.uvx - n.x) < SIDE / 2 && Math.abs(hit.uvy - n.y) < (SIDE * d.Wp) / d.Hp / 2);
  }

  /** A point of a page, kept far enough in that the whole note is on the paper. */
  within(hit) {
    const { d } = this.app.reader;
    const [mx, my] = [SIDE / 2 + 0.01, (SIDE * d.Wp) / d.Hp / 2 + 0.01];
    const keep = (v, m) => +Math.min(1 - m, Math.max(m, v)).toFixed(4);
    return { page: hit.page, x: keep(hit.uvx, mx), y: keep(hit.uvy, my) };
  }

  /** Delete the book in front, once it has been said twice (there is no getting it back). */
  askDelete() {
    const meta = !this.app.reader.isOpen && this.app.currentMeta();
    if (!meta) return;
    const gone = setTimeout(() => this.app.ui.hideToast(), 6000);
    this.app.ui.offer(`Delete “${meta.title}” and its notes?`, 'Delete').then((yes) => {
      clearTimeout(gone);
      if (!yes) return;
      this.app.ui.hideToast();
      this.app.removeBook(meta);
    });
  }

  /** Is the hand at this spot busy with a note? */
  holds(x, y) {
    if (this.placing || this.held) return true;
    const r = this.app.reader;
    const hit = r.active && r.meta.notes?.length && r.hitPage(x, y);
    return !!(hit && this.noteAt(hit));
  }

  /** Off the paper and past the boards: let go here and the note is thrown away. */
  outside(x, y) {
    const { d } = this.app.reader;
    const at = this.app.reader.bookPoint(x, y);
    return !at || Math.abs(at.x) > d.Wp * 1.02 || Math.abs(at.y) > (d.Hp / 2) * 1.03;
  }

  /** The note in the hand, on its way out: a label at the pointer says what letting go will do. */
  bin(note, x, y) {
    if (!note) {
      this.binEl?.remove();
      this.binEl = null;
      return;
    }
    if (!this.binEl) {
      this.binEl = el('div', 'pop note-bin');
      el('i', '', this.binEl).style.background = PAPER[note.c];
      el('span', '', this.binEl).textContent = '🗑 Release to delete';
    }
    Object.assign(this.binEl.style, { left: `${Math.min(window.innerWidth - 200, x + 14)}px`, top: `${Math.min(window.innerHeight - 50, y + 14)}px` });
  }

  throwAway(note) {
    const { meta } = this.app.reader;
    meta.notes = meta.notes.filter((n) => n !== note);
    store.putBook(meta).catch(() => {});
    const gone = setTimeout(() => this.app.ui.hideToast(), 6000);
    this.app.ui.offer('Note deleted', 'Undo').then((undo) => {
      clearTimeout(gone);
      if (!undo) return;
      (meta.notes ||= []).push(note);
      store.putBook(meta).catch(() => {});
      this.app.ui.hideToast();
      this.app.invalidate();
    });
  }

  /** Held: a drag peels the note off and sticks it down elsewhere; a click opens it to write on. */
  grab(note, e) {
    const r = this.app.reader;
    const from = [e.clientX, e.clientY];
    // (where on the note it was taken hold of)
    const at = r.hitPage(...from);
    const off = [note.x - at.uvx, note.y - at.uvy];
    const was = { page: note.page, x: note.x, y: note.y };
    r.hover.target = 0;
    const move = (m) => {
      m.stopPropagation(); // (the book lies still under a note in the hand)
      if (!this.held && Math.hypot(m.clientX - from[0], m.clientY - from[1]) < 6) return;
      this.held = note.id;
      document.body.classList.add('peeling');
      this.out = this.outside(m.clientX, m.clientY);
      this.bin(this.out && note, m.clientX, m.clientY);
      const hit = !this.out && r.hitPage(m.clientX, m.clientY);
      if (hit) Object.assign(note, this.within({ page: hit.page, uvx: hit.uvx + (hit.page === note.page ? off[0] : 0), uvy: hit.uvy + off[1] }));
      this.app.invalidate();
    };
    const drop = (u) => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', drop, true);
      window.removeEventListener('pointercancel', drop, true);
      document.body.classList.remove('peeling');
      if (!this.held) return this.edit(note, ...from);
      this.held = null;
      this.bin(null);
      const out = this.out;
      this.out = false;
      if (out) {
        Object.assign(note, was); // (Undo puts it back where it was)
        if (u.type === 'pointerup') this.throwAway(note);
        return this.app.invalidate();
      }
      this.born.set(note.id, performance.now() - PRESS / 2); // (pressed down again)
      // (the one last stuck down lies on top)
      r.meta.notes = [...r.meta.notes.filter((n) => n !== note), note];
      store.putBook(r.meta).catch(() => {});
      this.app.invalidate();
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', drop, true);
    window.addEventListener('pointercancel', drop, true);
  }

  press(e) {
    const r = this.app.reader;
    if (this.editor && !this.editor.contains(e.target)) this.edit(null);
    if (e.target !== this.app.canvas || !r.active) return;
    const hit = r.hitPage(e.clientX, e.clientY);
    let note = hit && !r.tool && this.noteAt(hit);
    if (this.placing) {
      this.setPlacing(false);
      if (!hit) return;
      note = { id: Date.now().toString(36), ...this.within(hit), c: 0, t: '' };
      (r.meta.notes ||= []).push(note);
      this.born.set(note.id, performance.now());
      store.putBook(r.meta).catch(() => {});
      this.edit(note, e.clientX, e.clientY);
    } else if (note) this.grab(note, e);
    if (!note) return;
    e.stopPropagation();
    e.preventDefault();
    this.app.invalidate(); // (the note is put on its leaf when the frame is drawn)
  }

  /** Give every leaf its notes (the page's own shader lays them on it: lit, shaded and turned with the paper). */
  /** The shadows the lights throw: [to (1: right, −1: left), how strong, how soft]. One away from each side lit. */
  shadows() {
    const L = this.app.lighting;
    const by = new Map();
    for (const s of L.active.filter((s) => s.isBurning)) {
      const to = -L.sideOf(s.id);
      const b = L.store.settings[s.id].brightness ?? 1;
      if (!by.has(to) || b > by.get(to)[0]) by.set(to, [b, SOFT[s.id] || 1.5]);
    }
    if (!by.size) return [[-1, 1, 1.5]];
    const all = [...by.values()].reduce((t, [b]) => t + b, 0);
    // (with light from both sides each fills in the other's shadow, so both are fainter)
    return [...by].map(([to, [b, soft]]) => [to, by.size > 1 ? +(0.35 + (0.65 * b) / all).toFixed(2) : 1, soft]);
  }

  stickNotes(r) {
    const used = new Set();
    const lights = this.shadows();
    const now = performance.now();
    let settling = false;
    for (const leaf of r.leafOf.values()) {
      const maps = [this.blank, this.blank];
      const sides = r.active && r.meta.notes?.length ? r.sidesOf(leaf.k) : [];
      [0, 1].forEach((face) => {
        const notes = sides[face] ? r.meta.notes.filter((n) => n.page === sides[face] && !(this.out && n.id === this.held)) : [];
        // a note held by the crease throws its shadow across it, onto the facing page
        const { left, right } = this.held ? r.spreadPages() : {};
        const [here, facing] = face ? [left, right] : [right, left];
        const over = this.held && !this.out && sides[face] === here && r.meta.notes.find((n) => n.id === this.held && n.page === facing);
        if (!notes.length && !over) return;
        const ages = notes.map((n) => (n.id === this.held ? 0.3 : Math.min(1, (now - (this.born.get(n.id) ?? -1e9)) / PRESS)));
        settling ||= ages.some((a, i) => a < 1 && notes[i].id !== this.held);
        // one picture per page, painted over when its notes change: new ones each time ran the app out of them, and a
        // picture that fails to load is read as solid black
        const key = `${r.meta.id}|${face}|${sides[face]}`;
        const look = notes.map((n, i) => [n.id, n.c, n.t, n.x, n.y, ages[i].toFixed(2)].join(':')).join('|') + (over ? `+${over.x}:${over.y}` : '') + `/${lights}`;
        let tex = this.sheets.get(key);
        if (!tex) {
          const c = document.createElement('canvas');
          c.width = 1024;
          c.height = Math.round((1024 * r.d.Hp) / r.d.Wp);
          tex = new THREE.CanvasTexture(c);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          this.sheets.set(key, tex);
        }
        if (tex.userData.look !== look) {
          tex.userData.look = look;
          const c = tex.image;
          const x = c.getContext('2d');
          x.clearRect(0, 0, c.width, c.height);
          // (on the back the leaf's uv runs from the fore-edge)
          // (g: how far across the spread, −1 the left edge … 1 the right)
          notes.forEach((n, i) => drawNote(x, n, (face ? 1 - n.x : n.x) * c.width, (1 - n.y) * c.height, SIDE * c.width, ages[i], face ? -n.x : n.x, lights));
          if (over) drawNote(x, over, (face ? 1 + over.x : -over.x) * c.width, (1 - over.y) * c.height, SIDE * c.width, 0.3, face ? over.x : -over.x, lights, true);
          x.clearRect(0, c.height - 4, 4, 4); // (that corner stays clear: the shader takes ink there for a failed picture)
          tex.needsUpdate = true;
        }
        maps[face] = tex;
        used.add(key);
      });
      this.cover(leaf, maps);
    }
    for (const [key, tex] of this.sheets)
      if (!used.has(key)) {
        tex.dispose();
        tex.image.width = tex.image.height = 0; // (give its memory back now)
        this.sheets.delete(key);
      }
    if (settling) this.app.invalidate();
  }

  /** Lay a leaf's notes over it: its own geometry drawn once more, lit by the same code as the page. */
  cover(leaf, [front, back]) {
    let m = leaf.sticker;
    if (front === this.blank && back === this.blank) {
      if (m) m.visible = false;
      return;
    }
    if (!m) {
      const u = { ...leaf.u, mapFront: { value: null }, mapBack: { value: null }, inkFront: { value: this.blank }, inkBack: { value: this.blank } };
      // (a material for each face, resting and in the air, as the leaf itself has)
      const [rest, air] = [false, true].map((up) => [false, true].map((back) => {
        const mat = makePageMaterial(this.app.shared.paper, u, up, back);
        // (only just over its own leaf: a leaf landed on top of it, 4 units nearer, must hide it)
        Object.assign(mat, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: up ? -1 : 0, polygonOffsetUnits: up ? -5 : -1 });
        mat.defines.NOTE = 1;
        return mat;
      }));
      const materials = { rest, air };
      m = leaf.sticker = new THREE.Mesh(leaf.mesh.geometry, materials.rest[0]);
      m.frustumCulled = false;
      m.userData = { u, materials };
      leaf.mesh.add(m);
    }
    const { u, materials } = m.userData;
    u.mapFront.value = front;
    u.mapBack.value = back;
    m.material = leaf.mesh.material === leaf.airMat ? materials.air : materials.rest[leaf.mesh.material === leaf.restMat[1] ? 1 : 0];
    m.renderOrder = leaf.mesh.renderOrder;
    m.visible = true;
  }

  /** Write on a note, or change its colour: the paper shows it as you go. */
  edit(note, x, y) {
    this.editor?.remove();
    this.editor = null;
    if (!note) return;
    const meta = this.app.reader.meta;
    const save = () => store.putBook(meta).catch(() => {});
    const box = (this.editor = el('div', 'pop note-edit'));
    const text = el('textarea', '', box);
    text.value = note.t;
    text.placeholder = 'Write on the note…';
    text.oninput = () => {
      note.t = text.value;
      this.app.invalidate();
      clearTimeout(this.saveT);
      this.saveT = setTimeout(save, 400);
    };
    text.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.edit(null);
        save();
      }
    };
    const row = el('div', 'row', box);
    PAPER.forEach((colour, i) => {
      const b = el('button', 'dot', row);
      b.style.background = colour;
      b.setAttribute('aria-label', `Colour ${i + 1}`);
      b.onclick = () => ((note.c = i), this.app.invalidate(), save());
    });
    const del = el('button', 'btn', row);
    del.textContent = 'Delete';
    del.onclick = () => {
      meta.notes = meta.notes.filter((o) => o !== note);
      this.edit(null);
      this.app.invalidate();
      save();
    };
    const done = el('button', 'btn', row);
    done.textContent = 'Done';
    done.onclick = () => (this.edit(null), save());
    Object.assign(box.style, { left: `${Math.max(10, Math.min(window.innerWidth - 270, x + 40))}px`, top: `${Math.max(60, Math.min(window.innerHeight - 230, y - 60))}px` });
    setTimeout(() => text.focus(), 0);
  }

  // ------------------------------------------------------------------ statistics and the year
  openStats() {
    const now = new Date();
    const year = String(now.getFullYear());
    const time = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
    const week = new Date(now);
    week.setDate(week.getDate() - 6);
    const [today, seven, all, yr] = [dayKey(now), dayKey(week), '', `${year}-01-01`].map((from) => totals(this.days, from));
    const bars = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - 13 + i);
      return { d, sec: this.days[dayKey(d)]?.sec || 0 };
    });
    const top = Math.max(60, ...bars.map((b) => b.sec));
    const title = (id) => this.app.metas.find((m) => m.id === id)?.title;
    const fav = Object.entries(yr.books).filter(([id]) => title(id)).sort((a, b) => b[1] - a[1])[0];
    const done = this.app.metas.filter((m) => m.finishedAt && new Date(m.finishedAt).getFullYear() === now.getFullYear());
    const line = (k, v) => `<div class="line"><span>${k}</span><span class="quiet">${v}</span></div>`;
    this.app.ui.openPanel(
      'stats',
      'Statistics',
      `<section><h3>Reading</h3>${line('Today', `${time(today.sec)} · ${today.pages} pages`)}${line('Last 7 days', `${time(seven.sec)} · ${seven.pages} pages`)}${line('All time', `${time(all.sec)} · ${all.pages} pages`)}${line('Days in a row', streak(this.days))}
       <div class="bars">${bars.map((b) => `<i style="height:${Math.max(2, (100 * b.sec) / top)}%" title="${b.d.toDateString()}: ${time(b.sec)}"></i>`).join('')}</div></section>
       <section><h3>${year} in books</h3>${line('Pages read', yr.pages)}${line('Time reading', time(yr.sec))}${line('Books finished', done.length)}${line('Favourite', fav ? esc(title(fav[0])) : '—')}
       ${done.map((m) => `<p class="quiet">● ${esc(m.title)}</p>`).join('')}</section>`,
    );
  }

}

/** A number from 0 to 1 that a note keeps: its own crookedness. */
const chance = (id, k) => {
  let h = 2166136261 ^ k;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

/**
 * A square of note paper, s wide, at (cx, cy) on a page's sheet of notes. Stuck along its top, the rest of it stands a
 * little off the page: its shadow widens toward the foot and most under the corners, which curl. `age` 0 → 1 as it is
 * pressed on. A shadow falls
 * away from each light (`lights`: which way, how strong), longer the farther from it (`g`, across the spread).
 */
function drawNote(x, note, cx, cy, s, age, g, lights, shadowOnly) {
  const up = 1 - age * (2 - age); // (still above the page)
  const h = s / 2;
  const lean = (chance(note.id, 1) - 0.5) * 0.09;
  const curl = s * (0.012 + 0.014 * chance(note.id, 2));
  const shape = () => {
    x.beginPath();
    x.moveTo(-h, -h);
    x.lineTo(h, -h);
    x.quadraticCurveTo(h - s * 0.006, 0, h + curl * 0.4, h - curl);
    x.quadraticCurveTo(0, h + curl * 0.9, -h - curl * 0.3, h - curl * 0.6);
    x.quadraticCurveTo(-h + s * 0.006, 0, -h, -h);
    x.closePath();
  };
  x.save();
  x.translate(cx, cy - up * s * 0.08);
  x.rotate(lean);
  x.scale(1 + up * 0.1, 1 + up * 0.1);
  // shadows: a tight one where it touches, a soft one that falls further under the free foot
  const passes = [[s * 0.012, s * 0.004, 0.35, -h], [s * (0.07 + up * 0.1), s * (0.035 + up * 0.1), 0.42, -h * 0.2]];
  for (const [to, strength, soft] of lights)
   for (const [blur, drop, dark, from] of passes) {
    x.save();
    x.shadowColor = `rgba(20,14,6,${dark * strength})`;
    x.shadowBlur = from === -h ? blur : blur * soft; // (where it touches it stays crisp under any light)
    x.shadowOffsetX = 4096 + to * (1 + 0.25 * to * g) * (0.07 * s * (from === -h ? 0.25 : 1) + up * 110); // (lifted a finger's height, it moves out a little)
     // (only the shadow is drawn: the shape itself is off the canvas)
    x.shadowOffsetY = drop;
    const away = 4096 / (1 + up * 0.1); // (the lifted note is drawn larger: without this its shadow lands to one side)
    x.translate(-away * Math.cos(lean), away * Math.sin(lean));
    x.beginPath();
    x.moveTo(-h * 0.96, from);
    x.lineTo(h * 0.96, from);
    x.lineTo(h + curl * 0.8, h);
    x.quadraticCurveTo(0, h - curl * 1.4, -h - curl * 0.8, h);
    x.closePath();
    x.fill();
    x.restore();
  }
  if (shadowOnly) return x.restore();
  shape();
  x.fillStyle = PAPER[note.c];
  x.fill();
  x.clip();
  // the glued band lies flat; below it the paper rises into the light, and turns from it at the very foot
  const down = x.createLinearGradient(0, -h, 0, h);
  for (const [at, c] of [[0, 'rgba(120,90,20,0.08)'], [0.17, 'rgba(120,90,20,0.04)'], [0.27, 'rgba(255,255,255,0.11)'], [0.42, 'rgba(255,255,255,0)'], [0.72, 'rgba(255,255,255,0)'], [0.9, 'rgba(255,255,255,0.20)'], [1, 'rgba(90,60,10,0.14)']]) down.addColorStop(at, c);
  x.fillStyle = down;
  x.fillRect(-s, -s, 2 * s, 2 * s);
  for (const side of [-1, 1]) {
    const corner = x.createRadialGradient(side * h, h, 0, side * h, h, s * 0.34);
    corner.addColorStop(0, 'rgba(255,255,255,0.28)');
    corner.addColorStop(0.55, 'rgba(120,80,10,0.07)');
    corner.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = corner;
    x.fillRect(-s, -s, 2 * s, 2 * s);
  }
  // words, by hand: smaller the more there are, no two lines quite level
  let size = s * 0.12;
  let lines;
  for (;;) {
    x.font = `${size}px "Noteworthy", "Marker Felt", cursive`;
    lines = [];
    for (const para of note.t.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const more = line ? `${line} ${word}` : word;
        if (line && x.measureText(more).width > s * 0.86) (lines.push(line), (line = word));
        else line = more;
      }
      lines.push(line);
    }
    if (lines.length * size * 1.3 <= s * 0.7 || size < s * 0.065) break;
    size *= 0.9;
  }
  x.fillStyle = 'rgba(24,30,74,0.92)';
  x.textBaseline = 'middle';
  lines.slice(0, Math.floor((s * 0.74) / (size * 1.3))).forEach((line, i) => {
    x.save();
    x.translate(-s * 0.43 + (chance(note.id, 7 + i) - 0.5) * s * 0.02, -h + s * 0.29 + i * size * 1.3);
    x.rotate((chance(note.id, 30 + i) - 0.5) * 0.035);
    x.fillText(line, 0, 0, s * 0.86);
    x.restore();
  });
  x.restore();
}

/** A haze of pale specks. */
function specks(aspect) {
  const c = document.createElement('canvas');
  c.width = Math.max(32, Math.round(256 * aspect));
  c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(190,178,158,0.28)';
  x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < c.width * 6; i++) {
    x.fillStyle = `rgba(212,200,178,${0.15 + Math.random() * 0.4})`;
    x.fillRect(Math.random() * c.width, Math.random() ** 1.5 * c.height, 0.8 + Math.random(), 0.8 + Math.random());
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
