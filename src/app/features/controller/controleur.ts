import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LucideCamera,
  LucideCircleCheck,
  LucideCircleX,
  LucideHistory,
  LucideKeyboard,
  LucideLoaderCircle,
  LucideLogOut,
  LucideScanLine,
  LucideShieldOff,
  LucideTriangleExclamationPoint,
  LucideWifiOff,
} from '@lucide/angular';
import { Observable, switchMap } from 'rxjs';

import { ApiService, ScanHistory, ScanResult, StaffUser, errorMessage } from '../../core/api/api.service';
import { QrCamera, cameraErrorMessage } from './qr-camera';

const TZ = '+0000';
const NUMBER_LENGTH = 6;

type Session =
  | { kind: 'checking' }
  | { kind: 'anonymous' }
  | { kind: 'staff'; user: StaffUser }
  // Compte valide mais droit de scan retiré par l'administrateur : pas de caméra.
  | { kind: 'revoked'; user: StaffUser };

/**
 * camera   : la caméra cherche un QR, la saisie du numéro est possible
 * checking : validation en cours côté serveur
 * outcome  : résultat affiché, en attente du suivant (en fenêtre d'alerte si déjà utilisé)
 * network  : la requête n'a pas abouti, on peut la rejouer sans risque
 */
type Phase = 'camera' | 'checking' | 'outcome' | 'network';

type Tone = 'success' | 'warning' | 'danger';

export interface Outcome {
  tone: Tone;
  title: string;
  lines: string[];
  /** Ticket déjà utilisé ou rejeté : une fenêtre d'alerte qu'on ne peut pas manquer. */
  popup: boolean;
  participant?: ScanResult['participant'];
}

const TONE_CLASSES: Record<Tone, string> = {
  success: 'bg-succes text-blanc',
  warning: 'bg-ambre text-noir',
  danger: 'bg-erreur text-blanc',
};

const HISTORY_LABELS: Record<string, string> = {
  valid: 'Vérifié',
  served: 'Plat remis',
  rejected: 'Rejeté',
  cancelled: 'Annulé',
  already_consumed: 'Déjà utilisé',
  already_rejected: 'Déjà rejeté',
  invalid: 'Inconnu',
  revoked: 'Révoqué',
  expired: 'Expiré',
};

