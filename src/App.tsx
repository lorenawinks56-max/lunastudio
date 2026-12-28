import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, ExternalLink,
  Instagram, LockKeyhole, MapPin, Menu, MessageCircle, Pencil, Phone, Plus, Scissors, ShieldCheck,
  Sparkles, Star, Trash2, UserRound, X,
} from 'lucide-react';
import {
  blockTime, createGalleryItem, createService, deleteGalleryItem, deleteService,
  getAppointments, getGallery, getServices, getStudioSettings, reserveAppointment, updateAppointment,
  updateService, updateStudioSettings, uploadMedia,
} from '@/lib/repository';
import type { Appointment, GalleryItem, NewServiceInput, Service, StudioMode, StudioSettings, ThemeName } from '@/lib/types';

const defaultSettings: StudioSettings = {
  id: 'default', studioName: 'Luna Estudio', tagline: 'Manos cuidadas, rituales que quedan', whatsapp: '5491123456789',
  address: 'Palermo, Buenos Aires', hours: { lunes: '09:00–19:00', martes: '09:00–19:00', miércoles: '09:00–19:00', jueves: '09:00–19:00', viernes: '09:00–19:00', sábado: '10:00–15:00', domingo: 'Cerrado' },
  depositPolicy: 'Se reserva con una seña del 30%. Se descuenta del total del servicio.', theme: 'nude', coverImageUrl: 'https://images.pexels.com/photos/6954964/pexels-photo-6954964.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
};

const themes: { id: ThemeName; label: string; detail: string; swatches: string[] }[] = [
  { id: 'nude', label: 'Nude Editorial', detail: 'Crema, arcilla y carbón', swatches: ['#FAF6F2', '#D8B8AE', '#1A1A1A'] },
  { id: 'minimal', label: 'Minimalista B&N', detail: 'Blanco, tinta y gris cálido', swatches: ['#F7F7F5', '#D9D9D3', '#171717'] },
  { id: 'pink', label: 'Rosa Pastel', detail: 'Rosa empolvado y cacao', swatches: ['#FFF6F6', '#E8BFC2', '#3C2528'] },
];

const trustPoints = [
  { icon: ShieldCheck, title: 'Higiene impecable', text: 'Instrumentos esterilizados y protocolo cuidado.' },
  { icon: Sparkles, title: 'Productos nobles', text: 'Marcas profesionales, elegidas para cuidar.' },
  { icon: Clock3, title: 'Puntualidad real', text: 'Tu tiempo también merece una buena experiencia.' },
];

const reviews = [
  { initials: 'MP', name: 'Maru P.', text: 'Salí con las manos más lindas y la cabeza en pausa. El trato es divino.', service: 'Kapping nude' },
  { initials: 'SC', name: 'Sofi C.', text: 'La semi me duró impecable. El espacio es cálido y todo se siente muy cuidado.', service: 'Semi permanente' },
  { initials: 'VA', name: 'Vicky A.', text: 'Amo que podamos elegir el diseño juntas. Siempre me voy feliz con el resultado.', service: 'Diseño a mano alzada' },
];

const galleryFilters = ['Todos', 'Semi', 'Kapping', 'Soft Gel', 'Diseños'];
const emptyService: NewServiceInput = { name: '', description: '', category: 'Semi', durationMinutes: 60, price: 0, imageUrl: '', active: true, sortOrder: 1 };

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value);
}

function formatDate(dateValue: string | Date): string {
  return new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(dateValue));
}

function formatShortDate(dateValue: string): string {
  return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(dateValue));
}

function toDatetimeLocal(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}

function cleanWhatsapp(value: string): string {
  return value.replace(/[^0-9]/g, '');
}

function isActiveAppointment(appointment: Appointment): boolean {
  return appointment.status === 'pending' || appointment.status === 'confirmed' || appointment.status === 'blocked' || appointment.status === 'rescheduled';
}

