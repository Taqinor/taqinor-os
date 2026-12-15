# Étude ACAL1003 — la planche dit 0 module, le devis dit 12 ou 20

Étude seule, aucun fichier du produit n'a été modifié. Arbre lu : `wt-pans-poses`, c'est-à-dire origin/lot25/pans-poses (68d00a22) fusionné LOCALEMENT avec origin/dev-lot24 (HEAD 14baceb4, jamais poussé).
Les scripts de mesure sont hors produit, dans le scratchpad : `pp-ecart-planche.py` (journal `pp-ecart.log`), `pp-lecteurs.py` et `pp-regle-a-blanc.py`.
Ce rapport ne contient aucune référence de devis, aucun montant et aucun nom de client.

## 1. Reproduction et formes JSON exactes

Le compte vient de deux lecteurs différents.

| Côté | Fonction | Ce qu'elle compte |
|---|---|---|
| Devis | `core/calepinage/pans_poses.py::lire_pans`, appelée par `apps/ventes/domain/geometrie.py::pans_du_document` l.574 | `len(geometry.panels)` si la liste existe, même sans `origin` ni cx/cy ; sinon `geometry.count` ; sinon `result.count` ; sinon 0 |
| Planche | `apps/calepinage/services/planche.py::_modules_du_pan` l.520-552 | les CENTRES : rien quand `panels` est absent ou quand `origin` manque ; un panneau sans cx/cy est sauté |

Sur le corpus du dépôt (269 documents : 58 JSON et 211 dicts de tests, extraits par `pp-ecart-planche.py`) :

- 13 documents rendent une planche à 0 centre alors que le devis lit plus de 0 module.
- Ceux à 12 ou 20 modules sont :
  - `apps/calepinage/exemples/residentiel_pan_sud_15.json` : 12 ;
  - `apps/calepinage/exemples/ci_toit_plat_est_ouest_chassis.json` : 20 ;
  - `apps/calepinage/contract_samples/export_projet.json` : 12, deux fois.
- 30 documents ont 0 centre pour un devis à 12 ou 20. Sur ces 30, 4 rendent un toit vide et 26 sont refusés faute de projection (planche.py:277-286).

Les formes JSON en cause (pan de toit posé, `kind` absent ou `toit`) :

- **A — exemple semé / contrat.** `zones[i].geometry = {azimuthDeg, count: 12|20, family, flush, origin, tiltDeg}`, sans `panels`.
  - Le devis lit `geometry.count`, soit 12 ou 20.
  - La planche lit 0, puisque `panels` est absent.
- **B — devis automatique depuis un contour.** `zones[i] = {vertices, outline, result: {count: N}}`, sans `geometry`.
  - Le devis lit `result.count`.
  - La planche lit 0.
- **C — plan par défaut.** `geometry = {count, azimuthDeg, tiltDeg, family: 'surimposition', flush}`, sans `panels` ni `origin`.
  - Le devis lit `count`.
  - La planche lit 0, ou refuse faute de projection.
- **D — panneaux sans origine.** `geometry.panels = [...]` sans `origin`.
  - Le devis lit `len(panels)`.
  - La planche lit 0.
- **E — panneaux sans cx/cy.** Le devis lit `len(panels)` ; la planche lit seulement les panneaux qui ont des centres.

Échantillon : la forme la plus fréquente compte exactement 15 documents, tous de la forme « geometry présente, panels absent, origin absent, count=12, sans vertices » (`pp-ecart.log`). Ce sont probablement « les 15 exemples » de la tâche, mais la liste nominative n'est tracée nulle part : ni le commit 68d00a22 ni un rapport de lane ne la donne.

Mesure par lecteur sur les trois formes (`pp-lecteurs.py`) :

| Lecteur | A, count=12 avec origin | A, count=20 | B, result.count=10 |
|---|---|---|---|
| planche, DXF, KML (centres) | 0 | 0 | 0 |
| plan de câblage `_modules_du_plan` | 0 | 0 | 0 |
| fixation | None, motif « Aucun module n'est posé… » | None | None |
| pans_du_document / pans_poses | 12 | 20 | 10 |
| lire_layout / mesures_du_document / extract_roof_config | 12 | 20 | 10 |
| chaines._pans_poses (modules, centres) | (12, 0) | (20, 0) | (10, 0) |
| page client du devis (count copié) | 12 | 20 | None |

