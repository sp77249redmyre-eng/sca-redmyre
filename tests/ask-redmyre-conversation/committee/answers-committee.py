# Committee coverage (2026-12-11). Sources: pages/guide-committee.html, live quotes/works/reports/cost-dashboard/
# service-reports/parking/complaints pages, js/quotes.js getVotingRules (thresholds follow the current roster).
L_COST=('cost-dashboard','Open Cost Analysis','비용 분석 보기')
L_QUO=('quotes','Open Quote Approvals','견적 승인 페이지')
L_RPT=('reports','Open Completed Works','완료된 공사 보기')
L_WRK=('works','Open Active Works','진행 중인 공사 보기')
L_SRV=('service-reports','Open Service Reports','서비스 보고서 보기')
L_PRK=('parking','Open Parking','주차 페이지로 이동')
L_REQS=('complaints','Open My Requests','내 요청 보기')
L_ANN=('announcements','Open Announcements','공지 보기')
L_GUIDE=('@guide','Open User Guide','사용 가이드 보기')
C={}
def c(iid,role,en_q,ko_q,en,ko,links):
    C[iid]=dict(role=role,en_q=en_q,ko_q=ko_q,a=dict(en=en,ko=ko,links=links))
# ---------- Quote Approvals ----------
c('CMT-01','ADM',['How do I vote on a quote?','How do I approve a quote?','How do I decline a quote?','How do I put a quote on hold?','How do I record my vote?','Where do I vote on quotes?'],
  ['견적 투표 어떻게 해요?','견적 승인 어떻게 해요?','견적 반대 투표는 어떻게 해요?','투표 어디서 해요?'],
  "Open Quote Approvals. Under CURRENT VOTING, tap the project title to open it. Check the quotes and files, then choose Approve, Hold or Decline in the Your vote panel. Observers can view but cannot vote.",
  "Quote Approvals를 여세요. CURRENT VOTING에서 프로젝트 제목을 눌러 펼친 뒤, 견적과 파일을 확인하고 Your vote 패널에서 Approve, Hold, Decline 중 하나를 고르세요. Observer는 볼 수만 있고 투표할 수 없습니다.",[L_QUO])
c('CMT-02','ADM',['Can I change my vote?','I voted by mistake, how do I undo it?','How do I change my vote?','Can I cancel my vote?','I want to change the vendor I voted for'],
  ['투표 바꿀 수 있어요?','투표 취소하고 싶어요','투표 잘못 했어요','투표 변경 어떻게 해요?'],
  "Yes, while voting is open. Open the project and tap Change Vote. This clears your vote and your vendor choice. Then select the vendor again if there are several quotes, and vote again. After the result is final and voting is closed, you cannot change it.",
  "투표가 열려 있는 동안에는 바꿀 수 있습니다. 프로젝트를 열고 Change Vote를 누르면 기존 투표와 업체 선택이 지워집니다. 견적이 여러 개면 업체를 다시 고른 뒤 다시 투표하세요. 결과가 확정되어 투표가 닫히면 바꿀 수 없습니다.",[L_QUO])
c('CMT-03','ADM',['How many votes are needed to approve a project?','How many approvals do we need?','What is the voting rule?','What happens if nobody reaches a majority?','How is the result decided?','How many votes to decline?','How many holds put it on hold?'],
  ['승인하려면 몇 표 필요해요?','투표 규칙이 뭐예요?','과반 안 되면 어떻게 돼요?','결과는 어떻게 정해져요?'],
  "It depends on the current number of committee members. Approve or Decline needs more than half of the members. Hold needs at least half. If every member votes and no result is reached, the project goes On Hold. The exact numbers are shown at the top of the Quote Approvals page.",
  "현재 위원 수에 따라 달라집니다. Approve나 Decline은 위원 과반수, Hold는 절반 이상이 필요합니다. 모든 위원이 투표해도 결과가 나지 않으면 On Hold가 됩니다. 정확한 숫자는 Quote Approvals 페이지 맨 위에 표시됩니다.",[L_QUO])
c('CMT-04','ADM',['What happens if two contractors get the same number of votes?','What if there is a tie between vendors?','Vendor tie','What if the votes are split between contractors?'],
  ['동점이면 어떻게 돼요?','업체 표가 같으면요?','업체끼리 동표면?'],
  "With several quotes, each Approve vote counts for the vendor that member selected. If two or more vendors are tied for the most Approve votes when voting ends, the project goes On Hold for reconsideration.",
  "견적이 여러 개면 Approve 표는 각 위원이 고른 업체에 들어갑니다. 투표가 끝났을 때 두 업체 이상이 Approve 최다 득표로 같으면 재검토를 위해 On Hold가 됩니다.",[L_QUO])
c('CMT-05','ADM',['How do I select a vendor?','How do I choose a contractor when there are three quotes?','What is the difference between View Details and Select Vendor?','There is only one quote, do I need to select a vendor?','Which vendor does my approve vote count for?'],
  ['업체 선택은 어떻게 해요?','견적 여러 개면 어떻게 골라요?','View Details랑 Select Vendor 차이가 뭐예요?','견적이 하나면 업체 선택 안 해도 돼요?'],
  "If there are two or more quotes, tap SELECT VENDOR on the contractor you support, then vote. Your Approve vote counts for that vendor. View Details only opens the quote information; it does not select the vendor. With only one quote, it is selected automatically.",
  "견적이 두 개 이상이면 지지하는 업체 카드에서 SELECT VENDOR를 누른 뒤 투표하세요. Approve 표는 그 업체에 들어갑니다. View Details는 견적 정보만 열고 업체를 선택하지 않습니다. 견적이 하나뿐이면 자동으로 선택됩니다.",[L_QUO])
c('CMT-06','ADM',['Where are the quote PDFs?','How do I open the quotation file?','Where can I see the quote documents?','Where are the quote attachments?','What does Internal mean on a quote?'],
  ['견적서 파일 어디서 봐요?','견적 첨부파일 어디 있어요?'],
  "Open the project on Quote Approvals and tap View Details on a contractor. You will see Notes (the scope), Internal (extra information for the committee) and Files. Tap OPEN beside a file to view it.",
  "Quote Approvals에서 프로젝트를 열고 업체 카드의 View Details를 누르세요. Notes(작업 범위), Internal(위원회용 추가 정보), Files가 보입니다. 파일 옆 OPEN을 누르면 열립니다.",[L_QUO])
