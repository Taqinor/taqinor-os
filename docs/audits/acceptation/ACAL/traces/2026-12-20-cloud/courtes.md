# Preuves courtes à l'écran — session cloud du 2026-12-20

Branche `lot62/preuves-courtes` (base `origin/lot62/assemblage`, `ee06816223`). Rien n'est coché, aucune PR.

## Pile de démonstration (à lire avant de juger)

- Écran : build du front (`VITE_E2E=1 vite build`, outil de toit compris) servi par `vite preview` sur `http://localhost:4173`, API Django `runserver` derrière le même hôte, vrai worker Celery, Postgres 16 + pgvector, Redis, faux stockage S3 local. Pas de docker.
- Base : tables créées SANS rejouer les migrations (réglages locaux hors dépôt, `MIGRATION_MODULES` vide, `migrate --run-syncdb`), puis `seed_demo`, `seed_catalogue`, `semer_exemples_calepinage --apply`. Les migrations de données ne sont donc pas rejouées.
- Données : inventées (leads « P1 G1 … », « P2 G1 … »). Aucune copie de production, anonymisée ou non. Les calepinages numérotés cités par les tâches n'existent pas ici : chaque passe refait un cas équivalent et le dit.
- Météo : PVGIS est fermé par le réseau du conteneur ; la simulation REJOUE les fixtures PVGIS du dépôt (Casablanca) : les kWh n'ont aucune valeur, seuls l'affichage et la cohérence entre deux endroits se jugent. NASA POWER et l'horizon répondent 503.
- Carte : pas de clé MapTiler, fond neutre « Imagerie satellite indisponible », le géocodeur répond 403.
- Navigateur : Chromium (Playwright), 1440 × 900, échelle 1.
- Deux passes INDÉPENDANTES : deux relecteurs neufs (modèles différents), chacun ses données et ses scripts, sans lire l'autre.

