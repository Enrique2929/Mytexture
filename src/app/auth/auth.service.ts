import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { createClient, type Session } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';

export type UserRole = 'usuario' | 'dermatologo';
export type Gender = 'hombre' | 'mujer';

export interface AuthSelection {
  role: UserRole;
  gender: Gender;
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id: string; email?: string; user_metadata?: Record<string, unknown> };
  msg?: string;
  message?: string;
  code?: string;
  error_description?: string;
  error?: string;
}

export class EmailNotConfirmedError extends Error {
  constructor() {
    super('EMAIL_NOT_CONFIRMED');
    this.name = 'EmailNotConfirmedError';
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);
  private readonly sessionStorageKey = 'mytexture-session-active';
  private readonly lastActivityStorageKey = 'mytexture-session-last-activity';
  private session: AuthResponse | null = null;
  private selection: AuthSelection | null = null;
  private readonly selectionsByUser = new Map<string, AuthSelection>();
  private pendingSignupEmail: string | null = null;
  private emailCodeAllowedAt = 0;
  private lastActivityAt = 0;
  private idleTimeout: ReturnType<typeof setTimeout> | null = null;
  private refreshInFlight: Promise<string> | null = null;
  private emailCodeRequestInFlight: Promise<void> | null = null;
  private readonly supabase = createClient(environment.supabaseUrl.trim().replace(/\/$/, ''), environment.supabaseAnonKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  private get sessionStorageBackend(): Storage { return Capacitor.isNativePlatform() ? localStorage : sessionStorage; }

  constructor() {
    this.clearLegacyBrowserStorage();
    this.restoreSession();
    for (const eventName of ['pointerdown', 'keydown', 'touchstart', 'scroll']) {
      window.addEventListener(eventName, this.onUserActivity, { passive: true });
    }
  }

  private clearLegacyBrowserStorage(): void {
    for (const storage of [localStorage, sessionStorage]) {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        const isAppKey = key?.startsWith('mytexture-') || key === 'mytexture-session' || key?.startsWith('mytexture-session-');
        const keepCurrentTabSession = (storage === sessionStorage || (Capacitor.isNativePlatform() && storage === localStorage)) && (key === this.sessionStorageKey || key === this.lastActivityStorageKey);
        if (key && isAppKey && !keepCurrentTabSession) {
          storage.removeItem(key);
        }
      }
    }
  }

  private restoreSession(): void {
    try {
      const storage = this.sessionStorageBackend;
      const stored = storage.getItem(this.sessionStorageKey);
      if (!stored) return;
      const session = JSON.parse(stored) as AuthResponse;
      const lastActivityAt = Number(storage.getItem(this.lastActivityStorageKey));
      if (!session.access_token || !session.refresh_token || !session.user?.id || !Number.isFinite(lastActivityAt)) {
        this.clearStoredSession();
        return;
      }
      this.session = session;
      this.lastActivityAt = lastActivityAt;
    } catch {
      this.clearStoredSession();
    }
  }

  private readonly onUserActivity = (): void => {
    if (!this.session) return;
    const now = Date.now();
    if (now - this.lastActivityAt < 15_000) return;
    this.lastActivityAt = now;
    this.sessionStorageBackend.setItem(this.lastActivityStorageKey, String(now));
  }

  private clearStoredSession(): void {
    for (const storage of new Set<Storage>([sessionStorage, localStorage])) {
      storage.removeItem(this.sessionStorageKey);
      storage.removeItem(this.lastActivityStorageKey);
    }
  }

  saveSelection(selection: AuthSelection, userId?: string): void {
    if (userId) this.selectionsByUser.set(userId, selection);
    else this.selection = selection;
  }

  savePendingSignupEmail(email: string): void {
    this.pendingSignupEmail = email.trim().toLowerCase();
  }

  getPendingSignupEmail(): string | null {
    return this.pendingSignupEmail;
  }

  clearPendingSignupEmail(): void {
    this.pendingSignupEmail = null;
  }

  getSelection(userId?: string): AuthSelection | null {
    const accountId = userId ?? this.getSession()?.user?.id;
    return (accountId ? this.selectionsByUser.get(accountId) : undefined) ?? this.selection;
  }

