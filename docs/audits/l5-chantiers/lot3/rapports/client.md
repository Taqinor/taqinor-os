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
