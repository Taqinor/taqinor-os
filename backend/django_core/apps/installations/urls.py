from django.urls import path, include

from apps.stock.chantiers_tus import RouteurQuiTait

from .views.commissioning import (
    CreerAccesClientView, ModifierReserveView, PhotoReserveView, RecettePompageViewSet,
    RemiseClientView, RetirerReserveView)
from .views.confirmation_pose import ConfirmationDatePoseView, ConfirmationsDatePoseView  # ACHT1902
from .views.prochaine_nouvelle import ProchaineNouvelleView
from .views.changement_client import ChangementClientView  # D-CHL5-94
from .views.chantier_synthese import NouvelleDonneeView  # ACHT1904 (S7)
from .views.depot_as_built import DepotAsBuiltView
from .views.fichiers_reserves import (
    PhotoReserveChantierView, PhotoReserveInterventionView, PlaqueSerieView, SonReserveChantierView,
)
from .views.gps_tracking import InterventionPresenceView
from .views.promesses import LibererPromesseView, ReserverPromesseView
from .views.demande_au_bureau import DemanderAuBureauView
from .views.photos_client import (  # ACHT1903
    PhotoInterventionView, PhotosClientChantierView, PhotosClientInterventionView,
    RelirePhotoClientView, SonMemoInterventionView,
)
from .views.recurrence_intervention import RecurrenceInterventionViewSet  # ACEL46

from .views import (
    InstallationViewSet, InterventionViewSet, TypeInterventionViewSet,
    CommissioningRecordViewSet, StageModeleViewSet,
    ChecklistTemplateViewSet, ChecklistEtapeModeleViewSet, ShotListSlotViewSet,
    SafetyChecklistSlotViewSet,
    FicheInterventionTemplateViewSet, FicheInterventionChampViewSet,
    FieldSyncView,
    ProjetViewSet, ProjetTacheViewSet, ProjetChantierViewSet,
    ProjetDevisViewSet, ProjetTicketViewSet,
    BudgetProjetViewSet, BudgetEngagementViewSet,
    EquipeViewSet,
    SousTraitantViewSet,
    DemandeAchatViewSet,
    DemandeAchatLigneViewSet,
    RegleApprobationAchatViewSet,
    SeuilApprobationBCFViewSet,
    ApprobationBCFViewSet,
    ControleBudgetaireCommandeView,
    CommandeCadreViewSet,
    CommandeCadreLigneViewSet,
    AppelCommandeViewSet,
    DossierImportViewSet,
    FraisImportViewSet,
    LandedCostLigneViewSet,
    ReceptionNonFactureeViewSet,
    ContratPrixFournisseurViewSet,
    ContratPrixLigneViewSet,
    BinLocationViewSet,
    BinAffectationViewSet,
    CategorieStockageViewSet,
    RegleRangementViewSet,
    PutAwayViewSet,
    PickListViewSet,
    PickListLigneViewSet,
    ColisViewSet,
    ColisLigneViewSet,
    SerieEntrepotViewSet,
    SessionComptageViewSet,
    ComptageLigneViewSet,
    DemandeTransfertViewSet,
    RegleReapproViewSet,
    MaterielConsigneViewSet,
    KitViewSet,
    KitComposantViewSet,
    OrdreAssemblageViewSet,
    OrdreAssemblageLigneViewSet,
    OrdreDemontageViewSet,
    OrdreDemontageLigneViewSet,
    ControleQualiteModeleViewSet,
    EtapeAssemblageViewSet,
    LivraisonViewSet,
    LivraisonLigneViewSet,
    PreuveLivraisonViewSet,
    TransporteurViewSet,
    TourneeLivraisonView,
    RetourMaterielViewSet,
    RetourMaterielLigneViewSet,
    RetourLivraisonViewSet,
    RetourLivraisonLigneViewSet,
    LotPrelevementViewSet,
    GpsConsentRecordViewSet,
    PositionTechnicienViewSet,
    GeofenceAlertViewSet,
)
from .views_meteo import meteo_terrain

router = RouteurQuiTait()
router.register(r'chantiers', InstallationViewSet)
router.register(r'interventions', InterventionViewSet)
router.register(r'types-intervention', TypeInterventionViewSet)
router.register(r'recettes-commissioning', CommissioningRecordViewSet)
# AGR608 — recette pompage (PATCH ; création via chantiers/{id}/recette-pompage/).
router.register(r'recettes-pompage', RecettePompageViewSet)
router.register(r'etapes-chantier', StageModeleViewSet)
router.register(r'checklist-templates', ChecklistTemplateViewSet)
router.register(r'checklist-etapes', ChecklistEtapeModeleViewSet)
router.register(r'shotlist-slots', ShotListSlotViewSet)
router.register(r'fiche-intervention-templates', FicheInterventionTemplateViewSet)
router.register(r'fiche-intervention-champs', FicheInterventionChampViewSet)
router.register(r'consignes-securite', SafetyChecklistSlotViewSet)
router.register(r'programmes', ProjetViewSet)
router.register(r'programme-taches', ProjetTacheViewSet)
router.register(r'programme-chantiers', ProjetChantierViewSet)
router.register(r'programme-devis', ProjetDevisViewSet)
router.register(r'programme-tickets', ProjetTicketViewSet)
router.register(r'programme-budgets', BudgetProjetViewSet)
router.register(r'programme-engagements', BudgetEngagementViewSet)
router.register(r'equipes', EquipeViewSet)
router.register(r'recurrences-intervention', RecurrenceInterventionViewSet)  # ACEL46
# DC34 — annuaire des sous-traitants (référentiel UNIFIÉ, consommé aussi par
# btp_chantier et gestion_projet) : ViewSet façade au-dessus de stock
# (Fournisseur type=service) sans queryset propre → basename explicite requis.
router.register(r'sous-traitants', SousTraitantViewSet,
                basename='soustraitant')
