// ===================================================
// المحفوظات: الآيات اللي الزائر حفظها (من localStorage)
// النص العثماني بييجي من ملفات السور، كما هو.
// ===================================================

import '../layout.js';
import { loadMeta, loadSurah, logLoadError } from '../data.js';
import { getBookmarks, removeBookmark } from '../storage.js';
import { shareAyah } from '../share.js';
import { showToast } from '../toast.js';
import { toArabicDigits, escapeHtml } from '../utils.js';

const root = document.getElementById('bookmarks-root');
let meta = null;
const texts = new Map(); // "s:a" ← نص الآية

const ICONS = {
  share: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/></svg>',
  remove: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};

function emptyHtml() {
  return `<div class="card empty-state">
    <svg class="icon empty-state__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
    <p class="empty-state__title">لسه ما حفظتش آيات</p>
    <p class="empty-state__text">افتح أي سورة، دوس على الآية واختار «حفظ»، وهتلاقيها هنا.</p>
    <a class="btn btn--primary" href="index.html">افتح الفهرس</a>
  </div>`;
}

async function render() {
  const list = getBookmarks();
  if (!list.length) { root.innerHTML = emptyHtml(); return; }

  // نحمّل السور اللي فيها آيات محفوظة بس
  const surahs = [...new Set(list.map((b) => b.s))];
  const files = await Promise.allSettled(surahs.map(loadSurah));
  files.forEach((f, i) => {
    if (f.status !== 'fulfilled') return;
    for (const ayah of f.value.ayat) texts.set(`${surahs[i]}:${ayah.n}`, ayah.text);
  });

  const count = list.length === 1 ? 'آية واحدة' : list.length === 2 ? 'آيتان' : `${toArabicDigits(list.length)} ${list.length % 100 >= 3 && list.length % 100 <= 10 ? 'آيات' : 'آية'}`;
  root.innerHTML = `<p class="muted bookmarks-count">${count}</p>
    <ol class="search-list bookmarks-list">${list.map(({ s, a }) => {
      const name = meta.surahs[s - 1].name;
      const label = `${name} · الآية ${toArabicDigits(a)}`;
      const text = texts.get(`${s}:${a}`);
      return `<li class="bookmark">
        <a class="result-card" href="surah.html?s=${s}#a${s}-${a}">
          <span class="result-card__ref">${escapeHtml(label)}</span>
          <span class="result-card__text">${text ? escapeHtml(text) : '<span class="muted">النص محتاج نت عشان يظهر</span>'}</span>
        </a>
        <div class="bookmark__actions">
          <button class="btn btn--ghost" type="button" data-share="${s}:${a}" ${text ? '' : 'disabled'}>${ICONS.share}مشاركة</button>
          <button class="btn btn--ghost" type="button" data-remove="${s}:${a}" aria-label="شيل ${escapeHtml(label)} من المحفوظات">${ICONS.remove}شيل</button>
        </div>
      </li>`;
    }).join('')}</ol>`;
}

root.addEventListener('click', async (e) => {
  const rm = e.target.closest('[data-remove]');
  if (rm) {
    const [s, a] = rm.dataset.remove.split(':').map(Number);
    removeBookmark(s, a);
    await render();
    showToast('اتشالت الآية من المحفوظات');
    return;
  }
  const sh = e.target.closest('[data-share]');
  if (sh) {
    const [s, a] = sh.dataset.share.split(':').map(Number);
    const result = await shareAyah({ text: texts.get(`${s}:${a}`), surahName: meta.surahs[s - 1].name, s, a });
    if (result === 'copied') showToast('اتنسخت الآية، الصقها في أي مكان');
    else if (result === 'failed') showToast('تعذّرت المشاركة');
  }
});

loadMeta()
  .then((data) => { meta = data; return render(); })
  .catch((err) => {
    logLoadError(err);
    root.innerHTML = '<p class="index-list__status">تعذّر التحميل. اتأكد من الاتصال وجرّب تاني.</p>';
  });
