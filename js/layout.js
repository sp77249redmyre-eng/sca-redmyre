import { getSupabase } from '/js/auth.js';
import '/js/my-profile.js';

const PAGE_CONFIG = {
  'building': { title: 'Overview', allowedRoles: ['admin'] },
  'service-reports': { title: 'Service Reports', allowedRoles: null },
  'announcements': { title: 'Announcements', allowedRoles: null },
  'parking': { title: 'Parking Management', allowedRoles: null },
  'complaints': { title: 'Resident Requests', allowedRoles: null },
  'hvac': { title: 'A/C Temperature', allowedRoles: null },
  'emergency': { title: 'Emergency Contacts', allowedRoles: null },
  'works': { title: 'Ongoing Works', allowedRoles: null },
  'cost-dashboard': { title: 'Cost Analysis', allowedRoles: null },
  'documents': { title: 'Building Documents', allowedRoles: null },
  'history': { title: 'Temperature History', allowedRoles: null },
  'quotes': { title: 'Quote Approvals', allowedRoles: null },
  'reports': { title: 'Completed Works', allowedRoles: null },
  'occupants': { title: 'Occupant Details', allowedRoles: ['admin'] },
  'signboard': { title: 'Signboard Manager', allowedRoles: ['admin'] },
  'users': { title: 'User Management', allowedRoles: ['admin'] },
  'system': { title: 'System Management', allowedRoles: ['admin'] },
  'guide-tenant': { title: 'Tenant Guide', allowedRoles: null },
  'guide-owner': { title: 'Owner Guide', allowedRoles: null },
  'guide-committee': { title: 'Committee Guide', allowedRoles: null },
  'ask-redmyre': { title: 'Ask Redmyre', allowedRoles: null },
};

function getCurrentPage() {
  const path = window.location.pathname;
  const segments = path.split('/').filter(s => s !== '');
  const last = segments[segments.length - 1] || '';
  const file = last.replace('.html', '');

  if (!file || file === '') return 'dashboard';

  return file;
}

async function loadComponent(url) {
  try {
    const res = await fetch(url);

    if (!res.ok) {
      throw new Error(
        'Failed to fetch ' + url + ': ' + res.status
      );
    }

    return await res.text();
  } catch (e) {
    console.error('[layout.js] loadComponent error:', e);
    return '';
  }
}

async function insertSidebar() {
  const html = await loadComponent('/components/sidebar.html');
  const placeholder = document.getElementById('sidebarPlaceholder');

  if (placeholder) {
    placeholder.outerHTML = html;
  } else {
    document.body.insertAdjacentHTML('afterbegin', html);
  }
}

async function applyRoleMenuControl(role, supabase) {
  const privileged = ['admin', 'committee', 'observer'];

  document.body.classList.toggle('role-privileged', privileged.includes(role));
  document.body.classList.toggle('role-admin', role === 'admin');

  let allowedPages = [];

  if (role === 'admin') {
    allowedPages = [
      'building',
      'service-reports',
      'announcements',
      'parking',
      'complaints',
      'hvac',
      'emergency',
      'works',
      'history',
      'quotes',
      'reports',
      'cost-dashboard',
      'documents',
      'occupants',
      'signboard',
      'users',
      'system',
      'guide-tenant',
      'guide-owner',
      'guide-committee',
      'ask-redmyre'
    ];
  } else {
    const { data: permissions, error } = await supabase
      .from('sidebar_permissions')
      .select('page')
      .eq('role', role)
      .eq('allowed', true);

    if (error) {
      console.error('[layout.js] Sidebar permissions could not be loaded:', error);
      document.querySelectorAll('.nav-item[data-page], .nav-admin-only').forEach(item => {
        item.style.display = 'none';
      });
      return false;
    }

    allowedPages = (permissions || []).map(p => p.page);
  }

  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    const page = item.dataset.page;
    const isAdminOnly = item.classList.contains('nav-admin-only');
    const pageConfig = PAGE_CONFIG[page];
    const roleAllowedByPage = !pageConfig?.allowedRoles || pageConfig.allowedRoles.includes(role);
    const allowed = role === 'admin'
      ? allowedPages.includes(page)
      : !isAdminOnly && roleAllowedByPage && allowedPages.includes(page);

    item.style.display = allowed ? 'flex' : 'none';
  });

  // Admin group and links without data-page (such as CCTV) are Admin-only.
  document.querySelectorAll('.nav-admin-only').forEach(item => {
    item.style.display = role === 'admin'
      ? (item.classList.contains('nav-group') ? 'block' : 'flex')
      : 'none';
  });

  // Hide a navigation group when the current role has no visible pages in it.
  document.querySelectorAll('.nav-group:not(.nav-admin-only)').forEach(group => {
    const hasVisiblePage = [...group.querySelectorAll('.nav-item[data-page]')]
      .some(item => item.style.display !== 'none');
    group.style.display = hasVisiblePage ? '' : 'none';
  });

  return true;
}

