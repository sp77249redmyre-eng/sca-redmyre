/* ============================================================
   Redmyre BMS — Ask Redmyre (resident question page)
   /js/ask-redmyre.js

   Rules (phase 1):
   - No external AI or API. Answers come from /data/ask-redmyre.json
     and read-only queries on approved tables and columns only.
   - Read only. No inserts, updates, deletes or RPC calls from this page.
   - Approved reads: announcements (published notices only, filtered in the query),
     complaints (the user's own submissions: id, title, category, status, created_at),
     sidebar_permissions (which pages this role can open).
   - No RPC calls. Emergency answers show 000 and a link to the Emergency Contacts page.
   - No writes. Never reads doors, CCTV, profiles of others, or any admin data.
   - Chats are not saved. Only the last 2 questions are kept in memory.
   ============================================================ */
import { initLayout } from '/js/layout.js';
import * as E from '/js/ask-redmyre-engine.js?v=20261211q';

const ctx = await initLayout();
if (!ctx) {
  // Layout or login failed: still show fixed emergency guidance (no data needed).
  const box = document.getElementById('arChat');
  if (box) box.innerHTML = '<div class="ar-emg-mini">Ask Redmyre could not load. In an emergency, call <a href="tel:000">000</a>. ' +
    '비상 시 <a href="tel:000">000</a>에 전화하세요. <a href="/pages/emergency.html">Emergency Contacts</a></div>';
  throw new Error('Layout init failed');
}
const { supabase, user, role, isUnitAssignedObserver } = ctx;

