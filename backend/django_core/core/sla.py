"""NTOBS3 — rapport SLA mensuel par tenant (uptime mesuré + P95 + export PDF).

Fondation : ``SlaSnapshot`` persiste, pour une société et un mois, une
disponibilité dérivée de l'historique RÉEL des incidents publics de la page
d'état (pondérée par la durée effective de chaque incident sur le mois) et un P95 de
latence best-effort dérivé de ``core.metrics`` (``None`` — jamais un chiffre
inventé — quand aucune mesure n'est disponible pour la période).

``core`` reste une couche de FONDATION (contrat import-linter
``core-foundation-is-a-base-layer``) : le modèle d'incident est résolu par
``django.apps.apps.get_model`` (jamais un import statique). Modèle défini ICI
(pas directement dans ``core/models.py``) et réexporté en bas de
``core/models.py`` — même éclatement que ``core/sharing.py``/
``core/field_permissions.py``.
"""
from __future__ import annotations

import calendar
import logging
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.apps import apps as django_apps
from django.db import models
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, OpenApiResponse, extend_schema, inline_serializer,
)
from rest_framework import generics, serializers, status

from core.serializers import CompanyScopedRelationsMixin
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes,
)
from rest_framework.parsers import JSONParser
from rest_framework.permissions import (
    SAFE_METHODS, BasePermission,
)
from rest_framework.response import Response

from authentication.permissions import IsAuthenticatedInterne

from .models import TenantModel

logger = logging.getLogger(__name__)

# Pondération de la sévérité d'un incident dans le calcul de disponibilité —
# méthodologie DOCUMENTÉE et dérivée d'horodatages réels (jamais un chiffre
# inventé) : une incident « mineure » est une dégradation, pas un arrêt, donc
# ne réduit pas l'uptime contractuel.
DOWNTIME_WEIGHT = {
    'critique': 1.0,
    'majeure': 0.5,
    'mineure': 0.0,
}


class SlaSnapshot(TenantModel):
    """Rapport SLA mensuel d'UNE société (NTOBS3). ``company`` (obligatoire,
    imposée côté serveur) vient de ``core.models.TenantModel``."""

    class CreditStatut(models.TextChoices):
        NON_APPLICABLE = 'non_applicable', 'Non applicable'
        A_EMETTRE = 'a_emettre', 'À émettre'
        EMIS = 'emis', 'Émis'
        REFUSE = 'refuse', 'Refusé'

    periode = models.DateField(
        'Période (mois)',
        help_text='Premier jour du mois couvert par ce snapshot.')
    uptime_pct = models.DecimalField(
        'Disponibilité (%)', max_digits=7, decimal_places=4)
    latence_p95_ms = models.PositiveIntegerField(
        'Latence P95 (ms)', null=True, blank=True,
        help_text=(
            'None = aucune mesure disponible pour cette période '
            '(jamais un chiffre inventé).'))
    genere_le = models.DateTimeField('Généré le', default=timezone.now)
    # NTOBS4 — crédit SLA calculé selon le barème actif (SlaCreditPolicy).
    # L'ÉMISSION réelle (avoir) reste TOUJOURS une action manuelle — ces
    # champs ne font QUE tracer le calcul et son suivi.
    credit_du_pct = models.DecimalField(
        'Crédit dû (%)', max_digits=5, decimal_places=2, null=True, blank=True)
    credit_du_montant = models.DecimalField(
        'Crédit dû (montant)', max_digits=12, decimal_places=2,
        null=True, blank=True,
        help_text='None si le montant facturé du mois est inconnu.')
    credit_statut = models.CharField(
        'Statut du crédit', max_length=15, choices=CreditStatut.choices,
        default=CreditStatut.NON_APPLICABLE)
    # NTOBS25 — TRAÇABILITÉ D'UN RECALCUL. Un rapport SLA déjà publié peut
    # devoir être refait (une sonde qui remontait faux, une fenêtre de
    # maintenance requalifiée après coup). Sans ces deux champs, le client voit
    # un chiffre changer sans explication ; avec eux, l'écran peut dire QUAND et
    # POURQUOI. ``genere_le`` garde la date de la PREMIÈRE génération : c'est
    # ``recalcule_le`` qui bouge, jamais lui.
    # Vides = snapshot jamais recalculé (cas de tous les rapports existants).
    recalcule_le = models.DateTimeField(
        'Recalculé le', null=True, blank=True,
        help_text='Vide = jamais recalculé depuis sa génération.')
    raison_recalcul = models.CharField(
        'Raison du recalcul', max_length=255, blank=True, default='',
        help_text='Motif lisible du recalcul, affiché à côté du chiffre '
                  'corrigé (jamais un recalcul silencieux).')

    class Meta:
        verbose_name = 'Rapport SLA mensuel'
        verbose_name_plural = 'Rapports SLA mensuels'
        ordering = ['-periode']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'periode'],
                name='core_slasnapshot_co_periode'),
        ]

    def __str__(self):
        return f'SLA société {self.company_id} — {self.periode:%Y-%m}'


