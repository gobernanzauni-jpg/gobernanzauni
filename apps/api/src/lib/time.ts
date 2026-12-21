export const LIMA_TIMEZONE = 'America/Lima';

export interface LimaDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday .. 6 = Saturday */
  dayOfWeek: number;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm:ss */
  time: string;
  /** YYYY-MM-DDTHH:mm:ss */
  isoLocal: string;
  /** YYYY-MM-DD HH:mm:ss */
  pgTimestamp: string;
}

const limaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: LIMA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  weekday: 'short',
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * Converts a Date instant to explicit America/Lima wall-clock components.
 */
export function toLimaParts(instant: Date = new Date()): LimaDateTimeParts {
  const parts = limaFormatter.formatToParts(instant);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const dayOfWeek = WEEKDAY_MAP[map.weekday] ?? 0;

  const pad = (n: number): string => String(n).padStart(2, '0');
  const date = `${year}-${pad(month)}-${pad(day)}`;
  const time = `${pad(hour)}:${pad(minute)}:${pad(second)}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    date,
    time,
    isoLocal: `${date}T${time}`,
    pgTimestamp: `${date} ${time}`,
  };
}

/**
 * Returns today's date in America/Lima as YYYY-MM-DD.
 */
export function todayLima(instant: Date = new Date()): string {
  return toLimaParts(instant).date;
}

/**
 * Adds (or subtracts) calendar days to a YYYY-MM-DD string safely without UTC drift.
 */
export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())}`;
}

/**
 * Converts HH:mm or HH:mm:ss to total seconds since midnight.
 */
export function timeToSeconds(timeStr: string): number {
  const parts = timeStr.trim().split(':').map(Number);
  const h = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  const s = parts[2] ?? 0;
  return h * 3600 + m * 60 + s;
}

/**
 * Ensures HH:mm is normalized to HH:mm:ss.
 */
export function normalizeTimeString(timeStr: string): string {
  const trimmed = timeStr.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

/**
 * Formats a timestamp string (or Date) into DD/MM/YYYY and HH:mm:ss without timezone shifts.
 */
export function formatDateAndTimeParts(raw: string | Date | null | undefined): {
  fecha: string;
  hora: string;
} {
  if (!raw) {
    return { fecha: '', hora: '' };
  }
  const str = raw instanceof Date ? toLimaParts(raw).isoLocal : String(raw);
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}:\d{2}))?/);
  if (!match) {
    return { fecha: str, hora: '' };
  }
  return {
    fecha: `${match[3]}/${match[2]}/${match[1]}`,
    hora: match[4] ?? '00:00:00',
  };
}
