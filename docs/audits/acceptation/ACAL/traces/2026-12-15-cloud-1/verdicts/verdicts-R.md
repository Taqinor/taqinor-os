# Verdicts R : rejugement après « Reprise 2 », vérificateur neuf, 2026-12-15 (pile 1, Chromium, faux PVGIS, carte sur fond de repli, base de démonstration)

Lecture seule : aucun code modifié, rien poussé, aucune tâche cochée. J'ai ouvert avec l'outil Read toutes les captures citées. J'ai retrouvé par Grep dans `/home/user/pile/frontend` (origin/dev-lot25) tous les tests cités. Aucun chiffre de production n'est jugé (faux PVGIS). Les captures sont dans `captures/`, les JSON dans le dossier de la trace. Le verdict porte sur la tâche ENTIÈRE, avec les anciennes captures et les nouvelles.

| ID | Verdict | Une phrase |
|---|---|---|
| ACAL1547 | SANS RÉSERVE | « Aller-retour » et le point de collecte sont relus après F5 sur le calepinage 57 (« Module n° 14 ») et sur le calepinage 31, dont le toit et la pose ont été faits par geste (« Module n° 3 ») ; le « n° 14 » est l'exemple du calepinage 2003, pas une exigence pour un autre toit. |
| ACAL1443 | SANS RÉSERVE | Une fois le plan joint, Calque, Rotation, Sommets A/B et Distance font 44 px, avec une bordure et un fond de champ, en clair et en sombre ; « Choisir un fichier » est en français ; les titres ne sont pas coupés. |
| ACAL1205 | AVEC TEST NOMMÉ | En « Les deux », le clic précoce ne compose rien et le message est visible dans le cadre ; après l'étude, le clic redonne la composition obtenue avec l'étude déjà là ; « Avec batterie seulement » est porté par le code et par un test nommé. |
| ACAL1442 | SANS RÉSERVE | Les libellés sont au-dessus des champs, l'environnement tient en 2×2 dans le panneau et la liste des pans fait 44 px, en clair et en sombre ; avec une valeur réelle, le total « 3 963 kWh/an » passe à la ligne DANS sa cellule et ne chevauche rien. |
| ACAL1840 | AVEC TEST NOMMÉ | À 390×844 et à 1440×900 : une seule tuile, « Estimation de la pose », sans « au plus » ; le libellé suit D-ACAL-88 et le texte de la tâche, et l'entrée « incomplet » précise est portée par deux tests nommés. |
| ACAL1958 | AVEC TEST NOMMÉ | Le bouton de pied est présent dans les trois états : incomplet 340×52, avec un clic qui mène à Documents ; avant simulation 340×52 ; complet 330×104 (maquette, D-ACAL-179) avec un clic qui mène à Documents. Le clic « avant simulation » est porté par un test. |
| ACAL1617 | NON COCHABLE | Le graphe d'écrêtage n'est jamais montré : avec `?mode=expert` seul, `HistogrammeEcretage` ne se rend pas, car il lit le mode sans `forceUrl`. Sa largeur fixe de 640 px n'est pas éprouvée. |
| ACAL1833 | NON COCHABLE | Les clauses (2) et (6) sont maintenant montrées ; la tuile Raccordement « Conforme » verte (étape Électrique « fait ») n'a jamais été vue à l'écran, et le test ne porte que son texte. |
| ACAL1834 | NON COCHABLE | L'état de la maquette (9/10) n'est pas atteint. Dans l'état joué (14/20), « Télécharger » (y=953) et la note (y=1041) sortent du cadre, parce que l'aperçu s'étire à la hauteur de la colonne des contrôles. C'est un effet d'état et de règle CSS, à arbitrer ; ce n'est pas un écart mesuré à état égal. |

Défaut : aucun ne réunit à la fois une entrée, un attendu cité et une vue à état égal. Les deux constats à arbitrer sont décrits dans ACAL1617 et ACAL1834.

---

