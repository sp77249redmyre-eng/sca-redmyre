
import { initLayout } from '/js/layout.js';
const ctx = await initLayout();
if (!ctx) throw new Error('Layout init failed');
const { supabase, user, role, name, profile } = ctx;
const assignedUnit = String(profile?.unit || '').trim().toUpperCase();
const isUnitObserver = ctx.isUnitAssignedObserver === true;
async function logActivity(action, record_id = null) {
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
}

const canSubmit = ['admin','committee','owner','tenant'];
if (isUnitObserver) canSubmit.push('observer');
const isAdmin = role === 'admin';

if (canSubmit.includes(role)) document.getElementById('addComplaintBtn').style.display = 'inline-flex';

const STATUS_MAP = {
  open:     { label:'Open',        cls:'badge-red' },
  inprog:   { label:'In Progress', cls:'badge-yellow' },
  resolved: { label:'Resolved',    cls:'badge-green' },
};
const CAT_EMOJI = { noise:'🔊',leak:'💧',cleaning:'🧹',parking:'🚗',elevator:'🛗',access:'🔒',hvac:'❄️',common:'🏢',other:'📝' };
const CAT_LABEL = { noise:'Noise / Vibration',leak:'Leak / Plumbing',cleaning:'Cleaning',parking:'Parking',elevator:'Elevator',access:'Access / Security',hvac:'HVAC / Temperature',common:'Common Area',other:'Other' };
// Short label + color class for the list-row category pill (list rows are one line
// now, so the long CAT_LABEL text is reserved for the detail view / New Request form).
const CAT_SHORT = { noise:'Noise',leak:'Leak',cleaning:'Cleaning',parking:'Parking',elevator:'Elevator',access:'Security',hvac:'HVAC',common:'Common',other:'Other' };
const CAT_COLOR_CLASS = { noise:'cpl-cat-noise',leak:'cpl-cat-leak',cleaning:'cpl-cat-cleaning',parking:'cpl-cat-parking',elevator:'cpl-cat-elevator',access:'cpl-cat-access',hvac:'cpl-cat-hvac',common:'cpl-cat-common',other:'cpl-cat-other' };
// 2026-12-10: some category emoji (notably 🛗 elevator, a newer Unicode 13 glyph) render as a
// blank tofu box on devices/browsers whose font hasn't been updated with it. Same fix already
// used on service-reports.js: swap the raw emoji for a Tabler icon-font glyph (always renders,
// site already loads the Tabler webfont globally via css/style.css). Falls back to the raw
// emoji for any character not in this map, so nothing regresses if a new category is added
// without updating this list.
const EMOJI_TO_TABLER = {
  '🔊':'ti ti-volume', '💧':'ti ti-droplet', '🧹':'ti ti-broom', '🚗':'ti ti-car',
  '🛗':'ti ti-elevator', '🔒':'ti ti-lock', '❄️':'ti ti-snowflake', '🏢':'ti ti-building',
  '📝':'ti ti-edit',
};
function tablerIcon(emoji) {
  const cls = EMOJI_TO_TABLER[emoji];
  return cls ? `<i class="${cls}"></i>` : emoji;
}

function escapeAttr(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Inline image insertion inside the Quill editors (request body / admin reply / edit message),
// same pattern as the Announcements page. complaints-quill.js owns the editor instances and
// just fires this event when the toolbar's image button is clicked, since it has no supabase access.
const CPL_IMAGE_EXTENSIONS = { 'image/jpeg':'jpg', 'image/png':'png', 'image/gif':'gif' };
const CPL_INLINE_IMAGE_MAX_SIZE = 10 * 1024 * 1024;
let cplInlineImageBusy = false;
const cplInlineImageInput = document.createElement('input');
cplInlineImageInput.type = 'file';
cplInlineImageInput.accept = 'image/jpeg,image/png,image/gif';
cplInlineImageInput.style.display = 'none';
document.body.appendChild(cplInlineImageInput);
let cplInlineImageTaId = null;

window.addEventListener('cpl-insert-image-request', (e) => {
  cplInlineImageTaId = e.detail && e.detail.taId;
  cplInlineImageInput.value = '';
  cplInlineImageInput.click();
});

cplInlineImageInput.addEventListener('change', async () => {
  const file = cplInlineImageInput.files && cplInlineImageInput.files[0];
  const taId = cplInlineImageTaId;
  if (!file || !taId) return;
  const quill = window._getQuill && window._getQuill(taId);
  if (!quill) return;

  const extension = CPL_IMAGE_EXTENSIONS[file.type];
  if (!extension) { showToast('Please use a JPG, PNG or GIF image.', true); return; }
  if (file.size > CPL_INLINE_IMAGE_MAX_SIZE) { showToast('Inline images must be 10MB or smaller.', true); return; }
  if (cplInlineImageBusy) { showToast('An image is already uploading. Please wait.', true); return; }

  cplInlineImageBusy = true;
  try {
    const path = `inline/${Date.now()}_${Math.random().toString(36).slice(2,8)}.${extension}`;
    const { data: uploaded, error: uploadErr } = await supabase.storage
      .from('complaint-images')
      .upload(path, file, { cacheControl: '31536000', contentType: file.type, upsert: false });
    if (uploadErr) throw uploadErr;
    const { data: urlData } = supabase.storage.from('complaint-images').getPublicUrl(uploaded.path);
    if (!urlData || !urlData.publicUrl) throw new Error('Could not create a public image URL.');

    const selection = quill.getSelection(true);
    const maxIndex = Math.max(0, quill.getLength() - 1);
    const insertIndex = Math.min(Math.max(0, selection ? selection.index : maxIndex), maxIndex);
    quill.insertEmbed(insertIndex, 'image', urlData.publicUrl, 'user');
    const [insertedBlot] = quill.getLeaf(insertIndex);
    const insertedImage = insertedBlot && insertedBlot.domNode && insertedBlot.domNode.tagName === 'IMG'
      ? insertedBlot.domNode : null;
    if (insertedImage && window._cplSelectImage) window._cplSelectImage(taId, insertedImage);
    quill.setSelection(insertIndex + 1, 0, 'silent');
    quill.focus();
  } catch (e) {
    console.error('Inline image upload failed:', e);
    showToast(e.message || 'Image upload failed.', true);
  } finally {
    cplInlineImageBusy = false;
    cplInlineImageInput.value = '';
    cplInlineImageTaId = null;
  }
});

let allComplaints = [];
let myUnits = [];
let selectedUnit = null;
let allUnitsForAdmin = [];
let adminUnitsLoaded = false;
let adminTargetUnits = []; // admin "Send To" multi-select: 0 units = internal note, 1 = today's behavior, 2+ = one complaint per unit
let currentComplaintId = null;
let pendingPhotos = [];
let pendingReplyPhotos = [];
let expandedComplaintId = null;
let currentListTab = 'active'; // 'active' = Open + In Progress, 'resolved' = Resolved
let currentDirTab = 'resident'; // admin only: 'resident' = requests FROM residents, 'admin' = requests admin sent TO residents
let expandedBatchId = null; // which multi-unit "Send To" batch is expanded in the admin direction tab
let batchHasReply = {}; // complaint id -> has the recipient (non-admin) sent any reply yet; computed in refreshUnreadIndicators

// Unread conversation state. Stored per signed-in user without changing the DB schema,
// matching the existing HVAC request-page approach.
let unreadMessageCounts = {};
let unreadMessageLabels = {};
const COMPLAINT_READ_STATE_PREFIX = 'resident-request-read-v1:';
const COMPLAINT_FEATURE_INIT_PREFIX = 'resident-request-feature-init-v1:';
let complaintMessagesCache = {};

function getComplaintReadStateKey(reqId) {
  return `${COMPLAINT_READ_STATE_PREFIX}${user?.id || 'anonymous'}:${reqId}`;
}

function getComplaintFeatureInitKey() {
  return `${COMPLAINT_FEATURE_INIT_PREFIX}${user?.id || 'anonymous'}`;
}

function getComplaintFeatureInitAt() {
  try {
    const key = getComplaintFeatureInitKey();
    let value = localStorage.getItem(key);
    if (!value) {
      value = new Date().toISOString();
      localStorage.setItem(key, value);
    }
    return value;
  } catch (e) {
    return new Date().toISOString();
  }
}

function getComplaintLastReadAt(reqId, createdAt = null) {
  try {
    const stored = localStorage.getItem(getComplaintReadStateKey(reqId));
    if (stored) return stored;

    const featureInit = new Date(getComplaintFeatureInitAt()).getTime();
    const created = createdAt ? new Date(createdAt).getTime() : 0;
    // For Admin, a request created after this feature was introduced is a real
    // NEW request and the original resident message must remain unread until Admin opens it.
    // Other roles keep the original request as their own baseline, so they do not get NEW on themselves.
    const baselineMs = (role === 'admin' && created > featureInit)
      ? Math.max(0, created - 1)
      : (created > featureInit ? created : featureInit);
    const baseline = new Date(baselineMs || Date.now()).toISOString();
    localStorage.setItem(getComplaintReadStateKey(reqId), baseline);
    return baseline;
  } catch (e) {
    return createdAt || new Date().toISOString();
  }
}

function setComplaintLastReadAt(reqId, isoTime) {
  try { localStorage.setItem(getComplaintReadStateKey(reqId), isoTime); }
  catch (e) {}
}

function unreadIndicatorHtml(reqId) {
  const count = Number(unreadMessageCounts[reqId] || 0);
  if (!count) return '';
  // Admin sees a resident's new message as NEW. Residents see an
  // administrator's new message as REPLY. Keep the badge text explicit.
  const badgeText = role === 'admin' ? 'NEW' : 'REPLY';
  return `<span class="rr-new-badge" aria-label="${badgeText}">${badgeText}</span>`;
}

function applyUnreadVisual(reqId) {
  const card = document.querySelector(`.resident-request-card[data-cid="${reqId}"]`);
  if (!card) return;

  const hasUnread = Number(unreadMessageCounts[reqId] || 0) > 0;
  card.classList.toggle('has-unread-message', hasUnread);

  const title = card.querySelector('.resident-request-title');
  if (!title) return;
  title.querySelectorAll('.rr-new-badge').forEach(el => el.remove());
  if (hasUnread) {
    // NEW / REPLY must be a visible text badge immediately before the title.
    title.insertAdjacentHTML('afterbegin', unreadIndicatorHtml(reqId));
  }
}

function markComplaintRead(reqId) {
  const messages = complaintMessagesCache[reqId] || [];
  const newest = messages.reduce((latest, m) => {
    const ts = m?.created_at ? new Date(m.created_at).getTime() : 0;
    return ts > latest ? ts : latest;
  }, 0);
  const complaint = allComplaints.find(c => String(c.id) === String(reqId));
  const fallback = complaint?.created_at ? new Date(complaint.created_at).getTime() : Date.now();
  const readAt = new Date(newest || fallback).toISOString();
  setComplaintLastReadAt(reqId, readAt);
  unreadMessageCounts[reqId] = 0;
  unreadMessageLabels[reqId] = '';
  applyUnreadVisual(reqId);
}

async function refreshUnreadIndicators(requests) {
  const items = (requests || []).filter(r => r?.id);
  const ids = [...new Set(items.map(r => String(r.id)))];
  if (!ids.length || !user?.id) return;

  try {
    const { data, error } = await supabase.from('complaint_messages')
      .select('complaint_id, user_id, sender_role, created_at')
      .in('complaint_id', ids)
      .order('created_at', { ascending: true });
    if (error) return;

    const grouped = {};
    (data || []).forEach(m => {
      const id = String(m.complaint_id);
      (grouped[id] ||= []).push(m);
    });

    items.forEach(c => {
      const id = String(c.id);
      const messages = grouped[id] || [];
      const replies = messages.slice(1);
      // Has the actual recipient (not admin, not the admin's own original
      // message) sent anything back yet — used for the batch "답장 X/N" summary.
      batchHasReply[id] = replies.some(m => !['admin','admin_request'].includes(String(m.sender_role||'').toLowerCase()));
      const lastRead = getComplaintLastReadAt(id, c.created_at);
      const cutoff = new Date(lastRead).getTime() || 0;

      // Admin: any unread message from a non-admin sender is NEW, including the
      // original request message. Resident/owner/tenant: only unread admin replies
      // are REPLY. Do not rely on user_id, so the badge works across accounts.
      const incoming = role === 'admin'
        ? messages.filter(m => String(m.sender_role || '').toLowerCase() !== 'admin')
        : replies.filter(m => String(m.sender_role || '').toLowerCase() === 'admin');
      const unread = incoming.filter(m => {
        const ts = m.created_at ? new Date(m.created_at).getTime() : 0;
        return ts > cutoff;
      });
      unreadMessageCounts[id] = unread.length;
      unreadMessageLabels[id] = unread.length ? (role === 'admin' ? 'NEW MESSAGE' : 'NEW REPLY') : '';
      applyUnreadVisual(id);
    });
  } catch (e) {}
}

async function refreshUnreadForComplaint(id) {
  const complaint = allComplaints.find(c => String(c.id) === String(id));
  if (complaint) await refreshUnreadIndicators([complaint]);
}

async function loadComplaints(options = {}) {
  // Admin can review all requests. Owner, Tenant (real tenants AND owner's staff —
  // both are stored as role='tenant', see /js/my-profile.js Staff relabeling) and
  // unit-assigned Observer use the same same-unit visibility; other roles retain
  // own-request scope. RLS remains the authoritative security boundary — in
  // particular tenant_business_match() on the DB side already keeps unrelated
  // businesses sharing one physical unit (e.g. 4D) from seeing each other even
  // though this query no longer filters to user_id for role='tenant'.
  const refreshUnread = options.refreshUnread !== false;
  let query = supabase
    .from('complaints')
    .select('*');
  const hasOwnerComplaintScope = role === 'owner' || role === 'tenant' || isUnitObserver;
  if (role !== 'admin' && !hasOwnerComplaintScope) {
    query = query.eq('user_id', user.id);
  }
  const { data, error } = await query.order('created_at', { ascending: false });
  if (error) {
    console.error('Failed to load requests:', error);
    allComplaints = [];
  } else {
    allComplaints = data || [];
  }
  renderComplaints();
  // A complaints-row update (status/title/body/etc.) is not a message event.
  // Only INSERT or the message realtime channel should recalculate NEW/REPLY.
  if (refreshUnread) await refreshUnreadIndicators(allComplaints);
}

function buildProgressBar(status) {
  const s1 = status==='open'?'active':status==='inprog'||status==='resolved'?'done':'idle';
  const s2 = status==='inprog'?'active':status==='resolved'?'done':'idle';
  const s3 = status==='resolved'?'done':'idle';
  const l1 = s1==='done'?'done':'idle';
  const l2 = s2==='done'?'done':'idle';
  return `<div class="cpl-progress">
    <div class="cpl-step ${s1}"><div class="cpl-step-icon">${s1==='done'?'✓':'📝'}</div><div class="cpl-step-label">Open</div></div>
    <div class="cpl-line ${l1}"></div>
    <div class="cpl-step ${s2}"><div class="cpl-step-icon">${s2==='done'?'✓':s2==='active'?'●':'○'}</div><div class="cpl-step-label">In Progress</div></div>
    <div class="cpl-line ${l2}"></div>
    <div class="cpl-step ${s3}"><div class="cpl-step-icon">${s3==='done'?'✅':'○'}</div><div class="cpl-step-label">Resolved</div></div>
  </div>`;
}

function getRequestPreview(body) {
  const el = document.createElement('div');
  el.innerHTML = body || '';
  return String(el.textContent || el.innerText || '').replace(/\s+/g, ' ').trim();
}

function normalizeStatus(c) {
  return ['open', 'inprog', 'resolved'].includes(c.status) ? c.status : 'open';
}

// Tab bar: Open/In Progress and Resolved live in separate tabs so a long list
// of already-handled requests doesn't bury what still needs attention. The
// active tab's own color tracks the most urgent status still inside it —
// red while anything is still unanswered (open), amber once everything left
// is already answered and just waiting (inprog) — same red/yellow/green
// meaning already used for the per-request card colors and status badges.
// Admin-only: which direction's rows the status tabs/counts and list below
// should use. Non-admin always sees the full combined set, unchanged.
function directionFilteredComplaints() {
  if (!isAdmin) return allComplaints;
  return currentDirTab === 'admin'
    ? allComplaints.filter(c => c.submitter_role === 'admin_request')
    : allComplaints.filter(c => c.submitter_role !== 'admin_request');
}

function renderDirTabBar() {
  const dirTabs = document.getElementById('cplDirTabs');
  if (!dirTabs) return;
  dirTabs.style.display = isAdmin ? 'flex' : 'none';
  if (!isAdmin) return;
  dirTabs.querySelectorAll('.cpl-dir-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.dir === currentDirTab);
  });
}

