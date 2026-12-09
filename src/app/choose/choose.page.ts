import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, Gender, UserRole } from '../auth/auth.service';

@Component({
  selector: 'app-choose',
  templateUrl: './choose.page.html',
  styleUrl: './choose.page.scss',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class ChoosePage {
  step: 'role' | 'gender' = 'role';
  role: UserRole | null = null;
  gender: Gender | null = null;

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
  ) {}

  back(): void {
    this.step = 'role';
  }

  continue(): void {
    if (this.step === 'role' && this.role) {
      this.step = 'gender';
      return;
    }
    if (this.role && this.gender) {
      this.auth.saveSelection({ role: this.role, gender: this.gender });
      void this.router.navigate(['/login'], { queryParams: { role: this.role, gender: this.gender } });
    }
  }

  chooseRole(role: UserRole): void {
    this.role = role;
  }

  chooseAdmin(): void {
    void this.router.navigate(['/login'], { queryParams: { role: 'admin' } });
  }

  chooseGender(gender: Gender): void {
    this.gender = gender;
  }
}
