import { PLANET } from './planets/index.js';

// 육각 훈장: 엔딩의 '얻은 칭호'와 업적 도감이 같은 그림을 쓴다. 가운데 표시만 다르다
const MARKS = {
  star: 'M20 14L22.6 19.6L28.5 20.2L24 24.2L25.3 30L20 27L14.7 30L16 24.2L11.5 20.2L17.4 19.6Z',
  bad: 'M18 13H22V24H18ZM18 27H22V31H18Z',
  good: 'M18 14H22V20H28V24H22V30H18V24H12V20H18Z',
};
export const medal = mark => `<span class="eb-medal" aria-hidden="true"><svg viewBox="0 0 40 44"><path d="M20 2L37 12V32L20 42L3 32V12Z"/><path d="M20 9L31 15.5V28.5L20 35L9 28.5V15.5Z"/>${mark ? `<path d="${MARKS[mark]}"/>` : ''}</svg></span>`;

function read(key) {
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
  catch { return new Set(); }
}

export function setupBook(root, earned, preview) {
  const key = PLANET.storage.endings + '.badges.v1';
  const collected = read(key);
  const entries = Object.entries(PLANET.story.badges);
  if (PLANET.story.hidden) entries.push(['EX', PLANET.story.hidden.badge]);
  for (const [id, badge] of entries) if (earned.includes(badge)) collected.add(id);
  let temporary = false;
  if (!preview) try { localStorage.setItem(key, JSON.stringify([...collected])); }
  catch { temporary = true; }
  const seen = read(PLANET.storage.events);
  const events = kind => PLANET.eventData.events.filter(e=>e.kind===kind)
    .map(e=>[seen.has(e.id),e.name,e.text]);
  const groups = [entries.map(([id,[title,why]])=>[collected.has(id),title,why]),events('bad'),events('good')];
  const dialog = document.createElement('dialog');
  dialog.className='ending-book';
  dialog.setAttribute('aria-label','업적 도감');
  dialog.innerHTML='<div class="el-win"><div class="el-bar"><i></i><i></i><i></i><span></span><button class="el-close" aria-label="닫기">×</button></div><div class="el-tabs"></div><p aria-live="polite"></p><div class="book-grid"></div></div>';
  dialog.querySelector('.el-bar span').textContent=PLANET.name+' · 업적 도감';
  root.append(dialog);
  const grid=dialog.querySelector('.book-grid');
  const tabs=['업적','부정적 이벤트','긍정적 이벤트'].map((label,index)=>{
    const tab=document.createElement('button');
    tab.className='el-tab';
    tab.textContent=label;
    dialog.querySelector('.el-tabs').append(tab);
    tab.onclick=()=>{
      tabs.forEach(t=>{t.classList.toggle('on',t===tab);t.setAttribute('aria-pressed',String(t===tab));});
      const list=groups[index];
      dialog.querySelector('p').textContent=label+'  '+list.filter(([got])=>got).length+' / '+list.length+'  ·  '+(temporary?'저장 불가 · 이번 판만 표시':'이 브라우저에 기록');
      grid.replaceChildren();
      for (const [got,title,why] of list) {
        const card=document.createElement(got?'button':'div');
        card.className='book-card '+(got?'earned '+['book-badge','book-bad','book-good'][index]:'locked');
        card.innerHTML=medal(got&&['star','bad','good'][index]);
        if (got) {
          // 평소엔 제목만. 마우스를 올리거나 키보드로 고르면 CSS 가, 터치하면 open 이 설명을 편다 (한 번에 하나)
          const detail=document.createElement('span'), name=document.createElement('b'), fold=document.createElement('span'), text=document.createElement('small');
          card.type='button';
          detail.className='book-text'; fold.className='book-why';
          name.textContent=title; text.textContent=why;
          fold.append(text);detail.append(name,fold);card.append(detail);
          card.onclick=()=>{
            const open=!card.classList.contains('open');
            grid.querySelector('.open')?.classList.remove('open');
            card.classList.toggle('open',open);
          };
          card.onpointerleave=e=>{if(e.pointerType==='mouse')card.classList.remove('open');};
        } else { card.setAttribute('role','img');card.setAttribute('aria-label','미해금'); }
        grid.append(card);
      }
      grid.scrollTop=0;
    };
    return tab;
  });
  root.querySelector('#book-open').onclick=()=>{tabs[0].click();dialog.showModal();};
  dialog.querySelector('.el-close').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
}
