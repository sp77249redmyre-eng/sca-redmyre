// Build the role guide navigation from the same sidebar that initLayout has
// already filtered for the signed-in user. This keeps the guide in sync with
// the exact links and group order shown in the live BMS sidebar.
const GUIDE_TARGET_BY_PAGE = Object.freeze({
  announcements: 'announcements',
  complaints: 'requests',
  hvac: 'ac',
  parking: 'parking',
  emergency: 'emergency',
  quotes: 'quotes',
  works: 'works',
  reports: 'completed',
  'cost-dashboard': 'cost',
  history: 'history',
  'service-reports': 'service',
  documents: 'documents',
  occupants: 'occupants',
  building: 'building',
  signboard: 'signboard',
  users: 'users',
  system: 'system'
});

const GUIDE_ICONS = Object.freeze({
  announcements: '📢',
  complaints: '📬',
  hvac: '❄️',
  parking: '🚗',
  emergency: '📞',
  quotes: '💰',
  works: '🔧',
  reports: '✓',
  'cost-dashboard': '💹',
  history: '🌡️',
  'service-reports': '🧾',
  documents: '📁',
  occupants: '🏢',
  building: '🏠',
  signboard: '📺',
  users: '👥',
  system: '⚙️'
});

const GUIDE_DESCRIPTIONS = Object.freeze({
  building: 'View the building overview and current building information.',
  history: 'Review building-wide A/C temperature request history and trends.',
  documents: 'Open the building documents and records available to your role.',
  occupants: 'View occupant details and suite information.',
  signboard: 'Manage the digital directory and building display content.',
  users: 'Review user accounts and access information.',
  system: 'Review building system settings and connected services.'
});

function groupStyleClass(label) {
  const value = String(label || '').toLowerCase();
  if (value.includes('building')) return 'building';
  if (value.includes('operat')) return 'operations';
  return 'other';
}

function makeGuideMenuButton(target, label, page) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'menu-item';
  button.dataset.target = target;

  const icon = document.createElement('span');
  icon.className = 'ico';
  icon.textContent = GUIDE_ICONS[page] || '📄';

  const text = document.createElement('span');
  text.textContent = label;

  button.append(icon, text);
  button.addEventListener('click', () => {
    if (typeof window.showPanel === 'function') {
      window.showPanel(target);
      return;
    }

    document.querySelectorAll('.guide-panel').forEach(panel => panel.classList.add('hidden'));
    document.getElementById(target)?.classList.remove('hidden');
    document.querySelectorAll('.guide-menu .menu-item[data-target]').forEach(item => {
      item.classList.toggle('active', item.dataset.target === target);
    });
  });

  return button;
}

function makeGuideLink(link, label) {
  const anchor = document.createElement('a');
  anchor.className = 'menu-item';
  anchor.href = link;
  anchor.style.textDecoration = 'none';

  const icon = document.createElement('span');
  icon.className = 'ico';
  icon.textContent = '📘';

  const text = document.createElement('span');
  text.textContent = label;

  anchor.append(icon, text);
  return anchor;
}

function makeInstallMenuGroup() {
  const group = document.createElement('div');
  group.className = 'menu-group install-menu-group';

  const heading = document.createElement('div');
  heading.className = 'menu-group-title other';

  const icon = document.createElement('span');
  icon.textContent = '📱';

  const label = document.createElement('span');
  label.textContent = 'HELP';
  heading.append(icon, label);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'menu-item';
  button.dataset.target = 'install';

  const buttonIcon = document.createElement('span');
  buttonIcon.className = 'ico';
  buttonIcon.textContent = '📱';

  const buttonText = document.createElement('span');
  buttonText.textContent = 'Install BMS on Phone';

  button.append(buttonIcon, buttonText);
  button.addEventListener('click', () => {
    if (typeof window.showPanel === 'function') {
      window.showPanel('install');
      return;
    }

    document.querySelectorAll('.guide-panel').forEach(panel => panel.classList.add('hidden'));
    document.getElementById('install')?.classList.remove('hidden');
    document.querySelectorAll('.guide-menu .menu-item').forEach(item => {
      item.classList.toggle('active', item.dataset.target === 'install');
    });
  });

  group.append(heading, button);
  return group;
}

