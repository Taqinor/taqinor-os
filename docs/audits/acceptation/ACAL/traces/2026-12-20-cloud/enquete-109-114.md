# e109 — 109 → 114 panneaux au clic sur un objet d'un autre pan

Pile de démonstration (http://localhost:4173, `demo_admin`, arbre servi wt-pile64). Données inventées, préfixe « E109 ». Rien accepté, rien envoyé.
Scripts et JSON : `/tmp/claude-0/s/539648158672/scratchpad/traces/e109/scripts/` (`lib.cjs`, `parcours.cjs`, `<tag>.json`). Captures : `/tmp/claude-0/s/539648158672/scratchpad/traces/e109/<tag>-T*.jpg`.

Méthode commune (`parcours.cjs <id> <objet|carte> <tag>`) : ouverture `/calepinage/<id>?mode=expert`, étape Panneaux, attente de stabilité (pastille du titre + cartes de zone + en-tête inchangés 20 s, aucune carte « non calculé ») ;
T0 = écran + GET `/api/django/calepinage/calepinages/<id>/layout/` ; geste unique ; T1 = écran + GET (sans enregistrer) + écritures réseau entre T0 et T1 ;
T2 = clic « Enregistrer le calepinage » : le CORPS du POST `/layout/` envoyé par l'écran = l'état de pose EN MÉMOIRE (aucun crochet e2e d'état n'existe : `E2E_HOOKS.md` ne catalogue que des `data-testid` DOM, et `apps/web` n'expose aucun `window.__*` d'état ; seul `__taqinorRoofBooted`), puis GET ;
T3 = retour au pan d'origine (même geste) ; T4 = rechargement.
Empreinte = sha1 (12 premiers hex) du JSON des positions `geometry.panels[].{cx,cy,face,orient}` du pan, arrondies au mm et triées. « sans-geometrie » = le pan n'a pas de `geometry` dans le document.

## Fabrication B1 — document injecté (recette `g1-p2/scripts/doc533.json`, 2 pans plats, 20 + 10 obstacles), geste = clic sur une ligne « Objets du site » de l'autre pan

Cas : lead « E109 B lead B1 », calepinage **116** « E109 B B1 » créé par l'écran, puis `POST import-layout` (200). Le document importé n'a AUCUNE `geometry` sur aucun pan (`fabrique533.cjs` fait `delete z.geometry; delete z.result`), `result.panels = 0`.
Ligne cliquée : « Édicule / local technique · 0,4 × 1,0 m · hauteur — · Plan · Zone 2 » ; retour : « Ventilation / VMC · 0,6 × 0,8 m · hauteur 0,8 m · Deviné · Zone 1 ».

| fabrication | instant | pan | modules (serveur) | empreinte (serveur) | affichage (carte de zone / pastille du titre) | en-tête |
|---|---|---|---|---|---|---|
| B1 (116) | T0 ouverture stable | Zone 1 (active) | — (pas de geometry) | sans-geometrie | « 109 panneaux · 77,39 kWc » / « non enregistré : 109 panneaux » | Modifications non enregistrées (dès l'ouverture) |
| B1 | T0 | Zone 2 | — | sans-geometrie | « — panneaux · non calculé » ; carte : contour 10 × 6 sans aucun panneau dessiné | idem |
| B1 | T1 après clic ligne Zone 2 (1,5 s, puis stable 20 s) | Zone 1 | — (GET inchangé) | sans-geometrie | « 109 panneaux · 77,39 kWc » | Modifications non enregistrées |
| B1 | T1 | Zone 2 (devenue active) | — (GET inchangé) | sans-geometrie | « 5 panneaux · 3,55 kWc » / pastille « non enregistré : 114 panneaux » | idem |
| B1 | T1 mémoire (corps du POST /layout/) | Zone 1 | 109 | b3e316b49fc7 | — | — |
| B1 | T1 mémoire | Zone 2 | 5 | b4561698b2b7 | — | — |
| B1 | T2 GET après Enregistrer | Zone 1 | 109 | b3e316b49fc7 | 109 · 77,39 kWc | Enregistré à 18:08 |
| B1 | T2 GET | Zone 2 | 5 | b4561698b2b7 | 5 · 3,55 kWc ; `result.panels` 114, 80,94 kWc | idem |
| B1 | T3 retour clic ligne Zone 1 | Zone 1 / Zone 2 | 109 / 5 (inchangé) | b3e316b49fc7 / b4561698b2b7 | 109 / 5, pastille « 114 panneaux » (ne revient PAS à 109) | Modifications non enregistrées (après un simple changement de pan) |
| B1 | T4 rechargement | Zone 1 / Zone 2 | 109 / 5 | b3e316b49fc7 / b4561698b2b7 | 109 / 5, pastille 114 | Enregistré à 18:08 |

Écritures réseau entre T0 et T1 : un seul `PUT …/116/brouillon/` (brouillon de session), AUCUN POST `/layout/` : le GET à T1 est identique à T0 (vérifié, `B1.json` › `T1.serveur`).
Erreurs console / 5xx : aucune.
Captures : `B1-T0.jpg` (Zone 2 : contour vide, aucun panneau ; pastille 109), `B1-T1.jpg` (Zone 2 pavée de 5 panneaux, pastille 114, « Calcul prêt »), `B1-T2.jpg`, `B1-T3-retour.jpg`, `B1-T4-recharge.jpg`.
Lecture B1 : le document injecté n'a jamais eu de pose. À l'ouverture l'atelier pave le pan ACTIF (109, d'où « Modifications non enregistrées » sans geste) ; la Zone 2, jamais pavée, reste « non calculé » (le code ne pave que le pan actif ; un pan non actif ne se lit que par sa `geometry` enregistrée : `roofPro11/poseEnregistree.ts::poseAfficheeDuPan`). Activer la Zone 2 la pave pour la première fois (5) : la pastille additionne → 114. Aucun module de la Zone 1 n'a changé (empreinte identique T1 mémoire / T2 / T4).

## Fabrication B2 — même document injecté, VARIANTE : changement de pan par la carte de zone (bouton « Voir » de la carte Zone 2)

Cas : lead « E109 B lead B2 », calepinage **117**, import 200 (même `doc533.json`). Geste : clic `[data-area-select="area-2"]` (« Voir » sur la carte Zone 2) ; retour : « Voir » sur la carte Zone 1.

| fabrication | instant | pan | modules (serveur) | empreinte (serveur) | affichage | en-tête |
|---|---|---|---|---|---|---|
| B2 (117) | T0 | Zone 1 (active) / Zone 2 | — / — | sans-geometrie / sans-geometrie | « 109 panneaux · 77,39 kWc » / « — panneaux · non calculé » ; pastille 109 | Modifications non enregistrées |
| B2 | T1 après « Voir » Zone 2 | Zone 1 / Zone 2 | — / — (GET inchangé) | sans-geometrie / sans-geometrie | 109 / « 5 panneaux · 3,55 kWc » ; pastille 114 (déjà à +3 ms de la 1re mesure) | Modifications non enregistrées |
| B2 | T1 mémoire (corps POST /layout/) | Zone 1 / Zone 2 | 109 / 5 | b3e316b49fc7 / b4561698b2b7 | — | — |
| B2 | T2 GET | Zone 1 / Zone 2 | 109 / 5 ; `result.panels` 114 | b3e316b49fc7 / b4561698b2b7 | 109 / 5, pastille 114 | Enregistré à 18:12 |
| B2 | T3 retour « Voir » Zone 1 | Zone 1 / Zone 2 | 109 / 5 | idem | 109 / 5, pastille 114 | Modifications non enregistrées |
| B2 | T4 rechargement | Zone 1 / Zone 2 | 109 / 5 | idem | 109 / 5, pastille 114 | Enregistré à 18:12 |

Même résultat que B1, au module près (mêmes empreintes) : le geste « Objets du site » n'y est pour rien, c'est l'ACTIVATION du pan jamais pavé qui le pave. Écritures T0→T1 : seulement `PUT …/117/brouillon/`. Captures `B2-T0.jpg` … `B2-T4-recharge.jpg`.

## Fabrication B3 — même document injecté, ENREGISTRÉ une fois à l'ouverture (sans toucher la Zone 2), rechargé, puis clic ligne « Objets du site » de la Zone 2

Cas : lead « E109 B lead B3 », calepinage **118**. Pré-étape : ouverture stable (109, Zone 2 « non calculé ») → « Enregistrer le calepinage » → le corps envoyé porte Zone 1 = 109 (b3e316b49fc7) et Zone 2 SANS geometry → rechargement. C'est l'état qu'un utilisateur obtient en enregistrant sans jamais ouvrir le 2e pan.

| fabrication | instant | pan | modules (serveur) | empreinte (serveur) | affichage | en-tête |
|---|---|---|---|---|---|---|
| B3 (118) | T0 après rechargement | Zone 1 (active) | 109 (`result.panels` 109) | b3e316b49fc7 | « 109 panneaux · 77,39 kWc » | Enregistré à 18:14 |
| B3 | T0 | Zone 2 | — | sans-geometrie | « — panneaux · non calculé », aucun panneau dessiné | idem |
| B3 | T1 après clic ligne « Édicule … Zone 2 » | Zone 1 / Zone 2 | 109 / — (GET inchangé) | b3e316b49fc7 / sans-geometrie | 109 / « 5 panneaux · 3,6 kWc » ; titre « 109 panneaux · 77,39 kWc · 1 onduleur 5 kW / ne convient pas · non enregistré : 114 panneaux » | **Modifications non enregistrées** (aucun geste de pose) |
| B3 | T1 mémoire (corps POST /layout/) | Zone 1 / Zone 2 | 109 / 5 | b3e316b49fc7 / b4561698b2b7 | — | — |
| B3 | T2 GET après Enregistrer | Zone 1 / Zone 2 | 109 / 5 ; `result.panels` 114 | b3e316b49fc7 / b4561698b2b7 | 109 / 5, titre 114 | Enregistré à 18:16 |
| B3 | T3 retour (ligne Zone 1) | Zone 1 / Zone 2 | 109 / 5 | idem | 109 / 5, titre 114 | Modifications non enregistrées |
| B3 | T4 rechargement | Zone 1 / Zone 2 | 109 / 5 | idem | 109 / 5, titre 114 | Enregistré à 18:16 |

Ici le document ENREGISTRÉ change bien entre T0 et T2 : Zone 2 passe de « pas de pose » à 5 modules (b4561698b2b7), `result.panels` 109 → 114, Zone 1 intacte (même empreinte). Le seul geste entre les deux est « clic sur une ligne de la Zone 2 » puis « Enregistrer ». L'écran le dit honnêtement (« Modifications non enregistrées », « non enregistré : 114 panneaux » dans le titre, capture `B3-T1.jpg`) : ce n'est pas une modification silencieuse, c'est le PREMIER pavage d'un pan qui n'en avait jamais eu.
Écritures T0→T1 : `PUT …/118/brouillon/` seulement. Captures `B3-T00-pre.jpg`, `B3-T0.jpg` … `B3-T4-recharge.jpg`.

## Fabrication A — tout par l'écran (calepinage 119 « E109 A ecran — Casablanca »)

Préparation (scripts `fabA1.cjs`, `fabA3.cjs`, `fabA4.cjs`, `fabA5.cjs`, journaux `A1.json`… dans `e109/scripts/`) :
- A1 : lead « E109 A lead … » créé par la modale /crm/leads, nouveau calepinage, mode Expert, facture 900, formes de toit → Plat 20 × 10 → « Créer le toit » → 7 panneaux · 4,97 kWc (besoin issu de la facture : 7). Enregistrer → serveur Zone 1 = 7 modules, empreinte 729f2f1d920e.
- A2 : premier essai de tracé du 2e pan raté par moi (repère de carte différent à l'étape Toit) → page fermée sans enregistrer ; non retenu.
- A3 : étape Toit → « + Ajouter une zone » → 4 clics (800,400)(940,400)(940,580)(800,580) → Zone 2 « 44 panneaux · 31,24 kWc ». Enregistrer (18:23) → serveur Zone 1 7 / 729f2f1d920e, Zone 2 44 / 0528665d1946, `result.panels` 51. Rechargé : identique.
- A4 : Zone 1 active, « Ajouter un obstacle » dessiné DANS la Zone 2 + « Poser en série » 3 × 2 pas 1,2 → bandeau « 6 obstacles posés en trame (3 × 2, pas 1,2 m). 6 dépassent du pan : à régler. » (capture `A4-z2-b.jpg`) ; puis 1 obstacle dessiné dans la Zone 1. Enregistrer (18:27) → les 7 obstacles sont rattachés à la Zone 1 (pan actif), Zone 2 0 obstacle ; poses inchangées (7/729f2f1d920e, 44/0528665d1946).
- A5 : « Voir » Zone 2 (devient active, toujours 44, en-tête resté « Enregistré à 18:27 »), 1 obstacle dessiné dans la Zone 2 + série 2 × 1 → « Objets du site (9) ». Enregistrer (18:30), stabilité 20 s, pas de 2e enregistrement nécessaire (en-tête « Enregistré »), rechargement : serveur active = area-2, Zone 1 7 / 729f2f1d920e / 7 obstacles, Zone 2 44 / 0528665d1946 / 2 obstacles, `result.panels` 51. Aucune erreur console.

### A — geste « Objets du site » (parcours `parcours.cjs 119 objet A1`, JSON `scripts/A1.json`, captures `A1-T0.jpg` … `A1-T4-recharge.jpg`)

Attention : `scripts/A1.json` et `scripts/A2.json` ont écrasé les journaux homonymes des préparations fabA1/fabA2 (les chiffres de préparation ci-dessus viennent des sorties lues pendant la séance ; les captures `A1-1-toit.jpg`, `A1-2-pose.jpg`, `A2-*-trace.jpg` restent).
Pan actif à T0 = Zone 2 (enregistré ainsi). Geste : clic sur la ligne « Obstacle · 1,0 × 1,0 m · hauteur — · Non renseignée · Zone 1 ». Retour : ligne « Obstacle · 0,5 × 0,5 m · hauteur — · Non renseignée · Zone 2 ».

| fabrication | instant | pan | modules (serveur) | empreinte | affichage | en-tête |
|---|---|---|---|---|---|---|
| A (119) | T0 | Zone 1 / Zone 2 (active) | 7 / 44 ; `result.panels` 51 | 729f2f1d920e / 0528665d1946 | « 7 panneaux · 4,97 kWc » / « 44 panneaux · 31,24 kWc » ; titre 51 panneaux · 36,21 kWc | Enregistré à 18:30 |
| A | T1 après clic ligne Zone 1 (Zone 1 devient active) | Zone 1 / Zone 2 | 7 / 44 (GET inchangé) | 729f2f1d920e / 0528665d1946 | 7 / 44, titre 51 (dès la 1re mesure, puis 20 s stables) | Enregistré à 18:30 (inchangé) |
| A | T2 | — | 7 / 44 | idem | idem | « Enregistrer le calepinage » absent (rien à enregistrer) — pas de POST |
| A | T3 retour (ligne Zone 2) | Zone 1 / Zone 2 | 7 / 44 | idem | 7 / 44, 51 | Enregistré à 18:30 |
| A | T4 rechargement | Zone 1 / Zone 2 | 7 / 44 | idem | 7 / 44, 51 | Enregistré à 18:30 |

Écritures réseau T0→T1 : aucune (pas même de brouillon). Erreurs console : aucune.

### A — variante carte de zone (`parcours.cjs 119 carte A2`, `scripts/A2.json`, captures `A2-T0.jpg` … `A2-T4-recharge.jpg`)

Geste « Voir » sur la carte Zone 1, retour « Voir » Zone 2 : mêmes nombres et empreintes à T0, T1, T3, T4 (7 / 729f2f1d920e, 44 / 0528665d1946, 51), en-tête « Enregistré à 18:30 » tout du long, aucune écriture T0→T1, rien à enregistrer à T2.

## Conclusion : (c)

- **Non reproductible par l'écran (A)** : sur un calepinage fabriqué entièrement à l'écran (2 pans, 9 obstacles, enregistré, rechargé), changer de pan par une ligne « Objets du site » de l'autre pan OU par la carte de zone ne change ni la pose (empreintes identiques à T0/T1/T3/T4 pour les deux pans), ni l'affichage, ni l'en-tête (reste « Enregistré »), et n'écrit rien.
- **Reproductible sur le document injecté (B1, B2, B3)** : 109 → 114. Zone 1 ne bouge jamais (109, b3e316b49fc7 partout) : ce n'est PAS une pose modifiée en douce. Les 5 panneaux en plus sont le **premier pavage** de la Zone 2, qui n'en avait jamais eu (« — panneaux · non calculé » à T0, aucun panneau dessiné). Il se déclenche à l'activation du pan, quel que soit le chemin (ligne d'objet ou carte « Voir » : B1 = B2 au module près). L'écran le signale : en-tête « Modifications non enregistrées » et titre « … non enregistré : 114 panneaux ». Le serveur ne change qu'après « Enregistrer » (B3 : Zone 2 passe de « pas de pose » à 5 modules b4561698b2b7, `result.panels` 109 → 114).
- **Ce qui manque au document injecté** : `fabrique533.cjs` supprime `zone.geometry` (la pose enregistrée : `panels[]`, `count`, `kwc`) et `zone.result` de chaque pan. Un pan non actif sans `geometry` n'est jamais pavé tant qu'on ne l'active pas. À l'écran, un pan créé est activé et pavé tout de suite (A3 : Zone 2 → 44 dès le tracé), et il est enregistré avec sa `geometry`. Ce cas ne se produit donc pas par le chemin normal. Seuls l'import/injection (ou un document ancien sans `geometry`) le produisent.
- Ce n'est donc ni (a) au sens strict (le document ENREGISTRÉ change en B3 après Enregistrer), ni (b) (le changement est visible et annoncé « non enregistré » avant l'enregistrement, et il ne touche que le pan qui n'avait pas de pose).

## Observations annexes (prouvées à l'écran)

1. **Document injecté ouvert = déjà « Modifications non enregistrées »** (B1, B2 : en-tête à T0 avant tout geste). Cela vient du même premier calcul. En B3, une fois enregistré, l'en-tête redevient « Enregistré ». Captures `B1-T0.jpg`, `B3-T0.jpg`.
2. **Après le premier pavage, un simple retour sur l'autre pan remet « Modifications non enregistrées »** (B1, B2, B3 à T3, sans aucun changement de nombre ni d'empreinte). Rien de tel en A (T3 « Enregistré »). L'utilisateur se voit proposer d'enregistrer alors que rien n'a changé. Captures `B1-T3-retour.jpg`, `B3-T3-retour.jpg`.
3. **Même pose de 5 × 710 W affichée « 3,55 kWc » (B1, B2) puis « 3,6 kWc » (B3, T1)** sur la carte Zone 2. Les deux arrondis diffèrent selon le chemin, pour le même nombre.
4. **Obstacles dessinés dans le pan non actif rattachés au pan actif** (A4) : avec la Zone 1 active, un obstacle dessiné dans la Zone 2 puis « Poser en série » 3 × 2 donnent le bandeau « 6 obstacles posés en trame … 6 dépassent du pan : à régler », et les 6 obstacles sont enregistrés sur la Zone 1. La Zone 2 garde ses 44 panneaux, dessinés SOUS ces obstacles (capture `A1-T1.jpg` : carrés rouges au milieu des modules de la Zone 2, compte 44 inchangé). L'avertissement existe, mais le compte de la Zone 2 inclut des panneaux posés sur des obstacles visibles.

## Non fait / à vérifier

- Pas de crochet d'état mémoire e2e (E2E_HOOKS.md ne catalogue que des `data-testid`) : l'état « en mémoire » est lu dans le corps du POST `/layout/` envoyé par « Enregistrer », pas avant.
- A : la variante « Enregistrer à T2 » n'a pas pu être jouée, car le bouton n'existe pas quand rien n'est modifié (normal). Le GET T2 = T0.
- Je n'ai pas essayé de produire par l'écran un pan enregistré sans `geometry` (par ex. via un import, la duplication d'une zone, ou un document créé avant l'enregistrement de la pose). À vérifier si ce chemin existe en usage réel.
- Je n'ai pas vérifié pourquoi la Zone 2 du document injecté ne prend que 5 panneaux (10 obstacles, `neededAuto`) : je n'ai pas cherché si 5 est le bon pavage de ce pan.
- Les 2 obstacles de la Zone 2 posés en A5 (0,5 × 0,5 m) n'ont pas changé l'empreinte de la Zone 2 (0528665d1946 avant et après). Je n'ai pas vérifié à l'écran s'ils sont réellement dans le pan ou s'ils chevauchent des modules.
