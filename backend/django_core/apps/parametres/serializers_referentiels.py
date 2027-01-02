"""WIR66 — sérialiseurs des référentiels société (TVA / conditions / unités).

Les trois modèles maîtres (``models_taxes``/``models_payment_terms``/
``models_units``) sont seedés à la création de société mais n'avaient aucune
API. Ces sérialiseurs les exposent en CRUD ; ``company`` est TOUJOURS forcée
côté serveur (jamais lue du corps), la clé technique (``code``) d'une entrée
existante ne peut pas migrer.
"""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.conflit_etat import ConflitEtat
from core.unicite import ConflitUnicite

from .bornes import (
    BORNES_CONDITION_PAIEMENT, BORNES_TAUX_TVA, kwargs_bornes,
)
from .montants_reglages import SansClesArgentMixin
from .requetes_strictes import TypageStrictParametres

from .models_payment_terms import ConditionPaiement
from .models_relance import (
    CADENCES_MOTEUR, DELAI_JOURS_ETAPE_MAX, ORDRE_ETAPE_MAX, Cadence,
    CadenceRelanceEtape,
)
from .models_taxes import TauxTVA
from .models_units import UniteMesure


@extend_schema_field({
    'type': 'string', 'nullable': True,
    # ENF11 — heures réelles seulement : « 62:60 » correspondait au motif
    # mais DRF le refuse (400) — requête « conforme » refusée.
    'pattern': r'^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$',
    'description': 'Heure HH:MM[:SS] (sans fuseau).'})
class HeureLocaleField(serializers.TimeField):
    """ENF8 — heure locale « HH:MM:SS » : ``format: time`` d'OpenAPI exige un
    fuseau (RFC 3339), que le serveur ne sert pas — schéma exact, comportement
    inchangé."""


class UniciteSocieteMixin:
    """APAR37 — unicité PAR SOCIÉTÉ validée au sérialiseur (400 sous le champ)
    au lieu d'un 500 ``IntegrityError``.

    La société est posée côté serveur (``core.mixins`` la force après la
    validation), si bien que le ``UniqueTogetherValidator`` de DRF — qui
    exige tous les champs dans le corps — ne s'applique jamais. On relit ici
    chaque ``unique_together`` / ``UniqueConstraint`` NON conditionnelle du
    modèle qui inclut ``company``, avec la société de la REQUÊTE."""

    #: Message sous le champ (surchargé par sérialiseur).
    message_doublon = 'Cette valeur existe déjà pour votre société.'

    def _contraintes_societe(self):
        meta = self.Meta.model._meta
        groupes = [tuple(g) for g in (meta.unique_together or ())]
        for c in meta.constraints:
            champs = tuple(getattr(c, 'fields', ()) or ())
            if champs and getattr(c, 'condition', None) is None:
                groupes.append(champs)
        return [g for g in groupes if 'company' in g]

    def run_validation(self, data=serializers.empty):
        attrs = super().run_validation(data)
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is None:
            return attrs
        for groupe in self._contraintes_societe():
            lookup = {'company': company}
            for champ in groupe:
                if champ == 'company':
                    continue
                if champ in attrs:
                    lookup[champ] = attrs[champ]
                elif self.instance is not None:
                    lookup[champ] = getattr(self.instance, champ)
                else:
                    field = self.Meta.model._meta.get_field(champ)
                    lookup[champ] = field.get_default()
            qs = self.Meta.model.objects.filter(**lookup)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                cible = next(c for c in groupe if c != 'company')
                # ENF11 — un doublon est un conflit D'ÉTAT (409), comme celui
                # que ``core.unicite`` rend quand le corps porte tous les
                # champs de la contrainte : le corps était conforme au schéma.
                raise ConflitUnicite(self.message_doublon, champs=[cible])
        return attrs


