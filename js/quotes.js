
import { initLayout } from '/js/layout.js';
import { parseComment } from '/js/common.js';

window.deletePc = async function(id, el) {
  if (!confirm('Delete this comment?')) return;
  const { error } = await supabase.from('project_comments').delete().eq('id', id);
  if (error) { showToast('Failed to delete', true); return; }
  const msg = el.closest('.pc-msg');
  if (msg) msg.remove();
};

window.editPc = function(id, el) {
  const msgDiv = el.closest('.pc-msg');
  const bodyDiv = msgDiv.querySelector('.pc-msg-body');
  if (!bodyDiv) return;
  const original = bodyDiv.innerHTML;
  // Build modal
  const overlay = document.createElement('div');
  overlay.id = 'pc-edit-modal-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
  const modal = document.createElement('div');
  modal.style.cssText = 'background:#fff;border-radius:14px;padding:28px;width:100%;max-width:780px;box-shadow:0 20px 60px rgba(0,0,0,0.25);display:flex;flex-direction:column;gap:14px';
  const title = document.createElement('div');
  title.textContent = 'Edit Comment';
  title.style.cssText = 'font-size:16px;font-weight:700;color:#1e293b';
  const editorWrap = document.createElement('div');
  editorWrap.id = 'pc-edit-quill';
  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.cssText = 'background:#f1f5f9;color:#374151;border:none;border-radius:8px;padding:8px 20px;font-size:13px;font-weight:600;cursor:pointer';
  const saveBtn = document.createElement('button');
  saveBtn.textContent = 'Save';
  saveBtn.style.cssText = 'background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 20px;font-size:13px;font-weight:600;cursor:pointer';
  const close = () => overlay.remove();
  cancelBtn.onclick = close;
  overlay.onclick = (e) => { if (e.target === overlay) close(); };
  saveBtn.onclick = async () => {
    const qEdit = modal._quill;
    const txt = qEdit ? qEdit.root.innerHTML : '';
    const plain = qEdit ? qEdit.getText().trim() : '';
    if (!plain) return;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    const { error } = await supabase.from('project_comments').update({ comment: txt }).eq('id', id);
    if (error) { showToast('Failed to update', true); saveBtn.disabled = false; saveBtn.textContent = 'Save'; return; }
    bodyDiv.innerHTML = txt;
    close();
    showToast('Comment updated');
  };
  btnRow.appendChild(cancelBtn);
  btnRow.appendChild(saveBtn);
  modal.appendChild(title);
  modal.appendChild(editorWrap);
  modal.appendChild(btnRow);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  setTimeout(()=>{
    if(window.Quill){
      modal._quill = new Quill('#pc-edit-quill',{theme:'snow',modules:{toolbar:[['bold','italic',{color:[]}]]},placeholder:'Edit your comment...'});
      modal._quill.root.innerHTML = original;
    }
  }, 100);
};
import { getSupabase } from '/js/auth.js';

let allQuotes   = [];
let allVotes    = [];
let votesByProject = new Map();
let userVotesByProject = new Map();
let realtimeRefreshTimer = null;
let supabase    = null;
let user        = null;
let role        = 'observer';
let allProfiles = {};
let currentUserDisplayName = '';
let committeeMembers = [];

// Legacy titles are retained for the current office holders until Position is managed in Users.
const LEGACY_COMMITTEE_POSITIONS = [
  { name: 'Jimmy',   role: 'Chairman', order: 0 },
  { name: 'Michael', role: 'Treasurer', order: 1 },
  { name: 'Michelle',role: 'Secretary', order: 2 }
];
let expandedVendors = {};
let expandedProjectId = null;
const commentDrafts = {};
let pendingFiles    = [];

// Per-(projectId+email) lock – prevents race conditions under fast clicks
const actionLocks = new Map();
const resultEmailSent = new Set(); // PATCH 5: track projects where result email was sent

// Voting thresholds always follow the current Committee roster from profiles.
function getVotingRules(totalVoters = committeeMembers.length) {
  const count = Number.isInteger(totalVoters) && totalVoters > 0 ? totalVoters : 0;
  return {
    totalVoters: count,
    approvalsRequired: count ? Math.floor(count / 2) + 1 : 0,
    declinesToAutoDecline: count ? Math.floor(count / 2) + 1 : 0,
    holdsToAutoHold: count ? Math.ceil(count / 2) : 0
  };
}

function updateVoteRuleBanner() {
  const banner = document.getElementById('voteRuleText');
  if (!banner) return;
  const rules = getVotingRules();
  if (!rules.totalVoters) {
    banner.textContent = 'Committee roster unavailable — voting thresholds cannot be calculated.';
    return;
  }
  const memberLabel = rules.totalVoters === 1 ? 'committee member votes' : 'committee members vote';
  banner.textContent = `${rules.totalVoters} ${memberLabel} · ${rules.approvalsRequired}+ approve → Approved · ${rules.declinesToAutoDecline}+ decline → Declined · ${rules.holdsToAutoHold}+ hold → On Hold`;
}

// ── SINGLE SOURCE OF TRUTH: Voting result calculator ──────────────
// Approve/Decline require a strict majority; Hold requires at least half.
// If every registered Committee member votes without a result, the project is held.
function calculateResult({ approvals, declines, holds, hasTie = false, totalVoted = 0, totalVoters = committeeMembers.length }) {
  const rules = getVotingRules(totalVoters);
  if (!rules.totalVoters) return 'pending';
  if (approvals >= rules.approvalsRequired) return 'approved';
  if (declines >= rules.declinesToAutoDecline) return 'declined';
  if (holds >= rules.holdsToAutoHold) return 'hold';
  if (hasTie && approvals > 0) return 'hold';
  if (totalVoted >= rules.totalVoters) return 'hold';
  return 'pending';
}

// A vendor tie is provisional while votes remain and the Hold threshold is not met.
// Once the Hold threshold is reached or every current Committee member has voted,
// the On Hold result becomes final and can be confirmed by the admin.
function isInterimVendorTie({ hasTie = false, holds = 0, totalVoted = 0, totalVoters = committeeMembers.length } = {}) {
  const rules = getVotingRules(totalVoters);
  return Boolean(hasTie) &&
    rules.totalVoters > 0 &&
    holds < rules.holdsToAutoHold &&
    totalVoted < rules.totalVoters;
}

(function validateTieResolution() {
  const cases = [
    { totalVoters:7, holds:0, totalVoted:2, hasTie:true, expected:true, label:'7 members: early tie remains provisional' },
    { totalVoters:7, holds:4, totalVoted:6, hasTie:true, expected:false, label:'7 members: Hold threshold makes tie final' },
    { totalVoters:7, holds:1, totalVoted:7, hasTie:true, expected:false, label:'7 members: all voted, tie becomes final Hold' },
    { totalVoters:9, holds:0, totalVoted:2, hasTie:true, expected:true, label:'9 members: early tie remains provisional' },
    { totalVoters:9, holds:5, totalVoted:8, hasTie:true, expected:false, label:'9 members: Hold threshold makes tie final' },
    { totalVoters:9, holds:1, totalVoted:9, hasTie:true, expected:false, label:'9 members: all voted, tie becomes final Hold' }
  ];
  let passed = 0;
  let failed = 0;
  cases.forEach(({ totalVoters, holds, totalVoted, hasTie, expected, label }) => {
    const got = isInterimVendorTie({ totalVoters, holds, totalVoted, hasTie });
    if (got === expected) passed++;
    else { failed++; console.error(`[tie-resolution] FAIL: ${label} → got "${got}", expected "${expected}"`); }
  });
  if (failed === 0) console.log(`[tie-resolution] All ${passed} validation tests passed`);
  else console.error(`[tie-resolution] ✖ ${failed} test(s) FAILED`);
})();

// ── Internal validation (runs once on load, logs to console) ──────
(function validateCalculateResult() {
  const cases = [
    { input: { approvals:4, declines:0, holds:0, totalVoted:4, totalVoters:7 }, expected:'approved', label:'7 members: 4A → approved' },
    { input: { approvals:0, declines:4, holds:0, totalVoted:4, totalVoters:7 }, expected:'declined', label:'7 members: 4D → declined' },
    { input: { approvals:0, declines:0, holds:4, totalVoted:4, totalVoters:7 }, expected:'hold', label:'7 members: 4H → hold' },
    { input: { approvals:3, declines:3, holds:0, totalVoted:6, totalVoters:7 }, expected:'pending', label:'7 members: 3A 3D, one pending' },
    { input: { approvals:3, declines:3, holds:1, totalVoted:7, totalVoters:7 }, expected:'hold', label:'7 members: all voted, no majority' },
    { input: { approvals:2, declines:0, holds:0, totalVoted:4, hasTie:true, totalVoters:7 }, expected:'hold', label:'7 members: vendor tie' },
    { input: { approvals:5, declines:0, holds:0, totalVoted:5, totalVoters:8 }, expected:'approved', label:'8 members: 5A → approved' },
    { input: { approvals:0, declines:5, holds:0, totalVoted:5, totalVoters:8 }, expected:'declined', label:'8 members: 5D → declined' },
    { input: { approvals:0, declines:0, holds:4, totalVoted:4, totalVoters:8 }, expected:'hold', label:'8 members: 4H → hold' },
    { input: { approvals:4, declines:4, holds:0, totalVoted:8, totalVoters:8 }, expected:'hold', label:'8 members: all voted, no strict majority' },
    { input: { approvals:0, declines:0, holds:0, totalVoted:0, totalVoters:0 }, expected:'pending', label:'No Committee roster → pending' }
  ];
  let passed = 0;
  let failed = 0;
  cases.forEach(({ input, expected, label }) => {
    const got = calculateResult(input);
    if (got === expected) passed++;
    else { failed++; console.error(`[calculateResult] FAIL: ${label} → got "${got}", expected "${expected}"`); }
  });
  if (failed === 0) console.log(`[calculateResult] All ${passed} dynamic validation tests passed`);
  else console.error(`[calculateResult] ✖ ${failed} dynamic validation test(s) FAILED`);
})();

function updateProfileDirectory(profiles) {
  allProfiles = {};
  const availableProfiles = (profiles || []).filter(p => p && p.email);

  availableProfiles.forEach(p => {
    const email = String(p.email).trim();
    allProfiles[email] = (p.full_name || email.split('@')[0]).trim();
  });

  // Keep the signed-in user's own display name without reading other private profiles.
  if (user?.email && currentUserDisplayName) {
    allProfiles[String(user.email).trim()] = currentUserDisplayName;
  }

  committeeMembers = availableProfiles
    .filter(p => String(p.role || '').trim().toLowerCase() === 'committee')
    .map(p => {
      const email = String(p.email).trim();
      const name = String(p.full_name || email.split('@')[0]).trim();
      const legacyPosition = LEGACY_COMMITTEE_POSITIONS.find(item =>
        name.toLowerCase().startsWith(item.name.toLowerCase())
      );
      const committeeRole = p.committee_position || legacyPosition?.role || 'Committee Member';
      const positionOrder = {
        Chairman: 0,
        Treasurer: 1,
        Secretary: 2,
        'Committee Member': 3
      };
      return {
        email,
        name,
        committeeRole,
        sortOrder: positionOrder[committeeRole] ?? 3
      };
    })
    .sort((a, b) =>
      a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    )
    .map(({ sortOrder, ...member }) => member);

  updateVoteRuleBanner();
}

async function reloadCommitteeProfiles() {
  const { data, error } = await supabase.rpc('get_quote_committee_roster');
  if (error) {
    console.error('Failed to refresh Committee roster:', error);
    return;
  }
  updateProfileDirectory(data || []);
  renderQuotes();
}

let committeeRefreshTimer = null;
function scheduleCommitteeRefresh() {
  clearTimeout(committeeRefreshTimer);
  committeeRefreshTimer = setTimeout(() => {
    committeeRefreshTimer = null;
    reloadCommitteeProfiles();
  }, 180);
}

function scheduleRealtimeRefresh() {
  clearTimeout(realtimeRefreshTimer);
  realtimeRefreshTimer = setTimeout(async () => {
    realtimeRefreshTimer = null;
    await loadData();
    renderQuotes();
  }, 180);
}

