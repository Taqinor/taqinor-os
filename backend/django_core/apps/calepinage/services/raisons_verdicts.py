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
    'vmp_hot_over_demarrage': (  # D-ACAL-422
        None, 'par forte chaleur, la tension des panneaux ({v}) reste sous la tension de démarrage de cet onduleur '
              '({b}) : il risque de ne pas démarrer'),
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


#: Phrase DÉTAIL (celle que lit l'installateur) : ``code -> (ce qui est mesuré, article et nom de la borne,
#: le défaut quand ce n'est pas conforme, ce qu'il faut faire)``. Une ligne pour chaque verdict à borne publiée.
_DETAILS = {
    'courant_par_entree_mppt': (
        'Courant des panneaux dans une entrée de l’onduleur', ('le', 'courant admissible d’une entrée'),
        'le courant est trop élevé',
        'revoir les chaînes ou choisir un onduleur dont l’entrée admet plus de courant'),
    'voc_cold_under_vmax': (
        'Chaîne la plus longue par grand froid{t}', ('la', 'tension maximale de l’onduleur'),
        'la tension est trop élevée',
        'retirer des panneaux de la chaîne ou choisir un onduleur qui supporte plus de tension'),
    'vmp_cold_under_mppt_max': (
        'Chaîne la plus longue par froid{t}', ('le', 'haut de la plage MPPT de l’onduleur'),
        'la tension est trop élevée',
        'retirer des panneaux de la chaîne ou choisir un onduleur dont la plage monte plus haut'),
    'vmp_hot_over_mppt_min': (
        'Chaîne la plus courte par forte chaleur{t}', ('le', 'bas de la plage MPPT de l’onduleur'),
        'la tension est trop basse',
        'ajouter des panneaux à la chaîne ou choisir un onduleur dont la plage commence plus bas'),
    'vmp_hot_over_demarrage': (
        'Chaîne la plus courte par forte chaleur{t}', ('la', 'tension de démarrage de l’onduleur'),
        'la tension est trop basse, l’onduleur risque de ne pas démarrer',
        'ajouter des panneaux à la chaîne ou choisir un onduleur qui démarre plus bas'),
}


def _detail_du_verdict(code, valeur, borne, sens, unite, conforme, grandeur):
    """Le détail d'un verdict en une phrase : ce qui est mesuré (la chaîne ; la température, que seul l'appelant
    connaît, est insérée AVANT la valeur par ``pret_a_envoyer._avec_temperature``), la valeur,
    la borne NOMMÉE, puis le verdict en clair ; non conforme, ce qui ne va pas et quoi faire. ``None`` pour un code
    sans phrase (l'ancienne forme « valeur au-dessus de borne » reste alors servie)."""
    from core.electrique.types import fr

    ligne = _DETAILS.get(code)
    if ligne is None:
        return None
    sujet, (article, nom), defaut, geste = ligne
    if code == 'courant_par_entree_mppt' and grandeur in GRANDEURS_COURANT:
        sujet = sujet.replace('Courant des panneaux', 'Courant ' + GRANDEURS_COURANT[grandeur], 1)
    dessus = (sens != 'sous') == bool(conforme)  # la valeur est-elle au-dessus de la borne ?
    if dessus:
        position = ('au-dessus du ' if article == 'le' else 'au-dessus de la ') + nom
    else:
        position = ('sous le ' if article == 'le' else 'sous la ') + nom
    phrase = '%s : %s %s, %s (%s %s).' % (sujet.replace('{t}', ''), fr(valeur, 1), unite, position, fr(borne, 1), unite)
    if conforme:
        return phrase + ' Conforme.'
    return '%s Non conforme : %s. À faire : %s.' % (phrase, defaut, geste)


def textes_du_verdict(code, valeur, borne, sens, unite, conforme, grandeur=None):
    """``{detail, raison}`` d'un verdict à borne publiée : le détail mesuré que lit l'installateur
    (une phrase en clair : quoi, la valeur, la borne nommée, le verdict) et la raison courte
    (``None`` quand le contrôle passe). Vit ici :
    ``electrique.py`` (plus de 2 000 lignes) ne grossit pas."""
    from core.electrique.types import fr

    mesure, borne_dite = '%s %s' % (fr(valeur, 1), unite), '%s %s' % (fr(borne, 1), unite)
    detail = _detail_du_verdict(code, valeur, borne, sens, unite, conforme, grandeur)
    if detail is None:  # code sans phrase décidée : la forme d'avant
        detail = ('%s %s %s' % (mesure, 'sous' if sens == 'sous' else 'au-dessus de', borne_dite) if conforme
                  else '%s %s la borne de fiche %s' % (
                      mesure, 'au-dessus de' if sens == 'sous' else 'sous', borne_dite))
    raison = None if conforme else _raison_du_verdict(code, valeur, borne, sens, unite, grandeur)
    return {'detail': detail, 'raison': raison}
