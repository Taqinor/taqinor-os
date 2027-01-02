"""ENF7 — briques de schéma OpenAPI exact de la GED (corps, réponses, paramètres).

Chaque corps / réponse décrit ce que la vue lit / renvoie RÉELLEMENT (voir
``views.py``) ; les statuts d'erreur (400/401/403/404/409/429/500) sont ajoutés
par le crochet plateforme ``core.openapi_erreurs``. Les noms de composants sont
préfixés ``Ged`` (``inline_serializer`` partage un espace de noms unique).
"""
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, inline_serializer
from rest_framework import serializers as s

from core.champs_stricts import ChaineStricte
from core.openapi_erreurs import EXTENSION_CORPS_RESSERRE

from apps.records.openapi import CibleModelField

from .models import LIFECYCLE_CHOICES
from .serializers import (
    DemandeDocumentSerializer, DocumentSerializer, ExigenceDossierSerializer,
)


def S(nom, champs, **kw):
    return inline_serializer('Ged' + nom, champs, **kw)


#: 4e drainage api-fuzz — un identifiant de requête est une clé primaire entière
#: (``1`` à ``2**31 - 1``) : borné au schéma, il est refusé 400 hors plage par le
#: contrôle générique des valeurs (``core.parametres_requete``). Sans bornes un
#: entier de 30 chiffres passait en filtre (200 vide) alors que Schemathesis le
#: tient pour une chaîne.
ID_REQUETE = {'type': 'integer', 'minimum': 1, 'maximum': 2147483647}


def P(nom, type_=OpenApiTypes.STR, **kw):
    if type_ is OpenApiTypes.INT:
        type_ = ID_REQUETE
    return OpenApiParameter(nom, type_, **kw)


ID = OpenApiTypes.INT
DATE = OpenApiTypes.DATE
FLAG = ['1', 'true', '0', 'false']
FLAG_VRAI = ['1', 'true']
STATUTS_CYCLE_VIE = [c for c, _ in LIFECYCLE_CHOICES]
ID_OU_NULL = {'type': 'string', 'pattern': '^(null|[0-9]+)$'}


# ── Paramètres de requête (par vue) ─────────────────────────────────────────
Q_DOCUMENT = P('document', ID, description='Identifiant du document.')
Q_FOLDER = P('folder', ID, description='Identifiant du dossier.')
Q_ACTIF = P('actif', enum=FLAG, description='Filtre sur le drapeau actif.')
Q_STATUT = P('statut', description='Filtre sur le statut.')
Q_Q = P('q', description='Texte recherché.')
Q_FORMAT_CSV = P('format', enum=['csv'],
                 description="``csv`` : export CSV d'audit.")

Q_K = P('k', {'type': 'integer', 'minimum': 1, 'maximum': 50},
        description='Nombre de fragments (1 à 50).')
Q_LIMITE = P('limit', {'type': 'integer', 'minimum': 1, 'maximum': 50},
             description='Au plus 50 (1 à 50).')

Q_FOLDERS = [
    P('cabinet', ID, description='Cabinet (armoire) du dossier.'),
    P('parent', ID_OU_NULL, description="Dossier parent, ou ``null`` (racines)."),
]
Q_DOCUMENTS = [
    Q_FOLDER,
    P('coffre', ID_OU_NULL, description="Coffre-fort, ou ``null`` (hors coffre)."),
    P('tag', ID, description='Tag de la taxonomie.'),
    P('statut', enum=STATUTS_CYCLE_VIE,
      description='Statut du cycle de vie documentaire.'),
    P('proprietaire', ID, description='Propriétaire (utilisateur).'),
    P('contact', ID, description='Contact (client) assigné.'),
]
Q_TAGS = [P('parent', ID_OU_NULL, description="Tag parent, ou ``null`` (racines).")]
Q_TAG_DOCS = [P('descendants', enum=FLAG_VRAI,
                description='``1`` : inclut les sous-tags.')]