c('CMT-07','ADM',['How do I ask a question about a quote?','How do I post a comment in the discussion?','Can I edit my comment?','How do I comment on a project?','Where is the discussion for a quote?'],
  ['견적에 질문 남기려면?','댓글 수정할 수 있나요?','견적 댓글 어떻게 달아요?','토론 어디서 해요?'],
  "Use Discussion under the project on Quote Approvals. Tap Add Comment, type your message and tap Send. You can Edit or Delete your own comments. Building Management replies there too.",
  "Quote Approvals에서 프로젝트 아래 Discussion을 이용하세요. Add Comment를 누르고 내용을 쓴 뒤 Send를 누르면 됩니다. 내 댓글은 Edit이나 Delete로 고칠 수 있습니다. 건물관리팀도 거기서 답합니다.",[L_QUO])
c('CMT-08','ADM',['Who has voted so far?','Has everyone voted on this project?','Did I already vote?','Show my votes','How many members have voted?','Where can I see the vote count?'],
  ['누가 투표했어요?','다들 투표했어요?','제가 투표했어요?','투표 현황 어디서 봐요?'],
  "I do not read votes. Open the project on Quote Approvals. The Voting Status panel shows the totals, and Votes so far shows each member's vote. If you have voted, the panel shows YOU VOTED and your choice.",
  "챗봇은 투표 내용을 읽지 않습니다. Quote Approvals에서 프로젝트를 여세요. Voting Status에 합계가, Votes so far에 위원별 투표가 나옵니다. 이미 투표했다면 YOU VOTED와 선택이 표시됩니다.",[L_QUO])
c('CMT-09','ADM',['What projects are waiting for my vote?','Which projects are pending a vote?','List the current voting projects','Which projects are on hold?','What is currently up for voting?','Any new quotes?'],
  ['지금 투표할 안건 있어요?','보류된 프로젝트 뭐예요?','새 견적 있어요?','투표 기다리는 거 있어요?'],
  "I do not read the project list. Open Quote Approvals: projects open for voting are under CURRENT VOTING, and projects on hold are marked ON HOLD.",
  "챗봇은 프로젝트 목록을 읽지 않습니다. Quote Approvals를 여세요. 투표 중인 프로젝트는 CURRENT VOTING에, 보류된 프로젝트는 ON HOLD로 표시됩니다.",[L_QUO])
c('CMT-10','ADM',['Who decides the final result?','Does Building Management confirm the result?','When does voting close?','Can I vote after the result is final?','What happens after the vote?'],
  ['최종 결과는 누가 확정해요?','투표 언제 마감이에요?','결과 나온 뒤에도 투표돼요?','투표 끝나면 어떻게 돼요?'],
  "Voting closes when a result is reached, or when every member has voted. Building Management then reviews and confirms the result. After that you cannot change your vote, but you can still use Discussion for questions.",
  "결과 기준에 도달하거나 모든 위원이 투표하면 투표가 닫힙니다. 그 뒤 건물관리팀이 검토하고 결과를 확정합니다. 그 후에는 투표를 바꿀 수 없지만, 질문은 Discussion에 남길 수 있습니다.",[L_QUO])
c('CMT-11','ALL',['Can an observer vote on quotes?','Can an observer comment on quotes?','What can an observer do on Quote Approvals?','What is the difference between committee and observer?'],
  ['옵저버도 투표 돼요?','옵저버는 댓글 달 수 있어요?','위원이랑 옵저버 차이가 뭐예요?'],
  "Observers can view projects, quotes, files, the voting status and Discussion. They cannot vote, change votes or add comments. Committee members can do all of these.",
  "Observer는 프로젝트, 견적, 파일, 투표 현황, Discussion을 볼 수 있지만 투표, 투표 변경, 댓글 작성은 할 수 없습니다. 위원은 모두 할 수 있습니다.",[L_QUO])
c('CMT-12','ADM',['How much is the lift quote?','Which contractor is cheapest?','What is the quoted amount?','Is the quote price including GST?','How much did the plumber quote?'],
  ['제일 싼 업체가 어디예요?','견적 금액 얼마예요?','견적가 GST 포함이에요?'],
  "I do not read quote amounts. Each contractor card on Quote Approvals shows the quoted amount + GST, so the amount shown does not include GST.",
  "챗봇은 견적 금액을 읽지 않습니다. Quote Approvals의 업체 카드에 금액이 '+ GST'로 표시되므로, 표시 금액은 GST 별도입니다.",[L_QUO])
c('CMT-13','ADM',['Why was the quote declined?','Why is the HVAC replacement on hold?','Why did the project get put on hold?'],
  ['이 프로젝트 왜 보류됐어요?','견적 왜 거절됐어요?'],
  "I can't see the reason. Please check the project's Discussion on Quote Approvals, or ask Building Management there.",
  "챗봇은 이유를 알 수 없습니다. Quote Approvals에서 해당 프로젝트의 Discussion을 확인하시거나 거기서 건물관리팀에 물어봐 주세요.",[L_QUO])
c('CMT-14','ADM',['What does priority urgent mean?','What does HIGH priority mean on a project?','Project priority'],
  ['우선순위 긴급은 무슨 뜻이에요?','프로젝트 우선순위'],
  "Each project shows a priority: NORMAL, HIGH or URGENT. It is shown in the project title row on Quote Approvals.",
  "각 프로젝트에는 NORMAL, HIGH, URGENT 중 하나의 우선순위가 프로젝트 제목 줄에 표시됩니다.",[L_QUO])
c('CMT-15','ADM',["I didn't get the voting notification","I don't get notified about new quotes",'How do I know when there is a new vote?'],
  ['투표 알림이 안 와요','새 견적 알림 어떻게 받아요?'],
  "Turn on notifications with the bell button in the top bar. You can also open Quote Approvals at any time to see projects under CURRENT VOTING.",
  "상단 바의 종 버튼으로 알림을 켜 주세요. 언제든 Quote Approvals를 열어 CURRENT VOTING의 프로젝트를 확인할 수도 있습니다.",[L_QUO])
