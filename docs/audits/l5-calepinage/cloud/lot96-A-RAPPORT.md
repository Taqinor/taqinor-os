# Lot 96, cloud A (côté serveur) : rapport

Branche `lot96/cloud-a-serveur`, partie de `origin/main` (`f719622de`). Un commit par tâche, aucune PR, rien de coché, `frontend/src` non touché.

**État : tâches 1, 2 et 3 faites et poussées. Tâche 4 : la commande de liste est livrée, la lecture du câblage réel par la simulation et par les contrôles servis n'est PAS faite** (où je me suis arrêté et pourquoi : plus bas).

**Mon installation, à savoir pour lire les résultats.** Pas de Docker ici : PostgreSQL 16 local, base d'essai créée SANS jouer les 2 454 migrations (tables créées depuis les modèles), pas de stockage de fichiers. Les tests qui dépendent des migrations, du stockage ou de l'ordre alphabétique de la base y rougissent aussi sur `main`. Les chiffres de temps sont ceux de ma machine, pas de ton ERP d'essai. PVGIS n'est appelé par aucun test ajouté (météo bouchonnée ou cache seul).

| Tâche | Commit | État |
|---|---|---|
| 1. ACAL2148 / L93K-1, aperçu à deux tailles | `f1bd82e6de` | fait, à rejouer chez toi sur 1033 / 1021 |
| 2. ACAL2148 / L93K-4 + D-ACAL-416, un seul chiffre | `3d78860028` | fait |
| 3. D-ACAL-421, chaînes automatiques à la température de la pose | `75b7a0606e` | fait ; liste à montrer au fondateur avant mise en ligne |
| 4. D-ACAL-420, câblage à la main | `02d9452402` | liste livrée ; correction NON faite |

---

## 1. ACAL2148 / L93K-1 : l'aperçu « 5 panneaux + batterie » (`f1bd82e6de`)

**Ce que j'ai mesuré.** La fiche du relecteur (`L93L-ACAL2148.md`, tête `c67cbe339`) date d'AVANT les corrections L1 (`b65c0fdc6`) et L2 (`7a6fa9b2e`) du lot 93, déjà dans `main`. Sur `main`, avec le dossier d'essai « 8 panneaux sans, 5 avec batterie » (4 produits au catalogue), je ne reproduis pas 60 s : un aperçu prend 1 à 2 s. Le temps restant est du calcul (choix de la taille, balayage), pas des lectures.

Ce qui restait mesurable et que j'ai retiré :

| Un aperçu, ma machine | Avant (`main`) | Après |
|---|---|---|
| Aperçu libre | 243 requêtes | 112 |
| Colonne « 8 sans batterie » | 188 | 98 |
| Colonne « 5 + batterie » | 141 | 75 |
| Les deux colonnes, comme l'écran les demande (deux appels) | 329 requêtes, 7 lectures du calepinage | **une réponse : 124 requêtes, 4 lectures** |

Causes retirées : le réglage des gammes de la société relu à chaque ligne de matériel (`ParametresGammes`, maintenant lu une fois par requête), la pose du calepinage relue pour chaque taille jugée (lue une fois), les lignes du devis relues.

**Ce qui est neuf : une seule réponse pour les deux colonnes, et la colonne « sans batterie » survit à l'échec de l'autre.** Voir « Champs neufs pour l'écran ».

**Test** (`apps/ventes/tests/test_pvuni_verite_unique_calepinage.py`, classe `ApercuDeuxTaillesTest`) : `test_l93k1_deux_tailles_une_reponse_lectures_bornees_et_la_colonne_sans_reste`. Il reproduit le devis à deux tailles, compare les économies à celles des deux appels séparés, borne les lectures (4 du calepinage, 4 du réglage des gammes, moins de 150 requêtes) et prouve que « sans » est servie quand le calcul « avec » lève. Rouge sans la correction (`KeyError: 'colonne_avec'`), vert avec. Le test borne le NOMBRE de lectures, pas un temps.

**Non vérifié.** Le temps sur ton ERP d'essai chargé (189 produits, dossiers 1033 / 1021). Je n'ai pas ces dossiers. Si l'aperçu y dépasse encore 30 s, la cause est ailleurs que ce que j'ai pu mesurer : me donner alors le temps par étape.

