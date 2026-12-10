#!/bin/bash
out=/home/user/askbuild/e2e/results.jsonl; : > $out
python3 -c "
import json
for c in json.load(open('/home/user/askbuild/e2e/cases.json')):
  q='cid='+c['id']+'&role='+c.get('role','tenant')+('&unitobs=1' if c.get('unitobs') else '')+('&dberr=1' if c.get('dberr') else '')+('&kbfail=1' if c.get('kbfail') else '')+('&ann='+c['ann'] if c.get('ann') else '')
  print(q)" | while read q; do
  timeout 70 google-chrome --headless=new --no-sandbox --disable-gpu --virtual-time-budget=40000 --dump-dom "http://localhost:8765/pages/ask-redmyre.html?$q" 2>/dev/null | python3 -c "
import sys,re,html
s=sys.stdin.read(); m=re.search(r'<pre id=\"testOut\">(.*?)</pre>',s,re.S)
print(html.unescape(m.group(1)) if m else '{\"id\":\"MISSING $q\"}')" >> $out
done
wc -l $out
