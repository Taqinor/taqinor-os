# Écart entre la conception et la simulation du calepinage (n° 2366)

Date : 20/12/2026. Lot 67, couloir « écart ». Note de mesure : aucun chiffre de devis
et aucun code n'ont été modifiés.

## La question

Sur le calepinage n° 2366 (visible seulement sur la machine de production), la
conception annonce 8 783 kWh par an, soit environ 1 767 kWh par kWc installé
(≈ 4,97 kWc). Les simulations réelles d'autres poses donnent entre 1 401 et
1 626 kWh/kWc. D'où vient cet écart ?

## En trois lignes

1. Au niveau de règles 15, la conception ne calcule pas sa propre production : elle
   reprend le résultat de la simulation de la pose (kWh/kWc de la pose × kWc du devis).
   La table des villes (Casablanca 1 651) n'intervient alors plus, et elle ne plafonne rien.
2. La simulation est un calcul physique heure par heure. Son résultat dépend surtout des
   pertes réellement appliquées : chaleur des panneaux, rendement de l'onduleur,
   écrêtage d'un onduleur trop petit, orientation et ombre. Plusieurs de ces pertes
   peuvent manquer sans que le résultat soit déclaré incomplet.
3. Sur un cas reconstruit (4,97 kWc, Casablanca, plein sud), on passe de 2 037 à
   1 668 kWh/kWc selon les pertes appliquées. 1 767 et 1 401–1 626 tiennent tous deux
   dans cette plage. Ce qu'il reste à prouver sur 2366 : quelles pertes ont manqué, et
   avec quel onduleur la pose a été simulée.

## Les hypothèses de chaque chiffre

| Point | Production de la conception | Production de la simulation |
|---|---|---|
| D'où vient le soleil | Niveau 15 avec toit dessiné : la simulation de la pose, telle quelle. Sinon : la table PVGIS de la ville (inclinaison 20°), ou la valeur de la société si elle est saisie | Série PVGIS heure par heure au point du chantier |
| Inclinaison et orientation | Niveau 15 : celles de chaque pan dessiné. Sinon : 20° plein sud supposé | Celles de chaque pan dessiné |
| Pertes | Niveau 15 : celles de la simulation, **sans en rajouter**. Sinon : forfait de 7 % (20 % de pertes totales contre 14 % déjà comptés par PVGIS) | Saleté, écarts entre modules, dégradation initiale, câbles, qualité, indisponibilité (obligatoires) ; chaleur, angle d'incidence, rendement onduleur (seulement si la fiche ou les réglages les permettent) |
| Ombre | Niveau 15 : celle de la simulation. Sinon : facteur d'ombre saisi | Calculée sur les obstacles dessinés |
| Onduleur et écrêtage | Niveau 15 : l'onduleur de la simulation. Le moteur propose en premier celui de l'option « avec batterie », sauf si un onduleur est choisi à l'étape Électrique | L'onduleur choisi à l'étape Électrique ; à défaut, celui de l'option que porte le devis (depuis le lot 64) |
| Vieillissement | Aucun : production de la première année | Aucun : production de la première année |

## Mesure : de la conception à la simulation, une cause à la fois

Cas reconstruit : 7 panneaux de 710 Wc (4,97 kWc), Casablanca, météo PVGIS réelle
de 2020 (heure par heure), plein sud incliné à 15°, pertes obligatoires saisies
(saleté 2 %, écarts entre modules 1,5 %, dégradation initiale 1 %, câbles 1 % et 0,5 %,
qualité 0,5 %, indisponibilité 1 %). Chaque ligne ajoute une seule cause à la ligne
du dessus. Contrôle : le même calcul refait exactement le projet de référence déjà
enregistré (1 985,0 kWh/kWc).

| Étape | kWh/kWc | Écart avec la ligne du dessus |
|---|---|---|
| Soleil reçu par les panneaux, sans aucune perte | 2 196,7 | — |
| + pertes obligatoires seulement (résultat déjà « complet ») | 2 037,0 | −159,7 |
| + chaleur des panneaux (−6,9 %) | 1 895,8 | −141,2 |
| + rendement de l'onduleur (3 %) | 1 839,0 | −56,8 |
| + onduleur de 3 kW au lieu de 10 kW (écrêtage 9,3 %) | 1 668,3 | −170,7 |

