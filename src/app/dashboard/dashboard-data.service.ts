import { Injectable } from '@angular/core';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { AuthService } from '../auth/auth.service';

export interface DashboardRow {
  id: string;
  user_id?: string;
  created_at?: string;
}

@Injectable({ providedIn: 'root' })
export class DashboardDataService {
  private realtime: ReturnType<typeof createClient> | null = null;
  private readonly signedPhotoCache = new Map<string, { url: string; expiresAt: number }>();

  constructor(private readonly auth: AuthService) {}

  private getRealtimeClient(): ReturnType<typeof createClient> {
    if (this.realtime) return this.realtime;
    const url = environment.supabaseUrl.trim();
    const key = environment.supabaseAnonKey.trim();
    if (!url || !key) throw new Error('Configura Supabase antes de conectar Realtime.');
    this.realtime = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 10 } },
    });
    return this.realtime;
  }

  subscribeToChanges(userId: string, onChange: (table: string) => void, onConnectionChange?: (connected: boolean) => void): () => void {
    const tables = [
      'routines', 'routine_events', 'products', 'progress_entries', 'consultations', 'ai_requests',
      'doctor_profiles', 'doctor_availability', 'appointments', 'doctor_reviews', 'consultation_messages',
      'consultation_reports', 'appointment_consultation_notes', 'appointment_notifications', 'admin_notifications', 'product_catalog', 'doctor_products', 'skin_scans',
    ];
    const channels: RealtimeChannel[] = [];
    const channelStates = new Map<string, boolean>();
    let refreshAuthTimer = 0;
    let closed = false;
    let client: ReturnType<typeof createClient> | null = null;
    const refreshOnFocus = (): void => {
      if (!closed) void setAuth().catch((error: unknown) => console.warn('Could not refresh the Realtime session:', error));
    };

    const setAuth = async (): Promise<ReturnType<typeof createClient>> => {
      const activeClient = client ?? this.getRealtimeClient();
      client = activeClient;
      const token = await this.auth.getValidAccessToken();
      await activeClient.realtime.setAuth(token);
      return activeClient;
    };

    void (async () => {
      try {
        const activeClient = await setAuth();
        if (closed) return;
        const updateConnectionState = (key: string, status: string, error?: Error): void => {
          channelStates.set(key, status === 'SUBSCRIBED');
          onConnectionChange?.(['changes', 'user-deletes', 'directory-deletes'].every((name) => channelStates.get(name) === true));
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn('Supabase Realtime is reconnecting:', error?.message ?? status);
          }
        };

        const changes = activeClient.channel(`mytexture-changes-${userId}-${Math.random().toString(36).slice(2, 9)}`);
        for (const table of tables) {
          changes.on('postgres_changes', { event: 'INSERT', schema: 'public', table }, () => onChange(table));
          changes.on('postgres_changes', { event: 'UPDATE', schema: 'public', table }, () => onChange(table));
        }
        channels.push(changes);
        changes.subscribe((status, error) => updateConnectionState('changes', status, error));

        const userDeletes = activeClient.channel(`mytexture:user:${userId}`, { config: { private: true } });
        userDeletes.on('broadcast', { event: 'DELETE' }, ({ payload }) => onChange(String(payload?.['table'] ?? 'delete')));
        channels.push(userDeletes);
        userDeletes.subscribe((status, error) => updateConnectionState('user-deletes', status, error));

        const directoryDeletes = activeClient.channel('mytexture:directory', { config: { private: true } });
        directoryDeletes.on('broadcast', { event: 'DELETE' }, ({ payload }) => onChange(String(payload?.['table'] ?? 'directory')));
        channels.push(directoryDeletes);
        directoryDeletes.subscribe((status, error) => updateConnectionState('directory-deletes', status, error));
        window.addEventListener('focus', refreshOnFocus);
        refreshAuthTimer = window.setInterval(() => {
          void setAuth().catch((error: unknown) => console.warn('Could not refresh the Realtime session:', error));
        }, 45 * 60 * 1000);
      } catch (error) {
        if (!closed) onConnectionChange?.(false);
        console.warn('Could not start the Supabase Realtime subscription:', error);
      }
    })();

    return () => {
      closed = true;
      window.removeEventListener('focus', refreshOnFocus);
      if (refreshAuthTimer) window.clearInterval(refreshAuthTimer);
      if (client) for (const channel of channels) void client.removeChannel(channel);
    };
  }

  subscribeToAdminChanges(onChange: (table: string) => void, onConnectionChange?: (connected: boolean) => void): () => void {
    let closed = false;
    let client: ReturnType<typeof createClient> | null = null;
    let channel: RealtimeChannel | null = null;
    let refreshAuthTimer = 0;
    const refreshAuth = (): void => {
      if (!closed && client) void this.auth.getValidAccessToken().then((token) => client?.realtime.setAuth(token)).catch((error: unknown) => console.warn('Could not refresh the admin Realtime session:', error));
    };
    void (async () => {
      try {
        client = this.getRealtimeClient();
        await client.realtime.setAuth(await this.auth.getValidAccessToken());
        if (closed) return;
        channel = client.channel('mytexture:admins', { config: { private: true } });
        channel.on('broadcast', { event: 'ADMIN_DATA_CHANGED' }, ({ payload }) => onChange(String(payload?.['table'] ?? 'admin_data')));
        channel.subscribe((status, error) => {
          onConnectionChange?.(status === 'SUBSCRIBED');
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('Admin Realtime is reconnecting:', error?.message ?? status);
        });
        window.addEventListener('focus', refreshAuth);
        refreshAuthTimer = window.setInterval(refreshAuth, 45 * 60 * 1000);
      } catch (error) { onConnectionChange?.(false); console.warn('Could not start the private admin Realtime channel:', error); }
    })();
    return () => {
      closed = true;
      window.removeEventListener('focus', refreshAuth);
      if (refreshAuthTimer) window.clearInterval(refreshAuthTimer);
      if (client && channel) void client.removeChannel(channel);
    };
  }

  private get baseUrl(): string {
    const value = environment.supabaseUrl.trim().replace(/\/$/, '');
    if (!value || !environment.supabaseAnonKey.trim()) {
      throw new Error('Configura Supabase en src/environments/environment.ts para guardar y consultar tus datos.');
    }
    return value;
  }

  private async request<T>(path: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const send = async (token: string): Promise<Response> => fetch(`${this.baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        apikey: environment.supabaseAnonKey.trim(),
        Authorization: `Bearer ${token}`,
        ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(init.headers ?? {}),
        ...(init.method === 'GET' || init.method === undefined || path.startsWith('/functions/') ? {} : { Prefer: 'return=representation' }),
      },
    });
    try {
      let response = await send(await this.auth.getValidAccessToken());
      if (response.status === 401) {
        const reason = (await response.clone().text()).toLowerCase();
        if (reason.includes('jwt expired') || reason.includes('invalid jwt')) {
          response = await send(await this.auth.getValidAccessToken(true));
        }
      }
      if (!response.ok) {
        const message = await response.text();
        throw new Error(this.readError(message));
      }
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('La consulta tardó demasiado y se canceló. Inténtalo de nuevo en un momento.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private readError(raw: string): string {
    try {
      const error = JSON.parse(raw) as { message?: string; details?: string; hint?: string };
      const message = error.message ?? error.details ?? '';
      if (message.includes('admin_doctor_details') || message.includes('admin-inspection-realtime')) {
        return 'Falta instalar el detalle administrativo en Supabase. Ejecuta supabase/admin-inspection-realtime.sql en SQL Editor y vuelve a cargar el panel.';
      }
      if (message.includes('doctor_products')) {
        return 'Falta crear la tabla de productos propios del dermatólogo. Ejecuta supabase/doctor-products.sql en el SQL Editor de Supabase y vuelve a cargar la app.';
      }
      if (message.includes('catalog_image_url')) {
        return 'Falta habilitar las imágenes recomendadas en Mis productos. Ejecuta supabase/catalog-product-images.sql en el SQL Editor de Supabase y vuelve a cargar la app.';
      }
      if (message.includes("Could not find the 'daypart' column of 'routines'")) {
        return "Falta actualizar la tabla de rutinas en Supabase. Ejecuta la migración de daypart del archivo supabase/schema.sql y recarga la página.";
      }
      if (message.includes("Could not find the 'image_path' column of 'routines'")) {
        return "Falta agregar la columna de imagen a las rutinas. Ejecuta la versión actualizada de supabase/schema.sql y recarga la página.";
      }
      if (message.includes("dermatologist_id' column of 'consultations'") || message.includes('consultation_messages')) {
        return 'Falta activar el chat con dermatólogos en Supabase. Ejecuta supabase/dermatologist-chat.sql en el SQL Editor y vuelve a cargar la página.';
      }
      if (message.includes('rejection_note') || message.includes('hidden_by_patient') || message.includes('doctor_reviews') || message.includes('submit_doctor_review') || message.includes('hide_my_appointment')) {
        return 'Falta aplicar la migración de citas y valoraciones. Ejecuta supabase/appointments-ratings.sql en el SQL Editor y recarga la página.';
      }
      if (message.includes('usage_instructions') || message.includes('warnings') || message.includes('evidence_path') || message.includes('appointment_notifications') || message.includes('mark_my_appointment_notifications_read')) {
        return 'Falta aplicar la migración de perfil, productos, evidencias y avisos. Ejecuta supabase/profile-products-reports-notifications.sql en el SQL Editor y recarga la página.';
      }
      if (message.includes('hidden_by_doctor') || message.includes('archive_doctor_appointment') || message.includes('prevent_duplicate_active_doctor_appointment')) {
        return 'Falta aplicar el bloqueo de citas duplicadas y el archivo de citas del dermatólogo. Ejecuta supabase/doctor-payments-booking-lock.sql en el SQL Editor y recarga la app.';
      }
      if (message.includes('payment_currency') || message.includes('payment_method') || message.includes('payment_instructions')) {
        return 'Faltan columnas de pago en Supabase. En SQL Editor ejecuta primero supabase/payment-profile-manual.sql y después supabase/stripe-payment-before-acceptance.sql; espera unos segundos y recarga la app.';
      }
      if (message.includes("skin_scans") || message.includes("skin_scans'")) {
        return 'Falta preparar el historial privado de fotos. Ejecuta supabase/skin-scans.sql en el SQL Editor de Supabase y vuelve a cargar la app.';
      }
      return message || 'No se pudieron guardar los cambios.';
    } catch {
      return 'No se pudieron guardar los cambios. Revisa la conexión con Supabase.';
    }
  }

  list<T extends DashboardRow>(table: string, order = 'created_at.desc'): Promise<T[]> {
    return this.request<T[]>(`/rest/v1/${table}?select=*&order=${encodeURIComponent(order)}`);
  }

  listRecent<T extends DashboardRow>(table: string, order = 'created_at.desc', limit = 200): Promise<T[]> {
    const safeLimit = Math.max(1, Math.min(500, Math.floor(limit)));
    return this.request<T[]>(`/rest/v1/${table}?select=*&order=${encodeURIComponent(order)}&limit=${safeLimit}`);
  }

  listBy<T extends DashboardRow>(table: string, column: string, value: string, order = 'created_at.asc'): Promise<T[]> {
    return this.request<T[]>(`/rest/v1/${table}?select=*&${encodeURIComponent(column)}=eq.${encodeURIComponent(value)}&order=${encodeURIComponent(order)}`);
  }

  create<T extends DashboardRow>(table: string, values: Record<string, unknown>): Promise<T[]> {
    return this.request<T[]>(`/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(values) });
  }

  update<T extends DashboardRow>(table: string, id: string, values: Record<string, unknown>): Promise<T[]> {
    return this.request<T[]>(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(values) });
  }

  remove(table: string, id: string): Promise<void> {
    return this.request<void>(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  rpc<T = void>(functionName: string, args: Record<string, unknown>, timeoutMs = 30_000): Promise<T> {
    return this.request<T>(`/rest/v1/rpc/${functionName}`, { method: 'POST', body: JSON.stringify(args) }, timeoutMs);
  }

  createStripeTestCheckout(appointmentId: string): Promise<{ checkout_url: string }> {
    return this.request('/functions/v1/create-stripe-checkout', {
      method: 'POST',
      body: JSON.stringify({ appointment_id: appointmentId }),
    }, 25_000);
  }

  verifyStripeTestPayment(sessionId: string): Promise<{ paid: boolean; message?: string }> {
    return this.request('/functions/v1/verify-stripe-payment', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }, 20_000);
  }

  async uploadPhoto(file: File): Promise<string> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      throw new Error('Elige una imagen JPG, PNG o WebP de hasta 5 MB.');
    }
    const userId = this.auth.getSession()?.user?.id;
    if (!userId) throw new Error('Inicia sesión para guardar una fotografía.');
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
    const path = `${userId}/${Date.now()}-${safeName || 'foto.jpg'}`;
    await this.request(`/storage/v1/object/mytexture-private/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file,
    });
    return path;
  }

  async uploadDoctorProductImage(file: File): Promise<string> {
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
      throw new Error('Elige un archivo de imagen PNG, JPG/JPEG o de otro formato de imagen, de hasta 5 MB.');
    }
    const userId = this.auth.getSession()?.user?.id;
    if (!userId) throw new Error('Inicia sesión para guardar la imagen del producto.');
    const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'img';
    const path = `${userId}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
    await this.request(`/storage/v1/object/mytexture-product-images/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file,
    });
    return `${this.baseUrl}/storage/v1/object/public/mytexture-product-images/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  async loadProfilePhoto(): Promise<string | null> {
    const userId = this.auth.getSession()?.user?.id;
    if (!userId) return null;
    const rows = await this.request<Array<{ avatar_path: string | null }>>(
      `/rest/v1/profiles?select=avatar_path&id=eq.${encodeURIComponent(userId)}`,
      { method: 'GET' },
    );
    return rows[0]?.avatar_path ? this.signedPhoto(rows[0].avatar_path) : null;
  }

  async saveProfilePhoto(file: File): Promise<string> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      throw new Error('Elige una foto JPG, PNG o WebP de hasta 2 MB.');
    }
    const userId = this.auth.getSession()?.user?.id;
    if (!userId) throw new Error('Inicia sesión para guardar una foto de perfil.');
    const oldRows = await this.request<Array<{ avatar_path: string | null }>>(
      `/rest/v1/profiles?select=avatar_path&id=eq.${encodeURIComponent(userId)}`,
      { method: 'GET' },
    );
    const newPath = await this.uploadPhoto(file);
    try {
      await this.request(`/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ avatar_path: newPath }),
      });
      if ((this.auth.getSelection(userId)?.role ?? this.auth.getSession()?.user?.user_metadata?.['role']) === 'dermatologo') {
        await this.request(`/rest/v1/doctor_profiles?id=eq.${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ avatar_path: newPath }),
        }).catch(() => undefined);
      }
    } catch (error) {
      await this.deletePhoto(newPath).catch(() => undefined);
      throw error;
    }
    const oldPath = oldRows[0]?.avatar_path;
    if (oldPath && oldPath !== newPath) await this.deletePhoto(oldPath).catch(() => undefined);
    return this.signedPhoto(newPath);
  }

  private async deletePhoto(path: string): Promise<void> {
    await this.request('/storage/v1/object/mytexture-private', {
      method: 'DELETE',
      body: JSON.stringify({ prefixes: [path] }),
    });
  }

  deleteUploadedPhoto(path: string): Promise<void> { return this.deletePhoto(path); }

  async signedPhoto(path: string): Promise<string> {
    const cached = this.signedPhotoCache.get(path);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    const result = await this.request<{ signedURL: string }>(`/storage/v1/object/sign/mytexture-private/${path}`, {
      method: 'POST',
      body: JSON.stringify({ expiresIn: 3600 }),
    });
    const url = result.signedURL.startsWith('http') ? result.signedURL : `${this.baseUrl}/storage/v1${result.signedURL}`;
    this.signedPhotoCache.set(path, { url, expiresAt: Date.now() + 50 * 60 * 1000 });
    if (this.signedPhotoCache.size > 300) {
      const now = Date.now();
      for (const [cachedPath, entry] of this.signedPhotoCache) {
        if (entry.expiresAt <= now || this.signedPhotoCache.size > 250) this.signedPhotoCache.delete(cachedPath);
      }
    }
    return url;
  }

  askAssistant(prompt: string, image?: string, conversationId?: string | null): Promise<{ id: string; response: string; conversation_id: string }> {
    return this.request('/functions/v1/mytexture-assistant', {
      method: 'POST',
      body: JSON.stringify({ prompt, image, conversation_id: conversationId ?? null }),
    }, 55_000);
  }

  analyzeSkinImage(image: string): Promise<{
    prediction?: string;
    conditionError?: string;
    note?: string;
  }> {
    return this.request('/functions/v1/rapid-responder', {
      method: 'POST',
      body: JSON.stringify({ image, scan_kind: 'piel' }),
    }, 120_000);
  }

}
