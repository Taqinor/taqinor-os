PRÊT À JUGER 003a4f9641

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
- **Deux autres valeurs servies changent, sur les nouvelles créations et resynchronisations seulement.** A13 : la toiture
  d'un devis dont la pose est un champ au sol disait « Zone 2, Nord, 0 panneau, 0 kWc » ; elle dit la vraie pose (cas
  d'essai : 28 panneaux, 20,02 kWc, Sud). A14 : le ratio DC/AC d'un devis à plusieurs onduleurs passe de 14,59 à 0,97
  (verdict conforme). Les données rangées des devis envoyés ou signés ne sont pas touchées.
- **C7, décision de l'orchestrateur, à confirmer par le fondateur demain** : « on ne supprime PAS en silence une ligne qu'un
  vendeur a pu ajouter ; mais (a) une ligne dont la FICHE dit le même rôle qu'une ligne décidée (fiche protection face au
  coffret décidé) est traitée comme contredite, la fiche passant avant le nom ; (b) toute ligne gardée sans rôle ni fiche à
  côté d'une ligne décidée du même genre par son nom est signalée dans la réponse ». C6 et C7 ne changent que le contenu, donc
  le total, des versions créées ou brouillons recomposés après la mise en service ; aucun devis envoyé ou signé.
- **A15 attend une décision du fondateur** (question exacte à sa section).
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

**Échecs dus à l'environnement** : pas de MinIO ici (port 9000). `test_cal206_feu_vert` échoue donc à l'envoi d'une photo de
visite, et `test_acal_remise_document` n'a pas fini en 105 s. À lire en CI.

## Pour cloud B

