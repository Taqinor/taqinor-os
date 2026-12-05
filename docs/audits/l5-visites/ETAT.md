# L5 visites — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 05/12/2026 ~01:00 UTC, session du poste fixe, branche `claude/quizzical-brattain-d981a2`.
**Prochaine action unique** : après la réouverture de la fenêtre hebdomadaire (05/12 11:00 UTC) ET de l'espace disque,
lancer la lane de figeage (goldens des gabarits, manquants, relevés servis à calepinage / devis C&I / lead, sur
`1a7cf659e`) puis la vague 1 (« Lanes prévues » ci-dessous), D1-D4 répondues le 05/12 (`docs/claude-memory/visites-decisions-l5.md`).

## Demande et cadre
- Demande mot pour mot : voir `contrat.md`. Niveau L5 · régime MIXTE lu sur `origin/main@1a7cf659e` (F = 93,
  TT = 46, e2e dédiés acvi/acvi2/acvi3 + ci-visite-chantier-reception, propriétaire unité `lead` →
  `docs/plans/PLAN_AUDIT_LEAD.md`, promesses servies 7 + 3 partielles sur 10 → P = 85 %, mais la demande ajoute des
  capacités neuves → MIXTE).
- Coût annoncé : quota « Weekly · all models » 73 % au départ → k = 0 dans cette fenêtre (tour 0 seulement) ;
  L5 = coût mesuré une fois ≈ 4 600 $ au tarif API pour le calepinage ; Fable à 97 % de sa fenêtre → aucun passage Fable
  avant la réouverture.
- Poste mesuré : 8 cœurs ; **disque C: 2,7 Go libres (99 %)** ; 81 worktrees sous `.claude/worktrees` ; pile
  `acc-*` d'une autre session en marche + `erp-agentique-*`. → AUCUNE lane à worktree possible tant que la place n'est
  pas libérée (doctrine : lanes × 1 Go + 10 Go).
- Types d'agents légers (`lane-legere`, `relecteur-leger`, `verificateur-leger`) : NON offerts à cette session (chargés
  depuis la copie principale qui ne les a pas) → repli `Explore` pour la lecture, `general-purpose` sinon.

## Fait au tour 0
- Recherche : 4 lanes (solaire, terrain, conception, avis réels) → `recherche.md`, `recherche-sources.md`.
- État des lieux : `inventaire.md` (10 promesses, 10 liens manquants).
- Contrat : `contrat.md` (K1-K14, décisions D1-D4).

## Lanes prévues pour la vague 1 (file-disjointes ; à confirmer par `plan_lanes.py` une fois les tâches écrites)
- L0 contrat d'abord (seul sur main) : `contract_samples` visite enrichie (créneau, liens, complétude), lecture
  « visites d'un client / d'un chantier », entrée calendrier.
- L1 visites-serveur : heure + durée (D1), source unique (D2), file hors ligne complète (terminer, qualification,
  jalons, retour), complétude chiffrée, signature + compte rendu (D4), GPS à l'arrivée, surfaces plateforme.
- L2 couture CRM : lead (planification en ≤ 4 gestes avec créneau, carte visite riche), cadence, messages D3.
- L3 couture chantier + fiche client + devis : blocs « Visite technique » (photos, mesures, feu vert) en lecture via
  `visites.selectors`.
- L4 calendrier + carte (`reporting`).
- L5 écrans terrain : Ma journée (carte, semaine, « en route »), visite guidée (sections + « Vérifier »,
  barre d'actions par statut, état de synchro par élément, photos avant / après, annotation).
- L6 écrans bureau : revue à deux volets + clavier + « Demander un complément », planning (semaine × technicien,
  glisser + alternative sans glisser, conflits), tableau de bord (délais lead → visite → devis).

## Valeurs de départ / mesurées
| Valeur | Départ | Mesuré |
|---|---|---|
| c (points par tour) | 21 | — |
| quota au tour 0 | — | 73 % |
