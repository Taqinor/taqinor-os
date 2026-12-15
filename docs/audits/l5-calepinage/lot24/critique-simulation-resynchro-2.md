# Contre-critique — lot24/simulation-resynchro, reprises 6876e0cf2, dcd00d280, 22d98a730 (tête 22d98a730)

Vérificateur en lecture seule. J'ai lu le code avec `git show origin/lot24/simulation-resynchro:<chemin>` depuis
`suspicious-pasteur-9b857a`, après `git fetch -q origin`, sans changer de branche. Django est absent de l'hôte :
AUCUN test n'a été exécuté. Pour compter, j'ai interrogé la pile de revue `l5t-django` : `manage.py shell`, aucune
écriture, une transaction annulée. Je n'en rapporte que des comptes.

## 1. 6876e0cf2 — `moteur.py::_materiel_des_lignes`, option retenue à deux options

### Constat principal (non annoncé par la lane) : le changement touche AUSSI le plan par défaut

- `_materiel_des_lignes` a deux appelants dans `moteur.py` :
  - `_base_de_la_pose` (l.445) ;
  - `_base_du_plan` (l.415), qui appelle `productible_du_plan_par_defaut(..., _materiel_des_lignes(resultat, devis))`.
- Le plan par défaut passe l'onduleur à la simulation : `calepinage/services/plan_par_defaut.py::simuler_plan_par_defaut`
  l.199 fait `imposes = {'%s_produit' % role: pk for role, pk in produits.items()}`, puis `resoudre_materiel`, puis
  `simuler_calepinage(..., materiel=materiel)`.
- Le plan est actif au niveau courant. `plan_par_defaut_ouvert` s'applique à un lead sans toit tracé, sur un marché
  autre qu'agricole, et `regles_calcul.py:260 REGLES_COURANTES = REGLES_POSE_REELLE_2111`.
- Il n'y a ici ni relecture ni empreinte comparée. Le brouillon relit la base RANGÉE
  (`productible_pose._base_du_plan_rangee`). Il n'y avait donc aucune boucle à fermer de ce côté.
- Conséquence : tout devis C&I « Les deux » SANS toit tracé change de production à sa prochaine génération par le
  moteur. Il est concerné dès que :
  - `decisions.py:310` pose `recommended_option = Sans batterie` (toujours le cas pour « Les deux ») ;
  - et que les onduleurs des deux options diffèrent.
  Le rendement du plan est alors simulé avec l'onduleur réseau de « sans » au lieu de l'hybride de « avec ».
- Le message de commit dit le contraire : « Une seule option et « Les deux » option « avec » : inchangés ». Il ne
  nomme pas le plan. Le test ne couvre pas ce chemin.

### a) Quels chiffres changent, pour quels devis, à quel moment

- **Une seule base par devis, en kWh/kWc.** `etudes_lignes.py:242` fait `base_etude_ci(devis, kwc=kwc)`. Pour le
  plan, `porte_calepinage.py:269-270` dit « un rendement par kWc, le même pour les deux options du lead ». Changent
  donc, pour les DEUX options :
  - la production annuelle et mensuelle ;
  - l'autoconsommation et la couverture ;
  - les économies et le retour sur investissement ;
  - les blocs copiés au devis (`_base_de_la_pose` en dit la liste).
- **Devis concernés :**
  - marché commercial ou industriel (le résidentiel seulement si un `recommended_option = Sans` y est posé) ;
  - scénario « Les deux », option retenue « sans », onduleurs différents entre les options ;
  - aucun onduleur désigné à l'étape Électrique (sinon 82c19fa2c garde le désigné, `pose_pour_moteur.py::simuler_pose`) ;
  - statut BROUILLON au niveau 15 seulement.
  - Un envoyé ou un accepté lit sa base rangée et ne change pas : `productible_pose.py::diagnostic_base_de_production`,
    où un non-brouillon passe par `_base_rangee`, et `base_etude_ci`, qui rend `(None, None)` hors brouillon.
    D-ACAL-96 est respectée.