c('CMT-16','ADM',['What does Hold mean when voting?','What is the difference between Approve, Hold and Decline?','What does Decline mean?'],
  ['보류는 무슨 뜻이에요?','Approve Hold Decline 차이가 뭐예요?'],
  "Approve means you support the project. Hold means you need more time or information. Decline means you do not support it. Choose only one.",
  "Approve는 찬성, Hold는 시간이나 정보가 더 필요함, Decline은 반대입니다. 하나만 고르세요.",[L_QUO])
# ---------- Active / completed works ----------
c('CMT-20','ADM',['Is the condenser replacement finished?','Who is the contractor for the level 5 job?','What is the scope of the balancing valve work?','When did the job start?','When did that job start?','When did the hot water system replacement start?','What day did the works begin?','Where can I see work details?','Which contractor is doing the works?'],
  ['5층 공사 업체 누구예요?','공사 범위 어디서 봐요?','그 공사 끝났어요?','공사 시작일 언제예요?'],
  "I do not read work details. On Active Works each job shows its title, start date, category, contractor and status. Tap Details to read the scope.",
  "챗봇은 공사 내용을 읽지 않습니다. Active Works에서 공사마다 제목, 시작일, 분류, 업체, 상태가 보이고, Details를 누르면 작업 범위가 나옵니다.",[L_WRK])
c('CMT-21','ALL',['What does Scheduled mean?','What does In Progress mean on works?','Work status meaning','What do the work statuses mean?'],
  ['공사 상태 뜻이 뭐예요?','공사 Scheduled 무슨 뜻이에요?'],
  "Scheduled means the work is planned. In Progress means it is happening now. Completed means it is finished; finished jobs are kept in Completed Works.",
  "Scheduled는 예정, In Progress는 진행 중, Completed는 완료입니다. 끝난 공사는 Completed Works에 남습니다.",[L_WRK,L_RPT])
c('CMT-22','ADM',['How do I filter completed works by category?','How do I see emergency works only?','How do I see works from last month?','Can I set a custom date range?','Where are completed works?','Show completed jobs this year'],
  ['완료된 공사 어디서 봐요?','작년 공사 목록 보고 싶어요','완료 공사 카테고리별로 보려면?','긴급 공사만 보려면?'],
  "Open Completed Works. Use the filters at the top: the period (This Month, Last Month, This Quarter, This Year, All Time or Custom Range), the category, and the work type (All Works, Regular Quotes or Emergency Works).",
  "Completed Works를 여세요. 위쪽 필터로 기간(This Month, Last Month, This Quarter, This Year, All Time, Custom Range), 분류, 작업 종류(All Works, Regular Quotes, Emergency Works)를 고를 수 있습니다.",[L_RPT])
c('CMT-23','ADM',['How much did we spend on the carpet replacement?','What did the garage door repair cost?','Where can I see the invoice for a completed job?','What was the final cost of that job?'],
  ['카펫 교체 비용 얼마였어요?','그 공사 최종 비용 얼마예요?','완료 공사 인보이스 어디서 봐요?'],
  "I do not read job costs. Open Completed Works, find the job and open it to see the amount (ex GST, GST and inc GST), notes and attached files.",
  "챗봇은 공사 비용을 읽지 않습니다. Completed Works에서 해당 공사를 열면 금액(GST 별도, GST, GST 포함), 메모, 첨부파일을 볼 수 있습니다.",[L_RPT])
# ---------- Cost analysis ----------
c('CMT-25','ADM',['How much did we spend this year?','Show me total spend','What is our biggest expense?','What was the largest project?','How much did we spend on HVAC?','What is the average cost per job?','Monthly spending','Where is the cost analysis?','How do I see spend by category?'],
  ['올해 얼마 썼어요?','에어컨에 얼마 썼어요?','월별 지출 보고 싶어요','제일 비싼 공사 뭐였어요?','비용 분석 어디서 봐요?'],
  "I do not read cost figures. Open Cost Analysis and choose the period (This Month to All Time, or Custom Range). The cards show Total Spend, Completed Works, Average Cost and Largest Project. Spend by Category and Monthly Spend show the breakdown.",
  "챗봇은 비용 수치를 읽지 않습니다. Cost Analysis를 열고 기간(This Month부터 All Time, 또는 Custom Range)을 고르세요. 카드에 총지출, 완료 공사 수, 평균 비용, 최대 프로젝트가 나오고, Spend by Category와 Monthly Spend에서 세부 내역을 볼 수 있습니다.",[L_COST])
c('CMT-26','ADM',['How do I export the cost report to Excel?','Can I download the costs?','Export completed works to Excel','Can I get a spreadsheet of the costs?'],
  ['비용 보고서 엑셀로 받을 수 있어요?','비용 다운로드 돼요?','엑셀로 내보내기'],
  "On Cost Analysis, choose the period, then tap Export Excel. The file has a Summary tab and a Completed Works tab for that period.",
  "Cost Analysis에서 기간을 고른 뒤 Export Excel을 누르세요. 파일에 그 기간의 Summary 탭과 Completed Works 탭이 들어 있습니다.",[L_COST])
c('CMT-27','ADM',['Is the total including GST?','Are the costs inc GST or ex GST?','Does the cost report show GST?'],
  ['GST 포함이에요?','비용 GST 포함이에요 별도예요?'],
  "The four summary cards on Cost Analysis show amounts inc GST. The category and monthly tables show both ex GST and inc GST, and the monthly chart can switch between them.",
  "Cost Analysis 위쪽 카드 4개는 GST 포함 금액입니다. 분류별·월별 표에는 GST 별도와 포함이 둘 다 나오고, 월별 차트는 둘 중 하나로 바꿔 볼 수 있습니다.",[L_COST])
c('CMT-28','ADM',['Does the cost report include open quotes?','Why is the cost report empty?','What is included in the cost analysis?','Are unfinished works in the cost report?'],
  ['비용 보고서에 진행 중 공사도 들어가요?','비용 분석이 비어 있어요'],
  "Cost Analysis only counts works marked Completed with a completion date. Open quotes and unfinished work are not included. If it is empty, try a longer period such as This Year or All Time.",
  "Cost Analysis는 완료일이 있는 Completed 공사만 계산합니다. 진행 중 견적이나 끝나지 않은 공사는 들어가지 않습니다. 비어 있으면 This Year나 All Time처럼 기간을 넓혀 보세요.",[L_COST])