/* ── UI text ── */
const T = {
  en: {
    sub: 'Questions about Redmyre House. Answers come from BMS pages and notices.',
    scope: 'I can help with: A/C, Parking, Lift, Announcements, Requests, Emergency contacts, Using the BMS',
    placeholder: 'Type your question (English or 한국어)',
    placeholderEn: 'Type your question',
    ask: 'Ask',
    foot: 'Do not type passwords, card numbers or personal details. Chats are not saved. They stay on this screen only until you refresh or leave the page.',
    hello: 'Hello. Ask me about Redmyre House. I answer from BMS pages and notices only. I cannot make requests or change anything for you.',
    chips: ['Visitor parking', 'A/C', 'Latest notices', 'My requests', 'Lift', 'Emergency contacts'],
    noinfo: 'I could not find this in the approved BMS information. Please ask Building Management with a Request.',
    mean: 'Did you mean one of these?',
    st: { greet: 'Hello. How can I help you today? Tap a topic below or type your question.', thanks: 'You are welcome. Ask me anytime.', bye: 'Goodbye. Have a good day.', ok: 'Anything else? Tap a topic below or type your question.',
      who: 'I am Ask Redmyre, the help assistant for Redmyre House. I answer questions about the building and the BMS, using approved BMS pages and notices only. I cannot take actions or contact anyone. What would you like to know?',
      human: 'I am an automatic assistant, not a person. To reach Building Management, please send a Request. For urgent matters, check the Emergency Contacts page.',
      how: 'I am good, thank you for asking. How can I help you with the building today?',
      praise: 'Thank you. I am glad it helped. Anything else about the building?',
      sorry: 'Sorry, I did not get that right. Please ask again in a short question, for example "When does the A/C run?", or tap a topic below.' },
    sorryLine: 'Sorry about that. Let me try again.',
    special: 'I do not have different hours for different seasons. Please send a Request to check.',
    holiday: 'On public holidays the whole building is closed. You can only get in with your access card or fob.',
    holidayAc: 'I do not have A/C hours for public holidays. Please send a Request to check.',
    notFound: 'I do not have an answer for that yet. Try one of these topics, or send a Request and Building Management will reply.',
    related: 'Related notices:',
    why: 'The current building guidance does not allow this. I do not have a more specific reason recorded. Please contact Building Management if you need more detail.',
    whichOne: 'Which one do you mean? Please say the topic, for example parking or the A/C.',
    whyInfo: 'I do not have a reason recorded for this. Please contact Building Management if you need more detail.',
    sameDays: 'I do not have different information for that day. The answer above is all I have. Please send a Request if you need more detail.',
    oos: 'I can only answer questions about Redmyre House and the BMS.',
    clarify: 'Could you tell me a little more? For example, which lift, which request, or which page.',
    helpIntro: 'You can ask me about:',
    help: ['A/C temperature requests', 'Parking and visitor parking', 'Lift problems', 'Building notices', 'Your own requests and their status', 'Emergency contacts', 'How to use the BMS'],
    pageNo: p => `The ${p} page is not available for your account.`,
    noReqBtn: 'Your account cannot submit Requests. Please contact Building Management.',
    notForRole: 'This is only for the committee or Building Management. It is not available for your account.',
    notForRoleBM: 'This full list is only for Building Management. It is not available for your account.',
    askBM: 'Please ask Building Management.',
    kbErr: 'Ask Redmyre could not load its answers. Emergency guidance still works. For other questions, please try again later.',
    src: 'Source',
    checked: 'checked today',
    loading: 'Checking…',
    loadErr: 'I could not load this information right now. Please try again, or open the page below.',
    annNone: 'I could not find a related notice in the current announcements. This does not mean nothing is planned. Please check the Announcements page.',
    annFound: 'I found these notices:',
    repairNone: 'I could not find a notice with a finish date for this repair. This does not mean no work is planned. Please check the Announcements page.',
    repairNoDate: 'These notices do not show a finish date for the repair. Please check the full notice.',
    annLatest: 'Latest notices:',
    annEmpty: 'There are no current notices.',
    reqNone: 'You have not submitted any requests yet.',
    admNoinfo: 'This is not added to Ask Redmyre yet.',
    admNotFound: 'I do not have an answer for that yet. Try one of these topics.',
    reqList: n => `You have ${n} request${n === 1 ? '' : 's'}. The latest:`,
    reqKindList: k => `Your ${k} requests:`,
    reqKindNone: k => `I could not find any ${k} request in your latest requests. Please check all your requests on the My Requests page.`,
    status: { open: 'Open', inprog: 'In Progress', resolved: 'Resolved' },
    sensitive: 'For your safety, I did not read that message. Please do not type passwords, card numbers or other private details here.',
    more: n => `I answered the first 3 questions. Please ask the other ${n} separately.`,
    emgCommon: 'This chat does not send emergency reports or contact Building Management. Please contact the relevant emergency service or Building Management directly.',
    emgMini: 'If this is happening now and anyone is in danger, call 000.',
    emgContacts: 'Emergency Contacts',
    writeReq: 'Write a Request',
    call000: 'Call 000',
  },
  ko: {
    sub: 'Redmyre House에 대한 질문. BMS 페이지와 공지를 근거로 답합니다.',
    scope: '도움 가능: 에어컨, 주차, 리프트, 공지, 내 요청, 비상 연락처, BMS 사용법',
    placeholder: '질문을 입력하세요 (한국어 또는 English)',
    ask: '질문',
    foot: '비밀번호, 카드번호, 개인정보는 입력하지 마세요. 대화는 저장되지 않습니다. 새로고침하거나 페이지를 나가기 전까지만 이 화면에 남습니다.',
    hello: '안녕하세요. Redmyre House에 대해 물어보세요. BMS 페이지와 공지에 있는 내용만 답합니다. 요청 접수나 설정 변경은 하지 않습니다.',
    chips: ['방문객 주차', '에어컨', '최근 공지', '내 요청', '리프트', '비상 연락처'],
    noinfo: '현재 승인된 BMS 자료에서 이 내용을 찾지 못했습니다. Request로 건물관리팀에 문의해 주세요.',
    mean: '혹시 이 질문인가요?',
    st: { greet: '안녕하세요. 무엇을 도와드릴까요? 아래 주제를 누르거나 질문을 입력해 주세요.', thanks: '천만에요. 언제든 물어보세요.', bye: '안녕히 가세요. 좋은 하루 보내세요.', ok: '더 궁금한 것이 있으세요? 아래 주제를 누르거나 질문을 입력해 주세요.',
      who: '저는 Ask Redmyre입니다. Redmyre House 건물과 BMS에 관한 질문에 답하는 도우미예요. 승인된 BMS 페이지와 공지 내용만 안내하고, 직접 조치하거나 누구에게 연락하지는 못합니다. 무엇이 궁금하세요?',
      human: '저는 자동 안내 도우미이고 사람은 아닙니다. 건물관리팀에 연락하려면 Request를 보내 주세요. 급한 일은 비상 연락처 페이지를 확인해 주세요.',
      how: '잘 지내고 있어요. 물어봐 주셔서 감사합니다. 오늘 건물 관련해서 무엇을 도와드릴까요?',
      praise: '감사합니다. 도움이 됐다니 다행이에요. 건물 관련해서 더 궁금한 것이 있으세요?',
      sorry: '제대로 답하지 못해 죄송합니다. 짧은 질문으로 다시 물어봐 주세요. 예: "에어컨 몇 시까지 나와요?" 아래 주제를 눌러도 됩니다.' },
    sorryLine: '죄송합니다. 다시 답해 드릴게요.',
    special: '계절별로 다른 운영시간 정보는 없습니다. Request로 확인해 주세요.',
    holiday: '공휴일에는 건물 전체가 닫힙니다. 출입카드나 fob으로만 들어올 수 있습니다.',
    holidayAc: '공휴일 에어컨 운영 시간 정보는 없습니다. Request로 확인해 주세요.',
    notFound: '아직 이 질문에 대한 답이 없습니다. 아래 주제 중에서 골라 보시거나, Request를 보내 주시면 건물관리팀이 답변해 드립니다.',
    related: '관련 공지:',
    why: '현재 건물 안내에 따르면 허용되지 않습니다. 더 구체적인 이유는 기록되어 있지 않습니다. 자세한 내용은 건물관리팀에 문의해 주세요.',
    whichOne: '어느 것을 말씀하시는지 알려 주세요. 예를 들어 주차인지 에어컨인지요.',
    whyInfo: '이에 대한 이유는 기록되어 있지 않습니다. 자세한 내용은 건물관리팀에 문의해 주세요.',
    sameDays: '그 요일에 대한 별도 정보는 없습니다. 위의 답이 현재 가진 정보의 전부입니다. 더 필요하시면 Request로 문의해 주세요.',
    oos: 'Redmyre House와 BMS에 관한 질문만 답할 수 있습니다.',
    clarify: '조금 더 자세히 알려주세요. 예를 들어 어느 리프트인지, 어떤 요청인지, 어느 페이지인지요.',
    helpIntro: '이런 것을 물어볼 수 있습니다:',
    help: ['에어컨 온도 요청', '주차와 방문객 주차', '리프트 문제', '건물 공지', '내 요청과 진행 상태', '비상 연락처', 'BMS 사용법'],
    pageNo: p => `${p} 페이지는 이 계정에서 열 수 없습니다.`,
    noReqBtn: '이 계정은 Request를 제출할 수 없습니다. 건물관리팀에 문의해 주세요.',
    notForRole: '이 내용은 위원회 또는 건물관리팀 전용이라 이 계정에서는 이용할 수 없습니다.',
    notForRoleBM: '이 전체 목록은 건물관리팀 전용이라 이 계정에서는 이용할 수 없습니다.',
    askBM: '건물관리팀에 문의해 주세요.',
    kbErr: 'Ask Redmyre 답변 자료를 불러오지 못했습니다. 비상 안내는 계속 작동합니다. 다른 질문은 잠시 후 다시 시도해 주세요.',
    src: '출처',
    checked: '오늘 확인',
    loading: '확인 중…',
    loadErr: '지금 이 정보를 불러오지 못했습니다. 다시 시도하거나 아래 페이지를 열어 주세요.',
    annNone: '현재 등록된 공지에서 관련 내용을 찾지 못했습니다. 공지가 없다고 해서 일정이 없다는 뜻은 아닙니다. 공지 페이지를 확인해 주세요.',
    annFound: '관련 공지를 찾았습니다:',
    repairNone: '이 수리의 완료 예정일이 적힌 공지를 찾지 못했습니다. 작업이 계획되지 않았다는 뜻은 아닙니다. 공지 페이지를 확인해 주세요.',
    repairNoDate: '이 공지들에는 수리 완료 예정일이 적혀 있지 않습니다. 공지 전체를 확인해 주세요.',
    annLatest: '최근 공지:',
    annEmpty: '현재 게시된 공지가 없습니다.',
    reqNone: '아직 제출한 요청이 없습니다.',
    admNoinfo: '이 내용은 아직 Ask Redmyre에 등록되지 않았습니다.',
    admNotFound: '아직 이 질문에 대한 답이 없습니다. 아래 주제 중에서 골라 보세요.',
    reqList: n => `요청이 ${n}건 있습니다. 최근 요청:`,
    reqKindList: k => `${k} 관련 요청:`,
    reqKindNone: k => `최근 요청 중에 ${k} 관련 요청을 찾지 못했습니다. 내 요청 페이지에서 전체 요청을 확인해 주세요.`,
    status: { open: 'Open', inprog: 'In Progress', resolved: 'Resolved' },
    sensitive: '안전을 위해 이 메시지는 읽지 않았습니다. 비밀번호, 카드번호 같은 개인정보는 여기에 입력하지 마세요.',
    more: n => `앞의 3개 질문에만 답했습니다. 나머지 ${n}개는 따로 질문해 주세요.`,
    emgCommon: '이 채팅은 비상 신고를 접수하거나 관리팀에 연락하지 않습니다. 해당 긴급기관 또는 관리팀에 직접 연락해 주세요.',
    emgMini: '지금 일어나고 있고 위험한 사람이 있으면 000에 전화하세요.',
    emgContacts: '비상 연락처',
    writeReq: 'Request 작성하기',
    call000: '000 전화',
  },
};

