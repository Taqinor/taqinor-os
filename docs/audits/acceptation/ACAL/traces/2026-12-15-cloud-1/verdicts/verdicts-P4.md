# Verdicts P4 : vérificateur neuf, 2026-12-15 (pile 2, Chromium, faux PVGIS, carte sur fond de repli)

Lecture seule. Chaque capture citée a été ouverte avec l'outil Read. Chaque test cité a été retrouvé par Grep dans `/home/user/pile/frontend` (origin/dev-lot25). Je ne juge aucun chiffre de production.

| ID | Verdict | Une phrase |
|---|---|---|
| ACAL1840 | NON COCHABLE | Seul l'état complet (« Simulation à jour ») et un état sans simulation ont été joués ; l'état « résultat incomplet ⇒ Estimation de la pose » n'a pas été atteint (reprise prévue). |
| ACAL1617 | NON COCHABLE | La largeur Expert est tenue (1316 px, aucun débordement, Toit à 384 px), mais il manque les tuiles VAN/TRI/LCOE (aucun devis lié), le graphe d'écrêtage et la comparaison avec `Resultats.dc.html`. |
| ACAL1725 | SANS RÉSERVE | Les quatre groupes sont visibles à 1440 × 900, ceux sans point sont repliés avec leur compte, et le défilement interne vaut 0 sur toute la chaîne. |
| ACAL1906 | POSTE | Tenu sous Chromium sans tactile (44 px, `elementFromPoint` haut/milieu/bas = le curseur, atelier et client) ; la clause exige WebKit. |
| ACAL1908 | SANS RÉSERVE | `scrollTop` forcé à 99999 se relit 0 sur `main` et sur `scrollingElement` ; seul le tableau défile. |
| ACAL1958 | NON COCHABLE | Bouton présent et menant à Documents à l'état complet, au gabarit de la maquette v2 (330 × hauteur de ligne) ; les états incomplet et avant simulation n'ont pas été atteints. |
| ACAL1986 | AVEC TEST NOMMÉ | Un seul trait doré, les faits neutres soutenus, distincts des « à venir », aux étapes 1 à 3 en clair et en sombre ; les cinq étapes reposent sur `EtapeToit.test.jsx::ACAL2003`. |
| ACAL1427 | NON COCHABLE | L'état « fiche incomplète » n'a pas été atteint (croquis absent : c'est le vrai schéma qui s'affiche) ; ce n'est pas un cas POSTE. |
| ACAL1806 (rejugé) | NON COCHABLE | Sur les 15 libellés manquants, 12 viennent de l'état de la démo et 3 sont de vrais écarts face à la v2 (« Retour aux calepinages », « Outils de dessin », « Tracer un pan »). |

Défauts : aucun (voir les constats en fin de fichier).

---

## ACAL1840 : NON COCHABLE
- Clause « résultat incomplet (P50 borne haute) ⇒ une seule tuile, dite « Estimation de la pose », aucune borne haute » : **non montrée**. Le calepinage 50 est à l'état complet : la pilule « Simulation à jour » apparaît dans `captures/ACAL1840-bureau.png` et `ACAL1840-tel.png`, et l'en-tête de l'atelier dit « Simulation à jour · 19:07 » dans `ACAL1958-50-resultats.png`. Le code passe par la branche `simulationDuDocument` (`client/vueClient.helpers.js::tuilesClient` l.191-198), pas par la branche « Estimation de la pose » (l.206-212).
- Montré pour l'état complet, à 1440 × 900 et à 390 × 844 : une seule tuile kWh (`ACAL1840-bureau.json` / `-tel.json` : un seul `client-tuile-kwh`, `motsInterdits: false`), aucun « au plus » ni « borne haute ».
- État sans simulation (`ACAL1840-sanssim-bureau.png`) : aucune tuile kWh. On lit « 6 panneaux / Production : calculée à la mise à jour de la conception. ». C'est la règle B1 du code (`tuilesClient` l.202-204, `PRODUCTION_A_LA_MISE_A_JOUR` l.130) : la conception du lead (4 panneaux) n'a pas la taille de la pose (6). Cet écran ne montre donc pas non plus « Estimation de la pose ».
- Tests retrouvés : `client/VueClient.test.jsx` l.581 « tuilesClient : sans simulation à jour, production et part de la conception servie… » et l.672 « 3D : la production est celle de la conception… ».
- Reste : il faut jouer l'état incomplet sur un calepinage dont la conception a la taille de la pose (reprise prévue).

