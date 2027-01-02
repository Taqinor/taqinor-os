# I2 - Carte des écrans du SAV (lue dans le code, rien essayé à l'écran)

Racine des ancres : `frontend/src/`. « Responsive » = classes Tailwind `sm:/lg:/xl:` relevées par grep ; un `flex-wrap` n'est pas compté.

## Accès (`features/sav/module.config.jsx::config`)
- Menu pour normal, responsable, admin : cockpit, `/sav` (droit `sav_voir`, repli par palier), equipements, kb, problemes, alarmes.
- Menu pour responsable, admin : contrats, warranty-claims, action-requise, sla-rapport, parametres, monitoring.
- Rôle imposé sur la route : parametres, sla-rapport, action-requise, monitoring.
- `/sav/contrats` et `/sav/warranty-claims` : pas de rôle sur la route (seulement `authLoader`), alors que le menu les réserve aux responsables.
- Pages publiques, sans habillage ERP : `/e/:token` et `/suivi/:token` (`router/index.jsx::router`).

## Tailles et composants partagés (lignes)
TicketsPage 2131, SavParametresPage 970, ContratsMaintenance 966, EquipementsPage 783, ProblemesPage 471, WarrantyClaimsPage 322, TicketAdvancedPanel 307, SavSlaReportPage 294, SavAlarmesPage 290, TicketCalendarView 282, TicketWorksheetPanel 274, TicketClotureWizard 244, EquipementFiabilitePanel 243, SavCommun 170, TicketSuiviPage 164, TicketChecklistPanel 163, EquipementSignalerPage 157, KbArticlesPage 155, RegistreGarantiesDialog 144, SavCockpitPage 139, TicketSuiviClientPanel 107, SimpleRefListEditor 92, SavActionBoardPage 86, TicketQuickCreateModal 84.
`pages/sav/SavCommun.jsx` porte : `SqueletteListe`, `ErreurChargement`, `BandeauListePasAJour`, `BoutonExportExcel`, `CollapsibleSection` (ouverte par défaut), `ScannerQrPleinEcran`, `TicketsReserves`.

## 1. `/sav/cockpit`
- Composant : `pages/sav/SavCockpitPage.jsx::SavCockpitPage`.
- On voit : nombre de tickets ouverts, 4 chiffres (À répondre, À planifier, À relancer, À clôturer), carte « Accès rapide » (contrats, réclamations, base de connaissance, rapport SLA).
- On fait : boutons « Tickets SAV », « Équipements » ; les 4 chiffres mènent à `/sav/action-requise`.
- Point à noter : le cockpit est ouvert au rôle normal, mais `/sav/action-requise` est réservé responsable/admin.
- États : chargement et erreur passés à `ModuleDashboard` ; pas d'état vide propre.
- Téléphone : `sm:grid-cols-2`. Clavier : rien.

