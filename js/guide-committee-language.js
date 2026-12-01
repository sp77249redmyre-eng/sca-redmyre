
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


function removeDuplicateGuideMenuTitle(){
 document.querySelectorAll('.guide-main aside.guide-menu .menu-head').forEach(node=>node.remove());
}
removeDuplicateGuideMenuTitle();
document.addEventListener('DOMContentLoaded',removeDuplicateGuideMenuTitle);
document.addEventListener('bms-guide-role-ready',removeDuplicateGuideMenuTitle);

document.addEventListener('bms-guide-role-ready',()=>{
  removeDuplicateGuideMenuTitle();
  if(document.body.dataset.guideRole!=='observer')return;
  const title=document.querySelector('.guide-header h1');
  if(title)title.textContent='Observer Guide';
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


/* Quote guide tabs and vendor comparison — static guide demo only. */
document.querySelectorAll("[data-qguide-tab]").forEach(button=>{
  button.addEventListener("click",()=>{
    const selected=button.dataset.qguideTab;
    document.querySelectorAll("[data-qguide-tab]").forEach(tab=>{
      const active=tab===button;
      tab.classList.toggle("active",active);
      tab.setAttribute("aria-selected",String(active));
    });
    document.querySelectorAll("[data-qguide-pane]").forEach(pane=>{
      pane.hidden=pane.dataset.qguidePane!==selected;
    });
  });
});
document.querySelectorAll("[data-qguide-vendor]").forEach(button=>{
  button.addEventListener("click",()=>{
    document.querySelectorAll("[data-qguide-vendor]").forEach(card=>{
      const active=card===button;
      card.classList.toggle("selected",active);
      const tick=card.querySelector(".qguide-vendor-check");
      const hint=card.querySelector(".qguide-vendor-info small");
      if(tick)tick.textContent=active?"✓":"○";
      if(hint)hint.textContent=active?"Selected vendor":"Select to compare";
    });
    const name=document.getElementById("qguideVendorName");
    const amount=document.getElementById("qguideVendorAmount");
    if(name)name.textContent=button.dataset.qguideVendor;
    if(amount)amount.textContent=button.dataset.qguideAmount;
  });
});

renderLang();

/* Three expanded quote details for side-by-side guide comparison. */

document.querySelectorAll("[data-qguide-tab]").forEach(button=>button.addEventListener("click",()=>{
 const selected=button.dataset.qguideTab;
 document.querySelectorAll("[data-qguide-tab]").forEach(tab=>{const active=tab===button;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active))});
 document.querySelectorAll("[data-qguide-pane]").forEach(pane=>{pane.hidden=pane.dataset.qguidePane!==selected});
}));
document.querySelectorAll("[data-qguide-vendor]").forEach(card=>card.addEventListener("click",()=>{
 document.querySelectorAll("[data-qguide-vendor]").forEach(other=>{const active=other===card;other.classList.toggle("selected",active);const mark=other.querySelector(".qguide-selected-mark"),tag=other.querySelector(".qguide-vendor-tag");if(mark)mark.textContent=active?"✓":"○";if(tag)tag.textContent=active?"SELECTED FOR VOTING":"COMPARE OFFER"});
}));


/* Quote Approvals guide demo: the SELECT VENDOR and View Details controls are illustrative only. */
document.querySelectorAll("#quotes .qg-quote-vendor").forEach(card=>{
 const selectButton=card.querySelector(".qg-select-vendor");
 const detailsButton=card.querySelector(".qg-view-details");
 if(selectButton){
  selectButton.addEventListener("click",event=>{
   event.stopPropagation();
   if(selectButton.disabled)return;
   document.querySelectorAll("#quotes .qg-quote-vendor").forEach(other=>{
    const selected=other===card;
    other.classList.toggle("selected",selected);
    const tag=other.querySelector(".qg-vendor-selected");
    const button=other.querySelector(".qg-select-vendor");
    if(tag)tag.hidden=!selected;
    if(button){
     button.classList.toggle("is-selected",selected);
     button.textContent=selected?"✓ SELECTED":"SELECT VENDOR";
     button.disabled=selected;
     button.setAttribute("aria-pressed",String(selected));
    }
   });
  });
 }
 if(detailsButton){
  detailsButton.addEventListener("click",event=>{
   event.stopPropagation();
   const details=document.getElementById(detailsButton.getAttribute("aria-controls"));
   if(!details)return;
   const opened=details.hidden;
   details.hidden=!opened;
   detailsButton.setAttribute("aria-expanded",String(opened));
   detailsButton.textContent=opened?"Hide Details":"View Details";
  });
 }
});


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
