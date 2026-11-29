
(() => {
  'use strict';

  function initGuide() {
  const TOPICS = {
    announcements:{icon:'📢',title:'Announcements',route:'/pages/announcements.html',desc:'Read current building notices.',flow:['Active / Archived','Open notice','Read details'],steps:[
      'Choose <strong>Active</strong> or <strong>Archived</strong>.',
      'Select the notice you need.',
      'Read the notice details and open any attached file.'
    ]},
    requests:{icon:'📬',title:'Resident Requests',route:'/pages/complaints.html',desc:'Submit a repair or issue report.',flow:['New Request','Complete form','Submit'],steps:[
      'Select <strong>+ New Request</strong>.',
      'Choose a <strong>Category</strong>. Your unit may appear automatically; select a unit only if the page asks.',
      'Enter the <strong>Subject</strong> and <strong>Details</strong>. Add a photo if needed, then select <strong>Submit</strong>.'
    ]},
    ac:{icon:'❄️',title:'A/C Request',route:'/pages/hvac.html',desc:'Adjust your tenancy temperature.',flow:['Confirm unit','Adjust 0.5°C','Request'],steps:[
      'Check <strong>Your Locations</strong> and choose your suite if more than one is listed. If no unit is linked, select your <strong>Floor</strong> and <strong>Tenancy</strong>.',
      'Check the <strong>Current Setpoint</strong>. Move the slider or tap − / +. Each step is <strong>0.5°C</strong>. The allowed range is shown on screen.',
      'When the target is correct, tap <strong>Request [temperature]°C</strong>. Check the status message.'
    ]},
    parking:{icon:'🚗',title:'Parking Management',route:'/pages/parking.html',desc:'Report parking issues or check a plate.',flow:['Number plate','Location / issue','Report Now'],steps:[
      'Enter the vehicle <strong>Number Plate</strong>.',
      'Choose <strong>Entry, Ground Floor, B1</strong> or <strong>B2</strong>. The violation choices then appear below. Select one.',
      'Add a comment or photo if needed, then select <strong>Report Now</strong>.'
    ]},
    emergency:{icon:'📞',title:'Emergency Contacts',route:'/pages/emergency.html',desc:'Find emergency and service contacts.',flow:['Call 000','Building contact','Service contact'],steps:[
      'For a life-threatening emergency, call <strong>000</strong> first.',
      'For building matters, use the Building Management contact card.',
      'Search or open a Building Services category to find the contractor.'
    ]},
    works:{icon:'🔧',title:'Active Works',route:'/pages/works.html',desc:'Follow current works and progress.',flow:['Select work','View scope','Track status'],steps:[
      'Select a work card to open its details.',
      'Read the work description, scope and any information shown.',
      'Follow the progress line: <strong>Scheduled → In Progress → Completed</strong>.'
    ]},
    completed:{icon:'✅',title:'Completed Works',route:'/pages/reports.html',desc:'Find completed jobs and documents.',flow:['Filter list','Find job','Open file'],steps:[
      'Set the period, category or work type filters.',
      'Find the completed work in the list.',
      'Open the work record and select <strong>View</strong> for an attachment.'
    ]},
    cost:{icon:'📊',title:'Cost Report',route:'/pages/cost-dashboard.html',desc:'Review spending by month and project.',flow:['Summary','Monthly chart','Month details'],steps:[
      'Choose a reporting period and review the summary cards.',
      'Use <strong>Inc GST / Ex GST</strong> to change the chart values.',
      'Select a month bar to open its project and cost details.'
    ]},
    service:{icon:'🧾',title:'Service Reports',route:'/pages/service-reports.html',desc:'Browse lift, HVAC, fire and garage records.',flow:['Choose category','Find report','View'],steps:[
      'Choose <strong>Overview, Lift, HVAC, Fire</strong> or <strong>Garage</strong>.',
      'Find the report in the selected category.',
      'Select the report to open its details.'
    ]},
    quotes:{icon:'💰',title:'Quote Approvals',route:'/pages/quotes.html',desc:'Review quotes and cast your committee vote.',flow:['Open voting','Review quote','Vote'],steps:[
      'Open the project in <strong>Current Voting</strong>.',
      'Review the vendor, amount, scope and attachments. Select a vendor when there are multiple quotes.',
      'Choose <strong>Approve, Hold</strong> or <strong>Decline</strong>. Check that your vote is recorded.'
    ]}
  };

  const ROLE_TOPICS = {
    tenant:['announcements','requests','ac','parking','emergency','works'],
    owner:['announcements','requests','ac','parking','emergency','works','completed','cost','service'],
    committee:['announcements','requests','ac','parking','emergency','quotes','works','completed','cost','service'],
    observer:['announcements','requests','ac','parking','emergency','quotes','works','completed','cost','service']
  };

  const esc = value => String(value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);

  const rect = (x,y,w,h,fill,stroke='#dbe5ef',rx=9) =>
    '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.5"/>';
  const line = (x1,y1,x2,y2,color='#c6d5e5',width=2,dash='') =>
    '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'" stroke-width="'+width+'" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
  const txt = (x,y,value,size=14,color='#36516f',weight=600) =>
    '<text x="'+x+'" y="'+y+'" font-family="Arial,sans-serif" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+esc(value)+'</text>';
  const circ = (x,y,n) =>
    '<circle cx="'+x+'" cy="'+y+'" r="16" fill="#2169d8" stroke="#fff" stroke-width="3"/>'+
    '<text x="'+x+'" y="'+(y+5)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#fff">'+n+'</text>';
  const pill = (x,y,w,label,active=false) =>
    rect(x,y,w,30,active?'#2563eb':'#fff',active?'#2563eb':'#cddbea',15)+txt(x+w/2,y+20,label,12,active?'#fff':'#516b87',700).replace('<text ','<text text-anchor="middle" ');
  const field = (x,y,w,label,value) =>
    txt(x,y,label,11,'#74889e',700)+rect(x,y+8,w,34,'#fff','#d9e4ef',6)+txt(x+10,y+30,value,12,'#344f6d',600);
  const base = (title,body) =>
    '<svg viewBox="0 0 760 430" role="img" aria-label="'+esc(title)+' screen guide" xmlns="http://www.w3.org/2000/svg">'+
    '<rect x="1" y="1" width="758" height="428" rx="15" fill="#f1f6fb"/>'+
    rect(18,18,724,394,'#fff','#cfdeed',14)+
    '<path d="M32 18h696a14 14 0 0 1 14 14v38H18V32a14 14 0 0 1 14-14" fill="#e9f1f8"/>'+
    '<circle cx="42" cy="43" r="5" fill="#9db0c5"/><circle cx="60" cy="43" r="5" fill="#9db0c5"/><circle cx="78" cy="43" r="5" fill="#9db0c5"/>'+
    txt(100,49,'REDMYRE BMS  /  '+title.toUpperCase(),15,'#244a70',800)+
    body+'</svg>';

  function diagram(id, readOnly=false) {
    let b='';
    if(id==='announcements'){
      b = pill(48,94,90,'Active',true)+pill(146,94,105,'Archived')+
        rect(48,140,335,82,'#f8fbff','#dce7f2',9)+txt(66,166,'📌  Building notice',14,'#23496e',800)+txt(66,190,'Title · date · short message',11,'#7890a9',500)+
        rect(48,234,335,68,'#fff','#dce7f2',9)+txt(66,260,'Maintenance notice',14,'#23496e',800)+txt(66,282,'Date · affected area',11,'#7890a9',500)+
        rect(407,94,307,208,'#f8fbff','#cbdced',10)+txt(426,120,'NOTICE DETAILS',13,'#244a70',800)+
        field(426,141,126,'DATE','Notice date')+field(568,141,126,'TIME','Scheduled time')+
        field(426,201,126,'AREA','Affected area')+field(568,201,126,'FILES','Photos / PDF')+
        circ(38,108,1)+circ(38,170,2)+circ(390,113,3)+
        txt(49,346,'Select a notice to open its detail view.',13,'#607b96',600);
    } else if(id==='requests'){
      b = rect(42,94,205,286,'#f8fbff','#dce7f2',10)+txt(60,121,'MY REQUESTS',14,'#244a70',800)+
        rect(60,138,169,34,'#2563eb','#2563eb',7)+txt(144,160,'+ New Request',13,'#fff',800).replace('<text ','<text text-anchor="middle" ')+
        rect(60,190,169,54,'#fff','#dce7f2',7)+txt(72,213,'Noise / Vibration',12,'#345370',700)+txt(72,232,'Open · request status',10,'#8295a9',500)+
        rect(60,254,169,54,'#fff','#dce7f2',7)+txt(72,277,'Plumbing issue',12,'#345370',700)+txt(72,296,'Submitted · request status',10,'#8295a9',500)+
        rect(270,94,444,286,'#f8fbff','#cbdced',10)+txt(290,121,'NEW REQUEST',14,'#244a70',800)+
        field(290,139,180,'CATEGORY','Choose a category')+field(484,139,210,'YOUR LOCATION / UNIT','Auto-filled or select unit')+
        field(290,198,404,'SUBJECT','Brief description of the issue')+
        txt(290,260,'DETAILS',11,'#74889e',700)+rect(290,269,404,48,'#fff','#d9e4ef',6)+txt(302,290,'Location, time, frequency…',11,'#71869e',500)+
        pill(290,329,104,'📷 Camera')+pill(403,329,116,'📁 Photo / PDF')+
        rect(594,329,100,34,'#2563eb','#2563eb',7)+txt(644,351,'Submit →',12,'#fff',800).replace('<text ','<text text-anchor="middle" ')+
        circ(48,155,1)+circ(257,150,2)+circ(709,345,3);
    } else if(id==='ac' && readOnly){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+
        txt(64,122,'FLOOR',11,'#71889f',800)+
        pill(64,136,78,'Level 1')+pill(148,136,78,'Level 2',true)+pill(232,136,78,'Level 3')+
        pill(64,174,78,'Level 4')+pill(148,174,78,'Level 5')+pill(232,174,78,'Level 6')+
        txt(64,239,'TENANCY',11,'#71889f',800)+
        pill(64,252,48,'A',true)+pill(120,252,48,'B')+pill(176,252,48,'C')+pill(232,252,48,'D')+
        pill(64,288,48,'E')+pill(120,288,48,'F')+pill(176,288,48,'G')+pill(232,288,48,'H')+
        rect(338,112,354,128,'#fff','#dbe5ef',10)+txt(360,139,'SUITE CURRENT SETTING',12,'#284d72',800)+
        txt(360,191,'21.0°C',38,'#183d67',900)+
        rect(338,255,354,96,'#fff','#dbe5ef',10)+txt(360,282,'TEMPERATURE LIMITS',12,'#284d72',800)+
        field(360,296,135,'MIN','18°C')+field(515,296,155,'MAX','25°C')+
        txt(64,334,'Read-only view · no request button',11,'#7c91a7',600)+
        circ(48,146,1)+circ(318,169,2)+circ(700,278,3);
    } else if(id==='ac'){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+
        rect(60,112,228,274,'#fff','#dbe5ef',10)+
        txt(78,139,'YOUR LOCATIONS',12,'#284d72',900)+
        rect(78,151,192,53,'#eaf3ff','#c9def3',8)+txt(92,175,'Unit 3A',14,'#244b72',800)+txt(92,192,'Level 3 · Tenancy A',10,'#70869e',600)+
        txt(78,218,'OR SELECT MANUALLY',9,'#8094a8',800)+
        txt(78,230,'FLOOR',9,'#8396a9',800)+
        pill(78,234,55,'L1')+pill(139,234,55,'L2',true)+pill(200,234,55,'L3')+
        pill(78,266,55,'L4')+pill(139,266,55,'L5')+pill(200,266,55,'L6')+
        txt(78,312,'TENANCY',9,'#8396a9',800)+
        pill(78,318,35,'A',true)+pill(119,318,35,'B')+pill(160,318,35,'C')+pill(201,318,35,'D')+
        pill(78,350,35,'E')+pill(119,350,35,'F')+pill(160,350,35,'G')+pill(201,350,35,'H')+
        rect(309,112,391,254,'#fff','#dbe5ef',10)+
        txt(329,139,'TEMPERATURE ADJUSTMENT',13,'#284d72',900)+txt(329,159,'Drag the slider to adjust the temperature',10,'#8295a9',600)+
        rect(329,172,350,58,'#f8fbff','#dce7f2',8)+txt(348,193,'CURRENT SETPOINT',9,'#7c91a7',800)+txt(348,218,'21.0°C',24,'#183d67',900)+
        txt(329,254,'ADJUST TARGET',10,'#72879e',800)+
        rect(329,265,350,12,'#dce8f4','#dce8f4',7)+rect(488,265,12,12,'#2563eb','#2563eb',6)+
        txt(329,295,'Allowed range shown on screen',9,'#7c91a7',600)+
        rect(329,307,38,31,'#f1f6fb','#dce7f2',7)+txt(348,328,'−',20,'#365675',800).replace('<text ','<text text-anchor="middle" ')+
        txt(504,328,'0.5°C per step',10,'#637a93',700).replace('<text ','<text text-anchor="middle" ')+
        rect(641,307,38,31,'#eaf3ff','#bfd8f3',7)+txt(660,328,'+',20,'#2563eb',800).replace('<text ','<text text-anchor="middle" ')+
        rect(329,344,350,20,'#2563eb','#2563eb',6)+txt(504,358,'Request 21.5°C  →',12,'#fff',800).replace('<text ','<text text-anchor="middle" ')+
        circ(48,174,1)+circ(693,269,2)+circ(693,352,3);
    } else if(id==='parking'){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+
        field(68,117,280,'NUMBER PLATE','ABC 123')+
        txt(68,185,'LOCATION',11,'#74889e',800)+pill(68,197,90,'Entry',true)+pill(166,197,115,'Ground Floor')+pill(289,197,55,'B1')+pill(352,197,55,'B2')+
        txt(68,258,'VIOLATION TYPE',11,'#74889e',800)+
        pill(68,270,174,'Someone else’s bay')+pill(250,270,128,'Disabled bay')+pill(386,270,122,'Loading bay')+
        field(68,325,310,'COMMENTS (OPTIONAL)','Add details')+pill(394,333,108,'📷 Camera')+pill(510,333,125,'📁 Photo / PDF')+
        rect(592,115,100,39,'#2563eb','#2563eb',8)+txt(642,140,'Report Now',13,'#fff',800).replace('<text ','<text text-anchor="middle" ')+
        circ(50,130,1)+circ(48,211,2)+circ(705,134,3);
    } else if(id==='emergency'){
      b = rect(44,92,672,67,'#fff1f1','#fecaca',10)+txt(66,120,'LIFE-THREATENING EMERGENCY?',12,'#a32020',900)+txt(66,148,'Call 000 immediately',20,'#b91c1c',900)+pill(586,108,108,'Call 000',true)+
        rect(44,174,326,92,'#f8fbff','#dce7f2',10)+txt(64,201,'BUILDING MANAGEMENT',12,'#284d72',800)+txt(64,226,'Building Manager',14,'#365675',700)+pill(260,214,86,'Call / Email')+
        rect(388,174,328,92,'#f8fbff','#dce7f2',10)+txt(408,201,'STRATA MANAGER',12,'#284d72',800)+txt(408,226,'Owners Corporation',13,'#365675',700)+pill(606,214,88,'Call / Email')+
        txt(48,302,'BUILDING SERVICES',12,'#71889f',900)+rect(48,311,660,34,'#fff','#d7e3ef',7)+txt(64,333,'Search services or contractors…',11,'#8aa0b5',500)+
        pill(48,356,135,'Lift & Elevator')+pill(191,356,144,'Air Conditioning')+pill(343,356,76,'Fire')+pill(427,356,96,'Garage')+
        circ(34,120,1)+circ(34,195,2)+circ(34,326,3);
    } else if(id==='works'){
      b = rect(44,95,672,285,'#f8fbff','#dce7f2',12)+
        rect(64,115,632,94,'#fff','#dbe5ef',9)+txt(84,143,'PROJECT / WORK DESCRIPTION',13,'#294d70',800)+txt(84,166,'Contractor · Start date · Category',11,'#7d91a6',500)+pill(568,126,108,'In Progress',true)+
        line(100,184,650,184,'#dce7f1',2)+
        rect(64,226,632,130,'#fff','#dbe5ef',9)+txt(84,253,'WORK PROGRESS',11,'#72879e',800)+
        line(130,294,620,294,'#c4d5e7',4)+
        '<circle cx="130" cy="294" r="15" fill="#2563eb"/><circle cx="375" cy="294" r="15" fill="#2563eb"/><circle cx="620" cy="294" r="15" fill="#e5edf5" stroke="#b6c8da" stroke-width="2"/>'+
        txt(130,328,'Scheduled',11,'#456581',700).replace('<text ','<text text-anchor="middle" ')+txt(375,328,'In Progress',11,'#456581',700).replace('<text ','<text text-anchor="middle" ')+txt(620,328,'Completed',11,'#7f93a8',700).replace('<text ','<text text-anchor="middle" ')+
        txt(84,365,'Open a work card to read its scope and supporting details.',11,'#7d91a6',600)+
        circ(705,132,1)+circ(48,250,2)+circ(705,294,3);
    } else if(id==='completed'){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+
        txt(65,122,'FILTER COMPLETED WORKS',11,'#71889f',800)+
        pill(65,135,150,'This Year',true)+pill(225,135,160,'All Categories')+pill(395,135,150,'All Works')+
        rect(65,184,630,64,'#fff','#dce7ef',9)+
        txt(84,208,'REPORTS',10,'#8296aa',800)+txt(84,234,'24',23,'#1f4d7a',900)+
        txt(240,208,'TOTAL EX GST',10,'#8296aa',800)+txt(240,234,'$—',23,'#1f4d7a',900)+
        txt(430,208,'GST 10%',10,'#8296aa',800)+txt(430,234,'$—',23,'#1f4d7a',900)+
        txt(575,208,'TOTAL INC GST',10,'#8296aa',800)+txt(575,234,'$—',23,'#1f4d7a',900)+
        rect(65,266,630,35,'#eaf1f8','#dbe5ef',6)+txt(82,289,'DATE',10,'#69819b',800)+txt(220,289,'PROJECT',10,'#69819b',800)+txt(450,289,'VENDOR',10,'#69819b',800)+txt(615,289,'AMOUNT',10,'#69819b',800)+
        rect(65,304,630,54,'#fff','#dbe5ef',6)+txt(82,326,'Date',11,'#536f8b',600)+txt(220,326,'Completed work',12,'#345675',700)+txt(450,326,'Contractor',11,'#536f8b',600)+pill(612,313,68,'View')+
        circ(48,146,1)+circ(48,203,2)+circ(700,330,3);
    } else if(id==='cost'){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+
        txt(64,120,'REPORTING PERIOD',11,'#72879e',800)+pill(64,132,125,'This Year',true)+pill(198,132,82,'Refresh')+
        rect(64,180,144,52,'#fff','#dbe5ef',8)+txt(78,200,'TOTAL SPEND',9,'#8093a8',800)+txt(78,222,'$—',19,'#204d79',900)+
        rect(219,180,144,52,'#fff','#dbe5ef',8)+txt(233,200,'COMPLETED JOBS',9,'#8093a8',800)+txt(233,222,'—',19,'#204d79',900)+
        rect(374,180,144,52,'#fff','#dbe5ef',8)+txt(388,200,'EX GST',9,'#8093a8',800)+txt(388,222,'$—',19,'#204d79',900)+
        rect(529,180,166,52,'#fff','#dbe5ef',8)+txt(543,200,'GST 10%',9,'#8093a8',800)+txt(543,222,'$—',19,'#204d79',900)+
        rect(64,244,631,122,'#fff','#dbe5ef',8)+txt(82,267,'MONTHLY SPEND',11,'#365675',800)+pill(527,250,72,'Inc GST',true)+pill(605,250,72,'Ex GST')+
        line(92,343,668,343,'#dfe7ef',1)+
        '<rect x="120" y="310" width="30" height="33" rx="4" fill="#9fc6f0"/><rect x="195" y="290" width="30" height="53" rx="4" fill="#9fc6f0"/><rect x="270" y="300" width="30" height="43" rx="4" fill="#9fc6f0"/><rect x="345" y="275" width="30" height="68" rx="4" fill="#4d91da"/><rect x="420" y="295" width="30" height="48" rx="4" fill="#9fc6f0"/><rect x="495" y="286" width="30" height="57" rx="4" fill="#9fc6f0"/>'+
        txt(360,360,'Jan    Feb    Mar    Apr    May    Jun',9,'#8598ab',600).replace('<text ','<text text-anchor="middle" ')+circ(48,144,1)+circ(48,267,2)+circ(700,280,3);
    } else if(id==='service'){
      b = pill(48,96,105,'Overview',true)+pill(162,96,72,'Lift')+pill(243,96,76,'HVAC')+pill(328,96,70,'Fire')+pill(407,96,92,'Garage')+
        rect(48,145,664,78,'#f8fbff','#dce7f2',10)+txt(68,173,'UPCOMING SERVICE',12,'#284d72',800)+txt(68,198,'Select a report to see its details.',11,'#7c91a7',600)+
        rect(48,239,664,112,'#fff','#dce7f2',10)+txt(68,267,'RECENT SERVICE REPORTS',12,'#284d72',800)+
        rect(68,280,624,52,'#f8fbff','#e0e8f1',7)+txt(84,302,'Service report title',13,'#365675',700)+txt(84,320,'Date · contractor · category',10,'#8195a9',500)+pill(592,290,84,'View')+
        circ(34,108,1)+circ(34,172,2)+circ(700,306,3);
    } else if(id==='quotes' && readOnly){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+txt(65,121,'CURRENT VOTING',12,'#294f74',900)+
        rect(65,139,630,96,'#fff','#dce7f2',9)+txt(84,165,'PROJECT / WORKS DESCRIPTION',13,'#294f74',800)+
        txt(84,188,'Vendor · amount · scope · attachments',11,'#7c91a7',500)+pill(586,151,88,'View Details',true)+
        rect(65,248,630,112,'#fff','#dce7f2',9)+txt(84,273,'COMMITTEE VOTE STATUS',12,'#294f74',900)+
        txt(84,297,'MEMBER',9,'#8295a9',800)+txt(340,297,'VOTE',9,'#8295a9',800)+
        line(84,304,670,304,'#e1e9f1',1)+
        txt(84,326,'Committee member 1',11,'#45627e',600)+pill(320,310,90,'Approve')+
        txt(445,326,'Committee member 2',11,'#45627e',600)+pill(624,310,62,'Pending')+
        txt(84,349,'Committee member 3',11,'#45627e',600)+pill(320,333,90,'Hold')+
        txt(445,349,'Observer view only · no voting controls',9,'#8799ac',600)+
        circ(48,165,1)+circ(48,268,2)+circ(704,325,3);
    } else if(id==='quotes'){
      b = rect(44,94,672,292,'#f8fbff','#dce7f2',12)+txt(65,121,'CURRENT VOTING',12,'#294f74',900)+
        rect(65,139,630,96,'#fff','#dce7f2',9)+txt(84,165,'PROJECT / WORKS DESCRIPTION',13,'#294f74',800)+
        txt(84,188,'Vendor · amount · scope · attachments',11,'#7c91a7',500)+pill(586,151,88,'View Details',true)+
        txt(84,218,'Select a vendor first when more than one quote is listed.',10,'#71879e',600)+
        rect(65,248,630,112,'#fff','#dce7f2',9)+txt(84,273,'YOUR VOTE',12,'#294f74',900)+
        rect(84,282,588,62,'#fff7f7','#f1c9c9',7)+txt(100,306,'YOU HAVE NOT VOTED YET',11,'#9e3030',900)+
        pill(100,313,100,'Approve',true)+pill(210,313,78,'Hold')+pill(298,313,100,'Decline')+
        circ(48,165,1)+circ(48,268,2)+circ(690,328,3);
    }

    return base(TOPICS[id].title,b);
  }

  const installSteps = [
    {title:'iPhone / iPad',items:['Open BMS in Safari.','Tap Share.','Choose Add to Home Screen.','Tap Add.']},
    {title:'Android',items:['Open BMS in Chrome.','Open the browser menu.','Choose Add to Home screen / Install.','Confirm.']}
  ];

  const grid=document.getElementById('guideGrid');
  const dialog=document.getElementById('guideDialog');
  const mount=document.getElementById('dialogMount');
  const role=window.__bmsCtx?.role || document.body.dataset.guideRole || 'tenant';
  const topics=ROLE_TOPICS[role]||ROLE_TOPICS.tenant;
  if(!grid||!dialog||!mount)return;

  grid.innerHTML=topics.map(id=>{
    const item=TOPICS[id];
    const mini=diagram(id,role==='observer');
    const preview=mini.replace('<svg ','<svg preserveAspectRatio="xMidYMid slice" ');
    return '<button class="guide-card" type="button" data-topic="'+id+'" aria-label="Open '+esc(item.title)+' guide">'+
      '<span class="guide-card-top"><span class="guide-card-icon" aria-hidden="true">'+item.icon+'</span><span><span class="guide-card-title">'+esc(item.title)+'</span><span class="guide-card-desc">'+esc(item.desc)+'</span></span></span>'+
      '<span class="guide-card-preview" aria-hidden="true">'+preview+'</span></button>';
  }).join('');

  const roleCount=document.getElementById('rolePageCount');
  if(roleCount)roleCount.textContent=(topics.length+1)+' PAGES ALLOWED';

  function renderTopic(id){
    if(id==='install'){
      const cards=installSteps.map(group=>'<div class="guide-install-card"><div class="guide-install-title">'+group.title+'</div>'+
        group.items.map((s,i)=>'<div class="guide-install-step"><b>'+(i+1)+'</b>'+esc(s)+'</div>').join('')+'</div>').join('');
      mount.innerHTML='<div class="guide-dialog-head"><div><div class="guide-dialog-kicker">QUICK SETUP</div><div class="guide-dialog-title">📱 Install on Phone</div><div class="guide-dialog-sub">Add Redmyre BMS to your Home Screen.</div></div><button class="guide-close" type="button" data-close aria-label="Close">×</button></div>'+
        '<div class="guide-dialog-body"><div class="guide-install-grid">'+cards+'</div><div class="guide-step-list"><div class="guide-step-heading">Then</div><div class="guide-step"><span class="guide-step-number">✓</span><div class="guide-step-text"><strong>Done.</strong><br>Open Redmyre BMS from the new Home Screen icon.</div></div></div></div>'+
        '<div class="guide-dialog-actions"><span class="guide-dialog-tip">No App Store download is required.</span></div>';
      return;
    }
    const item=TOPICS[id];
    if(!item)return;
    let roleSteps=item.steps.slice();
    let roleDesc=item.desc;
    if(role==='observer' && id==='ac'){
      roleDesc='View floor temperature information. Observer access is read-only.';
      roleSteps=[
        'Choose a <strong>Floor</strong> and <strong>Tenancy</strong> to view.',
        'Read the <strong>Suite Current Setting</strong> and the temperature limits.',
        'Observer access is <strong>view-only</strong>. There is no temperature request button.'
      ];
    }
    if(role==='observer' && id==='quotes'){
      roleDesc='Review quotes and committee voting progress. Observer access is read-only.';
      roleSteps=[
        'Open a project in <strong>Current Voting</strong>.',
        'Select <strong>View Details</strong> to review the quote and attachments.',
        'Read the committee vote status. <strong>Observers cannot cast a vote.</strong>'
      ];
    }
    const steps=roleSteps.map((step,i)=>'<div class="guide-step"><span class="guide-step-number">'+(i+1)+'</span><div class="guide-step-text">'+step+'</div></div>').join('');
    mount.innerHTML='<div class="guide-dialog-head"><div><div class="guide-dialog-kicker">VISUAL WALKTHROUGH</div><div class="guide-dialog-title">'+item.icon+' '+esc(item.title)+'</div><div class="guide-dialog-sub">'+esc(item.desc)+'</div></div><button class="guide-close" type="button" data-close aria-label="Close">×</button></div>'+
      '<div class="guide-dialog-body"><div><div class="guide-diagram-caption">SCREEN MAP · NUMBERED ACTIONS</div><div class="guide-diagram-wrap">'+diagram(id,role==='observer')+'</div></div>'+
      '<div class="guide-step-list"><div class="guide-step-heading">Follow these steps</div>'+steps+'</div></div>'+
      '<div class="guide-dialog-actions"><span class="guide-dialog-tip">Illustration follows the controls on the live BMS page.</span><a class="guide-open-link" href="'+item.route+'">Open '+esc(item.title)+' →</a></div>';
  }

  function openTopic(id){
    renderTopic(id);
    if(!dialog.open)dialog.showModal();
  }

  grid.addEventListener('click',event=>{
    const card=event.target.closest('[data-topic]');
    if(card)openTopic(card.dataset.topic);
  });
  document.getElementById('installGuideButton')?.addEventListener('click',()=>openTopic('install'));
  dialog.addEventListener('click',event=>{
    if(event.target===dialog||event.target.closest('[data-close]'))dialog.close();
  });
  dialog.addEventListener('close',()=>{mount.innerHTML='';});
  }

  if (window.__bmsCtx?.role) {
    document.body.dataset.guideRole = window.__bmsCtx.role;
    initGuide();
  } else {
    document.addEventListener('bms-guide-role-ready', initGuide, { once: true });
  }
})();
