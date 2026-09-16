import type { BookingBarber, DaySlot, PastAppointment } from '@/lib/booking-types';
import type { ClientRelationship } from '@/lib/link-types';
import { services } from '@/lib/services-data';

export const bookingBarbers: BookingBarber[] = [
  { id: 'rafael', name: 'Rafael Almeida', initials: 'RA', specialty: 'Corte Degradê & Navalhado', onlyFixedClients: false, photoUrl: 'https://images.pexels.com/photos/1043471/pexels-photo-1043471.jpeg?auto=compress&cs=tinysrgb&h=300&w=300' },
  { id: 'diego', name: 'Diego Souza', initials: 'DS', specialty: 'Barba & Acabamento', onlyFixedClients: false, photoUrl: 'https://images.pexels.com/photos/1681010/pexels-photo-1681010.jpeg?auto=compress&cs=tinysrgb&h=300&w=300' },
  { id: 'marcos', name: 'Marcos Lima', initials: 'ML', specialty: 'Platinado & Química', onlyFixedClients: true, photoUrl: 'https://images.pexels.com/photos/1681010/pexels-photo-1681010.jpeg?auto=compress&cs=tinysrgb&h=300&w=300' },
];

function generateSlots(): { time: string; available: boolean }[] {
  const baseTimes = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
    '16:00', '16:30', '17:00', '17:30', '18:00', '18:30',
  ];
  return baseTimes.map((time) => ({ time, available: true }));
}

function isPastTimeToday(dateIso: string, time: string): boolean {
  const now = new Date();
  const braOffset = -3 * 60;
  const braNow = new Date(now.getTime() + (braOffset + now.getTimezoneOffset()) * 60000);
  const braDateStr = `${braNow.getFullYear()}-${String(braNow.getMonth() + 1).padStart(2, '0')}-${String(braNow.getDate()).padStart(2, '0')}`;
  if (dateIso !== braDateStr) return false;
  const braHour = braNow.getHours();
  const braMin = braNow.getMinutes();
  const nowMin = braHour * 60 + braMin;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m <= nowMin;
}

export function generateDaySlots(): DaySlot[] {
  const today = new Date();
  const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = String(d.getFullYear());
    const dateIso = `${yyyy}-${mm}-${dd}`;
    return {
      date: `${dd}/${mm}`,
      dateIso,
      label: `${dd} ${monthNames[d.getMonth()]}`,
      weekday: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : dayNames[d.getDay()],
      slots: generateSlots().map((s) => ({
        ...s,
        available: s.available && !isPastTimeToday(dateIso, s.time),
      })),
    };
  });
}

export const pastAppointments: PastAppointment[] = [
  { id: '1', service: 'Corte Degradê Navalhado', barber: 'Rafael Almeida', date: '28 Ago', time: '14:00', price: 60, status: 'concluido' },
  { id: '2', service: 'Corte + Barba Combo', barber: 'Diego Souza', date: '15 Ago', time: '10:00', price: 90, status: 'concluido' },
  { id: '3', service: 'Barba Modelada com Navalha', barber: 'Diego Souza', date: '02 Ago', time: '16:30', price: 45, status: 'concluido' },
  { id: '4', service: 'Corte Social Clássico', barber: 'Rafael Almeida', date: '20 Jul', time: '11:00', price: 50, status: 'cancelado' },
];

export { services as bookingServices };

export const mockClientRelationships: ClientRelationship[] = [
  { userId: 'user-001', professionalId: 'rafael', isFixedClient: true, createdAt: '2026-08-15' },
  { userId: 'user-002', professionalId: 'marcos', isFixedClient: true, createdAt: '2026-07-20' },
];

export const DEFAULT_WHATSAPP_MESSAGE = 'Acesso restrito à minha agenda. Garanta seu horário exclusivo — apenas clientes VIP podem agendar diretamente comigo. Vagas limitadas.';