- **Cas de la pose (calepinage lié) :**
  - Le matériel ne sert QUE quand le moteur simule lui-même. `porte_calepinage.py::productible_de_la_pose` rend tel
    quel un résultat rangé à jour.
  - Avant le correctif : la simulation se faisait avec l'onduleur « avec ». L'empreinte relue par
    `electrique.resoudre_materiel` → `equipements.materiel_de_la_conception` (option retenue « sans ») différait. Le
    résultat était donc `simulation_perimee`, puis `contrat_depuis_servi` le marquait périmé, puis `base_depuis_servi`
    rendait None. **Le devis tombait sur la production de la VILLE.**
  - Après le correctif : la simulation se fait avec l'onduleur « sans », elle est à jour, et c'est la pose réelle qui
    sert.
  - Le changement est donc « ville → pose réelle », ce que D-ACAL-36 et D-ACAL-97 demandent pour un brouillon. Il ne
    passe jamais d'une pose « avec » à une pose « sans » : une pose simulée avec « avec » n'a jamais été à jour.
- **Cas du plan par défaut (sans toit) :**
  - Avant : plan servi, simulé avec l'onduleur « avec ».
  - Après : plan servi, simulé avec l'onduleur « sans ».
  - C'est un AUTRE chiffre servi, et l'écart dépend du rendement et de l'écrêtage des deux onduleurs. Je ne l'ai pas
    mesuré.
- **Moment du changement :**
  - À la prochaine exécution du moteur pour le lead : conception du lead (tâche), devis automatique, ou « Relancer le
    moteur » (`calepinage/tasks.py::relancer_moteur_calepinage`).
  - Pour la pose, le rendu du PDF d'un brouillon DÉJÀ lié change sans régénération du devis dès que la nouvelle
    simulation est rangée, car `_servi_du_brouillon` relit le calepinage en direct.
  - Pour le plan, la base est rangée : un brouillon existant ne change qu'à sa régénération.
  - Le déploiement seul ne déclenche aucun changement.

### b) Quel onduleur est physiquement juste ?

- Il y a UNE simulation par devis : un `Calepinage.resultat` par porteur, et une base par devis. Il n'y en a pas une
  par option.
- Le juste serait l'onduleur de chaque option pour sa propre production. Aucune des deux versions ne le fait.
  - Avant : l'option « sans » (retenue, recommandée) était censée être simulée avec l'hybride de « avec ». En pratique
    elle retombait sur la ville dans le cas de la pose.
  - Après : l'option « avec » est simulée avec l'onduleur réseau de « sans ».
- L'erreur est donc DÉPLACÉE vers l'option non retenue, pas supprimée. C'est le choix cohérent avec D-ACAL-97
  (« le matériel que la conception courante retient ») et avec la relecture.
- Pour la pose, le déplacement est un net progrès : on passe de la ville à une pose à jour.
- Pour le plan, c'est un pur changement de convention, sans défaut corrigé.

### c) Une décision du fondateur couvre-t-elle déjà ce cas ?

Aucune décision ne tranche l'onduleur d'une simulation unique pour deux options (lu dans `docs/audits/decisions.yml`) :
- D-ACAL-97 impose l'option retenue à la RELECTURE. C'est ce qui justifie le côté pose.
- D-ACAL-36 dit pose réelle pour un nouveau devis avec calepinage, avec « la liste des écarts montrée à [nom masqué] AVANT
  tout changement ».
- D-SENS-1 concerne la batterie dans les sensibilités, pas l'onduleur.
- D-ACAL-102 à 105 et D-ACAL-166 sont hors sujet (phrases du PDF industriel, option batterie non composée, droits,
  sources, annexe par option).
- « Un seul moteur » (l.5609) dit « un seul chiffre, le plus réaliste », sans dire quel onduleur.
- Le plan par défaut (D-ACAL-108, cité dans `plan_par_defaut_ouvert`) ne dit rien de l'onduleur.

### d) Comptes sur la pile (copie du 26/11, sans aucun calepinage de production)

