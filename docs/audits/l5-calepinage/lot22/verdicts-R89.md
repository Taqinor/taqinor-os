# Verdicts R89 — téléphone, tablette, grand écran client, planches (vérificateur neuf, 06/12/2026)

Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R89.md` (code servi `c1ac88ed8`). Pièces ouvertes
sous `C:/dev/taqinor-pile-revue/tmp/preuves/R89/`. Brief appliqué : `lot22/brief-verificateur.md`. Règle de fidélité :
D-ACAL-179 étendue par D-ACAL-233 (« la maquette v2 fait foi PARTOUT, sauf décision contraire déjà prise » ; ACAL1804 y est
nommée) : un écart mesuré qui reste = non cochable, même si la trace le « chiffre ».

Contrôles faits dans cette session :
- `git merge-base --is-ancestor f4b4f43b8 c1ac88ed8` → ancêtre ; `48f33bbf0` → ancêtre ; `c1ac88ed8` est dans HEAD.
- Miroir de la spec : `diff --strip-trailing-cr` entre `c1ac88ed8:frontend/e2e/calepinage-maquettes.spec.js` et
  `R89/m/frontend/e2e/…spec.js` = 2 lignes de garde ajoutées (l. 307-308, coupe des non-GET `calepinage/`) ; `…banc.js` =
  1 ligne `throw` dans `poserBanc` ; `…libelles.json` identique. La logique de comparaison n'est pas touchée.
- Aucun test lancé (ni Docker ni pile) : les tests cités sont lus, pas vus verts.

## Constat bloquant hors tâche (à porter au lot 23)

**Le client voit une production et une couverture que l'atelier ne montre pas, sur le même calepinage, au même moment.**
Calepinage d'essai 629, passe de 10:32 : `maquettes/Resultats-reel.png` (ouverte) lit « Production la première année
6 967 kWh », « Simulation à jour · 10:32 », et « De la consommation — … un ratio forfaitaire serait un chiffre inventé » ;
`maquettes/Presentation-reel.png` et `j2_tel_629_20s.png` (ouvertes) lisent « 6 744 kWh par an » et « 77 % de votre
consommation ». Source côté client : `frontend/src/features/calepinage/client/vueClient.helpers.js::tuilesClient`
(l. 166-168 : `chiffrage.couverture_pct` → « de votre consommation »). Attendu : le même chiffre que l'atelier, ou la raison
de l'écart dite au client ; jamais une part que l'atelier déclare non publiable. Pèse sur ACAL1837 et ACAL1838.

## ACAL1812 — « Terminer le relevé » répond en vue

Clauses (plan l. 1619) : (a) refus sans précision de boussole : défilement jusqu'au champ fautif + focus ; (b) succès dans
`releve-message` au-dessus de la barre du bas, entièrement visible, focus posé ; (c) pente lue « 22° · saisie à la main »
APRÈS le succès ; (d) rechargement : pente relue du pan. Montage : 657, toit à deux pans inclinés (la mission accepte un
calepinage incliné à la place de 2004), WebKit iPhone 13 390 × 664.
- (a) `j1.json` `e4_refus_700ms` et `e4_refus_2s` : focus `INPUT#releve-precision` (46,366 dans 664), erreur sous le champ,
  bandeau refus 0,500 390 × 80 au-dessus du pied (haut 580) ; `j1_04_refus.png` ouverte : champ cerclé et message lisibles ;
  aucune requête partie (journal : seules les POST du succès).
- (b) `e5b_succes_2s` : bandeau 0,520 390 × 60 « Relevé enregistré. … », focus `P[releve-message]` à 2 s (à 500 ms : rien,
  donc la mesure est bien après la réponse) ; `j1_05b_succes_2s.png` ouverte : bandeau vert entier au-dessus de « Terminer » ;
  `POST layout/section/` 200 puis `POST releve/` 201.
- (c) `e5b_succes_2s.pente` = « Pente du toit 22° · saisie à la main Mesurer encore … » : `innerText` rendu de
  `[data-testid=releve-pente]` lu par `j1.mjs` l. 11 à 2 s après le succès. Lu dans le DOM rendu, pas à l'image (la capture
  de 2 s montre le bas du formulaire) ; c'est une valeur relue par l'instrument, pas une affirmation : je l'accepte.
