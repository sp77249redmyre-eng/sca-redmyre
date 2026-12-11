/* ============================================================
   Redmyre BMS — Ask Redmyre matching engine
   /js/ask-redmyre-engine.js

   No network, no storage, no external AI. Pure functions only:
   normalise → emergency rules → privacy block → split → intent match.
   Used by /js/ask-redmyre.js (browser) and by offline tests (Node).
   ============================================================ */

/* ── Synonyms: variant → canonical token ── */
const SYNONYMS = [
  [/\belevators?\b|\blifts\b|엘리베이터|엘베|승강기/g, ' lift 리프트 '],
  [/\ba\s*\/\s*c\b|\baircon\b|\baricon\b|\bairco(n|nd)?\b|\baircond\b|\bair\s*cond\b|\bcentral system\b|\bcooling\b|\bair\s*con(ditioning|ditioner)?\b|\bhvac\b|\bac\b|에어컨|냉방|난방|냉난방|공조/g, ' hvac 에어컨 '],
  [/\btemp\b|\btemperature\b|온도/g, ' temperature 온도 '],
  [/\bcar\s*park\s*gates?\b|\bcar\s*park\b|\bcarpark\b|\bbasement\b|\bgarage\b|주차장|지하주차/g, ' carpark 주차 '],
  [/\bparking\b|\bparkign\b|\bparkng\b|\bprking\b|\bpark\b|주차/g, ' parking 주차 '],
  [/\bfobs?\b|\bswipe\s*card\b|\baccess\s*card\b|\bkey\s*card\b|출입카드|카드키|출입증/g, ' fob 출입카드 '],
  [/\bannouncements?\b|\bnotices?\b|\bnotice\b|공지사항|공지|안내문/g, ' notice 공지 '],
  [/\brequests?\b|\bcomplaints?\b|\btickets?\b|민원|요청|문의/g, ' request 요청 '],
  [/\bbuilding\s*manager\b|\bbm\b|\bmanagement\b|관리사무소|관리실|관리팀|관리자/g, ' management 관리팀 '],
  [/\bstrata\s*manager\b|\bstrata\b|스트라타/g, ' strata 스트라타 '],
  [/\bloo\b|\btoilets?\b|\bbathrooms?\b|\brestrooms?\b|화장실/g, ' toilet 화장실 '],
  [/\brubbish\b|\bgarbage\b|\btrash\b|\bwaste\b|\bbins?\b|쓰레기|분리수거/g, ' rubbish 쓰레기 '],
  [/\boffice\b|\bsuite\b|\bunit\b|사무실|호실|유닛/g, ' unit 사무실 '],
  [/\bfreezing\b|\bchilly\b|\bcold\b|\bcolder\b|추워|춥|추운|썰렁|쌀쌀/g, ' cold 추워 '],
  [/\bboiling\b|\bstuffy\b|\bwarm\b|\bhot\b|\bhotter\b|\bwarmer\b|더워|덥|더운|후덥/g, ' hot 더워 '],
  [/\bblackout\b|\bpower\s*cut\b|\boutage\b|정전/g, ' power 정전 '],
  [/\bsign\s*out\b|\blog\s*off\b|\blogout\b|\blog\s*out\b|로그아웃/g, ' logout 로그아웃 '],
  [/\breply\b|\breplies\b|\brespond\b|\bresponds\b|\bresponse\b|\bhear back\b|답변|회신|답장/g, ' reply 답변 '],
  [/\bdirty\b|\bfilthy\b|\bmessy\b|\bunclean\b|더러|지저분/g, ' dirty 더러 '],
  [/\bloud\b|\bnoisy\b|\bnoise\b|시끄|소음|소리/g, ' noise 소음 '],
  [/\bclogged\b|\bblocked\b|\bblockage\b|막혔|막힘|막혀/g, ' blocked 막힘 '],
  [/\bby[\s-]?laws?\b|규약|관리규약|바이로/g, ' bylaw 규약 '],
  [/\brattl\w*|\bbuzz\w*|\bhumm\w*|\bsqueak\w*|\bgrind\w*|\bbang\w*/g, ' noise 소음 '],
  [/\bshak\w*|\bvibrat\w*|\btremor\w*|흔들|진동|울려요|울림/g, ' vibration 진동 '],
  [/\btaps?\b|\bfaucets?\b|수도꼭지|수전/g, ' tap 수도 '],
  [/물이?\s?안\s?내려가|역류/g, ' blocked 막힘 '],
  [/\bfor me\b|\bon my behalf\b|대신/g, ' forme 대신 '],
  [/\blodge\b|\braise\b|\bfile(?=\s+(a|an|my)\b)/g, ' submit '],
  [/\bpdfs?\b|\battachments?\b|\bfiles\b|\bfile\b|첨부파일|첨부|파일/g, ' file 파일 '],
  [/\bqoutes?\b|\bquotations?\b|\bquotes\b|견적서|견적/g, ' quote 견적 '],
  [/\baprove\b|\bapprov\w*/g, ' approve '],
  [/\bpick\b|\bchoose\b|\bchoosing\b|\bselect\w*|고르|골라|선택/g, ' select 선택 '],
  [/\bspent\b|\bspend\w*|\bexpenses?\b|\bexpenditure\b|지출/g, ' spend 지출 '],
  [/\bexcel\b|\bspreadsheets?\b|\bxlsx\b|엑셀/g, ' excel 엑셀 '],
  [/\bvoting\b|\bvoted\b|\bvotes\b|투표/g, ' vote 투표 '],
  [/\bworks\b|\bconstruction\b|\brenovations?\b|공사|리모델링|인테리어/g, ' works 공사 '],
];

const EN_STOP = new Set(('a an the is are am was were be been being to of in on at for from by with and or but if then so do does did ' +
  'i me my mine you your we our us it its this that these those there here what which who whom whose when where why how ' +
  'can could would should will shall may might must please pls plz any some about into up down out just now still also ' +
  'have has had get got ok okay hi hey thanks thank yes no not dont don t s ' +
  'they them their theyre he she his her him while yeah yep mate reckon really actually exactly just bit little').split(' '));

const KO_SUFFIX = /(에서|에게|으로|까지|부터|이랑|하고|이에요|예요|이요|해요|돼요|나요|가요|어요|아요|에요|는데|은데|인데|은|는|이|가|을|를|에|도|만|요|죠)$/;

