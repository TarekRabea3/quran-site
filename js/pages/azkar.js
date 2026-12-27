// ===================================================
// الأذكار: تابين (الصباح / المساء)
// النصوص من data/azkar.json ، وتحت كل ذكر مصدره.
// كل ذكر ليه عداد تنازلي، والعداد بيرجع من الأول كل يوم.
// ===================================================

import '../layout.js';
import { loadAzkar, logLoadError } from '../data.js';
import { getAzkarCounts, setAzkarCount, resetAzkar } from '../storage.js';
import { toArabicDigits, escapeHtml } from '../utils.js';

const panel = document.getElementById('azkar-panel');
const tabs = [...document.querySelectorAll('[role="tab"]')];
let data = null;
let tab = location.hash === '#evening' ? 'evening' : 'morning';

// «التكرار: ٣ مرات» / «١٠٠ مرة»
function repeatLabel(n) {
  if (n === 1) return 'مرة واحدة';
  if (n === 2) return 'مرتين';
  const lastTwo = n % 100;
  return `${toArabicDigits(n)} ${lastTwo >= 3 && lastTwo <= 10 ? 'مرات' : 'مرة'}`;
}

function cardHtml(z, used) {
  const left = Math.max(0, z.count - used);
  const done = left === 0;
  return `<li class="zikr${done ? ' is-done' : ''}">
    <p class="zikr__text">${escapeHtml(z.text)}</p>
    <p class="zikr__source">المصدر: <a href="${escapeHtml(z.url)}" target="_blank" rel="noopener">${escapeHtml(z.source)}</a></p>
    <div class="zikr__foot">
      <span class="zikr__note">التكرار: ${repeatLabel(z.count)}</span>
      <button class="zikr__count" type="button" data-zikr="${z.id}" ${done ? 'aria-disabled="true"' : ''}
        aria-label="${done ? 'تم الذكر' : `اضغط للعد، باقي ${left}`}">${done ? 'تم' : toArabicDigits(left)}</button>
    </div>
  </li>`;
}

function render() {
  tabs.forEach((t) => {
    const selected = t.dataset.tab === tab;
    t.setAttribute('aria-selected', String(selected));
    t.tabIndex = selected ? 0 : -1;
    if (selected) panel.setAttribute('aria-labelledby', t.id);
  });
  if (!data) return;
  const counts = getAzkarCounts();
  panel.innerHTML = `<ul class="azkar-list">${data[tab].items.map((z) => cardHtml(z, counts[`${tab}:${z.id}`] || 0)).join('')}</ul>`;
}

// ---------- العد ----------
panel.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-zikr]');
  if (!btn) return;
  const z = data[tab].items.find((it) => it.id === btn.dataset.zikr);
  const key = `${tab}:${z.id}`;
  const used = getAzkarCounts()[key] || 0;
  if (used >= z.count) return;
  setAzkarCount(key, used + 1);

  // نحدّث الكارت ده بس عشان الزرار يفضل عليه الـfocus
  const card = btn.closest('.zikr');
  const left = z.count - used - 1;
  if (left === 0) {
    card.outerHTML = cardHtml(z, used + 1);
    navigator.vibrate?.(40); // اهتزاز خفيف لما الذكر يخلص (لو الجهاز بيدعمه)
    panel.querySelector(`[data-zikr="${z.id}"]`)?.focus();
  } else {
    btn.textContent = toArabicDigits(left);
    btn.setAttribute('aria-label', `اضغط للعد، باقي ${left}`);
  }
});

// ---------- التابات ----------
function selectTab(name) {
  tab = name;
  history.replaceState(null, '', name === 'evening' ? '#evening' : location.pathname);
  render();
}
tabs.forEach((t) => t.addEventListener('click', () => selectTab(t.dataset.tab)));
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const other = tabs.find((t) => t.dataset.tab !== tab);
  other.click();
  other.focus();
});

document.getElementById('azkar-reset').addEventListener('click', () => {
  if (!confirm('ترجّع عداد الأذكار دي من الأول؟')) return;
  resetAzkar(`${tab}:`);
  render();
});

// لو الصفحة فضلت مفتوحة لليوم اللي بعده، العداد يرجع من الأول لما يرجعلها
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render();
});

// ---------- البداية ----------
render();
loadAzkar()
  .then((d) => { data = d; render(); })
  .catch((err) => {
    logLoadError(err);
    panel.innerHTML = '<p class="index-list__status">تعذّر تحميل الأذكار. اتأكد من الاتصال وجرّب تاني.</p>';
  });
