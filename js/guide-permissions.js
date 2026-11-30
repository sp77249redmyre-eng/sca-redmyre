// Redmyre BMS — Guide ↔ Sidebar permission sync
// Single source of truth: Supabase `sidebar_permissions` (role, page, allowed) —
// the SAME table js/layout.js already reads for the real Sidebar.
// No permissions are hardcoded or duplicated here; everything is read live
// from the DB every time a Guide page loads, so an Admin permission change
// is reflected immediately with zero further code changes.

// Guide panel (data-target) -> real Sidebar permission page key.
// 'install' (Install on Phone) is intentionally left unmapped: it must
// always stay visible for every role, per spec.
const GUIDE_PANEL_TO_SIDEBAR_PAGE = {
  announcements: 'announcements',
  requests: 'complaints',
  ac: 'hvac',
  history: 'hvac',
  parking: 'parking',
  emergency: 'emergency',
  quotes: 'quotes',
  works: 'works',
  completed: 'reports',
  cost: 'cost-dashboard'
};

export async function syncGuidePermissions(supabase, sessionRole) {
  const role = sessionRole || 'observer';
  document.body.setAttribute('data-guide-role', role);

  let allowedPages;
  try {
    const { data, error } = await supabase
      .from('sidebar_permissions')
      .select('page, allowed')
      .eq('role', role);

    if (error) throw error;
    allowedPages = new Set((data || []).filter(r => r.allowed).map(r => r.page));
  } catch (e) {
    console.error('[guide-permissions.js] sidebar_permissions fetch failed, failing closed:', e);
    allowedPages = new Set(); // fail-closed: hide every permission-gated panel
  }

  const disallowedTargets = new Set();
  let firstAllowedTarget = null;

  document.querySelectorAll('.menu-item[data-target]').forEach(btn => {
    const target = btn.dataset.target;
    const sidebarPage = GUIDE_PANEL_TO_SIDEBAR_PAGE[target];
    const isAllowed = !sidebarPage || allowedPages.has(sidebarPage);

    btn.style.display = isAllowed ? '' : 'none';

    if (!isAllowed) {
      disallowedTargets.add(target);
      document.getElementById(target)?.classList.add('hidden');
    } else if (!firstAllowedTarget) {
      firstAllowedTarget = target;
    }
  });

  // Hide an entire nav group (title included) once every item inside it is hidden —
  // mirrors applyRoleMenuControl()'s empty-group handling in js/layout.js.
  document.querySelectorAll('.guide-menu .menu-group').forEach(group => {
    const anyVisible = Array.from(group.querySelectorAll('.menu-item[data-target]'))
      .some(btn => btn.style.display !== 'none');
    group.style.display = anyVisible ? '' : 'none';
  });

  // If the panel currently shown just lost permission (or none was visible yet),
  // fall back to the first panel this role is still allowed to see.
  const activePanel = document.querySelector('.guide-panel:not(.hidden)');
  if (firstAllowedTarget && (!activePanel || disallowedTargets.has(activePanel.id))) {
    document.querySelectorAll('.menu-item').forEach(x =>
      x.classList.toggle('active', x.dataset.target === firstAllowedTarget)
    );
    document.querySelectorAll('.guide-panel').forEach(x => x.classList.add('hidden'));
    document.getElementById(firstAllowedTarget)?.classList.remove('hidden');
  }
}
