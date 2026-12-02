import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrl: '../login/auth-form.scss',
  imports: [ReactiveFormsModule, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class RegisterPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    age: [null as number | null, [Validators.required, Validators.min(13), Validators.max(120)]],
    email: ['', [Validators.required, Validators.email]],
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

  get avatarSrc(): string {
    if (this.selection?.role === 'dermatologo') return '/assets/avatar-dermatologo.jpg';
    return this.selection?.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg';
  }

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    this.errorMessage = '';
    this.successMessage = '';
    if (!this.selection) {
      this.errorMessage = 'Vuelve al inicio para elegir tu rol y género.';
      return;
    }
    if (this.form.invalid) return;
    this.busy = true;
    try {
      const { name, age, email, password } = this.form.getRawValue();
      const signedIn = await this.auth.register({ name: name.trim(), age: Number(age), email: email.trim(), password, ...this.selection });
      if (signedIn) {
        await this.router.navigateByUrl('/dashboard');
        return;
      }
      this.auth.savePendingSignupEmail(email);
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo crear la cuenta.';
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
      await this.router.navigateByUrl('/dashboard');
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo verificar el código.';
    } finally {
      this.busy = false;
    }
  }

  async resendEmailCode(): Promise<void> {
    if (!this.pendingEmail || this.resendingCode) return;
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