Q_APPROBATIONS = [
    Q_DOCUMENT, Q_STATUT,
    P('en_attente', enum=FLAG_VRAI, description='``1`` : en attente seulement.'),
]
Q_JOURNAL = [
    Q_DOCUMENT,
    P('utilisateur', ID, description='Utilisateur.'),
    P('type_acces', description="Type d'accès (aperçu, téléchargement…)."),
]
Q_ACLS = [
    Q_FOLDER, Q_DOCUMENT,
    P('niveau', description='Niveau (lecture / ecriture / gestion).'),
]

# ── Corps ───────────────────────────────────────────────────────────────────
TAG_CORPS = S('TagCorps', {'tag': s.IntegerField()})
ASSIGNER_CORPS = S('AssignerCorps', {
    'proprietaire': s.IntegerField(required=False, allow_null=True),
    'contact': s.IntegerField(required=False, allow_null=True),
})
PARENT_CORPS = S('DeplacerDossierCorps', {
    'parent': s.IntegerField(required=False, allow_null=True)})
DOSSIER_CIBLE_CORPS = S('DeplacerDocumentCorps', {'folder': s.IntegerField()})
FAVORI_REPONSE = S('FavoriReponse', {'favori': s.BooleanField()})
TELEVERSER_CORPS = S('TeleverserCorps', {
    'folder': s.IntegerField(),
    'file': s.FileField(),
    'nom': ChaineStricte(required=False, allow_blank=True, max_length=255),
    'description': ChaineStricte(required=False, allow_blank=True),
})
SCAN_LOT_CORPS = S('ScanLotCorps', {
    'folder': s.IntegerField(),
    'files': s.ListField(
        child=s.FileField(), allow_empty=False, min_length=1),
})
PHOTOS_CORPS = S('AssemblerPhotosCorps', {
    'folder': s.IntegerField(),
    'photos': s.ListField(
        child=s.FileField(), allow_empty=False, min_length=1),
    'nom': ChaineStricte(required=False, allow_blank=True, max_length=255),
    'description': ChaineStricte(required=False, allow_blank=True),
})
LOT_SEPARE_CORPS = S('LotScansSepareCorps', {
    'folder': s.IntegerField(),
    'files': s.ListField(
        child=s.FileField(), allow_empty=False, min_length=1),
    'nom_base': ChaineStricte(required=False, allow_blank=True, max_length=200),
})
IMPORT_MASSE_CORPS = S('ImportMasseCorps', {
    'folder': s.IntegerField(),
    'csv': s.FileField(),
    'zip': s.FileField(required=False),
})
# CI #997 fuzz — ``type_piece: null`` vaut « deviné » (``_txt(None)`` -> ``''``) :
# publié nullable ; texte strict (api-fuzz-full 25/10 : le NUL, refusé par
# ``_txt``, est publié).
OCR_CORPS = S('OcrPieceCorps', {
    'type_piece': ChaineStricte(
        required=False, allow_blank=True, allow_null=True)})
VERSION_CORPS = S('VersionRestaurerCorps', {'version': s.IntegerField()})
FICHIER_CORPS = S('FichierCorps', {'file': s.FileField()})
COMMENTAIRE_CORPS = S('CommentaireCorps', {
    'commentaire': s.CharField(required=False, allow_blank=True)})
CYCLE_VIE_CORPS = S('CycleVieCorps', {
    'statut': s.ChoiceField(choices=[c for c, _ in LIFECYCLE_CHOICES])})
