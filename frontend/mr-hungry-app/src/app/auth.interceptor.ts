import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { clearLoggedInUser, getToken } from './auth-session';
import { CartStateService } from './services/cart-state.service';
import { API_URL } from './config';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const cart = inject(CartStateService);

  const token = getToken();
  const isOurApi = req.url.startsWith(API_URL);
  const isAuthCall = req.url.includes('/api/auth/');

  if (token && isOurApi) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // An expired or invalid login: sign out and ask the user to log in again
      if (error.status === 401 && isOurApi && !isAuthCall) {
        clearLoggedInUser();
        cart.clearCart();
        router.navigate(['/login'], { queryParams: { expired: '1' } });
      }
      return throwError(() => error);
    })
  );
};