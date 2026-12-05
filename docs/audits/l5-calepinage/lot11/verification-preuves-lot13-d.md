# Vérification « lot13-d » — preuves P29 (relecteur neuf, pile de revue, code 2a28c75b2)

Vérifieur adverse, lecture seule. Sources relues : la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P29.md`,
les scripts et JSON de `C:/dev/taqinor-pile-revue/tmp/preuves/P29/` (d, c, g, h, n, j, j2, q, t3, u, w, y, s) et les
captures citées (ouvertes une à une : d_res1, d_res2, n_incomplet, j_abort, j2_retry, t3_light, t3_dark, q_documents,
q_pertes, y_after, y_reload, s_atelier, w_res6, u_save). Lignes de tâche lues par `grep "ACALxxxx " docs/plans/PLAN_AUDIT_*.md`.
Code lu par `git show 2a28c75b2:<fichier>` et `git show HEAD:<fichier>` ; `2a28c75b2` est un ancêtre de HEAD (vérifié).

## Constats bloquants trouvés en relisant les preuves

1. **ACAL987 : les 43 onglets n'ont pas été ouverts.** `q.mjs` ouvre `/calepinage/339?onglet=<cle>` en mode Guidé, sans `mode=expert`,
   et ne vérifie jamais `aria-selected` ni `cal-onglet-panneau`. La capture `q_pertes.png` montre l'étape Résultats guidée et la
   feuille « Avancé », pas le panneau de l'onglet Pertes. La spec livrée le dit d'ailleurs
   (`frontend/e2e/calepinage-parcours.spec.js` l. 50-51 à 2a28c75b2 : « en guidé, la coque monte l'écran de l'étape, sans onglets »).
   Le « zéro 4xx/5xx » de la trace porte donc sur 43 rechargements de l'écran guidé, pas sur 43 onglets.
2. **ACAL1905 (b) : la trace dit le contraire de sa propre capture.** La trace écrit « aucun message « n'a pas répondu » »,
   mais `u_save.png` montre « Le serveur n'a pas répondu : vérifiez votre connexion puis réessayez. ». De plus, `u.mjs` modifie
   le corps du POST (`p.pop()`, un panneau retiré) : le serveur enregistre un document différent de celui de l'écran. Par
   construction (`ToitureDesign.jsx` l. 848-850 : `empreinteSansVue(relu) === empreinteSansVue(layout)`), l'écran ne doit alors
   PAS dire « Enregistré ». Le montage ne peut donc rien prouver pour la clause (b). `u.mjs` ne cherche d'ailleurs jamais le
   texte « n'a pas répondu ».

## ACAL1987 — PAS COCHABLE

| clause | preuve | jugement |
|---|---|---|
| Pose neuve complète enregistrée ⇒ UN job en file | `c.mjs` : POST `layout/` **par l'API** (`lib2.mjs::save`) ⇒ `job_id:238`, `en_cours:true` (c.json) | vue à l'API seulement : le geste d'enregistrement n'a pas été fait à l'écran |
| Ré-enregistrer sans changement ⇒ aucun job | c.json `same:[200,true]`, `job_id:null` (API) | API seulement. À 2a28c75b2 le bouton « Enregistrer le calepinage » est visible (t3_light.png), donc le geste à l'écran était possible |
| Pose incomplète ⇒ aucun job, et l'écran dit ce qui manque | API : panels=[] ⇒ `manquants:[plans…]`, `job_id:null` ; écran : `n_incomplet.png` « Il manque une chose pour que la simulation parte seule : … » | prouvée (le manque se lit à l'écran) |
| L'écran dit « Simulation en cours… » puis le résultat, sans clic | `d.mjs` : même page, sans rechargement ; `d_res1.png` « Simulation en cours… » puis `d_res2.png` « Simulation à jour · 04:43 » et la production simulée | prouvée |
| « Simuler » reste pour relancer | « Relancer la simulation » visible en Guidé et en Expert (n.json `btnG`/`btnE`, n_incomplet.png). Ce libellé vient de la décision D-ACAL-146 (`suiviSimulation.js` l. 130-132) | prouvée (le libellé est fixé par une décision) |
| Preuve en direct PA2.4 « enregistrer une pose neuve sur la pile : Résultats passe seule… » | l'enregistrement a été fait par l'API, puis l'écran a été ouvert | **manque l'enregistrement fait à l'écran** |

Geste à rejouer : sur une copie simulée, dans l'atelier, ouvrir l'étape Panneaux, retirer un panneau, cliquer « Enregistrer le calepinage », puis ouvrir
Résultats sans autre clic. Capturer « Simulation en cours… », puis le résultat sur la même page. Ensuite, toujours à l'écran, cliquer
« Enregistrer » sans rien changer, si le bouton est visible (à HEAD, D-ACAL-180 le masque tant que rien n'a changé ; ce geste n'existe
alors plus et la preuve par l'API suffit), puis lire Résultats : « Simulation à jour », aucun « Simulation en cours… ».

## ACAL2033 — PAS COCHABLE

| clause | preuve | jugement |
|---|---|---|
| Un job déjà EN COURS ne compte pas comme « en attente » | g.json k=1 : 239 running ⇒ nouveau job 240 | prouvée par l'API (c'est le geste demandé : lire la file) |
| 10 enregistrements différents en rafale ⇒ UN job en file | g.json k=2..11 : `job_id` du marqueur reste 241, statut `queued` | partielle : seul le job du marqueur est lu. La clause de persistance (« nombre de `BackgroundJob` en file, relu en base, vaut 1 ») n'a pas été lue en base |
| Le job simule le dernier état | h.json : 241 « done », `hash_entree` b6a51d8c identique au dernier document, `simulation_perimee:false` | prouvée par l'API |
| Preuve en direct : « lire … l'étape Résultats (« Simulation en cours… » puis le résultat du dernier état) » | aucune capture (la trace écrit « (JSON) ») | **non faite** |

Geste à rejouer : pendant qu'un job tourne, enregistrer trois poses différentes de suite. Compter en base les `BackgroundJob` de nature simulation au statut
« queued » pour ce calepinage (attendu : 1). Ouvrir Résultats et capturer « Simulation en cours… », puis le résultat, dont la pose
(nombre de panneaux de l'en-tête) est celle du dernier enregistrement.

## ACAL1353 — COCHABLE

- Chunk `roof-tool-*.js` avorté par le navigateur (`page.route(...).abort()`, j2.json `blocked:["roof-tool-Dtm_1ICJ.js",…]`), à 390 × 844 : vu.
- Repli 2D et « Réessayer » à la place de la page d'erreur générique : `j_abort.png` (contour 2D, « Les panneaux n'ont pas pu s'afficher. Réessayer »). Vu.
- « Réessayer » recharge la page : `partiesClient.jsx` l. 70-76 (`window.location.reload()`) à 2a28c75b2 ; au clic, la 3D s'affiche (`j2_retry.png`, j2.json `canvas:1`). Vu.
- Chunk présent ⇒ comportement inchangé : la 3D après le réessai le montre. Vu.
- Réserve hors verdict : un second « Réessayer » (« La vue 3D n'a pas pu démarrer ») reste dans le DOM. Il est invisible sur la capture et son clic expire (j.json `clickErr` Timeout 30000ms). Voir les remarques optionnelles.

## ACAL1814 — PAS COCHABLE (un seul geste manque)

- WebKit iPhone 13, « Boussole » sans capteur, puis saisie manuelle, 160, « Terminer le relevé » sans précision : l'enregistrement passe (y.json `msg` « Relevé enregistré. … »). Vu.
- Écrit sur le pan, pas en `azimut_boussole_deg` : requêtes de l'écran (y.json `posts`) : `layout/section/` `facingAzimuthDeg:160, facingAzimuthSource:"saisie"` ; `releve/` `azimut_boussole_deg:null`. Vu.
- Relue « Sud-sud-est · saisie à la main » : visible sur `y_after.png` (avant rechargement). **Après rechargement**, la capture `y_reload.png` s'arrête à « Pente du toit / Toit plat » : la ligne n'est pas à l'écran. Elle n'est lue que dans le texte du DOM (y.json `reload`).
- Une mesure de capteur garde sa précision exigée : hors champ à l'écran (« la boussole réelle » est hors périmètre). Le test `ReleveVisite.test.jsx` l. 223-225 la porte (`releve-erreur-precision`).

Geste à rejouer : après le rechargement, faire défiler la feuille jusqu'à « Le toit regarde vers » et capturer « Sud-sud-est · saisie à la main ». C'est la capture s06-e rejouée que demande la Preuve en direct.

## ACAL1976 — COCHABLE (la réserve est levée par le code)

- Toast d'erreur à l'ouverture (« La connexion a expiré. Vérifiez votre connexion et réessayez. »), 1440 × 900, clair et sombre : t3.json et `t3_light.png` / `t3_dark.png`. Toast en 668,731 · 356 × 73 ; bouton or « Poser les panneaux » en 1062,814 · 340 × 52 ; `chevauche:[false]` ; `elementFromPoint` au centre du bouton = le bouton. Vu dans les deux thèmes.
- Position « en haut de la carte » : D-ACAL-179 ne s'applique pas. Elle ne porte que sur l'en-tête d'étape et la hauteur du bouton doré (`taches: [ACAL1727, ACAL1958, ACAL1803, ACAL1986]`). C'est le code qui lève la réserve : `50-coque-atelier.css` l. 31-42 (ACAL2001 / T3-VAGUEC, inchangé entre 2a28c75b2 et HEAD : le diff ne touche que du contexte) pose le message à gauche du panneau d'étape et AU-DESSUS de la rangée du bas (« barre du soleil, barre d'outils », `--cal-toast-bas: 96px`). Mesure à l'écran : 731 + 73 = 804 = 900 − 96. C'est donc la première option de la tâche (« au-dessus de la barre d'outils »). Sur la capture la barre d'outils n'est pas dessinée, parce que le montage avorte toutes les lectures.
- Le montage (lectures avortées au lieu d'une pile lente) provoque le même toast. Ce qui est jugé, la position, ne dépend pas de la cause.

## ACAL987 — PAS COCHABLE

| clause | jugement |
|---|---|
| Chaque onglet du rail visité sans clic d'action | **non prouvée** : `?onglet=` en Guidé, sans `mode=expert`. `q_pertes.png` montre l'étape Résultats et la feuille Avancé, pas l'onglet. Aucune vérification `aria-selected` ni `cal-onglet-panneau` dans `q.mjs` |
| Aucune 4xx/5xx, aucun `console.error` ni `pageerror` | non prouvée pour les onglets (voir ci-dessus). Les 403 `api.maptiler.com` des 43 rechargements sont écartés par la spec elle-même (filtre H7 `duFondDeCarte`) |
| Inventaire : « Conception enregistrée — il manque le calcul », jamais « Aucune conception enregistrée » | vue : q.json `documents` `manque:true` (texte rendu) et `q_documents.png` (« Conception enregistrée — il manque le … », coupé par une ellipse) |
| Preuve en direct : « la spec est elle-même la preuve en direct ; l'orchestrateur la joue » | **non faite** : le test `ACAL987: calepinage enregistré non simulé — aucun onglet ne produit d'erreur sans geste` de `frontend/e2e/calepinage-parcours.spec.js` n'a pas été joué |