window.cplSwitchDir = (dir) => {
  if (currentDirTab === dir) return;
  currentDirTab = dir;
  closeInlineDetail();
  expandedComplaintId = null;
  expandedBatchId = null;
  renderComplaints();
};

function renderTabBar() {
  const tabs = document.getElementById('cplTabs');
  if (!tabs) return;

  const base = directionFilteredComplaints();
  const openCount = base.filter(c => normalizeStatus(c) === 'open').length;
  const inprogCount = base.filter(c => normalizeStatus(c) === 'inprog').length;
  const resolvedCount = base.filter(c => normalizeStatus(c) === 'resolved').length;
  const activeCount = openCount + inprogCount;

  const activeColor = openCount > 0 ? 'red' : (inprogCount > 0 ? 'yellow' : 'neutral');

  const activeTab = tabs.querySelector('[data-tab="active"]');
  const resolvedTab = tabs.querySelector('[data-tab="resolved"]');
  if (activeTab) {
    activeTab.className = `cpl-tab cpl-tab-${activeColor}${currentListTab === 'active' ? ' active' : ''}`;
    activeTab.querySelector('.cpl-tab-count').textContent = activeCount;
  }
  if (resolvedTab) {
    resolvedTab.className = `cpl-tab cpl-tab-green${currentListTab === 'resolved' ? ' active' : ''}`;
    resolvedTab.querySelector('.cpl-tab-count').textContent = resolvedCount;
  }
}

window.cplSwitchTab = (tab) => {
  if (currentListTab === tab) return;
  currentListTab = tab;
  expandedComplaintId = null;
  expandedBatchId = null;
  renderComplaints();
};

// Single-line card template — identical output to the original inline version,
// just extracted so both the resident-direction list and the admin-direction
// "singles" (batch_id IS NULL) can reuse it.
function renderOneCard(c) {
  const normalizedStatus = normalizeStatus(c);
  const emoji = CAT_EMOJI[c.category] || '📝';
  const catShort = CAT_SHORT[c.category] || c.category || 'Other';
  const catColorClass = CAT_COLOR_CLASS[c.category] || 'cpl-cat-other';
  const dateObj = new Date(c.created_at);
  const date = dateObj.toLocaleDateString('en-AU', {day:'numeric', month:'short', year:'numeric'});
  const time = dateObj.toLocaleTimeString('en-AU', {hour:'numeric', minute:'2-digit'});
  const isOwn = c.user_id === user.id;
  const isAdminInitiated = c.submitter_role === 'admin_request';

  // Admin sees the real submitter. All other roles see only You / A Resident,
  // except for a thread Building Management started, which everyone sees as such.
  const displayName = isAdminInitiated
    ? (isAdmin ? (isOwn ? 'You' : (c.submitter_name || 'Admin')) : 'Building Management')
    : isAdmin
      ? (isOwn ? 'You' : (c.submitter_name || 'Unknown'))
      : (isOwn ? 'You' : 'A Resident');
  // For admin viewing their own sent requests, disambiguate units with several
  // distinct occupants (e.g. 4D's 3 tenant businesses) the same way the batch
  // card does. Residents never see another occupant's business name here.
  const unitLabel = (isAdmin && isAdminInitiated && c.recipient_label)
    ? `${c.unit || ''} — ${c.recipient_label}`
    : c.unit;
  const unitSuffix = unitLabel ? ` · ${unitLabel}` : '';
  const adminBadge = isAdminInitiated ? '<span class="badge-admin-request">Admin Request</span>' : '';

  const unreadBadge = unreadIndicatorHtml(c.id);
  const fullTitle = c.title || 'Untitled Request';
  // Single-line row: bold title on the left (truncated with an ellipsis + a
  // title= tooltip for the full text), category/name·unit/date right-aligned.
  return `<div class="resident-request-card status-${normalizedStatus}${Number(unreadMessageCounts[c.id] || 0) > 0 ? ' has-unread-message' : ''}" data-cid="${c.id}" onclick="toggleDetail('${c.id}')">
    <div class="resident-request-row">
      <div class="resident-request-title-wrap">
        <div class="resident-request-title">${unreadBadge}<span class="rr-title-text" title="${escapeAttr(fullTitle)}">${tablerIcon(emoji)} ${fullTitle}</span>${adminBadge}</div>
      </div>
      <div class="resident-request-meta">
        <span class="cpl-cat-badge ${catColorClass}">${catShort}</span>
        <span>${displayName}${unitSuffix}</span>
        <span>${date} ${time}</span>
      </div>
    </div>
  </div>`;
}