REVUE_CORPS = S('DemanderRevueCorps', {
    'approbateur': s.IntegerField(required=False, allow_null=True),
    # api-fuzz-full 24/10 : le serveur refuse le caractère nul (``_txt``) -> le
    # motif sans NUL est publié, comme les autres textes stricts.
    'commentaire': ChaineStricte(required=False, allow_blank=True),
})
ZONE = S('ZoneCaviardage', {
    'page': s.IntegerField(min_value=0),
    'x0': s.FloatField(), 'y0': s.FloatField(),
    'x1': s.FloatField(), 'y1': s.FloatField(),
}, many=True)
CAVIARDER_CORPS = S('CaviarderCorps', {
    'zones': ZONE,
    'version': s.IntegerField(required=False, allow_null=True),
})
SCINDER_CORPS = S('ScinderCorps', {
    # api-fuzz-full 24/10 — numéros de page 1-based (``scinder_pdf``).
    'points_de_coupe': s.ListField(
        child=s.IntegerField(min_value=1, max_value=2 ** 31 - 1)),
    'version': s.IntegerField(required=False, allow_null=True),
})
FUSIONNER_CORPS = S('FusionnerCorps', {
    'documents': s.ListField(child=s.IntegerField(), min_length=2),
    'cible': s.IntegerField(required=False, allow_null=True),
    'nom': s.CharField(required=False, allow_blank=True),
})
PLANIFIER_CORPS = S('PlanifierCorps', {
    # api-fuzz-full 24/10 — publié comme la vue le lit (``_txt(…, 200)``) :
    # texte non blanc, sans caractère nul, 200 signes au plus.
    'libelle': ChaineStricte(max_length=200),
    'echeance': s.DateField(),
    'assigne_a': s.IntegerField(required=False, allow_null=True),
})
LIEN_CORPS = S('DocumentLienCorps', {
    'document': s.IntegerField(),
    'model': CibleModelField(),
    'id': s.IntegerField(),
})
ARCHIVAGE_CORPS = S('ArchivageLegalCorps', {
    'document': s.IntegerField(),
    'motif': ChaineStricte(required=False, allow_blank=True),
    'retain_until': s.DateField(required=False, allow_null=True),
})
VERSION_CREATION_CORPS = S('VersionCreationCorps', {
    'document': s.IntegerField(),
    'file': s.FileField(),
})
SERVICE_INDISPO = S('ServiceIndisponible', {'detail': s.CharField()})
CONTEXTE_CORPS = S('ContexteFusionCorps', {
    'contexte': s.DictField(required=False)})
MARQUER_SIGNE_CORPS = S('MarquerSigneCorps', {
    'provider_ref': ChaineStricte(required=False, allow_blank=True)})
PROLONGER_CORPS = S('ProlongerCorps', {'expires_at': s.DateTimeField()})
VALIDER_OCR_CORPS = S('ValiderOcrCorps', {
    'champs_corriges': s.DictField(required=False)})
ENVOI_MASSE_CORPS = S('EnvoiMasseCorps', {
    'modele': s.IntegerField(min_value=1),
    'libelle': s.CharField(required=False, allow_blank=True),
    'csv': s.FileField(required=False),
    'clients': s.ListField(child=s.IntegerField(min_value=1), required=False),
})

# ── Réponses ────────────────────────────────────────────────────────────────
LIGNES = S('PermissionsEffectives', {
    'lignes': s.ListField(child=s.DictField())})
SCAN_REPONSE = S('ScanLotReponse', {
    'documents': DocumentSerializer(many=True),
    'erreurs': s.ListField(child=s.DictField()),
})
LOT_SEPARE_REPONSE = S('LotScansSepareReponse', {
    'documents': DocumentSerializer(many=True),
    'barcode_lib_disponible': s.BooleanField(),
})
IMPORT_REPONSE = S('ImportMasseReponse', {
    'crees': s.IntegerField(),
    'documents': DocumentSerializer(many=True),
    'erreurs': s.ListField(child=s.JSONField()),
})
SEMANTIQUE_REPONSE = S('RechercheSemantiqueReponse', {
    'mode': s.CharField(),
    'results': DocumentSerializer(many=True),
})
DOCQA_REPONSE = S('DocQaReponse', {
    'enabled': s.BooleanField(),
    'results': S('DocQaFragment', {
        'source': s.CharField(),
        'document': s.IntegerField(),
        'document_nom': s.CharField(),
        'chunk_index': s.IntegerField(),
        'texte': s.CharField(),
        'distance': s.FloatField(allow_null=True),
    }, many=True),
})
OCR_REPONSE = S('OcrPieceReponse', {
    'document': DocumentSerializer(),
    'metadonnees': s.DictField(),
    'en_validation': s.BooleanField(),
    'ocr_enabled': s.BooleanField(),
})
CLASSER_REPONSE = S('ClasserReponse', {
    'document': DocumentSerializer(),
    'categorie': s.CharField(allow_null=True),
    'ia_enabled': s.BooleanField(),
})
OFFICE_REPONSE = S('OfficeOuvrirReponse', {
    'editor_url': s.CharField(), 'document_id': s.IntegerField()})
