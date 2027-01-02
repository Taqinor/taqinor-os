"""Moteur d'automatisations sans code (N72 / N73).

Une règle ``AutomationRule`` est un « si ceci → alors cela » que le founder
compose dans Paramètres. Elle réagit aux ÉVÉNEMENTS PROPRES de l'application
(signaux Django ``post_save`` sur les modèles existants : Lead, Devis, Facture,
chantier, équipement, stock), trouve les règles activées de la même société qui
correspondent au déclencheur, et exécute leurs actions EN PROCESSUS — aucun
courtier de messages, aucun n8n.

Tout est ADDITIF et OPT-IN : sans règle, rien ne change. Chaque exécution est
journalisée dans ``AutomationRun``. Quand une action est marquée « nécessite
approbation » (N73), une ``AutomationApproval`` en attente est créée au lieu de
lancer l'action ; l'approbation par un palier propriétaire (admin/responsable)
relance l'action différée.

Les envois (WhatsApp / email / SMS) RÉUTILISENT les canaux existants et restent
sans effet (no-op journalisé) quand ils ne sont pas configurés. Jamais de prix
d'achat ni de marge exposés.
"""
from django.conf import settings
from django.db import models

from core.models import TenantModel
import logging
import re

logger = logging.getLogger(__name__)


class TriggerType(models.TextChoices):
    """Événements internes de l'application qu'une règle peut écouter."""
    LEAD_STAGE_CHANGE = 'lead_stage_change', "Changement d'étape d'un lead"
    DEVIS_ACCEPTED = 'devis_accepted', 'Devis accepté'
    CHANTIER_STATUS = 'chantier_status', "Chantier atteint un statut"
    FACTURE_OVERDUE = 'facture_overdue', 'Facture en retard'
    WARRANTY_EXPIRING = 'warranty_expiring', 'Garantie proche expiration'
    MAINTENANCE_DUE = 'maintenance_due', 'Visite de maintenance due'
    STOCK_BELOW_THRESHOLD = 'stock_below_threshold', 'Stock sous le seuil'
    # XPLT3 — déclencheur temporel GÉNÉRIQUE : « champ date ± N jours » sur un
    # objet au choix (whitelist fermée, voir DATE_TRIGGER_TARGETS). Distinct
    # des 3 déclencheurs FIXES ci-dessus (horizons codés en dur).
    DATE_ECHEANCE_CHAMP = 'date_echeance_champ', 'Échéance de champ (± N jours)'
    # XPLT4 — webhook entrant générique : le POST externe reçu sur l'URL
    # tokenisée de la règle devient le contexte des conditions/actions.
    WEBHOOK_INBOUND = 'webhook_inbound', 'Webhook entrant'
    # XPRJ23 — étapes du projet (gestion_projet), émis DEPUIS le module (jamais
    # via un signal Django cross-app) ; config {'statut': …} avec les enums
    # PROPRES à gestion_projet (jamais STAGES.py, règle #2).
    PROJET_STATUS_CHANGE = (
        'projet_status_change', 'Changement de statut de projet')
    PROJET_PHASE_CHANGE = (
        'projet_phase_change', 'Changement de phase de projet')
    # ARC34 — déclencheur GÉNÉRIQUE de changement d'état : « le champ statut de
    # tel modèle vient de changer ». Les couples (model, field) AUTORISÉS
    # viennent du REGISTRE plateforme (surface ``automation_state_fields`` des
    # manifestes ``apps/<x>/platform.py`` — voir
    # ``record_state_change_targets()`` ci-dessous), validés à la CRÉATION de
    # la règle (serializer). Ouvre rh/sav/qhse… à l'automatisation no-code SANS
    # nouvelle migration du framework par app. Émis DEPUIS les services des
    # apps propriétaires (jamais leurs modèles) — pilote ARC34 :
    # ``apps.sav.services`` (statut Ticket). Les conditions optionnelles du
    # ``trigger_config`` réutilisent l'évaluateur d'arbre FG367
    # (``core.rules``) — jamais un
    # nouvel évaluateur. Le catalogue FERMÉ ci-dessus reste INTOUCHÉ, et le
    # chemin parallèle ``gestion_projet`` (appel direct ``engine.evaluate()``,
    # XPRJ23 ci-dessus) est CONSERVÉ tel quel.
    RECORD_STATE_CHANGE = (
        'record_state_change', "Changement d'état d'un enregistrement")
    # NTEXT27 — un CustomRecord (enregistrement d'un objet personnalisé
    # XPLT16) créé OU modifié. ``trigger_config={'object_code': 'x'}`` filtre
    # sur l'objet ; vide ⇒ matche tout objet personnalisé de la société.
    CUSTOM_RECORD_SAVED = (
        'custom_record_saved',
        "Enregistrement d'objet personnalisé créé/modifié")
    # AUTOMATION-TRIGGERS — quatre événements du bus ``core.events`` déjà émis
    # par leur app propriétaire (NTP2P38, NTI18N43, NTWFL18) mais sans
    # TriggerType/abonné côté automation : mêmes garanties que DEVIS_ACCEPTED
    # (AUD823) — abonné au bus, jamais à un post_save brut.
    DEMANDE_ACHAT_APPROUVEE = (
        'demande_achat_approuvee', "Demande d'achat approuvée")
    RFQ_ATTRIBUEE = ('rfq_attribuee', 'RFQ attribuée à un fournisseur')
    LANGUE_CHANGED = ('langue_changed', 'Langue de document changée')
    DOSSIER_ECHEANCE_DEPASSEE = (
        'dossier_echeance_depassee', 'Dossier en retard (échéance dépassée)')