# NTOBS4 — barème par défaut, valeurs D'EXEMPLE (DÉCISION COMMERCIALE du
# fondateur à valider) : jamais appliqué comme un engagement réel tant que
# `SlaCreditPolicy.valide` reste False. Seedé automatiquement au premier
# calcul (voir `politique_active`), jamais en migration de données.
DEFAULT_PALIERS_A_VALIDER = [
    {'seuil_uptime_pct': 99.5, 'credit_pct_facture': 5},
    {'seuil_uptime_pct': 99.0, 'credit_pct_facture': 10},
    {'seuil_uptime_pct': 95.0, 'credit_pct_facture': 25},
]


def _default_paliers():
    # Callable (jamais un mutable partagé en `default=`) — copie fraîche.
    return [dict(p) for p in DEFAULT_PALIERS_A_VALIDER]


class SlaCreditPolicy(models.Model):
    """NTOBS4 — barème de crédits SLA (paliers de disponibilité → % de crédit
    sur la facture). ``company`` NULL = politique par défaut SYSTÈME ; une
    société peut avoir SA PROPRE politique (override total du système).

    Le barème est une DÉCISION COMMERCIALE DU FONDATEUR — seedé avec des
    valeurs D'EXEMPLE marquées "à valider" (``valide=False``) : rien ici ne
    prétend être un engagement contractuel réel tant qu'un humain ne l'a pas
    validé."""

    company = models.ForeignKey(
        'authentication.Company', on_delete=models.CASCADE,
        null=True, blank=True, related_name='sla_credit_policies',
        verbose_name='Société',
        help_text='NULL = politique par défaut système.')
    paliers = models.JSONField(
        'Paliers', default=_default_paliers,
        help_text=(
            'Liste de {"seuil_uptime_pct": .., "credit_pct_facture": ..} : '
            'un palier s\'applique si uptime_pct < seuil_uptime_pct.'))
    valide = models.BooleanField(
        'Barème validé par le fondateur', default=False,
        help_text='False = valeurs d\'exemple, pas encore un engagement réel.')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Barème de crédits SLA'
        verbose_name_plural = 'Barèmes de crédits SLA'
        ordering = ['-created_at']

    def __str__(self):
        cible = f'société {self.company_id}' if self.company_id else 'système (défaut)'
        return f'Barème SLA — {cible}' + ('' if self.valide else ' (à valider)')


def politique_active(company):
    """Politique SLA effective d'une société : son OVERRIDE si elle en a un,
    sinon la politique système par défaut (créée avec le barème d'exemple si
    elle n'existe pas encore — jamais une exception à l'exécution)."""
    policy = (
        SlaCreditPolicy.objects.filter(company=company)
        .order_by('-created_at').first())
    if policy:
        return policy
    policy = (
        SlaCreditPolicy.objects.filter(company__isnull=True)
        .order_by('-created_at').first())
    if policy:
        return policy
    return SlaCreditPolicy.objects.create(company=None)


