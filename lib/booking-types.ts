export type BookingService = {
  id: string;
  title: string;
  description: string;
  duration: string;
  durationMinutes: number;
  price: number;
  image: string;
  category: string;
};

export type BookingBarber = {
  id: string;
  name: string;
  initials: string;
  specialty: string;
  onlyFixedClients: boolean;
  photoUrl?: string;
};

export type TimeSlot = {
  time: string;
  available: boolean;
};

export type DaySlot = {
  date: string;
  dateIso: string;
  label: string;
  weekday: string;
  slots: TimeSlot[];
};

export type BookingStep = 'service' | 'datetime' | 'summary';

export type BookingSelection = {
  service: BookingService | null;
  barber: BookingBarber | null;
  date: string | null;
  time: string | null;
};

export type PastAppointment = {
  id: string;
  service: string;
  barber: string;
  date: string;
  time: string;
  price: number;
  status: 'concluido' | 'cancelado' | 'agendado';
};

export type ClientContact = {
  name: string;
  phone: string;
};

export type BookingConfirmation = {
  serviceId: string;
  serviceTitle: string;
  barberId: string | null;
  barberName: string;
  date: string;
  dateIso: string;
  time: string;
  price: number;
  deposit: number;
  paymentMethod: string;
  confirmedAt: string;
};