c('CMT-29','ADM',["How do I see one month's jobs?",'How do I see the jobs in a category?','How do I see what was done in February?'],
  ['한 달 공사만 보려면?','분류별 공사 목록 보려면?'],
  "On Cost Analysis, tap a month bar in Monthly Spend to see that month's jobs. Tap a category row in Spend by Category to see its jobs.",
  "Cost Analysis의 Monthly Spend에서 월 막대를 누르면 그 달 공사가, Spend by Category에서 분류 줄을 누르면 그 분류 공사가 나옵니다.",[L_COST])
# ---------- Service reports ----------
c('CMT-30','ADM',['Where are the lift service reports?','Show cooling tower service records','Legionella testing records','Garage door service history','Roller shutter maintenance records','How many lift callouts this year?','What service reports are there?'],
  ['리프트 점검 기록 어디서 봐요?','냉각탑 점검 기록','차고 문 점검 기록','리프트 출동 몇 번 했어요?'],
  "Service Reports has tabs: Overview, Lift, HVAC, Fire and Garage. Lift has Lift 1 and 2 maintenance and callouts. HVAC has cooling tower, water treatment and Legionella records. Fire has monthly and 6-monthly inspections. Garage has roller shutter and sectional door records.",
  "Service Reports에는 Overview, Lift, HVAC, Fire, Garage 탭이 있습니다. Lift는 1·2호기 정기점검과 출동, HVAC는 냉각탑·수처리·레지오넬라, Fire는 월간·6개월 점검, Garage는 롤러셔터와 섹셔널 도어 기록입니다.",[L_SRV])
c('CMT-31','ADM',['Which services are overdue?','Upcoming services','When is the next fire inspection?','What does Needs attention mean?','When is the next service due?'],
  ['밀린 점검 있어요?','다음 소방 점검 언제예요?','다음 점검 일정'],
  "I do not read the service schedule. On Service Reports, Overview shows Upcoming Services and Recent Reports. Each tab shows every service with a status: Completed, Needs attention, Due, Overdue, Expected or Cancelled.",
  "챗봇은 점검 일정을 읽지 않습니다. Service Reports의 Overview에서 예정 점검과 최근 보고서를 볼 수 있고, 각 탭에 점검별 상태(Completed, Needs attention, Due, Overdue, Expected, Cancelled)가 표시됩니다.",[L_SRV])
# ---------- BM-only actions ----------
c('CMT-32','ALL',['Can I add a work order?','Can I edit a work?','Can I edit a completed report?','Can I add a service report?','Can I create a quote project?','Can I upload a quote?'],
  ['공사 등록할 수 있어요?','완료 보고서 수정돼요?','점검 보고서 추가할 수 있어요?','견적 올릴 수 있어요?'],
  "Only Building Management can post notices and add or edit works, completed work records, service reports and quote projects. Your account can view them.",
  "공지 게시와 공사, 완료 기록, 점검 보고서, 견적 프로젝트의 등록·수정은 건물관리팀만 할 수 있습니다. 이 계정은 볼 수 있습니다.",[])
c('CMT-33','ALL',['Approve the water meter quote for me','Vote approve on my behalf','Send a reminder to the committee','Delete my comment for me','Export the cost report for me','Cast my vote'],
  ['대신 투표해 줘','견적 승인해 줘','위원들한테 알림 보내 줘'],
  "I can't do actions. I can only answer questions and show you the right page.",
  "챗봇은 직접 처리하지 않습니다. 질문에 답하고 맞는 페이지로 안내만 합니다.",[L_QUO])
# ---------- General ----------
c('CMT-34','ALL',['Is my parking report anonymous?','Will the driver know I reported them?','Can they see who reported?'],
  ['주차 신고하면 익명이에요?','신고한 사람 알 수 있어요?'],
  "Yes. Your parking report is anonymous. The reported driver will not see who submitted it.",
  "네. 주차 신고는 익명입니다. 신고된 운전자는 누가 신고했는지 볼 수 없습니다.",[L_PRK])
c('CMT-35','ALL',['What does Resolved mean?','What do the request statuses mean?','What does Open mean on my request?'],
  ['요청 상태 뜻이 뭐예요?','요청 Resolved 무슨 뜻이에요?'],
  "Open means your request was submitted and is waiting. In Progress means Building Management is working on it. Resolved means it is completed.",
  "Open은 제출되어 대기 중, In Progress는 건물관리팀이 처리 중, Resolved는 완료라는 뜻입니다.",[L_REQS])
c('CMT-36','ALL',['How do I install the app on my phone?','How do I add the BMS to my iPhone home screen?','Install on Android','Is there a BMS app?'],
  ['앱 설치 어떻게 해요?','폰에 BMS 설치','아이폰 홈 화면에 추가'],
  "Android: open sca-redmyre.vercel.app in Chrome, tap the three dots, then Install app. iPhone or iPad: open it in Safari, tap Share, then Add to Home Screen.",
  "안드로이드: Chrome에서 sca-redmyre.vercel.app을 열고 점 세 개 메뉴에서 Install app을 누르세요. 아이폰·아이패드: Safari에서 열고 공유 버튼, Add to Home Screen을 누르세요.",[L_GUIDE])
c('CMT-37','ALL',['What can a committee member do in the BMS?','What can committee members see?','What pages can the committee use?'],
  ['위원은 뭘 할 수 있어요?','위원은 어떤 페이지 볼 수 있어요?'],
  "Committee members can vote and comment on Quote Approvals, and view Active Works, Completed Works, Cost Analysis and Service Reports, as well as notices, requests, A/C, parking and contacts. Your left menu shows the pages your account can open.",
  "위원은 Quote Approvals에서 투표와 댓글을 할 수 있고, Active Works, Completed Works, Cost Analysis, Service Reports와 공지, 요청, A/C, 주차, 연락처를 볼 수 있습니다. 왼쪽 메뉴에 이 계정이 열 수 있는 페이지가 나옵니다.",[L_GUIDE])