const CHIP_Q = {
  en: ['Where can my visitors park?', '#ac', 'What are the latest notices?', 'What is the status of my request?', 'Is there any notice about the lift?', 'What are the emergency contacts?'],
  ko: ['방문객 주차 어디에 해요?', '#ac', '최근 공지 있어요?', '내 요청 처리됐어요?', '리프트 관련 공지 있어요?', '비상 연락처 알려주세요'],
};

const AC_MENU = {
  en: { title: 'What do you need help with for the A/C?', items: [
    ['Too cold', 'My office is too cold'], ['Too hot', 'My office is too hot'], ['Not working', 'The A/C is not working'],
    ['A/C hours', 'What are the A/C hours?'], ['After hours', 'Can I use the A/C after hours?'], ['My temperature request', 'What happened to my temperature request?']] },
  ko: { title: '에어컨 어떤 내용이 궁금하세요?', items: [
    ['추워요', '사무실이 너무 추워요'], ['더워요', '사무실이 너무 더워요'], ['작동 안 해요', '에어컨이 작동 안 해요'],
    ['운영 시간', '에어컨 운영 시간이 어떻게 돼요?'], ['시간 외 사용', '시간 외에 에어컨 쓸 수 있어요?'], ['내 온도 요청', '온도 변경 요청 처리됐어요?']] },
};

function renderAcMenu(L, echo = true) {
  const m = AC_MENU[L];
  if (echo) addQ(L === 'ko' ? '에어컨' : 'A/C');
  const box = addHTML('ar-a ar-topics', `<p>${esc(m.title)}</p><div class="ar-suggest"></div>`);
  const wrap = box.querySelector('.ar-suggest');
  m.items.forEach(([label, q]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => ask(q));
    wrap.appendChild(b);
  });
}

const PAGE_NAME = {
  announcements: 'Announcements', complaints: 'Resident Requests', hvac: 'A/C Temperature', history: 'A/C History',
  parking: 'Parking', emergency: 'Emergency Contacts', works: 'Active Works', documents: 'Building Documents',
  'service-reports': 'Service Reports', quotes: 'Quote Approvals', reports: 'Completed Works',
  'guide-tenant': 'Tenant Guide', 'guide-owner': 'Owner Guide', 'guide-committee': 'Committee Guide',
  users: 'Users', occupants: 'Occupants', cctv: 'CCTV', system: 'System', 'cost-dashboard': 'Cost Dashboard',
};

/* ── Emergency card content (fixed text, no live data) ── */
const EMG = {
  fire: {
    en: { t: 'Fire or smoke you can see:', lines: ['Leave the area now. Use the stairs, not the lift.'], c000: 'Call 000 when you are safe.' },
    ko: { t: '불이나 연기가 보이면:', lines: ['지금 그 자리를 떠나세요. 리프트 말고 계단을 이용하세요.'], c000: '안전한 곳에서 000에 전화하세요.' } },
  fire_alarm: {
    en: { t: 'Fire alarm sounding:', lines: ['Leave the building by the stairs. Do not use the lift.', 'If you see fire or smoke:'], c000: 'Call 000.' },
    ko: { t: '화재경보가 울리면:', lines: ['계단으로 건물을 나가세요. 리프트를 사용하지 마세요.', '불이나 연기가 보이면:'], c000: '000에 전화하세요.' } },
  smoke: {
    en: { t: 'Smoke or burning smell:', lines: ['Move away from the area.', 'If you see fire or smoke:'], c000: 'Call 000.', after: 'Then contact Building Management.' },
    ko: { t: '연기나 타는 냄새가 나면:', lines: ['그 자리에서 떨어지세요.', '불이나 연기가 보이면:'], c000: '000에 전화하세요.', after: '그다음 건물관리팀에 연락하세요.' } },
  gas: {
    en: { t: 'Gas smell:', lines: ['Do not use switches, lighters or phones near the smell. Leave the area.'], c000: 'Call 000 from a safe place.' },
    ko: { t: '가스 냄새가 나면:', lines: ['냄새 근처에서 스위치, 라이터, 휴대폰을 쓰지 말고 그 자리를 떠나세요.'], c000: '안전한 곳에서 000에 전화하세요.' } },
  medical: {
    en: { t: 'Someone is hurt or unwell:', lines: [], c000: 'Call 000 for an ambulance now.' },
    ko: { t: '사람이 다치거나 쓰러졌으면:', lines: [], c000: '지금 000에 전화해 구급차를 부르세요.' } },
  threat: {
    en: { t: 'Threat or break-in:', lines: ['Move to a safe place.', 'If anyone is in immediate danger or has been hurt:'], c000: 'Call 000 (Police).', after: 'Otherwise, tell Building Management.' },
    ko: { t: '위협이나 침입이 있으면:', lines: ['안전한 곳으로 이동하세요.', '즉각적인 위험이 있거나 다친 사람이 있으면:'], c000: '000(경찰)에 전화하세요.', after: '그 외에는 건물관리팀에 알려주세요.' } },
  lift_trapped: {
    en: { t: 'Someone trapped in the lift:', lines: ['Call the lift emergency number on the Emergency Contacts page.', 'Do not force the doors or try to climb out.', 'If anyone is injured, unwell or in immediate danger:'], c000: 'Call 000.' },
    ko: { t: '리프트에 사람이 갇혔으면:', lines: ['비상 연락처 페이지의 리프트 비상번호로 전화하세요.', '문을 강제로 열거나 혼자 빠져나오려 하지 마세요.', '다치거나 몸이 안 좋거나 즉각적인 위험이 있으면:'], c000: '000에 전화하세요.' } },
  lift_stuck: {
    en: { t: 'Lift stopped:', lines: ['If someone is inside, call the lift emergency number on the Emergency Contacts page. Do not force the doors.', 'If no one is inside, do not use it and tell Building Management.'] },
    ko: { t: '리프트가 멈췄으면:', lines: ['안에 사람이 있으면 비상 연락처 페이지의 리프트 비상번호로 전화하세요. 문을 강제로 열지 마세요.', '안에 사람이 없으면 사용하지 말고 건물관리팀에 알려주세요.'] } },
  water: { table: true },
  water_heavy: { table: true },
  water_electric: { table: true },
  sparks: {
    en: { t: 'Sparks or electrical smell:', lines: ['Keep away and do not touch anything.', 'If there is fire, smoke or immediate danger:'], c000: 'Call 000.', after: 'Contact Building Management urgently.' },
    ko: { t: '불꽃이나 전기 타는 냄새가 나면:', lines: ['가까이 가지 말고 아무것도 만지지 마세요.', '불, 연기, 즉각적인 위험이 있으면:'], c000: '000에 전화하세요.', after: '건물관리팀에 긴급 연락하세요.' } },
  power: {
    en: { t: 'Power outage:', lines: ['If someone is trapped in a lift, call the lift emergency number on the Emergency Contacts page.', 'Contact Building Management. The after-hours number is on the Emergency Contacts page.'] },
    ko: { t: '정전이면:', lines: ['리프트에 사람이 갇혔으면 비상 연락처 페이지의 리프트 비상번호로 전화하세요.', '건물관리팀에 연락하세요. 근무 시간 외 번호는 비상 연락처 페이지에 있습니다.'] } },
  exit_blocked: {
    en: { t: 'Blocked fire exit:', lines: ['Do not block or lock exits. Tell Building Management urgently.'] },
    ko: { t: '비상구가 막혀 있으면:', lines: ['비상구를 막거나 잠그면 안 됩니다. 건물관리팀에 바로 알려주세요.'] } },
  exit_light: {
    en: { t: 'Exit sign or emergency light not working:', lines: ['This is a safety fault. Please send a Request now so it can be fixed quickly.', 'If an exit is blocked or locked, tell Building Management urgently.'] },
    ko: { t: '비상구 표시등이나 비상등이 안 켜지면:', lines: ['안전 관련 고장입니다. 빨리 고칠 수 있도록 지금 Request로 알려주세요.', '비상구가 막혀 있거나 잠겨 있으면 건물관리팀에 바로 알려주세요.'] } },
  car_accident: {
    en: { t: 'Car park accident:', lines: ['If anyone is injured:'], c000: 'Call 000.', after: 'Then contact Building Management.' },
    ko: { t: '주차장 사고가 나면:', lines: ['다친 사람이 있으면:'], c000: '000에 전화하세요.', after: '그다음 건물관리팀에 연락하세요.' } },
};

