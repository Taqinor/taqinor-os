# Vérification des preuves R34 (lot 20-e), 2026-12-05

Vérificateur indépendant, lecture seule. J'ai lu `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R34.md` et ouvert ses pièces sous `C:/dev/taqinor-pile-revue/tmp/preuves/R34/`. J'ai rouvert R30 et R32 pour les clauses déjà vues (R27 et R28 n'ont servi que pour l'inventaire de 578). J'ai relu le texte entier de chaque tâche : PLAN_AUDIT_CALEPINAGE l. 1086 (527), 1132 (578), 1280 (811) et 1296 (834) ; PLAN_AUDIT_CHANTIERS l. 574 (667) ; PLAN_AUDIT_TRANSVERSE l. 922 (901) ; PLAN_AUDIT_CALEPINAGE l. 1341 (906, la preuve de 901). J'ai lu le code de ce worktree et, pour la batterie, celui de la pile (`code-555d628df`). Décisions appliquées : D-ACAL-182 et D-ACAL-183. Je n'ai lancé aucun test. Aucun montant ni nom de client ne figure ici.

## Verdicts

| Tâche | R34 annonce | Verdict | Motif court |
|---|---|---|---|
| ACAL667 | PROUVÉE | COCHABLE AVEC TEST NOMMÉ | Le test d'isolation cité par R34 est le MAUVAIS test (voir plus bas) |
| ACAL901 | PROUVÉE (Vmax) | NON COCHABLE | Le cas batterie est une clause, et il se rejoue sur la pile |
| ACAL834 | PROUVÉE | NON COCHABLE | Les volumes PVGIS et leur source d'irradiation ne sont pas vus, alors qu'ils se rejouent |
| ACAL811 | PARTIELLE | COCHABLE SANS RÉSERVE | Toutes les clauses sont vues sur R30, R32 et R34 ; le « partiel » de R34 lit mal le texte |
| ACAL578 | PARTIELLE | NON COCHABLE | Le motif « portée entre pieds non saisie » n'est pas servi ; c'est un défaut produit |
| ACAL527 | NON JOUÉE | NON COCHABLE | « non relevé » et « Aucun écart mesurable » se rejouent sur des objets de test |

## ACAL667 : COCHABLE AVEC TEST NOMMÉ

Vu :

- Lecture par un rôle autre qu'admin : `R34/667_anon_tech.out`. Avec `anon_tech` (Technicien), sans paramètre : 200, 2 chaînes. Avec `?temperature_c=-5&eclairement_w_m2=800` : 200, `corrigee: true`, Isc null. Le geste manquant en lot20-d est donc joué.
- Contrat et sources nommées : `R32/667.out`.
- Loi N × Voc sur la pile : Voc de la fiche mis à 49,5, la chaîne de 3 modules rend 148,5. Puis restauration (`R30/a667c.out`).
- Chantier sans calepinage : `chaines: []` et un motif (`R30/a667d.out`, recette de test supprimée ensuite, `a667e.out`).

**Erreur dans R34 et dans lot20-d.** `tests_cal245_bloc_calepinage.py::...::test_chantier_d_une_autre_societe_404` n'est PAS dans `ValeursAttenduesRecetteTest`. Il se trouve à la l. 398, dans la classe `PlanPoseRouteTest`. Il teste l'URL `chantiers/<pk>/plan-pose/`, c'est-à-dire ACAL589, et non `valeurs-attendues`. Le test d'isolation d'ACAL667 est `ValeursAttenduesRecetteTest::test_fiche_d_une_autre_societe_refusee` (l. 313-320) : un compte d'une autre société reçoit 404 sur `self.url = .../recettes-commissioning/<id>/valeurs-attendues/`.

Pourquoi ces deux clauses ne se rejouent pas sur la pile :

- **495 V sur 10 modules.** Il faudrait une chaîne de 10 modules sur le calepinage retenu d'un chantier. Le seul chantier qui en a un est le chantier 29 (calepinage #473, deux chaînes de 3 modules). Changer ses chaînes, c'est écrire sur le calepinage retenu d'un chantier signé, un objet d'autrui. D-ACAL-182 ne couvre que le catalogue et les réglages société. La loi est tout de même vue en direct (3 × 49,5).
- **Autre société.** La pile n'a qu'une société, `taqinor-anon` (`C:/dev/taqinor-pile-revue/LISEZ-MOI.md` l. 13). Les six comptes `anon_*` en font tous partie.

