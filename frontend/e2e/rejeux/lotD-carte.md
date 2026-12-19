# Carte du lot D (documents, parcours, liste) : rejeu de l'acceptation ACAL1757

44 tâches cochées (ACAL1700 à ACAL1753), 1 écartée, 7 scripts. Aucun script n'a été lancé : ils sont corrigés sans pile, sur le code réel
(voir « Non vérifié » en bas). Sans dossier fabriqué, une preuve rend NON_PROUVE (jamais FAIL).

Comptes : la ligne ACAL1757 du plan nomme `rev_docs`, `rev_b4`, `rev_parcours`, `rev_couture`. Les scripts ne contiennent
aucun identifiant : le compte vient de `COMPTE` / `MOT_DE_PASSE`. Rapprochement proposé (à confirmer par l'orchestrateur) :
documents -> `rev_docs`, expert -> `rev_b4`, parcours guidé et bannière -> `rev_parcours`, écritures -> `rev_parcours` / `rev_couture`.

## Scripts, dans l'ordre de lancement recommandé

| N° | Script | Compte | Fenêtre | Clés de la fabrique | Écrit ? |
|---|---|---|---|---|---|
| 1 | `lotD-pdf-api-bureau.mjs` | documents | bureau | voir « Dossiers à fabriquer », bloc PDF | un POST (ACAL1700) par `ecrireApi`, coupé sous `SANS_ECRITURE=1` |
| 2 | `lotD-documents-etape-bureau.mjs` | documents | bureau | bloc Documents | non (« Régler » = navigation) |
| 3 | `lotD-atelier-1899-bureau.mjs` | parcours | bureau | bloc Atelier | non (états locaux) |
| 4 | `lotD-expert-bureau.mjs` | expert | bureau | bloc Expert | non |
| 5 | `lotD-reglages-liste-bureau.mjs` | documents | bureau | `modules_vides_148` | non |
| 6 | `lotD-telephone.mjs` | parcours | 390x844 tactile | `lead_gps_corrige` | non |
| 7 | `lotD-ecritures-bureau.mjs` | parcours / couture | bureau | bloc Écritures | oui : `ECRITURES=oui`, EN DERNIER, et `ecriture()` |

Outil commun : `lotD-outils.mjs` (téléchargement GET de PDF, texte et coordonnées par `pdftotext`, rendu PNG par `pdftoppm`,
sonde des « ? »). Il faut `pdftotext` et `pdftoppm` (poppler) sur la machine du rejeu ; sans `pdftotext` les preuves PDF restent
NON_PROUVE, sans `pdftoppm` la capture reste la page de l'application et `texte_lu` le dit.
Le script 5 demande `@axe-core/playwright` (présent dans `frontend/node_modules`).

## Dossiers à fabriquer (clé de la fabrique, variable d'environnement de repli, défaut, forme exacte)

Un défaut n'est gardé que là où le constat ne le dit pas faux. « Forme » = ce que le dossier doit contenir pour que la clause soit jouable.

### Bloc PDF (script 1)

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `rapport_pertes_non_renseignees` | `CALEPINAGE_RAPPORT_PRODUCTIBLE` | 1945 | calepinage simulé, rapport d'étude servi en 200, au moins une perte non renseignée (ACAL1701) |
| `rapport_sans_simulation` | `CALEPINAGE_SANS_SIMULATION` | 1952 | calepinage dont la conception est enregistrée et dont AUCUNE simulation n'a tourné (ACAL1702, 1716) |
| `plan_pose_echafaudage` | `CALEPINAGE_PLAN_POSE_ECHAFAUDAGE` | aucun | plan de pose servi en 200 avec le réglage de fixation « Marge d'échafaudage en hauteur » renseigné (ACAL1711) |
| `plan_pose_ombriere_12_poteaux` | `CALEPINAGE_PLAN_POSE_OMBRIERE` | aucun | ombrière à 12 poteaux, de P1 à P12 (ACAL1718) |
| `plan_pose_titre_long` | `CALEPINAGE_PLAN_POSE_TITRE_LONG` | aucun | plan de pose dont le titre est assez long pour être tronqué (ACAL1717) |
| `pose_touchant_rives_no` | `CALEPINAGE_COTES_RIVES` | aucun | pose dont les panneaux touchent les rives N et O : les quatre cotes N, S, E, O sont lues, la cote nulle s'écrit « 0,00 », jamais « -0,00 » (ACAL1712) |
| `pose_centree` | `CALEPINAGE_COTES_RIVES_BIS` | 1946 | pose centrée sur le pan : cotes de rive non nulles (ACAL1712). Clé existante, contenu non relu |
| `toit_plein_20` | `CALEPINAGE_SCHEMA` | 1936 | toit plein à 20 panneaux, schéma unifilaire servi (ACAL1723). Clé existante, contenu non relu |
| `rapport_consommation_layout` | `CALEPINAGE_RAPPORT_MOIS` | aucun | rapport d'étude dont la consommation mensuelle vient du profil « layout » (ACAL1744) |
| `rapport_consommation_facture` | `CALEPINAGE_RAPPORT_MOIS_BIS` | aucun | rapport d'étude dont la consommation mensuelle vient de la facture du lead (ACAL1744) |
| `champ_sol_module_substitue` | `CALEPINAGE_SOL_MODULE_SUBSTITUE` | aucun | champ au sol dont le module dessiné diffère de celui du catalogue : `generer-devis` doit répondre 409 `module_substitue` (ACAL1700) |

### Bloc Documents (script 2)

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `documents_pret_a_envoyer` | `CALEPINAGE_DOCUMENTS_PRET` | 1945 | étape Documents avec des groupes à 0 point à régler (ACAL1725, DEFAUT : laissée telle quelle) |
| `documents_trois_points_a_regler` | `CALEPINAGE_DOCUMENTS_REGLER` | aucun | trois lignes « À régler » : `obstacle_hors_pan`, `materiel_designe`, `un_seul_chiffre` (ACAL1703) |
| `rapport_sans_simulation` | `CALEPINAGE_SANS_SIMULATION` | 1952 | voir le bloc PDF (ACAL1702, étape Documents) |
| `note_calcul_sans_simulation` | `CALEPINAGE_NOTE_CALCUL` | aucun | conception enregistrée, aucune simulation : la note de calcul dit « Conception enregistrée — il manque le calcul : lancez la simulation » (ACAL1724) |
| `toit_plein_20` | `CALEPINAGE_SCHEMA` | 1936 | voir le bloc PDF (ACAL1723, aperçu et téléchargement du schéma) |

### Bloc Atelier (script 3)

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `toit_plein_20` | `CALEPINAGE_ATELIER` | 1899 | toit plein à 20 panneaux, étape 4 sur 5 atteignable, lead nommé (ACAL1727 à 1731, 1737, 1740). Clé existante, contenu non relu |
| `fiche_incomplete_vmp` | `CALEPINAGE_FICHE_VMP` | aucun | panneau ET onduleur désignés dont la fiche module n'a pas de Vmp : lignes `materiel_designe` « Fiche incomplète : Vmp » et `ratio_dc_ac` « Non calculé : fiche du module incomplète » (ACAL1704) |
| `inclinaison_22` | `CALEPINAGE_INCLINAISON` | aucun | pan à 22° saisis, sans « Recommandé 29° » (ACAL1739) |

### Bloc Expert (script 4)

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `quatre_cartes_panneaux` | `CALEPINAGE_QUATRE_CARTES` | 1974 | étape Panneaux avec les quatre cartes de disposition (ACAL1746) |
| `production_p90_non_publie` | `CALEPINAGE_PRODUCTION` | 2018 | simulation faite, P90 NON publié avec un motif (ACAL1741) |
| `cheminement_omissions` | `CALEPINAGE_CHEMINEMENT` | 2018 | résultats avec le bloc des omissions qui dit « le cheminement des câbles — » (ACAL1743) |
| `economie_horizon` | `CALEPINAGE_ECONOMIE` | 1977 | économie calculée avec `horizon_ans` non nul (25 ans) (ACAL1742) |

### Bloc Écritures (script 7)

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `deux_pans_pente_a_confirmer` | `CALEPINAGE_DEUX_PANS` | 1899 | toit à deux pans à 22° dont la pente n'est pas confirmée (ACAL1735) |
| `toit_a_passer_en_deux_pans` | `CALEPINAGE_ENREGISTRER_PANS` | aucun | toit à un pan, avec des panneaux posés, que l'on passe en « 2 pans » puis que l'on enregistre (ACAL1707) |
| `variantes_deux_modules_complets` | `CALEPINAGE_VARIANTES_MODULES` | aucun | stock avec AU MOINS deux fiches « module » complètes, sinon la boîte n'affiche que « Comparer d'autres modules demande au moins deux fiches « module » complètes au stock. » (ACAL1710) |
| `variantes_rail` | `CALEPINAGE_VARIANTES_RAIL` | 1974 | même exigence de stock que ci-dessus, puis rail « Documents » (ACAL1714, déjà PROUVE x2 avec le défaut) |
| `lead_sans_facture` | `CALEPINAGE_SANS_FACTURE` | aucun | lead sans facture saisie : le cadre « Confirmer et générer » porte le motif `facture_absente` (ACAL1738) |

### Autres scripts

| Clé | Variable | Défaut | Forme |
|---|---|---|---|
| `modules_vides_148` | `CALEPINAGE_MODULES_VIDES` | aucun | 148 panneaux posés, `modules[]` vide (ACAL1749, étape Panneaux et liste ; la carte doit aussi être sur la première page de la liste) |
| `lead_gps_corrige` | `CALEPINAGE_GPS_CORRIGE` | aucun | lead dont le GPS a été corrigé après l'épingle posée à la main (`geometrie.derive.etat = a_decider`) ET une seconde alerte à l'atelier, sans quoi « En savoir plus » n'est pas offert (ACAL1745) |

Non fabricables par un script : la société vierge d'ACAL1708 et le mode météo TMY d'ACAL1715 sont des réglages de société (voir plus bas).

## Gestes manuels de l'orchestrateur

- ACAL1711 : le cas 409 « marge commerciale » demande de changer un réglage de fixation : geste manuel, non scripté (le script prouve le cas 200).
- Entre deux passages du script 7, rien à défaire : les variantes créées sont listées en fin de passage (« brouillons »).

## Tâche écartée

ACAL1706 : enregistrement `docs/audits/acceptation/ACAL/2026-12-18-7e84c1b46.md`, étape `L37.ECRAN`, qui liste ACAL1706 : « rejeu d'écran sur la pile de revue locale (copie anonymisée, code du lot 35), deux passages identiques, scénarios S6-1, T5, T3, T4, P3, P5b, P5c ». Réserve : les deux passages ne sont pas nommés un à un ; à décider par l'orchestrateur s'il veut tout de même la rejouer.

## Tâches

| Tâche | Script | Clause rejouée | Statut |
|---|---|---|---|
| ACAL1700 | 1 | POST generer-devis refusé en 409 `module_substitue` (par `ecrireApi`) | corrigée : clé `champ_sol_module_substitue` (donnée absente) |
| ACAL1701 | 1 | rapport PDF : « Productible spécifique » en « borne haute — N pertes non renseignées », >= 9 pt | corrigée : clé `rapport_pertes_non_renseignees` |
| ACAL1702 | 1 + 2 | carte du rapport grisée avec motif, ou PDF page 3 sans « Production non simulée » | déjà PROUVE x2 ; capture = page du PDF rendue |
| ACAL1703 | 2 | trois clics « Régler » et leur destination | corrigée : codes `obstacle_hors_pan`, `materiel_designe`, `un_seul_chiffre`, groupes dépliés, attente de l'étape |
| ACAL1704 | 3 | lignes « Fiche incomplète : Vmp » et « Non calculé : fiche du module incomplète » | corrigée : clé `fiche_incomplete_vmp`, codes `materiel_designe` et `ratio_dc_ac` |
| ACAL1706 | - | - | écartée |
| ACAL1707 | 7 | « 2 pans » puis Enregistrer : Panneaux garde ses panneaux | corrigée : clé `toit_a_passer_en_deux_pans` ; repère de la tuile « 2 pans » non relu |
| ACAL1708 | - | « Voir les valeurs » mène au démarrage rapide | retirée du script (société vierge, réglage de société) ; test : frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx::ACAL1708 — « Voir les valeurs » ouvre la page Démarrage rapide, pas la page des réglages |
| ACAL1710 | 7 | variantes par module sans rendement dans `result` | corrigée : clé `variantes_deux_modules_complets` (stock à deux fiches module complètes) |
| ACAL1711 | 1 | plan de pose 200 avec « Marge d'échafaudage en hauteur » | corrigée : clé `plan_pose_echafaudage` (cas 409 manuel) |
| ACAL1712 | 1 | cotes de rive, jamais « -0,00 » ; étiquettes sur leur rive | corrigée : cotes lues sur chaque dossier (clés `pose_touchant_rives_no`, `pose_centree`) ; position des étiquettes à l'oeil sur la capture |
| ACAL1714 | 7 | variantes puis rail « Documents » | déjà PROUVE x2 ; même garde `ecriture()` |
| ACAL1715 | - | mode météo TMY : Production sans « la chaîne ne peut pas démarrer » | retirée du script (réglage de société) ; test : frontend/src/features/calepinage/reglages/ReglagesSimulation.test.jsx::« martin_ruiz » : option désactivée « — indisponible », motif visible ; « tmy » est servie (ACAL1715) |
| ACAL1716 | 1 | rapport sans simulation, pages 3 et 15 sans clés techniques | déjà PROUVE x2 ; capture = page du PDF rendue |
| ACAL1717 | 1 | x max de chaque mot <= largeur de la feuille ; titre non tronqué | corrigée : clé `plan_pose_titre_long`, un titre tronqué (…) est un FAIL ; cause du NON_PROUVE d'origine non établie |
| ACAL1718 | 1 | poteaux P1 à P12 lus, >= 9 pt ; décalage 1,5 mm au symbole | corrigée : clé `plan_pose_ombriere_12_poteaux` ; décalage à l'oeil sur la capture |
| ACAL1722 | 1 | encart « Fixation de ce pan » sans « illisible sur le document » | corrigée : plan de pose du dossier `plan_pose_echafaudage` |
| ACAL1723 | 1 + 2 | schéma : réponse HTTP du PDF ; aperçu et téléchargement de la carte | PDF déjà PROUVE x2 ; clics par `cliquerEtAttendre` sur `schema-unifilaire.pdf` |
| ACAL1724 | 2 | note de calcul : « Conception enregistrée — il manque le calcul : lancez la simulation » | corrigée : clé `note_calcul_sans_simulation` |
| ACAL1725 | 2 | pas de défilement interne, groupes à 0 point repliés | DEFAUT constaté : script laissé tel quel |
| ACAL1727 | 3 | « Étape 4 sur 5 », bouton doré, « Étape 5 sur 5 » | corrigée : attente de l'en-tête, `cliquerEtAttendre` sur le bouton d'étape |
| ACAL1728 | 3 | « ? » par chiffre (Entrée, Espace), « Personnaliser la disposition » | corrigée : « ? » cherchés dans `cal-sur-carte-resume`, détails dépliés ; NON_PROUVE s'il n'y a pas de rangées (`#rp9-alignement-select`) |
| ACAL1729 | 3 | Tab jusqu'au « ? » de « Pentes et faces confirmées », Entrée, Échap | corrigée : repère `button[data-grandeur="controle.pentes_confirmees"]`, attente de `aria-expanded` |
| ACAL1730 | 3 | titre = nom du lead, 16 px gras | déjà PROUVE x2 |
| ACAL1731 | 3 | étape quittée = étape retrouvée | déjà PROUVE x2 |
| ACAL1735 | 7 | « Confirmer » la pente, « Prêt à envoyer ? » sans « jamais confirmée » | déjà PROUVE x2 ; même garde `ecriture()` |
| ACAL1736 | 5 | table « arrêts / Uc-Uv » lisible, source « Saisie » | déjà PROUVE x2 |
| ACAL1737 | 3 | phrase « Réglages simulation › Site & imagerie » et clic vers `#site` | corrigée : six onglets essayés, 6 s chacun, critère manquant nommé dans `texte_lu` ; la phrase n'existe que si le fuseau du site n'est pas renseigné (`PhraseHeureIndisponible`) : dossier à fuseau vide requis |
| ACAL1738 | 7 | cadre « Confirmer et générer » : phrase une fois | corrigée : clé `lead_sans_facture` |
| ACAL1739 | 3 | panneau Inclinaison : 22° seul | corrigée : clé `inclinaison_22` |
| ACAL1740 | 3 | « Fiches incomplètes » en français | déjà PROUVE x2 |
| ACAL1741 | 4 | « ? » du P90 « n'est pas publiée : raison » | corrigée : détails `acal443-details` ouverts, bouton du P90 attendu ; un P90 publié donne NON_PROUVE |
| ACAL1742 | 4 | « ? » de l'horizon : « 25 ans » | corrigée : attente 20 s de `calx289-horizon` (clé `economie_horizon`) |
| ACAL1743 | 4 | omissions « le cheminement des câbles — » | corrigée : texte minuscule, repère `calx229-omissions` |
| ACAL1744 | 1 | rapport : mois en lettres, origine lisible, sans « layout » | corrigée : « mois le plus défavorable » n'existe que hors réseau, non exigé ; clés `rapport_consommation_layout` et `rapport_consommation_facture` |
| ACAL1745 | 6 | bannière GPS à 390 px : sans chevauchement, >= 44 px, en colonne | corrigée : clé `lead_gps_corrige`, bannière attendue 15 s ; le bouton « Recentrer… » est dans `ToitureDesign.jsx` (`acal-derive-recentrer`), « En savoir plus » dans `BandeauxCoque.jsx` : leur coexistence dans le même écran n'est pas relue |
| ACAL1746 | 4 | quatre cartes sur deux lignes de deux | déjà PROUVE x2 |
| ACAL1747 | 5 | liste en chargement, thème clair, axe `color-contrast` | déjà PROUVE x2 ; pause fixe remplacée par l'attente du compteur |
| ACAL1748 | - | rejeu en CI nocturne | retirée ; test : frontend/e2e/calepinage-maquettes.spec.js::ACAL1806: <écran> : planche maquette v2 \| réel écrite, libellés fixes (l'en-tête du fichier cite ACAL1748, banc dans calepinage-maquettes.banc.js) |
| ACAL1749 | 5 | jamais « 0,00 kWc », étape Panneaux et liste | corrigée : clé `modules_vides_148` ; la carte doit être sur la première page de la liste |
| ACAL1750 | 5 | `client_apercu` = { id, nom } sans `ville` | déjà PROUVE x2 |
| ACAL1751 | - | commande serveur | test : AUCUN TROUVÉ (commande serveur en production, jamais lancée ici) |
| ACAL1752 | - | toit plat 10 x 7 avec obstacle, dessin au canvas | test : apps/web/src/scripts/roofPro11/matrix.test.ts::ACAL1752 — recomputeMatrix passe le dégagement de l’obstacle : mêmes lignes que le balayage dégagé, moins de panneaux qu’à 0 (et ::ACAL1752 — la ligne badgée « Recommandé » est la pose de la carte recommandée) |
| ACAL1753 | - | toit plat 3 x 1,5 et table de retraits de la société | test : apps/web/src/scripts/roofPro11/edgesUi.test.ts::ACAL1753 — plat neuf 3 × 1,5 m, table rive 0,80 m : close() pave UNE fois, avec les 4 rives à 0,80 m, et pose 0 panneau |

## Non vérifié

- Aucun script n'a tourné : pas de pile. Seuls `node --check` et `eslint` ont passé. Chaque repère vient de la lecture du composant, jamais d'un rendu.
- La forme exacte des clés déjà fabriquées (`toit_plein_20`, `pose_centree`, `toit_etroit_1_sur_6`, etc.) n'a pas été relue ; la table ci-dessus décrit ce que la clause exige, pas ce que la fabrique contient.
- La tuile « 2 pans » (ACAL1707) n'a pas été trouvée dans le jsx (probablement construite par la scène Three.js).
- Les causes du NON_PROUVE d'origine d'ACAL1717 et du FAIL d'origine d'ACAL1737 ne sont pas établies par la lecture ; les scripts nomment désormais le critère qui échoue.
- Le libellé du motif du P90 (`raison()`, ACAL1741) n'est pas relu : le script lit le motif affiché par la fenêtre du « ? ».
- ACAL1745 : « Recentrer sur le GPS du lead » est rendu par `pages/ventes/ToitureDesign.jsx` ; que l'atelier `/calepinage/<id>` le monte avec « En savoir plus » dans la bande d'alertes n'est pas vérifié.
- Les tests cités pour ACAL1708, 1715, 1748, 1752, 1753 sont trouvés par recherche du numéro de tâche ; leur exécution n'a pas été faite ici.
- Le rendu `pdftoppm` du PDF en capture n'a pas été exécuté.
