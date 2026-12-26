# CRITIQUE 6 : code serveur ajouté au lot 5 Chantiers

Périmètre : `git diff 2e119acc5d origin/dev-l5-chantiers-lot5 -- backend/`, tête `a1adde22362f43de14ef23e8aac151bc1055fa08` (52 fichiers, 33 hors tests et exemples).
Méthode : lecture seule (`git show`, `git diff`, `git grep`). Aucun test lancé, aucun docker.

## Verdict : ne bloque pas la fusion

Bloquant : 0. Majeur : 0. Mineur : 2.

## Mineur 1. Une requête par chantier dans la liste et le calendrier des interventions, désormais aussi pour le bureau (angle 4)

- Où : `apps/installations/journee_terrain.py:196` (`masquer_contact_refuse`), appelé pour chaque intervention par `serializers_blocs.py:104` (`SansJetonsPublicsMixin.to_representation`). Querysets : `views/intervention.py:188` (liste, kanban) et `:2349` (`calendrier`, `pagination_class=None`).
- Scénario : un Directeur ouvre le calendrier. Il porte 60 chantiers distincts, chacun avec un `contact_site_telephone` et un `lead`. Résultat : 60 lectures de `crm_lead` en plus, une par chantier.
- Preuve lue :
  - Avant, `telephone_servi_au_terrain` sortait tout de suite pour un compte du bureau (`if user is not None and peut_modifier_la_fiche(user): return telephone`). L'ancienne docstring disait « une lecture par chantier, aucune pour un compte du bureau ».
  - Maintenant `peut_contacter(intervention.installation)` est appelé pour tous. `crm/portee_selectors.py:29` lit `getattr(instance, 'lead', None)`, puis `_chantier_oppose` lit `chantier.lead`.
  - `views/intervention.py:188` : `select_related('installation', 'installation__client', 'installation__devis', 'technicien', 'camionnette')`, sans `installation__lead`. Même absence à `:2349`. `ma_tournee` (`:2456`) l'a.
- La lecture des oppositions, elle, est bien partagée (`partager_oppositions` dans le contexte). Seul le `lead` manque.
- Pourquoi aucun test ne le voit : `tests_aud324_n1_dispatch.py` compte les requêtes du calendrier et de la liste, mais ses chantiers n'ont ni `lead` ni `contact_site_telephone` (grep sans résultat).
- Correction : ajouter `installation__lead` aux deux `select_related`, et un `lead` avec un numéro de site dans le jeu de ce test.
- Effet : lenteur seulement, aucune donnée fausse. Nombre de requêtes déduit de la lecture, pas mesuré.

## Mineur 2. Solde en brouillon : la fiche dit « à facturer », la prochaine action dit « à encaisser » (angle 3, jumeau non mis à jour)

- Où : `apps/installations/prochaine_action.py:257-261` et `carte_chantier.py:776-778`, jumeaux de la correction de `argent_chantier.py::argent_du_chantier` (commit `367f9931c1`).
- Scénario : chantier Réceptionné, acompte et tranche intermédiaire payés, facture de solde créée mais encore en BROUILLON.
  - `GET chantiers/<id>/argent/` rend `prochaine_echeance = {libelle: Solde, a_facturer: true}`, affiché « Prochaine échéance : Solde, à facturer » par `ArgentChantier.jsx`.
  - `prochaine_action` du même chantier rend « Solde à encaisser », alors qu'aucune facture n'est émise.
- Preuve lue :
  - `vente_facturation.py:822` (`prochaine_tranche_a_emettre`) garde `t['statut'] in ('a_faire', STATUT_BROUILLON)`.
  - `vente_facturation.py:658` : `a_venir` ne garde que `'a_faire'`. `prochaines_echeances` ne contient donc pas le solde en brouillon.
  - `synthese_chantiers.py` (`_tranches_de_la_vente`) prend toute facture non annulée, brouillon compris : `tranche_due_cle = 'solde'`.
  - `prochaine_action.py:258` cherche cette clé dans `faits['echeances']`, ne la trouve pas et retombe sur la phrase de la carte. Son commentaire dit « Déjà facturée mais pas payée ».
- La phrase « à encaisser » existait avant ce diff. Avant, la fiche ne disait rien de cette tranche ; la contradiction visible vient de la correction faite d'un seul côté.
- Effet : écran interne seulement. Aucun montant faux, rien chez le client.
- Correction : comparer `tranche_due_cle` aux tranches non émises, brouillon compris.

## Les neuf angles

