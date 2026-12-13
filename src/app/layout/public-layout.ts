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
    <a href="#contenu" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-jaune focus:p-3 focus:text-noir">
      Aller au contenu
    </a>

    <header class="sticky top-0 z-40 bg-bleu text-blanc shadow-[0_2px_0_#111]">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-8">
        <a routerLink="/" class="shrink-0" aria-label="Week'Off, accueil">
          <img src="brand/logo-jaune-blanc.webp" alt="" class="h-14 w-auto" width="68" height="70" />
        </a>

        <nav aria-label="Navigation principale" class="hidden sm:block">
          <ul class="flex items-center gap-6 text-sm font-semibold">
            @for (link of links; track link.path) {
              <li>
                <a [routerLink]="link.path" routerLinkActive="!text-jaune" [routerLinkActiveOptions]="{ exact: link.exact }"
                   class="py-2 hover:text-jaune">{{ link.label }}</a>
              </li>
            }
          </ul>
        </nav>

        <div class="flex items-center gap-3">
          <a routerLink="/enregistrement" class="btn btn-jaune !px-4 !py-3 !text-base !shadow-[3px_3px_0_#111]">{{ registered() ? 'Mon ticket' : "M'enregistrer" }}</a>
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
                <a [routerLink]="link.path" routerLinkActive="!text-jaune" [routerLinkActiveOptions]="{ exact: link.exact }"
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

    <footer class="mt-20 bg-noir text-neutral-300">
      <div class="frise opacity-60 [filter:brightness(3)]"></div>
      <div class="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:px-8">
        <img src="brand/logo-blanc.webp" alt="Week'Off" class="h-20 w-auto" width="78" height="80" />
        <div class="text-sm">
          <p class="font-titre text-xl tracking-wide text-blanc uppercase">Bureau des Élèves de l'INP-HB</p>
          <p class="mt-1">Retrouve le BDE INP-HB sur LinkedIn, Instagram, Facebook et TikTok.</p>
        </div>
        <nav aria-label="Liens utiles" class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <a routerLink="/" class="hover:text-jaune">Accueil</a>
          <a routerLink="/enregistrement" class="hover:text-jaune">Enregistrement</a>
        </nav>
      </div>
    </footer>
  `,
})
export class PublicLayout {
  protected readonly links = LINKS;
  protected readonly registered = inject(LocalTicket).registered;
  protected readonly open = signal(false);
}
