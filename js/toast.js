// ===================================================
// رسالة صغيرة بتظهر تحت وتختفي لوحدها
// بتستخدم <div id="toast"> لو موجود في الصفحة، ولو مش موجود بتعمله
// ===================================================

let timer;

export function showToast(message, ms = 2400) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.hidden = true; }, ms);
}
