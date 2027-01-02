# PR 1836 : critique de sécurité finale (f34098ee3e..113f8e622c)

Lecture seule, branche `l5-pp/pr4-lots`, arbre propre. Périmètre : `git diff f34098ee3e..HEAD -- backend/ frontend/src` (125 fichiers backend, 100 frontend). Tout est établi par lecture du code, sauf `au_format`, exécuté. Aucun test de la suite lancé, aucun serveur interrogé.

## Verdict

**fusion possible.** Aucun BLOQUANT. Les changements de droits de la tranche vont presque tous dans le sens d'un resserrement.

## BLOQUANT

Aucun.

## À CORRIGER APRÈS

### D1. Un compte dont l'accès est terminé reçoit encore les e-mails et les push
`acces_jusquau` est nouveau dans cette PR (commit bca2a14624). La connexion, le flux d'agenda et les rappels de Tâches le respectent (`authentication/selectors.py:81::peut_se_connecter`, `apps/taches/balayage.py:119,199`). `apps/notifications` ne le lit nulle part : `grep acces_termine|acces_jusquau|peut_se_connecter` n'y rend aucune ligne, seul `is_active` est testé (`services.py:780`, `services.py:919`, `envois.py:210`, `regroupement.py:237`, `destinataires.py:103`, `sweeps.py:84`).

- État : Yassine, responsable d'un chantier, a un accès terminé hier ; son compte reste `is_active=True`.
- Effet 1 : les notifications à son nom partent encore par e-mail et push, avec nom du client et dossier, et la reprise (`envois.py::relayer`) les retente.
- Effet 2 : `sweeps.py:79::_notify_user_or_managers` le juge valide, donc les responsables ne sont pas prévenus à sa place. La fin de garantie n'est vue par personne.
- Correction : remplacer ces tests d'`is_active` par `peut_se_connecter` (et exclure `acces_jusquau` passé dans les querysets).

### D2. `au_format` change des numéros et des mots qui ne sont pas des dates de la maison
`apps/notifications/gabarit.py:64::au_format`. Le vrai module a été exécuté (`traitees` et `types_evenements` remplacés par des bouchons ; les regex et `core/formats_fr.py` sont les vrais).

| Entrée | Sortie | Gravité |
|---|---|---|
| `(n° série : 2024-05-17)` | `(n° série : 17/05/2024)` | numéro faux |
| `N° de série 1234-56-78` | `N° de série 78/56/1234` | numéro faux |
| `Référence 2026-99-99` | `Référence 99/99/2026` | aucune validité de date exigée |
| `Référence client 2026-01-05` | `Référence client 05/01/2026` | référence fausse |
| `Motif : lot 2026-03-15 défectueux, 250.00 DH rendus` | `Motif : lot 15/03/2026 défectueux, 250 DH rendus` | mots d'une personne, numéro de lot changé |
| `a écrit "payé 250.00 DH le 2026-01-05"` | `a écrit "payé 250 DH le 05/01/2026"` | citation entre guillemets droits retouchée |
| `https://x.ma/?q=12.5%25` | `https://x.ma/?q=12,5%25` | lien cassé |
| `Solde 1250.505 DH` | `Solde 1 250,51 DH` | arrondi à la 3e décimale |
| `« dit « 2026-01-05 » encore 2026-01-05 »` | la 2e date est retouchée | citation imbriquée |

Intacts : `FAC-2026-12-31`, `DEV-202601-0012`, `0522-12-34-56`, `…/f/2026-01-05`, `?d=2026-01-05`, `-250.50 DH`, `1,250.50 DH`, tout ce qui est entre « ». `1 250.50 DH` donne bien `1 250,50 DH`. Aucun montant à deux décimales ne change de valeur. Le lien de la notification et son champ `objet` ne passent pas par la fonction.

Deux émetteurs réels laissent passer un texte libre sans guillemets : le numéro de série de l'alerte de garantie (`sweeps.py:132`) et le motif d'un rappel produit (`apps/stock/services_wms.py:1674`, un numéro de lot à retirer du terrain). Il faut un numéro de la forme 4-2-2 chiffres : rare, d'où le classement. Correction : n'accepter qu'une vraie date (mois 1 à 12, jour 1 à 31), et entourer ces deux valeurs de « ».

## Ce qui a été vérifié et tient

