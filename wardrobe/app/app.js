import { readPhoto, rotate, makeMask, applyMask, frame, saveCut, toBlob, canvas } from './photo.js';

// ---------- vocabulary ----------
const CATS = ['Tops', 'Shirts', 'Knitwear', 'Outerwear', 'Pants', 'Shorts', 'Dresses', 'Skirts', 'Suits', 'Shoes', 'Bags', 'Accessories', 'Activewear'];
const COLORS = ['Black', 'White', 'Gray', 'Navy', 'Blue', 'Green', 'Brown', 'Tan', 'Red', 'Pink', 'Orange', 'Yellow', 'Purple', 'Multicolor'];
const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'], DRESS = ['Casual', 'Smart casual', 'Business', 'Formal', 'Sport'];
const STATUS = { owned: 'In my closet', wishlist: 'Wishlist', donate: 'To donate', sell: 'To sell', gone: 'Gone' };
const SHAPES = {
  tee: 'M30 12 10 26l9 18 9-5v49h44V39l9 5 9-18-20-14c-4 8-32 8-40 0Z',
  trousers: 'M28 8h44l7 84H57L50 36l-7 56H21Z', shorts: 'M24 20h52l8 52H55l-5-22-5 22H16Z',
  dress: 'M34 6c2 9 30 9 32 0l6 26-7 14 17 46H18l17-46-7-14Z', skirt: 'M32 14h36l16 70H16Z',
  coat: 'M34 8 14 22 8 74h14l5-28v46h21V24L36 8Zm32 0 20 14 6 52H78l-5-28v46H52V24L64 8Z',
  shoe: 'M10 34c12 8 24 2 30 0 8 16 22 20 40 24 9 2 12 8 11 16H10Z',
  bag: 'M14 38h72l6 50H8Zm18-4c0-30 36-30 36 0h-7c0-20-22-20-22 0Z', hat: 'M24 58c0-46 52-46 52 0 12 2 18 6 18 11 0 14-88 14-88 0 0-5 6-9 18-11Z',
};
const SHAPE_OF = { Tops: 'tee', Shirts: 'tee', Knitwear: 'tee', Activewear: 'tee', Outerwear: 'coat', Suits: 'coat', Pants: 'trousers', Shorts: 'shorts', Dresses: 'dress', Skirts: 'skirt', Shoes: 'shoe', Bags: 'bag', Accessories: 'hat' };

// The parts of an outfit, and which categories can fill each one.
const SLOTS = {
  layer: ['Layer', ['Outerwear', 'Suits', 'Knitwear', 'Shirts']], top: ['Top', ['Tops', 'Shirts', 'Knitwear', 'Dresses', 'Activewear']], bottom: ['Bottom', ['Pants', 'Shorts', 'Skirts', 'Suits', 'Activewear']],
  shoes: ['Shoes', ['Shoes']], mid: ['Sweater', ['Knitwear', 'Shirts']], bag: ['Bag', ['Bags']], extra: ['Accessory', ['Accessories']],
}, CORE = ['layer', 'top', 'bottom', 'shoes'];
const STYLE = [
  ['build', 'Height, build and sizes', '6′2″, slim, long arms. Large tall in shirts, 33 × 34 pants'], ['fit', 'How you like clothes to fit', 'Boxy tees, relaxed pants, nothing tight in the leg'],
  ['likes', 'Looks you like', 'Workwear, Americana, all black at night'], ['week', 'What your week needs', 'Work from home, client calls, gym three times, school runs'], ['avoid', 'Never suggest', 'Shorts at dinner, brown shoes with black pants'],
];

// ---------- small helpers ----------
const $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg'), pick = $('#pick');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const since = s => Math.round((day(iso()) - day(s)) / 864e5);
const nice = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => s === iso() ? 'Today' : s === shift(iso(), -1) ? 'Yesterday' : s === shift(iso(), 1) ? 'Tomorrow' : day(s).toLocaleDateString('en-US', o);
const money = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n < 100 && n % 1 ? 2 : 0 });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const opts = (list, v, blank) => (blank != null ? `<option value="">${blank}</option>` : '') + list.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const uniq = a => [...new Set(a)];
let toastTimer; const toastEl = $('#toast');
function toast(msg, undo) {
  const t = toastEl; t.replaceChildren(Object.assign(document.createElement('span'), { textContent: msg }));
  if (undo) { const b = Object.assign(document.createElement('button'), { textContent: 'Undo' }); b.onclick = () => { t.replaceChildren(); undo(); }; t.append(b); }
  const open = document.querySelector('dialog[open]'); (open || document.body).append(t);   // a modal hides what is behind it
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.replaceChildren(), undo ? 7000 : 4000);
}

// ---------- data ----------
let db, assets, sample, canSee = false, downloads;
const D = { items: {}, wears: {}, outfits: {}, plans: {}, trips: {}, profile: {} }, KINDS = Object.keys(D).length, loaded = new Set();
const ui = { view: 'closet', q: '', cat: '', color: '', season: '', sort: 'new', show: 'owned', wearDay: null, month: iso().slice(0, 7), stale: 90, look: null, looks: [], thinking: false, ideaFor: '', gaps: '' };
const chain = {};   // one write at a time per document
const queue = (path, job) => (chain[path] = (chain[path] || Promise.resolve()).catch(() => {}).then(job));
function fail(e) {
  toast({ quota_exceeded: 'Storage is full. Delete some items or photos, then try again.', invalid_argument: 'That change was refused. Reload the page and try again.' }[e?.code] || 'That didn’t save. Check your connection and try again.');
  throw e;
}
const put = (c, id, data) => queue(`${c}/${id}`, () => db.doc(`${c}/${id}`).set(data)).catch(fail);
const patch = (c, id, data) => queue(`${c}/${id}`, () => db.doc(`${c}/${id}`).update(data)).catch(fail);
const drop = (c, id) => queue(`${c}/${id}`, () => db.doc(`${c}/${id}`).delete()).catch(fail);
const newId = () => db.collection('items').doc().id;

const all = () => Object.values(D.items);
const byStatus = s => all().filter(i => i.status === s);
const item = id => D.items[id];
const live = ids => (ids || []).filter(id => D.items[id]);
let W = {};   // wear stats, rebuilt when wears change
function countWears() {
  W = {};
  for (const [d, w] of Object.entries(D.wears)) for (const id of w.items || []) { const s = W[id] ??= { n: 0, last: '' }; s.n++; if (d > s.last) s.last = d; }
}
const wears = i => (W[i.id]?.n || 0) + (Number(i.priorWears) || 0);
const cpw = i => i.price > 0 && wears(i) ? i.price / wears(i) : null;
const idle = i => since(W[i.id]?.last || i.added || iso());

// ---------- pictures ----------
const photoId = i => i.photo?.[i.photo.use] || i.photo?.cut || i.photo?.orig;
const shape = cat => `<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="${SHAPES[SHAPE_OF[cat]] || SHAPES.tee}"/></svg>`;
function pic(i, flag = '') {
  const id = i && photoId(i), raw = id && id === i.photo.orig;
  return `<span class="pic">${id ? `<img loading="lazy" alt="" class="${raw ? 'raw' : ''}" src="/_blob/${encodeURIComponent(id)}">` : shape(i?.category)}${flag ? `<span class="flag">${esc(flag)}</span>` : ''}</span>`;
}
const collage = ids => { const l = live(ids).slice(0, 4); return `<span class="set ${['one', 'one', '', 'three', ''][l.length]}">${l.map(id => pic(item(id))).join('') || '<span class="pic"></span>'}</span>`; };
function tile(i, { act = 'open', on = null, sub, flag } = {}) {
  const w = wears(i);
  return `<button class="item" data-act="${act}" data-id="${esc(i.id)}"${on == null ? '' : ` aria-pressed="${on}"`}>${pic(i, flag)}<b>${esc(i.name || 'Unnamed')}</b><small>${esc(sub ?? (i.status === 'owned' ? (w ? `Worn ${w}×` : 'Not worn yet') : STATUS[i.status] || 'Needs a check'))}</small></button>`;
}