# XPLT3 — whitelist FERMÉE (app_label, model) -> {champ date autorisé: label}
# pour le déclencheur DATE_ECHEANCE_CHAMP. On ne laisse jamais une règle
# pointer un modèle/champ arbitraire : seuls ces couples sont évaluables.
# ARC34 ne la touche PAS : le déclencheur temporel XPLT3 garde son littéral
# fermé ; seule la whitelist du NOUVEAU déclencheur RECORD_STATE_CHANGE est
# pilotée par le registre (fonction ci-dessous).
DATE_TRIGGER_TARGETS = {
    ('ventes', 'devis'): {
        'date_validite': 'Date de validité du devis',
    },
    ('crm', 'lead'): {
        'relance_date': 'Date de relance du lead',
    },
}


def record_state_change_targets(company=None):
    """ARC34 — whitelist des couples (modèle, champ d'état) automatisables via
    ``TriggerType.RECORD_STATE_CHANGE``, PILOTÉE PAR LE REGISTRE plateforme.

    Contrairement à ``DATE_TRIGGER_TARGETS`` (littéral fermé ci-dessus,
    conservé tel quel pour le déclencheur temporel XPLT3), cette whitelist est
    DÉCLARÉE par les apps propriétaires dans leurs manifestes
    ``apps/<x>/platform.py`` (surface ``automation_state_fields`` — voir
    ``core.platform``) : ajouter un couple automatisable = une ligne dans le
    manifeste de l'app, jamais une migration du framework automation.

    Renvoie ``{'app.model': {champ, ...}}`` (clés minuscules). Résolution à
    l'APPEL (jamais à l'import de ce module — le registre applicatif n'est pas
    garanti prêt au chargement) ; gatée ``ModuleToggle`` quand ``company`` est
    fourni ; robuste au registre indisponible (dict vide, jamais d'exception).
    """
    try:
        from core import platform
        entries = platform.automation_state_fields(company=company)
    except Exception:  # pragma: no cover - registre indisponible
        logger.warning("models.record_state_change_targets : erreur ignorée (mode dégradé)", exc_info=True)
        return {}
    out = {}
    for entry in entries:
        model = (entry.get('model') or '').strip().lower()
        field = (entry.get('field') or '').strip()
        if model and field:
            out.setdefault(model, set()).add(field)
    return out


class ActionType(models.TextChoices):
    """Actions qu'une règle peut exécuter en réaction au déclencheur."""
    SEND_WHATSAPP = 'send_whatsapp', 'Envoyer un WhatsApp'
    SEND_EMAIL = 'send_email', 'Envoyer un email'
    SEND_SMS = 'send_sms', 'Envoyer un SMS'
    CREATE_ACTIVITY = 'create_activity', 'Créer une activité / tâche'
    ASSIGN_RECORD = 'assign_record', 'Assigner un enregistrement'
    SET_FIELD = 'set_field', 'Mettre à jour un champ'
    CREATE_SAV_TICKET = 'create_sav_ticket', 'Créer un ticket SAV'
    # NTEXT26 — matérialise un CustomRecord (objet personnalisé) depuis une
    # automatisation, via le même chemin de validation que l'API
    # (``customfields.serializers.validate_custom_data``).
    CREATE_CUSTOM_RECORD = (
        'create_custom_record', 'Créer un enregistrement personnalisé')
    # NTEXT6 — boucle : répète des SOUS-ACTIONS sur chaque élément d'une liste
    # résolue depuis un registre de sources WHITELISTÉES
    # (``automation.list_sources``) — jamais un accès modèle arbitraire.
    FOR_EACH = 'for_each', 'Pour chaque élément d\'une liste'
    # NTEXT7 — suspend la séquence et la reprend plus tard (voir
    # ``AutomationScheduledStep`` + la tâche beat de reprise).
    WAIT = 'wait', 'Attendre (délai avant la suite)'
    # NTEXT8 — calcule N expressions sûres (``core.formula``, AST — jamais
    # ``eval``) et écrit chaque résultat dans un champ du registre FERMÉ
    # ``actions.SET_FIELD_TARGETS`` (même garde que SET_FIELD — jamais
    # company/prix_achat/un champ de machine à états).
    SERVER_ACTION = 'server_action', 'Action serveur scriptée'


class CanalMessage(models.TextChoices):
    """Canal d'envoi d'un modèle de message d'automatisation."""
    EMAIL = 'email', 'Email'
    WHATSAPP = 'whatsapp', 'WhatsApp'
    DOC = 'doc', 'Document'


# Sujet/corps par défaut par canal. Tant qu'aucun ``ModeleMessage`` n'est
# enregistré pour la société + le canal, ces valeurs s'appliquent — le
# comportement reste IDENTIQUE à l'ancien sujet codé en dur
# « Notification Taqinor ». Le corps reste vide par défaut (l'action retombe
# alors sur ``action_config['body']`` ou un modèle Paramètres, inchangé).
MODELE_MESSAGE_DEFAULTS = {
    # APAR6 — « {entreprise} » est rendu par ``actions.rendre_texte`` (raison
    # sociale de LA société) : plus la marque Taqinor pour tous les tenants.
    CanalMessage.EMAIL: {'objet': 'Notification {entreprise}', 'corps': ''},
    CanalMessage.WHATSAPP: {'objet': '', 'corps': ''},
    CanalMessage.DOC: {'objet': 'Notification {entreprise}', 'corps': ''},
}


