# Verdicts — paquet P3 (n = 3) et reprises ACAL970 / ACAL521

Vérificateur neuf, lecture seule. Code lu dans `/home/user/pile` sur `2909ce1b (origin/dev-lot25)`. Maquettes v2 (`docs/audits/l5-calepinage/maquettes-v2/`, D-ACAL-233). Chromium seul ; faux PVGIS (aucun chiffre de production jugé) ; pas de tuiles de carte ; polices du poste. La famille mesurée « Noto Sans Arabic » n'est jamais comptée comme écart, car c'est la 1re entrée de `--font-display`, sans effet en FR.

| ID | Verdict | Une phrase |
|---|---|---|
| ACAL1826 | SANS RÉSERVE | Carte, pied, pastille, bouton doré et bandeau sont aux mesures de la maquette (1408x581 contre 1408x579, r22, etc.). Les écarts restants (25 contrôles contre 20, 16 lignes contre 8, « Retirer le profil ») tiennent au contenu réel ou à une autre tâche. |
| ACAL1827 | NON COCHABLE | Carte de pente, boussole, « Confirmer » et « Je ne la connais pas » sont tenus. Les cotes du toit entier (D-ACAL-226) ne sont pas montrées, car le joueur a injecté les pans au lieu de passer par « Créer le toit ». « Obstacles · 2 » n'apparaît qu'après défilement. |
| ACAL1833 | NON COCHABLE | Le héros, « Ce qui est déjà sûr » et les pastilles des pertes sont tenus. La tuile Raccordement « Conforme » n'est pas atteinte, les clauses (2) et (6) sont sous la ligne de flottaison sans capture, et le bloc Indice de performance mesure 344 px contre 135. |
| ACAL1834 | NON COCHABLE | Les 3 colonnes, l'anneau et la carte choisie sont tenus. L'état de la maquette (9/10, 1 point) n'est pas atteint, et « Télécharger » en marine et la carte de note ne sont pas sur une capture. |
| ACAL1835 | POSTE | Le Given exige WebKit 1180x820 tactile. En Chromium : plus de tiroir, panneau de droite 344x644 r22. Le plafond de 19 contrôles n'est ni mesuré ni tenu (environ 29 contrôles comptés à l'écran). |
| ACAL1836 | POSTE | Le Given exige WebKit iPhone 13. En Chromium, chaque écart est tenu : carte du toit en haut, feuille r26, pente « 24° ✓ mesurée », « Terminer » 242x54, cotes « reprises du toit ». |
| ACAL1837 | POSTE | Le Given exige WebKit iPhone 13, et l'état « 3D prête » (conseil « Glissez un doigt ») n'est pas montré. L'attente, la carte marine 358x181 r22 et « Retour au relevé » sont tenus. |
| ACAL1838 | DÉFAUT | La barre du soleil est graduée de 6 h à 18 h, alors que la clause (5) demande « curseur 6 h-21 h ». |
| ACAL970 (reprise) | AVEC TEST NOMMÉ | Passe de NON COCHABLE à AVEC TEST NOMMÉ. Le « Par pan » simulé a ses colonnes distinctes et des « — » expliqués. La batterie déclarée est refusée honnêtement par l'onduleur ; son tableau est couvert par le test nommé. |
| ACAL521 (reprise) | POSTE | Reste POSTE. Les douze visées et le profil enregistré sont désormais tenus en Chromium émulé, mais la clause `browserName === 'webkit'` reste due au poste. |

Totaux P3 (8 tâches) : SANS RÉSERVE 1 · AVEC TEST NOMMÉ 0 · NON COCHABLE 3 · DÉFAUT 1 · POSTE 3.
Reprises : ACAL970 passe de NON COCHABLE à AVEC TEST NOMMÉ ; ACAL521 reste POSTE.

---

