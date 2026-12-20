// ===================================================
// الوضع الليلي وحجم الخط
// الملف ده سكريبت عادي (مش module) ولازم يتحط في <head>
// قبل style.css، عشان الوضع يتطبق قبل ما الصفحة تظهر
// (من غير ما الصفحة تنور أبيض لحظة وبعدين تغمق).
//
//   <script src="js/theme.js"></script>
//
// لما الوضع أو الخط يتغير بيتبعت حدث themechange / fontsizechange على document.
//
// القيم المحفوظة على جهاز الزائر (localStorage):
//   theme    : "light" | "dark" | "system"  (الافتراضي: system = زي الجهاز)
//   fontSize : "1" … "5"                    (الافتراضي: 3)
// ===================================================
(function () {
  var root = document.documentElement;
  var THEMES = ['light', 'dark', 'system'];

  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* التخزين مقفول: نكمل من غير حفظ */ }
  }

  // «زي الجهاز» = نشيل الخاصية، والـ CSS بيتبع إعداد الجهاز لوحده
  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
  }

  function applyFontSize(size) {
    var n = parseInt(size, 10);
    root.setAttribute('data-font-size', n >= 1 && n <= 5 ? String(n) : '3');
  }

  // الوضع الفعلي اللي ظاهر دلوقتي (عشان أيقونة الزرار)
  function isDark() {
    var t = root.getAttribute('data-theme');
    if (t) return t === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  applyTheme(read('theme'));
  applyFontSize(read('fontSize'));

  // متاح لباقي الكود (صفحة الإعدادات وزرار الوضع الليلي)
  window.Theme = {
    get: function () { var t = read('theme'); return THEMES.indexOf(t) >= 0 ? t : 'system'; },
    set: function (theme) {
      if (THEMES.indexOf(theme) < 0) return;
      write('theme', theme);
      applyTheme(theme);
      document.dispatchEvent(new Event('themechange'));
    },
    // زرار الوضع الليلي: بيقلب بين فاتح وغامق
    toggle: function () { this.set(isDark() ? 'light' : 'dark'); },
    isDark: isDark,
    getFontSize: function () { return parseInt(root.getAttribute('data-font-size'), 10); },
    setFontSize: function (size) {
      applyFontSize(size);
      write('fontSize', root.getAttribute('data-font-size'));
      document.dispatchEvent(new Event('fontsizechange'));
    }
  };
})();