## ACAL1547 : SANS RÉSERVE
- **Clause « Then la liste affiche « Module n° 14 » après rechargement (calepinage 2003) » : montrée.** Calepinage 57, après F5 : « Aller-retour » et « Module n° 14 » (`ACAL1547-4-apres-F5`, verdicts-P5).
- **Clause « à confirmer sur un calepinage dessiné à la main » : montrée.**
  - Le calepinage 31 a été créé par l'API avec `zones=[]` et `outline=[]`, donc sans aucun toit (`scripts/zze1-prepA.spec.js`).
  - Le toit a ensuite été posé à l'interface (Longueur 12 / Largeur 8, puis « Créer le toit »). Le module Jinko 710 W a été choisi et les panneaux posés dans l'atelier : en-tête « 6 panneaux · 4,26 kWc » (`zze1-T6prepA.json`).
  - Spec `scripts/zze1-ACAL1547r2.spec.js` : « Aller-retour » et « Module n° 3 », puis `acal641-enregistrer`, puis `page.reload()`. `ACAL1547r2.json` `apresF5` = `{motif:"Aller-retour", point:"Module n° 3"}`.
  - Captures `ACAL1547r2-1` (« non choisi » avant le geste), puis `r2-2`, `r2-3` et `r2-4` (Aller-retour / Module n° 3, « Enregistré à 18:58 »). Je les ai ouvertes.
  - Ce pan n'a que 6 modules : il n'a pas de « n° 14 ». Le Then exige le module enregistré (« module de `geometry.panels[]` dont le centre est `point_collecte` ») ; c'est ce que fait `ParcoursDuPan.jsx::moduleEnregistre` (l.40-49, `findIndex` sur cx/cy), et « n° 3 » le montre.
- Fidélité : `maquettes-v2/Electrique.dc.html` n'a aucun bloc parcours ni point de collecte (grep « parcours|collecte » = 0), donc pas de comparaison possible.
- Test (grep) : `frontend/src/features/calepinage/electrique/CheminementCables.test.jsx::ACAL1547 : le point de collecte enregistré est relu et affiché (« Module n° 2 »), pas « non choisi »` (l.201).
- Reste, en marge : le toit fait par geste n'a qu'un pan (Given : 3 pans) ; le point est rangé par clé de pan (`pans.z1`), et le Then ne vise que le pan 1.
- Remarques (hors clause) : dans `ACAL1547r2.json` `err`, la console montre 2 réponses 409 et 4 réponses 403.

## ACAL1443 : SANS RÉSERVE
- **Champs du plan importé (bordure, fond, 44 px) : montré en clair ET en sombre**, plan joint (`planPresent: 1`).
  - Clair, `ACAL1443r2-clair.json` : calque, rotationDeg, indexA, indexB → `h: 44`, bordure 1 px, `coupe: false`.
  - Sombre, `ACAL1443r2-sombre.json` : bordure `rgba(255,255,255,0.16)`, fond `rgb(18,26,63)`.
  - Captures `ACAL1443r2-clair-1-plan-joint`, `ACAL1443s-clair-2-echelle`, `ACAL1443s-sombre-2-echelle` et `ACAL1443r2-sombre-1-plan-joint` (ouvertes).
- **Champs Date et Source : montrés** en P5 (44 px, bordure, en clair comme en sombre).
- **Sélecteur de fichier français : montré.** Deux boutons « Choisir un fichier » dans le texte relevé et sur les captures.
  - Le jumeau `PhotoSiteCalage.jsx` utilise `commun/SelecteurFichier.jsx` (l.18 « Choisir un fichier ») : il est traité.
- **Titres non coupés : montré.** Les titres passent à la ligne entiers sur les captures.
- Tests (grep) :
  - `PlanImporteCalage.test.jsx` describe l.137 `PlanImporteCalage (ACAL1443) — des champs qui se voient…`, cas `champs avec classe de champ ; bouton fichier français`.
  - `PhotoSiteCalage.test.jsx::ACAL1443 — le fichier de calage se choisit par un bouton français…` (l.241).
- Optionnel : le calque est sur fond `bg-muted` (`PlanImporteCalage.jsx` l.58, `rgb(238,241,248)`) alors que les autres champs sont blancs ; Rotation fait 51 px de large et les Sommets 72 px.

## ACAL1205 : AVEC TEST NOMMÉ
- **Clic pendant le chargement, « Les deux » : rien n'est composé, et le message est visible dans le cadre.**
  - `ACAL1205r2.json` `deux.msgBox` y=473 h=20 : « Dimensionnement en cours — réessayez dans un instant. » ; `apresPrecoce` = « Panneaux|0|0 ».
  - Capture `ACAL1205r2-deux-1` (ouverte) : le message est dans le cadre, rien n'est composé.
  - Cela lève le manque de P5 (« hors du cadre »).
- **Après l'étude, même composition que lorsque l'étude était déjà là : montré.**
  - `ACAL1205r2-deux-2` : 53 100 MAD, lignes à 4 et à 6 panneaux.
  - Au premier rejeu (P5), le clic à 5 s et le clic à 15 s donnaient le même résultat (53 100 MAD, lignes 4 et 6).
