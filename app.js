/* Ślad: małe kroki, widoczna praca.
   Bez bibliotek i bez serwera. Wszystko siedzi w jednym obiekcie S i w pamięci telefonu.

   Spis treści:
   1. Dane i zapis        4. Ekrany
   2. Seria               5. Okienka od dołu
   3. Rysunek celu        6. Sesja i licznik      7. Dotknięcia i start */

const $ = (id) => document.getElementById(id);
const app = $('app');

/* ---------- 1. Dane i zapis ---------- */

const KEY = 'slad';
const COLORS = [ // [kolor główny, drugi kolor przejścia]
  ['#C5E89A', '#7FDDB0'], ['#6FD6CF', '#6DB4F2'], ['#8DB4FA', '#A79BF8'],
  ['#B9A2F7', '#EC9FDC'], ['#F0A0CB', '#FFB099'], ['#FFB59A', '#F7DA8B'],
];
const LOOKS = ['Linie', 'Noc', 'Warstwy']; // wzory okładek, rysuje je drawing()
const TIMES = [15, 30, 45];
const FREQ = { d: 'codziennie', 5: '5 razy w tygodniu', 3: '3 razy w tygodniu', 2: '2 razy w tygodniu', b: 'co 2 tygodnie' };

// goals: cele, log: sesje (g = id celu, d = dzień, m = minuty), park: myśli na później, run: trwająca sesja
const fresh = () => ({
  goals: [1, 2].map((n) => ({ id: 'g' + n, name: 'Cel ' + n, color: n - 1, look: n - 1, min: 15, freq: 'd', next: '', unnamed: true })),
  log: [], park: [], picked: null, run: null,
});

// Sprawdza dane z pamięci albo z pliku kopii. Zwraca null, gdy to nie są dane Śladu.
function clean(x) {
  if (!x || !Array.isArray(x.goals) || !Array.isArray(x.log)) return null;
  const minutes = (v) => Math.min(600, Math.max(1, Math.round(+v) || 15));
  const goals = x.goals.filter((g) => g && g.id && g.name).map((g) => ({
    id: String(g.id), name: String(g.name).slice(0, 32), next: String(g.next || '').slice(0, 70),
    color: COLORS[g.color] ? +g.color : 0, look: LOOKS[g.look] ? +g.look : 0, min: minutes(g.min), freq: FREQ[g.freq] ? String(g.freq) : 'd', unnamed: !!g.unnamed,
  }));
  const known = new Set(goals.map((g) => g.id));
  const log = x.log.filter((s) => s && known.has(String(s.g)) && /^\d{4}-\d\d-\d\d$/.test(s.d))
    .map((s) => ({ id: String(s.id || uid()), g: String(s.g), d: s.d, m: minutes(s.m) }));
  const r = x.run;
  const run = r && known.has(r.g) && r.min > 0 ? { g: r.g, min: minutes(r.min), ms: +r.ms || 0, at: r.at ? +r.at : null } : null;
  return { goals, log, park: (x.park || []).map(String), picked: known.has(x.picked) ? x.picked : null, run };
}

function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return fresh();
  try { const data = clean(JSON.parse(raw)); if (data) return data; } catch (e) { /* uszkodzony zapis */ }
  localStorage.setItem(KEY + '-uszkodzone', raw); // nic nie kasujemy, zostaje do odzyskania
  return fresh();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Nie udało się zapisać danych.'); }
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const goal = (id) => S.goals.find((g) => g.id === id);
const sessions = (id) => S.log.filter((s) => s.g === id).sort((a, b) => a.d.localeCompare(b.d));
const total = (list) => list.reduce((sum, s) => sum + s.m, 0);
const worked = (day, id) => S.log.some((s) => s.d === day && (!id || s.g === id));

// Dni zapisujemy jako tekst „2026-12-24”, w czasie lokalnym.
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const today = () => iso(new Date());
const dayNo = (day) => Date.parse(day) / 864e5;
const thisWeek = () => { const monday = (new Date().getDay() + 6) % 7; return [0, 1, 2, 3, 4, 5, 6].map((i) => iso(daysAgo(monday - i))); };

const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MONTHS_OF = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const dni = (n) => (n === 1 ? 'dzień' : 'dni');
const minText = (m) => (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''));
const hours = (m) => (m >= 600 ? Math.round(m / 60) : String(Math.round(m / 6) / 10).replace('.', ',')) + ' h';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

/* ---------- 2. Seria ---------- */

// Jeden wolny dzień nie przerywa serii, dwa pod rząd już tak. Zwraca dni pracy, od najnowszego.
function streak() {
  const on = new Set(S.log.map((s) => s.d)), days = [];
  for (let i = 0, free = 0; free < 2; i++) {
    const day = iso(daysAgo(i));
    if (on.has(day)) { days.push(day); free = 0; } else if (i > 0) free++; // dzisiaj jeszcze trwa, więc się nie liczy jako wolne
  }
  return days;
}
function record() {
  let best = 0, n = 0, prev = -9;
  for (const day of [...new Set(S.log.map((s) => s.d))].sort()) {
    n = dayNo(day) - prev <= 2 ? n + 1 : 1; prev = dayNo(day); best = Math.max(best, n);
  }
  return best;
}
const isBack = () => S.log.length > 0 && !streak().length; // powrót po dłuższej przerwie

