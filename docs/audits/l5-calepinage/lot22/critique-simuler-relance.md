# Critique — pli « Fold lot22/simuler-relance » (06/12/2026)

Vérificateur en lecture seule, HEAD `ff033069e` (branche `dev-lot22`). Commits relus : 3fd334732, b74b461c3, 3976d88ad,
7dceecbfe (`git diff ff033069e^1 ff033069e` : 4 fichiers, +297/−11). Aucun fichier produit modifié. Django absent de
l'hôte : aucun test serveur lancé. À la place, un harnais qui charge les VRAIS `porte_calepinage.py`, `moteur.py`
(`_base_de_la_pose`) et `calepinage/tasks.py` (`relancer_moteur_calepinage`, `_refus_de_la_pose`) avec une infra factice
(celery, base, cache, simulation) :
`C:\Users\kasri\AppData\Local\Temp\claude\s\966809459046\scratchpad\harnais_simuler.py`, lancé par
`python -I harnais_simuler.py <backend/django_core>` → **11/11 OK** (sorties citées plus bas).

## Verdicts par commit

| Commit | Verdict | Motif court |
|---|---|---|
| 3fd334732 (contexte posé, refus de la pose jamais « terminé ») | **BON AVEC RÉSERVE** | Corrige la cause. Reste un cas « terminé » sans simulation (R1), et l'agricole n'a pas d'issue (R2). |
| b74b461c3 (refus en clair) | **BON** | La phrase arrive à l'écran, « erreur inattendue » ne reste que pour l'imprévu, le champ `''` est sûr. |
| 3976d88ad (heure du calcul) | **BON** | Même contrat que le jumeau `simuler_calepinage`. Hérite de R1 (`deja_calcule` True sans aucun calcul). |
| 7dceecbfe (entrées hors empreinte) | **BON AVEC RÉSERVE** | Les deux hypothèses tiennent à la lecture, mais rien n'a été exécuté. Couverture : R3. |

## 1. Le correctif corrige-t-il la cause ? OUI (sur une pose lue par le moteur)

Le chemin du clic, sur HEAD :
- `tasks.py::relancer_moteur_calepinage` l. 542 lit `entete_avant`, puis l. 547-548 fait `with tache_qui_simule_la_pose() as etat: relance = relancer_le_moteur(...)`.
- `ventes/services.py::tache_qui_simule_la_pose` l. 357-364 appelle `porte_calepinage.contexte_de_pose(simuler=True)`, qui pose la ContextVar `_CONTEXTE_POSE` = `etat`.
- `layout.py::relancer_le_moteur` l. 924 appelle `relancer(None, …, auteur=user, forcer=True, calepinage_id=…)`.
- `conception/service.py::relancer` l. 124 : `contexte_de_la_relance(auteur)` voit un contexte déjà posé et rend un `nullcontext` (`porte_calepinage.py` l. 159). Le contexte de la TÂCHE reste donc en place, et l'auteur ne remet plus rien en file.
- l. 128, `calculer_conception` → `moteur._calculer`. `pose_reelle` donne `pose_a_produire` quand la pose est complète (moteur.py l. 205-206). Puis `_residentiel` l. 575 (ou `_lignes_du_moteur` l. 628) appelle `_base_de_la_pose`.
- `moteur.py::_base_de_la_pose` l. 417 appelle `productible_de_la_pose`.
- `porte_calepinage.py::productible_de_la_pose` l. 179-183 : une simulation périmée donne `contrat_depuis_servi` = `{perime: True, kwc_simule: None}` (selectors_devis.py l. 57-58), donc on ne la sert pas. Ensuite l. 185 voit `simuler` vrai, l. 187 appelle `simuler_la_pose`, puis `pose_pour_moteur.simuler_pose` l. 115 appelle `simuler_calepinage(…)`. `enregistrer=True` est la valeur par défaut (simulation.py l. 1415) : la simulation est **rangée**. Enfin l. 194-195 relit le résultat.
- Le piège de `_base_de_la_pose` (l. 420-423) avale toute exception autre que `SimulationEnCours`. Il est neutralisé ainsi : `productible_de_la_pose` l. 186-191 range l'exception dans `etat['refus_pose']` AVANT de la relancer, et l. 192-193 range `manquants_pose`. Ensuite `tasks.py::_refus_de_la_pose` (l. 471-508) lit, dans l'ordre : `refus_pose`, puis `manquants_pose`, puis la péremption RÉELLE de la simulation rangée (`simulation_perimee_du_calepinage`, sous `lecture_de_liste`), puis le refus du moteur, et enfin `MOTIF_POSE_NON_SIMULEE`.

