import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { LucideLoaderCircle, LucidePencil, LucideSearch, LucideTicket, LucideUsers } from '@lucide/angular';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, merge, of, startWith, switchMap, tap } from 'rxjs';

import { ApiService, ParticipantPage, ParticipantRow, RaffleSettings, errorMessage } from '../../core/api/api.service';

/** Même règle que le serveur (participants/raffle.py), pour l'aperçu pendant la saisie. */
export function previewNumber(prefix: string, digits: number, next: number): string {
  return prefix.replace(/\s/g, '').toUpperCase() + String(next || 0).padStart(digits || 1, '0');
}

/** Tombola : format des prochains numéros, recherche d'un participant, numéro personnalisé. */
@Component({
  selector: 'app-admin-raffle',
  imports: [ReactiveFormsModule, LucideLoaderCircle, LucidePencil, LucideSearch, LucideTicket, LucideUsers],
  template: `
    <div class="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate class="carte grid content-start gap-4 p-5" aria-labelledby="titre-format">
        <h2 id="titre-format" class="flex items-center gap-2 font-titre text-2xl uppercase">
          <svg lucideTicket aria-hidden="true"></svg> Numéros de tombola
        </h2>
        <p class="bg-ambre px-4 py-5 text-center">
          <span class="block text-sm font-semibold">Prochain numéro donné</span>
          <output class="block font-titre text-4xl leading-tight break-all">{{ preview() }}</output>
        </p>
        <div>
          <label for="t-prefixe" class="champ-label">Préfixe</label>
          <input id="t-prefixe" formControlName="prefix" class="champ uppercase" maxlength="10" autocomplete="off" spellcheck="false" />
          <p class="champ-aide">Lettres, chiffres et tirets. Peut rester vide.</p>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="t-chiffres" class="champ-label">Nombre de chiffres</label>
            <input id="t-chiffres" type="number" min="1" max="6" formControlName="digits" class="champ" />
          </div>
          <div>
            <label for="t-suivant" class="champ-label">Prochain numéro</label>
            <input id="t-suivant" type="number" min="1" max="999999" formControlName="next" class="champ" />
          </div>
        </div>
        <p class="text-sm text-doux">Ces réglages s'appliquent aux prochains enregistrements. Les numéros déjà donnés ne changent pas.</p>
        @if (formMessage(); as m) { <p class="font-semibold" [class]="m.ok ? 'text-succes' : 'text-erreur'" role="status">{{ m.text }}</p> }
        <button type="submit" class="btn btn-feu" [disabled]="busy()">
          @if (busy()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> } Enregistrer le format
        </button>
      </form>

      <section class="carte min-w-0 p-5" aria-labelledby="titre-participants">
        <h2 id="titre-participants" class="flex items-center gap-2 font-titre text-2xl uppercase">
          <svg lucideUsers aria-hidden="true"></svg> Participants
          @if (page(); as p) { <span class="text-doux">({{ p.count }})</span> }
        </h2>
        <label for="t-recherche" class="champ-label mt-4">Rechercher un nom, une école ou un numéro de tombola</label>
        <div class="relative">
          <svg lucideSearch aria-hidden="true" class="absolute top-3.5 left-3 size-5 text-doux"></svg>
          <input id="t-recherche" type="search" [formControl]="search" class="champ !pl-11" autocomplete="off" />
        </div>
        @if (listError()) { <p class="mt-3 font-semibold text-erreur" role="alert">{{ listError() }}</p> }

        <ul class="mt-4 divide-y divide-trait">
          @for (p of page()?.items ?? []; track p.id) {
            <li class="py-3">
              <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <div class="min-w-0">
                  <p class="font-semibold break-words">{{ p.last_name }} {{ p.first_name }}</p>
                  <p class="text-sm text-doux">{{ p.school }} · {{ p.promotion }} · {{ p.served ? 'plat remis' : 'pas encore servi' }}</p>
                </div>
                @if (editing() !== p.id) {
                  <p class="flex items-center gap-2">
                    <span class="bg-ambre px-3 py-1 font-titre text-xl">{{ p.raffle_number ?? 'Aucun' }}</span>
                    <button type="button" class="cursor-pointer p-2 hover:text-accent" (click)="edit(p)"
                            [attr.aria-label]="'Changer le numéro de ' + p.first_name + ' ' + p.last_name">
                      <svg lucidePencil aria-hidden="true" class="size-5"></svg>
                    </button>
                  </p>
                }
              </div>
              @if (editing() === p.id) {
                <form (ngSubmit)="saveNumber(p)" [formGroup]="numberForm" class="mt-3 flex flex-wrap gap-2">
                  <label class="sr-only" [attr.for]="'num-' + p.id">Numéro de tombola de {{ p.first_name }} {{ p.last_name }}</label>
                  <input [id]="'num-' + p.id" formControlName="raffle_number" class="champ min-w-40 flex-1 basis-40 uppercase" maxlength="20" autocomplete="off" spellcheck="false" />
                  <button type="submit" class="btn btn-feu !text-lg" [disabled]="busy()">Enregistrer</button>
                  <button type="button" class="btn btn-blanc !text-lg" (click)="editing.set(null)">Annuler</button>
                  <p class="w-full text-sm text-doux">Si la personne a déjà téléchargé son ticket, demande-lui de le télécharger à nouveau : l'ancienne image garde l'ancien numéro.</p>
                </form>
              }
              @if (rowMessage()?.id === p.id) {
                <p class="mt-2 text-sm font-semibold" [class]="rowMessage()!.ok ? 'text-succes' : 'text-erreur'" role="status">{{ rowMessage()!.text }}</p>
              }
            </li>
          } @empty {
            @if (page()) { <li class="py-6 text-center text-doux">{{ search.value ? 'Aucun participant ne correspond.' : "Personne n'est encore enregistré." }}</li> }
          }
        </ul>
        @if (pages() > 1) {
          <nav class="mt-4 flex items-center justify-between gap-3" aria-label="Pages de participants">
            <button type="button" class="btn btn-blanc !text-lg" [disabled]="page()!.page <= 1" (click)="go(page()!.page - 1)">Précédent</button>
            <span>Page {{ page()!.page }} sur {{ pages() }}</span>
            <button type="button" class="btn btn-blanc !text-lg" [disabled]="page()!.page >= pages()" (click)="go(page()!.page + 1)">Suivant</button>
          </nav>
        }
      </section>
    </div>
  `,
})
export class AdminRaffleComponent {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly pageRequest = new Subject<number>();

