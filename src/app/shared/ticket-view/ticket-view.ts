import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { LucideDownload, LucideLoaderCircle } from '@lucide/angular';

import { ApiService, errorMessage } from '../../core/api/api.service';
import { saveBlob } from '../../core/download';

/** Affiche le ticket officiel généré par Django et propose ses téléchargements. */
@Component({
  selector: 'app-ticket-view',
  imports: [LucideDownload, LucideLoaderCircle],
  template: `
    <div class="carte mx-auto max-w-sm p-3">
      @if (imageUrl(); as url) {
        <img [src]="url" alt="Ton ticket The Pulse 2 avec son QR code et ton numéro de tombola" class="w-full" width="1000" height="1800" />
      } @else if (error()) {
        <p class="p-4 text-erreur">{{ error() }}</p>
      } @else {
        <p class="flex items-center gap-2 p-6 text-doux">
          <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> Préparation du ticket…
        </p>
      }
    </div>
    <div class="mx-auto mt-5 grid max-w-sm gap-3 sm:grid-cols-2">
      <button type="button" class="btn btn-feu" (click)="download('png')" [disabled]="busy()">
        <svg lucideDownload aria-hidden="true"></svg> Image PNG
      </button>
      <button type="button" class="btn btn-blanc" (click)="download('pdf')" [disabled]="busy()">
        <svg lucideDownload aria-hidden="true"></svg> PDF
      </button>
    </div>
  `,
})
export class TicketView {
  readonly token = input.required<string>();

  private readonly api = inject(ApiService);
  protected readonly imageUrl = signal<string | null>(null);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  constructor() {
    effect((onCleanup) => {
      const subscription = this.api.renderTicket(this.token(), 'png').subscribe({
        next: (blob) => this.imageUrl.set(URL.createObjectURL(blob)),
        error: (e) => this.error.set(errorMessage(e)),
      });
      onCleanup(() => subscription.unsubscribe());
    });
    inject(DestroyRef).onDestroy(() => {
      const url = this.imageUrl();
      if (url) URL.revokeObjectURL(url);
    });
  }

  protected download(format: 'png' | 'pdf'): void {
    this.busy.set(true);
    this.api.renderTicket(this.token(), format).subscribe({
      next: (blob) => {
        saveBlob(blob, `ticket-the-pulse.${format}`);
        this.busy.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}
