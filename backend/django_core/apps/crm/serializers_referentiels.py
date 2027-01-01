"""Sérialiseurs des référentiels CRM et des payloads d'intake, déplacés de
``serializers.py``."""
from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import ChampsStrictsMixin
from core.conflit_etat import ConflitEtat
from core.parseurs import ObjetJSON

from .champs_api import MAPPING_TEXTE_STRICT, CoordonneeGps
from .models import SavedView, SiteProfile, WebsiteLeadPayload
from .params_requete import UniciteEn409Mixin
from .serializers_communs import (
    _ClientEnPorteeMixin, _CompanyScopedRelationsMixin, _CurrentCompanyDefault,
)


def _tag_en_usage(company, nom):
    """Nombre de leads dont le champ texte ``tags`` référence ce libellé.

    ``Lead.tags`` est un texte libre séparé par des virgules ; on compte les
    leads qui portent ce libellé comme jeton (insensible à la casse)."""
    from .models import Lead
    nom = (nom or '').strip()
    if not nom:
        return 0
    cible = nom.casefold()
    n = 0
    for raw in Lead.objects.filter(
            company=company, tags__icontains=nom).values_list('tags', flat=True):
        if any((t or '').strip().casefold() == cible
               for t in (raw or '').split(',')):
            n += 1
    return n


def _motif_en_usage(company, nom):
    """Nombre de leads dont ``motif_perte`` (texte libre) vaut ce libellé."""
    from .models import Lead
    nom = (nom or '').strip()
    if not nom:
        return 0
    return Lead.objects.filter(
        company=company, motif_perte__iexact=nom).count()


def _comptes_tags(company_id, lignes):
    """L5F-288 — ``{pk: en_usage}`` des étiquettes d'une page, en UNE lecture
    des ``tags``, avec la règle de :func:`_tag_en_usage`.

    Celle-ci pré-filtre en base (``icontains``, ``UPPER`` de PostgreSQL) avant
    de comparer en ``casefold``. Quand les deux peuvent diverger (« ß », signe
    Kelvin…), l'étiquette est ABSENTE du résultat : repli par ligne."""
    from .models import Lead
    par_cible = {}
    for tag in lignes:
        nom = (tag.nom or '').strip()
        if nom:
            par_cible.setdefault(nom.casefold(), []).append((tag.pk, nom))
    comptes = {tag.pk: 0 for tag in lignes}
    douteux = set()
    for brut in Lead.objects.filter(company_id=company_id).exclude(
            tags__isnull=True).exclude(tags='').values_list('tags', flat=True):
        vus = set()
        for jeton in (t.strip() for t in brut.split(',')):
            for pk, nom in par_cible.get(jeton.casefold(), ()):
                if jeton == nom or (
                        jeton.upper() == nom.upper()
                        and len(jeton.upper()) == len(jeton)
                        and len(nom.upper()) == len(nom)):
                    vus.add(pk)
                else:
                    douteux.add(pk)
        for pk in vus:
            comptes[pk] += 1
    return {pk: n for pk, n in comptes.items() if pk not in douteux}


def _comptes_motifs(company_id, lignes):
    """L5F-288 — ``{pk: en_usage}`` des motifs d'une page, en UNE requête :
    un comptage conditionnel par motif, même ``iexact`` que
    :func:`_motif_en_usage`."""
    from .models import Lead
    noms = {m.pk: (m.nom or '').strip() for m in lignes}
    agregats = {
        f'm{pk}': Count('pk', filter=Q(motif_perte__iexact=nom))
        for pk, nom in noms.items() if nom}
    totaux = Lead.objects.filter(company_id=company_id).exclude(
        motif_perte__isnull=True).exclude(motif_perte='').aggregate(
            **agregats) if agregats else {}
    return {pk: totaux.get(f'm{pk}', 0) for pk in noms}


