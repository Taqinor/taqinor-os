import datetime
import re

from drf_spectacular.utils import extend_schema_field
from core.champs_stricts import (
    ChaineStricte, ChampsStrictsMixin, DecimalSouple, ChampsStrictsSansDecimalMixin, IdInconnu404Mixin,
)
from rest_framework import serializers

from apps.parametres.montants_reglages import CLES_ARGENT_REGLE, SansClesArgentMixin
from apps.parametres.texte_modele import refus_accolade
from core.conflit_etat import ConflitEtat
from core.mixins import SameCompanyFKSerializerMixin
from core.parseurs import ObjetJSON

from .actions import (
    SET_FIELD_TARGETS, set_field_autorise, set_field_champs_autorises,
)
from .models import (
    ActionType, ApprovalDelegation, ApprovalRequest, ApprovalRequestType,
    AutomationApproval, AutomationRule, AutomationRuleVersion, AutomationRun,
    IncomingWebhookTrigger, TriggerType, record_state_change_targets,
)

#: AMSG68 — clés d'``action_config`` qui portent le texte d'un e-mail.
CLES_CORPS_EMAIL = ('body', 'message', 'template')

#: Clés d'``action_config`` rendues avec leurs ``{mot}`` à l'envoi.
CLES_TEXTE = ('body', 'message', 'subject', 'sujet', 'objet', 'description')


def _refus_accolades_config(cfg):
    """Le premier refus d'accolade d'une action, sous-actions comprises."""
    if isinstance(cfg, list):
        return next(filter(None, map(_refus_accolades_config, cfg)), None)
    if not isinstance(cfg, dict):
        return None
    valeurs = [cfg.get(cle) for cle in CLES_TEXTE]
    if isinstance(cfg.get('data'), dict):  # champs d'un objet personnalisé
        valeurs += cfg['data'].values()
    textes = (v for v in valeurs if isinstance(v, str))
    return (next(filter(None, map(refus_accolade, textes)), None)
            or _refus_accolades_config(cfg.get('sous_actions'))
            or _refus_accolades_config(cfg.get('action_config')))


def _corps_activite_non_texte(action_type, cfg):
    """Une note d'activité (sous-actions comprises) dont le corps n'est pas un
    texte."""
    if not isinstance(cfg, dict):
        return False
    if (action_type == ActionType.CREATE_ACTIVITY
            and not isinstance(cfg.get('body'), (str, type(None)))):
        return True
    sous_actions = cfg.get('sous_actions')
    return isinstance(sous_actions, list) and any(
        _corps_activite_non_texte(s.get('action_type'), s.get('action_config'))
        for s in sous_actions if isinstance(s, dict))


#: APAR9 — message unique (création et modification d'un webhook entrant).
WEBHOOK_REGLE_INCOMPATIBLE = (
    "Un webhook entrant ne s'attache qu'à une règle au déclencheur "
    "« Webhook entrant ».")


_SUBSTITUTS_SEULS = re.compile(r'[\ud800-\udfff]')


def _sans_substituts(valeur):
    """Retire les moitiés de paire de substitution isolées (clés comprises) :
    PostgreSQL les refuse en ``jsonb`` (« Unicode low surrogate must follow a
    high surrogate » : DataError -> 500)."""
    if isinstance(valeur, str):
        return _SUBSTITUTS_SEULS.sub('', valeur)
    if isinstance(valeur, list):
        return [_sans_substituts(v) for v in valeur]
    if isinstance(valeur, dict):
        return {_sans_substituts(k): _sans_substituts(v)
                for k, v in valeur.items()}
    return valeur


class ConfigRegleJSON(ObjetJSON):
    """ENF11 (nocturne 23/10, ``POST automation/rules/`` 500) —
    ``trigger_config`` / ``action_config`` : un OBJET JSON (publié
    ``type: object``, tout autre type est un 400 nommé), dont le caractère nul
    (``ObjetJSON``) et les substituts isolés (ici) sont retirés avant le
    stockage ``jsonb`` qui les refuse. Le contenu de l'objet reste libre : les
    règles par type d'action sont appliquées par ``AutomationRuleSerializer``
    (et par l'exécution)."""

    def to_internal_value(self, data):
        if isinstance(data, dict):
            data = _sans_substituts(data)
        return super().to_internal_value(data)


