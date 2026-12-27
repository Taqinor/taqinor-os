# Verdict sur la maquette, version 4 : fiche lead et liste des leads

Relecture à froid du 27 décembre 2026, par quelqu'un qui n'a pas dessiné la maquette. Fichier jugé : `maquette.html` (identique à
`maquette-source.html`, polices incorporées mises à part). Aucun autre fichier du dépôt n'a été modifié.
Captures et mesures refaites par moi dans `C:/dev/taqinor-pile-revue/preuves-crm-fiche/maquette/v4-verdict/`.

## En bref

- **La famille est la bonne** : papier, pièces blanches, nuit, un seul or. La fiche téléphone et le kanban sont au niveau des chantiers approuvés.
  La fiche ordinateur est un cran en dessous, la liste est l'écran le moins poli.
- **13 défauts de la version 1 : 8 corrigés, 5 en partie, 0 intact.**
- **63 exigences jugées : 20 TENUES, 17 EN PARTIE, 3 NON, 23 NON MONTRÉES** (plus 7 rejetées, soit 70).
- **Technique propre** : aucun texte rogné, aucun contraste de texte sous 4,5:1, aucune erreur de console.
- **À corriger avant de coder** : les cinq premiers défauts réels de la liste ci-dessous.

### Défauts réels, du plus grave au moins grave

1. **Téléphone, liste : toucher un lead n'ouvre pas sa fiche.** 0 lien dans les lignes, toucher testé. Le bouton d'étape de la fiche
   téléphone n'ouvre rien non plus. Le bouton « ⋯ » d'une carte (« Déplacer vers… ») n'ouvre rien sur ordinateur.
2. **Liste : 83 leads sur 163 n'ont pas de place.** Les groupes donnent 41 + 12 + 27 = 80. Le groupe « Plus tard » manque, alors que
   le kanban montre bien « Mardi » et « Jeudi ». Même manque au téléphone.
3. **Gestes perdus.** Le bouton « Message préparé » a disparu (il n'en reste qu'une trace dans le fil), alors que `CHOIX.md` le dit gardé.
   Au téléphone manquent « Sauter », « Détails résidentiels », « Tout ouvrir », le lead précédent et la position « 12 sur 163 ».
4. **Kanban : écran plus calme que la réalité, et pictogramme faux.** Tri annoncé « la plus urgente d'abord », avec 7, 16, 10 et 8 retards,
   mais chaque colonne montre 3 retards puis des leads d'aujourd'hui, de mardi ou sans rien de prévu. Les cartes de « Devis envoyé » et de
   « Relance » portent « Devis en brouillon » (Omar, Karim, Mehdi, Hicham, Atelier Maquette, Anas).