async function init() {
  const layoutResult = await initLayout();
  if (!layoutResult) return;
  supabase = layoutResult.supabase;
  user     = layoutResult.user;
  role     = layoutResult.role || 'observer';

  window.logActivity = async function(action, record_id = null) {
    try {
      if (role === 'admin') return;
      await supabase.from('audit_logs').insert({
        user_email: user.email,
        user_role: role,
        action,
        record_id,
        created_at: new Date().toISOString()
      });
    } catch (e) {}
  };
  const [profilesResult, ownProfileResult] = await Promise.all([
    supabase.rpc('get_quote_committee_roster'),
    supabase.from('profiles').select('email, full_name').eq('id', user.id).maybeSingle(),
    loadData()
  ]);
  currentUserDisplayName = String(
    ownProfileResult.data?.full_name || user.user_metadata?.full_name || ''
  ).trim();
  if (ownProfileResult.error) {
    console.warn('Failed to load own profile display name:', ownProfileResult.error);
  }
  if (profilesResult.error) {
    console.error('Failed to load Committee roster:', profilesResult.error);
    showToast('Failed to load Committee members', true);
  } else {
    updateProfileDirectory(profilesResult.data || []);
  }
  if (role === 'admin') {
    const btn = document.getElementById('createProjectBtn');
    if (btn) {
      btn.style.display = '';
      btn.style.visibility = 'visible';
      btn.classList.add('is-visible');
    }
  }
  renderQuotes();

  supabase.channel('quotes-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'quotes'}, scheduleRealtimeRefresh)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'votes'}, scheduleRealtimeRefresh)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'project_comments'}, scheduleRealtimeRefresh)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'profiles'}, scheduleCommitteeRefresh)
    .subscribe();
}

async function loadData() {
  try {
    const [qRes, vRes] = await Promise.all([
      supabase.from('quotes').select('*').eq('archived', false).or('is_emergency.eq.false,is_emergency.is.null').order('created_at', { ascending: false }),
      supabase.from('votes').select('*')
    ]);
    allQuotes = qRes.data || [];
    allVotes  = vRes.data || [];
    votesByProject = new Map();
    userVotesByProject = new Map();
    allVotes.forEach(v => {
      const projectId = v.project_id;
      if (!projectId) return;
      if (!votesByProject.has(projectId)) votesByProject.set(projectId, []);
      votesByProject.get(projectId).push(v);
      if (user?.email && v.user_email === user.email && !userVotesByProject.has(projectId)) {
        userVotesByProject.set(projectId, v);
      }
    });
  } catch(e) {
    console.error('loadData failed:', e);
    showToast('Failed to load data', true);
  }
}



function escHtml(str) {
  if (str == null) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// One row per (project_id, user_email)
function getUserVoteRow(projectId) {
  if (!projectId || !user?.email) return null;
  return userVotesByProject.get(projectId) || null;
}

function getProjectVotes(projectId) {
  if (!projectId) return [];
  const projectRows = votesByProject.get(projectId) || [];
  const activeEmails = new Set(
    committeeMembers.map(member => String(member.email || '').trim().toLowerCase()).filter(Boolean)
  );
  // Do not hide actual vote records if the separate roster lookup is temporarily unavailable.
  if (!activeEmails.size) return projectRows;
  return projectRows.filter(vote =>
    activeEmails.has(String(vote.user_email || '').trim().toLowerCase())
  );
}

function countQuoteProjects(quotes) {
  return new Set((quotes || []).map(q => q.project_id || q.id).filter(Boolean)).size;
}

window.toggleQuoteSection = function(bodyId, button) {
  const body = document.getElementById(bodyId);
  if (!body || !button) return;
  const willOpen = body.hidden;
  body.hidden = !willOpen;
  button.setAttribute('aria-expanded', String(willOpen));
  const chevron = button.querySelector('.quote-section-chevron');
  if (chevron) chevron.textContent = willOpen ? '⌃' : '⌄';
};

function renderQuotes() {
  const visible = allQuotes.filter(q => {
    if (q.work_status !== null || q.completion_date !== null || q.archived || q.is_emergency === true) return false;
    return true;
  });
  const drafts = role === 'admin' ? visible.filter(q => q.status === 'draft') : [];
  const voting = visible.filter(q => q.status === 'voting' || q.status === 'pending');
  const onHold = visible.filter(q => q.status === 'onhold');
  const visibleAccordionProjectIds = new Set(
    [...voting, ...onHold].map(q => String(q.project_id || q.id)).filter(Boolean)
  );
  if (expandedProjectId !== null && !visibleAccordionProjectIds.has(String(expandedProjectId))) {
    expandedProjectId = null;
  }

  const draftSection = document.getElementById('draftSection');
  if (draftSection) draftSection.style.display = role === 'admin' ? '' : 'none';

  const draftCount = document.getElementById('draftCount');
  const votingCount = document.getElementById('currentVotingCount');
  const holdCount = document.getElementById('onHoldCount');
  if (draftCount) draftCount.textContent = countQuoteProjects(drafts);
  if (votingCount) votingCount.textContent = countQuoteProjects(voting);
  if (holdCount) holdCount.textContent = countQuoteProjects(onHold);

  renderPendingQuotes(drafts, 'pendingList', 'No draft quotes.');
  renderPendingQuotes(voting, 'currentVotingList', 'No quotes are currently open for voting.');
  renderOnHoldQuotes(onHold);
}

function renderPendingQuotes(quotes, containerId = 'pendingList', emptyMessage = 'No quotes to display.') {
  const container = document.getElementById(containerId);
  if (!quotes.length) {
    container.innerHTML = '<div style="padding:36px 20px;text-align:center;color:var(--muted);font-size:14px">' + escHtml(emptyMessage) + '</div>';
    return;
  }

  const projectMap = {};
  quotes.forEach(q => {
    const key = q.project_id || q.id;
    if (!projectMap[key]) projectMap[key] = [];
    projectMap[key].push(q);
  });

  // In Current Voting, list contractor quotations from lowest to highest amount.
  if (containerId === 'currentVotingList') {
    Object.values(projectMap).forEach(group => {
      group.sort((a, b) => Number(a.amount || 0) - Number(b.amount || 0));
    });
  }

  container.innerHTML = '';
  const useProjectAccordion = containerId === 'currentVotingList';
  let projectIndex = 0;

  Object.values(projectMap).forEach(group => {
    projectIndex++;
    const first      = group[0];
    const parsed     = parseComment(first.comment);
    const projectKey = first.project_id || first.id;
    if (!projectKey) return;

    const isDraft  = group.every(q => q.status === 'draft');
    const isVoting = group.some(q => q.status === 'voting' || q.status === 'pending');

    const userVoteRow      = getUserVoteRow(projectKey);
    const selectedQuoteId  = userVoteRow?.selected_quote_id || null;
    const selectedQuote    = selectedQuoteId ? (group.find(q => q.id === selectedQuoteId) ?? null) : null;
    const userAlreadyVoted = !!(userVoteRow?.vote && userVoteRow.vote !== '');

    const projectVotes = getProjectVotes(projectKey);
    const votedRows    = projectVotes.filter(v => v.vote && v.vote !== '');

    // ── Unified Voting Engine ──────────────────────────────
    // Per-vendor approve counts (only votes that selected that vendor)
    const vendorApproveMap = {};
    group.forEach(q => { vendorApproveMap[q.id] = 0; });
    votedRows.forEach(v => {
      if (v.vote === 'approve' && v.selected_quote_id && vendorApproveMap[v.selected_quote_id] !== undefined) {
        vendorApproveMap[v.selected_quote_id]++;
      }
    });

    const totalApprovals = votedRows.filter(v => v.vote === 'approve').length;
    const declines       = votedRows.filter(v => v.vote === 'decline').length;
    const holds          = votedRows.filter(v => v.vote === 'hold').length;

    // Max approvals for any single vendor
    const vendorApproveCounts = Object.values(vendorApproveMap);
    const maxVendorApprovals  = vendorApproveCounts.length > 0 ? Math.max(...vendorApproveCounts) : 0;
    // Count vendors tied at the max
    const vendorsAtMax = vendorApproveCounts.filter(c => c === maxVendorApprovals && c > 0).length;

    // For single-quote projects use total approvals directly
    const isSingle  = group.length === 1;
    const approvals = isSingle ? totalApprovals : maxVendorApprovals;

    // Tie: multiple vendors share highest approval count → force hold
    const hasTie = !isSingle && vendorsAtMax > 1 && maxVendorApprovals > 0;

    // ── Single source of truth: calculateResult() ─────────
    const votingRules      = getVotingRules();
    const calcResult       = calculateResult({ approvals, declines, holds, hasTie, totalVoted: votedRows.length });
    const resultApproved   = calcResult === 'approved';
    const resultDeclined   = calcResult === 'declined';
    const resultHold       = calcResult === 'hold';
    const isTieHold        = resultHold && isInterimVendorTie({
      hasTie,
      holds,
      totalVoted: votedRows.length
    });
    const resultDetermined = resultApproved || resultDeclined || (resultHold && !isTieHold);
    const isLocked         = resultDetermined;
    const finalizedStatus  = group.find(q => ['approved','declined','onhold','force_approved'].includes(q.status))?.status || '';
    const isFinalized      = !!finalizedStatus;
    const isVotingClosed   = isLocked || isFinalized;
    const isApprovedOutcome = resultApproved || finalizedStatus === 'approved' || finalizedStatus === 'force_approved';
    const finalizedApprovalQuoteId = group.find(q => ['approved','force_approved'].includes(q.status))?.id || null;
    const committeeWorkflow = role === 'committee' && useProjectAccordion;

    // Winning vendor (for approved result)
    const winnerQuoteId = resultApproved && !isSingle
      ? Object.entries(vendorApproveMap).find(([,c]) => c === maxVendorApprovals)?.[0] || null
      : null;
    const winnerQuote = winnerQuoteId ? (group.find(q => q.id === winnerQuoteId) ?? selectedQuote) : selectedQuote;

    const cat = first.category || parsed.category || 'General';
    const catNumClass = {'General':'pnum-blue','HVAC':'pnum-amber','Fire':'pnum-red','Electrical':'pnum-yellow','Security':'pnum-purple','Plumbing':'pnum-teal','Lift':'pnum-green','Legal':'pnum-pink','Other':'pnum-gray'}[cat] || 'pnum-gray';
    const catIcon = {'General':'','HVAC':'','Fire':'','Electrical':'','Security':'','Plumbing':'','Lift':'','Legal':'','Other':''}[cat] || '';
    const projectIndex_str = String(projectIndex).padStart(2,'0');
    const card = document.createElement('div');
    card.className = 'project-card';
    card.setAttribute('data-cat', cat);

    // Header
    const header = document.createElement('div');
    if (useProjectAccordion && isVoting) {
      const priorityValue = String(parsed.priority || 'Normal').trim().toLowerCase();
      const priorityClass = ['urgent', 'high', 'normal'].includes(priorityValue) ? priorityValue : 'normal';
      const priorityLabel = priorityClass.toUpperCase();
      const prioritySymbol = priorityClass === 'urgent' ? '!' : priorityClass === 'high' ? '↑↑' : '○';
      header.className = 'project-header onhold-list-row current-voting-list-row';
      header.innerHTML = '<span class="project-header-left onhold-header-left">' +
        '<span class="onhold-project-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.75h9l5 5v11.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1.5Z"/><path d="M14 3.75v5h5M8 13h8M8 16.5h8"/></svg></span>' +
        '<span class="onhold-project-heading"><span class="onhold-project-name">' + escHtml(first.project || first.project_title || 'Project') + '</span>' +
        '<span class="onhold-meta"><span>' + escHtml(cat) + '</span><span class="onhold-meta-dot">·</span><span>' + group.length + ' contractor quotation' + (group.length === 1 ? '' : 's') + '</span></span></span></span>' +
        '<span class="onhold-row-right">' +
        '<span class="onhold-project-fact onhold-priority-fact onhold-priority-fact-' + priorityClass + '"><span>PRIORITY</span><strong><span class="onhold-priority-badge onhold-priority-' + priorityClass + '"><span class="onhold-priority-symbol" aria-hidden="true">' + prioritySymbol + '</span>' + priorityLabel + '</span></strong></span>' +
        '<span class="onhold-status-pill current-voting-status-pill">VOTING</span>' +
        '<span class="onhold-row-chevron">⌄</span></span>';
    } else {
      header.className = 'project-header';
      const headerLeft = document.createElement('div');
      headerLeft.className = 'project-header-left';
      headerLeft.innerHTML = `
        <span class="pnum ${catNumClass}">${projectIndex_str}</span>
        <div style="width:36px;height:36px;border-radius:10px;background:#f1f5f9;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">${catIcon}</div>
        <div>
          <span class="project-title">${escHtml(first.project || first.project_title || 'Project')}</span>
          <span class="project-meta">${escHtml(cat)} · ${group.length} vendor${group.length!==1?'s':''}</span>
          ${{Normal:'<span class="badge-priority badge-priority-normal">Normal</span>',High:'<span class="badge-priority badge-priority-high">High</span>',Urgent:'<span class="badge-priority badge-priority-urgent">Urgent</span>'}[parsed.priority||'Normal']||''}
        </div>`;
      header.appendChild(headerLeft);

      const headerRight = document.createElement('div');
      headerRight.style.cssText = 'display:flex;align-items:center;gap:10px';
      if (isDraft) {
        const badge = document.createElement('span');
        badge.className = 'draft-badge';
        badge.textContent = 'Draft';
        headerRight.appendChild(badge);
        if (role === 'admin') {
          const reviewBtn = document.createElement('button');
          reviewBtn.type = 'button';
          reviewBtn.className = 'send-btn';
          reviewBtn.textContent = '👁 Review & Send';
          reviewBtn.title = 'Check everything first — Send to Committee is inside the review screen';
          reviewBtn.onclick = () => openVotingPreview(group, first.project || first.project_title || 'Project', cat, parsed.priority || 'Normal', projectKey);
          headerRight.appendChild(reviewBtn);

          const holdBtn = document.createElement('button');
          holdBtn.className = 'quote-place-hold-btn';
          holdBtn.textContent = 'Place on Hold';
          holdBtn.onclick = () => placeProjectOnHold(group, holdBtn);
          headerRight.appendChild(holdBtn);
        }
      }
      header.appendChild(headerRight);
    }
    card.appendChild(header);

    // Admin Actions – placed at the top of the left Voting Status panel.
    let projectAdminActionsRow = null;
    if (role === 'admin') {
      projectAdminActionsRow = document.createElement('div');
      projectAdminActionsRow.className = 'project-admin-actions-row';

      const addQuoteBtn = document.createElement('button');
      addQuoteBtn.className = 'btn-mgmt btn-mgmt-green';
      addQuoteBtn.textContent = '➕ Add Quote';
      addQuoteBtn.onclick = () => openAddQuoteToProject(projectKey, first.project || first.project_title || 'Project', cat, parsed.priority || 'Normal');
      projectAdminActionsRow.appendChild(addQuoteBtn);

      const expireBtn = document.createElement('button');
      expireBtn.className = 'btn-mgmt btn-mgmt-red';
      expireBtn.textContent = 'Mark as Expired';
      expireBtn.onclick = () => markExpired(group, expireBtn);
      projectAdminActionsRow.appendChild(expireBtn);

      // The row is inserted into the left Voting Status panel below.
    }

    // Vote summary bar (visible during voting)
    const VENDOR_COLORS = [
      { bg: '#dbeafe', border: '#3b82f6', dot: '#1d4ed8' },
      { bg: '#dcfce7', border: '#22c55e', dot: '#15803d' },
      { bg: '#fef3c7', border: '#eab308', dot: '#a16207' },
      { bg: '#fce7f3', border: '#ec4899', dot: '#be185d' },
      { bg: '#ede9fe', border: '#8b5cf6', dot: '#6d28d9' },
    ];
    const vendorColorMap = {};
    group.forEach((q, idx) => { vendorColorMap[q.id] = VENDOR_COLORS[idx % VENDOR_COLORS.length]; });

    // Tally summary now shown inline in the Voting / Admin Controls section title

    // Click hint banner removed

    // Vendor list
    const vendorList = document.createElement('div');
    const isMultiVendorVoting = isVoting && group.length > 1;
    vendorList.className = 'vendor-list' + (isMultiVendorVoting ? ' multi-vendor-voting' : '');

    group.forEach(q => {
      const quoteId = q.id;
      if (!quoteId) return;
      const qParsed    = parseComment(q.comment);
      const isSelected = selectedQuoteId === quoteId;
      const hasSelection = !!selectedQuoteId;

      const vendorItem = document.createElement('div');
      const displayWinnerId = winnerQuoteId || finalizedApprovalQuoteId || selectedQuoteId;
      const isWinner = isApprovedOutcome && (isSingle || quoteId === displayWinnerId);
      vendorItem.className = `vendor-item${isSelected ? ' is-selected' : ''}${isWinner ? ' is-winner' : ''}`;
      vendorItem.id = `vendor-${quoteId}`;
      const vColor = vendorColorMap[quoteId];
      // Option D: white background + colored left bar only
      if (vColor && !isSelected && !isMultiVendorVoting) {
        vendorItem.style.background = '#fff';
        vendorItem.style.borderLeft = `4px solid ${vColor.dot}`;
      }

      const vendorHeader = document.createElement('div');
      vendorHeader.className = `vendor-header${isSelected ? ' hdr-selected' : ''}`;
      if (vColor && !isSelected && !isMultiVendorVoting) vendorHeader.style.background = '#fff';

      const vendorContent = document.createElement('div');
      vendorContent.className = 'vendor-content';
      const selectedTagHtml = (isVoting && isSingle) ? '<span class="vendor-selected-tag">✓ SELECTED</span>' : '';
      const submittedDate = q.created_at
        ? new Date(q.created_at).toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' })
        : '';
      const quoteFiles = Array.isArray(qParsed.files) ? qParsed.files : [];
      const fileReference = quoteFiles.map(file => (file.name || '').match(/\bQ[- ]?\d{3,}\b/i)?.[0].replace(/\s/g, '-')).find(Boolean) || '';
      const quoteReference = q.quote_number || q.quotation_number || q.reference ||
        qParsed.quote_number || qParsed.quotation_number || qParsed.reference || fileReference;
      vendorContent.innerHTML = `
        ${selectedTagHtml}
        <div class="vendor-name">${escHtml(q.vendor || 'Unknown Vendor')}</div>
        ${isMultiVendorVoting && (quoteReference || submittedDate) ? '<div class="vendor-quote-date">' + (quoteReference ? 'Quote: ' + escHtml(quoteReference) : '') + (quoteReference && submittedDate ? ' · ' : '') + (submittedDate ? escHtml(submittedDate) : '') + '</div>' : ''}
        <div class="vendor-meta-row">
          <div class="vendor-amount">$${Number(q.amount || 0).toLocaleString('en-AU')} + GST</div>
        </div>`;
      vendorHeader.appendChild(vendorContent);

      const statusDiv = document.createElement('div');
      statusDiv.className = 'vendor-status';

      if (isVoting && isMultiVendorVoting && !(role === 'committee' && (userAlreadyVoted || isVotingClosed))) {
        // Multi-vendor selection is shown beside View Details below.
      } else if (isVoting) {
        if (isSingle) {
          // Single quote – auto-selected, badge already in vendor-content
        } else if (isSelected) {
          if (role === 'committee' && !isLocked) {
            const deselBtn = document.createElement('button');
            deselBtn.className = 'deselect-btn';
            deselBtn.textContent = 'Change';
            deselBtn.onclick = (e) => {
              e.stopImmediatePropagation();
              doUpsert(projectKey, { selected_quote_id: null }, deselBtn, 'Change');
            };
            statusDiv.appendChild(deselBtn);
          }
        } else if (hasSelection) {
          statusDiv.innerHTML = '<span class="badge-x">✕</span>';
        } else if (role === 'committee' && !isLocked) {
          const selectBtn = document.createElement('button');
          selectBtn.className = 'select-btn';
          selectBtn.textContent = 'Select';
          selectBtn.onclick = (e) => {
            e.stopImmediatePropagation();
            doUpsert(projectKey, { selected_quote_id: quoteId }, selectBtn, 'Select');
          };
          statusDiv.appendChild(selectBtn);
        }
      }
      if (statusDiv.childNodes.length) vendorHeader.appendChild(statusDiv);

      // Show one vendor's details at a time (display only)
      const closeOtherDetails = () => {
        vendorList.querySelectorAll('.vendor-item').forEach(it => {
          if (it === vendorItem) return;
          const d = it.querySelector('.vendor-details'); if (d) d.classList.remove('show');
          const h = it.querySelector('.vendor-header'); if (h) h.classList.remove('is-open');
          const b = it.querySelector('.btn-view-details');
          if (b) { b.classList.remove('is-open'); const sp = b.querySelector('span'); if (sp) sp.textContent = 'View Details'; }
          expandedVendors[it.id.replace('vendor-','')] = false;
        });
      };
      // View Details pulsing button — clear click affordance
      const viewBtn = document.createElement('button');
      viewBtn.className = 'btn-view-details';
      viewBtn.type = 'button';
      viewBtn.setAttribute('aria-expanded', 'false');
      viewBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg><span>View Details</span>';
      viewBtn.onclick = (e) => {
        e.stopImmediatePropagation();
        const details = vendorItem.querySelector('.vendor-details');
        if (!details) return;
        const opened = details.classList.toggle('show');
        // Keep other vendor detail panels open for side-by-side comparison.
        vendorHeader.classList.toggle('is-open', opened);
        viewBtn.classList.toggle('is-open', opened);
        viewBtn.querySelector('span').textContent = opened ? 'Hide Details' : 'View Details';
      viewBtn.setAttribute('aria-expanded', String(opened));
        expandedVendors[quoteId] = opened;
      };
      const vendorMetaRow = vendorContent.querySelector('.vendor-meta-row');
      vendorMetaRow.appendChild(viewBtn);

      if (isVoting && isMultiVendorVoting && !(role === 'committee' && (userAlreadyVoted || isVotingClosed))) {
        const selectBtn = document.createElement('button');
        selectBtn.type = 'button';
        selectBtn.className = 'btn-select-vendor' + (isSelected ? ' is-selected' : '');
        selectBtn.setAttribute('aria-pressed', String(isSelected));
        selectBtn.setAttribute('aria-label', (isSelected ? 'Selected vendor: ' : 'Select vendor: ') + (q.vendor || 'vendor'));

        if (isSelected) {
          selectBtn.textContent = '✓ SELECTED';
          if (role !== 'committee') {
            selectBtn.disabled = true;
            selectBtn.title = 'Only Committee members can change a vendor selection.';
          } else if (isLocked) {
            selectBtn.disabled = true;
            selectBtn.title = 'Voting is closed for this project.';
          } else if (userAlreadyVoted) {
            selectBtn.disabled = true;
            selectBtn.title = 'Select Change Vote before clearing your vendor selection.';
          } else {
            selectBtn.disabled = false;
            selectBtn.title = 'Click again to clear this vendor selection.';
          }
        } else if (role !== 'committee') {
          selectBtn.textContent = 'COMMITTEE ONLY';
          selectBtn.disabled = true;
          selectBtn.title = 'Only Committee members can select a vendor.';
        } else if (isLocked) {
          selectBtn.textContent = 'VOTING CLOSED';
          selectBtn.disabled = true;
          selectBtn.title = 'Voting is closed for this project.';
        } else if (userAlreadyVoted) {
          selectBtn.textContent = 'CHANGE VOTE FIRST';
          selectBtn.disabled = true;
          selectBtn.title = 'Select Change Vote before changing your vendor selection.';
        } else {
          selectBtn.textContent = 'SELECT VENDOR';
          selectBtn.disabled = false;
          selectBtn.title = 'Select this vendor for your vote.';
        }

        selectBtn.setAttribute(
          'aria-label',
          (isSelected && role === 'committee' && !isLocked && !userAlreadyVoted
            ? 'Clear selected vendor: '
            : isSelected ? 'Selected vendor: ' : 'Select vendor: ') + (q.vendor || 'vendor')
        );

        selectBtn.onclick = (e) => {
          e.stopImmediatePropagation();
          if (selectBtn.disabled) return;
          const nextSelection = isSelected ? null : quoteId;
          doUpsert(
            projectKey,
            { selected_quote_id: nextSelection },
            selectBtn,
            isSelected ? 'CLEAR SELECTION' : 'SELECT VENDOR'
          );
        };
        vendorMetaRow.appendChild(selectBtn);
      }

      vendorHeader.onclick = (e) => {
        if (e.target.closest('button,input,label')) return;
        const details = vendorItem.querySelector('.vendor-details');
        if (!details) return;
        const opened = details.classList.toggle('show');
        // Keep other vendor detail panels open for side-by-side comparison.
        vendorHeader.classList.toggle('is-open', opened);
        viewBtn.classList.toggle('is-open', opened);
        viewBtn.querySelector('span').textContent = opened ? 'Hide Details' : 'View Details';
      viewBtn.setAttribute('aria-expanded', String(opened));
        expandedVendors[quoteId] = opened;
      };

      vendorItem.appendChild(vendorHeader);

      const files = Array.isArray(qParsed.files) ? qParsed.files : [];
      const detailsDiv = document.createElement('div');
      detailsDiv.id = 'vendor-details-' + quoteId;
      viewBtn.setAttribute('aria-controls', detailsDiv.id);
      viewBtn.setAttribute('aria-expanded', String(!!expandedVendors[quoteId]));
      detailsDiv.className = 'vendor-details' + (expandedVendors[quoteId] ? ' show' : '');
      if (expandedVendors[quoteId]) {
        vendorHeader.classList.add('is-open');
        viewBtn.classList.add('is-open');
        viewBtn.querySelector('span').textContent = 'Hide Details';
        viewBtn.setAttribute('aria-expanded', 'true');
      }
      const mkLine = (label, val) => {
        const d = document.createElement('div'); d.className = 'detail-line';
        d.innerHTML = '<span class="detail-label">' + label + '</span><span>' + escHtml(val) + '</span>';
        return d;
      };
      if(q.notes){const nd=document.createElement('div');nd.className='detail-line';nd.innerHTML='<span class="detail-label">Notes:</span><span>'+window.sanitizeNoteHtml(q.notes || '—')+'</span>';detailsDiv.appendChild(nd);}else{detailsDiv.appendChild(mkLine('Notes:','—'));}
      if (['admin','committee','observer'].includes(role)) {
        if (qParsed.note) {
          const id = document.createElement('div');
          id.className = 'detail-line';
          id.innerHTML = '<span class="detail-label">Internal:</span><span>' + window.sanitizeNoteHtml(qParsed.note) + '</span>';
          detailsDiv.appendChild(id);
        } else {
          detailsDiv.appendChild(mkLine('Internal:', '—'));
        }
      }
      const filesLine = document.createElement('div'); filesLine.className = 'detail-line';
      filesLine.innerHTML = '<span class="detail-label">Files:</span>';
      if (files.length) {
        const fw = document.createElement('div'); fw.className = 'detail-files attachment-grid';
        files.forEach(f => {
          const a = document.createElement('a');
          a.className = 'detail-file-link attachment-card'; a.href = '#';
          const ext = (f.name || '').split('.').pop().toLowerCase();
          const fileBadge = ext === 'pdf' ? 'PDF'
            : ['doc','docx'].includes(ext) ? 'WORD'
            : ['xls','xlsx'].includes(ext) ? 'XLS'
            : ['jpg','jpeg','png','gif','webp','svg'].includes(ext) ? 'IMG' : 'FILE';
          const badgeClass = fileBadge.toLowerCase();
          const sizeLabel = f.size ? Math.round(Number(f.size)/1024).toLocaleString('en-AU') + ' KB' : '';
          a.innerHTML = `<span class="attachment-badge attachment-badge-${badgeClass}">${fileBadge}</span><span class="attachment-info"><span class="attachment-name">${escHtml(f.name)}</span><span class="attachment-size">${sizeLabel}</span></span><span class="attachment-open">OPEN ↗</span>`;
          a.onclick = (e) => { e.preventDefault(); openFileViewer(f.path || f.url || '', f.name, f.type || ''); };
          fw.appendChild(a);
        });
        detailsDiv.appendChild(filesLine);
        detailsDiv.appendChild(fw);
      } else {
        const ns = document.createElement('span');
        ns.style.cssText = 'color:var(--muted);margin-left:4px;font-size:13px';
        ns.textContent = 'No files attached';
        filesLine.appendChild(ns);
        detailsDiv.appendChild(filesLine);
      }
      // Admin Edit 버튼 — 기존 editQuote() 함수 호출
      const _editFinalized = group.some(q => ['approved','declined','force_approved'].includes(q.status));
      if (role === 'admin' && !_editFinalized) {
        const editRow = document.createElement('div');
        editRow.style.cssText = 'padding:10px 0 4px;display:flex;justify-content:flex-end';
        const editBtn = document.createElement('button');
        editBtn.className = 'btn-mgmt btn-mgmt-blue';
        editBtn.textContent = 'Edit';
        editBtn.onclick = (e) => { e.stopPropagation(); editQuote(quoteId); };
        editRow.appendChild(editBtn);
        detailsDiv.appendChild(editRow);
      }
      vendorItem.appendChild(detailsDiv);
      vendorList.appendChild(vendorItem);
    });

    if (isVoting && role === 'committee') {
      const step1 = document.createElement('div');
      step1.className = 'step-title';
      const step1Label = group.length > 1
        ? 'Quotes (' + group.length + ') · Choose a vendor'
        : 'Quote · Review quotation';
      step1.innerHTML = '<span class="step-num">1</span>' + step1Label;
      card.appendChild(step1);
    }
    card.appendChild(vendorList);

    // Draft: non-admin sees placeholder, admin still sees controls
    if (isDraft && role !== 'admin') {
      const overlay = document.createElement('div');
      overlay.className = 'draft-overlay';
      overlay.textContent = 'This quote is in draft. Waiting for admin to send to committee.';
      card.appendChild(overlay);
      container.appendChild(card);
      return;
    }

    const votingSection = document.createElement('div');
    votingSection.className = 'voting-section';

    // (Old "Voting" section removed — vote buttons now inline next to YOU HAVE NOT VOTED banner)

    // Admin force controls – always visible when voting
    if (role === 'admin' && isVoting) {
      const adminTitle = document.createElement('div');
      adminTitle.className = 'section-title qc-admin-title';
      adminTitle.textContent = 'ADMIN CONTROLS';
      votingSection.appendChild(adminTitle);

      const adminRow = document.createElement('div');
      adminRow.className = 'btn-admin-row';
      [
        { label: 'Force Approve', status: 'approved', cls: 'btn-approve' },
        { label: 'Force Hold',    status: 'onhold',   cls: 'btn-hold'    },
        { label: 'Force Decline', status: 'declined', cls: 'btn-decline' }
      ].forEach(({ label, status, cls }) => {
        const btn = document.createElement('button');
        btn.className = `btn-action ${cls}`;
        btn.textContent = label;
        btn.onclick = () => {
          if (status !== 'declined' && !selectedQuote && group.length > 1) { showToast('Please select a vendor first', true); return; }
          const targetId = selectedQuote?.id || group[0]?.id || null;
          forceAction(status, targetId, group, btn);
        };
        adminRow.appendChild(btn);
      });
      votingSection.appendChild(adminRow);

      const pjId = group[0]?.project_id || projectKey;
      const pjVotes = getProjectVotes(pjId);
      const votedSet = new Set(pjVotes.filter(v => v.vote).map(v => v.user_email));
      const pendingMs = committeeMembers.filter(m => m.email && !votedSet.has(m.email));

      if (pendingMs.length > 0) {
        const remindRow = document.createElement('div');
        remindRow.className = 'qc-admin-reminders';
        remindRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center';

        const isSingleVendor = group.length === 1;
        const buildPayload = (recipients) => ({
          project: group[0].project || group[0].project_title || 'Project',
          recipients,
          quotes: group.filter(q => q.vendor).map(q => ({
            vendor: q.vendor, amount: q.amount || 0,
            approvals: isSingleVendor
              ? pjVotes.filter(v => v.vote === 'approve').length
              : pjVotes.filter(v => v.vote === 'approve' && v.selected_quote_id === q.id).length,
            holds: pjVotes.filter(v => v.vote === 'hold').length,
            declines: pjVotes.filter(v => v.vote === 'decline').length
          })),
          votes: committeeMembers.map(cm => {
            const vRow = pjVotes.find(v => v.user_email === cm.email);
            const selQ = vRow?.selected_quote_id
              ? group.find(q => q.id === vRow.selected_quote_id)
              : (isSingleVendor && vRow?.vote === 'approve' ? group[0] : null);
            return { name: cm.name, committeeRole: cm.committeeRole || '', vote: vRow?.vote || '', vendor: selQ?.vendor || '' };
          }),
          totalMembers: committeeMembers.length
        });

        const reminderUrl = 'https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-quote-reminder';
        const remindAllBtn = document.createElement('button');
        remindAllBtn.className = 'btn-mgmt btn-mgmt-blue';
        remindAllBtn.textContent = 'Remind Non-Voters (' + pendingMs.length + ')';
        remindAllBtn.onclick = async () => {
          remindAllBtn.disabled = true;
          remindAllBtn.textContent = 'Sending...';
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error('Your login session has expired. Please sign in again.');
            await sendEmailRequest(reminderUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token },
              body: JSON.stringify(buildPayload(pendingMs.map(m => m.email)))
            });
            showToast('Reminder sent to ' + pendingMs.length + ' members');
          } catch(e) {
            console.error('Bulk reminder email failed:', e);
            showToast('Failed to send reminder: ' + getEmailFailureMessage(e), true);
          }
          remindAllBtn.disabled = false;
          remindAllBtn.textContent = 'Remind Non-Voters (' + pendingMs.length + ')';
        };
        remindRow.appendChild(remindAllBtn);

        const testBtn = document.createElement('button');
        testBtn.className = 'btn-mgmt btn-mgmt-test';
        testBtn.textContent = 'Test (Me)';
        testBtn.onclick = async () => {
          testBtn.disabled = true;
          testBtn.textContent = 'Sending...';
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.access_token) throw new Error('Your login session has expired. Please sign in again.');
            await sendEmailRequest(reminderUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token },
              body: JSON.stringify(buildPayload(['sp77249.redmyre@gmail.com']))
            });
            showToast('Test reminder sent to yourself');
          } catch(e) {
            console.error('Test reminder email failed:', e);
            showToast('Failed to send test reminder: ' + getEmailFailureMessage(e), true);
          }
          testBtn.disabled = false;
          testBtn.textContent = 'Test (Me)';
        };
        remindRow.appendChild(testBtn);

        pendingMs.forEach(m => {
          const pb = document.createElement('button');
          pb.className = 'btn-mgmt btn-mgmt-committee';
          pb.textContent = m.name.split(' ')[0];
          pb.onclick = async () => {
            pb.disabled = true;
            pb.textContent = 'Sending...';
            try {
              const { data: { session } } = await supabase.auth.getSession();
              if (!session?.access_token) throw new Error('Your login session has expired. Please sign in again.');
              await sendEmailRequest(reminderUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token },
                body: JSON.stringify(buildPayload([m.email]))
              });
              showToast('Reminder sent to ' + m.name.split(' ')[0]);
              pb.disabled = false;
              pb.textContent = m.name.split(' ')[0];
            } catch(e) {
              console.error('Individual reminder email failed:', e);
              showToast('Failed to send reminder to ' + m.name.split(' ')[0] + ': ' + getEmailFailureMessage(e), true);
              pb.disabled = false;
              pb.textContent = m.name.split(' ')[0];
            }
          };
          remindRow.appendChild(pb);
        });

        votingSection.appendChild(remindRow);
      }
    }

    // Voting status – full committee grid (RENDERED FIRST, but moved to top via DOM)
    const voteStatusFrag = document.createDocumentFragment();
    const voteTitle = document.createElement('div');
    voteTitle.className = 'section-title';
    const voteTallyHTML = isVoting ? `<span class="tally-inline"><span class="tally-pill" style="background:#dcfce7;color:#166534">${totalApprovals}</span><span class="tally-pill" style="background:#fee2e2;color:#991b1b">${declines}</span><span class="tally-pill" style="background:#fef3c7;color:#92400e">${holds}</span></span>` : '';
    voteTitle.innerHTML = 'Voting Status' + voteTallyHTML;
    const voteStatusHeading = document.createElement('div');
    voteStatusHeading.className = 'voting-status-heading';
    voteStatusHeading.innerHTML =
      '<span class="voting-status-icon" aria-hidden="true">' +
        '<svg viewBox="0 0 48 48" focusable="false">' +
          '<path d="M15 10H11.5A3.5 3.5 0 0 0 8 13.5v28A3.5 3.5 0 0 0 11.5 45h25a3.5 3.5 0 0 0 3.5-3.5v-28A3.5 3.5 0 0 0 36.5 10H33"/>' +
          '<path d="M18 7h12a3 3 0 0 1 3 3v6H15v-6a3 3 0 0 1 3-3Z"/>' +
          '<path d="M18 23h13M18 30h13M18 37h9"/>' +
        '</svg>' +
      '</span>' +
      '<span class="voting-status-label">VOTING STATUS</span>';
    voteStatusFrag.appendChild(voteStatusHeading);
    voteStatusFrag.appendChild(voteTitle);

    // Vote tally bars (display only — uses the numbers already calculated above)
    const voteTop = document.createElement('div');
    voteTop.className = 'vote-top';
    const tallyBox = document.createElement('div');
    tallyBox.className = 'tally-box';
    const tallyLeft = Math.max(0, votingRules.totalVoters - votedRows.length);
    const tallyLead = isDraft ? 'Voting has not started'
      : resultApproved ? 'Approved'
      : resultDeclined ? 'Declined'
      : resultHold ? (isTieHold ? 'Tie – please reconsider' : 'On hold')
      : 'Not decided yet';
    const tallyRow = (cls, label, n, need) => {
      const safeNeed = Number(need) || 0;
      const needLabel = safeNeed ? safeNeed : '—';
      const width = safeNeed ? Math.min(100, Math.round(n / safeNeed * 100)) : 0;
      return '<div class="meter m-' + cls + '"><div class="m-row"><span class="m-name">' + label + '</span><span class="m-count"><b>' + n + '</b> of ' + needLabel + ' needed</span></div>' +
        '<div class="m-track"><div class="m-fill" style="width:' + width + '%"></div></div></div>';
    };
    const remainingText = votingRules.totalVoters
      ? tallyLeft + ' of ' + votingRules.totalVoters + ' committee members still to vote'
      : 'Committee roster unavailable';
    tallyBox.innerHTML = '<div class="m-lead">' + tallyLead + '</div><div class="m-sub">' + remainingText + '</div>' +
      tallyRow('ok', 'Approve', approvals, votingRules.approvalsRequired) +
      tallyRow('hold', 'Hold', holds, votingRules.holdsToAutoHold) +
      tallyRow('no', 'Decline', declines, votingRules.declinesToAutoDecline);
    voteTop.appendChild(tallyBox);

    const voteStepTitle = document.createElement('div');
    voteStepTitle.className = 'step-title step-vote vote-step-title';
    const voteStepLabel = role === 'committee' ? 'Your vote' : 'Voting result';
    voteStepTitle.innerHTML = '<span class="step-num">2</span>' + voteStepLabel +
      (selectedQuote ? ' on ' + escHtml(selectedQuote.vendor) : '');
    if (role === 'committee' && (isVoting || isVotingClosed) && !isDraft) voteTop.appendChild(voteStepTitle); // Committee-only voting guidance.

    voteStatusFrag.appendChild(voteTop);

    const voteGrid = document.createElement('div');
    voteGrid.className = 'voting-grid';

    const membersToShow = committeeMembers.length
      ? committeeMembers
      : [...new Map(projectVotes
          .filter(v => v.user_email)
          .map(v => {
            const email = String(v.user_email).trim().toLowerCase();
            return [email, {
              email,
              name: allProfiles[email] || email.split('@')[0],
              committeeRole: ''
            }];
          })).values()];

    // Committee action controls are rendered in the right column during layout assembly.
    let committeeActionWrap = null;
    if (committeeWorkflow && isVoting && !isVotingClosed) {
      const hasVoted = userAlreadyVoted;
      const inlineActions = document.createElement('div');
      inlineActions.className = 'qc-committee-vote-row' + (hasVoted ? ' is-single' : '');

      if (hasVoted) {
        // Reuse the existing Change Vote action and its existing database update behaviour.
        const changeBtn = document.createElement('button');
        changeBtn.className = 'btn-action qc-change-vote-btn';
        changeBtn.type = 'button';
        changeBtn.textContent = 'CHANGE VOTE';
        changeBtn.onclick = async () => {
          changeBtn.disabled = true;
          await doUpsert(projectKey, { vote: null, selected_quote_id: null }, changeBtn, 'Change Vote');
          changeBtn.disabled = false;
        };
        inlineActions.appendChild(changeBtn);
      } else if (selectedQuote || isSingle) {
        ['approve','hold','decline'].forEach(type => {
          const btn = document.createElement('button');
          btn.className = 'btn-action btn-' + type;
          btn.type = 'button';
          btn.textContent = type.charAt(0).toUpperCase() + type.slice(1);
          btn.onclick = async () => {
            inlineActions.querySelectorAll('button').forEach(b => { b.disabled = true; });
            const payload = { vote: type };
            if (!isSingle && type === 'approve' && !userVoteRow?.selected_quote_id && selectedQuote) {
              payload.selected_quote_id = selectedQuote.id;
            }
            await doUpsert(projectKey, payload, btn, btn.textContent);
            inlineActions.querySelectorAll('button').forEach(b => { b.disabled = false; });
          };
          inlineActions.appendChild(btn);
        });
      }

      if (inlineActions.children.length) committeeActionWrap = inlineActions;
    }

    if (membersToShow.length > 0) {
      membersToShow.forEach(member => {
        const vRow = projectVotes.find(v => v.user_email === member.email);
        const cell = document.createElement('div');
        const isMe = member.email === user.email;
        cell.className = 'vote-cell' + (isMe ? ' vote-cell-me' : '');

        let valueText = 'Pending';
        let valueCls  = 'v-pending';

        if (vRow && vRow.vote && vRow.vote !== '') {
          const selQ = vRow.selected_quote_id
            ? group.find(q => q.id === vRow.selected_quote_id)
            : (group.length === 1 && vRow.vote === 'approve' ? group[0] : null);
          const voteLabel = vRow.vote === 'approve' ? '✓ Approve' : vRow.vote === 'hold' ? 'Hold' : '✕ Decline';
          valueCls  = vRow.vote === 'approve' ? 'v-approve' : vRow.vote === 'hold' ? 'v-hold' : 'v-decline';
          valueText = (selQ ? escHtml(selQ.vendor) + ' → ' : '') + voteLabel;
        } else if (isFinalized) {
          valueCls  = 'v-closed';
          valueText = 'Closed';
        }

        const shortRole = (member.committeeRole || '').replace('Committee Member', 'Committee');
        const memberLabel = shortRole ? escHtml(member.name) + (isMe ? ' (You)' : '') + ' (' + escHtml(shortRole) + ')' : escHtml(member.name) + (isMe ? ' (You)' : '');
        cell.innerHTML = '<span class="vote-who"><span class="vote-name">' + escHtml(member.name) + (isMe ? ' (You)' : '') + '</span>' + (shortRole ? '<span class="vote-role">' + escHtml(shortRole) + '</span>' : '') + '</span><span class="vote-value ' + valueCls + '">' + valueText + '</span>';
        voteGrid.appendChild(cell);
      });
    } else {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:var(--muted);padding:12px;text-align:center;grid-column:1/-1';
      empty.textContent = 'No votes recorded yet';
      voteGrid.appendChild(empty);
    }
    const rosterTitle = document.createElement('div');
    rosterTitle.className = 'roster-title';
    rosterTitle.textContent = 'Votes so far';
    voteStatusFrag.appendChild(rosterTitle);
    voteStatusFrag.appendChild(voteGrid);
    // Put the admin action row FIRST inside the left-panel status fragment.
    // This guarantees it appears above the VOTING STATUS header and tally, never below the roster.
    if (projectAdminActionsRow) {
      voteStatusFrag.insertBefore(projectAdminActionsRow, voteStatusFrag.firstChild);
    }

    // Insert the complete toolbar + Voting Status block at the top of the left panel.
    votingSection.insertBefore(voteStatusFrag, votingSection.firstChild);

    // Discussion
    const commTitle = document.createElement('div');
    commTitle.className = 'section-title';
    commTitle.innerHTML = 'Discussion';
    votingSection.appendChild(commTitle);

    const thread = document.createElement('div');
    thread.className = 'pc-thread';
    thread.id = 'pcThread_' + projectKey;
    votingSection.appendChild(thread);

    const loadProjectComments = async () => {
      const { data: pcs } = await supabase.from('project_comments')
        .select('*').eq('project_id', projectKey).order('created_at', { ascending: true });
      thread.innerHTML = '';
      if (!pcs || !pcs.length) {
        thread.innerHTML = '<div style="color:var(--muted);text-align:center;padding:10px;font-size:13px">No comments yet</div>';
        return;
      }
      pcs.forEach((pc, idx) => {
        const isOwn = pc.user_email === user.email;
        const isEven = idx % 2 === 0;
        const msgDiv = document.createElement('div');
        msgDiv.className = 'pc-msg ' + (isEven ? 'pc-msg-committee' : 'pc-msg-admin');
        const displayName = pc.user_name || allProfiles[pc.user_email] || pc.user_email?.split('@')[0] || 'Unknown';
        const nameColor = isEven ? '#2563eb' : '#166534';
        const dt = new Date(pc.created_at).toLocaleString('en-AU', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
        msgDiv.innerHTML = `<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><div class="pc-msg-name" style="color:${nameColor};font-weight:900;font-size:18px">${escHtml(displayName)}</div><div class="pc-msg-time" style="margin-top:0">${dt}</div>${isOwn ? '<div style="display:flex;gap:5px;margin-left:auto"><button onclick="editPc(\'' + pc.id + '\', this)" style="background:#eff6ff;color:#2563eb;border:1px solid #bfdbfe;border-radius:6px;padding:2px 10px;font-size:11px;font-weight:600;cursor:pointer">Edit</button><button onclick="deletePc(\'' + pc.id + '\', this)" style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;border-radius:6px;padding:2px 10px;font-size:11px;font-weight:600;cursor:pointer">Delete</button></div>' : ''}</div><div class="pc-msg-body">${pc.comment.includes("<") ? pc.comment : pc.comment.replace(/\n/g, "<br>")}</div>`;
        const pcMain = document.createElement('div');
        pcMain.className = 'pc-main';
        while (msgDiv.firstChild) pcMain.appendChild(msgDiv.firstChild);
        const pcAv = document.createElement('div');
        pcAv.className = 'pc-av' + (isOwn ? ' pc-av-me' : '');
        pcAv.textContent = String(displayName || '?').trim().charAt(0).toUpperCase();
        msgDiv.appendChild(pcAv);
        msgDiv.appendChild(pcMain);
        thread.appendChild(msgDiv);
      });
      thread.scrollTop = thread.scrollHeight;
    }
    loadProjectComments();

    // Add Comment
    const inputTitle = document.createElement('div');
    inputTitle.className = 'section-title';
    inputTitle.innerHTML = 'Add Comment';
    votingSection.appendChild(inputTitle);

    if (role !== 'observer') {
      const inputArea = document.createElement('div');
      inputArea.className = 'input-area';
      const editorDiv = document.createElement('div');
      editorDiv.id = 'commentEditor_' + projectKey;
      const submitBtn = document.createElement('button');
      submitBtn.className = 'submit-btn';
      submitBtn.textContent = 'Send';
      submitBtn.onclick = async () => {
        const qEditor = inputArea._quill;
        const txt = qEditor ? qEditor.root.innerHTML : '';
        const plainTxt = qEditor ? qEditor.getText().trim() : '';
        if (!plainTxt) { showToast('Please enter a comment', true); return; }
        submitBtn.disabled = true;
        const { error } = await supabase.from('project_comments').insert({
          project_id: projectKey,
          user_email: user.email,
          user_name: allProfiles[user.email] || user.email?.split('@')[0] || '',
          comment: txt
        });
        if (error) { showToast('Failed to send', true); }
        else {
          delete commentDrafts[projectKey];

          const visibleEditorDiv = document.getElementById('commentEditor_' + projectKey);
          const visibleQuill = visibleEditorDiv?.parentElement?._quill || null;
          if (qEditor) qEditor.setText('');
          if (visibleQuill && visibleQuill !== qEditor) visibleQuill.setText('');

          await loadProjectComments();
          if (window.logActivity) window.logActivity('QUOTE_COMMENTED', projectKey);
        }
        submitBtn.disabled = false;
      };
      inputArea.appendChild(editorDiv);
      setTimeout(()=>{
        if(window.Quill && editorDiv.isConnected){
          const qEditor = new Quill(editorDiv, {theme:'snow',modules:{toolbar:[['bold','italic',{color:[]}]]},placeholder:'Type your comment...'});
          inputArea._quill = qEditor;

          qEditor.on('text-change', () => {
            const draftHtml = qEditor.root.innerHTML;
            if (qEditor.getText().trim()) {
              commentDrafts[projectKey] = draftHtml;
            } else {
              delete commentDrafts[projectKey];
            }
          });

          const savedDraft = commentDrafts[projectKey];
          if (savedDraft) qEditor.clipboard.dangerouslyPasteHTML(savedDraft);
        }
      }, 100);
      const submitRow = document.createElement('div');
      submitRow.className = 'submit-row';
      submitRow.appendChild(submitBtn);
      inputArea.appendChild(submitRow);
      votingSection.appendChild(inputArea);
    }

    // Result box
    const resultBox = document.createElement('div');
    let resultClass = 'result-pending';
    let resultHTML  = 'RESULT: PENDING';

    if (resultApproved) {
      resultClass = 'result-approved';
      const displayVendor = winnerQuote ? escHtml(winnerQuote.vendor) : (selectedQuote ? escHtml(selectedQuote.vendor) : '—');
      resultHTML  = '✓ ' + displayVendor + ' selected by majority';
    } else if (resultDeclined) {
      resultClass = 'result-declined';
      resultHTML  = 'RESULT: Declined';
    } else if (resultHold) {
      if (isTieHold) {
        resultClass = 'result-tie';
        resultHTML  = 'RESULT: Tie — Please reconsider your selection';
      } else {
        resultClass = 'result-onhold';
        const holdReason = (approvals >= votingRules.approvalsRequired && declines >= votingRules.declinesToAutoDecline) ? ' (Conflict)' : '';
        resultHTML  = 'RESULT: On Hold' + holdReason;
      }
    }

    resultBox.className = 'result-box ' + resultClass;
    resultBox.innerHTML = resultHTML;

    // Result panel – shown directly beneath Step 2 in the voting panel.
    const resultRow = document.createElement('div');
    const resultPanelState = resultApproved ? 'approved'
      : resultDeclined ? 'declined'
      : resultHold ? 'hold'
      : 'pending';
    resultRow.className = 'result-row result-panel result-panel-' + resultPanelState;

    const resultInfo = document.createElement('div');
    resultInfo.className = 'result-panel-info';
    resultInfo.appendChild(resultBox);

    if (resultDetermined) {
      const lockNotice = document.createElement('div');
      lockNotice.className = 'result-lock-notice';
      lockNotice.textContent = 'VOTING CLOSED';
      resultInfo.appendChild(lockNotice);
    }
    resultRow.appendChild(resultInfo);

    const resultActions = document.createElement('div');
    resultActions.className = 'result-actions';

    // Confirm button – only when result determined
    if (role === 'admin' && isVoting && resultDetermined) {
      // BUG 1 FIX: winnerQuoteId 없으면 votes에서 직접 재계산
      let confirmQuoteId = null;
      if (resultApproved) {
        if (winnerQuoteId) {
          confirmQuoteId = winnerQuoteId;
        } else if (isSingle) {
          confirmQuoteId = group[0]?.id || null;
        } else {
          const reMap = {};
          group.forEach(q => { reMap[q.id] = 0; });
          votedRows.forEach(v => { if (v.vote === 'approve' && v.selected_quote_id && reMap[v.selected_quote_id] !== undefined) reMap[v.selected_quote_id]++; });
          const maxC = Math.max(...Object.values(reMap), 0);
          confirmQuoteId = maxC > 0 ? Object.entries(reMap).find(([,c]) => c === maxC)?.[0] || null : null;
        }
      }
      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'confirm-btn';
      confirmBtn.innerHTML = 'Confirm &amp; Send Notification';
      confirmBtn.onclick = () => confirmSelection(confirmQuoteId, group, confirmBtn, calcResult);
      resultActions.appendChild(confirmBtn);

      // NEW: Test Email button — sends preview to admin's own inbox only.
      // Does NOT touch quotes/votes tables (no status change, no vote deletion).
      const testBtn = document.createElement('button');
      testBtn.className = 'confirm-btn result-test-btn';
      testBtn.innerHTML = 'Send Test Email';
      testBtn.onclick = () => sendTestEmail(confirmQuoteId, group, calcResult, votedRows, totalApprovals, approvals, declines, holds, testBtn);
      resultActions.appendChild(testBtn);
    }

    if (resultActions.childElementCount) resultRow.appendChild(resultActions);
    if (isVoting && !isDraft && !committeeWorkflow) voteTop.appendChild(resultRow);

    // Current Voting layout: fixed left status panel; committee workflow and controls on the right.
    {
      const qcBody = document.createElement('div'); qcBody.className = 'qc-body';
      const qcMain = document.createElement('div'); qcMain.className = 'qc-main';

      if (committeeWorkflow && !isDraft) {
        const statusBanner = document.createElement('div');
        statusBanner.className = 'vote-status-banner ' +
          (isVotingClosed ? 'vote-status-banner-closed' : userAlreadyVoted ? 'vote-status-banner-voted' : 'vote-status-banner-unvoted');

        if (isVotingClosed) {
          statusBanner.innerHTML =
            '<span class="vote-status-icon" aria-hidden="true">✓</span>' +
            '<span class="vote-status-copy"><strong>VOTING CLOSED</strong><small>The voting process has been completed.</small></span>';
        } else if (userAlreadyVoted) {
          statusBanner.innerHTML =
            '<span class="vote-status-icon" aria-hidden="true">✓</span>' +
            '<span class="vote-status-copy"><strong>YOUR VOTE HAS BEEN RECORDED</strong><small>Thank you for your participation.</small></span>';
        } else {
          statusBanner.innerHTML =
            '<span class="vote-status-icon" aria-hidden="true">!</span>' +
            '<span class="vote-status-copy"><strong>YOU HAVE NOT VOTED YET</strong></span>';
        }
        qcMain.appendChild(statusBanner);
      } else if (role === 'admin' && !isDraft && (isVoting || isVotingClosed)) {
        const statusBanner = document.createElement('div');
        statusBanner.className = 'vote-status-banner ' +
          (isVotingClosed ? 'vote-status-banner-closed' : 'vote-status-banner-admin');
        if (isVotingClosed) {
          statusBanner.innerHTML =
            '<span class="vote-status-icon" aria-hidden="true">✓</span>' +
            '<span class="vote-status-copy"><strong>VOTING CLOSED</strong><small>The voting process has been completed.</small></span>';
        } else {
          statusBanner.innerHTML =
            '<span class="vote-status-icon" aria-hidden="true">◷</span>' +
            '<span class="vote-status-copy"><strong>VOTING IN PROGRESS</strong><small>Committee voting is currently open.</small></span>';
        }
        qcMain.appendChild(statusBanner);
      } else {
        // Existing non-committee / observer warning behaviour.
        const unvotedBanner = votingSection.querySelector('.vote-status-banner-unvoted');
        if (unvotedBanner) {
          const bannerWrap = unvotedBanner.closest('.vote-controls-wrap');
          qcMain.appendChild(unvotedBanner);
          const inlineActions = bannerWrap?.querySelector(':scope > div');
          if (inlineActions && !inlineActions.children.length) inlineActions.remove();
          if (bannerWrap && !bannerWrap.children.length) bannerWrap.remove();
        }
      }

      const s1 = card.querySelector(':scope > .step-title');
      if (s1) qcMain.appendChild(s1);

      if (voteStepTitle && voteStepTitle.parentNode) {
        const step2Row = document.createElement('div');
        step2Row.className = 'qc-step2-row';
        step2Row.appendChild(voteStepTitle);

        if (committeeWorkflow) {
          const resultBadge = document.createElement('div');
          const resultLabel = isVotingClosed
            ? (isApprovedOutcome ? 'RESULT: APPROVED'
              : resultDeclined || finalizedStatus === 'declined' ? 'RESULT: DECLINED'
              : resultHold || finalizedStatus === 'onhold' ? 'RESULT: ON HOLD'
              : 'RESULT: CLOSED')
            : 'RESULT: PENDING';
          resultBadge.className = 'qc-result-badge' + (isVotingClosed ? ' is-closed' : ' is-pending');
          resultBadge.innerHTML = (isVotingClosed ? '<span aria-hidden="true">✓</span>' : '<span aria-hidden="true">◷</span>') +
            '<strong>' + resultLabel + '</strong>';
          step2Row.appendChild(resultBadge);
        }
        qcMain.appendChild(step2Row);
      }

      const qcVoteActions = document.createElement('div');
      qcVoteActions.className = 'qc-vote-actions';

      // Existing result notification controls remain available to administrators only.
      const resultPanel = votingSection.querySelector('.result-panel');
      if (resultPanel) qcVoteActions.appendChild(resultPanel);

      if (committeeWorkflow && committeeActionWrap && !isVotingClosed) {
        qcVoteActions.appendChild(committeeActionWrap);
      }

      // Admin controls and reminder actions remain in their existing right-side group.
      const adminTitle = committeeWorkflow ? null : votingSection.querySelector(':scope > .qc-admin-title');
      const adminRow = votingSection.querySelector(':scope > .btn-admin-row');
      const remindRow = votingSection.querySelector(':scope > .qc-admin-reminders');
      if (adminTitle || adminRow || remindRow) {
        const adminGroup = document.createElement('div');
        adminGroup.className = 'qc-admin-action-group';
        if (adminTitle) adminGroup.appendChild(adminTitle);
        if (adminRow) adminGroup.appendChild(adminRow);
        if (remindRow) adminGroup.appendChild(remindRow);
        qcVoteActions.appendChild(adminGroup);
      }

      if (qcVoteActions.childElementCount) qcMain.appendChild(qcVoteActions);

      qcMain.appendChild(vendorList);
      const qcDisc = document.createElement('div'); qcDisc.className = 'qc-discuss';
      [commTitle, thread, inputTitle].forEach(n => qcDisc.appendChild(n));
      const ia = votingSection.querySelector(':scope > .input-area'); if (ia) qcDisc.appendChild(ia);
      votingSection.classList.add('qc-side');
      if (isDraft) {
        votingSection.classList.add('qc-draft');
        const dn = document.createElement('div'); dn.className = 'qc-draft-note';
        dn.innerHTML = '<b>Voting has not started</b><span>Voting opens after you click Send to Committee. Vote buttons and results will appear here.</span>';
        votingSection.insertBefore(dn, votingSection.firstChild);
      }
      qcBody.appendChild(qcMain); qcBody.appendChild(votingSection);
      card.appendChild(qcBody);
      card.appendChild(qcDisc);
    }
    if (useProjectAccordion && isVoting) {
      const accordionBody = document.createElement('div');
      accordionBody.className = 'current-voting-project-content';
      accordionBody.id = 'current-voting-content-' + projectIndex;
      const isProjectExpanded = String(expandedProjectId) === String(projectKey);
      accordionBody.hidden = !isProjectExpanded;

      header.classList.add('current-voting-project-toggle');
      header.setAttribute('role', 'button');
      header.setAttribute('tabindex', '0');
      header.setAttribute('aria-expanded', String(isProjectExpanded));
      const initialChevron = header.querySelector('.onhold-row-chevron');
      if (initialChevron) initialChevron.textContent = isProjectExpanded ? '⌃' : '⌄';
      header.setAttribute('aria-controls', accordionBody.id);

      const toggleProject = () => {
        const opened = accordionBody.hidden;

        if (opened) {
          // Only one project can be open across CURRENT VOTING and ON HOLD.
          document.querySelectorAll('#currentVotingList .current-voting-project-content').forEach(otherBody => {
            if (otherBody === accordionBody) return;
            otherBody.hidden = true;
            const otherHeader = otherBody.parentElement?.querySelector('.current-voting-project-toggle');
            if (otherHeader) {
              otherHeader.setAttribute('aria-expanded', 'false');
              const otherChevron = otherHeader.querySelector('.onhold-row-chevron');
              if (otherChevron) otherChevron.textContent = '⌄';
            }
          });

          document.querySelectorAll('#onHoldList .onhold-project-details').forEach(otherDetails => {
            otherDetails.hidden = true;
            const otherCard = otherDetails.closest('.onhold-project-card');
            const otherHeader = otherCard?.querySelector('.onhold-list-row');
            if (otherHeader) {
              otherHeader.setAttribute('aria-expanded', 'false');
              const otherChevron = otherHeader.querySelector('.onhold-row-chevron');
              if (otherChevron) otherChevron.textContent = '⌄';
            }
          });
        }

        expandedProjectId = opened ? projectKey : null;
        accordionBody.hidden = !opened;
        header.setAttribute('aria-expanded', String(opened));
        const chevron = header.querySelector('.onhold-row-chevron');
        if (chevron) chevron.textContent = opened ? '⌃' : '⌄';
      };
      header.onclick = toggleProject;
      header.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleProject();
        }
      };

      // Keep the project title row at the top; only collapse the voting content below it.
      while (header.nextSibling) accordionBody.appendChild(header.nextSibling);
      card.appendChild(accordionBody);
    }
    container.appendChild(card);
  });
}



