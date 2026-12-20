// ===================================================
// build-data.mjs — بيحوّل ملفات Tanzil الخام لملفات JSON صغيرة للموقع
//
// التشغيل (من فولدر المشروع):
//   node scripts/build-data.mjs
//
// الداخل (data/raw/ — ما تتعدلش):
//   quran-uthmani.xml       ← النص العثماني (للعرض)
//   quran-simple-clean.xml  ← النص المبسط (للبحث بس)
//   quran-data.xml          ← بيانات السور والأجزاء والصفحات
//   ar.muyassar.xml         ← التفسير الميسر
//
// الخارج (data/):
//   meta.json, surah/001..114.json, search-index.json, tafsir/001..114.json
//
// قاعدة ثابتة: نص القرآن بيتنقل حرف بحرف. السكريبت ما بيعدلش فيه أي حاجة،
// وفي الآخر بيتأكد إن النص اللي اتكتب مطابق للخام بالظبط.
// ===================================================

import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeArabic } from '../js/normalize.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'data');

const EXPECTED_SURAHS = 114;
const EXPECTED_AYAT = 6236;
const EXPECTED_PAGES = 604;
const EXPECTED_JUZ = 30;

// تصليح إملاء أسماء بعض السور (الهمزة) في meta.json بس.
// ده اسم السورة في الفهرس، مش نص قرآن: data/raw ونص الآيات ما بيتلمسوش.
// أي اسم يتضاف هنا لازم طارق يوافق عليه الأول.
const SURAH_NAME_FIXES = {
  14: 'إبراهيم',
};

// ---------- أدوات قراءة الـ XML ----------
// ملفات Tanzil بسيطة: عناصر بخصائص بس، فمش محتاجين مكتبة.

const readRaw = (name) => readFileSync(join(RAW, name), 'utf8');

// فك الرموز زي &quot; (موجودة في ملف التفسير)
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|quot|amp|lt|gt|apos);/gi, (_, e) => {
    const map = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return map[e.toLowerCase()];
  });
}

// كل الخصائص في عنصر واحد ← object
function attrs(tag) {
  const o = {};
  for (const m of tag.matchAll(/([\w-]+)="([^"]*)"/g)) o[m[1]] = decodeEntities(m[2]);
  return o;
}

// كل العناصر اللي بالاسم ده ← array of objects
function elements(xml, name) {
  return [...xml.matchAll(new RegExp(`<${name}\\s[^>]*>`, 'g'))].map((m) => attrs(m[0]));
}

// ملف قرآن/تفسير ← [{ n, name, ayat: [{ n, text, bismillah? }] }]
function parseSuras(xml) {
  const suras = [];
  for (const m of xml.matchAll(/<sura\s[^>]*>([\s\S]*?)<\/sura>/g)) {
    const s = attrs(m[0].slice(0, m[0].indexOf('>') + 1));
    suras.push({
      n: Number(s.index),
      name: s.name,
      ayat: elements(m[1], 'aya').map((a) => ({ n: Number(a.index), text: a.text, bismillah: a.bismillah })),
    });
  }
  return suras;
}

// بلوك حقوق Tanzil من أول الملف — لازم يتنسخ في أي ملف مأخوذ من النص
function copyrightBlock(xml) {
  const m = xml.match(/<!--([\s\S]*?)-->/);
  return m ? m[1].replace(/\r/g, '').trim() : '';
}

// ---------- التحقق ----------
const errors = [];
function check(ok, msg) {
  if (!ok) errors.push(msg);
}

// ---------- 1. القراءة ----------
const uthmaniXml = readRaw('quran-uthmani.xml');
const cleanXml = readRaw('quran-simple-clean.xml');
const metaXml = readRaw('quran-data.xml');
const tafsirXml = readRaw('ar.muyassar.xml');

const uthmani = parseSuras(uthmaniXml);
const clean = parseSuras(cleanXml);
const tafsir = parseSuras(tafsirXml);

const metaSuras = elements(metaXml, 'sura');
const metaJuz = elements(metaXml, 'juz');
const metaPages = elements(metaXml, 'page');
const metaSajdas = elements(metaXml, 'sajda');

// ---------- 2. حساب الصفحة والجزء لكل آية ----------
// الـ metadata فيها بداية كل صفحة وكل جزء (سورة:آية).
// بنحوّل كل آية لرقم ترتيب واحد عشان نقارن بسهولة.
const surahStart = []; // رقم ترتيب أول آية في كل سورة
let total = 0;
for (const s of metaSuras) {
  surahStart[Number(s.index)] = total;
  total += Number(s.ayas);
}
const ordinal = (s, a) => surahStart[s] + a - 1;

