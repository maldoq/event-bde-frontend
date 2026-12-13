import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDownload, LucideLoaderCircle, LucideLogOut, LucideQrCode, LucideTicket } from '@lucide/angular';
import { switchMap } from 'rxjs';

import { AdminEvent, ApiService, StaffUser, errorMessage } from '../../core/api/api.service';
import { saveBlob } from '../../core/download';
import { AdminControllersComponent } from './admin-controllers';
import { AdminRaffleComponent } from './admin-raffle';
import { AdminStatsComponent } from './admin-stats';

type Session = { kind: 'checking' } | { kind: 'anonymous' } | { kind: 'staff'; user: StaffUser };
type Tab = 'dashboard' | 'raffle' | 'controllers';

/**
 * Espace administrateur : inscriptions, tombola, affiche dont le QR mène à l'accueil, statistiques,
 * et gestion des contrôleurs (création, droit de scan accordé ou retiré).
 */
@Component({
  selector: 'app-admin',
  imports: [ReactiveFormsModule, RouterLink, AdminControllersComponent, AdminRaffleComponent, AdminStatsComponent, LucideDownload, LucideLoaderCircle, LucideLogOut, LucideQrCode, LucideTicket],
  host: { class: 'clair block min-h-dvh bg-papier text-encre' },
  template: `
    <header class="bg-noir text-blanc border-b-4 border-flamme">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
        <a routerLink="/" class="flex items-center gap-3" aria-label="Retour au site">
          <img src="brand/logo-pulse.webp" alt="" class="h-12 w-auto" width="51" height="48" />
          <span class="font-titre text-2xl uppercase">Administration</span>
        </a>
        @if (user(); as u) {
          <button type="button" class="flex items-center gap-2 text-sm font-semibold hover:text-ambre" (click)="logout()">
            <svg lucideLogOut aria-hidden="true" class="size-5"></svg> Déconnexion
          </button>
        }
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      @switch (session().kind) {
        @case ('checking') {
          <p class="flex items-center gap-2 text-doux"><svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> Chargement…</p>
        }
        @case ('anonymous') {
          <form [formGroup]="loginForm" (ngSubmit)="login()" novalidate class="carte mx-auto grid max-w-md gap-5 p-6">
            <h1 class="font-titre text-3xl text-accent uppercase">Connexion</h1>
            <div>
              <label for="email" class="champ-label">E-mail</label>
              <input id="email" type="email" formControlName="email" class="champ" autocomplete="username" />
            </div>
            <div>
              <label for="password" class="champ-label">Mot de passe</label>
              <input id="password" type="password" formControlName="password" class="champ" autocomplete="current-password" />
            </div>
            @if (loginError()) { <p class="font-semibold text-erreur" role="alert">{{ loginError() }}</p> }
            <button type="submit" class="btn btn-feu" [disabled]="busy()">
              @if (busy()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> } Se connecter
            </button>
          </form>
        }
        @case ('staff') {
          @if (user()?.role !== 'super_admin') {
            <div class="carte p-6">
              <p>Cet espace est réservé à l'administrateur.</p>
              <a routerLink="/controleur" class="btn btn-feu mt-4">Aller à l'écran de scan</a>
            </div>
          } @else {
            <div class="flex flex-wrap items-center justify-between gap-4">
              <h1 class="font-titre text-4xl text-accent uppercase">{{ stats()?.name ?? 'The Pulse 2' }}</h1>
              <a routerLink="/controleur" class="btn btn-noir">Écran de scan</a>
            </div>
            @if (error()) { <p class="mt-4 border-l-4 border-erreur bg-blanc p-4 font-semibold text-erreur" role="alert">{{ error() }}</p> }

            <div class="onglets mt-6" role="tablist" aria-label="Sections de l'administration">
              <button type="button" role="tab" id="onglet-bord" aria-controls="panneau-bord"
                      [attr.aria-selected]="tab() === 'dashboard'" (click)="tab.set('dashboard')">Tableau de bord</button>
              <button type="button" role="tab" id="onglet-tombola" aria-controls="panneau-tombola"
                      [attr.aria-selected]="tab() === 'raffle'" (click)="tab.set('raffle')">Tombola</button>
              <button type="button" role="tab" id="onglet-controleurs" aria-controls="panneau-controleurs"
                      [attr.aria-selected]="tab() === 'controllers'" (click)="tab.set('controllers')">Contrôleurs</button>
            </div>

            @if (tab() === 'controllers') {
              <div id="panneau-controleurs" role="tabpanel" aria-labelledby="onglet-controleurs" class="mt-6">
                <app-admin-controllers />
              </div>
            } @else if (tab() === 'raffle') {
              <div id="panneau-tombola" role="tabpanel" aria-labelledby="onglet-tombola" class="mt-6">
                <app-admin-raffle />
              </div>
            } @else {
            <div id="panneau-bord" role="tabpanel" aria-labelledby="onglet-bord">
            <div class="mt-6 grid gap-6 lg:grid-cols-2">
              <section class="carte p-6" aria-labelledby="titre-inscriptions">
                <h2 id="titre-inscriptions" class="flex items-center gap-2 font-titre text-2xl uppercase">
                  <svg lucideTicket aria-hidden="true"></svg> Inscriptions
                </h2>
                @if (stats(); as s) {
                  <p class="mt-4 text-lg">
                    Actuellement
                    <strong [class]="s.registration_open ? 'text-succes' : 'text-erreur'">{{ s.registration_open ? 'ouvertes' : 'fermées' }}</strong>.
                  </p>
                  <button type="button" class="btn mt-4 w-full" [class]="s.registration_open ? 'btn-noir' : 'btn-feu'"
                          [disabled]="busy()" (click)="toggle(!s.registration_open)">
                    @if (busy()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> }
                    {{ s.registration_open ? 'Fermer les inscriptions' : 'Ouvrir les inscriptions' }}
                  </button>
                } @else {
                  <p class="mt-4 text-doux">Chargement…</p>
                }
              </section>

              <section class="carte p-6" aria-labelledby="titre-affiche">
                <h2 id="titre-affiche" class="flex items-center gap-2 font-titre text-2xl uppercase">
                  <svg lucideQrCode aria-hidden="true"></svg> QR code de l'accueil
                </h2>
                <p class="mt-3">Affiche A4 à imprimer : son QR code ouvre la page d'accueil du site, où chacun découvre le programme puis obtient son ticket.</p>
                @if (posterUrl(); as url) {
                  <img [src]="url" alt="Aperçu de l'affiche avec le QR code menant à la page d'accueil" class="mx-auto mt-4 w-56 border border-trait" />
                }
                <div class="mt-5 grid gap-3 sm:grid-cols-2">
                  <button type="button" class="btn btn-feu" (click)="downloadPoster('pdf')" [disabled]="busy()">
                    <svg lucideDownload aria-hidden="true"></svg> PDF (impression)
                  </button>
                  <button type="button" class="btn btn-noir" (click)="downloadPoster('png')" [disabled]="busy()">
                    <svg lucideDownload aria-hidden="true"></svg> Image PNG
                  </button>
                </div>
              </section>
            </div>

            <div class="mt-12"><app-admin-stats /></div>
            </div>
            }
          }
        }
      }
    </main>
  `,
  styles: `
    .onglets {
      display: flex;
      gap: 0.25rem;
      border-bottom: 2px solid var(--color-noir);
    }
    .onglets button {
      font-family: var(--font-titre);
      font-weight: 800;
      text-transform: uppercase;
      font-size: 1.15rem;
      padding: 0.6rem 1.1rem 0.5rem;
      margin-bottom: -2px;
      border: 2px solid transparent;
      color: var(--color-doux);
      cursor: pointer;
    }
    .onglets button[aria-selected='true'] {
      background: var(--color-blanc);
      border-color: var(--color-noir);
      border-bottom-color: var(--color-blanc);
      color: var(--color-accent);
    }
  `,
})
export class Admin {
  private readonly api = inject(ApiService);
  protected readonly session = signal<Session>({ kind: 'checking' });
  protected readonly tab = signal<Tab>('dashboard');
  protected readonly stats = signal<AdminEvent | null>(null);
  protected readonly posterUrl = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly loginError = signal('');

