import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDices, LucideKeyRound, LucideLoaderCircle, LucideShieldCheck, LucideShieldOff, LucideUserPlus, LucideUsers } from '@lucide/angular';

import { ApiService, Controller, errorMessage } from '../../core/api/api.service';

/** Sans caractères ambigus (0/O, 1/l/I) : le mot de passe se dicte ou se recopie sans erreur. */
const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Mot de passe aléatoire lisible, « xxxx-xxxx-xxxx » : 12 caractères tirés au hasard. */
export function generatePassword(): string {
  const values = crypto.getRandomValues(new Uint32Array(12));
  const chars = Array.from(values, (v) => PASSWORD_ALPHABET[v % PASSWORD_ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join('')).join('-');
}

@Component({
  selector: 'app-admin-controllers',
  imports: [DatePipe, ReactiveFormsModule, LucideDices, LucideKeyRound, LucideLoaderCircle, LucideShieldCheck, LucideShieldOff, LucideUserPlus, LucideUsers],
  template: `
    <div class="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <form [formGroup]="form" (ngSubmit)="create()" novalidate class="carte grid content-start gap-4 p-5" aria-labelledby="titre-nouveau">
        <h2 id="titre-nouveau" class="flex items-center gap-2 font-titre text-2xl uppercase">
          <svg lucideUserPlus aria-hidden="true"></svg> Nouveau contrôleur
        </h2>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="c-prenom" class="champ-label">Prénom</label>
            <input id="c-prenom" formControlName="first_name" class="champ" autocomplete="off" />
          </div>
          <div>
            <label for="c-nom" class="champ-label">Nom</label>
            <input id="c-nom" formControlName="last_name" class="champ" autocomplete="off" />
          </div>
        </div>
        <div>
          <label for="c-email" class="champ-label">E-mail (identifiant de connexion)</label>
          <input id="c-email" type="email" formControlName="email" class="champ" autocomplete="off" />
        </div>
        <div>
          <label for="c-mdp" class="champ-label">Mot de passe</label>
          <div class="flex gap-2">
            <input id="c-mdp" type="text" formControlName="password" class="champ font-mono" autocomplete="new-password" spellcheck="false" />
            <button type="button" class="btn btn-blanc shrink-0 px-3" (click)="suggest()" title="Générer un mot de passe" aria-label="Générer un mot de passe">
              <svg lucideDices aria-hidden="true"></svg>
            </button>
          </div>
          <p class="champ-aide">10 caractères au moins. Transmets-le au contrôleur en main propre.</p>
        </div>
        <label class="flex items-start gap-3">
          <input type="checkbox" formControlName="can_scan" class="mt-1 size-5 accent-bleu" />
          <span>Autoriser à scanner et valider les tickets dès maintenant</span>
        </label>
        @if (formError()) { <p class="font-semibold text-erreur" role="alert">{{ formError() }}</p> }
        @if (created()) { <p class="font-semibold text-succes" role="status">{{ created() }}</p> }
        <button type="submit" class="btn btn-jaune" [disabled]="busy()">
          @if (busy()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> } Créer le compte
        </button>
      </form>

      <section class="carte p-5" aria-labelledby="titre-equipe">
        <h2 id="titre-equipe" class="flex items-center gap-2 font-titre text-2xl uppercase">
          <svg lucideUsers aria-hidden="true"></svg> Contrôleurs
          <span class="text-doux">({{ controllers().length }})</span>
        </h2>
        <p class="mt-1 text-sm text-doux">Le retrait du droit de scan prend effet au scan suivant, même si le contrôleur est déjà connecté.</p>
        @if (listError()) { <p class="mt-3 font-semibold text-erreur" role="alert">{{ listError() }}</p> }

        <ul class="mt-4 grid gap-3">
          @for (c of controllers(); track c.id) {
            <li class="border-2 border-trait p-4" [class.bg-papier]="!c.can_scan">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="font-semibold">{{ c.first_name }} {{ c.last_name }}</p>
                  <p class="truncate text-sm text-doux">{{ c.email }}</p>
                  <p class="mt-1 text-xs text-doux">
                    {{ c.served }} repas validé{{ c.served > 1 ? 's' : '' }} ·
                    @if (c.last_login) { dernière connexion le {{ c.last_login | date: 'd MMM à HH:mm' : tz }} } @else { jamais connecté }
                  </p>
                </div>
                @if (c.can_scan) {
                  <span class="badge bg-succes text-blanc"><svg lucideShieldCheck aria-hidden="true" class="size-4"></svg> Peut scanner</span>
                } @else {
                  <span class="badge bg-erreur text-blanc"><svg lucideShieldOff aria-hidden="true" class="size-4"></svg> Droit retiré</span>
                }
              </div>
              <div class="mt-3 flex flex-wrap gap-2">
                <button type="button" class="btn text-base" [class]="c.can_scan ? 'btn-noir' : 'btn-jaune'"
                        [disabled]="pending() === c.id" (click)="setScan(c, !c.can_scan)">
                  @if (pending() === c.id) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> }
                  {{ c.can_scan ? 'Retirer le droit de scan' : 'Redonner le droit de scan' }}
                </button>
                <button type="button" class="btn btn-blanc text-base" (click)="resetting.set(resetting() === c.id ? null : c.id)">
                  <svg lucideKeyRound aria-hidden="true"></svg> Nouveau mot de passe
                </button>
              </div>
              @if (resetting() === c.id) {
                <form [formGroup]="resetForm" (ngSubmit)="resetPassword(c)" class="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                  <label class="sr-only" [attr.for]="'mdp-' + c.id">Nouveau mot de passe de {{ c.first_name }}</label>
                  <input [id]="'mdp-' + c.id" type="text" formControlName="password" class="champ font-mono" autocomplete="new-password" spellcheck="false" />
                  <button type="button" class="btn btn-blanc px-3" (click)="suggestReset()" aria-label="Générer un mot de passe"><svg lucideDices aria-hidden="true"></svg></button>
                  <button type="submit" class="btn btn-jaune text-base" [disabled]="pending() === c.id">Enregistrer</button>
                </form>
              }
              @if (rowMessage()?.id === c.id) {
                <p class="mt-2 text-sm font-semibold" [class]="rowMessage()!.ok ? 'text-succes' : 'text-erreur'" role="status">{{ rowMessage()!.text }}</p>
              }
            </li>
          } @empty {
            <li class="py-6 text-center text-doux">Aucun contrôleur pour l'instant : crée le premier avec le formulaire.</li>
          }
        </ul>
      </section>
    </div>
  `,
  styles: `
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.3rem 0.6rem;
      font-size: 0.8rem;
      font-weight: 700;
    }
  `,
})
export class AdminControllersComponent {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  /** Heure de l'INP-HB (Africa/Abidjan = UTC), au format que DatePipe comprend. */
  protected readonly tz = '+0000';
  protected readonly controllers = signal<Controller[]>([]);
  protected readonly busy = signal(false);
  protected readonly pending = signal<number | null>(null);
  protected readonly resetting = signal<number | null>(null);
  protected readonly formError = signal('');
  protected readonly listError = signal('');
  protected readonly created = signal('');
  protected readonly rowMessage = signal<{ id: number; ok: boolean; text: string } | null>(null);

  protected readonly form = this.fb.group({
    first_name: ['', Validators.required],
    last_name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(10)]],
    can_scan: [true],
  });
  protected readonly resetForm = this.fb.group({ password: ['', [Validators.required, Validators.minLength(10)]] });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.api.controllers().subscribe({
      next: (list) => this.controllers.set(list),
      error: (e) => this.listError.set(errorMessage(e)),
    });
  }

  protected suggest(): void {
    this.form.controls.password.setValue(generatePassword());
  }

  protected suggestReset(): void {
    this.resetForm.controls.password.setValue(generatePassword());
  }

  protected create(): void {
    this.formError.set('');
    this.created.set('');
    if (this.form.invalid) {
      this.formError.set(
        this.form.controls.password.hasError('minlength')
          ? 'Le mot de passe doit contenir au moins 10 caractères.'
          : 'Renseigne le prénom, le nom, un e-mail valide et un mot de passe.',
      );
      return;
    }
    this.busy.set(true);
    this.api.createController(this.form.getRawValue()).subscribe({
      next: (controller) => {
        this.busy.set(false);
        this.controllers.update((list) => sortByName([...list, controller]));
        this.created.set(`Compte créé pour ${controller.first_name} ${controller.last_name} (${controller.email}).`);
        this.form.reset({ first_name: '', last_name: '', email: '', password: '', can_scan: true });
      },
      error: (e) => {
        this.busy.set(false);
        this.formError.set(errorMessage(e));
      },
    });
  }

  protected setScan(controller: Controller, canScan: boolean): void {
    this.update(controller, { can_scan: canScan }, canScan ? 'Droit de scan redonné.' : 'Droit de scan retiré.');
  }

  protected resetPassword(controller: Controller): void {
    if (this.resetForm.invalid) {
      this.rowMessage.set({ id: controller.id, ok: false, text: 'Le mot de passe doit contenir au moins 10 caractères.' });
      return;
    }
    this.update(controller, this.resetForm.getRawValue(), 'Mot de passe modifié. Transmets-le au contrôleur.', () => {
      this.resetting.set(null);
      this.resetForm.reset();
    });
  }

  private update(controller: Controller, change: { can_scan?: boolean; password?: string }, done: string, after?: () => void): void {
    this.pending.set(controller.id);
    this.rowMessage.set(null);
    this.api.updateController(controller.id, change).subscribe({
      next: (updated) => {
        this.pending.set(null);
        this.controllers.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
        this.rowMessage.set({ id: controller.id, ok: true, text: done });
        after?.();
      },
      error: (e) => {
        this.pending.set(null);
        this.rowMessage.set({ id: controller.id, ok: false, text: errorMessage(e) });
      },
    });
  }
}

function sortByName(list: Controller[]): Controller[] {
  return list.sort((a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, 'fr'));
}
