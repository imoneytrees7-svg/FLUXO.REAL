import type { NextRequest } from 'next/server';

export type LimitedBodyResult =
  | { ok: true; body: Buffer }
  | { ok: false; status: 400 | 413 };

export async function readLimitedBody(request: NextRequest, maxBytes: number): Promise<LimitedBodyResult> {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) return { ok: false, status: 413 };

  if (!request.body) return { ok: true, body: Buffer.alloc(0) };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }
  return { ok: true, body: Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))) };
}

export async function readLimitedJson(request: NextRequest, maxBytes: number) {
  const result = await readLimitedBody(request, maxBytes);
  if (!result.ok) return result;
  try {
    return { ok: true as const, value: JSON.parse(result.body.toString('utf8')) as unknown };
  } catch {
    return { ok: false as const, status: 400 as const };
  }
}