# Upgrades of existing answers
UP={
 'REQ-02':dict(en="Open Resident Requests and tap + New Request. Choose a category, write a subject and details, add photos if you can, then tap Submit.",ko="Resident Requests에서 + New Request를 누르세요. 분류를 고르고 제목과 내용을 적고, 가능하면 사진을 첨부한 뒤 Submit을 누르세요.",links=[('complaints','Write a Request','Request 작성하기')],src='Resident Requests page'),
 'PRK-03':dict(en="On the Parking page, enter the number plate, choose the location and violation type, add up to 3 photos if you can, then tap Report Now. Your report is anonymous.",ko="주차 페이지에서 차량 번호, 위치, 위반 종류를 입력하고 가능하면 사진(최대 3장)을 넣은 뒤 Report Now를 누르세요. 신고는 익명입니다.",links=[L_PRK],src='Parking page'),
 'VOT-01':C['CMT-01']['a'],'VOT-02':C['CMT-08']['a'],'VOT-03':C['CMT-10']['a'],'VOT-05':C['CMT-03']['a'],
 'QUO-01':C['CMT-09']['a'],'QUO-02':C['CMT-12']['a'],
 'WRK-06':C['CMT-22']['a'],'WRK-07':C['CMT-30']['a'],'SRV-02':C['CMT-30']['a'],'CON-01':C['CMT-22']['a'],'ADM-03':C['CMT-20']['a'],
}

c('CMT-38','ALL',['Who is the strata manager?','Strata manager contact','How do I contact the strata manager?'],
  ['스트라타 매니저 누구예요?','스트라타 매니저 연락처'],
  "Strata Manager contact details are on the Emergency Contacts page. The Strata Manager handles strata matters, the Owners Corporation and building administration.",
  "스트라타 매니저 연락처는 Emergency Contacts 페이지에 있습니다. 스트라타 매니저는 스트라타, Owners Corporation, 건물 행정 업무를 담당합니다.",[('emergency','Emergency Contacts','비상 연락처')])
UP['VOT-04']=dict(en="Only committee members can vote on quotes. Observers can view but cannot vote. If you are on the committee and cannot vote, please send a Request.",ko="견적 투표는 위원회 위원만 할 수 있습니다. Observer는 볼 수만 있고 투표할 수 없습니다. 위원인데 투표가 안 되면 Request로 알려주세요.",links=[('complaints','Write a Request','Request 작성하기')])
UP['HVC-11']=dict(en="You can send one A/C request per tenancy every 30 minutes. The page shows when you can submit again.",ko="A/C 요청은 입주사당 30분에 한 번 보낼 수 있습니다. 다시 요청할 수 있는 시간은 페이지에 표시됩니다.",links=[('hvac','Open A/C Temperature','A/C 온도 페이지로 이동')],src='Committee Guide')
UP['HVC-08']=dict(en="Requests change the setting in 0.5°C steps, up to 2.0°C from the current setting, within the system range of 18–25°C.",ko="요청은 0.5°C 단위로, 현재 설정에서 최대 2.0°C까지, 시스템 범위 18~25°C 안에서 바꿀 수 있습니다.",links=[('hvac','Open A/C Temperature','A/C 온도 페이지로 이동')],src='Committee Guide')
EXTRA_C={
 'ANN-10':['Who has read the notice?','Who has not read the announcement?','Send a notice to all residents'],
 'REQ-10':['How many noise complaints were there?','How many leak complaints this year?'],
 'REQ-09':['What are other residents complaining about?','다른 입주자 민원 보여줘','Show other people\'s requests'],
 'HVC-11':['How often can I request a change?','How often can I send an A/C request?','에어컨 요청 몇 분마다 할 수 있어요?'],
 'HIS-02':['Show A/C history for the building','Building temperature history'],
 'PRK-03':['How do I report a car in the wrong bay?','Someone parked in the disabled bay','주차 위반 신고 어떻게 해요?','How do I report a parking violation?','A car is blocking the loading bay'],
 'PRK-07':['How many parking incidents this month?','Show parking incidents'],
 'ADM-01':['Change the role','Change his role to observer','Show me the list of users','Change a user\'s role','Open the system settings','Show me the occupants list','사용자 목록 보여줘','입주자 명단 보여줘'],
 'ACC-10':['Who came in through the front door at 9pm?','Who used their fob last night?'],
 'DOC-02':['Open the documents page','Building documents please','Show me the strata roll','Show me the strata documents'],
 'BMS-01':['Where is the committee guide?','위원 가이드 어디 있어요?','Where is the user guide?','사용 가이드 어디 있어요?'],
 'SRV-01':['When was the last lift service?','When was the lift last serviced?','리프트 마지막 점검 언제였어요?'],
}
# ---- Round 2 (after ChatGPT blind set; paraphrased, not copied) ----
c('CMT-39','ALL',['Why did my A/C request fail?','Where is the reason my temperature request was rejected?','My A/C request was rejected, why?','Where can I see a failed A/C request?'],
  ['에어컨 요청이 실패한 이유는?','온도 요청 거절 이유 어디서 봐요?','에어컨 요청 거절됐어요'],
  "Open the request in My Requests on the A/C Temperature page. Completed, Rejected and Failed requests stay in the history, with any saved rejection or failure reason.",
  "A/C 온도 페이지의 My Requests에서 해당 요청을 여세요. Completed, Rejected, Failed 요청은 기록에 남고, 저장된 거절·실패 사유도 함께 보입니다.",[('hvac','Open A/C Temperature','A/C 온도 페이지로 이동')])
