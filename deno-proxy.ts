/**
 * TravelMaster API Proxy — Deno Deploy
 *
 * Deploy on Deno Deploy (free, uses GCP infrastructure, NOT AWS).
 * Bypasses B&A's AWS IP blocking.
 *
 * Deploy: Push to GitHub, connect to Deno Deploy via dash.deno.com
 * OR: deployctl deploy --project=tm-proxy-shoham deno-proxy.ts
 */

const TM_BOOKING_URL = 'http://xml.travelmasterhotels.com/HOTELS_ASMX/TRAVEL/WEB_SERVICES/XML/eHotelsXML.asmx/ESRV_Basic_Method';
const PROXY_SECRET = Deno.env.get('PROXY_SECRET') || 'shoham-tm-proxy-2026';

Deno.serve(async (request: Request) => {
  // CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS, GET',
        'Access-Control-Allow-Headers': 'Content-Type, X-Proxy-Secret',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  // GET — health check
  if (request.method === 'GET') {
    let outboundIp = 'unknown';
    try {
      const ipRes = await fetch('https://api.ipify.org?format=json');
      const ipData = await ipRes.json();
      outboundIp = ipData.ip;
    } catch { /* ignore */ }

    return new Response(JSON.stringify({
      status: 'ok',
      outboundIp,
      runtime: 'deno-deploy',
      tmUrl: TM_BOOKING_URL,
    }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Validate proxy secret
  const secret = request.headers.get('X-Proxy-Secret');
  if (!secret || secret !== PROXY_SECRET) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await request.text();

    if (!body.includes('pxml=')) {
      return new Response(JSON.stringify({ error: 'Missing pxml parameter' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Forward to TravelMaster
    const startTime = Date.now();
    const tmResponse = await fetch(TM_BOOKING_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body,
    });

    const responseText = await tmResponse.text();
    const elapsed = Date.now() - startTime;

    return new Response(responseText, {
      status: tmResponse.status,
      headers: {
        'Content-Type': tmResponse.headers.get('Content-Type') || 'text/xml',
        'Access-Control-Allow-Origin': '*',
        'X-Proxied-By': 'tm-proxy-deno',
        'X-Response-Size': String(responseText.length),
        'X-Elapsed-Ms': String(elapsed),
        'X-Has-WebSession': String(responseText.includes('WebSession')),
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return new Response(
      JSON.stringify({ error: 'Proxy error', message: msg }),
      {
        status: 502,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
});