// بيرجع رقم آخر حد (صفحة/جزء) بدأ قبل الآية دي أو عندها
function locator(starts) {
  const ords = starts.map((p) => ordinal(Number(p.sura), Number(p.aya)));
  return (s, a) => {
    const o = ordinal(s, a);
    let lo = 0, hi = ords.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ords[mid] <= o) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}
const pageOf = locator(metaPages);
const juzOf = locator(metaJuz);

// ---------- 3. التحقق من الأعداد ----------
check(metaSuras.length === EXPECTED_SURAHS, `metadata: عدد السور ${metaSuras.length}`);
check(total === EXPECTED_AYAT, `metadata: مجموع الآيات ${total}`);
check(metaPages.length === EXPECTED_PAGES, `metadata: عدد الصفحات ${metaPages.length}`);
check(metaJuz.length === EXPECTED_JUZ, `metadata: عدد الأجزاء ${metaJuz.length}`);

for (const [label, data] of [['العثماني', uthmani], ['المبسط', clean], ['التفسير', tafsir]]) {
  const count = data.reduce((sum, s) => sum + s.ayat.length, 0);
  check(data.length === EXPECTED_SURAHS, `${label}: عدد السور ${data.length}`);
  check(count === EXPECTED_AYAT, `${label}: عدد الآيات ${count}`);
  data.forEach((s, i) => {
    const meta = metaSuras[i];
    check(s.n === i + 1, `${label}: ترتيب السورة ${s.n} في المكان ${i + 1}`);
    check(s.ayat.length === Number(meta.ayas), `${label}: سورة ${s.n} فيها ${s.ayat.length} آية، والمفروض ${meta.ayas}`);
    s.ayat.forEach((a, j) => check(a.n === j + 1, `${label}: سورة ${s.n} ترتيب الآية ${a.n}`));
    s.ayat.forEach((a) => check(a.text && a.text.trim(), `${label}: ${s.n}:${a.n} فاضية`));
  });
}

// اسم السورة في ملف النص = اسمها في الـ metadata
uthmani.forEach((s, i) => check(s.name === metaSuras[i].name, `اسم السورة ${s.n}: «${s.name}» ≠ «${metaSuras[i].name}»`));

// البسملة: موجودة في كل السور ما عدا الفاتحة (آيتها الأولى) والتوبة
uthmani.forEach((s) => {
  const has = Boolean(s.ayat[0].bismillah);
  check(has === (s.n !== 1 && s.n !== 9), `البسملة في سورة ${s.n}: ${has ? 'موجودة' : 'مش موجودة'}`);
});

// ---------- 4. الكتابة ----------
const writeJson = (path, data, pretty = false) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, pretty ? 2 : 0) + '\n', 'utf8');
};
const pad3 = (n) => String(n).padStart(3, '0');

const QURAN_COPYRIGHT = copyrightBlock(uthmaniXml);
const CLEAN_COPYRIGHT = copyrightBlock(cleanXml);
const TAFSIR_SOURCE = {
  name: 'التفسير الميسر',
  author: 'مجمع الملك فهد لطباعة المصحف الشريف',
  via: 'Tanzil.net',
  url: 'http://tanzil.net/trans/',
  license: 'للاستخدام غير التجاري',
};

// نمسح الملفات القديمة عشان مايفضلش ملف قديم من تشغيل سابق
rmSync(join(OUT, 'surah'), { recursive: true, force: true });
rmSync(join(OUT, 'tafsir'), { recursive: true, force: true });

// 4.1 meta.json
const meta = {
  source: 'Tanzil Project — https://tanzil.net',
  surahs: metaSuras.map((s) => {
    const n = Number(s.index);
    return {
      n,
      name: SURAH_NAME_FIXES[n] ?? s.name,
      ayas: Number(s.ayas),
      type: s.type === 'Meccan' ? 'مكية' : 'مدنية',
      page: pageOf(n, 1), // الصفحة اللي السورة بتبدأ فيها
      juz: juzOf(n, 1),
    };
  }),
  juzs: metaJuz.map((j) => ({ n: Number(j.index), s: Number(j.sura), a: Number(j.aya), page: pageOf(Number(j.sura), Number(j.aya)) })),
  pages: metaPages.map((p) => ({ n: Number(p.index), s: Number(p.sura), a: Number(p.aya) })),
  sajdas: metaSajdas.map((d) => ({ s: Number(d.sura), a: Number(d.aya), type: d.type })),
};
writeJson(join(OUT, 'meta.json'), meta, true);

