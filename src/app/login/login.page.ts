import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService, EmailNotConfirmedError } from '../auth/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrl: './auth-form.scss',
  imports: [ReactiveFormsModule, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly initialPendingSignupEmail = this.auth.getPendingSignupEmail();
  readonly form = this.fb.nonNullable.group({
    email: [this.initialPendingSignupEmail ?? '', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly verificationForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^\d{6,8}$/)]],
  });
  busy = false;
  resendingCode = false;
  awaitingEmailCode = false;
  pendingEmail = '';
  showPassword = false;
  errorMessage = '';
  successMessage = '';
  readonly selection = this.auth.getSelection();

  constructor() {
    if (this.initialPendingSignupEmail) {
      this.successMessage = `Cuenta creada correctamente. Enviamos el código de confirmación a ${this.initialPendingSignupEmail}. Escribe tu contraseña y continúa para ingresar el código.`;
    }
  }

  get pendingConfirmationForEmail(): boolean {
    const pendingEmail = this.auth.getPendingSignupEmail();
    return this.selection?.role === 'dermatologo' && !!pendingEmail && pendingEmail === this.form.controls.email.value.trim().toLowerCase();
  }

  get avatarSrc(): string {
    if (this.selection?.role === 'dermatologo') return '/assets/avatar-dermatologo.jpg';
    return this.selection?.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg';
  }

  showEmailCodeForm(): void {
    if (this.selection?.role !== 'dermatologo') {
      this.errorMessage = 'La cuenta de usuario no necesita confirmación por correo. Inicia sesión con tu correo y contraseña.';
      return;
    }
    const emailControl = this.form.controls.email;
    emailControl.markAsTouched();
    this.errorMessage = '';
    this.successMessage = '';
    if (emailControl.invalid) {
      this.errorMessage = 'Escribe primero el correo que usaste para crear la cuenta.';
      return;
    }
    this.pendingEmail = emailControl.value.trim();
    this.awaitingEmailCode = true;
    this.successMessage = `Si la cuenta aún no está confirmada, escribe el código enviado a ${this.pendingEmail} o solicita otro.`;
  }

  returnToPasswordForm(): void {
    this.awaitingEmailCode = false;
    this.errorMessage = '';
    this.successMessage = '';
  }

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    this.errorMessage = '';
    this.successMessage = '';
    if (this.form.invalid) return;
    this.busy = true;
    try {
      const { email, password } = this.form.getRawValue();
      if (this.pendingConfirmationForEmail) {
        this.pendingEmail = email.trim();
        this.awaitingEmailCode = true;
        this.successMessage = `La cuenta está creada. Introduce el código enviado a ${this.pendingEmail}; después se validará tu contraseña y se iniciará la sesión.`;
        return;
      }
      await this.auth.login(email.trim(), password);
      this.successMessage = 'Sesión iniciada correctamente. ¡Bienvenido a MyTexture!';
      await this.router.navigateByUrl('/dashboard');
    } catch (error) {
      if (error instanceof EmailNotConfirmedError) {
        if (this.selection?.role === 'dermatologo') {
          this.pendingEmail = this.form.controls.email.value.trim();
          this.awaitingEmailCode = true;
          this.successMessage = `La cuenta ya está creada, pero falta confirmar ${this.pendingEmail}. Escribe el código enviado a ese correo.`;
        } else {
          this.errorMessage = 'Esta cuenta todavía no está confirmada. Selecciona Dermatólogo para verificar el correo o contacta al administrador de la app.';
        }
      } else {
        this.errorMessage = error instanceof Error ? error.message : 'No se pudo iniciar sesión.';
      }
    } finally {
      this.busy = false;
    }
  }

  async verifyEmailCode(): Promise<void> {
    this.verificationForm.markAllAsTouched();
    this.errorMessage = '';
    this.successMessage = '';
    if (this.verificationForm.invalid || !this.pendingEmail) return;
    this.busy = true;
    try {
      await this.auth.verifySignupEmail(this.pendingEmail, this.verificationForm.controls.code.value.trim());
      this.awaitingEmailCode = false;
      const { email, password } = this.form.getRawValue();
      try {
        await this.auth.login(email.trim(), password);
      } catch (error) {
        this.auth.logout();
        throw error;
      }
      await this.router.navigateByUrl('/dashboard');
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
      await this.auth.resendSignupCode(this.pendingEmail);
      this.successMessage = `Enviamos otro código a ${this.pendingEmail}. Revisa también la carpeta de spam.`;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo reenviar el código.';
    } finally {
      this.resendingCode = false;
    }
  }
}