## 2. Chemins de PRODUCTION qui écrivent ces formes

1. **`apps/calepinage/management/commands/semer_exemples_calepinage.py`** (l.31-37, `--apply`, avec `--confirmer-production` exigé en production). Il sème `residentiel_pan_sud_15.json` et `ci_toit_plat_est_ouest_chassis.json`, de forme A, avec `exemple=True` (models.py:195).
   - Un utilisateur l'atteint AUJOURD'HUI par `creation.py::demarrer_depuis_modele` (l.747), qui passe par `modeles.creer_depuis_modele` puis `variantes.dupliquer`.
   - Cet appel copie le document sans le repaver côté serveur.
2. **Devis automatique depuis une demande.** Le chemin est `geometrie.py::zone_toit_depuis_contour` (l.~1440-1500), appelé par `ventes/conception/decisions.py:150`, puis `creation_auto_residentiel.py:675`. Il produit la forme B dans `devis.roof_layout`.
   - Ensuite, `creation.py::adopter_ou_creer_pour_devis` (l.304) recopie ce document dans un calepinage, via `_sans_cles_privees` l.276 et l.352.
   - `_etat_de_depart` (l.413-427) marque ce calepinage « rapide ».
   - Atteignable aujourd'hui.
   - Atténuation existante : la planche refuse une conception rapide (`planche.py:1622`, `MOTIF_CONCEPTION_RAPIDE`, champ `etat_conception`).
   - Le refus tombe dès que l'utilisateur enregistre dans l'atelier. Si l'éditeur ne repave pas le pan, la forme B reste.
3. **Plan par défaut.** `apps/calepinage/services/plan_par_defaut.py:84` (`_document_du_plan`) produit la forme C. Il est utilisé à la l.207 avec `enregistrer=False` par `ventes/conception/porte_calepinage.py:236-253` (« sans écriture »). Rien n'est persisté, donc ce chemin n'écrit pas de document.
4. **Imports.** `views/io_layout.py:80` (`importer_layout`) et `views/projet_json.py:141` (`importer_projet`) écrivent n'importe quelle forme.
   - La garde d'import (io_layout.py:198-213) ne vérifie que la numérotation des panneaux.
   - La garde d'enregistrement (`services/layout.py` l.~235) ne refuse pas un `count` sans `panels`.
   - Atteignable aujourd'hui.
5. **Éditeur `apps/web/src/scripts/roofPro11/prefill.ts`.**
   - l.979-983 et l.1076-1080 : il ré-émet TEL QUEL la `geometry` stockée des pans non actifs, ou d'un pan actif non repavé. Il conserve donc une forme A, B ou C reçue.
   - l.1048-1068, `grilleRetenue.ts:13` et `layoutEditor.ts:1233` : un pan repavé écrit `panels`, `count = panels.length` et `origin`, donc une forme saine.
6. **Autres écrivains de `count`, à écarter :**
   - `ventes/offres_tailles.py:1988` écrit le `result.count` racine, qui n'est pas un pan ;
   - `ventes/calepinage_options.py:1008` écrit `count = len(panneaux)` avec `panels` ;
   - `ventes/public_views.py:518` ne produit qu'une copie publique.
7. **Migrations de données** calepinage 0026-0028 : elles ne touchent que les pentes et les clés (lecture rapide, pas en profondeur).

## 3. Livrable → fonction lectrice → source du compte → ce qu'il montre (forme A, 12 au devis)

