
import { initLayout } from '/js/layout.js';
const ctx = await initLayout();
if (!ctx) throw new Error('Layout init failed');
const { supabase, user, role } = ctx;
// CCTV: lets the live-view script fetch a fresh login token (auto-refreshed by supabase-js).
window.__bmsGetToken = async () => { try { const { data } = await supabase.auth.getSession(); return (data && data.session) ? data.session.access_token : null; } catch (e) { return null; } };

if (role !== 'admin') { window.location.href = '/pages/announcement.html'; }

// ─── AC CONTROL: copy ID/PW (value is fetched on click from a server function, admin only) ───
async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e2) { return false; }
  }
}
window.copyAcCredential = async function (btn, field) {
  if (btn.dataset.busy) return;
  btn.dataset.busy = '1';
  const label = field === 'id' ? '📋 ID' : '📋 PW';
  let ok = false;
  try {
    const { data, error } = await supabase.functions.invoke('get-ac-credential', { body: { field } });
    if (!error && data && typeof data.value === 'string' && data.value) {
      ok = await copyTextToClipboard(data.value);
    }
  } catch (e) { ok = false; }
  btn.textContent = ok ? '✓ Copied' : '✗ Failed';
  if (!ok && typeof showToast === 'function') showToast('Could not copy. Please try again.', true);
  setTimeout(() => { btn.textContent = label; delete btn.dataset.busy; }, 1500);
};

// ─── HELPERS ─────────────────────────────────────────────────
function formatSize(bytes) {
  if (bytes === 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return (bytes / 1024).toFixed(1) + ' KB';
  if (mb < 1024) return mb.toFixed(2) + ' MB';
  return (mb / 1024).toFixed(2) + ' GB';
}
function getFilename(path) {
  if (!path || typeof path !== 'string') return path;
  return path.split('/').pop();
}
function setStatus(id, text, type = 'ready') {
  const box = document.getElementById(id);
  if (!box) return;
  box.textContent = text;
  box.className = 'status-box ' + type;
}

// ─── 2. DB SUMMARY ───────────────────────────────────────────
const DB_TABLES = [
  { key: 'quotes', label: 'Quotes' },
  { key: 'complaints', label: 'Complaints' },
  { key: 'parking_reports', label: 'Parking Reports' },
  { key: 'hvac_requests', label: 'HVAC Requests' },
  { key: 'occupants', label: 'Occupants' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'audit_logs', label: 'Audit Logs' },
  { key: 'profiles', label: 'Profiles' },
];

async function loadDbSummary() {
  const el = document.getElementById('dbSummaryContent');
  el.innerHTML = '<div style="color:var(--muted);font-size:14px">Loading...</div>';

  const counts = [];
  for (const t of DB_TABLES) {
    try {
      const { count, error } = await supabase.from(t.key).select('*', { count: 'exact', head: true });
      counts.push({ label: t.label, count: error ? '—' : (count ?? 0) });
    } catch {
      counts.push({ label: t.label, count: '—' });
    }
  }

  const maxCount = Math.max(...counts.map(c => typeof c.count === 'number' ? c.count : 0));

  el.innerHTML = `
    <table class="db-table">
      <thead><tr><th>Table</th><th></th><th style="text-align:right">Records</th></tr></thead>
      <tbody>
        ${counts.map(c => {
          const pct = maxCount > 0 && typeof c.count === 'number' ? Math.round((c.count / maxCount) * 100) : 0;
          return `<tr>
            <td class="tbl-name" style="width:140px">${c.label}</td>
            <td style="padding:9px 12px">
              <div class="db-bar-wrap" style="width:100%;min-width:60px">
                <div class="db-bar" style="width:${pct}%"></div>
              </div>
            </td>
            <td class="tbl-count">${typeof c.count === 'number' ? c.count.toLocaleString() : c.count}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}
document.getElementById('dbRefreshBtn')?.addEventListener('click', loadDbSummary);

// ─── 4. STORAGE PER BUCKET ───────────────────────────────────
const BUCKETS = ['quotes', 'parking-images', 'complaint-images', 'announcements', 'scm-documents', 'building-documents', 'service-reports'];

async function listAllFiles(bucket, prefix, depth = 0) {
  if (depth > 20) throw new Error('Storage folder depth exceeded safety limit');
  const results = [];
  let offset = 0;
  const limit = 1000;
  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix || '', {
      limit, offset, sortBy: { column: 'name', order: 'asc' }
    });
    if (error) throw new Error('Could not list ' + bucket + '/' + (prefix || '') + ': ' + error.message);
    const items = Array.isArray(data) ? data : [];
    for (const item of items) {
      const isFile = !!item.id && !!item.metadata &&
        Object.prototype.hasOwnProperty.call(item.metadata, 'size');
      if (isFile) {
        const fullPath = prefix ? prefix + '/' + item.name : item.name;
        results.push({ ...item, _path: fullPath });
      } else {
        if (!item.name) throw new Error('Storage returned an unrecognised folder entry in ' + bucket);
        const subPath = prefix ? prefix + '/' + item.name : item.name;
        const nested = await listAllFiles(bucket, subPath, depth + 1);
        results.push(...nested);
      }
    }
    if (items.length < limit) break;
    offset += limit;
  }
  return results;
}

const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // Supabase Free plan: 1 GB.

function renderStorageQuotaSummary(usedBytes, failedBuckets) {
  const usagePercent = (usedBytes / STORAGE_QUOTA_BYTES) * 100;
  const remainingBytes = Math.max(0, STORAGE_QUOTA_BYTES - usedBytes);
  const isComplete = failedBuckets === 0;
  const status = !isComplete
    ? { label: '확인 필요', tone: 'unknown' }
    : usagePercent >= 90
      ? { label: '용량 경고', tone: 'danger' }
      : usagePercent >= 70
        ? { label: '사용량 주의', tone: 'warning' }
        : { label: '정상', tone: 'normal' };
  const shownPercent = isComplete ? usagePercent.toFixed(1) + '%' : '—';
  const progressPercent = isComplete ? Math.min(100, Math.max(0, usagePercent)) : 0;
  const usedLabel = formatSize(usedBytes);
  const remainingLabel = isComplete ? formatSize(remainingBytes) : '확인 불가';

  return `
    <div class="storage-capacity storage-capacity-${status.tone}">
      <div class="storage-capacity-head">
        <div class="storage-capacity-title">STORAGE CAPACITY</div>
        <span class="storage-capacity-status">${status.label}</span>
      </div>
      <div class="storage-capacity-stats">
        <div class="storage-capacity-stat">
          <span>사용량</span>
          <strong>${usedLabel}</strong>
        </div>
        <div class="storage-capacity-stat">
          <span>전체 용량</span>
          <strong>${formatSize(STORAGE_QUOTA_BYTES)}</strong>
        </div>
        <div class="storage-capacity-stat">
          <span>남은 용량</span>
          <strong>${remainingLabel}</strong>
        </div>
        <div class="storage-capacity-stat">
          <span>사용률</span>
          <strong>${shownPercent}</strong>
        </div>
      </div>
      <div class="storage-capacity-track" role="progressbar"
        aria-label="Storage quota usage"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="${isComplete ? Math.min(100, Math.max(0, usagePercent)).toFixed(1) : 0}">
        <div class="storage-capacity-fill" style="width:${progressPercent.toFixed(2)}%"></div>
      </div>
      <div class="storage-capacity-note">${isComplete
        ? 'Supabase Free 요금제 기본 Storage 한도 · 70%부터 주의 · 90%부터 경고'
        : '일부 버킷을 읽지 못했습니다. 전체 사용량과 사용률은 모든 버킷 검사에 성공해야 정확합니다.'}</div>
    </div>
  `;
}