@Component({
  selector: 'app-controleur',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    LucideCamera,
    LucideCircleCheck,
    LucideCircleX,
    LucideHistory,
    LucideKeyboard,
    LucideLoaderCircle,
    LucideLogOut,
    LucideScanLine,
    LucideShieldOff,
    LucideTriangleExclamationPoint,
    LucideWifiOff,
  ],
  host: { class: 'clair' },
  styles: `
    :host { display: block; min-height: 100dvh; background: #0a0a0a; color: #fff; }
    .viseur { position: relative; aspect-ratio: 1; overflow: hidden; background: #000; }
    .viseur video { width: 100%; height: 100%; object-fit: cover; }
    .viseur::after {
      content: ''; position: absolute; inset: 14%;
      border: 4px solid #fb9603; border-radius: 18px;
      box-shadow: 0 0 0 100vmax rgb(0 0 0 / .35);
    }
    .numero { font-size: 1.75rem; letter-spacing: .3em; text-transform: uppercase; text-align: center; font-weight: 700; }
    .numero::placeholder { letter-spacing: .3em; color: #b8c4cc; }
  `,
  template: `
    @if (!online()) {
      <p class="flex items-center justify-center gap-2 bg-erreur px-4 py-2 text-center font-semibold" role="alert">
        <svg lucideWifiOff aria-hidden="true" class="size-5"></svg> Hors ligne : aucune validation possible.
      </p>
    }

    <header class="flex items-center justify-between gap-3 bg-noir px-4 py-3 border-b-4 border-flamme">
      <div class="flex items-center gap-3">
        <img src="brand/logo-pulse.webp" alt="" class="h-10 w-auto" width="43" height="40" />
        <div class="leading-tight">
          <p class="font-titre text-xl uppercase">Contrôle des plats</p>
          @if (user(); as u) { <p class="text-xs text-neutral-300">{{ u.first_name || u.email }}</p> }
        </div>
      </div>
      @if (user()) {
        <div class="flex items-center gap-4">
          <p class="text-right leading-tight"><span class="font-titre text-2xl text-ambre">{{ stats()?.served_count ?? 0 }}</span><br /><span class="text-[10px] uppercase">servis</span></p>
          <button type="button" class="p-2" (click)="toggleHistory()" [attr.aria-pressed]="showHistory()" aria-label="Historique">
            <svg lucideHistory aria-hidden="true"></svg>
          </button>
          <button type="button" class="p-2" (click)="logout()" aria-label="Déconnexion">
            <svg lucideLogOut aria-hidden="true"></svg>
          </button>
        </div>
      }
    </header>

    <main class="mx-auto max-w-md px-4 py-5">
      @switch (session().kind) {
        @case ('checking') {
          <p class="flex items-center gap-2"><svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> Chargement…</p>
        }
        @case ('anonymous') {
          <form [formGroup]="loginForm" (ngSubmit)="login()" novalidate class="grid gap-5 bg-blanc p-6 text-noir">
            <h1 class="font-titre text-3xl text-accent uppercase">Connexion contrôleur</h1>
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
        @case ('revoked') {
          <section class="mx-auto max-w-md border-2 border-ambre bg-white/10 p-6 text-center" role="alert" aria-labelledby="titre-retire">
            <svg lucideShieldOff class="mx-auto size-12 text-ambre" aria-hidden="true"></svg>
            <h1 id="titre-retire" class="mt-3 font-titre text-3xl uppercase">Droit de scan retiré</h1>
            <p class="mt-3 text-neutral-200">L'administrateur a retiré ton droit de scanner et de valider les tickets. Demande-lui de te le redonner, puis vérifie à nouveau.</p>
            <button type="button" class="btn btn-feu mt-6 w-full" [disabled]="busy()" (click)="checkAgain()">
              @if (busy()) { <svg lucideLoaderCircle class="animate-spin" aria-hidden="true"></svg> } Vérifier à nouveau
            </button>
          </section>
        }
        @case ('staff') {
          @if (showHistory()) {
            <section aria-labelledby="titre-historique">
              <h1 id="titre-historique" class="font-titre text-3xl uppercase">Mes derniers scans</h1>
              <p class="mt-1 text-sm text-neutral-300">{{ stats()?.served_count ?? 0 }} plats remis</p>
              <ol class="mt-4 grid gap-2">
                @for (item of stats()?.items ?? []; track $index) {
                  <li class="flex items-center justify-between gap-3 bg-white/10 px-3 py-2 text-sm">
                    <span>{{ item.scanned_at | date: 'HH:mm:ss' : tz }}</span>
                    <span class="truncate">{{ item.participant ?? '—' }}</span>
                    <span class="shrink-0 font-semibold">{{ historyLabel(item.result) }}</span>
                  </li>
                } @empty {
                  <li class="text-neutral-300">Aucun scan pour le moment.</li>
                }
              </ol>
              <button type="button" class="btn btn-feu mt-6 w-full" (click)="toggleHistory()">Retour au scan</button>
            </section>
          } @else {
            <div class="viseur" [class.hidden]="phase() !== 'camera' && phase() !== 'checking'">
              <video #video muted playsinline aria-label="Image de la caméra"></video>
              @if (phase() === 'checking') {
                <div class="absolute inset-0 z-10 flex items-center justify-center bg-black/60">
                  <svg lucideLoaderCircle class="size-12 animate-spin text-ambre" aria-hidden="true"></svg>
                </div>
              }
            </div>

            @if (phase() === 'camera') {
              @if (cameraError()) {
                <div class="mt-4 bg-blanc p-4 text-noir" role="alert">
                  <p class="flex items-center gap-2 font-semibold"><svg lucideCamera aria-hidden="true"></svg> {{ cameraError() }}</p>
                  <button type="button" class="btn btn-noir mt-3" (click)="startCamera()">Réessayer la caméra</button>
                </div>
              } @else {
                <p class="mt-4 flex items-center justify-center gap-2 text-center text-lg">
                  <svg lucideScanLine aria-hidden="true" class="text-ambre"></svg> Vise le QR code : il est validé dès la lecture
                </p>
              }

              <form [formGroup]="numberForm" (ngSubmit)="submitNumber()" novalidate class="mt-5 bg-blanc p-4 text-noir" aria-labelledby="titre-saisie">
                <h2 id="titre-saisie" class="flex items-center gap-2 font-semibold">
                  <svg lucideKeyboard aria-hidden="true" class="size-5 text-accent"></svg> Le scan ne passe pas ?
                </h2>
                <label for="numero" class="mt-1 block text-sm text-doux">Saisis le code de secours à 6 caractères, imprimé sous le QR code (pas le numéro de tombola).</label>
                <div class="mt-3 flex gap-2">
                  <input id="numero" formControlName="number" class="champ numero min-w-0 flex-1" maxlength="12"
                         placeholder="BD9K3F" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" />
                  <button type="submit" class="btn btn-feu shrink-0 px-5">Valider</button>
                </div>
                @if (numberError()) { <p class="mt-2 font-semibold text-erreur" role="alert">{{ numberError() }}</p> }
              </form>
            }

            @if (phase() === 'outcome') {
              @if (outcome(); as o) {
                @if (!o.popup) {
                  <section class="apparait p-6" [class]="toneClass(o.tone)" role="status">
                    <p class="flex items-center gap-3 font-titre text-4xl leading-none uppercase">
                      @if (o.tone === 'success') { <svg lucideCircleCheck aria-hidden="true" class="size-10 shrink-0"></svg> }
                      @else if (o.tone === 'danger') { <svg lucideCircleX aria-hidden="true" class="size-10 shrink-0"></svg> }
                      @else { <svg lucideTriangleExclamationPoint aria-hidden="true" class="size-10 shrink-0"></svg> }
                      {{ o.title }}
                    </p>
                    @if (o.participant; as p) {
                      <div class="mt-5 bg-blanc p-4 text-noir">
                        <p class="font-titre text-4xl leading-none uppercase">{{ p.last_name }}</p>
                        <p class="font-titre text-3xl leading-tight text-accent uppercase">{{ p.first_name }}</p>
                        <p class="mt-2 text-lg">{{ p.school }} · {{ p.promotion }}</p>
                        <p class="mt-1 text-sm text-doux">Code {{ p.number }}@if (p.raffle_number) { · Tombola <strong class="text-noir">{{ p.raffle_number }}</strong> }</p>
                      </div>
                    }
                    @for (line of o.lines; track $index) { <p class="mt-3 text-lg">{{ line }}</p> }
                  </section>
                  <button type="button" class="btn btn-feu mt-5 w-full py-5 text-2xl" (click)="next()">
                    <svg lucideScanLine aria-hidden="true"></svg> Scanner le suivant
                  </button>
                }
              }
            }

            @if (phase() === 'network') {
              <section class="bg-ambre p-5 text-noir" role="alert">
                <p class="flex items-center gap-2 font-titre text-2xl uppercase"><svg lucideWifiOff aria-hidden="true"></svg> Pas de réponse</p>
                <p class="mt-2">{{ networkError() }}</p>
                <p class="mt-2 text-sm">Réessayer est sans risque : si le plat a déjà été validé, le serveur l'indiquera.</p>
                <button type="button" class="btn btn-noir mt-4 w-full" (click)="retry()">Réessayer</button>
                <button type="button" class="btn btn-blanc mt-3 w-full" (click)="next()">Abandonner ce scan</button>
              </section>
            }
          }
        }
      }
    </main>

    @if (phase() === 'outcome' && outcome()?.popup) {
      @if (outcome(); as o) {
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <section class="apparait w-full max-w-sm border-4 border-blanc bg-erreur p-6 text-blanc"
                   role="alertdialog" aria-modal="true" aria-labelledby="titre-alerte" aria-describedby="texte-alerte">
            <svg lucideTriangleExclamationPoint aria-hidden="true" class="size-14"></svg>
            <h2 id="titre-alerte" class="mt-2 font-titre text-4xl leading-none uppercase">{{ o.title }}</h2>
            @if (o.participant; as p) {
              <div class="mt-4 bg-blanc p-3 text-noir">
                <p class="font-titre text-2xl leading-tight uppercase">{{ p.last_name }} {{ p.first_name }}</p>
                <p>{{ p.school }} · {{ p.promotion }}</p>
                <p class="text-sm text-doux">Code {{ p.number }}@if (p.raffle_number) { · Tombola {{ p.raffle_number }} }</p>
              </div>
            }
            <div id="texte-alerte">
              @for (line of o.lines; track $index) { <p class="mt-3 text-lg font-semibold">{{ line }}</p> }
            </div>
            <button #closeAlert type="button" class="btn btn-blanc mt-6 w-full py-4 text-xl" (click)="next()">Compris, scanner le suivant</button>
          </section>
        </div>
      }
    }
  `,
})
export class Controleur {
  private readonly api = inject(ApiService);
  private readonly camera = new QrCamera();
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly closeAlert = viewChild<ElementRef<HTMLButtonElement>>('closeAlert');

