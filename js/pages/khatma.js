// ===================================================
// خطة الختمة
// الزائر بيختار المدة (١٥ / ٣٠ / ٦٠ يوم أو عدد يكتبه)، والموقع بيقسم المصحف
// (js/khatma.js). التقدم بيمشي مع الزائر: الورد الجاي هو أول يوم لسه ما خلصش،
// فلو فاته يوم مفيش حاجة بتضيع.
// ===================================================

import '../layout.js';
import { loadMeta, logLoadError } from '../data.js';
import { getKhatma, setKhatma } from '../storage.js';
import { buildPlan, PRESET_DAYS, MAX_DAYS, daysLabel } from '../khatma.js';
import { toArabicDigits, escapeHtml } from '../utils.js';
import { showToast } from '../toast.js';

const root = document.getElementById('khatma-root');
let meta = null;
let customOpen = false; // خانة «مدة تانية» مفتوحة؟

// ---------- الكارت الأخضر: المدة والتقدم ----------
function heroHtml(k) {
  const isCustom = k && !PRESET_DAYS.includes(k.days);
  const choice = (days) => `<button class="khatma-choice" type="button" data-days="${days}" aria-pressed="${k?.days === days}">${daysLabel(days)}</button>`;
  const pct = k ? Math.round((k.done / k.days) * 100) : 0;

  return `<section class="khatma-hero" aria-labelledby="khatma-title">
    <div class="khatma-hero__head">
      <h2 class="khatma-hero__title" id="khatma-title">ختمة القرآن</h2>
      <span class="khatma-hero__hint" id="khatma-hint">اختار المدة</span>
    </div>
    <div class="khatma-choices" role="group" aria-labelledby="khatma-hint">
      ${PRESET_DAYS.map(choice).join('')}
      <button class="khatma-choice" type="button" data-custom aria-pressed="${isCustom}" aria-expanded="${customOpen}" aria-controls="khatma-custom">${isCustom ? daysLabel(k.days) : 'مدة تانية'}</button>
    </div>
    <form class="khatma-custom" id="khatma-custom" ${customOpen ? '' : 'hidden'}>
      <label for="khatma-days">عدد الأيام</label>
      <input id="khatma-days" type="number" inputmode="numeric" min="1" max="${MAX_DAYS}" required value="${isCustom ? k.days : ''}">
      <button class="btn khatma-custom__ok" type="submit">ابدأ</button>
    </form>
    ${k ? `<div class="khatma-hero__count">
        <span class="khatma-hero__done">${toArabicDigits(k.done)}</span>
        <span>من ${daysLabel(k.days)}</span>
      </div>
      <div class="khatma-progress" role="progressbar" aria-label="التقدم في الختمة" aria-valuemin="0" aria-valuemax="${k.days}" aria-valuenow="${k.done}" aria-valuetext="${k.done} من ${k.days}">
        <span style="width:${pct}%"></span>
      </div>`
    : '<p class="khatma-hero__empty">اختار مدة الختمة عشان تبدأ. ولو المدة ٣٠ يوم يبقى جزء كل يوم.</p>'}
  </section>`;
}

// ---------- ورد النهارده ----------
function todayHtml(k, plan) {
  if (k.done >= k.days) {
    return `<section class="card khatma-today" aria-labelledby="today-title">
      <span class="khatma-today__label">الختمة</span>
      <h2 class="khatma-today__title" id="today-title">تمت الختمة</h2>
      <p class="khatma-today__range">تقبل الله منك</p><!-- الجملة دي من ملف التصميم -->
      <div class="khatma-today__actions">
        <a class="btn btn--primary" href="#dua">دعاء ختم القرآن</a>
        <button class="btn btn--secondary" type="button" data-restart>ابدأ ختمة جديدة</button>
      </div>
    </section>`;
  }
  const today = plan[k.done];
  const name = meta.surahs[today.start.s - 1].name;
  return `<section class="card khatma-today" aria-labelledby="today-title">
    <span class="khatma-today__label">ورد النهارده · اليوم ${toArabicDigits(today.day)}</span>
    <h2 class="khatma-today__title" id="today-title">${escapeHtml(today.title)}</h2>
    <p class="khatma-today__range">يبدأ من سورة ${escapeHtml(name)}، الآية ${toArabicDigits(today.start.a)}</p>
    <div class="khatma-today__actions">
      <a class="btn btn--primary" href="${today.href}">ابدأ القراءة</a>
      <button class="btn btn--secondary" type="button" data-done>خلّصت الورد</button>
    </div>
  </section>`;
}

