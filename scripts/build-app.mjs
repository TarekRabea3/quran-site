// ===================================================
// بيجهّز نسخة الموقع اللي بتدخل جوه تطبيق الأندرويد (فولدر www/)
// التشغيل: npm run app   (بينسخ الملفات وبعدين يحدّث مشروع android/)
// ===================================================

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

rmSync('www', { recursive: true, force: true });
mkdirSync('www');

const folders = ['css', 'js', 'fonts', 'logo', 'icons', 'data'];
const skip = /[\\/](raw|old)$|logo-(light-)?1200\.png$/; // ملفات مش محتاجينها جوه التطبيق
for (const f of folders) cpSync(f, `www/${f}`, { recursive: true, filter: (src) => !skip.test(src) });
for (const f of readdirSync('.').filter((n) => n.endsWith('.html'))) cpSync(f, `www/${f}`);
for (const f of ['CREDITS.md', 'manifest.webmanifest']) cpSync(f, `www/${f}`);

// ملفات الأذان بتدخل كملفات أندرويد أصلية (res/raw) عشان تشتغل والتطبيق مقفول
const raw = 'android/app/src/main/res/raw';
rmSync(raw, { recursive: true, force: true });
mkdirSync(raw, { recursive: true });
for (const f of ['adhan.mp3', 'fajr.mp3']) if (existsSync(`sounds/${f}`)) cpSync(`sounds/${f}`, `${raw}/${f}`);
writeFileSync(`${raw}/chime.wav`, chime());

// التنبيه القصير: نفس التلات نغمات اللي في js/pages/prayer.js
function chime() {
  const rate = 22050;
  const samples = new Float64Array(rate * 2.4);
  [523, 659, 784].forEach((freq, i) => {
    for (let n = 0; n < rate * 1.4; n++) {
      const t = n / rate;
      const volume = t < 0.03 ? t / 0.03 : (0.001 / 0.25) ** ((t - 0.03) / 1.27);
      samples[Math.round(i * 0.45 * rate) + n] += 0.4 * volume * Math.sin(2 * Math.PI * freq * t);
    }
  });
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + samples.length * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, n) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + n * 2));
  return wav;
}
console.log('www/ وملفات الصوت جاهزين');
