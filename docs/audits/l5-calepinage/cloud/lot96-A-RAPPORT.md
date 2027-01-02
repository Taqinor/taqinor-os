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

**Suites jouées.** Suite `apps.calepinage` entière sur le brouillon à peine corrigé : 9 812 tests, 100 rouges. Les 23 modules rouges rejoués sur l'arbre SANS la tâche 3 : 74 rouges y sont déjà (installation sans migrations ni stockage de fichiers, plus des écarts de chiffres déjà signalés au lot 93 dans `test_calx182_module_par_module`, `test_acal_annee_moyenne`, `test_acal_instant_utc`). Les rouges propres à la tâche 3 étaient la liste (`test_calx390_budgets_requetes`, une vingtaine) et trois empreintes figées ; corrigés, les mêmes modules plus ceux de la tâche donnent 515 tests, 78 rouges, dont un seul hors de la base (quatre variantes de `test_une_saisie_du_module_eteint_le_suivi`), corrigé à son tour : 174 tests verts sur les cinq modules concernés. **La suite entière sur le commit final tournait encore quand j'ai poussé : son résultat est en fin de rapport s'il est arrivé, sinon elle reste à lire dans la CI.**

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

**NON fait : la simulation et les contrôles servis ne lisent toujours pas le câblage dessiné.** Je me suis arrêté après la liste, comme la consigne le permet. Ce que j'ai mesuré sur ce même exemple, pour la suite :

| Où | Ce qui est lu aujourd'hui | Mesure |
|---|---|---|
| `GET calepinages/<id>/resultat/`, `electrique.verdicts` | les chaînes AUTOMATIQUES (`electrique.py`, `_verdicts_electriques`, `chaines = conception.chaines`) | les cinq contrôles « conformes », « chaîne la plus courte par forte chaleur : 281,5 V », `chainage` = 1 chaîne de 8 |
| `POST …/evaluer-electrique/` et la publication | le câblage dessiné (`tensions_chaines.conception_cablee`) | « bloquant » : 140,8 V à 69 °C sous le démarrage à 200 V |
| Simulation, étape de tension (`etapes/mppt.py`) | `chainage.modules_par_chaine` de l'automatique (`simulation.py`, `bloc_electrique(conception)` sans le câblage) | non mesuré en kWh |

Deux points demandent une décision avant de coder, et c'est pourquoi je n'ai pas commencé :
1. **Le contrat des cinq contrôles n'a aucun contrôle de tension de démarrage.** Même lu sur le câblage dessiné, l'exemple resterait « conforme » : 140,8 V est au-dessus du plancher de la plage (140 V), seul le démarrage (200 V) est franchi. Il faut soit un sixième contrôle servi, soit juger « chaîne la plus courte par forte chaleur » sur le plus haut des deux seuils. Cela touche l'écran, le rapport et « prêt à envoyer ».
2. **Dans la simulation, la tension de démarrage ne retire aucune énergie** : elle est seulement comptée (`heures_sous_demarrage`, `energie_sous_demarrage_kwh`). Seule la sortie de la plage de travail annule des heures. « Ce câblage ne produirait rien » demande donc un changement du modèle (et de `VERSION_SIMULATION`, qui périme toutes les simulations rangées), à peser contre D-ACAL-415 (« garder le calcul prudent »). Par ailleurs l'étape ne connaît qu'UNE longueur de chaîne pour tout le champ : des chaînes dessinées inégales la font sauter.

Autre constat de lecture, non vérifié par un test : une chaîne dessinée dont un panneau est sur un pan sans chaîne automatique est ignorée par `conception_cablee` (`tensions_chaines.py`, « tension d'un module inconnue »), ce qui peut laisser un « conforme » à tort.

**À rejouer.** La liste sur la copie de la prod, avant toute correction. À l'écran, rien de neuf.

---

## Champs neufs pour l'écran (cloud B)

`POST /api/django/ventes/conception/apercu/` :

- **Corps, neuf, facultatif : `imposes_avec`** (objet, même forme et mêmes refus que `imposes`). Présent, `imposes` est l'option « sans batterie », `imposes_avec` l'option « avec batterie », et `deux_options` vaut vrai d'office. Une seule requête remplace les deux du `Promise.all` de `useConceptionEcran.js` (non touché).
- **Réponse, quand `imposes_avec` est envoyé** : la réponse habituelle est celle de la colonne « sans batterie », et elle porte en plus **`colonne_avec`** :
  - soit l'aperçu complet de l'option « avec batterie » (même forme que la réponse habituelle) ;
  - soit `{"etat": "echec", "code": "colonne_avec_indisponible", "detail": "<phrase à afficher>", "champ": "<champ refusé, si un champ est en cause>"}`. La colonne « sans batterie » reste alors affichable.
- **`deux_options`** reste accepté mais ne change plus la méthode (tâche 2) : « sans » lit la simulation dans les deux cas.
- Exemple et texte : `apps/ventes/contract_samples/conception_lead.json` (`apercu.pourquoi`). `docs/openapi-schema.yml` régénéré : inchangé.

Tâches 3 et 4 : aucun champ servi neuf. La colonne `Calepinage.chaines_a_la_pose` (tâche 3) n'est servie par aucune route.
