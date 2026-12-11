import { hasFinishDate as f } from '/home/user/askbuild/out/js/ask-redmyre-engine.js';
const cases=[['Expected to be completed by 15 December',true],['Expected to attend on Monday',false],['Works carried out by the contractor on Monday',false],
['The contractor is expected to attend on Monday.',false],['Repair expected to be completed by 15 December.',true],['Lift 2 out of service until 15/12',true],
['A/C will be back in service on Friday',true],['Works start Monday 9am, finish time to be confirmed',false],['Chiller maintenance',false],
['Service restored by tomorrow',true],['12월 15일 완료 예정',true],['월요일 작업 예정',false],['The contractor will attend on Monday to inspect the chiller.',false],['Works completed. Thanks.',false]];
let ok=0; for(const [t,e] of cases){const r=f(t); if(r===e) ok++; console.log(r===e?'PASS':'FAIL', e, t);} console.log(ok+'/'+cases.length);