router.register(r'demandes-achat', DemandeAchatViewSet)
router.register(r'demandes-achat-lignes', DemandeAchatLigneViewSet)
# NTP2P2 — règles d'approbation des demandes d'achat (seuil + périmètre).
router.register(r'regles-approbation-achat', RegleApprobationAchatViewSet)
router.register(r'seuils-approbation-bcf', SeuilApprobationBCFViewSet)
router.register(r'approbations-bcf', ApprobationBCFViewSet)
router.register(r'commandes-cadre', CommandeCadreViewSet)
router.register(r'commandes-cadre-lignes', CommandeCadreLigneViewSet)
router.register(r'appels-commande', AppelCommandeViewSet)
router.register(r'dossiers-import', DossierImportViewSet)
router.register(r'frais-import', FraisImportViewSet)
router.register(r'landed-cost-lignes', LandedCostLigneViewSet)
router.register(r'receptions-non-facturees', ReceptionNonFactureeViewSet)
router.register(r'contrats-prix-fournisseur', ContratPrixFournisseurViewSet)
router.register(r'contrats-prix-lignes', ContratPrixLigneViewSet)
router.register(r'bin-locations', BinLocationViewSet)
router.register(r'bin-affectations', BinAffectationViewSet)
router.register(r'categories-stockage', CategorieStockageViewSet)
router.register(r'regles-rangement', RegleRangementViewSet)
router.register(r'putaways', PutAwayViewSet)
router.register(r'pick-lists', PickListViewSet)
router.register(r'pick-list-lignes', PickListLigneViewSet)
router.register(r'colis', ColisViewSet)
router.register(r'colis-lignes', ColisLigneViewSet)
router.register(r'series-entrepot', SerieEntrepotViewSet)
router.register(r'sessions-comptage', SessionComptageViewSet)
router.register(r'comptage-lignes', ComptageLigneViewSet)
router.register(r'demandes-transfert', DemandeTransfertViewSet)
router.register(r'regles-reappro', RegleReapproViewSet)
router.register(r'materiels-consignes', MaterielConsigneViewSet)
router.register(r'kits', KitViewSet)
router.register(r'kit-composants', KitComposantViewSet)
router.register(r'ordres-assemblage', OrdreAssemblageViewSet)
router.register(r'ordre-assemblage-lignes', OrdreAssemblageLigneViewSet)
router.register(r'ordres-demontage', OrdreDemontageViewSet)
router.register(r'ordre-demontage-lignes', OrdreDemontageLigneViewSet)
router.register(r'controle-qualite-modeles', ControleQualiteModeleViewSet)
router.register(r'etapes-assemblage', EtapeAssemblageViewSet)
router.register(r'livraisons', LivraisonViewSet)
router.register(r'livraison-lignes', LivraisonLigneViewSet)
router.register(r'preuves-livraison', PreuveLivraisonViewSet)
router.register(r'transporteurs', TransporteurViewSet)
router.register(r'retours-materiel', RetourMaterielViewSet)
router.register(r'retour-materiel-lignes', RetourMaterielLigneViewSet)
router.register(r'retours-livraison', RetourLivraisonViewSet)
router.register(r'retour-livraison-lignes', RetourLivraisonLigneViewSet)
router.register(r'lots-prelevement', LotPrelevementViewSet)
# XFSM23 — consentement GPS + positions live + alertes géofence.
router.register(r'gps-consentements', GpsConsentRecordViewSet)
router.register(r'positions-techniciens', PositionTechnicienViewSet,
                basename='positiontechnicien')
router.register(r'geofence-alertes', GeofenceAlertViewSet,
                basename='geofencealert')

