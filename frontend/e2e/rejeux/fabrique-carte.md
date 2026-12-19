# Fabrique de dossiers de rejeu : la carte

`fabrique-dossiers.mjs` crée par l'API les dossiers que les scripts de rejeu lisent par
`dossierFabrique('clé')` / `ficheFabrique('clé')` (`_commun.mjs`). Les formes sont décrites dans
`fabrique-formes.mjs::FORMES`, une entrée par clé. Pour en ajouter une, ajoute une entrée et rien d'autre.

## Lancer

```
cd frontend
BASE_API=… COMPTE=… MOT_DE_PASSE=… node e2e/rejeux/fabrique-dossiers.mjs
SANS_ECRITURE=1 …   # n'écrit rien : liste ce qui existe, ce qui serait créé, et relit l'existant
REFAIRE=pose_centree,non_raccordes …   # réécrit le document, le matériel et le plan de ces formes, sans rien supprimer
```

La fabrique affiche une ligne par clé, avec l'un de ces statuts :
- créé ;
- réutilisé ;
- complété ;
- refait ;
- non fabricable : raison ;
- échec : raison ;
- à créer (en `SANS_ECRITURE`).

Elle affiche ensuite le chemin du JSON, puis la liste des formes non vérifiées. Elle sort toujours avec le code 0.

Chaque clé du JSON porte :
- `calepinage` : `null` pour `lead_neuf`, et pour toute forme non fabricable ou en échec ;
- `lead` ;
- `titre` ;
- `forme` ;
- `statut` ;
- `gestes` ;
- `verifie` ;
- `lu` : ce qui a été relu ;
- `materiel` : produits retenus ;
- `raison` ;
- `fabrique_le`.

## Règles tenues par le script

- **Identifiants.** Le compte et le mot de passe viennent de l'environnement. Ils ne sont jamais écrits, et toute sortie passe par `_commun.mjs::masquer`.
- **Connexion.**
  - `POST /api/django/token/` pose des cookies httpOnly dans le contexte `request.newContext` de Playwright (même geste que `frontend/e2e/helpers.js::connexionApi`).
  - En cas de 429, la fabrique réessaie après 15, 30 puis 45 s.
  - `GET /api/django/auth/me/` contrôle la session.
  - Sur un 401, la fabrique fait un seul `POST /api/django/auth/token/refresh/`.
  - Les cookies sont SameSite=Lax et il n'y a pas d'en-tête CSRF (`backend/django_core/authentication/views.py::_set_auth_cookies`).
- **Garde** (`fabrique-dossiers.mjs::garde`).
  - Seuls GET et POST passent : jamais PUT, PATCH ni DELETE.
  - Un POST n'est permis que vers `token/`, `auth/token/refresh/`, `crm/leads/`, `calepinage/calepinages/`, `calepinages/<id>/layout/`, `calepinages/<id>/entree-electrique/` et `calepinages/<id>/fond-plan/`.
  - Sont toujours refusés `/parametres/`, `/calepinage/reglages`, `/calepinage/parametres`, `envoyer`, `accepter`, `signer` et `marquer-envoye`.
  - Avec `SANS_ECRITURE=1`, tout POST autre que la connexion est refusé.
- **Idempotence.**
  - Le lead est cherché par `GET crm/leads/?search=REJEU <clé>`, avec égalité exacte sur `nom` (`apps/crm/views.py::LeadViewSet.search_fields`).
  - Le calepinage est cherché par `GET calepinage/calepinages/?lead=<id>` (`apps/calepinage/views/calepinages.py::CalepinageViewSet.get_queryset`). Un lead n'a qu'un calepinage ouvert : un second POST rend 409 avec `calepinage_existant`, et la fabrique le reprend (`CalepinageViewSet.create`).
  - Le document n'est écrit que si le calepinage vient d'être créé, si son document est vide (ni `zones` ni `poseSurfaces`) ou si la clé est dans `REFAIRE`.
  - Le matériel n'est écrit que s'il diffère de ce qui est voulu, et le plan que s'il n'y a pas d'`underlay` de genre `plan`.
- **Écriture du document.**
  - `GET calepinages/<id>/layout/` donne `empreinte_document`.
  - `POST calepinages/<id>/layout/` envoie `{roof_layout}` avec l'en-tête `If-Match: "<empreinte>"` (`CalepinageViewSet.layout` → `apps/calepinage/services/layout.py::enregistrer_layout`).
  - `modules: []` : aucun produit n'est suivi par `services/suivi_module_pose.py::suivre_le_module_pose`.
- **Matériel.** Il est choisi par `GET /api/django/stock/fiches-techniques/?page=N` (`apps/stock/views/fiche_technique.py::FicheTechniqueViewSet`). Seules les fiches complètes comptent :
  - module : `pmax_wc`, `vmp_v`, `voc_v`, `isc_a`, `imp_a` ;
  - onduleur : `ond_n_mppt`, `ond_mppt_v_min`, `ond_mppt_v_max`, `ond_v_max_abs`, `ond_i_max_mppt_a`, `ond_ac_kw`.

  Le produit doit ensuite figurer dans `candidats` de `GET calepinages/<id>/entree-electrique/` (`apps/calepinage/services/electrique.py::entree_electrique_servie`). Sinon la forme est non fabricable. Aucun produit n'est jamais créé ni modifié.