const KO_PARTICLE = new Set(['에','이','가','을','를','은','는','도','만','요','의','와','과','로','좀','더','그','저','제','내','뭐','왜']);

/* Question words and endings: kept, but weighted low so topic words decide. */
const WEAK = new Set(['k:어떻','k:떻게','k:해요','k:어디','k:디예','k:디에','k:있어','k:어요','k:나요','k:언제','k:예요','k:인가','k:뭐예','k:돼요','k:되나','k:하나','k:할수','k:수있','k:있나','k:주세','k:세요','k:알려','k:려주','k:보여','k:여줘','k:혹시','k:저기','k:기요',
  'where','when','what','how','who','why','tell','show','need','want','know']);

export function normalise(text) {
  let s = String(text || '').normalize('NFKC').toLowerCase();
  s = s.replace(/[’']/g, '');
  s = s.replace(/[^a-z0-9가-힣\/\s]/g, ' ');
  for (const [re, rep] of SYNONYMS) s = s.replace(re, rep);
  return s.replace(/\s+/g, ' ').trim();
}

function stemEn(w) {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/* Tokens: English words (stemmed, no stop words) + Korean 2-character bigrams. */
export function tokens(text) {
  const out = new Set();
  for (const w of normalise(text).split(' ')) {
    if (!w) continue;
    if (/[가-힣]/.test(w)) {
      const k = w.replace(/[^가-힣]/g, '');
      const base = k.length > 2 ? k.replace(KO_SUFFIX, '') : k;
      if (base.length === 1 && !KO_PARTICLE.has(base)) out.add('k:' + base);
      for (let i = 0; i < base.length - 1; i++) out.add('k:' + base.slice(i, i + 2));
    } else if (w.length >= 2 && !EN_STOP.has(w)) {
      out.add(stemEn(w));
    } else if (/^\d+$/.test(w)) {
      out.add(w);
    }
  }
  return out;
}

export function detectLang(text) {
  return /[가-힣]/.test(String(text || '')) ? 'ko' : 'en';
}

/* ── Privacy block: never process passwords, card numbers or similar. ── */
export function detectSensitive(text) {
  const raw = String(text || '');
  const digits = raw.replace(/[\s-]/g, '');
  if (/\d{13,19}/.test(digits) && /(\d[\s-]?){13,19}/.test(raw)) return 'card';
  if (/(password|passcode|비밀번호|비번|pin\s*(number|code)?)\s*(is|:|=|은|는)\s*\S+/i.test(raw)) return 'password';
  if (/\b\d{3}\s?\d{3}\s?\d{3}\b/.test(raw) && /\b(tfn|tax file)\b/i.test(raw)) return 'tfn';
  return null;
}

/* ── Emergency rules (asymmetric: showing the card too often is acceptable). ── */
const EMG_RULES = [
  { type: 'fire',          re: /\bfire\b(?!\s*(door|exit|extinguisher|warden|safety|statement|inspection|brigade|department|service|services|station|drill|test|assembly|contractors?|technicians?|company|maintenance|reports?|equipment))|\bflames?\b|\bon fire\b|\bburning\b(?! smell)|불\s?났|불이\s?났|화재|불길|불꽃이 보|타고\s?있/ },
  { type: 'fire_alarm',    re: /fire\s*alarm\s*(is\s*)?(going|ringing|sounding|went)|alarm\s*(is\s*)?(going off|ringing|sounding)|화재\s?경보\s?(가\s?)?(울|울려)|경보\s?(가\s?)?울/ },
  { type: 'smoke',         re: /\bsmoke\b|\bsmoky\b|burning smell|smell of burning|something.{0,10}burning|연기|타는\s?냄새|탄\s?냄새/ },
  { type: 'gas',           re: /\bgas\b|가스/ },
  { type: 'medical',       re: /hit by a (car|vehicle)|치였|collaps|unconscious|not breathing|ambulance|heart attack|injur|bleeding|hurt\b|fainted|쓰러|의식|숨을?\s?안|구급차|다쳤|다친|피가|기절|응급/ },
  { type: 'threat',        re: /threat|weapon|knife|break[\s-]?in|broke into|intruder|attack|assault|robbery|stranger.{0,20}(threat|aggress|violent)|위협|흉기|칼|침입|강도|폭행|도둑/ },
  { type: 'lift_trapped',  re: /(trapped|stuck|locked)\s*(in|inside)\s*(the\s*)?lift|lift.{0,25}(trapped|stuck).{0,25}(inside|someone|person|people|me|with)|(someone|person|people|i m|im|i am).{0,20}(trapped|stuck).{0,15}lift|리프트.{0,10}갇|갇.{0,10}리프트|리프트.{0,15}(사람|안에).{0,10}(있|갇)|리프트.{0,6}멈.{0,10}(사람|안에|갇)/ },
  { type: 'lift_stuck',    re: /lift.{0,20}(stuck|stopped|stopp|between floors|not moving|won t move|wont move|broke down|broken down)|리프트.{0,10}(멈|안 움직|고장|층 사이)/ },
  { type: 'water_electric',re: /(water(?!\s?meters?\b)|leak|flood|wet).{0,40}(electric|switchboard|power point|powerpoint|socket|light|meter|board room|electrical room)|(electric|switchboard|socket|power point).{0,30}(water|wet|leak|flood)|(물|누수|침수|젖).{0,15}(전기|배전|콘센트|조명|전등)|(전기|배전|콘센트|전등).{0,15}(물|누수|침수|젖)/ },
  { type: 'water_heavy',   re: /burst|flood|pouring|gushing|overflow|water everywhere|ceiling.{0,15}(collaps|fall)|터졌|침수|넘쳐|콸콸|쏟아|물바다|물이\s?차/ },
  { type: 'water',         re: /\bleak|leaking|dripping|water.{0,20}(ceiling|coming|from|on the floor)|물이?\s?(새|떨어|샌|흘러)|누수|천장.{0,10}물/ },
  { type: 'sparks',        re: /spark|electrical smell|electric shock|smoke.{0,20}(switchboard|socket)|불꽃|스파크|감전|전기\s?타는/ },
  { type: 'power',         re: /power\s*(is\s*)?(out|cut|off)|blackout|no power|no electricity|outage(?!.{0,20}(planned|scheduled|notice))|정전|전기가?\s?(나갔|안 들어|끊겼)/ },
  { type: 'exit_blocked',  re: /(fire\s*door|fire\s*exit|exit|stair).{0,20}(blocked|locked|obstruct)|(blocking|blocked).{0,20}(exit|fire door|stair)|방화문.{0,10}(막|잠)|비상구.{0,10}(막|잠)|비상구를?\s?막/ },
  { type: 'exit_light',    re: /(exit|emergency)\s*(sign|light)s?.{0,25}(not|out|off|broken|fault|dead|dark|flicker)|(비상구?|emergency\s?구?)\s?(표시)?등|유도등/ },
  { type: 'car_accident',  re: /(car|vehicle).{0,20}(accident|crash|hit)|accident.{0,20}(car|carpark|parking)|hit by a car|(차|자동차|주차장).{0,15}(사고|박|치였|부딪)|사고\s?났/ },
];

/* Schedule / test wording: emergency card is collapsed for these (still visible as one line). */
const SCHEDULE_RE = /\b(test|testing|drill|inspection|schedule|scheduled|next|when|planned|notice|announcement)\b|점검|훈련|테스트|예정|언제|공지|일정|다음/;

/* Questions about whether the chat reported something: answer, do not show a card. */
const ASKED_REPORTED = /(did you|have you|did (someone|anyone|somebody|management)|has (someone|anyone|somebody)|has (it|this|that|the emergency|anyone|someone) been|was (it|this|that)|is (it|this|that)).{0,25}(call|report|contact|notif|told|tell)|신고\s?(했|됐|접수|된)|연락\s?(했|됐)|불렀/;
const HAPPENING_NOW = /\b(now|right now|help|urgent|hurry)\b|지금|도와|급해|살려/;

export function detectEmergency(text) {
  const s = normalise(text);
  if (ASKED_REPORTED.test(s) && !HAPPENING_NOW.test(s)) return null;
  const hits = EMG_RULES.filter(r => r.re.test(s)).map(r => r.type);
  if (!hits.length) return null;
  // Most specific first.
  const order = ['lift_trapped','medical','threat','fire_alarm','fire','gas','smoke','sparks','water_electric','car_accident','water_heavy','power','lift_stuck','exit_blocked','exit_light','water'];
  hits.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const scheduleOnly = SCHEDULE_RE.test(s) && ['fire','fire_alarm','power','lift_stuck','water'].includes(hits[0]) &&
    !/(now|right now|help|urgent|지금|도와|급해|살려)/.test(s);
  return { types: [...new Set(hits)], primary: hits[0], collapsed: scheduleOnly };
}

/* ── Multi-question split (max 3). ── */
export function splitQuestions(text) {
  const parts = String(text || '')
    .split(/[?？\n]+|[.!]\s+(?=[A-Za-z가-힣])|\s(?:and also|also|그리고|그리고요|또)\s|,?\s+and\s+(?=(?:how|where|when|what|is|are|can|who|why|do|does)\b)|,\s*(?=(?:how|where|when|what|is|can|who|why|do)\b)/i)
    .map(p => p.trim().replace(/^(hi|hello|hey|안녕하세요|안녕|저기요|혹시)[,\s]+/i, '')).filter(p => p.length > 1)
    .filter(p => !/^(hi|hello|hey|good (morning|afternoon)|안녕하세요|안녕|저기요|혹시)$/i.test(p))
    .filter(p => !isFiller(p) && !smallTalk(p));
  // "My office is freezing, can you fix it?" is one question: merge parts that only refer back.
  for (let i = parts.length - 1; i > 0; i--) {
    if (/\b(it|that|this|them)\b|그거|그건/i.test(parts[i]) && parts[i].split(/\s+/).length <= 5) {
      parts[i - 1] = parts[i - 1] + ', ' + parts[i];
      parts.splice(i, 1);
    }
  }
  if (parts.length <= 1) return { parts: [parts[0] || String(text || '').trim()], extra: 0 };
  return { parts: parts.slice(0, 3), extra: Math.max(0, parts.length - 3) };
}

/* ── Small talk (greetings, thanks, "what can you do"). Short messages only. ── */
export function smallTalk(text) {
  const raw = String(text || '').toLowerCase().replace(/\s+/g, '');
  if (/^([ㅎㅋᄒᄏ]+|[ㅠㅜ]+|\^\^|:\)|:d|lol+|haha+|hehe+|lmao)[!.?~]*$/.test(raw)) return 'ok';
  const s = String(text || '').normalize('NFKC').toLowerCase().replace(/[’']/g, '')
    .replace(/[!.?~^,ㅎㅋ:)\s]+$/g, '').replace(/\s+/g, ' ').trim();
  if (!s || s.split(' ').length > 8) return null;
  const t = s.replace(/ (mate|guys|team|everyone|all)$/, '');
  if (/^((hi|hello|hey|hiya|howdy|yo)( there| redmyre| ask redmyre)?|good (morning|afternoon|evening|day)|morning|afternoon|evening|gday|g day|hey hey|greetings|nice to meet you|안녕|안녕하세요|안녕하십니까|하이|ㅎㅇ|헬로|반가워|반가워요|반갑습니다|처음 뵙겠습니다|좋은 아침|좋은 아침이에요|좋은 아침입니다)$/.test(t)) return 'greet';
  if (/^((thanks|thank you|thank u|thx|ty|cheers|ta)( so much| very much| a lot| heaps)?|thanks for (that|your help|the help|the info)|thank you for (that|your help|the help|the info)|appreciate it|much appreciated|that helps|that helped|helpful|감사|감사해요|감사합니다|정말 감사합니다|고마워|고마워요|고맙습니다|땡큐|도움이 됐어요|도움 됐어요|덕분이에요)$/.test(t)) return 'thanks';
  if (/^(ok|okay|alright) (cheers|thanks|thank you|ta)( mate)?$/.test(t)) return 'thanks';
  if (/^(bye|goodbye|bye bye|see you|see ya|see you later|talk later|talk to you later|have a (good|nice|great) (day|one|night|weekend)|good night|night|catch you later|thats all|thats all for now|thats it for now|thats|thats it|im done|im good|all good|안녕히 계세요|잘 있어요|잘 있어|수고하세요|수고하셨습니다|수고|좋은 하루 보내세요|좋은 하루|좋은 주말 보내세요|이만|이만 갈게요|끝|그게 다예요|됐습니다 감사합니다)$/.test(t)) return 'bye';
  if (/^(ok|okay|alright|got it|great|good|cool|nice|perfect|ok fine|fine|fair enough|no worries|sweet|ok then|네|넵|예|알겠어요|알겠습니다|좋아요|오케이|확인했어요)$/.test(t)) return 'ok';
  // Who/what the assistant is: name, bot or person.
  if (/^(who are you|who r u|what are you|whats your name|what is your name|your name|tell me your name|do you have a name|what (should|do) i call you|whos this|who am i (talking|speaking|chatting) (to|with)|introduce yourself|are you a (bot|robot|chatbot|machine|program|computer|ai)|are you (ai|chatgpt|gpt|claude|siri|alexa|real|human|a (real )?person)|is this (a bot|ai|a real person|a person|chatgpt)|(넌|너는|너|당신은|당신) (누구|누구야|누구냐|누구예요|누구세요|뭐야|뭐냐|뭐예요)|누구(야|냐|예요|세요|신가요|시죠)|(너|너의|네|니|당신|당신의) 이름(이|은)? (뭐|뭐야|뭐냐|뭐예요|뭐에요|뭐죠|뭔가요|뭐니)|이름(이|은)? (뭐|뭐야|뭐냐|뭐예요|뭐에요|뭐죠|뭔가요|뭐니)|이름 알려 ?줘|자기소개 ?해 ?(줘|봐|주세요)?|(너|넌|너는|당신|당신은) (로봇|챗봇|ai|사람)(이야|이냐|이에요|예요|인가요|이니)|(로봇|챗봇|ai|사람)(이야|이냐|이에요|예요|인가요|이니)|사람이에요|진짜 사람이야|챗지피티야|gpt야)$/.test(t)) return 'who';
  // Wants a person.
  if (/^(can i (talk|speak) to (a )?(human|person|real person|someone|the building manager)|i (want|need|would like) (to (talk|speak) to )?(a )?(human|person|real person|someone)|get me (a )?(human|person)|real person please|human please|사람(이랑|하고|과) (얘기|이야기|대화|통화)(하고 싶어요|할래요|하고 싶어|할 수 있어요|하게 해줘|하게 해 주세요)|사람 바꿔 ?(줘|주세요)|상담원 (연결|바꿔)( ?해 ?(줘|주세요))?|관리인(이랑|하고) (얘기|통화)(하고 싶어요|할래요))$/.test(t)) return 'human';
  // "How are you?"
  if (/^(how are you( doing| going| today)?|how r u|hows it going|how are things|whats up|sup|you ok|are you ok|잘 지내(요)?|잘 지냈어(요)?|기분 어때(요)?|뭐 해|뭐해|뭐 하고 있어(요)?)$/.test(t)) return 'how';
  // Praise.
  if (/^((good|great|nice) (job|work|bot|one)|well done|youre (great|smart|good|clever|awesome|the best)|you are (great|smart|good|clever|awesome|the best)|love (it|you)|awesome|amazing|brilliant|잘했어(요)?|똑똑하네(요)?|최고(야|예요|네요)?|좋네(요)?|대박|짱|훌륭해(요)?)$/.test(t)) return 'praise';
  // Laughing or "hello?" checks.
  if (/^(lol|haha+|hehe+|lmao|ㅋ+|ㅎ+|하하+|헤헤+|hello\?*|hello are you there|anyone there|are you there|you there|are you working|is this working|test|testing|테스트|여보세요|거기 누구 있어요|있어요|작동해(요)?|되는 거야)$/.test(t)) return t.match(/^(lol|haha+|hehe+|lmao|ㅋ+|ㅎ+|하하+|헤헤+)$/) ? 'ok' : 'greet';
  // Complaints about the answer itself, with no new question in them.
  if (/^(thats not what i (asked|meant|said)|not what i (asked|meant)|thats wrong|thats ridiculous|ridiculous|thats silly|thats stupid|seriously|wrong( answer)?|you( are|re)? (wrong|useless|stupid|dumb|not helpful|not listening)|(this is|so) (useless|stupid|annoying|frustrating)|useless|you dont (understand|get it)|you didnt (understand|answer)|that doesnt help|not helpful|i (didnt|did not) ask that|never ?mind|forget it|ugh+|what\?+|huh\?*|eh\?*|무슨 소리야|무슨 소리예요|그게 아니(라|고|잖아|에요|야)|그거 아니(야|에요|라고)|아니(야|에요|라고|라니까)?|틀렸어(요)?|이상한 소리 하네|말귀(를)? (못|못 ?알아)(듣네|들어|알아듣네|알아들어|알아듣는구나)|못 알아듣네|답답하(네|다|네요)|짜증나(네|요)?|쓸모(가)? 없(네|어|다|네요)|도움이 안 (되네|돼|돼요|되네요)|됐어(요)?|됐다|그만|그만해|아 몰라|모르겠다|헐|뭐야( 이거)?|뭐래|에휴)$/.test(t)) return 'sorry';
  if (/^(what can you do|what do you do|what can i ask( you)?|who are you|what are you|are you a (bot|robot)|how does this work|how do i use this|뭐 할 수 있어요|뭘 할 수 있어요|누구세요|넌 누구야|뭐 물어볼 수 있어요|어떻게 써요)$/.test(t)) return 'what';
  return null;
}

/* "Cheers mate, that's all for now." — every piece is small talk: answer the last kind that matters. */
export function smallTalkCombo(text) {
  const one = smallTalk(text);
  if (one) return one;
  const bits = String(text || '').split(/[,.!;]+|\s+-\s+/).map(b => b.trim()).filter(Boolean);
  if (bits.length < 2) return null;
  const kinds = bits.map(b => smallTalk(b));
  if (kinds.some(k => !k)) return null;
  for (const k of ['bye', 'thanks', 'praise', 'sorry', 'who', 'human', 'how', 'what', 'greet', 'ok']) if (kinds.includes(k)) return k;
  return kinds[kinds.length - 1];
}

/* "Hey mate, ...", "Morning. ...", "By the way, ...": drop the friendly lead-in, keep the question. */
export function stripLead(text) {
  let s = String(text || '').trim(), greeted = false;
  const lead = /^(hey|hi|hello|hiya|g'?day|gday|howdy|yo|morning|good (morning|afternoon|evening)|afternoon|evening|ok|okay|alright|right|cheers|anyway|anyways|whatever|by the way|btw|different question|another question|quick question|one more thing|just checking( again)?|also|and(?= (how|what|where|when|who|why|can|could|is|are|do|does|will|should)\b)|so|well|sorry|thanks|thank you|mate|안녕하세요|안녕|저기요|혹시|그리고|참|근데)\b[\s,.!:;—–-]*/i;
  const HELLO = /^(hey|hi|hello|hiya|g'?day|gday|howdy|yo|morning|good (morning|afternoon|evening)|afternoon|evening|안녕하세요|안녕)\b/i;
  for (let i = 0; i < 3; i++) { const m = s.match(lead); if (!m || m[0].length >= s.length) break; if (HELLO.test(m[0])) greeted = true; s = s.slice(m[0].length).trim(); }
  s = s.replace(/[,\s]+(mate|guys|please|thanks|cheers)([?!.]*)$/i, '$2').replace(/^(mate)[,\s]+/i, '');
  return { text: s, greeted };
}

/* Several pieces in one message: answer them separately only when two or more are clear questions of their own.
   Otherwise the pieces are one question with some context ("It's roasting. Can you turn the aircon down?"). */
export function planParts(index, text) {
  const sp = splitQuestions(text);
  if (sp.parts.length <= 1) return sp;
  // A clear piece is a real question (or a strong report) of 4+ words, not a statement like "I'm on the committee".
  const QW = /^(who|what|whats|where|wheres|when|why|how|can|could|is|are|do|does|did|will|would|should|may|any|please|which|어디|언제|뭐|무엇|어떻게|왜|누구|몇|혹시)\b|[?？]|(요|까|나요|죠|니)$/i;
  const clear = sp.parts.filter(p => {
    const r = matchIntents(index, p, 2);
    if (!r[0] || band(r[0].score) !== 'high' || (r[1] && r[0].score - r[1].score < 0.04)) return false;
    if (p.split(/\s+/).length < 4) return false;
    return QW.test(p.trim()) || r[0].score >= 0.75;
  });
  const ids = new Set(clear.map(p => matchIntents(index, p, 1)[0].id));
  if (clear.length >= 2 && ids.size >= 2) return sp;
  return { parts: [sp.parts.join('. ')], extra: 0 };
}

/* Weak match that is still worth offering as "did you mean" buttons. */
export const SUGGEST_MIN = 0.25;
export function nearMiss(results) {
  return (results || []).filter(r => r.score >= SUGGEST_MIN);
}

/* Only offer a "did you mean" button when it shares a real topic word with the question,
   so "any showers?" gets "I don't know" instead of unrelated buttons. */
const GENERIC = new Set(['building', 'build', 'thing', 'anything', 'someth', 'something', 'office', 'suite', 'unit', 'need', 'long', 'time', 'use', 'know', 'help', 'much', 'way',
  'tell', 'want', 'like', 'today', 'thing', 'go', 'put', 'see', 'make', 'take', 'stay', 'there', 'redmyre', 'house', 'floor', 'level', 'place']);
export function relevantSuggestions(index, text, results) {
  const q = [...tokens(text)].filter(k => !WEAK.has(k) && !GENERIC.has(k));
  if (!q.length) return [];
  return (results || []).filter(r => {
    const it = index.byId.get(r.id);
    if (!it) return false;
    // One shared word is not enough for a longer question: one example must share two topic words.
    const need = q.length >= 3 ? 2 : 1;
    return (it.examples || []).some(x => { const t = tokens(x); return q.filter(k => t.has(k)).length >= need; });
  });
}

/* ── Conversation helpers (memory only) ── */
const low = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[’']/g, '').trim();

// A split part that is only a filler ("sorry", "ok", "one more thing") is not a question.
export function isFiller(text) {
  const s = low(text).replace(/[!.?~,\s]+$/g, '');
  return /^(sorry|ok|okay|also|one more thing|btw|by the way|quick question|so|well|hmm|um|oh|ah|right|and|그리고|아 그리고|참|근데|아|네|넵)$/.test(s);
}

// "why?" / "why not?" after an answer.
export function isWhy(text) {
  const s = low(text).replace(/[!.?~\s]+$/g, '');
  return /^(but )?(why|why not|how come|why is that|why cant i|why can't i|왜|왜요|왜죠|왜 안 돼요|왜 안돼요|왜 안 되나요|어째서요)$/.test(s) ||
    /^(but )?why (so|is it so|not|is that) [a-z]+$/.test(s) || /^왜 (이렇게|그렇게) [가-힣]+$/.test(s);
}

// Day asked about: 'wd' (Mon-Fri), 'sat', 'sun', 'weekend'. today/tomorrow use Sydney time.
export function detectDay(text, now = new Date()) {
  const s = ' ' + low(text) + ' ';
  if (/\bweekends?\b|주말/.test(s)) return 'weekend';
  if (/\bweekdays?\b|평일/.test(s)) return 'wd';
  if (/\b(saturdays?|sat)\b|토요일|토욜/.test(s)) return 'sat';
  if (/\b(sundays?)\b|일요일|일욜/.test(s)) return 'sun';
  if (/\b(mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|mon|tue|tues|wed|thu|thur|thurs|fri)\b|월요일|화요일|수요일|목요일|금요일/.test(s)) return 'wd';
  let add = null;
  if (/\btoday\b|\btonight\b|오늘/.test(s)) add = 0;
  else if (/\btomorrow\b|내일/.test(s)) add = 1;
  if (add === null) return null;
  const wd = new Intl.DateTimeFormat('en-AU', { weekday: 'short', timeZone: 'Australia/Sydney' }).format(new Date(now.getTime() + add * 864e5));
  return wd.startsWith('Sat') ? 'sat' : wd.startsWith('Sun') ? 'sun' : 'wd';
}

// Short follow-up such as "and on Saturday?", "what about the aircon?", "is it on at the weekend?".
export function followUpInfo(text) {
  const s = low(text).replace(/[?!.]+$/g, '');
  const words = s.split(/\s+/).filter(Boolean).length;
  const marker = /^(ok(ay)?,? )?(and|but|so|then|also|what about|how about|and what about|what if|그럼|그러면|그리고|그건|그거는|아니면)\b/.test(s) || /(는요|은요|도요|이요)$/.test(s);
  const pron = /\b(it|that|this|they|them|those)\b|그거|그건|거기|저거/.test(s);
  return { short: words <= 8, marker, pron };
}

/* Pick the intent for one turn, using the previous turn when this one is a short follow-up.
   Topic comes from this turn, the kind of question (hours, how long...) from the previous one. */
export function resolveTurn(index, part, history) {
  const r = resolveTurnRaw(index, part, history);
  // A/C requests live on the A/C Temperature page, not in Resident Requests:
  // after an A/C question, "I already reported it" / "how long does it take" point there instead.
  const last = (history || []).slice(-1)[0];
  const lastIt = last && last.intent ? index.byId.get(last.intent) : null;
  const top = r.res && r.res[0];
  // A/C faults (leaks, noise, not working) are Resident Requests, so only temperature questions are redirected.
  const faults = ['HVC-12', 'HVC-13', 'HVC-14', 'HVC-16', 'HVC-17'];
  const fu = followUpInfo(part);
  if ((fu.pron || fu.marker) && lastIt && lastIt.cat === 'HVAC' && !faults.includes(lastIt.id) && top && index.byId.has('HVC-06') && index.byId.has('HVC-15')) {
    // Reply time (REQ-08) stays as it is: it is not the time to finish a repair.
    const map = { 'REQ-01': 'HVC-06', 'REQ-03': 'HVC-06', 'REQ-04': 'HVC-06' };
    if (map[top.id]) r.res = [{ id: map[top.id], score: Math.max(top.score, 0.5) }];
  }
  // "How long does it take?" right after an A/C temperature request: same reply-time answer,
  // but the button goes to the A/C Temperature page, where that request is.
  const acRequest = ['HVC-01', 'HVC-02', 'HVC-03', 'HVC-06', 'HVC-15'];
  const t2 = r.res && r.res[0];
  if (t2 && t2.id === 'REQ-08' && lastIt && acRequest.includes(lastIt.id) && /\b(it|that|this)\b/i.test(part) &&
      !/\b(management|manager|bm|reply|replies|respond\w*|answer)\b|관리팀|답변/i.test(part))
    r.links = [{ page: 'hvac', en: 'Open A/C Temperature', ko: 'A/C 온도 페이지로 이동' }];
  return r;
}

function resolveTurnRaw(index, part, history) {
  const last = (history || []).slice(-1)[0];
  const lastIt = last && last.intent ? index.byId.get(last.intent) : null;
  const day = detectDay(part);
  const f = followUpInfo(part);
  if (lastIt && isWhy(part)) return { why: true, it: lastIt, day: null, res: [] };
  let alone = matchIntents(index, part, 3);
  // "When will it be done?" style questions need the previous topic, so they are not answered alone.
  if (lastIt) alone = alone.filter(r => index.byId.get(r.id)?.mode !== 'clarify');
  const aTop = alone[0];
  const aBand = aTop ? band(aTop.score) : 'low';
  const aIt = aTop && index.byId.get(aTop.id);
  const usable = r => { const x = index.byId.get(r.id); return x && !['emergency', 'clarify', 'oos'].includes(x.mode); };
  // keep: what to remember as this turn's question (kept short so context never piles up).
  const cap = t => t.split(/\s+/).slice(0, 16).join(' ');
  const out = (res, q, keep) => ({ res, q, day, keep: cap(keep || q) });
  // Clearly off-topic (weather, jokes...): answer on its own, never through the previous topic.
  if (aIt && aIt.mode === 'oos' && aBand !== 'low' && !f.marker) return out(alone, part);
  const DAYWORDS = /saturdays?|sundays?|weekends?|weekdays?|today|tomorrow|토요일|일요일|주말|평일|오늘|내일/gi;
  if (/public holidays?|christmas|easter|new year|anzac|boxing day|good friday|australia day|king'?s birthday|labou?r day|공휴일|명절|연휴|크리스마스|설날|추석/i.test(part) &&
      /\b(come in|get in|open\w*|clos\w*|enter|access|work|hours?|door|building|redmyre|aircon|air ?con\w*|a\/?c|ac|hvac|heating|cooling|run\w*|operat\w*)\b|들어|열|닫|출입|에어컨|냉난방|난방|냉방|운영/i.test(part) && index.byId.has('ACC-04'))
    return { special: true, it: index.byId.get(/\b(aircon|air ?con\w*|a\/?c|ac|hvac|heating|cooling)\b|에어컨|냉난방|난방|냉방/i.test(part) ? 'HVC-09' : 'ACC-04'), res: [], day };
  if (!lastIt) {
    // "What about that?" with nothing before it: ask which topic.
    if ((f.marker || f.pron) && f.short && aBand === 'low') return { clarify: true, res: [], day };
    return out(alone, part);
  }
  if (!f.short) return out(alone, part);
  // "How long will it take to fix?" right after a fault report: the repair question for that topic.
  const FIX = { HVAC: 'HVC-12', Lift: 'LFT-02' };
  if (FIX[lastIt.cat] && index.byId.has(FIX[lastIt.cat]) && /\b(fix|fixed|repair\w*|sorted|working again)\b|고쳐|수리/i.test(part) &&
      /\b(how long|when|how soon|what time)\b|언제|얼마나/i.test(part) && !/\b(reply|replies|respond|management|manager)\b|답변|관리팀/i.test(part))
    return out([{ id: FIX[lastIt.cat], score: 1 }], part + ' ' + last.q, last.q);
  // "Can I get it later than that?" after the A/C hours: the after-hours answer.
  const AFTER = { 'HVC-09': 'HVC-10' };
  if (AFTER[lastIt.id] && index.byId.has(AFTER[lastIt.id]) && (f.pron || f.marker || aBand !== 'high') &&
      /\b(later|earlier|longer|extend\w*|after ?hours?|outside|stay on|keep it on|overtime|stay (late|back|till|until))\b|\b(till|until|past|after) \d{1,2}(:\d\d)? ?(pm|am)?\b|\b(8|9|10|11) ?pm\b|늦게|연장|더 오래|시간 외/i.test(part))
    return out([{ id: AFTER[lastIt.id], score: 1 }], part, last.q);
  // "How long does it usually run?" after an hours answer is still about those hours.
  if (lastIt.days && f.pron && /\b(run|runs|running|open|opens|close|closes|closed|on|off)\b/i.test(part) &&
      !/\b(request|reply|repair|fix|fixed)\b/i.test(part)) return out([{ id: lastIt.id, score: 1 }], part + ' ' + last.q, last.q);
  // "What about the loading dock?" when the previous answer already names that place: keep the previous topic.
  if (f.marker && !f.pron && !day && lastIt.en) {
    const MARK = new Set(['about', 'and', 'so', 'then', 'also', 'if']);
    const rest = [...tokens(part)].filter(k => !WEAK.has(k) && !MARK.has(k) && !k.startsWith('k:'));
    const said = tokens(lastIt.en);
    if (rest.length && rest.every(k => said.has(k))) return out([{ id: lastIt.id, score: 1 }], part + ' ' + last.q, last.q);
  }
  // Public holidays and seasons: never guess from the normal timetable.
  if (/public holidays?|holidays?|christmas|easter|new year|anzac|summer|winter|daylight saving|공휴일|명절|연휴|크리스마스|설날|추석|여름|겨울/i.test(part) && (lastIt.days || (aIt && aIt.days)))
    return { special: true, it: lastIt.days ? lastIt : aIt, res: [], day };
  // "What about on weekends?" after an answer that has no day-specific information.
  if (day && !lastIt.days && (f.marker || f.pron || aBand !== 'high')) {
    const rest = [...tokens(part.replace(DAYWORDS, ' '))].filter(k => !WEAK.has(k));
    if (rest.length <= 1) return { sameDays: true, it: lastIt, res: [], day };
  }
  // Day-only follow-up on an hours answer: "and on Saturday?"
  if (day && lastIt.days && (aBand !== 'high' || f.marker || f.pron || aIt.id === lastIt.id)) {
    const rest = tokens(part.replace(DAYWORDS, ' '));
    const newTopic = (aBand === 'high' && aIt.id !== lastIt.id && aIt.cat !== lastIt.cat && rest.size > 2) ||
      (aIt && aIt.mode === 'oos' && aBand !== 'low' && !f.marker);
    if (!newTopic) return out([{ id: lastIt.id, score: 1 }], part + ' ' + last.q, last.q);
  }
  // Topic changed, question kind kept: "What time does it open?" then "What about the aircon?" -> A/C hours.
  if (f.marker && lastIt.days && aIt && aTop.score >= 0.3 && aIt.cat !== lastIt.cat) {
    const hours = [...index.byId.values()].find(x => x.cat === aIt.cat && x.days);
    if (hours) return out([{ id: hours.id, score: 1 }], part, part);
  }
  // "Is it allowed?" with no topic of its own after two different topics: ask instead of guessing.
  const prevIt = (history || []).length > 1 ? index.byId.get(history[history.length - 2].intent) : null;
  if (f.pron && !f.marker && prevIt && prevIt.cat !== lastIt.cat && (aBand === 'low' ||
      (aIt && aIt.cat !== lastIt.cat && aIt.cat !== prevIt.cat && aTop.score < 0.8))) return { clarify: true, res: [], day };
  const followUp = f.marker || f.pron || (day && lastIt.days);
  if (!followUp) return out(alone, part);
  const q2 = part + ' ' + last.q;
  const comb = matchIntents(index, q2, 5).filter(usable);
  if (!comb.length) return out(alone, part);
  // Only a pronoun ("it", "they") and a confident answer on its own: keep it unless the context fits better.
  // ...but if the previous topic still fits almost as well, the pronoun points back to it.
  const backFit = f.pron && comb[0].id === lastIt.id && alone.some(r => r.id === lastIt.id && aTop.score - r.score < 0.1);
  if (backFit) return out([{ id: lastIt.id, score: aTop.score + 0.05 }, ...alone.filter(r => r.id !== lastIt.id)].slice(0, 3), q2, last.q);
  if (!f.marker && aBand === 'high' && comb[0].score <= aTop.score) return out(alone, part);
  // Prefer the combined result in the topic this turn named (e.g. "and the aircon?" -> A/C hours).
  // A new subject named clearly on its own ("what about an old desk?") is answered on its own.
  if (f.marker && !f.pron && aBand === 'high' && aIt.id !== lastIt.id && lastIt.cat !== 'Announcements') return out(alone, part, part);
  let pick = comb[0];
  const inCat = c => comb.find(r => index.byId.get(r.id).cat === c);
  if (lastIt.cat === 'Announcements' && f.marker) {
    // "Any notice about the lift?" then "What about the water?" -> still a notice search.
    const ann = matchIntents(index, part + ' notice', 8).find(r => index.byId.get(r.id).cat === 'Announcements');
    pick = ann || inCat('Announcements') || pick;
  } else if (f.marker && aIt && aTop.score >= 0.3 && aIt.cat !== lastIt.cat) {
    // New topic named: topic from this turn.
    pick = inCat(aIt.cat) || (aBand === 'high' ? aTop : comb[0]);
  } else if (f.pron && !f.marker) {
    // "Can they book it?": the pronoun points back, so stay on the previous topic.
    pick = inCat(lastIt.cat) || pick;
  }
  if (pick === aTop) return out(alone, part);
  if (band(pick.score) === 'low') return out(alone, part);
  return out([pick, ...comb.filter(r => r !== pick)].slice(0, 3), q2);
}

/* "And if someone is stuck inside?" right after a lift question: the person is still talking about the lift.
   Only used when this sentence itself says stuck / trapped, so safety cards are never shown from context alone. */
export function contextEmergency(index, text, history) {
  const last = (history || []).slice(-1)[0];
  // Right after an emergency card: "it's getting worse" shows the same card again.
  if (last && last.em && /\b(worse|spreading|bigger|flooding|more water|still (going|leaking|coming|burning))\b|심해|커지|더 많이|번지/i.test(text)) return detectEmergency(last.q);
  const lastIt = last && last.intent ? index.byId.get(last.intent) : null;
  if (!lastIt || !/\b(stuck|trapped)\b|갇혔|갇혀|갇힌|안에 사람/i.test(text)) return null;
  const topic = lastIt.cat === 'Lift' || /lift|elevator|리프트|엘리베이터/i.test(last.q) ? ' lift' : '';
  return topic ? detectEmergency(text + topic) : null;
}

/* ── Intent index ── */
export function buildIndex(kb) {
  const df = new Map();
  const docs = [];
  for (const it of kb.intents) {
    for (const ex of it.examples) {
      const t = tokens(ex);
      if (!t.size) continue;
      docs.push({ intent: it.id, t });
      for (const k of t) df.set(k, (df.get(k) || 0) + 1);
    }
  }
  const N = docs.length;
  const idf = k => Math.log(1 + N / (1 + (df.get(k) || 0))) * (WEAK.has(k) ? 0.25 : 1);
  for (const d of docs) d.w = [...d.t].reduce((a, k) => a + idf(k), 0);
  const byId = new Map(kb.intents.map(i => [i.id, i]));
  const vocab = [...df.keys()].filter(k => !k.startsWith('k:') && k.length >= 4);
  return { docs, idf, byId, df, vocab };
}

/* Score: weighted set overlap normalised by both sides (cosine on sets). */
function within1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}

/* English typo repair: unknown word → known word one edit away. */
function repair(index, q) {
  const out = new Set();
  for (const k of q) {
    if (k.startsWith('k:') || index.df.has(k) || k.length < 4) { out.add(k); continue; }
    const fix = index.vocab.find(v => within1(k, v));
    out.add(fix || k);
  }
  return out;
}

export function matchIntents(index, text, topN = 3) {
  const q = repair(index, tokens(text));
  if (!q.size) return [];
  const qw = [...q].reduce((a, k) => a + index.idf(k), 0);
  const best = new Map();
  for (const d of index.docs) {
    let shared = 0;
    for (const k of q) if (d.t.has(k)) shared += index.idf(k);
    if (!shared) continue;
    const score = shared / Math.sqrt(qw * d.w);
    if (score > (best.get(d.intent) || 0)) best.set(d.intent, score);
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN)
    .map(([id, score]) => ({ id, score: Math.round(score * 1000) / 1000 }));
}

export const BANDS = { high: 0.5, mid: 0.32 };

export function band(score) {
  if (score >= BANDS.high) return 'high';
  if (score >= BANDS.mid) return 'mid';
  return 'low';
}

/* Follow-up context (last 2 turns, memory only): short vague questions reuse the previous topic. */
export function withContext(text, history) {
  const q = String(text || '').trim();
  const prev = (history || []).slice(-2).map(h => h.q).join(' ');
  const vague = q.length <= 25 && /(^what about|^how about|^and |that|it\b|그건|그거|저건|그럼|그러면|거기|언제 끝|when will (it|that))/i.test(q);
  return vague && prev ? q + ' ' + prev : q;
}

/* Announcement text search (bigram/word overlap on title + plain content). */
export function plainText(html) {
  return String(html || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function searchAnnouncements(list, queryText, topicWords = []) {
  const q = tokens(queryText + ' ' + topicWords.join(' '));
  const generic = new Set(['notice', 'k:공지', 'any', 'announcement', 'k:있어', 'k:있나', 'k:관련']);
  const useful = [...q].filter(k => !generic.has(k));
  if (!useful.length) return [];
  return list.map(a => {
    const t = tokens(a.title + ' ' + plainText(a.content));
    const title = tokens(a.title);
    let s = 0;
    for (const k of useful) { if (title.has(k)) s += 2; else if (t.has(k)) s += 1; }
    return { a, s };
  }).filter(x => x.s >= 2).sort((x, y) => y.s - x.s || new Date(y.a.created_at) - new Date(x.a.created_at)).map(x => x.a);
}

/* Does a notice give a date? ("12 Dec", "Monday 15th", "15/12", "by Friday", "12월 15일") */
export function hasDate(text) {
  const s = String(text || '');
  return /\b\d{1,2}(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s) ||
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(st|nd|rd|th)?\b/i.test(s) ||
    /\b\d{1,2}[\/.-]\d{1,2}([\/.-]\d{2,4})?\b/.test(s) ||
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight|next week|this week)\b/i.test(s) ||
    /\d{1,2}\s*월\s*\d{1,2}\s*일|[월화수목금토일]요일|오늘|내일|이번 ?주|다음 ?주/.test(s);
}

/* A finish date, not just a visit or start date: a completion / restore word right next to a date.
   "Expected to be completed by 15 December" yes; "expected to attend on Monday" no. */
export function hasFinishDate(text) {
  const s = String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const FIN = /\b(complet\w*|finish\w*|restor\w*|back (on|in service|to normal|in operation)|return\w* to (service|normal)|resum\w*|reopen\w*|out of (service|order) until|(closed|off|shut ?down|unavailable) until)\b|완료|정상화|재개|복구/gi;
  let m;
  while ((m = FIN.exec(s))) {
    const after = s.slice(m.index, m.index + m[0].length + 45);
    const before = s.slice(Math.max(0, m.index - 30), m.index + m[0].length);
    if (hasDate(after) || (/완료|정상화|재개|복구/.test(m[0]) && hasDate(before))) return true;
  }
  return false;
}

/* "No, I mean your name", "아니 너의 이름이 뭐냐고": drop the frustrated lead-in and the
   reported-speech ending, keep the real question. Returns { text, frustrated }. */
export function stripFrustration(text) {
  let s = String(text || '').trim();
  let frustrated = false;
  const lead = /^(thats not what i (meant|asked|said)|that's not what i (meant|asked|said)|not what i (meant|asked)|thats wrong|that's wrong|((no+|nope|nah)(?=[,.!]|\s+(i mean|i said|i asked|i meant|not that|no)))|not that|no no|no,? i mean|i mean|i said|i asked|i was asking|what i mean is|i meant|listen|seriously|come on|ugh|아니+|아니요|아니야|아니 그게 아니라|그게 아니라|그게 아니고|아니 내 말은|내 말은|내 말은요|제 말은|제 말은요|아니 그러니까|그러니까|아 진짜|진짜|아오|아놔|하|에휴)[\s,.!~]+/i;
  for (let i = 0; i < 2; i++) { const m = s.match(lead); if (m) { s = s.slice(m[0].length).trim(); frustrated = true; } }
  const end = s.replace(/[?!.~\s]+$/, '');
  const k = end.replace(/(냐|니|다|라|자|래|야|요|까)고(요)?$/, '$1').replace(/(다|라|냐)니까(요)?$/, '$1').replace(/(이)?라니까(요)?$/, '');
  if (k !== end) { s = k; frustrated = true; }
  return { text: s, frustrated };
}