LEVES_REPONSE = S('LegalHoldLeveReponse', {'leves': s.IntegerField()})
COMPARER_REPONSE = S('ComparerVersionsReponse', {
    'metadonnees': s.JSONField(),
    'texte_disponible': s.BooleanField(),
    'diff_texte': s.ListField(child=s.JSONField()),
    'message': s.CharField(required=False, allow_blank=True, allow_null=True),
})
OPERATIONS_LOT_REPONSE = S('OperationsLotReponse', {
    'resultats': s.ListField(child=s.JSONField()),
    'erreurs': s.ListField(child=s.JSONField()),
})
TIMELINE_LIGNE = S('TimelineLigne', many=True, champs={
    'type': s.CharField(),
    'evenement': s.CharField(),
    'message': s.CharField(allow_blank=True, allow_null=True),
    'utilisateur': s.CharField(allow_null=True),
    'created_at': s.DateTimeField(),
})
PAGES_REPONSE = S('VersionPagesReponse', {'pages': s.IntegerField()})
ECHU_LIGNE = S('DocumentEchu', many=True, champs={
    'document': s.IntegerField(),
    'document_nom': s.CharField(),
    'politique': s.IntegerField(),
    'politique_nom': s.CharField(),
    'action_echeance': s.CharField(),
    'duree_conservation_jours': s.IntegerField(),
    'jours_depasses': s.IntegerField(),
})
INTEGRITE_REPONSE = S('VerifierIntegriteReponse', {
    'total': s.IntegerField(), 'ok': s.IntegerField(),
    'altere': s.IntegerField(), 'indisponible': s.IntegerField(),
})
DOSSIER_PREUVE = S('DossierPreuveArchivage', {
    'document': s.CharField(),
    'archive_le': s.DateTimeField(),
    'motif': s.CharField(allow_blank=True),
    'hash_integrite_au_depot': s.CharField(allow_blank=True, allow_null=True),
    'controles': s.ListField(child=s.DictField()),
})
# POST du circuit multi-signataires : 200 = fiche du destinataire (signer /
# refuser / valider-code) OU résultat d'envoi du code (`envoyer-code` :
# envoye / mode / detail) — d'où des clés toutes facultatives.
PUBLIC_SIGNATAIRE_ACTION = S('SignatairePublicAction', {
    'document_nom': s.CharField(required=False),
    'document_id': s.IntegerField(required=False),
    'apercu_url': s.CharField(required=False),
    'apercu_mime': s.CharField(required=False, allow_blank=True),
    'nom': s.CharField(required=False),
    'role': s.CharField(required=False),
    'ordre': s.IntegerField(required=False),
    'statut': s.CharField(required=False),
    'demande_statut': s.CharField(required=False),
    'auth_extra': s.CharField(required=False, allow_null=True),
    'otp_requis': s.BooleanField(required=False),
    'otp_degrade': s.BooleanField(required=False),
    'champs': s.ListField(child=s.DictField(), required=False),
    'envoye': s.BooleanField(required=False),
    'mode': s.CharField(required=False),
    'detail': s.CharField(required=False),
})
QUOTA_ETAT = S('QuotaEtat', {
    'usage_octets': s.IntegerField(),
    'quota_octets': s.IntegerField(),
    # ``null`` quand le quota est illimité (services.quota_restant_octets).
    'restant_octets': s.IntegerField(allow_null=True),
    'depasse': s.BooleanField(),
    'illimite': s.BooleanField(),
})
GENERER_REPONSE = S('GenererModeleReponse', {
    'document': s.IntegerField(),
    'document_nom': s.CharField(),
    'created': s.BooleanField(),
})
TABLEAU_BORD = S('TableauBordSignatures', {
    'colonnes': s.DictField(child=s.ListField(child=s.JSONField())),
    'total': s.IntegerField(),
})
CHECKLIST_LIGNE = S('ChecklistLigne', many=True, champs={
    'exigence': ExigenceDossierSerializer(),
    'statut': s.CharField(),
    'demande': DemandeDocumentSerializer(allow_null=True),
})
TAMPON = {'type': 'array', 'items': {'type': 'string'}}
RECENTS = S('MesRecents', {
    'consultes': DocumentSerializer(many=True),
    'deposes': DocumentSerializer(many=True),
})
FAVORIS = S('MesFavoris', {
    'dossiers': s.ListField(child=s.DictField()),
    'documents': s.ListField(child=s.DictField()),
})
ANALYTIQUE = S('AnalytiqueGed', {
    'approbations': s.DictField(),
    'signatures': s.DictField(),
})
_DE_QUI = {
    'societe': s.CharField(),
    'telephone': s.CharField(allow_blank=True),
    'envoye_par': s.CharField(allow_blank=True),
    'expires_at': s.DateTimeField(allow_null=True),
    'langue': s.CharField(allow_blank=True, help_text='« ar » si le client lit ses documents en arabe.'),
}
PUBLIC_DEPOT_INFO = S('DepotPublicInfo', {
    **_DE_QUI,
    'message': s.CharField(allow_blank=True),
    'quota_fichiers_restant': s.IntegerField(allow_null=True),
    'deja_recus': s.IntegerField(),
    'formats': s.ListField(child=s.CharField()),
    'taille_max_octets': s.IntegerField(),
})


