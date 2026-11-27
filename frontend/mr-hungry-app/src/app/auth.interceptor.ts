import { HttpInterceptorFn } from '@angular/common/http';
import { getToken } from './auth-session';

const API_URL = 'http://localhost:5000';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = getToken();

  // Only attach the token to our own backend
  if (token && req.url.startsWith(API_URL)) {
    req = req.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }

  return next(req);
};