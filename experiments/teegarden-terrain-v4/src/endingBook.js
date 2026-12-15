import { PLANET } from './planets/index.js';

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
        const card=document.createElement('div');
        card.className='book-card '+(got?'earned':'locked');
        const icon=document.createElement('i');
        icon.textContent=got?['★','!','+'][index]:'';
        icon.setAttribute('aria-hidden','true');
        card.append(icon);
        if (got) {
          const detail=document.createElement('div'), name=document.createElement('b'), text=document.createElement('small');
          name.textContent=title; text.textContent=why;
          detail.append(name,text);card.append(detail);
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
