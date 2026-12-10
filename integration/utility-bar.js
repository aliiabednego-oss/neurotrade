// Top bar: optional Telegram / WhatsApp links from config.js. They stay hidden until you add a link.
(() => {
  const links = (window.TRADEVANTA_CONFIG && window.TRADEVANTA_CONFIG.links) || {};
  [['.telegram-link', links.telegram], ['.whatsapp-link', links.whatsapp]].forEach(([sel, url]) => {
    const a = document.querySelector(sel);
    if (a && url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.hidden = false; }
  });
})();
