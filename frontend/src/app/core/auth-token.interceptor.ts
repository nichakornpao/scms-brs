import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

/**
 * Attaches the stored JWT (if any) as a Bearer token, but only to requests
 * going to this app's own backend API. Standalone Angular 22 functional
 * interceptor — no NgModule, no class needed. Paired with
 * auth-error.interceptor.ts for the 401-redirect side (every route has
 * enforced authRequired since Phase 6/7).
 *
 * Phase 10 hardening: scoped to `environment.apiBaseUrl` so the token is
 * never attached to some future third-party HttpClient call by accident —
 * every *.service.ts already only calls this app's own API, so this is a
 * defensive boundary, not a behavior change for anything that exists today.
 */
export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('scms_token');
  if (!token || !req.url.startsWith(environment.apiBaseUrl)) return next(req);

  return next(
    req.clone({
      setHeaders: { Authorization: `Bearer ${token}` },
    })
  );
};
