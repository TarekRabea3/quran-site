// ===================================================
// مشغل التلاوة + تلوين الآية اللي بتتقري
//
// - كل آية ملف mp3 لوحدها من EveryAyah.
// - فيه عنصرين <audio>: واحد شغال، والتاني بيحمّل الآية الجاية في الخلفية،
//   ولما الآية تخلص بنبدّل بينهم، فمفيش وقفة بين الآيات.
// - الآية اللي بتتقري بتاخد كلاس is-playing، والصفحة بتنزل لها بهدوء.
//
// الاستخدام:
//   const player = createPlayer({ root, getSurahName, onError });
//   player.play(queue, index)                ← تشغيل متواصل من العنصر ده
//   player.play(queue, index, { single })    ← آية واحدة بس
//   queue = [{ s, a }]  و a = 0 معناها البسملة
// ===================================================

import { RECITERS, getReciterById, audioUrl } from './reciters.js';
import { getReciterId, setReciterId } from './storage.js';
import { toArabicDigits } from './utils.js';

const ICON_PLAY = '<path d="M7 5v14l11-7z" transform="rotate(180 12 12)"/>';
const ICON_PAUSE = '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createPlayer({ root, getSurahName, onError = () => {} }) {
  const ui = {
    title: root.querySelector('[data-player-title]'),
    reciter: root.querySelector('[data-player-reciter]'),
    toggle: root.querySelector('[data-player-toggle]'),
    prev: root.querySelector('[data-player-prev]'),
    next: root.querySelector('[data-player-next]'),
    close: root.querySelector('[data-player-close]'),
    progress: root.querySelector('[data-player-progress]'),
  };

  let reciter = getReciterById(getReciterId());
  let queue = [];
  let index = -1;
  let single = false;

  // عنصرين صوت: cur هو اللي شغال دلوقتي
  const tracks = [new Audio(), new Audio()];
  let cur = 0;
  const current = () => tracks[cur];
  const spare = () => tracks[1 - cur];

  // ---------- اختيار القارئ ----------
  ui.reciter.innerHTML = RECITERS.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  ui.reciter.value = reciter.id;
  ui.reciter.addEventListener('change', () => setReciter(ui.reciter.value));

  // ---------- تحميل وتشغيل ----------
  const urlAt = (i) => audioUrl(reciter, queue[i].s, queue[i].a);

  function setSource(track, url) {
    track.src = url;
    track.dataset.url = url;
    track.load();
  }

  function startAt(i) {
    if (i < 0 || i >= queue.length) return;
    index = i;
    const url = urlAt(i);
    current().pause();
    // لو الآية دي اتحملت مسبقاً في العنصر التاني، نبدّل عليه
    if (spare().dataset.url === url) cur = 1 - cur;
    else setSource(current(), url);
    current().currentTime = 0;
    current().play().catch(handlePlayError);
    preloadNext();
    show();
    updateInfo();
    highlight({ scroll: true });
  }

  // تحميل الآية الجاية مسبقاً
  function preloadNext() {
    if (single || index + 1 >= queue.length) return;
    const url = urlAt(index + 1);
    if (spare().dataset.url !== url) setSource(spare(), url);
  }

  function handlePlayError(err) {
    if (err && err.name === 'AbortError') return; // اتغير الملف قبل ما يبدأ: عادي
    console.error(err);
  }

  // ---------- أحداث الصوت ----------
  tracks.forEach((track) => {
    track.preload = 'auto';
    track.addEventListener('ended', () => {
      if (track !== current()) return;
      if (!single && index + 1 < queue.length) startAt(index + 1);
      else finish();
    });
    track.addEventListener('timeupdate', () => {
      if (track !== current() || !track.duration) return;
      ui.progress.style.width = `${(track.currentTime / track.duration) * 100}%`;
    });
    track.addEventListener('play', () => { if (track === current()) updateButtons(); });
    track.addEventListener('pause', () => { if (track === current()) updateButtons(); });
    track.addEventListener('error', () => {
      if (track !== current() || !track.dataset.url) return;
      onError(navigator.onLine
        ? 'تعذّر تشغيل التلاوة. اتأكد من الاتصال وجرّب تاني.'
        : 'التلاوة الصوتية محتاجة نت. القراءة والتفسير شغالين عادي.');
      updateButtons();
    });
  });

  // خلصت التلاوة: المشغل يفضل ظاهر عشان تقدر تعيد
  function finish() {
    ui.progress.style.width = '100%';
    updateButtons();
    clearHighlight();
  }

  // ---------- أزرار المشغل ----------
  function toggle() {
    if (index < 0) return;
    const track = current();
    if (track.paused) {
      if (track.ended || !track.dataset.url) startAt(index);
      else track.play().catch(handlePlayError);
      highlight({ scroll: false });
    } else {
      track.pause();
    }
  }
  const next = () => startAt(index + 1);
  const prev = () => startAt(index - 1);

  function stop() {
    tracks.forEach((t) => { t.pause(); t.removeAttribute('src'); delete t.dataset.url; t.load(); });
    queue = [];
    index = -1;
    clearHighlight();
    updateButtons();
    root.hidden = true;
    document.body.classList.remove('has-player');
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  }

  function setReciter(id) {
    reciter = getReciterById(id);
    setReciterId(reciter.id);
    ui.reciter.value = reciter.id;
    delete spare().dataset.url; // الملف المتحمل مسبقاً بتاع القارئ القديم
    if (index >= 0) {
      const wasPlaying = !current().paused;
      if (wasPlaying) startAt(index);
      else { setSource(current(), urlAt(index)); preloadNext(); updateInfo(); }
    }
  }

  ui.toggle.addEventListener('click', toggle);
  ui.next.addEventListener('click', next);
  ui.prev.addEventListener('click', prev);
  ui.close.addEventListener('click', stop);

  // ---------- العرض ----------
  function show() {
    root.hidden = false;
    document.body.classList.add('has-player');
  }

  function itemLabel(item) {
    const name = getSurahName(item.s);
    return item.a === 0 ? `${name} · البسملة` : `${name} · الآية ${toArabicDigits(item.a)}`;
  }

  function updateInfo() {
    const item = queue[index];
    ui.title.textContent = itemLabel(item);
    ui.progress.style.width = '0%';
    updateButtons();
    // أزرار سماعة البلوتوث وشاشة القفل
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: itemLabel(item), artist: reciter.name, album: 'EveryAyah' });
    }
  }

  function updateButtons() {
    const playing = !current().paused;
    ui.toggle.querySelector('svg').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    ui.toggle.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
    ui.prev.disabled = index <= 0;
    ui.next.disabled = index >= queue.length - 1;
  }

  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', toggle);
    ms.setActionHandler('pause', toggle);
    ms.setActionHandler('previoustrack', prev);
    ms.setActionHandler('nexttrack', next);
  }

  // ---------- تلوين الآية اللي بتتقري ----------
  function clearHighlight() {
    document.querySelectorAll('.is-playing').forEach((el) => el.classList.remove('is-playing'));
  }

  function highlight({ scroll }) {
    clearHighlight();
    const item = queue[index];
    if (!item) return;
    // البسملة عليها data-bism، والآية عليها id="a{s}-{a}"
    const el = item.a === 0
      ? document.querySelector(`[data-bism="${item.s}"]`)
      : document.getElementById(`a${item.s}-${item.a}`);
    if (!el) return;
    el.classList.add('is-playing');
    el.querySelector('.ayah')?.classList.add('is-playing'); // وضع التدبّر: الصف والآية
    if (scroll) scrollIntoViewIfNeeded(el);
  }

  // بننزل للآية بس لو مش باينة بين الشريط اللي فوق والمشغل اللي تحت
  function scrollIntoViewIfNeeded(el) {
    const top = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const bottom = root.hidden ? window.innerHeight : root.getBoundingClientRect().top;
    const r = el.getBoundingClientRect();
    if (r.top >= top + 8 && r.bottom <= bottom - 8) return;
    el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  // ---------- الواجهة اللي بتستخدمها الصفحة ----------
  return {
    play(newQueue, startIndex = 0, options = {}) {
      queue = newQueue;
      single = Boolean(options.single);
      delete spare().dataset.url;
      startAt(startIndex);
    },
    toggle,
    stop,
    isActive: () => index >= 0,
    isPlaying: () => index >= 0 && !current().paused,
    // بعد ما الصفحة تترسم من جديد (قلب الوضع مثلاً)
    refreshHighlight: () => { if (index >= 0 && !current().paused) highlight({ scroll: false }); },
    get queue() { return queue; },
    get single() { return single; },
  };
}
