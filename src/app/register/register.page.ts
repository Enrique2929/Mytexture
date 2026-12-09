import { Component, CUSTOM_ELEMENTS_SCHEMA, inject, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, AuthSelection } from '../auth/auth.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrl: '../login/auth-form.scss',
  imports: [ReactiveFormsModule, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class RegisterPage implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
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
  resendCooldownSeconds = this.auth.getEmailCodeCooldownSeconds();
  awaitingEmailCode = false;
  pendingEmail = '';
  showPassword = false;
  errorMessage = '';
  successMessage = '';
  readonly selection = this.resolveSelection();
  private resendCooldownTimer: number | null = null;

  constructor() {
    this.refreshResendCooldown();
  }

  private resolveSelection(): AuthSelection | null {
    const role = this.route.snapshot.queryParamMap.get('role');
    const gender = this.route.snapshot.queryParamMap.get('gender');
    if ((role === 'usuario' || role === 'dermatologo') && (gender === 'hombre' || gender === 'mujer')) {
      const selection = { role, gender } as AuthSelection;
      this.auth.saveSelection(selection);
      return selection;
    }
    return this.auth.getSelection();
  }

  ngOnDestroy(): void {
    if (this.resendCooldownTimer !== null) window.clearInterval(this.resendCooldownTimer);
  }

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

  get avatarSrc(): string {
    if (this.selection?.role === 'dermatologo') return '/assets/avatar-dermatologo.jpg';
    return this.selection?.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg';
  }

  async submit(): Promise<void> {
    if (this.busy) return;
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
      const normalizedEmail = email.trim().toLowerCase();
      const signedIn = await this.auth.register({ name: name.trim(), age: Number(age), email: normalizedEmail, password, ...this.selection });
      if (signedIn) {
        await this.router.navigateByUrl('/dashboard');
        return;
      }
      this.auth.savePendingSignupEmail(normalizedEmail);
      this.refreshResendCooldown();
      this.pendingEmail = normalizedEmail;
      this.successMessage = `Cuenta creada. Enviamos el código de confirmación a ${this.pendingEmail}.`;
      await this.router.navigate(['/login'], { queryParams: { role: this.selection.role, gender: this.selection.gender } });
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo crear la cuenta.';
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
      await this.auth.verifySignupEmail(this.pendingEmail, this.verificationForm.controls.code.value.trim());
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
      this.refreshResendCooldown();
      this.successMessage = `Enviamos otro código a ${this.pendingEmail}. Revisa también la carpeta de spam.`;
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo reenviar el código.';
    } finally {
      this.resendingCode = false;
    }
  }
}
