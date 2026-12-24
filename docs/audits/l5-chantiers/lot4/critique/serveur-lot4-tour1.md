# Lot 4, côté serveur : critique neuve, tour 1

- Tête jugée : `67296d1c7e` (`dev-l5-chantiers-lot4`), contre `origin/dev-l5-chantiers-lot3` (base commune `5f8ff3793f`).
- Portée : `backend/django_core/`, 18 fichiers. Lecture du code, plus une exécution pure de `core/passe_outre.py`.
- Aucun test Django lancé (ni docker ni base de test, par consigne) : les tests cités sont lus, pas exécutés.
- Chemins relatifs à `backend/django_core/`.

## Bloquants

Aucun trouvé.

## Sérieux

### S1. APOD10 : partiel, « Voir le journal » fait encore d'un Administrateur un Directeur (déjà connu)
- Où : `core/passe_outre.py:66`, `::est_directeur` lit toujours `journal_activite_voir`.
- Exécuté (registre du journal simulé) : un compte à rôle fin qui porte `journal_activite_voir` donne `est_directeur = True` ; avec l'en-tête, `franchir` passe et écrit une ligne. Sans ce droit : 409 non marqué, 0 ligne.
- Effet : un Administrateur doté de « Voir le journal » configure les étapes, rouvre et annule un chantier clôturé. C'est l'inverse du « fini quand » d'APOD10 (`docs/plans/PLAN_AUDIT_CHANTIERS.md:583`).
- Cause : APOD10 est « @after APOD1 », et APOD1 (droit `passe_outre_directeur`) n'est pas fait. Le lot 4 unifie la règle, il ne crée pas ce trou.
- À faire : ne pas cocher APOD10 avant APOD1.

## Mineurs

### M1. APOD14 : l'effet peut taire un document que le client a encore
- Où : `apps/installations/serializers_gel_cloture.py:52`, `::documents_remis_au_client`, par `apps/ged/services.py:1068`, `::find_document_by_source`.
- Cas : le PV, le bon de livraison ou l'acte a été mis à la corbeille GED, puis redéposé. `deposit_document(versionner_si_modifie=True)` ignore la corbeille et crée un NOUVEAU document (`ged/services.py`, vers l.1200) ; `find_document_by_source` rend le plus ancien, corbeille comprise. Ce document est absent de `documents_partages_client_portail` (`supprime_le` nul exigé), donc le document vivant et partagé n'est pas nommé.
- Effet : au changement de client d'un chantier clôturé, le Directeur ne lit pas « Déjà remis à … » alors que l'ancien client voit le document. Aucune donnée n'est exposée ni perdue.
- Établi par lecture, non rejoué.

### M2. L'identifiant D-CHL5-22 désigne deux décisions
- `docs/audits/decisions.yml:9485` : « Le Technicien peut-il émettre un acte », 23/12.
- `docs/audits/l5-chantiers/lot4/DECISIONS-2412.md:3` : la réouverture par le dialogue commun, 24/12, citée sous ce numéro par `apps/installations/tests_aud326_cloture_gelee.py:131`.
- La décision du 24/12 n'a pas d'entrée dans `decisions.yml` (recherche `APOD16` : aucune). Qui suit la référence tombe sur une autre question.

## Points demandés

| # | Point | Verdict | Preuve |
|---|---|---|---|
| 1 | Autre rôle qui passe outre | ok, sauf S1 | Exécuté : technicien ou administrateur sans le droit, en-tête posé = 409, 0 ligne. Champ de corps `passe_outre` ou en-tête `1` = refus, même pour le Directeur. Routes voisines (`avancer_par_etape`, mise en service) : aucun motif transmis, donc refus du service sur un chantier clôturé. |
| 2 | Sans motif ou sans ligne au journal | ok | `garder_reouverture` et `garder_annulation` : sans motif, 409 du service et 400. `franchir` lève ou écrit une ligne ; le motif est dans `geste`. L'écriture du journal est « au mieux » par conception (`apps/audit/recorder.py::record`), antérieur au lot. |
| 3 | Cas fermé à tous qui s'ouvre | ok | Un chantier annulé reste refusé par `raison_machine_etats` ; la transaction de `perform_update` défait alors aussi la ligne du journal. |
| 4 | Page publique de l'acte | ok | `public_views.py` et `contrats/services.py` : aucun changement serveur dans le lot. Jeton signé, sel propre, 30 jours ; même 404 pour inconnu, altéré ou expiré. Signature : verrou de ligne, refus si déjà signé, empreinte lue exigée. `etat_public` ne sert ni montant ni donnée interne. |
| 5 | Isolement par société | ok | `monitoring/services.py:940-964`, `ged/selectors.py::documents_partages_client_portail` et `crm/leads_doublons.py::porte_une_opposition` filtrent la société, prise sur le chantier. |
| 6 | Migrations | sans objet | Aucune migration dans le lot. |
| 7 | Gel | ok | `test_regime.py` identique à `main`. `test_gel_l5_chantiers.py` : lot 4 contre lot 3 = l'argument `**entete` de `_patch` et l'en-tête sur les deux tests attendus ; aucune valeur attendue changée. Le reste de l'écart avec `main` (`_bon_envoye`, ACHT1531) vient du lot 3. |
| 8 | `lint-imports` | ok | « Contracts: 22 kept, 0 broken. » |

Autres contrôles : `check_api_shapes.py` OK ; `check_forme_code.py` contre le lot 3 OK ; flake8 (120 colonnes) sans sortie sur les fichiers Python du lot.

Critique précédente (`serveur.md`) :
- D1 (APOD10) : partiel, voir S1.
- D2 (ACTR71, technicien sans droit des prix) : ok. `views_contrats.py:249` pose `avertissements_geste` pour tous ; les phrases de `deposer_pdfs` et `_deposer_langue` ne portent aucun montant.

## Non couvert
- Aucun test Django exécuté : M1, les transactions et les réponses HTTP sont jugés par lecture.
- Écrans (`frontend/`), dont `ActePublicPage.jsx`.
- Lot 4 contre la tête actuelle du lot 3, qui a avancé depuis la base commune : fusion non essayée.

## OPTIONNEL
- `views/installation.py::annuler` n'est pas atomique : si l'enregistrement échoue après `garder_annulation`, la ligne « Passe-outre » reste sans le geste.
- Un PATCH du Directeur qui mêle champ gelé et statut n'annonce que le premier effet ; le même en-tête franchit ensuite les deux (deux lignes au journal).
- Un chantier clôturé ET annulé propose « Passer outre » pour la réouverture, puis refuse.
- Suppression d'un chantier : seuls les abonnements ACTIFS sont résiliés (un SUSPENDU reste), et une `AbonnementMonitoringError` concurrente n'est pas traduite.