function setActiveMenu() {
  const currentPage = getCurrentPage();

  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    const isActive = item.dataset.page === currentPage;

    item.classList.toggle('active', isActive);
  });
}

async function checkPageAccess(role, supabase) {
  const currentPage = getCurrentPage();
  const config = PAGE_CONFIG[currentPage];

  if (!config) return true;

  if (config.allowedRoles && !config.allowedRoles.includes(role)) {
    window.location.replace('/pages/announcements.html');
    return false;
  }

  if (role === 'admin') return true;

  const { data: permission, error } = await supabase
    .from('sidebar_permissions')
    .select('allowed')
    .eq('role', role)
    .eq('page', currentPage)
    .maybeSingle();

  if (error) {
    console.error('[layout.js] Page permission check failed:', error);
    window.location.replace('/index.html');
    return false;
  }

  if (permission?.allowed !== true) {
    window.location.replace('/pages/announcements.html');
    return false;
  }

  return true;
}

function updateUserUI(name, role) {
  const initials = name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const roleLabel =
    role.charAt(0).toUpperCase() + role.slice(1);

  const sbAvatar = document.getElementById('sbAvatar');
  const sbName = document.getElementById('sbName');
  const sbRole = document.getElementById('sbRole');

  if (sbAvatar) sbAvatar.textContent = initials;
  if (sbName) sbName.textContent = name;
  if (sbRole) sbRole.textContent = roleLabel;

  const topAvatar = document.getElementById('topAvatar');
  const topName = document.getElementById('topName');
  const topRole = document.getElementById('topRole');
  const topbarRole = document.getElementById('topbarRole');

  if (topAvatar) topAvatar.textContent = initials;
  if (topName) topName.textContent = name;
  if (topRole) topRole.textContent = roleLabel;
  if (topbarRole) topbarRole.textContent = roleLabel;
}

function updateGreeting(name) {
  const greetEl = document.getElementById('topbarGreeting');
  const dateEl = document.getElementById('topbarDate');

  if (!greetEl) return;

  const hour = new Date().getHours();

  let greet = 'Good morning';

  if (hour >= 12 && hour < 17) {
    greet = 'Good afternoon';
  } else if (hour >= 17) {
    greet = 'Good evening';
  }

  const now = new Date();

  const days = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ];

  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];

  const dateStr =
    `${days[now.getDay()]}, ` +
    `${now.getDate()} ` +
    `${months[now.getMonth()]} ` +
    `${now.getFullYear()}`;

  greetEl.innerHTML =
    `${greet}, ${name.split(' ')[0]} 👋`;

  if (dateEl) {
    dateEl.textContent = dateStr;
  }
}

function initLogout(supabase) {
  const logoutBtn = document.getElementById('sbLogoutBtn');

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await supabase.auth.signOut();
      window.location.href = '/index.html';
    });
  }

  window.handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/index.html';
  };
}

function initMobileMenu() {
  const btn = document.getElementById('hamburgerBtn');
  const overlay = document.getElementById('sidebarOverlay');
  const sidebar = document.getElementById('appSidebar');

  if (!btn || !sidebar) return;

  function openMenu() {
    sidebar.classList.add('mobile-open');

    if (overlay) {
      overlay.classList.add('open');
    }

    btn.classList.add('open');
  }

  function closeMenu() {
    sidebar.classList.remove('mobile-open');

    if (overlay) {
      overlay.classList.remove('open');
    }

    btn.classList.remove('open');
  }

  btn.addEventListener('click', () => {
    sidebar.classList.contains('mobile-open')
      ? closeMenu()
      : openMenu();
  });

  if (overlay) {
    overlay.addEventListener('click', closeMenu);
  }

  sidebar.querySelectorAll('.nav-item').forEach(a => {
    a.addEventListener('click', () => {
      if (window.innerWidth <= 768) {
        closeMenu();
      }
    });
  });
}

