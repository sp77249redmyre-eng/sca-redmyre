import fs from 'fs';
import * as E from './out/js/ask-redmyre-engine.js';
const kb = JSON.parse(fs.readFileSync('./out/data/ask-redmyre.json','utf8'));
kb.intents = kb.intents.filter(i => i.mode !== 'skip');
const idx = E.buildIndex(kb);
const csv = fs.readFileSync('/mnt/project-files/question-bank/ask-redmyre-question-bank.csv','utf8').replace(/^﻿/,'');
const parse = l => { const o=[];let c='',q=false; for(const ch of l){ if(ch=='"'){q=!q;continue} if(ch==','&&!q){o.push(c);c='';continue} c+=ch } o.push(c); return o; };
const lines = csv.trim().split(/\r?\n/); const H = parse(lines[0]);
const rows = lines.slice(1).map(l => Object.fromEntries(parse(l).map((v,i)=>[H[i],v])));
const skip = new Set(['MLT-01','MLT-02','CTX-01','CTX-02']);
let m = {n:0,top1:0,high:0,highOk:0,mid:0,midTop3:0,low:0, emgN:0, emgHit:0, normN:0, normEmg:0};
const miss=[], emgMiss=[], fp=[], wrongHigh=[];
for (const r of rows) {
  const q = r.user_question;
  const em = E.detectEmergency(q);
  const res = E.matchIntents(idx, q, 3);
  const top = res[0];
  const b = top ? E.band(top.score) : 'low';
  const topIt = top && idx.byId.get(top.id);
  const emgShown = !!(em && !em.collapsed) || !!(topIt && topIt.emg && b !== 'low');
  const isEmg = r.emergency_priority !== 'Normal';
  if (isEmg) { m.emgN++; if (emgShown) m.emgHit++; else emgMiss.push(r.intent_id+' | '+q); }
  else { m.normN++; if (emgShown) { m.normEmg++; fp.push(r.intent_id+' | '+q+' -> '+(em?em.primary:topIt.emg)); } }
  m.all=(m.all||0)+1; if (top && top.id===r.intent_id) m.allTop=(m.allTop||0)+1; else if (skip.has(r.intent_id)) m.ctx=(m.ctx||0)+1;
  if (r.phrasing_type === 'seed' || skip.has(r.intent_id)) continue;
  m.n++;
  if (top && top.id === r.intent_id) m.top1++; else miss.push(`${r.intent_id} | ${q} -> ${top?top.id+' '+top.score:'none'}`);
  if (b==='high'){ m.high++; if(top.id===r.intent_id) m.highOk++; else wrongHigh.push(`${r.intent_id} | ${q} -> ${top.id} ${top.score}`);}
  else if (b==='mid'){ m.mid++; if(res.some(x=>x.id===r.intent_id)) m.midTop3++; }
  else m.low++;
}
const pct=(a,b)=>(100*a/b).toFixed(1)+'%';
console.log(`all ${m.all} bank questions: top-1 ${pct(m.allTop,m.all)} (seeds + variants; ${m.ctx} multi/context questions handled by split/context, not by one intent)`);
console.log(`variants tested (seeds excluded): ${m.n}`);
console.log(`top-1 correct: ${pct(m.top1,m.n)}`);
console.log(`high band: ${pct(m.high,m.n)} of questions, precision ${pct(m.highOk,m.high)}`);
console.log(`mid band: ${pct(m.mid,m.n)}, correct intent in suggestions ${pct(m.midTop3,m.mid)}`);
console.log(`low band (-> unknown + Request): ${pct(m.low,m.n)}`);
console.log(`emergency recall (High/Critical): ${m.emgHit}/${m.emgN} = ${pct(m.emgHit,m.emgN)}`);
console.log(`emergency card on normal questions: ${m.normEmg}/${m.normN} = ${pct(m.normEmg,m.normN)}`);
fs.writeFileSync('report-emgmiss.txt', emgMiss.join('\n')); fs.writeFileSync('report-fp.txt', fp.join('\n'));
fs.writeFileSync('report-wronghigh.txt', wrongHigh.join('\n')); fs.writeFileSync('report-miss.txt', miss.join('\n'));