class ModeleMessage(models.Model):
    """Modèle de message éditable par société et par canal (DC18).

    Remplace le sujet d'email codé en dur (« Notification Taqinor ») par un
    modèle stocké et modifiable : un ``objet`` (sujet) et un ``corps`` par
    canal (email / WhatsApp / doc). Tant qu'aucun modèle n'est enregistré pour
    la société + le canal, ``resolve`` retombe sur ``MODELE_MESSAGE_DEFAULTS``
    — le comportement reste donc identique à l'ancien sujet codé en dur.
    """
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='automation_modeles_message')
    canal = models.CharField(
        max_length=20, choices=CanalMessage.choices)
    objet = models.CharField(max_length=255, blank=True, default='')
    corps = models.TextField(blank=True, default='')
    enabled = models.BooleanField(default=True)

    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Modèle de message"
        verbose_name_plural = "Modèles de message"
        ordering = ['canal', 'id']
        unique_together = [('company', 'canal')]
        indexes = [
            models.Index(
                fields=['company', 'canal', 'enabled'],
                name='automation_modmsg_idx'),
        ]

    def __str__(self):
        return f'{self.company_id}:{self.canal}'

    @classmethod
    def resolve(cls, company, canal):
        """Renvoie ``(objet, corps)`` pour (société, canal).

        Retombe sur ``MODELE_MESSAGE_DEFAULTS`` quand aucun modèle ACTIVÉ n'est
        enregistré (ou que ses champs sont vides) — comportement préservé.
        """
        default = MODELE_MESSAGE_DEFAULTS.get(
            canal, {'objet': '', 'corps': ''})
        row = None
        if company is not None:
            try:
                row = cls.objects.filter(
                    company=company, canal=canal, enabled=True).first()
            except Exception:  # pragma: no cover - défensif
                logger.warning("models.ModeleMessage.resolve : erreur ignorée (mode dégradé)", exc_info=True)
                row = None
        if row is None:
            return default['objet'], default['corps']
        objet = (row.objet or '').strip() or default['objet']
        corps = (row.corps or '').strip() or default['corps']
        return objet, corps


class AutomationRule(models.Model):
    """Règle d'automatisation éditable (N72), par société.

    ``trigger_config`` et ``action_config`` sont des dictionnaires JSON libres
    interprétés par le moteur selon ``trigger_type`` / ``action_type`` (ex.
    ``trigger_config={'stage': 'SIGNED'}`` ou
    ``action_config={'field': 'priorite', 'value': 'haute'}``).

    ``requires_approval`` (N73) : quand vrai, la correspondance crée une
    approbation en attente au lieu de lancer l'action ; l'approbation relance
    l'action différée.
    """
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='automation_rules')
    nom = models.CharField(max_length=255)
    enabled = models.BooleanField(default=True)

    trigger_type = models.CharField(
        max_length=40, choices=TriggerType.choices)
    trigger_config = models.JSONField(default=dict, blank=True)

    action_type = models.CharField(
        max_length=40, choices=ActionType.choices)
    action_config = models.JSONField(default=dict, blank=True)

    # N73 — l'action passe par une étape d'approbation propriétaire.
    requires_approval = models.BooleanField(default=False)
    # Seuil configurable au-delà duquel l'approbation s'applique (ex. remise %).
    # Vide = l'approbation s'applique inconditionnellement quand
    # requires_approval est vrai.
    approval_threshold = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True)

    ordre = models.PositiveIntegerField(default=0)

    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Règle d'automatisation"
        verbose_name_plural = "Règles d'automatisation"
        ordering = ['ordre', 'id']
        indexes = [
            models.Index(fields=['company', 'enabled', 'trigger_type']),
        ]

    def __str__(self):
        return self.nom