urlpatterns = [
    # NTMOB21 — météo terrain du jour (Open-Meteo, cache serveur 1 h),
    # purement informative pour « Ma journée ».
    path('meteo/', meteo_terrain, name='installations-meteo-terrain'),
    # N91/F21 — synchro idempotente de la capture terrain hors-ligne.
    path('sync/', FieldSyncView.as_view(), name='installations-field-sync'),
    # FG313 — contrôle budgétaire consultatif avant commande.
    path('controle-budgetaire/', ControleBudgetaireCommandeView.as_view(),
         name='installations-controle-budgetaire'),
    # FG332 — tournée de livraison optimisée pour un jour (consultatif).
    path('tournee-livraison/', TourneeLivraisonView.as_view(),
         name='installations-tournee-livraison'),
    # Revue chantier 26/10/2026 — temps passé sur site d'une intervention,
    # calculé serveur à partir des positions GPS (contrat
    # contract_samples/intervention_presence.json). Avant le routeur.
    path('interventions/<int:pk>/presence/', InterventionPresenceView.as_view(),
         name='installations-intervention-presence'),
    # ACHT1528 — retirer une réserve saisie par erreur (marquée, jamais
    # effacée ; contrat chantier_reserve_retirer.json). Avant le routeur.
    path('chantiers/<int:pk>/reserves/<int:rid>/retirer/', RetirerReserveView.as_view(),
         name='installations-reserve-retirer'),
    # RC7-3 — corriger le texte et la gravité d'une réserve ouverte (contrat
    # chantier_reserve_modifier.json).
    path('chantiers/<int:pk>/reserves/<int:rid>/modifier/', ModifierReserveView.as_view(),
         name='installations-reserve-modifier'),
    # ACHT1509 — joindre une photo du chantier à une réserve.
    path('chantiers/<int:pk>/reserves/<int:rid>/photo/', PhotoReserveView.as_view(),
         name='installations-reserve-photo'),
    # Lot 4 — cocher une pièce remise au client (contrat chantier_remise_client.json).
    path('chantiers/<int:pk>/remise-client/', RemiseClientView.as_view(),
         name='installations-remise-client'),
    # D-CHL5-46 — créer l'accès du client à son espace (contrat chantier_acces_client.json).
    path('chantiers/<int:pk>/acces-client/', CreerAccesClientView.as_view(),
         name='installations-acces-client'),
    # D-CHL5-94 — ce qui suit si le client change (contrat chantier_changement_client.json).
    path('chantiers/<int:pk>/changement-client/', ChangementClientView.as_view(),
         name='installations-changement-client'),
    # Déposer le dossier as-built (contrat chantier_dossier_as_built.json).
    path('chantiers/<int:pk>/dossier-as-built/', DepotAsBuiltView.as_view(),
         name='installations-dossier-as-built'),
    # Les fichiers d'une réserve et d'un relevé, dans la portée de leur fiche.
    path('chantiers/<int:pk>/reserves/<int:rid>/photo/fichier/',
         PhotoReserveChantierView.as_view(), name='installations-reserve-photo-fichier'),
    path('chantiers/<int:pk>/reserves/<int:rid>/memos/<int:memo_id>/fichier/',
         SonReserveChantierView.as_view(), name='installations-reserve-memo-fichier'),
    path('interventions/<int:pk>/reserves/<int:rid>/photo/fichier/',
         PhotoReserveInterventionView.as_view(),
         name='installations-intervention-reserve-photo-fichier'),
    path('interventions/<int:pk>/serials/<int:sid>/plaque/fichier/',
         PlaqueSerieView.as_view(), name='installations-intervention-plaque-fichier'),
    # ACHT1902 — confirmation de la date de pose par le client (contrat
    # contract_samples/chantier_confirmation_date_pose.json). Avant le routeur.
    path('chantiers/confirmations-date-pose/', ConfirmationsDatePoseView.as_view(),
         name='installations-confirmations-date-pose'),
    path('chantiers/<int:pk>/confirmation-date-pose/', ConfirmationDatePoseView.as_view(),
         name='installations-confirmation-date-pose'),
    path('chantiers/<int:pk>/prochaine-nouvelle/', ProchaineNouvelleView.as_view(),  # PT-12
         name='installations-prochaine-nouvelle'),
    # ACHT1903 — trois photos pour le client : le technicien choisit, le
    # bureau relit (contrat contract_samples/intervention_photos_client.json).
    path('interventions/<int:pk>/photos-client/', PhotosClientInterventionView.as_view(),
         name='installations-intervention-photos-client'),
    path('interventions/<int:pk>/photos/<int:photo_id>/fichier/',
         PhotoInterventionView.as_view(), name='installations-intervention-photo-fichier'),
    path('interventions/<int:pk>/memos/<int:memo_id>/fichier/',  # P49-01
         SonMemoInterventionView.as_view(), name='installations-intervention-memo-fichier'),
    path('chantiers/<int:pk>/photos-client/', PhotosClientChantierView.as_view(),
         name='installations-chantier-photos-client'),
    path('chantiers/<int:pk>/photos-client/<int:photo_id>/relire/',
         RelirePhotoClientView.as_view(), name='installations-chantier-photo-client-relire'),
    # ACHT1904 (S7) — « Donner des nouvelles » enregistre le geste : la ligne
    # « client sans nouvelle » d'« Aujourd'hui » disparaît. Avant le routeur.
    path('chantiers/<int:pk>/nouvelle-donnee/', NouvelleDonneeView.as_view(),
         name='installations-chantier-nouvelle-donnee'),
    path('chantiers/<int:pk>/promesses/liberer/', LibererPromesseView.as_view()),
    path('chantiers/<int:pk>/promesses/reserver/', ReserverPromesseView.as_view()),
    path('demandes-achat/demander/', DemanderAuBureauView.as_view(),
         name='installations-demander-au-bureau'),
    path('', include(router.urls)),
]
