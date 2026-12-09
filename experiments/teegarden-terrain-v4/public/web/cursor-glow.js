// 마우스 포인터 빛 번짐 (2026-12-02 사용자 요청: 포인터가 티가 나게 주변에 빛이 퍼지며 따라다니게)
// 게임(index.html)과 접속 화면(web/prologue-access.html)이 같이 쓴다. 의존성 없음.
//  · 파란 빛이 포인터에 바로 붙어 다닌다
//  · 누를 수 있는 곳 위에서는 더 밝고 크게, 누르면 크림빛 물결이 한 번 퍼진다
//  · 터치 화면에서는 끄고, '동작 줄이기' 설정이면 물결을 끈다
(() => {
  if (window.__cursorGlow || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  window.__cursorGlow = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = `
.cg-glow,.cg-core,.cg-ring{position:fixed;left:0;top:0;pointer-events:none;z-index:2147483646;border-radius:50%;opacity:0;transition:opacity .12s;will-change:transform}
.cg-glow{width:64px;height:64px;margin:-32px 0 0 -32px;mix-blend-mode:screen;
  background:radial-gradient(circle,rgba(115,168,255,.38) 0%,rgba(61,139,255,.2) 26%,rgba(30,110,255,.08) 50%,transparent 70%);
  transition:opacity .25s,width .25s,height .25s,margin .25s}
.cg-core{width:22px;height:22px;margin:-11px 0 0 -11px;mix-blend-mode:screen;
  background:radial-gradient(circle,rgba(209,230,255,.55) 0%,rgba(115,168,255,.28) 38%,transparent 72%)}
.cg-on .cg-glow,.cg-on .cg-core{opacity:1}
.cg-hot .cg-glow{width:84px;height:84px;margin:-42px 0 0 -42px;
  background:radial-gradient(circle,rgba(143,193,255,.5) 0%,rgba(61,139,255,.27) 28%,rgba(30,110,255,.1) 54%,transparent 72%)}
.cg-hot .cg-core{background:radial-gradient(circle,rgba(242,235,219,.65) 0%,rgba(143,193,255,.35) 40%,transparent 74%)}
.cg-ring{width:16px;height:16px;margin:-8px 0 0 -8px;border:1.5px solid rgba(242,235,219,.95);box-shadow:0 0 12px rgba(61,139,255,.9),inset 0 0 8px rgba(61,139,255,.6);
  animation:cg-ring .55s ease-out forwards}
@keyframes cg-ring{0%{opacity:1;transform:var(--p) scale(1)}100%{opacity:0;transform:var(--p) scale(3)}}`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const box = document.documentElement;
  const glow = document.createElement('div'); glow.className = 'cg-glow';
  const core = document.createElement('div'); core.className = 'cg-core';
  const mount = () => document.body.append(glow, core);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);

  const HOT = '[data-hot],button:not(:disabled),a[href],[role="button"],summary,label,select,input,.tab,.hb-hex,.hb-node,[onclick],[tabindex]:not([tabindex="-1"])';
  // 2026-12-02 수정: 빛이 포인터에 바로 붙어 다닌다 (늦게 따라오던 꼬리 없앰).
  // 게임 위에 접속 화면(iframe)이 겹쳐 있어, 포인터가 iframe 으로 넘어가면 바깥 빛이 그 자리에 멈춰 '찍혀' 보였다.
  // → iframe 위나 창 밖으로 나가면 바로 숨긴다 (iframe 안에서는 그 안의 빛이 대신 나온다).
  let x = -500, y = -500, raf = 0;
  const put = (el, px, py) => { el.style.transform = `translate3d(${px}px,${py}px,0)`; };
  const hide = () => box.classList.remove('cg-on', 'cg-hot');
  function draw() { raf = 0; put(glow, x, y); put(core, x, y); }
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    if (e.target?.tagName === 'IFRAME') { hide(); return; }
    x = e.clientX; y = e.clientY;
    box.classList.add('cg-on');
    box.classList.toggle('cg-hot', !!e.target.closest?.(HOT));
    if (!raf) raf = requestAnimationFrame(draw);
  }, { passive: true });
  document.addEventListener('mouseout', e => { if (!e.relatedTarget || e.relatedTarget.tagName === 'IFRAME') hide(); });
  document.addEventListener('mouseleave', hide);
  addEventListener('blur', hide);
  document.addEventListener('visibilitychange', hide);
  addEventListener('pointerdown', e => {
    if (reduced || e.pointerType !== 'mouse') return;
    const ring = document.createElement('div'); ring.className = 'cg-ring';
    ring.style.setProperty('--p', `translate3d(${e.clientX}px,${e.clientY}px,0)`);
    document.body.append(ring);
    ring.addEventListener('animationend', () => ring.remove());
  }, { passive: true });
})();
