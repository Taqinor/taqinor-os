# Lot 22, vérification e : `a-juger-04.txt` (13 tâches, traces P21, P22, P23, P28)

Vérificateur neuf, lecture seule, 05/12/2026. Worktree à ac6c858c6 (branche lot22/pan-neuf-cablage). Rien n'a été rejoué
sur la pile et aucun test n'a été lancé. Le rapport ne cite aucun montant ni aucun nom de client.

## Faits établis avant de juger
- **Aucune trace plus récente.** `grep -rl` des 13 identifiants sous `docs/audits/acceptation/ACAL/traces/` ne trouve que
  `2026-12-05/preuves-P21|P22|P23|P28.md`, plus P33 qui ne cite ACAL1835 que comme remplaçante d'ACAL1312.
  `git log` des quatre traces : dernier commit à 03:45 (5e886eae9). Les rapports antérieurs ont été commités après :
  lot12-x (P22) à 03:14, lot12-y et z (P21, P23) à 03:32, lot13-b (P28) à 03:56. Ils ont donc jugé ces traces telles
  quelles. La règle du brief s'applique : je reporte les verdicts antérieurs et je ne rejuge pas tout.
- **Code servi.** Les quatre traces ont été jouées sur la pile 2a28c75b2, bien avant la tête de lot 22. Aucune ne peut
  prouver un état postérieur.
- **Contre-vérification de ma part, captures ouvertes dans cette session :**
  - `P21/p_1520.png` : seul l'en-tête « 5 panneaux · 3,55 kWc » est visible. Aucun bandeau « Déplacer les panneaux »
    avec ses kWc.
  - `P21/h_F_1440.png` : lignes du tableau seulement. On ne voit ni l'en-tête « % du besoin », ni les cartes, ni les puces.
  - `P22/s_307_apres98.png` : on voit le champ « 98 » et le toast « 6 emplacement(s) sur 6 écarté(s) ». La note sous
    « Panneaux nécessaires » n'est pas à l'écran, le bloc « Personnaliser la disposition » non plus.
  - `P22/o5.log` : les clés lues sont `ombrage`, `acces`, `alt` et `pose`. Aucune pastille de l'étape n'est lue.
  - `P23/h_294_rac.png` : la section Raccordement est ouverte, mais la ligne « Régime de l'onduleur… » n'est pas visible.
  - `P23/k_294_relu.png` : bandeau « BROUILLON LOCAL ». Décisions est ouvert, mais la liste « arrêt rapide » n'est pas
    à l'écran.
  - `P28/s336_cli.png` : la carte héros n'a pas de chiffre (« Production : calculée à la mise à jour de la conception »).
    Le curseur va de 6 h à 18 h, avec « 20 juin ». Ce sont deux captures séparées, pas une planche.
  - `P28/f.json` : la clé `tab` existe, mais aucun verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT n'est rendu nulle part
    dans la trace.

