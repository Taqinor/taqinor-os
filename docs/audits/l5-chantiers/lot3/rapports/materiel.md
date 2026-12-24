# Chantiers L5, lot 3 — rapport du lot `materiel` (ACHT1403), 23/12/2026

Branche `lane/l5ch3-materiel`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Fichiers touchés : `MaterielChantiers.jsx`, son test, `65-materiel.css`. `ChantierApprovisionnement.jsx` : lu, aucun écart ne le concerne, non modifié. Aucun fichier partagé touché.

Contrôles finaux (tête de branche) : `npx eslint` sur les trois fichiers → code de sortie 0 ; `npx vitest run MaterielChantiers.test.jsx ChantierApprovisionnement.test.jsx` → 2 fichiers, 48 tests passés ; `node --test src/styles/chantiers/jetons-v2.test.mjs` → 5 passés, 0 échec ; `check_ownership.py` → OK. `check_forme_code.py --base origin/main` : NON probant ici (« clone superficiel : garde inopérante ») ; les fichiers font 370 et 330 lignes environ.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| 1 bouton or sous le pli, page 1151 px | fermé | 6e6a7e25 (+ 20223c06, 77d417c3 : test) | 3 tests ; rouge avant (2 échecs sur l'ancienne feuille), vert après |
| 2 « À charger demain matin » sous le pli et « Aucun chargement prévu » | fermé côté écran | c3486bdf | 5 tests, rouges sur l'ancien composant, verts après ; contrat lu sur `origin/lane/l5ch3-srv-syntheses` (5a4f14dc61) |
| 3 phrase du bandeau sur 2 lignes, pastilles larges | fermé | 3c1c5612 | 2 tests + test NEUF-4 mis à jour |
| 4 fond du corps bleuté quand on défile | n'apparaît plus à 1440×900 (la page ne défile plus) ; le fond du `body` lui-même n'est pas dans mes fichiers | — | à corriger par le lot `transverse` (`61-coque.css` ou fond global) pour les fenêtres basses |
| 5 « Ctrl K » | lot `transverse` (ACHT1525). À savoir : le champ de recherche de Matériel est rendu par `MaterielChantiers.jsx` (`.mat-recherche`, porté dans l'en-tête), pas par la coque : si la touche doit paraître DANS le champ, il faudra une ligne dans mon fichier | — | non fait |
| 6 Villa Idrissi datée ici, absente du Planning | attend le serveur : l'écran affiche `date_pose` et `geste` servis ; le contrat ACHT1513 dit qu'un chantier daté ici est dans la grille du Planning | — | rien à changer à l'écran |
| 7 « Nouveau chantier » | GARDÉ absent (D-CHL5-12) | — | — |
| en plus | « × N » en police des chiffres, teinte du jour « liv. », bouton d'impression à 156 px sous 1 240 px de large | 51e3f0a4 | 3 tests |

Écart 1, ce qui a été fait : la colonne de droite ne s'étire plus à la hauteur de la liste ; en plein cadre (fenêtre ≥ 1366 × 760) l'écran prend `100vh − 104px` comme « Tous les chantiers » et le Planning, la liste des chantiers et celle des articles défilent chacune dans sa carte. Fenêtre plus petite : la page défile comme avant, le bouton or suit les articles.

Mesure indicative (PAS la pile réelle : rendu statique du composant avec les feuilles 60/61/65 et les polices de marque, Chromium local, 1440×900, 9 lignes de chantier, 2 articles) : page 900 px ; bouton or y=564–616 (644–696 quand personne ne sort demain) ; « À charger demain matin » y=678–884 ; bandeau 176 px, phrase sur une ligne (391 px pour 405 disponibles), pastille de jour 83 px.

Changement de mots à juger : bandeau « N jours où une pose commence : X complets et Y avec un manque » (avant : « X au matériel complet », 466 px, ne pouvait pas tenir) ; « Aucune équipe ne sort demain. » remplace « Aucun chargement prévu. » ; une sortie sans liste dit « Pose, jour 4 sur 4 · liste de chargement à préparer ».

Lecteurs trouvés : `a_charger` de la route Matériel n'a qu'un lecteur, `SectionCharger` (vue complète et vue réduite du technicien / commercial, D-CHL5-10 testé). `MaJourneePage.jsx` lit un AUTRE `a_charger` (route Ma journée, lot `journee`), non touché. La phrase du bandeau n'a aucun autre lecteur (ni e2e, ni serveur). `GesteCommander` (lu par `AujourdhuiChantiers.jsx`) inchangé.

Reste à juger à l'écran (pile réelle) : toute la géométrie ci-dessus ; le défilement interne de la liste (la section « Déjà sur le chantier » peut être sous le pli DE LA CARTE quand il y a plus de 6 chantiers à venir) ; « Équipe Hamza · Usine Atlas Plast — Mohammedia » (la maquette écrit « Équipe Hamza — Usine Atlas Plast » ; le serveur sert le chantier avec sa ville, non recoupé) ; « 1 unité de coffret » / « × 1 unité » (règle du lot 2, la maquette écrit « 1 coffret AC ») ; « Ouvrir la fiche » là où la maquette écrit « Liste de chargement » (aucune liste par chantier servie). L'exemple du contrat dans MA branche n'a pas encore les clés du lot 3 : mes tests les posent à la main d'après le contrat lu.

Incident de session : les commits 6e6a7e25 et 20223c06 ont été poussés avec le test de l'écart 1 qui ne se chargeait pas (erreur de lecture de la feuille dans le test, pas du produit) ; corrigé par 77d417c3, vert depuis.

## Complément du 24/12/2026 (critique adverse)

`dev-l5-chantiers-lot3` fusionnée dans la branche (sans conflit). Constat fermé : pour une pose datée sans équipe (`equipe` et `initiale` nuls servis), la ligne de « À charger demain matin » dit « équipe à choisir · Villa X — Rabat » au lieu de « · Villa X — Rabat », et la pastille « ? » au lieu d'un rond vide. Même geste : la clé React de la ligne porte le chantier ET l'intervention (deux sorties sans équipe pouvaient porter la même clé si un numéro d'intervention égalait un numéro de chantier).
Preuve : un test neuf, rouge sur l'ancien composant (1 échec sur 36), vert après ; `npx vitest run src/features/installations/ecrans` → 2 fichiers, 64 tests passés ; eslint code 0. Lecteurs de `equipe` dans cet écran : liste (l. 105), « Déjà sur le chantier » (l. 138), chargement : les trois ont maintenant le même repli. À juger à l'écran : la pastille « ? ».

## Verdict 1 (tête eea8a886a9) : PROCHE — reprise du 24/12/2026

`dev-l5-chantiers-lot3` fusionnée (sans conflit). `verdicts-1/` et `preuve-1/` n'étaient pas encore poussés : travaillé d'après les constats du message. Tout tient dans les deux mêmes fichiers (`MaterielChantiers.jsx`, `65-materiel.css`) : un seul commit, aucun sous-agent.

| Constat | Sort |
|---|---|
| forme 1 « Ctrl K », 40 px, 14 px | fermé : le champ du module (`ChampRechercheModule`, qui porte la pastille ET le raccourci) remplace le mien en plein cadre ; 40 px posés pour Matériel seulement, les autres écrans gardent 44 px |
| forme 2 « ! manque » gris, signe collé | fermé : la règle grise l'emportait sur l'or (même poids, écrite après) ; signe sur 12 px |
| forme 3 « Déjà sur le chantier » sous le pli | fermé : fondu et bouton « Déjà sur le chantier : N ↓ » posés sur la liste, qui y mènent (« Voir la suite » pour le reste) ; disparaissent au bout. Interligne ramené à celui de la maquette : lignes de ~78 px au lieu de 88 |
| forme 4 libellés | fermé : « Liste de chargement » ouvre la vraie liste du chantier (nomenclature servie par `chantiers/<id>/approvisionnement/`, `lignes[].requis`, imprimable, sans prix) ; « × 1 » ; « prêt » ; chargement de demain sur une ligne (client sans la ville, « liste à préparer ») ; tuile « liv. » dorée même si la pose est datée (la date passe dans le détail, « pose ven. 25 ») ; fond beige jusqu'aux bords au téléphone |
| MAT-2 | fermé : « Choisir l'équipe » quand la date est là, dialogue ouvert sur cette date |
| MAT-3 | fermé : sans accent ni casse dans les deux sens ; un article ou un fournisseur trouvé amène ses chantiers |
| MAT-4 | fermé : quantité, client et fournisseur par article ; marge haute ; bouton principal or, « Annuler » effacé |
| MAT-5 | fermé : même geste et mêmes droits que « Aujourd'hui » (message WhatsApp relu, lien bâti par le serveur, refus dit tel quel) ; sans le droit, « Ouvrir la fiche » |

Non corrigé, c'est au serveur :
- `demande` et `note` : toujours nulles (`materiel_chantiers.py`, `_en_pose` et `_evaluer`) ; l'écran les affiche dès qu'elles sont servies.
- MAT-1 (Ferme Aït Lahcen) : je lis `chantiers[].articles_ok`, `articles_total` et `etat` de `GET chantiers/materiel/`. `articles_ok` ne compte que ce qui est DISPONIBLE ou déjà sorti ; un article couvert par un bon envoyé mais pas reçu est « en route ». La fiche coche « Matériel complet » sur `nb_manques == 0` (`prochaine_action.py::_assembler`), où un article commandé n'est plus un manque. Deux définitions de « complet » : à trancher et à unifier au serveur. Le « 0/2 » de la pastille n'a pas été recherché.
- MAT-6 (Commercial, 403) : la route est gardée par `LectureDuModule`. Le contrat de cette route promet pourtant `{date, a_charger}` au commercial (D-CHL5-10), et l'écran sait rendre cette réponse réduite ; D-CHL5-20 le limite à la lecture de l'état. Les deux textes se contredisent : décision à prendre, l'écran dit pour l'instant le refus du serveur.

Contradiction signalée : le mot « prêt » du bandeau avait été RETIRÉ au lot 1 (NEUF-4, il se confondait avec « prêt à poser ») ; il est remis à la demande du verdict, le test est mis à jour. « jours où une pose commence » est gardé (la maquette dit « jours de pose ») car c'est ce que le serveur compte.
Doublon signalé : `GesteNouvelles` existe aussi dans `AujourdhuiChantiers.jsx` (autre lot, non exporté) ; à mettre en commun.
Rouge hors de mon lot, déjà dans la branche d'intégration : `node --test jetons-v2.test.mjs` → 4 passés, 1 échec, `--ch-reception-part` utilisé par `71-reception.css` sans être un jeton de `60-jetons-v2.css`.

Preuves : `npx vitest run src/features/installations/ecrans src/features/installations/coque ChantierApprovisionnement.test.jsx` → 7 fichiers, 141 tests passés ; eslint code 0. 16 tests neufs : 15 rouges sur l'ancienne version, verts sur la nouvelle (le 16e vérifie qu'une liste courte n'annonce rien). Mesure indicative (rendu statique avec la vraie feuille compilée, Chromium local, pas la pile) : 1440×900, page 900 px, champ 380×40, liste 504 px visibles sur 740, bouton or y=638–690, chargement de demain y=752–884 ; 390×844, aucun débordement en largeur.
À juger à l'écran : le bouton posé sur la liste, l'impression de la liste d'un chantier, le fond au téléphone, les dialogues.

## Verdict 2 (tête f731ea1dc) : PROCHE — reprise du 24/12/2026

`dev-l5-chantiers-lot3` fusionnée sans conflit. `verdicts-2/` et `preuve-2/` n'étaient pas encore poussés : travaillé d'après les constats du message. Mêmes deux fichiers pour tous les écarts : aucun sous-agent.

| Constat | Sort |
|---|---|
| (1) phrase du bandeau | fermé : « 5 jours de pose, 3 prêts et 2 avec un manque », 270 px mesurés comme la maquette. Le serveur compte des JOURS OÙ UNE POSE COMMENCE : la phrase de la maquette le dit moins précisément, choix demandé |
| (2) G1 impression | fermé : une feuille à part (titre, chantier, référence, date, équipe, tableau articles / quantités), seule imprimée, noir sur blanc même en thème sombre. Vaut pour « Imprimer » d'un chantier et pour « Imprimer la liste de chargement » du lendemain. Vérifié en PDF réel (Chromium, feuille de style compilée) : 40 lignes = 2 pages A4 |
| (3) G2 nouvelles | fermé : « Ouvrir WhatsApp » appelle `noterNouvelleDonnee` puis relit l'écran ; « Annuler » ne note rien ; un échec est dit. Rien n'est ajouté à l'écran Matériel lui-même : la trace est dans le fil du chantier |
| (4) G3 équipe | fermé : « Choisir l'équipe » liste les équipes terrain actives avec leurs membres. Deux appels existants : `planifier-pose` (rend l'intervention de pose, la crée si besoin ; même date = pas un report), puis `equipe_ref` sur cette intervention. Si le second échoue, l'écran dit que la date est enregistrée mais pas l'équipe. « Fixer la date » (chantier sans date) ouvre toujours le dialogue du Planning, qui propose des personnes : fichier du lot planning |
| (5) petits | fermés : jauge rgb(201,154,43) mesurée ; articles en 600 ; « pour l'Équipe » (corrigé à l'affichage, le serveur sert « pour Équipe ») ; « équipe à choisir » une seule fois ; marge haute du dialogue WhatsApp ; « liste à préparer » ouvre la liste du chantier ; à 1024 px le nom a 432 px (jauge, état et bouton dessous), 1200 px : 608 |

Au serveur ou à un autre lot, non corrigé :
- « À charger demain matin » reçoit `lignes: []` : `materiel_chantiers.py::_a_charger` ne lit que les préparations de matériel saisies (`PreparationMaterielLigne`) ; sans préparation, pas de ligne, donc pas de bouton d'impression groupée (carte de 132 px contre 188). La liste du chantier s'ouvre et s'imprime en touchant « liste à préparer ».
- Pastille « 0/2 » de la fiche contre « 3/5 » ici : l'écran lit `articles_ok` / `articles_total` de `chantiers/materiel/`, comptés par `carte_chantier.comptes_materiel`. La pastille « Matériel » de la fiche vient du fil (`compteurs.materiel` de `fil_chantier.py`), calculés par `_compteur_materiel(bons)` sur les seuls BONS DE COMMANDE du chantier, donc une autre grandeur que les articles prêts ; `FilChantier.jsx::compteurMateriel` ne prend « Prêt à poser » qu'à défaut. À unifier là-bas.
- Même marge haute manquante pour le dialogue WhatsApp ouvert depuis « Aujourd'hui » : dialogue commun, ma correction ne vaut que d'ici.
- Mis à jour depuis le verdict 1 : le serveur sert maintenant `note` et `demande`, et le compte unique de MAT-1 est dans la branche ; mes remarques du verdict 1 sur ces points ne valent plus.
- `node --test jetons-v2.test.mjs` : 4 passés, 1 échec, hors de mon lot : `--ch-fond` déclaré sous `body:has(.chantiers-v2.ch-coque)` dans `60-jetons-v2.css`, refusé par la garde (l'échec `--ch-reception-part` d'hier a disparu).

Preuves : `vitest run src/features/installations/ecrans` 109 passés ; `coque` + `ChantierApprovisionnement` 68 passés ; eslint 0 ; `check_ownership.py` OK. Les 8 tests neufs sont rouges sur la version jugée, verts sur la nouvelle. Mesures faites sur un rendu statique avec la vraie feuille de style compilée, pas sur la pile : impression, équipe et nouvelles restent à rejouer avec le vrai serveur.

### Garde ATST53 (`check_tests_source_regex.py`)

Le test de l'écran lisait `65-materiel.css` et employait un motif : garde rouge. Les 9 tests de style et les assertions de style mêlées aux autres sont dans `frontend/src/styles/chantiers/materiel.test.mjs` (`node --test`, valeurs exactes, aucune entrée d'ALLOWLIST) ; `MaterielChantiers.test.jsx` ne juge plus que le rendu. Garde verte ; vitest de l'écran 51 passés ; `materiel.test.mjs` 7 passés, 4 rouges sur la feuille d'avant le verdict 2.