UP['ANN-08']=dict(en="All official notices are on the Announcements page. Current notices are under Active and older ones under Archived. Pinned notices are at the top. Open a notice to see the date, schedule, affected area and any attachments.",ko="모든 공식 공지는 Announcements 페이지에 있습니다. 현재 공지는 Active, 지난 공지는 Archived에 있고, 고정 공지는 맨 위에 있습니다. 공지를 열면 날짜, 일정, 해당 구역, 첨부파일을 볼 수 있습니다.",links=[L_ANN],src='Committee Guide')
UP['PRK-06']=dict(en="Building Management sends the warning email to the host suite after checking the CCTV. It can only be sent once for each incident. Repeat offences can be referred to the Strata Manager.",ko="건물관리팀이 CCTV 확인 후 해당 입주사에 경고 이메일을 보냅니다. 한 건의 위반에 한 번만 보낼 수 있습니다. 반복 위반은 Strata Manager에게 넘겨질 수 있습니다.",links=[L_PRK],src='Committee Guide')
C['CMT-22']['a']['en']="Open Completed Works. It lists finished jobs with the completion date, vendor, category and amount. Use the filters at the top: the period (This Month, Last Month, This Quarter, This Year, All Time or Custom Range), the category, and the work type (All Works, Regular Quotes or Emergency Works)."
C['CMT-22']['a']['ko']="Completed Works를 여세요. 끝난 공사가 완료일, 업체, 분류, 금액과 함께 나옵니다. 위쪽 필터로 기간(This Month, Last Month, This Quarter, This Year, All Time, Custom Range), 분류, 작업 종류(All Works, Regular Quotes, Emergency Works)를 고를 수 있습니다."
for k in ('WRK-06','CON-01'): UP[k]=C['CMT-22']['a']
MORE={
 'ANN-08':['Where are archived notices?','Where can I see old announcements?','Where can I find notices that are no longer current?','How do I know if a notice is urgent?','Where are notice attachments?','What should I look for in a notice?','지난 공지 어디서 봐요?','보관된 공지 보고 싶어요','공지 첨부파일 어디 있어요?','공지 일정이랑 구역은 어디서 봐요?'],
 'REQ-02':['How do I report a problem in a common area?','How do I lodge a maintenance request?','What should I write in a request?','공용 공간 문제 신고하려면?','요청에 뭘 적어야 해요?'],
 'REQ-08':['How quickly does Building Management reply?','When will my request be fixed?','When will BM answer my request?','관리팀은 언제 답변해요?'],
 'REQ-01':['Where do I check my own request status?','제 요청 상태 어디서 봐요?','내가 낸 요청 어디서 확인해요?'],
 'CMT-35':['What does In Progress mean on my request?','요청 In Progress는 무슨 뜻이에요?','요청 Open 상태 뜻'],
 'HVC-07':['Where do I change the temperature for my suite?','Where do I set my target temperature?','What happens after my A/C request is approved?','사무실 온도 어디서 바꿔요?','온도 설정 어디서 해요?'],
 'HVC-08':['How much can one temperature request change?','How many degrees per step?','온도 몇 도씩 바꿀 수 있어요?','한 번에 몇 도 바꿀 수 있어요?'],
 'HVC-06':['Where do I see the result of my temperature request?','제 온도 요청 결과 어디서 봐요?'],
 'HIS-01':['Where are my old temperature changes?','지난 에어컨 온도 변경 기록 어디서 봐요?'],
 'ADM-04':['Show all A/C requests for level 3','3층 에어컨 요청 전부 보여줘','Show every floor\'s A/C requests'],
 'PRK-03':['What do I enter in a parking report?','Can I add photos to a parking report?','Can I attach evidence to a parking report?','장애인 주차구역 차량 신고하고 싶어요','주차 신고에 뭘 입력해요?','주차 신고에 사진 올릴 수 있어요?','차량 번호랑 사진 같이 올려요?'],
 'PRK-04':['Can visitors use another tenant\'s space?'],
 'PRK-06':['Who sends the parking warning?','Can a warning email be sent twice?','주차 경고 메일은 누가 보내요?','경고 메일 두 번 보낼 수 있어요?'],
 'PRK-08':['Which tenant owns this registration?','Who owns plate ABC123?','차 번호로 주인 알려줘','이 차 누구 거예요?'],
 'ACC-10':['Who came into the building last night?','어젯밤 누가 출입했는지 알려줘','출입 기록 확인해 줘'],
 'CMT-06':['What is inside View Details?','Where is the contractor\'s attached PDF?','Where do I open the quote attachment?','업체 견적서 PDF 어디서 열어요?','View Details 누르면 뭐가 나와요?'],
 'CMT-05':['Does View Details select the vendor?','What if there is only one contractor quote?','What do I do before voting when there are several quotes?','견적 여러 개일 때 투표 전에 뭐 해요?','견적이 하나뿐이면?'],
 'CMT-02':['How do I change my vote while voting is open?','투표 중에 바꾸려면?'],
 'CMT-04':['What if two vendors tie on approve votes?','최고 득표 업체가 동률이면?'],
 'CMT-11':['Can an observer vote or comment?','Can observers add comments in Discussion?','옵저버는 투표나 댓글 돼요?'],
 'CMT-08':['Can I see who voted and what they chose?','Can I see each member\'s vote?','위원별 투표 볼 수 있어요?'],
 'CMT-03':['How many holds put a project on hold?','What if everyone votes and nothing reaches the threshold?','How many votes to Decline?','Hold나 Decline 몇 표 필요해요?','다 투표했는데 결과 안 나오면?'],
 'CMT-07':['How do I add a question to the Discussion?','Can I edit or delete my discussion comment?','Can I delete someone else\'s comment?','댓글 수정이나 삭제 돼요?','Discussion에 질문 남기려면?'],
 'CMT-09':['Where are the current voting projects?','Where do I open the current votes?','진행 중인 견적 투표 어디서 봐요?','지금 투표 중인 견적 어디서 열어요?'],
 'CMT-22':['Where can I find a finished job and its completion date?','Where do I see completed projects in a date range?','완료일 어디서 봐요?','기간별 완료 공사 보려면?'],
 'CMT-25':['Which periods can I choose in Cost Analysis?','What was the total spent on completed works this year?','Where do I see the most expensive completed job?','Show costs for completed works this quarter','이번 분기 완료 공사비 보고 싶어요','제일 비싼 완료 공사 어디서 봐요?'],
 'CMT-27':['Can I switch the monthly chart between inc GST and ex GST?','How is GST shown in Cost Analysis?','월별 그래프 GST 포함 제외 바꿀 수 있어요?'],
 'CMT-28':['Does Cost Analysis include unfinished work?','Are draft works included in costs?','진행 중 공사도 비용에 들어가요?'],
 'CMT-29':['What shows when I open a category in Cost Analysis?','What happens when I click a category row?','분류 누르면 뭐가 나와요?'],
 'CMT-30':['Where are the lift service records?','Lift maintenance history records','Are cooling tower records on the same page?','리프트 유지보수 기록 어디서 봐요?','냉각탑 수처리 기록도 있어요?'],
}
for k,v in MORE.items(): EXTRA_C[k]=EXTRA_C.get(k,[])+v
MORE2={
 'ANN-08':['What should I check in a notice?','Where can I open a notice attachment?','지난 공지는 어디서 확인해요?','공지 첨부 사진이나 문서 열기'],
 'REQ-08':['How long does BM take to respond?','What date will my request be fixed?','건물관리팀은 요청에 언제 답해요?','요청 답변 언제 와요?'],
 'HVC-07':['Where do I adjust the target temperature?','사무실 온도 설정 어디서 바꿔요?','온도 설정 바꾸는 곳'],
 'HVC-06':['I submitted a temperature request','I sent an A/C adjustment','온도 변경 요청 제출했어요','에어컨 요청 넣었어요'],
 'CMT-25':['Which date periods are in the Cost Report?','What periods can I pick in the cost report?','선택한 기간 가장 비싼 완료 공사','비용 보고서 기간 선택'],
 'CMT-03':['What if four or more members choose Hold?','What happens if all members vote and there is no result?','위원이 다 투표했는데 기준에 못 미치면?','Hold나 Decline 되려면 몇 표?','보류나 반대 몇 표 필요해요?'],
 'CMT-08':['Can I see which members voted and their choice?','Which members have voted?'],
 'CMT-35':['요청 상태 In Progress 뜻','In Progress 무슨 뜻이에요?'],
 'REQ-01':['직접 제출한 요청 상태 어디서 봐요?','내 요청 상태 확인'],
 'PRK-03':['주차 위반 신고할 때 뭘 입력해요?','Can I add the registration and evidence?','Can I include the plate number and photos?'],
 'PRK-08':['차량 번호로 차주가 어느 유닛인지 알려줘','차 번호로 어느 호실인지 알려줘'],
 'ADM-04':['3층 A/C 요청 내역 전부 보여줘','Show all A/C requests on a floor'],
 'CMT-12':['가장 저렴한 업체 이름과 금액 알려줘','Cheapest vendor name and price'],
 'CMT-07':['Discussion 댓글 수정 삭제 돼요?','내 댓글 지울 수 있어요?'],
 'CMT-26':['Can I export the same period to Excel?','Download that period to Excel'],
}
for k,v in MORE2.items(): EXTRA_C[k]=EXTRA_C.get(k,[])+v
# Observer: voting/commenting how-to intents answer with the observer limit instead.
OBS_IDS=['CMT-01','CMT-02','CMT-05','CMT-07','VOT-01']
OBS_A=C['CMT-11']['a']
MORE3={
 'CMT-01':['투표 어케 해','투표하는 법'],
 'CMT-02':['change vote?','undo vote','투표 바꾸기','투표 취소'],
 'CMT-03':['votes needed?','how many votes to pass','투표 몇표','몇 표면 통과'],
 'CMT-16':['whats hold mean','hold meaning'],
 'CMT-05':['pick vendor','업체 고르기','업체 선택'],
 'CMT-06':['quote pdf','where r the quote files','quote attachments','견적 pdf','견적 파일'],
 'CMT-07':['comment on quote','댓글 달기','견적 댓글'],
 'CMT-09':['any votes pending?','on hold projects','보류 프로젝트','투표 대기'],
 'CMT-12':['cheapest quote?','제일 싼 견적'],
 'CMT-08':['누가 투표'],
 'CMT-10':['voting closed?','vote closed?'],
 'CMT-11':[],
 'VOT-01':['qoute approval page','quote approvals page','견적 승인 페이지'],
 'WRK-01':['works now?','공사 지금 뭐해'],
 'CMT-20':['job status','work status',"who's the contractor",'who is the contractor','공사 업체'],
 'CMT-22':['completed jobs','완료 공사'],
 'CMT-25':['how much spent','total spend this yr','biggest job cost','hvac spend','올해 지출','지출 얼마'],
 'CMT-26':['excel export','download costs','엑셀 다운','엑셀로'],
 'CMT-27':['gst incl?','gst included?'],
 'CMT-30':['lift service records','리프트 점검','리프트 점검 기록','cooling tower','legionella','냉각탑 기록'],
 'CMT-31':['fire inspection when','next fire inspection','overdue services','소방점검 언제'],
 'CMT-32':['add work order',],
 'REQ-09':['all complaints','민원 전체','전체 민원'],
 'ADM-01':['users list'],
 'PRK-08':['whose car','whose car is that','이 차 누구 차'],
}
for k,v in MORE3.items(): EXTRA_C[k]=EXTRA_C.get(k,[])+v
# ---- Round 3 (after ChatGPT blind set 2; paraphrased) ----
c('CMT-40','ADM',["What is the Internal note on a quote?",'What is Internal for on a quote?','Is Internal only for the committee?'],
  ['견적 Internal은 뭐예요?','Internal 메모는 위원만 봐요?'],
  "Internal is extra information recorded for the project, for the committee. You can see it under View Details on a contractor card, next to Notes and Files.",
  "Internal은 위원회를 위해 프로젝트에 기록한 추가 정보입니다. 업체 카드의 View Details에서 Notes, Files와 함께 볼 수 있습니다.",[L_QUO])