function due(g) { // dla celów „co 2 tygodnie”
  const last = sessions(g.id).pop();
  if (!last) return 'na dziś';
  const n = 14 - Math.round(dayNo(today()) - dayNo(last.d));
  return n > 0 ? 'za ' + n + ' ' + dni(n) : 'na dziś';
}

/* ---------- 3. Rysunek celu ---------- */

// Każdy cel ma własny kształt, wyliczony z jego id. Cienkie linie czekają, każda sesja pogrubia kolejną.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function shape(id) {
  let seed = 7;
  for (const c of id + 'ślad') seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const waves = [2, 3, 5].map((n, i) => [n + (i === 2 ? Math.floor(rnd() * 3) : 0), [0.09, 0.07, 0.026][i] * (0.6 + rnd() * 0.8), rnd() * 6.28]);
  return (R, angle, line) => R * (1 + waves.reduce((sum, [n, size, turn], i) => sum + size * Math.sin(n * angle + turn + line * (i + 1) * 0.011), 0));
}
function canvas(el) {
  const w = el.clientWidth, h = el.clientHeight, q = Math.min(3, devicePixelRatio || 1);
  el.width = Math.round(w * q); el.height = Math.round(h * q);
  const x = el.getContext('2d'); x.scale(q, q); x.lineCap = 'round';
  return [x, w, h];
}
function ring(x, form, cx, cy, R, line, part = 1) { // part: jaka część okręgu, od 0 do 1
  const n = Math.max(2, Math.ceil(140 * part));
  x.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * part * Math.PI * 2 - Math.PI / 2, r = form(R, a, line);
    x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  x.stroke();
}
function drawing(x, g, cx, cy, R, ink) {
  const form = shape(g.id), done = g.demo || sessions(g.id).length, all = Math.max(26, done + 8);
  const lines = Math.min(Math.floor(R / (g.look ? 9 : 5.4)), all), bold = done ? Math.max(1, Math.round((done / all) * lines)) : 0;
  const step = (R - 4) / lines;
  let paint = () => ink;
  if (g.look === 1) { // Noc: świecące linie z przejściem koloru
    const glow = x.createLinearGradient(cx - R * 0.7, cy - R * 0.7, cx + R * 0.7, cy + R * 0.7);
    COLORS[g.color].forEach((c, i) => glow.addColorStop(i, c));
    paint = () => glow;
  }
  if (g.look === 2) paint = (k) => COLORS[(g.color + Math.floor(((lines - k) * COLORS.length) / lines)) % COLORS.length][0]; // Warstwy: od koloru celu przez całą paletę
  for (let k = lines; k >= 1; k--) {
    const on = k <= bold;
    x.strokeStyle = paint(k);
    x.globalAlpha = on ? 1 : [0.72, 0.6, 0.55][g.look || 0];
    x.lineWidth = [on ? 3 : 1.7, on ? step * 0.58 : 1.8, on ? step * 1.4 : step * 0.6][g.look || 0];
    ring(x, form, cx, cy, 4 + step * k, k);
  }
  x.fillStyle = paint(1); x.globalAlpha = 1; x.beginPath(); x.arc(cx, cy, 3, 0, 7); x.fill();
}
function drawCovers() {
  app.querySelectorAll('canvas[data-goal]').forEach((el) => {
    const [x, w, h] = canvas(el), low = h < 200;
    drawing(x, goal(el.dataset.goal), w * (low ? 0.8 : 0.66), h * (low ? 0.62 : 0.6), Math.min(w * 0.68, h * 0.62), '#12161a');
    // Wycieramy linie pod nazwą i pod minutami, żeby dało się czytać.
    x.globalCompositeOperation = 'destination-out';
    for (const [cx, cy, r] of [[w * 0.2, h - 34, w * 0.44], [w * 0.14, 24, w * 0.4]]) {
      const fade = x.createRadialGradient(cx, cy, 14, cx, cy, r);
      fade.addColorStop(0, '#000'); fade.addColorStop(0.45, '#000'); fade.addColorStop(1, '#0000');
      x.fillStyle = fade; x.fillRect(0, 0, w, h);
    }
  });
}
function drawLooks() { // małe podglądy wzorów przy edycji celu
  app.querySelectorAll('canvas[data-look]').forEach((el) => {
    const [x, w, h] = canvas(el), look = +el.dataset.look;
    drawing(x, { id: ui.edit.id || 'nowy', color: ui.edit.color, look, demo: 14 }, w / 2, h / 2, h * 0.62, '#12161a');
  });
}
function drawSession(part) { // rysunek w trakcie sesji: nowe pasmo rośnie razem z czasem
  const g = goal(S.run.g), [x, w] = canvas($('live')), c = w / 2, R = w * 0.27, color = COLORS[g.color][0];
  const form = shape(g.id), k = sessions(g.id).length, n = Math.max(3, Math.min(7, Math.round(S.run.min / 7)));
  drawing(x, g, c, c, R, color);
  for (let i = 0; i < n; i++) {
    x.globalAlpha = 0.13; x.lineWidth = 1.4; ring(x, form, c, c, R + 16 + i * 5, k);
    x.globalAlpha = i ? 0.8 : 1; x.lineWidth = i ? 1.7 : 2.6;
    if (part > 0) ring(x, form, c, c, R + 16 + i * 5, k, part);
  }
  const a = part * Math.PI * 2 - Math.PI / 2, r = form(R + 16 + (n - 1) * 2.5, a, k);
  x.globalAlpha = 1; x.fillStyle = '#fff'; x.shadowColor = color; x.shadowBlur = 22;
  x.beginPath(); x.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 6, 0, 7); x.fill();
}
function drawFinished() { // po sesji rysunek rośnie przez sekundę
  const id = ui.done, g = goal(S.log.find((s) => s.id === id).g), t0 = performance.now();
  const frame = (t) => {
    if (ui.done !== id || !$('live')) return;
    const p = calm.matches || ui.shown === id ? 1 : Math.min(1, Math.max(0, (t - t0) / 1100));
    const [x, w] = canvas($('live'));
    drawing(x, g, w / 2, w / 2, w * 0.4 * (0.55 + 0.45 * (1 - (1 - p) ** 3)), COLORS[g.color][0]);
    if (p < 1) requestAnimationFrame(frame); else ui.shown = id;
  };
  requestAnimationFrame(frame);
}

