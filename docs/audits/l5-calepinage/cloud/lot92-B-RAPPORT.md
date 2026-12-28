# Lot 92, cloud B (écran)

**PRÊT À JUGER bfb51e6703** : V1 à V4, T1 à T5, P1 à P3, P5 à P8. P4 : images produites par la CI, à télécharger depuis le poste local.

## V1 à V4 — défauts du relecteur K

| Point | Ce qui change | Preuve | Commit |
|---|---|---|---|
| **V1**, L92K-5 | « Renseigner » ouvre la fiche du bon panneau, curseur dans le champ manquant (`/stock?produit=<id>&champ=<clé>`). L'article est lu seul, sans attendre tout le catalogue. Article archivé ou supprimé : l'écran le dit. Aucun panneau connu (cas 907) : le bouton devient « Choisir le panneau » et mène à l'étape Panneaux. | `StockList.test.jsx` « ACAL700 : `&champ=…` » et « ACAL700 : un article hors de la liste » ; `DiagrammePertes.test.jsx` « ACAL2144 » et « ACAL700 — la phrase du plafond s'accorde » (singulier et pluriel). Vu au navigateur sur ma pile : le curseur est dans « Coefficient de température Pmax ». | `ddf6a2c0bb` |
| **V2**, L92K-4 | L'écran attend 120 s, le `--timeout` du serveur. Il dit « Création des trois variantes en cours : jusqu'à deux minutes ». La fenêtre ne se ferme pas et aucun second envoi ne part. Après une réponse perdue, le même devis au même pourcentage garde sa clé, même fenêtre rouverte. | `DevisList.test.jsx` « ACNC13 / L92K-4 » ; `ventesApi.acceptation.test.js` « L92K-4 » | `8a44224412` |
| **V3**, L92K-1 | Une seule zone défile, le titre et les deux boutons restent à l'écran, la boîte est plus large. | `calepinage-mesures-hauteurs.spec.js` « Lot 92 (V3) », vert ici : 1440 × 900, 8 avis et 12 lignes ; aucun avis coupé, une zone qui défile, boutons entre 0 et 900 px. La réponse de `reviser/` y est simulée. | `8d5d5d51e3` |
| **V4**, 403 | Un refus de clé est retenu une heure par le navigateur : l'atelier rouvert part du fond neutre et le dit. Les polices ne sont plus demandées au fournisseur qui refuse. La clé n'est plus écrite en console. | `roofConfig.test.ts` « V4 ». Au navigateur, avec un 403 simulé : 4 erreurs par ouverture avant ; 1 à la première et 0 à la suivante après. | `bd0221b063` |

**Limites à connaître**

- V1 : pourquoi l'article 1273 (dossier 984) n'ouvrait rien n'est pas prouvé ; ma pile n'a pas ce dossier. Deux causes possibles sont couvertes :
  liste longue à charger, article archivé.
- V1 : clause 6 de L92K-5 **pas corrigée**. Sur 907, « Chaleur des panneaux » n'a que « Voir les étapes », car le serveur la range dans
  `non_localisables`. Voir « Pour cloud A ».
- V4 : la première ouverture garde une ligne d'erreur, écrite par le navigateur lui-même. Seul un serveur qui n'enverrait pas une clé refusée
  l'éviterait. Une clé réparée n'est reprise qu'au bout d'une heure sur un poste qui a vu le refus.
- V4 : l'origine du 403 vu par le relecteur (style de carte ou autre) n'est pas lue dans son journal ; j'ai corrigé celui que je reproduis.

## T1 — écarts de fidélité : ce qui reste

Fermé depuis : la bande des chiffres de la tablette (451 × 62, comme la maquette ; `d3ee10ca0a`). Restent :

| Écart restant | Raison | Décision |
|---|---|---|
| Rampe à sept teintes | la même liste est tenue par un contrat et un module du serveur | à faire avec cloud A |
| « De la consommation » ; « Production, 1re année » | mots choisis | D-ACAL-204 ; D-ACAL-213 et 219 |
| « Montrer au client », « Relevé » | ajoutés à la maquette | D-ACAL-271 |
| Tuile « Écart avec PVGIS » | affichée seulement si calculée | D-ACAL-202 et 208 |
| « Rapport d'étude » plus haut | avis sur le facteur CO₂ | D-ACAL-374 |
| Mots de la vue client | mots actuels gardés | D-ACAL-382 |
| « Aucun devis n'est lié… » | explique le bouton grisé | D-ACAL-191 |
| Plan en paysage ; réglette de plage totale | le serveur produit le plan ainsi ; aucune plage totale sourcée | donnée absente |
| Points à régler, choix recommandé, étapes non comptées, année basse, dans 25 ans, avis d'imagerie, hauteur des murs, part de consommation, « Retour à l'atelier » | dépendent du dossier ou de l'écran d'origine | donnée du dossier |

