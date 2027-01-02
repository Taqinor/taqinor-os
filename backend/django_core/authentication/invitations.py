"""TR-23 à TR-25 — inviter une personne : une adresse et un rôle, sans mot de passe.

Le compte est créé tout de suite, sans mot de passe utilisable : personne ne
peut s'y connecter avant que la personne invitée choisisse le sien avec son
lien. Le lien est celui du « Mot de passe oublié » (``lien_mot_de_passe``),
avec une durée plus longue. Un gérant peut aussi le copier pour l'envoyer par
un autre moyen : le premier lien utilisé ferme tous les autres."""
import logging
import re
import unicodedata
from datetime import timedelta

from django.core.mail import get_connection, send_mail
from django.conf import settings
from django.utils import timezone

from . import lien_mot_de_passe as liens
from .models import CustomUser, LienMotDePasse
from .selectors import fermer_liens

logger = logging.getLogger(__name__)

#: Durée écrite sur l'écran et dans le courriel (maquette Roles-Equipe).
DUREE = timedelta(days=7)
#: L'envoi se fait dans la requête : l'écran dit s'il a marché.
DELAI_ENVOI_S = 15


def est_en_attente(user):
    """Compte invité dont la personne n'a pas encore choisi son mot de passe."""
    return (not user.has_usable_password() and user.last_login is None
            and user.liens_mot_de_passe.filter(
                nature=LienMotDePasse.INVITATION).exists())


def invitation_en_attente(user):
    """``{envoyee_le, expire_le, expiree}``, ou ``None``. Aucune lecture en base
    pour un compte qui a un mot de passe ou s'est déjà connecté."""
    if user.has_usable_password() or user.last_login is not None:
        return None
    lien = user.liens_mot_de_passe.filter(
        nature=LienMotDePasse.INVITATION).order_by('-cree_le', '-pk').first()
    if lien is None:
        return None
    return {'envoyee_le': lien.cree_le, 'expire_le': lien.expire_le,
            'expiree': lien.expire_le <= timezone.now()}


def identifiant_pour(adresse):
    """Un identifiant libre tiré de l'adresse : ``salma.b@x.ma`` → ``salma.b``."""
    sans_accent = unicodedata.normalize('NFKD', adresse.split('@')[0]) \
        .encode('ascii', 'ignore').decode().lower()
    base = re.sub(r'[^a-z0-9._-]+', '.', sans_accent).strip('.')[:140] or 'compte'
    pris = {u.lower() for u in CustomUser.objects.filter(
        username__istartswith=base).values_list('username', flat=True)}
    if base not in pris:
        return base
    return next(f'{base}{n}' for n in range(2, len(pris) + 3)
                if f'{base}{n}' not in pris)


def adresse_du_lien(base, jeton):
    return f'{base}/nouveau-mot-de-passe#{jeton}'


def nouveau_lien(user, base):
    """Un lien d'invitation de plus ; les précédents restent ouverts."""
    return adresse_du_lien(
        base, liens.creer_lien(user, LienMotDePasse.INVITATION, DUREE))


def envoyer(user, base, acteur):
    """Remplace les liens ouverts par un neuf et l'envoie ; vrai s'il est parti.

    Sans envoi configuré ou en panne, le compte reste « invité » : le gérant
    copie le lien pour l'envoyer lui-même."""
    fermer_liens(user)
    lien = nouveau_lien(user, base)
    if not base or not user.email or not liens.courriel_possible():
        return False
    societe = user.company.nom if user.company else ''
    invitant = acteur.get_full_name() or acteur.username
    try:
        return bool(send_mail(
            subject=f'{invitant} vous invite sur {societe}'.replace('\n', ' '),
            message=(
                'Bonjour,\n\n'
                f'{invitant} vous ouvre un compte pour travailler avec '
                f'{societe}.\n\n'
                'Ouvrez ce lien pour choisir votre mot de passe :\n'
                f'{lien}\n\n'
                f'Il sert une seule fois, pendant {DUREE.days} jours.\n'
                f'Votre identifiant : {user.username}\n'),
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
            recipient_list=[user.email],
            connection=get_connection(timeout=DELAI_ENVOI_S)))
    except Exception:
        logger.exception('TR-23 : invitation non envoyée')
        return False
