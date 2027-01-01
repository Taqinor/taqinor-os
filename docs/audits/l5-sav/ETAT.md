# SAV L5 — état de la campagne (à lire EN PREMIER pour reprendre)

Dernière écriture : 01/01/2027, session cloud SAV (branche `l5-sav/campagne`).

## Reprendre ici
- **Régime : EXISTANT · L5 · origin/main@6376250dd** — plan `PLAN_AUDIT_SAV.md` 252 cochées / 0 ouverte, 156 fichiers de tests
  serveur, 12 écrans. Quota hebdomadaire illisible depuis le cloud (outil du poste seulement) : le poste le lit.
- **Périmètre** : `apps/sav`, `pages/sav`, `features/sav`, `components/sav`, `api/savApi*`. `pages/interventions`
  appartient aux CHANTIERS (`docs/ownership.yml`) : pas touché. `apps/monitoring` est au même propriétaire de plan mais
  hors de cette campagne.
- **Claims : PAS PRIS.** Depuis le cloud, pousser une ref `refs/plan-claims/*` est refusé (HTTP 403, essayé deux fois le
  01/01). Le bail de `PLAN_AUDIT_SAV.md` affiché est périmé (Reda_Laptop/claude/calepinage-vague2, 981 h). **À faire par
  le poste** : `python scripts/plan_claims.py claim file:docs/plans/PLAN_AUDIT_SAV.md app:sav --owner <poste>/l5-sav/campagne`.
- **Recherche web : les pages ne s'ouvrent pas dans cette session.** L'environnement cloud « Default » n'autorise presque
  aucun site (`www.odoo.com`, `www.nngroup.com` refusés) ; l'environnement « taqinor-os » qui en autorise ne peut pas être
  rejoint depuis la session. Toute la recherche est donc faite de RÉSUMÉS de moteur de recherche, marqués « (résumé) ».
  Selon L5 §3 bis un résumé ne fonde rien seul : chaque exigence de `SYNTHESE.md` dit ce qui reste à RELIRE page ouverte.
- **CI** (`inventaire/I0-ci.md`) : les tests serveur et vitest du SAV sont joués ; `frontend/e2e/sav.spec.js` n'a qu'un
  test `fixme` : aucun parcours SAV réel en CI.

## Fait
- Tour 0 : briefs, éclaireur de CI.

## En cours
- Inventaire serveur (I1), écrans (I2), parcours et coût d'interaction (I3), tri A-J, recherche tour 1 (R1 à R9).

## Attend le poste
- Claims (ci-dessus). Preuves à l'écran. Lot de décisions du fondateur (`decisions-a-poser.md`, à venir).

## Attend Reda
- Rien encore.
