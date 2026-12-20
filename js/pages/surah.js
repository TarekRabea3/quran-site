// ===================================================
// صفحة السورة: وضع القراءة (زي المصحف) ووضع التدبّر (آية آية)
// بتفتح بأي واحد من دول:
//   surah.html?s=2      ← سورة
//   surah.html?juz=12   ← جزء
//   surah.html?page=50  ← صفحة من مصحف المدينة
//   surah.html?juz=1-2 أو ?page=1-10 ← مدى (بتستخدمه خطة الختمة، ومعاه &khatma=رقم اليوم)
//   ونقدر نزود #a2-255 (أو #a255 مع ?s) عشان تنزل على آية معينة
// ===================================================

import '../layout.js';
import { SITE_NAME } from '../config.js';
import { loadMeta, loadSurah, loadTafsir, isNetworkError, logLoadError } from '../data.js';
import { getViewMode, setViewMode, setLastRead, isBookmarked, toggleBookmark, getKhatma, setKhatma } from '../storage.js';
import { shareAyah } from '../share.js';
import { showToast } from '../toast.js';
import { createPlayer } from '../audio.js';
import { toArabicDigits, ayahCountLabel, juzName, escapeHtml } from '../utils.js';

const reader = document.getElementById('reader');
const sheet = document.getElementById('ayah-sheet');
const sheetLabel = document.getElementById('sheet-label');
const modeTabs = [...document.querySelectorAll('[data-mode]')];

const ORNAMENT = `<svg width="120" height="14" viewBox="0 0 160 18" aria-hidden="true">
  <path d="M0 9h62M98 9h62" stroke="var(--gold)" stroke-width="1.4"/>
  <rect x="72" y="2" width="14" height="14" transform="rotate(45 79 9)" fill="none" stroke="var(--gold)" stroke-width="1.6"/></svg>`;

const ICONS = {
  play: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6v12l10-6z" fill="currentColor" transform="rotate(180 12 12)"/></svg>',
  tafsir: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6C9.5 4.5 6.5 4 3 4v15c3.5 0 6.5.5 9 2 2.5-1.5 5.5-2 9-2V4c-3.5 0-6.5.5-9 2zM12 6v15"/></svg>',
  bookmark: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  share: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
};

// ---------- 1. قراءة الرابط ----------
// بيرجع { kind: 'surah' | 'juz' | 'page', n, end, khatma } أو null لو الرقم غلط
// end = آخر جزء/صفحة في المدى (نفس n لو مش مدى)
function parseRoute() {
  const q = new URLSearchParams(location.search);
  const limits = { s: ['surah', 114], juz: ['juz', 30], page: ['page', 604] };
  const khatma = Number(q.get('khatma')) || null; // جاي من خطة الختمة (رقم اليوم)
  for (const [param, [kind, max]] of Object.entries(limits)) {
    if (!q.has(param)) continue;
    const m = q.get(param).match(/^(\d+)(?:-(\d+))?$/);
    if (!m || (m[2] && kind === 'surah')) return null;
    const n = Number(m[1]);
    const end = m[2] ? Number(m[2]) : n;
    return n >= 1 && end >= n && end <= max ? { kind, n, end, khatma } : null;
  }
  return { kind: 'surah', n: 1, end: 1, khatma }; // من غير أي رقم: الفاتحة
}

// ---------- 2. حدود اللي هيتعرض (من آية لآية) ----------
function computeRange(meta, { kind, n, end }) {
  const ayasOf = (s) => meta.surahs[s - 1].ayas;
  const before = ({ s, a }) => (a > 1 ? { s, a: a - 1 } : { s: s - 1, a: ayasOf(s - 1) });
  const END = { s: 114, a: ayasOf(114) };

  if (kind === 'surah') return { from: { s: n, a: 1 }, to: { s: n, a: ayasOf(n) } };
  const list = kind === 'juz' ? meta.juzs : meta.pages;
  const start = list[n - 1];
  const next = list[end];
  return { from: { s: start.s, a: start.a }, to: next ? before(next) : END };
}

