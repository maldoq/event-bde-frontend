import { Component, DestroyRef, Directive, ElementRef, Signal, afterNextRender, computed, inject, input, signal } from '@angular/core';

/**
 * Graphiques du tableau de bord, en SVG dessiné à la taille réelle du conteneur :
 * le texte garde sa taille sur téléphone. Marques fines, grille discrète, info-bulle au survol
 * ou au toucher.
 */

export interface ChartPoint {
  /** Graduation de l'axe horizontal (courte). */
  label: string;
  /** Texte complet de l'info-bulle. */
  tooltip: string;
  value: number;
}

export interface Slice {
  label: string;
  value: number;
  color: string;
  detail?: string;
}

const HEIGHT = 220;
const PAD = { top: 14, right: 12, bottom: 28, left: 40 };

function observeWidth(): Signal<number> {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const destroyRef = inject(DestroyRef);
  const width = signal(0);
  afterNextRender(() => {
    width.set(Math.floor(host.getBoundingClientRect().width));
    const observer = new ResizeObserver(([entry]) => width.set(Math.floor(entry.contentRect.width)));
    observer.observe(host);
    destroyRef.onDestroy(() => observer.disconnect());
  });
  return width;
}

/** Axe vertical en nombres entiers « ronds » : 0, 5, 10, 15… */
export function niceScale(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? magnitude * 10);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  return { top, ticks };
}

/** Indices des graduations affichées : jamais plus d'une tous les ~56 px. */
function labelEvery(count: number, plotWidth: number): number {
  return Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotWidth / 56))));
}

@Directive()
abstract class AxisChart {
  readonly points = input.required<ChartPoint[]>();
  readonly label = input.required<string>();
  protected readonly width = observeWidth();
  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly hover = signal<number | null>(null);
  protected readonly scale = computed(() => niceScale(Math.max(0, ...this.points().map((p) => p.value))));
  protected readonly plotWidth = computed(() => Math.max(0, this.width() - PAD.left - PAD.right));
  protected readonly baseline = HEIGHT - PAD.bottom;
  protected readonly every = computed(() => labelEvery(this.points().length, this.plotWidth()));

  protected y(value: number): number {
    return PAD.top + (1 - value / this.scale().top) * (HEIGHT - PAD.top - PAD.bottom);
  }

  protected abstract x(index: number): number;

  protected tooltipLeft(index: number): number {
    return Math.min(Math.max(this.x(index), 70), Math.max(70, this.width() - 70));
  }
}

/** Histogramme : une barre par tranche, coins arrondis côté valeur, 2 px entre barres. */
@Component({
  selector: 'app-bar-chart',
  host: { class: 'relative block select-none' },
  template: `
    @if (width() > 0) {
      <svg [attr.width]="width()" [attr.height]="height" role="img" [attr.aria-label]="label()" class="block overflow-visible">
        @for (t of scale().ticks; track t) {
          <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="y(t)" [attr.y2]="y(t)"
                class="stroke-trait" stroke-width="1" />
          <text [attr.x]="pad.left - 8" [attr.y]="y(t)" dy="0.32em" text-anchor="end" class="fill-doux text-[11px] tabular-nums">{{ t }}</text>
        }
        @for (bar of bars(); track $index) {
          @if (bar.d) {
            <path [attr.d]="bar.d" class="transition-colors" [class]="hover() === $index ? 'fill-accent' : 'fill-flamme'" />
          }
          @if ($index % every() === 0) {
            <text [attr.x]="bar.cx" [attr.y]="baseline + 18" text-anchor="middle" class="fill-doux text-[11px]">{{ points()[$index].label }}</text>
          }
          <!-- Zone de survol plus large que la barre : facile à toucher. -->
          <rect [attr.x]="bar.slotX" [attr.y]="pad.top" [attr.width]="bar.slotW" [attr.height]="baseline - pad.top"
                fill="transparent" (pointerenter)="hover.set($index)" (pointerdown)="hover.set($index)" (pointerleave)="hover.set(null)" />
        }
        <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="baseline" [attr.y2]="baseline" class="stroke-doux" stroke-width="1" />
      </svg>
      @if (hover() !== null) {
        <div class="bulle" [style.left.px]="tooltipLeft(hover()!)" [style.top.px]="y(points()[hover()!].value) - 8">
          {{ points()[hover()!].tooltip }}
        </div>
      }
    }
  `,
  styles: `
    .bulle {
      position: absolute;
      transform: translate(-50%, -100%);
      pointer-events: none;
      white-space: nowrap;
      background: var(--color-noir);
      color: var(--color-blanc);
      font-size: 0.8rem;
      font-weight: 600;
      padding: 0.35rem 0.6rem;
    }
  `,
})
export class BarChart extends AxisChart {
  protected readonly bars = computed(() => {
    const points = this.points();
    const slot = this.plotWidth() / Math.max(1, points.length);
    const gap = Math.min(2, slot / 4);
    return points.map((point, i) => {
      const x = PAD.left + i * slot + gap / 2;
      const w = Math.max(1, slot - gap);
      const top = this.y(point.value);
      const h = this.baseline - top;
      const r = Math.min(4, w / 2, h);
      const d = point.value > 0
        ? `M${x},${this.baseline} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${this.baseline} Z`
        : '';
      return { d, cx: x + w / 2, slotX: PAD.left + i * slot, slotW: slot };
    });
  });