const WATER = {
  en: { t: 'Water leak: what to do', rows: [
    ['Small leak', 'Check the area and contact Building Management.'],
    ['Heavy leak or burst pipe', 'Keep away from the area. Call Building Management urgently.'],
    ['Water near power, switchboard or electrical equipment', 'Do not go near it. Move to a safe place. If there is immediate danger, ', true]] },
  ko: { t: '누수: 이렇게 하세요', rows: [
    ['일반 누수', '피해 구역을 확인하고 건물관리팀에 연락하세요.'],
    ['심한 누수 또는 배관 파손', '그 구역에서 떨어지고 건물관리팀에 긴급 연락하세요.'],
    ['전기, 배전반, 전기설비 근처의 물', '가까이 가지 말고 안전한 곳으로 이동하세요. 즉각적인 위험이 있으면 ', true]] },
};

/* ── State (memory only) ── */
// Residents use English. The EN / 한국어 switch is shown to Building Management (admin) only.
// A question typed in Korean is still understood and answered in Korean.
const showLangSwitch = role === 'admin';
let lang = showLangSwitch && (navigator.language || '').toLowerCase().startsWith('ko') ? 'ko' : 'en';
let kb = null, index = null;
let allowedPages = null;
let permFailed = false;
let annCache = null;
const history = []; // last 2 turns: { q, intent }

const $ = id => document.getElementById(id);
const chat = $('arChat');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => new Date(d).toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' });

const canSubmit = ['admin', 'committee', 'owner', 'tenant'].includes(role) || (role === 'observer' && isUnitAssignedObserver);

function guidePage() {
  if (role === 'tenant') return 'guide-tenant';
  if (role === 'committee') return 'guide-committee';
  return 'guide-owner';
}

/* ── Read-only data ── */
async function loadAllowedPages() {
  if (allowedPages) return allowedPages;
  if (role === 'admin') { allowedPages = new Set(Object.keys(PAGE_NAME)); return allowedPages; }
  try {
    const { data, error } = await supabase.from('sidebar_permissions').select('page').eq('role', role).eq('allowed', true);
    if (error) throw error;
    allowedPages = new Set((data || []).map(r => r.page));
  } catch (e) {
    // Unknown permissions: show page links anyway. Each page still checks access itself.
    // Unknown permissions: show no page links (emergency guidance is shown separately).
    console.warn('[ask-redmyre] page permissions not loaded', e);
    permFailed = true;
    allowedPages = new Set();
  }
  return allowedPages;
}

async function loadAnnouncements() {
  if (annCache) return annCache;
  const { data, error } = await supabase
    .from('announcements')
    .select('id, title, content, category, created_at, archived, scheduled_at, push_sent, pinned')
    .not('archived', 'is', true)
    .or('scheduled_at.is.null,push_sent.is.true')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  annCache = (data || []).filter(a => !a.archived && (!a.scheduled_at || a.push_sent === true));
  return annCache;
}

async function loadMyRequests() {
  const { data, error, count } = await supabase
    .from('complaints')
    .select('id, title, category, status, created_at', { count: 'exact' })
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  return { rows: data || [], count: count ?? (data || []).length };
}

/* ── Rendering ── */
function scrollEnd() { chat.scrollTop = chat.scrollHeight; }

function addQ(text) {
  const d = document.createElement('div');
  d.className = 'ar-q';
  d.textContent = text;
  chat.appendChild(d); scrollEnd();
}