def credit_pct_pour_uptime(uptime_pct, paliers):
    """% de crédit applicable pour une disponibilité mesurée : le PLUS ÉLEVÉ
    des paliers dont le seuil est franchi (``uptime_pct < seuil``) — un mois
    à 98% avec les paliers d'exemple (99.5→5, 99.0→10, 95.0→25) doit recevoir
    10%, pas 5% (le palier 99.5 est aussi franchi, mais 99.0 l'emporte)."""
    franchis = [
        p.get('credit_pct_facture', 0) for p in (paliers or [])
        if uptime_pct < p.get('seuil_uptime_pct', 0)
    ]
    return max(franchis) if franchis else 0


def montant_facture_mois(company, periode):
    """Montant TTC facturé par la société sur le mois de ``periode``.

    Lecture seule via ``apps.facturation`` (résolu par
    ``django.apps.apps.get_model`` — ``core`` reste une couche de base,
    contrat import-linter ``core-foundation-is-a-base-layer``). Réutilise la
    propriété ``total_ttc`` DÉJÀ définie côté facturation (jamais un calcul de
    TVA dupliqué ici). Seules les factures ÉMISES comptent (brouillons et
    annulées exclus — AMON31), sommées en ``Decimal``. ``None`` — jamais 0
    maquillé — si l'app n'est pas disponible (best-effort)."""
    try:
        facture_model = django_apps.get_model('facturation', 'Facture')
    except LookupError:
        return None

    debut, fin = _mois_bounds(periode)
    qs = (
        facture_model.objects
        .filter(company=company, date_emission__gte=debut.date(),
                date_emission__lte=fin.date())
        .exclude(statut__in=[facture_model.Statut.BROUILLON,
                             facture_model.Statut.ANNULEE])
    )
    total = Decimal('0')
    for facture in qs:
        try:
            total += Decimal(str(facture.total_ttc or 0))
        except Exception:  # noqa: BLE001 — best-effort, une facture KO n'en bloque pas d'autres (D-ENF22-BLE001)
            logger.warning("montant facture mois : échec ignoré, comportement dégradé", exc_info=True)
            continue
    return total


# ── Calcul ───────────────────────────────────────────────────────────────

def _mois_bounds(periode):
    """(début, fin) en datetime AWARE d'un mois (``periode`` = 1er jour, date)."""
    tz = timezone.get_current_timezone()
    debut = timezone.make_aware(
        datetime(periode.year, periode.month, 1), tz)
    _, dernier_jour = calendar.monthrange(periode.year, periode.month)
    fin = timezone.make_aware(
        datetime(periode.year, periode.month, dernier_jour, 23, 59, 59), tz)
    return debut, fin


def premier_du_mois(ref=None):
    ref = ref or timezone.now()
    return ref.date().replace(day=1)


def mois_precedent(ref=None):
    """Premier jour du mois PRÉCÉDENT celui de ``ref`` (défaut maintenant)."""
    premier = premier_du_mois(ref)
    dernier_jour_precedent = premier - timedelta(days=1)
    return dernier_jour_precedent.replace(day=1)


