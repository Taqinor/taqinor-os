"""ACHT1529 (décision de Reda du 24/12/2026) — valider, annuler et redater une
intervention sont réservés au bureau (responsable et Directeur). UNE règle,
lue par la garde serveur (``views/intervention_liens``), par la synchro terrain
et par les clés de droit servies aux écrans (``peut_valider``,
``peut_annuler``, ``peut_redater``), pour que l'écran retire un bouton sans
deviner. Le Technicien garde : arriver, cocher, relever, photographier, noter,
terminer sa journée."""
from .permissions import peut_modifier_la_fiche

MESSAGE_RESERVE_AU_BUREAU = (
    "Valider, annuler, supprimer ou changer la date d'une intervention est réservé "
    "au bureau : demandez à votre responsable ou au Directeur. Sur le terrain, "
    "vous changez son statut jusqu'à « Terminée ».")
CLES = ('peut_valider', 'peut_annuler', 'peut_redater')


def gere_les_interventions(user):
    """Le compte fait les gestes du bureau sur une intervention : jamais le
    rôle Technicien, et il faut écrire dans le module (``intervention_gerer``)."""
    from core.permissions import _user_has_or_legacy
    return bool(user is not None and peut_modifier_la_fiche(user)
                and getattr(user, 'is_responsable', False)
                and _user_has_or_legacy(user, 'intervention_gerer'))


def droits_intervention(user):
    """``{peut_valider, peut_annuler, peut_redater}`` du compte (ne dépend que
    du compte : aucune requête par ligne)."""
    return dict.fromkeys(CLES, gere_les_interventions(user))