// Multi-unit "Send To" batch — one admin send collapsed into a single summary
// row (title · N units · replies X/N), expandable into a per-unit list. Each
// unit row anchors the existing, unchanged individual reply panel via data-cid.
function renderBatchCard(batchId, group) {
  const sorted = [...group].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const first = sorted[0];
  const normalizedStatus = normalizeStatus(first);
  const emoji = CAT_EMOJI[first.category] || '📝';
  const fullTitle = first.title || 'Untitled Request';
  const repliedCount = group.filter(c => batchHasReply[String(c.id)]).length;
  const isExpanded = String(expandedBatchId) === String(batchId);
  const chevron = isExpanded ? '▾' : '▸';
  const batchDateObj = new Date(first.created_at);
  const batchDate = batchDateObj.toLocaleDateString('en-AU', {day:'numeric', month:'short', year:'numeric'});
  const batchTime = batchDateObj.toLocaleTimeString('en-AU', {hour:'numeric', minute:'2-digit'});

  const unitRows = sorted.map(c => {
    const replied = !!batchHasReply[String(c.id)];
    const dotClass = replied ? 'replied' : 'pending';
    const label = replied ? 'Replied' : 'Awaiting reply';
    // recipient_label disambiguates units with several distinct occupants
    // (e.g. 4D's 3 separate tenant businesses) — falls back to the bare unit
    // code when there's no business/contact name on file (e.g. owner-occupied).
    const unitText = c.recipient_label ? `${c.unit || '—'} — ${c.recipient_label}` : (c.unit || '—');
    return `<div class="cpl-batch-unit-row" data-cid="${c.id}" onclick="event.stopPropagation();toggleDetail('${c.id}')">
      <span><span class="cpl-batch-dot ${dotClass}"></span>${unitText}</span>
      <span class="cpl-batch-unit-status ${dotClass}">${label}</span>
    </div>`;
  }).join('');

  return `<div class="resident-request-card cpl-batch-card status-${normalizedStatus}" data-batch-id="${batchId}" onclick="toggleBatchGroup('${batchId}')">
    <div class="resident-request-row">
      <div class="resident-request-title-wrap">
        <div class="resident-request-title"><span class="cpl-batch-chevron">${chevron}</span><span class="rr-title-text" title="${escapeAttr(fullTitle)}">${tablerIcon(emoji)} ${fullTitle}</span></div>
      </div>
      <div class="resident-request-meta">
        <span class="cpl-cat-badge cpl-cat-other">${group.length} units</span>
        <span>${repliedCount}/${group.length} replied</span>
        <span>${batchDate} ${batchTime}</span>
      </div>
    </div>
    ${isExpanded ? `<div class="cpl-batch-unit-list">
      ${first.body ? `<div class="cpl-batch-body"><div class="cpl-batch-body-label">Description</div><div class="cpl-batch-body-text">${window.sanitizeRichHtml ? window.sanitizeRichHtml(first.body) : escapeAttr(first.body)}</div></div>` : ''}
      ${unitRows}
      <div class="cpl-batch-actions">
        <button class="btn-danger" style="margin-right:auto" onclick="event.stopPropagation();deleteBatchGroup('${batchId}')">Delete</button>
        <button class="btn-secondary" onclick="event.stopPropagation();openEditBatch('${batchId}')">✏️ Edit</button>
        <button class="btn-secondary" onclick="event.stopPropagation();toggleBatchGroup('${batchId}')">Close</button>
      </div>
    </div>` : ''}
  </div>`;
}

function renderComplaints() {
  const list = document.getElementById('complaintList');
  // Rescue the detail box before re-rendering because openInlineDetail physically
  // moves it from #detailModal into the expanded request card.
  const modalEl = document.getElementById('detailModal');
  const boxEl = document.getElementById('detailModalBox');
  if (modalEl && boxEl && boxEl.parentElement !== modalEl) {
    modalEl.appendChild(boxEl);
  }

  renderDirTabBar();
  renderTabBar();

  const dirFiltered = directionFilteredComplaints();
  const sourceData = dirFiltered.filter(c =>
    currentListTab === 'resolved' ? normalizeStatus(c) === 'resolved' : normalizeStatus(c) !== 'resolved'
  );

  if (!sourceData.length) {
    const emptyDesc = currentListTab === 'resolved'
      ? 'Resolved requests will appear here.'
      : (canSubmit.includes(role) ? 'Click "+ New Request" to submit one.' : 'Check back later.');
    const emptyTitle = currentListTab === 'resolved' ? 'No resolved requests yet' : 'No open requests';
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">📝</div><div class="empty-title">${emptyTitle}</div><div style="font-size:15px;color:#1a1a1a">${emptyDesc}</div></div>`;
    return;
  }

  let cards;
  if (isAdmin && currentDirTab === 'admin') {
    // Split singles (batch_id IS NULL) from multi-unit batches (batch_id present).
    const singles = sourceData.filter(c => !c.batch_id);
    const batchIds = [...new Set(sourceData.filter(c => c.batch_id).map(c => c.batch_id))];
    const renderedSingles = singles.map(c => ({ sortKey: new Date(c.created_at).getTime(), html: renderOneCard(c) }));
    const renderedBatches = batchIds.map(bid => {
      const group = sourceData.filter(c => c.batch_id === bid);
      const sortKey = Math.max(...group.map(c => new Date(c.created_at).getTime()));
      return { sortKey, html: renderBatchCard(bid, group) };
    });
    cards = [...renderedSingles, ...renderedBatches]
      .sort((a, b) => b.sortKey - a.sortKey)
      .map(x => x.html)
      .join('');
  } else {
    cards = sourceData.map(c => renderOneCard(c)).join('');
  }

  list.innerHTML = `<div class="resident-request-list">${cards}</div>`;

  if (expandedComplaintId) {
    const stillThere = sourceData.some(c => String(c.id) === String(expandedComplaintId));
    if (stillThere) openInlineDetail(expandedComplaintId);
    else expandedComplaintId = null;
  }
}

window.toggleBatchGroup = (batchId) => {
  closeInlineDetail();
  expandedComplaintId = null;
  expandedBatchId = (String(expandedBatchId) === String(batchId)) ? null : batchId;
  renderComplaints();
};

// Delete an entire multi-unit "Send To" batch in one go (all units at once),
// instead of having to open and delete each unit row individually.
window.deleteBatchGroup = async (batchId) => {
  const group = allComplaints.filter(c => String(c.batch_id) === String(batchId));
  if (!group.length) return;
  if (!confirm(`Delete this entire request (all ${group.length} units)?`)) return;
  try {
    for (const c of group) {
      const { data: files, error: listError } = await supabase.storage.from('complaint-images').list(c.id);
      if (listError) throw listError;
      if (files && files.length > 0) {
        const { error: removeError } = await supabase.storage.from('complaint-images').remove(files.map(f => `${c.id}/${f.name}`));
        if (removeError) throw removeError;
      }
    }
    const { error: deleteError } = await supabase.from('complaints').delete().eq('batch_id', batchId);
    if (deleteError) throw deleteError;
    expandedBatchId = null;
    await loadComplaints();
    showToast('Request deleted ✓');
  } catch(e) {
    console.error('Failed to delete batch:', e);
    showToast(e?.message || 'Failed to delete', true);
  }
};

// Edit a whole Send To batch at once (title/body/category are shared across
// every unit in it) — reuses the New/Edit Request modal, but saves to every
// row sharing this batch_id instead of a single complaint id.
window.openEditBatch = (batchId) => {
  const group = allComplaints.filter(c => String(c.batch_id) === String(batchId));
  if (!group.length) return;
  const first = group[0];
  document.getElementById('complaintModalTitle').textContent = `Edit Request (${group.length} units)`;
  document.getElementById('complaintEditId').value = '';
  document.getElementById('complaintEditBatchId').value = batchId;
  document.getElementById('complaintCategory').value = first.category || 'other';
  document.getElementById('complaintTitle').value = first.title || '';
  document.getElementById('complaintBody').value = first.body || '';
  document.getElementById('photoPreviewGrid').innerHTML = '';
  pendingPhotos = [];
  document.getElementById('unitAutoBox').style.display = 'none';
  document.getElementById('unitRadioBox').style.display = 'none';
  document.getElementById('adminUnitPickerBox').style.display = 'none';
  adminTargetUnits = [];
  expandedBatchId = null;
  document.getElementById('complaintModal').classList.add('open');
  setTimeout(() => window._initQuillBody && window._initQuillBody(document.getElementById('complaintBody').value), 50);
};

async function openInlineDetail(id) {
  await window.openDetail(id);

  const card = document.querySelector(`[data-cid="${id}"]`);
  const box = document.getElementById('detailModalBox');
  if (!card || !box) return;

  const c = allComplaints.find(x => String(x.id) === String(id));
  const status = c ? c.status : 'open';
  const PASTEL = { open:'#fecaca', inprog:'#fde68a', resolved:'#e2e8f0' };

  card.classList.add('cpl-row-expanded', `status-${status}`);
  const detailRow = document.createElement('div');
  detailRow.className = 'resident-request-detail-row';
  detailRow.innerHTML = `<div class="resident-request-detail-box status-${status}"><div id="cplDetailSlot"></div></div>`;
  // Inside a batch card, detailRow is a sibling of the unit row but still a
  // descendant of the outer card's onclick="toggleBatchGroup(...)" — without
  // this, any click inside the open reply panel (e.g. "Reply / Update
  // Status") bubbled up and collapsed the whole batch out from under it.
  detailRow.addEventListener('click', e => e.stopPropagation());
  card.after(detailRow);

  box.style.background = PASTEL[status] || PASTEL.open;
  document.getElementById('cplDetailSlot').appendChild(box);
}

function closeInlineDetail() {
  const modal = document.getElementById('detailModal');
  document.querySelectorAll('.resident-request-detail-row').forEach(el => {
    const box = el.querySelector('#detailModalBox');
    if (box && modal) modal.appendChild(box);
    el.remove();
  });
  document.querySelectorAll('.cpl-row-expanded').forEach(el => {
    el.classList.remove('cpl-row-expanded','status-open','status-inprog','status-resolved');
  });
}

window.toggleDetail = async (id) => {
  if (String(expandedComplaintId) === String(id)) {
    closeInlineDetail();
    expandedComplaintId = null;
    return;
  }
  closeInlineDetail();
  expandedComplaintId = id;
  await openInlineDetail(id);
};

window.closeDetailPanel = () => {
  closeInlineDetail();
  expandedComplaintId = null;
};