| Livrable | Fonction lectrice (fichier:ligne) | Source du compte | Ce qu'il montre aujourd'hui |
|---|---|---|---|
| Planche A3 | `planche.py:1627` `geometrie_de_planche` → `_modules_du_pan` l.520 | centres | toit vide, 0 module ; refus si pas de projection (l.277-286) ou conception rapide (l.1622) |
| DXF | `export_dxf.py:488` (géométrie de la planche) | centres | 0 bloc module |
| Plan de câblage | `documents/plan_cablage.py:196`, `_modules_du_plan` l.134-165, `non_dessines` l.243-249 | centres, et chaînes via `chaines._pans_poses` | 0 module dessiné ; les modules chaînés mais non dessinés sont comptés à part |
| Rapport d'étude | `rapport/systeme.py:261-266` ← `resultat.pose` = `chaines.py::bloc_pose` l.1461 ← `chaines._pans_poses` ← `pans_du_document` | lecture du devis | 12 modules posés |
| Présentation compacte | `documents/presentation_compacte.py:73-80` (`mesures_du_document`) et l.132-135 (`planche_svg_ou_vide`) | lecture du devis pour le chiffre, centres pour l'image | « 12 modules » à côté d'un toit vide (ou sans image si la planche est refusée) |
| Dossier réglementaire | `reglementaire.py:336-345` (`mesures_du_document`) et l.687 (`rendre_planche_pdf`, pièce OBLIGATOIRE l.654) | lecture du devis ; planche = centres | 12 modules dans le formulaire, planche vide jointe ; le dossier est refusé si la planche est refusée (l.700) |
| Liste des calepinages | `serializers.py:200-208` (`mesures_du_document`, mesures.py:93-96) | lecture du devis | 12 |
| Page client du devis | `ventes/public_views.py::_safe_roof_layout` / `_safe_zone_geometry` l.~518 | `count` copié | 12 (forme A) ; None pour la forme B |
| PDF du devis /proposal, annexe technique, planche | `ventes/quote_engine/artefacts_rendu.py:273-345` `_planche_calepinage` | centres pour la page planche ; chiffres du devis figés | chiffres 12 ; page planche = toit vide, ou OMISE si PlancheRefusee ou exception |
| Nomenclature / bordereau de fixation | `fixation.py:366/380/757/771` (géométrie de la planche) ; `export_tableur.py:227-231` (`pose.total_modules`) et `:383` (planche) | centres pour la fixation ; lecture du devis pour la ligne modules du tableur | fixation : None, motif « Aucun module n'est posé… » ; tableur : 12 modules |
| Simulation de production (kWc) | `simulation.py:247-251` (`pans_du_document`) | lecture du devis | 12 modules, kWc correspondant |
| Devis généré depuis le calepinage | `devis.py:751` (`pans_du_document`) | lecture du devis | 12 |
| Autres dessins | `export_kml.py:53`, `lestage_zones.py:157`, `plan_lestage.py:74`, `planche_pan.py:61/786`, `views/sorties.py:109`, `document_asbuilt` | centres | 0 |

En résumé, tout ce qui COMPTE lit le devis (12), et tout ce qui DESSINE lit les centres (0). L'incohérence visible par un client se trouve dans la présentation compacte, le dossier réglementaire et le PDF du devis : un chiffre de 12 à côté d'un toit dessiné vide.

## 4. Règle recommandée (une seule)

**Une seule source de compte, la lecture du devis (`pans_poses` / `lire_pans`). Tout livrable qui DESSINE des modules refuse de sortir quand, pour un pan posé, le nombre de centres dessinés diffère de ce compte.**

- Le refus est posé à un seul endroit : `geometrie_de_planche`, que tous les dessins appellent.
- Il ne modifie aucun chiffre.

Texte du refus, en français simple, avec le libellé du pan tel qu'il s'affiche à l'écran :

> Le pan « Toit sud » compte 12 modules au devis, mais aucun n'est dessiné sur le plan. Ouvrez le calepinage, posez les modules de ce pan, puis enregistrez avant de redemander la planche.

Quand le plan en dessine une partie : « …mais 8 seulement sont dessinés sur le plan. »

### Règles rejetées

| Règle | Raison du rejet |
|---|---|
| Reconstituer des centres (grille dans le contour) | Elle invente des positions. La docstring de la planche dit « jamais un tracé reconstitué », et PV27 « jamais les count premières ». Un plan inventé envoyé en DXF ou au réglementaire est faux. |
| Aligner le devis sur le dessin (compter les centres) | Elle fait passer de 12 à 0 un devis déjà envoyé ou lié dès qu'il est recalculé. Elle casse aussi le devis automatique (forme B), le plan par défaut (forme C) et les exemples. Elle est INTERDITE par la consigne « un chiffre déjà présent sur un devis envoyé ou lié qui changerait ». |
| Dessiner vide avec une mention | Elle produit encore un document contradictoire : le chiffre dit 12 et l'image en montre 0. |
| Refuser à l'enregistrement ou à l'import | Elle n'est pas rétroactive pour les documents déjà stockés. Elle casse les exemples semés et le devis automatique, qui écrivent légitimement un compte sans tracé. Elle exige une migration de données. |

