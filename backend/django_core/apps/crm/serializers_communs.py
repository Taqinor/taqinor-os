"""Outils partagés des sérialiseurs CRM : masquage PII, mixins de portée,
validateur d'unicité et champs maison (déplacés de ``serializers.py``)."""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from rest_framework import serializers
from rest_framework.validators import UniqueValidator
from drf_spectacular.drainage import set_override

from core.champs_stricts import DecimalSouple
from core.parseurs import ObjetJSON
from core.serializers import (
    model_is_company_scoped, request_company_id, scope_related_field,
)

from .models import Client
from .champs_lead import (
    LienMaps, ListeJours, ListeMois, ReleveConso, TrancheDeclaree,
    schema_cos_phi,
)


# ── LW29/CRX19 — PII du lead : une SEULE liste, un SEUL masquage ────────────
#
# ``LeadSerializer`` masque déjà ces six champs pour un rôle sans
# ``client_pii_voir``… mais le CHATTER les recopiait en clair dans
# ``old_value``/``new_value`` : « telephone : 0612345678 → 0698765432 » restait
# lisible par tout le monde. Le masquage vit donc AU NIVEAU DU SÉRIALISEUR
# d'activité, donc PAR CONSTRUCTION sur les trois surfaces qui servent le
# chatter (action ``historique``, ``chatter_recent`` embarqué au retrieve, et
# l'enveloppe uniforme ARC9).
#: CAD144 — + le téléphone du contact SECONDAIRE (co-associé, technicien) :
#: un numéro reste une PII, qu'il soit le premier ou le second de la fiche.
#: ACRM5 — + la clé normalisée du numéro (``phone_normalise``, exposée par
#: ``fields='__all__'``) : le numéro masqué ressortait en clair sous sa forme
#: de dédoublonnage.
LEAD_PII_FIELDS = ('telephone', 'email', 'adresse', 'whatsapp',
                   'gps_lat', 'gps_lng', 'lien_maps',
                   'contact_secondaire_telephone', 'phone_normalise',
                   'whatsapp_normalise',  # ACRM32
                   'email_normalise', 'contact_secondaire_email',
                   'adresse_siege')  # ALEC31

#: Remplacement affiché à la place d'une valeur PII masquée.
PII_MASQUE = '•••'


def pii_masquee_pour(user) -> bool:
    """Condition UNIQUE du masquage PII (LW29) : ``user`` connu et privé de
    ``client_pii_voir``. Sans utilisateur (rendu serveur/interne, tâche de
    fond), rien n'est masqué — comportement historique."""
    return user is not None and not getattr(user, 'can_view_client_pii', True)


def masquer_pii_dict(dico, user, champs=LEAD_PII_FIELDS):
    """ACRM4 — la MÊME règle (``pii_masquee_pour``) appliquée à un dict fait
    main (doublons, rapprochement client, autocomplete…) : chaque champ PII
    présent est vidé (``None``, comme ``ClientSerializer``/``LeadSerializer``)
    pour un rôle sans ``client_pii_voir``. Rend le dict (modifié sur place)."""
    if pii_masquee_pour(user):
        for name in champs:
            if name in dico:
                dico[name] = None
    return dico


class _CurrentCompanyDefault:
    """Société du user courant, injectée CÔTÉ SERVEUR (jamais lue du corps
    de la requête). Satisfait le validateur d'unicité (company, email) qui,
    sinon, exigeait `company` dans le payload — cassait « Nouveau client »."""
    requires_context = True

    def __call__(self, serializer_field):
        return serializer_field.context['request'].user.company


# ── CRX13 — relations NUES re-scopées société (primitive CRX12) ──────────────
#
# Treize relations d'``apps/crm`` étaient déclarées (ou auto-construites) avec
# un queryset NON scopé : un POST/PATCH pouvait donc rattacher l'objet à une
# ligne d'une AUTRE société, et l'erreur renvoyée servait d'ORACLE d'existence.
# Le re-scope se fait par PROMOTION du champ déjà construit
# (``core.serializers.scope_related_field``) plutôt que par re-déclaration :
# les arguments d'origine (``required``, ``allow_null``, ``source``, messages)
# sont conservés à l'identique — seule la résolution de l'id change. Un champ
# déjà en lecture seule, ou dont la cible n'a pas de ``company``, est ignoré.