- **A17** : « Bloqué : Terre et protections » vient seulement de l'écran, `documents/ColonneDocuments.jsx:127`
  (`etatSelonLesControles`) : le premier contrôle bloquant de « Prêt à envoyer ? » est écrit sur toute carte prête. Le
  serveur ne refuse aucun téléchargement pour ce motif. La carte doit lire `disponible` et `motif_indisponible` de
  `GET sorties/` ; le contrôle reste un avertissement (« À régler avant l'envoi : … »), pas « Bloqué ».
- **A13** : nouvelle clé `etude_params.toiture.pans[].kind`, valeurs `sol`, `ombriere`, `facade` ; absente sur un pan de toit.
- **A2** : le champ reste `revision.lignes_changees`.
- **C7** : `revision.non_appliquees[]` garde sa forme `{champ, raison}`. Une ligne douteuse y arrive avec `champ: 'composition'` et
  `raison: « <ligne> : gardée, à vérifier : peut faire double avec « <ligne décidée> » »`. L'écran doit montrer cette liste
  après « Réviser » comme après « Mettre à jour » (`BandeauConception.jsx` la lit déjà ; je n'ai pas vérifié l'autre).
- **A21** : `GET resultat/`, `suppose[]`, nouvelle entrée `{code: 'puissance_module_surface', libelle, valeur, champ, cible}` par
  champ au sol ou ombrière dont la puissance du module est vide ; `cible` = `{onglet: 'terrain', champ: 'cal-terrain-puissanceWc'}`
  (ou `ombriere` ; `null` pour une façade). « Ce que ce résultat suppose » la reçoit sans changement. L'en-tête
  (`atelier/coque/projet.js:101`) écrit toujours le kWc seul : à lui d'ajouter « supposé » quand cette entrée est là.
- **A20** : le contrôle « Matériel électrique désigné » peut dire « Désigné, absent du catalogue de vente » (`a_regler`).

## Constats de la critique (C1 à C7)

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

### C3, réviser reconnaît une ancienne ligne à son rôle et à sa fiche : corrigée
- Commit : 69680f60bb. Le nom seul laissait passer deux onduleurs ou deux batteries sur la version révisée.
- Test : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_contredite_par_le_role_ou_la_fiche_avant_le_nom`.
- Fichier : `ventes/domain/revision_lignes.py`.

### C4, ligne de provenance inconnue en commercial, industriel et agricole : corrigée
- Commit : f997b3786d. Elle est maintenant gardée et dite, comme en résidentiel.
- Tests : même classe, `test_lot90_ligne_inconnue_gardee_commercial`, `…_industriel`, `…_agricole`. Fichier de test
  rejoué avec `test_qjr403_quantites_soeurs` : 54 OK. `test_ciq120_devis_auto_ci` : 94 OK.
- Fichiers : `ventes/domain/revision_lignes.py`, `ventes/conception/brouillons.py`.

### C5, rouges de la PR #1770 : corrigés
- Commits : f225284a28, 9c35bf432e (contrat OpenAPI régénéré, 0 avertissement, réponse de « réviser » décrite ; `VarianteEnum`
  est scindée, `LigneDevisVarianteEnum` en sort). `sans_insistance` devient privée (son seul lecteur est dans son module). `test_mettre_a_jour_le_brouillon…` :
  la doublure de devis porte des lignes. `test_public_views_importe_les_poids…` exige maintenant que la page passe par la
  dérivation unique et que celle-ci importe les poids. 14 OK.

### C6, pompage : ni onduleur, ni batterie, ni accessoire de batterie : corrigée
- Commit : f154a91d2d. En agricole, le rôle C&I déclaré ou lu sur la fiche compte aussi, puis le nom. La ligne écartée est dite
  dans `revision.lignes_changees`.
- Test : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot90_pompage_ni_onduleur_ni_batterie_ni_accessoire_de_batterie_garde`,
  par la route `reviser/` : boîtier BOS-B-PDU-2-A, rack BOS-B Pro, onduleur et batterie qui n'ont que `role_ci`, « Coffret pour
  batterie ». Rouge avant ; vert sur ce commit seul (5 tests du même sujet OK).
- Fichier : `ventes/domain/revision_lignes.py`.

### C7, lignes sans « Rôle de devis » à côté du tableau et de l'installation : corrigée selon la décision en tête
- Commit : 462fc0a26a. (a) fiche « protection » face à un coffret décidé du même côté (AC, DC, ou les deux) : la ligne part, dite
  dans `lignes_changees`. Un rôle déclaré sur le produit garde la main. (b) sans rôle ni fiche : gardée, et la réponse
  nomme la ligne qu'elle peut doubler (protection, pose, transport, suivi).
- Conséquence à savoir : un « Coffret parafoudre » ajouté à la main sera aussi signalé à côté d'un tableau. Il reste sur le devis.
- Tests : même classe, `test_lot90_double_possible_sans_role_ni_fiche_garde_et_dit` et
  `test_lot90_fiche_protection_face_au_coffret_decide_contredite`, rouges sans le correctif. La classe : 10 OK ; le reste du fichier :
  6 OK ; `test_reviser_devis_service`, `test_qjr407_…`, `test_acal_devis_revise_evenement` : 45 OK.
- Contrat OpenAPI : la forme de la réponse n'a pas changé ; résultat de la vérification dans « Gardes ».
- Fichiers : `ventes/domain/revision_lignes.py`, `ventes/conception/brouillons.py`.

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
  pas gardés. Commercial, industriel et agricole : voir C4.
- Vu, non corrigé : sur un devis retouché, la version suivante gardait 11 panneaux quand la conception en recommande 27,
  et le lien vers la conception avançait quand même.
- Tests : `ventes/tests/test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests` (3 `test_lot90_…`), OK.
- Voisins joués, OK : `test_ciq120_devis_auto_ci` (94), `test_ciq116_taille_ci` + `test_agent_actions` (177),
  `test_agr223_copies_devis_agricole` + `test_adev42_garde_actions_modifiabilite` (8), `test_qjr_empreintes_etudes` (16).
  `test_pv78_conception_lead` : 50 OK en trois parts (16, 11, 23). **Trois de ses classes n'ont pas fini en 15 min**, sans
  échec affiché : `ConceptionSurLaFicheLeadTest`, `FicheEtDevisMemeVerdictTests`, `RecommandationSuivieOuChoisieTests`
  (le temps passe dans le balayage des tailles, fichiers non touchés ici). À lire en CI.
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

### A11, ACAL927 : corrigée
- Commit : 389a43c3fe. Le kit de fixation se reconnaît à sa fiche, puis à son nom : un kit tarifé n'est plus dit absent.
- Tests : `ventes/tests/test_qjr403_quantites_soeurs.py`, `test_lot90_le_kit_se_reconnait_a_sa_fiche_puis_a_son_nom` et
  `test_lot90_le_kit_nomme_autrement_suit_aussi`. `test_composition_source_unique` : 57 OK.
- Fichiers : `ventes/domain/composition_residentielle.py`, `ventes/domain/pipeline.py`.

### A12, « aucun calepinage lié » alors qu'il l'est : corrigée
- Commits : 2b9de73bd1, cdc98dbc78. Deux causes : lier ou délier ne relisait pas l'étude du brouillon ; et une pose liée mais
  pas simulée rendait le même motif qu'une absence de lien. Elle dit maintenant « aucune simulation du calepinage ».
- Seuls les brouillons actifs sont relus ; envoyés et acceptés comparés ligne à ligne, identiques.
- Test : `calepinage/tests/test_services_liens.py::LierDevisTest::test_lot90_lier_puis_delier_relit_l_etude_du_brouillon_jamais_d_un_envoye`
  (l'étude de pompage y est doublée).
- Le second commit corrige une régression de ma première version : la révision calculait les études de la V2 deux fois
  (`test_acal_resync_annonce::…::test_version2_duree_etudes_de_la_v2_calculees_une_fois_forcees`, rouge puis OK).
- Joués : liens, archivage, unicité 38 OK ; `test_acal_reviser_relie` 28 OK.
- Fichiers : `ventes/domain/{etudes,pompage_pose}.py`, `ventes/services.py`, `calepinage/services/{liens,archivage}.py`,
  `calepinage/selectors_devis.py`.

### A13, toiture servie d'un champ au sol : corrigée (valeur servie, voir en tête)
- Commits : 19104ada5d, ca6db27f57. Cause : la lecture de la toiture ne voyait que les zones de toit, jamais les surfaces de pose.
- Test : `ventes/tests/test_lire_layout_surfaces_pose.py`, `test_lot90_la_toiture_du_devis_dit_le_champ_au_sol_jamais_une_zone_vide`, 13 OK.
- Joués : `test_pv18_sync_layout` + `test_acal_resultat_servi_livrables` 87 OK ; `test_acal_resync_annonce` : 67 OK et un rouge,
  celui d'A12 ci-dessus, corrigé depuis.
- Fichiers : `ventes/domain/{geometrie,creation_calepinage,resynchronisation,pose_dessinee}.py`.

### A14, ratio DC/AC de 14,59 : corrigée (valeur servie, voir en tête)
- Commit : 41a8cae7b7. Le ratio était rapporté à un seul onduleur quand quinze sont retenus.
- Test : `ventes/tests/test_pv41_conception_electrique.py::VerdictHybrideCalepinageDevisTest::test_lot90_le_ratio_se_lit_sur_tous_les_onduleurs_retenus`.
- Fichiers : `ventes/conception/{porte_calepinage,valeurs}.py`.

### A15, m³/jour d'un pompage sur la vraie pose : impossible sans décision
- ACAL1201 demande que l'eau suive la pose, donc une simulation ; or un pompage ne se simule pas (`moteur.pose_reelle` rend
  `None` pour l'agricole). La pose n'est donc jamais lue. D-ACAL-325 accepte les pans dessinés sans simulation, mais
  seulement en résidentiel, commercial et industriel. Les lire en pompage change le m³/jour imprimé au client.
- **Question** : pour un devis de pompage en brouillon, le m³/jour doit-il se calculer sur l'inclinaison et l'orientation des
  pans dessinés, sans simulation, ou rester sur le plan de référence du site ? Aucun code changé.

### A16, simulation périmée aussitôt relancée : corrigée
- Commit : 69d45dbf98. La relance prenait l'onduleur de l'option « avec » quand le calepinage lit celui de l'option portée par
  le devis. Les deux messages disent « La simulation affichée n'est donc pas à jour ».
- Test : `calepinage/tests/test_moteur_async.py`, `test_lot90_la_pose_se_simule_avec_l_onduleur_de_l_option_que_porte_le_devis` ;
  54 OK. Voisins : 19 et 43 OK.
- Fichiers : `calepinage/services/{equipements,pose_pour_moteur}.py`, `calepinage/tasks.py`, échantillon `calepinage_resultat.json`.

### A17, carte « Bloqué » dont le bouton télécharge : écran pour cloud B, un vrai désaccord serveur corrigé
- Commit : 10d550811c. Le « Bloqué » du constat vient de l'écran (section « Pour cloud B »).
- Désaccord inverse trouvé : quand la société exige l'approbation ou le feu vert, l'inventaire disait « disponible » une pièce
  d'exécution que son téléchargement refusait (409). Il lit maintenant la même porte et sert le texte du refus.
- Test : `calepinage/tests/test_acal_portee_approbation.py`, `test_lot90_l_inventaire_dit_disponible_ce_qui_se_telecharge`
  (rouge avant). Avec les voisins : 66 OK ; `test_cal175_sorties` et contrats : 85 OK.
- Fichier : `calepinage/views/sorties.py`.

### A18, liste en 500 sur une page tardive : corrigée pour la cause trouvée
- Commit : 0c7975ad76. Un seul dossier dont le dernier verdict « Prêt à envoyer ? » est illisible faisait tomber toute sa page.
  Il est maintenant servi sans compte de points.
- Test : `calepinage/tests/test_acal_liste_forme.py`, `test_lot90_toutes_les_pages_se_lisent_avec_des_dossiers_abimes` : toutes les
  pages d'un jeu de dossiers abîmés (résultat nul ou non objet, document illisible, devis supprimé, module hors catalogue,
  lead disparu, pertes et verdicts illisibles). Rouge avant. Seul le verdict illisible faisait tomber la page.
- **Pas prouvé** : que ce soit la cause exacte du 500 vu à l'écran, dont je n'ai pas la trace. `page_size` est plafonné à 200.
- Joués : le fichier hors tri par titre 58 OK ; `test_api_liste` + budgets 172 OK.
- Fichier : `calepinage/services/lecture_liste.py`.

### A19, « Dossier électrique · À compléter » sans champ : corrigée
- Commit : 18b8d06beb. La cible servie est la première case de raccordement vraiment vide (onglet et champ).
- Test : `calepinage/tests/test_calx245_terre_continuite.py::CibleDeLaJustificationTest::test_lot90_dossier_a_completer_mene_a_la_premiere_case_vide`,
  rouge avant, fichier 16 OK. Voisins : 129 et 62 OK. L'id du champ est lu dans `Raccordement.jsx`, l'écran n'est pas joué.
- Fichiers : `calepinage/services/{raccordement,pret_a_envoyer}.py`.

### A20, onduleur « introuvable » et « Désigné » : corrigée
- Commit : be4fbdc5c5. Cause : le calepinage acceptait tout produit de la société avec une fiche, le moteur exige le catalogue
  vendable (actif, avec prix, bon genre). Le contrôle lit maintenant le jugement du bandeau, avec sa phrase.
- Test : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_onduleur_designe_hors_du_catalogue_de_vente_n_est_pas_dit_designe`
  (sans prix, puis archivé), rouge sans le correctif. Voisins : 167, 108 et 78 OK.
- Fichiers : `calepinage/services/pret_a_envoyer.py`, `ventes/conception/porte_calepinage.py`, `ventes/selectors_conception.py`.

### A21, kWc d'un champ sans puissance de module : corrigée côté serveur (supposition dite)
- Commit : 003a4f9641. Cause : `chaines.bloc_pose` compte un pan sans module au module désigné à l'étape Électrique (16 × 715 Wc =
  11,44 kWc) sans le dire, alors que le devis exige la puissance saisie sur la surface et refuse.
- Le kWc servi ne change pas : la simulation est faite avec ce module. Il est maintenant annoncé, avec la case à remplir. Entrée
  posée à la lecture : ni résultat rangé, ni empreinte de document changés.
- Un pan de toit sans module n'est pas annoncé ici : le constat porte sur les surfaces de pose, que le devis refuse.
- Test : `calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisCheminReelTest::test_lot90_un_champ_au_sol_sans_puissance_de_module_dit_celle_qui_est_supposee`,
  par la route `resultat/`, rouge avant (11,36 kWc servis, rien de dit). Voisins : 135, 132, 115, 74 et 72 OK.
- Fichiers : `calepinage/services/suppositions.py`, `calepinage/views/electrique.py`, `core/calepinage/pans_poses.py`.

### A22, ACAL1253, copie sans « repris de l'original » : corrigée
- Commit : e18ccf0bc7. Cause : quand la conception du lead ne donne pas d'onduleur, l'original affiche celui de son devis lié ;
  la copie ne lisait que la conception et n'écrivait rien. Elle reprend maintenant l'onduleur du devis lié, avec sa marque.
- Deux cas n'écrivent toujours rien, exprès : un original sans devis lié (l'onduleur affiché n'est qu'une proposition du calcul),
  et une copie sur le même lead. Je n'ai pas pu vérifier que les deux dossiers du constat sont dans le cas corrigé.
- Test : même classe, `test_lot90_la_copie_reprend_l_onduleur_du_devis_quand_la_conception_n_en_donne_aucun`, rouge avant.
  Le fichier et ses voisins (`test_acal_dupliquer_cible`, `test_api_variantes`) : 23 + 92 OK.
- Fichier : `calepinage/services/variantes.py`.

## Gardes avant la dernière poussée
Marqueurs de conflit, `flake8`, `check_forme_code`, `check_test_placement`, `codemap_fingerprint --check`, `lint-imports`
(22 contrats) et `check_duplicats_litteraux` : verts. `makemigrations calepinage --check` : aucun écart.
Rejouées sur 003a4f9641. Contrat OpenAPI vérifié sur 462fc0a26a (C7) : à jour, 0 avertissement ; A21, seul commit de code après,
ne touche aucun sérialiseur ni aucune route.
Suite Django complète : non jouée ici, la CI juge.
