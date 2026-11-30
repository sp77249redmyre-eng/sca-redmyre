// Keep role-guide menus aligned with the live BMS sidebar permissions.
const GUIDE_PERMISSION_BY_TARGET = Object.freeze({
  announcements: 'announcements',
  requests: 'complaints',
  ac: 'hvac',
  parking: 'parking',
  emergency: 'emergency',
  quotes: 'quotes',
  works: 'works',
  completed: 'reports',
  cost: 'cost-dashboard',
  service: 'service-reports'
});

export async function syncGuidePermissions(supabase, role) {
  const menuItems = [...document.querySelectorAll('.guide-menu .menu-item[data-target]')];
  const panels = [...document.querySelectorAll('.guide-panel[id]')];

  let allowedPages;

  if (role === 'admin') {
    allowedPages = new Set(Object.values(GUIDE_PERMISSION_BY_TARGET));
  } else {
    const { data, error } = await supabase
      .from('sidebar_permissions')
      .select('page, allowed')
      .eq('role', role);

    if (error) {
      console.error('[guide-permissions] Could not load sidebar permissions:', error);
      allowedPages = new Set();
    } else {
      allowedPages = new Set(
        (data || [])
          .filter(row => row.allowed === true)
          .map(row => row.page)
      );
    }
  }

  const isPageAllowed = target => {
    const page = GUIDE_PERMISSION_BY_TARGET[target];
    return !page || allowedPages.has(page);
  };

  menuItems.forEach(item => {
    item.style.display = isPageAllowed(item.dataset.target) ? '' : 'none';
  });

  panels.forEach(panel => {
    const page = GUIDE_PERMISSION_BY_TARGET[panel.id];
    if (page) panel.style.display = allowedPages.has(page) ? '' : 'none';
  });

  document.querySelectorAll('.guide-menu .menu-group').forEach(group => {
    const hasVisibleItem = [...group.querySelectorAll('.menu-item')]
      .some(item => item.style.display !== 'none');
    group.style.display = hasVisibleItem ? '' : 'none';
  });

  const visibleItems = menuItems.filter(item => item.style.display !== 'none');
  const activeItem = menuItems.find(item => item.classList.contains('active'));

  if (!activeItem || activeItem.style.display === 'none') {
    document.querySelectorAll('.guide-panel').forEach(panel => panel.classList.add('hidden'));
    menuItems.forEach(item => item.classList.remove('active'));

    const nextItem = visibleItems[0];
    if (nextItem) {
      const nextPanel = document.getElementById(nextItem.dataset.target);
      if (nextPanel) nextPanel.classList.remove('hidden');
      nextItem.classList.add('active');
    } else {
      const installPanel = document.getElementById('install');
      if (installPanel) installPanel.classList.remove('hidden');
    }
  }

  const pageCount = document.querySelector('.guide-page-count');
  if (pageCount) {
    const visiblePanelCount = panels.filter(panel => {
      const page = GUIDE_PERMISSION_BY_TARGET[panel.id];
      return !page || allowedPages.has(page);
    }).length;
    pageCount.textContent = visiblePanelCount + ' PAGES';
  }

  return true;
}
