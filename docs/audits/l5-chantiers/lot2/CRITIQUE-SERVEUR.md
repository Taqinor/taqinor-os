# Critique adverse du diff SERVEUR, Chantiers lot 2

Périmètre : `git diff origin/main...HEAD -- backend/` sur la branche `dev-l5-chantiers-lot2` (45 fichiers, +1309/-180). C'est une lecture seule : aucun test Django n'a été lancé, puisqu'il n'y a pas de base de données. Le brief lu est `docs/audits/l5-chantiers/lot2/BRIEF-LOT2.md`. Les messages de commit n'ont pas été pris pour preuve.

## Commandes de contrôle (ce qui a été exécuté)

- `git diff origin/main...HEAD --name-only | grep -E "test_gel_l5|test_regime"` n'a rien renvoyé. Les fichiers `test_gel_l5_chantiers.py` et `test_regime.py` sont donc **inchangés**.
- `lint-imports` (depuis `backend/django_core`) : `Contracts: 22 kept, 0 broken.`
- `python -m flake8` sur 18 fichiers modifiés : seulement des E501 (de 80 à 84 colonnes) dans `apps/ventes/vente_facturation.py` (l.786, 793, 856, 898, 913). Aucune erreur F (nom indéfini ou import mort).
- `git diff --name-status | grep ^A` liste deux nouveaux fichiers, `installations/nom_client.py` et `installations/selectors_lot.py`. Tous deux sont couverts par le glob `backend/django_core/apps/installations/**` de `docs/ownership.yml:576`.

## Bloquant

Aucun constat bloquant n'est établi.

## À corriger

### C1. « Prêt à poser » et ses raisons viennent de deux sources différentes : l'écran Matériel peut dire prêt avec des articles en manque

- **Où** : `apps/installations/selectors_lot.py:65-90` (`raisons_pret_a_poser`), appelé par `apps/installations/selectors.py:3491-3504` (`approvisionnement_chantier`).
- **Avant le lot 2** : `pret = not raisons`.
- **Maintenant** : `pret = preparation['pret_a_poser']['ok']`, qui vient de `prochaine_action._assembler:85-91`. Le point matériel y vaut `nb_manques == 0`, où `nb_manques` sort de `carte_chantier.resumes_materiel`. Or ce dernier lit `_quantites(chantier)`, défini à `carte_chantier.py:54-56`, qui utilise `chantier.bom` **seul**.
- **Ce qui diverge** : les `lignes` et le `nb_manques` passés en argument viennent de `compute_besoin_materiel`, dont la nomenclature retombe sur le gel du devis (`selectors.py:3321-3338`, `quantites_nomenclature_chantier` → `_freeze_bom(installation.devis)`).
- **Scénario** : un chantier non posé a `bom` vide et un devis lié, et deux articles manquent selon le gel du devis.
  - La fiche voit `resume=None`, donc `nb_manques=0`, donc le point matériel est vrai.
  - L'écran Matériel sert alors `pret_a_poser: True` avec `raisons: ['2 articles en manque']`.
  - Avant le lot 2, il servait `False`.
- **Même divergence pour un chantier au statut « Installé » ou au-delà** : `resumes_materiel` le marque `posé`, avec `manques` à 0 (l.196-201), alors que les lignes de `compute_besoin_materiel` peuvent encore porter des manques.
- **Effet en aval** : `materiel_chantiers._evaluer` lit `appro['resume']['pret_a_poser']`. La liste Matériel et l'assistant (`selectors_assistant.py:360`) reprennent donc le verdict faux.
- **Correction attendue** : soit `pret` reste faux dès qu'une raison matérielle est présente, soit `_quantites` adopte le même repli que `quantites_nomenclature_chantier`.

### C2. Le bordereau de remise routé dans la GED reste visible au Technicien (figé n°13)