def uptime_pct_periode(company, periode):
    """Disponibilité (%) pondérée par la durée RÉELLE des incidents publics
    touchant ``company`` (systèmes ``company=None`` OU propres à la société)
    sur le mois de ``periode``. Best-effort : renvoie 100.0 si
    le modèle d'incident public n'est pas disponible (jamais une
    exception)."""
    try:
        incident_model = django_apps.get_model('statuspage', 'IncidentPublic')
    except LookupError:
        return 100.0

    debut, fin = _mois_bounds(periode)
    total_seconds = (fin - debut).total_seconds()
    if total_seconds <= 0:
        return 100.0

    qs = incident_model.objects.filter(
        Q(company__isnull=True) | Q(company=company),
        debute_le__lt=fin,
    ).filter(Q(resolu_le__gte=debut) | Q(resolu_le__isnull=True))

    downtime_seconds = 0.0
    for incident in qs:
        poids = DOWNTIME_WEIGHT.get(incident.severite, 0.0)
        if not poids:
            continue
        borne_debut = max(incident.debute_le, debut)
        borne_fin = min(incident.resolu_le or fin, fin)
        if borne_fin > borne_debut:
            downtime_seconds += poids * (borne_fin - borne_debut).total_seconds()

    downtime_seconds = min(downtime_seconds, total_seconds)
    uptime = 100.0 * (total_seconds - downtime_seconds) / total_seconds
    return round(uptime, 4)


def _calculer_credit(company, periode, uptime):
    """NTOBS4 — (credit_du_pct, credit_du_montant, credit_statut).

    Best-effort STRICT : une erreur de résolution (politique/facturation
    absente) dégrade en `NON_APPLICABLE`, jamais une exception qui casserait
    la génération du snapshot."""
    try:
        policy = politique_active(company)
        credit_pct = credit_pct_pour_uptime(float(uptime), policy.paliers)
    except Exception:  # noqa: BLE001 — best-effort (D-ENF22-BLE001)
        logger.warning("calculer credit : échec ignoré, comportement dégradé", exc_info=True)
        return None, None, SlaSnapshot.CreditStatut.NON_APPLICABLE

    if not credit_pct:
        return None, None, SlaSnapshot.CreditStatut.NON_APPLICABLE

    montant_facture = montant_facture_mois(company, periode)
    credit_montant = (
        (Decimal(str(montant_facture)) * Decimal(str(credit_pct)) / 100)
        .quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        if montant_facture is not None else None)
    return credit_pct, credit_montant, SlaSnapshot.CreditStatut.A_EMETTRE


def generer_snapshot_societe(company, periode, raison=''):
    """Calcule et persiste (upsert) le snapshot SLA d'une société pour ``periode``.

    Ne réémet JAMAIS un crédit déjà ``emis``/``refuse`` (une régénération —
    ex. recalcul après incident tardif — ne doit pas effacer une décision déjà
    prise par un humain sur le crédit). AMON34 — sur un snapshot EXISTANT,
    ``genere_le`` (date de première publication) est gardé et le recalcul est
    tracé (``recalcule_le`` / ``raison_recalcul``) ; un snapshot neuf garde
    ``recalcule_le`` vide."""
    from . import metrics as metrics_infra

    uptime = uptime_pct_periode(company, periode)
    p95 = metrics_infra.p95_latency_ms(company.id)
    credit_pct, credit_montant, credit_statut = _calculer_credit(
        company, periode, uptime)

    existant = SlaSnapshot.objects.filter(
        company=company, periode=periode).first()
    if existant and existant.credit_statut in (
            SlaSnapshot.CreditStatut.EMIS, SlaSnapshot.CreditStatut.REFUSE):
        credit_pct, credit_montant = (
            existant.credit_du_pct, existant.credit_du_montant)
        credit_statut = existant.credit_statut

    defaults = {
        'uptime_pct': uptime,
        'latence_p95_ms': p95,
        'credit_du_pct': credit_pct,
        'credit_du_montant': credit_montant,
        'credit_statut': credit_statut,
    }
    if existant:
        defaults.update(recalcule_le=timezone.now(),
                        raison_recalcul=raison or 'Régénération du rapport')
    else:
        defaults['genere_le'] = timezone.now()
    snapshot, _created = SlaSnapshot.objects.update_or_create(
        company=company, periode=periode, defaults=defaults)
    return snapshot


