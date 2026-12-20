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
| ACAL533 | niveau expert seulement | non jouée | non jouée (expert seul rejoué) | — |

## Notes

1. **ACAL506, « aucune requête réseau »** : les deux requêtes vues sont le géocodage inverse du couple tel quel et du couple échangé, ajouté par ACAL507 (cochée) pour proposer « Vouliez-vous dire … ? » (`apps/web/src/scripts/roofPro11/mapDraw.ts::proposerCoordonnees` → `::lieuDansLePays`). La recherche d'adresse, elle, n'est jamais appelée. La clause d'ACAL506 est donc contredite par une tâche postérieure et voulue : NON corrigé ici, à trancher (amender la clause d'ACAL506 en « sans recherche d'adresse », ou retirer l'aide d'ACAL507). Le texte d'ACAL506 cite aussi `-7.5898, 133.5` comme « refusé » alors que ce couple est dans les bornes écrites : l'écran le propose, ce qui suit la règle (incohérence du texte, relevée par les deux passes).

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