Geste à rejouer : jouer la spec contre la pile, par exemple `npx playwright test e2e/calepinage-parcours.spec.js -g "ACAL987"` avec l'URL de base de la pile, et coller la sortie verte.

## ACAL1905 — DÉFAUT PRODUIT confirmé pour la clause (a), présent à HEAD ; clause (b) non prouvée

- Texte de la tâche (Then) : « Résultats dit « Calcul en cours… » puis affiche le résultat (« Réessayer » seulement après le délai) ».
- Écran : `w_res6.png` montre deux blocs gris, sans texte. w.json à 2, 6, 12 et 16 s : aucun « Calcul en cours ».
- Cause : dans `frontend/src/features/calepinage/atelier/EtatEcranAtelier.jsx::EtatEcranAtelier`, `if (loading && forme === 'resultats') return <SqueletteResultats />`. `SqueletteResultats` n'a qu'un `aria-label="Chargement…"` et aucun texte visible. « Calcul en cours… » (`delaiReseau.js::MESSAGE_CALCUL_LENT`) ne sort qu'en ERREUR, après le délai de 60 s (`calepinageApi.js` l. 177 `timeout: 60000`). C'est `EtapeResultats.jsx::EtapeResultats` (l. 449-468) qui appelle ce composant.
- Correction postérieure : aucune. `git log 2a28c75b2..HEAD` sur `EtatEcranAtelier.jsx` et `delaiReseau.js` ne rend rien. Sur `EtapeResultats.jsx`, seuls `cf459f9d2` et `f9ffb54e3` (affichage de la production), qui ne touchent pas cet état.
- Correction la plus petite : ajouter dans `SqueletteResultats` un texte visible « Calcul en cours… » (dans le `role="status"`, posé sur le bloc héros pour ne rien décaler, ACAL1822), plus un cas dans `EtapeResultats.test.jsx` : « lecture lente ⇒ « Calcul en cours… » visible avant la réponse ».
- Clause (b) : non prouvée (constat bloquant 2). À rejouer en retenant la réponse du POST `layout/` 26 s **sans modifier le corps**. Attendu : « Enregistré », aucun « n'a pas répondu ».
- Limite du montage (a) : seule `resultat/` a été ralentie, alors que le constat d'origine accuse une AUTRE lecture qui expire à 20 s. « Jamais « La connexion a expiré » » sur une pile où toutes les lectures sont lentes n'est pas prouvé.

