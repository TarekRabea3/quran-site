// ===================================================
// القراء — التلاوات من EveryAyah (https://everyayah.com)
// الصوت بيتشغل من عندهم مباشرة، ومش مرفوع على استضافتنا.
//
// folder    : اسم الفولدر عندهم بالظبط (اتأكدنا إن كلهم شغالين)
// bismillah : الملف اللي بيتشغل كبسملة قبل أول آية في السورة
//             (001001 = أول آية في الفاتحة). طارق سمعه مع كل القراء
//             وأكّد إنه مناسب.
// ===================================================

export const RECITERS = [
  { id: 'alafasy',   name: 'مشاري راشد العفاسي',          folder: 'Alafasy_128kbps',                bismillah: '001001' },
  { id: 'husary',    name: 'محمود خليل الحصري (مرتل)',     folder: 'Husary_128kbps',                 bismillah: '001001' },
  { id: 'basit',     name: 'عبد الباسط عبد الصمد (مرتل)',  folder: 'Abdul_Basit_Murattal_192kbps',   bismillah: '001001' },
  { id: 'minshawy',  name: 'محمد صديق المنشاوي (مرتل)',    folder: 'Minshawy_Murattal_128kbps',      bismillah: '001001' },
  { id: 'sudais',    name: 'عبد الرحمن السديس',            folder: 'Abdurrahmaan_As-Sudais_192kbps', bismillah: '001001' },
  { id: 'muaiqly',   name: 'ماهر المعيقلي',                folder: 'MaherAlMuaiqly128kbps',          bismillah: '001001' },
];

export const DEFAULT_RECITER = 'alafasy';

export function getReciterById(id) {
  return RECITERS.find((r) => r.id === id) || RECITERS.find((r) => r.id === DEFAULT_RECITER);
}

const pad3 = (n) => String(n).padStart(3, '0');

// رابط ملف الصوت: آية عادية، أو البسملة (a = 0)
export function audioUrl(reciter, s, a) {
  const file = a === 0 ? reciter.bismillah : `${pad3(s)}${pad3(a)}`;
  return `https://everyayah.com/data/${reciter.folder}/${file}.mp3`;
}
