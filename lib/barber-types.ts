import type { BookingBarber } from '@/lib/booking-types';

export type WeekDayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WorkBreak = {
  id: string;
  start: string;
  end: string;
  label: string;
};

export type DaySchedule = {
  weekday: boolean;
  start: string;
  end: string;
  breaks: WorkBreak[];
};

export type ManualBlock = {
  id: string;
  dateIso: string;
  start: string;
  end: string;
  reason: string;
};

export type Barber = BookingBarber & {
  email: string;
  active: boolean;
  slotMinutes: number;
  schedule: Record<WeekDayIndex, DaySchedule>;
  blocks: ManualBlock[];
  reminderMinutes?: number;
};

export type BarberStatus = 'active' | 'inactive';

export const WEEKDAY_LABELS: Record<WeekDayIndex, string> = {
  0: 'Domingo',
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
};

export const WEEKDAY_ORDER: WeekDayIndex[] = [1, 2, 3, 4, 5, 6, 0];

export function emptyDaySchedule(): DaySchedule {
  return { weekday: false, start: '09:00', end: '19:00', breaks: [] };
}

export function defaultWeekSchedule(): Record<WeekDayIndex, DaySchedule> {
  return {
    0: emptyDaySchedule(),
    1: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
    2: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
    3: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
    4: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
    5: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
    6: { weekday: true, start: '09:00', end: '19:00', breaks: [] },
  };
}

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