class SeuilDecimal(DecimalSouple):
    """ENF11 — seuil décimal accepté en CHAÎNE **ou** en NOMBRE JSON (l'écran
    Automatisations envoie un nombre) et PUBLIÉ ainsi (``anyOf`` motif | nombre,
    ``DecimalSouple``). ``""`` est un 400 nommé (motif publié, jamais lu
    ``null`` en silence) ; ``null`` reste le « non renseigné » publié."""


class AutomationRuleSerializer(SansClesArgentMixin, ChampsStrictsSansDecimalMixin,
                               serializers.ModelSerializer):
    cles_argent = CLES_ARGENT_REGLE  # D-CHL5-69

    def _valider_corps_email(self, attrs):
        """AMSG68 — une action ``send_email`` porte son texte (``body``,
        ``message`` ou ``template``) : sans corps, l'e-mail partirait vide. Publié
        au corps de création (``views.REGLE_CORPS_CREATION``, même prédicat)."""
        if 'action_config' not in attrs and 'action_type' not in attrs:
            return
        if attrs.get('action_type', getattr(self.instance, 'action_type', None)) != ActionType.SEND_EMAIL:
            return
        cfg = attrs.get('action_config', getattr(self.instance, 'action_config', None)) or {}
        if not any(isinstance(cfg.get(cle), str) and cfg.get(cle) for cle in CLES_CORPS_EMAIL):
            self._refus_config('action_config', (
                'Envoyer un e-mail : corps obligatoire (texte du message ou modèle).'))

    def _refus_config(self, champ, message):
        """ENF11 — à la CRÉATION la règle tient au corps seul (publiée au schéma :
        ``REGLE_CORPS_CREATION``) -> 400. À la MODIFICATION elle lit aussi la
        règle ENREGISTRÉE (corps partiel, ``trigger_config`` omis) : le schéma ne
        peut pas l'exprimer -> 409, jamais un 400."""
        if self.instance is not None:
            raise ConflitEtat(message)
        raise serializers.ValidationError({champ: message})

    # ERR-ENF11-FUZZ-AUTOMATION — texte et booléens STRICTS (nom sans caractère
    # nul publié ; ``enabled: 0`` n'est plus lu « faux »). Le seuil décimal garde
    # son transport historique (nombre ou chaîne).
    trigger_type_display = serializers.CharField(
        source='get_trigger_type_display', read_only=True)
    action_type_display = serializers.CharField(
        source='get_action_type_display', read_only=True)
    trigger_config = ConfigRegleJSON(required=False)
    action_config = ConfigRegleJSON(required=False)
    approval_threshold = SeuilDecimal(
        max_digits=12, decimal_places=2, required=False, allow_null=True)

    class Meta:
        model = AutomationRule
        # `company` posée côté serveur (TenantMixin) — jamais lue du corps.
        fields = [
            'id', 'nom', 'enabled',
            'trigger_type', 'trigger_type_display', 'trigger_config',
            'action_type', 'action_type_display', 'action_config',
            'requires_approval', 'approval_threshold', 'ordre',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate(self, attrs):
        """ARC34 — une règle ``RECORD_STATE_CHANGE`` doit viser un couple
        (modèle, champ) AUTORISÉ par le registre plateforme (surface
        ``automation_state_fields`` des manifestes ``apps/<x>/platform.py`` —
        ``record_state_change_targets()``), et son arbre de ``conditions``
        optionnel doit être structurellement valide
        (``core.rules.validate_condition_group``, FG367). Les autres types de
        déclencheurs sont INCHANGÉS (aucune validation ajoutée).

        AUD821 — la validation ne portait QUE sur ``trigger_config`` : le
        ``action_config`` n'était JAMAIS validé, donc une action ``SET_FIELD``
        pouvait viser ``Devis.statut`` ou ``Facture.montant_ttc`` et écrire
        directement en base (hors machine à états, hors ``core.events``). Le
        champ visé est désormais confronté au registre FERMÉ
        ``actions.SET_FIELD_TARGETS`` — voir ``_valider_set_field``."""
        self._valider_set_field(attrs)
        # APAR25 — une action sans fournisseur (SMS) n'est plus proposée : sa
        # simulation promettait un envoi que l'exécution ne faisait jamais.
        from .actions import ACTIONS_INDISPONIBLES
        if attrs.get('action_type') in ACTIONS_INDISPONIBLES and (
                self.instance is None
                or self.instance.action_type != attrs['action_type']):
            raise serializers.ValidationError({'action_type': (
                "Canal SMS non disponible pour les automatisations : aucun "
                "fournisseur n'est branché.")})
        # APAR43 — déclencheur dont l'émetteur est parqué : refusé (une règle
        # existante n'est ni supprimée ni bloquée tant qu'elle le garde).
        from .selectors import DECLENCHEURS_PARQUES
        if attrs.get('trigger_type') in DECLENCHEURS_PARQUES and (
                self.instance is None
                or self.instance.trigger_type != attrs['trigger_type']):
            raise serializers.ValidationError({'trigger_type': (
                'Déclencheur indisponible (module parqué) : rien ne peut '
                'plus le déclencher.')})
        self._valider_corps_email(attrs)
        # Un texte enregistré avant la règle ne bloque que sa propre réécriture.
        accolade = _refus_accolades_config(attrs.get('action_config'))
        if accolade:
            raise ConflitEtat({'action_config': [accolade], 'detail': accolade})
        if ({'action_type', 'action_config'} & attrs.keys()
                and _corps_activite_non_texte(
                    attrs.get('action_type', getattr(self.instance, 'action_type', None)),
                    attrs.get('action_config', getattr(self.instance, 'action_config', None)))):
            refus = ("Activité : la note doit être un texte, par exemple "
                     "« Rappeler le client ».")
            raise ConflitEtat({'action_config': [refus], 'detail': refus})
        trigger_type = attrs.get(
            'trigger_type', getattr(self.instance, 'trigger_type', None))
        if trigger_type != TriggerType.RECORD_STATE_CHANGE:
            return attrs
        config = attrs.get(
            'trigger_config',
            getattr(self.instance, 'trigger_config', None)) or {}
        model = (config.get('model') or '').strip().lower()
        field = (config.get('field') or '').strip()
        if not model or not field:
            self._refus_config('trigger_config', (
                "Un déclencheur « changement d'état » exige un modèle et "
                "un champ (trigger_config['model'] / "
                "trigger_config['field'])."))
        autorises = record_state_change_targets()
        if field not in autorises.get(model, set()):
            couples = ', '.join(
                f'{m}.{f}' for m in sorted(autorises)
                for f in sorted(autorises[m])) or 'aucun'
            self._refus_config('trigger_config', (
                f'Couple (modèle, champ) non autorisé : '
                f'« {model}.{field} ». Couples déclarés au registre '
                f'plateforme : {couples}.'))
        conditions = config.get('conditions')
        if conditions:
            from core.rules import validate_condition_group
            erreurs = validate_condition_group(conditions)
            if erreurs:
                self._refus_config('trigger_config', erreurs)
        return attrs

    def _valider_set_field(self, attrs):
        """AUD821 — une action ``SET_FIELD`` ne vise qu'un champ DÉCLARÉ.

        ``action_config`` ne porte pas toujours le modèle cible (il est impliqué
        par le déclencheur), donc la création refuse tout champ qui n'est sûr
        sur AUCUN modèle du registre ; l'exécution (``actions._set_field``)
        refait le contrôle STRICT sur le couple réel. Un ``action_config`` qui
        précise ``model`` est validé sur le COUPLE tout de suite.
        """
        # On ne valide QUE ce qui est réellement écrit : sinon un PATCH partiel
        # ({'enabled': False}) sur une règle HÉRITÉE au champ interdit serait
        # refusé — on empêcherait de DÉSACTIVER la règle dangereuse, l'inverse
        # du but. Toucher à l'action (type ou config) revalide, toujours.
        if 'action_config' not in attrs and 'action_type' not in attrs:
            return
        action_type = attrs.get(
            'action_type', getattr(self.instance, 'action_type', None))
        if action_type != ActionType.SET_FIELD:
            return
        config = attrs.get(
            'action_config',
            getattr(self.instance, 'action_config', None)) or {}
        # `action_config` est du JSON LIBRE : un `field` non-textuel (nombre,
        # liste) ne doit pas faire un 500 mais un 400 comme le reste.
        if not isinstance(config, dict):
            config = {}
        field = str(config.get('field') or '').strip()
        if not field:
            self._refus_config('action_config', (
                "Une action « Mettre à jour un champ » exige "
                "action_config['field']."))
        modele = str(config.get('model') or '').strip().lower()
        if modele:
            autorise = set_field_autorise(modele, field)
        else:
            autorise = field in set_field_champs_autorises()
        if not autorise:
            couples = ', '.join(
                f'{m}.{f}' for m in sorted(SET_FIELD_TARGETS)
                for f in sorted(SET_FIELD_TARGETS[m])) or 'aucun'
            cible = f'{modele}.{field}' if modele else field
            self._refus_config('action_config', (
                f'Champ non assignable par une automatisation : '
                f'« {cible} ». Une automatisation n\'écrit jamais un champ '
                f'de machine à états ni un champ financier — elle doit '
                f'passer par le service métier. Champs déclarés : '
                f'{couples}.'))


class AutomationRuleVersionSerializer(SameCompanyFKSerializerMixin,
                                      serializers.ModelSerializer):
    """NTEXT30 — un snapshot en lecture seule (jamais éditable : une version
    se RESTAURE, elle ne se modifie pas en place)."""
    # ENF17 — FK en lecture seule (read_only_fields = fields) ; bornées
    # société si l'une redevient inscriptible.
    same_company_fields = ('rule',)
    auteur_username = serializers.CharField(
        source='auteur.username', read_only=True, default='')

    class Meta:
        model = AutomationRuleVersion
        fields = ['id', 'rule', 'version', 'snapshot', 'auteur_username',
                  'date_creation']
        read_only_fields = fields


class AutomationRunSerializer(SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    # ENF17 — FK en lecture seule (read_only_fields = fields) ; bornées
    # société si l'une redevient inscriptible.
    same_company_fields = ('rule',)
    status_display = serializers.CharField(
        source='get_status_display', read_only=True)
    rule_nom = serializers.CharField(
        source='rule.nom', read_only=True, default=None)

    class Meta:
        model = AutomationRun
        fields = [
            'id', 'rule', 'rule_nom', 'target_model', 'target_id',
            'status', 'status_display', 'message', 'timestamp',
        ]
        read_only_fields = fields


class AutomationApprovalSerializer(SameCompanyFKSerializerMixin,
                                   serializers.ModelSerializer):
    # ENF17 — FK en lecture seule (read_only_fields = fields) ; bornées
    # société si l'une redevient inscriptible.
    same_company_fields = ('rule', 'requested_by', 'decided_by')
    status_display = serializers.CharField(
        source='get_status_display', read_only=True)
    rule_nom = serializers.CharField(
        source='rule.nom', read_only=True, default=None)
    requested_by_nom = serializers.CharField(
        source='requested_by.username', read_only=True, default=None)
    decided_by_nom = serializers.CharField(
        source='decided_by.username', read_only=True, default=None)

    class Meta:
        model = AutomationApproval
        fields = [
            'id', 'rule', 'rule_nom', 'target_model', 'target_id',
            'description', 'context', 'status', 'status_display',
            'requested_by', 'requested_by_nom',
            'decided_by', 'decided_by_nom', 'decided_at', 'decision_note',
            'date_creation',
        ]
        read_only_fields = fields


class ApprovalRequestTypeSerializer(ChampsStrictsMixin, serializers.ModelSerializer):
    # ERR fuzz : colonnes non nulles -> schéma explicite (liste / objet), sinon
    # le schéma JSONField annonçait `null`, que l'API refuse à raison (400).
    champs_requis = serializers.ListField(child=ChaineStricte(), required=False)
    champs_optionnels = serializers.ListField(child=ChaineStricte(), required=False)
    champs_config = ConfigRegleJSON(required=False)

    def to_internal_value(self, data):
        # ENF11 (api-fuzz-full) : un substitut isolé (nom, listes) fait lever
        # une erreur d'encodage à l'écriture -> 500 ; il est retiré d'abord.
        if isinstance(data, dict):
            data = _sans_substituts(data)
        return super().to_internal_value(data)

    class Meta:
        model = ApprovalRequestType
        # `company` posée côté serveur (TenantMixin) — jamais lue du corps.
        fields = [
            'id', 'nom', 'description', 'enabled',
            'champs_requis', 'champs_optionnels', 'palier_approbateur',
            # ZCTR7 — min approbations / PJ obligatoire / config par champ.
            'min_approbations', 'piece_jointe_obligatoire', 'champs_config',
            # ZCTR8 — ordre des approbateurs (séquentiel/parallèle).
            'sequence_approbateurs',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']


class ApprovalRequestSerializer(SameCompanyFKSerializerMixin,
                                serializers.ModelSerializer):
    # ASEC30 — un type de demande d'une autre société = id absent (400).
    same_company_fields = ('request_type',)
    status_display = serializers.CharField(
        source='get_status_display', read_only=True)
    # ENF11 nocturne - ``default=None`` faisait SAUTER ces champs sur un PATCH
    # (DRF : un defaut est ignore quand le serializer est partiel) alors que
    # le schema les declare requis. ``allow_null`` rend toujours la cle.
    request_type_nom = serializers.CharField(
        source='request_type.nom', read_only=True, allow_null=True)
    demandeur_nom = serializers.CharField(
        source='demandeur.username', read_only=True, allow_null=True)
    decided_by_nom = serializers.CharField(
        source='decided_by.username', read_only=True, allow_null=True)
    # XKB3 — présent uniquement quand la décision a été prise par un
    # suppléant « au nom de » ce délégant (délégation active à l'instant T).
    decided_on_behalf_of_nom = serializers.CharField(
        source='decided_on_behalf_of.username', read_only=True,
        allow_null=True)
    # ZCTR7 — nombre de décisions favorables DISTINCTES déjà enregistrées,
    # et seuil requis (pour afficher « 1/2 approbations » côté frontend).
    approvals_count = serializers.SerializerMethodField()
    min_approbations = serializers.IntegerField(
        source='request_type.min_approbations', read_only=True, default=1)

    class Meta:
        model = ApprovalRequest
        fields = [
            'id', 'request_type', 'request_type_nom', 'demandeur',
            'demandeur_nom', 'payload', 'status', 'status_display',
            'decided_by', 'decided_by_nom', 'decided_at', 'decision_note',
            'decided_on_behalf_of', 'decided_on_behalf_of_nom',
            'approvals_count', 'min_approbations',
            'date_creation',
        ]
        # `company` + `demandeur` posés côté serveur ; le statut/décision ne
        # se change QUE via les actions dédiées (approve/reject), jamais par
        # un PATCH direct du champ.
        read_only_fields = [
            'id', 'request_type_nom', 'demandeur', 'demandeur_nom', 'status',
            'status_display', 'decided_by', 'decided_by_nom', 'decided_at',
            'decision_note', 'decided_on_behalf_of',
            'decided_on_behalf_of_nom', 'approvals_count', 'min_approbations',
            'date_creation',
        ]

    def validate(self, attrs):
        """ASEC30/ASEC69 — une demande DÉCIDÉE (approuvée/rejetée) ou
        portant déjà une décision (double approbation en cours) est figée :
        ni son type ni son contenu ne changent plus par PATCH (409, refus
        d'état) ; seules les actions dédiées écrivent la décision."""
        from .services import demande_figee

        attrs = super().validate(attrs)
        inst = self.instance
        if inst is not None and demande_figee(inst):
            figes = sorted(k for k in ('request_type', 'payload')
                           if k in attrs)
            if figes:
                raise ConflitEtat({
                    k: ['Demande déjà décidée : modification impossible.']
                    for k in figes})
        if inst is not None and 'payload' in attrs:
            # APFS113 — les champs requis du type, rejoués comme à la
            # soumission (``submit_request``) : un PATCH ne les vide pas.
            type_ = attrs.get('request_type') or inst.request_type
            erreurs = type_.validate_payload(attrs['payload'])
            if erreurs:
                raise serializers.ValidationError({'payload': erreurs})
        return attrs

    @extend_schema_field(serializers.IntegerField())
    def get_approvals_count(self, obj):
        from .models import ApprovalDecision
        return len({d.decided_by_id for d in obj.decisions.all()
                    if d.decision == ApprovalDecision.Decision.APPROVE})


class ApprovalDelegationSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                   serializers.ModelSerializer):
    # ASEC30 — délégant et suppléant d'une autre société = id absent (400).
    same_company_fields = ('delegant', 'suppleant')
    delegant_nom = serializers.SerializerMethodField()
    suppleant_nom = serializers.SerializerMethodField()
    # ENF11 — dates rendues en UTC (``…Z``) : le fuseau local rendait un
    # décalage historique (-00:30:20) invalide en RFC 3339 pour les dates
    # anciennes que le schéma accepte.
    date_debut = serializers.DateTimeField(
        default_timezone=datetime.timezone.utc)
    date_fin = serializers.DateTimeField(
        default_timezone=datetime.timezone.utc)

    def _nom(self, compte) -> str:
        """Le nom d'une personne, son identifiant seulement à défaut."""
        return compte.get_full_name() or compte.username

    def get_delegant_nom(self, ligne) -> str:
        return self._nom(ligne.delegant)

    def get_suppleant_nom(self, ligne) -> str:
        return self._nom(ligne.suppleant)

    class Meta:
        model = ApprovalDelegation
        # `company` posée côté serveur ; `delegant` par défaut = l'appelant
        # (posé côté vue), mais un admin peut déléguer pour un tiers.
        fields = [
            'id', 'delegant', 'delegant_nom', 'suppleant', 'suppleant_nom',
            'date_debut', 'date_fin', 'date_creation',
        ]
        read_only_fields = ['date_creation']
        # AERR153 — « Déléguer » n'envoie pas `delegant` : posé côté vue.
        extra_kwargs = {'delegant': {'required': False}}

    def validate(self, attrs):
        # ENF11 — une fenêtre inversée (fin avant début) n'est jamais active :
        # elle était acceptée en silence.
        debut = attrs.get('date_debut', getattr(self.instance, 'date_debut', None))
        fin = attrs.get('date_fin', getattr(self.instance, 'date_fin', None))
        if debut and fin and fin < debut:
            raise ConflitEtat({  # ENF11 (nocturne 15/10) : règle croisée = 409
                'date_fin': 'La date de fin précède la date de début.'})
        suppleant = attrs.get('suppleant')
        if suppleant is not None:
            requete = self.context.get('request')
            delegant = (getattr(self.instance, 'delegant', None)
                        or attrs.get('delegant')
                        or getattr(requete, 'user', None))
            refus = None
            if suppleant == delegant:
                refus = ("Le suppléant est une autre personne que celle "
                         "qu'il remplace.")
            elif suppleant.est_externe:
                refus = "Choisissez quelqu'un de l'équipe, pas un compte client."
            elif not suppleant.is_active:
                refus = 'Ce compte est désactivé.'
            if refus:
                raise ConflitEtat({'suppleant': [refus], 'detail': refus})
        return attrs

    def update(self, instance, validated_data):
        # ASEC30 — le délégant est fixé à la création : un PATCH ne le
        # réattribue jamais (champ ignoré).
        validated_data.pop('delegant', None)
        return super().update(instance, validated_data)


class IncomingWebhookTriggerSerializer(SameCompanyFKSerializerMixin,
                                       serializers.ModelSerializer):
    # ASEC30 — une règle d'une autre société = id absent (400).
    same_company_fields = ('rule',)
    rule_nom = serializers.CharField(source='rule.nom', read_only=True, allow_null=True)
    url_path = serializers.SerializerMethodField()

    class Meta:
        model = IncomingWebhookTrigger
        # `company` posée côté serveur ; `token` généré côté serveur (jamais
        # lu du corps) — seule la rotation explicite (action dédiée) change.
        fields = [
            'id', 'rule', 'rule_nom', 'token', 'url_path', 'hmac_secret',
            'enabled', 'date_creation', 'date_modification',
        ]
        read_only_fields = ['id', 'rule_nom', 'token', 'url_path',
                            'date_creation', 'date_modification']
        # ALEC38 — le secret HMAC s'écrit, ne se relit jamais.
        extra_kwargs = {'hmac_secret': {'write_only': True}}

    def to_representation(self, instance):
        """ALEC38 — jeton et URL masqués à la relecture ; complets une seule
        fois, dans la réponse de création ou de rotation (``montrer_secret``)."""
        data = super().to_representation(instance)
        if not self.context.get('montrer_secret'):
            from .services import masquer_secret
            for cle in ('token', 'url_path'):
                data[cle] = masquer_secret(data.get(cle))
        return data

    @extend_schema_field(serializers.CharField())
    def get_url_path(self, obj):
        from apps.ventes.services import public_url
        return public_url(
            f'/api/django/public/hooks/{obj.token}/',
            self.context.get('request'))

    def validate_rule(self, rule):
        # APAR9 — un webhook entrant ne s'attache qu'à une règle WEBHOOK_INBOUND
        # (aussi sur PATCH : jamais rebrancher un jeton sur une autre règle).
        if rule is not None and rule.trigger_type != TriggerType.WEBHOOK_INBOUND:
            raise serializers.ValidationError(WEBHOOK_REGLE_INCOMPATIBLE)
        return rule
