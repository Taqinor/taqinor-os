"""Premier contact des leads (SPL6, extrait de crm/services.py : déplacement pur).

Module de type (a) de la scission : il n'importe ni ``.services`` ni un
module racine ; ``services`` réexporte ce qu'il faut (façade).
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from . import stages
from .models import Lead, LeadActivity
import logging

logger = logging.getLogger(__name__)


def marquer_premier_contact(lead, *, when=None) -> bool:
    """MRY19 — LA pose de ``first_contacted_at``. Une seule, partout.

    Quatre endroits l'écrivaient à la main, avec quatre conditions
    LÉGÈREMENT différentes (dont deux qui exigeaient l'étape NEW) : un lead
    saisi à la main, déjà CONTACTED, ne recevait donc JAMAIS d'horodatage —
    et sortait silencieusement du KPI de premier contact. Ici la règle est
    unique et sans condition d'étape : si le champ est vide, on le pose.

    Idempotente — jamais un écrasement. Renvoie True si la pose a eu lieu.
    Best-effort : ne lève jamais."""
    try:
        if lead is None or getattr(lead, 'first_contacted_at', None):
            return False
        lead.first_contacted_at = when or timezone.now()
        lead.save(update_fields=['first_contacted_at'])
        return True
    except Exception:  # noqa: BLE001 — best-effort, jamais bloquant (D-ENF22-BLE001)
        logger.warning('%s : échec ignoré (dégradé)', 'marquer_premier_contact', exc_info=True)
        return False


#: L5F-292 — écart toléré entre la clôture d'une touche et le premier contact
#: qu'elle a posé.
FENETRE_PREMIER_CONTACT_ANNULE = timedelta(minutes=2)


def _lignes_deja_annulees(activites, cloture_pk=None):
    """Les lignes de clôture qu'une annulation a défaites.

    L'annulation n'efface pas la ligne « Touche « X » » (elle en vide l'issue)
    et écrit une note système « Annulation par … : touche « X » » (ou
    « : étape « X » », le mot d'écran du suivi, L5S-273). Chaque note défait
    UNE ligne de cette touche encore debout. Deux touches peuvent porter le
    même libellé (second cycle après un réveil) : la note défait alors
    d'abord la ligne que l'on sait annulée (``cloture_pk``, ou une ligne à
    l'issue vidée), jamais une ligne encore porteuse de son issue tant qu'une
    telle ligne existe."""
    debout, annulees = [], set()
    for activite in activites:
        corps = activite.body or ''
        if activite.user_id is not None:
            if corps.startswith('Touche « '):
                debout.append(activite)
            continue
        if not corps.startswith('Annulation par '):
            continue
        candidates = [
            ligne for ligne in reversed(debout)
            if any(f' : {mot} {ligne.body.split(" »", 1)[0][len("Touche "):]} » ('
                   in corps for mot in ('touche', 'étape'))]
        if not candidates:
            continue
        defaite = next(
            (ligne for ligne in candidates
             if ligne.pk == cloture_pk or not ligne.outcome), candidates[0])
        annulees.add(defaite.pk)
        debout.remove(defaite)
    return annulees


def _autre_contact(lead, cloture_pk) -> bool:
    """Un contact signé existe-t-il hors de la ligne annulée ?"""
    from .cadence_reperes import (
        est_note_de_geste_interne, est_note_de_report,
        est_note_de_touche_sautee)
    from .fiche_funnel import _CONTACT_KINDS

    activites = list(LeadActivity.objects.filter(
        company=lead.company_id, lead=lead).order_by('pk'))
    ecartees = _lignes_deja_annulees(activites, cloture_pk) | {cloture_pk}
    return any(
        activite.user_id is not None
        and activite.kind in _CONTACT_KINDS
        and activite.pk not in ecartees
        and not est_note_de_touche_sautee(activite)
        and not est_note_de_report(activite)
        and not est_note_de_geste_interne(activite)
        for activite in activites)


def retirer_premier_contact_annule(lead, *, traite_le, cloture_pk) -> bool:
    """L5F-292 — défait ``first_contacted_at`` posé par une touche ANNULÉE.

    Vide le champ seulement si (a) il tombe dans les 2 minutes qui suivent
    ``traite_le`` (la clôture annulée) et (b) aucun autre contact signé
    n'existe, la ligne annulée ``cloture_pk`` exclue. Renvoie True si le champ
    a été vidé ; ``lead`` reçu porte alors la date et le verrou à jour."""
    if traite_le is None:
        return False
    with transaction.atomic():
        frais = Lead.objects.select_for_update().filter(
            pk=lead.pk, company=lead.company_id).first()
        if frais is None or frais.first_contacted_at is None:
            return False
        fin = traite_le + FENETRE_PREMIER_CONTACT_ANNULE
        if not traite_le <= frais.first_contacted_at <= fin:
            return False
        if _autre_contact(frais, cloture_pk):
            return False
        frais.first_contacted_at = None
        frais.save(update_fields=['first_contacted_at'])
    lead.first_contacted_at = None
    lead.lock_version = frais.lock_version
    return True


def maybe_set_first_contacted_at(old_lead, new_lead):
    """Pose ``first_contacted_at`` quand le stage quitte NEW.

    Signature INCHANGÉE (appelée par ``LeadViewSet.perform_update``) ; MRY19
    délègue simplement à ``marquer_premier_contact`` — plus aucune seconde
    règle qui pourrait diverger."""
    try:
        if old_lead.stage == stages.NEW and new_lead.stage != stages.NEW:
            marquer_premier_contact(new_lead)
    except Exception:
        logger.warning('%s : échec ignoré (dégradé)', 'maybe_set_first_contacted_at', exc_info=True)


def lead_sla_hours(company) -> int:
    """Retourne le délai SLA (heures) configuré pour la société. 24 par défaut."""
    if company is None:
        return 24
    try:
        from apps.parametres.models import CompanyProfile
        profile = CompanyProfile.objects.filter(company=company).first()
        if profile is not None:
            return profile.lead_sla_hours
    except Exception:
        logger.warning('%s : échec ignoré (dégradé)', 'lead_sla_hours', exc_info=True)
    return 24


def callback_sla_hours(company) -> int:
    """QW4 — Délai SLA (heures) d'un RAPPEL demandé (``contact_preference=
    phone_ok``), plus SERRÉ que le SLA générique de premier contact
    (``lead_sla_hours``) : la moitié, plancher 2 h. AUCUN nouveau champ
    société (on reste dans `apps/crm`, pas de dépendance nouvelle sur
    `parametres`) — dérivé du SLA générique déjà configurable. 0 (SLA
    générique désactivé) désactive aussi le SLA rappel."""
    generic = lead_sla_hours(company)
    if not generic:
        return 0
    return max(2, generic // 2)