- **« Avec batterie » :** l'étude était déjà arrivée (`avec.msgCount 0`), donc l'état de chargement n'a pas été atteint dans ce mode.
  - Le Given dit « Les deux (ou Avec batterie) ».
  - Code : `useCompositionEcran.js` l.186-192, `attendEtudeAvec` couvre `SCENARIO_AVEC` ; garde de `handleAutoFill` l.265-286.
  - Test (grep) : `frontend/src/pages/ventes/DevisGeneratorEditBlocs.test.jsx`, describe l.196 `ACAL1205 —Auto-remplir attend l'étude horaire (taille « avec batterie »)`, cas `clic pendant le chargement de l'étude ⇒ rien composé + « en cours » ; après l'étude ⇒ la composition porte la taille avec batterie`.
- Hors clause, signalé : en « Avec batterie seulement », la cible affiche 2,84/4 alors que les lignes portent 6 panneaux. Le conseil « recomposer ? (Auto-remplir) » revient après Auto-remplir (`ACAL1205r2-avec-1/-2`, `avec.conseil`).

## ACAL1442 : SANS RÉSERVE
- **Libellés au-dessus des champs ; environnement en 2×2 dans le panneau ; boutons d'obstacle empilés ; liste des pans sans chevauchement, 44 px : montrés** en clair et en sombre (`ACAL1442-clair-2-environnement`, `-clair-4-liste-pans`, `-sombre-3-acrotere`, ouvertes).
- **Totaux à valeur réelle, ne se chevauchent pas : montré.**
  - Captures `ACAL1442s-Clair` et `-Sombre` (ouvertes) : « 6 × 710 W », « 4,26 kWc », puis « 3 963 » et « kWh/an » sur deux lignes, « · simulation ». Aucun chevauchement.
  - Pourquoi le retour à la ligne n'enfreint aucune clause : le Then dit « ne se chevauchent pas », sans exiger une seule ligne.
  - Pourquoi la valeur reste dans sa cellule : `51-etape-toit.css` l.296 (`repeat(auto-fit, minmax(7.5rem, 1fr))`) et l.297 (`min-width: 0; overflow-wrap: anywhere`) la font passer à la ligne au lieu de déborder sur « MAD/an ».
  - « Économies estimées » affiche « — » (aucun devis chiffré). Le sens de débordement visé (kWh/an sur MAD/an) est bien empêché.
- Maquette : `Main.dc.html` est en mode Guidé et n'a pas de panneau Expert, donc la comparaison est sans objet.
- Optionnel : la note « calculées pour la conception du lead : 2,84 kWc — votre pose en compte 4,26 kWc » côtoie « 3 963 kWh/an · simulation » de la pose (chiffre non jugé, faux PVGIS).

## ACAL1840 : AVEC TEST NOMMÉ
- **Une seule tuile, qui dit sa nature, sans « au plus » ni second chiffre : montré à 390×844.**
  - `ACAL1840r2-tel-estimation`, `ACAL1840r2-cote-a-cote` (ouvertes) : « 6 697 kWh par an », pastille « Estimation de la pose ».
  - La sonde de 60 s ne relève aucun « au plus ».
  - À 1440 : `ACAL1840-reprise61-bureau` (P5).
  - Le manque de P5 (390×844 et maquette) est levé.
- **Entrée « résultat incomplet » : portée par le code et par test.**
  - Code : `client/vueClient.helpers.js` l.141, `simulationDuDocument` = `etatSimulation(resultat).complet` ; `production/chiffresServis.js` l.19-20. Un résultat incomplet suit donc la même branche (l.201-212) que le calepinage 73, qui n'a jamais été simulé.
  - Tests (grep) : `client/VueClient.test.jsx::tuilesClient : sans simulation à jour, production et part de la conception servie, JAMAIS celles du résultat publié (35 % ≠ 82 %) ni une estimation` (l.581, étiquette l.588).
  - Et `::3D : la production est celle de la conception, jamais l'estimation du constructeur ; les pertes par défaut sont dites` (l.672, l.686-688).
- **Libellé « Estimation de la pose » contre la pastille « Estimation » de `TelephoneClient.dc.html` : ce n'est PAS un défaut.**
  - Le Then (c) de la tâche dit « l'estimation de la pose dite « estimation de la pose » ».
  - `docs/audits/decisions.yml` D-ACAL-88 : l'option retenue `estimation_pose` a pour texte « L'estimation de la pose, dite « estimation de la pose » ».
  - D-ACAL-233 : la maquette fait foi « sauf décision contraire déjà prise ».
  - À ARBITRER (optionnel) : le verbatim de la source de D-ACAL-88 dit « dite « estimation » ».
