# Niveau 15 des règles de calcul : go ou no-go (ACAL1001)

Page à lire avant de décider. Lu sur la branche dev-lot10 le 27/11/2026. Rien n'a été modifié.

## 1. En trois phrases

Passer au niveau 15 veut dire que chaque nouveau devis, et chaque brouillon jamais envoyé, calcule sa production à partir des panneaux réellement posés sur le toit dessiné, et non plus à partir de la moyenne de la ville. Cela vaut aussi pour la quantité d'eau en pompage, le kit de fixation et les économies affichées.
Un devis déjà envoyé ne bouge pas : il garde son niveau, ses lignes, sa production et son plan de pompage, tels qu'ils ont été enregistrés au moment de l'envoi, c'est-à-dire exactement ce que le client a reçu.
Le code le garantit de quatre façons :
- chaque devis porte son propre numéro de niveau ;
- la bascule ne fait passer au niveau 15 que les brouillons jamais envoyés ;
- un devis envoyé relit la base de production rangée lors de l'envoi au lieu de recalculer ;
- les lignes et le kit sont déjà écrits dans le devis.

## 2. Ce qui change sur les nouveaux devis

Douze règles changent. Les correctifs déjà ouverts « à partir d'une date » ne changent pas : textes du PDF des 25 et 26/11, schéma électrique, chaînes inégales, protections, toit plat.

| # | Règle | Aujourd'hui (niveau 14) | Après (niveau 15) | Qui le voit | Décision fondateur |
|---|---|---|---|---|---|
| 1 | Production d'un devis résidentiel | moyenne de la ville pour l'orientation déclarée | production simulée des panneaux réellement posés (est-ouest, ombres, inclinaison) | PDF client et écran vendeur | D-ACAL-36 : oui |
| 2 | Production d'un devis commercial ou industriel | idem | idem | PDF client et écran vendeur | D-ACAL-44 : oui |
| 3 | Eau pompée (agricole) | plan théorique | plan des panneaux posés | PDF client et écran vendeur | D-ACAL-46 : oui |
| 4 | Kit de fixation | structures acier et socles pour tous les panneaux | panneaux posés à plat contre le toit : kit seul, sans structure ni socle | PDF client (lignes et prix) | D-ACAL-39 : oui |
| 5 | Économies sur le format une page sans consommation connue | une ligne « Économies estimées / an » apparaît | la ligne disparaît (le PDF de 3 pages le fait déjà) | PDF client | D-ACAL-40 et 45 : oui |
| 6 | Cartes d'options, commercial et industriel | une seule production pour toutes les options | chaque option affiche sa propre production si les tailles diffèrent | PDF client | à établir (pas de décision citée) |
| 7 | Annexe « paramètres du site » | une seule face du toit | toit est-ouest lu correctement, faces pondérées ensemble | PDF client | suit D-ACAL-36 |
| 8 | Lead sans toit dessiné | production tirée de la moyenne, avec une marge de 20 % | production simulée sur un toit par défaut | fiche du lead, puis devis | D-ACAL-108 : oui, avec le niveau 15 |
| 9 | Toit dessiné et pose complète | le moteur ignore la pose | le moteur prend la production de la pose ; un nombre de panneaux ajusté à la main est imposé | devis (nombre de panneaux, puissance) | D-ACAL-97 : un seul moteur |
| 10 | Consommation collée sur le calepinage | ignorée par le moteur | devient une entrée du moteur | devis (taille, économies) | D-ACAL-97 |
| 11 | Calepinage | fait son propre calcul | relance le moteur ; le devis automatique répond « simulation en cours, réessayez dans une minute » tant que la pose n'est pas simulée | écran vendeur | D-ACAL-97 |
| 12 | Garanties et marques par option, échéancier par option, chiffre unique d'économie, sur les PDF commercial et industriel | déjà en place pour le résidentiel et l'agricole | s'ouvrirait aussi au commercial et à l'industriel | PDF client | à établir : effet réel non mesuré |

## 3. Les changements qui déplacent un chiffre vu par le client

Tous les chiffres viennent des tests du code. Aucun ne vient d'un vrai client.