/* ---------- 4. Ekrany ---------- */

const ICONS = {
  flame: 'M12 3c1 4 5 5.5 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 .5-3-.5-5.500 1-8.500z', plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18', play: 'M8 5l11 7-11 7z', ok: 'M5 12.500l4.500 4.500L19 7.500', pen: 'M4 20l1-4L16 5l3 3L8 19z',
  mix: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c5 0 5-10 10-10h3M17 4l3 3-3 3M17 14l3 3-3 3', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  focus: 'M12 12h.01M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17', grid: 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z',
};
const icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
const colors = (g) => `--c:${COLORS[g.color][0]};--d:${COLORS[g.color][1]}`;
const header = (small, big, gray, buttons = '') => `
  <div class="pad hd"><div><div class="eye">${small}</div><h1 class="t">${big}<span>${gray}</span></h1></div><div class="acts">${buttons}</div></div>`;
const tabs = () => `<nav>${[['now', 'focus', 'Skupienie'], ['streak', 'flame', 'Seria'], ['goals', 'grid', 'Cele']].map(([id, i, name]) =>
  `<button data-a="tab" data-v="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>${icon(i)}${name}</button>`).join('')}</nav>`;
const timeChips = (value, own, action, ownText = 'Własny') => `<div class="chips">
  ${TIMES.map((m) => `<button type="button" data-a="${action}" data-v="${m}" aria-pressed="${!own && value === m}">${m}</button>`).join('')}
  <button type="button" data-a="${action}" data-v="own" aria-pressed="${own}">${ownText}</button></div>`;

// Cel na wierzchu: wybrany ręcznie albo pierwszy, który dziś jeszcze czeka.
const current = () => goal(S.picked) || S.goals.find((g) => g.freq !== 'b' && !worked(today(), g.id)) || S.goals[0];

function cover(g, action, cls = '') {
  const done = total(S.log.filter((s) => s.g === g.id && s.d === today())), min = done || (isBack() ? 15 : g.min), name = esc(g.name);
  return `<div class="cov ${g.look ? 'dark' : ''} ${cls}" data-id="${g.id}" style="${colors(g)}"><canvas data-goal="${g.id}"></canvas>
    <button class="hit" data-a="${action}" data-v="${g.id}" aria-label="${name}"></button>
    ${action === 'pick' ? `<button class="nm" data-a="edit" data-v="${g.id}" aria-label="Zmień nazwę: ${name}"><b>${name}</b><span>${icon('pen')}${g.unnamed ? 'Nazwij' : ''}</span></button>` : `<b>${name}</b>`}
    <em><strong class="cm">${min} min</strong>${done ? 'zrobione dziś' : g.freq === 'b' ? due(g) : 'na dziś'}</em>
    ${done ? `<span class="ok">${icon('ok')}</span>` : ''}</div>`;
}

function startPanel() {
  const g = current();
  if (ui.minFor !== g.id) { ui.minFor = g.id; ui.min = isBack() ? 15 : g.min; }
  const own = !TIMES.includes(ui.min);
  return `<button class="step" data-a="sheet" data-v="next"><span><small>Zaczynasz od</small>${g.next ? esc(g.next) : 'Dopisz pierwszy krok'}</span>${icon('pen')}</button>
    ${timeChips(ui.min, own, 'minutes', own ? ui.min + ' min' : 'Własny')}
    <button class="cta" data-a="start">${icon('play')}Start, ${minText(ui.min)}</button>`;
}

