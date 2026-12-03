// Contact form: validates and thanks the visitor.
import { $, sound } from '../core/common.js';

export function initApplyForm(form) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const status = $('#formStatus');
    let ok = true;
    ['name', 'email'].forEach((n) => {
      const input = form.elements[n];
      const valid = input.value.trim() && (n !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value));
      input.classList.toggle('is-invalid', !valid);
      if (!valid) ok = false;
    });
    if (!ok) { status.textContent = 'Please add your name and a valid email.'; status.style.color = '#e0503a'; return; }
    // TODO: connect to your form backend (Netlify Forms, Formspree, or your CRM).
    status.style.color = '';
    status.textContent = `Thanks, ${form.elements.name.value.trim().split(' ')[0]}. Your story is in. We'll reply within 2 working days.`;
    sound.activate();
    form.reset();
  });
}