// ---------- views ----------
const RAIL = (() => {
  const g = [['tee', 60, '#2456c9'], ['coat', 158, '#1d1d1f'], ['dress', 262, '#d8432f'], ['trousers', 362, '#3d5a80'], ['tee', 458, '#ffd02e']];
  return `<svg viewBox="0 0 560 330" role="img" aria-label="Clothes hanging on a rail"><path d="M18 34h524M36 34v290M524 34v290M14 324h48M498 324h48" stroke="#141414" stroke-width="7" stroke-linecap="round" fill="none"/>${g.map(([s, x, c], n) => `<g transform="translate(${x - 14} 56) rotate(${[-2, 1, -1, 2, 1][n]} 50 0)"><path d="M50 26V8c0-8-10-8-10-1M50 24 22 42h56Z" transform="translate(0 -16)" fill="none" stroke="#141414" stroke-width="3.5" stroke-linejoin="round"/><g transform="translate(-6 8) scale(1.12 1.5)"><path d="${SHAPES[s]}" fill="${c}"/><path d="M50 20 72 16l7 76H58Z" fill="#000" opacity="${s === 'trousers' || s === 'coat' ? 0 : .12}" clip-path="url(#c${n})"/></g></g><clipPath id="c${n}"><path d="${SHAPES[s]}"/></clipPath>`).join('')}<g fill="#7a4a2b"><path transform="translate(120 262) scale(.72)" d="${SHAPES.shoe}"/><path transform="translate(196 262) scale(.72)" d="${SHAPES.shoe}"/></g><path transform="translate(384 252) scale(.78)" fill="#2f6f4f" d="${SHAPES.bag}"/></svg>`;
})();
const emptyCloset = () => `<section class="empty"><div><h2>Your rail is waiting</h2><p class="quiet">Add a few photos at once. Each piece is cut out onto the same background, and Claude fills in the details for you to check.</p><button class="ink" data-act="add">Add photos</button><button class="text" data-act="blank" style="color:#1f4fd1">Add one without a photo</button></div>${RAIL}</section>
<p class="quiet">For the cleanest cutouts, lay the item flat or hang it against a wall of a different color, in daylight, with the whole piece in shot.</p>`;

function filtered() {
  const q = ui.q.trim().toLowerCase();
  const l = byStatus(ui.show).filter(i => (!ui.cat || i.category === ui.cat) && (!ui.color || i.color === ui.color) && (!ui.season || !i.seasons?.length || i.seasons.includes(ui.season))
    && (!q || [i.name, i.brand, i.color, i.category, i.material, i.pattern, i.size, i.notes].join(' ').toLowerCase().includes(q)));
  const by = { new: (a, b) => (b.created || 0) - (a.created || 0), name: (a, b) => (a.name || '').localeCompare(b.name || ''), most: (a, b) => wears(b) - wears(a), idle: (a, b) => idle(b) - idle(a), cpw: (a, b) => (cpw(b) ?? -1) - (cpw(a) ?? -1) };
  return l.sort(by[ui.sort]);
}
const gridHtml = () => { const l = filtered(), groups = ui.cat ? [[ui.cat, l]] : [...CATS, ''].map(c => [c, l.filter(i => (i.category || '') === c)]).filter(g => g[1].length);
  return l.length ? groups.map(([c, x]) => `<section><h2>${c || 'Other'}</h2><div class="grid">${x.map(i => tile(i, { flag: i.studio === 'ready' ? 'New photo' : '' })).join('')}</div></section>`).join('') : `<p class="quiet">${byStatus(ui.show).length ? 'Nothing matches those filters.' : `Nothing in “${STATUS[ui.show]}” yet.`}</p>`; };

const slotItems = k => byStatus('owned').filter(i => SLOTS[k][1].includes(i.category));
const lookIds = l => uniq(live(Object.values(l?.slots || {}))).filter(id => item(id).status === 'owned');
function generator() {
  const l = ui.look, n = ui.looks.indexOf(l), off = ui.thinking ? ' disabled' : '';
  const card = k => {
    const id = lookIds(l).includes(l.slots[k]) ? l.slots[k] : '', i = item(id), held = id && l.held.includes(k), list = slotItems(k), cats = SLOTS[k][1].filter(c => list.some(x => x.category === c));
    return `<div class="slot"><div class="row top"><strong>${SLOTS[k][0]}</strong>${id ? `<button class="hold" data-act="hold" data-v="${k}" aria-pressed="${!!held}" aria-label="Hold ${esc(i.name)}"${off}>${held ? 'Held' : 'Hold'}</button>` : ''}</div>
      ${id ? `<button class="item" data-act="open" data-id="${esc(id)}" aria-label="Open ${esc(i.name)}">${pic(i)}</button>` : `<span class="pic none">${shape(SLOTS[k][1][0])}</span>`}
      <select id="slot-${k}" data-slot="${k}" aria-label="${SLOTS[k][0]}"${off}><option value="">${list.length ? 'None' : 'Nothing in your closet'}</option>${cats.map(c => `<optgroup label="${c}">${opts(list.filter(x => x.category === c).map(x => [x.id, x.name]), id)}</optgroup>`).join('')}</select></div>`;
  };
  const shown = l && Object.keys(SLOTS).filter(k => CORE.includes(k) || k in l.slots), more = l && Object.keys(SLOTS).filter(k => !shown.includes(k) && slotItems(k).length);
  return `<section class="band"><form id="idea-form" class="ask"><label for="idea-for">Describe the plan and the weather<textarea id="idea-for" rows="2" placeholder="Client dinner tonight, about 45 degrees and dry">${esc(ui.ideaFor)}</textarea></label><button class="ink"${off}>${ui.thinking ? 'Thinking…' : l ? l.held.length ? 'Restyle around held' : 'Try another look' : 'Get an outfit'}</button></form>
    ${styleText() ? '' : '<p class="quiet">Suggestions get better once Claude knows your build and taste. It takes a minute to <button class="text inline" data-act="style">set up your style</button>.</p>'}</section>
  ${l ? `<section id="look"><div class="row top"><div><h2>${esc(l.name)}</h2>${l.for ? `<p class="quiet">${esc(l.for)}</p>` : ''}</div>${ui.looks.length > 1 ? `<div class="row"><button data-act="turn" data-v="-1" aria-label="Previous look"${n < 1 ? ' disabled' : off}>‹</button><span>Look ${n + 1} of ${ui.looks.length}</span><button data-act="turn" data-v="1" aria-label="Next look"${n >= ui.looks.length - 1 ? ' disabled' : off}>›</button></div>` : ''}</div>
    ${l.changed ? '<p class="quiet">You’ve swapped pieces since Claude suggested this.</p>' : `<p class="why">${esc(l.why)}</p>${l.tip ? `<p class="quiet"><strong>Tip:</strong> ${esc(l.tip)}</p>` : ''}`}
    <div class="look">${shown.map(card).join('')}</div>
    <div class="row">${more.map(k => `<button data-act="addslot" data-v="${k}"${off}>Add ${SLOTS[k][0].toLowerCase()}</button>`).join('')}<span style="flex:1"></span><button data-act="wore" data-today="1" data-ids="${esc(lookIds(l).join())}"${lookIds(l).length ? '' : ' disabled'}>Wore today</button><button class="ink" data-act="savelook"${l.saved || lookIds(l).length < 2 ? ' disabled' : ''}>${l.saved ? 'Saved' : 'Save outfit'}</button></div></section>` : ''}`;
}

