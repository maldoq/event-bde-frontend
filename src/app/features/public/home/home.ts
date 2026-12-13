import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideMapPin, LucideMessageCircle, LucideTicket, LucideUtensils } from '@lucide/angular';
import { catchError, of } from 'rxjs';

import { ApiService, Content } from '../../../core/api/api.service';
import { EventStore } from '../../../core/api/event.store';
import { LocalTicket } from '../../../core/storage/local-ticket';
import { Countdown } from '../../../shared/countdown/countdown';

// Heure de Yamoussoukro (GMT) quel que soit le fuseau du téléphone.
const TZ = '+0000';

@Component({
  selector: 'app-home',
  imports: [DatePipe, RouterLink, Countdown, LucideArrowRight, LucideMapPin, LucideMessageCircle, LucideTicket, LucideUtensils],
  styles: `
    .organise { letter-spacing: .28em; }
    @media (min-width: 640px) { .organise { letter-spacing: .5em; } }
    /* Panneau « Au programme » posé derrière le barbecue, comme sur l'affiche. */
    .scene { position: relative; }
    .programme { position: relative; z-index: 0; margin-left: auto; width: 62%; padding: 2.6rem 1rem 3.5rem; }
    .programme .tag { position: absolute; top: -1rem; left: 50%; transform: translateX(-50%) rotate(-3deg); white-space: nowrap; }
    .barbecue { position: relative; z-index: 1; width: 112%; max-width: none; margin: -9% -6% 0; }
    /* « Jeu tombola » bicolore, coupé en biais comme sur l'affiche. */
    .titre-jeu {
      color: transparent;
      background: linear-gradient(176deg, #d8d6d6 52%, #fff 52.4%);
      background-clip: text;
    }
    /* Billet de tombola : encoches comprises. */
    .billet {
      --encoche: 16px;
      mask:
        radial-gradient(circle var(--encoche) at 0 50%, #0000 98%, #000) left / 51% 100% no-repeat,
        radial-gradient(circle var(--encoche) at 100% 50%, #0000 98%, #000) right / 51% 100% no-repeat;
    }
  `,
  template: `
    <section class="overflow-hidden" aria-labelledby="titre-accueil">
      <p class="organise px-4 pt-7 text-center text-[11px] font-semibold uppercase sm:text-sm">
        Le Bureau des Élèves de l'INP-HB organise
      </p>

      <div class="mx-auto grid max-w-6xl gap-12 px-4 pt-6 pb-14 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-6">
        <div class="apparait flex flex-col items-center">
          <h1 id="titre-accueil">
            <img src="brand/logo-pulse.webp" alt="The Pulse 2" class="w-72 sm:w-96" width="528" height="494" fetchpriority="high" />
          </h1>

          @if (event(); as e) {
            <div class="mt-6 w-full max-w-md font-titre">
              <p class="flex items-center justify-center gap-3 text-4xl leading-none sm:text-5xl">
                <span>{{ weekday(e.start_date) }}</span>
                <span class="tag bg-flamme">{{ shortDate(e.start_date) }}</span>
              </p>
              <div class="mt-5 flex items-center justify-center gap-4">
                <p class="text-right leading-none">
                  <span class="block font-script text-2xl leading-none font-normal">à partir de</span>
                  <span class="text-5xl sm:text-6xl">{{ e.start_date | date: "HH'H'mm" : tz }}</span>
                </p>
                <span class="h-16 w-px bg-flamme" aria-hidden="true"></span>
                <p class="flex max-w-60 items-center gap-2 text-2xl leading-tight sm:text-3xl">
                  <svg lucideMapPin aria-hidden="true" class="size-9 shrink-0 text-flamme"></svg> {{ e.location }}
                </p>
              </div>
              @if (dressCode()[0]; as d) {
                <p class="mt-5 flex items-center justify-center">
                  <span class="relative z-10 -mr-3 bg-flamme px-3 py-1 font-script text-2xl font-normal">Dress code</span>
                  <span class="bg-blanc py-2 pr-8 pl-9 text-3xl leading-none text-noir">{{ d.title }}</span>
                </p>
              }
            </div>

            @if (over()) {
              <p class="mt-8 max-w-sm text-center text-lg">La soirée est terminée. Merci à tous les participants !</p>
            } @else {
              <div class="mt-8"><app-countdown [target]="e.start_date" /></div>
              <a routerLink="/enregistrement" class="btn btn-feu mt-6 w-full max-w-sm !py-4 !text-2xl">
                <svg lucideTicket aria-hidden="true"></svg> {{ cta() }}
              </a>
            }
          } @else if (event() === null) {
            <p class="carte mt-6 px-4 py-3">Les informations de l'événement sont momentanément indisponibles.</p>
          }
        </div>

        <div id="programme" class="scene scroll-mt-24">
          <section class="programme bg-ambre text-center text-noir" aria-labelledby="titre-programme">
            <h2 id="titre-programme" class="tag bg-flamme text-2xl text-blanc sm:text-3xl">Au programme</h2>
            <ul class="font-titre text-3xl leading-[1.12] sm:text-4xl">
              @for (phase of phases(); track phase.id) { <li>{{ phase.title }}</li> }
            </ul>
          </section>
          <img src="brand/barbecue.webp" alt="" class="barbecue" width="1030" height="925" />
          <p class="relative z-10 -mt-8 text-center font-script text-3xl sm:text-4xl">Le traditionnel BBQ des polytechs</p>
        </div>
      </div>
    </section>

    <section id="ticket" class="clair scroll-mt-20 bg-blanc text-noir" aria-labelledby="titre-ticket">
      <div class="mx-auto max-w-6xl px-4 py-16 sm:px-8">
        <h2 id="titre-ticket" class="titre-section">Un QR code,<br />un plat et une chance</h2>
        <div class="mt-10 grid gap-10 md:grid-cols-2">
          <div>
            <p class="flex h-28 items-center justify-center gap-4 bg-noir px-6 font-titre text-5xl text-blanc" aria-hidden="true">
              <svg lucideUtensils class="size-12 text-flamme"></svg> 1 plat
            </p>
            <h3 class="mt-5 font-titre text-3xl">Ton plat</h3>
            <p class="mt-1 text-lg">Présente ton QR code pour être servi. Il est scanné une seule fois : un plat par personne.</p>
          </div>
          <div>
            <p class="billet flex h-28 items-center justify-center bg-ambre px-8 font-titre text-5xl" aria-hidden="true">Tombola</p>
            <h3 class="mt-5 font-titre text-3xl">Ton numéro de tombola</h3>
            <p class="mt-1 text-lg">Il est personnel et imprimé sur ton ticket. Garde-le jusqu'au tirage.</p>
          </div>
        </div>
        @if (event() && !over()) {
          <div class="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a routerLink="/enregistrement" class="btn btn-feu !text-2xl">{{ cta() }} <svg lucideArrowRight aria-hidden="true"></svg></a>
            @if (!registered && !event()?.registration_open) { <p class="font-semibold text-doux">L'enregistrement n'est pas encore ouvert.</p> }
          </div>
        }
      </div>
    </section>

    @if (prizes().length) {
      <section id="tombola" class="scroll-mt-20 overflow-hidden" aria-labelledby="titre-tombola">
        <div class="mx-auto max-w-5xl px-4 pt-20 text-center sm:px-8">
          <h2 id="titre-tombola" class="titre-jeu font-titre text-7xl leading-[.9] tracking-tight uppercase sm:text-9xl">Jeu tombola</h2>
          <p class="font-script text-5xl sm:text-6xl">Gratuit !!!</p>
          <ul class="mt-10 flex flex-wrap justify-center gap-4">
            @for (prize of prizes(); track prize.id) { <li class="pastille sm:px-7">{{ prize.title }}</li> }
          </ul>
          @if (!over()) {
            <p class="mx-auto mt-8 max-w-xl text-lg">Ton numéro de tombola est donné avec ton ticket, dès ton enregistrement.</p>
            <a routerLink="/enregistrement" class="btn btn-feu mt-5 !text-2xl"><svg lucideTicket aria-hidden="true"></svg> {{ cta() }}</a>
          }
          <img src="brand/lots-tombola.webp" alt="Des tickets de concert et trois sacs Axelle Sanogo" width="1200" height="479" loading="lazy"
               class="mx-auto mt-8 w-full" />
        </div>
      </section>
    }

    <section id="talents" class="relative scroll-mt-20 overflow-hidden" aria-labelledby="titre-talents">
      <img src="brand/micro.webp" alt="" width="264" height="508" loading="lazy"
           class="pointer-events-none absolute top-10 left-0 hidden w-32 md:block xl:w-56" />
      <img src="brand/brochettes.webp" alt="" width="250" height="640" loading="lazy"
           class="pointer-events-none absolute top-6 right-0 hidden w-28 md:block xl:w-48" />
      <div class="relative mx-auto max-w-3xl px-4 py-20 text-center sm:px-8">
        <h2 id="titre-talents" class="font-titre text-6xl leading-[.9] tracking-tight uppercase sm:text-8xl">INP Got Talent</h2>
        <p class="font-script text-4xl sm:text-5xl">Appel à prestation</p>
        <ul class="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3">
          @for (category of talents(); track category.id) { <li class="pastille bg-noir/70">{{ category.title }}</li> }
        </ul>
        @if (contacts().length && !over()) {
          <p class="mt-12 text-lg">Tu veux monter sur scène ? Écris-nous sur WhatsApp.</p>
          <p class="mt-3 flex flex-wrap justify-center gap-x-8 gap-y-3 font-titre text-3xl">
            @for (contact of contacts(); track contact.id) {
              <a [href]="'https://wa.me/' + contact.content" target="_blank" rel="noopener" class="inline-flex items-center gap-2 hover:text-ambre">
                <svg lucideMessageCircle aria-hidden="true" class="size-7"></svg> {{ contact.title }}
              </a>
            }
          </p>
        }
      </div>
    </section>
  `,
})
export class Home {
  private readonly api = inject(ApiService);
  protected readonly tz = TZ;
  protected readonly event = inject(EventStore).event;
  protected readonly registered = inject(LocalTicket).isRegistered();
  protected readonly over = computed(() => {
    const e = this.event();
    return !!e && Date.parse(e.end_date) < Date.now();
  });

  protected readonly phases = this.section('program_phase');
  protected readonly dressCode = this.section('dress_code');
  protected readonly prizes = this.section('raffle_prize');
  protected readonly talents = this.section('talent_category');
  protected readonly contacts = this.section('talent_whatsapp');

  protected cta(): string {
    return this.registered ? 'Voir mon ticket' : "M'enregistrer";
  }

  /** « Ven. » */
  protected weekday(iso: string): string {
    return capitalize(new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(iso)));
  }

  /** « 18 Déc. 2026 » */
  protected shortDate(iso: string): string {
    const parts = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .formatToParts(new Date(iso));
    return parts.map((p) => (p.type === 'month' ? capitalize(p.value) : p.value)).join('');
  }

  private section(name: string) {
    return toSignal(this.api.contents(name).pipe(catchError(() => of([] as Content[]))), { initialValue: [] as Content[] });
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
