"""Serializers du module Portail client (``apps.portail``).

SOLMVP16 — le corps de ces serializers vivait encore, par ré-export
transitoire ODX12, dans le module compta (interleavé avec les serializers
comptables) ; il est désormais relogé ICI, seul point d'accès stable pour les
ViewSets portail et les routes ``/api/django/portail/…``.

``DocumentClientPortailSerializer`` garde le dépôt GED canonique (WIR94,
orchestré par ``apps/portail/receivers.py``) : ``document_ged`` est posé côté
serveur et ``lien_ged`` sert la relecture AUTHENTIFIÉE de la dernière version
(jamais une URL de média statique). La GED reste dans le produit (décision
fondateur du 21/09/2026, SOLMVP16b).
"""
from django.core.exceptions import ObjectDoesNotExist
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers
from rest_framework.exceptions import NotFound

from core.champs_stricts import ChaineStricte
from core.champs_stricts import ChampsStrictsMixin
from core.champs_stricts import EntierNullableEnLecture
from core.champs_stricts import EntierStrict
from core.conflit_etat import ConflitEtat
from core.mixins import SameCompanyFKSerializerMixin
from core.texte_libre import SansMontantMixin

from apps.records.storage import AttachmentSerializerMixin

from .models import (
    AcceptationDevisPortail,
    ComptePortailClient,
    DemandeTicketPortail,
    DocumentClientPortail,
    JalonChantierPortail,
    PaiementFacturePortail,
)
import logging

logger = logging.getLogger(__name__)

# ── AUD142 — Résolution cross-app des id envoyés par le portail ────────────
#
# ``devis_id``, ``facture_id``, ``client_id``, ``lead_id`` et ``chantier_id``
# étaient de simples ``IntegerField(min_value=0)`` — aucun ``validate_*``,
# aucun queryset borné. Chaque id est résolu par le SELECTOR de l'app cible,
# borné à la société de l'appelant (jamais un import de ses ``models`` —
# frontière cross-app CLAUDE.md).


def _valider_id_cross_app(serializer, valeur, resolveur, libelle, champ):
    """Résout ``valeur`` dans la société de l'appelant, ou lève une 404 FR.

    ``None``/vide/0 traversent (champs optionnels). Hors contexte API (aucune
    ``request`` : usage programmatique interne), on ne bloque pas — la porte
    réellement exposée est le ViewSet, et un service interne a déjà résolu ses
    objets.

    ERR-ENF11-FUZZ-PORTAIL — un entier BIEN FORMÉ qui ne désigne aucune ligne
    de la société est une ressource introuvable (404), pas un corps invalide :
    le corps reste identique pour un id inexistant et un id d'une autre société
    (aucun oracle).
    """
    if valeur in (None, '', 0):
        return valeur
    request = serializer.context.get('request')
    if request is None:
        return valeur
    company = getattr(getattr(request, 'user', None), 'company', None)
    if company is None or resolveur(company, valeur) is None:
        raise NotFound({champ: [f'{libelle} inconnu(e) pour cette société.']})
    return valeur


def _resoudre_client(company, client_id):
    from apps.crm.selectors import get_company_client
    return get_company_client(company, client_id)


def _resoudre_lead(company, lead_id):
    from apps.crm.selectors import get_company_lead
    return get_company_lead(company, lead_id)


def _resoudre_facture(company, facture_id):
    from apps.ventes.selectors import get_facture_scoped
    return get_facture_scoped(company, facture_id)


def _resoudre_devis(company, devis_id):
    # ``apps.ventes.selectors`` n'expose pas (encore) de résolveur de devis
    # scopé société : on réutilise son point d'entrée par pk et on borne ici,
    # plutôt que d'ajouter une fonction dans une app qui ne nous appartient
    # pas.
    from apps.ventes.selectors import get_devis_by_pk
    devis = get_devis_by_pk(devis_id)
    if devis is None:
        return None
    return devis if devis.company_id == getattr(company, 'id', None) else None


def _resoudre_chantier(company, chantier_id):
    from apps.installations.selectors import installation_scoped
    return installation_scoped(company, chantier_id)


# ── Noms servis à l'équipe ─────────────────────────────────────────────────

