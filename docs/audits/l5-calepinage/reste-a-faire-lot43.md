# Reste à faire du calepinage après le lot 42 — tâches ACAL encore ouvertes

Lu le 18/12/2026 sur `origin/dev-lot42` (af5491f41c) : `git grep "^- \[ \] ACAL" origin/dev-lot42 -- 'docs/plans/*.md'` rend 123 lignes. Rien n'est coché par ce fichier ; il classe, il ne décide pas. « Verts » veut dire : test rejoué par la session qui a écrit ce fichier, sauf mention contraire.

| Case | Nombre |
|---|---|
| Constructible sans écran (lanes lancées) | 3 |
| Déjà construite, à prouver | 40 |
| Demande l'écran | 15 |
| Demande une décision | 12 |
| Acceptation en direct (jouée par l'orchestrateur, jamais par une lane) | 18 |
| Générateur de devis (autre session) | 10 |
| Services du moteur et de la conception (autre session) | 21 |
| Fichier à éviter (autre session y travaille) | 4 |

## Constructible sans écran

| Tâche | Titre | Où elle en est |
|---|---|---|
| ACAL2105 | Au téléphone, pendant le tracé du toit, montrer la pastille d'état entière et sortir « Annuler le dernier poin | lane `lot43/trace-telephone` lancée |
| ACAL2107 | Établir l'origine des 403 répétés de la console de l'atelier et les faire cesser | lane `lot43/console-403` lancée (origine à établir sur la pile locale) |
| ACAL2109 | Ne plus faire échouer « Simuler » au premier appui quand le matériel est désigné | lane `lot43/simuler-premier-appui` lancée (ne touche que `tasks.py` et son test) |

## Déjà construite, à prouver

Le code de `origin/dev-lot42` porte déjà la correction et un test nommé : ce qui manque est la preuve (rejeu d'écran, mesure, ou simple relecture avant de cocher).

| Tâche | Titre | Où elle en est |
|---|---|---|
| ACAL1228 | Faire gagner le lead sur les horaires d'une étude C&I quand le commercial réapplique le lead, et dire que la t | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1229 | Donner à la révision d'un devis le délai long des écritures lourdes (120 s) | couverture du lot 42 (`couverture-lot42.md`) : attend l'écran |
| ACAL1233 | Servir l'heure réelle de l'acceptation dans l'historique du lead (« Devis signé »), jamais minuit UTC d'une da | couverture du lot 42 (`couverture-lot42.md`) : attend l'écran (fuseau société / navigateur) |
| ACAL1234 | Déclarer dans la provenance du lead les champs pro que le devis C&I recopie (horaires, équipes, jours, contrat | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1236 | Continuer à sonder l'état du PDF après un sondage manqué (502, délai), et dire l'échec après plusieurs manqués | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1237 | Ranger à l'envoi la base de production de la pose réelle d'un devis résidentiel sans consommation connue, et l | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1238 | Rejouer, avant ACAL1001, un devis tout affleurant de niveau 15 dont on change la quantité de panneaux : la lig | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1239 | Comparer, pour un même lead, l'économie que l'atelier sert sans devis lié et celle du PDF après « Générer le d | couverture du lot 42 (`couverture-lot42.md`) : non reproduit, test de non-régression écrit |
| ACAL1244 | Accepter sur la fiche et le questionnaire une plage horaire qui passe minuit (22 h → 6 h), ne refuser que la p | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1245 | Afficher le responsable servi d'un lead dans le sélecteur d'attribution même quand la liste des utilisateurs n | couverture du lot 42 (`couverture-lot42.md`) : attend l'écran |
| ACAL1263 | Ne plus composer le modèle résidentiel (onduleurs, batterie, Smart Meter) dans un devis en mode Agricole avant | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL1265 | Retirer le jargon du moteur (« INST-PMP (alerte interne) », « (D-AGR-4) ») des messages de pompage servis | `core.tests.test_agr116_conception` vert ; la note « D-AGR-4 et `pompe_existante` sans test » est périmée (deux tests les couvrent) |
| ACAL1271 | Ouvrir l'atelier depuis « Dessiner le toit » sans `window.open` après une requête (bloqué par Safari iOS) | `IdentityRail.test.jsx` (3 cas) verts ; preuve en direct = un vrai iPhone |
| ACAL1532 | Reprise d'ACAL1296 : l'alerte d'ombre s'affiche à l'ouverture d'un dossier enregistré, nomme l'obstacle et dit | tests nommés présents (`shadingUi.test.ts`, `EtapePanneaux.test.jsx`) ; `@after ACAL1501` bloquée (tests cités, non rejoués par cette session) |
| ACAL1620 | Reproduire puis corriger : à la réouverture, le panneau Accès solaire lit l'obstacle enregistré | tests nommés présents (`shadingUi.test.ts` l.1416) ; `@after ACAL1501` bloquée (tests cités, non rejoués par cette session) |
| ACAL1629 | Ne plus afficher le nom d'une exception Python au balayage Optimiser, et dire avant de lancer ce que la météo  | `PanneauOptimiser.test.jsx` (8 cas) + `test_acal_refus_simulation`, `test_moteur_async` verts ; la note « refus météo non intercepté » ne se reproduit plus dans les tests |
| ACAL1638 | Montrer « Le devis annonce » à l'étape Résultats guidée (ACAL995, reste) | `EtapeResultats.test.jsx`, bloc « (ACAL1638) » : 2 verts ; reste « le calepinage 677 lié n'affiche pas la ligne » à voir à l'écran |
| ACAL1641 | Reproduire puis corriger : l'info-bulle d'un module dit sa chaîne (ACAL729, reste) | tests nommés présents (`cablageHooks2.test.ts` l.441, couvre la clause manquante) ; `@after ACAL1620` ouverte (tests cités, non rejoués par cette session) |
| ACAL1644 | Rendre lisibles et touchables les champs de la déclaration batterie, et nommer les refus en français (ACAL788  | tests verts (`PanneauBatterie.test.jsx`, 94) ; reste la mesure des largeurs et de « 10 », « 14 », « 80 » à l'écran |
| ACAL1668 | Choisir une batterie du stock dans l'atelier | sélecteur « Batterie du stock » présent, tests verts |
| ACAL1808 | Tracer son toit au doigt dans l'atelier, hors plein écran, avec des consignes écrites pour le doigt | tests nommés présents (`etatVide.test.ts` l.182) ; `@after ACAL1807` bloquée ; libellé à trancher (tests cités, non rejoués par cette session) |
| ACAL1813 | Reproduire puis corriger : le voile « Utilisez deux doigts pour déplacer la carte » ne s'affiche qu'après un g | tests nommés présents ; reste la preuve WebKit (tests cités, non rejoués par cette session) |
| ACAL1828 | Mettre l'écran « Atelier — Toit (sombre) » à sa maquette v2 | tests nommés présents ; reste un verdict FIDÈLE d'un relecteur neuf (tests cités, non rejoués par cette session) |
| ACAL1917 | Faire afficher à « Le plus de panneaux » ses chiffres dès l'ouverture et garder à « Couvrir la facture » sa pa | `EtapePanneaux.test.jsx` entier vert (133) ; reste ouverture puis rechargement à l'écran |
| ACAL1957 | Ne plus dire « cible de calepinage vide » juste après « Générer le devis » | `useAtelierBoot.test.js`, bloc « ACAL1957 » : 2 verts ; son `@after ACAL1951` est introuvable dans les plans |
| ACAL1966 | Dire la vraie cause d'un anneau posable vide, pas « ne laisse que 0,00 m sur 0,00 m » | tests nommés présents (`motifPanVide.test.ts` l.156, couvre la clause manquante) (tests cités, non rejoués par cette session) |
| ACAL2051 | Dire, dans l'alerte d'ombre de l'étape Panneaux, la perte de production réelle quand on retire les panneaux à  | tests nommés présents ; libellé à relire par le fondateur à la preuve en direct (tests cités, non rejoués par cette session) |
| ACAL2062 | Balayer les refus de saisie du calepinage pour qu'aucun n'affiche un numéro d'erreur ni un nom technique, et p | couverture du lot 42 (`couverture-lot42.md`) : attend l'écran ; clauses d'exception à poser quand elle sera cochée |
| ACAL2063 | Imprimer une ligne de garantie d'onduleur par option, avec la durée lue sur la fiche de l'onduleur de CETTE op | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL2068 | Relever le zoom maximal de la carte de l'atelier pour tenir les 40 % d'ACAL1422 au sud du Maroc | tests nommés présents ; rejeu du 18/12 : un seul passage, Marrakech non joué (tests cités, non rejoués par cette session) |
| ACAL2069 | Corriger la fausse ombre du bâtiment sur la dalle en vue Plan (suite d'ACAL2042) | tests nommés présents (`scene3d.test.ts`) ; reste le rejeu à l'écran (254 / 671, deux thèmes) (tests cités, non rejoués par cette session) |
| ACAL2072 | Aligner les rangées en marge « Pleine rive » quand il reste de la place | tests nommés présents (`alignementRangees.test.ts`) ; reste une capture 1440 × 900 (tests cités, non rejoués par cette session) |
| ACAL2073 | Empêcher « Enregistrer » d'écrire un plan de rectangle sur la surface tracée d'un champ au sol | `ModeTerrain.test.jsx` (5 cas) verts ; le `Files:` vise `atelier/terrain/`, qui n'existe pas (vrais fichiers : `features/calepinage/ModeTerrain.{jsx,helpers.js}`) |
| ACAL2074 | Relire une page publiée pour l'étape `optimiseur` et servir le motif d'absence à un écran (suite d'ACAL701) | tests nommés présents ; aucune page publiée relue étape par étape (tests cités, non rejoués par cette session) |
| ACAL2075 | Nommer la route lente et allonger le délai de lecture de la simulation à l'ouverture d'Expert (suite partielle | `calepinageApi.test.mjs` (10) et `iaApi.tampon.test.js` (16) verts |
| ACAL2081 | Faire répondre le bouton « Plat » sur un pan fermé | tests nommés présents ; rejeu du 18/12 : ÉCHEC au passage 1 (tests cités, non rejoués par cette session) |
| ACAL2084 | Mesurer à blanc les couples panneau-onduleur dont le verdict change avec la borne basse de `5b0b705c4` | couverture du lot 42 (`couverture-lot42.md`) : cochable par tests |
| ACAL2085 | Ramener la liste des devis sous 2 s par page en coupant les calculs d'étude sur le chemin de liste | couverture du lot 42 (`couverture-lot42.md`) : attend une mesure de temps |
| ACAL2103 | Ramener « Pour un résultat complet » à des phrases uniques et des liens nommés par leur cible | un commit de dev-lot42 la dit corrigée (R41-24, 6e2820db48) ; fichier à éviter (`ResultatAvantSimulation.jsx`), tests non rejoués ici |
| ACAL2106 | Nommer les appareils de secours d'un seul nom, sans capitales, et garder le résumé des refus visible | corrigée par 59e3d2a005 (R41-27) ; `PanneauBatterie.test.jsx` -t « R41-27|refus du secours » : 4 verts ; reste le rejeu C1 |

## Demande l'écran

| Tâche | Titre | Où elle en est |
|---|---|---|
| ACAL1193 | Réduire l'étape Documents du mode guidé à l'écran de fin de la maquette | « ≤ 24 contrôles » à mesurer en direct |
| ACAL1276 | Garder la carte de l'atelier pleine largeur à 820 px : menu latéral replié par défaut entre 769 et ≈ 900 px, b | iPad 820 × 1180 |
| ACAL1286 | Réaligner sur la coque les six specs de bout en bout du calepinage qui lisaient l'ancienne page (géométrie du  | amendement proposé (7 tailles de texte au lieu de « ≤ 6 ») ; mesure d'écran |
| ACAL1293 | Assembler l'écran de l'étape « Toit » (tuiles, dimensions, carte pente, obstacles) dans le panneau d'étape | étape Panneaux corrigée (9fac4fb1b5, intégrée) ; Électrique 18 > 16 attend un arbitrage ; noms « Calepinages » / « Ajouter un pan » |
| ACAL1347 | Établir si le glissé de 500 modules dépasse vraiment le plafond de 200 ms hors charge et le ramener dessous | mesure de performance sur pile au repos |
| ACAL1426 | Rétablir la spec visuelle du module Calepinage et ses images de référence | images de référence relues par un œil |
| ACAL1815 | Rendre propre au doigt l'onglet « Horizon lointain » du mode Expert : la pastille « Caler le fond » ne flotte  | chevauchements à 390 × 664, WebKit iPhone |
| ACAL1824 | Garde de la classe K-COUCHE-FIXE : aucune pièce fixe ou flottante (barre du bas, barre d'outils, bandeau, pann | bureau et tablette corrigés (177b16752c, intégrée) ; téléphone : chevauchements listés dans `56-coque-responsive.css` |
| ACAL1831 | Mettre l'écran « Atelier — Schéma » à sa maquette v2 | fidélité à la maquette v2, verdict d'un relecteur neuf |
| ACAL1982 | Ne plus couvrir le toit par la légende et la note satellite à 664 px de haut | chevauchement mesuré au navigateur |
| ACAL2097 | Ne plus rogner le libellé d'attente des tuiles du rail des étapes | mesure `scrollWidth` / `clientWidth` à l'écran |
| ACAL2098 | Cadrer le toit dans les vignettes de la liste des calepinages et rendre leurs cotes lisibles | texte ≥ 12 px non superposé, verdict d'un relecteur |
| ACAL2102 | Dire en bas (étape Documents) le même état « Devis à jour » qu'en haut | fichier à éviter (`BoutonDevis.jsx`) ; preuve = rejeu A4 |
| ACAL2104 | Ne plus couper le titre du projet au téléphone pendant et après « Générer le devis » | fichiers à éviter (`BarreProjet.jsx`, `56-coque-responsive.css`) ; preuve = rejeu A5 à 390 × 664 |
| ACAL2108 | Jouer à l'écran l'alerte de conception refusée (`cal-conception-refusee`) | tâche de preuve d'écran (rejeu D2) |

## Demande une décision

| Tâche | Titre | Où elle en est |
|---|---|---|
| ACAL1217 | Imprimer au format une page l'adresse du client sans répéter la ville et son téléphone formaté, comme le premi | ligne à amender (D-ACAL-181) |
| ACAL1227 | Dire à la commerciale, dans l'étude C&I, que la facture d'été déclarée n'est pas prise en compte (« la consomm | ligne à amender (D-CIQ-28), voir `amendements-lot42.md` |
| ACAL1260 | Reprendre de la fiche du lead la plaque de la pompe actuelle (kW tiré des CV), l'alimentation et les heures de | D-ACAL-292 ouverte (kW de plaque écrit ou non) |
| ACAL1352 | Redescendre le bundle du front aux plafonds d'avant la reconstruction des écrans (total 4 050 Ko gzippé, `roof | suspendue par D-ACAL-244 |
| ACAL2046 | Remettre en service le plafond de poids des écrans du calepinage, et décider du dépassement mesuré | la ligne demande de décider du dépassement de poids |
| ACAL2054 | Relever le niveau de règles d'un BROUILLON resynchronisé, avant le rafraîchissement des études | ligne à amender (D-ACAL-262 / ACAL1709) |
| ACAL2065 | Monter le NIVEAU SEUL des anciens devis non signés au niveau 15, sans recalcul d'étude, À PART et APRÈS ACAL20 | étape 2 GATED sur « liste vue par le fondateur » |
| ACAL2071 | Construire les trois commandes de liste à blanc d'ACAL2061, ACAL2059 et ACAL2065 et montrer au fondateur la li | tag (DECISION) : liste à montrer au fondateur |
| ACAL2110 | Dire ou garder l'option « sans batterie » des poses monophasées de 8,52 kWc | D-ACAL-289 à confirmer |
| ACAL2111 | Montrer ou cacher la carte Soleil au téléphone pendant le tracé selon la décision confirmée | [GATED] : D-ACAL-290 à confirmer |
| ACAL275 | API publique, webhooks calepinage et KPI du hub lisent kWc et modules dans le résultat SERVI (pose / productio | [BLOCKED] : `calepinage.selectors.puissance_et_modules` absent |
| ACAL487 | Ajouter à la visionneuse 3D en lecture seule un soleil animé (heure et mois) sans aucun chiffre calculé : fini | [GATED : corps de tâche à écrire] ; le code cite pourtant l'ID avec des tests nommés |

## Hors de portée d'une lane de cette session

- Acceptation en direct : ACAL1031, ACAL1254, ACAL1327, ACAL1449, ACAL1554, ACAL1673, ACAL1757, ACAL1758, ACAL1841, ACAL1975, ACAL2028, ACAL2029, ACAL2034, ACAL2035, ACAL2038, ACAL2052, ACAL351, ACAL490.
- Générateur de devis : ACAL1204, ACAL1209, ACAL1212, ACAL1213, ACAL1214, ACAL1215, ACAL1241, ACAL1264, ACAL1324, ACAL2082.
- Services du moteur et de la conception : ACAL1001, ACAL1003, ACAL1220, ACAL1230, ACAL1231, ACAL1250, ACAL1608, ACAL1655, ACAL1709, ACAL1719, ACAL1734, ACAL2059, ACAL2060, ACAL2061, ACAL2083, ACAL2090, ACAL2095, ACAL464, ACAL486, ACAL765, ACAL921.
- Fichier à éviter : ACAL1346 et ACAL2093 (`56-coque-responsive.css`), ACAL2078 (`BoutonDevis.jsx`), ACAL2099 (`BarreProjet.jsx`).

## Non vérifié

- Les treize tâches de l'outil de tracé du site public (`apps/web`) sont classées sur la présence de tests nommés ; ces tests n'ont pas été rejoués.
- Les trois dernières listes viennent d'un tri par `Files:` et par tag, fait sur `origin/dev-lot41` puis reporté : aucune de ces tâches n'a été relue une à une.
- ACAL1501 (`@after` d'ACAL1532 et d'ACAL1620) est `[BLOCKED]` dans le plan et `[GATED : D-ACAL-83 ouverte]` dans `docs/audits/l5-calepinage/T2/consolidation/lot-B-taches.md` : laquelle fait foi n'est pas tranché ici.