- Hors clause (ACAL1837) :
  - « de votre consommation » à la place de « de votre facture » ;
  - le pied « Aucun devis n'est lié… » ;
  - la 3D « La vue 3D se prépare… ».

## ACAL1958 : AVEC TEST NOMMÉ
- **Incomplet : montré.**
  - `ACAL1958r2-incomplet-pied` (ouverte) : « au plus », Plafond, bouton « Préparer les documents → » dans le cadre ; `ACAL1958r2-incomplet.json` 340×52.
  - Clic : `ACAL1958r2-clic.json` url `/calepinage/31?onglet=documents`, couleur `rgb(226,181,74)` ; capture `ACAL1958r2-incomplet-clic-documents` (ouverte, étape Documents).
- **Avant simulation : présence montrée.**
  - `ACAL1651-7-resultats` (ouverte) : « Production pas encore calculée », bouton de pied 340×52 (`ACAL1651.json`).
  - Le clic dans cet état n'a pas été joué. Il est porté par `atelier/coque/etapes/EtapeResultats.test.jsx::pied : année basse et dernière année servies ; bouton = action de l'étape, sinon URL de l'étape Documents` (l.214).
- **Complet : montré en P4.** 330×104, et le clic mène à Documents (`ACAL1958-50-apres-clic`).
  - L'écart avec « 340 × 52 » vient de `Resultats.dc.html` (width 330, hauteur étirée). La maquette fait foi (D-ACAL-233 / D-ACAL-179).
- Test du gabarit (grep) : `production/PanneauProduction.test.jsx` describe l.1986 `ACAL1958 — gabarit du bouton de pied…`, cas `sans phrase de durée (incomplet, avant simulation) : 340 × 52…` et `résultat complet, phrase de durée servie : la maquette Resultats garde son 330 × 104`.