## ACAL1906 — DÉFAUT PRODUIT confirmé (atelier, ≤ 639 px), présent à HEAD

- Écran : s.json `atelier` : `input.cal-pan-heure` en 71,634 · 178 × 44, mais `ownSpanPx:38` (y 633-670). Les y du bas rendent `CANVAS.maplibregl-canvas` (6 px) et la carte du lecteur (1 px). Vue client : 45 px, conforme.
- Cause (lecture du code, pas mesurée en direct) : `frontend/src/styles/calepinage/56-coque-responsive.css` l. 241, dans `@media (max-width: 639px)` : `.cal-coque .cal-coque-sur-carte .cal-carte-flottante { max-width: calc(100vw - 24px); overflow-x: auto; }`. Un `overflow-x` non visible rend aussi `overflow-y` égal à `auto` : la carte `.cal-carte-flottante.cal-pan-lecteur` (56 px) coupe tout ce qui dépasse de sa boîte, y compris les clics. Or la zone de 44 px de `.cal-pan-heure` (`52-etape-panneaux.css` l. 167-170 : `height:44px; margin:-19px 0; padding:19px 0`) déborde sous la carte. Le bas est rogné et le doigt tombe sur la carte du fond.
- Correction postérieure : aucune. Aucun commit sur `52-etape-panneaux.css` depuis 2a28c75b2. Les trois commits sur `56-coque-responsive.css` (`e54432bb6`, `ec01f890e`, `3ab4a6cb7`) ne touchent ni la l. 241 ni le lecteur (vérifié par `git diff 2a28c75b2 HEAD`).
- Correction la plus petite : dans le même bloc `@media (max-width: 639px)`, `.cal-coque .cal-coque-sur-carte .cal-carte-flottante.cal-pan-lecteur { overflow: visible; }`. Le curseur y est déjà `flex: 1 1 0; min-width: 0` (l. 320 et 498), donc la carte n'a pas besoin de défiler. La mesure `elementFromPoint` reste à refaire, et la piste de 6 px n'est toujours pas vue à l'écran.

