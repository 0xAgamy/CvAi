import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Allows navigation when a session (access + refresh token) is stored.
 * An expired access token is fine here: the auth interceptor refreshes
 * it on the next API call. Otherwise redirects to /login, remembering
 * the attempted URL so login can send the user back.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};
