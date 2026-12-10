import fs from 'fs'; import * as E from '../../js/ask-redmyre-engine.js';
const kb=JSON.parse(fs.readFileSync('../../data/ask-redmyre.json','utf8')); kb.intents=kb.intents.filter(i=>i.mode!=='skip');
const idx=E.buildIndex(kb);
const csv=fs.readFileSync('./ask-redmyre-question-bank.csv','utf8').replace(/^﻿/,'').trim().split(/\r?\n/).slice(1);
let n=0,full=0,parts=0,ans=0; const ex=[];
for (const l of csv){ const id=l.split(',')[0]; if(!/^MLT/.test(id)) continue; const q=l.split(',').slice(2,-8).join(',').replace(/^"|"$/g,'');
 n++; const sp=E.splitQuestions(q); let ok=0; for(const p of sp.parts){parts++; const r=E.matchIntents(idx,p,3); if(r[0]&&E.band(r[0].score)!=='low'){ans++;ok++;}}
 if(sp.parts.length>1 && ok===sp.parts.length) full++; else ex.push(q+' -> '+JSON.stringify(sp.parts));}
console.log(`multi-question rows ${n}: split into 2+ parts and every part answered ${full}; parts answered ${ans}/${parts}`); console.log(ex.slice(0,8).join('\n'));
