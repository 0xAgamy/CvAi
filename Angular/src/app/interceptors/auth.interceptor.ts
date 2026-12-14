import { inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

/**
 * Attaches the access token to API requests and, on a 401, tries one
 * refresh-token rotation before retrying the original request once.
 * Auth endpoints themselves (login/refresh/...) are excluded both from
 * the header and from the retry logic to avoid loops.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  const isAuthEndpoint = req.url.includes('/auth/');

  let request = req;
  if (isApiRequest && !isAuthEndpoint && auth.accessToken) {
    request = req.clone({
      setHeaders: { Authorization: `Bearer ${auth.accessToken}` },
    });
  }

  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      const alreadyRetried = req.headers.has('X-Auth-Retry');
      if (
        error.status !== 401 ||
        !isApiRequest ||
        isAuthEndpoint ||
        alreadyRetried
      ) {
        return throwError(() => error);
      }

      return from(auth.refreshAccessToken()).pipe(
        switchMap((refreshed) => {
          if (!refreshed || !auth.accessToken) {
            auth.logout();
            return throwError(() => error);
          }

          const headers = req.headers
            .set('Authorization', `Bearer ${auth.accessToken}`)
            .set('X-Auth-Retry', '1');
          return next(req.clone({ headers }));
        }),
      );
    }),
  );
};
