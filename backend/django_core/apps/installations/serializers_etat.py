"""ACHT1427 — la forme « état » d'un chantier, servie au seul lecteur de l'état.

Décision fondateur du 19/12/2026 : le Commercial lit l'ÉTAT de ses chantiers,
rien d'autre. Sérialiseur DÉDIÉ (jamais un masquage de champs du sérialiseur
complet) : une clé absente ici n'est servie par aucune route à ce lecteur —
ni argent, ni matériel, ni coûts, ni actes, photos, check-list, réserves,
notes, équipe, planning, interventions, téléphone ou GPS du site.
Contrat : ``contract_samples/chantier_vue_etat.json``.
"""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .entete_chantier import _nom_client, frise
from .models import Installation

#: Indicateur servi : l'écran lit ``vue``, jamais le rôle.
VUE_ETAT = 'etat'


class InstallationEtatSerializer(serializers.ModelSerializer):
    """Lecture seule. ``frise`` / ``etape_rang`` / ``etape_total`` : détail
    seulement (``null`` en liste, la frise lit le journal du chantier)."""

    vue = serializers.SerializerMethodField()
    client_nom = serializers.SerializerMethodField()
    ville = serializers.CharField(source='site_ville', read_only=True, allow_null=True)
    statut_display = serializers.CharField(source='get_statut_display', read_only=True)
    statut_canonique = serializers.SerializerMethodField()
    statut_ordre = serializers.SerializerMethodField()
    date_pose = serializers.SerializerMethodField()
    retard = serializers.SerializerMethodField()
    devis_reference = serializers.SerializerMethodField()
    frise = serializers.SerializerMethodField()
    etape_rang = serializers.SerializerMethodField()
    etape_total = serializers.SerializerMethodField()

    class Meta:
        model = Installation
        fields = [
            'vue', 'id', 'reference', 'client_nom', 'ville', 'statut',
            'statut_display', 'statut_canonique', 'statut_ordre', 'annule',
            'date_pose', 'retard', 'devis', 'devis_reference', 'lead',
            'frise', 'etape_rang', 'etape_total',
        ]
        read_only_fields = [
            'vue', 'id', 'reference', 'client_nom', 'ville', 'statut',
            'statut_display', 'statut_canonique', 'statut_ordre', 'annule',
            'date_pose', 'retard', 'devis', 'devis_reference', 'lead',
            'frise', 'etape_rang', 'etape_total',
        ]

    def _detail(self):
        view = self.context.get('view')
        return getattr(view, 'action', None) == 'retrieve'

    def _frise(self, obj):
        cache = self.__dict__.setdefault('_frises', {})
        if obj.pk not in cache:
            cache[obj.pk] = frise(obj)
        return cache[obj.pk]

    @extend_schema_field(serializers.CharField())
    def get_vue(self, obj):
        return VUE_ETAT

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_nom(self, obj):
        return _nom_client(obj)

    @extend_schema_field(serializers.CharField())
    def get_statut_canonique(self, obj):
        return Installation.canonical_statut(obj.statut)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_statut_ordre(self, obj):
        ordre = list(Installation.STATUT_ORDER)
        statut = Installation.canonical_statut(obj.statut)
        return ordre.index(statut) if statut in ordre else None

    @extend_schema_field(serializers.DateField(allow_null=True))
    def get_date_pose(self, obj):
        # Règle unique ``date_de_pose`` : en liste, les poses de la page lues
        # en une requête (``poses_etat`` posé par la vue) ; au détail, la règle.
        from .date_de_pose import date_de_pose
        return date_de_pose(obj, poses=self._poses(obj))

    def _poses(self, obj):
        poses = self.context.get('poses_etat')
        return None if poses is None else poses.get(obj.pk, [])

    @extend_schema_field(serializers.DictField())  # {en_retard, jours}
    def get_retard(self, obj):
        from core.dates import aujourd_hui_local
        from .retard_chantier import retard_du_chantier
        return retard_du_chantier(obj, aujourd_hui_local(), self._poses(obj))

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_devis_reference(self, obj):
        devis = obj.devis if obj.devis_id else None
        return getattr(devis, 'reference', None)

    @extend_schema_field(serializers.ListField(child=serializers.DictField(), allow_null=True))
    def get_frise(self, obj):
        return self._frise(obj)[0] if self._detail() else None

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_etape_rang(self, obj):
        return self._frise(obj)[1] if self._detail() else None

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_etape_total(self, obj):
        return len(Installation.STATUT_ORDER) if self._detail() else None