function App() {
  const [mode, setMode] = useState<StudioMode>('duena');
  const [settings, setSettings] = useState<StudioSettings>(defaultSettings);
  const [services, setServices] = useState<Service[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [ownerUnlocked, setOwnerUnlocked] = useState(() => localStorage.getItem('luna-owner-unlocked') !== 'false');
  const [pinInput, setPinInput] = useState('');
  const [ownerPin, setOwnerPin] = useState(() => localStorage.getItem('luna-owner-pin') || '2468');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => { const date = new Date(); date.setHours(0, 0, 0, 0); return date; });
  const [monthCursor, setMonthCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedTime, setSelectedTime] = useState('');
  const [bookingForm, setBookingForm] = useState({ clientName: '', whatsapp: '', notes: '' });
  const [bookingDone, setBookingDone] = useState<Appointment | null>(null);
  const [galleryFilter, setGalleryFilter] = useState('Todos');
  const [ownerTab, setOwnerTab] = useState<'turnos' | 'servicios' | 'marca'>('turnos');
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [blockForm, setBlockForm] = useState({ start: '', end: '', notes: 'Bloqueo personal' });
  const [serviceForm, setServiceForm] = useState<NewServiceInput>(emptyService);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [brandForm, setBrandForm] = useState<StudioSettings>(defaultSettings);
  const [galleryForm, setGalleryForm] = useState({ title: '', category: 'Semi', imageUrl: '' });
  const [saving, setSaving] = useState(false);

  const activeServices = useMemo(() => services.filter((service) => service.active), [services]);
  const selectedService = activeServices.find((service) => service.id === selectedServiceId) ?? activeServices[0];
  const serviceMap = useMemo(() => new Map(services.map((service) => [service.id, service])), [services]);
  const visibleGallery = useMemo(() => gallery.filter((item) => item.active && (galleryFilter === 'Todos' || item.category === galleryFilter)), [gallery, galleryFilter]);
  const ownerAppointments = useMemo(() => appointments.filter((appointment) => appointment.status !== 'cancelled').sort((a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()), [appointments]);

  useEffect(() => {
    async function loadInitialData(): Promise<void> {
      const [nextSettings, nextServices, nextAppointments, nextGallery] = await Promise.all([getStudioSettings(), getServices(), getAppointments(), getGallery()]);
      setSettings(nextSettings); setBrandForm(nextSettings); setServices(nextServices); setAppointments(nextAppointments); setGallery(nextGallery);
      setSelectedServiceId((current) => current || nextServices.find((service) => service.active)?.id || '');
    }

    loadInitialData().catch(() => setNotice('Mostramos una copia local mientras intentamos reconectar la agenda.')).finally(() => setLoading(false));
  }, []);

  const monthDays = useMemo(() => {
    const firstDay = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const totalDays = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0).getDate();
    return Array.from({ length: startOffset + totalDays }, (_, index) => index < startOffset ? null : new Date(monthCursor.getFullYear(), monthCursor.getMonth(), index - startOffset + 1));
  }, [monthCursor]);

  const availableTimes = useMemo(() => {
    if (!selectedService) return [];
    const day = selectedDate.getDay();
    if (day === 0) return [];
    const firstHour = day === 6 ? 10 : 9;
    const lastHour = day === 6 ? 14 : 18;
    const now = new Date();
    return Array.from({ length: (lastHour - firstHour + 1) * 2 }, (_, index) => {
      const hour = firstHour + Math.floor(index / 2);
      const minute = index % 2 === 0 ? 0 : 30;
      const start = new Date(selectedDate); start.setHours(hour, minute, 0, 0);
      const end = new Date(start.getTime() + selectedService.durationMinutes * 60000);
      const overlaps = appointments.some((appointment) => isActiveAppointment(appointment) && start < new Date(appointment.scheduledEnd) && end > new Date(appointment.scheduledStart));
      const closesLate = end.getHours() > (day === 6 ? 15 : 19) || (end.getHours() === (day === 6 ? 15 : 19) && end.getMinutes() > 0);
      return { label: start.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }), value: start.toISOString(), disabled: start < now || overlaps || closesLate };
    }).filter((slot) => !slot.disabled);
  }, [appointments, selectedDate, selectedService]);

  useEffect(() => {
    if (selectedTime && !availableTimes.some((time) => time.value === selectedTime)) setSelectedTime('');
  }, [availableTimes, selectedTime]);

  function showNotice(message: string): void { setNotice(message); window.setTimeout(() => setNotice(''), 4000); }

  function selectDate(date: Date): void {
    const next = new Date(date); next.setHours(0, 0, 0, 0); setSelectedDate(next); setSelectedTime(''); setBookingDone(null);
  }

  async function handleBooking(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!selectedService || !selectedTime || bookingForm.clientName.trim().length < 2 || bookingForm.whatsapp.trim().length < 6) { showNotice('Completá tus datos y elegí un horario para reservar.'); return; }
    setSaving(true);
    try {
      const appointment = await reserveAppointment({ serviceId: selectedService.id, clientName: bookingForm.clientName, whatsapp: bookingForm.whatsapp, notes: bookingForm.notes, scheduledStart: selectedTime });
      setAppointments((current) => [...current, appointment]); setBookingDone(appointment); setSelectedTime(''); setBookingForm({ clientName: '', whatsapp: '', notes: '' });
    } catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos tomar la reserva.'); }
    finally { setSaving(false); }
  }

  function whatsappLink(appointment: Appointment): string {
    const service = appointment.serviceId ? serviceMap.get(appointment.serviceId)?.name : 'turno';
    const message = `Hola, soy ${appointment.clientName}. Quiero confirmar mi ${service} el ${formatDate(appointment.scheduledStart)} a las ${new Date(appointment.scheduledStart).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}.`;
    return `https://wa.me/${cleanWhatsapp(settings.whatsapp)}?text=${encodeURIComponent(message)}`;
  }

  function handleOwnerMode(): void { setMode('duena'); setMobileMenu(false); }

  function unlockOwner(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (pinInput === ownerPin) { setOwnerUnlocked(true); localStorage.setItem('luna-owner-unlocked', 'true'); setPinInput(''); }
    else showNotice('Ese PIN no coincide.');
  }

  async function changeAppointmentStatus(id: string, status: Appointment['status']): Promise<void> {
    try { const updated = await updateAppointment(id, { status }); setAppointments((current) => current.map((item) => item.id === id ? updated : item)); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos actualizar el turno.'); }
  }

  async function saveReschedule(id: string): Promise<void> {
    const appointment = appointments.find((item) => item.id === id);
    if (!appointment || !rescheduleValue) return;
    const service = appointment.serviceId ? serviceMap.get(appointment.serviceId) : undefined;
    const end = new Date(new Date(rescheduleValue).getTime() + (service?.durationMinutes ?? 60) * 60000).toISOString();
    try { const updated = await updateAppointment(id, { scheduledStart: new Date(rescheduleValue).toISOString(), scheduledEnd: end, status: 'rescheduled' }); setAppointments((current) => current.map((item) => item.id === id ? updated : item)); setReschedulingId(null); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos reprogramar el turno.'); }
  }

  async function saveBlock(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!blockForm.start || !blockForm.end) return;
    try { const block = await blockTime(new Date(blockForm.start).toISOString(), new Date(blockForm.end).toISOString(), blockForm.notes); setAppointments((current) => [...current, block]); setBlockForm({ start: '', end: '', notes: 'Bloqueo personal' }); showNotice('Horario bloqueado.'); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos bloquear ese horario.'); }
  }

  function startEditService(service: Service): void { setEditingServiceId(service.id); setServiceForm({ name: service.name, description: service.description, category: service.category, durationMinutes: service.durationMinutes, price: service.price, imageUrl: service.imageUrl, active: service.active, sortOrder: service.sortOrder }); }

  async function saveService(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!serviceForm.name.trim() || serviceForm.price < 0) return;
    try {
      if (editingServiceId) { const updated = await updateService(editingServiceId, serviceForm); setServices((current) => current.map((item) => item.id === editingServiceId ? updated : item)); }
      else { const created = await createService(serviceForm); setServices((current) => [...current, created]); }
      setEditingServiceId(null); setServiceForm({ ...emptyService, sortOrder: services.length + 1 });
    } catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos guardar el servicio.'); }
  }

  async function toggleService(service: Service): Promise<void> {
    try { const updated = await updateService(service.id, { active: !service.active }); setServices((current) => current.map((item) => item.id === service.id ? updated : item)); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos cambiar el servicio.'); }
  }

  async function removeService(service: Service): Promise<void> {
    if (!window.confirm(`¿Eliminar ${service.name}?`)) return;
    try { await deleteService(service.id); setServices((current) => current.filter((item) => item.id !== service.id)); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos eliminarlo.'); }
  }

  async function saveBrand(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    try { const updated = await updateStudioSettings(brandForm); setSettings(updated); setBrandForm(updated); if (brandFormPin !== ownerPin) { setOwnerPin(brandFormPin); localStorage.setItem('luna-owner-pin', brandFormPin); } showNotice('La identidad del estudio quedó actualizada.'); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos guardar la marca.'); }
  }

  const [brandFormPin, setBrandFormPin] = useState(ownerPin);

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>, target: 'cover' | 'gallery'): Promise<void> {
    const file = event.target.files?.[0]; if (!file) return;
    try { const url = await uploadMedia(file); if (target === 'cover') setBrandForm((current) => ({ ...current, coverImageUrl: url })); else setGalleryForm((current) => ({ ...current, imageUrl: url })); showNotice('Imagen lista para guardar.'); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos subir la imagen.'); }
  }

  async function saveGalleryItem(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault(); if (!galleryForm.title.trim() || !galleryForm.imageUrl.trim()) return;
    try { const created = await createGalleryItem({ title: galleryForm.title, category: galleryForm.category, imageUrl: galleryForm.imageUrl, active: true }); setGallery((current) => [created, ...current]); setGalleryForm({ title: '', category: 'Semi', imageUrl: '' }); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos sumar la foto.'); }
  }

  async function removeGalleryItem(item: GalleryItem): Promise<void> {
    try { await deleteGalleryItem(item.id); setGallery((current) => current.filter((galleryItem) => galleryItem.id !== item.id)); }
    catch (error) { showNotice(error instanceof Error ? error.message : 'No pudimos quitar la foto.'); }
  }

  if (loading) return <div className="min-h-screen bg-[var(--paper)] flex items-center justify-center text-[var(--ink)]"><div className="text-center"><div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--ink)]" /><p className="font-sans text-sm">Preparando tu ritual...</p></div></div>;

  return (
    <div className={`min-h-screen theme-${settings.theme}`}>
      {notice && <div className="fixed left-1/2 top-5 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-[var(--ink)] px-5 py-3 text-sm text-white shadow-xl"><Check size={16} />{notice}</div>}
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--paper)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <button onClick={() => { setMode('clienta'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="group text-left" aria-label="Volver al inicio">
            <span className="block font-display text-2xl leading-none tracking-[-0.04em] text-[var(--ink)]">{settings.studioName}</span><span className="mt-1 block font-sans text-[9px] uppercase tracking-[0.28em] text-[var(--muted)]">Nail studio · beauty rituals</span>
          </button>
          <nav className="hidden items-center gap-7 md:flex"><a href="#servicios" className="nav-link">Servicios</a><a href="#galeria" className="nav-link">Galería</a><a href="#turnos" className="nav-link">Turnos</a><button onClick={handleOwnerMode} className="nav-link flex items-center gap-1.5"><LockKeyhole size={13} /> Dueña</button></nav>
          <div className="flex items-center gap-2"><button onClick={() => document.getElementById('turnos')?.scrollIntoView({ behavior: 'smooth' })} className="hidden rounded-full bg-[var(--ink)] px-5 py-3 font-sans text-xs font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[var(--accent)] sm:block">Reservar turno <ArrowUpRight className="ml-1 inline" size={14} /></button><button className="rounded-full p-2 text-[var(--ink)] md:hidden" onClick={() => setMobileMenu((value) => !value)} aria-label="Abrir menú">{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button></div>
        </div>
        {mobileMenu && <div className="border-t border-[var(--line)] bg-[var(--paper)] px-5 py-4 md:hidden"><div className="flex flex-col gap-4 text-sm"><a href="#servicios" onClick={() => setMobileMenu(false)}>Servicios</a><a href="#galeria" onClick={() => setMobileMenu(false)}>Galería</a><a href="#turnos" onClick={() => setMobileMenu(false)}>Turnos</a><button className="text-left" onClick={handleOwnerMode}>Acceso dueña</button></div></div>}
      </header>

      {mode === 'clienta' ? <ClientView
        settings={settings} services={activeServices} selectedService={selectedService} selectedServiceId={selectedServiceId} setSelectedServiceId={setSelectedServiceId}
        monthCursor={monthCursor} setMonthCursor={setMonthCursor} monthDays={monthDays} selectedDate={selectedDate} selectDate={selectDate}
        availableTimes={availableTimes} selectedTime={selectedTime} setSelectedTime={setSelectedTime} bookingForm={bookingForm} setBookingForm={setBookingForm}
        bookingDone={bookingDone} handleBooking={handleBooking} saving={saving} gallery={visibleGallery} galleryFilter={galleryFilter} setGalleryFilter={setGalleryFilter} whatsappLink={whatsappLink}
      /> : <OwnerView
        settings={settings} ownerUnlocked={ownerUnlocked} pinInput={pinInput} setPinInput={setPinInput} unlockOwner={unlockOwner} ownerTab={ownerTab} setOwnerTab={setOwnerTab}
        appointments={ownerAppointments} services={services} serviceMap={serviceMap} changeAppointmentStatus={changeAppointmentStatus} reschedulingId={reschedulingId} setReschedulingId={setReschedulingId}
        rescheduleValue={rescheduleValue} setRescheduleValue={setRescheduleValue} saveReschedule={saveReschedule} blockForm={blockForm} setBlockForm={setBlockForm} saveBlock={saveBlock}
        serviceForm={serviceForm} setServiceForm={setServiceForm} editingServiceId={editingServiceId} setEditingServiceId={setEditingServiceId} saveService={saveService} startEditService={startEditService} toggleService={toggleService} removeService={removeService}
        brandForm={brandForm} setBrandForm={setBrandForm} brandFormPin={brandFormPin} setBrandFormPin={setBrandFormPin} saveBrand={saveBrand} handleFileUpload={handleFileUpload}
        gallery={gallery} galleryForm={galleryForm} setGalleryForm={setGalleryForm} saveGalleryItem={saveGalleryItem} removeGalleryItem={removeGalleryItem} settingsName={settings.studioName}
      />}
    </div>
  );
}

type ClientViewProps = {
  settings: StudioSettings; services: Service[]; selectedService?: Service; selectedServiceId: string; setSelectedServiceId: (id: string) => void;
  monthCursor: Date; setMonthCursor: (date: Date) => void; monthDays: (Date | null)[]; selectedDate: Date; selectDate: (date: Date) => void;
  availableTimes: { label: string; value: string; disabled: boolean }[]; selectedTime: string; setSelectedTime: (value: string) => void;
  bookingForm: { clientName: string; whatsapp: string; notes: string }; setBookingForm: (value: { clientName: string; whatsapp: string; notes: string }) => void;
  bookingDone: Appointment | null; handleBooking: (event: FormEvent<HTMLFormElement>) => Promise<void>; saving: boolean; gallery: GalleryItem[]; galleryFilter: string; setGalleryFilter: (value: string) => void; whatsappLink: (appointment: Appointment) => string;
};

function ClientView(props: ClientViewProps) {
  const { settings, services, selectedService, selectedServiceId, setSelectedServiceId, monthCursor, setMonthCursor, monthDays, selectedDate, selectDate, availableTimes, selectedTime, setSelectedTime, bookingForm, setBookingForm, bookingDone, handleBooking, saving, gallery, galleryFilter, setGalleryFilter, whatsappLink } = props;
  return <main>
    <section className="mx-auto grid max-w-7xl gap-8 px-5 pb-16 pt-10 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:px-8 lg:pb-24 lg:pt-16">
      <div className="max-w-xl"><p className="eyebrow">Nails, beauty & slow moments · Palermo</p><h1 className="mt-5 font-display text-[clamp(3.2rem,8vw,6.6rem)] leading-[0.88] tracking-[-0.07em] text-[var(--ink)]">Manos cuidadas, <em className="text-[var(--accent)]">rituales</em> que quedan.</h1><p className="mt-7 max-w-md font-sans text-base leading-7 text-[var(--muted)]">Un estudio íntimo para regalarte tiempo, detalle y uñas que se sienten muy vos.</p><div className="mt-8 flex flex-wrap gap-3"><a href="#turnos" className="rounded-full bg-[var(--ink)] px-6 py-3.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[var(--accent)]">Elegir mi turno <ArrowRight className="ml-1 inline" size={16} /></a><a href="#galeria" className="rounded-full border border-[var(--ink)] px-6 py-3.5 text-sm font-semibold text-[var(--ink)] transition hover:bg-[var(--ink)] hover:text-white">Ver trabajos</a></div><div className="mt-12 grid max-w-lg grid-cols-3 gap-5 border-t border-[var(--line)] pt-5">{trustPoints.map(({ icon: Icon, title, text }) => <div key={title}><Icon size={19} strokeWidth={1.5} className="text-[var(--accent)]" /><p className="mt-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)]">{title}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{text}</p></div>)}</div></div>
      <div className="relative min-h-[500px] overflow-hidden rounded-[2rem] bg-[var(--blush)] lg:min-h-[680px]"><img src={settings.coverImageUrl} alt="Manicure editorial en Luna Estudio" className="absolute inset-0 h-full w-full object-cover mix-blend-multiply opacity-90" /><div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/10" /><div className="absolute left-5 top-5 rounded-full border border-white/70 bg-white/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--ink)] backdrop-blur">Buenos Aires · desde 2019</div><div className="absolute bottom-6 left-6 right-6 flex items-end justify-between text-white"><div><p className="font-display text-4xl leading-none">Tu momento</p><p className="mt-2 text-xs uppercase tracking-[0.2em]">empieza acá</p></div><Sparkles size={29} strokeWidth={1.3} /></div></div>
    </section>

    <section id="servicios" className="border-y border-[var(--line)] bg-white/45"><div className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div><p className="eyebrow">Elegí tu ritual</p><h2 className="section-title">Pequeños lujos, <em>bien hechos.</em></h2></div><p className="max-w-xs text-sm leading-6 text-[var(--muted)]">Servicios pensados para que salgas impecable, sin apuro y con ganas de volver.</p></div><div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{services.map((service) => <article key={service.id} className={`group overflow-hidden rounded-2xl border bg-white transition hover:-translate-y-1 hover:shadow-xl ${selectedServiceId === service.id ? 'border-[var(--ink)] shadow-lg' : 'border-[var(--line)]'}`}><div className="relative aspect-[1.15] overflow-hidden"><img src={service.imageUrl} alt={service.name} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /><span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--ink)]">{service.category}</span></div><div className="p-5"><div className="flex items-center justify-between gap-2"><h3 className="font-display text-2xl text-[var(--ink)]">{service.name}</h3><span className="font-sans text-sm font-semibold text-[var(--ink)]">{formatCurrency(service.price)}</span></div><p className="mt-2 min-h-10 text-xs leading-5 text-[var(--muted)]">{service.description}</p><div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-4"><span className="flex items-center gap-1.5 text-xs text-[var(--muted)]"><Clock3 size={14} />{service.durationMinutes} min</span><button onClick={() => { setSelectedServiceId(service.id); document.getElementById('turnos')?.scrollIntoView({ behavior: 'smooth' }); }} className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--ink)] hover:text-[var(--accent)]">Elegir <ArrowUpRight className="ml-1 inline" size={14} /></button></div></div></article>)}</div></div></section>

    <section id="turnos" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 lg:px-8 lg:py-24"><div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start"><div><p className="eyebrow">Agenda online</p><h2 className="section-title">Tu próximo <em>momento.</em></h2><p className="mt-5 max-w-sm text-sm leading-6 text-[var(--muted)]">Seleccioná un servicio, encontrá un horario cómodo y recibí el resumen directo en WhatsApp.</p><div className="mt-8 rounded-2xl bg-[var(--blush)] p-5"><p className="font-display text-xl text-[var(--ink)]">Una reserva simple</p><div className="mt-4 space-y-4 text-sm text-[var(--muted)]"><p className="flex gap-3"><span className="number-dot">1</span>Elegís el servicio y el día.</p><p className="flex gap-3"><span className="number-dot">2</span>Completás tus datos de contacto.</p><p className="flex gap-3"><span className="number-dot">3</span>Confirmamos todo por WhatsApp.</p></div><p className="mt-5 border-t border-[var(--accent)]/20 pt-4 text-xs leading-5 text-[var(--muted)]">{settings.depositPolicy}</p></div></div><div className="rounded-3xl border border-[var(--line)] bg-white p-5 shadow-sm lg:p-8"><div className="flex flex-wrap items-center justify-between gap-4"><div><span className="eyebrow">Paso 01</span><h3 className="mt-2 font-display text-3xl text-[var(--ink)]">Elegí cuándo venir</h3></div><div className="flex items-center gap-2 rounded-full bg-[var(--paper)] p-1"><button onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))} className="rounded-full p-2 hover:bg-white" aria-label="Mes anterior"><ChevronLeft size={17} /></button><span className="min-w-32 text-center text-xs font-bold capitalize text-[var(--ink)]">{new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(monthCursor)}</span><button onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))} className="rounded-full p-2 hover:bg-white" aria-label="Mes siguiente"><ChevronRight size={17} /></button></div></div><div className="mt-7 grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((day) => <span key={day} className="pb-2">{day}</span>)}{monthDays.map((date, index) => date ? <button key={date.toISOString()} onClick={() => selectDate(date)} className={`calendar-day ${selectedDate.toDateString() === date.toDateString() ? 'calendar-day-selected' : ''} ${date.getDay() === 0 ? 'text-[var(--line-strong)]' : ''}`}>{date.getDate()}</button> : <span key={`empty-${index}`} />)}</div><div className="mt-8 border-t border-[var(--line)] pt-6"><div className="flex items-end justify-between gap-3"><div><span className="eyebrow">Paso 02 · {formatDate(selectedDate)}</span><p className="mt-1 font-display text-2xl text-[var(--ink)]">Horarios disponibles</p></div>{selectedService && <span className="text-right text-xs leading-5 text-[var(--muted)]">{selectedService.name}<br />{selectedService.durationMinutes} min</span>}</div><div className="mt-4 flex flex-wrap gap-2">{availableTimes.length ? availableTimes.map((time) => <button key={time.value} onClick={() => setSelectedTime(time.value)} className={`time-pill ${selectedTime === time.value ? 'time-pill-selected' : ''}`}>{time.label}</button>) : <p className="rounded-xl bg-[var(--paper)] px-4 py-3 text-sm text-[var(--muted)]">No quedan horarios para este día. Probá con otra fecha.</p>}</div></div><form onSubmit={handleBooking} className="mt-8 border-t border-[var(--line)] pt-6"><div className="flex items-end justify-between"><div><span className="eyebrow">Paso 03</span><p className="mt-1 font-display text-2xl text-[var(--ink)]">Tus datos</p></div><UserRound size={20} className="text-[var(--accent)]" /></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="field-label">Nombre y apellido<input required value={bookingForm.clientName} onChange={(event) => setBookingForm({ ...bookingForm, clientName: event.target.value })} placeholder="¿Cómo te llamás?" /></label><label className="field-label">WhatsApp<input required value={bookingForm.whatsapp} onChange={(event) => setBookingForm({ ...bookingForm, whatsapp: event.target.value })} placeholder="11 1234 5678" /></label><label className="field-label sm:col-span-2">¿Algo que quieras contarnos?<textarea value={bookingForm.notes} onChange={(event) => setBookingForm({ ...bookingForm, notes: event.target.value })} placeholder="Ej: primera vez, inspiración, alergias..." rows={3} /></label></div><button disabled={saving || !selectedTime} className="mt-5 w-full rounded-full bg-[var(--ink)] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40">{saving ? 'Guardando tu turno...' : 'Solicitar este turno'} <ArrowRight className="ml-1 inline" size={16} /></button></form>{bookingDone && <div className="mt-5 rounded-2xl bg-[var(--sage)] p-5"><div className="flex gap-3"><div className="mt-0.5 rounded-full bg-white p-1 text-[var(--sage-dark)]"><Check size={16} /></div><div><p className="font-semibold text-[var(--ink)]">Tu solicitud quedó registrada.</p><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{formatDate(bookingDone.scheduledStart)} a las {new Date(bookingDone.scheduledStart).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}. Te esperamos para confirmar por WhatsApp.</p><a href={whatsappLink(bookingDone)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-[var(--ink)]">Enviar resumen por WhatsApp <ExternalLink size={13} /></a></div></div></div>}</div></div></section>

    <section id="galeria" className="border-y border-[var(--line)] bg-[var(--blush)]/60"><div className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20"><div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="eyebrow">Nuestro trabajo</p><h2 className="section-title">Detalles que hablan <em>de vos.</em></h2></div><div className="flex flex-wrap gap-2">{galleryFilters.map((filter) => <button key={filter} onClick={() => setGalleryFilter(filter)} className={`filter-pill ${galleryFilter === filter ? 'filter-pill-active' : ''}`}>{filter}</button>)}</div></div>{gallery.length ? <div className="mt-9 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{gallery.map((item) => <article key={item.id} className="group relative aspect-square overflow-hidden rounded-2xl bg-white"><img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /><div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-4 pb-4 pt-12 text-white"><p className="font-display text-xl">{item.title}</p><p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/75">{item.category}</p></div></article>)}</div> : <div className="mt-8 rounded-2xl border border-dashed border-[var(--accent)] bg-white/40 p-10 text-center text-sm text-[var(--muted)]">Todavía no hay fotos en esta categoría.</div>}</div></section>

    <section className="mx-auto max-w-7xl px-5 py-16 lg:px-8 lg:py-20"><div className="flex items-end justify-between gap-4"><div><p className="eyebrow">Palabras bonitas</p><h2 className="section-title">Lo que dicen <em>ellas.</em></h2></div><Star className="hidden text-[var(--accent)] sm:block" fill="currentColor" size={27} /></div><div className="mt-8 grid gap-4 md:grid-cols-3">{reviews.map((review) => <article key={review.name} className="rounded-2xl border border-[var(--line)] bg-white p-6"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--blush)] font-display text-sm text-[var(--ink)]">{review.initials}</div><div><p className="text-sm font-semibold text-[var(--ink)]">{review.name}</p><p className="text-[11px] text-[var(--muted)]">{review.service}</p></div></div><div className="flex gap-0.5 text-[var(--gold)]">{Array.from({ length: 5 }).map((_, index) => <Star key={index} size={12} fill="currentColor" />)}</div></div><p className="mt-6 font-display text-xl leading-7 text-[var(--ink)]">“{review.text}”</p></article>)}</div></section>

    <footer className="bg-[var(--ink)] text-white"><div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 lg:grid-cols-[1.25fr_0.75fr_0.75fr_1fr] lg:px-8"><div><p className="font-display text-3xl tracking-[-0.04em]">{settings.studioName}</p><p className="mt-3 max-w-xs text-sm leading-6 text-white/60">{settings.tagline}. Un espacio para bajar un cambio y salir con las manos lindas.</p><div className="mt-6 flex gap-3"><a href="#" className="rounded-full border border-white/20 p-2.5 text-white/70 hover:border-white hover:text-white" aria-label="Instagram"><Instagram size={16} /></a><a href={`https://wa.me/${cleanWhatsapp(settings.whatsapp)}`} className="rounded-full border border-white/20 p-2.5 text-white/70 hover:border-white hover:text-white" aria-label="WhatsApp"><MessageCircle size={16} /></a></div></div><div><p className="footer-label">Visitanos</p><p className="mt-4 flex gap-2 text-sm leading-6 text-white/70"><MapPin size={16} className="mt-0.5 shrink-0" />{settings.address}</p><p className="mt-3 flex gap-2 text-sm leading-6 text-white/70"><Phone size={16} className="mt-0.5 shrink-0" />{settings.whatsapp}</p></div><div><p className="footer-label">Horarios</p><div className="mt-4 space-y-2 text-sm text-white/70">{Object.entries(settings.hours).slice(0, 4).map(([day, hours]) => <p key={day} className="flex justify-between gap-4 capitalize"><span>{day}</span><span>{hours}</span></p>)}</div></div><div><p className="footer-label">Un ritual para vos</p><p className="mt-4 text-sm leading-6 text-white/70">Reservá tu espacio y dejá que el detalle haga lo suyo.</p><a href="#turnos" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white">Agendar ahora <ArrowRight size={15} /></a></div></div><div className="border-t border-white/10 px-5 py-5 text-center text-[11px] text-white/40 lg:px-8">© {new Date().getFullYear()} {settings.studioName} · Hecho con intención.</div></footer>
  </main>;
}

