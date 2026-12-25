# Critique lot 3 : droits et montants (serveur ET écrans)

Vérificateur neuf, lecture seule. Diff lu : `git diff origin/main...HEAD` sur `apps/installations`, `apps/documents`,
`apps/crm`, `frontend/src`. Aucun test lancé, aucun docker : tout vient de la lecture du code.
Chemins relatifs à `backend/django_core/apps/installations/` sauf mention contraire.

## Verdict

Aucun montant ne sort sans garde. Aucun prix d'achat ni marge dans une réponse d'équipe ou publique.
Aucun « bouton caché sans refus serveur ». Bloquants : 0. Sérieux : 2. Mineurs : 3. À trancher par Reda : 2.

## 1. Clé de montant → garde → profils

Dir = Directeur, Resp = Responsable, Tech = Technicien, Com = Commercial, ADV = Admin Ventes.

| Clé | Lot 3 | Garde | Reçue par |
|---|---|---|---|
| `argent.vendu_ttc / encaisse_ttc / reste_ttc` (`argent_chantier.py:68-70`) | existante | `views/chantier_fiche.py:51` `voit_montants_vente` (`ventes_voir` ET `prix_vente_voir`), sinon 403 ; Com arrêté avant par `LectureDeLEtatSeulement` (`views/installation.py:327`) | Dir, Resp, ADV |
| `argent.prochaine_echeance.montant_ttc` (l.75) | existante | même garde | Dir, Resp, ADV |
| `argent.prochaine_echeance.pourcentage` (l.73) | NOUVELLE | même garde | Dir, Resp, ADV |
| `argent.cout.prevu` (l.83) | existante | en plus `voit_le_cout` (l.78) : Directeur ET `prix_achat_voir` | Dir |
| `argent.cout.depense`, `cout.source` (l.84-85), valorisés au prix d'achat | MODIFIÉES | `voit_le_cout` | Dir |
| `synthese.par_etape[].a_encaisser_ttc` (`synthese_chantiers.py:186`) | existante | `voit_montants_vente` (l.163), sinon `null` | Dir, Resp, ADV |
| `synthese.a_encaisser.{montant_ttc, nb_etapes}` (l.198-201) | existante | bloc : `ventes_voir` ; montant : `voit_montants_vente` | Dir, Resp, ADV |
| `prochaine_action`, point acompte `paye_ttc` (`prochaine_action.py:94`) | inchangée | `montants` (l.64) | Dir, Resp, ADV |
| entrées « paiement » du fil (`fil_chantier.py:175`) | existante | `voit_montants_vente` | Dir, Resp, ADV |
| `carte_chantier.etape_utile` : « Acompte attendu », « Solde à encaisser » | NOUVEAUX libellés | aucune, mais aucun chiffre | tous les lecteurs de la liste, sauf Com (`serializers_etat.py` ne sert pas `etat_carte`) |
| `materiel_chantiers` | modifiée | `voit_l_approvisionnement` (l.228) ; sinon `{date, a_charger}` seulement | Tech : « à charger » seul (D-CHL5-10 tenue) |
| notification « tranche à facturer » (`services.py::notifier_jalon_a_facturer`) | déclenchée plus tôt | aucun montant dans le texte | destinataires réglés |
| `chantiers/{id}/cout/` (`views/installation.py:1651`, FG71) | inchangée | `IsAdminRole` | Dir |
| actes (`apps/documents/views_contrats.py`) | modifiés | `MontantsVisibles` ; contrat et quitus : 403 pour Tech ; BL et PV : `sans_montant=True` | Dir, Resp ; Tech sans montant (D-CHL5-18, D-CHL5-22) |
| page publique (`suivi_client.py`, `public_views.py`) | modifiée | liste blanche de clés | aucun montant, aucun produit |
| `journee_terrain`, `entete_chantier`, `planning_semaine`, `crm` | modifiés | sans objet | aucun montant |

Écrans : `ReceptionChantier.jsx` ne demande `argent` que si `usePeutLireVentes()` ; `ArgentChantier.jsx` et `KanbanView.jsx`
ne montrent que la valeur servie ; la « Synthèse coût / marge » de `PlanificationPage.jsx` est réservée à l'admin, serveur compris.

Bordereau de remise (D-CHL5-26) : rien dans le diff du lot n'y touche. `git grep -i bordereau` sur `apps/installations`,
`apps/documents` et les écrans Chantiers ne rend rien ; il vit dans `apps/facturation/views/remise_encaissement.py`
et sa pièce GED est nommée dans la garde de `apps/ged/selectors.py:87`. Statu quo.

## 2. Gestes nouveaux