class AutomationStep(models.Model):
    """NTEXT4 — UNE étape d'une SÉQUENCE d'actions rattachée à une règle.

    Historiquement une règle n'a qu'UNE action (``action_type`` /
    ``action_config`` portés par ``AutomationRule``). Une règle peut désormais
    porter N étapes exécutées DANS L'ORDRE (``ordre``, puis ``id`` à égalité) :
    « envoyer un email PUIS créer un ticket SAV PUIS assigner le lead ».

    RÉTRO-COMPAT STRICTE : une règle SANS étape exécute son ``action_type`` /
    ``action_config`` historique, journalise UN run, message inchangé — le
    comportement d'aujourd'hui est byte-identique. Dès qu'au moins une étape
    existe, la séquence REMPLACE l'action unique et chaque étape journalise son
    PROPRE ``AutomationRun`` (voir ``engine.run_action``).

    Portée société : l'étape n'a volontairement PAS de FK ``company`` — elle est
    scopée par sa règle (``rule.company``), qui reste l'unique porteuse du
    tenant ; une étape ne s'atteint jamais autrement que par sa règle.
    """

    class Branche(models.TextChoices):
        """NTEXT5 — regroupe les étapes de MÊME ``ordre`` en branche mutuellement
        exclusive : à ordre égal, un groupe complet ``si``+``sinon`` n'exécute
        QUE la branche gagnante (condition du/des step(s) ``si`` vraie ⇒ « si »
        gagne, sinon « sinon » gagne) ; ``toujours`` (défaut) s'exécute
        toujours et ne participe à aucune exclusion mutuelle."""
        SI = 'si', 'Si'
        SINON = 'sinon', 'Sinon'
        TOUJOURS = 'toujours', 'Toujours'

    rule = models.ForeignKey(
        AutomationRule,
        # on_delete: une étape n'existe QUE dans sa règle (composition, même patron que IncomingWebhookTrigger.rule) ;
        # supprimer la règle supprime sa séquence
        on_delete=models.CASCADE,
        related_name='steps', verbose_name='Règle')
    ordre = models.PositiveIntegerField(
        default=0, help_text="Rang d'exécution (croissant, id à égalité).")
    action_type = models.CharField(
        max_length=40, choices=ActionType.choices)
    action_config = models.JSONField(default=dict, blank=True)
    # NTEXT5 — arbre de conditions ET/OU/NON (format ``core.rules``, réutilisé
    # de XPLT15) évalué sur le contexte de l'enregistrement avant d'exécuter
    # l'étape. None/absent = toujours vraie (comportement actuel inchangé).
    # Une étape dont la condition est fausse est IGNORÉE (run ``skipped``
    # journalisé avec la raison), sans arrêter la séquence.
    condition = models.JSONField(null=True, blank=True)
    branche = models.CharField(
        max_length=10, choices=Branche.choices, default=Branche.TOUJOURS)

    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Étape d'automatisation"
        verbose_name_plural = "Étapes d'automatisation"
        ordering = ['ordre', 'id']
        indexes = [
            models.Index(fields=['rule', 'ordre'],
                         name='automation_step_rule_idx'),
        ]

    def __str__(self):
        return f'{self.rule_id}#{self.ordre}:{self.action_type}'


class AutomationScheduledStep(TenantModel):
    """NTEXT7 — reprise DIFFÉRÉE d'une séquence après une étape ``WAIT``.

    Une étape ``WAIT`` (``action_config={'delai_minutes': N}``) ne bloque
    évidemment aucun thread : elle SUSPEND la séquence en écrivant cette
    échéance (contexte GELÉ en JSON, cible mémorisée par label+id comme
    ``AutomationRun``/``AutomationApproval``), puis rend la main. La tâche beat
    ``process_due_automation_steps`` reprend, à date, les échéances ``en
    attente`` — et sans Celery beat déployé, il ne se passe simplement RIEN
    (dégradation propre : la séquence reste suspendue, aucune erreur).

    ``next_step_index`` est le RANG (0-based) dans la séquence ordonnée
    (``ordre`` puis ``id``) de l'étape par laquelle reprendre — un rang, pas la
    valeur ``ordre``, qui peut être partagée par plusieurs étapes.
    """

    class Statut(models.TextChoices):
        EN_ATTENTE = 'en_attente', 'En attente'
        REPRISE = 'reprise', 'Reprise'
        ANNULEE = 'annulee', 'Annulée'

    # ``company`` + ``created_at``/``updated_at`` viennent du socle
    # ``core.models.TenantModel`` (SCA4) — jamais re-hand-rollés ici.
    rule = models.ForeignKey(
        AutomationRule,
        # on_delete: une échéance n'existe QUE pour sa règle (composition, même patron qu'AutomationStep)
        on_delete=models.CASCADE,
        related_name='scheduled_steps', verbose_name='Règle')
    target_model = models.CharField(max_length=120, blank=True, default='')
    target_id = models.PositiveIntegerField(null=True, blank=True)
    next_step_index = models.PositiveIntegerField(
        default=0,
        help_text='Rang (0-based) de l\'étape par laquelle reprendre.')
    run_at = models.DateTimeField(
        help_text='Date/heure à partir de laquelle la séquence reprend.')
    context = models.JSONField(default=dict, blank=True)
    statut = models.CharField(
        max_length=20, choices=Statut.choices, default=Statut.EN_ATTENTE)
    date_reprise = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Reprise d'automatisation planifiée"
        verbose_name_plural = "Reprises d'automatisation planifiées"
        ordering = ['run_at', 'id']
        indexes = [
            models.Index(fields=['statut', 'run_at'],
                         name='automation_sched_due_idx'),
            models.Index(fields=['company', 'statut'],
                         name='automation_sched_co_idx'),
        ]

    def __str__(self):
        return f'{self.rule_id}@{self.run_at:%Y-%m-%d %H:%M}:{self.statut}'


class AutomationRun(models.Model):
    """Journal d'UNE exécution de règle (N72) — chaque tentative est tracée."""

    class Status(models.TextChoices):
        SUCCESS = 'success', 'Réussi'
        SKIPPED = 'skipped', 'Ignoré'
        FAILED = 'failed', 'Échec'
        PENDING_APPROVAL = 'pending_approval', "En attente d'approbation"
        NOOP = 'noop', 'Sans effet'
        # NTEXT31 — trace d'un dry-run : la règle a été DÉCRITE, jamais
        # exécutée (aucune écriture métier, aucun envoi).
        SIMULATION = 'simulation', 'Simulation (sans effet)'

    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='automation_runs')
    rule = models.ForeignKey(
        AutomationRule, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='runs')
    # Référence libre vers l'objet déclencheur (label + id), sans FK rigide :
    # le moteur écoute des modèles hétérogènes.
    target_model = models.CharField(max_length=120, blank=True, default='')
    target_id = models.PositiveIntegerField(null=True, blank=True)

    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.SUCCESS)
    message = models.TextField(blank=True, default='')

    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Exécution d'automatisation"
        verbose_name_plural = "Exécutions d'automatisation"
        ordering = ['-timestamp', '-id']
        indexes = [
            models.Index(fields=['company', '-timestamp']),
        ]

    def __str__(self):
        return f'{self.rule_id}:{self.status}@{self.timestamp:%Y-%m-%d %H:%M}'


