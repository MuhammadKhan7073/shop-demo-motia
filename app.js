/* Shop site kit. All shop details come from the JSON in the page, which build.py makes from shop.toml. */
const SHOP = JSON.parse(document.querySelector('#shop').textContent);
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = (box, key, val) => { try { if (val === undefined) return box.getItem(SHOP.slug + key); box.setItem(SHOP.slug + key, val); } catch (e) { return null; } };
let lang = SHOP.languages.includes('ur') && store(localStorage, '-lang') === 'ur' ? 'ur' : 'en';
const say = pair => pair[lang === 'ur' ? 1 : 0] || pair[0];
const word = (key, fill = {}) => say(SHOP.words[key]).replace(/\{(\w)\}/g, (_, k) => fill[k]);
const money = n => 'Rs ' + n.toLocaleString('en-US');
const ITEMS = SHOP.menu.flatMap(g => g.items);
const selected = new Set((() => { try { return JSON.parse(store(sessionStorage, '-list') || '[]'); } catch (e) { return []; } })().filter(id => ITEMS.some(i => i.id === id)));
const chosen = () => ITEMS.filter(i => selected.has(i.id));
const sum = () => chosen().reduce((a, i) => a + i.price * many(i.id), 0);
const save = () => store(sessionStorage, '-list', JSON.stringify([...selected]));

/* A food shop: every dish has a number. A salon or barber list has each service once. */
const ORDER = SHOP.order, counts = new Map();
if (ORDER) {
  try { for (const [id, n] of JSON.parse(store(sessionStorage, '-counts') || '[]')) if (selected.has(id) && Number.isInteger(n) && n > 0) counts.set(id, Math.min(n, ORDER.most)); } catch (e) {}
}
const many = id => ORDER ? counts.get(id) || 1 : 1;
const pieces = () => chosen().reduce((a, i) => a + many(i.id), 0);
function setMany(id, n) {
  n = Math.max(0, Math.min(ORDER.most, Math.round(n) || 0));
  if (n) { selected.add(id); counts.set(id, n); } else { selected.delete(id); counts.delete(id); }
  store(sessionStorage, '-counts', JSON.stringify([...counts])); save(); refresh(true);
}
let way = ORDER ? ORDER.ways[0] : '';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const sheet = $('#sheet'), counter = $('#counter');

/* ---------- Menu: a board with everything, or tabs ---------- */
let group = 0;
function buildMenu() {
  if (ORDER) return buildOrder();
  const out = $('#menu'), tabs = SHOP.layout === 'tabs';
  out.replaceChildren();
  if (tabs) {
    const bar = el('div', 'tabs'); bar.setAttribute('role', 'group');
    SHOP.menu.forEach((g, i) => {
      const b = el('button', 'tab', say(g.name)); b.type = 'button'; b.setAttribute('aria-pressed', String(i === group));
      b.addEventListener('click', () => { group = i; buildMenu(); showPic(SHOP.menu[i].items[0].id); $$('.tab')[i].focus({ preventScroll: true }); });
      bar.append(b);
    });
    out.append(bar);
  }
  SHOP.menu.forEach((g, i) => {
    if (tabs && i !== group) return;
    const box = el('section', 'group'); if (!tabs) box.append(el('h3', 'big', say(g.name)));
    const ul = el('ul');
    g.items.forEach(it => {
      const b = el('button', 'row'); b.type = 'button'; b.dataset.id = it.id;
      b.append(el('span', 'row-name', say(it.name)), el('span', 'row-price', money(it.price)), el('span', 'pick'));
      const li = el('li'); li.append(b); ul.append(li);
    });
    box.append(ul); out.append(box);
  });
  marks();
}
const marks = () => ORDER ? orderMarks() : $$('.row').forEach(r => r.setAttribute('aria-pressed', String(selected.has(r.dataset.id))));
const peek = e => { const r = e.target.closest('.row'); if (r) showPic(r.dataset.id); };
['pointerover', 'pointerdown', 'focusin'].forEach(t => $('#menu').addEventListener(t, e => { if (t !== 'pointerover' || e.pointerType === 'mouse') peek(e); }));
$('#menu').addEventListener('click', e => {
  const r = e.target.closest('.row'); if (!r || ORDER) return;
  const id = r.dataset.id;
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  save(); refresh(true); showPic(id);
});