Le harnais exécute le vrai `_base_de_la_pose` et la vraie tâche :
- `1 perimee -> done, hash frais, deja_calcule False : done {… 'deja_calcule': False, 'hash_entree': 'H1', 'calcule_le': '2026-12-06T10:00:00Z', 'duree_s': 101.0}` ; aucune mise en file.
- `3 SimulationRefusee avalee par le moteur -> failed nomme : failed / {… 'champ': 'meteo', 'motif': 'Le service météo ne répond pas.'}`.
- `6 pose incomplete -> manque nomme : {… 'champ': 'plans', …}`.
- `7` (pose non lue, simulation périmée) donne `MOTIF_POSE_NON_SIMULEE`. `7b` (même cas avec un refus du moteur) donne `champ 'ville'`, « Le moteur n'a pas pu recalculer cette conception : … ».

**R1 (réserve, correctness) — un « terminé » sans aucune simulation reste possible.** `_refus_de_la_pose` l. 498-499 : sans
`hash_entree` rangé, la fonction rend `None`, et le job finit `done` avec `deja_calcule: True`, `calcule_le: None`.
Cas atteignables : une pose jamais simulée dont le moteur ne lit pas la pose. C'est le cas d'un refus de localisation
(`moteur.py::_calculer` l. 209 : lead sans ville ni GPS, alors que le calepinage a son épingle), d'un refus de décision
levé avant `_residentiel` l. 575, ou de l'agricole. Le harnais le confirme : `8 RESIDU pose non lue + jamais simulee -> done, resume {'deja_calcule': True, 'hash_entree': None, 'calcule_le': None, 'duree_s': None}`.
Ce n'est pas une régression : avant le pli, le même cas finissait `done` avec `deja_calcule: False`. Mais le job dit
« terminé / déjà calculé » alors qu'aucune simulation n'existe. Correction suggérée (une ligne, dans `_refus_de_la_pose`) :
sans `hash_entree` après la relance, rendre le refus du moteur s'il y en a un, sinon `MOTIF_POSE_NON_SIMULEE`.
Aucun lecteur ne plante sur ces valeurs. Côté front, `suiviSimulation.js::issueDuJob` ne lit que `statut`.
`deja_calcule` n'est lu nulle part dans `frontend/src/features/calepinage` (grep : seul un commentaire de
`api/calepinage/simulation.js` l. 61 le mentionne). `CoqueAtelier.jsx` l. 155 et `parcoursGuide.js` l. 232 lisent le
`calcule_le` de `GET resultat/`, pas celui du job, et ils tolèrent `null`. Côté serveur, aucun lecteur du résumé hors des
tests (grep `deja_calcule`).

**R2 (réserve) — l'agricole au niveau 15 n'a aucune issue.** `simulation_auto.py::par_le_moteur` (l. 230-239) envoie TOUT
calepinage hors appel d'offres vers le moteur. Or `moteur.py::pose_reelle` l. 323 rend `None` pour `agricole`, et le
plan par défaut est fermé à l'agricole (l. 346). Le bouton ne peut donc JAMAIS re-simuler une pose agricole.
- Avant le pli : faux « terminé ».
- Après : si une simulation périmée est rangée, refus nommé `MOTIF_POSE_NON_SIMULEE` (cas 7). Le champ est `''`, donc
  l'écran offre « Réessayer » (`suiviSimulation.js::CHAMPS_RELANCABLES`), ce qui tourne en boucle.
- Si rien n'est rangé : R1.

