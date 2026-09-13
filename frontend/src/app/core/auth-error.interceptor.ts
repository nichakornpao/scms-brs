import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/api/auth.service';

/**
 * Global handling for an expired/invalid session (Phase 6, PART 7): on a
 * 401 from any API call, clear the stored token and send the user back to
 * /login. A 403 is NOT handled here — it means "logged in but not allowed",
 * which is a per-page concern (e.g. Plot Detail shows "no permission"
 * instead of crashing); this interceptor still lets that error propagate.
 */
export const authErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return next(req).pipe(
    catchError((err) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.includes('/auth/login')) {
        auth.logout();
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
