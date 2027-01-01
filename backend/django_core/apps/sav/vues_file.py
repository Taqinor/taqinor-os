"""XS-S3 — les vues du matin de la liste des tickets (``?vue=``) et leurs
nombres (``tickets/compteurs-vues/``) : UN seul code pour le filtre et le
compteur. Le queryset reçu porte déjà la portée de visibilité (société +
``scope_queryset``) ; une vue ne garde que les tickets ouverts non annulés.
"""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import inline_serializer
from rest_framework import serializers

from core.parametres_requete import choix_ou_400

from . import selectors
from .dossier_fabricant import tickets_dossiers_a_traiter
from .models import SavSlaSettings, Ticket

VUES = ('en_retard', 'a_risque', 'aujourdhui', 'action_requise',
        'en_attente')

SCHEMA_COMPTEURS = inline_serializer(
    'SavCompteursVuesReponse',
    {vue: serializers.IntegerField() for vue in VUES})


def _echeance_effective(ticket, today):
    """Jour de l'échéance SLA effective (pauses décomptées)."""
    if ticket.sla_echeance_at:
        return timezone.localtime(ticket.sla_echeance_at_effectif()).date()
    return ticket.sla_due_at_effectif(today=today)


def _ids_selon_sla(ouverts, vue, company):
    """``en_retard`` / ``a_risque`` : décidés en Python, ticket par ticket,
    sur les seules colonnes du ticket (aucune requête par ligne)."""
    today = timezone.localdate()
    reglage = SavSlaSettings.objects.filter(company=company).first()
    ouvres = bool(reglage and reglage.sla_jours_ouvres)
    nus = ouverts.prefetch_related(None).select_related(None).select_related(
        'company')
    if vue == 'a_risque':
        nus = nus.filter(en_attente_client=False, sla_due_at__isnull=False)
    tickets = list(nus)
    for ticket in tickets:
        # Réglage société préchargé : le modèle le relirait à chaque ticket
        # en pause (N+1).
        ticket._sla_jours_ouvres = lambda: ouvres
    retards = {
        t.pk for t in tickets
        if selectors.ticket_en_retard_sla(t, today)}
    if vue == 'en_retard':
        return retards
    limite = today + timedelta(
        days=(reglage and reglage.sla_warning_days) or 1)
    return [
        t.pk for t in tickets if t.pk not in retards and t.sla_due_at
        and today <= _echeance_effective(t, today) <= limite]


def _ids_attente_a_revoir(ouverts, company):
    """D5 — la date « à revoir le » d'une attente est arrivée."""
    return ouverts.filter(
        attente_retour_le__lte=timezone.localdate()
    ).values_list('pk', flat=True)


# « Action requise » : l'union de ces sources ``(ouverts, company) -> ids``.
# Ajouter une raison d'agir = ajouter sa fonction ici, rien d'autre.
SOURCES_ACTION_REQUISE = (
    _ids_attente_a_revoir, tickets_dossiers_a_traiter)


def filtrer_vue(qs, vue, company):
    """Les tickets de ``qs`` qui relèvent de la vue ``vue``."""
    ouverts = qs.filter(statut__in=Ticket.OPEN_STATUTS, annule=False)
    if vue == 'aujourdhui':
        return ouverts.filter(date_tournee=timezone.localdate())
    if vue == 'en_attente':  # D5 : tous les motifs
        return ouverts.filter(
            Q(en_attente_client=True) | Q(attente_motif__isnull=False))
    if vue == 'action_requise':
        ids = set()
        for source in SOURCES_ACTION_REQUISE:
            ids.update(source(ouverts, company))
        return ouverts.filter(pk__in=ids)
    return ouverts.filter(pk__in=_ids_selon_sla(ouverts, vue, company))


def filtrer_selon_requete(qs, request):
    """``?vue=`` de la liste : absent → ``qs`` tel quel, inconnu → 400."""
    vue = choix_ou_400(request, 'vue', VUES)
    return qs if vue is None else filtrer_vue(qs, vue, request.user.company)


def compteurs(qs, company):
    return {vue: filtrer_vue(qs, vue, company).count() for vue in VUES}
