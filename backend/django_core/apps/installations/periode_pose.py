"""LA période de pose d'un chantier, composée une seule fois : lue par l'en-tête
de la fiche (``entete_chantier.equipe_pose``), la frise, la Réception et ce que
voit le client (aperçu et page publique, ``suivi_client``).

Trois situations, dans l'ordre du chantier :
- pose à venir ou sans fait réel : la date de pose fixée (``date_de_pose``) et
  sa fin prévue (``fin_de_pose``) ;
- pose commencée (« En cours » avec un fait réel) : son début réel, sa fin prévue ;
- pose FINIE (installé, réceptionné, clôturé) avec un fait réel : le premier et
  le dernier jour RÉELLEMENT faits (``selectors_lot.jours_reels_de_pose``), dits
  en toutes lettres dans ``periode`` : « pose du 10 au 12 déc. »."""
from .models import Installation

_ORDRE = list(Installation.STATUT_ORDER)


def rang_du_statut(chantier):
    statut = Installation.canonical_statut(chantier.statut)
    return _ORDRE.index(statut) if statut in _ORDRE else 0


def pose_finie(chantier):
    """Le chantier est « Installé » ou plus loin."""
    return rang_du_statut(chantier) >= _ORDRE.index(Installation.Statut.INSTALLE)


def phrase_de_periode(debut, fin):
    """« pose du 10 au 12 déc. », « pose du 30 nov. au 2 déc. », « pose le 12 déc. »."""
    from .entete_chantier import _jour
    if fin is None or fin == debut:
        return f'pose le {_jour(debut)}'
    meme_mois = (debut.year, debut.month) == (fin.year, fin.month)
    return f'pose du {debut.day if meme_mois else _jour(debut)} au {_jour(fin)}'


def periode_de_pose(chantier):
    """``{debut, fin, faite, periode, en_cours}`` : ``debut`` / ``fin`` = dates
    ou ``None`` ; ``faite`` = les deux sont des jours réellement faits ;
    ``periode`` = la phrase, ``None`` tant que la pose n'est pas finie ;
    ``en_cours`` = ``carte_chantier.pose_commencee``. Sans dernier jour connu
    (le seul journal date le début), la fin est le jour de fin de pose
    enregistré (``date_pose_reelle``), jamais une fin seulement prévue."""
    from .carte_chantier import date_de_pose_dite, pose_commencee
    from .date_de_pose import date_de_pose, fin_de_pose
    if pose_finie(chantier):
        from .selectors_lot import jours_reels_de_pose
        debut, fin = jours_reels_de_pose(
            chantier.company_id, [chantier.pk]).get(chantier.pk, (None, None))
        if debut is not None:
            posee = chantier.date_pose_reelle
            if fin is None and posee and posee >= debut:
                fin = posee
            return {'debut': debut, 'fin': fin, 'faite': True, 'en_cours': {},
                    'periode': phrase_de_periode(debut, fin)}
    en_cours = pose_commencee(chantier)
    debut = date_de_pose_dite({**en_cours, 'date': date_de_pose(chantier)})
    return {'debut': debut, 'fin': fin_de_pose(chantier, debut), 'faite': False,
            'en_cours': en_cours, 'periode': None}
