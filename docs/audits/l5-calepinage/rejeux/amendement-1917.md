# Amendement ACAL1917 — rejeu 18, simulation sur plusieurs années

Constat du rejeu 18 (calepinage 2012, fenêtre météo de plusieurs années) : à l'étape Panneaux,
« Couvrir la facture » dit ≈ 46 % de la consommation, « Le plus de panneaux » dit « Part de la
consommation non calculée. La simulation porte sur plusieurs années… ». ACAL1917 demande panneaux,
kWc et % sur les deux cartes.

Question posée : la part de « Le plus de panneaux » peut-elle sortir du MÊME chemin que les 46 %
(même fonction, même série, autre nombre de panneaux) ? **Réponse : non. Aucun code n'est changé.**

## D'où viennent les 46 %

- `backend/django_core/apps/calepinage/services/cible_couverture.py::couverture_a_la_taille` →
  `_couverture_du_socle` → `lire_socle` refuse la série rangée parce que `serie_horaire.tronquee`
  est vrai (`MOTIF_SERIE_AU_JOUR`) → `_part_servie_a_la_pose`.
- `_part_servie_a_la_pose` ne CALCULE rien : à la taille posée (écart < `_ECART_KWC`, 0,005 kWc,
  `services/etapes/autoconsommation.py`), il LIT `taux_couverture` du bloc `autoconsommation`
  rangé (ou le relit sur ses énergies quand `taux_source` vaut la conception).
- Ce taux a été calculé UNE fois, pendant la simulation, par
  `services/etapes/autoconsommation.py::bloc_autoconsommation` → `autoconsommation.bilan_autoconsommation`
  sur la série horaire COMPLÈTE de la fenêtre (toutes les années, pas une année type), à la seule
  puissance posée.
- Ce n'est donc pas une année type : il n'existe aucune année type dans le chemin pluriannuel.

## Pourquoi « Le plus de panneaux » est omise

- Même fonction, taille différente de la pose ⇒ `_part_servie_a_la_pose` rend
  `MOTIF_SERIE_AU_JOUR_AUTRE_TAILLE` (`etat: 'omis'`). Posé par le commit a5c6a3ab89
  (« R101-PART — fenêtre de plusieurs années : la part de la taille posée est lue, les autres
  tailles disent quoi faire ») ; test qui l'épingle :
  `backend/django_core/apps/calepinage/tests/test_conso_couv_auto.py::CibleDeCouvertureTest::test_r101_part_serie_au_jour_la_part_de_la_pose_est_lue_sans_recalcul`
  (joué vert dans cette session). Écran : `frontend/src/features/calepinage/atelier/coque/etapes/panneaux/sources.js::partServie`
  préfixe « Part de la consommation non calculée. » ; épinglé par
  `frontend/src/features/calepinage/atelier/coque/etapes/EtapeSchema.test.jsx` (« omise, chaque carte
  dit le motif servi en clair, sans aucun chiffre de part »).
- Le seul calcul qui sait chiffrer une AUTRE taille est `cible_couverture.py::_couverture_pct`
  (bilan horaire, production × kWc visés ÷ kWc posés). Il lui faut la série horaire. Or la série
  rangée d'une fenêtre de plusieurs années est agrégée au jour :
  `services/chaine_pertes.py::_bloc_serie_horaire` (borne `JOURS_MAX_SERIE_PERSISTEE` = 366 jours,
  puis `_agreger_au_jour`, `MOTIF_SERIE_AGREGEE`), écrit par `services/simulation.py`
  (`blocs['serie_horaire'] = bloc_serie_horaire(serie_site)`). Les heures sont perdues après la
  simulation : un bilan horaire ne peut plus être refait à une autre taille.
- Chiffrer la carte sur la série au jour, ou prendre les 46 % au prorata, serait un second calcul
  concurrent ou un chiffre non tracé (règle « un seul chiffre par valeur ») : exclu.
- Aucune décision de `docs/audits/decisions.yml` ne tranche ce cas (pas d'entrée R101, ni sur la
  série rangée agrégée au jour).

## Ce qu'il faudrait construire (au choix, décision du fondateur)

1. **Pendant la simulation**, dans `services/etapes/autoconsommation.py::bloc_autoconsommation`,
   appeler le MÊME `bilan_autoconsommation` (via `cible_couverture._couverture_pct`) sur la série
   horaire encore en mémoire aux kWc des cartes de l'étape Panneaux (« Le plus de panneaux »,
   « Couvrir la facture »), et ranger `{kwc: taux}` dans le bloc ; `_part_servie_a_la_pose`
   devient une lecture à la taille demandée. Limite : seules les tailles connues au moment de la
   simulation sont servies (une carte qui change après ⇒ simulation périmée, déjà dite). Clé
   ajoutée au contrat du bloc `autoconsommation` (contrat d'abord, lecteur à l'écran au même commit).
2. **Ranger une année horaire** (l'année retenue, comme `pvgis_serie.py::_bloc_serie`) à côté de la
   série au jour, pour que `lire_socle` relise le bilan horaire : mais la part serait alors celle
   d'UNE année, pas de la fenêtre, et différerait des 46 % de la pose (deux chiffres pour la même
   valeur) — à éviter sans décision.
3. **Ne rien changer** : la carte garde la phrase actuelle (passer la fenêtre météo à une année puis
   relancer) ; ACAL1917 est close pour les simulations d'une année et le cas pluriannuel est sorti
   de son « fini quand ».

Recommandation : option 1 (un seul moteur, une seule fenêtre, aucune série de plus à ranger).
Fichiers touchés : `services/etapes/autoconsommation.py`, `services/cible_couverture.py`, le contrat
du bloc `autoconsommation`, `tests/test_conso_couv_auto.py` ; côté écran, aucun changement
(`partServie` lit déjà `{ etat: 'servi' }`), le cas de `EtapeSchema.test.jsx` reste valable pour les
autres motifs.
