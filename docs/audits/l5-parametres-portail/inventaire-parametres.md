# Inventaire du module « Paramètres » (lecture du code seulement)

Date : 01/01/2027. Rien n'a été joué à l'écran. Rien n'a été testé ni lancé.

Chemins courts : `P/` = `frontend/src/pages/parametres/`, `F/` = `frontend/src/features/parametres/`, `B/` = `backend/django_core/apps/parametres/`.

## Coque

**Comment on entre**
- Menu du compte, en haut : « Paramètres » → `/parametres` (`components/layout/Header.jsx`, `navigate('/parametres')`). « Utilisateurs » est juste à côté et mène à `/admin/users`.
- App « PARAMÈTRES » : son menu a « Aperçu » (`/parametres`) puis les autres écrans (`F/module.config.jsx::config.nav.items`).
- Pastille « x/y » de prise en main sur l'entrée `/parametres` du menu (`components/layout/Sidebar.jsx`).
- La route `/parametres` est réservée aux paliers `responsable` et `admin` (`F/module.config.jsx::config.routes`).

**Comment c'est rangé : deux niveaux de navigation différents**
1. Le menu de l'app : des **pages** séparées, chacune avec son URL (`F/module.config.jsx`).
2. Dans `/parametres` : des **onglets** dans une deuxième barre verticale (`P/SettingsSidebar.jsx::SettingsSidebar`). 33 onglets (32 hors société de démonstration), 6 familles : Général, Ventes & Devis, Terrain & Stock, Équipe & Sécurité, Automatisation, Avancé (`P/peConstants.js::TABS`, `SETTINGS_GROUPS` ; `P/ParametresEntreprise.jsx::TOUS_LES_ONGLETS`).
- Les onglets ne sont pas filtrés par droit. Seul « Démo & Onboarding » est caché hors démo (`ParametresEntreprise.jsx::allTabs`).
- Sur petit écran la barre passe en pleine largeur au-dessus du contenu, sans repli (`SettingsSidebar.jsx`, classes `w-full … md:w-64`).

**Recherche** : oui, en tête de barre, à partir de 2 lettres, 8 résultats au plus, elle ouvre l'onglet et pas le champ (`ParametresEntreprise.jsx::searchBlock`, `peConstants.js::searchSettings`).

**URL par onglet** : à moitié. `?onglet=<clé>` est lu **une seule fois au montage** ; cliquer un onglet ne change pas l'URL (`ParametresEntreprise.jsx`, `useState` de `tab`, puis `setTab`). Des liens l'utilisent (`features/stock/catalogue.js::ROUTE_PARAMETRES_PRESTATIONS_CI`, `pages/crm/ParrainagePage.jsx`, `features/stock/vues.js`).

**Enregistrement** : un seul `<form>` autour de tous les onglets. Bouton « Enregistrer » partagé sur Société, Leads, Devis, Avancé (`peConstants.js::SAVE_MODEL_BY_TAB`), plus Stock qui reçoit le même bouton. Une phrase dit à l'avance le mode (`SAVE_MODEL_HINTS`). Seuls les champs changés partent, avec un verrou anti-écrasement (`ParametresEntreprise.jsx::enregistrerProfil`, `diffProfilePayload`). Garde si on quitte sans enregistrer (`useNavigationGuard`). Les onglets autonomes déjà visités restent montés (`SectionGardee`), les autres sont démontés au changement d'onglet.

## Sections et pages

