(async()=>{
 const P=new URLSearchParams(location.search); const cid=P.get('cid'); if(!cid) return;
 const cases=await (await fetch('/e2e/cases.json')).json(); const c=cases.find(x=>x.id===cid);
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(let i=0;i<50 && !document.getElementById('arGreeting');i++) await wait(100);
 const askQ=async q=>{const i=document.getElementById('arInput');i.value=q;document.getElementById('arForm').requestSubmit();await wait(150);for(let k=0;k<40&&document.getElementById('arSend').disabled;k++)await wait(50);await wait(100);};
 if(c.turns){const chat=document.getElementById('arChat');const T=[];for(const q of c.turns){const b=chat.children.length;if(q==='@click'){const bs=[...document.querySelectorAll('.ar-suggest button')];bs[bs.length-(bs.length?bs.length:1)]&&0;const last=[...document.querySelectorAll('.ar-suggest')].pop();last.querySelector('button').click();await wait(150);for(let k=0;k<40&&document.getElementById('arSend').disabled;k++)await wait(50);await wait(100);}else await askQ(q);const ns=[...chat.children].slice(b);T.push({text:ns.map(n=>n.innerText).join(' | '),emg:ns.some(n=>n.classList.contains('ar-emg')),hrefs:ns.flatMap(n=>[...n.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')))});}
  const pre=document.createElement('pre');pre.id='testOut';pre.textContent=JSON.stringify({id:c.id,turns:T,text:T.map(t=>t.text).join(' || '),emg:[],mini:false,hrefs:[],calls:window.__calls,imgs:0,html:''});document.body.appendChild(pre);return;}
 if(c.prev){await askQ(c.prev);}
 const chat=document.getElementById('arChat'); const before=chat.children.length;
 await askQ(c.q);
 const nodes=[...chat.children].slice(before);
 const out={id:c.id,html:nodes.map(n=>n.outerHTML).join(''),text:nodes.map(n=>n.innerText).join(' | '),
  emg:nodes.filter(n=>n.classList.contains('ar-emg')).map(n=>n.innerText.slice(0,80)),
  mini:nodes.some(n=>n.classList.contains('ar-emg-mini')),
  hrefs:nodes.flatMap(n=>[...n.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'))),
  calls:window.__calls, langHidden:document.querySelector(".ar-lang")?.style.display==="none", ph:document.getElementById("arInput").placeholder, imgs:chat.querySelectorAll('img').length};
 const pre=document.createElement('pre');pre.id='testOut';pre.textContent=JSON.stringify(out);document.body.appendChild(pre);
})();
