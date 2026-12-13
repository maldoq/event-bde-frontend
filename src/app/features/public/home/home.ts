import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideClock, LucideMapPin, LucidePhone, LucideShirt, LucideStore, LucideTicket } from '@lucide/angular';
import { catchError, of } from 'rxjs';

import { ApiService, Content } from '../../../core/api/api.service';
import { EventStore } from '../../../core/api/event.store';
import { LocalTicket } from '../../../core/storage/local-ticket';
import { Countdown } from '../../../shared/countdown/countdown';

// Heure de Yamoussoukro (GMT) quel que soit le fuseau du téléphone.
const TZ = '+0000';

// Les couleurs de l'affiche, en boucle sur les étapes de la timeline.
const PHASE_STYLES = ['bg-rose text-blanc', 'bg-jaune text-noir', 'bg-orange text-blanc', 'bg-bleu text-blanc', 'bg-noir text-blanc'];

@Component({
  selector: 'app-home',
  imports: [DatePipe, RouterLink, Countdown, LucideArrowRight, LucideClock, LucideMapPin, LucidePhone, LucideShirt, LucideStore, LucideTicket],
  styles: `
    /* Photo provisoire extraite de l'affiche : le détourage HD la remplacera. */
    .hero-photo {
      position: relative;
      aspect-ratio: 530 / 875;
      overflow: hidden;
      clip-path: polygon(0 0, 76% 0, 76% 26%, 100% 26%, 100% 100%, 0 100%);
      mask-image: linear-gradient(90deg, transparent 0, #000 9%, #000 94%, transparent 100%);
    }
    .hero-photo img {
      position: absolute;
      max-width: none;
      width: 377.4%;
      left: -179.2%;
      top: -24.6%;
    }
    /* Panneaux inclinés et poteau sur grand écran uniquement : sur mobile, ils se chevauchaient. */
    @media (min-width: 1024px) {
      .panneaux a:nth-child(odd) { transform: rotate(-4deg); }
      .panneaux a:nth-child(even) { transform: rotate(3deg); }
      .poteau::before {
        content: '';
        position: absolute;
        left: 12px;
        top: 0;
        bottom: -40px;
        width: 7px;
        border-radius: 4px;
        background: #e8e8e8;
        box-shadow: inset -2px 0 0 #aeb9c0;
      }
    }
    /* Timeline : une ligne verticale relie les pastilles numérotées des étapes. */
    .timeline { display: grid; gap: 1.25rem; max-width: 46rem; }
    .etape { position: relative; display: grid; grid-template-columns: 3rem 1fr; gap: 1rem; align-items: start; }
    .etape:not(.derniere)::before {
      content: ''; position: absolute; left: calc(1.5rem - 3px); top: 3rem; bottom: -1.25rem;
      width: 6px; background: repeating-linear-gradient(#ffc928 0 12px, #e8195a 12px 24px);
    }
    .pastille {
      display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: 9999px;
      box-shadow: 3px 3px 0 #111; position: relative; z-index: 1;
    }
    .etape-carte { position: relative; }
    @media (min-width: 640px) {
      .etape-carte::before {
        content: ''; position: absolute; left: -10px; top: 14px;
        border: 10px solid transparent; border-left: 0; border-right-color: currentColor; color: #fff;
      }
    }
    /* Bandeau ticket : encoches comme un vrai billet. */
    .billet {
      position: relative;
      --encoche: 22px;
      mask:
        radial-gradient(circle var(--encoche) at 0 50%, #0000 98%, #000) left / 51% 100% no-repeat,
        radial-gradient(circle var(--encoche) at 100% 50%, #0000 98%, #000) right / 51% 100% no-repeat;
    }
  `,
  template: `
    <section class="ciel relative overflow-hidden" aria-labelledby="titre-accueil">
      <p class="px-4 pt-5 text-center text-[10px] font-medium tracking-[.25em] uppercase sm:text-xs sm:tracking-[.42em]">
        Le Bureau des Élèves de l'INP-HB organise
      </p>

      <div class="mx-auto grid max-w-6xl gap-6 px-4 pt-4 sm:px-8 lg:grid-cols-[1fr_1.1fr_.6fr] lg:gap-4">
        <div class="apparait flex flex-col items-center text-center lg:items-start lg:text-left">
          <h1 id="titre-accueil">
            <img src="brand/logo-jaune-blanc.webp" alt="Week'Off, Akwaba Édition Trentenaire"
                 class="w-56 sm:w-72 lg:w-80" width="701" height="720" />
          </h1>

          @if (event(); as e) {
            <div class="mt-5 flex flex-col items-center gap-2 lg:items-start">
              <div class="flex flex-wrap justify-center gap-1.5">
                <span class="tag bg-rose text-lg text-blanc">{{ e.start_date | date: 'EEEE d MMMM' : tz }}</span>
                <span class="tag bg-blanc text-lg text-noir">
                  {{ e.start_date | date: "HH'h'" : tz }} ▸ {{ e.end_date | date: "HH'h'" : tz }}
                </span>
              </div>
              <span class="tag bg-noir text-base text-blanc">{{ e.location }}</span>
              <div class="mt-2"><app-countdown [target]="e.start_date" /></div>
              <a routerLink="/enregistrement" class="btn btn-jaune mt-4 text-xl">
                <svg lucideTicket aria-hidden="true"></svg> {{ registered ? 'Voir mon ticket' : "M'enregistrer" }}
              </a>
            </div>
          } @else if (event() === null) {
            <p class="mt-6 bg-blanc px-4 py-3 text-noir">Les informations de l'événement sont momentanément indisponibles.</p>
          }
        </div>

        <div class="hero-photo order-3 mx-auto w-full max-w-72 self-end lg:order-none lg:max-w-none" aria-hidden="true">
          <img src="brand/affiche-principale.jpg" alt="" width="2000" height="1413" fetchpriority="high" />
        </div>

        <nav class="panneaux poteau relative order-4 flex flex-col gap-3 pb-16 lg:order-none lg:pt-8 lg:pl-0" aria-label="Sur cette page">
          <a routerLink="/enregistrement" class="panneau">Enregistrement</a>
          <a routerLink="/" fragment="programme" class="panneau">Journée culturelle</a>
          <a routerLink="/" fragment="dress-code" class="panneau">Dress code</a>
          <a routerLink="/" fragment="stands" class="panneau">Stands</a>
        </nav>
      </div>

      <div class="sol relative -mt-12"></div>
    </section>

    <!-- Les grandes parties seulement : l'ordre est indicatif, les horaires précis peuvent bouger le jour J. -->
    <section id="programme" class="mx-auto max-w-6xl scroll-mt-24 px-4 pt-16 sm:px-8" aria-labelledby="titre-programme">
      <h2 id="titre-programme" class="titre-section">Au programme</h2>
      <div class="frise mt-3 max-w-xs"></div>
      @if (event(); as e) {
        <p class="mt-4 text-doux">
          {{ e.start_date | date: 'EEEE d MMMM' : tz }}, de {{ e.start_date | date: "HH'h'" : tz }} à {{ e.end_date | date: "HH'h'" : tz }}.
          Les grandes étapes de la journée, dans l'ordre.
        </p>
      }
      @if (phases().length) {
        <ol class="timeline mt-8">
          @for (phase of phases(); track phase.id; let i = $index; let last = $last) {
            <li class="etape" [class.derniere]="last">
              <span class="pastille font-titre text-2xl" [class]="phaseStyle(i)" aria-hidden="true">{{ i + 1 }}</span>
              <div class="carte etape-carte p-5">
                <h3 class="font-titre text-2xl leading-tight text-bleu uppercase sm:text-3xl">{{ phase.title }}</h3>
                @if (phase.content) { <p class="mt-2">{{ phase.content }}</p> }
              </div>
            </li>
          }
        </ol>
      } @else {
        <p class="carte mt-6 p-5">Le programme sera bientôt publié par les organisateurs.</p>
      }
    </section>

    <section class="mx-auto grid max-w-6xl gap-6 px-4 pt-16 sm:px-8 lg:grid-cols-2">
      <article id="dress-code" class="carte grid scroll-mt-24 gap-5 p-6 sm:grid-cols-[1fr_auto]" aria-labelledby="titre-dress">
        <div>
          <p class="flex items-center gap-2 font-semibold text-rose uppercase"><svg lucideShirt aria-hidden="true"></svg> Dress code</p>
          @for (item of dressCode(); track item.id) {
            <h2 id="titre-dress" class="mt-2 font-affiche text-4xl leading-none font-black text-bleu italic uppercase">{{ item.title }}</h2>
            @if (item.content) { <p class="mt-3">{{ item.content }}</p> }
          } @empty {
            <h2 id="titre-dress" class="mt-2 text-doux">Les consignes seront publiées par les organisateurs.</h2>
          }
        </div>
        <img src="brand/affiche-journee-culturelle.jpg" width="1024" height="1280" loading="lazy" class="w-40 justify-self-center"
             alt="Affiche de la Journée culturelle : dress code tenue royale africaine." />
      </article>

      <article id="stands" class="scroll-mt-24 bg-jaune p-6 text-noir" aria-labelledby="titre-stands">
        <p class="flex items-center gap-2 font-semibold uppercase"><svg lucideStore aria-hidden="true"></svg> Stands</p>
        <h2 id="titre-stands" class="mt-2 font-titre text-4xl uppercase">Appel à stands</h2>
        @for (info of standsInfo(); track info.id) {
          <p class="mt-3"><strong>{{ info.title }} :</strong> {{ info.content }}</p>
        }
        @for (contact of standsContact(); track contact.id) {
          <p class="mt-4 flex items-center gap-2 text-lg font-semibold">
            <svg lucidePhone aria-hidden="true" class="shrink-0"></svg> <span><strong>{{ contact.title }}</strong> {{ contact.content }}</span>
          </p>
        }
      </article>
    </section>

    <!-- L'enregistrement vient après le programme, le dress code et les stands : on découvre la journée avant.
         Le repas n'est jamais annoncé ici : il n'est mentionné qu'après la génération du ticket. -->
    <section id="ticket" class="mx-auto max-w-6xl scroll-mt-24 px-4 pt-16 sm:px-8" aria-labelledby="titre-ticket">
      <div class="billet grid gap-6 bg-bleu p-6 text-blanc sm:p-10 lg:grid-cols-[1.3fr_1fr] lg:items-center">
        <div>
          <p class="tag bg-rose text-base text-blanc">Enregistrement</p>
          <h2 id="titre-ticket" class="mt-4 font-titre text-4xl leading-none uppercase sm:text-6xl">Enregistre-toi</h2>
          <ol class="mt-6 grid gap-3 text-lg">
            <li class="flex gap-3"><span class="font-titre text-2xl text-jaune">1</span> Renseigne ton nom, tes prénoms, ton école et ta classe.</li>
            <li class="flex gap-3"><span class="font-titre text-2xl text-jaune">2</span> Télécharge ton ticket : un enregistrement par téléphone.</li>
            <li class="flex gap-3"><span class="font-titre text-2xl text-jaune">3</span> Garde-le précieusement et présente-le à l'entrée.</li>
          </ol>
        </div>
        <div class="flex flex-col items-start gap-3 lg:items-center">
          @if (registered) {
            <a routerLink="/enregistrement" class="btn btn-jaune text-2xl">Voir mon ticket <svg lucideArrowRight aria-hidden="true"></svg></a>
          } @else if (event()?.registration_open) {
            <span class="font-semibold text-jaune">Enregistrement ouvert</span>
            <a routerLink="/enregistrement" class="btn btn-jaune text-2xl">M'enregistrer <svg lucideArrowRight aria-hidden="true"></svg></a>
          } @else if (event()) {
            <span class="bg-blanc px-4 py-3 font-semibold text-noir">Enregistrement bientôt ouvert par l'organisation</span>
            <a routerLink="/enregistrement" class="btn btn-blanc">Page d'enregistrement</a>
          }
        </div>
      </div>
    </section>

    @if (event(); as e) {
      <section class="mx-auto max-w-6xl px-4 pt-16 sm:px-8" aria-labelledby="titre-infos">
        <div class="carte grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
          <div>
            <h2 id="titre-infos" class="font-titre text-3xl text-bleu uppercase">Infos pratiques</h2>
            <p class="mt-3 flex items-start gap-2 text-lg">
              <svg lucideMapPin aria-hidden="true" class="mt-1 shrink-0 text-rose"></svg>{{ e.location }}
            </p>
            <p class="mt-2 flex items-start gap-2 text-lg">
              <svg lucideClock aria-hidden="true" class="mt-1 shrink-0 text-rose"></svg>
              {{ e.start_date | date: 'EEEE d MMMM y' : tz }}, de {{ e.start_date | date: "HH'h'" : tz }} à {{ e.end_date | date: "HH'h'" : tz }}
            </p>
          </div>
          <a routerLink="/enregistrement" class="btn btn-jaune text-xl">{{ registered ? 'Voir mon ticket' : "M'enregistrer" }}</a>
        </div>
      </section>
    }
  `,
})
export class Home {
  private readonly api = inject(ApiService);
  protected readonly tz = TZ;
  protected readonly event = inject(EventStore).event;
  protected readonly registered = inject(LocalTicket).isRegistered();

  protected readonly phases = this.section('program_phase');
  protected readonly dressCode = this.section('dress_code');
  protected readonly standsInfo = this.section('stands_info');
  protected readonly standsContact = this.section('stands_contact');

  protected phaseStyle(index: number): string {
    return PHASE_STYLES[index % PHASE_STYLES.length];
  }

  private section(name: string) {
    return toSignal(this.api.contents(name).pipe(catchError(() => of([] as Content[]))), { initialValue: [] as Content[] });
  }
}
