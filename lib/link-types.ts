export type LinkAccessType = 'vip' | 'public';

export type ParsedBookingParams = {
  accessType: LinkAccessType;
  professionalId: string | null;
  slug: string;
};

export type BookingLink = {
  id: string;
  slug: string;
  professionalId: string | null;
  professionalName: string;
  accessType: LinkAccessType;
  url: string;
  label: string;
  locked: boolean;
};

export type ClientRelationship = {
  userId: string;
  professionalId: string;
  isFixedClient: boolean;
  createdAt: string;
};

export type WhatsAppShareData = {
  url: string;
  message: string;
  deepLink: string;
};

export type ProfessionalLockState = {
  professionalId: string;
  locked: boolean;
};
