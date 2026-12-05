# Vérification des preuves — lot14-d (trace P35)

Relecteur adverse, 2026-12-05. Lecture seule sur le produit. Trace relue : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P35.md`.
Captures ouvertes une à une (`C:/dev/taqinor-pile-revue/tmp/preuves/P35/`) : `z1_liste_timing.png`, `c_9.png`, `a_liste.png`, `c_filtres.png`, `x1_0.png` à `x1_4.png`, `f_apres.png`, `e_9_commercial.png`, `n5_copie.png`, `w2_diff.png`, `y1_365_avant.png`, `y1_365_apres.png`. Fichiers lus : `z1.json`, `f_body.json`, `h_jobs.json`, `x1.txt`, `e_9.txt`, `n3_c.txt`, `a_list_keys.json`, `d.mjs`, `z1.mjs`, `h3.mjs`.
Code : HEAD `111b39cbe`. `git diff --stat c5ea98c4e HEAD` sur `CalepinageList.jsx`, `CalepinageList.helpers.js`, `atelier/Approbation.jsx`, `atelier/contexteAtelier.js`, `atelier/useAtelierBoot.js`, `Bibliotheque.jsx`, `pages/ventes/ToitureDesign.jsx`, `apps/calepinage/views/`, `services/lecture_liste.py` : vide. Le code servi (c5ea98c4e) et HEAD sont identiques pour ces tâches.
D-ACAL-179 (`docs/audits/decisions.yml`) ne porte que sur ACAL1727, 1958, 1803 et 1986 : elle ne remplace aucun libellé des tâches ci-dessous.

## ACAL1343 — PAS COCHABLE

Clauses : (1) `GET calepinages/?page_size=300` en moins de 5 s ; (2) même contenu (mêmes lignes, mêmes compteurs) ; (3) nombre de requêtes fixe (test) ; (PED) `/calepinage` s'affiche en moins de 8 s.
- (1) Non atteinte. `z1.json` : `[[200,"2.30",200,369],[200,"2.73",200,369],[200,"2.63",200,369],[200,"5.29",200,369]]`. Une mesure sur dix dépasse 5 s. La réserve « pile pas au repos » est réelle (le relecteur avait lui-même mis ~85 simulations en file), mais un seuil chiffré non tenu reste non tenu.
- « 300 lignes » ne peut pas être demandé : `backend/django_core/core/pagination.py` porte `max_page_size = 200` (ligne 64), et chaque réponse sert 200 lignes (`z1.json`, 3e valeur). La clause est à lire « page plafonnée à 200 ». C'est un texte de tâche inexact, pas un défaut.
- (2) Non jugée (le relecteur le dit lui-même).
- (PED) `z1.json` `dt: 6.391` < 8 s. Mesure faite par le script (`z1.mjs` ligne 6-8). `z1_liste_timing.png` montre la liste chargée (« 369 projets », cartes).
- Geste : sur une pile au repos (aucun job en file : vérifier que `moteur/resultat` des jobs 300-431 est terminé), relancer `z1.mjs` sur 10 mesures, toutes sous 5 s. Vérifier aussi que `count` et les pastilles de `/calepinage` donnent les mêmes compteurs.

## ACAL1310 — PAS COCHABLE

Clauses (fini quand) : (1) chaque valeur vient de la ligne servie ; (2) la barre de sept filtres passe derrière « Filtres » ; (3) un relecteur neuf juge la capture FIDÈLE à `Liste.dc.html`. Then et PED : « Calepinages » en 28 px, pastilles Tous/Brouillon/Prêt à envoyer/Devis envoyé/Signé, trois colonnes, contenu des cartes.
- (1) Vu sur `c_9.png` : carte du 9 avec nom, ville, « 6,39 kWc · 9 panneaux · 10 569 kWh/an », pastille « Brouillon », « Modifié 26 novembre », « ⚠ 4 points à régler », initiale « A ». La ligne servie du 9 n'est pas gardée dans les fichiers (`c.json` est du texte d'écran, `A.json` = `{"A":361}`). En revanche, une ligne servie gardée (`a_list_keys.json`, id 358 : `production_kwh_an: null`, `apercu_toit: null`, `image.url: null`) correspond bien à la première carte de `a_liste.png` (« 2,86 kWc 4 panneaux », pas de kWh/an, « Aucun aperçu »). Clause acceptable.
- (2) Prouvée : `c_filtres.png` montre Statut, Modifié depuis le, Lead, Client, Responsable, Tri et « Filtrer par étiquette ». Sept filtres.
- (3) Non faite : aucune capture n'est posée à côté de `Liste.dc.html`, et il n'y a pas de verdict FIDÈLE. La trace dit « Fidélité non jugée (hors clause) », alors que c'est une clause du « fini quand ».
- PED : l'écran montre les pastilles Brouillon/Validé/Périmé/Refusé, pas Prêt à envoyer/Devis envoyé/Signé. ACAL1825 (non cochée) reprend la liste à la maquette v2, mais aucune tâche cochée ni décision ne remplace ce libellé. Le titre en 28 px n'est pas mesuré.
- Geste : faire la planche 1440 × 900 de `/calepinage` à côté de `docs/audits/l5-calepinage/maquettes/Liste.dc.html` rendue en `file://`, obtenir le verdict d'un relecteur neuf, et mesurer la taille du titre (`getComputedStyle`). Pour l'écart des pastilles, le fondateur doit trancher : corriger le texte de la tâche ou rattacher l'écart à ACAL1825.

