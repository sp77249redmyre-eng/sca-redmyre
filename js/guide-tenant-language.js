
const LANGS=[['en','EN','🇺🇸','English'],['ko','KO','🇰🇷','한국어'],['zh-CN','中','🇨🇳','中文 (简体)'],['zh-TW','中','🇹🇼','中文 (繁體)'],['ja','JA','🇯🇵','日本語'],['vi','VI','🇻🇳','Tiếng Việt'],['hi','HI','🇮🇳','हिन्दी'],['ar','AR','🇸🇦','العربية'],['es','ES','🇪🇸','Español'],['fr','FR','🇫🇷','Français'],['de','DE','🇩🇪','Deutsch'],['it','IT','🇮🇹','Italiano'],['pt','PT','🇵🇹','Português'],['ru','RU','🇷🇺','Русский'],['th','TH','🇹🇭','ไทย'],['id','ID','🇮🇩','Bahasa Indonesia']];
function googleTranslateElementInit(){new google.translate.TranslateElement({pageLanguage:'en',includedLanguages:LANGS.map(x=>x[0]).join(','),autoDisplay:false},'google_translate_element')}
function setCookie(n,v){document.cookie=n+'='+v+';path=/';}
function renderLang(){const s=localStorage.getItem('selectedLang')||'en';document.getElementById('langMenu').innerHTML=LANGS.map(x=>'<div onclick="chooseLang(\''+x[0]+'\',\''+x[1]+'\')">'+x[2]+'&nbsp; '+x[3]+'</div>').join('');document.getElementById('langLabel').textContent=(LANGS.find(x=>x[0]===s)||LANGS[0])[1]}
function chooseLang(c,l){setCookie('googtrans',c==='en'?'':'/en/'+c);localStorage.setItem('selectedLang',c);localStorage.setItem('selectedLangLabel',l);document.getElementById('langMenu').style.display='none';location.reload()}
function toggleLang(){const m=document.getElementById('langMenu');m.style.display=m.style.display==='block'?'none':'block'}
document.addEventListener('click',e=>{const s=document.querySelector('.lang');if(s&&!s.contains(e.target))document.getElementById('langMenu').style.display='none'});
function showPanel(id){
 const target=document.getElementById(id);
 if(!target||!target.classList.contains('guide-panel'))return false;
 document.querySelectorAll('.guide-content .guide-panel[id]').forEach(panel=>{
  const active=panel===target;
  panel.classList.toggle('hidden',!active);
  panel.style.setProperty('display',active?'block':'none','important');
  panel.setAttribute('aria-hidden',String(!active));
 });
 document.querySelectorAll('.guide-menu .menu-item[data-target]').forEach(item=>{
  item.classList.toggle('active',item.dataset.target===id);
 });
 window.scrollTo({top:0,behavior:'smooth'});
 return true;
}
window.showPanel=showPanel;
document.querySelectorAll('.menu-item').forEach(btn=>btn.addEventListener('click',()=>showPanel(btn.dataset.target)));

document.addEventListener('bms-guide-role-ready',()=>{
  const role=document.body.dataset.guideRole||'';
  if(role!=='observer')return;
  const title=document.querySelector('.guide-header h1');
  const menuTitle=document.querySelector('.guide-menu .menu-head h2');
  if(title)title.textContent='Observer Guide';
  if(menuTitle)menuTitle.textContent='Observer Menu';
  document.querySelectorAll('.role-pill').forEach(el=>el.textContent='OBSERVER');
  const quoteHeading=document.querySelector('#quotes .section-top h3');
  if(quoteHeading)quoteHeading.textContent='Review quotes and voting status.';
  const voteStep=[...document.querySelectorAll('#quotes .key-tutorial > .key-step')]
    .find(el=>el.querySelector('.key-step-title')?.textContent.includes('Record your vote'));
  if(voteStep)voteStep.remove();
  const acSteps=document.querySelector('#ac .ac-steps');
  if(acSteps)acSteps.innerHTML='<div class="observer-ac-note">Read the current setpoint and temperature range. Observer access is view-only.</div>';
});

renderLang();


/* Cost Guide: forward wheel input to the browser page even when the
   pointer is over a nested visual card or table in the guide. */
function forwardCostGuideWheelToPage(event) {
  if (event.ctrlKey || !event.deltaY) return;

  const target = event.target instanceof Element ? event.target : null;
  if (!target || !target.closest('.guide-content #cost')) return;

  const root = document.scrollingElement || document.documentElement;
  let delta = event.deltaY;

  if (event.deltaMode === 1) delta *= 16;
  else if (event.deltaMode === 2) delta *= window.innerHeight;

  if (!delta) return;

  event.preventDefault();
  root.scrollTop += delta;
}

document.addEventListener('wheel', forwardCostGuideWheelToPage, {
  capture: true,
  passive: false
});
