import type { BookingConfirmation } from './booking-types';

const mockConfirmedBookings: BookingConfirmation[] = [];

export function confirmBooking(
  data: Omit<BookingConfirmation, 'confirmedAt'>,
): BookingConfirmation {
  const confirmation: BookingConfirmation = {
    ...data,
    confirmedAt: new Date().toISOString(),
  };
  mockConfirmedBookings.push(confirmation);
  return confirmation;
}

export function getConfirmedBookings(): BookingConfirmation[] {
  return mockConfirmedBookings;
}