## Verdict 3 (tête 8a8f175c96) : PROCHE — reprise du 24/12/2026

| N° | Sort |
|---|---|
| 2 | fermé côté écran : « liste à préparer » n'est plus écrit nulle part. Une sortie servie sans article dit « Pose, jour 3 sur 4 · aucun article listé », avec « Voir le matériel du chantier ». Le dialogue et la feuille s'appellent « Matériel du chantier », disent que c'est tout le chantier et pas seulement le chargement de tel jour, et « Tout est déjà sorti du dépôt » quand c'est le cas. Le Technicien a le même bouton (`approvisionnement/` est ouvert à tout rôle dans sa portée) ; un refus du serveur est dit. Pas de bouton pour le Commercial |
| 3 | **à faire par `transverse`**, voir dessous. Écran prêt : test de rendu en Commercial (réponse réduite, aucun bouton, aucun montant) |
| 4 | fermé côté écran : « 3 crochets de toit, demande de l'équipe ce matin ». Articles, quantités et heure lus sur la demande d'achat (`demandes-achat/?statut=soumise`, lue seulement si un chantier porte une demande). « demande du chantier » si elle ne vient pas de « Ma journée ». Illisible : « Demande de matériel du chantier », jamais le numéro interne |
| 5 | fermé : « Voir la demande » ouvre cette demande (`/chantiers/demandes-achat?da=<id>`), à défaut la liste des demandes |
| 9 | fermé : coffret, bobine et crochet dessinés avec les tracés de la maquette |
| 10 | fermé : la tuile dit « pose / 27 », la date entière (« pose dim. 27 déc. ») passe à côté de l'équipe |

