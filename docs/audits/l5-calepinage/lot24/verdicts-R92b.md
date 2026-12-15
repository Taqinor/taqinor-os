# Verdicts R92b (vérificateur neuf, 15/12/2026)

Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-15/preuves-R92b.md` (+ `captures-R92b/`). Code servi : `b41ddcea3`. Ce worktree (HEAD `014686d35`) est un ANCÊTRE de `b41ddcea3` : tout le code a été lu par `git show b41ddcea3:<chemin>`, rien n'a été exécuté sur la pile. Aucun test lancé (machine chargée ; un test lu n'est pas un test vu vert).
Captures ouvertes : `1425-terrain-609.png`, `1425-terrain-609-b-contour.png`, `1425-terrain-609-c-resultats.png`, `1549-609.png`, `1280-sombre-defaut.png`, `1280-clair-focus.png`. Sorties de la pile relues : `C:/dev/taqinor-pile-revue/tmp/preuves/R92b/t1425.cjs`, `t1425b.cjs`, `t1549_609.json`.
Textes des tâches : plan à `b41ddcea3`, l.1714 (1625), 722 (404), 1202 (701), 1436 (1280), 1649 (1425), 1709 (1549). Mission : `lot22/missions-R92-suite.md` l.31-50.

## Par tâche, clause par clause

### ACAL1625 — motif d'absence des pertes usuelles (API seule)
- « etapes porte une bande citée… OU le motif nomme chaque page essayée et pourquoi elle ne sert pas » : PROUVÉE par la trace (668 : `etapes {}`, `total null`, 9 pages PVsyst sous « pages lues, sans bande applicable », HelioScope sous « non lue (refus du site) »). Le fichier servi compte exactement 10 URL (9 PVsyst + HelioScope, compté sur `data/plages_usuelles.json` à `b41ddcea3`) : cohérent avec la trace. Réserve : la trace abrège la liste (« <9 pages PVsyst> ») et le JSON n'est pas archivé (scratchpad du relecteur).
- « jamais un chiffre sans page » : PROUVÉE (aucune bande servie, total nul).
- Code : `plages_usuelles.py` inchangé depuis `baa46be67` (06/12 05:07, ancêtre de `b41ddcea3`) ; 668 simulé après (06/12 14:50).
- Test nommé lu : `backend/django_core/apps/calepinage/tests/test_calx141_contrat_cascade.py::PlagesTest::test_motif_absence_dit_vrai_source_par_source` (assert sur le fichier RÉEL `charger()` : HelioScope sous « non lue (refus du site) », jamais avant ; PVsyst côté « lues »). Non vu vert par moi.
- **Verdict : avec test nommé `test_calx141_contrat_cascade.py::PlagesTest::test_motif_absence_dit_vrai_source_par_source`.**
- Observation (pas une clause) : les résultats stockés avant `baa46be67` (627, 608, 604, 602) servent encore « HelioScope lue » à l'API (voir défauts).

### ACAL404 — profil de départ (données), relecture de 100 % des URL
- Fini quand « chaque clé du registre dans `valeurs` OU `sans_source`, une fois » : PROUVÉE (trace : 64 + 12 = 76 clés, 16 + 60 lignes ; recompté à `b41ddcea3` : 16 `valeurs`, 60 `sans_source`) ; test lu par lot22-g : `test_calx145_parametres_simulation.py::ProfilDepartFichierTest::test_acal404_chaque_ligne_lisible_sourcee_et_comptee_une_fois`.
- Preuve en direct « une seconde lane relit 100 % des URL et signale tout écart » : PROUVÉE (13 URL de `valeurs`, 15 phrases sur 15 retrouvées, écarts dits). Contre-épreuve par moi : `https://elib.dlr.de/189135/` imprime bien « 1.95 % for … PV » (curl) ; « Benguerir » n'y figure pas (0 occurrence). Page PVsyst Uc/Uv non relisible par mon curl (texte non extrait) : unité non revérifiée par moi.
- Les quatre écarts soulevés, jugés pour la justesse :
  1. Unité « W/m³sK » au lieu de « Ws/m³K » : ÉCRITURE FAUSSE de l'unité, mais la tâche exige « l'unité du registre » et le registre la porte telle quelle (`services/parametres_cles.py` l.117 : `'W/m²K et W/m³sK'`) ; valeur servie Uv = 0 : aucun chiffre ne change. Défaut à ouvrir sur le registre, pas sur ACAL404.
  2. « Benguerir » absent de la page citée : lieu, pas un chiffre ; la source de recherche (`controles/R-pertes-par-defaut.md` l.22-24) le rattache au Green Energy Park. Pas une clause.
  3-4. Références sans adresse (PVsyst 6.02 / SAND2013-3880P, PVWatts v5) et salissure 3 % alors que la page citée donne 1,95 % : les CHIFFRES ne sont pas faux ni inventés — 3 %, 2 %, 1,5 % / 1 % sont exactement les valeurs ACCEPTÉES par le fondateur (`docs/audits/decisions.yml` D-ACAL-82, l.5557 : « salissure 3 %… indisponibilité 2 %… câbles 1,5 % + 1 % ; chacune affichée « supposé » avec sa source »), écrites par ACAL1968 (`eba304023`, 23/11), postérieures à ACAL404 (20/11) et dites « SUPPOSÉE » dans `reference`. En revanche la SOURCE est mal attribuée : pour `salissure_mensuelle_pct`, `indisponibilite_forfait_pct`, `ohmique_dc_conception_pct`, le champ `url` désigne une page qui N'imprime PAS la valeur servie, et la page qui la porte (SAND2013-3880P, docs.nlr.gov 62641.pdf) a une URL dans `controles/R-pertes-par-defaut.md` l.13, 19-20 mais pas dans le JSON. Relève de D-ACAL-82 / ACAL1968 (« avec sa source »), pas d'une clause d'ACAL404 (dont la règle « recopier la valeur de la page » est remplacée pour ces clés par la décision) : défaut à ouvrir.
