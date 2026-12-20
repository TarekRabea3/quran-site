// ===================================================
// الصفحة الرئيسية: البحث + «كمّل من حيث وقفت» + الختمة والأذكار + فهرس المصحف (سور / أجزاء / صفحات)
// ===================================================

import '../layout.js';
import { loadMeta, loadSurah, loadSearchIndex, isNetworkError, logLoadError } from '../data.js';
import { search, highlightUthmani } from '../search.js';
import { getLastRead, getKhatma } from '../storage.js';
import { toArabicDigits, ayahCountLabel, juzName, escapeHtml } from '../utils.js';

const list = document.getElementById('fihris-list');
const panel = document.getElementById('fihris-panel');
const countLabel = document.getElementById('fihris-count');
const tabs = [...document.querySelectorAll('[role="tab"]')];

const ARROW = '<svg class="icon index-row__arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';

// صف واحد في الفهرس: رقم في معيّن + اسم + سطر صغير تحته
function row({ href, num, name, meta, label }) {
  return `<li><a class="index-row" href="${href}" aria-label="${escapeHtml(label)}">
    <span class="diamond" aria-hidden="true"><span>${toArabicDigits(num)}</span></span>
    <span class="index-row__text">
      <span class="index-row__name">${escapeHtml(name)}</span>
      <span class="index-row__meta">${escapeHtml(meta)}</span>
    </span>${ARROW}</a></li>`;
}

// ---------- محتوى كل تاب ----------
const views = {
  surahs: (meta) => ({
    count: `${toArabicDigits(114)} سورة`,
    html: meta.surahs.map((s) => row({
      href: `surah.html?s=${s.n}`,
      num: s.n,
      name: s.name,
      meta: `${s.type} · ${ayahCountLabel(s.ayas)}`,
      label: `سورة ${s.name}، ${s.type}، ${ayahCountLabel(s.ayas)}`,
    })).join(''),
  }),

  juz: (meta) => ({
    count: `${toArabicDigits(30)} جزءاً`,
    html: meta.juzs.map((j) => {
      const start = `${meta.surahs[j.s - 1].name} ${toArabicDigits(j.a)}`;
      return row({
        href: `surah.html?juz=${j.n}`,
        num: j.n,
        name: juzName(j.n),
        meta: `يبدأ: ${start}`,
        label: `${juzName(j.n)}، يبدأ من ${start}`,
      });
    }).join(''),
  }),

  pages: (meta) => ({
    count: `${toArabicDigits(604)} صفحة`,
    html: meta.pages.map((p) => {
      const surah = meta.surahs[p.s - 1].name;
      return row({
        href: `surah.html?page=${p.n}`,
        num: p.n,
        name: `صفحة ${toArabicDigits(p.n)}`,
        meta: `${surah} ${toArabicDigits(p.a)}`,
        label: `صفحة ${p.n}، تبدأ من ${surah} آية ${p.a}`,
      });
    }).join(''),
  }),
};

// ---------- التابات ----------
// التاب المختار بيتحفظ في الرابط (#juz) عشان زرار الرجوع يرجّعك لنفس التاب
let meta = null;

function selectTab(name, { focus = false } = {}) {
  if (!views[name]) name = 'surahs';
  tabs.forEach((tab) => {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected) {
      panel.setAttribute('aria-labelledby', tab.id);
      if (focus) tab.focus();
    }
  });
  if (!meta) return;
  const view = views[name](meta);
  list.innerHTML = view.html;
  countLabel.textContent = view.count;
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const name = tab.dataset.tab;
    history.replaceState(null, '', name === 'surahs' ? location.pathname + location.search : `#${name}`);
    selectTab(name);
  });
});

// الأسهم في الكيبورد بتنقل بين التابات (اليمين = اللي قبل في الواجهة العربي)
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
  let next = null;
  if (e.key === 'ArrowLeft') next = (i + 1) % tabs.length;
  else if (e.key === 'ArrowRight') next = (i - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = tabs.length - 1;
  if (next === null) return;
  e.preventDefault();
  tabs[next].click();
  tabs[next].focus();
});

