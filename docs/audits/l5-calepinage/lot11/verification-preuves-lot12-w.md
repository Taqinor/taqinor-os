# Vérification indépendante des preuves P20 (lot 12, relecture w) — 2026-12-05

Objet : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P20.md`, captures et scripts `C:/dev/taqinor-pile-revue/tmp/preuves/P20/`.
Tête lue : `dev-lot13` = 2ef52d70a ; la pile sert 2a28c75b2 (ancêtre, `git merge-base --is-ancestor` : oui).
`git diff --stat 2a28c75b2 HEAD` : `brouillon.js`, `brouillonServeur.js`, `RepriseVisite.jsx`, `51-etape-toit.css`, `EtapeToit.jsx` inchangés ; `poseSurfaces.ts` change (+11, `prochainRang`, fenêtre des pans gardée visible). Les verdicts ACAL1345, ACAL1411, ACAL1442, ACAL1445 valent donc pour la tête ; ACAL1412 doit être joué sur une pile qui sert la tête.
Lecture seule, aucun fichier produit modifié. Rejeu en lecture seule sur la pile (aucune écriture) : onglet reprise de 303 déplié, GET `releve-visite/` de 303, GET `layout/` de 213, 273 et des calepinages 262 à 311. Scripts et sorties : `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/w/` (`a.mjs`, `b.mjs`, `api.json`, `w_303_tableau.png`).

## Constats bloquants

1. **Le tableau de comparaison affiche « non relevé » pour des mesures que la visite a bien relevées** (ACAL1411, tête). Qui le voit : le commercial, onglet « Reprise de la visite », toit à plusieurs pans. Où : `frontend/src/features/calepinage/atelier/RepriseVisite.jsx::EcartsAvecVisite`, cellule Écart : `typeof l.ecart === 'number' ? … : (l.mesure === 'orientation' ? '—' : 'non relevé')`. Preuve : rejeu `a.mjs` (clic sur le bouton du bandeau), sortie `Pente 30° — non relevé Longueur 12.4 m — non relevé Largeur 8.6 m — non relevé Orientation sud — —`, capture `w_303_tableau.png` ; le serveur sert pourtant `motif: "pans à rapprocher à la main"` sur les 4 lignes (`api.json`, GET `calepinages/303/releve-visite/`). Le relecteur P20 ne l'a pas vu : il n'a pas déplié le tableau, et « le tableau garde les valeurs » a été lu sur la liste « Mesures relevées sur le toit », un autre bloc. Correction la plus petite : `: (l.motif ?? (l.mesure === 'orientation' ? '—' : 'non relevé'))`. C'est le motif servi, sans second libellé. La ligne servie avec `visite: null` porte déjà `motif: 'non relevé'` (`reprise_visite.py::_ligne`), donc l'assertion ACAL527 de `RepriseVisite.test.jsx` (« non relevé ») tient.

## A. Tâches dites PROUVEE

### ACAL1345 — COCHABLE AVEC RÉSERVE (sur la trace, pas sur le produit)
| clause (ligne 1511 du plan) | tenue ? |
|---|---|
| Given un document à trois pans | oui : `ob_296.json` « 3 zones enregistrees » ; capture `o3b_0.png` : Zone 1, Zone 2, Zone 3 dans la liste ; `layout/` de 296 rejoué : `area-2`, `area-3`, `area-4` |
| When pan 2, puis 3, puis retour au 1 | oui, avec un passage de plus. `o2.mjs` alterne `last()`/`first()` : ordre réel 2, 1, 3, 1. Captures `o3b_0` (Zone 2 active), `o3b_2` (Zone 3 active), `o3b_3` (Zone 1 active) ouvertes |
| Then l'état reste « Enregistré » | oui : « Enregistré à 03:41 » dans l'en-tête des 4 captures. Ce point est discriminant. L'en-tête est relu toutes les 1,5 s (`ToitureDesign.jsx`, `setInterval(... sceneEstModifiee(), 1500)`) sur `empreinteSansVue`, la même empreinte que le brouillon (`hacher: empreinteSansVue`, l. 492). Le clic « Voir » est un `pointerdown`, donc un geste (`ui/suivreGestes.js::EVENEMENTS_DE_GESTE`) |
| Then aucun brouillon écrit, 0 PUT/POST/PATCH | 0 compté (`ob_296.json` : `reqs` après clics `[]`). Ce comptage seul ne pouvait PAS échouer : le sondage de repli tourne toutes les 4 s et attend un document stable entre deux tics (`brouillon.js::sonder`, `PERIODE_SONDAGE_REPLI_MS = 4000`). Or chaque état n'a duré que 2,5 s, et le script relève puis ferme 2,5 s après le dernier clic. La trace dit « 8 s après les clics » : c'est faux, les 8 s d'attente précèdent les clics (`o2.mjs`) |
| fini quand : un test à trois pans sans PUT | oui : `node --test --test-name-pattern=ACAL1345 src/features/calepinage/brouillon.test.mjs` → `pass 1, fail 0` |
| Persistance : document inchangé, rouvrir ⇒ mêmes pans | inchangé : aucune écriture `layout/` après la référence. Réouverture non rejouée |
Geste pour lever la réserve : même script `o2.mjs`, `await page.waitForTimeout(10000)` après le 4e clic, avant de relever `reqs` ; attendu `[]`.

### ACAL1411 — RÉSERVE (non cochable en l'état)
| clause (ligne 1557) | tenue ? |
|---|---|
| Given visite validée à 30°, toit de deux pans à 22° | équivalent : 303 a deux zones (`layout/` : `area-2`, `area-3`) ; la visite indique 30° (capture `t_reprise_303.png`). Les 22° ne sont pas lus sur 303. Ils sont lus sur 298, créé par le même geste « 2 pans » (`q3_env_light.png` : « Inclinaison 22° »). Sans effet : `_ecarts_visite_dessin` passe par la branche `len(pans) > 1`, quelle que soit la pente |
| Then bandeau « Comparaison à faire à la main » | oui (`t_reprise_303.png` ouverte) |
| Then « : ce toit a deux pans, la visite n'a qu'un jeu de mesures » ; fini quand « … : deux pans » | NON : à l'écran, « Motif : pans à rapprocher à la main ». Voir l'analyse ci-dessous |
| Then le tableau garde les valeurs de la visite | colonne Visite : oui (30°, 12.4 m, 8.6 m, sud). Colonne Écart : « non relevé », ce qui est faux (constat bloquant 1). Vu par mon rejeu, pas par P20 |
| Then « Aucun écart mesurable » absent | oui (texte de l'onglet, `t_303.json`) |
Le 404 sur `reprise-visite/` s'explique : l'écran lit `calepinages/<id>/releve-visite/` (`frontend/src/api/calepinage/projet.js::releveVisite`), qui rend 200 avec les 4 lignes à motif.

**La phrase manquante est-elle un défaut de la tête ?** Ce n'est pas un défaut de l'écran : c'est une contradiction du plan. La tâche impose « aucun second libellé côté client » et l'emploi du `motif` servi. Or le motif servi a toujours été `'pans à rapprocher à la main'` (`backend/django_core/apps/calepinage/services/reprise_visite.py::MOTIF_PANS_A_RAPPROCHER`, l. 138 ; échantillon `calepinage_releve_visite.json` l. 427-454 ; `test_calx364_reprise_visite.py` l. 551). Le « Then » prête au motif servi une phrase qu'il n'a jamais portée. Si le libellé du plan est voulu, la correction la plus petite se fait côté serveur, dans `_ecarts_visite_dessin` : `motif=f"ce toit a {len(pans)} pans, la visite n'a qu'un jeu de mesures"` (le nombre doit être compté, « deux » en dur serait faux à 3 pans). Elle demande aussi de réaligner les 4 lignes de l'échantillon, `test_calx364` l. 551 et `RepriseVisite.test.jsx` l. 274. C'est à arbitrer et à écrire dans le plan. Ensuite, recocher après correction du constat 1.

### ACAL1442 — NON COCHABLE (preuve partielle)
| clause (ligne 1666) | tenue ? |
|---|---|
| Given 1931 à deux pans, Expert, 1440 × 900 | équivalent : 298 (clair) et 299 (sombre), toits « 2 pans » créés à l'écran |
| « Retrait d'acrotère » n'écrase plus sa valeur 0,5 | NON vu en capture. `q3_acrotere_light.png` et `q3_acrotere_dark.png` montrent « Relevé d'acrotère (m) », un autre champ, vide : le sélecteur `input[id*=acrotere]` a pris le premier champ trouvé. La valeur 0,5 ne vient que d'une lecture DOM (`q_light.json` : label 308×69, champ 25 px plus bas, `val=0.5`), mesurée hors écran (y = −443) |
| étiquettes au-dessus des champs | PARTIEL : « Largeur », « Longueur », « Rotation » et la ligne Hauteur sont au-dessus (`r_liste_light.png`, `q3_acrotere_*`). Mais « DÉBORD (M) » et « ACCÈS SOLAIRE MINIMAL (%) » sont À GAUCHE de leur champ (`q2_expert_light.png`, `q2_expert_dark.png`), comme « Gabarit réglementaire » (`q3_env_*`). Aucun ne recouvre sa valeur. La trace affirme « libellés au-dessus » sans réserve |
| quatre boutons d'environnement sur deux lignes, dans le panneau | oui, en clair et en sombre (`q3_env_light.png`, `q3_env_dark.png` ouvertes ; `q_*.json` : 150×60, x de 1078 à 1386). « Tout effacer » est séparé d'« Ajouter un obstacle » |
| totaux sans chevauchement | NON vu : aucune capture du bloc « TOTAL — TOUTES LES ZONES » avec ses valeurs kWh/an et MAD/an |
| boutons de la liste des pans ≥ 44 px, sans chevauchement | clair : oui à l'œil (`r_liste_light.png` : Appliquer, Verrouiller, Voir, ×). Les mesures de `r.mjs` sont restées dans la console, sans fichier. Sombre : aucune capture (`q3_liste_dark.png` est identique octet pour octet à `q3_env_dark.png`, `cmp` : même fichier ; idem en clair) |
| Preuve en direct : captures à côté de `maquettes-v2/Main.dc.html` | non faite |
Geste : sur 298/299 en Expert, `scrollIntoView` du label dont le texte contient « Retrait d’acrotère », puis capture en clair et en sombre. Faire de même sur « TOTAL — TOUTES LES ZONES » une fois la production affichée (calepinage enregistré, puis simulation), et sur la liste des pans en sombre. Mesurer les `getBoundingClientRect` des totaux et l'enregistrer dans un fichier. Trancher enfin si « Débord » et « Accès solaire minimal » doivent passer au-dessus.

## B. Tâches NON-JOUEE : montage minimal

### ACAL1412 (pile qui sert la TÊTE : `poseSurfaces.ts` a changé depuis 2a28c75b2)
Aucun tracé à la souris n'est nécessaire. `retirerPanDeTrace` retire tout pan actif qui a sa « × » (`poseSurfaces.ts::retirerPanDeTrace`), et « + Ajouter une zone » puis « Créer le toit » pose un pan neuf actif, le même geste que `o2.mjs`.
1. Lead neuf sans devis (`mkL`) et calepinage par l'API, comme `q.mjs`.
2. En Guidé, Plat, 12,4 × 8,6, « Créer le toit » : c'est la Zone 1.
3. En Expert, cliquer `#rp9-add-area`, saisir des dimensions de 183 m² (Plat, 15,25 × 12), puis « Créer le toit ».
4. Choisir « Champ au sol » dans `[data-pose-genre]`, puis cliquer `[data-pose-enregistrer]`.
5. Relever : `#rp9-status` (attendu : « Le tracé est devenu la surface … — Annuler le défait. »), la liste des pans (Zone 1 seule) et la liste des surfaces.
6. Étape Documents : la phrase « Le devis chiffre : Zone 1 (n) + Champ au sol 1 (m) = n+m modules », soit 2 termes.
7. Cliquer `[data-pose-annuler]` : le pan revient. Refaire l'étape 4, « Enregistrer le calepinage », rouvrir : deux surfaces au document (`GET layout/`).
8. « Générer » : chiffrer n+m sur un lead jetable, sans envoyer le devis.
Les nombres 6, 50 et 56 du plan dépendent de la géométrie du lead d'origine. Il faut juger la structure : deux surfaces, une seule addition, pas de terme pour le pan de tracé.