Questions pour le fondateur, sans décision à ce jour :

1. « Le devis portera : … » à l'étape Documents : je recommande de **le garder**, il dit ce que le devis va contenir avant de le générer. D'accord ?
2. « Voir les autres (Expert) » : je recommande de **le retirer**, le bouton Expert du bandeau mène au même endroit. D'accord ?

Tant que la rampe et ces deux réponses manquent, les écrans Panneaux et Documents ne sont pas identiques à la maquette. Le verdict est au relecteur.

## T2 et T3 — clauses et preuves

| Tâche | Clause du « fini quand » | Preuve |
|---|---|---|
| ACAL700 | héros « au plus » | `EtapeResultats.test.jsx` « carte « au plus » et « Pour un résultat complet » côte à côte » |
| ACAL700 | phrase du plafond, singulier et pluriel | `DiagrammePertes.test.jsx` « ACAL700 — la phrase du plafond s'accorde » |
| ACAL700 | étapes comptées | `DiagrammePertes.test.jsx` « ACAL1305 — « N étapes sur M » » ; `PanneauProduction.test.jsx` « incomplet : plafond, n étapes sur N… » |
| ACAL700 | liste « Pour un résultat complet », « Renseigner » | `PanneauProduction.test.jsx`, même cas ; V1 pour l'ouverture du champ |
| ACAL700 | « Démarrage rapide » | `EtapeResultats.test.jsx` « « Démarrage rapide » ne compte que ce que « Remplir » remplit » |
| ACAL700 | « Ce qui est déjà sûr » | `EtapeResultats.test.jsx` « carte sombre + … dans cet ordre » |
| ACAL700 | complet : aucun de ces blocs | `BandeauProvenanceProduction.acal.test.jsx` « ACAL700 — un résultat complet ne rend aucun des blocs » |
| ACAL1917 | trois chiffres sur les deux cartes à l'ouverture et après rechargement | `EtapePanneaux.test.jsx`, cas ACAL1917 (l. 610 et 2313) ; `EtapeSchema.test.jsx` « la part de la consommation servie des deux cartes (ACAL1917) » ; attente acceptée, D-ACAL-393 |
| ACAL2170 | hauteur du graphique, noms de mois au-dessus du pied | `calepinage-mesures-hauteurs.spec.js` « Lot 69 (a) », vert ici ; la tâche demande aussi le job e2e de la PR |
| ACAL1286 | specs citées vertes | **partiel** : studio, mesures-ecran et tactile vertes ici ; parcours garde 5 rouges, présents aussi sur la base ; perf dépasse 200 ms ici |
| ACAL1286 | étape Toit : 33 contrôles et 6 tailles de texte au plus | remplacée par 35 et 7 (D-ACAL-271 et 306) ; base à relever par l'orchestrateur |
| ACAL1346 | tactile verte, quatre scénarios | **partiel** : Chromium vert ici ; WebKit absent, à lire sur la CI de la PR |
| ACAL1347 | sous 200 ms au repos, ou cause écrite avec la mesure | **non tenue ici** : 264 et 240 ms au repos, base 248 ms. Ma machine n'a pas de carte graphique, ce qui peut l'expliquer sans le prouver ; à remesurer sur le poste local |
| ACAL890 | mesures à trois tailles et limite lue du fichier | T4 ci-dessous |

ACAL700, à voir par le relecteur sur la pile : le clic « Renseigner » sur 984 et 907 ; un dossier à deux pertes manquantes ou plus ; remplir la
donnée, relancer, et voir le résultat devenir complet (demande PVGIS).

## T4 — ACAL890, limite mesurée

La spec a écrit `calepinage-perf.limite.json`. Deux séries, trois passes par taille, machine au repos (charge 0,6 à 1,2 sur 4 cœurs au départ) :

