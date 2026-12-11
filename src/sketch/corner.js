/* The sketch pages' shared corner (see corner.css): adds the fullscreen button to the page's
   .crumb when the crumb asks for one, and keeps its label and <body class="fs-on"> in step with
   the browser's fullscreen state, so a page can lay its dome out differently while it fills the
   screen. Esc leaves fullscreen, as it does everywhere. */
(function () {
  const crumb = document.querySelector('.crumb');
  if (!crumb) return;
  const target = crumb.dataset.fs, own = crumb.dataset.fsButton;
  if (target === undefined && !own) return;

  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const enter = () => {
    if (own) { const b = document.querySelector(own); if (b) b.click(); return; }
    const el = target ? document.querySelector(target) : document.documentElement;
    if (!el) return;
    if (target) el.classList.add('fs-host');
    try {
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' })
        : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
  };
  const leave = () => {
    try {
      const p = document.exitFullscreen ? document.exitFullscreen()
        : document.webkitExitFullscreen && document.webkitExitFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
  };

  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'fs';
  b.textContent = 'fullscreen';
  b.title = target ? 'Put the dome on the whole screen (Esc to leave)' : 'Fullscreen (Esc to leave)';
  b.addEventListener('click', () => { if (fsEl()) leave(); else enter(); });
  crumb.appendChild(b);

  const sync = () => {
    const on = !!fsEl();
    b.textContent = on ? 'exit fullscreen' : 'fullscreen';
    document.body.classList.toggle('fs-on', on);
    // the layouts that size from the window or an observer get a nudge either way
    window.dispatchEvent(new Event('resize'));
  };
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
})();
