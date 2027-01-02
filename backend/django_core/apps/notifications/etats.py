"""NT-26 — un état qui dure (stock bas, retard) alerte une fois.

La ligne reste ensuite dans « À faire », à sa date, et son texte suit la
situation ; elle se termine d'elle-même quand l'état disparaît. Un marqueur par
élément (``MarqueurEmissionBalayage``) retient ce qui a déjà alerté, même si la
ligne a été classée.

NT-27 — un élément repassé du bon côté n'est oublié que s'il y est encore au
balayage d'un autre jour : un aller-retour autour du seuil n'envoie rien.
"""
from __future__ import annotations

import logging

from django.db import IntegrityError, transaction
from django.utils import timezone

from .gabarit import OBJET_MAX, PHRASE_MAX, au_format
from .models import MarqueurEmissionBalayage, Notification
from .traitees import classer

logger = logging.getLogger(__name__)

TITRE_MAX = 255


def reserver_emission(company, event_type, cle, periode=''):
    """APAR23 — réserve l'émission ``(event_type, cle, periode)`` pour la
    société. True = première fois (le balayage diffuse), False = déjà émise.

    Marqueur INDÉPENDANT des préférences de canal (``MarqueurEmissionBalayage``)
    : in-app coupé, aucune ligne ``Notification`` ne reste, mais le marqueur,
    lui, reste. L'unicité en base rend deux passages concurrents sûrs.
    Best-effort : une erreur de lecture/écriture laisse diffuser (False
    négatif plutôt qu'une alerte perdue)."""
    try:
        with transaction.atomic():
            _obj, cree = MarqueurEmissionBalayage.objects.get_or_create(
                company=company, event_type=event_type, cle=cle[:255],
                periode=periode)
        return cree
    except IntegrityError:
        return False
    except Exception:  # pragma: no cover - défensif
        logger.warning('marqueur d\'émission illisible', exc_info=True)
        return True


def alerter_une_fois(company, event_type, cle, periode, destinataires,
                     **ligne):
    """Une alerte par élément et par échéance ; rend True si elle est
    partie. Le marqueur et l'envoi sont validés ensemble."""
    from .services import notify_many
    destinataires = list(destinataires)
    if not destinataires:
        return False
    with transaction.atomic():
        if not reserver_emission(company, event_type, cle, str(periode)):
            return False
        notify_many(destinataires, event_type, company=company, **ligne)
    return True


def mettre_a_jour(company, event_type, dossier, title, body='', objet='',
                  phrase=''):
    """Le texte des lignes encore ouvertes, sans toucher ni leur date ni leur
    état lu : aucun envoi."""
    title, body, phrase = au_format(event_type, title, body, phrase)
    return Notification.objects.filter(
        company=company, event_type=event_type, dossier=dossier,
        terminee_le__isnull=True,
    ).update(title=title[:TITRE_MAX], body=body, objet=objet[:OBJET_MAX],
             phrase=phrase[:PHRASE_MAX])


def _entrees(company, event_type, famille, cles):
    """(celles des ``cles`` qui n'ont pas encore alerté, et s'il y en a une qui
    rechute). Le marqueur d'un élément revenu du bon côté porte la date de ce
    retour."""
    jour = timezone.localdate().isoformat()
    marqueurs = MarqueurEmissionBalayage.objects.filter(
        company=company, event_type=event_type,
        cle__startswith=f'{famille}:')
    connues = dict(marqueurs.values_list('cle', 'periode'))
    presentes = {f'{famille}:{cle}' for cle in cles}
    revenues = connues.keys() - presentes
    marqueurs.filter(cle__in=revenues).exclude(
        periode__in=['', jour]).delete()
    marqueurs.filter(cle__in=revenues, periode='').update(periode=jour)
    rechute = marqueurs.filter(
        cle__in=presentes).exclude(periode='').update(periode='')
    nouvelles = presentes - connues.keys()
    MarqueurEmissionBalayage.objects.bulk_create([
        MarqueurEmissionBalayage(
            company=company, event_type=event_type, cle=cle)
        for cle in sorted(nouvelles)], ignore_conflicts=True)
    return nouvelles, bool(rechute)


def _rouvrir(company, event_type, dossier):
    """La dernière ligne de chacun, classée au retour, revient sans bruit."""
    lignes = Notification.objects.filter(
        company=company, event_type=event_type, dossier=dossier)
    dernieres = dict(lignes.order_by('pk').values_list('recipient_id', 'pk'))
    lignes.filter(pk__in=dernieres.values()).update(terminee_le=None)


def alerter_etat(company, event_type, famille, cles, title='', body='',
                 link='', objet='', phrase=''):
    """Une seule ligne par famille d'état : envoyée quand un élément y entre,
    tenue à jour tant qu'il y reste, terminée quand il n'en reste aucun. Rend
    True si l'alerte est partie."""
    from .services import notify_many, resolve_recipients
    dossier = f'{famille}:{company.pk}'
    destinataires = list(resolve_recipients(company, event_type))
    if cles and not destinataires:
        return False
    with transaction.atomic():
        nouvelles, rechute = _entrees(company, event_type, famille, cles)
        if cles and not nouvelles:
            if rechute:
                _rouvrir(company, event_type, dossier)
            mettre_a_jour(company, event_type, dossier, title, body, objet,
                          phrase)
            return False
        classer(company, [dossier], {event_type})
        if not cles:
            return False
        notify_many(destinataires, event_type, title=title, body=body,
                    link=link, company=company, objet=objet, phrase=phrase,
                    dossier=dossier)
    return True
