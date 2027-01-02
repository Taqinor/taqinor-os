"""Le journal des gestes de sécurité sur un compte : qui, sur qui, quand.

Une seule écriture, ``SettingsAuditLog`` (section ``utilisateurs``), lue dans
« Paramètres > Journal ». Jamais un mot de passe, un jeton, un code ni un
identifiant d'appareil : la valeur écrite dit le geste, pas le secret. Une
ligne qui échoue n'empêche jamais le geste, et laisse une erreur au serveur."""
import logging

from django.apps import apps as django_apps
from django.db import transaction

from core import audit_registry

logger = logging.getLogger(__name__)

#: L'auteur est celui de la requête en cours ; aucun hors requête (une tâche
#: planifiée, une commande du serveur) : le libellé le dit alors.
COURANT = object()


def nom_de(compte):
    """Le nom écrit au journal : jamais un numéro de compte."""
    return (compte.get_full_name() or compte.username) if compte else 'personne'


def tracer(acteur, cible, libelle, valeur, champ='invitation', avant=None):
    """Une ligne au journal des changements de comptes ; jamais un jeton."""
    if acteur is COURANT:
        acteur = audit_registry.current_user()
    try:
        with transaction.atomic():
            django_apps.get_model('parametres', 'SettingsAuditLog').log_change(
                company=cible.company, user=acteur, section='utilisateurs',
                field=f'user:{cible.username}:{champ}', field_label=libelle,
                old=avant, new=valeur)
    except Exception:
        logger.exception('TR-15 : journal du changement non écrit')


def tracer_acces(cible, actif, libelle='Accès au compte', acteur=COURANT):
    """Accès ouvert ou fermé hors de la fiche Utilisateurs."""
    avant, apres = ('désactivé', 'actif') if actif else ('actif', 'désactivé')
    tracer(acteur, cible, libelle, apres, champ='actif', avant=avant)
