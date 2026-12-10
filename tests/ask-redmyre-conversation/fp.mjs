import fs from 'fs';import * as E from './out/js/ask-redmyre-engine.js';
const kb=JSON.parse(fs.readFileSync('./out/data/ask-redmyre.json','utf8'));kb.intents=kb.intents.filter(i=>i.mode!=='skip');const idx=E.buildIndex(kb);
let n=0,diff=0;
for (const f of ['daily.txt','daily2.txt','daily3.txt','fresh.tsv','blind.tsv','blind3.tsv']) {
  const H=[];
  for (let q of fs.readFileSync(f,'utf8').trim().split('\n')) {
    q=q.includes('\t')?q.split('\t')[1]:q; if(!q) continue;
    if (E.smallTalk(q)) continue;
    const {parts}=E.splitQuestions(q);
    for (const p of parts){ n++;
      const a=E.matchIntents(idx,p,1)[0]; const r=E.resolveTurn(idx,p,H);
      const rid=r.why?'WHY':r.clarify?'CLARIFY':r.sameDays?'SAME':(r.res[0]&&r.res[0].id);
      if ((a&&a.id)!==rid) { diff++; console.log(f,'|',p,'| alone',a&&a.id,'-> ctx',rid,'| prev',H.slice(-1)[0]?.intent); }
      if (rid && !['WHY','CLARIFY','SAME'].includes(rid) && E.band(r.res[0].score)!=='low') { H.push({q:r.keep||p,intent:rid}); while(H.length>2)H.shift(); }
    }
  }
}
console.log('parts',n,'changed by context',diff);