function initCommonUtils() {
  window.closeModal = (id) => {
    const el = document.getElementById(id);

    if (el) {
      el.classList.remove('open');
    }
  };

  window.openModal = (id) => {
    const el = document.getElementById(id);

    if (el) {
      el.classList.add('open');
    }
  };

  // Shared BMS notification centre. Success messages briefly appear and remain
  // in session history; errors stay visible until the user dismisses them.
  (() => {
    let storageKey = null;
    let notificationRole = null;
    let history = [];

    const loadHistory = userId => {
      storageKey = userId
        ? 'redmyre_bms_notification_history_v1_' + String(userId)
        : null;
      history = [];

      try {
        const stored = storageKey ? sessionStorage.getItem(storageKey) : null;
        const parsed = stored ? JSON.parse(stored) : [];
        history = Array.isArray(parsed)
          ? parsed.filter(item => item && typeof item.message === 'string').slice(0, 100)
          : [];
      } catch (e) {
        history = [];
      }
    };

    let root = null;
    let toastStack = null;
    let historyPanel = null;
    let historyButton = null;
    let panelOpen = false;

    const saveHistory = () => {
      if (!storageKey) return;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(history.slice(0, 100)));
      } catch (e) {
        console.warn('[BMS notifications] Could not save notification history:', e);
      }
    };

    const unreadCount = () => history.filter(item => !item.read).length;

    const addStyles = () => {
      if (document.getElementById('bmsNotificationStyles')) return;

      const style = document.createElement('style');
      style.id = 'bmsNotificationStyles';
      style.textContent = `
        #bmsNotificationRoot {
          position: fixed;
          right: 18px;
          bottom: 18px;
          z-index: 100000;
          width: min(390px, calc(100vw - 32px));
          display: flex;
          flex-direction: column;
          gap: 9px;
          pointer-events: none;
          font-family: inherit;
        }
        #bmsNotificationStack {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 55vh;
          overflow-y: auto;
          pointer-events: none;
        }
        .bms-notification-card {
          display: grid;
          grid-template-columns: 28px minmax(0, 1fr) 28px;
          align-items: start;
          gap: 9px;
          padding: 13px 12px;
          border: 1px solid #e2e8f0;
          border-left: 4px solid #16a34a;
          border-radius: 11px;
          background: #fff;
          color: #0f172a;
          box-shadow: 0 8px 26px rgba(15,23,42,.18);
          pointer-events: auto;
        }
        .bms-notification-card.is-error { border-left-color: #dc2626; }
        .bms-notification-icon {
          width: 25px;
          height: 25px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: #dcfce7;
          color: #166534;
          font-size: 14px;
          font-weight: 800;
        }
        .bms-notification-card.is-error .bms-notification-icon {
          background: #fee2e2;
          color: #991b1b;
        }
        .bms-notification-content { min-width: 0; }
        .bms-notification-title {
          margin: 0 0 4px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: .06em;
          color: #475569;
        }
        .bms-notification-message {
          font-size: 13px;
          line-height: 1.45;
          overflow-wrap: anywhere;
        }
        .bms-notification-close {
          width: 26px;
          height: 26px;
          padding: 0;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: #64748b;
          font-size: 20px;
          line-height: 1;
          cursor: pointer;
        }
        .bms-notification-close:hover { background: #f1f5f9; color: #0f172a; }
        #bmsNotificationButton {
          align-self: flex-end;
          display: none;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          border: 1px solid #334155;
          border-radius: 999px;
          background: #0f172a;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
          box-shadow: 0 5px 18px rgba(15,23,42,.22);
          cursor: pointer;
          pointer-events: auto;
        }
        #bmsNotificationBadge {
          min-width: 19px;
          height: 19px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0 5px;
          border-radius: 999px;
          background: #dc2626;
          color: #fff;
          font-size: 11px;
        }
        #bmsNotificationPanel {
          display: none;
          flex-direction: column;
          max-height: 58vh;
          overflow: hidden;
          border: 1px solid #cbd5e1;
          border-radius: 13px;
          background: #fff;
          box-shadow: 0 12px 36px rgba(15,23,42,.22);
          pointer-events: auto;
        }
        .bms-notification-panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 12px 14px;
          border-bottom: 1px solid #e2e8f0;
          color: #0f172a;
          font-size: 13px;
          font-weight: 800;
        }
        .bms-notification-panel-actions { display: flex; gap: 6px; }
        .bms-notification-panel-actions button {
          border: 0;
          border-radius: 6px;
          padding: 5px 7px;
          background: #f1f5f9;
          color: #334155;
          font-size: 11px;
          cursor: pointer;
        }
        #bmsNotificationList { overflow-y: auto; padding: 6px 12px 10px; }
        .bms-notification-history-item {
          padding: 10px 2px;
          border-bottom: 1px solid #f1f5f9;
          color: #0f172a;
        }
        .bms-notification-history-item:last-child { border-bottom: 0; }
        .bms-notification-history-meta {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 4px;
          color: #64748b;
          font-size: 10px;
        }
        .bms-notification-history-type { font-weight: 800; letter-spacing: .04em; }
        .bms-notification-history-type.is-error { color: #b91c1c; }
        .bms-notification-history-type.is-success { color: #15803d; }
        .bms-notification-history-message { font-size: 12px; line-height: 1.45; overflow-wrap: anywhere; }
        .bms-notification-history-page { margin-top: 3px; color: #94a3b8; font-size: 10px; }
        .bms-notification-empty { padding: 22px 12px; color: #64748b; text-align: center; font-size: 12px; }
        @media (max-width: 600px) {
          #bmsNotificationRoot {
            right: 12px;
            bottom: calc(12px + env(safe-area-inset-bottom));
            width: calc(100vw - 24px);
          }
          #bmsNotificationPanel { max-height: 52vh; }
        }
      `;
      document.head.appendChild(style);
    };

    const renderHistory = () => {
      if (!historyPanel || !historyButton) return;

      const canViewHistory = notificationRole === 'admin';
      if (!canViewHistory) {
        panelOpen = false;
        historyPanel.style.display = 'none';
        historyButton.style.display = 'none';
        historyButton.setAttribute('aria-expanded', 'false');
      }

      const count = unreadCount();
      historyButton.style.display = canViewHistory && history.length ? 'inline-flex' : 'none';
      const badge = historyButton.querySelector('#bmsNotificationBadge');
      if (badge) {
        badge.textContent = count > 99 ? '99+' : String(count);
        badge.style.display = count ? 'inline-flex' : 'none';
      }

      const list = historyPanel.querySelector('#bmsNotificationList');
      if (!list) return;
      list.replaceChildren();

      if (!history.length) {
        const empty = document.createElement('div');
        empty.className = 'bms-notification-empty';
        empty.textContent = 'No notifications in this session.';
        list.appendChild(empty);
        return;
      }

      history.slice(0, 50).forEach(item => {
        const row = document.createElement('div');
        row.className = 'bms-notification-history-item';

        const meta = document.createElement('div');
        meta.className = 'bms-notification-history-meta';

        const type = document.createElement('span');
        type.className = 'bms-notification-history-type ' + (item.isError ? 'is-error' : 'is-success');
        type.textContent = item.isError ? 'ERROR' : 'SUCCESS';

        const time = document.createElement('span');
        const date = new Date(item.createdAt);
        time.textContent = Number.isNaN(date.getTime())
          ? ''
          : date.toLocaleString('en-AU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

        meta.append(type, time);

        const message = document.createElement('div');
        message.className = 'bms-notification-history-message';
        message.textContent = item.message;

        row.append(meta, message);

        if (item.page) {
          const page = document.createElement('div');
          page.className = 'bms-notification-history-page';
          page.textContent = item.page;
          row.appendChild(page);
        }

        list.appendChild(row);
      });
    };

    const ensureUi = () => {
      if (root && root.isConnected) return;

      addStyles();

      root = document.createElement('div');
      root.id = 'bmsNotificationRoot';

      historyPanel = document.createElement('section');
      historyPanel.id = 'bmsNotificationPanel';
      historyPanel.setAttribute('aria-label', 'Notification history');

      const panelHead = document.createElement('div');
      panelHead.className = 'bms-notification-panel-head';

      const panelTitle = document.createElement('span');
      panelTitle.textContent = 'Notification history';

      const panelActions = document.createElement('div');
      panelActions.className = 'bms-notification-panel-actions';

      const markReadButton = document.createElement('button');
      markReadButton.type = 'button';
      markReadButton.textContent = 'Mark all read';
      markReadButton.addEventListener('click', () => {
        history.forEach(item => { item.read = true; });
        saveHistory();
        renderHistory();
      });

      const closePanelButton = document.createElement('button');
      closePanelButton.type = 'button';
      closePanelButton.textContent = 'Close';
      closePanelButton.addEventListener('click', () => {
        panelOpen = false;
        historyPanel.style.display = 'none';
      });

      panelActions.append(markReadButton, closePanelButton);
      panelHead.append(panelTitle, panelActions);

      const list = document.createElement('div');
      list.id = 'bmsNotificationList';
      historyPanel.append(panelHead, list);

      toastStack = document.createElement('div');
      toastStack.id = 'bmsNotificationStack';

      historyButton = document.createElement('button');
      historyButton.id = 'bmsNotificationButton';
      historyButton.type = 'button';
      historyButton.setAttribute('aria-expanded', 'false');

      const buttonLabel = document.createElement('span');
      buttonLabel.textContent = 'Notifications';

      const badge = document.createElement('span');
      badge.id = 'bmsNotificationBadge';

      historyButton.append(buttonLabel, badge);
      historyButton.addEventListener('click', () => {
        if (notificationRole !== 'admin') return;
        panelOpen = !panelOpen;
        historyPanel.style.display = panelOpen ? 'flex' : 'none';
        historyButton.setAttribute('aria-expanded', panelOpen ? 'true' : 'false');

        if (panelOpen) {
          history.forEach(item => { item.read = true; });
          saveHistory();
        }

        renderHistory();
      });

      root.append(historyPanel, toastStack, historyButton);
      document.body.appendChild(root);
      renderHistory();
      historyPanel.style.display = panelOpen ? 'flex' : 'none';
    };

    const notify = (message, isError = false, durationMs = 7000) => {
      const text = String(message ?? '').trim();
      if (!text) return;

      ensureUi();

      const error = isError === true || isError === 'err';
      const item = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        message: text,
        isError: error,
        createdAt: new Date().toISOString(),
        page: window.location.pathname,
        read: false
      };

      history.unshift(item);
      history = history.slice(0, 100);
      saveHistory();
      renderHistory();

      const card = document.createElement('div');
      card.className = 'bms-notification-card' + (error ? ' is-error' : '');
      card.setAttribute('role', error ? 'alert' : 'status');

      const icon = document.createElement('span');
      icon.className = 'bms-notification-icon';
      icon.textContent = error ? '!' : '✓';

      const content = document.createElement('div');
      content.className = 'bms-notification-content';

      const title = document.createElement('div');
      title.className = 'bms-notification-title';
      title.textContent = error ? 'ACTION REQUIRED' : 'SUCCESS';

      const body = document.createElement('div');
      body.className = 'bms-notification-message';
      body.textContent = text;

      content.append(title, body);

      const close = document.createElement('button');
      close.className = 'bms-notification-close';
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss notification');
      close.textContent = '×';
      close.addEventListener('click', () => {
        item.read = true;
        saveHistory();
        card.remove();
        renderHistory();
      });

      card.append(icon, content, close);
      toastStack.prepend(card);

      if (!error && Number.isFinite(Number(durationMs)) && Number(durationMs) > 0) {
        window.setTimeout(() => card.remove(), Number(durationMs));
      }

      return item.id;
    };

    window.__scaSetNotificationIdentity = (userId, role) => {
      notificationRole = role || null;
      loadHistory(userId);
      renderHistory();
    };

    window.__scaShowToast = notify;
    window.showToast = notify;
    ensureUi();
  })();
}

