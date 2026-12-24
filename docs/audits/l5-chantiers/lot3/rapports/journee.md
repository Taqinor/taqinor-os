# Chantiers L5, lot 3 — rapport du lot `journee` (Ma journée, téléphone 390×844)

Branche `lane/l5ch3-journee`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Tâches ACHT1341, ACHT1342, ACHT1521.
Contrôles finaux (24/12, après le dernier commit) : `npx vitest run src/pages/interventions/ src/features/installations/terrain src/features/installations/TourneeStops.test.jsx src/features/installations/TourneeStopsDedup.test.mjs` → `Test Files 7 passed (7)`, `Tests 107 passed (107)` ; `npx eslint` sur mes six fichiers et le test → code de sortie 0, aucune ligne ; `python scripts/check_ownership.py` → `OK — 20591 fichiers`. `check_forme_code.py --base origin/main` : NON LANCÉ utilement (« clone superficiel : garde inopérante ») ; `MaJourneePage.jsx` fait 1 277 lignes (< 2 000).

| Écart | Sort | Commit | Preuve (test de `MaJourneePage.test.jsx`, rouge avant / vert après) |
|---|---|---|---|
| 1 débordement | fermé, **à juger à l'écran** | a8b3c3fc05 | « ACHT1342 — sur téléphone… » et « lot 3, écart 1 — feuille… » : 2 rouges sans le correctif, 34 verts avec |
| 2 libellé de la carte | fermé | aaaf4f5ad1 | « compteurs du contrat… » : rouge puis 34 verts |
| 3 ligne « Check-list » | fermé | 6dd1ef8dba + 95dff71532 | rouge puis 34 verts |
| 4 ligne « Demain … » | fermé, **à juger à l'écran** | 1cfdc135ee | rouge puis 34 verts |
| 5 R5-3 (ACHT1521) | fermé | 83be6c7fb9 | bloc « ACHT1521 (R5-3) » : 5 rouges puis 39 verts |
| 6 « Voir la liste », départ du dépôt | lien fermé ; départ **gardé omis** | 8db24f441b | « lot 3, écart 6… » : rouge puis 44 verts |
| 7 « Appeler le client » | fermé côté écran (ACHT1516) ; reste = données semées (b) | e34cfab10d | bloc « ACHT1516 — contact du site » : 4 tests, 43 verts |
| vus en plus (filets, lien bleu) | fermés, **à juger à l'écran** | 21d8b957e6 | « lot 3 — feuille : filet des listes… » |

- Écart 1 : au téléphone le pli « Carte et liste du jour » n'est plus dans le premier écran ; il s'ouvre par « Plus » → « Carte et liste du jour », sous le chantier (rien retiré ; au bureau il reste en place). La puce de suivi GPS passe dans le rang du titre « Ensuite » (toujours visible, figé 14). Hauteurs de ligne de la carte reprises de la maquette. Calcul (non mesuré) : 836 px pour 844, carte 212 px avec ses deux boutons.
- Écart 2 : « Check-list · 2 cochés aujourd'hui » (une ligne, coupe par « … » en dernier recours). Pas « Check-list du jour » comme la maquette : le chiffre est celui du chantier (NEUF-B, un seul chiffre par valeur).
- Écart 4 : « Demain mercredi 23 · Usine Atlas Plast, jour 4 » ; seul le nom se coupe, le texte entier (« jour 4 sur 4 ») reste dans l'info-bulle. Forme courte « jour N » = celle de la maquette.
- Écart 5 : `etatJournee(stop)` lit comme `FinDeJournee.jsx` : terminée, ou retour au dépôt noté un jour intermédiaire → pastille « Journée terminée » + heure du retour, plus de bouton or (au téléphone, accès neutre « Voir le bilan du jour ») ; retour noté mais intervention pas terminée (dernier jour, refus serveur) → « Retour au dépôt noté », jamais « Journée terminée ». Un arrêt fini cède la place à l'arrêt suivant.
- Écart 6 : `demain.heure_depart_depot` reste `null` par contrat (ACHT1515, commit 99f54bc42f de `srv-terrain` : aucune donnée ne porte une heure prévue) → la ligne reste omise, l'écran l'affiche dès qu'elle est servie (test existant). Le lien « Voir la liste » (vers `/chantiers/materiel`) est maintenant là même sans préparation.
- Écart 7 : la clé `contact_site` {nom, telephone, peut_appeler, motif} est lue ; refus de contact = phrase du serveur, aucun numéro ; contact sans téléphone = « à renseigner ». « 3 à envoyer », 0 photo, 100 sur 222 : données semées, rien à faire à l'écran. Mes tests reprennent la forme du contrat à la main : le `ma_tournee_journee.json` de ma branche n'a pas encore ces clés (fichier du lot `srv-terrain`).

Lecteurs trouvés. État « journée finie » : pastille, ligne « depuis », bouton or, choix de l'arrêt courant (`MaJourneePage.jsx`) → tous corrigés ; `sessionGps` (même fichier) et `GpsTrackingToggle.jsx` (pas à moi) lisent encore le seul statut : NON changé (voir plus bas). `FinDeJournee.jsx` : source de la règle, pas à moi. `TourneeStops*`, `BarreJournee`, `ManqueMateriel` : aucun lecteur. Téléphone du site : carte du haut et liste du pli (`MaJourneePage.jsx`), tous deux passés à `contactSite()`. Libellé « Check-list du chantier » : `InterventionFieldExecution.jsx` (message d'erreur, autre sens) et `FinDeJournee.test.jsx` (négation), inchangés ; aucun e2e ne le lit. Pli : l'aide de test `ouvrirFiche.aide.js` (bureau) reste valable.

Pas fait, et pourquoi. (1) Après un retour au dépôt un jour intermédiaire, le statut reste « Sur site » : le suivi GPS continue tant que la page est ouverte. L'arrêter demande une décision (le serveur peut signaler « suivi interrompu ») et touche `GpsTrackingToggle.jsx` : à trancher par l'orchestrateur. (2) Picto de « Il me manque du matériel » (boîte + point d'exclamation dans la maquette, `PackageX` ici) et hauteur de la puce d'envoi (44 px maquette, 48 px ici, règle des cibles) : gardés. (3) « Photo rapide » et la liste des autres arrêts du pli proposent encore d'ouvrir un arrêt fini : comportement voulu (rien n'est retiré).

À juger à l'écran : tout tient en 844 px sans défiler, états « Maintenant » (avec la puce GPS dans le rang « Ensuite ») et « Journée terminée » ; « Il me manque du matériel » entièrement au-dessus du pied ; les trois libellés sur une ligne ; filets à 64 px ; ouverture du pli depuis « Plus » (défilement jusqu'à lui).
Fichiers partagés touchés : aucun. Aucun fichier hors de mon brief (les quatre fichiers modifiés + ce rapport).