function nowScreen() {
  const d = new Date(), date = DAYS[d.getDay()] + ' · ' + d.getDate() + ' ' + MONTHS_OF[d.getMonth()].slice(0, 3), n = streak().length;
  if (!S.goals.length) return `<div class="scr">${header(date, 'Zacznij', 'od jednego.')}
    <div class="car"><button class="cov new on" data-a="edit" data-v="">${icon('plus')}Nad czym chcesz pracować?</button></div></div>${tabs()}`;
  const title = !S.log.length ? ['Pierwszy ślad.', '15 minut.']
    : isBack() ? ['Dobrze, że jesteś.', 'Dziś 15 minut.']
    : worked(today()) ? ['Dziś zaliczone.', 'Dzień ' + n + '.']
    : !worked(iso(daysAgo(1))) ? ['Wczoraj luz.', 'Dziś wracasz.']
    : ['Skupienie.', 'Dzień ' + (n + 1) + '.'];
  return `<div class="scr">
    ${header(date, title[0], title[1], n ? `<button class="pill" data-a="tab" data-v="streak" aria-label="Seria: ${n} ${dni(n)}">${icon('flame', 'acc')}${n}</button>` : '')}
    <div class="car" id="car">${S.goals.map((g) => cover(g, 'pick', g === current() ? 'on' : '')).join('')}
      <button class="cov new" data-a="edit" data-v="">${icon('plus')}Nowy cel</button></div>
    <section class="pan" id="panel">${startPanel()}</section>
    <div class="pad">${S.goals.length > 1 ? `<button class="lnk" data-a="shuffle">${icon('mix')}Nie wiem, wybierz za mnie</button>` : ''}
      ${S.park.length ? `<button class="lnk" data-a="sheet" data-v="park">Myśli na później: ${S.park.length}</button>` : ''}</div>
  </div>${tabs()}`;
}

function streakScreen() {
  const days = streak(), n = days.length, first = new Date();
  first.setDate(1); first.setHours(12); first.setMonth(first.getMonth() + ui.month);
  const year = first.getFullYear(), month = first.getMonth(), prefix = iso(first).slice(0, 8), length = new Date(year, month + 1, 0).getDate();
  const active = new Set(S.log.filter((s) => s.d.startsWith(prefix)).map((s) => s.d)).size;
  const cell = (_, i) => {
    const day = prefix + String(i + 1).padStart(2, '0'), done = S.goals.filter((g) => worked(day, g.id));
    const free = !done.length && day > days[n - 1] && day < days[0]; // wolny dzień w środku serii
    return `<button data-a="day" data-v="${day}" class="${done.length ? 'a' : free ? 'f' : ''} ${day === today() ? 'td' : ''}" ${day > today() ? 'disabled' : ''}>${i + 1}
      <i>${done.slice(0, 4).map((g) => `<u style="${colors(g)}"></u>`).join('')}</i></button>`;
  };
  return `<div class="scr">${header('Seria', 'Dzień po dniu.', n ? 'Seria rośnie.' : S.log.length ? 'Wracasz do gry.' : 'Zacznij dziś.')}<div class="pad">
    <p style="margin-top:14px"><span class="big">${n}</span> <span style="color:var(--mute)">${dni(n)} pracy w serii</span></p>
    <div class="kp"><div><b>${record()}</b><small>rekord</small></div><div><b>${active}</b><small>dni w miesiącu</small></div><div><b>${hours(total(S.log))}</b><small>za Tobą</small></div></div>
    <div class="hd" style="align-items:center;margin-bottom:8px"><b>${MONTHS[month][0].toUpperCase() + MONTHS[month].slice(1)} ${year}</b><div class="acts">
      <button class="pill" data-a="month" data-v="-1" aria-label="Poprzedni miesiąc">${icon('left')}</button>
      <button class="pill" data-a="month" data-v="1" aria-label="Następny miesiąc" ${ui.month >= 0 ? 'disabled style="opacity:.35"' : ''}>${icon('right')}</button></div></div>
    <div class="cal">${['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map((x) => `<small>${x}</small>`).join('')}${'<span></span>'.repeat((first.getDay() + 6) % 7)}${Array.from({ length }, cell).join('')}</div>
    <p style="font-size:13px;color:var(--mute);margin-top:14px">Jeden wolny dzień (przerywana ramka) nie przerywa serii. Dwa pod rząd już tak. Dotknij dnia, żeby poprawić sesję.</p>
  </div></div>${tabs()}`;
}

function goalsScreen() {
  const week = thisWeek();
  const tile = (g) => {
    const n = week.filter((day) => worked(day, g.id)).length;
    return `<div style="${colors(g)}">${cover(g, 'info')}<div class="wk">${week.map((day) => `<i class="${worked(day, g.id) ? 'on' : ''}"></i>`).join('')}</div>
      <p>${g.freq === 'b' ? FREQ.b : n + ' z ' + (g.freq === 'd' ? 7 : g.freq) + ' w tym tygodniu'}</p></div>`;
  };
  return `<div class="scr">${header('Cele', 'Twoja praca.', 'Widać ją.', `<button class="pill" data-a="edit" data-v="" aria-label="Nowy cel">${icon('plus')}</button>`)}
    <div class="pad grid">${S.goals.map(tile).join('')}</div>
    <section class="copy"><b>Kopia danych</b><p>Wszystko jest tylko w tym telefonie. Zapisz czasem kopię, na przykład w iCloud Drive.</p>
      <div class="two"><button class="ghost" data-a="backup">Zapisz kopię</button><button class="ghost" data-a="restore">Wczytaj kopię</button></div></section>
  </div>${tabs()}`;
}

