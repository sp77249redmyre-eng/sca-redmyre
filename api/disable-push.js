const { createClient } = require('@supabase/supabase-js');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' });
  }

  const supabaseUser = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    { global: { headers: { Authorization: authHeader } } }
  );

  let user;
  try {
    const { data, error } = await supabaseUser.auth.getUser();
    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid authentication' });
    }
    user = data.user;
  } catch (error) {
    return res.status(401).json({ error: 'Invalid authentication' });
  }

  const endpoint = typeof req.body?.endpoint === 'string'
    ? req.body.endpoint.trim()
    : '';

  if (endpoint && (!endpoint.startsWith('https://') || endpoint.length > 4096)) {
    return res.status(400).json({ error: 'Invalid Push endpoint' });
  }

  const supabaseAdmin = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  try {
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ push_enabled: false })
      .eq('id', user.id);
    if (profileError) throw profileError;

    const { error: ownDeleteError } = await supabaseAdmin
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id);
    if (ownDeleteError) throw ownDeleteError;

    let matchingDeviceRowsRemoved = 0;
    if (endpoint) {
      const { data: removedRows, error: endpointDeleteError } = await supabaseAdmin
        .from('push_subscriptions')
        .delete()
        .eq('subscription->>endpoint', endpoint)
        .select('user_id');
      if (endpointDeleteError) throw endpointDeleteError;
      matchingDeviceRowsRemoved = removedRows?.length || 0;
    }

    await supabaseAdmin.from('audit_logs').insert({
      action: 'push_device_disabled',
      user_email: user.email || 'unknown',
      details: {
        endpoint_provided: !!endpoint,
        matching_device_rows_removed: matchingDeviceRowsRemoved
      }
    });

    return res.status(200).json({
      success: true,
      matchingDeviceRowsRemoved
    });
  } catch (error) {
    console.error('[disable-push] Failed:', error);
    return res.status(500).json({ error: error.message || 'Failed to disable push' });
  }
};
