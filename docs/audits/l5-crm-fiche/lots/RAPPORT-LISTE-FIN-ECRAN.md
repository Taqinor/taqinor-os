# Rapport de la session écran — lot « finir la liste des leads »

> **Tour 4 (01/01/2027, après le rejeu sur l'ERP d'essai) — à lire en premier ; il corrige les tours d'avant là où ils
> diffèrent** (la pastille de lecture ne couvre plus rien).

## Tour 4 — les quatre points du rejeu, et la passe nocturne

Serveur refusionné : `b0df7c6097` (tête `bc2e84068e`), sans changement de `frontend/`. Corrections : `12152e17ef`,
`3c530239e4`, puis le commit de ce fichier.

| Point | Cause | Correction | Preuve |
|---|---|---|---|
| 1. La mention de lecture recouvre « Tout montrer » et « Relance » | posée par-dessus la vue (tour 3) | elle vit dans l'en-tête : au téléphone entre « Leads » et « ⋯ », au bureau à la place de la date (qui garde sa largeur). Sous 1 340 px de fenêtre elle est coupée par « … » | `leads-density.spec.js` « lecture en cours » : 1440 et 390, liste et par étape, page 2 retenue. Ancien écran : 4 rouges (« Relance », « Signé », « Suivi par »…) ; nouveau : 4 verts |
| 1 bis. La liste bouge à la fin de la lecture (relevé au passage, par étape) | les têtes de colonne gagnaient 22 px (nombre, « N en retard ») ; la rangée des vues passait sur deux lignes une image, soit 48 px | la ligne est gardée pendant la lecture ; la mesure de la rangée s'applique avant l'affichage | même spec : hauteur du premier lead relevée à chaque image, une seule valeur |
| 2. « Fiches masquées » sans nombre avec `?view=…` | `leads/compteurs` est bien lu. Mais une adresse n'allume pas « À traiter » (L5F-164) : il faut alors perdues + opposées + archivées, et le serveur ne dit pas combien de fiches sont à la fois perdues ET opposées ; le nombre n'était pas écrit | liste lue en entier : l'écran compte lui-même les actives masquées (chacune une fois) et ajoute les archivées du serveur | `LeadsPage.vueATraiter.test.jsx`, un cas par entrée (normale, `?view=kanban`, `?view=liste`) |
| 3. « Dernier contact » : « Jamais » devient « — » | la fiche relue seule ne porte pas `dernier_contact_le` | la ligne garde sa valeur, avancée si le journal de la fiche relue porte un contact réel plus récent (sinon « Jamais » resterait après un appel abouti noté depuis la liste) | `crmSliceEditionPendantFetch.test.js`, 4 cas |
| 4. Fiche : « Dernier échange » pour un appel non joint | toute note ou tout appel comptait | règle du score : « Dernier échange » s'il y a un contact réel ce jour-là, sinon « Dernière activité ». WhatsApp compte aussi | `IdentityRail.test.jsx`, 2 cas de plus |
| 5. `leads-density.spec.js:204` : 319 px pour 318 (passe nocturne `53083881230`) | « Tout montrer » faisait 32 px dans un pied de 28 : 4 px perdus dès qu'une fiche est masquée | bouton à 28 px au bureau ; seuil inchangé | 319 puis 315 px avec une fiche archivée ; test de feuille rouge puis vert |

À savoir :
- **Point 2, le nombre annoncé n'est pas le même selon l'entrée.** Par `?view=…`, Froid et Signé sont visibles : ils ne sont
  pas « masqués », le nombre est donc plus petit que les 943 de l'ouverture normale. Et il ne s'écrit qu'une fois la liste
  lue ; pour l'avoir dès la première page, il faudrait un compteur de plus côté serveur.
- « 3 mis à jour » reste après « Annuler » : lu dans le code, pas rejoué. Le bandeau ne part qu'au bout de 8 s et
  « Annuler » ne l'efface pas (`useActionsMasse.js`, `offrirAnnulation`). Non corrigé, comme demandé.
- Restent ouverts : 3 cartes entières au lieu de 4 à 1366 par étape ; 11 lignes au lieu de 12 à 1366 en liste.

Contrôles, sur le code de cette poussée :

| Commande | Résultat |
|---|---|
| `npx vitest run src/pages/crm src/features/crm` | 178 fichiers, 3 364 passés |
| `node --test "src/**/*.test.mjs"` | 4 586 passés, 0 échec |
| `npx eslint src e2e` ; `npm run build` | rien ; OK |
| Playwright `leads-density leads-board leads.spec ux-bulk-edit-undo` (chromium) | 31 passés, 1 sauté |
| Playwright `mobile.spec` (projet mobile, Chromium) | 14 passés. WebKit n'est pas installé ici : non joué |
| `scripts/ci_guards.py stage-names` (202 gardes) | 3 rouges : l'empreinte du CODEMAP (refaite dans cette poussée) ; `test_nightly_qa_scripts` (`pwsh` absent d'ici) ; `test_ci_guards`, 2 cas (script non touché, vert dans la CI de `bc2e84068e`) |

### Passe nocturne `53083881230` (tête `8f7bf9c210`) : e2e-full rouge, 39 échecs

Comparée à la passe de `main` `52947400843`. Verts ici et rouges sur `main` : MB6 (mobile et mobile-safari), la carte
tactile (téléphone et tablette), E6, LB34.
- De ce lot : `leads-density:204`, corrigé ci-dessus.
- Rouges ici et pas sur `main` : `leads.spec:238`, parametres, parcours-budget, procure-to-pay, receivables,
  reliability, les six cas de rtl-layout, suivi-agricole, suivi-commercial. Ils sont groupés à partir de la 71e minute ;
  ceux dont le message a été lu sont des 401 (rtl-layout, suivi-commercial) ou des pages sans leur contenu. Cela ressemble
  à une session perdue en cours de passe ; **cause non prouvée**. `leads.spec:238` passe ici. À rejouer.
