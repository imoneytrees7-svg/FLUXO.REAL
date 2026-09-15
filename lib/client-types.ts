export type ClientCrmRecord = {
  // null when the client only appears in appointments and has no CRM row yet
  id: string | null;
  name: string;
  phone: string;
  phoneDigits: string;
  isVip: boolean;
  visits: number;
  totalSpent: number;
  lastVisitIso: string | null;
};

export type ClientFilter = 'all' | 'vip' | 'inactive';

export type AppointmentReminderInput = {
  clientName: string;
  shopName: string;
  dateIso: string;
  time: string;
  professional: string;
  // How far ahead the reminder refers to, in minutes (0 = same day).
  reminderMinutes?: number;
};

export type ReturnReminderInput = {
  clientName: string;
  shopName: string;
};

export const REMINDER_LEAD_OPTIONS = [0, 30, 60, 120, 1440] as const;

export function describeReminderLead(minutes: number): string {
  if (minutes >= 1440) return '1 dia antes';
  if (minutes >= 60) {
    const h = Math.round(minutes / 60);
    return `${h} hora${h > 1 ? 's' : ''} antes`;
  }
  if (minutes > 0) return `${minutes} min antes`;
  return 'no dia';
}
