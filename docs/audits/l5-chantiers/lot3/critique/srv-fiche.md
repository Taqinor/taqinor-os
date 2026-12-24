# Critique adverse : lot serveur « fiche et réception » (ACHT1501 à 1510, 1528)

Base lue : `dev-l5-chantiers-lot3` à `caa1c4979e`. Chemins relatifs à `backend/django_core/`.
Méthode : lecture du diff et du code réuni, `grep`, et un script jetable hors dépôt (SQLite vide, aucune table) qui
capture le SQL de `reserves_ouvertes` et appelle le calcul du dépensé. **Aucun test Django lancé, aucun écran ouvert.**

## Verdicts

| Tâche | Verdict | En un mot |
|---|---|---|
| ACHT1501 civilité, salutation | ok | `null` sans civilité, jamais devant un contact de site |
| ACHT1502 téléphone du conseiller | ok | page publique : `{prenom, telephone}` seulement |
| ACHT1503 `*_nom` | ok | seuls restes : journal enregistré, et une recherche par identifiant (optionnel) |
| ACHT1504 `assignable_users` | ok | comptes actifs de la société, nom servi |
| ACHT1505 lignes du fil | ok | regroupées par jour, vente et sens ; journal non réécrit |
| ACHT1506 noms du semis | ok | cinq comptes de démo, un nom saisi n'est pas écrasé |
| ACHT1507 date de pose, équipe | ok | règle unique `date_de_pose` |
| ACHT1508 signature | ok | sous `LectureDuModule`, `null` avant signature |
| ACHT1509 photo et mémo | ok | photo filtrée par société, chantier et type image |
| ACHT1510 cinq valeurs | partiel | « dépensé » : total partiel présenté comme un total (constat 3) |
| ACHT1528 retrait d'une réserve | **partiel** | la route est bonne, mais la réserve retirée reste « ouverte » partout ailleurs (constats 1 et 2) |

## Constats de correction

### 1. BLOQUANT : une réserve retirée compte toujours comme ouverte (ACHT1528)

- Où : `apps/installations/services.py:2767` (`services.py::reserves_ouvertes`). Elle ne filtre que
  `statut=OUVERTE`. Or le retrait ne change pas le statut (`views/commissioning.py::RetirerReserveView`,
  commentaire de `models_field.py:487`).
- Attendu : tâche ACHT1528, « avant signature elle ne compte plus dans les réserves ouvertes ni dans le PV à émettre »
  et « chaque lecture des réserves ouvertes écarte aussi les retirées ».
- Scénario : réserve bloquante saisie en double. Le bureau la retire (200). La remise au client reste refusée :
  « Réserve(s) bloquante(s) non levée(s) : Saisie en double. » Seule issue : la déclarer levée, ce qui est faux.
- Lecteurs touchés, tous sans exclusion :

| Lecteur | Effet |
|---|---|
| `services.py::raison_reserves_bloquantes` | remise au client refusée |
| `services.py::raison_refus_reception_definitive` (2921) | réception définitive refusée |
| `selectors.py::pv_recette_ci` (3096), lu par `apps/documents/builders.py::_pv_ci` | imprimée sur le PV d'un chantier industriel (document client) |
| `selectors.py::recette_ci_portail` | montrée au client sur son portail |
| `intervention_pdf.py::_reserves_payload` (202) | imprimée « Ouverte » sur le compte rendu d'intervention |
| `carte_chantier.py::_faits_de_la_page` (328) | comptée sur la carte de la liste |
| `serializers.py::get_reserves_ouvertes` (453), `views/intervention.py::dispatch_prefetches` (71) | comptée sur l'intervention |
| `services.py::reserves_contrat`, route `GET chantiers/{id}/reserves/` | servie `statut: ouverte`, sans clé de retrait |

- La dernière ligne compte pour l'écran : `ReceptionChantier.jsx:132` lit cette route et filtre `statut === 'ouverte'`
  (ligne 186). Il ne peut donc pas distinguer une réserve retirée.
- Preuve 1 : `grep -rn "retiree_le" apps core --include=*.py` hors migrations ne sort que `models_field.py`,
  `selectors_recette.py`, `views/commissioning.py` et un test.
- Preuve 2, SQL capturé de `reserves_ouvertes(chantier, bloquantes=True)` :
  `WHERE ((installation_id = 1 OR intervention.installation_id = 1) AND statut = OUVERTE AND bloquante)`.
  Aucune mention de `retiree_le`.
- Le constructeur l'avait écrit (`lot3/rapports/srv-fiche.md:16`, « À router, sinon ACHT1528 est incomplet »).
  Ce n'est pas fait dans la branche réunie.
