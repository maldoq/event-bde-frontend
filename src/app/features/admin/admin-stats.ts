import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { LucideChartColumn, LucideChartLine, LucideChartPie, LucideRefreshCw, LucideUtensils } from '@lucide/angular';

import { AdminStats, ApiService, StatGroup, TimeBucket, errorMessage } from '../../core/api/api.service';
import { BarChart, ChartPoint, DonutChart, LineChart, Slice } from '../../shared/charts/charts';

/** Heure de l'INP-HB. */
const TZ = 'Africa/Abidjan';

/**
 * Couleurs d'identité des écoles, dans cet ordre fixe (palette validée daltonisme, parts voisines
 * toujours distinguables). « Autres » reste gris : ce n'est pas une école.
 */
export const SCHOOL_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6'];
const OTHER_COLOR = '#9a9a94';

const REFRESH_MS = 30_000;

const hourFmt = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: TZ });
const longDayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });

/** « 09:15 » → « 9 h 15 », « 09:00 » → « 9 h ». */
export function frenchTime(date: Date): string {
  const [h, m] = hourFmt.format(date).split(':');
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

function plural(n: number, word: string): string {
  // « repas » est invariable.
  return `${n} ${word}${n > 1 && !word.endsWith('s') ? 's' : ''}`;
}

export function registrationPoints(step: 'hour' | 'day', buckets: TimeBucket[], cumulative: boolean): ChartPoint[] {
  return buckets.map((b) => {
    const start = new Date(b.start);
    const label = step === 'day' ? dayFmt.format(start) : frenchTime(start);
    const when = step === 'day' ? longDayFmt.format(start) : `${dayFmt.format(start)} · ${frenchTime(start)}`;
    return cumulative
      ? { label, value: b.cumulative, tooltip: `${when} : ${plural(b.cumulative, 'inscrit')} au total` }
      : { label, value: b.count, tooltip: `${when} : ${plural(b.count, 'inscription')}` };
  });
}

export function mealPoints(step: 'slot' | 'hour' | 'day', minutes: number, buckets: TimeBucket[]): ChartPoint[] {
  return buckets.map((b) => {
    const start = new Date(b.start);
    if (step === 'day') {
      return { label: dayFmt.format(start), value: b.count, tooltip: `${longDayFmt.format(start)} : ${plural(b.count, 'repas')}` };
    }
    const end = new Date(start.getTime() + minutes * 60_000);
    const day = step === 'hour' ? `${dayFmt.format(start)} · ` : '';
    return { label: frenchTime(start), value: b.count, tooltip: `${day}${frenchTime(start)} – ${frenchTime(end)} : ${plural(b.count, 'repas')}` };
  });
}

/** « par tranche de 15 minutes », « par heure », « par jour ». */
export function mealPeriod(step: 'slot' | 'hour' | 'day', minutes: number): string {
  return step === 'day' ? 'par jour' : step === 'hour' ? 'par heure' : `par tranche de ${minutes} minutes`;
}

export function schoolSlices(groups: StatGroup[]): Slice[] {
  return groups.map((g, i) => ({
    label: g.label,
    value: g.count,
    color: g.other ? OTHER_COLOR : SCHOOL_COLORS[i % SCHOOL_COLORS.length],
    detail: `${plural(g.served ?? 0, 'repas')} remis`,
  }));
}

@Component({
  selector: 'app-admin-stats',
  imports: [BarChart, DonutChart, LineChart, LucideChartColumn, LucideChartLine, LucideChartPie, LucideRefreshCw, LucideUtensils],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h2 class="font-titre text-3xl text-bleu uppercase">Statistiques</h2>
      <button type="button" class="flex items-center gap-2 text-sm font-semibold text-bleu" (click)="load()">
        <svg lucideRefreshCw aria-hidden="true" class="size-4" [class.animate-spin]="loading()"></svg>
        Actualiser · mise à jour auto. toutes les 30 s
      </button>
    </div>
    @if (error()) { <p class="mt-4 border-l-4 border-erreur bg-blanc p-4 font-semibold text-erreur" role="alert">{{ error() }}</p> }

    @if (stats(); as s) {
      <dl class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div class="carte-chiffre"><dt>Inscrits</dt><dd class="text-bleu">{{ s.totals.participants }}</dd></div>
        <div class="carte-chiffre">
          <dt>Repas remis</dt>
          <dd class="text-succes">{{ s.totals.served }}</dd>
          <p class="text-xs text-doux">{{ servedRate() }} des inscrits</p>
        </div>
        <div class="carte-chiffre"><dt>Pas encore servis</dt><dd>{{ s.totals.waiting }}</dd></div>
        <div class="carte-chiffre"><dt>Rejets</dt><dd class="text-erreur">{{ s.totals.rejected }}</dd></div>
        <div class="carte-chiffre col-span-2 sm:col-span-1"><dt>Écoles</dt><dd>{{ s.totals.schools }}</dd></div>
      </dl>

      <div class="mt-6 grid gap-6 lg:grid-cols-2">
        <section class="carte p-5" aria-labelledby="titre-evolution">
          <h3 id="titre-evolution" class="titre-graphe"><svg lucideChartLine aria-hidden="true"></svg> Évolution des inscriptions</h3>
          <p class="sous-titre">Nombre total d'inscrits, {{ s.registrations.step === 'day' ? 'jour après jour' : 'heure après heure' }}.</p>
          @if (cumulative().length) {
            <app-line-chart class="mt-4" [points]="cumulative()" label="Courbe du nombre total d'inscrits" />
          } @else {
            <p class="vide">Aucune inscription pour l'instant.</p>
          }
        </section>

        <section class="carte p-5" aria-labelledby="titre-rythme">
          <h3 id="titre-rythme" class="titre-graphe"><svg lucideChartColumn aria-hidden="true"></svg> Nouvelles inscriptions</h3>
          <p class="sous-titre">Inscriptions {{ s.registrations.step === 'day' ? 'par jour' : 'par heure' }}.</p>
          @if (perPeriod().length) {
            <app-bar-chart class="mt-4" [points]="perPeriod()" label="Histogramme des nouvelles inscriptions" />
          } @else {
            <p class="vide">Aucune inscription pour l'instant.</p>
          }
        </section>

        <section class="carte p-5" aria-labelledby="titre-ecoles">
          <h3 id="titre-ecoles" class="titre-graphe"><svg lucideChartPie aria-hidden="true"></svg> Répartition par école</h3>
          <p class="sous-titre">Inscrits par école, et repas déjà remis.</p>
          @if (schools().length) {
            <app-donut-chart class="mt-4" [slices]="schools()" label="Diagramme circulaire de la répartition des inscrits par école" />
          } @else {
            <p class="vide">Aucune inscription pour l'instant.</p>
          }
        </section>

        <section class="carte p-5" aria-labelledby="titre-repas">
          <h3 id="titre-repas" class="titre-graphe"><svg lucideUtensils aria-hidden="true"></svg> Repas servis</h3>
          <p class="sous-titre">Repas remis {{ mealPeriod(s.meals.step, s.meals.minutes) }}.@if (peak(); as p) { Pic : {{ p }}. }</p>
          @if (meals().length) {
            <app-bar-chart class="mt-4" [points]="meals()" label="Histogramme des repas servis" />
          } @else {
            <p class="vide">Aucun repas servi pour l'instant.</p>
          }
        </section>

        <section class="carte p-5 lg:col-span-2" aria-labelledby="titre-classes">
          <h3 id="titre-classes" class="titre-graphe"><svg lucideChartColumn aria-hidden="true"></svg> Classes les plus représentées</h3>
          @if (s.classes.length) {
            <ul class="mt-4 grid gap-2">
              @for (c of s.classes; track c.label) {
                <li class="grid grid-cols-[minmax(6rem,12rem)_1fr_3rem] items-center gap-3 text-sm">
                  <span class="truncate font-semibold" [title]="c.label">{{ c.label }}</span>
                  <span class="h-3 bg-papier" aria-hidden="true">
                    <span class="block h-full rounded-r-sm" [class]="c.other ? 'bg-doux/50' : 'bg-bleu'" [style.width.%]="share(c.count, s.classes)"></span>
                  </span>
                  <span class="text-right tabular-nums">{{ c.count }}</span>
                </li>
              }
            </ul>
          } @else {
            <p class="vide">Aucune inscription pour l'instant.</p>
          }
        </section>
      </div>
    } @else if (!error()) {
      <p class="mt-4 text-doux">Chargement des statistiques…</p>
    }
  `,
  styles: `
    .carte-chiffre {
      background: var(--color-blanc);
      border: 2px solid var(--color-noir);
      padding: 0.75rem 1rem;
    }
    .carte-chiffre dt {
      font-size: 0.75rem;
      text-transform: uppercase;
      color: var(--color-doux);
    }
    .carte-chiffre dd {
      font-family: var(--font-titre);
      font-size: 2rem;
      line-height: 1.1;
    }
    .titre-graphe {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-family: var(--font-titre);
      font-size: 1.4rem;
      text-transform: uppercase;
    }
    .sous-titre {
      margin-top: 0.25rem;
      font-size: 0.875rem;
      color: var(--color-doux);
    }
    .vide {
      margin-top: 1.5rem;
      padding: 2rem 0;
      text-align: center;
      color: var(--color-doux);
    }
  `,
})
export class AdminStatsComponent {
  private readonly api = inject(ApiService);
  protected readonly stats = signal<AdminStats | null>(null);
  protected readonly error = signal('');
  protected readonly mealPeriod = mealPeriod;
  protected readonly loading = signal(false);

  protected readonly cumulative = computed(() => {
    const s = this.stats();
    return s ? registrationPoints(s.registrations.step, s.registrations.buckets, true) : [];
  });
  protected readonly perPeriod = computed(() => {
    const s = this.stats();
    return s ? registrationPoints(s.registrations.step, s.registrations.buckets, false) : [];
  });
  protected readonly meals = computed(() => {
    const s = this.stats();
    return s ? mealPoints(s.meals.step, s.meals.minutes, s.meals.buckets) : [];
  });
  protected readonly schools = computed(() => schoolSlices(this.stats()?.schools ?? []));
  protected readonly servedRate = computed(() => {
    const t = this.stats()?.totals;
    return t && t.participants ? `${Math.round((t.served / t.participants) * 100)} %` : '0 %';
  });
  protected readonly peak = computed(() => {
    const points = this.meals();
    if (!points.length) return '';
    const best = points.reduce((a, b) => (b.value > a.value ? b : a));
    return best.tooltip;
  });

  constructor() {
    this.load();
    // Le jour J, les chiffres bougent sans qu'on ait à recharger la page.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.load();
    }, REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  load(): void {
    this.loading.set(true);
    this.api.adminStats().subscribe({
      next: (stats) => {
        this.stats.set(stats);
        this.error.set('');
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  protected share(count: number, groups: StatGroup[]): number {
    const max = Math.max(1, ...groups.map((g) => g.count));
    return (count / max) * 100;
  }
}
