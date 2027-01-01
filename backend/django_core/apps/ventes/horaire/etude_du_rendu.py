"""L93F-18 — l'étude horaire que LIT un rendu décrit toujours les lignes du devis.

L'enregistrement d'un devis écrit les lignes, puis refait ses études hors transaction (jusqu'à 30 s).
Entre les deux, l'étude rangée décrit encore l'installation d'AVANT : le moteur la refusait et servait
un forfait à sa place (4 575 MAD/an, puis 7 736 sans aucun geste), et un devis envoyé à cet instant
gardait ce forfait. Le rendu d'un BROUILLON refait donc le calcul en mémoire, par la fonction même qui
le rangera ; l'envoi le range. Un devis envoyé ou signé n'est jamais recalculé ici."""
from __future__ import annotations

import logging

logger = logging.getLogger('apps.ventes.etude_horaire')

CLE, CLE_SANS = 'etude_horaire', 'etude_horaire_sans'


def bloc_de_cette_composition(devis, bloc, kwc):
    """Vrai quand ``bloc`` a été calculé pour ce kWc (tolérance du moteur) et la batterie des lignes."""
    from apps.ventes.horaire.batterie_lignes import capacite_batterie_du_devis
    from apps.ventes.quote_engine.pricing import _HORAIRE_TOLERANCE_KWC
    if not isinstance(bloc, dict) or not kwc:
        return False
    kwc_bloc = float(bloc.get('kwc') or 0)
    if kwc_bloc <= 0 or abs(kwc_bloc - float(kwc)) / float(kwc) > _HORAIRE_TOLERANCE_KWC:
        return False
    actuelle, rangee = capacite_batterie_du_devis(devis), bloc.get('batterie_kwh_utile')
    if actuelle is None or rangee is None:
        return actuelle is None and rangee is None
    return abs(float(actuelle) - float(rangee)) <= 0.05


def _hors_champ(devis, etude):
    return (getattr(devis, 'pk', None) is None or getattr(devis, 'statut', None) != 'brouillon'
            or (getattr(devis, 'mode_installation', None) or '').strip().lower() != 'residentiel'
            or not isinstance((etude or {}).get(CLE), dict))


