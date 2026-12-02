import type { Routes } from '@angular/router';
import { signedInGuard } from './auth/auth.guard';
import { adminGuard } from './auth/admin.guard';

export const routes: Routes = [
  { path: 'choose', loadComponent: () => import('./choose/choose.page').then((m) => m.ChoosePage) },
  { path: 'login', loadComponent: () => import('./login/login.page').then((m) => m.LoginPage) },
  { path: 'register', loadComponent: () => import('./register/register.page').then((m) => m.RegisterPage) },
  { path: 'home', loadComponent: () => import('./home/home.page').then((m) => m.HomePage) },
  { path: 'dashboard', canActivate: [signedInGuard], loadComponent: () => import('./dashboard/dashboard.page').then((m) => m.DashboardPage) },
  { path: 'admin', canActivate: [adminGuard], loadComponent: () => import('./admin/admin.page').then((m) => m.AdminPage) },
  { path: 'revision-sanciones', canActivate: [signedInGuard], loadComponent: () => import('./admin/sanction-reviews.page').then((m) => m.SanctionReviewsPage) },
  { path: 'reset-password', loadComponent: () => import('./reset-password/reset-password.page').then((m) => m.ResetPasswordPage) },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: '**', redirectTo: 'home' },
];