// Owner dashboard kept behind the basic shared-device gate requested by the studio workflow.
type OwnerViewProps = {
  settings: StudioSettings; ownerUnlocked: boolean; pinInput: string; setPinInput: (value: string) => void; unlockOwner: (event: FormEvent<HTMLFormElement>) => void;
  ownerTab: 'turnos' | 'servicios' | 'marca'; setOwnerTab: (tab: 'turnos' | 'servicios' | 'marca') => void; appointments: Appointment[]; services: Service[]; serviceMap: Map<string, Service>;
  changeAppointmentStatus: (id: string, status: Appointment['status']) => Promise<void>; reschedulingId: string | null; setReschedulingId: (id: string | null) => void; rescheduleValue: string; setRescheduleValue: (value: string) => void; saveReschedule: (id: string) => Promise<void>;
  blockForm: { start: string; end: string; notes: string }; setBlockForm: (value: { start: string; end: string; notes: string }) => void; saveBlock: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  serviceForm: NewServiceInput; setServiceForm: (value: NewServiceInput) => void; editingServiceId: string | null; setEditingServiceId: (value: string | null) => void; saveService: (event: FormEvent<HTMLFormElement>) => Promise<void>; startEditService: (service: Service) => void; toggleService: (service: Service) => Promise<void>; removeService: (service: Service) => Promise<void>;
  brandForm: StudioSettings; setBrandForm: (value: StudioSettings) => void; brandFormPin: string; setBrandFormPin: (value: string) => void; saveBrand: (event: FormEvent<HTMLFormElement>) => Promise<void>; handleFileUpload: (event: ChangeEvent<HTMLInputElement>, target: 'cover' | 'gallery') => Promise<void>;
  gallery: GalleryItem[]; galleryForm: { title: string; category: string; imageUrl: string }; setGalleryForm: (value: { title: string; category: string; imageUrl: string }) => void; saveGalleryItem: (event: FormEvent<HTMLFormElement>) => Promise<void>; removeGalleryItem: (item: GalleryItem) => Promise<void>; settingsName: string;
};