function renderOnHoldQuotes(quotes) {
  const container = document.getElementById('onHoldList');
  if (!container) return;
  container.innerHTML = '';

  if (!quotes.length) {
    container.innerHTML = '<div style="padding:28px 20px;text-align:center;color:var(--muted);font-size:14px">No quotes are currently on hold.</div>';
    return;
  }

  const projectMap = {};
  quotes.forEach(q => {
    const key = q.project_id || q.id;
    if (!projectMap[key]) projectMap[key] = [];
    projectMap[key].push(q);
  });

  const projects = Object.values(projectMap);

  // Keep project-level priority and hold-date ordering unchanged.
  // Within each On Hold project, show contractor quotations from lowest to highest amount.
  projects.forEach(group => {
    group.sort((a, b) => Number(a.amount || 0) - Number(b.amount || 0));
  });

  // Priority always takes precedence; within each priority, older holds appear first.
  const getProjectPriorityRank = group => {
    const priority = String(parseComment(group[0]?.comment)?.priority || 'Normal').trim().toLowerCase();
    return priority === 'urgent' ? 0 : priority === 'high' ? 1 : 2;
  };
  const getProjectHoldTime = group => {
    const rawDate = group[0]?.status_changed_at || group[0]?.created_at;
    const timestamp = rawDate ? Date.parse(rawDate) : NaN;
    return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
  };
  projects.sort((a, b) =>
    getProjectPriorityRank(a) - getProjectPriorityRank(b) ||
    getProjectHoldTime(a) - getProjectHoldTime(b)
  );

  const table = document.createElement('div');
  table.className = 'onhold-table';

  projects.forEach((group, index) => {
    const first = group[0];
    const projectKey = first.project_id || first.id;
    const projectName = first.project || first.project_title || 'Project';
    const parsedFirst = parseComment(first.comment);
    const category = first.category || parsedFirst.category || 'General';
    const priorityValue = String(parsedFirst.priority || 'Normal').trim().toLowerCase();
    const priorityClass = ['urgent', 'high', 'normal'].includes(priorityValue) ? priorityValue : 'normal';
    const priorityLabel = priorityClass.toUpperCase();
    const prioritySymbol = priorityClass === 'urgent' ? '!' : priorityClass === 'high' ? '↑↑' : '○';
    const priority = priorityClass.charAt(0).toUpperCase() + priorityClass.slice(1);

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'project-header onhold-list-row';
    const isProjectExpanded = String(expandedProjectId) === String(projectKey);
    row.setAttribute('aria-expanded', String(isProjectExpanded));
    const holdTimestamp = first.status_changed_at || first.created_at;
    const holdDate = holdTimestamp ? new Date(holdTimestamp).toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' }) : '—';
    row.innerHTML = '<span class="project-header-left onhold-header-left">' +
      '<span class="onhold-project-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.75h9l5 5v11.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1.5Z"/><path d="M14 3.75v5h5M8 13h8M8 16.5h8"/></svg></span>' +
      '<span class="onhold-project-heading"><span class="onhold-project-name">' + escHtml(projectName) + '</span>' +
      '<span class="onhold-meta"><span>' + escHtml(category) + '</span><span class="onhold-meta-dot">·</span><span>' + group.length + ' contractor quotation' + (group.length === 1 ? '' : 's') + '</span></span></span></span>' +
      '<span class="onhold-row-right"><span class="onhold-project-fact onhold-priority-fact onhold-priority-fact-' + priorityClass + '"><span>PRIORITY</span><strong><span class="onhold-priority-badge onhold-priority-' + priorityClass + '"><span class="onhold-priority-symbol" aria-hidden="true">' + prioritySymbol + '</span>' + priorityLabel + '</span></strong></span>' +
      '<span class="onhold-project-fact"><span>ON HOLD SINCE</span><strong>' + escHtml(holdDate) + '</strong></span>' +
      '<span class="onhold-status-pill">ON HOLD</span><span class="onhold-row-chevron">⌄</span></span>';

    const details = document.createElement('div');
    details.className = 'onhold-project-details';
    details.hidden = !isProjectExpanded;
    const initialChevron = row.querySelector('.onhold-row-chevron');
    if (initialChevron) initialChevron.textContent = isProjectExpanded ? '⌃' : '⌄';

    row.onclick = () => {
      const opened = details.hidden;

      // Only one project can be open across CURRENT VOTING and ON HOLD.
      if (opened) {
        document.querySelectorAll('#currentVotingList .current-voting-project-content').forEach(otherBody => {
          otherBody.hidden = true;
          const otherHeader = otherBody.parentElement?.querySelector('.current-voting-project-toggle');
          if (otherHeader) {
            otherHeader.setAttribute('aria-expanded', 'false');
            const otherChevron = otherHeader.querySelector('.onhold-row-chevron');
            if (otherChevron) otherChevron.textContent = '⌄';
          }
        });
      }

      container.querySelectorAll('.onhold-project-card').forEach(otherCard => {
        const otherDetails = otherCard.querySelector('.onhold-project-details');
        const otherRow = otherCard.querySelector('.onhold-list-row');
        if (!otherDetails || otherDetails === details) return;
        otherDetails.hidden = true;
        if (otherRow) {
          otherRow.setAttribute('aria-expanded', 'false');
          const otherChevron = otherRow.querySelector('.onhold-row-chevron');
          if (otherChevron) otherChevron.textContent = '⌄';
        }
      });

      expandedProjectId = opened ? projectKey : null;
      details.hidden = !opened;
      row.setAttribute('aria-expanded', String(opened));
      const chevron = row.querySelector('.onhold-row-chevron');
      if (chevron) chevron.textContent = opened ? '⌃' : '⌄';
    };

    if (role === 'admin') {
      const actions = document.createElement('div');
      actions.className = 'onhold-project-actions';

      const addQuoteBtn = document.createElement('button');
      addQuoteBtn.type = 'button';
      addQuoteBtn.className = 'btn-mgmt btn-mgmt-green';
      addQuoteBtn.textContent = '+ Add Quote';
      addQuoteBtn.onclick = (e) => {
        e.stopPropagation();
        openAddQuoteToProject(projectKey, projectName, category, priority);
      };
      actions.appendChild(addQuoteBtn);

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mgmt btn-mgmt-blue';
      editBtn.textContent = 'Edit Project';
      actions.appendChild(editBtn);

      const expireBtn = document.createElement('button');
      expireBtn.type = 'button';
      expireBtn.className = 'btn-mgmt btn-mgmt-red';
      expireBtn.textContent = 'Mark as Expired';
      expireBtn.onclick = (e) => {
        e.stopPropagation();
        markExpired(group, expireBtn);
      };
      actions.appendChild(expireBtn);

      const reviewBtn = document.createElement('button');
      reviewBtn.type = 'button';
      reviewBtn.className = 'send-btn';
      reviewBtn.textContent = '👁 Preview & Start Voting';
      reviewBtn.title = 'Open the preview first. You can start voting with or without an email from the preview.';
      reviewBtn.onclick = (e) => {
        e.stopPropagation();
        openVotingPreview(group, projectName, category, priority, projectKey);
      };
      actions.appendChild(reviewBtn);

      const editForm = document.createElement('div');
      editForm.className = 'edit-project-form onhold-edit-form';
      editForm.id = 'ef-form-' + projectKey;
      editForm.style.display = 'none';
      editForm.innerHTML = '<div class="edit-form-row">' +
        '<div class="edit-form-field"><label class="edit-form-label">Project Title</label><input class="edit-form-input" id="ef-title-' + projectKey + '" value="' + escHtml(projectName) + '" placeholder="Project title"></div>' +
        '<div class="edit-form-field"><label class="edit-form-label">Category</label><select class="edit-form-select" id="ef-cat-' + projectKey + '">' +
        ['General','HVAC','Fire','Electrical','Security','Plumbing','Lift','Legal'].map(v => '<option value="' + v + '"' + (v === category ? ' selected' : '') + '>' + v + '</option>').join('') +
        '</select></div>' +
        '<div class="edit-form-field"><label class="edit-form-label">Priority</label><select class="edit-form-select" id="ef-pri-' + projectKey + '">' +
        ['Normal','High','Urgent'].map(v => '<option value="' + v + '"' + (v === priority ? ' selected' : '') + '>' + v + '</option>').join('') +
        '</select></div><div><button type="button" class="btn-mgmt btn-mgmt-blue" id="ef-save-' + projectKey + '">Save</button> ' +
        '<button type="button" class="btn-mgmt" onclick="document.getElementById(\'ef-form-' + projectKey + '\').style.display=\'none\'">Cancel</button></div></div>';
      const holdSaveBtn = editForm.querySelector('#ef-save-' + CSS.escape(String(projectKey)));
      if (holdSaveBtn) {
        holdSaveBtn.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          window.saveProjectEdit(projectKey, group.map(q => q.id));
        });
      }
      editBtn.onclick = (e) => {
        e.stopPropagation();
        editForm.style.display = editForm.style.display === 'none' ? 'block' : 'none';
      };

      details.appendChild(actions);
      details.appendChild(editForm);
    }

    const vendorList = document.createElement('div');
    vendorList.className = 'vendor-list onhold-vendor-list';

    group.forEach(q => {
      const parsed = parseComment(q.comment);
      const item = document.createElement('div');
      item.className = 'vendor-item onhold-vendor-item';

      const header = document.createElement('div');
      header.className = 'vendor-header onhold-vendor-header';
      const vendorIcon = document.createElement('span');
      vendorIcon.className = 'onhold-vendor-icon';
      vendorIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6.2a5 5 0 0 0-6.3 6.3l-5.1 5.1a2.1 2.1 0 0 0 3 3l5.1-5.1a5 5 0 0 0 6.3-6.3l-3 3-3-3 3-3Z"/></svg>';
      const content = document.createElement('div');
      content.className = 'vendor-content onhold-vendor-content';
      content.innerHTML = '<div class="vendor-name">' + escHtml(q.vendor || 'Unknown Vendor') + '</div><div class="onhold-vendor-subtitle">CONTRACTOR QUOTATION</div>';
      const amount = document.createElement('div');
      amount.className = 'onhold-vendor-price';
      amount.innerHTML = '<strong>$' + Number(q.amount || 0).toLocaleString('en-AU') + '</strong><span>+ GST</span>';
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn-view-details onhold-toggle-details';
      viewBtn.setAttribute('aria-expanded', 'false');
      viewBtn.innerHTML = '<span class="onhold-toggle-label">View Details</span><span class="onhold-toggle-chevron">⌄</span>';
      header.appendChild(vendorIcon);
      header.appendChild(content);
      header.appendChild(amount);
      header.appendChild(viewBtn);

      const detail = document.createElement('div');
      detail.className = 'onhold-vendor-detail';
      detail.hidden = true;

      const addLine = (label, value, isHtml = false, lineClass = '') => {
        const line = document.createElement('div');
        line.className = 'onhold-detail-line' + (lineClass ? ' ' + lineClass : '');
        const labelEl = document.createElement('span');
        labelEl.className = 'onhold-detail-label';
        labelEl.textContent = label;
        const valueEl = document.createElement('div');
        valueEl.className = 'onhold-detail-value';
        if (isHtml) valueEl.innerHTML = value || '—';
        else valueEl.textContent = value || '—';
        line.appendChild(labelEl);
        line.appendChild(valueEl);
        detail.appendChild(line);
      };

      addLine('Scope / Notes', window.sanitizeNoteHtml(q.notes || '—'), true, 'onhold-detail-scope');
      if (['admin','committee','observer'].includes(role)) {
        addLine('Internal Notes', window.sanitizeNoteHtml(parsed.note || '—'), true, 'onhold-detail-internal');
      }
      addLine('Category', q.category || parsed.category || 'General', false, 'onhold-detail-category');
      addLine('Priority', parsed.priority || 'Normal', false, 'onhold-detail-priority');

      const files = Array.isArray(parsed.files) ? parsed.files : [];
      const filesLine = document.createElement('div');
      filesLine.className = 'onhold-detail-line onhold-detail-attachments';
      const filesLabel = document.createElement('span');
      filesLabel.className = 'onhold-detail-label';
      filesLabel.textContent = 'Attachments (' + files.length + ')';
      filesLine.appendChild(filesLabel);

      if (files.length) {
        const filesWrap = document.createElement('div');
        filesWrap.className = 'detail-files attachment-grid';
        files.forEach(f => {
          const ext = (f.name || '').split('.').pop().toLowerCase();
          const badge = ext === 'pdf' ? 'PDF'
            : ['doc','docx'].includes(ext) ? 'WORD'
            : ['xls','xlsx'].includes(ext) ? 'XLS'
            : ['jpg','jpeg','png','gif','webp','svg'].includes(ext) ? 'IMG' : 'FILE';
          const size = f.size ? Math.round(Number(f.size)/1024).toLocaleString('en-AU') + ' KB' : '';
          const link = document.createElement('a');
          link.href = '#';
          link.className = 'detail-file-link attachment-card';
          link.innerHTML = '<span class="attachment-badge attachment-badge-' + badge.toLowerCase() + '">' + badge + '</span>' +
            '<span class="attachment-info"><span class="attachment-name">' + escHtml(f.name || 'Attachment') + '</span><span class="attachment-size">' + size + '</span></span>' +
            '<span class="attachment-open">OPEN ↗</span>';
          link.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            openFileViewer(f.path || f.url || '', f.name || 'Attachment', f.type || '');
          };
          filesWrap.appendChild(link);
        });
        filesLine.appendChild(filesWrap);
      } else {
        const noFiles = document.createElement('span');
        noFiles.className = 'onhold-detail-value';
        noFiles.textContent = 'No files attached';
        filesLine.appendChild(noFiles);
      }
      detail.appendChild(filesLine);

      if (role === 'admin') {
        const editQuoteRow = document.createElement('div');
        editQuoteRow.className = 'onhold-edit-quote-row';
        editQuoteRow.style.cssText = 'display:flex;justify-content:flex-end;padding-top:14px;margin-top:8px;border-top:1px solid rgba(128,166,204,.2)';
        const editQuoteBtn = document.createElement('button');
        editQuoteBtn.type = 'button';
        editQuoteBtn.className = 'btn-mgmt btn-mgmt-blue';
        editQuoteBtn.textContent = 'Edit Quote';
        editQuoteBtn.onclick = (e) => {
          e.stopPropagation();
          editQuote(q.id);
        };
        editQuoteRow.appendChild(editQuoteBtn);
        detail.appendChild(editQuoteRow);
      }

      const toggleDetail = (e) => {
        if (e) e.stopPropagation();
        const opened = detail.hidden;
        detail.hidden = !opened;
        viewBtn.classList.toggle('is-open', opened);
        viewBtn.setAttribute('aria-expanded', String(opened));
        const label = viewBtn.querySelector('.onhold-toggle-label');
        if (label) label.textContent = opened ? 'Hide Details' : 'View Details';
      };
      viewBtn.onclick = toggleDetail;
      header.onclick = toggleDetail;

      item.appendChild(header);
      item.appendChild(detail);
      vendorList.appendChild(item);
    });

    details.appendChild(vendorList);
    const projectCard = document.createElement('div');
    projectCard.className = 'project-card onhold-project-card';
    projectCard.setAttribute('data-cat', category);
    projectCard.appendChild(row);
    projectCard.appendChild(details);
    table.appendChild(projectCard);
  });

  container.appendChild(table);
}