### N° 3 — pour la session `transverse` (`frontend/src/features/installations/module.config.jsx`, son fichier)

La garde est la route, ligne 161 (`roles: [...], perm: 'installation_voir', permRepliPalier: true`), et l'entrée de menu, ligne 129 (même `perm`). `roleLoader` renvoie à `/403` tout rôle fin sans `installation_voir`. Le serveur accepte davantage : `LectureDuModule` laisse lire `InstallationViewSet` avec `ventes_voir` (`OCTROIS_LECTURE`, `permissions_registre.py:803`), donc le Commercial et l'Administrateur des ventes.
Correction proposée, la même déclaration que `/chantiers`, gardée par le même viewset :

- ligne 129 : retirer `perm: 'installation_voir', permRepliPalier: true` ;
- ligne 161 : retirer `roles`, `perm` et `permRepliPalier`, garder `plein: 'bureau'`.

Essayée ici puis retirée : 363 tests passés, 2 rouges parce qu'ils figent l'ancienne règle, à mettre à jour avec elle : « commercial ou technicien : Chantiers reste au rail… » et « fin-ecrans — Matériel : route et entrée gardées par la lecture du module… ». Tant que ce n'est pas fait, le Commercial reste sur « Accès refusé ».

### Au serveur ou à un autre lot, non corrigé

