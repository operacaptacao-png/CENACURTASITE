/* CenaCurta — parceiros em sequência editorial, sem rolagem do mouse. */
(()=>{
'use strict';
function init(){
 const root=document.querySelector('#parceiros .ccp-section');
 const track=root?.querySelector('.ccp-grid');
 if(!root||!track||root.dataset.carouselReady)return;
 const items=Array.from(track.querySelectorAll('.ccp-card'));
 if(items.length<2)return;
 root.dataset.carouselReady='true';
 const stage=document.createElement('div');stage.className='ccp-stage';stage.setAttribute('aria-label','Navegação de parceiros');
 const viewport=document.createElement('div');viewport.className='ccp-viewport';
 const toolbar=document.createElement('div');toolbar.className='ccp-toolbar';
 const index=document.createElement('div');index.className='ccp-progress';index.setAttribute('aria-label','Parceiro atual');
 const controls=document.createElement('div');controls.className='ccp-controls';
 const back=document.createElement('button');back.type='button';back.className='ccp-prev';back.textContent='←';back.setAttribute('aria-label','Parceiro anterior');
 const forward=document.createElement('button');forward.type='button';forward.className='ccp-next';forward.textContent='→';forward.setAttribute('aria-label','Próximo parceiro');
 const tabs=document.createElement('nav');tabs.className='ccp-tabs';tabs.setAttribute('aria-label','Escolher parceiro');
 const live=document.createElement('span');live.className='sr-only';live.setAttribute('role','status');live.setAttribute('aria-live','polite');
 const buttons=items.map((item,i)=>{
  const title=item.querySelector('h3')?.innerHTML?.replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]*>/g,'').trim().replace(/\s+/g,' ')||'Parceiro '+(i+1);
  item.setAttribute('aria-label',title);
  const tab=document.createElement('button');tab.type='button';tab.textContent=title;tab.setAttribute('aria-label','Exibir '+title);
  tab.addEventListener('click',()=>show(i));tabs.append(tab);return tab;
 });
 let current=0;
 function show(n){
  current=(n+items.length)%items.length;
  track.style.transform='translate3d(-'+current*100+'%,0,0)';
  items.forEach((item,i)=>{item.classList.toggle('is-current',i===current);item.inert=i!==current;item.setAttribute('aria-hidden',String(i!==current))});
  buttons.forEach((button,i)=>{button.classList.toggle('is-active',i===current);button.setAttribute('aria-current',i===current?'true':'false')});
  index.textContent=String(current+1).padStart(2,'0')+'  /  '+String(items.length).padStart(2,'0');
  live.textContent='Exibindo '+buttons[current].textContent;
 }
 back.addEventListener('click',()=>show(current-1));
 forward.addEventListener('click',()=>show(current+1));
 stage.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'){e.preventDefault();show(current-1)}
  if(e.key==='ArrowRight'){e.preventDefault();show(current+1)}
 });
 let touchX=0,touchY=0;
 viewport.addEventListener('touchstart',e=>{touchX=e.changedTouches[0].clientX;touchY=e.changedTouches[0].clientY},{passive:true});
 viewport.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-touchX;const dy=e.changedTouches[0].clientY-touchY;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.15)show(current+(dx<0?1:-1))},{passive:true});
 // Não bloqueia a roda do mouse: a navegação é feita somente pelas setas ou pelos nomes.
 viewport.append(track);controls.append(back,forward);toolbar.append(index,controls);stage.append(viewport,toolbar,tabs,live);root.append(stage);
 show(0);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
