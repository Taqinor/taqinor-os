# Critique adverse du serveur, lot 4 de L5 Chantiers

- Diff lu : `git diff origin/main...HEAD` (origin/main `aa975e1b81`, HEAD `e9ba103f3b`), restreint à `apps/{installations,reporting,stock,ventes,crm,sav,parametres,visites}` et `core` : 175 fichiers, +9208 / -1336.
- Méthode : lecture par fichier, greps ciblés, `lint-imports`, `flake8 --select=F`. **Aucun test n'a été lancé, aucune requête n'a été jouée** : les scénarios ci-dessous sont établis par lecture du code.
- Comptes : 0 BLOQUANT, 1 SÉRIEUX, 2 MINEURS, 6 remarques OPTIONNELLES.

## Défauts

| N° | Rang | Où | Scénario | Ce qui ne va pas |
|---|---|---|---|---|
| S1 | SÉRIEUX | `apps/installations/views/commissioning.py:475` `ModifierReserveView` (et `:459` `_refuser_reserve_close`) | Chantier « Installé » ou au-delà, PV de réception signé, réserve ouverte bloquante. Un Technicien affecté au chantier (ou un Responsable) envoie `POST chantiers/<pk>/reserves/<rid>/modifier/` `{"description": "Rayure légère", "bloquante": false}` | 200 : le texte et la gravité d'une réserve reprise par un PV signé changent, sans refus, sans avertissement et sans passe-outre du Directeur. |
| M1 | MINEUR | `apps/installations/planification_pose.py:144` `jours_a_ecrire`, `:392` `deplacer_jours` | Pose de 3 jours. Le bureau ouvre le planning, un collègue ajoute un 4e jour, le bureau déplace la pose : le corps ne porte que les 3 jours lus | 200 : 3 jours bougent, le 4e reste à l'ancienne date, et la fin de pose du chantier est écrite sur le dernier jour envoyé. |
| M2 | MINEUR | `apps/installations/services.py:2823` `creer_reserve_chantier` | Réception définitive prononcée. Le Directeur note une réserve bloquante, avec l'en-tête de passe-outre | 409 sans marque de passe-outre : le Directeur est bloqué par un gel d'état. La même réserve, notée non bloquante puis rendue bloquante par `modifier/`, passe. |

### S1, preuve

