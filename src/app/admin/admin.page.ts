import { Printer } from '@capgo/capacitor-printer';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DashboardDataService } from '../dashboard/dashboard-data.service';
import { AuthService } from '../auth/auth.service';

type AdminSection = 'resumen' | 'denuncias' | 'pagos' | 'cuentas' | 'dermatologos' | 'productos' | 'revisiones' | 'ia' | 'auditoria' | 'conservacion';
interface AdminData {
  reports: any[]; payouts: any[]; appointments: any[]; users: any[]; doctors: any[]; sanctions: any[]; appeals: any[];
  products: any[]; ai: Record<string, number>; metrics: Record<string, number>; audit: any[]; retention: any[];
}
interface AdminAiRequest { id: string; user_id: string; full_name: string | null; email: string | null; age: number | null; gender: string | null; role: string | null; account_status: string | null; profile_created_at: string | null; avatar_path: string | null; avatarUrl?: string; conversation_id: string; prompt: string; response: string | null; status: string; created_at: string }
interface AdminDoctorProfile {
  full_name?: string | null;
  email?: string | null;
  age?: number | null;
  gender?: string | null;
  account_status?: string | null;
  dermatologist_status?: string | null;
  created_at?: string | null;
  avatar_path?: string | null;
}
interface AdminDoctorProfessionalProfile {
  avatar_path?: string | null;
  avatarUrl?: string;
  display_name?: string | null;
  specialty?: string | null;
  bio?: string | null;
  consultation_fee?: number | null;
  payment_currency?: string | null;
  payment_method?: string | null;
  payment_instructions?: string | null;
  location_label?: string | null;
  location_address?: string | null;
  is_available?: boolean;
}
interface AdminDoctorHour { id: string; weekday: number; start_time: string; end_time: string; active: boolean }
interface AdminDoctorPatient {
  id: string;
  full_name?: string | null;
  email?: string | null;
  age?: number | null;
  gender?: string | null;
  consultations_count?: number;
  appointments_count?: number;
  account_status?: string | null;
  last_activity_at?: string | null;
}
interface AdminDoctorDetails { profile: AdminDoctorProfile; doctor_profile: AdminDoctorProfessionalProfile; hours: AdminDoctorHour[]; patients: AdminDoctorPatient[] }

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [DatePipe, JsonPipe, FormsModule],
  templateUrl: './admin.page.html',
  styleUrl: './admin.page.scss',
})
export class AdminPage implements OnInit, OnDestroy {
  private readonly dataService = inject(DashboardDataService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  adminProfileOpen = false;
  readonly adminEmail = this.auth.getSession()?.user?.email ?? 'Administrador';
  readonly sections: { id: AdminSection; label: string; icon: string }[] = [
    { id: 'resumen', label: 'Resumen', icon: '◫' }, { id: 'denuncias', label: 'Denuncias', icon: '⚑' },
    { id: 'pagos', label: 'Pagos', icon: '＄' }, { id: 'cuentas', label: 'Cuentas', icon: '♙' },
    { id: 'dermatologos', label: 'Dermatólogos', icon: '✚' }, { id: 'productos', label: 'Productos', icon: '◇' },
    { id: 'revisiones', label: 'Revisiones', icon: '↺' }, { id: 'ia', label: 'Supervisión IA', icon: '✧' },
    { id: 'auditoria', label: 'Auditoría', icon: '▤' }, { id: 'conservacion', label: 'Datos y copias', icon: '▣' },
  ];
  section: AdminSection = 'resumen';
  result: AdminData | null = null;
  loading = true;
  busy = false;
  error = '';
  notice = '';
  adminAllowed = false;
  aiRequests: AdminAiRequest[] = [];
  aiTotal = 0;
  aiLoading = false;
  aiOffset = 0;
  refreshing = false;
  realtimeConnected = false;
  reportExporting = false;
  reportProgress = '';
  selectedDoctor: any | null = null;
  selectedDoctorDetails: AdminDoctorDetails | null = null;
  doctorDetailsLoading = false;
  doctorDetailsError = '';
  doctorAvatarUrl: string | undefined;
  openAiProfileId: string | null = null;
  reportEvidenceLoadingId: string | null = null;
  private stopAdminRealtime: (() => void) | null = null;
  private adminRefreshTimer = 0;
  private refreshDebounceTimer = 0;
  private refreshInFlight = false;
  productModalOpen = false;
  editingCatalogProduct: any | null = null;
  productDraft = this.emptyProductDraft();

  private emptyProductDraft(): { name: string; brand: string; category: string; characteristics: string; description: string; usage_instructions: string; warnings: string; image_url: string; active: boolean } {
    return { name: '', brand: 'MyTexture selección', category: 'piel', characteristics: '', description: '', usage_instructions: '', warnings: '', image_url: '', active: true };
  }

  async ngOnInit(): Promise<void> {
    try {
      this.adminAllowed = await this.dataService.rpc<boolean>('is_platform_admin', {});
      if (!this.adminAllowed) { this.error = 'Esta cuenta no tiene acceso al panel administrativo.'; this.loading = false; return; }
      await this.refresh();
      this.stopAdminRealtime = this.dataService.subscribeToAdminChanges((table) => this.onAdminDataChanged(table), (connected) => { this.realtimeConnected = connected; this.cdr.markForCheck(); });
      this.adminRefreshTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible' && !this.realtimeConnected) {
          void this.refresh(true);
          if (this.section === 'ia') void this.loadAiRequests(false);
        }
      }, 90_000);
    } catch (error) { this.error = this.message(error); this.loading = false; }
  }

  ngOnDestroy(): void {
    this.stopAdminRealtime?.();
    if (this.adminRefreshTimer) window.clearInterval(this.adminRefreshTimer);
    if (this.refreshDebounceTimer) window.clearTimeout(this.refreshDebounceTimer);
  }

  async refresh(silent = false): Promise<void> {
    if (this.refreshInFlight) return;
    this.refreshInFlight = true;
    this.loading = !this.result && !silent;
    this.refreshing = !!this.result;
    try {
      this.result = await this.dataService.rpc<AdminData>('admin_dashboard_data', {});
      this.result.reports = this.result.reports.map((report) => ({ ...report }));
      this.result.doctors = await Promise.all(this.result.doctors.map(async (doctor) => ({
        ...doctor,
        avatarUrl: doctor.avatar_path ? await this.dataService.signedPhoto(doctor.avatar_path).catch(() => undefined) : undefined,
      })));
      this.error = '';
    }
    catch (error) { this.error = this.message(error); }
    finally { this.loading = false; this.refreshing = false; this.refreshInFlight = false; this.cdr.markForCheck(); }
  }

  private onAdminDataChanged(table: string): void {
    if (this.refreshDebounceTimer) window.clearTimeout(this.refreshDebounceTimer);
    this.refreshDebounceTimer = window.setTimeout(() => {
      void this.refresh(true);
      if (table === 'ai_requests' && this.section === 'ia') void this.loadAiRequests(false);
      this.cdr.markForCheck();
    }, 450);
  }

  selectSection(section: AdminSection): void {
    this.section = section;
    if (section === 'ia' && this.aiRequests.length === 0) void this.loadAiRequests(false);
  }

  async loadAiRequests(append = true): Promise<void> {
    if (this.aiLoading) return;
    this.aiLoading = true;
    this.error = '';
    const offset = append ? this.aiOffset : 0;
    try {
      const page = await this.dataService.rpc<{ items: AdminAiRequest[]; total: number; offset: number }>('admin_ai_requests', { p_limit: 50, p_offset: offset });
      this.aiRequests = append ? [...this.aiRequests, ...page.items] : page.items;
      this.aiTotal = page.total;
      this.aiOffset = offset + page.items.length;
    } catch (error) { this.error = this.message(error); }
    finally { this.aiLoading = false; this.cdr.markForCheck(); }
  }

  async viewDoctorDetails(doctor: any): Promise<void> {
    this.selectedDoctor = doctor;
    this.doctorAvatarUrl = doctor.avatarUrl;
    this.selectedDoctorDetails = null;
    this.doctorDetailsError = '';
    this.doctorDetailsLoading = true;
    if (!this.doctorAvatarUrl && doctor.avatar_path) {
      void this.dataService.signedPhoto(doctor.avatar_path).then((url) => {
        if (this.selectedDoctor?.id === doctor.id) { this.doctorAvatarUrl = url; this.cdr.markForCheck(); }
      }).catch(() => undefined);
    }
    try {
      this.selectedDoctorDetails = await this.dataService.rpc<AdminDoctorDetails>('admin_doctor_details', { p_doctor_id: doctor.id }, 12_000);
      const avatarPath = this.selectedDoctorDetails.doctor_profile.avatar_path || this.selectedDoctorDetails.profile.avatar_path;
      if (avatarPath && !this.doctorAvatarUrl) this.doctorAvatarUrl = await this.dataService.signedPhoto(avatarPath).catch(() => undefined);
    } catch (error) { this.doctorDetailsError = this.message(error); }
    finally { this.doctorDetailsLoading = false; this.cdr.markForCheck(); }
  }

  closeDoctorDetails(): void { this.selectedDoctor = null; this.selectedDoctorDetails = null; this.doctorDetailsError = ''; this.doctorAvatarUrl = undefined; }
  async toggleAiProfile(request: AdminAiRequest): Promise<void> {
    if (this.openAiProfileId === request.id) { this.openAiProfileId = null; return; }
    this.openAiProfileId = request.id;
    if (request.avatar_path && !request.avatarUrl) request.avatarUrl = await this.dataService.signedPhoto(request.avatar_path).catch(() => undefined);
  }

  async exportAdminReportPdf(): Promise<void> {
    if (!this.result || this.reportExporting) return;
    this.reportExporting = true; this.error = '';
    const updateProgress = (message: string): void => { this.reportProgress = message; this.cdr.markForCheck(); };
    try {
      const allAi: AdminAiRequest[] = [];
      let offset = 0;
      do {
        updateProgress(`Reuniendo actividad de IA: ${offset} registros…`);
        const page = await this.dataService.rpc<{ items: AdminAiRequest[]; total: number }>('admin_ai_requests', { p_limit: 100, p_offset: offset }, 15_000);
        allAi.push(...page.items); offset += page.items.length;
        if (!page.items.length) break;
        if (offset >= page.total) break;
      } while (true);
      updateProgress('Preparando perfiles profesionales y usuarios relacionados…');
      const doctors = await Promise.all(this.result.doctors.map((doctor) => this.dataService.rpc<AdminDoctorDetails>('admin_doctor_details', { p_doctor_id: doctor.id }, 12_000).catch(() => null)));
      const escape = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
        return entities[character] ?? character;
      });
      const display = (value: unknown): string => value === null || value === undefined || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);
      const dateText = (value: unknown): string => { if (!value) return '—'; const date = new Date(String(value)); return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('es-DO'); };
      const table = (title: string, headers: string[], rows: unknown[][]): string => `<section><h2>${escape(title)} <small>(${rows.length})</small></h2><table><thead><tr>${headers.map((item) => `<th>${escape(item)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${row.map((value) => `<td>${escape(display(value))}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}">Sin registros.</td></tr>`}</tbody></table></section>`;
      const profileRows = doctors.filter((item): item is AdminDoctorDetails => !!item).map((item) => {
        const profile = item.profile; const doctor = item.doctor_profile;
        const hours = item.hours.map((hour) => `${['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][Number(hour.weekday)] ?? 'Día'} ${String(hour.start_time).slice(0,5)}-${String(hour.end_time).slice(0,5)}${hour.active ? '' : ' (inactivo)'}`).join('; ');
        return [profile.full_name || doctor.display_name, profile.email, profile.age, profile.gender, doctor.specialty, doctor.bio, doctor.consultation_fee, doctor.payment_currency, doctor.payment_method, doctor.payment_instructions, doctor.location_label, doctor.location_address, hours, doctor.is_available ? 'Publicado' : 'No publicado', profile.dermatologist_status, item.patients.length, item.patients.map((patient) => `${patient.full_name || 'Sin nombre'} <${patient.email || ''}>`).join('; ')];
      });
      const users = this.result.users.map((item) => [item.full_name, item.email, item.role, item.age, item.gender, item.account_status, item.created_at ? dateText(item.created_at) : '—']);
      const reports = this.result.reports.map((item) => [dateText(item.created_at), item.reporter_name, item.reporter_role, item.reported_person_name, item.reason, item.status, item.details]);
      const appointments = this.result.appointments.map((item) => [item.doctor_name, item.patient_name, item.appointment_date, item.appointment_time, item.status, item.payment_status, item.consultation_fee, item.payment_currency, item.reason]);
      const payouts = this.result.payouts.map((item) => [item.doctor_name, item.appointment_date, item.amount, item.currency, item.status, item.reference, dateText(item.created_at)]);
      const sanctions = this.result.sanctions.map((item) => [item.full_name, item.email, item.kind, item.reason, item.appeal_status, dateText(item.created_at), item.ends_at ? dateText(item.ends_at) : '—']);
      const appeals = this.result.appeals.map((item) => [item.full_name, item.email, item.kind, item.reason, item.appeal_text, dateText(item.created_at)]);
      const products = this.result.products.map((item) => [item.name, item.brand, item.category, item.characteristics, item.description, item.usage_instructions, item.warnings, item.active ? 'Publicado' : 'Retirado']);
      const ai = allAi.map((item) => [dateText(item.created_at), item.full_name, item.email, item.age, item.gender, item.role, item.status, item.prompt, item.response]);
      const audit = this.result.audit.map((item) => [dateText(item.created_at), item.admin_email, item.action, item.entity_type, item.entity_id, item.details]);
      const retention = this.result.retention.map((item) => [item.data_category, item.retention_days, item.deletion_method]);
      const generated = new Intl.DateTimeFormat('es-DO', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
      const contents = [
        table('Dermatólogos y usuarios relacionados', ['Profesional', 'Correo', 'Edad', 'Género', 'Especialidad', 'Perfil', 'Precio', 'Moneda', 'Pago', 'Instrucciones de pago', 'Ubicación', 'Dirección', 'Horarios', 'Directorio', 'Verificación', 'Usuarios relacionados', 'Usuarios'], profileRows),
        table('Cuentas', ['Nombre', 'Correo', 'Rol', 'Edad', 'Género', 'Estado', 'Registro'], users),
        table('Solicitudes de IA', ['Fecha', 'Usuario', 'Correo', 'Edad', 'Género', 'Rol', 'Estado', 'Pregunta', 'Respuesta'], ai),
        table('Denuncias', ['Fecha', 'Denunciante', 'Rol', 'Persona reportada', 'Motivo', 'Estado', 'Detalle'], reports),
        table('Citas pendientes de pago administrativo', ['Dermatólogo', 'Paciente', 'Fecha', 'Hora', 'Estado', 'Pago', 'Precio', 'Moneda', 'Motivo'], appointments),
        table('Libro de pagos', ['Dermatólogo', 'Fecha cita', 'Importe', 'Moneda', 'Estado', 'Referencia', 'Creado'], payouts),
        table('Medidas administrativas', ['Persona', 'Correo', 'Tipo', 'Motivo', 'Revisión', 'Fecha', 'Fin'], sanctions),
        table('Solicitudes de revisión', ['Persona', 'Correo', 'Tipo', 'Motivo', 'Solicitud', 'Fecha'], appeals),
        table('Catálogo de productos', ['Producto', 'Marca', 'Categoría', 'Características', 'Descripción', 'Uso', 'Precauciones', 'Estado'], products),
        table('Auditoría', ['Fecha', 'Administrador', 'Acción', 'Entidad', 'ID', 'Detalle'], audit),
        table('Conservación de datos', ['Categoría', 'Días', 'Método'], retention),
      ].join('');
      updateProgress('Diseñando el informe y preparando la impresión…');
      await Printer.printHtml({ name: 'Informe administrativo MyTexture', html: this.adminReportDocument(generated, contents) });
    } catch (error) { this.error = this.message(error); }
    finally { this.reportExporting = false; this.reportProgress = ''; this.cdr.markForCheck(); }
  }

  private adminReportDocument(generated: string, contents: string): string {
    const metrics = this.result?.metrics ?? {};
    const cards = [
      ['Cuentas', metrics['users']], ['Dermatólogos', metrics['doctors']],
      ['Citas', metrics['appointments']], ['Denuncias', metrics['reports']],
    ].map(([label, value]) => `<article><small>${label}</small><strong>${value ?? 0}</strong></article>`).join('');
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Informe administrativo MyTexture</title><style>
      @page{size:A4 landscape;margin:13mm}*{box-sizing:border-box}body{margin:0;color:#183b46;font:9pt Arial,sans-serif;line-height:1.45}
      .cover{min-height:175mm;display:flex;flex-direction:column;justify-content:center;padding:16mm;background:linear-gradient(135deg,#e9f6f2,#f4f8f4 58%,#fff1e9);border:1px solid #dcebe5;border-radius:7mm;break-after:page}
      .cover-logo{width:300px;height:auto;max-height:100px;object-fit:contain;object-position:left center;margin-bottom:22mm}.eyebrow{color:#278397;font-size:8pt;font-weight:700;letter-spacing:2px;text-transform:uppercase}
      h1{max-width:190mm;margin:5mm 0;font:34pt Georgia,serif;line-height:1.08;color:#163d49}.cover-copy{max-width:170mm;color:#61777a;font-size:12pt}
      .cover-date{margin-top:9mm;color:#42676d;font-size:10pt}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:5mm;margin-top:15mm}.summary article{padding:6mm;border:1px solid #dbe8e2;border-radius:4mm;background:#ffffffc9}.summary small{display:block;color:#728583;font-size:8pt}.summary strong{display:block;margin-top:2mm;font:23pt Georgia,serif;color:#177d92}
      .report-heading{display:flex;align-items:center;justify-content:space-between;margin:0 0 9mm;padding-bottom:4mm;border-bottom:2px solid #1688a3}.report-heading img{width:128px;max-height:44px;object-fit:contain}.report-heading span{text-align:right;color:#708285;font-size:8pt}
      .report-content section{margin:0 0 8mm;break-inside:auto}.report-content h2{margin:8mm 0 3mm;padding:3mm 0;border-bottom:1px solid #d7e6e1;color:#226d7d;font:17pt Georgia,serif;break-after:avoid}.report-content h2 small{margin-left:2mm;color:#849392;font:8pt Arial,sans-serif}
      table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 7mm}thead{display:table-header-group}th,td{padding:2.3mm;border:1px solid #dce6e1;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap;font-size:7.3pt;line-height:1.35}th{background:#e8f3f2;color:#315f67;font-size:7pt;text-transform:uppercase;letter-spacing:.25px}tbody tr:nth-child(even){background:#f7faf8}tr{break-inside:avoid}
      footer{margin-top:12mm;padding-top:4mm;border-top:1px solid #dce6e1;color:#788a8a;font-size:7pt}.confidential{color:#a76d56;font-weight:700}
      @media print{.cover{border-radius:0}img{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
      </style></head><body><section class="cover"><img class="cover-logo" src="${window.location.origin}/assets/mytexture-logo-full.webp" alt="MyTexture"><span class="eyebrow">Panel de control · documento confidencial</span><h1>Informe de administración</h1><p class="cover-copy">Panorama ordenado de cuentas, profesionales, actividad, operaciones y conservación de datos en MyTexture.</p><p class="cover-date">Generado el ${generated}</p><div class="summary">${cards}</div></section><header class="report-heading"><img src="${window.location.origin}/assets/mytexture-logo-full.webp" alt="MyTexture"><span>Informe administrativo<br>${generated}</span></header><main class="report-content">${contents}</main><footer><span class="confidential">USO ADMINISTRATIVO CONFIDENCIAL</span> · MyTexture · ${generated}. Exportación informativa; no sustituye las copias restaurables configuradas en Supabase.</footer></body></html>`;
  }

  async openReportEvidence(report: any): Promise<void> {
    if (!report.evidence_path || this.reportEvidenceLoadingId) return;
    const target = window.open('', '_blank');
    if (!target) { this.error = 'Permite ventanas emergentes para abrir la evidencia privada.'; return; }
    this.reportEvidenceLoadingId = report.id;
    try {
      const url = await this.dataService.signedPhoto(report.evidence_path);
      target.location.href = url;
    } catch (error) { target.close(); this.error = this.message(error); }
    finally { this.reportEvidenceLoadingId = null; }
  }

  async perform(action: string, id: string | null, data: Record<string, unknown> = {}, success = 'Cambios guardados.'): Promise<void> {
    this.busy = true; this.error = ''; this.notice = '';
    try { await this.dataService.rpc('admin_perform', { p_action: action, p_id: id, p_data: data }); this.notice = success; await this.refresh(); }
    catch (error) { this.error = this.message(error); }
    finally { this.busy = false; }
  }

  async decideReport(report: any, status: 'revisada' | 'resuelta'): Promise<void> {
    const message = window.prompt('Mensaje que recibirá la persona que envió la denuncia:', status === 'resuelta' ? 'La revisión de tu denuncia finalizó.' : 'Tu denuncia está siendo revisada.');
    if (message === null) return;
    await this.perform('resolve_report', report.id, { status, message }, 'Denuncia actualizada y notificación enviada.');
  }

  async sanction(user: any, kind: 'warning' | 'suspension' | 'account_removal'): Promise<void> {
    const reason = window.prompt('Motivo para informar a la persona (3 a 1200 caracteres):');
    if (reason === null) return;
    const days = kind === 'suspension' ? window.prompt('Duración de la suspensión en días (vacío = indefinida):', '7') : null;
    if (kind === 'suspension' && days === null) return;
    const endsAt = days && Number(days) > 0 ? new Date(Date.now() + Number(days) * 86400000).toISOString() : null;
    const confirmed = kind !== 'account_removal' || window.confirm('¿Registrar la baja administrativa de esta cuenta?');
    if (!confirmed) return;
    await this.perform('sanction', null, { user_id: user.id, kind, reason, ends_at: endsAt }, 'Medida registrada y notificación enviada.');
  }

  returnToApp(): void { this.auth.logout(); this.adminProfileOpen = false; void this.router.navigateByUrl('/home'); }

  async markPayoutPaid(payout: any): Promise<void> {
    const reference = window.prompt('Referencia opcional del pago:');
    if (reference === null) return;
    await this.perform('pay_payout', payout.id, { reference }, 'Pago marcado como realizado.');
  }

  createProduct(): void { this.editingCatalogProduct = null; this.productDraft = this.emptyProductDraft(); this.productModalOpen = true; }

  editProduct(product: any): void {
    this.editingCatalogProduct = product;
    this.productDraft = { name: product.name, brand: product.brand, category: product.category, characteristics: (product.characteristics ?? []).join(', '), description: product.description, usage_instructions: product.usage_instructions, warnings: product.warnings ?? '', image_url: product.image_url ?? '', active: product.active };
    this.productModalOpen = true;
  }

  closeProductModal(): void { if (!this.busy) this.productModalOpen = false; }

  async saveCatalogProduct(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.productDraft.name.trim();
    const description = this.productDraft.description.trim();
    const usage = this.productDraft.usage_instructions.trim();
    if (name.length < 2 || description.length < 3 || usage.length < 3) return;
    this.busy = true; this.error = ''; this.notice = '';
    try {
      const product = { ...this.productDraft, name, brand: this.productDraft.brand.trim() || 'MyTexture selección', category: this.productDraft.category, characteristics: this.productDraft.characteristics.split(',').map((item) => item.trim()).filter(Boolean), description, usage_instructions: usage, warnings: this.productDraft.warnings.trim(), image_url: this.productDraft.image_url.trim() || null };
      await this.dataService.rpc('admin_save_product', { p_id: this.editingCatalogProduct?.id ?? null, p_product: product });
      this.notice = this.editingCatalogProduct ? 'Producto actualizado.' : 'Producto agregado al catálogo.';
      this.productModalOpen = false;
      this.editingCatalogProduct = null;
      await this.refresh();
    } catch (error) { this.error = this.message(error); }
    finally { this.busy = false; }
  }

  async deleteProduct(product: any): Promise<void> {
    if (!window.confirm(`¿Eliminar “${product.name}” del catálogo? Las colecciones personales que ya lo guardaron no se borran.`)) return;
    this.busy = true; this.error = ''; this.notice = '';
    try {
      await this.dataService.rpc('admin_delete_product', { p_id: product.id });
      this.notice = 'Producto eliminado del catálogo.';
      await this.refresh();
    } catch (error) { this.error = this.message(error); }
    finally { this.busy = false; }
  }

  async editRetention(policy: any): Promise<void> {
    const days = window.prompt(`Días de conservación para ${policy.data_category} (vacío para conservar por solicitud/plan):`, policy.retention_days ?? '');
    if (days === null) return;
    const enabled = window.confirm('¿Mantener activa la eliminación automática para esta política?');
    await this.perform('update_retention', policy.data_category, { retention_days: days, enabled }, 'Política de conservación actualizada.');
  }

  private message(error: unknown): string { return error instanceof Error ? error.message : 'No se pudo cargar el panel.'; }
}
