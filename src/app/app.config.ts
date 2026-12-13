import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import localeFr from '@angular/common/locales/fr';
import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';
import { apiBaseInterceptor } from './core/api/api-base.interceptor';

registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    // Cookie CSRF renommé : le Django du site du BDE utilise déjà « csrftoken » sur le même domaine.
    provideHttpClient(
      withInterceptors([apiBaseInterceptor]),
      withXsrfConfiguration({ cookieName: 'weekoff_csrftoken', headerName: 'X-CSRFToken' }),
    ),
    { provide: LOCALE_ID, useValue: 'fr' },
  ],
};
