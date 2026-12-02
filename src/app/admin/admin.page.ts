import { Component, OnInit, inject } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { Router } from '@angular/router';
import { DashboardDataService } from '../dashboard/dashboard-data.service';

type AdminSection = 'resumen' | 'denuncias' | 'pagos' | 'cuentas' | 'dermatologos' | 'productos' | 'revisiones' | 'ia' | 'auditoria' | 'conservacion';
interface AdminData {
  reports: any[]; payouts: any[]; appointments: any[]; users: any[]; doctors: any[]; sanctions: any[]; appeals: any[];
  products: any[]; ai: Record<string, number>; metrics: Record<string, number>; audit: any[]; retention: any[];
}
interface AdminAiRequest { id: string; user_id: string; full_name: string | null; email: string | null; conversation_id: string; prompt: string; response: string | null; status: string; created_at: string }

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [DatePipe, JsonPipe],
  templateUrl: './admin.page.html',
  styleUrl: './admin.page.scss',
})
export class AdminPage implements OnInit {
  private readonly dataService = inject(DashboardDataService);
  private readonly router = inject(Router);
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

  async ngOnInit(): Promise<void> {
    try {
      this.adminAllowed = await this.dataService.rpc<boolean>('is_platform_admin', {});
      if (!this.adminAllowed) { this.error = 'Esta cuenta no tiene acceso al panel administrativo.'; this.loading = false; return; }
      await this.refresh();
    } catch (error) { this.error = this.message(error); this.loading = false; }
  }

  async refresh(): Promise<void> {
    this.loading = true;
    try {
      this.result = await this.dataService.rpc<AdminData>('admin_dashboard_data', {});
      this.result.reports = await Promise.all(this.result.reports.map(async (report) => ({
        ...report,
        evidenceUrl: report.evidence_path ? await this.dataService.signedPhoto(report.evidence_path).catch(() => undefined) : undefined,
      })));
      this.error = '';
    }
    catch (error) { this.error = this.message(error); }
    finally { this.loading = false; }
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
    finally { this.aiLoading = false; }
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

  returnToApp(): void { void this.router.navigate(['/dashboard']); }

  async markPayoutPaid(payout: any): Promise<void> {
    const reference = window.prompt('Referencia opcional del pago:');
    if (reference === null) return;
    await this.perform('pay_payout', payout.id, { reference }, 'Pago marcado como realizado.');
  }

  async editProduct(product: any): Promise<void> {
    const description = window.prompt('Descripción del producto:', product.description ?? '');
    if (description === null) return;
    const usage_instructions = window.prompt('Instrucciones de uso:', product.usage_instructions ?? '');
    if (usage_instructions === null) return;
    const warnings = window.prompt('Advertencias:', product.warnings ?? '');
    if (warnings === null) return;
    await this.perform('edit_product', product.id, { description, usage_instructions, warnings }, 'Contenido del producto actualizado.');
  }

  async editRetention(policy: any): Promise<void> {
    const days = window.prompt(`Días de conservación para ${policy.data_category} (vacío para conservar por solicitud/plan):`, policy.retention_days ?? '');
    if (days === null) return;
    const enabled = window.confirm('¿Mantener activa la eliminación automática para esta política?');
    await this.perform('update_retention', policy.data_category, { retention_days: days, enabled }, 'Política de conservación actualizada.');
  }

  private message(error: unknown): string { return error instanceof Error ? error.message : 'No se pudo cargar el panel.'; }
}