class DocumentDuLien(s.Serializer):
    id = s.IntegerField()
    nom = s.CharField()
    mime = s.CharField(allow_blank=True)


PUBLIC_PARTAGE_LISTE = S('PartagePublicListe', {'documents': DocumentDuLien(many=True)})
PUBLIC_PARTAGE_INFO = S('PartagePublicInfo', {
    **_DE_QUI,
    'mot_de_passe_requis': s.BooleanField(),
    'document_nom': s.CharField(allow_blank=True),
    'mime': s.CharField(allow_blank=True),
    'nombre': s.IntegerField(),
    'documents': DocumentDuLien(many=True),
})


class OrigineDePiece(s.Serializer):
    model = s.CharField()
    id = s.IntegerField()
    libelle = s.CharField()


class PieceFiche(s.Serializer):
    """DT-35 — une ligne des pièces d'une fiche. ``source`` : pièce jointe ou
    document de la bibliothèque ; ``origine`` : la fiche d'où elle vient, vide
    si c'est celle qui est ouverte ; ``lien`` : le lien à couper pour retirer
    un document de la fiche."""
    source = s.CharField(help_text='« piece » (jointe à la fiche) ou « document » (bibliothèque).')
    id = s.IntegerField()
    nom = s.CharField(allow_blank=True)
    mime = s.CharField(allow_blank=True)
    taille = s.IntegerField()
    date = s.DateTimeField()
    auteur = s.CharField(allow_blank=True)
    origine = OrigineDePiece(allow_null=True)
    client_nom = s.CharField(allow_blank=True)
    url = s.CharField()
    lien = s.IntegerField(allow_null=True)
    peut_retirer = s.BooleanField()
    peut_renommer = s.BooleanField()


PIECES = PieceFiche(many=True)