Tests nommés, vérifiés comme existants et portant la clause :

- `backend/django_core/apps/installations/tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v` (l. 303-311). Il passe par la vraie route, et `_valeurs_du_selecteur` (l. 225) appelle le vrai calcul d'ACAL665.
- `backend/django_core/apps/installations/tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_fiche_d_une_autre_societe_refusee` (l. 313).

## ACAL901 : NON COCHABLE

Vu :

- Vmax à 100 V : ligne `cal-pret-ligne-compatibilite_equipements` en `data-etat="a_regler"`, avec l'icône triangle sur fond ambre. Les raisons s'affichent dans la bulle « ? » (`R34/901_02_ligne_raison.png`, `901.out`). Restauration : 600.0 → 600.0.
- Matériel inconnu, c'est-à-dire fiche du panneau sans Voc : `info` « Non vérifiable », avec le champ nommé (`R30/a901d.out`, API).

Le cas batterie est bien une clause de la tâche. Le titre dit « matériel désigné (module, onduleur, batterie) ». Le Then dit « si `batterie_id` est donné, de `verdict_batterie_onduleur` (l. 356) ». Et ce cas se rejoue :

- la pile sert `frontend/src/features/calepinage/electrique/CarteBatterie.jsx`, le sélecteur de batterie de D-ACAL-157, monté par `EtapeElectrique.jsx` l. 328 ;
- le serveur lit `entree['batterie']['produit']` (`services/pret_a_envoyer.py::controle_compatibilite` l. 1101) ;
- le caractère « hybride » de l'onduleur et les fiches viennent du catalogue, que D-ACAL-182 permet de modifier.

Je n'ai pas vérifié qu'une batterie existe au catalogue de la pile ; D-ACAL-182 permet d'en créer une.

Geste manquant :

1. Sur un calepinage de test (par exemple le 509 de R34), mettre un onduleur hybride.
2. Désigner une batterie dans l'étape Électrique.
3. Rendre le couple batterie ↔ onduleur incompatible en modifiant la fiche.
4. Ouvrir Guidé › Documents › « Prêt à envoyer ? » : la ligne doit être orange avec la raison batterie ↔ onduleur.
5. Restaurer.

La clause « autre société ⇒ inconnu » ne se rejoue pas (une seule société). Elle est portée par `backend/django_core/apps/calepinage/tests/test_compatibilite_materiel_servie.py::CompatibiliteDuMaterielTest::test_autre_societe_ou_id_inconnu_inconnu` (l. 58), qui existe et que j'ai lu.

## ACAL834 : NON COCHABLE

Vu :

- **Sans dimensionnement**, la section est omise : 0 occurrence de « pompage » dans `R34/834_rapport_492_avant.pdf` et `834_rapport_493_avant.pdf` (`pdftotext`, 388 lignes de texte).
- **HMT calculée** : `R34/834_page_pompage_hmt_calculee.png` et `834_500_hmt.txt`, conformes à `834_calc_post.json`. On y lit :
  - les entrées ;
  - la HMT retenue, avec sa source ;
  - cinq composantes, celles qui sont servies (la pression de service en plus des quatre) ;
  - « Volumes mensuels : non calculés. » (`volumes` vaut null), sans aucun m³ ;
  - l'autonomie ;
  - les deux avertissements servis ;
  - « Dimensionnement du … ».
- **HMT saisie** (vu en R32, `834_p10_raw.txt`) : la pompe (nom, kW, point de fonctionnement), le variateur (« insuffisant non »), les 12 volumes `m3_mois_plat` et la couverture par mois.