  protected readonly loginForm = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  constructor() {
    // Le cookie CSRF est posé avant toute écriture (connexion, interrupteur).
    this.api
      .csrf()
      .pipe(switchMap(() => this.api.me()))
      .subscribe({
        next: (user) => this.enter(user),
        error: () => this.session.set({ kind: 'anonymous' }),
      });
    inject(DestroyRef).onDestroy(() => this.releasePoster());
  }

  protected user(): StaffUser | null {
    const s = this.session();
    return s.kind === 'staff' ? s.user : null;
  }

  protected login(): void {
    this.loginError.set('');
    if (this.loginForm.invalid) {
      this.loginError.set('Renseigne ton e-mail et ton mot de passe.');
      return;
    }
    const { email, password } = this.loginForm.getRawValue();
    this.busy.set(true);
    this.api.login(email, password).subscribe({
      next: (user) => {
        this.busy.set(false);
        this.loginForm.reset();
        this.enter(user);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.loginError.set(e instanceof HttpErrorResponse && e.status === 401 ? 'Identifiants incorrects.' : errorMessage(e));
      },
    });
  }

  protected logout(): void {
    this.api.logout().subscribe({ complete: () => this.leave(), error: () => this.leave() });
  }

  protected refresh(): void {
    this.api.adminEvent().subscribe({
      next: (stats) => this.stats.set(stats),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected toggle(open: boolean): void {
    this.busy.set(true);
    this.error.set('');
    this.api.setRegistrationOpen(open).subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.busy.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }

  protected downloadPoster(format: 'png' | 'pdf'): void {
    this.busy.set(true);
    this.api.sitePoster(format).subscribe({
      next: (blob) => {
        saveBlob(blob, `affiche-qr-the-pulse.${format}`);
        this.busy.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }

  private enter(user: StaffUser): void {
    this.session.set({ kind: 'staff', user });
    if (user.role !== 'super_admin') return;
    this.refresh();
    this.api.sitePoster('png').subscribe({
      next: (blob) => {
        this.releasePoster();
        this.posterUrl.set(URL.createObjectURL(blob));
      },
      error: () => this.posterUrl.set(null),
    });
  }

  private leave(): void {
    this.releasePoster();
    this.stats.set(null);
    this.session.set({ kind: 'anonymous' });
  }

  private releasePoster(): void {
    const url = this.posterUrl();
    if (url) URL.revokeObjectURL(url);
    this.posterUrl.set(null);
  }
}