### ACAL1445
Les captures existent déjà : `q1_guide_light.png` et `q1_guide_dark.png`, ouvertes. On y voit la bulle « Contour tracé », la boussole dans la carte de pente et sous la pile de zoom, le bloc « Soleil 20 décembre · 12 h », la pastille de fond « À confirmer », « Je ne la connais pas » sur une ligne, et aucun panneau dessiné à l'étape Toit en Guidé. Il manque la paire :
1. Rendre `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html` et `ToitSombre.dc.html` à 1440 × 900 avec Playwright (`page.goto('file:///…')`, capture).
2. Poser chaque capture à côté de `q1_guide_light.png` / `q1_guide_dark.png`.
3. Rendre FIDÈLE, PROCHE ou ÉLOIGNÉ par paire, avec la liste des écarts.
4. Vérifier que la bulle disparaît après le déplacement d'un coin (glisser une poignée, nouvelle capture).
1931 et 1943 sont absents : un toit « 2 pans » fait à l'écran suffit pour l'étape Toit.

## C. Le calepinage dupliqué aux surfaces absurdes

Observation confirmée : `c_273_panel.txt` montre, pour 273 (« … (copie) (copie) »), « Surface : ~742 741 138 324 m² » et des pans de 742 741 138 324 m² et 729 963 208 352 m².
La duplication n'est pas en cause : l'objet source était déjà abîmé.
- Selon `roof_layout_v2.schema.json`, `zones[].vertices` est en `[lng, lat]`. Son `exemple` a pourtant des pans en `[[0,0],[10,0],[10,6],[0,6]]` et `[[0,8],…,[0,14]]`, soit 10° × 6° de longitude et de latitude, alors que l'`outline` du même exemple est bien géographique (`[33.5,-7.6]…`).
- Cet exemple est posté tel quel par `frontend/e2e/calepinage-mesures-ecran.spec.js::calepinageParApi(…, { layout: true })`. C'est d'où viennent les calepinages « ACAL989 Toit … » (et « ACAL1442 Toit »).
- 213 (« ACAL989 Toit … (copie) », créé à 00:41 UTC sur un lead d'une autre preuve, avant le premier script P20 ; la trace le range à tort dans ses « Objets créés ») et 273 ont les mêmes pans, à une translation près : `[[0.0166,0.0731],[10.0251,0.0731],[10.0251,6.0731],[0.0166,6.0731]]` (GET `layout/`, `b.mjs`). C'est la translation vers le lead cible de `services/variantes.py::dupliquer` (D-ACAL-15). L'étendue n'est pas modifiée.
- Ordre de grandeur attendu pour 10,0° × 6,0° près de l'équateur : 1,113·10^6 m × 0,667·10^6 m ≈ 7,42·10^11 m², ce qui correspond à l'affichage.
Le calepinage source n'a pas été retrouvé (ids 150 à 212 balayés) ; la conclusion repose sur l'identité des pans de 213 et de 273 avec l'exemple translaté.

## Ce qui n'est pas couvert
Réouverture de 296 non rejouée. Pente de 303 non lue directement. Pas de rendu des maquettes. ACAL1412 non joué.

## OPTIONNEL (hors verdict)
- L'exemple du contrat `roof_layout_v2.schema.json::exemple` porte des pans hors repère géographique, et le serveur accepte ce document. Les gardes e2e ACAL989 et ACAL1442 jugent donc l'écran sur une géométrie de 7·10^11 m². Pour un exemple contractuel, des pans en degrés autour de `pin` seraient plus sûrs.
- Le libellé de la trace P20 sur ACAL1345 (« 8 s après les clics ») est à corriger.