const views = {
  closet() {
    const drafts = byStatus('draft');
    if (!all().length) return emptyCloset();
    const shown = byStatus(ui.show), cats = CATS.filter(c => shown.some(i => i.category === c));
    const queued = all().filter(i => i.studio === 'requested' && i.status !== 'draft').length;
    return `${drafts.length ? `<section class="band"><div class="row top"><h3>${plural(drafts.length, 'new item')} to check</h3><button class="ink" data-act="open" data-id="${esc(drafts[0].id)}">Check details</button></div><div class="strip">${drafts.map(i => tile(i, { sub: i.category || 'Needs details' })).join('')}</div></section>` : ''}
    <div class="tools"><input id="q" type="search" placeholder="Search name, brand, color" aria-label="Search" value="${esc(ui.q)}">
      <select id="f-color" aria-label="Color">${opts(COLORS.filter(c => shown.some(i => i.color === c)), ui.color, 'Any color')}</select>
      <select id="f-season" aria-label="Season">${opts(SEASONS, ui.season, 'Any season')}</select>
      <select id="f-sort" aria-label="Sort">${opts([['new', 'Newest'], ['name', 'Name'], ['most', 'Most worn'], ['idle', 'Longest unworn'], ['cpw', 'Cost per wear']], ui.sort)}</select></div>
    <div class="chips" role="group" aria-label="Category">${['', ...cats].map(c => `<button data-act="cat" data-v="${c}" aria-pressed="${ui.cat === c}">${c || 'All'} ${c ? shown.filter(i => i.category === c).length : shown.length}</button>`).join('')}</div>
    <div class="groups" id="grid">${gridHtml()}</div>
    ${queued ? `<div class="row"><p class="quiet">${plural(queued, 'studio photo')} waiting. In Claude Code, ask Claude to “run the studio queue”.</p><button class="text" data-act="copyask">Copy that request</button></div>` : ''}
    <div class="row"><span class="quiet">Show</span><div class="chips">${Object.entries(STATUS).map(([k, t]) => `<button data-act="show" data-v="${k}" aria-pressed="${ui.show === k}">${t}</button>`).join('')}</div><button class="text" data-act="blank">Add without a photo</button></div>`;
  },

  wear() {
    const d = ui.wearDay || iso(), worn = live(D.wears[d]?.items), plan = D.plans[d], owned = byStatus('owned').sort((a, b) => wears(b) - wears(a)), sets = Object.values(D.outfits);
    if (!owned.length) return emptyCloset();
    const planned = live(plan?.items);
    return `<div class="row top"><h2>What did you wear ${d === iso() ? 'today' : `on ${nice(d, { weekday: 'long', month: 'long', day: 'numeric' }).replace('on Yesterday', 'yesterday')}`}?</h2><div class="row"><button data-act="wday" data-v="-1" aria-label="Day before">‹</button><input id="wear-day" type="date" style="width:auto" aria-label="Day" max="${iso()}" value="${d}"><button data-act="wday" data-v="1" aria-label="Day after"${d >= iso() ? ' disabled' : ''}>›</button></div></div>
    ${planned.length && !planned.every(id => worn.includes(id)) ? `<section class="band"><div class="row top"><h3>You planned ${esc(plan.name || 'this')}</h3><button class="ink" data-act="wore" data-ids="${esc(planned.join())}">Wore it</button></div><div class="strip">${planned.map(id => pic(item(id))).join('')}</div></section>` : ''}
    <p class="quiet" id="worn-line">${worn.length ? `${plural(worn.length, 'item')} logged. Tap again to take one off.` : 'Tap everything you wore. It saves as you go.'}</p>
    ${sets.length ? `<section><h3>Whole outfits</h3><div class="strip">${sets.map(o => `<button class="item" data-act="wore" data-ids="${esc(live(o.items).join())}">${collage(o.items)}<b>${esc(o.name)}</b></button>`).join('')}</div></section>` : ''}
    ${CATS.concat('').map(c => { const l = owned.filter(i => (i.category || '') === c); return l.length ? `<section><h3>${c || 'Other'}</h3><div class="grid small">${l.map(i => tile(i, { act: 'togglewear', on: worn.includes(i.id) })).join('')}</div></section>` : ''; }).join('')}`;
  },

  outfits() {
    const l = Object.values(D.outfits).sort((a, b) => (b.created || 0) - (a.created || 0)), owned = byStatus('owned');
    if (!owned.length) return emptyCloset();
    return `<div class="row top"><h2>What should I wear?</h2><div class="row"><button data-act="style">${styleText() ? 'Your style' : 'Set up your style'}</button><button data-act="newoutfit">Build it myself</button></div></div>
    ${sample ? generator() : ''}
    ${l.length ? '<h2>Saved outfits</h2>' : ''}
    ${l.length ? `<div class="cards">${l.map(o => `<div class="card"><button class="item" data-act="editoutfit" data-id="${esc(o.id)}">${collage(o.items)}<b>${esc(o.name)}</b><small>${esc([plural(live(o.items).length, 'item'), o.occasion].filter(Boolean).join(', '))}</small></button>${o.tip ? `<p class="quiet">${esc(o.tip)}</p>` : ''}<div class="row"><button data-act="wore" data-today="1" data-ids="${esc(live(o.items).join())}">Wore today</button><button data-act="planoutfit" data-id="${esc(o.id)}">Plan</button></div></div>`).join('')}</div>` : '<p class="quiet">No outfits saved yet. Build one from pieces you own, then plan it for a day or log it in one tap.</p>'}`;
  },

  plan() {
    const [y, m] = ui.month.split('-').map(Number), first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), t = iso();
    const cells = Array.from({ length: n }, (_, k) => {
      const d = `${ui.month}-${String(k + 1).padStart(2, '0')}`, worn = live(D.wears[d]?.items), pl = live(D.plans[d]?.items), ids = worn.length ? worn : pl, trip = Object.values(D.trips).find(x => x.start <= d && d <= x.end);
      return `<button class="day${d === t ? ' now' : ''}${worn.length ? '' : ' plan'}" data-act="day" data-v="${d}" aria-label="${day(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}: ${worn.length ? `wore ${plural(worn.length, 'item')}` : pl.length ? `planned ${plural(pl.length, 'item')}` : 'nothing yet'}"${k ? '' : ` style="grid-column-start:${first.getDay() + 1}"`}><span>${k + 1} <span class="lab">${esc(trip?.name || (worn.length ? 'Worn' : pl.length ? 'Planned' : ''))}</span></span><span class="thumbs">${ids.slice(0, 4).map(id => pic(item(id))).join('')}</span></button>`;
    }).join('');
    const trips = Object.values(D.trips).sort((a, b) => (a.start < b.start ? -1 : 1));
    return `<div class="row top"><h2>${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2><div class="row"><button data-act="month" data-v="-1" aria-label="Previous month">‹</button><button data-act="month" data-v="0">This month</button><button data-act="month" data-v="1" aria-label="Next month">›</button></div></div>
    <div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<span>${d}</span>`).join('')}${cells}</div>
    <section><div class="row top"><h2>Trips</h2><button data-act="trip" class="ink">Plan a trip</button></div>
    ${trips.length ? `<div class="cards">${trips.map(x => { const ids = live(x.items), done = ids.filter(id => x.packed?.includes(id)).length; return `<button class="item" data-act="trip" data-id="${esc(x.id)}">${collage(ids)}<b>${esc(x.name)}</b><small>${esc(nice(x.start, { month: 'short', day: 'numeric' }))} to ${esc(nice(x.end, { month: 'short', day: 'numeric' }))}, ${done} of ${ids.length} packed</small></button>`; }).join('')}</div>` : '<p class="quiet">Add a trip to make a packing list from your closet and tick things off as you pack.</p>'}</section>`;
  },

  decide() {
    const own = byStatus('owned'); if (!all().length) return emptyCloset();
    const spent = own.reduce((a, i) => a + (Number(i.price) || 0), 0), recent = own.filter(i => W[i.id]?.last && since(W[i.id].last) <= 30).length;
    const costs = own.filter(cpw).sort((a, b) => cpw(b) - cpw(a)), worst = costs.slice(0, 6), top = cpw(worst[0] || {}) || 1;
    const stale = own.filter(i => idle(i) >= ui.stale).sort((a, b) => idle(b) - idle(a)), cats = CATS.map(c => [c, own.filter(i => i.category === c)]).filter(c => c[1].length).sort((a, b) => b[1].length - a[1].length), most = cats[0]?.[1].length || 1;
    const wish = byStatus('wishlist'), out = [...byStatus('donate'), ...byStatus('sell')];
    const avg = costs.length ? costs.reduce((a, i) => a + i.price, 0) / costs.reduce((a, i) => a + wears(i), 0) : null;
    return `<div class="figs"><div><b>${own.length}</b><span>items in your closet</span></div><div><b>${own.length ? Math.round(recent / own.length * 100) : 0}%</b><span>worn in the last 30 days</span></div><div><b>${spent ? money(Math.round(spent)) : '–'}</b><span>spent, where you gave a price</span></div><div><b>${avg ? money(avg) : '–'}</b><span>average cost per wear</span></div></div>
    <section><div class="row top"><h2>Not worn lately</h2><label class="row" for="stale" style="display:flex">Unworn for<select id="stale" style="width:auto">${opts([[30, '30 days'], [60, '60 days'], [90, '90 days'], [180, '6 months'], [365, 'a year']].map(([k, t]) => [String(k), t]), String(ui.stale))}</select></label></div>
    ${stale.length ? `<ul class="list">${stale.slice(0, 12).map(i => `<li><button class="item" data-act="open" data-id="${esc(i.id)}" aria-label="Open ${esc(i.name)}">${pic(i)}</button><p><strong>${esc(i.name)}</strong><br><span class="quiet">${W[i.id]?.last ? `Last worn ${plural(idle(i), 'day')} ago` : `Added ${plural(idle(i), 'day')} ago, no wears logged`}</span></p><div class="row"><button data-act="status" data-id="${esc(i.id)}" data-v="donate">Donate</button><button data-act="status" data-id="${esc(i.id)}" data-v="sell">Sell</button></div></li>`).join('')}</ul>${stale.length > 12 ? `<p class="quiet">And ${stale.length - 12} more. Sort the closet by “Longest unworn” to see them all.</p>` : ''}` : '<p class="quiet">Nothing here. Items show up once they’ve gone this long without a logged wear.</p>'}</section>
    <div class="two"><section><h2>Highest cost per wear</h2>${worst.length ? `<ul class="bars">${worst.map(i => `<li><span>${esc(i.name)}</span><i style="width:${cpw(i) / top * 100}%"></i><em>${money(cpw(i))}, ${wears(i)}×</em></li>`).join('')}</ul>` : '<p class="quiet">Add a price to an item and log a wear to see this.</p>'}</section>
    <section><h2>What you own</h2><ul class="bars">${cats.map(([c, l]) => `<li><span>${c}</span><i style="width:${l.length / most * 100}%"></i><em>${l.length}</em></li>`).join('')}</ul>${sample ? `<div class="row"><button data-act="gaps"${ui.gaps === 'busy' ? ' disabled' : ''}>${ui.gaps === 'busy' ? 'Thinking…' : 'Ask Claude what’s missing'}</button></div>${ui.gaps && ui.gaps !== 'busy' ? `<p class="answer">${esc(ui.gaps)}</p>` : ''}` : ''}</section></div>
    <section><div class="row top"><h2>Wishlist</h2><button data-act="blank" data-v="wishlist">Add to wishlist</button></div>${wish.length ? `<ul class="list">${wish.map(i => { const same = own.filter(o => o.category === i.category && o.color && o.color === i.color).length; return `<li><button class="item" data-act="open" data-id="${esc(i.id)}" aria-label="Open ${esc(i.name)}">${pic(i)}</button><p><strong>${esc(i.name)}</strong>${i.price ? ` ${money(i.price)}` : ''}<br><span class="quiet">${same ? `You already own ${same} ${esc(i.color.toLowerCase())} in ${esc(i.category.toLowerCase())}` : 'Nothing similar in your closet'}</span></p><div class="row">${/^https:\/\//.test(i.link || '') ? `<a class="btn" style="text-decoration:none" href="${esc(i.link)}" target="_blank" rel="noopener">Shop</a>` : ''}<button data-act="status" data-id="${esc(i.id)}" data-v="owned">Bought it</button></div></li>`; }).join('')}</ul>` : '<p class="quiet">Keep things you’re considering here. You’ll see when you already own something close.</p>'}</section>
    <section><h2>On the way out</h2>${out.length ? `<ul class="list">${out.map(i => `<li><button class="item" data-act="open" data-id="${esc(i.id)}" aria-label="Open ${esc(i.name)}">${pic(i)}</button><p><strong>${esc(i.name)}</strong><br><span class="quiet">${STATUS[i.status]}</span></p><div class="row"><button data-act="status" data-id="${esc(i.id)}" data-v="gone">It’s gone</button><button data-act="status" data-id="${esc(i.id)}" data-v="owned">Keep it</button></div></li>`).join('')}</ul>` : '<p class="quiet">Items you mark to donate or sell wait here until they leave the house.</p>'}</section>
    ${downloads ? '<div class="row"><button data-act="export">Download my data</button><span class="quiet">Everything except the photos, as a JSON file.</span></div>' : ''}`;
  },
};

function render() {
  if (loaded.size < KINDS) return;
  const f = document.activeElement, id = main.contains(f) && f.id, sel = id && f.type !== 'date' && f.selectionStart, typed = id && f.value, chips = main.querySelector('.chips')?.scrollLeft;
  main.innerHTML = views[ui.view]();
  if (chips && main.querySelector('.chips')) main.querySelector('.chips').scrollLeft = chips;
  if (id) { const e = document.getElementById(id); if (e) { if (typed != null && e.tagName === 'INPUT') e.value = typed; e.focus({ preventScroll: true }); if (sel != null && e.setSelectionRange) try { e.setSelectionRange(sel, sel); } catch {} } }
}
function route() {
  const v = location.hash.slice(1); ui.view = views[v] ? v : 'closet';
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + ui.view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  render(); scrollTo(0, 0);
}

// ---------- item editor ----------
let form = null;   // { kind, id, base } for whatever dialog is open
const closeDlg = d => { if (d === dlg) form = null; if (d.contains(toastEl)) document.body.append(toastEl); if (d.open) d.close(); d.innerHTML = ''; };
function show(d, html) { const t = d.contains(toastEl); if (t) toastEl.remove(); d.innerHTML = html; if (!d.open) d.showModal(); if (t) d.append(toastEl); d.querySelector('.db')?.scrollTo(0, 0); }

function openItem(id, base) {
  const i = id ? item(id) : base; if (!i) return;
  form = { kind: 'item', id, base };
  const draft = i.status === 'draft', p = i.photo || {}, s = W[id], field = (k, t, x = '') => `<label for="i-${k}">${t}<input id="i-${k}" name="${k}" value="${esc(i[k])}" ${x}></label>`;
  const studio = !p.orig || !id ? '' : i.studio === 'requested' ? '<p class="quiet">Studio photo is in the queue. This is your cutout until then.</p>'
    : p.studio ? `<button type="button" data-act="compare">Compare photos</button>` : `<button type="button" data-act="studio">Queue studio photo</button>${i.studio === 'failed' ? '<p class="quiet">The last studio photo didn’t work. You can queue it again.</p>' : ''}`;
  show(dlg, `<div class="dh"><h2 id="dlg-title">${draft ? 'Check the details' : id ? 'Edit item' : 'New item'}</h2><button type="button" data-act="close">Close</button></div>
  <form id="item-form" class="db"><div class="edit"><div class="side">${pic(i)}<div class="row">
    ${id ? `<button type="button" data-act="replace">${p.orig ? 'Replace photo' : 'Add photo'}</button>${p.orig ? `<button type="button" data-act="touch">Fix cutout</button>${studio}` : ''}${canSee && photoId(i) ? '<button type="button" data-act="retag">Fill in with Claude</button>' : ''}` : '<p class="quiet">Save first, then add a photo.</p>'}</div></div>
  <div class="fields"><label class="wide" for="i-name">Name<input id="i-name" name="name" value="${esc(i.name)}" required placeholder="Blue oxford shirt"></label>
    <label for="i-category">Category<select id="i-category" name="category" required>${opts(CATS, i.category, 'Choose one')}</select></label><label for="i-color">Main color<select id="i-color" name="color">${opts(COLORS, i.color, 'Not set')}</select></label>
    ${field('brand', 'Brand')}${field('size', 'Size')}${field('material', 'Material')}${field('pattern', 'Pattern')}
    <label for="i-dress">Dress level<select id="i-dress" name="dress">${opts(DRESS, i.dress, 'Not set')}</select></label><label for="i-status">Where it is<select id="i-status" name="status">${opts(Object.entries(STATUS), draft ? 'owned' : i.status)}</select></label>
    <fieldset class="wide"><legend>Seasons</legend><div class="checks">${SEASONS.map(x => `<label for="i-s-${x}"><input type="checkbox" id="i-s-${x}" name="seasons" value="${x}"${i.seasons?.includes(x) ? ' checked' : ''}>${x}</label>`).join('')}</div></fieldset>
    ${field('price', 'Price paid (USD)', 'type="number" min="0" step="0.01" inputmode="decimal"')}${field('bought', 'Bought on', 'type="date"')}${field('priorWears', 'Wears before tracking', 'type="number" min="0" step="1" inputmode="numeric"')}${field('link', 'Shop link', 'type="url" placeholder="https://"')}
    <label class="wide" for="i-notes">Notes<textarea id="i-notes" name="notes" rows="2">${esc(i.notes)}</textarea></label></div></div>
    ${id && !draft ? `<p class="stats"><span>Worn <b>${wears(i)}×</b></span><span>Last worn <b>${s?.last ? esc(nice(s.last)) : 'never logged'}</b></span>${cpw(i) ? `<span>Cost per wear <b>${money(cpw(i))}</b></span>` : ''}</p>` : ''}</form>
  <div class="df">${id ? '<button type="button" class="bad" data-act="delete">Delete</button>' : ''}<span class="gap"></span>${id && i.status === 'owned' ? `<button type="button" data-act="woreone">${D.wears[iso()]?.items?.includes(id) ? 'Worn today' : 'Wore today'}</button>` : ''}<button class="ink" form="item-form">${draft && byStatus('draft').length > 1 ? 'Save and check next' : 'Save'}</button></div>`);
}
function readForm() {
  const f = $('#item-form'); if (!f) return {};
  const o = Object.fromEntries([...new FormData(f)].filter(([k]) => k !== 'seasons'));
  o.seasons = [...f.querySelectorAll('[name=seasons]:checked')].map(e => e.value);
  o.price = o.price === '' ? null : Number(o.price); o.priorWears = o.priorWears === '' ? null : Number(o.priorWears); o.name = o.name.trim();
  return o;
}
async function saveItem() {
  const v = readForm(), { id, base } = form, wasDraft = id && item(id)?.status === 'draft';
  if (id) await patch('items', id, v);
  else { const n = newId(); await put('items', n, { ...base, ...v, id: n, added: iso(), created: Date.now() }); }
  const next = wasDraft && byStatus('draft').find(i => i.id !== id);
  if (next) { openItem(next.id); toast(`Saved ${v.name}`); } else { closeDlg(dlg); toast(`Saved ${v.name}`); }
}

// ---------- adding photos ----------
const jobs = { total: 0, done: 0, note: '' }; let replaceId = null, busy = Promise.resolve();
function jobBar() {
  const b = $('#jobs'); if (!jobs.total) { b.replaceChildren(); return; }
  const s = document.createElement('span'); s.textContent = `${jobs.note} (${Math.min(jobs.done + 1, jobs.total)} of ${jobs.total})`;
  const p = Object.assign(document.createElement('progress'), { max: jobs.total, value: jobs.done }); b.replaceChildren(s, p);
}
const say = t => { jobs.note = t; jobBar(); };
const modelNote = p => say(p < 1 ? `Getting the cutout tool ready, ${Math.round(p * 100)}%` : 'Removing the background');
async function store(photo) {   // upload original and standard picture
  say('Removing the background');
  let cut = null;
  try { const f = frame(photo, await makeMask(photo, modelNote)); if (f) cut = await saveCut(f); } catch (e) { console.warn('cutout failed', e); }
  say('Saving the photo');
  const orig = await toBlob(photo, 'image/jpeg', .86), [a, b] = await Promise.all([assets.upload(orig), cut && assets.upload(cut)]);
  return { photo: { orig: a.id, cut: b?.id || null, studio: null, use: b ? 'cut' : 'orig' }, look: orig, clean: !!b };
}
function addFiles(files) {
  if (!assets) return toast('Photos can’t be saved in this view. Open the page signed in on claude.ai.');
  jobs.total += files.length; const target = replaceId; replaceId = null; let missed = 0;
  for (const file of files) busy = busy.then(async () => {
    say('Reading the photo');
    try {
      const { photo, look, clean } = await store(await readPhoto(file)); if (!clean) missed++;
      const id = target || newId();
      if (target) { const old = item(id)?.photo; await patch('items', id, { photo, studio: 'requested' }); tidy(old); if (form?.id === id) reopen(); }
      else {
        await put('items', id, { id, status: 'draft', name: '', category: '', photo, studio: 'requested', added: iso(), created: Date.now() });
        if (canSee) { say('Claude is filling in the details'); await tag(id, look).catch(tagFail); }
      }
    } catch (e) { toast(e?.message && !e.code ? e.message : 'One photo didn’t save. Try adding it again.'); }
    if (++jobs.done >= jobs.total) { jobs.total = jobs.done = 0; if (missed) toast('Couldn’t find the item in one photo, so the original is shown. Use “Fix cutout” to paint it in.'); }
    jobBar();
  });
}
const tidy = p => { for (const id of [p?.orig, p?.cut, p?.studio]) if (id) assets?.delete(id).catch(() => {}); };
async function tag(id, blob) {
  const r = await sample.json(`The image is a photo of one item from a personal wardrobe. Describe the main item only.
Reply with only a JSON object:
{"name": short plain name such as "Navy linen shirt", "category": one of ${JSON.stringify(CATS)}, "color": one of ${JSON.stringify(COLORS)}, "pattern": such as "Plain" or "Striped", "material": best guess or "", "brand": only if a logo or label is readable, else "", "size": only if a label is readable, else "", "seasons": any of ${JSON.stringify(SEASONS)}, "dress": one of ${JSON.stringify(DRESS)}}`, { images: [blob], modelTier: 'default' });
  const t = (v, n = 60) => typeof v === 'string' ? v.slice(0, n) : '', one = (v, l) => l.includes(v) ? v : '';
  const got = { name: t(r?.name), category: one(r?.category, CATS), color: one(r?.color, COLORS), pattern: t(r?.pattern), material: t(r?.material), brand: t(r?.brand), size: t(r?.size, 20), dress: one(r?.dress, DRESS), seasons: Array.isArray(r?.seasons) ? r.seasons.filter(s => SEASONS.includes(s)) : [] };
  if (form?.id === id && $('#item-form')) fillForm(got, true);     // someone is already editing: only fill blanks
  else await patch('items', id, got);
}
function fillForm(v, blanksOnly) {
  for (const [k, x] of Object.entries(v)) {
    if (k === 'seasons') { const b = [...document.querySelectorAll('#item-form [name=seasons]')]; if (!blanksOnly || !b.some(e => e.checked)) b.forEach(e => e.checked = x.includes(e.value)); }
    else { const e = $(`#i-${k}`); if (e && x != null && (!blanksOnly || !e.value)) e.value = x; }
  }
}
function tagFail(e) {
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'images_unavailable'].includes(e?.code)) { canSee = false; toast('Claude isn’t available here, so fill in the details yourself.'); }
  else toast(e?.code === 'rate_limited' ? 'Claude is busy or you’ve hit a usage limit. Fill in the details now or try again later.' : 'Claude couldn’t read that one. Fill in the details, or try again from the item.');
}
const reopen = () => { const v = readForm(), id = form.id; openItem(id); fillForm(v); };
const fetchPhoto = async id => { const r = await fetch('/_blob/' + encodeURIComponent(id)); if (!r.ok) throw new Error('Couldn’t load the photo.'); return r.blob(); };