- **Document de base.** C'est l'`exemple` de `apps/calepinage/contract_samples/roof_layout_v2.schema.json`.
  - Sont retirés : `underlay` (pièce 512 inexistante), `jeuReglages` (préréglage d'une autre société), `consumption`, `billKwh`, `shading12x24`, `horizonProfile` et les autres saisies de l'exemple. Les listes sont vidées.
  - Aucun chiffre de production, d'économie ou d'ombrage n'est écrit. `panelWatt` et `kwc` ne sont écrits que depuis le `pmax_wc` lu sur une fiche du catalogue.
  - Les 16 documents ont été validés hors ligne contre ce schéma (jsonschema).

## Les formes

Les routes du tableau sont relatives à `/api/django/`, et `cal/` vaut `calepinage/calepinages/`. Toutes les formes appellent d'abord :
- la recherche du lead ;
- `POST crm/leads/` (`{nom, ville, type_installation:'residentiel', facture_hiver:'800'}`), si le lead manque ;
- `GET cal/?lead=` ;
- `POST cal/` (`{lead, titre}`) puis `GET cal/<id>/design-context/`, si le calepinage manque ;
- `GET`, puis `POST cal/<id>/layout/`.

Toutes relisent :
- `GET crm/leads/<id>/` ;
- `GET cal/<id>/` : `titre`, `lead`, `layout_nb_panneaux` (`apps/calepinage/serializers.py::nb_panneaux_du_document`). Ce dernier doit égaler le compte attendu quand celui-ci vaut plus de 0 ;
- `GET cal/<id>/layout/` : `roof_layout`.

| clé | forme exacte | routes appelées en plus | ce qui est relu pour vérifier | limites |
|---|---|---|---|---|
| `toit_plein_20` | Un pan de 8 × 12 m, sud, 15°. 20 modules en placement libre, 4 rangées de 5. Lead résidentiel, `facture_hiver` 800. | aucune | `zones[z1].geometry.panels` vaut 20 ; `layout_nb_panneaux` vaut 20 ; lead `type_installation` `residentiel` et `facture_hiver` > 0 | Le montant de facture est une saisie de la fabrique, pas celle d'un client. |
| `toit_etroit_1_sur_6` | Pan de 2 × 3,5 m, `neededPanels` 6, 1 module posé. | aucune | 1 panneau posé ; `neededPanels` vaut 6 | Ce qui est relu, c'est le document, pas l'écran « 1 sur 6 ». |
| `toit_4_pans` | Toit à quatre pans de 12 × 8 m, 25°. Pans sud et nord en trapèze, est et ouest en triangle. 3 modules sur le pan sud. | aucune | 4 zones ; azimuts {0, 90, 180, 270} ; 3 posés sur `z1` | Pas d'arêtes (`edges`) ni de faîtage déclaré : ce sont 4 pans indépendants. |
| `champ_sol_petit` | `poseSurfaces[0]` de genre `sol`, 30 × 15 m, `engine.modules` 50, tables à 20°, 2 modules par table, allée de 3 m. | aucune | `kind` `sol` ; `engine.modules` vaut 50 ; `layout_nb_panneaux` vaut 50 | Le moteur de pose (`calepinage/moteur/pose/`) n'est PAS appelé : le compte est déclaré et `engine.tables` est vide. L'écran peut proposer de recalculer. |
| `champ_sol_grand` | Même chose sur 80 × 55 m, `engine.modules` 600. | aucune | `engine.modules` vaut 600 ; `layout_nb_panneaux` vaut 600 | Mêmes limites que `champ_sol_petit`. |
| `pose_centree` | Pan de 10 × 6 m. 2 rangées de 5 modules centrées : 2,033 m libres de chaque côté. | aucune | marges gauche et droite de chaque rangée, recalculées depuis le document, égales à 5 mm près | Il n'existe pas de champ « alignement » enregistré : le mode est DÉDUIT des positions par l'écran (`apps/web/src/scripts/roofPro11/alignementRangees.ts::modeAlignementDe`). La symétrie est prouvée par calcul, pas par la lecture de l'écran. |
| `fort_courant_13a5` | Pan de 8 × 6 m, 10 modules. Module du catalogue d'`imp_a` > 13,5 A (le plus fort). Onduleur dont `ond_i_max_mppt_a` vaut 13,5 A (±0,05). | `GET stock/fiches-techniques/`, `GET`, puis `POST cal/<id>/entree-electrique/` (`{module_produit, onduleur_produit}`) | `entree.module_produit` et `entree.onduleur_produit` égaux aux produits retenus ; `imp_a` > 13,5 ; `ond_i_max_mppt_a` vaut 13,5 | « Non fabricable » si le catalogue n'a pas ces fiches. Le verdict électrique n'est pas relu. |
| `sans_onduleur` | Pan de 8 × 6 m, 10 modules. `module_produit` choisi, `onduleur_produit` null. | idem | `entree.onduleur_produit` null et `materiel.onduleur` null | Si la société résout un onduleur par défaut, `materiel.onduleur` sera rempli et `verifie` false. Ce cas n'est pas contourné, car cela demanderait un réglage de société. |
| `non_raccordes` | Pan de 8 × 9 m, 15 modules (3 × 5). Couple module + onduleur avec Imp ≤ entrée MPPT. `affectation_manuelle` `[{module:'z1#15', chaine:null, mppt:null, onduleur:null}]`. | idem | 15 posés ; ligne `z1#15` relue avec `chaine` et `onduleur` null ; onduleur choisi | La clé de module `<pan>#<n>` vient de `apps/calepinage/services/production.py::cle_de_module`. `null` veut dire décâblé (`services/chaines.py::_numero_impose`). La table d'affectation calculée n'est pas relue. |
| `plan_importe_a_completer` | Pan de 10 × 8 m sans module. PNG de 800 × 600 (cadre et cloisons) généré par le script et téléversé en fond. | `GET cal/<id>/layout/` (jeton), `POST cal/<id>/fond-plan/` en multipart (`fichier`, `base_empreinte`), `GET cal/<id>/plan-importe/` | `underlay.kind` `plan` ; `attachmentId` présent ; `calage` null ; `plan-importe.attachment` présent | `apps/calepinage/views/fond_plan.py::fond_plan` pose `calage:null` : c'est le « calage à compléter ». Il faut que le stockage d'objets de la pile réponde. Un `REFAIRE` crée une nouvelle pièce, sans supprimer l'ancienne. |
| `obstacles_relus` | Toit plat de 12 × 10 m, 4 modules. Obstacles `cheminee` 0,8 × 0,6 m h 1,2 ; `climatiseur` 1,0 × 0,5 m h 0,8 ; `lanterneau` 1,2 × 1,2 m h 0,4 ; tous en provenance `RELEVE`. | aucune | `type`, `lengthM`, `widthM`, `heightM` des 3 obstacles | Le contrat n'a pas de libellé d'obstacle : le « nom » est le `type`. |
| `photo_datee` | Pan de 8 × 6 m, 4 modules. `imageCapture` {`date` 2026-06-21, `source` « page du fournisseur »}. `buildings[0]` avec `hauteurM` 6 et `source` « mesurée au télémètre ». | aucune | `imageCapture` ; `buildings[0].hauteurM` et `source` | aucune |
| `toit_3x1_5` | Toit plat tracé de 3 m (est-ouest) × 1,5 m (nord-sud), sans module. | aucune | dimensions recalculées depuis les sommets [lng, lat] relus (±1 cm) ; `roofType` `flat` | Pas de cote saisie (`cotesReleve`) : la dimension est celle du tracé. |
| `toit_10x7` | Toit plat tracé de 10 × 7 m, sans module. | aucune | idem | idem |
| `pan_nord` | Un seul pan de 8 × 6 m, `facingAzimuthDeg` 0, 15°, 6 modules. | aucune | `facingAzimuthDeg` et `geometry.azimuthDeg` valent 0 ; 6 posés | aucune |
| `zones_multiples` | Trois zones de pose côte à côte, « Zone 1 », « Zone 2 », « Zone 3 », de 4 × 6 m chacune, 2 modules chacune. | aucune | 3 zones ; 2 posés par zone | J'ai lu « plusieurs zones de pose » comme plusieurs `zones[]` (le contrat les appelle surfaces de pose ou pans). |
| `lead_neuf` | Lead résidentiel seul, sans calepinage. | seulement la recherche et la création du lead | `type_installation` `residentiel` ; `GET cal/?lead=<id>` ne donne aucun calepinage | Un script qui crée un calepinage sur ce lead le rend inutilisable pour le rejeu suivant. Le JSON aura alors `verifie:false`. |

## Ce qui n'est pas vérifié en direct

Aucune pile n'était disponible pendant l'écriture. Les routes, les champs et les codes de retour ont été lus dans le code. Les seuls contrôles lancés sont :
- `node --check` et `eslint` ;
- un essai hors ligne des 17 relectures sur les documents produits ;
- la validation des 16 documents contre `roof_layout_v2.schema.json` ;
- le contrôle des CRC du PNG.

Les contrôles serveur suivants n'ont jamais été joués :
- `enregistrer_layout` : contours croisés, caractères interdits, factures ;
- les refus de `enregistrer_entree` ;
- le stockage du fond de plan.

**Effet de bord connu.** La création d'un lead passe par `apps/crm/leads_creation.py::creer_lead_saisi` : journal, score et relance planifiée. Aucun téléphone n'est donné, ce qui écarte la cadence de contact. Rien n'est envoyé.
