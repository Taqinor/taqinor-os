# Critique lot 25 (a) : defauts-rejeux 04a5148eb, f599743c2 ; types-ecrans 040e6d827

Lecture seule, `git fetch -q origin` puis `git show` sur le worktree `suspicious-pasteur-9b857a`. Tests du frontend joués sur des archives (`git archive`) dans le scratchpad, avec une jonction vers `C:\dev\taqinor-nm-lot24\frontend\node_modules` (retirée ensuite par `cmd /c rmdir` ; la source existe toujours, `Test-Path ...\.bin\vitest` = True).

## A1. 04a5148eb : un plan relu ne dit plus « pas non mesurable » (verdict : ok)

Code : `surfacePose.js::champAvecPasConnu` + `useSurfacePose.js` (enveloppe `placeurVu`).

- **Un cas où la phrase est VRAIE est-il masqué ? Non.** `champAvecPasConnu` ne filtre que si `Number.isFinite(pas)`. Un champ à une seule rangée est enregistré avec `rowPitchM = pasMesure(rangees) ?? _pasRecharge` (`surfacePose.js:141`), et `pasMesure([{y0:1}])` vaut `null`. Relu, `_pasRecharge` vaut donc `null` et la phrase reste. Exécuté (`node chk.mjs` sur le `surfacePose.js` de la branche) :
  `relu une rangée (rowPitchM null): {"pasInterRangeeM":null,"nonMesure":["pas inter-rangées non mesurable (moins de deux rangées posées)","autre"]}`.
- **Le pas affiché vient-il bien du plan relu, sans état partagé ? Oui.** `pasConnu` (`useSurfacePose.js:173`) est la même expression que le `pas` affiché par `ModeTerrain.jsx:205` et `Ombriere.jsx:119` : `pasMesure(plan.rangees) ?? reponse?._pasRecharge ?? null`. Elle est calculée au même rendu, à partir du même `reponse`. `reponse` est remplacé à chaque `choisirSurface` (`reponseDepuisSurface(surface)`), remis à `null` par `nouvelleSurface` et quand une entrée change (`majChamp`), puis remplacé par la réponse fraîche de `poser`, qui n'a pas de `_pasRecharge`. Il n'y a pas de module global ni de cache.
- **Effet de bord de `pasInterRangeeM` reporté sur le champ.** `vueDuChamp` passe ce pas à `planVue2D`. Or la cote du pas exige `yRangees.length >= 2` (`ModeTerrain.helpers.js:237`), et un plan relu n'a pas de rangées : aucune cote n'est inventée. L'enveloppe ne garde que `nomPlaceur`, mais le placeur chargé n'a de toute façon que cette clé (`useSurfacePose.js:62`).
- **Le préfixe filtré est exactement celui du vrai placeur** : `scene3d.ts:2971` pousse `'pas inter-rangées non mesurable (moins de deux rangées posées)'`.
- **Les tests rougissent-ils sans le correctif ? Oui, les deux.** Copie `sans` = archive de la branche avec `useSurfacePose.js` ramené à `04a5148eb^`. Commande : `vitest run ombriere.test.jsx mode_terrain.test.jsx -t "plan relu"`.
  - Sans le correctif, 2 échecs :
    - terrain : `AssertionError: expected 'pas inter-rangées non mesurable (moin…' not to match /pas inter-rangées non mesurable/` ;
    - ombrière : `expected 'pente du terrain non renseignée : ter…' not to match /pas inter-rangées non mesurable/`.
  - Avec le correctif : `Tests 2 passed | 97 skipped`.
  - Les deux fichiers complets avec le correctif : `Test Files 2 passed (2) / Tests 99 passed (99)`.

## A2. f599743c2 : adresse SAND2013-3880P pour salissure, indisponibilité et câbles CC (verdict : ok)