class DemandeDePieceCorps(s.Serializer):
    """DT-50 — ce que la fiche attend, et pour quand."""
    model = s.CharField(max_length=100)
    id = s.IntegerField(min_value=1, max_value=2147483647)
    libelle = s.CharField(max_length=200)
    echeance = s.DateField(required=False, allow_null=True)


class DemandeDePiece(s.Serializer):
    """Une pièce attendue ou reçue. ``adresse`` : le lien de dépôt, rendu à son
    auteur et à la direction tant qu'il accepte des fichiers."""
    id = s.IntegerField()
    libelle = s.CharField()
    echeance = s.DateField(allow_null=True)
    recue = s.BooleanField()
    document = s.IntegerField(allow_null=True)
    adresse = s.CharField(allow_blank=True)
    peut_annuler = s.BooleanField()


class OutilsGed(s.Serializer):
    """Ce qui demande un réglage du serveur, et s'il est fait."""
    office = s.BooleanField()
    ocr = s.BooleanField()
    assistant = s.BooleanField()


class PieceAttendue(s.Serializer):
    """DT-49 — une pièce que le chantier attend, et si elle est là."""
    libelle = s.CharField()
    presente = s.BooleanField()


class CibleObligatoire(s.Serializer):
    """DT-35 — la fiche dont on veut les pièces : les deux sont exigés."""
    model = CibleModelField(help_text='Cible « app.modele ».')
    id = s.IntegerField(help_text='Identifiant de la cible.')


class CriteresDeRecherche(s.Serializer):
    """DT-42 — les filtres se cumulent ; aucun : aucun résultat."""
    q = s.CharField(required=False, allow_blank=True, max_length=200)
    client = s.IntegerField(required=False, min_value=1, max_value=2147483647)
    type = s.ChoiceField(choices=['photo', 'pdf', 'autre'], required=False)
    depuis = s.DateField(required=False)
    jusqua = s.DateField(required=False)
    tag = s.IntegerField(required=False, min_value=1, max_value=2147483647, help_text=(
        'Étiquette : ne trouve que des documents de la bibliothèque.'))


class EmpreinteDeFichier(s.Serializer):
    """DT-55 — le SHA-256 du fichier qu'on s'apprête à déposer."""
    empreinte = s.RegexField(r'^[0-9a-f]{64}$')


DOCUMENT_IDENTIQUE = S('DocumentIdentique', {'document': S('DocumentDejaLa', {
    'id': s.IntegerField(), 'nom': s.CharField(), 'endroit': s.CharField(), 'url': s.CharField()}, allow_null=True)})


class DocumentAClasser(PieceFiche):
    """DT-54 — un document sans fiche, et trois fiches proposées au plus."""
    propositions = OrigineDePiece(many=True)


A_CLASSER = S('DocumentsAClasser', {'total': s.IntegerField(), 'documents': DocumentAClasser(many=True)})
RECHERCHE_PIECES = S('RecherchePieces', {'total': s.IntegerField(), 'pieces': PieceFiche(many=True)})
PUBLIC_DEPOT_CORPS = S('DepotPublicCorps', {
    'file': s.FileField(),
    'nom': s.CharField(required=False, allow_blank=True),
    'email': s.CharField(required=False, allow_blank=True),
})
PUBLIC_DEPOT_OK = S('DepotPublicReponse', {
    'detail': s.CharField(), 'document': s.IntegerField(), 'quota_fichiers_restant': s.IntegerField(allow_null=True),
    'deja_recus': s.IntegerField()})
PUBLIC_DEPOT_FERME = S('DepotPublicFerme', {
    'detail': s.CharField(), 'code': s.CharField(required=False), 'deja_recus': s.IntegerField(required=False)})