Devis « Les deux » : 218 brouillons, 38 envoyés, 4 acceptés, 59 expirés, 2 refusés.

Option retenue « sans » ET onduleurs différents (premier onduleur de `valeurs._materiel`) : **23 devis, tous au
niveau ≥ 15** :

| Marché | Brouillons | Envoyés | Acceptés |
|---|---|---|---|
| Commercial | 9 | 2 | 0 |
| Industriel | 11 | 1 | 0 |

- Aucun de ces 23 devis n'est lié à un calepinage : 0 par `Calepinage.devis`, 0 par une variante, 0 par un autre devis
  du même lead.
- Sur la pile, ils relèvent donc du PLAN PAR DÉFAUT. Les 20 brouillons sont exactement ceux que le changement non
  annoncé touche à leur régénération. Les 3 envoyés ne bougent pas.
- La production n'est pas vérifiée : les calepinages réels de production n'y sont pas copiés.

### e) Le test ajouté passe-t-il par le chemin de production ?

Non :
- `test_classification_parite.py::test_acal1666_les_deux_option_sans_retenue_...` appelle `_materiel_des_lignes` sur
  des doublures `SimpleNamespace`, avec `marche='residentiel'` alors que le cas réel est C&I.
- Il ne le compare qu'à `valeurs._materiel(...)[2][0]`, le premier maillon de la relecture. Il ne passe ni par
  `materiel_de_la_conception`, ni par l'empreinte, ni par `_base_de_la_pose`, ni par la tâche, contrairement au test
  de 82c19fa2c.
- Sans le correctif, il serait rouge (onduleur 2 attendu 3) : il n'est pas complaisant.
- J'ai vérifié par lecture que le devis en mémoire porte bien `scenario` et `recommended_option` au moment de
  `_base_de_la_pose` sur le chemin C&I. `pipeline.py::champs_du_brouillon` l.1174 copie `etude_initiale`, et
  `_lignes_du_moteur` passe `params` de `etude_params_creation_ci`. Le correctif agit donc réellement en production C&I.
- Pour le résidentiel, je ne l'ai pas vérifié.
- Le plan par défaut n'est couvert par aucun test.

### Boucle ACAL1666

- Le cas courant, avec onduleur DÉSIGNÉ, est fermé par **82c19fa2c seul** : `simuler_pose` ne garde un rôle imposé
  que si l'entrée est vide (constat de la critique 1, inchangé).
- Le cas « Les deux / sans » SANS désignation reste ouvert sans 6876e0cf2. L'écran y dit `MOTIF_POSE_NON_SIMULEE`,
  dont le geste est « Désignez le module et l'onduleur… » (`tasks.py` l.457). Un geste de sortie existe donc.
- Écarter 6876e0cf2 ne crée pas de régression : c'est l'état d'aujourd'hui.

### Comment l'écarter

- Il suffit de revert ce seul commit. `git diff --stat 6876e0cf2 22d98a730` ne touche que `libelles_document.py`,
  `synthese.py`, `test_calx297_rapport_etude.py`, `resynchronisation.py` et `test_acal_resync_parite.py`.
- Les deux reprises suivantes n'ont donc aucun fichier commun avec 6876e0cf2 et n'en dépendent pas.

## 2. dcd00d280 — ACAL1912, kWc compté dans la synthèse : ok

- Les mots sont identiques à l'écran (`EtapeResultats.jsx::PanneauxNonRaccordes` l.352) : « Production comptée sur
  N des M panneaux posés (X kWc sur Y kWc). »
- Le format des nombres diffère :
  - à l'écran, `formatNumber(..., {decimals: 2})` ;
  - dans le rapport, `nombre_tel_que_servi`, qui affiche la valeur servie (6,4 au lieu de 6,40).
  - Aucun chiffre n'est inventé : N = posés − `hors_chaine.modules`, servis tous les deux.
