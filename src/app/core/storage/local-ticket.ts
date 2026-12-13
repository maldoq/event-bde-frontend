import { Injectable, signal } from '@angular/core';

const TICKET_KEY = 'weekoff.ticket.v1';
const DEVICE_KEY = 'weekoff.device.v1';
const REGISTERED_KEY = 'weekoff.registered.v1';

/**
 * Le jeton n'existe que sur l'appareil d'inscription : le serveur n'en garde que l'empreinte.
 * Une fois inscrit, cet appareil ne voit plus le formulaire (le serveur refuse aussi).
 * Le stockage peut être indisponible (navigation privée) : tout est protégé.
 */
@Injectable({ providedIn: 'root' })
export class LocalTicket {
  private memoryId = '';
  /** Suivi en direct : le bouton de l'en-tête passe à « Mon ticket » dès l'enregistrement. */
  readonly registered = signal(this.isRegistered());

  get(): string | null {
    return read(TICKET_KEY);
  }

  /** Appelé juste après l'inscription : garde le ticket et verrouille le formulaire. */
  save(token: string): void {
    write(TICKET_KEY, token);
    this.markRegistered();
  }

  markRegistered(): void {
    write(REGISTERED_KEY, '1');
    this.registered.set(true);
  }

  isRegistered(): boolean {
    return read(REGISTERED_KEY) === '1' || !!this.get();
  }

  /** Identifiant aléatoire de ce navigateur, exigé par le serveur : un appareil, une inscription. */
  deviceId(): string {
    let id = read(DEVICE_KEY);
    if (!id) {
      id = this.memoryId || randomId();
      this.memoryId = id;
      write(DEVICE_KEY, id);
    }
    return id;
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Le cookie posé par le serveur verrouille quand même l'appareil. */
  }
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
