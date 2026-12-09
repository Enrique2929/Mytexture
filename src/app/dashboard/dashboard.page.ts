import { Printer } from '@capgo/capacitor-printer';
import { ChangeDetectorRef, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, HostListener, LOCALE_ID, OnInit, ViewChild, inject } from '@angular/core';
import { CurrencyPipe, DatePipe, registerLocaleData } from '@angular/common';
import { OnDestroy } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import localeEs from '@angular/common/locales/es';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { FaceDetector } from '@mediapipe/tasks-vision';
import { AuthService, AuthSelection } from '../auth/auth.service';
import { DashboardDataService, DashboardRow } from './dashboard-data.service';
import { ExpertsPanelComponent } from './experts-panel.component';

registerLocaleData(localeEs);


type DashboardView = 'inicio' | 'ia' | 'analisis-visual' | 'rutinas' | 'expertos' | 'citas' | 'solicitudes' | 'chat' | 'productos' | 'progreso' | 'perfil' | 'doctor-inicio' | 'doctor-citas' | 'doctor-pagos' | 'doctor-solicitudes' | 'doctor-chat' | 'doctor-productos' | 'doctor-denuncias' | 'doctor-config';
type ExpertSection = 'directory' | 'patient-appointments' | 'patient-requests' | 'patient-chat' | 'home' | 'appointments' | 'payments' | 'requests' | 'chat' | 'products' | 'reports' | 'settings';
interface RoutineRow extends DashboardRow { title: string; category: string; steps: string; frequency: string; daypart?: string; reminder_time: string | null; reminder_weekday?: number | null; image_path: string | null; imageUrl?: string }
interface EventRow extends DashboardRow { routine_id: string | null; title: string; due_at: string; completed: boolean }
interface ProductRow extends DashboardRow { name: string; brand: string; category: string; notes: string; usage_instructions: string; warnings: string; photo_path: string | null; catalog_image_url?: string | null; ai_recommended: boolean; photoUrl?: string }
interface ProductCatalogRow extends DashboardRow { slug: string; name: string; brand: string; category: string; characteristics: string[]; description: string; usage_instructions: string; warnings: string; image_url: string | null; active: boolean }
interface ProgressRow extends DashboardRow { skin_notes: string; hair_notes: string; skin_score: number | null; hair_score: number | null; photo_path: string | null; entry_date: string; water_glasses: number; sunscreen_applied: boolean; photoUrl?: string }
interface SkinScanRow extends DashboardRow { scan_kind: 'piel' | 'cabello'; photo_path: string; face_detected: boolean; analysis_status: string; result: Record<string, unknown> | null; photoUrl?: string }
interface ScanConfidence { label: string; value: number }
interface ConsultationRow extends DashboardRow { specialist: string; topic: string; message: string; status: string; scheduled_at: string | null }
interface AiRow extends DashboardRow { conversation_id: string; prompt: string; response: string | null; status: string; read_at: string | null }
interface AiConversation { id: string; title: string; updatedAt: string; turns: AiRow[] }
interface ChatMessageRow extends DashboardRow { consultation_id: string; sender_id: string; body: string; created_at: string; read_at?: string | null }
interface DoctorRow { id: string; display_name: string; specialty: string; bio: string; consultation_fee: number | null; payment_currency?: string; payment_method?: string | null; location_label?: string | null; location_address?: string | null; avatar_path: string | null; is_available: boolean; avatarUrl?: string }
interface AvailabilityRow extends DashboardRow { weekday: number; start_time: string; end_time: string; slot_minutes: number; active: boolean }
interface AppointmentRow extends DashboardRow { dermatologist_id: string; appointment_date: string; appointment_time: string; reason: string; status: string; payment_status: string; consultation_fee: number | null; requested_duration_minutes?: number }
interface ProfileRow extends DashboardRow { full_name: string; age: number | null }
interface AppointmentNotification extends DashboardRow { appointment_id: string; event_type: 'confirmada' | 'rechazada' | 'reprogramada' | 'cancelada'; rejection_note?: string | null; read_at: string | null }
interface AdminNotification extends DashboardRow { title: string; body: string; related_id: string | null; read_at: string | null }

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss', './skin-scan.scss'],
  imports: [CurrencyPipe, DatePipe, FormsModule, ExpertsPanelComponent],
  providers: [{ provide: LOCALE_ID, useValue: 'es' }],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class DashboardPage implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly data = inject(DashboardDataService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly session = this.auth.getSession();
  readonly metadata = this.session?.user?.user_metadata ?? {};
  readonly selection: AuthSelection = this.auth.getSelection(this.session?.user?.id) ?? {
    role: this.metadata['role'] === 'dermatologo' ? 'dermatologo' : 'usuario',
    gender: this.metadata['gender'] === 'hombre' ? 'hombre' : 'mujer',
  };
  readonly email = this.session?.user?.email ?? '';
  displayName = String(this.metadata['full_name'] ?? this.email.split('@')[0] ?? 'Mi perfil');
  readonly roleName = this.selection.role === 'dermatologo' ? 'Dermatólogo' : 'Usuario';
  readonly genderName = this.selection.gender === 'hombre' ? 'Hombre' : 'Mujer';
  readonly today = (() => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); })();
  activeView: DashboardView = this.selection.role === 'dermatologo' ? 'doctor-inicio' : 'inicio';
  menuOpen = false;
  notificationOpen = false;
  aiBusy = false;
  aiPendingPrompt = '';
  selectedAiConversationId: string | null = null;
  @ViewChild('aiRoomHistory') private aiRoomHistory?: ElementRef<HTMLElement>;
  @ViewChild('faceVideo') private faceVideo?: ElementRef<HTMLVideoElement>;
  aiStartedNew = false;
  aiEmojiOpen = false;
  profileOpen = false;
  profileEditing = false;
  profileSaving = false;
  bookingOpen = false;
  deleteOpen = false;
  deleteBusy = false;
  profilePhotoBusy = false;
  busy = false;
  loading = true;
  error = '';
  notice = '';
  avatar = this.defaultAvatar;
  routines: RoutineRow[] = [];
  events: EventRow[] = [];
  products: ProductRow[] = [];
  productCatalog: ProductCatalogRow[] = [];
  productMode: 'collection' | 'catalog' = 'collection';
  catalogCategoryFilter = 'Todas';
  catalogCharacteristicFilter = 'Todas';
  progress: ProgressRow[] = [];
  skinScans: SkinScanRow[] = [];
  scanStorageError = '';
  consultations: ConsultationRow[] = [];
  aiRequests: AiRow[] = [];
  chatMessages: ChatMessageRow[] = [];
  appointmentNotifications: AppointmentNotification[] = [];
  adminNotifications: AdminNotification[] = [];
  private stopRealtime: (() => void) | null = null;
  private appStateListener: PluginListenerHandle | null = null;
  private realtimeFallbackPoll = 0;
  private realtimeRefreshTimer = 0;
  private dashboardLoadInProgress = false;
  private dashboardHasLoaded = false;
  private realtimeRefreshQueued = false;
  private presenceHeartbeat = 0;
  private routineReminderPoll = 0;
  private sentRoutineReminderKeys = new Set<string>();
  routineReminderPermission: NotificationPermission | 'unsupported' = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  doctors: DoctorRow[] = [];
  availability: AvailabilityRow[] = [];
  appointments: AppointmentRow[] = [];
  routineDraft = { title: '', category: 'piel', steps: '', frequency: 'Diaria', daypart: 'Ambas', reminder_time: '', reminder_weekday: 1 };
  routinePhoto: File | null = null;
  routineSearch = '';
  routineFrequencyFilter = 'Todas';
  routineCategoryFilter = 'Todas';
  eventDraft = { title: '', due_at: '', routine_id: '' };
  productDraft = { name: '', brand: '', category: 'piel', notes: '', usage_instructions: '', warnings: '', ai_recommended: false };
  profileDraft = { full_name: this.displayName, age: Number(this.metadata['age']) || null as number | null };
  progressDraft = { skin_notes: '', hair_notes: '', skin_score: 3, hair_score: 3, entry_date: this.today, water_glasses: 0, sunscreen_applied: false };
  consultationDraft = { specialist: '', topic: '', message: '', scheduled_at: '' };
  doctorDraft = { specialty: 'Dermatología clínica', bio: '', consultation_fee: null as number | null };
  availabilityDraft = { weekday: 1, start_time: '09:00', end_time: '13:00' };
  bookingDraft = { dermatologist_id: '', appointment_date: this.today, appointment_time: '', reason: '' };
  doctorSpecialtyFilter = 'Todas';
  aiPrompt = '';
  aiImage = '';
  aiImageName = '';
  photoFile: File | null = null;
  productPhoto: File | null = null;
  savingProductPhoto = false;
  progressPhoto: File | null = null;
  editingRoutine: string | null = null;
  routineModalOpen = false;
  routinePendingDelete: RoutineRow | null = null;
  progressPendingDelete: ProgressRow | null = null;
  editingProduct: string | null = null;
  productModalOpen = false;
  productSearch = '';
  viewingProduct: ProductRow | null = null;
  viewingCatalogProduct: ProductCatalogRow | null = null;
  productPendingDelete: ProductRow | null = null;
  editingProgress: string | null = null;
  editingConsultation: string | null = null;
  savingDoctor = false;
  faceCameraOpen = false;
  faceCameraBusy = false;
  faceDetected = false;
  scanSaving = false;
  scanConsent = false;
  scanAiConsent = false;
  scanAnalysisBusy = false;
  scanAnalysisAttempted = false;
  scanPrediction = '';
  scanPredictionScores: ScanConfidence[] = [];
  scanTypePrediction: ScanConfidence[] = [];
  scanTypeError = '';
  scanAnalysisError = '';
  scanImageDataUrl = '';
  scanGeminiBusy = false;
  scanGeminiError = '';
  scanGeminiPrompt = '';
  scanGeminiConversationId = '';
  scanGeminiTurns: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  savedCurrentScanId = '';
  scanKind: 'piel' | 'cabello' = 'piel';
  comparisonKind: 'piel' | 'cabello' = 'piel';
  scanFaceBox: { left: number; top: number; width: number; height: number } | null = null;
  capturedScan: File | null = null;
  capturedScanUrl = '';
  capturedScanQuality: { score: number; label: string } | null = null;
  faceCameraError = '';
  faceDetectorStatus = 'Detector sin iniciar';
  private faceDetector: FaceDetector | null = null;
  private faceCameraStream: MediaStream | null = null;
  private faceDetectionFrame = 0;
  private lastFaceDetection = 0;

  get defaultAvatar(): string {
    if (this.selection.role === 'dermatologo') return '/assets/avatar-dermatologo.jpg';
    return this.selection.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg';
  }
  get isDoctor(): boolean { return this.selection.role === 'dermatologo'; }
  get ownDoctorProfile(): DoctorRow | undefined { return this.doctors.find((doctor) => doctor.id === this.userId); }
  get ownDoctorHours(): AvailabilityRow[] { return this.availability.filter((slot) => slot.user_id === this.userId && slot.active).sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)); }
  doctorWeekdayName(day: number): string { return ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][day] ?? 'Día'; }
  doctorScheduleTime(time: string): string { return new Date(`2000-01-01T${time.slice(0, 5)}:00`).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' }); }
  doctorPaymentMethodName(method?: string | null): string { return ({ tarjeta: 'Tarjeta', transferencia: 'Transferencia', efectivo: 'Efectivo', pago_movil: 'Pago móvil', otro: 'Acuerdo directo' } as Record<string, string>)[method ?? ''] ?? 'Sin configurar'; }
  get isExpertPanelOpen(): boolean { return this.isDoctor ? this.activeView.startsWith('doctor-') : ['expertos', 'citas', 'solicitudes', 'chat'].includes(this.activeView); }
  get expertSection(): ExpertSection {
    if (!this.isDoctor) {
      const patientSections: Record<string, ExpertSection> = { expertos: 'directory', citas: 'patient-appointments', solicitudes: 'patient-requests', chat: 'patient-chat' };
      return patientSections[this.activeView] ?? 'directory';
    }
    const sections: Record<string, ExpertSection> = { 'doctor-inicio': 'home', 'doctor-citas': 'appointments', 'doctor-pagos': 'payments', 'doctor-solicitudes': 'requests', 'doctor-chat': 'chat', 'doctor-productos': 'products', 'doctor-denuncias': 'reports', 'doctor-config': 'settings' };
    return sections[this.activeView] ?? 'home';
  }
  get viewTitle(): string {
    const titles: Record<DashboardView, string> = { inicio: 'Inicio', ia: 'Análisis IA', 'analisis-visual': 'Análisis visual', rutinas: 'Mis rutinas', expertos: 'Dermatólogos', citas: 'Mis citas', solicitudes: 'Solicitudes', chat: 'Chat', productos: 'Mis productos', progreso: 'Mi progreso', perfil: 'Mi perfil', 'doctor-inicio': 'Panel profesional', 'doctor-citas': 'Citas', 'doctor-pagos': 'Pagos', 'doctor-solicitudes': 'Solicitudes', 'doctor-chat': 'Chat', 'doctor-productos': 'Catálogo', 'doctor-denuncias': 'Denuncias', 'doctor-config': 'Perfil profesional' };
    return titles[this.activeView];
  }
  get chatUnreadCount(): number { return this.chatMessages.filter((message) => message.sender_id !== this.session?.user?.id && !message.read_at).length; }
  get unreadCount(): number { return this.aiRequests.filter((item) => item.status === 'completed' && !item.read_at).length + this.appointmentNotifications.filter((item) => !item.read_at).length + this.adminNotifications.filter((item) => !item.read_at).length + this.pendingDoctorAppointments.length + (this.aiBusy ? 1 : 0) + this.chatUnreadCount; }
  get pendingDoctorAppointments(): AppointmentRow[] { return this.isDoctor ? this.appointments.filter((item) => item.status === 'pendiente') : []; }
  get requestsAlertCount(): number {
    const activeStatuses = this.isDoctor ? ['solicitada'] : ['solicitada', 'aceptada', 'agendada', 'respondida'];
    return this.consultations.filter((item) => activeStatuses.includes(item.status)).length;
  }
  get appointmentsAlertCount(): number {
    const needsAttention = new Set(this.appointments.filter((item) => item.status === 'pendiente').map((item) => item.id));
    for (const notice of this.appointmentNotifications) if (!notice.read_at) needsAttention.add(notice.appointment_id);
    return needsAttention.size;
  }
  get paymentsAlertCount(): number { return this.appointments.filter((item) => item.status === 'pendiente' && item.payment_status === 'pagado').length; }
  badgeLabel(count: number): string { return count > 99 ? '99+' : String(count); }
  get aiConversations(): AiConversation[] {
    const groups = new Map<string, AiRow[]>();
    for (const item of [...this.aiRequests].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))) {
      const id = item.conversation_id || item.id;
      groups.set(id, [...(groups.get(id) ?? []), item]);
    }
    return [...groups.entries()].map(([id, turns]) => ({ id, title: turns[0]?.prompt ?? 'Nueva conversación', updatedAt: turns.at(-1)?.created_at ?? '', turns })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  get selectedAiConversation(): AiConversation | undefined { return this.aiConversations.find((thread) => thread.id === this.selectedAiConversationId); }
  hasUnreadAi(thread: AiConversation): boolean { return thread.turns.some((turn) => turn.status === 'completed' && !turn.read_at); }
  get pendingAiStored(): boolean { return !!this.selectedAiConversation?.turns.some((turn) => turn.prompt === this.aiPendingPrompt); }
  get completedEvents(): number { return this.events.filter((event) => event.completed).length; }
  get compliance(): number { return this.events.length ? Math.round(this.completedEvents / this.events.length * 100) : 0; }
  get upcomingEvents(): EventRow[] { return [...this.events].filter((event) => !event.completed).sort((a, b) => a.due_at.localeCompare(b.due_at)).slice(0, 4); }
  get latestProgress(): ProgressRow | null { return this.progress[0] ?? null; }
  get previousProgress(): ProgressRow | null { return this.progress[1] ?? null; }
  get latestSkinScans(): SkinScanRow[] { return this.skinScans.slice(0, 12); }
  get baselineComparisonScan(): SkinScanRow | null {
    return [...this.skinScans].filter((scan) => scan.scan_kind === this.comparisonKind).at(-1) ?? null;
  }
  get latestComparisonScan(): SkinScanRow | null {
    return this.skinScans.find((scan) => scan.scan_kind === this.comparisonKind) ?? null;
  }
  get scanTargetBox(): { left: number; top: number; width: number; height: number } | null {
    return this.scanFaceBox;
  }
  scanQuality(scan: SkinScanRow): number | null {
    const value = scan.result?.['photo_quality_score'];
    return typeof value === 'number' ? value : null;
  }
  scanHasModelResult(scan: SkinScanRow): boolean {
    const prediction = scan.result?.['hf_prediction'];
    const typePrediction = scan.result?.['type_prediction'];
    return (typeof prediction === 'string' && !!prediction) || (Array.isArray(typePrediction) && typePrediction.length > 0);
  }
  scanSpanishSummary(scan: SkinScanRow): string {
    const value = scan.result?.['gemini_summary'];
    return typeof value === 'string' ? value : '';
  }
  scanScores(scan: SkinScanRow): ScanConfidence[] {
    const value = scan.result?.['hf_confidence_scores'];
    const modelScores = Array.isArray(value) ? value.filter((item): item is ScanConfidence => !!item && typeof item === 'object'
      && typeof (item as ScanConfidence).label === 'string' && typeof (item as ScanConfidence).value === 'number') : [];
    const typeValue = scan.result?.['type_prediction'];
    const typeScores = Array.isArray(typeValue) ? typeValue.filter((item): item is ScanConfidence => !!item && typeof item === 'object'
      && typeof (item as ScanConfidence).label === 'string' && typeof (item as ScanConfidence).value === 'number') : [];
    return [...typeScores, ...modelScores.filter((score) => !typeScores.some((typeScore) => typeScore.label === score.label))].slice(0, 5);
  }
  scanTypeLabel(label: string): string {
    const names: Record<string, string> = {
      dry: 'Seca', 'dry skin': 'Seca', normal: 'Normal', 'normal skin': 'Normal', oily: 'Grasa', 'oily skin': 'Grasa',
      combination: 'Mixta', 'combination skin': 'Mixta',
      curly: 'Rizado', dreadlocks: 'Rastas', kinky: 'Muy rizado', afro: 'Afro / muy rizado', straight: 'Liso', wavy: 'Ondulado',
    };
    return names[label.toLowerCase()] ?? label;
  }
  scanDonutStyle(value: number): string {
    const score = Math.max(0, Math.min(100, value));
    return `conic-gradient(#148b86 ${score}%, #e5eee8 ${score}% 100%)`;
  }
  scanCare(scan: SkinScanRow): ProgressRow | null {
    const createdAt = scan.created_at ? new Date(scan.created_at) : null;
    const scanDay = createdAt && Number.isFinite(createdAt.getTime())
      ? `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}-${String(createdAt.getDate()).padStart(2, '0')}`
      : undefined;
    return scanDay ? this.progress.find((entry) => entry.entry_date === scanDay) ?? null : null;
  }
  scanHeadline(scan: SkinScanRow): string {
    const summary = this.scanSpanishSummary(scan).trim();
    if (summary) return this.scanSummaryHeadline(summary);
    return this.scanHasModelResult(scan) ? 'Resultado experimental guardado' : 'Foto guardada';
  }
  scanSummaryHeadline(summary: string): string {
    const cleaned = summary.replace(/^\s*#+\s*/, '').replace(/^resultado orientativo\s*:?\s*/i, '').trim();
    return (cleaned.split(/\n|(?<=[.!?])\s+/)[0] || 'Resultado orientativo').slice(0, 150);
  }
  get waterPercent(): number { return Math.min(100, Math.round(((this.latestProgress?.water_glasses ?? 0) / 8) * 100)); }
  scorePercent(score: number | null | undefined): number { return Math.max(0, Math.min(100, (score ?? 0) * 20)); }
  get progressStreak(): number {
    const tracked = new Set(this.progress.map((entry) => entry.entry_date));
    const today = new Date(`${this.today}T12:00:00`);
    if (!tracked.has(this.today)) today.setDate(today.getDate() - 1);
    let count = 0;
    while (count < 365) {
      const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      if (!tracked.has(key)) break;
      count += 1; today.setDate(today.getDate() - 1);
    }
    return count;
  }
  get weeklyCare(): Array<{ label: string; date: string; dayNumber: number; tracked: boolean; water: number; sunscreen: boolean; chartValue: number; completion: number }> {
    const days: Array<{ label: string; date: string; dayNumber: number; tracked: boolean; water: number; sunscreen: boolean; chartValue: number; completion: number }> = [];
    const today = new Date(`${this.today}T12:00:00`);
    today.setDate(today.getDate() - 6);
    for (let i = 0; i < 7; i++) {
      const date = new Date(today); date.setDate(today.getDate() + i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const entry = this.progress.find((row) => row.entry_date === key);
      const water = entry?.water_glasses ?? 0;
      const sunscreen = entry?.sunscreen_applied ?? false;
      const completion = entry ? Math.round((Math.min(water, 8) / 8 + Number(sunscreen)) * 50) : 0;
      days.push({ label: date.toLocaleDateString('es', { weekday: 'short' }).replace('.', ''), date: key, dayNumber: date.getDate(), tracked: !!entry, water, sunscreen, completion, chartValue: entry ? Math.max(10, Math.round(Math.min(water, 8) / 8 * 78)) : 10 });
    }
    return days;
  }
  get weeklyCarePercent(): number {
    const days = this.weeklyCare;
    const completedHabitUnits = days.reduce((total, day) => total + Math.min(day.water, 8) / 8 + Number(day.sunscreen), 0);
    return Math.round(completedHabitUnits / 14 * 100);
  }
  get answeredAi(): AiRow[] { return this.aiRequests.filter((item) => item.response).slice(0, 8); }
  get filteredProducts(): ProductRow[] {
    const term = this.productSearch.trim().toLocaleLowerCase('es');
    return this.products.filter((item) => !term || `${item.name} ${item.brand} ${item.category} ${item.notes}`.toLocaleLowerCase('es').includes(term));
  }
  get catalogCharacteristics(): string[] {
    const items = this.productCatalog.filter((item) => this.catalogCategoryFilter === 'Todas' || item.category === this.catalogCategoryFilter);
    return ['Todas', ...new Set(items.flatMap((item) => item.characteristics ?? []))];
  }
  get filteredCatalogProducts(): ProductCatalogRow[] {
    const term = this.productSearch.trim().toLocaleLowerCase('es');
    return this.productCatalog.filter((item) => item.active &&
      (this.catalogCategoryFilter === 'Todas' || item.category === this.catalogCategoryFilter) &&
      (this.catalogCharacteristicFilter === 'Todas' || item.characteristics?.includes(this.catalogCharacteristicFilter)) &&
      (!term || `${item.name} ${item.brand} ${item.category} ${item.characteristics?.join(' ')} ${item.description}`.toLocaleLowerCase('es').includes(term)));
  }
  get appointmentsDueSoon(): AppointmentRow[] {
    const now = Date.now();
    const horizon = now + 24 * 60 * 60 * 1000;
    return this.appointments.filter((item) => item.status === 'confirmada' && item.appointment_date && item.appointment_time &&
      new Date(`${item.appointment_date}T${item.appointment_time}`).getTime() >= now &&
      new Date(`${item.appointment_date}T${item.appointment_time}`).getTime() <= horizon);
  }
  get filteredRoutines(): RoutineRow[] {
    const term = this.routineSearch.trim().toLocaleLowerCase('es');
    return this.routines.filter((item) => (!term || `${item.title} ${item.steps}`.toLocaleLowerCase('es').includes(term)) && (this.routineFrequencyFilter === 'Todas' || item.frequency === this.routineFrequencyFilter || item.daypart === this.routineFrequencyFilter) && (this.routineCategoryFilter === 'Todas' || item.category === this.routineCategoryFilter));
  }
  routineCount(filter: string): number {
    if (filter === 'Todas') return this.routines.length;
    return this.routines.filter((item) => item.frequency === filter || item.daypart === filter).length;
  }
  routineProgress(routine: RoutineRow): number {
    const entries = this.events.filter((event) => event.routine_id === routine.id);
    return entries.length ? Math.round(entries.filter((event) => event.completed).length / entries.length * 100) : 0;
  }
  routineCompletedToday(routine: RoutineRow): boolean {
    return this.events.some((event) => event.routine_id === routine.id && event.completed && new Date(event.due_at).toDateString() === new Date().toDateString());
  }
  get visibleDoctors(): DoctorRow[] { return this.doctors.filter((doctor) => doctor.is_available && (this.doctorSpecialtyFilter === 'Todas' || doctor.specialty === this.doctorSpecialtyFilter)); }
  doctorDisplayName(id: string): string { return this.doctors.find((doctor) => doctor.id === id)?.display_name ?? 'Dermatólogo'; }
  get doctorSpecialties(): string[] { return ['Todas', ...new Set(this.doctors.filter((doctor) => doctor.is_available).map((doctor) => doctor.specialty))]; }
  get selectedDoctor(): DoctorRow | undefined { return this.doctors.find((doctor) => doctor.id === this.bookingDraft.dermatologist_id); }
  get availableAppointmentTimes(): string[] {
    const doctorId = this.bookingDraft.dermatologist_id;
    const date = this.bookingDraft.appointment_date;
    if (!doctorId || !date) return [];
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const hours = this.availability.filter((slot) => slot.user_id === doctorId && slot.weekday === weekday && slot.active);
    const taken = new Set(this.appointments.filter((booking) => booking.dermatologist_id === doctorId && booking.appointment_date === date && ['pendiente', 'confirmada'].includes(booking.status)).map((booking) => booking.appointment_time.slice(0, 5)));
    const result: string[] = [];
    for (const slot of hours) {
      let cursor = new Date(`2000-01-01T${slot.start_time}`);
      const end = new Date(`2000-01-01T${slot.end_time}`);
      while (cursor.getTime() + slot.slot_minutes * 60000 <= end.getTime()) {
        const time = cursor.toTimeString().slice(0, 5);
        if (!taken.has(time)) result.push(time);
        cursor = new Date(cursor.getTime() + slot.slot_minutes * 60000);
      }
    }
    return [...new Set(result)].sort();
  }

  async ngOnInit(): Promise<void> {
    if (!this.session?.access_token) {
      await this.router.navigateByUrl('/home');
      return;
    }
    this.stopRealtime = this.data.subscribeToChanges(
      this.userId,
      (table) => this.scheduleRealtimeRefresh(table),
      (connected) => this.setRealtimeFallback(connected),
    );
    if (Capacitor.isNativePlatform()) {
      this.appStateListener = await App.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) return;
        this.scheduleRealtimeRefresh();
        void this.updatePresence();
      });
    }
    await Promise.all([this.loadAll(), this.syncProfilePhoto()]);
    this.routineReminderPoll = window.setInterval(() => this.checkRoutineReminders(), 60_000);
    this.checkRoutineReminders();
    void this.updatePresence();
    this.presenceHeartbeat = window.setInterval(() => { if (document.visibilityState === 'visible') void this.updatePresence(); }, 60_000);
  }

  ngOnDestroy(): void {
    this.stopRealtime?.();
    void this.appStateListener?.remove();
    if (this.realtimeFallbackPoll) window.clearInterval(this.realtimeFallbackPoll);
    if (this.realtimeRefreshTimer) window.clearTimeout(this.realtimeRefreshTimer);
    if (this.presenceHeartbeat) window.clearInterval(this.presenceHeartbeat);
    if (this.routineReminderPoll) window.clearInterval(this.routineReminderPoll);
    this.stopFaceCamera();
    this.releaseFaceDetector();
    if (this.capturedScanUrl) URL.revokeObjectURL(this.capturedScanUrl);
  }

  private async updatePresence(): Promise<void> {
    const userId = this.session?.user?.id;
    if (!userId) return;
    try { await this.data.update('profiles', userId, { last_seen_at: new Date().toISOString() }); }
    catch { /* Presence works after the chat profile migration is installed. */ }
  }

  private scheduleRealtimeRefresh(table?: string): void {
    if (this.realtimeRefreshTimer) window.clearTimeout(this.realtimeRefreshTimer);
    this.realtimeRefreshTimer = window.setTimeout(() => {
      this.realtimeRefreshTimer = 0;
      if (table === 'consultation_messages') {
        void this.data.listRecent<ChatMessageRow>('consultation_messages', 'created_at.desc', 100).then((messages) => {
          this.chatMessages = messages;
          this.cdr.markForCheck();
        }).catch(() => undefined);
        return;
      }
      if (this.dashboardLoadInProgress) {
        this.realtimeRefreshQueued = true;
        return;
      }
      const viewBeforeRefresh = this.activeView;
      void this.loadAll().finally(() => {
        // A data refresh must never move a dermatologist into the patient area.
        if (this.isDoctor && viewBeforeRefresh.startsWith('doctor-') && !this.activeView.startsWith('doctor-')) {
          this.activeView = viewBeforeRefresh;
          this.cdr.markForCheck();
        }
      });
    }, 300);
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

  private async syncProfilePhoto(): Promise<void> {
    try {
      const photo = await this.data.loadProfilePhoto();
      if (photo) this.avatar = photo;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudo cargar tu foto de perfil.';
    }
  }

  async loadAll(): Promise<void> {
    if (this.dashboardLoadInProgress) {
      this.realtimeRefreshQueued = true;
      return;
    }
    this.dashboardLoadInProgress = true;
    if (!this.dashboardHasLoaded) this.loading = true;
    this.error = '';
    try {
      const [routines, events, products, progress, consultations, aiRequests, doctors, availability, appointments, chatMessages, ownProfiles, appointmentNotifications, adminNotifications, productCatalog, skinScans] = await Promise.all([
        this.isDoctor ? Promise.resolve([] as RoutineRow[]) : this.data.listBy<RoutineRow>('routines', 'user_id', this.userId, 'created_at.desc'),
        this.isDoctor ? Promise.resolve([] as EventRow[]) : this.data.listBy<EventRow>('routine_events', 'user_id', this.userId, 'due_at.asc'),
        this.isDoctor ? Promise.resolve([] as ProductRow[]) : this.data.listBy<ProductRow>('products', 'user_id', this.userId, 'created_at.desc'),
        this.isDoctor ? Promise.resolve([] as ProgressRow[]) : this.data.listBy<ProgressRow>('progress_entries', 'user_id', this.userId, 'entry_date.desc'),
        this.isDoctor ? this.data.listBy<ConsultationRow>('consultations', 'dermatologist_id', this.userId, 'created_at.desc') : this.data.listBy<ConsultationRow>('consultations', 'user_id', this.userId, 'created_at.desc'),
        this.data.listBy<AiRow>('ai_requests', 'user_id', this.userId, 'created_at.desc'),
        (this.isDoctor ? this.data.listBy<DoctorRow>('doctor_profiles', 'id', this.userId) : this.data.list<DoctorRow>('doctor_profiles')).catch(() => []),
        (this.isDoctor ? this.data.listBy<AvailabilityRow>('doctor_availability', 'user_id', this.userId, 'weekday.asc') : this.data.list<AvailabilityRow>('doctor_availability', 'weekday.asc')).catch(() => []),
        this.isDoctor ? this.data.listBy<AppointmentRow>('appointments', 'dermatologist_id', this.userId, 'appointment_date.asc').catch(() => []) : this.data.listBy<AppointmentRow>('appointments', 'user_id', this.userId, 'appointment_date.asc').catch(() => []),
        this.data.listRecent<ChatMessageRow>('consultation_messages', 'created_at.desc', 100).catch(() => []),
        this.data.listBy<ProfileRow>('profiles', 'id', this.userId).catch(() => []),
        this.data.listBy<AppointmentNotification>('appointment_notifications', 'user_id', this.userId, 'created_at.desc').catch(() => []),
        this.data.listBy<AdminNotification>('admin_notifications', 'user_id', this.userId, 'created_at.desc').catch(() => []),
        this.isDoctor ? Promise.resolve([] as ProductCatalogRow[]) : this.data.list<ProductCatalogRow>('product_catalog', 'name.asc').catch(() => []),
        this.isDoctor ? Promise.resolve([] as SkinScanRow[]) : this.data.listBy<SkinScanRow>('skin_scans', 'user_id', this.userId, 'created_at.desc').catch((error) => {
          this.scanStorageError = error instanceof Error ? error.message : 'No se pudo leer el historial de fotos.';
          return [];
        }),
      ]);
      this.routines = await Promise.all(routines.map(async (row) => ({ ...row, imageUrl: row.image_path ? await this.trySignPhoto(row.image_path) : undefined })));
      this.events = events;
      this.checkRoutineReminders();
      this.products = await Promise.all(products.map(async (row) => ({ ...row, usage_instructions: row.usage_instructions ?? '', warnings: row.warnings ?? '', photoUrl: (row.photo_path ? await this.trySignPhoto(row.photo_path) : undefined) ?? row.catalog_image_url ?? undefined })));
      this.productCatalog = productCatalog;
      this.progress = await Promise.all(progress.map(async (row) => ({ ...row, photoUrl: row.photo_path ? await this.trySignPhoto(row.photo_path) : undefined })));
      this.skinScans = await Promise.all(skinScans.map(async (row) => ({ ...row, photoUrl: row.photo_path ? await this.trySignPhoto(row.photo_path) : undefined })));
      this.scanStorageError = '';
      this.consultations = consultations;
      const staleRequests = aiRequests.filter((row) => row.status === 'pending' && row.created_at && Date.now() - new Date(row.created_at).getTime() > 120_000);
      const staleUpdates = await Promise.allSettled(staleRequests.map((row) => this.data.update<AiRow>('ai_requests', row.id, { status: 'failed' })));
      const failedIds = new Set(staleUpdates.flatMap((result, index) => result.status === 'fulfilled' ? [staleRequests[index].id] : []));
      this.aiRequests = aiRequests.map((row) => failedIds.has(row.id) ? { ...row, status: 'failed' } : row);
      this.chatMessages = chatMessages;
      this.appointmentNotifications = appointmentNotifications;
      this.adminNotifications = adminNotifications;
      const ownProfile = ownProfiles[0];
      if (ownProfile) {
        this.displayName = ownProfile.full_name || this.email.split('@')[0] || 'Mi perfil';
        this.profileDraft = { full_name: this.displayName, age: ownProfile.age };
      }
      if (!this.selectedAiConversationId && !this.aiStartedNew) this.selectedAiConversationId = this.aiConversations[0]?.id ?? null;
      this.doctors = await Promise.all(doctors.map(async (row) => ({ ...row, avatarUrl: row.avatar_path ? await this.trySignPhoto(row.avatar_path) : undefined })));
      this.availability = availability;
      this.appointments = appointments;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'No se pudieron cargar tus datos.';
    } finally {
      this.dashboardLoadInProgress = false;
      this.dashboardHasLoaded = true;
      this.loading = false;
      this.cdr.markForCheck();
      if (this.realtimeRefreshQueued) {
        this.realtimeRefreshQueued = false;
        this.scheduleRealtimeRefresh();
      }
    }
  }

  private async trySignPhoto(path: string): Promise<string | undefined> {
    try { return await this.data.signedPhoto(path); } catch { return undefined; }
  }

  hideUnavailableProductImage(event: Event): void {
    const image = event.target as HTMLImageElement;
    image.hidden = true;
    image.parentElement?.classList.add('image-unavailable');
  }

  navigate(view: DashboardView): void {
    if (this.isDoctor && !view.startsWith('doctor-') && view !== 'perfil') return;
    if (!this.isDoctor && view.startsWith('doctor-')) return;
    if (view !== 'analisis-visual') {
      this.stopFaceCamera();
      this.releaseFaceDetector();
    }
    this.activeView = view;
    this.menuOpen = false;
    this.notificationOpen = false;
    this.notice = '';
    if (view === 'citas' || view === 'doctor-citas' || view === 'doctor-pagos') void this.markAppointmentAlertsRead();
    if (view === 'perfil') this.profileOpen = true;
    requestAnimationFrame(() => {
      const content = document.querySelector('.dashboard-content') as (HTMLElement & { scrollToTop?: (duration?: number) => Promise<void> }) | null;
      if (content?.scrollToTop) void content.scrollToTop(280);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  private async markAppointmentAlertsRead(): Promise<void> {
    const unread = this.appointmentNotifications.filter((item) => !item.read_at);
    if (!unread.length) return;
    const readAt = new Date().toISOString();
    try {
      await this.data.rpc('mark_my_appointment_notifications_read', {});
      this.appointmentNotifications = this.appointmentNotifications.map((item) => item.read_at ? item : { ...item, read_at: readAt });
      this.cdr.markForCheck();
    } catch { /* Keep the unread badge if Supabase could not mark the notifications. */ }
  }
  openAdminReviews(): void { void this.router.navigate(['/revision-sanciones']); }
  scrollToProgressForm(): void { document.getElementById('progress-record-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  openDoctorSettings(): void {
    this.profileOpen = false;
    this.navigate('doctor-config');
  }

  toggleNotifications(): void {
    this.notificationOpen = !this.notificationOpen;
    if (this.notificationOpen) void this.markNotificationsRead();
  }

  private async markNotificationsRead(): Promise<void> {
    const unread = this.aiRequests.filter((item) => item.status === 'completed' && !item.read_at);
    const appointmentUnread = this.appointmentNotifications.filter((item) => !item.read_at);
    const adminUnread = this.adminNotifications.filter((item) => !item.read_at);
    if (!unread.length && !appointmentUnread.length && !adminUnread.length) return;
    const now = new Date().toISOString();
    try {
      await Promise.all([
        ...unread.map((item) => this.data.update<AiRow>('ai_requests', item.id, { read_at: now })),
        ...(appointmentUnread.length ? [this.data.rpc('mark_my_appointment_notifications_read', {})] : []),
        ...(adminUnread.length ? [this.data.rpc('mark_my_admin_notifications_read', {})] : []),
      ]);
      this.aiRequests = this.aiRequests.map((item) => item.read_at ? item : { ...item, read_at: now });
      this.appointmentNotifications = this.appointmentNotifications.map((item) => item.read_at ? item : { ...item, read_at: now });
      this.adminNotifications = this.adminNotifications.map((item) => item.read_at ? item : { ...item, read_at: now });
    } catch { /* The answer is still available in the IA section. */ }
  }
  appointmentNotificationTitle(item: AppointmentNotification): string {
    const titles: Record<AppointmentNotification['event_type'], string> = { confirmada: 'Cita aceptada', rechazada: 'Cita rechazada', reprogramada: 'Cita reprogramada', cancelada: 'Cita cancelada' };
    return titles[item.event_type] ?? 'Actualización de cita';
  }
  appointmentNotificationText(item: AppointmentNotification): string {
    const appointment = this.appointments.find((row) => row.id === item.appointment_id);
    if (!appointment) return item.event_type === 'rechazada' ? `El dermatólogo rechazó tu solicitud.${item.rejection_note ? ` Motivo: ${item.rejection_note}` : ''}` : 'Tu cita tuvo una actualización.';
    const date = new Date(`${appointment.appointment_date}T12:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' });
    const detail = `${this.doctors.find((doctor) => doctor.id === appointment.dermatologist_id)?.display_name ?? 'Tu dermatólogo'} · ${date}, ${appointment.appointment_time.slice(0, 5)}`;
    return item.event_type === 'rechazada' && item.rejection_note ? `${detail} · Motivo: ${item.rejection_note}` : `${detail} · ${item.event_type === 'cancelada' ? 'cancelada' : item.event_type === 'reprogramada' ? 'horario actualizado' : item.event_type === 'confirmada' ? 'aceptada' : 'actualizada'}`;
  }

  async saveRoutine(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.routineDraft.title.trim()) return;
    await this.mutate(async () => {
      const image_path = this.routinePhoto ? await this.data.uploadPhoto(this.routinePhoto) : undefined;
      const values = { ...this.routineDraft, title: this.routineDraft.title.trim(), reminder_time: this.routineDraft.reminder_time || null, ...(image_path ? { image_path } : {}) };
      if (this.editingRoutine) await this.data.update('routines', this.editingRoutine, values);
      else await this.data.create('routines', { ...values, image_path: image_path ?? null, user_id: this.userId });
      this.routineDraft = { title: '', category: 'piel', steps: '', frequency: 'Diaria', daypart: 'Ambas', reminder_time: '', reminder_weekday: 1 };
      this.routinePhoto = null;
      this.editingRoutine = null;
      this.routineModalOpen = false;
      await this.loadAll();
      this.notice = 'Rutina guardada.';
    });
  }
  async enableRoutineNotifications(): Promise<void> {
    if (typeof Notification === 'undefined') {
      this.routineReminderPermission = 'unsupported';
      return;
    }
    this.routineReminderPermission = await Notification.requestPermission();
    if (this.routineReminderPermission === 'granted') this.checkRoutineReminders();
  }
  private checkRoutineReminders(): void {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !this.routines.length) return;
    const now = new Date();
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentMinute = now.getHours() * 60 + now.getMinutes();
    for (const routine of this.routines) {
      const reminderDayMatches = routine.frequency === 'Diaria' || routine.reminder_weekday === now.getDay();
      const [reminderHour, reminderMinute] = (routine.reminder_time ?? '').slice(0, 5).split(':').map(Number);
      const scheduledMinute = reminderHour * 60 + reminderMinute;
      const reminderIsDue = Number.isFinite(scheduledMinute) && currentMinute >= scheduledMinute && currentMinute - scheduledMinute <= 60;
      if (!routine.reminder_time || !reminderDayMatches || !reminderIsDue || this.routineCompletedToday(routine)) continue;
      const sentKey = `mytexture-routine-reminder-${this.userId}-${routine.id}-${dateKey}`;
      if (this.sentRoutineReminderKeys.has(sentKey)) continue;
      const reminder = new Notification(`Hora de ${routine.title}`, {
        body: `${routine.daypart || 'Tu momento de cuidado'} · Abre MyTexture para registrar tu rutina.`,
        icon: '/assets/icon/favicon.png',
        tag: sentKey,
      });
      this.sentRoutineReminderKeys.add(sentKey);
      reminder.onclick = () => {
        window.focus();
        this.activeView = 'rutinas';
        this.cdr.markForCheck();
        reminder.close();
      };
    }
  }
  onRoutineFile(event: Event): void { this.routinePhoto = (event.target as HTMLInputElement).files?.[0] ?? null; }
  editRoutine(row: RoutineRow): void { this.editingRoutine = row.id; this.routineDraft = { title: row.title, category: row.category, steps: row.steps, frequency: row.frequency, daypart: row.daypart ?? 'Ambas', reminder_time: row.reminder_time?.slice(0, 5) ?? '', reminder_weekday: row.reminder_weekday ?? 1 }; this.routineModalOpen = true; }
  openNewRoutine(): void { this.cancelRoutineEdit(); this.routineModalOpen = true; }
  cancelRoutineEdit(): void { this.editingRoutine = null; this.routinePhoto = null; this.routineDraft = { title: '', category: 'piel', steps: '', frequency: 'Diaria', daypart: 'Ambas', reminder_time: '', reminder_weekday: 1 }; }
  closeRoutineModal(): void { this.routineModalOpen = false; this.cancelRoutineEdit(); }
  async deleteRoutine(row: RoutineRow): Promise<void> {
    this.routinePendingDelete = row;
  }
  closeRoutineDeleteAlert(): void { if (!this.busy) this.routinePendingDelete = null; }
  async confirmRoutineDelete(): Promise<void> {
    const row = this.routinePendingDelete;
    if (!row) return;
    await this.mutate(async () => {
      const linkedEvents = this.events.filter((event) => event.routine_id === row.id);
      await Promise.all(linkedEvents.map((event) => this.data.remove('routine_events', event.id)));
      await this.data.remove('routines', row.id);
      this.routinePendingDelete = null;
      await this.loadAll();
      this.notice = `Eliminaste “${row.title}” y sus registros asociados.`;
    });
  }
  async logRoutineCompletion(routine: RoutineRow): Promise<void> {
    const doneToday = this.routineCompletedToday(routine);
    if (doneToday) { this.notice = `“${routine.title}” ya está registrada para hoy.`; return; }
    await this.mutate(async () => {
      await this.data.create('routine_events', { user_id: this.userId, routine_id: routine.id, title: routine.title, due_at: new Date().toISOString(), completed: true });
      await this.loadAll();
      this.notice = `¡Buen trabajo! Registraste “${routine.title}” para hoy.`;
    });
  }
  async undoRoutineCompletion(routine: RoutineRow): Promise<void> {
    const today = this.events.find((event) => event.routine_id === routine.id && event.completed && new Date(event.due_at).toDateString() === new Date().toDateString());
    if (!today) return;
    await this.mutate(async () => {
      await this.data.remove('routine_events', today.id);
      await this.loadAll();
      this.notice = `Quitaste el registro de hoy de “${routine.title}”.`;
    });
  }

  async saveEvent(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.eventDraft.title.trim() || !this.eventDraft.due_at) return;
    await this.mutate(async () => {
      await this.data.create('routine_events', { title: this.eventDraft.title.trim(), due_at: new Date(this.eventDraft.due_at).toISOString(), routine_id: this.eventDraft.routine_id || null, user_id: this.userId });
      this.eventDraft = { title: '', due_at: '', routine_id: '' };
      await this.loadAll();
      this.notice = 'Recordatorio añadido al calendario.';
    });
  }
  async toggleEvent(row: EventRow): Promise<void> { await this.mutate(async () => { await this.data.update('routine_events', row.id, { completed: !row.completed }); await this.loadAll(); }); }
  async deleteEvent(row: EventRow): Promise<void> { await this.remove('routine_events', row.id); }

  onProductFile(event: Event): void { this.productPhoto = (event.target as HTMLInputElement).files?.[0] ?? null; }
  openProductModal(): void { this.editingProduct = null; this.productDraft = { name: '', brand: '', category: 'piel', notes: '', usage_instructions: '', warnings: '', ai_recommended: false }; this.productPhoto = null; this.productModalOpen = true; }
  closeProductModal(): void { if (!this.busy) { this.productModalOpen = false; this.editingProduct = null; this.productPhoto = null; } }
  async saveProduct(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.productDraft.name.trim()) return;
    await this.mutate(async () => {
      let photo_path: string | undefined;
      if (this.productPhoto) photo_path = await this.data.uploadPhoto(this.productPhoto);
      const values = { ...this.productDraft, name: this.productDraft.name.trim(), ...(photo_path ? { photo_path } : {}) };
      let saved: ProductRow;
      if (this.editingProduct) {
        const previous = this.products.find((row) => row.id === this.editingProduct);
        const response = await this.data.update<ProductRow>('products', this.editingProduct, values);
        saved = { ...(previous ?? { id: this.editingProduct }), ...(response[0] ?? values), photo_path: photo_path ?? previous?.photo_path ?? null, photoUrl: photo_path ? undefined : previous?.photoUrl } as ProductRow;
        this.products = this.products.map((row) => row.id === saved.id ? saved : row);
      } else {
        const response = await this.data.create<ProductRow>('products', { ...values, user_id: this.userId });
        saved = response[0];
        this.products = [saved, ...this.products];
      }
      if (photo_path) {
        void this.data.signedPhoto(photo_path).then((photoUrl) => {
          this.products = this.products.map((row) => row.id === saved.id ? { ...row, photoUrl } : row);
        }).catch(() => undefined);
      }
      this.productDraft = { name: '', brand: '', category: 'piel', notes: '', usage_instructions: '', warnings: '', ai_recommended: false };
      this.productPhoto = null;
      this.editingProduct = null;
      this.productModalOpen = false;
      this.notice = 'Producto guardado en tu colección.';
    });
  }
  editProduct(row: ProductRow): void { this.editingProduct = row.id; this.productDraft = { name: row.name, brand: row.brand, category: row.category, notes: row.notes, usage_instructions: row.usage_instructions ?? '', warnings: row.warnings ?? '', ai_recommended: row.ai_recommended }; this.productPhoto = null; this.productModalOpen = true; }
  viewProduct(row: ProductRow): void { this.viewingProduct = row; }
  saveCatalogProduct(row: ProductCatalogRow): Promise<void> {
    return this.mutate(async () => {
      const existing = this.products.find((item) => item.name.toLocaleLowerCase('es') === row.name.toLocaleLowerCase('es') && item.brand.toLocaleLowerCase('es') === row.brand.toLocaleLowerCase('es'));
      if (existing) {
        if (!existing.photo_path && !existing.catalog_image_url && row.image_url) {
          await this.data.update<ProductRow>('products', existing.id, {
            category: row.category,
            notes: existing.notes || row.description,
            usage_instructions: existing.usage_instructions || row.usage_instructions,
            warnings: existing.warnings || row.warnings,
            catalog_image_url: row.image_url,
          });
          const updated = { ...existing, category: row.category, notes: existing.notes || row.description, usage_instructions: existing.usage_instructions || row.usage_instructions, warnings: existing.warnings || row.warnings, catalog_image_url: row.image_url, photoUrl: row.image_url };
          this.products = this.products.map((item) => item.id === existing.id ? updated : item);
          this.notice = 'El producto ya estaba guardado; añadimos sus datos y la imagen del catálogo.';
        } else this.notice = 'Ese producto ya está en tu colección.';
        this.viewingCatalogProduct = null; this.productMode = 'collection'; return;
      }
      const created = await this.data.create<ProductRow>('products', {
        user_id: this.userId, name: row.name, brand: row.brand, category: row.category,
        notes: row.description, usage_instructions: row.usage_instructions, warnings: row.warnings,
        photo_path: null, catalog_image_url: row.image_url, ai_recommended: false,
      });
      this.products = [...created.map((product) => ({ ...product, photoUrl: row.image_url ?? undefined })), ...this.products];
      this.viewingCatalogProduct = null;
      this.productMode = 'collection';
      this.productSearch = '';
      this.notice = 'Producto agregado a tu colección. Puedes editarlo y añadir una foto.';
    });
  }
  isCatalogProductSaved(row: ProductCatalogRow): boolean {
    return this.products.some((item) => item.name.toLocaleLowerCase('es') === row.name.toLocaleLowerCase('es') && item.brand.toLocaleLowerCase('es') === row.brand.toLocaleLowerCase('es'));
  }
  editViewedProduct(): void { const row = this.viewingProduct; if (row) { this.viewingProduct = null; this.editProduct(row); } }
  async onViewingProductPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const product = this.viewingProduct;
    if (!file || !product || this.savingProductPhoto) return;
    this.savingProductPhoto = true; this.error = ''; this.notice = '';
    let uploadedPath: string | null = null;
    try {
      uploadedPath = await this.data.uploadPhoto(file);
      await this.data.update<ProductRow>('products', product.id, { photo_path: uploadedPath });
      const photoUrl = await this.data.signedPhoto(uploadedPath).catch(() => undefined);
      const updated: ProductRow = { ...product, photo_path: uploadedPath, photoUrl };
      this.products = this.products.map((item) => item.id === product.id ? updated : item);
      this.viewingProduct = updated;
      if (product.photo_path && product.photo_path !== uploadedPath) void this.data.deleteUploadedPhoto(product.photo_path).catch(() => undefined);
      this.notice = 'La imagen quedó guardada en tu producto.';
    } catch (error) {
      if (uploadedPath) void this.data.deleteUploadedPhoto(uploadedPath).catch(() => undefined);
      this.error = error instanceof Error ? error.message : 'No se pudo actualizar la imagen del producto.';
    } finally { input.value = ''; this.savingProductPhoto = false; this.cdr.markForCheck(); }
  }

  async exportProgressPdf(): Promise<void> {
    const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return entities[character] ?? character;
    });
    const dateLabel = (value: string): string => new Date(`${value}T12:00:00`).toLocaleDateString('es-DO', { day: '2-digit', month: 'long', year: 'numeric' });
    const generatedAt = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
    const rows = this.progress.map((entry) => `<tr><td>${escape(dateLabel(entry.entry_date))}</td><td>${escape(entry.skin_score ?? '—')}/5</td><td>${escape(entry.hair_score ?? '—')}/5</td><td>${escape(entry.water_glasses ?? 0)} de 8 vasos</td><td>${entry.sunscreen_applied ? 'Registrado' : 'No registrado'}</td><td>${escape(entry.skin_notes || '—')}</td><td>${escape(entry.hair_notes || '—')}</td></tr>`).join('');
    const weekRows = this.weeklyCare.map((day) => `<tr><td>${escape(day.label)} ${escape(day.dayNumber)} · ${escape(dateLabel(day.date))}</td><td>${day.tracked ? 'Sí' : 'No'}</td><td>${escape(day.water)} de 8</td><td>${day.sunscreen ? 'Sí' : 'No'}</td></tr>`).join('');
    const reportHtml = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Progreso MyTexture · ${escape(this.displayName)}</title><style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{color:#233e46;font:10pt Arial,sans-serif;margin:0}header{display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #1688a3;padding:0 0 14px;margin-bottom:22px}header img{width:190px;max-height:60px;object-fit:contain;object-position:left center}header div{text-align:right;color:#61777b;font-size:9pt}h1{font:26pt Georgia,serif;margin:0 0 5px}h2{font:17pt Georgia,serif;margin:24px 0 10px;color:#1d6f7f}.subtitle{color:#708184;margin:0 0 18px}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.summary article{padding:11px;border:1px solid #dfe9e5;border-radius:9px;background:#f5faf8}.summary small{display:block;color:#6b8282;font-size:8pt}.summary strong{display:block;margin-top:5px;font:17pt Georgia,serif}table{width:100%;border-collapse:collapse;margin:10px 0 20px;table-layout:fixed}th,td{border:1px solid #dfe7e3;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere;font-size:8pt;line-height:1.4}th{background:#eaf5f4;color:#315f67}footer{margin-top:28px;padding-top:10px;border-top:1px solid #dce6e1;color:#82908e;font-size:8pt}.note{padding:10px;border-radius:7px;background:#f6f3ed;color:#6e7470;font-size:8pt}@media print{header{break-inside:avoid}tr{break-inside:avoid}h2{break-after:avoid}}</style></head><body><header><img src="${window.location.origin}/assets/mytexture-logo-full.webp" alt="MyTexture"><div>Informe de progreso personal<br>Generado el ${escape(generatedAt)}</div></header><h1>Mi progreso</h1><p class="subtitle">Informe personal de seguimiento de piel, cabello y hábitos diarios para ${escape(this.displayName)}.</p><section class="summary"><article><small>Registros guardados</small><strong>${this.progress.length}</strong></article><article><small>Racha actual</small><strong>${this.progressStreak} días</strong></article><article><small>Agua del registro más reciente</small><strong>${escape(this.latestProgress?.water_glasses ?? 0)}/8 vasos</strong></article><article><small>Semana completada</small><strong>${this.weeklyCarePercent}%</strong></article></section><h2>Evolución reciente</h2><p>Piel: <b>${escape(this.latestProgress?.skin_score ?? '—')}/5</b>${this.previousProgress ? ` · Cambio desde el registro anterior: ${escape((this.latestProgress?.skin_score ?? 0) - (this.previousProgress.skin_score ?? 0))}` : ''}<br>Cabello: <b>${escape(this.latestProgress?.hair_score ?? '—')}/5</b>${this.previousProgress ? ` · Cambio desde el registro anterior: ${escape((this.latestProgress?.hair_score ?? 0) - (this.previousProgress.hair_score ?? 0))}` : ''}</p><h2>Hábitos de esta semana</h2><table><thead><tr><th>Día</th><th>Registro</th><th>Agua</th><th>Protección solar</th></tr></thead><tbody>${weekRows || '<tr><td colspan="4">Sin datos de esta semana.</td></tr>'}</tbody></table><h2>Historial completo</h2><table><thead><tr><th>Fecha</th><th>Piel</th><th>Cabello</th><th>Agua</th><th>Protección solar</th><th>Nota de piel</th><th>Nota de cabello</th></tr></thead><tbody>${rows || '<tr><td colspan="7">Todavía no hay registros guardados.</td></tr>'}</tbody></table><p class="note">Este informe resume los datos que registraste en MyTexture. El consumo de agua y el uso de protector solar se muestran como hábitos declarados por ti; no constituyen una evaluación médica.</p><footer>MyTexture · Informe privado generado desde tu cuenta · ${escape(generatedAt)}</footer></body></html>`;
    this.error = '';
    try { await Printer.printHtml({ name: 'Progreso MyTexture', html: reportHtml }); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo abrir la impresión del informe.'; }
    finally { this.cdr.markForCheck(); }
  }
  deleteProduct(row: ProductRow): void { this.productPendingDelete = row; }
  closeProductDeleteAlert(): void { if (!this.busy) this.productPendingDelete = null; }
  async confirmProductDelete(): Promise<void> {
    const row = this.productPendingDelete;
    if (!row) return;
    await this.mutate(async () => {
      await this.data.remove('products', row.id);
      this.products = this.products.filter((product) => product.id !== row.id);
      this.productPendingDelete = null;
      this.viewingProduct = null;
      this.notice = 'Producto eliminado de tu colección.';
    });
  }

  onProgressFile(event: Event): void { this.progressPhoto = (event.target as HTMLInputElement).files?.[0] ?? null; }
  async saveProgress(event: Event): Promise<void> {
    event.preventDefault();
    await this.mutate(async () => {
      const photo_path = this.progressPhoto ? await this.data.uploadPhoto(this.progressPhoto) : undefined;
      const values = { ...this.progressDraft, skin_score: Number(this.progressDraft.skin_score), hair_score: Number(this.progressDraft.hair_score), ...(photo_path ? { photo_path } : {}) };
      if (this.editingProgress) await this.data.update('progress_entries', this.editingProgress, values);
      else await this.data.create('progress_entries', { ...values, photo_path: photo_path ?? null, user_id: this.userId });
      this.progressDraft = { skin_notes: '', hair_notes: '', skin_score: 3, hair_score: 3, entry_date: this.today, water_glasses: 0, sunscreen_applied: false };
      this.progressPhoto = null;
      this.editingProgress = null;
      await this.loadAll();
      this.notice = 'Tu registro de progreso fue guardado.';
    });
  }
  editProgress(row: ProgressRow): void {
    this.editingProgress = row.id;
    this.progressDraft = { skin_notes: row.skin_notes, hair_notes: row.hair_notes, skin_score: row.skin_score ?? 3, hair_score: row.hair_score ?? 3, entry_date: row.entry_date, water_glasses: row.water_glasses ?? 0, sunscreen_applied: row.sunscreen_applied ?? false };
    requestAnimationFrame(() => document.getElementById('progress-record-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  cancelProgressEdit(): void { this.editingProgress = null; this.progressDraft = { skin_notes: '', hair_notes: '', skin_score: 3, hair_score: 3, entry_date: this.today, water_glasses: 0, sunscreen_applied: false }; this.progressPhoto = null; }
  deleteProgress(row: ProgressRow): void { this.progressPendingDelete = row; }
  closeProgressDeleteAlert(): void { if (!this.busy) this.progressPendingDelete = null; }
  async confirmProgressDelete(): Promise<void> {
    const row = this.progressPendingDelete;
    if (!row) return;
    await this.mutate(async () => {
      await this.data.remove('progress_entries', row.id);
      this.progress = this.progress.filter((entry) => entry.id !== row.id);
      this.progressPendingDelete = null;
      this.notice = 'Registro de progreso eliminado.';
    });
  }

  async startFaceCamera(): Promise<void> {
    this.faceCameraError = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      this.faceCameraError = 'Este navegador no permite abrir la cámara. Prueba en HTTPS o en el navegador del dispositivo.';
      return;
    }
    this.faceCameraBusy = true;
    try {
      const { FaceDetector: FaceDetectorTask, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const wasm = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
      this.faceDetector ??= await FaceDetectorTask.createFromOptions(wasm, {
        baseOptions: { modelAssetPath: '/assets/mediapipe/blaze_face_short_range.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.6,
      });
      this.faceCameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      this.faceCameraOpen = true;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const video = this.faceVideo?.nativeElement;
      if (!video) throw new Error('No se pudo preparar la vista de cámara.');
      video.srcObject = this.faceCameraStream;
      await video.play();
      this.faceDetectorStatus = 'Detector listo en este dispositivo';
      this.detectFaceLoop();
    } catch (error) {
      this.stopFaceCamera();
      this.faceCameraError = error instanceof Error ? error.message : 'No se pudo iniciar la cámara o el detector facial.';
      if (this.faceCameraError.toLowerCase().includes('permission') || this.faceCameraError.toLowerCase().includes('denied')) {
        this.faceCameraError = 'Permite el acceso a la cámara en los ajustes del navegador y vuelve a intentarlo.';
      }
    } finally {
      this.faceCameraBusy = false;
    }
  }

  private detectFaceLoop(): void {
    if (!this.faceCameraOpen || !this.faceDetector) return;
    this.faceDetectionFrame = requestAnimationFrame((time) => {
      if (time - this.lastFaceDetection >= 160) {
        this.lastFaceDetection = time;
        const video = this.faceVideo?.nativeElement;
        if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
          try {
            const detection = this.faceDetector?.detectForVideo(video, time).detections[0]?.boundingBox;
            this.faceDetected = !!detection;
            this.scanFaceBox = detection ? {
              left: ((video.videoWidth - detection.originX - detection.width) / video.videoWidth) * 100,
              top: (detection.originY / video.videoHeight) * 100,
              width: (detection.width / video.videoWidth) * 100,
              height: (detection.height / video.videoHeight) * 100,
            } : null;
            this.cdr.markForCheck();
          } catch {
            this.faceCameraError = 'El detector perdió la imagen. Cierra y vuelve a iniciar la cámara.';
            this.cdr.markForCheck();
          }
        }
      }
      this.detectFaceLoop();
    });
  }

  stopFaceCamera(): void {
    if (this.faceDetectionFrame) cancelAnimationFrame(this.faceDetectionFrame);
    this.faceDetectionFrame = 0;
    this.faceCameraStream?.getTracks().forEach((track) => track.stop());
    this.faceCameraStream = null;
    if (this.faceVideo?.nativeElement) this.faceVideo.nativeElement.srcObject = null;
    this.faceCameraOpen = false;
    this.faceDetected = false;
    this.scanFaceBox = null;
  }

  private releaseFaceDetector(): void {
    this.faceDetector?.close();
    this.faceDetector = null;
    this.faceDetectorStatus = 'Detector sin iniciar';
  }

  captureFacePhoto(): void {
    const video = this.faceVideo?.nativeElement;
    if (!video) return;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) {
      this.faceCameraError = 'La cámara todavía está preparando la imagen. Espera un momento y vuelve a tomar la foto.';
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) { this.faceCameraError = 'No se pudo preparar la foto. Inténtalo otra vez.'; return; }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const score = this.estimatePhotoQuality(canvas);
    canvas.toBlob((blob) => {
      if (!blob) { this.faceCameraError = 'No se pudo guardar la captura. Inténtalo otra vez.'; return; }
      if (this.capturedScanUrl) URL.revokeObjectURL(this.capturedScanUrl);
      this.capturedScan = new File([blob], `mytexture-${this.scanKind}-${Date.now()}.jpg`, { type: 'image/jpeg' });
      this.capturedScanUrl = URL.createObjectURL(this.capturedScan);
      this.capturedScanQuality = score;
      this.resetScanAnalysis();
      this.scanConsent = false;
      this.scanAiConsent = false;
      this.faceCameraError = '';
      this.cdr.markForCheck();
    }, 'image/jpeg', 0.9);
  }

  private estimatePhotoQuality(canvas: HTMLCanvasElement): { score: number; label: string } {
    const sample = document.createElement('canvas');
    sample.width = 128;
    sample.height = 96;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });
    if (!sampleContext || !canvas.width || !canvas.height) return { score: 0, label: 'No se pudo evaluar' };
    sampleContext.drawImage(canvas, 0, 0, sample.width, sample.height);
    const { data } = sampleContext.getImageData(0, 0, sample.width, sample.height);
    const gray = new Float32Array(sample.width * sample.height);
    let brightness = 0;
    for (let i = 0, pixel = 0; i < data.length; i += 4, pixel++) {
      const value = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      gray[pixel] = value;
      brightness += value;
    }
    brightness /= gray.length;
    let edgeVariance = 0;
    let count = 0;
    for (let y = 1; y < sample.height - 1; y++) for (let x = 1; x < sample.width - 1; x++) {
      const i = y * sample.width + x;
      const laplacian = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - sample.width] - gray[i + sample.width];
      edgeVariance += laplacian * laplacian;
      count++;
    }
    const sharpness = Math.min(100, Math.max(0, ((edgeVariance / Math.max(1, count)) - 18) / 180 * 100));
    const lighting = Math.max(0, 100 - Math.abs(brightness - 128) * 0.9);
    const resolution = Math.min(100, Math.min(canvas.width, canvas.height) / 4);
    const score = Math.round(Math.max(0, Math.min(100, sharpness * 0.5 + lighting * 0.3 + resolution * 0.2)));
    return { score, label: score >= 75 ? 'Buena para comparar' : score >= 50 ? 'Aceptable; puedes repetirla' : 'Prueba con más luz y estabilidad' };
  }

  async saveFacePhoto(): Promise<void> {
    if (!this.capturedScan || !this.scanConsent) return;
    if (this.savedCurrentScanId) return;
    this.scanSaving = true;
    this.faceCameraError = '';
    let photoPath = '';
    let recordCreated = false;
    try {
      photoPath = await this.data.uploadPhoto(this.capturedScan);
      const rows = await this.data.create<SkinScanRow>('skin_scans', {
        user_id: this.userId,
        scan_kind: this.scanKind,
        photo_path: photoPath,
        face_detected: true,
        analysis_status: this.scanPrediction || this.scanTypePrediction.length || this.scanGeminiSummary ? 'completado' : this.scanAnalysisAttempted ? 'fallido' : 'pendiente_api',
        result: {
          photo_quality_score: this.capturedScanQuality?.score ?? null,
          score_type: 'calidad_tecnica_de_foto',
          hf_prediction: this.scanPrediction || null,
          hf_confidence_scores: this.scanPredictionScores,
          type_prediction: this.scanTypePrediction,
          analysis_model: this.scanKind === 'piel' ? 'Pro-Coder/skin_ai' : 'Gemini Vision',
          gemini_summary: this.scanGeminiTurns.find((turn) => turn.role === 'assistant')?.text ?? null,
          gemini_conversation: this.scanGeminiTurns,
        },
      });
      const saved = rows[0];
      if (!saved?.id) throw new Error('Supabase recibió la foto, pero no devolvió el registro. Comprueba la tabla skin_scans y sus políticas RLS.');
      recordCreated = true;
      this.savedCurrentScanId = saved.id;
      this.scanStorageError = '';
      const photoUrl = await this.trySignPhoto(photoPath).catch(() => undefined);
      this.skinScans = [{ ...saved, photoUrl }, ...this.skinScans];
      this.capturedScan = null;
      if (this.capturedScanUrl) URL.revokeObjectURL(this.capturedScanUrl);
      this.capturedScanUrl = '';
      this.scanConsent = false;
      this.notice = this.scanPrediction || this.scanTypePrediction.length || this.scanGeminiSummary
        ? 'Foto privada y análisis orientativo guardados en tu seguimiento.'
        : this.scanAnalysisAttempted
          ? 'Foto privada guardada. El intento de análisis no terminó correctamente.'
          : 'Foto privada guardada en tu seguimiento.';
    } catch (error) {
      if (photoPath && !recordCreated) await this.data.deleteUploadedPhoto(photoPath).catch(() => undefined);
      this.faceCameraError = error instanceof Error ? error.message : 'No se pudo guardar la foto privada.';
    } finally {
      this.scanSaving = false;
      this.cdr.markForCheck();
    }
  }

  discardCapturedScan(): void {
    if (this.scanAnalysisBusy || this.scanGeminiBusy || this.scanSaving) return;
    this.capturedScan = null;
    this.capturedScanQuality = null;
    if (this.capturedScanUrl) URL.revokeObjectURL(this.capturedScanUrl);
    this.capturedScanUrl = '';
    this.scanConsent = false;
    this.scanAiConsent = false;
    this.resetScanAnalysis();
  }

  async analyzeCapturedSkin(): Promise<void> {
    if (!this.capturedScan || this.scanKind !== 'piel' || !this.scanAiConsent || this.scanAnalysisBusy) return;
    this.scanAnalysisBusy = true;
    this.scanAnalysisError = '';
    this.scanTypeError = '';
    this.scanPrediction = '';
    this.scanPredictionScores = [];
    this.scanTypePrediction = [];
    this.scanGeminiError = '';
    this.scanGeminiTurns = [];
    this.scanGeminiConversationId = crypto.randomUUID();
    try {
      this.scanImageDataUrl = await this.fileAsDataUrl(this.capturedScan);
      this.scanAnalysisAttempted = true;
      const result = await this.data.analyzeSkinImage(this.scanImageDataUrl);
      this.scanPrediction = result.prediction ?? '';
      this.scanPredictionScores = this.extractPredictionScores(this.scanPrediction);
      if (result.conditionError) this.scanAnalysisError = result.conditionError;
      this.notice = 'Clasificación experimental recibida. Preparando una explicación en español…';
      if (this.scanPrediction) await this.explainScanWithGemini();
      if (this.scanConsent) await this.saveFacePhoto();
      this.notice = this.savedCurrentScanId
        ? 'Foto y análisis guardados en tu seguimiento privado.'
        : 'Análisis listo. Marca guardar foto para incluirlo en tu seguimiento privado.';
    } catch (error) {
      this.scanAnalysisError = error instanceof Error
        ? error.message
        : 'No se pudo analizar la foto. Inténtalo de nuevo.';
    } finally {
      this.scanAnalysisBusy = false;
      this.cdr.markForCheck();
    }
  }

  analyzeCapturedScan(): Promise<void> {
    return this.scanKind === 'piel' ? this.analyzeCapturedSkin() : this.analyzeCapturedHair();
  }

  async analyzeCapturedHair(): Promise<void> {
    if (!this.capturedScan || this.scanKind !== 'cabello' || !this.scanAiConsent || this.scanAnalysisBusy) return;
    this.scanAnalysisBusy = true;
    this.scanAnalysisError = '';
    this.scanTypeError = '';
    this.scanTypePrediction = [];
    this.scanGeminiError = '';
    this.scanGeminiTurns = [];
    this.scanGeminiConversationId = crypto.randomUUID();
    try {
      this.scanImageDataUrl = await this.fileAsDataUrl(this.capturedScan);
      this.scanAnalysisAttempted = true;
      const prompt = [
        'Observa únicamente el patrón visible del cabello de la foto y estima su tipo; no evalúes la piel ni busques enfermedades.',
        'En la primera línea responde exactamente con este formato: “Tipo de cabello estimado: [tipo]”. Distingue entre liso, ondulado (2A, 2B o 2C), rizado (3A, 3B o 3C) y muy rizado/afro (4A, 4B o 4C) solo si la foto permite verlo con suficiente claridad.',
        'Si no se ve el cabello completo, está cubierto, muy estirado, peinado de una forma que oculta el patrón o la imagen no permite distinguir el subtipo, di “Tipo de cabello estimado: no determinable” o indica solo la categoría amplia. No inventes un subtipo ni una puntuación.',
        'En 2–3 frases breves explica qué rasgo visual te orientó y aclara que es una estimación por foto, no una clasificación profesional. Responde en español sencillo.',
      ].join('\n\n');
      this.scanGeminiTurns = [{ role: 'user', text: 'Estima el tipo de mi cabello a partir de esta foto' }];
      const result = await this.data.askAssistant(prompt, this.scanImageDataUrl, this.scanGeminiConversationId);
      this.scanGeminiTurns = [...this.scanGeminiTurns, { role: 'assistant', text: result.response }];
      if (this.scanConsent) await this.saveFacePhoto();
      this.notice = this.savedCurrentScanId
        ? 'Foto y estimación general de cabello guardadas en tu seguimiento privado.'
        : 'Estimación de cabello lista. Marca guardar foto para incluirla en tu seguimiento privado.';
    } catch (error) {
      this.scanAnalysisError = error instanceof Error ? error.message : 'Gemini no pudo estimar el tipo de cabello. Inténtalo de nuevo.';
    } finally {
      this.scanAnalysisBusy = false;
      this.cdr.markForCheck();
    }
  }

  explainScanWithGemini(): Promise<void> {
    if (!this.scanPrediction && !this.scanTypePrediction.length) return Promise.resolve();
    const prompt = [
      'Responde en español claro y sencillo. Explica la clasificación experimental de enfermedades de piel como una salida de un modelo, no como una conclusión médica.',
      'Describe las etiquetas de enfermedad solamente como predicciones experimentales del clasificador. No digas que la persona tiene una enfermedad, no recomiendes tratamientos y aclara que la imagen no confirma un diagnóstico. Si el resultado menciona cáncer u otra condición seria, recomienda enseñárselo a un adulto de confianza y consultarlo con un profesional de salud.',
      `Resultado experimental del análisis de piel: ${this.scanPrediction || 'el clasificador de enfermedades no devolvió resultado.'}`,
      'No inventes puntuaciones ni conclusiones médicas. Si aparecen síntomas preocupantes, enséñale el resultado a un adulto de confianza para que te ayude a consultar a un profesional de salud.',
    ].join('\n\n');
    return this.sendScanGeminiMessage(prompt, 'Explícame el resultado en español');
  }

  get todayCareEntry(): ProgressRow | null { return this.progress.find((entry) => entry.entry_date === this.today) ?? null; }
  get scanGeminiSummary(): string { return this.scanGeminiTurns.find((turn) => turn.role === 'assistant')?.text ?? ''; }

  async sendScanGeminiFollowUp(event: Event): Promise<void> {
    event.preventDefault();
    const prompt = this.scanGeminiPrompt.trim();
    if (prompt.length < 3) return;
    await this.sendScanGeminiMessage(prompt, prompt);
  }

  private async sendScanGeminiMessage(prompt: string, visibleText: string): Promise<void> {
    if ((!this.scanPrediction && !this.scanTypePrediction.length && !(this.scanKind === 'cabello' && this.scanGeminiSummary)) || !this.scanImageDataUrl || !this.scanAiConsent || this.scanGeminiBusy) return;
    if (!this.scanGeminiConversationId) this.scanGeminiConversationId = crypto.randomUUID();
    this.scanGeminiBusy = true;
    this.scanGeminiError = '';
    this.scanGeminiTurns = [...this.scanGeminiTurns, { role: 'user', text: visibleText }];
    try {
      const result = await this.data.askAssistant(prompt, undefined, this.scanGeminiConversationId);
      this.scanGeminiTurns = [...this.scanGeminiTurns, { role: 'assistant', text: result.response }];
      this.scanGeminiPrompt = '';
    } catch (error) {
      this.scanGeminiTurns = this.scanGeminiTurns.slice(0, -1);
      this.scanGeminiError = error instanceof Error
        ? error.message
        : 'Gemini no pudo responder. Inténtalo de nuevo.';
    }
    try {
      if (this.scanGeminiTurns.some((turn) => turn.role === 'assistant')) await this.persistCurrentScanResult();
    } catch {
      this.scanGeminiError = 'La respuesta se ve aquí, pero no se pudo actualizar el historial. Inténtalo más tarde.';
    } finally {
      this.scanGeminiBusy = false;
      this.cdr.markForCheck();
    }
  }

  private async persistCurrentScanResult(): Promise<void> {
    if (!this.savedCurrentScanId) return;
    const current = this.skinScans.find((scan) => scan.id === this.savedCurrentScanId);
    if (!current) return;
    const result = {
      ...(current.result ?? {}),
      hf_prediction: this.scanPrediction || current.result?.['hf_prediction'] || null,
      hf_confidence_scores: this.scanPredictionScores.length ? this.scanPredictionScores : current.result?.['hf_confidence_scores'] ?? [],
      type_prediction: this.scanTypePrediction.length ? this.scanTypePrediction : current.result?.['type_prediction'] ?? [],
      analysis_model: this.scanKind === 'piel' ? 'Pro-Coder/skin_ai' : 'Gemini Vision',
      gemini_summary: this.scanGeminiTurns.find((turn) => turn.role === 'assistant')?.text ?? null,
      gemini_conversation: this.scanGeminiTurns,
    };
    const rows = await this.data.update<SkinScanRow>('skin_scans', this.savedCurrentScanId, { result });
    const updated = rows[0] ?? { ...current, result };
    this.skinScans = this.skinScans.map((scan) => scan.id === updated.id ? { ...updated, photoUrl: current.photoUrl } : scan);
  }

  private fileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la foto.'));
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('No se pudo preparar la foto.'));
      reader.readAsDataURL(file);
    });
  }

  private extractPredictionScores(output: string): ScanConfidence[] {
    const scores: ScanConfidence[] = [];
    const seen = new Set<string>();
    for (const line of output.split(/\r?\n/)) {
      const cleaned = line.trim().replace(/^[-*•|\s]+|[|\s]+$/g, '').replace(/[*`_]/g, '');
      const match = cleaned.match(/^(.{2,80}?)\s*(?::|\||–|—|-)\s*(\d{1,3}(?:[.,]\d+)?)\s*%\s*$/)
        ?? cleaned.match(/^(.{2,80}?)\s+(\d{1,3}(?:[.,]\d+)?)\s*%\s*$/);
      if (!match) continue;
      const value = Number(match[2].replace(',', '.'));
      const label = match[1].replace(/^[#\s]+/, '').trim();
      if (!label || !Number.isFinite(value) || value < 0 || value > 100 || seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      scores.push({ label, value });
    }
    return scores.slice(0, 5);
  }

  private resetScanAnalysis(): void {
    this.savedCurrentScanId = '';
    this.scanAnalysisAttempted = false;
    this.scanPrediction = '';
    this.scanPredictionScores = [];
    this.scanTypePrediction = [];
    this.scanTypeError = '';
    this.scanAnalysisError = '';
    this.scanImageDataUrl = '';
    this.scanGeminiBusy = false;
    this.scanGeminiError = '';
    this.scanGeminiPrompt = '';
    this.scanGeminiConversationId = '';
    this.scanGeminiTurns = [];
  }

  async deleteSkinScan(scan: SkinScanRow): Promise<void> {
    const kind = scan.scan_kind === 'piel' ? 'de piel del rostro' : 'de cabello';
    if (!window.confirm(`¿Eliminar este análisis ${kind} y su foto? Esta acción no se puede deshacer.`)) return;
    try {
      await this.data.remove('skin_scans', scan.id);
      await this.data.deleteUploadedPhoto(scan.photo_path).catch(() => undefined);
      this.skinScans = this.skinScans.filter((row) => row.id !== scan.id);
      this.notice = 'Análisis y foto eliminados de tu historial.';
    } catch (error) {
      this.faceCameraError = error instanceof Error ? error.message : 'No se pudo eliminar el análisis.';
    }
  }

  async saveConsultation(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.consultationDraft.topic.trim() || !this.consultationDraft.message.trim()) return;
    await this.mutate(async () => {
      const values = { ...this.consultationDraft, topic: this.consultationDraft.topic.trim(), message: this.consultationDraft.message.trim(), scheduled_at: this.consultationDraft.scheduled_at ? new Date(this.consultationDraft.scheduled_at).toISOString() : null };
      if (this.editingConsultation) await this.data.update('consultations', this.editingConsultation, values);
      else await this.data.create('consultations', { ...values, user_id: this.userId });
      this.consultationDraft = { specialist: '', topic: '', message: '', scheduled_at: '' };
      this.editingConsultation = null;
      await this.loadAll();
      this.notice = 'Solicitud de consulta guardada.';
    });
  }
  editConsultation(row: ConsultationRow): void { this.editingConsultation = row.id; this.consultationDraft = { specialist: row.specialist, topic: row.topic, message: row.message, scheduled_at: row.scheduled_at ? this.toLocalDateTime(row.scheduled_at) : '' }; }
  async deleteConsultation(row: ConsultationRow): Promise<void> { if (window.confirm('¿Eliminar esta solicitud de consulta?')) await this.remove('consultations', row.id); }

  async saveDoctorProfile(event: Event): Promise<void> {
    event.preventDefault();
    this.savingDoctor = true;
    await this.mutate(async () => {
      const existing = this.doctors.find((doctor) => doctor.id === this.userId);
      const values = { display_name: this.displayName, specialty: this.doctorDraft.specialty, bio: this.doctorDraft.bio, consultation_fee: this.doctorDraft.consultation_fee };
      if (!existing) throw new Error('No encontramos la ficha profesional de esta cuenta. Vuelve a cargar la página o contacta con soporte.');
      await this.data.update('doctor_profiles', this.userId, values);
      await this.loadAll();
      this.notice = 'Tu perfil profesional está visible en el directorio.';
    });
    this.savingDoctor = false;
  }

  async saveAvailability(event: Event): Promise<void> {
    event.preventDefault();
    if (this.availabilityDraft.end_time <= this.availabilityDraft.start_time) { this.error = 'La hora final debe ser posterior a la hora inicial.'; return; }
    await this.mutate(async () => {
      await this.data.create('doctor_availability', { ...this.availabilityDraft, user_id: this.userId, active: true });
      await this.loadAll();
      this.notice = 'Horario publicado para agendar citas.';
    });
  }

  async deleteAvailability(slot: AvailabilityRow): Promise<void> { await this.remove('doctor_availability', slot.id); }

  openBooking(doctor: DoctorRow): void {
    this.bookingDraft = { dermatologist_id: doctor.id, appointment_date: this.today, appointment_time: '', reason: '' };
    this.bookingOpen = true;
  }

  async saveAppointment(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.selectedDoctor || !this.bookingDraft.appointment_time || !this.bookingDraft.reason.trim()) { this.error = 'Elige un horario disponible y escribe el motivo de la cita.'; return; }
    if (!this.availableAppointmentTimes.includes(this.bookingDraft.appointment_time)) { this.error = 'Ese horario ya no está disponible. Elige otro.'; return; }
    await this.mutate(async () => {
      await this.data.create('appointments', {
        user_id: this.userId,
        dermatologist_id: this.selectedDoctor!.id,
        appointment_date: this.bookingDraft.appointment_date,
        appointment_time: this.bookingDraft.appointment_time,
        reason: this.bookingDraft.reason.trim(),
        consultation_fee: this.selectedDoctor!.consultation_fee,
        status: 'pendiente',
        payment_status: 'pendiente',
      });
      this.bookingOpen = false;
      await this.loadAll();
      this.notice = 'Cita solicitada. El pago se habilitará cuando conectes tu proveedor.';
    });
  }

  async cancelAppointment(appointment: AppointmentRow): Promise<void> {
    if (!window.confirm('¿Cancelar esta solicitud de cita?')) return;
    await this.mutate(async () => {
      await this.data.rpc('cancel_my_appointment', { appointment_to_cancel: appointment.id });
      await this.loadAll();
    });
  }

  async setAppointmentStatus(appointment: AppointmentRow, status: string): Promise<void> {
    await this.mutate(async () => {
      await this.data.rpc('set_doctor_appointment_status', { appointment_to_update: appointment.id, next_status: status });
      await this.loadAll();
    });
  }

  onAiFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) { this.aiImage = ''; this.aiImageName = ''; return; }
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { this.error = 'La imagen debe ser válida y pesar hasta 5 MB.'; return; }
    const reader = new FileReader();
    reader.onload = () => { this.aiImage = String(reader.result); this.aiImageName = file.name; };
    reader.readAsDataURL(file);
  }
  async sendAi(event: Event): Promise<void> {
    event.preventDefault();
    if (this.aiPrompt.trim().length < 5) { this.error = 'Escribe una pregunta para comenzar.'; return; }
    const conversationId = this.aiStartedNew || !this.selectedAiConversationId ? crypto.randomUUID() : this.selectedAiConversationId;
    this.selectedAiConversationId = conversationId;
    this.aiStartedNew = false;
    this.aiPendingPrompt = this.aiPrompt.trim();
    this.aiBusy = true;
    this.scrollAiHistoryToBottom();
    try {
      await this.mutate(async () => {
        const result = await this.data.askAssistant(this.aiPendingPrompt, this.aiImage || undefined, conversationId);
        const returnedConversationId = result.conversation_id || conversationId;
        if (returnedConversationId !== conversationId) {
          await this.data.update<AiRow>('ai_requests', result.id, { conversation_id: conversationId });
        }
        this.selectedAiConversationId = conversationId;
        this.aiPrompt = ''; this.aiImage = ''; this.aiImageName = '';
        await this.loadAll();
        this.scrollAiHistoryToBottom();
        this.notice = 'La respuesta de MyTexture IA está lista y guardada en tus notificaciones.';
      });
      if (this.error) {
        const requestError = this.error;
        await this.loadAll();
        this.error = requestError;
      }
    } finally {
      this.aiBusy = false;
      this.aiPendingPrompt = '';
    }
  }
  private scrollAiHistoryToBottom(): void {
    requestAnimationFrame(() => {
      const history = this.aiRoomHistory?.nativeElement;
      if (history) history.scrollTo({ top: history.scrollHeight, behavior: 'smooth' });
    });
  }
  startNewAiChat(): void { this.selectedAiConversationId = null; this.aiStartedNew = true; this.aiPrompt = ''; this.aiImage = ''; this.aiImageName = ''; this.aiEmojiOpen = false; this.error = ''; this.scrollAiHistoryToBottom(); }
  async selectAiConversation(thread: AiConversation): Promise<void> {
    this.selectedAiConversationId = thread.id; this.aiStartedNew = false; this.aiEmojiOpen = false;
    this.scrollAiHistoryToBottom();
    const unread = thread.turns.filter((turn) => turn.status === 'completed' && !turn.read_at);
    if (!unread.length) return;
    const now = new Date().toISOString();
    try {
      await Promise.all(unread.map((turn) => this.data.update<AiRow>('ai_requests', turn.id, { read_at: now })));
      this.aiRequests = this.aiRequests.map((turn) => unread.some((item) => item.id === turn.id) ? { ...turn, read_at: now } : turn);
    } catch { /* Keep the conversation visible if read receipts are unavailable. */ }
  }
  openAiRequest(row: AiRow): void {
    const thread = this.aiConversations.find((item) => item.id === row.conversation_id);
    if (thread) void this.selectAiConversation(thread);
    this.navigate('ia');
  }
  addAiEmoji(emoji: string): void { this.aiPrompt += emoji; this.aiEmojiOpen = false; }
  async deleteAi(row: AiRow): Promise<void> { if (window.confirm('¿Eliminar toda esta conversación?')) { await this.mutate(async () => { await this.data.rpc('delete_my_ai_conversation', { p_conversation_id: row.conversation_id }); await this.loadAll(); if (this.selectedAiConversationId === row.conversation_id) this.startNewAiChat(); }); } }

  async onProfileFile(event: Event): Promise<void> {
    this.photoFile = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!this.photoFile) return;
    if (!this.photoFile.type.startsWith('image/') || this.photoFile.size > 2 * 1024 * 1024) { this.error = 'Elige una foto de perfil de hasta 2 MB.'; return; }
    this.profilePhotoBusy = true; this.error = '';
    try { this.avatar = await this.data.saveProfilePhoto(this.photoFile); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar tu foto de perfil.'; }
    finally { this.profilePhotoBusy = false; this.photoFile = null; }
  }
  async savePersonalProfile(event: Event): Promise<void> {
    event.preventDefault();
    const full_name = this.profileDraft.full_name.trim();
    const age = Number(this.profileDraft.age);
    if (full_name.length < 2 || full_name.length > 80) { this.error = 'Escribe un nombre de entre 2 y 80 caracteres.'; return; }
    if (!Number.isInteger(age) || age < 13 || age > 120) { this.error = 'La edad debe estar entre 13 y 120 años.'; return; }
    this.profileSaving = true; this.error = ''; this.notice = '';
    try {
      if (this.isDoctor) await this.data.update<ProfileRow>('doctor_profiles', this.userId, { display_name: full_name });
      await this.data.update<ProfileRow>('profiles', this.userId, { full_name, age });
      this.displayName = full_name;
      this.profileDraft = { full_name, age };
      this.profileEditing = false;
      this.notice = 'Tu perfil se actualizó correctamente.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo guardar tu perfil.'; }
    finally { this.profileSaving = false; this.cdr.markForCheck(); }
  }
  cancelPersonalProfileEdit(): void { this.profileDraft = { full_name: this.displayName, age: Number(this.metadata['age']) || null }; this.profileEditing = false; this.error = ''; }
  closeProfile(): void { this.profileOpen = false; if (this.activeView === 'perfil') this.activeView = this.isDoctor ? 'doctor-inicio' : 'inicio'; }
  @HostListener('document:keydown.escape') onEscapeKey(): void {
    if (this.productPendingDelete) this.closeProductDeleteAlert();
    else if (this.viewingProduct) this.viewingProduct = null;
    else if (this.productModalOpen) this.closeProductModal();
    else if (this.progressPendingDelete) this.closeProgressDeleteAlert();
    else if (this.routinePendingDelete) this.closeRoutineDeleteAlert();
    else if (this.deleteOpen) this.deleteOpen = false;
    else if (this.profileOpen) this.closeProfile();
    else if (this.notificationOpen) this.notificationOpen = false;
    else this.menuOpen = false;
  }
  async signOut(): Promise<void> { this.auth.logout(); await this.router.navigateByUrl('/home'); }
  goHome(): void { void this.router.navigateByUrl('/home'); }
  async confirmDelete(): Promise<void> {
    this.deleteBusy = true; this.error = '';
    try { await this.auth.deleteAccount(); await this.router.navigateByUrl('/choose'); }
    catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo eliminar la cuenta.'; this.deleteBusy = false; }
  }

  private get userId(): string { return this.session?.user?.id ?? ''; }
  private toLocalDateTime(value: string): string { const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16); }
  private async mutate(action: () => Promise<void>): Promise<void> {
    this.busy = true; this.error = ''; this.notice = '';
    try { await action(); } catch (error) { this.error = error instanceof Error ? error.message : 'No se pudo completar la acción.'; }
    finally { this.busy = false; this.cdr.markForCheck(); }
  }
  private async remove(table: string, id: string): Promise<void> { await this.mutate(async () => { await this.data.remove(table, id); await this.loadAll(); this.notice = 'Se eliminó correctamente.'; }); }
}