// ---------- أيام الختمة كمربعات ----------
function daysHtml(k) {
  const cells = Array.from({ length: k.days }, (_, i) => {
    const day = i + 1;
    const done = i < k.done;
    const today = i === k.done;
    const cls = done ? ' is-done' : today ? ' is-today' : '';
    const label = `اليوم ${day}${done ? '، تم' : today ? '، النهارده' : ''}`;
    return `<li class="khatma-day${cls}" aria-label="${label}"${today ? ' aria-current="step"' : ''}>${toArabicDigits(day)}</li>`;
  }).join('');
  return `<section class="khatma-days" aria-labelledby="days-title">
    <h2 class="khatma-days__title" id="days-title">أيام الختمة</h2>
    <ol class="khatma-grid">${cells}</ol>
    ${k.done > 0 ? '<button class="btn btn--ghost khatma-undo" type="button" data-undo>رجّع آخر يوم</button>' : ''}
  </section>`;
}

function render() {
  const k = getKhatma();
  let html = heroHtml(k);
  if (k) html += todayHtml(k, buildPlan(meta, k.days)) + daysHtml(k);
  root.innerHTML = html;
}

// ---------- الأفعال ----------
function startKhatma(days) {
  const k = getKhatma();
  if (k && k.days === days && k.done < k.days) return; // نفس المدة: مفيش تغيير
  if (k && k.done > 0 && k.done < k.days && !confirm('تغيير المدة هيبدأ الختمة من الأول. متأكد؟')) return;
  setKhatma({ days, done: 0 });
  customOpen = false;
  render();
  showToast(`بدأت ختمة ${daysLabel(days)}`);
}

function markDone() {
  const k = getKhatma();
  if (!k || k.done >= k.days) return;
  setKhatma({ ...k, done: k.done + 1 });
  render();
  if (k.done + 1 < k.days) showToast('أحسنت، اتسجل الورد');
}

root.addEventListener('click', (e) => {
  const choice = e.target.closest('[data-days]');
  if (choice) return startKhatma(Number(choice.dataset.days));

  if (e.target.closest('[data-custom]')) {
    customOpen = !customOpen;
    render();
    if (customOpen) document.getElementById('khatma-days').focus();
    return;
  }
  if (e.target.closest('[data-done]')) return markDone();
  if (e.target.closest('[data-undo]')) {
    const k = getKhatma();
    if (k && k.done > 0) { setKhatma({ ...k, done: k.done - 1 }); render(); }
    return;
  }
  if (e.target.closest('[data-restart]')) {
    setKhatma(null);
    render();
  }
});

root.addEventListener('submit', (e) => {
  e.preventDefault();
  const days = Number(document.getElementById('khatma-days').value);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
    showToast(`اكتب عدد أيام من ١ لـ ${toArabicDigits(MAX_DAYS)}`);
    return;
  }
  startKhatma(days);
});

// لينك «دعاء ختم القرآن» يفتح الصندوق
document.addEventListener('click', (e) => {
  if (e.target.closest('a[href="#dua"]')) document.getElementById('dua').open = true;
});
if (location.hash === '#dua') document.getElementById('dua').open = true;

// ---------- البداية ----------
loadMeta()
  .then((data) => { meta = data; render(); })
  .catch((err) => {
    logLoadError(err);
    root.innerHTML = '<p class="index-list__status">تعذّر التحميل. اتأكد من الاتصال وجرّب تاني.</p>';
  });