## Tableau

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL1505 | non cochable | P21, `h_F_1440.png/.json`. Rapport antérieur : lot11/verification-preuves-lot12-y.md § ACAL1505 (RÉSERVE) | Les lignes sont non nulles, mais la capture ne montre ni les cartes ni l'en-tête « % du besoin ». Le nombre posé n'est lu qu'après. Geste : sur un lead à facture, plat 10 × 7, Expert > Panneaux, lire l'en-tête « N panneaux », ouvrir « Comparer les poses », faire une capture à 1440 × 900 avec l'en-tête « % du besoin » et les cartes, puis relire « N panneaux » |
| ACAL1520 | non cochable | P21, `p_1520.png` ouverte : pas de bandeau. Rapport antérieur : lot12-y § ACAL1520 | Le bandeau de « Déplacer les panneaux » n'est pas capturé, la sortie de p.mjs n'a pas été gardée. Geste : p.mjs avec 5 × 710 Wc, faire défiler `#rp9-layout-kwc` dans la vue, faire une capture où le bandeau et la pastille lisent 3,55 kWc, garder la sortie |
| ACAL1525 | non cochable | P21, `h_F_1440.png`, `h320.out`. Rapport antérieur : lot12-y § ACAL1525 | « Sans défilement horizontal » est mesuré dans un cadre de 338 px et non de 320 px ou moins ; la passe étroite a échoué (h320.out). La capture ne montre ni les puces ni l'en-tête. Geste : h.mjs à 1024 ou 1279 px, mesurer `scrollWidth` contre `clientWidth` du défileur, faire une capture des puces et du tableau à côté de `t3-tableau-1.png` |
| ACAL1501 | non cochable | P22, `o5.log` lu : aucune lecture de la pastille. Rapport antérieur : lot12-x § ACAL1501 | La pastille de l'étape n'est pas lue. Tout a été joué en Expert, où `parcoursGuide.js::ecranCoque` ne monte pas `EtapePanneaux.jsx`. La bande « Année 1 » n'est pas capturée. Seule tient la clause « l'ombre garde sa valeur au rechargement » (o5.log : −4 % et 97,1 % identiques sur les trois lectures). Geste : 307 en **Guidé**, étape Panneaux, lire la puce avant l'enregistrement, après rechargement et à t + 15 s, et capturer « Année 1 » |
| ACAL1515 | non cochable | P22, `l2_286_*.png`. Rapport antérieur : lot12-x § ACAL1515 | La teinte n'est pas montrée panneau par panneau (286 en jaune uniforme, 291 en crème). Le titre « Ensoleillement de chaque panneau » et la pastille ont été cherchés en Expert, où ils n'existent pas. Geste : en **Guidé**, étape Panneaux, sur un pan à accès étalé (moins de 80 % pour le plus ombragé), cliquer le titre, puis Hiver, puis Été, et faire une capture à côté de `Panneaux.dc.html` |
| ACAL1526 | non cochable | P22, `s_307_apres98.png` ouverte : note absente. Rapport antérieur : lot12-x § ACAL1526 | Il manque le cas « pose rognée » (n sur m) : sur 307 tout est écarté, sur 286 rien ne l'est. La note n'est pas capturée et rien n'a été enregistré ni rouvert. Défaut probable relevé par lot12-x (a) : `scene3d.ts::renderScene` garde un `layoutOptimalCount` périmé sous le seuil (en-tête « 6 panneaux » pour 0 posés). Geste : un pan dont le seuil 98 écarte une partie des emplacements, capturer la note, Enregistrer, recharger, capturer à nouveau |
| ACAL1530 | non cochable | P22, `s_307_apres98.png`, `w_286_deplacer.png`. Rapport antérieur : lot12-x § ACAL1530 | Le seuil n'a pas été enregistré. Le bloc n'est capturé que sur 286, où rien n'est écarté. La phrase « pourquoi indisponible » n'a pas été lue et la réouverture n'a pas été jouée. Geste : 307, seuil 98, Enregistrer, recharger, Expert > Panneaux, faire une capture du bloc et de sa phrase |
| ACAL1533 | non cochable | P22 (lignes lues seulement). Rapport antérieur : lot12-x § ACAL1533 | Aucun clic sur la ligne Portrait, alors que c'est le When de la tâche. Geste : un pan avec cheminée où les deux sens posent plus de 0 panneau, capturer avant, cliquer « Portrait : n panneaux », relire le nombre posé, la ligne marquée et « Marge de rive », capturer après |
| ACAL1512 | non cochable | P23, `h_294_rac.png` ouverte : ligne « Régime… » hors champ. Rapport antérieur : lot12-z (RÉSERVE) | Le serveur est vérifié par lot12-z (`GET raccordement/` : bloquant, source « saisie — phases »). En revanche, la phrase à l'écran n'existe que dans un `innerText` imprimé en console, et la comparaison avec `evaluer-electrique` n'a pas été gardée. Geste : 294, Électrique > Réglages avancés > Raccordement, faire défiler jusqu'à « Régime de l'onduleur face au branchement », capturer et garder la réponse de `POST evaluer-electrique/` dans un fichier |
| ACAL1550 | non cochable | P23, `k_294_relu.png` ouverte : brouillon, liste hors champ. Rapport antérieur : lot12-z (RÉSERVE) | La clé `arret_rapide = "oui"` est lue par lot12-z via GET. La relecture à l'écran n'est pas capturée : « oui » vient d'un `inputValue` imprimé en console. Geste : recharger 294, ouvrir Décisions, faire une capture de la liste avec « Oui », joindre `GET entree-electrique/` |
| ACAL1826 | non cochable | P28, `dr_reel.png`, `dr_maq.png`, `dr_meas.json`. Rapport antérieur : lot11/verification-preuves-lot13-b.md § ACAL1826 | Pas de planche v1 \| v2 \| réel et pas de verdict d'un relecteur neuf, alors que la Preuve en direct l'impose (« sans ce verdict la tâche reste … due »). L'état n'est pas le même des deux côtés (profil appliqué contre Vide). Les écarts 3, 5 et 7 ne sont ni mesurés ni chiffrés. Geste : `frontend/e2e/calepinage-maquettes.spec.js` à la tête sur `/calepinage/reglages/demarrage-rapide` à 1440 × 900, mesurer valeurs, pastille, fond et commandes, puis verdict d'un relecteur neuf |
| ACAL1835 | non cochable | P28, `tab_reel.png`, `tab_maq.png`, `f.json`. Rapport antérieur : lot13-b § ACAL1835 | Ni planche ni verdict. Les cartes sont vides parce que la conception du lead (4,29 kWc) diffère de la pose (21,45). Le K6 (19 contrôles visibles au plus) n'est pas confronté (f.json compte 39 sur toute la page). `56-coque-responsive.css` a changé depuis 2a28c75b2. Geste : rejouer à la tête dans WebKit 1180 × 820 tactile, sur 30 panneaux avec une conception de la taille de la pose, planche, écarts 1 à 6 mesurés, contrôles comptés selon la spec, verdict d'un relecteur neuf |
| ACAL1838 | non cochable | P28, `s336_cli.png` ouverte, `cli_maq.png`. Rapport antérieur : lot13-b § ACAL1838 | Ni planche v2 \| réel ni verdict. Carte héros sans chiffre, sans « Estimation » et sans mention du devis (même cause de montage). Curseur de 6 h à 18 h et « 20 juin » contre 6 h à 21 h et « 21 juin » : écart non listé par la trace. « Aucun prix » est tenu. Geste : rejouer à la tête avec un calepinage simulé dont la conception a la taille de la pose, à 1440 × 900 à la souris, planche v2 \| réel, écarts 1 à 5 mesurés, verdict d'un relecteur neuf |

## Observation (sans verdict, non vérifiée au code)
- `P22/o5.log`, calepinage 307 : la note « pose » passe de « 6 posés / 6 cible. » avant l'enregistrement à « 6 posés / 8 cible
  (Factures du lead) · 2 de moins que la cible. » après rechargement, sans geste entre les deux. La cible du besoin
  change donc à la réouverture. À rapprocher d'ACAL1526 (« identique après réouverture »). Je n'en ai pas cherché la cause.

## Non couvert
Aucun rejeu sur la pile. Aucun test lancé ou lu, car aucune clause n'est « non rejouable » au sens de D-ACAL-183 et aucune
des trois décisions du 06/12 ne touche ces 13 tâches. Je n'ai pas rouvert `tab_reel.png`, `tab_maq.png`, `dr_*.png`,
`l2_*.png` ni `w_286_*.png` (lot13-b et lot12-x les ont ouvertes). Les défauts de lot12-x (a) et (b) n'ont pas été
reconfirmés à la tête de lot 22.

COCHABLES:
