import { Component, CUSTOM_ELEMENTS_SCHEMA, inject, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService, AuthSelection, EmailNotConfirmedError } from '../auth/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrl: './auth-form.scss',
  imports: [ReactiveFormsModule, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class LoginPage implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly initialPendingSignupEmail = this.auth.getPendingSignupEmail();
  readonly adminMode = this.route.snapshot.queryParamMap.get('role') === 'admin';
  readonly form = this.fb.nonNullable.group({
    email: [this.initialPendingSignupEmail ?? '', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly verificationForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6,8}$/)]],
  });
  busy = false;
  sendingLoginCode = false;
  resendingCode = false;
  resendCooldownSeconds = this.auth.getEmailCodeCooldownSeconds();
  awaitingEmailCode = false;
  pendingEmail = '';
  verificationPurpose: 'signup' | 'login' | 'admin' = 'login';
  showPassword = false;
  errorMessage = '';
  successMessage = '';
  readonly selection = this.resolveSelection();

  private resolveSelection(): AuthSelection | null {
    if (this.adminMode) return null;
    const role = this.route.snapshot.queryParamMap.get('role');
    const gender = this.route.snapshot.queryParamMap.get('gender');
    if ((role === 'usuario' || role === 'dermatologo') && (gender === 'hombre' || gender === 'mujer')) {
      const selection = { role, gender } as AuthSelection;
      this.auth.saveSelection(selection);
      return selection;
    }
    const selected = this.auth.getSelection();
    if (selected) return selected;
    const metadata = this.auth.getSession()?.user?.user_metadata ?? {};
    const sessionRole = metadata['role'];
    const sessionGender = metadata['gender'];
    if ((sessionRole === 'usuario' || sessionRole === 'dermatologo') && (sessionGender === 'hombre' || sessionGender === 'mujer')) {
      return { role: sessionRole, gender: sessionGender };
    }
    return null;
  }

  constructor() {
    if (this.initialPendingSignupEmail && this.selection?.role === 'dermatologo') {
      this.pendingEmail = this.initialPendingSignupEmail;
      this.verificationPurpose = 'signup';
      this.awaitingEmailCode = true;
      this.successMessage = `Cuenta creada correctamente. Enviamos el código de confirmación a ${this.pendingEmail}. Escríbelo para activar el acceso.`;
    }
    this.refreshResendCooldown();
  }

  ngOnDestroy(): void {
    if (this.resendCooldownTimer !== null) window.clearInterval(this.resendCooldownTimer);
  }

  private resendCooldownTimer: number | null = null;

  private refreshResendCooldown(): void {
    this.resendCooldownSeconds = this.auth.getEmailCodeCooldownSeconds();
    if (this.resendCooldownSeconds > 0 && this.resendCooldownTimer === null) {
      this.resendCooldownTimer = window.setInterval(() => {
        this.resendCooldownSeconds = this.auth.getEmailCodeCooldownSeconds();
        if (this.resendCooldownSeconds === 0 && this.resendCooldownTimer !== null) {
          window.clearInterval(this.resendCooldownTimer);
          this.resendCooldownTimer = null;
        }
      }, 1000);
    }
  }

  get pendingConfirmationForEmail(): boolean {
    const pendingEmail = this.auth.getPendingSignupEmail();
    return this.selection?.role === 'dermatologo' && !!pendingEmail && pendingEmail === this.form.controls.email.value.trim().toLowerCase();
  }

  get avatarSrc(): string {
    if (this.adminMode) return '/assets/admin-role.png';
    if (this.selection?.role === 'dermatologo') return '/assets/avatar-dermatologo.jpg';
    return this.selection?.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg';
  }

  returnToEmailForm(): void {
    this.awaitingEmailCode = false;
    this.errorMessage = '';
    this.successMessage = '';
  }

  async submit(): Promise<void> {
    if (this.busy) return;
    this.errorMessage = '';
    this.successMessage = '';
    if (this.adminMode) {
      this.form.markAllAsTouched();
      if (this.form.invalid) return;
      this.busy = true;
      this.sendingLoginCode = true;
      this.pendingEmail = this.form.controls.email.value.trim().toLowerCase();
      this.verificationPurpose = 'admin';
      this.awaitingEmailCode = true;
      this.successMessage = `Solicitando el código para ${this.pendingEmail}…`;
      // Let the user enter the OTP as soon as sending starts; some SMTP relays
      // deliver promptly but keep the request open longer than the UI expects.
      this.busy = false;
      try {
        await this.auth.requestAdminLoginCode(this.pendingEmail, this.form.controls.password.value);
        this.refreshResendCooldown();
        this.successMessage = `Cuenta autorizada. Enviamos un código de un solo uso a ${this.pendingEmail}.`;
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : 'No se pudo validar el acceso de administrador.';
        this.successMessage = '';
        this.awaitingEmailCode = false;
      } finally { this.busy = false; this.sendingLoginCode = false; }
      return;
    }
    if (this.selection?.role === 'dermatologo') {
      const emailControl = this.form.controls.email;
      emailControl.markAsTouched();
      if (emailControl.invalid) return;
      const email = emailControl.value.trim().toLowerCase();
      this.busy = true;
      this.sendingLoginCode = true;
      this.pendingEmail = email;
      this.verificationPurpose = 'login';
      this.awaitingEmailCode = true;
      this.successMessage = `Solicitando un código de acceso para ${email}…`;
      try {
        if (this.pendingConfirmationForEmail) {
          this.pendingEmail = email;
          this.verificationPurpose = 'signup';
          this.awaitingEmailCode = true;
          this.successMessage = `Escribe el código de confirmación que enviamos a ${email}.`;
          return;
        }
        await this.auth.requestDermatologistLoginCode(email);
        this.refreshResendCooldown();
        this.successMessage = `Enviamos un código de acceso a ${email}. Revisa también Spam.`;
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : 'No se pudo enviar el código de acceso.';
      } finally {
        this.busy = false;
        this.sendingLoginCode = false;
      }
      return;
    }

    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy = true;
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email.trim(), password);
      this.successMessage = 'Sesión iniciada correctamente. ¡Bienvenido a MyTexture!';
      await this.router.navigateByUrl(this.verificationPurpose === 'admin' ? '/admin' : '/dashboard');
    } catch (error) {
      if (error instanceof EmailNotConfirmedError) {
        this.errorMessage = 'Esta cuenta todavía no está confirmada. Selecciona Dermatólogo para verificar el correo o contacta al administrador de la app.';
      } else {
        this.errorMessage = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
      }
    } finally {
      this.busy = false;
    }
  }

  async verifyEmailCode(): Promise<void> {
    if (this.busy) return;
    this.verificationForm.markAllAsTouched();
    this.errorMessage = '';
    this.successMessage = '';
    if (this.verificationForm.invalid || !this.pendingEmail) return;
    this.busy = true;
    try {
      const code = this.verificationForm.controls.code.value.trim();
      if (this.verificationPurpose === 'signup') await this.auth.verifySignupEmail(this.pendingEmail, code);
      else if (this.verificationPurpose === 'admin') await this.auth.verifyAdminLoginCode(this.pendingEmail, code);
      else await this.auth.verifyDermatologistLoginCode(this.pendingEmail, code);
      this.awaitingEmailCode = false;
      await this.router.navigateByUrl(this.verificationPurpose === 'admin' ? '/admin' : '/dashboard');
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo verificar el código.';
    } finally {
      this.busy = false;
    }
  }

  async resendEmailCode(): Promise<void> {
    if (!this.pendingEmail || this.resendingCode || this.busy) return;
    this.errorMessage = '';
    this.successMessage = '';
    this.resendingCode = true;
    try {
      if (this.verificationPurpose === 'signup') await this.auth.resendSignupCode(this.pendingEmail);
      else if (this.verificationPurpose === 'admin') await this.auth.requestAdminLoginCode(this.pendingEmail, this.form.controls.password.value);
      else await this.auth.requestDermatologistLoginCode(this.pendingEmail);
      this.refreshResendCooldown();
      this.successMessage = `Enviamos otro código a ${this.pendingEmail}. Revisa también Spam.`;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo reenviar el código.';
    } finally {
      this.resendingCode = false;
    }
  }
}
