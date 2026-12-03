const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-assessment-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function describeAppsScriptFailure(responseText: string, status: number) {
  if (/^\s*<!doctype html|^\s*<html/i.test(responseText)) {
    return `Apps Script returned an HTML page (HTTP ${status}). Confirm the web app is deployed for Anyone and GOOGLE_APPS_SCRIPT_URL is its /exec URL.`
  }
  return responseText.slice(0, 2000) || `Apps Script returned HTTP ${status} without a response body.`
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders })
  }

  const scriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')
  const scriptToken = Deno.env.get('GOOGLE_SHEETS_WEBHOOK_TOKEN')
  if (!scriptUrl || !scriptToken) {
    return Response.json({ error: 'Google Sheets integration is not configured' }, { status: 500, headers: corsHeaders })
  }

  try {
    const payload = await request.json()
    let record: Record<string, unknown>

    if (payload?.action === 'resend') {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
      const authorization = request.headers.get('Authorization')
      if (!supabaseUrl || !anonKey || !authorization) {
        return Response.json({ error: 'Admin authentication is required' }, { status: 401, headers: corsHeaders })
      }

      const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { apikey: anonKey, Authorization: authorization },
      })
      if (!authResponse.ok) {
        return Response.json({ error: 'Admin authentication is required' }, { status: 401, headers: corsHeaders })
      }
      const user = await authResponse.json()
      if (user?.app_metadata?.role !== 'admin') {
        return Response.json({ error: 'Administrator access is required' }, { status: 403, headers: corsHeaders })
      }

      const sessionId = payload?.session_id
      if (typeof sessionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) {
        return Response.json({ error: 'Invalid assessment session ID' }, { status: 400, headers: corsHeaders })
      }

      const sessionUrl = new URL(`${supabaseUrl}/rest/v1/assessment_sessions`)
      sessionUrl.searchParams.set('session_id', `eq.${sessionId}`)
      sessionUrl.searchParams.set('select', '*')
      const sessionResponse = await fetch(sessionUrl, {
        headers: { apikey: anonKey, Authorization: authorization },
      })
      if (!sessionResponse.ok) {
        const details = (await sessionResponse.text()).slice(0, 1000)
        return Response.json({ error: 'Could not load this assessment session', details }, { status: 502, headers: corsHeaders })
      }
      const sessions = await sessionResponse.json()
      if (!Array.isArray(sessions) || sessions.length === 0) {
        return Response.json({ error: 'Assessment session not found' }, { status: 404, headers: corsHeaders })
      }
      record = sessions[0]
      if (record.status !== 'complete') {
        return Response.json({ error: 'Only completed assessment sessions can be sent' }, { status: 409, headers: corsHeaders })
      }
      const sheetsResponse = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: scriptToken, record, action: 'resend' }),
      })
      const responseText = await sheetsResponse.text()
      let sheetsResult
      try {
        sheetsResult = JSON.parse(responseText)
      } catch {
        sheetsResult = null
      }
      if (!sheetsResponse.ok || sheetsResult?.ok !== true) {
        return Response.json({ error: 'Google Sheets sync failed', details: describeAppsScriptFailure(responseText, sheetsResponse.status) }, { status: 502, headers: corsHeaders })
      }
      return Response.json({ ok: true, result: sheetsResult }, { headers: corsHeaders })
    }

    const expectedSecret = Deno.env.get('ASSESSMENT_WEBHOOK_SECRET')
    const providedSecret = request.headers.get('x-assessment-webhook-secret')
    if (!expectedSecret || providedSecret !== expectedSecret) {
      return Response.json({ error: 'Unauthorized webhook' }, { status: 401, headers: corsHeaders })
    }

    const deleted = payload?.type === 'DELETE'
    record = deleted ? payload?.old_record : payload?.record
    if (!['INSERT', 'UPDATE', 'DELETE'].includes(payload?.type)
      || payload?.table !== 'assessment_sessions'
      || payload?.schema !== 'public'
      || !record?.session_id) {
      return Response.json({ error: 'Invalid assessment session event' }, { status: 400, headers: corsHeaders })
    }

    if (payload.type === 'INSERT' || (payload.type === 'UPDATE' && record.status !== 'complete')) {
      return Response.json({ ok: true, result: { skipped: 'Session progress stays in Supabase until completion' } }, { headers: corsHeaders })
    }

    const sheetsResponse = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: scriptToken, record, deleted }),
    })
    const responseText = await sheetsResponse.text()
    let sheetsResult
    try {
      sheetsResult = JSON.parse(responseText)
    } catch {
      sheetsResult = null
    }
    if (!sheetsResponse.ok || sheetsResult?.ok !== true) {
      return Response.json({ error: 'Google Sheets sync failed', details: describeAppsScriptFailure(responseText, sheetsResponse.status) }, { status: 502, headers: corsHeaders })
    }

    return Response.json({ ok: true, result: sheetsResult }, { headers: corsHeaders })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid webhook payload'
    return Response.json({ error: message }, { status: 400, headers: corsHeaders })
  }
})
