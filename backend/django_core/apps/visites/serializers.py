"""VT2 — sérialiseurs de la visite technique terrain.

Portée VOLONTAIREMENT étroite : ce module ne sert QUE l'ÉCRITURE de l'entête
d'une visite (création / édition des champs libres). La LECTURE passe
intégralement par ``selectors.contexte_visite_terrain`` — l'agrégat du contrat
PACT10 est la seule forme servie en lecture, jamais un second rendu qui
divergerait en silence.

``statut`` est READ-ONLY (AUD515) : il ne change que par les transitions
dédiées (``terminer``/``valider``/``renvoyer``), jamais par un PATCH de champ.
"""
from rest_framework import serializers

from core.champs_stricts import ChaineStricte, IdInconnu404Mixin
from core.serializers import CompanyScopedRelationsMixin
from core.texte_libre import SansMontantMixin

from .models import VisiteTerrain
from .services import DUREE_MAX, DUREE_MIN

#: AVIS1 — même message que ``services.erreur_duree`` pour les deux bornes.
_MESSAGE_DUREE = f'Durée de visite : entre {DUREE_MIN} et {DUREE_MAX} minutes.'


class VisiteTerrainSerializer(SansMontantMixin, IdInconnu404Mixin, CompanyScopedRelationsMixin,
                              serializers.ModelSerializer):
    """Entête d'une visite : lead, commercial, date prévue, notes."""

    champs_ajoutables = ('notes', 'retour_terrain')

    # D-CHL5-74 — création seulement : la personne confirme qu'elle remplace la
    # visite déjà posée (sans lui : 409 ``visite_existante``).
    replanifier = serializers.BooleanField(required=False, write_only=True)

    class Meta:
        model = VisiteTerrain
        fields = [
            'id', 'lead', 'commercial', 'statut', 'date_prevue',
            'heure_debut', 'duree_minutes', 'date_realisee', 'notes', 'retour_terrain',
            'replanifier',
        ]
        read_only_fields = [
            'id', 'statut', 'date_realisee',
        ]
        # CI api-fuzz (PR #1601) — les bornes de durée sont DÉCLARÉES au
        # schéma (minimum/maximum) : une valeur hors bornes n'est plus un corps
        # « conforme » refusé. Le message reste celui de ``erreur_duree``.
        extra_kwargs = {
            'duree_minutes': {
                'min_value': DUREE_MIN, 'max_value': DUREE_MAX,
                'error_messages': {'min_value': _MESSAGE_DUREE,
                                   'max_value': _MESSAGE_DUREE}},
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # ENF11 — le dossier d'une visite est figé (``validate_lead``) : en
        # ÉDITION (PUT) le lead n'est plus exigé, sinon un PUT conforme au
        # schéma (qui ne déclare que ``notes``) répondait « lead obligatoire ».
        if self.instance is not None and 'lead' in self.fields:
            self.fields['lead'].required = False
        if self.instance is not None:
            self.fields.pop('replanifier', None)

    def validate_lead(self, value):
        """Le lead doit appartenir à la société de l'appelant (multi-tenant)."""
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None and value.company_id != company.id:
            raise serializers.ValidationError(
                "Ce lead n'appartient pas à votre société.")
        # ACVI2 (D-ACVI-1) — à la création, même porte que la fiche : la portée
        # du rôle ; terrain (ni ``crm_voir`` ni ``visites_valider``) : ses leads.
        user = getattr(request, 'user', None)
        if self.instance is None and user is not None:
            from apps.crm.portee_selectors import leads_en_portee
            from core.permissions import _user_has_or_legacy
            terrain = (getattr(user, 'role', None) is not None
                       and not _user_has_or_legacy(user, 'crm_voir')
                       and not _user_has_or_legacy(user, 'visites_valider'))
            if (value.owner_id != user.id if terrain
                    else not leads_en_portee(user).filter(pk=value.pk).exists()):
                raise serializers.ValidationError('Lead introuvable.')
        # ALEA11 — le dossier d'une visite est FIGÉ après sa création : ses
        # photos sont des pièces jointes du lead d'origine et ses événements
        # ont déjà atteint ce lead ; la déplacer laisserait les deux derrière.
        if self.instance is not None and value.pk != self.instance.lead_id:
            # ENF11 (nocturne 15/10) — la visite EN PLACE s'oppose : 409 (même
            # corps ``{lead: [message]}``), plus un 400 sur un corps conforme.
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat({'lead': [
                "Le dossier d'une visite ne se change pas : créez une "
                'nouvelle visite.']})
        return value

    def validate_date_prevue(self, value):
        """ALEA10 — en ÉDITION, la date prévue ne bouge que sur une visite
        BROUILLON et jamais vers le passé (validateur partagé avec
        ``services.planifier_visite``). À la création, les gardes vivent dans
        ``planifier_visite`` (qui les rapporte avec celle du commercial)."""
        if self.instance is None:
            return value
        from . import services

        message = services.erreur_modification_date_prevue(self.instance,
                                                           value)
        if message:
            # ENF11 (nocturne 15/10) — visite réalisée / jour déjà passé : l'état
            # (et la date du jour) s'opposent à une date bien formée → 409.
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat({'date_prevue': [message]})
        return value

    def validate_duree_minutes(self, value):
        """AVIS1 — durée de 1 à 600 minutes (la borne vit dans ``services``)."""
        from . import services

        message = services.erreur_duree(value)
        if message:
            raise serializers.ValidationError(message)
        return value

    def validate_commercial(self, value):
        if value is None:
            return value
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None:
            from . import services

            message = services.erreur_commercial(value, company.id)
            # ACVI71 — à la création, un compte désactivé est rapporté par
            # ``planifier_visite`` AVEC la garde de la date (les deux à la fois).
            if message and (self.instance is not None
                            or value.company_id != company.id):
                raise serializers.ValidationError(message)
        return value


#: Un caractère ni blanc (``str.isspace``) ni nul : la brique du motif ci-dessous.
_NON_BLANC = r'[^\s\u0000\u001c-\u001f\u0085]'
#: Motif publié d'une annulation : au moins TROIS caractères non blancs. Le
#: serveur applique exactement cette règle (``validate_motif``) : ni un corps
#: conforme refusé, ni un corps hors schéma accepté (api-fuzz).
MOTIF_ANNULATION = (r'^[^\u0000]*' + (_NON_BLANC + r'[^\u0000]*') * 3 + '$')


class _MotifAnnulation(ChaineStricte):
    motif_publie = MOTIF_ANNULATION


class VisiteAnnulerSerializer(serializers.Serializer):
    """Copilote vague 2 (VIS7) — corps de ``annuler`` : le MOTIF seul, de 3 à
    300 caractères (au moins trois non blancs). Jamais de société, de date ni de
    statut : l'annulation se fait sur la visite désignée par l'URL."""

    motif = _MotifAnnulation(min_length=3, max_length=300)

    def validate_motif(self, value):
        if sum(1 for caractere in value if not caractere.isspace()) < 3:
            raise serializers.ValidationError(
                'Le motif de l’annulation est obligatoire (3 caractères au moins).')
        return value


class VisiteRenvoiSerializer(serializers.Serializer):
    """VT3 — corps de l'action ``renvoyer`` (motif OBLIGATOIRE)."""

    photos = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=list)
    mesures = serializers.ListField(
        child=serializers.DictField(), required=False, default=list)
    # api-fuzz-full 27/10 — ``ChaineStricte`` publie le motif « non blanc,
    # sans NUL » que la validation applique (400 sur un corps « conforme »).
    motif = ChaineStricte(allow_blank=False)

    def validate_motif(self, value):
        if not (value or '').strip():
            raise serializers.ValidationError(
                'Le motif du renvoi est obligatoire : le commercial doit '
                'savoir exactement quoi refaire.')
        return value.strip()