| Modules | Série 1, médiane | Série 2, médiane (au fichier) | Seuil |
|---|---|---|---|
| 2 000 | 352 ms | 280 ms | 500 ms |
| 5 000 | 448 ms | 456 ms | 500 ms |
| 10 000 | 600 ms | 576 ms | 500 ms |

- **Changement visible** : la limite de « Remplir automatiquement » passe de 2 000 à **5 000** panneaux par zone, par la règle écrite (plus grande
  taille sous le seuil). Elle est au ras : des passes isolées à 5 000 ont donné 544 et 584 ms.
- Mesure prise dans un conteneur cloud sans carte graphique, pas sur le runner ; le fichier le dit maintenant (`banc`).
- La limite est jugée au seuil de la CI (500 ms) quel que soit le poste. Marge de 100 %, celle déjà choisie.
- Conséquence : la spec rejouera ces trois tailles à chaque e2e complet, environ 4 minutes de plus.

## T5 — constats du relecteur J

- L92J-1 et L92J-2 : corrigés au serveur par cloud A (`354f7d71ef`). Recherche dans `frontend/src` et `apps/web/src` : aucun texte d'écran ne les redit.
- L92J-3 : corrigé à l'écran (`7c5bc5a5b8`) ; test réécrit dans `EtapeResultats.test.jsx`.

Fidélité aux maquettes et suites (P1 à P8).

Mesures prises sur ma pile, au calepinage d'essai simulé (12 panneaux), par le banc `calepinage-maquettes.spec.js` et une sonde de boîtes.

## P1 — ACAL1835, tablette 1180 × 820 (`Tablette.dc.html`)

Corrigé, avec la mesure maquette / écran avant / écran après :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| Légende | 238 × 60 | 238 × 56 | 238 × 60 |
| Mots de la légende | Ombragé, Plein soleil | accès solaire 93 %, plein soleil 100 % | Ombragé, Plein soleil (accès chiffrés en info-bulle) |
| Légende vide pendant le calcul des teintes | non | vide jusqu'à la teinte | rampe et mots dès que la pose est lue |
| Barre du soleil | 402 × 60, x 350 | 392 × 56 | 400 × 60, x 350 |
| Bouton « Lire la journée » | 48 × 48 | 44 × 44 | 48 × 48 |
| Bornes « 5 h / 19 h » sur la barre | absentes | présentes | absentes à la tablette |
| Zoom | 48 × 98, x 748 | 46 × 89, x 742 | 48 × 97, x 748 |
| Bande des chiffres | 451 × 62 | 511 × 62 | 451 × 62 |
| Guidé / Expert | dans le bandeau | dans « Plus » | dans le bandeau |
| « Le plus de panneaux » | chiffres, puis la mention | mention, puis chiffres | chiffres, puis la mention |
| Pastille d'état sur la carte | absente | 320 × 83 | 320 × 42 |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Rampe d'ensoleillement | sept teintes, #00224e à #fee838 | #1f3b73 à #f59e0b | **à corriger avec cloud A**, voir « Pour cloud A » |
| Quatrième chiffre | De la facture | De la consommation | D-ACAL-204 |
| Troisième chiffre | Production · estimation | Production · 1re année | D-ACAL-213, dossier simulé |
| Mention de la carte « Le plus de panneaux » | dépasse la consommation | ≈ 53 % de la consommation | part servie ; aucun champ ne dit le dépassement |
| « Montrer au client », « Relevé » | absents | dans « Plus » | D-ACAL-271 |
| Choix recommandé coché | 12 panneaux | 6 conseillés pour 12 posés | donnée du dossier |
| Pastille d'état | absente | 320 × 42 | seulement quand l'imagerie manque (ici et sur l'ERP d'essai) |

Commandes visibles : 21 pour 22 à la maquette (le banc en lit 26, il compte 5 entrées du menu « Plus » fermé). Avec un avis d'ombre
et ses deux boutons : 23, le curseur d'heure étant compté ici et pas à la maquette (D-ACAL-285 suit le compte mesuré).

Le banc ne trouve plus aucun libellé manquant sur « Tablette ». Trois libellés sont passés dans les absences acceptées, avec leur raison.

- **Tests** : `EtapePanneaux.test.jsx` (« ACAL2088 — légende chiffrée », cas tablette), `constructeur.test.js` (« R26-4 »),
  `BarreProjet.test.jsx` (« tablette (P89-9) »).