def _comptes_canaux(company_id, lignes):
    """L5F-288 — ``{pk: en_usage}`` des canaux d'une page, en UNE requête."""
    from .models import Lead
    totaux = dict(Lead.objects.filter(
        company_id=company_id, canal__in=[c.cle for c in lignes]
    ).values_list('canal').order_by().annotate(n=Count('pk')))
    return {c.pk: totaux.get(c.cle, 0) for c in lignes}


class _EnUsageSerializerMixin:
    """L5F-288 — ``en_usage`` : sur une LISTE, un seul comptage pour toute la
    page (``comptes_page``, gardé dans le contexte) ; partout ailleurs, et pour
    toute ligne hors de la société de l'utilisateur (superutilisateur sans
    société), le calcul par ligne ``en_usage_ligne``."""

    def get_en_usage(self, obj):
        societe = getattr(getattr(self.context.get('request'), 'user', None),
                          'company_id', None)
        if (isinstance(self.parent, serializers.ListSerializer)
                and societe is not None and obj.company_id == societe):
            comptes = self.context.get('en_usage')
            if comptes is None:
                comptes = self.context['en_usage'] = self.comptes_page(
                    societe, [ligne for ligne in self.parent.instance
                              if ligne.company_id == societe])
            if obj.pk in comptes:
                return comptes[obj.pk]
        return self.en_usage_ligne(obj)