**A. Production (kWh), et donc économies et retour sur investissement.** Exemple de test, toit est-ouest incliné à 15° :
- moyenne de la ville : 1 700 kWh par kWc ;
- panneaux réellement posés : 1 388,4 kWh par kWc.

Le chiffre annoncé baisse donc d'environ 18 %. Ce sont des valeurs de test, pas une mesure sur un vrai toit.

Sur les données réelles (copie anonymisée, 31 leads, décision D-ACAL-108), les leads sans toit dessiné sont aujourd'hui vers 1 600 kWh par kWc. Avec le toit par défaut, ils montent de +4 à +8 % pour une pose à plat et de +11 à +16 % sur châssis.

L'écart d'économies et de retour sur investissement en dirhams sur de vrais devis est **à établir** : la liste prévue pour le montrer (ACAL1000 en niveau 15 sur la copie) n'a pas été produite.

**B. Kit de fixation.** Exemple de test, 48 panneaux de 710 Wc (34,08 kWc), tous posés à plat :

| | Aujourd'hui | Après |
|---|---|---|
| Lignes | 48 structures acier, 96 socles | 48 kits de fixation |
| Total aux prix du catalogue de test | 31 680 | 4 320 |

Les prix du catalogue de test ne sont pas ceux de TAQINOR. Avec 40 panneaux à plat et 8 sur châssis, le devis comporterait 8 structures, 16 socles et 40 kits. Le prix TTC change donc pour le client.

**C. Nombre de panneaux.** Quand le vendeur a ajusté la pose à la main, ce nombre s'impose au devis. Aucun exemple chiffré dans les tests : **à établir**.

## 4. Conditions préalables, et comment revenir en arrière

Fait :
- le code de toute la chaîne est livré (ACAL998, 999, 1195, 927, 1033, 1169 à 1171, 1196 à 1203 ; « un seul moteur » ADEV149 à 151, ACAL2019 et 2020) ;
- la base de production est rangée à l'envoi, et le kit suit les panneaux posés (ACAL1237 et 1238). Ces deux tâches sont construites mais pas cochées dans le plan.

Pas fait :
- **La liste avant / après sur la copie anonymisée** (ACAL1000 en niveau 15, avec la sortie agricole ACAL1203 et la liste ACAL1194). Le plan exige que vous l'ayez lue avant la bascule ; elle n'existe nulle part dans la documentation.
- **ACAL921** (orientation des faces du toit) : pas construit, mais exigé par le plan avant la bascule.
- **Preuves en direct** : aucune n'a été faite, ni pour le devis (ACAL1031) ni pour « un seul moteur » (ACAL2029).
- Pour le lead sans toit (ADEV155), il reste à faire la mesure du temps de l'appel météo et l'essai commercial et industriel.
- L'écart entre l'économie affichée dans l'atelier et celle du PDF (ACAL1239) est encore ouvert.

Retour en arrière :
- **Ce qui se défait** : on remet le niveau courant à 14 et on redescend les brouillons jamais envoyés. Les nouveaux devis repartent alors sur les anciennes règles.
- **Ce qui ne se défait pas** : un devis envoyé au niveau 15 reste au niveau 15, et c'est voulu, puisque le client l'a reçu ainsi.
- **Point d'attention** : la bascule précédente (niveau 14) se défaisait en redescendant tous les devis, y compris ceux déjà envoyés. Il faut que la bascule au niveau 15 ne redescende que les brouillons.
- **Après la bascule** : aucun nouveau changement ne s'ajoute au niveau 15 ; tout correctif ultérieur prend le niveau 16.

## 5. La question

**Go ou no-go pour que le niveau 15 devienne le niveau courant des nouveaux devis**, sachant que vous n'avez pas encore lu la liste avant / après sur la copie anonymisée et qu'ACAL921 n'est pas construit, alors que le plan exige les deux avant la bascule ?

---

## Annexe pour les développeurs (origin/dev-lot10)