- n° 1 : `a_charger.equipes[].lignes` vide. `_lignes_nomenclature` rend « requis moins déjà sorti » : sur un chantier dont tout est déjà sorti, il ne reste rien, d'où aucune ligne ni bouton d'impression.
- n° 4, à la source : `terrain/ManqueMateriel.jsx:68` écrit l'objet « Besoin non prévu — intervention #… » ; il se lit encore sur la page des demandes et dans la fiche.
- n° 6 : les crochets demandés (texte libre, sans produit) n'entrent pas dans « À commander » ni « Manques à commander ».
- n° 7 : `poses_7_jours` oublie les jours de pose des chantiers en cours (25 et 27).
- n° 8 : `note` nulle, donc pas de « · électricité mar. 22 » ; l'écran l'affiche dès qu'elle est servie.
- n° 14 : « onduleur » ne trouve rien : l'écran ne cherche que dans ce qui est servi, et les articles déjà complets ne le sont pas.
- « Installation × 1 » dans la liste d'un chantier : `approvisionnement/` sert la prestation sans dire que c'en est une ; l'écran ne la devine pas.

Preuves : `vitest run src/features/installations/ecrans` 122 passés ; `coque` + `ChantierApprovisionnement` 68 passés ; `materiel.test.mjs` 7 passés ; eslint 0 ; `check_tests_source_regex.py`, `check_ownership.py`, `check_api_shapes.py` OK. Sur l'écran jugé, 11 des tests neufs ou mis à jour sont rouges. Rien n'a été rejoué sur la pile : tuile, icônes, carte « À charger » et ouverture de la demande sont à juger à l'écran.

## Quatre tests rouges après le pli du lot 3 (exemple de contrat changé, `11e7da6852`)

Cause commune : les crochets demandés par le terrain ont quitté `a_commander[]` pour la nouvelle clé `demandes_terrain[]`. Le compteur « 2 articles » est JUSTE : `commander-besoin` ne sait pas commander une demande du terrain.

| Test | Verdict |
|---|---|
| « un seul bouton or » | l'attente : le nombre était écrit en dur, il est maintenant tiré de l'exemple |
| « commander-besoin, un appel par chantier » | l'attente : l'exemple n'a plus qu'un chantier avec des manques ; le test en ajoute un second pour prouver « un appel par chantier » |
| « après une recherche » | ni l'un ni l'autre : la réponse simulée non consommée du test précédent y débordait ; ses nombres sont maintenant tirés de l'exemple |
| « une icône par famille d'article » | l'ÉCRAN : les crochets avaient disparu de « À commander maintenant », car il ne lisait pas `demandes_terrain[]` |

Écran corrigé : chaque article demandé du terrain est listé sous les manques, avec sa quantité, « demande à décider » et un lien vers sa demande ; il n'est ni compté ni commandé par le bouton or. Test neuf dédié.