  protected readonly tz = TZ;
  protected readonly session = signal<Session>({ kind: 'checking' });
  protected readonly phase = signal<Phase>('camera');
  protected readonly outcome = signal<Outcome | null>(null);
  protected readonly stats = signal<ScanHistory | null>(null);
  protected readonly showHistory = signal(false);
  protected readonly cameraError = signal('');
  protected readonly networkError = signal('');
  protected readonly numberError = signal('');
  protected readonly loginError = signal('');
  protected readonly busy = signal(false);
  protected readonly online = signal(navigator.onLine);

  private lastRequest: (() => Observable<ScanResult>) | null = null;
  private retrying = false;
  private cameraRunning = false;

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly numberForm = this.fb.group({ number: [''] });

  constructor() {
    this.api
      .csrf()
      .pipe(switchMap(() => this.api.me()))
      .subscribe({ next: (user) => this.enter(user), error: () => this.session.set({ kind: 'anonymous' }) });

    const setOnline = () => this.online.set(navigator.onLine);
    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOnline);

    // La caméra tourne dès que le viseur est à l'écran, et s'arrête sinon.
    effect(() => {
      const element = this.video()?.nativeElement;
      if (element && !this.cameraRunning) void this.startCamera();
      if (!element && this.cameraRunning) this.stopCamera();
    });