function initNotification(supabase) {
  function urlBase64ToUint8Array(base64String) {
    const padding =
      '='.repeat((4 - base64String.length % 4) % 4);

    const base64 =
      (base64String + padding)
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    const rawData = atob(base64);

    return Uint8Array.from(
      [...rawData].map(char => char.charCodeAt(0))
    );
  }

  let notifEnabled =
    localStorage.getItem('notifEnabled') === 'true';

  function updateNotifUI() {
    const btn =
      document.getElementById('notifToggleBtn');

    if (!btn) return;

    const icon =
      document.getElementById('notifIcon');

    const label =
      document.getElementById('notifLabel');

    if (icon) {
      icon.textContent =
        notifEnabled ? '🔔' : '🔕';
    }

    if (label) {
      label.textContent =
        notifEnabled ? 'ON' : 'OFF';
    }

    btn.style.background =
      notifEnabled
        ? 'var(--accent-soft, rgba(99,102,241,0.1))'
        : 'transparent';

    btn.style.borderColor =
      notifEnabled
        ? 'var(--accent, #6366f1)'
        : 'var(--border)';

    btn.style.color =
      notifEnabled
        ? 'var(--accent, #6366f1)'
        : 'var(--muted)';
  }

  updateNotifUI();

  // 2026-12-08: 토스트는 몇 초만 떴다가 사라져서 못 보고 지나치기 쉬움(Jacob 지적:
  // "그렇게 밑에 잠깐 떳다가 사라지면 누가 그걸 인지하니??"). 차단 상태 안내는
  // 모달 안에 계속 떠있는 박스(components/sidebar.html #notifBlockedNotice)로 표시 —
  // 사용자가 직접 ✕ 눌러 닫기 전까진 자동으로 안 사라짐.
  function showNotifBlockedNotice() {
    const box = document.getElementById('notifBlockedNotice');
    if (box) box.style.display = 'block';
  }

  function hideNotifBlockedNotice() {
    const box = document.getElementById('notifBlockedNotice');
    if (box) box.style.display = 'none';
  }

  // 2026-12-08: a page can't navigate the browser straight to its own chrome://settings
  // page (Chrome blocks that for security — confirmed: a page-created link to it simply
  // does nothing when clicked). The next best thing: copy the exact settings URL so the
  // person only has to paste it into the address bar themselves, no icon-hunting needed.
  window.copyNotifSettingsLink = async function (btn) {
    const url =
      'chrome://settings/content/siteDetails?site=' +
      encodeURIComponent(location.origin);

    const label = document.getElementById('notifCopyLinkLabel');

    try {
      await navigator.clipboard.writeText(url);
      if (label) {
        label.textContent = 'Copied! Now paste it in your address bar ✓';
        setTimeout(() => {
          label.textContent = 'Copy settings link';
        }, 4000);
      }
    } catch (e) {
      if (label) {
        label.textContent = 'Couldn\'t copy — long-press to copy: ' + url;
      }
    }
  };

  // Device-level push cleanup. A browser PushSubscription belongs to the
  // device/browser, not to the account currently signed in. When an account is
  // OFF, remove this browser endpoint from every account mapping as well.
  async function disableCurrentPushDevice(user, endpoint = null) {
    if (!user) throw new Error('No signed-in user');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Session expired');

    const response = await fetch('/api/disable-push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + session.access_token
      },
      body: JSON.stringify({ endpoint })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success !== true) {
      throw new Error(result.error || 'Failed to disable push notifications');
    }
    return result;
  }

  async function getCurrentBrowserPushSubscription() {
    if (!('serviceWorker' in navigator)) return null;
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration?.pushManager) return null;
    return await registration.pushManager.getSubscription();
  }

  // Reconcile server preference on every page. If OFF, also unsubscribe this
  // browser endpoint and remove any stale mapping to a different account.
  (async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('push_enabled')
        .eq('id', user.id)
        .maybeSingle();
      if (profileError) throw profileError;

      const serverEnabled = profile?.push_enabled === true;
      notifEnabled = serverEnabled;
      localStorage.setItem('notifEnabled', serverEnabled ? 'true' : 'false');
      updateNotifUI();

      if (!serverEnabled) {
        const sub = await getCurrentBrowserPushSubscription();
        await disableCurrentPushDevice(user, sub?.endpoint || null);
        if (sub) await sub.unsubscribe();
      }
    } catch (e) {
      console.warn('[Push] Could not reconcile device subscription:', e);
    }
  })();

  window.toggleNotification = async function () {
    if (!notifEnabled) {
      // 2026-12-08: 브라우저 자체에서 알림이 이미 "차단"으로 저장돼 있으면
      // requestPermission()이 다시 물어보지도 않고 조용히 거절만 해서, 토글을
      // 눌러도 아무 설명 없이 그대로 꺼진 채로 남는 문제가 있었음(Jacob 지적:
      // "나야 그렇다 치고 일반 입주자들은 어떻게 하라고?"). 차단 상태면 먼저
      // 명확한 안내 토스트를 보여주고 끝냄.
      if (typeof Notification === 'undefined') {
        if (window.showToast) {
          window.showToast(
            'This browser doesn\'t support notifications.',
            true
          );
        }
        return;
      }

      if (Notification.permission === 'denied') {
        showNotifBlockedNotice();
        return;
      }

      const permission =
        await Notification.requestPermission();

      if (permission !== 'granted') {
        notifEnabled = false;
        localStorage.setItem(
          'notifEnabled',
          'false'
        );
        updateNotifUI();
        if (permission === 'denied') {
          showNotifBlockedNotice();
        }
        return;
      }

      hideNotifBlockedNotice();

      try {
        const reg =
          await navigator.serviceWorker.register('/sw.js');

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey:
              urlBase64ToUint8Array(
                'BNyzSuyh9RRzRLNiPq1mngiuEH35QX3smFJoYQGWdOSdu_4koNy4s65I8WUpI1gxanRgJLNU0gDJfhW1PUdxQrI'
              )
          });
        }

        const {
          data: { user }
        } = await supabase.auth.getUser();

        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', user.id);

        const { error: insErr } = await supabase
          .from('push_subscriptions')
          .upsert({
            user_id: user.id,
            email: user.email || null,
            subscription: sub.toJSON ? sub.toJSON() : sub
          }, { onConflict: 'user_id' });
        if (insErr) throw insErr;

        const { error: updErr } = await supabase
          .from('profiles')
          .update({
            push_enabled: true
          })
          .eq('id', user.id);
        if (updErr) throw updErr;

        notifEnabled = true;

        localStorage.setItem(
          'notifEnabled',
          'true'
        );
      } catch (e) {
        // 2026-12-10: 기존엔 supabase 호출이 에러 객체만 반환하고 throw는 안 하는 경우
        // (insert/update 실패해도 catch에 안 걸림) UI는 "ON"으로 표시되지만 서버엔 실제로
        // 반영이 안 되는 불일치가 생길 수 있었음. error를 명시적으로 throw하게 고치고,
        // 실패 시 사용자에게 명확히 알림 — 조용히 OFF로만 표시하고 넘어가지 않음.
        notifEnabled = false;

        localStorage.setItem(
          'notifEnabled',
          'false'
        );

        if (window.showToast) {
          window.showToast(
            'Failed to turn on notifications — please try again.',
            true
          );
        }

        console.error('Failed to enable push notifications:', e);
      }
    } else {
      let offSucceeded = true;

      try {
        const {
          data: { user }
        } = await supabase.auth.getUser();

        if (!user) throw new Error('No signed-in user');

        const sub = await getCurrentBrowserPushSubscription();
        await disableCurrentPushDevice(user, sub?.endpoint || null);

        if (sub) {
          const unsubscribed = await sub.unsubscribe();
          if (!unsubscribed) {
            const remaining = await getCurrentBrowserPushSubscription();
            if (remaining) throw new Error('This browser could not unsubscribe from Push');
          }
        }
      } catch (e) {
        offSucceeded = false;
        console.warn('Failed to disable this device push subscription:', e);
      }

      if (!offSucceeded) {
        if (window.showToast) {
          window.showToast(
            'Failed to turn off notifications — please try again.',
            true
          );
        }
        updateNotifUI();
        return;
      }

      notifEnabled = false;

      localStorage.setItem(
        'notifEnabled',
        'false'
      );
    }

    updateNotifUI();
  };
}

