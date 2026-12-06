# Lot 22 — verdicts du vérificateur sur la trace R81 (06/12/2026)

Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R81.md` (code servi `main` `702c2e3f5`, absent de
l'historique de HEAD : `git merge-base --is-ancestor 702c2e3f5 HEAD` → faux ; il est sur `origin/main` seulement).
Mission : `missions-R72-suite.md` l. 254-285. Brief : `lot22/brief-verificateur.md`.
Lecture seule. Aucun test lancé (ni pile, ni Docker) : tout test cité est « lu, non vu vert ».

## 0. Conditions de la trace (valent pour tous les écrans)
- Calepinage 263 (2 pans, 1 obstacle, 6 panneaux, localisé) au lieu de B2 (2 obstacles, 11 panneaux) : l'état diffère
  de celui que demandent ACAL1801 / 1834 / 1826.
- Bandeau « BROUILLON D'UN AUTRE POSTE » présent : rail, panneau d'étape et pièces décalés de 68 px vers le bas par
  rapport à la maquette.
- Pile sans GPU ni imagerie aérienne : fond de carte neutre, toit dessiné en gris.
  - NE DÉPENDENT PAS du GPU : couleurs de l'interface lues par `getComputedStyle` sur les jetons (rail, outils, tuiles,
    boutons, barre de progression, papier de Résultats / Documents).
  - DÉPENDENT du GPU / de l'imagerie, donc non jugeables ici : couleur du fond de carte (clair comme sombre), couleur du
    toit et des panneaux sur la carte, rendu 3D, contraste des pièces sur l'image aérienne en mode sombre.

## 1. Écrans — mon verdict (captures et maquettes ouvertes moi-même)
| Écran | Capture / maquette | Verdict | Écarts (servi / maquette) |
|---|---|---|---|
| Toit clair | `j1_263_1_toit.png` / `mq_Main_v2.png` | PROCHE | décalage vertical 68 px / 0 (bandeau brouillon) ; rail « 3 à régler » texte + point or / pastille de l'icône ; barre de progression or-neutre-clair-neutre-clair / or-clair-clair-clair-clair (états différents). En-tête, bulle, pastille, barre d'outils, zoom, tuile « 2 pans » crème filet bleu nuit, bouton or : identiques. |
| Panneaux | `j1_263_2_panneaux.png` / `mq_Panneaux_v2.png` | PROCHE | barres dorées : barre 2 seule / barres 1 et 2 ; pastille du haut ≈ 505 px, 3 cases / ≈ 455 px, 4 cases ; un bouton bleu nuit rogné sous le pied / entier. Segment choisi blanc texte bleu nuit des deux côtés. |
| Électrique | `j1_263_3_electrique.png` / `mq_Electrique_v2.png` | ÉLOIGNÉ | pastille du haut ≈ 1 113 px, recouvre le « + » du zoom, texte tronqué / ≈ 377 px compacte ; barres dorées : 1 / 1 à 3 ; légende de chaîne en partie sous la barre d'outils / dégagée ; tuile active du rail 60 × 98 / 64 de haut. |
| Résultats | `j1_263_4_resultats.png` / aucune maquette citée par la trace | non jugé contre maquette | fond papier et pièces opaques vus côté servi ; pas de mesure fine. |
| Documents 1440 | `j4_documents_1440.png` / `mq_Documents_v2.png` | PROCHE | état : 5 points à régler / 1 point (Toit) demandé ; 5e carte (DXF) sous la ligne de flottaison / visible — écart NON listé par la trace ; pas de « ! » sur l'icône du rail / présent ; bouton or, note bleue, légende, Aperçu / Télécharger sous la flottaison (rognés). Trois colonnes, carte ouverte filet bleu nuit, titres 24 px, anneau près du badge : identiques. Aperçu générique (honnête, rien d'inventé). |
| Démarrage rapide | `j4_demarrage_1440.png` / `mq_DemarrageRapide_v2.png` | PROCHE | état : profil appliqué / « Vide » + 6 cases cochées ; lien « ouvrir » x ≈ 1 042 / ≈ 939 ; bouton 235 px (désactivé) / 264 px (actif) — mesure faite dans un autre état ; taille de valeur 18/700 : non mesurée côté servi. |
| Toit sombre | `j1_263_sombre_1_toit.png` / `mq_ToitSombre_v2.png` | PROCHE | décalage 68 px (bandeau) ; fond de carte non jugeable (GPU). Tuile du rail, outil pressé et bouton d'étape or : identiques. |
| Expert | `j3_clair_expert_toit_poly.png` / — | conforme à la règle | « Obstacle polygonal » pressé bleu nuit, aucun aplat or. |
| Avancé | `j4_avance.png` / — | défauts (§3) | blocs de l'ancienne carte présents ; recouvre le cadran Soleil ; phrase contradictoire visible ; noms techniques. |
| Tablette | `j4_tablette_toit.png` / — | ÉLOIGNÉ | pastille du haut (x 412-760) chevauche la pile de zoom (x ≈ 742-788) d'environ 18 px — NON listé par la trace ; cadran Soleil coupé. |
| Téléphone | `j4_telephone_toit.png` / — | ÉLOIGNÉ | message satellite sur la bulle et le « + » ; bouton Annuler coupé au bord droit ; bandeau de y 120 à 330. |

Règle de la maison : une tâche de maquette n'est cochable que si l'écran est FIDÈLE (sauf « fini quand » contraire).
Aucun écran de R81 n'est FIDÈLE.

## 2. Tâches — clauses du « fini quand »
| Tâche | Clauses | Prouvé par du vu ? | Verdict |
|---|---|---|---|
| ACAL1285 (plan l. 1445) | (a) étapes 1-3 sous « Étape N sur 5 » + titre ; (b) étapes 4-5 sans tête visible (amendé par 77dd9d3f7, D-ACAL-190) ; (c) bouton or de `ETAPES[].action` ; (d) Preuve en direct : verdict FIDÈLE contre `Main` v1 | (a) vu avec titre 24 px, mais le Then dit encore 20 px — 77dd9d3f7 n'a amendé que les étapes 4-5 ; (b) vu ; (c) vu ; (d) écran PROCHE, pas FIDÈLE | **non cochable avant amendement** (+ rejouer sans bandeau brouillon) |
| ACAL1986 (l. 1890) | « aux cinq étapes, seul le trait courant doré, faites en neutre soutenu, autres en clair » | servi : seul le trait courant doré (Toit, Panneaux, Électrique vus). Maquettes v2 `Panneaux` et `Electrique` dorent les étapes faites ; D-ACAL-179 / 233 : la maquette fait foi → le texte contredit la maquette ; aucun amendement dans `origin/main..HEAD` | **non cochable avant amendement** |
| ACAL1803 (l. 1541) | mesures (barre 5 × 65 × 4, « Étape N » 12 px, titre 24/600, bouton 340 × 52 r14) « se lisent sur les cinq étapes » ; Given cite Résultats et Documents | mesures vues aux étapes 1-3 ; aux étapes 4-5 il n'y a ni panneau ni barre (D-ACAL-179/190) → clause impossible telle qu'écrite ; aucun amendement | **non cochable avant amendement** |
| ACAL1802 (l. 1540) | (a) étape active du rail bleu nuit ; (b) outil actif bleu nuit ; (c) tuile choisie (amendée D-ACAL-233, 77dd9d3f7 : la maquette fait foi) ; (d) « Générer le devis » bleu nuit ; (e) seul aplat or = bouton d'étape ; (f) Then : badge vert coché étape faite, badge or « N à régler », boutons r 11-12, champs r 8-10 ; (g) « la garde le vérifie » | (a)(b)(c)(e) vus en clair et Expert ; (d) vu (bouton haut bleu nuit) ; (f) badge « ! » / « N à régler » de l'icône absent à Documents et rendu en texte à Toit, tuile Électrique 98 / 64 ; rayon des champs non mesuré à l'écran ; (g) garde trouvée et lue : `frontend/src/pages/ventes/ToitureDesign.calepinage.test.jsx::'ACAL1802 : bleu nuit sur tout état actif, l'or sur la SEULE action suivante, un seul style « choisi » ; Expert compris'` (l. 1891 ; jetons `49-jetons-v2.css` `--cal-rayon-champ: 8px`, `--cal-rayon-bouton: 11px`) — NON vue verte | **non cochable** : écrans PROCHE et non FIDÈLE (D-ACAL-233), badge du rail absent ; geste : rejouer sur HEAD sans bandeau, état « un point dans Toit », relever badge du rail et rayon d'un champ, et lancer la garde |
| ACAL1804 (l. 1542) | les 4 pièces portent les mesures de `Main.dc.html` à Toit, Panneaux, Électrique, en clair puis en sombre | Toit : proche ; Panneaux : pastille 505 / 455 ; Électrique : pastille 1 113 / ≈ 377 (défaut). Correction f4b4f43b8 (R48 ACAL1830) dans HEAD, NON servie en R81. Test du même fichier (~l. 1929) ne couvre que Toit, non vu vert | **non cochable** ; geste : rejouer Électrique (et Panneaux) en clair et sombre sur un code contenant f4b4f43b8 et 48f33bbf0 |
| ACAL1801 (l. 1539) | (a) carte 1440 × 900 ; (b) toit dans la zone libre ; (c) papier et pièces opaques à Résultats et Documents ; (d) tablette et téléphone gardent leur mise en page ; Given B2 | (a) vu ; (b) vu mais avec décalage du bandeau ; (c) vu ; (d) tablette : pastille sur le zoom, Soleil coupé ; téléphone : chevauchements, Annuler coupé ; Given B2 non reproduit ; pas de planche de la spec. Rapport antérieur `lot22/verification-preuves-lot22-d.md` : non cochable, réserve non levée | **non cochable** ; geste : B2 sans bandeau, planche 1440 / tablette / téléphone, après correction des chevauchements |
| ACAL1834 (l. 1824) | « jugée FIDÈLE … ou chaque écart restant listé avec sa correction chiffrée » ; même état des deux côtés | état différent (5 points / 1 point dans Toit, bandeau) ; carte DXF sous la flottaison non listée ; corrections non chiffrées ; police du titre « à vérifier » | **non cochable** ; geste : rejouer Documents avec un seul point dans Toit, lister et chiffrer chaque écart (dont la 5e carte) |
| ACAL1826 (l. 1816) | même phrase que 1834, état « Vide » | écart (3) 18/700 non mesuré ; écart (5) mesuré dans un autre état (désactivé) ; état profil appliqué / « Vide ». Rapport antérieur `lot22/verification-preuves-lot22-e.md` : réserve non levée | **non cochable** ; geste : Démarrage rapide à l'état « Vide », 6 cases cochées, mesurer valeur et bouton |
| ACAL1315 (l. 1473) | spec à 13 paires + `paires.json`, verdict par paire | NON-JOUÉE dans R81. Rapport antérieur `lot22/verification-preuves-lot22-g.md` | **non cochable** ; même geste que lot22-g (rejouer avec `CAL_MAQUETTES_SORTIE`, verdict par paire) |

