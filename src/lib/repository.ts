import { supabase } from '@/lib/supabase';
import type {
  Appointment,
  BookingInput,
  GalleryItem,
  NewServiceInput,
  Service,
  StudioSettings,
  ThemeName,
} from '@/lib/types';

const STORAGE_KEYS = {
  settings: 'luna-settings',
  services: 'luna-services',
  gallery: 'luna-gallery',
  appointments: 'luna-appointments',
} as const;

const editorialImages = [
  'https://images.pexels.com/photos/6954964/pexels-photo-6954964.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/6941115/pexels-photo-6941115.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/13424007/pexels-photo-13424007.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  'https://images.pexels.com/photos/3736313/pexels-photo-3736313.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
];

const fallbackSettings: StudioSettings = {
  id: 'default',
  studioName: 'Luna Estudio',
  tagline: 'Manos cuidadas, rituales que quedan',
  whatsapp: '5491123456789',
  address: 'Palermo, Buenos Aires',
  hours: {
    lunes: '09:00–19:00', martes: '09:00–19:00', miércoles: '09:00–19:00',
    jueves: '09:00–19:00', viernes: '09:00–19:00', sábado: '10:00–15:00', domingo: 'Cerrado',
  },
  depositPolicy: 'Se reserva con una seña del 30%. Se descuenta del total del servicio.',
  theme: 'nude',
  coverImageUrl: editorialImages[0],
};

const fallbackServices: Service[] = [
  { id: 'semi', name: 'Semi permanente', description: 'Color prolijo y duradero, con terminación glossy.', category: 'Semi', durationMinutes: 60, price: 12500, imageUrl: editorialImages[0], active: true, sortOrder: 1 },
  { id: 'kapping', name: 'Kapping nude', description: 'Refuerzo natural para uñas fuertes y elegantes.', category: 'Kapping', durationMinutes: 75, price: 15500, imageUrl: editorialImages[1], active: true, sortOrder: 2 },
  { id: 'soft-gel', name: 'Soft gel', description: 'Extensión liviana con forma personalizada.', category: 'Soft Gel', durationMinutes: 120, price: 21000, imageUrl: editorialImages[2], active: true, sortOrder: 3 },
  { id: 'design', name: 'Diseño a mano alzada', description: 'Detalles especiales para una mani que habla de vos.', category: 'Diseños', durationMinutes: 90, price: 18500, imageUrl: editorialImages[3], active: true, sortOrder: 4 },
];

const fallbackGallery: GalleryItem[] = fallbackServices.map((service, index) => ({
  id: `gallery-${service.id}`,
  title: service.name,
  category: service.category,
  imageUrl: service.imageUrl,
  active: true,
  createdAt: new Date(Date.now() - index * 86400000).toISOString(),
}));

function readLocal<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) as T : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalizeSettings(row: Record<string, unknown>): StudioSettings {
  return {
    id: String(row.id ?? 'default'),
    studioName: String(row.studio_name ?? fallbackSettings.studioName),
    tagline: String(row.tagline ?? fallbackSettings.tagline),
    whatsapp: String(row.whatsapp ?? fallbackSettings.whatsapp),
    address: String(row.address ?? fallbackSettings.address),
    hours: (row.hours as Record<string, string>) ?? fallbackSettings.hours,
    depositPolicy: String(row.deposit_policy ?? fallbackSettings.depositPolicy),
    theme: (row.theme as ThemeName) ?? 'nude',
    coverImageUrl: String(row.cover_image_url ?? fallbackSettings.coverImageUrl),
    updatedAt: String(row.updated_at ?? ''),
  };
}

