from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    ProduitViewSet, CategorieViewSet, FournisseurViewSet,
    MouvementStockViewSet, MarqueViewSet, BonCommandeFournisseurViewSet,
    EmplacementStockViewSet, TransfertStockViewSet, PrixFournisseurViewSet,
    RetourFournisseurViewSet, ReceptionFournisseurViewSet,
    FactureFournisseurViewSet, PaiementFournisseurViewSet,
    InventaireSessionViewSet, KitProduitViewSet,
    FicheTechniqueViewSet,
    DocumentConformiteFournisseurViewSet, AchatsParametresViewSet,
    ToleranceRapprochementCategorieViewSet,
    ContactFournisseurViewSet, CategorieFournisseurViewSet,
    AcompteFournisseurViewSet, AvoirFournisseurViewSet,
    LotEntrepotViewSet, InventaireAnnuelViewSet, RevalorisationStockViewSet,
    ConditionnementProduitViewSet, ModeleBonCommandeFournisseurViewSet,
    NomenclatureCodeBarresViewSet, RegleCodeBarresViewSet,
    CatalogueAchatViewSet,
    BudgetDepartementViewSet, EngagementBudgetViewSet,
    DossierOnboardingFournisseurViewSet, DocumentFournisseurViewSet,
    VaguePickingViewSet, UniteLogistiqueViewSet, QuaiViewSet,
    RendezVousTransporteurViewSet, ExpeditionTransporteurViewSet,
    PlanComptageTournantViewSet, AlerteRappelViewSet,
    PortailTiersTokenViewSet, RetourClientViewSet,
    MouvementRebutViewSet, PlanChargementViewSet, BlocageQualiteViewSet,
    entrepot_productivite_view, entrepot_pertes_view,
    reslotting_suggestions_view, casiers_etiquettes_pdf_view,
    scanner_resoudre_view, scanner_mouvement_view,
    entrepot_cockpit_view, simuler_capacite_view, zones_surcapacite_view,
    tache_retour_view, PlanEchantillonnageViewSet,
    CompatibiliteHazmatCasierViewSet, historique_casier_view,
    SeuilReapproCasierViewSet, TacheReapproInterneViewSet,
    casiers_a_reapprovisionner_view, scanner_retour_fournisseur_view,
    IncidentQualiteFournisseurViewSet, DepotConsignationViewSet,
    AccordRFAFournisseurViewSet, catalogue_b2b_view,
    parametres_negoce_view, ProfilSaisonnierViewSet,
    tableau_bord_achats_view,
)

from .views.lieux import LieuView, LieuxView
from .views.negoce import NiveauxStockAssistantView  # STK3 (copilote vague 2)
from .views.aujourdhui import AujourdhuiStockView
from .views.propositions import PasCetteFoisView, SeuilsView
from .views.journal import BonDePoseView, JournalStockView
from .views.a_charger import AChargerView, PreparerChargementView
from .views.a_verifier import PointsAVerifierView, ReglerPointView
from .views.demarrage import AnnulerImportView, DemarrageView, EtapeDemarrageView, ImportDemarrageView
from .views.panneau_par_defaut import (  # D-ACAL-169
    DefinirPanneauParDefautView, PanneauParDefautView, RetirerPanneauParDefautView,
)
from .views.abimes_reception import AbimeReceptionViewSet
from .views.gestes import (
    AnnulerGesteView, AnnulerMouvementView, ARendreGestesView, BilanGestesView, ChargerGesteView, GestesView,
    EchangerNumeroView, FriseSerieView, GesteView, RendreGesteView, SortirGesteView,
)

