# Critique du pli « Fold lot22/defauts-r43 » (05b0864dc) — vérificateur, 06/12/2026

Lecture seule. Branche `dev-lot22`. Commits jugés : e568cb2d7, ebfb448b1, c82cdde5d, 52a1d286c, 4e2902b6c.
Origine : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R43.md` (observation 13 : « le document annonce 4,29 kWc, la fiche des modules donne 32,89 kWc » après « Enregistrer », toit + champ au sol).

## Verdicts

| Commit | Verdict |
|---|---|
| e568cb2d7 — Prêt à envoyer, puissance annoncée | **À REPRENDRE** (petit) : la fausse alerte est partie, mais la ligne affiche maintenant la puissance du TOIT SEUL comme valeur « cohérente » (4,26 kWc sur un site de 32,66 kWc) et « 0,00 kWc » sur un champ au sol sans toit |
| ebfb448b1 — clé « roof_layout.pin » | **BON AVEC RÉSERVE** : plus aucun « roof_layout.* » dans un message ; d'autres noms techniques restent dans les refus de `transposition.py` |
| c82cdde5d — « pan rétabli » | **BON** |
| 52a1d286c — emprise du champ au sol | **BON** (dessin seul) |
| 4e2902b6c — boussole | **BON AVEC RÉSERVE** : fragment juste, mais le test de référence échoue en local pour d'autres raisons (icônes, bloc Soleil, mode devis) : on ne peut pas montrer qu'il passe en entier |

## 1. e568cb2d7 — POINT PRINCIPAL

### (a) Le « toit seul » de `result.kwc` est-il un contrat écrit ? OUI, et ce n'est pas un oubli.
- `apps/ventes/domain/geometrie.py::pans_du_document` (docstring, l. 632-633) : « Le ``result`` RACINE n'est pas lu ici : c'est le toit seul, et :func:`lire_layout` ne le lit qu'à défaut de toute géométrie de zone. »
- `geometrie.py::lire_layout` l. 865-870 : « Le ``result`` racine (le toit seul, D-ACAL-5) n'est lu qu'à défaut de toute géométrie de zone — jamais additionné aux zones (aucun double compte). »
- `calepinage/services/mesures.py::mesures_du_document` l. 120-121 : même règle.
- Écrivains, tous du toit seul : `apps/web/src/scripts/roofPro11/prefill.ts::serializeLayout` l. 1078-1106 (somme des `zones[].geometry`), `moduleSelect.ts::ecrireModulesDansDocument` l. 502-505 (somme des zones), `calepinage/services/variantes_modules.py` l. 43-77 (somme des zones). `ResumeAtelier.jsx` l. 16-18 (R5B-N2) le constate et lit `surfacePose.totalPose`.
- Schéma `contract_samples/roof_layout_v2.schema.json` l. 68 : « résultat GLOBAL, cohérent avec les `zones[].geometry` exportées » : formulation ambiguë (« global ») mais adossée aux zones seules (OPTIONNEL : préciser « toit seul »).
- Corriger « à la source » (mettre le champ au sol dans `result.kwc`) casserait `lire_layout` : sur un document sans pan de toit mesuré, il lit `result` PUIS ajoute les surfaces, d'où un double compte. La lane a eu raison de ne pas toucher l'écrivain.

### (b) Quelle puissance arrive aux livrables pour toit + champ au sol ? TOIT + SOL partout où le client lit.
- Devis (composition) : `geometrie.py::lire_layout` l. 871-906 : compte = toit + surfaces, kWc = kwc_toit + surfaces pavées.
- PDF `/proposal` : `ventes/quote_engine/builder.py` l. 1403-1433 : la puissance des LIGNES l'emporte (lignes composées par `lire_layout`, donc toit + sol). `result.kwc` ne sert que s'il n'y a AUCUNE ligne de panneau (voir OPTIONNEL).
- Rapport d'étude : `calepinage/services/rapport/systeme.py` l. 259-266 : `resultat['pose']['kwc']` = `chaines.bloc_pose`, qui lit `pans_du_document` (toit + surfaces, ACAL61).
- Simulation : `chaines.py` l. 268-296 : adaptateur de `pans_du_document` (toit + surfaces).
- Résumé de l'atelier : `ResumeAtelier.jsx::lireResultat` : `totalPose` (toit + surfaces). Étape Résultats : `EtapeResultats.jsx` l. 154-170 lit `puissance_kwc` / `chiffrage.kwc` du serveur. Je ne l'ai PAS suivie jusqu'à sa source serveur.
- Présentation compacte, journal, export, comparaison : `mesures_du_document` (toit + surfaces).

### (c) La correction cache-t-elle un vrai écart ? NON pour le client. Mais elle MONTRE un chiffre faux au commercial.
Harnais hôte exécuté, sans Django : vraies `controle_kwc_coherent`, `mesures_du_document` et `pans_du_document` ; seuls les modules de composition de ventes sont bouchonnés (`harnais_kwc.py`, dans le dossier de travail de la session). Sortie :
```
toit+sol coherent (result = toit)             mesures.kwc=32.66 -> ok | 4,26 kWc
toit+sol, result = toit+sol (ecrivain futur)  mesures.kwc=32.66 -> a_regler | le document annonce 32,66 kWc, la fiche des modules donne 4,26 kWc
toit+sol, vrai ecart du toit (4,50)           mesures.kwc=32.66 -> a_regler | le document annonce 4,50 kWc, la fiche des modules donne 4,26 kWc
toit+sol, sol sans moduleWc                   mesures.kwc=None -> info | Non vérifiable
toit seul, vrai ecart                         mesures.kwc=4.26 -> a_regler | le document annonce 4,50 kWc, la fiche des modules donne 4,26 kWc
toit+sol, toit EXISTANT                       mesures.kwc=32.66 -> ok | 4,26 kWc
sol seul, aucun toit mesure, result.kwc 0     mesures.kwc=28.4 -> ok | 0,00 kWc
```
- Constat 1 (correction, « un seul chiffre par valeur ») : `pret_a_envoyer.py::controle_kwc_coherent` l. 989-990 affiche `fr(fiche)` = le kWc du TOIT SEUL. `GroupesPretAEnvoyer.jsx` l. 218 et l. 319 affichent `valeur_texte` quel que soit l'état. Sur le cas réel de R43, la ligne dirait « Puissance annoncée cohérente avec les modules — 4,29 kWc » alors que l'en-tête dit « 46 panneaux · 32,89 kWc ». Ce sont deux chiffres pour la même valeur, sur le même écran.
- Constat 2 (correction, cas sol seul) : un champ au sol sans pan de toit est le cas normal après « Enregistrer le contour tracé » sur un pan unique (ACAL1412). `serializeLayout` écrit alors `result.kwc = 0`. Le contrôle répond « ok — 0,00 kWc » pour 28,40 kWc posés. Avant le pli, il donnait une fausse alerte « annonce 0,00 / donne 28,40 ».
- Pas de vrai écart caché : un écart du toit reste « à régler » (lignes 3 et 5). Un écrivain futur qui mettrait le sol dans `result.kwc` serait signalé (ligne 2). La comparaison toit contre toit est juste.
- **Correctif proposé (même fichier, sans toucher l'écrivain)** : `backend/django_core/apps/calepinage/services/pret_a_envoyer.py::controle_kwc_coherent`. Ajouter le kWc des surfaces pavées du côté « annoncé » au lieu de le retirer du côté « fiche » : `annonce_site = result.kwc + Σ surfaces` contre `mesures['kwc']`, et afficher ces totaux (« 32,66 kWc », ou « annonce 32,90, fiche 32,66 »). Le verdict est le même dans les sept cas ci-dessus, et le chiffre montré devient celui de l'en-tête. Dans le cas sol seul : 0 + 28,40 contre 28,40, donc « ok — 28,40 kWc ». Il faut un test sur `valeur_texte` à l'état « ok ».
- Ce n'est pas une décision du fondateur : la règle « un seul chiffre par valeur » tranche déjà.

### (d) `KwcCoherentTest`
- Les deux nouveaux tests appellent le vrai `controle_kwc_coherent` et le vrai `_kwc_du_toit`, mais `mesures_du_document` est remplacé par un `mock.patch(MESURES)` (`test_pret_a_envoyer.py` l. 944-952). Ni `pans_du_document` ni `mesures_du_document` réels ne sont exercés sur un document toit + `poseSurfaces`.
- Un vrai écart reste bien « à régler » : `test_champ_au_sol_n_efface_pas_un_vrai_ecart_du_toit` (4,50 contre 4,26).
- Aucun test n'affirme `valeur_texte` à l'état « ok » ni le cas sol seul : c'est pour cela que les constats 1 et 2 passent.
- NON LANCÉS ici (Django absent, `SimpleTestCase`). Le commit le dit aussi. Mon harnais couvre le chemin réel.

## 2. 4e2902b6c — boussole
- `git show 4e2902b6c -- '*.html'` : les trois fichiers de référence (`__golden__/toitureDesign.{lead,devis,calepinage}.html`) changent chacun de 10 lignes. Ce sont uniquement les lignes `#rp9-compass` : le `<div>` dans la carte devient un `<button>` frère, et la fermeture de `#rp9-map` remonte.
- Égalité avec le rendu : `vitest run src/pages/ventes/ToitureDesign.golden.test.jsx` (testTimeout 120 s) donne **3 échecs**, et aucune ligne de différence ne touche la boussole (`grep compass` sur les lignes `-`/`+` : rien). Les différences restantes :
  - lead et calepinage : noms de classe des icônes lucide (`lucide-help-circle lucide-circle-help` attendus, absents au rendu) ;
  - calepinage : bloc « Soleil » (`cal-toit-soleil`) rendu mais absent de la référence ;
  - devis : « expected null not to be null » (l'écran ne s'est pas monté). Le fragment devis n'a donc pas été comparé en direct, mais il est identique au caractère près aux deux autres.
