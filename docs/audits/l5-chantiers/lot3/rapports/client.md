# Chantiers L5, lot 3 — rapport du lot `client` (branche `lane/l5ch3-client`, 24/12/2026)

Contrats lus : `origin/lane/l5ch3-srv-terrain` 99f54bc4 (`chantier_suivi_client.json`, `chantier_confirmation_date_pose.json`, `intervention_photos_client.json`) ; `origin/lane/l5ch3-srv-fiche` 6026f672, b0c23c68, d99fd9bb. Suite du 24/12 : `srv-terrain` b6f87cae (`salutation_client`, `conseiller.telephone`), après fusion de `dev-l5-chantiers-lot3` (235074ce).
Contrôles finaux (lancés ici) : `npx vitest run src/features/installations/client src/features/installations/fiche src/pages/installations/InterventionPublicPages.test.jsx` → 9 fichiers, 108 tests passés, avec l'exemple de contrat de la branche ET avec celui de `srv-terrain` b6f87cae posé le temps du test ; `npx eslint` sur les fichiers du lot → sortie vide, code 0 ; `python scripts/check_ownership.py` → OK. `check_forme_code.py` : non concluant ici (clone superficiel) ; aucun fichier du lot n'approche 2 000 lignes. Aucun Docker, aucune pile : rien n'a été VU à l'écran.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| 2 — bloc « Votre intervention », nom d'un compte | fermé : bloc retiré, `technicien_nom` plus affiché quand le suivi est servi ; en route, minutes et distance dits par la carte du haut | b91a1c3e | 2 tests rouges avant, verts après |
| 5 — arrivée prévue dans le passé | fermé côté écran : la ligne « Arrivée prévue » est omise si le jour est passé ; la chronologie des étapes est servie par ACHT1519 (srv-terrain f09725f4), rien à faire à l'écran | afe7c8ae | test rouge avant, vert après (jour figé) |
| 1 — grand vide avant le pied | repris à la relecture 1 (voir plus bas) : le pied est de nouveau collé en bas de l'écran ; l'aperçu prend la hauteur de son contenu ; « Dernières nouvelles » et la ligne des garanties construites sur les clés servies, omises sinon | c6208f47, 2452704f, a6d6da08 | règle de la feuille + structure lues par test ; 6 tests nouvelles/garanties |
| ACHT1902 côté client | construit : « Confirmer cette date », « Proposer une autre date » (jour choisi, envoyé avec le jeton), état dit en mots simples, refus avec les mots du serveur ; aperçu interne : gestes montrés, inertes | 4985fbc5 | 8 tests neufs (non rejoués sur l'ancien code) |
| ACHT1903 affichage | construit : photos acceptées en vignettes de 44 px par leur lien à jeton, celles d'un même jour sur une ligne ; lien absent ou hors site = rien | a6d6da08 | 3 tests |
| 4 — pied, conseiller | fermé : prénom et numéro du conseiller lus (`conseiller.prenom`, `conseiller.telephone`, au contrat depuis b6f87cae) ; sans numéro ou sans conseiller, celui de la société. « votre conseillère » gardé en « suit votre dossier » (genre non servi) | ad6aa52a, dd9532a1 | test rouge avant, vert après ; clé absente testée |
| 3 — « Bonjour » sans nom | fermé : « Bonjour M. Bennani » par `salutation_client.appel` (au contrat depuis b6f87cae), à défaut le prénom ; clé absente ou nulle → « Bonjour » seul. Gardé : le contrat replie `appel` sur le nom seul, l'écran dit alors « Bonjour » (rejeu C12 : « Bonjour Tazi » sonnait faux) | dd9532a1 | test rouge avant, vert après ; clé absente testée |
| 6 — « Nous vous écrivons à chaque étape » | gardé (D-CHL5-24) | — | test existant |
| forme hors tableau | ligne d'un document : pictogramme 16 px, action en couleur de lien | 34019f86 | test |

Gardés, avec raison : « Ouvrir » au lieu de « Télécharger » (le lien servi ouvre une page de compte rendu, pas un fichier) ; « Reçu de l'acompte, 18 600 DH » de la maquette jamais affiché (page publique : aucun prix) ; lignes de document à 48 px (cible tactile) au lieu de 44.
Lecteurs trouvés : `suivi_client` → `InterventionSuiviPublicPage.jsx`, `ApercuClient.jsx` (même composant `SuiviClient`) ; `technicien_nom` reste lu par la page de repli SANS suivi (intervention hors chantier, test WIR264) et par des écrans internes d'autres lots ; `data-testid="suivi-eta"` et le bloc retiré n'ont aucun lecteur dans `frontend/e2e`.
Fichier partagé touché (ajout seul, fin de bloc) : `frontend/src/api/installationsApi.js` → `repondreDatePosePublique`.
Fixtures : les tests lisent l'exemple du contrat intégré (plus aucune copie) ; garde PACT159 `python3 -m unittest scripts.tests.test_check_choices_declares` → 33 tests, OK. Deux tests datés figent le jour.
À juger à l'écran (390 × 844) : hauteur du héros avec les deux gestes (maquette 217 px), retour à la ligne de « Proposer une autre date », place du pied sur une page courte (fond visible sous lui), carte « Nouvelles et documents » avec 3 vignettes, ligne des garanties sur deux lignes, formulaire du jour proposé (sélecteur de date du téléphone), message de refus sur fond sombre, aperçu de la fiche sans vide.
Au pli : la salutation et le conseiller du lead n'apparaissent que si `srv-fiche` ET `srv-terrain` sont pliés (sinon `salutation_client` est `null` et le conseiller est le créateur du devis, sans téléphone). À juger à l'écran aussi : la ligne « Bonjour M. … » et le pied avec un vrai prénom.

## Relecture 1 (verdict PROCHE sur 3d90cf6e44) — suites du 24/12
Lu : le message de l'orchestrateur et `preuve-1/TelClient-reel.png` ; `verdicts-1/TelClient.md` n'était pas encore poussé. Mesures ci-dessous : rendu STATIQUE local du composant à 390 × 844 (exemple du contrat, feuilles et polices du dépôt, sans serveur ni reste du CSS de l'application), pas la pile réelle : à rejuger à l'écran.

| Point | Sort | Mesure / preuve |
|---|---|---|
| Pied sous le contenu, vide dessous | corrigé : collé en bas, page courte ou longue | y 776 à 844 (maquette 776 à 844) |
| Date coupée « lundi / 28 décembre » | corrigé : la date passe entière à la 2e ligne | « lundi 28 décembre » et « mercredi 23 décembre » à y 108, une ligne |
| Bouton de 210 px | corrigé | 230 px, lien 78 px ; héros 217 px (maquette 217) |
| Durée non servie | calculée à l'écran du premier au dernier jour servis, compris ; tue si une date manque ou si un dimanche tombe au milieu | test |
| C2, onglet « TAQINOR — ERP Agentique » sur un lien refusé | corrigé : « Suivi de votre intervention » sur lien refusé, panne et chargement ; page valide : « Suivi de votre installation · <société> » | test |

Tests : `src/features/installations/client` 40 passés (3 neufs rouges avant, verts après) ; `fiche` + `InterventionPublicPages` 130 passés ; eslint code 0.
Reste hors de mes fichiers : `frontend/index.html` porte « TAQINOR — ERP Agentique » en titre statique, visible un instant avant que la page démarre, même sur un lien public ; `InterventionRapportPublicPage.jsx` ne pose aucun titre d'onglet (même défaut C2 sur le lien du compte rendu).
Côté SERVEUR (srv-terrain, non corrigé ici) : `duree_jours` non servie ; date de signature nulle ; `civilite` absente (« Bonjour Youssef ») ; garanties non servies ; visite technique absente des nouvelles ; conseiller servi « Responsable » sans téléphone (l'écran retombe sur la société) ; C1 : la réponse publique porte `technicien_nom` avec le nom de famille, que la page n'affiche plus quand le suivi est servi.

## Relecture 2 (verdict PROCHE sur 1c6d99e04c, `verdicts-2/TelClient.md`) — suites du 24/12
Preuve : l'application CONSTRUITE (`vite build`), fichiers servis au navigateur par interception, API = exemple du contrat, aucun serveur. Ce n'est pas la pile réelle : à rejuger à l'écran.

| Point | Sort | Preuve |
|---|---|---|
| T2-1 GRAVE, bandeau écrasé, page qui ne défile pas | corrigé. Cause : `#root` est une rangée flex bloquée à la hauteur de l'écran, elle étirait la page à cette hauteur ; le bandeau (`overflow: hidden`) était le seul bloc à pouvoir rétrécir. La page prend maintenant la hauteur de son contenu, aucun bloc ne rétrécit, le document défile, le pied reste collé en bas | `frontend/e2e/installations-suivi-client-tailles.spec.js`, 9 tailles de 320 × 568 à 430 × 932, 18 tests : ancien code 14 rouges sur le bandeau coupé, nouveau 18 verts, trois passages de suite (rien de coupé, chaque geste atteint au doigt, défilement réel à la molette ; à confirmer, confirmée, formulaire ouvert, en route) |
| T2-4 « 10 h. » seul | corrigé : « entre 9 h et 10 h » insécable | même spec + test unitaire |
| T2-5 bouton sur deux lignes à 360 px | corrigé, « votre installateur » aussi ; à 320 px le lien passe sous le bouton et la date reste entière | même spec, captures regardées à 320, 360, 390 |
| 390 × 844 | inchangé : bandeau 217, bouton 230, pied 776 à 844 | mesuré |
| T2-2 titre du HTML brut | NON FAIT, hors de mes fichiers : un seul `frontend/index.html` pour tout l'ERP. Faisable sans toucher la coque, dans `frontend/nginx.conf` (propriétaire deploy) : un `location ^~ /intervention/` qui sert `index.html` en remplaçant titre et description par `sub_filter`. Non essayé. Un téléphone où l'ERP est installé recevrait encore la page gardée par le service worker | — |
| E1 « Garanties et notices » | la ligne s'affiche dès que `garanties` est servie (test) ; sur la pile, la liste est VIDE : aucune durée saisie sur ces chantiers | — |
| E4 vide avant le pied, carte de 155 px | conséquence des données (ni garantie, ni photo, ni document servis), rien à corriger à l'écran | — |

Côté SERVEUR (non corrigé ici) : date de réception du matériel non servie (« reçu le … ») ; « Bonjour Coopérative » : une société est saluée par son prétendu prénom, il manque de quoi distinguer une société d'une personne ; civilité et conseiller non servis ; le lien créé par le bureau pointe vers le port du serveur (404) au lieu de l'écran.
À faire par l'orchestrateur : la nouvelle spec n'est PAS dans la liste explicite de `.github/workflows/ci.yml` (ligne « installations.spec.js installations-a11y.spec.js ») ; sans cet ajout elle ne tourne que dans la passe e2e complète de `release-verify.yml`. T2-6 (« 28 déc.. ») est un écran du lot fiche.

## ACHT1519, jugement à l'aveugle (tête efd8759f37) — suite du 24/12
`SuiviClient.jsx` lit maintenant `pose.a_venir` (chantier avant l'étape Pose) :
- à venir → « Votre pose est prévue … », inchangé ;
- passée et pas faite → « Votre pose était prévue mercredi 23 décembre » + « La nouvelle date est à fixer avec vous. », sans heure, sans équipe, sans bouton de confirmation. Texte voulu ainsi plutôt que « Nous vous confirmons la nouvelle date » : aucun envoi n'existe, D-CHL5-24 refuse cette sorte de promesse ;
- premier jour passé mais dernier jour prévu pas encore passé (pose de deux jours), ou équipe sur place → « était prévue », SANS annoncer une nouvelle date : la pose est peut-être en cours ;
- faite → la phrase de l'étape.
Prénom du chef absent, vide ou égal à un rôle → « Notre équipe s'occupe de votre pose. » (ou « Notre équipe arrive entre … »), jamais « L'équipe de » dans le vide.
Preuve : 5 tests de rendu neufs, dont 3 rouges avant (les 2 autres gardent un comportement déjà juste) ; client 47, fiche + pages publiques 134, spec des 9 tailles 18, tous verts ; eslint code 0. Seul lecteur : `SuiviClient` (page publique et aperçu de la fiche). À juger à l'écran : une pose passée sur la pile réelle.

## Relecture 3 (tête efd8759f37, verdict PROCHE) — suites du 24/12
**`verdicts-3/PageClient.md` n'est encore sur aucune branche lue** (`dev-l5-chantiers-lot3` relue juste avant ce commit) ni ses captures `preuve-3/PageClient-*` : seuls les points décrits dans le message de l'orchestrateur sont traités. **PC3-11 à PC3-15 (forme en px) et la reprise un par un des 11 points du tour 2 ATTENDENT ce fichier : NON FAITS.**

| Point | Sort |
|---|---|
| PC3-01 date passée au futur | corrigé avant (61978c8dd4), à rejuger |
| PC3-04 compte rendu sans mise en forme | corrigé. Les classes `ui-root page` ne portent aucun style hors de la coque. La page prend la forme de la page du client (carte, bouton PDF, vignettes), son onglet est neutre, une panne n'est plus dite « lien révoqué ». Même traitement pour « Chargement… » et pour l'intervention sans suivi. Fichier `InterventionRapportPublicPage.jsx`, absent de tous les briefs du lot 3, touché à la demande de l'orchestrateur |
| PC3-05 titre contre « Vous êtes ici » | corrigé. 68 est à « Signé » et 80 à « Matériel commandé », avec une pose datée : le titre parlait de la pose. Titre, compteur et marque viennent de la même étape ; la pose devient une ligne (« Votre pose est prévue lundi 28 décembre. »), la confirmation reste |
| PC3-06 ni date ni étape suivante | corrigé : « Étape suivante : … », date de l'étape si elle est servie, « Date de votre pose : à fixer avec vous. », « Toutes les étapes sont faites. » |
| PC3-07 « Bonjour Hôtel » | corrigé à l'écran par une LISTE DE MOTS (hôtel, usine, ferme, coopérative…) : « Bonjour, ». Limite : une société au nom hors liste passe encore. La vraie correction est au serveur : `Client.type_client` existe (particulier / entreprise) mais le contrat ne le sert pas |
| PC3-09 photo d'un jour futur | la date est tue, la photo reste ; idem pour une étape faite. L'origine de cette date est au serveur ou dans la semence, non cherchée |
| PC3-10 créneau passé | corrigé : le jour même, après l'heure de fin, « attendue ce matin », « cet après-midi » ou « aujourd'hui » (à 13 h pour un créneau du matin), sans heure. Heure du téléphone, jugée à l'ouverture de la page |
| PC3-08 | non touché, choix de l'orchestrateur |

Preuve : tests de rendu pour chaque point ; spec des tailles 21 verts sur l'application construite (18 du suivi, 3 du compte rendu à 320, 390 et 1280 px) ; quatre états regardés à 390 × 844. Pile réelle : non rejouée ici.

## Relecture 4 (tête ae2cef46ef, verdict PROCHE) — suites du 24/12
`verdicts-4/PageClient.md` lu (arrivé en fin de travail avec la dernière fusion de la branche du lot) et confronté point par point à ce qui suit.

### Clés que la route publique NE SERT PAS (`GET public/installations/intervention/<jeton>/`)
| Besoin | Clé manquante | Ce que l'écran fait en attendant |
|---|---|---|
| PC4-03, date de retour d'une pose interrompue | dans `suivi_client.pose`, la prochaine journée de pose (`prochaine_pose`). Elle est DÉJÀ calculée par `carte_chantier.pose_commencee`, `suivi_client()` ne la recopie pas | « Votre équipe revient dimanche 27 décembre. » si l'intervention DU LIEN tombe ce jour-là (au plus tard à `pose.date_fin`) ; sinon « Fin de la pose prévue … » |
| PC4-04, nommer le contrôle | à la racine, le type de l'intervention du lien (`type_intervention_display`) | « Passage prévu samedi 26 décembre. », sans dire « contrôle » |
| PC4-04, contrôle porté par une AUTRE intervention que celle du lien, et aperçu de la fiche | dans `suivi_client`, le prochain passage prévu (`{date, fenetre_debut, fenetre_fin, type}`) | rien n'est dit |
| PC3-04, marque et contact du compte rendu | sur `GET public/installations/intervention-rapport/<jeton>/`, `societe` `{nom, telephone}` | page sans marque ni contact |

`pose.jour` (PC4-02) et la date de pose (PC4-01) SONT servies.

### Sort des points
| Point | Sort |
|---|---|
| PC4-01 date de la pose | corrigé. Dès l'étape « Pose », l'étape et « La pose a commencé. » lisent `pose.date_debut`, jamais la date de l'étape. Cause au serveur : `pose_commencee` ne rend rien une fois le chantier sorti de « En cours », `etapes[].date` retombe alors sur l'horodatage du statut. Une étape antérieure datée APRÈS la pose (« Matériel commandé · 24 déc. » pour une pose du 16) a le même défaut : sa date est tue et sa nouvelle n'est plus montrée |
| PC4-02 jour en cours | corrigé : « Aujourd'hui, jour 2 sur 4. », « Pose commencée … », « Fin de la pose prévue … » |
| PC4-03 retour de l'équipe | PARTIEL, voir la clé manquante. « Pendant dix jours » (interruption comptée) n'est plus dit : pose commencée, seule la durée de `pose.jour.total` est lue |
| PC4-04 passage sans heure | corrigé pour l'intervention du lien : le jour seul ; rien si elle est passée, déjà commencée ou finie, ou si c'est le jour de la pose déjà dit. PARTIEL pour le mot « contrôle » |
| PC4-06 hors ligne | corrigé sur le suivi, le compte rendu et la réponse à la date : sans aucune réponse, « Vérifiez votre connexion internet, puis réessayez. » ; une vraie panne du serveur garde « Un souci de notre côté » |
| PC4-07 deux fonds à 1440 | corrigé, un seul fond, sans défilement horizontal ; l'aperçu de la fiche n'est pas touché |
| PC4-05, PC4-08 | non touchés (décision) |
| PC3-02 dates contradictoires | corrigé pour le début de pose ; le retour dépend de la clé ci-dessus |
| PC3-04 compte rendu | mise en forme faite ; marque et contact NON FAITS (clé manquante) |
| PC3-06 75, 76, 77 | étape suivante dite ; la visite du 26/12 l'est si le lien est le sien ; 76 n'a aucun lien |
| PC3-08 | non touché (décision) |
| PC3-09 photo datée du futur | corrigé au serveur (« jamais datée dans le futur ») et tue à l'écran |
| PC3-12 | « Matériel reçu le 15 déc. » dès que le serveur sert la réception. « Pose planifiée » sans date : non servie |
| PC3-13 | le point médian passe à la ligne avec sa date ; « compte rendu » écrit pareil partout. « Ouvrir » GARDÉ : le lien ouvre une page, il ne télécharge pas |
| PC3-14 | corrigé : carte confirmée 217 px (244 avant), lien de 48 px |

### Titre du HTML brut : NON APPLIQUÉ, correctif essayé, à poser par le propriétaire
`frontend/nginx.conf` et `frontend/index.html` appartiennent au lot deploy, hors de mon brief : non modifiés. Bloc à insérer dans `frontend/nginx.conf`, avant « Cache long sur les assets » :
```nginx
    # Liens envoyes au client (suivi, compte rendu) : l'apercu WhatsApp lit le HTML
    # brut. Meme index.html, titre et description du client, sans marque (D-CHL5-16).
    # `rewrite ... break` garde la requete ICI (try_files la rendrait a /index.html).
    # Un add_header dans ce bloc annule ceux du bloc server : ils sont repetes.
    location ~ ^/intervention(-rapport)?/ {
        rewrite ^ /index.html break;
        sub_filter_once on;
        sub_filter '<title>TAQINOR — ERP Agentique</title>' '<title>Votre installation solaire</title><meta property="og:title" content="Votre installation solaire" /><meta property="og:description" content="Les étapes, les dates et les documents de votre installation." />';
        sub_filter 'content="L’ERP solaire de Taqinor : devis, CRM, stock et facturation."' 'content="Les étapes, les dates et les documents de votre installation."';
        sub_filter '<div id="root"></div>' '<div id="root"><p role="status" style="margin:0;padding:24px 20px;font:500 14px system-ui,sans-serif">Chargement de votre page…</p></div>';
        add_header Cache-Control "no-cache";
        add_header X-Robots-Tag "noindex, nofollow";
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header X-Content-Type-Options "nosniff" always;
    }
```
Essayé hors du dépôt, avec un nginx local et l'application construite, au `curl` : `/intervention/…` et `/intervention-rapport/…` rendent « Votre installation solaire » et la description du client ; `/login` et `/interventions` gardent le titre de l'ERP ; en-têtes de cache et de sécurité présents. NON essayé : l'image `nginx:1.27-alpine` de production et l'aperçu réel dans WhatsApp. Si le titre de `index.html` change un jour, le remplacement ne mord plus : une garde est à ajouter avec le bloc. Une pile qui sert l'écran sans ce nginx (`vite`) garde l'ancien titre.

### Preuve
`src/features/installations`, `src/pages/installations`, `src/styles` : 85 fichiers, 1382 tests verts après la dernière fusion ; les 7 tests neufs du composant et le test de panne modifié rougissent sur l'ancien `SuiviClient.jsx` (8 rouges, 52 verts) ; spec des tailles 21 verts sur l'application construite ; six états mesurés à 390, 360 et 1440 (bas atteint à 360 × 640, aucun débordement horizontal), captures regardées ; eslint code 0 ; `check_ownership`, `check_test_determinism`, `check_api_shapes` code 0. Deux tests existants disaient « notre côté » sans réponse du serveur : changés avec PC4-06.
Pile réelle : non rejouée ici. Rouges trouvés sur la branche du lot, hors de mes fichiers, NON corrigés : `check_frontend_errors` (`ecrans/AujourdhuiChantiers.jsx`, `lienVersLeClient`, erreur avalée) et PACT159 (`router/moduleGating.js` ligne 96, `InterventionFieldExecution.tour3.test.jsx` ligne 182, `terrain/FinDeJournee.test.jsx` ligne 76).

## Relecture 5 (tête 5ff2fc0376, verdict PROCHE, aucun majeur) — suites du 24/12
`verdicts-5/PageClient.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` (relue juste avant ce commit) : traité d'après le message de l'orchestrateur.

### À router à « serveur terrain et client »
1. **PC5-02, PC5-04 et le reste de PC4-04 : une clé suffit**, dans `suivi_client` (donc aussi dans `chantiers/<id>/suivi-client/`, que lit l'aperçu) :
   `prochain_passage` = `{date, fenetre_debut, fenetre_fin, type}`, ou `null` sans passage prévu. Attendu : la prochaine intervention du CHANTIER, datée d'aujourd'hui ou plus tard, non annulée, ni commencée ni finie ; `type` = le code de `Intervention.Type` (`pose`, `controle`…). Ce nom est une PROPOSITION, absente du contrat `chantier_suivi_client.json` : l'écran la lit déjà et ne change rien tant qu'elle manque.
   Les deux réponses de Kasbah : je n'ai pas accès à la pile, je ne les ai pas lues. D'après le code, `suivi_client` ne dépend que du chantier ; ce qui change d'un lien à l'autre est la racine, `date_prevue` (celle de l'intervention du lien : le 27 pour l'un, le 28 pour l'autre).
2. **PC5-03, « L'équipe de Rev »** : au serveur, `suivi_client.py`. `_tire_de_l_identifiant` n'est appelée que par `_conseiller`. Le chef passe par `_equipe_montree` → `_prenom` → `nom_public`, qui ne refuse le début d'un identifiant que s'il est tout en minuscules. À mettre DANS `nom_public` : elle sert aussi `technicien_nom` et les prénoms du compte rendu.
3. **PC3-04** : `societe` `{nom, telephone}` sur `GET public/installations/intervention-rapport/<jeton>/`.
4. **PC3-15, double point** : pas un fichier d'écran. `confirmation_pose.py`, lignes 314 et 318 : la phrase ajoute un point après une date qui finit déjà par un point (« 26 déc. »).
5. PC5-01 : au serveur ; la page neutre d'un lien expiré n'a pas changé.

### Sort des points à l'écran
| Point | Sort |
|---|---|
| PC5-02 | la contradiction est levée : sans la clé, plus aucun lien ne dit « votre équipe revient » ; tous disent « Fin de la pose prévue lundi 28 décembre. », celui du 27 ajoute « Passage prévu dimanche 27 décembre. ». Le retour exact revient avec la clé |
| PC5-04 | l'aperçu EST déjà le même composant ; ce sont ses données qui n'ont pas la visite (elle vient de la racine du lien). Test : avec la clé, l'aperçu et les deux liens donnent mot pour mot la même carte. PARTIEL jusque-là |
| PC3-04 | l'écran montre marque, WhatsApp et Appeler dès que `societe` est servie ; rien avant. PARTIEL |
| PC5-05 | NON APPLIQUÉ. Le blanc et le titre « ERP » viennent du HTML servi AVANT que la page démarre : `frontend/index.html` et `frontend/nginx.conf`, propriétaire deploy, hors de mon brief. La page elle-même a déjà un titre neutre et « Chargement… ». Le bloc `nginx.conf` de la section « Titre du HTML brut » est complété : il écrit aussi « Chargement de votre page… » |
| PC4-05, PC4-08 | non touchés (attendent Reda) |

Essai du bloc complété, hors du dépôt (nginx local, application construite, JavaScript retenu) : aujourd'hui, titre « TAQINOR — ERP Agentique » et page vide ; avec le bloc, « Votre installation solaire » et « Chargement de votre page… », remplacés par la page dès qu'elle démarre ; `/login` ne change pas. Non essayé : l'image nginx de production.

### Preuve
`src/features/installations`, `src/pages/installations`, `src/styles` : 1412 tests verts ; spec des tailles 21 verts sur l'application construite ; eslint code 0 ; `check_ownership`, `check_test_determinism`, `check_frontend_errors`, `check_api_shapes` et PACT159 verts (les deux rouges du tour 4 ont disparu avec la fusion). Pile réelle : non rejouée ici.

## Relecture 6 (tête 3d3e6c5a89, verdict PROCHE, aucun majeur) — suites du 24/12
`verdicts-6/PageClient.md` lu à la dernière fusion et confronté : aucun point fermable à l'écran ne manque ci-dessous. Pile réelle non rejouée ici.

| Point | Sort |
|---|---|
| PC5-02 | FAIT, 96dcd4eeb5. L'écran lit `pose.prochain_jour`, la clé servie ; `prochain_passage` (nom que j'avais proposé au tour 5) n'est plus lue. Test : trois liens de Kasbah et l'aperçu donnent la même carte, « Votre équipe revient dimanche 27 décembre. » ; Atlas dit « jour 2 sur 4 » ET « revient vendredi 25 décembre ». Un lien daté dans la pose n'annonce plus de « passage » en plus |
| Garde des clés | FAITE, 96dcd4eeb5, dans `SuiviClient.test.jsx` : toute clé lue par la page doit exister dans l'exemple du contrat `chantier_suivi_client.json`. Essai : remettre `prochain_passage` la fait rougir en nommant la clé. `scripts/check_api_shapes.py` n'est pas à moi et reste inchangé |
| PC5-04 | PARTIEL, 96dcd4eeb5. Le retour de l'équipe est dans l'aperçu (72). La visite HORS pose (75, 77 : contrôle) n'y est toujours pas : elle n'est servie qu'à la racine du lien public, pas dans `suivi_client`. Il manque au serveur, dans `suivi_client`, la date de la prochaine intervention hors pose |
| PC6-01 | FAIT à l'écran, 7f995966d7. Date `null` ou absente : « Votre devis est signé » sans date, dans le titre, l'étape et les nouvelles. Aucune nouvelle datée : pas de bloc « Dernières nouvelles » ; une photo sans date le garde. Test avec `null`, clé absente et liste vide |
| PC6-02 | FAIT à l'écran par une liste de mots, 7f995966d7 : « Maison », « Immeuble », « Dar »… donnent « Bonjour, ». La règle est au SERVEUR : `entete_chantier.salutation_client` rend le prénom de la fiche client tel quel. Un mot hors liste passe encore. `Client.type_client` (particulier / entreprise) existe et peut écarter les entreprises, mais pas un lieu saisi comme prénom d'un particulier |
| PC3-04 | PAS FAIT côté serveur : `intervention_rapport_public_payload` (`selectors.py`) ne sert toujours pas `societe` `{nom, telephone}`. L'écran l'affiche dès qu'elle arrive (2bf78cb4e1, tour 5, avec test) |
| PC5-05 | PAS FAIT : le titre d'avant chargement est écrit dans `frontend/index.html` / `frontend/nginx.conf` (propriétaire deploy, hors de mon brief). Question posée à Reda deux fois, sans réponse. Bloc prêt et essayé plus haut. Le titre demandé, « … — TAQINOR », serait aussi celui d'un lien expiré, que D-CHL5-16 veut sans marque : le bloc prêt dit « Votre installation solaire » |
| PC4-05, PC4-08 | non touchés (attendent Reda) |

### Preuve
`npm run test:unit` complet : 1173 fichiers, 15782 tests verts, sur 7f995966d7 (avant la dernière fusion du lot) ; spec des tailles 21 verts sur l'application construite ; bas atteint et aucun débordement à 360 × 640 ; eslint code 0 ; `check_ownership`, `check_test_determinism`, `check_frontend_errors`, `check_api_shapes`, PACT159 verts. Tests neufs rouges sur l'ancien code (PC6-01, PC6-02) ou sous la mutation de clé (PC5-02).

## Relecture 7 (pile sur ff56ad77f1, verdict PROCHE, aucun majeur) — suites du 24/12
`verdicts-7/PageClient.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` : traité d'après le message de l'orchestrateur. Pile réelle non rejouée ici.

| Point | Sort |
|---|---|
| PC7-02 | FAIT, 7794613f96. Ma règle du tour 5 taisait la fin dès qu'un retour était dit. Kasbah : « Pose commencée… », « Votre équipe revient dimanche 27 décembre. », « Fin de la pose prévue lundi 28 décembre. » Retour le jour même de la fin : « …, dernier jour prévu de la pose. », la date n'est pas dite deux fois. Test rouge avant |
| PC5-04 | FAIT, cc47773239. Ce qui distingue 75 et 77 de 72 et 73 : leur visite est HORS pose (contrôle), elle n'est servie qu'à la racine du lien public, pas dans `suivi_client`. L'aperçu lit donc la liste des interventions du chantier (`GET installations/interventions/?installation=&date_from=`, route existante) et passe la prochaine, ni faite ni annulée ni commencée, au même composant que la page. Liste illisible : l'aperçu reste entier, sans la ligne. Test rouge avant : même texte que la page du lien. Limites : un compte à portée réduite ne voit que les visites que le serveur lui sert ; « en route » est dit sans les minutes ni la distance |
| PC7-01 | SERVEUR, rien à l'écran : la page dit `suivi_client.pose.date_debut`. Voir ci-dessous |
| PC3-04 | SERVEUR : `societe` manque toujours sur la route du compte rendu. L'écran l'affiche dès qu'elle arrive (2bf78cb4e1, avec test) |
| PC5-05 | PAS FAIT : `frontend/index.html` et `frontend/nginx.conf` sont au propriétaire deploy et hors de mon brief. Question posée à Reda, sans réponse. Bloc prêt et essayé (section « Titre du HTML brut ») |
| PC4-05, PC4-08 | non touchés (attendent Reda) |

### À router à « serveur terrain et client »
1. **PC7-01** — routes `GET public/installations/intervention/<jeton>/` et `GET installations/chantiers/<id>/suivi-client/`, clé `suivi_client.pose.date_debut` (et la date de l'étape « Pose »). Cause lue dans le code : `carte_chantier._premier_jour_de_pose` prend le premier jour de `selectors_lot.jours_de_pose_par_chantier`, qui rend des dates PRÉVUES (poses datées, plus `date_pose_prevue` du chantier). Une date prévue passée devient donc « commencée », même sans visite faite. Attendu : la première pose réellement commencée (`arrivee_site_le`, `date_realisee`, ou statut sur site / terminée / validée). La fiche et la carte lisent la même règle : elles changeront aussi. Ne pas modifier `jours_de_pose_par_chantier` elle-même, qui sert à « jour N sur M ». À décider avec : `pose.commencee` (vrai dès que `debut_pose` existe) quand aucune visite n'a commencé.
2. **PC3-04** — route `GET public/installations/intervention-rapport/<jeton>/`, clé `societe` `{nom, telephone}`, déjà construite par `suivi_client._societe`. Aucun logo n'est servi au client aujourd'hui, ni ici ni sur la page de suivi : pour l'image, il faudrait une clé de plus.

### Preuve
1539 tests verts (`src/features/installations`, `src/pages/installations`, `src/styles`) ; spec des tailles 21 verts sur l'application construite ; Kasbah avec les deux dates : carte 181 px à 360, bas atteint, aucun débordement ; eslint code 0 ; quatre gardes et PACT159 verts.
`node --test "src/**/*.test.mjs"` : 4758 verts, **1 ROUGE, hors de ce lot** : « APX2 : les tons de signaux réutilisent les tokens sémantiques » (`src/pages/crm/leads/views/LeadCardDensity.apx2.test.mjs:152`). Ce test lit toutes les feuilles chargées après celle de la carte lead ; la seule couleur en dur trouvée est dans `src/styles/chantiers/63-tous-les-chantiers.css`, ligne 266 (`.cte-squelette`), feuille de la vue « Tous les chantiers ». À remplacer par un jeton par la session de cette vue. `70-suivi-client.css` n'en a aucune. Non corrigé ici.

### Suite du pli (tête 16e4d4cd9a) : garde `check_liste_page1` rouge
FAIT. Née de PC5-04 : l'aperçu ne lisait que la première page des interventions. Il les lit toutes (`utils/fetchAllPages`) ; test : visite la plus proche placée en deuxième page. `pose.prochain_jour` ne suffit pas : cette clé ne porte que les jours de POSE, or 75 et 77 attendent un contrôle. Pour que l'aperçu et la page aient une seule source, il faudrait que le serveur ajoute à `suivi_client` la prochaine visite hors pose. Ce n'était pas la cause de l'oubli sur 75 et 77 : avant cc47773239, l'aperçu ne lisait aucune intervention.
`ApercuClient.jsx` est bien à ce lot. Cette garde manquait à ma liste de contrôles. Verts : la garde, 1613 tests vitest, `node --test` 4759 sans aucun rouge (le rouge APX2 a disparu avec la fusion).

## Relecture 8 (pile sur af9c55eb59, verdict PROCHE) — suites du 24/12
`verdicts-8/PageClient.md` n'est pas encore sur `origin/dev-l5-chantiers-lot3` : traité d'après le message de l'orchestrateur. Pile réelle non rejouée ici.

| Point | Sort |
|---|---|
| PC8-01, vérification de l'écran | UN DÉFAUT TROUVÉ ET CORRIGÉ, b82b92a5ff. L'écran ne calcule aucune date, mais il écrivait `pose.date_debut` sur l'étape « Pose » même quand le serveur la laissait sans date. Or sans début réel, `date_debut` n'est que la date prévue : la page aurait dit « Pose · 19 déc. ». Désormais : étape servie sans date = aucune date, sauf si la pose est servie commencée, ou si une étape d'avant est datée après ce jour (le serveur tait alors la date pour l'ordre). Test rouge avant |
| PC8-01, clé qui manque | Dans ce dernier cas, dès l'étape « Mise en service », l'écran ne peut pas distinguer un `date_debut` réel d'un prévu (`commencee` y est toujours faux). À servir : `suivi_client.pose.debut_reel` (date ou `null`), dans `suivi_client.suivi_client()` où la valeur `reel` existe déjà |
| PC5-05 | PAS FAIT, exige `index.html` ou `nginx.conf` : le titre « ERP » et le blanc viennent du HTML servi avant tout JavaScript, donc avant ma route. Une fois la page démarrée, titre neutre et « Chargement… » sont là. Entre les deux, le temps de charger le morceau de page, le repli est le squelette de l'ERP, dans `frontend/src/router/index.jsx` (lignes 526 et 528), hors de mon brief aussi. Bloc `nginx.conf` prêt et essayé (« Titre du HTML brut ») ; il dit « Votre installation solaire » |
| PC3-04 | PAS FAIT, SERVEUR : `societe` n'est toujours pas servie par `GET public/installations/intervention-rapport/<jeton>/`. À ajouter à `payload` dans `InterventionRapportPublicView.get` et à `_RapportInterventionPublic` : `societe` = `suivi_client._societe(interv.company)`. L'écran a déjà le même en-tête et le même pied que la page de suivi (2bf78cb4e1, avec test) |
| PC4-05, PC4-08 | non touchés (attendent Reda) |
| Garde `check_liste_page1` | fermée par 65aeda7865, rejouée verte après la fusion |

### Preuve
`node --test` : 4759 verts, 0 rouge ; spec des tailles 21 verts ; eslint, cinq gardes et PACT159 verts. Vitest (`features/installations`, `pages/installations`, `styles`) : 1657 verts, **1 ROUGE hors de ce lot** : `ecrans/MaterielChantiers.test.jsx:954` (« T7-2 : dossier réseau… », `toMatch` reçoit un objet au lieu d'une phrase). Fichier de la session « Matériel », identique sur `origin/dev-l5-chantiers-lot3` ; dernier changement c3167b752d. Non corrigé ici.
Après une seconde fusion du lot (35 commits) : la règle corrigée reste juste, le contrat dit toujours « sans lui : `date_debut` reste la date PRÉVUE, l'étape n'a pas de date ». Vitest 1662 verts et le même rouge « Matériel » ; `node --test` 4759 verts ; cinq gardes et PACT159 verts.

## PC5-05 — APPLIQUÉ le 25/12 dans `frontend/nginx.conf`, sur accord de Reda (ce2439c499)
Fichier du propriétaire deploy : touché ici sur la réponse directe de Reda. Remplace les « NON APPLIQUÉ » / « PAS FAIT » des sections précédentes.
- `/intervention/<jeton>` et `/intervention-rapport/<jeton>` : titre « Votre installation solaire », description du client, « Chargement de votre page… » dès le HTML brut. Les autres adresses ne changent pas.
- Par rapport au bloc écrit plus haut, trois en-têtes sont retirés : `X-Frame-Options` et `X-Content-Type-Options` (déjà posés par le nginx principal, ils seraient partis en double) et `X-Robots-Tag` (pas demandé).
- Garde : `scripts/tests/test_nginx_cache_control.py`, `FrontPagesClientTests`. Si un texte remplacé change dans `index.html`, nginx ne remplacerait plus rien sans le dire : le test rougit.
- Essai : le vrai fichier, chargé dans un nginx local (port et racine seuls changés) sur l'application construite ; navigateur avec JavaScript retenu puis libéré : bon titre et « Chargement… » avant, page complète après, aucun reste. Non essayé : l'image de production, l'aperçu WhatsApp.
- Reste : entre le démarrage de l'application et l'arrivée du morceau de page, le repli est le squelette de l'ERP (`frontend/src/router/index.jsx`, routes `/intervention/:token` et `/intervention-rapport/:token`). Non touché.
- L'image du frontend doit être reconstruite pour que la pile de relecture le montre.
- Contrôles après fusion du lot : vitest 1705 verts (le rouge « Matériel » a disparu), `node --test` 4763 verts, tests nginx et deploy verts, `check_ownership` et `check_liste_page1` verts.