Mécanisme du niveau :
- `backend/django_core/apps/ventes/domain/regles_calcul.py` : `REGLES_POSE_REELLE_2111 = 15`, `REGLES_COURANTES = REGLES_SENSIBILITES_1911` (14), `regles_au_moins`, `_ouvert_aux_nouveaux_rendus` et les `COUPURE_*` (inchangés au passage à 15).
- `apps/ventes/models.py` : `Devis.regles_calcul` `default=14`, un littéral à changer, contrôlé par `tests/test_regles_calcul_nouveaux_rendus.py::ReglesCalculTests::test_defaut_du_modele_est_corrige`.
- Modèle de migration : `migrations/0159_regles_calcul_niveau_14.py`. L'aller ne touche que brouillon / `date_envoi` nul / 13. Le retour `retour_niveau_13` filtre seulement `regles_calcul=14`, donc tous les statuts. À ne pas recopier tel quel. Dernière migration : 0163.

Lecteurs par devis (lignes 1 à 7 et 12) :
- `horaire/productible_pose.py::diagnostic_base_de_production` et `base_etude_ci`, `CLE_BASE_ENVOI` ; `envoi.geler_document_engage` (lignes 1 et 2) ;
- `domain/pompage_pose.py::diagnostic_plan_pose_pompage`, `conception/etudes_lignes.py` (ligne 3) ;
- `domain/pipeline.py::_affleurants_au_niveau` (ligne 4) ;
- `quote_engine/builder.py::_avec_regles_pose_reelle`, qui alimente `generate_devis_premium.py::_economies_sans_ancrage` et `legacy_onepage.py` (ligne 5) ;
- `ci/options_cote.py::production_par_option` (ligne 6) ;
- `calepinage_options.py::_pan_principal(pose_reelle=)` (ligne 7) ;
- `RENDUS_2511` dans `generate_devis_premium.py`, `legacy_etude.py`, `quote_engine/etude_restitution.py::economie_unique_ouverte` (ligne 12) ;
- écran vendeur : `selectors_calepinage.py::production_annoncee_du_devis`.

Lecteurs du niveau courant (lignes 8 à 11) :
- `conception/moteur.py::pose_reelle`, `plan_par_defaut_ouvert`, `consommation_imposee`, `_devis_neuf` ;
- `services.py::moteur_simule_la_pose` ;
- `chiffrage_conception.py` ;
- `remplir_conceptions._niveau_pose_reelle` ;
- test `test_conception_lead.py::test_niveau_15_jamais_de_simulation_dans_une_requete` (réponse 409).

Fixtures des exemples :
- A : `tests/test_acal_ombrage_etude_devis.py::OmbrageEtudeDevisTest` (`_fake_productible` 1700.0, `_SERVI_POSE` 1388.4, `test_acal999_envoye_puis_resimule_relit_la_base_rangee`, `test_acal1237_sans_conso_meme_kwh_an_brouillon_et_envoye`) ; chiffres réels de `docs/audits/decisions.yml` D-ACAL-108.
- B : `tests/test_qjr403_quantites_soeurs.py::ACAL927PoseAffleuranteKitDeFixation` et `ACAL1238LeKitSuitLesAffleurants`. Les prix viennent de `tests/test_composition_source_unique.py::CATALOGUE` (Structures acier 500, Socles 80, KIT-FIX 90). Totaux calculés à la main : 48×500 + 96×80 = 31 680 ; 48×90 = 4 320.
- Les doubles de `test_regles_calcul_nouveaux_rendus.py` (1000→900, 40→36 m3/jour) sont des valeurs fictives : ne pas les présenter comme réalistes.

Plans :
- `docs/plans/PLAN_AUDIT_DEVIS.md` : ACAL1001 (GATED, liste @after), ACAL1031 ;
- `PLAN_AUDIT_TRANSVERSE.md` : ACAL921 `[ ]`, et `geometrie.py` contient toujours `(rangee + 90.0)` ;
- `PLAN_AUDIT_CALEPINAGE.md` : ACAL2019 et 2020 BLOCKED (preuve due), ACAL2029 `[ ]`, ACAL1237, 1238 et 1239 `[ ]` ;
- `docs/audits/l5-calepinage/T5/SOMMAIRE.md` lignes 51, 52 et 75.

---

## Mise à jour du 04/12/2026 (lot 11) — réponse du fondateur : no-go pour l'instant