class _CompanyScopedRelationsMixin:
    """Re-scope société les relations nommées dans ``scoped_relations``.

    Posé en PREMIÈRE base du sérialiseur : un ``get_fields`` propre au
    sérialiseur (ClientSerializer, LeadSerializer) reste prioritaire et appelle
    ``super()``, donc la promotion s'applique dans tous les cas.
    """

    #: Noms de champs de relation à re-scoper sur ``request.user.company``.
    scoped_relations: tuple = ()

    def get_fields(self):
        fields = super().get_fields()
        for name in self.scoped_relations:
            field = fields.get(name)
            if field is not None:
                scope_related_field(field)
        return fields


class _LeadDeLaSocieteMixin(_CompanyScopedRelationsMixin):
    """L5F-033 — ``lead`` appartient à la société de la requête. Le re-scope
    laisse passer un superutilisateur SANS société : il reste refusé ici, comme
    avant, jamais une ligne écrite chez une société au hasard."""

    scoped_relations = ('lead',)

    def validate_lead(self, value):
        req = self.context.get('request')
        if req and value.company_id != getattr(req.user, 'company_id', None):
            raise serializers.ValidationError('Lead inconnu.')
        return value


#: ACRM8 — la réponse d'un lead hors portée, IDENTIQUE à un id inexistant.
LEAD_INTROUVABLE = 'Lead introuvable.'


class _LeadEnPorteeMixin:
    """ACRM8 — le champ ``lead`` d'un sérialiseur ENFANT n'accepte que les
    leads de la PORTÉE de l'utilisateur (``selectors.leads_en_portee``) :
    hors portée ou inexistant → la même erreur ``{lead: ["Lead
    introuvable."]}``. Posé en PREMIÈRE base (avant
    ``_CompanyScopedRelationsMixin``) : la portée resserre le re-scope société.
    Sans requête (rendu interne), rien ne change.

    ACRM52 — ``champs_lead_portee`` nomme les champs lead bornés (défaut
    ``lead`` ; ex. ``filleul_lead`` pour un parrainage)."""

    champs_lead_portee = ('lead',)

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request') if hasattr(
            self, 'context') else None
        user = getattr(request, 'user', None)
        for nom in self.champs_lead_portee:
            field = fields.get(nom)
            if (field is not None and not field.read_only
                    and getattr(field, 'queryset', None) is not None
                    and user is not None and user.is_authenticated):
                from .selectors import leads_en_portee
                field.queryset = leads_en_portee(user)
                field.error_messages = dict(
                    field.error_messages, does_not_exist=LEAD_INTROUVABLE,
                    incorrect_type=LEAD_INTROUVABLE)
        return fields


#: ACRM52 — la réponse d'un client hors portée, IDENTIQUE à un id inexistant.
CLIENT_INTROUVABLE = 'Client inconnu.'


class _ClientEnPorteeMixin:
    """ACRM52 — symétrique de ``_LeadEnPorteeMixin`` pour les champs CLIENT
    d'un sérialiseur ENFANT (``champs_client_portee``) : seuls les clients de
    la PORTÉE de l'utilisateur (``scope_client_queryset``, la règle des
    lectures ``_PorteeEnfantsMixin``) sont acceptés ; hors portée ou
    inexistant → la même erreur. Sans requête (rendu interne), rien ne
    change."""

    champs_client_portee = ('client',)

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get('request') if hasattr(
            self, 'context') else None
        user = getattr(request, 'user', None)
        for nom in self.champs_client_portee:
            field = fields.get(nom)
            if (field is not None and not field.read_only
                    and getattr(field, 'queryset', None) is not None
                    and user is not None and user.is_authenticated):
                from core.scoping import scope_client_queryset
                field.queryset = scope_client_queryset(
                    Client.objects.filter(company_id=user.company_id), user)
                field.error_messages = dict(
                    field.error_messages, does_not_exist=CLIENT_INTROUVABLE,
                    incorrect_type=CLIENT_INTROUVABLE)
        return fields