PUBLIC_SIGNATURE = S('SignaturePublique', {
    **_DE_QUI,
    'document_nom': s.CharField(),
    'document_id': s.IntegerField(),
    'signataire_nom': s.CharField(),
    'statut': s.CharField(),
    'champs': s.ListField(child=s.DictField()),
    'apercu_url': s.CharField(),
    'apercu_mime': s.CharField(allow_blank=True),
})
PUBLIC_SIGNATAIRE = S('SignatairePublic', {
    **_DE_QUI,
    'document_nom': s.CharField(),
    'document_id': s.IntegerField(),
    'apercu_url': s.CharField(),
    'apercu_mime': s.CharField(allow_blank=True),
    'nom': s.CharField(),
    'role': s.CharField(),
    'ordre': s.IntegerField(),
    'statut': s.CharField(),
    'demande_statut': s.CharField(),
    'auth_extra': s.CharField(allow_null=True),
    'otp_requis': s.BooleanField(),
    'otp_degrade': s.BooleanField(),
    'champs': s.ListField(child=s.DictField()),
})
PUBLIC_SIGNATURE_CORPS = S('SignaturePubliqueCorps', {
    'action': s.ChoiceField(choices=['signer', 'refuser']),
    'consentement': s.BooleanField(required=False),
    'signature_texte': s.CharField(required=False, allow_blank=True),
    'signature_tracee': s.CharField(required=False, allow_blank=True),
    'valeurs_champs': s.DictField(required=False, allow_null=True),
    'motif': s.CharField(required=False, allow_blank=True),
})
PUBLIC_SIGNATAIRE_CORPS = S('SignatairePublicCorps', {
    'action': s.ChoiceField(choices=[
        'signer', 'refuser', 'envoyer-code', 'valider-code']),
    'consentement': s.BooleanField(required=False),
    'signature_texte': s.CharField(required=False, allow_blank=True),
    'signature_tracee': s.CharField(required=False, allow_blank=True),
    'valeurs_champs': s.DictField(required=False, allow_null=True),
    'motif': s.CharField(required=False, allow_blank=True),
    'code': s.CharField(required=False, allow_blank=True),
})
PUBLIC_PARTAGE_CORPS = S('PartagePublicCorps', {
    'password': s.CharField(required=False, allow_blank=True)})
#: DT-52 — dans un lien à plusieurs documents : l'un d'eux, ou tous en un ZIP.
PUBLIC_PARTAGE_PARAMETRES = [
    OpenApiParameter(
        'X-Partage-Password', OpenApiTypes.STR,
        location=OpenApiParameter.HEADER, required=False,
        description='Mot de passe du partage (jamais en query string).'),
    OpenApiParameter('document', OpenApiTypes.STR, required=False,
                     description='Identifiant du document voulu (le premier du lien par défaut).'),
    OpenApiParameter('tout', OpenApiTypes.STR, required=False,
                     description='« 1 » : tous les documents du lien, en un fichier ZIP.'),
    OpenApiParameter('liste', OpenApiTypes.STR, required=False,
                     description='« 1 » : les noms des documents du lien, en JSON ; ne compte aucun téléchargement.'),
]
PUBLIC_ERREUR = S('PublicDetail', {
    'detail': s.CharField(), 'code': s.CharField(required=False)})
OTP_REPONSE = S('OtpReponse', {'detail': s.CharField(required=False)})


# ── ERR-ENF11-FUZZ-GED — règles publiées (api-fuzz « rejected schema-compliant
# request ») ; ``EXTENSION_CORPS_RESSERRE`` combine la règle en ``allOf`` au
# corps publié de l'opération (``core.openapi_erreurs``), sans nouveau composant.

#: 409 d'une LECTURE (le crochet plateforme ne déclare 409 que sur les
#: écritures) : la demande n'est pas dans l'état requis.
REFUS_ETAT = OpenApiResponse(
    description="Conflit d'état : la ressource n'est pas dans l'état requis.")

#: Caviardage : au moins une zone (``services.caviarder_document``).
CAVIARDER_ZONES_REQUISES = {EXTENSION_CORPS_RESSERRE: {
    'required': ['zones'],
    'properties': {'zones': {'type': 'array', 'minItems': 1}}}}


