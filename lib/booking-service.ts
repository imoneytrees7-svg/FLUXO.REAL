import { supabase } from '@/lib/supabase';
import { getBookingStore } from '@/lib/booking-store';
import { bookingBarbers, mockClientRelationships } from '@/lib/booking-data';
import {
  getBarbers,
  renameBarber,
  setBarberMode,
  syncBookingBarbers,
  isWithinWorkingHours,
  isManuallyBlocked,
} from '@/lib/barber-service';
import type { BookingBarber } from '@/lib/booking-types';
import type { LinkAccessType, ClientRelationship } from '@/lib/link-types';

export type ProfessionalAvailability = {
  barber: BookingBarber;
  isAvailable: boolean;
  isLocked: boolean;
};

export function getAvailableProfessionals(
  accessType: LinkAccessType,
  userId: string | null,
): ProfessionalAvailability[] {
  syncBookingBarbers();
  const roster: BookingBarber[] = [
    ...bookingBarbers,
    ...getBarbers()
      .filter((b) => !bookingBarbers.some((s) => s.id === b.id))
      .map((b) => ({
        id: b.id,
        name: b.name,
        initials: b.initials,
        specialty: b.specialty,
        onlyFixedClients: b.onlyFixedClients,
        photoUrl: b.photoUrl,
      })),
  ];

  if (accessType === 'vip') {
    return roster.map((barber) => ({ barber, isAvailable: true, isLocked: false }));
  }

  return roster.map((barber) => {
    if (!barber.onlyFixedClients) {
      return { barber, isAvailable: true, isLocked: false };
    }

    const isFixedClient =
      userId !== null &&
      mockClientRelationships.some(
        (r) =>
          r.userId === userId &&
          r.professionalId === barber.id &&
          r.isFixedClient,
      );

    return {
      barber,
      isAvailable: isFixedClient,
      isLocked: !isFixedClient,
    };
  });
}

export function bindFixedClient(
  userId: string,
  professionalId: string,
): ClientRelationship {
  const existing = mockClientRelationships.find(
    (r) => r.userId === userId && r.professionalId === professionalId,
  );

  if (existing) {
    return existing;
  }

  const relationship: ClientRelationship = {
    userId,
    professionalId,
    isFixedClient: true,
    createdAt: new Date().toISOString().split('T')[0],
  };

  mockClientRelationships.push(relationship);

  supabase
    .from('client_relationships')
    .upsert(
      { user_id: userId, professional_id: professionalId, is_fixed_client: true },
      { onConflict: 'user_id,professional_id' },
    )
    .then(() => undefined, () => undefined);

  return relationship;
}

export async function loadFixedClientBindings(userId: string): Promise<void> {
  const { data, error } = await supabase
    .from('client_relationships')
    .select('user_id, professional_id, is_fixed_client, created_at')
    .eq('user_id', userId);

  if (error || !data) return;

  for (const row of data) {
    const existing = mockClientRelationships.find(
      (r) => r.userId === row.user_id && r.professionalId === row.professional_id,
    );
    if (existing) {
      existing.isFixedClient = row.is_fixed_client;
    } else {
      mockClientRelationships.push({
        userId: row.user_id,
        professionalId: row.professional_id,
        isFixedClient: row.is_fixed_client,
        createdAt: row.created_at,
      });
    }
  }
}

export async function isSlotBlocked(
  professionalId: string | null,
  dateIso: string,
  time: string,
): Promise<boolean> {
  const store = getBookingStore();
  const targetProfessional = professionalId || null;

  const bookedByAppointment = store.getAppointments().some(
    (a) =>
      a.status !== 'cancelado' &&
      a.dateIso === dateIso &&
      a.time === time &&
      (!targetProfessional || a.professionalId === targetProfessional),
  );

  if (bookedByAppointment) return true;

  // Admin-configured working hours, breaks and manual blocks (folga/reunião).
  const team = getBarbers().filter((b) => b.active);
  const relevant = targetProfessional
    ? team.filter((b) => b.id === targetProfessional)
    : team;
  const coveredByTeam =
    relevant.length > 0 &&
    relevant.some(
      (b) =>
        isWithinWorkingHours(b, dateIso, time) &&
        !isManuallyBlocked(b, dateIso, time),
    );
  if (!coveredByTeam) return true;

  const { data, error } = await supabase
    .from('google_calendar_events')
    .select('id, professional_id')
    .eq('date_iso', dateIso)
    .eq('start_time', time)
    .limit(10);

  if (error) return false;

  const events = data ?? [];
  return targetProfessional
    ? events.some((e) => e.professional_id === targetProfessional)
    : events.length > 0;
}

export function isFixedClientOf(
  userId: string | null,
  professionalId: string,
): boolean {
  if (!userId) return false;
  return mockClientRelationships.some(
    (r) =>
      r.userId === userId &&
      r.professionalId === professionalId &&
      r.isFixedClient,
  );
}

export function getPreselectedBarber(
  professionalId: string | null,
): BookingBarber | null {
  if (!professionalId) return null;
  syncBookingBarbers();
  const pool = [...bookingBarbers, ...getBarbers()];
  return pool.find((b) => b.id === professionalId) ?? null;
}

export function setProfessionalLock(
  professionalId: string,
  locked: boolean,
): void {
  const barber = bookingBarbers.find((b) => b.id === professionalId);
  if (barber) {
    barber.onlyFixedClients = locked;
  }
  setBarberMode(professionalId, locked);
}

export function getProfessionalLockState(professionalId: string): boolean {
  const barber = bookingBarbers.find((b) => b.id === professionalId);
  return barber?.onlyFixedClients ?? false;
}

export function renameProfessional(
  professionalId: string,
  newName: string,
): void {
  const barber = bookingBarbers.find((b) => b.id === professionalId);
  if (barber && newName.trim()) {
    barber.name = newName.trim();
  }
  renameBarber(professionalId, newName);
}
