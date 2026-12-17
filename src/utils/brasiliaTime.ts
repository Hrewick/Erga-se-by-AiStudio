const BRASILIA_TZ = 'America/Sao_Paulo';
const UTC_MINUS_3_MS = -3 * 60 * 60 * 1000;

export interface BrasiliaDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateStr: string;
  clockStr: string;
}

/**
 * Extracts calendar and clock components strictly in America/Sao_Paulo (UTC-3),
 * independent of the host device or browser local timezone.
 */
export function getBrasiliaParts(nowMs: number = Date.now()): BrasiliaDateParts {
  try {
    const dtf = new Intl.DateTimeFormat('en-CA', {
      timeZone: BRASILIA_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = dtf.formatToParts(new Date(nowMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        map[p.type] = p.value;
      }
    }

    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const minute = Number(map.minute);
    const second = Number(map.second);

    if (
      Number.isFinite(year) &&
      Number.isFinite(month) &&
      Number.isFinite(day) &&
      Number.isFinite(hour)
    ) {
      const mm = String(month).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const hh = String(hour).padStart(2, '0');
      const mi = String(minute).padStart(2, '0');
      const ss = String(second).padStart(2, '0');
      return {
        year,
        month,
        day,
        hour,
        minute,
        second,
        dateStr: `${year}-${mm}-${dd}`,
        clockStr: `${hh}:${mi}:${ss}`
      };
    }
  } catch {
    // Fallback to deterministic UTC-3 arithmetic if Intl timezone data is unavailable
  }

  const shifted = new Date(nowMs + UTC_MINUS_3_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mi = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${mm}-${dd}`,
    clockStr: `${hh}:${mi}:${ss}`
  };
}

export function getBrasiliaDateString(nowMs: number = Date.now()): string {
  return getBrasiliaParts(nowMs).dateStr;
}

export function getBrasiliaClockString(nowMs: number = Date.now()): string {
  return getBrasiliaParts(nowMs).clockStr;
}

/**
 * Computes ISO-8601 week key (YYYY-Www) strictly from the Brasília calendar date.
 */
export function getBrasiliaWeekKey(nowMs: number = Date.now()): string {
  const { year, month, day } = getBrasiliaParts(nowMs);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7; // Monday = 1, Sunday = 7
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Returns remaining seconds until 00:00:00 of the next day in America/Sao_Paulo (UTC-3).
 */
export function getSecondsUntilBrasiliaMidnight(nowMs: number = Date.now()): number {
  const { hour, minute, second } = getBrasiliaParts(nowMs);
  const elapsedToday = hour * 3600 + minute * 60 + second;
  return Math.max(0, 86400 - elapsedToday);
}

export function formatCountdownHHMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatBrasiliaReadableDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
