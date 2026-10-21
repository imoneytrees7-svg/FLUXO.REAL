export type Service = {
  id: string;
  title: string;
  description: string;
  duration: string;
  durationMinutes: number;
  price: number;
  image: string;
  category: string;
  onlineBookingEnabled?: boolean;
};

export const services: Service[] = [
  {
    id: 'degrade-navalhado',
    title: 'Corte Degradê Navalhado',
    description:
      'Degradê navalhado com transição suave entre as laterais e o topo. Inclui acabamento na nuca e personalização do comprimento conforme o seu estilo.',
    duration: '45 min',
    durationMinutes: 45,
    price: 60,
    image:
      'https://images.pexels.com/photos/18503633/pexels-photo-18503633.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Corte',
  },
  {
    id: 'barba-modelada',
    title: 'Barba Modelada com Navalha',
    description:
      'Modelagem completa da barba com toalha quente, navalha tradicional e finalização com óleos e bálsamo. Define o contorno e hidrata os fios para um visual marcante.',
    duration: '30 min',
    durationMinutes: 30,
    price: 45,
    image:
      'https://images.pexels.com/photos/9153970/pexels-photo-9153970.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Barba',
  },
  {
    id: 'corte-barba-combo',
    title: 'Corte + Barba Combo',
    description:
      'O pacote completo do barbeiro: corte degradê ou social + modelagem de barba com navalha. Ideal para quem quer sair da barbearia com visual 100% renovado.',
    duration: '1h 15min',
    durationMinutes: 75,
    price: 90,
    image:
      'https://images.pexels.com/photos/34702982/pexels-photo-34702982.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Combo',
  },
  {
    id: 'barba-toalha-quente',
    title: 'Barba na Toalha Quente',
    description:
      'Ritual clássico de barba com toalha quente, espuma de barbear e navalha reta. Experience tradicional que suaviza a pele e elimina pelos rente à raiz.',
    duration: '40 min',
    durationMinutes: 40,
    price: 55,
    image:
      'https://images.pexels.com/photos/36150782/pexels-photo-36150782.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Barba',
  },
  {
    id: 'platinado-prata',
    title: 'Platinado Prata Premium',
    description:
      'Descoloração e tonalização para um platinado prata impecável. Inclui tratamento de reconstrução capilar para manter o fio saudável e com brilho duradouro.',
    duration: '2h',
    durationMinutes: 120,
    price: 180,
    image:
      'https://images.pexels.com/photos/16140415/pexels-photo-16140415.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Química',
  },
  {
    id: 'corte-social',
    title: 'Corte Social Clássico',
    description:
      'Corte social clássico com tesoura e máquina, ideal para ambiente corporativo. Acabamento preciso no contorno e finalização com pomada fixadora.',
    duration: '35 min',
    durationMinutes: 35,
    price: 50,
    image:
      'https://images.pexels.com/photos/4625632/pexels-photo-4625632.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    category: 'Corte',
  },
];