@extend_schema_field(serializers.CharField(allow_null=True))
class NomLie(serializers.Field):
    """Nom lisible de la fiche liée ``relation`` : « prénom nom » d'une
    personne, référence d'un document ou d'un chantier (avec son client).
    ``null`` sans fiche liée, ou si elle n'existe plus. ``via`` : la relation à
    suivre d'abord (le client D'UNE facture)."""

    def __init__(self, relation, via=None, **kwargs):
        self.relation = relation
        self.via = via
        super().__init__(read_only=True, source='*', **kwargs)

    def to_representation(self, obj):
        from apps.installations.nom_client import libelle_chantier, nom_affiche_client
        try:
            if self.via:
                obj = getattr(obj, self.via)
            lie = getattr(obj, self.relation, None)
            if lie is None:
                return None
            if self.relation in ('client', 'lead'):
                return nom_affiche_client(lie.prenom, lie.nom) or None
            if self.relation == 'chantier':
                return libelle_chantier(lie)
        except ObjectDoesNotExist:  # liens sans contrainte en base
            return None
        return lie.reference or None


# ── FG228 — Comptes portail client ─────────────────────────────────────────

class ComptePortailClientSerializer(SameCompanyFKSerializerMixin,
                                    ChampsStrictsMixin,
                                    serializers.ModelSerializer):
    # CI #997 api-fuzz — `actif` booléen STRICT (un `0` désactivait en silence).
    # SOLMVP16 — la classe a quitte le shim compta : la FK `client` (crm.Client)
    # est ecrivable, donc validee meme-societe (AUD601, check_fk_scoping).
    same_company_fields = ('client',)
    # DC32 — l'email est lu depuis le client (source unique), jamais stocké.
    email = serializers.EmailField(source='client.email', read_only=True)
    # AUD141 — le jeton n'est PLUS servi en clair. Il authentifie à lui seul le
    # relevé de compte, son PDF, la contestation de facture et les vues
    # publiques contrats : un export CSV de cette liste, envoyé par email ou
    # déposé sur un partage, donnait un accès permanent aux relevés financiers
    # de TOUS les clients de la société. La liste ne porte donc qu'un aperçu
    # non réutilisable ; le lien complet ne s'obtient que par l'action dédiée
    # et tracée ``lien-acces``, et ``regenerer-jeton`` invalide l'ancien.
    token_apercu = serializers.SerializerMethodField()
    # PT-06 — « accès ouvert ou non », et sous quel nom (annotation de la vue).
    identifiant = serializers.SerializerMethodField()

    client_nom = NomLie('client')

    class Meta:
        model = ComptePortailClient
        fields = [
            'id', 'client', 'client_nom', 'email', 'identifiant', 'token_apercu', 'actif',
            'derniere_connexion', 'date_creation',
        ]
        read_only_fields = [
            'token_apercu', 'derniere_connexion', 'date_creation',
        ]

    @extend_schema_field(serializers.CharField())
    def get_identifiant(self, obj):
        return getattr(obj, 'identifiant_acces', None) or ''

    @extend_schema_field(serializers.CharField())
    def get_token_apercu(self, obj):
        """4 derniers caractères du jeton — assez pour l'identifier dans une
        liste, jamais assez pour s'en servir."""
        token = getattr(obj, 'token_acces', '') or ''
        return f'••••{token[-4:]}' if token else ''

    def validate_client(self, value):
        """ADRG96 (C-ADRG-053) — le client d'un compte portail est FIGÉ après la
        création : son jeton servirait sinon le relevé d'un autre client. Un
        accès pour un autre client se crée par provisionnement. api-fuzz PR #1370 :
        refus d'ÉTAT (le compte est déjà lié), que le schéma ne peut pas dire : 409."""
        if self.instance is not None and getattr(value, 'pk', value) != self.instance.client_id:
            raise ConflitEtat({'client': ["Le client d'un compte portail ne se modifie pas."]})
        return value


class AcceptationDevisPortailSerializer(serializers.ModelSerializer):
    # WIR95 — ``devis_id`` n'est plus un champ modèle littéral (c'est
    # désormais l'attname de la FK ``devis``) : DRF ``ModelSerializer`` ne le
    # résout pas automatiquement depuis une string dans ``Meta.fields``, donc
    # on le déclare explicitement (même format JSON qu'avant — aucun
    # changement d'API). Lecture/écriture via l'attname reste supportée par
    # Django (``obj.devis_id``, ``.filter(devis_id=…)``, ``.create(devis_id=…)``).
    devis_id = serializers.IntegerField(min_value=0)

    devis_reference = NomLie('devis')

    client_nom = NomLie('client', via='devis')

    class Meta:
        model = AcceptationDevisPortail
        fields = [
            'id', 'devis_id', 'client_nom', 'devis_reference', 'option_choisie', 'nom_signataire',
            'signature_ip', 'accepte', 'signe_le', 'date_creation',
        ]
        read_only_fields = [
            'signature_ip', 'accepte', 'signe_le', 'date_creation',
        ]

    def validate_devis_id(self, value):
        """AUD142 — le devis DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_devis, 'Devis', 'devis_id')


class PaiementFacturePortailSerializer(serializers.ModelSerializer):
    # WIR95 — voir ``AcceptationDevisPortailSerializer.devis_id`` ci-dessus.
    facture_id = serializers.IntegerField(min_value=0)

    facture_reference = NomLie('facture')

    client_nom = NomLie('client', via='facture')

    class Meta:
        model = PaiementFacturePortail
        fields = [
            'id', 'facture_id', 'client_nom', 'facture_reference', 'montant', 'methode', 'statut', 'reference',
            'paye_le', 'date_creation',
        ]
        read_only_fields = [
            'statut', 'reference', 'paye_le', 'date_creation',
        ]

    def validate_facture_id(self, value):
        """AUD142 — la facture DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_facture, 'Facture', 'facture_id')