## ACAL1617 : NON COCHABLE
- **Tenu :**
  - Les tuiles VAN / TRI / LCOE / Retour / Retour actualisé de l'onglet Économie s'affichent sur toute la largeur, sans coupure (`ACAL1617s-economie-1`, ouverte). VAN et LCOE affichent un motif servi (« non publié : … taux d'actualisation »), pas un chiffre fabriqué.
  - Le diagramme de pertes est en pleine largeur (`-s-pertes-1`).
  - Production et « Par pan » sont tenus aux passes précédentes.
  - Test : `pages/ventes/ToitureDesign.calepinage.test.jsx::ACAL1617 : Expert, étape Résultats — le panneau prend la largeur utile…` (l.1976).
- **Manque : le graphe d'écrêtage, jamais montré.** `ACAL1617t.json` : `n: 0`, `box: null` ; capture `ACAL1617t-ecretage` (ouverte) : panneau Verdict électrique, aucun histogramme.
  - Cause lue : `production/HistogrammeEcretage.jsx::HistogrammeEcretage` l.83 `useModeExpert()` SANS `forceUrl`, puis l.95 `if (!expert …) return null`.
  - `atelier/modeExpert.js::useModeExpert` l.72 : `expert = !presentation && (forceUrl || memorise)`.
  - La spec ouvre `?mode=expert` sans mémoire locale (`_e1lib.js::amorcer` n'écrit pas `calepinage.mode_expert.<uid>`). La coque est donc en Expert, mais la carte se croit en Guidé.
  - État non atteint par le geste : il faut basculer « Expert » dans la barre, ce qui écrit la mémoire, puis ouvrir Électrique > Verdict sur un calepinage simulé à jour.
  - Il faut aussi éprouver `BarChart width={640}` (l.64), que le texte demande de retirer « si elle déborde encore ».
- **À ARBITRER (constat, pas un verdict DÉFAUT) :**
  - Entrée : `/calepinage/31?onglet=…&mode=expert`.
  - Attendu : `modeExpert.js` l.58 « `forceUrl` (`?mode=expert`) impose l'expert ».
  - Vu : la coque est en Expert, mais les cartes réservées à l'Expert qui appellent `useModeExpert()` sans argument restent masquées (HistogrammeEcretage, et aussi selon le grep EtapeResultats l.364/407/491 et PanneauProduction l.426).
- Hors clause : sur `-s-pertes-2`, l'onglet Résultats est actif, mais les contrôles du Toit (retraits, obstacles) sont affichés.

## ACAL1833 : NON COCHABLE
- **Tenu aux passes précédentes (P3) :** héros 58 px avec espace insécable, pilule Plafond, 22 segments et pastilles de pertes, carte Plafond 540×344, « Ce qui est déjà sûr », « Renseigner » 108×44, Ombres proches « à renseigner ».
- **Clause (2) : maintenant montrée.**
  - `ACAL1833d-2-annees-basses` (ouverte) : « Années basses », pastille « À renseigner », 5 barres hachurées, « Remplir le réglage vide ».
  - « Indice de performance » : jauge vide, « À renseigner », « S'affiche dès que le résultat est complet. ». Bloc d'environ 540×107 (lève l'écart 540×344 de P3).
  - Les deux blocs sont sous les deux cartes et dans le cadre 1440×900.
- **Clause (6) : maintenant montrée.** `ACAL1833d-4-voir-valeurs` (ouverte, même écran) : Démarrage rapide, éclair or dans sa pastille, bouton or « Voir les valeurs → » (177×52 selon la trace).
- **Manque : la tuile Raccordement « Conforme » verte, chiffre 28 px (clause 1).**
  - Elle n'existe que si `electrique.etat === 'fait'` (`production/ResultatIncomplet.jsx::CeQuiEstSur` l.111-121) ; ici Électrique a 4 points à régler.
  - Le test `production/PanneauProduction.test.jsx::incomplet : plafond, n étapes sur N, lignes Renseigner, démarrage rapide, ce qui est sûr` (l.1141, l.1158) ne vérifie que le TEXTE « Raccordement » / « Conforme ». La couleur verte et la taille restent non éprouvées.
  - Ce n'est pas POSTE : il ne faut ni WebKit, ni photo, ni météo, ni objet réel, seulement des saisies électriques et la norme de la société sur la démo.
- Note : l'absence de la tuile quand Électrique n'est pas fait est conforme au Then (« absente ou dite à renseigner, jamais fabriquée »). Elle est aussi testée par `::Raccordement « Conforme » seulement si l'étape électrique est faite` (l.1275).

## ACAL1834 : NON COCHABLE
- **Tenu (captures `ACAL1834r2-reel-1440x900` et `-maquette-1440x900`, ouvertes) :**
  - trois colonnes (contrôles 580, aperçu 320 en x 704-1024, liste d'environ 384) ;
  - anneau de progression à côté de la pastille « 6 points à régler » ;
  - carte ouverte avec un filet bleu nuit ;
  - pictogrammes de téléchargement sur les cartes ;
  - titres à 24 px (`55-etape-documents.css` `.cdoc-titre`).
  - Test : `documents/PanneauDocuments.test.jsx::ACAL1834 : l'anneau de progression dit la part de contrôles bons ; la carte ouverte porte l'état « choisie »` (l.1173).
- **Manque : l'état de la maquette n'est pas atteint.** L'écran affiche « 14 contrôles sur 20 sont bons » ; la maquette affiche « 9 contrôles sur 10 ». Or le Then exige « dans le même état ».
- **Réponse au point posé : c'est un effet d'état, porté par une règle de mise en page, pas un écart mesuré à état égal.**
  - `ACAL1834r2.json` : réel Télécharger y=953 et note y=1041 ; maquette 702 et 792 ; `vh` 900.
  - Mécanisme dans le CSS : la grille fait `align-items: stretch` (l.10), et ACAL1725 fait défiler la page, pas la carte. Ensuite `.cdoc-colonne > .cdoc-docs { flex: 1 1 auto }` (l.155), puis `.cdoc-apercu { flex: 1 1 auto }` (l.160). L'aperçu prend donc la hauteur de la colonne des contrôles.
  - Avec 20 contrôles, cette colonne dépasse 900, et Télécharger comme la note sortent du cadre. Dans la maquette, avec 10 contrôles, la colonne s'arrête vers 884 et l'aperçu vers 765.
  - Les cartes s'étirent de la même façon (environ 174 px contre 146 ; `.cdoc-carte { flex: 1 0 auto }`).
- **À ARBITRER :** dès que la liste des contrôles dépasse l'écran, le bouton « Télécharger » du document choisi sort du cadre à 1440×900. La correction chiffrée de la trace est de borner l'aperçu à 626 px de haut ; elle n'est ni décidée ni écrite dans le texte.
- Reste, pour cocher : atteindre un état à 10 contrôles et 1 point (calepinage B2), ou faire décider la borne de l'aperçu. Ensuite, mesurer Télécharger bleu nuit et la note bleu clair dans le cadre.