router = DefaultRouter()
router.register(r'produits', ProduitViewSet)
router.register(r'categories', CategorieViewSet)
router.register(r'fournisseurs', FournisseurViewSet)
router.register(r'mouvements', MouvementStockViewSet)
router.register(r'marques', MarqueViewSet)
router.register(r'bons-commande-fournisseur', BonCommandeFournisseurViewSet)
router.register(r'emplacements', EmplacementStockViewSet)
router.register(r'transferts', TransfertStockViewSet)
router.register(r'prix-fournisseurs', PrixFournisseurViewSet)
router.register(r'retours-fournisseur', RetourFournisseurViewSet)
router.register(r'receptions-fournisseur', ReceptionFournisseurViewSet)
router.register(r'factures-fournisseur', FactureFournisseurViewSet)
router.register(r'paiements-fournisseur', PaiementFournisseurViewSet)
router.register(r'inventaire-sessions', InventaireSessionViewSet)
router.register(r'kits', KitProduitViewSet)
router.register(r'fiches-techniques', FicheTechniqueViewSet)
router.register(
    r'documents-conformite-fournisseur', DocumentConformiteFournisseurViewSet)
router.register(
    r'achats-parametres', AchatsParametresViewSet,
    basename='achats-parametres')
# NTP2P9 — grille éditable des tolérances de rapprochement par catégorie.
router.register(
    r'tolerances-rapprochement-categorie',
    ToleranceRapprochementCategorieViewSet)
router.register(r'contacts-fournisseur', ContactFournisseurViewSet)
router.register(r'categories-fournisseur', CategorieFournisseurViewSet)
router.register(r'acomptes-fournisseur', AcompteFournisseurViewSet)
router.register(r'avoirs-fournisseur', AvoirFournisseurViewSet)
router.register(r'lots-entrepot', LotEntrepotViewSet)
router.register(r'inventaires-annuels', InventaireAnnuelViewSet)
router.register(r'revalorisations-stock', RevalorisationStockViewSet)
router.register(r'conditionnements', ConditionnementProduitViewSet)
router.register(r'modeles-bcf', ModeleBonCommandeFournisseurViewSet)
router.register(
    r'nomenclatures-code-barres', NomenclatureCodeBarresViewSet)
router.register(r'regles-code-barres', RegleCodeBarresViewSet)
# NTP2P3 — catalogue interne d'achat (lecture seule, sans prix de vente).
router.register(
    r'catalogue-achat', CatalogueAchatViewSet, basename='catalogue-achat')
# NTP2P4 — budgets d'engagement par département + engagements (lecture seule).
router.register(r'budgets-departement', BudgetDepartementViewSet)
router.register(r'engagements-budget', EngagementBudgetViewSet)
# NTP2P7 — onboarding fournisseur : dossier + pièces légales (MinIO).
router.register(
    r'dossiers-onboarding-fournisseur', DossierOnboardingFournisseurViewSet)
router.register(r'documents-fournisseur', DocumentFournisseurViewSet)
# -- Groupe NTWMS -- couche ENTREPOT --
router.register(r'vagues-picking', VaguePickingViewSet)
router.register(r'unites-logistiques', UniteLogistiqueViewSet)
router.register(r'quais', QuaiViewSet)
router.register(r'rendez-vous-transporteur', RendezVousTransporteurViewSet)
router.register(r'expeditions', ExpeditionTransporteurViewSet)
router.register(
    r'plans-comptage-tournant', PlanComptageTournantViewSet)
router.register(r'alertes-rappel', AlerteRappelViewSet)
router.register(r'portails-tiers', PortailTiersTokenViewSet)
router.register(r'retours-client', RetourClientViewSet)
router.register(r'mouvements-rebut', MouvementRebutViewSet)
router.register(r'plans-chargement', PlanChargementViewSet)
router.register(r'blocages-qualite', BlocageQualiteViewSet)
# NTWMS34 - plans d'echantillonnage du controle qualite a reception.
router.register(r'plans-echantillonnage', PlanEchantillonnageViewSet)
# NTWMS38 - casiers autorises par classe de danger (batteries lithium...).
router.register(r'casiers-hazmat', CompatibiliteHazmatCasierViewSet)
# NTWMS40 - seuils de reappro par casier picking + taches de reappro interne.
router.register(r'seuils-reappro-casier', SeuilReapproCasierViewSet)
router.register(r'taches-reappro-interne', TacheReapproInterneViewSet)
# NTSCM9 - incidents qualite fournisseur.
router.register(
    r'incidents-qualite-fournisseur', IncidentQualiteFournisseurViewSet)
