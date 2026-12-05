# Vérification des preuves P27 et P28 (lot 13, relecture b)

Relecture en lecture seule, le 05/12/2026. La pile servait 2a28c75b2. Le code est lu à la tête de `dev-lot13` (65985bfe2). 2a28c75b2 est bien un ancêtre de la tête (`git merge-base --is-ancestor`).
Sources : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P27.md` et `preuves-P28.md` (copie de travail non validée), captures et scripts sous `C:/dev/taqinor-pile-revue/tmp/preuves/P27/` et `/P28/`. J'ai ouvert dr_reel.png, dr_maq.png, tab_reel.png, tab_maq.png, s336_cli.png, cli_maq.png, cli_reel.png, dr_meas.json, dr.json et f.json.

## 1. Tâches PROUVEE et PERIMEE : verdicts

Règle commune aux tâches de maquette 1826, 1835 et 1838 (ligne du plan, partie « Preuve en direct ») : il faut une « planche à trois colonnes v1 | v2 | réel » (v2 | réel pour 1838), « même état, mesures des deux côtés, verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT d'un relecteur NEUF ; sans ce verdict la tâche reste « code livré, preuve en direct due » ». L'étiquette BLOCKED le redit : « planches jugées par un relecteur neuf ». P28 ne donne aucun de ces mots. « PROUVEE (écarts listés) » n'est pas un verdict de fidélité. Le relecteur n'a pas fait de planche : il a pris deux captures séparées. La seconde porte de sortie du « fini quand » (« chaque écart restant listé avec sa correction chiffrée ») ne lève pas l'exigence du verdict, que la partie Preuve impose.

Copies à la place des objets du plan (2004, B2 et 1952 donnent 404 sur la pile) : le Given décrit un ÉTAT (30 panneaux, simulé, 2 panneaux ombrés…). Une copie qui reproduit cet état est donc recevable. Ici, ce n'est pas le cas. La copie 336 est posée sur un lead dont la conception fait 4,29 kWc, alors que la pose en fait 21,45 (note de P28 dans « Autres observations »). Les cartes de recommandation et la production client sont donc vides (« calcul en cours », « Production : calculée à la mise à jour de la conception »). Les clauses qui dépendent de la production ou de la recommandation ne sont pas dans le « même état » que la maquette. Pour 1826, 1344 et 1908 (page de réglages de la société), aucune copie n'entre en jeu.

### ACAL1826 : Démarrage rapide v2 : NON COCHABLE
| clause | tient ? | preuve |
|---|---|---|
| Planche v1 \| v2 \| réel à la taille native | non | deux captures séparées, dr_reel.png et dr_maq.png, sans colonne v1 |
| Même état des deux côtés | non | le réel est à l'état « profil appliqué » (aucune case cochée, « Posée par le profil (retirable) », bouton désactivé « Aucun réglage à remplir »). La maquette est à l'état « Vide » (6 cases cochées, « Remplir les 6 réglages vides »). Le Given demande le profil appliqué, il faut donc dire cet écart d'état et le chiffrer |
| (1) carte du tableau 1408 × 579, rayon 22, ombre | presque | dr_meas.json : réel `SECTION … 16 209 1408 581 22px ombre`, maquette `16 211 1408 579 22px ombre` (+2 px) |
| (2) pied 1408 × 76, rayon 20, ombre | oui | `16 808 1408 76 20px ombre` des deux côtés |
| (3) valeurs en 18/700, pastille dorée de 7 px | non mesuré | aucune mesure de taille de texte des valeurs ni de la pastille dans dr_meas.json |
| (4) pilule de légende | presque | 210 × 34 contre 210 × 36 |
| (5) bouton 264 × 52, rayon 14, graisse 700, ombre dorée | non | réel 235 × 52 sans ombre (bouton désactivé). L'écart est imputé à l'état, sans correction chiffrée |
| (6) bandeau flottant 1408 × 56, rayon 16 | oui | `NAV … 16 16 1408 56 16px ombre` = `HEADER … 16 16 1408 56 16px ombre` |
| (7) fond papier | non mesuré | aucune couleur relevée |
| Nombre de commandes | non mesuré | — |
| Donnée non servie jamais fabriquée | oui | la ligne « Poussière » sert 3 % avec la source « valeur de départ SUPPOSÉE » (D-ACAL-82) |
| Verdict d'un relecteur neuf | absent | — |

Deux écarts que le relecteur n'a pas listés, visibles sur dr_reel.png :
- dans la colonne Source, le lien « ouvrir » des lignes « valeur de départ SUPPOSÉE » est décalé à droite (x ≈ 1042 contre 939 pour les lignes PVsyst) ;
- dr_meas.json relève une enveloppe `DIV.rounded-xl … 16 88 1408 796 14px ombre` sans équivalent dans la maquette. Est-elle visible ? À vérifier.

Geste à rejouer : à la tête, lancer `frontend/e2e/calepinage-maquettes.spec.js` (planche v1 | v2 | réel) sur `/calepinage/reglages/demarrage-rapide` à 1440 × 900. Mesurer aussi la taille et la graisse des valeurs, la pastille, la couleur du fond et le nombre de commandes. Chiffrer l'écart d'état (bouton désactivé). Puis faire rendre le verdict par un relecteur neuf.

### ACAL1344 : Démarrage rapide sans défilement de page : COCHABLE
| clause | tient ? | preuve |
|---|---|---|
| `scrollingElement.scrollHeight` ≤ 900 | oui | dr.json `sh 900, ch 900` ; dr_meas.json `bodyH 900, docH 900` |
| `scrollTop` maximal = 0 | oui | il découle de sh = ch. Le « relu 0 » de c.mjs n'a été écrit que dans la console, dans aucun fichier |
| Pied collé en bas | oui | pied à y 808, hauteur 76, bas à 884, comme la maquette |
| Le tableau défile dans sa carte | oui | `relative overflow-auto … 1184/581`, seul élément qui défile |
| Capture posée à côté de la maquette | réserve mineure | elle est posée à côté de la v2 (`maquettes-v2/`) et non de la v1 citée, que la v2 remplace (ACAL1826) |

Code à la tête : `git diff 2a28c75b2 HEAD -- …/reglages/DemarrageRapide.jsx` n'ajoute que le rappel `onLecture` (ACAL1737), sans aucune classe de hauteur. La preuve vaut donc pour la tête.

### ACAL1908 : `.layout-content` à 0 : PÉRIMÉE confirmée (à clore et renvoyer à ACAL1344)
`frontend/src/features/calepinage/module.config.jsx:216` déclare la route `…/demarrage-rapide` avec `plein: true` (ACAL1826). dr.json donne `lcsh: null` : l'élément nommé par la tâche n'existe plus. L'intention de la tâche (aucun défilement de page) est tenue par la mesure d'ACAL1344.

### ACAL1835 : Tablette, étape Panneaux : NON COCHABLE
| clause | tient ? | preuve |
|---|---|---|
| Planche v1 \| v2 \| réel, verdict d'un relecteur neuf | absents | tab_reel.png et tab_maq.png séparées |
| Given 2004 (30 panneaux), même état | partiel | 336 a bien 30 panneaux, mais la conception du lead diffère : les cartes sont vides et il n'y a pas de chiffre de production |
| (1) panneau à droite de 384 px, carte sur toute la hauteur | vu, non mesuré | le panneau est visible à droite sur tab_reel.png, sans boîte relevée |
| (2) bandeau 16,16 1148 × 60, rayon 18 | non mesuré | un bandeau jaune « Site non localisé » est en plus (+68 px) |
| (3) rail flottant, tuile active bleu nuit | vu | — |
| (4) cartes chiffrées 340 × 78 | non tenu | « Couvrir la facture : calcul en cours », « Le plus de panneaux » vide (effet du montage) |
| (5) barre du soleil et légende en bas | vu | — |
| (6) bouton de pied 340 × 52, rayon 14, 15/700 | vu, non mesuré | — |
| K6 : contrôles visibles ≤ 19 | non tenu ou non mesuré | f.json `tab.n: 39`. Le compte de f.mjs porte sur toute la page (`button,a,input,select,[role=button]` de boîte non nulle) et diffère de `frontend/e2e/calepinage-mesures-ecran.spec.js`. Le relecteur n'a pas confronté ce chiffre au plafond de 19 |
| Cibles ≥ 44 px, pas de défilement horizontal | oui | `small 0`, `sw 1180` |

À la tête, `56-coque-responsive.css` a changé depuis 2a28c75b2 (ACAL1272 tablette, ACAL1807, ACAL1808). Geste : rejouer à la tête dans WebKit 1180 × 820 tactile, avec un calepinage de 30 panneaux dont la conception du lead a la taille de la pose. Faire la planche, mesurer les écarts 1 à 6 et compter les contrôles avec la méthode de la spec. Puis faire rendre le verdict par un relecteur neuf.

### ACAL1838 : Montrer au client sur grand écran : NON COCHABLE
| clause | tient ? | preuve |
|---|---|---|
| Planche v2 \| réel, verdict d'un relecteur neuf | absents | s336_cli.png et cli_maq.png séparées |
| (1) puce projet 212 × 66, rayon 16 | position seule | non mesurée ; la puce réelle est plus large (nom plus long) |
| (2) conseil « Glissez pour tourner autour » | oui | présent sur s336_cli.png ; la trace ne le cite pas |
| (3) « Retour à l'atelier » et « Envoyer le lien » doré | partiel | « Envoyer le lien » est pâle et désactivé, avec une bulle de consigne ajoutée ; l'écart est listé sans correction |
| (4) carte héros 372 × 382 : « Votre toit produirait », chiffre de 72 px, « kWh par an », pilule « Estimation », mention du devis | non tenu | largeur 372 identique, mais carte ≈ 155 px de haut, sans chiffre ni pilule ni mention (effet du montage, voir constat 7) |
| (5) barre du soleil 1384 × 76 : curseur de 6 h à 21 h, « 21 juin · 12 h » | écart non listé | le réel va de 6 h à 18 h et dit « 20 juin · 12 h » (s336_cli.png contre cli_maq.png) |
| (6) aucun prix | oui | aucun « MAD/DH/dirham » dans le texte |

Geste : rejouer à la tête avec un calepinage simulé dont la conception du lead a la taille de la pose, à 1440 × 900 à la souris. Faire la planche v2 | réel, mesurer les écarts 1 à 5 (dont le curseur à 21 h) et faire rendre le verdict par un relecteur neuf.

## 2. Constats confirmés contre la tête de `dev-lot13`

1. **ACAL756 : « Écart avec PVGIS | non calculée » sans motif : CONFIRMÉ, non couvert.**
   - Où : `backend/django_core/apps/calepinage/services/rapport/synthese.py::_ecart`.
   - Cause : la fonction lit `validation.get('avertissement')`, alors que `services/validation.py::_bloc_vide` range la cause sous `motif` (et laisse `avertissement` à `None`).
   - Correction : `_valeur(None, validation.get('motif') or validation.get('avertissement'))`, avec un cas dans `test_calx297_rapport_etude.py`.
   - Couverture : ACAL1654 (ffaaa5bf8 et 8f18c73a8, lot 13) a rendu le motif juste dans le bloc, mais aucun lecteur n'a été changé (`git log 2a28c75b2..HEAD -- …/rapport/synthese.py` : vide).
2. **« Cette étude : non calculé — lancez la simulation » sur une simulation à jour : CONFIRMÉ, non couvert.**
   - Où : `services/rapport/validation.py::_ligne_etude`.
   - Cause : la fonction imprime la constante `NON_CALCULE` dès que `ecart_pct` est `None` et ignore `bloc['motif']`.
   - Correction : imprimer `bloc.get('motif')` quand il existe, la constante seulement sans bloc.
   - Couverture : c'est le même jumeau que le constat 1, laissé de côté par ACAL1654.
3. **Synthèse en anglais partiellement en français : CONFIRMÉ, avec un défaut de chiffre.**
   - Où : `synthese.py::html_de_section`.
   - Cause : les 12 libellés, « non calculée » et « aucun contrôle non conforme » sont écrits en dur en français. `nombre_tel_que_servi` est appelé sans `langue`.
   - Conséquence : l'aperçu anglais (ap289en.txt, l. 29 à 31) imprime « 10,725 kWc » et « (5,0 kW) ». Un lecteur anglais lit dix mille kWc, alors que les autres sections suivent la langue (« 23,806.364 »).
   - Correction : une table fr/en des libellés, choisie par `contexte['langue']`, et `langue` passée à `nombre_tel_que_servi`.
   - Couverture : aucun commit.
4. **Séries : « Les trois fichiers » pour 4 cartes : CONFIRMÉ.**
   - Où : `frontend/src/features/calepinage/atelier/PanneauSeries.jsx`, ligne 181, alors que `EXPORTS` compte 4 entrées (horaire, mensuel, ombrage, ombrage_modules).
   - Cause : l'intro n'a pas été réalignée quand ACAL754 a ajouté le quatrième export.
   - Correction : « Les fichiers sont produits… ».
   - Couverture : aucune.
5. **Libellé du module tronqué dans l'unifilaire : CONFIRMÉ.**
   - Où : `backend/django_core/core/electrique/schema.py::_tronquer`, appelée sur `bloc.titre` avec `_CARACTERES_TITRE = 22` (l. 79 et 715).
   - Cause : « Panneau Canadien Solar 715W » fait 27 caractères ; il est coupé à 21 caractères suivis de « … ».
   - Correction : passer le titre sur deux lignes, coupé au mot, comme `_lignes_sous_titre` (code partagé de `core` : les goldens SLD sont à régénérer).
   - Couverture : aucune (`git log 2a28c75b2..HEAD -- core/electrique/schema.py` : vide).
6. **Vue client : « calcul en c » coupé : CONFIRMÉ, NON couvert à la tête.**
   - Où : `client/vueClient.helpers.js::tuilesClient` pousse `valeur: 'calcul en cours'`, que `client/partiesClient.jsx::Chiffre` rend dans `.cal-client-marine-valeur` (`frontend/src/styles/calepinage/58-telephone.css:626`, `white-space: nowrap`, 2,5rem au bureau d'après la l. 682).
   - Cause : ce texte non numérique, dans une colonne `minmax(0,1fr)` d'une grille de 2, déborde du bord droit de la carte.
   - Correction : une classe de valeur texte (`white-space: normal`, taille réduite) quand la valeur n'est pas un nombre.
   - Couverture : aucun commit depuis 2a28c75b2 sur `client/` ni sur `58-telephone.css`, et aucun commit de cette sorte sur une autre branche depuis le 04/12 (`git log --all --since=2026-12-04` : vide). Je n'ai pas trouvé la correction annoncée « calcul en cours de la vue client ».
7. **Vue client sans « kWh par an » ni « Estimation » : comportement voulu, mais différent de l'atelier ; à arbitrer.**
   - Où : `tuilesClient` lit la production de la seule conception du lead (`chiffrage.production_annuelle_kwh`, ACAL2023, D-ACAL-97). Si la taille diffère (4,29 contre 21,45 kWc, dû à la copie), la carte affiche `PRODUCTION_A_LA_MISE_A_JOUR`. La simulation de la pose (`resultat.production.total`) n'est jamais lue, alors que l'atelier, onglet Résultats, affiche « Production simulée de la pose ».
   - Correction : ce n'est pas une petite correction, cela relève d'ADEV149 et de D-ACAL-86. Pour ACAL1838, rejouer avec une conception de la même taille que la pose.
8. **PDF du rapport en plus de 5 minutes : causes probables, d'après le code seulement (non mesuré).** La chaîne d'appel est `rapport/__init__.py::rendre_rapport` → `html_du_rapport` → `mise_en_page.py::html_de_rapport_pagine` → `_pages_attendues`. Le temps part ici :
   - pour compter les pages, chaque section est rendue SEULE en PDF par WeasyPrint (`_rendu_autonome` → `render_pdf`), plus la garde et le sommaire. Cela fait environ N + 2 rendus, avec 17 sections dans `rapport_etude.json`. Chaque HTML de section est aussi produit deux fois ;
   - viennent ensuite le rendu complet, le rendu du schéma (`bloc_schema_unifilaire`), la jonction des fiches, puis un second rendu complet dans `_total_apres_jonction`. À cela s'ajoutent `resultat_calepinage` et `schema_du_calepinage`, recalculés.
   - L'aperçu HTML passe aussi par la pagination (`MISES_EN_PAGE['rapport_etude'] = html_du_rapport`, avec `paginer=True` par défaut), ce qui colle avec les 2 minutes de l'aperçu contre 326 s pour le PDF.
   - Plus petite correction : compter les pages sur UN seul rendu du document entier (les pages de WeasyPrint et l'ancre de chaque `section[data-section]`), puis réutiliser ce rendu pour le PDF.

## 3. Tâches NON-JOUEE : montage minimal
| tâche | montage minimal | écriture au catalogue ou aux réglages de la société ? |
|---|---|---|
| ACAL1702 | à la tête (33be1b8ee change les mots de la carte), sur sa copie 325 : « Relancer » depuis Résultats, puis Documents, télécharger le PDF et lire la page 3 contre l'écran | non |
| ACAL1910 | sur sa copie, choisir pour le pan un AUTRE module déjà au stock (lecture), différent du module par défaut, simuler, puis lire Pertes et l'unifilaire | non, s'il existe au stock deux modules |
| ACAL2037 | un résultat incomplet (`socle_manquant` non vide) : il faut une fiche de module privée d'une donnée du socle | OUI (catalogue) |
| ACAL751 | un résultat sans `limites_connues` : le moteur les sert toujours, impossible à monter en direct ; la clause 2 relève du test | non (impossible à monter) |
| ACAL760 | simuler 325, qui a déjà sa série déposée (`meteo.transposition` servi), et lire la section Site. Le cas « non nommé » a été réécrit par ACAL1636 (« Calculée par PVGIS ») | non |
| ACAL832 | un lead neuf sans consommation, y dupliquer un calepinage, simuler, vérifier que la section est omise | non |
| ACAL754 | ouvrir l'atelier de 263 (accès par module servi) et comparer 3 lignes du CSV à la carte d'accès solaire | non |
| ACAL764 | déposer sur sa copie un fichier sans journée exploitable (décalage incalculable) et lire « non calculé — motif » | non |
| ACAL1829 | sur sa copie, dessiner un obstacle avec sa hauteur qui ombre 2 panneaux, sur un lead dont la conception a la taille de la pose | seulement si le seuil `seuil_acces_retrait` de la société est vide (réglages) |
| ACAL1830 | 11 panneaux, puis désigner un onduleur de 10 kW déjà au catalogue (lecture) et raccorder en 2 chaînes | seulement si aucun onduleur de 10 kW n'existe au stock (catalogue) |
| ACAL1833 | un résultat simulé incomplet, même montage qu'ACAL2037 | OUI (catalogue ou réglages) |
| ACAL1840 | même montage qu'ACAL1833, puis ouvrir la vue client | OUI (catalogue ou réglages) |

## Ce que je n'ai pas couvert
Aucun rejeu sur la pile ni aucun test lancé. Le temps du PDF n'est que lu dans le code. L'enveloppe `DIV.rounded-xl` d'ACAL1826 n'est pas vérifiée à l'écran. Les captures de P27 n'ont pas été rouvertes, à part les textes cités (ap289fr.txt, ap289en.txt, res289.txt, pdf289.log).