def generer_sla_mensuel(periode=None):
    """NTOBS3 — génère le snapshot SLA de TOUTES les sociétés actives pour
    ``periode`` (défaut : le mois précédent — job beat le 1er du mois)."""
    from authentication.models import Company

    periode = periode or mois_precedent()
    return [
        generer_snapshot_societe(company, periode)
        for company in Company.objects.filter(actif=True)
    ]


# ── NTOBS25 — recalcul de rattrapage si un incident est déclaré tardivement ─
#
# Si le fondateur crée/modifie un ``IncidentPublic`` (NTOBS1) dont la période
# chevauche un ``SlaSnapshot`` déjà généré, ce dernier devient PÉRIMÉ (l'uptime
# calculé ne reflète plus l'incident tardif). ``generer_snapshot_societe``
# sait déjà régénérer un snapshot existant SANS écraser une décision humaine
# déjà prise sur le crédit (``emis``/``refuse``) — ce module ne fait que
# DÉTECTER quels snapshots sont périmés et les régénérer. AMON34 — le
# recalcul est tracé sur le snapshot (``recalcule_le``, ``raison_recalcul``) et
# la péremption est jugée sur la date la plus récente (recalcul ou génération).

RAISON_RECALCUL_INCIDENT_TARDIF = (
    'Incident déclaré ou modifié après la génération')


def _snapshots_perimes_par_incident_tardif(company):
    """``SlaSnapshot`` de ``company`` dont le dernier calcul (``recalcule_le``,
    sinon ``genere_le``) précède la dernière modification (``updated_at``)
    d'un ``IncidentPublic`` touchant sa période — système (``company=None``)
    ou propre à elle."""
    try:
        incident_model = django_apps.get_model('statuspage', 'IncidentPublic')
    except LookupError:
        return []

    perimes = []
    for snapshot in SlaSnapshot.objects.filter(company=company):
        debut, fin = _mois_bounds(snapshot.periode)
        touche_tardivement = incident_model.objects.filter(
            Q(company__isnull=True) | Q(company=company),
            debute_le__lt=fin,
        ).filter(
            Q(resolu_le__gte=debut) | Q(resolu_le__isnull=True),
        ).filter(updated_at__gt=(
            snapshot.recalcule_le or snapshot.genere_le)).exists()
        if touche_tardivement:
            perimes.append(snapshot)
    return perimes


def _notifier_recalcul_credit(company, snapshot, ancien_montant,
                              credit_recalcule=None):
    """Notifie le Directeur qu'un recalcul a fait bouger le crédit SLA dû.

    ``'sla_credit_recalcule'`` est un littéral (jamais un import
    ``apps.notifications`` — contrat import-linter
    ``core-foundation-is-a-base-layer``) qui désigne ``EventType.
    SLA_CREDIT_RECALCULE``, catalogué par AMON85 : sans ce membre,
    ``notify`` rejetait le type et aucune notification n'était créée.
    AMON89 — ``credit_recalcule`` (``(pct, montant)``) signale un snapshot
    DÉJÀ décidé (émis / refusé) dont le crédit dû change : la décision et le
    montant figé restent intacts, seul le Directeur en est averti."""
    from . import notify_registry
    from .maintenance_windows import admins_cibles

    titre = f'Crédit SLA recalculé — {snapshot.periode:%B %Y}'
    body = (
        f'Ancien montant : {ancien_montant}. '
        f'Nouveau montant : {snapshot.credit_du_montant}.')
    if credit_recalcule is not None:
        pct, montant = credit_recalcule
        body = (
            f'Crédit dû recalculé : {pct or 0} % ({montant}) sur une décision '
            f'déjà prise ({snapshot.get_credit_statut_display()}) ; décision '
            f'et montant figé ({ancien_montant}) inchangés.')
    for admin in admins_cibles(company):
        notify_registry.notify(
            admin, 'sla_credit_recalcule', titre, body=body, company=company)


