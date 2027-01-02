# Lot 96, cloud B (écran) : rapport

Branche `lot96/cloud-b-ecran`, créée depuis `origin/main` (`f719622de6`). Aucune PR, aucune fusion, aucune coche, aucun fichier de `backend/` touché, base de mesures non réécrite.

**À lire d'abord**

1. Tâches 4 et 5 (L93F-13, L93K-2) : **aucun commit de ma part**. Le correctif `19a0de5c86` (28/12, 20:03 UTC) est sur `main` et n'était pas dans le paquet `c67cbe339` relu par le relecteur L (`git merge-base --is-ancestor 19a0de5c86 c67cbe339` : non). Ses tests sont verts ici. **Ni l'un ni l'autre n'a pu être vu à l'écran ici** (raison plus bas) : à rejouer chez toi.
2. La garde `check_forme_code.py` est **rouge** sur la branche (un seul constat) tant que la ligne ACAL1286 n'est pas cochée avec une exception : `frontend/e2e/calepinage-mesures-ecran.spec.js` est un fichier « mur » (2 064 lignes) et le cas demandé y ajoute 51 lignes logiques. La ligne ACAL1286 du plan cite le chemin mais son budget n'est pas lu (« lignes nettes ≤ 60 », sans le mot « attendues »). À écrire sur la ligne cochée, comme pour les 21 exceptions déjà au plan : `Exception C20 : FICHIER_MUR frontend/e2e/calepinage-mesures-ecran.spec.js car : cas mutant demandé par le lot 96, +51 lignes logiques.`
3. `calepinage_tactile.spec.js` : **non modifiée**. Ses trois délais ne se reproduisent pas ici, la cause n'est pas établie (détail en tâche 3).
4. ACAL1837 : l'état « simulation partielle » affiche toujours « Simulation partielle », pas « Estimation ». Je ne l'ai pas changé : ce n'est aucun des trois états nommés par la tâche, et c'est une décision d'un autre lot (P95-12). À trancher.

## Les commits

