"""D-PP-43 — e-mail aux Directeurs quand le RIB, la banque ou des droits changent.

Branché sur le journal d'audit des paramètres (``signals.py``) : les écrans y
écrivent déjà chaque changement avec son auteur. Une ligne sans auteur (semence,
déploiement, migration) n'alerte personne.
"""
import ast
import json
import logging

from django.contrib.auth import get_user_model
from django.utils import timezone

logger = logging.getLogger(__name__)

# La page que le message demande d'ouvrir.
LIEN_JOURNAL = '/parametres/journal'


def _fin_rib(valeur):
    """Les 4 derniers caractères seulement, jamais le numéro entier."""
    rib = ''.join((valeur or '').split())
    if not rib:
        return 'vide'
    if len(rib) <= 4:
        return 'numéro trop court pour être montré'
    return f'se terminant par {rib[-4:]}'


def _droits_changes(ligne):
    """Vrai si la ligne « roles » ou « config_import » change des permissions."""
    if ligne.section == 'roles':
        try:
            detail = json.loads(ligne.new_value or '')
        except ValueError:
            return False
        return bool(ligne.old_value) and isinstance(detail, dict) and bool(
            detail.get('ajoutees') or detail.get('retirees'))
    if not (ligne.field.startswith('role.')
            and ligne.field.endswith('.permissions')):
        return False
    try:
        avant = set(ast.literal_eval(ligne.old_value))
        apres = set(ast.literal_eval(ligne.new_value))
    except (ValueError, SyntaxError, TypeError):
        return True
    return avant != apres


def _message(ligne):
    """(titre, phrase) de l'alerte, ou ``None`` si la ligne n'en demande pas."""
    section, champ = ligne.section, ligne.field
    if section in ('profil', 'config_import') and champ == 'rib':
        return ('Le RIB de la société a changé',
                f'Ancien RIB : {_fin_rib(ligne.old_value)}. '
                f'Nouveau RIB : {_fin_rib(ligne.new_value)}.')
    if section in ('profil', 'config_import') and champ == 'banque':
        return ('La banque de la société a changé',
                f'Ancienne banque : {ligne.old_value or "vide"}. '
                f'Nouvelle banque : {ligne.new_value or "vide"}.')
    if section == 'utilisateurs' and champ.endswith(':role'):
        personne = champ[len('user:'):-len(':role')]
        return ("Le rôle d'une personne a changé",
                f'{personne} : {ligne.old_value or "aucun"} devient '
                f'{ligne.new_value or "aucun"}.')
    if section in ('roles', 'config_import') and _droits_changes(ligne):
        return ("Les droits d'un rôle ont changé",
                f'{ligne.field_label} : {ligne.field.split(":", 1)[-1]}.'
                if section == 'roles' else f'{ligne.field_label}.')
    return None


def alerter_directeurs(ligne):
    """Envoie l'alerte d'une ligne de journal. Ne lève jamais d'erreur."""
    try:
        if ligne.user_id is None or ligne.company_id is None:
            return
        contenu = _message(ligne)
        if contenu is None:
            return
        titre, phrase = contenu
        auteur = ligne.user.get_full_name() or ligne.user.username
        quand = timezone.localtime(ligne.timestamp).strftime('%d/%m/%Y à %H:%M')
        corps = (f'{phrase}\n\nModifié par {auteur} le {quand}.\n'
                 "Si vous n'êtes pas au courant de ce changement, vérifiez-le "
                 'dans le journal des paramètres.')
        from apps.notifications.services import notify_security_change
        directeurs = get_user_model().objects.filter(
            company_id=ligne.company_id, is_active=True,
            role__nom='Directeur')
        for directeur in directeurs:
            notify_security_change(
                directeur, titre, corps, link=LIEN_JOURNAL,
                company=ligne.company)
    except Exception:  # noqa: BLE001 — l'alerte ne bloque jamais l'écriture
        logger.warning('Alerte Directeur non envoyée (ligne %s)', ligne.pk,
                       exc_info=True)
