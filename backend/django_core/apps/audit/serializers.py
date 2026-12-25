"""Sérialisation des entrées du Journal d'activité (lecture seule)."""
from functools import reduce
from operator import or_
from typing import Optional
from zoneinfo import ZoneInfo

from django.core.exceptions import FieldDoesNotExist
from django.db.models import Q
from rest_framework import serializers

from apps.parametres.journal_montants import champs_fermes

from .models import AuditLog

CASABLANCA = ZoneInfo('Africa/Casablanca')

#: ALEC14 — champs du journal générique sous droit : (app, modèle, champ) →
#: propriété de l'utilisateur qui en autorise la lecture (table unique).
CHAMPS_SOUS_DROIT = {
    ('ventes', 'devis', 'marge_snapshot'): 'can_view_marge',
    ('sav', 'ticket', 'cout'): 'can_view_buy_prices',
    ('stock', 'mouvementstock', 'cout_unitaire'): 'can_view_buy_prices',
}


#: Le profil société : son diff recopie les réglages (D-CHL5-65).
PROFIL_SOCIETE = ('parametres', 'companyprofile')


def champs_caches_du_type(ct, user):
    """Champs du modèle ``ct`` que ``user`` n'a pas le droit de lire."""
    if ct is None or user is None:
        return set()
    cible = (ct.app_label, ct.model)
    caches = {champ for (app, modele, champ), prop in CHAMPS_SOUS_DROIT.items()
              if (app, modele) == cible and not getattr(user, prop, True)}
    return caches | champs_fermes(user) if cible == PROFIL_SOCIETE else caches


def champs_caches(entree, user):
    """ALEC14 — champs de ``entree`` que ``user`` n'a pas le droit de lire."""
    return champs_caches_du_type(entree.content_type if entree.content_type_id else None, user)


def ligne_entierement_cachee(entree, user):
    """ALEC14 — une ligne dont le diff ne porte QUE des champs cachés disparaît."""
    caches, ch = champs_caches(entree, user), entree.changes
    return bool(caches and isinstance(ch, list) and ch) and all(
        isinstance(c, dict) and c.get('field') in caches for c in ch)


def sans_reglages_fermes(qs, user):
    """D-CHL5-65 — ``qs`` (``AuditLog``) sans les lignes du profil société qui ne
    portent QUE des réglages fermés à ``user`` : absentes de la liste, du détail et
    des comptes. Une ligne mixte reste, privée de ces champs (``get_detail``)."""
    fermes = champs_fermes(user)
    if not fermes:
        return qs
    app, modele = PROFIL_SOCIETE
    porte = reduce(or_, (Q(changes__contains=[{'field': champ}]) for champ in sorted(fermes)))
    candidates = AuditLog.objects.filter(
        porte, content_type__app_label=app, content_type__model=modele,
        company_id=user.company_id).select_related('content_type')
    cachees = [e.pk for e in candidates if ligne_entierement_cachee(e, user)]
    return qs.exclude(pk__in=cachees) if cachees else qs


class AuditLogSerializer(serializers.ModelSerializer):
    utilisateur = serializers.SerializerMethodField()
    action_label = serializers.CharField(
        source='get_action_display', read_only=True)
    module = serializers.SerializerMethodField()
    model = serializers.SerializerMethodField()
    timestamp_local = serializers.SerializerMethodField()
    detail = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = (
            'id', 'action', 'action_label', 'utilisateur', 'actor_username',
            'module', 'model', 'object_id', 'object_repr', 'detail',
            'timestamp', 'timestamp_local', 'via_portail',
        )

    # ENF11 — annotations de retour = type publié au schéma OpenAPI.
    def get_utilisateur(self, obj) -> str:
        if obj.user_id:
            return obj.user.username
        return obj.actor_username or 'Système'

    def get_module(self, obj) -> str:
        return obj.content_type.app_label if obj.content_type_id else ''

    def get_model(self, obj) -> str:
        return obj.content_type.model if obj.content_type_id else ''

    def get_detail(self, obj) -> str:
        """AMON95 — une ligne UPDATE générique (``signals._on_post_save``) ne
        porte que le diff ``changes`` (déjà caviardé, ASEC8) : le Journal le
        rend « Champ : ancien → nouveau » au lieu de « — »."""
        if obj.detail or not isinstance(obj.changes, list):
            return obj.detail or ''
        caches = champs_caches(obj, getattr(self.context.get('request'), 'user', None))  # ALEC14
        changes = [c for c in obj.changes if not (isinstance(c, dict) and c.get('field') in caches)]
        modele = obj.content_type.model_class() if obj.content_type_id else None
        morceaux = []
        for c in changes[:5]:
            if not isinstance(c, dict):
                continue
            nom = c.get('field') or ''
            try:
                nom = str(modele._meta.get_field(nom).verbose_name).capitalize()
            except (AttributeError, FieldDoesNotExist):  # modèle ou champ disparu : nom brut
                pass
            ancien, nouveau = c.get('old'), c.get('new')
            morceaux.append(f'{nom} : {"—" if ancien in (None, "") else ancien} → '
                            f'{"—" if nouveau in (None, "") else nouveau}')
        if len(changes) > 5:
            morceaux.append(f'… (+{len(changes) - 5})')
        return ' ; '.join(morceaux)

    def get_timestamp_local(self, obj) -> Optional[str]:
        # Affichage Casablanca (la base stocke en UTC).
        if obj.timestamp is None:
            return None
        return obj.timestamp.astimezone(CASABLANCA).isoformat()