/* ---------- The service you touch fills the picture ---------- */
let shown = '', front = 0;
const pics = new Map();
function pic(name) {
  if (!pics.has(name)) { const i = new Image(), c = { ready: false }; i.src = `assets/${name}.webp`; c.src = i.src; c.img = i; c.done = i.decode().then(() => { c.ready = true; }, () => {}); pics.set(name, c); }
  return pics.get(name);
}
function showPic(id) {
  if (ORDER) return;
  const name = ITEMS.find(i => i.id === id).photo;
  if (!name || name === shown) return;
  shown = name; front = 1 - front;
  const layers = $$('#stage img'), c = pic(name), top = layers[front];
  top.src = c.ready ? c.src : SHOP.tiny[name];          // a tiny blurred one first, never a wait
  if (!c.ready) c.done.then(() => { if (shown === name && c.ready) top.src = c.src; });
  layers[1 - front].classList.remove('on');
  requestAnimationFrame(() => { if (shown === name) top.classList.add('on'); });
}
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); if (!shown) showPic(ITEMS[0].id); } }, { rootMargin: '500px' }).observe($('#services'));
addEventListener('load', () => setTimeout(async () => {
  if (navigator.connection && navigator.connection.saveData) return;
  if (!ORDER) for (const i of ITEMS) if (i.photo) await pic(i.photo).done;
}, 600));

/* ---------- List, total, WhatsApp, counter ---------- */
function message() {
  if (ORDER) return orderMessage();
  const lines = chosen().map((i, n) => `${n + 1}. ${i.name[0]}: ${money(i.price)}`).join('\n');
  return `${SHOP.demo ? 'DEMO, not a real shop.\n' : ''}Hello ${SHOP.name[0]}, I would like:\n\n${lines}\n\nTotal: ${money(sum())}\n\nMy name:\nDay and time:`;
}
function listInto(ul, remove) {
  if (ORDER) return orderList(ul, remove);
  ul.replaceChildren(...chosen().map(i => {
    const li = el('li'); li.append(el('span', '', say(i.name)), el('strong', '', money(i.price)));
    if (remove) {
      const b = el('button', 'remove', '\u2212'); b.type = 'button'; b.setAttribute('aria-label', word('remove') + ' ' + say(i.name));
      b.addEventListener('click', () => { selected.delete(i.id); save(); refresh(true); if (!selected.size) sheet.close(); });
      li.append(b);
    }
    return li;
  }));
}
let liveT;
function refresh(announce) {
  const n = pieces(), total = money(sum());
  marks(); listInto($('#sheetList'), true); listInto($('#counterList'), false);
  $('#barCount').textContent = word(ORDER && n === 1 ? 'picked_one' : 'picked', { n }); $('#bar').hidden = !n;
  document.body.classList.toggle('has-bar', !!n);
  ['#barTotal', '#sheetTotal', '#counterTotal'].forEach(s => { $(s).textContent = total; });
  // a demo has no number: WhatsApp then lets you choose who gets it
  if (SHOP.whatsapp || SHOP.demo) { $('#send').href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(message())}`; $('#send').hidden = false; }
  if (announce) { clearTimeout(liveT); liveT = setTimeout(() => { $('#live').textContent = `${word('picked', { n })}${lang === 'ur' ? '،' : ','} ${word('total')} ${total}`; }, 600); }
}
$('#showList').addEventListener('click', () => sheet.showModal());
$('#toCounter').addEventListener('click', () => { sheet.close(); counter.showModal(); });
$('#counterBack').addEventListener('click', () => { counter.close(); sheet.showModal(); });
$('#clear').addEventListener('click', () => { selected.clear(); counts.clear(); if (ORDER) store(sessionStorage, '-counts', '[]'); save(); refresh(true); sheet.close(); });
$('[data-close]').addEventListener('click', () => sheet.close());

/* The phone's Back button closes an open sheet instead of leaving the site. */
let step = false;
const watch = () => {
  const open = !!$('dialog[open]'); document.documentElement.classList.toggle('locked', open);
  if (open && !step) { step = true; history.pushState({ sheet: 1 }, ''); } else if (!open && step) { step = false; history.back(); }
};
addEventListener('popstate', () => { if (step) { step = false; $$('dialog[open]').forEach(d => d.close()); } });
[sheet, counter].forEach(d => { d.addEventListener('click', e => { if (e.target === d) d.close(); }); new MutationObserver(watch).observe(d, { attributes: true, attributeFilter: ['open'] }); });



/* ---------- Open now, any hours, past midnight and two shifts included ---------- */
const DAY = 1440, KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const spans = d => { const v = SHOP.hours[KEYS[(d + 7) % 7]]; return !v || v === 'closed' ? [] : v.split(',').map(s => { let [a, b] = s.trim().split('-').map(mins); return [a, b <= a ? b + DAY : b]; }); };
const clock = m => { m %= DAY; const h = m / 60 | 0, r = m % 60, q = r ? ':' + String(r).padStart(2, '0') : ''; if (lang === 'ur') return `${h < 5 || h > 19 ? 'رات' : h < 12 ? 'صبح' : h < 16 ? 'دن' : 'شام'} ${h % 12 || 12}${q} بجے`; return `${h % 12 || 12}${r ? ':' + String(r).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
function openState(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: SHOP.timezone }).formatToParts(now).map(x => [x.type, x.value]));
  const d = KEYS.indexOf(p.weekday.toLowerCase()), m = p.hour * 60 + +p.minute;
  for (const [a, b] of spans(d)) if (m >= a && m < b) return { open: true, till: b };
  for (const [, b] of spans(d - 1)) if (m + DAY < b) return { open: true, till: b };
  for (let k = 0; k < 8; k++) for (const [a] of spans(d + k)) if (k || a > m) return { open: false, at: a, k, day: (d + k) % 7 };
  return { open: false };
}
function showOpen() {
  const s = openState(), box = $('#open');
  box.hidden = false; box.classList.toggle('is-open', s.open); document.documentElement.classList.toggle('shop-closed', !s.open);
  box.children[0].textContent = word(s.open ? 'open' : 'closed');
  box.children[1].textContent = s.open ? word('open_until', { t: clock(s.till) }) : s.at === undefined ? '' : s.k ? word('opens_day', { d: word('days').split('|')[s.day], t: clock(s.at) }) : word('opens', { t: clock(s.at) });
}
setInterval(showOpen, 30000);