// العنوان، والسابق والتالي، ولينك الرجوع لنفس التاب في الفهرس
function describeRoute(meta, { kind, n, end, khatma }) {
  // مدى من خطة الختمة: الرجوع للختمة، ومن غير سابق وتالي
  if (end !== n || khatma) {
    const title = end === n
      ? (kind === 'juz' ? juzName(n) : `صفحة ${toArabicDigits(n)}`)
      : kind === 'juz'
        ? `من ${juzName(n)} إلى ${juzName(end)}`
        : `صفحة ${toArabicDigits(n)} – ${toArabicDigits(end)}`;
    return { title, back: khatma ? 'khatma.html' : 'index.html', backLabel: khatma ? 'الختمة' : null };
  }
  if (kind === 'surah') {
    const name = (i) => meta.surahs[i - 1].name;
    return {
      title: `سورة ${name(n)}`,
      back: 'index.html',
      prev: n > 1 && { href: `surah.html?s=${n - 1}`, label: `السورة السابقة: ${name(n - 1)}` },
      next: n < 114 && { href: `surah.html?s=${n + 1}`, label: `السورة التالية: ${name(n + 1)}` },
    };
  }
  if (kind === 'juz') {
    return {
      title: juzName(n),
      back: 'index.html#juz',
      prev: n > 1 && { href: `surah.html?juz=${n - 1}`, label: `الجزء السابق` },
      next: n < 30 && { href: `surah.html?juz=${n + 1}`, label: `الجزء التالي` },
    };
  }
  return {
    title: `صفحة ${toArabicDigits(n)}`,
    back: 'index.html#pages',
    prev: n > 1 && { href: `surah.html?page=${n - 1}`, label: `الصفحة السابقة` },
    next: n < 604 && { href: `surah.html?page=${n + 1}`, label: `الصفحة التالية` },
  };
}

// ---------- 3. تحميل السور المطلوبة وتقسيمها ----------
// الجزء أو الصفحة ممكن يبقوا فيهم أكتر من سورة، فبنقسّم لمجموعات: مجموعة لكل سورة
async function loadGroups(meta, { from, to }) {
  const numbers = [];
  for (let s = from.s; s <= to.s; s++) numbers.push(s);
  const surahs = await Promise.all(numbers.map(loadSurah));

  return surahs.map((data, i) => {
    const s = numbers[i];
    const first = s === from.s ? from.a : 1;
    const last = s === to.s ? to.a : data.ayat.length;
    return {
      s,
      info: meta.surahs[s - 1],            // الاسم (من meta.json)، مكية/مدنية، عدد الآيات
      bismillah: first === 1 ? data.bismillah : null, // النص كما هو من Tanzil
      ayat: data.ayat.slice(first - 1, last),
    };
  });
}

// قايمة التشغيل للي معروض كله: البسملة (a = 0) قبل أول آية في كل سورة
// ما عدا الفاتحة (البسملة آيتها الأولى) والتوبة (من غير بسملة) — ودول bismillah بتاعهم null أصلاً
function buildQueue(groups) {
  const queue = [];
  for (const g of groups) {
    if (g.bismillah) queue.push({ s: g.s, a: 0 });
    for (const a of g.ayat) queue.push({ s: g.s, a: a.n });
  }
  return queue;
}

// ---------- 4. الرسم ----------
// نص الآية بيتحط زي ما هو بالظبط (escapeHtml بيحمي من رموز HTML بس، والنص العربي ما بيتغيرش)
const ayahNum = (s, a) => `<span class="ayah-num" data-s="${s}" data-a="${a}">${toArabicDigits(a)}</span>`;

function renderReading(groups) {
  const sections = groups.map((g) => {
    const ayat = g.ayat.map((a) =>
      `<span class="ayah" id="a${g.s}-${a.n}" data-s="${g.s}" data-a="${a.n}" role="button" tabindex="0" aria-pressed="false">${escapeHtml(a.text)}</span>\u00A0${ayahNum(g.s, a.n)} `
    ).join('');
    return `<section class="mushaf-group" aria-label="سورة ${escapeHtml(g.info.name)}">
      <h2 class="surah-title">سورة ${escapeHtml(g.info.name)}</h2>
      ${g.bismillah ? `<p class="bismillah" data-bism="${g.s}">${escapeHtml(g.bismillah)}</p>` : ''}
      <p class="ayat">${ayat}</p>
    </section>`;
  }).join('');
  return `<div class="mushaf"><div class="mushaf__inner">${sections}</div></div>
    <p class="reader__hint">اضغط على أي آية تظهر لك الأدوات</p>`;
}

