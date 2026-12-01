
import { initLayout } from '/js/layout.js';
import { syncGuidePermissions } from '/js/guide-permissions.js?v=20261201-1248';
const ctx = await initLayout();
if (!ctx) throw new Error('Layout init failed');
await syncGuidePermissions(ctx.supabase, ctx.role);
document.body.dataset.guideRole = ctx.role;
document.dispatchEvent(new Event('bms-guide-role-ready'));
document.getElementById('sidebarPlaceholder')?.setAttribute('translate','no');
document.getElementById('topbarPlaceholder')?.setAttribute('translate','no');
document.getElementById('sidebarPlaceholder')?.classList.add('notranslate');
document.getElementById('topbarPlaceholder')?.classList.add('notranslate');