def _seul(a, b):
    """``a`` est un entier ET ``b`` absent ou nul — branche EXCLUSIVE (un
    ``oneOf`` de branches qui se recouvrent laissait passer « les deux »)."""
    return {'required': [a], 'properties': {
        a: {'type': 'integer'},
        b: {'type': 'integer', 'nullable': True, 'enum': [None]}}}


def _cible_unique(a, b):
    """Exactement UN de ``a`` / ``b`` (entier) — l'autre absent ou nul."""
    return {EXTENSION_CORPS_RESSERRE: {'oneOf': [_seul(a, b), _seul(b, a)]}}


def _cible_unique_partielle(a, b):
    """PATCH — la règle ne porte que sur ce que le CORPS dit : si ``a`` ET
    ``b`` y figurent, exactement un est un entier ; si un seul y figure, c'est
    l'ÉTAT de la ligne qui tranche (refus 409 côté vue)."""
    return {EXTENSION_CORPS_RESSERRE: {'anyOf': [
        {'not': {'required': [a, b]}},
        {'oneOf': [_seul(a, b), _seul(b, a)]}]}}


def _au_moins_un(*noms):
    """Au moins UN des ``noms`` porte un entier (les autres absents ou nuls)."""
    return {'anyOf': [{'required': [n], 'properties': {n: {'type': 'integer'}}}
                      for n in noms]}


def _au_moins_un_partiel(*noms):
    """PATCH — si TOUS les ``noms`` figurent au corps, au moins un est un
    entier ; sinon la ligne en base complète (état, 409 côté vue)."""
    return {'anyOf': [{'not': {'required': list(noms)}},
                      _au_moins_un(*noms)]}


#: Une entrée ACL cible exactement un dossier OU un document ET désigne au
#: moins un principal (utilisateur, rôle ou client portail) — création.
ACL_CIBLE_UNIQUE = {EXTENSION_CORPS_RESSERRE: {'allOf': [
    _cible_unique('folder', 'document')[EXTENSION_CORPS_RESSERRE],
    _au_moins_un('utilisateur', 'role', 'client')]}}

#: PATCH d'une entrée ACL — mêmes règles, limitées à ce que le corps dit.
ACL_CIBLE_UNIQUE_PARTIELLE = {EXTENSION_CORPS_RESSERRE: {'allOf': [
    _cible_unique_partielle('folder', 'document')[EXTENSION_CORPS_RESSERRE],
    _au_moins_un_partiel('utilisateur', 'role', 'client')]}}

#: Circuit multi-signataires (``CreerMultiSignatairesSerializer``) : au moins
#: un destinataire, dont au moins un de rôle « signataire » (rôle absent =
#: signataire) — « pas tous copie/approbateur ».
CREER_MULTI_SIGNATAIRE = {EXTENSION_CORPS_RESSERRE: {
    'required': ['document', 'destinataires'],
    'properties': {'destinataires': {
        'type': 'array', 'minItems': 1,
        'not': {'items': {'required': ['role'], 'properties': {
            'role': {'enum': ['copie', 'approbateur']}}}}}}}}
#: Une politique de rétention cible au plus UN cabinet OU un dossier (création,
#: ``PolitiqueRetentionSerializer.validate``) — jamais les deux à la fois.
RETENTION_CIBLE_AU_PLUS_UNE = {EXTENSION_CORPS_RESSERRE: {'not': {
    'required': ['cabinet', 'folder'],
    'properties': {'cabinet': {'type': 'integer'},
                   'folder': {'type': 'integer'}}}}}
#: Un champ de signature cible exactement une demande OU un modèle (création).
CHAMP_CIBLE_UNIQUE = _cible_unique('demande', 'modele')
CHAMP_CIBLE_UNIQUE_PARTIELLE = _cible_unique_partielle('demande', 'modele')
#: Un coffre-fort a exactement un propriétaire : employé OU client (création,
#: ``services.validate_coffre_owner``).
COFFRE_PROPRIETAIRE_UNIQUE = _cible_unique('proprietaire', 'client')
