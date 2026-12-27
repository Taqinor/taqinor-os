PAS PRÊT

# Lot 90, cloud A (serveur) : rapport

Branche `lot90/cloud-a-serveur`, tirée de `origin/main` 11dee73e6c.

## À lire d'abord

- **Rouge `bandit` de la PR #1770 : corrigé par 44bb8de994.** Deux B608, pas un : la requête de `lecture_liste.py` et une
  requête de mon test `test_calx390_budgets_requetes.py`. La première est écrite en toutes lettres, seuls la société et
  les identifiants sont liés ; la seconde passe par l'ORM. B310 de `pvgis_profils.py` : c'est l'ancien appel, déplacé ;
  la baseline le reconnaît toujours (il n'apparaît pas quand bandit est lancé depuis la racine avec `-b`). Joué :
  `bandit -r backend/django_core -ll -b .bandit.baseline`, code 0 ; semgrep, règles maison, sur les fichiers changés,
  code 0. **Pas joué** : le pack public `p/django` (semgrep.dev fermé ici). Ni baseline ni `nosec` touchés.
- **Un chiffre servi au client change (A4)** : les barres mensuelles de la page client et du PDF résidentiel. Exemple
  recalculé sur la pose d'essai du test, 12 668 kWh par an (total inchangé), en kWh de janvier à décembre :
  avant 678, 781, 1076, 1253, 1414, 1449, 1449, 1300, 1105, 900, 661, 602 ;
  après 686, 781, 1052, 1190, 1359, 1415, 1462, 1365, 1120, 926, 706, 606. L'écart dépend du toit et du lieu. Concernés : devis résidentiels de niveau de règles 15 ou
  plus dont la base de production porte douze mois, **brouillons et devis envoyés après la mise en service seulement**
  (C2). Un devis envoyé ou signé avant garde ses 12 barres et l'empreinte de son PDF au bit près.
- **Deux règles se contredisent sur ce point, à trancher par l'orchestrateur** : ACAL999 dit « devis déjà envoyés :
  inchangés », D-ACAL-181 (05/12/2026) dit que toute correction touche aussi les devis envoyés, sans nouvelle coupure.
  J'ai suivi la plus stricte, celle de la commande C2, avec le mécanisme déjà en place (clé posée au premier démarrage).
  Pour appliquer D-ACAL-181 : une ligne, `regles_calcul.barres_de_la_pose_ouvertes`.
- **Une désignation de ligne change (A9)** : seulement pour une composition neuve, et seulement si la fiche de l'article
  porte sa tension. Les articles semés par `seed_catalogue` n'en portent pas : sans saisie en Stock, rien ne change.
- **Une migration (A8)** : `calepinage/0046`, une colonne et la réécriture de textes, réversible.
- **Deux clauses d'A6 contestées**, et **rien à corriger pour A3 et A7** : raisons ci-dessous.
- **Pour cloud B (A2)** : `reviser` rend une clé `revision` (forme plus bas) et peut répondre 409 `calepinage_occupe`.

**Limite de l'environnement** : base PostgreSQL locale dont les tables viennent des modèles, sans rejouer les
migrations. Les tests Django cités ont tourné là ; la CI reste le juge.

## Constats de la critique (C1 à C5)

### C1, onduleur désigné et refusé : corrigée
- Commit : c279e9f0e7. `ventes/conception/moteur.py` importait un nom que j'avais renommé en A1 : la conception tombait.
- Le test existant doublait ce nom, il cachait l'import mort ; il ne double plus que le catalogue.
- Tests : `ventes/tests/test_pvcompat_verdicts.py::RefusJugeLOnduleurDesigneTest`, dont
  `test_lot90_designe_refuse_le_materiel_du_moteur_prend_le_relais_et_c_est_dit` ; rouges avant (3 erreurs).
- Balayage par script des noms retirés par la branche dans les fichiers changés : seul celui-là avait encore un lecteur.

### C2, les 12 barres d'un devis déjà parti : corrigée
- Commit : 6e9b81a304. Clé de mise en service `en-service:ventes.barres_de_la_pose`, comme les règles précédentes.
- Test : `ventes/tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest::test_acal1237_…` : brouillon et envoyé après,
  barres de la pose ; envoyé avant, données et empreinte identiques à celles d'avant ; signé avant, mêmes barres.
  34 OK ; rouge avec la coupure neutralisée. Voisins `test_regles_calcul_*` : 117 OK.
- Fichiers : `ventes/selectors_deploiement.py`, `ventes/domain/regles_calcul.py`, `ventes/quote_engine/etude_chiffrage.py`.

### C5, rouges de la PR #1770 : tests et fonction corrigés, contrat OpenAPI en cours
- Commit : f225284a28. `sans_insistance` devient privée (son seul lecteur est dans son module). `test_mettre_a_jour_le_brouillon…` :
  la doublure de devis porte des lignes. `test_public_views_importe_les_poids…` exige maintenant que la page passe par la
  dérivation unique et que celle-ci importe les poids. 14 OK.

## Tâches

### A1, ACAL2052 : corrigée
- Commits : 4c65109f7a, 17ba46af33, 24c681407a, et celui qui porte ce rapport.
- Un onduleur actif dont la fiche est incomplète dit maintenant « sa fiche technique est à compléter : <champs> ».
  « plus au catalogue » reste réservé au produit supprimé, archivé ou d'une autre société.
- Jumeaux : module et onduleur désignés sur le lead (`porte_calepinage.py`) disent « sans prix » ou « autre genre »
  quand c'est la vraie cause. Batterie : distinguait déjà « introuvable » et « sans prix »
  (`ventes/domain/creation_calepinage.py`), rien à changer.
- Tests : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_onduleur_actif_a_fiche_incomplete_dit_le_champ_a_remplir_jamais_plus_au_catalogue` ;
  `ventes/tests/test_conception_lead.py::test_e6b1_designation_sans_prix_jamais_un_refus` et `…archivee…`.
- Joué : `manage.py test apps.calepinage.tests.test_acal_regle_de_copie`, 63 tests OK ; `test_conception_lead -k e6b1` OK ;
  rouge constaté avec le correctif retiré.
- Fichiers : `calepinage/services/{equipements,devis,variantes}.py`, `ventes/conception/porte_calepinage.py`, les deux tests.

### A2, « Réviser le devis » : corrigée
- Commit : fb5c6dc71d (golden `split_dm_rev` recapturé dans b55b9923dd).
- Une ligne que la conception ne décide pas et dont on ignore la provenance est gardée ; chaque ligne qui change est
  dite. Rouge avant : « Câble solaire 6 mm² 60 m » et « Coffret parafoudre maison » disparaissaient sans un mot.
- Attente : la source météo n'est plus attendue qu'une fois par geste, le calepinage est rattaché dans la transaction,
  et un calepinage occupé répond tout de suite 409 sans rien écrire. La cause des 240 s (verrou tenu par un calcul de fond
  qui réessaie la météo) est la plus probable, **pas prouvée en production**.
- **Champ servi en plus, pour cloud B** : `revision` = `{lignes_changees: [{designation, avant: "18"|null, apres: "27"|null,
  variante: ""|"sans"|"avec"}], non_appliquees: [{champ, raison}], simulation_a_relancer: bool, message_simulation: str}`.
  `avant` nul = ligne ajoutée, `apres` nul = ligne retirée. Refus possible : 409 `{detail, code: "calepinage_occupe"}`.
- À savoir : un câble remplacé par un câble composé, et un nombre de batteries décidé par la conception, sont listés,
  pas gardés. En commercial, industriel et agricole, une ligne de provenance inconnue est listée, jamais gardée seule.
- Vu, non corrigé : sur un devis retouché, la version suivante gardait 11 panneaux quand la conception en recommande 27,
  et le lien vers la conception avançait quand même.
- Tests : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests` (3 `test_lot90_…`), OK.
- Voisins joués, OK : `test_ciq120_devis_auto_ci` (94), `test_ciq116_taille_ci` + `test_agent_actions` (177),
  `test_agr223_copies_devis_agricole` + `test_adev42_garde_actions_modifiabilite` (8), `test_qjr_empreintes_etudes` (16).
  `test_pv78_conception_lead` : 50 OK en trois parts (16, 11, 23). **Trois de ses classes n'ont pas fini en 15 min**, sans
  échec affiché : `ConceptionSurLaFicheLeadTest`, `FicheEtDevisMemeVerdictTests`, `RecommandationSuivieOuChoisieTests`
  (le temps passe dans le balayage des tailles, fichiers non touchés ici). À lire en CI.
  Non terminée ici : la génération du schéma `spectacular`.
- Fichiers : `ventes/domain/{revision_lignes,revision}.py`, `ventes/conception/brouillons.py`,
  `ventes/views/devis_cycle.py`, `parametres/{pvgis_profils,temperatures_tmy}.py`.

### A3, ACAL589 : déjà corrigée sur main pour le Technicien, le reste contesté
- Commit (test seul) : b55b9923dd.
- Le 403 des commerciaux sur le plan de pose du **chantier** est une décision du fondateur (19/12/2026, ACHT1427,
  `installations/permissions.py`). Le plan de pose du **calepinage** suit déjà le droit de sa fiche.
- Test : `installations/tests_cal245_bloc_calepinage.py::PlanPoseRouteTest::test_lot90_commerciaux_lisent_l_etat_du_chantier_et_le_plan_au_calepinage`, 8 OK.

### A4, ACAL999 : corrigée (chiffre client, voir en tête)
- Commit : b222417798. La page et le PDF servent les douze mois de la base de production, plus un profil réparti.
- Tests : `ventes/tests/test_acal_ombrage_etude_devis.py` (34 OK, dont
  `test_lot90_la_page_sert_les_douze_mois_de_la_base_sinon_le_profil_du_maroc`) ; `test_quote_engine_residential` 8 OK ;
  `test_split_devis_public` 9 OK après recapture de `split_pv_economie.json`.
- L'empreinte des données du PDF change : un PDF déjà rendu est refait à la demande suivante.
- Fichiers : `ventes/quote_engine/{productible,etude_chiffrage,builder}.py`, `residential/charts.py`,
  `ventes/public/payload_economie.py`.

### A5, ACAL2173 : corrigée ; les 5 s sont à mesurer sur la pile de revue
- Commits : b6cfab1399, 44bb8de994. Cause : une seule requête, mais qui décompressait douze fois la série horaire de chaque ligne.
- Mesuré ici, 50 calepinages simulés : page 0,64 s → 0,15 s ; blocs lus 11 155 → 1 872.
- Test : `calepinage/tests/test_calx390_budgets_requetes.py`, `test_lot90_cinquante_simulations_lourdes_ne_sont_ouvertes_qu_une_fois_chacune`
  (rouge sans le correctif). `test_api_liste` 129 OK.
- `test_acal_liste_forme` : 1 échec, `test_tri_titre_suit_le_nom_affiche_sans_casse_ni_accents`, **aussi rouge sans mon
  changement** (tri des accents de la base locale, cause probable). À relire en CI.
- Fichier : `calepinage/services/lecture_liste.py`.

### A6, ACAL2024 : corrigée pour le verdict de batterie, deux clauses contestées
- Commit : be3b48365c. `batterie_verdict.py` lit l'autoconsommation directe dans ses flux, sans second bilan ; même chiffre.
- Test : `calepinage/tests/test_calx188_batterie.py::…::test_acal793_faits_de_deux_jours_connus` (0 appel au bilan), 41 OK.
  Voisins et goldens : 51, 67 et 125 OK, aucun golden déplacé.
- Contestée, `etapes/autoconsommation.py` : D-ACAL-324 (23/12/2026) dit l'inverse pour un résidentiel sans batterie, la
  simulation horaire prime la conception.
- Impossible, `cible_couverture.py` : le tableau de tailles de la conception ne couvre que les tailles proches de la
  recommandation ; il faudrait y ranger plus de données.

### A7, ACAL2025 : rien à corriger, preuve ajoutée
- Commit (test seul) : 0ebf4d13fd. D-ACAL-362 inscrit la seule exception : le devis lié donne l'onduleur quand la
  conception n'en donne aucun.
- Tests : `calepinage/tests/test_acal_design_context_devis.py::LignesDuDevisPlusSourceTest`, les deux `test_lot90_…` : l'onduleur de la
  conception ne lit pas le devis, et la liste fermée des lecteurs. 3 OK.
- Pour l'orchestrateur : le « fini quand » du plan reste à aligner sur D-ACAL-235 et D-ACAL-362.

### A8, ACAL2152 (D-ACAL-377) : corrigée
- Commits : 18ae008212, 0b43ea55c1.
- Les textes du code étaient déjà en minuscules ; restaient ceux rangés chez les sociétés, sur cinq réglages. La migration
  `0046_acal2152_textes_sans_insistance` ne réécrit qu'un texte resté égal à l'original.
- Piège évité : ce texte entre dans l'empreinte des simulations, une réécriture simple les aurait toutes périmées.
  L'original est gardé dans `ParametresCalepinage.textes_d_origine`, lu par l'empreinte, jamais servi.
- Migration jouée sur une base jetable avec le texte exact : aller, retour, texte d'origine rendu.
- Effet voulu : « Retirer le profil » reconnaît de nouveau ces valeurs. Les textes figés dans un résultat déjà rangé
  changent à la simulation suivante.
- Test : `calepinage/tests/test_calx145_parametres_simulation.py::ProfilDepartApplicationTest::test_lot90_acal2152_les_textes_d_origine_perdent_leurs_majuscules_sans_perimer`.
  Joués avec les voisins (empreinte, réglages, liste, goldens) : 149, 102 et 65 OK.

### A9, tension des protections DC (D-ACAL-380) : corrigée
- Commit : 1ab463722e. « Protection DC par chaîne 1000 V », « Parafoudre DC par chaîne 1500 V » : la tension est celle de la
  fiche de l'article vendu (`prot_tension_v`). Fiche muette ou à zéro : ligne identique au caractère près.
- Devis envoyés et signés : inchangés, la désignation est rangée à la création. Une version révisée est recomposée : si la
  fiche a reçu sa tension entre-temps, l'ancien et le nouveau libellé sont listés comme retiré et ajouté.
- Test : `ventes/tests/test_ciq115_composition_ci.py::CompositionTests::test_lot90_la_tension_de_la_fiche_est_ecrite_sur_les_deux_lignes_dc`
  (rouge sans le correctif ; prix, quantité et classement panneau / onduleur / batterie inchangés).
- Joués : composition + bordereau + conception électrique 135 OK, PDF commercial 51 OK, devis automatique 64 OK, flux C&I
  68 OK, goldens de conception 22 OK sans recapture.
- Côté cloud B : `frontend/src/features/ventes/quote/profilCi.js` reprend déjà la désignation servie, rien à y changer (lu,
  pas joué). `solar.js` : non joué.
- Fichier : `ventes/moteur_ci/composition.py`.

### A10, ACAL2026 : les deux preuves ajoutées, aucun défaut trouvé
- Commit (tests seuls) : f3f1dfac84, dans `calepinage/tests/test_plan_par_defaut.py::PlanParDefautTest`, 16 OK.
- `test_lot90_le_toit_suppose_n_a_aucune_ombre_proche` : le mutant `shading12x24` à 0,5 est maintenant tué.
- `test_lot90_les_quatre_pertes_de_depart_pesent_leur_valeur_sur_le_plan` : salissure 3 %, dégradation 1,5 % (PERC) ou 1 %
  (TOPCon), indisponibilité 2 %, câbles 1,5 % et 1 %. Chaque étape retire exactement sa valeur, posée par le profil de
  départ ou saisie. Effet sur le cas d'essai : 202,8 → 189,5 (PERC). Mutant « indisponibilité à 3 » tué.
- Geste en ligne de commande (D-ACAL-230), à jouer dans `backend/django_core` sur l'ERP d'essai, avec une société au
  profil de départ appliqué. **Pas joué jusqu'au bout ici** : base vide et PVGIS fermé ; il s'arrête sur le refus nommé
  « Choisissez le mode météo ». Attendu : pente 20 puis 18, `False` pour l'ombre proche, 0 calepinage créé.

```bash
python manage.py shell <<'PY'
from apps.calepinage.models import Calepinage
from apps.calepinage.services.plan_par_defaut import simuler_plan_par_defaut
from authentication.models import Company
societe = Company.objects.order_by('pk').first()
avant = Calepinage.objects.count()
for pente in (None, 18):
    plan = simuler_plan_par_defaut(societe, 33.5731, -7.5898, 21.6, pente=pente)
    print(plan['nb_panneaux'], 'panneaux', plan['kwc'], 'kWc, pente', plan['pente_deg'], ':', plan['production_annuelle'], 'kWh/an')
    print(plan['production_mensuelle'], plan['version_moteur'], 'ombre proche :', 'shading12x24' in plan['document'])
    print([s['message'] for s in plan['suppositions']])
print('calepinages créés :', Calepinage.objects.count() - avant)
PY
```

## Gardes avant la dernière poussée
Marqueurs de conflit, `flake8`, `check_forme_code`, `check_test_placement`, `codemap_fingerprint --check`, `lint-imports`
(22 contrats) et `check_duplicats_litteraux` : verts. `makemigrations calepinage --check` : aucun écart.
Suite Django complète : non jouée ici, la CI juge.
