import { Component, input } from '@angular/core';

/** En-tête de page : ciel de l'affiche, grand titre, sol du terrain. */
@Component({
  selector: 'app-page-head',
  template: `
    <header class="ciel">
      <div class="mx-auto max-w-6xl px-4 pt-10 pb-6 sm:px-8 sm:pt-14">
        @if (kicker()) {
          <p class="tag mb-4 bg-jaune text-sm text-noir">{{ kicker() }}</p>
        }
        <h1 class="apparait font-titre text-5xl leading-none uppercase sm:text-7xl">{{ title() }}</h1>
        @if (lead()) {
          <p class="mt-4 max-w-2xl text-lg text-blue-50">{{ lead() }}</p>
        }
      </div>
      <div class="sol"></div>
    </header>
  `,
})
export class PageHead {
  readonly title = input.required<string>();
  readonly kicker = input<string>('');
  readonly lead = input<string>('');
}