| Geste | Offert à | Le serveur refuse les autres ? |
|---|---|---|
| Retirer une réserve | PERSONNE (constat 1) | oui : `views/commissioning.py:412` IsResponsableOrAdmin + `installation_gerer` + `FicheReserveeAuBureau` ; PV signé : passe-outre du Directeur |
| Saisir / retirer une indisponibilité | `peut_saisir_indisponibilite` servi, jamais au téléphone | oui : `views/equipe.py:63-80`, Tech 403 |
| Cocher la date confirmée | `peut_confirmer` servi | oui : `views/confirmation_pose.py:49-57`, Tech 403 |
| Relire les photos | `peut_relire` servi | oui : `views/photos_client.py:117-119`, Tech 403 |
| Choisir les photos | technicien de l'intervention ou bureau | oui : `_peut_choisir` (D-CHL5-4) |
| Prévenir le client | seulement avec `peut_relire` | aucun envoi automatique ; `lien_client` (déjà présent) reste ouvert au Tech |
| Sauter des étapes | `useEstDirecteur()` | oui : `regles_etape.py`, 409 pour les autres, 403 pour Tech |
| Donner des nouvelles | palier responsable + `installation_gerer` | `views/assistant.py:176-179` IsResponsableOrAdmin + `installation_gerer` : le Tech reçoit encore le lien `wa.me` par l'API. Lecture d'un lien, rien n'est écrit ni envoyé (optionnel) |

## 3. Technicien : routes d'écriture nouvelles

| Route | Réponse | « Il coche et relève » |
|---|---|---|
| `POST chantiers/{id}/reserves/{rid}/photo/` | acceptée | oui, case de terrain |
| `POST interventions/{id}/photos-client/` | acceptée si c'est son intervention | oui, D-CHL5-4 |
| `POST chantiers/{id}/reserves/{rid}/retirer/` | 403 | |
| `POST chantiers/{id}/confirmation-date-pose/` | 403 | |
| `POST chantiers/{id}/photos-client/{pid}/relire/` | 403 | |
| `POST equipes/{id}/indisponibilites/` et `.../retirer/` | 403 | |
| `PATCH chantiers/{id}` (statut, saut d'étapes) | 403 | |

### Ce que le rejeu a vu (« Validée », « Émettre », « Annuler l'intervention »)

- **Statut jusqu'à « Validée »** : le serveur ACCEPTE. `PATCH interventions/{id} {statut:'validee'}` = `partial_update`, garde
  `IsResponsableOrAdmin` + `intervention_gerer` (`views/intervention.py:378`), que le Technicien porte.
  `services.py::changer_statut_intervention` ne teste aucun rôle ; il rend 409 si l'état de terrain manque (« tout est chargé »,
  photos, champs obligatoires, sécurité), 200 sinon.
- **Annuler l'intervention** : le serveur ACCEPTE (`views/intervention.py:347, 378, 580`) : 400 sans motif, 409 si terminée,
  validée ou déjà annulée, 200 sinon. L'écran l'offre sans test de droit (`frontend/src/pages/installations/InstallationDetail.jsx:1870`).
- **Émettre** : accepté pour BL et PV, sans montant ; 403 pour contrat et quitus ; PV refusé avant « Installé ». Conforme à D-CHL5-22,
  confirmée par Reda le 23/12. La phrase du brief « il ne modifie ni n'émet » contredit cette décision ; la décision prime.
- Tout cela existait AVANT le lot : le diff de `views/intervention.py` ne touche que des noms de personnes, et
  `annulation_intervention.py` est inchangé.

## 4. Constats de correction

### 1. SÉRIEUX : le geste « Retirer une réserve » n'existe sur aucun écran (ACHT1528)
- Code : la route est servie (`urls.py:179`) et `peut_retirer_reserve` aussi (`views/chantier_fiche.py:115-120`).
  `git grep "peut_retirer_reserve\|retirerReserve\|peut_retirer" -- frontend/src` ne rend rien hors tests, et aucun appel
  `reserves/.../retirer/` n'existe dans `frontend/src/api/installationsApi.js`.
- Attendu : la tâche nomme `ReceptionChantier.jsx` et `installationsApi.js` ; `DECISIONS-2312.md:37` dit « écran : reception ».
  Le rapport `rapports/reception.md:19` dit « attend le contrat » ; le contrat est arrivé, l'écran n'a pas été repris.
- Scénario : un Responsable saisit par erreur une réserve bloquante, ouvre « Réception avec le client » : aucun geste pour la retirer.

### 2. SÉRIEUX : retirer une indisponibilité l'efface de la base, sans trace (ACHT1900)
- Code : `views/equipe.py:229-233`, `lignes.delete()` puis 204. Ni qui, ni quand, ni journal. Le filtre prend aussi les absences
  PERSONNELLES (FG302) des membres : `planning_semaine.py:115-121` les sert dans les mêmes lignes, avec leurs `ids`.
- Attendu : règle de la maison du brief, « rien n'est supprimé en base (retrait marqué) », suivie pour la réserve du même lot.
- Scénario : le congé d'un poseur, saisi à titre personnel du 21 au 28, paraît sur le Planning de son équipe ; le Responsable clique
  « Retirer » ; le congé disparaît définitivement et le poseur redevient planifiable, sans que personne ne sache qui l'a ôté.

