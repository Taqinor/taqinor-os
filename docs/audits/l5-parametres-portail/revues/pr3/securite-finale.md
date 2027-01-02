# Critique finale de sécurité — PR 1832 (depuis f519252756)

Arbre lu : `l5-pp/pr3-lots`, tête 90cbbb4ba3, `git status` propre. Portée : `git diff f519252756..HEAD -- backend/`
(droits, visibilité, société, jetons, routes publiques, migrations). Lecture seule : ni test ni Docker lancés.
Chemins relatifs à `backend/django_core/`.

## Verdict : fusion possible

Aucun constat BLOQUANT. Aucun constat À CORRIGER APRÈS. Quatre remarques OPTIONNELLES.

## Points demandés

| # | Point | Verdict | Preuve |
|---|---|---|---|
| 1 | Sept `@action` avec `IsAnyRole` (68a45c7ef1) | ok | `apps/notifications/views.py` l. 305, 317, 348, 358, 368, 377, 458 : même garde que la classe (l. 219, 421), déjà posée à f519252756 et sur `origin/main`. Aucun élargissement. `get_queryset` l. 225-228 : société puis `recipient=request.user` ; les gestes de détail passent par `get_object()`. `authentication/permissions.py::IsAnyRole` l. 227-241 exige `portee == 'interne'` : client, fournisseur et partenaire reçoivent 403. |
| 2 | « Mes appareils » (4cfadd47e5) | ok | `authentication/appareils.py::MesAppareilsView` : `IsAuthenticatedInterne`, liste héritée de `SessionListView` (`authentication/views.py` l. 2056, `user=user`). `SessionRevokeView` l. 2075 : `pk=pk, user=user, revoked=False` ; l'identifiant d'un autre compte donne le 404 d'un identifiant inconnu. Ni jeton ni `jti` servis. |
| 3 | `chantier_lien_demande` (aaf17c5319, 0091) | ok | Une seule personne prévenue, `tache.assigned_to` (`apps/installations/demande_lien.py::confier_tache`, `prevenir`). Titre = phrase fixe + référence du chantier ; ni nom du client ni jeton. Droit `installation_voir` : `apps/notifications/module_gating.py` l. 56, `droits.py::peut_voir`, appelé par `services.py::notify` l. 703-704. Route publique `apps/installations/public_views.py` l. 285-297 : 5 par minute et par (IP, jeton) (l. 276), aucun champ lu, même « Demande envoyée. » jeton connu ou non. 0091 : `choices` seulement. |
| 4 | Balayage et `HeuresNotification` (f9159814d1, a4e06cfd73) | ok | `apps/notifications/envois.py` l. 96-99 : sociétés actives, destinataire actif et interne. `heures.py::regler` l. 69-80 : société venue de `views_reglages.py` l. 44 (`request.user.company`), jamais du corps. 0088 : table neuve et colonne nulle ; absente de `origin/main`, donc modifiable. |
| 5a | c9b5024614, 9c20a7646d, 0dbd7ffb6f, 8fb7312099, e824bd4830, 88de7cac59 | ok | Refus 400 devenus 409, ou schéma seul. Seul refus devenu acceptation : une liste `reglages` vide, qui n'écrit rien et rend les réglages de l'appelant (`apps/notifications/reglages.py::regler` l. 85). |
| 5b | `ged/pieces` (88de7cac59, 9a7720b0ab) | ok | `apps/ged/vues_pieces.py` l. 26 : `resolve_target(model, id, request.user.company, user=request.user)` AVANT la liste ; autre société = 404 (`apps/records/serializers.py::resolve_target` l. 85-109). Puis `pieces_fiche.py::pieces_lisibles` l. 64-71 (société, portée des leads, droit du module) et `documents_visible_to_user`. La `reference` ajoutée (l. 37) est celle de la fiche déjà ouverte. |
| 6 | Mot de passe oublié (e720780642) | ok | Le commit n'ajoute qu'une ligne au registre des envois, un exemple et un test. `lien_mot_de_passe.py`, `views_mot_de_passe_oublie.py`, `throttles.py`, `tasks.py` et la migration 0037 sont IDENTIQUES à `origin/main` (`git diff --quiet`). Dans ce flux, la réponse est la même que le compte existe ou non, et le lien part à l'adresse du compte. Un client peut donc taper l'identifiant d'un employé, comme tout anonyme, sans rien apprendre ni recevoir. |
| 7 | Migrations | ok | 13 fichiers, tous `A` face à `origin/main` (notifications 0080 à 0091, records 0015) ; aucun fichier de `main` modifié, aucune migration nouvelle sur `main` depuis la base commune. Colonnes obligatoires avec défaut EN BASE : 0081 l. 16, 0082 l. 30 et 35, 0085 l. 19, 0086 l. 16, 0090 l. 16, records 0015 l. 48 (`SET DEFAULT false`). Les autres sont nulles. Ni `RemoveField` ni `RunPython`. S1 de la critique précédente est corrigé. |

