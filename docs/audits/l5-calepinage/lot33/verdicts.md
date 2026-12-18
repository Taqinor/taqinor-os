# Lot 33 — étape Résultats : un jugement par tâche (18/12/2026)

Branche `cloud/lot33-resultats`, partie de `dev-lot29`. 17 tâches lues contre le code.
Aucune coche posée, le plan n'est pas modifié.

## Ce qui a été exécuté, ce qui ne l'a pas été

- **Exécuté ici, vert** : vitest sur les fichiers de test touchés (126 tests) et sur
  `EtapeSchema.test.jsx` + `EtapeResultats.test.jsx` (186 tests) ; tests serveur SANS base
  (`test_calx141_contrat_cascade`, `test_calx195_validation`, `test_calx161_salissure` : 125 tests ;
  `test_calx166_lid`, `test_calx300_section_pertes`, `test_conso_couv_auto`,
  `AnneeMoyenneTest`, `AvertissementsServisNonFusionnesTest`).
- **Non exécuté ici** : tout test serveur qui demande une base. La base locale n'a pas
  l'extension pgvector (paquet introuvable). Sur 124 modules de test liés aux motifs réécrits,
  88 ont tourné verts, 36 demandent une base et n'ont pas tourné, 0 rouge. Chaque ligne
  ci-dessous dit « non exécuté » quand c'est le cas.
- **Gardes** : eslint (fichiers front changés) et flake8 aux options de la CI (Python changé)
  sans erreur ; `check_test_placement`, `check_tests_source_regex`, `check_duplicats_litteraux`,
  `check_test_determinism`, `codemap_fingerprint --check` : verts.
  `check_forme_code --base origin/main` : **rouge**, pour deux FICHIER_MUR **hérités de
  dev-lot29** et non touchés par ce lot (`tests/test_calx5_simulation.py` +110,
  `EtapeResultats.test.jsx` +26). Ce lot n'ajoute rien à un fichier de 2 000 lignes ou plus.
- **Aucune PR ouverte** : consigne de l'orchestrateur reçue en cours de route (une seule PR
  ouverte à la fois) ; la CI de sa PR jugera cette branche. Aucune CI n'a donc tourné sur ce lot.
- **Mutants rejoués** (code cassé exprès, test rouge, puis code restauré) : ACAL1638 (rouge
  avant la correction), ACAL1654/1741 (route sans motifs lisibles), ACAL1606 (tolérance non
  passée). Les autres tests ajoutés n'ont pas eu de mutant.

## Tableau

| Tâche | Jugement |
|---|---|
| ACAL709 | prouvée par test nommé + test ajouté ; mise en page = à voir à l'écran |
| ACAL767 | prouvée par test nommé + test ajouté |
| ACAL873 | prouvée par test nommé |
| ACAL875 | prouvée par test nommé + test étendu |
| ACAL1606 | prouvée par test nommé + test ajouté ; tuile d'un vrai dossier = à voir à l'écran |
| ACAL1619 | prouvée par test nommé + test ajouté |
| ACAL1905 | prouvée par test nommé + test ajouté (17 s, minuteurs simulés) ; pile ralentie = à voir à l'écran |
| ACAL1623 | prouvée par test nommé |
| ACAL1638 | texte périmé (D-ACAL-275) + défaut corrigé |
| ACAL1651 | prouvée par test nommé ; console réelle = à voir à l'écran |
| ACAL1654 | prouvée par test nommé + test ajouté (niveau de la route) |
| ACAL1655 | défaut corrigé + test ajouté ; restes hors liste non traités |
| ACAL1741 | prouvée par test nommé + test ajouté (niveau de la route) |
| ACAL2019 | défaut réel, non corrigé |
| ACAL2075 | prouvée par test nommé, sauf le TEXTE du message (aucun test ne le fixe) ; route lente = à voir à l'écran |
| ACAL2083 | source établie ; texte périmé ; déjà corrigé dans le code, prouvé par test nommé |
| ACAL1305 | prouvée par test nommé ; couleur = à voir à l'écran |

## Détail

### ACAL709 — tuile « couverture »
- Tests nommés : `production/PanneauProduction.test.jsx` › « PanneauProduction — tuile couverture
  (ACAL709) » ; `production/BandeauProvenanceProduction.acal.test.jsx` › « ACAL709 — sans batterie… ».
- Test ajouté : `BandeauProvenanceProduction.acal.test.jsx` › « ACAL709 — la tuile vit dans le bloc
  du chiffre héros, après les trois secondaires et avant les détails repliés ».
- À voir à l'écran : le rendu réel à 1440 et 390 de large.

### ACAL767 — série horaire refusée à la lecture automatique
- Tests nommés : `TapisHoraire.test.jsx` › « ACAL767 : la lecture automatique… » ;
  `calepinageApi.golden.test.mjs` › « ACAL767 — exportCsv copie… ».