### Amendements exacts proposés (aucun n'est dans `origin/main..HEAD`)
- **ACAL1285**, Then, remplacer la phrase du titre par : « Then les étapes 1 à 3 rendent leur écran sous « Étape N sur 5 »
  (12 px) et un titre de 24 px Archivo (maquette v2 `Main`, D-ACAL-190), avec en pied le bouton or du libellé de
  `ETAPES[].action` ; aux étapes 4 et 5 aucune tête visible (`cal-plein-etape-tete` sr-only), le bouton or de l'étape 4
  « Préparer les documents » est dans la page, l'étape 5 a « Générer le devis ». » ; et Preuve en direct : « verdict
  FIDÈLE contre la maquette v2 `Main` » au lieu de v1.
- **ACAL1986**, fini quand : « aux cinq étapes, le trait courant et les traits des étapes faites sont dorés, les autres
  en clair (maquettes v2 `Panneaux` et `Electrique`, D-ACAL-179 / D-ACAL-233) » — OU décision du fondateur gardant le
  texte actuel contre la maquette (alors c'est la maquette qu'on amende). À trancher par le fondateur.
- **ACAL1803** : fini quand → « ces mesures se lisent aux étapes Toit, Panneaux et Électrique ; aux étapes Résultats et
  Documents il n'y a ni panneau ni barre (D-ACAL-179 / 190) » ; retirer du Given « puis Résultats et Documents (cadre
  d'ACAL1727) ».