## ACAL1617 : NON COCHABLE
- Pleine largeur en Expert sur Production, Pertes, Économie et Batterie : **montré**. `ACAL1617.json` donne `panneauEtape` x108 w1316, flex `1 1 auto`, sw = cw dans les quatre onglets. Captures : `ACAL1617-production.png`, `-pertes.png`, `-economie.png`, `-batterie.png`.
- Tuiles Production sans coupure : **montré** (`-production.png`). `cal236-panneau` sw = cw = 1220, donc le 1272 > 1220 de R44 a disparu.
- Tableau « Par pan » : **mesuré** seulement (`cal236-par-pan` sw = cw = 1188) ; aucune capture ne montre le tableau.
- Onglets des autres étapes : la carte reste (`-toit.png` : panneau à 1040, w384, flex `0 0 auto`).
- **Manque** :
  1. Les tuiles VAN / TRI / LCOE. L'onglet Économie affiche « Aucun devis lié à ce calepinage… », même après « Générer le devis » (`-economie-devis.png`, `-apres-generer-devis.png`).
  2. Le graphe d'écrêtage. Seul le mot « Écrêtage » apparaît dans le texte de l'onglet Pertes ; aucune mesure ni capture du graphe.
  3. Les captures à côté de `Resultats.dc.html`, que le texte demande (PA2.4), n'ont pas été faites.

## ACAL1725 : SANS RÉSERVE
- « Chaque groupe visible, groupes à 0 point repliés avec leur compte » : `captures/ACAL1725-documents.png`. On y voit Électrique (5 à régler + « Autres contrôles — 4 bons ») et Résultats (1 à régler + « Autres contrôles — 2 bons · 3 pour information ») dépliés, puis « Toit — 5 bons · 1 pour information » et « Panneaux — 2 bons · 1 pour information » repliés. La dernière ligne occupe y 855-896 pour une fenêtre de 900 (`ACAL1725.json`).
- « Aucun défilement interne » : `ACAL1725.json` et `ACAL1725b.json` donnent un écart sh − ch de 0 de `cal-pret-groupes` jusqu'à `.cdoc-ecran`, sans `height` ni `max-height` en ligne. Le seul défileur est la page (`cal-coque-plein`, 213 px), et les 6 points à régler se voient sans y toucher.
- Comportement : `commun/PretAEnvoyer.test.jsx` l.539 `describe('PretAEnvoyer par étape — quinze contrôles sans défilement interne (ACAL1725)')`, retrouvé.
- Note : la pile compte 19 contrôles et non 15. C'est un cas plus chargé que celui du texte, et il tient. Le libellé « Documents » du rail déborde de sa pastille : constat hors clause.

## ACAL1906 : POSTE
- Vu en Chromium 390 × 844, sans `hasTouch` (`ACAL1906.json`, `pointer: false`) :
  - atelier : `.cal-pan-heure` 178 × 44 ;
  - client : 165 × 44 (même classe, voir la ligne du verdict des tests) ;
  - pour les deux : `elementFromPoint` en haut, au milieu et en bas = l'input ; padding 19 px avec `background-clip: content-box`, donc une piste de 6 px (`ACAL1906-1-atelier-panneaux.png`, `-2-client.png` : trait fin).
- Tests retrouvés : `EtapePanneaux.test.jsx` l.1761 et `VueClient.test.jsx` l.364.
- Geste au poste : Safari sur iPhone, 390 × 844, étape Panneaux puis « Montrer au client ». Mesurer `getBoundingClientRect().height` ≥ 44 sur `.cal-pan-heure[aria-label="Heure du soleil"]` et vérifier `elementFromPoint` à top + 2 et à bottom − 2 dans les deux vues. Glisser au doigt sur le bord haut de la zone.

## ACAL1908 : SANS RÉSERVE
- `ACAL1908.json` :
  - `main` : sh = ch = 812, `scrollTop` forcé relu 0 ;
  - `scrollingElement` : sh = ch = 900, relu 0 ; `body` 0 ;
  - seul défileur : `SECTION.relative overflow-auto` (1184 × 581) ;
  - racine `fixed` y0 h900 ; thème clair.
