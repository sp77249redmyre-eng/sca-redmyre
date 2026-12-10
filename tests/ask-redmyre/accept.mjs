import fs from 'fs'; import * as E from '../../js/ask-redmyre-engine.js';
const kb=JSON.parse(fs.readFileSync('../../data/ask-redmyre.json','utf8')); kb.intents=kb.intents.filter(i=>i.mode!=='skip');
const idx=E.buildIndex(kb); const by=idx.byId;
const sig=i=>i.mode+'|'+(i.live||'')+'|'+(i.en||'')+'|'+i.links.map(l=>l.page).sort().join(',');
const same=(a,b)=>a===b||sig(by.get(a))===sig(by.get(b))||(by.get(a).mode==='refuse'&&by.get(b).mode==='refuse');
let n=0,acc=0,sugg=0,lowSafe=0,bad=[];
for (const l of fs.readFileSync(process.argv[2],'utf8').trim().split('\n')) { const [exp,q]=l.split('\t'); n++;
 const r=E.matchIntents(idx,q,3); const t=r[0]; const b=t?E.band(t.score):'low';
 if(b==='high'){ if(same(exp,t.id)) acc++; else bad.push(`${exp} | ${q} -> ${t.id}`);}
 else if(b==='mid'){ if(r.some(x=>same(exp,x.id))) sugg++; else bad.push(`${exp} | ${q} -> mid ${r.map(x=>x.id)}`);}
 else { const m=by.get(exp).mode; if(['noinfo','oos'].includes(m)) lowSafe++; else bad.push(`${exp} | ${q} -> low`);}
}
console.log(`${process.argv[2]}: ${n} questions | right or equivalent answer ${acc} | right option in suggestions ${sugg} | correctly 'not found' ${lowSafe} | wrong ${n-acc-sugg-lowSafe}`);
console.log(bad.join('\n'));
