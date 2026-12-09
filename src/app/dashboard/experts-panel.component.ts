import { Printer } from '@capgo/capacitor-printer';
import { ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { AuthService } from '../auth/auth.service';
import { DashboardDataService, DashboardRow } from './dashboard-data.service';

interface Doctor { id: string; display_name: string; specialty: string; bio: string; consultation_fee: number | null; payment_currency?: string; payment_method?: string | null; payment_instructions?: string; is_available: boolean; location_label: string; location_address: string; avatar_path?: string | null; avatarUrl?: string }
interface OfficeHour extends DashboardRow { user_id: string; weekday: number; start_time: string; end_time: string; slot_minutes: number; active: boolean }
interface Appointment extends DashboardRow { dermatologist_id: string; user_id: string; appointment_date: string; appointment_time: string; reason: string; requested_duration_minutes?: number; status: string; payment_status: string; payment_reference?: string | null; paid_at?: string | null; consultation_fee: number | null; payment_currency?: string; payment_method?: string | null; payment_instructions?: string; rejection_note?: string | null; hidden_by_patient?: boolean; hidden_by_doctor?: boolean }
interface AppointmentNote extends DashboardRow { appointment_id: string; dermatologist_id: string; user_id: string; observations: string; recommendations: string; updated_at: string }
interface AppointmentNotice extends DashboardRow { appointment_id: string; event_type: string; rejection_note?: string | null; read_at: string | null }
interface Consultation extends DashboardRow { user_id: string; dermatologist_id: string; specialist: string; topic: string; message: string; status: string; scheduled_at: string | null }
interface DoctorPatientProfile { patient_id: string; full_name: string; avatar_path: string | null; avatarUrl?: string }
interface CatalogProduct extends DashboardRow { name: string; brand: string; category: string; characteristics: string[]; description: string; usage_instructions: string; warnings: string; image_url: string | null; catalog_image_url?: string | null; active: boolean; doctor_product?: boolean }
interface RecommendedProduct { id: string; name: string; brand: string; category: string; description: string; usage_instructions: string; warnings: string; image_url: string | null }
interface ConsultationMessage extends DashboardRow { consultation_id: string; sender_id: string; body: string; created_at: string; read_at?: string | null }
interface ConsultationPresence { peer_id: string; last_seen_at: string | null }
interface ChatPeerProfile extends ConsultationPresence { consultation_id?: string; full_name: string; avatar_path: string | null; avatarUrl?: string }
interface ConsultationReport extends DashboardRow { consultation_id: string; dermatologist_id: string; reporter_id: string; reason: string; details: string; evidence_path?: string | null; evidenceUrl?: string; status: string; professional_response?: string | null; responded_at?: string | null }
interface DoctorReview extends DashboardRow { appointment_id: string; dermatologist_id: string; patient_id: string; rating: number; comment: string | null }
interface DoctorRating { dermatologist_id: string; average_rating: number; review_count: number }

@Component({
  selector: 'app-experts-panel',
  standalone: true,
  templateUrl: './experts-panel.component.html',
  styleUrl: './experts-panel.component.scss',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule],
})
export class ExpertsPanelComponent implements OnChanges, OnInit, OnDestroy {
  @Input() section: 'directory' | 'patient-appointments' | 'patient-requests' | 'patient-chat' | 'home' | 'appointments' | 'payments' | 'requests' | 'chat' | 'products' | 'reports' | 'settings' = 'directory';
  @Output() navigateTo = new EventEmitter<'doctor-config' | 'doctor-citas' | 'doctor-solicitudes' | 'doctor-chat' | 'doctor-productos'>();
  private readonly auth = inject(AuthService);
  private readonly data = inject(DashboardDataService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly session = this.auth.getSession();
  readonly userId = this.session?.user?.id ?? '';
  readonly role = this.auth.getSelection(this.userId)?.role ?? this.session?.user?.user_metadata?.['role'];
  readonly isDoctor = this.role === 'dermatologo';
  readonly name = String(this.session?.user?.user_metadata?.['full_name'] ?? 'Especialista');
  readonly today = (() => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); })();
  doctors: Doctor[] = [];
  hours: OfficeHour[] = [];
  appointments: Appointment[] = [];
  appointmentNotes: AppointmentNote[] = [];
  appointmentNotices: AppointmentNotice[] = [];
  noteDrafts: Record<string, { observations: string; recommendations: string }> = {};
  noteSavingId: string | null = null;
  consultations: Consultation[] = [];
  catalogProducts: CatalogProduct[] = [];
  myDoctorProducts: CatalogProduct[] = [];
  reports: ConsultationReport[] = [];
  reportResponses: Record<string, string> = {};
  respondingReportId: string | null = null;
  reviews: DoctorReview[] = [];
  doctorRatings: DoctorRating[] = [];
  messages: ConsultationMessage[] = [];
  conversationMessages: ConsultationMessage[] = [];
  peerProfile: ChatPeerProfile | null = null;
  peerProfiles: Record<string, ChatPeerProfile> = {};
  patientProfiles: Record<string, DoctorPatientProfile> = {};
  chatEmojiOpen = false;
  chatSearch = '';
  requestDoctor: Doctor | null = null;
  selectedConversation: Consultation | null = null;
  requestDraft = { topic: '', message: '' };
  messageDraft = '';
  catalogSearch = '';
  doctorProductFormOpen = false;
  doctorProductSaving = false;
  doctorProductImageFile: File | null = null;
  doctorProductImagePreview = '';
  doctorProductDraft = { name: '', brand: '', category: 'piel', description: '', usage_instructions: '', warnings: '', image_url: '' };
  reportingThread: Consultation | null = null;
  deletingConversation: Consultation | null = null;
  deletingConversationBusy = false;
  deletingMessage: ConsultationMessage | null = null;
  deletingMessageBusy = false;
  peerPresence: ConsultationPresence | null = null;
  reportDraft = { reason: 'Atención recibida', details: '' };
  reportEvidenceFile: File | null = null;
  reportBusy = false;
  sendingMessage = false;
  requestBusy = false;
  private presencePoll = 0;
  private heartbeatPoll = 0;
  private stopRealtime: (() => void) | null = null;
  private realtimeFallbackPoll = 0;
  private realtimeRefreshTimer = 0;
  private refreshInProgress = false;
  private refreshQueued = false;
  private previousSection: string | null = null;
  private paymentReturnPoll = 0;
  private verifiedStripeSessions = new Set<string>();
  private knownAppointmentIds = new Set<string>();
  private notificationIds = new Set<string>();
  private notificationsInitialized = false;
  appointmentNotificationsOpen = false;
  appointmentFilter = 'todas';
  loading = true;
  saving = false;
  bookingDoctor: Doctor | null = null;
  viewingDoctorProfile: Doctor | null = null;
  appointmentPendingDelete: Appointment | null = null;
  doctorAppointmentToArchive: Appointment | null = null;
  archiveAppointmentBusy = false;
  appointmentToCancel: Appointment | null = null;
  reschedulingAppointment: Appointment | null = null;
  rejectingAppointment: Appointment | null = null;
  rejectionNote = '';
  reviewingAppointment: Appointment | null = null;
  reviewDraft = { rating: 5, comment: '' };
  reviewBusy = false;
  stripePaymentBusyId: string | null = null;
  specialtyFilter = 'Todas';
  error = '';
  notice = '';
  profile = { specialty: 'Dermatología clínica', bio: '', consultation_fee: null as number | null, payment_currency: 'DOP', payment_method: '', payment_instructions: '', location_label: '', location_address: '' };
  hour = { weekday: 1, start_time: '09:00', end_time: '13:00' };
  booking = { appointment_date: this.today, appointment_time: '', reason: '', requested_duration_minutes: 30 };
  readonly weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  get specialties(): string[] { return ['Todas', ...new Set(this.doctors.filter((doctor) => doctor.is_available).map((doctor) => doctor.specialty))]; }
  get filteredDoctors(): Doctor[] { return this.doctors.filter((doctor) => doctor.is_available && (this.specialtyFilter === 'Todas' || doctor.specialty === this.specialtyFilter)); }
  get availableSlots(): string[] {
    if (!this.bookingDoctor || !this.booking.appointment_date) return [];
    const weekday = new Date(`${this.booking.appointment_date}T12:00:00`).getDay();
    const currentHours = this.hours.filter((item) => item.user_id === this.bookingDoctor?.id && item.weekday === weekday && item.active);
    const duration = Number(this.booking.requested_duration_minutes) || 30;
    const booked = this.appointments.filter((item) => item.id !== this.reschedulingAppointment?.id && item.dermatologist_id === this.bookingDoctor?.id && item.appointment_date === this.booking.appointment_date && ['pendiente', 'confirmada'].includes(item.status));
    const slots: string[] = [];
    const minimumStart = this.booking.appointment_date === this.today
      ? this.minutes(new Date().toTimeString().slice(0, 5))
      : Number.NEGATIVE_INFINITY;
    for (const hour of currentHours) {
      const start = this.minutes(hour.start_time);
      const end = this.minutes(hour.end_time);
      for (let cursor = start; cursor + duration <= end; cursor += 15) {
        if (cursor < minimumStart) continue;
        const conflicts = booked.some((item) => {
          const bookedStart = this.minutes(item.appointment_time);
          const bookedEnd = bookedStart + (item.requested_duration_minutes ?? 30);
          return cursor < bookedEnd && cursor + duration > bookedStart;
        });
        if (!conflicts) slots.push(`${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`);
      }
    }
    return [...new Set(slots)].sort();
  }
  get bookableDates(): Array<{ value: string; label: string }> {
    if (!this.bookingDoctor) return [];
    const weekdays = new Set(this.hours.filter((item) => item.user_id === this.bookingDoctor?.id && item.active).map((item) => item.weekday));
    const result: Array<{ value: string; label: string }> = [];
    const base = new Date(`${this.today}T12:00:00`);
    for (let offset = 0; offset < 365; offset++) {
      const date = new Date(base); date.setDate(base.getDate() + offset);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      if (!weekdays.has(date.getDay())) continue;
      const holdsSchedule = this.hours.some((item) => item.user_id === this.bookingDoctor?.id && item.weekday === date.getDay() && item.active && this.minutes(item.end_time) - this.minutes(item.start_time) >= this.booking.requested_duration_minutes);
      if (holdsSchedule) result.push({ value, label: date.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }) });
    }
    return result;
  }
  private minutes(value: string): number { const [hours, minutes] = value.slice(0, 5).split(':').map(Number); return hours * 60 + minutes; }
  get ownDoctor(): Doctor | undefined { return this.doctors.find((doctor) => doctor.id === this.userId); }
  get doctorGuideSteps(): Array<{ id: string; title: string; detail: string; section: 'doctor-config' | 'doctor-citas' | 'doctor-solicitudes' | 'doctor-chat' | 'doctor-productos'; complete: boolean }> {
    const doctor = this.ownDoctor;
    return [
      { id: 'profile', title: 'Completa tu perfil', detail: 'Añade tu especialidad, descripción, precio y ubicación.', section: 'doctor-config', complete: !!doctor && !!doctor.specialty?.trim() && !!doctor.bio?.trim() && doctor.consultation_fee !== null && !!(doctor.location_label || doctor.location_address) },
      { id: 'hours', title: 'Publica tus horarios', detail: 'Define los días y horas en los que recibes pacientes.', section: 'doctor-config', complete: this.hours.some((item) => item.user_id === this.userId && item.active) },
      { id: 'requests', title: 'Revisa las solicitudes', detail: this.pendingAppointmentCount + this.pendingConsultations.length ? `${this.pendingAppointmentCount + this.pendingConsultations.length} solicitud(es) esperan tu respuesta.` : 'Tu bandeja está al día; aquí aparecerán las nuevas solicitudes.', section: 'doctor-solicitudes', complete: this.pendingAppointmentCount + this.pendingConsultations.length === 0 },
      { id: 'chat', title: 'Acompaña a tus pacientes', detail: this.acceptedConsultations.length ? 'Abre el chat para responder y compartir recomendaciones.' : 'Al aceptar una solicitud, podrás continuar en el chat.', section: 'doctor-chat', complete: this.acceptedConsultations.length > 0 },
      { id: 'products', title: 'Prepara tu catálogo', detail: this.myDoctorProducts.length ? `${this.myDoctorProducts.length} producto(s) listos para recomendar.` : 'Añade productos para compartirlos durante una consulta.', section: 'doctor-productos', complete: this.myDoctorProducts.length > 0 },
    ];
  }
  get doctorGuideCompletedCount(): number { return this.doctorGuideSteps.filter((step) => step.complete).length; }
  goToDoctorStep(section: 'doctor-config' | 'doctor-citas' | 'doctor-solicitudes' | 'doctor-chat' | 'doctor-productos'): void { this.navigateTo.emit(section); }
  get ownAppointments(): Appointment[] { return this.appointments.filter((item) => this.isDoctor ? item.dermatologist_id === this.userId : item.user_id === this.userId && !item.hidden_by_patient); }
  get doctorAppointments(): Appointment[] { return this.ownAppointments.filter((item) => !item.hidden_by_doctor && (this.appointmentFilter === 'todas' || item.status === this.appointmentFilter)).sort((a, b) => `${b.appointment_date}${b.appointment_time}`.localeCompare(`${a.appointment_date}${a.appointment_time}`)); }
  get paymentAppointments(): Appointment[] { return [...this.ownAppointments].sort((a, b) => `${b.appointment_date}${b.appointment_time}`.localeCompare(`${a.appointment_date}${a.appointment_time}`)); }
  get paidPendingCount(): number { return this.ownAppointments.filter((item) => item.status === 'pendiente' && item.payment_status === 'pagado').length; }
  hasActiveAppointmentWithDoctor(doctorId: string): boolean { return !this.isDoctor && this.appointments.some((item) => item.dermatologist_id === doctorId && ['pendiente', 'confirmada'].includes(item.status) && !item.hidden_by_patient); }
  get activeDoctorAppointment(): Appointment | undefined { return this.appointments.find((item) => this.bookingDoctor && item.dermatologist_id === this.bookingDoctor.id && ['pendiente', 'confirmada'].includes(item.status) && item.id !== this.reschedulingAppointment?.id); }
  get pendingAppointmentCount(): number { return this.ownAppointments.filter((item) => item.status === 'pendiente').length; }
  get confirmedAppointmentCount(): number { return this.ownAppointments.filter((item) => item.status === 'confirmada').length; }
  get completedAppointmentCount(): number { return this.ownAppointments.filter((item) => item.status === 'completada').length; }
  get newAppointmentCount(): number { return this.appointmentNotificationsOpen ? 0 : this.notificationIds.size + this.appointmentNotices.filter((item) => !item.read_at).length; }
  get newAppointments(): Appointment[] { return this.ownAppointments.filter((item) => this.notificationIds.has(item.id)); }
  get upcomingAppointmentReminders(): Appointment[] {
    const now = Date.now();
    return this.isDoctor ? [] : this.ownAppointments.filter((item) => {
      if (item.status !== 'confirmada') return false;
      const startsAt = new Date(`${item.appointment_date}T${item.appointment_time}`).getTime();
      return startsAt >= now && startsAt - now <= 24 * 60 * 60 * 1000;
    });
  }
  noteFor(appointment: Appointment): AppointmentNote | undefined { return this.appointmentNotes.find((note) => note.appointment_id === appointment.id); }
  noticeTitle(notice: AppointmentNotice): string {
    return notice.event_type === 'confirmada' ? 'Cita aceptada' : notice.event_type === 'rechazada' ? 'Cita rechazada' : notice.event_type === 'reprogramada' ? 'Cita reprogramada' : 'Cita cancelada';
  }
  noticeDescription(notice: AppointmentNotice): string {
    const appointment = this.appointments.find((item) => item.id === notice.appointment_id);
    if (!appointment) return notice.rejection_note || 'Tu agenda se actualizó.';
    const person = this.isDoctor ? this.patientReference(appointment.user_id) : this.doctorName(appointment.dermatologist_id);
    return `${person} · ${appointment.appointment_date} · ${appointment.appointment_time.slice(0, 5)}${notice.rejection_note ? ` · ${notice.rejection_note}` : ''}`;
  }
  get unreadChatCount(): number { return this.conversationMessages.filter((message) => message.sender_id !== this.userId && !message.read_at).length; }
  get openStreetMapProfileUrl(): string { const query = this.profile.location_address.trim() || this.profile.location_label.trim(); return query ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}` : ''; }
  doctorMapUrl(doctor: Doctor): string { const query = doctor.location_address?.trim() || doctor.location_label?.trim(); return query ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}` : ''; }
  doctorHours(doctorId: string): OfficeHour[] { return this.hours.filter((item) => item.user_id === doctorId && item.active).sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)); }
  doctorWeekday(value: number): string { return this.weekdays[value] ?? 'Día'; }
  doctorTime(value: string): string { return new Date(`2000-01-01T${value.slice(0, 5)}:00`).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' }); }
  openDoctorProfile(doctor: Doctor): void { this.viewingDoctorProfile = doctor; }
  closeDoctorProfile(): void { this.viewingDoctorProfile = null; }
  get peerIsOnline(): boolean { const seen = this.peerPresence?.last_seen_at; return !!seen && Date.now() - new Date(seen).getTime() < 75_000; }
  get chatPeerName(): string { return this.isDoctor ? (this.peerProfile?.full_name || (this.selectedConversation ? this.patientReference(this.selectedConversation.user_id) : 'Paciente')) : (this.selectedConversation?.specialist || 'Dermatólogo'); }
  get chatPeerAvatar(): string | undefined {
    return this.peerProfile?.avatarUrl;
  }
  get chatPeerInitial(): string { return this.chatPeerName.trim().charAt(0).toUpperCase() || 'M'; }
  get peerLastSeenLabel(): string {
    const seen = this.peerPresence?.last_seen_at;
    if (!seen) return 'Aún no hay conexión reciente';
    const elapsed = Math.max(0, Math.floor((Date.now() - new Date(seen).getTime()) / 60_000));
    if (elapsed < 1) return 'Activo ahora';
    if (elapsed < 60) return `Última vez hace ${elapsed} min`;
    const hours = Math.floor(elapsed / 60);
    if (hours < 24) return `Última vez hace ${hours} h`;
    return `Última vez: ${new Date(seen).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
  }
  patientReference(id: string): string { return id ? `Paciente · ${id.slice(-6).toUpperCase()}` : 'Paciente'; }
  patientName(id: string): string { return this.patientProfiles[id]?.full_name || this.patientReference(id); }
  patientAvatar(id: string): string | undefined { return this.patientProfiles[id]?.avatarUrl || this.peerProfilesForPatient(id)?.avatarUrl; }
  patientInitial(id: string): string { return this.patientName(id).trim().charAt(0).toUpperCase() || 'P'; }
  private peerProfilesForPatient(id: string): ChatPeerProfile | undefined { return Object.values(this.peerProfiles).find((profile) => profile.peer_id === id); }
  patientForReport(report: ConsultationReport): string {
    return this.consultations.find((thread) => thread.id === report.consultation_id)?.user_id ?? '';
  }
  consultationTopic(id: string): string { return this.consultations.find((item) => item.id === id)?.topic ?? 'Consulta reportada'; }
  unreadFor(thread: Consultation): number { return this.conversationMessages.filter((message) => message.consultation_id === thread.id && message.sender_id !== this.userId && !message.read_at).length; }
  latestChatMessage(thread: Consultation): string {
    const latest = [...this.conversationMessages].reverse().find((message) => message.consultation_id === thread.id);
    const product = latest ? this.recommendedProduct(latest) : null;
    return product ? `Producto recomendado: ${product.name}` : latest ? this.messageText(latest) : thread.message;
  }
  get visibleConsultations(): Consultation[] { return this.consultations.filter((item) => this.isDoctor ? item.dermatologist_id === this.userId : item.user_id === this.userId).sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')); }
  get pendingConsultations(): Consultation[] { return this.visibleConsultations.filter((item) => item.status === 'solicitada'); }
  get acceptedConsultations(): Consultation[] { return this.visibleConsultations.filter((item) => this.canChat(item)); }
  get filteredAcceptedConsultations(): Consultation[] {
    const query = this.chatSearch.trim().toLocaleLowerCase('es');
    return this.acceptedConsultations.filter((thread) => !query || `${this.contactName(thread)} ${thread.topic}`.toLocaleLowerCase('es').includes(query));
  }
  get patientReports(): ConsultationReport[] { return this.reports.filter((report) => report.reporter_id !== this.userId); }
  get consultationRequests(): Consultation[] { return this.visibleConsultations; }
  get filteredCatalogProducts(): CatalogProduct[] {
    const term = this.catalogSearch.trim().toLocaleLowerCase('es');
    return [...this.catalogProducts, ...this.myDoctorProducts].filter((item) => item.active && (!term || `${item.name} ${item.brand} ${item.category} ${(item.characteristics ?? []).join(' ')}`.toLocaleLowerCase('es').includes(term)));
  }
  canChat(thread: Consultation): boolean { return ['aceptada', 'agendada', 'respondida'].includes(thread.status); }
  consultationStatusLabel(status: string): string { return status === 'solicitada' ? 'Pendiente' : this.canChat({ status } as Consultation) ? 'Aceptada' : 'Rechazada'; }
  doctorName(id: string): string { return this.doctors.find((doctor) => doctor.id === id)?.display_name ?? 'Dermatólogo'; }
  contactName(thread: Consultation): string { return this.isDoctor ? (this.peerProfiles[thread.id]?.full_name || this.patientReference(thread.user_id)) : thread.specialist; }
  contactAvatar(thread: Consultation): string | undefined { return this.peerProfiles[thread.id]?.avatarUrl; }
  contactInitial(thread: Consultation): string { return this.contactName(thread).trim().charAt(0).toUpperCase() || 'M'; }
  contactIsOnline(thread: Consultation): boolean { const seen = this.peerProfiles[thread.id]?.last_seen_at; return !!seen && Date.now() - new Date(seen).getTime() < 75_000; }
  contactPresenceLabel(thread: Consultation): string {
    if (this.contactIsOnline(thread)) return 'En línea';
    const seen = this.peerProfiles[thread.id]?.last_seen_at;
    if (!seen) return 'Sin conexión reciente';
    const minutes = Math.max(1, Math.floor((Date.now() - new Date(seen).getTime()) / 60_000));
    if (minutes < 60) return `Últ. vez hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Últ. vez hace ${hours} h`;
    return `Últ. vez ${new Date(seen).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
  }
  statusLabel(status: string): string { return status === 'confirmada' ? 'Aceptada' : status === 'rechazada' ? 'Rechazada' : status === 'pendiente' ? 'Pendiente' : status === 'completada' ? 'Completada' : 'Cancelada'; }
  paymentStatusLabel(status: string): string { return status === 'pagado' ? 'Pagado' : status === 'fallido' ? 'Pago fallido' : status === 'reembolsado' ? 'Reembolsado' : 'Pendiente de pago'; }
  canPayByCard(appointment: Appointment): boolean { return appointment.payment_method === 'tarjeta' && appointment.payment_currency === 'USD' && appointment.consultation_fee !== null && Number(appointment.consultation_fee) >= 0.5; }
  ratingForDoctor(id: string): DoctorRating | undefined { return this.doctorRatings.find((item) => item.dermatologist_id === id); }
  ratingStars(id: string): string { const full = Math.round(this.ratingForDoctor(id)?.average_rating ?? 0); return '★'.repeat(full) + '☆'.repeat(5 - full); }
  hasReviewed(appointmentId: string): boolean { return this.reviews.some((item) => item.appointment_id === appointmentId); }
  reportForConversation(conversationId: string): ConsultationReport | undefined { return this.reports.find((report) => report.consultation_id === conversationId); }
  get reportButtonLabel(): string { return this.isDoctor ? 'Denunciar usuario' : 'Denunciar profesional'; }
  get reportDialogTitle(): string { return this.isDoctor ? 'Reportar usuario' : 'Reportar dermatólogo'; }

  async ngOnInit(): Promise<void> {
    if (this.userId) {
      this.stopRealtime = this.data.subscribeToChanges(
        this.userId,
        (table) => this.scheduleRealtimeRefresh(table),
        (connected) => this.setRealtimeFallback(connected),
      );
    }
    await this.refresh();
    this.handleStripeReturn();
    this.previousSection = this.section;
    if (this.userId) {
      void this.updatePresence();
      this.heartbeatPoll = window.setInterval(() => { if (document.visibilityState === 'visible') void this.updatePresence(); }, 60_000);
    }
  }
  ngOnChanges(): void {
    if (this.previousSection === null) { this.previousSection = this.section; return; }
    if (this.previousSection !== this.section) {
      this.previousSection = this.section;
      void this.refreshConsultations();
    }
  }
  private scheduleRealtimeRefresh(table?: string): void {
    if (this.realtimeRefreshTimer) window.clearTimeout(this.realtimeRefreshTimer);
    this.realtimeRefreshTimer = window.setTimeout(() => {
      this.realtimeRefreshTimer = 0;
      if (table === 'consultation_messages') {
        if (this.selectedConversation) void this.refreshMessages();
        else if (this.section === 'chat' || this.section === 'patient-chat') void this.refreshRecentConversationMessages();
        return;
      }
      void this.refresh(true);
      if (!table) {
        if (this.section === 'chat' || this.section === 'patient-chat') void this.refreshConsultations();
        if (this.selectedConversation) void this.refreshMessages();
      }
    }, 250);
  }
  private setRealtimeFallback(connected: boolean): void {
    if (connected) {
      if (this.realtimeFallbackPoll) window.clearInterval(this.realtimeFallbackPoll);
      this.realtimeFallbackPoll = 0;
    } else if (!this.realtimeFallbackPoll) {
      this.realtimeFallbackPoll = window.setInterval(() => {
        if (document.visibilityState === 'visible') this.scheduleRealtimeRefresh();
      }, 90_000);
    }
  }
  @HostListener('window:focus')
  onWindowFocus(): void { this.scheduleRealtimeRefresh(); }
  private async refreshRecentConversationMessages(): Promise<void> {
    try {
      const messages = await this.data.listRecent<ConsultationMessage>('consultation_messages', 'created_at.desc', 200);
      this.conversationMessages = [...messages].sort((a, b) => a.created_at.localeCompare(b.created_at));
      this.cdr.markForCheck();
    } catch { /* Keep the current chat previews while offline. */ }
  }
  private async refreshConsultations(): Promise<void> {
    try {
      const [consultations, messages, reports, notes] = await Promise.all([
        this.isDoctor ? this.data.listBy<Consultation>('consultations', 'dermatologist_id', this.userId, 'created_at.desc') : this.data.listBy<Consultation>('consultations', 'user_id', this.userId, 'created_at.desc'),
        this.data.listRecent<ConsultationMessage>('consultation_messages', 'created_at.desc', 200).catch(() => []),
        this.isDoctor ? this.data.listBy<ConsultationReport>('consultation_reports', 'dermatologist_id', this.userId, 'created_at.desc').catch(() => []) : this.data.listBy<ConsultationReport>('consultation_reports', 'reporter_id', this.userId, 'created_at.desc').catch(() => []),
        this.isDoctor ? this.data.listBy<AppointmentNote>('appointment_consultation_notes', 'dermatologist_id', this.userId, 'updated_at.desc').catch(() => []) : this.data.listBy<AppointmentNote>('appointment_consultation_notes', 'user_id', this.userId, 'updated_at.desc').catch(() => []),
      ]);
      this.consultations = consultations;
      this.conversationMessages = [...messages].sort((a, b) => a.created_at.localeCompare(b.created_at));
      this.reports = reports.map((report) => ({ ...report }));
      this.appointmentNotes = notes;
      this.noteDrafts = Object.fromEntries(notes.map((note) => [note.appointment_id, { observations: note.observations, recommendations: note.recommendations }]));
      for (const appointment of this.appointments) this.noteDrafts[appointment.id] ??= { observations: '', recommendations: '' };
      const contacts = await this.data.rpc<ChatPeerProfile[]>('get_my_consultation_peers', {}).catch(() => []);
      this.peerProfiles = Object.fromEntries(await Promise.all((Array.isArray(contacts) ? contacts : []).filter((profile) => profile.consultation_id).map(async (profile) => [profile.consultation_id!, { ...profile, avatarUrl: profile.avatar_path ? await this.data.signedPhoto(profile.avatar_path).catch(() => undefined) : undefined }] as const)));
      await this.loadDoctorPatientProfiles(this.appointments, consultations);
      if (this.selectedConversation) {
        const latest = this.consultations.find((item) => item.id === this.selectedConversation?.id);
        if (latest) this.selectedConversation = latest;
        else this.closeConversation();
      }
      this.cdr.markForCheck();
    } catch { /* Keep the cached list visible if the network is momentarily unavailable. */ }
  }
  async refresh(silent = false): Promise<void> {
    if (this.refreshInProgress) {
      this.refreshQueued = true;
      return;
    }
    this.refreshInProgress = true;
    if (!silent) this.loading = true;
    this.error = '';
    try {
      const request = Promise.all([
        this.isDoctor ? this.data.listBy<Doctor>('doctor_profiles', 'id', this.userId).catch(() => []) : this.data.list<Doctor>('doctor_profiles').catch(() => []),
        this.isDoctor ? this.data.listBy<OfficeHour>('doctor_availability', 'user_id', this.userId, 'weekday.asc').catch(() => []) : this.data.list<OfficeHour>('doctor_availability', 'weekday.asc').catch(() => []),
        this.isDoctor ? this.data.listBy<Appointment>('appointments', 'dermatologist_id', this.userId, 'appointment_date.asc').catch(() => []) : this.data.listBy<Appointment>('appointments', 'user_id', this.userId, 'appointment_date.asc').catch(() => []),
        this.isDoctor ? this.data.listBy<Consultation>('consultations', 'dermatologist_id', this.userId, 'created_at.desc').catch(() => []) : this.data.listBy<Consultation>('consultations', 'user_id', this.userId, 'created_at.desc').catch(() => []),
        this.data.list<CatalogProduct>('product_catalog', 'name.asc').catch(() => []),
        this.isDoctor ? this.data.listBy<ConsultationReport>('consultation_reports', 'dermatologist_id', this.userId, 'created_at.desc').catch(() => []) : this.data.listBy<ConsultationReport>('consultation_reports', 'reporter_id', this.userId, 'created_at.desc').catch(() => []),
        this.isDoctor ? Promise.resolve([] as DoctorReview[]) : this.data.listBy<DoctorReview>('doctor_reviews', 'patient_id', this.userId, 'created_at.desc').catch(() => []),
        this.data.rpc<DoctorRating[]>('get_doctor_ratings', {}).catch(() => []),
        this.isDoctor ? this.data.listBy<AppointmentNote>('appointment_consultation_notes', 'dermatologist_id', this.userId, 'updated_at.desc').catch(() => []) : this.data.listBy<AppointmentNote>('appointment_consultation_notes', 'user_id', this.userId, 'updated_at.desc').catch(() => []),
        this.isDoctor ? Promise.resolve([] as AppointmentNotice[]) : this.data.listBy<AppointmentNotice>('appointment_notifications', 'user_id', this.userId, 'created_at.desc').catch(() => []),
        this.isDoctor ? this.data.listBy<CatalogProduct>('doctor_products', 'dermatologist_id', this.userId, 'created_at.desc').catch(() => []) : Promise.resolve([] as CatalogProduct[]),
      ]);
      let timeoutId = 0;
      const timedOut = Symbol('directory-timeout');
      const result = await Promise.race([
        request,
        new Promise<typeof timedOut>((resolve) => { timeoutId = window.setTimeout(() => resolve(timedOut), 8000); }),
      ]);
      window.clearTimeout(timeoutId);
      if (result === timedOut) {
        if (!silent) { this.doctors = []; this.hours = []; this.appointments = []; }
        return;
      }
      const [doctors, hours, appointments, consultations, catalogProducts, reports, reviews, ratings, notes, notices, myDoctorProducts] = result;
      this.doctors = await Promise.all(doctors.map(async (doctor) => ({
        ...doctor,
        avatarUrl: doctor.avatar_path ? await this.data.signedPhoto(doctor.avatar_path).catch(() => undefined) : undefined,
      })));
      this.hours = hours; this.consultations = consultations; this.catalogProducts = catalogProducts; this.myDoctorProducts = myDoctorProducts.map((item) => ({ ...item, characteristics: [], doctor_product: true })); this.reports = reports.map((report) => ({ ...report })); this.reviews = reviews; this.doctorRatings = ratings;
      this.appointments = appointments;
      if (this.selectedConversation) {
        const updatedConversation = consultations.find((item) => item.id === this.selectedConversation?.id);
        if (updatedConversation) this.selectedConversation = updatedConversation;
        else this.closeConversation();
      }
      await this.loadDoctorPatientProfiles(appointments, consultations);
      this.appointmentNotes = notes;
      this.noteDrafts = Object.fromEntries(notes.map((note) => [note.appointment_id, { observations: note.observations, recommendations: note.recommendations }]));
      for (const appointment of appointments) this.noteDrafts[appointment.id] ??= { observations: '', recommendations: '' };
      this.appointmentNotices = notices;
      this.updateAppointmentNotifications(appointments);
      if (!silent && !this.isDoctor) void this.verifySavedStripePayments(appointments);
      if (this.ownDoctor && !silent) this.profile = { specialty: this.ownDoctor.specialty, bio: this.ownDoctor.bio, consultation_fee: this.ownDoctor.consultation_fee, payment_currency: this.ownDoctor.payment_currency || 'DOP', payment_method: this.ownDoctor.payment_method || '', payment_instructions: this.ownDoctor.payment_instructions || '', location_label: this.ownDoctor.location_label ?? '', location_address: this.ownDoctor.location_address ?? '' };
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo cargar el directorio.'; }
    finally {
      if (!silent) this.loading = false;
      this.refreshInProgress = false;
      this.cdr.markForCheck();
      if (this.refreshQueued) {
        this.refreshQueued = false;
        this.scheduleRealtimeRefresh();
      }
    }
  }

  private async loadDoctorPatientProfiles(appointments: Appointment[], consultations: Consultation[]): Promise<void> {
    if (!this.isDoctor) { this.patientProfiles = {}; return; }
    const patientIds = [...new Set([...appointments.map((item) => item.user_id), ...consultations.map((item) => item.user_id)].filter(Boolean))];
    if (!patientIds.length) { this.patientProfiles = {}; return; }
    try {
      const profiles = await this.data.rpc<DoctorPatientProfile[]>('get_my_doctor_patient_profiles', { p_patient_ids: patientIds });
      this.patientProfiles = Object.fromEntries(await Promise.all((Array.isArray(profiles) ? profiles : []).map(async (profile) => [profile.patient_id, { ...profile, avatarUrl: profile.avatar_path ? await this.data.signedPhoto(profile.avatar_path).catch(() => undefined) : undefined }] as const)));
    } catch { this.patientProfiles = {}; }
  }

  private updateAppointmentNotifications(rows: Appointment[]): void {
    this.appointments = rows;
    if (!this.isDoctor) return;
    if (!this.notificationsInitialized) {
      this.knownAppointmentIds = new Set(rows.map((row) => row.id));
      this.notificationIds = new Set(rows.filter((row) => row.status === 'pendiente').map((row) => row.id));
      this.notificationsInitialized = true;
      return;
    }
    const newRows = rows.filter((row) => row.status === 'pendiente' && !this.knownAppointmentIds.has(row.id));
    for (const row of rows) {
      this.knownAppointmentIds.add(row.id);
      if (row.status !== 'pendiente') this.notificationIds.delete(row.id);
    }
    for (const row of newRows) this.notificationIds.add(row.id);
    if (newRows.length) this.notice = newRows.length === 1 ? 'Tienes una nueva solicitud de cita.' : `Tienes ${newRows.length} nuevas solicitudes de cita.`;
  }

  private async verifySavedStripePayments(rows: Appointment[]): Promise<void> {
    const sessions = [...new Set(rows
      .filter((appointment) => appointment.status === 'pendiente' && appointment.payment_status !== 'pagado' && appointment.payment_method === 'tarjeta' && !!appointment.payment_reference?.startsWith('cs_test_'))
      .map((appointment) => appointment.payment_reference!)
      .filter((sessionId) => !this.verifiedStripeSessions.has(sessionId)))];
    if (!sessions.length) return;
    for (const sessionId of sessions) this.verifiedStripeSessions.add(sessionId);
    const results = await Promise.all(sessions.map(async (sessionId) => {
      try { return { sessionId, paid: (await this.data.verifyStripeTestPayment(sessionId)).paid }; }
      catch (error) {
        console.error('No se pudo verificar un checkout guardado:', error);
        this.error = 'No se pudo verificar el pago con Stripe. Despliega verify-stripe-payment y vuelve a cargar la página.';
        this.cdr.markForCheck();
        return { sessionId, paid: false };
      }
    }));
    const paidSessions = new Set(results.filter((item) => item.paid).map((item) => item.sessionId));
    if (paidSessions.size) {
      this.appointments = this.appointments.map((appointment) => appointment.payment_reference && paidSessions.has(appointment.payment_reference) ? { ...appointment, payment_status: 'pagado' } : appointment);
      this.notice = 'Pago confirmado por Stripe. El dermatólogo ya puede aceptar tu cita.';
      this.cdr.markForCheck();
    }
  }

  markAppointmentNotificationsSeen(): void {
    this.appointmentNotificationsOpen = !this.appointmentNotificationsOpen;
    if (!this.appointmentNotificationsOpen) { this.notificationIds.clear(); return; }
    for (const id of this.notificationIds) this.knownAppointmentIds.add(id);
    this.notificationIds.clear();
    void this.data.rpc('mark_my_appointment_notifications_read', {}).then(() => {
      const now = new Date().toISOString();
      this.appointmentNotices = this.appointmentNotices.map((item) => item.read_at ? item : { ...item, read_at: now });
      this.cdr.markForCheck();
    }).catch(() => undefined);
    this.notificationIds.clear();
  }

  ngOnDestroy(): void {
    this.stopRealtime?.();
    if (this.realtimeFallbackPoll) window.clearInterval(this.realtimeFallbackPoll);
    if (this.realtimeRefreshTimer) window.clearTimeout(this.realtimeRefreshTimer);
    if (this.presencePoll) window.clearInterval(this.presencePoll);
    if (this.heartbeatPoll) window.clearInterval(this.heartbeatPoll);
    if (this.paymentReturnPoll) window.clearInterval(this.paymentReturnPoll);
    this.clearDoctorProductImagePreview();
  }

  hideUnavailableProductImage(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.hidden = true;
    image.parentElement?.classList.add('image-unavailable');
  }

  onDoctorProductImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      this.error = 'Elige una imagen PNG, JPG/JPEG o de otro formato de imagen, de hasta 5 MB.';
      input.value = '';
      return;
    }
    this.clearDoctorProductImagePreview();
    this.doctorProductImageFile = file;
    this.doctorProductImagePreview = URL.createObjectURL(file);
    this.error = '';
  }

  clearDoctorProductImagePreview(): void {
    if (this.doctorProductImagePreview) URL.revokeObjectURL(this.doctorProductImagePreview);
    this.doctorProductImagePreview = '';
    this.doctorProductImageFile = null;
  }

  private handleStripeReturn(): void {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('stripe_payment');
    if (!result) return;
    const sessionId = url.searchParams.get('session_id');
    url.searchParams.delete('stripe_payment');
    url.searchParams.delete('session_id');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    if (result === 'cancelled') {
      this.notice = 'Pago de prueba cancelado. No se realizó ningún cargo.';
      return;
    }
    if (result !== 'success' || !sessionId) return;
    this.notice = 'Pago de prueba enviado. Estamos esperando la confirmación segura de Stripe…';
    void this.data.verifyStripeTestPayment(sessionId).then(async (verification) => {
      if (!verification.paid) return;
      if (this.paymentReturnPoll) window.clearInterval(this.paymentReturnPoll);
      this.paymentReturnPoll = 0;
      await this.refresh(true);
      this.notice = 'Pago confirmado por Stripe. El dermatólogo ya puede aceptar tu cita.';
      this.cdr.markForCheck();
    }).catch((error) => {
      console.error('No se pudo verificar el checkout al volver de Stripe:', error);
      this.error = 'No se pudo verificar el pago con Stripe. Despliega verify-stripe-payment y vuelve a cargar la página.';
      this.cdr.markForCheck();
    });
    let attempts = 0;
    this.paymentReturnPoll = window.setInterval(() => {
      attempts++;
      void this.refresh(true).then(() => {
        const paid = this.appointments.some((appointment) => appointment.payment_reference === sessionId && appointment.payment_status === 'pagado');
        if (paid) {
          window.clearInterval(this.paymentReturnPoll);
          this.paymentReturnPoll = 0;
        this.notice = 'Pago confirmado por Stripe. El dermatólogo ya puede aceptar tu cita.';
          this.cdr.markForCheck();
        } else if (attempts >= 12) {
          window.clearInterval(this.paymentReturnPoll);
          this.paymentReturnPoll = 0;
          this.notice = 'Stripe regresó a MyTexture, pero aún no llega la confirmación del webhook. Actualiza en unos segundos.';
          this.cdr.markForCheck();
        }
      });
    }, 2500);
  }

  private async updatePresence(): Promise<void> {
    if (!this.userId) return;
    try { await this.data.update('profiles', this.userId, { last_seen_at: new Date().toISOString() }); }
    catch { /* Presence is optional while the database migration is being installed. */ }
  }

  async saveProfile(event: Event): Promise<void> {
    event.preventDefault(); this.saving = true; this.error = ''; this.notice = '';
    try {
      const fee = Number(this.profile.consultation_fee);
      if (!Number.isFinite(fee) || fee <= 0) throw new Error('Configura un precio mayor que cero para que el paciente pueda solicitar y pagar una cita.');
      if (this.profile.payment_method === 'tarjeta' && (this.profile.payment_currency !== 'USD' || fee < 0.5)) throw new Error('Para aceptar pagos con tarjeta, selecciona USD y configura un precio mínimo de 0.50 USD.');
      const values = { display_name: this.name, specialty: this.profile.specialty, bio: this.profile.bio, consultation_fee: this.profile.consultation_fee, payment_currency: this.profile.payment_currency, payment_method: this.profile.payment_method || null, payment_instructions: this.profile.payment_instructions.trim(), location_label: this.profile.location_label.trim(), location_address: this.profile.location_address.trim() };
      if (!this.ownDoctor) throw new Error('No encontramos la ficha profesional de esta cuenta. Vuelve a cargar la página o contacta con soporte.');
      await this.data.update('doctor_profiles', this.userId, values);
      this.notice = 'Tu perfil ya está disponible en el directorio.'; await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar el perfil profesional.'; }
    finally { this.saving = false; }
  }

  async saveHours(event: Event): Promise<void> {
    event.preventDefault(); this.error = ''; this.notice = '';
    if (!this.ownDoctor) { this.error = 'Guarda primero tu perfil profesional.'; return; }
    if (this.hour.end_time <= this.hour.start_time) { this.error = 'La hora final debe ser posterior a la inicial.'; return; }
    try {
      await this.data.create('doctor_availability', { ...this.hour, user_id: this.userId, active: true });
      this.notice = 'Horario añadido al calendario de citas.'; await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar el horario.'; }
  }

  async removeHour(slot: OfficeHour): Promise<void> {
    try { await this.data.remove('doctor_availability', slot.id); await this.refresh(); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo quitar el horario.'; }
  }

  beginRequest(doctor: Doctor): void { this.requestDoctor = doctor; this.requestDraft = { topic: '', message: '' }; this.error = ''; }
  closeRequest(): void { if (!this.requestBusy) this.requestDoctor = null; }
  async sendRequest(event: Event): Promise<void> {
    event.preventDefault();
    const doctor = this.requestDoctor;
    if (!doctor || !this.requestDraft.topic.trim() || !this.requestDraft.message.trim()) return;
    this.requestBusy = true; this.error = ''; this.notice = '';
    try {
      const rows = await this.data.create<Consultation>('consultations', { user_id: this.userId, dermatologist_id: doctor.id, specialist: doctor.display_name, topic: this.requestDraft.topic.trim(), message: this.requestDraft.message.trim(), status: 'solicitada', scheduled_at: null });
      const created = rows[0];
      if (!created) throw new Error('No se recibió la solicitud guardada. Inténtalo de nuevo.');
      this.consultations = [created, ...this.consultations];
      this.requestDoctor = null; this.notice = 'Solicitud enviada y pendiente de respuesta. Cuando la acepten, podrás escribir desde el apartado Chat.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo enviar la solicitud.'; }
    finally { this.requestBusy = false; this.cdr.markForCheck(); }
  }
  openConversation(thread: Consultation): void {
    if (!this.canChat(thread)) { this.error = 'El dermatólogo debe aceptar la solicitud antes de iniciar el chat.'; return; }
    this.error = ''; this.selectedConversation = thread; this.messages = []; this.messageDraft = ''; this.peerProfile = null; this.chatEmojiOpen = false;
    if (this.presencePoll) window.clearInterval(this.presencePoll);
    void this.refreshMessages();
    this.presencePoll = window.setInterval(() => { if (this.selectedConversation) void this.refreshPresence(); }, 20_000);
  }
  closeConversation(): void { this.selectedConversation = null; this.messages = []; this.peerPresence = null; if (this.presencePoll) window.clearInterval(this.presencePoll); this.presencePoll = 0; }
  async refreshMessages(): Promise<void> {
    const thread = this.selectedConversation;
    if (!thread) return;
    try {
      await this.data.rpc('mark_consultation_messages_read', { p_consultation_id: thread.id }).catch(() => undefined);
      const [messages, currentRows] = await Promise.all([
        this.data.listBy<ConsultationMessage>('consultation_messages', 'consultation_id', thread.id),
        this.data.listBy<Consultation>('consultations', 'id', thread.id),
      ]);
      if (this.selectedConversation?.id !== thread.id) return;
      this.messages = messages;
      this.conversationMessages = [...this.conversationMessages.filter((message) => message.consultation_id !== thread.id), ...messages];
      if (!this.peerProfile) {
        const peers = await this.data.rpc<ChatPeerProfile[]>('get_consultation_peer_profile', { p_consultation_id: thread.id }).catch(() => []);
        const peer = Array.isArray(peers) ? peers[0] : undefined;
        if (peer) this.peerProfile = { ...peer, avatarUrl: peer.avatar_path ? await this.data.signedPhoto(peer.avatar_path).catch(() => undefined) : undefined };
      }
      const current = currentRows[0];
      if (current) {
        this.selectedConversation = current;
        this.consultations = this.consultations.map((item) => item.id === current.id ? current : item);
      }
      void this.refreshPresence();
      this.cdr.markForCheck();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo cargar el chat.'; this.cdr.markForCheck(); }
  }
  async refreshPresence(): Promise<void> {
    const thread = this.selectedConversation;
    if (!thread) return;
    try {
      const result = await this.data.rpc<ConsultationPresence[]>('get_consultation_presence', { p_consultation_id: thread.id });
      this.peerPresence = Array.isArray(result) ? (result[0] ?? null) : null;
      this.cdr.markForCheck();
    } catch { this.peerPresence = null; }
  }
  async sendMessage(event: Event): Promise<void> {
    event.preventDefault();
    const thread = this.selectedConversation; const body = this.messageDraft.trim();
    if (!thread || !body || !this.canChat(thread)) return;
    this.sendingMessage = true; this.error = '';
    try {
      const rows = await this.data.create<ConsultationMessage>('consultation_messages', { consultation_id: thread.id, sender_id: this.userId, body });
      this.messages = [...this.messages, rows[0]]; this.conversationMessages = [...this.conversationMessages, rows[0]]; this.messageDraft = ''; this.chatEmojiOpen = false;
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo enviar el mensaje.'; }
    finally { this.sendingMessage = false; this.cdr.markForCheck(); }
  }
  async sendCatalogProduct(product: CatalogProduct): Promise<void> {
    const thread = this.selectedConversation;
    if (!this.isDoctor || !thread || !this.canChat(thread) || this.sendingMessage) return;
    this.sendingMessage = true; this.error = ''; this.notice = '';
    const details: RecommendedProduct = { id: product.id, name: product.name, brand: product.brand, category: product.category, description: product.description.slice(0, 1000), usage_instructions: product.usage_instructions.slice(0, 700), warnings: product.warnings.slice(0, 700), image_url: product.image_url?.slice(0, 500) ?? null };
    try {
      const body = `\u2063MYTEXTURE_PRODUCT:${JSON.stringify(details)}\u2063`;
      const rows = await this.data.create<ConsultationMessage>('consultation_messages', { consultation_id: thread.id, sender_id: this.userId, body });
      this.messages = [...this.messages, rows[0]]; this.conversationMessages = [...this.conversationMessages, rows[0]];
      this.notice = `Recomendación enviada a ${this.chatPeerName}.`;
      this.cdr.markForCheck();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo enviar el producto.'; }
    finally { this.sendingMessage = false; this.cdr.markForCheck(); }
  }
  async saveDoctorProduct(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.isDoctor || this.doctorProductSaving) return;
    const product = {
      name: this.doctorProductDraft.name.trim(),
      brand: this.doctorProductDraft.brand.trim(),
      category: this.doctorProductDraft.category,
      description: this.doctorProductDraft.description.trim(),
      usage_instructions: this.doctorProductDraft.usage_instructions.trim(),
      warnings: this.doctorProductDraft.warnings.trim(),
      image_url: this.doctorProductDraft.image_url.trim() || null,
    };
    if (product.name.length < 2 || product.name.length > 120) { this.error = 'El nombre del producto debe tener entre 2 y 120 caracteres.'; return; }
    if (product.brand.length > 120 || product.description.length > 1200 || product.usage_instructions.length > 800 || product.warnings.length > 800) { this.error = 'Revisa los límites de caracteres de los campos del producto.'; return; }
    if (!['piel', 'cabello', 'mixta'].includes(product.category)) { this.error = 'Selecciona una categoría válida.'; return; }
    if (product.image_url && !this.doctorProductImageFile && !/^https?:\/\//i.test(product.image_url)) { this.error = 'La imagen debe tener una dirección que empiece con http:// o https://.'; return; }
    this.doctorProductSaving = true; this.error = ''; this.notice = '';
    try {
      if (this.doctorProductImageFile) product.image_url = await this.data.uploadDoctorProductImage(this.doctorProductImageFile);
      const rows = await this.data.create<CatalogProduct>('doctor_products', { dermatologist_id: this.userId, ...product, active: true });
      const created = rows[0];
      if (!created) throw new Error('No se recibió el producto guardado.');
      this.myDoctorProducts = [{ ...created, characteristics: [], doctor_product: true }, ...this.myDoctorProducts];
      this.clearDoctorProductImagePreview();
      this.doctorProductDraft = { name: '', brand: '', category: 'piel', description: '', usage_instructions: '', warnings: '', image_url: '' };
      this.doctorProductFormOpen = false;
      this.notice = 'Producto agregado a tu catálogo. Ya puedes compartirlo con un paciente desde el chat.';
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo guardar tu producto.';
    } finally { this.doctorProductSaving = false; this.cdr.markForCheck(); }
  }
  recommendedProduct(message: ConsultationMessage): RecommendedProduct | null {
    const match = message.body.match(/\u2063MYTEXTURE_PRODUCT:([^\u2063]+)\u2063/);
    if (!match) return null;
    try {
      const value = JSON.parse(match[1]) as RecommendedProduct;
      return value.id && value.name ? value : null;
    } catch { return null; }
  }
  messageText(message: ConsultationMessage): string {
    return message.body.replace(/\u2063MYTEXTURE_PRODUCT:[^\u2063]+\u2063/g, '').trim();
  }
  async saveRecommendedProduct(product: RecommendedProduct): Promise<void> {
    if (this.isDoctor || this.sendingMessage) return;
    this.sendingMessage = true; this.error = ''; this.notice = '';
    try {
      const mine = await this.data.listBy<CatalogProduct>('products', 'user_id', this.userId).catch(() => []);
      const existing = mine.find((item) => item.name.toLocaleLowerCase('es') === product.name.toLocaleLowerCase('es') && item.brand.toLocaleLowerCase('es') === product.brand.toLocaleLowerCase('es'));
      if (existing) {
        if (product.image_url && !existing.catalog_image_url) {
          await this.data.update('products', existing.id, { catalog_image_url: product.image_url });
          this.notice = 'El producto ya estaba guardado; añadimos la imagen que compartió tu dermatólogo.';
        } else this.notice = 'Ese producto ya está guardado en tu colección.';
      } else {
        await this.data.create('products', { user_id: this.userId, name: product.name, brand: product.brand, category: product.category, notes: product.description, usage_instructions: product.usage_instructions, warnings: product.warnings, photo_path: null, catalog_image_url: product.image_url, ai_recommended: false });
        this.notice = 'Producto guardado en tu colección.';
      }
    } catch (error) { this.error = error instanceof Error && error.message.includes('catalog_image_url') ? 'Para conservar la imagen recomendada, ejecuta supabase/catalog-product-images.sql en Supabase.' : error instanceof Error ? error.message : 'No se pudo guardar el producto.'; }
    finally { this.sendingMessage = false; this.cdr.markForCheck(); }
  }
  addChatEmoji(emoji: string): void { this.messageDraft += emoji; this.chatEmojiOpen = false; }
  callInviteUrl(body: string): string | null { return body.match(/https:\/\/meet\.jit\.si\/[\w-]+(?:#[^\s]+)?/)?.[0] ?? null; }
  messageReceipt(message: ConsultationMessage): string { return message.read_at ? `Leído · ${this.messageTime(message.read_at)}` : 'Enviado'; }
  async startCall(kind: 'audio' | 'video'): Promise<void> {
    const thread = this.selectedConversation;
    if (!thread || !this.canChat(thread)) return;
    if (!window.confirm('La llamada se abrirá fuera de MyTexture en Jitsi Meet. Comparte solo información que aceptes tratar en ese servicio. ¿Continuar?')) return;
    const callId = globalThis.crypto?.randomUUID?.().replaceAll('-', '') ?? `${Date.now()}${Math.random().toString(36).slice(2)}`;
    const room = `mytexture-${thread.id.replaceAll('-', '')}-${callId}`;
    const url = `https://meet.jit.si/${room}${kind === 'audio' ? '#config.startAudioOnly=true&config.startWithVideoMuted=true' : ''}`;
    const callWindow = window.open('about:blank', '_blank');
    this.sendingMessage = true;
    try {
      const rows = await this.data.create<ConsultationMessage>('consultation_messages', {
        consultation_id: thread.id, sender_id: this.userId,
        body: `Invitación a llamada de ${kind === 'audio' ? 'audio' : 'video'}: ${url}`,
      });
      this.messages = [...this.messages, rows[0]];
      this.conversationMessages = [...this.conversationMessages, rows[0]];
      if (callWindow) { callWindow.opener = null; callWindow.location.replace(url); }
      else this.error = 'La invitación quedó en el chat. Permite ventanas emergentes para abrir la llamada desde aquí.';
    } catch (error) { callWindow?.close(); this.error = error instanceof Error ? error.message : 'No se pudo crear la invitación de llamada.'; }
    finally { this.sendingMessage = false; this.cdr.markForCheck(); }
  }
  beginDeleteMessage(message: ConsultationMessage): void { if (message.sender_id === this.userId) this.deletingMessage = message; }
  closeDeleteMessage(): void { if (!this.deletingMessageBusy) this.deletingMessage = null; }
  async confirmDeleteMessage(): Promise<void> {
    const message = this.deletingMessage;
    if (!message || message.sender_id !== this.userId) return;
    this.deletingMessageBusy = true; this.error = '';
    try {
      await this.data.rpc('delete_my_consultation_message', { p_message_id: message.id });
      this.messages = this.messages.filter((item) => item.id !== message.id);
      this.deletingMessage = null; this.notice = 'Mensaje eliminado del chat.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo eliminar el mensaje.'; }
    finally { this.deletingMessageBusy = false; this.cdr.markForCheck(); }
  }
  async answerRequest(thread: Consultation, status: 'aceptada' | 'rechazada'): Promise<void> {
    this.error = ''; this.notice = '';
    try {
      await this.data.update<Consultation>('consultations', thread.id, { status });
      const updated = { ...thread, status };
      this.consultations = this.consultations.map((item) => item.id === thread.id ? updated : item);
      if (this.selectedConversation?.id === thread.id) this.selectedConversation = updated;
      if (status === 'aceptada') {
        this.selectedConversation = updated;
        this.messages = [];
        void this.refreshMessages();
        this.notice = 'Solicitud aceptada. El paciente ya está en tus contactos de Chat.';
      } else this.notice = 'Solicitud rechazada.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo actualizar la solicitud.'; }
    finally { this.cdr.markForCheck(); }
  }
  beginReport(thread: Consultation): void {
    this.reportingThread = thread;
    this.reportDraft = { reason: this.isDoctor ? 'Conducta inapropiada' : 'Atención recibida', details: '' };
    this.reportEvidenceFile = null;
    this.error = '';
  }
  onReportEvidenceFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) { this.reportEvidenceFile = null; return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error = 'Adjunta una imagen JPG, PNG o WebP de hasta 5 MB.';
      (event.target as HTMLInputElement).value = '';
      this.reportEvidenceFile = null;
      return;
    }
    this.error = '';
    this.reportEvidenceFile = file;
  }
  closeReport(): void { if (!this.reportBusy) { this.reportingThread = null; this.reportEvidenceFile = null; } }
  async sendReport(event: Event): Promise<void> {
    event.preventDefault();
    const thread = this.reportingThread;
    if (!thread || this.reportDraft.details.trim().length < 10) { this.error = 'Describe el motivo con al menos 10 caracteres.'; return; }
    this.reportBusy = true; this.error = '';
    let evidencePath: string | null = null;
    try {
      if (this.reportEvidenceFile) evidencePath = await this.data.uploadPhoto(this.reportEvidenceFile);
      await this.data.create('consultation_reports', { consultation_id: thread.id, dermatologist_id: thread.dermatologist_id, reporter_id: this.userId, reason: this.reportDraft.reason, details: this.reportDraft.details.trim(), evidence_path: evidencePath, status: 'pendiente' });
      this.reportingThread = null; this.notice = 'Denuncia enviada para revisión.';
      this.reportEvidenceFile = null;
    } catch (error) {
      if (evidencePath) await this.data.deleteUploadedPhoto(evidencePath).catch(() => undefined);
      this.error = error instanceof Error ? error.message : 'No se pudo enviar la denuncia.';
    }
    finally { this.reportBusy = false; this.cdr.markForCheck(); }
  }

  async replyToReport(report: ConsultationReport): Promise<void> {
    const response = (this.reportResponses[report.id] ?? '').trim();
    if (!response) { this.error = 'Escribe una explicación antes de enviarla.'; return; }
    this.respondingReportId = report.id; this.error = ''; this.notice = '';
    try {
      await this.data.rpc('reply_to_consultation_report', { p_report_id: report.id, p_response: response });
      const respondedAt = new Date().toISOString();
      this.reports = this.reports.map((item) => item.id === report.id ? { ...item, professional_response: response, responded_at: respondedAt } : item);
      this.reportResponses[report.id] = '';
      this.notice = 'Tu explicación quedó registrada en la denuncia.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar tu explicación.'; }
    finally { this.respondingReportId = null; this.cdr.markForCheck(); }
  }

  async toggleReportEvidence(report: ConsultationReport): Promise<void> {
    if (!report.evidence_path) return;
    if (report.evidenceUrl) { report.evidenceUrl = undefined; return; }
    try { report.evidenceUrl = await this.data.signedPhoto(report.evidence_path); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo abrir la evidencia.'; }
    finally { this.cdr.markForCheck(); }
  }
  messageTime(value: string): string { return new Date(value).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }); }

  beginBooking(doctor: Doctor): void {
    if (this.hasActiveAppointmentWithDoctor(doctor.id)) { this.error = 'Ya tienes una cita pendiente o aceptada con este dermatólogo. No puedes agendar otra hasta que esa cita termine o se cancele.'; return; }
    this.reschedulingAppointment = null;
    this.bookingDoctor = doctor; this.booking = { appointment_date: '', appointment_time: '', reason: '', requested_duration_minutes: 30 };
    const firstDate = this.bookableDates[0]?.value;
    if (firstDate) this.booking.appointment_date = firstDate;
  }
  paymentMethodLabel(value?: string | null): string {
    return ({ tarjeta: 'Tarjeta con Stripe', transferencia: 'Transferencia bancaria', efectivo: 'Efectivo en consulta', pago_movil: 'Pago móvil', otro: 'Otro medio acordado' } as Record<string, string>)[value ?? ''] ?? 'Por acordar con el dermatólogo';
  }
  async downloadPaymentReceipt(appointment: Appointment): Promise<void> {
    if (!['pagado', 'reembolsado'].includes(appointment.payment_status)) return;
    const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
    const formattedDate = appointment.paid_at ? new Date(appointment.paid_at).toLocaleString('es', { dateStyle: 'long', timeStyle: 'short' }) : 'No disponible; pago anterior a activar el historial.';
    const amount = appointment.consultation_fee === null ? 'Importe no disponible' : new Intl.NumberFormat('es', { style: 'currency', currency: appointment.payment_currency || 'DOP' }).format(Number(appointment.consultation_fee));
    const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Comprobante MyTexture</title><style>body{font:16px Arial,sans-serif;color:#183d46;max-width:680px;margin:40px auto;padding:28px;border:1px solid #d6e6e3;border-radius:16px}h1{font:32px Georgia,serif;margin:0 0 8px}p{color:#587175;line-height:1.6}.row{display:flex;justify-content:space-between;gap:18px;padding:14px 0;border-bottom:1px solid #e2ece8}.amount{font-size:24px;font-weight:700;color:#14869c}.foot{margin-top:24px;font-size:12px}</style><body><p>MYTEXTURE · COMPROBANTE DE PAGO</p><h1>Comprobante de cita</h1><p>Este documento resume el estado que MyTexture tiene registrado para tu cita.</p><div class="row"><span>Profesional</span><strong>${escapeHtml(this.doctorName(appointment.dermatologist_id))}</strong></div><div class="row"><span>Fecha de la cita</span><strong>${escapeHtml(appointment.appointment_date)} · ${escapeHtml(appointment.appointment_time.slice(0, 5))}</strong></div><div class="row"><span>Fecha del pago registrado</span><strong>${escapeHtml(formattedDate)}</strong></div><div class="row"><span>Medio de pago</span><strong>${escapeHtml(this.paymentMethodLabel(appointment.payment_method))}</strong></div><div class="row"><span>Estado</span><strong>${appointment.payment_status === 'reembolsado' ? 'Reembolsado' : 'Pagado'}</strong></div><div class="row"><span>Importe</span><strong class="amount">${escapeHtml(amount)}</strong></div><p class="foot">Comprobante informativo de MyTexture. No es una factura fiscal ni un recibo emitido por el banco o proveedor de pago.</p></body></html>`;
    try { await Printer.printHtml({ name: `Comprobante MyTexture ${appointment.id.slice(0, 8)}`, html }); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo abrir el comprobante.'; }
    finally { this.cdr.markForCheck(); }
  }
  onPaymentMethodChange(): void {
    if (this.profile.payment_method === 'tarjeta') {
      this.profile.payment_currency = 'USD';
      this.profile.payment_instructions = '';
    }
  }
  beginReschedule(appointment: Appointment): void {
    const doctor = this.doctors.find((item) => item.id === appointment.dermatologist_id);
    if (!doctor) { this.error = 'No encontramos al dermatólogo de esta cita. Actualiza la página e inténtalo otra vez.'; return; }
    this.reschedulingAppointment = appointment;
    this.bookingDoctor = doctor;
    this.booking = { appointment_date: appointment.appointment_date, appointment_time: appointment.appointment_time.slice(0, 5), reason: appointment.reason, requested_duration_minutes: appointment.requested_duration_minutes ?? 30 };
    if (!this.bookableDates.some((date) => date.value === this.booking.appointment_date)) this.booking.appointment_date = this.bookableDates[0]?.value ?? '';
  }
  closeBooking(): void { this.bookingDoctor = null; this.reschedulingAppointment = null; this.error = ''; }
  onBookingDurationChange(): void {
    this.booking.appointment_time = '';
    if (!this.bookableDates.some((date) => date.value === this.booking.appointment_date)) {
      this.booking.appointment_date = this.bookableDates[0]?.value ?? '';
    }
  }

  async book(event: Event): Promise<void> {
    event.preventDefault(); this.error = ''; this.notice = '';
    if (!this.bookingDoctor || !this.booking.appointment_date || !this.booking.appointment_time || !this.booking.reason.trim()) { this.error = 'Elige una fecha, duración y hora disponible y escribe el motivo.'; return; }
    if (!this.availableSlots.includes(this.booking.appointment_time)) { this.error = 'Ese horario ya no está disponible. Selecciona otro.'; return; }
    if (!this.reschedulingAppointment) {
      if (this.hasActiveAppointmentWithDoctor(this.bookingDoctor.id)) { this.error = 'Ya tienes una cita pendiente o aceptada con este dermatólogo. No puedes agendar otra.'; return; }
      if (this.bookingDoctor.consultation_fee === null || Number(this.bookingDoctor.consultation_fee) <= 0) { this.error = 'Este dermatólogo debe configurar el precio antes de aceptar solicitudes de cita.'; return; }
      if (!this.bookingDoctor.payment_method) { this.error = 'Este dermatólogo todavía no configuró cómo recibirá el pago.'; return; }
      if (this.bookingDoctor.payment_method === 'tarjeta' && (this.bookingDoctor.payment_currency !== 'USD' || Number(this.bookingDoctor.consultation_fee) < 0.5)) { this.error = 'El pago con tarjeta requiere USD y un precio mínimo de 0.50 USD.'; return; }
    }
    let createdAppointment: Appointment | null = null;
    const shouldOpenCardCheckout = !this.reschedulingAppointment && this.bookingDoctor.payment_method === 'tarjeta';
    try {
      if (this.reschedulingAppointment) {
        await this.data.rpc('reschedule_my_appointment', { p_appointment_id: this.reschedulingAppointment.id, p_date: this.booking.appointment_date, p_time: this.booking.appointment_time, p_duration: Number(this.booking.requested_duration_minutes), p_reason: this.booking.reason.trim() });
        this.notice = 'Cita reprogramada. El dermatólogo verá el nuevo horario.';
      } else {
        const created = await this.data.create<Appointment>('appointments', { user_id: this.userId, dermatologist_id: this.bookingDoctor.id, appointment_date: this.booking.appointment_date, appointment_time: this.booking.appointment_time, requested_duration_minutes: Number(this.booking.requested_duration_minutes), reason: this.booking.reason.trim(), consultation_fee: this.bookingDoctor.consultation_fee, status: 'pendiente', payment_status: 'pendiente' });
        createdAppointment = created[0] ?? null;
        this.notice = shouldOpenCardCheckout
          ? 'Solicitud guardada. Abriendo el pago del importe exacto…'
          : 'Solicitud enviada. Realiza el pago indicado y el dermatólogo lo confirmará antes de aceptar la cita.';
      }
      this.closeBooking(); await this.refresh();
      if (shouldOpenCardCheckout && createdAppointment) await this.startStripeTestPayment(createdAppointment);
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo solicitar la cita.'; }
  }

  beginDeleteConversation(thread: Consultation): void { this.deletingConversation = thread; }
  closeDeleteConversation(): void { if (!this.deletingConversationBusy) this.deletingConversation = null; }
  async confirmDeleteConversation(): Promise<void> {
    const thread = this.deletingConversation;
    if (!thread) return;
    this.deletingConversationBusy = true; this.error = '';
    try {
      await this.data.rpc('delete_my_consultation_thread', { p_consultation_id: thread.id });
      this.consultations = this.consultations.filter((item) => item.id !== thread.id);
      if (this.selectedConversation?.id === thread.id) this.closeConversation();
      this.deletingConversation = null;
      this.notice = 'Conversación y mensajes eliminados.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo eliminar la conversación.'; }
    finally { this.deletingConversationBusy = false; this.cdr.markForCheck(); }
  }

  beginReject(appointment: Appointment): void { this.rejectingAppointment = appointment; this.rejectionNote = ''; }
  closeReject(): void { this.rejectingAppointment = null; this.rejectionNote = ''; }
  async confirmReject(): Promise<void> {
    const appointment = this.rejectingAppointment;
    if (!appointment) return;
    if (await this.setStatus(appointment, 'rechazada', this.rejectionNote.trim() || null)) this.closeReject();
  }
  async setStatus(appointment: Appointment, status: string, rejectionNote: string | null = null): Promise<boolean> {
    try {
      await this.data.rpc('set_doctor_appointment_status', { appointment_to_update: appointment.id, next_status: status, reason_text: rejectionNote });
      this.notice = status === 'rechazada' ? 'Cita rechazada. El usuario verá tu motivo si lo agregaste.' : 'Estado de cita actualizado.';
      await this.refresh();
      return true;
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo actualizar la cita.'; }
    return false;
  }
  beginHideAppointment(appointment: Appointment): void { this.appointmentPendingDelete = appointment; }
  beginCancelAppointment(appointment: Appointment): void { this.appointmentToCancel = appointment; }
  async confirmCancelAppointment(): Promise<void> {
    const appointment = this.appointmentToCancel;
    if (!appointment) return;
    try {
      await this.data.rpc('cancel_my_appointment', { appointment_to_cancel: appointment.id });
      this.appointmentToCancel = null;
      this.notice = 'La cita fue cancelada.';
      await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo cancelar la cita.'; }
  }
  async confirmHideAppointment(): Promise<void> {
    const appointment = this.appointmentPendingDelete;
    if (!appointment) return;
    try {
      await this.data.rpc('hide_my_appointment', { appointment_to_hide: appointment.id });
      this.appointmentPendingDelete = null;
      this.notice = 'Cita quitada de tu lista.';
      await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo quitar la cita.'; }
  }
  beginArchiveDoctorAppointment(appointment: Appointment): void { this.doctorAppointmentToArchive = appointment; }
  closeArchiveDoctorAppointment(): void { if (!this.archiveAppointmentBusy) this.doctorAppointmentToArchive = null; }
  async archiveDoctorAppointment(): Promise<void> {
    const appointment = this.doctorAppointmentToArchive;
    if (!appointment || !this.isDoctor) return;
    this.archiveAppointmentBusy = true; this.error = '';
    try {
      await this.data.rpc('archive_doctor_appointment', { appointment_to_archive: appointment.id });
      this.doctorAppointmentToArchive = null;
      this.notice = 'Cita archivada. El registro del pago se conserva en Pagos.';
      await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo archivar la cita.'; }
    finally { this.archiveAppointmentBusy = false; this.cdr.markForCheck(); }
  }
  noteDraft(appointment: Appointment): { observations: string; recommendations: string } {
    return this.noteDrafts[appointment.id] ??= { observations: '', recommendations: '' };
  }
  async saveConsultationNote(event: Event, appointment: Appointment): Promise<void> {
    event.preventDefault();
    const draft = this.noteDraft(appointment);
    if (!draft.observations.trim() && !draft.recommendations.trim()) { this.error = 'Agrega una observación o una recomendación antes de guardar.'; return; }
    this.noteSavingId = appointment.id; this.error = '';
    try {
      await this.data.rpc('save_doctor_consultation_note', { p_appointment_id: appointment.id, p_observations: draft.observations.trim(), p_recommendations: draft.recommendations.trim() });
      const now = new Date().toISOString();
      const updated: AppointmentNote = { id: this.noteFor(appointment)?.id ?? appointment.id, appointment_id: appointment.id, dermatologist_id: appointment.dermatologist_id, user_id: appointment.user_id, observations: draft.observations.trim(), recommendations: draft.recommendations.trim(), updated_at: now };
      this.appointmentNotes = [updated, ...this.appointmentNotes.filter((item) => item.appointment_id !== appointment.id)];
      this.notice = 'Observaciones y recomendaciones guardadas para el paciente.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar la nota de la consulta.'; }
    finally { this.noteSavingId = null; this.cdr.markForCheck(); }
  }
  beginReview(appointment: Appointment): void { this.reviewingAppointment = appointment; this.reviewDraft = { rating: 5, comment: '' }; }
  closeReview(): void { if (!this.reviewBusy) this.reviewingAppointment = null; }
  async submitReview(event: Event): Promise<void> {
    event.preventDefault();
    const appointment = this.reviewingAppointment;
    if (!appointment || this.reviewDraft.rating < 1 || this.reviewDraft.rating > 5) return;
    this.reviewBusy = true; this.error = '';
    try {
      await this.data.rpc('submit_doctor_review', { p_appointment_id: appointment.id, p_score: this.reviewDraft.rating, p_comment: this.reviewDraft.comment.trim() || null });
      this.reviewingAppointment = null;
      this.notice = 'Gracias por compartir tu valoración.';
      await this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar la valoración.'; }
    finally { this.reviewBusy = false; this.cdr.markForCheck(); }
  }
  async confirmPayment(appointment: Appointment): Promise<void> {
    if (!window.confirm('Confirma únicamente si verificaste que recibiste el pago de esta consulta.')) return;
    try { await this.data.rpc('confirm_doctor_appointment_payment', { appointment_to_update: appointment.id }); this.notice = 'Pago marcado como recibido.'; await this.refresh(); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo confirmar el pago.'; }
  }
  async startStripeTestPayment(appointment: Appointment): Promise<void> {
    if (appointment.status !== 'pendiente' || appointment.payment_status === 'pagado' || appointment.payment_method !== 'tarjeta' || appointment.payment_currency !== 'USD') {
      this.error = 'Esta cita no está configurada para iniciar un pago con tarjeta.';
      return;
    }
    if (this.stripePaymentBusyId) return;
    this.stripePaymentBusyId = appointment.id;
    this.error = '';
    this.notice = '';
    try {
      const result = await this.data.createStripeTestCheckout(appointment.id);
      if (!result.checkout_url.startsWith('https://checkout.stripe.com/')) throw new Error('Stripe devolvió una dirección de pago no válida.');
      window.location.assign(result.checkout_url);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo abrir el pago de prueba.';
      this.stripePaymentBusyId = null;
      this.cdr.markForCheck();
    }
  }
}