class AutomationApproval(models.Model):
    """Étape d'approbation propriétaire (N73) pour une action différée.

    Quand une règle correspond mais que son action exige une approbation, on
    crée une approbation EN ATTENTE au lieu de lancer l'action. Un palier
    propriétaire (admin/responsable) approuve — ce qui relance l'action
    différée — ou rejette.
    """

    class Status(models.TextChoices):
        PENDING = 'pending', 'En attente'
        APPROVED = 'approved', 'Approuvé'
        REJECTED = 'rejected', 'Rejeté'

    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='automation_approvals')
    rule = models.ForeignKey(
        AutomationRule, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='approvals')

    # Référence vers l'objet concerné (label + id) — l'action différée s'y
    # rapplique à l'approbation.
    target_model = models.CharField(max_length=120, blank=True, default='')
    target_id = models.PositiveIntegerField(null=True, blank=True)

    # Description lisible de l'action en attente + son contexte gelé.
    description = models.CharField(max_length=255, blank=True, default='')
    context = models.JSONField(default=dict, blank=True)

    status = models.CharField(
        max_length=12, choices=Status.choices, default=Status.PENDING)

    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='automation_approvals_requested')
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='automation_approvals_decided')
    decided_at = models.DateTimeField(null=True, blank=True)
    # H11 (L5 accueil) — le motif écrit par le décideur, transmis au demandeur.
    decision_note = models.TextField(
        blank=True, default='', db_default='',
        verbose_name='Motif de la décision')

    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Approbation d'automatisation"
        verbose_name_plural = "Approbations d'automatisation"
        ordering = ['-date_creation', '-id']
        indexes = [
            models.Index(fields=['company', 'status']),
        ]

    def __str__(self):
        return f'{self.rule_id}:{self.status}'


# ── XKB2 — Types de demandes d'approbation ad-hoc configurables ─────────────
#
# Distinct de `parametres.ApprovalPolicy` (FG25 — politiques déclaratives
# seuil+palier sur des types d'action EXISTANTS, consultées par les chemins
# d'écriture) : ici c'est la couche demande/soumission ad-hoc générique
# (note de frais, déplacement, achat hors catalogue…) qu'un admin définit
# librement, alimentant la boîte d'approbations XKB1
# (``AutomationApprovalViewSet`` / futur agrégateur ``reporting``).

class ApprovalFieldKey(models.TextChoices):
    """Champs optionnels qu'un type de demande peut exiger/afficher."""
    MONTANT = 'montant', 'Montant'
    TIERS = 'tiers', 'Tiers'
    DATE_DEBUT = 'date_debut', 'Date de début'
    DATE_FIN = 'date_fin', 'Date de fin'
    QUANTITE = 'quantite', 'Quantité'
    REFERENCE = 'reference', 'Référence'


def _est_un_montant(valeur):
    """« 1 500,50 », « 1500 DH » ou 1500 : un nombre positif ou nul."""
    if isinstance(valeur, bool) or not isinstance(valeur, (int, float, str)):
        return False
    texte = re.sub(r'\s|DHS?$|MAD$', '', str(valeur).strip().upper())
    return bool(re.fullmatch(r'[0-9]{1,12}([.,][0-9]{1,4})?', texte))


