from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AclGedViewSet,
    AnnotationDocumentViewSet, ArchivageLegalViewSet, CabinetViewSet,
    ChampSignatureViewSet, CoffreViewSet, DemandeApprobationViewSet,
    DemandeDispositionViewSet, DemandeDocumentViewSet,
    DemandeSignatureDocumentViewSet,
    DepotPublicViewSet, DocumentLienViewSet, DocumentTagAssignmentViewSet,
    DocumentTagViewSet, DocumentVersionViewSet, DocumentViewSet,
    ExigenceDossierViewSet, FolderViewSet, JournalAccesViewSet,
    LegalHoldViewSet, LotEnvoiViewSet, ModeleDocumentViewSet, PartageGedViewSet,
    PlanificationDocumentViewSet, PolitiqueRetentionViewSet,
    QuotaStockageViewSet, RegleAclMetadonneeViewSet,
    RegleApprobationGedViewSet, RegleDossierViewSet, RoleSignataireViewSet,
    RoutageDocumentaireViewSet, SignataireDemandeViewSet,
    TamponSocieteViewSet, TypeChampSignatureViewSet,
    ValidationOcrDocumentViewSet, VueGedEnregistreeViewSet,
    analytique_ged, mes_favoris, mes_recents, public_depot, public_partage,
    public_signataire, public_signature, verifier_certificat,
)
from .views import (  # ADOC67 — aperçu du document à signer par jeton.
    public_signataire_document, public_signature_document,
)
from .vues_demandes import DemandesDePieces, annuler_demande_de_piece
from .vues_outils import outils
from .vues_pieces import (
    aucune_fiche, document_deja_la, documents_a_classer, pieces_attendues_de_la_fiche, pieces_fiche, recherche_pieces,
)
from .vignettes import vignette
from .vues_publiques import public_partage_infos
from .vues_signature import preuve_de_signature

router = DefaultRouter()
router.register(r'acls', AclGedViewSet)
router.register(r'cabinets', CabinetViewSet)
router.register(r'coffres', CoffreViewSet)
router.register(r'dossiers', FolderViewSet)
router.register(r'documents', DocumentViewSet)
router.register(r'versions', DocumentVersionViewSet)
router.register(r'liens', DocumentLienViewSet)
router.register(r'tags', DocumentTagViewSet)
router.register(r'tag-assignments', DocumentTagAssignmentViewSet)
router.register(r'demandes-approbation', DemandeApprobationViewSet)
router.register(r'partages', PartageGedViewSet)
router.register(r'politiques-retention', PolitiqueRetentionViewSet)
router.register(r'archivages-legaux', ArchivageLegalViewSet)
router.register(r'legal-holds', LegalHoldViewSet)
router.register(r'modeles-document', ModeleDocumentViewSet)
router.register(r'demandes-signature', DemandeSignatureDocumentViewSet)
router.register(r'signataires-demande', SignataireDemandeViewSet)
router.register(r'roles-signataire', RoleSignataireViewSet)
router.register(r'champs-signature', ChampSignatureViewSet)
router.register(r'types-champ-signature', TypeChampSignatureViewSet)
router.register(r'routages-documentaires', RoutageDocumentaireViewSet)
router.register(r'vues', VueGedEnregistreeViewSet)
router.register(r'journal-acces', JournalAccesViewSet)
router.register(r'quotas-stockage', QuotaStockageViewSet)
router.register(r'depots-publics', DepotPublicViewSet)
router.register(r'exigences-dossier', ExigenceDossierViewSet)
router.register(r'demandes-document', DemandeDocumentViewSet)
router.register(r'validations-ocr', ValidationOcrDocumentViewSet)
router.register(r'annotations', AnnotationDocumentViewSet)
router.register(r'tampons-societe', TamponSocieteViewSet)
router.register(r'regles-dossier', RegleDossierViewSet)
router.register(r'regles-approbation', RegleApprobationGedViewSet)
router.register(r'regles-acl-metadonnee', RegleAclMetadonneeViewSet)
router.register(r'demandes-disposition', DemandeDispositionViewSet)
router.register(r'lots-envoi', LotEnvoiViewSet)
router.register(r'planifications', PlanificationDocumentViewSet)

