import fs from 'fs';
const E = await import(process.argv[2]);
const kb = JSON.parse(fs.readFileSync(process.argv[3],'utf8')); kb.intents = kb.intents.filter(i=>i.mode!=='skip');
const idx = E.buildIndex(kb); const H=[];
for (const q of fs.readFileSync(process.argv[4],'utf8').trim().split('\n')) {
  if (q.startsWith('#')) { H.length=0; console.log(q); continue; }
  const em=E.detectEmergency(q) || (E.contextEmergency && E.contextEmergency(idx,q,H)); let out=[];
  if (em && !em.collapsed) out.push('[EMERGENCY '+em.primary+']');
  const st=!em && E.smallTalk ? E.smallTalk(q) : null;
  if (st) { console.log('Q:',q,'\n   ->','smalltalk',st); continue; }
  const {parts}=E.splitQuestions(q); let last=null, lastQ=q;
  for (const p of parts) {
    let r;
    if (E.resolveTurn) r=E.resolveTurn(idx,p,H); else { const qq=E.withContext(p,H); r={res:E.matchIntents(idx,qq,3),q:qq}; }
    if (r.why) { out.push('WHY('+r.it.id+')'); last=r.it.id; lastQ=H.slice(-1)[0]?.q; continue; }
    if (r.clarify) { out.push('ASK-WHICH'); continue; }
    if (r.sameDays) { out.push('SAME-DAYS('+r.it.id+')'); last=r.it.id; lastQ=H.slice(-1)[0]?.q; continue; }
    const top=r.res[0]; let b=top?E.band(top.score):'low';
    if (b==='low') { out.push('LOW'); continue; }
    const it=idx.byId.get(top.id);
    if (b==='high' && r.res[1] && top.score-r.res[1].score<0.04) b='mid';
    if (b==='mid') { out.push('SUGGEST '+r.res.map(x=>x.id).join(',')); continue; }
    let txt=it.en||it.mode;
    if (r.day && it.days) txt = r.day==='weekend' ? it.days.sat.en+' '+it.days.sun.en : it.days[r.day].en;
    out.push(it.id+": "+String(txt).slice(0,110)); last=it.id; lastQ=r.keep||p;
  }
  if (last) { H.push({q:lastQ,intent:last}); while(H.length>2)H.shift(); }
  if (process.env.DBG) console.log('   H:',JSON.stringify(H.slice(-1)));
  console.log('Q:',q,'\n   ->',out.join(' || '));
}
