import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';

import { ApiService, EventInfo } from './api.service';

/** Événement en cours, chargé une seule fois. undefined = chargement, null = indisponible. */
@Injectable({ providedIn: 'root' })
export class EventStore {
  readonly event = toSignal<EventInfo | null | undefined>(
    inject(ApiService).currentEvent().pipe(catchError(() => of(null))),
    { initialValue: undefined },
  );
}