### Conséquences de la règle recommandée

- **Livrables qui comptent** (liste des calepinages, simulation, devis généré, page client, rapport d'étude, tableur) : aucun changement.
- **Livrables qui dessinent** (planche A3, DXF, KML, plan de câblage, planche par pan, lestage, fixation, as-built) : ils affichent le refus nommé au lieu d'un toit vide.
- **Présentation compacte** : elle sort sans image (`planche_svg_ou_vide` rend '').
- **Dossier réglementaire** : il est refusé, puisque la planche est une pièce obligatoire. C'est voulu, car un dossier avec un plan vide est faux.
- **Devis déjà envoyés ou liés** : AUCUN chiffre ne change, puisque la règle ne touche pas la lecture du compte.
  - Si un PDF de devis est régénéré, sa page « planche de calepinage » est OMISE au lieu de montrer un toit vide (artefacts_rendu.py:273-345). C'est un changement de contenu, pas de chiffre.
  - Il reste à vérifier si les PDF envoyés sont des instantanés stockés (non vérifié).
- **Goldens et tests** : aucun golden ni `contract_samples` n'est à modifier.
  - Les tests qui rendent une planche, un DXF ou un plan de câblage à partir des formes A à E casseraient.
  - Mesure à blanc : voir la section « Rejeu à blanc » ci-dessous.
  - Premiers candidats statiques : les tests qui rendent `residentiel_pan_sud_15.json`, `ci_toit_plat_est_ouest_chassis.json` ou `export_projet.json`, ainsi que les documents de `test_acal_generer_devis_portes.py:1111`, `test_acal_dupliquer_cible.py:18`, `test_qj21_pans_geometry.py:54`, `test_calx351_depuis_modele.py:53`, `test_acal_preset_vierge.py:22`, `test_acal_liste_blanche_3d_publique::LAYOUT` et `test_acal_dsr_calepinage::DOCUMENT`.
- **Migration de données** : aucune n'est nécessaire.
  - Re-semer les deux exemples avec des `panels` et une `origin` est une décision séparée et souhaitable, sans quoi tout calepinage créé depuis un modèle reste refusé au dessin jusqu'à ce qu'il soit repavé.

### Mesure à blanc en production avant activation (commande en lecture seule, NON construite)

Il faudrait une commande du même modèle que `apps/ventes/management/commands/acal_dryrun_compte_layout.py`. Elle compterait, sans rien écrire, les calepinages non archivés (et les `devis.roof_layout`) dont au moins un pan de toit posé a un compte de devis différent du nombre de centres. Ventilation à produire :

- source du compte : `geometry.panels` sans `origin` / `geometry.count` / `result.count` ;
- `exemple=True` ou non ;
- `etat_conception='rapide'` ou non ;
- statut du devis lié : brouillon / envoyé / signé ;
- présence d'un PDF de devis déjà rendu avec une page planche.

Ordre de grandeur DÉJÀ connu (non mesuré par moi). Le relevé en lecture seule du 15/12 donne 13 calepinages et 34 versions au `roof_layout` non vide, ainsi que 440 devis au `roof_layout` non vide, dont 65 envoyés et 5 acceptés. Il contient aussi 11 devis portant un `result.count` racine. Source : `docs/audits/l5-calepinage/lot24/comptages-prod.md`, « Sorties brutes ». Ces chiffres ne disent PAS combien de pans ont un compte sans centres.

Seuil d'activation à fixer sur ces chiffres. Si des devis envoyés ou signés tombent dans le refus, il faut d'abord prévenir le métier.

## 5. Ce que je n'ai PAS pu vérifier

- La liste exacte des « 15 exemples » : elle n'est tracée nulle part (voir le point 1).
- Si l'éditeur repave automatiquement, au démarrage, un calepinage copié d'un exemple (prefill.ts n'a pas été exécuté).
- Le visualiseur 3D de la page client.
- Si les PDF de devis envoyés sont des instantanés stockés ou régénérés.
- Les volumes de production (pas d'accès).
- Les chemins d'écriture de `publicapi`.
- Le détail des migrations 0026-0028.