function sessionScreen() {
  const g = goal(S.run.g);
  return `<section class="ses" style="${colors(g)}">
    <div class="hd"><div><div class="eye">${esc(g.name)}</div><p style="font-weight:500;margin-top:6px">${esc(g.next)}</p></div></div>
    <canvas id="live" role="img" aria-label="Rysunek celu, rośnie z upływem sesji"></canvas>
    <div><div class="clock" id="clock"></div><p class="sub">${S.run.at ? 'do końca' : 'pauza'}</p></div>
    <div class="w"><button class="ghost" data-a="sheet" data-v="thought" style="margin-bottom:10px">Zapisz myśl na później</button>
      <div class="two"><button class="ghost" data-a="pause">${S.run.at ? 'Pauza' : 'Wznów'}</button><button class="ghost" data-a="stop">Kończę</button></div></div>
  </section>`;
}

function finishedScreen() {
  const s = S.log.find((x) => x.id === ui.done), g = goal(s.g), n = streak().length, week = thisWeek().filter((day) => worked(day, g.id)).length;
  return `<section class="ses" style="${colors(g)}">
    <div class="hd"><div><div class="eye">${esc(g.name)}, sesja ${sessions(g.id).length}</div><h1 class="t">Nowy ślad.<span>Dzień ${n}.</span></h1></div></div>
    <canvas id="live" class="small" role="img" aria-label="Rysunek celu z nową sesją"></canvas>
    <div class="adj"><button data-a="adjust" data-v="-5" aria-label="Odejmij 5 minut">−</button>
      <div style="min-width:150px"><div class="clock" style="font-size:56px">+${s.m}</div><p class="sub" style="margin:0">minut</p></div>
      <button data-a="adjust" data-v="5" aria-label="Dodaj 5 minut">+</button></div>
    <p class="sub" style="margin:0">${esc(g.name)}: ${week} ${dni(week)} w tym tygodniu</p>
    <div class="w" style="text-align:left"><label style="font-size:13px;color:var(--mute)">Następnym razem zacznę od
      <input class="in" id="hint" maxlength="70" autocomplete="off" placeholder="zostaw sobie wskazówkę" value="${esc(ui.hint)}"></label>
      <div class="two" style="margin-top:12px"><button class="ghost" style="height:58px" data-a="more">Jeszcze 15</button><button class="cta" data-a="finishOk">Gotowe</button></div></div>
  </section>`;
}

/* ---------- 5. Okienka od dołu ---------- */

const sheetHead = (title) => `<div class="hd" style="align-items:center"><h2>${title}</h2><button type="button" class="pill" data-a="close" aria-label="Zamknij">${icon('x')}</button></div>`;
const sheet = (body, form = '') => `<div class="ov" data-a="close"><${form ? `form id="${form}"` : 'div'} class="sh" data-a="stay">${body}</${form ? 'form' : 'div'}></div>`;
const muted = (text) => `<p style="color:var(--mute)">${text}</p>`;