- **La liste avant / après existe** : `docs/audits/l5-calepinage/niveau15-avant-apres-2026-12-04.md` (22 devis de la copie anonymisée, rien écrit en base, niveau courant resté à 14).
- **ACAL921 est construit** (orientation des faces du toit), sans effet tant que le niveau courant est 14 ; pas coché (aucune preuve en direct).
- **Les trois points à régler avant toute bascule — état au 04/12/2026 (lot 12)** :
  1. **Les deux baisses de production : cause établie pour les deux.**
     - **Devis 620 (−79,5 %) : c'était une erreur du calcul, elle est corrigée** (commit `c98a9331f`). Le calcul du toit avait simulé un autre onduleur et d'autres panneaux que ceux vendus sur le devis. Avec 4 panneaux à plat par forte chaleur, cet autre onduleur ne démarrait presque jamais, d'où la chute. Désormais, au niveau 15, si l'onduleur ou les panneaux simulés ne sont pas ceux du devis, le devis ne prend pas ce chiffre : il garde la production de la ville et dit pourquoi (« relancez la simulation avec le matériel du devis »). Rien ne change au niveau 14.
     - **Devis 681 (−32 %) : ce n'est pas une erreur, c'est un devis d'essai mal construit** (créé aujourd'hui par un relecteur sur la copie) : un onduleur de 5 kW pour 14,3 kWc de panneaux. Environ un tiers de la production est donc perdue faute d'onduleur assez grand, et le contrôle du devis le signale déjà par deux blocages. Le calcul est juste ; rien n'a été changé.
  2. **Production +12,2 %, économies +0,1 % (devis 646 et 652) : c'est normal.** Ces foyers consomment déjà de jour l'essentiel de ce que les panneaux peuvent couvrir. Le surplus de production part au réseau sans être payé, donc produire plus ne fait presque plus économiser. Les économies ont bien été recalculées : elles ont bougé de +0,1 %. Il n'y a rien à corriger.
  3. **Un devis envoyé ne doit pas bouger : en grande partie établi, un point reste ouvert.**
     - **Le moteur de conception** (`pose_reelle`, plan par défaut, consommation imposée, devis neuf, chiffrage de conception) et l'outil de liste **ne servent qu'à un lead ou à un devis neuf**. Le niveau courant y est donc la bonne règle : rien à changer.
     - **Côté devis, aucun lecteur de l'orientation ne dépend du niveau courant.** L'orientation affichée au client vient du niveau du devis lui-même ; le câblage électrique et l'ombrage lisent l'orientation enregistrée.
     - **Reste ouvert : l'orientation des surfaces au sol, en ombrière ou en façade (ACAL921)** se lit encore au niveau courant, mais à l'intérieur de la simulation du dessin du toit. Si quelqu'un relance la simulation du dessin d'un devis déjà envoyé après la bascule, cette simulation lirait ces surfaces à la nouvelle règle.
     - La production d'un devis envoyé n'en dépend pas : il reste au niveau 14, qui ne lit pas cette simulation. L'effet sur l'ombrage et le câblage affichés **n'est pas vérifié**.
     - **Pour fermer ce point**, la simulation du dessin doit recevoir le niveau du devis qu'elle porte (au lieu du niveau courant) pour décider de la lecture des surfaces : c'est un changement côté calepinage, pas fait dans ce lot.
  - **Vérification O2 (devis déjà au niveau 15 non brouillons) : non faite.** La copie de revue était arrêtée au moment du contrôle. À compter avant le go avec `Devis.objects.filter(regles_calcul__gte=15).exclude(statut='brouillon').count()`, qui doit valoir 0. Par construction, un devis passé au niveau 15 le jour du go puis envoyé est envoyé après toutes les dates de coupure : il est donc bien traité comme neuf, ce qui est voulu.
