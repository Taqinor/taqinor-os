# Brief des lanes d'ÉCRAN (vague 3) — à lire après BRIEF-COMMUN.md

- Base : `git fetch origin integ-l5ch && git checkout -B lane/l5ch-<id> FETCH_HEAD`. Lie `frontend/node_modules` par
  `ln -s /home/user/taqinor-os/frontend/node_modules frontend/node_modules` (ne le commite pas).
- Ta tâche est UNE tâche d'écran du plan (`docs/plans/PLAN_AUDIT_CHANTIERS.md`, grep `<ID> —`, à lire EN ENTIER). Sa moitié
  serveur est déjà sur ta base (route + contrat `backend/django_core/apps/installations/contract_samples/<contrat>.json`) :
  tu ne touches AUCUN fichier serveur. Si une donnée de la maquette n'est pas au contrat, elle s'affiche « à renseigner »
  ou la zone est omise ; ne l'invente pas et dis-le.
- La maquette fait foi : `docs/audits/l5-chantiers/maquettes/<Ecran>.dc.html` (styles en ligne EXACTS : grille, largeurs,
  rayons, ombres, tailles de texte) + `maquettes/captures/<Ecran>.png` + faits de `maquettes/CORRECTIONS-1.md` §2-3.
- Briques déjà là, à réutiliser (n'en recrée pas) : `frontend/src/features/installations/coque/` (`CoqueChantiers`,
  `RailChantiers`, `BandeauChantier`, `FriseEtapes`, `ProchaineAction`, `Carte`), jetons `--ch-*` de
  `styles/chantiers/60-jetons-v2.css`, composants de `features/installations/fiche/`.
- Fichiers partagés (`module.config.jsx`, `api/installationsApi.js`, `index.css`, routeur) : AJOUTS seulement, une ligne ou un
  bloc en fin de section, jamais de réécriture — d'autres lanes d'écran y ajoutent en même temps.
- Nouvelle feuille de style : `frontend/src/styles/chantiers/<numéro de la tâche dans DECOUPE §4>-<ecran>.css`, jetons
  seulement, `:hover` sous `@media (hover: hover)`, aucun z-index ni couleur en dur.
- Rien n'est supprimé : l'ancien écran reste servi à sa route (ou sous « Plus ») tant que la tâche ne dit pas le contraire.
- Instrument de preuve : étends `docs/audits/l5-chantiers/lot1/preuve/capturer.mjs` d'une entrée `ECRANS.<Ecran>` (route,
  taille de la maquette, réponses simulées = `exemple` du contrat) — ajout seulement ; lance TON vite sur le port donné dans
  ton prompt (`cd frontend && npx vite --port <port> --host 127.0.0.1 &`, tue-le par son pid à la fin), puis
  `BASE=http://127.0.0.1:<port> ECRAN=<Ecran> PROFILS=directeur node docs/audits/l5-chantiers/lot1/preuve/capturer.mjs`,
  et REGARDE `<Ecran>-paire.png` (Read) ; corrige et recapture jusqu'à ne plus trouver d'écart que tu puisses fermer.
  0 erreur console exigé. Commite `<Ecran>-reel.png` et `<Ecran>-paire.png`.
- Mesures à tenir : bureau cibles ≥ 44 px, texte ≥ 12 px ; téléphone cibles ≥ 48 px, action principale ≥ 56 px, texte
  ≥ 13 px ; contraste ≥ 4,5:1 (≥ 7:1 texte de terrain) ; aucun état par la couleur seule ; un seul bouton doré par écran ;
  aucune clé brute (« planifiee ») ni identifiant de connexion à l'écran ; technicien : aucun prix.
- Tests : vitest du composant de page, qui importe l'`exemple` du contrat ; eslint propre ; `npx vitest run` sur tes fichiers.
- Un commit par étape cohérente, pousse ta branche. Rapport ≤ 15 lignes : sha, sorties des contrôles, écarts à la maquette
  restants et pourquoi (donnée absente / décision en attente), fichiers partagés touchés (lignes ajoutées).