- (d) `j1_06_recharge.png` ouverte : « 22° · saisie à la main » ; `zones` : `area-2 {"mode":"degres","degres":22}`.

Verdict : **sans réserve**. Les deux réserves de `verdicts-R82.md` (focus à 2 s, pente après succès) sont levées par
`e5b_succes_2s`.

## ACAL1836 — Téléphone, relevé de visite, à la maquette v2

Fini quand : planche v1 | v2 | réel FIDÈLE, ou chaque écart listé avec sa correction chiffrée ; Then : écarts tenus des deux
côtés ; écart (6) Longueur et Largeur préremplies des cotes du toit (12,4 × 8,6).
- Capture ouverte `j3_reel_haut.png` : contour du toit entier (deux pans), cote de côté « 4,3 m », champ Largeur « 4,3 » ;
  `j3_maq_v2.png` ouverte : même toit à deux pans, « 8,6 m » et Largeur « 8,6 ».
- Défaut lu : `frontend/src/features/calepinage/releve/releveTelephone.js::cotesDuToit` (l. 85-103) ne lit que le rectangle
  d'UN pan, appelée par `ReleveVisite.jsx::ReleveVisite` (l. 237, `cotesDuToit(zone)`) ; la carte du toit trace, elle, le
  contour entier. Le test `ReleveVisite.test.jsx` (l. 718-727, attend 8,6) ne porte qu'un toit d'un seul pan.
- Autres écarts non clos : (4) la planche compare « 24° ✓ mesurée » à « 22° · saisie à la main » (états différents) ;
  contrôles visibles 13 contre 10 sans correction chiffrée. Montage : 657, pas 2004.

Verdict : **non cochable** (défaut). Geste après correction : `/calepinage/657/releve` (ou 2004) en WebKit 390 × 844,
attendre « 8,6 m » sur la carte et Largeur « 8,6 », planche v1 | v2 | réel au même état de pente.

## ACAL1837 — Téléphone, « Montrer au client », à la maquette v2

Montage accepté par la mission : 629 simulé, conception = taille posée, WebKit 390 × 844.
- Vu (`j2_tel_629_20s.png` ouverte, `j2_tel.json` selon la trace) : attente présentable (ciel, « La vue 3D se prépare… »),
  carte bleu nuit 358 × 181 rayon 22, chiffre, « Estimation », panneaux, part ; aucun prix.
- Écarts qui restent contre `TelephoneClient.dc.html` (`j2_tel_maquette_v2.png` ouverte) : la phrase « Aucun devis n'est lié… »
  posée à 0,808 sur toute la largeur, collée au bord gauche, sous le pied et non dans une pièce ; « de votre consommation »
  au lieu de « de votre facture » (la spec le nomme : `r1315.out`, TelephoneClient, libellés manquants « de votre facture »,
  « Estimation pour une année moyenne à », « Retour au relevé ») ; carte 181 contre 178 de haut ; contrôles 6 contre 5.
- « Retour à l'atelier » n'est pas un défaut : adresse ouverte directement (`partiesClient.jsx::PiedClient` l. 259-267,
  T4-X8-007) ; le geste juste est d'entrer par « Voir en 3D » du relevé.
