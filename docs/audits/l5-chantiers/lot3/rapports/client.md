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
