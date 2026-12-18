/**
 * Sanitizes arbitrary user/imported values into a clean, safe string.
 * Never throws on null, undefined, or non-string primitives.
 */
export function sanitizeText(
  input: unknown,
  options?: { maxLength?: number; fallback?: string; allowEmpty?: boolean }
): string {
  const maxLength = options?.maxLength ?? 120;
  const fallback = options?.fallback ?? '';
  const allowEmpty = options?.allowEmpty ?? true;

  if (input === null || input === undefined) {
    return fallback;
  }

  let raw = '';
  if (typeof input === 'string') {
    raw = input;
  } else if (typeof input === 'number' || typeof input === 'boolean') {
    raw = String(input);
  } else {
    return fallback;
  }

  // Remove control characters, HTML tags/angle brackets, and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);

  if (!cleaned && !allowEmpty) {
    return fallback;
  }

  return cleaned;
}

export function sanitizePositiveInt(input: unknown, fallback = 0, min = 0, max = 1_000_000): number {
  const num = typeof input === 'number' ? input : Number(input);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export function sanitizeImageDataUrl(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:image/svg+xml;charset=utf-8,') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return '';
}

export function truncateUtf8Bytes(input: string, maxBytes: number): string {
  if (maxBytes <= 0 || !input) return '';
  const encoder = new TextEncoder();
  if (encoder.encode(input).length <= maxBytes) return input;
  let out = '';
  let used = 0;
  for (const ch of input) {
    const chBytes = encoder.encode(ch).length;
    if (used + chBytes > maxBytes) break;
    out += ch;
    used += chBytes;
  }
  return out;
}