- `monkey` parametres et portail : rouges ici et pas sur `main`, cause non lue (sur `main`, c'étaient taches et ventes).
- Les autres étaient déjà rouges sur `main`.

### Images de référence : TOUJOURS À FAIRE

Les quatre anciennes sont retirées (`leads-kanban-light`, `leads-kanban-dark`, `apx-leads-board-light`,
`apx-leads-board-dark`, suffixe `-chromium-linux.png`) ; tant que les nouvelles manquent, ces quatre comparaisons restent
rouges la nuit. Le téléchargement de l'artefact est refusé ici (hôte `productionresultssa2.blob.core.windows.net` hors de
la liste autorisée), et les images de la passe `53083881230` sont périmées par ce tour (en-têtes, pied). Marche à suivre,
depuis un poste qui télécharge : relancer `release-verify.yml` sur la tête finale, prendre l'artefact `visual-baselines`,
relire puis commiter ces quatre fichiers seuls dans `frontend/e2e/visual.spec.js-snapshots/`.

> **Tour 3 (01/01/2027, après la CI de `c2ce4eab0c`) — à lire en premier ; il corrige le tour 2 là où ils diffèrent**
> (L5F-311 n'est plus « une lecture à part », la garde `check_forme_code` n'est plus rouge).

## Tour 3 — les trois rouges de la CI et la dernière refusion serveur

Tête avant ce fichier : `90d6dc983c`. Branche serveur refusionnée jusqu'à `fa1463e528`.

| Rouge de la CI | Cause | Correction | Preuve |
|---|---|---|---|
| `check_liste_page1` : `avancerLesRetards` lit la page 1 | la lecture à part du tour 2 | `5a4dbcce66` : `avancerLesRetards` retiré ; sous « la plus urgente d'abord », c'est la lecture COMPLÈTE (`fetchAllPages`) qui envoie `ordering=urgence` ; rien de plus sous un autre tri. À la fin (et en cas d'échec ou d'annulation) le magasin est remis dans l'ordre par défaut du serveur (`apps/crm/views.py:217`, `['-date_creation', 'id']`) : l'ordre final affiché ne change pas. `liste_page1_allow.txt` non touché | `LeadsPage.parcours.test.jsx:1047` (paramètre envoyé), `:1065` (autre tri : rien) ; `crmSliceEditionPendantFetch.test.js:743` (même ordre final, même nombre d'appels), `:755`, `:762`. Rouge « 4 failed | 1 passed », vert « 5 passed ». Garde : « OK — 82 site(s) historique(s) gelé(s) » |
| `check_test_determinism` : `waitForTimeout(3000)` dans `leads-density.spec.js` | attente minutée écrite au tour 2 | `expect.poll` : le nombre de cartes ne bouge plus entre deux relevés | garde : « no sleeps / unfrozen live-clock assertions found » ; spec 18 verts |
| `mobile.spec.js:421` MB6 (mobile-safari) : un coin de la ligne tombe sur la case d'une autre | **La liste saute.** La mention « Lecture des leads en cours : la liste se complète… » était dans le flux (19,5 px + 8 de marge) : quand elle disparaît à la fin de la lecture, la liste remonte de 28 px, entre la mesure de la ligne et le contrôle de ses coins. Défaut du produit, déjà présent sur `main` (MB6 était rouge dans la passe nocturne) ; ni la zone de 44 px de la case ni les fiches masquées n'y sont pour rien | commit « MB6 — la mention … ne pousse plus la liste » : la mention est posée par-dessus le coin haut droit de la vue, hors du flux, sans prendre les frappes. La spec n'est pas touchée | mesure (Chromium en iPhone 13, pages 2 et suivantes ralenties de 4 s) : première ligne à 308 px pendant la lecture puis 280 AVANT ; 280 puis 280 APRÈS. Test de feuille `LeadsBoardFeuilleStyle.test.mjs` (dernier test) |

Ce que ces corrections changent à l'écran, à connaître :
- Pendant la lecture, la pastille « Lecture des leads en cours… » couvre le coin haut droit de la vue : au téléphone, le
  titre du premier groupe et « Tout montrer » (les frappes passent au travers) ; au bureau, la fin de l'en-tête du tableau.
- L5F-311 : ajout de la lane, à valider — sous ce tri, si une écriture pendant la lecture fait arriver deux fois le même
  lead (une fiche a changé de page), la liste est relue une fois dans l'ordre par défaut (une lecture complète de plus,
  dans ce seul cas). Pendant la lecture, un lead créé à cet instant peut s'afficher mal placé jusqu'à la fin. Une vue
  enregistrée qui change le tri après le départ de la lecture garde l'ordre demandé au départ. Durée d'ouverture non
  mesurée avant / après.
- L5F-308 en masse (`90d6dc983c`) : l'écran affiche sous la raison la phrase par champ servie (`erreurs.parc_raison`),
  sinon le motif de chaque fiche. Test `LeadsPage.gestes.test.jsx` « phrase par champ servie (200) », rouge
  « 1 failed | 2 passed », vert « 3 passed ».

Contrôles lus sur `90d6dc983c` :

| Commande | Résultat |
|---|---|
| `npx vitest run src/pages/crm src/features/crm` | 178 fichiers, 3 355 verts sur 3 355 |
| `node --test "src/**/*.test.mjs"` | 4 586 tests, 4 585 verts, 0 rouge |
| `npx eslint` (fichiers touchés), `npm run build` | rien ; vert |
| `check_liste_page1`, `check_test_determinism`, `check_forme_code`, `check_test_placement`, `check_frontend_query_params` (1 064), `check_routes_appelees` (199), `codemap_fingerprint --check` | tous OK |
| `check_api_shapes --write` | aucun changement de plus |
| Playwright chromium, pile locale remise à neuf sur le serveur fusionné : `leads-density` (18), `leads.spec`, `leads-board`, `ux-bulk-edit-undo`, `ux-saved-views` | « 28 passed (2.3m) » |
| Playwright `mobile` (Chromium en iPhone) : `mobile.spec.js` | trois passages : « 1 failed, 13 passed », puis « 14 passed » deux fois. L'échec isolé : `mobile.spec.js:371` « MB6: key flows … », vert seul ensuite ; je n'ai pas gardé son message |