/* ---------- English and Urdu ---------- */
function setLang(to) {
  lang = to; store(localStorage, '-lang', to);
  const ur = to === 'ur', root = document.documentElement; root.lang = to; root.dir = ur ? 'rtl' : 'ltr';
  $$('[data-ur]').forEach(n => { n.dataset.en ??= n.textContent; n.textContent = ur ? n.dataset.ur : n.dataset.en; });
  if ($('#lang')) { $('#lang').textContent = ur ? 'English' : 'اردو'; $('#lang').lang = ur ? 'en' : 'ur'; }
  document.title = say(SHOP.title);
  buildMenu(); refresh(false); showOpen(); dispatchEvent(new Event('shoplang'));
}
if ($('#lang')) $('#lang').addEventListener('click', () => setLang(lang === 'ur' ? 'en' : 'ur'));
setLang(lang);

/* ---------- Opening: how far the visitor has pulled, 0 to 1 ---------- */
const gate = $('#home'), animated = document.documentElement.classList.contains('js');
const pulled = () => Math.min(1, Math.max(0, scrollY / Math.max(1, gate.offsetHeight - innerHeight)));
function onPull(draw) {
  if (!animated) return;
  let due = false, was = -1;
  const run = () => { due = false; const p = pulled(); if (p !== was) { was = p; draw(p); document.documentElement.classList.toggle('inside', p > .7); } };
  addEventListener('scroll', () => { if (!due) { due = true; requestAnimationFrame(run); } }, { passive: true });
  addEventListener('resize', run); run();
  const b = $('#comeIn');
  if (b) b.addEventListener('click', () => {
    const from = scrollY, to = gate.offsetHeight - innerHeight, t0 = performance.now(); let stop = false;
    const quit = () => { stop = true; }; ['wheel', 'touchstart'].forEach(t => addEventListener(t, quit, { once: true, passive: true }));
    const go = t => { if (stop) return; const k = Math.min(1, (t - t0) / 1150), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; scrollTo({ top: from + (to - from) * e, behavior: 'instant' }); if (k < 1) requestAnimationFrame(go); };
    requestAnimationFrame(go);
  });
}