**À rejouer à l'écran.** Dossier à deux options de tailles différentes (1033 ou 1021), bascule sur « 5 panneaux + batterie » : la tuile doit rendre bien avant 30 s. Tant que l'écran n'envoie pas `imposes_avec` (travail de cloud B), il fait toujours deux appels : il profite des lectures en moins, pas de la réponse unique.

---

## 2. ACAL2148 / L93K-4 + D-ACAL-416 : un seul chiffre « sans batterie » (`3d78860028`)

**La règle.** La colonne « sans batterie » d'un devis à DEUX options lit la simulation heure par heure du calepinage, comme le fait déjà un devis « sans batterie » seul (D-ACAL-324). Elle vaut pour les devis neufs et les brouillons. L'aperçu de l'éditeur, le PDF et la carte du lead lisent le même calcul. Quand les deux options ont la même taille, la colonne est portée par l'étude de l'option « avec batterie » ; à deux tailles, par l'étude de l'option « sans ».

**Envoyés et signés ne bougent pas.** Un devis parti avec ses douze journées types les garde, même si la simulation existe depuis. Un devis parti sur la simulation garde celle de l'envoi quand le calepinage en range une autre.

**Tests** (même classe `ApercuDeuxTaillesTest`) :
- `test_d_acal_416_brouillon_un_seul_calcul_sans_batterie_a_l_apercu_au_pdf_et_sur_la_carte_du_lead` : quatre lectures du même brouillon (PDF, carte du lead, aperçu, aperçu à deux colonnes) égales entre elles et au-dessus des journées types ; puis le même contrôle avec les deux options à la même taille.
- `test_d_acal_416_un_devis_envoye_garde_sa_colonne_sans_batterie` : envoyé puis signé avant la règle, et envoyé sous la règle puis simulation changée.
- Les deux sont rouges sans la correction (`5514 not greater than 5514`), verts avec.
- Chiffres du dossier d'essai : 5 514 MAD/an en journées types, 5 824 sur la simulation (bouchon : 5 % d'autoconsommation de plus), aux quatre endroits.

