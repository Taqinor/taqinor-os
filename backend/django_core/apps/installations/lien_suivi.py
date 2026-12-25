"""PC5-01 — durée de vie du lien de suivi remis au client.

Module FEUILLE : lu par le modèle ``Intervention`` (``lien_client_expire``),
il n'importe que ``core.dates`` et les modèles de l'app (jamais un service ni
un sélecteur : contrat d'imports M1)."""
from datetime import timedelta

from core.dates import aujourd_hui_local

#: Le lien reste servi ce nombre de jours APRÈS son jour de référence (XFSM7 —
#: durée inchangée).
GRACE_LIEN_CLIENT = timedelta(days=1)


def _jours_de_pose(intervention):
    """Les jours de pose planifiés (non annulés, datés) du chantier."""
    Intervention = type(intervention)
    return list(Intervention.objects.filter(
        installation=intervention.installation_id, company_id=intervention.company_id,
        type_intervention=Intervention.Type.POSE, annulee=False,
        date_prevue__isnull=False).values_list('date_prevue', flat=True))


def lien_de_suivi_expire(intervention, jour=None):
    """Le lien de suivi d'une intervention datée, ou d'une pose, est-il éteint ? Tant que le
    chantier n'est pas réceptionné : jamais (une pose de plusieurs jours ne
    perd pas le lien de son premier jour). Ensuite, la grâce
    (``GRACE_LIEN_CLIENT``) se compte depuis le DERNIER de ces jours : la date
    de l'intervention, le dernier jour de pose planifié du chantier, sa
    réception ; réceptionné sans aucune de ces dates : éteint. La coupure à la main (jeton retiré) et l'annulation sont
    jugées par l'appelant, comme avant."""
    from .models_installation import Installation
    chantier = intervention.installation
    if Installation.canonical_statut(chantier.statut) not in (
            Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE):
        return False
    jours = [j for j in (intervention.date_prevue, chantier.date_reception,
                         *_jours_de_pose(intervention)) if j]
    return not jours or (jour or aujourd_hui_local()) > max(jours) + GRACE_LIEN_CLIENT
