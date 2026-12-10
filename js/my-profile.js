// ============================================================
// Redmyre BMS — My Profile Modal (v3: side panel + unit tabs)
// /js/my-profile.js
//   - Owner/Tenant with 1 unit:  flat form (name + phone, business, vehicles)
//   - 2+ units (or any leased):  one tab per unit
//       · units the user operates → editable (own business name, phone, vehicles)
//       · units leased out to a tenant → view only (never touched on save)
//   - Staff:          name + password only
//   - Admin/Observer: name + password only
//
// Per-plate notice email (parking warnings) lives in occupants.plate_emails
// as { "PLATE": "email" } — same field the Occupants page uses.
// ============================================================

(function() {
  'use strict';

  let myUnits = [];
  let editUnits = [];     // units the user operates (editable)
  let leasedUnits = [];   // owner's units leased to a tenant (view only)
  let activeId = null;
  let isAdmin = false;
  let isUnitObserver = false;
  let allVehicles = [];
  let occupantsRealtimeChannels = [];
  let occupantsRealtimeRefreshTimer = null;
  let myProfileDirty = false;
  let pendingOccupantRealtimeRefresh = false;

  // ── Open modal ───────────────────────────────────────────
  window.openMyProfile = async function() {
    const modal = document.getElementById('myProfileModal');
    const body = document.getElementById('myProfileBody');
    const footer = document.getElementById('myprofFooter');
    if (!modal || !body) {
      console.error('[my-profile] modal not found');
      return;
    }

    if (!modal.classList.contains('open')) {
      myProfileDirty = false;
      pendingOccupantRealtimeRefresh = false;
    }
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';

    body.innerHTML = '<div style="padding:40px;text-align:center;color:var(--muted);font-size:15px">Loading…</div>';
    if (footer) footer.style.display = 'none';

    await loadAndRender();
  };

  // Do not replace form values while the user has unsaved edits.
  document.addEventListener('input', function(event) {
    if (event.target?.closest?.('#myProfileBody')) myProfileDirty = true;
  });
  document.addEventListener('change', function(event) {
    if (event.target?.closest?.('#myProfileBody')) myProfileDirty = true;
  });

  // ── Close modal ──────────────────────────────────────────
  window.closeMyProfile = function() {
    const modal = document.getElementById('myProfileModal');
    if (modal) {
      modal.classList.remove('open');
      document.body.style.overflow = '';
    }
    stopOccupantsRealtime();
    myProfileDirty = false;
    pendingOccupantRealtimeRefresh = false;
    myUnits = [];
    editUnits = [];
    leasedUnits = [];
    activeId = null;
    allVehicles = [];
    const saveMsg = document.getElementById('myprofSaveMsg');
    if (saveMsg) {
      saveMsg.classList.remove('show', 'success', 'error', 'loading');
      saveMsg.textContent = '';
    }
  };

  // ── ESC closes modal ─────────────────────────────────────
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
      const modal = document.getElementById('myProfileModal');
      if (modal && modal.classList.contains('open')) {
        window.closeMyProfile();
      }
    }
  });

  // ── Load & render ────────────────────────────────────────
  async function loadAndRender(options = {}) {
    const previousActiveId = options.preserveActiveId || activeId;
    const ctx = window.__bmsCtx;
    if (!ctx?.supabase || !ctx?.user?.email) {
      renderError('Authentication required.');
      return;
    }

    const supabase = ctx.supabase;
    const role = ctx.role;
    const myEmail = ctx.user.email.toLowerCase();
    const assignedUnit = String(ctx.profile?.unit || '').trim().toUpperCase();
    isUnitObserver = ctx.isUnitAssignedObserver === true;
    isAdmin = (role === 'admin');

    fillHeader();

    if (role === 'admin' || (role === 'observer' && !isUnitObserver)) {
      stopOccupantsRealtime();
      setRailSuite('');
      renderSimpleProfile();
      return;
    }

    try {
      const { data: occupants, error } = await supabase
        .from('occupants')
        .select('*')
        .order('unit', { ascending: true });

      if (error) {
        renderError('Failed to load units: ' + error.message);
        return;
      }

      const { data: tenantBusinesses, error: businessError } = await supabase.rpc('get_my_occupant_businesses');
      if (businessError) {
        renderError('Failed to load your business details: ' + businessError.message);
        return;
      }

      myUnits = [];
      (occupants || []).forEach(o => {
        const primaryEmails = splitEmails(o.primary_email).map(e => e.toLowerCase());
        const businessEmails = splitEmails(o.business_email).map(e => e.toLowerCase());

        const isPrimary = primaryEmails.includes(myEmail);
        const isInBusiness = businessEmails.includes(myEmail);
        const isAssignedObserverUnit = isUnitObserver
          && String(o.unit || '').trim().toUpperCase() === assignedUnit;

        if (isAssignedObserverUnit) {
          myUnits.push({
            ...o,
            my_role: 'OWNER',
            leased: (o.owner_type === 'Tenant'),
            checked: (o.owner_type === 'Owner')
          });
        } else if (!isUnitObserver && isPrimary) {
          myUnits.push({
            ...o,
            my_role: 'OWNER',
            leased: (o.owner_type === 'Tenant'),   // already leased out → view only
            checked: (o.owner_type === 'Owner')
          });
        } else if (!isUnitObserver && isInBusiness && o.owner_type === 'Owner') {
          myUnits.push({
            ...o,
            my_role: 'STAFF',
            checked: false
          });
        }
      });

      // Tenant-type rows come from a server-filtered RPC. It returns only this login's
      // business name, phone, email and vehicle plates, never the shared unit row.
      (tenantBusinesses || []).forEach(o => {
        if (myUnits.some(x => x.id === o.id && x.my_role !== 'STAFF')) return;
        myUnits.push({ ...o, my_role: 'TENANT', checked: true });
      });

      prepareUnits();
      if (previousActiveId && myUnits.some(u => u.id === previousActiveId)) {
        activeId = previousActiveId;
      }

      try {
        const { data: vehicles } = await supabase.rpc('lookup_vehicle_plates');
        allVehicles = vehicles || [];
      } catch (e) {
        console.warn('[my-profile] vehicles lookup failed:', e);
        allVehicles = [];
      }

      renderFullProfile();
      await subscribeOccupantsRealtime(supabase, myUnits);

    } catch (err) {
      console.error('[my-profile] load error:', err);
      renderError('An error occurred while loading.');
    }
  }

  function stopOccupantsRealtime() {
    clearTimeout(occupantsRealtimeRefreshTimer);
    occupantsRealtimeRefreshTimer = null;
    const supabase = window.__bmsCtx?.supabase;
    occupantsRealtimeChannels.forEach(channel => {
      try { supabase?.removeChannel(channel); } catch (error) {}
    });
    occupantsRealtimeChannels = [];
  }

  function scheduleOccupantRealtimeRefresh() {
    const modal = document.getElementById('myProfileModal');
    if (!modal?.classList.contains('open')) return;
    if (myProfileDirty) {
      pendingOccupantRealtimeRefresh = true;
      return;
    }

    clearTimeout(occupantsRealtimeRefreshTimer);
    occupantsRealtimeRefreshTimer = setTimeout(async () => {
      occupantsRealtimeRefreshTimer = null;
      if (!modal.classList.contains('open')) return;
      if (myProfileDirty) {
        pendingOccupantRealtimeRefresh = true;
        return;
      }
      pendingOccupantRealtimeRefresh = false;
      await loadAndRender({ preserveActiveId: activeId });
    }, 350);
  }

  async function subscribeOccupantsRealtime(supabase, units) {
    stopOccupantsRealtime();
    const topics = new Set(
      (units || [])
        .map(unit => String(unit?.unit || '').trim().toUpperCase())
        .filter(Boolean)
        .map(unit => 'occupants:unit:' + unit)
    );
    if (!topics.size) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) await supabase.realtime.setAuth(session.access_token);
    } catch (error) {
      console.warn('[my-profile] Could not refresh Realtime auth:', error);
    }

    topics.forEach(topic => {
      const channel = supabase.channel(topic, { config: { private: true } });
      channel
        .on('broadcast', { event: 'occupants_changed' }, () => {
          scheduleOccupantRealtimeRefresh();
        })
        .subscribe((status, error) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn('[my-profile] Realtime channel issue:', topic, status, error);
          }
        });
      occupantsRealtimeChannels.push(channel);
    });
  }

  // 2026-12-10: An occupant's "phone" was one field holding a comma-joined mix of mobile
  // and business/landline numbers. The DB now has two separate columns (mobile_phone,
  // business_phone) for OWNER/STAFF units and single-business TENANT units, populated by a
  // one-off migration using this same 04xx-mobile rule. A multi-business TENANT unit can't
  // be split that way server-side (see save_occupant_business_data/get_my_occupant_businesses
  // comments), so for those we fall back to classifying the legacy combined "phone" string
  // the same way, for display only — nothing is written back until the user saves.
  function isMobileNumber(raw) {
    return String(raw || '').replace(/[^0-9]/g, '').startsWith('04');
  }
  function deriveMobileBusinessPhone(u) {
    if (u.mobile_phone || u.business_phone) {
      return { mobile: u.mobile_phone || '', business: u.business_phone || '' };
    }
    const parts = String(u.phone || '').split(',').map(s => s.trim()).filter(Boolean);
    return {
      mobile: parts.filter(isMobileNumber).join(', '),
      business: parts.filter(p => !isMobileNumber(p)).join(', ')
    };
  }

  // Build per-unit editable state
  function prepareUnits() {
    editUnits = myUnits.filter(u =>
      (u.my_role === 'OWNER' && !u.leased) || u.my_role === 'TENANT' || u.my_role === 'STAFF');
    leasedUnits = myUnits.filter(u => u.my_role === 'OWNER' && u.leased);

    editUnits.forEach(u => {
      const plates = (u.license_plates || '').split(',').map(p => p.trim().toUpperCase()).filter(Boolean);
      u.plates = Array.from(new Set(plates));
      u.pemails = {};
      const pe = (u.plate_emails && typeof u.plate_emails === 'object') ? u.plate_emails : {};
      Object.keys(pe).forEach(k => {
        const key = String(k).trim().toUpperCase();
        if (key && pe[k] && u.plates.includes(key)) u.pemails[key] = String(pe[k]).trim();
      });
      u.bn = u.business_name || '';
      u.ph = u.phone || '';
      const split = deriveMobileBusinessPhone(u);
      u.mobile = split.mobile;
      u.bizPhone = split.business;
    });

    leasedUnits.forEach(u => {
      const split = deriveMobileBusinessPhone(u);
      u.mobile = split.mobile;
      u.bizPhone = split.business;
    });

    const first = editUnits[0] || leasedUnits[0] || null;
    activeId = first ? first.id : null;
  }

  function getUnit(id) {
    return editUnits.find(u => u.id === id) || leasedUnits.find(u => u.id === id) || null;
  }
  function isEditable(u) { return !!u && editUnits.includes(u); }

  // Emails the user may choose for "parking notice" of a plate in this unit.
  // OWNER units: primary + business emails of that unit.
  // TENANT units: business emails only (never expose the owner's address to a tenant).
  function emailPoolFor(u) {
    const map = new Map();
    const add = (e) => {
      const t = String(e || '').trim();
      const k = t.toLowerCase();
      if (t && !map.has(k)) map.set(k, t);
    };
    add(window.__bmsCtx?.user?.email);
    if (u) {
      if (u.my_role === 'OWNER') {
        splitEmails(u.primary_email).forEach(add);
        splitEmails(u.business_email).forEach(add);
      } else {
        splitEmails(u.business_email).forEach(add);
      }
    }
    return Array.from(map.values());
  }

  function emailOptionsHtml(u, selected, withNotSet) {
    const pool = emailPoolFor(u);
    const sel = String(selected || '').trim();
    if (sel && !pool.some(e => e.toLowerCase() === sel.toLowerCase())) pool.push(sel);
    let html = withNotSet ? '<option value="">— Not set —</option>' : '';
    html += pool.map(e => {
      const isSel = sel && e.toLowerCase() === sel.toLowerCase();
      return `<option value="${escapeHtml(e)}"${isSel ? ' selected' : ''}>${escapeHtml(e)}</option>`;
    }).join('');
    return html;
  }

  // ── Header / left panel ─────────────────────────────────
  function fillHeader() {
    const ctx = window.__bmsCtx || {};
    const name = ctx.name || ctx.profile?.full_name || 'User';
    const role = ctx.role || '';
    const email = ctx.user?.email || '';

    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set('myprofAvatar', getInitials(name));
    set('myprofRailName', name);
    set('myprofRailRole', getRoleLabel(role));
    // Insert a <wbr> after '@' so long emails wrap cleanly between the
    // local part and the domain instead of breaking mid-character.
    const emailEl = document.getElementById('myprofRailEmail');
    if (emailEl) {
      if (email) {
        const atIdx = email.indexOf('@');
        emailEl.innerHTML = atIdx === -1
          ? escapeHtml(email)
          : `${escapeHtml(email.slice(0, atIdx + 1))}<wbr>${escapeHtml(email.slice(atIdx + 1))}`;
      } else {
        emailEl.textContent = '—';
      }
    }
  }

  function setRailSuite(text) {
    const wrap = document.getElementById('myprofRailSuiteWrap');
    const el = document.getElementById('myprofRailSuite');
    if (!wrap || !el) return;
    if (text) {
      el.textContent = text;
      wrap.style.display = '';
    } else {
      wrap.style.display = 'none';
    }
  }

  // ── Error ───────────────────────────────────────────────
  function renderError(msg) {
    const body = document.getElementById('myProfileBody');
    if (body) {
      body.innerHTML = `<div style="padding:30px;text-align:center;color:#dc2626;font-size:15px">${escapeHtml(msg)}</div>`;
    }
  }

  // ── Shared blocks ───────────────────────────────────────
  function passwordBlock() {
    return `
      <button class="myprof-pw-btn" id="myprofPwBtn" type="button" onclick="myProfileTogglePw()">
        <span>Change Password</span>
        <span class="myprof-pw-arrow">›</span>
      </button>
      <div class="myprof-pw-panel" id="myprofPwPanel">
        <div class="myprof-field">
          <label class="myprof-label">Current Password</label>
          <input type="password" class="myprof-input" id="myprofPwCurrent" placeholder="Current password" autocomplete="current-password">
        </div>
        <div class="myprof-field">
          <label class="myprof-label">New Password</label>
          <input type="password" class="myprof-input" id="myprofPwNew" placeholder="At least 8 characters" autocomplete="new-password">
        </div>
        <div class="myprof-field">
          <label class="myprof-label">Confirm New Password</label>
          <input type="password" class="myprof-input" id="myprofPwConfirm" placeholder="Repeat new password" autocomplete="new-password">
        </div>
        <div class="myprof-pw-msg" id="myprofPwMsg"></div>
        <button class="myprof-pw-submit" type="button" onclick="myProfileChangePw()">Update Password</button>
      </div>
    `;
  }

  // ── Simple profile (Admin / Observer) ───────────────────
  function renderSimpleProfile() {
    const ctx = window.__bmsCtx || {};
    const role = ctx.role || '';
    const fullName = ctx.profile?.full_name || ctx.name || '';

    let infoNote = '';
    if (role === 'admin') {
      infoNote = `<div class="myprof-note">You manage all units. Use the <strong>Occupants</strong> page to view &amp; edit unit details.</div>`;
    } else if (role === 'observer') {
      infoNote = `<div class="myprof-note">Observer (Strata) accounts have read-only access.</div>`;
    }

    const body = document.getElementById('myProfileBody');
    if (!body) return;

    body.innerHTML = `
      ${infoNote}
      <div class="myprof-section">
        <div class="myprof-field">
          <label class="myprof-label">Full name</label>
          <input type="text" class="myprof-input" id="myprofName" value="${escapeHtml(fullName)}" placeholder="Your name">
        </div>
        ${passwordBlock()}
      </div>
    `;

    const footer = document.getElementById('myprofFooter');
    if (footer) footer.style.display = 'flex';
  }

  // ── Full profile (Owner / Tenant / Staff) ──────────────
  function renderFullProfile() {
    const ctx = window.__bmsCtx || {};
    const fullName = ctx.profile?.full_name || ctx.name || '';
    const bodyEl = document.getElementById('myProfileBody');
    const footer = document.getElementById('myprofFooter');

    if (myUnits.length === 0) {
      setRailSuite('');
      renderSimpleProfile();
      return;
    }

    setRailSuite(myUnits.map(u => u.unit).join(', '));

    const displayUnits = editUnits.concat(leasedUnits);

    // Staff only (registered under an Owner's unit): name + password
    if (displayUnits.length === 0) {
      const staffNote = `<div class="myprof-note warn">You are registered as Staff under the unit Owner. Vehicle registration is handled by the Owner of your unit.</div>`;
      bodyEl.innerHTML = staffNote + nameBlock(fullName, null) + `<div class="myprof-section">${passwordBlock()}</div>`;
      if (footer) footer.style.display = 'flex';
      return;
    }

    const flat = displayUnits.length === 1 && editUnits.length === 1;   // simple single-unit form
    const phonesForTop = flat ? { mobile: editUnits[0].mobile, business: editUnits[0].bizPhone } : null;

    bodyEl.innerHTML =
      nameBlock(fullName, phonesForTop) +
      `<div class="myprof-section">${passwordBlock()}</div>` +
      `<div id="myprofUnitArea"></div>`;

    renderUnitArea(flat);
    bindBodyEvents();
    if (footer) footer.style.display = 'flex';
  }

  function nameBlock(fullName, phonesOrNull) {
    const withPhone = phonesOrNull !== null;
    return `
      <div class="myprof-section">
        <div class="myprof-field">
          <label class="myprof-label">Full name</label>
          <input type="text" class="myprof-input" id="myprofName" value="${escapeHtml(fullName)}" placeholder="Your name">
        </div>
        ${withPhone ? `
        <div class="myprof-grid2" style="margin-top:12px">
          <div class="myprof-field">
            <label class="myprof-label">Mobile phone</label>
            <input type="tel" class="myprof-input" id="myprofMobile" value="${escapeHtml(phonesOrNull.mobile)}" placeholder="Mobile number">
          </div>
          <div class="myprof-field">
            <label class="myprof-label">Business phone</label>
            <input type="tel" class="myprof-input" id="myprofBizPhone" value="${escapeHtml(phonesOrNull.business)}" placeholder="Business/landline number">
          </div>
        </div>` : ''}
      </div>
    `;
  }

  // Tabs + active unit panel
  function renderUnitArea(flat) {
    const area = document.getElementById('myprofUnitArea');
    if (!area) return;
    const u = getUnit(activeId);
    if (!u) { area.innerHTML = ''; return; }

    let html = '';
    if (!flat) {
      const all = editUnits.concat(leasedUnits);
      html += `<div class="myprof-section-title" style="margin-top:20px">Your Units (${all.length})</div>`;
      html += `<div class="myprof-utabs">` + all.map(x => {
        const ed = isEditable(x);
        const badge = ed ? (x.my_role === 'OWNER' ? 'OWNER' : (x.my_role === 'STAFF' ? 'STAFF' : 'TENANT')) : '🔒 TENANT';
        return `<button type="button" class="myprof-utab${x.id === activeId ? ' on' : ''}${ed ? '' : ' lease'}" data-uid="${escapeHtml(x.id)}">${escapeHtml(x.unit)}<small>${badge}</small></button>`;
      }).join('') + `</div>`;
    }

    html += isEditable(u) ? renderEditPanel(u, flat) : renderLeasedCard(u);
    area.innerHTML = html;
  }

  function renderEditPanel(u, flat) {
    const note = flat
      ? `Phone, business name and vehicles apply to unit ${escapeHtml(u.unit)}`
      : '';
    return `
      <div class="myprof-section" data-uid="${escapeHtml(u.id)}">
        ${flat ? `
        <div class="myprof-field" style="margin-top:2px">
          <label class="myprof-label">Business name</label>
          <input type="text" class="myprof-input" id="myprofBusinessName" value="${escapeHtml(u.bn)}" placeholder="Business name">
        </div>
        <div class="myprof-section-help" style="margin-top:-8px">${note}</div>
        ` : `
        <div class="myprof-field">
          <label class="myprof-label">Business name</label>
          <input type="text" class="myprof-input" id="myprofBusinessName" value="${escapeHtml(u.bn)}" placeholder="Business name">
        </div>
        <div class="myprof-grid2" style="margin-top:12px">
          <div class="myprof-field">
            <label class="myprof-label">Mobile phone</label>
            <input type="tel" class="myprof-input" id="myprofMobile" value="${escapeHtml(u.mobile)}" placeholder="Mobile number">
          </div>
          <div class="myprof-field">
            <label class="myprof-label">Business phone</label>
            <input type="tel" class="myprof-input" id="myprofBizPhone" value="${escapeHtml(u.bizPhone)}" placeholder="Business/landline number">
          </div>
        </div>`}
        <div class="myprof-section-title">Business Vehicles (<span id="myprofVehCount">${u.plates.length}</span>)</div>
        <div class="myprof-section-help">Parking notices for each plate go to the email you choose.</div>
        <div class="myprof-vehicles-list" id="myprofVehList">
          ${u.plates.map(p => renderVehRow(u, p)).join('')}
        </div>
        <div class="myprof-veh-add-row">
          <input type="text" class="myprof-veh-input" id="myprofVehInput" placeholder="PLATE" maxlength="10" autocapitalize="characters" autocomplete="off">
          <select class="myprof-select" id="myprofVehEmail" aria-label="Notice email for new plate">
            ${emailOptionsHtml(u, window.__bmsCtx?.user?.email || '', false)}
          </select>
          <button class="myprof-veh-add-btn" type="button" data-action="add-vehicle">+ Add</button>
        </div>
      </div>
    `;
  }

  function renderLeasedCard(u) {
    const plates = (u.license_plates || '').split(',').map(p => p.trim().toUpperCase()).filter(Boolean);
    const pe = {};
    if (u.plate_emails && typeof u.plate_emails === 'object') {
      Object.keys(u.plate_emails).forEach(k => { pe[String(k).trim().toUpperCase()] = u.plate_emails[k]; });
    }
    const emails = splitEmails(u.business_email);
    const plateHtml = plates.length
      ? plates.map(p => `
          <div class="myprof-lease-plate-row">
            <span class="myprof-plate myprof-plate-sm">${escapeHtml(p)}</span>
            <span class="myprof-lease-pemail">${pe[p] ? escapeHtml(pe[p]) : '<i>No notice email</i>'}</span>
          </div>`).join('')
      : '<span class="myprof-lease-empty">None</span>';
    return `
      <div class="myprof-section-help">Leased out — the tenant manages these details. To change this, please contact Building Management.</div>
      <div class="myprof-lease-card">
        <div class="myprof-lease-head">
          <div class="myprof-unit-name">Unit ${escapeHtml(u.unit)}</div>
          <span class="myprof-unit-badge">TENANT</span>
          <span class="myprof-lease-lock">🔒 View only</span>
        </div>
        <div class="myprof-lease-grid" style="grid-template-columns:1fr 1fr 1fr">
          <div><small>Business</small><b>${escapeHtml(u.business_name || '—')}</b></div>
          <div><small>Mobile</small><b>${escapeHtml(u.mobile || '—')}</b></div>
          <div><small>Business phone</small><b>${escapeHtml(u.bizPhone || '—')}</b></div>
        </div>
        <div class="myprof-lease-veh"><small>Tenant email</small>${emails.length ? emails.map(e => `<b style="display:block">${escapeHtml(e)}</b>`).join('') : '<span class="myprof-lease-empty">—</span>'}</div>
        <div class="myprof-lease-veh" style="margin-top:12px"><small>Vehicles</small><div class="myprof-lease-plates">${plateHtml}</div></div>
      </div>
    `;
  }

  function renderVehRow(u, plate) {
    const safe = escapeHtml(plate);
    return `
      <div class="myprof-veh-row" data-plate="${safe}">
        <div class="myprof-plate">${safe}</div>
        <select class="myprof-select myprof-veh-email-sel" aria-label="Notice email for ${safe}">
          ${emailOptionsHtml(u, u.pemails[plate] || '', true)}
        </select>
        <button class="myprof-veh-remove" type="button" title="Remove" aria-label="Remove ${safe}">✕</button>
      </div>
    `;
  }

  // Read the visible inputs back into the active unit (before switching tabs / saving)
  function captureActive() {
    const u = getUnit(activeId);
    if (!isEditable(u)) return;
    const bn = document.getElementById('myprofBusinessName');
    const mobile = document.getElementById('myprofMobile');
    const biz = document.getElementById('myprofBizPhone');
    if (bn) u.bn = bn.value.trim();
    if (mobile) u.mobile = mobile.value.trim();
    if (biz) u.bizPhone = biz.value.trim();
    // Legacy combined field — still sent as "phone" so every other reader (emergency.js,
    // occupants.js, users.js, parking plate lookup, CSV export, the Tenant business_phone_emails
    // reconstruction in save_occupant_business_data) stays in sync without touching those files.
    if (mobile || biz) u.ph = [u.mobile, u.bizPhone].filter(Boolean).join(', ');
  }

  // One delegated listener set for the whole body (bound once)
  function bindBodyEvents() {
    const body = document.getElementById('myProfileBody');
    if (!body || body.dataset.bound === '1') return;
    body.dataset.bound = '1';

    body.addEventListener('click', function(e) {
      const tab = e.target.closest('.myprof-utab');
      if (tab) { window.myProfileSelectUnit(tab.dataset.uid); return; }
      const rm = e.target.closest('.myprof-veh-remove');
      if (rm) {
        const row = rm.closest('.myprof-veh-row');
        if (row) window.myProfileRemoveVehicle(row.dataset.plate);
        return;
      }
      if (e.target.closest('[data-action="add-vehicle"]')) window.myProfileAddVehicle();
    });

    body.addEventListener('change', function(e) {
      const sel = e.target.closest('.myprof-veh-email-sel');
      if (!sel) return;
      const row = sel.closest('.myprof-veh-row');
      const u = getUnit(activeId);
      if (!row || !isEditable(u)) return;
      const plate = row.dataset.plate;
      if (sel.value) u.pemails[plate] = sel.value;
      else delete u.pemails[plate];
    });

    body.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'myprofVehInput') {
        e.preventDefault();
        window.myProfileAddVehicle();
      }
    });
  }

  window.myProfileSelectUnit = function(unitId) {
    if (unitId === activeId) return;
    if (!getUnit(unitId)) return;
    captureActive();
    activeId = unitId;
    renderUnitArea(false);
  };

  // ── Add vehicle ─────────────────────────────────────────
  window.myProfileAddVehicle = function() {
    const u = getUnit(activeId);
    if (!isEditable(u)) return;
    const input = document.getElementById('myprofVehInput');
    if (!input) return;
    const raw = (input.value || '').trim().toUpperCase();
    if (!raw) return;
    const plate = raw.replace(/[^A-Z0-9]/g, '');
    if (!plate) {
      input.value = '';
      return;
    }

    // Already on one of my own units?
    const ownerUnitOfPlate = editUnits.find(x => x.plates.includes(plate))
      || leasedUnits.find(x => (x.license_plates || '').toUpperCase().split(',').map(p => p.trim()).includes(plate));
    if (ownerUnitOfPlate) {
      input.value = '';
      if (ownerUnitOfPlate === u) {
        const dup = document.querySelector(`.myprof-veh-row[data-plate="${plate}"]`);
        if (dup) {
          dup.classList.add('myprof-veh-flash');
          setTimeout(() => dup.classList.remove('myprof-veh-flash'), 600);
        }
        showSaveMsg('Already registered.', 'error', 2500);
      } else {
        showSaveMsg(`This plate is already registered on unit ${ownerUnitOfPlate.unit}.`, 'error', 3500);
      }
      return;
    }

    const myUnitNumbers = new Set(myUnits.map(x => String(x.unit)));
    const otherUnitMatch = allVehicles.find(v => {
      if (!v?.plate) return false;
      const vp = v.plate.replace(/\s/g, '').toUpperCase();
      return vp === plate && !myUnitNumbers.has(String(v.unit));
    });
    if (otherUnitMatch) {
      input.value = '';
      showSaveMsg(`This plate is already registered on another unit (${otherUnitMatch.unit}). Please contact Building Management.`, 'error', 4000);
      return;
    }

    const emailSel = document.getElementById('myprofVehEmail');
    const chosenEmail = (emailSel?.value || '').trim();

    u.plates.push(plate);
    if (chosenEmail) u.pemails[plate] = chosenEmail;

    const list = document.getElementById('myprofVehList');
    if (list) list.insertAdjacentHTML('beforeend', renderVehRow(u, plate));
    const count = document.getElementById('myprofVehCount');
    if (count) count.textContent = u.plates.length;
    input.value = '';
    input.focus();
  };

  window.myProfileRemoveVehicle = function(plate) {
    const u = getUnit(activeId);
    if (!isEditable(u)) return;
    const idx = u.plates.indexOf(plate);
    if (idx === -1) return;
    u.plates.splice(idx, 1);
    delete u.pemails[plate];
    const el = document.querySelector(`.myprof-veh-row[data-plate="${plate}"]`);
    if (el) el.remove();
    const count = document.getElementById('myprofVehCount');
    if (count) count.textContent = u.plates.length;
  };

  // ── Toggle password panel ───────────────────────────────
  window.myProfileTogglePw = function() {
    const btn = document.getElementById('myprofPwBtn');
    const panel = document.getElementById('myprofPwPanel');
    if (!btn || !panel) return;
    btn.classList.toggle('open');
    panel.classList.toggle('open');
  };

  // ── Change password ─────────────────────────────────────
  window.myProfileChangePw = async function() {
    const ctx = window.__bmsCtx;
    if (!ctx?.supabase || !ctx?.user?.email) return;

    const current = document.getElementById('myprofPwCurrent')?.value || '';
    const newPw = document.getElementById('myprofPwNew')?.value || '';
    const confirmPw = document.getElementById('myprofPwConfirm')?.value || '';
    const msgEl = document.getElementById('myprofPwMsg');

    if (newPw.length < 8) {
      showPwMsg(msgEl, 'New password must be at least 8 characters.', 'error');
      return;
    }
    if (newPw !== confirmPw) {
      showPwMsg(msgEl, 'New passwords do not match.', 'error');
      return;
    }

    showPwMsg(msgEl, 'Updating…', 'loading');

    try {
      const { error: signInError } = await ctx.supabase.auth.signInWithPassword({
        email: ctx.user.email,
        password: current
      });
      if (signInError) {
        showPwMsg(msgEl, 'Current password is incorrect.', 'error');
        return;
      }
      const { error: updateError } = await ctx.supabase.auth.updateUser({ password: newPw });
      if (updateError) {
        showPwMsg(msgEl, 'Failed: ' + updateError.message, 'error');
        return;
      }
      showPwMsg(msgEl, '✓ Password changed.', 'success');
      document.getElementById('myprofPwCurrent').value = '';
      document.getElementById('myprofPwNew').value = '';
      document.getElementById('myprofPwConfirm').value = '';
    } catch (err) {
      console.error('[my-profile] pw change error:', err);
      showPwMsg(msgEl, 'An error occurred.', 'error');
    }
  };

  function showPwMsg(el, msg, type) {
    if (!el) return;
    el.className = 'myprof-pw-msg show ' + type;
    el.textContent = msg;
  }

  // ── Save all ────────────────────────────────────────────
  window.myProfileSaveAll = async function() {
    const ctx = window.__bmsCtx;
    if (!ctx?.supabase || !ctx?.user?.email) return;
    const supabase = ctx.supabase;
    const role = ctx.role;

    const saveBtn = document.getElementById('myprofSaveBtn');
    if (saveBtn) saveBtn.disabled = true;

    showSaveMsg('Saving…', 'loading');

    try {
      // Tenant business details and profile name are saved atomically through the shared RPC.
      const nameInput = document.getElementById('myprofName');
      const newName = (nameInput?.value || '').trim();
      const hasTenantBusinessEdits = editUnits.some(u => u.my_role === 'TENANT');

      // Non-tenant profile edits keep the existing profile-only save path.
      if (newName.length >= 2 && !hasTenantBusinessEdits) {
        const { error: nameErr } = await supabase
          .from('profiles')
          .update({ full_name: newName })
          .eq('id', ctx.user.id);
        if (nameErr) {
          showSaveMsg('Name save failed: ' + nameErr.message, 'error', 4000);
          if (saveBtn) saveBtn.disabled = false;
          return;
        }
        if (ctx.profile) ctx.profile.full_name = newName;
        ctx.name = newName;
      }

      // Admin and non-unit Observers use the simple profile only.
      if (role === 'admin' || (role === 'observer' && !isUnitObserver)) {
        showSaveMsg('✓ Saved successfully.', 'success', 2500);
        if (saveBtn) saveBtn.disabled = false;
        if (window.showToast) window.showToast('Updated ✓');
        fillHeader();
        return;
      }

      // Leased-out units (owner_type='Tenant' at load) are view-only and never touched here.
      // Leased-out units are view-only and never touched here.
      captureActive();

      if (editUnits.length === 0) {
        showSaveMsg('✓ Saved successfully.', 'success', 2500);
        if (saveBtn) saveBtn.disabled = false;
        if (window.showToast) window.showToast('Updated ✓');
        fillHeader();
        myProfileDirty = false;
        if (pendingOccupantRealtimeRefresh) scheduleOccupantRealtimeRefresh();
        return;
      }

      for (const u of editUnits) {
        const plates = u.plates.slice();
        const pe = {};
        plates.forEach(p => { if (u.pemails[p]) pe[p] = u.pemails[p]; });
        const platesStr = plates.join(', ');

        if (u.my_role === 'TENANT') {
          const payload = {
            mode: 'tenant',
            business_name: u.bn || '',
            phone: u.ph || '',
            mobile_phone: u.mobile || '',
            business_phone: u.bizPhone || '',
            plates,
            plate_emails: pe
          };
          if (newName.length >= 2) payload.full_name = newName;

          const { data: saveResult, error: businessSaveError } = await supabase.rpc('save_occupant_business_data', {
            p_unit: u.unit,
            p_expected_updated_at: u.updated_at || null,
            p_payload: payload
          });
          if (businessSaveError) {
            showSaveMsg(`Unit ${u.unit} save failed: ${businessSaveError.message}`, 'error', 4000);
            if (saveBtn) saveBtn.disabled = false;
            return;
          }

          u.updated_at = saveResult?.updated_at || u.updated_at;
          u.business_name = u.bn || null;
          u.phone = u.ph || null;
          u.license_plates = saveResult?.license_plates ?? platesStr;
          u.plate_emails = saveResult?.plate_emails || pe;

          if (newName.length >= 2) {
            if (ctx.profile) ctx.profile.full_name = newName;
            ctx.name = newName;
          }
        } else {
          const upd = {
            business_name: u.bn || null,
            phone: u.ph || null,
            mobile_phone: u.mobile || null,
            business_phone: u.bizPhone || null,
            license_plates: platesStr || null,
            plate_emails: pe
          };
          if (u.my_role === 'OWNER') {
            upd.owner_type = 'Owner';
            upd.contact_person = newName || null;
          }

          const { error: upErr } = await supabase
            .from('occupants')
            .update(upd)
            .eq('id', u.id);
          if (upErr) {
            showSaveMsg(`Unit ${u.unit} save failed: ${upErr.message}`, 'error', 4000);
            if (saveBtn) saveBtn.disabled = false;
            return;
          }

          if (u.my_role === 'OWNER') {
            u.owner_type = 'Owner';
            u.contact_person = newName || null;
          }
          const ownerName = newName || u.bn || '';
          const { error: rpcErr } = await supabase.rpc('sync_vehicles', {
            p_unit: u.unit,
            p_owner_name: ownerName,
            p_plates: plates
          });
          if (rpcErr) {
            showSaveMsg(`Vehicle sync failed for unit ${u.unit}: ${rpcErr.message}`, 'error', 4000);
            if (saveBtn) saveBtn.disabled = false;
            return;
          }
        }

        u.business_name = u.bn || null;
        u.phone = u.ph || null;
        u.mobile_phone = u.mobile || null;
        u.business_phone = u.bizPhone || null;
        u.license_plates = platesStr || null;
        u.plate_emails = pe;
      }

      showSaveMsg('✓ Saved successfully.', 'success', 2500);
      if (saveBtn) saveBtn.disabled = false;
      if (window.showToast) window.showToast('Updated ✓');
      fillHeader();
      myProfileDirty = false;
      try { window.dispatchEvent(new Event('myprofile-saved')); } catch (e) {}
      if (pendingOccupantRealtimeRefresh) scheduleOccupantRealtimeRefresh();

    } catch (err) {
      console.error('[my-profile] save error:', err);
      showSaveMsg('An error occurred. Please try again.', 'error', 4000);
      if (saveBtn) saveBtn.disabled = false;
    }
  };

  // ── Save message ────────────────────────────────────────
  function showSaveMsg(msg, type, autoHide) {
    const el = document.getElementById('myprofSaveMsg');
    if (!el) return;
    el.className = 'myprof-save-msg show ' + type;
    el.textContent = msg;
    if (autoHide) {
      setTimeout(() => {
        el.classList.remove('show', 'success', 'error', 'loading');
        el.textContent = '';
      }, autoHide);
    }
  }

  // ── Helpers ─────────────────────────────────────────────
  function splitEmails(str) {
    return String(str || '').split(/[,;]/).map(e => e.trim()).filter(Boolean);
  }

  function getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function getRoleLabel(role) {
    const map = {
      'admin': 'Admin',
      'committee': 'Committee',
      'observer': 'Observer (Strata)',
      'owner': 'Owner',
      'tenant': 'Tenant (Staff)'
    };
    return map[role] || role || 'User';
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

})();