class TauxTVASerializer(TypageStrictParametres, UniciteSocieteMixin, serializers.ModelSerializer):
    message_doublon = 'Un taux avec ce code existe déjà.'  # APAR37

    class Meta:
        model = TauxTVA
        fields = ['id', 'code', 'libelle', 'taux', 'actif']
        extra_kwargs = kwargs_bornes(TauxTVA, BORNES_TAUX_TVA)

    def validate_code(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le code est requis.')
        return value

    def validate(self, attrs):
        # La clé technique ancre le seed/miroir : elle ne migre pas une fois
        # posée (on modifie un taux existant, on n'en renomme jamais le code).
        if self.instance is not None:
            new_code = attrs.get('code')
            if new_code and new_code != self.instance.code:
                # ENF11 — refus d'ÉTAT (code déjà posé) : 409, pas 400.
                raise ConflitEtat(
                    "Le code d'un taux existant ne peut pas changer.")
        return attrs


class ConditionPaiementSerializer(SansClesArgentMixin, TypageStrictParametres, UniciteSocieteMixin,
                                  serializers.ModelSerializer):
    cles_argent = frozenset({'escompte_pct'})  # D-CHL5-69
    message_doublon = 'Cette condition existe déjà.'  # APAR37

    class Meta:
        model = ConditionPaiement
        fields = [
            'id', 'libelle', 'delai_jours', 'fin_de_mois', 'escompte_pct',
            'actif',
        ]
        extra_kwargs = kwargs_bornes(
            ConditionPaiement, BORNES_CONDITION_PAIEMENT)

    def validate_libelle(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le libellé est requis.')
        return value


class UniteMesureSerializer(TypageStrictParametres, UniciteSocieteMixin, serializers.ModelSerializer):
    message_doublon = 'Une unité avec ce code existe déjà.'  # APAR37

    class Meta:
        model = UniteMesure
        fields = ['id', 'code', 'libelle', 'actif']

    def validate_code(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le code est requis.')
        return value

    def validate(self, attrs):
        # Le code = valeur portée par ``Produit.unite_stock`` (clé de miroir) :
        # on ne le renomme jamais sur une unité existante.
        if self.instance is not None:
            new_code = attrs.get('code')
            if new_code and new_code != self.instance.code:
                raise ConflitEtat(
                    "Le code d'une unité existante ne peut pas changer.")
        return attrs


class CadenceRelanceEtapeSerializer(TypageStrictParametres, UniciteSocieteMixin, serializers.ModelSerializer):
    """RELANCE FOUNDATION — gabarit de cadence de relance (Paramètres → CRM).

    Purement un ordonnancement de rappels internes (délai + canal + libellé),
    jamais un chiffre affiché au client."""

    message_doublon = 'Cette cadence a déjà une étape à cet ordre.'  # APAR37

    heure_cible = HeureLocaleField(required=False, allow_null=True)

    class Meta:
        model = CadenceRelanceEtape
        # MRY4 — forme `cadence_relance_v2` (contrat MRY25).
        # CAD43 — `samedi_ok` s'AJOUTE en fin de forme (contrat
        # `cadence_relance_v2`) : aucun champ retiré ni déplacé.
        # PARAM-CADENCE (25/09/2026) — `cle` s'AJOUTE en fin de forme, en
        # LECTURE SEULE : c'est la clé stable par laquelle le moteur retrouve
        # un barreau des cadences `apres_contact`/`visite` ; l'écran ne la
        # pose jamais (vide sur un barreau ajouté à la main).
        fields = ['id', 'cadence', 'ordre', 'delai_jours', 'delai_minutes',
                  'heure_cible', 'canal', 'libelle', 'template_cle',
                  'dimanche_ok', 'actif', 'samedi_ok', 'cle']
        read_only_fields = ['cle']
        # ENF11 (api-fuzz) — bornes 0 à 1439 PUBLIÉES au schéma ET tenues par
        # ce seul champ (aide du modèle : « 0 à 1439 ») : un minimum/maximum
        # absent du contrat laissait le fuzz envoyer 2147483647 « conforme » et
        # recevoir 400. Au-delà de 1439, l'appelant voulait dire « un jour de
        # plus » (MRY4) ; un négatif tombait en 500 selon le moteur (CAD29).
        extra_kwargs = {
            # CI #1001 fuzz — plafonds métier (voir ``ORDRE_ETAPE_MAX``).
            'ordre': {'max_value': ORDRE_ETAPE_MAX},
            'delai_jours': {'max_value': DELAI_JOURS_ETAPE_MAX},
            'delai_minutes': {
                'min_value': 0, 'max_value': 1439,
                'error_messages': {
                    'max_value': 'Le délai en minutes doit rester sous 1440 '
                                 '(24 h) — au-delà, utiliser le délai en jours.',
                    'min_value': 'Le délai en minutes ne peut pas être négatif '
                                 '— il va de 0 à 1439.'}}}

    def validate(self, attrs):
        # PARAM-CADENCE — un barreau à clé moteur appartient à SA cadence : le
        # déplacer dans une autre ferait disparaître une étape de la chaîne
        # (le moteur le cherche dans la sienne) et en créerait une orpheline
        # ailleurs. Le supprimer reste permis — le moteur retombe alors sur le
        # défaut de la plateforme (pilier) ou saute la marche (palier).
        instance = getattr(self, 'instance', None)
        cadence = attrs.get('cadence')
        if (instance is not None and (instance.cle or '')
                and cadence is not None and cadence != instance.cadence):
            raise ConflitEtat(
                '« Cadence » : ce barreau est une étape du moteur (clé '
                f'« {instance.cle} ») — il reste dans sa cadence. Modifiez '
                'son libellé, son délai, son canal ou son heure, ou '
                'désactivez-le.')
        return attrs

    def validate_libelle(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le libellé est requis.')
        return value


MESSAGE_CADENCE_MOTEUR = (
    'Les barreaux de cette cadence sont fixés par leur clé ; '
    'modifiez-les, ne les ajoutez pas.')


class _CadenceAjoutable(serializers.ChoiceField):
    """ENF11 — cadence d'un barreau AJOUTÉ : les cadences moteur sont exclues
    du schéma (le moteur ne lit que leurs barreaux à clé) ; la valeur reste
    refusée avec le message historique (D3), sous le champ ``cadence``."""

    def to_internal_value(self, data):
        if isinstance(data, str) and data in CADENCES_MOTEUR:
            raise serializers.ValidationError(MESSAGE_CADENCE_MOTEUR)
        return super().to_internal_value(data)


class CadenceRelanceEtapeCreationSerializer(CadenceRelanceEtapeSerializer):
    """Corps de ``POST cadence-relance/`` : mêmes champs que la lecture/
    modification, ``cadence`` restreinte aux cadences où l'ajout est permis."""

    cadence = _CadenceAjoutable(
        choices=[(valeur, libelle) for valeur, libelle in Cadence.choices
                 if valeur not in CADENCES_MOTEUR],
        required=False)

    class Meta(CadenceRelanceEtapeSerializer.Meta):
        pass