- **Où** : `apps/ged/selectors.py:87` (`SOURCES_ROUTAGE_A_MONTANTS_VENTE = ('ventes_facture','ventes_avoir','ventes_note_debit')`) et le filtre de la l.153.
- **Ce qui manque** : `ventes_remise`, émis par `ventes/utils/pdf.py:1330`. Pourtant son PDF (`templates/pdf/bordereau_remise.html:87,90,99,103`) affiche, ligne par ligne, la référence de facture et le montant du règlement en MAD, plus les totaux.
- **Le test l'entérine** : `apps/ged/tests/test_adoc_garde_visibilite.py:264-266` crée `self.remise` avec `routage_source='ventes_remise'` et le classe parmi les documents « sans montant de vente », donc visibles par le Technicien.
- **Portée** : ce n'est pas une régression, car le document était déjà visible avant. Mais la garde ACHT1433 annonce fermer les montants de vente et laisse ouverte cette fuite. La décision revient à Reda : ajouter `ventes_remise` à la liste, ou acter l'exception par écrit.

### C3. Le total de séries attendues est gonflé par un produit archivé d'un type hors parc

- **Où** : `apps/installations/selectors_lot.py:7-40` (`nb_series_attendues_chantiers`).
- **Mécanisme** : `hors_parc` est construit avec `produits_par_type_equipement`, qui exclut les produits archivés. Un produit archivé de type onduleur-accessoire ou câble reste donc dans `porteurs`. La lecture unitaire `produits_porteurs_de_serie` l'exclut, elle, par sa catégorie.
- **Scénario** : la nomenclature gelée contient 20 m de câble dont le produit est archivé. La tournée du Technicien (ma-tournée, `series.total`) demande alors 20 numéros de série de plus.
- **Statut** : l'écart est avoué dans la docstring, mais c'est un chiffre faux qui s'affiche à l'écran.
- **Deuxième écart** : il n'y a pas de repli sur le gel du devis quand `bom` est vide (l.24-25). On obtient `None`, là où la lecture unitaire donnait un nombre.

### C4. Une troisième règle « jour N sur M » : la même intervention affiche des N/M différents selon l'écran

- **Les trois règles** :
  - `apps/installations/journee_terrain.py:101-130` (`_jours_pose` et `_jour_chantier`) : le rang parmi les dates de POSE distinctes du chantier.
  - `planning_semaine.py:127-136` : le rang parmi les interventions du même type.
  - `synthese_chantiers.py:403-405` (`_jour_de_pose`) : l'écart depuis `date_pose_prevue`, sur un total de `duree_pose_jours`.
- **Scénario** : un chantier a `duree_pose_jours=3` mais deux poses planifiées. La tournée affiche « jour 2/2 », la synthèse « jour 2/3 ». Deux poses le même jour donnent « 1/1 » dans la tournée et « 2/2 » au planning.
- **Correction attendue** : une seule définition, que les trois écrans lisent.

## Point 7 : requêtes encore faites chantier par chantier

- **`carte_chantier.py`** : il ne reste aucun accès ORM dans les boucles une fois les interventions préchargées. `views/installation.py:176` précharge `interventions__equipe_ref`, et `_equipe_du_chantier` délègue désormais à `entete_chantier.equipe_du_chantier`, qui lit ce cache. `_deja_sorties_en_lot` (l.93-150) fait un nombre de requêtes constant par société. **OK.**
- **`prochaine_action.py`** : deux points subsistent.
  - `preparations_chantiers` appelle encore `compute_chantier_readiness`, puis `etat_dossier_8221` et `resume_dossier_8221`, **une fois par chantier**. C'est avoué dans la docstring, mais c'est bien un N+1 sur les écrans qui l'appellent en lot (liste Matériel, planning).
  - `_assembler:87` lit `installation.technicien_responsable`, une clé étrangère paresseuse. Dans `planning_semaine._a_placer`, seul `select_related('client','devis')` est fait, d'où une requête par chantier. Ce point est antérieur au diff, mais il se trouve sur le chemin en lot ajouté.
- **`materiel_chantiers.py`** : la boucle appelle encore `approvisionnement_chantier` chantier par chantier, avec ses lectures de BC, de DA et de réservations. C'est antérieur au diff. Seule la préparation est passée en lot (l.222).
- **`entete_chantier.py`** : il ne sert que le détail. `client_site` ajoute une requête (`crm.selectors.commercial_du_lead`, filtrée par `company`). **OK.**

