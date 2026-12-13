import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import {
  LucideCircleCheck,
  LucideDownload,
  LucideLoaderCircle,
  LucideLock,
  LucideTicket,
  LucideTriangleExclamationPoint,
} from '@lucide/angular';
import { catchError, combineLatest, debounceTime, distinctUntilChanged, filter, map, of, startWith, switchMap } from 'rxjs';

import { ApiService, TicketInfo, errorMessage } from '../../../core/api/api.service';
import { EventStore } from '../../../core/api/event.store';
import { cleanName, comparisonKey, isValidPersonName } from '../../../core/identity/normalization';
import { LocalTicket } from '../../../core/storage/local-ticket';
import { PageHead } from '../../../shared/page-head/page-head';
import { TicketView } from '../../../shared/ticket-view/ticket-view';

const personName = (c: AbstractControl): ValidationErrors | null =>
  !c.value || isValidPersonName(c.value) ? null : { personName: true };
const notBlank = (c: AbstractControl): ValidationErrors | null => (cleanName(c.value ?? '') ? null : { required: true });

const MESSAGES: Record<string, string> = {
  required: 'Champ obligatoire.',
  personName: 'Lettres, espaces, tirets et apostrophes uniquement.',
  requiredTrue: "Coche cette case pour pouvoir t'enregistrer.",
};

const FINAL_MESSAGES: Record<string, { title: string; text: string }> = {
  consumed: { title: 'Ticket utilisé', text: 'Ton plat a été remis. Garde ton numéro pour la tombola !' },
  rejected: { title: 'Ticket désactivé', text: "Rapproche-toi de l'équipe d'organisation." },
  revoked: { title: 'Ticket désactivé', text: "Rapproche-toi de l'équipe d'organisation." },
  expired: { title: 'Ticket expiré', text: "L'événement est terminé." },
};

type Ticket =
  | { kind: 'loading' }
  | { kind: 'unknown' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; info: TicketInfo };

