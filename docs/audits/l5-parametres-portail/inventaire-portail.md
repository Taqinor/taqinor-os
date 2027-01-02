# Inventaire du module « Portail client » (état au 01/01/2027)

Tout ce qui suit est **lu dans le code**. Rien n'a été joué à l'écran, aucun test lancé.
Chemins courts : `fp/` = `frontend/src/features/portail/`, `ap/` = `backend/django_core/apps/portail/`.

Comptes : **13 écrans côté client** (11 dans le menu, le mot de passe, l'invitation publique),
**1 page ERP à 6 onglets**, **8 modèles**, **83 opérations HTTP** (méthode + chemin, comptées à la lecture ;
35 internes, 33 client, 4 fournisseur, 6 partenaire, 2 tout portail, 3 publiques).

## Entrée du client

Deux façons d'obtenir un accès.

1. **Le bureau provisionne** (rôle admin seulement).
   - Écran : onglet Comptes, action « Provisionner l'accès » (`fp/admin`, `ap/views.py::ComptePortailClientViewSet` action `provisionner-acces`).
   - La fiche client doit avoir un e-mail, sinon refus 409 (`ap/services.py::provisionner_compte_portail_client`).
   - L'identifiant est l'e-mail en minuscules. S'il est déjà pris, le système ajoute `-2`, `-3` (`ap/services.py::_username_portail_disponible`).
   - Un mot de passe temporaire est créé et envoyé par e-mail. Il faut le changer à la première connexion (`must_change_password=True`).
   - L'e-mail donne l'identifiant et le mot de passe, **mais aucune adresse de connexion** (`ap/services.py::_envoyer_identifiants_portail`).
   - Si le compte existe déjà, rien n'est renvoyé ni réinitialisé (même fonction, branche « existant »).
   - Le bureau peut « Copier l'adresse de connexion » et l'envoyer à la main (`fp/admin`, onglet Comptes).
2. **Le client admin invite un collègue** (écran Équipe).
   - E-mail + rôle lecture ou écriture. Lien `/portail/invitation/accepter?token=…`, valable 7 jours (`ap/services.py::_envoyer_invitation_portail`, `DUREE_VALIDITE_INVITATION`).
   - L'invité choisit son mot de passe (`fp/PortailInvitationAccepter.jsx`, `ap/services.py::accepter_invitation_portail`). Identifiant = e-mail (suffixé si pris). **La page de succès ne dit pas l'identifiant.**
   - Sans e-mail configuré ou sans adresse de base, le lien ne part pas. Le jeton n'est jamais montré à l'écran (`fp/client/PortailClientEquipe.jsx`, commentaire d'en-tête), donc pas d'envoi à la main.

**Connexion** : la page commune `frontend/src/pages/Login.jsx` (identifiant, mot de passe, code 2FA si activé), à la marque de la société (`portailApi.themePublic`).
Le champ s'appelle « Nom d'utilisateur » ; l'identifiant est comparé sans tenir compte des majuscules (`authentication/views.py`, `username__iexact`).
Ensuite le routeur envoie le compte sur son portail et force le changement de mot de passe s'il est temporaire (`frontend/src/router/index.jsx::portalLoader`).

**Accès perdu** : **aucun « mot de passe oublié »**. Recherche de `oubli|forgot|password_reset|reset-password` dans `authentication/*.py` et `Login.jsx` : aucun résultat ; aucune route de ce type dans `authentication/urls.py`. Re-provisionner ne renvoie rien (voir plus haut).

**Langues** : français et arabe (`fp/langue.js::LANGUES`). Choix FR/AR dans la barre du haut (`fp/PortalLayout.jsx`), gardé par compte (`ap/views_externes.py::preference_portail`).
L'arabe ne traduit que la coque (déconnexion, navigation, langue) et 4 onglets sur 11 (`fp/client/PortalClientLayout.jsx::NAV_CLIENT`). Le contenu des écrans, la connexion, l'invitation et les e-mails sont en français.

## Écrans du client

Tous dans `fp/client/`. Chargement = roue ; erreur = bloc vide, sans bouton « réessayer » (sauf SAV).
« Téléphone » = présence de classes d'adaptation dans le fichier. Les autres écrans sont en une colonne de cartes (`max-w-5xl px-4`) ; le menu défile de côté (`fp/PortalLayout.jsx`).

| Écran | Route | Fichier | Ce que le client voit et fait | Données | États (vide / charge / erreur) | Téléphone (adaptation écrite) | Test |
|---|---|---|---|---|---|---|---|
| Tableau de bord | `/portail/client` | `PortailClientAccueil.jsx` | « Bonjour prénom », 4 cartes chiffres (non cliquables), 4 liens (devis, factures, chantiers, SAV) | devis en attente, factures impayées, prochaine échéance, tickets ouverts, prochain jalon | sans objet / oui / oui | oui (grille `sm`/`lg`) | oui |
| Devis | `/portail/client/devis` | `PortailClientDevis.jsx` | liste, « Voir le devis (PDF) », « Accepter » (fenêtre de signature) | référence, dates, statut, total TTC, mention « mis à jour » | oui / oui / oui | non (retour à la ligne seul) | oui (3 fichiers : Entreprise, MisAJour, Options) |
| Commandes et Factures | `/portail/client/factures` | `PortailClientFactures.jsx` | liste, « Payer » (affiche le RIB en haut de page) ; **pas de PDF de facture** | référence, dates, statut, TTC, reste dû | oui / oui / oui | non | oui |
| Livraisons | `/portail/client/livraisons` | `PortailClientLivraisons.jsx` | liste, « Voir la preuve de livraison » | date prévue, suivi, articles, signataire, heure, GPS brut, signature, photo | oui / oui / oui | non | oui |
| Chantiers | `/portail/client/chantiers` | `PortailClientChantiers.jsx` | liste, « Voir le suivi » : frise des étapes, mise en service, saisie de relevés de pompe, galerie de vignettes (non agrandissables) | référence, ville, statut, jalons, relevés, photos | oui / oui / oui | oui (`sm:grid-cols-2`) | oui |
| Documents | `/portail/client/documents` | `PortailClientDocuments.jsx` | télécharger les documents partagés ; déposer un justificatif (Facture ONEE, Plan, Autre) | nom, référence, version | oui / oui / oui | non | oui |
| SAV | `/portail/client/sav` | `PortailClientSav.jsx` | créer une demande (sujet, description, chantier facultatif), lire le suivi ; pas de réponse possible dans le fil | statut, motif de refus, fil | oui / oui / oui (avec réessai) | non | oui |
| Équipe | `/portail/client/equipe` | `PortailClientEquipe.jsx` | inviter (admin client), « Révoquer » **sans confirmation** | e-mail, rôle, statut | oui / oui / oui | non | oui |
| Contrats | `/portail/client/contrats` | `PortailClientContrats.jsx` | message + « Demander le renouvellement / la résiliation » **sans confirmation** | chantier, périodicité, dates, actif, prix, inclusions | oui / oui / oui | non | oui |
| Consommation | `/portail/client/consommation` | `PortailClientConsommation.jsx` | choix du site, nombre d'alertes, **tableau** de relevés (pas de graphique) | date, période, kWh | oui (non raccordé, sans relevé) / oui / oui | non | oui |
| Mes données | `/portail/client/mes-donnees` | `PortailClientMesDonnees.jsx` | lien de téléchargement d'un zip | export | aucun (lien simple) | non | oui |
| Mot de passe | `/portail/client/mot-de-passe` | `MotDePasse.jsx` (renvoie `../PortailMotDePasse.jsx`) | 3 champs (temporaire, nouveau, confirmation). **Aucun lien du menu n'y mène** (grep `to=`/`href`/`navigate` : rien) ; on y arrive de force à la première connexion | aucune | sans objet / envoi / oui | non | oui (`fp/PortailMotDePasse.test.jsx`) |
| Invitation (publique) | `/portail/invitation/accepter` | `fp/PortailInvitationAccepter.jsx` | 2 champs, puis « Se connecter » ; ni choix de langue ni marque (aucun appel de thème vu) | aucune | sans objet / envoi / oui | non | oui |

Composant de coque : `PortailClientRecherche.jsx`, champ de recherche au-dessus de chaque écran. Un résultat mène à la **liste**, pas à l'élément (`ECRAN_PAR_GROUPE`). Français seulement. Testé avec « Mes données » (`PortailClientMesDonnees.test.jsx` l'importe).

Appels définis mais non utilisés par les écrans lus : `portailApi.devis.detail`, `factures.detail`, `demandesSav.detail` (`frontend/src/api/portailApi.js`).

Autres portails (listés, non étudiés) : fournisseur (`PortailFournisseurAccueil`, `PortailFournisseurBcf`, `PortalFournisseurLayout` ; routes `/portail/fournisseur`, `/commandes`, `/mot-de-passe`) ; partenaire (`Accueil`, `Leads`, `Commissions`, `Layout` ; `/portail/partenaire`, `/affaires`, `/commissions`, `/mot-de-passe`).

## Administration côté ERP

Route `/portail/administration` (`fp/module.config.jsx`, rôles responsable et admin ; `PortailAdminPage`). Listes en `DataTable`, qui passe en cartes sur téléphone par défaut (`frontend/src/ui/datatable/DataTable.jsx`, `mobileCards`) ; rendu non vérifié.

| Onglet | Le personnel peut | Test |
|---|---|---|
| Comptes | créer un compte, provisionner l'accès (admin), copier l'adresse de connexion, régénérer le jeton, couper ou rétablir l'accès, exporter ; voir la dernière connexion | oui |
| Acceptations de devis | lire seulement : devis, option, signataire, IP, statut, dates | oui |
| Paiements de facture | filtrer par statut, « Rapprocher » (crée un paiement ventes ; droit d'encaissement requis) | oui |
| Documents client | voir les dépôts, ouvrir, « Marquer traité » | oui |
| Jalons de chantier | corriger libellé ou date, marquer atteint ou non, supprimer les anciens seulement | oui |
| Demandes de ticket | prendre en charge (**numéro de ticket tapé à la main**), lier un ticket, refuser avec motif | oui |

Aucun onglet pour les invitations et l'équipe du client.
Alertes : une demande client crée une notification interne vers cette page (`ap/services.py::notifier_demande_client`). Des notifications client pointent vers `/portail/client/chantiers` et `/livraisons` (`apps/installations/services.py`, `livraison_client_notify.py`).

## Serveur

### Modèles (`ap/models.py`)

- `PreferencePortail` : langue par utilisateur.
- `ComptePortailClient` : société, client, jeton, actif, dernière connexion.
- `AcceptationDevisPortail` : devis, option, nom signataire, IP, date de signature.
- `PaiementFacturePortail` : facture, montant, méthode, statut, référence.
- `DocumentClientPortail` : justificatif déposé (client ou lead, type, fichier, lien GED, traité).
- `JalonChantierPortail` : chantier, libellé, ordre, atteint, date, clé de phase.
- `DemandeTicketPortail` : client, chantier, sujet, description, statut, ticket, motif de refus.
- `InvitationPortail` : e-mail, rôle, statut, jeton, expiration, utilisateur créé.

### Points d'accès (préfixe `/api/django/portail/`)

**Interne** (`IsResponsableOrAdmin`, société du compte ; `ap/views.py`)
- `comptes-portail` : lire, créer, modifier (pas de suppression). `provisionner-acces`, `lien-acces`, `regenerer-jeton` : admin.
- `acceptations-devis-portail` : lecture seule.
- `paiements-facture-portail` : lecture + `rapprocher` (droit `encaisser` en plus).
- `documents-client-portail` : complet + `marquer_traite`.
- `jalons-chantier-portail` : lire, modifier, supprimer (anciens), `marquer_atteint`, `marquer_non_atteint` ; création refusée.
- `demandes-ticket-portail` : complet + `prendre_en_charge`, `lier-ticket`, `refuser`.

**Client connecté** (`IsPortalClientUser` ; `ap/views_client.py`)
- `mes-devis` : liste, détail, `accepter`.
- `mes-factures` : liste, détail, `payer`.
- `mes-livraisons` : liste, `preuve`, `preuve-photo`.
- `mes-demandes-sav` : liste, détail, création, `fil`.
- `mes-chantiers` : liste, détail, `releves` (lire, ajouter), `photos`, `photo/<id>`.
- `mon-equipe` : liste ; inviter et `revoquer` réservés à l'admin du portail client.
- `mes-documents` : liste, détail, `telecharger`, dépôt.
- `mes-contrats-maintenance` : liste, détail, `demander`.
- `client/tableau-de-bord/`, `client/ma-consommation/`, `client/mes-donnees/export/`, `client/recherche/`.

**Fournisseur** : `fournisseur/tableau-de-bord/`, `mes-bons-commande` (liste, détail, `confirmer`).
**Partenaire** : `partenaire/tableau-de-bord/`, `mes-soumissions` (liste, détail, création), `mes-commissions` (liste, `pdf`).
**Tout compte portail** : `ma-preference/` (lire, écrire).
**Publics** (sans connexion, débit limité) : `fournisseurs/candidature/` ; `/api/django/public/portail/theme/` (marque) ; `/api/django/public/portail/invitations/accepter/`.

Règles utiles à la refonte :
- Accepter un devis : nom, consentement, conditions ; société, qualité et ICE pour un client commercial ou industriel ; compte en lecture refusé ; passe par `ventes.accept_devis` (`ap/views_client.py::MesDevisPortailViewSet.accepter`).
- Paiement en ligne : actif seulement si `CMI_ENABLED` et `CMI_MERCHANT_KEY` (`ap/services.py::cmi_actif`) ; même actif, `initier_paiement_facture` n'appelle aucune banque (il enregistre une référence).
- Brouillons de devis et de factures exclus des listes client (`apps/ventes/selectors_portail.py::devis_du_client_portail`, `factures_du_client_portail`).

## Les 3 parcours les plus probables

Comptés dans le code, **non joués à l'écran**. « Geste » = clic ou toucher hors frappe.

### A. Première connexion

Par provisionnement :
1. Ouvrir l'e-mail (identifiant + mot de passe temporaire). Pas de lien : le client doit trouver l'adresse lui-même.
2. Écran de connexion : 2 champs, 1 geste.
3. Changement de mot de passe imposé : 3 champs, 1 geste.
4. Tableau de bord.
Total : 2 écrans avant l'accueil, 5 champs, 2 gestes (hors clics dans les champs).

Par invitation :
1. Toucher le lien de l'e-mail.
2. Page d'invitation : 2 champs, 1 geste.
3. Succès : 1 geste « Se connecter ».
4. Connexion : 2 champs, 1 geste (l'identifiant n'a pas été affiché).
Total : 3 écrans avant l'accueil, 4 champs, 3 gestes.

### B. Lire et accepter un devis

1. Accueil, toucher le lien « Devis » (1 geste).
2. Liste : « Voir le devis (PDF) » (1 geste, nouvel onglet), revenir.
3. « Accepter » (1 geste), fenêtre : nom (1 champ), case de consentement, « Confirmer ».
Particulier, une option : 1 champ, 5 gestes.
Deux options : +1 geste (choix). Entreprise : +3 champs (raison sociale, qualité, ICE).
Pas de signature dessinée ni de code reçu par message dans ce parcours (nom tapé + case).
Si la visite doit précéder la signature, le bouton est remplacé par un message.

### C. Payer une facture ou suivre le chantier

Payer : accueil, toucher « Factures » (la carte « factures impayées » n'est pas cliquable), puis « Payer » (2 gestes, 0 champ). Le RIB et le montant s'affichent **en haut de la page** ; le client fait ensuite le virement dans sa banque. D'après la structure, il peut devoir remonter pour les voir (non vérifié à l'écran). Aucun bouton « j'ai payé » ni PDF de facture sur cet écran.

Suivre le chantier : accueil, toucher « Chantiers », puis « Voir le suivi » (2 gestes, 0 champ). Frise, mise en service, relevés, photos se chargent sur le même écran.

## Pages publiques hors portail

Le client les rencontre aussi. Listées sans être étudiées.

Site public (`apps/web/src/pages/`) :
- `proposition/[...token].astro` : la proposition de devis (`/proposition/<jeton>`, `apps/ventes/utils/client_links.py`).
- `suivi/[token].astro` : suivi (contenu non lu).
- `questionnaire/[token].astro` : questionnaire.
- `devis/mon-toit.astro` : demande de devis (sans jeton).

ERP (`frontend/src/router/index.jsx`) :
- `/rdv/:token` : prise de rendez-vous.
- `/payer/:token` : page de paiement.
- `/acte/:token` : acte à signer.
- `/salle-vente/:token` : espace de vente.
- `/ged/signature/:token`, `/ged/signataire/:token` : signature de document.
- `/ged/depot/:token`, `/ged/partage/:token` : dépôt et partage de fichiers.
- `/e/:token` : signaler une panne (QR).
- `/suivi/:token` : suivi d'un ticket SAV et note de satisfaction.
- `/intervention/:token`, `/intervention-rapport/:token` : intervention et rapport.
- `/pre-visite/:token` : pré-visite.

La route `/proposal/:token` n'existe pas dans le routeur ERP.

## Incohérences vues

1. Pas de récupération d'accès (`frontend/src/pages/Login.jsx`, `authentication/urls.py`).
2. E-mail d'identifiants sans adresse de connexion (`ap/services.py::_envoyer_identifiants_portail`).
3. Succès d'invitation sans identifiant, alors que la connexion le demande (`fp/PortailInvitationAccepter.jsx`).
4. Changement de mot de passe sans aucun lien dans le portail (`fp/PortalLayout.jsx`, `NAV_CLIENT`).
5. Arabe : 4 onglets sur 11, contenu en français (`fp/client/PortalClientLayout.jsx::NAV_CLIENT`, `fp/langue.js`).
6. Aucun PDF de facture à l'écran, alors que l'en-tête du fichier parle d'un PDF de facture (`fp/client/PortailClientFactures.jsx`).
7. Paiement en ligne non branché (`ap/services.py::initier_paiement_facture`).
8. Cartes chiffres de l'accueil non cliquables ; 4 liens seulement pour 10 autres écrans (`PortailClientAccueil.jsx`).
9. La recherche renvoie vers la liste (`PortailClientRecherche.jsx::ECRAN_PAR_GROUPE`).
10. Erreur sans « réessayer » hors SAV (écrans de `fp/client/`).
11. Actions sans confirmation : `PortailClientEquipe.jsx::revoquer`, résiliation (`PortailClientContrats.jsx`).
12. Adaptation téléphone écrite dans 2 écrans seulement (`Accueil`, `Chantiers`) ; menu de 11 onglets à faire défiler (`fp/PortalLayout.jsx`).
13. Photos non agrandissables (`PortailClientChantiers.jsx`) ; consommation sans graphique (`PortailClientConsommation.jsx`).
14. E-mail d'invitation non parti : aucun moyen de transmettre le lien à la main (`PortailClientEquipe.jsx`).

## Non lu

- Corps de la plupart des fonctions de `apps/ventes/selectors_portail.py`, dont `documents_du_chantier`, `pdf_devis_signe`, `pdf_recu_acompte` (le commentaire lu les réserve à la fiche chantier du bureau).
- `ap/serializers.py`, `selectors.py`, `branding.py`, `receivers.py`, `tasks.py`, `pdf_commissions.py`.
- La plus grande partie de `ap/views_client.py`, `views_externes.py` et `services.py` (lus par signatures et extraits).
- Écrans fournisseur et partenaire ; contenu des pages publiques.
- Contenu des tests (seulement comptés) ; aucun test lancé ; rien joué à l'écran, ni sur téléphone.
- `ETAT.md` et `brief-recherche.md` de ce dossier.
