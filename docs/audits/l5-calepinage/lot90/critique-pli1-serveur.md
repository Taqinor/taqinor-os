# Critique adverse — premier pli du lot 90, côté serveur

Relu : `git diff origin/main...HEAD -- backend/`, HEAD `8fb7330802`, base `origin/main` `133d81852c` (point commun `11dee73e6c`). Lecture seule.

## Verdict : PEUT ENTRER SAUF 5 corrections

La correction 1 est une panne certaine. La correction 2 change des chiffres déjà envoyés à des clients : il faut un verrou, ou une décision de Reda, avant la fusion.

## Corrections demandées

1. **BLOQUANT (A1, régression)** — `backend/django_core/apps/ventes/conception/moteur.py::_refus_du_designe` (l. 325) importe `porte_calepinage._nom_produit`, supprimée par le commit `4c65109f7a` (remplacée par `_produit_ecarte`).
   - Entrée : un onduleur ou un panneau désigné à la main, que la composition refuse (`AutoDevisError` dans `_calcul_et_repli`).
   - Sortie : `ImportError`, au lieu du repli sur le matériel du moteur avec sa phrase, ou du refus nommé. La fonction est appelée dès le premier refus, AVANT le second calcul : même les cas où le repli aurait réussi tombent.
   - Preuve : CI, lot de tests 0, `test_pvcompat_verdicts…test_le_refus_nomme_l_onduleur_designe…` : `porte_calepinage does not have the attribute '_nom_produit'`. Balayage AST de tous les imports de `apps/` vers les 42 modules changés : c'est le seul nom manquant.
   - Correction : `moteur.py` lit le nom par `_produit_ecarte(...)['nom']`, ou `_nom_produit` est rétablie. Le test doit garder son contrôle.

2. **BLOQUANT (A4, chiffre servi au client)** — `apps/ventes/quote_engine/etude_chiffrage.py::_roi_principal` (l. 355) pose `prod_profil_mensuel` sans regarder ni le statut ni la signature. Lecteurs : `public/payload_economie.py::_monthly_production`, `residential/charts.py::build_all`.
   - Entrée : devis résidentiel de niveau 15 DÉJÀ envoyé (ou signé), avec une base de production figée portant ses 12 mois.
   - Sortie : les 12 barres de la page publique et du PDF changent, à total annuel égal. Sur le devis de la fiche de tri : janvier 678 → environ 876 kWh, juillet 1 449 → environ 1 269.
   - Règle contredite : ACAL999 (`docs/plans/PLAN_AUDIT_DEVIS.md:915`), « devis déjà envoyés : inchangés » et « écarts montrés à Reda avant activation ».
   - Aggravant : la clé entre dans `builder.empreinte_donnees_pdf`, donc `cle_pdf_a_jour` refait et remplace le PDF rangé de ces devis au prochain téléchargement.
   - Le nouveau test `test_acal1237_…` (`test_acal_ombrage_etude_devis.py`) fixe ce changement sur un devis envoyé.
   - Correction : passer par la coupure existante de `domain/regles_calcul.py` (`_ouvert_hors_signature_anterieure` ou équivalent « envoyé avant »), ou obtenir la décision de Reda. Niveau 14 et moins, et devis sans base : inchangés (vérifié à la lecture).

3. **MAJEUR (A2 × B4)** — `apps/ventes/views/devis_cycle.py::DevisCycleMixin.reviser` sert `revision.lignes_changees` (`{designation, avant, apres, variante}`) ; `frontend/src/features/ventes/reviserDevis.js::montrerLesChangements` lit `changements` à la racine (`{type, designation, avant, apres}`).
   - Entrée : V1 avec Smart Meter, V2 sans.
   - Sortie : réponse 201 avec la liste, et l'écran ouvre la V2 sans rien dire. `message_simulation`, `simulation_a_relancer` et `non_appliquees` n'ont pas non plus de lecteur pour « Réviser » (recherche dans `frontend/src`).
   - « Aucune ligne ne disparaît sans être dite » n'est donc pas tenu. Correction : un seul contrat, et un test qui passe la vraie réponse à l'écran.

4. **MAJEUR (A2, double vente)** — `apps/ventes/domain/revision_lignes.py::_contredite` : une ligne ancienne (`ligne_composee=None`) dont le NOM ne porte pas les mots du classeur est gardée à côté du matériel décidé par la conception. `LigneDevis.role_devis` et le rôle du produit ne sont pas consultés.
   - Exécuté : « Onduleur Huawei SUN2000-8KTL-M1 », « Dyness Powerwall 10 kWh », « Micro-onduleur Hoymiles HMS-2000 », « Coffret de protection AC/DC », « Main d'oeuvre et pose » → toutes gardées, face à une composition qui porte déjà onduleur, batterie et tableau de protection.
   - Sortie : la V2, et un brouillon suivi automatiquement, vendent deux onduleurs ou deux batteries ; total trop haut. Les noms du catalogue de départ portent les mots attendus : seuls les produits nommés autrement sont touchés.
   - Correction : classer par le rôle effectif (`core.product_roles.role_effectif`) avant les mots.