function makeGenericGuidePanel(target, label, page, groupLabel, href, role) {
  const panel = document.createElement('div');
  panel.className = 'guide-panel hidden';
  panel.id = target;

  const card = document.createElement('div');
  card.className = 'section-card';
  card.style.marginTop = '0';

  const top = document.createElement('div');
  top.className = 'section-top';

  const titleWrap = document.createElement('div');
  const tag = document.createElement('span');
  tag.className = 'tag';
  tag.textContent = groupLabel || 'BMS';
  const heading = document.createElement('h3');
  heading.textContent = label;
  const description = document.createElement('p');
  description.textContent = GUIDE_DESCRIPTIONS[page] ||
    'This page is available in your BMS sidebar. Open it to view the current information and tools for this section.';
  titleWrap.append(tag, heading, description);

  const rolePill = document.createElement('span');
  rolePill.className = 'role-pill';
  rolePill.textContent = String(role || '').toUpperCase() || 'AVAILABLE';

  top.append(titleWrap, rolePill);

  const body = document.createElement('div');
  body.className = 'section-body';

  const note = document.createElement('p');
  note.textContent = 'This item is included in the sidebar for your role. The live page contains the current records and available actions.';

  const open = document.createElement('a');
  open.href = href || '#';
  open.className = 'guide-open-page';
  open.textContent = 'Open ' + label + ' in BMS';
  open.target = '_blank';
  open.rel = 'noopener noreferrer';

  body.append(note, open);
  card.append(top, body);
  panel.append(card);
  return panel;
}

