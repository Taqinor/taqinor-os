PRÊT À JUGER 6cdc6b8621 (tête du code ; ce rapport est le commit suivant) — branche `lot69/cloud7b-suite`, origin/main f0d34ca399 fusionné

## Les trois points du vérificateur (verdict sur c4a6d71cc6) — faits

- **Fusion** : `origin/main` f0d34ca399 fusionné ensuite (`a937598468`, même arbre que le lot 83 : aucun fichier changé). Rejoués sur cette tête : `codemap_fingerprint.py --check`, `check_forme_code`, `check_test_placement`, `check_decisions`, `garde_rendu.py`, eslint : rc 0 ; `ToitureDesign.golden.test.jsx` 3/3.
- **Identifiant ACAL2015** : la branche n'ajoute aucune ligne à `docs/plans` (`git diff origin/main -- docs/plans` vide) ; aucun identifiant neuf n'est nécessaire.
- **Fusion du lot 83** : `origin/dev-lot83` (098910aebb, qui contient origin/main 29793b5c2c) fusionné dans la branche,
  commit `c68b119a25`, 17 conflits résolus à la main.
- **B1 — `ToitureDesign.golden.test.jsx`** : corrigé, **3/3**. Mon rapport précédent accusait à tort `data-repete` et
  une autre session : la cause était chez moi (`useAtelierBoot.js` envoie `phraseNonLivrable` et `livrabilite: null`,
  MAJEUR 1). Les deux clés sont ajoutées à la main aux deux goldens `toitureDesign.{devis,calepinage}.boot.json` ;
  `plan_conception: null` et `jugerLaPose: "[fn]"` du lot 83 sont gardées.
- **B2 — ACAL2015** : dans `EtapeResultats.jsx`, le bloc `DevisAnnonce` et sa condition sont ceux de MAIN
  (`acal2015-brouillon-a-part` gardé). De ma branche il ne reste dans ce fichier que `valeursGardees` (hors ligne) ;
  `devisQuiAnnonce` reste dans `BandeauProvenanceProduction.helpers.js`. Mes attentes de test de `2a4e2966a1` /
  `34607e71e6` sont retirées : `EtapeResultats.test.jsx` et le bloc « Le devis annonce » d'`EtapeSchema.test.jsx`
  sont ceux de main. **ACAL2015 n'est donc pas un fait de cloud 7.**
- **B3 — `VERSION_RENDU`** : **11**, historiques 8 (lot 83, `e249585c…`) et 10 (cloud 7, `d2d47849…`) gardés,
  empreinte de 11 = `8596a6c5ccc4862ca602ecb222fcb2d66faa43dd7d235d5900c140be3af6817c`, `garde_rendu.py` rc=0.

Choix à confirmer, fait pendant la fusion : le test du lot 83
`affichageErp.kwcSimulation.test.ts` « P08-1 — plein sud … comme avant » attendait une économie ESTIMÉE dans
« Affiner ma consommation » ; MAJEUR1b fait lire à l'ERP l'économie SERVIE au kWc du Total. J'ai gardé MAJEUR1b
(`consumption.ts::peindreSynthese` appelle `peindreEconomieEtBatterie` quand la pose est simulée, « — » et la phrase
P08-1 sinon) et complété la préparation du test (une ligne : la taille du Total est servie). 36/36.

## MAJEUR1m — fait après le contrôle complet (commit `6cdc6b8621`, lane opus, À JUGER)

Défaut antérieur relevé plus bas, maintenant corrigé : un brouillon à deux options dont SEUL le module est désigné
perdait l'option « avec batterie » en suivant la version suivante de la conception
(`apps/ventes/conception/brouillons.py::_recomposer_residentiel` prenait l'option de l'imposition, « sans »).
- EXÉCUTÉ : test rouge chez la lane (`'Sans batterie' != 'Les deux (Sans + Avec)'`) puis vert ; par l'orchestrateur
  après reprise : `test_pv78_conception_lead` + `test_conception_lead`, `Ran 290 tests`, `OK` ; la classe
  `RecommandationSuivieOuChoisieTests` rejouée après le repli de deux lignes, `Ran 19 tests`, `OK` ; flake8 rc 0 ;
  `check_forme_code` rc 0 ; `lint-imports` 22 tenus, 0 cassé.