- Bouton : `BuilderCarte.jsx` l. 87-90 : `<button type="button" aria-label="Remettre le nord en haut" title=…>`, plus d'`aria-hidden`. CSS `roofbuilder.css` : `pointer-events: auto`. Test `EtapeToit.test.jsx` « un clic sur la boussole remet le nord et ne pose JAMAIS de point » : **passé** (vitest, 6 passés, filtre « boussole »). Le contrôle `.maplibregl-ctrl-compass` existe : `roof-tool-pro11.ts` l. 1332 (`NavigationControl({ visualizePitch: true })`).
- Réserve : le test de référence n'est pas vert en local. L'écart « Soleil » n'est pas un écart d'icône, et je n'ai pas cherché s'il préexiste au pli.

## 3. Autres commits
- **52a1d286c** : l'emprise est un `THREE.Mesh` sans ombre portée (`castShadow` faux), ajouté à `maillages` (`poseSurfaces.ts::construireChampSolPose` l. 1078-1087). Son seul lecteur est `construireMaillagesPose` → `scene3d.ts` l. 2557 (`sceneRoot.add`). `scene3d.ts` ne lance aucun rayon (`grep intersectObject|Raycaster` : rien). `placement` et `placement.modules` ne changent pas : le test affirme 24 modules et 2 tables. Le test modifié filtre les tables (`-table-`) et garde les deux assertions : il n'est pas affaibli. Suite `poseSurfaces.test.ts` : **69 passés** (config vitest de travail : racine `apps/web`, dépendances de `frontend/node_modules`).
- **c82cdde5d** : `annulerRetrait` est locale à `monterAtelierPose` et a un seul appelant (`annulerEl` au clic, l. 679). `r.pan` est toujours le pan de toit retiré par `retirerPanDeTrace` (sol ou ombrière, jamais façade). « <nom> : pan rétabli » est donc juste dans tous les cas.
- **ebfb448b1** : `grep roof_layout` dans `terrain_glo30.py` et `transposition.py` : ne reste qu'une docstring (l. 283). `python -m unittest apps.calepinage.tests.test_pvgis_serie` : « Ran 21 tests … OK ». Réserve : dans `transposition.py`, des refus de la simulation montrent encore des noms techniques (`« parametres.simulation.modele_transposition »` l. 48-53, `« parametres.simulation.albedo_mensuel »` l. 64-69, `« meteo.heure.decalage_minutes »` l. 76-81, `modele_decomposition` l. 199-203). Ils passent par `simulation.py` l. 1021 et `transposer_annee_type`. Je n'ai pas vérifié à l'écran qu'ils sont affichés tels quels.