export async function initLayout() {
  await insertSidebar();

  await new Promise(r => setTimeout(r, 0));

  initCommonUtils();

  try {
    const supabase = await getSupabase();

    const {
      data: { session }
    } = await supabase.auth.getSession();

    if (!session) {
      const publicPages = [
        'index',
        'setup',
        'reset-password'
      ];

      const current = getCurrentPage();

      if (!publicPages.includes(current)) {
        window.location.href = '/index.html';
      }

      return null;
    }

    const user = session.user;

    const {
      data: profile
    } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const role =
      profile?.role || 'observer';

    if (window.__scaSetNotificationIdentity) {
      window.__scaSetNotificationIdentity(user.id, role);
    }

    let isUnitAssignedObserver = false;
    if (role === 'observer') {
      try {
        const { data, error } = await supabase.rpc('is_unit_assigned_observer');
        if (error) throw error;
        isUnitAssignedObserver = data === true;
      } catch (e) {
        console.warn('[layout.js] Unit Observer check failed; using read-only Observer access.', e);
      }
    }

    const name =
      profile?.full_name ||
      user.email.split('@')[0];

    if (
      !profile?.setup_complete &&
      getCurrentPage() !== 'setup'
    ) {
      window.location.href =
        '/pages/setup.html';

      return null;
    }

    const hasPageAccess = await checkPageAccess(role, supabase);
    if (!hasPageAccess) return null;

    const sidebarReady = await applyRoleMenuControl(role, supabase);
    if (!sidebarReady) {
      window.location.replace('/index.html');
      return null;
    }

    setActiveMenu();

    updateUserUI(
      name,
      role
    );

    updateGreeting(name);

    initLogout(
      supabase
    );

    initNotification(
      supabase
    );

    initMobileMenu();

    initBadges(
      supabase,
      user,
      role
    );

    if (role !== 'admin') {
      try {
        await supabase
          .from('audit_logs')
          .insert({
            user_email: user.email,
            user_role: role,
            action: 'PAGE_ENTER',
            details: {
              page: window.location.pathname
            }
          });
      } catch (e) {}
    }

    // my-profile.js 등에서 사용할 수 있도록 컨텍스트 노출
    const ctx = {
      supabase,
      user,
      profile,
      role,
      name,
      isUnitAssignedObserver
    };

    window.__bmsCtx = ctx;

    return ctx;
  } catch (e) {
    console.error(
      '[layout.js] initLayout error:',
      e
    );

    return null;
  }
}

