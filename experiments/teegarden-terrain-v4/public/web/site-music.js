(() => {
  const button = document.getElementById('site-music');
  const label = button.querySelector('span:last-child');
  const audio = document.getElementById('site-track');
  const preference = 'tidelocked.site.music';
  const position = 'tidelocked.site.music.time';
  let enabled = true;
  audio.volume = 0.35;
  function restore() {
    try {
      enabled = localStorage.getItem(preference) !== 'off';
      const time = Number(sessionStorage.getItem(position));
      if (time > 0 && Number.isFinite(time)) {
        const seek = () => { if (time < audio.duration) audio.currentTime = time; };
        if (audio.readyState >= 1) seek();
        else audio.addEventListener('loadedmetadata', seek, { once: true });
      }
    } catch { /* 저장소가 제한된 브라우저에서도 재생 가능 */ }
  }
  function display(playing) {
    button.setAttribute('aria-pressed', String(playing));
    label.textContent = playing ? 'BGM ON' : 'BGM OFF';
  }
  function sync() {
    if (!enabled || document.hidden || document.documentElement.classList.contains('arc-lock')) {
      audio.pause();
    } else if (audio.paused) {
      audio.play().catch(() => { if (audio.paused) display(false); });
    }
  }
  audio.addEventListener('playing', () => display(true));
  audio.addEventListener('pause', () => display(false));
  audio.addEventListener('error', () => display(false));
  button.addEventListener('click', () => {
    enabled = button.getAttribute('aria-pressed') !== 'true';
    try { localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch {}
    sync();
  });
  // 자동 재생이 차단되면 사용자 입력 시 다시 시도한다.
  for (const type of ['click', 'keydown', 'touchend']) {
    document.addEventListener(type, event => {
      if (enabled && audio.paused && !button.contains(event.target)) sync();
    }, true);
  }
  window.addEventListener('pagehide', () => {
    try { sessionStorage.setItem(position, String(audio.currentTime)); } catch {}
    audio.pause();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) { restore(); sync(); }
  });
  document.addEventListener('visibilitychange', sync);
  let inArchive = false;
  new MutationObserver(() => {
    const locked = document.documentElement.classList.contains('arc-lock');
    if (locked !== inArchive) { inArchive = locked; sync(); }
  }).observe(document.documentElement, { attributes:true, attributeFilter:['class'] });
  restore();
  sync();
})();