- Test manquant : la tâche demandait « une réserve bloquante retirée n'empêche plus la remise ». Aucun test ne le
  vérifie. `test_acht1528_retrait_marque_jamais_efface` ne lit que la réponse, la liste et le journal.

### 2. SÉRIEUX : une réserve retirée peut encore être levée, modifiée, rouverte ou chiffrée (ACHT1528)

- Où : `services.py:2847` (`lever_reserve_chantier`, ne teste que `RESOLUE`) ; `views/intervention.py:1877`
  `modifier_reserve`, `:1905` `resoudre_reserve`, `:1930` `generer_devis_reserve` ;
  `receivers.py::_lever_reserves_on_ticket_resolu`.
- Attendu : une réserve « saisie par erreur » et retirée ne vit plus. La route photo le refuse déjà
  (« Réserve retirée : elle ne reçoit plus de photo. »), ses jumelles non.
- Scénario : réserve retirée, puis `POST chantiers/{id}/reserves/{rid}/lever/`. Réponse 200, statut « résolue »,
  date de levée et ligne au journal : le chantier dit qu'un défaut inexistant a été réparé. De même,
  `generer-devis-reserve` crée un devis de réparation pour elle.
- Preuve : lecture de ces fonctions et le même `grep` (aucune ne lit `retiree_le`). Non rejoué sur une base.

### 3. SÉRIEUX : « dépensé à ce jour » sert un total partiel quand la consommation validée a un article sans prix (ACHT1510)

- Où : `argent_chantier.py:50` (`_depense`) prend tel quel `cout_reel` de
  `services.py:1869::_consommation_material_cost`, qui compte 0 pour un produit sans prix d'achat et pour une ligne
  sans produit du catalogue (câble, vis : `ajouter-ligne-consommation`, `produit` facultatif).
- Attendu : contrat `chantier_argent.json`, « `null` […] quand un article sorti n'a pas de prix d'achat au catalogue
  (jamais un total partiel) ». La règle est appliquée au matériel sorti, pas à la consommation validée.
- Preuve, mêmes articles (2 à 1 000 DH, 1 sans prix) par les deux chemins :
  `conso -> (Decimal('2000'), 'consommation_validee')` et `matériel sorti -> (None, None)`.
- Effet : le Directeur lit « dépensé 2 000 DH » alors qu'un article n'est pas compté. Aucun autre profil ne le reçoit.
- Lecture du contrat à trancher si besoin : la phrase peut se lire comme limitée au second chemin. Le chiffre reste
  partiel et rien ne le dit.

## Vérifié et bon

- Coût d'achat : `voit_le_cout` exige le Directeur ET le droit de voir les prix d'achat. Sinon la clé `cout` est absente.
  `argent` refuse en 403 sans droit sur les montants de vente.
- Retrait et photo : société de `request.user`, portée d'écriture, réserve du chantier, sinon 404. Technicien refusé au
  retrait par `FicheReserveeAuBureau`. Marqué sous verrou, rien d'effacé, ligne au journal, second retrait refusé (409).
- Après signature : 409 pour tous, passe-outre du seul Directeur. PV signé par l'acte sans tracé sur le chantier : le
  Directeur n'est PAS bloqué, `builders.py::pv_signe_est_fige` rend `True` dans ce cas.
- Page publique : `suivi_client.py::_conseiller` ne rend ni nom de famille, ni courriel, ni identifiant du conseiller.
- `collegues_assignables` : comptes actifs de la société. Aucun rôle, droit ni courriel ajouté, hors `nom` à défaut de
  prénom et nom (D-CHL5-25).
- Réserves de la Réception : une seule requête avec jointures, et un test de nombre de requêtes constant.

## Non couvert

- Aucun test exécuté, aucune migration jouée, aucun rejeu à l'écran.
- Écran du retrait et de la photo : `installationsApi.js` n'a encore aucun appel à ces deux routes dans la branche
  réunie. Il relève du lot `reception`.
- À confirmer : civilité devant le nom d'un client entreprise (« M. » suivi d'une raison sociale).
- À confirmer : matériel sorti hors nomenclature du chantier. `_valeur_du_materiel_sorti` ne regarde que
  `lignes_prevu`, une telle sortie serait donc absente du total.

## OPTIONNEL (pas des défauts)

- `views/installation.py:194` : la recherche porte encore sur `technicien_responsable__username`. Rien n'est affiché.
- `entete_chantier.py::_date_atteinte` : « Signé » prend la date de création du chantier à défaut de mieux. Choix
  documenté et testé, mais la date sera celle de la saisie pour un chantier saisi après coup.
- `selectors.py::quantites_deja_sorties_chantier` relit les sorties article par article. Le nombre de requêtes de
  `argent` croît avec la nomenclature, pour le Directeur seul.