- **La note de recherche** (`git show origin/lot25/defauts-rejeux:docs/audits/l5-calepinage/controles/R-pertes-par-defaut.md`) relie bien les trois valeurs à ce document :
  - l.20 : « Le tableau Sandia SAND2013-3880P (https://www.osti.gov/servlets/purl/1661115, lu en local, colonnes difficiles à séparer) donne 3,0 % pour PVsyst 6.02 » ;
  - l.40 : « Sandia SAND2013-3880P : « System Unavailability 2% at 7.30 days/yr » pour PVsyst 6.02 » ;
  - l.46 : « PVsyst 6.02 (SAND2013-3880P) : fraction de perte CC globale 1,5 % à STC ».
- **Adresse ROUVERTE en lecture seule.** `curl -sSL https://www.osti.gov/servlets/purl/1661115` renvoie `200 application/pdf 129254` octets, un PDF de 4 pages. Après `pdftotext -layout`, dans le bloc PVSyst 6.02 :
  - l.59-60 : `1.5%` / `Global Wiring Loss fraction at STC` ;
  - l.124 : `System Unavailability 2% at 7.30 days/yr (3 periods)` ;
  - l.205-208 (ligne Soiling) : `Yearly or Monthly Loss Factors` / `3.0%` puis `0.0%` / `V5: DC Array Loss`, `V6: Irradiance Loss` / « Completely depends on the situation. Default value doesn't make sense. »

  La règle « la source citée imprime la valeur » est donc tenue pour les trois lignes. Les anciennes adresses ne l'étaient pas, d'après le commit et les lignes 24, 41 et 45 de la note.
- **Faut-il la mention « supposée » ?** Elle est déjà dans chaque `reference` (« valeur de départ SUPPOSÉE … (D-ACAL-82) »). D-ACAL-82 (`decisions.yml:5545`, réponse `valeurs_recherchees`) demande « chacune affichée « supposé » avec sa source ». L'`url` désigne le repère publié, pas une justification de la valeur. Rien à ajouter.
- **contract_samples** : `apps/calepinage/contract_samples/calepinage_profil_depart.json` garde les anciennes adresses (l.26, 69, 80). Les tests qui le lisent ne comparent pas les valeurs :
  - `test_cal223_contrats.py::test_forme_du_profil_de_depart` vérifie les clés et `url.startswith('https://')` ;
  - `test_profil_de_depart` → `_comparer` compare des ensembles de clés.

  La CI ne rougit donc pas. Le nouveau test `test_calx145_parametres_simulation.py::test_url_des_trois_pertes_est_la_page_qui_imprime_la_valeur` fixe l'URL et la mention `SAND2013-3880P` ; les trois `cle` existent bien dans le JSON (l.67, 108, 118). NON EXÉCUTÉ : Django absent de l'hôte.

## B. 040e6d827 : typage seul (verdict : ok, sans changement de comportement)

- **Diff ligne à ligne.** `mapDraw.ts::opacityPropFor` : seule la signature change. Le `switch` n'est pas touché et rend exactement les 5 littéraux déclarés, ou `null`. `context.ts::Ctx.horizonProfile` : seul le type change, de `HorizonPoint[] | null` à `HorizonProfile | null`. `git diff --stat origin/main...origin/lot25/types-ecrans` : 2 fichiers, +4/−2.
- **Lecteurs de `ctx.horizonProfile`** (grep) :
  - `shadingUi.ts:1037` lit `ctx.horizonProfile?.points`. Avec l'ancien type, `.points` n'existait pas ; il devient valide.
  - `shadingUi.ts:1077` affecte un `HorizonProfile | null` : conforme.
  - `roof-tool-pro11.ts:1941`, `roof-tool-pro11.ts:4241`, `hydratation.ts:160` et `harnaisDocument.ts:68` passent tous par un `as` (respectivement `as unknown as`, `as SerializeMeta['horizonProfile']`, `as unknown as`, `as never`) et restent compatibles.
  - `mapDraw.ts:599` passe `prop` à `setPaintProperty` : compatible.
- NON VÉRIFIÉ : `tsc` / `astro check` d'`apps/web` n'a pas été lancé (pas de modules d'`apps/web` disponibles sans npm). La conclusion repose sur la lecture.

## FACULTATIF (hors justesse)

1. `champAvecPasConnu` traite un pas de 0 comme connu. Exécuté : `relu rowPitchM 0: {"pasInterRangeeM":0,"nonMesure":["autre"]}`. Le seul écrivain de `engine.rowPitchM` est `documentSurfacePose`, qui ne peut écrire 0 (`pasMesure` rend `null` si ≤ 0), donc le cas est hypothétique. Une garde `pas > 0` alignerait la fonction sur `pasMesure`.
2. Dans le tableau SAND, la ligne Soiling de PVsyst imprime `3.0%` puis `0.0%`, à côté de « V5: DC Array Loss / V6: Irradiance Loss » et de « Default value doesn't make sense ». Le 3,0 % pourrait donc être la valeur V5 et le 0,0 % celle de V6. Le texte de `reference` (« 3,0 % dans PVsyst 6.02 », antérieur au commit) mériterait « (PVsyst V5.64/6.02, colonnes ambiguës) ». La valeur servie reste SUPPOSÉE et elle est bien imprimée.
3. `contract_samples/calepinage_profil_depart.json` montre encore les trois anciennes adresses. Ce n'est pas faux au sens du test, mais l'exemple a vieilli.

A REPRENDRE: AUCUN