## 4. Garde de taille
- `check_forme_code.py --base origin/main --tete 05b0864dc` : ÉCHEC, 8 constats. FICHIER_MUR : roof-tool-pro11.ts, chaine_pertes.py, electrique.py, ventes/quote_engine/builder.py, ventes/quote_engine/generate_devis_premium.py, ventes/tests/test_regles_calcul_nouveaux_rendus.py. FONCTION_MUR : builder.py::build_quote_data, generate_devis_premium.py::apply_quote_data.
- Même commande sur le parent `05b0864dc^1` (515506e4c) : **les mêmes 8 constats**. Ce pli n'en ajoute **aucun**.
- À la tête courante (1ebb250cc, la branche a avancé pendant la vérification) : « OK », 6 constats exemptés par ACAL1965 (D-ACAL-244). chaine_pertes.py et electrique.py n'y figurent plus.

## Non couvert
- `KwcCoherentTest` sous Django (non lancé).
- La source serveur de `chiffrage.kwc` lu par l'étape Résultats.
- Preuve en direct (navigateur) de la boussole et du champ au sol dessiné.

## OPTIONNEL (hors pli, préexistant)
- `builder.py` l. 1425-1442 : sans ligne de panneau, le PDF prend `round(result.kwc)`, soit le toit seul. Et `_recalage = puissance_kwc / result.kwc` met à l'échelle une production de TOIT (`result.annualKwh`) quand `etude_params` n'en porte pas. C'est un cas marginal, mais un chiffre client.
- `ventes/reports.py::_kwc_concu_une_villa` : même repli toit seul pour un indicateur interne.
- Schéma `roof_layout_v2` : écrire « toit seul » dans la description de `result`.