async function placeProjectOnHold(group, triggerBtn) {
  if (!requireAdmin('place projects on hold')) return;
  if (!Array.isArray(group) || !group.length || !group.every(q => q.status === 'draft')) {
    showToast('Only Draft projects can be placed on hold', true);
    return;
  }
  const projectName = group[0].project || group[0].project_title || 'this project';
  if (!confirm('Place "' + projectName + '" on hold? Committee members will be able to view the quotes without an email being sent.')) return;
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = 'Saving…'; }
  try {
    const ids = group.map(q => q.id).filter(Boolean);
    if (!ids.length) throw new Error('No quote IDs found');
    const { error } = await supabase.from('quotes').update({
      status: 'onhold',
      status_changed_at: new Date().toISOString()
    }).in('id', ids);
    if (error) throw error;
    showToast('Project placed on hold');
    await loadData();
    renderQuotes();
  } catch (e) {
    console.error('placeProjectOnHold error:', e);
    showToast('Failed to place project on hold', true);
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = 'Place on Hold'; }
  }
}

async function permanentlyDeleteProject(group) {
  if (!requireAdmin('permanently delete projects')) throw new Error('Administrator access required.');
  if (!Array.isArray(group) || !group.length) throw new Error('No project quotes supplied');
  const projectId = group[0].project_id || group[0].id;
  const ids = group.map(q => q.id).filter(Boolean);
  if (!projectId || !ids.length) throw new Error('Invalid project identifiers');

  const storagePaths = [];
  group.forEach(q => {
    const parsed = parseComment(q.comment);
    (Array.isArray(parsed.files) ? parsed.files : []).forEach(file => {
      const rawPath = String(file.path || '').replace(/^\/+/, '');
      const cleanPath = rawPath.replace(/^quotes\//, '');
      if (cleanPath.startsWith(String(q.id) + '/')) storagePaths.push(cleanPath);
    });
  });
  const uniquePaths = [...new Set(storagePaths)];

  // Remove the project rows first and verify the DELETE policy actually allowed it.
  const { data: deletedQuotes, error: quoteError } = await supabase
    .from('quotes').delete().in('id', ids).select('id');
  if (quoteError) throw quoteError;
  const deletedIds = new Set((deletedQuotes || []).map(row => row.id));
  if (deletedIds.size !== ids.length) {
    throw new Error('Quote deletion was blocked or incomplete. No related records were intentionally removed.');
  }

  const cleanupWarnings = [];
  const { data: existingVotes, error: voteReadError } = await supabase
    .from('votes').select('id').eq('project_id', projectId);
  if (voteReadError) {
    cleanupWarnings.push('vote records');
  } else {
    const { data: deletedVotes, error: votesError } = await supabase
      .from('votes').delete().eq('project_id', projectId).select('id');
    if (votesError || (deletedVotes || []).length !== (existingVotes || []).length) {
      cleanupWarnings.push('vote records');
    }
  }

  const { data: existingComments, error: commentReadError } = await supabase
    .from('project_comments').select('id').eq('project_id', projectId);
  if (commentReadError) {
    cleanupWarnings.push('project comments');
  } else {
    const { data: deletedComments, error: commentsError } = await supabase
      .from('project_comments').delete().eq('project_id', projectId).select('id');
    if (commentsError || (deletedComments || []).length !== (existingComments || []).length) {
      cleanupWarnings.push('project comments');
    }
  }

  for (let i = 0; i < uniquePaths.length; i += 1000) {
    const batch = uniquePaths.slice(i, i + 1000);
    const { data: removedFiles, error: storageError } = await supabase.storage.from('quotes').remove(batch);
    if (storageError || (removedFiles || []).length !== batch.length) {
      cleanupWarnings.push('attached files');
      console.error('Quote attachment cleanup incomplete:', storageError || 'Removed file count did not match requested count');
      break;
    }
  }
  return { cleanupWarnings };
}

/*
  CORE UPSERT
  - Uses supabase upsert with onConflict: 'project_id,user_email'
  - No insert/update branching
  - Strict vote-once guard
  - Strict null checks
*/
async function doUpsert(projectId, fields, triggerBtn, btnOrigText, onSuccess) {
  // PATCH 5: strict null/undefined safety
  if (!projectId || typeof projectId !== 'string' || !projectId.trim()) { showToast('Invalid project', true); return; }
  if (!user?.email || typeof user.email !== 'string' || !user.email.trim()) { showToast('Authentication error', true); return; }

  const lockKey = projectId + '|' + user.email;
  if (actionLocks.get(lockKey)) return;
  actionLocks.set(lockKey, true);

  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '…'; }

  try {
    // A recorded vote locks the selected vendor until Change Vote clears both fields.
    if (fields.selected_quote_id !== undefined && fields.vote !== null) {
      if (role !== 'committee') {
        showToast('Only Committee members can select a vendor.', true);
        return;
      }
      const existingSelection = getUserVoteRow(projectId);
      if (existingSelection?.vote && existingSelection.vote !== '' &&
          fields.selected_quote_id !== existingSelection.selected_quote_id) {
        showToast('Select Change Vote before changing your vendor selection.', true);
        return;
      }
    }

    // Hard vote lock – re-fetch from local state, block any overwrite
    if (fields.vote !== undefined && fields.vote !== null) {
      const current = getUserVoteRow(projectId);
      // Result-lock guard: recalculate from latest allVotes before allowing vote
      const guardGroup   = allQuotes.filter(q => (q.project_id || q.id) === projectId && (q.status === 'voting' || q.status === 'pending'));
      const guardVoted   = getProjectVotes(projectId).filter(v => v.vote && v.vote !== '');
      const guardSingle  = guardGroup.length === 1;
      const gVMap        = {};
      guardGroup.forEach(q => { gVMap[q.id] = 0; });
      guardVoted.forEach(v => { if (v.vote === 'approve' && v.selected_quote_id && gVMap[v.selected_quote_id] !== undefined) gVMap[v.selected_quote_id]++; });
      const gVals        = Object.values(gVMap);
      const gMaxA        = guardSingle ? guardVoted.filter(v => v.vote === 'approve').length : (gVals.length > 0 ? Math.max(...gVals) : 0);
      const gCntMax      = gVals.filter(c => c === gMaxA && c > 0).length;
      const gHasTie      = !guardSingle && gCntMax > 1 && gMaxA > 0;
      const gDec         = guardVoted.filter(v => v.vote === 'decline').length;
      const gHold        = guardVoted.filter(v => v.vote === 'hold').length;
      const gResult      = calculateResult({ approvals: gMaxA, declines: gDec, holds: gHold, hasTie: gHasTie, totalVoted: guardVoted.length });
      if (gResult !== 'pending' && !(gResult === 'hold' && gHasTie)) {
        showToast('Voting is already closed – result determined', true);
        if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = btnOrigText; }
        return;
      }

      // Voting requires vendor selection (skip for single-quote projects)
      const pGroupForCheck = allQuotes.filter(q => (q.project_id || q.id) === projectId && (q.status === 'voting' || q.status === 'pending'));
      if (pGroupForCheck.length !== 1 && fields.vote !== 'hold' && fields.vote !== 'decline' && !current?.selected_quote_id) {
        showToast('Please select a vendor first', true);
        if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = btnOrigText; }
        return;
      }
    }

    // INSERT / UPDATE 분기 — 중복 row 원천 차단
    const existingRow = getUserVoteRow(projectId);
    const mergedFields = {};
    Object.entries(fields).forEach(([k, v]) => { if (v !== undefined) mergedFields[k] = v; });

    let error;
    if (existingRow?.id) {
      // 기존 row → UPDATE (id 기준, 절대 중복 없음)
      ({ error } = await supabase
        .from('votes')
        .update(mergedFields)
        .eq('id', existingRow.id));
    } else {
      // 새 row → INSERT
      const insertPayload = { project_id: projectId, user_email: user.email, ...mergedFields };
      ({ error } = await supabase
        .from('votes')
        .insert(insertPayload));
    }

    if (error) throw error;

    if (onSuccess) onSuccess();

    const key = Object.keys(fields)[0];
    const msgs = {
      selected_quote_id: fields.selected_quote_id ? 'Vendor selected' : 'Selection cleared',
      vote:    `Vote recorded: ${fields.vote}`,
      comment: 'Comment submitted'
    };
    showToast(msgs[key] || '✔ Saved');
    await loadData();
    renderQuotes();

    // Notify admin when voting result is first determined (non-blocking)
    if (fields.vote) {
      try {
        const pVotes   = getProjectVotes(projectId);
        const pVoted   = pVotes.filter(v => v.vote && v.vote !== '');
        const pGroup   = allQuotes.filter(q => (q.project_id || q.id) === projectId && (q.status === 'voting' || q.status === 'pending'));
        if (pGroup.length > 0) {
          const pFirst      = pGroup[0];
          const pIsSingle   = pGroup.length === 1;
          const vMap        = {};
          pGroup.forEach(q => { vMap[q.id] = 0; });
          pVoted.forEach(v => { if (v.vote === 'approve' && v.selected_quote_id && vMap[v.selected_quote_id] !== undefined) vMap[v.selected_quote_id]++; });
          const vMapVals    = Object.values(vMap);
          const maxA        = pIsSingle ? pVoted.filter(v => v.vote === 'approve').length : (vMapVals.length > 0 ? Math.max(...vMapVals) : 0);
          const cntAtMax    = vMapVals.filter(c => c === maxA && c > 0).length;
          const pHasTie     = !pIsSingle && cntAtMax > 1 && maxA > 0;
          const pDec        = pVoted.filter(v => v.vote === 'decline').length;
          const pHold       = pVoted.filter(v => v.vote === 'hold').length;
          const pCalcResult = calculateResult({ approvals: maxA, declines: pDec, holds: pHold, hasTie: pHasTie, totalVoted: pVoted.length });
          if (pCalcResult !== 'pending' && !resultEmailSent.has(projectId)) {
            resultEmailSent.add(projectId);
            const resultLabel = pCalcResult === 'approved' ? 'Approved' : pCalcResult === 'declined' ? 'Declined' : 'On Hold';
            // Push to admin(s)
            // 2026-12-10: admin 계정이 2개 이상이면 .eq('role','admin').single()이
            // "multiple rows" 에러를 던져서 이 알림이 통째로 조용히 실패하던 버그
            // (catch에 걸려 사라짐). admin 계정 1개를 직접 찾지 않고, hvac.html과
            // 동일한 target_role:'admin' 방식으로 바꿔 send-push.js가 push_enabled=true인
            // admin 전원에게 보내도록 수정 (admin이 몇 명이든, 꺼둔 admin은 자동 제외됨).
            try {
              const { data: { session: pushSession } } = await supabase.auth.getSession();
              await fetch('/api/send-push', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${pushSession.access_token}` },
                body: JSON.stringify({ target_role: 'admin', title: `🗳 Voting Complete — ${resultLabel}`, message: `${pFirst.project || pFirst.project_title || 'Project'} — Please confirm`, url: '/pages/quotes.html' })
              });
            } catch(pushErr) {}
          }
        }
      } catch(notifyErr) { console.warn('Result notification error:', notifyErr); }
    }
  } catch(e) {
    console.error('doUpsert error:', JSON.stringify(e));
    showToast('Failed to save. Please try again.', true);
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = btnOrigText; }
  } finally {
    actionLocks.set(lockKey, false);
    if (triggerBtn && triggerBtn.textContent === '…') {
      triggerBtn.disabled = false;
      triggerBtn.textContent = btnOrigText;
    }
  }
}

// Review-and-send screen: a fully interactive mock-up of what the Committee will see
// (View Details etc. all work for real), with the REAL "Send to Committee" button living
// inside it. Nothing is written to the DB, pushed, or emailed until that button is clicked.
function openVotingPreview(group, projectName, category, priority, projectKey) {
  if (!Array.isArray(group) || !group.length) return;

  const overlay = document.createElement('div');
  overlay.setAttribute('data-quotes-review', '1');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,27,51,.72);display:flex;flex-direction:column;align-items:stretch;overflow:auto;padding:14px;box-sizing:border-box';
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const previewBar = document.createElement('div');
  previewBar.style.cssText = 'position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;width:100%;max-width:1600px;box-sizing:border-box;margin:0 auto 12px;padding:13px 16px;background:#fff8e7;border:1px solid #f2d28b;border-radius:12px;box-shadow:0 4px 18px rgba(15,27,51,.16)';
  const previewText = document.createElement('div');
  previewText.style.cssText = 'display:flex;flex-direction:column;gap:3px;min-width:220px;flex:1';
  previewText.innerHTML = '<strong style="font-size:13px;font-weight:900;letter-spacing:.04em;color:#805500">COMMITTEE VOTING PREVIEW</strong><span style="font-size:12px;color:#765f35">Review the quotes first. No email is sent from this preview unless you choose the email option.</span>';
  previewBar.appendChild(previewText);

  const previewActions = document.createElement('div');
  previewActions.style.cssText = 'display:flex;align-items:center;gap:9px;flex-wrap:wrap';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.style.cssText = 'padding:10px 17px;border:1px solid #cbd5e1;border-radius:9px;background:#fff;color:#334155;font-size:13px;font-weight:800;cursor:pointer';
  cancelBtn.onclick = () => overlay.remove();

  const isOnHoldPreview = group.every(q => q.status === 'onhold');

  if (isOnHoldPreview) {
    const startWithoutEmailBtn = document.createElement('button');
    startWithoutEmailBtn.type = 'button';
    startWithoutEmailBtn.textContent = 'Start Voting (No Email)';
    startWithoutEmailBtn.style.cssText = 'padding:10px 17px;border:1px solid #2563eb;border-radius:9px;background:#eff6ff;color:#1d4ed8;font-size:13px;font-weight:800;cursor:pointer;min-height:39px';
    startWithoutEmailBtn.title = 'Start the voting round without sending an email notification.';
    startWithoutEmailBtn.onclick = async () => {
      const ok = await startOnHoldVotingWithoutEmail(group, startWithoutEmailBtn, projectKey);
      if (ok) overlay.remove();
    };
    previewActions.appendChild(startWithoutEmailBtn);
  }

  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'send-btn';
  sendBtn.textContent = 'Start Voting & Email Committee';
  sendBtn.style.cssText = 'padding:10px 18px;min-height:39px';
  sendBtn.onclick = async () => {
    const ok = await sendToCommittee(group, sendBtn, projectKey);
    if (ok) overlay.remove();
  };
  if (isOnHoldPreview) previewActions.insertBefore(cancelBtn, previewActions.firstChild);
  else previewActions.appendChild(cancelBtn);
  previewActions.appendChild(sendBtn);
  previewBar.appendChild(previewActions);

  const wrap = document.createElement('div');
  wrap.id = 'currentVotingList';
  wrap.style.cssText = 'width:100%;max-width:1600px;margin:0 auto';

  const card = document.createElement('div');
  card.className = 'project-card';
  card.setAttribute('data-cat', category || 'General');

  // Use the same project header as CURRENT VOTING and ON HOLD.
  const header = document.createElement('div');
  const priorityValue = String(priority || 'Normal').trim().toLowerCase();
  const priorityClass = ['urgent', 'high', 'normal'].includes(priorityValue) ? priorityValue : 'normal';
  const priorityLabel = priorityClass.toUpperCase();
  const prioritySymbol = priorityClass === 'urgent' ? '!' : priorityClass === 'high' ? '↑↑' : '○';
  header.className = 'project-header onhold-list-row current-voting-list-row';
  header.style.cursor = 'default';
  header.innerHTML = '<span class="project-header-left onhold-header-left">' +
    '<span class="onhold-project-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.75h9l5 5v11.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1.5Z"/><path d="M14 3.75v5h5M8 13h8M8 16.5h8"/></svg></span>' +
    '<span class="onhold-project-heading"><span class="onhold-project-name">' + escHtml(projectName || 'Project') + '</span>' +
    '<span class="onhold-meta"><span>' + escHtml(category || 'General') + '</span><span class="onhold-meta-dot">·</span><span>' + group.length + ' contractor quotation' + (group.length === 1 ? '' : 's') + '</span></span></span></span>' +
    '<span class="onhold-row-right">' +
    '<span class="onhold-project-fact onhold-priority-fact onhold-priority-fact-' + priorityClass + '"><span>PRIORITY</span><strong><span class="onhold-priority-badge onhold-priority-' + priorityClass + '"><span class="onhold-priority-symbol" aria-hidden="true">' + prioritySymbol + '</span>' + priorityLabel + '</span></strong></span>' +
    '<span class="onhold-status-pill current-voting-status-pill">VOTING</span>' + '<span class="onhold-row-chevron">⌃</span></span>';

  const projectContent = document.createElement('div');
  projectContent.className = 'current-voting-project-content';
  projectContent.hidden = false;

  const qcBody = document.createElement('div');
  qcBody.className = 'qc-body';
  const qcMain = document.createElement('div');
  qcMain.className = 'qc-main';

  const isMulti = group.length > 1;
  if (isMulti) {
    const stepTitle = document.createElement('div');
    stepTitle.className = 'step-title';
    stepTitle.innerHTML = '<span class="step-num">1</span>Quotes (' + group.length + ') · Choose a vendor';
    qcMain.appendChild(stepTitle);
  }

  const vendorList = document.createElement('div');
  vendorList.className = 'vendor-list' + (isMulti ? ' multi-vendor-voting' : '');
  let selectedPreviewQuoteId = isMulti ? null : (group[0]?.id || null);
  const previewVendorItems = [];

  group.forEach(q => {
    const qParsed = parseComment(q.comment);
    const files = Array.isArray(qParsed.files) ? qParsed.files : [];
    const item = document.createElement('div');
    item.className = 'vendor-item' + (!isMulti ? ' is-selected' : '');

    const vendorHeader = document.createElement('div');
    vendorHeader.className = 'vendor-header' + (!isMulti ? ' hdr-selected' : '');

    const vendorContent = document.createElement('div');
    vendorContent.className = 'vendor-content';
    const submittedDate = q.created_at
      ? new Date(q.created_at).toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' })
      : '';
    const quoteFileReference = files.map(file => (file.name || '').match(/\bQ[- ]?\d{3,}\b/i)?.[0].replace(/\s/g, '-')).find(Boolean) || '';
    const quoteReference = q.quote_number || q.quotation_number || q.reference ||
      qParsed.quote_number || qParsed.quotation_number || qParsed.reference || quoteFileReference;
    vendorContent.innerHTML =
      (!isMulti ? '<span class="vendor-selected-tag">✓ SELECTED</span>' : '') +
      '<div class="vendor-name">' + escHtml(q.vendor || 'Unknown Vendor') + '</div>' +
      (isMulti && (quoteReference || submittedDate)
        ? '<div class="vendor-quote-date">' + (quoteReference ? 'Quote: ' + escHtml(quoteReference) : '') +
          (quoteReference && submittedDate ? ' · ' : '') + (submittedDate ? escHtml(submittedDate) : '') + '</div>'
        : '') +
      '<div class="vendor-meta-row"><div class="vendor-amount">$' + Number(q.amount || 0).toLocaleString('en-AU') + ' + GST</div></div>';
    vendorHeader.appendChild(vendorContent);

    const statusDiv = document.createElement('div');
    statusDiv.className = 'vendor-status';
    let selectBtn = null;
    if (isMulti) {
      selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn-select-vendor';
      selectBtn.textContent = 'SELECT VENDOR';
      selectBtn.setAttribute('aria-label', 'Preview selection: ' + (q.vendor || 'vendor'));
      selectBtn.setAttribute('aria-pressed', 'false');
    }

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'btn-view-details';
    viewBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg><span>View Details</span>';

    const detailsDiv = document.createElement('div');
    detailsDiv.className = 'vendor-details';
    const notesLine = document.createElement('div');
    notesLine.className = 'detail-line';
    notesLine.innerHTML = '<span class="detail-label">Notes:</span><span>' + window.sanitizeNoteHtml(q.notes || '—') + '</span>';
    detailsDiv.appendChild(notesLine);

    const internalLine = document.createElement('div');
    internalLine.className = 'detail-line';
    internalLine.innerHTML = '<span class="detail-label">Internal:</span><span>' + window.sanitizeNoteHtml(qParsed.note || '—') + '</span>';
    detailsDiv.appendChild(internalLine);

    const filesLine = document.createElement('div');
    filesLine.className = 'detail-line';
    filesLine.innerHTML = '<span class="detail-label">Files:</span>';
    if (files.length) {
      const fileWrap = document.createElement('div');
      fileWrap.className = 'detail-files attachment-grid';
      files.forEach(file => {
        const fileLink = document.createElement('a');
        fileLink.className = 'detail-file-link attachment-card';
        fileLink.href = '#';
        const ext = (file.name || '').split('.').pop().toLowerCase();
        const fileBadge = ext === 'pdf' ? 'PDF'
          : ['doc','docx'].includes(ext) ? 'WORD'
          : ['xls','xlsx'].includes(ext) ? 'XLS'
          : ['jpg','jpeg','png','gif','webp','svg'].includes(ext) ? 'IMG' : 'FILE';
        const badgeClass = fileBadge.toLowerCase();
        const sizeLabel = file.size ? Math.round(Number(file.size) / 1024).toLocaleString('en-AU') + ' KB' : '';
        fileLink.innerHTML = '<span class="attachment-badge attachment-badge-' + badgeClass + '">' + fileBadge + '</span>' +
          '<span class="attachment-info"><span class="attachment-name">' + escHtml(file.name || 'Attachment') + '</span>' +
          '<span class="attachment-size">' + escHtml(sizeLabel) + '</span></span><span class="attachment-open">OPEN ↗</span>';
        fileLink.onclick = event => event.preventDefault();
        fileWrap.appendChild(fileLink);
      });
      detailsDiv.appendChild(filesLine);
      detailsDiv.appendChild(fileWrap);
    } else {
      filesLine.appendChild(document.createTextNode(' No files attached'));
      detailsDiv.appendChild(filesLine);
    }

    const toggleDetails = () => {
      const opened = detailsDiv.classList.toggle('show');
      vendorHeader.classList.toggle('is-open', opened);
      viewBtn.classList.toggle('is-open', opened);
      viewBtn.querySelector('span').textContent = opened ? 'Hide Details' : 'View Details';
      viewBtn.setAttribute('aria-expanded', String(opened));
    };
    viewBtn.onclick = event => { event.stopPropagation(); toggleDetails(); };
    vendorHeader.onclick = event => {
      if (event.target.closest('button,input,label')) return;
      toggleDetails();
    };

    const previewMetaRow = vendorContent.querySelector('.vendor-meta-row');
    previewMetaRow.appendChild(viewBtn);
    if (selectBtn) previewMetaRow.appendChild(selectBtn);
    item.appendChild(vendorHeader);
    item.appendChild(detailsDiv);
    vendorList.appendChild(item);
    previewVendorItems.push({ quote: q, item, vendorHeader, vendorContent, selectBtn });
  });

  let updatePreviewVoteActions;
  const updatePreviewSelection = () => {
    previewVendorItems.forEach(({ quote, item, vendorHeader, vendorContent, selectBtn }) => {
      const selected = quote.id === selectedPreviewQuoteId;
      item.classList.toggle('is-selected', selected);
      vendorHeader.classList.toggle('hdr-selected', selected);
      if (selectBtn) {
        selectBtn.classList.toggle('is-selected', selected);
        selectBtn.textContent = selected ? '✓ SELECTED' : 'SELECT VENDOR';
        selectBtn.disabled = false;
        selectBtn.title = selected
          ? 'Click again to clear this preview selection.'
          : 'Select this vendor in the preview.';
        selectBtn.setAttribute('aria-pressed', String(selected));
        selectBtn.setAttribute('aria-label',
          (selected ? 'Clear selected preview vendor: ' : 'Select preview vendor: ') +
          (quote.vendor || 'vendor'));
      }
    });
    if (updatePreviewVoteActions) updatePreviewVoteActions();
  };
  previewVendorItems.forEach(({ quote, selectBtn }) => {
    if (!selectBtn) return;

    // Bind directly to the button so toggling does not depend on bubbling.
    selectBtn.disabled = false;
    selectBtn.style.pointerEvents = 'auto';
    selectBtn.onclick = event => {
      event.preventDefault();
      event.stopPropagation();

      selectedPreviewQuoteId =
        selectedPreviewQuoteId === quote.id ? null : quote.id;

      updatePreviewSelection();
    };
  });

  qcMain.appendChild(vendorList);

  const votingSection = document.createElement('div');
  votingSection.className = 'voting-section qc-side';

  const resultRow = document.createElement('div');
  resultRow.className = 'result-row';
  const resultBox = document.createElement('div');
  resultBox.className = 'result-box result-pending';
  resultBox.textContent = 'RESULT: PENDING';
  resultRow.appendChild(resultBox);
  votingSection.appendChild(resultRow);

  const voteTitle = document.createElement('div');
  voteTitle.className = 'section-title';
  voteTitle.innerHTML = 'Voting Status' +
    '<span class="tally-inline"><span class="tally-pill" style="background:#dcfce7;color:#166534">0</span>' +
    '<span class="tally-pill" style="background:#fee2e2;color:#991b1b">0</span>' +
    '<span class="tally-pill" style="background:#fef3c7;color:#92400e">0</span></span>';
  votingSection.appendChild(voteTitle);

  const voteTop = document.createElement('div');
  voteTop.className = 'vote-top';
  const tallyBox = document.createElement('div');
  tallyBox.className = 'tally-box';
  const previewVotingRules = getVotingRules();
  const tallyRow = (cls, label, need) => {
    const safeNeed = Number(need) || 0;
    const needLabel = safeNeed ? safeNeed : '—';
    return '<div class="meter m-' + cls + '"><div class="m-row"><span class="m-name">' + label + '</span>' +
      '<span class="m-count"><b>0</b> of ' + needLabel + ' needed</span></div>' +
      '<div class="m-track"><div class="m-fill" style="width:0%"></div></div></div>';
  };
  const previewMemberText = previewVotingRules.totalVoters
    ? previewVotingRules.totalVoters + ' of ' + previewVotingRules.totalVoters + ' committee members still to vote'
    : 'Committee roster unavailable';
  tallyBox.innerHTML = '<div class="m-lead">Not decided yet</div><div class="m-sub">' + previewMemberText + '</div>' +
    tallyRow('ok', 'Approve', previewVotingRules.approvalsRequired) +
    tallyRow('hold', 'Hold', previewVotingRules.holdsToAutoHold) +
    tallyRow('no', 'Decline', previewVotingRules.declinesToAutoDecline);
  voteTop.appendChild(tallyBox);

  const yourVoteWrap = document.createElement('div');
  yourVoteWrap.style.cssText = 'display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap';
  const step2 = document.createElement('div');
  step2.className = 'step-title step-vote';
  const myVoteBanner = document.createElement('div');
  myVoteBanner.style.cssText = 'padding:6px 12px;background:#fee2e2;border:1.5px solid #dc2626;border-radius:8px;font-size:13px;font-weight:800;color:#7f1d1d;display:inline-flex;align-items:center;gap:6px;letter-spacing:0.02em;width:auto';
  myVoteBanner.textContent = 'YOU HAVE NOT VOTED YET';
  yourVoteWrap.appendChild(step2);
  yourVoteWrap.appendChild(myVoteBanner);
  const previewVoteActions = document.createElement('div');
  previewVoteActions.className = 'preview-vote-actions';
  previewVoteActions.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
  yourVoteWrap.appendChild(previewVoteActions);

  updatePreviewVoteActions = () => {
    const selected = selectedPreviewQuoteId ? group.find(q => q.id === selectedPreviewQuoteId) : null;
    step2.innerHTML = '<span class="step-num">2</span>Your vote' + (selected ? ' on ' + escHtml(selected.vendor || 'Selected vendor') : '');
    previewVoteActions.innerHTML = '';
    if (selected) {
      ['approve','hold','decline'].forEach(type => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-action btn-' + type;
        btn.title = 'Preview only — this button will not record a vote.';
        btn.textContent = type.charAt(0).toUpperCase() + type.slice(1);
        btn.onclick = () => showToast('Preview only — votes can be submitted after the project is sent to Committee.');
        previewVoteActions.appendChild(btn);
      });
    }
  };
  voteTop.appendChild(yourVoteWrap);
  votingSection.appendChild(voteTop);

  const rosterTitle = document.createElement('div');
  rosterTitle.className = 'roster-title';
  rosterTitle.textContent = 'Votes so far';
  votingSection.appendChild(rosterTitle);

  const voteGrid = document.createElement('div');
  voteGrid.className = 'voting-grid';
  if (committeeMembers.length) {
    committeeMembers.forEach(member => {
      const shortRole = (member.committeeRole || '').replace('Committee Member', 'Committee');
      const cell = document.createElement('div');
      cell.className = 'vote-cell';
      cell.innerHTML = '<span class="vote-who"><span class="vote-name">' + escHtml(member.name) + '</span>' +
        (shortRole ? '<span class="vote-role">' + escHtml(shortRole) + '</span>' : '') + '</span>' +
        '<span class="vote-value v-pending">Pending</span>';
      voteGrid.appendChild(cell);
    });
  } else {
    const empty = document.createElement('div');
    empty.style.cssText = 'color:var(--muted);padding:12px;text-align:center;grid-column:1/-1';
    empty.textContent = 'No committee members on file yet';
    voteGrid.appendChild(empty);
  }
  votingSection.appendChild(voteGrid);

  const qcDisc = document.createElement('div');
  qcDisc.className = 'qc-discuss';
  const commTitle = document.createElement('div');
  commTitle.className = 'section-title';
  commTitle.textContent = 'Discussion';
  const thread = document.createElement('div');
  thread.className = 'pc-thread';
  thread.innerHTML = '<div style="color:var(--muted);text-align:center;padding:10px;font-size:13px">No comments yet</div>';
  const inputTitle = document.createElement('div');
  inputTitle.className = 'section-title';
  inputTitle.textContent = 'Add Comment';
  const inputArea = document.createElement('div');
  inputArea.className = 'input-area';
  const editor = document.createElement('div');
  editor.id = 'previewCommentEditor_' + projectKey;
  inputArea.appendChild(editor);
  setTimeout(() => {
    if (window.Quill) {
      inputArea._quill = new Quill('#previewCommentEditor_' + projectKey, {
        theme: 'snow',
        modules: { toolbar: [['bold', 'italic', { color: [] }]] },
        placeholder: 'Type your comment...'
      });
    }
  }, 100);
  const submitRow = document.createElement('div');
  submitRow.className = 'submit-row';
  const commentBtn = document.createElement('button');
  commentBtn.type = 'button';
  commentBtn.className = 'submit-btn';
  commentBtn.textContent = 'Send';
  commentBtn.title = 'Preview only — this button will not post a comment.';
  commentBtn.onclick = () => showToast('Preview only — comments can be posted after the project is sent to Committee.');
  submitRow.appendChild(commentBtn);
  inputArea.appendChild(submitRow);
  qcDisc.appendChild(commTitle);
  qcDisc.appendChild(thread);
  qcDisc.appendChild(inputTitle);
  qcDisc.appendChild(inputArea);

  const previewFooter = document.createElement('div');
  previewFooter.style.cssText = 'padding:12px 18px 16px;border-top:1px solid rgba(255,255,255,.75);background:rgba(255,255,255,.28);color:var(--muted);font-size:12px;font-weight:600;text-align:center';
  previewFooter.textContent = 'PREVIEW ONLY — Voting and comments are disabled. Cancel to return, or Send to Committee to start the real voting round.';

  qcBody.appendChild(qcMain);
  qcBody.appendChild(votingSection);
  projectContent.appendChild(qcBody);
  projectContent.appendChild(qcDisc);
  card.appendChild(header);
  card.appendChild(projectContent);
  card.appendChild(previewFooter);

  wrap.appendChild(card);
  overlay.appendChild(previewBar);
  overlay.appendChild(wrap);
  document.body.appendChild(overlay);

  updatePreviewSelection();
}


// Send Draft or On Hold project → Committee voting
// Returns true on a successful send, false otherwise (cancelled, blocked, or failed) —
// callers (e.g. the review screen) use this to know whether to close themselves.
async function startOnHoldVotingWithoutEmail(group, triggerBtn, projectKey) {
  if (!requireAdmin('start voting')) return false;
  if (!Array.isArray(group) || !group.length || !group.every(q => q.status === 'onhold')) {
    showToast('Only On Hold projects can be restarted this way', true);
    return false;
  }

  const projectName = group[0].project || group[0].project_title || 'this project';
  if (!confirm('Start a new voting round for "' + projectName + '" without sending an email? Previous votes for this project will be cleared.')) return false;

  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Starting…';
  }

  try {
    const ids = group.map(q => q.id).filter(Boolean);
    if (!ids.length || !projectKey) throw new Error('No valid project or quote IDs');

    const { error: voteError } = await supabase.from('votes').delete().eq('project_id', projectKey);
    if (voteError) throw voteError;

    const { error } = await supabase.from('quotes').update({
      status: 'voting',
      status_changed_at: new Date().toISOString()
    }).in('id', ids);
    if (error) throw error;

    showToast('Voting started without sending an email');
    await loadData();
    renderQuotes();
    return true;
  } catch (e) {
    console.error('startOnHoldVotingWithoutEmail error:', e);
    showToast('Failed to start voting', true);
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = 'Start Voting (No Email)';
    }
    return false;
  }
}

async function sendToCommittee(group, btn, projectKey) {
  if (!requireAdmin('send projects to Committee')) return false;
  if (!Array.isArray(group) || !group.length) return false;
  const isDraftProject = group.every(q => q.status === 'draft');
  const isOnHoldProject = group.every(q => q.status === 'onhold');
  if (!isDraftProject && !isOnHoldProject) {
    showToast('This project is not in Draft or On Hold', true);
    return false;
  }
  const projectName = group[0].project || group[0].project_title || 'this project';
  const prompt = isOnHoldProject
    ? 'Send all On Hold quotes for "' + projectName + '" to Committee and start a new voting round? Previous votes for this project will be cleared.'
    : 'Send these quotes to committee for voting?';
  if (!confirm(prompt)) return false;

  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
  try {
    const ids = group.map(q => q.id).filter(Boolean);
    if (!ids.length) throw new Error('No valid quote IDs');

    // A resumed On Hold project starts a fresh vote. Clear its earlier vote rows first.
    if (isOnHoldProject) {
      const { error: voteError } = await supabase.from('votes').delete().eq('project_id', projectKey);
      if (voteError) throw voteError;
    }

    const { error } = await supabase.from('quotes').update({
      status: 'voting',
      status_changed_at: new Date().toISOString()
    }).in('id', ids);
    if (error) throw error;

    let startEmailError = null;
    let startSession = null;
    try {
      const sessionResult = await supabase.auth.getSession();
      startSession = sessionResult?.data?.session || null;
      if (!startSession?.access_token) throw new Error('Your login session has expired. Please sign in again.');
      await sendEmailRequest('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-quote-voting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + startSession.access_token },
        body: JSON.stringify({ project: projectName, quotes: group.filter(q => q.vendor).map(q => ({ vendor: q.vendor, amount: q.amount || 0 })) })
      });
    } catch(emailErr) {
      startEmailError = emailErr;
      console.error('Voting-start email failed:', emailErr);
    }

    try {
      if (startSession?.access_token) {
        await fetch('/api/send-push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + startSession.access_token },
          body: JSON.stringify({ target_roles: ['admin','committee','observer'], title: '🗳 Voting Started', message: projectName + ' — Please cast your vote', url: '/pages/quotes.html' })
        });
      }
    } catch(pushErr) { console.warn('Voting-start push notification failed:', pushErr); }

    if (startEmailError) {
      showToast('Voting started, but the email failed: ' + getEmailFailureMessage(startEmailError), true);
    } else {
      showToast('Quotes sent to committee');
    }
    await loadData();
    renderQuotes();
    return true;
  } catch(e) {
    console.error('sendToCommittee error:', e);
    showToast('Failed to send', true);
    if (btn) { btn.disabled = false; btn.textContent = 'Send to Committee'; }
    return false;
  }
}

// Force action – deterministic status transitions
window.forceAction = async function(status, quoteId, group, triggerBtn) {
  if (!requireAdmin('change project results')) return;
  if (!Array.isArray(group) || !group.length) { showToast('Invalid group', true); return; }
  if (status === 'declined') {
    const projectName = group[0].project || group[0].project_title || 'this project';
    const vendorCount = group.length;
    if (!confirm('Permanently delete "' + projectName + '" and all ' + vendorCount + ' quote(s), votes, project comments and attached files? This cannot be undone.')) return;
  }
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    const allIds = group.map(q => q.id).filter(Boolean);
    const otherIds = quoteId ? allIds.filter(id => id !== quoteId) : allIds;

    if (status === 'approved') {
      if (!quoteId) { showToast('Select a vendor first', true); if (triggerBtn) triggerBtn.disabled = false; return; }
      if (otherIds.length) {
        const { error } = await supabase.from('quotes').update({ status: 'declined', status_changed_at: new Date().toISOString() }).in('id', otherIds);
        if (error) throw error;
      }
      const { error } = await supabase.from('quotes').update({
        status: 'approved',
        status_changed_at: new Date().toISOString(),
        work_status: 'scheduled',
        work_start_date: new Date().toISOString().split('T')[0]
      }).eq('id', quoteId);
      if (error) throw error;
    } else if (status === 'declined') {
      const deleteResult = await permanentlyDeleteProject(group);
      if (deleteResult.cleanupWarnings.length) {
        showToast('Project deleted, but cleanup needs attention: ' + deleteResult.cleanupWarnings.join(', '), true);
      }
    } else if (status === 'onhold') {
      const { error } = await supabase.from('quotes').update({
        status: 'onhold',
        status_changed_at: new Date().toISOString()
      }).in('id', allIds);
      if (error) throw error;
    }

    if (status !== 'declined') showToast(`Quote set to ${status}`);
    await loadData();
    renderQuotes();
  } catch(e) {
    console.error('forceAction error:', e);
    showToast(e.message || 'Failed to apply action', true);
    if (triggerBtn) triggerBtn.disabled = false;
  }
};

// Confirm – selected → approved, others → declined (always)
// NEW: Test Email — preview the confirmation email without touching quotes/votes tables.
// Sends only to the admin's own inbox (testRecipient), never to the full committee.
window.sendTestEmail = async function(quoteId, group, calcResult, votedRows, totalApprovals, vendorApprovals, declines, holds, triggerBtn) {
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = 'Sending test…'; }
  try {
    const voteDetails = votedRows.map(v => ({
      name: allProfiles[v.user_email] || v.user_email,
      email: v.user_email,
      vote: v.vote
    }));
    const { data: { session: testSession } } = await supabase.auth.getSession();
    if (!testSession?.access_token) throw new Error('Your login session has expired. Please sign in again.');
    await sendEmailRequest('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-quote-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + testSession.access_token },
      body: JSON.stringify({
        project: group[0].project || group[0].project_title || 'Project',
        result: calcResult,
        quotes: group.map(q => ({ vendor: q.vendor, amount: q.amount || 0 })),
        voteCounts: { approvals: totalApprovals, vendorApprovals, declines, holds },
        project_id: group[0]?.project_id || null,
        selectedVendor: calcResult === 'approved' ? (group.find(q => q.id === quoteId)?.vendor || '') : '',
        voteDetails,
        testRecipient: user.email
      })
    });
    showToast('🧪 Test email sent to ' + user.email);
  } catch(e) {
    console.error('sendTestEmail error:', e);
    showToast('Failed to send test email: ' + getEmailFailureMessage(e), true);
  } finally {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.innerHTML = 'Send Test Email'; }
  }
};

window.confirmSelection = async function(quoteId, group, triggerBtn, calcResult) {
  if (!requireAdmin('confirm voting results')) return;
  if (!Array.isArray(group) || !group.length) return;
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = 'Confirming…'; }
  try {
    // Recalculate result at confirm time — final authority, overrides UI-passed value
    const projectId    = group[0]?.project_id || group[0]?.id;
    const pVotes       = getProjectVotes(projectId);
    const pVoted       = pVotes.filter(v => v.vote && v.vote !== '');
    const pIsSingle    = group.length === 1;
    const vMap         = {};
    group.forEach(q => { vMap[q.id] = 0; });
    pVoted.forEach(v => { if (v.vote === 'approve' && v.selected_quote_id && vMap[v.selected_quote_id] !== undefined) vMap[v.selected_quote_id]++; });
    const vVals        = Object.values(vMap);
    const maxApprovals = pIsSingle ? pVoted.filter(v => v.vote === 'approve').length : (vVals.length ? Math.max(...vVals) : 0);
    const pDeclines    = pVoted.filter(v => v.vote === 'decline').length;
    const pHolds       = pVoted.filter(v => v.vote === 'hold').length;
    const tieCnt       = vVals.filter(c => c === maxApprovals && c > 0).length;
    const pHasTie      = !pIsSingle && tieCnt > 1;
    calcResult = calculateResult({ approvals: maxApprovals, declines: pDeclines, holds: pHolds, hasTie: pHasTie, totalVoted: pVoted.length });

    const allIds   = group.map(q => q.id).filter(Boolean);
    const otherIds = quoteId ? allIds.filter(id => id !== quoteId) : allIds;
    let declineCleanupWarnings = [];

    if (calcResult === 'approved') {
      // BUG 1+5 FIX: quoteId 없으면 votes에서 자동 재계산
      if (!quoteId) {
        const reMap = {};
        group.forEach(q => { reMap[q.id] = 0; });
        pVoted.forEach(v => { if (v.vote === 'approve' && v.selected_quote_id && reMap[v.selected_quote_id] !== undefined) reMap[v.selected_quote_id]++; });
        const maxC = Math.max(...Object.values(reMap), 0);
        quoteId = maxC > 0 ? Object.entries(reMap).find(([,c]) => c === maxC)?.[0] || null : null;
      }
      if (!quoteId) { showToast('No vendor selected', true); if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = 'Confirm & Send Notification'; } return; }
      // Winner → approved + work_status=scheduled (single source of truth: quotes table)
      const { error: eA } = await supabase.from('quotes').update({
        status: 'approved',
        status_changed_at: new Date().toISOString(),
        work_status: 'scheduled',
        work_start_date: new Date().toISOString().split('T')[0]
      }).eq('id', quoteId);
      if (eA) throw eA;
      if (otherIds.length) {
        const { error: eD } = await supabase.from('quotes').update({ status: 'declined', status_changed_at: new Date().toISOString() }).in('id', otherIds);
        if (eD) throw eD;
      }

    } else if (calcResult === 'hold') {
      // ALL quotes → onhold
      const { error: eH } = await supabase.from('quotes').update({ status: 'onhold', status_changed_at: new Date().toISOString() }).in('id', allIds);
      if (eH) throw eH;

    } else if (calcResult === 'declined') {
      const projectName = group[0].project || group[0].project_title || 'this project';
      if (!confirm('Committee voting resulted in Declined. Permanently delete "' + projectName + '" and all related quote data, votes, comments and attachments?')) {
        if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = 'Confirm & Send Notification'; }
        return;
      }
      const deleteResult = await permanentlyDeleteProject(group);
      declineCleanupWarnings = deleteResult.cleanupWarnings || [];

    } else {
      console.error('Invalid result state in confirmSelection:', calcResult);
      showToast('Invalid result state – please reload and try again', true);
      if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = 'Confirm & Send Notification'; }
      return;
    }

    // NEW: votes 삭제되기 전에 이름별 투표 내역 스냅샷 (email-quote-confirm 이메일용)
    const voteDetails = pVoted.map(v => ({
      name: allProfiles[v.user_email] || v.user_email,
      email: v.user_email,
      vote: v.vote
    }));

    // 투표 완료 후 votes 삭제 (프로젝트 완료 시 깨끗하게)
    const projectIdToClean = group[0]?.project_id || group[0]?.id;
    if (projectIdToClean) {
      await supabase.from('votes').delete().eq('project_id', projectIdToClean);
    }
    let confirmationEmailError = null;
    let confirmationSession = null;
    try {
      const sessionResult = await supabase.auth.getSession();
      confirmationSession = sessionResult?.data?.session || null;
      if (!confirmationSession?.access_token) throw new Error('Your login session has expired. Please sign in again.');
      await sendEmailRequest('https://wunsexdnqathluplkkvo.supabase.co/functions/v1/email-quote-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + confirmationSession.access_token },
        body: JSON.stringify({
          project: group[0].project || group[0].project_title || 'Project',
          result: calcResult,
          quotes: group.map(q => ({ vendor: q.vendor, amount: q.amount || 0 })),
          voteCounts: {
            approvals: pVoted.filter(v => v.vote === 'approve').length,
            vendorApprovals: maxApprovals,
            declines: pDeclines,
            holds: pHolds
          },
          project_id: group[0]?.project_id || null,
          selectedVendor: calcResult === 'approved' ? (group.find(q => q.id === quoteId)?.vendor || '') : '',
          voteDetails
        })
      });
    } catch(emailErr) {
      confirmationEmailError = emailErr;
      console.error('Quote confirmation email failed:', emailErr);
    }

    try {
      if (confirmationSession?.access_token) {
        await fetch('/api/send-push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + confirmationSession.access_token },
          body: JSON.stringify({ target_roles: ['admin','committee','observer'], title: '✔ Quote Confirmed', message: (group[0].project || group[0].project_title || 'Project') + ' — ' + (calcResult === 'approved' ? 'Approved' : calcResult === 'declined' ? 'Declined' : 'On Hold'), url: calcResult === 'approved' ? '/pages/works.html' : '/pages/quotes.html' })
        });
      }
    } catch(pushErr) { console.warn('Quote confirmation push notification failed:', pushErr); }

    await loadData();
    renderQuotes();
    if (confirmationEmailError) {
      showToast('Result saved, but the confirmation email failed: ' + getEmailFailureMessage(confirmationEmailError), true);
    } else if (declineCleanupWarnings.length) {
      showToast('Project deleted, but cleanup needs attention: ' + declineCleanupWarnings.join(', '));
    } else {
      showToast('✔ Selection confirmed and notification email sent');
    }
  } catch(e) {
    console.error('confirmSelection error:', e);
    showToast('Failed to confirm', true);
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = 'Confirm & Send Notification'; }
  }
};

// Edit individual quote (opens modal pre-filled)
window.editQuote = function(id) {
  if (!requireAdmin('edit quotations')) return;
  const q = allQuotes.find(x => x.id === id);
  if (!q) return;
  const parsed = parseComment(q.comment);

  // Populate project select
  const sel = document.getElementById('projectSelect');
  sel.innerHTML = '<option value="">+ New Project</option>';
  const opt = document.createElement('option');
  opt.value = q.project_id || q.id;
  opt.textContent = q.project || q.project_title || '';
  sel.appendChild(opt);
  sel.value = q.project_id || q.id;

  document.getElementById('quoteProject').style.display  = 'none';
  document.getElementById('quoteEditId').value           = q.id;
  document.getElementById('quoteVendor').value           = q.vendor  || '';
  document.getElementById('quoteAmount').value           = q.amount  || '';
  document.getElementById('quoteCategory').value         = q.category || parsed.category || 'General';
  document.getElementById('quotePriority').value         = parsed.priority || 'Normal';
  document.getElementById('quoteNotes').value            = q.notes   || '';
  document.getElementById('quoteInternalNote').value     = parsed.note || '';
  document.getElementById('quoteCategory').disabled      = false;
  document.getElementById('quotePriority').disabled      = false;
  document.getElementById('quoteModalTitle').textContent = 'Edit Quote';
  document.getElementById('deleteQuoteBtn').style.display = 'inline-flex';
  pendingFiles = [];
  document.getElementById('fileList').innerHTML = '';

  // Render existing files with remove buttons
  window._editingExistingFiles = Array.isArray(parsed.files) ? [...parsed.files] : [];
  renderExistingFilesList();

  document.getElementById('quoteModal').classList.add('open');
  setTimeout(()=>{ if(window._initQuill) window._initQuill(q.notes||'', parsed.note||''); },50);
};

window.renderExistingFilesList = function() {
  const wrap = document.getElementById('existingFilesList');
  if (!wrap) return;
  const files = window._editingExistingFiles || [];
  if (!files.length) { wrap.innerHTML = ''; return; }
  wrap.innerHTML = '<div style="font-size:12px;color:var(--muted);margin-bottom:6px;font-weight:500">Current files:</div>' +
    files.map((f, i) => `
      <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:#f8fafc;border:0.5px solid #e2e8f0;border-radius:8px;margin-bottom:6px">
        <span style="font-size:14px"></span>
        <span style="flex:1;font-size:13px;color:#1f2937;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(f.name||'(unnamed)')}</span>
        <button type="button" onclick="removeExistingFile(${i})" style="background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;border-radius:6px;padding:3px 9px;font-size:12px;font-weight:600;cursor:pointer">✕ Remove</button>
      </div>`).join('');
};

window.removeExistingFile = function(idx) {
  if (!Array.isArray(window._editingExistingFiles)) return;
  const f = window._editingExistingFiles[idx];
  if (!f) return;
  if (!confirm(`Remove file "${f.name||'(unnamed)'}" from this quote?\n\nThis will be applied when you click Save Quote.`)) return;
  window._editingExistingFiles.splice(idx, 1);
  renderExistingFilesList();
};

// Mark all quotes in project as expired (non-destructive)
window.markExpired = async function(group, btn) {
  if (!requireAdmin('mark projects as expired')) return;
  if (!Array.isArray(group) || !group.length) return;
  if (!confirm('Mark this project as Expired? This will not delete any data.')) return;
  if (btn) btn.disabled = true;
  try {
    const ids = group.map(q => q.id).filter(Boolean);
    const { error } = await supabase.from('quotes').update({ status: 'expired', status_changed_at: new Date().toISOString() }).in('id', ids);
    if (error) throw error;
    showToast('Project marked as expired');
    await loadData();
    renderQuotes();
  } catch(e) {
    console.error('markExpired error:', e);
    showToast('Failed to mark expired', true);
    if (btn) btn.disabled = false;
  }
};

// Save project edits: title, category, priority
window.saveProjectEdit = async function(projectKey, quoteIds) {
  if (!requireAdmin('edit projects')) return;
  const titleEl = document.getElementById('ef-title-' + projectKey);
  const catEl   = document.getElementById('ef-cat-'   + projectKey);
  const priEl   = document.getElementById('ef-pri-'   + projectKey);
  if (!titleEl || !catEl || !priEl) {
    showToast('Project edit fields could not be found.', true);
    return;
  }

  const newTitle = titleEl.value.trim();
  const newCat   = catEl.value;
  const newPri   = priEl.value;
  const ids = Array.isArray(quoteIds) ? quoteIds : [quoteIds];

  if (!newTitle) {
    showToast('Project title cannot be empty', true);
    return;
  }
  if (!ids.length || ids.some(id => !id)) {
    showToast('No quote records were selected for this project.', true);
    return;
  }

  try {
    // Preserve the existing JSONB-string storage format used by the quotes table.
    // Update sequentially and verify each saved row before reporting success.
    for (const qid of ids) {
      const q = allQuotes.find(x => String(x.id) === String(qid));
      if (!q) throw new Error('Quote record not found: ' + qid);

      const parsed = parseComment(q.comment);
      parsed.category = newCat;
      parsed.priority = newPri;
      const commentValue = JSON.stringify(parsed);

      const { data, error } = await supabase
        .from('quotes')
        .update({
          project: newTitle,
          project_title: newTitle,
          category: newCat,
          comment: commentValue
        })
        .eq('id', qid)
        .select('id, project, category, comment');

      if (error) throw error;
      if (!Array.isArray(data) || data.length !== 1) {
        throw new Error('Database did not confirm the update for quote ' + qid);
      }

      const savedComment = parseComment(data[0].comment);
      if (
        data[0].project !== newTitle ||
        data[0].category !== newCat ||
        savedComment.priority !== newPri
      ) {
        throw new Error('Saved values did not match the selected Project, Category and Priority.');
      }
    }

    await loadData();

    const notUpdated = ids.filter(qid => {
      const q = allQuotes.find(x => String(x.id) === String(qid));
      return !q ||
        q.project !== newTitle ||
        q.category !== newCat ||
        parseComment(q.comment).priority !== newPri;
    });
    if (notUpdated.length) {
      throw new Error('Reload verification failed for ' + notUpdated.length + ' quote record(s).');
    }

    showToast('Project and Priority saved successfully');
    renderQuotes();
  } catch(e) {
    console.error('saveProjectEdit error:', e);
    showToast('Save failed: ' + (e?.message || 'Unknown database error'), true);
  }
};

// Open quote create modal pre-filled for existing project
window.openAddQuoteToProject = function(projectId, projectName, category, priority) {
  if (!requireAdmin('add quotations')) return;
  const sel = document.getElementById('projectSelect');
  sel.innerHTML = '<option value="">+ New Project</option>';
  // Add existing project as option and select it
  const opt = document.createElement('option');
  opt.value       = projectId;
  opt.textContent = projectName;
  sel.appendChild(opt);
  sel.value = projectId;

  // Pre-fill and lock category / priority
  document.getElementById('quoteProject').style.display  = 'none';
  document.getElementById('quoteProject').value          = '';
  document.getElementById('quoteCategory').value         = category;
  document.getElementById('quotePriority').value         = priority;
  document.getElementById('quoteCategory').disabled      = true;
  document.getElementById('quotePriority').disabled      = true;

  pendingFiles = [];
  document.getElementById('fileList').innerHTML       = '';
  document.getElementById('quoteEditId').value        = '';
  document.getElementById('quoteModalTitle').textContent = 'Add Quote to ' + projectName;
  document.getElementById('deleteQuoteBtn').style.display = 'none';
  document.getElementById('quoteVendor').value  = '';
  document.getElementById('quoteAmount').value  = '';
  document.getElementById('quoteNotes').value   = '';
  document.getElementById('quoteInternalNote').value = '';
  document.getElementById('quoteModal').classList.add('open');
  setTimeout(()=>{ if(window._initQuill) window._initQuill('',''); },50);
};

// File upload
window.handleFileSelect = function(event) {
  Array.from(event.target.files).forEach(f => {
    if (!pendingFiles.find(p => p.name === f.name)) pendingFiles.push(f);
  });
  renderFileList();
  event.target.value = '';
};
function renderFileList() {
  const list = document.getElementById('fileList');
  list.innerHTML = '';
  pendingFiles.forEach((f, i) => {
    const chip = document.createElement('div');
    chip.className = 'file-chip';
    chip.innerHTML = `${escHtml(f.name)} <button onclick="removeFile(${i})">✕</button>`;
    list.appendChild(chip);
  });
}
window.removeFile = function(idx) { pendingFiles.splice(idx, 1); renderFileList(); };
async function uploadFiles(quoteId) {
  const uploaded = [];
  for (const file of pendingFiles) {
    const ext  = file.name.split('.').pop();
    const safeName = file.name.replace(/[^\w.\-]/g, '_');
    const path = `${quoteId}/${crypto.randomUUID()}-${safeName}`;
    const { error } = await supabase.storage.from('quotes').upload(path, file);
    if (error) { console.error('upload error:', error); continue; }
    uploaded.push({ name: file.name, path, type: file.type || '', size: file.size || 0 });
  }
  return uploaded;
}

// Modal
window.openCreateProject = function() {
  if (!requireAdmin('create projects')) return;
  const sel = document.getElementById('projectSelect');
  sel.innerHTML = '<option value="">+ New Project</option>';
  const seen = new Set();
  allQuotes.filter(q => ['draft','voting','pending'].includes(q.status)).forEach(q => {
    const name = q.project || q.project_title;
    if (name && !seen.has(name)) {
      seen.add(name);
      const opt = document.createElement('option');
      opt.value = q.project_id || q.id;
      opt.textContent = name;
      sel.appendChild(opt);
    }
  });
  pendingFiles = [];
  document.getElementById('fileList').innerHTML = '';
  document.getElementById('quoteEditId').value = '';
  document.getElementById('quoteModalTitle').textContent = 'Add New Quote';
  document.getElementById('deleteQuoteBtn').style.display = 'none';
  document.getElementById('quoteProject').style.display = 'block';
  document.getElementById('quoteProject').value  = '';
  document.getElementById('quoteVendor').value   = '';
  document.getElementById('quoteAmount').value   = '';
  document.getElementById('quoteCategory').value = 'General';
  document.getElementById('quotePriority').value = 'Normal';
  document.getElementById('quoteCategory').disabled = false;
  document.getElementById('quotePriority').disabled = false;
  document.getElementById('quoteNotes').value    = '';
  document.getElementById('quoteInternalNote').value = '';
  document.getElementById('quoteModal').classList.add('open');
  setTimeout(()=>{ if(window._initQuill) window._initQuill('',''); },50);
};

window.handleProjectSelect = function() {
  const sel   = document.getElementById('projectSelect');
  const isNew = sel.value === '';
  document.getElementById('quoteProject').style.display = isNew ? 'block' : 'none';
  if (!isNew) {
    const existing = allQuotes.find(q => (q.project_id || q.id) === sel.value);
    if (existing) {
      const parsed = parseComment(existing.comment);
      document.getElementById('quoteCategory').value    = existing.category || parsed.category || 'General';
      document.getElementById('quotePriority').value    = parsed.priority || 'Normal';
      document.getElementById('quoteCategory').disabled = true;
      document.getElementById('quotePriority').disabled = true;
    }
  } else {
    document.getElementById('quoteCategory').disabled = false;
    document.getElementById('quotePriority').disabled = false;
  }
};

window.closeModal = function(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
  if (id === 'quoteModal') {
    window._editingExistingFiles = [];
    const wrap = document.getElementById('existingFilesList');
    if (wrap) wrap.innerHTML = '';
  }
};

window.formatAmount = function(input) { input.value = input.value.replace(/[^0-9.]/g, ''); };

window.saveQuote = async function() {
  if (!requireAdmin('save quotations')) return;
  const sel         = document.getElementById('projectSelect');
  const isNew       = sel.value === '';
  const projectName = isNew ? document.getElementById('quoteProject').value.trim() : (sel.options[sel.selectedIndex]?.text || '');
  const vendor      = document.getElementById('quoteVendor').value.trim();
  const amount      = parseFloat(document.getElementById('quoteAmount').value.replace(/[^0-9.]/g,'')) || 0;
  const category    = document.getElementById('quoteCategory').value;
  const priority    = document.getElementById('quotePriority').value;
  const notes       = document.getElementById('quoteNotes').value.trim();
  const internalNote = document.getElementById('quoteInternalNote').value.trim();

  if (!vendor || amount <= 0) { showToast('Please fill all required fields', true); return; }

  const btn = document.getElementById('saveQuoteBtn');
  btn.disabled = true; btn.textContent = 'Saving…';

  try {
    // ── 기존 견적 수정 (editId 있을 때) ──
    const editId = document.getElementById('quoteEditId').value;
    if (editId) {
      const existingQ   = allQuotes.find(x => x.id === editId);
      if (!existingQ) { showToast('Quote not found', true); btn.disabled=false; btn.textContent='Save Quote'; return; }
      const existingParsed = parseComment(existingQ.comment);
      const uploadedNew    = pendingFiles.length > 0 ? await uploadFiles(editId) : [];
      // Use edited files list (with removals) instead of existingParsed.files
      const keptExistingFiles = Array.isArray(window._editingExistingFiles) ? window._editingExistingFiles : (existingParsed.files||[]);
      const mergedFiles    = [...keptExistingFiles, ...uploadedNew];
      const updatedComment = JSON.stringify({ ...existingParsed, note: internalNote, files: mergedFiles, category, priority });
      const { error: uErr } = await supabase.from('quotes').update({
        vendor, amount, category, notes, comment: updatedComment
      }).eq('id', editId);
      if (uErr) throw uErr;
      pendingFiles = [];
      showToast('Quote updated ✓');
      closeModal('quoteModal');
      await loadData();
      renderQuotes();
      return;
    }

    if (!projectName) { showToast('Please fill all required fields', true); btn.disabled=false; btn.textContent='Save Quote'; return; }
    const quoteId   = crypto.randomUUID();
    const projectId = isNew ? crypto.randomUUID() : sel.value;
    const uploadedFiles = pendingFiles.length > 0 ? await uploadFiles(quoteId) : [];
    const commentPayload = JSON.stringify({ note: internalNote, files: uploadedFiles, category, priority });

    // Determine status — block adding to approved project
    let newStatus = 'draft';
    if (!isNew) {
      const existing = allQuotes.filter(q => (q.project_id || q.id) === projectId && q.status !== 'removed');
      if (existing.some(q => q.status === 'approved')) {
        showToast('Cannot add quote to an approved project', true);
        btn.disabled = false; btn.textContent = 'Save Quote';
        return;
      }
      if (existing.some(q => q.status === 'voting' || q.status === 'pending')) newStatus = 'voting';
      else if (existing.some(q => q.status === 'onhold')) newStatus = 'onhold';
      else if (existing.some(q => q.status === 'declined' || q.status === 'expired')) newStatus = 'voting';
    }

    const { error } = await supabase.from('quotes').insert({
      id: quoteId, project_id: projectId,
      project: projectName, project_title: projectName,
      vendor, amount, category, notes,
      comment: commentPayload,
      status: newStatus,
      is_emergency: false,
      archived: false,
      created_at: new Date().toISOString()
    });
    if (error) throw error;

    // On Hold projects stay On Hold when another tender quote is added.
    // Only legacy Declined / Expired projects retain their previous reopen behaviour.
    if (!isNew) {
      const expiredOrDeclinedIds = allQuotes
        .filter(q => (q.project_id || q.id) === projectId && ['declined','expired'].includes(q.status))
        .map(q => q.id).filter(Boolean);
      if (expiredOrDeclinedIds.length) {
        const { error: voteError } = await supabase.from('votes').delete().eq('project_id', projectId);
        if (voteError) throw voteError;
        const { error: reopenError } = await supabase.from('quotes').update({
          status: 'voting',
          status_changed_at: new Date().toISOString(),
          work_status: null,
          completion_date: null
        }).in('id', expiredOrDeclinedIds);
        if (reopenError) throw reopenError;
      }
    }
    pendingFiles = [];
    showToast('Quote created');
    closeModal('quoteModal');
    await loadData();
    renderQuotes();
  } catch(e) {
    console.error('saveQuote error:', e);
    showToast('Failed to save quote', true);
  } finally {
    btn.disabled = false; btn.textContent = 'Save Quote';
  }
};

window.deleteQuote = async function() {
  if (!requireAdmin('remove quotations')) return;
  const editId = document.getElementById('quoteEditId').value;
  if (!editId || !confirm('Remove this quote from Management?')) return;
  try {
    const q = allQuotes.find(x => x.id === editId);
    if (!q) return;
    if (q.work_status) {
      alert('This item is already in Works and cannot be deleted.');
      return;
    }
    const projId = q.project_id || editId;
    await supabase.from('votes').delete().eq('project_id', projId);
    const { error } = await supabase.from('quotes').update({ status: 'removed', status_changed_at: new Date().toISOString() }).eq('id', editId);
    if (error) throw error;
    showToast('Quote removed');
    closeModal('quoteModal');
    await loadData();
    renderQuotes();
  } catch(e) { showToast('Failed to remove', true); }
};

function requireAdmin(action = 'perform this action') {
  if (role === 'admin') return true;
  showToast('Administrator access is required to ' + action + '.', true);
  return false;
}

async function sendEmailRequest(url, options) {
  const response = await fetch(url, options);
  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try { payload = JSON.parse(responseText); } catch (e) { payload = null; }
  }
  if (!response.ok || payload?.success !== true) {
    const detail = typeof payload?.error === 'string' && payload.error.trim()
      ? payload.error.trim()
      : typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : '';
    const fallback = !response.ok
      ? 'Email request failed (HTTP ' + response.status + ').'
      : 'Email service returned an invalid success response (HTTP ' + response.status + ').';
    throw new Error(detail || fallback);
  }
  return payload;
}

function getEmailFailureMessage(error) {
  return error && typeof error.message === 'string' && error.message.trim()
    ? error.message.trim()
    : 'Unknown email delivery error.';
}
function showToast(message, isError = false) {
  const notify = window.__scaShowToast || window.showToast;
  if (typeof notify === 'function') notify(message, isError);
}

let _viewerCurrentUrl = '';
window.openFileViewer = async function(path, name, type) {
  if (!path) return;
  try {
    let url;
    if (path.startsWith('http')) {
      url = path;
    } else {
      const cleanPath = path.replace(/^quotes\//, '');
      const { data } = await supabase.storage.from('quotes').createSignedUrl(cleanPath, 3600);
      url = data?.signedUrl;
    }
    if (!url) throw new Error('No URL');
    _viewerCurrentUrl = url;
    let html = '';
    document.getElementById('viewerFileName').textContent = name || '';
    if ((type && type.includes('pdf')) || (name && name.toLowerCase().endsWith('.pdf'))) {
      html = `<iframe src="${url}" style="width:100%;flex:1;border:none;min-height:0"></iframe>`;
    } else if (['png','jpg','jpeg','gif','webp','svg'].some(e => name?.toLowerCase().endsWith('.'+e))) {
      html = `<div style="flex:1;overflow:auto;display:flex;align-items:center;justify-content:center;min-height:0"><img src="${url}" style="max-width:100%;max-height:100%;object-fit:contain;display:block" alt="${name}"></div>`;
    } else {
      html = `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px"><div style="font-size:52px"></div><a href="${url}" download="${name}" style="padding:12px 28px;background:#3b82f6;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px">⬇ Download ${name}</a></div>`;
    }
    document.getElementById('viewerContent').innerHTML = html;
    document.getElementById('fileViewerModal').style.display = 'flex';
    document.getElementById('fileViewerModal').focus();
  } catch(e) {
    console.error('openFileViewer failed:', e);
    alert('Failed to load file');
  }
};

window.closeViewer = function() {
  document.getElementById('fileViewerModal').style.display = 'none';
  document.getElementById('viewerContent').innerHTML = '';
};
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape' && document.getElementById('fileViewerModal').style.display === 'flex') closeViewer();
});

window.printViewer = function() {
  if (!_viewerCurrentUrl) return;
  const w = window.open(_viewerCurrentUrl, '_blank');
  if (w) w.onload = () => { w.focus(); w.print(); };
};

init();