// ---------- fix cutout ----------
async function touchUp(id) {
  const i = item(id); if (!i?.photo?.orig) return;
  const kept = readForm(); show(pick, `<div class="dh"><h2 id="pick-title">Fix the cutout</h2><button type="button" data-act="close">Close</button></div><div class="db"><p class="quiet" id="paint-note">Loading the photo…</p><canvas id="paint" hidden aria-label="Photo with the background faded out"></canvas></div><div class="df" id="paint-tools"></div>`);
  let photo, mask;
  try {
    photo = await readPhoto(await fetchPhoto(i.photo.orig), 1200);
    mask = await makeMask(photo, p => { const n = $('#paint-note'); if (n) n.textContent = p < 1 ? `Getting the cutout tool ready, ${Math.round(p * 100)}%` : 'Removing the background…'; });
  } catch (e) { if ($('#paint-note')) $('#paint-note').textContent = e?.message || 'That didn’t work. Close this and try again.'; return; }
  const c = $('#paint'); if (!c) return;
  let mode = 'erase', size = 40, undo = [], last = null;
  $('#paint-note').textContent = 'Paint over anything that should go or come back. Faded areas are left out.';
  $('#paint-tools').innerHTML = `<div class="chips"><button data-m="erase" aria-pressed="true">Erase</button><button data-m="keep" aria-pressed="false">Bring back</button></div><label class="row" for="brush" style="display:flex">Brush<input id="brush" type="range" min="8" max="140" value="40" style="width:120px;padding:0;border:0"></label><button id="p-undo">Undo</button><button id="p-turn">Rotate</button><span class="gap"></span><button class="ink" id="p-save">Save cutout</button>`;
  c.hidden = false;
  const draw = () => { c.width = photo.width; c.height = photo.height; const g = c.getContext('2d'); g.globalAlpha = .22; g.drawImage(photo, 0, 0); g.globalAlpha = 1; g.drawImage(applyMask(photo, mask), 0, 0); };
  const copy = s => { const n = canvas(s.width, s.height); n.getContext('2d').drawImage(s, 0, 0); return n; };
  let queued = false; const soon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const at = e => { const r = c.getBoundingClientRect(), k = Math.min(r.width / c.width, r.height / c.height); return [(e.clientX - r.left - (r.width - c.width * k) / 2) / k, (e.clientY - r.top - (r.height - c.height * k) / 2) / k, 1 / k]; };
  const stroke = e => {
    const [x, y, k] = at(e), g = mask.getContext('2d'); g.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    g.lineCap = 'round'; g.lineWidth = size * k; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(...(last || [x, y])); g.lineTo(x + .01, y); g.stroke(); g.globalCompositeOperation = 'source-over'; last = [x, y]; soon();
  };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); undo.push(copy(mask)); if (undo.length > 12) undo.shift(); last = null; stroke(e); c.onpointermove = stroke; };
  c.onpointerup = c.onpointercancel = () => { c.onpointermove = null; last = null; };
  $('#brush').oninput = e => size = +e.target.value;
  $('#paint-tools').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; $('#paint-tools').querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#p-undo').onclick = () => { if (undo.length) { mask = undo.pop(); draw(); } };
  $('#p-turn').onclick = () => { photo = rotate(photo); mask = rotate(mask); undo = []; draw(); };
  $('#p-save').onclick = async ev => {
    ev.target.disabled = true; const f = frame(photo, mask);
    if (!f) { ev.target.disabled = false; return toast('There’s nothing left to save. Bring some of the item back first.'); }
    try {
      const up = await assets.upload(await saveCut(f)), cur = item(id).photo, old = cur.cut;
      await patch('items', id, { photo: { ...cur, cut: up.id, use: 'cut' } }); if (old) assets.delete(old).catch(() => {});
      closeDlg(pick); if (form?.id === id) { openItem(id); fillForm(kept); } toast('Cutout saved');
    } catch (e) { ev.target.disabled = false; if (!e?.code) toast('That didn’t save. Try again.'); }
  };
  draw();
}

