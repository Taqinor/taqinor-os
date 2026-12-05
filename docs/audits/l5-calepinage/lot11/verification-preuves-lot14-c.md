# Vérification lot14-c — preuves P33 (calepinage L5)

Relecteur neuf, 2026-12-05, worktree `calepinage-l5-lot-11-22be67` (branche dev-lot14, HEAD ff0d58642).
Source : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P33.md`, captures, scripts et JSON de
`C:/dev/taqinor-pile-revue/tmp/preuves/P33/` (code servi c5ea98c4e). Lignes de tâche : `docs/plans/PLAN_AUDIT_CALEPINAGE.md`
(ACAL837 l.1299, ACAL847 l.1305, ACAL969 l.1362, ACAL1312 l.1470, ACAL1314 l.1472, ACAL1348 l.1514, ACAL1809-1811 l.1616-1618).

## Avertissement sur la trace
La colonne « clauses vues » de la trace ne correspond pas aux tâches pour 1809/1810/1811/1348 : la ligne ACAL1811 décrit
le bouton « Relevé » du bandeau (c'est ACAL1809), la ligne ACAL1810 décrit « Montrer au client » au bureau (ACAL1809
aussi), la ligne ACAL1348 cite `o_barres` (c'est la capture d'ACAL837). Les preuves réelles de 1810 (`f*.png`, `f.json`) et
1811 (`a*.png`, `a.json`) existent dans le dossier : j'ai jugé sur elles, pas sur la colonne de la trace.

## Montage de substitution (calepinage 343, copie du calepinage 1)
Acceptable pour 1809, 1810, 1811 : ces tâches demandent un calepinage enregistré qui a un relevé et une vue client ; aucune
caractéristique propre au calepinage 2004 (nombre de panneaux, etc.) n'entre dans leurs clauses. Il NE suffit PAS pour la
clause « tuiles » d'ACAL1314 : 343 n'est pas simulé (tuile « calcul en cours », `a.json::clientTxt`).

## ACAL1811 — « Voir en 3D » mène à la vue client — COCHABLE
- Clause « le toucher mène à `/calepinage/<id>/client` » : `a.mjs` lance WebKit 390 × 844 tactile, `tap()` sur
  `[data-testid=releve-voir-3d]` ; `a.json` : `voir3d.h = /calepinage/343/client`, `urlApres = …/calepinage/343/client`. Vu.
- « la vue client s'affiche » : capture `a3_client.png` (pastille projet, curseur 20 juin · 12 h, Hiver/Été, tuiles,
  « Retour au relevé », « Envoyer le lien »). Vu. (La maison 3D n'y est pas dessinée : aspect hors périmètre, ACAL1837/1839.)
- « Retour au relevé ramène au relevé » : `a.json::urlRetour = …/343/releve`, capture `a6_retour_releve.png`. Vu.
- Montage : acceptable. WebKit à la taille iPhone 13 (390 × 844, tactile) : conforme.

## ACAL1810 — relevé hors ligne renvoyé seul — PAS COCHABLE
- Vu : `f2_hors_ligne.png` (« Hors ligne », « Relevé gardé sur ce téléphone : il partira au retour du réseau. »),
  `f3_retour.png` (« Relevé envoyé. »), `f.json` : `pendant.releves = []`, `apres.releves[0].id = 10` après 8 s sans geste.
- Manque 1 : moteur. `f.mjs` l.6 : `chromium.launch()` ; la tâche exige WebKit iPhone 13.
- Manque 2 : clause de persistance « un rechargement hors ligne garde le relevé en attente » : aucun `reload` dans `f.mjs`.
- Geste exact : rejouer `f.mjs` avec `webkit.launch()` ; après `setOffline(true)` + « Terminer le relevé », faire
  `page.reload()` encore hors ligne et capturer le message d'attente, puis `setOffline(false)`, attendre 6 s, `GET releve/`
  et capturer « Relevé envoyé ».

## ACAL1809 — « Relevé » / « Montrer au client » dans le bandeau — PAS COCHABLE
- Vu : `e.json` / `g.json` (WebKit) : téléphone et tablette tactiles portent `cal-barre-releve` 44 × 44 et 100 × 44 menant à
  `/calepinage/343/releve` (`e_tab_apres.png` montre le relevé) ; bureau souris porte `cal-barre-montrer-client` 167 × 44
  (`e_bur_atelier.png`), aucun « Relevé ».
- Manque 1 : « un toucher depuis l'étape Panneaux » : les captures `e_*_atelier.png` sont à « Étape 3 sur 5 — Le
  raccordement » ; `g.mjs` est bien à l'étape Panneaux mais ne touche pas le bouton.
- Manque 2 : bureau : `e_bur_apres.png` (après le clic sur « Montrer au client ») est une page VIDE ; seule l'URL
  (`e.json::bur.apres = …/343/client`) prouve la navigation : clause vue par l'URL seulement = non prouvée.
- Manque 3 : « compte de contrôles ≤ la base » : la base (`frontend/e2e/calepinage-mesures-ecran.baseline.json::
  mode_guide.controles_premier_ecran = 36`) est mesurée par `calepinage-mesures-ecran.spec.js` ; le relecteur a compté avec
  son propre sélecteur (21/29/31 à l'étape 3, 25/31/35 à l'étape Panneaux) : méthode différente, non probant.
- Geste exact : rejouer `g.mjs` en touchant/cliquant le bouton depuis l'étape Panneaux, attendre `[data-testid=cal-vue-client]`
  (ou le titre du relevé) avant la capture `*_apres`, aux trois appareils ; rejouer le test « mode guidé » de
  `frontend/e2e/calepinage-mesures-ecran.spec.js` sur la pile pour le compte.

## ACAL1348 — « Enregistrer » avant « Générer le devis » au téléphone — PAS COCHABLE
- Preuve en direct exigée : `calepinage-mesures-ecran.spec.js` rejouée sur la pile, ACAL989 vert aux trois appareils. Non faite.
- Vu à la main : `e_tel_atelier.png` (390 px) : les deux boutons sur la même rangée, « Enregistrer » à gauche ;
  `l_light_pay_apres.png` (390 px, modification en cours) : « Enregistrer le calepinage » au-dessus de « Générer le devis ».
  Le texte de la tâche dit « top strictement plus petit » mais la spec (`calepinage-mesures-ecran.spec.js` l.175-179) admet
  « même rangée, à gauche » : dans les deux cas l'ordre tient à l'œil. Le moment « après fermeture de la feuille Avancé »
  n'a pas été joué. `g.json::tel.enreg` mesure le statut « Enregistré à … », pas le bouton (masqué tant que rien n'a
  changé, D-ACAL-180).
- Geste exact : `npx playwright test e2e/calepinage-mesures-ecran.spec.js -g ACAL989` contre la pile (trois appareils), sortie verte rangée.

## ACAL969 — style des retraits, un seul état « choisi » — COCHABLE (réserve de lettre)
- Clause « fini » (garde) : exécutée ici : `node --test src/features/calepinage/langageVisuel.test.mjs` →
  `✔ ACAL969 : toute classe rp9-* … a une règle`, `✔ … survol … sous @media (hover: hover)`, `✔ … UN seul état « choisi »`.
- Preuve en direct, 390 px clair et sombre (`l2.mjs`, WebKit) : `l_light_retraits.png`, `l_dark_retraits.png` : retraits en
  champs alignés, une colonne, libellé au-dessus. Vu. `l_light_pay_apres.png` / `l_dark_pay_apres.png` : « Paysage » choisi ;
  `l_light_pay_apres_portrait.png` : après toucher sur « Portrait », Portrait et « 10° » portent le même état choisi, Paysage
  revient à l'état neutre avec son seul badge « ✓ » (recommandé, distinct) ; aucun contour de survol collé. Vu.
- Réserve : la tâche dit « fond doré » ; en clair le choisi est bleu nuit (`roofbuilder.css` l.405-409 → `--cal-actif`,
  `49-jetons-v2.css` l.31 / l.100), conforme à `maquettes-v2/LANGAGE.md` règle 2 (« le bleu nuit porte l'état actif »).
  Réserve : le toucher sur « Paysage » a été fait alors que Paysage était déjà choisi (`l.json::avant.land.pressed = true`) ;
  le toucher sur « Portrait » démontre la clause.

## ACAL837 — grille « Mes factures (1 à 12 mois) » — COCHABLE (réserve de lettre)
- Preuve en direct « saisir 3 mois, voir 9 barres en pointillé, capture à 375 px » : `o.mjs` WebKit 375 × 812 ;
  `o_barres.png` : 12 barres, 3 pleines (J, J, O, « F ») et 9 au contour pointillé (« E »), légende « F : facture ·
  E : estimé (pointillé) ». Vu.
- Corps posté : `o.json::reqs[1]` = `{"source":"factures","factures":{"mois":[3 entrées kWh]}}`, sans classe. Vu.
- Réserve : « estimé » sous la valeur est devenu la lettre « E » + légende (commit 523b99b53, libellés qui se cassaient ; le
  mot entier en `title`/`aria-label`). Le refus nommant `factures.mois[2].kwh` n'est pas joué en direct (couvert par test).
- Note : la trace cite `n_cons*` pour 837 ; `n.json::reqs` ne contient qu'un GET : la preuve est `o_*`, pas `n_*`.

## ACAL847 — onglet « Consommation mesurée » — PAS COCHABLE
- Clause 2 vue : `r.json::anon_commercial.sansDroit = "Réservé aux porteurs du droit calepinage_approuver."`, `reqs = []`.
- Clause 1 (12 saisies → 12 écarts) non jouée : `r.json::anon_admin.ecarts = []`, `motif = "lancez la simulation"` (362
  non simulé ; `r2.out` vide).
- Geste exact : simuler un calepinage (ou prendre un calepinage déjà simulé), en Directeur ouvrir Résultats › « Consommation
  mesurée », saisir 12 mois, « Comparer », capture à 375 px montrant 12 écarts et la mention de non-garantie.

## ACAL1314 — vue « Montrer au client » du téléphone — QUESTION FONDATEUR (lien) ; reste PAS COCHABLE
1. « Envoyer le lien » toujours désactivé — constaté : `frontend/src/features/calepinage/client/partiesClient.jsx::PiedClient`
   l.201 `<button … disabled aria-describedby="client-lien-raison">`, sans condition, depuis d1f1145af (2026-11-22) ;
   verrouillé par `VueClient.test.jsx` l.148 « « Envoyer le lien » est désactivé et dit pourquoi ». `a.json::envoyer.dis = true`.
   La tâche veut « ouvre le partage du lien de proposition du devis lié (absent ⇒ non proposé) » et D-ACAL-69
   (`lien_existant`, « PRISE PAR L'ORCHESTRATEUR, À CONFIRMER ») veut « le lien existant avec ses gardes ; désactivé avec son
   motif sinon ». Le code ne lit jamais de lien existant : il renvoie toujours vers l'onglet Devis du lead, où la création
   du lien choisit un niveau de page client et un code de lecture (`crm/workspace/EnvoiDevisDialog.jsx` l.141-155). Le choix
   n'est pas tranché par le fondateur → question :
   « Sur l'écran Montrer au client, “Envoyer le lien” doit-il partager tout de suite le lien de la page client déjà créé
   pour le devis, ou rester grisé et renvoyer à l'onglet Devis du lead où se choisissent le niveau et le code ? »
   Option A : partager le lien déjà créé (correction : `PiedClient` lit le lien existant du devis lié et ouvre le partage,
   grisé avec motif s'il n'existe pas ; réécrire `VueClient.test.jsx` l.148). Option B : garder grisé, clore la clause et
   noter D-ACAL-69 confirmée dans ce sens.
2. « Moins de 3 tuiles, aucun % » : PAS un défaut. `vueClient.helpers.js::tuilesClient` omet toute valeur non servie (la
   tâche le demande : « une valeur absente est omise ») ; la part s'affiche si `couverture_pct` est servi (l.164-165).
   Le montage 343 n'est pas simulé (« calcul en cours ») ; pour 241 (`d_241_client.png` : kWh/an + panneaux) je n'ai pas
   vérifié si `couverture_pct` est servi. Par ailleurs la maquette v2 `maquettes-v2/TelephoneClient.dc.html` et ACAL1837
   remplacent les « trois tuiles » par une carte bleu nuit : le texte « trois tuiles » est périmé.
3. Autres clauses non prouvées : verdict FIDÈLE à côté de la maquette (aucune planche) ; maison 3D plein écran absente de
   `a3_client.png` (présente sur `d_241_client.png`, Chromium swiftshader).

## ACAL1312 — tiroir bas à la tablette — TEXTE PÉRIMÉ PAR LA MAQUETTE V2 (pas un défaut)
- Maquette v2 `docs/audits/l5-calepinage/maquettes-v2/Tablette.dc.html` l.213-217 : le « tiroir » est un panneau latéral
  `<aside … right: 16px; top: 92px; bottom: 16px; width: 344px>` avec une poignée sur son flanc gauche (« Replier le panneau
  de l'étape »), plus un tiroir bas. ACAL1835 (plan l.1825, « reprise d'ACAL1312 ») écrit : « feuille basse … → panneau
  flottant à droite 384 px … supprime le tiroir de tablette ».
- Code à HEAD : `frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx` l.56 `REQUETE_TIROIR = '(max-width: 639px)'`
  (tiroir au téléphone seulement). Réel vu : `e_tab_atelier.png` (1180 × 820) : rail d'icônes + panneau flottant à droite, conforme à la v2.
- D-ACAL-179 ne liste pas ACAL1312 ; c'est ACAL1835 qui porte la v2. Action : clore ACAL1312 comme remplacée par ACAL1835
  (sa preuve = la planche v1 | v2 | réel d'ACAL1835). `h_maq_tablette.png` est le rendu de la maquette v1, pas l'écran réel.

## Récapitulatif
| Tâche | Verdict | Clause manquante / motif |
|---|---|---|
| ACAL1811 | COCHABLE | — (montage 343 acceptable) |
| ACAL1810 | PAS COCHABLE | joué sous Chromium, pas WebKit ; rechargement hors ligne non joué |
| ACAL1809 | PAS COCHABLE | toucher pas fait depuis l'étape Panneaux ; capture bureau après clic vide ; compte pas à la méthode de la spec |
| ACAL1348 | PAS COCHABLE | spec ACAL989 non rejouée aux 3 appareils ; moment « après Avancé » non joué |
| ACAL969 | COCHABLE | réserve : « fond doré » lu avec LANGAGE v2 (bleu nuit en clair) |
| ACAL837 | COCHABLE | réserve : « E » + légende au lieu du mot sous la valeur |
| ACAL847 | PAS COCHABLE | 12 saisies → 12 écarts non joué (calepinage non simulé) |
| ACAL1314 | QUESTION FONDATEUR | « Envoyer le lien » grisé en dur (`PiedClient`) contre tâche + D-ACAL-69 « à confirmer » ; tuiles : pas un défaut |
| ACAL1312 | TEXTE PÉRIMÉ (v2) | maquette v2 Tablette + ACAL1835 : panneau flottant à droite ; clore au profit d'ACAL1835 |

## Remarques OPTIONNELLES (hors verdicts)
- `a3_client.png` : la tuile « calcul en cours » est coupée à droite (« calcul en cou ») à 390 px : débordement de texte
  visible par le client (`partiesClient.jsx::Chiffre` / `.cal-client-marine-grille`), à rattacher à ACAL1837.
- Lecture statique, non exécutée : `calepinage-mesures-ecran.spec.js` l.701-705 exige `base.mode_guide.controles_premier_ecran
  ≤ 33` alors que la base vaut 36 : ce test JSON devrait être rouge à HEAD (à confirmer en le lançant).
- `50-coque-atelier.css` garde 4 `@media` (hover/pointer) alors que son en-tête dit que toutes les règles `@media` de la coque
  vivent dans `56-coque-responsive.css` (clause d'ACAL1312, devenue sans objet).
