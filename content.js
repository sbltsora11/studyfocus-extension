(() => {
  const selector = 'div.w-full.font-title';

  function hideOffer() {
    if (!location.pathname.replace(/\/+$/, '').endsWith('/pomodoro')) return;

    for (const element of document.querySelectorAll(selector)) {
      const text = element.textContent.replace(/\s+/g, ' ').trim();
      if (/offer ends/i.test(text) && /life\s*time plan/i.test(text)) {
        element.style.setProperty('display', 'none', 'important');
      }
    }
  }

  new MutationObserver(hideOffer).observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  window.addEventListener('popstate', hideOffer);
  hideOffer();
})();
