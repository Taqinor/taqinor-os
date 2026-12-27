"""FG68 — les colonnes du calendrier des interventions : une par technicien,
puis une par équipe nommée, puis « Non assigné »."""
from datetime import date

from . import nom_client

NON_ASSIGNE = 'Non assigné'


def _colonne(interv):
    """``(technicien, equipe)`` : le technicien d'abord ; sans lui, l'équipe
    nommée (delta 9, D5 : sa pose tombait sous « Non assigné ») ; sinon rien."""
    if interv.technicien_id is not None:
        nom = nom_client.nom_personne(interv.technicien) or str(interv.technicien_id)
        return {'id': interv.technicien_id, 'nom': nom}, None
    if interv.equipe_ref_id is not None:
        nom = interv.equipe_ref.nom
        return {'id': None, 'nom': nom}, {'id': interv.equipe_ref_id, 'nom': nom}
    return {'id': None, 'nom': NON_ASSIGNE}, None


def colonnes_du_calendrier(interventions, rang_priorite):
    """``[(technicien, equipe, interventions)]``, techniciens par nom, puis
    équipes par nom, puis « Non assigné ». XFSM4 — dans une colonne, la priorité
    (urgente d'abord) puis la date. Aucune requête : ``technicien`` et
    ``equipe_ref`` sont déjà lus."""
    colonnes = {}
    for interv in interventions:
        cle = (interv.technicien_id, None if interv.technicien_id else interv.equipe_ref_id)
        colonnes.setdefault(cle, (*_colonne(interv), []))[2].append(interv)
    for _technicien, _equipe, siennes in colonnes.values():
        siennes.sort(key=lambda iv: (rang_priorite.get(iv.priorite, 2), iv.date_prevue or date.min))
    return sorted(colonnes.values(), key=lambda c: (c[0]['id'] is None, c[1] is None, c[0]['nom']))