## ACAL1826 — SANS RÉSERVE (fidélité FIDÈLE)
- Captures `ACAL1826-ecran` et `ACAL1826-maquette`, toutes deux à 1440x900. Mesures dans `ACAL1826-mesures.json`.
- Carte : 1408x581 r22 à l'écran, 1408x579 dans la maquette, avec la même ombre.
- Pied : 1408x76 r20.
- Valeurs : corps 18/700.
- Point doré : 7 px, rgb(226,181,74).
- Pilule « valeur publiée, non mesurée » : 210x34, #fbf6e6 sur #efdfae.
- Bandeau : 1408x56 r16, avec le fil « Réglages / Calepinage / Démarrage rapide ».
- Fond papier : rgb(245,244,240). Pas de barre latérale de 240 px (`barreLateraleErp: []`).
- « Remplir les 16 réglages vides » : 269x52 r14, graisse 700, ombre dorée, flèche. La maquette mesure 278x52 ; l'écart vient du texte.
- Rien d'inventé : les valeurs supposées sont dites « valeur de départ SUPPOSÉE », sans point doré.
- Écarts non comptés :
  - 25 contrôles contre 20 et 16 lignes contre 8 : c'est le contenu réel.
  - Le 3e bouton « Retirer le profil » vient d'acal405, une autre tâche.
  - « ouvrir » passe à la ligne dans la colonne Source.
  - Le pied grandit à 112 px après un retrait.
  - La famille de police est celle du poste.

## ACAL1827 — NON COCHABLE
- Tenu :
  - Carte de pente 340x98 r14, #fbf6e6 sur #efdfae, avec la boussole à gauche (`ACAL1827-1`).
  - Pastille « À confirmer » 80x22.
  - « Confirmer » 166x44 #0c1335 et « Je ne la connais pas » 166x44 blanc, sur une rangée.
  - Champs de 44 px r10, avec « m » gris.
