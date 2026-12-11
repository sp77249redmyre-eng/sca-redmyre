import * as E from '../../js/ask-redmyre-engine.js';
import fs from 'fs';
const ix=E.buildIndex(JSON.parse(fs.readFileSync(new URL('../../data/ask-redmyre.json', import.meta.url))));
let ok=0,n=0;const bad=[];
for(const line of fs.readFileSync(process.argv[2],'utf8').split('\n')){ if(!line.trim())continue; const [t,exp]=line.split('\t'); n++;
 const fr=E.stripFrustration(t); const q=fr.text.replace(/^[\s,.!?~]+/,''); const st=q?E.smallTalk(q):'sorry';
 let got=st; if(!st){const r=E.resolveTurn(ix,q,[]); got=(r.res&&r.res[0])?r.res[0].id+(E.band(r.res[0].score)==='high'?'':'(' + E.band(r.res[0].score)+')'):'LOW'; if(fr.frustrated) got='sorryline+'+got;}
 const pass = exp.startsWith('!') ? !String(got).includes(exp.slice(1)) : String(got).replace('sorryline+','')===exp;
 if(pass) ok++; else bad.push(t+' | expect '+exp+' | got '+got);
}
console.log(ok+'/'+n); console.log(bad.join('\n'));
