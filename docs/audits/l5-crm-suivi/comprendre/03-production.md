# Comment le suivi sert vraiment — lecture de la production

Lue le 27/12/2026 en LECTURE SEULE (script `lecture_prod_suivi.py` de ce dossier : requêtes directes, transaction en lecture
seule, agrégats uniquement). Période : 28/09 → 27/12/2026, 90 jours. Les comptes sont nommés A, B, C, D par volume traité ;
A est la commerciale principale. Limite : un appel passé sans être noté dans l'ERP n'est pas vu.

## 1. Le volume
- 2 848 étapes dues en 90 jours : 2 313 faites, 484 retirées par le moteur, 43 encore ouvertes, 8 sautées par un humain.
- Par plan : après devis 1 215 · prise de contact 809 · générique 381 · réveil 441 · deuxième affaire 2.
- Par canal : appel 1 423 · WhatsApp 1 423 · e-mail 2. L'e-mail n'existe pas dans la pratique.
- A traite 2 089 des 2 313 étapes faites (90 %) ; B 183, C 40, D 3. 2 303 étapes sur 2 313 sont faites par le responsable
  de la fiche : personne ne traite la fiche d'un autre.
- 31 étapes par jour travaillé (médiane), jusqu'à 153 un même jour ; 69 jours actifs.

## 2. À l'heure ou non
- 2 035 étapes faites sur 2 313 (88 %) le sont le JOUR de leur échéance ; 97 le lendemain ; 64 avec 7 jours de retard ou plus.
- Écart médian entre l'heure prévue et le traitement : 0,6 heure.
- Reports : 112 étapes sur 2 848 (4 %) ont été reportées au moins une fois, 20 deux fois ou plus ; 83 portent une date
  convenue avec le client. Le report est donc rare et presque toujours un vrai rendez-vous.
- « Sauter » : 8 fois en 90 jours, toutes sur le plan après devis.

## 3. Heures et jours
- Traitement de 8 h à 17 h, pic à 11 h ; presque rien après 18 h (39 étapes sur 2 313), 9 le samedi, 0 le dimanche.
- Le lundi porte 795 étapes faites sur 2 313 (34 %) et 940 échéances sur 2 848 : le week-end s'accumule sur le lundi.
- 342 échéances sont posées à 18 h, heure à laquelle plus personne ne traite : elles glissent au lendemain.
- 664 enchaînements sur 2 215 (30 %) séparent deux étapes de moins d'une minute : une partie de la file est cochée en rafale.

## 4. Ce que donnent les étapes
- Appels faits : 675 non joints sur 1 143 (59 %), 179 joints, 117 refus, 64 à rappeler, 8 visites acceptées, 100 sans issue.
- WhatsApp faits : 998 sans réponse sur 1 169 (85 %), 77 réponses, 27 à rappeler, 17 refus.
- Fiches appelées : 215. Jointes au 1er appel 99, au 2e 25, au 3e 17, du 4e au 7e 15. Neuf fiches jointes sur dix le sont
  avant le 4e appel. 59 fiches n'ont jamais été jointes ; la plupart ont reçu 4 à 5 appels.
- Taux de joint par heure (joint ÷ appels) : 11 h 36 % · 16 h 32 % · 12 h 36 % · 9 h 25 % · 15 h 24 % · 13 h 26 %.
  Par jour : jeudi 39 %, vendredi 38 %, mercredi 31 %, mardi 27 %, lundi 25 %. Les rares appels de 20 h (11) joignent presque tous :
  ce sont des rappels convenus, pas une preuve que le soir marche.

## 5. Les trous
- **Fiches ouvertes sans aucune prochaine étape : 191 sur 358 (voir la correction en bas : le vrai trou récent est de 25).** 107 au nom de A, 82 sans responsable ; 114 au stade
  « Relance » ; âge médian 222 jours. C'est le plus grand écart avec la règle « toujours une prochaine action ».