function OwnerView(props: OwnerViewProps) {
  if (!props.ownerUnlocked) return <section className="mx-auto flex min-h-[calc(100vh-80px)] max-w-md items-center justify-center px-5 py-16"><div className="w-full rounded-3xl border border-[var(--line)] bg-white p-8 text-center shadow-sm"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--blush)]"><LockKeyhole size={23} /></div><p className="eyebrow mt-6">Espacio privado</p><h1 className="mt-2 font-display text-4xl">Hola, dueña.</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">Ingresá el PIN de acceso para administrar tu agenda y tu marca.</p><form onSubmit={props.unlockOwner} className="mt-7"><input autoFocus type="password" inputMode="numeric" value={props.pinInput} onChange={(event) => props.setPinInput(event.target.value)} placeholder="••••" className="w-full rounded-xl border border-[var(--line)] bg-[var(--paper)] px-4 py-4 text-center text-xl tracking-[0.4em] outline-none focus:border-[var(--ink)]" /><button className="mt-3 w-full rounded-full bg-[var(--ink)] py-4 text-sm font-semibold text-white hover:bg-[var(--accent)]">Entrar al panel</button></form><p className="mt-5 text-[11px] leading-5 text-[var(--muted)]">PIN inicial: 2468 · Podés cambiarlo desde Mi Marca.</p></div></section>;
  const { settings, ownerTab, setOwnerTab, appointments, services, serviceMap, changeAppointmentStatus, reschedulingId, setReschedulingId, rescheduleValue, setRescheduleValue, saveReschedule, blockForm, setBlockForm, saveBlock, serviceForm, setServiceForm, editingServiceId, setEditingServiceId, saveService, startEditService, toggleService, removeService, brandForm, setBrandForm, brandFormPin, setBrandFormPin, saveBrand, handleFileUpload, gallery, galleryForm, setGalleryForm, saveGalleryItem, removeGalleryItem } = props;
  return <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8 lg:py-16"><div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="eyebrow">Panel de gestión · {settings.studioName}</p><h1 className="mt-3 font-display text-5xl tracking-[-0.05em] md:text-6xl">Tu estudio, <em>en tus manos.</em></h1></div><button onClick={() => { localStorage.setItem('luna-owner-unlocked', 'false'); window.location.reload(); }} className="self-start rounded-full border border-[var(--line)] px-4 py-2 text-xs font-semibold text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)]">Bloquear panel</button></div><div className="mt-10 grid grid-cols-3 gap-3 md:max-w-xl"><div className="stat-card"><CalendarDays size={17} /><strong>{appointments.filter((item) => item.status === 'pending').length}</strong><span>Pendientes</span></div><div className="stat-card"><Check size={17} /><strong>{appointments.filter((item) => item.status === 'confirmed').length}</strong><span>Confirmados</span></div><div className="stat-card"><Scissors size={17} /><strong>{services.filter((item) => item.active).length}</strong><span>Servicios activos</span></div></div><div className="mt-12 flex gap-1 overflow-x-auto border-b border-[var(--line)]"><button onClick={() => setOwnerTab('turnos')} className={`owner-tab ${ownerTab === 'turnos' ? 'owner-tab-active' : ''}`}>Turnos</button><button onClick={() => setOwnerTab('servicios')} className={`owner-tab ${ownerTab === 'servicios' ? 'owner-tab-active' : ''}`}>Servicios</button><button onClick={() => setOwnerTab('marca')} className={`owner-tab ${ownerTab === 'marca' ? 'owner-tab-active' : ''}`}>Mi Marca</button></div>{ownerTab === 'turnos' && <OwnerAppointments appointments={appointments} serviceMap={serviceMap} changeAppointmentStatus={changeAppointmentStatus} reschedulingId={reschedulingId} setReschedulingId={setReschedulingId} rescheduleValue={rescheduleValue} setRescheduleValue={setRescheduleValue} saveReschedule={saveReschedule} blockForm={blockForm} setBlockForm={setBlockForm} saveBlock={saveBlock} />}{ownerTab === 'servicios' && <OwnerServices services={services} serviceForm={serviceForm} setServiceForm={setServiceForm} editingServiceId={editingServiceId} setEditingServiceId={setEditingServiceId} saveService={saveService} startEditService={startEditService} toggleService={toggleService} removeService={removeService} />}{ownerTab === 'marca' && <OwnerBrand brandForm={brandForm} setBrandForm={setBrandForm} brandFormPin={brandFormPin} setBrandFormPin={setBrandFormPin} saveBrand={saveBrand} handleFileUpload={handleFileUpload} gallery={gallery} galleryForm={galleryForm} setGalleryForm={setGalleryForm} saveGalleryItem={saveGalleryItem} removeGalleryItem={removeGalleryItem} />}</main>;
}

