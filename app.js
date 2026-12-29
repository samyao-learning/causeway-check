'use strict';
const API = 'https://api.data.gov.sg/v1/transport/traffic-images';
const GROUPS = [
  { name: 'Woodlands', cams: [['2701', 'Woodlands Causeway'], ['2702', 'Woodlands Checkpoint']] },
  { name: 'Tuas', cams: [['4703', 'Second Link'], ['4713', 'Tuas Checkpoint']] },
];
const REFRESH_MS = 60000;   // while the page is visible
// Each feed update (about every 5 min) holds only some of the cameras,
// so older updates are read for any camera that is still missing.
const STEP_MS = 5 * 60000;
const LOOK_BACK = 6;        // at most 30 minutes
const OLD_MIN = 15;         // flag photos older than this
// Singapore long weekends: [first day, last day, name]
const LONG_WEEKENDS = [
  ['2027-01-01', '2027-01-03', 'New Year’s Day'],
  ['2027-02-06', '2027-02-08', 'Chinese New Year'],
  ['2027-03-26', '2027-03-28', 'Good Friday'],
  ['2027-08-07', '2027-08-09', 'National Day'],
];

const $ = id => document.getElementById(id);
const cards = {};
const seen = new Set();    // past updates already read
let checkedAt = 0, failed = false, busy = false, openId = null;

for (const g of GROUPS) {
  const sec = document.createElement('section'), h = document.createElement('h2'), grid = document.createElement('div');
  h.textContent = g.name; grid.className = 'cams'; sec.append(h, grid); $('main').append(sec);
  for (const [id, name] of g.cams) {
    const btn = document.createElement('button'), pic = document.createElement('span'), b = document.createElement('b'), small = document.createElement('small');
    btn.className = 'cam'; btn.disabled = true; pic.className = 'pic'; pic.textContent = 'Loading…'; b.textContent = name;
    btn.append(pic, b, small); grid.append(btn);
    btn.onclick = () => { openId = id; showViewer(); $('viewer').showModal(); };
    cards[id] = { name, btn, pic, small, url: '', time: 0, wanted: 0 };
  }
}

const minutes = t => Math.max(0, Math.floor((Date.now() - t) / 60000));
const ago = t => minutes(t) ? `${minutes(t)} min ago` : 'just now';

function labels() {
  $('status').textContent = busy ? 'Checking…'
    : failed ? (checkedAt ? `Could not refresh. Last checked ${ago(checkedAt)}` : 'Could not load the cameras. Try Refresh.')
    : checkedAt ? `Checked ${ago(checkedAt)}` : 'Loading cameras…';
  for (const c of Object.values(cards)) {
    if (!c.time) { c.small.textContent = ''; continue; }
    const old = minutes(c.time) >= OLD_MIN;
    c.small.className = old ? 'old' : '';
    c.small.textContent = `Photo taken ${ago(c.time)}${old ? ', may be out of date' : ''}`;
  }
}

function showViewer() {
  const c = cards[openId];
  $('viewerImg').src = c.url; $('viewerImg').alt = `${c.name} camera`; $('viewerName').textContent = c.name;
}

function setPhoto(c, url, time) {
  if (time <= c.wanted) return;
  c.wanted = time;
  // Keep the previous photo on screen until the new one has loaded.
  const img = new Image();
  img.alt = `${c.name} camera`;
  img.onload = () => {
    if (time < c.time) return;
    c.url = url; c.time = time; c.pic.replaceChildren(img); c.btn.disabled = false;
    if (openId && cards[openId] === c && $('viewer').open) showViewer();
    labels();
  };
  img.onerror = () => { if (c.wanted === time) c.wanted = c.time; if (!c.url) c.pic.textContent = 'Photo unavailable'; };
  img.src = url;
}

async function read(at) {
  // The feed expects Singapore time without an offset.
  const query = at ? `?date_time=${new Date(at + 8 * 3600000).toISOString().slice(0, 19)}` : '';
  const res = await fetch(API + query, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = (await res.json()).items?.[0]?.cameras;
  if (!Array.isArray(list)) throw new Error('Unexpected response');
  for (const cam of list) {
    const c = Object.hasOwn(cards, cam.camera_id) && cards[cam.camera_id], time = Date.parse(cam.timestamp);
    const url = String(cam.image || '').replace(/^http:/, 'https:');
    if (c && time && url.startsWith('https://')) setPhoto(c, url, time);
  }
}

async function load() {
  if (busy) return;
  busy = true; labels();
  const now = Date.now(), all = Object.values(cards);
  try {
    await read();
    checkedAt = Date.now(); failed = false;
    const slot = Math.floor(now / STEP_MS) * STEP_MS;
    for (let i = 0; i < LOOK_BACK; i++) {
      const at = slot - i * STEP_MS;
      if (all.every(c => c.wanted >= at - STEP_MS)) break;
      if (seen.has(at)) continue;
      await read(at);
      seen.add(at);
    }
  } catch (e) {
    console.error(e);
    if (checkedAt < now) failed = true;
  }
  for (const c of all) if (!c.url && !c.wanted) c.pic.textContent = failed ? 'Not loaded' : 'No recent photo';
  busy = false; labels();
}

function holiday() {
  const day = 86400000, today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Singapore' })).getTime();
  const next = LONG_WEEKENDS.find(([a, b]) => today >= Date.parse(a) - 3 * day && today <= Date.parse(b));
  $('warn').hidden = !next;
  if (!next) return;
  const f = d => new Date(d).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  $('warnText').textContent = `${next[2]}, ${f(next[0])} to ${f(next[1])}. Expect heavier traffic, including the evening before.`;
}

$('refresh').onclick = load;
$('close').onclick = () => $('viewer').close();
$('viewer').onclick = e => { if (e.target === $('viewer')) $('viewer').close(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { holiday(); load(); } });
setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
setInterval(labels, 15000);
holiday(); load();
