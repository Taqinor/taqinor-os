"""D16 / D23 — envois programmés : période couverte, prochain envoi, droits,
avis d'échec et textes. Le rendu et l'envoi restent dans
``scheduled_reports``."""
import logging
from collections import namedtuple
from datetime import datetime, timedelta
from types import SimpleNamespace

logger = logging.getLogger(__name__)

#: Le planificateur passe à chaque heure pile de 6 h à 23 h (``celery.py``,
#: « email-saved-reports »). Sans ``heure_envoi`` : au premier passage.
HEURE_PAR_DEFAUT, DERNIER_PASSAGE = 6, 23


class Periode(namedtuple('Periode', 'du au')):
    """``du`` vide : situation « au » ``au`` (aucune période filtrable)."""

    def libelle(self):
        if self.du is None:
            return f'au {self.au:%d/%m/%Y}'
        if self.du == self.au:
            return f'du {self.au:%d/%m/%Y}'
        return f'du {self.du:%d/%m/%Y} au {self.au:%d/%m/%Y}'


def periode_de_cadence(cadence, jour):
    """Période close avant ``jour`` : veille, semaine ou mois précédent."""
    if cadence == 'daily':
        hier = jour - timedelta(days=1)
        return Periode(hier, hier)
    if cadence == 'weekly':
        lundi = jour - timedelta(days=jour.weekday() + 7)
        return Periode(lundi, lundi + timedelta(days=6))
    if cadence == 'monthly':
        fin = jour.replace(day=1) - timedelta(days=1)
        return Periode(fin.replace(day=1), fin)
    return Periode(None, jour)


def champ_mois(definition):
    """Champ « mois » du jeu d'un rapport croisé : le seul, ou le seul que la
    définition cite. ``None`` : rien de filtrable sans ambiguïté."""
    from core.data_explorer import DatasetInconnu, get_dataset

    try:
        jeu = get_dataset(definition.dataset)
    except DatasetInconnu:  # jeu disparu : le rendu le dira
        return None
    champs = [c for c, meta in (jeu.get('field_meta') or {}).items()
              if meta.get('type') == 'temps' and c.startswith('mois')]
    if len(champs) > 1:
        cite = f'{definition.spec} {definition.pivot_spec}'
        champs = [c for c in champs if c in cite]
    return champs[0] if len(champs) == 1 else None


def _filtrable_au_mois(definition):
    """Vrai si le rapport croisé peut être filtré sur un mois entier."""
    champ = champ_mois(definition) if definition is not None else None
    filtres = (definition.spec or {}).get('filters') or {} if champ else {}
    return bool(champ) and not any(
        cle.split('__')[0] == champ for cle in filtres)


def spec_sur_periode(definition, periode):
    """La spec du rapport, bornée à la période quand elle est filtrable."""
    spec = dict(definition.spec or {})
    if periode is None or periode.du is None:
        return spec
    champ = champ_mois(definition)
    spec['filters'] = {**(spec.get('filters') or {}),
                       f'{champ}__gte': periode.du.isoformat(),
                       f'{champ}__lte': periode.au.isoformat()}
    return spec


def periode_pour(report, jour):
    """Période couverte par un envoi de ``report`` parti le ``jour``. Jamais
    une période que la cible ne sait pas filtrer."""
    if report.target_kind == 'sales':
        return periode_de_cadence(report.schedule, jour)
    if report.target_kind == 'rapport' and report.schedule == 'monthly':
        if _filtrable_au_mois(report.resoudre_cible()):
            return periode_de_cadence('monthly', jour)
    return Periode(None, jour)


def periode_du_dernier_lien(report):
    """Période écrite à l'historique du dernier lien WhatsApp envoyé : le
    lien ouvre ce que l'historique annonce. ``None`` sans envoi journalisé."""
    ligne = report.envois.filter(canal='whatsapp', statut='envoye').order_by(
        '-pk').values_list('periode_du', 'periode_au').first()
    return Periode(*ligne) if ligne and ligne[1] else None