def lignes_changees_depuis_l_etude(devis):
    """À l'envoi : l'étude rangée décrit-elle une autre composition ? Un doute ne bloque jamais un envoi."""
    try:
        return composition_changee(devis) is not None
    except Exception:  # noqa: BLE001 — l'envoi suit son chemin d'avant (D-ENF22-BLE001)
        logger.warning('composition non comparée (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return False


def composition_changee(devis, etude=None):
    """``(kwc, kwc_sans)`` quand l'étude rangée d'un brouillon résidentiel décrit d'autres panneaux ou
    une autre batterie que ses lignes ; ``None`` sinon (ou sans étude rangée : rien à corriger)."""
    from apps.ventes.conception.etudes_lignes import puissances_des_lignes
    from apps.ventes.domain.etudes import puissances_etude_horaire
    du_rendu = etude is not None
    etude = getattr(devis, 'etude_params', None) if etude is None else etude
    if _hors_champ(devis, etude):
        return None
    # Au rendu, les lignes que le document vient de charger servent : pas une requête de plus par devis de la liste.
    chargees = getattr(devis, '_prefetched_objects_cache', {}).get('lignes') if du_rendu else None
    kwc, kwc_sans = (puissances_etude_horaire(devis) if chargees is None
                     else puissances_des_lignes(devis, list(chargees)))
    if not kwc:
        return None
    a_jour = (bloc_de_cette_composition(devis, etude[CLE], kwc)
              and (bloc_de_cette_composition(devis, etude.get(CLE_SANS), kwc_sans) if kwc_sans
                   else CLE_SANS not in etude))
    return None if a_jour else (kwc, kwc_sans)


def etude_du_rendu(devis, etude):
    """``etude`` telle quelle, ou sa copie aux blocs horaires refaits sur les lignes d'aujourd'hui.
    N'écrit rien ; un calcul impossible garde l'étude reçue. Ne lève jamais."""
    from apps.ventes.conception.etudes_lignes import blocs_horaires_des_lignes
    try:
        puissances = composition_changee(devis, etude)
        if puissances is None:
            return etude
        bloc, bloc_sans = blocs_horaires_des_lignes(devis, kwc=puissances[0], kwc_sans=puissances[1])
        if bloc is None:
            return etude
        refaite = {cle: valeur for cle, valeur in etude.items() if cle != CLE_SANS}
        refaite[CLE] = bloc
        if bloc_sans is not None:
            refaite[CLE_SANS] = bloc_sans
        return refaite
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — un rendu ne casse jamais sur l'étude (D-ENF22-BLE001)
        logger.warning('étude du rendu non refaite (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return etude


#: Les chiffres d'argent de chaque option, tels que ``build_quote_data`` les nomme.
CLES_ARGENT = {
    'sans': ('eco_s_ann', 'eco_s_monthly', 'roi_s', 'cashflow_sans', 'net_gain_sans', 'facture_avec_solaire_s'),
    'avec': ('eco_a_ann', 'eco_a_monthly', 'eco_a_cumul', 'roi_a', 'cashflow_avec', 'net_gain_avec',
             'facture_avec_solaire_a')}


def garde_ce_qui_est_signe(devis):
    """Règle du fondateur (21/12/2026) — un devis ENVOYÉ se corrige à la réimpression, un devis SIGNÉ (accepté, avec
    ou sans signature électronique) redonne exactement ce que le client a signé. L'UNIQUE porte des correctifs du lot
    93 au rendu : économie d'une étude périmée (L93F-18), production de chaque option (L93F-19)."""
    return getattr(devis, 'statut', None) == 'accepte'


def options_a_etude_perimee(devis, modeles):
    """L93F-18 — les options dont l'économie vient du modèle de repli PARCE QUE l'étude rangée décrit une autre
    puissance (``modeles`` : ``{'sans': …, 'avec': …}``). Aucun chiffre plutôt qu'un chiffre faux ; un devis
    signé garde ce que le client a signé."""
    if (garde_ce_qui_est_signe(devis) or not {'estimation', 'factures'} & set(modeles.values())
            or (getattr(devis, 'mode_installation', None) or '').strip().lower() != 'residentiel'
            or not isinstance((getattr(devis, 'etude_params', None) or {}).get(CLE), dict)):
        return ()
    from apps.ventes.domain.etudes import blocs_horaires_perimes
    perimes = {cle for cle, _bloc, _attendu in blocs_horaires_perimes(devis)}
    deux = CLE_SANS in perimes or CLE_SANS in devis.etude_params  # sinon UNE étude décrit les deux options
    return tuple(option for option, modele in modeles.items() if modele in ('estimation', 'factures') and (
        CLE_SANS if deux and option == 'sans' else CLE) in perimes)


def retirer_economies_perimees(devis, donnees):
    """Met à ``None`` l'argent de ces options dans ``donnees`` (données servies, page du client) et le rend."""
    modeles = {option: donnees.get('savings_model_' + option) for option in CLES_ARGENT}
    for option in options_a_etude_perimee(devis, modeles) if all(modeles.values()) else ():
        donnees.update({cle: None for cle in CLES_ARGENT[option] if cle in donnees})
    return donnees


def productions_du_rendu(devis, affiche, data):
    """L93F-16 — ``{'sans': kWh, 'avec': kWh}`` (deux options) ou ``{'unique': kWh}`` : la production annuelle que le
    PDF de ce devis imprime, lue sur ``data`` (``build_quote_data``), jamais recalculée. ``None`` sans rendu, en
    pompage, ou quand rien n'est chiffré."""
    if not data or getattr(devis, 'mode_installation', None) == 'agricole':
        return None
    cles = {'sans': 'prod_kwh_sans', 'avec': 'prod_kwh_avec'} if affiche.get('nb_options') == 2 else {
        'unique': 'prod_kwh'}
    lues = {option: data.get(cle) for option, cle in cles.items()}
    return {option: round(float(kwh)) for option, kwh in lues.items()} if all(lues.values()) else None