// 4.2 surah/NNN.json — النص العثماني كما هو
for (const s of uthmani) {
  writeJson(join(OUT, 'surah', `${pad3(s.n)}.json`), {
    copyright: QURAN_COPYRIGHT,
    n: s.n,
    name: s.name,
    bismillah: s.ayat[0].bismillah || null,
    ayat: s.ayat.map((a) => ({ n: a.n, text: a.text, page: pageOf(s.n, a.n), juz: juzOf(s.n, a.n) })),
  });
}

// 4.3 search-index.json — النص المبسط بعد التطبيع (للبحث بس)
writeJson(join(OUT, 'search-index.json'), {
  copyright: CLEAN_COPYRIGHT,
  ayat: clean.flatMap((s) => s.ayat.map((a) => ({ s: s.n, a: a.n, text: normalizeArabic(a.text) }))),
});

// 4.4 tafsir/NNN.json
for (const s of tafsir) {
  writeJson(join(OUT, 'tafsir', `${pad3(s.n)}.json`), {
    source: TAFSIR_SOURCE,
    n: s.n,
    ayat: s.ayat.map((a) => ({ n: a.n, text: a.text })),
  });
}

// ---------- 5. التأكد إن النص اتنقل حرف بحرف ----------
// بنقرا الملفات اللي اتكتبت تاني، ونقارن بصمة (SHA-256) النص كله
// بالنص الخام. لو حرف واحد اختلف، البصمة هتختلف.
const hash = (texts) => createHash('sha256').update(texts.join('\n')).digest('hex');
const rawTexts = uthmani.flatMap((s) => [s.ayat[0].bismillah || '', ...s.ayat.map((a) => a.text)]);
const writtenTexts = [];
for (let n = 1; n <= EXPECTED_SURAHS; n++) {
  const f = JSON.parse(readFileSync(join(OUT, 'surah', `${pad3(n)}.json`), 'utf8'));
  writtenTexts.push(f.bismillah || '', ...f.ayat.map((a) => a.text));
}
// وبصمة تانية مستقلة: كل قيم text و bismillah من الملف الخام مباشرة بـ regex مختلف
const directTexts = [...uthmaniXml.matchAll(/\stext="([^"]*)"(?:\s+bismillah="([^"]*)")?/g)];
const directJoined = directTexts.map((m) => m[1]).join('\n');
const writtenJoined = uthmani.flatMap((s) => s.ayat.map((a) => a.text)).join('\n');

const rawHash = hash(rawTexts);
const writtenHash = hash(writtenTexts);
check(rawHash === writtenHash, 'نص الآيات في ملفات surah/ مش مطابق للخام!');
check(directJoined === writtenJoined, 'النص المقروء مش مطابق لقيم text في الملف الخام!');

// ---------- 6. التقرير ----------
const ayahCount = uthmani.reduce((sum, s) => sum + s.ayat.length, 0);
console.log('');
console.log('أول وآخر آية في كل سورة (للمراجعة السريعة):');
console.log('─'.repeat(60));
for (const s of uthmani) {
  const first = s.ayat[0];
  const last = s.ayat[s.ayat.length - 1];
  console.log(`${pad3(s.n)} ${s.name} (${s.ayat.length})`);
  console.log(`   ${first.n}: ${first.text}`);
  if (s.ayat.length > 1) console.log(`   ${last.n}: ${last.text}`);
}
console.log('─'.repeat(60));
console.log(`السور: ${uthmani.length} | الآيات: ${ayahCount} | الصفحات: ${metaPages.length} | الأجزاء: ${metaJuz.length}`);
console.log(`بصمة النص العثماني (SHA-256): ${writtenHash}`);
for (const [n, name] of Object.entries(SURAH_NAME_FIXES)) {
  console.log(`تصليح اسم في meta.json: سورة ${n} «${metaSuras[n - 1].name}» ← «${name}»`);
}

if (errors.length) {
  console.error(`\n✗ فيه ${errors.length} مشكلة:`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('\n✓ كل الفحوصات عدّت: 114 سورة، 6236 آية، وعدد آيات كل سورة مطابق للـ metadata، والنص مطابق للخام حرف بحرف.');