class ApprovalRequestType(models.Model):
    """Type de demande d'approbation ad-hoc, défini par un admin (XKB2).

    ``champs_requis`` / ``champs_optionnels`` listent des clés parmi
    ``ApprovalFieldKey`` : un champ requis doit être renseigné dans
    ``ApprovalRequest.payload`` à la soumission, sinon rejet (400 FR).

    ``palier_approbateur`` réutilise les mêmes paliers que
    ``parametres.ApprovalPolicy.ApproverTier`` (chaîne libre ici pour éviter
    tout couplage cross-app — validée par les mêmes valeurs côté serializer).
    """

    class ApproverTier(models.TextChoices):
        RESPONSABLE = 'responsable', 'Responsable (ou plus)'
        ADMIN = 'admin', 'Administrateur uniquement'

    class SequenceApprobateurs(models.TextChoices):
        # ZCTR8 — ordre des approbateurs quand min_approbations > 1.
        PARALLELE = 'parallele', 'Parallèle (tous notifiés d’emblée)'
        SEQUENTIEL = 'sequentiel', 'Séquentiel (rang par rang)'

    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='approval_request_types')
    nom = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default='')
    enabled = models.BooleanField(default=True)

    champs_requis = models.JSONField(default=list, blank=True)
    champs_optionnels = models.JSONField(default=list, blank=True)

    palier_approbateur = models.CharField(
        max_length=20, choices=ApproverTier.choices,
        default=ApproverTier.ADMIN)

    # ZCTR8 — mode d'ordonnancement des approbateurs. Rétrocompat : PARALLELE
    # (défaut) = comportement XKB1/XKB2 inchangé (tous les approbateurs du
    # palier voient la demande dès la soumission).
    sequence_approbateurs = models.CharField(
        max_length=12, choices=SequenceApprobateurs.choices,
        default=SequenceApprobateurs.PARALLELE)

    # ZCTR7 — nombre minimum d'approbations FAVORABLES distinctes avant que la
    # demande passe APPROVED. Rétrocompat : 1 = comportement XKB2 inchangé
    # (une seule décision suffit).
    min_approbations = models.PositiveIntegerField(default=1)
    # ZCTR7 — la soumission est refusée (400 FR) tant qu'aucune pièce jointe
    # n'est rattachée. Rétrocompat : False = comportement XKB2 inchangé.
    piece_jointe_obligatoire = models.BooleanField(default=False)
    # ZCTR7 — config granulaire par champ : {'montant': 'requis'|'optionnel'|
    # 'masque', ...}. Vide = comportement XKB2 inchangé (seuls champs_requis/
    # champs_optionnels comptent).
    champs_config = models.JSONField(default=dict, blank=True)

    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Type de demande d'approbation"
        verbose_name_plural = "Types de demande d'approbation"
        ordering = ['nom', 'id']
        indexes = [
            models.Index(fields=['company', 'enabled']),
        ]

    def __str__(self):
        return self.nom

    def _label_for(self, champ):
        return ApprovalFieldKey(champ).label \
            if champ in ApprovalFieldKey.values else champ

    def required_fields(self):
        """Union de ``champs_requis`` (XKB2) et des champs marqués « requis »
        dans ``champs_config`` (ZCTR7) — les deux mécanismes coexistent."""
        requis = set(self.champs_requis or [])
        for champ, mode in (self.champs_config or {}).items():
            if mode == 'requis':
                requis.add(champ)
        return requis

    def validate_payload(self, payload):
        """Renvoie une liste d'erreurs FR (vide = payload valide).

        Un champ listé dans ``champs_requis`` OU marqué « requis » dans
        ``champs_config`` (ZCTR7) doit être présent et non vide dans
        ``payload`` (dict soumis par le demandeur).
        """
        errors = []
        payload = payload or {}
        for champ in self.required_fields():
            value = payload.get(champ)
            if value in (None, '', [], {}):
                errors.append(
                    f'Le champ « {self._label_for(champ)} » est requis.')
        montant = payload.get(ApprovalFieldKey.MONTANT)
        if montant not in (None, '') and not _est_un_montant(montant):
            errors.append('Le montant doit être un nombre, par exemple 1500.')
        return errors


class ApprovalRequest(models.Model):
    """Demande d'approbation ad-hoc soumise par un employé (XKB2).

    Alimente la boîte d'approbations XKB1 au même titre qu'``AutomationApproval``
    (déclenchées, elles, par le moteur de règles) — deux origines, une seule
    boîte de décision côté propriétaire.
    """

    class Status(models.TextChoices):
        PENDING = 'pending', 'En attente'
        APPROVED = 'approved', 'Approuvé'
        REJECTED = 'rejected', 'Rejeté'
        # ZCTR8 — renvoyée à l'émetteur pour complément ; NI approuvée NI
        # rejetée. Le demandeur peut re-soumettre (ré-éditer puis re-passer
        # PENDING) — la ré-édition reste hors du périmètre serveur ici (le
        # frontend rouvre un nouveau cycle en mettant à jour `payload` puis
        # en appelant l'action dédiée `resoumettre`, voir services.py).
        INFO_REQUESTED = 'info_requested', "Complément d'information demandé"

    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='approval_requests')
    request_type = models.ForeignKey(
        ApprovalRequestType, on_delete=models.PROTECT,
        related_name='requests')

    demandeur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approval_requests_soumises')
    payload = models.JSONField(default=dict, blank=True)

    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING)

    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approval_requests_decidees')
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_note = models.CharField(max_length=255, blank=True, default='')
    # XKB3 — posé quand ``decided_by`` a décidé EN TANT QUE suppléant d'une
    # délégation active (au nom du délégant). Vide = décision directe,
    # comportement XKB2 inchangé.
    decided_on_behalf_of = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approval_requests_deleguees')

    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Demande d'approbation"
        verbose_name_plural = "Demandes d'approbation"
        ordering = ['-date_creation', '-id']
        indexes = [
            models.Index(fields=['company', 'status']),
        ]

    def __str__(self):
        return f'{self.request_type_id}:{self.status}'


class ApprovalDecision(models.Model):
    """UNE décision d'approbateur sur une ``ApprovalRequest`` (ZCTR7).

    Distinct de ``ApprovalRequest.decided_by`` (qui reste le DERNIER
    décideur / celui qui a clos la demande, pour compat XKB2) : ici on
    trace CHAQUE décision favorable/défavorable, ce qui permet le seuil
    ``min_approbations`` (N approbateurs DISTINCTS avant clôture).
    """

    class Decision(models.TextChoices):
        APPROVE = 'approve', 'Favorable'
        REJECT = 'reject', 'Défavorable'

    request = models.ForeignKey(
        # on_delete: ApprovalDecision est le détail de ApprovalRequest — n'existe pas sans lui
        ApprovalRequest, on_delete=models.CASCADE, related_name='decisions')
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approval_decisions')
    decision = models.CharField(max_length=10, choices=Decision.choices)
    note = models.CharField(max_length=255, blank=True, default='')
    # XKB3 — décision prise « au nom de » ce délégant (délégation active).
    on_behalf_of = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approval_decisions_deleguees')

    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Décision d'approbation"
        verbose_name_plural = "Décisions d'approbation"
        ordering = ['-date_creation', '-id']
        indexes = [
            models.Index(fields=['request', 'decision']),
        ]

    def __str__(self):
        return f'{self.request_id}:{self.decided_by_id}:{self.decision}'