// ---------- كمّل من حيث وقفت ----------
let continueReady = false; // فيه مكان محفوظ؟
function showContinue() {
  const last = getLastRead();
  if (!last || !meta || !meta.surahs[last.s - 1]) return;
  const name = meta.surahs[last.s - 1].name;
  const href = `surah.html?s=${last.s}#a${last.a}`;
  document.getElementById('continue-title').textContent = `${name} · الآية ${toArabicDigits(last.a)}`;
  document.getElementById('continue-link').href = href;
  continueReady = true;
  document.getElementById('continue-section').hidden = searching;
}

// ---------- الختمة: سطر صغير بالتقدم ----------
function showKhatmaStatus() {
  const k = getKhatma();
  if (!k) return;
  document.getElementById('khatma-status').textContent = k.done >= k.days
    ? 'تمت الختمة'
    : `ورد اليوم ${toArabicDigits(k.done + 1)} من ${toArabicDigits(k.days)}`;
}
showKhatmaStatus();

// ---------- البحث ----------
const PAGE_SIZE = 20;
const form = document.getElementById('search-form');
const input = document.getElementById('q');
const resultsSection = document.getElementById('search-results');
const resultsBody = document.getElementById('search-body');
const resultsCount = document.getElementById('search-count');
const fihris = document.getElementById('fihris');
const continueSection = document.getElementById('continue-section');
const homeLinks = document.getElementById('home-links');

let searching = false;
let searchRun = 0;   // عشان نتجاهل نتيجة بحث قديم لو الزائر كمّل كتابة
let current = null;  // { result, shown }

// الصفحة في وضع البحث: النتايج مكان الفهرس
function setSearching(on) {
  searching = on;
  resultsSection.hidden = !on;
  fihris.hidden = on;
  continueSection.hidden = on || !continueReady;
  homeLinks.hidden = on;
}

// الكلمة بتتحفظ في الرابط (?q=) عشان زرار الرجوع يرجّعك للنتايج
function saveQueryInUrl(q) {
  const url = new URL(location.href);
  if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
  history.replaceState(null, '', url);
}

async function runSearch(raw) {
  const q = raw.trim();
  const run = ++searchRun;
  saveQueryInUrl(q);
  if (!q) return setSearching(false);

  setSearching(true);
  resultsCount.textContent = '';
  resultsBody.innerHTML = '<p class="index-list__status">جاري البحث…</p>';
  try {
    const [index, metaData] = await Promise.all([loadSearchIndex(), loadMeta()]);
    if (run !== searchRun) return;
    current = { result: search(index, metaData, q), meta: metaData, shown: 0 };
    renderResults(run);
  } catch (err) {
    logLoadError(err);
    if (run !== searchRun) return;
    resultsBody.innerHTML = isNetworkError(err)
      ? '<p class="index-list__status">مفيش اتصال بالنت. البحث محتاج نت أول مرة، أو نزّل المصحف كله من <a href="settings.html">الإعدادات</a> عشان تبحث من غير نت.</p>'
      : '<p class="index-list__status">تعذّر تحميل البحث. جرّب تاني.</p>';
  }
}