Verdicts : PASS, FAIL, TEST (clause que l'écran ne peut pas montrer : test nommé, assertion lue), NON JOUABLE (raison dite).

## Tableau

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL506 | `33.5731, -7.5898` propose UNE ligne « Coordonnées collées : 33.5731, -7.5898 » | PASS — 1 ligne exacte (calepinage 8) | PASS — 1 ligne exacte (calepinage 15) | `captures/ACAL506-p2-suggestion.png` |
| ACAL506 | même ligne pour `33.5731 -7.5898`, lien `@33.5731,-7.5898`, `q=`, `ll=` | PASS — 4 cas, 1 ligne identique | PASS — 4 cas, 1 ligne identique | lu dans le DOM (`#rp9-suggestions`) |
| ACAL506 | « aucune requête réseau n'est émise » | **FAIL à la lettre** — 2 requêtes de géocodage INVERSE par collage (`geocoding/-7.5898,33.5731.json`, `geocoding/33.5731,-7.5898.json?country=ma`) ; aucune recherche d'adresse | **FAIL à la lettre** — mêmes 2 requêtes ; aucune recherche d'adresse (`limit=5`) | journal réseau des deux passes ; voir note 1 |
| ACAL506 | choisir la ligne par clic centre la carte | PASS — centre lu lng -7.5898, lat 33.5731 (carte mise à Paris avant) | PASS — toit posé au centre de la vue, sommets centrés sur (-6.8416 ; 34.0209) | `captures/ACAL506-p1-apres-clic.jpg` |
| ACAL506 | choisir la ligne par Entrée centre la carte | PASS — centre [-7.5898, 33.5731] | PASS — sommets du toit centrés à ±0,00005° | lu par script |
| ACAL506 | ordre lu : latitude puis longitude | PASS | PASS | idem |
| ACAL506 | hors bornes : aucune ligne, barre d'état dite | PASS — `95, -7.5` : « Latitude hors de -90 à 90 : vérifiez les coordonnées collées. » ; `33.5, 190` : « Longitude hors de -180 à 180 : … » ; 0 requête | PASS — `133.5, -7.5898` et `33.5731, -207.5` : mêmes deux phrases, 0 requête | `captures/ACAL506-p2-hors-bornes.png` |
| ACAL506 | un seul nombre ou du texte : géocodeur comme avant | PASS — requête `geocoding/33.5731.json?…limit=5`, statut « Recherche indisponible… » (403 de la pile) | PASS — idem, pas de ligne « Coordonnées collées » | journal réseau |
| ACAL506 | l'épingle du document ne change pas | non jouée | PASS — `contexte_geographique.pin` `null` avant et après | lu par l'API |
| ACAL533 | bloc replié « Objets du site (N) », caché sans obstacle | PASS — `details#rp9-objets-site` fermé, « Objets du site (30) » puis « (33) » (calepinage 21) | PASS — fermé, « Objets du site (30) » ; `hidden` sans obstacle (calepinage 19) | `captures/ACAL533-p2-replie.jpg` |
| ACAL533 | 30 obstacles se listent : type · L × l · hauteur ou « — » · provenance en mots · pan | PASS — 30 lignes, ex. « Antenne / parabole · 0,9 × 0,6 m · hauteur 1,2 m · Deviné · Zone 1 » | PASS — 30 lignes (20 + 10 sur deux pans), ex. « Exutoire de fumée · 0,6 × 1,0 m · hauteur — · Non renseignée · Zone 1 » | `captures/ACAL533-p1-ouvert.jpg` |
| ACAL533 | provenances non mesurées d'abord | PASS — lignes 1 à 11 Deviné / Plan | PASS — 10 premières lignes Deviné / Plan | lu dans le DOM |
| ACAL533 | filtres Type et Provenance | PASS — Édicule : 3 lignes ; Deviné : 5 ; Plan + Cheminée : 1 ; retour 33 | PASS — Deviné : 5 lignes ; Cheminée + Deviné : 0 (aucune dans le jeu) ; options = valeurs présentes | `captures/ACAL533-p2-filtre.jpg` |
| ACAL533 | cliquer une ligne sélectionne l'obstacle sur la carte | PASS — ligne surlignée, panneau « Obstacle sélectionné » = Antenne / parabole, Deviné, 0,9 × 0,6, 1,2 | PASS — « Relevé sur place / Cheminée / 0,8 / 0,5 / 1,1 » = la ligne cliquée | `captures/ACAL533-p2-apres-clic.jpg` |
| ACAL533 | une ligne d'un autre pan active d'abord ce pan | PASS — Zone 2 devient active, obstacle sélectionné | PASS — Zone 2 activée, Édicule · Plan sélectionné | idem |
| ACAL533 | lecture seule : ni édition ni export | PASS — 0 champ, 2 listes de filtre | PASS — idem | inventaire du DOM |
| ACAL533 | texte ≥ 12 px, cibles ≥ 44 px | PASS — 14 px, lignes 55,3 px | PASS — 14 / 12 px, lignes 55,3 px, résumé 44 px | mesures `getComputedStyle` |
| ACAL533 | niveau expert seulement | PASS — Guidé : `#rp9-objets-site` 0 × 0, « Objets du site » absent du texte ; retour Expert : bloc revenu (calepinage 21) | PASS — départ Guidé : `hidden`, absent du texte ; Expert : « Objets du site (30) » ; Guidé : de nouveau caché (calepinage 19) | `captures/ACAL533-p1-guide.jpg` |
| ACAL547 | toit plat dont une pose couvre le besoin : quatre cartes, la première « Couvre le besoin » | PASS — toit tourné de 22° (calepinage 39) : Couvre le besoin, Densité maximale (plein sud), Est-Ouest dos à dos, Aligné sur le toit | PASS — toit tourné de 30° (calepinage 26) : mêmes 4 cartes, 4 identifiants distincts | `captures/ACAL547-p1-quatre-cartes.jpg` |
| ACAL547 | pas de carte doublée (toit axé nord-sud : « Aligné » = « plein sud ») | PASS — 3 cartes (calepinage 27) | PASS — 3 cartes (calepinage 22) | `captures/ACAL547-p2-couvre-cartes.jpg` |
| ACAL547 | la première carte porte le nombre | PASS — « 7 panneaux · 4,97 kWc » | PASS — « 7 panneaux · 4,97 kWc · 7 813 kWh/an » | idem |
| ACAL547 | le mot « estimation » et « N panneaux suffisent (estimation : X % du besoin) à T°, pose » | PASS — « 7 panneaux suffisent (estimation : 115 % du besoin) à 30°, portrait. » | **écart** — « 7 panneaux : la cible (Factures du lead), à 30°, portrait. » (phrase d'ACAL1505, cible servie) ; TEST `apps/web/tests/variantCardsPV64.test.ts::elle est la première : le plus petit nombre de panneaux à ≥ 100 %, avec le mot « estimation »` | voir note 2 |
| ACAL547 | amendement 15/12 : le plus petit nombre qui couvre, jamais la plus petite ligne du balayage | PASS — « Couvrir la facture : 7 panneaux », « Le plus de panneaux : 30 » | TEST — `variantCardsPV64.test.ts::lignes plafonnées au nombre posé (24 à 735 %)…` ; à l'écran N = cible servie 7 | lu dans le DOM |
| ACAL547 | aucune pose n'atteint le besoin : pas de carte, le maximum dit | **FAIL de libellé** — « Aucune pose ne couvre le besoin, même au maximum du toit (4 panneaux). » : ni « estimation » ni X % (calepinage 40) | **écart de libellé** — « Aucune pose ne tient la cible (Factures du lead, 26 panneaux) : le toit en tient au plus 3. » (calepinage 29) ; libellé d'origine porté par `variantCardsPV64.test.ts` l.146 | `captures/ACAL547-p1-petit.jpg` ; voir note 2 |
| ACAL547 | un clic applique la carte | PASS — carte enfoncée, « 7 posés / 7 à poser », en-tête « 7 panneaux » (avant : 30) | PASS — carte enfoncée, besoin 7, 7 panneaux posés, 30° | `captures/ACAL547-p1-apres-clic.jpg` |
| ACAL547 | aucun chiffre en MAD sur les cartes | PASS | PASS | lu dans le DOM |
| ACAL547 | niveau expert seulement | PASS — Guidé : `#rp9-variants` hauteur 0 ; Expert : 364 px | PASS — Guidé : 0 carte visible | `captures/ACAL547-p2-guide.jpg` |
| ACAL547 | sans besoin (pas de facture) : rien d'inventé | non jouée | PASS — pas de carte « Couvre le besoin », besoin « — » (calepinage 24) | lu dans le DOM |
| ACAL549 | pan 3 × 1,5 m, retrait de rive 0,80 m : la cause chiffrée sous le champ du besoin | PASS une fois les TROIS retraits à 0,8 — « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large. » (calepinage 43) | PASS — même phrase, « (toit ou obstacles) » a disparu (calepinages 33, 36) | `captures/ACAL549-p2-tous08.jpg` |
| ACAL549 | retrait latéral SEUL à 0,80 | FAIL selon la passe 1 — la note reste « (0,50 m de chaque côté) … 0,50 m sur 1,50 m » | PASS selon la passe 2 — c'est le retrait d'extrémité (resté à 0,5) qui borne la largeur de 1,50 m : chiffre mesuré | `captures/ACAL549-p1-retrait-080.jpg` ; voir note 3 |
| ACAL549 | la barre d'état dit la même cause que la note | **FAIL** — `#rp9-status` dit encore « (0,50 m de chaque côté) … 0,50 m sur 1,50 m » quand la note dit 0,80 / 0,00 | non jouée | `captures/ACAL549-p1-tous-080.jpg` |
| ACAL549 | la clé `motifsPansVides` est rangée au document avec la cause montrée | **FAIL** — clé écrite, mais `retraitM 0.5`, « 0,50 m sur 1,50 m » alors que `setbacksM` = 0,8 / 0,8 / 0,8 ; identique après un second enregistrement | **FAIL** — même constat sur deux calepinages (33, 36) | `GET …/layout/` des deux passes ; voir note 3 |
| ACAL549 | enregistrer, rouvrir : même phrase à l'écran | PASS — « (0,80 m de chaque côté) … 0,00 m » | PASS — idem (la note est recalculée, pas lue de la clé) | `captures/ACAL549-p2-rouvert.jpg` |
| ACAL549 | amendement : besoin à 0, la note dit toujours la cause | NON JOUABLE selon la passe 1 (le champ revient à 7 après Tab) | PASS — 0 tapé puis Entrée, note inchangée avec la cause | `captures/ACAL549-p2-besoin0.jpg` ; voir note 3 |
| ACAL549 | ordre des causes, « inconnue » sans cause inventée | non jouée | TEST — `apps/web/src/scripts/roofPro11/optimizer.test.ts::ACAL549 — causeDuPanVide`, `motifPanVide.test.ts` | — |
| ACAL549 | un pan non vide garde ses phrases | non jouée | PASS — « … seuls 1 tiennent en Plein sud (toit ou obstacles) ; ajustez si besoin. » | lu dans le DOM |
| ACAL584 | « Alignement des rangées » propose Gauche / Centre / Droite / Justifié | PASS — sous « Priorité de pose », défaut Gauche (calepinage 46, 2 rangées de 8) | PASS — 4 options, Gauche au départ (calepinage 45, 1 rangée de 7) | `captures/ACAL584-p2-gauche.jpg` |
| ACAL584 | « Centre » : jeu égal de chaque côté à 1 cm (cas équivalent, pas de module de 1,13 m ici) | PASS — 0,367 / 0,369 m (attendu 0,368) | PASS — 0,0660 / 0,0660 m (attendu 0,066) | `captures/ACAL584-p1-centre.jpg` ; positions lues de `GET …/layout/` |
| ACAL584 | cas exact 9 × 1,13 m dans 10,30 m ⇒ 0,065 m | non jouable (catalogue) | TEST — `apps/web/src/scripts/roofPro11/alignementRangees.test.ts::Pleine rive, 9 × 1,13 m dans 10,30 m … Centre donne 0,065 m` | — |
| ACAL584 | « Droite » colle au bout | PASS — jeu à droite 0,001 m | PASS — 0,1305 / 0,0015 m | `captures/ACAL584-p2-droite.jpg` |
| ACAL584 | « Justifié » : jeux égaux, bouts collés | PASS — pas uniforme 1,428 m, bouts 0,001 m | PASS — bouts 0,0015 m, 6 écarts de 0,0445 m | `captures/ACAL584-p2-justifie.jpg` |
| ACAL584 | compte inchangé, note « Rangées alignées (Centre) — N modules, compte inchangé. Ctrl+Z restaure. » | PASS — 16 modules dans tous les modes | PASS — 7 modules | lu dans le DOM |
| ACAL584 | **Ctrl+Z restaure** | PASS — sélecteur revenu à Gauche, positions d'origine (calepinage 46) | **FAIL** — « Action annulée. » mais la liste reste « Centre », pose toujours centrée (0,0660 / 0,0660) ; second Ctrl+Z : « Rien à annuler. » ; identique sur 3 calepinages (42, 44, 45) | `captures/ACAL584-p1-ctrlz.jpg`, `captures/ACAL584-p2-ctrlz.jpg` ; voir note 4 |
| ACAL584 | un obstacle bloque : la rangée reste, la note la nomme | PASS — « rangée 1 : ne peut pas bouger — obstacle. », rangée 2 centrée | TEST — `alignementRangees.test.ts::un obstacle bloque la translation ⇒ rangée en place + motif nommé` | `captures/ACAL584-p1-obstacle.jpg` |
| ACAL584 | les positions sont enregistrées, pas le choix | PASS — aucune clé d'alignement dans `geometry` | PASS — positions relues après rechargement, liste « Droite » déduite des positions | `GET …/layout/` |
| ACAL584 | niveau expert seulement | non jouée | PASS — Guidé : sélecteur `hidden`, absent du texte | `captures/ACAL584-p2-guide.jpg` |

## Notes

1. **ACAL506, « aucune requête réseau »** : les deux requêtes vues sont le géocodage inverse du couple tel quel et du couple échangé, ajouté par ACAL507 (cochée) pour proposer « Vouliez-vous dire … ? » (`apps/web/src/scripts/roofPro11/mapDraw.ts::proposerCoordonnees` → `::lieuDansLePays`). La recherche d'adresse, elle, n'est jamais appelée. La clause d'ACAL506 est donc contredite par une tâche postérieure et voulue : NON corrigé ici, à trancher (amender la clause d'ACAL506 en « sans recherche d'adresse », ou retirer l'aide d'ACAL507). Le texte d'ACAL506 cite aussi `-7.5898, 133.5` comme « refusé » alors que ce couple est dans les bornes écrites : l'écran le propose, ce qui suit la règle (incohérence du texte, relevée par les deux passes).
2. **ACAL547, libellés** : les deux phrases du « fini quand » (« N panneaux suffisent (estimation : X % du besoin)… » et « Aucune pose ne couvre le besoin (estimation) : le toit donne au plus X % (N panneaux). ») ne sont plus celles de l'écran de l'ERP dès qu'une cible est servie : ACAL1505 (postérieure) fait dire « N panneaux : la cible (Factures du lead)… » et « Aucune pose ne tient la cible (…, 26 panneaux) : le toit en tient au plus 3. ». La passe 1 a encore lu la phrase d'origine sur un cas (calepinage 39) et une troisième variante sur un autre (« Aucune pose ne couvre le besoin, même au maximum du toit (4 panneaux). »). NON corrigé : à trancher (amender ACAL547 vers les phrases d'ACAL1505, ou unifier les trois variantes).
3. **ACAL549, FAIL réel** : la cause RANGÉE au document (`motifsPansVides`) et la barre d'état gardent les chiffres d'avant le changement de retrait (0,50 m) alors que la note sous le champ est à jour (0,80 m). Correction lancée à part (branche dite au rapport). Désaccords entre passes : « retrait latéral seul » (la passe 2 a raison sur le fond, la phrase ne dit pas QUEL retrait borne) ; « besoin à 0 » (Tab le ramène à 7, Entrée le garde : à revoir).
4. **ACAL584, Ctrl+Z : les deux passes divergent.** Passe 1 (2 rangées de 8, toit 11,3 × 6 m) : restauré. Passe 2 (1 rangée de 7, toit 9,37 × 3 m, trois calepinages) : jamais restauré, la note « Ctrl+Z restaure » promet alors quelque chose de faux. Condition du défaut non isolée : reproduction et correction lancées à part (piste de la passe 2 : `alignementRangees.ts::monterAlignementRangees`, `poser` passe par une relecture qui vide l'historique).

## Défauts vus hors clause (non corrigés, à router)

- ACAL506 : la liste des suggestions s'ouvre SOUS les champs « Date de la photo » et « Source de cette date », loin du champ Adresse (capture `ACAL506-p2-suggestion.png`).
- ACAL506 : la ligne choisie laisse « Coordonnées collées : 33.5731, -7.5898 » dans le champ Adresse (passe 2 ; la passe 1 lit « 33.5731, -7.5898 » : à revoir).
- ACAL506 : après « Créer le toit », le bandeau « Aucune géométrie de toiture connue pour ce calepinage… » reste affiché alors que le toit est dessiné (passe 2).
- ACAL533 : le panneau « Obstacle sélectionné » s'ouvre environ 2 700 px sous la liste quand elle compte 30 lignes : on clique, la ligne se surligne, mais le panneau n'est pas à l'écran (passe 1).
- ACAL533 : changer de pan par le clic d'une ligne fige la page 3,9 s puis 17,1 s sur le jeu de la passe 1 (zone à 30 obstacles et 84 panneaux préparée par l'API ; cause non isolée).
- ACAL533 : le résumé « Objets du site (30) » n'a pas de triangle d'ouverture, à la différence de « Poser en série » juste à côté (passe 2 ; piste `objetsSite.ts::monterObjetsSite`).
- ACAL533 : un filtre sans résultat laisse la liste vide sans rien dire (passe 2).
- ACAL533 : avec 30 obstacles, les étiquettes de cotes se chevauchent sur la carte jusqu'à être illisibles (deux passes).
- ACAL533, à vérifier : l'en-tête passe de « 109 panneaux » à « 114 panneaux » au premier clic sur une ligne de la Zone 2 (passe 2 ; peut venir du document importé sans géométrie calculée).
- **ACAL547, à vérifier en priorité** : après le clic « Densité maximale (plein sud) », l'inclinaison passe de 30° à 0° mais le Total et la carte gardent « 7 813 kWh/an », le chiffre de la pose à 30° (la même carte estimait 6 741 kWh/an à 0° juste avant) — passe 2, calepinages 22 et 25 ; piste `optimizer.ts::renderVariantCards` / `chiffresDeLaPose`. Sous réserve : météo rejouée.
- ACAL547 : la carte « Densité maximale » affiche les chiffres de la carte appliquée (« 7 panneaux ») tout en disant « 30 tiennent au total » ; titre « 19 panneaux » et phrase « 20 tiennent » sur le toit tourné (passe 1).
- ACAL547 : sans facture, la case Production du Total affiche la phrase d'erreur entière à la taille d'un chiffre clé (passe 2, calepinage 24).
- ACAL547 : toit tourné, 7 panneaux : 6 en rangée et le 7e seul à environ 8 m (passe 2).
- ACAL549 : « 0 panneaux · NaN kWc · NaN kWh/an » sur la carte « Densité maximale » d'un pan vide, et « NaN kWc » vu dans l'en-tête (passe 1).
- ACAL549 : un toit plat créé a « Pleine rive » enfoncée alors que les champs de retrait affichent 0,5 ; taper un retrait bascule seul sur « Garder » sans le dire (passe 2).
- ACAL549 : « − » de « Panneaux à poser » s'arrête à 1 ; après la saisie de 0 la note dit toujours « 0 posés / 7 cible » (passe 2). Libellé « Panneaux à poser » à l'écran, « Panneaux nécessaires » dans la tâche.
- Pile : Postgres a répondu « too many clients » quand plusieurs passes tournaient (500 sur des appels annexes) : limite de la pile, pas du produit.
- ACAL584 : la note dit « rangée 1 » alors que le document étiquette les rangées « A » et « B » ; rien ne désigne la rangée bloquée sur la carte (passe 1).
- ACAL584 : après un alignement la pose bascule en « placement libre » et les panneaux deviennent bleus avec « Chaîne 1 » (passe 2).
- Étape Panneaux : après « Poser les panneaux » la carte reste au niveau du pays, le toit est un point minuscule (passe 1, deux tâches ; peut tenir au site non localisé de la pile).