# ── XKB3 — Délégation d'approbation (suppléant) ──────────────────────────────

class ApprovalDelegation(models.Model):
    """Délégation d'absence : pendant [date_debut, date_fin], les demandes en
    attente du délégant apparaissent aussi chez le suppléant (XKB1) et sa
    décision porte la mention « au nom de ». Retour automatique à l'expiration
    (aucun état à réinitialiser : la plage de dates fait foi à chaque lecture).
    """
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='approval_delegations')
    delegant = models.ForeignKey(
        # on_delete: délégation d'approbation entre utilisateurs — sans objet si l'un disparaît
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name='approval_delegations_donnees')
    suppleant = models.ForeignKey(
        # on_delete: délégation d'approbation entre utilisateurs — sans objet si l'un disparaît
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name='approval_delegations_recues')
    date_debut = models.DateTimeField()
    date_fin = models.DateTimeField()

    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Délégation d'approbation"
        verbose_name_plural = "Délégations d'approbation"
        ordering = ['-date_debut', '-id']
        indexes = [
            models.Index(fields=['company', 'delegant']),
            models.Index(fields=['company', 'suppleant']),
        ]

    def __str__(self):
        return f'{self.delegant_id} -> {self.suppleant_id}'

    def is_active(self, at=None):
        from django.utils import timezone
        at = at or timezone.now()
        return self.date_debut <= at <= self.date_fin

    @classmethod
    def delegants_actifs_pour(cls, suppleant, company, at=None):
        """NTWFL3 — IDs des délégants pour lesquels ``suppleant`` détient une
        délégation ACTIVE à l'instant ``at`` (défaut : maintenant), pour
        ``company``. Réutilise ce modèle existant (aucune nouvelle table) :
        étend son application aux étapes ``core.WorkflowStepInstance`` en
        plus des ``ApprovalRequest`` ad-hoc déjà couvertes (XKB3). Liste vide
        si aucune délégation active — comportement neutre par défaut."""
        from django.utils import timezone
        at = at or timezone.now()
        return list(
            cls.objects.filter(
                company=company, suppleant=suppleant,
                date_debut__lte=at, date_fin__gte=at,
            ).values_list('delegant_id', flat=True)
        )


# ── XPLT4 — Webhook ENTRANT générique alimentant une règle ──────────────────

def _generate_webhook_token():
    import secrets
    return secrets.token_urlsafe(32)


def _generate_webhook_secret():
    import secrets
    return secrets.token_urlsafe(32)


class IncomingWebhookTrigger(models.Model):
    """URL tokenisée d'entrée pour UNE règle ``AutomationRule`` de type
    ``WEBHOOK_INBOUND`` (XPLT4). Un POST externe valide sur
    ``/api/public/hooks/<token>/`` alimente le JSON reçu comme contexte des
    conditions/actions de la règle.

    La société est résolue UNIQUEMENT par le token (jamais par le payload) —
    même discipline que les autres webhooks entrants du repo (crm site-lead).
    ``hmac_secret`` est optionnel : quand posé, l'appelant doit signer le
    corps en HMAC-SHA256 (en-tête ``X-Signature``) — sinon l'endpoint reste
    ouvert au token seul (compromis simplicité/sécurité laissé à l'admin).
    """
    company = models.ForeignKey(
        # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        'authentication.Company', on_delete=models.CASCADE,
        related_name='incoming_webhook_triggers')
    rule = models.OneToOneField(
        # on_delete: IncomingWebhookTrigger est le détail de AutomationRule — n'existe pas sans lui
        AutomationRule, on_delete=models.CASCADE,
        related_name='incoming_webhook')

    token = models.CharField(
        max_length=64, unique=True, default=_generate_webhook_token)
    hmac_secret = models.CharField(max_length=128, blank=True, default='')
    enabled = models.BooleanField(default=True)

    date_creation = models.DateTimeField(auto_now_add=True)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Webhook entrant (automatisation)'
        verbose_name_plural = 'Webhooks entrants (automatisation)'
        ordering = ['-date_creation', '-id']
        indexes = [
            models.Index(fields=['token']),
        ]

    def __str__(self):
        return f'{self.rule_id}:{self.token[:8]}…'

    def rotate_token(self):
        """Régénère le token : l'ancien devient immédiatement invalide (404)."""
        self.token = _generate_webhook_token()
        self.save(update_fields=['token', 'date_modification'])
        return self.token


class AutomationRunArchive(models.Model):
    """YOPSB11 — copie FROIDE d'un ``AutomationRun`` archivé.

    Le journal des exécutions (`AutomationRun`) est append-only et grossit sans
    borne. La politique de rétention YOPSB11 déplace les exécutions anciennes
    ici (par lots) puis les supprime de la table vive. Schéma miroir SANS index
    chaud, FK dénormalisées en identifiants entiers (aucune cascade sur
    l'archive)."""

    original_id = models.BigIntegerField(
        help_text="PK de l'AutomationRun d'origine (table vive).")
    company_id = models.BigIntegerField(null=True, blank=True)
    rule_id = models.BigIntegerField(null=True, blank=True)
    target_model = models.CharField(max_length=120, blank=True, default='')
    target_id = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(max_length=20)
    message = models.TextField(blank=True, default='')
    timestamp = models.DateTimeField()
    archived_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Exécution d'automatisation (archive)"
        verbose_name_plural = "Exécutions d'automatisation (archive)"

    def __str__(self):
        return f'archive:{self.original_id}'