Aucun parcours qui marchait n'est cassé, parce que rien ne simulait l'agricole par ce chemin. La phrase est vraie mais
n'aide pas à agir. Non vérifié : qu'un calepinage de pompage porte vraiment une simulation rangée (D-ACAL-46 le laisse
penser). À trancher par l'orchestrateur : sortir l'agricole de `par_le_moteur` (simulation directe), ou faire simuler la
pose par le moteur agricole.

## 2. Contexte posé : remis à zéro, sans fuite. OK

`contexte_de_pose` (porte_calepinage.py l. 147-152) fait `ContextVar.set` puis `reset(jeton)` dans un `finally`. Ce n'est
pas un thread-local partagé : la tâche suivante du même worker retrouve `None`. Une requête web vit dans un autre
processus, ou dans son propre contexte. Le harnais vérifie `_CONTEXTE_POSE.get() is None` après CHAQUE clic, y compris
`9 exception dans le contexte -> reset … failed`. Le jumeau `receivers.py::executer_relance` l. 226-229 utilise la même
porte (`with contexte_de_pose(simuler=True):`, sans `as`) : comportement identique, et le dict `etat` muté n'y est lu par
personne. `etat` est lu APRÈS la sortie du `with`. C'est voulu : c'est un objet local, et les branches `except` font
`return` avant tout usage, donc pas d'`UnboundLocalError`.

## 3. Régressions : aucune trouvée

- Relance automatique : `receivers.py` et `simulation_auto.py` ne sont pas touchés par le pli (`--stat`). Dans
  `productible_de_la_pose`, le seul changement de comportement est `try/except … raise`, plus l'écriture dans le dict de
  contexte. Une requête web sans contexte lève toujours `SimulationEnCours` et met en file au nom de l'auteur (harnais :
  `10 requete web -> SimulationEnCours + mise en file au nom de l auteur : ['vendeur']`). Le test
  `ventes/tests/test_conception_lead.py` l. 4352 (`simuler_la_pose` mocké en `MagicMock`) reste vert à la lecture :
  `isinstance(rendu, dict)` est faux, donc rien n'est rangé.
- Le test existant `test_niveau_15_le_bouton_relance_le_moteur_force` (l. 1580, `relancer` mocké) reste vert à la
  lecture. Aucune simulation n'est rangée, donc `_refus_de_la_pose` rend `None` et le job finit `done`.
- Pose incomplète avec une simulation périmée : refus nommé par le premier manque (cas 6). La vue `simuler/` refuse déjà en
  409 la plupart des manques avant le job (views/simulation.py l. 293-306).

## 4. Refus en clair (b74b461c3) : OK

`_publier_echec` (tasks.py l. 344-358) publie `elements[0].{champ, motif}`. `suiviSimulation.js::refusDepuisJob`
(l. 40-46) affiche `motif`, et `PanneauProduction.jsx` l. 306 affiche `{refus.motif}`. Un champ `''` donne
`relancable: true` (« Réessayer »), ce qui est juste pour « simulation en cours ». Sans champ, `message_erreur` = la
phrase seule (harnais 5 : `'' 'La simulation de la pose est en cours : réessayez dans une minute.'`). « Erreur
inattendue » ne sort plus que pour l'imprévu (harnais 4 : `KeyError` → `MOTIF_ERREUR_INATTENDUE`).
`refusParChamp` / `refusServeur` (entreeElectrique.js l. 13, refusServeur.js l. 28) décodent les corps HTTP 4xx, pas la
charge d'un job : ce chemin ne les atteint pas. Une clé `''` y donnerait d'ailleurs seulement `champs['']`, sans planter.
Le `code` technique d'un refus de porteur n'est plus affiché (`MOTIF_REFUS_SANS_PHRASE`).

## 5. Les 5 tests neufs (`test_calx5_simulation.py` l. 1609-1775)

Ce que `_cliquer_simuler` patche :
- `_niveau(15)`.
- `patch_materiel` (`electrique.resoudre_materiel`, `parametres_societe`).
- `ClientPvgis` remplacé par `_ClientRejoue` (la météo).
- `moteur.refus_localisation` → `None`.
- `moteur._residentiel` et `moteur._ci` → `calcul_du_marche`, qui appelle le VRAI `_base_de_la_pose` (capturé avant le
  patch) puis lève `AutoDevisError`.