### 3. MINEUR : la page publique sert encore le nom de famille du technicien (ACHT1519)
- Code : `public_views.py:121` pose `technicien_nom = nom_public(...)`, et `suivi_client.py::nom_public` rend prénom ET nom.
- Attendu : brief, « aucun nom de famille d'un employé hors décision » ; le reste de la page ne donne que le prénom.
- Portée : visible dans la réponse JSON du lien public ; l'écran ne l'affiche que dans la vue de repli
  (`InterventionSuiviPublicPage.jsx:132`), quand `suivi_client` n'est pas servi.
- Scénario : technicien « Hamza Idrissi » → `GET` public rend `"technicien_nom": "Hamza Idrissi"`.
- La clé existait ; le lot en a réécrit la valeur.

### 4. MINEUR : l'Administration des ventes ne lit pas les blocs nouveaux de la fiche
- Code : `ConfirmationDatePoseView`, `ConfirmationsDatePoseView` et `PhotosClientChantierView` portent `LectureDuModule`, sans
  octroi dans `apps/roles/permissions_registre.py::OCTROIS_LECTURE` (seul `InstallationViewSet` y est). Ce rôle n'a aucun code
  `installations` : 403, avalé par `useConfirmationPose.js` (`.catch(() => null)`) et `PhotosDuClient.jsx`.
- Attendu : « Admin Ventes garde tout » (`BRIEF-REJEU-LOT3.md:27`), ou un refus dit.
- Scénario : elle ouvre `/chantiers?id=…`, le client a proposé une autre date : la fiche ne montre rien, et deux 403 partent en console.
- Refus de fermeture, pas une fuite. À confirmer au rejeu avec ce profil.

### 5. MINEUR : un choix de photo abandonné est effacé (ACHT1903)
- `photos_client.py:78`, `ligne.delete()`. Limité aux choix en attente du technicien, jamais une photo relue ni le fichier.
  Même règle que le constat 2, conséquence faible.

## 5. À trancher par Reda (deux décisions se contredisent)

### A. « À encaisser » et la tranche matériel
- D-CHL5-23 (`decisions.yml:9343`, option retenue) : « la colonne se remplit dès ces étapes ». D-CHL5-11 et le « hors périmètre »
  d'ACHT1514 : la colonne reste acompte et solde. Le code suit la seconde : le jalon porte `'intermediaire'`
  (`jalon_reception.py:27, 95`) et `synthese_chantiers.py:112-114` cherche une échéance de CLÉ `'intermediaire'`, qui n'existe pas
  (`materiel`). Le constructeur l'a écrit dans son rapport.
- Effet : chantier passé à « Matériel commandé », tranche de 60 % exigible et notifiée, mais « À encaisser » ne bouge ni en montant
  ni en nombre d'étapes.
- Seconde moitié de D-CHL5-23, sans effet réel : aucune clé `pose` / `installation` parmi les jalons connus
  (`apps/ventes/utils/company_settings.py::LIBELLES_JALONS`). Et si une telle tranche existait, `services.py::chantiers_a_facturer`
  compare par type de facture : une fois la tranche matériel facturée, la tranche pose serait crue facturée (limite déclarée).

### B. Le Technicien valide et annule une intervention
- D-CHL5-19 vise la fiche du CHANTIER ; elle ne dit rien de l'intervention. Le serveur accepte « Validée », « Annuler » et le changement
  de `date_prevue`. Antérieur au lot, donc pas une régression, mais contraire à l'esprit « non pas annuler ni modifier ».

## 6. Non regardé

- Aucun appel réel avec les cinq profils : les réponses 403 / 409 / 200 sont lues dans le code, pas exécutées.
- Comptes hérités sans rôle fin et rôles personnalisés : non examinés au-delà des gardes.
- PDF et versions arabes des actes ; pièces jointes de la GED (la garde du bordereau n'est vue que par grep).
- Les gardes de prix d'achat antérieures au lot (`gr_ir.py`, `kitting.py`, `program.py`, `controle_budgetaire.py`,
  `serializers.py`) : lues par grep seulement.
- Les lectures des réserves retirées ailleurs que sur la réception : déjà traitées par `critique/srv-fiche.md`.

## OPTIONNEL

- `planning_semaine.py:152` : `peut_saisir_indisponibilite` ne regarde aucun code du module ; il est vrai pour l'Admin Ventes alors que
  la route lui répondrait 403. Sans effet visible : le routeur lui ferme `/planification`.
- `carte_chantier.py::etape_utile` dit « Solde à encaisser » dès qu'une tranche quelconque est due, matériel compris.
- `prochaine_action.py:141` sert « Facturer : <libellé> » même sans le droit. Les libellés standards ne portent ni montant ni
  pourcentage ; un libellé libre pourrait.
- `lien-whatsapp` et `lien_client` : ajouter `FicheReserveeAuBureau` si « prévenir » doit être un geste du bureau seul.
