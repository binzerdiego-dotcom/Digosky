/* Kleine Bedien-Bausteine für alle Fenster. */

/* Schieberegler: gefüllten Teil der Spur einfärben (CSS-Variable --p) */
export function fillRange(el) {
  const p = ((+el.value - +el.min) / (+el.max - +el.min)) * 100;
  el.style.setProperty('--p', p + '%');
}
/* Alle Regler auf der Seite automatisch nachführen */
document.addEventListener('input', (e) => { if (e.target.type === 'range') fillRange(e.target); });

/* Sicherheitsabfrage ohne Browser-Dialog: Der Knopf zeigt beim ersten Drücken eine Rückfrage und führt
   die Aktion erst beim zweiten Drücken aus. Nach 3 s ohne zweites Drücken ist alles wie vorher. */
export function confirmTwice(btn, question, action) {
  if (btn.dataset.armed) {
    clearTimeout(+btn.dataset.armed);
    delete btn.dataset.armed;
    btn.classList.remove('armed');
    btn.innerHTML = btn.dataset.orig;
    action();
    return;
  }
  btn.dataset.orig = btn.innerHTML;
  btn.classList.add('armed');
  btn.textContent = question;
  btn.dataset.armed = String(setTimeout(() => {
    delete btn.dataset.armed;
    btn.classList.remove('armed');
    btn.innerHTML = btn.dataset.orig;
  }, 3000));
}
