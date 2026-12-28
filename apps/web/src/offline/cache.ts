export const catalog = 'fluengo-public-v1';
export function publicGet(url: string, method: string) {
  return (
    method === 'GET' &&
    /^\/api\/(?:courses(?:\?from=[\w-]+|\/[\w-]+(?:\/stories)?)?|(?:lessons|stories)\/[\w-]+)$/.test(
      url,
    )
  );
}

export async function readPublic(url: string, options: RequestInit, send: typeof fetch) {
  const cache = await caches.open(catalog).catch(() => undefined);
  const saved = await cache?.match(url).catch(() => undefined);
  const tag = saved?.headers.get('etag');
  let response: Response;
  try {
    response = await send(url, {
      ...options,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      headers: { ...options.headers, ...(tag && { 'If-None-Match': tag }) },
    });
  } catch (error) {
    if (saved) return saved;
    throw error;
  }
  if (saved && response.status === 304) return saved;
  const policy = response.headers.get('cache-control') ?? '';
  if (
    response.status === 200 &&
    response.headers.has('etag') &&
    /\bpublic\b/i.test(policy) &&
    !/private|no-store/i.test(policy) &&
    response.headers.get('content-type')?.includes('application/json')
  ) {
    await cache?.put(url, response.clone()).catch(() => undefined);
  } else if (saved && (response.ok || response.status === 404)) {
    await cache?.delete(url).catch(() => undefined);
  }
  return response;
}
