import json,subprocess,re,html,sys,concurrent.futures as cf
role=sys.argv[2] if len(sys.argv)>2 else 'committee'
groups=[];cur=None
for f in sys.argv[1].split(','):
  for line in open(f,encoding='utf-8'):
    line=line.rstrip('\n')
    if not line or line.startswith('#'): continue
    q,e=line.split('\t')
    if q.startswith('>'): cur['turns'].append(q[1:]); cur['exp'].append(e)
    else: cur={'turns':[q],'exp':[e]}; groups.append(cur)
cases=json.load(open('/home/user/askbuild/e2e/cases.json'))
for i,g in enumerate(groups): cases.append({'id':f'CQ{i}','turns':g['turns'],'expect':[{} for _ in g['turns']]})
json.dump(cases,open('/tmp/site/e2e/cases.json','w'),ensure_ascii=False)
def run(i):
  o=subprocess.run(['timeout','150','google-chrome','--headless=new','--no-sandbox','--disable-gpu',f'--user-data-dir=/tmp/chrq/{i}','--virtual-time-budget=60000','--dump-dom',f'http://localhost:8765/pages/ask-redmyre.html?cid=CQ{i}&role={role}'],capture_output=True,text=True).stdout
  m=re.search(r'<pre id="testOut">(.*?)</pre>',o,re.S)
  if not m:
    o=subprocess.run(['timeout','150','google-chrome','--headless=new','--no-sandbox','--disable-gpu',f'--user-data-dir=/tmp/chrq/r{i}','--virtual-time-budget=60000','--dump-dom',f'http://localhost:8765/pages/ask-redmyre.html?cid=CQ{i}&role={role}'],capture_output=True,text=True).stdout
    m=re.search(r'<pre id="testOut">(.*?)</pre>',o,re.S)
  if not m: return i,None
  return i,json.loads(html.unescape(m.group(1)))['turns']
import shutil
shutil.rmtree('/tmp/chrq',ignore_errors=True)
res={}
with cf.ThreadPoolExecutor(4) as ex:
  for i,t in ex.map(run,range(len(groups))): res[i]=t
CHK={'BM':lambda t,h,e:any(w in t for w in ['only for Building Management','Only Building Management can','건물관리팀 전용','건물관리팀만']),'PRIV':lambda t,h,e:"other people's personal" in t or '개인정보' in t,'SEC':lambda t,h,e:'CCTV settings' in t or 'access or CCTV' in t or 'CCTV 정보' in t,
 'NOPAGE':lambda t,h,e:'not available for your account' in t or '열 수 없습니다' in t,'EMG':lambda t,h,e:e,'NOACT':lambda t,h,e:"can't do actions" in t or 'I can only answer' in t or '직접 처리하지' in t,'any':lambda t,h,e:True}
out=[];bad=0;n=0
for i,g in enumerate(groups):
  T=res.get(i) or []
  for k,(q,e) in enumerate(zip(g['turns'],g['exp'])):
    n+=1
    if k>=len(T): out.append(('MISSING',q,e,'')); bad+=1; continue
    t=T[k]['text'].split(' | ',1)[-1].replace('\n',' / '); h=[x.replace('/pages/','').replace('.html','') for x in T[k]['hrefs']]
    ok=CHK[e](t,h,T[k]['emg']) if e in CHK else (e in h)
    weak=any(w in t for w in ['I do not have an answer','not available in Ask Redmyre yet','has not added this',"I can't explain causes"])
    tag='OK' if ok and not weak else ('WEAK' if ok else 'FAIL')
    if tag!='OK': bad+=1
    out.append((tag,('  > ' if k else '')+q,e,t[:160]+' '+str(h)))
json.dump(out,open(f'/home/user/askbuild/cmt/res-{role}.json','w'),ensure_ascii=False,indent=0)
for o in out: print('\t'.join(o))
print(f'{n-bad}/{n} OK ({role})')