const SHEETS = {
  minutes: () => sheet(`${sheetHead('Ile minut?')}<input class="in" id="value" type="number" inputmode="numeric" min="1" max="300" required value="${ui.min}" aria-label="Minuty"><button class="cta">Ustaw</button>`, 'fMinutes'),
  next: () => sheet(`${sheetHead('Od czego zaczynasz?')}${muted('Jeden mały, konkretny krok. Łatwiej ruszyć, gdy wiadomo od czego.')}
    <input class="in" id="value" maxlength="70" autocomplete="off" value="${esc(current().next)}" placeholder="np. otworzyć test 12" aria-label="Pierwszy krok"><button class="cta">Zapisz</button>`, 'fNext'),
  thought: () => sheet(`${sheetHead('Zapisz i wracaj')}${muted('Myśl poczeka tu na później. Czas leci dalej.')}
    <input class="in" id="value" maxlength="100" autocomplete="off" required placeholder="Co przyszło do głowy?" aria-label="Myśl"><button class="cta">Zapisz myśl</button>`, 'fThought'),
  park: () => sheet(`${sheetHead('Myśli na później')}${S.park.map((text, i) => `<div class="li"><span>${esc(text)}</span><button class="pill" data-a="parkDone" data-v="${i}" aria-label="Załatwione">${icon('ok')}</button></div>`).join('') || '<p>Wszystko załatwione.</p>'}`),
  info: () => {
    const g = goal(ui.id), list = sessions(g.id);
    return sheet(`${sheetHead(esc(g.name))}<canvas id="art" style="width:100%;height:270px"></canvas>
      <div class="kp" style="margin:0"><div><b>${hours(total(list))}</b><small>za Tobą</small></div><div><b>${list.length}</b><small>sesji</small></div><div><b>${minText(Math.max(0, ...list.map((s) => s.m)))}</b><small>najdłuższa</small></div></div>
      <div class="two"><button class="ghost" data-a="edit" data-v="${g.id}">Edytuj</button><button class="cta" style="height:52px" data-a="workOn" data-v="${g.id}">Pracuj nad tym</button></div>`);
  },
  day: () => {
    const d = new Date(ui.id + 'T12:00');
    return sheet(`${sheetHead(DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_OF[d.getMonth()])}
      ${S.log.filter((s) => s.d === ui.id).map((s) => `<div class="li" style="${colors(goal(s.g))}"><i></i><span>${esc(goal(s.g).name)}</span>
        <input class="in" type="number" inputmode="numeric" min="1" max="600" data-session="${s.id}" value="${s.m}" aria-label="Minuty">
        <button class="red pill" data-a="removeSession" data-v="${s.id}" aria-label="Usuń sesję">${icon('x')}</button></div>`).join('') || muted('Tego dnia nie ma sesji.')}
      ${S.goals.length ? `<label>Dodaj sesję ręcznie<select class="in" id="addGoal">${S.goals.map((g) => `<option value="${g.id}">${esc(g.name)}, ${minText(g.min)}</option>`).join('')}</select></label>
        <button class="ghost" data-a="addSession">Dodaj</button>` : ''}
      <button class="cta" data-a="close">Gotowe</button>`);
  },
  edit: () => {
    const e = ui.edit;
    return sheet(`${sheetHead(!e.id ? 'Nowy cel' : e.unnamed ? 'Nazwij cel' : 'Edytuj cel')}
      <label>Nazwa celu<input class="in" id="eName" maxlength="32" required autocomplete="off" placeholder="np. gitara" value="${esc(e.name)}"></label>
      <label>Od czego zaczniesz?<input class="in" id="eNext" maxlength="70" autocomplete="off" placeholder="mały, konkretny krok" value="${esc(e.next)}"></label>
      <div><label style="margin-bottom:6px">Ile minut?</label>${timeChips(e.min, e.own, 'editMinutes')}
        ${e.own ? `<input class="in" id="eMin" type="number" inputmode="numeric" min="1" max="300" required value="${e.min}" aria-label="Własny czas w minutach">` : ''}</div>
      <label>Jak często?<select class="in" id="eFreq">${['d', '5', '3', '2', 'b'].map((k) => `<option value="${k}" ${e.freq === k ? 'selected' : ''}>${FREQ[k]}</option>`).join('')}</select></label>
      <div><label>Wzór okładki</label><div class="looks">${LOOKS.map((name, i) => `<button type="button" data-a="editLook" data-v="${i}" aria-pressed="${e.look === i}" style="${colors(e)}"><canvas class="${i ? 'dark' : ''}" data-look="${i}"></canvas>${name}</button>`).join('')}</div></div>
      <div><label>Kolor</label><div class="cols">${COLORS.map((_, i) => `<button type="button" data-a="editColor" data-v="${i}" aria-label="Kolor ${i + 1}" aria-pressed="${e.color === i}" style="${colors({ color: i })}"></button>`).join('')}</div></div>
      <button class="cta">Zapisz</button>
      ${e.id ? `<button type="button" class="red" data-a="removeGoal">${ui.sure ? 'Usunąć razem z historią? Dotknij ponownie' : 'Usuń cel'}</button>` : ''}`, 'fEdit');
  },
  restore: () => sheet(`${sheetHead('Wczytać kopię?')}${muted(`Cele w pliku: ${ui.incoming.goals.length}, sesje: ${ui.incoming.log.length}. Zastąpią to, co jest teraz w telefonie.`)}
    <div class="two"><button class="ghost" data-a="close">Anuluj</button><button class="cta" style="height:52px" data-a="restoreOk">Wczytaj</button></div>`),
};

/* ---------- 6. Sesja i licznik ---------- */

// Liczymy z godziny startu, więc licznik jest dokładny także wtedy, gdy telefon był zablokowany.
const spent = () => S.run.ms + (S.run.at ? Date.now() - S.run.at : 0);
let audio, wake;

function start(id, min) {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) { /* bez dźwięku */ }
  sound([330]);
  S.run = { g: id, min, ms: 0, at: Date.now() };
  ui.done = ui.sheet = null;
  keepAwake();
}
function tick() {
  if (!S.run) return;
  const all = S.run.min * 6e4, left = all - spent();
  if (left <= 0) {
    if (ui.sheet === 'thought' && $('value').value.trim()) S.park.push($('value').value.trim()); // niedokończona myśl nie ginie
    finish(S.run.min, new Date(Date.now() + left)); sound([392, 523, 659]); draw(); return;
  }
  if (!$('clock')) return;
  const s = Math.ceil(left / 1000);
  $('clock').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  drawSession(1 - left / all);
}
function finish(min, when = new Date()) {
  const id = S.run.g;
  S.run = null; ui.sheet = null;
  if (wake) { wake.release().catch(() => {}); wake = null; }
  if (min < 1) return toast('Krócej niż minuta, więc nie zapisuję.');
  const session = { id: uid(), g: id, d: iso(when), m: min };
  S.log.push(session);
  ui.done = session.id; ui.hint = ''; S.picked = null; ui.minFor = null;
}
function saveHint() {
  const text = $('hint') ? $('hint').value.trim() : '';
  if (text) goal(S.log.find((s) => s.id === ui.done).g).next = text;
}
function sound(notes) {
  if (!audio) return;
  notes.forEach((hz, i) => {
    const t = audio.currentTime + i * 0.18, tone = audio.createOscillator(), vol = audio.createGain();
    tone.type = 'triangle'; tone.frequency.value = hz;
    vol.gain.setValueAtTime(0.16, t); vol.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    tone.connect(vol).connect(audio.destination); tone.start(t); tone.stop(t + 0.9);
  });
}
async function keepAwake() { // ekran nie gaśnie w trakcie sesji
  try { if (navigator.wakeLock && S.run && document.visibilityState === 'visible') wake = await navigator.wakeLock.request('screen'); } catch (e) { /* np. tryb oszczędzania baterii */ }
}

