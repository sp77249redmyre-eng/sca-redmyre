// TEST MOCK ONLY (never shipped)
if(new URLSearchParams(location.search).get('kbfail')==='1'){const f=window.fetch;window.fetch=(u,...a)=>String(u).includes('/data/')?Promise.reject(new Error('kb down')):f(u,...a);}
async function insertSidebar(){const h=await (await fetch('/components/sidebar.html')).text();document.getElementById('sidebarPlaceholder').outerHTML=h;}
const P=new URLSearchParams(location.search); const role=P.get('role')||'tenant'; const dberr=P.get('dberr')==='1'; const unitObs=P.get('unitobs')==='1';
const ROLE_PAGES={tenant:'announcements,complaints,emergency,guide-resident,guide-tenant,hvac,parking,works'.split(','),
 owner:'announcements,complaints,emergency,guide-owner,guide-resident,hvac,parking,service-reports,works'.split(','),
 committee:'announcements,complaints,cost-dashboard,emergency,guide-committee,guide-resident,hvac,parking,quotes,reports,service-reports,works'.split(','),
 observer:'announcements,complaints,cost-dashboard,emergency,guide-committee,guide-resident,hvac,parking,quotes,reports,service-reports,works'.split(',')};
const sample={
 announcements:[{id:1,title:'Parking Notice & Visitor QR Code',content:'<p>No visitor parking inside Redmyre House. Alternative: Strathfield Plaza Car Park, 3 hours free.</p>',category:'reminder',created_at:'2026-12-01T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:true},
 {id:2,title:'Lift Servicing Notice',content:'<p>Lift 2 will be serviced on 15 December from 9am to 12pm.</p>',category:'reminder',created_at:'2026-11-20T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:false}],
 complaints:[{id:9,title:'Corridor light broken on Level 3',category:'common',status:'inprog',created_at:'2026-12-05T00:00:00Z'}],
};
{const a=P.get('ann');if(a==='acdate')sample.announcements.push({id:3,title:'Air conditioning repair',content:'<p>The A/C contractor is repairing the chiller. Repair expected to be completed by 15 December.</p>',category:'works',created_at:'2026-12-08T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:false});
if(a==='acattend')sample.announcements.push({id:5,title:'Air conditioning repair',content:'<p>The contractor is expected to attend on Monday.</p>',category:'works',created_at:'2026-12-08T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:false});
if(a==='acby')sample.announcements.push({id:6,title:'Air conditioning repair',content:'<p>Works carried out by the contractor on Monday.</p>',category:'works',created_at:'2026-12-08T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:false});
if(a==='acsched')sample.announcements.push({id:4,title:'Air conditioning repair',content:'<p>The A/C contractor will attend on Monday to inspect the chiller.</p>',category:'works',created_at:'2026-12-08T00:00:00Z',archived:false,scheduled_at:null,push_sent:true,pinned:false});}
window.__calls=[];
function qb(t){window.__calls.push('from:'+t);const o={select(c){window.__calls.push('select:'+t+':'+c);return o},eq(){return o},not(){return o},or(){return o},order(){return o},limit(){return o},
 insert(){window.__calls.push('WRITE:'+t);return o},update(){window.__calls.push('WRITE:'+t);return o},delete(){window.__calls.push('WRITE:'+t);return o},
 then(r){ if(dberr) return r({data:null,error:{message:'network'}}); if(t==='sidebar_permissions') r({data:(ROLE_PAGES[role]||[]).map(page=>({page})),error:null}); else r({data:sample[t]||[],error:null,count:(sample[t]||[]).length}); }};return o;}
const rpc=(n)=>{window.__calls.push('rpc:'+n);return Promise.resolve({data:[{service:'Lift',company:'Kone (sample)',phone:'1300 000 111'},{service:'Building Manager After Hours',company:'SCA Facility Management',phone:'1300 785 007'},{service:'Plumbing',company:'X',phone:'1'}],error:null});};
export async function initLayout(){ if(P.get('layoutfail')==='1') return null;await insertSidebar();return {supabase:{from:qb,rpc},user:{id:'u1'},profile:{},role,name:'Test',isUnitAssignedObserver:unitObs};}
