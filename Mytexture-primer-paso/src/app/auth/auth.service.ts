import { Injectable } from '@angular/core';
import { createClient, type Session } from '@supabase/supabase-js';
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
  private readonly selectionKey = 'mytexture-auth-selection';
  private readonly activeUserKey = 'mytexture-active-user-id';
  private readonly pendingSignupEmailKey = 'mytexture-pending-signup-email';
  private refreshInFlight: Promise<string> | null = null;
  private readonly supabase = createClient(environment.supabaseUrl.trim().replace(/\/$/, ''), environment.supabaseAnonKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  saveSelection(selection: AuthSelection, userId?: string): void {
    sessionStorage.setItem(userId ? `${this.selectionKey}-${userId}` : this.selectionKey, JSON.stringify(selection));
  }

  savePendingSignupEmail(email: string): void {
    sessionStorage.setItem(this.pendingSignupEmailKey, email.trim().toLowerCase());
  }

  getPendingSignupEmail(): string | null {
    return sessionStorage.getItem(this.pendingSignupEmailKey);
  }

  clearPendingSignupEmail(): void {
    sessionStorage.removeItem(this.pendingSignupEmailKey);
  }

  getSelection(userId?: string): AuthSelection | null {
    const accountId = userId ?? this.getSession()?.user?.id;
    const value = accountId ? sessionStorage.getItem(`${this.selectionKey}-${accountId}`) : sessionStorage.getItem(this.selectionKey);
    if (!value) return null;
    try {
      const parsed = JSON.parse(value) as Partial<AuthSelection>;
      if (
        (parsed.role === 'usuario' || parsed.role === 'dermatologo') &&
        (parsed.gender === 'hombre' || parsed.gender === 'mujer')
      ) {
        return parsed as AuthSelection;
      }
    } catch {
      sessionStorage.removeItem(this.selectionKey);
    }
    return null;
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

    const { data: result, error } = await this.supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: { data: {
        full_name: data.name,
        age: data.age,
        role: data.role,
        gender: data.gender,
      } },
    });
    if (error) this.throwAuthError(error);
    if (!result.session) return false;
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
    const { error } = await this.supabase.auth.resend({ email, type: 'signup' });
    if (error) this.throwAuthError(error);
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
    try {
      const response = await fetch(`${baseUrl}/rest/v1/profiles?select=role,gender&id=eq.${encodeURIComponent(user.id)}`, {
        headers: { apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) return;
      const [profile] = await response.json() as Array<{ role?: unknown; gender?: unknown }>;
      if ((profile?.role === 'usuario' || profile?.role === 'dermatologo') && (profile.gender === 'hombre' || profile.gender === 'mujer')) {
        this.saveSelection({ role: profile.role, gender: profile.gender }, user.id);
      }
    } catch {
      // Keep the signup metadata selection if profile lookup is temporarily unavailable.
    }
  }

  getSession(): AuthResponse | null {
    try {
      const activeUserId = sessionStorage.getItem(this.activeUserKey);
      if (activeUserId) return JSON.parse(localStorage.getItem(`mytexture-session-${activeUserId}`) ?? 'null') as AuthResponse | null;
      const legacy = JSON.parse(localStorage.getItem('mytexture-session') ?? 'null') as AuthResponse | null;
      if (legacy?.user?.id) {
        localStorage.setItem(`mytexture-session-${legacy.user.id}`, JSON.stringify(legacy));
        localStorage.removeItem('mytexture-session');
        sessionStorage.setItem(this.activeUserKey, legacy.user.id);
      }
      return legacy;
    } catch {
      return null;
    }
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
    const stored = { ...session, expires_at: expiresAt };
    if (session.user?.id) {
      localStorage.setItem(`mytexture-session-${session.user.id}`, JSON.stringify(stored));
      sessionStorage.setItem(this.activeUserKey, session.user.id);
    } else {
      localStorage.setItem('mytexture-session', JSON.stringify(stored));
    }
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
    const userId = this.getSession()?.user?.id;
    if (userId) {
      localStorage.removeItem(`mytexture-session-${userId}`);
      localStorage.removeItem(`mytexture-profile-photo-${userId}`);
      sessionStorage.removeItem(`${this.selectionKey}-${userId}`);
    }
    sessionStorage.removeItem(this.activeUserKey);
    this.clearPendingSignupEmail();
    localStorage.removeItem('mytexture-session');
    localStorage.removeItem('mytexture-profile-photo');
    sessionStorage.removeItem(this.selectionKey);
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