function renderTadabbur(groups) {
  return groups.map((g) => {
    const items = g.ayat.map((a) => {
      const label = `الآية ${toArabicDigits(a.n)}`;
      const data = `data-s="${g.s}" data-a="${a.n}"`;
      return `<article class="tadabbur-item" id="a${g.s}-${a.n}" ${data}>
        <p class="ayat"><span class="ayah" ${data}>${escapeHtml(a.text)}</span>\u00A0${ayahNum(g.s, a.n)}</p>
        <div class="tadabbur-actions">
          <button class="icon-btn" type="button" data-action="play" ${data} aria-label="استماع ${label}">${ICONS.play}</button>
          <button class="btn btn--ghost" type="button" data-action="tafsir" ${data} aria-expanded="false" aria-label="تفسير ${label}">${ICONS.tafsir}تفسير</button>
          <button class="icon-btn" type="button" data-action="bookmark" ${data} aria-pressed="${isBookmarked(g.s, a.n)}" aria-label="حفظ ${label}">${ICONS.bookmark}</button>
          <button class="icon-btn" type="button" data-action="share" ${data} aria-label="مشاركة ${label}">${ICONS.share}</button>
        </div>
      </article>`;
    }).join('');
    const juz = g.ayat[0].juz;
    return `<section class="tadabbur-group" aria-label="سورة ${escapeHtml(g.info.name)}">
      <div class="surah-intro">
        ${ORNAMENT}
        <h2>سورة ${escapeHtml(g.info.name)}</h2>
        <span class="surah-intro__meta">${g.info.type} · ${ayahCountLabel(g.info.ayas)} · ${juzName(juz)}</span>
        <button class="btn btn--primary surah-intro__play" type="button" data-play-from="${g.s}">${ICONS.play}${g.ayat[0].n === 1 ? 'تشغيل السورة كاملة' : 'تشغيل من هنا'}</button>
        ${g.bismillah ? `<p class="bismillah surah-intro__bismillah" data-bism="${g.s}">${escapeHtml(g.bismillah)}</p>` : ''}
      </div>
      <div class="tadabbur-list">${items}</div>
    </section>`;
  }).join('');
}

function renderNav({ prev, next }) {
  const k = khatmaDay();
  if (!prev && !next && !k) return '';
  return `<nav class="reader-nav" aria-label="التنقل">
    ${prev ? `<a class="btn btn--secondary" href="${prev.href}">${prev.label}</a>` : ''}
    ${next ? `<a class="btn btn--secondary reader-nav__next" href="${next.href}">${next.label}</a>` : ''}
    ${k ? `<button class="btn btn--primary reader-nav__khatma" type="button" id="khatma-done">خلّصت ورد اليوم ${toArabicDigits(k)}</button>` : ''}
  </nav>`;
}

// رقم يوم الختمة لو الصفحة دي ورد النهارده (ولسه ما خلصش)
function khatmaDay() {
  const day = state?.route.khatma;
  const k = getKhatma();
  return day && k && k.done === day - 1 ? day : null;
}

// ---------- 5. الوضعين ----------
let state = null; // { groups, route, info, mode }

function render() {
  closeSheet();
  const { groups, info, mode } = state;
  reader.innerHTML = (mode === 'tadabbur' ? renderTadabbur(groups) : renderReading(groups)) + renderNav(info);
  reader.classList.toggle('container--mushaf', mode === 'reading');
  reader.classList.toggle('container--surah', mode === 'tadabbur');
  modeTabs.forEach((tab) => {
    const selected = tab.dataset.mode === mode;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected) reader.setAttribute('aria-labelledby', tab.id);
  });
  player.refreshHighlight();
}

// أول آية ظاهرة على الشاشة، عشان لما نقلب الوضع نفضل عند نفس المكان
function firstVisibleAyah() {
  if (window.scrollY < 40) return null; // لسه في أول الصفحة: نفضل فوق
  const top = document.querySelector('.site-header').getBoundingClientRect().bottom;
  for (const el of reader.querySelectorAll('[id^="a"]')) {
    if (el.getBoundingClientRect().bottom > top + 8) return el.id;
  }
  return null;
}

