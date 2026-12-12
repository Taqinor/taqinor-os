# État — L5 « visite d'abord, signature après »

## Reprendre ici (12/12/2026, après assemblage)
- Contrat CADV127 : sur `main` (PR #1652 fusionnée).
- PR de construction : #1653 (`dev-visite-dabord`), Auto-fix allumé, fusion automatique NON demandée : elle attend
  les rejeux en direct. Lanes foldées : B1 (CADV129, 130, 141, 139, 140), B2 (CADV122-124, 133, 134), A (CADV128,
  131, 132), W (CADV135-137), couture (porte du portail client, 7 specs e2e, aide `cocherDevisFinal`).
- Jamais joué : aucun test backend avant la CI de #1653 ; aucune spec e2e ; aucun écran en direct.
- `docs/openapi-schema.yml` édité à la main : si `backend-openapi` est rouge, prendre l'artefact
  `openapi-schema-regenere`.
- Constats déjà connus, à traiter au tour 1 :
  1. Portail client : le bouton « Accepter » reste affiché sur un devis envoyé non final (`acceptable` vrai) ; le
     refus dit « depuis cette page » alors que le portail n'a pas de bouton de visite.
  2. Site : jours fériés non exclus des créneaux (le serveur revalide) ; dates des puces calculées au rendu serveur.
  3. `apdf` P3 : comparaison souple des conditions avec un PDF rendu avant la coche.
  4. Darija et arabe des nouveaux textes à relire par un arabophone.
- Ensuite : lire la CI, corriger ; monter l'instrument de revue (pile locale sur la branche) ; tour 1 de relecteurs
  neufs sur P1-P13 de `CONTRAT.md` à 390 px ; spec `frontend/e2e/acceptation/visite-dabord.spec.js` ; critique du
  diff serveur ; cocher les tâches avec l'enregistrement d'acceptation ; fusion.
- Types d'agents légers non offerts dans cette session : lanes en `general-purpose` avec le brief en fichier.
- Avant le déploiement de l'ERP : montrer à Reda la liste des lignes de société que `parametres/0150` réécrirait.
- Gestes de Reda : déploiement ; relecture du darija ; confirmer les trois choix de `CONTRAT.md` §3.

## Recherche (rapport seulement, décision de Reda du 12/12)
- Cadence de suivi et reconquête : aucun code, aucun réglage touché. Rapport PDF remis à Reda le 12/12 (deux
  recomptes indépendants, puis relecture ligne à ligne : 27 corrections appliquées). Dix changements de code y
  sont décrits, aucun au plan : ils attendent la réponse de Reda sur D-CADV-1, 2 et 3.