def prochain_envoi(report, now):
    """Date et heure du prochain envoi prévu, ``None`` sans cadence."""
    from .scheduled_reports import (
        _deja_envoye_ce_mois, _deja_journalise_ce_jour, _jour_du,
    )

    if report.schedule == 'none':
        return None
    heure = report.heure_envoi
    heure = max(HEURE_PAR_DEFAUT, heure or 0)
    # Prochaine heure pile : rien ne part entre deux passages.
    passage = now.replace(minute=0, second=0, microsecond=0)
    if passage < now:
        passage += timedelta(hours=1)
    for ecart in range(0, 63):
        jour = now.date() + timedelta(days=ecart)
        moment = datetime(jour.year, jour.month, jour.day, heure,
                          tzinfo=now.tzinfo)
        if not _jour_du(report, moment):
            continue
        if ecart == 0 and (
                passage.date() != jour or passage.hour > DERNIER_PASSAGE
                or report.pk and _deja_journalise_ce_jour(report, now)):
            continue
        if report.schedule == 'monthly' and _deja_envoye_ce_mois(report, moment):
            continue
        return max(moment, passage) if ecart == 0 else moment
    return None


def textes_du_message(nom, titre, periode, now):
    """``(objet, corps)`` de l'e-mail : la période et l'heure du calcul."""
    objet, ligne = f'Rapport : {nom}', ''
    if periode is not None:
        objet = f'{objet} ({periode.libelle()})'
        prefixe = 'Situation' if periode.du is None else 'Période couverte :'
        ligne = (f'{prefixe} {periode.libelle()}.\nCalculé le '
                 f'{now:%d/%m/%Y} à {now:%H:%M} (heure du Maroc).\n\n')
    corps = (f'Bonjour,\n\nVeuillez trouver ci-joint le rapport « {nom} » '
             f'({titre}).\n\n{ligne}Cordialement.')
    return objet[:300], corps


def peut_exporter_fichier(user):
    """D23 — qui consulte sans pouvoir exporter ne reçoit aucun fichier."""
    from authentication.permissions import HasPermissionOrLegacy

    return HasPermissionOrLegacy('reporting_export')().has_permission(
        SimpleNamespace(user=user), None)


def definitions_visibles_q(user):
    """Rapports croisés visibles : les siens, ceux de la société, sans auteur."""
    from django.db.models import Q

    return Q(owner=user) | Q(partage='societe') | Q(owner__isnull=True)


def prevenir_proprietaire(report, motifs):
    """UN avis dans l'ERP par envoi en échec, à qui l'a programmé."""
    from apps.notifications.services import notify
    from apps.notifications.types_evenements import EventType

    if report.owner is None:
        return
    uniques = list(dict.fromkeys(m for m in motifs if m))
    try:
        notify(report.owner, EventType.DIGEST,
               f"Échec de l'envoi « {report.name} »"[:255],
               body=' '.join(uniques), company=report.company,
               link='/reporting/envois-programmes')
    except Exception:  # l'avis ne casse jamais l'envoi
        logger.warning("envoi %s : avis d'échec impossible", report.pk,
                       exc_info=True)


def rythme_du_cron(cron):
    """Rythme en français d'un ancien envoi (expression cron)."""
    champs = (cron or '').split()
    if len(champs) != 5 or not champs[0].isdigit() or not champs[1].isdigit():
        return 'Rythme personnalisé'
    heure = f'à {int(champs[1])} h'
    _minute, _heure, jour, mois, semaine = champs
    if mois == '*' and jour == '*' and semaine == '*':
        return f'Chaque jour {heure}'
    if mois == '*' and jour == '*' and semaine == '1':
        return f'Chaque lundi {heure}'
    if mois == '*' and jour.isdigit() and semaine == '*':
        rang = '1er' if jour == '1' else jour
        return f'Chaque {rang} du mois {heure}'
    return 'Rythme personnalisé'