- **Verdict : sans réserve** (fini quand et preuve en direct joués ; les écarts sont des défauts d'autres pièces, ci-dessous).

### ACAL701 — plages usuelles (données), seconde lecture de 100 % des URL
- « chaque bande a url et date » : PROUVÉE (1 bande `lid`, url lid-loss, date 2026-11-26, citation retrouvée mot pour mot par la trace).
- « chaque nom d'étape existe dans `ORDRE_ETAPES` » : PROUVÉE (25 noms ; recompté à `b41ddcea3`).
- Preuve en direct « 100 % des URL relues » : PROUVÉE (10 URL distinctes au fichier, les 10 traitées par la trace).
- Then « pour chaque étape de la cascade… étape par étape… sinon l'étape va dans `sans_bande` avec le motif » : CONTREDITE pour `optimiseur` : `services/chaine_pertes.py::ORDRE_ETAPES` l.125 porte `'optimiseur'` (ajouté le 22/11 par `6367534ea`) ; `data/plages_usuelles.json` (réécrit le 26/11 par `9a889d47b`/`39c1d0ef5`, donc APRÈS) n'a ni bande ni entrée `sans_bande` pour lui (liste lue : 24 entrées, pas d'`optimiseur`). Le test ne le voit pas : `test_plages_usuelles_donnees.py::PlagesUsuellesDonneesTest::test_au_plus_une_bande_par_etape` ne vérifie que `len(etapes) <= len(ORDRE_ETAPES)`, aucun test n'exige bandes ∪ sans_bande = ORDRE_ETAPES.
- **Verdict : non cochable — l'étape `optimiseur` n'a ni bande ni motif `sans_bande` ; geste : ajouter l'entrée motivée (page lue ou motif) et un test « chaque étape de ORDRE_ETAPES est dans exactement une des deux listes », puis relire cette seule URL.**

### ACAL1280 — pièces de la coque
- « cinq pièces en un seul fichier » : vu dans le code (`atelier/coque/primitives.jsx` : `Tuile`, `Indicateur`, `CarteFlottante`, `Segmente`, `BoutonOr`/`BoutonMarine`).
- « aucune couleur littérale » : non jouée par la trace ; `50-coque-atelier.css` à `b41ddcea3` : 0 occurrence `#hex` / `rgb(` (grep) ; `themeAtelier.test.mjs` (lot22-g) non vu vert.
- « testées au clavier », focus visible, Entrée / Espace, pastille non focalisable : PROUVÉS en clair par la trace (`1280-clair-focus.png` ouverte) ; anneau en sombre NON remesuré.
- « tailles de texte parmi 12/14/16/20/28/40 px » : CONTREDITE : `.cal-segmente > button { font-size: 0.8125rem }` (CSS l.144 = 13 px) ; `.cal-bouton-or-plein` / `-grand` `font-size: 0.9375rem` (l.179, l.184 = 15 px), ce 15 px étant imposé par ACAL1803 / ACAL2002 (maquette v2) : conflit de spécification entre tâches, à trancher.
- « ≥ 44 × 44 px » : boîtes de 32 / 38 / 40 px (CSS l.137, 146, 200) ; la cible de 44 px est un choix explicite par `::before` transparent (l.147-151, 200-201). Recevable en principe (la zone du pseudo-élément est cliquable comme le bouton), mais non vérifiée au clic et portée par aucune assertion.
- « deux thèmes » : mesures identiques clair / sombre (trace) ; tuile de choix : 0 occurrence, NON JOUÉE.
- **Verdict : non cochable — tailles 13 px et 15 px hors de l'échelle du Then (conflit avec ACAL1803 à trancher : amender l'échelle d'ACAL1280 ou la CSS) ; tuile non jouée ; focus en sombre non mesuré.**

### ACAL1425 — onglet Terrain, champ enregistré depuis un contour tracé
- Given : 609, surface `sol-1` à `vertices` (marqueur persisté du tracé, `ModeTerrain.jsx` l.231-236) ; « Enregistrer le contour tracé » non rejoué (objet existant, admis par la mission).
- « la surface est reconnue (« Champ enregistré — contour tracé, N m² ») » : VUE (`1425-terrain-609-b-contour.png` : « Champ enregistré — contour tracé, 166 m². Largeur et profondeur ne s'appliquent pas… ») ; MAIS CONTREDITE dans le même onglet : « Taux d'occupation non calculable » et « taux d'occupation non calculable (surface du terrain manquante) » (`1425-terrain-609-c-resultats.png`). Cause lue : `ModeTerrain.jsx` l.206-209 : `aire` ne vient QUE de largeur × profondeur ; la surface reconnue `contourTrace` (l.233) n'est passée ni à `tauxOccupation` ni à `construireChampPose({ aireTerrainM2 })`. C'est le constat même de la tâche (« l'onglet Terrain ne relit pas cette surface »), dans le fichier et la zone qu'elle change : DANS les clauses.
- « ses modules » : « 40 modules posés (moteur) », 28,60 kWc ; cohérent avec l'en-tête (46 panneaux dont 6 sur le toit visibles) : vu.
- « Lire la pente du relief » actif : VU (capture b) ; champs largeur × profondeur vides, sans contradiction avec la phrase : VU.
- Persistance « l'onglet ne réécrit pas le contour » : affirmée (`t1425.cjs` compare les deux `GET layout/` : `ap===ap2`), aucune requête d'écriture ; mais `layout_avant_609.json` annoncé sous `tmp/preuves/R92b/` n'y est PAS (le script l'écrit dans son dossier courant) : comparaison recopiée, non archivée.
- Test nommé lu : `ModeTerrain.test.jsx::ModeTerrain — champ enregistré depuis un contour tracé (ACAL1425)::la surface tracée est reconnue…` (mention + relief actif) : ne porte pas le taux ni l'aire.
- Contradiction (1) (« 2,4 m — pas inter-rangées (mesuré sur le plan) » contre « pas inter-rangées non mesurable (moins de deux rangées posées) ») : vient du placeur `apps/web/src/scripts/roofPro11/scene3d.ts` l.2971, HORS périmètre d'ACAL1425 (« le placeur du moteur ») : à ouvrir à part.
- **Verdict : non cochable — la surface tracée est affichée mais ignorée par le calcul de l'onglet (`ModeTerrain.jsx` l.206-209) : « surface du terrain manquante » à côté de « 166 m² » ; geste après correction : rouvrir 609 onglet Terrain, lire le taux, archiver les deux `layout/`.**

### ACAL1549 — proposition de températures avec NOCT de fiche
- Verdict antérieur relu : `lot22/verdicts-R66p.md` l.25 « sans réserve » sur `preuves-R26.md` (branche NOCT vue à l'écran, bouton ⇒ 4,18 / 72,59), repris par `tri-F-b.md` l.17 (cochable, non cochée).
- Code : `SaisiesElectriques.helpers.js::propositionTemperatures` sans aucun commit entre `265bdc6b3` et `b41ddcea3` (`git log` vide) ; `SaisiesElectriques.jsx` : seul `6c76ff6c2` (06/12, bandeau d'erreur, 1 ligne).
- Branche sans NOCT sur `b41ddcea3` : PROUVÉE (`1549-609.png` ouverte : « Température du site non établie : saisissez-la. », champs vides ; `t1549_609.json` : `btn: 0`).
- Branche avec NOCT sur `b41ddcea3` : NON JOUÉE (aucune fiche du catalogue n'a `noct_c`, écriture interdite) ; couverte par le test lu `frontend/src/features/calepinage/electrique/SaisiesElectriques.test.jsx::SaisiesElectriques (ACAL153)::ACAL1549 : source « TMY + NOCT fiche » (sans mention) ⇒ proposée, bouton « Utiliser ces températures »` (texte exact + clic ⇒ 4.18 / 72.59). Non vu vert par moi.
- **Verdict : avec test nommé `SaisiesElectriques.test.jsx::ACAL1549 : source « TMY + NOCT fiche » (sans mention) ⇒ proposée…`** (l'écran NOCT reste celui de R26, code identique).

## DÉFAUTS À OUVRIR
- `backend/django_core/apps/calepinage/data/plages_usuelles.json` (`sans_bande`) : l'étape `optimiseur` (`chaine_pertes.py` l.125) n'a ni bande ni motif ; `test_plages_usuelles_donnees.py` ne vérifie pas la couverture de `ORDRE_ETAPES`.
- `frontend/src/features/calepinage/ModeTerrain.jsx:206` : `aire` ignore la surface d'un contour tracé (`contourTrace`, l.233) ⇒ « taux d'occupation non calculable (surface du terrain manquante) » affiché sous « 166 m² ».
- `apps/web/src/scripts/roofPro11/scene3d.ts:2971` : le placeur dit « moins de deux rangées posées » quand l'onglet (`ModeTerrain.jsx:346`) affiche un pas mesuré de 2,4 m sur le même champ.
- `backend/django_core/apps/calepinage/data/profil_depart.json` (`salissure_mensuelle_pct`, `indisponibilite_forfait_pct`, `ohmique_dc_conception_pct`) : `url` désigne une page qui n'imprime pas la valeur servie ; la source de la valeur (SAND2013-3880P, PVWatts v5) n'a pas d'URL dans le JSON (elle en a une dans `controles/R-pertes-par-defaut.md`).
- `backend/django_core/apps/calepinage/services/parametres_cles.py:117` : unité de Uv écrite « W/m³sK » (dimensionnellement fausse) au lieu de « W·s/m³K » ; reprise dans `profil_depart.json`.
- `frontend/src/styles/calepinage/50-coque-atelier.css:144` et `:179` : 13 px et 15 px hors de l'échelle 12/14/16/20/28/40 d'ACAL1280 (15 px voulu par ACAL1803) : conflit de spécification à trancher.
- `backend/django_core/apps/calepinage/services/plages_usuelles.py::_motif_absence` (données stockées) : les résultats simulés avant `baa46be67` servent encore « HelioScope lue » tant qu'ils ne sont pas re-simulés.

## Non vérifié
Aucun test exécuté ; aucune page publique relue en entier par moi hors la page DLR (Uv de PVsyst non extrait) ; JSON de 668 et `layout_avant_609.json` non archivés ; captures 1280 du sombre autres que `-defaut` non ouvertes.

## Remarques (optionnel)
- `captures-R92b/1280-clair-focus.png` montre une facture mensuelle de lead dans l'en-tête : la trace dit « aucun montant consigné ».
- `ModeTerrain` sous « Étape 1 sur 5 · Le toit » avec les puces Plat / 2 pans / 4 pans (contradiction 3 de la trace) : contexte d'écran, non jugé.

COCHABLES: ACAL1625=preuves-R92b.md ACAL404=preuves-R92b.md ACAL1549=preuves-R92b.md
