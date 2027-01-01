"""D15 — seule une intervention de dépannage ou d'entretien fait d'un ticket
une « récidive de réparation » (XFSM15, non facturable). Une pose, un
raccordement ou une mise en service (chantier neuf) ne compte pas.

Le sélecteur des chantiers ne rend que la DERNIÈRE intervention : on remonte
jour par jour sous elle, sans sortir de la fenêtre. Limite : un dépannage daté
du MÊME jour qu'une pose peut rester caché derrière elle (il faudrait un filtre
de types dans le sélecteur).
"""
from datetime import timedelta

from django.utils import timezone

from apps.installations.selectors import intervention_recente_pour_chantier

TYPES_REPARATION = frozenset({'depannage', 'controle', 'reverification_62446'})


def derniere_reparation(company, installation_id, *, depuis_jours,
                        avant=None, exclure_ticket_id=None):
    """La plus récente intervention de réparation terminée dans la fenêtre,
    ou ``None``."""
    avant = avant or timezone.localdate()
    seuil = avant - timedelta(days=int(depuis_jours))
    while avant >= seuil:
        interv = intervention_recente_pour_chantier(
            company, installation_id,
            depuis_jours=max((avant - seuil).days, 1), avant=avant,
            exclure_ticket_id=exclure_ticket_id)
        if interv is None or interv.date_realisee < seuil:
            return None
        if interv.type_intervention in TYPES_REPARATION:
            return interv
        avant = interv.date_realisee - timedelta(days=1)
    return None