- Manque (clause de l'amendement D-ACAL-226) : les cotes du toit entier 12,4 × 8,6.
  - L'écran montre des champs vides et « Les cotes du toit entier ne sont pas connues. ».
  - Le code sert ces cotes seulement si les pans viennent de « Créer le toit » (`EtapeToit.helpers.js::lireCotes` l.96-113 ; `EtapeToit.jsx::Dimensions` l.53-98).
  - Le script `zze1-ACAL1827.spec.js` l.8-16 a injecté 2 zones par le document. C'est un état non atteint, pas un défaut.
- Écart vu : « Obstacles · 2 » (Cheminée 0,6 × 0,6 m · 1,2 m ; Autre 2,0 × 1,2 m · 0,9 m) n'est visible qu'après défilement (`ACAL1827-3`), alors que la maquette le montre d'emblée. La ligne « Pan sélectionné » ajoutée pousse le bloc vers le bas. À rejuger dans l'état « Créer le toit ».
- Non compté : la pastille « Imagerie satellite indisponible / Jeu de réglages » vient de la démo.
- Geste pour cocher : « Créer le toit » 12,4 × 8,6, « 2 pans », puis l'étape Toit à 1440x900. Il faut voir 12,4 / 8,6 dans les champs du toit entier, et « Obstacles · 2 » sans défiler.

## ACAL1833 — NON COCHABLE
- Tenu :
  - Héros 58 px « 4 674 » avec espace insécable, et la pilule Plafond.
  - 22 segments, et 4 pastilles de pertes manquantes.
  - Carte Plafond : 540x344 r22 (maquette 540x340).
  - « Ce qui est déjà sûr » : 540x297.
  - « Renseigner » : 108x44 r11 blanc bordé (maquette 114).
  - Ombres proches « à renseigner » : vu dans le texte relevé ; la tuile est coupée sur la capture.
- Tests nommés (vus par grep) : `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` l.1282 `ACAL1833 — tuile « Ombres proches » non servie ⇒ « à renseigner » …` et l.1311 `ACAL1833 — deux colonnes ; « Étapes du calcul » …`.
- Manque :
  - La tuile Raccordement « Conforme » est absente. Selon le code (`ResultatIncomplet.jsx::CeQuiEstSur` l.69-128), elle n'apparaît que si l'étape électrique est faite ; ici Électrique a 4 points à régler. C'est un état non atteint.
  - Clauses (2) (Années basses hachurées) et (6) (jauge, éclair et « Voir les valeurs → ») : sous la ligne de flottaison, sans capture. Seules les mesures existent (démarrage 708x96 r16 #fbf6e6 ; Voir les valeurs 177x52 r14).
  - Bloc Indice de performance : 540x344 contre 540x135 dans la maquette.
- Non compté :
  - Le compteur « 7 à renseigner » au lieu de « N réglages vides » est un choix du code (l.321-324) : 2 éléments viennent de la fiche du panneau, ce n'est pas un réglage de société.
  - Le bloc de 3 lignes au-dessus place le héros à y=235 (88 dans la maquette).
- Hors clause, signalé : « 4465 kWh par an » dans ce bloc n'a pas de séparateur de milliers.

## ACAL1834 — NON COCHABLE
- Tenu : 3 colonnes (contrôles 580, aperçu 320, liste 382).
  - Anneau « 13 contrôles bons sur 19 ».
  - Une seule carte `data-choisie=oui` (plan_pose), au contour marine.
  - Pictogrammes de téléchargement.
- Manque :
  - État de la maquette non atteint (9/10, 1 point).
    - La colonne des contrôles mesure 1009 contre 796.
    - Les cartes s'étirent à 174-191 px contre 146, et l'aperçu à 839 contre 626. Cause : `flex: 1 0 auto` dans `55-etape-documents.css` l.188.
  - « Télécharger » en marine et la carte de note (320x106 r16, mesurée seulement) ne sont pas sur une capture.
- Non compté :
  - Le bandeau MapTiler (+52 px) vient de la démo.
  - « Modèle de page de ce document » relève d'ACAL1726.

## ACAL1835 — POSTE
- Le Given exige WebKit 1180x820 tactile.
- Partie Chromium :
  - Plus de `data-tiroir` ni de poignée.
  - Panneau 344x644 r22 à x=820.
  - Barre haute 1148x60 r18.
  - Rail flottant avec la tuile active en marine.
  - Carte « Couvrir la facture » chiffrée.
  - « Le plus de panneaux » affiche « Ce chiffre se connaît dès que cette carte est choisie », ce qui est honnête.
  - « Raccorder les panneaux » 304x52.
- Test nommé vu : `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx` l.1659 `ACAL1835 — tablette (640 à 1 279 px) : plus de tiroir…`.
- K6 « ≤ 19 contrôles » n'est pas tenu en Chromium : j'en compte environ 29 sur la capture, hors bandeau, contre 22 dans la maquette au même compte. Aucune spec ne le mesure (grep dans `calepinage-mesures-ecran.spec.js` : 0).
- Geste au poste : iPad (Safari) à 1180x820, étape Panneaux.
  - Compter les contrôles visibles : 19 au plus.
  - Vérifier que la scène de carte se charge : elle restait sur « Chargement… » ici.

## ACAL1836 — POSTE
- Le Given exige WebKit iPhone 13.
- Vu en Chromium :
  - Carte du toit en haut, avec les étiquettes 12,4 m / 8,6 m.
  - Feuille r26 #f5f4f0 à y=230.
  - Barre photo en 3 segments.
  - En-tête 366x58 r18, blanc à .86.
  - Pente « 24° ✓ mesurée » et bouton Boussole.
  - « Terminer » 242x54 r15, graisse 700, ombre dorée.
  - Champs 12,4 / 8,6 avec « Reprises du toit dessiné… jamais mesurées ».
- Test nommé vu : `frontend/src/features/calepinage/releve/ReleveVisite.test.jsx` l.719.
- Geste au poste : iPhone 13 (Safari), relevé de visite d'un toit créé par « Créer le toit ». Vérifier la même mise en page et la saisie au doigt.

## ACAL1837 — POSTE
- Le Given exige WebKit iPhone 13.
- Vu en Chromium :
  - Attente : ciel, silhouette, « La vue 3D se prépare… ». Test nommé vu : `VueClient.test.jsx` l.844.
  - Carte marine 358x181 r22 (maquette 358x177), chiffre de 46 px.
  - Puce projet 220x54 r16 avec maison.
  - « Retour au relevé » avec chevron (`ACAL1837-4`).
  - « Envoyer le lien » 183x54, désactivé (aucun devis lié, explication visible) : d'où l'absence d'ombre dorée.
- Non montré : le conseil « Glissez un doigt pour tourner autour ». Il n'apparaît que si la 3D est prête (`HabillageClient.jsx` l.180-195).
- Non compté : « Simulation à jour », « kWh la première année » et « de votre consommation » suivent D-ACAL-88 et le lot 23 (`vueClient.helpers.js` l.131-209).
- Geste au poste : iPhone 13 (Safari) avec un devis lié. Attendre la 3D. Il faut voir le conseil de glisser et « Envoyer le lien » doré, avec son ombre.

## ACAL1838 — DÉFAUT
- Défaut : voir la section DÉFAUTS plus bas.
- Tenu :
  - Puce 259x66 r18 : la clause dit r16, et la largeur suit le nom.
  - Conseil « Glissez pour tourner autour », centré.
  - « Retour à l'atelier » 169x48 et « Envoyer le lien » 160x48 en haut à droite, ce dernier désactivé faute de devis.
  - Héros 372x406 r24 (maquette 372x379 r24), 72 px, « Votre toit produirait ».
  - « Les montants figurent dans le devis ».
  - Barre du soleil 1384x76 r22 avec ▶.
  - Ni prix ni rail.
- Non compté :
  - « Simulation à jour » et « kWh la première année » suivent D-ACAL-88.
  - La scène 3D nue relève d'ACAL1839.

## ACAL970 — reprise : AVEC TEST NOMMÉ (P1 : NON COCHABLE)
- « Colonnes séparées » :
  - Simulé : `ACAL970r-2-par-pan` (vue) montre `Zone 1 | 6 | 4,26 | 3 963 kWh | — | — | 83,2 % | 930,4 kWh/kWc` en colonnes distinctes, sans aucune concaténation.
  - Non simulé (P1 `ACAL970-2`) : « Pan Sud 120 | 85,20 » et « Pan Est 30 | 21,30 », séparés.
- « — avant simulation » : montré en P1, avec des tirets partout.
  - Dans l'état simulé, P75 et P90 valent « — ».
  - L'écran l'explique (texte dans `ACAL970r-mesures.json`) : « la fenêtre météo ne porte qu'une seule année … aucune valeur de référence n'est appliquée à leur place ». C'est honnête.
- « Listes au ton des champs » : `ACAL970r-4` et `ACAL970r-5` (vues) montrent Stratégie et Couplage blancs, de 44 px, à texte foncé, identiques aux champs voisins.
- « Checkbox de l'ERP, libellé cliquable » : `ACAL970r-4` (vue) montre la case ERP cochée en doré ; aria-checked passe de false à true au clic sur le libellé.
- Batterie déclarée : NON atteinte, et refusée honnêtement (`ACAL970r-6`, vue).
  - Message : « Déclaration non enregistrée : un champ est refusé… ».
  - Message : « La batterie « Batterie Dyness 10 kWh » ne convient pas à l'onduleur désigné : cet onduleur ne prend aucune batterie ».
  - Le bloc reste « Aucune batterie n'est déclarée… ».
  - Rien de faux n'est affiché. Le jumeau qu'elle aurait montré (le tableau des groupes, `LigneGroupe` px-3) est couvert par un test nommé.
- Tests nommés vus par grep dans la pile :
  - `frontend/src/features/calepinage/production/PanneauProduction.test.jsx` l.237 `ACAL970 — avant simulation le tableau par pan écrit « — » et chaque cellule a un espacement`.
  - `frontend/src/features/calepinage/atelier/PanneauBatterie.test.jsx` l.738 `ACAL970 — la case hors réseau est un Checkbox de l'ERP, les listes portent bg-card`.
  - Même fichier, l.109 `ACAL970 — chaque cellule du tableau des groupes a son espacement …`.
- Réserve : le geste visait 2 pans, dont un d'au moins 100 modules, dans l'état SIMULÉ. Il a été fait en 2 temps : 120 modules non simulé, puis 6 modules simulé. Je le juge suffisant pour la clause « colonnes séparées ».
- Hors tâche, à signaler (écarts du joueur, non vérifiés par moi au-delà de la capture) :
  - (1) « signalé en rouge » : sur `ACAL970r-6`, seul le texte sous la liste est rouge, la liste n'a pas de contour rouge. Vu.
  - (2) Une déclaration non enregistrée est perdue après « Recalculer ». C'est une perte de saisie non enregistrée, rapportée par le joueur et non rejouée.
  - (3) L'avertissement « La météo est au pas de 60 min… » apparaît 3 fois ; le relevé de texte de `ACAL970r-mesures.json` contient « × 3 ».

## ACAL521 — reprise : POSTE maintenu
- Nouveau en Chromium émulé (Pixel 5, 390x664) :
  - `ACAL521-1-douze-visees` (vue) : « Visée 12 sur 8 minimum », précision 10.
  - `ACAL521-2-profil-enregistre` (vue) : « Profil d'horizon enregistré — la … » sous « Enregistrer le profil ».
  - Plus de « Conception illisible ». La cause retenue en P1, la saturation de la base, est donc confirmée.
- La relecture par l'API (12 points, `source: saisie`, `releve {telephone, 10}`) est écrite dans `scripts/zze1-ACAL521b.spec.js` l.92-97. Le joueur déclare « 2 passed », mais aucun journal d'exécution ne se trouve dans la trace : je ne l'ai pas vu.
- Pourquoi POSTE :
  - La spec du dépôt `frontend/e2e/calepinage-horizon-telephone.spec.js` l.11 et l.52 exige `devices['iPhone 13']` et `browserName === 'webkit'`.
  - La variante du joueur remplace l'appareil par Pixel 5 et AFFIRME `toBe('chromium')` (`zze1-ACAL521b.spec.js` l.51-53). C'est un test affaibli : il ne peut pas tenir lieu de la clause WebKit.
- Échec résiduel : `#rp9-fond-chip` est absent faute de fond de carte (l.88 de la spec du dépôt). Cela tient au réseau fermé et à l'assertion d'ACAL1815, pas à ACAL521.
- Geste au poste : celui de `verdicts-P1.md` § ACAL521, inchangé.

---

## DÉFAUTS (entrée, attendu, vu)
1. **ACAL1838**
   - Entrée : `/calepinage/31/client` à 1440x900, Chromium, capture `ACAL1838-ecran`.
   - Attendu (clause 5) : « barre du soleil … « Soleil · 21 juin · 12 h », curseur 6 h-21 h ».
   - Vu :
     - Curseur gradué de 6 h à 18 h. Cause : `frontend/src/features/calepinage/atelier/BuilderToit.jsx:220`, `<input id="rp9-sun-hour" type="range" min="6" max="18">`, que `HabillageClient.jsx::LecteurSoleil` reprend (heure solaire).
     - Libellé « 20 juin · 12 h ». Pour cette date, ce n'est pas le fuseau du poste : `formats.js::jourMois` est figé en UTC, et la date de la pile vaut 2028-06-20, le vrai solstice de 2028. L'écart avec la maquette est probablement voulu. Je ne compte que le curseur, et je laisse la date à l'arbitrage.

## À signaler à l'orchestrateur
- ACAL1835 : aucune spec ne mesure « ≤ 19 contrôles » ; environ 29 contrôles sont visibles en Chromium à 1180.
- ACAL1833 : « 4465 kWh par an » est affiché sans séparateur de milliers (bloc au-dessus du héros).
- ACAL970 : « signalé en rouge » sans contour rouge ; perte de la déclaration non enregistrée après « Recalculer » (à rejouer).
- ACAL521 : la variante `zze1-ACAL521b` inverse l'assertion WebKit. Elle ne doit pas être citée comme preuve de la clause.
