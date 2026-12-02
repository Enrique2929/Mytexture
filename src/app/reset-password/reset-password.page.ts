import { Component, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../auth/auth.service';

@Component({ selector: 'app-reset-password', templateUrl: './reset-password.page.html', styleUrl: '../login/auth-form.scss', imports: [ReactiveFormsModule, RouterLink], schemas: [CUSTOM_ELEMENTS_SCHEMA] })
export class ResetPasswordPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly emailForm = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]] });
  readonly passwordForm = this.fb.nonNullable.group({ password: ['', [Validators.required, Validators.minLength(8)]], confirmPassword: ['', Validators.required] });
  busy = false; errorMessage = ''; successMessage = '';
  get isRecovery(): boolean { return new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'; }
  async sendLink(): Promise<void> { this.emailForm.markAllAsTouched(); this.errorMessage = ''; this.successMessage = ''; if (this.emailForm.invalid) return; this.busy = true; try { await this.auth.requestPasswordReset(this.emailForm.controls.email.value.trim()); this.successMessage = 'Si el correo está registrado, recibirás un enlace para cambiar tu contraseña.'; } catch (error) { this.errorMessage = error instanceof Error ? error.message : 'No se pudo enviar el enlace.'; } finally { this.busy = false; } }
  async updatePassword(): Promise<void> { this.passwordForm.markAllAsTouched(); this.errorMessage = ''; this.successMessage = ''; const { password, confirmPassword } = this.passwordForm.getRawValue(); if (this.passwordForm.invalid) return; if (password !== confirmPassword) { this.errorMessage = 'Las contraseñas no coinciden.'; return; } this.busy = true; try { await this.auth.resetPassword(password); this.successMessage = 'Contraseña actualizada. Ya puedes iniciar sesión.'; await this.router.navigateByUrl('/login'); } catch (error) { this.errorMessage = error instanceof Error ? error.message : 'No se pudo actualizar la contraseña.'; } finally { this.busy = false; } }
}
