import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

export function remaining(target: number, now: number) {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  return {
    done: total === 0,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

@Component({
  selector: 'app-countdown',
  template: `
    @if (left().done) {
      <p class="tag bg-ambre text-noir text-2xl">C'est parti !</p>
    } @else {
      <div class="flex gap-1.5" role="timer" [attr.aria-label]="label()">
        @for (unit of units(); track unit.label) {
          <div class="min-w-16 border border-trait bg-charbon px-2 pt-1.5 pb-1.5 text-center">
            <span class="block font-titre text-3xl leading-none text-ambre">{{ unit.value }}</span>
            <span class="block text-[10px] font-semibold uppercase tracking-wide text-doux">{{ unit.label }}</span>
          </div>
        }
      </div>
    }
  `,
})
export class Countdown {
  readonly target = input.required<string>();

  private readonly now = signal(Date.now());
  protected readonly left = computed(() => remaining(new Date(this.target()).getTime(), this.now()));
  protected readonly units = computed(() => {
    const l = this.left();
    const pad = (n: number) => String(n).padStart(2, '0');
    return [
      { label: 'jours', value: pad(l.days) },
      { label: 'heures', value: pad(l.hours) },
      { label: 'min', value: pad(l.minutes) },
      { label: 'sec', value: pad(l.seconds) },
    ];
  });
  protected readonly label = computed(() => {
    const l = this.left();
    return `Début dans ${l.days} jours, ${l.hours} heures et ${l.minutes} minutes`;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
