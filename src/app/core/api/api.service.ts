import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface EventInfo {
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  location: string;
  registration_open: boolean;
}

export interface ProgramItem {
  id: string;
  title: string;
  description: string;
  speaker: string;
  category: string;
  category_label: string;
  start_time: string;
  end_time: string;
  location: string;
}

export interface Content {
  id: string;
  section: string;
  title: string;
  content: string;
  image: string | null;
  sort_order: number;
}

export interface Registration {
  last_name: string;
  first_name: string;
  school: string;
  promotion: string;
  consent: boolean;
  device_hash: string;
}

export interface RegistrationResult {
  token: string;
  first_name: string;
  last_name: string;
  raffle_number: string | null;
  warning: string | null;
}

export type TicketStatus = 'active' | 'consumed' | 'rejected' | 'revoked' | 'expired';

export interface TicketInfo {
  status: TicketStatus;
  first_name: string;
  last_name: string;
  school: string;
  promotion: string;
  raffle_number: string | null;
}

/** Toutes les règles vivent dans Django : ce service ne fait que transmettre. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  currentEvent(): Observable<EventInfo> {
    return this.http.get<EventInfo>('/api/events/current/');
  }

  program(): Observable<ProgramItem[]> {
    return this.http.get<ProgramItem[]>('/api/events/program/');
  }

  contents(section: string): Observable<Content[]> {
    return this.http.get<Content[]>('/api/events/contents/', { params: { section } });
  }

  checkName(last_name: string, first_name: string): Observable<{ warning: string | null }> {
    return this.http.post<{ warning: string | null }>('/api/participants/check-name/', { last_name, first_name });
  }

  register(body: Registration): Observable<RegistrationResult> {
    return this.http.post<RegistrationResult>('/api/participants/register/', body);
  }

  ticketStatus(token: string): Observable<TicketInfo> {
    return this.http.post<TicketInfo>('/api/qr-code/status/', { token });
  }

  /** Le jeton voyage dans le corps de la requête, jamais dans l'URL. */
  renderTicket(token: string, format: 'png' | 'pdf'): Observable<Blob> {
    return this.http.post('/api/qr-code/render/', { token, format }, { responseType: 'blob' });
  }

  // --- Espace administrateur (session Django, cookie HttpOnly + CSRF) ---

  csrf(): Observable<unknown> {
    return this.http.get('/api/auth/csrf/');
  }

  login(email: string, password: string): Observable<StaffUser> {
    return this.http.post<StaffUser>('/api/auth/login/', { email, password });
  }

  logout(): Observable<unknown> {
    return this.http.post('/api/auth/logout/', {});
  }

  me(): Observable<StaffUser> {
    return this.http.get<StaffUser>('/api/auth/me/');
  }

  adminEvent(): Observable<AdminEvent> {
    return this.http.get<AdminEvent>('/api/admin/event/');
  }

  setRegistrationOpen(registration_open: boolean): Observable<AdminEvent> {
    return this.http.patch<AdminEvent>('/api/admin/event/', { registration_open });
  }

  // --- Contrôle des repas : un refus métier répond 200 avec ok=false ---

  /** Le scan valide directement : le ticket est désigné par son QR ou par son numéro imprimé. */
  consume(ticket: { token: string } | { number: string }): Observable<ScanResult> {
    return this.http.post<ScanResult>('/api/restoration/consume/', ticket);
  }

  history(): Observable<ScanHistory> {
    return this.http.get<ScanHistory>('/api/restoration/history/');
  }

  adminStats(): Observable<AdminStats> {
    return this.http.get<AdminStats>('/api/admin/stats/');
  }

  raffle(): Observable<RaffleSettings> {
    return this.http.get<RaffleSettings>('/api/admin/raffle/');
  }

  setRaffle(body: { prefix: string; digits: number; next: number }): Observable<RaffleSettings> {
    return this.http.patch<RaffleSettings>('/api/admin/raffle/', body);
  }

  participants(q: string, page: number): Observable<ParticipantPage> {
    return this.http.get<ParticipantPage>('/api/admin/participants/', { params: { q, page } });
  }

  setRaffleNumber(id: string, raffle_number: string): Observable<ParticipantRow> {
    return this.http.patch<ParticipantRow>(`/api/admin/participants/${id}/`, { raffle_number });
  }

  controllers(): Observable<Controller[]> {
    return this.http.get<Controller[]>('/api/admin/controllers/');
  }

  createController(body: NewController): Observable<Controller> {
    return this.http.post<Controller>('/api/admin/controllers/', body);
  }

  /** Accorder ou retirer le droit de scan, ou redéfinir le mot de passe. */
  updateController(id: number, change: { can_scan?: boolean; password?: string }): Observable<Controller> {
    return this.http.patch<Controller>(`/api/admin/controllers/${id}/`, change);
  }

  sitePoster(format: 'png' | 'pdf'): Observable<Blob> {
    return this.http.get('/api/admin/site-poster/', { params: { output: format }, responseType: 'blob' });
  }
}