function addHTML(cls, html) {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  chat.appendChild(d); scrollEnd();
  return d;
}

function linkButtons(links, L) {
  const t = T[L];
  const btns = [], notes = [];
  (links || []).forEach((l, i) => {
    const page = l.page === '@guide' ? guidePage() : l.page;
    const label = l[L] || l.en;
    const writeReq = page === 'complaints' && /request/i.test(l.en) && /write/i.test(l.en);
    if (writeReq && !canSubmit) { notes.push(t.noReqBtn); return; }
    // Building Management does not write Requests to itself: show the requests page instead.
    if (writeReq && role === 'admin') {
      if (btns.some(b => b.includes('/pages/complaints.html'))) return;
      btns.push(`<a class="ar-btn${i > 0 ? ' ar-out' : ''}" href="/pages/complaints.html">${esc(L === 'ko' ? '입주자 요청 보기' : 'Open Resident Requests')}</a>`);
      return;
    }
    if (page === 'complaints' && role === 'admin' && btns.some(b => b.includes('/pages/complaints.html'))) return;
    if (!allowedPages.has(page)) { notes.push(t.pageNo(PAGE_NAME[page] || page)); return; }
    btns.push(`<a class="ar-btn${i > 0 ? ' ar-out' : ''}" href="/pages/${page}.html">${esc(label)}</a>`);
  });
  return (btns.length ? `<div class="ar-btns">${btns.join('')}</div>` : '') +
    notes.map(n => `<div class="ar-note">${esc(n)}</div>`).join('');
}

function srcLine(src, L, live) {
  if (!src && !live) return '';
  const t = T[L];
  return `<div class="ar-src">${t.src}: ${esc(src || '')}${live ? ' · ' + t.checked : ''}</div>`;
}

// Life or safety danger: focus on 000 and Emergency Contacts only, no Request button.
const NO_REQUEST = ['fire', 'fire_alarm', 'smoke', 'gas', 'medical', 'threat', 'lift_trapped', 'car_accident', 'water_electric', 'sparks'];
function requestAllowed(type) {
  return role !== 'admin' && !!allowedPages && canSubmit && allowedPages.has('complaints') && !NO_REQUEST.includes(type);
}

/* The card is shown before permissions load; add the Request button afterwards if allowed. */
function addRequestButton(card, type, L) {
  if (!card || card.querySelector('a[href="/pages/complaints.html"]') || !requestAllowed(type)) return;
  const row = card.querySelector('.ar-btns');
  if (row) row.insertAdjacentHTML('beforeend', `<a class="ar-btn ar-out" href="/pages/complaints.html">${esc(T[L].writeReq)}</a>`);
}

function renderEmergency(type, L) {
  const t = T[L];
  const pages = allowedPages || new Set();
  // The Emergency Contacts link is always offered in an emergency card; that page checks access itself.
  const contactsBtn = (!allowedPages || permFailed || pages.has('emergency'))
    ? `<a class="ar-btn" href="/pages/emergency.html">${esc(t.emgContacts)}</a>` : '';
  const reqBtn = requestAllowed(type)
    ? `<a class="ar-btn ar-out" href="/pages/complaints.html">${esc(t.writeReq)}</a>` : '';
  let body;
  if (EMG[type]?.table) {
    const w = WATER[L];
    const order = type === 'water_electric' ? [2, 1, 0] : type === 'water_heavy' ? [1, 2, 0] : [0, 1, 2];
    body = `<div class="ar-emg-title">${esc(w.t)}</div><table>` + order.map(i => {
      const [lvl, txt, has000] = w.rows[i];
      return `<tr><td class="ar-emg-lvl">${esc(lvl)}</td><td>${esc(txt)}${has000 ? `<a class="ar-emg-000" href="tel:000">${L === 'ko' ? '000에 전화하세요' : 'call 000'}</a>.` : ''}</td></tr>`;
    }).join('') + '</table>';
  } else {
    const c = EMG[type][L];
    body = `<div class="ar-emg-title">${esc(c.t)}</div>` + c.lines.map(x => `<div>${esc(x)}</div>`).join('') +
      (c.c000 ? `<div class="ar-emg-big"><a href="tel:000">${esc(c.c000)}</a></div>` : '') +
      (c.after ? `<div>${esc(c.after)}</div>` : '');
  }
  return addHTML('ar-emg', body + `<div class="ar-emg-common">${esc(t.emgCommon)}</div><div class="ar-btns">${contactsBtn}${reqBtn}</div>`);
}

function renderMini(L) {
  const t = T[L];
  const link = (!allowedPages || permFailed || allowedPages.has('emergency')) ? ` <a href="/pages/emergency.html">${esc(t.emgContacts)}</a>` : '';
  addHTML('ar-emg-mini', esc(t.emgMini) + link);
}

function textOf(it, L) {
  const txt = it[L] || it.en || T[L].noinfo;
  // Admin: "send a Request and Building Management will reply" makes no sense for Building Management.
  if (role === 'admin' && it.mode === 'noinfo' && /send a Request and they will reply|Request를 보내 주시면 건물관리팀이 답변/.test(txt)) return T[L].admNoinfo;
  return txt;
}

// Intent role from the question bank: ALL / OWN / NONE = anyone may ask (NONE intents are refusals),
// ADM = committee and Building Management features, ADMIN = Building Management only.
const SHARED_PAGES = ['works', 'reports', 'service-reports', 'quotes', 'cost-dashboard'];
// Requests and A/C pages show non-admin roles (committee included) only their own items under RLS,
// so a full list or count from those pages is Building Management only.
const OWN_ONLY_PAGES = ['complaints', 'hvac'];
function bmOnlyList(it) {
  return it.role === 'ADM' && it.mode === 'phase2' && OWN_ONLY_PAGES.includes((it.links || [])[0]?.page);
}
function notFoundText(L) { return role === 'admin' ? T[L].admNotFound : T[L].notFound; }

function roleAllowed(it) {
  if (it.role === 'ADMIN') return role === 'admin';
  if (it.role === 'ADM') {
    if (role === 'admin') return true;
    if (role === 'committee' && !bmOnlyList(it)) return true;
    // A list or how-to answer that points to a shared building page (works, reports, quotes): allowed for any role
    // that can open that page. Requests and A/C pages show residents only their own items, so not those.
    const page = (it.links || [])[0]?.page;
    return (it.mode === 'phase2' || it.mode === 'answer') && SHARED_PAGES.includes(page) && !!allowedPages && !permFailed && allowedPages.has(page);
  }
  return true;
}