async function loadStorageBuckets() {
  const el = document.getElementById('storageBucketsContent');
  if (!el) return;
  el.innerHTML = '<div style="color:var(--muted);font-size:14px">Loading...</div>';

  let grandFiles = 0, grandBytes = 0;
  const bucketData = [];

  for (const b of BUCKETS) {
    try {
      const files = await listAllFiles(b, '');
      const totalBytes = files.reduce((s, f) => s + (f.metadata?.size || 0), 0);
      grandFiles += files.length;
      grandBytes += totalBytes;
      bucketData.push({ name: b, files: files.length, bytes: totalBytes });
    } catch {
      bucketData.push({ name: b, files: '—', bytes: 0 });
    }
  }

  const failedBuckets = bucketData.filter(b => b.files === '—').length;
  window.__storageSummary = { files: grandFiles, bytes: grandBytes, failed: failedBuckets, at: new Date() };
  if (typeof checkStorageTile === 'function') checkStorageTile();
  el.innerHTML = `
    ${renderStorageQuotaSummary(grandBytes, failedBuckets)}
    <div class="storage-bucket-list">
      ${bucketData.map(b => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px dashed var(--border);font-size:14px">
          <div>
            <div style="font-weight:600;color:var(--text)">📦 ${b.name}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px">${typeof b.files === 'number' ? b.files.toLocaleString() + ' files' : '—'}</div>
          </div>
          <span style="font-weight:700;color:var(--text);font-family:monospace">${typeof b.files === 'number' ? formatSize(b.bytes) : '—'}</span>
        </div>
      `).join('')}
      <div style="display:flex;justify-content:space-between;padding-top:8px;margin-top:6px;border-top:1px solid var(--border);font-size:14px">
        <span style="color:var(--muted);font-weight:600">Total · ${grandFiles.toLocaleString()} files</span>
        <span style="color:var(--text);font-weight:700;font-family:monospace">${formatSize(grandBytes)}</span>
      </div>
    </div>
  `;
}
document.getElementById('storageRefreshBtn')?.addEventListener('click', loadStorageBuckets);

// ─── 5. ORPHAN FILES ─────────────────────────────────────────
const QUOTE_FILE_GRACE_MS = 24 * 60 * 60 * 1000;
let orphanPaths = [];

function normalizeQuoteFilePath(rawPath) {
  if (typeof rawPath !== 'string') return '';
  let path = rawPath.trim().replace(/^\/+/, '');
  if (!path) return '';
  const storageMarkers = [
    '/storage/v1/object/sign/quotes/',
    '/storage/v1/object/public/quotes/',
    '/storage/v1/object/authenticated/quotes/',
    '/storage/v1/object/quotes/'
  ];
  for (const marker of storageMarkers) {
    const at = path.indexOf(marker);
    if (at >= 0) { path = path.slice(at + marker.length); break; }
  }
  if (path.startsWith('quotes/')) path = path.slice('quotes/'.length);
  return path.replace(/^\/+/, '');
}

function parseQuoteComment(value) {
  if (!value) return {};
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch (e) { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function getQuoteFilePaths(commentValue) {
  const parsed = parseQuoteComment(commentValue);
  const files = Array.isArray(parsed.files) ? parsed.files : [];
  const paths = [];
  files.forEach(file => {
    const raw = typeof file === 'string' ? file : (file && typeof file.path === 'string' ? file.path : '');
    const path = normalizeQuoteFilePath(raw);
    if (path) paths.push(path);
  });
  return [...new Set(paths)];
}

async function loadAllQuoteRowsForCleanup() {
  const columns = 'id,project_id,project,project_title,vendor,status,work_status,completion_date,archived,comment';
  const rows = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from('quotes')
      .select(columns)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error('Could not read quote records: ' + error.message);
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function loadAllTableRowsForCleanup(table, columns) {
  const rows = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from(table)
      .select(columns)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error('Could not read ' + table + ': ' + error.message);
    const batch = Array.isArray(data) ? data : [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function loadRowsByValuesForCleanup(table, column, values, columns) {
  if (!values.length) return [];
  const rows = [];
  const batchSize = 100;
  const pageSize = 500;
  for (let start = 0; start < values.length; start += batchSize) {
    const valuesBatch = values.slice(start, start + batchSize);
    let offset = 0;
    while (true) {
      const { data, error } = await supabase.from(table)
        .select(columns)
        .in(column, valuesBatch)
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw new Error('Could not read ' + table + ' references: ' + error.message);
      const batch = Array.isArray(data) ? data : [];
      rows.push(...batch);
      if (batch.length < pageSize) break;
      offset += pageSize;
    }
  }
  return rows;
}

function quoteProjectKey(quote) {
  return String((quote && quote.project_id) || (quote && quote.id) || '');
}

function makeQuoteProjectGroups(quotes) {
  const map = new Map();
  quotes.forEach(quote => {
    const key = quoteProjectKey(quote);
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(quote);
  });
  return [...map.entries()].map(entry => ({ projectId: entry[0], quotes: entry[1] }));
}

function isJunkQuoteRow(quote) {
  const status = String(quote.status || '').toLowerCase();
  // On Hold and archived records are never cleanup candidates.
  if (status === 'onhold' || status === 'hold' || quote.archived === true) return false;
  return ['declined', 'expired', 'removed'].includes(status) &&
    (quote.work_status === null || quote.work_status === undefined || quote.work_status === '') &&
    !quote.completion_date;
}

function isClosedProjectQuote(quote) {
  const status = String(quote.status || '').toLowerCase();
  const workStatus = String(quote.work_status || '').toLowerCase();
  const hasCompletionDate = !!quote.completion_date;
  // On Hold and archived records are retained by every cleanup tool.
  if (status === 'onhold' || status === 'hold' || quote.archived === true) return false;
  if (status === 'approved') return workStatus === 'completed' && hasCompletionDate;
  if (['declined', 'expired', 'removed', 'archived'].includes(status)) {
    if (workStatus === 'in_progress') return false;
    if (workStatus === 'completed') return hasCompletionDate;
    return !workStatus && !hasCompletionDate;
  }
  return false;
}

function quoteDisplayName(group) {
  const q = (group.quotes || [])[0] || {};
  return q.project_title || q.project || ('Project ' + group.projectId);
}

async function analyzeQuoteOrphans() {
  const [quotes, files] = await Promise.all([
    loadAllQuoteRowsForCleanup(),
    listAllFiles('quotes', '')
  ]);
  const referencedPaths = new Set();
  quotes.forEach(q => getQuoteFilePaths(q.comment).forEach(path => referencedPaths.add(path)));
  const fileByPath = new Map(files.map(file => [file._path || file.name, file]));
  const missingReferences = [...referencedPaths].filter(path => !fileByPath.has(path));
  const quoteById = new Map(quotes.map(q => [String(q.id), q]));
  const closedProjectById = new Map(
    makeQuoteProjectGroups(quotes).map(group => [
      group.projectId,
      group.quotes.length > 0 && group.quotes.every(isClosedProjectQuote)
    ])
  );
  const now = Date.now();
  const candidates = [];
  const recentProtected = [];
  const unknownDateProtected = [];
  const activeProjectProtected = [];
  files.forEach(file => {
    const path = file._path || file.name;
    if (!path || referencedPaths.has(path)) return;
    const folderId = path.split('/')[0];
    const ownerQuote = quoteById.get(folderId) || null;
    const protectedFile = reason => ({
      ...file,
      path,
      quote: ownerQuote,
      protectedReason: reason
    });
    if (ownerQuote && closedProjectById.get(quoteProjectKey(ownerQuote)) !== true) {
      activeProjectProtected.push(protectedFile('진행 중이거나 보류 중인 견적이 있어 삭제가 차단되었습니다.'));
      return;
    }
    const rawDate = file.created_at || file.updated_at;
    const timestamp = rawDate ? new Date(rawDate).getTime() : NaN;
    if (!Number.isFinite(timestamp)) {
      unknownDateProtected.push(protectedFile('업로드 날짜를 확인할 수 없어 삭제가 차단되었습니다.'));
      return;
    }
    if (now - timestamp < QUOTE_FILE_GRACE_MS) {
      recentProtected.push(protectedFile('업로드 후 24시간이 지나지 않아 삭제가 차단되었습니다.'));
      return;
    }
    candidates.push({
      path,
      size: Number(file.metadata && file.metadata.size) || 0,
      created_at: rawDate,
      quote: ownerQuote
    });
  });
  candidates.sort((a, b) => a.path.localeCompare(b.path));
  return {
    candidates,
    recentProtected,
    unknownDateProtected,
    activeProjectProtected,
    missingReferences,
    totalFiles: files.length,
    referencedCount: referencedPaths.size
  };
}


const CLEANUP_QUOTE_STATUS_LABELS = {
  approved: '승인됨', declined: '거절됨', expired: '만료됨',
  removed: '삭제 처리됨', archived: '보관됨', onhold: '보류 중', hold: '보류 중'
};
const CLEANUP_WORK_STATUS_LABELS = {
  completed: '작업 완료', in_progress: '작업 진행 중',
  pending: '대기 중', on_hold: '보류 중', cancelled: '취소됨'
};
function cleanupDisplayStatus(value, labels) {
  if (!value) return '기록 없음';
  const key = String(value).toLowerCase();
  return labels[key] || String(value).replace(/_/g, ' ');
}

function getOrphanCounts(analysis) {
  const eligible = analysis.candidates.length;
  const active = analysis.activeProjectProtected.length;
  const recent = analysis.recentProtected.length;
  const unknownDate = analysis.unknownDateProtected.length;
  const protectedCount = active + recent + unknownDate;
  return { eligible, protectedCount, total: eligible + protectedCount, active, recent, unknownDate };
}

function formatOrphanSummary(analysis) {
  const counts = getOrphanCounts(analysis);
  const reasons = [];
  if (counts.active) reasons.push(counts.active + '개: 진행 중 또는 보류 프로젝트 소속');
  if (counts.recent) reasons.push(counts.recent + '개: 업로드 후 24시간 미경과');
  if (counts.unknownDate) reasons.push(counts.unknownDate + '개: 업로드 날짜 확인 불가');
  let message = '전체 미참조 파일 ' + counts.total + '개 · 자동 검사 통과 ' +
    counts.eligible + '개(삭제 전 확인 필요) · 보호 중 ' + counts.protectedCount + '개';
  if (reasons.length) message += ' (' + reasons.join('; ') + ')';
  if (analysis.missingReferences.length) {
    message += ' · 경고: Storage에 없는 DB 파일 참조 ' + analysis.missingReferences.length + '개';
  }
  return message;
}

function renderOrphanPreview(analysis) {
  const list = document.getElementById('orphanList');
  list.replaceChildren();

  const addSectionHeading = (text, tone) => {
    const heading = document.createElement('div');
    heading.className = 'cleanup-list-heading ' + tone;
    heading.textContent = text;
    list.appendChild(heading);
  };

  if (analysis.candidates.length) {
    addSectionHeading('개별 정리 조건을 통과한 파일 (' + analysis.candidates.length + '개)', 'cleanup-heading-success');
    analysis.candidates.forEach(file => {
      const row = document.createElement('div');
      row.className = 'orphan-file cleanup-orphan-candidate';

      const content = document.createElement('div');
      content.className = 'orphan-content';

      const heading = document.createElement('div');
      heading.className = 'orphan-heading';
      const path = document.createElement('div');
      path.className = 'orphan-path';
      path.textContent = getFilename(file.path);
      path.title = file.path;

      const badge = document.createElement('span');
      badge.className = 'cleanup-badge cleanup-badge-success';
      badge.textContent = '시스템 조건 통과';

      heading.append(path, badge);

      const q = file.quote || {};
      const hasQuote = !!file.quote;
      const label = q.project_title || q.project || q.vendor || '연결된 견적 기록 없음';

      const meta = document.createElement('div');
      meta.className = 'orphan-meta';
      meta.textContent = formatSize(file.size) + ' · ' + label;

      const details = document.createElement('div');
      details.className = 'orphan-record-details';
      const fields = [
        ['견적 상태', hasQuote ? cleanupDisplayStatus(q.status, CLEANUP_QUOTE_STATUS_LABELS) : '연결된 견적 없음'],
        ['작업 상태', hasQuote ? cleanupDisplayStatus(q.work_status, CLEANUP_WORK_STATUS_LABELS) : '해당 없음'],
        ['완료일', hasQuote ? (q.completion_date || '기록 없음') : '해당 없음']
      ];
      fields.forEach(([labelText, valueText]) => {
        const item = document.createElement('span');
        item.className = 'orphan-record-detail';
        const labelEl = document.createElement('strong');
        labelEl.textContent = labelText + ': ';
        const valueEl = document.createElement('span');
        valueEl.textContent = String(valueText);
        item.append(labelEl, valueEl);
        details.appendChild(item);
      });

      const caution = document.createElement('div');
      caution.className = 'cleanup-inline-note cleanup-inline-note-warning';
      caution.textContent = hasQuote
        ? '자동 검사 조건은 통과했습니다. 삭제 전 실제 업무에 필요한 사진·견적 자료인지 확인하세요.'
        : '연결된 견적을 찾지 못한 파일입니다. 파일의 용도를 확인한 뒤 삭제하세요.';

      content.append(heading, meta, details, caution);

      const actions = document.createElement('div');
      actions.className = 'orphan-actions';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'cleanup-delete-btn';
      deleteButton.textContent = '이 파일 삭제';
      deleteButton.addEventListener('click', () => deleteSingleOrphan(file.path, deleteButton));
      actions.appendChild(deleteButton);

      row.append(content, actions);
      list.appendChild(row);
    });
  }

  const protectedFiles = [
    ...analysis.activeProjectProtected,
    ...analysis.recentProtected,
    ...analysis.unknownDateProtected
  ];
  if (protectedFiles.length) {
    addSectionHeading('삭제가 차단된 파일 (' + protectedFiles.length + '개)', 'cleanup-heading-danger');
    protectedFiles.forEach(file => {
      const row = document.createElement('div');
      row.className = 'orphan-file cleanup-orphan-protected';

      const content = document.createElement('div');
      content.className = 'orphan-content';

      const heading = document.createElement('div');
      heading.className = 'orphan-heading';
      const path = document.createElement('div');
      path.className = 'orphan-path';
      path.textContent = getFilename(file.path);
      path.title = file.path;

      const badge = document.createElement('span');
      badge.className = 'cleanup-badge cleanup-badge-danger';
      badge.textContent = '삭제 차단 · 보호 중';
      heading.append(path, badge);

      const q = file.quote || {};
      const label = q.project_title || q.project || q.vendor || '연결된 견적 기록 없음';
      const meta = document.createElement('div');
      meta.className = 'orphan-meta';
      meta.textContent = formatSize(Number(file.metadata && file.metadata.size) || 0) + ' · ' + label;

      const reason = document.createElement('div');
      reason.className = 'cleanup-inline-note cleanup-inline-note-danger';
      reason.textContent = file.protectedReason || '시스템 보호 조건에 해당합니다.';

      content.append(heading, meta, reason);
      row.appendChild(content);
      // Deliberately no delete button for protected files.
      list.appendChild(row);
    });
  }

  if (!analysis.candidates.length && !protectedFiles.length) {
    const empty = document.createElement('div');
    empty.className = 'preview-empty';
    empty.textContent = '미참조 파일이 없습니다.';
    list.appendChild(empty);
  }
}
async function scanOrphans() {
  const btn = document.getElementById('orphanScanBtn');
  btn.disabled = true;
  btn.textContent = '검사 중…';
  setStatus('orphanStatus', '견적 첨부 파일과 DB 참조를 확인하고 있습니다…', 'loading');
  document.getElementById('orphanList').replaceChildren();
  document.getElementById('orphanCount').textContent = '—';
  orphanPaths = [];
  try {
    const analysis = await analyzeQuoteOrphans();
    orphanPaths = analysis.candidates.map(file => file.path);
    const counts = getOrphanCounts(analysis);
    document.getElementById('orphanCount').textContent = String(counts.total);
    renderOrphanPreview(analysis);
    const message = formatOrphanSummary(analysis);
    if (orphanPaths.length) {
      setStatus('orphanStatus', message, 'warning');
    } else {
      setStatus('orphanStatus', '삭제 조건을 통과한 파일이 없습니다. ' + message,
        analysis.missingReferences.length ? 'warning' : 'success');
    }
  } catch (e) {
    orphanPaths = [];
    document.getElementById('orphanCount').textContent = '—';
    setStatus('orphanStatus', '검사 실패 — 파일을 삭제할 수 없습니다: ' + e.message, 'error');
    showToast('파일 검사에 실패했습니다. 삭제된 파일은 없습니다.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = '파일 검사';
  }
}

async function deleteSingleOrphan(path, button) {
  if (!path || !orphanPaths.includes(path)) return;
  const filename = getFilename(path);
  if (!confirm(
    '다음 파일 1개만 영구 삭제합니다.\n\n' + filename +
    '\n\n삭제 대상: Storage 파일 1개\n유지 대상: 견적 DB 기록\n\n이 파일이 업무상 더 이상 필요하지 않은지 확인하셨습니까? 이 작업은 되돌릴 수 없습니다.'
  )) return;

  button.disabled = true;
  button.textContent = '삭제 확인 중…';
  try {
    const fresh = await analyzeQuoteOrphans();
    const stillEligible = fresh.candidates.some(file => file.path === path);
    if (!stillEligible) {
      await scanOrphans();
      setStatus('orphanStatus', '파일 상태가 변경되어 삭제하지 않았습니다. 최신 검사 결과를 확인하세요.', 'warning');
      return;
    }

    const { data: removed, error } = await supabase.storage.from('quotes').remove([path]);
    if (error) throw new Error(error.message);
    if (!Array.isArray(removed) || removed.length !== 1) {
      throw new Error('Storage에서 파일 1개의 삭제를 확인하지 못했습니다.');
    }

    const after = await analyzeQuoteOrphans();
    orphanPaths = after.candidates.map(file => file.path);
    document.getElementById('orphanCount').textContent = String(getOrphanCounts(after).total);
    renderOrphanPreview(after);
    setStatus('orphanStatus', filename + ' 파일 1개를 삭제했습니다. ' + formatOrphanSummary(after),
      after.missingReferences.length ? 'warning' : 'success');
    showToast('파일 1개를 삭제했습니다.');
    await loadStorageBuckets();
  } catch (e) {
    setStatus('orphanStatus', '파일 삭제 중단: ' + e.message, 'error');
    showToast('파일을 삭제하지 못했습니다.', true);
    try { await scanOrphans(); } catch (scanError) { console.error(scanError); }
  } finally {
    button.disabled = false;
    button.textContent = '이 파일 삭제';
  }
}
document.getElementById('orphanScanBtn').addEventListener('click', scanOrphans);

// ─── 7. JUNK PROJECTS & FILES CLEANUP ───────────────────────
let junkAnalysis = null;

function setJunkStatus(text, type = 'ready') {
  const box = document.getElementById('statusBox');
  if (!box) return;
  box.textContent = text;
  box.className = 'status-box ' + type;
}

async function analyzeJunkProjects() {
  const quotes = await loadAllQuoteRowsForCleanup();
  const groups = makeQuoteProjectGroups(quotes);
  const junkGroups = groups.filter(group => group.quotes.length && group.quotes.every(isJunkQuoteRow));
  const partialGroups = groups.filter(group =>
    group.quotes.some(isJunkQuoteRow) && !group.quotes.every(isJunkQuoteRow)
  );

  // Show projects that were previously omitted: they contain no Junk quote,
  // but at least one quote is still active, on hold, or otherwise not closed.
  // These groups are display-only and never enter the deletion candidate set.
  const ongoingGroups = groups.filter(group =>
    !group.quotes.some(isJunkQuoteRow) &&
    group.quotes.some(quote => !isClosedProjectQuote(quote))
  );

  if (!junkGroups.length) {
    return {
      allQuotes: quotes, candidates: [], deletableGroups: [], protectedGroups: [],
      partialGroups, ongoingGroups, files: [], votes: [], comments: [], legacyComments: []
    };
  }

  const projectIds = junkGroups.map(group => group.projectId);
  const [votes, comments, legacyComments, storageFiles] = await Promise.all([
    loadAllTableRowsForCleanup('votes', 'id,project_id,quote_id,selected_quote_id'),
    loadRowsByValuesForCleanup('project_comments', 'project_id', projectIds, 'id,project_id'),
    loadRowsByValuesForCleanup('quote_comments', 'project_id', projectIds, 'id,project_id'),
    listAllFiles('quotes', '')
  ]);

  const referenceOwners = new Map();
  quotes.forEach(q => {
    getQuoteFilePaths(q.comment).forEach(path => {
      if (!referenceOwners.has(path)) referenceOwners.set(path, new Set());
      referenceOwners.get(path).add(String(q.id));
    });
  });
  const quoteById = new Map(quotes.map(q => [String(q.id), q]));
  const fileByPath = new Map(storageFiles.map(file => [file._path || file.name, file]));
  const candidates = [];
  const protectedGroups = [];

  junkGroups.forEach(group => {
    const quoteIds = new Set(group.quotes.map(q => String(q.id)));
    const pathSet = new Set();
    storageFiles.forEach(file => {
      const path = file._path || file.name;
      if (quoteIds.has(path.split('/')[0])) pathSet.add(path);
    });
    group.quotes.forEach(q => getQuoteFilePaths(q.comment).forEach(path => {
      if (fileByPath.has(path)) pathSet.add(path);
    }));

    const filePaths = [];
    const sharedFilePaths = [];
    pathSet.forEach(path => {
      const ownerFolderId = path.split('/')[0];
      const folderQuote = quoteById.get(ownerFolderId);
      const owners = referenceOwners.get(path) || new Set();
      const referencedByOtherQuote = [...owners].some(id => !quoteIds.has(id));
      const storedUnderOtherQuote = !!folderQuote && !quoteIds.has(ownerFolderId);
      if (referencedByOtherQuote || storedUnderOtherQuote) sharedFilePaths.push(path);
      else filePaths.push(path);
    });

    const groupVotes = votes.filter(row =>
      row.project_id === group.projectId ||
      quoteIds.has(String(row.quote_id || '')) ||
      quoteIds.has(String(row.selected_quote_id || ''))
    );
    const groupComments = comments.filter(row => row.project_id === group.projectId);
    const groupLegacyComments = legacyComments.filter(row => row.project_id === group.projectId);
    const blockReasons = [
      ...(groupLegacyComments.length ? ['Legacy quote comments exist'] : []),
      ...(groupVotes.length ? ['Vote history exists; votes are retained'] : []),
      ...(groupComments.length ? ['Project discussion comments exist; use Comments Cleanup first'] : [])
    ];
    const item = {
      ...group,
      title: quoteDisplayName(group),
      filePaths,
      sharedFilePaths,
      votes: groupVotes,
      comments: groupComments,
      legacyComments: groupLegacyComments,
      blocked: blockReasons.length > 0,
      blockReasons
    };
    if (item.blocked) protectedGroups.push(item);
    else candidates.push(item);
  });

  return {
    allQuotes: quotes, candidates: junkGroups, deletableGroups: candidates,
    protectedGroups, partialGroups, ongoingGroups, storageFiles, votes, comments, legacyComments
  };
}

function renderJunkAnalysis(analysis) {
  const quoteCount = analysis.deletableGroups.reduce((n, g) => n + g.quotes.length, 0);
  const fileCount = analysis.deletableGroups.reduce((n, g) => n + g.filePaths.length, 0);
  const voteCount = analysis.deletableGroups.reduce((n, g) => n + g.votes.length, 0);
  const commentCount = analysis.deletableGroups.reduce((n, g) => n + g.comments.length, 0);

  document.getElementById('junkProjectCount').textContent = String(analysis.deletableGroups.length);
  document.getElementById('fileCount').textContent = String(quoteCount);
  document.getElementById('junkFileCount').textContent = String(fileCount);
  document.getElementById('junkVoteCount').textContent = String(voteCount);
  document.getElementById('junkCommentCount').textContent = String(commentCount);
  document.getElementById('ongoingProjectCount').textContent = String(analysis.ongoingGroups.length);

  const section = document.getElementById('previewSection');
  const list = document.getElementById('previewList');
  list.replaceChildren();

  const addHeading = (label, tone, count) => {
    const heading = document.createElement('div');
    heading.className = 'cleanup-list-heading ' + tone;
    heading.textContent = label + ' (' + count + '개)';
    list.appendChild(heading);
  };

  const getQuoteStateSummary = quotes => [...new Set(quotes.map(q => {
    const quoteStatus = cleanupDisplayStatus(q.status, CLEANUP_QUOTE_STATUS_LABELS);
    const workStatus = q.work_status
      ? cleanupDisplayStatus(q.work_status, CLEANUP_WORK_STATUS_LABELS)
      : '작업 상태 미기록';
    const completion = q.completion_date ? '완료일 ' + q.completion_date : '완료일 미기록';
    return quoteStatus + ' / ' + workStatus + ' / ' + completion;
  }))];

  const renderProjectRow = (group, displayState) => {
    const row = document.createElement('div');
    row.className = 'preview-item cleanup-project-item';

    const title = document.createElement('div');
    title.className = 'preview-item-row';
    const name = document.createElement('span');
    name.className = 'preview-item-val';
    name.textContent = group.title || quoteDisplayName(group);

    const status = document.createElement('span');
    status.className = 'cleanup-badge ' +
      (displayState === 'READY' ? 'cleanup-badge-success' :
        displayState === 'REVIEW' ? 'cleanup-badge-warning' : 'cleanup-badge-danger');

    if (displayState === 'READY') {
      status.textContent = '정리 조건 통과 · 프로젝트별 확인 가능';
    } else if (displayState === 'MIXED') {
      status.textContent = '삭제 금지 · 혼합 프로젝트';
    } else if (displayState === 'BLOCKED') {
      status.textContent = '삭제 금지 · 관련 기록 보호';
    } else {
      status.textContent = '삭제 금지 · 진행/보류/미종결 견적';
    }
    title.append(name, status);

    const detail = document.createElement('div');
    detail.className = 'preview-item-row';

    if (displayState === 'ONGOING') {
      const states = getQuoteStateSummary(group.quotes);
      detail.textContent = '견적 ' + group.quotes.length + '개 · 현재 견적 상태: ' + states.join(' | ');
    } else if (displayState === 'MIXED') {
      detail.textContent = '견적 ' + group.quotes.length + '개 · 정리 대상 견적과 진행 중 또는 정리 대상이 아닌 견적이 함께 있습니다.';
    } else {
      detail.textContent = '견적 ' + group.quotes.length + '개 · 파일 ' + (group.filePaths || []).length +
        '개 · 투표 ' + (group.votes || []).length + '개 · 프로젝트 댓글 ' + (group.comments || []).length + '개' +
        ((group.sharedFilePaths || []).length ? ' · 다른 견적과 연결된 파일 ' + group.sharedFilePaths.length + '개 보호' : '');
    }
    row.append(title, detail);

    if (displayState === 'READY') {
      const action = document.createElement('div');
      action.className = 'cleanup-project-actions';
      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'cleanup-delete-btn';
      deleteButton.textContent = '이 프로젝트 삭제';
      deleteButton.addEventListener('click', () => deleteSingleJunkProject(group.projectId, deleteButton));
      action.appendChild(deleteButton);
      row.appendChild(action);
    } else {
      const note = document.createElement('div');
      note.className = 'cleanup-inline-note cleanup-inline-note-danger';

      if (displayState === 'ONGOING') {
        note.textContent = '이 프로젝트에는 불필요한 견적만 있는 것이 아닙니다. 진행 중·보류 또는 미종결 견적이 있어 Junk 정리 대상에서 제외됩니다. 삭제 버튼을 제공하지 않습니다.';
      } else if (displayState === 'MIXED') {
        const activeStates = getQuoteStateSummary(group.quotes.filter(q => !isJunkQuoteRow(q)));
        note.textContent = '정리 대상이 아닌 견적: ' + activeStates.join(' | ') +
          ' — 안전을 위해 프로젝트 전체를 보존하며 삭제 버튼을 제공하지 않습니다.';
      } else {
        const reasons = [];
        if (group.legacyComments.length) reasons.push('기존 견적 댓글 ' + group.legacyComments.length + '개');
        if (group.votes.length) reasons.push('투표 기록 ' + group.votes.length + '개');
        if (group.comments.length) reasons.push('프로젝트 댓글 ' + group.comments.length + '개');
        note.textContent = (reasons.length ? reasons.join(' · ') : '관련 기록 존재') +
          ' — 보호 조건에 해당하므로 삭제 버튼을 제공하지 않습니다.';
      }
      row.appendChild(note);
    }

    list.appendChild(row);
  };

  if (analysis.deletableGroups.length) {
    addHeading('정리 조건을 통과한 프로젝트', 'cleanup-heading-success', analysis.deletableGroups.length);
    analysis.deletableGroups.forEach(group => renderProjectRow(group, 'READY'));
  }
  if (analysis.protectedGroups.length) {
    addHeading('관련 기록이 있어 삭제할 수 없는 프로젝트', 'cleanup-heading-danger', analysis.protectedGroups.length);
    analysis.protectedGroups.forEach(group => renderProjectRow(group, 'BLOCKED'));
  }
  if (analysis.partialGroups.length) {
    addHeading('정리 대상과 진행 중 견적이 섞인 프로젝트', 'cleanup-heading-danger', analysis.partialGroups.length);
    analysis.partialGroups.forEach(group => renderProjectRow(group, 'MIXED'));
  }
  if (analysis.ongoingGroups.length) {
    addHeading('진행 중·보류·미종결 프로젝트 (삭제 대상 아님)', 'cleanup-heading-danger', analysis.ongoingGroups.length);
    analysis.ongoingGroups.forEach(group => renderProjectRow(group, 'ONGOING'));
  }

  const hasRows = analysis.deletableGroups.length || analysis.protectedGroups.length ||
    analysis.partialGroups.length || analysis.ongoingGroups.length;
  section.style.display = hasRows ? 'block' : 'none';

  if (!hasRows) {
    setJunkStatus('삭제 조건을 통과한 프로젝트가 없습니다. 진행 중·보류·미종결 프로젝트도 없습니다. 삭제할 항목이 없습니다.', 'success');
  } else {
    let message = '정리 조건 통과 프로젝트 ' + analysis.deletableGroups.length +
      '개(프로젝트별 확인 후 삭제 가능) · 견적 ' + quoteCount +
      '개 · 파일 ' + fileCount + '개 · 투표 ' + voteCount + '개 · 프로젝트 댓글 ' + commentCount + '개';
    if (analysis.protectedGroups.length) message += ' · 관련 기록으로 보호 중 ' + analysis.protectedGroups.length + '개';
    if (analysis.partialGroups.length) message += ' · 혼합 프로젝트(삭제 금지) ' + analysis.partialGroups.length + '개';
    if (analysis.ongoingGroups.length) message += ' · 진행/보류/미종결 프로젝트(삭제 금지) ' + analysis.ongoingGroups.length + '개';
    message += ' · 보류 및 보관된 견적은 정리하거나 삭제하지 않습니다.';
    setJunkStatus(message, analysis.deletableGroups.length ? 'warning' : 'ready');
  }
}
async function deleteRowsByIds(table, rows, label) {
  const ids = [...new Set((rows || []).map(row => String(row.id)).filter(Boolean))];
  if (!ids.length) return;
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    const { data, error } = await supabase.from(table).delete().in('id', batch).select('id');
    if (error) throw new Error(label + ' 삭제 실패: ' + error.message);
    const deletedIds = new Set((data || []).map(row => String(row.id)));
    if (deletedIds.size !== batch.length) {
      throw new Error(label + ' 삭제 결과 불일치: 요청 ' + batch.length + '개 중 ' + deletedIds.size + '개만 확인됐습니다.');
    }
  }
}

function restoreJunkLastCleanup() {
  try {
    const saved = localStorage.getItem('bms_system_junk_last_cleanup');
    if (saved) {
      const date = new Date(saved);
      if (Number.isFinite(date.getTime())) {
        document.getElementById('lastCleanup').textContent =
          '마지막 정리 기록(이 브라우저): ' + date.toLocaleString('en-AU');
      }
    }
  } catch (e) { /* local storage is optional */ }
}
restoreJunkLastCleanup();

document.getElementById('scanBtn').addEventListener('click', async () => {
  const scanBtn = document.getElementById('scanBtn');
  scanBtn.disabled = true;
  scanBtn.textContent = '검사 중…';
  document.getElementById('fileCount').textContent = '—';
  document.getElementById('junkProjectCount').textContent = '—';
  document.getElementById('junkFileCount').textContent = '—';
  document.getElementById('junkVoteCount').textContent = '—';
  document.getElementById('junkCommentCount').textContent = '—';
  document.getElementById('ongoingProjectCount').textContent = '—';
  document.getElementById('previewSection').style.display = 'none';
  setJunkStatus('정리 목록을 만들기 전에 각 프로젝트의 모든 견적을 확인하고 있습니다…', 'loading');
  junkAnalysis = null;
  try {
    junkAnalysis = await analyzeJunkProjects();
    renderJunkAnalysis(junkAnalysis);
  } catch (e) {
    junkAnalysis = null;
    setJunkStatus('검사 실패 — 삭제할 수 없습니다: ' + e.message, 'error');
    showToast('견적 정리 검사에 실패했습니다. 삭제된 항목은 없습니다.', true);
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = '프로젝트 검사';
  }
});

async function deleteSingleJunkProject(projectId, button) {
  if (!junkAnalysis) return;
  const scannedGroup = junkAnalysis.deletableGroups.find(group => group.projectId === projectId);
  if (!scannedGroup) return;

  const quoteCount = scannedGroup.quotes.length;
  const fileCount = scannedGroup.filePaths.length;
  const projectName = scannedGroup.title;
  if (!confirm(
    '다음 프로젝트 1개만 영구 삭제합니다.\n\n' + projectName +
    '\n견적 ' + quoteCount + '개\n첨부 파일 ' + fileCount + '개\n\n투표나 댓글 기록이 있거나 진행 중인 견적이 있는 프로젝트는 삭제할 수 없습니다. 이 프로젝트를 삭제하시겠습니까?'
  )) return;

  const scanBtn = document.getElementById('scanBtn');
  button.disabled = true;
  button.textContent = '삭제 확인 중…';
  scanBtn.disabled = true;
  setJunkStatus('삭제 직전 프로젝트와 관련 기록을 다시 확인하고 있습니다…', 'loading');

  try {
    const fresh = await analyzeJunkProjects();
    const freshGroup = fresh.deletableGroups.find(group => group.projectId === projectId);
    const unchanged = freshGroup &&
      JSON.stringify({
        quoteIds: freshGroup.quotes.map(q => String(q.id)).sort(),
        filePaths: freshGroup.filePaths.slice().sort(),
        voteIds: freshGroup.votes.map(v => String(v.id)).sort(),
        commentIds: freshGroup.comments.map(c => String(c.id)).sort()
      }) === JSON.stringify({
        quoteIds: scannedGroup.quotes.map(q => String(q.id)).sort(),
        filePaths: scannedGroup.filePaths.slice().sort(),
        voteIds: scannedGroup.votes.map(v => String(v.id)).sort(),
        commentIds: scannedGroup.comments.map(c => String(c.id)).sort()
      });
    if (!unchanged) {
      junkAnalysis = fresh;
      renderJunkAnalysis(fresh);
      setJunkStatus('검사 후 프로젝트 또는 관련 기록이 변경되었습니다. 삭제하지 않았습니다. 새 검사 결과를 확인하세요.', 'warning');
      return;
    }

    await deleteRowsByIds('quotes', freshGroup.quotes, '견적');
    for (let i = 0; i < freshGroup.filePaths.length; i += 100) {
      const batch = freshGroup.filePaths.slice(i, i + 100);
      const { data: removed, error } = await supabase.storage.from('quotes').remove(batch);
      if (error) throw new Error('첨부 파일 삭제 실패: ' + error.message);
      if (!Array.isArray(removed) || removed.length !== batch.length) {
        throw new Error('Storage에서 요청한 파일 ' + batch.length + '개 중 ' + ((removed || []).length) + '개만 삭제된 것으로 확인됐습니다.');
      }
    }

    try { localStorage.setItem('bms_system_junk_last_cleanup', new Date().toISOString()); } catch (e) {}
    document.getElementById('lastCleanup').textContent =
      '마지막 정리 기록(이 브라우저): ' + new Date().toLocaleString('en-AU');
    await loadStorageBuckets();
    junkAnalysis = await analyzeJunkProjects();
    renderJunkAnalysis(junkAnalysis);
    setJunkStatus('정리 완료: ' + projectName + ' 프로젝트 1개를 삭제했습니다.', 'success');
    showToast('프로젝트 1개를 삭제했습니다.');
  } catch (e) {
    setJunkStatus('프로젝트 삭제 중단: ' + e.message + '. 다시 검사하여 현재 상태를 확인하세요.', 'error');
    showToast('프로젝트 삭제가 완료되지 않았습니다.', true);
    try {
      junkAnalysis = await analyzeJunkProjects();
      renderJunkAnalysis(junkAnalysis);
    } catch (scanError) {
      setJunkStatus('삭제 중단 및 재검사 실패: ' + scanError.message, 'error');
    }
  } finally {
    button.disabled = false;
    button.textContent = '이 프로젝트 삭제';
    scanBtn.disabled = false;
  }
}

// ─── PROJECT COMMENTS CLEANUP ──────────────────────────────────
const KNOWN_TEST_COMMENT_IDS = new Set([
  '914eb32c-8fca-4c4b-95e2-92ff954459eb',
  '11d04736-ab35-412a-a6b9-0d5744ccea28',
  '837c1969-e7e7-4c38-9e65-a53b08edd253',
  '6824975b-92a7-467a-ab8a-ff9f31b0a418'
]);

function classifyUnlinkedProjectComment(comment, voteProjectIds) {
  const projectId = String(comment.project_id || '');
  if (voteProjectIds.has(projectId)) {
    return { type: 'protected_vote', label: '투표 기록이 연결된 댓글 · 보존', canDelete: false };
  }

  const raw = String(comment.comment || '').trim();
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch (e) {}

  const isMonthlySummary = Array.isArray(parsed) && parsed.length > 0 &&
    parsed.every(item =>
      item && typeof item === 'object' && !Array.isArray(item) &&
      typeof item.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month) &&
      Number.isInteger(item.count) && item.count >= 0 &&
      Object.keys(item).every(key => key === 'month' || key === 'count')
    );

  if (isMonthlySummary) {
    return {
      type: 'monthly_json',
      label: '월별 집계 JSON · 잘못 저장된 데이터로 의심',
      canDelete: true
    };
  }

  if (KNOWN_TEST_COMMENT_IDS.has(String(comment.id))) {
    return {
      type: 'test_input',
      label: '테스트 입력으로 확인 · 정리 후보',
      canDelete: true
    };
  }

  return {
    type: 'keep',
    label: '업무 기록 또는 확인되지 않은 내용 · 보존',
    canDelete: false
  };
}

let pcAnalysis = null;

async function analyzeProjectComments() {
  const quotes = await loadAllQuoteRowsForCleanup();
  const groups = makeQuoteProjectGroups(quotes);
  const [allComments, allVotes] = await Promise.all([
    loadAllTableRowsForCleanup(
      'project_comments',
      'id,project_id,user_name,user_email,comment,created_at'
    ),
    loadAllTableRowsForCleanup('votes', 'id,project_id')
  ]);
  const voteProjectIds = new Set(allVotes.map(vote => String(vote.project_id || '')));
  const groupMap = new Map(groups.map(group => [group.projectId, group]));
  const commentsByProject = new Map();

  allComments.forEach(comment => {
    const key = String(comment.project_id || '');
    if (!commentsByProject.has(key)) commentsByProject.set(key, []);
    commentsByProject.get(key).push(comment);
  });

  const eligibleGroups = [];
  const protectedGroups = [];
  for (const group of groups) {
    const comments = commentsByProject.get(group.projectId) || [];
    if (!comments.length) continue;
    const closed = group.quotes.length > 0 && group.quotes.every(isClosedProjectQuote);
    const item = { ...group, title: quoteDisplayName(group), comments };
    if (closed) eligibleGroups.push(item);
    else protectedGroups.push(item);
  }

  const linkedProjectIds = new Set(groupMap.keys());
  const unlinkedComments = allComments
    .filter(comment => !linkedProjectIds.has(String(comment.project_id || '')))
    .map(comment => ({
      ...comment,
      cleanupClassification: classifyUnlinkedProjectComment(comment, voteProjectIds)
    }));
  const unlinkedCandidates = unlinkedComments.filter(comment => comment.cleanupClassification.canDelete);
  const unlinkedKeptComments = unlinkedComments.filter(comment => !comment.cleanupClassification.canDelete);

  return {
    eligibleGroups, protectedGroups, unlinkedComments,
    unlinkedCandidates, unlinkedKeptComments, totalComments: allComments.length
  };
}

function formatProjectCommentDate(value) {
  if (!value) return '작성일 기록 없음';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '작성일 확인 불가';
  return date.toLocaleString('en-AU', {
    timeZone: 'Australia/Sydney',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function createProjectCommentCard(comment, options = {}) {
  const {
    allowDelete = false,
    projectId = '',
    deleteHandler = null,
    deleteLabel = '이 댓글 1건 삭제',
    badgeText = '삭제 버튼 없음 · 보존'
  } = options;
  const row = document.createElement('div');
  row.className = 'cleanup-comment-item' + (allowDelete ? ' cleanup-comment-review' : ' cleanup-comment-kept');

  const content = document.createElement('div');
  content.className = 'cleanup-comment-content';

  const meta = document.createElement('div');
  meta.className = 'cleanup-comment-meta';
  const author = comment.user_name || '작성자 미기록';
  const email = comment.user_email ? ' · ' + comment.user_email : '';
  meta.textContent = '작성자: ' + author + email + ' · 작성일: ' + formatProjectCommentDate(comment.created_at);

  const body = document.createElement('div');
  body.className = 'cleanup-comment-body';
  const rawComment = String(comment.comment || '(댓글 내용 없음)');
  if (/<[a-z][\\s\\S]*>/i.test(rawComment) && typeof window.sanitizeNoteHtml === 'function') {
    body.innerHTML = window.sanitizeNoteHtml(rawComment);
  } else {
    body.textContent = rawComment;
  }

  content.append(meta, body);
  row.appendChild(content);

  if (allowDelete) {
    const action = document.createElement('div');
    action.className = 'cleanup-comment-action';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cleanup-delete-btn';
    button.textContent = deleteLabel;
    button.addEventListener('click', () => {
      if (deleteHandler) deleteHandler(button);
      else deleteSingleProjectComment(projectId, String(comment.id), button);
    });
    action.appendChild(button);
    row.appendChild(action);
  } else {
    const kept = document.createElement('span');
    kept.className = 'cleanup-badge cleanup-badge-danger';
    kept.textContent = badgeText;
    row.appendChild(kept);
  }

  return row;
}

function renderProjectCommentAnalysis(analysis) {
  const list = document.getElementById('pcPreviewList');
  list.replaceChildren();

  const addHeading = (label, tone, count) => {
    const heading = document.createElement('div');
    heading.className = 'cleanup-list-heading ' + tone;
    heading.textContent = label + ' (' + count + '건)';
    list.appendChild(heading);
  };

  analysis.eligibleGroups.forEach(group => {
    const project = document.createElement('div');
    project.className = 'cleanup-comment-project';

    const title = document.createElement('div');
    title.className = 'cleanup-comment-project-title';
    const name = document.createElement('span');
    name.className = 'preview-item-val';
    name.textContent = group.title;
    const badge = document.createElement('span');
    badge.className = 'cleanup-badge cleanup-badge-warning';
    badge.textContent = '댓글별 검토 · 개별 삭제';
    title.append(name, badge);

    const detail = document.createElement('div');
    detail.className = 'cleanup-comment-project-detail';
    detail.textContent = '견적 ' + group.quotes.length + '개 · 댓글 ' +
      group.comments.length + '건 · 프로젝트 종결';

    project.append(title, detail);
    [...group.comments]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(comment => {
        project.appendChild(createProjectCommentCard(comment, {
          allowDelete: true,
          projectId: group.projectId,
          projectName: group.title
        }));
      });
    list.appendChild(project);
  });

  analysis.protectedGroups.forEach(group => {
    const project = document.createElement('div');
    project.className = 'cleanup-comment-project cleanup-comment-project-protected';

    const title = document.createElement('div');
    title.className = 'cleanup-comment-project-title';
    const name = document.createElement('span');
    name.className = 'preview-item-val';
    name.textContent = group.title;
    const badge = document.createElement('span');
    badge.className = 'cleanup-badge cleanup-badge-danger';
    badge.textContent = '삭제 금지 · 프로젝트 보호';
    title.append(name, badge);

    const states = [...new Set(group.quotes.map(q =>
      cleanupDisplayStatus(q.status, CLEANUP_QUOTE_STATUS_LABELS) +
      (q.work_status ? ' / ' + cleanupDisplayStatus(q.work_status, CLEANUP_WORK_STATUS_LABELS) : '')
    ))];
    const detail = document.createElement('div');
    detail.className = 'cleanup-comment-project-detail';
    detail.textContent = '보호 중인 댓글 ' + group.comments.length +
      '건 · 견적 상태: ' + states.join(', ');

    project.append(title, detail);
    [...group.comments]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(comment => project.appendChild(createProjectCommentCard(comment)));
    list.appendChild(project);
  });

  if (analysis.unlinkedCandidates.length) {
    addHeading('정리 후보 — 월별 집계 데이터 및 테스트 입력', 'cleanup-heading-warning', analysis.unlinkedCandidates.length);
    [...analysis.unlinkedCandidates]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(comment => {
        const wrapper = document.createElement('div');
        wrapper.className = 'cleanup-unlinked-candidate';
        const label = document.createElement('span');
        label.className = 'cleanup-badge cleanup-badge-warning';
        label.textContent = comment.cleanupClassification.label;
        const note = document.createElement('div');
        note.className = 'cleanup-comment-project-detail';
        note.textContent = comment.cleanupClassification.type === 'monthly_json'
          ? '월별 건수 집계 JSON 형식입니다. 현재 프로젝트 견적과 연결되지 않아 정리 후보로 분류했습니다.'
          : '기존에 확인된 테스트 문자열입니다. 현재 프로젝트 견적과 연결되지 않아 정리 후보로 분류했습니다.';
        wrapper.append(label, note);
        wrapper.appendChild(createProjectCommentCard(comment, {
          allowDelete: true,
          deleteLabel: '이 기록 1건 삭제',
          deleteHandler: button => deleteSingleUnlinkedComment(String(comment.id), button)
        }));
        list.appendChild(wrapper);
      });
  }

  if (analysis.unlinkedKeptComments.length) {
    addHeading('업무 기록 또는 확인이 필요한 미연결 댓글 — 보존', 'cleanup-heading-danger', analysis.unlinkedKeptComments.length);
    [...analysis.unlinkedKeptComments]
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .forEach(comment => {
        const badgeText = comment.cleanupClassification.type === 'protected_vote'
          ? '투표 기록 연결 · 삭제 금지'
          : '업무 메모 또는 미확인 기록 · 보존';
        list.appendChild(createProjectCommentCard(comment, { badgeText }));
      });
  }

  const eligibleComments = analysis.eligibleGroups.reduce((n, group) => n + group.comments.length, 0);
  const protectedComments = analysis.protectedGroups.reduce((n, group) => n + group.comments.length, 0);

  document.getElementById('pcCount').textContent = String(analysis.eligibleGroups.length);
  document.getElementById('pcCommentCount').textContent = String(eligibleComments);
  document.getElementById('pcProtectedCount').textContent = String(protectedComments);
  document.getElementById('pcUnlinkedCount').textContent = String(analysis.unlinkedComments.length);
  document.getElementById('pcUnlinkedCandidateCount').textContent = String(analysis.unlinkedCandidates.length);
  document.getElementById('pcUnlinkedKeptCount').textContent = String(analysis.unlinkedKeptComments.length);

  const hasRows = analysis.eligibleGroups.length || analysis.protectedGroups.length || analysis.unlinkedComments.length;
  document.getElementById('pcPreviewSection').style.display = hasRows ? 'block' : 'none';

  let message = '종결된 프로젝트 ' + analysis.eligibleGroups.length +
    '개 · 개별 확인 및 삭제 가능한 댓글 ' + eligibleComments + '건';
  if (analysis.protectedGroups.length) {
    message += ' · 진행 중/미종결 프로젝트 ' + analysis.protectedGroups.length +
      '개 · 삭제 금지 댓글 ' + protectedComments + '건';
  }
  if (analysis.unlinkedComments.length) {
    message += ' · 미연결 댓글 ' + analysis.unlinkedComments.length + '건: 개별 정리 후보 ' +
      analysis.unlinkedCandidates.length + '건 · 업무 기록 보존 ' + analysis.unlinkedKeptComments.length + '건';
  }
  setPcStatus(message, eligibleComments ? 'warning' : 'ready');
}

function setPcStatus(text, type) {
  const box = document.getElementById('pcStatusBox');
  box.textContent = text;
  box.className = 'status-box ' + (type || 'ready');
}

async function scanProjectComments() {
  const btn = document.getElementById('pcScanBtn');
  btn.disabled = true;
  btn.textContent = '검사 중…';
  document.getElementById('pcCount').textContent = '—';
  document.getElementById('pcCommentCount').textContent = '—';
  document.getElementById('pcProtectedCount').textContent = '—';
  document.getElementById('pcUnlinkedCount').textContent = '—';
  document.getElementById('pcUnlinkedCandidateCount').textContent = '—';
  document.getElementById('pcUnlinkedKeptCount').textContent = '—';
  document.getElementById('pcPreviewSection').style.display = 'none';
  setPcStatus('프로젝트 상태와 댓글 본문을 확인하고 있습니다…', 'scanning');
  pcAnalysis = null;

  try {
    pcAnalysis = await analyzeProjectComments();
    renderProjectCommentAnalysis(pcAnalysis);
  } catch (e) {
    pcAnalysis = null;
    setPcStatus('검사 실패 — 댓글을 삭제할 수 없습니다: ' + e.message, 'error');
    showToast('댓글 검사에 실패했습니다. 삭제된 댓글은 없습니다.', true);
  } finally {
    btn.disabled = false;
    btn.textContent = '댓글 검사';
  }
}

async function deleteSingleUnlinkedComment(commentId, button) {
  if (!pcAnalysis) return;
  const scannedComment = pcAnalysis.unlinkedCandidates.find(comment => String(comment.id) === commentId);
  if (!scannedComment) return;

  const classification = scannedComment.cleanupClassification;
  const author = scannedComment.user_name || '작성자 미기록';
  const body = String(scannedComment.comment || '(댓글 내용 없음)');
  const preview = body.length > 700 ? body.slice(0, 700) + '…' : body;
  const confirmed = confirm(
    '견적과 연결되지 않은 정리 후보 1건만 삭제합니다.\n\n분류: ' + classification.label +
    '\n작성자: ' + author +
    '\n이메일: ' + (scannedComment.user_email || '기록 없음') +
    '\n작성일: ' + formatProjectCommentDate(scannedComment.created_at) +
    '\n\n내용:\n' + preview +
    '\n\n이 기록 1건만 영구 삭제하시겠습니까? 다른 댓글은 삭제하지 않습니다.'
  );
  if (!confirmed) return;

  const scanBtn = document.getElementById('pcScanBtn');
  button.disabled = true;
  button.textContent = '삭제 확인 중…';
  scanBtn.disabled = true;
  setPcStatus('삭제 직전 견적·투표 연결 여부와 댓글 내용을 다시 확인하고 있습니다…', 'scanning');

  try {
    const fresh = await analyzeProjectComments();
    const freshComment = fresh.unlinkedCandidates.find(comment => String(comment.id) === commentId);
    const unchanged = freshComment &&
      freshComment.cleanupClassification.type === classification.type &&
      String(freshComment.comment || '') === String(scannedComment.comment || '') &&
      String(freshComment.user_name || '') === String(scannedComment.user_name || '') &&
      String(freshComment.user_email || '') === String(scannedComment.user_email || '') &&
      String(freshComment.created_at || '') === String(scannedComment.created_at || '');

    if (!unchanged) {
      pcAnalysis = fresh;
      renderProjectCommentAnalysis(fresh);
      setPcStatus('기록 내용 또는 연결 상태가 변경되어 삭제하지 않았습니다. 새 검사 결과를 확인하세요.', 'warning');
      return;
    }

    await deleteRowsByIds('project_comments', [freshComment], '미연결 프로젝트 댓글');
    pcAnalysis = await analyzeProjectComments();
    renderProjectCommentAnalysis(pcAnalysis);
    setPcStatus('미연결 정리 후보 1건을 삭제했습니다. 다른 댓글과 업무 메모는 변경하지 않았습니다.', 'success');
    showToast('미연결 기록 1건을 삭제했습니다.');
  } catch (e) {
    setPcStatus('미연결 댓글 삭제 중단: ' + e.message, 'error');
    showToast('기록을 삭제하지 못했습니다.', true);
    try {
      pcAnalysis = await analyzeProjectComments();
      renderProjectCommentAnalysis(pcAnalysis);
    } catch (scanError) {
      setPcStatus('삭제 중단 및 재검사 실패: ' + scanError.message, 'error');
    }
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = '댓글 검사';
    if (button.isConnected) {
      button.disabled = false;
      button.textContent = '이 기록 1건 삭제';
    }
  }
}

async function deleteSingleProjectComment(projectId, commentId, button) {
  if (!pcAnalysis) return;

  const scannedGroup = pcAnalysis.eligibleGroups.find(group =>
    group.projectId === projectId && group.comments.some(comment => String(comment.id) === commentId)
  );
  if (!scannedGroup) return;

  const scannedComment = scannedGroup.comments.find(comment => String(comment.id) === commentId);
  if (!scannedComment) return;

  const author = scannedComment.user_name || '작성자 미기록';
  const body = String(scannedComment.comment || '(댓글 내용 없음)');
  const preview = body.length > 700 ? body.slice(0, 700) + '…' : body;
  const confirmed = confirm(
    '댓글 한 건만 삭제합니다.\n\n프로젝트: ' + scannedGroup.title +
    '\n작성자: ' + author +
    '\n작성일: ' + formatProjectCommentDate(scannedComment.created_at) +
    '\n\n댓글 내용:\n' + preview +
    '\n\n이 댓글 1건을 영구 삭제하시겠습니까? 다른 댓글은 삭제하지 않습니다.'
  );
  if (!confirmed) return;

  const scanBtn = document.getElementById('pcScanBtn');
  button.disabled = true;
  button.textContent = '삭제 확인 중…';
  scanBtn.disabled = true;
  setPcStatus('삭제 직전 이 댓글과 프로젝트 상태를 다시 확인하고 있습니다…', 'scanning');

  try {
    const fresh = await analyzeProjectComments();
    const freshGroup = fresh.eligibleGroups.find(group => group.projectId === projectId);
    const freshComment = freshGroup &&
      freshGroup.comments.find(comment => String(comment.id) === commentId);

    const unchanged = freshComment &&
      String(freshComment.comment || '') === String(scannedComment.comment || '') &&
      String(freshComment.user_name || '') === String(scannedComment.user_name || '') &&
      String(freshComment.created_at || '') === String(scannedComment.created_at || '');

    if (!unchanged) {
      pcAnalysis = fresh;
      renderProjectCommentAnalysis(fresh);
      setPcStatus('댓글 내용 또는 프로젝트 상태가 변경되어 삭제하지 않았습니다. 새 검사 결과를 확인하세요.', 'warning');
      return;
    }

    await deleteRowsByIds('project_comments', [freshComment], '프로젝트 댓글');

    pcAnalysis = await analyzeProjectComments();
    renderProjectCommentAnalysis(pcAnalysis);
    setPcStatus(scannedGroup.title + ' 프로젝트의 댓글 1건을 삭제했습니다. 다른 댓글은 변경하지 않았습니다.', 'success');
    showToast('댓글 1건을 삭제했습니다.');
  } catch (e) {
    setPcStatus('댓글 삭제 중단: ' + e.message + '. 다시 검사하여 현재 상태를 확인하세요.', 'error');
    showToast('댓글을 삭제하지 못했습니다.', true);
    try {
      pcAnalysis = await analyzeProjectComments();
      renderProjectCommentAnalysis(pcAnalysis);
    } catch (scanError) {
      setPcStatus('댓글 삭제 중단 및 재검사 실패: ' + scanError.message, 'error');
    }
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = '댓글 검사';
    button.disabled = false;
    if (button.isConnected) button.textContent = '이 댓글 1건 삭제';
  }
}

document.getElementById('pcScanBtn').addEventListener('click', scanProjectComments);

// ─── AUDIT LOG CLEANUP ───────────────────────────────────────
// ─── AUDIT LOG CLEANUP ───────────────────────────────────────
// ─── INIT ─────────────────────────────────────────────────────
// ─── RECENT ERRORS (Audit Logs) ─────────────────────────────────
async function loadRecentErrors() {
  const card = document.getElementById('recentErrorsCard');
  const icon = document.getElementById('errorIcon');
  const stat = document.getElementById('errorStat');
  const list = document.getElementById('errorList');
  if (!card || !icon || !stat || !list) return;

  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const { data, error, count } = await supabase
      .from('audit_logs')
      .select('action, details, created_at, user_email', { count: 'exact' })
      .gte('created_at', sevenDaysAgo.toISOString())
      .or('action.ilike.%error%,action.ilike.%fail%')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;
    const errors = Array.isArray(data) ? data : [];
    const total = count ?? errors.length;
    list.replaceChildren();

    if (total === 0) {
      card.classList.remove('has-errors', 'expanded');
      icon.textContent = '✅';
      stat.textContent = 'No error/failure audit events in the last 7 days';
      const detail = document.getElementById('errorDetail');
      if (detail) detail.style.display = 'none';
      return;
    }

    card.classList.add('has-errors');
    icon.textContent = '🚨';
    stat.textContent = total + ' error/failure audit event(s) in the last 7 days' +
      (total > errors.length ? ' · showing latest ' + errors.length : '') + ' · click to view';

    errors.forEach(entry => {
      const item = document.createElement('div');
      item.style.cssText = 'padding:10px 0;border-bottom:1px dashed var(--border)';
      const date = document.createElement('div');
      date.style.cssText = 'font-family:monospace;font-size:12px;color:#ff6b6b;font-weight:600';
      date.textContent = entry.created_at
        ? new Date(entry.created_at).toLocaleString('en-AU', { timeZone: 'Australia/Sydney' })
        : 'Unknown date';
      const action = document.createElement('div');
      action.style.cssText = 'font-size:14px;color:#ff6b6b;font-weight:600;margin:3px 0';
      action.textContent = entry.action || 'unknown';
      const email = document.createElement('div');
      email.style.cssText = 'font-size:13px;color:var(--muted)';
      email.textContent = entry.user_email || '';
      item.append(date, action, email);
      if (entry.details !== null && entry.details !== undefined) {
        const detail = document.createElement('div');
        detail.style.cssText = 'font-size:13px;color:var(--muted);margin-top:3px;overflow-wrap:anywhere';
        const raw = typeof entry.details === 'object' ? JSON.stringify(entry.details) : String(entry.details);
        detail.textContent = raw.slice(0, 200);
        item.appendChild(detail);
      }
      list.appendChild(item);
    });
  } catch (e) {
    console.warn('[recentErrors]', e);
    icon.textContent = '⚠️';
    stat.textContent = 'Could not check error audit events: ' + (e.message || 'Unknown error');
    list.replaceChildren();
  }
}

window.toggleErrorDetails = function() {
  const card = document.getElementById('recentErrorsCard');
  const detail = document.getElementById('errorDetail');
  const list = document.getElementById('errorList');
  if (!card || !detail) return;
  // 에러 0건이면 펼칠 내용 없음
  if (!list.innerHTML.trim()) return;
  card.classList.toggle('expanded');
  detail.style.display = card.classList.contains('expanded') ? 'block' : 'none';
};


// ─── LIVE STATUS (Step 2A: read-only, no values are invented) ─────────────
const sydTime = (d) => d.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Australia/Sydney' });
function setTile(id, state, text, sub) {
  const el = document.getElementById(id);
  if (!el) return;
  const val = el.querySelector('.sc-tile-val');
  const subEl = el.querySelector('.sc-tile-sub');
  if (val) {
    val.className = 'sc-tile-val ' + state;
    val.textContent = '';
    const dot = document.createElement('span');
    dot.className = 'sc-dot ' + (state === 'ok' || state === 'warn' || state === 'err' ? state : '');
    val.appendChild(dot);
    val.appendChild(document.createTextNode(text));
  }
  if (subEl) subEl.textContent = sub;
}
function setStat(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  const ok = typeof value === 'number';
  el.textContent = ok ? value.toLocaleString() : '—';
  el.classList.toggle('na', !ok);
}
async function countRows(table, build) {
  try {
    const q = supabase.from(table).select('*', { count: 'exact', head: true });
    const { count, error } = await build(q);
    return error ? null : (count ?? 0);
  } catch (e) { return null; }
}

async function checkDatabase() {
  const t0 = performance.now();
  let ok = false;
  try {
    const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
    ok = !error;
  } catch (e) { ok = false; }
  const ms = Math.round(performance.now() - t0);
  const stamp = 'Last check ' + sydTime(new Date());
  if (!ok) { setTile('st-db', 'err', 'Error', stamp); setTile('hl-db', 'err', 'Error', stamp); return; }
  const state = ms > 2000 ? 'warn' : 'ok';
  setTile('st-db', state, 'Healthy', ms + ' ms · ' + stamp);
  setTile('hl-db', state, 'Healthy · ' + ms + ' ms', stamp);
}

async function checkEdgeFunction() {
  const stamp = 'Last check ' + sydTime(new Date());
  try {
    // An unsupported field is rejected with HTTP 400 before the function touches the vault or the audit log.
    const { data, error } = await supabase.functions.invoke('get-ac-credential', { body: { field: '__health__' } });
    const status = error && error.context && error.context.status;
    if (status === 400) setTile('hl-edge', 'ok', 'Responding', stamp);
    else if (!error) setTile('hl-edge', 'warn', 'Unexpected reply', stamp);
    else setTile('hl-edge', 'err', status ? 'Error ' + status : 'No response', stamp);
  } catch (e) {
    setTile('hl-edge', 'err', 'No response', stamp);
  }
}

function checkStorageTile() {
  const sum = window.__storageSummary;
  if (!sum) { setTile('st-storage', '', '—', 'Not checked'); setTile('hl-storage', '', '—', 'Last check: —'); return; }
  const stamp = 'Last check ' + sydTime(sum.at);
  const detail = formatSize(sum.bytes) + ' used · ' + sum.files.toLocaleString() + ' files';
  const state = sum.failed > 0 ? 'warn' : 'ok';
  const text = sum.failed > 0 ? 'Partial' : 'Healthy';
  setTile('st-storage', state, text, detail);
  setTile('hl-storage', state, text, detail + ' · ' + stamp);
}

function checkPortalTile() {
  const stamp = 'Last check ' + sydTime(new Date());
  setTile('st-bms', 'ok', 'Session OK', 'Admin session · ' + stamp);
}

// Door status (Stage 3A: read-only monitor). Shows Unknown unless the Door Daemon is alive AND reading Integriti.
const DOOR_IDS = ['D1', 'D2', 'D3', 'D5'];
const DOOR_FRESH_SEC = 180;
const DOOR_STATE = {}, DOOR_BASE = {}, DOOR_EXTRA = {}, DOOR_ACTIVE = {}, doorBusy = {};
const SAVE_NOTE_UNTIL = {};
const DOOR_UI_ENABLED = ['D1', 'D2', 'D3', 'D5'];   // keep in sync with ENABLED_DOORS in door_daemon.py   // keep in sync with ENABLED_DOORS in door_daemon.py
function renderDoorNote(id) {
  const n = document.getElementById('door-note-' + id);
  if (n) n.textContent = (DOOR_BASE[id] || '') + (DOOR_EXTRA[id] ? (DOOR_BASE[id] ? ' \u00b7 ' : '') + DOOR_EXTRA[id] : '');
}
function setDoorBadge(id, cls, label, note) {
  // Keep the real state for command permissions; use a separate class for schedule-aware display.
  let displayCls = cls;
  let abnormalOpen = false;
  if (cls === 'locked' || cls === 'unlocked') {
    if (id === 'D5') {
      displayCls = cls === 'locked' ? 'locked' : 'unlocked';
      abnormalOpen = cls === 'unlocked';
    } else {
      const openHours = isOpenHoursSydney(id);
      if (openHours === true) {
        // D1-D3 should be unlocked during operating hours.
        displayCls = cls === 'unlocked' ? 'locked' : 'unlocked';
        abnormalOpen = cls === 'locked';
      } else if (openHours === false) {
        // D1-D3 should be locked outside operating hours.
        displayCls = cls;
        abnormalOpen = cls === 'unlocked';
      } else {
        // If Sydney time cannot be determined, do not present the state as normal or abnormal.
        displayCls = 'unknown';
        abnormalOpen = cls === 'unlocked';
      }
    }
  }
  const b = document.getElementById('door-badge-' + id);
  if (b) {
    b.className = 'sc-badge ' + displayCls;
    b.textContent = '';
    const dot = document.createElement('span'); dot.className = 'sc-dot';
    b.appendChild(dot); b.appendChild(document.createTextNode(label));
  }
  DOOR_STATE[id] = cls; DOOR_BASE[id] = note;
  const card = document.getElementById('door-' + id); if (card) {
    card.classList.toggle('is-open', abnormalOpen);
    card.classList.toggle('is-normal', displayCls === 'locked');
  }
  renderDoorNote(id);
  updateDoorButtons();
}
function updateDoorButtons() {
  DOOR_IDS.forEach(id => {
    const box = document.getElementById('door-' + id); if (!box) return;
    const bu = box.querySelector('[data-door-act="unlock"]'), bl = box.querySelector('[data-door-act="lock"]');
    const st = DOOR_STATE[id], act = DOOR_ACTIVE[id];
    const en = DOOR_UI_ENABLED.indexOf(id) >= 0 && !doorBusy[id];
    const autoWait = !!act && act.source === 'autolock' && act.status === 'pending';
    const offU = !(en && !act && st === 'locked');
    const offL = !(en && (!act || autoWait) && (st === 'unlocked'));   // no clicks at all while Integriti cannot be read (status unknown)
    bu.disabled = offU; bu.setAttribute('aria-disabled', String(offU));
    bl.disabled = offL; bl.setAttribute('aria-disabled', String(offL));
    const tip = DOOR_UI_ENABLED.indexOf(id) >= 0 ? '' : 'Not enabled yet';
    bu.title = tip; bl.title = tip;
  });
}
const unknownWhy = {
  integriti_not_running: 'Integriti is not running',
  window_minimized: 'Integriti window is minimised',
  doors_grid_not_found: 'Doors tab is not open',
  doors_grid_empty: 'Doors list is empty',
  door_row_not_found: 'Door row not found',
  name_mismatch: 'Door name does not match',
  unexpected_status: 'Unexpected status text',
  status_read_failed: 'Could not read Integriti'
};
async function checkDoors() {
  const stamp = 'Last check ' + sydTime(new Date());
  const intTile = (state, text, sub) => { setTile('st-int', state, text, sub); setTile('hl-int', state, text, sub + ' · ' + stamp); };
  const lc = document.getElementById('door-lastcheck');
  const ig = document.getElementById('door-integration');
  const setIntegrationStatus = (text, state) => {
    if (!ig) return;
    ig.textContent = text;
    ig.classList.remove('int-status-ok', 'int-status-error');
    ig.classList.add(state === 'ok' ? 'int-status-ok' : 'int-status-error');
  };
  const allUnknown = (why) => DOOR_IDS.forEach(id => setDoorBadge(id, 'unknown', 'Unknown', why));
  // Red warning in the existing notice strip while door status / control is unavailable; normal text otherwise.
  const NOTICE_NORMAL = 'Door control is in test: Unlock / Lock is enabled for D1, D2, D3 and D5.';
  const setDoorNotice = (alertText) => {
    const box = document.getElementById('door-notice');
    const txt = document.getElementById('door-notice-text');
    if (!box || !txt) return;
    txt.textContent = alertText ? alertText : NOTICE_NORMAL;
    box.classList.toggle('sc-notice-alert', !!alertText);
  };
  try {
    const [hbRes, stRes] = await Promise.all([
      supabase.from('daemon_heartbeat').select('last_seen, last_loop, info').eq('name', 'door').maybeSingle(),
      supabase.from('door_status').select('door_id, name, status, updated_at')
    ]);
    if (hbRes.error || stRes.error) throw (hbRes.error || stRes.error);
    const hb = hbRes.data;
    if (!hb || !hb.last_seen) {
      allUnknown('Door Daemon has not reported yet');
      intTile('', '—', 'Door Daemon not reporting');
      setIntegrationStatus('Not connected', 'error');
      setDoorNotice('Door Daemon is not reporting — door status and Unlock / Lock are unavailable.');
      if (lc) lc.textContent = '—';
      return;
    }
    const now = Date.now();
    const hbAge = Math.round((now - new Date(hb.last_seen).getTime()) / 1000);
    const readAge = hb.last_loop ? Math.round((now - new Date(hb.last_loop).getTime()) / 1000) : null;
    if (hbAge > DOOR_FRESH_SEC) {
      allUnknown('Door Daemon stopped · last seen ' + agoText(hbAge));
      intTile('err', 'Daemon stopped', 'Last seen ' + agoText(hbAge));
      setIntegrationStatus('Daemon stopped', 'error');
      setDoorNotice('Door Daemon has stopped — door status and Unlock / Lock are unavailable.');
      if (lc) lc.textContent = readAge === null ? '—' : agoText(readAge);
      return;
    }
    const readOk = readAge !== null && readAge <= DOOR_FRESH_SEC;
    const info = (hb.info || '');
    // The daemon reports 'unknown: <why>' the moment it cannot read Integriti. Act on it after 2 checks in a row
    // (about 10-20 s) instead of waiting for the 3 min freshness limit; a single blip does not trigger it.
    window.__doorUnkStreak = (info.indexOf('unknown') === 0) ? (window.__doorUnkStreak || 0) + 1 : 0;
    if (info.indexOf('status_write_failed') === 0) {
      allUnknown('Status could not be saved');
      intTile('warn', 'Save failed', 'Status could not be saved');
      setIntegrationStatus('Save failed', 'error');
      setDoorNotice('Door status could not be saved — door status and Unlock / Lock are unavailable.');
      if (lc) lc.textContent = readAge === null ? '—' : agoText(readAge);
      return;
    }
    if (!readOk || window.__doorUnkStreak >= 2) {
      const code = info.replace(/^unknown:\s*/, '').split(',')[0].trim();
      const why = unknownWhy[code] || 'Cannot read Integriti';
      allUnknown(why);
      intTile('warn', 'Not readable', why);
      setIntegrationStatus('Not readable', 'error');
      setDoorNotice((code === 'integriti_not_running' || code === 'window_minimized')
        ? 'Integriti is not running or is minimised — door status and Unlock / Lock are unavailable. Open Integriti and show the Doors screen.'
        : 'Cannot read Integriti (' + why + ') — door status and Unlock / Lock are unavailable. Open Integriti and show the Doors screen.');
      if (lc) lc.textContent = readAge === null ? 'never' : agoText(readAge);
      return;
    }
    setIntegrationStatus('Status monitor · reading', 'ok');
    setDoorNotice(null);
    if (lc) lc.textContent = agoText(readAge);
    intTile('ok', 'Reading', 'Doors read ' + agoText(readAge));
    const rows = {};
    (stRes.data || []).forEach(r => { rows[r.door_id] = r; });
    DOOR_IDS.forEach(id => {
      const r = rows[id];
      const since = r && r.updated_at ? 'Since ' + sydTime(new Date(r.updated_at)) : '';
      if (!r) setDoorBadge(id, 'unknown', 'Unknown', 'No status yet');
      else if (r.status === 'Locked') setDoorBadge(id, 'locked', 'Locked', since);
      else if (r.status === 'Unlocked') setDoorBadge(id, 'unlocked', 'Unlocked', since);
      else setDoorBadge(id, 'unknown', 'Unknown', since || 'Status unknown');
    });
    refreshDoorExtras();
  } catch (e) {
    allUnknown('Could not read door status');
    intTile('warn', 'Unknown', 'Could not read');
    setIntegrationStatus('Not readable', 'error');
    setDoorNotice('Could not read door status — door status and Unlock / Lock are unavailable.');
  }
}


// Integriti open hours (copy of OPEN_HOURS in door_daemon.py - KEEP BOTH IN SYNC). Sydney local time, 0=Mon..6=Sun.
// Used ONLY to show warnings; it never decides whether a door is locked or unlocked. D5 is always locked.
const _MF = ['06:58:00', '19:00:00'];
const DOOR_OPEN_HOURS = {
  D1: { 0: _MF, 1: _MF, 2: _MF, 3: _MF, 4: _MF, 5: ['06:58:00', '19:00:00'], 6: ['08:00:00', '17:00:00'] },
  D2: { 0: ['06:58:45', '19:00:00'], 1: ['06:58:45', '19:00:00'], 2: ['06:58:45', '19:00:00'], 3: ['06:58:45', '19:00:00'], 4: ['06:58:45', '19:00:00'], 5: ['06:58:45', '15:00:00'] },
  D3: { 0: ['06:58:45', '19:00:00'], 1: ['06:58:45', '19:00:00'], 2: ['06:58:45', '19:00:00'], 3: ['06:58:45', '19:00:00'], 4: ['06:58:45', '19:00:00'], 5: ['06:58:45', '15:00:00'] },
  D5: {}
};
function _hmsSec(t) { const p = t.split(':').map(Number); return p[0] * 3600 + p[1] * 60 + p[2]; }
// true / false, or null when the Sydney clock cannot be read (then the caller shows the warning anyway)
function isOpenHoursSydney(id, when) {
  try {
    const parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(when || new Date());
    const g = t => (parts.find(p => p.type === t) || {}).value;
    const wd = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[g('weekday')];
    if (wd === undefined) return null;
    let hh = Number(g('hour'));
    const dp = g('dayPeriod');                       // some browsers ignore hourCycle and return 12-hour clock + AM/PM
    if (dp) hh = (hh % 12) + (/^p/i.test(dp) ? 12 : 0); else if (hh === 24) hh = 0;
    const sec = hh * 3600 + Number(g('minute')) * 60 + Number(g('second'));
    if (!Number.isFinite(sec)) return null;
    const win = (DOOR_OPEN_HOURS[id] || {})[wd];
    if (!win) return false;
    return _hmsSec(win[0]) <= sec && sec < _hmsSec(win[1]);
  } catch (e) { return null; }
}
window.isOpenHoursSydney = isOpenHoursSydney;
// Door control (Stage 3B): the portal only REQUESTS a command (RPC). The Door Daemon executes it.
const DOOR_ERR = {
  user_active: 'PC was in use', integriti_not_running: 'Integriti not running', window_minimized: 'Integriti minimised',
  screen_locked: 'PC screen locked', door_not_enabled: 'Door not enabled', menu_item_not_found: 'Menu not found',
  aborted_user_input: 'Mouse moved', integriti_not_foreground: 'Integriti not on top', integriti_not_on_top: 'Integriti not on top',
  daemon_restart: 'Daemon restarted', door_row_not_found: 'Door row not found', name_mismatch: 'Door name mismatch',
  status_unknown_before: 'Door status unknown', claim_lost: 'Command lost'
};
function doorErrText(e) { if (!e) return ''; if (e.indexOf('status_not_confirmed') === 0) return 'door did not confirm'; return DOOR_ERR[e] || e; }
async function refreshDoorExtras() {
  try {
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const cols = 'id, door_id, action, source, status, error, scheduled_at, finished_at';
    const [a, r, s] = await Promise.all([
      supabase.from('door_commands').select(cols).in('status', ['pending', 'claimed', 'executing']),
      supabase.from('door_commands').select(cols).gte('created_at', since).order('created_at', { ascending: false }).limit(30),
      supabase.from('door_settings').select('door_id, autolock_seconds')
    ]);
    if (a.error || r.error) {
      // Do not leave door controls enabled using a stale pending-command snapshot.
      DOOR_IDS.forEach(id => {
        DOOR_ACTIVE[id] = { status: 'unknown' };
        DOOR_EXTRA[id] = 'Could not verify pending door commands — controls disabled';
        renderDoorNote(id);
      });
      updateDoorButtons();
      return;
    }
    DOOR_IDS.forEach(id => {
      const act = (a.data || []).find(x => x.door_id === id);
      DOOR_ACTIVE[id] = act || null;
      let extra = '';
      if (act) {
        if (act.source === 'autolock' && act.status === 'pending') {
          const sec = Math.round((new Date(act.scheduled_at).getTime() - Date.now()) / 1000);
          extra = sec > 0 ? 'Auto-lock in ' + sec + ' s' : 'Auto-lock due now';
        } else extra = 'Command ' + act.status;
      } else {
        const rows = (r.data || []).filter(x => x.door_id === id);
        const noAuto = rows.find(x => x.action === 'unlock' && x.status === 'success' && x.error === 'autolock_not_scheduled');
        const bad = rows.find(x => ['failed', 'unknown', 'expired'].indexOf(x.status) >= 0);
        if (noAuto) extra = 'Auto-Lock protection failed — please lock manually';
        else if (bad) extra = 'Last ' + bad.action + ' ' + bad.status + (bad.error ? ': ' + doorErrText(bad.error) : '');
        else if (DOOR_STATE[id] === 'unlocked' && isOpenHoursSydney(id) === true) extra = 'Open hours: no Auto-lock';
      }
      if (!doorBusy[id] && !((SAVE_NOTE_UNTIL[id] || 0) > Date.now())) { DOOR_EXTRA[id] = extra; renderDoorNote(id); }
    });
    if (s.error) {
      DOOR_IDS.forEach(id => {
        const inp = document.querySelector('[data-door-input="' + id + '"]');
        const save = document.querySelector('[data-door-save="' + id + '"]');
        if (inp) inp.disabled = true;
        if (save) save.disabled = true;
        DOOR_EXTRA[id] = 'Auto-lock settings could not be read — editing disabled';
        renderDoorNote(id);
      });
    } else {
      const settingsByDoor = new Map((s.data || []).map(x => [x.door_id, x]));
      DOOR_IDS.forEach(id => {
        const setting = settingsByDoor.get(id);
        const inp = document.querySelector('[data-door-input="' + id + '"]');
        const save = document.querySelector('[data-door-save="' + id + '"]');
        if (!setting || !Number.isInteger(Number(setting.autolock_seconds))) {
          if (inp) inp.disabled = true;
          if (save) save.disabled = true;
          DOOR_EXTRA[id] = 'Auto-lock setting unavailable — editing disabled';
          renderDoorNote(id);
          return;
        }
        if (inp && !inp.dataset.dirty && document.activeElement !== inp) {
          inp.value = setting.autolock_seconds;
        }
        if (inp) inp.disabled = false;
        if (save) save.disabled = false;
      });
    }
    updateDoorButtons();
  } catch (e) {
    // Fail closed if the current command/settings snapshot cannot be confirmed.
    DOOR_IDS.forEach(id => {
      DOOR_ACTIVE[id] = { status: 'unknown' };
      const inp = document.querySelector('[data-door-input="' + id + '"]');
      const save = document.querySelector('[data-door-save="' + id + '"]');
      if (inp) inp.disabled = true;
      if (save) save.disabled = true;
    });
    updateDoorButtons();
  }
}
async function pollDoorCommand(id, cmdId) {
  const text = { pending: 'Waiting for Door Daemon…', claimed: 'Starting…', executing: 'Executing…' };
  for (let i = 0; i < 45; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const { data, error } = await supabase.from('door_commands').select('status, result_status, error').eq('id', cmdId).maybeSingle();
    if (error || !data) continue;
    if (text[data.status]) { DOOR_EXTRA[id] = text[data.status]; renderDoorNote(id); continue; }
    DOOR_EXTRA[id] = data.status === 'success' ? 'Done' : 'Command ' + data.status + (data.error ? ': ' + doorErrText(data.error) : '');
    renderDoorNote(id);
    return;
  }
  DOOR_EXTRA[id] = 'No response from Door Daemon'; renderDoorNote(id);
}
// Big red warning shown before Locking a door during its Integriti open hours. Resolves true only for "Lock anyway".
function showOpenHoursLockWarning(id, name) {
  return new Promise(resolve => {
    const prevFocus = document.activeElement;
    const ov = document.createElement('div');
    ov.className = 'dw-overlay';
    ov.setAttribute('role', 'alertdialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'dw-title');
    const box = document.createElement('div'); box.className = 'dw-box';
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    box.appendChild(mk('div', 'dw-icon', '\u26A0'));
    const title = mk('div', 'dw-title', 'Warning \u2013 Operating hours'); title.id = 'dw-title'; box.appendChild(title);
    box.appendChild(mk('div', 'dw-door', name + ' (' + id + ')'));
    const t1 = mk('div', 'dw-text'); t1.appendChild(document.createTextNode('This door must stay ')); t1.appendChild(mk('strong', '', 'UNLOCKED')); t1.appendChild(document.createTextNode(' right now.')); box.appendChild(t1);
    box.appendChild(mk('div', 'dw-text', 'Locking it may stop people from getting in.'));
    const act = mk('div', 'dw-actions');
    const cancel = mk('button', 'dw-btn dw-cancel', 'Cancel'); cancel.type = 'button';
    const lock = mk('button', 'dw-btn dw-lock', 'Lock anyway'); lock.type = 'button';
    act.appendChild(lock); act.appendChild(cancel); box.appendChild(act);
    ov.appendChild(box); document.body.appendChild(ov);
    const done = v => { document.removeEventListener('keydown', onKey, true); ov.remove(); try { prevFocus && prevFocus.focus(); } catch (e) {} resolve(v); };
    const onKey = ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); done(false); }
      else if (ev.key === 'Tab') { ev.preventDefault(); (document.activeElement === cancel ? lock : cancel).focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    cancel.addEventListener('click', () => done(false));
    lock.addEventListener('click', () => done(true));
    ov.addEventListener('click', ev => { if (ev.target === ov) done(false); });
    cancel.focus();     // default = Cancel, so pressing Enter or Space never locks the door
  });
}
async function sendDoorCommand(id, action) {
  const name = (document.querySelector('#door-' + id + ' .sc-door-name') || {}).textContent || id;
  if (!confirm((action === 'unlock' ? 'Unlock ' : 'Lock ') + id + ' – ' + name + '?')) return;   // basic confirm for BOTH Unlock and Lock
  if (action === 'lock' && isOpenHoursSydney(id) !== false && !(await showOpenHoursLockWarning(id, name))) return;
  doorBusy[id] = true; DOOR_EXTRA[id] = 'Sending…'; renderDoorNote(id); updateDoorButtons();
  try {
    const { data, error } = await supabase.rpc('request_door_command', { p_door_id: id, p_action: action });
    if (error) throw error;
    DOOR_EXTRA[id] = 'Waiting for Door Daemon…'; renderDoorNote(id);
    await pollDoorCommand(id, data);
  } catch (e) {
    DOOR_EXTRA[id] = String((e && e.message) || '').indexOf('door_busy') >= 0 ? 'Door is busy' : 'Could not send command';
    renderDoorNote(id);
  } finally {
    doorBusy[id] = false; updateDoorButtons();
    await checkDoors();
  }
}
async function saveDoorAutolock(id) {
  const inp = document.querySelector('[data-door-input="' + id + '"]');
  if (!inp || inp.disabled) return;
  const v = Number(inp.value);
  if (!Number.isInteger(v) || v < 60 || v > 300) {
    DOOR_EXTRA[id] = 'Auto-lock must be a whole number from 60–300 sec';
    SAVE_NOTE_UNTIL[id] = Date.now() + 15000;
    renderDoorNote(id);
    return;
  }
  try {
    const { error } = await supabase.rpc('set_door_autolock', { p_door_id: id, p_seconds: v });
    if (error) throw error;
    delete inp.dataset.dirty;
    DOOR_EXTRA[id] = 'Auto-lock saved: ' + v + ' s (applies now, also to a waiting Auto-lock)';
    SAVE_NOTE_UNTIL[id] = Date.now() + 15000;
  } catch (e) {
    console.error('[door autolock] save failed:', e);
    DOOR_EXTRA[id] = 'Auto-lock NOT saved: ' + (e && e.message ? String(e.message).slice(0, 120) : 'Please try again');
    SAVE_NOTE_UNTIL[id] = Date.now() + 15000;
  }
  renderDoorNote(id);
}
setInterval(() => { if (document.visibilityState === 'visible' && !Object.values(doorBusy).some(Boolean)) checkDoors(); }, 10000);
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-door-act],[data-door-save]');
  if (!b || b.disabled) return;
  if (b.dataset.doorAct) sendDoorCommand(b.dataset.door, b.dataset.doorAct);
  else saveDoorAutolock(b.dataset.doorSave);
});
document.addEventListener('input', ev => { if (ev.target.dataset && ev.target.dataset.doorInput) ev.target.dataset.dirty = '1'; });

async function loadSnapshot() {
  const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const week = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const [hvac, audit, errs] = await Promise.all([
    countRows('hvac_requests', q => q.gte('created_at', day)),
    countRows('audit_logs', q => q.gte('created_at', day)),
    countRows('audit_logs', q => q.gte('created_at', week).or('action.ilike.%error%,action.ilike.%fail%')),
  ]);
  setStat('sn-hvac', hvac);
  setStat('sn-audit', audit);
  setStat('sn-err', errs);
}

// HVAC Daemon heartbeat (written by the daemon every ~60 s; admin read-only via RLS)
function agoText(sec) {
  if (sec < 0) sec = 0;
  if (sec < 60) return sec + ' s ago';
  if (sec < 3600) return Math.floor(sec / 60) + ' min ago';
  if (sec < 86400) return Math.floor(sec / 3600) + ' h ' + Math.floor((sec % 3600) / 60) + ' min ago';
  return Math.floor(sec / 86400) + ' d ago';
}
async function checkDaemon() {
  const stamp = 'Last check ' + sydTime(new Date());
  const hb = document.getElementById('sn-hb');
  const setHb = (t, na) => { if (hb) { hb.textContent = t; hb.classList.toggle('na', !!na); } };
  try {
    const { data, error } = await supabase.from('daemon_heartbeat').select('last_seen, last_loop').eq('name', 'hvac').maybeSingle();
    if (error) throw error;
    if (!data || !data.last_seen) {
      setTile('st-daemon', '', 'No heartbeat', 'Not received yet');
      setTile('hl-daemon', '', 'No heartbeat', stamp);
      setHb('—', true);
      return;
    }
    const sec = Math.round((Date.now() - new Date(data.last_seen).getTime()) / 1000);
    let state, text;
    if (sec <= 180) { state = 'ok'; text = 'Running'; }
    else if (sec <= 600) { state = 'warn'; text = 'Delayed'; }
    else { state = 'err'; text = 'Stopped'; }
    const sub = 'Heartbeat ' + agoText(sec);
    setTile('st-daemon', state, text, sub);
    setTile('hl-daemon', state, text, sub + ' · ' + stamp);
    setHb(agoText(sec), false);
  } catch (e) {
    setTile('st-daemon', 'warn', 'Unknown', 'Could not read');
    setTile('hl-daemon', 'warn', 'Unknown', stamp);
    setHb('—', true);
  }
}

async function refreshStatus() {
  const btn = document.getElementById('refreshStatusBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  try {
    checkPortalTile();
    await Promise.all([checkDatabase(), checkEdgeFunction(), checkDaemon(), checkDoors(), loadSnapshot()]);
    checkStorageTile();
  } catch (e) { console.warn('[status]', e); }
  if (btn) { btn.disabled = false; btn.innerHTML = '&#8635; Refresh status'; }
}
document.getElementById('refreshStatusBtn')?.addEventListener('click', async () => {
  const btn = document.getElementById('refreshStatusBtn');
  if (btn) btn.disabled = true;
  await loadStorageBuckets();
  await refreshStatus();
});

await Promise.all([
  loadDbSummary(),
  loadStorageBuckets(),
  loadRecentErrors(),
]);
refreshStatus(); // not awaited: a slow check must never block the rest of the page

// ─── DATA BACKUP ─────────────────────────────────────────────────
// 마지막 백업 정보 표시 (localStorage에 저장)
function showLastBackupInfo() {
  try {
    const lastDate = localStorage.getItem('bms_last_backup_date');
    if (lastDate) {
      const info = document.getElementById('backupLastInfo');
      const dateSpan = document.getElementById('backupLastDate');
      if (info && dateSpan) {
        dateSpan.textContent = lastDate;
        info.style.display = 'block';
      }
    }
  } catch (e) {
    console.warn('[backup] Last-download date is unavailable in this browser.');
  }
}
showLastBackupInfo();

// CSV 변환 함수 (단순, 안전)
function tableToCSV(rows) {
  if (!rows || rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const csvHeaders = headers.map(h => `"${h}"`).join(',');
  const csvRows = rows.map(row => {
    return headers.map(h => {
      const val = row[h];
      if (val === null || val === undefined) return '';
      const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
      // 큰따옴표 escape + 모든 값을 큰따옴표로 감쌈
      return `"${str.replace(/"/g, '""')}"`;
    }).join(',');
  });
  return [csvHeaders, ...csvRows].join('\n');
}

