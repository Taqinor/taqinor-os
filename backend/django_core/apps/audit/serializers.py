"""Sérialisation des entrées du Journal d'activité (lecture seule)."""
import re
from typing import Optional
from zoneinfo import ZoneInfo

from django.core.exceptions import FieldDoesNotExist
from rest_framework import serializers

from apps.parametres.montants_reglages import VALEUR_RESERVEE, valeur_de_journal_reservee
from core.jetons import champ_de_jeton, masquer_jetons

from .models import AuditLog
from .selectors import nom_de_reference

CASABLANCA = ZoneInfo('Africa/Casablanca')

#: ALEC14 — champs du journal générique sous droit : (app, modèle, champ) →
#: propriété de l'utilisateur qui en autorise la lecture (table unique).
CHAMPS_SOUS_DROIT = {
    ('ventes', 'devis', 'marge_snapshot'): 'can_view_marge',
    ('sav', 'ticket', 'cout'): 'can_view_buy_prices',
    ('stock', 'mouvementstock', 'cout_unitaire'): 'can_view_buy_prices',
}


def champs_caches(entree, user):
    """ALEC14 — champs de ``entree`` que ``user`` n'a pas le droit de lire."""
    ct = entree.content_type if user is not None and entree.content_type_id else None
    return {champ for (app, modele, champ), prop in CHAMPS_SOUS_DROIT.items()
            if ct and (app, modele) == (ct.app_label, ct.model) and not getattr(user, prop, True)}


def ligne_entierement_cachee(entree, user):
    """ALEC14 — une ligne dont le diff ne porte QUE des champs cachés disparaît."""
    caches, ch = champs_caches(entree, user), entree.changes
    return bool(caches and isinstance(ch, list) and ch) and all(
        isinstance(c, dict) and c.get('field') in caches for c in ch)


def valeur_masquee(content_type, champ, user):
    """Réglage de la société dont seul le Directeur lit les valeurs : la ligne
    reste au journal, sans l'ancienne ni la nouvelle."""
    return bool(content_type) and (content_type.app_label, content_type.model) == (
        'parametres', 'companyprofile') and valeur_de_journal_reservee(champ, user)


def changement_de_lien(nom, ancien, nouveau):
    """D10 — un champ qui porte le jeton d'un lien public se lit comme un
    geste (« Lien client : créé »), jamais comme une valeur."""
    lien = re.sub(r'\s*\b(token|jeton)\b\s*', ' ', nom.replace('_', ' '),
                  flags=re.I).strip().capitalize()
    if not lien.startswith('Lien'):  # « Share token », « Token »…
        lien = 'Lien public'
    if ancien in (None, ''):
        geste = 'créé'
    else:
        geste = 'supprimé' if nouveau in (None, '') else 'remplacé'
    return f'{lien} : {geste}'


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

    def to_representation(self, instance):
        # D10 — les lignes écrites avant le masquage portent encore le jeton.
        donnees = super().to_representation(instance)
        donnees['object_repr'] = masquer_jetons(donnees['object_repr'])
        donnees['detail'] = masquer_jetons(donnees['detail'])
        return donnees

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
        lecteur = getattr(self.context.get('request'), 'user', None)
        caches = champs_caches(obj, lecteur)  # ALEC14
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
            if valeur_masquee(obj.content_type, c.get('field'), lecteur):
                morceaux.append(f'{nom} : modifié ({VALEUR_RESERVEE})')
                continue
            ancien, nouveau = c.get('old'), c.get('new')
            if champ_de_jeton(c.get('field')):
                morceaux.append(changement_de_lien(nom, ancien, nouveau))
                continue
            cache = self.context.setdefault('noms_de_reference', {})
            ancien, nouveau = (
                nom_de_reference(modele, c.get('field'), c.get(cle),
                                 obj.company_id, cache)
                for cle in ('old', 'new'))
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