Servi maintenant, pas encore lu par l'écran (hors de cette demande, à confier si voulu) : `designations` (la recherche « onduleur », n° 14), `source: 'deja_sorti'` (l'écran dit « aucun article listé » au lieu de « déjà sorti du dépôt ») et `demande.designation / quantite` (l'écran les lit encore sur la demande d'achat).

Rouge hors de mon lot, dans la branche d'intégration : `check_tests_source_regex.py` refuse `frontend/src/styles/chantiers/fiche.test.mjs` (lot fiche). `jetons-v2.test.mjs` est redevenu vert.

Preuves : `vitest run src/features/installations/ecrans` 132 passés ; `coque` + `ChantierApprovisionnement` 69 passés ; `node --test src/styles/chantiers/*.test.mjs` 16 passés ; eslint 0 ; `check_ownership.py` et `check_api_shapes.py` OK.

## Verdict 4 (pile 5f8ff3793f) : PROCHE — reprise du 24/12/2026

Travaillé d'après le message (`verdicts-4/Materiel.md` pas encore poussé). Tout tient dans le même écran et sa feuille : aucun sous-agent.

| Constat | Sort |
|---|---|
| M1 Commercial 403 | **à faire par `transverse`** : la garde est dans SON fichier (`module.config.jsx` lignes 129 et 161, brief `transverse.md`), je n'y ai pas touché. Correction exacte et les deux tests à mettre à jour : section « N° 3 » du verdict 3, plus haut |
| m1 article sans stock | fermé pour la vue complète, écran et papier : « 12 panneaux » à charger, puis « Manquant : 1 coffret AC, 20 m de câble ». La liste d'un chantier a un groupe « Manquant, pas en stock » (requis − déjà sorti − disponible). Une quantité couverte en partie est partagée. Vue réduite du Technicien : attend le serveur (S1) |
| m2 prestations | au serveur (S2) |
| m3 recherche | fermé : désignations servies (`designations`), nom courant de la famille (« coffret » trouve « Tableau de protection »), sans accents ni pluriel |
| m4 bouton coupé | fermé : seules les équipes défilent, le bouton reste entier. Deux chargements à 1440×900 : bouton 820–864, carte jusqu'à 884, aucun défilement. À 1366×768, les équipes défilent et la liste à commander garde un article visible |
| m5 deux phrases d'état | au serveur (S3) |
| m6 « 43 % » coupé | fermé : jauge de 150 px à 1024 et 1200 ; à 1280 la mention passe à la ligne, rien n'est masqué |
| f1 | fermé : « Aucun chantier… » seulement quand rien ne correspond, ni à venir ni en pose |
| f2 | fermé : « 12 panneaux », « 2 onduleurs hybrides » ; une marque n'est jamais accordée |
| f3 | fermé : l'article et la quantité, jamais l'objet du document |
| f4 note de Riad Fassi | au serveur (S4) : l'écran l'affiche dès qu'elle est servie |

Aussi : `source: 'deja_sorti'` est lu (« déjà sorti du dépôt »).

### À passer au serveur synthèses (champ, valeur)

