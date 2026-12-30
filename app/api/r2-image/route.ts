import { NextRequest } from 'next/server';

import { coverWidthFor } from '@/lib/cover-image';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function validKey(key: string): boolean {
  return key.length > 0 && key.length <= 1024 && !key.startsWith('/') &&
    !/[\x00-\x1f\x7f\\]/.test(key) &&
    !key.split('/').some(part => !part || part === '.' || part === '..') &&
    /\.(?:jpe?g|png|webp|gif)$/i.test(key);
}

const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

// Scaled covers are kept in memory for an hour so the same card is not
// re-scaled for every visitor. Capped so it cannot grow without limit.
const RESIZED_CACHE_MAX_BYTES = 32 * 1024 * 1024;
const RESIZED_CACHE_TTL_MS = 60 * 60 * 1000;
const resizedCache = new Map<string, { body: Uint8Array<ArrayBuffer>; at: number }>();
let resizedCacheBytes = 0;

function cachedResize(id: string): Uint8Array<ArrayBuffer> | null {
  const hit = resizedCache.get(id);
  if (!hit) return null;
  if (Date.now() - hit.at > RESIZED_CACHE_TTL_MS) {
    resizedCache.delete(id);
    resizedCacheBytes -= hit.body.byteLength;
    return null;
  }
  return hit.body;
}

function rememberResize(id: string, body: Uint8Array<ArrayBuffer>) {
  if (body.byteLength > RESIZED_CACHE_MAX_BYTES / 8) return;
  const previous = resizedCache.get(id);
  if (previous) {
    resizedCache.delete(id);
    resizedCacheBytes -= previous.body.byteLength;
  }
  resizedCache.set(id, { body, at: Date.now() });
  resizedCacheBytes += body.byteLength;
  // Oldest entries go first.
  for (const [oldest, entry] of resizedCache) {
    if (resizedCacheBytes <= RESIZED_CACHE_MAX_BYTES) break;
    resizedCache.delete(oldest);
    resizedCacheBytes -= entry.body.byteLength;
  }
}

function imageResponse(body: BodyInit, type: string) {
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

// Stable public cover URL. R2 tokens and the private bucket stay on the API.
// With `&w=<width>` the cover is scaled down to the nearest allowed size.
export async function GET(request: NextRequest) {
  const key = request.nextUrl.searchParams.get('key') ?? '';
  if (!validKey(key)) return new Response('Invalid image key', { status: 400 });

  // Animated GIFs are sent as uploaded.
  const width = /\.gif$/i.test(key) ? null : coverWidthFor(request.nextUrl.searchParams.get('w'));
  const cacheId = `${width}:${key}`;
  if (width) {
    const cached = cachedResize(cacheId);
    if (cached) return imageResponse(cached, 'image/webp');
  }

  const backend = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const upstream = await fetch(
      `${backend}/r2-images/cover?key=${encodeURIComponent(key)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(20000) },
    );
    if (!upstream.ok || !upstream.body) {
      return new Response('Cover image unavailable', {
        status: upstream.status >= 400 ? upstream.status : 502,
      });
    }
    const type = upstream.headers.get('content-type') ?? '';
    if (!/^image\/(?:jpeg|png|webp|gif)$/.test(type)) {
      return new Response('Invalid image response', { status: 502 });
    }
    if (!width || type === 'image/gif') return imageResponse(upstream.body, type);

    const original = new Uint8Array(await upstream.arrayBuffer());
    if (original.byteLength > MAX_SOURCE_BYTES) return imageResponse(original, type);
    try {
      const { default: sharp } = await import('sharp');
      const resized = new Uint8Array(
        await sharp(original)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 78 })
          .toBuffer(),
      );
      rememberResize(cacheId, resized);
      return imageResponse(resized, 'image/webp');
    } catch (error) {
      // A cover that cannot be scaled is still shown, at its uploaded size.
      console.error('Cover resize failed; sending the original:', error);
      return imageResponse(original, type);
    }
  } catch {
    return new Response('Cover image unavailable', { status: 502 });
  }
}
