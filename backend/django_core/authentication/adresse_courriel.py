"""REP-4 — l'adresse e-mail d'un compte changée par une autre personne qu'un
Directeur (décidé le 02/01/2027).

L'adresse reçoit les liens de mot de passe : qui la change pourrait entrer dans
le compte. L'ancienne adresse est donc prévenue, sans lui dire la nouvelle, et
aucun lien de mot de passe ne part vers la nouvelle avant ``ATTENTE``. Un
Directeur n'attend pas : ni pour changer l'adresse, ni pour envoyer le lien."""
import logging
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .journal_comptes import nom_de, tracer

logger = logging.getLogger(__name__)

#: Durée écrite dans les messages.
ATTENTE = timedelta(hours=24)


def en_attente(user):
    """L'adresse de ce compte est-elle trop récente pour recevoir un lien ?"""
    return user.liens_a_partir_de is not None and user.liens_a_partir_de > timezone.now()


def moment(date):
    return f'{timezone.localtime(date):%d/%m/%Y à %H:%M}'


def _poser(cible, date):
    cible.liens_a_partir_de = date
    cible.save(update_fields=['liens_a_partir_de'])


def adresse_changee(acteur, cible, ancienne, par=None):
    """À appeler juste après l'enregistrement, dans la même transaction.

    ``acteur`` absent (annuaire de la société) n'est pas un Directeur. Une
    invitation jamais ouverte n'a personne à protéger : elle n'attend pas."""
    from core.passe_outre import est_directeur

    from .invitations import est_en_attente
    ancienne = (ancienne or '').strip()
    if (cible.email or '').strip() == ancienne:
        return
    tracer(acteur, cible, 'Adresse e-mail', cible.email, champ='courriel', avant=ancienne)
    if cible.portee == cible.PORTEE_PORTAIL_CLIENT:
        # Un client : prévenu, jamais d'attente (décidé le 02/01/2027).
        transaction.on_commit(lambda: _prevenir_le_client(acteur, cible, ancienne))
        return
    if est_directeur(acteur) or est_en_attente(cible):
        if cible.liens_a_partir_de is not None:
            _poser(cible, None)
        return
    _poser(cible, timezone.now() + ATTENTE)
    # Dans le courriel, jamais un identifiant : il peut être la nouvelle adresse.
    sans_identifiant = par or (acteur.get_full_name() if acteur else '') or 'un administrateur'
    par = par or nom_de(acteur)
    transaction.on_commit(lambda: _prevenir(acteur, cible, ancienne, par, sans_identifiant))


def lever_attente(acteur, cible):
    """Un Directeur a envoyé le lien sans attendre : pour l'adresse à qui il l'a
    envoyé, pas pour une autre posée pendant l'envoi."""
    if cible.liens_a_partir_de is not None and type(cible).objects.filter(
            pk=cible.pk, email=cible.email).update(liens_a_partir_de=None):
        cible.liens_a_partir_de = None
        tracer(acteur, cible, "Attente après un changement d'adresse levée", 'levée',
               champ='courriel_attente')


def _prevenir(acteur, cible, ancienne, par, sans_identifiant):
    """L'ancienne adresse par courriel, et la personne dans l'application."""
    from apps.notifications.services import notify_security_change
    suite = ("Si vous ne l'avez pas demandé, prévenez tout de suite votre Directeur : "
             'pendant 24 heures, aucun lien de mot de passe ne part vers la nouvelle adresse.')
    try:
        notify_security_change(
            cible, "L'adresse e-mail de votre compte a changé", f'Changée par {par}. {suite}',
            link='/mon-compte')
    except Exception:
        logger.exception('REP-4 : notification du changement non émise')
    _ecrire_et_tracer(acteur, cible, ancienne, sans_identifiant, suite)


def _prevenir_le_client(acteur, cible, ancienne):
    societe = cible.company.nom if cible.company_id else 'la société'
    _ecrire_et_tracer(acteur, cible, ancienne, societe,
                      f"Si vous ne l'avez pas demandé, prévenez tout de suite {societe}.")


def _ecrire_et_tracer(acteur, cible, ancienne, par, suite):
    if not ancienne:
        return
    parti = _ecrire_a_l_ancienne(ancienne, par, suite)
    tracer(acteur, cible, "Ancienne adresse prévenue du changement",
           'prévenue' if parti else "non prévenue : le courriel n'est pas parti",
           champ='courriel_avertissement')


def _ecrire_a_l_ancienne(ancienne, par, suite):
    from django.core.mail import get_connection, send_mail

    from .invitations import DELAI_ENVOI_S
    from .lien_mot_de_passe import courriel_possible
    if not courriel_possible():
        return False
    try:
        return bool(send_mail(
            subject="L'adresse e-mail de votre compte a changé",
            message=(
                'Bonjour,\n\n'
                f"L'adresse e-mail de votre compte a été changée par {par}, le "
                f'{moment(timezone.now())}. Ce message est le dernier envoyé ici.\n\n'
                f'{suite}\n'),
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
            recipient_list=[ancienne],
            connection=get_connection(timeout=DELAI_ENVOI_S)))
    except Exception:
        logger.exception("REP-4 : l'ancienne adresse n'a pas été prévenue")
        return False