  protected x(index: number): number {
    return this.bars()[index]?.cx ?? 0;
  }
}

/** Courbe cumulée : trait de 2 px, aire légère, réticule et point au survol. */
@Component({
  selector: 'app-line-chart',
  host: { class: 'relative block select-none' },
  template: `
    @if (width() > 0) {
      <svg [attr.width]="width()" [attr.height]="height" role="img" [attr.aria-label]="label()" class="block overflow-visible"
           (pointermove)="track($event)" (pointerdown)="track($event)" (pointerleave)="hover.set(null)">
        @for (t of scale().ticks; track t) {
          <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="y(t)" [attr.y2]="y(t)"
                class="stroke-trait" stroke-width="1" />
          <text [attr.x]="pad.left - 8" [attr.y]="y(t)" dy="0.32em" text-anchor="end" class="fill-doux text-[11px] tabular-nums">{{ t }}</text>
        }
        <path [attr.d]="area()" class="fill-flamme/10" />
        <path [attr.d]="line()" fill="none" class="stroke-flamme" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        @for (p of points(); track $index) {
          @if ($index % every() === 0) {
            <text [attr.x]="x($index)" [attr.y]="baseline + 18" text-anchor="middle" class="fill-doux text-[11px]">{{ p.label }}</text>
          }
        }
        <line [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="baseline" [attr.y2]="baseline" class="stroke-doux" stroke-width="1" />
        @if (hover() !== null) {
          <line [attr.x1]="x(hover()!)" [attr.x2]="x(hover()!)" [attr.y1]="pad.top" [attr.y2]="baseline" class="stroke-doux" stroke-width="1" stroke-dasharray="3 3" />
          <circle [attr.cx]="x(hover()!)" [attr.cy]="y(points()[hover()!].value)" r="5" class="fill-flamme stroke-blanc" stroke-width="2" />
        }
        <!-- Toute la zone du graphique capte le survol, pas seulement le trait. -->
        <rect [attr.x]="pad.left" [attr.y]="pad.top" [attr.width]="plotWidth()" [attr.height]="baseline - pad.top" fill="transparent" />
      </svg>
      @if (hover() !== null) {
        <div class="bulle" [style.left.px]="tooltipLeft(hover()!)" [style.top.px]="y(points()[hover()!].value) - 10">
          {{ points()[hover()!].tooltip }}
        </div>
      }
    }
  `,
  styles: `
    .bulle {
      position: absolute;
      transform: translate(-50%, -100%);
      pointer-events: none;
      white-space: nowrap;
      background: var(--color-noir);
      color: var(--color-blanc);
      font-size: 0.8rem;
      font-weight: 600;
      padding: 0.35rem 0.6rem;
    }
  `,
})
export class LineChart extends AxisChart {
  private readonly stepX = computed(() => this.plotWidth() / Math.max(1, this.points().length - 1));

  protected readonly line = computed(() =>
    this.points().map((p, i) => `${i === 0 ? 'M' : 'L'}${this.x(i)},${this.y(p.value)}`).join(' '),
  );

  protected readonly area = computed(() => {
    const points = this.points();
    if (!points.length) return '';
    return `${this.line()} L${this.x(points.length - 1)},${this.baseline} L${this.x(0)},${this.baseline} Z`;
  });