- Test ajouté : `api/iaApi.tampon.test.js` › « calepinageApi — série horaire refusée à la lecture
  automatique (ACAL767) » (409 et 400, vrai client, témoin qui affiche bien un message sans l'option).

### ACAL873 — les « ? » de la production
- Tests nommés : `PanneauProduction.test.jsx` › « « ? » de la famille production (ACAL873) » (dont
  « le « ? » du P90 ouvert dit « neuf années sur dix »… ») ; `DiagrammePertes.test.jsx` ›
  « ACAL873 — chaque étape de la cascade… ».

### ACAL875 — bulles sans montant
- Tests nommés : `PanneauBatterie.test.jsx` (ACAL875 C3 et C5) ; `PanneauEconomie.test.jsx` ›
  « ACAL875 — « horizon retenu »… ».
- Test étendu : le même test de `PanneauEconomie.test.jsx` vérifie maintenant qu'aucune bulle
  (horizon, flux) ne porte un montant.

### ACAL1606 — écart avec PVGIS, poste principal nommé
- Tests nommés : `tests/test_calx195_validation.py::PerteSystemeTest::test_la_perte_envoyee_exclut_iam_et_thermique` ;
  `EtapeResultats.test.jsx` › « Demande croisée — la tuile « Écart avec PVGIS »… ».
- Test ajouté : `test_calx195_validation.py::EgaliteSurLaChaineCompleteTest::test_acal1606_le_poste_principal_est_nomme_par_l_appelant_et_le_bloc_se_range_tel_quel`
  (sans base, exécuté vert ; mutant rouge).
- Non exécuté : la relecture en base. À voir à l'écran : la tuile du calepinage 1898.

### ACAL1619 — ligne chaleur vers les Réglages
- Tests nommés : `EtapeResultats.test.jsx` › « Demande croisée — le compte annoncé… » ;
  `RemedeSocieteLocaliseTest` ; `ReglagesSimulation.test.jsx` (ACAL1619, ACAL1934).
- Test ajouté : `DiagrammePertes.test.jsx` › « ACAL1619 — la ligne chaleur RENDUE dans « Pour un
  résultat complet » ouvre les Réglages simulation aux coefficients par type de pose ».

### ACAL1905 — réponse lente
- Tests nommés : `EtapeResultats.test.jsx` › « ACAL1905 — délai dépassé… » ;
  `ToitureDesign.calepinage.test.jsx` (3 cas ACAL1905) ; `ToitureDesign.cibleServie.test.jsx` ;
  `BoutonDevis.test.jsx`.
- Test ajouté : `EtapeSchema.test.jsx` › « Étape Résultats — réponse lente de 17 s (ACAL1905) »,
  avec `vi.useFakeTimers`, aucune attente réelle.
- À voir à l'écran : une pile réellement ralentie.

### ACAL1623 — rendement hors de la plage vraisemblable
- Tests nommés : `tests/test_acal_annee_moyenne.py::AnneeMoyenneTest::test_borne_haute_franchie_avertissement_servi` ;
  `tests/test_parcours_guide_service.py::AvertissementsServisNonFusionnesTest` ;
  `EtapeResultats.test.jsx` › « ACAL1623 — rendement hors de la plage vraisemblable… ». Exécutés verts.

### ACAL1638 — « Le devis annonce… »
- **Texte périmé** par D-ACAL-275 (18/12/2026 : un brouillon lié = un seul chiffre). Phrase proposée :
  « fini quand, devis ENVOYÉ lié, l'étape Résultats guidée porte la ligne « Le devis annonce… » ;
  pour un brouillon lié, aucune ligne ».
- **Défaut corrigé** — entrée : brouillon lié d'une autre taille, ou résultat incomplet ;
  attendu : aucune ligne ; vu : « Le devis annonce : 12 600 kWh/an ». Correction de 3 lignes dans
  `atelier/coque/etapes/EtapeResultats.jsx` (aucun chiffre changé). Test :
  `EtapeSchema.test.jsx` › « D-ACAL-275 — brouillon lié, %s : toujours aucun « Le devis annonce » »
  (rouge avant, vert après).
- **Reste, non corrigé** : quand la réponse ne porte pas le bloc `conception`, l'écran ignore le
  statut du devis ; `services/ecart_devis.py` sert l'écart quel que soit le statut, et deux tests
  existants (`EtapeResultats.test.jsx` vers la l. 1868, `EtapeSchema.test.jsx` vers la l. 552)
  montrent encore la ligne dans ce cas.

### ACAL1651 — refus 409 sans bruit
- Tests nommés : `lectureUnique.test.jsx` › « resultat/ refusé en 409 ⇒ la promesse se résout… » ;
  `ToitureDesign.calepinage.test.jsx` › « ACAL1987 — version créée ⇒ AUCUN POST simuler… ».
- Non vérifié : la phrase « la simulation attend les réglages météo » (introuvable telle quelle
  dans le code ; les réglages sont nommés par `services/noms_reglages_meteo.py`). À voir à l'écran :
  la console du navigateur.

### ACAL1654 et ACAL1741 — motifs lisibles, aucun nom de champ de fiche
- Tests nommés : `explications.garde.test.js` (ACAL1741) ;
  `tests/test_calx300_section_pertes.py::…::test_un_avertissement_servi_ne_nomme_pas_un_champ_de_fiche`.
- Test ajouté : `tests/test_calx141_contrat_cascade.py::MotifServiLisibleTest::test_acal1654_acal1741_la_route_resultat_sert_les_motifs_lisibles`
  (appelle le corps réel de la vue ; sans base, exécuté vert ; mutant rouge).

### ACAL1655 — restes « Une donnée manque. »
- **Défaut corrigé** — vu : quatre étapes (rangées entre elles, angle d'incidence, faible
  éclairement, qualité du module) disaient « Une donnée manque. » ; les motifs salissure (301
  caractères) et MPPT (316) étaient trop longs. Corrections : quatre chemins nommés dans
  `services/rapport/champs_lisibles.py`, motifs raccourcis dans `services/etapes/salissure.py` et
  `services/etapes/mppt.py`. L'horizon disait déjà « profil d'horizon du site ». Aucun chiffre changé.
- Test ajouté : `test_calx141_contrat_cascade.py::MotifsEnFrancaisDeMetierTest::test_acal1655_aucune_etape_servie_ne_dit_une_donnee_manque_et_les_motifs_sont_courts`.
- Non traité (hors de la liste demandée, relevé par le lot 26) : « HORS CHAÎNE »,
  « (pvcalculation=0) », le motif spectral, « VUE » dans `neige.py`.
- Note : un fichier de référence (`tests/golden_simulation/cascade_pluriannuelle_casablanca.json`)
  garde l'ancien texte MPPT dans une clé non comparée ; non modifié.

### ACAL2019 — « aucun appel direct de la simulation hors du moteur »
- **Défaut réel, non corrigé.** Entrée : « tout recalculer » après un changement de réglage société.
  Attendu : la relance passe par le moteur. Vu, à la lecture du code : la simulation est mise en
  file directement. Fichier : `services/simulation.py` (fonction du « tout recalculer », import de
  `tasks.simuler_calepinage` vers la l. 929). Même chose pour la simulation d'une variante dans
  `views/simulation.py::simuler` (le moteur n'est pris que sans variante).
- Pourquoi non corrigé : passer par le moteur relance le chiffrage du devis (interdit dans ce lot),
  et `test_acal_recalculer_tout.py::RecalculerToutTest::test_soumet_un_job_par_calepinage_simule`
  EXIGE aujourd'hui l'appel direct. Décision à prendre : « tout recalculer » et les variantes
  doivent-ils passer par le moteur ?
- Le bouton et l'enregistrement, eux, passent par le moteur : `test_calx5_simulation.py::SimulationParLeMoteurTest`
  (trois tests `test_niveau_15_…`) et `test_moteur_async.py::MemeResultatParLesDeuxCheminsTest::test_acal2019_…`
  — **non exécutés ici** (base requise).

### ACAL2075 — lectures de l'ouverture d'Expert qui expirent
- Tests nommés : `api/iaApi.tampon.test.js` › « ACAL2075 — %s : délai lent, aucun toast d'expiration,
  route nommée au journal » ; `ComparerModules.test.jsx` (deux tests ACAL2075) ; `lectureUnique.test.jsx`.
- Non prouvé : le texte « Calcul en cours… la lecture de la simulation prend plus de temps que
  prévu… » existe dans `delaiReseau.js`, mais aucun test ne fixe ses mots.
- À voir à l'écran : une route réellement lente.

### ACAL2083 — 53 % ou 55 % de couverture
- **Source des deux parts** : 53 % = la part rangée avec la simulation, calculée sur la version de
  conception SIMULÉE (v3) ; 55 % = la part de la conception du jour (v5), lue par le chiffrage du
  lead. **La juste est celle de la conception du jour.**
- **Déjà corrigé dans le code** : `services/etapes/autoconsommation.py::relire_les_taux_a_la_conception`,
  appelée par la lecture du résultat (`services/electrique.py`), sert la part du jour et le dit.
  Prouvé par `tests/test_conso_couv_auto.py::test_r95_reprise_une_autre_consommation_sert_la_part_du_jour_et_le_dit`
  (exécuté vert). Les écrans lisent cette part servie (`TuilesResultat.jsx`, `TuileCouverture.jsx`,
  `chiffresServis.js`, `client/vueClient.helpers.js`).
- **Texte périmé** : la piste « empreinte » de la tâche a été écartée (boucle moteur ↔ simulation).
  Phrase proposée : « fini quand la lecture du résultat sert la part de la conception du jour et
  dit quand elle diffère de la simulation rangée ».
- Reste : cette voie n'est pas inscrite dans `docs/audits/decisions.yml` ; les réserves 1 à 5 de
  `lot26/tests-ecrans.md` restent à trancher. Non vérifié sur un vrai dossier.

### ACAL1305 — « Ce qui est déjà sûr »
- Tests nommés, exécutés verts : `DiagrammePertes.test.jsx` › « ACAL1305 — « N étapes sur M »
  seulement si… », « …MÊME carte… », « ACAL1305 (D-ACAL-233) — « Ce qui est déjà sûr » s'affiche
  toujours… ».
- À voir à l'écran : la couleur « bleu nuit ».