- **Étapes échues : 49**, aucune chez A : 24 chez B, 16 chez D, 5 sans responsable, 4 chez C ; âge médian 13 jours.
- **Jamais appelées : 58 des 273 fiches arrivées**, dont 31 chez B, 16 chez A, 10 chez D.
- **Arrivées hors des heures** : 103 en semaine de 9 h à 18 h, 101 en semaine hors de ces heures, 69 le week-end. Premier
  geste : médiane 0,5 h en heures ouvrées, 10,9 h hors heures, 34,2 h le week-end (1 fiche sur 63 touchée dans l'heure).

## 6. Les appareils
- Ordinateur : 2 071 « Fait », 971 ouvertures de WhatsApp, 49 reports. Téléphone : 362 « Fait », 321 WhatsApp, 9 reports.
- Le numéro n'a été composé depuis l'ERP que 23 fois en 90 jours pour 1 143 appels faits : il est composé ailleurs
  (son téléphone), l'ERP sert à noter l'issue.
  **Correction du 27/12 (trouvée par la lane Z7)** : ce compteur (`cadence_views.py::appel_compose`) compte le geste
  de composition du numéro, PAS l'ouverture du script d'appel. Aucun compteur de l'ouverture du script n'a été lu :
  on ne sait donc pas combien de fois le script est ouvert.

## Ce que cela dit pour la suite
1. La file du jour est faite, à l'heure, par la personne principale : le mécanisme de base marche et ne doit pas être cassé.
2. Les défauts ne sont pas « elle ne fait pas » mais : les fiches qui tombent hors de tout plan (191), les fiches des autres
   comptes (49 échues, 31 jamais appelées chez B), le week-end et les soirs, le lundi surchargé, les échéances à 18 h.
3. Le coche en rafale (30 % sous une minute) et les 100 appels sans issue disent qu'une partie des étapes est fermée sans
   avoir été vraiment jouée : à regarder à l'écran avant de conclure.
4. L'e-mail et « Sauter » ne servent presque pas ; le bouton « Appeler » non plus.

## Zoom du round 2 (27/12, `lecture_prod_suivi2.py`) — CORRECTION du point « 191 fiches sans prochaine étape »
Le chiffre brut est exact mais il surestime le trou :
- 107 des 191 portent « ne plus contacter » : ne pas avoir d'étape est alors NORMAL. Ce qui manque, c'est leur sortie du
  stade ouvert (elles restent comptées comme « en cours »).
- 83 viennent d'un import d'essai Odoo (`odoo_import_test`), sans responsable (82) : des restes, pas des clients suivis.
- 64 n'ont jamais eu d'étape ; 51 n'ont aucun geste humain.
- **Le vrai trou récent : 25 fiches de moins de 90 jours**, ouvertes, sans étape (11 au stade « Relance », 7 « Contacté »,
  6 « Nouveau », 1 « Devis envoyé ») ; pour 18 d'entre elles la dernière étape a été faite et aucune suite n'a été posée
  (9 fin du plan générique, 9 fin du plan après devis). C'est la fuite à fermer : un plan qui finit sans suite ni clôture.
- Dernier geste humain sur ces 191 fiches : médiane 47 jours ; 115 entre 30 et 90 jours.

Autres faits :
- Signés : 15 fiches au stade « Signé », dont 11 sans aucun appel ni étape (ventes entrées directement) ; les 4 suivies
  ont été jointes au 1er ou au 2e appel, entre 10 h et 15 h, avec 3 à 20 étapes faites. Trop peu pour une règle.
- 2 équipes commerciales déclarées, 0 objectif, 0 absence déclarée, 0 expérience de cadence : le cockpit d'équipe n'a rien
  à montrer côté objectifs, et la règle « absence excusée » ne joue jamais faute de saisie.
- Un à deux comptes actifs par semaine dans le suivi (quatre une seule semaine).
- Notes : 342 étapes faites sur 2 315 portent une note (15 %), longueur médiane 27 caractères ; 259 appels sur 1 144.
- WhatsApp : 1 292 ouvertures depuis l'ERP pour 1 169 messages faits : les messages sont bien ouverts depuis l'outil. Les
  enchaînements de moins d'une minute sont donc compatibles avec des envois en série, pas forcément des coches à vide.

## Zoom du round 5 (27/12, script `lecture_prod_suivi3.py`, lecture seule) : le délai change-t-il le résultat ?

238 fiches arrivées entre 90 et 14 jours avant la lecture (200 venues de la publicité Meta, 38 saisies), import
d'essai exclu. « Jointe » = un appel noté avec une issue de contact. « Devis ou plus » = étape devis envoyé, relance
ou signé au jour de la lecture.

| Arrivée | Fiches | Jointes au téléphone | Devis ou plus | Signées |
|---|---|---|---|---|
| Semaine, 9 h à 18 h | 93 | 57 (61 %) | 57 (61 %) | 3 |
| Semaine, hors heures | 82 | 46 (56 %) | 41 (50 %) | 0 |
| Week-end | 63 | 36 (57 %) | 29 (46 %) | 0 |

| Délai du premier geste humain | Fiches | Jointes au téléphone | Devis ou plus | Signées |
|---|---|---|---|---|
| Moins d'une heure | 57 | 36 (63 %) | 37 (64 %) | 2 |
| 1 à 4 h | 21 | 15 (71 %) | 11 (52 %) | 0 |
| 4 à 24 h | 77 | 50 (64 %) | 41 (53 %) | 0 |
| Plus de 24 h | 67 | 38 (56 %) | 33 (49 %) | 0 |
| Jamais de geste | 16 | 0 | 5 (31 %) | 1 |

Ce que cela dit, et ce que cela ne dit pas :
- Joindre le client dépend peu du délai : 63 % sous une heure, 56 % après 24 h.
- Arriver au devis baisse avec le délai (64 % sous une heure, 49 % après 24 h) et avec l'arrivée le week-end
  (46 % contre 61 % en semaine aux heures de travail). L'écart est de 15 points sur de petits nombres.
- Ce n'est PAS une preuve de cause : les fiches du soir et du week-end peuvent être différentes (moins décidées),
  et 3 signatures ne permettent aucune conclusion sur la vente.
- 40 des 63 fiches du week-end reçoivent leur premier geste après plus de 24 h ; 1 seule sous une heure.
- 5 fiches sans aucun geste humain sont pourtant à « devis ou plus », dont 1 signée : le travail s'est fait hors de
  la file.

**Non réconcilié** : avec ce filtre (fiches de moins de 90 jours, ouvertes, hors « ne plus contacter », hors import
d'essai), 2 fiches seulement sont sans prochaine étape, toutes deux nouvelles et sans aucune étape. La lecture
précédente en comptait 25. L'écart vient au moins en partie du filtre « ne plus contacter », absent du premier
comptage ; je n'ai pas vérifié le reste. Le chiffre de 25 ne doit donc pas fonder une exigence sans recomptage.

## « Numéro invalide » : pas comptable par l'issue (lecture du 27/12, lecture seule)

Les étapes d'appel faites en 90 jours n'ont que six issues enregistrées : non joint 675, joint 180, refus 117, sans
issue 100, rappel 64, visite acceptée 8. « Numéro invalide », « Répondeur », « Occupé » et « A bloqué » sont des
précisions rangées sous « non joint » (`suite_touche.py:387-395`) : l'issue enregistrée ne les distingue pas. Leur
nombre n'est donc pas connu par ce comptage ; je n'ai pas cherché où la précision est gardée. Les 675 « non joint »
mêlent un client qui ne décroche pas et un numéro mort.