export async function syncGuidePermissions(supabase, sessionRole) {
  const sidebar = document.querySelector('#appSidebar .sb-nav');
  const guideMenu = document.querySelector('.guide-menu');
  const guideContent = document.querySelector('.guide-content');

  if (!sidebar || !guideMenu || !guideContent) {
    console.error('[guide-permissions] The live sidebar or guide navigation was not found.');
    return false;
  }

  const currentPage = (window.location.pathname.split('/').pop() || '').replace('.html', '');

  // The guide must reflect the role it documents, not the role of the
  // administrator who may be opening it to review the content.
  const guideRole = currentPage === 'guide-owner' ? 'owner'
    : currentPage === 'guide-tenant' ? 'tenant'
    : currentPage === 'guide-committee'
      ? (sessionRole === 'observer' ? 'observer' : 'committee')
      : sessionRole;

  let allowedPages = new Set();
  if (guideRole === 'admin') {
    allowedPages = new Set(Object.keys(GUIDE_TARGET_BY_PAGE));
  } else {
    const { data, error } = await supabase
      .from('sidebar_permissions')
      .select('page, allowed')
      .eq('role', guideRole);

    if (error) {
      console.error('[guide-permissions] Could not load permissions for guide role:', guideRole, error);
      return false;
    }

    allowedPages = new Set(
      (data || [])
        .filter(row => row.allowed === true)
        .map(row => row.page)
    );
  }

  const oldActive = guideMenu.querySelector('.menu-item.active[data-target]')?.dataset.target || '';

  const oldButtons = new Map(
    [...guideMenu.querySelectorAll('.menu-item[data-target]')]
      .map(item => [item.dataset.target, item])
  );

  const existingPanels = new Map(
    [...document.querySelectorAll('.guide-content .guide-panel[id]')]
      .map(panel => [panel.id, panel])
  );

  // Prefer the full, hand-built Service Reports guide panel over any
  // automatically generated placeholder for the same target.
  const detailedServicePanel = [...document.querySelectorAll('.guide-panel#service')]
    .find(panel => panel.querySelector('.service-guide-card'));
  if (detailedServicePanel) {
    existingPanels.set('service', detailedServicePanel);
    document.querySelectorAll('.guide-panel#service').forEach(panel => {
      if (panel !== detailedServicePanel) panel.remove();
    });
  }

  const visiblePages = new Set();
  const groups = [];

  sidebar.querySelectorAll('.nav-group').forEach(navGroup => {
    // Admin-only links must never appear in an Owner, Tenant or Committee guide.
    if (navGroup.classList.contains('nav-admin-only')) return;
    if (navGroup.style.display === 'none') return;

    const groupLabel = navGroup.querySelector('.nav-group-label')?.textContent?.trim() || 'BMS';
    const links = [...navGroup.querySelectorAll('.nav-item[data-page]')]
      .filter(link =>
        link.style.display !== 'none' &&
        link.closest('.nav-group') === navGroup &&
        allowedPages.has(link.dataset.page)
      );

    if (!links.length) return;

    const entries = [];
    links.forEach(link => {
      const page = link.dataset.page;
      if (!page) return;
      visiblePages.add(page);
      entries.push({
        page,
        label: link.querySelector('.nav-label')?.textContent?.trim() || link.textContent.trim(),
        href: link.getAttribute('href') || '#'
      });
    });

    if (entries.length) groups.push({label: groupLabel, entries});
  });

  // Hide any detailed guide panel whose underlying BMS page is not allowed
  // for the role this guide represents.
  existingPanels.forEach((panel, target) => {
    const page = Object.keys(GUIDE_TARGET_BY_PAGE)
      .find(key => GUIDE_TARGET_BY_PAGE[key] === target);

    if (page && !allowedPages.has(page)) {
      panel.style.display = 'none';
      panel.classList.add('hidden');
    } else {
      panel.style.display = '';
    }
  });

  // Rebuild the guide navigation in the same group order as the shared BMS sidebar.
  guideMenu.querySelectorAll('.menu-group').forEach(group => group.remove());

  const validTargets = new Set();
  const visibleButtonTargets = [];

  groups.forEach(groupInfo => {
    const group = document.createElement('div');
    group.className = 'menu-group';

    const heading = document.createElement('div');
    heading.className = 'menu-group-title ' + groupStyleClass(groupInfo.label);

    const icon = document.createElement('span');
    const groupName = String(groupInfo.label || '').toUpperCase();
    icon.textContent = groupName.includes('BUILDING') ? '🏠'
      : groupName.includes('OPERAT') ? '📊'
      : groupName.includes('GUIDE') ? '📘'
      : '⚙️';

    const label = document.createElement('span');
    label.textContent = groupInfo.label;
    heading.append(icon, label);
    group.append(heading);

    groupInfo.entries.forEach(entry => {
      const {page, label: itemLabel, href} = entry;

      // Do not repeat the guide page currently being read.
      if (page === currentPage) return;

      // Other role guides appear only if the documented role has permission.
      if (page.startsWith('guide-') || page === 'ask-redmyre') {
        group.append(makeGuideLink(href, itemLabel));
        return;
      }

      const target = GUIDE_TARGET_BY_PAGE[page] || ('auto-' + page);
      validTargets.add(target);

      let button = oldButtons.get(target);
      if (!button) {
        button = makeGuideMenuButton(target, itemLabel, page);
      } else {
        const labelNode = [...button.children].find(node => !node.classList.contains('ico'));
        if (labelNode) labelNode.textContent = itemLabel;
      }

      button.style.display = '';
      group.append(button);
      visibleButtonTargets.push(target);

      let panel = existingPanels.get(target);

      if (target === 'service') {
        const detailed = [...document.querySelectorAll('.guide-panel#service')]
          .find(candidate => candidate.querySelector('.service-guide-card'));
        if (detailed) panel = detailed;
      }

      if (!panel) {
        panel = makeGenericGuidePanel(target, itemLabel, page, groupInfo.label, href, guideRole);
        guideContent.append(panel);
        existingPanels.set(target, panel);
      }

      if (panel && target === 'service') {
        panel.style.display = '';
        panel.classList.remove('hidden');
        existingPanels.set(target, panel);
      }
      panel.style.display = '';
    });

    if (group.children.length > 1) guideMenu.append(group);
  });

  guideMenu.querySelectorAll('.menu-item[data-target]').forEach(item => {
    item.style.display = item.dataset.target === 'install' || validTargets.has(item.dataset.target) ? '' : 'none';
  });

  existingPanels.forEach((panel, target) => {
    if (target !== 'install' && !validTargets.has(target)) {
      panel.style.display = 'none';
      panel.classList.add('hidden');
    }
  });

  // Keep the phone-install guide visible for every role, regardless of permissions.
  guideMenu.append(makeInstallMenuGroup());

  const activeTarget = visibleButtonTargets.includes(oldActive)
    ? oldActive
    : visibleButtonTargets[0];

  guideMenu.querySelectorAll('.menu-item[data-target]').forEach(item => {
    item.classList.toggle('active', item.dataset.target === activeTarget);
  });

  // Set the display state directly as well as the hidden class.
  // This prevents page CSS from exposing inactive guide panels.
  guideContent.querySelectorAll('.guide-panel[id]').forEach(panel => {
    const active = panel.id === activeTarget;
    panel.classList.toggle('hidden', !active);
    panel.style.setProperty('display', active ? 'block' : 'none', 'important');
    panel.setAttribute('aria-hidden', String(!active));
  });

  const pageCount = document.querySelector('.guide-page-count');
  if (pageCount) {
    const installCount = existingPanels.has('install') ? 1 : 0;
    pageCount.textContent = (visibleButtonTargets.length + installCount) + ' PAGES';
  }

  console.info('[guide-permissions] Guide synced:', {
    guideRole,
    allowedPages: [...allowedPages],
    visiblePages: [...visiblePages]
  });

  return true;
}