Pas vu : la clause « 12 volumes (`m3_mois_pvgis`, sinon `m3_mois_plat`, **avec la source d'irradiation**) ». Dans R32, `volumes.source_irradiation` vaut null, et l'avertissement servi est « kWc du champ ou puissance de plaque de la pompe inconnus — production heure par heure non calculée » (`R32/834_post.json`).

Cet avertissement sort de `core/pompage/volumes.py` l. 598-605. Ce n'est PAS le repli « irradiation PVGIS indisponible » de `services/pompage.py` l. 145-149. Le profil PVGIS était donc disponible ; il ne manquait que le kWc ou la puissance de plaque. Or le kWc se passe dans le corps du POST (`corps.get('kwc')`, `views/pompage.py`), et la puissance de plaque est une donnée du catalogue (D-ACAL-182). Le cas se rejoue donc.

Geste : faire un `POST pompage/` qui retient une pompe à courbe, avec `kwc` renseigné (et `pompe_kw` au catalogue si besoin). Lire ensuite dans le PDF les 12 volumes PVGIS (et non ceux à plat) et la ligne « source d'irradiation » (`rapport/pompage.py` l. 100-102).

## ACAL811 : COCHABLE SANS RÉSERVE (trace principale : preuves-R34.md, avec R32 et R30)

Chaque clause, avec la pièce où je l'ai vue :

- **Groupe « Le champ solaire »** : affiché en capitales, ce qui explique `groupe_champ: false` dans `811.out` (le texte lu est mis en majuscules). Les deux champs font 44 px ; « Modules posés : 15 » (`R34/811_10_groupe_champ_solaire.png`, `811.out` `hauteur_champs [44,44]`).
- **21 modules** : rouge, « ✖ Hors fenêtre », « accepte 1 à 15 modules », « Trop de modules en série… ». Avec 15 modules, « ✔ Conforme » en vert (`R32/811.out`).
- **« Pas assez de modules en série… »**, en rouge, avec la fenêtre « 12 à 15 » (`R34/811_13_pas_assez.png`).
- **Voc à froid, fenêtre, températures du site** : cités, avec la source `tmy`.
- **`non_verifiable`, en ⚠ « À vérifier » orange, jamais en vert** :
  - série vide : la ligne nomme le champ, « nombre de modules par chaîne non saisi » (`811_11`) ;
  - fiche vidée : la ligne nomme la fiche, « fiche du variateur non saisie » (`811_12`).

Le Then dit « nomme le champ à saisir … **ou la fiche à compléter** ». Nommer la fiche du variateur tient donc la clause, et le « PARTIEL » de R34 ne repose sur aucune clause. Restauration : fiche 171 et produit 1113, seul l'horodatage diffère.

## ACAL578 : NON COCHABLE

Vu :

- surface « sol » de 8 tables × 4 = 32 pieux, identique dans l'API et à l'écran Fixation (`R34/578_bom_sol.json`, `578b.out` « 32 u ») ;
- 7 pieds avec une portée de 2,4 m (`R32/578_7`) ;
- 15 poteaux d'ombrière ;
- entraxe absent : « Entraxe des appuis non renseigné sur « Ombrière 1 » » (`R32/578_0`).

Défaut confirmé. Quand aucun pan n'a de portée, `R32/578_6_portee_videe.json` sert « Grandeur « pieds de châssis (…) » illisible sur le document ». Le Then exige que le motif NOMME le champ, avec « portée entre pieds non saisie ». La cause est dans `backend/django_core/apps/calepinage/services/fixation.py::_grandeur_pieds` (l. 251-252) : la fonction rend `(None, None)` quand aucune portée n'est saisie, et `_lignes_de_fixation` (l. 497) retombe alors sur « illisible ».

Le test `test_calx359_bom_fixation.py::test_sans_surface_ni_portee_les_six_bases_inchangees` ne vérifie que la sous-chaîne « portée entre pieds ». C'est pourquoi il passe. Le motif nommé n'existe que pour un document à plusieurs pans dont l'un a une portée (`test_portee_non_saisie_nomme_le_pan`), et ce cas n'a pas été joué non plus.

Geste, après correction :

- rejouer 578_6 et lire « Portée entre pieds non saisie… » ;
- au passage, agrandir la surface sol du calepinage de test 509 jusqu'à 12 tables pour lire 48. La loi tables × 4 est déjà vue avec 8 tables.

## ACAL527 : NON COCHABLE

Vu (R30, R32, R34) :

- calepinage 408 : bandeau « 3 écarts avec la visite », `role=status`, 44 px de haut, texte de 14 px ;
- tableau Mesure / Visite / Dessin / Écart : Pente 22° / 15° / 7°, orientation « sud / 180° / — » ;
- légende avec ses deux sources : « visite validée le … · Pente : saisie en degrés » (`R30/a527.out`) ;
- aucune ligne coloriée ;
- calepinage 303 : « Comparaison à faire à la main » (motif « pans à rapprocher à la main »).

Pas vu :

- une ligne « non relevé » ;
- « Aucun écart mesurable avec la visite ».

Ces deux cas se rejouent-ils sans écrire sur l'objet d'un autre ? D-ACAL-182 ne parle que du catalogue et des réglages société : elle n'autorise PAS en tant que telle la création d'un lead ou d'une visite. Elle ne l'interdit pas non plus, et la pratique établie de la campagne est de créer ses propres objets de test :

- R5 « Objets créés » : les leads 1680, 1681 et 1683, les calepinages 407, 408 et 410, et la visite 3 validée ;
- R18 : un lead neuf ;
- R34 elle-même : le lead 1783 et le calepinage 509.

L'interdit, rappelé en P24, porte sur l'objet d'AUTRUI. Le calepinage 408 et la visite 3 sont eux-mêmes des objets de test créés par R5. La prémisse de R34, selon laquelle il faudrait écrire sur un objet d'autrui, est donc fausse.

Geste :

1. Créer un lead de test, avec une visite validée qui omet une mesure, par exemple la longueur.
2. Créer un calepinage à un pan : une ligne doit afficher « non relevé » (`RepriseVisite.jsx` l. 147).
3. Redessiner ce pan aux cotes et à la pente de la visite : le bandeau doit dire « Aucun écart mesurable avec la visite » (l. 126).

## Non couvert

- Je n'ai lancé aucun test. Les tests nommés sont lus, pas exécutés.
- Je n'ai pas vérifié qu'une batterie existe au catalogue de la pile (901).
- Je n'ai pas vu les captures `R32/811_02` et `811_03`. Je me suis fié aux couleurs calculées dans `R32/811.out`.
- Je n'ai pas vérifié par l'API que les calepinages 492 et 493 n'ont pas de `pompage_dernier` : j'ai seulement constaté l'absence de la section dans leurs PDF.
- Le pare-feu `verifier_etancheite` (834) n'a pas été vérifié.

## Remarques en option (hors verdict)

- 834 :
  - le code brut « calculee » est imprimé comme source de la HMT, et la date est en ISO brut ;
  - `volumes.warnings` n'est jamais imprimé (déjà noté en lot20-d) ;
  - R34 a réécrit `pompage_dernier` du calepinage 500, ce qui n'est pas restaurable ; R34 le dit dans RESTAURATION.out. Je n'ai pas vérifié à qui appartient le 500.
- 811 :
  - « fiche du variateur non saisie » alors que la fiche existe et n'a que ses bornes vides : « incomplète : bornes de tension » serait plus juste ;
  - l'orange « À vérifier » est jaune pâle, avec un contraste faible ;
  - la phrase « Hors fenêtre » est suivie d'une seconde phrase technique en doublon.
- 667 : un paramètre seul (`temperature_c` sans `eclairement_w_m2`) est ignoré en silence (R32 `667_temp_seule`).
- 901 : la raison ne se lit que dans la bulle « ? ». La ligne elle-même dit seulement « Incompatible ».

## Listes finales

- COCHABLES SANS RÉSERVE :
  - ACAL811 (trace principale `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R34.md` ; pièces aussi en R32 et R30).
- AVEC TEST NOMMÉ :
  - ACAL667 = `backend/django_core/apps/installations/tests_cal245_bloc_calepinage.py::ValeursAttenduesRecetteTest::test_calepinage_retenu_dix_modules_rend_495_v` + `::ValeursAttenduesRecetteTest::test_fiche_d_une_autre_societe_refusee` (et NON `test_chantier_d_une_autre_societe_404`, qui appartient à `PlanPoseRouteTest` / ACAL589). Trace principale : `preuves-R34.md`.
- NON COCHABLES : ACAL901 (batterie), ACAL834 (volumes PVGIS et source d'irradiation), ACAL578 (motif de portée), ACAL527 (« non relevé », « aucun écart »).
- Défauts produit confirmés :
  - `backend/django_core/apps/calepinage/services/fixation.py::_grandeur_pieds` (aucune portée saisie ⇒ le motif « illisible sur le document » remplace « portée entre pieds non saisie ») ;
  - repris de lot20-d, non revérifié ici : `fixation.py::_lignes_de_fixation` (le motif de rangée mixte est perdu).