class DocumentClientPortailSerializer(AttachmentSerializerMixin,
                                      ChampsStrictsMixin,
                                      serializers.ModelSerializer):
    # ERR-ENF11-FUZZ-PORTAIL — ``libelle`` est un texte STRICT (sans caractère
    # nul, publié tel quel) : le ``CharField`` par défaut refusait un libellé
    # « conforme » portant ``U+0000`` sur PATCH/POST (400 sur requête valide).
    # AUD835 — l'upload part dans MinIO (``records.storage``) au lieu du
    # ``FileField`` irrécupérable ; le dépôt GED canonique (WIR94) relit les
    # octets par la clé (``apps/portail/receivers.py``). Le champ reste
    # ÉCRIVABLE et jamais rendu : on n'expose toujours aucune URL brute, la
    # relecture passe par la GED authentifiée (``lien_ged``).
    attachment_fields = ('fichier',)

    # WIR95 — voir ``AcceptationDevisPortailSerializer.devis_id`` ci-dessus.
    client_id = serializers.IntegerField(min_value=0)
    # CI #997 (3) — idem ``fichier`` : formulaire multipart, pas de ``null``
    # (écrit « None » → « entier valide requis ») ; sans lead = champ OMIS à
    # l'écriture, mais ``null`` servi à la lecture (schéma de RÉPONSE nullable).
    lead_id = EntierNullableEnLecture(min_value=0)
    # AUD148 (b) — le ``FileField`` était sérialisé tel quel et rendu en lien
    # DIRECT par l'écran, alors que ``settings/base.py`` ne définit NI
    # ``MEDIA_URL`` NI ``MEDIA_ROOT`` (seules des constantes MinIO), qu'aucune
    # route ne sert ``/media/`` et que ``frontend/nginx.conf`` n'a aucune
    # ``location /media/`` : le lien était mort par construction. Le champ
    # reste ÉCRIVABLE (le dépôt WIR94 vers la GED se déclenche au ``save()``)
    # mais n'est plus RENDU — on n'expose jamais une URL de média statique.
    # CI #997 (3) — jamais ``allow_null`` : le dépôt est un formulaire
    # multipart (``DocumentClientPortailViewSet``) qui ne sait pas écrire un
    # ``null`` (un client le sérialise en texte « None » → « La donnée soumise
    # n'est pas un fichier ») ; l'absence de fichier = champ OMIS. Le schéma ne
    # publie donc plus ``nullable`` sur ce champ binaire.
    fichier = serializers.FileField(write_only=True, required=False)
    fichier_present = serializers.SerializerMethodField()
    lien_ged = serializers.SerializerMethodField()

    client_nom = NomLie('client')
    lead_nom = NomLie('lead')

    class Meta:
        model = DocumentClientPortail
        fields = [
            'id', 'client_id', 'lead_id', 'client_nom', 'lead_nom', 'type_document', 'libelle',
            'fichier', 'fichier_present', 'lien_ged', 'document_ged',
            'traite', 'date_depot',
        ]
        # WIR94 — ``document_ged`` posé côté serveur (dépôt GED automatique
        # au ``save()``, jamais lu du corps de requête).
        read_only_fields = [
            'document_ged', 'fichier_present', 'lien_ged', 'traite',
            'date_depot',
        ]

    def _router_pieces_jointes(self, validated_data, instance=None):
        """ERR-ENF11-FUZZ-PORTAIL — un fichier remplacé dont les OCTETS ne sont
        ni PDF, ni PNG, ni JPEG, ni WebP (lus par le serveur, inexprimables au
        schéma ``binary``) est un refus d'état : 409 à la modification (comme
        les fichiers illisibles des autres modules) ; le dépôt garde son 400."""
        from core.conflit_etat import ConflitEtat
        try:
            return super()._router_pieces_jointes(validated_data, instance)
        except serializers.ValidationError as exc:
            if instance is None or not isinstance(exc.detail, dict):
                raise
            raise ConflitEtat(' '.join(
                str(m) for v in exc.detail.values()
                for m in (v if isinstance(v, list) else [v])))

    @extend_schema_field(serializers.BooleanField())
    def get_fichier_present(self, obj):
        """Y a-t-il un binaire déposé ? (sans jamais publier son URL brute)

        AUD835 — une clé MinIO compte autant que l'ancien ``FileField`` : un
        document déposé après la bascule n'a plus que la clé.
        """
        return bool(getattr(obj, 'fichier_key', '')
                    or getattr(obj, 'fichier', None))

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lien_ged(self, obj):
        """AUD148 (b) — Téléchargement GED AUTHENTIFIÉ de la dernière version.

        Chemin canonique déjà utilisé par l'écran GED
        (``/api/django/ged/versions/<id>/apercu/``, gardé ``IsAnyRole`` et
        journalisé) : le document déposé se relit par la GED, avec ses ACL et
        sa trace d'accès, jamais par une URL de fichier statique. Lecture
        cross-app via ``apps.ged.selectors`` — jamais ``apps.ged.models``.
        """
        if not getattr(obj, 'document_ged_id', None):
            return None
        try:
            from apps.ged.selectors import latest_version
            version = latest_version(obj.document_ged)
        except Exception:  # noqa: BLE001 — une GED indisponible = pas de lien (D-ENF22-BLE001)
            logger.warning("get_lien_ged : erreur absorbée, repli dégradé", exc_info=True)
            return None
        if version is None:
            return None
        return f'/api/django/ged/versions/{version.id}/apercu/'

    def validate_client_id(self, value):
        """AUD142 — le client DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_client, 'Client', 'client_id')

    def validate_lead_id(self, value):
        """AUD142 — le lead DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_lead, 'Lead', 'lead_id')