urlpatterns = [
    path('vignettes/piece/<int:pk>/', vignette, {'source': 'piece'}, name='ged-vignette-piece'),
    path('vignettes/document/<int:pk>/', vignette, {'source': 'document'}, name='ged-vignette-document'),
    path('outils/', outils, name='ged-outils'),
    path('pieces/', pieces_fiche, name='ged-pieces-fiche'),
    path('pieces/attendues/', pieces_attendues_de_la_fiche, name='ged-pieces-attendues'),
    path('pieces/demandes/', DemandesDePieces.as_view(), name='ged-pieces-demandes'),
    path('pieces/demandes/<int:pk>/annuler/', annuler_demande_de_piece, name='ged-pieces-demande-annuler'),
    path('pieces/a-classer/', documents_a_classer, name='ged-pieces-a-classer'),
    path('pieces/a-classer/<int:pk>/aucune-fiche/', aucune_fiche, name='ged-pieces-aucune-fiche'),
    path('pieces/deja-la/', document_deja_la, name='ged-pieces-deja-la'),
    path('pieces/recherche/', recherche_pieces, name='ged-pieces-recherche'),
    path('demandes-signature/<int:pk>/preuve/', preuve_de_signature, name='ged-preuve-de-signature'),
    # GED20 — accès PUBLIC (sans login) à un document par jeton de partage.
    # AUTHENTIFIÉ UNIQUEMENT PAR LE JETON : déclaré AVANT le routeur pour ne
    # jamais être capté par une route authentifiée (le préfixe `public/` est
    # distinct des routes du routeur). AllowAny est posé sur la vue elle-même.
    # headless: document ouvert par un lien de partage tokenise, hors ERP
    path('public/<str:token>/', public_partage, name='ged-public-partage'),
    # DT-16 — qui envoie quoi, lu par la page avant d'ouvrir le fichier.
    path('public/<str:token>/infos/', public_partage_infos,
         name='ged-public-partage-infos'),
    # XGED7 — lien public de DÉPÔT (upload-request), symétrique de GED20.
    path('depot/<str:token>/', public_depot, name='ged-public-depot'),
    # XGED1 — cérémonie de signature PUBLIQUE (sans login), résolue par jeton
    # uniquement. Déclarée avant le routeur pour ne jamais être captée par une
    # route authentifiée.
    path('signature/<str:token>/', public_signature, name='ged-public-signature'),
    # ADOC67 — aperçu du document à signer PAR LE JETON (AllowAny, noindex).
    path('signature/<str:token>/document/', public_signature_document,
         name='ged-public-signature-document'),
    path('signataire/<str:token>/document/', public_signataire_document,
         name='ged-public-signataire-document'),
    # XGED2 — cérémonie publique d'UN destinataire du circuit multi-signataires
    # (jeton propre au signataire, distinct du jeton de la demande globale).
    path('signataire/<str:token>/', public_signataire,
         name='ged-public-signataire'),
    # NTDOC10 — vérification PUBLIQUE en lecture seule d'une empreinte de
    # certificat de complétion (QR du certificat). Déclarée avant le routeur,
    # même précaution que les autres routes publiques.
    path('verifier-certificat/<str:empreinte>/', verifier_certificat,
         name='ged-verifier-certificat'),
    # XGED26 — analytique workflow & signature (authentifié, gestion/admin).
    # Déclaré avant le routeur pour ne pas être capté par une route de detail
    # DRF (ex. un futur `<pk>/`) — même précaution que les routes publiques.
    path('analytique/', analytique_ged, name='ged-analytique'),
    # ZGED7 — favoris personnels de l'appelant, déclaré avant le routeur (même
    # précaution que analytique/) pour ne jamais être capté par une route de
    # détail DRF.
    path('mes-favoris/', mes_favoris, name='ged-mes-favoris'),
    # ZGED13 — mêmes précautions (déclaré avant le routeur).
    path('mes-recents/', mes_recents, name='ged-mes-recents'),
    path('', include(router.urls)),
]
