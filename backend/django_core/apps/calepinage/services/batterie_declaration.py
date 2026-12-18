"""ACAL786 — les réglages de SECOURS et de COMMANDE de la batterie, admis.

La simulation (``etapes/batterie.py::_bloc_batterie_dispatch``, CALX268 et
CALX270) lit déjà ``appareils``, ``duree_secours_h``, ``fenetres``,
``part_effacable_pct`` et ``plafond_effacable_kw`` ; l'enregistrement de
l'entrée électrique les refusait (``CLES_BATTERIE``, ACAL166) : aucun écran
ne pouvait les poser. Ce module porte la liste des clés admises (relue par
``services/electrique.py`` et ``services/validation_batterie.py``) et juge
ces cinq-là avec les RÈGLES MÊMES du calcul (``services/batterie.py``),
jamais une copie : un refus du calcul devient un refus d'enregistrement
nommé ``batterie.<champ>``.
"""
from __future__ import annotations

__all__ = ['CLES_BATTERIE', 'CLES_SECOURS_ET_COMMANDE',
           'refus_secours', 'valider_secours']

#: ACAL786 — les cinq clés de secours (CALX270) et de commande (CALX268).
CLES_SECOURS_ET_COMMANDE = ('appareils', 'duree_secours_h', 'fenetres',
                            'part_effacable_pct', 'plafond_effacable_kw',
                            'coupures')

#: ACAL166 — les clés d'une déclaration de batterie, et AUCUNE autre : ce sont
#: celles que lit l'étape ``services/etapes/batterie.py``.
CLES_BATTERIE = ('produit', 'packs', 'strategie', 'couplage', 'onduleur_ref',
                 'seuil_effacement_kw', 'heures_charge', 'heures_decharge',
                 'reserve_backup_kwh', 'motivation',
                 'etat_initial_kwh') + CLES_SECOURS_ET_COMMANDE

MOTIF_RESERVE_EN_DOUBLE = (
    'Une réserve de secours nue (« reserve_backup_kwh ») et des appareils '
    'secourus sont déclarés : la réserve se saisit d’une seule façon, '
    'jamais les deux.')


#: ACAL796 — les trois champs d'une coupure de réseau déclarée et leur plage
#: (une heure du jour : 0 à 23 ; un nombre et une durée : entiers d'au moins
#: 1). Aucune valeur par défaut : un champ absent est refusé.
CHAMPS_COUPURES = (('nombre_par_an', 1, None), ('duree_h', 1, None),
                   ('heure_debut', 0, 23))


def _valider_coupures(coupures):
    """ACAL796 — ``batterie.coupures`` : ``{nombre_par_an, duree_h,
    heure_debut}`` (entiers), ``None`` efface. Rend ``[(champ, motif)]`` :
    chaque champ faux ou manquant est refusé sous ``batterie.coupures.<champ>``
    (jamais de défaut), TOUS ensemble (ACAL2094) ; ``[]`` si tout est admis."""
    if coupures is None:
        return []
    if not isinstance(coupures, dict):
        return [('batterie.coupures', "« coupures » doit être un objet "
                 "{nombre_par_an, duree_h, heure_debut} ou null.")]
    inconnu = sorted(set(coupures) - {nom for nom, _, _ in CHAMPS_COUPURES})
    if inconnu:
        return [('batterie.coupures.%s' % inconnu[0],
                 "Champ de coupure inconnu : « %s »." % inconnu[0])]
    refus = []
    for nom, minimum, maximum in CHAMPS_COUPURES:
        valeur = coupures.get(nom)
        if (isinstance(valeur, bool) or not isinstance(valeur, int)
                or valeur < minimum
                or (maximum is not None and valeur > maximum)):
            plage = ('un entier de %d à %d' % (minimum, maximum)
                     if maximum is not None
                     else 'un entier supérieur ou égal à %d' % minimum)
            refus.append(('batterie.coupures.%s' % nom,
                          "« %s » : saisissez %s (reçu : « %s »)."
                          % (nom, plage, valeur)))
    return refus


_GRANDEURS_APPAREIL = ('puissance_continue_kw', 'puissance_pointe_kw', 'quantite')