export interface RaffleSettings {
  prefix: string;
  digits: number;
  next: number;
  /** Numéro que recevra le prochain participant. */
  preview: string;
}

export interface ParticipantRow {
  id: string;
  last_name: string;
  first_name: string;
  school: string;
  promotion: string;
  raffle_number: string | null;
  served: boolean;
}

export interface ParticipantPage {
  count: number;
  page: number;
  page_size: number;
  items: ParticipantRow[];
}

export interface StaffUser {
  email: string;
  first_name: string;
  last_name: string;
  role: 'super_admin' | 'controller';
  /** Faux quand l'administrateur a retiré le droit de scan à ce contrôleur. */
  can_scan: boolean;
}

export interface Controller {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  can_scan: boolean;
  is_active: boolean;
  last_login: string | null;
  /** Repas validés par ce contrôleur pour l'événement en cours. */
  served: number;
}

export interface NewController {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  can_scan: boolean;
}

export interface StatGroup {
  label: string;
  count: number;
  served?: number;
  /** Regroupement « Autres » des plus petites valeurs. */
  other: boolean;
}

export interface TimeBucket {
  start: string;
  count: number;
  cumulative: number;
}

export interface AdminStats {
  totals: { participants: number; served: number; rejected: number; waiting: number; schools: number };
  schools: StatGroup[];
  classes: StatGroup[];
  registrations: { step: 'hour' | 'day'; buckets: TimeBucket[] };
  meals: { step: 'slot' | 'hour' | 'day'; minutes: number; buckets: TimeBucket[] };
}

export type ScanResultCode =
  | 'valid'
  | 'served'
  | 'rejected'
  | 'cancelled'
  | 'already_consumed'
  | 'already_rejected'
  | 'invalid'
  | 'revoked'
  | 'expired';

export interface ScanResult {
  ok: boolean;
  result: ScanResultCode;
  message?: string;
  participant?: { first_name: string; last_name: string; school: string; promotion: string; number: string; raffle_number: string | null };
  consumed_at?: string;
  consumed_by?: string | null;
  same_controller?: boolean;
  rejected_at?: string;
  rejected_by?: string | null;
  reason?: string | null;
}

export interface ScanHistory {
  served_count: number;
  rejected_count: number;
  items: { scanned_at: string; action: string; result: ScanResultCode; participant: string | null }[];
}

export interface AdminEvent {
  name: string;
  registration_open: boolean;
  participants: number;
  served: number;
  rejected: number;
}

/** Message lisible pour une erreur d'API, quelle qu'en soit la forme. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Connexion impossible. Vérifie ta connexion internet puis réessaie.';
    if (error.status === 429) return 'Trop de tentatives. Patiente une minute puis réessaie.';
    const message = (error.error as { message?: string } | null)?.message;
    if (message) return message;
  }
  return 'Une erreur est survenue. Réessaie dans un instant.';
}
