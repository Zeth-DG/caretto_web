// Cloudflare Pages Function: proxy /api/* -> API en Render.
//
// Se despliega solo con Cloudflare Pages: el archivo vive en
// functions/api/[[path]].js (carpeta /functions en la raíz del repo).
// Requiere la variable de entorno API_ORIGIN configurada en Pages
// (Production y Preview), por ejemplo:
//   API_ORIGIN = https://caretto-api.onrender.com
//
// El navegador sigue haciendo fetch a /api/v1/... en el mismo origen HTTPS
// de Cloudflare Pages; esta Function reenvía la petición a Render por HTTPS.
// Así no hace falta CORS en Spring Boot. (El archivo _redirects de Pages no
// sirve para esto: Cloudflare Pages no permite proxy a dominios externos.)

const METHODS_WITHOUT_BODY = new Set(['GET', 'HEAD']);

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const origin = String(env.API_ORIGIN || '').trim().replace(/\/+$/, '');

  if (!origin) {
    return jsonError(
      500,
      'API_ORIGIN_MISSING',
      'Falta configurar API_ORIGIN en Cloudflare Pages.',
      url.pathname,
    );
  }

  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('content-length');

  const init = {
    method: request.method,
    headers,
    redirect: 'manual',
  };

  if (!METHODS_WITHOUT_BODY.has(request.method)) {
    init.body = await request.arrayBuffer();
  }

  let upstream;
  try {
    upstream = await fetch(`${origin}${url.pathname}${url.search}`, init);
  } catch (err) {
    return jsonError(
      502,
      'SERVICE_UNAVAILABLE',
      'No se pudo contactar con la API. Puede estar despertando.',
      url.pathname,
    );
  }

  const responseHeaders = new Headers();
  responseHeaders.set('content-type', upstream.headers.get('content-type') || 'application/json');
  responseHeaders.set('cache-control', 'no-store');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

function jsonError(status, code, message, path) {
  return new Response(JSON.stringify({
    timestamp: new Date().toISOString(),
    status,
    error: status === 502 ? 'Bad Gateway' : 'Internal Server Error',
    code,
    message,
    path,
  }), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}
