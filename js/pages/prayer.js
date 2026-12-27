// ===================================================
// مواقيت الصلاة: الصلاة الجاية، ومواعيد اليوم، وصوت الأذان
// - على الموقع: الأذان بيشتغل طول ما الصفحة مفتوحة.
// - في التطبيق: الأندرويد هو اللي بيشغّله (js/native.js).
// الفجر ما ياخدش الأذان العادي أبداً.
// ===================================================

import '../layout.js';
import { getPrayerSettings, setPrayerSettings } from '../storage.js';
import { CITIES, PRAYERS, timeZone, dayTimes, nextPrayer, alertMode } from '../prayer-times.js';
import { isApp, Adhan, syncAdhan } from '../native.js';

const $ = (id) => document.getElementById(id);
const settings = getPrayerSettings();
const num = (n, options) => n.toLocaleString('ar-EG', options);
const time = (d) => d.toLocaleTimeString('ar-EG', { timeZone: timeZone(settings), hour: 'numeric', minute: '2-digit' });

// ---------- العرض ----------
let next;

function drawRows(times) {
  const options = [['full', 'أذان كامل'], ['short', 'تنبيه قصير'], ['off', 'صامت']];
  $('rows').innerHTML = PRAYERS.map(([key, name]) => `<div class="prayer-row${key === next.key ? ' is-next' : ''}">
    <b>${name}</b><time>${time(times[key])}</time>
    <select data-key="${key}" aria-label="تنبيه ${name}">${options.map(([v, label]) =>
      `<option value="${v}"${alertMode(settings, key) === v ? ' selected' : ''}>${label}</option>`).join('')}</select>
  </div>`).join('');
}

function drawAdjust() {
  $('adjust').innerHTML = PRAYERS.map(([key, name]) => `<div class="prayer-adjust__row">
    <span>${name}</span>
    <button class="icon-btn" type="button" data-adj="${key}" data-step="1" aria-label="زوّد دقيقة ${name}">+</button>
    <span>${num(settings.adj[key] || 0)} د</span>
    <button class="icon-btn" type="button" data-adj="${key}" data-step="-1" aria-label="نقّص دقيقة ${name}">−</button>
  </div>`).join('');
}

// قوس اليوم: من اليمين (الفجر) للشمال (العشاء)
function drawArc(times, now) {
  const start = +times.fajr;
  const end = +times.isha;
  const point = (x) => {
    const angle = Math.PI * Math.min(1, Math.max(0, (x - start) / (end - start)));
    return [180 + 155 * Math.cos(angle), 150 - 125 * Math.sin(angle)];
  };
  const dots = PRAYERS.map(([key]) => {
    const [x, y] = point(+times[key]);
    const isNext = key === next.key;
    return `<circle cx="${x}" cy="${y}" r="${isNext ? 7 : 4.5}" fill="${isNext ? '#E2C88A' : '#FBF7EE'}"/>`;
  }).join('');
  let sun = '';
  if (now >= times.fajr && now <= times.isha) {
    const [x, y] = point(+now);
    const isDay = now > times.sunrise && now < times.maghrib;
    sun = `<circle cx="${x}" cy="${y}" r="19" fill="#E2C88A33"/><circle cx="${x}" cy="${y}" r="11" fill="${isDay ? '#F3C14B' : '#D9DCE6'}"/>`;
  }
  $('arc').innerHTML = `<path d="M335 150A155 125 0 0 0 25 150" fill="none" stroke="#ffffff55" stroke-width="2" stroke-dasharray="3 6"/>${dots}${sun}`;
}

function draw() {
  const now = new Date();
  const times = dayTimes(settings, 0, now);
  next = nextPrayer(settings, now);
  $('next-name').textContent = next.name;
  $('date').textContent = now.toLocaleDateString('ar-EG-u-ca-gregory', { timeZone: timeZone(settings), weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  drawRows(times);
  drawAdjust();
  drawArc(times, now);
}

function tick() {
  const now = Date.now();
  if (now >= next.at) {
    const due = next;
    draw();
    // في التطبيق الأندرويد هو اللي بيشغّل الأذان، فما نشغّلوش مرتين
    if (!isApp && armed && now - due.at < 60000) ring(due.key, due.name);
  }
  const left = Math.max(0, Math.ceil((next.at - now) / 1000));
  const two = { minimumIntegerDigits: 2 };
  $('left').textContent = `باقي ${num(Math.floor(left / 3600))}:${num(Math.floor(left / 60) % 60, two)}:${num(left % 60, two)}`;
}

// ---------- الصوت في المتصفح ----------
const FILES = { adhan: 'sounds/adhan.mp3', fajr: 'sounds/fajr.mp3' };
const sources = { adhan: null, fajr: null };
const audio = new Audio();
let armed = false;
let ctx;

function unlock() {
  try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch { /* مفيش صوت */ }
}

function chime() {
  if (!ctx) return;
  [523, 659, 784].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.45;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.4);
  });
}