def recalculer_sla_perimes():
    """NTOBS25 — job beat quotidien : régénère chaque ``SlaSnapshot`` périmé
    par un incident déclaré/modifié tardivement, notifie le Directeur si le
    crédit dû change de montant. Renvoie la liste des snapshots régénérés."""
    from authentication.models import Company

    regeneres = []
    for company in Company.objects.filter(actif=True):
        for snapshot in _snapshots_perimes_par_incident_tardif(company):
            ancien_montant = snapshot.credit_du_montant
            nouveau = generer_snapshot_societe(
                company, snapshot.periode,
                raison=RAISON_RECALCUL_INCIDENT_TARDIF)
            regeneres.append(nouveau)
            logger.info(
                'core.recalculer_sla_perimes: société=%s périodeMoi=%s '
                'ancien_credit=%s nouveau_credit=%s',
                company.id, snapshot.periode, ancien_montant,
                nouveau.credit_du_montant)
            if nouveau.credit_statut in (
                    SlaSnapshot.CreditStatut.EMIS,
                    SlaSnapshot.CreditStatut.REFUSE):
                # AMON89 — le montant d'un crédit décidé est figé : comparer
                # le crédit que le nouvel uptime donnerait au montant figé.
                pct, montant, _statut = _calculer_credit(
                    company, nouveau.periode, nouveau.uptime_pct)
                if montant != ancien_montant:
                    _notifier_recalcul_credit(
                        company, nouveau, ancien_montant,
                        credit_recalcule=(pct, montant))
            elif nouveau.credit_du_montant != ancien_montant:
                _notifier_recalcul_credit(company, nouveau, ancien_montant)
    return regeneres


# ── API ──────────────────────────────────────────────────────────────────

class SlaSnapshotSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    # NTOBS23 — ``genere_le`` dans le fuseau d'affichage DE LA SOCIÉTÉ DU
    # SNAPSHOT (``SlaSnapshot.company`` est toujours renseignée, contrairement
    # à une fenêtre de maintenance système-wide).
    genere_le_local = serializers.SerializerMethodField()

    class Meta:
        model = SlaSnapshot
        fields = [
            'id', 'periode', 'uptime_pct', 'latence_p95_ms', 'genere_le',
            'credit_du_pct', 'credit_du_montant', 'credit_statut',
            'genere_le_local',
        ]

    def get_genere_le_local(self, obj) -> str:
        from .tz_display import to_company_tz
        return to_company_tz(obj.genere_le, obj.company).isoformat()


class SlaCreditDuSerializer(CompanyScopedRelationsMixin, serializers.ModelSerializer):
    """NTOBS4 — un crédit dû, avec le nom de la société (lu par le seul
    superutilisateur de la plateforme sur plusieurs sociétés — AMON20)."""

    company_nom = serializers.SerializerMethodField()

    class Meta:
        model = SlaSnapshot
        fields = [
            'id', 'company', 'company_nom', 'periode', 'uptime_pct',
            'credit_du_pct', 'credit_du_montant', 'credit_statut',
        ]

    def get_company_nom(self, obj) -> str:
        return getattr(obj.company, 'nom', '')


class SlaSnapshotListView(generics.ListAPIView):
    """GET /api/django/core/sla/ — historique 12 mois, scopé société."""

    serializer_class = SlaSnapshotSerializer
    permission_classes = [IsAuthenticatedInterne]
    pagination_class = None
    # ERR-ENF11-FUZZ-CORE — la liste est une fenêtre FIXE de 12 mois (une
    # liste Python) : ``?ordering=`` des filtres par défaut levait
    # AttributeError (500). Aucun filtre, aucun paramètre publié.
    filter_backends = []

    def get_queryset(self):
        return list(
            SlaSnapshot.objects
            .filter(company=self.request.user.company)
            .order_by('-periode')[:12]
        )


