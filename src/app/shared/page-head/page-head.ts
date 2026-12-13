import { Component, input } from '@angular/core';

/** En-tête de page : grand titre blanc sur noir, brochettes de l'affiche au bord. */
@Component({
  selector: 'app-page-head',
  template: `
    <header class="relative overflow-hidden border-b border-trait">
      <img src="brand/brochettes.webp" alt="" width="250" height="640"
           class="pointer-events-none absolute -top-6 right-0 hidden w-36 sm:block" />
      <div class="relative mx-auto max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
        <h1 class="apparait titre-section">{{ title() }}</h1>
        @if (lead()) { <p class="mt-2 font-script text-3xl text-ambre">{{ lead() }}</p> }
      </div>
    </header>
  `,
})
export class PageHead {
  readonly title = input.required<string>();
  readonly lead = input<string>('');
}