    // La fenêtre d'alerte prend le focus : « Entrée » ou un tap la ferme.
    effect(() => this.closeAlert()?.nativeElement.focus());

    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', setOnline);
      window.removeEventListener('offline', setOnline);
      this.stopCamera();
    });
  }

  protected user(): StaffUser | null {
    const s = this.session();
    return s.kind === 'staff' || s.kind === 'revoked' ? s.user : null;
  }

  async startCamera(): Promise<void> {
    const element = this.video()?.nativeElement;
    if (!element) return;
    this.cameraError.set('');
    this.cameraRunning = true;
    try {
      await this.camera.start(element, (text) => this.onScan(text));
    } catch (error) {
      this.cameraRunning = false;
      this.cameraError.set(cameraErrorMessage(error));
    }
  }

  private stopCamera(): void {
    this.camera.stop();
    this.cameraRunning = false;
  }

  /** Appelé par la caméra à chaque QR lu : la lecture vaut validation. Ignoré tant qu'un résultat est à l'écran. */
  onScan(text: string): void {
    if (this.phase() !== 'camera') return;
    const token = text.trim();
    this.send(() => this.api.consume({ token }));
  }

  protected submitNumber(): void {
    if (this.phase() !== 'camera') return;
    const number = normalizeNumber(this.numberForm.getRawValue().number);
    if (number.length !== NUMBER_LENGTH) {
      this.numberError.set(`Le code compte ${NUMBER_LENGTH} caractères, par exemple BD9K3F.`);
      return;
    }
    this.numberError.set('');
    this.send(() => this.api.consume({ number }));
  }

  protected retry(): void {
    if (!this.lastRequest) return;
    this.retrying = true;
    this.send(this.lastRequest);
  }

  protected next(): void {
    this.outcome.set(null);
    this.lastRequest = null;
    this.retrying = false;
    this.numberForm.reset();
    this.numberError.set('');
    this.phase.set('camera');
  }

  protected toggleHistory(): void {
    this.showHistory.update((v) => !v);
    if (this.showHistory()) this.refreshStats();
    else this.next();
  }

  protected historyLabel(result: string): string {
    return HISTORY_LABELS[result] ?? result;
  }

  protected toneClass(tone: Tone): string {
    return TONE_CLASSES[tone];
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
    const leave = () => {
      this.stopCamera();
      this.stats.set(null);
      this.next();
      this.session.set({ kind: 'anonymous' });
    };
    this.api.logout().subscribe({ complete: leave, error: leave });
  }

  protected checkAgain(): void {
    this.busy.set(true);
    this.api.me().subscribe({
      next: (user) => {
        this.busy.set(false);
        this.enter(user);
      },
      error: () => {
        this.busy.set(false);
        this.session.set({ kind: 'anonymous' });
      },
    });
  }

  private enter(user: StaffUser): void {
    // Contrôleur ou administrateur venu prêter main-forte : le serveur applique la même règle.
    if (!user.can_scan) {
      this.session.set({ kind: 'revoked', user });
      return;
    }
    this.session.set({ kind: 'staff', user });
    this.next();
    this.refreshStats();
  }

  private refreshStats(): void {
    this.api.history().subscribe({ next: (stats) => this.stats.set(stats), error: () => undefined });
  }

  private send(request: () => Observable<ScanResult>): void {
    this.lastRequest = request;
    this.phase.set('checking');
    request().subscribe({
      next: (result) => this.show(result),
      error: (e: unknown) => {
        const user = this.user();
        if (e instanceof HttpErrorResponse && e.status === 403 && isScanRevoked(e) && user) {
          // Droit retiré pendant le service : le prochain scan l'annonce clairement.
          this.session.set({ kind: 'revoked', user: { ...user, can_scan: false } });
          return;
        }
        if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) {
          this.session.set({ kind: 'anonymous' });
          this.loginError.set('Session expirée : reconnecte-toi.');
          return;
        }
        if (e instanceof HttpErrorResponse && e.status === 400) {
          // Contenu refusé par le serveur : ce n'est pas un problème réseau.
          this.show({ ok: false, result: 'invalid', message: "QR code non reconnu : il ne provient pas de The Pulse." });
          return;
        }
        this.networkError.set(errorMessage(e));
        this.phase.set('network');
      },
    });
  }

  private show(result: ScanResult): void {
    const outcome = describe(result, this.retrying);
    this.retrying = false;
    this.outcome.set(outcome);
    this.phase.set('outcome');
    vibrate(outcome.tone === 'success' ? [120] : [80, 60, 80, 60, 80]);
    this.refreshStats();
  }
}