/* ---------- 7. Dotknięcia i start ---------- */

let S = load();
// ui: to, czego nie trzeba pamiętać po zamknięciu aplikacji
const ui = { tab: 'now', month: 0, sheet: null, id: null, edit: null, min: 15, minFor: null, done: null, shown: null, hint: '', sure: false };

let toastTimer;
function toast(text) { $('toast').textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 3200); }

function draw() {
  const scroll = app.querySelector('.scr')?.scrollTop || 0;
  const screen = S.run ? sessionScreen : ui.done ? finishedScreen : { now: nowScreen, streak: streakScreen, goals: goalsScreen }[ui.tab];
  app.innerHTML = screen() + (ui.sheet ? SHEETS[ui.sheet]() : '');
  if (ui.keepScroll !== false && app.querySelector('.scr')) app.querySelector('.scr').scrollTop = scroll;
  ui.keepScroll = true;
  drawCovers(); drawLooks(); setUpCarousel(); showMinutes();
  if ($('art')) { const [x, w, h] = canvas($('art')), g = goal(ui.id); drawing(x, g, w / 2, h / 2, h * 0.42, COLORS[g.color][0]); }
  if (ui.focus) { ui.focus = false; const el = $('eName') || $('value'); if (el) { el.focus(); el.select(); } }
  if (S.run) tick(); else if (ui.done) drawFinished();
  save();
}

// Przesuwane okładki: ta na środku jest wybranym celem.
const middle = (car, el) => el.offsetLeft - (car.clientWidth - el.offsetWidth) / 2;
function setUpCarousel() {
  const car = $('car'); if (!car) return;
  car.scrollLeft = middle(car, car.querySelector('.on'));
  let timer;
  car.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!car.isConnected || ui.mixing) return;
      const near = [...car.children].sort((a, b) => Math.abs(middle(car, a) - car.scrollLeft) - Math.abs(middle(car, b) - car.scrollLeft))[0];
      [...car.children].forEach((el) => el.classList.toggle('on', el === near));
      if (near.dataset.id && near.dataset.id !== current().id) choose(near.dataset.id);
    }, 90);
  }, { passive: true });
}
function choose(id) { S.picked = id; $('panel').innerHTML = startPanel(); showMinutes(); save(); }
function showMinutes() { const el = app.querySelector('.car .on .cm'); if (el && !worked(today(), current().id)) el.textContent = ui.min + ' min'; }

function readEdit() {
  const e = ui.edit;
  e.name = $('eName').value; e.next = $('eNext').value; e.freq = $('eFreq').value;
  if ($('eMin')) e.min = +$('eMin').value || e.min;
}
const open = (name, id = null) => { ui.sheet = name; ui.id = id; ui.focus = ['minutes', 'next', 'thought'].includes(name); };
const close = () => { ui.sheet = ui.edit = null; };
const STOP = true; // akcja, która zwraca STOP, nie przerysowuje ekranu

