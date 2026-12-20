// ===================================================
// صفحة «عن الموقع»: الإهداء والمصادر
// أسماء الشيوخ بتيجي من reciters.js عشان تفضل مطابقة للمشغل
// ===================================================

import '../layout.js';
import { RECITERS } from '../reciters.js';
import { escapeHtml } from '../utils.js';

document.getElementById('reciter-names').innerHTML = RECITERS
  .map((r) => `<li>${escapeHtml(r.name)}</li>`)
  .join('');
