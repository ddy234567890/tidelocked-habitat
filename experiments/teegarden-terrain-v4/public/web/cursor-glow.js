// 마우스 포인터 빛 번짐 (2026-12-02 사용자 요청: 포인터가 티가 나게 주변에 빛이 퍼지며 따라다니게)
// 게임(index.html)과 접속 화면(web/prologue-access.html)이 같이 쓴다. 의존성 없음.
//  · 파란 빛 덩어리가 포인터를 살짝 늦게 따라온다 (눌러서 끌 때 꼬리처럼)
//  · 누를 수 있는 곳 위에서는 더 밝고 크게, 누르면 크림빛 물결이 한 번 퍼진다
//  · 터치 화면에서는 끄고, '동작 줄이기' 설정이면 늦게 따라오기 · 물결을 끈다
(() => {
  if (window.__cursorGlow || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  window.__cursorGlow = true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = `
.cg-glow,.cg-core,.cg-ring{position:fixed;left:0;top:0;pointer-events:none;z-index:2147483646;border-radius:50%;opacity:0;transition:opacity .25s}
.cg-glow{width:150px;height:150px;margin:-75px 0 0 -75px;mix-blend-mode:screen;
  background:radial-gradient(circle,rgba(115,168,255,.38) 0%,rgba(61,139,255,.2) 26%,rgba(30,110,255,.08) 50%,transparent 70%);
  transition:opacity .25s,width .25s,height .25s,margin .25s}
.cg-core{width:34px;height:34px;margin:-17px 0 0 -17px;mix-blend-mode:screen;
  background:radial-gradient(circle,rgba(209,230,255,.55) 0%,rgba(115,168,255,.28) 38%,transparent 72%)}
.cg-on .cg-glow,.cg-on .cg-core{opacity:1}
.cg-hot .cg-glow{width:200px;height:200px;margin:-100px 0 0 -100px;
  background:radial-gradient(circle,rgba(143,193,255,.5) 0%,rgba(61,139,255,.27) 28%,rgba(30,110,255,.1) 54%,transparent 72%)}
.cg-hot .cg-core{background:radial-gradient(circle,rgba(242,235,219,.65) 0%,rgba(143,193,255,.35) 40%,transparent 74%)}
.cg-ring{width:16px;height:16px;margin:-8px 0 0 -8px;border:1.5px solid rgba(242,235,219,.95);box-shadow:0 0 12px rgba(61,139,255,.9),inset 0 0 8px rgba(61,139,255,.6);
  animation:cg-ring .55s ease-out forwards}
@keyframes cg-ring{0%{opacity:1;transform:var(--p) scale(1)}100%{opacity:0;transform:var(--p) scale(5)}}`;
  const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  const box = document.documentElement;
  const glow = document.createElement('div'); glow.className = 'cg-glow';
  const core = document.createElement('div'); core.className = 'cg-core';
  const mount = () => document.body.append(glow, core);
  document.body ? mount() : addEventListener('DOMContentLoaded', mount);

  const HOT = 'button:not(:disabled),a[href],[role="button"],summary,label,select,input,.tab,.hb-hex,.hb-node,[onclick],[tabindex]:not([tabindex="-1"])';
  let x = -500, y = -500, gx = x, gy = y, raf = 0;
  const put = (el, px, py) => { el.style.transform = `translate3d(${px}px,${py}px,0)`; };
  function tick() {
    const k = reduced ? 1 : 0.22;          // 빛 덩어리는 조금 늦게 따라온다
    gx += (x - gx) * k; gy += (y - gy) * k;
    put(glow, gx, gy); put(core, x, y);
    raf = Math.abs(x - gx) + Math.abs(y - gy) > 0.3 ? requestAnimationFrame(tick) : 0;
  }
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    box.classList.add('cg-on');
    box.classList.toggle('cg-hot', !!e.target.closest?.(HOT));
    if (!raf) raf = requestAnimationFrame(tick);
  }, { passive: true });
  document.addEventListener('pointerleave', () => box.classList.remove('cg-on'));
  addEventListener('blur', () => box.classList.remove('cg-on'));
  addEventListener('pointerdown', e => {
    if (reduced || e.pointerType !== 'mouse') return;
    const ring = document.createElement('div'); ring.className = 'cg-ring';
    ring.style.setProperty('--p', `translate3d(${e.clientX}px,${e.clientY}px,0)`);
    document.body.append(ring);
    ring.addEventListener('animationend', () => ring.remove());
  }, { passive: true });
})();