- **Geste** : tablette 1180 × 820, ouvrir l'étape Panneaux d'un dossier posé ; la rampe et ses mots sont là avant les couleurs.

## P2 — ACAL1834, étape Documents 1440 × 900 (`Documents.dc.html`)

Corrigé :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| Aperçu | 320 × 626 | 320 × 357 | 320 × 626 : les deux pages couchées du plan, l'une sous l'autre |
| Encadré bleu | finit à y 884 | finissait à y 595 | finit à y 884, texte de la maquette |
| Vignettes des cartes | 66 × 89 | 42 × 57 | 66 × 89 |
| Cartes | 146 et 142 px | 133 à 185 px | 136 px, 179 pour « Rapport d'étude » |
| « Régler : … » en plus sous la pastille | absent | présent | la pastille est le bouton |
| Contrôles bons | listés | tous repliés | listés dans la place libre : 8 lignes à l'écran avec un seul point à régler, bouton du devis toujours visible |
| Carte de gauche | finit à y 884 | y 884 (B74) | y 884 |
| Pastille « ! » du rail | présente avec « 1 à régler » | texte seul | présente avec le texte |
| Retour | flèche seule, titre à x 97 | « ‹ Calepinages », titre à x 142 | flèche seule, titre à x 95 |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Nombre de points à régler | 1 | 7 | donnée du dossier d'essai ; avec sept points, la liste dépasse le cadre de 7 px et défile |
| « Rapport d'étude » | 142 px | 179 px | l'avis sur le facteur CO₂ non réglé, trois lignes et son lien |
| « Le devis portera : … » | absent | 3 à 4 lignes | dit au commercial ce que le devis va contenir ; resserré d'une ligne. **Question au fondateur : le garder ?** |
| « Voir les autres (Expert) » | absent | en tête | seul chemin vers les autres documents depuis le mode Guidé |
| « Montrer au client » | absent | bandeau | D-ACAL-271 |
| Page du plan | debout | deux pages couchées | le serveur produit le plan en paysage |

Le banc ne trouve plus de libellé manquant sur « Documents » : 18 sont passés dans les absences acceptées, chacun avec sa raison.

- **Changement voulu** : un test du 21/12 interdisait la phrase « prépare ce devis » dans l'encadré, sans décision du fondateur ; la
  phrase de la maquette est rétablie et ce test ajusté. La flèche seule vaut pour toutes les étapes à partir de 1280 px, comme les
  écrans v2.
- **Tests** : `PretAEnvoyer.test.jsx` (« lot 91 (P2) »), `PanneauDocuments.test.jsx` (« ACAL1726 : la pièce PDF choisie »),
  `themeAtelier.test.mjs` (« lot 40 »).
- **Geste** : 1440 × 900, étape Documents, un dossier avec un point à régler, puis un dossier avec plusieurs points.

## P3a — ACAL1302, étape Résultats 1440 × 900 (`Resultats.dc.html`)

Corrigé :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| « Mois par mois » | 760 × 448 | 760 × 312 | 760 × 448 |
| « Du soleil au réseau » | tous les postes visibles | coupée à « Chaleur » | tous visibles, postes de 44 px, bouts de 52 px |
| Barres des postes | 264 px, nom à 146 px | 210 px, nom à 200 px | 264 px, nom à 146 px |
| Point doré des valeurs publiées | Poussière, Autres pertes | absent | présent |
| Paragraphe « Effet sur la production… » | absent | deux lignes sous le titre | dans « Voir les N étapes », là où les deux grandeurs se lisent |
| « Soleil reçu » | « Soleil reçu » | « Soleil reçu par les panneaux » | « Soleil reçu » |
| Rangée du bas | une carte de 970 × 104 et le bouton | trois blocs, sous un filet | une carte de 970 × 104 et le bouton |
| Titre du bas | « Ce que ce résultat suppose », « 3 valeurs publiées, pas mesurées… » | « Pertes supposées », « 3 pertes appliquées au calcul » | celui de la maquette, si les trois sont bien des valeurs publiées |
| « Préparer les documents » | 330 × 104, rayon 22 | 340 × 52 | 330 × 104, rayon 22 (résultat complet, Guidé, bureau) |
| Phrase sous la production | « année moyenne », 10 px sous le chiffre | « année moyenne (P50) », 44 px sous le chiffre | « année moyenne », 10 px sous le chiffre |
| Points de la courbe | sur le trait | cachés par le trait | sur le trait |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Tuile « Écart avec PVGIS » | présente | absente | D-ACAL-202 : seulement si l'écart est calculé ; PVGIS injoignable |
| Pastilles « Année basse » et « Dans 25 ans » | présentes | absentes | valeurs non servies sur ce dossier : pas de variabilité météo, pas de dégradation sur la fiche du module |
| Réglette et « Dans la plage habituelle » | présentes | absentes | le serveur ne publie aucune plage totale (« aucune bande sourcée ») |
| « Production sur la durée… » dans la carte du bas | absent | 2 lignes de 12 px | dit le champ à renseigner ; disparaît avec la dégradation |
| « 4 points électriques restent à régler » | absent | 33 px au-dessus de la carte de droite | état du dossier |
| « + N étapes non comptées », « non compté » | absents | sous 4 postes | état du dossier |
| « Montrer au client » | absent | bandeau | D-ACAL-271 |