Autres causes mesurées seules, à partir de la ligne « + chaleur » (1 895,8) :

| Variante | kWh/kWc | Écart |
|---|---|---|
| Onduleur de 5 kW au lieu de 10 kW | 1 895,8 | 0 (pas d'écrêtage) |
| Onduleur de 3,68 kW | 1 847,0 | −48,8 (écrêtage 2,6 %) |
| Onduleur de 3 kW | 1 692,6 | −203,2 (écrêtage 10,7 %) |
| Pan incliné à 20° au lieu de 15° | 1 928,3 | +32,5 |
| Pan tourné à l'est | 1 701,3 | −194,5 |
| Pan tourné à l'ouest | 1 708,9 | −186,9 |

Pour comparer, le chemin de la ville (sans pose) : table PVGIS de Casablanca à 20° =
1 690 kWh/kWc, × 0,93 de pertes forfaitaires = **1 572 kWh/kWc** (1 599 à 30°). La
valeur repère de la table des villes (1 651) donne 1 536. Ce chemin ne peut donc pas
donner 1 767 : sur 2366, ce chiffre vient de la simulation de la pose.

Lecture : il suffit d'une pose plein sud où la chaleur des panneaux n'est pas comptée
(fiche module sans coefficient de chaleur) ou d'un onduleur hybride assez grand pour ne
rien écrêter pour arriver au-dessus de 1 750. À l'inverse, un pan est ou ouest, une
ombre, ou un onduleur réseau de 3 kW ramènent vers 1 400–1 700.

## Le « 2 278 kWh/kWc » de la maquette

Ce chiffre ne vient pas de la physique : la maquette des tests utilise une météo
fabriquée (900 W/m² à 13 h, le même jour répété toute l'année), soit 2 277,6 kWh/m²
par an. Sans pertes saisies, la simulation rend exactement ce soleil-là. Refaite ici
sur 8,52 kWc avec les pertes obligatoires : 2 280,7 avant pertes ; 2 114,9 avec un
onduleur de 10 kW ; 1 910,5 avec 5 kW ; 1 391,8 avec 3 kW (écrêtage de 34 %). La
maquette montre bien l'effet de l'écrêtage, mais ses valeurs absolues ne disent rien
d'un vrai toit.

## Ce que voit le client

- **Devis PDF (/proposal)** : la production annuelle, la production par mois et les
  économies viennent du bloc d'étude horaire du devis. Quand la pose est à jour, ce
  bloc part de la simulation de la pose (même chiffre que la conception). Un devis déjà
  envoyé garde la base figée au moment de l'envoi. Une production saisie à la main par
  un humain reste prioritaire. Si le bloc horaire manque, c'est le chemin de la ville
  (productible × kWc × pertes forfaitaires).
- **Page publique du devis** : la même production annuelle que le PDF, répartie sur
  les mois selon le profil d'ensoleillement du Maroc. Aucune autre source.
- **« Montrer au client » (fiche de conception)** : la production de la conception,
  c'est-à-dire la production de la pose de la simulation (P50), avec une phrase quand
  des panneaux posés ne sont pas raccordés.

Donc, sur 2366, si la pose est à jour et que le devis a été (re)généré après elle, le
client voit le même 8 783 kWh partout.

## Ce qu'il reste à prouver sur 2366

Rien n'a été lu sur la machine de production. À lire là-bas, en lecture seule :

1. Calepinage 2366, `resultat.production.total` : `kwc`, `p50_kwh`, `complete`. Vérifier
   que `p50_kwh / kwc` donne bien 1 767.
2. La cascade de pertes du même résultat : pour chaque étape, appliquée ou omise, et sa
   valeur. Regarder surtout `thermique`, `iam`, `onduleur` et `ecretage`.
3. Le matériel simulé (`entree_electrique` : `module_produit`, `onduleur_produit`) et
   la puissance AC de cet onduleur, comparés aux lignes de l'option du devis.
4. La fiche du module : coefficient de chaleur (`uc_w_m2k` ou `noct_c`) renseigné ou non.
5. La conception du lead (`ConceptionLead.valeurs`, option retenue et option du devis) :
   `production_annuelle.source` doit valoir `pose`.
6. Le devis lié : `etude_horaire.base_production.source` (et `base_production_envoi`
   s'il a été envoyé) doit valoir `calepinage_enregistre`.

Si l'étape chaleur est omise, ou si l'onduleur simulé est l'hybride sans écrêtage alors
que le devis porte un petit onduleur réseau, l'écart est expliqué.

## Ce qui n'a pas été mesuré

- Aucun obstacle ni aucune ombre dans le cas reconstruit.
- Le chemin complet en base de données (conception à deux options puis devis) n'a pas
  été rejoué ; seul le calcul de la simulation l'a été, avec la vraie météo enregistrée.
- L'angle d'incidence (étape `iam`) n'a pas été activé dans les mesures.

## Annexe : références du code

- Conception, base de production posée : `backend/django_core/apps/ventes/conception/moteur.py::pose_reelle`, `::_base_de_la_pose`, `::_materiel_des_lignes` (onduleur de l'option « avec » en premier), `::_base_du_plan`.
- Lecture ou lancement de la simulation : `apps/ventes/conception/porte_calepinage.py::productible_de_la_pose`, `apps/calepinage/services/pose_pour_moteur.py::simuler_pose` (matériel du moteur imposé seulement pour les rôles non choisis à l'étape Électrique).
- Simulation : `apps/calepinage/services/simulation.py::simuler_calepinage` ; étapes `apps/calepinage/services/etapes/thermique.py` (omise sans `uc_w_m2k` ni `noct_c` ni réglage société), `apps/calepinage/services/etapes/iam.py`.
- Complétude : `apps/calepinage/services/chaine_pertes.py::SOCLE_PHYSIQUE`, `::completude_de_la_chaine`.
- Contrat servi : `apps/calepinage/selectors_devis.py::contrat_depuis_servi` (`kwh_kwc_annuel = p50 / kwc`), `::productible_pose_du_calepinage`.
- Matériel de l'étape Électrique : `apps/calepinage/services/equipements.py::materiel_de_la_conception`, `::option_que_le_devis_porte`.
- Base horaire : `apps/ventes/horaire/productible_pose.py::base_depuis_servi`, `::diagnostic_base_de_production` ; `apps/ventes/horaire/base.py::serie_de_base_production` (pertes incluses : remplace la série de la ville, sans nouveau forfait) ; `apps/ventes/etude_horaire.py::jours_types_annee`.
- Chemin ville : `apps/parametres/pvgis_profils.py::productible_mensuel` ; `apps/ventes/quote_engine/productible.py::PRODUCTIBLE_PAR_VILLE`, `::productible_for_city` ; `apps/ventes/quote_engine/pricing.py::PRODUCTION_DERATE` (0,9302).
- Conception lue : `apps/ventes/conception/valeurs.py::_bilan`, `::_source_de_la_production` ; `apps/ventes/selectors_conception.py::_production_de_la_pose`, `::_phrase_production_comptee`.
- Devis PDF : `apps/ventes/quote_engine/pricing.py::_lire_etude_horaire` (`production_annuelle = _h["prod_kwh"]`), `apps/ventes/quote_engine/etude_chiffrage.py` (saisie humaine prioritaire, AMOT15), `apps/ventes/quote_engine/builder.py` (`"prod_kwh"`).
- Page publique : `apps/ventes/public/payload_economie.py::_monthly_production`.
- Harnais de mesure réutilisés (lecture seule) : `apps/calepinage/tests/test_golden_trois_projets.py` (météo PVGIS 2020 Casablanca enregistrée), `apps/calepinage/tests/test_calx5_simulation.py`, `apps/calepinage/tests/test_acal_completude_simulation.py::SOCLE_SAISI`.