  async register(data: {
    name: string;
    age: number;
    email: string;
    password: string;
    role: UserRole;
    gender: Gender;
  }): Promise<boolean> {
    if (data.role === 'usuario') {
      await this.createRegularUserAccount(data);
      await this.login(data.email, data.password);
      return true;
    }

    const { data: result, error } = await this.withTimeout(
      this.supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: { data: {
          full_name: data.name,
          age: data.age,
          role: data.role,
          gender: data.gender,
        } },
      }),
      30_000,
      'Supabase tardó demasiado en responder al crear la cuenta. Revisa tu correo y, si llegó el código, continúa desde Iniciar sesión con el mismo correo.',
    );
    if (error) this.throwAuthError(error);
    if (!result.session) {
      this.startEmailCodeCooldown();
      return false;
    }
    this.clearPendingSignupEmail();
    const session = this.toAuthResponse(result.session);
    this.storeSession(session);
    await this.syncSelectionFromSession(session);
    return true;
  }

  private async createRegularUserAccount(data: {
    name: string;
    age: number;
    email: string;
    password: string;
    gender: Gender;
  }): Promise<void> {
    const baseUrl = environment.supabaseUrl.trim().replace(/\/$/, '');
    const anonKey = environment.supabaseAnonKey.trim();
    if (!baseUrl || !anonKey) {
      throw new Error('Configura supabaseUrl y supabaseAnonKey en src/environments antes de conectar Supabase.');
    }

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/functions/v1/register-regular-user`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        body: JSON.stringify({
          name: data.name.trim(),
          age: data.age,
          email: data.email.trim().toLowerCase(),
          password: data.password,
          gender: data.gender,
        }),
      });
    } catch {
      throw new Error('No se pudo conectar con Supabase para crear la cuenta. Inténtalo de nuevo.');
    }

    const result = await response.json().catch(() => ({})) as { message?: string };
    if (!response.ok) throw new Error(result.message ?? 'No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo.');
  }

  async verifySignupEmail(email: string, token: string): Promise<void> {
    const { data, error } = await this.supabase.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) this.throwAuthError(error);
    if (!data.session) throw new Error('El código no inició una sesión. Solicita otro e inténtalo de nuevo.');
    const session = this.toAuthResponse(data.session);
    this.storeSession(session);
    await this.syncSelectionFromSession(session);
    this.clearPendingSignupEmail();
  }

  async resendSignupCode(email: string): Promise<void> {
    await this.sendEmailCodeRequest(() => this.supabase.auth.resend({ email: email.trim().toLowerCase(), type: 'signup' }));
  }

  async requestDermatologistLoginCode(email: string): Promise<void> {
    await this.sendEmailCodeRequest(() => this.supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false },
    }));
  }

  async requestAdminLoginCode(email: string, password: string): Promise<void> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) this.throwAuthError(error);
    if (!data.session) throw new Error('Supabase no devolvió una sesión.');
    // Verify membership using the just-authenticated user's access token, never the client selection.
    const response = await fetch(`${environment.supabaseUrl.trim().replace(/\/$/, '')}/rest/v1/rpc/is_platform_admin`, {
      method: 'POST',
      headers: { apikey: environment.supabaseAnonKey.trim(), Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!response.ok || await response.text() !== 'true') throw new Error('Esta cuenta no está autorizada como administradora en MyTexture.');
    await this.sendEmailCodeRequest(() => this.supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } }));
  }

  async verifyAdminLoginCode(email: string, token: string): Promise<void> {
    const { data, error } = await this.withTimeout(this.supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'email' }), 20_000, 'Supabase tardó demasiado en verificar el código.');
    if (error) this.throwAuthError(error);
    if (!data.session) throw new Error('El código no inició una sesión. Solicita otro.');
    const response = await fetch(`${environment.supabaseUrl.trim().replace(/\/$/, '')}/rest/v1/rpc/is_platform_admin`, {
      method: 'POST', headers: { apikey: environment.supabaseAnonKey.trim(), Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: '{}',
    });
    if (!response.ok || await response.text() !== 'true') throw new Error('Esta cuenta ya no está autorizada como administradora.');
    const session = this.toAuthResponse(data.session);
    this.storeSession(session);
    await this.syncSelectionFromSession(session);
    this.clearPendingSignupEmail();
  }

  private async sendEmailCodeRequest(
    send: () => Promise<{ error: { message: string; code?: string } | null }>,
  ): Promise<void> {
    if (this.emailCodeRequestInFlight) return this.emailCodeRequestInFlight;
    const remaining = this.getEmailCodeCooldownSeconds();
    if (remaining > 0) throw new Error(`Espera ${remaining} segundos antes de pedir otro código.`);

    const request = (async () => {
      const { error } = await send();
      if (error) this.throwAuthError(error);
      this.startEmailCodeCooldown();
    })();
    this.emailCodeRequestInFlight = request;
    try {
      await request;
    } finally {
      if (this.emailCodeRequestInFlight === request) this.emailCodeRequestInFlight = null;
    }
  }

  getEmailCodeCooldownSeconds(): number {
    return Math.max(0, Math.ceil((this.emailCodeAllowedAt - Date.now()) / 1000));
  }

  private startEmailCodeCooldown(): void {
    this.emailCodeAllowedAt = Date.now() + 60_000;
  }

  async verifyDermatologistLoginCode(email: string, token: string): Promise<void> {
    const { data, error } = await this.withTimeout(
      this.supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: 'email' }),
      20_000,
      'Supabase tardó demasiado en verificar el código. Revisa tu conexión e inténtalo otra vez.',
    );
    if (error) this.throwAuthError(error);
    if (!data.session) throw new Error('El código no inició una sesión. Solicita otro e inténtalo de nuevo.');
    await this.requireDermatologistProfile(data.session);
    const session = this.toAuthResponse(data.session);
    this.storeSession(session);
    await this.syncSelectionFromSession(session);
    this.clearPendingSignupEmail();
  }

  private async requireDermatologistProfile(session: Session): Promise<void> {
    const baseUrl = environment.supabaseUrl.trim().replace(/\/$/, '');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(session.user.id)}`, {
        headers: {
          apikey: environment.supabaseAnonKey.trim(),
          Authorization: `Bearer ${session.access_token}`,
        },
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) throw new Error('El código se validó, pero Supabase tardó demasiado en revisar el perfil. Inténtalo de nuevo.');
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
    if (!response.ok) throw new Error('No se pudo validar el perfil. Inténtalo de nuevo.');
    const [profile] = await response.json() as Array<{ role?: unknown }>;
    if (profile?.role !== 'dermatologo') {
      throw new Error('Esta cuenta no tiene perfil de dermatólogo. Vuelve y selecciona el tipo de cuenta correcto.');
    }
  }

  async login(email: string, password: string): Promise<void> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) this.throwAuthError(error);
    if (!data.session) throw new Error('Supabase no devolvió una sesión. Inténtalo de nuevo.');
    const session = this.toAuthResponse(data.session);
    this.storeSession(session);
    await this.syncSelectionFromSession(session);
    this.clearPendingSignupEmail();
  }

  private toAuthResponse(session: Session): AuthResponse {
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      user: {
        id: session.user.id,
        email: session.user.email,
        user_metadata: session.user.user_metadata as Record<string, unknown>,
      },
    };
  }

  private throwAuthError(error: { message: string; code?: string }): never {
    if (error.code === 'email_not_confirmed' || error.message.toLowerCase().includes('email not confirmed')) {
      throw new EmailNotConfirmedError();
    }
    if (error.code === 'invalid_credentials' || error.message.toLowerCase().includes('invalid login credentials')) {
      throw new Error('El correo o la contraseña no coinciden. Si ya creaste la cuenta, usa “Confirma tu correo con el código” para activarla.');
    }
    if (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit') {
      throw new Error('Supabase alcanzó el límite temporal de solicitudes. Espera un poco e inténtalo otra vez.');
    }
    throw new Error(error.message);
  }

  private async withTimeout<T>(request: Promise<T>, timeoutMs: number, message: string): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        request,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
        }),
      ]);
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }

  private async syncSelectionFromSession(session: AuthResponse): Promise<void> {
    const user = session.user;
    const metadata = user?.user_metadata ?? {};
    const role = metadata['role'];
    const gender = metadata['gender'];
    if ((role === 'usuario' || role === 'dermatologo') && (gender === 'hombre' || gender === 'mujer')) {
      this.saveSelection({ role, gender }, user?.id);
    }
    if (!user?.id || !session.access_token) return;

    const baseUrl = environment.supabaseUrl.trim().replace(/\/$/, '');
    const anonKey = environment.supabaseAnonKey.trim();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch(`${baseUrl}/rest/v1/profiles?select=role,gender&id=eq.${encodeURIComponent(user.id)}`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
        signal: controller.signal,
      });
      if (!response.ok) return;
      const [profile] = await response.json() as Array<{ role?: unknown; gender?: unknown }>;
      if ((profile?.role === 'usuario' || profile?.role === 'dermatologo') && (profile.gender === 'hombre' || profile.gender === 'mujer')) {
        this.saveSelection({ role: profile.role, gender: profile.gender }, user.id);
      }
    } catch {
      // Keep the signup metadata selection if profile lookup is temporarily unavailable.
    } finally {
      clearTimeout(timeoutId);
    }
  }

  getSession(): AuthResponse | null {
    return this.session;
  }

  async getValidAccessToken(forceRefresh = false): Promise<string> {
    const session = this.getSession();
    if (!session?.access_token) throw new Error('Tu sesión venció. Inicia sesión nuevamente.');
    const expiresAt = session.expires_at;
    if (!forceRefresh && expiresAt && expiresAt * 1000 > Date.now() + 60_000) return session.access_token;
    if (!session.refresh_token) {
      this.logout();
      throw new Error('Tu sesión venció. Inicia sesión nuevamente.');
    }
    if (!this.refreshInFlight) {
      this.refreshInFlight = (async () => {
        try {
          const refreshed = await this.request('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token });
          const accessToken = refreshed.access_token;
          if (!accessToken) throw new Error('Supabase no devolvió una sesión renovada. Inicia sesión nuevamente.');
          const next = { ...session, ...refreshed, user: refreshed.user ?? session.user };
          this.storeSession(next);
          return accessToken;
        } catch {
          this.logout();
          throw new Error('Tu sesión venció y no se pudo renovar. Inicia sesión nuevamente.');
        } finally {
          this.refreshInFlight = null;
        }
      })();
    }
    return this.refreshInFlight;
  }

  private storeSession(session: AuthResponse): void {
    const expiresAt = session.expires_at ?? Math.floor(Date.now() / 1000) + (session.expires_in ?? 3600);
    this.session = { ...session, expires_at: expiresAt };
    this.lastActivityAt = Date.now();
    this.sessionStorageBackend.setItem(this.sessionStorageKey, JSON.stringify(this.session));
    this.sessionStorageBackend.setItem(this.lastActivityStorageKey, String(this.lastActivityAt));
  }

  async requestPasswordReset(email: string): Promise<void> {
    const redirectTo = encodeURIComponent(`${window.location.origin}/reset-password`);
    await this.request(`/auth/v1/recover?redirect_to=${redirectTo}`, { email });
  }

  async resetPassword(password: string): Promise<void> {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('access_token');
    if (!token) throw new Error('El enlace no es válido o ya venció. Solicita uno nuevo.');
    await this.request('/auth/v1/user', { password }, token, 'PUT');
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }

  async deleteAccount(): Promise<void> {
    const token = await this.getValidAccessToken();
    await this.request('/rest/v1/rpc/delete_my_account', {}, token);
    this.logout();
  }

  logout(): void {
    void this.supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    if (this.idleTimeout !== null) clearTimeout(this.idleTimeout);
    this.idleTimeout = null;
    this.session = null;
    this.selection = null;
    this.selectionsByUser.clear();
    this.clearPendingSignupEmail();
    this.emailCodeAllowedAt = 0;
    this.lastActivityAt = 0;
    this.clearStoredSession();
  }

  private async request(path: string, body: object, accessToken?: string, method = 'POST'): Promise<AuthResponse> {
    const baseUrl = environment.supabaseUrl.trim().replace(/\/$/, '');
    const anonKey = environment.supabaseAnonKey.trim();
    if (!baseUrl || !anonKey) {
      throw new Error('Configura supabaseUrl y supabaseAnonKey en src/environments antes de conectar Supabase.');
    }

    let response: Response;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25_000);
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      if (controller.signal.aborted) {
        throw new Error('Supabase tardó demasiado en responder. Revisa la conexión; si intentabas registrarte, prueba iniciar sesión con el mismo correo y contraseña para continuar con la confirmación.');
      }
      throw new Error('No se pudo conectar con Supabase. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      window.clearTimeout(timeoutId);
    }

    const result = (await response.json().catch(() => ({}))) as AuthResponse;
    if (!response.ok) {
      if (result.code === 'email_not_confirmed' || result.message?.toLowerCase().includes('email not confirmed')) {
        throw new EmailNotConfirmedError();
      }
      if (result.code === 'invalid_credentials' || result.message?.toLowerCase() === 'invalid login credentials') {
        throw new Error('El correo o la contraseña no coinciden.');
      }
      if (result.code === 'over_email_send_rate_limit' || result.code === 'over_request_rate_limit') {
        throw new Error('Se alcanzó el límite temporal de solicitudes. Espera un poco antes de volver a intentarlo.');
      }
      throw new Error(
        result.msg ?? result.message ?? result.error_description ?? result.error ?? 'No se pudo completar la solicitud. Revisa tus datos.',
      );
    }
    return result;
  }
}