## Récapitulatif

| tâche | déclarée | verdict | ce qui manque / défaut |
|---|---|---|---|
| ACAL1987 | PROUVEE | PAS COCHABLE | enregistrement d'une pose neuve fait à l'écran (bouton de l'atelier), puis Résultats « Simulation en cours… » ⇒ résultat ; ré-enregistrement sans changement fait à l'écran |
| ACAL2033 | PROUVEE | PAS COCHABLE | lecture de l'étape Résultats après la rafale (aucune capture) ; compte des jobs « queued » relu en base |
| ACAL1353 | PROUVEE | COCHABLE | — |
| ACAL1814 | PROUVEE | PAS COCHABLE | capture après rechargement montrant « Sud-sud-est · saisie à la main » (y_reload.png ne la montre pas) |
| ACAL1976 | PROUVEE (réserve) | COCHABLE | réserve levée : `50-coque-atelier.css` pose le toast au-dessus de la rangée du bas (barre d'outils) ; D-ACAL-179 hors sujet |
| ACAL987 | PROUVEE (réserve) | PAS COCHABLE | onglets non ouverts (Guidé, `q_pertes.png`) ; la spec ACAL987, qui est la preuve en direct, n'a pas été jouée |
| ACAL1905 | DEFAUT (a) | DÉFAUT PRODUIT (a) confirmé à HEAD ; (b) non prouvée | `EtatEcranAtelier.jsx::SqueletteResultats` sans « Calcul en cours… » ; montage (b) faussé (corps modifié, `u_save.png` dit « n'a pas répondu ») |
| ACAL1906 | DEFAUT | DÉFAUT PRODUIT confirmé à HEAD | `56-coque-responsive.css` l. 241 `overflow-x: auto` rogne la zone de 44 px du curseur |

## Remarques optionnelles (hors verdict)

- ACAL1353 : un « Réessayer » invisible mais présent dans le DOM (`partiesClient.jsx` l. 58-64, repli « La vue 3D n'a pas pu démarrer ») peut être atteint au clavier ou par un lecteur d'écran, et ne répond pas au clic.
- `n_incomplet.png` : l'en-tête dit « 4 panneaux · 2,84 kWc » pour une pose enregistrée à 0 panneau (#337). Un chiffre faux à l'écran (atelier, pas le client). Non vérifié à HEAD (`f9ffb54e3` touche le sujet côté Résultats).
- t3 : une bulle d'erreur « Catalogue des modules indisponible » se pose sous la barre du projet, près de « Enregistrer le calepinage ». Ce n'est pas un toast, hors sujet ACAL1976.
- Non couvert : aucun test ni navigateur relancé par ce vérifieur ; les causes de 1906 et 1905 viennent de la lecture du code, pas d'une mesure refaite.
