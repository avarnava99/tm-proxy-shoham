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

    // Check outbound IP (in parallel with the TM request)
    const startTime = Date.now();
    const [tmResponse, ipResult] = await Promise.allSettled([
      fetch(TM_BOOKING_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body,
      }),
      fetch('https://api.ipify.org?format=json').then(r => r.json()),
    ]);

    if (tmResponse.status === 'rejected') {
      throw tmResponse.reason;
    }

    const response = tmResponse.value;
    const responseText = await response.text();
    const elapsed = Date.now() - startTime;
    const outboundIp = ipResult.status === 'fulfilled' ? ipResult.value.ip : 'unknown';

    // Get the caller's IP from request headers
    const callerIp = request.headers.get('x-forwarded-for') ||
                     request.headers.get('cf-connecting-ip') ||
                     request.headers.get('x-real-ip') ||
                     'unknown';

    return new Response(responseText, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'text/xml',
        'Access-Control-Allow-Origin': '*',
        'X-Proxied-By': 'tm-proxy-deno',
        'X-Response-Size': String(responseText.length),
        'X-Elapsed-Ms': String(elapsed),
        'X-Has-WebSession': String(responseText.includes('WebSession')),
        'X-Body-Length': String(body.length),
        'X-Body-Preview': body.substring(0, 120).replace(/[^\x20-\x7E]/g, '?'),
        'X-Proxy-Outbound-IP': outboundIp,
        'X-Caller-IP': callerIp,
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