// Photo preview
document.getElementById('cpCameraBtn').addEventListener('click', () => document.getElementById('complaintPhotoInputCamera').click());
document.getElementById('cpFileBtn').addEventListener('click', () => document.getElementById('complaintPhotoInputFile').click());
document.getElementById('complaintPhotoInputCamera').addEventListener('change', (e) => previewPhotos(e.target.files));
document.getElementById('complaintPhotoInputFile').addEventListener('change', (e) => previewPhotos(e.target.files));

window.previewPhotos = (files) => {
  const grid = document.getElementById('photoPreviewGrid');
  for (const file of files) {
    if (file.size > 5*1024*1024) { showToast(`${file.name} is too large (max 5MB)`, true); continue; }
    const isPdf = file.type === 'application/pdf';
    const isImg = file.type.startsWith('image/');
    if (!isPdf && !isImg) { showToast(`${file.name}: only images or PDF allowed`, true); continue; }
    pendingPhotos.push(file);
    const idx = pendingPhotos.length - 1;
    const div = document.createElement('div');
    div.className = 'photo-preview-item';
    if (isPdf) {
      div.innerHTML = `<div style="width:100%;height:100%;background:#fef2f2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:10px;color:#991b1b;padding:4px;text-align:center;word-break:break-all;line-height:1.2"><div style="font-size:22px;margin-bottom:2px">📄</div><div>PDF</div></div><div class="rm-photo" data-idx="${idx}">✕</div>`;
      div.querySelector('.rm-photo').addEventListener('click', () => removePreviewPhoto(idx));
      grid.appendChild(div);
    } else {
      const reader = new FileReader();
      reader.onload = e => {
        div.innerHTML = `<img src="${e.target.result}"><div class="rm-photo" data-idx="${idx}">✕</div>`;
        div.querySelector('.rm-photo').addEventListener('click', () => removePreviewPhoto(idx));
        grid.appendChild(div);
      };
      reader.readAsDataURL(file);
    }
  }
  document.getElementById('complaintPhotoInputCamera').value = '';
  document.getElementById('complaintPhotoInputFile').value = '';
};

window.removePreviewPhoto = (idx) => {
  pendingPhotos.splice(idx, 1);
  const grid = document.getElementById('photoPreviewGrid');
  grid.innerHTML = '';
  pendingPhotos.forEach((f, i) => {
    const isPdf = f.type === 'application/pdf';
    const div = document.createElement('div');
    div.className = 'photo-preview-item';
    if (isPdf) {
      div.innerHTML = `<div style="width:100%;height:100%;background:#fef2f2;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:10px;color:#991b1b;padding:4px;text-align:center;word-break:break-all;line-height:1.2"><div style="font-size:22px;margin-bottom:2px">📄</div><div>PDF</div></div><div class="rm-photo" data-idx="${i}">✕</div>`;
      div.querySelector('.rm-photo').addEventListener('click', () => removePreviewPhoto(i));
      grid.appendChild(div);
    } else {
      const reader = new FileReader();
      reader.onload = e => {
        div.innerHTML = `<img src="${e.target.result}"><div class="rm-photo" data-idx="${i}">✕</div>`;
        div.querySelector('.rm-photo').addEventListener('click', () => removePreviewPhoto(i));
        grid.appendChild(div);
      };
      reader.readAsDataURL(f);
    }
  });
};

// Add complaint
document.getElementById('addComplaintBtn').addEventListener('click', async () => {
  document.getElementById('complaintModalTitle').textContent = 'New Request';
  document.getElementById('complaintEditId').value = '';
  document.getElementById('complaintEditBatchId').value = '';
  document.getElementById('complaintCategory').value = 'noise';
  document.getElementById('complaintTitle').value = '';
  document.getElementById('complaintBody').value = '';
  document.getElementById('photoPreviewGrid').innerHTML = '';
  pendingPhotos = [];
  if (isAdmin) {
    adminTargetUnits = [];
    document.getElementById('unitAutoBox').style.display = 'none';
    document.getElementById('unitRadioBox').style.display = 'none';
    if (!adminUnitsLoaded) await loadAllUnitsForAdmin();
    renderAdminUnitPicker();
    document.getElementById('adminUnitPickerBox').style.display = 'block';
  } else {
    document.getElementById('adminUnitPickerBox').style.display = 'none';
    renderUnitSelection();
  }
  document.getElementById('complaintModal').classList.add('open');
  setTimeout(() => window._initQuillBody && window._initQuillBody(''), 50);
});

// Several physical units sometimes share one owner/business (same email set) —
// 사장님 picked one representative unit per group to keep the Send To picker short
// instead of listing every duplicate. The hidden units still exist in occupants
// and still work fine if ever targeted some other way; they're just not shown here.
// Jin & Partners-style multi-business units (4D etc.) are a different, unrelated
// case and are NOT touched by this list — those still split into separate rows.
const ADMIN_PICKER_HIDDEN_UNITS = new Set(['3B','3C','3E','1D','1F','1A','1C','2D','2A']);

// Admin: load every unit (not just the caller's own) so a request can be sent to any resident
async function loadAllUnitsForAdmin() {
  try {
    const { data, error } = await supabase.from('occupants').select('*');
    if (error) throw error;
    const raw = (data || []).filter(u => !ADMIN_PICKER_HIDDEN_UNITS.has(String(u.unit || '').trim().toUpperCase()));
    const expanded = [];
    for (const u of raw) {
      // A unit can be shared by several distinct tenant businesses (e.g. 4D has 3),
      // each with its own email in business_name_emails. Owner-occupied units stay
      // pooled (one combined row) regardless of this map. For a multi-business
      // tenant unit, split it into one virtual row per business so each can be
      // targeted — and see replies — privately, instead of today's one merged row
      // that sends every business the same thread.
      const map = (u.owner_type !== 'Owner' && u.business_name_emails && typeof u.business_name_emails === 'object')
        ? u.business_name_emails : null;
      const entries = map ? Object.entries(map) : [];
      if (entries.length > 1) {
        for (const [email, businessName] of entries) {
          expanded.push({ ...u, business_name: businessName, primary_email: email, business_email: '' });
        }
      } else {
        expanded.push(u);
      }
    }
    allUnitsForAdmin = expanded.sort((a, b) => String(a.unit||'').localeCompare(String(b.unit||'')));
    adminUnitsLoaded = true;
  } catch (e) {
    console.error('Failed to load units for admin picker:', e);
    allUnitsForAdmin = [];
  }
}

function renderAdminUnitPicker() {
  const box = document.getElementById('adminUnitChecklist');
  box.innerHTML = allUnitsForAdmin.map((u, idx) => {
    const label = `${u.unit}${u.business_name ? ' — ' + u.business_name : ''}`;
    return `<label class="admin-unit-check-item"><input type="checkbox" class="admin-unit-check" data-idx="${idx}"> ${label}</label>`;
  }).join('');
  document.getElementById('adminTargetRecipient').textContent = '';
}

// Delegated listener: a checkbox for any unit in the list toggles that unit in/out
// of adminTargetUnits (array, not a single value — this is what makes the 3-mode
// Send To behavior possible: 0 selected = internal note, 1 = single-unit request,
// 2+ = one complaint per unique recipient, see groupAdminTargetUnits()).
document.getElementById('adminUnitChecklist').addEventListener('change', (e) => {
  if (!e.target.classList.contains('admin-unit-check')) return;
  const unitRow = allUnitsForAdmin[parseInt(e.target.dataset.idx)];
  if (e.target.checked) {
    if (!adminTargetUnits.includes(unitRow)) adminTargetUnits.push(unitRow);
  } else {
    adminTargetUnits = adminTargetUnits.filter(u => u !== unitRow);
  }
  const recipientEl = document.getElementById('adminTargetRecipient');
  if (adminTargetUnits.length === 0) {
    recipientEl.textContent = '';
    return;
  }
  const allEmails = Array.from(new Set(adminTargetUnits.flatMap(u => adminTargetUnitEmails(u))));
  const unitLabels = adminTargetUnits.map(u => u.unit).join(', ');
  const groupCount = groupAdminTargetUnits(adminTargetUnits).length;
  const mergeNote = groupCount < adminTargetUnits.length ? ` (${groupCount}명에게 발송 — 동일 소유자 유닛은 중복 없이 1건만)` : '';
  recipientEl.textContent = allEmails.length
    ? `${unitLabels} — 받는 사람: ${allEmails.join(', ')}${mergeNote}`
    : `${unitLabels} — No contact email found for ${adminTargetUnits.length > 1 ? 'these units' : 'this unit'}`;
});

// Collects every distinct email (primary + business) attached to a unit, lowercased
function adminTargetUnitEmails(unitRow) {
  if (!unitRow) return [];
  const emails = new Set();
  String(unitRow.primary_email || '').split(/[,;]/).forEach(e => { const v = e.trim().toLowerCase(); if (v) emails.add(v); });
  String(unitRow.business_email || '').split(/[,;]/).forEach(e => { const v = e.trim().toLowerCase(); if (v) emails.add(v); });
  return Array.from(emails);
}

// A multi-unit owner (same email on several units) only needs ONE complaint, not
// one per unit — otherwise they'd get the same request duplicated N times. Groups
// the selected units by their exact recipient-email set and returns one row per
// group, using the first unit in each group as the representative `unit` value
// stored on the complaint (RLS matches admin requests by email, not by which of
// the owner's units is recorded, so any one of their units works as the target).
// Units with no email on file are never merged with each other — each stays its
// own group, since there's no shared recipient to collapse them by.
function groupAdminTargetUnits(units) {
  const groups = new Map();
  for (const u of units) {
    const emails = adminTargetUnitEmails(u).slice().sort();
    const key = emails.length ? emails.join(',') : `__no_email_${u.unit}`;
    if (!groups.has(key)) groups.set(key, { representative: u, units: [u] });
    else groups.get(key).units.push(u);
  }
  return Array.from(groups.values());
}

