export type ThemeName = 'nude' | 'minimal' | 'pink';
export type StudioMode = 'clienta' | 'duena';
export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled' | 'rescheduled' | 'blocked';

export interface StudioSettings {
  id: string;
  studioName: string;
  tagline: string;
  whatsapp: string;
  address: string;
  hours: Record<string, string>;
  depositPolicy: string;
  theme: ThemeName;
  coverImageUrl: string;
  updatedAt?: string;
}

export interface Service {
  id: string;
  name: string;
  description: string;
  category: string;
  durationMinutes: number;
  price: number;
  imageUrl: string;
  active: boolean;
  sortOrder: number;
}

export interface Appointment {
  id: string;
  serviceId: string | null;
  clientName: string;
  whatsapp: string;
  notes: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: AppointmentStatus;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
  active: boolean;
  createdAt?: string;
}

export interface BookingInput {
  serviceId: string;
  clientName: string;
  whatsapp: string;
  notes: string;
  scheduledStart: string;
}

export interface NewServiceInput {
  name: string;
  description: string;
  category: string;
  durationMinutes: number;
  price: number;
  imageUrl: string;
  active: boolean;
  sortOrder: number;
}