class JalonChantierPortailSerializer(serializers.ModelSerializer):
    # WIR95 — voir ``AcceptationDevisPortailSerializer.devis_id`` ci-dessus.
    # ADOC129 — plus de création manuelle (POST 405) : le chantier, l'ordre et
    # la clé de phase d'un jalon ne se corrigent pas, seuls le libellé, la
    # date et ``atteint`` le peuvent (correction tracée au Journal).
    chantier_id = serializers.IntegerField(min_value=0, read_only=True)

    chantier_nom = NomLie('chantier')

    class Meta:
        model = JalonChantierPortail
        fields = [
            'id', 'chantier_id', 'chantier_nom', 'libelle', 'ordre', 'atteint', 'date_jalon',
            'cle_phase', 'date_creation',
        ]
        read_only_fields = ['ordre', 'cle_phase', 'date_creation']


class DemandeTicketPortailSerializer(SansMontantMixin, serializers.ModelSerializer):
    # F2 — le bureau lit le texte du client ; sans droit sur les montants, ceux-ci sont masqués.
    # WIR95 — voir ``AcceptationDevisPortailSerializer.devis_id`` ci-dessus.
    # ERR-ENF11-FUZZ-PORTAIL — entiers et chaînes STRICTS (400, plus de
    # coercition silencieuse d'un type que le schéma OpenAPI déclare invalide).
    client_id = EntierStrict(min_value=0)
    chantier_id = EntierStrict(min_value=0, required=False, allow_null=True)
    sujet = ChaineStricte(max_length=200)
    description = ChaineStricte(required=False, allow_blank=True)
    ticket_id = serializers.IntegerField(
        min_value=0, required=False, allow_null=True, read_only=True)

    client_nom = NomLie('client')
    chantier_nom = NomLie('chantier')
    ticket_reference = NomLie('ticket')

    class Meta:
        model = DemandeTicketPortail
        fields = [
            'id', 'client_id', 'chantier_id', 'client_nom', 'chantier_nom',
            'ticket_reference', 'sujet', 'description',
            'statut', 'ticket_id', 'date_creation',
        ]
        read_only_fields = ['statut', 'date_creation']

    def validate_client_id(self, value):
        """AUD142 — le client DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_client, 'Client', 'client_id')

    def validate_chantier_id(self, value):
        """AUD142 — le chantier DOIT appartenir à la société de l'appelant."""
        return _valider_id_cross_app(
            self, value, _resoudre_chantier, 'Chantier', 'chantier_id')


