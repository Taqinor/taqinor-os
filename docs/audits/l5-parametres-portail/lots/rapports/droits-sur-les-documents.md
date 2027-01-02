# Qui peut quoi sur un fichier

Mesuré le 02/01/2027 en jouant les 13 rôles livrés et un client du portail sur une société d'essai.
Tests : `backend/django_core/apps/ged/tests/test_droits_des_documents.py`. Chaque test est une case
« geste × fiche » et joue tous les rôles, un sous-test par rôle.

## La règle

- **Un fichier suit sa fiche.** Qui ouvre la fiche voit ses fichiers ; qui ne l'ouvre pas ne les voit ni dans une
  liste, ni par leur numéro, ni par l'adresse du fichier : la réponse est « introuvable », comme pour un numéro qui
  n'existe pas.
- **Une fiche ouverte suffit.** Un document relié à deux fiches se voit dès que l'une s'ouvre ; l'autre n'est pas nommée.
- **Un document relié à rien** se voit de tous ceux qui lisent la bibliothèque.
- **Restent à chacun** ses propres dépôts dans la bibliothèque, son coffre, et le document qu'un droit d'accès ouvre à
  son nom ou à son rôle.
- Directeur et Administrateur ouvrent tout.

## Document de la bibliothèque

« oui » = possible ; « non » = refusé, le droit manque ; « introuvable » = le document n'est pas dit ; « — » = pas de cas
(le rôle n'a aucune fiche fermée, ou aucune fiche à lui).

Fiche **ouverte** / **fermée** / **aucune fiche** :

| Rôle | Lister, ouvrir, télécharger | Partager | Délier | Supprimer, restaurer |
|---|---|---|---|---|
| Directeur, Administrateur | oui / — / oui | oui / — / oui | oui / — | oui / — / oui |
| Responsable | oui / — / oui | oui / — / oui | oui / — | oui / — / oui |
| Commercial responsable | oui / introuvable / oui | oui / introuvable / oui | oui / introuvable | oui / introuvable / oui |
| Technicien responsable | oui / introuvable / oui | oui / introuvable / oui | oui / introuvable | oui / introuvable / oui |
| Admin Ventes | oui / introuvable / oui | oui / introuvable / oui | oui / introuvable | oui / introuvable / oui |
| Admin RH | — / introuvable / oui | — / introuvable / oui | — / introuvable | — / introuvable / oui |
| Commercial | oui / introuvable / oui | non | oui / introuvable | oui / introuvable / oui |
| Technicien | oui / introuvable / oui | non | oui / introuvable | oui / introuvable / oui |
| Viewer | oui / introuvable / oui | non | non | non |
| Magasinier, Utilisateur, Commercial terrain | non (pas de droit sur la bibliothèque) | non | non | non |

| Geste | Fiche ouverte | Fiche fermée | Aucune fiche |
|---|---|---|---|
| Lister | `test_lister_fiche_ouverte` | `test_lister_fiche_fermee` | `test_lister_sans_fiche` |
| Ouvrir | `test_ouvrir_fiche_ouverte` | `test_ouvrir_fiche_fermee` | `test_ouvrir_sans_fiche` |
| Télécharger | `test_telecharger_fiche_ouverte` | `test_telecharger_fiche_fermee` | `test_telecharger_sans_fiche` |
| Partager | `test_partager_fiche_ouverte` | `test_partager_fiche_fermee` | `test_partager_sans_fiche` |
| Délier | `test_delier_fiche_ouverte` | `test_delier_fiche_fermee` | sans objet |
| Supprimer | `test_supprimer_fiche_ouverte` | `test_supprimer_fiche_fermee` | `test_supprimer_sans_fiche` |
| Restaurer | `test_restaurer_fiche_ouverte` | `test_restaurer_fiche_fermee` | `test_restaurer_sans_fiche` |

Classe `DocumentsDeLaBibliothequeTests`. En plus : `test_aucune_autre_adresse_n_ouvre_un_document_ferme` (version,
vignette, historique, recherche, « déjà là », favori), `test_une_seule_fiche_ouverte_suffit_et_l_autre_reste_tue`,
`test_on_ne_relie_pas_a_une_fiche_fermee`, `test_reste_a_soi_ce_qu_on_a_depose_ou_recu`.

## Pièce jointe d'une fiche

Une pièce jointe tient toujours à une fiche : la colonne « aucune fiche » n'existe pas.

| Rôle | Lister, ouvrir, télécharger (ouverte / fermée) | Supprimer la pièce d'un collègue | Supprimer ou restaurer la sienne | Restaurer celle d'un collègue |
|---|---|---|---|---|
| Directeur, Administrateur | oui / — | oui | oui | oui |
| Tous les autres rôles | oui / introuvable | non | oui sur un lead, un client ou un chantier | non |

| Geste | Fiche ouverte | Fiche fermée |
|---|---|---|
| Lister | `test_lister_fiche_ouverte` | `test_lister_fiche_fermee` |
| Ouvrir | `test_ouvrir_fiche_ouverte` | `test_ouvrir_fiche_fermee` |
| Télécharger | `test_telecharger_fiche_ouverte` | `test_telecharger_fiche_fermee` |
| Supprimer | `test_supprimer_la_piece_d_un_collegue_fiche_ouverte`, `test_supprimer_puis_restaurer_sa_propre_piece` | `test_supprimer_fiche_fermee` |
| Restaurer | `test_restaurer_la_piece_d_un_collegue_fiche_ouverte`, `test_supprimer_puis_restaurer_sa_propre_piece` | `test_restaurer_fiche_fermee` |
| Partager | `test_partager_une_piece_jointe_passe_par_la_bibliotheque` | même test |
| Délier | sans objet : une pièce jointe se supprime, elle ne se délie pas | sans objet |

Classe `PiecesJointesDesFichesTests`. En plus : `test_ni_vignette_ni_compteur_ni_phase_d_une_fiche_fermee`.

## Client du portail

| Geste | Document partagé avec lui | Document d'un autre client, ou relié à son devis sans lui être partagé |
|---|---|---|
| Lister, ouvrir, télécharger | oui | introuvable |
| Partager, délier, supprimer, restaurer | non | non |

Classe `ClientDuPortailTests` : `test_portail_liste_ouvre_et_telecharge_ce_qu_on_lui_partage`,
`test_portail_ne_partage_ne_supprime_ni_ne_restaure`, `test_portail_aucune_adresse_de_l_erp` (quinze adresses de
l'ERP, toutes refusées).

## Ce qui était faux, et réparé

1. **Pièces jointes, notes et activités** : seuls les leads suivaient la portée de chacun. Le devis, la facture, le bon de
   commande, le client, le chantier, le ticket, la demande d'achat, le dossier réglementaire ou le calepinage d'un
   collègue rendait ses pièces à tout rôle de la même société qui lit ce module.
2. **Bibliothèque** : la fiche reliée n'était pas regardée. Un document relié au seul devis d'un collègue se listait,
   s'ouvrait et se téléchargeait.
3. **Liens** : la liste des fiches reliées nommait celles que la personne n'ouvre pas, et on pouvait relier un document à
   une telle fiche.
4. **Corbeille** : le refus disait qu'un document caché existait (« 409 » au lieu d'« introuvable »).

La règle est écrite une fois, dans `apps/records/portee_fiches.py`, et lit la portée que chaque module applique à son
propre écran.