- **S1 (m1)** `GET chantiers/materiel/`, `a_charger.equipes[].lignes[]` : sert `{designation, quantite, unite}` sans dire le stock. Ajouter `produit_id` et `manquant` (nombre qui n'est ni sorti ni disponible au dépôt pour ce chantier, article en route compris). La vue complète croise aujourd'hui par désignation avec `chantiers[].manque` et `a_commander[]` ; un article en route n'y figure pas, et la vue réduite n'a ni l'un ni l'autre.
- **S2 (m2)** trois endroits :
  - `chantiers[].articles_ok` / `articles_total` : `carte_chantier.comptes_materiel` compte les prestations du catalogue (son commentaire le dit) ; les exclure, la carte et la fiche suivent ;
  - `GET chantiers/<id>/approvisionnement/`, `lignes[]` : sert « Installation » et « Transport » sans les distinguer ; les retirer, ou servir `prestation: true` ;
  - `a_charger.equipes[].lignes[]` : `_est_prestation` les exclut par nature, catégorie ou `role_devis`. Si « Installation » y passe encore, c'est que ce produit ne porte aucun des trois (données de la pile, non vérifié ici).
- **S3 (m5)** `chantiers[].ligne_etat` = « Complet, rangé pour Équipe … » alors que `approvisionnement/` donne `deja_sorti == requis` sur toutes les lignes. Valeur attendue : « Complet, déjà sorti du dépôt ». L'écran ne peut pas le savoir : `chantiers[]` ne sert pas les sorties.
- **S4 (f4)** `chantiers[].note` nul pour Riad Fassi : lu sur `Livraison.note`, sans livraison annotée sur la pile.

Preuves : `vitest run src/features/installations/ecrans` 143 passés ; `coque` + `ChantierApprovisionnement` 72 passés ; `node --test src/styles/chantiers/*.test.mjs` 12 passés ; eslint 0 ; `check_tests_source_regex.py`, `check_ownership.py`, `check_api_shapes.py` OK. 12 tests rouges sur l'écran jugé. Mesures sur un rendu statique avec la vraie feuille compilée (Chromium), pas sur la pile : le papier et la recherche sur les vraies désignations restent à rejouer.

## Critique du tour 5 : l'écran lit l'état servi — 24/12/2026

Constat exact : l'écran recalculait. `separer` et la déduction par `manque` / `a_commander` / `stock_total` sont supprimés ; le contrat dit `a_charger.equipes[].lignes[].etat`, l'écran le lit et rien d'autre. Une seule lecture tient la carte, la feuille imprimée et la vue réduite (Technicien, Commercial). Les compteurs de l'en-tête étaient déjà ceux du serveur ; un test le tient.

Même famille, corrigée au passage :
- le dialogue recalculait aussi « manquant » et « tout est déjà sorti ». « Tout est sorti » vient de `source: 'deja_sorti'` ; par ligne, il dit seulement ce qui est servi (« déjà sorti », « manque », « commandé »). « Liste de chargement » ne s'ouvre que sur un chantier que le serveur dit complet ; sinon le dialogue s'appelle « Matériel du chantier » ;
- « déjà sorti du dépôt » devient « déjà sorti du stock », les mots de `ligne_etat`.

### Points du tour 4, relus après fusion

| Point | État |
|---|---|
| M1 | fermé par `transverse` (`LECTURE_MATERIEL`, lignes 130 et 162) ; ses tests passent |
| m1 | fermé, voir ci-dessus |
| m2 | compteur et « à charger » fermés au serveur ; **reste** `GET chantiers/<id>/approvisionnement/` `lignes[]`, qui sert encore les prestations sans les distinguer : elles restent dans le dialogue et sur sa feuille |
| m5 | fermé : `ligne_etat` = « Complet, déjà sorti du stock » |
| m3, m4, m6, f1, f2, f3 | fermés au commit précédent, conservés |
| f4 | **reste au serveur** : `chantiers[].note` ne lit que `Livraison.note` ; le relecteur attend le raccordement du 27, qui est au Planning |

### À passer au serveur

- `approvisionnement/` `lignes[]` : ajouter `etat` par ligne et retirer les prestations.
- `a_charger…lignes[].etat` porte sur la ligne entière : 50 m de câble demandés et 30 en stock donnent « Manquant : 50 m ». Pour dire 30 à charger et 20 manquants, il faut une quantité `manquant` servie.
- `ma-journee` : `demain.a_charger` (`journee_terrain.py`, lignes 288 et suivantes) ne sert ni `etat` ni unité.

### `MaJourneePage.jsx` : la clé y est ignorée aussi (fichier non touché)

`chargeDuMateriel` (vers la ligne 505) réunit toutes les `lignes` sans lire `etat`, puis `resumeCharge` les affiche sous « À charger demain matin » : un article `manquant` y est donc annoncé à charger. Avec une préparation, c'est `demain.a_charger` qui est lu, où l'état n'est même pas servi.

Preuves : vitest `src/features/installations` + `ChantierApprovisionnement` 787 passés (45 fichiers) ; styles 12 passés ; eslint 0 ; `check_api_shapes.py`, `check_frontend_errors.py`, `check_liste_page1.py`, `check_tests_source_regex.py`, `check_ownership.py` OK. 7 tests rouges sur l'écran d'avant. Rien rejoué sur la pile.

## Verdict 5 : PROCHE, plus aucun majeur — 24/12/2026

`verdicts-5/Materiel.md` n'est sur aucune branche lue (intégration refusionnée deux fois) : travaillé d'après le message. **r1 à r6 ne sont traités que pour les deux points que le message nomme ; les autres restent inconnus d'ici.**

| Constat | Sort |
|---|---|
| E2, m4 | fermé : ce qui dépasse est compté dans le titre du bloc (« 1 de plus », un clic y mène, puis « Revenir au début ») et le bord se fond. Même indice pour « À commander ». À 1366×768 avec deux chargements : deux articles entiers, un chargement entier, « 1 de plus » ; la page ne défile pas (768). À 1440×900 : deux chargements entiers, page à 900 |
| E3 | fermé : au-delà de cinq jours, « Ven 18 » sur une ligne et pastille resserrée. Sept jours : 48 px de texte pour 53 utiles à 1440 et 1366 ; 43 pour 45 à 1024, 1200 et 1280, où le signe s'efface et le mot reste |
| Commercial, « Aucune équipe ne sort demain » faux | fermé : le serveur borne la liste à ses chantiers et ne sert aucun indice sur les autres. Vide, l'écran dit « Rien à charger demain sur les chantiers ouverts à votre profil. Les sorties des autres équipes ne sont pas montrées ici. » Même phrase pour le Technicien |
| Admin Ventes, 403 | fermé : son droit `stock_modifier` lui sert la vue entière, et l'écran lisait alors `demandes-achat/`, qui exige un code du module. Sans `installation_voir`, ni lecture ni lien vers cet écran ; l'article demandé reste affiché |
| f4 | **au serveur** : `chantiers[].note` ne lit que `Livraison.note` et reste nul. Il faut y servir le raccordement prévu (« électricité dim. 27 ») ; l'écran affiche `note` dès qu'elle est servie |
| E1 | rien filtré à l'écran. Clés lues telles quelles : `articles_ok`, `articles_total`, `a_charger.equipes[].lignes[]` et leur `etat` |

Preuves : vitest `src/features/installations` + `ChantierApprovisionnement` 804 passés (45 fichiers) ; styles 14 passés ; eslint 0 ; `check_api_shapes.py`, `check_frontend_errors.py`, `check_liste_page1.py`, `check_tests_source_regex.py`, `check_ownership.py` OK. 6 tests rouges sur l'écran jugé. Mesures en Chromium sur un rendu statique avec la feuille compilée (l'indice y est posé à la main, son calcul est tenu par les tests) ; rien rejoué sur la pile.

## Verdict 6 : PROCHE, deux moyens — 24/12/2026