function ring(key, name, isTest = false) {
  const mode = isTest ? 'full' : alertMode(settings, key);
  if (mode === 'off') return;
  const src = key === 'fajr' ? sources.fajr : sources.adhan; // الفجر ليه ملفه بس
  $('adhan-text').textContent = isTest ? name : `حان الآن موعد أذان ${name}`;
  $('adhan-bar').hidden = false;
  if (mode === 'short' || !src) {
    chime();
    setTimeout(() => { if (audio.paused) $('adhan-bar').hidden = true; }, 8000);
    return;
  }
  audio.src = src;
  audio.play().catch(() => { $('adhan-text').textContent = 'ملف الصوت ما اشتغلش. جرّب نسخة MP3.'; });
}

function stop() {
  audio.pause();
  $('adhan-bar').hidden = true;
}
audio.addEventListener('ended', stop);
$('adhan-stop').addEventListener('click', stop);

function webState() {
  $('test-adhan').hidden = !sources.adhan;
  $('test-fajr').hidden = !sources.fajr;
  $('adhan-on').textContent = armed ? 'الأذان شغال' : 'فعّل الأذان';
  $('adhan-on').setAttribute('aria-pressed', String(armed));
  $('sound-state').textContent = !sources.adhan
    ? 'لسه ما فيش ملف أذان، فالتنبيه هيبقى نغمة قصيرة.'
    : sources.fajr ? 'ملفات الأذان جاهزة.' : 'ملف الأذان جاهز. الفجر عليه تنبيه قصير لحد ما نضيف تسجيله.';
}

function setupWeb() {
  $('adhan-on').addEventListener('click', () => {
    unlock();
    armed = !armed;
    if (armed) {
      // تشغيل صامت لحظة الضغط عشان المتصفح يسمح بالصوت بعدين
      const src = sources.adhan || sources.fajr;
      if (src) {
        audio.muted = true;
        audio.src = src;
        audio.play().then(() => audio.pause()).catch(() => {}).finally(() => { audio.muted = false; });
      } else chime();
    }
    webState();
  });
  $('test-adhan').addEventListener('click', () => { unlock(); ring('dhuhr', 'تجربة الأذان', true); });
  $('test-fajr').addEventListener('click', () => { unlock(); ring('fajr', 'تجربة أذان الفجر', true); });

  $('sound-state').textContent = 'جاري تحميل ملفات الأذان…';
  $('test-adhan').hidden = true;
  $('test-fajr').hidden = true;
  const loads = Object.keys(FILES).map(async (kind) => {
    const pick = $(`pick-${kind}`);
    pick.querySelector('input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) { sources[kind] = URL.createObjectURL(file); webState(); }
    });
    try {
      const res = await fetch(FILES[kind]);
      if (!res.ok || !/audio|octet/.test(res.headers.get('content-type'))) throw new Error(res.status);
      sources[kind] = URL.createObjectURL(await res.blob());
    } catch {
      pick.hidden = false;
    }
  });
  Promise.all(loads).then(webState);
}

// ---------- الصوت في التطبيق ----------
async function appState() {
  const st = await Adhan.status();
  $('adhan-on').textContent = settings.on ? 'اقفل الأذان' : 'فعّل الأذان';
  $('adhan-on').setAttribute('aria-pressed', String(settings.on));
  $('sound-state').textContent = settings.on && !st.notifications
    ? 'الأذان محتاج إذن الإشعارات عشان يشتغل.'
    : settings.on ? 'الأذان شغال، وهيأذن في ميعاده حتى لو التطبيق والشاشة مقفولين.'
    : 'الأذان مقفول. فعّله عشان يأذن في ميعاده حتى لو التطبيق مقفول.';

  // كل إذن ناقص ليه شرح وزرار. لو اترفض، باقي التطبيق شغال عادي
  const missing = [];
  if (!st.notifications) missing.push(['notifications', 'اسمح بالإشعارات عشان يظهر لك الأذان ومعاه زرار إيقاف.', 'اسمح بالإشعارات']);
  if (!st.exact) missing.push(['exact', 'اسمح بـ«المنبهات والتذكيرات» عشان الأذان يشتغل في ميعاده بالظبط. من غيرها ممكن يتأخر.', 'افتح الإعداد']);
  if (!st.battery) missing.push(['battery', 'لو الأذان بيتأخر، خلّي استهلاك البطارية للتطبيق «غير مقيّد». على شاومي وأوبو فعّل كمان «التشغيل التلقائي».', 'افتح إعدادات التطبيق']);
  $('perms').hidden = !settings.on || !missing.length;
  $('perms').innerHTML = missing.map(([key, text, label]) =>
    `<div class="prayer-perm"><p>${text}</p><button class="btn btn--secondary" type="button" data-perm="${key}">${label}</button></div>`).join('');
}

