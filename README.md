# The Pulse 2 : frontend

Site de The Pulse 2, le traditionnel BBQ des polytechs, organisé par le BDE de l'INP-HB. Angular 21 et Tailwind 4.

API : [event-bde-backend](https://github.com/maldoq/event-bde-backend).

## Pages

| Adresse | Rôle |
|---|---|
| `/` | Accueil : date, programme, appel à prestation |
| `/enregistrement` | Inscription, ticket avec QR code et numéro de tombola |
| `/controleur` | Scan des tickets et remise des plats |
| `/admin` | Inscriptions, affiche, statistiques, tombola, contrôleurs |

## Démarrer

Prérequis : Node 22 et l'API lancée sur le port 8001.

```bash
npm install
npm start
```

Le site est sur http://localhost:4201.

La caméra n'est accessible qu'en HTTPS ou sur `localhost`. Pour tester sur un téléphone du même Wi-Fi :

```bash
npm start -- --host 0.0.0.0 --ssl
```

## Tests et construction

```bash
npx ng test --watch=false
npx ng build
```

Le résultat est dans `dist/frontend/browser`. Il est servi sous `https://bde.inphb.ci/weekoff/` (dossier `public_html/weekoff`).

À chaque envoi sur `main`, GitHub teste et construit le site, puis place le résultat sur la branche `site`, que le serveur installe. Ne pas modifier cette branche à la main.