5. **MOYEN (A2, hors résidentiel)** — `apps/ventes/conception/brouillons.py::_recomposer_par_la_decision` (commercial, industriel, agricole) n'appelle jamais `garder_les_lignes_non_decidees`.
   - Entrée : V1 commerciale avec une ligne de provenance inconnue, « Réviser » sur la conception. Sortie : la ligne disparaît de la V2, contre la règle écrite dans `revision_lignes.py` (« est GARDÉE »), et l'écran ne le dit pas (point 3).

## État de la CI (PR #1770, HEAD relu)

Contrôles rouges causés par ce pli, à remettre au vert :
- lot de tests 0 : 5 erreurs. Quatre viennent du point 1. La cinquième, `test_mettre_a_jour_le_brouillon_relit_la_pose_du_calepinage`, est un faux devis du test sans `lignes`, que `_recomposer_residentiel` lit désormais : test à adapter, pas un défaut du produit.
- lot de tests 4 : `test_public_views_importe_les_poids…` cherche un import retiré par A4 (la source reste unique : test à adapter) ; `profil_depart.py::sans_insistance` n'a pas d'appelant hors de son module (échoue aussi dans `stage-names`).
- `backend-openapi` : instantané en retard (+6 / -1 composants, `DevisRevise…`), à régénérer. `backend-lint` en découle.
- `bandit` : B608 sur le SQL de `lecture_liste.py:134`. La requête filtre bien `company_id = %s` ; le constat est « Low confidence ». B608 aussi dans `test_calx390_budgets_requetes.py:357`.
- `stage-names` : `test_registre_reel_se_charge_avec_le_mini_parseur`, 884 ≠ 886 décisions. Cause non cherchée.
- `web-build-test` : `jeuReglages.test.ts`, « 1 pan sera re-pavé. » contre « 1 pans seront re-pavés. » (site public, hors de ce périmètre).

## Verdicts par tâche

| Tâche | Verdict | Preuve |
|---|---|---|
| A1 raisons | régression | point 1 ; la raison elle-même est limitée à la société |
| A2 révision | partiel | points 3, 4, 5 ; le devis envoyé d'origine ne perd que `is_active` / `superseded_by` |
| A3 plan de pose | ok | test et référence seuls ; `get_object()` et `installation.company`, aucun accès élargi |
| A4 douze mois | régression | point 2 ; page et PDF ont bien une seule dérivation (`production_mensuelle`) |
| A5 liste | ok | SQL filtré par `company_id`, mêmes 14 attributs |
| A6 / A7 moteur unique | ok | même formule, même arrondi à 4 décimales, 0,0 à production nulle |
| A8 migration 0046 | ok | seule 0046 ; textes strictement égaux à l'origine ; idempotente ; tous les textes livrés depuis le 23/11 sont couverts |
| A9 tension DC | ok | tension de la fiche ; fiche vide → libellé inchangé ; désignations des devis envoyés non réécrites |
| A10 preuves | non exécuté ici | lu seulement ; aucun test affaibli vu |
| B3 pompe | ok | le choix est noté, aucune ligne ni prix écrits ; `arbitrer` est sous `transaction.atomic` |

Aucun prix d'achat ni marge vu dans une sortie client. Aucun `mock.patch(...).start()` sans `addCleanup` ni test ignoré vu dans le diff.

## Non couvert

- Lots de tests 3 et 6 encore en cours à la dernière lecture de la CI ; 1, 2, 5 et 7 verts.
- Aucune suite Django lancée ici ; les points 2, 3 et 5 sont établis par lecture du code et calcul, pas par un devis réel.
- Le code de statut rendu à l'écran par l'`ImportError` du point 1 n'a pas été observé.

## OPTIONNEL

- `lignes_changees` compare nom et quantité : un prix changé, ou un autre produit du même nom, n'est pas dit ; une ligne renommée par A9 apparaît comme « retirée » puis « ajoutée ».
- `source_meteo_en_panne` ne couvre pas `calepinage/services/pvgis_serie.py` (30 s) ni `parametres/pvgis.py::fetch_productible` (6 s) ; non prouvé atteignable depuis « Réviser ».
- `test_conception_lead` : la phrase n'est plus comparée que jusqu'à « choisi par le moteur. » ; le geste proposé n'est plus contrôlé.