**Comment lire les tableaux**
- « Champs » : les noms viennent des libellés du code. Le nombre est le nombre de balises de saisie dans le fichier (pas le nombre à l'écran : les listes répètent).
- Enregistrement : **P** = bouton partagé ; **S** = bouton propre ; **I** = immédiat (quitter le champ, interrupteur, ajout, suppression).
- Droit : la page entière demande palier responsable ou admin. **PM** = écran en lecture seule sans `parametres_modifier` (`features/parametres/useCanModifierParametres.js`). « — » = aucun contrôle de droit vu dans le fichier de la section.
- États V/C/E = vide / chargement / erreur. « o » = marqueur vu dans le code par recherche de texte, « n » = pas vu, « ? » = pas sûr. Ce n'est **pas** une relecture de chaque fichier.
- Test = un fichier de test dédié existe dans le dossier.

### Onglets de `/parametres` (33)

| Nom à l'écran (clé) | Fichier (`P/`) | Ce qu'on règle | Enreg. | Droit | V/C/E | Test |
|---|---|---|---|---|---|---|
| Prise en main (`onboarding`) | OnboardingSection | liste d'étapes (produit, inviter un membre) | rien | `stock_voir` pour un compteur | o/o/n | o |
| Démo & Onboarding (`demo_onboarding`) | DemoOnboardingSection | mode présentation, remise à zéro démo | I | PM, société démo | n/n/o | o |
| Société & identité (`societe`) | SocieteSection (20) | nom, adresse, contacts, RIB, banque, capital, forme, SIRET, TVA intra, ICE, IF, RC, patente, CNSS, conditions, couleur, logo, signature | P (logo/signature : I) | PM | n/o/o | o |
| Leads (`leads`) | LeadsSection (25) + 3 sous-blocs | responsables et installateur par défaut, parrainage, SLA, heures de message et d'appel, vendredi, Ramadan, plafond, étiquettes, motifs, canaux, équipes commerciales, règles d'attribution, modèles de message CRM | P + I | PM | o/o/o | o |
| Clients (`clients`) | ClientsSection (5) | champs personnalisés client | I | — | o/o/? | n |
| Devis & Factures (`devis`) | DevisSection (22) + PrestationsCiTable | échéancier par mode, validité, % variantes, prestations C&I, bande prix/kWc, repères énergie, pompage, délais, numérotation, TVA, commission (admin) | P (variantes : I/S) | PM ; admin pour commission | o/?/o | o |
| Modèles de documents (`documents`) | DocumentsSection (5) | textes du devis : validité, garanties, signature, CGV | S | — | o/o/o | o |
| Tarification & ROI (`tarification`) | TarificationSection (26, 1356 lignes) | barème ONEE, force motrice, surplus, autoconsommation, pertes, productible, TOU, taxes, indexation, fiscalité | S | — (journal : `journal_activite_voir`) | o/o/o | o |
| Stock (`stock`) | StockSection (5) + NomenclaturesCodeBarres | lots/séries, colisage, scan, marques, catégories, fournisseurs, codes-barres | P (capacités) + I | PM ; `stock_*` pour codes-barres | o/?/? | n |
| Données (`donnees`) | DonneesSection (13, 875 lignes) | inventaires, kits, fiches techniques, remplacement de composant, lien vers export | I + S | — | o/o/o | o |
| Statuts (`statuts`) | StatutsSection | libellé, ordre, visibilité des statuts chantier, SAV, BC | S | — (lecture seule gérée par la page) | n/o/n (échec → liste vide) | n |
| Supervision (`monitoring`) | MonitoringSection (2) | seuil de sous-performance, ticket SAV auto | S | PM | n/o/o | n |
| Checklists (`checklists`) | ChecklistSection (6) | modèles de checklist et leurs étapes | I | — | o/o/o | n |
| Étapes chantier (`etapes_chantier`) | EtapesChantierSection (4) | étapes du chantier, ordre | I | `useHasPermission` | o/o/o | o |
| Kits d'outillage (`kits`) | KitsSection (5) | kits et outils | I | — | o/o/o | o |
| Documentation terrain (`shotlist`) | ShotListSection (4) | créneaux photo | I | — | o/o/o | n |
| Automatisations (`automatisations`) | AutomatisationsSection (14) | règles (déclencheur, action), webhooks entrants, approbations, journal | I + S | accès montant | o/o/? | o |
| Notifications (`notifications`) | NotificationsAdminSection (12) | routage, calendrier ouvré, jours fériés, annonces, gabarits WhatsApp | S + I | lecture seule gérée par la page | o/o/o (toast) | o |
| Sécurité & terrain (`securite`) | SecuriteTerrainSection (6) | consignes, revue des dépassements, services optionnels | I | — | o/o/o | o |
| Équipe & rôles (`equipe`) | EquipeSection (16, 887 lignes) | organigramme, départements, équipes, fonctions, rôle par personne | S par dialogue + I | modification : admin (`canManageSensitive`) | o/o/o | o |
| Sécurité du compte (`securite_compte`) | SecuriteCompteSection (6) | sessions, mot de passe, 2FA | S | personnel | o/o/o | n |
| Messages & relances (`messages`) | MessagesSection (5) | niveaux de relance facture, messages WhatsApp FR/Darija | S (un bouton par bloc) | lecture seule gérée par la page | o/o/n | n |
| Email (`email`) | EmailSection (4) | état du compte d'envoi, capture, modèles d'e-mail | S | lecture seule gérée par la page | o/o/? | o |
| API & Webhooks (`api`) | ApiWebhooksSection (6, 853 lignes) | clés, webhooks, documentation, suivi | I + S | — | o/o/o | o |
| Avancé (`avance`) | AvanceSection (31) + ParcoursAutomatiques + EquipeTerrain, FicheIntervention, journal | hypothèses ROI, seuil de remise, mots de passe et verrouillage, rétention du journal, prix cible, heure de départ, types d'intervention, checklist, équipes terrain, champs personnalisés, journal | P + I | PM ; `journal_activite_voir` pour le journal | o/o/? | o |
| Traductions (`traductions`) | TraductionsSection (2) | textes de l'interface par langue | S | — | o/o/n (échec → vide) | o |
| Couverture i18n (`i18n_couverture`) | I18nCoverageSection | lecture seule | rien | — | o/n/n | o |
| Confidentialité (`confidentialite`) | ConfidentialiteSection (9) | registre CNDP, demandes, consentements, benchmarking | I + S | responsable/admin, `dsr_traiter`, PM | o/o/o | o |
| Applications (`applications`) | ApplicationsSection (3) | activer des modules | I | admin (« Accès restreint ») | o/o/o | o |
| Référentiels (`referentiels`) | ReferentielsSection (11) + CadenceRelanceEditor (9) | taux de TVA, conditions de paiement, unités, cadences de relance | I | — | o/o/n (échec → liste vide) | o |
| Réalisations (`realisations`) | RealisationsSection (9) | installations réelles et page publique | I + S | — | o/o/n (échec → liste vide) | o |
| Modèles brandés (`modeles_brandes`) | ModelesBrandesSection (9) | modèles PDF, e-mail, WhatsApp | S | PM | o/o/o | o |
| Exports planifiés (`exports_planifies`) | ExportsPlanifiesSection (5) | livraison SFTP/S3 | I + S | responsable/admin | o/o/o | o |

### Pages à part (routes de `F/module.config.jsx`, plus une d'un autre module)

Droit : R = responsable et admin ; A = admin ; T = tout compte connecté. C'est la garde de la **route**. Le droit serveur de ces pages (autres applications) n'a pas été vérifié.

| Nom | Route | Fichier | Contenu | Enreg. | Droit | V/C/E | Test |
|---|---|---|---|---|---|---|---|
| Export & sauvegarde | `/parametres/export` | P/ExportSauvegarde | choisir des objets et exporter (4) | action | T (route) ; menu : A | o/o/o | n |
| Préférences de notifications | `/parametres/notifications` | P/NotificationsPreferences | canaux par événement, push | I | T | ?/o/o | o |
| Alertes KPI | `/parametres/alertes-kpi` | P/KpiAlertesPage | seuils d'alerte (6) | S | R | o/o/n (échec → vide) | o |
| Vues sauvegardées | `/parametres/vues` | P/VuesConfigurationPage | export/import des vues | action | A | o/o/o | o |
| Playbooks | `/parametres/playbooks` | F/Playbooks | playbooks, étapes, tâches | I + S | R | o/o/o (toast) | o |
| Achats | `/parametres/achats` | P/AchatsParametresPage (10) | conformité, budget, RAS-TVA, tolérances ; règles d'approbation | S | R | n/o/o | o |
| Clôture achats | `/parametres/achats/cloture` | P/ClotureAchatsWizardPage | liste de fin de mois, lecture | rien | R | o/o/o | n |
| Gammes & marques | `/parametres/gammes` | P/GammesMarquesPage (5) | 1 ou 2 gammes, marques préférées | S | R + PM | n/o/o | o |
| Doublons tiers | `/parametres/tiers-doublons` | P/TiersDoublonsPage | lecture | rien | A | o/o/o | o |
| IA (diagnostic) | `/parametres/ia` | F/IaDiagnostic | lecture | rien | A | o/o/o | o |
| Objets personnalisés | `/parametres/objets-personnalises` | F/ObjetsPersonnalisesPage | objets et champs | I + S | A | o/?/o | n |
| Enregistrements d'un objet | `/objets/:code` | F/CustomObjectRecordsPage | lignes d'un objet | S | T | o/?/? | o |
| Pièces jointes | `/parametres/pieces-jointes` | P/PiecesJointesPage | recherche de fichiers (5 filtres) | rien | R | o/o/o | o |
| Plans de commission | `/parametres/plans-commission` | P/PlansCommissionPage (7) | plans, paliers | S | R | o/o/o | o |
| Corbeille | `/parametres/corbeille` | P/CorbeillePage | restaurer, exporter | action | R | o/o/o | o |
| UX | `/parametres/ux` | P/UxParametresPage (5) | vues, favoris, délais | S | R | n/o/o | o |
| Sauvegardes | `/parametres/sauvegardes` | P/SauvegardesPage | lecture | rien | R | o/o/o | o |
| Export de réversibilité | `/parametres/export-reversibilite` | P/ExportReversibilitePage | lancer, historique | action | A | o/o/o | o |
| Limites & usage | `/parametres/limites-usage` | P/LimitesUsagePage | lecture | rien | R | o/o/o | o |
| État des dépendances | `/parametres/etat-dependances` | P/EtatDependancesPage | lecture | rien | R | ?/o/o | o |
| SLA | `/parametres/sla` | P/SlaReportPage | lecture | rien | R | o/o/o | o |
| Réglages fiabilité | `/parametres/fiabilite-reglages` | P/ReliabilitySettingsPage (2) | notifications, région | S | R | n/o/o | o |
| Fenêtre de maintenance | `/parametres/maintenance` | P/MaintenanceWizard (7) | assistant 3 étapes | S final | A | o/o/o | o |
| Messages d'accueil | `/parametres/messages-accueil` | F/MessagesAccueilPage | message à un employé | S | R | o/o/o | o |
| Historique brut (statuts) | `/parametres/historique-statut` | P/HistoriqueStatutPage | lecture, préremplir un incident | action | A | o/o/o | o |
| Journal | `/journal` | `pages/Journal` (non lu) | journal d'activité | — | `journal_activite_voir` | non lu | non vu |
| Entités | `/parametres/entites` | `features/entites/module.config.jsx` (non lu) | — | — | non lu | non lu | non vu |

## Serveur (`B/`)

### Modèles (18 classes de table)

| Modèle | Fichier | Champs (compte automatique) | Rôle |
|---|---|---|---|
| CompanyProfile | models_company.py | 153 | profil société, presque tous les réglages |
| TariffSettings | models_tariff.py | 44 | tarif ONEE et ROI, un par société |
| DocumentTemplates | models_documents.py | 14 | textes du devis |
| CadenceRelanceEtape | models_relance.py | 13 | une étape de cadence |
| Realisation | models_realisations.py | 10 | installation réelle |
| ApprovalPolicy | models_approvals.py | 8 | règle d'approbation (aucune route ici) |
| SettingsAuditLog | models_audit.py | 8 | journal des réglages |
| EmailTemplate | models_email.py | 8 | modèle d'e-mail |
| StatutConfig | models_statuses.py | 8 | libellé et ordre d'un statut |
| MessageTemplate | models_messages.py | 6 | modèle WhatsApp |
| ConditionPaiement | models_payment_terms.py | 6 | condition de paiement |
| ParametresPos | models_pos.py | 6 | point de vente (aucune route ici) |
| BoutiquePos | models_pos.py | 6 | boutique (aucune route ici) |
| TranslationOverride | models_translations.py | 6 | traduction surchargée |
| GabaritDocumentCustom | models.py | 5 | gabarit de document |
| TauxTVA | models_taxes.py | 5 | taux de TVA |
| TraductionManquante | models_translations.py | 4 | compteur de replis en français |
| UniteMesure | models_units.py | 4 | unité de mesure |

### Points d'entrée (`B/urls.py`) : 21 chemins simples + 9 ressources

« PM » = écriture : palier admin/responsable + `parametres_modifier`.

- `GET ''` — lire le profil ; tout rôle.
- `PUT/PATCH update/` — écrire le profil ; PM.
- `POST upload-logo/` — envoyer le logo ; PM.
- `POST upload-signature/` — envoyer la signature ; PM.
- `DELETE delete-logo/` — supprimer le logo ; PM.
- `DELETE delete-signature/` — supprimer la signature ; PM.
- `GET/PUT messages/` — messages WhatsApp ; lecture tout rôle, écriture PM.
- `GET audit/` — journal ; palier + droit de voir le journal.
- `GET audit/sections/` — filtres du journal ; idem.
- `POST audit/purge/` — purge ; admin.
- `GET config-export/` — exporter la configuration ; palier + `parametres_voir`.
- `POST config-import/` — importer ; admin.
- `GET document-templates/` — textes ; tout rôle.
- `PUT/PATCH document-templates/update/` — PM.
- `GET tarification/` — tout rôle.
- `PUT/PATCH tarification/update/` — PM.
- `POST tarification/roi/` — calcul ; tout rôle.
- `GET tarification/productible/` — tout rôle.
- `POST onboarding-localisation/` — assistant pays ; palier + droit de localisation.
- `GET fetes-mobiles/` — tout rôle.
- `POST fetes-mobiles/enregistrer/` — palier + droit de localisation.
- `statuts/` (+ `effective`, `bulk`) — lecture tout rôle, écriture PM.
- `email-templates/` (+ `effective`, `bulk`) — idem.
- `traductions/` (+ `effective`, `bulk`, `glossaire-export`) — lecture tout rôle, écriture palier + droit de localisation.
- `taux-tva/` — lecture tout rôle, écriture PM.
- `conditions-paiement/` — idem.
- `unites-mesure/` — idem.
- `cadence-relance/` — idem.
- `realisations/` — idem.
- `gabarits-document/` (+ `rendre`, `apercu`) — tout rôle.

## Les 3 tâches les plus probables (lu dans le code, pas joué à l'écran)

### 1. Ajouter un membre et lui donner un rôle
1. Menu du compte (clic 1) → « Utilisateurs » (clic 2) → `/admin/users`. L'onglet « Équipe & rôles » de Paramètres n'a pas de bouton pour créer un compte.
2. « + Nouvel utilisateur » (clic 3).
3. Saisir « Nom d'utilisateur » et « Mot de passe » (obligatoires). Prénom, nom, e-mail, téléphone, superviseur, interrupteur : facultatifs.
4. Si la société a des fonctions : « Fonction » obligatoire (2 clics), le rôle est proposé. Sinon « Utilisateur » est présélectionné (2 clics pour changer).
5. « Créer ».
- Total minimum : **1 écran après navigation, environ 6 clics, 2 champs tapés**. Un bloc « accord de prise en main » peut s'ajouter selon le rôle (`pages/admin/UsersManagement.jsx`).
- Sans superviseur, un message propose « Paramètres → Équipe » mais le bouton ouvre `/parametres`, donc l'onglet Société (`UsersManagement.jsx`, `onClick: () => navigate('/parametres')`).

### 2. Changer un réglage de devis (ex. validité en jours)
1. Menu du compte → « Paramètres » (2 clics).
2. Onglet « Devis & Factures » (1 clic).
3. Champ « Validité du devis (jours) » (1 champ).
4. Descendre en bas, « Enregistrer » (1 clic).
- Total : **1 écran, 4 clics + le champ**. À noter : « Modèles de documents » a aussi un texte « Validité de l'offre » avec « 30 jours » écrit en dur dans les valeurs par défaut (`P/DocumentsSection.jsx`). Le lien entre les deux sur le PDF n'a **pas** été vérifié.

### 3. Modifier une cadence de relance
1. Menu du compte → « Paramètres » (2 clics).
2. Trouver l'onglet : il est dans **Avancé → « Référentiels »**. Taper « relance » dans la recherche mène à « Messages & relances », qui règle les **factures impayées** et non les cadences (`peConstants.js::SETTINGS_SEARCH_INDEX`).
3. Descendre à la 4ᵉ carte « Cadences de relance ».
4. Choisir la cadence (Contact, Après devis, Réveil, Après l'appel, Visite technique ; plus « Générique » en lecture seule).
5. Modifier délai, heure, canal, message, dimanche, samedi, active. Enregistrement **immédiat** en quittant le champ.
- Total : **1 écran, 4 à 5 clics + le champ**. Les heures d'appel autorisées sont ailleurs : onglet « Leads ».

## Incohérences vues

### Enregistrement
- Quatre façons de faire : bouton partagé, bouton de section, un bouton par bloc ou par message, immédiat (`peConstants.js::SAVE_MODEL_BY_TAB`, `P/MessagesSection.jsx`, `P/CadenceRelanceEditor.jsx::CadenceTable`).
- Leads et Avancé mélangent bouton partagé et enregistrement immédiat sur le même onglet (`P/LeadsSection.jsx`, `P/AvanceSection.jsx`).
- La phrase « ses propres boutons d'enregistrement » s'affiche aussi sur des onglets immédiats ou en lecture seule (`peConstants.js::saveModelForTab`, défaut `section`).

### Droits
- `Modèles de documents`, `Tarification`, `Référentiels` (et cadences), `Réalisations` n'ont aucun contrôle `parametres_modifier` à l'écran, alors que le serveur l'exige en écriture. Un rôle responsable sans ce droit voit des boutons actifs qui échouent (`P/DocumentsSection.jsx`, `P/TarificationSection.jsx`, `P/ReferentielsSection.jsx`, `P/RealisationsSection.jsx` ; `ParametresEntreprise.jsx::TABS_ECRITURE_PARAMETRES` ne les liste pas ; `B/views_documents.py`, `views_tariff.py`, `views_referentiels.py`, `views_realisations.py`).
- « Sécurité du compte » (mot de passe, 2FA, sessions) n'est montée que dans `/parametres`, réservé responsable/admin. Aucun autre écran interne n'appelle ces actions d'après la recherche (seul le portail client a son propre écran). Un compte « normal » n'y a donc pas accès (`ParametresEntreprise.jsx`, `F/module.config.jsx`).
- `/parametres/export` : route ouverte à tout compte, menu réservé admin (`F/module.config.jsx`).

### Réglages en double ou éclatés
- TVA : « TVA standard / panneaux » dans Devis (`P/DevisSection.jsx`) et « Taux de TVA » dans Référentiels. Le texte de Référentiels dit que le défaut se règle dans « Société » : faux, il est dans Devis (`P/ReferentielsSection.jsx::ReferentielsSection`).
- Productible et tarif : « Avancé » (`productible_kwh_kwc`, `onee_tarif_kwh`) et « Tarification & ROI » (productible de repli, barème) (`P/AvanceSection.jsx`, `P/TarificationSection.jsx`).
- Modèles de message à au moins 6 endroits : Messages (WhatsApp), Leads (modèles CRM), Email, Notifications (gabarits WhatsApp), Modèles brandés, Modèles de documents.
- Équipes à 3 endroits : Équipe & rôles, Leads (`EquipesCommercialesSection`), Avancé (`EquipeTerrainSection`).
- Checklists de chantier : onglet « Checklists » et carte « Checklist d'exécution » dans Avancé, mêmes appels sur les étapes (`P/ChecklistSection.jsx`, `P/AvanceSection.jsx`).
- Mode présentation et remise à zéro démo affichés deux fois : Société et Démo & Onboarding (`P/SocieteSection.jsx`, `P/DemoOnboardingSection.jsx`).
- Export à plusieurs endroits : onglet Données, onglet Exports planifiés, page Export & sauvegarde, page Export de réversibilité, page Sauvegardes.

### Navigation
- La recherche ignore 12 onglets : Données, Étapes chantier, Notifications, Sécurité du compte, Traductions, Couverture i18n, Confidentialité, Applications, Référentiels, Modèles brandés, Exports planifiés, Démo & Onboarding (`peConstants.js::SETTINGS_SEARCH_INDEX`). Les pages à part sont aussi hors recherche.
- Deux menus superposés (menu de l'app + 33 onglets).
- Des liens « Activer » ou « Ouvrir Applications » mènent à `/parametres` sans `?onglet=applications`, donc à Société (`pages/home/AppNotInstalled.jsx`, `pages/home/HomeMenu.jsx`). Même chose pour les équipes (`features/installations/ecrans/MaterielChantiers.jsx`).
- `/parametres/notifications` n'est pas dans le menu de l'app (atteint par la cloche, choix écrit dans `F/module.config.jsx`).
- Aucune page morte trouvée : chaque fichier de `P/` est importé quelque part (recherche d'imports).

### Erreurs cachées
- `MessagesSection` affiche « Chargement… » tant que la liste est vide, même après un échec (`P/MessagesSection.jsx`, `messages.length === 0` ; `ParametresEntreprise.jsx::loadMessages` avale l'erreur).
- 10 `catch(() => {})` muets dans `ParametresEntreprise.jsx` (listes de référence).
- Échec de lecture montré comme liste vide : `ReferentielsSection`, `RealisationsSection`, `StatutsSection`, `KpiAlertesPage`.

### Taille (plus de 800 lignes)
- `P/TarificationSection.jsx` 1356 ; `P/ParametresEntreprise.jsx` 1167 ; `P/EquipeSection.jsx` 887 ; `P/DonneesSection.jsx` 875 ; `P/ApiWebhooksSection.jsx` 853.
- Hors dossier, utiles à la tâche 1 : `pages/admin/UsersManagement.jsx` 936 ; `pages/admin/RolesManagement.jsx` 914.

## Non lu

- La plupart des sections et pages n'ont pas été lues en entier : noms de champs, droits et états viennent de recherches de texte. Lu en entier ou en grande partie : `ParametresEntreprise`, `peConstants`, `SettingsSidebar`, `module.config`, petits helpers, `MessagesSection`, parties de `CadenceRelanceEditor`, `ReferentielsSection`, `UsersManagement`, `EquipeSection`.
- Non ouverts : `styles/parametres/*.css`, `parametresSlice.js`, tous les fichiers de test (seule leur existence), `IaDiagnostic.test` et autres, `RolesManagement.jsx`, les autres écrans `pages/admin`, `pages/Journal`, `features/entites`, `/parametres/mrp` (déclaré par le module MRP selon un commentaire).
- Serveur : `serializers*.py`, `services*.py`, `selectors.py`, corps des vues, contenu des modèles (champs seulement comptés). Les droits serveur des écrans qui appellent d'autres applications (stock, crm, installations, etc.).
- Aucun écran joué, aucun test lancé : l'aspect visuel et le comportement réel ne sont pas jugés.