@Component({
  selector: 'app-tickets',
  imports: [
    ReactiveFormsModule,
    PageHead,
    TicketView,
    LucideCircleCheck,
    LucideDownload,
    LucideLoaderCircle,
    LucideLock,
    LucideTicket,
    LucideTriangleExclamationPoint,
  ],
  template: `
    <app-page-head title="Enregistrement" lead="Un QR code, un plat, un numéro de tombola" />

    <section class="mx-auto max-w-3xl px-4 pt-10 pb-16 sm:px-8">
      @if (token()) {
        @switch (ticket().kind) {
          @case ('loading') {
            <p class="flex items-center gap-2 text-doux"><svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> Chargement de ton ticket…</p>
          }
          @case ('unknown') {
            <div class="carte p-6">
              <p class="font-titre text-3xl text-accent uppercase">Ticket non reconnu</p>
              <p class="mt-3">Le ticket gardé sur ce téléphone n'est plus reconnu. Rapproche-toi de l'équipe d'organisation.</p>
            </div>
          }
          @case ('error') {
            <p class="carte p-6 text-erreur" role="alert">{{ ticketError() }}</p>
            <button type="button" class="btn btn-blanc mt-5" (click)="loadTicket()">Réessayer</button>
          }
          @case ('ready') {
            @if (ticketInfo(); as t) {
              @if (fresh()) {
                <p class="apparait flex items-center gap-2 font-titre text-3xl text-succes uppercase">
                  <svg lucideCircleCheck aria-hidden="true" class="size-8"></svg> Enregistrement réussi !
                </p>
              }
              <p class="mt-2 text-lg"><strong>{{ t.last_name }} {{ t.first_name }}</strong> · {{ t.school }} · {{ t.promotion }}</p>

              @if (t.raffle_number) {
                <p class="mt-5 bg-ambre px-5 py-4 text-noir">
                  <span class="block font-semibold">Ton numéro de tombola</span>
                  <span class="font-titre text-5xl leading-tight break-all sm:text-6xl">{{ t.raffle_number }}</span>
                </p>
              }

              @if (t.status === 'active') {
                <div class="my-6 flex gap-3 border-l-4 border-flamme bg-charbon p-4" role="alert">
                  <svg lucideDownload aria-hidden="true" class="mt-0.5 shrink-0 text-flamme"></svg>
                  <div>
                    <p class="font-semibold">Conserve bien ce ticket.</p>
                    <p class="mt-1">
                      Son QR code donne droit à un seul plat. Télécharge-le maintenant et présente-le le soir de The Pulse.
                    </p>
                  </div>
                </div>
                <app-ticket-view [token]="token()" />
              } @else {
                <div class="carte mt-6 p-6">
                  <p class="font-titre text-3xl text-accent uppercase">{{ finalMessage(t.status).title }}</p>
                  <p class="mt-2">{{ finalMessage(t.status).text }}</p>
                </div>
              }
            }
          }
        }
      } @else if (locked()) {
        <div class="carte flex gap-4 p-6">
          <svg lucideLock aria-hidden="true" class="size-8 shrink-0 text-accent"></svg>
          <div>
            <p class="font-titre text-3xl text-accent uppercase">Déjà enregistré</p>
            <p class="mt-2">{{ lockMessage() }}</p>
          </div>
        </div>
      } @else if (event() === undefined) {
        <p class="text-doux">Chargement…</p>
      } @else if (!event()?.registration_open) {
        <div class="carte p-6">
          <p class="flex items-center gap-2 font-titre text-3xl text-accent uppercase">
            <svg lucideTicket aria-hidden="true" class="size-8"></svg> Bientôt ouvert
          </p>
          <p class="mt-2">L'enregistrement n'est pas encore ouvert. Reviens ici dès l'annonce de l'organisation.</p>
        </div>
      } @else {
        <p class="text-lg">
          Renseigne tes informations pour recevoir ton ticket.
          Un seul enregistrement est possible par téléphone : vérifie-les bien.
        </p>

        <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="mt-8 grid gap-5 sm:grid-cols-2">
          <div>
            <label for="last_name" class="champ-label">Nom</label>
            <input id="last_name" formControlName="last_name" class="champ" autocomplete="family-name"
                   [attr.aria-invalid]="invalid('last_name')" />
            @if (invalid('last_name')) { <p class="champ-erreur">{{ error('last_name') }}</p> }
            @else if (preview('last_name'); as p) { <p class="champ-aide">Enregistré ainsi : {{ p }}</p> }
          </div>
          <div>
            <label for="first_name" class="champ-label">Prénoms</label>
            <input id="first_name" formControlName="first_name" class="champ" autocomplete="given-name"
                   [attr.aria-invalid]="invalid('first_name')" />
            @if (invalid('first_name')) { <p class="champ-erreur">{{ error('first_name') }}</p> }
            @else if (preview('first_name'); as p) { <p class="champ-aide">Enregistré ainsi : {{ p }}</p> }
          </div>

          @if (nameWarning()) {
            <p class="flex gap-2 border-l-4 border-ambre bg-charbon p-4 sm:col-span-2" role="status">
              <svg lucideTriangleExclamationPoint aria-hidden="true" class="mt-0.5 shrink-0 text-ambre"></svg>
              {{ nameWarning() }}
            </p>
          }

          <div>
            <label for="school" class="champ-label">École</label>
            <input id="school" formControlName="school" class="champ" autocomplete="organization"
                   [attr.aria-invalid]="invalid('school')" />
            @if (invalid('school')) { <p class="champ-erreur">{{ error('school') }}</p> }
          </div>
          <div>
            <label for="promotion" class="champ-label">Classe</label>
            <input id="promotion" formControlName="promotion" class="champ" autocomplete="off"
                   [attr.aria-invalid]="invalid('promotion')" />
            @if (invalid('promotion')) { <p class="champ-erreur">{{ error('promotion') }}</p> }
          </div>

          <div class="sm:col-span-2">
            <label class="flex items-start gap-3">
              <input type="checkbox" formControlName="consent" class="mt-1 size-5 shrink-0 accent-flamme" />
              <span>
                J'accepte que mes nom, prénoms, école et classe soient utilisés par le BDE INP-HB uniquement pour
                l'organisation de The Pulse 2 et de sa tombola.
              </span>
            </label>
            @if (invalid('consent')) { <p class="champ-erreur">{{ error('consent') }}</p> }
          </div>

          @if (submitError()) {
            <p class="border-l-4 border-erreur bg-charbon p-4 font-semibold text-erreur sm:col-span-2" role="alert">{{ submitError() }}</p>
          }

          <div class="sm:col-span-2">
            <button type="submit" class="btn btn-feu w-full text-xl sm:w-auto" [disabled]="submitting()">
              @if (submitting()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> Enregistrement… }
              @else { M'enregistrer }
            </button>
          </div>
        </form>
      }
    </section>
  `,
})
export class Tickets {
  private readonly api = inject(ApiService);
  private readonly store = inject(LocalTicket);
  protected readonly event = inject(EventStore).event;