function isScanRevoked(error: HttpErrorResponse): boolean {
  return (error.error as { code?: string } | null)?.code === 'scan_revoked';
}

/** « n° bd9-k3f » → « BD9K3F ». Le serveur applique la même règle. */
export function normalizeNumber(raw: string): string {
  let value = raw.trim().toUpperCase();
  for (const prefix of ['N°', 'Nº', '#']) {
    if (value.startsWith(prefix)) value = value.slice(prefix.length);
  }
  return value.replace(/[\s.-]/g, '');
}

function hour(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return `${String(date.getUTCHours()).padStart(2, '0')}h${String(date.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * Résultat du serveur → ce que le contrôleur doit lire d'un coup d'œil.
 * afterRetry : la validation est rejouée après une coupure ; si le serveur l'avait déjà
 * enregistrée pour ce même contrôleur, c'est un succès, pas une alerte.
 */
export function describe(result: ScanResult, afterRetry = false): Outcome {
  const participant = result.participant;
  switch (result.result) {
    case 'served':
      return {
        tone: 'success',
        title: 'Plat remis',
        lines: ['Ticket validé : il ne pourra plus servir.'],
        popup: false,
        participant,
      };
    case 'already_consumed':
      if (afterRetry && result.same_controller) {
        return {
          tone: 'success',
          title: 'Plat remis',
          lines: [`Validation bien enregistrée à ${hour(result.consumed_at)} malgré la coupure.`],
          popup: false,
          participant,
        };
      }
      return {
        tone: 'danger',
        title: 'QR code déjà utilisé',
        lines: [
          result.same_controller
            ? `Tu as déjà validé ce ticket à ${hour(result.consumed_at)}.`
            : `Plat servi à ${hour(result.consumed_at)}${result.consumed_by ? ` par ${result.consumed_by}` : ''}.`,
          'Ne pas servir une seconde fois.',
        ],
        popup: true,
        participant,
      };
    case 'already_rejected':
      return {
        tone: 'danger',
        title: 'Ticket rejeté',
        lines: [
          `Rejeté à ${hour(result.rejected_at)}${result.rejected_by ? ` par ${result.rejected_by}` : ''}.`,
          ...(result.reason ? [`Motif : ${result.reason}.`] : []),
          'Ne pas servir.',
        ],
        popup: true,
        participant,
      };
    case 'revoked':
    case 'expired':
    case 'invalid':
    default:
      return {
        tone: 'danger',
        title: 'Ticket refusé',
        lines: [result.message ?? 'Ce ticket ne peut pas être utilisé.'],
        popup: false,
      };
  }
}

function vibrate(pattern: number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* Vibration non disponible. */
  }
}