/* ---------- Opening: strings of flowers ---------- */
if (animated) {
  const box = $('#flowers'), cv = box.querySelector('canvas'), g = cv.getContext('2d'), tag = $('#tag');
  const art = new Image(); art.src = 'assets/flowers.webp';
  let W, H, D, strings = [], pull = 0, eased = 0, raf = 0, last = 0, wind = 0, finger = null, stamps = [];
  const GAP = 46;                                           // length of one piece of string
  function stamp() {                                        // small ready-made pictures, quick to draw
    const h = art.height / 2, w = art.width / 2;
    stamps = [[0, 0, 42], [1, 0, 34], [0, 1, 50], [1, 1, 46]].map(([x, y, s]) => { const c = document.createElement('canvas'); c.width = c.height = s * D | 0; c.getContext('2d').drawImage(art, x * w, y * h, w, h, 0, 0, c.width, c.height); return { c, s }; });
  }
  function size() {
    const w = box.clientWidth, h = box.clientHeight;
    if (w === W && Math.abs(h - H) < 130) return;           // the address bar hiding is not a resize
    W = w; H = h; D = Math.min(devicePixelRatio || 1, 1.5); cv.width = W * D; cv.height = H * D;
    const n = Math.max(12, Math.round(W / 25)) | 1;
    strings = Array.from({ length: n }, (_, i) => {
      const x = (i + .5) / n * W, side = x < W / 2 ? -1 : 1, len = H * (.86 + .22 * Math.abs(i - (n - 1) / 2) / (n / 2)) + (i * 7 % 5) * 13, m = Math.ceil(len / GAP) + 1;
      return { x, side, rank: Math.abs(x - W / 2) / (W / 2), kind: i % 4 === 1 ? 2 : i % 4 === 3 ? 3 : 0, p: Array.from({ length: m }, (_, j) => ({ x, y: j * GAP - 60 - i * 17 % 23, ox: x, oy: j * GAP - 60 - i * 17 % 23 })) };
    });
    if (art.complete && art.width) stamp();
  }
  function step(dt, t) {
    const open = (eased += (pull - eased) * Math.min(1, dt * 9), Math.min(1, eased / .9)), e = open * open * (3 - 2 * open);
    for (const s of strings) {
      const goal = s.x + s.side * e * (W * .56 + s.rank * 60);
      s.p.forEach((p, j) => {
        if (!j) { p.x = goal; return; }
        const vx = (p.x - p.ox) * .965, vy = (p.y - p.oy) * .965; p.ox = p.x; p.oy = p.y;
        p.x += Math.max(-26, Math.min(26, vx)) + (Math.sin(t / 900 + s.x / 70 + j * .35) * 5 + wind * j * .4) * dt; p.y += vy + 1500 * dt * dt;
        if (finger) { const dx = p.x - finger.x, dy = p.y - finger.y, d = Math.hypot(dx, dy); if (d < 74 && d > .1) { p.x += dx / d * (74 - d) * .3 + finger.vx * .12; p.y += dy / d * (74 - d) * .1; } }
      });
      for (let k = 0; k < 5; k++) for (let j = 1; j < s.p.length; j++) {
        const a = s.p[j - 1], b = s.p[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - GAP) / d * (j === 1 ? 1 : .5);
        if (j > 1) { a.x += dx * f; a.y += dy * f; } b.x -= dx * f; b.y -= dy * f;
      }
    }
    wind *= .93; if (finger) finger.vx *= .8;
  }
  function draw() {
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    if (!stamps.length) return;
    for (const s of strings) {
      if (s.p[0].x < -60 && s.p[4].x < -60 || s.p[0].x > W + 60 && s.p[4].x > W + 60) continue;
      const total = (s.p.length - 1) * 2;
      g.setTransform(D, 0, 0, D, 0, 0); g.strokeStyle = '#7d9a5a'; g.lineWidth = 1.5; g.beginPath(); s.p.forEach(p => g.lineTo(p.x, p.y)); g.stroke();
      for (let q = 0; q <= total; q++) {
        const j = Math.min(s.p.length - 2, q >> 1), f = q / 2 - j, a = s.p[j], b = s.p[j + 1], end = q === total;
        const n0 = (q + s.x * 3 | 0) % 9, st = stamps[end ? 3 : s.kind && n0 === 4 ? s.kind : n0 === 1 ? 1 : 0], x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        if (y < -30 || y > H + 30) continue;
        const r = Math.atan2(a.x - b.x, b.y - a.y) + (st === stamps[1] ? 0 : q * 2.1), c = Math.cos(r) * D, n = Math.sin(r) * D;
        g.setTransform(c, n, -n, c, x * D, y * D); g.drawImage(st.c, -st.s / 2, -st.s / 2, st.s, st.s);
      }
    }
  }
  function loop(t) {
    raf = 0; const dt = Math.min(.032, (t - last) / 1000 || .016); last = t;
    step(dt, t); draw(); box.style.visibility = pull >= .98 && eased >= .97 ? 'hidden' : 'visible';
    if ((pull < .98 || eased < .97) && !document.hidden) raf = requestAnimationFrame(loop);
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const move = (x, y) => { finger = { x, y, vx: finger ? x - finger.x : 0 }; };
  gate.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  gate.addEventListener('touchend', () => { finger = null; }, { passive: true });
  gate.addEventListener('mousemove', e => move(e.clientX, e.clientY)); gate.addEventListener('mouseleave', () => { finger = null; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && pull < .98) wake(); });
  size(); addEventListener('resize', size);
  art.decode().then(() => { stamp(); box.classList.add('ready'); wake(); }, () => {});
  onPull(p => {
    wind += Math.max(-40, Math.min(40, (p - pull) * 60)); pull = p; 
    tag.style.transform = `translate3d(0,${-100 * Math.min(1, p / .42) ** 1.5}svh,0)`; wake();
  });
}

window.shopReady = true;
