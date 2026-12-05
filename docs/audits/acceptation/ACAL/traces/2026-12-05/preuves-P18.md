# Preuves en direct — lot P18 (relecteur neuf)

Pile : front 5251, API 8041, compte anon_admin. La pile sert le commit 2a28c75b2 (corrections des lots 12 et 13 absentes). Les objets de la mission (1931, 1899, ...) rendent 404 sur cette pile : un calepinage équivalent (toit 2 pans, cheminée 2,0 x 2,6 m, poteau 8 m, arbre) a été construit. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P18/`.

| id | verdict | clauses vues (texte lu) | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1441 | PROUVEE | clair et sombre : première feuille de la carte = « Obstacle sélectionné » ; « × Supprimer » 104 x 44 ; « − » 44 x 44 ; « + » 44 x 44 ; phrase « 2,0 × 2,6 m · Dégagement autour : 0,5 m » en 14 px, graisse 400, 1 ligne. Non fait : comparaison côte à côte avec la maquette. | c4_light_a.png, c4_dark_a.png | - |
| ACAL1443 | PROUVEE pour le champ date et l'onglet Plan importé ; champs de calage NON-JOUES | champ date de la photo (Expert, Toit) : 713 x 44, bordure 1 px, fond blanc (clair) / rgb(18,26,63) (sombre), libellé visible ; `?onglet=plan-importe` : bouton « Choisir un fichier » en français, ~44 px, titres de section non coupés, clair et sombre. Les champs de calage n'apparaissent qu'avec un plan importé : aucun plan importé (écriture de fichier non faite). | d1_light_a.png, d1_dark_a.png, d3_light.png, d3_dark.png | - |
| ACAL1444 | PROUVEE | `?onglet=course-soleil` : titre « Course du soleil » ; svg 290 x 220 (>= 200) ; tous les textes du svg à 12 px ; axe vertical « 0° 30° 60° 90° » ; clair et sombre (mêmes mesures DOM). Capture relue : sombre seulement (la clair relue par les mesures DOM, pas par l'image). Obstacle proche affiché (« Bâtiment », point rouge) et ligne « Soleil affiché : jour 355 ... 12 h solaire ». | s1_dark.png, s1_light.png, s1_*.json | - |
| ACAL1407 | NON-JOUEE | Il aurait fallu : tracer une ombre de 30 m, « Effacer les ombres », poser un poteau de 8 m à 6 m du toit, lancer une simulation complète (~2 min), puis lire la perte dans la note d'ombrage, la ligne « Année 1 » et l'estimation Avancé. Poteau (8 m) et arbre posés et enregistrés sur le calepinage de preuve, mais la simulation et la lecture des trois chiffres n'ont pas été jouées (budget d'appels). Piège D-ACAL-83 : aucun devis envoyé. | e3 / e2_d.png | - |
| ACAL1408 | NON-JOUEE (partiel vu) | Vu : le bouton « Ensoleillement de chaque panneau » (aria-pressed false -> true) colore les 6 panneaux en or ; la légende « Ombragé -> Plein soleil » (dégradé bleu nuit vers or) apparaît ; décocher (pressed false) rend le bleu d'origine. Non vu : « le plus ombragé nettement plus sombre » — tous les panneaux restent or, même à 17 h, avec une cheminée de 3 m qui n'en ombrage aucun sur l'année. Il aurait fallu un panneau réellement ombragé (cheminée de 3 m collée à un panneau, ou arbre proche, simulation à jour). Vue 3D non jouée avec la carte allumée. | k2_on_late.png, k2_off_late.png, k1_c.png | - |
| ACAL1438 | PROUVEE | En Guidé, panneau Avancé > Image HD ouvert : « Exporter la 3D (glTF) » = 0 occurrence, « Vidéo 10 s » = 0 ; clic sur « Expert » : 1 et 1, même URL (pas de rechargement) ; clic sur « Guidé » : 0 et 0. | h1_a.png, h1_c.png, h1.json | - |
| ACAL1739 | PROUVEE pour le toit en pente ; toit plat NON-JOUE | Pente confirmée à 22° (toit en pente) : le texte visible du panneau (Toit, Expert) donne « ... Inclinaison appliquée : 22°. » ; le bloc « Orientation / Inclinaison / Recommandé 29° / Inclinaison fine » n'est plus affiché (le texte visible du conteneur rp9-flat-controls commence à « PANNEAUX ») ; le curseur est « PENTE FINE 22° ». Le bloc « Inclinaison Recommandé 29° » n'est présent dans le DOM que masqué. Non joué : le même panneau sur toit plat (curseur et recommandation affichés). | i1_toit.png, i1.json | - |
| ACAL1820 | NON-JOUEE | Vue 3D (3/4) ouverte, soleil 20 décembre 12 h puis 16 h (curseur réglé et lu : « 20 décembre · 12 h » / « · 16 h »). Entre les deux, le toit et la cheminée se ré-éclairent, mais l'ombre portée de la cheminée de 3 m sur le toit n'est pas discernable à l'écran (rendu logiciel, pas de GL matériel) ; je ne peux donc pas juger direction et longueur. Il aurait fallu un rendu 3D avec ombres portées lisibles (GPU) ; `prefers-reduced-motion` non joué. | m2_12.png, m2_16.png | - |

## Autres observations (sans verdict)

- Toit, carte « Obstacle sélectionné » : le sélecteur « Provenance » dépasse le bord droit de la carte (~1420 px contre 1385).
- Panneau « Course du soleil » (sombre) : l'étiquette « 90° » est rognée en haut du graphique, et l'étiquette « Bâtiment » chevauche le tracé.
- Vue Panneaux : le bandeau supérieur change selon l'état : « Production · conception 6 744 kWh / an » + « De la consommation ≈ 77 % » (carte éteinte, 12 h) contre « Production la première année 6 967 kWh » (après bascule) — deux chiffres de production différents pour le même calepinage, dans le même bandeau.
- Vue 3D à 16 h : les panneaux passent du bleu au noir (à 12 h ils sont bleus) alors que la carte d'ensoleillement est éteinte. À vérifier : effet d'éclairage ou piège « panneaux noirs » du rendu logiciel.
- Après un enregistrement, un bandeau « Brouillon d'un autre poste ... Reprendre le brouillon du 03:28 » est apparu alors que l'état venait d'être enregistré (03:23 affiché) : il faut cliquer « Reprendre » pour retrouver poteau et arbre.
- Poteau : champ « diamètre » vide à la pose, message « aucune ombre calculée » tant qu'il n'est pas saisi (conforme au texte affiché).
- Le panneau Avancé > « Réglages avancés » est un accordéon fermé par défaut, et les boutons de ce panneau ne sont pas cliquables au pointeur (« Fermer » recouvert), il a fallu déclencher le clic par script.

## Objets créés

- Leads d'essai : 1528 (porte le calepinage dupliqué 258) et 1533.
- Calepinages : 258 (duplicata) et 263 (toit 2 pans, cheminée, poteau 8 m, arbre ; enregistré).
- Aucun devis créé ni envoyé ; aucune écriture sur le catalogue ni les réglages société.
