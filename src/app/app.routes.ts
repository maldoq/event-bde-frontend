import { Routes } from '@angular/router';

import { PublicLayout } from './layout/public-layout';

export const routes: Routes = [
  {
    path: '',
    component: PublicLayout,
    children: [
      { path: '', title: "The Pulse 2 · BDE INP-HB", loadComponent: () => import('./features/public/home/home').then((m) => m.Home) },
      { path: 'enregistrement', title: "Enregistrement · The Pulse 2", loadComponent: () => import('./features/public/tickets/tickets').then((m) => m.Tickets) },
    ],
  },
  { path: 'controleur', title: "Contrôle des plats · The Pulse 2", loadComponent: () => import('./features/controller/controleur').then((m) => m.Controleur) },
  { path: 'admin', title: "Administration · The Pulse 2", loadComponent: () => import('./features/admin/admin').then((m) => m.Admin) },
  // Anciennes adresses déjà partagées : elles mènent toutes à la page d'enregistrement.
  { path: 'tickets', redirectTo: 'enregistrement' },
  { path: 'inscription', redirectTo: 'enregistrement' },
  { path: 'mon-qr-code', redirectTo: 'enregistrement' },
  { path: '**', redirectTo: '' },
];