- **Changement voulu** : ACAL1958 donnait un seul gabarit de 340 × 52 au bouton du bas. La maquette v2, qui fait foi (D-ACAL-233), le
  veut à 330 × 104 sur le résultat complet ; les états « incomplet » et « avant simulation » gardent 340 × 52.
- Avec un devis lié, le milieu descend de 448 à 390 px : la ligne qui dit ce que le devis annonce reste visible sans défiler. Écrit
  dans la feuille de style, pas encore vu à l'écran avec un tel dossier.
- **Tests** : `EtapeResultats.test.jsx` (« trois pertes servies »), `themeAtelier.test.mjs` (« R41-2 »).
- **Geste** : 1440 × 900 puis 1280 × 800, étape Résultats d'un dossier simulé.

## P3b — ACAL1314, vue client au téléphone 390 × 844 (`TelephoneClient.dc.html`), et ACAL1838 au bureau

Corrigé :

| Écart | Maquette | Avant | Après |
|---|---|---|---|
| Angle de la maison | de trois quarts, face aux panneaux, pignon à droite, presque à hauteur d'homme | par le coin, inclinaison 58° | face aux panneaux, décalé de 32°, inclinaison 68° : l'égout descend et le pignon remonte comme sur le dessin |
| Murs | crème | gris clair | crème |
| Porte | sur le mur de face | hors du cadre au téléphone | sur le mur de face |
| Soleil | disque à y 118, à droite de l'aide | y 81, derrière la carte du nom | y 118 |
| Phrase sous les chiffres | 2 lignes | 3 lignes | 2 lignes : « Simulée sur votre toit pour une année moyenne à Casablanca. Les montants figurent dans le devis. » |
| Haut de la feuille | y 426 | y 361 | y 379 avec simulation ; y 424 sur un dossier à deux chiffres |
| Bureau 1440 × 900 : largeur de la maison | 680 px | 345 px | 484 px |

Écarts restants :

| Écart | Maquette | Écran | Pourquoi |
|---|---|---|---|
| Haut de la feuille, sans devis lié | y 426 | y 379 | 48 px pour « Aucun devis n'est lié… », qui explique le bouton grisé (D-ACAL-191) ; elle part avec un devis lié |
| Hauteur des murs | 176 px pour 484 de façade | plus hauts | la hauteur et l'emprise sont celles du dossier, jamais redessinées |
| « kWh par an », « de votre facture », « Estimation » | présents | « kWh la première année », « de votre consommation », « Simulation à jour » | D-ACAL-382 : mots actuels gardés |
| « Retour au relevé » | présent | « Retour à l'atelier » | selon l'écran d'où l'on vient |

- Vu aussi sur un toit-terrasse (30 panneaux), un toit à deux bâtiments et un pan orienté 206° : la face des panneaux est montrée.
- **Changement voulu** : la vue client a son propre angle ; « 3/4 » de l'atelier ne change pas. Les murs crème et la porte valent aussi
  pour la visionneuse des liens de confiance, qui partage ce décor : pas regardée à l'écran ici.
- **Tests** : `scene3d.test.ts` (« ACAL435 : cibleVue »), `VueClient.test.jsx` (vue demandée, cadrage, phrase).
- **Geste** : « Montrer au client » à 390 × 844 et à 1440 × 900, toit en pente puis terrasse.

## P3c — ACAL1312, tablette 1180 × 820