class _CompanyScopedUniqueValidator(UniqueValidator):
    """``UniqueValidator`` dont le queryset est re-scopé société.

    Le validateur d'unicité auto-généré par DRF pour un champ ``unique``
    interroge TOUTES les sociétés : répondre « déjà utilisé » sur un id qui
    n'appartient pas au demandeur révèle l'existence d'une ligne voisine. On
    restreint donc la recherche à la société de la requête. Sans requête (rendu
    interne) ou pour un acteur sans société, le comportement d'origine est
    conservé à l'identique.
    """

    def __call__(self, value, serializer_field):
        company_id = request_company_id(serializer_field.context)
        if company_id is not None and model_is_company_scoped(
                self.queryset.model):
            scoped = UniqueValidator(
                queryset=self.queryset.filter(company_id=company_id),
                message=self.message, lookup=self.lookup)
            return scoped(value, serializer_field)
        return super().__call__(value, serializer_field)


def _scope_unique_validators(field):
    """Remplace les ``UniqueValidator`` d'un champ par leur version scopée."""
    if field is None:
        return
    validators = getattr(field, 'validators', None)
    if not validators:
        return
    field.validators = [
        _CompanyScopedUniqueValidator(
            queryset=v.queryset, message=v.message, lookup=v.lookup)
        if type(v) is UniqueValidator else v
        for v in validators
    ]


class LeadDecimalField(DecimalSouple):
    """ALEA17 — un nombre décimal du LEAD, NORMALISÉ au lieu d'être refusé.

    Règle fondateur « normaliser plutôt que refuser » (08/09/2026) : un GPS
    collé à 7 décimales (33.5731104, constaté en direct le 07/10/2026 : 15
    PATCH 400 en ~20 s, toast « pas plus de 6 chiffres » en boucle) ou une
    facture « 450,555 » sont des intentions limpides. La valeur est arrondie
    au nombre de décimales DU MODÈLE (demi-supérieur, ``ROUND_HALF_UP``) et la
    virgule décimale est acceptée. Ce qui n'est pas un nombre reste refusé en
    nommant le champ ; ``max_digits`` et les bornes (validateurs du modèle,
    ex. GPS [-90, 90] / [-180, 180]) restent appliqués par DRF.

    Appliquée à TOUS les ``DecimalField`` de ``Lead`` par le mapping de
    ``LeadSerializer`` (aucune liste écrite à la main)."""

    def to_internal_value(self, data):
        brut = data.strip().replace(',', '.') if isinstance(data, str) else data
        if self.decimal_places is not None and not isinstance(brut, bool):
            try:
                valeur = Decimal(str(brut))
                if valeur.is_finite():
                    pas = Decimal(1).scaleb(-self.decimal_places)
                    brut = str(valeur.quantize(pas, rounding=ROUND_HALF_UP))
            except (InvalidOperation, TypeError, ValueError):
                pass  # DRF refusera en nommant le champ
        return super().to_internal_value(brut)


#: AGQ10 / api-fuzz (24/10/2026) — motif de la branche « chaîne » du schéma :
#: 0 exclu, une décimale, ≤ 7 (« 0 » et « 7.5 » ne sont plus « conformes au
#: schéma » alors que le serveur les refuse en nommant le champ).
MOTIF_JOURS_IRRIGATION = r'^(?:0\.[1-9]|[1-6](?:\.\d)?|7(?:\.0)?)$'


class _JoursIrrigationField(LeadDecimalField):
    """Jours d'irrigation par semaine : les bornes publiées valent pour les
    DEUX branches du schéma (nombre : minimum/maximum ; chaîne : motif)."""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        branches = [
            {'type': 'string', 'format': 'decimal',
             'pattern': MOTIF_JOURS_IRRIGATION},
            {'type': 'number', 'minimum': 0.1, 'maximum': 7.0}]
        set_override(self, 'field', {'anyOf': [
            dict(b, nullable=True) if self.allow_null else b
            for b in branches]})