  protected x(index: number): number {
    // Un seul point : au centre plutôt que collé à l'axe.
    return this.points().length === 1 ? PAD.left + this.plotWidth() / 2 : PAD.left + index * this.stepX();
  }

  protected track(event: PointerEvent): void {
    const svg = event.currentTarget as SVGElement;
    const offset = event.clientX - svg.getBoundingClientRect().left - PAD.left;
    const count = this.points().length;
    if (!count) return;
    const index = count === 1 ? 0 : Math.round(offset / this.stepX());
    this.hover.set(Math.min(count - 1, Math.max(0, index)));
  }
}

/** Anneau de répartition, avec sa légende chiffrée : le nom et la valeur ne dépendent jamais de la couleur seule. */
@Component({
  selector: 'app-donut-chart',
  host: { class: 'block' },
  template: `
    <div class="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
      <svg [attr.width]="size" [attr.height]="size" [attr.viewBox]="'0 0 ' + size + ' ' + size" role="img" [attr.aria-label]="label()" class="shrink-0">
        <g [attr.transform]="'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')'">
          @for (arc of arcs(); track arc.label) {
            <circle [attr.cx]="size / 2" [attr.cy]="size / 2" [attr.r]="radius" fill="none"
                    [attr.stroke]="arc.color" [attr.stroke-width]="hover() === $index ? thickness + 6 : thickness"
                    [attr.stroke-dasharray]="arc.dash" [attr.stroke-dashoffset]="arc.offset"
                    [style.opacity]="hover() === null || hover() === $index ? 1 : 0.35"
                    class="cursor-pointer transition-all"
                    (pointerenter)="hover.set($index)" (pointerdown)="hover.set($index)" (pointerleave)="hover.set(null)" />
          }
        </g>
        <text [attr.x]="size / 2" [attr.y]="size / 2 - 6" text-anchor="middle" class="fill-encre font-titre text-[34px]">{{ center().value }}</text>
        <text [attr.x]="size / 2" [attr.y]="size / 2 + 18" text-anchor="middle" class="fill-doux text-[12px]">{{ center().caption }}</text>
      </svg>
      <ul class="grid w-full gap-1 text-sm">
        @for (arc of arcs(); track arc.label) {
          <li class="flex items-center gap-2 px-2 py-1.5" [class.bg-papier]="hover() === $index"
              (pointerenter)="hover.set($index)" (pointerleave)="hover.set(null)">
            <span class="size-3 shrink-0 rounded-sm" [style.background]="arc.color" aria-hidden="true"></span>
            <span class="min-w-0 flex-1 truncate font-semibold" [title]="arc.label">{{ arc.label }}</span>
            <span class="tabular-nums">{{ arc.value }}</span>
            <span class="w-12 text-right text-doux tabular-nums">{{ arc.percent }}</span>
          </li>
          @if (arc.detail) {
            <li class="-mt-1 pl-7 text-xs text-doux">{{ arc.detail }}</li>
          }
        }
      </ul>
    </div>
  `,
})
export class DonutChart {
  readonly slices = input.required<Slice[]>();
  readonly label = input.required<string>();
  readonly unit = input('inscrits');
  protected readonly size = 200;
  protected readonly thickness = 30;
  protected readonly radius = (this.size - this.thickness - 8) / 2;
  protected readonly hover = signal<number | null>(null);

  private readonly total = computed(() => this.slices().reduce((sum, s) => sum + s.value, 0));

  protected readonly arcs = computed(() => {
    const total = this.total();
    const circumference = 2 * Math.PI * this.radius;
    const many = this.slices().filter((s) => s.value > 0).length > 1;
    let start = 0;
    return this.slices().map((slice) => {
      const length = total ? (slice.value / total) * circumference : 0;
      // 2 px de surface entre deux parts, sauf s'il n'y en a qu'une.
      const visible = Math.max(0, many ? length - 2 : length);
      const arc = {
        ...slice,
        dash: `${visible} ${circumference - visible}`,
        offset: -start,
        percent: total ? `${Math.round((slice.value / total) * 100)} %` : '0 %',
      };
      start += length;
      return arc;
    });
  });

  protected readonly center = computed(() => {
    const i = this.hover();
    const arcs = this.arcs();
    if (i !== null && arcs[i]) return { value: arcs[i].value, caption: arcs[i].percent + ' · ' + arcs[i].label.slice(0, 16) };
    return { value: this.total(), caption: this.unit() };
  });
}