// ---------- choosing items (outfits, days, trips) ----------
let P = null;
function picker(o) {
  P = { ...o, cat: '', sel: live(o.sel), packed: [...(o.packed || [])] };
  show(pick, `<div class="dh"><h2 id="pick-title">${esc(o.title)}</h2><button type="button" data-act="close">Close</button></div><form id="pick-form" class="db">${o.head || ''}<div id="chosen"></div>${o.sets && Object.keys(D.outfits).length ? `<section><h3>Saved outfits</h3><div class="strip">${Object.values(D.outfits).map(x => `<button type="button" class="item" data-act="useset" data-id="${esc(x.id)}">${collage(x.items)}<b>${esc(x.name)}</b></button>`).join('')}</div></section>` : ''}<div class="chips" id="pick-cats"></div><div class="grid small" id="pick-grid"></div></form><div class="df">${o.remove ? `<button type="button" class="bad" data-act="pickremove">${esc(o.removeLabel || 'Delete')}</button>` : ''}<span class="gap"></span><button class="ink" form="pick-form">${esc(o.save || 'Save')}</button></div>`);
  drawPick();
}
function drawPick() {
  const own = all().filter(i => i.status === 'owned' || P.sel.includes(i.id)), cats = CATS.filter(c => own.some(i => i.category === c));
  $('#chosen').innerHTML = P.sel.length ? `<h3>${P.pack ? `${P.packed.filter(x => P.sel.includes(x)).length} of ${P.sel.length} packed` : plural(P.sel.length, 'item') + ' chosen'}</h3>${P.pack ? `<ul class="list">${P.sel.map(id => `<li><span class="item">${pic(item(id))}</span><label for="pk-${esc(id)}" style="display:flex;align-items:center;gap:10px;min-height:44px"><input type="checkbox" id="pk-${esc(id)}" data-pack="${esc(id)}"${P.packed.includes(id) ? ' checked' : ''}>${esc(item(id).name)}</label><div class="row"><button type="button" class="text" data-act="picktoggle" data-id="${esc(id)}">Remove</button></div></li>`).join('')}</ul>` : `<div class="strip" style="margin-top:8px">${P.sel.map(id => tile(item(id), { act: 'picktoggle', sub: 'Tap to remove' })).join('')}</div>`}` : '<p class="quiet">Tap items below to add them.</p>';
  $('#pick-cats').innerHTML = ['', ...cats].map(c => `<button type="button" data-act="pickcat" data-v="${c}" aria-pressed="${P.cat === c}">${c || 'All'}</button>`).join('');
  $('#pick-grid').innerHTML = own.filter(i => !P.cat || i.category === P.cat).map(i => tile(i, { act: 'picktoggle', on: P.sel.includes(i.id) })).join('');
}
const need = () => { if (P.sel.length) return true; toast('Choose at least one item first.'); return false; };
function outfitDlg(id, base = {}) {
  const o = id ? D.outfits[id] : base;
  picker({ title: id ? 'Edit outfit' : 'Build an outfit', sel: o.items, save: 'Save outfit', head: `<div class="fields"><label for="o-name">Name<input id="o-name" required value="${esc(o.name)}" placeholder="Friday office"></label><label for="o-occ">Good for<input id="o-occ" value="${esc(o.occasion)}" placeholder="Work, dinner, weekend"></label></div>`,
    async done() { if (!need()) return; const k = id || newId(); await put('outfits', k, { ...o, id: k, created: o.created || Date.now(), name: $('#o-name').value.trim(), occasion: $('#o-occ').value.trim(), items: P.sel }); closeDlg(pick); toast('Outfit saved'); },
    remove: id && (async () => { await drop('outfits', id); closeDlg(pick); toast('Outfit deleted', () => put('outfits', id, o)); }) });
}
function dayDlg(d, sel, name) {
  const past = d < iso(), today = d === iso(), worn = D.wears[d], plan = D.plans[d], logging = past || (today && worn?.items?.length && !sel), cur = sel || (logging ? worn?.items : plan?.items) || [];
  picker({ title: `${logging ? 'Worn' : 'Plan for'} ${nice(d, { weekday: 'long', month: 'long', day: 'numeric' }).replace('Today', 'today').replace('Tomorrow', 'tomorrow').replace('Yesterday', 'yesterday')}`, sel: cur, sets: true, save: logging ? 'Save what I wore' : 'Save plan',
    head: logging ? '' : `<label for="d-note">What’s on<input id="d-note" value="${esc(name || plan?.name)}" placeholder="Client meeting, gym after"></label>`,
    async done() { if (!need()) return; if (logging) await put('wears', d, { items: P.sel }); else await put('plans', d, { items: P.sel, name: $('#d-note').value.trim() }); closeDlg(pick); toast(logging ? 'Logged' : 'Planned'); },
    removeLabel: 'Clear this day', remove: (logging ? worn : plan) && (async () => { const c = logging ? 'wears' : 'plans', old = D[c][d]; await drop(c, d); closeDlg(pick); toast('Cleared', () => put(c, d, old)); }) });
}
function tripDlg(id) {
  const t = id ? D.trips[id] : { start: iso(), end: shift(iso(), 3) };
  picker({ title: id ? 'Packing list' : 'Plan a trip', sel: t.items, packed: t.packed, pack: true, sets: true, save: 'Save trip', head: `<div class="fields"><label class="wide" for="t-name">Where to<input id="t-name" required value="${esc(t.name)}" placeholder="Long weekend in Denver"></label><label for="t-start">Leaving<input id="t-start" type="date" required value="${esc(t.start)}"></label><label for="t-end">Back<input id="t-end" type="date" required value="${esc(t.end)}"></label></div>`,
    async done() { const a = $('#t-start').value, b = $('#t-end').value; if (b < a) return toast('The return date is before you leave.'); const k = id || newId(); await put('trips', k, { id: k, name: $('#t-name').value.trim(), start: a, end: b, items: P.sel, packed: P.packed.filter(x => P.sel.includes(x)) }); closeDlg(pick); toast('Trip saved'); },
    remove: id && (async () => { await drop('trips', id); closeDlg(pick); toast('Trip deleted', () => put('trips', id, t)); }) });
}