1. **Fuite entre sociétés : rien trouvé.**
   - `outillage/selectors.py`, `outillage/services.py`, `services_emplacements.py`, `get_produit_scoped`, `ticket_scoped`, `bon_commande_de` et `facture_fournisseur_de` filtrent la société.
   - `get_devis_by_pk` n'est pas borné, mais `views/program.py::_cible_du_rattachement` vérifie la société ensuite (test présent).
   - Le conflit d'affectation ne donne plus le client d'un chantier hors portée (`borner_conflits`).
2. **Montant, coût, marge : rien trouvé.** `argent_du_chantier` ne pose `cout` que sous `voit_le_cout(user)`.
3. **Régression des appelants : mineur 2.** Appelants relevés par `git grep`, tous à jour :
   - `_plan_credit_ecart` : `facturation_vente.py:1010`, `revision.py:660`.
   - `factures_a_crediter` : `vente_facturation.py:715` et `:721`.
   - `disponibilite_par_ligne` : `assembly_pdf.py:32`, `services.py:4035`, `views/kitting.py:644`.
   - `emplacement_camionnette` : les 3 anciens appels de `_emplacement_van`.
   - `borner_conflits` : `views/intervention.py:2556`.
   - `prochaine_tranche_a_emettre` : `argent_chantier.py`.
   - `decrire_argent_rattache` : `facture_cycle.py:202`, `annulation_facture.py:467`.
   - `dater_depart` : `stock/services.py:1736`, `views/bon_commande_fournisseur.py:153`. Les trois autres passages vers ENVOYE (`stock/services.py:1415`, `:2032`, `:7841`) ne sont que des retours RECU vers ENVOYE d'un bon déjà parti.
   - SAV `noter`, refus d'une réponse type 400 devenu 409 : `TicketsPage.jsx::insererMacro` traite toute erreur par `frError`.
4. **N+1 : mineur 1.** Ailleurs, `emises` lit des relations déjà préchargées (`_PREFETCH_FACTURE` : avoirs et leurs lignes), et `prochaine_tranche_a_emettre` ne sert qu'une fiche.
5. **Transaction et verrou : rien trouvé.** Le plan de l'avoir garde son verrou et sa transaction. Un bon annulé ne peut plus être livré (`livrer_partiel` exige CONFIRME) et son annulation rend le stock.
6. **Client opposé : rien trouvé hors l'exception écrite.**
   - Masqués pour tous : en-tête, interventions, Ma journée, liens WhatsApp, PDF. Le rappel J-1 et l'avis de livraison sont refusés.
   - Exception écrite dans le code : `serializers.py:784-787` sert encore `contact_site_telephone` au bureau, dans la fiche ET la liste des chantiers, parce que c'est le champ qu'il saisit.
7. **Import entre apps : rien trouvé.** Aucun import de `models` ou `views` d'un autre métier dans le code de production ajouté. La nouvelle garde de `tests_carte_chantier.py` parcourt tout le module et refuse aussi `related_model`.
8. **Tests : rien trouvé.** Tout le diff de tests est lu. Les attentes changées suivent une règle nouvelle et écrite : équipes sorties, 409, « accepté », partiel ou manquant, +00:00. Deux trous : ceux des mineurs 1 et 2.
9. **Tests gelés, contre `origin/main` :**
   - `apps/installations/test_regime.py` : identique, aucun changement.
   - `test_gel_l5_chantiers.py` : +4/-1. Un commentaire de 3 lignes (« Recalé par l'orchestrateur le 26/12/2026 sur la décision D-CHL5-55 ») et UNE empreinte, `chantier_planifier_pose.json`, `ba6d9599…` devenue `cfe835d7…`. Empreinte recalculée sur la branche : `cfe835d727a2cadea1e46a7b562e2d9ff485672aaea6e57c31efa20585a33fe3`, conforme. L'exemple ne diffère de main que par sa ligne `pourquoi`.
   - Ce changement vient du commit `26d12012d4`, antérieur à `2e119acc5d`. Rien n'a bougé dans ces deux fichiers sur la plage relue.

## Non couvert

- Aucun test exécuté, aucune requête comptée : les deux mineurs sont prouvés par lecture.
- Le code d'avant `2e119acc5d` n'est pas rejugé. Le frontend n'est lu que là où il consomme une réponse changée.
- Le schéma OpenAPI du 409 de `noter` n'est pas vérifié.

## OPTIONNEL

- `ventes/domain/lignes.py:1163` : la docstring dit que les livraisons d'un bon annulé « restent en base comme histoire » ; supprimer la ligne de devis, désormais permis, les efface (`LigneLivraisonBC.ligne_devis` en CASCADE).
- `disponibilite_par_ligne` peut servir un « disponible » négatif (-54 dans le test) ; un plancher à 0 se lirait mieux.
- `sav/services.py::TransitionTicketRefusee` : la docstring parle encore de 400.