`relancer`, la porte, `simuler_la_pose`, `simuler_pose` et `simuler_calepinage` sont RÉELS. **Aucun patch ne neutralise la
partie corrigée.** Les patches des tests 2 et 3 portent sur la simulation elle-même (`simulation.simuler_calepinage`, puis
`porte_calepinage.simuler_la_pose`), en aval de la porte. Le test 3 est artificiel : sous `simuler=True` le vrai code ne
lève jamais `SimulationEnCours`. Il prouve quand même la traduction.

Les hypothèses dites fragiles, lues dans le code (non exécutées) :
- **Lead nu** : `marche_du_lead` vaut `residentiel` par défaut (entrees.py l. 71). `entrees_depuis_lead` à `None` est géré
  (l. 169). La localisation est patchée. `_residentiel` est résolu comme global du module (moteur.py l. 211), donc le
  patch s'applique. Le calcul est atteint : **vraie**.
- **`hors_reseau {'actif': False}` périme** : `enregistrer_entree` fusionne (electrique.py l. 981-982). L'empreinte prend
  toute clé de `ENTREES_ELECTRIQUES_SIMULEES` dont la valeur n'est pas `None` (simulation.py l. 646-648). `{'actif': False}`
  n'est pas `None`, donc l'empreinte change : **vraie**. Si la CI la contredit, c'est
  `test_niveau_15_les_entrees_hors_conception_resimulent_au_clic`, sous-test 3, qui rougira à l'`assertTrue(simulation_perimee…)`
  de `_pose_simulee_puis_perimee`. Correction : remplacer cette saisie par `{'hors_reseau': {'actif': True, 'jours_autonomie': 2}}`.

**R3 (couverture)** :
- Avec `devis=SimpleNamespace()` et `resultat.lignes == []`, le matériel passé à la porte vaut toujours
  `{module: None, onduleur: None}`. Le chemin réel, où le matériel des lignes du moteur est imposé
  (`resoudre_materiel` avec `imposes`), n'est pas exercé. Or si l'empreinte de la simulation faite avec CE matériel
  différait de celle que sert `GET resultat/`, le job finirait en `MOTIF_POSE_NON_SIMULEE`. Je ne l'ai pas prouvé. Le
  cause-doc (533 frais après la relance automatique) va dans le bon sens.
- Chaque clic de test finit sur un refus du marché, donc le « done » n'est testé qu'avec une conception refusée.

## 6. Outils

- `python -m py_compile` sur les 4 fichiers : `COMPILE_OK`.
- `python -m flake8 --max-line-length=120` sur les 4 fichiers : `rc=0`, aucune ligne.
- `lint-imports` depuis `backend/django_core` : `Contracts: 22 kept, 0 broken.`
- Frontière : `calepinage/tasks.py` n'importe que la façade `apps.ventes.services`, et `ventes` passe par
  `conception/porte_calepinage.py` (contrat ACAL2018 KEPT).

## Optionnel (hors verdict)

- Un `refus_pose` rangé par un premier appel de la porte n'est jamais effacé si un appel suivant de la même relance
  réussit (`_calcul_et_repli` avec désignation, puis `garder_l_autre_option`). Le job dirait alors « échec » sur une
  simulation fraîche. C'est hypothétique, et le défaut va dans le sens sûr.
- La tâche `calepinage.relancer_moteur` n'a pas de `soft_time_limit` propre. Un `SoftTimeLimitExceeded` levé dans la
  simulation serait avalé par `_base_de_la_pose` (l. 420), puis relu en « erreur inattendue » par `_refus_de_la_pose`, au
  lieu du motif « temps dépassé ». `_echec_inattendu` le traite pourtant, parce qu'il reçoit l'exception rangée. OK.

Non couvert : aucune exécution Django ou CI. Le comportement des 5 tests n'a été établi qu'à la lecture et au harnais.