document.getElementById('saveComplaintBtn').addEventListener('click', async () => {
  const title    = document.getElementById('complaintTitle').value.trim();
  const body     = document.getElementById('complaintBody').value.trim();
  const category = document.getElementById('complaintCategory').value;
  const btn = document.getElementById('saveComplaintBtn');
  if (!title || !body) { showToast('Please fill in all fields', true); return; }

  const editId = document.getElementById('complaintEditId').value;
  const editBatchId = document.getElementById('complaintEditBatchId').value;
  const isAdminNewRequest = isAdmin && !editId && !editBatchId;

  // Get unit info (resident-submit / edit path — admin path is resolved per-unit below)
  let unitInfo = null;
  if (!isAdminNewRequest && selectedUnit) {
    unitInfo = selectedUnit.unit;
  }

  if (isUnitObserver && (!selectedUnit || !myUnits.some(u => String(u.unit || '').trim().toUpperCase() === String(selectedUnit.unit || '').trim().toUpperCase()))) {
    showToast('Your assigned unit could not be found. Please contact Building Management.', true);
    return;
  }

  // Creates exactly one complaint row (insert → photo upload → first message → push notify
  // → email notify). adminUnitRow is the admin's selected target unit for THIS row, or null
  // for an internal note / a resident's own submission. groupUnits is the full list of units
  // belonging to THIS recipient group only (e.g. [1D,1E,1F] for one multi-unit owner) — used
  // for the email's unit list, never the admin's full multi-select batch, so each recipient's
  // email only ever names their own unit(s). Defaults to [adminUnitRow] for the single-unit path.
  // Called once directly for the no-unit/single-unit/resident-submit cases, and once per group
  // in the multi-unit loop below.
  async function createOneRequest(adminUnitRow, groupUnits, batchId = null) {
    const resolvedUnit = isAdminNewRequest ? (adminUnitRow ? adminUnitRow.unit : null) : unitInfo;
    // A unit can have several distinct occupants (e.g. 4D has 3 separate tenant
    // businesses), so the bare unit code alone can't say who a request actually
    // went to. Capture the specific recipient's business/contact name at send
    // time so the admin's own "Sent by Me" list can tell them apart later.
    const recipientLabel = (isAdminNewRequest && adminUnitRow)
      ? (adminUnitRow.business_name || adminUnitRow.contact_person || null)
      : null;
    const { data: inserted, error } = await supabase.from('complaints').insert({
      title, body, category,
      user_id: user.id,
      submitter_name: name,
      submitter_role: isAdminNewRequest ? 'admin_request' : (isUnitObserver ? 'owner' : role),
      unit: resolvedUnit,
      recipient_label: recipientLabel,
      status: 'open',
      has_photos: pendingPhotos.length > 0,
      is_public: false,
      batch_id: batchId,
    }).select().single();
    if (error) throw error;
    const uploadedPaths = [];
    if (pendingPhotos.length > 0) {
      for (const file of pendingPhotos) {
        const ext = file.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).slice(2,7)}.${ext}`;
        const path = `${inserted.id}/${fileName}`;
        const { error: upErr } = await supabase.storage.from('complaint-images').upload(path, file, { contentType: file.type });
        if (upErr) throw upErr;
        uploadedPaths.push(path);
      }
    }
    const { error: messageInsertError } = await supabase.from('complaint_messages').insert({
      complaint_id: inserted.id,
      user_id: user.id,
      sender_name: name,
      sender_role: isAdminNewRequest ? 'admin_request' : (isUnitObserver ? 'owner' : role),
      message: body,
      attachments: uploadedPaths
    });
    if (messageInsertError) {
      if (uploadedPaths.length) await supabase.storage.from('complaint-images').remove(uploadedPaths);
      await supabase.from('complaints').delete().eq('id', inserted.id).eq('user_id', user.id);
      throw messageInsertError;
    }
    await logActivity('COMPLAINT_CREATED', inserted.id);
    try {
      const { data: { session: pushSession } } = await supabase.auth.getSession();
      if (isAdminNewRequest) {
        // Notify the specific resident(s) attached to the targeted unit, not a role-wide broadcast
        const targetEmails = adminTargetUnitEmails(adminUnitRow);
        let targetUserIds = [];
        if (targetEmails.length) {
          const { data: targetProfiles } = await supabase.from('profiles').select('id, email').in('email', targetEmails);
          targetUserIds = (targetProfiles || []).map(p => p.id);
        }
        for (const uid of targetUserIds) {
          await fetch('/api/send-push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${pushSession.access_token}` },
            body: JSON.stringify({ user_id: uid, title: '📬 Message from Building Management', message: `${title} — ${CAT_LABEL[category]||category}`, url: '/pages/complaints.html' })
          });
        }
        // Email notify: residents who never open the BMS app would otherwise never
        // learn a request is waiting for them. Generic content only (no title/body —
        // Jacob's explicit instruction), and unit_labels is THIS group's own units only,
        // never the admin's full multi-select batch.
        if (targetEmails.length) {
          try {
            await supabase.functions.invoke('email-admin-request', {
              body: {
                recipients: targetEmails,
                unit_labels: (groupUnits && groupUnits.length ? groupUnits : [adminUnitRow]).map(u => u.unit),
                business_name: adminUnitRow ? adminUnitRow.business_name : null
              }
            });
          } catch (emailErr) {}
        }
      } else {
        await fetch('/api/send-push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${pushSession.access_token}` },
          body: JSON.stringify({ target_role: 'admin', title: '📬 New Resident Request', message: `${title} — ${CAT_LABEL[category]||category}`, url: '/pages/complaints.html' })
        });
      }
    } catch(pushErr) {}
  }

  btn.disabled = true; btn.textContent = 'Submitting…';
  try {
    if (editId) {
      // All requests are private. Keep the existing database column for
      // backward compatibility and force edited requests to private.
      let query = supabase.from('complaints').update({
        title, body, category,
        is_public: false,
        updated_at: new Date().toISOString()
      }).eq('id', editId);
      if (role !== 'admin') query = query.eq('user_id', user.id);
      const { data: updatedComplaint, error } = await query.select('id').maybeSingle();
      if (error) throw error;
      if (!updatedComplaint) throw new Error('Request could not be updated.');

      // BUG FIX: newly-added photos in the Edit Request modal were being silently
      // dropped — this branch never uploaded pendingPhotos or attached them anywhere.
      // Upload them now and attach to the request's original message.
      if (pendingPhotos.length > 0) {
        try {
          const editUploadedPaths = [];
          for (const file of pendingPhotos) {
            const ext = file.name.split('.').pop();
            const fileName = `${Date.now()}_${Math.random().toString(36).slice(2,7)}.${ext}`;
            const path = `${editId}/${fileName}`;
            const { error: editUpErr } = await supabase.storage.from('complaint-images').upload(path, file, { contentType: file.type });
            if (editUpErr) throw editUpErr;
            editUploadedPaths.push(path);
          }
          const { data: firstMsg, error: firstMsgErr } = await supabase
            .from('complaint_messages')
            .select('id, attachments')
            .eq('complaint_id', editId)
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle();
          if (firstMsgErr) throw firstMsgErr;
          if (firstMsg) {
            const mergedAttachments = [...(Array.isArray(firstMsg.attachments) ? firstMsg.attachments : []), ...editUploadedPaths];
            const { error: attachUpdErr } = await supabase.from('complaint_messages')
              .update({ attachments: mergedAttachments })
              .eq('id', firstMsg.id);
            if (attachUpdErr) throw attachUpdErr;
            const { error: hasPhotoErr } = await supabase.from('complaints')
              .update({ has_photos: true })
              .eq('id', editId);
            if (hasPhotoErr) console.warn('has_photos flag update failed:', hasPhotoErr);
          }        } catch (photoErr) {
          console.error('Failed to attach new photos to edited request:', photoErr);
          showToast('Request updated, but new photos failed to upload', true);
        }
      }

      closeModal('complaintModal');
      pendingPhotos = [];
      await loadComplaints();
      showToast('Request updated ✓');
    } else if (editBatchId) {
      // Batch edit: title/body/category are shared across every unit in the
      // batch, so update every row at once. Per-row fields (recipient_label,
      // unit, status, photos, replies) are untouched.
      const { error } = await supabase.from('complaints').update({
        title, body, category,
        updated_at: new Date().toISOString()
      }).eq('batch_id', editBatchId);
      if (error) throw error;
      closeModal('complaintModal');
      pendingPhotos = [];
      await loadComplaints();
      showToast('Request updated ✓');
    } else if (isAdminNewRequest && adminTargetUnits.length > 1) {
      // Multi-unit Send To: the complaints table has only a single `unit` column per
      // row, so sending the same content to several units means one complaint row
      // per unique RECIPIENT (not per unit) — a multi-unit owner only gets one copy,
      // not one per unit they happen to own. See groupAdminTargetUnits().
      const groups = groupAdminTargetUnits(adminTargetUnits);
      // Only a real multi-recipient send gets a batch_id (and the collapsed
      // summary-card treatment); if everything collapsed into one recipient
      // group, it behaves exactly like a single-unit send.
      const batchId = groups.length > 1 ? crypto.randomUUID() : null;
      for (const g of groups) {
        await createOneRequest(g.representative, g.units, batchId);
      }
      closeModal('complaintModal');
      pendingPhotos = [];
      await loadComplaints();
      showToast(groups.length < adminTargetUnits.length
        ? `Request sent to ${groups.length} recipients (${adminTargetUnits.length} units, duplicates merged) ✓`
        : `Request sent to ${adminTargetUnits.length} units ✓`);
    } else {
      await createOneRequest(isAdminNewRequest ? (adminTargetUnits[0] || null) : null);
      closeModal('complaintModal');
      pendingPhotos = [];
      await loadComplaints();
      showToast('Request submitted ✓');
    }
  } catch(e) { showToast(e.message||'Failed to submit', true); }
  finally { btn.disabled = false; btn.textContent = 'Submit →'; }
});

// Detail modal
function renderAttachmentsHtml(attachments) {
  if (!attachments || attachments.length === 0) return '';
  return `
    <div style="font-size:13px;font-weight:700;color:#1a1a1a;text-transform:uppercase;letter-spacing:0.06em;margin-top:12px;margin-bottom:6px">📎 Attachments</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px">
      ${attachments.map(path => {
        const { data: urlData } = supabase.storage.from('complaint-images').getPublicUrl(path);
        const url = urlData.publicUrl;
        const isPdf = path.toLowerCase().endsWith('.pdf');
        if (isPdf) return `<div onclick="openPdfLightbox('${url}')" style="border-radius:7px;overflow:hidden;aspect-ratio:1;background:#fef2f2;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;cursor:pointer"><div style="font-size:24px">📄</div><div style="font-size:9px;color:#991b1b;text-align:center">PDF</div></div>`;
        return `<div class="photo-gallery-item"><img src="${url}" onclick="openLightbox('${url}')"></div>`;
      }).join('')}
    </div>`;
}