- `ModifierReserveView.permission_classes` = `[IsResponsableOrAdmin, DroitDeLaGrille('installation_gerer')]`. `TECHNICIEN_PERMISSIONS` (`apps/roles/permissions_registre.py:1250`) porte `installation_gerer`, et le test `test_rc7_3_memes_droits_que_la_creation` (`tests_argent_chantier.py`) range le Technicien parmi les rôles jugés comme à la création.
- `pv_reception_signe` n'apparaît que deux fois dans le fichier (l.420 et l.431), dans `RetirerReserveView`. Le corps de `ModifierReserveView.post` ne l'appelle pas, et n'appelle pas `garder_le_pv_signe`.
- Le jumeau déclaré par la tâche (ACHT1972 : « retirer une réserve (ACHT1528) est le patron du geste ») ajoute `FicheReserveeAuBureau`, puis réserve le geste au Directeur après signature, avec la phrase « la liste du chantier dira autre chose que le PV tant qu'il n'est pas refait signer ». La même divergence naît ici sans rien dire. Dans le même lot, décocher une pièce « Remis au client » après la signature est aussi réservé au Directeur (`RemiseClientView`, `remise_client.fige_par_le_pv`, commit `699701156d`).
- La fin d'ACHT1972 est « fini quand **le bureau** change le texte et la gravité ». Le rapport de lane `lot3/rapports/reception.md:5` demandait « refus si l'acte est signé ».
- Effet sur le document : `documents/builders.py::_reserves_ouvertes_pv` (nouveau dans ce lot) lit les réserves en direct tant que le PV signé n'est pas figé. Or le geste `signer-client` ne fige que le bon de livraison (`views/installation.py:1186`) ; pour cette signature, le PV est figé à son premier téléchargement (`documents/views.py:147`, puis `_servir_signe`). Une réserve modifiée entre la signature et ce premier téléchargement s'imprime donc avec son nouveau texte au-dessus de la signature du client.
- Ce qui limite : un PV déjà figé ne change pas ; l'ancien texte reste au journal du chantier ; une réserve peut déjà être levée avec les mêmes droits.
- Trou de même nature, antérieur au lot : `views/intervention.py:1867` `modifier_reserve` change la description d'une réserve de passage sans regarder si le PV est signé.
- Aucun test de `tests_argent_chantier.py` (`test_rc7_3_*`) ne couvre le cas « PV signé ».
- À trancher : la création est ouverte au Technicien, donc lui laisser la correction **avant** la signature peut être voulu (le test l'écrit). Le défaut certain est l'après-signature.

### M1, preuve

- `jours_a_ecrire` refuse un jour inconnu ou commencé, mais ne compare jamais les jours envoyés aux jours ouverts de la pose.
- ACHT1935 : « tous les jours d'une pose bougent ensemble, ou aucun ».
- L'écran envoie les jours qu'il a lus (`frontend/src/pages/installations/PlanificationPage.jsx:1243`, `ouvertes`). Il ne faut donc qu'une page ouverte avant l'ajout d'un jour.

### M2, preuve

- `creer_reserve_chantier` lève `ConflitEtat(...)` directement ; `ModifierReserveView` passe la même règle par `passe_outre.franchir`.
- Le refus de la création est antérieur au lot. Ce que le lot ajoute, c'est l'écart entre les deux portes.

## Vérifié et sain

Contrôles d'ensemble, sur les lignes ajoutées hors tests :

- Aucun `.delete(`, aucun `count()+1`, aucun `date.today`, aucune société lue dans `request.data`.
- `prix_achat` : seulement `stock/selectors_fournisseur.py`, pour filtrer et trier ; seuls des noms sont rendus.
- `lint-imports --no-cache` : 22 contrats tenus, 0 rompu.
- `flake8 --select=F` : aucun nom indéfini ; un seul import inutile, dans une migration de `parametres`.
- `crm` : aucun changement hors tests.

Par fichier (lecture) :

- **Portée et droits** : `selectors_portee`, `ecritures_ouvertes`, `droits_intervention`, `etapes_offertes`, `regles_etape`, `permissions`, `views/chantier_fiche`. Société et portée appliquées ; les lectures élargies ne valent que pour les méthodes sûres, l'écriture reste dans la portée stricte.
- **Montants** : `auteurs_textes`, `fil_chantier`, sérialiseurs du journal, `parametres/montants_reglages`. Le texte est servi, seul le montant est masqué ; les anciens textes recopiés au journal passent par le même masque.
- **Pages publiques** : `public_views`, `suivi_client`, `partage_rapport`, `photos_client`, `whatsapp_client`, `ventes/selectors_portail`. Jeton inconnu, expiré ou chantier annulé : même 404 ; limite de débit gardée ; devis signé et reçu lus par société, devis accepté seulement, paiements rejetés et remboursements exclus. Les prix du devis signé sur le lien suivent la décision du 25/12/2026.
- **Écritures** : `planification_pose` (transaction et verrous, hors M1), `RetirerReserveView`, `RemiseClientView`, `lever_reserve_chantier`, `views/installation.perform_update`, `suppression_chantier`, `demande_achat`, `confirmation_pose`.
- **Lectures croisées** : `achats/selectors` (deux lectures), `stock/selectors_fournisseur`, `sav/selectors`, `ventes/selectors*`, `visites`, `reporting/calendar` : mêmes filtres que le code qu'elles remplacent.
- **Autres** : `conflits_chantier`, `jours_reels`, `gps`, `serializers_gps`, `energy_report`, `livraison_pdf`, `selectors_sons`, `fichiers_reserves`, `stage_config`, `chantier_synthese`, `tasks` et météo, `events`, `garde_absence`.

## Non couvert

- Aucun test lancé ; le détail des assertions des tests n'a pas été jugé un par un.
- L'égalité chiffrée entre `approvisionnement_lot` (lecture en lot) et la lecture chantier par chantier n'a pas été exécutée : même formule à la lecture seulement.
- Le nombre de requêtes et la concurrence réelle (deux envois simultanés) n'ont pas été mesurés.
- `contract_samples` non comparés aux réponses réelles.
- Hors périmètre, non lus en entier : `documents`, `ged`, `achats` au-delà des deux lectures, `records`, `monitoring`, `portail`, `roles`, `taches`, `authentication`, `erp_agentique`, gabarits PDF, écrans.
- APOD10 partiel : déjà connu, non recompté.

## OPTIONNEL

1. `views/installation.py:749` `annuler` : la trace du passe-outre est écrite avant l'enregistrement, sans transaction commune (antérieur au lot).
2. `serializers_droits.py:37-46` : `peut_lever_reserve` et `peut_ajouter_reserve` jugent le rôle seul, sans la portée ; l'écran les croise avec `ecritures`, donc sans effet visible.
3. `garde_absence.py:122` `_geste` découpe la phrase sur « . Choisissez » : un changement de texte laisserait la consigne dans le journal.
4. `public_views.py:205` : un échec de rendu sur un jeton **valide** répond 404 « Document indisponible pour le moment. » ; un 503 serait plus juste. Rien n'est révélé pour un jeton invalide.
5. Rouvrir un chantier clos sans motif de réouverture reste un 409 non marqué : c'est un champ métier documenté.
6. `views/intervention.py:1867` `modifier_reserve` n'écrit rien au journal, contrairement à la nouvelle route du chantier (antérieur au lot).