  protected readonly form = this.fb.group({ prefix: [''], digits: [4], next: [1] });
  protected readonly search = this.fb.control('');
  protected readonly numberForm = this.fb.group({ raffle_number: [''] });

  protected readonly busy = signal(false);
  protected readonly editing = signal<string | null>(null);
  protected readonly page = signal<ParticipantPage | null>(null);
  protected readonly listError = signal('');
  protected readonly formMessage = signal<{ ok: boolean; text: string } | null>(null);
  protected readonly rowMessage = signal<{ id: string; ok: boolean; text: string } | null>(null);
  protected readonly pages = computed(() => {
    const p = this.page();
    return p ? Math.ceil(p.count / p.page_size) : 0;
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { requireSync: true });
  protected readonly preview = computed(() => {
    const v = this.values();
    return previewNumber(v.prefix ?? '', v.digits ?? 1, v.next ?? 1);
  });

  constructor() {
    this.api.raffle().subscribe({
      next: (settings) => this.fill(settings),
      error: (e) => this.formMessage.set({ ok: false, text: errorMessage(e) }),
    });
    const typed = this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), map(() => 1));
    merge(typed, this.pageRequest)
      .pipe(
        startWith(1),
        tap(() => this.listError.set('')),
        // Une recherche plus récente annule la précédente : jamais un résultat en retard à l'écran.
        switchMap((page) =>
          this.api.participants(this.search.value, page).pipe(
            catchError((e: unknown) => {
              this.listError.set(errorMessage(e));
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => {
        if (page) this.page.set(page);
      });
  }

  protected go(page: number): void {
    this.pageRequest.next(page);
  }

  protected save(): void {
    this.busy.set(true);
    this.formMessage.set(null);
    this.api.setRaffle(this.form.getRawValue()).subscribe({
      next: (settings) => {
        this.busy.set(false);
        this.fill(settings);
        this.formMessage.set({ ok: true, text: `Enregistré. Prochain numéro : ${settings.preview}.` });
      },
      error: (e) => {
        this.busy.set(false);
        this.formMessage.set({ ok: false, text: errorMessage(e) });
      },
    });
  }

  protected edit(person: ParticipantRow): void {
    this.rowMessage.set(null);
    this.numberForm.setValue({ raffle_number: person.raffle_number ?? '' });
    this.editing.set(person.id);
  }

  protected saveNumber(person: ParticipantRow): void {
    this.busy.set(true);
    this.rowMessage.set(null);
    this.api.setRaffleNumber(person.id, this.numberForm.getRawValue().raffle_number).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.editing.set(null);
        this.page.update((p) => p && { ...p, items: p.items.map((i) => (i.id === updated.id ? updated : i)) });
        this.rowMessage.set({ id: person.id, ok: true, text: 'Numéro modifié.' });
      },
      error: (e) => {
        this.busy.set(false);
        this.rowMessage.set({ id: person.id, ok: false, text: errorMessage(e) });
      },
    });
  }

  private fill(settings: RaffleSettings): void {
    this.form.setValue({ prefix: settings.prefix, digits: settings.digits, next: settings.next });
  }
}