// Każdy przycisk ma data-a (nazwa akcji) i czasem data-v (wartość).
const ACTIONS = {
  stay: () => STOP, close,
  tab: (v) => { ui.tab = v; ui.month = 0; ui.keepScroll = false; },
  month: (v) => { ui.month = Math.min(0, ui.month + +v); },
  sheet: (v) => open(v), info: (v) => open('info', v), day: (v) => open('day', v),

  pick: (v, el) => { const car = $('car'); car.scrollTo({ left: middle(car, el.closest('.cov')), behavior: calm.matches ? 'auto' : 'smooth' }); return STOP; },
  shuffle: () => {
    const car = $('car'), covers = [...car.querySelectorAll('.cov[data-id]')], others = S.goals.filter((g) => g.id !== current().id);
    const waiting = others.filter((g) => g.freq !== 'b' && !worked(today(), g.id)), pool = waiting.length ? waiting : others;
    const winner = pool[Math.floor(Math.random() * pool.length)].id;
    const path = calm.matches ? [] : [...covers, ...covers]; path.push(covers.find((el) => el.dataset.id === winner));
    ui.mixing = true; car.style.scrollSnapType = 'none';
    const hop = (i) => {
      if (!car.isConnected) { ui.mixing = false; return; }
      covers.forEach((el) => el.classList.toggle('on', el === path[i])); car.scrollLeft = middle(car, path[i]);
      if (i + 1 < path.length) return void setTimeout(hop, Math.min(300, 70 + i * i * 4), i + 1);
      car.style.scrollSnapType = ''; choose(winner); setTimeout(() => { ui.mixing = false; }, 150);
    };
    hop(0); return STOP;
  },
  minutes: (v) => { if (v === 'own') return void open('minutes'); ui.min = +v; $('panel').innerHTML = startPanel(); showMinutes(); return STOP; },
  workOn: (v) => { S.picked = v; ui.minFor = null; ui.tab = 'now'; ui.keepScroll = false; close(); },

  start: () => start(current().id, ui.min),
  pause: () => { const r = S.run; if (r.at) { r.ms = spent(); r.at = null; } else { r.at = Date.now(); keepAwake(); } },
  stop: () => finish(Math.min(S.run.min, Math.floor(spent() / 6e4))),
  adjust: (v) => { const s = S.log.find((x) => x.id === ui.done); s.m = Math.min(600, Math.max(1, s.m + +v)); ui.hint = $('hint').value; },
  more: () => { saveHint(); start(S.log.find((s) => s.id === ui.done).g, 15); },
  finishOk: () => { saveHint(); ui.done = null; ui.tab = 'now'; ui.keepScroll = false; },

  parkDone: (v) => { S.park.splice(+v, 1); },
  removeSession: (v) => { S.log = S.log.filter((s) => s.id !== v); },
  addSession: () => { const g = goal($('addGoal').value); S.log.push({ id: uid(), g: g.id, d: ui.id, m: g.min }); },

  edit: (v) => {
    const g = goal(v); ui.sure = false; ui.sheet = 'edit'; ui.focus = !g || g.unnamed;
    ui.edit = g ? { ...g, name: g.unnamed ? '' : g.name, own: !TIMES.includes(g.min) }
      : { name: '', next: '', min: 15, own: false, freq: 'd', color: S.goals.length % COLORS.length, look: S.goals.length % LOOKS.length };
  },
  editMinutes: (v) => { readEdit(); ui.edit.own = v === 'own'; if (v !== 'own') ui.edit.min = +v; },
  editLook: (v) => { readEdit(); ui.edit.look = +v; },
  editColor: (v) => { readEdit(); ui.edit.color = +v; },
  removeGoal: () => {
    readEdit(); if (!ui.sure) { ui.sure = true; return; }
    const { id } = ui.edit; S.goals = S.goals.filter((g) => g.id !== id); S.log = S.log.filter((s) => s.g !== id);
    if (S.picked === id) S.picked = null; ui.minFor = null; close();
  },

  backup: () => { backup(); return STOP; },
  restore: () => { $('file').click(); return STOP; },
  restoreOk: () => { S = ui.incoming; S.run = null; ui.incoming = null; ui.minFor = null; ui.tab = 'now'; ui.keepScroll = false; close(); toast('Kopia wczytana.'); },
};

// Formularze w okienkach
const FORMS = {
  fMinutes: (v) => { ui.min = Math.round(+v); },
  fNext: (v) => { current().next = v; },
  fThought: (v) => { if (v) S.park.push(v); },
  fEdit: () => {
    readEdit(); const { own, ...g } = ui.edit;
    g.name = g.name.trim(); g.next = g.next.trim(); g.min = Math.round(g.min); g.unnamed = false;
    if (!g.name) return STOP;
    if (g.id) Object.assign(goal(g.id), g); else { g.id = uid(); S.goals.push(g); S.picked = g.id; ui.tab = 'now'; }
    ui.minFor = null;
  },
};

async function backup() {
  const { run, ...data } = S, name = 'slad-kopia-' + today() + '.json';
  const file = new File([JSON.stringify({ app: 'slad', ...data }, null, 1)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const link = document.createElement('a'); link.href = URL.createObjectURL(file); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (el && ACTIONS[el.dataset.a](el.dataset.v, el) !== STOP) draw();
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (FORMS[e.target.id]($('value') ? $('value').value.trim() : '') !== STOP) { close(); draw(); }
});
document.addEventListener('change', (e) => {
  const s = S.log.find((x) => x.id === e.target.dataset.session);
  if (s) { s.m = Math.min(600, Math.max(1, Math.round(+e.target.value) || s.m)); e.target.value = s.m; save(); }
});
$('file').addEventListener('change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try { ui.incoming = clean(JSON.parse(await file.text())); } catch (err) { ui.incoming = null; }
  if (!ui.incoming) return toast('To nie jest kopia ze Śladu.');
  open('restore'); draw();
});
// Po powrocie do aplikacji: nowy dzień, licznik i blokada wygaszania ekranu.
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (S.run) { tick(); keepAwake(); } else if (lastDay !== today() && !ui.sheet && !ui.done) draw();
  lastDay = today();
});
addEventListener('resize', () => { drawCovers(); if (S.run) tick(); });
setInterval(() => { if (S.run && S.run.at) tick(); }, 250);

if (S.run) keepAwake();
draw();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
