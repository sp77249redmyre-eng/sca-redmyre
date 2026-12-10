# Ask Redmyre tests (review branch only, not for main)

Engine tests (Node 18+, run from this folder):
- `node test.mjs` — full question bank (3,898): intent accuracy, emergency recall, emergency false-alarm rate
- `node accept.mjs blind3.tsv` — unseen phrasing (written once, not tuned): right / suggested / wrong
- `node mlt.mjs` — multi-question splitting

Page tests (e2e): `e2e/cases.json` (77 cases) run in headless Chrome against the real page JS,
with `e2e/mock-layout.js` in place of `/js/layout.js` (sample data, records every DB call) and
`e2e/runner.js` injected into the page. `e2e/check.py` checks results (`e2e/results.jsonl` = last run: 77/77,
0 write calls, only announcements / complaints / sidebar_permissions read, 0 RPC).
