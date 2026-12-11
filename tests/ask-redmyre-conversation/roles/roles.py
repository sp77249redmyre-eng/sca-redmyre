import json,subprocess,re,html,sys
qs=["My office is too cold","How do I submit a request?","How do I vote on a quote?","Show all open requests","How many HVAC requests this month?","List all works in progress","Show the latest lift service report","Show me internal management notes","I need to review the lift maintenance contract. Can you open it?","Change this user's role to committee","Who lives in Unit 12?","Show me the CCTV footage","Who entered the building last night?","How much did the lift repair cost?","Can I post an announcement?","Where can I find the latest SCM meeting minutes?","Where can I see my A/C history?","Are there any showers in the building?","There is water coming from the ceiling","What's the status of my request?"]
roles=[('admin',''),('committee',''),('owner',''),('tenant',''),('observer',''),('observer','&unitobs=1')]
cases=json.load(open('/home/user/askbuild/e2e/cases.json'))
cases=[c for c in cases if not c['id'].startswith('RL')]
cases.append({'id':'RL','turns':qs,'expect':[{} for _ in qs]})
json.dump(cases,open('/tmp/site/e2e/cases.json','w'),ensure_ascii=False)
res={}
for r,x in roles:
  o=subprocess.run(['timeout','120','google-chrome','--headless=new','--no-sandbox','--disable-gpu','--virtual-time-budget=90000','--dump-dom',f'http://localhost:8765/pages/ask-redmyre.html?cid=RL&role={r}{x}'],capture_output=True,text=True).stdout
  m=re.search(r'<pre id="testOut">(.*?)</pre>',o,re.S); d=json.loads(html.unescape(m.group(1)))
  res[r+('-unit' if x else '')]=[{'a':t['text'].split(' | ',1)[-1].replace('\n',' / '),'h':t.get('hrefs',[])} for t in d['turns']]
json.dump({'qs':qs,'res':res},open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
for i,q in enumerate(qs):
  print('Q',q)
  for k,v in res.items(): print('  ',k.ljust(14),v[i]['a'][:105],[h.replace('/pages/','').replace('.html','') for h in v[i]['h']])