// ---------- your style ----------
function openStyle() {
  form = { kind: 'style' }; const p = D.profile.me || {};
  show(dlg, `<div class="dh"><h2 id="dlg-title">Your style</h2><button type="button" data-act="close">Close</button></div><form id="style-form" class="db"><p class="quiet">Claude reads this each time it suggests an outfit or a gap to fill. Write it how you’d tell a friend, and leave out anything you don’t want to share.</p>${STYLE.map(([k, t, eg]) => `<label for="st-${k}">${t}<textarea id="st-${k}" name="${k}" rows="2" maxlength="600" placeholder="${esc(eg)}">${esc(p[k])}</textarea></label>`).join('')}</form><div class="df"><span class="gap"></span><button class="ink" form="style-form">Save</button></div>`);
}
const readStyle = () => Object.fromEntries([...new FormData($('#style-form'))].map(([k, v]) => [k, v.trim()]));

// ---------- wearing ----------
async function setWorn(d, ids) { D.wears[d] = { items: ids }; countWears(); return ids.length ? put('wears', d, { items: ids }) : drop('wears', d); }
async function wore(ids, d = iso()) {
  const before = D.wears[d]?.items || []; await setWorn(d, uniq([...before, ...ids])); render();
  toast(`Logged for ${nice(d).replace(/^[TY]/, c => c.toLowerCase())}`, () => setWorn(d, before).then(render));
}