  protected readonly token = signal(this.store.get() ?? '');
  protected readonly locked = signal(this.store.isRegistered());
  protected readonly lockMessage = signal(
    "Ce téléphone a déjà servi à un enregistrement. Retrouve ton ticket dans l'image ou le PDF téléchargé.",
  );
  protected readonly ticket = signal<Ticket>({ kind: 'loading' });
  protected readonly fresh = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    last_name: ['', [Validators.required, personName]],
    first_name: ['', [Validators.required, personName]],
    school: ['', [Validators.required, notBlank]],
    promotion: ['', [Validators.required, notBlank]],
    consent: [false, Validators.requiredTrue],
  });

  protected readonly submitting = signal(false);
  protected readonly submitError = signal('');

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), {
    requireSync: true,
  });

  /** Homonymes signalés pendant la saisie, sans jamais bloquer. */
  protected readonly nameWarning = toSignal(
    combineLatest([this.form.controls.last_name.valueChanges, this.form.controls.first_name.valueChanges]).pipe(
      debounceTime(500),
      filter(([last, first]) => isValidPersonName(last) && isValidPersonName(first)),
      map(([last, first]) => [cleanName(last), cleanName(first)] as const),
      distinctUntilChanged((a, b) => comparisonKey(a.join(' ')) === comparisonKey(b.join(' '))),
      switchMap(([last, first]) => this.api.checkName(last, first).pipe(catchError(() => of({ warning: null })))),
      map((response) => response.warning),
    ),
    { initialValue: null },
  );

  constructor() {
    if (this.token()) this.loadTicket();
  }

  protected loadTicket(): void {
    this.ticket.set({ kind: 'loading' });
    this.api.ticketStatus(this.token()).subscribe({
      next: (info) => this.ticket.set({ kind: 'ready', info }),
      error: (e: unknown) =>
        this.ticket.set(
          e instanceof HttpErrorResponse && e.status === 404 ? { kind: 'unknown' } : { kind: 'error', message: errorMessage(e) },
        ),
    });
  }

  protected ticketInfo(): TicketInfo | null {
    const t = this.ticket();
    return t.kind === 'ready' ? t.info : null;
  }

  protected ticketError(): string {
    const t = this.ticket();
    return t.kind === 'error' ? t.message : '';
  }

  protected finalMessage(status: string) {
    return FINAL_MESSAGES[status] ?? FINAL_MESSAGES['revoked'];
  }

  protected preview(field: 'last_name' | 'first_name'): string {
    const raw = this.values()[field] ?? '';
    const cleaned = cleanName(raw);
    return cleaned && cleaned !== raw && isValidPersonName(cleaned) ? cleaned : '';
  }

  protected invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  protected error(field: keyof typeof this.form.controls): string {
    const errors = this.form.controls[field].errors ?? {};
    if (errors['server']) return errors['server'];
    return MESSAGES[Object.keys(errors)[0]] ?? 'Valeur invalide.';
  }

  protected submit(): void {
    this.submitError.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.submitError.set('Vérifie les champs signalés en rouge.');
      return;
    }
    this.submitting.set(true);
    this.api.register({ ...this.form.getRawValue(), device_hash: this.store.deviceId() }).subscribe({
      next: (result) => {
        this.store.save(result.token);
        this.fresh.set(true);
        this.token.set(result.token);
        this.loadTicket();
        window.scrollTo({ top: 0 });
      },
      error: (e: unknown) => {
        this.submitting.set(false);
        this.handleError(e);
      },
    });
  }

  private handleError(e: unknown): void {
    const body = e instanceof HttpErrorResponse ? e.error : null;
    if (e instanceof HttpErrorResponse && e.status === 400 && body && typeof body === 'object' && !('code' in body)) {
      for (const [field, messages] of Object.entries(body as Record<string, string[]>)) {
        const control = this.form.get(field);
        if (control) {
          control.setErrors({ server: Array.isArray(messages) ? messages[0] : String(messages) });
          control.markAsTouched();
        }
      }
      this.submitError.set('Vérifie les champs signalés en rouge.');
      return;
    }
    if ((body as { code?: string } | null)?.code === 'device_already_registered') {
      // Le serveur a reconnu l'appareil : on verrouille aussi côté navigateur.
      this.store.markRegistered();
      this.lockMessage.set(errorMessage(e));
      this.locked.set(true);
      return;
    }
    this.submitError.set(errorMessage(e));
  }
}
