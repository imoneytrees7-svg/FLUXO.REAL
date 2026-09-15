'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { parseBookingParams } from '@/lib/link-service';
import {
  getAvailableProfessionals,
  getPreselectedBarber,
  bindFixedClient,
  loadFixedClientBindings,
} from '@/lib/booking-service';
import type { ProfessionalAvailability } from '@/lib/booking-service';
import type { LinkAccessType } from '@/lib/link-types';
import type { BookingBarber, DaySlot } from '@/lib/booking-types';
import { getBookingStore } from '@/lib/booking-store';
import {
  getBarbers,
  subscribeBarbers,
  syncBookingBarbers,
  isWithinWorkingHours,
  isManuallyBlocked,
} from '@/lib/barber-service';
import { fetchGoogleEvents, type GoogleCalendarEvent } from '@/lib/google-calendar-service';

const MOCK_USER_ID = 'user-001';

export type BookingRoutingState = {
  accessType: LinkAccessType;
  isVipAccess: boolean;
  professionalId: string | null;
  preselectedBarber: BookingBarber | null;
  availableProfessionals: ProfessionalAvailability[];
  visibleBarbers: BookingBarber[];
  lockedBarbers: BookingBarber[];
  userId: string;
};

export function useSlotAvailability(
  daySlots: DaySlot[],
  professionalId: string | null,
): { daySlots: DaySlot[]; loading: boolean } {
  const store = getBookingStore();
  const [version, setVersion] = useState(0);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = store.subscribe(() => setVersion((v) => v + 1));
    return unsubscribe;
  }, [store]);

  useEffect(() => subscribeBarbers(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const events = await fetchGoogleEvents();
      if (!cancelled) {
        setGoogleEvents(events);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version]);

  const merged = useMemo(() => {
    void version;
    const allBarbers = getBarbers().filter((b) => b.active);
    const candidates = professionalId
      ? allBarbers.filter((b) => b.id === professionalId)
      : allBarbers;
    return daySlots.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => {
        const withinSchedule =
          candidates.length > 0 &&
          candidates.some(
            (b) =>
              isWithinWorkingHours(b, day.dateIso, slot.time) &&
              !isManuallyBlocked(b, day.dateIso, slot.time),
          );
        return {
          ...slot,
          available:
            slot.available &&
            withinSchedule &&
            !store.getAppointments().some(
              (a) =>
                a.status !== 'cancelado' &&
                a.dateIso === day.dateIso &&
                a.time === slot.time &&
                (!professionalId || a.professionalId === professionalId),
            ) &&
            !googleEvents.some(
              (e) =>
                e.dateIso === day.dateIso &&
                slot.time >= e.startTime &&
                slot.time < e.endTime &&
                (!professionalId || e.professionalId === professionalId),
            ),
        };
      }),
    }));
  }, [daySlots, professionalId, store, version, googleEvents]);

  return { daySlots: merged, loading };
}

export function useBookingRouting(slug: string): BookingRoutingState {
  const searchParams = useSearchParams();

  const parsed = useMemo(
    () => parseBookingParams(searchParams, slug),
    [searchParams, slug],
  );
  const isVipAccess = parsed.accessType === 'vip';

  const preselectedBarber = getPreselectedBarber(parsed.professionalId);

  const [bindingsLoaded, setBindingsLoaded] = useState(false);
  const [slotsVersion, setSlotsVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadFixedClientBindings(MOCK_USER_ID);
      if (!cancelled) setBindingsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isVipAccess && parsed.professionalId) {
      bindFixedClient(MOCK_USER_ID, parsed.professionalId);
    }
  }, [isVipAccess, parsed.professionalId]);

  const store = getBookingStore();

  useEffect(() => {
    const unsubscribe = store.subscribe(() => setSlotsVersion((v) => v + 1));
    return unsubscribe;
  }, [store]);

  useEffect(() => subscribeBarbers(() => setSlotsVersion((v) => v + 1)), []);

  useEffect(() => {
    syncBookingBarbers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availability = useMemo(() => {
    void slotsVersion;
    void bindingsLoaded;
    const availability = getAvailableProfessionals(parsed.accessType, MOCK_USER_ID);
    const activeIds = new Set(
      getBarbers()
        .filter((b) => b.active)
        .map((b) => b.id),
    );
    return availability.filter((a) => activeIds.has(a.barber.id));
  }, [parsed.accessType, slotsVersion, bindingsLoaded]);

  const visibleBarbers = availability.filter((a) => a.isAvailable).map((a) => a.barber);
  const lockedBarbers = availability.filter((a) => a.isLocked).map((a) => a.barber);

  return {
    accessType: parsed.accessType,
    isVipAccess,
    professionalId: parsed.professionalId,
    preselectedBarber,
    availableProfessionals: availability,
    visibleBarbers,
    lockedBarbers,
    userId: MOCK_USER_ID,
  };
}