// ---------- Claude ----------
const brief = l => l.map((i, n) => `${n + 1}. ${[i.name, i.category, i.color, i.pattern, i.material, i.dress, i.seasons?.join('/'), `worn ${wears(i)}x`, W[i.id]?.last && `last worn ${idle(i)} days ago`].filter(Boolean).join(' | ')}`).join('\n');
const styleText = () => { const p = D.profile.me || {}; return STYLE.filter(([k]) => p[k]).map(([k, t]) => `${t}: ${p[k]}`).join('\n'); };
const about = () => styleText() ? `\n\nAbout me and my style. Follow this closely:\n${styleText()}` : '';
async function restyle(forWhat) {
  const own = byStatus('owned').slice(0, 400), num = id => own.findIndex(i => i.id === id) + 1, same = ui.look?.for === forWhat, cur = ui.look;
  const held = Object.fromEntries((cur?.held || []).filter(k => num(cur.slots[k])).map(k => [k, cur.slots[k]])), tried = same ? ui.looks.slice(-8).map(l => lookIds(l).map(num).filter(Boolean).join(', ')) : [];
  ui.thinking = true; ui.ideaFor = forWhat; render();
  try {
    const r = await sample.json(`You are my stylist. Put together one complete outfit from my wardrobe${forWhat ? ` for: ${forWhat}` : ' for today'}. Today is ${iso()}.
Use only the numbered items. Fit the occasion and any weather I mention. When two pieces suit equally, pick the one I've worn less or longer ago.
Each slot takes one item number, or null if nothing suits or it isn't needed. Allowed categories: ${Object.entries(SLOTS).map(([k, [, c]]) => `${k}: ${c.join('/')}`).join('; ')}. A dress goes in top, with bottom null. Never use an item twice. "mid" is an extra layer between top and layer. Use mid, bag and extra only when they add something.${Object.keys(held).length ? `\nI'm keeping these pieces, so build around them: ${Object.entries(held).map(([k, id]) => `${k} = ${num(id)}`).join(', ')}.` : ''}${tried.length ? `\nAlready shown, so make this one clearly different: ${tried.map(t => `[${t}]`).join(' ')}.` : ''}
Reply with only a JSON object: {"name": short look name, "why": one or two plain sentences on why it works, "tip": one concrete tip on how to wear it, "slots": {${Object.keys(SLOTS).map(k => `"${k}": number or null`).join(', ')}}}${about()}\n\nMy wardrobe:\n${brief(own)}`, { cache: false });
    const slots = { ...held };
    for (const k of Object.keys(SLOTS)) { const i = own[Number(r?.slots?.[k]) - 1]; if (!slots[k] && i && SLOTS[k][1].includes(i.category) && !Object.values(slots).includes(i.id)) slots[k] = i.id; }
    if (Object.values(slots).length < 2) toast('Claude couldn’t make a full outfit from what’s here. Add more clothes or change the plan.');
    else {
      const t = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
      ui.look = { for: forWhat, name: t(r.name, 60) || 'Outfit', why: t(r.why, 400), tip: t(r.tip, 300), slots, held: Object.keys(held), changed: false, saved: false };
      ui.looks = [...(same ? ui.looks : []), ui.look].slice(-12);
    }
  } catch (e) { askFail(e); }
  ui.thinking = false; render();
}
async function gaps() {
  ui.gaps = 'busy'; render();
  try {
    const { text } = await sample(`Here is my wardrobe, with how often I wear each piece, then my wishlist. In under 130 words of plain text with no markdown: name up to 3 gaps that would unlock the most outfits with what I own, say which pieces duplicate each other, and say whether each wishlist item earns its place. Be specific and direct.${about()}\n\nOwned:\n${brief(byStatus('owned').slice(0, 400))}\n\nWishlist:\n${brief(byStatus('wishlist')) || 'none'}`);
    ui.gaps = text;
  } catch (e) { ui.gaps = ''; askFail(e); }
  render();
}
function askFail(e) {
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled'].includes(e?.code)) { sample = null; canSee = false; toast('Claude isn’t available on this page right now.'); }
  else toast(e?.code === 'rate_limited' ? 'You’ve hit a usage limit. Try again later.' : 'Claude couldn’t answer that. Try again.');
}

// ---------- events ----------
const acts = {
  add() { replaceId = null; $('#files').multiple = true; $('#files').click(); },
  replace() { replaceId = form.id; $('#files').multiple = false; $('#files').click(); },
  blank: b => openItem(null, { status: b.dataset.v || 'owned' }),
  open(b) { const i = item(b.dataset.id); openItem(i.id); if (i.studio === 'ready') patch('items', i.id, { studio: 'done' }).catch(() => {}); }, touch: () => touchUp(form.id),
  close: b => closeDlg(b.closest('dialog')),
  cat(b) { ui.cat = b.dataset.v; render(); }, show(b) { ui.show = b.dataset.v; ui.cat = ''; render(); },
  async togglewear(b) { const d = ui.wearDay || iso(), l = D.wears[d]?.items || [], id = b.dataset.id; await setWorn(d, l.includes(id) ? l.filter(x => x !== id) : [...l, id], render()); },
  wday(b) { const d = shift(ui.wearDay || iso(), +b.dataset.v); ui.wearDay = d >= iso() ? null : d; render(); },
  wore: b => wore(b.dataset.ids.split(',').filter(Boolean), b.dataset.today ? iso() : ui.wearDay || iso()),
  async woreone(b) { const l = D.wears[iso()]?.items || []; if (l.includes(form.id)) { await setWorn(iso(), l.filter(x => x !== form.id)); b.textContent = 'Wore today'; } else { await setWorn(iso(), [...l, form.id]); b.textContent = 'Worn today'; } render(); },
  async status(b) { const i = item(b.dataset.id), was = i.status, v = b.dataset.v; await patch('items', i.id, { status: v, ...(was === 'wishlist' && v === 'owned' ? { added: iso(), bought: i.bought || iso() } : {}) }); toast(`${i.name}: ${STATUS[v].toLowerCase()}`, () => patch('items', i.id, { status: was, added: i.added || iso(), bought: i.bought || '' })); },
  async delete(b) {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete for good?'; return; }
    const { id } = form, i = item(id); await drop('items', id); tidy(i.photo); closeDlg(dlg); toast(`Deleted ${i.name || 'item'}`);
  },
  async retag(b) { b.disabled = true; b.textContent = 'Looking…'; const id = form.id; try { const i = item(id), blob = await fetchPhoto(i.photo.orig || photoId(i)); await tag(id, blob); toast('Blank details filled in. Check them, then save.'); } catch (e) { tagFail(e); } b.disabled = false; b.textContent = 'Fill in with Claude'; },
  async studio() { const id = form.id; await patch('items', id, { studio: 'requested' }); item(id).studio = 'requested'; reopen(); toast('Queued for a studio photo'); },
  compare() {
    const i = item(form.id), side = (k, t) => `<div class="card">${pic({ ...i, photo: { ...i.photo, use: k } })}<button type="button" data-act="usephoto" data-v="${k}"${i.photo.use === k ? ' class="ink"' : ''}>${t}</button></div>`;
    show(pick, `<div class="dh"><h2 id="pick-title">Which photo?</h2><button type="button" data-act="close">Close</button></div><div class="db"><p class="quiet">The studio photo is redrawn by an image model, which can change small details. Check logos, patterns and buttons against your own photo.</p><div class="pair">${side(i.photo.cut ? 'cut' : 'orig', 'Use my own photo')}${side('studio', 'Use studio photo')}</div><div class="row"><button type="button" data-act="studioagain">Make another studio photo</button></div></div>`);
  },
  async usephoto(b) { const id = form.id, photo = { ...item(id).photo, use: b.dataset.v }; await patch('items', id, { photo, studio: 'done' }); item(id).photo = photo; closeDlg(pick); reopen(); toast('Photo changed'); },
  async studioagain() { const id = form.id; await patch('items', id, { studio: 'requested' }); item(id).studio = 'requested'; closeDlg(pick); reopen(); toast('Queued again'); },
  async copyask() { try { await navigator.clipboard.writeText('Run the studio queue for my wardrobe app'); toast('Copied. Paste it into Claude Code.'); } catch { toast('Copying is blocked here. Type: Run the studio queue for my wardrobe app'); } },
  newoutfit: () => outfitDlg(), editoutfit: b => outfitDlg(b.dataset.id),
  planoutfit(b) { const o = D.outfits[b.dataset.id]; let d = iso(); while (D.plans[d]) d = shift(d, 1); show(pick, `<div class="dh"><h2 id="pick-title">Plan ${esc(o.name)}</h2><button type="button" data-act="close">Close</button></div><form class="db" id="when-form" data-id="${esc(o.id)}"><label for="when">Which day<input id="when" type="date" required min="${iso()}" value="${d}"></label></form><div class="df"><span class="gap"></span><button class="ink" form="when-form">Plan it</button></div>`); },
  style: openStyle,
  hold(b) { const l = ui.look, k = b.dataset.v; l.held = l.held.includes(k) ? l.held.filter(x => x !== k) : [...l.held, k]; render(); $(`.hold[data-v=${k}]`)?.focus({ preventScroll: true }); },
  turn(b) { ui.look = ui.looks[ui.looks.indexOf(ui.look) + +b.dataset.v] || ui.look; render(); },
  addslot(b) { ui.look.slots[b.dataset.v] = ''; render(); $(`#slot-${b.dataset.v}`)?.focus(); },
  async savelook() { const l = ui.look, k = newId(); await put('outfits', k, { id: k, created: Date.now(), name: l.name, occasion: l.for, tip: l.changed ? '' : l.tip, items: lookIds(l) }); l.saved = true; render(); toast('Outfit saved'); },
  day: b => dayDlg(b.dataset.v), trip: b => tripDlg(b.dataset.id),
  month(b) { const n = +b.dataset.v, [y, m] = ui.month.split('-').map(Number); ui.month = n ? iso(new Date(y, m - 1 + n, 1)).slice(0, 7) : iso().slice(0, 7); render(); },
  picktoggle(b) { const id = b.dataset.id; P.sel = P.sel.includes(id) ? P.sel.filter(x => x !== id) : [...P.sel, id]; drawPick(); },
  pickcat(b) { P.cat = b.dataset.v; drawPick(); },
  useset(b) { P.sel = uniq([...P.sel, ...live(D.outfits[b.dataset.id].items)]); drawPick(); },
  pickremove: () => P.remove(), gaps,
  async export() { try { await downloads.save({ filename: `wardrobe-${iso()}.json`, data: JSON.stringify(D, null, 2) }); } catch {} },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { if (!db) return toast('Still opening your wardrobe. Try again in a moment.'); Promise.resolve(acts[b.dataset.act]?.(b)).catch(console.warn); } });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  const go = { 'item-form': saveItem, 'pick-form': () => P.done(), 'style-form': async () => { await put('profile', 'me', readStyle()); closeDlg(dlg); toast('Style saved'); }, 'idea-form': () => restyle($('#idea-for').value.trim()), 'when-form': async () => { const o = D.outfits[f.dataset.id], d = $('#when').value; await put('plans', d, { items: live(o.items), name: o.name }); closeDlg(pick); toast(`Planned for ${nice(d)}`); } }[f.id];
  if (go && !f.dataset.busy) { f.dataset.busy = 1; Promise.resolve(go()).catch(console.warn).finally(() => delete f.dataset.busy); }
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; $('#grid').innerHTML = gridHtml(); } if (e.target.id === 'idea-for') ui.ideaFor = e.target.value; });
document.addEventListener('change', e => {
  const t = e.target, set = { 'f-color': 'color', 'f-season': 'season', 'f-sort': 'sort' }[t.id];
  if (set) { ui[set] = t.value; $('#grid').innerHTML = gridHtml(); }
  if (t.dataset.slot && ui.look) { const l = ui.look, k = t.dataset.slot; if (t.value && Object.entries(l.slots).some(([o, id]) => o !== k && id === t.value)) { toast('That piece is already in this outfit.'); return render(); } l.slots[k] = t.value; l.held = t.value ? uniq([...l.held, k]) : l.held.filter(x => x !== k); l.changed = true; l.saved = false; render(); }
  if (t.id === 'stale') { ui.stale = +t.value; render(); }
  if (t.id === 'wear-day' && t.value) { ui.wearDay = t.value >= iso() ? null : t.value; render(); }
  if (t.dataset.pack) { P.packed = t.checked ? [...P.packed, t.dataset.pack] : P.packed.filter(x => x !== t.dataset.pack); drawPick(); document.getElementById(t.id)?.focus(); }
  if (t.id === 'files' && t.files.length) { const l = [...t.files]; t.value = ''; addFiles(l); }
});
for (const d of [dlg, pick]) d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); closeDlg(d); } });
addEventListener('hashchange', route);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const l = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')); if (l.length && db) addFiles(l); });

