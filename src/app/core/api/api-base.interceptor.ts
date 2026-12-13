import { HttpInterceptorFn } from '@angular/common/http';

import { API_BASE } from './api-base';

/** Les services écrivent '/api/...' ; le préfixe de déploiement est ajouté ici, en un seul endroit. */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) =>
  next(API_BASE && req.url.startsWith('/api/') ? req.clone({ url: API_BASE + req.url }) : req);