class LeadTagSerializer(_EnUsageSerializerMixin, serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads référençant cette étiquette — l'UI désactive la
    # suppression et propose l'archivage si > 0 (L780).
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import LeadTag
        model = LeadTag
        fields = ['id', 'nom', 'couleur', 'archived', 'en_usage']

    comptes_page = staticmethod(_comptes_tags)

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return super().get_en_usage(obj)

    def en_usage_ligne(self, obj):
        return _tag_en_usage(obj.company, obj.nom)


class MotifPerteSerializer(_EnUsageSerializerMixin,
                           serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads utilisant ce motif de perte (L779).
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import MotifPerte
        model = MotifPerte
        # PUB28 — est_junk distingue un motif JUNK (numéro invalide, spam/bot…)
        # d'un motif de perte commercial réel (prix, concurrent…).
        fields = ['id', 'nom', 'archived', 'est_junk', 'en_usage']

    comptes_page = staticmethod(_comptes_motifs)

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return super().get_en_usage(obj)

    def en_usage_ligne(self, obj):
        return _motif_en_usage(obj.company, obj.nom)


class CanalSerializer(_EnUsageSerializerMixin, serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    # Nombre de leads utilisant ce canal — l'UI désactive la suppression si > 0.
    en_usage = serializers.SerializerMethodField()

    class Meta:
        from .models import Canal
        model = Canal
        fields = ['id', 'cle', 'libelle', 'ordre', 'protege', 'archived', 'en_usage']
        read_only_fields = ['protege']

    comptes_page = staticmethod(_comptes_canaux)

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return super().get_en_usage(obj)

    def en_usage_ligne(self, obj):
        from .models import Lead
        return Lead.objects.filter(company=obj.company, canal=obj.cle).count()

    def validate_cle(self, value):
        # La clé d'un canal protégé (ex. 'site_web') ne peut pas être renommée :
        # le webhook du site web en dépend.
        if self.instance and self.instance.protege and value != self.instance.cle:
            # ENF11 : l'état du canal s'oppose, le corps est conforme.
            raise ConflitEtat({'cle': ["La clé d'un canal protégé ne peut pas être modifiée."]})
        return value


class WebsiteLeadPayloadSerializer(serializers.ModelSerializer):
    """QX16 — surface LECTURE SEULE des payloads bruts d'intake, pour que
    « jamais perdre un lead » (webhooks.py) soit vérifiable/actionnable, pas
    juste une promesse en commentaire. Le rejeu s'effectue via l'action
    ``replay`` du viewset (jamais depuis ce sérialiseur, jamais un champ
    modifiable ici).

    CRX2 — ``source``/``source_display`` disent de quel intake vient la ligne
    (site web ou Meta Lead Ads) : sans eux, l'écran ne pourrait pas expliquer
    ce qu'un rejeu va faire."""
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)
    source_display = serializers.CharField(
        source='get_source_display', read_only=True)

    class Meta:
        model = WebsiteLeadPayload
        fields = [
            'id', 'company', 'source', 'source_display', 'payload',
            'remote_addr', 'received_at', 'processed', 'error', 'lead',
            'lead_nom',
        ]
        read_only_fields = [
            'id', 'company', 'source', 'source_display', 'payload',
            'remote_addr', 'received_at', 'processed', 'error', 'lead',
            'lead_nom',
        ]


# DC12 — Profil site/énergie réutilisable par client
class SiteProfileSerializer(UniciteEn409Mixin, _ClientEnPorteeMixin,
                            _CompanyScopedRelationsMixin, ChampsStrictsMixin,
                            serializers.ModelSerializer):
    """DC12 — profil site/énergie réutilisable, attaché au client.

    Société posée CÔTÉ SERVEUR (HiddenField — jamais lue du corps de requête,
    multi-tenant). Le client référencé doit appartenir à la même société
    (``scoped_relations``). Une seule fiche par client (OneToOne).

    CI #997 api-fuzz : décimaux / textes / booléens STRICTS (``ChampsStrictsMixin``)
    — un nombre JSON pour un décimal-chaîne (``pompe_debit_m3h: 0``) est un 400,
    et ``""`` (non renseigné) est publié au schéma d'un décimal nullable."""
    scoped_relations = ('client',)
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    gps_lat = CoordonneeGps(90)
    gps_lng = CoordonneeGps(180)

    class Meta:
        model = SiteProfile
        fields = [
            'id', 'company', 'client',
            'facture_hiver', 'facture_ete', 'ete_differente',
            'conso_mensuelle_kwh', 'tranche_onee', 'raccordement',
            'regularisation_8221', 'type_installation',
            'pompe_actuelle_cv', 'pompe_hmt_m', 'pompe_debit_m3h',
            'type_toiture', 'surface_toiture_m2', 'orientation',
            'inclinaison_deg', 'ombrage', 'ombrage_notes',
            'gps_lat', 'gps_lng',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']


# LB48 — Vues enregistrées par compte
class SavedViewSerializer(UniciteEn409Mixin, _CompanyScopedRelationsMixin,
                          ChampsStrictsMixin, serializers.ModelSerializer):
    """LB48 — vue enregistrée personnelle (filtres + disposition d'une page).

    ``company`` n'est PAS exposé : toujours posé côté serveur
    (``SavedViewViewSet.perform_create`` — jamais lu du corps de requête),
    comme ``MessageTemplateSerializer``. ``user`` est un ``HiddenField``
    (jamais lisible/écrivable par le client — ``write_only`` implicite) posé
    depuis l'utilisateur courant : nécessaire pour que le validateur
    d'unicité auto-généré par DRF sur la contrainte ``(user, page, name)``
    s'active (DRF n'ajoute le ``UniqueTogetherValidator`` que si TOUS les
    champs de la contrainte sont représentés dans le serializer — sans ce
    champ cachée, un doublon lèverait une ``IntegrityError`` (500) au lieu
    d'un 400 propre).
    """
    # Champ caché : rien à borner, l'utilisateur courant est le seul possible.
    scoped_relations = ('user',)
    user = serializers.HiddenField(default=serializers.CurrentUserDefault())
    # Nocturne 24/10 : un NUL dans le JSON libre est retiré (jsonb le refuse :
    # 500) ; ``ObjetJSON`` publie ``type: object``.
    payload = ObjetJSON(required=False)

    class Meta:
        model = SavedView
        fields = ['id', 'page', 'name', 'rank', 'payload', 'created_at', 'user']
        read_only_fields = ['created_at']