| Point | Constat |
|---|---|
| Compte externe placé dans l'équipe | `authentication/serializers.py:481,564,628` refuse rôle, fonction et supérieur ; `apps/roles/serializers_organisation.py:22::_de_l_equipe` refuse responsable, chef et membre ; revue d'accès et retrait de rôle refusent aussi |
| Contournement par une autre route | SCIM et l'accès de secours posent un `role` sans ce refus, mais SCIM le fait à la création d'un compte interne, et `est_externe` (`authentication/models.py:435`) coupe `is_admin_role`, `menu_tier` et les droits quel que soit le rôle. Aucun code produit ne crée d'`AppartenanceSociete` |
| Cloisonnement des refus | les comptes sont lus dans la société de l'appelant |
| Dernier Directeur | aucun changement dans la tranche ; C1 et C2 de `securite-2.md` restent ouverts |
| « PT-52 » | ce n'est pas un commit : `git log --grep=PT-52` est vide. C'est une ligne de relevé (`lots/rapports/l5-pp-portail-lot1.md:155`) sur deux pages à jeton déjà existantes, le suivi et le dossier : elles s'ouvrent pour qui détient le lien. Aucune route `AllowAny` n'est ajoutée par la tranche |
| Nouvelles routes du portail | `views_lien_dossier.py::CouperLienSuiviView.post` et `VirementsAnnoncesView` : palier responsable, `ventes_voir`, société de l'appelant, clients visibles de l'appelant ; 409 si le chantier est annulé ou le client opposé. Lecture seule pour les virements |
| « Ouvrir un accès » | la confirmation précède désormais toute écriture ; un seul compte par client (changement d'écran seulement) |
| GED et pièces jointes | `records/portee_fiches.py` borne les fiches lisibles ; les appels de `resolve_target` des vues `records` et `ged` passent tous `user` ; l'appel sans `user` de `taches/services/erp.py:194` revérifie la portée par `libelle_de_cible` |
| Lien à date vidée | `garde_ecriture.py::FinDeLienMixin` remet 30 jours sur partage et dépôt ; `DepotPublicViewSet` ne redéfinit pas `perform_update` |
| HEIC et gros fichiers | format reconnu aux octets ; aucune commande ni chemin bâti sur le nom ; conversion faite dans le navigateur |
| Demandes de signature | aucun code produit changé, des tests seulement |
| Destinataires | `droits.py:40::compte_dans` juge la personne sur son rôle dans la société de la notification ; la copie n'est jamais enregistrée |
| Import de réglages | `views_config.py:808` : rôle administrateur et `parametres_modifier`, société de l'appelant, même sérialiseur que l'écran, octroi de droits refusé au-delà des siens, tout ou rien |
| Export de réglages | RIB, banque, identité et licence exclus ; montants retirés selon les droits ; secret et jeton des webhooks absents (les règles seules sortent) |
| Journal des réglages | les liens publics et champs de jeton sont masqués (`models_audit.py:48`) ; le seuil d'approbation est réservé ; aucune action d'automatisation ne porte de secret |
| Jours fériés et modèles WhatsApp | le `perform_create` retiré est remplacé par `core/mixins.py::TenantMixin`, qui force la société |
| Rappels de Tâches | verrou pris dans la transaction ; `geste=None` géré par les appelants ; un rappel se lit toujours par `rappels_de(acteur)` |
| Migration | une seule, `notifications/0094_libelles_types.py` : `choices` seulement, longueur 40 inchangée, aucune écriture en base. Sans risque sur table remplie ni pendant le déploiement |
| Tests | une quinzaine d'assertions retirées relevées dans le diff ; d'après leur texte elles suivent des libellés ou des droits resserrés. Leur remplacement n'a pas été relu un par un |

## OPTIONNEL

- `validate_role` accepte pour un compte externe un rôle nommé comme un rôle de portail même si ses droits n'en sont pas. Sans effet : `est_externe` coupe tout droit de bureau.
- `a_remettre` peut créer un lien neuf sans note au fil du chantier, alors que la coupure en écrit une.
- « 1 000 facture(s) » s'accorde au singulier (`_COMPTE` lit « 000 »).

## Non couvert

- Aucune exécution des gardes : pas de requête réelle, pas de test lancé. Les constats de droits et D1 sont par lecture.
- Frontend : portail, Équipe, cloche, envois de fichiers et réglages lus en grande partie ; les feuilles de style, l'agenda de Tâches, les écrans GED avancés et les tests n'ont pas été relus.
- Concurrence réelle du relais d'envois et du verrou des rappels.
- Tout ce qui est antérieur à f34098ee3e (voir `securite.md` et `securite-2.md`).