- À RELIRE : l'attendu du test `test_majeur1h_le_materiel_designe_ne_rend_pas_l_ancienne_etude` a changé,
  `(None, SANS)` devient `(None, AVEC)` (il figeait le défaut).
- NON couvert : onduleur ou batterie désignés (le brouillon reste recomposé à une option,
  `domain/etape_composer.py` refuse certaines formes à deux options) ; tailles différentes entre options testées
  seulement avec une version modifiée à la main.
- NON rejoué après ce commit : les deux lots de gardes de CI, la suite Django des autres modules touchés.

## Contrôle unique sur l'arbre fusionné (un seul script en fond, tête c68b119a25, base origin/main 29793b5c2c)

| Contrôle | Code de retour | Rouges |
| --- | --- | --- |
| `ci_guards.py backend-lint-fast` | 0 | 59 vertes |
| `ci_guards.py stage-names` | 1 | 197 vertes ; 1 rouge : `scripts.tests.test_nightly_qa_scripts` exige PowerShell, absent du banc |
| `check_forme_code --base origin/main` | 0 | |
| `check_test_placement --base origin/main` | 0 | |
| `lint-imports` | 0 | 22 tenus, 0 cassé |
| `garde_rendu.py` | 0 | VERSION_RENDU 11 |
| flake8 (120), .py touchés | 0 | |
| eslint, fichiers d'écran touchés | 0 | |
| vitest COMPLET du front | 1 | 16 390 verts sur 16 395 ; 5 rouges, voir dessous |
| `node --test "src/**/*.test.mjs"` (comme `frontend-static`) | 0 | 4 767 pass, 0 fail (dont `langageVisuel.test.mjs`, `styles/structure.test.mjs`) |
| apps/web vitest, fichiers de test touchés | 1 | 440 verts sur 441 ; 1 rouge, voir dessous |
| apps/web `npm run check` | 0 | |
| Django, modules de test touchés (base réelle, Redis ; rejoué sur a937598468) | 1 | `Ran 1019 tests`, `FAILED (failures=1)` : `test_calx317_rapport_ombrage…test_carte_deposee_pour_cette_conception_embarquee`, qui exige MinIO, absent du banc |

Les rouges, un à un, tous traités dans `37b052945b` sauf mention :
- 4 × `EtapeSchema.test.jsx`, bloc « Le devis annonce » : attendaient encore ma formulation nommée par la référence ;
  bloc de tests repris de main. Rejoué : 73/73.
- 1 × `pages/interventions/MaJourneePage.tour4.test.jsx` (« Tournée indisponible … relue seule toutes les 10 s ») :
  fichier non touché par cloud 7 ; rejoué seul : 50/50. Instable sous charge, NON corrigé.
- 1 × `affichageErp.kwcSimulation.test.ts` : le choix à confirmer ci-dessus. Rejoué : 36/36.
- Un fichier régénéré par une garde pendant le contrôle (`docs/on-delete-financial-audit.md`) a été remis en l'état.

Non fait : le vitest complet et les deux lots de gardes n'ont PAS été rejoués après `37b052945b` (seuls les fichiers
corrigés l'ont été) ; comparaison par noms avec une exécution d'origin/main ; CI distante ; navigateur réel ; suite
Django complète hors modules touchés ; WebKit.

## Ce que cloud 7 ne compte PAS comme fait

- **ACAL2012** : rien de construit (question plus bas).
- **ACAL1828** : des tests seulement.
- **ACAL2149**, **ACAL2173** : non prêtes.
- **ACAL2015** : construit dans main, pas par cloud 7 (B2).
- ACAL1641, 1917, 2146, 2158, 2159, 2167 : à cloud 11.