- La condition diffère aussi : le rapport omet la phrase si le kWc compté est égal au kWc posé. Voir FACULTATIF.
- Risque CI :
  - `test_calx296_langues_document.py::test_toute_la_table_est_bilingue` exige `sorted(entree) == ['en', 'fr']`, et
    la nouvelle clé l'a.
  - `test_chaque_code_du_rapport_a_fr_et_en` ne porte que sur les codes de section de `rapport_etude.json`.
  - Aucun test ni contrat ne fige la liste des clés de `libelles_document.LIBELLES` du calepinage. Le golden
    `test_moteur_golden_build_quote_data` porte sur `ventes.i18n_labels`, un autre catalogue.
  - Pronostic : vert, non exécuté.
  - `escape`, `Decimal` et `nombre_tel_que_servi` sont bien importés dans `synthese.py` (l.16-19).
- La version anglaise est juste et compréhensible : « Yield counted on 9 of the 12 modules installed (6.39 kWc of
  8.52 kWc). » Elle garde « kWc » comme l'unité déjà imprimée dans la même cellule en anglais (`_valeur(...,
  unite=' kWc')`).

## 3. 22d98a730 — `date_envoi` : ok

- `_relever_regles_du_brouillon` sort désormais si `date_envoi is not None`. C'est la règle exacte de
  `electrical_service.py:1248::_brouillon_jamais_envoye` et la Given d'ACAL2054 (« jamais envoyé »).
- Le test met `date_envoi` sur un brouillon de niveau ancien, passe par `_sync_module` (l'appelant HTTP), puis vérifie
  le niveau inchangé et l'absence d'activité `regles_calcul`. Il serait rouge sans le correctif.
- Sur la pile : 0 brouillon avec `date_envoi`, et 0 brouillon sous le niveau 15.
- Le BLOQUANT 1 de la première critique reste hors de ce commit : `inchange` est rendu avant le relèvement, et cela
  demande une décision du propriétaire.

## FACULTATIF

- Le rapport et l'écran ne formatent pas les kWc de la même façon (2 décimales fixes à l'écran, valeur servie au
  rapport).
- La condition du rapport (`kwc_compte != kwc_pose`) est plus stricte que celle de l'écran.
- Les autres libellés anglais du même catalogue disent « kWp » (`prod_puissance`, rendement spécifique) ; la synthèse
  anglaise imprime « kWc ». Le défaut est antérieur.

## NON VÉRIFIÉ

- Aucun test Django exécuté.
- Écart chiffré plan « avec » / plan « sans » non mesuré : il faudrait une simulation, que je n'ai pas lancée.
- Production réelle non interrogée : on ignore combien de devis C&I « Les deux » sont liés à un calepinage.
- Chemin résidentiel de `_option_des_deux` non vérifié.

LOT 24 : à écarter du lot 24 — revert de 6876e0cf2 seul (fichiers disjoints : dcd00d280 et 22d98a730 n'en dépendent
pas). Raison : il change sans le dire la production du plan par défaut de chaque brouillon C&I « Les deux » sans toit
à sa régénération (20 brouillons sur la pile), sans décision ni liste d'écarts (D-ACAL-36). Le côté pose est juste,
il passe de la ville à la pose réelle. La boucle ACAL1666 du cas désigné reste fermée par 82c19fa2c seul.

A REPRENDRE:
1. `backend/django_core/apps/ventes/conception/moteur.py:349-391` (`_option_des_deux` / `_materiel_des_lignes`) —
   n'appliquer l'option retenue qu'au chemin `_base_de_la_pose` (l.445), et laisser `_base_du_plan` (l.415) inchangé.
   Si l'on veut changer aussi le plan, soumettre d'abord au fondateur quel onduleur simule le plan d'un devis « Les
   deux », avec la liste des écarts (D-ACAL-36).
2. `backend/django_core/apps/ventes/tests/test_classification_parite.py` (test ACAL1666) — remplacer ou compléter le
   test par un test de la tâche ou de `_base_de_la_pose`, comme `test_calx5_simulation.py` de 82c19fa2c : « Les
   deux », retenue « sans », aucun onduleur désigné, hash rangé = `construire_contexte`, `deja_calcule`. Ajouter un
   test que le plan par défaut garde son onduleur.