**Projet `mobile-safari` : non joué** (WebKit n'est pas installé sur ce poste). La cause de MB6 est mesurée sur Chromium
en iPhone 13, pas sur WebKit.

Images de référence : la passe `53078513726` a tourné sur `c2ce4eab0c` ; l'écran a rechangé (pastille de lecture) :
à relancer sur cette tête, ce que je fais après la poussée.

---

> **Mise à jour du 01/01/2027 (tour 2, après la revue et l'essai sur données réelles).** Cette section fait foi ; là
> où le texte plus bas la contredit (L5F-311 « non câblé », tests de 2027 « à corriger ailleurs », repli « sans
> nombre » quand perdus et opposés se recoupent), c'est elle qui est à jour.

## Tour 2 — ce qui a changé depuis `29f97a42c3`

Tête avant ce fichier : `679fc018c0` + le commit du contrat d'API. Branche serveur refusionnée jusqu'à `4b7bbb0335`
(« prêt pour refusion »).

### ROUGE CONNU, pas du code d'écran — à corriger par la session serveur

`python scripts/check_forme_code.py` échoue sur la branche fusionnée :
« [FONCTION_MUR] backend/django_core/apps/crm/fiche_bulk.py::apply_bulk_action : fonction de 240 lignes logiques
(> 100) : +7 — extraire, ne pas grossir » (commit serveur `0f049685bb`, L5F-308). Je ne touche pas `backend/`.
Je n'ai pas pu l'écrire à l'orchestrateur (envoi entre sessions refusé) : c'est ici qu'il le lira.

### Contrôles lus sur `679fc018c0`

| Commande | Résultat |
|---|---|
| `npx vitest run src/pages/crm src/features/crm` | 178 fichiers, 3 352 verts sur 3 352 |
| `npx vitest run` (tout `frontend/`, sur `dc9926f309`) | 1 233 fichiers, 19 846 verts : aucun autre test cassé par 2027 |
| `node --test "src/**/*.test.mjs"` | 4 585 tests, 4 584 verts, 0 rouge |
| `npx eslint` sur les fichiers touchés, `npm run build` | rien ; vert |
| `check_test_placement`, `check_frontend_query_params` (1 064), `check_routes_appelees` (199), `codemap_fingerprint --check` | OK |
| `check_forme_code` | **ÉCHEC, code serveur (ci-dessus)** |
| `check_openapi_schema --write` (sur `ae736367fc`) | aucun changement ; non relancé après la dernière refusion serveur |

### Specs Playwright rejouées (pile locale : vrai Django de la branche fusionnée, base `seed_demo` remise à neuf)

| Spec | Projet | Tête | Sortie |
|---|---|---|---|
| `leads-density.spec.js` | chromium | `679fc018c0` | « 18 passed (1.2m) » |
| `leads.spec.js`, `leads-board.spec.js`, `ux-bulk-edit-undo.spec.js`, `ux-saved-views.spec.js` | chromium | fusion de la lane J (`0999dd693d`, `b270aef79e`), avant `679fc018c0` qui ne touche que la case et la sonde | 29 lancés avec `leads-density` : « 26 passed », 2 rouges, tous deux dans `leads-density` (case à cocher, corrigés ensuite) ; E6, E7, LB34, LWZ, NTUX37, NTUX36 verts |
| `mobile.spec.js` | mobile | même tête | « 14 passed (57.0s) » |

`visual.spec.js` non rejoué. `e2e/acceptation/*` non rejoués.

### Points de la revue (premier message)

| Point | Fait | Preuve | Reste |
|---|---|---|---|
| 1. « N fiches masquées » sans nombre (L5F-299/165/256) | `a0307cdc80` : le nombre est `fiches_masquees`, une seule lecture ; repli « perdu et opposé » et son test retirés | `LeadsPage.vueATraiter.test.jsx:330`, `:365`, `:376`, `:387` ; rouge « 2 failed », vert « 62 passed ». Vu sur pile locale : « 1 fiche masquée : Signé » | Sans nombre seulement si la route échoue, si la clé manque, ou pour les filtres que la route ne connaît pas (q, ville, priorité, tag, relance, préférence de contact, score, touche, tentatives, lien d'équipe, plusieurs responsables, perdus ou archivés « seuls ») : l'écran compte alors lui-même, une fois la liste lue en entier. Pas vu sur les 1 579 leads. |
| 2. Phrase d'ouverture | `a3394bb606` : les vues ne sont plus montées avant la première page | `LeadsPage.etats.test.jsx:194` | — |
| 3. L5F-311 `?ordering=urgence` | `aaf624a09d`, `d1bbe1209b` : une lecture À PART de la page 1 en ordre d'urgence, affichée d'avance ; la lecture complète garde l'ordre par défaut et remplace tout à la fin | `LeadsPage.parcours.test.jsx:1039`, `:1050` (paramètre lu, retards visibles avant la fin, même ordre affiché), `:1068` (autre tri : rien d'envoyé) | Une requête de plus à l'ouverture. « Réessayer » après une panne ne la redemande pas. Pas vu sur données réelles. |
| 4. L5F-308 refus sous le champ | `217c5ad1d7`, `e555a8a4fc` : fiche, masse, liste et « Par étape » ; texte du serveur tel quel, `aria-invalid` / `aria-describedby` | `LeadsPage.gestes.test.jsx:82`, `:918`, `:939` ; `LeadWorkspace.onAction.test.jsx:77` | Écrit contre la forme lue à `5bd7272599` (409 `{parc_raison: [...], detail}`) ; la forme « masse » du commit serveur `0f049685bb`, arrivé après, n'a pas été relue contre l'écran. Un refus partiel en masse reste dans le bandeau de bilan. |
| 5. L5F-302 texte du 409 | `194d4fefe4` : « La fiche a changé depuis son ouverture. Rechargez-la avant d'enregistrer. » | `LeadWorkspace.test.jsx:62`, `LeadWorkspace.onAction.test.jsx:107` | L'écran n'envoie pas `lock_version` (L5F-280) : ce 409 ne peut pas se produire aujourd'hui. `api/axios.js` affiche encore son propre message, et `LeadWorkspace.jsx` (~888) garde « Modifié par … » : hors de mes fichiers ou cherché par des specs, laissés. |
| 6. L5F-162 jeton | `68988d76da` : `#f5a623` (repli jamais servi) retiré, 4 tailles par jeton | `LeadsBoardFeuilleStyle.test.mjs:178` | Restent écrits : le 700 d'un rond, 400/600, les replis dans `var()`. **L'étoile des Clients n'est PAS rendue** : `SavedViewsBar.jsx:44` exige `onMove`, que `ClientList.jsx:455-459` ne passe pas (déjà ainsi sur `main`). Mon commit `adb8350877` n'a rendu que la règle de couleur. |
| 7a. L5F-171 à 1366×768 | `af0350c2a1` (marges basses), `f83bbd1d67` (pied sur une ligne) | `LeadsBoardFeuilleStyle.test.mjs` (deux derniers tests) ; mesure : 12 lignes entières à 1366×768, 15 à 1440×900 (avec titre de groupe), phrase longue comprise | La ligne perdue sur données réelles venait du pied : avec cinq raisons « Tout montrer » passait à la ligne (pied 56 px au lieu de 32). Prix : à 1366 la phrase se coupe (« … Ne plus con… ») et se lit en entier au survol. **14 lignes à 1440×900 non reproduit** (15 ici). |
| 7b. L5F-178 hauteur des cartes | `971e61e836` : 2 px repris (bordure comprise dans le retrait) | `LeadCardFeuilleStyle.test.mjs` « carte au repos » | Tableau par rang ci-dessous : la hauteur de la maquette n'est pas atteinte sans couper du texte. |
| 8. L5F-173 au bureau | `a8cb7b4857` | `leads-density.spec.js:653` (1440×900 et 1366×768) ; barre y 140-184, tableau 204-854 | Pas de défaut ; test prouvé rouge par mutation. |

L5F-178, carte à 1440×900, rang par rang :

| Rang | Maquette | Écran | Écart | Ce qu'il porte |
|---|---|---|---|---|
| bords haut + bas | 24 | 24 | 0 | |
| nom, 1 ligne / 2 lignes | 24 / 42 | 24 / 42 | 0 | le nom ; carte de 186 px de large contre 266 : il passe plus souvent sur 2 lignes |
| ville | 19 | 19 | 0 | ville |
| pied simple | 41 | 41 | 0 | action, responsable |
| pied « Aujourd'hui · Relance commerciale » | 41 | 52,5 | +11,5 | date et libellé sur 2 lignes |
| pied « Renseigner la facture » | 41 | 56 | +15 | bouton sur 2 lignes |

Cause : six colonnes pleines à l'écran, quatre colonnes et deux bandes étroites dans la maquette (L5F-175, hors du lot).
Hauteurs mesurées : 126 / 137,5 / 141 à 1440 ; 118 / 129,5 / 133 à 1366. Avec un nom court : 108 et 100, comme la maquette.

### Points de l'essai sur données réelles (second message)

| Point | Fait | Preuve | Reste |
|---|---|---|---|
| 1. BLOQUANT L5F-310, cartes montées sans geste | `0999dd693d`. Cause : `23-kanban.css:22` `align-items: flex-start` restait actif au téléphone ; la colonne était aussi haute que ses cartes et ne défilait pas, la sentinelle était donc toujours « visible ». Colonne bornée, paquet monté seulement au défilement jusqu'à la fin, plus d'observateur, dédoublonnage par identifiant | `KanbanView.test.jsx:828` (≤ 20 sans geste), `:842` (jamais plus de cartes que de leads), `:850` (un seul paquet au défilement) ; `LeadCardFeuilleStyle.test.mjs:83`. Rouge : 150 au lieu de 20, 8 au lieu de 6, 60 au lieu de 20 | **1 886 cartes pour 1 579 leads : non reproduit ni expliqué.** La vue ne met pas un lead dans deux colonnes ; seul chemin trouvé : un même identifiant reçu deux fois (le magasin `crmSlice.js` ne dédoublonne pas à la lecture) ; la vue le neutralise maintenant. À recompter sur les vraies données. |
| 2. L5F-181 case de 34 × 44 | `b270aef79e`, `679fc018c0` : zone de 44 × 44 depuis le bord de la carte, nom décalé de 10 px | `LeadCardFeuilleStyle.test.mjs:143` ; `leads-density.spec.js` « 0 cible sous 44 px, vue kanban » vert au téléphone et à la tablette | La sonde de la spec essaie deux centres de plus (± 8 px) ; le seuil de 44 px est inchangé. Un nom long passe plus tôt sur deux lignes. |
| 3. Ligne manquante | voir 7a | | |
| 4. L5F-311 | voir point 3 de la revue | | |
| 5a. « 3 devis » noir sur noir en sombre | existait sur `main` | `04-badge-devis-contextrail.css:7-10` : `--cat-navy` jamais redéfini en sombre ; aucun diff de la branche | non corrigé (hors lot) |
| 5b. Étoile des Clients | existait sur `main` | voir point 6 | non corrigé |
| 5c. Détail du score ≠ total | existait sur `main` | `scoring.py:486-495` `score_reasons` omet `_behaviour_score`, compté au total (`:449`) | non corrigé (serveur). Lecture du code seulement. |

### Tests cassés par le passage à 2027

Corrigés ici (`dc9926f309`, tests seulement, horloge figée) : quatre tests de trois fichiers. C'était aussi la cause du
`frontend-full` rouge de la passe « Release verify » `53060235879` (lancée sur `e728924c12`, avant la correction).

### Images de référence

Toujours retirées. La passe `53060235879` a tourné sur un écran qui a rechangé depuis : ses images sont périmées.
**À relancer sur la tête finale** (même commande, plus bas « Suite des images ») ; je la relance après cette poussée.

---

Branche `l5-crm-fiche/liste-fin`, partie de `origin/main` (47fd109476). Écrit le 01/01/2027 (UTC).
Tête au moment d'écrire : `e728924c12` (ce fichier vient par-dessus). La PR taqinor/taqinor-os#1817 a été ouverte par l'orchestrateur ; je n'en ouvre pas d'autre et ne demande pas la fusion automatique.

## En bref

- Les 15 points de « Session écran » sont poussés, sauf ce qui est nommé dans « Pas fait » et « Pas vérifié ».
- Quatre mesures de densité de la maquette ne sont pas atteintes (L5F-167, 171, 178, 179) : rien n'a été retiré,
  aucun seuil du produit n'a été changé ; l'orchestrateur amende ces tâches (décision 5 du 31/12).
- Les quatre images de référence périmées sont retirées dans un commit à part (`e728924c12`) ; la passe
  « Release verify » `53060235879` tourne sur la branche pour les refaire. **Tant que les nouvelles images ne sont
  pas commitées, le contrôle visuel de cette branche est rouge.** Voir « Images de référence ».
- **Deux tests rouges hors du lot, rouges aussi sur `main` depuis le 01/01/2027** : voir « Rouge qui n'est pas du lot ».

- **Des clauses « Fini quand » n'ont pas de test** : elles sont marquées « PAS TROUVÉ » dans « Preuve par clause »,
  sans être maquillées (surtout L5F-162 tailles et graisses, L5F-164 « Tri » au pied, L5F-163 « Autres listes »,
  L5F-167 et L5F-171 détails d'aspect, L5F-299 compteurs des vues, L5F-165, L5F-256).

## Contrôles lancés sur la tête `9b6433c46f` (résultats lus)

| Commande | Résultat |
|---|---|
| `npx vitest run src/pages/crm src/features/crm` | 178 fichiers ; 3 334 verts, **2 rouges hors du lot** (ci-dessous). Le 31/12 à 23 h 50 UTC, même code d'écran : 3 336 verts sur 3 336. |
| `node --test "src/**/*.test.mjs"` | 4 579 tests, 4 578 verts, 0 rouge (le dernier : sauté ou à faire, non regardé) |
| `npx eslint` sur les fichiers touchés | rien |
| `npm run build` | vert |
| `python scripts/check_test_placement.py --base origin/main` | OK |
| `python scripts/check_forme_code.py` | OK |
| `python scripts/check_routes_appelees.py` | OK, 199 routes |
| `git diff origin/main --check` | rien |
| Playwright `chromium` : `leads-board`, `leads`, `ux-bulk-edit-undo`, `leads-density`, `ux-saved-views` | 25 verts (pile d'essai locale servant le serveur de la branche, tête `099f864129`) |
| Playwright `mobile` : `mobile.spec.js` | 12 verts (même pile) |

La pile d'essai locale est un vrai Django de la branche avec Postgres, des données `seed_demo` inventées ; jamais la
production. Les tests du serveur (Django) ne sont pas lancés par cette session : la CI de la PR les lancera.

## Rouge qui n'est pas du lot

`src/features/crm/relances/RelanceEtapeRow.cockpit_controle.test.jsx`, deux tests (« Reportée 2× » et « l'échéance
d'origine se lit à l'heure de Casablanca ») : ils attendent « Prévue à l'origine le 03/09 » et reçoivent
« … le 03/09/2026 ». La date d'essai est en 2026 et l'écran ajoute l'année quand elle n'est pas l'année en cours : le
test est devenu rouge au passage à 2027, sur `main` comme ici (fichier identique à `main`, dossier `relances` interdit
à ce lot). **À corriger ailleurs avant la PR, sinon le contrôle `frontend` de toute PR sera rouge.**

## Point 15 — les tests rouges de la passe nocturne

Avant (rejoué sur `main` 47fd109476, pile locale) puis après (branche) :

| Test | Avant | Cause | Après |
|---|---|---|---|
| `leads.spec.js` E6 | rouge, `helpers.js:262` appelé de `leads.spec.js:84` : contraste 3,55 pour 4,5 sur le rond à initiales du fil | défaut du produit | vert ; `7a7e4eb9be` (une paire de couleurs par thème) |
| `leads-board.spec.js` LB34 | vert chez moi sur base propre ; rouge dès que des doublons existent : `label-content-name-mismatch` sur « ⋯ » | défaut du produit | vert ; `1e2a1dc9c0` (le nombre affiché entre dans le nom du bouton) |
| `leads-density` « au moins 3 cartes par étape » 1440×900 | « Expected <= 318, Received 355 » | défaut du produit (chrome trop haut) | vert, 315 ; `bc55db0434`, `fd61bcabc5` |
| `leads-density` carte tactile 390×844 et 1024×768 | « Expected <= 112, Received 138 » et « 160 » | attente périmée : 112 n'avait pas de source, une cible de 44 px ne tient pas dans cette carte | vert, 150 et 172 pour un plafond de 188 = 160 − 16 + 44, source écrite dans la spec (`leads-density.spec.js:81-90`) |
| `visual.spec.js` `leads-kanban` clair/sombre, `apx-leads-board` light/dark | 38 360, 44 378, 36 821, 42 380 pixels d'écart | écran changé exprès | images retirées, à refaire par la CI |

Une mesure de `leads-density` était instable (320 au lieu de 315) tant que la mention « Lecture des leads en cours »
restait à l'écran : la mesure attend maintenant sa disparition (`5a88825edb`). Aucun seuil touché par ce commit.

## Images de référence

Non refaites ici : des images faites sur ce poste (autre Chromium, base sans les migrations de données) ne doivent pas
servir. Procédure suivie :

1. Commit à part `e728924c12` : `git rm` des quatre images `{leads-kanban-light, leads-kanban-dark,
   apx-leads-board-light, apx-leads-board-dark}-chromium-linux.png` de `frontend/e2e/visual.spec.js-snapshots/`
   (la passe n'écrase jamais une image qui existe et diffère — ENF12).
2. Passe « Release verify » lancée sur la branche (`53060235879`) : son étape visuelle échoue comme prévu et dépose
   les captures dans l'artefact `visual-baselines`.
3. Relire les quatre images, ne commiter qu'elles.

L'état des étapes 2 et 3 est dit à la fin de ce fichier (« Suite des images »).

## Décisions de l'orchestrateur appliquées (message du 31/12)

1. L5F-310 : 20 cartes puis les suivantes montées toutes seules, sans bouton — gardé.
2. L5F-304 : plafond 188 avec sa source ; plancher « 4 cartes au doigt » retiré, mesure notée (2 cartes).
3. L5F-274 : test renommé « recul confirmé, ou sortie de « Signé » : pas d'« Annuler » » (`3f375f707e`).
4. L5F-312 : trois calculs laissés sur la date du poste, **non changés** : `features/crm/CallLogPopover.jsx:53`,
   `SigneDialog.jsx:86`, `views/ForecastView.jsx:83`.
5. Densité : rien retiré, aucun seuil du produit changé. Dans `leads-density.spec.js`, le seul seuil de ces tâches est
   le chrome de « Par étape », déjà « maquette + 53 » ; le commentaire demandé y est (`9b6433c46f`). La liste ne passe
   pas sous le bouton flottant.
6. Gardes de la branche serveur : `check_routes_appelees` vert depuis le câblage de `leads/compteurs`
   (`65dad153b9`) ; ligne du cahier pour `check_raisons_froid.py` et son test dans `FILE-SERVEUR-FAIT.md` (`a368172416`).
7. Tri « Dernier contact » fait dans le navigateur sur `dernier_contact_le` (`6f19df8160`).
8. **L5F-311, `?ordering=urgence` : NON câblé à l'écran.** La lecture de la liste alimente un magasin partagé avec le
   cockpit et le tableau de bord, qui suppose « le plus récent d'abord » (insertion d'un nouveau lead, départage des
   égalités dans les tris) : changer l'ordre servi peut changer l'ordre final affiché. Plus d'une demi-heure pour le
   prouver sans risque ; laissé, comme convenu.
9. Branche serveur refusionnée jusqu'à `f94e9f797b`. Son rapport était encore « version 1, provisoire » à 00 h 05 UTC
   le 01/01 ; état final dit dans « Suite des images ».

## Densité — mesures (pile d'essai, à côté de la maquette mesurée par script)

La maquette n'a pas l'en-tête de l'ERP (53 px), gardé par la décision du 28/12.

| Mesure | Maquette | Maquette + 53 | Avant | Maintenant |
|---|---|---|---|---|
| Par étape 1440×900, haut de la première carte | 213 | 266 | 283 | 267 |
| Par étape 1366×768, haut de la première carte | 205 | 258 | 275 | 259 |
| Liste 1440×900, haut de la première ligne | 222 | 275 | 276 | 276 |
| Liste 1366×768, haut de la première ligne | 214 | 267 | 268 | 268 |
| Liste 1440×900, lignes entières | 16 | — | 14 | 15 |
| Liste 1366×768, lignes entières | 13 | — | 10 | 11 |
| Par étape 1440×900, cartes entières par colonne | 5 | — | non relevé | 4 |
| Téléphone 390×844, leads entiers | 8 | — | 5 | 5 |

Non atteint, sans rien retirer : L5F-167 « 225 px » (267, soit maquette + 53 + 1) ; L5F-171 16 et 13 lignes (15 et
11) ; L5F-178 cinq cartes entières (4) ; L5F-179 huit leads (5 : l'en-tête 53 px, la barre du bas 56 px et la réserve
du bouton flottant 78 px prennent 187 px ; question du bouton flottant posée à Reda par l'orchestrateur).

## Repris des brouillons

De `liste-fin-brouillon` : `696e50c7` et `8eb4667a` (L5F-274), tests rejoués ; `1649ecc5` (L5F-307) comme point de
départ, fini et corrigé. Non repris : `a550e650`. `liste-fin`, `liste-finitions`, `liste-finitions-2` : rien d'utile.

## Choix à connaître (faits, mais qui changent quelque chose de visible)

- **Colonne « Dernier contact »** : montrée d'emblée aux comptes neufs. Un compte qui a déjà ouvert la liste garde
  ses colonnes enregistrées, donc la colonne y reste cachée tant qu'il ne la coche pas. À décider : forcer une fois ?
- Après une modification d'une ligne, « Dernier contact » montre « — » jusqu'à la relecture de la liste : la route
  d'un seul lead ne sert pas la clé (voulu côté serveur).
- **« N fiches masquées »** : le nombre servi s'affiche pour « À traiter » et sans filtre inconnu du serveur. Avec un
  filtre que la route ne connaît pas, si la route échoue, ou quand perdus et opposés se recoupent, l'écran écrit
  « Fiches masquées » sans nombre plutôt qu'un nombre faux.
- LB34 : le nom du bouton « ⋯ » devient « Autres actions de la liste — groupes de doublons détectés : N », ce qui
  revient sur le choix de nom du 28/12 (`40ced8d6d3`).
- E6 : le rond à initiales du fil d'un lead n'a plus une couleur par personne (une paire lisible par thème).
- L5F-309 : le montant sans libellé disparaît du panneau de filtres au téléphone (la maquette n'en montre pas).
- L5F-307 : au téléphone, une liste vide offre « Importer ».
- L5F-173 : aucun recouvrement trouvé ; un test de garde est ajouté (vérifié rouge quand on casse la règle).

## Pas fait

- L5F-311 à l'écran (décision 8 ci-dessus).
- Les nouvelles images de référence, tant que la passe n'a pas fini.

## Pas vérifié

- Rien n'a été vu sur l'ERP d'essai de l'orchestrateur ; ma pile est construite sans les migrations de données, avec
  Chromium 1243.
- `visual.spec.js` n'a pas été rejoué sur la branche ; webkit et Safari mobile non plus.
- `e2e/acceptation/{adrg9,acnc2,adrg2}.spec.js`, dont une expression a suivi le nouveau nom du bouton « ⋯ » : non rejoués.
- Le défilement réel au doigt de L5F-310 avec 60 fiches et plus par colonne.
- `mobile.spec.js:421` (MB6), rouge dans la passe nocturne : vert ici, mais il ne passe plus par « Par étape » au
  téléphone depuis L5F-307.
- Un test de feuille a échoué une fois (1 sur 4 577) sous charge, vert aux rejeux ; nom non relevé.

## Preuve par clause

Relevé fait par un agent en lecture seule, sans lancer de test ; « rouge avant » n'y est pas revérifié.

Chemins : sans préfixe = `frontend/src/pages/crm/leads/` ; `F/` = `frontend/src/features/crm/` ; `S/` = `frontend/src/styles/` ; `E/` = `frontend/e2e/`.
Raccourcis : Parcours, Gestes, Etats, ATraiter = `LeadsPage.<nom>.test.jsx` (ATraiter = vueATraiter) ; ListView = `views/ListView.rendu.test.jsx`.

## Écarts à dire dans le rapport
- Cibles non atteintes (mesures reprises telles quelles) : L5F-167, 171, 178, 179.
- L5F-162 : des tailles et une graisse hors règle restent écrites (23-kanban.css : 13px, 700 ; 24-liste.css : 12px deux fois, 13px). Vu par recherche de texte, sans juger si c'est un rond.
- L5F-312 : trois calculs suivent encore la date de l'appareil (F/CallLogPopover.jsx:53, F/SigneDialog.jsx:86, views/ForecastView.jsx:83, selon le rapport de lot).

## L5F-307
| Clause | Preuve | Commit |
|---|---|---|
| Un test fige la vue d'ouverture par taille | Parcours:603 (téléphone Liste, bureau Par étape) ; :620 (adresse, session, vue enregistrée passent devant) | b5b3475c71, b86ae4db05 |
| La décision est écrite « ici » (dans le cahier) | PAS TROUVÉ : TACHES.md:1097 dit encore « à trancher » ; la décision n'est notée que dans un commentaire (Parcours:596) | — |

## L5F-306
| Clause | Preuve | Commit |
|---|---|---|
| Après déplacement en masse, « Annuler » remet l'étape d'avant | Gestes:487 ; refus :505 ; autres cas :522, :533 | 483b5b518c |
| Le Froid suit L5F-274 ; Signé confirme avant | Gestes:487 (Froid) ; :515 (Signé) | 483b5b518c |

## L5F-274
| Clause | Preuve | Commit |
|---|---|---|
| Test rouge avant, vert après | Rouge avant : non vérifié | 79f4ece798, 3f375f707e |
| L'annulation remet l'étape et le motif d'avant | Gestes:886, :896, :905 ; F/workspace/useLeadDraft.changeStage.test.jsx:706, :713, :727 ; views/ListView.confirmMaison.test.jsx:182, :197 | idem |
| Sans relire la liste | Gestes:886 | idem |
| Quitter « Signé » : confirmation avant, pas d'annulation après | Gestes:919, :924 ; changeStage:735 | idem |

## L5F-305
| Clause | Preuve | Commit |
|---|---|---|
| Bouton visible et cliquable, test de rendu | F/CallLogPopover.test.jsx:390 (panneau borné, pied fixe) ; :397 (règles de style) | 49188e64bd |
| À 1440×900 et 1366×768, sans défilement caché, avec capture | À voir à l'écran 1440×900 et 1366×768 (captures citées au rapport de lot, non ouvertes par moi) | idem |

## L5F-309
| Clause | Preuve | Commit |
|---|---|---|
| Le chiffre porte son libellé ou disparaît | Etats:202 (plus aucun montant dans le panneau) | 1a779dd0a3 |
| Capture à 390×844 | À voir à l'écran 390×844 | idem |

## L5F-310
| Clause | Preuve | Commit |
|---|---|---|
| Le téléphone monte un nombre borné de cartes par colonne | views/KanbanView.test.jsx:825 (20 puis 20) ; :847 (souris inchangée) | 1698479e88 |
| Limite | :801 : un navigateur sans détection de défilement monte tout | idem |

## L5F-312 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| La règle de bascule est écrite « ici » avec fichier et ligne | PAS TROUVÉ dans TACHES.md | — |
| Un test la fige à l'heure du Maroc | F/stages.test.mjs:744 ; views/groupesUrgence.test.mjs:105, :118 | 9e344f749d |
| Le cadre vide porte un mot ou un squelette | Etats:291 (squelette) | idem |

## L5F-162
| Clause | Preuve | Commit |
|---|---|---|
| Chaque valeur comparée au fichier commun | S/lead/jetons-crm.test.mjs:47 | adb8350877 |
| Posées sur une classe du CRM, rien sur :root | jetons-crm.test.mjs:35, :41 | idem |
| Aucun autre écran ne bouge | Étoile des Clients seule : LeadsBoardFeuilleStyle.test.mjs:127 ; le reste à voir à l'écran | idem |
| Tailles 12 à 24 px, graisses 400 et 600 (700 dans les ronds) | PAS DE TEST TROUVÉ (voir écarts en tête) | — |
| Aucune couleur ni ombre écrite sur place dans les 4 feuilles | Ombres : LeadsBoardFeuilleStyle:136, :157. Couleurs : PAS DE TEST TROUVÉ pour les feuilles entières (seulement des blocs) | adb8350877 |
| La session « suivi » est prévenue | Message, pas de test : non vérifié | — |

## L5F-164
| Clause | Preuve | Commit |
|---|---|---|
| Compte neuf : « À traiter », la plus urgente d'abord | Parcours:115 ; views/groupesUrgence.test.mjs:217 ; ListView:124 | 6f19df8160 |
| Sans Froid, archivés ni Signé | groupesUrgence.test.mjs:68 | idem |
| Menu « Tri » avec les cinq choix | F/stages.test.mjs:595 ; Parcours:139 | idem |
| Menu au pied de la liste | PAS DE TEST TROUVÉ : à voir à l'écran 1440×900 | — |
| Anciens tris (ancien, priorité, score) gardés, dit dans la PR | stages.test.mjs:595 (toujours proposés) ; PR non vérifiée | 6f19df8160 |
| Un tri enregistré n'est pas écrasé | Parcours:121 à :137 | idem |
| Les deux tests de l'ancien défaut changent, nommés | Non vérifié | — |

## L5F-298 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| La date ou « Jamais » | ListView:242 | ff44d2ff9f |
| Colonne visible par défaut, choix enregistrés intacts | ListView:225, :231 | idem |

## L5F-299 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| « N fiches masquées » affiche un nombre servi | ATraiter:357 ; cas voisins :365, :376, :389, :401 | 65dad153b9 |
| Rouge avant | Non vérifié | — |
| Compteurs de vues selon la route (corps de tâche) | PAS DE TEST TROUVÉ | — |

## L5F-165
| Clause | Preuve | Commit |
|---|---|---|
| N = total moins les leads de la vue | ATraiter:357 ; groupesUrgence.test.mjs:231, :250 | 65dad153b9 |
| En tableau, par étape et à 390 px | Par étape : ATraiter:357. Téléphone : Etats:179 (sans nombre s'il n'est pas exact), :193. Nombre en tableau : PAS DE TEST TROUVÉ | idem |
| Ne cite que ce qui est vraiment masqué | ATraiter:314 à :323, :376 | idem |
| 1 clic montre tout, 1 clic revient | Parcours:153 | idem |
| Contrôle E | À voir à l'écran | — |

## L5F-256
| Clause | Preuve | Commit |
|---|---|---|
| Une seule carte par groupe, une seule ombre | PAS DE TEST TROUVÉ : à voir à l'écran 390×844 | — |
| Titre « En retard · N » avec fiches masquées et « Tout montrer » | Etats:179 | 65dad153b9 |
| Tous les leads atteints en défilant | ListView:355 (200 puis le reste au clic, pas propre au téléphone) ; à voir 390×844 | — |
| Contrôle E | À voir à l'écran | — |

## L5F-163
| Clause | Preuve | Commit |
|---|---|---|
| Chaque vue a son nombre exact, gardé quand une autre est active | groupesUrgence.test.mjs:181, :194 | ed80400a44 |
| La somme des quatre = « À traiter » | groupesUrgence.test.mjs:169 | idem |
| Les vues enregistrées d'avant sont toutes là | Appliquer, ouvrir, enregistrer : Parcours:296, :314, :325. Aucun test avec plusieurs vues anciennes listées toutes ensemble | idem |
| « Rappels », « Chauds », « Touche due », « ≥ 7 tentatives » ont une place | QuickFilterChips.mry16.test.jsx:20 à :76 ; Parcours:943 (Chauds). « Dite dans la PR » : non vérifié | idem |
| Contenu de « Autres listes » (corps de tâche) | Liste écrite dans vuesLeads.js:11 ; test des entrées du menu : PAS DE TEST TROUVÉ | idem |
| Contrôle E | À voir à l'écran | — |

## L5F-173
| Clause | Preuve | Commit |
|---|---|---|
| La barre ne recouvre aucune ligne | E/leads-density.spec.js:601 (390×844 et 1024×768 tactile ; au bureau : à voir) | ee179621a6 |
| Toutes les actions actuelles y sont | Téléphone : Gestes:643 (liste complète). Bureau : Gestes:103 en partie, pas d'inventaire complet | idem |
| Échap désélectionne | Gestes:125 ; leads-density.spec.js:601 | idem |

## L5F-151
| Clause | Preuve | Commit |
|---|---|---|
| Un test pur par règle | views/carteLead.test.js:15, :23, :30, :39, :49, :55, :66, :74 | 23a36db040 |
| Aucun texte de carte changé | Le commit ne touche que ce fichier de test (`git show --stat`) | idem |
| Contrôle R | Relecture, pas un test | — |

## L5F-181
| Clause | Preuve | Commit |
|---|---|---|
| 390 et 1024 px tactile : 0 cible quotidienne sous 44 px, comptée dans la page | E/leads-density.spec.js:580 (Liste et Par étape, deux tailles), :601 (barre) | deea861e5f |

## L5F-167 (aucun commit de la branche ne le livre ; 9b6433c46f ajoute un commentaire)
| Clause | Preuve | Commit |
|---|---|---|
| Première ligne ou carte à 225 px au plus | NON ATTEINT : 267 px (1440×900) et 259 (1366×768) ; maquette + 53 = 266 et 258 | avant ce lot |
| Texte d'aide non coupé | À voir à l'écran 1440×900 et 1366×768 | — |
| Vue active marquée | FilterBar.rendu.test.jsx:182 | avant ce lot |
| « Liste », « Par étape », « Autres vues » (corps de tâche) | FilterBar.rendu.test.jsx:182, :194, :206 | avant ce lot |
| « Colonnes » absent en vue par étape | PAS DE TEST TROUVÉ | — |
| Bascule en 0,75 s au plus | PAS DE TEST TROUVÉ | — |

## L5F-171 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| 16 lignes entières à 1440×900, 13 à 1366×768 | NON ATTEINT : 15 et 11 ; leads-density.spec.js:272 n'exige que 12, en affichage serré | avant ce lot |
| Ni bande alternée ni ombre par ligne | PAS DE TEST TROUVÉ : à voir à l'écran | — |
| Survol en 120 ms, rien ne bouge | PAS DE TEST TROUVÉ (règle écrite S/lead/24-liste.css:228) | — |
| Case, nom, boutons d'au moins 24×24 px | PAS DE TEST TROUVÉ à la souris ; au doigt, 44 px : leads-density.spec.js:580 | — |
| Contrôle E | À voir à l'écran | — |

## L5F-178 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| Aucun bouton de suite au doigt | views/KanbanView.test.jsx:825, :801 | avant ce lot |
| N = nombre de la colonne moins les cartes montrées | KanbanView.test.jsx:772, :847 | avant ce lot |
| En tête de colonne, le vrai total | KanbanView.test.jsx:825 | avant ce lot |
| Les retards d'abord | KanbanView.test.jsx:792 | avant ce lot |
| Cinq cartes entières à 1440×900 | NON ATTEINT : 4 (maquette 5) | — |

## L5F-179 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| 8 leads entiers à 390×844 | NON ATTEINT : 5 (maquette 8) | — |
| Lignes d'environ 75 px | À voir à l'écran 390×844 (73 px au rapport de lot) | — |
| Les deux boutons en 44×44 px | leads-density.spec.js:580 | avant ce lot |
| Toucher la ligne ouvre la fiche | ListView:800 (ligne, au clavier) ; ListView:967 (nom, au téléphone) ; toucher la ligne au téléphone : à voir 390×844 | avant ce lot |
| Contrôle E | À voir à l'écran | — |

## L5F-303
| Clause | Preuve | Commit |
|---|---|---|
| Test d'en-tête « Par étape » avec plafond 318 | E/leads-density.spec.js:204, assertion :233 ; mesure 315 px | bc55db0434, fd61bcabc5 |
| Capture à 1440 à côté de la maquette | À voir à l'écran 1440×900 | — |
| Sans toucher au cadre commun (components/layout) | Pas un test ; non contrôlé ici | — |

## L5F-304
| Clause | Preuve | Commit |
|---|---|---|
| Test vert avec un seuil | leads-density.spec.js:538, assertion :556 (tolérance de 4 px, donc 192 au plus) ; mesures 150 (390×844) et 172 (1024×768) pour 188 | bc55db0434 |
| Source du seuil citée dans la spec | leads-density.spec.js:82 à :92 (160 − 16 + 44) | idem |

## Suite des images

- Workflow : « Release verify (full suite) », `.github/workflows/release-verify.yml`, lancé sur la branche par
  `gh api -X POST repos/taqinor/taqinor-os/actions/workflows/release-verify.yml/dispatches -f ref=l5-crm-fiche/liste-fin`
  (ou le bouton « Run workflow » en choisissant la branche). Passe en cours : `53060235879`, lancée le 01/01/2027 à
  00 h 10 UTC sur `e728924c12`. **Inutile de la relancer.**
- À sa fin : artefact `visual-baselines` → relire les quatre images → les commiter seules dans
  `frontend/e2e/visual.spec.js-snapshots/`. Je le fais à la fin de la passe (rappel posé) ; pas encore fait à
  l'heure de ce fichier.
- Branche serveur : fusionnée jusqu'à `f94e9f797b` ; aucun commit de plus à 00 h 25 UTC, son rapport encore « provisoire ».