- Le constat bloquant ci-dessus (6 744 / 77 % côté client contre 6 967 / « — » à l'atelier) touche la carte de cet écran.

Verdict : **non cochable**. Geste : entrer depuis le relevé (« Voir en 3D »), rejouer la planche après mise de la mention du
lien dans le pied et décision sur « facture / consommation » ; écart de chiffre à régler d'abord.

## ACAL1838 — Grand écran client (Présentation)

- Vu (`j2_pres_629_20s.png` et `maquettes/Presentation-reel.png` ouvertes) : carte héros 372 × 386, « Votre toit
  produirait », chiffre 72 px, « Estimation », mention du devis ; aucun prix ; « Retour à l'atelier » au bureau (voulu).
- Écart restant contre `Presentation.dc.html` (`j2_pres_maquette_v2.png` ouverte) : curseur 6 h–18 h contre 6 h–21 h.
  « 20 juin » n'est pas un écart (D-ACAL-135 : raccourci Été = 20 juin) ; mais D-ACAL-135 veut aussi un curseur
  « lever → coucher », et 18 h n'est pas le coucher d'un 20 juin. Plus : « de votre consommation » contre « de votre facture »
  (spec rouge sur Presentation), carte 386 contre 383, puce 241 contre 208 (longueur du nom), contrôles 6 contre 5.
- Constat bloquant ci-dessus : le chiffre héros (6 744) n'est pas celui de l'atelier (6 967) dans la même passe.

Verdict : **non cochable**. Geste : borne haute du curseur au coucher servi (ou décision), planche v2 | réel rejouée.

## ACAL1804 — Pièces posées sur la carte au langage v2

Correction `f4b4f43b8` : ancêtre de `c1ac88ed8` (vérifié). Mesures relues dans `k1_629.json` et `k1_629_sombre.json` :
barre d'outils 56 rayon 18 (Toit 431 × 56, Électrique 594 × 56), boutons 44 ; pile de zoom rayon 14 ; pilule à 108,88
(Panneaux, Électrique) et 420,88 à Toit (comme `Main.dc.html` l. 157), rayon 16, `.9` / `.82`, `blur(16px)` ; bulle
`rgba(12,19,53,.9)`. `k1_629_3_electrique.png` ouverte : pilule sur deux lignes, zoom dégagé.
Écarts mesurés qui restent (maquette v2 fait foi, D-ACAL-233 nomme ACAL1804) :
- Électrique : pilule 664 × 77 contre 62 de haut dans `Electrique.dc.html` l. 179 (et ≈ 450 attendus par le message même de
  `f4b4f43b8`) ; Panneaux : 505 × 62 contre ≈ 455 (3 cases contre 4).
- Ombres, lues par moi (non relevées par la trace) : pile et pilule servies `0 10px 34px rgba(12,19,53,.16), 0 1px 3px …`
  contre `0 10px 30px rgba(12,19,53,.18)` dans `Main.dc.html` l. 175 et `Electrique.dc.html` l. 179 ; bulle servie
  `0 10px 34px …,.16` contre `0 14px 36px rgba(12,19,53,.34)` (`Main.dc.html` l. 148). La barre d'outils suit la maquette.
- La largeur de la pilule dépend de son contenu (hors périmètre : ACAL1805) ; la hauteur 77 et les ombres restent à ACAL1804.

Verdict : **non cochable**. Défaut : `frontend/src/styles/calepinage/50-coque-atelier.css` (`.cal-carte-flottante`,
`.maplibregl-ctrl-group`) et `53-etape-electrique.css` (`.cel-pastille`). Geste : rejouer `k1.mjs 629` clair et sombre après
correction, pilule Électrique à 62 de haut, ombres de la maquette.

## ACAL1801 — Carte décor de l'atelier

- Bureau vu (k4) : `#rp9-map` 1440 × 900 aux trois étapes à carte, papier et pièces opaques à Résultats et Documents.
- Then « tablette et téléphone gardent leur disposition » : FAUX à l'écran. `k6_tablette_toit.png` ouverte : pilule sous le
  « + » du zoom, carte « Soleil » coupée par le panneau d'étape (« 20 déce… »). `k6_telephone_toit.png` ouverte : barre
  d'outils coupée (« Annuler » rogné, « Rétablir » absent), bulle sous le « + ». `k6_telephone_electrique.png` ouverte :
  pilule sur la pile de zoom.
- Given B2 (2 pans, 2 obstacles, 11 panneaux) non reproduit : 629 a 2 pans, 1 obstacle, 1 arbre, 6 panneaux.

Verdict : **non cochable** (défaut). Lieu : `frontend/src/styles/calepinage/56-coque-responsive.css` (blocs
`@media (min-width: 640px) and (max-width: 1279px)` l. 438 / 466 et `@media (max-width: 639px)` l. 151 / 476 ; règle exacte
non lue). Geste : après correction, `k6.mjs` à 1180 × 820 et 390 × 844 sur un toit à 2 pans et 2 obstacles.

## ACAL1835 — Tablette, étape Panneaux

- Tenu : 14 contrôles dans `#rp9-studio-inspecteur` (≤ 19) sur 608 et 625 ; panneau à droite, pas de tiroir ; cartes chiffrées
  (`k5_608_01_panneaux.png` ouverte).
- Montage : 608 porte 45 panneaux, pas 30 (Given 2004) ; aucune carte choisie, donc l'état de la maquette n'est pas atteint.
- Écarts restants contre `Tablette.dc.html` (`k5_maquette_v2.png` ouverte) : pilule 3 cases sans « De la facture » ; carte
  « Le plus de panneaux » sans 3e ligne ; languette « Replier le panneau de l'étape » absente ; barre soleil avec bornes
  6 h / 18 h ; pile de zoom 4 boutons ; 37 contrôles dans la fenêtre contre 22.

Verdict : **non cochable**. Geste : calepinage localisé de 30 panneaux dont la conception a la taille posée, WebKit
1180 × 820, planche après correction des écarts listés (ou décision qui les accepte).

## ACAL1315 — Contrôle permanent des maquettes

Fini quand : (1) la spec écrit les paires des écrans et `paires.json` ; (2) « le rapport de la lane qui construit d'après une
maquette doit citer ces paires » (ligne promise dans `frontend/src/features/calepinage/E2E_HOOKS.md`) ; preuve : verdict d'un
relecteur neuf par paire dans `docs/audits/acceptation/ACAL/<date>-<sha9>.md`.
- (1) tenu : `R89/maquettes/paires.json` = 14 écrans (v2, v1, réel, planche, trio) ; Schema rejoué seul dans
  `maquettes_schema/`. La spec ROUGE (11 échecs) est le comportement voulu par le Then (« échoue en nommant chaque libellé
  fixe manquant ») : `r1315.out` nomme les libellés. Ce rouge ne compte pas contre la tâche.
- (2) manquant : `git grep -i "cite sa paire|d'après une maquette"` dans `E2E_HOOKS.md` (1 160 lignes) : 0 ligne.
- Preuve : aucun `docs/audits/acceptation/ACAL/2026-12-06-c1ac88ed8.md` (seul `2026-12-06-1467ffc60.md`) ; les verdicts sont
  dans la trace, pas dans l'enregistrement. Deux paires sans verdict : ResultatsIncomplet et DemarrageRapide « NON ATTEINT »
  (et la spec rend « passé » sans comparer, `calepinage-maquettes.spec.js` l. 399-401).

Verdict : **non cochable**. Geste : ajouter la règle à `E2E_HOOKS.md` (défaut de la livraison), reporter un verdict par paire
dans l'enregistrement `<date>-<sha9>.md`, atteindre les états « Pour un résultat complet » et « Démarrage rapide vide »
sur une société de test.

## Tableau

| tâche | verdict | preuve | reste |
|---|---|---|---|
| ACAL1812 | sans réserve | `j1.json` e4/e5b/e6, `j1_04_refus.png`, `j1_05b_succes_2s.png`, `j1_06_recharge.png` | — |
| ACAL1836 | non cochable | `j3_reel_haut.png`, `j3_maq_v2.png` | `releveTelephone.js::cotesDuToit` lit un seul pan |
| ACAL1837 | non cochable | `j2_tel_629_20s.png`, `j2_tel_maquette_v2.png`, `r1315.out` | mention du lien hors pied ; facture/consommation ; chiffre client ≠ atelier |
| ACAL1838 | non cochable | `j2_pres_629_20s.png`, `j2_pres_maquette_v2.png` | curseur 6–18 h ; chiffre client ≠ atelier |
| ACAL1804 | non cochable | `k1_629*.json`, `k1_629_3_electrique.png` | pilule 77 contre 62 ; ombres pile/pilule/bulle |
| ACAL1801 | non cochable | `k6_tablette_toit.png`, `k6_telephone_toit.png`, `k6_telephone_electrique.png` | chevauchements tablette et téléphone |
| ACAL1835 | non cochable | `k5_608_01_panneaux.png`, `k5_maquette_v2.png` | montage 45 ≠ 30 ; écarts 1, 4, 5, 6 |
| ACAL1315 | non cochable | `maquettes/paires.json`, `r1315.out` | règle E2E_HOOKS absente ; enregistrement `<date>-<sha9>.md` ; 2 paires non atteintes |

COCHABLES: ACAL1812=preuves-R89.md