// 다운로드 함수
window.downloadBackup = async function() {
  const btn = document.getElementById('downloadBackupBtn');
  const progress = document.getElementById('backupProgress');
  const progressText = document.getElementById('backupProgressText');
  const progressDetail = document.getElementById('backupProgressDetail');
  const result = document.getElementById('backupResult');

  result.style.display = 'none';
  result.textContent = '';
  btn.disabled = true;
  btn.style.opacity = '0.6';
  btn.style.cursor = 'not-allowed';
  progress.style.display = 'block';

  // Complete list of application data tables. Internal cron queues and old backup snapshots are excluded.
  const tables = [
    'profiles', 'occupants', 'vehicles',
    'announcements', 'complaints', 'complaint_messages', 'hvac_requests', 'parking_reports',
    'quotes', 'quote_comments', 'project_comments', 'votes', 'contractors',
    'building_cards', 'building_categories', 'building_documents', 'settings',
    'sidebar_permissions', 'scm_documents', 'scm_meetings',
    'signboard_entries', 'signboard_fullpage', 'signboard_fullpage2', 'signboard_notice',
    'qr_analytics', 'push_subscriptions', 'audit_logs',
    'service_categories', 'service_cell_notes', 'service_reports',
    'hvac_messages', 'hvac_setpoints', 'hvac_floor_setpoints',
    'door_commands', 'door_settings', 'door_status', 'daemon_heartbeat'
  ];

  // Each table is paginated in its primary-key order, including composite keys.
  const orderKeys = {
    profiles: ['id'], occupants: ['id'], vehicles: ['plate', 'unit'],
    announcements: ['id'], complaints: ['id'], complaint_messages: ['id'],
    hvac_requests: ['id'], parking_reports: ['id'], quotes: ['id'],
    quote_comments: ['id'], project_comments: ['id'], votes: ['id'],
    contractors: ['id'], building_cards: ['id'], building_categories: ['id'],
    building_documents: ['id'], settings: ['key'], sidebar_permissions: ['id'],
    scm_documents: ['id'], scm_meetings: ['id'],
    signboard_entries: ['id'], signboard_fullpage: ['id'],
    signboard_fullpage2: ['id'], signboard_notice: ['id'],
    qr_analytics: ['id'], push_subscriptions: ['user_id'], audit_logs: ['id'],
    service_categories: ['id'], service_cell_notes: ['id'], service_reports: ['id'],
    hvac_messages: ['id'], hvac_setpoints: ['id'], hvac_floor_setpoints: ['level'],
    door_commands: ['id'], door_settings: ['door_id'], door_status: ['door_id'],
    daemon_heartbeat: ['name']
  };

  try {
    const zip = new JSZip();
    const folder = zip.folder('BMS_Backup');
    const pageSize = 500;
    let totalRows = 0;
    const tableResults = [];

    for (let i = 0; i < tables.length; i++) {
      const tableName = tables[i];
      const keys = orderKeys[tableName];
      if (!keys || !keys.length) throw new Error('No stable primary-key order configured for ' + tableName);

      progressText.textContent = 'Backing up... ' + (i + 1) + '/' + tables.length;
      progressDetail.textContent = 'Reading: ' + tableName;

      const rows = [];
      let offset = 0;
      let expectedCount = null;

      while (expectedCount === null || offset < expectedCount) {
        let query = supabase.from(tableName).select('*', offset === 0 ? { count: 'exact' } : undefined);
        keys.forEach(key => { query = query.order(key, { ascending: true }); });
        const { data, error, count } = await query.range(offset, offset + pageSize - 1);
        if (error) throw new Error(tableName + ' export failed: ' + error.message);

        const batch = Array.isArray(data) ? data : [];
        if (offset === 0) {
          if (!Number.isInteger(count) || count < 0) {
            throw new Error(tableName + ' export failed: exact row count was not returned.');
          }
          expectedCount = count;
        }
        if (!batch.length && offset < expectedCount) {
          throw new Error(tableName + ' export stopped early at row ' + offset + ' of ' + expectedCount + '.');
        }

        rows.push(...batch);
        offset += batch.length;
        progressDetail.textContent = 'Reading: ' + tableName + ' · ' +
          rows.length.toLocaleString() + ' / ' + expectedCount.toLocaleString() + ' rows';

        if (batch.length < pageSize) break;
      }

      if (rows.length !== expectedCount) {
        throw new Error(tableName + ' export incomplete: ' + rows.length + ' of ' + expectedCount + ' rows were read.');
      }

      folder.file(tableName + '.csv', rows.length ? '\ufeff' + tableToCSV(rows) : '(no data)');
      totalRows += rows.length;
      tableResults.push({ table: tableName, rows: rows.length });
    }

    const now = new Date();
    const dateParts = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(now);
    const part = type => (dateParts.find(x => x.type === type) || {}).value || '';
    const localDate = part('year') + '-' + part('month') + '-' + part('day');
    const dateStr = now.toLocaleString('en-AU', { timeZone: 'Australia/Sydney' });
    const meta = [
      'BMS DATABASE DATA BACKUP',
      '========================',
      'Backup Date (Sydney): ' + dateStr,
      'Total Rows: ' + totalRows,
      'Tables Exported: ' + tableResults.length + ' / ' + tables.length,
      '',
      'TABLE ROW COUNTS:',
      ...tableResults.map(x => x.table + ': ' + x.rows),
      '',
      'IMPORTANT NOTES:',
      '- This ZIP contains database table data only.',
      '- Storage file contents, Supabase Auth credentials/passwords, schema definitions, RLS policies and cron jobs are NOT included.',
      '- Internal announcement scheduler queues and legacy backup snapshot tables are excluded.',
      '- This export reads tables one at a time and is not a single transaction-wide point-in-time snapshot.',
      '- The ZIP contains personal information and notification subscription data. Store it securely.',
      '- Restore requires the matching database schema and a controlled CSV import process.'
    ].join('\n');
    folder.file('README.txt', meta);

    progressText.textContent = 'Compressing...';
    progressDetail.textContent = 'Creating ZIP file from ' + totalRows.toLocaleString() + ' rows';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const filename = 'BMS_Backup_' + localDate + '.zip';

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);

    try { localStorage.setItem('bms_last_backup_date', dateStr); } catch (e) { /* browser storage optional */ }

    progress.style.display = 'none';
    result.style.display = 'block';
    result.style.background = 'rgba(57,255,20,.10)';
    result.style.border = '1px solid rgba(57,255,20,.35)';
    result.style.color = '#39FF14';
    result.textContent = 'Backup complete: ' + filename + ' · ' +
      tableResults.length + ' tables · ' + totalRows.toLocaleString() + ' rows. Storage files and Auth credentials are not included.';

    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        user_name: user.user_metadata?.full_name || user.email,
        user_email: user.email,
        action: 'data_backup_downloaded',
        details: { total_rows: totalRows, tables: tableResults, filename: filename }
      });
    } catch (e) { /* audit logging must not invalidate a completed download */ }

    showLastBackupInfo();
  } catch (e) {
    console.error('[backup] error:', e);
    progress.style.display = 'none';
    result.style.display = 'block';
    result.style.background = 'rgba(255,49,49,.10)';
    result.style.border = '1px solid rgba(255,49,49,.35)';
    result.style.color = '#ff6b6b';
    result.textContent = 'Backup failed — no complete ZIP was downloaded: ' + (e.message || 'Unknown error');
  } finally {
    btn.disabled = false;
    btn.style.opacity = '1';
    btn.style.cursor = 'pointer';
  }
};
