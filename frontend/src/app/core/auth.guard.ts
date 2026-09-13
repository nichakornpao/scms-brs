import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/api/auth.service';

/**
 * Functional route guard (Angular 22 style, no NgModule needed). Redirects
 * to /login when there is no stored JWT. Does not itself validate the
 * token against the backend — an expired/invalid token still gets past this
 * guard but is caught by authErrorInterceptor on the first API call.
 */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) return true;

  router.navigate(['/login']);
  return false;
};