## MAJEUR 1, quatrième passe (commits `7949959a13`, `e945cd8764`, `ab270df6f9`, `19eea455bf`, `bb18db85f2`) — à juger

| Fait | Commit | Cause exacte et correction |
| --- | --- | --- |
| 1h — « Appliquer la taille » et « Dupliquer en variante » gardaient une batterie non livrable recommandée | `7949959a13` | `offres_tailles.py::appliquer_au_devis`, `variantes_taille.py`, `taille_assistant.py::_recomposer_impose` et `_recomposer_residentiel` rangeaient l'étude sans relire la recommandation ; désormais UN point de passage, `ventes/domain/etude_schema.py::ecrire`, relit `recommander_l_option_livrable` pour tout écrivain |
| 1i — écran « Sans », PDF « Avec » sur une pose retouchée à la main | `e945cd8764` | `recommandation_automatique` lisait la table rangée, `DevisGenerator.jsx::conseilAuto` l'aperçu ; la production réelle du devis fait foi : l'aperçu reçoit `devis` (borné à la société) et le devis sert `option_recommandee`. Sonde du juge : 0 divergence sur 29 tailles (1 avant) — rapporté par la lane |
| 1j — acceptation sans présélection | `ab270df6f9` | `frontend/src/pages/ventes/DevisList.jsx::optionRecommandee` lit l'option servie |
| 1k — marqueur interne dans le JSON public | `19eea455bf` | `recommended_option_auto` retiré de la charge publique de `/proposal` ; portail client : lu seulement |

Exécuté par l'orchestrateur : le contrôle unique ci-dessus. Les sondes du juge (facture 1720, 8 puis 11 panneaux) ne
sont PAS rejouées par l'orchestrateur : au juge. La sonde `ecran()` du juge doit envoyer `devis` dans l'aperçu imposé.

**Questions ouvertes**
1. « Aucune recommandation » choisi par le vendeur sur un devis à deux options : le document recommande encore
   « Avec batterie », même non livrable (antérieur, aucune décision trouvée). (a) aucun badge « Recommandé » ;
   (b) suivre le moteur comme « Auto » ; (c) retirer ce choix du menu. Recommandé : (a).
2. ACAL1831 : la commande « Ajuster » de l'étape Schéma, absente de la maquette et d'aucune décision : la garder ou
   la retirer ? Recommandé : la garder et amender la clause.
3. ACAL2012 (plus bas) : calepinage sans lead.

**Défaut antérieur vu, non corrigé :** un brouillon à deux options avec un module désigné devient un devis à une
seule option « Sans batterie » quand il suit la version suivante de la conception (commit 1e90465da5).
**Brouillons d'avant le lot :** option rangée sans marqueur = lue comme un choix ; proposition non construite : une
ligne sous le menu disant que l'option a été enregistrée avec le devis et que « Auto » la rend au moteur.

## ACAL1831 — complément (commits `5b63e5bbcd`, puis deux commits « ACAL1831 — » jusqu'à `6b1e13cec0`)

Juge Opus sur `5b63e5bbcd` : C (un test manquant). Ajouté depuis : le test du choix `chaine_affichee` / `chaine`
(numéros de chaîne à trous, comptes égaux ; 4 mutations rouges selon la lane) et le retrait du message « l'action a
peut-être abouti » quand la lecture des tensions échoue (`calepinageApi.evaluerElectrique` accepte une option
`suppressErrorToast`). Non rejugé. Reste : planche à l'écran ; en cas d'échec l'écran ne dit pas pourquoi la tension
manque.

## Tour précédent du 25/12 (historique)

Tête d'alors : `1b22a70e54`. Rien n'est coché.