## Changements de droits hors liste, relus aussi

| Changement | Verdict | Preuve |
|---|---|---|
| DT-40 : ajouter une pièce passe de « responsable ou droit d'écriture » à « qui voit la fiche » | ok, ÉLARGISSEMENT VOULU | `apps/records/views.py::AttachmentViewSet.get_permissions` et `create` : `IsAnyRole` + `resolve_target` en lecture. Un compte en lecture seule peut donc déposer un fichier sur un devis ou une facture de SA société. C'est l'énoncé de DT-40 (rapport `l5-pp-documents-l6-l16.md` l. 30). Portail toujours refusé ; société posée par le serveur. |
| DT-29 : retirer et remettre sa propre pièce | ok | `apps/records/corbeille_pieces.py::peut_retirer` l. 33-41 : administrateur, ou auteur sur lead, client et chantier, où le retrait s'annule. `restaurer` l. 93-97 : même société, même règle. Pièce d'un document signé : toujours refusée (`installations/pieces_retirees.py::retirer`). |
| DT-40 : partage public et lien de dépôt | ok, resserré | `apps/ged/garde_ecriture.py::gardes_d_un_lien_client` l. 42-48. |
| Aperçu et essai d'un e-mail client | ok | Droit `parametres_modifier` (`apps/parametres/views_email.py` l. 122-130), 20 essais par heure, destinataire = adresse du compte, jamais le corps. |
| `parametres/envois-clients/` | ok | `IsAdminOrResponsableTier`, lecture seule, société de l'appelant. |
| Tâches : société de la LIGNE et rôle du compte dans cette société | ok, resserré | `apps/taches/auth_jeton.py::_poser_societe`, `balayage.py`, `services/erp.py::_verdict_isole` : un compte qui n'opère plus dans la société est sauté ; rien n'est enregistré sur le compte. |
| Portail : « Payer » sans paiement en ligne | ok | `apps/portail/views_client.py::payer` l. 759 et suivantes : les refus (annulée, payée, montant nul) restent avant la réponse ; plus aucune ligne créée. |
| Portail : total de chaque option d'un devis | ok | `apps/ventes/selectors_portail.py::_options_portail` lit `option_totaux`, la source du PDF. Ni prix d'achat ni marge. |
| Invitation au portail | ok, resserré | `apps/portail/public_views.py` l. 196 : ne sert plus que `marque` et `langue`. |
| Page de suivi : date dépassée, dossier réseau | ok | `alerte_pose_depassee.py::raison_au_client` ne dit jamais le motif d'absence ; `dossier_reseau.py::dossier_du_client` ne sert pas la référence. |
| Nom du client dans la liste des documents | ok | `apps/ged/recherche_pieces.py::ClientDesDocumentsMixin` : seulement si la fiche est visible de l'appelant. |
| S2, S3, S4 de la critique précédente | corrigés | `SessionListView` (toutes les sociétés du compte) ; `ged/pieces_comptables.py::garder_les_reperes` ; `trash/services.py::caviarder_pieces_anonymisees`, appelé pour le lead et pour le client. |
| Frontières entre modules | ok | `importlinter` sans cache : 23 contrats tenus, 0 rompu. |

## OPTIONNEL

1. `apps/notifications/services.py::_livrer_differee` (l. 805-850) relit le module et les préférences au réveil, pas `peut_voir`. Un droit retiré entre le soir et le matin laisse partir la notification déjà préparée. La fiche, elle, reste fermée.
2. `notify` juge `peut_voir` avec le rôle du compte dans sa société d'ATTACHE, pas dans la société de la notification. Pour un compte à deux sociétés avec deux rôles différents, le tri peut se tromper. `main` n'a aucun tri de ce genre : ce n'est pas un recul.
3. `POST notifications/essai/` (`views_reglages.py::essai`, l. 75) n'a pas de débit propre, contrairement à l'essai des e-mails clients. Il n'écrit qu'à soi-même.
4. `apps/notifications/rappels.py::_monter` (l. 75-83) marque la ligne « montée » même si le supérieur n'a pas le droit de la voir : personne n'est alors prévenu.

## Non couvert

- Aucun test, aucune requête HTTP, aucune migration exécutés : verdicts tirés du code et des diffs.
- Le frontend, `apps/web` et le contenu propre de `origin/main` amené par les fusions.
- La fusion réelle avec `origin/main` (3ce938e915) : seule l'absence de conflit de migrations est vérifiée.
- Un superutilisateur sans société sur `ged/pieces` : lecture des documents non suivie jusqu'au bout.