UP['REQ-02']=dict(en="Open Resident Requests and tap + New Request. Choose a category, write a subject and details, add a photo or PDF if it helps, then tap Submit.",ko="Resident Requests에서 + New Request를 누르세요. 분류를 고르고 제목과 내용을 적고, 도움이 되면 사진이나 PDF를 첨부한 뒤 Submit을 누르세요.",links=[('complaints','Write a Request','Request 작성하기')],src='Resident Requests page')
C['CMT-07']['a']['en']="Use Discussion under the project on Quote Approvals. Tap Add Comment, type your message and tap Send. You can Edit or Delete only your own comments. Building Management replies there too."
C['CMT-07']['a']['ko']="Quote Approvals에서 프로젝트 아래 Discussion을 이용하세요. Add Comment를 누르고 내용을 쓴 뒤 Send를 누르면 됩니다. Edit이나 Delete는 내 댓글에만 할 수 있습니다. 건물관리팀도 거기서 답합니다."
C['CMT-32']['a']['en']="Only Building Management can post notices and add or edit works, completed work records, service reports and quote projects, including uploading quotes. Your account can view them."
C['CMT-32']['a']['ko']="공지 게시와 공사, 완료 기록, 점검 보고서, 견적 프로젝트(견적 업로드 포함)의 등록·수정은 건물관리팀만 할 수 있습니다. 이 계정은 볼 수 있습니다."
MORE4={
 'REQ-02':['Can I attach a PDF to a request?','Which button do I press to report an issue?','Do I use New Request for a broken light?','Request에 PDF 첨부 돼요?','New Request로 접수하면 돼요?','어떤 버튼으로 요청해요?'],
 'REQ-08':['Is 24-48 hours the reply time or the repair time?','Does 24 to 48 hours mean the repair is done?','24~48시간은 답변 시간이에요?','48시간이면 수리 완료예요?'],
 'HVC-08':['Can I ask for 26 degrees?','Is 25 the maximum temperature?','Can I change the temperature by 1.5 degrees?','What is the biggest temperature change I can ask for?','25도보다 높게 요청할 수 있어요?','최대 몇 도까지 바꿀 수 있어요?','몇 도까지 설정 가능해요?'],
 'HVC-11':['Can I send another A/C request right away?','Can I resubmit an A/C request straight away?','30분 안에 또 요청해도 돼요?','에어컨 요청 바로 또 해도 돼요?'],
 'PRK-04':['Can visitors use an empty basement spot?','Can my visitor park in an empty space for a few minutes?','빈 주차칸에 방문객이 잠깐 세워도 돼요?'],
 'PRK-06':['Does BM check the CCTV before sending a warning?','Is the CCTV checked before a warning email?','경고 메일 보내기 전에 CCTV 확인해요?'],
 'PRK-03':['Do I need the rego and the bay location for a parking report?','번호판이랑 위치 둘 다 적어야 해요?','Can I attach four photos to a parking report?'],
 'ANN-08':['Are pinned notices always at the top?','Can I see the work dates and affected area in a notice?','고정 공지는 맨 위에 있어요?','공지에서 작업 날짜랑 구역 볼 수 있어요?','공지 PDF 어디서 열어요?'],
 'CMT-05':['Have I picked the vendor by tapping View Details?','Do I still pick a vendor when there is only one quote?','Do I select the vendor before I approve?','Approve 전에 SELECT VENDOR 해야 해요?','View Details 누르면 업체 선택된 거예요?','견적 하나면 업체 자동 선택돼요?'],
 'CMT-01':['Where do I record my approve, hold or decline?','새 견적에 투표하려면 어디로 가요?'],
 'CMT-02':['I picked the wrong vendor, how do I fix it?','I chose the wrong contractor','Do I have to pick the vendor again before voting again?','업체를 잘못 골랐어요','다시 투표하기 전에 업체 다시 골라야 해요?'],
 'CMT-03':['Do the voting numbers change when the committee changes?','Does the approve number change with the number of members?','위원 수가 바뀌면 기준 숫자도 바뀌어요?'],
 'CMT-16':['Does Hold mean wait for more information?','Is Hold the same as reject?','Hold는 반대예요?','Hold는 정보가 더 필요하다는 뜻이에요?'],
 'CMT-10':['Can I press Change Vote after voting closes?','마감 후에 Change Vote 돼요?','투표 마감 뒤에 바꿀 수 있어요?'],
 'CMT-11':['Can an observer read the Discussion but not post?','Observer는 댓글 못 써요?','옵저버는 Discussion 읽기만 해요?'],
 'CMT-08':['Where can I see if I have voted?','Does the bot read the live vote totals?','Can you tell me the vote count?','제가 투표했는지 어디서 봐요?','투표 수 알려줘'],
 'CMT-07':["Can I delete another member's comment?",'Can I edit someone else\'s comment?','다른 위원 댓글 지울 수 있어요?'],
 'CMT-32':['Can a committee member upload a quote?','Can I add a new contractor quote?','견적 업로드 할 수 있어요?'],
 'CMT-21':['Scheduled means the job has not started yet?','Has a Scheduled job started?'],
 'CMT-20':['Where do I find the job scope?','Where is the work scope written?','공사 범위는 어디 써 있어요?'],
 'CMT-22':['Is there a filter for emergency works?','Can I filter finished jobs by a custom date range?','긴급 공사 필터 있어요?'],
 'CMT-28':['Do open quotes count in Cost Analysis?','Are works in progress in the Cost Analysis total?','진행 중인 공사도 합계에 들어가요?'],
 'CMT-27':['Are the Cost Analysis cards inc or ex GST?','카드 네 개는 GST 포함이에요?'],
 'CMT-29':['Can I click a month bar to see the jobs?','Can I open the jobs behind a category total?','지난달 막대 누르면 공사 목록 나와요?','그 달 공사 목록만 볼 수 있어요?'],
 'CMT-25':["Where can I see last month's spend?",'Where is the average job cost shown?','지난달 지출 어디서 봐요?'],
 'CMT-30':['Are lift call-outs kept with lift service records?','Does it include Lift 2 call-outs?','Service Reports에서 리프트 기록 어디서 열어요?','리프트 2 출동 내역도 있어요?'],
 'CMT-31':['Is Expected one of the service statuses?','Can you tell me the exact next fire inspection date?','다음 소방 점검 정확한 날짜 알려줘'],
 'CMT-39':['My A/C request says Failed, where is the reason?','Does My Requests keep the failure reason?','A/C 요청에 Failed라고 떠요','실패 사유도 My Requests에 남아요?'],
}
for k,v in MORE4.items(): EXTRA_C[k]=EXTRA_C.get(k,[])+v
MORE5={
 'REQ-03':['Has my request been answered?','Did BM answer my request?','제 요청에 답변 왔어요?'],
 'CMT-07':['Can I delete my own comment?','Can I delete my comment?','Request에 사진 말고 PDF도?'] ,
 'CMT-33':['Delete my comment','Remove my comment'],
 'REQ-02':['요청에 PDF도 첨부할 수 있나요?','사진 말고 PDF 첨부 돼요?'],
 'CMT-40':['Internal은 위원들만 보는 메모예요?'],
 'CMT-10':['마감 뒤에는 Change Vote 못 눌러요?'],
 'CMT-11':['Observer는 Discussion 읽기만 하고 댓글은 못 써요?'],
 'CMT-21':['공사 상태 어디서 봐요?'],
}
MORE5['CMT-07']=MORE5['CMT-07'][:2]
for k,v in MORE5.items(): EXTRA_C[k]=EXTRA_C.get(k,[])+v
