# Critique du pli `defauts-r69` (lot 22) — 06/12/2026

Critique en lecture seule, branche `dev-lot22` (HEAD 833df505d). Commits relus : 9b4230d10, d4c716961, 8ca9e72e5, 37bdc2f57.
Aucun fichier produit modifié. Django n'est pas installé sur l'hôte : les tests Python ont été lancés avec un bouchon
(`django`, `rest_framework` remplacés par des modules factices, `SimpleTestCase` = `unittest.TestCase`). Script :
`C:/Users/kasri/AppData/Local/Temp/claude/s/966809459046/scratchpad/stubrun.py`. Ce n'est PAS la CI : un vert ici n'est
pas un vert CI.

## Verdicts par commit

| commit | verdict | raison |
|---|---|---|
| 9b4230d10 | **à reprendre** | constat 1 (résultat rangé resservi « à jour » avec l'ancien chiffre) ; constats 4 et 5 à traiter en même temps |
| d4c716961 | ok | constat 7 |
| 8ca9e72e5 | ok | constat 7 (même compte que Python sur 8 cas) |
| 37bdc2f57 | ok | `Fixation.test.jsx` vert (constat 8) |

## Constats

### 1. CHIFFRE (bloquant) — un résultat rangé avant 9b4230d10 reste servi « à jour » alors que le moteur donne ~8 % de moins sur un champ au sol ou une ombrière
- Ce que le moteur change. `etapes/thermique.py:92` `SURFACES_SUR_CHASSIS = ('sol', 'ombriere')`, `:245 _surface_du_plan`,
  `:280 _genre_de_pose` : une surface de pose sol / ombrière prend maintenant la ligne `pose_libre` de la table société.
  Profil de départ : `data/profil_depart.json` (`thermique_par_pose.pose_libre` : Uc 29, Uv 0, PVsyst « free-standing »).
- Ordre de grandeur, calculé par la fonction du moteur (`services/thermique.py::perte_thermique`) sur la série PVGIS
  enregistrée `tests/fixtures_pvgis/seriescalc_casablanca_annee_2020_sud_15.json`, γ = −0,35 %/°C :
  `python scratchpad/thermo.py` → `sud_15 29 0 True 7.883 38.89 76.21`. Donc : fiche sans Uc ni NOCT → la perte passe
  de 0 (étape omise) à **7,9 %** sur ces pans ; fiche avec NOCT 45 → de 7,08 % (modèle NOCT) à 7,88 % (Faiman, la table
  société prime) : sortie `noct 7.084` / `faiman 7.883`. Un calepinage tout au sol perd ~8 % de P50 ; un mixte, au prorata
  des modules sur sol / ombrière. Casablanca seulement ; un site intérieur plus chaud donnera plus (non mesuré).
- Ce que fait le code des résultats rangés. La fraîcheur est jugée par l'empreinte seule :
  `services/electrique.py::_simulation_servie` (l. 1584-1612 : `if hash_calcule != empreinte` → périmée, sinon servie) et
  `services/simulation.py::empreinte_deja_calculee` (l. 1175-1191 : même empreinte → « déjà calculé », pas de relance).
  L'empreinte (`simulation.py::empreinte_simulation`, l. 573-640) contient `VERSION_SIMULATION`, le document, les postes,
  les réglages, le matériel… mais pas le code des étapes. 9b4230d10 ne touche ni `VERSION_SIMULATION`
  (`simulation.py:117` reste `'sim-3'`) ni aucune règle de péremption ciblée (`git show --stat 9b4230d10` : six fichiers,
  aucun dans `simulation.py`, `electrique.py`, `periode_meteo.py`).
  Conséquence : un calepinage sol / ombrière simulé avant le pli garde son ancien P50, marqué à jour, indéfiniment
  (tant que ni le document, ni un réglage, ni le matériel ne bouge) ; une relance sans `forcer` est court-circuitée
  (`simulation.py:1494`). Un calepinage identique créé aujourd'hui donne ~8 % de moins : deux chiffres pour la même
  entrée, ce que D-ACAL-86 interdit (« one engine … no more then one number for each value »).
- Devis envoyés (D-ACAL-181, `partout_des_maintenant` : « toute correction de chiffre s'applique à tous les devis, envoyés
  compris, dès qu'on régénère leur PDF ou qu'on les rouvre »). Le devis de niveau 15 lit le résultat rangé :
  `ventes/conception/porte_calepinage.py::productible_de_la_pose` (l. 182 : servi non périmé → rendu tel quel) ←
  `calepinage/selectors_devis.py::contrat_depuis_servi` (périmé seulement si `simulation_perimee`). Régénérer le PDF ne
  relance donc rien : la correction n'atteint pas les devis déjà faits, contrairement à D-ACAL-181.
- Pratique du dépôt (`git log --oneline -S"VERSION_SIMULATION" -- backend/django_core/apps/calepinage`) : `sim-2` (ACAL54)
  et `sim-3` (ACAL128) montaient la version à chaque chiffre changé ; depuis ACAL1715 la pratique est **sans montée mais
  avec une péremption ciblée** : ACAL1715 (trace `instant_soleil`), ACAL921 (clé `azimut_de_face` ajoutée à l'empreinte
  seulement quand une surface la lit), reprise R62 / 90d4fc06f (`periode_meteo.motif_range_comme_annuel` dans
  `empreinte_deja_calculee`). 9b4230d10 ne fait ni l'une ni l'autre. Attendu : une péremption ciblée, p. ex. une clé
  d'empreinte posée seulement si le document porte une surface `sol` / `ombriere` ET que la table société porte
  `pose_libre` (patron ACAL921), ou un motif « rangé avant R69 » lu dans `empreinte_deja_calculee` (patron R62 :
  étape `thermique` omise sur un pan dont la surface est sol / ombrière).

### 2. CHIFFRE — qui lit ce chiffre (pas de second calcul trouvé dans le périmètre lu)
- Chaîne multi-pans : `simulation.py::_chaine_par_phases` (l. 1912-1916) pose `contexte_plan['plans'] = [avec_site]` et
  garde `layout` (copie de `contexte`) → chaque pan lit sa surface. Module par module : `simulation_modules.py:361-366`
  (`copie = dict(contexte)`, `copie['plans'] = [plan]`) → même règle. Comparaison PVGIS : `validation.py:282` rejoue
  `appliquer_chaine` avec le même contexte, ou reçoit la cascade de la simulation.
- Devis de niveau 15 : `calepinage/services/pose_pour_moteur.py::simuler_pose` (l. 115-121) lit
  `calepinage.resultat.production.total.p50_kwh` ; `/proposal` lit l'étude du devis (`ventes/public/payload_economie.py:308`).
  Rapport d'étude : `services/rapport/pertes.py`, `annexe_hypotheses.py` lisent `resultat.cascade`. Un seul résultat rangé
  par calepinage, donc un seul chiffre… à condition qu'il soit recalculé (constat 1).
- Hors du pli, déjà connu : un devis sans pose complète (niveau < 15) garde la production de la ville du moteur ventes
  (`ventes/solar_design.py:1606` forfait `"temperature": 0.08`) : c'est D-ACAL-97 « en cours », pas une régression ici.
- NON vérifié : « Prêt à envoyer ? » et la page client publique au-delà de `payload_economie.py` (non lus).

### 3. CHIFFRE — D-ACAL-84 couvre-t-il sol / ombrière ?
Texte : option retenue `chassis_libre_affleurant_isole` : « Châssis → « pose libre » ; affleurant → « dos isolé » »
(`docs/audits/decisions.yml:5573-5584`). La question portait sur le document de toiture (« integre » ou « chassis ») ;
le pli l'étend au sol et à l'ombrière (modules relevés, « air circulation all around » dans la référence PVsyst de la
ligne). Extension cohérente, dite « par défaut — à confirmer » dans la mention, mais pas écrite dans la décision :
FACULTATIF de la faire confirmer. Pas une faute.

### 4. TEXTE — le rapport d'étude imprime la perte d'échauffement sans sa réserve (préexistant, élargi par le pli)
- `services/rapport/pertes.py::_ligne_etape` (l. 155-178) n'imprime que `motif_omission` ; ni `entree.mention`
  (« par défaut — à confirmer ») ni `entree.couverture.texte`. `rapport/annexe_hypotheses.py` (l. 128-138) liste la
  perte appliquée sans mention. Grep `mention|couverture` dans `services/rapport/` : aucune lecture de l'entrée.
- Le commentaire de `etapes/thermique.py:94` dit « (dite à l'écran et au rapport) » : faux pour le rapport.
- Effet du pli : la ligne « par défaut — à confirmer » touche désormais tout calepinage sol / ombrière ; le PDF client
  imprime sa perte (~7,9 %) comme une valeur ferme. Un PDF qui dit un chiffre sans sa réserve : **faute** (préexistante
  depuis ACAL1671, à ouvrir en tâche ; pas une régression de 9b4230d10). Même chose pour la couverture partielle
  (façade, fiche muette) : le % de la somme est une borne haute non dite au PDF.

### 5. TEXTE — mots servis à l'écran
Rendu réel (`python -` avec le bouchon, `etape_thermique.appliquer` + `cascade_de_la_somme`) :
- Mention (`thermique.py:336`) : « par défaut — à confirmer : pose « ombriere sur chassis » lue sur le document, ligne
  « pose_libre » de la table société (D-ACAL-84). » — sans accents (« ombrière sur châssis »), avec une clé
  (`pose_libre`) et un code de décision. Affichée sous « Pose retenue » (`frontend/.../production/CascadePertesLignes.jsx:56`),
  écran de l'atelier, pas le PDF (constat 4). Faute de texte (écran interne) ; `pose_libre` et `D-ACAL-84` étaient déjà là.
- Couverture (`chaine_pertes.py::_dire_la_couverture`, l. 808) : « Comptée sur 10 modules sur 18 seulement ; non comptée
  sur « Façade » (8 modules) : La fiche … Table société : aucune ligne « facade » dans la table société … Une donnée
  manque. À compléter dans les réglages de simulation de la société (« Échauffement selon la pose »), ou sur la fiche… ».
  X est le libellé du pan (`chaines.py::bloc_pose` `'pan': pan.label`) : lisible. Mais le motif repris contient la clé
  `« facade »` (`thermique.py:341`), « Une donnée manque » vide de sens, et renvoie aux réglages alors que l'écran n'a que
  deux familles fixes (`frontend/.../reglages/tablesReglages.js:31-33` : `pose_libre`, `dos_isole`) : on ne peut pas y
  saisir une ligne façade. Faute de texte (instruction impossible à suivre à l'écran), non bloquante pour le chiffre.

### 6. GOLDENS / ROUGE CI — rien de cassé trouvé
- `tests/golden_simulation/trois_projets_reference.json` contient `champ_sol_sud` (surface `sol`), `thermique` omise dans
  les trois projets ; mais les réglages du golden (`test_golden_trois_projets.py::_reglages` ← `test_calx5_simulation.REGLAGES`)
  ne portent pas `thermique_par_pose` → `_coefficients_societe` sort tôt, rien ne change. Les autres goldens et
  `contract_samples/*.json` ne mêlent pas surface de pose et table thermique (grep).
- Aucun test existant n'affirme une forme de cascade sans `couverture` sur un mélange ou une chaleur omise pour sol / ombrière
  (grep `couverture`, `poseSurfaces` × `thermique_par_pose` dans `tests/`).
- Nouveaux tests, lancés avec le bouchon : `test_calx163_etape_thermique.SurfaceDePoseTest` 4/4 ok ; module entier 42/45,
  3 erreurs du bouchon (`test_calx5_simulation` importe `django.test.TestCase`) ;
  `test_acal_completude_simulation` : les deux nouveaux tests ok ; 7 autres en erreur `ZoneInfoNotFoundError:
  'Africa/Casablanca'` (tzdata absent de l'hôte, pas du code). Frontend : `npx vitest run DiagrammePertes.test.jsx
  Fixation.test.jsx` → 2 fichiers, 46 tests verts.

### 7. POTEAUX — d4c716961 / 8ca9e72e5 : aucun poteau légitime retiré, jumeaux identiques
Fonction réelle Python (`fixation._positions_appuis`, importée avec le bouchon), ancienne version (`git show d4c716961^`)
et jumeau TS (`positionsAppuis` extrait, `node scratchpad/appuis.ts`) :

| cas | nouveau PY | ancien PY (distincts) | TS |
|---|---|---|---|
| 12,40 × 8,60 pas 3 à (9,1 ; 17,32) | 14 | 15 (14) | 14 |
| 12,40 × 8,60 pas 3 à (0 ; 0) | 14 | 14 (14) | 14 |
| 12,40 × 8,60 pas 0,5 | 84 | 85 (84) | 84 |
| 12,40 × 8,60 pas 2,9 (non multiple) | 15 | 15 (15) | 15 |
| triangle 3-4-5 pas 1 (P = 12) | 12 | 12 (12) | 12 |
| triangle 3-4-5 pas 0,7 | 18 | 18 (18) | 18 |
| L non rectangulaire pas 1,1 (P = 22) | 20 | 20 (20) | 20 |
| 10 × 5 pas 2,5 (P = 30) | 12 | 12 (12) | 12 |

Le nouveau compte égale toujours le nombre de positions DISTINCTES de l'ancien. La tolérance (1 µm) ne retire qu'un appui
à moins d'1 µm du départ. Assertions du test ajouté rejouées à la main (le module de test importe les modèles, pas
lançable avec le bouchon) : `planche._poteaux_de_surface` → 14 positions, « Poteaux : 14 (entraxe saisi 3 m, section
0,10 m) » ; `fixation._grandeurs_du_document(...)['valeurs']['poteaux']` → 14. `poseSurfaces.test.ts` NON lancé
(vitest absent de `apps/web/node_modules`).

### 8. 37bdc2f57 — ok
`Fixation.jsx:195-199` filtre le premier refus quand la nomenclature est vide ; la carte `calx360-vide` (l. 296-297) le dit.
Test vert (constat 6).

## FACULTATIF
- `_surface_du_plan` lit `kind` brut ; `ventes/domain/geometrie.py::pans_du_document` (l. 749-750) range un `kind` absent
  ou inconnu en `sol`. Une surface sans `kind` est chiffrée « sol » mais sans chaleur. Cas marginal.
- La version tableau de `DiagrammePertes` n'affiche pas `couverture.texte` (même écran que la cascade, vue d'accessibilité) :
  à aligner.
- `TOLERANCE_FERMETURE_M` est déclarée après `positionsAppuis` dans le TS (sans effet à l'exécution, ordre de lecture).
- Majuscule après deux-points dans la phrase de couverture (« : La fiche… »).

A REPRENDRE: 9b4230d10