type OwnerAppointmentsProps = Pick<OwnerViewProps, 'appointments' | 'serviceMap' | 'changeAppointmentStatus' | 'reschedulingId' | 'setReschedulingId' | 'rescheduleValue' | 'setRescheduleValue' | 'saveReschedule' | 'blockForm' | 'setBlockForm' | 'saveBlock'>;
function OwnerAppointments(props: OwnerAppointmentsProps) { const { appointments, serviceMap, changeAppointmentStatus, reschedulingId, setReschedulingId, rescheduleValue, setRescheduleValue, saveReschedule, blockForm, setBlockForm, saveBlock } = props; return <div className="grid gap-8 py-8 lg:grid-cols-[1.35fr_0.65fr]"><section><div className="mb-5 flex items-end justify-between"><div><p className="eyebrow">Agenda viva</p><h2 className="mt-2 font-display text-3xl">Próximos turnos</h2></div><span className="rounded-full bg-[var(--blush)] px-3 py-1 text-xs font-semibold">{appointments.length} en agenda</span></div><div className="space-y-3">{appointments.length ? appointments.map((appointment) => { const service = appointment.serviceId ? serviceMap.get(appointment.serviceId) : undefined; return <article key={appointment.id} className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div className="flex gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--paper)] text-[var(--accent)]"><CalendarDays size={20} /></div><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-2xl">{appointment.clientName}</h3><span className={`status status-${appointment.status}`}>{appointment.status === 'blocked' ? 'Bloqueado' : appointment.status === 'pending' ? 'Pendiente' : appointment.status === 'confirmed' ? 'Confirmado' : 'Reprogramado'}</span></div><p className="mt-1 text-sm text-[var(--muted)]">{service?.name ?? 'Bloqueo de agenda'} · {formatShortDate(appointment.scheduledStart)} · {appointment.whatsapp}</p>{appointment.notes && <p className="mt-3 text-xs italic text-[var(--muted)]">“{appointment.notes}”</p>}</div></div><div className="flex flex-wrap gap-2 sm:justify-end">{appointment.status === 'pending' && <button onClick={() => changeAppointmentStatus(appointment.id, 'confirmed')} className="action-button action-button-dark"><Check size={14} />Confirmar</button>}{appointment.status !== 'blocked' && appointment.status !== 'cancelled' && <button onClick={() => { setReschedulingId(appointment.id); setRescheduleValue(toDatetimeLocal(appointment.scheduledStart)); }} className="action-button"><Pencil size={14} />Mover</button>}<button onClick={() => changeAppointmentStatus(appointment.id, 'cancelled')} className="action-button action-button-danger"><X size={14} />Cancelar</button></div></div>{reschedulingId === appointment.id && <div className="mt-4 flex flex-col gap-2 border-t border-[var(--line)] pt-4 sm:flex-row"><input type="datetime-local" value={rescheduleValue} onChange={(event) => setRescheduleValue(event.target.value)} className="field-input" /><button onClick={() => saveReschedule(appointment.id)} className="action-button action-button-dark">Guardar cambio</button><button onClick={() => setReschedulingId(null)} className="action-button">Cerrar</button></div>}</article>; }) : <div className="empty-state"><CalendarDays size={25} /><p>No hay turnos próximos todavía.</p><span>Las reservas nuevas van a aparecer acá.</span></div>}</div></section><form onSubmit={saveBlock} className="h-fit rounded-2xl bg-[var(--ink)] p-6 text-white"><p className="eyebrow text-white/50">Cuidá tus tiempos</p><h2 className="mt-2 font-display text-3xl">Bloquear horario</h2><p className="mt-2 text-sm leading-6 text-white/60">Reservá un espacio para descanso, compras o trabajo interno.</p><div className="mt-6 space-y-3"><label className="owner-field-label">Desde<input required type="datetime-local" value={blockForm.start} onChange={(event) => setBlockForm({ ...blockForm, start: event.target.value })} /></label><label className="owner-field-label">Hasta<input required type="datetime-local" value={blockForm.end} onChange={(event) => setBlockForm({ ...blockForm, end: event.target.value })} /></label><label className="owner-field-label">Motivo<input value={blockForm.notes} onChange={(event) => setBlockForm({ ...blockForm, notes: event.target.value })} /></label></div><button className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-bold text-[var(--ink)] hover:bg-[var(--blush)]">Bloquear espacio</button></form></div>; }

type OwnerServicesProps = Pick<OwnerViewProps, 'services' | 'serviceForm' | 'setServiceForm' | 'editingServiceId' | 'setEditingServiceId' | 'saveService' | 'startEditService' | 'toggleService' | 'removeService'>;
function OwnerServices(props: OwnerServicesProps) { const { services, serviceForm, setServiceForm, editingServiceId, setEditingServiceId, saveService, startEditService, toggleService, removeService } = props; return <div className="grid gap-8 py-8 lg:grid-cols-[0.8fr_1.2fr]"><form onSubmit={saveService} className="h-fit rounded-2xl border border-[var(--line)] bg-white p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">{editingServiceId ? 'Editar servicio' : 'Nuevo servicio'}</p><h2 className="mt-2 font-display text-3xl">Tu carta</h2></div>{editingServiceId && <button type="button" onClick={() => { setEditingServiceId(null); setServiceForm(emptyService); }} className="rounded-full p-2 hover:bg-[var(--paper)]"><X size={17} /></button>}</div><div className="mt-6 space-y-3"><label className="field-label">Nombre<input required value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} placeholder="Ej. Kapping nude" /></label><label className="field-label">Descripción<textarea value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} rows={3} /></label><div className="grid grid-cols-2 gap-3"><label className="field-label">Categoría<select value={serviceForm.category} onChange={(event) => setServiceForm({ ...serviceForm, category: event.target.value })}><option>Semi</option><option>Kapping</option><option>Soft Gel</option><option>Diseños</option></select></label><label className="field-label">Duración<select value={serviceForm.durationMinutes} onChange={(event) => setServiceForm({ ...serviceForm, durationMinutes: Number(event.target.value) })}><option value={45}>45 min</option><option value={60}>60 min</option><option value={75}>75 min</option><option value={90}>90 min</option><option value={120}>120 min</option></select></label></div><label className="field-label">Precio<input required type="number" min="0" value={serviceForm.price} onChange={(event) => setServiceForm({ ...serviceForm, price: Number(event.target.value) })} /></label><label className="field-label">Foto<input value={serviceForm.imageUrl} onChange={(event) => setServiceForm({ ...serviceForm, imageUrl: event.target.value })} placeholder="Pegá una URL de imagen" /></label><label className="flex items-center gap-2 text-sm text-[var(--muted)]"><input type="checkbox" checked={serviceForm.active} onChange={(event) => setServiceForm({ ...serviceForm, active: event.target.checked })} />Visible para clientas</label></div><button className="mt-6 w-full rounded-full bg-[var(--ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--accent)]">{editingServiceId ? 'Guardar servicio' : 'Sumar servicio'} <ArrowRight className="ml-1 inline" size={15} /></button></form><section><div className="mb-5 flex items-end justify-between"><div><p className="eyebrow">Servicios publicados</p><h2 className="mt-2 font-display text-3xl">Lo que ofrecés</h2></div><span className="rounded-full bg-[var(--blush)] px-3 py-1 text-xs font-semibold">{services.length} servicios</span></div><div className="space-y-3">{services.map((service) => <article key={service.id} className={`flex items-center gap-4 rounded-2xl border bg-white p-4 ${service.active ? 'border-[var(--line)]' : 'border-dashed border-[var(--line-strong)] opacity-60'}`}><img src={service.imageUrl} alt="" className="h-16 w-16 rounded-xl object-cover" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-xl">{service.name}</h3><span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--muted)]">{service.category}</span></div><p className="mt-1 text-xs text-[var(--muted)]">{service.durationMinutes} min · {formatCurrency(service.price)} · {service.active ? 'Visible' : 'Oculto'}</p></div><div className="flex gap-1"><button onClick={() => startEditService(service)} className="rounded-full p-2 text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--ink)]" aria-label="Editar servicio"><Pencil size={16} /></button><button onClick={() => toggleService(service)} className="rounded-full p-2 text-[var(--muted)] hover:bg-[var(--paper)] hover:text-[var(--ink)]" aria-label="Activar o desactivar servicio">{service.active ? <X size={16} /> : <Check size={16} />}</button><button onClick={() => removeService(service)} className="rounded-full p-2 text-[var(--muted)] hover:bg-red-50 hover:text-red-700" aria-label="Eliminar servicio"><Trash2 size={16} /></button></div></article>)}</div></section></div>; }

type OwnerBrandProps = Pick<OwnerViewProps, 'brandForm' | 'setBrandForm' | 'brandFormPin' | 'setBrandFormPin' | 'saveBrand' | 'handleFileUpload' | 'gallery' | 'galleryForm' | 'setGalleryForm' | 'saveGalleryItem' | 'removeGalleryItem'>;
function OwnerBrand(props: OwnerBrandProps) { const { brandForm, setBrandForm, brandFormPin, setBrandFormPin, saveBrand, handleFileUpload, gallery, galleryForm, setGalleryForm, saveGalleryItem, removeGalleryItem } = props; return <div className="grid gap-8 py-8 lg:grid-cols-[0.9fr_1.1fr]"><form onSubmit={saveBrand} className="rounded-2xl border border-[var(--line)] bg-white p-6"><p className="eyebrow">Identidad del estudio</p><h2 className="mt-2 font-display text-3xl">Mi Marca</h2><div className="mt-6 space-y-3"><label className="field-label">Nombre del estudio<input value={brandForm.studioName} onChange={(event) => setBrandForm({ ...brandForm, studioName: event.target.value })} /></label><label className="field-label">Frase de marca<input value={brandForm.tagline} onChange={(event) => setBrandForm({ ...brandForm, tagline: event.target.value })} /></label><div className="grid grid-cols-2 gap-3"><label className="field-label">WhatsApp<input value={brandForm.whatsapp} onChange={(event) => setBrandForm({ ...brandForm, whatsapp: event.target.value })} /></label><label className="field-label">Ubicación<input value={brandForm.address} onChange={(event) => setBrandForm({ ...brandForm, address: event.target.value })} /></label></div><label className="field-label">Política de seña<textarea value={brandForm.depositPolicy} onChange={(event) => setBrandForm({ ...brandForm, depositPolicy: event.target.value })} rows={3} /></label><label className="field-label">PIN de dueña<input type="password" inputMode="numeric" value={brandFormPin} onChange={(event) => setBrandFormPin(event.target.value)} /></label></div><div className="mt-7"><p className="field-label">Tema visual</p><div className="mt-2 space-y-2">{themes.map((theme) => <button type="button" key={theme.id} onClick={() => setBrandForm({ ...brandForm, theme: theme.id })} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${brandForm.theme === theme.id ? 'border-[var(--ink)] bg-[var(--paper)]' : 'border-[var(--line)]'}`}><span className="flex overflow-hidden rounded-full">{theme.swatches.map((swatch) => <span key={swatch} className="h-6 w-6" style={{ backgroundColor: swatch }} />)}</span><span><strong className="block text-sm">{theme.label}</strong><small className="text-xs text-[var(--muted)]">{theme.detail}</small></span>{brandForm.theme === theme.id && <Check size={16} className="ml-auto" />}</button>)}</div></div><div className="mt-7"><label className="field-label">Portada<input value={brandForm.coverImageUrl} onChange={(event) => setBrandForm({ ...brandForm, coverImageUrl: event.target.value })} /></label><label className="mt-2 flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--line-strong)] px-4 py-3 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--paper)]">Subir una foto desde tu dispositivo<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => handleFileUpload(event, 'cover')} /></label><img src={brandForm.coverImageUrl} alt="Previsualización de portada" className="mt-3 aspect-video w-full rounded-xl object-cover" /></div><button className="mt-7 w-full rounded-full bg-[var(--ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--accent)]">Guardar identidad</button></form><section><div className="rounded-2xl bg-[var(--blush)] p-6"><p className="eyebrow">Galería</p><h2 className="mt-2 font-display text-3xl">Sumá una foto</h2><form onSubmit={saveGalleryItem} className="mt-5 space-y-3"><div className="grid gap-3 sm:grid-cols-2"><label className="field-label">Título<input required value={galleryForm.title} onChange={(event) => setGalleryForm({ ...galleryForm, title: event.target.value })} placeholder="Ej. French perlada" /></label><label className="field-label">Categoría<select value={galleryForm.category} onChange={(event) => setGalleryForm({ ...galleryForm, category: event.target.value })}><option>Semi</option><option>Kapping</option><option>Soft Gel</option><option>Diseños</option></select></label></div><label className="field-label">URL de la foto<input required value={galleryForm.imageUrl} onChange={(event) => setGalleryForm({ ...galleryForm, imageUrl: event.target.value })} placeholder="O subí una imagen abajo" /></label><label className="flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--accent)] bg-white/40 px-4 py-3 text-xs font-semibold text-[var(--muted)]">Subir imagen<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => handleFileUpload(event, 'gallery')} /></label>{galleryForm.imageUrl && <img src={galleryForm.imageUrl} alt="Previsualización de galería" className="aspect-video w-full rounded-xl object-cover" />}<button className="w-full rounded-full bg-[var(--ink)] py-3.5 text-sm font-semibold text-white hover:bg-[var(--accent)]"><Plus className="mr-1 inline" size={15} />Sumar a la galería</button></form></div><div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">{gallery.map((item) => <article key={item.id} className="group relative aspect-square overflow-hidden rounded-xl"><img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" /><button onClick={() => removeGalleryItem(item)} className="absolute right-2 top-2 rounded-full bg-white/90 p-2 text-red-700 opacity-0 shadow transition group-hover:opacity-100" aria-label="Eliminar foto"><Trash2 size={14} /></button><div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-8 text-xs text-white">{item.title}</div></article>)}</div></section></div>; }

export default App;