## 2. `/sav` (liste des tickets)
- Composant : `pages/sav/TicketsPage.jsx::TicketsPage`.
- On voit : vues Table / Kanban / Calendrier ; compteur ; puces de comptage par statut (cliquables).
- Colonnes : Référence, Client, Chantier, Statut, SLA (`TicketSlaBadge`, `TicketPremiereReponseChip`, `TicketSlaEcheanceChip`), Type, Priorité, Garantie, Technicien.
- Filtres : recherche (référence, client, chantier, description), puce « Urgent & sous garantie », statut, type, priorité, technicien, sous garantie, ouverts/tous, annulés ; vues enregistrées.
- Pas de filtre « en retard » : il faut trier la colonne SLA (`TicketsPage.jsx::TicketsPage`).
- Actions : « Nouveau ticket » (droit `sav_gerer`), « Copier le lien », export Excel (droit `sav_export`).
- Actions de lot : copier, assigner (droits `sav_gerer` et `sav_reassign` ; seuls les techniciens déjà présents sur les tickets chargés), priorité, annuler, statut avec aperçu et « Annuler », note. Aucune date en lot.
- Lien direct : `/sav?id=`.
- États : chargement `SqueletteListe` ; erreur `ErreurChargement` avec réessai ; liste périmée `BandeauListePasAJour` ; vide « Aucun ticket ouvert » / « Aucun résultat » avec réinitialisation ou « Choisir le chantier » ; lien mort « Ticket introuvable » ; refus `TicketsReserves`.
- Téléphone : panneau en tiroir sous 1280 px, fixe de 32 rem au-delà (`TicketsPage.jsx::DESKTOP_SPLIT_QUERY`). Rien de relevé pour transformer le tableau en cartes dans ce fichier (le comportement interne de `DataTable` n'a pas été lu).
- Clavier : J/K suivant/précédent, Entrée ouvre le premier, Échap ferme (`TicketsPage.jsx::TicketsPage`, effet `onKey`).

### 2a. Kanban (`TicketsPage.jsx::KanbanColumn`)
- Une colonne par statut ; carte = référence, client, priorité, badges SLA. Clic = ouvrir. Pas de glisser relevé. Vide : « — ». Téléphone : défilement horizontal.

### 2b. Calendrier (`pages/sav/TicketCalendarView.jsx::TicketCalendarView`)
- Grille du mois, 7 colonnes, mois précédent / suivant / « Aujourd'hui ».
- N'affiche que les tickets avec une date de tournée (`ticketCalendarUtils.js::groupTicketsByDate`). Un ticket sans date n'y est pas.
- Glisser replanifie, avec « Annuler » ; tactile prévu (`TouchSensor`).
- Clic sur un jour : `CalendarQuickCreateDialog` (client, type, description), droit `sav_gerer`.
- Vide : « Aucun ticket planifié (date de tournée) ce mois-ci. » Pas de vue semaine ni de classes responsive relevées dans la partie lue.

### 2c. Fiche ticket (`TicketsPage.jsx::TicketDetailCorps`)
- Ticket : client (lecture, lien téléphone), chantier (lecture), résolu par, ouvert le, statut, type, priorité, description avec dictée.
- Équipement : choix parmi ceux du chantier, « Scanner », sous garantie.
- Suivi : technicien (droit `sav_reassign`), cause, remède, date de résolution (lecture), coût interne.
- Étiquettes et pièces jointes (`AttachmentsPanel`, plusieurs fichiers).
- Sections dépliées par défaut : Suivi client & SLA (`TicketSuiviClientPanel`), Checklist (`TicketChecklistPanel`), Feuille de maintenance (`TicketWorksheetPanel`), Actions avancées (`TicketAdvancedPanel` : suivre, réponses types, triage IA, résolutions similaires, fusion par numéro interne, opportunité CRM, prêt d'équipement), Interventions, Pièces consommées, Pièces du ticket (ajout/retrait/recyclage), Instructions, Historique avec note.
- Boutons en bas, non collants (`sticky={false}`) : Annuler le ticket (motif), Supprimer (Directeur seul, `SupprimerTicketDirecteur`), Créer un devis, Facturer, Rapport PDF, Fermer, Mettre à jour.
- Garde de brouillon non enregistré (`useDirtyGuard`). Erreurs d'action affichées dans la fiche (`actionError`, `saveError`).

## 3. `/equipements`
- Composant : `pages/sav/EquipementsPage.jsx::EquipementsPage` ; fiche `EquipementDetail`.
- Colonnes : série, produit, marque, chantier, client, statut, posé le, garantie (`GarantiePill`), partage QR.
- Filtres : recherche (série, produit, chantier, client), produit, marque, garantie, statut, réinitialiser.
- Actions : Scanner, Registre des garanties (`RegistreGarantiesDialog`), imprimer les étiquettes QR, étiquettes internes, import (selon droit).
- Fiche (tiroir) : identité (correction produit/chantier), série, date de pose, garantie, fiabilité et maintenance (`EquipementFiabilitePanel` : réparer ou remplacer, arrêts, relevés), mise au rebut confirmée, « Mettre à jour ».
- Registre : totaux de garantie par parc, chargement, erreur, vide.
- Partage QR (`features/sav/PartageQrDialog.jsx::PartageQrDialog`) : QR et adresse ; chargement et erreur présents.
- États : squelette, erreur, vide « Aucun équipement », bandeau liste périmée.
- Téléphone : tiroir `sm:max-w-lg` ; rien d'autre. Clavier : rien.

## 4. `/sav/contrats`
- Composant : `pages/sav/ContratsMaintenance.jsx::Component`.
- Vues : Tous, À venir, À renouveler, Tournée, Rentabilité (selon droit aux coûts).
- On voit : client, périodicité, prix, récurrent, début, prochaine visite, équipements couverts, visites, renouvellement, statut (`ContratStatutPill`).
- On fait : générer, créer (formulaire dans la page : client, chantier facultatif, équipements), rapport, contrat O&M (`PrestationsOmEditor`), modifier, activer.
- États : chargement (squelettes pour tournée et rentabilité) et vides présents.
- Téléphone : grilles `sm:grid-cols-2`, `lg:grid-cols-3` ; 2 tableaux simples en plus du `DataTable`. Clavier : rien.

## 5. `/sav/warranty-claims`
- Composant : `pages/sav/WarrantyClaimsPage.jsx::WarrantyClaimsPage`.
- On fait : filtrer par statut ; créer (équipement, fournisseur, référence RMA, date) ; modifier en ligne (statut, résolution, dates) ; enregistrer.
- États : chargement, vide « Aucune réclamation ».
- Téléphone : formulaire `sm:grid-cols-2` puis `lg`. Clavier : rien.

## 6. `/sav/kb`
- Composant : `pages/sav/KbArticlesPage.jsx::KbArticlesPage`.
- On voit des cartes ; on cherche, crée (titre, corps, catégorie, étiquettes), modifie.
- États : chargement, vide « Aucun article ».
- Téléphone : rien. Clavier : rien.

## 7. `/sav/problemes`
- Composant : `pages/sav/ProblemesPage.jsx::ProblemesPage`.
- On voit : regroupements suggérés, problèmes suivis, tickets liés (1 tableau).
- On fait : créer (titre), lier un ticket en tapant sa référence.
- États : chargement, vides, erreur `role=alert`. Téléphone : rien. Clavier : rien.

## 8. `/sav/alarmes`
- Composant : `pages/sav/SavAlarmesPage.jsx::SavAlarmesPage`.
- On fait : filtrer par statut ; « Créer une alarme » (code, gravité, équipement facultatif, libellé) ; acquitter ; escalader, vers un ticket existant saisi à la main ou un nouveau (`escaladerAlarme`). Créer, acquitter, escalader : responsable/admin.
- États : chargement, vide « Aucune alarme », message serveur sur erreur.
- Téléphone : `sm:grid-cols-2`. Clavier : rien.

## 9. `/sav/action-requise`
- Composant : `pages/sav/SavActionBoardPage.jsx::SavActionBoardPage`.
- 5 paniers (À répondre, À planifier, À relancer, À clôturer, Sans action), liens vers les tickets. Aucune autre action.
- États : chargement et erreur avec réessai ; panier vide « Aucun ticket. ».
- Téléphone : 1, puis `sm:2`, `lg:3`, `xl:5` colonnes. Clavier : rien.
- Charge au plus 200 tickets (`page_size`).

## 10. `/sav/sla-rapport`
- Composant : `pages/sav/SavSlaReportPage.jsx::SavSlaReportPage`.
- Indicateurs, backlog vieilli, par priorité, par technicien, Pareto des pannes, MTBF/MTTR, prévision de pièces, résumé par équipe ; export Excel.
- États : squelettes, erreur « Chargement impossible » avec réessai, vide par section.
- Téléphone : `sm:grid-cols-2/3`, `lg:grid-cols-4` ; 6 tableaux simples. Clavier : rien.

## 11. `/sav/parametres`
- Composant : `pages/sav/SavParametresPage.jsx::SavParametresPage`.
- 9 onglets : catégories de ticket, causes et remèdes, réponses types, équipes, catégories d'équipement, feuilles de maintenance, compatibilités de pièces, SLA et automatisation, service client.
- On fait : ajouter (Entrée valide, `SimpleRefListEditor`), archiver, régler interrupteurs, délais et matrice SLA par priorité, horaires ouvrés.
- États : squelettes, vides (`EmptyState`) ; lecture seule selon droit (`EnregistrerOuLectureSeule`).
- Téléphone : grilles `sm:`. Clavier : Entrée pour ajouter, rien d'autre.

## 12. `/sav/monitoring`
- Composant : `features/sav/monitoring/SavMonitoringPage.jsx::SavMonitoringPage`.
- 4 sections : abonnements de supervision, SLA de disponibilité, certificats carbone (PDF, annulation motivée), pertes catégorisées.
- États : chargement et vide (`ListeOuVide`), erreurs `role=alert`.
- Téléphone : `sm:grid-cols-4`. Clavier : rien.

## 13. Public `/suivi/:token`
- Composant : `pages/sav/TicketSuiviPage.jsx::TicketSuiviPage` (client final).
- On voit : référence, statut (ou annulé / fusionné), dernière mise à jour.
- Si résolu ou clôturé : note 5 étoiles, sous-notes si activées, commentaire, « Envoyer ma réponse ».
- États : « Chargement… » en texte, lien invalide ; pas de bouton réessayer.
- Aucun bouton pour appeler ou écrire à l'entreprise.
- Téléphone : largeur 480 px en style direct, pas de classes. Non indexé (`NoIndex`).

## 14. Public `/e/:token` (QR « signaler une panne »)
- Composant : `pages/sav/EquipementSignalerPage.jsx::EquipementSignalerPage`.
- Champs : description (obligatoire), téléphone (facultatif), une photo (facultative), champ piège anti-robot.
- La page ne charge rien à l'ouverture : elle ne dit pas quel équipement est concerné ; un lien invalide n'apparaît qu'après l'envoi.
- États : succès avec référence, renvoi déjà reçu, erreur photo, introuvable ; garde de navigation.
- Téléphone : largeur 480 px ; champs `tel` et photo. Clavier : rien. Pas de `NoIndex` relevé.

## Non vérifié
- Rien n'a été vu à l'écran (ni rendu, ni téléphone réel).
- Les droits bouton par bouton des écrans 3 à 7 et 10 à 12 n'ont pas été relevés en détail.