async function loadMessageThread(complaintId, complaint = null) {
  const thread = document.getElementById('messageThread');
  if (!complaint) complaint = allComplaints.find(x => x.id === complaintId) || null;
  const { data: messages } = await supabase
    .from('complaint_messages')
    .select('*')
    .eq('complaint_id', complaintId)
    .order('created_at', { ascending: true });
  complaintMessagesCache[complaintId] = messages || [];

  // BUG FIX: the first message carries the ORIGINAL request's photos/PDFs.
  // It's intentionally excluded from the reply thread below (its text duplicates
  // detailBody), but its attachments still need to be shown somewhere — render
  // them right under the Description box.
  const originalMsg = (messages || [])[0] || null;
  const originalAttachEl = document.getElementById('detailOriginalAttachments');
  if (originalAttachEl) originalAttachEl.innerHTML = originalMsg ? renderAttachmentsHtml(originalMsg.attachments) : '';

  const threadMessages = (messages || []).slice(1);
  if (threadMessages.length === 0) {
    thread.innerHTML = '<div style="font-size:15px;color:#1a1a1a;text-align:center;padding:20px">No messages yet</div>';
    markComplaintRead(complaintId);
    return;
  }

  thread.innerHTML = threadMessages.map(m => {
    const isSenderAdmin = m.sender_role === 'admin';
    const isMine = m.user_id === user.id;
    // Requests are private. Admin sees the sender's real name; residents see
    // the names within their own request conversation only.
    const displaySenderName = isSenderAdmin
      ? (isMine ? 'You' : (m.sender_name || 'SCA Management'))
      : isAdmin
        ? (isMine ? 'You' : (m.sender_name || 'Unknown'))
        : (isMine ? 'You' : (m.sender_name || 'Unknown'));
    const date = new Date(m.created_at).toLocaleString('en-AU', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
    const editBtns = isMine ? `<div style="display:flex;gap:6px;margin-top:8px"><button onclick="editMessage('${m.id}')" style="padding:4px 10px;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);font-size:11px;font-weight:500;cursor:pointer;font-family:'DM Sans',sans-serif">✏️ Edit</button><button onclick="deleteMessage('${m.id}')" style="padding:4px 10px;border:1px solid #fecaca;border-radius:6px;background:#fef2f2;color:#dc2626;font-size:11px;font-weight:500;cursor:pointer;font-family:'DM Sans',sans-serif">🗑️ Delete</button></div>` : '';
    const attachments = m.attachments && m.attachments.length > 0 ? `
      <div style="font-size:13px;font-weight:700;color:#1a1a1a;text-transform:uppercase;letter-spacing:0.06em;margin-top:12px;margin-bottom:6px">📎 Attachments</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px">
        ${m.attachments.map(path => {
          const { data: urlData } = supabase.storage.from('complaint-images').getPublicUrl(path);
          const url = urlData.publicUrl;
          const isPdf = path.toLowerCase().endsWith('.pdf');
          if (isPdf) return `<div onclick="openPdfLightbox('${url}')" style="border-radius:7px;overflow:hidden;aspect-ratio:1;background:#fef2f2;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;cursor:pointer"><div style="font-size:24px">📄</div><div style="font-size:9px;color:#991b1b;text-align:center">PDF</div></div>`;
          return `<div class="photo-gallery-item"><img src="${url}" onclick="openLightbox('${url}')"></div>`;
        }).join('')}
      </div>` : '';
    return `
      <div id="msg-${m.id}" style="border-radius:10px;padding:14px 16px;background:#fff;border:1px solid var(--border-light).">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <div style="font-size:13px;font-weight:600;color:${isAdmin ? 'var(--blue-600)' : 'var(--text)'};">${displaySenderName} ${isAdmin ? '· SCA Management' : ''}</div>
          <div style="font-size:13px;color:#1a1a1a">${date}</div>
        </div>
        ${(()=>{ const hasHtml=/<[a-z][\s\S]*>/i.test(m.message||''); const rendered=hasHtml?(window.sanitizeRichHtml?window.sanitizeRichHtml(m.message):escapeAttr(m.message)):(m.message||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>'); return `<div id="msgText-${m.id}" style="font-size:17px;font-weight:500;color:#0f172a;line-height:1.7">${rendered}</div>`; })()}
        ${attachments}
        ${editBtns}
      </div>`;
  }).join('');
  markComplaintRead(complaintId);
}

let editMsgNewPhotos = [];
let editMsgRemovedPaths = [];

window.editMessage = async function(msgId) {
  const textEl = document.getElementById('msgText-' + msgId);
  if (!textEl) return;
  document.getElementById('editMsgId').value = msgId;
  document.getElementById('editMsgText').value = textEl.innerHTML;
  editMsgNewPhotos = [];
  editMsgRemovedPaths = [];
  document.getElementById('editMsgNewPhotoGrid').innerHTML = '';
  // 기존 사진 로드
  const { data: msg } = await supabase.from('complaint_messages').select('attachments').eq('id', msgId).single();
  const existing = document.getElementById('editMsgExistingPhotos');
  existing.innerHTML = '';
  if (msg && msg.attachments && msg.attachments.length > 0) {
    msg.attachments.forEach(path => {
      const { data: urlData } = supabase.storage.from('complaint-images').getPublicUrl(path);
      const url = urlData.publicUrl;
      const isPdf = path.toLowerCase().endsWith('.pdf');
      const item = document.createElement('div');
      item.className = 'photo-preview-item';
      item.dataset.path = path;
      if (isPdf) {
        item.innerHTML = `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fef2f2;border-radius:7px;padding:4px;cursor:pointer" onclick="openPdfLightbox('${url}')"><div style="font-size:24px">📄</div><div style="font-size:9px;color:#991b1b;text-align:center">PDF</div></div><div class="rm-photo" onclick="event.stopPropagation();removeEditExistingPhoto(this,'${path}')">✕</div>`;
      } else {
        item.innerHTML = `<img src="${url}" onclick="openLightbox('${url}')" style="cursor:pointer"><div class="rm-photo" onclick="event.stopPropagation();removeEditExistingPhoto(this,'${path}')">✕</div>`;
      }
      existing.appendChild(item);
    });
  }
  document.getElementById('editMsgModal').classList.add('open');
  setTimeout(() => window._initQuillEdit && window._initQuillEdit(document.getElementById('editMsgText').value), 50);
};

window.removeEditExistingPhoto = (el, path) => {
  editMsgRemovedPaths.push(path);
  el.closest('.photo-preview-item').remove();
};

function handleEditMsgFiles(files) {
  const grid = document.getElementById('editMsgNewPhotoGrid');
  Array.from(files).forEach(f => {
    editMsgNewPhotos.push(f);
    const idx = editMsgNewPhotos.length - 1;
    const item = document.createElement('div');
    item.className = 'photo-preview-item';
    if (f.type === 'application/pdf') {
      const pdfUrl = URL.createObjectURL(f);
      item.innerHTML = `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fef2f2;border-radius:7px;padding:4px;cursor:pointer" onclick="openPdfLightbox('${pdfUrl}')"><div style="font-size:24px">📄</div><div style="font-size:9px;color:#991b1b;word-break:break-all;text-align:center">${f.name}</div></div><div class="rm-photo" onclick="event.stopPropagation();removeEditNewPhoto(${idx},this)">✕</div>`;
    } else {
      const url = URL.createObjectURL(f);
      item.innerHTML = `<img src="${url}" onclick="openLightbox('${url}')" style="cursor:pointer"><div class="rm-photo" onclick="event.stopPropagation();removeEditNewPhoto(${idx},this)">✕</div>`;
    }
    grid.appendChild(item);
  });
}window.removeEditNewPhoto = (idx, el) => {
  editMsgNewPhotos[idx] = null;
  el.closest('.photo-preview-item').remove();
  editMsgNewPhotos = editMsgNewPhotos.filter(x => x !== null);
};

document.getElementById('editMsgCameraBtn').addEventListener('click', () => document.getElementById('editMsgPhotoInputCamera').click());
document.getElementById('editMsgFileBtn').addEventListener('click', () => document.getElementById('editMsgPhotoInputFile').click());
document.getElementById('editMsgPhotoInputCamera').addEventListener('change', e => { handleEditMsgFiles(e.target.files); e.target.value=''; });
document.getElementById('editMsgPhotoInputFile').addEventListener('change', e => { handleEditMsgFiles(e.target.files); e.target.value=''; });

document.getElementById('saveEditMsgBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveEditMsgBtn');
  const msgId = document.getElementById('editMsgId').value;
  const newText = document.getElementById('editMsgText').value.trim();
  if (!msgId || !newText) { showToast('Please enter a message', true); return; }
  if (btn.disabled) return;
  btn.disabled = true;
  const originalLabel = btn.textContent;
  btn.textContent = 'Saving…';
  let newlyUploadedPaths = [];
  try {
    const { data: msg, error: fetchError } = await supabase.from('complaint_messages')
      .select('attachments')
      .eq('id', msgId)
      .eq('user_id', user.id)
      .single();
    if (fetchError) throw fetchError;

    let attachments = Array.isArray(msg?.attachments) ? [...msg.attachments] : [];
    const removed = [...editMsgRemovedPaths];
    attachments = attachments.filter(path => !removed.includes(path));

    for (const f of editMsgNewPhotos.filter(Boolean)) {
      const ext = f.name.split('.').pop();
      const path = `${currentComplaintId}/reply_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('complaint-images').upload(path, f, { upsert: false });
      if (uploadError) throw uploadError;
      newlyUploadedPaths.push(path);
      attachments.push(path);
    }

    const { error: updateError } = await supabase.from('complaint_messages')
      .update({ message: newText, attachments })
      .eq('id', msgId)
      .eq('user_id', user.id);
    if (updateError) throw updateError;

    if (removed.length) {
      const { error: removeError } = await supabase.storage.from('complaint-images').remove(removed);
      if (removeError) console.warn('Old attachment cleanup failed:', removeError);
    }

    const { error: photoFlagError } = await supabase.from('complaints')
      .update({ has_photos: attachments.length > 0 })
      .eq('id', currentComplaintId);
    if (photoFlagError) console.warn('Photo flag update failed:', photoFlagError);

    closeModal('editMsgModal');
    editMsgNewPhotos = [];
    editMsgRemovedPaths = [];
    await loadMessageThread(currentComplaintId);
    showToast('Message updated ✓');
  } catch(e) {
    if (newlyUploadedPaths.length) {
      try { await supabase.storage.from('complaint-images').remove(newlyUploadedPaths); } catch(cleanupErr) {}
    }
    console.error('Failed to update message:', e);
    showToast(e?.message || 'Failed to update message', true);
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

window.deleteMessage = async function(msgId) {
  if (!confirm('Delete this message?')) return;
  try {
    const { error } = await supabase.from('complaint_messages').delete().eq('id', msgId).eq('user_id', user.id);
    if (error) throw error;
    await loadMessageThread(currentComplaintId);
    showToast('Message deleted ✓');
  } catch(e) { showToast('Failed to delete message', true); }
};

window.openDetail = async (id) => {
  const c = allComplaints.find(x => x.id === id);
  if (!c) return;
  // SAFETY NET: if #detailModalBox was ever orphaned (detached from the document by an
  // unrelated re-render), rebuild it isn't possible here, but bail out cleanly instead of
  // throwing and aborting the caller mid-flight, which used to leave the UI unresponsive.
  if (!document.getElementById('detailModalTitle')) {
    console.error('openDetail: detail modal elements missing from DOM, aborting render');
    return;
  }
  currentComplaintId = id;
  const st = STATUS_MAP[c.status] || STATUS_MAP.open;
  const emoji = CAT_EMOJI[c.category] || '📝';
  const catLabel = CAT_LABEL[c.category] || c.category;
  const date = new Date(c.created_at).toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const detailIsAdminInitiated = c.submitter_role === 'admin_request';
  document.getElementById('detailModalTitle').innerHTML = `${tablerIcon(emoji)} ${escapeAttr(c.title || 'Untitled Request')}${detailIsAdminInitiated ? '<span class="badge-admin-request">Admin Request</span>' : ''}`;
  document.getElementById('detailStatusBadge').className = `badge ${st.cls}`;
  document.getElementById('detailStatusBadge').textContent = st.label;
  const detailDisplayName = detailIsAdminInitiated
    ? (isAdmin ? (c.user_id === user.id ? 'You' : (c.submitter_name || 'Admin')) : 'Building Management')
    : isAdmin
      ? (c.user_id === user.id ? 'You' : (c.submitter_name || 'Unknown'))
      : (c.user_id === user.id ? 'You' : 'A Resident');
  document.getElementById('detailSubmitter').textContent = `${detailDisplayName} · ${catLabel} · ${date}`;
  document.getElementById('detailBody').innerHTML = window.sanitizeRichHtml ? window.sanitizeRichHtml(c.body || '—') : escapeAttr(c.body || '—');
  // The Open/In Progress/Resolved stepper is redundant with the card's own
  // status color (red/yellow/green) — Jacob asked to drop it from the detail
  // view. Kept the wrapper element + buildProgressBar() in place, just unused,
  // so this is a one-line revert if it's ever wanted back.
  document.getElementById('detailProgressWrap').innerHTML = '';
  document.getElementById('detailProgressWrap').style.display = 'none';
  await loadMessageThread(id, c);

  const replyWrap = document.getElementById('replyWrap');
  const statusSel = document.getElementById('adminStatusSelect');
  document.getElementById('adminResponse').value = '';
  if (role === 'admin') {
    replyWrap.style.display = 'block';
    replyWrap.style.background = 'transparent';
    document.getElementById('adminResponse').style.borderColor = '';
    document.getElementById('adminResponse').style.background = '#fff';
    document.getElementById('adminResponse').value = '';
    statusSel.style.display = 'block';
    statusSel.value = c.status;
    document.getElementById('deleteComplaintBtn').style.display = 'inline-flex';
    document.getElementById('editComplaintBtn').style.display = 'inline-flex';
    document.getElementById('replyAttachWrap').style.display = 'block';
    pendingReplyPhotos = [];
    document.getElementById('replyPhotoPreviewGrid').innerHTML = '';
  } else if (canSubmit.includes(role) && (
    c.user_id === user.id ||
    (detailIsAdminInitiated && myUnits.some(u => String(u.unit || '').trim().toUpperCase() === String(c.unit || '').trim().toUpperCase()))
  )) {
    // The second clause covers the actual resident of an admin-initiated thread —
    // c.user_id there is the admin's own id, not theirs, so they'd otherwise be
    // silently blocked from replying to a request sent to them.
    replyWrap.style.display = 'block';
    replyWrap.style.background = '';
    document.getElementById('adminResponse').style.borderColor = '';
    document.getElementById('adminResponse').style.background = '';
    statusSel.style.display = 'none';
    document.getElementById('deleteComplaintBtn').style.display = 'none';
    document.getElementById('editComplaintBtn').style.display = (!detailIsAdminInitiated && c.status !== 'resolved') ? 'inline-flex' : 'none';
    document.getElementById('replyAttachWrap').style.display = 'block';
    pendingReplyPhotos = [];
    document.getElementById('replyPhotoPreviewGrid').innerHTML = '';
  } else {
    replyWrap.style.display = 'none';
    document.getElementById('deleteComplaintBtn').style.display = 'none';
    document.getElementById('editComplaintBtn').style.display = 'none';
  }

  // Collapsed by default so the reply/attachments/status editor doesn't sit
  // open and distracting every time a request is viewed — just a single
  // "Write a reply" trigger. Re-collapses each time this detail is opened,
  // including right after a save (openDetail runs again post-save).
  if (replyWrap.style.display === 'block') {
    document.getElementById('replyEditorArea').style.display = 'none';
    const toggleBtn = document.getElementById('replyToggleBtn');
    toggleBtn.style.display = 'flex';
    toggleBtn.textContent = role === 'admin' ? '💬 Reply / Update Status' : '💬 Write a reply';
  }

  setTimeout(() => window._initQuillReply && window._initQuillReply(''), 50);
};

document.getElementById('saveAdminResponseBtn').addEventListener('click', async () => {
  const btn = document.getElementById('saveAdminResponseBtn');

  // Quill writes HTML into the hidden textarea. An untouched editor is not
  // actually an empty string — it can contain `<p><br></p>`. Detect real text
  // separately so a status-only save never creates a blank reply message.
  const rawResponse = document.getElementById('adminResponse').value || '';
  const response = rawResponse.trim();
  const responseProbe = document.createElement('div');
  responseProbe.innerHTML = response;
  const responseText = (responseProbe.textContent || responseProbe.innerText || '')
    .replace(/\u00a0/g, ' ')
    .trim();
  const hasResponse = responseText.length > 0;

  const status = document.getElementById('adminStatusSelect').value || null;
  const currentComplaint = allComplaints.find(x => x.id === currentComplaintId);
  const currentStatus = currentComplaint?.status || null;
  const statusChanged = role === 'admin' && !!status && status !== currentStatus;

  // Allow: reply, attachment-only reply, or an actual status change.
  // Do not save anything when the editor is visually blank and the status
  // has not changed.
  if (!hasResponse && pendingReplyPhotos.length === 0 && !statusChanged) {
    showToast('Please enter a reply, add an attachment, or change status', true);
    return;
  }

  if (btn.disabled) return;
  btn.disabled = true;
  const originalLabel = btn.textContent;
  btn.textContent = 'Saving…';
  let insertedMsg = null;
  let uploadedPaths = [];

  try {
    if (role === 'admin' && (statusChanged || hasResponse)) {
      const updateData = { updated_at: new Date().toISOString() };
      if (statusChanged) updateData.status = status;
      if (hasResponse) updateData.admin_response = response;

      const { data: updatedComplaint, error: complaintError } = await supabase.from('complaints')
        .update(updateData).eq('id', currentComplaintId).select('id').maybeSingle();
      if (complaintError) throw complaintError;
      if (!updatedComplaint) throw new Error('Request could not be updated.');
    }

    // Create a message only when there is real reply text or an attachment.
    // A status-only save must NOT create a complaint_messages row.
    if (hasResponse || pendingReplyPhotos.length > 0) {
      const { data: msg, error: messageError } = await supabase.from('complaint_messages').insert({
        complaint_id: currentComplaintId,
        user_id: user.id,
        sender_name: name,        sender_role: isUnitObserver ? 'owner' : role,
        message: hasResponse ? response : ''
      }).select('id').single();
      if (messageError) throw messageError;
      insertedMsg = msg;
    }

    if (pendingReplyPhotos.length > 0 && insertedMsg) {
      for (const f of pendingReplyPhotos) {
        const ext = f.name.split('.').pop();
        const path = `${currentComplaintId}/reply_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: uploadError } = await supabase.storage.from('complaint-images').upload(path, f, { upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
      }
      const { error: attachError } = await supabase.from('complaint_messages')
        .update({ attachments: uploadedPaths }).eq('id', insertedMsg.id).eq('user_id', user.id);
      if (attachError) throw attachError;
      const { error: photoFlagError } = await supabase.from('complaints')
        .update({ has_photos: true }).eq('id', currentComplaintId);
      if (photoFlagError) throw photoFlagError;
    }

    // Push notification only when an actual reply/attachment was added.
    // A status-only change should not generate a blank "New Reply" notification.
    if (hasResponse || pendingReplyPhotos.length > 0) {
      try {
        const c = allComplaints.find(x => x.id === currentComplaintId);
        const { data: { session: pushSession } } = await supabase.auth.getSession();
        if (pushSession?.access_token) {
          if (role === 'admin' && c?.user_id) {
            const pushMessage = hasResponse
              ? responseText.substring(0,80)
              : 'Management added an attachment to your request.';
            await fetch('/api/send-push', {
              method:'POST',
              headers:{'Content-Type':'application/json','Authorization':`Bearer ${pushSession.access_token}`},
              body:JSON.stringify({
                user_id:c.user_id,
                title:'📬 New Reply from Management',
                message:pushMessage,
                url:'/pages/complaints.html'
              })
            });
          } else if (role !== 'admin' && c?.user_id) {
            const pushMessage = hasResponse
              ? `${name}: ${responseText.substring(0,60)}`
              : `${name}: Added an attachment`;
            await fetch('/api/send-push', {
              method:'POST',
              headers:{'Content-Type':'application/json','Authorization':`Bearer ${pushSession.access_token}`},
              body:JSON.stringify({
                target_role:'admin',
                title:'📬 Resident Replied',
                message:pushMessage,
                url:'/pages/complaints.html'
              })
            });
          }
        }
      } catch(pushErr) {}
    }

    const hadReply = hasResponse || pendingReplyPhotos.length > 0;
    document.getElementById('adminResponse').value = '';
    pendingReplyPhotos = [];
    document.getElementById('replyPhotoPreviewGrid').innerHTML = '';
    await loadMessageThread(currentComplaintId);
    await loadComplaints();

    if (hadReply) {
      showToast('Reply sent ✓');
    } else {
      showToast('Status updated ✓');
    }
  } catch(e) {
    if (uploadedPaths.length) {
      try { await supabase.storage.from('complaint-images').remove(uploadedPaths); } catch(cleanupErr) {}
    }
    console.error('Failed to save reply/status:', e);
    showToast(e?.message || 'Failed to save', true);
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

// Reply toggle: the reply editor/attachments/status row starts collapsed
// behind this single button (see openDetail) and expands in place on click.
document.getElementById('replyToggleBtn').addEventListener('click', () => {
  document.getElementById('replyToggleBtn').style.display = 'none';
  document.getElementById('replyEditorArea').style.display = 'block';
  const quill = window._getQuill && window._getQuill('adminResponse');
  if (quill) quill.focus();
});

// Cancel: discard whatever was typed/attached/changed and collapse back to
// the toggle button. Re-running openDetail is the simplest correct reset —
// it already re-renders the status select, clears pendingReplyPhotos/preview,
// and re-collapses the editor, so there is no separate reset path to keep in sync.
document.getElementById('cancelReplyBtn').addEventListener('click', () => {
  if (currentComplaintId != null) window.openDetail(currentComplaintId);
});

// Reply attach buttons
document.getElementById('replyCameraBtn').addEventListener('click', () => document.getElementById('replyPhotoInputCamera').click());
document.getElementById('replyFileBtn').addEventListener('click', () => document.getElementById('replyPhotoInputFile').click());

function handleReplyFiles(files) {
  const grid = document.getElementById('replyPhotoPreviewGrid');
  Array.from(files).forEach(f => {
    pendingReplyPhotos.push(f);
    const idx = pendingReplyPhotos.length - 1;
    const item = document.createElement('div');
    item.className = 'photo-preview-item';
    if (f.type === 'application/pdf') {
      const pdfUrl = URL.createObjectURL(f);
      item.innerHTML = `<div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fef2f2;border-radius:7px;padding:4px;cursor:pointer" onclick="openPdfLightbox('${pdfUrl}')"><div style="font-size:24px">📄</div><div style="font-size:9px;color:#991b1b;word-break:break-all;text-align:center">${f.name}</div></div><div class="rm-photo" onclick="event.stopPropagation();removeReplyPhoto(${idx},this)">✕</div>`;
    } else {
      const url = URL.createObjectURL(f);
      item.innerHTML = `<img src="${url}" onclick="openLightbox('${url}')" style="cursor:pointer"><div class="rm-photo" onclick="event.stopPropagation();removeReplyPhoto(${idx},this)">✕</div>`;
    }
    grid.appendChild(item);
  });
}

window.removeReplyPhoto = (idx, el) => {
  pendingReplyPhotos[idx] = null;
  el.closest('.photo-preview-item').remove();
  pendingReplyPhotos = pendingReplyPhotos.filter(x => x !== null);
};

document.getElementById('replyPhotoInputCamera').addEventListener('change', e => { handleReplyFiles(e.target.files); e.target.value=''; });
document.getElementById('replyPhotoInputFile').addEventListener('change', e => { handleReplyFiles(e.target.files); e.target.value=''; });

document.getElementById('deleteComplaintBtn').addEventListener('click', async () => {
  if (!confirm('Delete this complaint?')) return;
  const btn = document.getElementById('deleteComplaintBtn');
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    const { data: files, error: listError } = await supabase.storage.from('complaint-images').list(currentComplaintId);
    if (listError) throw listError;
    if (files && files.length > 0) {
      const { error: removeError } = await supabase.storage.from('complaint-images').remove(files.map(f => `${currentComplaintId}/${f.name}`));
      if (removeError) throw removeError;
    }
    const { error: deleteError } = await supabase.from('complaints').delete().eq('id', currentComplaintId);
    if (deleteError) throw deleteError;
    closeInlineDetail();
    expandedComplaintId = null;
    await loadComplaints();
    showToast('Request deleted ✓');
  } catch(e) {
    console.error('Failed to delete request:', e);
    showToast(e?.message || 'Failed to delete', true);
  } finally {
    btn.disabled = false;
  }
});

window.openLightbox  = (url) => { document.getElementById('lightboxImg').src = url; document.getElementById('photoLightbox').classList.add('open'); };
window.closeLightbox = ()    => document.getElementById('photoLightbox').classList.remove('open');
let _pdfLightboxUrl = '';
window.openPdfLightbox = (url, name='') => {
  _pdfLightboxUrl = url;
  document.getElementById('pdfLightboxName').textContent = name;
  document.getElementById('pdfLightboxFrame').src = url;
  document.getElementById('pdfLightbox').classList.add('open');
  document.getElementById('pdfLightbox').focus();
};
window.closePdfLightbox = () => {
  document.getElementById('pdfLightbox').classList.remove('open');
  document.getElementById('pdfLightboxFrame').src = '';
};
window.printPdfLightbox = () => {
  if (!_pdfLightboxUrl) return;
  const w = window.open(_pdfLightboxUrl, '_blank');
  if (w) w.onload = () => { w.focus(); w.print(); };
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closePdfLightbox();
});

