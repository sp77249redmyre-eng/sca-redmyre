const webpush = require('web-push');
const { createClient } = require('@supabase/supabase-js');

webpush.setVapidDetails(
  process.env.VAPI_SUBJECT || 'mailto:admin@redmyre.com.au',
  process.env.VAPI_PUBLIC_KEY,
  process.env.VAPI_PRIVATE_KEY
);

// 에러 로깅 헬퍼 — audit_logs에 자동 기록
async function logError(supabase, errorMsg, details = {}) {
  try {
    await supabase.from('audit_logs').insert({
      action: 'api_error',
      user_email: 'system',
      details: {
        function: 'send-push',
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

  // 🔒 로그인 검증 — Authorization 토큰 (2026-12-06 추가, 기존 발송 로직/호출부는 전혀 무변경)
  // 주의: admin뿐 아니라 owner/tenant/committee/observer도 이 API를 정상적으로 호출함
  // (예: 입주자가 민원 등록 시 admin에게 알림). 그래서 role 제한은 걸지 않고
  // "로그인된 사용자인가"만 확인 — 로그인 전혀 안 한 외부인의 호출만 차단함.
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  const supabaseUser = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    { global: { headers: { Authorization: authHeader } } }
  );

  let callerRole = null;
  try {
    const { data: { user: currentUser }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !currentUser) {
      return res.status(401).json({ error: 'Invalid authentication' });
    }

    // 🔒 발신 대상 권한 검증 (2026-12-06 추가) — 로그인 여부만으로는 부족함:
    // 로그인된 아무 사용자나 임의의 user_id/role을 지정해 보낼 수 있으면 안 됨.
    // admin/committee가 아닌 일반 사용자(owner/tenant/observer)는 실제 UI에서 쓰는
    // 두 패턴만 허용: target_role:'admin' (민원 등록/답글 시 관리자 알림) 또는
    // 타겟 없는 전체 발송(주차 위반 신고, 전 입주민 공지 — parking.js 기존 동작).
    // user_id 지정, target_roles 배열, target_role:'admin' 이외 값은 admin/committee만 가능.
    const { data: currentProfile } = await supabaseUser
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .maybeSingle();
    callerRole = currentProfile?.role || null;
  } catch (authErr) {
    console.warn('[send-push] Auth check failed:', authErr);
    return res.status(401).json({ error: 'Invalid authentication' });
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  try {
    const { title, message, target_role, target_roles, user_id, url } = req.body;

    const isPrivileged = callerRole === 'admin' || callerRole === 'committee';
    if (!isPrivileged && (user_id || target_roles || (target_role && target_role !== 'admin'))) {
      return res.status(403).json({ error: 'Not authorized to target this recipient' });
    }

    let query = supabase
      .from('push_subscriptions')
      .select('user_id, subscription');

    if (user_id) {
      // 2026-12-08: 다른 타겟 경로(target_role/target_roles/전체발송)는 전부 profiles.push_enabled=true
      // 필터가 걸려있는데 user_id 직접 지정 경로만 빠져있었음 — 꺼놓은 사용자한테 남은 구독
      // 기록이 있으면 계속 발송되던 버그. 여기도 동일하게 push_enabled 체크 추가.
      const { data: targetProfile } = await supabase
        .from('profiles')
        .select('push_enabled')
        .eq('id', user_id)
        .maybeSingle();

      if (!targetProfile?.push_enabled) {
        return res.status(200).json({ success: true, sent: 0 });
      }

      query = query.eq('user_id', user_id);
    } else if (target_roles && Array.isArray(target_roles)) {
      const { data: users } = await supabase
        .from('profiles')
        .select('id')
        .in('role', target_roles)
        .eq('push_enabled', true);

      const ids = users?.map(u => u.id) || [];
      if (ids.length === 0) return res.status(200).json({ success: true, sent: 0 });
      query = query.in('user_id', ids);
    } else if (target_role) {
      const { data: users } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', target_role)
        .eq('push_enabled', true);

      const ids = users?.map(u => u.id) || [];

      if (ids.length === 0) {
        return res.status(200).json({ success: true, sent: 0 });
      }

      query = query.in('user_id', ids);
    } else {
      const { data: users } = await supabase
        .from('profiles')
        .select('id')
        .eq('push_enabled', true);

      const ids = users?.map(u => u.id) || [];

      if (ids.length === 0) {
        return res.status(200).json({ success: true, sent: 0 });
      }

      query = query.in('user_id', ids);
    }

    const { data: subscriptions } = await query;

    let sent = 0;
    let failedCount = 0;
    const failures = [];

    for (const row of subscriptions || []) {
      try {
        await webpush.sendNotification(
          row.subscription,
          JSON.stringify({
            title,
            body: message,
            url: url || '/'
          })
        );
        sent++;
      } catch (err) {
        console.log('PUSH ERROR:', err.statusCode, err.message, err.body);
        failedCount++;
        // 410/404는 정상 (사용자가 앱 삭제 등) — 자동 정리
        if (err.statusCode === 410 || err.statusCode === 404) {
          try { await supabase.from('push_subscriptions').delete().eq('user_id', row.user_id); } catch {}
        } else {
          // 진짜 에러 → 모음
          failures.push({
            user_id: row.user_id,
            statusCode: err.statusCode,
            message: err.message,
          });
        }
      }
    }

    // 진짜 에러가 있었으면 audit_logs에 기록
    if (failures.length > 0) {
      await logError(supabase, `${failures.length} push notifications failed`, {
        title,
        target_role,
        target_roles,
        user_id,
        sent_count: sent,
        failed_count: failures.length,
        failures: failures.slice(0, 5), // 처음 5개만
      });
    }

    // Record the recipient account(s) for every push dispatch so future
    // notifications can be traced to the exact BMS user(s).
    try {
      const recipientIds = [...new Set((subscriptions || []).map(row => row.user_id).filter(Boolean))];
      let recipientProfiles = [];
      if (recipientIds.length) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id,email,role,push_enabled')
          .in('id', recipientIds);
        recipientProfiles = profileRows || [];
      }

      await supabase.from('audit_logs').insert({
        action: 'push_dispatch',
        user_email: 'system',
        user_role: 'system',
        details: {
          title: title || '',
          target_role: target_role || null,
          target_roles: Array.isArray(target_roles) ? target_roles : null,
          requested_user_id: user_id || null,
          sent,
          failed: failedCount,
          recipients: recipientProfiles.map(profile => ({
            user_id: profile.id,
            email: profile.email,
            role: profile.role,
            push_enabled: profile.push_enabled
          }))
        }
      });
    } catch (auditError) {
      console.warn('[send-push] Dispatch audit failed:', auditError);
    }

    return res.status(200).json({ success: true, sent, failed: failedCount });
  } catch (e) {
    // 전체 처리 실패
    await logError(supabase, e.message || String(e), {
      stack: e.stack,
    });
    return res.status(500).json({ error: e.message || 'Push send failed' });
  }
};