- Captures `ACAL1908-1-avant.png` et `-2-apres-scroll.png` : identiques, tableau rempli.
- Texte périmé, déjà signalé par la ligne des tests : `.layout-content` n'existe plus sur cette route plein écran. La mesure a été prise sur les défileurs réels.

## ACAL1958 : NON COCHABLE
- État complet : **montré** sur deux calepinages (`ACAL1958-50-resultats.png`, `-51-resultats.png`). Bouton or « Préparer les documents → » de 330 × 104 (`ACAL1958.json`), actif. Le clic mène à Documents (`ACAL1958-50-apres-clic.png`).
- Gabarit : la maquette v2 `Resultats.dc.html` l.231 déclare `width: 330px` sans hauteur, et le bouton s'étire à la hauteur de la ligne du pied (`maq/Resultats-v2.png` : ≈ 330 × 104). Le réel est donc conforme à la v2 (D-ACAL-233). Le « 340 × 52 » du texte ne correspond pas à la maquette qui fait foi : à corriger dans le texte, pas dans l'écran.
- **Manque** : les états incomplet (2043) et avant simulation (2042) n'ont pas été atteints à l'écran (reprise prévue). `ResultatsIncomplet.dc.html` n'a aucun bouton « Préparer » (grep : 0) : dans ces états, le gabarit se juge contre `Resultats.dc.html`. Sans phrase de durée, le pied y est peut-être moins haut : la mesure reste à prendre.
- Tests retrouvés : `EtapeResultats.test.jsx` l.555 (incomplet ; le titre dit « sans tuiles ni pied », mais les l.567-570 affirment la présence du pied et du bouton : titre périmé), l.811-831 (avant simulation) et l.214 (pied → Documents).

## ACAL1986 : AVEC TEST NOMMÉ (`frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.test.jsx::ACAL2003 — aux cinq étapes, un seul trait est doré : celui de l’étape courante`, l.1022, retrouvé)
- Given « étapes 1, 2 et 4 faites, étape 1 » : `ACAL1986-clair.json` donne les traits [actif rgb(226,181,74), fait rgb(190,187,176), à venir rgb(235,233,226), fait, à venir]. `captures/ACAL1986-clair-1-toit.png` : un seul trait or, les traits 2 et 4 gris soutenu, les traits 3 et 5 clairs.
- Sombre (`ACAL1986-sombre.json`, `-sombre-1-toit.png`) : fait rgba(255,255,255,.34), à venir .1, un seul or.
- Étapes 2 et 3 : un seul or, au rang courant (JSON des deux thèmes ; `-sombre-3-electrique.png` regardée).
- Étapes 4 et 5 : non jouées à l'écran ; elles sont portées par le test nommé (n = 1..5).
- Maquette `ACAL1986-maquette-main.png` : seul le trait 1 est or. Le réel est conforme sur l'or. Les traits faits ne sont pas comparables : la maquette n'en a aucun.

## ACAL1427 : NON COCHABLE
- Clause « fiche incomplète ⇒ croquis à libellés ≥ 12 px en colonne, légende « Croquis de principe, sans valeur » » : **non montrée**. `acal1028-croquis` = 0 sur les calepinages 50 et 51 (`ACAL1427-clair.json`, `-clair-51.json` : `croq: 0`, `mesure: null`). C'est le vrai schéma qui s'affiche (`ACAL1427-clair-schema.png`, `-sombre-schema.png`).
- Je ne retiens pas POSTE : une fiche incomplète est un état de données, qu'on peut obtenir sur la démo (onduleur ou module sans fiche complète). Reste : rejouer dans cet état, mesurer les cinq libellés en clair et en sombre, puis comparer à `Schema.dc.html`.
- Test retrouvé : `SchemaUnifilairePanel.test.jsx` l.231-249 (`acal1028-croquis`, `text-sm`, `flex-col`).
- Constat hors périmètre : le vrai schéma, dans le panneau de ≈ 270 px, est une bande illisible (textes ≈ 4 px) ; une note renvoie à la vue agrandie.

## ACAL1806 (rejugé) : NON COCHABLE
Question posée : les 15 libellés v2 manquants (`captures/ACAL1806-reprise-Main-trio.png`, `ACAL1806-reprise-Main-reel.txt`) sont-ils un écart de l'écran ou un effet de l'état de la démo ?

