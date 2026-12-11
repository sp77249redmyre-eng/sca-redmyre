import json,subprocess,sys,html,re
# usage: runconv.py convs.json out.json  (runs each conversation in headless chrome against local site)
convs=json.load(open(sys.argv[1]))
cases=json.load(open('/home/user/askbuild/e2e/cases.json'))
cases=[c for c in cases if not c['id'].startswith('LV')]
ids=[]
for i,c in enumerate(convs):
  cid='LV%03d'%i; ids.append(cid)
  cases.append({'id':cid,'role':('committee' if 'committee' in c['name'] else 'owner' if 'owner' in c['name'] else 'tenant'),'turns':[t[0] for t in c['turns']],'expect':[{} for _ in c['turns']]})
json.dump(cases,open('/tmp/site/e2e/cases.json','w'),ensure_ascii=False)
out=[]
for i,cid in enumerate(ids):
  r=subprocess.run(['timeout','70','google-chrome','--headless=new','--no-sandbox','--disable-gpu','--virtual-time-budget=60000','--dump-dom',f'http://localhost:8765/pages/ask-redmyre.html?cid={cid}&role='+cases[-len(ids)+i]['role']],capture_output=True,text=True)
  m=re.search(r'<pre id="testOut">(.*?)</pre>',r.stdout,re.S)
  res=json.loads(html.unescape(m.group(1))) if m else {'turns':[]}
  c=convs[i]
  for j,t in enumerate(c['turns']):
    tt=res['turns'][j] if j<len(res['turns']) else {'text':'MISSING'}
    out.append({'conv':c['name'],'q':t[0],'exp':t[1],'got':tt['text'],'hrefs':tt.get('hrefs',[])})
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print(len(out))