async function renderIntent(it, part, L) {
  const t = T[L];
  // Building Management (admin) can see everything in the BMS: send it to the real page instead of a refusal.
  if (role === 'admin' && it.adm) {
    addHTML('ar-a', `<p>${esc(it.adm[L] || it.adm.en)}</p>` + linkButtons(it.adm.links, L));
    return;
  }
  // Observers can view Quote Approvals but cannot vote or comment: answer with that limit instead of how-to steps.
  if (role === 'observer' && it.obs) {
    addHTML('ar-a', `<p>${esc(it.obs[L] || it.obs.en)}</p>` + linkButtons(it.obs.links, L));
    return;
  }
  if (!roleAllowed(it) && it.mode !== 'refuse') {
    addHTML('ar-a', `<p>${esc(bmOnlyList(it) ? t.notForRoleBM : t.notForRole)}</p>`);
    return;
  }
  switch (it.mode) {
    case 'answer':
    case 'refuse':
    case 'unknown':
    case 'phase2':
    case 'noinfo': {
      const main = (it.links || [])[0];
      const mainPage = main && (main.page === '@guide' ? guidePage() : main.page);
      if (it.mode === 'answer' && mainPage && mainPage !== 'complaints' && !allowedPages.has(mainPage)) {
        // The answer depends on a page this account cannot open: say so instead of giving steps.
        addHTML('ar-a', `<p>${esc(t.pageNo(PAGE_NAME[mainPage] || mainPage))} ${esc(t.askBM)}</p>` + linkButtons((it.links || []).slice(1), L));
        return;
      }
      const box = addHTML('ar-a', `<p>${esc(textOf(it, L))}</p>` + linkButtons(it.links, L) + srcLine(it.src, L, false));
      if (it.mode === 'noinfo') await addRelatedNotices(box, it, part, L);
      return;
    }
    case 'oos':
      addHTML('ar-a', `<p>${esc(t.oos)}</p>`); return;
    case 'clarify':
      addHTML('ar-a', `<p>${esc(t.clarify)}</p>`); return;
    case 'help':
      addHTML('ar-a', `<p>${esc(t.helpIntro)}</p><ul>${t.help.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`); return;
    case 'emergency':
      return; // card already shown
    case 'live':
      return renderLive(it, part, L);
    default:
      addHTML('ar-a', `<p>${esc(t.noinfo)}</p>` + linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }], L));
  }
}

// For questions without an approved answer, show matching current notices if there are any.
async function addRelatedNotices(box, it, part, L) {
  if (permFailed || !allowedPages || !allowedPages.has('announcements')) return;
  try {
    const anns = await loadAnnouncements();
    const found = E.searchAnnouncements(anns, part, it.topic || []).slice(0, 2);
    if (!found.length) return;
    const item = a => `<li><span class="ar-date">${esc(fmtDate(a.created_at))}</span> · ${esc(a.title)}</li>`;
    box.insertAdjacentHTML('beforeend', `<p>${esc(T[L].related)}</p><ul>${found.map(item).join('')}</ul>` +
      linkButtons([{ page: 'announcements', en: 'Open Announcements', ko: '공지 보기' }], L));
  } catch (e) { /* notices are optional here */ }
}

const REQ_KINDS = [
  { en: 'A/C', ko: '에어컨', q: /\b(a\/?c|ac|aircon|air ?con\w*|hvac|heating|cooling|temperature)\b|에어컨|냉난방|온도/i, r: /hvac|a\/?c\b|\bac\b|air ?con|aircon|temperature|heating|cooling|에어컨|냉난방|온도/i },
  { en: 'lift', ko: '리프트', q: /\b(lifts?|elevators?)\b|리프트|엘리베이터|승강기/i, r: /lift|elevator|리프트|엘리베이터|승강기/i },
  { en: 'leak or plumbing', ko: '누수·배관', q: /\b(leak\w*|plumb\w*|pipes?|water)\b|누수|배관|물이/i, r: /leak|plumb|pipe|water|누수|배관/i },
  { en: 'access card', ko: '출입카드', q: /\b(fob|access card|swipe card|card|access)\b|출입카드|카드|리모컨/i, r: /access|security|fob|card|출입|카드|리모컨/i },
];

async function renderLive(it, part, L) {
  const t = T[L];
  const wait = addHTML('ar-typing', esc(t.loading));
  try {
    if (it.live === 'my_requests') {
      const { rows, count } = await loadMyRequests();
      wait.remove();
      const links = [{ page: 'complaints', en: 'Open My Requests', ko: '내 요청 보기' }];
      if (!rows.length) { addHTML('ar-a', `<p>${esc(t.reqNone)}</p>` + linkButtons(links, L)); return; }
      // Asked about one kind of request (A/C, lift, leak, access): show only those, never another kind.
      const kind = REQ_KINDS.find(k => k.q.test(part));
      let shownRows = rows, head = t.reqList(count);
      if (kind) {
        shownRows = rows.filter(r => kind.r.test(`${r.category || ''} ${r.title || ''}`));
        if (!shownRows.length) { addHTML('ar-a', `<p>${esc(t.reqKindNone(kind[L]))}</p>` + linkButtons(links, L) + srcLine('Resident Requests', L, true)); return; }
        head = t.reqKindList(kind[L]);
      }
      const list = shownRows.map(r => `<li><span class="ar-date">${esc(fmtDate(r.created_at))}</span> · ${esc(r.title || '-')} · <b>${esc(t.status[r.status] || r.status || '')}</b></li>`).join('');
      addHTML('ar-a', `<p>${esc(head)}</p><ul>${list}</ul>` + linkButtons(links, L) + srcLine('Resident Requests', L, true));
      return;
    }
    if (!permFailed && !allowedPages.has('announcements')) { wait.remove(); addHTML('ar-a', `<p>${esc(t.pageNo('Announcements'))}</p>`); return; }
    const anns = await loadAnnouncements();
    wait.remove();
    const links = [{ page: 'announcements', en: 'Open Announcements', ko: '공지 보기' }];
    const item = a => `<li><span class="ar-date">${esc(fmtDate(a.created_at))}</span> · ${esc(a.title)}</li>`;
    if (it.live === 'ann_latest') {
      if (!anns.length) { addHTML('ar-a', `<p>${esc(t.annEmpty)}</p>` + linkButtons(links, L)); return; }
      const top = [...anns].sort((x, y) => (y.pinned === true) - (x.pinned === true) || new Date(y.created_at) - new Date(x.created_at)).slice(0, 3);
      addHTML('ar-a', `<p>${esc(t.annLatest)}</p><ul>${top.map(item).join('')}</ul>` + linkButtons(links, L) + srcLine('Announcements', L, true));
      return;
    }
    const found = E.searchAnnouncements(anns, part, it.topic || []).slice(0, 3);
    // Repair questions: never give a finish date that no notice shows.
    const repair = it.note === 'repair';
    if (!found.length) {
      addHTML('ar-a', `<p>${esc(repair ? t.repairNone : t.annNone)}</p>` + linkButtons(links, L) + srcLine('Announcements', L, true));
      return;
    }
    const dated = found.some(a => E.hasFinishDate(`${a.title || ''} ${a.content || ''}`));
    const note = repair && !dated ? `<p>${esc(t.repairNoDate)}</p>` : '';
    addHTML('ar-a', `<p>${esc(t.annFound)}</p><ul>${found.map(item).join('')}</ul>` + note + linkButtons(links, L) + srcLine('Announcements', L, true));
  } catch (e) {
    wait.remove();
    console.error('[ask-redmyre] read failed', e);
    const page = it.live === 'my_requests' ? 'complaints' : 'announcements';
    addHTML('ar-a', `<p>${esc(t.loadErr)}</p>` + linkButtons([{ page, en: PAGE_NAME[page], ko: PAGE_NAME[page] }], L));
  }
}