## ACAL963 — COCHABLE

- Les cinq sous-titres sont lus mot pour mot : quatre sur `x1_0.png` (Presets, Kits, Modèles, Favoris matériel) et le cinquième, « Courbes de consommation de la société — la saisie de la société l'emporte toujours sur un repli », sur `x1_2.png`.
- La mention exacte et le badge « Profil de départ » se lisent sur `x1_2.png`, pour les deux profils.
- Absences : `x1_0`, `x1_1` et `x1_2` couvrent la page entière, sans trou (x1_0 s'arrête à « Deye 30kW », x1_1 reprend à « Deye 12kW » ; x1_1 s'arrête à « Profils types », x1_2 va jusqu'au bas). On n'y lit ni `CAL` suivi de chiffres, ni « .py », ni « dépôt », ni « HYPOTHÈSE INTERNE ». La commande `grep -nE "CAL[0-9]|\.py|dépôt|HYPOTH" x1.txt` ne renvoie rien.
- La Bibliothèque montre bien un profil de départ (le Given).

## ACAL1247 — DEFAUT PRODUIT

Clauses : la réponse sert `soumis`, `jobs` limités à ses calepinages et `hors_portee` ; le suivi d'un job hors portée répond 404 ; le travail lancé reste celui de toute la société ; fini quand le Commercial ne voit plus l'id ni le motif d'échec d'un calepinage hors de sa portée.
- Réponse : `f_body.json` → `{'soumis': 85, 'hors_portee': 54, 'reste': 0}`, 31 jobs aux seules clés `calepinage, job_id`. 31 + 54 = 85, donc le travail couvre toute la société. 63, 27 et 9 sont absents ; 40 est présent, mais il est lisible par ce compte (substitution acceptable). L'écran (`f_apres.png`) ne montre que « 85 simulations relancées. », sans id ni motif. Cette clause est vue au réseau, ce qui est l'objet même de la tâche (sa PED est un rejeu de script) : acceptable.
- Suivi : la clause n'est pas tenue. Sur les jobs du 2e lancement (ids 349-431), les 52 jobs hors portée suivis répondent `(200, 'queued')`, jamais 404 (calcul sur `h_jobs.json` croisé avec `f_body.json`). Le relecteur ne compte en 404 que les jobs terminés.
- Cause : `apps/calepinage/views/moteur.py::MoteurResultatView.get`, lignes 463-475. La portée est jugée sur la cible lue dans la charge en cache (`resultat.calepinage` ou `elements[].repere`). Tant que le job n'a pas de charge (en file, en cours), la cible est `None` et la vue répond 200. Lecture du code, non rejouée : la charge vit 24 h (`tasks.py`, `DUREE_CACHE_S = 24 * 3600`) et `_publier_echec` écrit le motif dans `job.message_erreur` (`'%s : %s' % (champ, motif)`). Après expiration du cache, `resultat_du_job` renvoie `None` et la vue sert alors `message_erreur` en 200 à ce Commercial. C'est précisément le motif d'échec que le « fini quand » interdit.
- Plus petite correction : décider de la portée sans passer par le cache. Garder sur le job l'id du calepinage visé, dès sa création dans `services/simulation.py::recalculer_simulations_societe` ; `BackgroundJob` n'a aujourd'hui aucun champ pour cela, il faut un champ existant à réutiliser ou un nouveau. Puis, dans `MoteurResultatView.get`, répondre 404 avant toute lecture si `calepinages_visibles(...)` ne contient pas cet id. Test : un job hors portée en file répond 404.

## ACAL1246 — COCHABLE

- Le « fini quand » et la PED sont vus sur `e_9_commercial.png` : « Calepinage introuvable. », le bandeau « INTERNE · CONCEPTION TOITURE » et le bouton fermer. Aucun outil, aucune carte, aucune étape, pas de « Enregistrer ».
- Le compte est vu au script, pas à l'écran (l'écran d'erreur plein n'a pas d'en-tête) : `d.mjs` ligne 3 `start({user:'anon_commercial'})`, ligne 18 `goto('/calepinage/9')`.
- Le 9 appartient à un autre utilisateur, hors de la portée de ce compte (l'API renvoie 404). Cette substitution a la caractéristique demandée.
- « Même gabarit que le 403, testid propre » : vu au code, dans `pages/ventes/ToitureDesign.jsx` ligne 1263. Le même bloc sert les deux cas, avec `data-testid={loadError === MESSAGE_ACCES_REFUSE ? 'cal-acces-refuse' : 'cal-introuvable'}`.

## ACAL1424 — DEFAUT PRODUIT (et PAS COCHABLE en l'état)

- Un seul message sous Motif, et aucun bandeau : vu sur `y1_365_apres.png` comparé à `y1_365_avant.png`. Clause tenue.
- Libellé : la tâche cite « Dites pourquoi vous refusez » (le texte du serveur). Ce texte n'existe ni dans le code ni dans les décisions : `grep -rln "Dites pourquoi vous refusez" frontend/src backend/django_core/apps docs/audits/decisions.yml` ne renvoie rien. Le serveur sert « Un refus d'approbation exige un motif : dites ce qui est à reprendre. » (`apps/calepinage/services/approbation.py` ligne 331), depuis CALX334/CALX347 (2026-09-24), donc avant que la tâche soit écrite. Le texte de la tâche est erroné, pas périmé. Selon la règle stricte, c'est un libellé différent, non remplacé : non prouvé tant que le fondateur n'a pas corrigé le texte (ou décidé).
- Montage : le calepinage 365 a le même compte comme auteur et comme relecteur (l'écran dit « La conception doit être approuvée par un autre relecteur. »). Le Given « relecteur différent de l'auteur » n'est pas tenu.
- Contraste (la PED demande « un seul message lisible ») : c'est un défaut produit. Pixels relus sur `y1_365_apres.png`, zone du message : fond (255,255,255), pixel le plus sombre du texte (255,162,162), soit un rapport de 1,92:1 en `text-xs`. Le seuil AA est 4,5:1.
  - Cause : `frontend/src/features/calepinage/atelier/Approbation.jsx`, rendu de `erreurs.motif` (`data-testid="calx349-erreur-motif"`, ligne 204), classe `text-red-300`. C'est un reste du thème sombre.
  - Plus petite correction : `text-destructive`, comme `calx349-erreur` à la ligne 115.
  - Jumeaux à corriger dans le même fichier : `acon23-erreur-empreinte` (l. 209), `calx349-refus` (l. 169), `acal115-refus-conception-vide` (l. 176) et `calx349-suggestion-*` (l. 184).
- Geste après correction : avec un 2e compte qui a le droit d'approuver et n'est pas l'auteur du 365, cliquer « Refuser » sans motif et prendre une capture. Le libellé est à trancher (texte de la tâche → texte servi).

## ACAL967 — PAS COCHABLE

- Empreintes courtes : prouvé sur `w2_diff.png`, `d9b5d079` et `0060a0f0` (8 caractères chacune). L'infobulle de 64 caractères n'est vue qu'au DOM (`title`), sans capture.
- Statut « Calepinage (copie) chargé. … » : vu au DOM seulement (`n6.mjs`, `n3_c.txt`). Il n'est pas visible sur `n5_copie.png` (titre « Calepinage (copie) — Casablanca », aucun mot doublé à l'écran).
  - Cause : `pages/ventes/ToitureDesign.jsx` ligne 1272, `<p className={estCalepinage ? 'sr-only' : …} aria-live="polite">{status}</p>`.
  - C'est voulu. `git log -L1272,1272` montre que `sr-only` a été posé par `9f5ff22c3` (2026-11-22 13:10, « Fidélité aux maquettes… »), après la livraison d'ACAL967 (`6fd43ee40`, 2026-11-22 02:55). Le texte de la tâche (« le statut dit ») est périmé sur la visibilité : c'est désormais une annonce de lecteur d'écran.
- « En lecture seule, même règle » : non rejouée. Au code, `atelier/contexteAtelier.js::phraseCalepinageCharge` applique le même `sujet` dans les deux branches.
- Geste : le fondateur décide qu'une clause `aria-live` se prouve par un instantané de l'arbre d'accessibilité gardé avec la capture (`page.accessibility.snapshot()`), puis on rejoue copie et lecture seule ; ou bien on retire la clause du texte.

## ACAL1336 — PAS COCHABLE (pas un défaut produit)

- « Aucun aperçu » sans contour : prouvé. Sur `z1_liste_timing.png`, la carte « …troisieme » le montre. Sur `a_liste.png`, la 1re carte le montre aussi, et sa ligne servie est gardée dans `a_list_keys.json` (`apercu_toit: null`, `image.url: null`).
- Le 9 montre une image et pas de contours : vu sur `c_9.png`. C'est le comportement voulu par le Given (« avec une `image` servie, le comportement actuel reste ») : dans `CalepinageList.jsx::ApercuCarte`, `if (url && !echec)` passe avant `if (trace)`. Le « fini quand » (« la carte du 9 montre ses pans en contours ») suppose un 9 sans image. Sur cette pile, le texte de la tâche ne peut pas être tenu : le montage doit prendre un calepinage avec `apercu_toit` et sans image. Les contours sont bien visibles sur plusieurs cartes de `a_liste.png`, mais aucune ligne servie gardée ne les y rattache.
- PED non faite : il manque la capture à côté de `Liste.dc.html` et le verdict d'un relecteur neuf.
- Geste : choisir un calepinage avec `apercu_toit` non nul et `image.url` nul, garder sa ligne servie et la capture de sa carte, puis faire la planche avec `Liste.dc.html` et obtenir le verdict d'un relecteur neuf.

## « Huazei » (Bibliothèque)

C'est une donnée de la pile (marque d'un article du catalogue, vue sur `x1_1.png` et `x1_2.png`), pas un texte du code. `grep -rn Huazei` sur backend, `frontend/src` et `apps/web/src` (hors node_modules) ne trouve qu'une fixture de test, `apps/calepinage/tests/test_acal_materiel_electrique.py:839-840` (`marque='Huazei'`). Aucune correction de code n'est à faire. Le catalogue de la pile se corrige à la main.

## Récapitulatif

| tâche | verdict | motif |
|---|---|---|
| ACAL1343 | PAS COCHABLE | 1 mesure sur 10 à 5,29 s ; « même contenu » non jugé ; page plafonnée à 200 (texte de tâche inexact) |
| ACAL1310 | PAS COCHABLE | pas de planche ni de verdict FIDÈLE avec `Liste.dc.html` ; pastilles différentes de la PED ; 28 px non mesuré |
| ACAL963 | COCHABLE | — |
| ACAL1247 | DEFAUT PRODUIT | suivi d'un job hors portée en file : 200, pas 404 (52 vus) ; motif servi après expiration du cache (au code) |
| ACAL1246 | COCHABLE | compte vu au script (écran sans en-tête) |
| ACAL1424 | DEFAUT PRODUIT | message en `text-red-300`, contraste 1,92:1 ; libellé de tâche erroné ; montage auteur = relecteur |
| ACAL967 | PAS COCHABLE | statut `sr-only` voulu (9f5ff22c3), vu au DOM seulement ; lecture seule non rejouée |
| ACAL1336 | PAS COCHABLE | comportement voulu (image avant contours) ; exemple « 9 » impossible sur cette pile ; PED (maquette) non faite |

Non couvert : aucun rejeu à l'écran de ma part ; la ligne servie du 9 (non gardée) ; aucun test lancé.