function scrollToAyah(id, { center = false } = {}) {
  const el = id && document.getElementById(id);
  if (!el) return null;
  try {
    el.scrollIntoView({ block: center ? 'center' : 'start', behavior: 'instant' });
  } catch {
    el.scrollIntoView(!center); // متصفحات قديمة
  }
  return el;
}

function setMode(mode) {
  if (!state || mode === state.mode) return;
  const anchor = firstVisibleAyah();
  state.mode = mode;
  setViewMode(mode);
  render();
  scrollToAyah(anchor);
}

modeTabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
document.querySelector('.reader-header__tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const other = modeTabs.find((t) => t.getAttribute('aria-selected') !== 'true');
  other.click();
  other.focus();
});

// ---------- 6. اختيار آية في وضع القراءة ----------
let selected = null; // { s, a }

function selectAyah(s, a) {
  if (selected && selected.s === s && selected.a === a) return closeSheet(); // دوسة تانية = إلغاء
  clearSelection();
  const el = document.getElementById(`a${s}-${a}`);
  if (!el) return;
  el.classList.add('is-selected');
  el.setAttribute('aria-pressed', 'true');
  selected = { s, a };
  const name = state.groups.find((g) => g.s === s).info.name;
  sheetLabel.textContent = `${name} · الآية ${toArabicDigits(a)}`;
  updateSheetBookmark();
  sheet.hidden = false;
  saveLastRead(s, a);
  reader.classList.add('reader--sheet-open');
}

function clearSelection() {
  reader.querySelectorAll('.ayah.is-selected').forEach((el) => {
    el.classList.remove('is-selected');
    el.setAttribute('aria-pressed', 'false');
  });
  selected = null;
}

function closeSheet() {
  clearSelection();
  sheet.hidden = true;
  tafsirSheet.hidden = true;
  reader.classList.remove('reader--sheet-open');
}

const sheetBookmark = sheet.querySelector('[data-action="bookmark"]');
function updateSheetBookmark() {
  const saved = selected && isBookmarked(selected.s, selected.a);
  sheetBookmark.setAttribute('aria-pressed', String(Boolean(saved)));
  sheetBookmark.lastChild.textContent = saved ? 'محفوظة' : 'حفظ';
}

reader.addEventListener('click', (e) => {
  if (state?.mode !== 'reading') return;
  const target = e.target.closest('.ayah, .ayah-num');
  if (target) selectAyah(Number(target.dataset.s), Number(target.dataset.a));
});
reader.addEventListener('keydown', (e) => {
  const target = e.target.closest?.('.ayah[role="button"]');
  if (!target || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault();
  selectAyah(Number(target.dataset.s), Number(target.dataset.a));
});
document.getElementById('sheet-close').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (!sheet.hidden || !tafsirSheet.hidden)) closeSheet();
});

// ---------- 7. أدوات الآية: استماع، تفسير، حفظ، مشاركة ----------
const ayahText = (s, a) => state.groups.find((g) => g.s === s).ayat.find((x) => x.n === a).text;
const surahName = (s) => state.meta.surahs[s - 1].name;

function runAction(action, s, a, btn) {
  if (action === 'play') return playAyah(s, a);
  if (action === 'tafsir') return state.mode === 'tadabbur' ? toggleInlineTafsir(s, a, btn) : openTafsirSheet(s, a);
  if (action === 'bookmark') return bookmark(s, a);
  if (action === 'share') return share(s, a);
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || !state) return;
  const s = Number(btn.dataset.s ?? selected?.s);
  const a = Number(btn.dataset.a ?? selected?.a);
  if (s && a) runAction(btn.dataset.action, s, a, btn);
});

// ---- التفسير الميسر ----
// النص بيتعرض كما هو من ملف Tanzil، ومعاه اسم المصدر
const tafsirSheet = document.getElementById('tafsir-sheet');
const tafsirLabel = document.getElementById('tafsir-label');
const tafsirBody = document.getElementById('tafsir-body');

async function getTafsirText(s, a) {
  const data = await loadTafsir(s);
  return data.ayat.find((x) => x.n === a)?.text ?? '';
}
const tafsirError = (err) => (isNetworkError(err)
  ? 'مفيش اتصال بالنت. التفسير محتاج نت أول مرة، أو نزّل المصحف والتفسير من الإعدادات.'
  : 'تعذّر تحميل التفسير. جرّب تاني.');