// Backdrop click to close — with unsaved content warning
function handleBackdropClick(e, modalId, checkFn) {
  if (e.target.id !== modalId) return;
  if (checkFn()) {
    if (!confirm('You have unsaved content. Close anyway?')) return;
  }
  closeModal(modalId);
}

document.getElementById('detailModal').addEventListener('click', (e) => {
  handleBackdropClick(e, 'detailModal', () => {
    const v = (document.getElementById('adminResponse').value || '').trim();
    return v.length > 0;
  });
});

document.getElementById('complaintModal').addEventListener('click', (e) => {
  handleBackdropClick(e, 'complaintModal', () => {
    const t = (document.getElementById('complaintTitle').value || '').trim();
    const b = (document.getElementById('complaintBody').value || '').trim();
    return t.length > 0 || b.length > 0;
  });
});

document.getElementById('editMsgModal').addEventListener('click', (e) => {
  handleBackdropClick(e, 'editMsgModal', () => {
    return (document.getElementById('editMsgText').value || '').trim().length > 0;
  });
});

window.openEditComplaint = () => {
  const c = allComplaints.find(x => x.id === currentComplaintId);
  if (!c) return;  if (role !== 'admin' && c.user_id !== user.id) return;
  document.getElementById('complaintModalTitle').textContent = 'Edit Request';
  document.getElementById('complaintEditId').value = c.id;
  document.getElementById('complaintEditBatchId').value = '';
  document.getElementById('complaintCategory').value = c.category || 'other';
  document.getElementById('complaintTitle').value = c.title || '';
  document.getElementById('complaintBody').value = c.body || '';
  document.getElementById('photoPreviewGrid').innerHTML = '';
  pendingPhotos = [];
  document.getElementById('unitAutoBox').style.display = 'none';
  document.getElementById('unitRadioBox').style.display = 'none';
  document.getElementById('adminUnitPickerBox').style.display = 'none';
  adminTargetUnits = [];
  closeInlineDetail();
  expandedComplaintId = null;
  document.getElementById('complaintModal').classList.add('open');
  setTimeout(() => window._initQuillBody && window._initQuillBody(document.getElementById('complaintBody').value), 50);
};

