export type BillingPlan = 'starter' | 'pro' | 'empire';

export type BillingState = {
  configured: boolean;
  required: boolean;
  plan: BillingPlan | null;
  status?: string | null;
  currentPeriodEnd?: string | null;
  canManage?: boolean;
  isSecondary?: boolean;
};

export const BILLING_PLANS: Record<BillingPlan, {
  name: string;
  price: number;
  features: string[];
  professionalLimit: number | null;
  vip: boolean;
  multiUnit: boolean;
}> = {
  starter: {
    name: 'Starter', price: 49, professionalLimit: 3, vip: false, multiUnit: false,
    features: ['Agenda online com 3 profissionais', 'Links de agendamento por WhatsApp', 'Lembretes manuais', 'Relatório financeiro básico'],
  },
  pro: {
    name: 'Pro VIP', price: 97, professionalLimit: null, vip: true, multiUnit: false,
    features: ['Tudo do Starter', 'Profissionais ilimitados', 'Clientes VIP e links exclusivos', 'Google Calendar integrado', 'CRM e reativação de clientes', 'White-label (marca e cores)'],
  },
  empire: {
    name: 'Empire', price: 197, professionalLimit: null, vip: true, multiUnit: true,
    features: ['Tudo do Pro VIP', 'Múltiplas unidades', 'Comissões avançadas', 'Suporte prioritário', 'Gerente de conta dedicado'],
  },
};

export function isBillingPlan(value: unknown): value is BillingPlan {
  return value === 'starter' || value === 'pro' || value === 'empire';
}

export function isPaidStatus(status: string | null, periodEnd: string | null): boolean {
  return (status === 'active' || status === 'trialing') &&
    Boolean(periodEnd && new Date(periodEnd).getTime() > Date.now());
}
