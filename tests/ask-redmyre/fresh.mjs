import fs from 'fs'; import * as E from '../../js/ask-redmyre-engine.js';
const kb=JSON.parse(fs.readFileSync('../../data/ask-redmyre.json','utf8')); kb.intents=kb.intents.filter(i=>i.mode!=='skip');
const idx=E.buildIndex(kb); let ok=0,high=0,highOk=0,sug=0,n=0; const bad=[];
for (const l of fs.readFileSync(process.argv[2]||'fresh.tsv','utf8').trim().split('\n')) { const [exp,q]=l.split('\t'); n++;
  const r=E.matchIntents(idx,q,3); const t=r[0]; const b=t?E.band(t.score):'low';
  if(t&&t.id===exp) ok++; if(b==='high'){high++; if(t.id===exp) highOk++; else bad.push(`WRONG-HIGH ${exp} | ${q} -> ${t.id} ${t.score}`);}
  else if(b==='mid'){ if(r.some(x=>x.id===exp)) sug++; else bad.push(`MID-MISS ${exp} | ${q} -> ${r.map(x=>x.id+' '+x.score).join(', ')}`);}
  else bad.push(`LOW ${exp} | ${q} -> ${t?t.id+' '+t.score:'none'}`);
}
console.log(`fresh questions: ${n}, top-1 ${ok}, high ${high} (correct ${highOk}), mid with right suggestion ${sug}`); console.log(bad.join('\n'));