**Jugement de MAJEUR1e / 1f / 1g (juge Opus neuf, sur 61854b1f1a) :**
- 1g = **A** : les 8 mutations survivantes rougissent ; nouvelles mutations : écran 8/8, serveur 7/9.
- 1e = **D, défaut ANTÉRIEUR** au lot mais bloquant pour la clause « jamais gardée sans choix » : après « Appliquer la
  taille Recommandé au devis » ou « Dupliquer en variante », le PDF recommande une batterie que le moteur refuse.
  Cause : `ventes/**/offres_tailles.py::appliquer_au_devis`, `variantes_taille.py`,
  `taille_assistant.py::_recomposer_impose` refont l'étude sans appeler
  `conception/recommandation.py::recommander_l_option_livrable`. Preuve du juge : facture 1720, 8 panneaux — écran
  « Sans batterie », PDF « RECOMMANDÉ Option 2 Avec batterie ».
- 1f = **D mineur, RÉGRESSION**, 1 cas sur 29 tailles : pose de 12 panneaux passée à 11 à la main, « Auto » — écran
  « Sans batterie », PDF « Avec batterie » (`recommandation_automatique` lit la table rangée,
  `DevisGenerator.jsx::conseilAuto` lit l'aperçu).
- Régression confirmée, sans chiffre faux : la fenêtre d'acceptation (`DevisList.jsx::optionRecommandee`) ne
  présélectionne plus l'option d'un devis livrable enregistré sur « Auto » (un clic de plus).
- Le marqueur `recommended_option_auto` sort dans le JSON public de `/proposal` (ni prix ni marge), pas dans le PDF.
- Tenu par l'exécution : la recommandation suit la facture dans les deux sens ; choix explicite gardé, verdict servi ;
  devis envoyés, acceptés, refusés, expirés inchangés ; HTML du document identique avec `null` ou la valeur affichée
  (résidentiel, C&I, agricole, ×4 villas), sauf un C&I à deux options né « Sans batterie » si le vendeur choisit
  « Auto » ; VERSION_RENDU 10, empreinte inchangée.
- En correction (lane Opus, commits « MAJEUR1h » à « MAJEUR1k ») : un seul point de passage pour tout écrivain de
  l'étude, écran et document sur la même valeur, présélection à l'acceptation, marqueur retiré des charges clientes.
- **Question ouverte :** quand le vendeur choisit « Aucune recommandation », le document doit-il n'en imprimer aucune ?
  Aujourd'hui il recommande encore « Avec batterie » (antérieur). Recommandé : oui, aucune.
- Brouillons d'avant le lot : leur option rangée est lue comme un choix du vendeur, sans que rien ne le dise ;
  repasser sur « Auto » et enregistrer en sort. Aucune réécriture en masse.

**ACAL1831 (seule tâche de la moitié DÉBUT qui restait à cloud 7) :** commit `5b63e5bbcd` — chaque bloc de chaîne du
schéma écrit « N × Wc · NNN V par temps froid ». Cause de l'écart : `SchemaUnifilairePanel` n'affichait aucune
tension ; `GET resultat/` ne sert pas `voc_froid_v`, l'étape appelle donc `POST evaluer-electrique/`.
Juge Opus : **C** (code juste, un test manquant), puis B (planche à l'écran due). Exécuté par le juge : POST sans
écriture (730 tables identiques avant/après sur 5 cas, rien en file), un seul appel par ouverture, jamais « 0 V » ni
« NaN », 12 mutations rouges sur 16. En correction (lane Sonnet) : le test du choix `chaine_affichee` / `chaine`, et
le message « l'action a peut-être abouti » affiché à tort quand cette lecture échoue.
**Question :** la commande « Ajuster » de l'étape Schéma est absente de la maquette et d'aucune décision
(« Schéma détaillé » est tranché par D-ACAL-284) : la garder ou la retirer ? Recommandé : la garder et amender la
clause.

**Tri de la moitié DÉBUT (31 tâches, lecture du code, aucun test joué) :**
- déjà faites, preuve en direct due : ACAL464, 765, 487, 2144, ADEV46 ;
- à construire : ADEV116, ADEV163 (cloud 11) ; partielles : ACAL1641 (cloud 11), ACAL1831 (faite ici) ;
- bloquées (acceptation en direct, mesure, geste CI, liste à montrer au fondateur, app parquée) : ACAL351, 490,
  1031, 1254, 1286, 1327, 1346, 1347, 1426, 1449, 1554, 1673, 1757, 1828, 1841, 1975, 2028, 2029, 2035, 2052, 2147,
  ADEV66. Le blocage « attend le lot 80 » d'ACAL1286 et 1346 est levé : il reste à rejouer leurs specs.
  ACAL2052 est dite prouvée par le rapport cloud 8 mais aucun enregistrement d'acceptation ne la cite.
- **La moitié DÉBUT est donc faite ou classée**, à ACAL1831 près (correction de test en cours).

**Gardes de CI (`python scripts/ci_guards.py`) :**
- `backend-lint-fast` sur 923a096b45 : **rc=0** (59 gardes).
- `stage-names` sur 5be734f385 : **rc=1**, 193 vertes, 5 rouges. Quatre venaient de mes commits et sont corrigées
  dans `1b22a70e54` : `check_frontend_query_params.py` (arguments étalés vers `getLead`,
  `useLeadDraft.js::relire`), `check_liste_page1.py` + son test (`LeadWorkspace.jsx::apresSigne` coupait le corps
  du composant pour la garde), `test_check_choices_declares` (deux commentaires « miroir de … »). Rejouées une à
  une après correction : rc=0 chacune. La cinquième, `scripts.tests.test_nightly_qa_scripts`, exige PowerShell,
  absent de ce banc : non jugeable ici.
- Le lot `stage-names` complet n'a PAS été rejoué sur 1b22a70e54.

**Tests rejoués après la fusion de main :** Django 147 OK (conception du lead, textes, empreinte du rendu,
couverture/autoconsommation, cible du lead). Écran : fiche du lead 838 OK ; étapes, production, écran de devis
1 283 verts sur 1 284 — le rouge (`DevisGeneratorPaybackMoteur.test.jsx`, test MAJEUR1e, délai dépassé) passe seul
à 21/21 : fragile sous charge, à durcir par la lane en cours.

---

# Cloud 7 — rapport de fin de tour (branche `lot69/cloud7b-suite`)

Écrit le 24/12/2026. Rien n'est coché. Aucun navigateur réel, aucun vrai serveur, aucun accès à la production,
aucun appel au service d'ensoleillement. La suite Django complète et la CI distante n'ont pas été jouées.

## Têtes

| Sha | Contenu | État |
| --- | --- | --- |
| `61854b1f1a` | dernière tête de travail : file prioritaire du 24/12 + corrections demandées | **à juger** |
| `923a096b45` | fusion d'`origin/main` (235d6c3b2a) par-dessus `61854b1f1a` | voir « Fusion de main » |

## Fusion de main (923a096b45)

- Deux conflits : `empreinte_livrable.py` et `docs/CODEMAP.md`.
- **Rendu imprimé : la version reste 10.** L'empreinte de 10 est refigée après la fusion :
  `d2d47849598f5e0d9de77caec8fceb408085bb515853a12cf208a7b305e2f97e` (avant fusion : `65d97401…`). L'empreinte de 7
  est celle de `main` (`060cbac4…`).
- `docs/CODEMAP.md` : empreinte de structure recalculée par `scripts/codemap_fingerprint.py --write`, `--check` rc=0.
- `python scripts/ci_guards.py backend-lint-fast` puis `stage-names` : résultat dans la section « Gardes » ci-dessous.
- NON rejoué après la fusion : tests Django, tests d'écran, outil de toiture.

## Corrections demandées par le vérificateur (point 1)

| Fait | Commit | Cause exacte | Jugement (juge Opus neuf) |
| --- | --- | --- | --- |
| D-ACAL-366 tenue dans l'atelier ; une seule source pour l'option retenue | `1fabe5cc89` (MAJEUR1d) | `calepinage/services/devis_retenu.py::option_retenue` lisait l'option brute ; lit maintenant `ventes/conception/livrabilite.py::livrabilite` (fiche, atelier, devis généré) ; test des deux écrans sur le même dossier dans `ventes/tests/test_pv78_conception_lead.py` | D sur cette tête → corrigé par 1e/1f/1g |
| Devis neuf calculé avec la pose du lead | `002e2f1409` (MAJEUR1) | `frontend/.../generator/hooks/useApercuEtude.js::calepinageDuDevis` rendait `null` hors édition ; pose résolue côté serveur (`ventes/conception/pose_de_l_apercu.py`) | **A** — 200 leads, deux graines, 146 poses : 0 option différente, 0 économie différente, 0 verdict opposé (fiche/devis neuf et fiche/atelier) |
| « Affiner » lit le verdict servi | `500b510d2b` (MAJEUR1b) | `apps/web/.../roofPro11/consumption.ts` recalculait | **B** — jamais vu dans un navigateur |
| Recommandation suivie ≠ choix du vendeur | `3d4f124d6b` (MAJEUR1e) | `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js::choixEcran` enregistrait l'option AFFICHÉE au lieu de « Auto » ; `ventes/conception/recommandation.py` la prenait pour un choix. L'écran envoie `null` sur « Auto » ; le serveur marque ce qu'il range (`etude_params.recommended_option_auto`). Pas de migration | jugement en cours |
| Conseil « Auto » de l'écran = option servie | `9bc9f4478b` (MAJEUR1f) | `frontend/src/pages/ventes/DevisGenerator.jsx::conseilAuto` ignorait la batterie de la pose | jugement en cours |
| Tests des 8 mutations survivantes | `61854b1f1a` (MAJEUR1g) | tests manquants | jugement en cours |

Écarts jugés NON bloquants par le juge : fiche sans verdict quand la pose dépasse la table de tailles enregistrée (le
devis dit « livrable », même option, mêmes économies) ; économies « avec » différentes dans la sonde = artefact (une
batterie imposée là où la fiche en porte 2 ou 3).

Restes signalés par la lane sur 1e, soumis au juge : la fenêtre d'acceptation (`DevisList.jsx::optionRecommandee`)
ne présélectionnerait plus d'option pour un devis enregistré sur « Auto » ; restaurer une version rejoue un « Sans
batterie » automatique comme un choix ; trois rafraîchissements d'étude ne relisent pas la recommandation
(`resynchroniser_conception` branche `inchange`, `calepinage/services/devis.py` vers l. 1172 et 1326) ; un brouillon
existant garde son option comme un choix jusqu'à ce que le vendeur repasse sur « Auto ».

## File prioritaire du 24/12 (défauts vus à l'écran)

| Fait | Commits | Cause exacte | Verdict |
| --- | --- | --- | --- |
| MAJEUR 1 — fiche « Avec batterie » contre devis « non livrable » | `d313cc1c82`, `c1b64d3c48`, `82bc96c8c9`, puis ci-dessus | voir ci-dessus | A / B / en cours |
| MAJEUR 2 — le calepinage disparaît de la fiche après un enregistrement | `2506b9a291`, `51ed0a5dc9`, `06d166966c`, `f6d3a3043e`, `ce3d5a8b12` | le PATCH d'enregistrement automatique ne porte pas `conception` (`crm/serializers.py::get_fields`) et `frontend/src/features/crm/workspace/draftCore.js::fusionnerServeur` l'écrasait ; puis courses entre fiches dans `useLeadDraft.js` | **A** à la 4e passe : 7 900 parties tirées, 0 faute ; calepinage affiché puis disparu 0/1 500 ; 11 mutations tuées sur 12 |
| 3 — ACAL2015 « Le devis annonce » lit le devis ENVOYÉ, nommé par sa référence | `2a4e2966a1`, `34607e71e6`, `b98792e184` | `frontend/.../etapes/EtapeResultats.jsx` ; aide partagée `BandeauProvenanceProduction.helpers.js::devisQuiAnnonce` | **A** |
| 4 — ACAL2024 l'atelier lit la couverture et l'autoconsommation de la conception | `9b451f72a9`, `c750179437`, `39bac6ec40`, `c0438d5fd8` | `calepinage/services/etapes/autoconsommation.py`, `rapport/autoconsommation.py::taux_du_rapport` | **B** (écran à voir) |
| 5 — ACAL2088 teinte sur le vrai min→max, légende chiffrée | `f0c8675e61`, `3dc2502697`, `ab2dbf9805` | `apps/web/.../roofPro11/legendeAcces.ts`, `shadingUi.ts::peindreCarte`, `EtapePanneaux.jsx::LegendeSoleil` | **A** ; pastille : rien changé, la maquette `Panneaux.dc.html` l. 211-213 la place en bas à gauche |
| 6 — ACAL2012 | aucun | rien construit | **QUESTION** ci-dessous |
| 7 — « Module de la conception » sans devis | `664fe1d6af` | `calepinage/services/equipements.py`, `module_de_depart.py` | **A** |
| 7 — textes citant une « étape Consommation » qui n'existe pas | `6475384b60`, `b087fff934`, `7e39762a98` | nouvelle source `core/calepinage/lieux_atelier.py::lieu_affiner_consommation` | **A** |
| 7 — Résultats hors ligne : mention + valeurs gardées à la reconnexion | `41de280e57`, `2d31cbe450` | `EtapeResultats.jsx`, `resultatPartage.js`, `simulationFraiche.js` | **A** |
| ACAL2162 — chaque cote déplacée a son trait de rappel | `e803b377da`, `0bade8334d` | `planche_pan.py` | **B** puis **A** pour le déplacement du test |

Défauts ANTÉRIEURS laissés sur MAJEUR 2 (non aggravés, mesurés par le juge) : (1) moyen, rare — modifier A, passer à
B, fermer B, rouvrir A, retaper le même champ pendant que la première écriture traîne : la base garde l'ancienne
valeur, l'écran dit « enregistré » ; (2) faible — réponse perdue mais écriture appliquée, puis champ remis à sa valeur
d'origine : la base garde l'intermédiaire ; (3) faible — statut « échec » qui reste sans rien à enregistrer.

## Question du point 6 (ACAL2012)

D-ACAL-97 (fondateur, 23/11/2026) dit : sans lead, le résultat est porté par le calepinage. La phrase de l'écran
(`EtapePanneaux.jsx:525`) ne la contredit pas. Mais sans lead la conception est toujours un refus
(`ventes/conception/moteur.py::lead_du_calepinage` n'a ni ville ni GPS ; figé par
`test_porteur_calepinage_avec_et_sans_lead_et_appel_d_offres`).

**Question exacte :** pour un calepinage sans lead, le moteur doit-il calculer une conception à partir de la ville ou
du GPS de la fiche client (comme D-AGR-SITE-CLIENT), ou reste-t-on au refus actuel ?
Options : (i) garder le refus et amender la clause d'ACAL2012 ; (ii) site lu sur la fiche client ou le toit, taille
seulement si une consommation est saisie ; (iii) exiger le rattachement à un lead. Recommandée : (i).

## Décisions ajoutées (« prise par l'orchestrateur, à confirmer par le fondateur »)

- D-ACAL-365 — la liste répète le verdict de l'ouverture du dossier, sans devis blanc par ligne (ACAL2173).
- D-ACAL-366 — une option batterie non livrable n'est jamais retenue automatiquement ; un choix explicite du vendeur
  est gardé avec le verdict affiché à côté (précise D-ACAL-109).
- Choix à confirmer : les taux de la conception ne s'affichent qu'à l'ÉCRAN de l'atelier, aucun document ne les imprime.

## Répartition avec cloud 11

**Rien n'a été poussé par cloud 7 sur ACAL2158, 2146, 2159, 2167, 1917, 1641, 2178, 2060, ADEV46, ADEV116,
ADEV163 : elles restent à cloud 11.** Cinq lanes lancées ici sur 2167, 1917, 2146, 2158, 2159 ont été arrêtées dès
la répartition reçue, sans commit replié ni poussé.
Suite de cloud 7 : tri de la moitié DÉBUT des tâches ouvertes en cours (hors tâches de cloud 11 et hors celles que
son rapport classe GATED ou « acceptation en direct ») ; candidates restantes à trier : ACAL487, 1286, 1346, 1347,
1426, 1828, 1831.

## Exécuté sur 61854b1f1a (par l'orchestrateur, après repli)

- Django, base réelle, sans migrations : 391 tests OK (`test_pv78_conception_lead`, `test_conception_lead`,
  `test_chiffrage_conception`, `test_qjr_etude_schema`, `test_acal_cible_lead`, `test_services_surface`).
- Écran : `src/pages/ventes` + `src/features/ventes/quote` 1 439 verts sur 1 441 ; les 2 rouges sont dans
  `ToitureDesign.golden.test.jsx` (`data-repete="0"`), fichier d'une autre session, non touché, déjà rouge avant.
  `etatDevis.test.mjs` 23 pass. eslint 0.
- Sur 1fabe5cc89 : Django 346 OK ; écran 1 872 OK ; outil de toiture 40 OK ; `npm run check` OK (56 gelées).
- Sur ce3d5a8b12 : fiche du lead 832 OK, page des leads 231 OK.

## Gardes sur 61854b1f1a (code de retour)

flake8 (120) 0 · check_moteur_unique 0 · check_read_modify_write 0 · check_api_shapes 0 · check_services_appeles 0 ·
check_platform 0 · check_money_rounding 0 · check_decisions 0 · check_duplicats_litteraux 0 · check_forme_code 0 ·
check_test_placement 0 · lint-imports 22 tenus, 0 cassé · garde_rendu VERSION_RENDU 10 inchangée.

## Gardes de CI sur 923a096b45

- `python scripts/ci_guards.py backend-lint-fast --jobs 4` : **rc=0** (59 gardes).
- `python scripts/ci_guards.py stage-names` : voir le tour du 25/12 en tête. Premier rouge trouvé et corrigé dans le commit « TEXTES — … » :
  Rouge trouvé : `check_tests_source_regex.py` (et son propre test) refusait
  `ventes/tests/test_acal_contrats_ventes_f06.py::test_les_textes_ecrits_hors_python_suivent_la_formule`, qui lisait
  `chiffresServis.js` par motif. Remplacé par un test qui EXÉCUTE `champDeLaConsommation` dans
  `production/lectureUnique.test.jsx` (42 verts). Après correction : `check_tests_source_regex.py` rc=0,
  check_forme_code 0, check_test_placement 0, flake8 0, eslint 0.
  **Ce rouge existe donc sur 61854b1f1a** : juger plutôt la tête poussée de ce rapport.

## Raisonné, non exécuté

- Tout ce qui est « à l'écran » : aucun parcours en navigateur sur cette file.
- Documents C&I, agricole et multi-villas rendus depuis « Auto » (`null` envoyé aussi) : soumis au juge.
- Le marqueur `recommended_option_auto` absent des charges clientes : lu dans le code.

## Autres écarts vus, non traités

- Atelier 64/77 % contre « Affiner » 68/82 % sur un même dossier : cause non établie.
- Atelier 0,7748 contre page 2 de la présentation compacte 0,1667 pour un bloc de source conception non omis
  (D-ACAL-310), antérieur.
- `contract_samples/calepinage_modules_disponibles.json` l. 190 cite encore « Module du devis ».
- `TimelineTab` ne passe pas `relanceActuelle` à `CallLogPopover`.
- Sur le banc : `test_acal_liste_forme::test_tri_titre…` rouge y compris sur la base ; `cablageHooks2` « ACAL1641 —
  entrée réelle » rouge (feuille de style de la carte refusée) ; `test_acal_remise_document` 14 échecs faute de
  stockage de fichiers local.