function initBadges(
  supabase,
  user,
  role
) {
  const currentPage =
    getCurrentPage();

  try {
    if (currentPage === 'announcements') {
      localStorage.setItem(
        'lastSeen_announcements',
        new Date().toISOString()
      );
    }

    if (currentPage === 'complaints') {
      localStorage.setItem(
        'lastSeen_complaints',
        new Date().toISOString()
      );
    }

    if (currentPage === 'quotes') {
      localStorage.setItem(
        'lastSeen_quotes',
        new Date().toISOString()
      );
    }

    if (currentPage === 'hvac') {
      localStorage.setItem(
        'lastSeen_hvac',
        new Date().toISOString()
      );
    }

    const lastSeenAnn =
      localStorage.getItem(
        'lastSeen_announcements'
      ) ||
      '2000-01-01T00:00:00Z';

    const lastSeenComp =
      localStorage.getItem(
        'lastSeen_complaints'
      ) ||
      '2000-01-01T00:00:00Z';

    const lastSeenQuotes =
      localStorage.getItem(
        'lastSeen_quotes'
      ) ||
      '2000-01-01T00:00:00Z';

    const lastSeenHvac =
      localStorage.getItem(
        'lastSeen_hvac'
      ) ||
      '2000-01-01T00:00:00Z';

    if (currentPage !== 'announcements') {
      supabase
        .from('announcements')
        .select('id', {
          count: 'exact',
          head: true
        })
        .gt(
          'created_at',
          lastSeenAnn
        )
        .then(({ count }) => {
          const el =
            document.getElementById(
              'badgeAnnouncements'
            );

          if (el && count > 0) {
            el.textContent =
              count > 9 ? '9+' : count;

            el.style.display =
              'flex';
          }
        });
    }

    if (currentPage !== 'complaints') {
      if (
        ['admin', 'committee', 'observer']
          .includes(role)
      ) {
        supabase
          .from('complaints')
          .select('id', {
            count: 'exact',
            head: true
          })
          .gt(
            'updated_at',
            lastSeenComp
          )
          .then(({ count }) => {
            const el =
              document.getElementById(
                'badgeComplaints'
              );

            if (el && count > 0) {
              el.textContent =
                count > 9 ? '9+' : count;

              el.style.display =
                'flex';
            }
          });
      } else {
        supabase
          .from('complaints')
          .select('id', {
            count: 'exact',
            head: true
          })
          .eq(
            'user_id',
            user.id
          )
          .gt(
            'updated_at',
            lastSeenComp
          )
          .then(({ count }) => {
            const el =
              document.getElementById(
                'badgeComplaints'
              );

            if (el && count > 0) {
              el.textContent =
                count > 9 ? '9+' : count;

              el.style.display =
                'flex';
            }
          });
      }
    }

    if (currentPage !== 'quotes') {
      if (
        ['admin', 'committee', 'observer']
          .includes(role)
      ) {
        supabase
          .from('quotes')
          .select('id', {
            count: 'exact',
            head: true
          })
          .eq(
            'status',
            'voting'
          )
          .gt(
            'created_at',
            lastSeenQuotes
          )
          .then(({ count }) => {
            const el =
              document.getElementById(
                'badgeQuotes'
              );

            if (el && count > 0) {
              el.textContent =
                count > 9 ? '9+' : count;

              el.style.display =
                'flex';
            }
          });
      }
    }

    if (currentPage !== 'hvac') {
      if (role === 'admin') {
        supabase
          .from('hvac_requests')
          .select('id', {
            count: 'exact',
            head: true
          })
          .eq(
            'status',
            'pending'
          )
          .then(({ count }) => {
            const el =
              document.getElementById(
                'badgeHvac'
              );

            if (el && count > 0) {
              el.textContent =
                count > 9 ? '9+' : count;

              el.style.display =
                'flex';
            }
          });
      } else {
        supabase
          .from('hvac_requests')
          .select('id', {
            count: 'exact',
            head: true
          })
          .eq(
            'user_id',
            user.id
          )
          .in(
            'status',
            [
              'completed',
              'failed',
              'rejected'
            ]
          )
          .gt(
            'completed_at',
            lastSeenHvac
          )
          .then(({ count }) => {
            const el =
              document.getElementById(
                'badgeHvac'
              );

            if (el && count > 0) {
              el.textContent =
                count > 9 ? '9+' : count;

              el.style.display =
                'flex';
            }
          });
      }
    }
  } catch (e) {}
}
