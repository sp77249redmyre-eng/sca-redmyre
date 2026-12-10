import re
import json
cases={c['id']:c for c in json.load(open('cases.json'))}
res=[json.loads(l) for l in open('results.jsonl')]
fails=[];writes=0
for r in res:
    c=cases.get(r['id'])
    if not c: fails.append((r['id'],'missing')); continue
    t=r['text']; e=' '.join(r['emg']); errs=[]
    if 'emg' in c and c['emg'].lower() not in e.lower(): errs.append(f"emg want {c['emg']} got {r['emg']}")
    if c.get('noemg') and r['emg']: errs.append(f"unexpected emg {r['emg']}")
    if c.get('mini') and not r['mini']: errs.append('no mini')
    for h in c.get('has',[]):
        if h.lower() not in t.lower(): errs.append(f"missing '{h}'")
    for h in c.get('hasnot',[]):
        if h.lower() in t.lower(): errs.append(f"should not contain '{h}'")
    for h in c.get('href',[]):
        if not any(f'/pages/{h}.html'==x for x in r['hrefs']): errs.append(f"no href {h} in {r['hrefs']}")
    for h in c.get('nohref',[]):
        if any(f'/pages/{h}.html'==x for x in r['hrefs']): errs.append(f"unexpected href {h}")
    if c.get('hidden') and c['q'][:10] in t: errs.append('sensitive text shown')
    for w in c.get('nosugg',[]):
        if w.lower() in ' '.join(re.findall(r'<button[^>]*>(.*?)</button>',r['html'])).lower(): errs.append('restricted suggestion '+w)
    if c.get('noimg') and r['imgs']: errs.append('img injected')
    if any(x.startswith('WRITE') for x in r['calls']): errs.append('WRITE CALL'); writes+=1
    bad_calls=[x for x in r['calls'] if x.startswith('from:') and x[5:] not in ('announcements','complaints','sidebar_permissions')]+[x for x in r['calls'] if x.startswith('rpc:')]
    if bad_calls: errs.append(f'unapproved access {bad_calls}')
    if errs: fails.append((r['id'],c['q'],errs,t[:300]))
print(f"{len(res)-len(fails)}/{len(res)} passed, write calls: {writes}")
for f in fails: print(f)