- L'écran jugé est celui de P1. La clause des `@media` est tenue : `git grep -n '@media' -- frontend/src/styles/calepinage` ne trouve
  plus aucune règle dans les feuilles 42 et 50 à 55 ; restent la 56, la 58 (téléphone, D-ACAL-359) et la 57 (page de liste, hors coque).

## P5 — « Enregistrer » bloqué après une 502, et 35 s avant l'atelier

**a) Le 409 après une 502 : cause au serveur, attente dite à l'écran.**

- Cause, lue dans le code : `replace-lines` réserve une clé avant d'écrire (`core/idempotency.py::_reserver`). Quand le processus est tué
  (502), rien ne la libère ; elle reste « en cours » **15 minutes** (`RESERVATION_EXPIREE`). Le même corps retombe donc sur ce 409.
  Changer la date de validité débloque, comme vu en L90I-2 : le corps n'est plus le même.
- L'écran réessayait toutes les 2 s pendant 4 min **sans rien dire**. Maintenant, au 3e refus : « Le serveur est encore en train de traiter
  votre enregistrement précédent : l'écran réessaie tout seul. Gardez cette page ouverte, vos saisies y sont toujours. » ; retiré à la fin.
- Test (rouge avant) : `DevisGeneratorVerrouEdition.test.jsx`, « 409 « en cours » qui dure ». Pas rejoué avec une vraie 502.
- **Le déblocage lui-même est pour cloud A** (voir plus bas).

**b) Les ~35 s : pas reproduites, l'écran n'y ajoute rien.** Mesuré sur ma pile (devis 54, calepinage 1067), du clic à l'atelier :

| Cas | Temps | Dont |
|---|---|---|
| Devis non modifié | 1,0 s | aucun enregistrement (R2-19) |
| Un prix modifié, essai 1 | 3,9 s | `replace-lines` 2,2 s, `etude-params` 0,5 s |
| Un prix modifié, essai 2 | 4,3 s | `replace-lines` 2,8 s, `etude-params` 0,5 s |

L'écran n'attend que ces deux appels. Les 34,8 s et 36,2 s, relevées pendant des 502, viennent probablement de l'ERP d'essai saturé : non
prouvé, ses journaux n'ont pas été lus. Pour trancher : rejouer le clic sur la pile de revue au repos, onglet réseau ouvert.

## P4 — ACAL1426 et ACAL384, images de référence : produites, PAS ENCORE AU DÉPÔT

Le workflow `calepinage-visuel-images.yml` les produit sur le runner et les compare dans une seconde passe ; run 52152115894 réussi sur
08d08b37d4. Le stockage des artefacts GitHub est refusé par le réseau de cette session (403) : je ne peux ni les télécharger ni les ranger.
Je n'ai pas commité celles de ma machine, la spec exige celles du runner.

En regardant les mêmes huit images produites ici, un défaut trouvé et corrigé : dans la colonne étroite du mode Expert, la pastille
« 5 points à régler (toutes les étapes) » débordait de son fond (`55-etape-documents.css`). Il faut donc prendre les images d'un run
**postérieur à ce commit** : run 52155686847, réussi sur c000dd6ed2 (seconde passe de comparaison comprise). Vu sans le corriger : à 1280 px, « Enregistrer le calepinage » tient sur deux lignes.

Reste à faire depuis le poste local, à la racine du dépôt :

```bash
gh run download 52155686847 -n calepinage-visuel-images -D .
```

Vérifier que les 8 PNG arrivent sous `frontend/e2e/calepinage-visuel.spec.js-snapshots/`, les regarder, les commiter.

## P6 — tâches encore ouvertes, une ligne chacune

Specs rejouées sur ma pile (Chromium, sans PVGIS ni fond de carte) :

| Spec | Résultat |
|---|---|
| `calepinage-mesures-hauteurs` | 9 verts, après la correction dite plus bas |
| `calepinage-mesures-ecran`, `calepinage-onglets`, `calepinage-a11y`, `calepinage-parite-crm`, `calepinage-studio` | verts |
| `calepinage_tactile` | 22 verts, 2 délais dépassés pendant que la suite vitest tournait. Rejoués seuls : verts |
| `calepinage-parcours` | 8 verts, 6 rouges : 1 corrigé (plus bas), 5 rouges aussi sur la base |
| `calepinage-atelier-telephone` | non jugée : 9 cas exigent WebKit, absent ici |
| `calepinage-visuel` | 9 verts en mode production d'images |
| `calepinage-perf` | rouge ici, voir ACAL1347 |