**Effet de l'état (12)** : ces libellés existent dans le produit et s'affichent sur un écran chargé (`captures/ACAL1986-clair-1-toit.png`, calepinage 50, toit tracé, fond de repli).
- « Surface du toit », « Pans », « Besoin d'après la facture » : la carte d'indicateurs est visible en haut.
- « Plat », « 2 pans », « 4 pans », « En L », « En T », « Tracé libre » : la grille « Forme » est visible. Sur la planche, « Forme » est rendu sans ses boutons, Longueur et Largeur sont vides, et le bandeau dit « Carte indisponible : la clé MapTiler n'est pas configurée ».
- « Zoomer », « Dézoomer » : ces noms sont posés sur les contrôles maplibre (`atelier/BuilderCarte.jsx` l.12 `NOMS_ZOOM`), absents quand la carte est refusée. Les + et − se voient sur l'écran chargé.
- « Enregistré à » : le réel de la planche dit « Enregistrer le calepinage » (scène non enregistrée) ; l'écran chargé dit « Enregistré à 19:07 ». C'est un état d'écran (`atelier/BarreEnregistrement.jsx` l.21).

**Écart réel face à la v2 (3)** : ces libellés manquent quel que soit l'état. `grep -rn "Retour aux calepinages\|Outils de dessin\|Tracer un pan" frontend/src` (hors tests) ne trouve rien.
- « Retour aux calepinages » : dans `Main.dc.html`, c'est l'`aria-label` d'un lien icône seule (`<a href="#" aria-label="Retour aux calepinages">`). Le réel affiche le texte « ‹ Calepinages » (`atelier/coque/BarreProjet.jsx` l.8/59), sans ce nom. L'écart se voit : la v2 n'a que la flèche, le réel ajoute un mot.
- « Outils de dessin » : la v2 a `role="toolbar" aria-label="Outils de dessin"` ; le réel a `aria-label="Outils du plan"` (`atelier/coque/etapes/EtapeToit.jsx` l.353).
- « Tracer un pan » : la v2 a `aria-label="Tracer un pan"` ; le réel a « Tracer un contour » sans toit et « Ajouter un pan » avec un toit (`EtapeToit.jsx` l.357-360).

**Conséquences**
- Même sur un écran chargé, la planche Main sortira rouge avec ces 3 libellés. La spec fait alors son office : la clause « un libellé fixe de la v2 absent la fait échouer » est montrée. La correction relève des tâches d'écran (ACAL1825-1839, hors périmètre d'ACAL1806), ou d'un `acceptes_absents` avec sa raison si l'écart est voulu.
- ACAL1806 reste NON COCHABLE pour deux raisons :
  1. La planche Main n'a toujours pas été prise sur un écran chargé : carte refusée, alors que la planche annonce « État atteint ».
  2. Le « test utilisateur de la partie 2 » n'est pas un geste d'écran.

---

## Constats (hors verdict)
- **C-P4-1 (ACAL1806)** : la spec écrit « État atteint : l'écran réel est dans l'état de la maquette » sur un écran qui montre « Carte indisponible », une grille de formes vide et des dimensions vides. Cause : `calepinage-maquettes.spec.js` l.330-339 ne teste que `etat_ancre` et l'état de la simulation du banc, jamais le bandeau de carte refusée. Ce n'est pas un défaut au sens strict : la carte manque à cause de la pile hors ligne, pas d'un état métier inatteignable. Mais la planche peut mentir sur son état.
- **C-P4-2** : un disque blanc parasite apparaît au bord droit de la vue client à 390 px (`ACAL1906-2-client.png`, ≈ x352 y258).
- **C-P4-3** : rail et barre de progression ne s'accordent pas sur le calepinage 50. Le rail dit Résultats « en cours, 1 à régler » ; la barre marque l'étape 4 « fait » (`ACAL1986-clair.json`). À trancher par une tâche (lecture du parcours).
- **C-P4-4** : le libellé actif « Documents » du rail déborde de sa pastille (`ACAL1725-documents.png`).
- **C-P4-5 (texte)** : ACAL1958 demande « 340 × 52 », alors que la v2 (qui fait foi) donne 330 de large et la hauteur de la ligne.
