// Proxy de /api?query=... para o endpoint real do n8n.
// Configure a env var TARGET_API nas Settings do Cloudflare Pages:
// TARGET_API = https://meuenvelope-n8n.got.dev.br/webhook/events-api
// (Opcional) FORWARD_AUTH = "Bearer SEU_TOKEN"  -> se precisar injetar Authorization
// (Opcional) CACHE_TTL = "30"                   -> cache (s)

export async function onRequest(context: {
  request: Request;
  env: { TARGET_API: string; FORWARD_AUTH?: string; CACHE_TTL?: string };
}) {
  const { request, env } = context;

  const upstreamBase = (env.TARGET_API || "").replace(/\/$/, "");
  if (!upstreamBase) {
    return new Response("TARGET_API não configurado.", { status: 500 });
  }

  const reqUrl = new URL(request.url);
  const upstreamUrl = new URL(upstreamBase + reqUrl.search);

  const headers = new Headers(request.headers);

  // Se quiser esconder o token do front, injete via FORWARD_AUTH
  if (env.FORWARD_AUTH) {
    headers.set("Authorization", env.FORWARD_AUTH);
  }

  const init: RequestInit = {
    method: request.method,
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
  };

  const upstreamRes = await fetch(upstreamUrl.toString(), init);

  const resHeaders = new Headers(upstreamRes.headers);
  // Cache opcional
  const ttl = parseInt(env.CACHE_TTL || "0", 10);
  if (ttl > 0) {
    resHeaders.set("Cache-Control", `public, max-age=${ttl}`);
  } else {
    resHeaders.set("Cache-Control", "no-store");
  }
  // Evita repassar cookies se não precisar
  resHeaders.delete("set-cookie");

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    headers: resHeaders,
  });
}

// Preflight genérico (só é necessário se um dia liberar CORS para terceiros)
export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}