## Verdicts par axe

1. **Cloisonnement par société** : OK. Ont été vérifiés :
   - `sorties_des_ventes`, `_predecesseurs_en_lot`, `references_chantiers_par_devis` et `mouvements_par_references`, tous filtrés par `company` ;
   - `acomptes_payes_par_devis`, via `_factures_du_lot` filtré sur la société de la tête de chaîne, plus la garde `i.devis.company_id == i.company_id` dans `prochaine_action.py:66-70` ;
   - `commercial_du_lead`, `_noms_techniciens`, `_jours_pose` et `_checklists` ;
   - `nb_series_attendues_chantiers`, via `valid_produit_ids(company, ...)`.
2. **Montants** : aucune nouvelle clé n'est un montant (`vignettes`, `jour_chantier`, `heure_depart_depot`, `checklist_jour`, `technicien_id`, `type` de tranche, `suivi_par`). Aucun prix d'achat n'a été trouvé dans le diff. Le constat C2 est en dehors du diff, mais il est codifié par un test du diff.
3. **D-CHL5-19, D-CHL5-20 et D-CHL5-18** : aucune garde retirée n'a été trouvée dans le diff. La page publique `suivi_client.py` n'est pas modifiée. `pv_livraison` retombe sur `signatures.client.signe_le`, qui est une date locale (`contrats/services.py:698-701`). **OK.**
4. **Équivalence des lectures en lot** :
   - `sorties_des_ventes` et `sorties_de_la_vente` : équivalents. Le test `test_en_lot_meme_chiffre_que_par_devis` couvre le chantier, le BC, l'entrée nettée, la révision V1→V2 et l'autre société.
   - `acomptes_payes_par_devis` et `acompte_paye_pour_devis` : équivalents. Le nombre de requêtes à 3 devis est égal à celui à 1 devis.
   - `chantiers_en_retard_qs` et `retard_du_chantier` : équivalents. Il n'existe aucun autre jumeau de `date_pose_prevue__lt`.
   - Écarts : C1 (`_quantites` sans repli sur le devis) et C3.
5. **Frontières entre apps** : `lint-imports` donne 22 contrats tenus. Les imports de `selectors_*` d'une app à l'autre ont des précédents sur main.
6. **Tests** : les lignes retirées sont un réordonnancement d'import, l'ordre « Karim Benali », l'extension de `CLES_ARRET`, un `assertIsNone(suivi_par)` remplacé par une assertion plus forte, et `sur_le_terrain == []` remplacé par `'rentre'` (ACHT1444). Aucune assertion n'a été affaiblie. Les deux tests gelés sont inchangés.
7. **Requêtes par chantier** : voir la section précédente.

## Non couvert

- Aucun test Django n'a été exécuté. Les verdicts d'équivalence reposent sur la lecture du code et des tests du diff.
- Le frontend, `contract_samples` et la cohérence d'openapi n'ont pas été vérifiés clé par clé.
- Les chemins GED hors `documents_visible_to_user` (recherche, téléchargement direct) n'ont pas été suivis pour C2.
- Pour C1, je n'ai pas vérifié que `li['manque']` dans `compute_besoin_materiel` retranche les quantités en commande comme le fait `resumes_materiel`.
- `energy_report.py:347` (ordre nom-prénom) n'a pas été relu.

## Optionnel (5 lignes au plus)

- La docstring de `selectors_lot.py:3-4` dit que `selectors.py` « ré-exporte » ce module, ce qui est faux : il n'y a aucun ré-export.
- `serializers.py:950 get_lead_nom` reste en ordre nom-prénom, alors que `nom_client.py` fixe l'ordre prénom-nom.
- `commercial_du_lead(inst.company, ...)` charge la société alors que `company_id` suffirait.
- Le chemin de l'acompte (`_versions_du_lot`) précharge les lignes de devis, ce qui est inutile pour un booléen.