function normalizeService(row: Record<string, unknown>): Service {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    category: String(row.category ?? 'Semi'),
    durationMinutes: Number(row.duration_minutes),
    price: Number(row.price),
    imageUrl: String(row.image_url ?? ''),
    active: Boolean(row.active),
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function normalizeAppointment(row: Record<string, unknown>): Appointment {
  return {
    id: String(row.id),
    serviceId: row.service_id ? String(row.service_id) : null,
    clientName: String(row.client_name),
    whatsapp: String(row.whatsapp),
    notes: String(row.notes ?? ''),
    scheduledStart: String(row.scheduled_start),
    scheduledEnd: String(row.scheduled_end),
    status: row.status as Appointment['status'],
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function normalizeGallery(row: Record<string, unknown>): GalleryItem {
  return {
    id: String(row.id),
    title: String(row.title),
    category: String(row.category),
    imageUrl: String(row.image_url),
    active: Boolean(row.active),
    createdAt: String(row.created_at ?? ''),
  };
}

function userFacingError(message: string | undefined): Error {
  if (message?.toLowerCase().includes('disponible') || message?.toLowerCase().includes('ocupado') || message?.toLowerCase().includes('overlap')) {
    return new Error('Ese horario ya no está disponible. Elegí otro para continuar.');
  }
  return new Error('No pudimos guardar este cambio. Probá de nuevo.');
}

export async function getStudioSettings(): Promise<StudioSettings> {
  if (!supabase) return readLocal(STORAGE_KEYS.settings, fallbackSettings);
  const { data, error } = await supabase.from('studio_settings').select('*').eq('id', 'default').maybeSingle();
  if (error) return readLocal(STORAGE_KEYS.settings, fallbackSettings);
  const settings = data ? normalizeSettings(data) : fallbackSettings;
  writeLocal(STORAGE_KEYS.settings, settings);
  return settings;
}

export async function updateStudioSettings(settings: StudioSettings): Promise<StudioSettings> {
  const payload = {
    id: 'default', studio_name: settings.studioName, tagline: settings.tagline, whatsapp: settings.whatsapp,
    address: settings.address, hours: settings.hours, deposit_policy: settings.depositPolicy,
    theme: settings.theme, cover_image_url: settings.coverImageUrl, updated_at: new Date().toISOString(),
  };
  if (!supabase) { writeLocal(STORAGE_KEYS.settings, settings); return settings; }
  const { data, error } = await supabase.from('studio_settings').upsert(payload).select().maybeSingle();
  if (error || !data) throw userFacingError(error?.message);
  const next = normalizeSettings(data);
  writeLocal(STORAGE_KEYS.settings, next);
  return next;
}

export async function getServices(): Promise<Service[]> {
  if (!supabase) return readLocal(STORAGE_KEYS.services, fallbackServices);
  const { data, error } = await supabase.from('services').select('*').order('sort_order', { ascending: true });
  if (error || !data) return readLocal(STORAGE_KEYS.services, fallbackServices);
  const services = data.map(normalizeService);
  writeLocal(STORAGE_KEYS.services, services);
  return services;
}

export async function createService(input: NewServiceInput): Promise<Service> {
  if (!supabase) {
    const service: Service = { ...input, id: crypto.randomUUID() };
    const services = [...readLocal(STORAGE_KEYS.services, fallbackServices), service];
    writeLocal(STORAGE_KEYS.services, services);
    return service;
  }
  const { data, error } = await supabase.from('services').insert({
    name: input.name, description: input.description, category: input.category, duration_minutes: input.durationMinutes,
    price: input.price, image_url: input.imageUrl, active: input.active, sort_order: input.sortOrder,
  }).select().maybeSingle();
  if (error || !data) throw userFacingError(error?.message);
  return normalizeService(data);
}

export async function updateService(id: string, input: Partial<NewServiceInput>): Promise<Service> {
  if (!supabase) {
    const services = readLocal(STORAGE_KEYS.services, fallbackServices).map((service) => service.id === id ? { ...service, ...input } : service);
    writeLocal(STORAGE_KEYS.services, services);
    const updated = services.find((service) => service.id === id);
    if (!updated) throw new Error('No pudimos encontrar el servicio.');
    return updated;
  }
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name;
  if (input.description !== undefined) payload.description = input.description;
  if (input.category !== undefined) payload.category = input.category;
  if (input.durationMinutes !== undefined) payload.duration_minutes = input.durationMinutes;
  if (input.price !== undefined) payload.price = input.price;
  if (input.imageUrl !== undefined) payload.image_url = input.imageUrl;
  if (input.active !== undefined) payload.active = input.active;
  const { data, error } = await supabase.from('services').update(payload).eq('id', id).select().maybeSingle();
  if (error || !data) throw userFacingError(error?.message);
  return normalizeService(data);
}

export async function deleteService(id: string): Promise<void> {
  if (!supabase) {
    writeLocal(STORAGE_KEYS.services, readLocal(STORAGE_KEYS.services, fallbackServices).filter((service) => service.id !== id));
    return;
  }
  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) throw userFacingError(error.message);
}

export async function getAppointments(): Promise<Appointment[]> {
  if (!supabase) return readLocal(STORAGE_KEYS.appointments, []);
  const { data, error } = await supabase.from('appointments').select('*').order('scheduled_start', { ascending: true });
  if (error || !data) return readLocal(STORAGE_KEYS.appointments, []);
  const appointments = data.map(normalizeAppointment);
  writeLocal(STORAGE_KEYS.appointments, appointments);
  return appointments;
}

export async function reserveAppointment(input: BookingInput): Promise<Appointment> {
  if (!supabase) {
    const services = readLocal(STORAGE_KEYS.services, fallbackServices);
    const service = services.find((item) => item.id === input.serviceId);
    if (!service) throw new Error('El servicio ya no está disponible.');
    const start = new Date(input.scheduledStart);
    const end = new Date(start.getTime() + service.durationMinutes * 60000);
    const appointments = readLocal<Appointment[]>(STORAGE_KEYS.appointments, []);
    const overlaps = appointments.some((item) => item.status !== 'cancelled' && start < new Date(item.scheduledEnd) && end > new Date(item.scheduledStart));
    if (overlaps) throw new Error('Ese horario ya no está disponible. Elegí otro para continuar.');
    const appointment: Appointment = {
      id: crypto.randomUUID(), serviceId: service.id, clientName: input.clientName, whatsapp: input.whatsapp,
      notes: input.notes, scheduledStart: start.toISOString(), scheduledEnd: end.toISOString(), status: 'pending', createdAt: new Date().toISOString(),
    };
    writeLocal(STORAGE_KEYS.appointments, [...appointments, appointment]);
    return appointment;
  }
  const { data, error } = await supabase.rpc('reserve_appointment', {
    p_service_id: input.serviceId, p_client_name: input.clientName, p_whatsapp: input.whatsapp,
    p_notes: input.notes, p_scheduled_start: input.scheduledStart,
  });
  if (error || !data) throw userFacingError(error?.message);
  const appointment = normalizeAppointment(data);
  writeLocal(STORAGE_KEYS.appointments, [...readLocal<Appointment[]>(STORAGE_KEYS.appointments, []), appointment]);
  return appointment;
}

export async function updateAppointment(id: string, input: Partial<Pick<Appointment, 'status' | 'scheduledStart' | 'scheduledEnd' | 'notes'>>): Promise<Appointment> {
  if (!supabase) {
    const appointments = readLocal<Appointment[]>(STORAGE_KEYS.appointments, []).map((appointment) => appointment.id === id ? { ...appointment, ...input } : appointment);
    writeLocal(STORAGE_KEYS.appointments, appointments);
    const updated = appointments.find((appointment) => appointment.id === id);
    if (!updated) throw new Error('No pudimos encontrar el turno.');
    return updated;
  }
  const payload: Record<string, unknown> = {};
  if (input.status !== undefined) payload.status = input.status;
  if (input.scheduledStart !== undefined) payload.scheduled_start = input.scheduledStart;
  if (input.scheduledEnd !== undefined) payload.scheduled_end = input.scheduledEnd;
  if (input.notes !== undefined) payload.notes = input.notes;
  const { data, error } = await supabase.from('appointments').update(payload).eq('id', id).select().maybeSingle();
  if (error || !data) throw userFacingError(error?.message);
  return normalizeAppointment(data);
}

export async function blockTime(start: string, end: string, notes: string): Promise<Appointment> {
  if (!supabase) {
    const appointments = readLocal<Appointment[]>(STORAGE_KEYS.appointments, []);
    const startDate = new Date(start); const endDate = new Date(end);
    if (appointments.some((item) => item.status !== 'cancelled' && startDate < new Date(item.scheduledEnd) && endDate > new Date(item.scheduledStart))) throw new Error('Ese horario ya está ocupado.');
    const appointment: Appointment = { id: crypto.randomUUID(), serviceId: null, clientName: 'Bloqueo de agenda', whatsapp: '—', notes, scheduledStart: startDate.toISOString(), scheduledEnd: endDate.toISOString(), status: 'blocked', createdAt: new Date().toISOString() };
    writeLocal(STORAGE_KEYS.appointments, [...appointments, appointment]);
    return appointment;
  }
  const { data, error } = await supabase.rpc('block_appointment', { p_scheduled_start: start, p_scheduled_end: end, p_notes: notes });
  if (error || !data) throw userFacingError(error?.message);
  return normalizeAppointment(data);
}

export async function deleteAppointment(id: string): Promise<void> {
  if (!supabase) {
    writeLocal(STORAGE_KEYS.appointments, readLocal<Appointment[]>(STORAGE_KEYS.appointments, []).filter((appointment) => appointment.id !== id));
    return;
  }
  const { error } = await supabase.from('appointments').delete().eq('id', id);
  if (error) throw userFacingError(error.message);
}

export async function getGallery(): Promise<GalleryItem[]> {
  if (!supabase) return readLocal(STORAGE_KEYS.gallery, fallbackGallery);
  const { data, error } = await supabase.from('gallery_items').select('*').order('created_at', { ascending: false });
  if (error || !data) return readLocal(STORAGE_KEYS.gallery, fallbackGallery);
  const gallery = data.map(normalizeGallery);
  writeLocal(STORAGE_KEYS.gallery, gallery);
  return gallery;
}

export async function createGalleryItem(input: Omit<GalleryItem, 'id' | 'createdAt'>): Promise<GalleryItem> {
  if (!supabase) {
    const item: GalleryItem = { ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    writeLocal(STORAGE_KEYS.gallery, [item, ...readLocal(STORAGE_KEYS.gallery, fallbackGallery)]);
    return item;
  }
  const { data, error } = await supabase.from('gallery_items').insert({ title: input.title, category: input.category, image_url: input.imageUrl, active: input.active }).select().maybeSingle();
  if (error || !data) throw userFacingError(error?.message);
  return normalizeGallery(data);
}

export async function deleteGalleryItem(id: string): Promise<void> {
  if (!supabase) {
    writeLocal(STORAGE_KEYS.gallery, readLocal(STORAGE_KEYS.gallery, fallbackGallery).filter((item) => item.id !== id));
    return;
  }
  const { error } = await supabase.from('gallery_items').delete().eq('id', id);
  if (error) throw userFacingError(error.message);
}

export async function uploadMedia(file: File): Promise<string> {
  if (!supabase) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('No pudimos leer la imagen.'));
      reader.readAsDataURL(file);
    });
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Usá una imagen JPG, PNG o WebP de hasta 5 MB.');
  }
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-');
  const path = `studio/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from('studio-media').upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw userFacingError(error.message);
  return supabase.storage.from('studio-media').getPublicUrl(path).data.publicUrl;
}
