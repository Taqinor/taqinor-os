# Critique — lot24/simulation-resynchro (5 commits, tête e9a6fcf45)

Vérificateur en lecture seule. Plage : `origin/lot24/serveur-calepinage..origin/lot24/simulation-resynchro`
(15 fichiers, +390/-53, `git diff --stat`). Le code a été lu avec `git show origin/lot24/simulation-resynchro:<chemin>`
depuis `suspicious-pasteur-9b857a`, sans changer de branche. Django est absent de l'hôte et npm est interdit :
AUCUN test n'a été exécuté, tous les verdicts viennent de la lecture du code.

## 1. 82c19fa2c — ACAL1666 (R86 D1/D2) : **partiel**

- Avec une désignation, c'est l'onduleur DÉSIGNÉ qui sert. `ventes/conception/pose_pour_moteur.py::simuler_pose` :
  `imposes` ne garde un rôle du moteur que si `entree_stockee(calepinage)['<role>_produit']` est vide. Ensuite
  `resoudre_materiel(company, {**entree, **imposes})` est appelé. La simulation porte donc le même onduleur que
  la relecture (`electrique.resoudre_materiel`, où l'entrée explicite passe en premier). C'est aussi le même que
  le devis généré depuis l'atelier (`calepinage/services/devis.py::_onduleur_designe`, D-ACAL-148 / 109).
- Sans désignation ni batterie, `imposes` est identique à l'ancien code : la production ne change pas.
- Le test `test_calx5_simulation.py::SimulationParLeMoteurTest::test_niveau_15_batterie_et_onduleur_designe_la_simulation_reussit_deux_fois`
  met dans l'entrée un onduleur différent de celui des lignes (variante « avec »). Il vérifie : DONE deux fois,
  le hash rangé égal à `construire_contexte`, et `deja_calcule`. Par lecture, il serait rouge sans le correctif,
  puisque l'ancien code écrasait l'entrée et produisait un hash différent.
- D1 : `tasks.py` l.461 `CHAMP_POSE_NON_SIMULEE = 'simulation'`. Le motif dit maintenant le geste (« Désignez le
  module et l'onduleur… puis relancez »), et « Réessayer » n'est plus offert sur un champ vide. Conforme à R86 D1.
- **Une divergence reste et peut reproduire la boucle** (par lecture, non prouvé en base). Le cas : scénario « les
  deux », `recommended_option` = sans batterie, AUCUN onduleur désigné.
  - Le moteur impose l'onduleur de l'option « avec » : `ventes/conception/moteur.py::_materiel_des_lignes` l.349-361
    trie avec `(variante or '') != 'avec'`.
  - La relecture lit l'onduleur de l'option retenue « sans » : `equipements.py::materiel_de_la_conception` l.262,
    combiné avec `conception/valeurs.py::options` l.13-26.
  - Les deux empreintes diffèrent, donc le résultat est « périmé » dès son écriture. C'est l'ancienne famille de
    D2, qui n'a pas été touchée.
- Second écart (ids imposés non filtrés par `_produit_actif`) : hypothétique, puisque les lignes du moteur viennent
  du catalogue actif. Rangé en FACULTATIF.

## 2. edaa5212b — ACAL1709 / 2054 / 2056

- `ventes/domain/resynchronisation.py::_relever_regles_du_brouillon` l.1565-1585. Elle ne fait rien si le devis
  n'est pas BROUILLON ou si `regles_au_moins(devis, 15)`. Sinon elle pose 15, écrit avec `update_fields` et trace
  l'écriture au chatter. Elle n'abaisse jamais le niveau.
  - Un brouillon déjà au niveau courant est inchangé.
  - Un envoyé non signé est inchangé, et son niveau aussi. Le test `test_acal_resync_parite.py::test_acal2054_...`
    le vérifie.
- Autres chiffres qui changent en passant de 14 à 15 (lu dans `ventes/domain/regles_calcul.py`) :
  - la production (ville → pose réelle, D-ACAL-36) ;
  - l'arrondi de l'économie (T4-U1-019) ;
  - la phrase « profil type » C&I (T4-U2-019) ;
  - le plan par défaut (ADEV155) ;
  - `toit_plat_ouvert` ne dépend plus du niveau (D-ACAL-194).
  Tout cela est cohérent avec D-ACAL-36 / 181 pour un brouillon : le client n'a rien reçu. D-ACAL-181 ne réécrit
  pas les niveaux 1-14 en masse, mais ce relèvement est un geste explicite par devis, pas une réécriture de masse.
  D-ACAL-190 concerne la coque atelier : hors sujet.
- **BLOQUANT : ACAL1709 « verte ensuite » n'est pas atteint dans le cas courant.**
  - `resynchroniser_conception` l.1615 rend `inchange` AVANT `_relever_regles_du_brouillon` (l.1631).
  - `sync_devis_from_layout` l.593 rend `inchange` dès que `verrou.layout_hash == nouveau_hash` et `range_ok`.
  - Prenons un brouillon créé après le 21/11, resté à 14 (D-ACAL-210 : la migration au niveau 15 est à part) et
    dont la pose n'a pas bougé. `pret_a_envoyer.py::controle_un_seul_chiffre` l.1171-1178 lui propose
    « Resynchroniser le devis ». Ce geste ne change RIEN : la ligne reste orange. C'est exactement le constat
    d'ACAL2054.
  - Le code suit à la lettre la clause d'ACAL2054 « sur `inchange` rien n'est écrit » (`PLAN_AUDIT_DEVIS.md`
    l.1131). La tâche se contredit donc elle-même (son constat face à son Then). Il faut une décision du
    propriétaire.
  - Le test ajouté passe par `_sync_module(brouillon, 16)`, c'est-à-dire un nombre de panneaux changé : le cas
    `inchange` n'est pas couvert.
- La garde serveur sur un devis signé existe déjà :
  - `resynchronisation.py::_refus_resynchro` l.77-114 → `modifiabilite.py` l.63 : CALEPINAGE n'est permis que sur
    {brouillon, envoyé}. Un devis accepté reçoit un 409 `revision_possible`.
  - Exception : le passe-outre du Directeur. Il existait avant ce lot et il est voulu.
  - `BoutonDevis.jsx:729-739` affiche donc encore le bouton, mais le serveur refuse.
- ACAL2056 : `selectors_calepinage.py::production_annoncee_du_devis` ajoute `signe`. `pret_a_envoyer.py`
  l.1129-1131, 1168, 1191 donne la phrase de D-ACAL-223 mot pour mot, en `info`, sans geste. Conforme.

## 3. 9a6828a3a — ACAL1912 : **partiel**

- La clause (lot-O-taches.md, ACAL1912 Then) dit : « la phrase est en tête, une fois, **et le rapport dit le kWc
  compté à côté du kWc posé** ». R86 D3 visait la même chose : « Production comptée sur … panneaux » n'apparaît
  pas en synthèse.
- `rapport/synthese.py::_modules_poses` (l.278-290) n'ajoute que la phrase `non_raccordes_servis(...)['phrase']`,
  qui est servie et non réécrite.
- `syn_kwc` (l.304) imprime toujours `pose.kwc` seul. Le kWc compté est pourtant SERVI : c'est
  `production.total.kwc`, que l'écran lit déjà (`EtapeResultats.jsx::PanneauxNonRaccordes` l.337-353, « X kWc sur
  Y kWc »). Il est absent du rapport.
- Aucun chiffre n'est inventé : seul `hors_chaine.modules` est servi (`agregation_electrique.py` l.151-160, 381).
- Le test `SyntheseTest::test_acal1912_...` vérifie la phrase une seule fois, mais il ne vérifie aucun kWc.

## 4. 383a26202 et e9a6fcf45 — reprises A REPRENDRE 1 et 2 : **ok**

- **383a26202** : `pret_a_envoyer.py::_sans_chaine` met les trois lignes en `etat = 'info'`, avec
  `geste = GESTE_RENVOI_MATERIEL` quand `cible == CIBLE_MATERIEL`.
  - Le test `UnPointParProblemeTest::test_onduleur_non_designe_compte_un_point_pas_quatre` vérifie qu'il n'y a
    qu'un seul point de plus (`materiel_designe`).
  - `GroupesPretAEnvoyer.jsx::estVisible` (l.259-262) garde visibles les lignes de chaîne `info` qui ont une cause.
    Le renvoi se lit dans « ? » (`Pourquoi`, `gesteServi` l.142).
  - Le vitest est réaligné : plus de « Régler » sur `tension_froid`, un seul sur `materiel_designe`.
- **e9a6fcf45** : `equipements.py::_pourquoi_non_servi` nomme « Paramètres > Données, section « Fiches
  techniques », « Nouvelle fiche » / modifiez sa fiche, type de fiche « Onduleur » / « Module (panneau) » » et
  garde « onglet Matériel électrique ».
  - Ces libellés sont réels dans `DonneesSection.jsx` : l.414 (options), l.544 (« Fiches techniques »),
    l.606 (« Nouvelle fiche »), l.630 (« Type de fiche ») ; et `peConstants.js` l.103 (« Données »).
  - Le test couvre 3 causes × 2 rôles et vérifie l'absence de « catalogue (Stock) ».

## 5. Risque CI (par grep, non exécuté)

- Clés de `production_annoncee_du_devis` : le seul `set(bloc)` (`test_selector_calepinage.py` l.92) inclut `signe`.
  Le mock `test_pret_a_envoyer.py` l.1183 sert `signe`, et le code lit `lu.get('signe')`.
- L'ancien texte « catalogue (Stock) » n'est plus asserté nulle part (`git grep`). `MOTIF_POSE_NON_SIMULEE` et le
  champ `''` ne sont assertés par aucun test.
- `contract_samples/calepinage_pret_a_envoyer.json` : `tension_froid` y est `ok`, sans dépendance à l'état `info`.
- Le niveau par défaut de `Devis.regles_calcul` est 15 (`ventes/models.py` l.226), donc le relèvement ne fait rien
  dans les tests existants. Aucun fichier de test ne combine un niveau < 15 avec une resynchro et une assertion sur
  le niveau ou sur un compte d'activités (boucle `git grep` sur 28 fichiers : rien).
- Golden : le golden de simulation n'est pas touché, puisque la production reste identique sans désignation.
- Pronostic : pas de rouge attendu. Ce pronostic n'est PAS vérifié par exécution.

## FACULTATIF

- `_relever_regles_du_brouillon` ne lit pas `date_envoi`. La Given d'ACAL2054 dit « brouillon JAMAIS envoyé », et
  la règle maison est `electrical_service._brouillon_jamais_envoye`, appliquée par les migrations 0142-0147. Je n'ai
  pas vérifié qu'un brouillon avec `date_envoi` posé puisse exister.
- Un ENVOYÉ créé après le 21/11 à un niveau < 15 reçoit encore « Resynchroniser le devis » en `a_regler`
  (l.1171-1178), alors que le geste ne relève jamais son niveau : le geste est sans issue. ACAL2054 met ce cas hors
  périmètre, mais l'écran continue de le proposer.
- La phrase SIGNE dit « il ne sera pas modifié ». C'est faux dans un cas : le passe-outre du Directeur
  (`passe_outre_conception`) n'exclut pas un devis signé.
- Les ids imposés par le moteur ne sont pas filtrés par `_produit_actif` (cas hypothétique).

## NON VÉRIFIÉ

- Aucun test Django ni vitest exécuté. Le constat sur la boucle « les deux / recommandé sans » vient de la lecture du
  code, pas de la base.
- Je n'ai pas relu le rendu PDF de la synthèse.

A REPRENDRE:
1. `backend/django_core/apps/ventes/domain/resynchronisation.py:1615` — décision du propriétaire, puis correctif. Un
   brouillon jamais envoyé, en dessous du niveau 15 et dont la pose n'a pas changé, reste orange après le geste
   « Resynchroniser le devis » proposé par ACAL1709. Deux options :
   - relever le niveau aussi sur `inchange`, en amendant ACAL2054 « sur inchange rien n'est écrit » ;
   - ou ne plus proposer ce geste quand rien n'a changé (`calepinage/services/pret_a_envoyer.py:1171-1178`).
   Dans les deux cas, ajouter le test du cas `inchange`.
2. `backend/django_core/apps/calepinage/services/rapport/synthese.py:278-304` (`_modules_poses` / `html_de_section`) —
   ACAL1912 : imprimer le kWc compté SERVI (`production.total.kwc`) à côté de `pose.kwc` quand
   `hors_chaine.modules` > 0, comme l'écran ; l'asserter dans `SyntheseTest::test_acal1912_...`.
3. `backend/django_core/apps/ventes/conception/moteur.py:349-361` (`_materiel_des_lignes`) — sans désignation, en
   scénario « les deux » avec l'option retenue « sans », l'onduleur imposé est celui de « avec » alors que la
   relecture lit celui de « sans » : les empreintes divergent et la boucle de D2 peut revenir. Il faut prendre
   l'onduleur de `option_retenue` (`conception/valeurs.py::options`) et ajouter un test sur la tâche, comme celui de
   82c19fa2c.