`verdicts-6/Materiel.md` n'est pas encore dans l'intégration : travaillé d'après le message. `verdicts-5/Materiel.md`, lu cette fois, donne r1 à r6. **Les deux moyens sont hors de ce lot** : l'un au serveur, l'autre dans « Ma journée ». L'écran affiche la clé servie sans la corriger.

| Constat | Sort |
|---|---|
| T6-1 jour « prêt » à tort | **serveur** : `materiel_chantiers.py`, `materiel_tous_chantiers`, boucle « N8 » (lignes 584-589) |
| T6-2 article à stock 0 « à charger » | **« Ma journée »** : `MaJourneePage.jsx::chargeDuMateriel` (ligne 531) |
| T6-3 « installation » rend 11 chantiers | **serveur** : `materiel_chantiers.py::_designations` (ligne 181) |
| T6-4 titre « Manquant » de l'imprimé | fermé : aligné à gauche, seules les quantités restent à droite |
| T6-5 Riad Fassi absent de « Demain » | **« Ma journée » et serveur** : `LigneDemain` (ligne 497) et `journee_terrain.py::demain` (ligne 257) |
| r3 « · électricité … » | **serveur** : `materiel_chantiers.py::_notes_de_livraison` (ligne 121) |
| r4 livraison dans le message | fermé : « La livraison du matériel attendu est prévue le … », date servie du chantier, tue si elle est passée |
| r5 blanc à 1024 px | fermé : jauge, état et geste dépassaient la ligne de 2 px, le geste (même vide) partait seul dessous. Ligne : 164 → 126 px, 112 sans bouton ; page d'essai : 1251 → 1047 px |
| r1, r2 | r1 fermé au tour 5. r2 : le message du tour 6 dit 0 erreur à l'ouverture pour les 7 profils |
| r6 titre collé, « Voir la demande » | écran Demandes d'achat, hors de ce lot |

### Pour les sessions concernées

- **T6-1** : `poses_7_jours.par_jour` ne parcourt que `jours_pose` (`jours_de_pose_par_chantier`, type POSE seulement). Le raccordement de Riad Fassi le 27 n'y entre pas ; seule une autre pose, complète, décide du jour. Il faut y ajouter chaque intervention active du jour (la lecture du Planning) avec le matériel de son chantier. Le Planning dit « N manquent » par `materiel_manques` = `resumes_materiel[pk].manques`, déjà calculé ici par `comptes_materiel`. **À trancher par cette session** : le chiffre `jours` et la phrase « jours de pose » compteraient alors aussi des jours sans pose.
- **T6-2** : la clé existe dans la réponse que l'écran lit déjà, `chantiers/materiel/` → `a_charger.equipes[].lignes[].etat`, `a_charger` ou `manquant`. `chargeDuMateriel` regroupe par désignation et ne garde que `designation` et `quantite` : l'état y est perdu. Il faut regrouper par désignation ET état, et dire les manquants à part. Avec une préparation, `demain.a_charger` (`journee_terrain.py` ligne 293) prend la main sans servir d'état : l'y ajouter.
- **T6-3** : `_designations` prend toutes les lignes de la nomenclature, prestations comprises. Les écarter par `est_prestation`, la définition commune. Non filtré à l'écran : ce serait une seconde définition.
- **T6-5** : `demain` sert le nom du premier chantier seulement ; `installations` ne porte que des identifiants. Servir le nom de chaque chantier, puis les citer dans `LigneDemain`.
- **r3** : `note` doit porter le raccordement prévu ; l'écran l'affiche dès qu'elle est servie.

Preuves : `npm run test:unit` 15 783 passés (1 173 fichiers) ; styles 14 passés ; eslint 0 sur l'écran et sa feuille ; `check_api_shapes.py`, `check_frontend_errors.py`, `check_liste_page1.py`, `check_tests_source_regex.py`, `check_ownership.py` OK. Mesures en Chromium sur un rendu statique avec la feuille compilée ; l'imprimé est tenu par la règle CSS, sans PDF rejoué ; rien rejoué sur la pile.

## Verdict 7 : PROCHE — 24/12/2026

`verdicts-7/Materiel.md` n'est pas encore dans l'intégration : travaillé d'après le message ; `verdicts-6/Materiel.md` lu. Aucun fichier Python touché.

| Constat | Sort à l'écran | Reste au serveur |
|---|---|---|
| T6-1 jour « prêt » à tort | fermé : l'écran lit la semaine du Planning (deux au plus) ; une carte du jour avec `materiel_manques` > 0, raccordement compris, rend le jour « manque », et les comptes suivent | `GET installations/chantiers/materiel/`, `poses_7_jours.par_jour[].etat`, `jours`, `prets`, `avec_manque` (`materiel_chantiers.py::materiel_tous_chantiers`, boucle « N8 ») ne parcourent que `jours_de_pose_par_chantier`. **Un jour de raccordement seul, sans pose, reste absent de la bande** |
| T7-2 Villa Idrissi sans « Fixer la date » | fermé : `a_placer[].manques` du Planning et sa règle `posable`. La ligne dit « Date à fixer · dossier réseau à renseigner », ou rien du dossier quand il est « Non concerné » | `materiel_chantiers.py::_evaluer` met `geste` à `null` dès que `manques_avant_pose` cite `dossier_82_21` (`selectors_lot.POINTS_AVANT_DATE`). Un chantier déjà daté garde « attend le dossier réseau » |
| r3 jour d'électricité | fermé : raccordement à venir du Planning quand `note` est vide, dans les semaines lues seulement | servir le raccordement dans `chantiers[].note` |
| T7-1 serveur lent | fermé : délai dépassé ou erreur 5xx en ligne, message « Le serveur met du temps à répondre », l'affiché reste, nouvel essai seul après 15 s avec 60 s d'attente | |
| T6-3 recherche « installation » | **ouvert** : rien ne distingue une prestation dans `chantiers[].designations` ; une liste de mots à l'écran serait une seconde définition | `materiel_chantiers.py::_designations` : écarter les lignes que reconnaît `est_prestation`, nature `service` comprise (idem `deja_sur_chantier[].designations`) |