// وضع القراءة: لوحة لوحدها (على الموبايل من تحت)
async function openTafsirSheet(s, a) {
  sheet.hidden = true;               // الآية تفضل متلونة وإحنا بنقرا تفسيرها
  tafsirLabel.textContent = `${surahName(s)} · الآية ${toArabicDigits(a)}`;
  tafsirBody.textContent = 'جاري التحميل…';
  tafsirSheet.hidden = false;
  document.getElementById('tafsir-close').focus();
  try {
    const text = await getTafsirText(s, a);
    if (!tafsirSheet.hidden) tafsirBody.textContent = text;
  } catch (err) {
    logLoadError(err);
    tafsirBody.textContent = tafsirError(err);
  }
}
document.getElementById('tafsir-close').addEventListener('click', closeSheet);

// وضع التدبّر: صندوق تحت الآية نفسها (دوسة تانية تقفله)
async function toggleInlineTafsir(s, a, btn) {
  const item = document.getElementById(`a${s}-${a}`);
  const open = item.querySelector('.tafsir-box');
  if (open) {
    open.remove();
    btn.setAttribute('aria-expanded', 'false');
    return;
  }
  const box = document.createElement('div');
  box.className = 'tafsir-box';
  box.innerHTML = `<span class="tafsir-box__title">التفسير الميسر</span>
    <p class="tafsir-box__text">جاري التحميل…</p>
    <span class="tafsir-box__source">مجمع الملك فهد لطباعة المصحف الشريف، عن طريق <a href="http://tanzil.net/trans/" target="_blank" rel="noopener">Tanzil.net</a></span>`;
  item.append(box);
  btn.setAttribute('aria-expanded', 'true');
  const textEl = box.querySelector('.tafsir-box__text');
  try {
    textEl.textContent = await getTafsirText(s, a);
  } catch (err) {
    logLoadError(err);
    textEl.textContent = tafsirError(err);
  }
}

// ---- الحفظ ----
function bookmark(s, a) {
  const saved = toggleBookmark(s, a);
  reader.querySelectorAll(`[data-action="bookmark"][data-s="${s}"][data-a="${a}"]`)
    .forEach((b) => b.setAttribute('aria-pressed', String(saved)));
  updateSheetBookmark();
  showToast(saved ? 'اتحفظت الآية في المحفوظات' : 'اتشالت الآية من المحفوظات');
}

// ---- المشاركة ----
async function share(s, a) {
  const result = await shareAyah({ text: ayahText(s, a), surahName: surahName(s), s, a });
  if (result === 'copied') showToast('اتنسخت الآية، الصقها في أي مكان');
  else if (result === 'failed') showToast('تعذّرت المشاركة');
}

// ---------- «كمّل من حيث وقفت» ----------
// بنحفظ آخر آية الزائر وصلها: أول آية ظاهرة بعد ما يقف عن الـscroll، أو آية داس عليها
function saveLastRead(s, a) {
  if (s && a) setLastRead(s, a);
}
function topVisibleAyah() {
  const top = document.querySelector('.site-header').getBoundingClientRect().bottom;
  for (const el of reader.querySelectorAll('[id^="a"][data-s]')) {
    if (el.getBoundingClientRect().bottom > top + 8) return el;
  }
  return null;
}
let scrollTimer;
window.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    const el = state && topVisibleAyah();
    if (el) saveLastRead(Number(el.dataset.s), Number(el.dataset.a));
  }, 600);
}, { passive: true });

// ---------- الختمة: «خلّصت الورد» من آخر الصفحة ----------
reader.addEventListener('click', (e) => {
  if (!e.target.closest('#khatma-done')) return;
  const k = getKhatma();
  const day = khatmaDay();
  if (!k || !day) return;
  setKhatma({ ...k, done: day });
  location.href = 'khatma.html';
});

// ---------- 8. التلاوة ----------
const player = createPlayer({
  root: document.getElementById('player'),
  getSurahName: (s) => state.meta.surahs[s - 1].name,
  onError: showToast,
});

// آية واحدة بس
function playAyah(s, a) {
  closeSheet();
  const i = state.queue.findIndex((it) => it.s === s && it.a === a);
  if (i >= 0) player.play(state.queue, i, { single: true });
}