class AutomationRuleVersion(models.Model):
    """NTEXT30 — snapshot horodaté d'UNE version antérieure d'une règle.

    Créée à CHAQUE sauvegarde MODIFIÉE d'une règle existante (jamais à la
    création — une règle qui vient de naître n'a rien à « restaurer ») :
    ``version`` capture l'état de la règle JUSTE AVANT que la modification en
    cours ne s'applique. Restaurer la version N recrée EXACTEMENT cet état :
    modifier une règle 3 fois puis restaurer v1 rétablit la config initiale.

    ``snapshot`` fige nom/trigger/action/steps — tout ce qui définit le
    COMPORTEMENT de la règle (pas ``date_creation``/``date_modification``,
    qui n'ont pas de sens à « restaurer »).
    """

    rule = models.ForeignKey(
        AutomationRule,
        # on_delete: un historique de versions n'existe QUE pour sa règle (composition, même patron qu'AutomationStep) ;
        # supprimer la règle supprime son historique
        on_delete=models.CASCADE,
        related_name='versions', verbose_name='Règle')
    version = models.PositiveIntegerField(
        help_text='Rang incrémental (1, 2, 3…), par règle.')
    snapshot = models.JSONField(
        default=dict, blank=True,
        help_text='nom/trigger_type/trigger_config/action_type/'
                  'action_config/steps figés à cet instant.')
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        # on_delete: un historique de versions n'a pas besoin de son auteur pour exister — l'utilisateur supprimé, la
        # trace reste (qui/quoi/quand partiel), jamais de CASCADE qui effacerait l'historique
        on_delete=models.SET_NULL,
        null=True, blank=True,
        related_name='automation_rule_versions_creees')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Version de règle d'automatisation"
        verbose_name_plural = "Versions de règle d'automatisation"
        ordering = ['-version', '-id']
        unique_together = [('rule', 'version')]
        indexes = [
            models.Index(fields=['rule', '-version'],
                         name='automation_ruleversion_idx'),
        ]

    def __str__(self):
        return f'{self.rule_id}@v{self.version}'


def _rule_snapshot(rule):
    """NTEXT30 — état COURANT sérialisable d'une règle (comportement, pas
    les métadonnées d'audit)."""
    seuil = rule.approval_threshold
    return {
        'nom': rule.nom,
        'enabled': rule.enabled,
        'trigger_type': rule.trigger_type,
        'trigger_config': rule.trigger_config,
        'action_type': rule.action_type,
        'action_config': rule.action_config,
        'requires_approval': rule.requires_approval,
        'approval_threshold': str(seuil) if seuil is not None else None,
        'ordre': rule.ordre,
        'steps': [
            {'ordre': s.ordre, 'action_type': s.action_type,
             'action_config': s.action_config, 'condition': s.condition,
             'branche': s.branche}
            for s in rule.steps.order_by('ordre', 'id')
        ],
    }


def creer_version_automation_rule(rule, *, auteur=None):
    """NTEXT30 — snapshot l'état COURANT de ``rule`` (AVANT modification)
    sous le prochain rang de version pour cette règle. Best-effort : une
    règle sans historique démarre à 1. Ne lève jamais (défensif, appelé
    depuis ``perform_update`` — un accroc ici ne doit pas bloquer la
    sauvegarde réelle de la règle)."""
    try:
        dernier = AutomationRuleVersion.objects.filter(
            rule=rule).order_by('-version').first()
        rang = (dernier.version if dernier else 0) + 1
        return AutomationRuleVersion.objects.create(
            rule=rule, version=rang, snapshot=_rule_snapshot(rule),
            auteur=auteur)
    except Exception:  # pragma: no cover - défensif
        logger.warning("models.creer_version_automation_rule : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def restaurer_version_automation_rule(version_row):
    """NTEXT30 — recrée EXACTEMENT la config d'une version antérieure sur sa
    règle : nom/trigger/action/steps. Remplace les steps COURANTS (jamais
    fusionnés — une restauration est un retour en arrière complet, pas un
    merge)."""
    from decimal import Decimal, InvalidOperation

    rule = version_row.rule
    data = version_row.snapshot or {}
    rule.nom = data.get('nom', rule.nom)
    rule.enabled = data.get('enabled', rule.enabled)
    rule.trigger_type = data.get('trigger_type', rule.trigger_type)
    rule.trigger_config = data.get('trigger_config') or {}
    rule.action_type = data.get('action_type', rule.action_type)
    rule.action_config = data.get('action_config') or {}
    rule.requires_approval = data.get(
        'requires_approval', rule.requires_approval)
    seuil = data.get('approval_threshold')
    try:
        rule.approval_threshold = (
            Decimal(str(seuil)) if seuil not in (None, '') else None)
    except InvalidOperation:
        rule.approval_threshold = None
    rule.ordre = data.get('ordre', rule.ordre)
    rule.save()

    rule.steps.all().delete()
    for step in data.get('steps') or []:
        AutomationStep.objects.create(
            rule=rule, ordre=step.get('ordre', 0),
            action_type=step.get('action_type', ActionType.CREATE_ACTIVITY),
            action_config=step.get('action_config') or {},
            condition=step.get('condition'),
            branche=step.get('branche') or AutomationStep.Branche.TOUJOURS,
        )
    return rule