def _sla_pdf_html(snapshot, company):
    from html import escape

    p95_label = (
        f'{snapshot.latence_p95_ms} ms' if snapshot.latence_p95_ms is not None
        else 'non mesuré pour cette période')
    return f"""<html><head><meta charset="utf-8"></head><body>
<h1>Rapport SLA mensuel — {escape(str(company))}</h1>
<p>Période : {snapshot.periode:%B %Y}</p>
<p>Disponibilité mesurée : {snapshot.uptime_pct}%</p>
<p>Latence P95 : {p95_label}</p>
<p>Généré le {snapshot.genere_le:%d/%m/%Y %H:%M}</p>
</body></html>"""


@extend_schema(
    parameters=[OpenApiParameter(
        # ERR-ENF11-FUZZ-CORE — année 0000 exclue (aucune date possible : 400).
        'periode', {'type': 'string',
                    'pattern': r'^[1-9]\d{3}-(0[1-9]|1[0-2])$'},
        OpenApiParameter.PATH, description='Période AAAA-MM.')],
    responses={(200, 'application/pdf'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsAuthenticatedInterne])
def sla_export_pdf(request, periode):
    """GET /api/django/core/sla/<periode:YYYY-MM>/export-pdf/ — scopé société."""
    try:
        annee_str, mois_str = periode.split('-')
        periode_date = datetime(int(annee_str), int(mois_str), 1).date()
    except (ValueError, TypeError):
        return Response(
            {'detail': 'Format de période invalide (attendu YYYY-MM).'},
            status=400)

    snapshot = SlaSnapshot.objects.filter(
        company=request.user.company, periode=periode_date).first()
    if snapshot is None:
        return Response(
            {'detail': 'Aucun rapport SLA pour cette période.'}, status=404)

    from core.pdf import render_pdf
    html = _sla_pdf_html(snapshot, request.user.company)
    pdf_bytes = render_pdf(html=html)
    response = HttpResponse(pdf_bytes, content_type='application/pdf')
    response['Content-Disposition'] = (
        f'attachment; filename="sla-{periode}.pdf"')
    return response


def _est_admin(user):
    if getattr(user, 'is_superuser', False) or getattr(user, 'is_admin_role', False):
        return True
    role = getattr(user, 'role', None)
    return bool(role and not getattr(user, 'est_externe', False)
                and role.nom in ('Directeur', 'Administrateur'))


class FiabilitePermission(BasePermission):
    """NTOBS22 — lecture (``fiabilite_voir``) vs administration
    (``fiabilite_administration``) sur les écrans SLA, au lieu d'un garde
    ``IsDirecteurOrAdmin`` codé en dur. Un GET est accordé à l'un OU l'autre
    code ; toute autre méthode exige ``fiabilite_administration``. Le repli
    Directeur/Administrateur (``_est_admin``) est conservé À L'IDENTIQUE :
    ce palier ne perd JAMAIS son accès actuel."""

    def has_permission(self, request, view):
        u = request.user
        if not (u and u.is_authenticated):
            return False
        if _est_admin(u):
            return True
        if request.method in SAFE_METHODS:
            return (
                u.has_erp_permission('fiabilite_voir')
                or u.has_erp_permission('fiabilite_administration'))
        return u.has_erp_permission('fiabilite_administration')


class SlaCreditsDusListView(generics.ListAPIView):
    """GET /api/django/core/sla/credits/ — crédits SLA dus, BORNÉS à la
    société de l'appelant (AMON20) : Directeur, Administrateur et
    ``fiabilite_voir`` d'un tenant ne lisent que SA société. Seul le
    superutilisateur de la plateforme (opérateur, ``is_superuser``) voit
    toutes les sociétés — un admin de tenant n'est jamais l'opérateur."""

    serializer_class = SlaCreditDuSerializer
    permission_classes = [IsAuthenticatedInterne, FiabilitePermission]
    pagination_class = None

    def get_queryset(self):
        qs = (
            SlaSnapshot.objects
            .exclude(credit_statut=SlaSnapshot.CreditStatut.NON_APPLICABLE)
            .select_related('company')
            .order_by('-periode')
        )
        if not getattr(self.request.user, 'is_superuser', False):
            qs = qs.filter(company=self.request.user.company)
        return qs


_REQUETE_CREDIT_STATUT = inline_serializer('SlaCreditStatutRequete', {
    'statut': serializers.ChoiceField(choices=['emis', 'refuse']),
})


@extend_schema(request=_REQUETE_CREDIT_STATUT, responses={
    200: SlaSnapshotSerializer,
    409: OpenApiResponse(description=(
        "Conflit d'état : seul un crédit « à émettre » se décide (AMON32)."))})
@api_view(['POST'])
@permission_classes([IsAuthenticatedInterne, FiabilitePermission])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
def sla_credit_statut(request, pk):
    """POST /api/django/core/sla/credits/<pk>/statut/ — trace la décision
    humaine sur un crédit (``emis``/``refuse``). N'ÉMET JAMAIS d'avoir : cette
    action enregistre seulement qu'un humain l'a fait (ou refusé) via le flux
    Avoir existant, ailleurs.

    Bornée à LA SOCIÉTÉ de l'appelant, SANS exception admin : un crédit SLA
    est par-tenant, et personne — même Directeur — n'édite légitimement celui
    d'un autre tenant (``SlaCreditsDusListView`` ci-dessus est elle aussi
    bornée à la société, AMON20). Un pk d'une autre
    société est 404 (introuvable), jamais un 403 qui révélerait son
    existence."""
    # ERR-ENF11-FUZZ-CORE — corps validé par le serializer déclaré (un corps
    # non objet levait AttributeError) ; le 404 porte un corps JSON (il était
    # vide, sans Content-Type : « JSON deserialization error » au fuzz).
    from .parseurs import corps_valide
    nouveau_statut = corps_valide(request, _REQUETE_CREDIT_STATUT)['statut']

    from django.db import transaction

    from .conflit_etat import ConflitEtat

    with transaction.atomic():
        snapshot = (SlaSnapshot.objects.select_for_update()
                    .filter(pk=pk, company=request.user.company).first())
        if snapshot is None:
            return Response({'detail': 'Crédit SLA introuvable.'},
                            status=status.HTTP_404_NOT_FOUND)
        ancien_statut = snapshot.credit_statut
        # AMON32 — une décision ne se prend que sur un crédit « à émettre ».
        if ancien_statut != SlaSnapshot.CreditStatut.A_EMETTRE:
            raise ConflitEtat(
                'Seul un crédit SLA « à émettre » peut être émis ou refusé '
                f'(statut actuel : {snapshot.get_credit_statut_display()}).')
        snapshot.credit_statut = nouveau_statut
        snapshot.save(update_fields=['credit_statut', 'updated_at'])
    _emettre_sla_credit_statut_change(
        snapshot, ancien_statut, nouveau_statut, request.user)
    return Response(SlaSnapshotSerializer(snapshot).data)


def _emettre_sla_credit_statut_change(snapshot, ancien_statut, nouveau_statut,
                                      user):
    """NTOBS30-reste — émission best-effort de ``core.events.
    sla_credit_statut_change`` (audit trail interne, ``apps.audit``) ; ne
    doit JAMAIS empêcher l'enregistrement de la décision elle-même."""
    try:
        from .events import sla_credit_statut_change
        sla_credit_statut_change.send(
            sender=SlaSnapshot, snapshot=snapshot, company=snapshot.company,
            ancien_statut=ancien_statut, nouveau_statut=nouveau_statut,
            user=user)
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning("emettre sla credit statut change : échec ignoré, comportement dégradé", exc_info=True)
        import logging
        logging.getLogger(__name__).warning(
            'NTOBS30-reste : émission sla_credit_statut_change échouée '
            '(snapshot %s)', getattr(snapshot, 'pk', '?'), exc_info=True)
