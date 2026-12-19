# Tunely — frontend web

Interface web de Tunely : authentication Clerk, création/rejointure de Rooms, file d’attente collaborative et lecture YouTube synchronisée. Le backend FastAPI vit dans un projet séparé ; ce dépôt ne contient que le frontend.

## Démarrage

```bash
npm install
cp .env.example .env.local
npm run dev
```

Variables dans `.env.local` :

| Variable | Rôle |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clé publique Clerk (obligatoire, erreur au démarrage sinon). |
| `VITE_API_URL` | Base HTTP de l’API, `http://localhost:8000` par défaut. |
| `VITE_WS_URL` | Origine WebSocket, déduite de `VITE_API_URL` si absente. |

L’application appelle `POST /rooms/`, `/rooms/{code}/join|leave|transfer`, `GET /rooms/{code}`, `DELETE /rooms/{code}` et `/rooms/{code}/ws`. Le token Clerk est envoyé en `Authorization: Bearer` sur HTTP et comme unique sous-protocole (`Sec-WebSocket-Protocol`) lors du handshake WebSocket : il n’apparaît jamais dans l’URL. Le backend doit négocier ce sous-protocole pour authentifier la connexion.

## Scripts

| Commande | Description |
| --- | --- |
| `npm run dev` | Serveur Vite de développement. |
| `npm run build` | Typecheck (`tsc -b`) puis build de production. |
| `npm run preview` | Sert le build de production. |
| `npm run lint` | ESLint sur le dépôt. |
| `npm test` / `npm run test:watch` | Tests unitaires Vitest (jsdom). |
| `npm run test:e2e` | Parcours Playwright. |

## Architecture

- `src/api/rooms.ts` : client REST typé, gestion des erreurs et URL du socket.
- `src/types/ws.ts` : contrat du wire protocol (`{ event, data }`, `serverTime`) et validation des trames.
- `src/hooks/roomClient.ts` : machine à états du WebSocket hors React — reconnexion, horloge serveur, événements entrants et commandes sortantes.
- `src/hooks/useRoomSocket.ts` : abonnement React au client.
- `src/context/app-context.ts` : store zustand — session, Room et actions partagées ; `useApp()` le lit sans Provider de contexte.
- `src/context/AppContext.tsx` : synchronise Clerk et le socket dans le store, puis applique le mode (`REMOTE` / `PARTY`).
- `src/components/RoomPage.tsx` : vue unique de la Room (hôte et invité), permissions dérivées de l’état live.
- `src/hooks/usePlayer.ts` / `useYouTubePlayer.ts` : position calculée depuis l’horloge serveur, player IFrame caché et correction de dérive.
- `src/api/itunes.ts` : recherche du titre officiel (durée, artiste, pochette) avant ajout à la file.

L’état du serveur est la seule source de vérité : l’UI n’applique aucun optimisme sur la file, la lecture ou les rôles. Les `hostId` / `playerUserId` sont des identifiants d’utilisateur Clerk.

## Tests end-to-end

```bash
npx playwright install chromium
cp .env.e2e.example .env.e2e.local
npm run test:e2e
```

`.env.e2e.local` contient `CLERK_SECRET_KEY` (serveur, jamais exposé au navigateur) et `E2E_USER_EMAIL` d’un utilisateur de test existant. Sans `E2E_USER_EMAIL`, le parcours Room est ignoré ; le parcours de connexion reste actif. Les appels REST et le socket sont simulés dans `e2e/support/mock-room.ts`, aucun backend n’est nécessaire.