function renderResults(run) {
  const { result, meta: m } = current;
  const parts = [];
  const name = (s) => m.surahs[s - 1].name;

  // رقم آية مباشر (2:255 أو «البقرة 255»)
  if (result.goto) {
    const { s, a } = result.goto;
    parts.push(`<a class="continue-card search-goto" href="surah.html?s=${s}#a${s}-${a}">
      <span class="continue-card__text">
        <span class="continue-card__label">اذهب إلى</span>
        <span class="continue-card__title">${escapeHtml(name(s))} · الآية ${toArabicDigits(a)}</span>
      </span>${ARROW.replace('index-row__arrow', 'continue-card__arrow')}</a>`);
  }

  // السور اللي اسمها مطابق
  if (result.surahs.length) {
    parts.push(`<ul class="search-surahs" aria-label="سور">${result.surahs.map((s) =>
      `<li><a class="chip" href="surah.html?s=${s.n}">سورة ${escapeHtml(s.name)}</a></li>`).join('')}</ul>`);
  }

  if (!result.goto && !result.textQuery) {
    parts.push('<p class="index-list__status">اكتب حرفين على الأقل.</p>');
  } else if (result.textQuery && !result.ayat.length && !result.surahs.length && !result.goto) {
    parts.push(`<p class="index-list__status">مفيش نتايج لـ «${escapeHtml(input.value.trim())}». جرّب كلمة تانية.</p>`);
  }

  parts.push('<ol class="search-list" id="search-list"></ol><div id="search-more"></div>');
  resultsBody.innerHTML = parts.join('');

  const n = result.ayat.length;
  resultsCount.textContent = n ? (n === 1 ? 'آية واحدة' : n === 2 ? 'آيتان' : ayahCountLabel(n)) : '';
  current.shown = 0;
  showMore(run);
}

// بنعرض النتايج ٢٠ ٢٠، وبنحمّل النص العثماني للسور اللي فيها النتايج دي بس
async function showMore(run) {
  const { result, meta: m } = current;
  const slice = result.ayat.slice(current.shown, current.shown + PAGE_SIZE);
  const more = document.getElementById('search-more');
  if (!slice.length) { more.innerHTML = ''; return; }
  more.innerHTML = '<p class="index-list__status">جاري التحميل…</p>';

  const surahNumbers = [...new Set(slice.map((it) => it.s))];
  const files = await Promise.all(surahNumbers.map(loadSurah));
  if (run !== searchRun) return;
  const bySurah = new Map(surahNumbers.map((s, i) => [s, files[i]]));

  const html = slice.map((it) => {
    const uthmani = bySurah.get(it.s).ayat[it.a - 1].text;
    const label = `${m.surahs[it.s - 1].name} · الآية ${toArabicDigits(it.a)}`;
    return `<li><a class="result-card" href="surah.html?s=${it.s}#a${it.s}-${it.a}">
      <span class="result-card__ref">${escapeHtml(label)}</span>
      <span class="result-card__text">${highlightUthmani(uthmani, it.text, result.textQuery)}</span>
    </a></li>`;
  }).join('');
  document.getElementById('search-list').insertAdjacentHTML('beforeend', html);
  current.shown += slice.length;

  const left = result.ayat.length - current.shown;
  more.innerHTML = left > 0
    ? `<button class="btn btn--secondary search-more" type="button" id="search-more-btn">عرض المزيد (${toArabicDigits(left)})</button>`
    : '';
}

resultsBody.addEventListener('click', (e) => {
  if (e.target.closest('#search-more-btn')) showMore(searchRun);
});

// البحث وإنت بتكتب (بعد ما توقف ربع ثانية)
let typingTimer;
input.addEventListener('input', () => {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => runSearch(input.value), 250);
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(typingTimer);
  runSearch(input.value);
  input.blur(); // يقفل الكيبورد على الموبايل
});
// نبدأ نحمّل فهرس البحث أول ما الزائر يدوس على الخانة
input.addEventListener('focus', () => { loadSearchIndex().catch(() => {}); }, { once: true });

// ---------- البداية ----------
loadMeta()
  .then((data) => {
    meta = data;
    selectTab(location.hash.slice(1));
    showContinue();
    // راجع من صفحة سورة؟ نرجّع نفس البحث
    const q = new URLSearchParams(location.search).get('q');
    if (q) { input.value = q; runSearch(q); }
  })
  .catch((err) => {
    logLoadError(err);
    list.innerHTML = '<li class="index-list__status">تعذّر تحميل الفهرس. اتأكد من الاتصال وجرّب تاني.</li>';
  });
