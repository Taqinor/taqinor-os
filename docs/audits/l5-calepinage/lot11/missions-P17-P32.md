# Ordres de mission de rejeu en direct, lots P17 à P32 (regroupés)

Source : `preuves-dues-lots-precedents.md` section (b), lignes des tâches lues dans `docs/plans/PLAN_AUDIT_*.md`. Les 141 tâches de P17 à P32 sont reprises : 106 sont regroupées en 13 lots (renumérotés P17 à P29 ; P30 à P32 n'existent plus), 35 sortent à part (fin de fichier). Les clauses sont celles de « fini quand », « Given / When / Then » et « Preuve en direct » du plan. Les chiffres d'exemple (kWh, m², nombre de panneaux) sont ceux du plan, à relire à l'écran ; aucun montant ni nom de client n'est repris.

Conventions : « B2 » = calepinage de revue à 2 pans, 2 obstacles, 11 panneaux. Un numéro seul (1931, 1742...) = identifiant de calepinage de la pile de revue, cité par le plan. Taille par défaut 1440 × 900, thème clair. « Relecteur neuf » = verdict FIDÈLE / PROCHE / ÉLOIGNÉ demandé par la tâche. La pile de revue n'a pas de photo aérienne (clé factice) : aucune clause de lisibilité sur photo ne se juge là.

Éléments introuvables par `git grep -F` (à signaler au relecteur) : ÉLÉMENT INTROUVABLE : `--cal-carte-fond` (ACAL1977 ; `BuilderCarte.jsx` pose encore `bg-muted` sur la carte) ; ÉLÉMENT INTROUVABLE : `.cal-etape-pied` (ACAL1976 ; la classe réelle est `cal-panneau-etape-pied`, `PanneauEtape.jsx`) ; ÉLÉMENT INTROUVABLE : « Simuler la pose » (ACAL1956 ; aucun libellé de ce nom dans `frontend/src` ni `apps/calepinage`, le bouton existant s'appelle « Simuler » / « Relancer »).

---

### P17
Montages : calepinage B2 (2 pans), 1440 × 900 en thème clair PUIS sombre, étapes Toit / Panneaux / Électrique / Résultats / Documents, sans imagerie ; ACAL1941 demande en plus la vue téléphone (`.cal-tel`) et la vue client (`.cal-client`).

**ACAL1801 — Carte décor de l'atelier**
1. À 1440 × 900 `#rp9-map` mesure 1 440 × 900 sur les trois étapes à carte et le contour du toit tient entier (aucun sommet sous le rail, le bandeau ni le panneau).
2. Sur Résultats et Documents le fond est `--cal-papier` et les pièces sont opaques.
3. Tablette et téléphone gardent leur disposition.
Où : `/calepinage/<id>`, étapes Toit à Documents. Piège : preuve = planche v1 | v2 | réel avec verdict d'un relecteur neuf, sinon la tâche reste « preuve due » ; maquettes `Main`, `ToitSombre`, `Panneaux`, `Electrique`.

**ACAL1802 — Bleu nuit actif, or sur la seule action suivante**
1. Étape active du rail, tuile « 2 pans », segment « Paysage », bouton `rp9` enfoncé : fond `--cal-actif`, texte clair ; « Générer le devis » bleu nuit.
2. Un seul aplat `--cal-action` par écran (le bouton d'étape) ; boutons 11-12 px de rayon, champs 8-10 px.
3. Étape faite : pastille verte cochée ; étape « N à régler » : pastille or ; la garde le vérifie.
Où : atelier Guidé puis Expert › Toit (outil « Obstacle polygonal » enfoncé), clair et sombre. Piège : même planche v1 | v2 | réel.

**ACAL1803 — Tête et pied du panneau d'étape**
1. Cinq traits `data-testid="cal-progression-etapes"` (fait / actif / à venir lus du parcours).
2. « Étape n sur 5 » 12 px, titre Archivo 24 px.
3. Bouton d'étape 340 × 52, rayon 14, police 15/700, ombre dorée, sur les cinq étapes.
Où : panneau d'étape, étapes Toit, Panneaux, Électrique puis Résultats et Documents. Piège : même planche.

**ACAL1804 — Pièces posées sur la carte**
1. Barre d'outils 56 px, rayon 18, boutons 44 × 44.
2. Pile zoom + boussole rayon 14 ; pilule de chiffres à 16 px du rail et du bandeau, rayon 16, fond blanc 90 % (sombre bleu nuit 82 %) floutée.
3. Bulle de consigne fond `--cal-actif`, texte clair ; ombre `--cal-ombre-flottante` sur les quatre.
Où : étapes Toit, Panneaux, Électrique, clair et sombre. Piège : même planche.

**ACAL1941 — Archivo en tête de pile**
1. `font-family` calculée du titre commence par Archivo dans `.cal-coque`, `.cal-tel`, `.cal-client`.
2. Les boutons d'étape l'utilisent aussi ; clair et sombre.
Où : atelier, vue téléphone, vue client (`getComputedStyle`). Piège : le constat d'origine disait « Noto Sans Arabic » en tête et les portées `.cal-tel` et `.cal-client` jamais lues ; lire les trois, pas seulement l'atelier. Le chargement de la police est hors périmètre.

**ACAL1977 — Fond de carte sombre**
1. Thème sombre, sans imagerie : le fond neutre de la carte est de teinte nuit, plus de plaque gris clair sous la coque.
2. Vrai sur Toit, Panneaux, Électrique (jeton `--cal-carte-fond`).
Où : calepinage 2030, sombre, 1440 × 900, à côté de `ToitSombre.dc.html`. Piège : ÉLÉMENT INTROUVABLE : `--cal-carte-fond` ; `BuilderCarte.jsx` pose toujours `bg-muted` : s'attendre à un constat « non fait ».

**ACAL1986 — Barre de progression = étape courante**
1. Aux cinq étapes, seul le trait de l'étape courante est doré.
2. Étapes faites en neutre soutenu, les autres en clair ; sur un calepinage aux étapes 1, 2 et 4 faites, étape 1 ouverte : un seul trait doré.
Où : panneau d'étape, à côté de `Main.dc.html`. Piège : aucun nommé.

**ACAL2042 — Contour du toit choisi en or, poignées de coin**
1. Toit plat 12,4 × 8,1 m (calepinage 1927), étape Toit, vue Plan, outil Sélection : contour en trait or plein de 2 px.
2. Quatre coins avec poignée ronde à fond de surface et filet or, en clair et en sombre.
3. Aucun sommet du document ne bouge.
Où : étape Toit, Plan, captures à côté de `Main` et `ToitSombre`. Piège : les poignées de milieu de bord de la maquette sont hors périmètre (pas de donnée servie).

### P18
Montages : calepinage 1931 (deux pans, cheminée, poteau, arbre), mode Expert / onglet Avancé, 1440 × 900, clair et sombre ; ACAL1820 en 3D (vue 3D).

**ACAL1441 — Carte « Obstacle sélectionné »**
1. Le titre vient en tête.
2. − et + mesurent 44 × 44 px, × Supprimer 44 px de haut.
3. La phrase de dégagement est en texte courant sur une ligne en 14 px, sans écraser les boutons.
Où : étape Toit, obstacle (cheminée) sélectionné, clair et sombre, à côté de `Main.dc.html`. Piège : aucun.

**ACAL1443 — Champs date de la photo et Plan importé**
1. Chaque champ a bordure, fond de champ et 44 px de haut.
2. Le sélecteur de fichier est un bouton français « Choisir un fichier ».
3. Les titres de section ne sont pas coupés.
Où : Expert (date de la photo) et onglet Plan importé, clair et sombre. Piège : aucun.

**ACAL1444 — Diagramme de la course du soleil**
1. Le diagramme fait au moins 200 px de haut.
2. Libellés rendus à 12 px au moins.
3. Axe vertical gradué en degrés (0, 30, 60, 90).
Où : onglet « Course du soleil » (cheminée, poteau, arbre), clair et sombre. Piège : aucun.

**ACAL1407 — Perte d'ombrage annuelle cohérente**
1. Ombre de 30 m tracée puis « Effacer les ombres » puis poteau de 8 m à 6 m du toit : la perte affichée est celle du seul poteau (quelques %).
2. Identique dans la note d'ombrage, la ligne « Année 1 » de « Dans la durée » et l'estimation d'Avancé.
3. Cohérente avec l'accès solaire du pan.
Où : calepinage 1931, Expert/Avancé. Piège : la décision D-ACAL-83 est répondue et la correction change la matrice d'ombrage (clé imprimée du devis) : ne pas conclure sur un devis déjà envoyé.

**ACAL1408 — Carte d'accès solaire colorée en vue Plan**
1. Bouton « Ensoleillement de chaque panneau » : les panneaux prennent la rampe bleu nuit → or de la légende ; le plus ombragé nettement plus sombre.
2. Décocher remet la teinte d'origine.
Où : calepinage 1931, étape Panneaux, vue Plan puis 3D, cheminée de 3 m posée, capture 1440 × 900. Piège : en 3D logicielle les panneaux peuvent rester noirs (voir ACAL1984, à part).

**ACAL1438 — Expert partagé entre composants**
1. Guidé, panneau Image HD : un clic sur « Expert » fait apparaître « Exporter la 3D (glTF) » et « Vidéo 10 s » sans recharger.
2. Un clic sur « Guidé » les retire.
Où : Avancé > Image HD. Piège : aucun.

**ACAL1739 — Un seul chiffre d'inclinaison**
1. Calepinage 1899, pente confirmée 22°, rail Avancé : « Inclinaison : Recommandé 29° » ne s'affiche plus au-dessus de « Inclinaison appliquée : 22° ».
2. Curseur et recommandation réservés à un toit plat.
Où : Avancé, panneau Inclinaison. Piège : aucun.

**ACAL1820 — Ombre portée de l'obstacle selon l'heure**
1. Obstacle de 3 m (B2), 3D, soleil à 12 h puis 16 h (20 décembre) : ombre portée sur le toit, de direction et longueur différentes.
2. `prefers-reduced-motion` : changement sans animation.
Où : B2, étape Panneaux, vue 3D, captures côte à côte. Piège : rendu WebGL logiciel possible sur la pile ; la clause d'ombre se juge sur la géométrie, pas la couleur.

### P19
Montages : calepinage NEUF sans contour (vide) puis toit plat 9 × 7 m tracé à la main (1 pan), lead avec épingle, Guidé puis Expert, thème clair 1440 × 900 ; pas de simulation.

**ACAL1410 — Champ d'adresse en Guidé**
1. Calepinage neuf en Guidé, étape Toit : un champ d'adresse flottant (44 px, bouton Localiser) est visible tant qu'aucun toit n'est tracé.
2. Il disparaît dès qu'un contour est fermé ; rien ne change en Expert.
Où : étape Toit ; taper « Agadir », Localiser, la carte se centre ; à côté de `Main.dc.html`. Piège : aucun.

**ACAL1422 — Plan conservé et toit cadré après « Terminer le tracé »**
1. Toit de 9 × 7 m tracé zoomé puis « Terminer le tracé » (ou « Créer le toit » 12,4 × 8,6) : la carte reste en Plan.
2. Le toit remplit au moins 40 % de la largeur ; les coins restent saisissables.
3. Barre d'état « Toit créé : 12,4 × 8,6 m. » avec virgules ; double-clic et bouton donnent le même geste.
Où : étape Toit, mesurer la largeur du toit avant/après. Piège : thème sombre et tablette non joués au tour précédent (preuve à rejouer).

**ACAL1423 — Épingle du lead après « Effacer »**
1. Toit fermé (épingle masquée), « Effacer » + confirmer : l'épingle du lead redevient visible à son emplacement.
2. Le document garde `pin` et `pinSource` ; un nouveau tracé la masque à la fermeture.
Où : compter `.maplibregl-marker` avant/après. Piège : lead qui porte une épingle indispensable.

**ACAL1428 — « Confirmer » la pente d'un toit juste créé**
1. Toit créé par dimensions 12,4 × 8,6, pente 22° « À confirmer », non enregistré : « Confirmer » fait disparaître « À confirmer » dans le pan vivant.
2. Aucun message « Enregistrez d'abord » ; le prochain Enregistrer écrit `pitchSource` ; confirmée après rechargement.
Où : carte pente, étape Toit. Piège : aucun.

**ACAL1429 — Pente d'un tracé libre à confirmer**
1. Toit tracé 4 clics + double-clic sans forme : « Toit plat » avec pastille « À confirmer » et deux actions.
2. « Confirmer » écrit `pitchSource {mode: 'plat'}` et `pitchDeg: 0` ; « Je ne la connais pas » n'écrit rien et le dit.
Où : carte pente, Enregistrer puis recharger, à côté de `Main.dc.html`. Piège : aucun.

**ACAL1420 — Surface d'un pan tracé à la main dans le tableau « Site »**
1. Toit 9 × 7 m fermé : la ligne du pan et le total disent 61 m².
2. Aucune mention « contour du pan non tracé » ; un pan réellement sans contour la garde.
Où : Expert, tableau « Site — pans de toit et surfaces de pose ». Piège : aucun.

**ACAL1431 — « Existant 2019 »**
1. Pan coché « existant », année 2019 : la liste des pans ET le tableau de stats montrent « · Existant 2019 ».
2. Sans année : « année non saisie ».
Où : liste des pans, tableau de stats. Piège : la réouverture d'un pan existant est une autre tâche (ACAL1404).

**ACAL1901 — Annuler / Rétablir de la barre du plan**
1. Coin de toit glissé (70 → 91 m²), clic Annuler : 70 m² ; Rétablir : 91 m² ; le dessin suit comme Ctrl+Z / Ctrl+Y.
2. Idem après la pose d'un obstacle.
Où : plat 10 × 7 (calepinage 2045), Guidé, étape Toit, vue Plan. Piège : aucun.

**ACAL1920 — Aucun refus affiché à l'ouverture**
1. Calepinage avec un « Pan existant » enregistré, rouvert sans geste : la barre d'état est vide.
2. Sur un geste refusé elle dit le motif.
Où : calepinage 2050 rouvert. Piège : aucun.

### P20
Montages : calepinage à 2, 3 ou 4 pans (B2 / 1931 / 1943 / « 3 pans » de la revue), Toit puis Panneaux, mode Expert, 1440 × 900 ; ACAL1445 en clair et sombre ; ACAL1411 avec une visite validée ; ACAL1412 sur un lead sans devis.

**ACAL1345 — Choisir un pan n'écrit aucun brouillon**
1. Document à trois pans : choisir le pan 2, le pan 3, revenir au 1 : même empreinte, état « Enregistré ».
2. Aucun PUT/POST/PATCH du calepinage au réseau relevé.
Où : liste des pans ; réseau du navigateur ; calepinage à trois pans à créer par la fixture des exemples. Piège : si l'empreinte change, `activeAreaId` et `outline` doivent rejoindre `CLES_VUE_DOCUMENT` sans altérer le vrai « Enregistrer ».

**ACAL1411 — « Comparaison à faire à la main : deux pans »**
1. Visite validée à 30° face à un toit de deux pans à 22° : le bandeau dit « Comparaison à faire à la main : ce toit a deux pans, la visite n'a qu'un jeu de mesures ».
2. Le tableau garde les valeurs de la visite.
3. « Aucun écart mesurable » seulement pour une comparaison faite et nulle.
Où : `/calepinage/1943?onglet=reprise-visite`. Piège : l'accès à l'onglet par le menu est à reproduire d'abord (hors périmètre).

**ACAL1412 — Un seul chiffrage du contour champ au sol**
1. Zone 1 tracée, « + Ajouter une zone », contour tracé en genre « Champ au sol », « Enregistrer le contour tracé » : Documents liste Zone 1 et « Champ au sol 1 » seulement.
2. Barre d'état « Le tracé est devenu la surface Champ au sol 1 — Annuler le défait » ; Annuler rétablit le pan.
3. Le devis par défaut chiffre 56 modules, pas 106.
Où : lead sans devis, étape Documents, Générer. Piège : « Générer » écrit un devis sur la pile de revue ; la composition du devis est hors périmètre.

**ACAL1442 — Panneau Expert de l'étape Toit**
1. Étiquettes au-dessus des champs ; « Retrait d'acrotère » n'écrase plus sa valeur.
2. Les quatre boutons d'environnement tiennent sur deux lignes ; totaux et boutons de la liste des pans ne se chevauchent pas (cibles ≥ 44 px).
Où : calepinage 1931 à deux pans, Expert, Toit, clair et sombre. Piège : aucun.

**ACAL1445 — Étape Toit face aux maquettes Main et ToitSombre**
1. Chaque écart restant (bulle de consigne tant qu'aucun coin n'est déplacé, boussole, bloc Soleil, pastille de fond, « Je ne la connais pas » sur une ligne, panneaux posés masqués) est corrigé ou nommé.
2. Verdict FIDÈLE / PROCHE / ÉLOIGNÉ par paire.
Où : calepinages 1931 puis 1943, Toit, clair et sombre. Piège : verdict d'un relecteur neuf obligatoire.

**ACAL1527 — Annuler « Appliquer ces réglages à… »**
1. Report du module de Zone 1 sur 2 pans puis ↶ deux fois ou Ctrl+Z : les zones 2 et 3 reviennent au module d'origine et à « non calculé ».
2. La boîte de confirmation nomme « Zone 2 / Zone 3 », jamais `area-copie-1`.
Où : calepinage à 3 pans de la revue. Piège : le texte vit dans `apps/web/src/scripts/roofPro11/` (pas `frontend/src`).

**ACAL1528 — Collage réussi, une seule note**
1. Placement libre, Ctrl+clic sur 2 panneaux, Ctrl+C, souris dans la zone libre, Ctrl+V : 6 → 8 panneaux et UNE note « Collé — 2 panneaux ».
2. Un collage réellement refusé dit sa cause, jamais après un succès.
Où : calepinage « I » de la revue. Piège : collage dans un AUTRE pan non prouvé au tour précédent : à jouer.

**ACAL1529 — Note du glissé et résultat concordent**
1. Panneau glissé jusqu'à franchir seulement la marge réglable : silhouette ambre et note « il passerait sous le retrait de rive que vous avez fixé ».
2. Le relâchement déplace ou refuse comme la note l'avait dit ; « sortirait du toit » n'est plus suivi de « Déplacé — 1 panneau » pour le même geste.
Où : calepinage à 4 pans d'essai, placement libre. Piège : texte dans `apps/web/src/scripts/roofPro11/`.

### P21
Montages : toit plat (10 × 7 ou 12 × 8 m), UN pan, module 710 W, lead avec facture, mode Expert, étape Panneaux, 1440 × 900 clair ; pas de simulation.

**ACAL1505 — « Comparer les poses » cible la facture du lead**
1. « % du besoin » n'affiche plus 0 % sur les 236 lignes : pourcentages > 0, cohérents avec la carte de couverture.
2. Carte « Couvre le besoin » à 100 %, sinon la phrase « Aucune pose ne couvre le besoin (estimation) ».
3. Le nombre de panneaux posé reste 6.
Où : Expert, Panneaux, « Comparer les poses », lead à facture, plat 10 × 7. Piège : aucun.

**ACAL1525 — « Comparer les poses » lisible dans 320 px**
1. Les puces d'objectif sont de vraies puces, chacune un élément séparé.
2. kWh/an et % du besoin visibles sans défilement horizontal.
3. « % du besoin » vaut « — » sans cible.
Où : même écran, à côté de la capture `t3-tableau-1.png`. Piège : tester avec un lead SANS facture pour la clause 3.

**ACAL1514 — Deux cartes « Combien de panneaux ? »**
1. « Le plus de panneaux » lit « N panneaux · kWc » à l'ouverture et après rechargement.
2. « Couvrir la facture » garde sa part de consommation après le clic.
3. Le sens de pose ne bascule pas sans le dire.
Où : calepinage 1959, Panneaux guidé, captures avant clic / après clic / après rechargement. Piège : aucun.

**ACAL1520 — Même puissance pour la même pose**
1. 5 panneaux de 710 Wc : le bandeau « Déplacer les panneaux » et la pastille lisent tous deux 3,55 kWc.
Où : calepinage 1968, Expert → Panneaux. Piège : aucun.

**ACAL1618 — Vrai maximum d'une « Production visée »**
1. 12 000 kWh/an sur plat 12 × 8 m : le maximum annoncé est celui du balayage portrait ET paysage (au moins 10 panneaux), plus « au plus 7 536 kWh/an avec 7 panneaux ».
2. La pose bascule dans l'orientation retenue et la phrase dit l'orientation ; 5 000 kWh/an donne toujours 5 panneaux.
Où : calepinage 1986, Expert, Panneaux, saisir puis Tab. Piège : aucun.

**ACAL1903 — « Au plus N panneaux » = maximum atteint par « + »**
1. Plat 12 × 8 m, 710 W : taper 40 000 kWh dans « Production visée » : la phrase annonce 20 panneaux et son kWh/an, non 16.
2. Cliquer « + » jusqu'au bout atteint ce nombre ; la pose bascule au sens qui donne le plus.
Où : calepinage 2052. Piège : aucun.

**ACAL1900 — Rejouer la pose enregistrée**
1. Pose de 16 panneaux pour une cible de 5, rechargée : en-tête, carte et « Pose actuelle » disent 16 panneaux · 11,36 kWc.
2. « Enregistrer » sans geste ne change ni le nombre ni l'empreinte du serveur ; l'écart est dit (« 16 posés pour une cible de 5 »).
Où : calepinage 2052 puis jumeaux 60 et 27. Piège : relire le serveur (`GET layout/`), pas seulement l'écran.

**ACAL1902 — Retraits saisis dans la pose ET le balayage**
1. Plat 3 × 1,5 m, retraits 0,8 m : « Aucun module : le retrait de rive … ne laisse que 0,00 m », 0 panneau.
2. Plat 10 × 7 m à 2 m : moins de panneaux que sans retrait.
3. Chaque ligne de « Comparer les poses » donne le même compte que la pose.
Où : calepinages 2048 et 2045. Piège : les retraits sont saisis par calepinage (atelier), pas dans les réglages société ; si une table société est lue, voir à part ACAL1503/1504.

### P22
Montages : étape Panneaux avec obstacle (cheminée 1,1 m ou 3 m) ou accès solaire servi, mode Expert / Guidé, 1440 × 900, lead à facture ; ACAL1501 demande un enregistrement, un rechargement et une attente de 15 s.

**ACAL1501 — Production stable à la réouverture**
1. Plat 10 × 7, 6 panneaux de 710 Wc, cheminée de 3 m à 1 m au sud, enregistré puis rouvert : la pastille de l'étape Panneaux lit le même kWh/an avant et après rechargement (≈ 1 883).
2. Elle ne bouge pas à t + 15 s ; la cheminée garde son ombre au rechargement.
3. Deux estimations de nature différente ne portent pas la même étiquette.
Où : calepinages 1965 et 1966 ; capture des trois lectures et de la bande « Année 1 ». Piège : décision D-ACAL-83 (la correction change la matrice d'ombrage) ; produire les lectures AVANT enregistrement, APRÈS rechargement, à t + 15 s.

**ACAL1515 — Panneaux colorés par ensoleillement**
1. Légende « Ensoleillement de chaque panneau » allumée : chaque panneau est teinté par son accès (jaune → gris-bleu, mêmes couleurs que la légende).
2. Hiver et Été gardent leur état choisi ; la pastille est en haut à gauche.
Où : calepinage 1959, Panneaux, à côté de `Panneaux.dc.html`. Piège : rendu 3D logiciel (voir ACAL1984).

**ACAL1981 — Légende cachée tant que rien n'est teinté**
1. Sans accès solaire servi, pas de légende bleu → jaune ; avec accès servi, elle revient.
Où : calepinage 2030, Panneaux. Piège : deux montages à comparer (avec et sans accès solaire).

**ACAL1519 — Retraits et bandeau pour colonne étroite**
1. « Retrait d'extrémité (m) » passe au-dessus de son champ ; « kWh/an » et « MAD/an » ne se chevauchent plus.
2. Les quatre chiffres de « Déplacer les panneaux » restent lisibles, deux par ligne ; valeurs à la française.
Où : calepinage 1970, Expert → Panneaux, colonne de 280 px ; captures à côté de `s30-G-ctrlz.png` et `t7-cartes-visee.png`. Piège : aucun.

**ACAL1526 — Note « posés / cible »**
1. Cheminée 1,1 m, « Accès solaire minimal » = 98 : la note lit « 3 posés / 6 cible — 4 emplacements écartés par le seuil d'accès solaire », et plus « il reste de la place sur le toit ».
2. Même note après enregistrement et réouverture.
Où : calepinage B de la revue, Expert, Panneaux. Piège : aucun.

**ACAL1530 — « Personnaliser la disposition » disponible**
1. Seuil 98 % enregistré : le bloc reste visible, ou une phrase dit pourquoi il est indisponible (« tous les emplacements sont sous le seuil »).
Où : calepinage B, seuil 98. Piège : aucun.

**ACAL1533 — « Portrait / Paysage » annonce ce qu'on obtient**
1. Pan avec cheminée : le nombre annoncé sur la ligne Portrait est le nombre posé après le clic.
2. La ligne marquée suit la pose affichée ; la marge de rive ne change pas.
Où : Expert, lignes chiffrées sous les puces Portrait / Paysage, avant/après clic. Piège : aucun.

### P23
Montages : étape Électrique et Documents, calepinages 1992 / 1969 / 1977 / 1899, onduleur désigné, module sans Vmp pour ACAL1704, 1440 × 900 clair.

**ACAL1512 — Raccordement lit les phases saisies**
1. « Saisies électriques » phases = 1 : l'onglet Raccordement juge avec 1 phase (source « saisie — phases (Saisies électriques) ») et dit bloquant comme `evaluer-electrique`.
2. Plus de « Le nombre de phases du branchement n'est pas saisi ».
Où : calepinage 1992, onduleur triphasé, onglet Raccordement réseau, avant/après. Piège : aucun.

**ACAL1536 — « Raccorder automatiquement » dit pourquoi**
1. Sans module désigné : phrase « Choisissez d'abord le module de ce toit » ; ou des chaînes apparaissent si tout est désigné.
Où : calepinage 1969 neuf (module choisi à Panneaux, onduleur 10 kW à Électrique), à côté de `Electrique.dc.html`. Piège : texte typographique « d’abord » (apostrophe courbe).

**ACAL1542 — Refus CSV rattachés à leur ligne**
1. Import de `plan-fautif.csv` : chaque refus nomme sa ligne ; le module inconnu dit « Ligne 6 » et « corrigez le fichier ».
Où : calepinage 1977, import de plan. Piège : fournir le fichier fautif (ligne 4 « abc », ligne 6 module `area-1#99` absent).

**ACAL1549 — Proposition de températures avec NOCT fiche**
1. Module d'essai à NOCT 45 : « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) » et le bouton « Utiliser ces températures ».
2. Sans NOCT, « non établie » reste le comportement voulu.
Où : calepinage 1992 (épingle posée), « Saisies électriques ». Piège : module d'essai avec `noct_c` nécessaire.

**ACAL1550 — Question « arrêt rapide »**
1. Liste « Non renseigné / Oui / Non » dans « Décisions électriques », enregistrée dans `protections.exigences.arret_rapide` et relue ; phrase vient du serveur.
Où : calepinage 1992, avant/après réponse. Piège : écrit sur le calepinage de revue.

**ACAL1704 — Fiche incomplète vs matériel non désigné**
1. Panneau et onduleur choisis, fiche sans Vmp : la ligne « Matériel électrique désigné » lit « Fiche incomplète : tension au point de puissance maximale (Vmp) du module » avec le geste « Compléter la fiche du module », plus « Matériel non désigné ».
2. « Puissance des panneaux face à l'onduleur » dit « Non calculé : fiche du module incomplète ».
Où : calepinage 1899, étape Documents « Prêt à envoyer ? », avant/après. Piège : ne pas compléter la fiche (hors périmètre, écriture catalogue).

**ACAL865 — Panneau « Prêt à envoyer ? » en tête d'Électrique**
1. Un point orange : UN seul « 1 point à régler » (remplace le compte de `cal-electrique-synthese`).
2. Lignes de 44 px mini : libellé, valeur, « ? » et « Régler » ; rouges puis oranges d'abord, vert replié ; « Régler » ouvre le champ.
Où : étape Électrique en Guidé, calepinage de démo. Piège : aucun.

### P24
Montages : calepinage 1742 de la pile (résidentiel, devis envoyé à 35 panneaux, conception courante à 48, deux options), étapes Panneaux, Électrique, Résultats et fiche du lead ; ACAL2020 avec relevé CSV collé ; ACAL1956 avec et sans simulation.

**ACAL1951 — Cible suit l'option du devis**
1. Devis recommandé avec (48) : cible 48 ; recommandé sans (35), toit rempli à 48 : écart dit « 48 posés, 35 au devis » ; sans devis : cible des factures.
2. L'enregistrement mémorise l'option visée.
Où : lead 1742 (devis 564), Panneaux, remplir le toit. Piège : la tâche ACAL2012 a depuis redéfini la cible (conception courante) : confronter les deux clauses.

**ACAL2012 — Conception courante = cible**
1. Calepinage 1742 : cible 48 avec mention de l'écart au devis envoyé (« le devis envoyé dit 35 »), jamais 35 ni 16.
2. Sans devis : conception du lead ; sans lead : conception du porteur ; lead sans conception : `refus` nommé, jamais une taille inventée.
Où : Panneaux, à côté de `Panneaux.dc.html`. Piège : relecteur neuf requis.

**ACAL1952 — Matériel du devis sans saisie**
1. Devis à 1 onduleur X : `GET entree-electrique/` sert X, 1, provenance « devis » ; saisie Y : Y et « écart avec le devis » en information.
2. Sans devis : inchangé.
Où : lead 1742, Électrique, saisir un autre onduleur. Piège : ACAL2013 déplace la provenance vers « moteur » : relever la provenance réelle.

**ACAL2013 — Matériel par défaut = conception**
1. Sans saisie : module, onduleur, nombre et longueur de chaîne viennent de la conception, provenance « moteur ».
2. Désignation à la main = entrée imposée qui relance le moteur (phrase « pourquoi ») ; fiche du lead mise à jour ; aucune alerte 1,50.
Où : lead 1742, Électrique, puis fiche du lead. Piège : choisir un autre onduleur écrit sur le lead de revue.

**ACAL1953 — Plus d'écart « contre 16 »**
1. Chaînes 12 / devis 12 : aucun écart ; 12 / 14 : « 12 contre 14 au devis » ; sans devis : aucun « contre 16 ».
Où : lead 1742, verdict électrique et journal de longueur de chaîne. Piège : jeux de devis différents à monter.

**ACAL2014 — Longueur de chaîne de la conception**
1. Lead : comparaison à la longueur de la conception (chaînes de 14), aucun « contre 16 ».
2. Dossier d'appel d'offres (`appel_offre_id`) : garde 16 et 60 kWc.
Où : Électrique de 1742, plus un dossier d'appel d'offres de la pile. Piège : aucun.

**ACAL2017 — Parité du cas 1742**
1. Cible 35, onduleur de l'option « sans », aucun « contre 16 », aucune alerte 1,50 pour l'hybride dans sa capacité.
2. Même résultat sans devis.
Où : Panneaux, Électrique, Résultats de 1742. Piège : la fabrique de test est le même cas ; rejouer sur le vrai calepinage.

**ACAL1956 — Résultats jamais vide avec devis envoyé**
1. Devis envoyé sans simulation : « Production retenue par le devis : N kWh par an », lien « Voir le devis », geste de simulation.
2. Avec simulation : deux chiffres côte à côte, nommés « devis » et « simulation de la pose ».
3. Sans devis : état d'aujourd'hui ; aucun chiffre du devis recalculé.
Où : Résultats de 1742 avant/après simulation. Piège : ÉLÉMENT INTROUVABLE : « Simuler la pose » (le bouton s'appelle « Simuler » / « Relancer ») ; noter l'écart de libellé.

**ACAL2019 — « Relancer le moteur »**
1. « Relancer » et l'enregistrement d'une pose changée passent par le moteur ; une seule exécution.
2. Résultats et fiche du lead montrent la même production.
Où : calepinage 1742, enregistrer une pose puis « Relancer ». Piège : preuve d'absence d'appel direct = lecture de code, pas d'écran.

**ACAL2020 — Consommation de la conception**
1. kWh mensuels et forme horaire du calepinage = ceux de la conception (aucune forme uniforme).
2. Relevé CSV collé : entrée imposée du calepinage, mention « selon votre relevé », jamais écrit sur le lead.
Où : étape Consommation de 1742 vs fiche du lead. Piège : le CSV collé écrit sur le calepinage de revue.

### P25
Montages : lead avec ou sans facture (facture d'été ≠ hiver, facture seule, sans facture, lead industriel), calepinages 1953 / 1997 / 2040 / 2041, devis automatique, Expert/Toit › Affiner ma consommation ; 1440 × 900.

**ACAL1321 — Tuile « Production ÷ consommation »**
1. Lead à factures hiver et été différentes (`ete_differente`), 6 panneaux : la tuile lit un pourcentage, plus « Facture inconnue ».
2. Cible venue des deux factures (barème société).
3. Lead sans facture : garde « Facture inconnue ».
Où : atelier à l'ouverture, rejeu V1 sur lead 257 / calepinage 160 ; lead 258 garde « 538 % ». Piège : monter deux leads (été ≠ hiver et sans facture).

**ACAL1610 — Factures mensuelles relues**
1. Janvier 520, février 480, mars 450 kWh saisis, enregistrés, rechargés : relus avec leur unité, barres revenues.
2. Un 4e mois s'ajoute.
Où : calepinage 1997, Expert › Toit › Affiner ma consommation › Mes factures. Piège : aucun.

**ACAL1909 — Mois ajoutés sans écraser**
1. Janv./fév./mars (120, 130, 140 kWh) relus au rechargement ; avril ajouté : le serveur porte quatre `factures_mois`.
Où : calepinage 2041, `GET layout/`. Piège : relire le serveur.

**ACAL1913 — Consommation tirée de la facture**
1. Lead à facture, rien saisi : le panneau « Affiner ma consommation » affiche ≈ 18,2 kWh/j (et non 0,0 kWh).
2. Après ajout d'une voiture : la somme avec la charge.
Où : calepinage 2040. Piège : aucun.

**ACAL1418 — Une seule production dans l'atelier ERP**
1. Calepinage 1953 enregistré (chiffrage servi 4 636 kWh/an) : la carte Recommandation, le Total « Production estimée » et la ligne « Année 1 » disent la même valeur.
2. Avant enregistrement, le Total dit « estimation ».
Où : même écran, trois lectures. Piège : la production de l'étape Résultats (autre définition) est hors périmètre.

**ACAL1417 — kWc dans la confirmation de taille**
1. Lead sans facture ni taille souhaitée : le 409 `confirmation_taille` dit « 32,40 kWc » (comme l'écran) avec le TTC.
2. Le 409 `module_substitue` part si le kWc composé diffère du dessiné.
Où : fiche du lead, Générer le devis sans confirmer, puis « Confirmer et générer ». Piège : génère un devis sur la pile ; ne pas lire de prix client.

**ACAL1419 — Calepinage « rapide » depuis un devis automatique**
1. Lead sans calepinage, « Devis automatique » puis « Concevoir en 3D » : `etat_conception = 'rapide'`, bandeau « Conception rapide — à vérifier sur place ».
2. Un calepinage dessiné à la main reste `complet`.
Où : fiche du lead puis atelier. Piège : crée un devis et un calepinage sur la pile.

**ACAL913 — Module de départ du premier choisissable**
1. Pan neuf : il porte le premier module choisissable, mention « <libellé> — module de départ, à confirmer ».
2. Le document porte `geometry.moduleId` et `modules[]` ; simulation et devis lisent ce module (plus de 409), et le module et le kWc du devis sont ceux de l'écran.
Où : pan neuf, simuler, Générer (rejeu T1-S1-018). Piège : catalogue vide = 720 Wc nommé ; un choix existant n'est jamais remplacé. Ne pas modifier le catalogue.

### P26
Montages : calepinage simulé (Résultats Guidé et onglets Expert), 1440 × 900 clair, calepinages 1978 / 1983 / 1988 / 1898 ; ACAL1305 et 1619 : état « incomplet » avec lignes numérotées.

**ACAL1305 — Résultat incomplet en deux cartes**
1. À gauche carte sombre « Production la première année · au plus » avec le chiffre et sa phrase dans la même carte ; à droite « Pour un résultat complet » (lignes numérotées, « Renseigner » bleu nuit), encart « Démarrage rapide » avec « Voir les valeurs ».
2. « 19 étapes sur 22 » n'apparaît que si `a_renseigner` sert ses deux comptes ; « Ce qui est déjà sûr » que si le serveur en liste le contenu.
Où : Résultats Guidé, à côté de `ResultatsIncomplet.dc.html` (file://). Piège : ces deux éléments sont présents SEULEMENT si le calepinage de recette les sert.

**ACAL1619 — Pertes non comptées et leurs remèdes**
1. Le compte annoncé (« 13 pertes ne sont pas encore comptées ») égale les lignes listées, ou dit « et N autres » avec lien « Voir les étapes ».
2. La chaleur figure avec lien vers Réglages simulation › coefficients par type de pose.
3. L'encart Démarrage rapide ne compte que les réglages réellement vides.
Où : calepinage 1983, Résultats Guidé. Piège : la correspondance pose ↔ table société est gated (ACAL1671).

**ACAL1602 — Seuls les panneaux raccordés comptent**
1. Calepinage 1983 (13 modules, 1 chaîne de 9, 4 en réserve) : P50 de tête proche de 10 419 kWh, non 13 053.
2. Écrêtage et ratio DC/AC lisent les mêmes 9 modules ; `hors_chaine` reste servi (4 modules).
3. Avertissement « 4 panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés » ; sans onduleur désigné, tous comptés.
Où : Résultats, tuile écrêtage, `GET resultat/`. Piège : le PDF client et le devis sont hors périmètre.

**ACAL1607 — Perte thermique calculée**
1. Calepinage 1978 (module « F2-RESU-b Module 700W », fiche complète) : étape « thermique » appliquée, perte non nulle, provenance fiche.
2. La ligne « Chaleur des panneaux » disparaît de « Pour un résultat complet » ; plus de motif « poste forfaitaire conservé » sans forfait.
Où : Résultats, `cascade.etapes[thermique]`. Piège : sur fiche incomplète le motif doit nommer le champ manquant.

**ACAL1611 — Écart de production Économie / atelier**
1. Devis lié : l'onglet Économie « Production année 1 » porte sa source (« moteur du devis »).
2. Si elle diffère de plus de 1 % de l'atelier ou du P50, une phrase nomme les deux chiffres et l'écart ; à l'égalité, aucune.
Où : calepinage 1988 et son devis, Expert › Résultats › Économie. Piège : aucun.

**ACAL1617 — Onglets de résultats en pleine largeur en Expert**
1. `?onglet=production&mode=expert`, puis Pertes, Économie, Batterie : tuiles, tableau « Par pan », graphe d'écrêtage et VAN / TRI / LCOE sans défilement horizontal.
2. Les onglets des autres étapes gardent la carte.
Où : calepinage 1898 simulé. Piège : l'onglet Batterie ne se prouve pleinement qu'avec une déclaration batterie.

**ACAL1672 — P90 composé**
1. `incertitude.composantes` porte chaque composante retenue avec sa source ; le P90 les compose.
Où : ligne « Année basse » après simulation. Piège : décision D-ACAL-85 répondue, valeurs sourcées nécessaires ; si `composantes` est vide, constat « non fait ».

### P27
Montages : calepinage simulé, étape Documents et onglet Séries, documents PDF/HTML internes (rapport d'étude, note de calcul, CSV), 1440 × 900 ; jamais le PDF client `/proposal`.

**ACAL1702 — Carte « Rapport d'étude » prête seulement si juste**
1. Après « Relancer » la simulation puis Documents : le rapport imprime la production servie à l'écran, OU la carte est grisée avec le même motif que la note (« simulation périmée : relancez-la » / « il manque le calcul »).
2. Jamais « Production non simulée » dans un PDF offert comme prêt ; les deux cartes lisent la même règle de fraîcheur.
Où : calepinage 1952, Documents, page 3 du PDF, à côté de `Documents.dc.html`. Piège : aucun.

**ACAL1910 — Module POSÉ nommé**
1. 13 Canadian posés, défaut Jinko : les étapes « niveau d'éclairement » et « qualité module » citent la fiche du Canadian.
2. La planche unifilaire du rapport imprime « Modules Canadian… » ; avec un seul module, rien ne change.
Où : calepinage 2039, onglet Pertes et page 21 du rapport. Piège : aucun.

**ACAL2037 — Phrase de complétude juste**
1. Résultat complet : plus de « borne haute » dans `mention`.
2. Résultat incomplet : le nombre de pertes annoncé = longueur de `socle_manquant`.
Où : calepinage avec tolérance de puissance posée (complet) puis sans (incomplet) : bandeau, Résultats, rapport. Piège : poser la tolérance écrit sur le calepinage de revue.

**ACAL751 — Annexe « Hypothèses »**
1. L'annexe imprime « Limites connues de la simulation » (anglais : « Known limitations of the simulation ») et la liste servie.
2. Sans `limites_connues` : titre et mention « aucune limite déclarée par cette version ».
Où : rapport d'étude PDF d'un calepinage simulé, en fr et en. Piège : document interne, jamais le PDF client.

**ACAL756 — Section « Synthèse »**
1. Page de chiffres clés (12 lignes au plus) juste après la garde : puissance crête, modules posés, onduleurs, P50 annuel avec mention servie.
2. Donnée absente : « non calculée » avec motif ; chiffres égaux à ceux de l'onglet Production.
Où : aperçu HTML / `rapport-etude.pdf`. Piège : aucun montant ; jamais le `/proposal`.

**ACAL760 — Modèles employés**
1. La section « Site et source météo » ajoute « Modèle d'incidence (IAM) », « Température des cellules », « Transposition vers le plan des modules », avec nom et référence.
2. Modèle non servi : « Non nommé(e) … ».
Où : aperçu HTML du rapport. Piège : aucun.

**ACAL832 — Section « Consommation et hypothèses »**
1. Rapport d'un calepinage simulé avec consommation : origine de la courbe, total, charges ajoutées avec méthode, profil mensuel.
2. Sans consommation : section ni imprimée ni listée « non calculé ».
Où : Documents, deux calepinages. Piège : les charges VE / pompe à chaleur ne sont écrites par aucun écran (liste vide).

**ACAL754 — Export « Ombrage module par module »**
1. `export-csv/?quoi=ombrage_modules` : CSV `;` avec BOM, provenance, ligne « Résolution : accès solaire annuel… », puis `module;acces_solaire` dans l'ordre des pans.
2. Document sans accès par module : refus nommant `acces_modules`.
Où : onglet Séries, 4e carte ; comparer trois lignes à la carte d'accès solaire. Piège : calepinage de démo dont l'ombrage est calculé dans l'atelier.

**ACAL764 — Qualité d'un fichier météo importé**
1. Quatre lignes sous le message : couverture, décalage horaire, valeurs négatives, au-dessus du soleil du jour, sans verdict.
2. « non calculé — » + motif pour une ligne `null`.
Où : onglet Séries, déposer un fichier de démo. Piège : le dépôt écrit une série sur le calepinage de revue.

### P28
Montages : planches v1 | v2 | réel à la taille native (1440 × 900 ; tablette 1180 × 820 tactile WebKit ; téléphone 390 × 844), calepinage B2 / 2004, société de démonstration avec profil de départ appliqué ; relecteur neuf.

**ACAL1826 — Démarrage rapide à sa maquette**
1. Planche à côté de `DemarrageRapide.dc.html`, FIDÈLE ou chaque écart restant listé avec correction chiffrée.
2. Donnée de la maquette non servie : absente ou « à renseigner », jamais fabriquée.
Où : `/calepinage/reglages/demarrage-rapide`. Piège : profil de départ appliqué requis ; ne pas l'appliquer soi-même (écriture réglages).

**ACAL1344 — Page « Démarrage rapide » sans défilement**
1. `scrollHeight` ≤ 900 à 1440 × 900 (`scrollTop` max = 0).
2. Pied collé en bas ; le tableau défile dans sa carte.
Où : même route. Piège : cause voisine d'ACAL1908 (11 px résiduels).

**ACAL1908 — Défilement résiduel de 11 px**
1. `.layout-content` de la route à 1440 × 900 clair : `scrollTop = 99999` forcé, relu 0.
Où : même route. Piège : mesurer `.layout-content` et pas seulement `document`.

**ACAL1829 — Atelier Panneaux à sa maquette**
1. B2 (11 panneaux, 2 ombrés) : FIDÈLE ou écarts listés chiffrés, avec `Panneaux.dc.html`.
Où : étape Panneaux. Piège : « En stock » (ACAL1318) et « De la facture » (ACAL1613) hors périmètre.

**ACAL1830 — Atelier Électrique à sa maquette**
1. B2 (onduleur 10 kW, 2 chaînes) : FIDÈLE ou écarts listés, avec `Electrique.dc.html`.
Où : étape Électrique. Piège : position de l'onduleur (ACAL1317) et compte des points (ACAL1539) hors périmètre.

**ACAL1833 — Résultat incomplet à sa maquette**
1. B2 simulé (incomplet) : FIDÈLE ou écarts listés, avec `ResultatsIncomplet.dc.html`.
Où : Résultats. Piège : D-ACAL-82 non tranchée côté pertes.

**ACAL1835 — Tablette (étape Panneaux)**
1. Calepinage 2004 (30 panneaux), WebKit 1180 × 820 tactile : FIDÈLE ou écarts listés, avec `Tablette.dc.html`.
Où : étape Panneaux sur tablette. Piège : émulation WebKit, pas un vrai appareil.

**ACAL1838 — Montrer au client (Présentation)**
1. `/calepinage/2004/client` à 1440 × 900 souris, simulé : FIDÈLE (v2 | réel, pas de colonne v1) ou écarts listés.
Où : vue client. Piège : aucun prix à l'écran ; scène 3D hors périmètre (ACAL1839).

**ACAL1840 — Tuile de production en vue client**
1. Simulation incomplète : selon la décision D-ACAL-88 (a) aucune tuile, (b) « au plus », (c) « estimation de la pose ».
2. Dans tous les cas, jamais deux chiffres de production différents à l'écran client.
Où : vue client du calepinage 2004, à côté de `TelephoneClient.dc.html`. Piège : relire `docs/audits/decisions.yml` pour savoir quel cas doit s'appliquer.

### P29
Montages : simulation automatique et dégradations (pile ralentie, réponse lente, chunk `roof-tool` avorté, WebKit 390 × 844, file de jobs lisible, console et réseau ouverts) ; ACAL1814 en WebKit iPhone 13 émulé.

**ACAL1987 — Simulation partie seule**
1. Enregistrer une pose neuve complète met UN job en file ; ré-enregistrer sans geste n'en met pas ; pose incomplète n'en met pas et dit ce qui manque.
2. L'écran dit « Simulation en cours… » puis le résultat, sans clic ; « Simuler » reste pour relancer.
Où : pose neuve sur la pile, étape Résultats. Piège : aucun.

**ACAL2033 — Un seul job en attente**
1. Dix enregistrements différents en rafale : UN seul job de simulation en file, qui simule le dernier état.
2. Un job EN COURS ne compte pas comme « en attente ».
Où : trois poses de suite sur la pile ; lire la file des jobs et Résultats. Piège : lire la file côté serveur.

**ACAL1905 — Réponse lente non accusée à la connexion**
1. Résultats attend 17 s : « Calcul en cours… », jamais « La connexion a expiré » ; « Réessayer » seulement au-delà du délai.
2. Après un enregistrement dont la réponse expire, relecture de l'empreinte du serveur et « Enregistré ».
Où : calepinage 2040, pile ralentie (5 à 17 s), Résultats Guidé trois fois puis « Enregistrer ». Piège : montage de lenteur à fournir.

**ACAL1976 — Toast sans cacher le bouton d'étape**
1. Un toast d'erreur à l'ouverture se pose au-dessus de la barre d'outils ou en haut de la carte, jamais sur le pied du panneau.
2. Le bouton d'étape doré reste visible, clair et sombre, 1440 × 900.
Où : calepinage 2030 sur pile lente. Piège : ÉLÉMENT INTROUVABLE : `.cal-etape-pied` (classe réelle `cal-panneau-etape-pied`).

**ACAL1353 — Vue client si le chunk du moteur ne charge pas**
1. Chunk `roof-tool-*.js` avorté : la vue client à 390 × 844 montre un repli et « Réessayer » au lieu de la page d'erreur générique.
2. Après réessai, la 3D.
Où : « Montrer au client », téléphone. Piège : bloquer la requête du chunk dans le navigateur.

**ACAL1906 — Curseur « Heure du soleil » tactile**
1. WebKit 390 × 844 : la zone qui reçoit le doigt mesure au moins 44 px dans `.cal-pan-heure` (atelier) et `.cal-client-soleil` (vue client).
2. La piste dessinée garde ses 6 px.
Où : étape Panneaux et vue client (`elementFromPoint`). Piège : aucun.

**ACAL1814 — Orientation tapée = saisie à la main**
1. WebKit iPhone 13, « Boussole » sans capteur, orientation 160 tapée puis « Terminer le relevé » sans précision, rechargement : l'enregistrement passe.
2. `facingAzimuth` 160, source `saisie`, relue « Sud-sud-est · saisie à la main » ; une mesure de capteur garde sa précision exigée.
Où : calepinage 2004, relevé terrain mobile. Piège : la boussole réelle est un vrai appareil (hors lot, à rejouer par ailleurs).

**ACAL987 — Aucun onglet n'émet d'erreur sans geste**
1. Ouvrir chaque onglet du rail de l'atelier (calepinage enregistré, jamais simulé) : aucune requête 4xx/5xx, aucun `console.error` ni `pageerror`.
2. Document non simulé : « Conception enregistrée — il manque le calcul », jamais « Aucune conception enregistrée ».
Où : atelier, console et réseau ouverts, chaque onglet de `atelier/onglets.js`. Piège : preuve = la spec CI ; le relecteur parcourt les onglets à la main.

---

## À part (id | raison)

| id | raison |
| --- | --- |
| ACAL1172 | écriture catalogue : `seed_catalogue` (manage.py) puis catalogue ouvert |
| ACAL817 | écriture catalogue : saisie d'un champ sur la fiche d'un variateur (écran Stock), montage pompage |
| ACAL895 | écriture catalogue / base : `semer_exemples_calepinage --apply` (commande de fondateur) |
| ACAL1349 | commande `semer_exemples_calepinage` + décision D-ACAL-82 ; pertes saisies = écriture réglages |
| ACAL1216 | autre surface (générateur) ; GATED décision D-AGNR-6 ouverte |
| ACAL1622 | API seule, aucun écran ; processus de simulation à tuer sur la pile |
| ACAL2043 | API seule : `GET resultat/` ; service NASA POWER à couper |
| ACAL744 | API seule : `meteo.comparaison_base` |
| ACAL746 | gated D-ACAL-81 ; « n/a — client sans appelant » |
| ACAL731 | API seule : `modules-disponibles` |
| ACAL835 | API seule : `POST balayage/` |
| ACAL840 | service de lecture de facture (OCR simulé, drapeau et clé IA) ; capture à 375 px |
| ACAL1800 | jetons seuls, preuve « n/a », portée par ACAL1801 (lot P17) |
| ACAL1806 | rejeu d'une spec Playwright (14 planches), pas une surface produit |
| ACAL1832 | exige un résultat complet atteignable : société d'essai aux pertes saisies (écriture réglages) ou D-ACAL-82 |
| ACAL1984 | exige une machine avec carte graphique (panneaux noirs en rendu logiciel) |
| ACAL1944 | exige une machine avec carte graphique |
| ACAL2025 | refactor de suppression de code (`_produits_du_devis`, `cible_de_l_option_retenue`) : preuve par recherche d'appelants, non-régression de ACAL2012/2013 |
| ACAL1647 | écriture réglages société (Réglages simulation) |
| ACAL1651 | exige des Réglages simulation vides (état société) |
| ACAL1715 | écriture réglages société (`mode_meteo = tmy`, albédo, modèle), à remettre après |
| ACAL1708 | exige une société au premier jour (aucun réglage) |
| ACAL1968 | écriture réglages (Démarrage rapide sur société neuve) ; décision D-ACAL-82 |
| ACAL698 | écriture réglages (appliquer le profil de départ) |
| ACAL704 | écriture réglages société (borne de rendement) |
| ACAL716 | écriture réglages société (saisir 12 puis recharger) |
| ACAL499 | écriture réglages société (dégagement de 1,8 m saisi par l'API) |
| ACAL979 | écriture réglages société (régler l'incidence) |
| ACAL1503 | table des retraits société à enregistrer (réglage) |
| ACAL1504 | table des retraits société à enregistrer (réglage) |
| ACAL1432 | gabarit de zone à saisir dans les réglages société |
| ACAL1433 | gabarit d'obstacle et de zone à saisir dans les réglages société |
| ACAL1421 | réglages société imagerie.pays / fournisseur ; jeton Mapbox réel dû à l'orchestrateur |
| ACAL807 | montage pompage isolé (2 tâches avec ACAL877) : onglet Pompage d'un calepinage agricole |
| ACAL877 | montage pompage isolé : onglet Pompage, « ? » des grandeurs |

Aucune tâche de P17 à P32 ne demande le niveau de règles 15 ni un vrai iPhone ni le site public ; ACAL1814 cite la boussole d'un vrai appareil comme hors lot.

Note de décompte : 106 tâches dans les lots P17 à P29, 35 à part, total 141.
