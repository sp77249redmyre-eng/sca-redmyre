const { createClient } = require('@supabase/supabase-js');

// 에러 로깅 헬퍼 — audit_logs에 자동 기록
async function logError(supabase, errorMsg, details = {}) {
  try {
    await supabase.from('audit_logs').insert({
      action: 'api_error',
      user_email: 'system',
      details: {
        function: 'admin-edit-profile',
        error: errorMsg,
        ...details,
      },
    });
  } catch (e) {
    console.error('[logError] failed:', e);
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { user_id, new_name, new_unit, new_email, new_phone, role, committee_position } = req.body;
  const hasCommitteePosition = Object.prototype.hasOwnProperty.call(req.body || {}, 'committee_position');

  if (!user_id) {
    return res.status(400).json({ error: 'Missing user_id' });
  }

  // 입력 정규화
  const cleanName = (new_name || '').trim() || null;
  const cleanUnit = (new_unit || '').trim() || null;
  const cleanEmail = (new_email || '').toLowerCase().trim() || null;
  const cleanPhone = (new_phone || '').trim() || null;
  const cleanCommitteePosition = hasCommitteePosition
    ? (String(committee_position || '').trim() || null)
    : null;
  const allowedCommitteePositions = ['Chairman', 'Treasurer', 'Secretary', 'Committee Member'];

  if (hasCommitteePosition && cleanCommitteePosition && !allowedCommitteePositions.includes(cleanCommitteePosition)) {
    return res.status(400).json({ error: 'Invalid Committee Position' });
  }

  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  // 🔒 Admin 권한 검증
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  try {
    const token = authHeader.substring(7);
    const supabaseUser = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );
    const { data: { user: currentUser } } = await supabaseUser.auth.getUser();
    if (!currentUser) {
      return res.status(401).json({ error: 'Invalid authentication' });
    }

    // 🔒 자기 자신 이메일 변경 방지
    if (currentUser.id === user_id && cleanEmail) {
      return res.status(400).json({ error: 'Cannot change your own email. Please contact another administrator or use Supabase directly.' });
    }

    // Admin role 확인
    const { data: currentProfile } = await supabaseUser
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (!currentProfile || currentProfile.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
  } catch (authErr) {
    console.warn('[admin-edit-profile] Auth check failed:', authErr);
    return res.status(401).json({ error: 'Invalid authentication' });
  }

  const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  try {
    // 1. 변경 대상 사용자의 현재 정보 조회
    const { data: targetProfile, error: targetErr } = await supabaseAdmin
      .from('profiles')
      .select('email, full_name, unit, role, phone, committee_position')
      .eq('id', user_id)
      .maybeSingle();

    if (targetErr) throw targetErr;
    if (!targetProfile) {
      return res.status(404).json({ error: 'User not found' });
    }

    const oldEmail = targetProfile.email?.toLowerCase() || null;
    const oldName = targetProfile.full_name || null;
    const oldUnit = targetProfile.unit || null;
    const oldPhone = targetProfile.phone || null;
    const userRole = role || targetProfile.role;

    // 변경 여부 체크
    const nameChanged = cleanName !== null && cleanName !== oldName;
    const unitChanged = cleanUnit !== oldUnit;
    const emailChanged = cleanEmail !== null && cleanEmail !== oldEmail;
    const phoneChanged = cleanPhone !== oldPhone;
    const committeePositionChanged = hasCommitteePosition
      && cleanCommitteePosition !== (targetProfile.committee_position || null);

    // 2. 새 이메일 중복 검증
    if (emailChanged) {
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (existingProfile && existingProfile.id !== user_id) {
        return res.status(409).json({ error: 'This email is already used by another user' });
      }
    }

    // 3. cleanUnit이 occupants에 실제로 있는지 사전 검증
    //    CORRECTION 2026-12-10: 기존엔 unitChanged(=드롭다운에서 값이 "바뀌었을 때"만)로 게이트돼 있어서,
    //    profiles.unit이 이미 occupants 실제 위치와 어긋나 있는 상태에서 "같은 값"으로 재저장하면
    //    이 블록과 아래 6-B 동기화가 통째로 스킵되고도 성공 메시지가 떠서 불일치가 조용히 남는 버그가 있었음
    //    (Test Jacob 1B→occupants / profiles.unit=4C 불일치 건으로 발견). unitChanged 조건을 제거하고
    //    매 저장마다 occupants 실제 상태를 맞추도록(self-healing) 변경.
    let newOccRow = null;
    const shouldSyncUnit = !!cleanUnit && ['owner', 'committee', 'tenant'].includes(userRole);
    if (shouldSyncUnit) {
      const { data: occRow } = await supabaseAdmin
        .from('occupants')
        .select('id, primary_email, business_email, unit')
        .eq('unit', cleanUnit)
        .maybeSingle();

      if (!occRow) {
        return res.status(409).json({
          error: `Unit ${cleanUnit} not found in occupants. Please create the unit in the Occupants page first.`
        });
      }
      newOccRow = occRow;
    }

    // ───────────────────────────────────────
    // 변경 시작
    // ───────────────────────────────────────

    // 4. Auth 이메일 변경
    if (emailChanged) {
      const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(
        user_id,
        { email: cleanEmail, email_confirm: true }
      );
      if (authUpdateErr) {
        return res.status(500).json({ error: 'Failed to update auth email: ' + authUpdateErr.message });
      }
    }

    // 5. profiles 업데이트
    const profileUpdate = {};
    if (nameChanged) profileUpdate.full_name = cleanName;
    if (unitChanged) profileUpdate.unit = cleanUnit;
    if (emailChanged) profileUpdate.email = cleanEmail;
    if (phoneChanged) profileUpdate.phone = cleanPhone;
    if (committeePositionChanged) profileUpdate.committee_position = cleanCommitteePosition;

    if (Object.keys(profileUpdate).length > 0) {
      const { error: profileUpdateErr } = await supabaseAdmin
        .from('profiles')
        .update(profileUpdate)
        .eq('id', user_id);

      if (profileUpdateErr) {
        if (emailChanged) {
          try {
            await supabaseAdmin.auth.admin.updateUserById(user_id, { email: oldEmail, email_confirm: true });
          } catch (rollbackErr) {
            console.error('[admin-edit-profile] Auth rollback failed:', rollbackErr);
          }
        }
        return res.status(500).json({ error: 'Failed to update profile: ' + profileUpdateErr.message });
      }
    }

    // ───────────────────────────────────────
    // 6. occupants 동기화
    // ───────────────────────────────────────
    let occupantsChanges = { name_synced: 0, email_replaced: 0, unit_removed: 0, unit_added: 0 };

    // 6-A. 이메일 변경 → 모든 occupants 행에서 옛 이메일 → 새 이메일 교체
    //      이름 변경 → primary_email로 등록된 행의 contact_person 동기화
    if (emailChanged || nameChanged) {
      const { data: occs } = await supabaseAdmin
        .from('occupants')
        .select('id, unit, primary_email, business_email, contact_person');

      for (const o of (occs || [])) {
        let needsUpdate = false;
        let newPrimary = o.primary_email;
        let newBusiness = o.business_email;
        let newContactPerson = o.contact_person;

        if (emailChanged && o.primary_email) {
          const list = o.primary_email.split(/[,;]/).map(e => e.trim()).filter(Boolean);
          const replaced = list.map(e => e.toLowerCase() === oldEmail ? cleanEmail : e);
          const dedupLower = new Set();
          const final = replaced.filter(e => {
            const lower = e.toLowerCase();
            if (dedupLower.has(lower)) return false;
            dedupLower.add(lower);
            return true;
          });
          if (final.join(', ') !== list.join(', ')) {
            newPrimary = final.length > 0 ? final.join(', ') : null;
            needsUpdate = true;
            occupantsChanges.email_replaced++;
          }
        }

        if (emailChanged && o.business_email) {
          const list = o.business_email.split(/[,;]/).map(e => e.trim()).filter(Boolean);
          const replaced = list.map(e => e.toLowerCase() === oldEmail ? cleanEmail : e);
          const dedupLower = new Set();
          const final = replaced.filter(e => {
            const lower = e.toLowerCase();
            if (dedupLower.has(lower)) return false;
            dedupLower.add(lower);
            return true;
          });
          if (final.join(', ') !== list.join(', ')) {
            newBusiness = final.length > 0 ? final.join(', ') : null;
            needsUpdate = true;
            occupantsChanges.email_replaced++;
          }
        }

        // 이름 동기화 — primary_email로 등록된 행만 contact_person 변경
        if (nameChanged) {
          const checkPrimary = (newPrimary || '').split(/[,;]/).map(e => e.trim().toLowerCase()).filter(Boolean);
          const targetEmailForCheck = emailChanged ? cleanEmail : oldEmail;
          if (targetEmailForCheck && checkPrimary.includes(targetEmailForCheck)) {
            if (newContactPerson !== cleanName) {
              newContactPerson = cleanName;
              needsUpdate = true;
              occupantsChanges.name_synced++;
            }
          }
        }

        if (needsUpdate) {
          const updateObj = {};
          if (newPrimary !== o.primary_email) updateObj.primary_email = newPrimary;
          if (newBusiness !== o.business_email) updateObj.business_email = newBusiness;
          if (newContactPerson !== o.contact_person) updateObj.contact_person = newContactPerson;

          const { error: updErr } = await supabaseAdmin
            .from('occupants')
            .update(updateObj)
            .eq('id', o.id);
          if (updErr) {
            console.warn(`[admin-edit-profile] occupants update failed for ${o.id}:`, updErr);
          }
        }
      }
    }

    // 6-B. Unit 동기화 — "값이 바뀌었는지"가 아니라 "실제 occupants 상태"를 기준으로 매번 맞춘다.
    //      CORRECTION 2026-12-10: 기존엔 unitChanged + oldUnit(=profiles.unit의 이전 값)만 보고
    //      옛 유닛에서만 제거했는데, profiles.unit 자체가 이미 실제 occupants 위치와 어긋나 있으면
    //      (oldUnit이 틀린 유닛을 가리킴) 진짜 등록된 유닛에서는 제거가 안 되고 조용히 넘어가는 문제가 있었음.
    //      이제 oldUnit과 무관하게, cleanUnit(목표 유닛)을 제외한 모든 occupants 행을 스캔해서
    //      targetEmail이 남아있으면 전부 제거하고, 목표 유닛에만 등록되어 있도록 매 저장마다 자가 교정한다.
    if (shouldSyncUnit) {
      const targetEmail = emailChanged ? cleanEmail : oldEmail;
      if (targetEmail && newOccRow) {
        // 6-B-1. cleanUnit이 아닌 다른 모든 occupants 행에서 이 이메일을 전부 제거 (실제 위치 기준, oldUnit 신뢰 안 함)
        const { data: otherOccs } = await supabaseAdmin
          .from('occupants')
          .select('id, unit, primary_email, business_email')
          .neq('unit', cleanUnit);

        for (const o of (otherOccs || [])) {
          let needsUpdate = false;
          let newPrimary = o.primary_email;
          let newBusiness = o.business_email;

          if (o.primary_email) {
            const list = o.primary_email.split(/[,;]/).map(e => e.trim()).filter(Boolean);
            const filtered = list.filter(e => e.toLowerCase() !== targetEmail.toLowerCase());
            if (filtered.length !== list.length) {
              newPrimary = filtered.length > 0 ? filtered.join(', ') : null;
              needsUpdate = true;
            }
          }

          if (o.business_email) {
            const list = o.business_email.split(/[,;]/).map(e => e.trim()).filter(Boolean);
            const filtered = list.filter(e => e.toLowerCase() !== targetEmail.toLowerCase());
            if (filtered.length !== list.length) {
              newBusiness = filtered.length > 0 ? filtered.join(', ') : null;
              needsUpdate = true;
            }
          }

          if (needsUpdate) {
            await supabaseAdmin
              .from('occupants')
              .update({ primary_email: newPrimary, business_email: newBusiness })
              .eq('id', o.id);
            occupantsChanges.unit_removed++;
          }
        }

        // 6-B-2. 목표 unit에 이메일 추가(없으면) — 같은 행 안에서 반대쪽 필드에도 남아있으면
        //         같이 지운다 (role이 owner↔tenant로 바뀔 때 두 필드에 중복 등록되던 버그 수정,
        //         2026-12-10 라이브 테스트로 발견: 6-B-1은 '다른 unit'만 청소하고 같은 unit
        //         행 안에서의 필드 이동은 청소하지 않고 있었음).
        const { data: freshOcc } = await supabaseAdmin
          .from('occupants')
          .select('id, primary_email, business_email')
          .eq('id', newOccRow.id)
          .maybeSingle();

        const targetField = (userRole === 'tenant') ? 'business_email' : 'primary_email';
        const correctOtherField = targetField === 'primary_email' ? 'business_email' : 'primary_email';

        const currentValue = freshOcc?.[targetField] || '';
        const existingEmails = currentValue.split(/[,;]/).map(e => e.trim()).filter(Boolean);
        const existingLower = existingEmails.map(e => e.toLowerCase());

        const updateObj2 = {};

        if (!existingLower.includes(targetEmail.toLowerCase())) {
          const newList = [...existingEmails, targetEmail];
          updateObj2[targetField] = newList.join(', ');
          occupantsChanges.unit_added++;
        }

        const otherValue = freshOcc?.[correctOtherField] || '';
        if (otherValue) {
          const otherList = otherValue.split(/[,;]/).map(e => e.trim()).filter(Boolean);
          const otherFiltered = otherList.filter(e => e.toLowerCase() !== targetEmail.toLowerCase());
          if (otherFiltered.length !== otherList.length) {
            updateObj2[correctOtherField] = otherFiltered.length > 0 ? otherFiltered.join(', ') : null;
            occupantsChanges.unit_removed++;
          }
        }

        if (Object.keys(updateObj2).length > 0) {
          await supabaseAdmin
            .from('occupants')
            .update(updateObj2)
            .eq('id', newOccRow.id);
        }
      }
    }

    // 6-C. Committee 플래그/직책 동기화
    //      occupants.committee_role는 Users 페이지에서 Committee Position을 바꿔도
    //      이 API가 한 번도 갱신해주지 않아서 Occupants 페이지엔 항상 'Committee Member'
    //      기본값만 보이던 버그 수정 (2026-12-10 Role 동기화 버그와 같은 계열).
    occupantsChanges.committee_synced = false;
    if (shouldSyncUnit && newOccRow) {
      if (userRole === 'committee') {
        const { error: commErr } = await supabaseAdmin
          .from('occupants')
          .update({ is_committee: true, committee_role: cleanCommitteePosition || 'Committee Member' })
          .eq('id', newOccRow.id);
        if (!commErr) occupantsChanges.committee_synced = true;
      } else {
        // committee에서 다른 role로 바뀐 경우, 그 unit에 남은 다른 committee 프로필이 없으면 플래그 해제
        const { data: occNow } = await supabaseAdmin
          .from('occupants')
          .select('id, is_committee, primary_email')
          .eq('id', newOccRow.id)
          .maybeSingle();
        if (occNow?.is_committee) {
          const remainingEmails = (occNow.primary_email || '').split(/[,;]/).map(e => e.trim().toLowerCase()).filter(Boolean);
          let remainingCommitteeProfile = null;
          if (remainingEmails.length) {
            const { data: remainingProfiles } = await supabaseAdmin
              .from('profiles')
              .select('email, role, committee_position')
              .in('email', remainingEmails);
            remainingCommitteeProfile = (remainingProfiles || []).find(p => p.role === 'committee') || null;
          }
          if (remainingCommitteeProfile) {
            // 다른 committee 멤버가 같은 unit에 남아있으면, committee_role을 그 사람의
            // 직책으로 다시 맞춘다 (방금 바뀐 사람의 옛 직책이 그대로 남지 않도록).
            const { error: refreshErr } = await supabaseAdmin
              .from('occupants')
              .update({ is_committee: true, committee_role: remainingCommitteeProfile.committee_position || 'Committee Member' })
              .eq('id', newOccRow.id);
            if (!refreshErr) occupantsChanges.committee_synced = true;
          } else {
            const { error: clearErr } = await supabaseAdmin
              .from('occupants')
              .update({ is_committee: false, committee_role: null })
              .eq('id', newOccRow.id);
            if (!clearErr) occupantsChanges.committee_synced = true;
          }
        }
      }
    }

    return res.status(200).json({
      success: true,
      changes: {
        name_changed: nameChanged,
        unit_changed: unitChanged,
        email_changed: emailChanged,
        phone_changed: phoneChanged,
        committee_position_changed: committeePositionChanged,
        old_email: oldEmail,
        new_email: emailChanged ? cleanEmail : null,
        old_unit: oldUnit,
        new_unit: unitChanged ? cleanUnit : null
      },
      occupants_sync: occupantsChanges
    });

  } catch (err) {
    console.error('[admin-edit-profile] error:', err);
    // 사용자 정보 변경 실패 audit 기록
    await logError(supabaseAdmin, err.message || String(err), {
      type: 'profile_edit_failed',
      user_id,
      stack: err.stack,
    });
    return res.status(500).json({ error: err.message });
  }
};