function renderTopics(L, withReq) {
  const t = T[L];
  const box = addHTML('ar-a ar-topics', `<div class="ar-suggest"></div>`);
  const wrap = box.querySelector('.ar-suggest');
  t.chips.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c;
    b.addEventListener('click', () => CHIP_Q[L][i] === '#ac' ? renderAcMenu(L) : ask(CHIP_Q[L][i]));
    wrap.appendChild(b);
  });
  if (withReq && role !== 'admin') box.insertAdjacentHTML('beforeend', linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }], L));
}

function renderSuggestions(results, L) {
  const t = T[L];
  results = results.filter(r => { const x = index.byId.get(r.id); return x && !['oos', 'refuse', 'emergency'].includes(x.mode) && x.id !== 'OOS-05'; });
  results = results.filter((r, i) => !results.slice(0, i).some(p => sameAnswer(p.id, r.id)));
  if (!results.length) { addHTML('ar-a', `<p>${esc(notFoundText(L))}</p>`); renderTopics(L, true); return; }
  const box = addHTML('ar-a', `<p>${esc(t.mean)}</p><div class="ar-suggest"></div>`);
  const wrap = box.querySelector('.ar-suggest');
  results.forEach(r => {
    const it = index.byId.get(r.id);
    if (!it || !roleAllowed(it)) return;
    const ex = it.examples.find(x => E.detectLang(x) === L) || it.examples[0];
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = ex;
    b.addEventListener('click', () => ask(ex));
    wrap.appendChild(b);
  });
  box.insertAdjacentHTML('beforeend', linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }], L));
}

function sameAnswer(a, b) {
  const x = index.byId.get(a), y = index.byId.get(b);
  if (!x || !y) return false;
  const sig = i => [i.mode, i.live || '', i.en || '', (i.links || []).map(l => l.page).sort().join(',')].join('|');
  return sig(x) === sig(y) || (x.mode === 'refuse' && y.mode === 'refuse');
}