// ---------- start ----------
const hot = window.claude?.hot;   // keep a half-filled item form across a page update
hot?.snapshot?.(() => ({ form: form && { kind: form.kind, id: form.id, base: form.base }, values: !form ? null : form.kind === 'style' ? readStyle() : readForm(), looks: ui.looks, at: ui.looks.indexOf(ui.look), ideaFor: ui.ideaFor }));
let restore = null; if (hot?.ready) hot.ready(d => { if (d?.looks?.length) { ui.looks = d.looks; ui.look = d.looks[d.at] || null; } ui.ideaFor ||= d?.ideaFor || ''; restore = d?.form ? d : null; render(); revive(); });
function revive() { if (restore && loaded.size === KINDS) { const r = restore; restore = null; if (r.form.kind === 'style') { openStyle(); for (const [k, v] of Object.entries(r.values || {})) if ($(`#st-${k}`)) $(`#st-${k}`).value = v; } else if (!r.form.id || item(r.form.id)) { openItem(r.form.id, r.form.base); fillForm(r.values || {}); } } }
route();
(async () => {
  if (!window.claude?.use) { main.innerHTML = '<p class="quiet">Open this page on claude.ai while signed in to see your wardrobe.</p>'; return; }
  const use = n => window.claude.use(n).catch(() => null);
  use('assets').then(a => assets = a); use('downloads').then(d => { downloads = d; if (ui.view === 'decide') render(); });
  use('sample').then(async s => { sample = s; canSee = !!(await s?.limits().catch(() => null))?.images; render(); });
  db = await use('db');
  if (!db) { main.innerHTML = '<p class="quiet">Your wardrobe can’t be opened in this view. Sign in on claude.ai and open the page again.</p>'; return; }
  const slow = setTimeout(() => { if (loaded.size < KINDS) main.innerHTML = '<p class="quiet">Your wardrobe can’t be reached yet. It will appear here as soon as the connection is back.</p>'; else toast('This may be out of date. Still trying to reach your saved wardrobe.'); }, 10000), sure = new Set();
  for (const c of Object.keys(D)) db.collection(c).onSnapshot(s => {
    D[c] = Object.fromEntries(s.docs.map(x => [x.id, { ...x.data(), ...(c === 'items' ? { id: x.id } : {}) }]));
    if (!s.metadata.fromCache) { sure.add(c); if (sure.size === KINDS) clearTimeout(slow); }
    if (s.metadata.fromCache && s.empty && !loaded.has(c)) return;     // an empty copy isn't proof of an empty closet
    loaded.add(c); if (c === 'wears') countWears(); render(); revive();
  }, () => { clearTimeout(slow); toast('Lost the connection to your wardrobe. Reload the page to carry on.'); });
})();