// Load user's units from occupants table
async function loadMyUnits() {
  try {
    const { data, error } = await supabase
      .from('occupants')
      .select('*');

    if (error) throw error;

    if (isUnitObserver) {
      // Keep the assigned-unit row, and also include any other unit this
      // person is actually linked to by email (e.g. owns 4C and is also the
      // registered Owner of 2F) — same email matching used for Owner/Tenant.
      const userEmail = user.email.toLowerCase();
      myUnits = (data || []).filter(occ => {
        const unitMatch = String(occ.unit || '').trim().toUpperCase() === assignedUnit;
        const primaryEmails = (occ.primary_email || '').split(/[,;]/).map(e => e.trim().toLowerCase());
        const businessEmails = (occ.business_email || '').split(/[,;]/).map(e => e.trim().toLowerCase());
        const emailMatch = primaryEmails.includes(userEmail) || businessEmails.includes(userEmail);
        return unitMatch || emailMatch;
      });
    } else {
      const userEmail = user.email.toLowerCase();
      myUnits = (data || []).filter(occ => {
        const primaryEmails = (occ.primary_email || '').split(/[,;]/).map(e => e.trim().toLowerCase());
        const businessEmails = (occ.business_email || '').split(/[,;]/).map(e => e.trim().toLowerCase());
        return primaryEmails.includes(userEmail) || businessEmails.includes(userEmail);
      });
    }
  } catch (e) {
    console.error('Failed to load units:', e);
    myUnits = [];
  }
}

// Render unit selection UI
function renderUnitSelection() {
  const autoBox = document.getElementById('unitAutoBox');
  const radioBox = document.getElementById('unitRadioBox');

  autoBox.style.display = 'none';
  radioBox.style.display = 'none';

  if (myUnits.length === 1) {
    // Single unit - auto select
    selectedUnit = myUnits[0];
    document.getElementById('unitAutoUnit').textContent = `Unit ${selectedUnit.unit}`;
    document.getElementById('unitAutoDetail').textContent = `${selectedUnit.level}, ${selectedUnit.suite}${selectedUnit.business_name ? ' — ' + selectedUnit.business_name : ''}`;
    autoBox.style.display = 'block';
  } else if (myUnits.length > 1) {
    // Multiple units - show radio selection
    const list = document.getElementById('unitRadioList');
    list.innerHTML = myUnits.map((u, idx) => `
      <label class="unit-radio-item" data-idx="${idx}">
        <input type="radio" name="unitRadio" value="${idx}" ${idx === 0 ? 'checked' : ''}>
        <div class="unit-radio-info">
          <div class="unit-radio-unit">Unit ${u.unit}</div>
          <div class="unit-radio-detail">${u.level}, ${u.suite}${u.business_name ? ' — ' + u.business_name : ''}</div>
        </div>
      </label>
    `).join('');

    selectedUnit = myUnits[0];

    document.querySelectorAll('input[name="unitRadio"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        const idx = parseInt(e.target.value);
        selectedUnit = myUnits[idx];
        document.querySelectorAll('.unit-radio-item').forEach(item => item.classList.remove('selected'));
        e.target.closest('.unit-radio-item').classList.add('selected');
      });
    });

    document.querySelector('.unit-radio-item').classList.add('selected');
    radioBox.style.display = 'block';
  } else {
    // No units
    selectedUnit = null;
  }
}

if (canSubmit.includes(role)) await loadMyUnits();
// Admin needs the occupant directory up front (not just when the New Request
// modal opens) so the "Sent by Me" batch cards can show who a unit actually
// belongs to, not just its bare code.
if (isAdmin && !adminUnitsLoaded) await loadAllUnitsForAdmin();
await loadComplaints();

supabase.channel('complaints-realtime')
  .on('postgres_changes', {event: '*', schema: 'public', table: 'complaints'}, async (payload) => {
    // A new complaint may create NEW for Admin. A status/title/body/admin_response
    // update must NOT create NEW or REPLY because no message was added.
    await loadComplaints({ refreshUnread: payload?.eventType === 'INSERT' });
  })
  .on('postgres_changes', {event: '*', schema: 'public', table: 'complaint_messages'}, async (payload) => {
    const complaintId = payload?.new?.complaint_id || payload?.old?.complaint_id || null;
    if (complaintId && String(currentComplaintId) === String(complaintId)) {
      await loadMessageThread(complaintId);
    }
    if (complaintId) {
      await refreshUnreadForComplaint(complaintId);
    }
  })
  .subscribe();