class _PuissanceKwField(LeadDecimalField):
    """Puissance d'ÉQUIPEMENT saisie en kW (questionnaire d'appel).

    Relevé fondateur 08/09/2026 (lead Ali Mahraz) : une valeur tapée en WATTS
    (« 2800 » pour une clim de 2,8 kW) dépassait les 3 chiffres entiers du
    champ et faisait échouer TOUTE l'autosauvegarde du lead, avec pour seul
    message « pas plus de 3 chiffres avant la virgule » — sans nommer le
    champ. Aucun équipement domestique de ce questionnaire n'atteint 200 kW :
    une valeur ≥ 200 est lue comme des WATTS et ramenée en kW (2800 → 2,80).
    C'est une conversion d'unité tracée par le chatter (ancien → nouveau),
    jamais un chiffre inventé ; une saisie en kW reste intacte."""

    SEUIL_WATTS = Decimal('200')
    #: ERR-ENF11-FUZZ-CRM — plafond de la saisie en WATTS (100 kW), publié :
    #: au-delà, ``valeur / 1000`` dépasse les 3 chiffres entiers du champ.
    MAX_WATTS = Decimal('99999.99')

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        branches = [
            {'type': 'string', 'format': 'decimal', 'pattern': (
                r'^(?:-\d{1,3}(?:\.\d{0,2})?|-?\.\d{1,2}'
                r'|\d{1,5}(?:\.\d{0,2})?)$')},
            {'type': 'number', 'minimum': -999.99,
             'maximum': float(self.MAX_WATTS)}]
        set_override(self, 'field', {'anyOf': [
            dict(b, nullable=True) if self.allow_null else b
            for b in branches]})

    def to_internal_value(self, data):
        brut = data.strip().replace(',', '.') if isinstance(data, str) else data
        try:
            valeur = Decimal(str(brut))
        except (InvalidOperation, TypeError, ValueError):
            return super().to_internal_value(data)
        if not valeur.is_finite():
            return super().to_internal_value(data)
        if valeur > self.MAX_WATTS:
            self.fail('max_value', max_value=self.MAX_WATTS)
        if valeur >= self.SEUIL_WATTS:
            brut = str((valeur / Decimal('1000')).quantize(Decimal('0.01')))
        return super().to_internal_value(brut)


class CosPhiLead(LeadDecimalField):
    """``Lead.cos_phi`` : le schéma de requête publie ]0 ; 1] (le modèle refuse
    0) — chaîne OU nombre, comme les autres décimaux du lead."""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        set_override(self, 'field', schema_cos_phi(self.allow_null))


#: Champs de ``Lead`` dont le schéma de requête est précis (``champs_lead``).
CHAMPS_LEAD_EXACTS = {
    'cos_phi': CosPhiLead, 'lien_maps': LienMaps, 'releve_conso': ReleveConso,
    'mois_irrigation': ListeMois, 'fermeture_mois': ListeMois,
    'jours_ouverture': ListeJours, 'facture_tranche_declaree': TrancheDeclaree,
    'reponses_categorie': ObjetJSON,
}


def nom_affichable_lead(lead) -> str:
    """Le nom affiché d'un lead dans la file (« Nom Prénom ») — ``lead_nom``
    de ``RelanceEtapeSerializer``, partagé avec le bloc « Contrôle du suivi »
    (``controle_suivi.py``) : une seule règle, jamais deux qui divergent."""
    if lead is None:
        return ''
    return f'{lead.nom} {lead.prenom or ""}'.strip()


def nom_affichable_responsable(user) -> str | None:
    """Le nom affiché du RESPONSABLE d'un lead — ``lead_owner_nom`` de
    ``RelanceEtapeSerializer`` (prénom + nom, login en dernier recours),
    ``None`` sans responsable. Partagé avec ``controle_suivi.py`` : aucun
    prénom en dur."""
    from core.user_display import nom_affiche
    return nom_affiche(user)