## 3. Défauts relevés par la trace — tri
| Défaut | Tri | Cause | Gravité |
|---|---|---|---|
| Pastille du haut de l'étape Électrique pleine largeur, recouvre le zoom, texte tronqué | DÉJÀ CORRIGÉ f4b4f43b8 (non vu servi) ; chevauchement de la légende : 48f33bbf0 (R60 O2) | `frontend/src/styles/calepinage/53-etape-electrique.css::.cel-pastille` ; texte `resumeRaccordement.js::provenanceLiaisonDc` / `::motifCableAbsent` | gênant (cache une commande) |
| Rail : étape « faite » puis « à régler » sans écriture | RÉEL (partiellement corrigé dee5cda40, ACAL1937 : relecture complète si lecture partielle) ; reste vrai à la première ouverture sans lecture | `frontend/src/features/calepinage/commun/RailGuide.jsx::RailVertical` (parcours servi vs `useAReglerPret` ; deux sources serveur discordantes) | message faux |
| « Résultats » marqué fait mais « Régler dans Résultats » proposé | RÉEL | `frontend/src/features/calepinage/commun/PretAEnvoyer.helpers.js::ETAPE_DU_CODE` (`ombrage_chiffre: 'panneaux'`) contre `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::_ombrage_chiffre` (`cible=CIBLE_PRODUCTION`, étape `resultats`) ; libellé `GroupesPretAEnvoyer.jsx::libelleBouton` | message faux |
| Bandeau brouillon contradictoire | NON REPRODUIT (texte complet cohérent, `frontend/src/pages/ventes/ToitureDesign.jsx` ≈ l. 1296) ; troncature voulue (`50-coque-atelier.css`, `.cal-coque-alertes[data-deplie='0'] … > p`, dépliée par « En savoir plus ») | — | confort |
| « avant la simulation — Simulation : P50 » | RÉEL | `frontend/src/features/calepinage/production/BandeauProvenanceProduction.jsx::MENTION_ATELIER` gardé même quand `aSimulation` | message contradictoire |
| Noms techniques dans Avancé (`source : lead_gps`, « Empreinte de la conception », « Version du schéma / du moteur », « Factures du lead ») | RÉEL | `frontend/src/features/calepinage/FicheCalepinage.jsx` l. 823 et 761-769 ; `atelier/contexteAtelier.js` l. 118 | confort |
| Avancé recouvre le cadran Soleil | DÉCISION (feuille posée sur l'écran, refermable, commentaire de `50-coque-atelier.css`, `.cal-coque[data-feuille='1'] .cal-coque-avance`) | — | esthétique |
| Téléphone : message satellite sur la bulle et le « + », Annuler coupé | RÉEL | placement `atelier/coque/BandeauxCoque.jsx::StatutCarte` ; règle CSS téléphone non lue au symbole | gênant (Annuler inaccessible) |
| Tablette : pastille du haut sur le zoom (≈ 18 px), Soleil coupé | RÉEL, non listé par la trace | même famille que la pastille (largeur non bornée à la tablette) ; symbole CSS non lu | gênant |
| Démarrage rapide : lien « ouvrir » non aligné sur les lignes PVsyst | RÉEL (0ca53c078 ne traite que le collage à la colonne État, rendu non vu) | `frontend/src/features/calepinage/reglages/DemarrageRapide.jsx` cellule Source (`flex flex-wrap … gap-x-3`, ≈ l. 138-152) | esthétique |

## 4. Non vérifié
- Aucun test lancé : la garde ACAL1802 et le test ACAL1804 sont lus, NON vus verts.
- Les corrections de HEAD (f4b4f43b8, 48f33bbf0, dee5cda40, 0ca53c078) ne sont pas vues servies.
- Sortie texte `j4.json` non relue en entier ; règle CSS téléphone / tablette non lue au symbole.
- Couleurs de la carte, du toit et de la 3D (dépendent du GPU / de l'imagerie).

COCHABLES: aucun
