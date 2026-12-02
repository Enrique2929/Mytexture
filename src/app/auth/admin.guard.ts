import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { DashboardDataService } from '../dashboard/dashboard-data.service';

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const data = inject(DashboardDataService);
  if (!auth.getSession()?.access_token) return router.createUrlTree(['/login']);
  try { return await data.rpc<boolean>('is_platform_admin', {}) ? true : router.createUrlTree(['/dashboard']); }
  catch { return router.createUrlTree(['/dashboard']); }
};
