"""XS-F26 — bloc « supervision » de la fiche équipement, lu sur la fiche de
supervision du chantier (relation inverse, aucun import de ``monitoring``).
Les identifiants (``credentials``) ne sont jamais lus ni servis."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


class SupervisionSerializer(serializers.Serializer):
    etat = serializers.ChoiceField(choices=['reliee', 'eteinte', 'a_verifier'])
    fournisseur = serializers.CharField(allow_null=True)
    derniere_synchro = serializers.CharField(allow_null=True)


def supervision_equipement(equipement):
    config = getattr(equipement.installation, 'monitoring_config', None)
    if (config is None or config.company_id != equipement.company_id
            or config.provider == 'noop'):
        return {'etat': 'a_verifier', 'fournisseur': None,
                'derniere_synchro': None}
    synchro = config.last_sync
    return {'etat': 'reliee' if config.enabled else 'eteinte',
            'fournisseur': config.provider,
            'derniere_synchro': synchro.isoformat() if synchro else None}


class SupervisionFicheMixin(serializers.Serializer):
    """Champ servi sur la fiche seule (``retrieve``) ; ``null`` ailleurs."""

    supervision = serializers.SerializerMethodField()

    @extend_schema_field(SupervisionSerializer(allow_null=True))
    def get_supervision(self, obj):
        vue = self.context.get('view')
        if getattr(vue, 'action', None) != 'retrieve':
            return None
        return supervision_equipement(obj)
