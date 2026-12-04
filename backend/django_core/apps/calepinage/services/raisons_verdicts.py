"""T4-X9-002 — la RAISON courte d'un contrôle électrique échoué, dite à un commercial.

Le verdict détaillé (``electrique._verdict``) garde son libellé technique — le NOM du contrôle,
la condition à tenir (« Courant par entrée MPPT sous le courant admissible ») — et son détail
mesuré, que l'installateur lit. Collés dans la liste « Onduleur » (« … sous le courant
admissible (18,6 A au-dessus de la borne de fiche 18,0 A) »), ils se contredisaient. La raison
dit le FAIT et son SENS en une phrase, sans sigle : elle est servie sous la clé ``raison`` du
verdict (``None`` quand le contrôle passe ou n'est pas vérifiable).
"""
from __future__ import annotations

#: ``code -> (ce qui est mesuré, ce que l'onduleur admet)``, pour un dépassement par le HAUT
#: (``sens == 'sous'`` : la valeur devait rester sous la borne) puis par le BAS.
_RAISONS = {
    'courant_par_entree_mppt': (
        'le courant des panneaux ({v}) dépasse ce qu’une entrée de cet onduleur accepte ({b})', None),
    'voc_cold_under_vmax': (
        'par grand froid, la tension des panneaux ({v}) dépasse ce que cet onduleur supporte ({b})', None),
    'vmp_cold_under_mppt_max': (
        'par froid, la tension des panneaux ({v}) dépasse la plage de travail de cet onduleur ({b})', None),
    'vmp_hot_over_mppt_min': (
        None, 'par forte chaleur, la tension des panneaux ({v}) tombe sous la plage de travail de cet onduleur ({b})'),
}


#: Lot 11 - la grandeur de courant réellement comparée (en mots, sans sigle) :
#: le verdict compare tantôt l'Isc (publié dépassé), tantôt l'Imp.
GRANDEURS_COURANT = {'isc': 'de court-circuit des panneaux', 'imp': 'de fonctionnement des panneaux'}


def _raison_du_verdict(code, valeur, borne, sens, unite, grandeur=None):
    """La phrase du dépassement de ``code`` (``valeur`` contre ``borne``, en ``unite``), ou
    ``None`` pour un code sans phrase ou un sens inattendu."""
    from core.electrique.types import fr

    haut, bas = _RAISONS.get(code, (None, None))
    modele = haut if sens == 'sous' else bas
    if modele is None:
        return None
    phrase = modele.format(v='%s %s' % (fr(valeur, 1), unite), b='%s %s' % (fr(borne, 1), unite))
    if code == 'courant_par_entree_mppt' and grandeur in GRANDEURS_COURANT:
        phrase = phrase.replace('le courant des panneaux', 'le courant ' + GRANDEURS_COURANT[grandeur], 1)
    return phrase


def textes_du_verdict(code, valeur, borne, sens, unite, conforme, grandeur=None):
    """``{detail, raison}`` d'un verdict à borne publiée : le détail mesuré que lit l'installateur
    (phrase d'avant, inchangée) et la raison courte (``None`` quand le contrôle passe). Vit ici :
    ``electrique.py`` (plus de 2 000 lignes) ne grossit pas."""
    from core.electrique.types import fr

    mesure, borne_dite = '%s %s' % (fr(valeur, 1), unite), '%s %s' % (fr(borne, 1), unite)
    detail = ('%s %s %s' % (mesure, 'sous' if sens == 'sous' else 'au-dessus de', borne_dite) if conforme
              else '%s %s la borne de fiche %s' % (mesure, 'au-dessus de' if sens == 'sous' else 'sous', borne_dite))
    raison = None if conforme else _raison_du_verdict(code, valeur, borne, sens, unite, grandeur)
    return {'detail': detail, 'raison': raison}
