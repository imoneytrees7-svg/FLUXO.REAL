import { getShopSettings, subscribeShopSettings } from '@/lib/settings-service';
import { getServices, subscribeServices } from '@/lib/service-store';
import { getBarbers, subscribeBarbers } from '@/lib/barber-service';

export type OnboardingStep = {
  id: 'profile' | 'services' | 'team' | 'link';
  label: string;
  description: string;
  href: string;
  cta: string;
  done: boolean;
};

const DISMISS_KEY = 'onboarding-dismissed-v1';

export function isOnboardingDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISMISS_KEY) === 'true';
  } catch {
    return false;
  }
}

export function dismissOnboarding(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, 'true');
  } catch {
    // private mode — widget simply stays visible
  }
}

export function getOnboardingSteps(): OnboardingStep[] {
  const settings = getShopSettings();
  const hasCustomProfile =
    settings.logoUrl !== null ||
    settings.name !== 'Barbearia Navalha' ||
    settings.bannerUrl !== null;

  const services = getServices();
  const hasCustomServices = services.length > 0 && services.some((s) => s.active);

  const barbers = getBarbers();
  const hasTeam = barbers.length > 0;

  return [
    {
      id: 'profile',
      label: 'Configurar perfil e logo da barbearia',
      description: 'Nome, logo, cores e horários de funcionamento.',
      href: '/configuracoes',
      cta: 'Ir para Configurações',
      done: hasCustomProfile,
    },
    {
      id: 'services',
      label: 'Cadastrar serviços e preços',
      description: 'Monte o catálogo que o cliente verá no agendamento.',
      href: '/servicos',
      cta: 'Cadastrar serviços',
      done: hasCustomServices,
    },
    {
      id: 'team',
      label: 'Adicionar a equipe de barbeiros',
      description: 'Cadastre os profissionais e as comissões de cada um.',
      href: '/profissionais',
      cta: 'Adicionar equipe',
      done: hasTeam,
    },
    {
      id: 'link',
      label: 'Copiar e testar o link público de agendamento',
      description: 'Compartilhe o link e faça um agendamento de teste.',
      href: '/links',
      cta: 'Ver meu link',
      done: false,
    },
  ];
}

export type OnboardingState = {
  steps: OnboardingStep[];
  completed: number;
  total: number;
};

export function getOnboardingState(): OnboardingState {
  const steps = getOnboardingSteps();
  return {
    steps,
    completed: steps.filter((s) => s.done).length,
    total: steps.length,
  };
}

export function subscribeOnboarding(listener: () => void): () => void {
  const unsubSettings = subscribeShopSettings(listener);
  const unsubBarbers = subscribeBarbers(listener);
  const unsubServices = subscribeServices(listener);
  return () => {
    unsubSettings();
    unsubBarbers();
    unsubServices();
  };
}