def refus_secours(appareils, duree_h):
    """ACAL2094 — TOUS les refus d'une déclaration de secours (la durée, puis chaque grandeur de chaque appareil, dans
    l'ordre de l'écran), ``[]`` si tout est saisi. Puissance vide : « à saisir » ; ≤ 0 : « doit être positive »."""
    from .batterie import StrategieInvalide, _nombre, _texte
    from .rapport import nombre_entier_si_rond as _fr
    from .valeurs import MOTIF_POSITIVE
    duree = _nombre(duree_h)
    refus = [] if duree is not None and duree > 0 else [StrategieInvalide(
        'La durée de coupure à tenir est à saisir, en heures : sans elle, aucune réserve ne se déduit des appareils.',
        champ='duree_h')]
    if not isinstance(appareils, (list, tuple)) or not appareils:
        return refus + [StrategieInvalide('Aucun appareil secouru n’est déclaré : la réserve se déduit des appareils '
                                          'que la batterie doit réellement tenir.', champ='appareils')]
    for rang, appareil in enumerate(appareils):
        ici = f'appareils[{rang}]'
        if not isinstance(appareil, dict):
            refus.append(StrategieInvalide(f'L’appareil n° {rang + 1} n’est pas lisible (reçu : {appareil!r}).',
                                           champ=ici))
            continue
        nom = _texte(appareil.get('nom'))
        qui = f'« {nom} »' if nom else f'L’appareil n° {rang + 1}'
        continu, pointe, quantite = (_nombre(appareil.get(cle)) for cle in _GRANDEURS_APPAREIL)
        if continu is None or continu <= 0:
            refus.append(StrategieInvalide(f'{qui} : la puissance en marche (kW) ' + (
                'est à saisir — elle se lit sur la plaque de l’appareil.' if continu is None else MOTIF_POSITIVE),
                champ=f'{ici}.puissance_continue_kw'))
        if pointe is None:
            refus.append(StrategieInvalide(f'{qui} : la puissance au démarrage (pointe, kW) est à saisir — '
                                           'aucun facteur de pointe n’est supposé.',
                                           champ=f'{ici}.puissance_pointe_kw'))
        elif (continu or 0) > 0 and pointe < continu:
            refus.append(StrategieInvalide(f'{qui} : la puissance au démarrage ({_fr(pointe)} kW) ne peut pas être '
                                           f'inférieure à la puissance en marche ({_fr(continu)} kW).',
                                           champ=f'{ici}.puissance_pointe_kw', etat=True))
        if quantite is None or quantite <= 0:
            refus.append(StrategieInvalide(f'{qui} : la quantité secourue est à saisir.', champ=f'{ici}.quantite'))
    return refus


def _refus_du_secours(saisie):
    """ACAL2094 — TOUS les refus des cinq clés, ``{champ: (motif, etat)}``
    dans l'ordre de l'écran ; ``{}`` quand la saisie est admise.

    Rejoue ``refus_secours`` (appareils + durée), ``_fenetres`` (fenêtres de
    la commande horaire, avec les listes d'heures posées à côté) et
    ``_part_effacable`` ; leur ``champ`` devient ``batterie.<champ>``
    (``duree_h`` du calcul se saisit ``duree_secours_h``). Un champ faux ne
    cache plus les autres (rejeu du lot 41 : seule la durée était rendue).
    """
    if not isinstance(saisie, dict):
        return {}
    from .batterie import (
        StrategieInvalide, _fenetres, _part_effacable,
    )

    refus = {champ: (motif, False)
             for champ, motif in _valider_coupures(saisie.get('coupures'))}
    du_calcul = []
    if saisie.get('appareils') is not None:
        if saisie.get('reserve_backup_kwh') not in (None, ''):
            du_calcul.append(StrategieInvalide(MOTIF_RESERVE_EN_DOUBLE,
                                               champ='reserve_backup_kwh'))
        du_calcul += refus_secours(saisie.get('appareils'),
                                   saisie.get('duree_secours_h'))
    juges = [lambda: _part_effacable(saisie.get('part_effacable_pct'),
                                     saisie.get('plafond_effacable_kw'))]
    if saisie.get('fenetres') is not None:
        juges.insert(0, lambda: _fenetres(saisie.get('fenetres'),
                                          saisie.get('heures_charge'),
                                          saisie.get('heures_decharge')))
    for juger in juges:
        try:
            juger()
        except StrategieInvalide as un_refus:
            du_calcul.append(un_refus)
    for un_refus in du_calcul:
        champ = ('duree_secours_h' if un_refus.champ == 'duree_h'
                 else un_refus.champ)
        refus.setdefault('batterie.%s' % champ,
                         (un_refus.motif, getattr(un_refus, 'etat', False)))
    return refus


def valider_secours(saisie):
    """ACAL786 — la forme des cinq clés, refusée en NOMMANT le champ.

    Lève ``EntreeInvalide`` sur le PREMIER champ de :func:`_refus_du_secours`
    (``champ``, phrase : la forme lue jusqu'ici) et porte TOUS les refus dans
    ``refus`` ``{champ: phrase}`` (ACAL2094). Règle d'état (409) seulement si
    chaque refus en est une : une faute de forme reste un 400. La forme
    d'objet et les clés inconnues sont jugées avant, par ``valider_batterie``.
    """
    refus = _refus_du_secours(saisie)
    if not refus:
        return
    from .electrique import EntreeInvalide

    champ, (motif, _) = next(iter(refus.items()))
    raise EntreeInvalide(motif, champ=champ,
                         etat=all(etat for _, etat in refus.values()),
                         refus={c: m for c, (m, _) in refus.items()})