/* ── Main pipeline ── */
let busy = false;
async function ask(raw) {
  const text = String(raw || '').trim();
  if (!text || busy) return;
  busy = true; $('arSend').disabled = true;
  try {
    const L = E.detectLang(text) === 'ko' ? 'ko' : (/[a-z]/i.test(text) ? 'en' : lang);
    const sensitive = E.detectSensitive(text);
    const em = E.detectEmergency(text) || (index ? E.contextEmergency(index, text, history) : null);
    if (sensitive) {
      // Do not show or keep the text, but never skip the emergency check.
      addQ(L === 'ko' ? '(개인정보가 포함되어 숨김)' : '(hidden: private details)');
      if (em && !em.collapsed) renderEmergency(em.primary, L);
      addHTML('ar-a', `<p>${esc(T[L].sensitive)}</p>`);
      return;
    }
    addQ(text);

    // 1. Emergency first (asymmetric rule). Needs no data from the database.
    const shown = new Set();
    let card = null;
    if (em && !em.collapsed) { card = renderEmergency(em.primary, L); shown.add(em.primary); }
    else if (em && em.collapsed) { renderMini(L); }
    await loadAllowedPages();
    if (card) addRequestButton(card, em.primary, L);

    if (!index) { if (!shown.size) addHTML('ar-a', `<p>${esc(T[L].kbErr)}</p>`); return; }

    // Greetings, thanks and "what can you do": a friendly reply with topic buttons.
    // "No, I mean ...": drop the lead-in and answer the real question.
    const whole = E.smallTalkCombo(text);
    const fr = E.stripFrustration(text);
    const ld = E.stripLead(fr.text);
    const q = ld.text.replace(/^[\s,.!?~]+/, '') || '';
    const st = !em ? (whole || (q ? E.smallTalkCombo(q) : (fr.frustrated ? 'sorry' : 'greet'))) : null;
    if (st) {
      if (st === 'what') addHTML('ar-a', `<p>${esc(T[L].helpIntro)}</p><ul>${T[L].help.map(h => `<li>${esc(h)}</li>`).join('')}</ul>`);
      else if (st === 'human') addHTML('ar-a', `<p>${esc(T[L].st.human)}</p>` + linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }, { page: 'emergency', en: 'Emergency Contacts', ko: '비상 연락처' }], L));
      else addHTML('ar-a', `<p>${esc(T[L].st[st])}</p>`);
      if (!['thanks', 'bye', 'human'].includes(st)) renderTopics(L, false);
      return;
    }
    // Just "A/C" or "에어컨" on its own: show the A/C options.
    if (!em && /^(the |my )?(a\/?c|aircon|air ?con|air ?conditioning|air ?conditioner|hvac|에어컨|냉난방|냉방|난방)\s*[?？.!]*$/i.test(q.trim())) { renderAcMenu(L, false); return; }
    if (fr.frustrated && !shown.size) addHTML('ar-a', `<p>${esc(T[L].sorryLine)}</p>`);

    // 2. Split and answer (max 3).
    const { parts, extra } = E.planParts(index, q);
    let last = null, keep = null;
    for (const part of parts) {
      const r = E.resolveTurn(index, part, history);
      if (r.why) {
        // Never invent a reason: a rule gets "not allowed, no reason recorded", anything else "no reason recorded".
        const isRule = r.it.mode === 'refuse' || r.it.rule === true;
        if (!shown.size) addHTML('ar-a', `<p>${esc(isRule ? T[L].why : T[L].whyInfo)}</p>` + linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }], L));
        last = r.it.id; keep = history.slice(-1)[0]?.q || part;
        continue;
      }
      if (r.clarify) { if (!shown.size) addHTML('ar-a', `<p>${esc(T[L].whichOne)}</p>`); continue; }
      if (r.special) {
        const reqBtn = linkButtons([{ page: 'complaints', en: T.en.writeReq, ko: T.ko.writeReq }], L);
        const hol = /public holidays?|holidays?|christmas|easter|new year|anzac|boxing day|good friday|australia day|king'?s birthday|labou?r day|공휴일|명절|연휴|크리스마스|설날|추석/i.test(part);
        if (shown.size) { /* emergency card already shown */ }
        else if (hol && r.it && r.it.cat === 'HVAC') addHTML('ar-a', `<p>${esc(T[L].holiday)}</p><p>${esc(T[L].holidayAc)}</p>` + reqBtn);
        else if (hol) addHTML('ar-a', `<p>${esc(T[L].holiday)}</p>`);
        else addHTML('ar-a', `<p>${esc(T[L].special)}</p>` + reqBtn);
        last = r.it.id; keep = history.slice(-1)[0]?.q || part;
        continue;
      }
      if (r.sameDays) {
        if (!shown.size) addHTML('ar-a', `<p>${esc(T[L].sameDays)}</p>`);
        last = r.it.id; keep = history.slice(-1)[0]?.q || part;
        continue;
      }
      const res = r.res;
      const top = res[0];
      let b = top ? E.band(top.score) : 'low';
      // Two different answers almost tied: ask instead of guessing.
      if (b === 'high' && res[1] && top.score - res[1].score < 0.04 && !sameAnswer(top.id, res[1].id)) b = 'mid';
      // "Hi, I own suite 304": a greeting with a statement and no clear question.
      if (b !== 'high' && !shown.size && ld.greeted && parts.length === 1 && !/[?？]/.test(text)) { addHTML('ar-a', `<p>${esc(T[L].st.greet)}</p>`); renderTopics(L, false); continue; }
      if (b === 'low') {
        if (shown.size) continue;
        // A weak match is still offered as "did you mean" buttons instead of a dead end.
        const near = E.relevantSuggestions(index, part, E.nearMiss(res)).filter(r => { const x = index.byId.get(r.id); return x && roleAllowed(x) && x.mode !== 'emergency'; });
        if (near.length) renderSuggestions(near, L);
        else { addHTML('ar-a', `<p>${esc(notFoundText(L))}</p>`); renderTopics(L, true); }
        continue;
      }
      const it = index.byId.get(top.id);
      if (it.emg && !shown.size && !(em && em.collapsed && it.mode !== 'emergency')) {
        renderEmergency(it.emg, L); shown.add(it.emg);
      }
      if (b === 'mid') {
        if (it.mode !== 'emergency' && !shown.size) {
          const rel = E.relevantSuggestions(index, part, res);
          if (rel.length) renderSuggestions(rel, L); else { addHTML('ar-a', `<p>${esc(notFoundText(L))}</p>`); renderTopics(L, true); }
        }
        continue;
      }
      if (r.day && it.days && roleAllowed(it)) {
        // Day-specific answer ("and on Saturday?").
        const lines = r.day === 'weekend' ? [it.days.sat, it.days.sun] : [it.days[r.day]];
        addHTML('ar-a', `<p>${esc(lines.map(x => x[L] || x.en).join(' '))}</p>` + srcLine(it.src, L, false));
      } else {
        await renderIntent(r.links ? { ...it, links: r.links } : it, part, L);
      }
      last = it.id; keep = r.keep;
    }
    if (extra) addHTML('ar-a', `<p>${esc(T[L].more(extra))}</p>`);

    if (last) history.push({ q: keep || text, intent: last });
    else if (card) history.push({ q: E.detectEmergency(text) ? text : (history.slice(-1)[0]?.q || text), intent: null, em: true });
    while (history.length > 2) history.shift();
  } finally {
    busy = false; $('arSend').disabled = false;
    $('arInput').focus();
  }
}

/* ── Language ── */
function applyLang() {
  const t = T[lang];
  const greet = document.getElementById('arGreeting');
  if (greet && chat.children.length === 1) greet.innerHTML = `<p>${esc(t.hello)}</p>`;
  document.querySelectorAll('.ar-lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
  $('arHeaderSub').textContent = t.sub;
  $('arScope').textContent = t.scope;
  $('arInput').placeholder = showLangSwitch ? t.placeholder : T.en.placeholderEn;
  $('arSend').textContent = t.ask;
  $('arFoot').textContent = t.foot;
  const chips = $('arChips');
  chips.innerHTML = '';
  t.chips.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = c;
    b.addEventListener('click', () => ask(CHIP_Q[lang][i]));
    chips.appendChild(b);
  });
}

document.querySelectorAll('.ar-lang-btn').forEach(b => b.addEventListener('click', () => { lang = b.dataset.lang; applyLang(); }));
const langBox = document.querySelector('.ar-lang');
if (langBox && !showLangSwitch) langBox.style.display = 'none';
$('arForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('arInput').value;
  $('arInput').value = '';
  ask(v);
});

/* ── Start ── */
// This menu line has no data-page, so mark it active here (layout.js is not changed).
const navAsk = document.getElementById('navAskRedmyre');
if (navAsk) {
  navAsk.classList.add('active');
  const grp = navAsk.closest('details');
  if (grp) grp.open = true;
}
applyLang();
try {
  const res = await fetch('/data/ask-redmyre.json?v=20261211q');
  kb = await res.json();
  kb.intents = kb.intents.filter(i => i.mode !== 'skip');
  index = E.buildIndex(kb);
  addHTML('ar-a', `<p>${esc(T[lang].hello)}</p>`).id = 'arGreeting';
} catch (e) {
  console.error('[ask-redmyre] knowledge file failed', e);
  await loadAllowedPages().catch(() => { allowedPages = new Set(); });
  index = null;
  addHTML('ar-a', `<p>${esc(T[lang].kbErr)}</p>`);
  renderMini(lang);
}