| Tâche | SHA | Fichiers |
|---|---|---|
| 1. ACAL1314 | `c3520447fb` | `frontend/src/features/calepinage/module.config.test.jsx` |
| 2. ACAL1837 (D-ACAL-419) | `ee0752ec01` | `client/vueClient.helpers.js`, `client/partiesClient.jsx` (commentaire), `client/VueClient.test.jsx` |
| 6. ACAL2148 (L93K-1) | `d4de800213` | `pages/ventes/DevisGenerator.jsx`, `generator/ApercuSimulation.jsx`, `generator/hooks/useConceptionEcran.js`, `generator/hooks/useApercuEtude.js`, `DevisGeneratorPaybackMoteur.test.jsx`, six `generator/__golden__/gestes-*.txt` |
| 3. ACAL1286 | `b340a065f7` | `frontend/e2e/calepinage-mesures-ecran.spec.js`, `frontend/e2e/calepinage-studio.spec.js` |
| 6, suite (cause de l'`apercu` annulée) | `9393ac1c04` | `generator/hooks/useApercuEtude.js`, `generator/hooks/useConceptionEcran.js`, `features/ventes/quote/hooks/useChargeurEdition.js`, `DevisGeneratorPaybackMoteur.test.jsx` |
| 3, suite (intermittent ACAL987) | `7a3226a70e` | `frontend/e2e/calepinage-parcours.spec.js` |
| 4. L93F-13 | aucun | déjà corrigé par `19a0de5c86` |
| 5. L93K-2 | aucun | déjà corrigé par `19a0de5c86` |

Contrôles avant chaque poussée : `npx eslint` sur les fichiers changés (vert à chaque fois), `check_frontend_query_params.py` (« OK : aucun paramètre de requête frontend hors contrat (1064 vérifiés) »), `check_test_placement.py` (« OK — placement des tests conforme (AMET84) »), `check_forme_code.py --base origin/main` (vert jusqu'à `d4de800213`, rouge depuis `b340a065f7`, point 2 ci-dessus ; aucun autre constat à la tête `7a3226a70e`).

« Un commit par tâche » : les tâches 3 et 6 en ont deux chacune. Le second est venu après la poussée du premier, quand la pile locale a permis d'établir une cause de plus ; je n'ai ni amendé ni réécrit.

Dernier passage vitest de tout l'éditeur de devis (`src/pages/ventes` et `src/features/ventes`), avec le dernier changement de code : `Test Files 178 passed (178) · Tests 1954 passed (1954)`. Fichiers de test du calepinage touchés ou concernés, passage précédent (aucun fichier du calepinage n'a changé depuis) : `Test Files 6 passed (6) · Tests 516 passed (516)` (`BoutonDevis.test.jsx`, `AtelierPanneaux.test.jsx`, `BarreProjet.test.jsx`, `module.config.test.jsx`, `VueClient.test.jsx`, `DevisGeneratorPaybackMoteur.test.jsx`).

## Tâche 1 : ACAL1314, la route `/calepinage/:id/client`

Nouveau cas dans `module.config.test.jsx` : la route existe, elle est déclarée une seule fois, après `/calepinage/:id`, montée plein écran, sous la permission de lecture `calepinage_voir` avec son repli de palier, et sans entrée de menu.

- Vitest du fichier : 35 verts.
- Mutant (dit dans le message de commit) : la route retirée de `module.config.jsx` ⇒ 1 rouge, 34 verts, « route « Montrer au client » absente : /calepinage/:id/client: expected -1 to be greater than or equal to 0 ». Mutant retiré ensuite.
- Non vérifié : rien à l'écran, la tâche ne demande qu'un test.

## Tâche 2 : ACAL1837, la pilule dit « Estimation »

`ETIQUETTE_ESTIMATION` vaut maintenant « Estimation » (avant : « Estimation de la pose »). Le mot affiché par état, figé par vitest :

| État servi | Pilule | Unité sous le chiffre | Mention sous la carte |
|---|---|---|---|
| Simulé, complet, à jour | **Estimation** | kWh la première année | « Simulée sur votre toit… » |
| Jamais simulé | **Estimation** | kWh par an | « Estimation de la pose… » (D-ACAL-88) |
| Simulation périmée | **Estimation** | kWh par an | idem |
| Simulation incomplète | **Estimation** | kWh par an | idem |
| Simulation partielle (P95-12) | « Simulation partielle » | inchangé | inchangé : **non touché, à trancher** |
| Aucune production servie | pas de tuile | | |

- Rouge d'abord : 6 rouges, 100 verts (« expected 'Estimation de la pose' to be 'Estimation' »). Après le code : 106 verts. Mutant (ancienne valeur remise) : 6 rouges.
- Un cas neuf interdit aussi « Simulation à jour » et « Estimation de la pose » dans la pilule, dans tous les états servis.
- Non vérifié : l'écran réel. **À rejouer** : « Montrer au client » à 1440 × 900 et à 390 × 844, sur un dossier simulé, un dossier jamais simulé et un dossier à la simulation périmée (une retouche de la pose après simulation). Attendu : la pilule de la carte bleu nuit dit « Estimation » dans les trois cas ; la mention sous la carte reste « Estimation de la pose… » quand rien n'est simulé.

## Tâche 6 : tuile « Aperçu de la Simulation » (ACAL2148, L93K-1)

**Ce qui change à l'écran**, éditeur de devis, devis résidentiel à deux options dont les lignes imposent deux aperçus (un par option) :

- la colonne « sans batterie » s'affiche dès que sa réponse arrive ; tant que l'autre calcule, la tuile dit « Option avec batterie : calcul en cours… » ;
- si l'aperçu « avec batterie » échoue (502, 409 avec motif, délai dépassé), la colonne reçue reste affichée, la tuile dit « Option avec batterie pas disponible pour l'instant », le motif servi, « Les chiffres « Sans batterie » sont calculés. » et un bouton « Réessayer » qui ne redemande que l'option manquante. Avant : la tuile entière passait en erreur ;
- le libellé devient « Production annuelle (sans batterie) » et la courbe « avec » est masquée tant que l'option manque ;
- une colonne absente de la réponse est tolérée (codé contre la forme actuelle de `ventes/conception/apercu/`).

**`offres-tailles` demandée deux fois : défaut, corrigé.** `DevisOffresTailles` recevait l'identifiant du devis dès l'adresse, puis se relançait à la lecture du devis (`versionDevis`). Il ne reçoit plus l'identifiant qu'une fois le devis lu. Vu à l'écran sur la pile locale (journal réseau de l'éditeur, devis d'essai) : une seule demande `GET /ventes/devis/10/offres-tailles/` à chaque ouverture. Les six fichiers « golden » de gestes perdent cette demande en double et rien d'autre (18 lignes retirées, vérifié par `git diff`).

**Première demande `apercu` annulée puis relancée : défaut, corrigé (`9393ac1c04`).** Cause établie à l'écran, sur la pile locale, en ralentissant de 3 s certaines réponses (journal réseau de l'éditeur, devis d'essai) :

| Réponse ralentie | Avant le correctif | Après |
|---|---|---|
| fiche du lead | `apercu` part à 2,3 s avec `entrees: {}`, annulée à 5,3 s, relancée avec `facture_hiver` | une demande libre, à 6,0 s, avec `facture_hiver` |
| `conception/<lead>/` | partie à 2,5 s sans facture, annulée 65 ms après, relancée | une demande, avec la facture |
| `parametres/` et `stock/produits` | partie à 2,3 s sans facture, annulée 240 ms après, relancée | une demande, avec la facture |
| aucune | pas d'annulation | pas d'annulation |

La première demande partait 500 ms après la lecture du devis, avant la fiche du lead : son corps ne portait pas la facture du lead. La fiche arrivait, le corps changeait, la demande était annulée puis relancée. Le serveur avait déjà commencé un calcul pour rien. Correctif : tant que le chargeur du devis relit son lead, l'aperçu attend. Si la fiche ne peut pas être lue (404, panne), l'aperçu part comme avant. Test rouge d'abord : « expected [ null, '800' ] to not include null », vert après.

La deuxième demande `apercu` (avec `imposes`) qui suit la première est voulue : c'est l'aperçu au compte de panneaux des lignes, demandé quand la conception libre ne porte pas ces lignes.

- Rouge d'abord : 2 rouges ; le cas `offres-tailles` : « called 1 times, but got 2 times ». Après : describe « L93K-1 » 3 verts ; `npx vitest run src/pages/ventes` : `Test Files 152 passed (152) · Tests 1505 passed (1505)`.
- **À rejouer** à 1440 × 900, sur un devis à deux options dont l'option batterie est lente (1033 chez toi) : ouvrir l'éditeur, déplier « Aperçu de la Simulation ». Attendu : les chiffres « Sans batterie » arrivent seuls avec « Option avec batterie : calcul en cours… » ; si le serveur répond 502 ou dépasse le délai : « Option avec batterie pas disponible pour l'instant », le motif, « Réessayer ». Un clic sur « Réessayer » ne doit lancer qu'une demande `apercu`. Dans l'onglet réseau : une seule demande `offres-tailles` à l'ouverture.

## Tâche 3 : ACAL1286

### (a) Le bouton en trop, lu sur l'écran

Nouveau cas de pile dans `calepinage-mesures-ecran.spec.js` : « ACAL1286: un bouton visible en plus à l'étape Toit est lu sur l'écran et fait échouer la comparaison, nommé ». Il ouvre l'atelier à l'état de la maquette (1280 × 720), lit les commandes de l'écran, pose un bouton visible de plus, relit l'écran et attend le message d'échec nommé. La comparaison d'ACAL478 sort en fonction pure (`ecartsPremierEcran`) : le cas d'origine et le mutant jugent par le même code.

- Joué sur la pile locale fidèle, dans la spec entière : vert. Écran lu : **34 contrôles, base 34**. Avec le bouton : 35, message « étape « toit » : contrôles du premier écran 35 dépasse la base 34 », et avec les pendants de la maquette v2 : « sans pendant dans la maquette v2 : « bouton en trop acal1286 » ».
- Premier essai rouge, par la faute de mon cas : le bouton glissé dans le panneau poussait deux commandes du pied sous le pli (33 lus au lieu de 35). Le bouton est maintenant posé en position fixe sur la coque.
- Les 34 noms lus : calepinages, montrer au client, guidé, expert, générer le devis, toit, panneaux, électrique, résultats, documents, avancé, zoomer, dézoomer, remettre le nord en haut, plein écran, sélectionner, tracer un pan, ajouter un obstacle, mesurer, annuler, rétablir, plan, 3d, longueur, largeur, confirmer, je ne la connais pas, plat, 2 pans, 4 pans, en l, en t, tracé libre, poser les panneaux.

### (b) Les délais

| Constat du relecteur | Cause | Ce que j'ai fait |
|---|---|---|
| `calepinage-studio`, ACAL402 : fenêtre « Nouveau lead » encore ouverte après 15 s | **Établie.** La fenêtre ne se ferme qu'à la réponse du serveur. Sonde : `POST crm/leads/` retardé de 16 s ⇒ exactement le même échec (`helpers.js:204`, `toHaveCount(0)`, 15 000 ms) | `ouvrirAtelier` crée le lead par l'API (délai 120 s), comme `calepinage_tactile` depuis L94. Le choix du lead par son nom et la création du calepinage restent à l'écran. Aucune attente du produit relâchée |
| `calepinage_tactile` : capture de la carte > 15 s, à 820 × 1180 et 1180 × 820 | **Non établie.** Les deux cas CAL107 passent ici en 11 s, et en 13 s avec dix boucles de calcul sur quatre cœurs | Rien changé |
| `calepinage_tactile` : lecture du compte connecté > 20 s | **Non établie ici.** Le mécanisme est lisible (`helpers.js::sessionVivante`, `GET /auth/me/` avec un délai dur de 20 s, posé exprès par CAD177), et la fiche L93L-ACAL2148 mesure le même serveur saturé à la même heure (502, lecture d'un devis en 16,8 s), mais je ne l'ai pas reproduit | Rien changé : allonger ce délai défait CAD177 |

### (c) Les six specs

Jouées sur la pile locale fidèle (section « La pile »), projet `chromium`, un worker, à `b340a065f7` pour le code des specs.

| Spec | Résultat | Détail |
|---|---|---|
| `calepinage-mesures-ecran` | **45 verts sur 45**, 11,0 min | dont ACAL385 (l'écran contre la base), ACAL478, le nouveau cas ACAL1286 et les trois cas de plafond. Écran de l'étape Toit : 34, base 34. La spec dit que quatre bases peuvent baisser : panneaux 7 sous 15, électrique 6 sous 18, résultats 9 sous 10, documents 14 sous 28 |
| `calepinage_tactile` | **23 verts, 1 sauté**, 6,3 min | les deux CAL107 (820 × 1180 et 1180 × 820), ACAL988 à la souris et au doigt, ACAL1272, ACAL2166, ACAL1813, ACAL1982, ACAL2093, lot 64, TEL-COUCHE, TEL-FACTURE, TEL-ENTETE, TEL-ANNULER, TEL-44 : verts. Sauté : « ACAL988 — WebKit iPhone 13 », WebKit n'est pas installé ici |
| `calepinage-perf` | **5 verts sur 5**, 3,8 min | 500 modules : 208 / 200 / 200, médiane **200 ms** pour un plafond de 200 (image seule 69 ms). Bas de gamme : 208 ms. 2 000 : 256 ms ; 5 000 : 499 ms ; 10 000 : 488 ms. Machine sans carte graphique, charge 1,6 à 2,7 sur 4 cœurs : ce n'est pas une mesure au repos |
| `calepinage-parcours` | **15 verts, 1 rouge, 1 sauté**, 4,1 min | Rouge : ACAL987, `page.goto('/calepinage/nouveau')` interrompu (net::ERR_ABORTED). Intermittent de la spec, cause établie et corrigée (`7a3226a70e`, ci-dessous) ; rejoué seul après correctif : 6 verts sur 6. Sauté : CALX130. La spec entière n'a pas été rejouée après le correctif |
| `calepinage-studio` | **3 verts, 1 rouge** | ACAL402 vert. Rouge : « Coque : à 1 180 × 820 (tablette)… », le bandeau « À régler » (`cal-refus-sans-toit`) n'apparaît pas après un clic sur Panneaux : l'étape Panneaux s'ouvre. Rouge aussi avec la spec d'avant mon changement, et avec un worker de calcul. Cette pile n'a pas de clé de carte (« Carte indisponible : la clé MapTiler n'est pas configurée ») ; le relecteur l'avait verte le 28/12 sur sa pile. **Cause non établie** : écart de pile, ou régression depuis. À rejouer chez toi |
| `calepinage-atelier-telephone` | **non jouable ici** | la spec lance WebKit elle-même ; WebKit n'est pas installé dans ce conteneur (« Executable doesn't exist … webkit-2388 »). 9 cas en échec de lancement, aucun constat sur le produit |

Le projet `calepinage-webkit` (mesures-ecran et parcours sous WebKit) n'a pas été joué, pour la même raison.

**Intermittent ACAL987 (`calepinage-parcours`).** Sonde, 6 rejeux, journal des navigations : après la fermeture de la fenêtre « Nouveau lead », la page des leads réécrit encore son adresse (`/crm/leads?vue=a_traiter&tri=urgence`). Quand cette navigation tombe pendant le `goto` qui suit, Chromium l'interrompt : 1 fois sur 6 dans la sonde, 1 fois sur 3 dans la spec. Correctif dans la spec : le lead d'ACAL987 se crée par l'API. D'autres cas de la même spec créent encore leur lead par la fenêtre (`createLead`, sept appels restants) ; je ne les ai pas touchés, ils n'ont pas échoué ici.

**Pour mémoire, vu en montant la pile.** Avec un compte super-utilisateur, le bandeau « Le tri quotidien des problèmes n'a jamais tourné. » s'affiche et décale la coque de 36 px : ACAL402 et le cas tablette de `calepinage-studio` lisent alors 52 au lieu de 16. La CI joue ces specs avec `demo_admin` sans ce droit ; c'était mon erreur de montage, corrigée avant les résultats ci-dessus. À savoir si ta pile de revue a un super-utilisateur.

## Tâches 4 et 5 : L93F-13 et L93K-2

Le relecteur L a relu le paquet `c67cbe339`. Le correctif `19a0de5c86` (« L93F-13, L93K-2, L93K-3 ») n'en faisait pas partie et il est sur `main`.

- **L93F-13.** Un devis envoyé affiche « Devis à jour · DEV-… », en haut et en bas, comme un brouillon, dès que la liste « Prêt à envoyer ? », lue en entier et à jour, ne demande de resynchroniser ni la conception ni le chiffre de production. Différence voulue avec le brouillon : le `a_jour` du serveur seul ne suffit pas pour un envoyé (il ne compare pas les chiffres d'un devis envoyé). Le rail relit la liste à chaque ouverture : « Resynchroniser » peut donc s'afficher quelques secondes, le temps de cette lecture, puis céder la place. Tests qui le figent, verts : `AtelierPanneaux.test.jsx` « la liste relue suffit, devis envoyé compris (L93F-13)… », `BarreProjet.test.jsx` (`devisAJourDuContexte`, brouillon et envoyé), `BoutonDevis.test.jsx` (envoyé, liste jamais lue ⇒ « Resynchroniser le devis »).
- **L93K-2.** La phrase s'efface dès que la pose est retouchée à l'écran, ou enregistrée depuis une autre étape. Test vert : `AtelierPanneaux.test.jsx` « L93K-2 — « Rien à changer » s'efface dès que la pose change : retouchée à l'écran, ou enregistrée étape Documents démontée ».

**Pas vu à l'écran ici.** J'ai créé deux dossiers d'essai par l'API (toit, matériel, série météo synthétique, simulation finie, devis généré en brouillon). Le serveur rend `a_jour: false` sur le brouillon tout juste généré, et refuse l'envoi du second (« l'ombrage du pan « Pan Sud » date d'avant un changement de panneaux »). Je n'ai donc eu ni devis envoyé, ni devis à jour. Je me suis arrêté là.

**À rejouer** à 1440 × 900 :
1. Dossier au devis **envoyé** et à jour (1254 ou 1256 chez toi), étape Documents, attendre la fin de la lecture du rail. Attendu : « Devis à jour · DEV-… » en haut et en bas, « Resynchroniser » en lien discret ; jamais le bouton plein « Resynchroniser le devis ».
2. Dossier au brouillon à jour (1361 remis à jour) : clic sur « Resynchroniser » ⇒ « Rien à changer : le devis porte déjà cette conception. Rien n'a été écrit. ». Puis Panneaux, « Couvrir la facture », enregistrer, retour à Documents. Attendu : la phrase a disparu ; seul reste « Le devis ne suit plus la conception ».

## La pile utilisée ici, et ses limites

Pas de Docker dans ce conteneur. Pile montée à la main : PostgreSQL 16 avec pgvector, Redis, MinIO, Django en `runserver` sur la base migrée en entier (`showmigrations` : 0 en attente), `seed_demo` puis `seed_catalogue`, frontend construit par `VITE_E2E=1 npm run build` et servi par `vite preview` comme dans la CI.

Écarts avec la CI et avec ta pile de revue :
- Chromium seul, pas de WebKit. Le Chromium installé est la version 1243 ; Playwright attend la 1254 (lien posé à la main).
- Aucune clé de carte (`PUBLIC_MAPTILER_KEY` vide) : la carte est « indisponible ».
- PVGIS (`re.jrc.ec.europa.eu`) et Overpass (`overpass-api.de`) sont refusés par le réseau de la session.
- Pas de worker de calcul pendant les six specs (comme la CI). Un worker a été lancé ensuite pour le rejeu de `calepinage-studio`, les specs d'acceptation et les dossiers d'essai.
- `runserver`, pas `gunicorn` à 4 workers.
- Pour les dossiers d'essai j'ai posé les réglages météo de la société de démonstration (mode pluriannuel, fenêtre 2020-2020), après les six specs.
- Une première pile « rapide » (base créée sans jouer les migrations) a servi au début : ses résultats ne sont cités nulle part ci-dessus, sauf la demande `offres-tailles` unique, revue ensuite sur la pile fidèle.

Rien de tout cela n'est committé. Les specs d'acceptation et la spec visuelle écrivent des fichiers dans le dépôt (`docs/audits/acceptation/ACAL/2027-01-02-*.md`, des captures sous `docs/qa-explorer/`, des images sous `frontend/e2e/calepinage-visuel.spec.js-snapshots/`) : je les ai supprimés, aucun n'est sur la branche.

## Six tâches de specs (demande de l'orchestrateur, 02/01)

Aucun commit pour ces six tâches : quatre sont tenues ou tenues en partie sur `main`, deux ne sont pas faisables ici. Tout est joué sur la pile ci-dessus.

### ACAL1346 : les quatre scénarios tactiles — case (a), sauf WebKit (c)

| Clause | Verdict | Preuve |
|---|---|---|
| `calepinage_tactile.spec.js` passe sur la pile | tenue sous Chromium | 23 verts, 1 sauté, 6,3 min |
| CAL107 : la carte tient dans la fenêtre, 820 × 1180 et 1180 × 820 | tenue | « CAL107 : tracer un toit, poser un obstacle et déplacer un panneau au DOIGT sur tablette », deux cas verts (11 s chacun) |
| ACAL988 à la souris : le coin se déplace | tenue | « la matrice des gestes à la souris », vert |
| Glissé au doigt (« zone libre 120 × 90 ») | tenue | « la matrice des gestes au doigt », vert |
| WebKit charge la page sans interruption | **non jouable ici (c)** | « ACAL988 — WebKit iPhone 13 » sauté : WebKit absent. À jouer chez toi ou sur le runner |

Sur la pile rapide du début, « la matrice des gestes au doigt » avait rendu un rouge (« deux doigts : la page ne défile pas », 97 au lieu de 89). Il ne s'est pas reproduit sur la pile fidèle. Je le signale sans l'attribuer.

### ACAL1347 : le glissé de 500 modules — case (a), mesure au repos à refaire (c)

| Clause | Verdict | Preuve |
|---|---|---|
| La mesure est répétée trois fois, la médiane reportée | tenue sur `main` | `calepinage-perf.spec.js`, cas « ACAL440: glissé de panneaux sur 500 modules » : « médiane de 3 (208 / 200 / 200) = 200 ms » |
| Sous 200 ms sur une pile au repos | **à la limite, pas au repos** | 200 ms pour un plafond de 200 : vert de justesse. Conteneur sans carte graphique (rendu logiciel), charge 2,7 sur 4 cœurs pendant la mesure. Le 22/11 : 832 ms. Le fichier de limite donne 216 ms sur le runner |
| Ou la cause (banc chargé) écrite avec la mesure | tenue par cette ligne | le dépassement de 832 ms ne se reproduit pas : 200 ms ici sous charge |

À faire par toi : une mesure sur ta machine au repos, avec carte graphique, pour l'enregistrement d'acceptation.

### ACAL1426 : la spec visuelle et ses images — case (c)

| Clause | Verdict | Preuve |
|---|---|---|
| `frontend/e2e/calepinage-visuel.spec.js` existe | tenue | 174 lignes, sur `main` |
| Couvre liste, atelier, production et documents, clair et sombre | tenue dans le code | 8 cas `@visual` : liste, atelier-rail-toit, production, documents, deux thèmes |
| Ses 8 images sont rangées | **non tenue** | `git ls-files frontend/e2e | grep calepinage-visuel.spec.js-snapshots` : 0 fichier |
| Elle échoue sur un écart de pixels, sur le runner | non jouable ici | ici : 2 rouges (« A snapshot doesn't exist … calepinage-liste-clair-chromium-linux.png »), 6 sautés (carte non servie) |

Pourquoi pas ici : la ligne interdit des images faites ailleurs que sur le runner, et cette pile n'a pas de carte (6 écrans sur 8 se sautent). À faire par toi : lancer `release-verify` (passe `--grep @visual`), relire l'artefact `visual-baselines`, committer les 8 images.

### ACAL384 : la base visuelle du module — case (c), même blocage

| Clause | Verdict | Preuve |
|---|---|---|
| Spec `@visual` du module, clair et sombre | tenue | la même spec qu'ACAL1426 |
| Saute avec une raison nommée là où la carte n'est pas servie | tenue | 6 cas sautés ici, carte non servie |
| Chaque écran a sa capture de référence | **non tenue** | aucune image versionnée |

### ACAL890 : la limite mesurée à trois tailles — case (a)

| Clause | Verdict | Preuve |
|---|---|---|
| `NB` paramétré à 2 000, 5 000 et 10 000 | tenue | `calepinage-perf.spec.js`, `TAILLES = [2000, 5000, 10000]` |
| `CAL_PERF_ECRIRE=1` écrit `calepinage-perf.limite.json`, daté, avec le commit | tenue | fichier sur `main` : date 2026-12-27, commit `bd0221b063`, banc décrit, `limite_modules: 5000` (« la plus grande taille sous 500 ms ») |
| Hors écriture, la spec échoue si une taille devient plus lente que sa trace | tenue, verte ici | cas « ACAL890: trois tailles … limite mesurée », 2,9 min : 256 ms (limite 560), 499 ms (limite 912), 488 ms (limite 1 152) |
| La sonde voit un ralentissement (mutant) | tenue | cas « ACAL890: la sonde de glissé voit un pointermove ralenti », vert |
| La limite n'est jamais tapée à la main | à relire par toi | le fichier porte `marge_pct: 100` et une note : la marge a été portée de 25 à 100 % par l'orchestrateur le 20/12. La mesure est écrite par la spec, la marge est un choix |

Je n'ai pas réécrit le fichier.

### ACAL1287 : `acal10.spec.js` et `acal.spec.js` — case (a) pour la disposition, le reste hors de la ligne ou non jouable

Jouées avec `E2E_ACCEPTATION=1` et `E2E_DJANGO_EXEC` pointé sur la pile, un worker lancé.

| Clause | Verdict | Preuve |
|---|---|---|
| `acal10` : la géométrie attendue est celle de la coque | tenue | « PA2.5-ACAL402-studio-1440 » vert ; « PA2.5-ACAL401-resume-vivant » vert (lit `#rp9-studio-inspecteur`) |
| L'enregistrement est cherché dans le bandeau | tenue dans le code, non isolée par un cas | `acal10.spec.js` lit `cal-enregistrer-calepinage` (lignes 194 et 199) ; 12 de ses 14 cas sont verts, je n'ai pas vérifié lesquels passent par l'enregistrement |
| `acal10.spec.js` passe | **non : 12 verts, 2 rouges** | ACAL418 : « retirer tout le pan est refusé », attendu « gardez au moins un panneau », reçu « 112 panneaux retirés — Ctrl + Z les rend. ». ACAL425 : « collage sous le seuil existant », attendu ≤ 0,111, reçu 7,72. Ce sont des attentes de contenu, hors de la ligne (« Hors périmètre : le contenu des étapes »). Je n'y ai pas touché : à trier, défaut du produit ou attente périmée |
| `acal.spec.js` passe | **non : 10 verts, 6 rouges** | 4 « NON JOUABLE : le serveur ne publie aucune clé carte » (P1.1-atelier, P1.1-devis-design, P3.1-cle, P5.5), dits par la spec elle-même. P6.3-devis : « Approbation » introuvable. P5.1+P6.2+P8.1 : attente d'un `PUT calepinage/parametres/` jamais venu. Causes des deux derniers non établies |

À faire par toi : rejouer les deux specs sur ta pile, qui a une clé de carte ; trier ACAL418 et ACAL425.