À l'ouverture : une ou deux lectures du Planning en plus, et la fiche de chaque chantier qui n'attend que son dossier ; aucune sans le droit `installation_voir`. Pendant cette lecture, ou si elle échoue, l'écran montre la réponse du Matériel telle quelle.

Preuves : les 6 essais qui portent ces points échouent sur l'écran d'avant. vitest `installations` (écrans et pages) et `interventions` : 1 701 passés ; eslint 0 ; cinq gardes OK. `node --test "src/**/*.test.mjs"` : 4 758 passés, **1 rouge hors de ce lot** : `pages/crm/leads/views/LeadCardDensity.apx2.test.mjs` (cause : couleur en dur `#fff` dans `styles/chantiers/63-tous-les-chantiers.css` ligne 266, repli de `var(--ch-surface, #fff)` ; ce test lit toute la feuille après le bloc du CRM). Rien rejoué sur la pile.

### Contre-jugement d'ACHT1403 : « chaque ligne mène à `/chantiers?id=` »

Test écrit : il lit toutes les lignes rendues, à poser et déjà sur le chantier (deux de chaque sorte au moins), et exige sur le nom du client le lien `/chantiers?id=<chantier de la ligne>`. Preuve par quatre sabotages de l'écran, remis ensuite : lien retiré puis lien détourné, pour chacune des deux sortes ; le test échoue les quatre fois, et il est le seul à voir les liens détournés. L'essai facultatif « textes entiers » n'est pas écrit.

### Après le pli : deux essais T7-2 rouges, cause et correction

L'écran affiche les mots du Planning (`direDossier`). Le tour 7 du Planning (cb7e6e29b2, PLA7-F2) les a changés : « Renseigner le dossier réseau », et « Non concerné » sans état ne fait plus taire l'avertissement. Mes essais recopiaient l'ancienne phrase. Ils la lisent maintenant à la source, sur quatre cas : à renseigner, à déposer, « Non concerné » sans état, en règle. Dans les quatre, « Fixer la date » reste offert et la ligne ne dit jamais « attend le dossier ». Seul un commentaire change dans l'écran.

**À trancher** : la consigne du tour 7 dit « Non concerné n'est jamais un manque » ; le Planning (PLA7-F2) et le serveur (`carte_chantier.verdict_du_dossier`, où « Non concerné » est aussi la valeur par défaut) disent « à renseigner ». Matériel suit le Planning, source commune : un avertissement, jamais un blocage.

Rejoué après la fusion : vitest `src/features/installations` 935 passés, `node --test "src/**/*.test.mjs"` 4 759 passés, eslint 0, cinq gardes OK.

## Verdict 8 : PROCHE, un moyen — 24/12/2026

Travaillé d'après le message (`verdicts-8/Materiel.md` pas encore dans l'intégration).

| Constat | Sort |
|---|---|
| Essai T7-2 rouge (`.toMatch()` sur un objet) | fermé. `direDossier` rend `null` sur « Non concerné » depuis que le Planning l'a séparée de `direDossierCommeLaFiche`. Les essais portent maintenant sur la forme servie : `chantiers[].avertissement`, une phrase ou `null` |
| T8-1 avertissement absent | fermé : la phrase servie s'affiche telle quelle sous l'état d'une ligne complète, avec « Fixer la date ». `null` : rien n'est dit. Sur une ligne « À commander », « En route » ou sans nomenclature, elle n'est pas affichée : ce qui manque passe d'abord |
| Contournements des tours 6 et 7 | retirés : bandeau recalculé au Planning, `posable` et lecture des fiches. Le serveur sert ces valeurs. Seul le jour d'électricité (r3) se lit encore au Planning, `note` ne portant pas le raccordement |
| T8-2 « Lun 28 manque », Ferme Aït Lahcen | **serveur** : `materiel_chantiers.py::_bandeau` (ligne 562) met `par_jour[].etat` à `manque` pour `a_commander` ET `en_route`. Le Planning ne dit que `materiel_manques`, qui ne compte pas l'article en route. Clé qui diverge : `etat`, alors que `par_jour[].manques` compte comme le Planning. Non rejoué sur ces données |
| T6-3 recherche « installation » | **serveur**, inchangé : `materiel_chantiers.py::_designations` (ligne 186) sert encore les prestations |
| Admin des ventes, 403 | ce rôle n'a pas `installation_voir` : l'écran n'appelle pour lui que `chantiers/materiel/` à l'ouverture ; Planning et demandes d'achat ne partent pas (essais). La route du 403 n'est pas dans cet écran d'après le code ; son adresse est à relever dans la console. La lenteur n'est pas expliquée |

`avertissement_dossier` est la clé du Planning et de la fiche ; celle du Matériel est `avertissement`. Une phrase injectée sous l'autre nom ne s'affiche pas ici.

Preuves : vitest `src/features/installations` 952 passés ; `node --test "src/**/*.test.mjs"` 4 759 passés ; eslint 0 ; cinq gardes OK. Rendu statique à 1440 × 900 : page toujours sans défilement, ligne avertie 81 px (77 avant). Rien rejoué sur la pile.