# NTDST3 - depots de consignation chez les clients (depot-vente).
router.register(r'consignations', DepotConsignationViewSet)
# NTDST5 - accords de remise arriere (RFA) fournisseur.
router.register(r'accords-rfa-fournisseur', AccordRFAFournisseurViewSet)
router.register(r'profils-saisonniers', ProfilSaisonnierViewSet)

urlpatterns = [
    path('series/frise/', FriseSerieView.as_view(), name='stock-series-frise'),
    path('gestes/charger/', ChargerGesteView.as_view(), name='stock-gestes-charger'),
    path('gestes/rendre/', RendreGesteView.as_view(), name='stock-gestes-rendre'),
    path('gestes/sortir/', SortirGesteView.as_view(), name='stock-gestes-sortir'),
    path('gestes/echanger-numero/', EchangerNumeroView.as_view(), name='stock-gestes-echanger-numero'),
    path('gestes/bilan/', BilanGestesView.as_view(), name='stock-gestes-bilan'),
    path('gestes/a-rendre/', ARendreGestesView.as_view(), name='stock-gestes-a-rendre'),
    path('gestes/<int:pk>/annuler/', AnnulerGesteView.as_view(), name='stock-geste-annuler'),
    path('mouvements/<int:pk>/annuler/', AnnulerMouvementView.as_view(), name='stock-mouvement-annuler'),
    path('gestes/<int:pk>/', GesteView.as_view(), name='stock-geste'),
    path('gestes/', GestesView.as_view(), name='stock-gestes'),
    # ASTK233 - les routes publiques quai-checkin et tiers/<token>/solde ne
    # vivent plus ici : survivant unique = public_urls.py
    # (/api/django/public/stock/...).
    # NTWMS18 - productivite entrepot par operateur (responsable/admin).
    # L'endpoint vit dans `stock` (et non dans `reporting`) : cette lane ne
    # possede que l'app stock -- la donnee et sa garde restent au meme endroit.
    path('entrepot/productivite/', entrepot_productivite_view,
         name='stock-entrepot-productivite'),
    # NTWMS24 - valeur des pertes par motif (responsable/admin).
    path('entrepot/pertes/', entrepot_pertes_view,
         name='stock-entrepot-pertes'),
    # NTWMS30 - suggestions de reslotting (lecture seule, aucune action auto).
    path('reslotting-suggestions/', reslotting_suggestions_view,
         name='stock-reslotting-suggestions'),
    # NTWMS32 - planche d'etiquettes de casier a coller en rayonnage.
    path('casiers/etiquettes-pdf/', casiers_etiquettes_pdf_view,
         name='stock-casiers-etiquettes-pdf'),
    # NTWMS29 - cockpit entrepot (zones, vagues en retard, comptages dus,
    # expeditions du jour, lots proches de peremption) en UNE requete.
    path('entrepot/cockpit/', entrepot_cockpit_view,
         name='stock-entrepot-cockpit'),
    # NTWMS42 - zones qui franchissent le seuil de remplissage (alerte passive).
    path('entrepot/alertes-surcapacite/', zones_surcapacite_view,
         name='stock-entrepot-alertes-surcapacite'),
    # NTWMS33 - simulateur what-if de capacite d'une zone.
    path('simuler-capacite/', simuler_capacite_view,
         name='stock-simuler-capacite'),
    # NTWMS36 - interleaving : tache de prelevement sur le trajet retour.
    path('tache-retour/', tache_retour_view, name='stock-tache-retour'),
    path('journal/', JournalStockView.as_view(), name='stock-journal'),
    path('bon-de-pose/', BonDePoseView.as_view(), name='stock-bon-de-pose'),
    path('aujourdhui/', AujourdhuiStockView.as_view(), name='stock-aujourdhui'),
    # headless: écran Démarrage (étape Seuils) construit par une autre session (ASTK296)
    path('seuils/', SeuilsView.as_view(), name='stock-seuils'),
    # headless: ligne « Pas cette fois » de l'écran Achats, construit ailleurs (ASTK293)
    path('propositions/<int:produit_id>/pas-cette-fois/', PasCetteFoisView.as_view(),
         name='stock-proposition-ecarter'),
    # NTDST18 - catalogue B2B temps reel resolu pour un client (jamais de
    # prix d'achat) : donnee du futur portail client, pas d'ecran public ici.
    # headless: donnee du futur portail client B2B, aucun ecran ERP en face
    path('catalogue-b2b/', catalogue_b2b_view, name='stock-catalogue-b2b'),
    # NTDST30 - parametres negoce de la societe (singleton, GET/PATCH).
    path('parametres-negoce/', parametres_negoce_view,
         name='stock-parametres-negoce'),
    # NTWMS40 - casiers picking sous leur seuil (GET) + generation (POST).
    path('casiers-a-reapprovisionner/', casiers_a_reapprovisionner_view,
         name='stock-casiers-a-reapprovisionner'),
    # NTWMS39 - journal d'un casier (creation/modification/archivage).
    path('casiers/<int:bin_id>/historique/', historique_casier_view,
         name='stock-casier-historique'),
    # NTWMS5 - poste scanner mobile (resolution universelle + mouvement scanne).
    path('scanner/resoudre/', scanner_resoudre_view,
         name='stock-scanner-resoudre'),
    path('scanner/mouvement/', scanner_mouvement_view,
         name='stock-scanner-mouvement'),
    # NTWMS41 - mode « Retour fournisseur » du poste scanner (pre-remplissage).
    path('scanner/retour-fournisseur/', scanner_retour_fournisseur_view,
         name='stock-scanner-retour-fournisseur'),
    # ASTK279 - les lieux (dépôt, camionnettes) et leur dernier comptage.
    path('lieux/', LieuxView.as_view(), name='stock-lieux'),
    path('lieux/<int:pk>/', LieuView.as_view(), name='stock-lieu'),
    # NTP2P17 - dashboard spend management (budgets/top fournisseurs/delais/
    # exceptions 3 voies/notes de frais en attente), lecture seule.
    path('tableau-bord-achats/', tableau_bord_achats_view,
         name='stock-tableau-bord-achats'),
    # Copilote vague 2 (STK3) — niveaux de stock lus par l'assistant (contrat
    # ``assistant_niveaux.json``).
    # headless: lecture servie à l'assistant (relais FastAPI), aucun écran ERP
    path('assistant/niveaux/', NiveauxStockAssistantView.as_view(),
         name='stock-assistant-niveaux'),
    # D-ACAL-169 — LE panneau par défaut de la société (contrat
    # ``panneau_par_defaut.json``) : lecture pour tout le stock, désignation
    # par un responsable. Hors ProduitViewSet (views/produit.py ne grossit
    # plus) ; posées AVANT le routeur.
    path('panneau-par-defaut/', PanneauParDefautView.as_view(),
         name='stock-panneau-par-defaut'),
    path('produits/<int:pk>/definir-panneau-par-defaut/',
         DefinirPanneauParDefautView.as_view(),
         name='stock-produit-definir-panneau-par-defaut'),
    path('produits/<int:pk>/retirer-panneau-par-defaut/',
         RetirerPanneauParDefautView.as_view(),
         name='stock-produit-retirer-panneau-par-defaut'),
    path('gestes/a-charger/', AChargerView.as_view(), name='stock-a-charger'),
    path('gestes/preparer/', PreparerChargementView.as_view(), name='stock-preparer-chargement'),
    path('abimes-reception/', AbimeReceptionViewSet.as_view({'get': 'list'})),
    path('abimes-reception/<int:pk>/regler/', AbimeReceptionViewSet.as_view({'post': 'regler'})),
    path('a-verifier/', PointsAVerifierView.as_view(), name='stock-a-verifier'),
    path('a-verifier/<int:pk>/regler/', ReglerPointView.as_view(), name='stock-a-verifier-regler'),
    path('demarrage/', DemarrageView.as_view(), name='stock-demarrage'),
    path('demarrage/import/', ImportDemarrageView.as_view(), name='stock-demarrage-import'),
    path('demarrage/imports/<int:pk>/annuler/', AnnulerImportView.as_view(), name='stock-demarrage-annuler'),
    path('demarrage/etapes/<str:cle>/', EtapeDemarrageView.as_view(), name='stock-demarrage-etape'),
    path('', include(router.urls)),
]