// ============================================================
// Sidebar/topbar role-badge display fix (display only, no DB change)
//
// There's no dedicated "Staff" login role — an Owner's own employee
// signs in with the same profiles.role = 'tenant' as an actual leased-
// unit Tenant business, so layout.js's updateUserUI() labels both
// "Tenant" in the sidebar/topbar badge. This distinguishes them for
// display: if this 'tenant' login is actually in an owner_type='Owner'
// unit's business_email (i.e. an Owner's Staff, not a real Tenant),
// relabel the badge to "Staff". Runs on every page (this file is
// imported by layout.js), independent of whether My Profile is opened.
// layout.js itself is left untouched.
// ============================================================
(function() {
  'use strict';

  function relabelBadges(label) {
    ['sbRole', 'topRole', 'topbarRole'].forEach(function(id) {
      const el = document.getElementById(id);
      if (el) el.textContent = label;
    });
  }

  async function checkStaffBadge(ctx) {
    if (!ctx || ctx.role !== 'tenant' || !ctx.supabase || !ctx.user?.email) return;
    try {
      const myEmail = ctx.user.email.toLowerCase();
      const { data, error } = await ctx.supabase
        .from('occupants')
        .select('business_email, owner_type');
      if (error || !data) return;
      const isOwnerStaff = data.some(function(o) {
        if (o.owner_type !== 'Owner') return false;
        return String(o.business_email || '')
          .split(/[,;]/)
          .map(function(e) { return e.trim().toLowerCase(); })
          .includes(myEmail);
      });
      if (isOwnerStaff) relabelBadges('Staff');
    } catch (e) {
      console.warn('[my-profile] staff-badge check failed:', e);
    }
  }

  function waitForCtx(triesLeft) {
    if (window.__bmsCtx) {
      checkStaffBadge(window.__bmsCtx);
      return;
    }
    if (triesLeft <= 0) return;
    setTimeout(function() { waitForCtx(triesLeft - 1); }, 150);
  }

  waitForCtx(40); // ~6s max wait for layout.js to finish initLayout()
})();