# ── ENF11 — formes de SCHÉMA des ViewSets self-service « Mes devis » et
# « Mes factures » (``views_client``) ─────────────────────────────────────────
# Ces ``viewsets.ViewSet`` rendent des dicts de sélecteurs ``ventes`` : sans
# forme déclarée, drf-spectacular journalisait « unable to guess serializer »
# et baptisait la liste ``…_retrieve`` comme le détail (collision
# d'operationId). Une ligne reflète les sélecteurs ``ventes``
# ``devis_du_client_portail`` / ``factures_du_client_portail`` (contrats
# ``contract_samples/mes_devis_liste.json`` et ``mes_factures_liste.json``).
# ``many=False`` : la liste est une ENVELOPPE ``{results: [...]}``.
class MesDevisPortailLigneSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    statut = serializers.CharField()
    statut_display = serializers.CharField()
    date_creation = serializers.CharField(allow_null=True)
    date_validite = serializers.CharField(allow_null=True)
    total_ttc = serializers.CharField()
    accepte = serializers.BooleanField()
    acceptable = serializers.BooleanField()
    motif_non_acceptable = serializers.CharField(allow_null=True)
    mis_a_jour_le = serializers.CharField(allow_null=True)
    deux_options = serializers.BooleanField()
    options = serializers.ListField(child=serializers.DictField())
    exige_identite_entreprise = serializers.BooleanField()
    conditions_titre = serializers.CharField(allow_blank=True)
    conditions = serializers.ListField(child=serializers.JSONField())
    empreinte_contenu = serializers.CharField(allow_null=True)
    repondable = serializers.BooleanField()
    reponse = serializers.JSONField(allow_null=True)


class VirementAnnonceSerializer(serializers.Serializer):
    """PT-25 — le virement que le client a annoncé, en cours de vérification."""
    date = serializers.DateField()
    montant = serializers.CharField()
    recu_joint = serializers.BooleanField()


class MesFacturesPortailLigneSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    statut = serializers.CharField()
    statut_display = serializers.CharField()
    date_emission = serializers.CharField(allow_null=True)
    date_echeance = serializers.CharField(allow_null=True)
    montant_ttc = serializers.CharField()
    montant_du = serializers.CharField()
    montant_exigible = serializers.CharField()
    payee = serializers.BooleanField()
    payable = serializers.BooleanField()
    virement_annonce = VirementAnnonceSerializer(allow_null=True)


@extend_schema_serializer(many=False)
class MesDevisPortailListeSerializer(serializers.Serializer):
    results = MesDevisPortailLigneSerializer(many=True)


@extend_schema_serializer(many=False)
class MesFacturesPortailListeSerializer(serializers.Serializer):
    results = MesFacturesPortailLigneSerializer(many=True)
    paiement_en_ligne_actif = serializers.BooleanField()
    peut_ecrire = serializers.BooleanField()


class MarquePortailSerializer(serializers.Serializer):
    """Marque publique du portail (``branding.marque_portail`` / ``MARQUE_VIDE``)."""
    nom_affichage = serializers.CharField(allow_blank=True)
    logo_url = serializers.CharField(allow_blank=True)
    couleur_primaire = serializers.CharField(allow_blank=True)
    couleur_secondaire = serializers.CharField(allow_blank=True)


class AccepterDevisPortailRequeteSerializer(serializers.Serializer):
    """Corps de ``POST mes-devis/{id}/accepter/`` (QX9, APDF35, CIQ321)."""
    nom = serializers.CharField()
    consent_esign = serializers.BooleanField()
    accepte_conditions = serializers.BooleanField()
    option = serializers.CharField(required=False, allow_blank=True)
    entreprise = serializers.DictField(required=False, allow_null=True)
    empreinte_contenu = serializers.CharField(required=False, allow_blank=True)


class AccepterDevisPortailReponseSerializer(serializers.Serializer):
    detail = serializers.CharField()
    reference = serializers.CharField()
    statut = serializers.CharField()


class PayerFacturePortailReponseSerializer(serializers.Serializer):
    """Réponse de ``POST mes-factures/{id}/payer/`` (NTPRT11). PT-26 : sans
    paiement en ligne, ``paiement_id`` et ``statut`` sont nuls (rien n'est créé) et
    ``reference`` est celle de la facture, à écrire sur le virement."""
    paiement_id = serializers.IntegerField(allow_null=True)
    reference = serializers.CharField(allow_null=True)
    statut = serializers.CharField(allow_null=True)
    montant = serializers.CharField()
    paiement_en_ligne_actif = serializers.BooleanField()
    virement = serializers.DictField()