// كل اللي معروض من الأول (أو من أول سورة معينة في الجزء/الصفحة)
function playFrom(s) {
  closeSheet();
  const i = s ? state.queue.findIndex((it) => it.s === s) : 0;
  player.play(state.queue, Math.max(0, i));
}

document.getElementById('play-all').addEventListener('click', () => {
  if (!state) return;
  // لو التلاوة المتواصلة شغالة: الزرار ده بيوقفها مؤقتاً أو يكملها
  if (player.isActive() && !player.single && player.queue === state.queue) player.toggle();
  else playFrom(null);
});
reader.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-play-from]');
  if (btn) playFrom(Number(btn.dataset.playFrom));
});

// ---------- 9. حجم الخط ----------
const fontBtn = document.getElementById('font-btn');
const fontPopover = document.getElementById('font-popover');
const fontLevel = document.getElementById('font-level');

function updateFontLevel() {
  const n = window.Theme.getFontSize();
  fontLevel.textContent = `${toArabicDigits(n)} / ${toArabicDigits(5)}`;
  fontPopover.querySelector('[data-font-step="-1"]').disabled = n <= 1;
  fontPopover.querySelector('[data-font-step="1"]').disabled = n >= 5;
}
function toggleFontPopover(open = fontPopover.hidden) {
  fontPopover.hidden = !open;
  fontBtn.setAttribute('aria-expanded', String(open));
  if (open) updateFontLevel();
}
fontBtn.addEventListener('click', () => toggleFontPopover());
fontPopover.addEventListener('click', (e) => {
  const step = e.target.closest('[data-font-step]');
  if (!step) return;
  const anchor = firstVisibleAyah();
  window.Theme.setFontSize(window.Theme.getFontSize() + Number(step.dataset.fontStep));
  updateFontLevel();
  scrollToAyah(anchor);
});
document.addEventListener('click', (e) => {
  if (!fontPopover.hidden && !e.target.closest('.reader-header__tools')) toggleFontPopover(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !fontPopover.hidden) { toggleFontPopover(false); fontBtn.focus(); }
});

// ---------- 10. البداية ----------
function showError(message) {
  reader.innerHTML = `<p class="reader-status">${message}<br><a href="index.html">ارجع للفهرس</a></p>`;
}

async function start() {
  const route = parseRoute();
  if (!route) return showError('الرابط ده مش صحيح.');

  try {
    const meta = await loadMeta();
    const info = describeRoute(meta, route);
    document.title = `${info.title} — ${SITE_NAME}`;
    const back = document.getElementById('back-link');
    back.href = info.back;
    if (info.backLabel) {
      back.setAttribute('aria-label', info.backLabel);
      back.querySelector('.reader-header__back-label').textContent = info.backLabel;
    }

    const groups = await loadGroups(meta, computeRange(meta, route));
    state = { meta, route, info, groups, queue: buildQueue(groups), mode: getViewMode() };
    render();

    // #a2-255 أو #a255 (مع ?s=)
    const m = location.hash.match(/^#a(?:(\d+)-)?(\d+)$/);
    if (m) {
      const s = m[1] ? Number(m[1]) : route.kind === 'surah' ? route.n : null;
      const target = s && scrollToAyah(`a${s}-${m[2]}`, { center: true });
      // نلوّن الآية ثانيتين عشان العين تلاقيها (جاي من البحث مثلاً)
      if (target) {
        target.classList.add('is-target');
        setTimeout(() => target.classList.remove('is-target'), 2500);
        saveLastRead(Number(target.dataset.s), Number(target.dataset.a));
      }
    } else {
      // فتح عادي: أول آية في الصفحة هي آخر مكان (لحد ما يعمل scroll)
      const first = state.groups[0];
      saveLastRead(first.s, first.ayat[0].n);
    }
  } catch (err) {
    logLoadError(err);
    showError(isNetworkError(err)
      ? 'مفيش اتصال بالنت، والسورة دي مش متنزلة على جهازك. افتحها وإنت متصل، أو نزّل المصحف كله من <a href="settings.html">الإعدادات</a>.'
      : 'تعذّر تحميل الآيات. جرّب تاني.');
  }
}

start();