| Tâche | État côté écran |
|---|---|
| ACAL1917 | Code et tests faits. L'attente après enregistrement est acceptée par le fondateur (D-ACAL-393) : prête à juger |
| ACAL2170 | Faite : le cas « Lot 69 (a) » n'est plus en `fixme`, il passe sur ma pile |
| ACAL1286 | Specs réalignées. Rien d'autre à construire côté écran ; reste à lire la CI de la PR |
| ACAL1346 | Rien à construire de vu : `calepinage_tactile` verte en Chromium. Reste la preuve WebKit, impossible ici |
| ACAL1347 | PAS atteinte ici. Pire geste sur 500 modules, plafond 200 ms : lot 92 = 264 et 240 ms, base c5952c3183 = 248 ms (médianes, charge attendue sous 0,8 avant chaque mesure). Sous charge : 264 à 280 contre 216 à 256. L'écart entre les deux est du même ordre que la dispersion ; une petite aggravation n'est pas exclue. À remesurer sur le poste local |
| ACAL1426, ACAL384 | P4 |
| ACAL1302, 1312, 1314, 1834, 1835 | P1 à P3, à juger par un relecteur neuf |
| ACAL464, 2173 | Serveur (cloud A dit ACAL464 prête à juger) |
| ACAL2060 | Serveur, plan transverse |
| ACAL487 | Bloquée : la page publique qui porterait la vue 3D n'est pas routée ; son corps de tâche reste à écrire |
| ACAL2149 | Geste de l'orchestrateur : lancer la commande sur la vraie base et montrer la liste à Reda |
| ACAL2147, 2148 | Bloquées fondateur. Question : « Voici les devis dont le chiffre changerait : on applique le calcul unique ? » (la liste vient d'ACAL2149) |
| ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029, 2035, 2052 | Acceptations en direct : jouées par l'orchestrateur, jamais par une lane. Celles qui demandent une simulation neuve attendent PVGIS |

## P7 — ACAL1219, facture recalée au barème dans le générateur : défaut réel, corrigé

- **Trouvé en écrivant le test** : la carte « Aperçu de la Simulation » ne disait plus JAMAIS le recalage. Elle lisait `consommation.detail`,
  toujours nul depuis que l'écran suit le moteur unique ; le serveur sert ce détail dans `blocs.etude_horaire.detail_consommation`.
- **Corrigé** : `ApercuSimulation.jsx` lit cette forme, et nomme la facture d'après ce qui est tapé (`entrees`).
- **Test** (rouge avant) : `DevisGeneratorPaybackMoteur.test.jsx`, « ACAL1219 — facture à 900 MAD… » monte tout le générateur, tape 900 et lit
  « Facture d'hiver déclarée 900 MAD : … le calcul retient 831,61 MAD (510 kWh/mois) » ; à 1 400, la ligne disparaît.
- **Limite** : devis rouvert sans rien taper, la phrase dit « Facture déclarée… » sans « d'hiver » (les factures ne sont pas dans le corps).
- **Geste** : Ventes → Devis → nouveau, lead résidentiel, facture d'hiver 900 → la ligne orange est dans « Aperçu de la Simulation ».

## P8 — fenêtre de révision : « peut faire double »

- L'avis arrivait déjà à l'écran (`non_appliquees[].raison`, quel que soit l'article porteur), noyé dans une seule phrase.
- **Maintenant**, sous « À vérifier dans la nouvelle version » : la ligne en gras, « ligne gardée », puis dessous « Peut faire double avec
  « Installation » ». Les autres phrases du serveur ne changent pas.
- **Test** : `reviserDevis.test.jsx` (« lot 90 (B37) »), nourri de la phrase produite par `LIGNE_GARDEE_A_VERIFIER`. Pas vu à l'écran.
- **Geste** : réviser un devis envoyé portant « Main d'oeuvre et pose » en plus de « Installation ».

## Corrigé en rejouant les specs

- **Régression de P3a** : à 1280 × 720, les initiales des mois passaient sous l'écran (bas à 746 px pour 704). Ma règle « une ligne de devis
  suit » l'emportait sur celle des fenêtres basses. Corrigé dans la feuille 56 ; `calepinage-mesures-hauteurs.spec.js` (B78) repasse.
- **Régression de P2** : sur un dossier avec avis (facteur CO₂ absent), la carte DXF sortait du cadre (962 px pour 884) à cause des vignettes
  de 66 px. Elles reviennent à 42 px dès qu'un avis est servi ; sans avis, 66 px comme la maquette. `calepinage-parcours.spec.js` (« cinq
  cartes entières ») repasse.
- **Cinq autres cas de `calepinage-parcours.spec.js` sont rouges sur ma pile, et le sont aussi sur la base gelée c5952c3183**, construite et
  jouée à part : CAL221, CALX130, CALX386, ACAL987, ACAL1641. Pas causés par le lot 92 ; causes non cherchées. Aucun cas de cette spec
  n'est dans la liste des échecs de l'`e2e-full` de `main` du 27/12 (a5aac5023), donc ma pile est la première suspecte.
- **Deux attentes de cette spec changées, voulu** : le pied de Résultats fait 104 px (la maquette) au lieu de 168, son plancher passe de 160
  à 104 ; Guidé / Expert est attendu dans le bandeau de la tablette et non dans « Plus ». Le plafond de 22 ne bouge pas ; le curseur
  d'heure, que la liste de D-ACAL-283 ne compte pas, est mis hors compte par son nom.

## Contrôles joués

- Suite vitest complète et lint sur 07bddb72e6 : lint 0 ; 18 545 tests verts ; un fichier ne se charge pas
  (`maplibreDefault.test.js`, « Denied ID », à cause du lien `node_modules` de ma copie). Il passe 3 sur 3 dans le vrai dossier.
- Une passe plus tôt (08d08b37d4), sous charge, `EtatsDeFin.test.jsx` (prise en main) a eu 1 rouge ; vert seul et vert à la passe
  suivante. Test sensible à la charge, hors de mon périmètre.
- Depuis 07bddb72e6 : deux feuilles de style et ce rapport seulement. Gardes sur c000dd6ed2 toutes à 0, dont `node --test` 4 788 verts.
- `apps/web` : `seo-pages.test.ts` et `seo-dist.test.ts` rouges ici (pages publiques, fichiers non touchés). Base non comparée.

## Goldens régénérés (changement voulu, P2)

`toitureDesign.calepinage.html` et `toitureDesign.devis.html` : un seul attribut de plus, `title="Retour aux calepinages"` /
`title="Retour aux devis"`, sur la flèche de retour qui n'a plus de texte visible au bureau. Rien d'autre ne change.

## Pour cloud A

- **« Chaleur des panneaux » sans bouton (L92K-5, clause 6)** : quand la série météo n'a pas de température, `a_renseigner` range l'étape dans
  `non_localisables` avec un motif technique. Servir une ligne avec sa cible, ou un motif lisible, pour que l'écran propose le geste.
- **Clé d'imagerie refusée (V4)** : ne pas la servir (`carte.available` faux) supprimerait aussi la première erreur en console.
- **Variantes de taille (V2)** : l'écran renvoie la même clé dans `idempotency_key` ; le serveur doit rejouer les mêmes variantes.
- **Rampe v2.** `LANGAGE.md` fixe sept teintes à pas égaux : `[0,34,78] [42,63,109] [87,93,109] [125,124,120] [165,156,116] [210,192,96]
  [254,232,56]` aux accès 0, 1/6, 2/6, 3/6, 4/6, 5/6, 1. `RAMPE_ATELIER` (écran) est tenue par le contrat
  `contract_samples/legende_acces_solaire.json` (`stops_atelier`) et par `rapport_ombrage.py`, tous deux côté serveur : changer l'écran
  seul mettrait la CI au rouge. Il faut les trois fichiers dans le même commit.
- **Plage de pertes totales** : `cascade.plages.total` est toujours nul (« aucune bande sourcée »). L'écran sait dessiner la réglette et dire
  « Dans la plage habituelle » (maquette Résultats) dès qu'une bande totale sourcée est servie.
- **Réservation d'idempotence abandonnée (P5)** : ramener l'expiration sous les 4 min pendant lesquelles l'écran réessaie. À vérifier avant :
  en production gunicorn tourne avec des threads, donc `--timeout 120` ne borne pas la durée d'une requête ; l'écran, lui, abandonne à 120 s.
