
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
  if(document.body.dataset.guideRole!=='observer')return;
  const title=document.querySelector('.guide-header h1');
  const menuTitle=document.querySelector('.guide-menu .menu-head h2');
  if(title)title.textContent='Observer Guide';
  if(menuTitle)menuTitle.textContent='Observer Menu';
  document.querySelectorAll('.role-pill').forEach(el=>el.textContent='OBSERVER');

  const purpose=document.querySelector('#quotes .quote-purpose');
  if(purpose)purpose.textContent='Review contractor quotes, attached documents and committee voting status. Observer access is view-only.';
  const voteTitle=document.querySelector('#quotes .quote-vote-box:first-child .quote-workspace-title');
  if(voteTitle)voteTitle.innerHTML='VOTING PERMISSIONS <small>VIEW ONLY</small>';
  const voteActions=document.querySelector('#quotes .quote-vote-actions');
  if(voteActions)voteActions.remove();
  const voteHint=document.querySelector('#quotes .quote-change-hint');
  if(voteHint)voteHint.textContent='Committee members record votes here. Observers can review the result only.';
  const acPurpose=document.querySelector('#ac .hero p');
  if(acPurpose)acPurpose.textContent='View the selected unit and current temperature setting. Requests are not available to Observers.';
  document.querySelectorAll('#ac .ac-quick-steps').forEach(el=>el.remove());
});



const serviceGuideTabs={
 overview:{
  description:"Overview — see the building service groups and open their records.",
  eyebrow:"OVERVIEW",title:"Service categories",
  cards:[
   ["Lift","Lift 1 and Lift 2 service records, including maintenance and callouts."],
   ["HVAC","Cooling tower, water treatment and Legionella service records."],
   ["Fire","Monthly and 6-monthly fire inspection records."],
   ["Garage","Roller Shutter and Sectional Door service records."]
  ]
 },
 lift:{
  description:"Lift — review the service history for Lift 1 and Lift 2.",
  eyebrow:"LIFT",title:"Lift service activity",
  cards:[
   ["Lift 1 and Lift 2","Choose the lift to review its service records."],
   ["Service types","Review planned maintenance, callouts, repairs and investigations."],
   ["Service matrix","Use the year and monthly matrix to review completed work, issues, critical events and investigations."]
  ]
 },
 hvac:{
  description:"HVAC — review cooling tower, water treatment and Legionella service records.",
  eyebrow:"HVAC",title:"HVAC service records",
  cards:[
   ["Cooling tower","Review the cooling tower service and inspection records."],
   ["Water treatment","Review water treatment service records."],
   ["Legionella","Review Legionella-related service records and reports."]
  ]
 },
 fire:{
  description:"Fire — review monthly and 6-monthly fire inspection records.",
  eyebrow:"FIRE",title:"Fire service records",
  cards:[
   ["Monthly checks","Review the monthly fire inspection record."],
   ["6-monthly checks","Review the 6-monthly inspection record."],
   ["Attachments","Open the report to review the uploaded service documents."]
  ]
 },
 garage:{
  description:"Garage — review Roller Shutter and Sectional Door service records.",
  eyebrow:"GARAGE",title:"Garage service records",
  cards:[
   ["Roller Shutter","Review service records for the roller shutter."],
   ["Sectional Door","Review service records for the sectional garage door."]
  ]
 }
};
function renderServiceGuideTab(selected){
 const config=serviceGuideTabs[selected]||serviceGuideTabs.overview;
 const description=document.getElementById("serviceGuideTabDescription");
 const content=document.getElementById("serviceGuideTabContent");
 if(description){description.textContent=config.description;description.dataset.serviceTab=selected;}
 if(content){
  content.innerHTML='<div class="service-guide-detail-head"><div><span>'+config.eyebrow+'</span><strong>'+config.title+'</strong></div><p>'+config.description+'</p></div><div class="service-guide-detail-grid">'+
   config.cards.map(card=>'<div class="service-guide-detail-card '+selected+'"><b>'+card[0]+'</b><span>'+card[1]+'</span></div>').join('')+
   '</div>';
 }
}
document.querySelectorAll('[data-guide-service-tab]').forEach(button=>{
 button.addEventListener('click',()=>{
  const selected=button.dataset.guideServiceTab;
  document.querySelectorAll('[data-guide-service-tab]').forEach(tab=>{
   const active=tab===button;
   tab.classList.toggle('active',active);
   tab.setAttribute('aria-selected',String(active));
  });
  renderServiceGuideTab(selected);
 });
});
renderServiceGuideTab("overview");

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