- **Ce que devra faire la migration du jour du go (à écrire ce jour-là, pas avant — aucune migration n'est écrite)** :
  - **Aller** : passer de 14 à 15 seulement les devis `statut='brouillon'` **et** `date_envoi` vide **et** `regles_calcul=14`. Aucun autre devis n'est touché : envoyé, accepté, refusé ou expiré, ni même un brouillon qui a déjà été envoyé une fois.
  - **Avant d'écrire**, enregistrer dans la migration la liste des identifiants montés.
  - **Retour** : redescendre à 14 **uniquement** les devis de cette liste qui sont toujours des brouillons jamais envoyés. Ne pas recopier le retour de la migration 0159, qui redescendait tout devis au niveau 15 sans regarder son statut. Un devis envoyé entre-temps garde le niveau sous lequel il a été envoyé.
  - **Ensuite**, passer `REGLES_COURANTES` à 15 dans le même déploiement. La dernière migration de `ventes` sur cette branche est la 0163 : la nouvelle prend le numéro suivant.
- **Pas mesuré** : commerce / industrie et pompage avec un toit dessiné (la copie n'en a aucun) ; le kit des panneaux posés à plat (ne joue qu'à la recomposition des lignes) ; la règle du lead sans toit (devis neufs seulement).
- L'outil prévu par ACAL1000 ne re-simule pas le toit et attribue au niveau 15 des écarts qui viennent d'études anciennes : à corriger avant de s'en servir pour décider.

## Mise à jour du 04/12/2026 (lot 12, bascule) — les lecteurs du niveau courant, classés

Arrêt de la bascule : un devis résidentiel **envoyé** au niveau 14 après le 26/11 perdait l'exemple chiffré qu'il avait reçu (page 4, « facture avec solaire », et page 1, « avant → après », un dirham d'écart), parce que `economie_unique_ouverte` comparait le niveau du devis au niveau **courant**. Revu ici lecteur par lecteur (`git grep -n "REGLES_COURANTES"` sur `backend/django_core/apps`, `frontend/src`, `apps/web/src` : aucun lecteur côté front).

**(a) Créent ou dimensionnent un devis neuf, ou un lead : le niveau courant y est la bonne règle, inchangés.**
- `ventes/conception/moteur.py` l. 189-194, 458-460 (niveau inscrit sur la conception), 511-519 (niveau posé sur le devis neuf créé par la conception), 323 et 339 (pose réelle du moteur de conception d'un lead).
- `ventes/domain/chiffrage_conception.py` l. 84-86 : bloc « chiffrage » de la conception d'un lead, servi à l'atelier.
- `ventes/management/commands/remplir_conceptions.py` l. 290-295 : commande qui recalcule les conceptions des leads.
- `ventes/domain/regles_calcul.py` l. 382 (`regles_au_moins`) : seulement l'aperçu sans devis ou un objet sans le champ, donc un devis neuf.
- `ventes/services.py` l. 358 (`moteur_simule_la_pose`) et `ventes/domain/geometrie.py` l. 568 (`azimut_de_face_saisi`) : lecture par défaut **sans devis** ; un calepinage lié à un devis lit le niveau de CE devis depuis ACAL921 point C (commit `43f420ec1`, `lecture_de_face`). Le rendu client d'un devis envoyé ne lit aucune orientation de surface : la base de pose réelle (`horaire/productible_pose.base_de_production`) n'est servie qu'à un brouillon au niveau 15.

**(b) Comparaient le niveau d'un devis existant au niveau courant dans un chemin de rendu : passés à une constante FIXE.**
- `ventes/quote_engine/etude_restitution.py` l. 106 (`economie_unique_ouverte`) : `REGLES_COURANTES` remplacé par `REGLES_SENSIBILITES_1911` (14). Niveau vérifié par `git log -S` : posé par ACAL1218 (`2bf504e9a`, 26/11/2026), quand `REGLES_COURANTES = REGLES_SENSIBILITES_1911` ; c'est aussi le seuil de `regles_sensibilites_historique` dans `builder.py`. Test : `test_qjr157_facture_actuelle.UneSeuleEconomieAvecBatterieTests.test_bascule_15_un_envoye_au_14_garde_l_economie_unique` (rouge avant, avec le niveau courant forcé à 15).
- `ventes/quote_engine/residential/renderer.py` l. 111 : la note « à déplacer avec lui » est réécrite (le drapeau lu est déjà fixe au 14).