5. **La fiche se contredit.**
   - « Prévu mercredi 23 à 18:30, en retard », alors qu'un appel répondu est noté le vendredi 25 à 16:42. Dans la vraie vie, cet appel solde la relance.
   - L'appel du 23 à 09:12 dit « Rappel prévu le lendemain », donc le 24 et non le 23.
   - La note épinglée du 24 (60 000 MAD) n'est pas dans le fil : « Notes 2 » devrait dire 3, ou l'une des deux notes devrait être l'épinglée. Même chose au téléphone.
   - « Passée de Nouveau à Contacté, Annuler » (geste qui vient d'être fait) côtoie « depuis 3 jours ».
6. **Première ligne trop basse** : 270 px pour 225 permis (258 px en 1366), première carte à 261 px, et deux barres au lieu d'une.
7. **Champ de recherche** : la zone qui réagit fait 22 px de haut dans une boîte de 40 px (44 au téléphone). Un clic à 4 px du bord de la boîte ne
   donne pas la main au champ. Il suffit de faire de la boîte un `label`.
8. **Liste : « Dernier contact » rempli sur des leads « Nouveau, Premier appel »** (Salma, Nadia, Soukaina, Coopérative Exemple, Exemple Un, Exemple Cinq).
9. **Menu d'étape** : depuis « Froid », il s'ouvre à 171 px du clic, et Échap ne le ferme pas.
10. **`CHOIX.md` décrit encore la version 3** : lignes de 40 px et 17 visibles (en vrai 38 px et 16), « + Ajouter » en or foncé (en vrai gris),
    Devis auto et Calepinage dans les groupes (en vrai dans la bande des chiffres), menu de 240 px à un endroit et de 76 px à un autre.

## 1. Les 13 défauts de la version 1

| N° | Verdict | Preuve |
|---|---|---|
| D1 cadre et tableau trop larges | corrigé | Barre de 56 px, rail de 76 px ; tableau 1316/1316 px en 1440 et 1246/1246 en 1366. Réserve : je n'ai pas vérifié que le CRM réel aura ce cadre. |
| D2 gestes perdus | en partie | Beaucoup de gestes sont revenus sur ordinateur ; restent « Message préparé » et les manques du téléphone (défaut 3). |
| D3 écran plus calme que la réalité | en partie | Liste corrigée : 16 lignes visibles, toutes en retard. Kanban non (défaut 4). |
| D4 « 12 sur 163 » mais 1er de la liste | corrigé | Yasmine est la 12e ligne. |
| D5 retard en jours de calendrier | corrigé | Mercredi 23 au dimanche 27 : jeudi et vendredi, 2 jours ouvrés. |
| D6 dernière note et comptes au téléphone | en partie | Note épinglée et « Dernier appel » présents (`tfiche.png`) ; « 2 notes » oublie l'épinglée. |
| D7 ordre du journal | corrigé | 16:50, puis 16:42, puis le 24, le 23, le 22 (`z-fil.png`). |
| D8 « Il manque pour chiffrer » | corrigé | « Il manque pour finir le devis ». |
| D9 kanban, colonnes et suite | corrigé | Signé et Froid en bandes à part ; « Voir les N suivantes », totaux justes ; « Colonnes » masqué. |
| D10 groupes absents au téléphone | en partie | « Origine et suivi » est revenu ; « Détails résidentiels » et « Tout ouvrir » manquent (`tfiche-bas.png`). |
| D11 texte hors des boutons | corrigé | 0 dépassement sur les 8 écrans mesurés. |
| D12 deux écritures de l'heure | corrigé | Une seule : 18:30. |
| D13 espaces insécables | en partie | Les nombres du tableau et des chiffres clés ne se coupent plus. Restent des espaces ordinaires, dans des textes qui peuvent passer à la ligne, pour « 60 000 MAD » (ordinateur et téléphone) et pour les kWc des 7 cartes du kanban. |

## 2. Les exigences de `SYNTHESE.md`

| Groupe | TENUE | EN PARTIE | NON | NON MONTRÉE | Jugées |
|---|---|---|---|---|---|
| Fonctionnalités | 7 | 8 | 0 | 9 | 24 |
| Usage | 7 | 5 | 0 | 13 | 25 |
| Beauté | 6 | 4 | 3 | 1 | 14 |
| **Total** | **20** | **17** | **3** | **23** | **63** |

Rejetées, donc non jugées : 7 (EX-F-10, 26, 27, 28 ; EX-U-26, 27 ; EX-B-15). Version 1 : 22 / 15 / 3 / 23. Les deux comptes ne se
comparent pas à l'unité près : j'ai aussi testé les gestes et recoupé les chiffres d'un écran à l'autre, et j'ai pu être plus sévère.

- TENUES : EX-F-01, 03, 07, 14, 15, 16, 25 ; EX-U-02, 03, 10, 17, 19, 22, 23 ; EX-B-01, 05, 07, 11, 12, 14.
- NON MONTRÉES : EX-F-11, 12, 13, 19 à 24 ; EX-U-01, 04, 05, 07, 09, 11 à 15, 18, 21, 24 ; EX-B-13.
  Une maquette ne peut pas prouver la plupart d'entre elles (vitesse, panne, deux comptes). Trois pourraient être dessinées : le bandeau « Ne plus contacter »
  (F-11), la barre de sélection (U-24) et un message d'erreur sous un champ (U-05).

### NON

| Exigence | Constat | Nature |
|---|---|---|
| EX-B-09 une barre, première ligne avant 225 px | 270 px (liste), 261 px (cartes), deux barres | **Défaut réel**, voir retouche 1 |
| EX-B-02 trois tailles, quatre au plus sur la fiche | Fiche : 12, 13, 14, 16, 18, 20, 24, soit 7. Liste : 5. Graisses 400 et 600, plus 700 dans les seules pastilles d'initiales | Écart venu de la famille approuvée, dont l'échelle a six tailles. Réécrire l'exigence, et supprimer le 20 px de la fiche, qui est hors échelle |
| EX-B-10 une couleur d'action, trois de sens | Le vert dit aussi « Enregistré », « Tout est à jour » et l'étape passée ; le bleu dit à la fois « lien » et « aujourd'hui ». Couleurs vives : fiche 2,23 % pour 2 % permis, liste 2,44 % | En partie venu de la famille. Le bleu à deux sens est un défaut réel, mais léger |

### EN PARTIE

| Exigence | Ce qui manque | Nature |
|---|---|---|
| EX-F-02 un seul endroit pour modifier | Le responsable n'est pas visiblement modifiable ; la facture d'hiver est affichée à deux endroits sans dire lequel se modifie | Défaut réel léger |
| EX-F-04 groupes repliés | « Détails résidentiels » et « Tout ouvrir » absents au téléphone | Défaut réel |
| EX-F-05 un chiffre, une valeur | Facture et kWc cohérents ; économie et retour sur investissement nulle part | À trancher |
| EX-F-06 dates à droite | Elles sont à gauche ; tout le reste est tenu (6 entrées visibles en 1440) | Choix de la famille, à garder |
| EX-F-08 journal pendant l'appel | Bouton présent, panneau non dessiné | Écran à dessiner |
| EX-F-09 message préparé | Bouton disparu | Défaut réel |
| EX-F-17 filtres | 5 filtres nommés ; « Sans responsable » non visible | Défaut réel léger |
| EX-F-18 prochaine action | « Plus tard » absent de la liste ; le tri est un texte, pas un bouton | Défaut réel |
| EX-U-06 état d'enregistrement | Seul l'état final est dessiné ; au téléphone, ✓ sans mot | À compléter |
| EX-U-08 changer d'étape en 2 clics | Bon sur ordinateur ; rien ne s'ouvre au téléphone | Défaut réel |
| EX-U-16 déplacer par menu | Bouton présent, menu non dessiné | Défaut réel |
| EX-U-20 cibles assez grandes | Champ de recherche de 22 px de haut | Défaut réel |
| EX-U-25 le nom est un lien | Oui sur ordinateur ; aucun lien dans la liste au téléphone | Défaut réel |
| EX-B-03 contrastes | Texte bon partout. Recherche et note sans contour à 3:1 ; anneau et signe plus dorés à 2,58:1 | Choix de la famille, à assumer par écrit |
| EX-B-04 un seul bouton plein | Fiche : « Appeler » en or et « Noter » en nuit | Comme la fiche chantier approuvée |
| EX-B-06 champ vide | « + Ajouter » sur la fiche, « Ajouter » sans plus dans la liste | Défaut réel léger |
| EX-B-08 carte du kanban | Elle dit les kWc, pas un montant | À trancher |

## 3. Mesures par script

**Textes rognés ou qui débordent : 0**, sur les 8 combinaisons : 3 écrans en 1440 × 900 et en 1366 × 768, 2 écrans en 390 × 844. Le détecteur a été
essayé sur des chiffres rognés exprès : il les trouve. Avec un nom de 40 caractères, la fiche, les cartes et le téléphone passent à la ligne proprement ; le
tableau coupe le nom par « … », sans bulle qui donne le nom entier (`nom40-*.png`).

**Contrastes de texte sous 4,5:1 : 0.** Le plus bas : fiche 4,73 ; liste et kanban 5,18 ; fiche téléphone 5,20 ; liste téléphone 4,71.

**Zones tactiles sous 44 px au téléphone : 1**, le champ de recherche (216 × 22 px). À la souris, sous 24 px : 1, le même (315 × 22 px).

**Tailles et graisses réellement utilisées**

| Écran | Tailles (px) | Graisses |
|---|---|---|
| Fiche | 12, 13, 14, 16, 18, 20, 24 | 400, 600 |
| Liste | 12, 13, 14, 18, 20 | 400, 600 |
| Kanban | 12, 13, 14, 16, 18, 20 | 400, 600 |
| Fiche téléphone | 12, 13, 14, 18, 20 | 400, 600 |
| Liste téléphone | 12, 13, 14, 20 | 400, 600 |

S'y ajoute le 700, dans les seules pastilles d'initiales.

**Erreurs de console, de page ou de réseau : 0.**

**Ce qui tient à l'écran** : 16 lignes entières en 1440, 13 en 1366 (38 px chacune) ; 20 cartes puis 16 ; 8 leads au téléphone (75 px chacun) ; dans le fil,
6 entrées en 1440 et 5 en 1366. Aucun défilement de côté.

**Gestes du tableau de `CHOIX.md` absents**

- Nulle part : « Message préparé », score, « Sans responsable », « Ne plus contacter », Calendrier, Graphiques, Carte, Prévision.
- Derrière un « ⋯ » ou un menu non dessiné : Archivés, Express, Doublons, Importer, Exporter, Archiver, questionnaire, arrêter la cadence.
- Au téléphone : « Sauter », « Détails résidentiels », « Tout ouvrir », responsable, lead précédent, position.

**La maquette dans une vraie fenêtre** : sa barre d'outils réduit l'écran à 98 % et oblige à défiler (964 px pour 900). Ouverte sur un vrai téléphone, elle
montre d'abord la fiche ordinateur à 25 %, illisible (`vrai-390.png`). Si Reda l'ouvre sur son téléphone, l'envoyer d'abord sur « Fiche, téléphone ».

**Données inventées** : je n'ai vu aucun nom qui ressemble à une vraie personne. Les noms sont du type « Omar Démonstration », les numéros en
+212 6 00 00 00 xx, les vendeurs « Commercial 1 » et « Commercial 2 ».

## 4. Beauté, écran par écran

Comparaison avec les captures approuvées des chantiers (`Chantiers.png`, `Fiche.png`, `TelIntervention.png`). Cette partie est un avis, sauf les chiffres.

| Écran | Jugement | Pourquoi |
|---|---|---|
| Fiche, ordinateur | un cran moins polie | Même matière, moins de calme. La ligne du titre porte quatre choses. Le panneau nuit a 6 boutons, contre 1 sur la fiche approuvée. Les chiffres clés font 20 px, contre 24. « Le reste de la fiche » est étiré : lignes creuses de 69 px et jauges minuscules. |
| Liste | nettement moins polie | Deux rangées de pastilles avant le premier lead. Six signaux par ligne : rond coloré, barres d'étape, pastille rose, carré du téléphone, rond du vendeur, chiffre gras. La colonne rose fait un mur. « 163 leads à traiter » est écrit deux fois côte à côte. |
| Kanban | même niveau, ou presque | Le plus proche de l'approuvé. Il manque un filet qui sépare le lead de son action, et 48 px sont perdus en haut. |
| Fiche, téléphone | même niveau | Le meilleur écran : une action, une note, un appel, puis des lignes calmes. |
| Liste, téléphone | propre, un peu répétitive | Lisible et confortable, mais 8 lignes identiques avec rose, vert et carré gris. |

### Les 10 retouches qui embelliraient le plus, classées

Les valeurs des retouches 1 à 6 et 8 à 10 ont été essayées sur la maquette, dans mon navigateur seulement. Résultat : `retouche-fiche-1440.png`, `retouche-liste-1440.png`,
`retouche-kanban-1440.png`, leurs jumelles en 1366, et `retouche-barre-1366.png`. Aucun débordement n'est apparu.

1. **Liste et kanban : une seule barre.** Retirer le titre, qui répète la première pastille, et ranger les cinq filtres sous un bouton « Filtres ». Les cinq noms
   restent écrits dans son menu ; « 1 041 fiches masquées », « Tout montrer », le tri et « Colonnes » vont au pied du tableau.
   `.filtres{display:none}` et `.vues .t{display:none}`. Mesuré : première ligne à 222 px au lieu de 270, première carte à 213 au lieu de 261. Le bouton tient en 1440 et en 1366.
2. **Liste : casser le mur rose.** Sous 5 jours, le chiffre seul, sans fond.
   `.table .jr:not(.fort){background:none;padding:0;min-width:42px}`
3. **Fiche : sortir « Annuler » de la ligne du titre**, en message flottant qui s'en va.
   `.annule{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:20;background:#0c1335;color:#fff;min-height:44px;border-radius:12px;box-shadow:0 12px 32px rgba(12,19,53,.24)}` et `.annule .b{background:rgba(255,255,255,.12);color:#fff}`
4. **Panneau nuit : calmer la seconde rangée**, pour que l'or soit seul.
   `.action .rangee+.rangee .b{background:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);font-weight:400}`
5. **Chiffres clés à la taille approuvée.** `.faits .n{font-size:24px;line-height:28px}`. La taille 20 px disparaît ainsi de cette bande.
6. **« Le reste de la fiche » : ne plus l'étirer.** `.droite .carte:last-child,.droite .carte:last-child .gr{flex:0 0 auto}`, `.gr button{font-size:14px}`,
   `.jg{display:none}`. Laisse environ 75 px de papier sous la carte en 1440 : c'est plus calme que des lignes creuses.
7. **Fil : un peu d'air.** `.ev{padding:9px 0}` en 1440 seulement ; garder `4px 0` en 1366. Non essayé : vérifier que 5 échanges restent visibles.
8. **Liste : le carré du téléphone n'apparaît qu'au survol**, l'icône reste.
   `.table tbody .pt.fond{background:none;color:#656b8c}` et `.table tbody tr:hover .pt.fond{background:#f5f4f0;color:#0c1335}`
9. **Énergie : libellés à la taille du texte.** `.ch label{font-size:14px}`
10. **Kanban : un filet avant l'action**, comme sur les cartes de chantier.
    `.fiche .l3{border-top:1px solid rgba(12,19,53,.07);margin-top:10px;padding-top:8px}` Essayé dans les deux formats :
    les 5 cartes par colonne tiennent en 1440 et les 4 en 1366, à condition d'avoir fait la retouche 1.

### Avis facultatifs

- Un seul ton de rond pour les initiales de la liste (`#ecebe5`, texte `#3d4468`) la rendrait encore plus calme, au prix d'un repère de couleur.
- `dir="auto"` sur le champ de note, pour écrire en arabe sans gêne.
- Une bulle avec le nom entier quand le tableau le coupe.

## 5. Ce que je n'ai pas pu vérifier

- Les 23 exigences non montrées : vitesse, pannes, réseau coupé, deux comptes, retour en arrière, squelette de chargement.
- La correspondance entre les champs dessinés et les vrais champs du CRM, donc les totaux « 4 / 9 », « 2 / 14 » et les autres.
- Le cadre réel du CRM autour de ces écrans (barre et rail viennent des chantiers).
- Un vrai téléphone, le soleil, Safari et Firefox : tout a été mesuré dans Chromium, sur ordinateur.
- Le lecteur d'écran et le parcours complet au clavier. Seul Échap a été essayé, sur le menu d'étape.
- La lisibilité du dégradé nuit : contraste calculé à son point le plus clair, pas mesuré sur chaque pixel.
- Le goût de Reda : seul son regard peut confirmer EX-B-01.