**Tests existants retouchés parce qu'ils écrivaient l'ancienne règle** : `test_l93k4_…` (`test_acal_ecart_devis.py` : la colonne lit maintenant la simulation comme l'option seule), `test_hors_champ_rien_ne_change` et `test_l93f22_…` (`test_pvuni_…`), et le budget de requêtes de `test_conception_a_jour_aucun_noyau_appele` (`test_devis_auto.py`) : 450 → 465, mesuré 454, soit 6 requêtes pour les deux lectures de la simulation « sans batterie » que la règle demande.

**Suites jouées** : 19 modules autour du bilan sans batterie, de l'étude horaire, de l'envoi et de la conception : 983 tests, 3 rouges, tous trois des tests de l'ancienne règle cités ci-dessus ; corrigés, les trois modules rejoués : 172 tests verts.

**Observation, antérieure à ce lot et non corrigée.** Dans le dossier d'essai, ENVOYER le devis fait passer la colonne « sans batterie » de 5 514 à 5 442 MAD/an, avant toute simulation, sur `main` aussi. Je n'en ai pas cherché la cause (l'envoi reprend la batterie des lignes dans l'étude). Le test mesure donc « ne bouge plus APRÈS l'envoi ».

**À rejouer à l'écran.** Brouillon à deux options avec calepinage simulé : l'économie « sans batterie » de la tuile de l'éditeur, de la page 2 du PDF et de la carte du lead doit être la même. Un devis déjà envoyé : son PDF régénéré garde son chiffre.

---

## 3. D-ACAL-421 : les chaînes automatiques à la température de la pose (`75b7a0606e`)

**Repris du brouillon garé** (`claude/gracious-heisenberg-e3yza6`, rouge au lot 93) et du commit `2b436c5acd` (le rapport d'étude dit la température de chaque contrôle) : les deux s'appliquaient encore sur `main`. J'ai trouvé pourquoi le brouillon était rouge et je l'ai corrigé.

**La règle.**
- La composition automatique des chaînes lit, pan par pan, la température de cellule de la pose réelle (la même que le contrôle de tension par forte chaleur, D-ACAL-414), plus celle d'un panneau ventilé (66 °C environ). Exemple du test : 16 panneaux à plat sur la couverture faisaient 4 × 4, mis aussitôt en alerte ; ils font maintenant 6 + 5 + 5, sans alerte. Sur châssis : 4 × 4, comme avant.
- Le refus « chaîne trop courte » d'un câblage à la main cite la même température (« minimum 5 … 102 °C » dans le test).
- Jamais un panneau perdu : si la longueur minimale à la pose laissait des panneaux hors chaîne (8 panneaux, minimum 5), la composition du site est gardée et le contrôle le dit en alerte.
- **Un dossier enregistré garde ses chaînes.** Colonne neuve `Calepinage.chaines_a_la_pose` (migration `0048_chaines_a_la_pose`, additive et réversible) : vide pour tout l'existant, vraie pour un calepinage créé ensuite. Un dossier d'avant passe à la règle quand on le recompose : « Raccorder automatiquement » qui change ses chaînes, module, onduleur, optimiseur, longueur imposée ou nombre d'onduleurs changé, pose redessinée. Une copie au même endroit garde la règle de sa source ; vers un autre site, c'est une conception neuve.
- Un dossier d'avant garde son empreinte de simulation : aucune simulation rangée ne devient périmée à la mise en ligne. Elle le devient quand on le recompose.
- Un devis signé garde tout.

**Pourquoi le brouillon était rouge (31 tests, « simulation fraîche dite périmée »).** Deux causes, toutes deux dans la marque ajoutée à l'empreinte de la simulation :
1. les tests rangent une simulation calculée sur un objet d'essai sans la colonne, puis la relisent sur un vrai calepinage qui l'a : deux empreintes différentes. Corrigé dans l'objet d'essai (`PivotSansBase`), qui naît sous la règle comme un calepinage créé aujourd'hui ;
2. **un vrai défaut** : la LISTE des calepinages recalcule l'empreinte « saisies électriques » de son côté (`lecture_liste._parties_du_jour`) et ne connaissait pas la marque : chaque calepinage neuf simulé y aurait été dit « simulation périmée ». Une seule fonction sert maintenant les deux (`chaud_de_pose.marque_des_chaines`).

**La liste à montrer au fondateur (lecture seule).** Option neuve de la commande existante :

```bash
python manage.py lister_calepinages_chaud_de_pose --recomposition > calepinages_chaines_recomposees.csv
```

Une ligne par calepinage dont la composition automatique changerait si on le recomposait : société, calepinage, devis, référence, statut, pose, `panneaux_par_chaine` (aujourd'hui), `panneaux_par_chaine_recompose`, `alerte_apres_recomposition`. Numéros et références seulement, aucun nom de client. Hors liste : devis signé, câblage fait à la main, calepinage déjà composé à sa pose. Rien n'est écrit (une écriture est refusée et dite), aucune tâche en file, météo lue dans le cache seul (`--reseau` pour demander PVGIS, à ne pas utiliser tant qu'il est en panne : un calepinage sans météo en cache est compté « non jugé »). Sans l'option, la commande liste comme avant les calepinages qui passent en alerte, avec deux colonnes de plus.

**Rapport d'étude.** Le tableau des contrôles électriques écrit la température de chaque contrôle, comme l'écran. Le document imprimé change : `VERSION_RENDU` 17 → 18, empreinte du code de rendu calculée en lecture (`garde_rendu._empreinte_du_rendu()`), sans lancer `scripts/garde_rendu.py`. Les rapports déjà remis seront donc régénérés à la prochaine demande.

**Tests** (`apps/calepinage/tests/test_acal_multi_pans.py`, classe `ListeDuChaudDeLaPoseTest`) : `test_l_automatique_compose_a_la_temperature_de_la_pose`, `test_un_dossier_d_avant_garde_ses_chaines_tant_qu_on_ne_le_recompose_pas`, `test_la_liste_dit_ce_que_l_automatique_proposerait`, `test_d_acal_421_la_liste_des_compositions_qui_changeraient_ne_cite_que_celles_la` (neuf) ; `test_la_copie_au_meme_endroit_garde_la_regle_de_ses_chaines` (`test_acal_dupliquer_cible.py`) ; le tableau du rapport (`test_calx303_section_electrique.py`).

**Suites jouées.** Suite `apps.calepinage` entière sur le brouillon à peine corrigé : 9 812 tests, 100 rouges. Les 23 modules rouges rejoués sur l'arbre SANS la tâche 3 : 74 rouges y sont déjà (installation sans migrations ni stockage de fichiers, plus des écarts de chiffres déjà signalés au lot 93 dans `test_calx182_module_par_module`, `test_acal_annee_moyenne`, `test_acal_instant_utc`). Les rouges propres à la tâche 3 étaient la liste (`test_calx390_budgets_requetes`, une vingtaine) et trois empreintes figées ; corrigés, les mêmes modules plus ceux de la tâche donnent 515 tests, 78 rouges, dont un seul hors de la base (quatre variantes de `test_une_saisie_du_module_eteint_le_suivi`), corrigé à son tour : 174 tests verts sur les cinq modules concernés. **Suite entière sur le commit de la tâche 3, lue après coup** (`apps.calepinage`, `core.tests`, `test_pv41_conception_electrique`) : 13 581 tests, 76 rouges, dont 2 hors de la base. `core.tests.test_startapp_erp…test_generation_dans_tmp_produit_fichiers_valides` est déjà rouge sur l'arbre d'avant la tâche 3 (rejoué : rouge). `test_inventaire_note_et_pack_disponibles_sur_calepinage_frais` était VERT avant la tâche 3 et rouge après : une vraie régression de test, la mienne. Son faux calepinage n'avait pas `chaines_a_la_pose` alors que le pivot simulé l'a ; corrigé dans le test (`c268a12fef`), aucun code servi en cause.

**Non fait / non vérifié.**
- `docs/CODEMAP.md` : les trois lignes du brouillon ne s'appliquent plus, je ne les ai pas réécrites.
- La migration n'a pas été JOUÉE ici (base d'essai sans migrations) : `makemigrations --check` ne voit aucun écart avec les modèles, c'est tout ce que je peux affirmer. À voir passer dans la CI.
- Rien n'a été regardé à l'écran.

**À rejouer à l'écran.** (1) Calepinage NEUF, 16 panneaux à plat sur la couverture, onduleur à plage courte : « Raccorder automatiquement » ne doit plus proposer des chaînes que le contrôle par forte chaleur met en alerte. (2) Un dossier d'avant ouvert sans rien toucher : mêmes chaînes, même alerte, simulation toujours « à jour » dans la liste et dans le dossier. (3) Le même après « Raccorder automatiquement » : chaînes recomposées, simulation dite périmée. (4) La liste `--recomposition` sur la copie de la prod, avant toute mise en ligne.

---

## 4. D-ACAL-420 : le câblage fait à la main (`02d9452402`)

**Livré : la commande de liste, en lecture seule.**

```bash
python manage.py lister_calepinages_cablage_a_la_main > calepinages_cablage_a_la_main.csv
```

Une ligne par calepinage câblé à la main, non signé, dont le verdict ou la production changerait : société, calepinage, devis, référence, statut, `chaines_automatiques`, `chaines_cablees`, `verdict_automatique`, `verdict_cablage` (`bloquant` / `alerte` / `conforme`), `verdict_change`, `production_change`, `sous_le_demarrage`, tension par forte chaleur de la chaîne la plus basse de chacun, plancher de la plage de l'onduleur, tension de démarrage. Numéros et références seulement. Rien n'est écrit, aucune tâche en file, météo du cache seul.

Limite à dire au fondateur : `production_change` dit QUE les longueurs de chaîne lues par la simulation ne sont pas celles du câblage dessiné, pas de combien de kWh. La commande ne simule rien.

**Test** (`test_acal_multi_pans.py`) : `test_d_acal_420_la_liste_des_cablages_a_la_main_que_la_lecture_du_cablage_reel_changerait`. L'exemple du fondateur : 8 panneaux câblés à la main en 2 chaînes de 4, onduleur qui démarre à 200 V. Ligne attendue et obtenue : automatique « 8 » conforme, câblage « 4+4 » en alerte, verdict et production changent, sous le démarrage. Ni le même câblage d'un devis signé, ni un câblage à la main égal à l'automatique, ni un calepinage sans câblage à la main ne sont listés.

**État au premier passage : je m'étais arrêté après la liste.** La correction a été construite ensuite, sur les décisions D-ACAL-420, D-ACAL-422 et D-ACAL-423 (lues dans `docs/audits/decisions.yml` sur `origin/dev-lot96`) : section 5.

---

## 5. Suite de la tâche 4 : D-ACAL-420, D-ACAL-422, D-ACAL-423

`origin/dev-lot96` a d'abord été fusionné dans la branche (avance rapide, aucun conflit).

### 5.1 Les contrôles servis lisent le câblage dessiné, sixième contrôle « tension de démarrage » (`be2d9e2d9c`)

**D-ACAL-420.** `GET calepinages/<id>/resultat/` juge maintenant les chaînes DESSINÉES quand un câblage à la main est en vigueur : tensions par grand froid, par forte chaleur, démarrage et courant par entrée (`electrique._verdicts_electriques`, paramètre `cablage` ; `tensions_chaines.cablage_a_juger`). Sans câblage à la main, rien ne change. Un devis SIGNÉ reste jugé sur l'automatique (`garde_ce_qui_est_signe`).

**D-ACAL-422.** Sixième contrôle servi, code `vmp_hot_over_demarrage`, rangé après `vmp_hot_over_mppt_min`. Sous la tension de démarrage PUBLIÉE de l'onduleur (`v_demarrage_v`) : alerte (`conforme: false`, `bloquant: false`). Dans « prêt à envoyer », ligne neuve `tension_demarrage` : `a_regler`, donc `pret: false`, par le même mécanisme que « Tension des chaînes par forte chaleur ». Le rapport d'étude imprime la liste des contrôles telle qu'elle est servie : la ligne y apparaît sans code de rendu neuf (lu dans `rapport/electrique.py`, `_html_table_verdicts` ; aucun rapport rendu ici). Le rapport ANGLAIS traduit les deux libellés neufs (`libelles_document.TEXTES_SERVIS`, `92a56fe570`) : le code de rendu change donc, **`VERSION_RENDU` passe à 19** (valeur figée calculée en lecture seule par `tests/garde_rendu._empreinte_du_rendu()`, `scripts/garde_rendu.py` jamais lancé). Conséquence à connaître : les documents remis à la version 18 seront dits périmés et refaits.

**Choix à relire : onduleur sans tension de démarrage sur sa fiche.** Le contrôle est servi « non calculé » (`conforme: null`, ligne `tension_demarrage` en `info`, « Non calculé : tension de démarrage manquante sur la fiche de l'onduleur », geste « Compléter la fiche de l'onduleur »). Il ne bloque pas l'envoi et n'est jamais vert. Je n'ai PAS pris le bas de la plage de travail à sa place : le contrôle voisin le juge déjà. La carte « Compatibilité du matériel » ne compte pas ce sixième contrôle (sinon tout onduleur sans tension de démarrage publiée y passait « fiche incomplète »).

**D-ACAL-423.** Rien touché dans la simulation : ni `etapes/mppt.py`, ni `VERSION_SIMULATION`, ni l'empreinte de simulation. La production affichée ne bouge pas.

**Tests** (`test_acal_multi_pans.py`, rouges d'abord : « liste des contrôles sans `vmp_hot_over_demarrage` » et « True is not False »), puis verts :
- `test_d_acal_422_resultat_sert_le_controle_de_demarrage_sur_le_cablage_dessine` : l'exemple du fondateur. 8 panneaux câblés en 2 chaînes de 4, onduleur qui démarre à 200 V : `resultat/` sert les six contrôles, celui de démarrage en alerte (« 140,8 V », « tension de démarrage de l'onduleur (200,0 V) »), le contrôle par forte chaleur cite 140,8 V et plus 281,5 V, la ligne `tension_demarrage` est `a_regler` et `pret` est faux. Le même dossier en câblage automatique : conforme, 281,5 V, ligne `ok`. Le même câblage sur un devis signé : conforme, 281,5 V. Sans tension de démarrage sur la fiche : `conforme` nul, ligne `info`.
- `test_d_acal_420_resultat_juge_les_chaines_dessinees_sur_un_second_pan` : deux pans de 6, le second redessiné en trois chaînes de 2 : contrôle par forte chaleur non conforme à 70,4 V, `pret` faux.

Module `test_acal_multi_pans` : 27 tests verts. Avec `test_pret_a_envoyer`, `test_calx296_langues_document`, `test_acal_resultat_servi_livrables`, `test_acal_empreinte_livrable`, `test_acal_horizon_document`, `test_calx303_section_electrique`, `test_calx297_rapport_etude` : 336 tests verts.

**Mon constat « chaîne dessinée sur un pan sans chaîne automatique » : NON reproduit, rien changé.** J'ai essayé cinq formes de toit (pan de 1 panneau, de 2, trois et quatre orientations sur deux entrées, 30 + 2) : l'automatique crée toujours une chaîne par pan posé, donc la branche « tension d'un module inconnue » de `tensions_chaines._chaines_du_cablage` n'est jamais atteinte par une saisie réelle. Sans test rouge, je n'ai pas touché ce code. Le constat de la section 4 est à tenir pour non fondé jusqu'à preuve du contraire.

### 5.2 La liste dit le sixième contrôle (`3257651b17`)

`lister_calepinages_cablage_a_la_main` : la colonne `sous_le_demarrage` devient **`controle_demarrage`** : `alerte` (le devis ne sera plus « prêt à envoyer »), `conforme`, ou `non calcule` (pas de tension de démarrage sur la fiche). Un dossier en `alerte` est toujours listé, même si rien d'autre ne change. `production_change` reste une information : aucune production ne bouge (D-ACAL-423). Test de la liste mis à jour (`controle_demarrage: alerte` sur l'exemple).

### 5.3 Touché dans `frontend/src` : UNE ligne, à signaler à cloud B

`frontend/src/features/calepinage/commun/PretAEnvoyer.helpers.js`, table `ETAPE_DU_CODE` : `tension_demarrage: 'electrique'`. Nécessaire : le contrat `calepinage_pret_a_envoyer.json` (`etape_du_code`) gagne ce code, et `PretAEnvoyer.test.jsx` exige que la table de l'écran égale celle du contrat. **Je n'ai pas pu jouer ce test d'écran ici** (pas de `node_modules`) : à voir passer dans la CI.

### 5.4 Gardes et suites

- `flake8`, `py_compile`, `check_test_placement`, `bandit` : OK. `lint-imports` : 23 contrats tenus. `check_openapi_schema` : à jour, inchangé (les contrôles sont des listes d'objets libres dans le schéma).
- `check_forme_code --base origin/main` : mes fichiers passent (`electrique.py` reste à budget nul). UN constat subsiste, qui n'est pas de moi : `frontend/e2e/calepinage-mesures-ecran.spec.js` (+51 lignes logiques, venu de `dev-lot96`).
- Suite entière `apps.calepinage` + `apps.ventes.tests.test_compatibilites` sur l'arbre corrigé : premier passage 9 817 tests, 3 rouges propres à ce travail, corrigés dans `92a56fe570` (deux libellés du sixième contrôle absents des phrases traduites en anglais ; un test qui lisait « courant par entrée » par son rang dans la liste ; un test qui comptait neuf contrôles électriques). Second passage sur `92a56fe570`, avec cinq modules de `apps.ventes` qui lisent ces contrôles : **10 217 tests, 75 rouges, 74 déjà dans la base de la tâche 3, 1 hors base** : `test_acal_horizon_document…test_simulation_accepte_le_profil_du_document` (`KeyError: 'userhorizon'`, un paramètre météo). Il est vert seul (11 tests du module) et vert joué avec mes modules touchés (170 tests) ; rouge seulement dans la suite en parallèle, deux fois. Je ne l'ai pas expliqué : à surveiller dans la CI.

### 5.5 Non fait / non vérifié

- Rien regardé à l'écran ; le test d'écran `PretAEnvoyer.test.jsx` non joué.
- L'écran range à part trois lignes de chaîne (`tension_froid`, `tension_chaud`, `courant_entree` dans `SUR_LES_CHAINES`, `CODES_CHAINE` de `PretAEnvoyer.helpers.js` et `CHAINES` de `GroupesPretAEnvoyer.jsx`). Je n'y ai PAS ajouté `tension_demarrage` : sans chaînes calculées, la ligne neuve est servie comme ses trois voisines (« Non évaluée… ») mais l'écran ne la traitera pas encore comme elles. À faire par cloud B.
- La liste n'a pas été jouée sur la copie de la prod : le nombre de dossiers qui passeront en alerte n'est pas connu.
- Combien d'onduleurs du catalogue publient `v_demarrage_v` : non compté. Ceux qui ne la publient pas afficheront la ligne « Non calculé ».

### 5.6 À rejouer à l'écran

1. L'exemple du fondateur : 8 panneaux, 2 chaînes de 4 dessinées, onduleur à 200 V de démarrage. Étape Électrique : six contrôles, « tension de démarrage » en alerte avec 140,8 V ; « prêt à envoyer » compte un point à régler.
2. « Raccorder automatiquement » sur le même dossier : tout repasse conforme.
3. Un devis signé câblé à la main : rien ne bouge.
4. Le rapport d'étude du cas 1 : la ligne du sixième contrôle est imprimée.
5. Un onduleur sans tension de démarrage : ligne « Non calculé », pas de blocage.

---

## Champs neufs pour l'écran (cloud B)

`POST /api/django/ventes/conception/apercu/` :

- **Corps, neuf, facultatif : `imposes_avec`** (objet, même forme et mêmes refus que `imposes`). Présent, `imposes` est l'option « sans batterie », `imposes_avec` l'option « avec batterie », et `deux_options` vaut vrai d'office. Une seule requête remplace les deux du `Promise.all` de `useConceptionEcran.js` (non touché).
- **Réponse, quand `imposes_avec` est envoyé** : la réponse habituelle est celle de la colonne « sans batterie », et elle porte en plus **`colonne_avec`** :
  - soit l'aperçu complet de l'option « avec batterie » (même forme que la réponse habituelle) ;
  - soit `{"etat": "echec", "code": "colonne_avec_indisponible", "detail": "<phrase à afficher>", "champ": "<champ refusé, si un champ est en cause>"}`. La colonne « sans batterie » reste alors affichable.
- **`deux_options`** reste accepté mais ne change plus la méthode (tâche 2) : « sans » lit la simulation dans les deux cas.
- Exemple et texte : `apps/ventes/contract_samples/conception_lead.json` (`apercu.pourquoi`). `docs/openapi-schema.yml` régénéré : inchangé.

`GET /api/django/calepinage/calepinages/<id>/resultat/`, `electrique.verdicts` (section 5) :

- **Six objets au lieu de cinq.** Le neuf, en 4e position : `{"code": "vmp_hot_over_demarrage", "libelle": "Vmp à chaud au-dessus de la tension de démarrage de l'onduleur", "conforme": true | false | null, "raison": …, "bloquant": false, "source": "fiche", "detail": "…", "temperature_c": …, "temperature_source": …, "temperature_mention": …}`. Mêmes champs que les cinq autres. `conforme: false` = alerte ; `conforme: null` = tension de démarrage absente de la fiche.
- Les six sont jugés sur le câblage dessiné à la main quand il existe (sauf devis signé).
- Exemples : `apps/calepinage/contract_samples/calepinage_resultat.json`.

`GET /api/django/calepinage/calepinages/<id>/pret-a-envoyer/`, `controles` :

- **Ligne neuve, code `tension_demarrage`**, étape `electrique`, libellé « Tension de démarrage de l'onduleur », états `ok` / `a_regler` / `info`, avec `valeur_texte`, `cause`, `geste`, `cible` et `seuil_source` comme `tension_chaud`. Contrat : `calepinage_pret_a_envoyer.json` (`codes_produits`, `etape_du_code`).

`POST …/evaluer-electrique/` : inchangé (il lisait déjà le câblage dessiné et cite déjà le démarrage dans ses alertes).

Tâche 3 : aucun champ servi neuf. La colonne `Calepinage.chaines_a_la_pose` (tâche 3) n'est servie par aucune route.