function setupApp() {
  $('sound-note').textContent = 'لو الموبايل صامت أو هزاز، الإشعار بيظهر من غير صوت. ومستوى الصوت هو مستوى صوت المنبه.';
  $('test-minute').hidden = false;
  const refresh = () => appState().catch((err) => console.error(err));

  $('adhan-on').addEventListener('click', async () => {
    settings.on = !settings.on;
    setPrayerSettings(settings);
    if (settings.on) await Adhan.requestNotifications();
    await syncAdhan();
    refresh();
  });
  $('test-adhan').addEventListener('click', () => Adhan.test({ key: 'dhuhr', name: 'الظهر', seconds: 0 }));
  $('test-fajr').addEventListener('click', () => Adhan.test({ key: 'fajr', name: 'الفجر', seconds: 0 }));
  $('test-minute').addEventListener('click', async () => {
    await Adhan.requestNotifications();
    await Adhan.test({ key: 'dhuhr', name: 'الظهر', seconds: 60 });
    $('sound-state').textContent = 'اقفل الشاشة دلوقتي. الأذان هيشتغل بعد دقيقة.';
  });
  $('perms').addEventListener('click', async (e) => {
    const perm = e.target.closest('[data-perm]')?.dataset.perm;
    if (perm === 'notifications') await Adhan.requestNotifications({ openSettings: true });
    if (perm === 'exact') await Adhan.openExactAlarmSettings();
    if (perm === 'battery') await Adhan.openBatterySettings();
    refresh();
  });
  // راجع من إعدادات الموبايل: نحدّث الأذونات ونعيد الجدولة
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncAdhan().then(refresh);
  });
  // شريط الإيقاف بيظهر طول ما الأذان شغال والتطبيق مفتوح
  Adhan.addListener('adhan', ({ playing, name }) => {
    $('adhan-text').textContent = `أذان ${name}`;
    $('adhan-bar').hidden = !playing;
  });
  $('adhan-stop').addEventListener('click', () => Adhan.stop());
  refresh();
}

// ---------- الإعدادات ----------
function drawCities() {
  $('city').innerHTML = (settings.geo ? '<option value="geo" selected>موقعي</option>' : '')
    + CITIES.map(([name], i) => `<option value="${i}"${!settings.geo && i === settings.city ? ' selected' : ''}>${name}</option>`).join('');
}
function changed() {
  setPrayerSettings(settings);
  draw();
  tick();
  syncAdhan();
}

$('city').addEventListener('change', (e) => {
  if (e.target.value === 'geo') return;
  settings.geo = null;
  settings.city = Number(e.target.value);
  drawCities();
  changed();
});
$('rows').addEventListener('change', (e) => {
  settings.mode[e.target.dataset.key] = e.target.value;
  setPrayerSettings(settings);
  syncAdhan();
});
$('adjust').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-adj]');
  if (!btn) return;
  const { adj, step } = btn.dataset;
  settings.adj[adj] = Math.max(-30, Math.min(30, (settings.adj[adj] || 0) + Number(step)));
  changed();
  document.querySelector(`[data-adj="${adj}"][data-step="${step}"]`).focus();
});

if (navigator.geolocation) {
  $('geo').hidden = false;
  $('geo').addEventListener('click', () => {
    const note = $('geo-note');
    note.hidden = false;
    note.textContent = 'بنحدد موقعك… الموقع بيفضل على جهازك بس.';
    navigator.geolocation.getCurrentPosition((pos) => {
      settings.geo = [pos.coords.latitude, pos.coords.longitude];
      note.hidden = true;
      drawCities();
      changed();
    }, () => { note.textContent = 'ما قدرناش نحدد موقعك. اختار مدينتك من فوق.'; }, { timeout: 20000, maximumAge: 3600000 });
  });
}

// ---------- البداية ----------
drawCities();
draw();
tick();
if (isApp) setupApp(); else setupWeb();
setInterval(tick, 1000);
// تحديث القوس كل دقيقة، إلا لو الزائر فاتح قايمة أو بيعدّل
setInterval(() => { if (!document.activeElement?.closest?.('#rows, #adjust')) draw(); }, 60000);
