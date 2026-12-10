/* NeuroTrade public pages: links from config.js, mobile menu, contact form. */
(() => {
  const L = (window.TRADEVANTA_CONFIG && window.TRADEVANTA_CONFIG.links) || {};
  const names = { telegram: 'Telegram', whatsapp: 'WhatsApp', x: 'X', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok' };
  const active = Object.keys(names).filter(k => L[k]);
  document.querySelectorAll('[data-socials]').forEach(box => {
    box.innerHTML = '';
    active.forEach(k => { const a = document.createElement('a'); a.href = L[k]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = names[k]; if (box.tagName === 'UL') { const li = document.createElement('li'); li.appendChild(a); box.appendChild(li); } else box.appendChild(a); });
    const col = box.closest('[data-socials-col]'); if (col) col.hidden = !active.length;
  });
  document.querySelectorAll('[data-social-empty]').forEach(el => { el.hidden = active.length > 0; });
  document.querySelectorAll('[data-social-has]').forEach(el => { el.hidden = !active.length; });
  const menu = document.getElementById('menuBtn'), nav = document.getElementById('mainNav');
  if (menu && nav) menu.addEventListener('click', () => { const o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o ? 'true' : 'false'); });
  const form = document.getElementById('contactForm');
  if (form) {
    const note = document.getElementById('contactNote');
    if (!L.contactEmail) { form.querySelector('button[type=submit]').disabled = true; if (note) note.hidden = false; }
    form.addEventListener('submit', e => {
      e.preventDefault(); if (!L.contactEmail) return;
      const f = new FormData(form);
      const body = `${f.get('message')}\n\n— ${f.get('name')} (${f.get('email')})`;
      window.location.href = `mailto:${L.contactEmail}?subject=${encodeURIComponent('[NeuroTrade] ' + f.get('topic'))}&body=${encodeURIComponent(body)}`;
    });
  }
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
})();
