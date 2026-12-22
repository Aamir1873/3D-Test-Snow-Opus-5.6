import { LANTERNS, TREE } from './layout.js';

const $ = (s) => document.querySelector(s);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Hud {
  constructor() {
    this.marks = LANTERNS.map((l) => this.#mark('lamp', l.x, l.z));
    this.treeMark = this.#mark('tree', TREE.x, TREE.z);
    this.cards = [['N', 0], ['W', Math.PI / 2], ['S', Math.PI], ['E', -Math.PI / 2]].map(([t, a]) => { const el = document.createElement('i'); el.className = 'card'; el.textContent = t; $('#compass').append(el); return { el, a }; });
    this.pips = LANTERNS.map(() => { const el = document.createElement('i'); $('#pips').append(el); return el; });
    this.timer = 0;
  }
  #mark(kind, x, z) { const el = document.createElement('b'); el.className = kind; el.append(document.createElement('span')); $('#compass').append(el); return { el, x, z }; }
  on(id, fn) { document.querySelectorAll(`[data-act="${id}"]`).forEach((b) => b.addEventListener('click', fn)); }
  ready() { document.body.classList.add('ready'); $('#menu [data-act="play"]').focus(); }
  screen(name) { for (const s of ['menu', 'pause', 'win']) $(`#${s}`).classList.toggle('on', s === name); if (name) setTimeout(() => $(`#${name} button`)?.focus({ preventScroll: true }), 60); }
  playing(on) { document.body.classList.toggle('playing', on); }
  muted(m) { document.querySelectorAll('[data-act="mute"]').forEach((b) => { b.textContent = m ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!m)); }); }
  toast(title, text, sec = 4) {
    $('#toast h2').textContent = title; $('#toast p').textContent = text; $('#toast').classList.add('on');
    clearTimeout(this.timer); this.timer = setTimeout(() => $('#toast').classList.remove('on'), sec * 1000);
  }
  #place(el, bearing, yaw) {
    const a = wrap(yaw - bearing), x = a / 1.25; // compass spans about 140 degrees
    el.style.transform = `translateX(${(Math.max(-1, Math.min(1, x)) * 50).toFixed(2)}cqw)`; el.style.opacity = Math.abs(x) > 1.02 ? 0 : (1 - Math.abs(x) ** 3 * 0.75).toFixed(2);
    return Math.abs(a);
  }
  update(g) {
    const { x, z } = g.pos, all = g.litCount === LANTERNS.length; let best = null, bestA = 0.22;
    const put = (m, show) => { const dx = m.x - x, dz = m.z - z, a = this.#place(m.el, Math.atan2(-dx, -dz), g.yaw); if (!show) m.el.style.opacity = 0; m.el.classList.remove('aim'); if (show && a < bestA) { bestA = a; best = [m.el, Math.hypot(dx, dz)]; } };
    this.marks.forEach((m, i) => { m.el.classList.toggle('lit', g.lit[i]); put(m, !g.lit[i]); });
    put(this.treeMark, all); for (const c of this.cards) this.#place(c.el, c.a, g.yaw);
    if (best) { best[0].classList.add('aim'); best[0].firstChild.textContent = `${Math.round(best[1])} m`; }
    this.pips.forEach((p, i) => p.classList.toggle('on', i < g.litCount));
    $('#flame').style.setProperty('--f', g.flame.toFixed(3)); $('#flame').classList.toggle('low', g.flame < 0.3); $('#flame').classList.toggle('wind', g.gust.phase !== 'calm' && g.shield < 0.5 && g.flame > 0); $('#flame').setAttribute('aria-valuenow', Math.round(g.flame * 100));
    const t = g.target, tip = $('#tip'); tip.classList.toggle('on', !!t);
    if (t) { tip.style.setProperty('--h', g.hold.toFixed(3)); $('#tip span').textContent = g.flame > 0 ? `Hold to light ${t.type === 'tree' ? 'the great tree' : 'the lantern'}` : 'You need a flame to light this'; tip.classList.toggle('no', g.flame <= 0); }
  }
  win(g) {
    const m = Math.floor(g.time / 60), s = Math.floor(g.time % 60);
    $('#w-time').textContent = `${m}:${String(s).padStart(2, '0')}`; $('#w-walk').textContent = `${Math.round(g.stride)} m`; $('#w-out').textContent = g.outs === 0 ? 'Never' : g.outs === 1 ? 'Once' : `${g.outs} times`;
  }
}
