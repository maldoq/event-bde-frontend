import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideMenu, LucideX } from '@lucide/angular';

import { LocalTicket } from '../core/storage/local-ticket';

const LINKS = [
  { path: '/', label: 'Accueil', exact: true },
  { path: '/enregistrement', label: 'Enregistrement', exact: false },
];

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideMenu, LucideX],
  template: `
    <a href="#contenu" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-ambre focus:p-3 focus:text-noir">
      Aller au contenu
    </a>

    <header class="sticky top-0 z-40 border-b border-trait bg-noir text-blanc">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-8">
        <a routerLink="/" class="shrink-0" aria-label="The Pulse 2, accueil">
          <img src="brand/logo-pulse.webp" alt="" class="h-14 w-auto" width="60" height="56" />
        </a>

        <nav aria-label="Navigation principale" class="hidden sm:block">
          <ul class="flex items-center gap-6 text-sm font-semibold">
            @for (link of links; track link.path) {
              <li>
                <a [routerLink]="link.path" routerLinkActive="!text-ambre" [routerLinkActiveOptions]="{ exact: link.exact }"
                   class="py-2 hover:text-ambre">{{ link.label }}</a>
              </li>
            }
          </ul>
        </nav>

        <div class="flex items-center gap-3">
          <a routerLink="/enregistrement" class="btn btn-feu !px-4 !py-2.5 !text-xl">{{ registered() ? 'Mon ticket' : "M'enregistrer" }}</a>
          <button type="button" class="p-2 sm:hidden" (click)="open.set(!open())"
                  [attr.aria-expanded]="open()" aria-controls="menu-mobile"
                  [attr.aria-label]="open() ? 'Fermer le menu' : 'Ouvrir le menu'">
            @if (open()) { <svg lucideX aria-hidden="true"></svg> } @else { <svg lucideMenu aria-hidden="true"></svg> }
          </button>
        </div>
      </div>

      @if (open()) {
        <nav id="menu-mobile" aria-label="Navigation principale" class="border-t border-white/20 sm:hidden">
          <ul class="mx-auto max-w-6xl px-4 py-2">
            @for (link of links; track link.path) {
              <li>
                <a [routerLink]="link.path" routerLinkActive="!text-ambre" [routerLinkActiveOptions]="{ exact: link.exact }"
                   (click)="open.set(false)" class="block py-3 font-titre text-2xl uppercase">{{ link.label }}</a>
              </li>
            }
          </ul>
        </nav>
      }
    </header>

    <main id="contenu">
      <router-outlet />
    </main>

    <!-- Bandeau blanc du BDE, comme au bas des affiches. -->
    <footer class="border-t border-trait bg-blanc text-noir">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-8 sm:px-8">
        <div>
          <p class="text-2xl font-bold">BDE INP-HB</p>
          <p class="mt-1 text-sm">LinkedIn, Instagram, Facebook et TikTok</p>
        </div>
        <img src="brand/bde-inphb.webp" alt="Bureau des Élèves de l'INP-HB, 30 ans de l'INP-HB" class="h-20 w-auto" width="223" height="80" />
      </div>
    </footer>
  `,
})
export class PublicLayout {
  protected readonly links = LINKS;
  protected readonly registered = inject(LocalTicket).registered;
  protected readonly open = signal(false);
}
