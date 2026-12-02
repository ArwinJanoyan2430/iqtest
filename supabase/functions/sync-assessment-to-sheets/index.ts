const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-assessment-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: corsHeaders })
  }

  const expectedSecret = Deno.env.get('ASSESSMENT_WEBHOOK_SECRET')
  const providedSecret = request.headers.get('x-assessment-webhook-secret')
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return Response.json({ error: 'Unauthorized webhook' }, { status: 401, headers: corsHeaders })
  }

  const scriptUrl = Deno.env.get('GOOGLE_APPS_SCRIPT_URL')
  const scriptToken = Deno.env.get('GOOGLE_SHEETS_WEBHOOK_TOKEN')
  if (!scriptUrl || !scriptToken) {
    return Response.json({ error: 'Google Sheets integration is not configured' }, { status: 500, headers: corsHeaders })
  }

  try {
    const payload = await request.json()
    const deleted = payload?.type === 'DELETE'
    const record = deleted ? payload?.old_record : payload?.record
    if (!['INSERT', 'UPDATE', 'DELETE'].includes(payload?.type)
      || payload?.table !== 'assessment_sessions'
      || payload?.schema !== 'public'
      || !record?.session_id) {
      return Response.json({ error: 'Invalid assessment session event' }, { status: 400, headers: corsHeaders })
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
      return Response.json({ error: 'Google Sheets sync failed', details: responseText }, { status: 502, headers: corsHeaders })
    }

    return Response.json({ ok: true, result: sheetsResult }, { headers: corsHeaders })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid webhook payload'
    return Response.json({ error: message }, { status: 400, headers: corsHeaders })
  }
})
