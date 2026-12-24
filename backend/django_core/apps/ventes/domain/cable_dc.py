"""Le métré de câble solaire DC d'un devis existant : la règle de la composition
(60 m par paire d'entrées MPPT utilisée), relue sur les lignes réellement vendues.

La resynchronisation comptait 60 m par palier de 5 kWc pendant que la composition
comptait par paires : un panneau retiré puis remis ne rendait pas le même total.

La longueur de liaison DC du calepinage lié (tracée ou saisie à l'étape Électrique)
remplace les 30 m par sens de cette règle ; sans elle, la règle de départ reste.
"""
from contextlib import contextmanager
from decimal import Decimal

from .catalogue import (
    LONGUEUR_DC_INHABITUELLE_M, _arrondi_js, _est_au_metre, _is_cable_dc, _is_hybrid_inverter,
    _is_offgrid_inverter, _is_panel, _is_reseau_inverter, avertissements_de_longueur_dc, en_metres,
    metre_cable_dc, metre_cable_dc_par_paires)

#: Début des phrases d'écart de câble : ``brouillon_production_a_reprendre`` les reconnaît.
DEBUT_ECART_CABLE = 'Câble DC'

#: Dite à la place d'une écriture : le métré change le prix, il attend l'aperçu confirmé.
PHRASE_CABLE_A_CONFIRMER = (
    'Le câble DC du devis n’a pas été changé : ouvrez l’aperçu de la mise à jour et confirmez-le.')


#: Dite quand la mise à jour entière attend l'aperçu (:func:`attente_de_l_apercu`).
PHRASE_RIEN_SANS_APERCU = (
    'Rien n’a été écrit au devis : ouvrez l’aperçu de la mise à jour et confirmez-le.')


def _suit_les_paires(devis):
    """Un brouillon aux règles du 27/10/2026 ou plus récentes ; un devis envoyé, accepté ou né avant garde
    ce qu'il porte."""
    from .regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins

    return devis.statut == 'brouillon' and regles_au_moins(devis, REGLES_CORRIGEES_2710)


def longueur_dc_du_calepinage(devis, layout=None):
    """La longueur de liaison DC (aller simple, en mètres) que retient le calepinage lié, quel que soit le
    statut du devis ; ``None`` sans longueur ou sans calepinage."""
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    return (longueurs_de_cable_du_devis(devis, layout) or {}).get('dc_m')


def liaison_dc_du_devis(devis, layout=None, source=None):
    """``{'dc_m': float | None}`` : la longueur de liaison DC (aller simple) du calepinage lié ; ``None``
    quand ce devis n'a pas à la suivre (:func:`_suit_les_paires`) ou n'a pas de calepinage lié. ``source`` : le
    devis dont ``devis`` est une copie sans calepinage, quel que soit son statut."""
    if not _suit_les_paires(devis):
        return None
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    longueurs = longueurs_de_cable_du_devis(source or devis, layout)
    return None if longueurs is None else {'dc_m': longueurs.get('dc_m')}


def liaison_a_porter(devis, layout=None):
    """La liaison que lit la resynchronisation : celle du brouillon (:func:`liaison_dc_du_devis`), ou celle d'un
    devis déjà parti dont le calepinage lié change les PANNEAUX. ``si_panneaux`` : tant qu'ils ne changent pas, ce
    devis garde le câble qu'il porte et rien n'en est dit."""
    from .regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins

    if _suit_les_paires(devis) or not regles_au_moins(devis, REGLES_CORRIGEES_2710):
        return liaison_dc_du_devis(devis, layout)
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    longueurs = longueurs_de_cable_du_devis(devis, layout)
    return None if longueurs is None else {'dc_m': longueurs.get('dc_m'), 'si_panneaux': True}


#: L'entrée INTERNE de ``Devis.clauses_appliquees`` qui porte la longueur de liaison DC d'un devis parti
#: (``domain.envoi.TYPES_GELS_INTERNES`` : jamais imprimée, jamais copiée sur une autre version).
TYPE_LONGUEUR_CABLE_VENDUE = 'longueur_cable_vendue'


def pose_du_cable(devis):
    """Ce qu'une composition faite pour ce devis à un AUTRE compte de panneaux que sa pose garde de sa liaison DC :
    la longueur seule (``pose_cablee`` d'une composition : sans compte de panneaux, la pose ne juge pas le couple).
    Un brouillon lit son calepinage ; un devis parti garde la longueur VENDUE (:func:`longueur_vendue`), quoi que
    devienne le calepinage. ``None`` sans longueur, ou pour un devis aux règles d'avant le 27/10/2026."""
    longueur = ((liaison_a_porter(devis) or {}).get('dc_m') if devis.statut == 'brouillon'
                else longueur_vendue(devis))
    return None if longueur is None else {'longueur_dc_m': longueur}


def longueur_vendue(devis):
    """La longueur de liaison DC à laquelle un devis PARTI a été chiffré, ``None`` pour la règle de départ : celle
    rangée à l'envoi (:func:`ranger_longueur_vendue`). Un devis envoyé sans elle montrait ses cartes à la règle de
    départ, et les garde ; seul un devis parti sans aucun gel d'envoi la relit sur sa ligne de câble."""
    from .reglages_figes_lecture import TYPE_REGLAGES_FIGES

    entrees = {c.get('type'): c for c in (getattr(devis, 'clauses_appliquees', None) or [])
               if isinstance(c, dict)}
    if TYPE_LONGUEUR_CABLE_VENDUE in entrees:
        return entrees[TYPE_LONGUEUR_CABLE_VENDUE].get('dc_m')
    return None if TYPE_REGLAGES_FIGES in entrees else _longueur_de_la_ligne(devis)


def longueur_a_ranger(devis):
    """La longueur qui chiffre le câble d'un devis au moment où il PART : celle du calepinage quand la ligne la suit
    (ou que le vendeur en a tapé les mètres), celle de la ligne quand le brouillon n'avait pas encore suivi son
    calepinage."""
    longueur = (pose_du_cable(devis) or {}).get('longueur_dc_m')
    if devis.statut != 'brouillon' or not _ecarts_de_la_ligne(devis, longueur):
        return longueur
    return _longueur_de_la_ligne(devis)


def _ecarts_de_la_ligne(devis, longueur):
    """:func:`ecarts_du_cable` des lignes de ce devis avec ``longueur`` mètres par sens (``None`` : la règle de
    départ), à ses propres panneaux ; ``[]`` pour un devis sans calepinage ou aux règles d'avant le 27/10/2026."""
    from apps.ventes.conception.porte_calepinage import longueurs_de_cable_du_devis

    from .lignes import _classe_ligne, _lignes_produit
    from .regles_calcul import REGLES_CORRIGEES_2710, regles_au_moins
    from .resynchronisation import _kwc_des_panneaux
    from .variantes_taille import _watt_du_panneau

    if not regles_au_moins(devis, REGLES_CORRIGEES_2710) or longueurs_de_cable_du_devis(devis) is None:
        return []
    lignes = _lignes_produit(devis)
    panneaux = [li for li in lignes if _classe_ligne(li, _is_panel)]
    if not panneaux:
        return []
    nb, nb_avec = _comptes_par_option(lignes)
    return ecarts_du_cable(devis, lignes, {'dc_m': longueur}, nb=nb, nb_avec=nb_avec,
                           kwc=_kwc_des_panneaux(nb, _watt_du_panneau(devis, panneaux)))


def _longueur_de_la_ligne(devis):
    """La longueur que disent les mètres de câble du devis, au mètre supérieur ; ``None`` à la règle de départ, sur
    une quantité tapée, ou quand les mètres ne tombent pas juste."""
    longueurs = {Decimal(30) * au_devis / Decimal(str(depart))
                 for _variante, au_devis, depart in _ecarts_de_la_ligne(devis, None) if depart}
    if len(longueurs) != 1:
        return None
    longueur = longueurs.pop()
    return float(longueur) if longueur > 0 and longueur == int(longueur) else None


def ranger_longueur_vendue(devis, longueur):
    """Range sur un devis qui PART (``domain.envoi.geler_document_engage``), ou dont le câble vient d'être corrigé
    sur place, la longueur de liaison DC qui le chiffre. ``None`` : la règle de départ, aucune entrée."""
    base = list(getattr(devis, 'clauses_appliquees', None) or [])
    cible = [c for c in base if not (isinstance(c, dict) and c.get('type') == TYPE_LONGUEUR_CABLE_VENDUE)]
    if longueur is not None:
        cible.append({'type': TYPE_LONGUEUR_CABLE_VENDUE, 'dc_m': longueur})
    if cible != base:
        devis.clauses_appliquees = cible
        devis.save(update_fields=['clauses_appliquees'])


def refus_sur_place(devis):
    """Pourquoi un geste de Ventes (appliquer une taille, reprendre les valeurs du lead, assistant) ne recompose pas
    ce devis sur place, sinon ``None`` : il est parti chez le client, et une longueur de câble (celle de son
    calepinage, ou celle à laquelle il a été vendu) donne un autre métré que la règle de départ. Sans longueur
    tracée, ou au câble tapé à la main, la correction sur place reste permise. La nouvelle version, elle, relit le
    calepinage (:func:`_ce_que_lit_la_nouvelle_version`). Le statut est lu, jamais écrit."""
    if devis.statut == 'brouillon':
        return None
    from .lignes import _lignes_produit

    depart = metre_cable_dc_par_paires(1)
    liaison, vendue = liaison_a_porter(devis), longueur_vendue(devis)
    if all(metre_cable_dc_par_paires(1, longueur) == depart for longueur in ((liaison or {}).get('dc_m'), vendue)) \
            or not _cables_suivis(_lignes_produit(devis)):
        return None
    return ('Le devis %s est déjà parti chez le client : ses panneaux et son câble ne changent plus sur place. %s'
            % (devis.reference, _ce_que_lit_la_nouvelle_version(liaison, vendue)))


def _ce_que_lit_la_nouvelle_version(liaison, vendue):
    """La suite de :func:`refus_sur_place` : la longueur que la nouvelle version relira au calepinage, ou le champ
    à remplir quand cette longueur a été effacée depuis la vente."""
    if liaison is None:
        return ('Créez une nouvelle version. Il a été vendu avec %s m de câble par sens, mais aucun calepinage ne lui '
                'est plus lié : relisez son câble et son total avant de l’envoyer.' % en_metres(vendue))
    if liaison.get('dc_m') is not None:
        return ('Créez une nouvelle version : elle relit la longueur de câble du calepinage (%s m par sens), et vous '
                'relisez son total avant de l’envoyer.' % en_metres(liaison['dc_m']))
    return ('Il a été vendu avec %(vendue)s m de câble par sens, et cette longueur n’est plus au calepinage. Créez une '
            'nouvelle version : elle relit le calepinage. Pour qu’elle compte %(vendue)s m, remplissez d’abord '
            '« Longueur de liaison DC (m) » à l’étape Électrique du calepinage ; sinon son câble est recompté à 30 m '
            'par sens.' % {'vendue': en_metres(vendue)})


def refus_du_geste_taille(devis):
    """``{'detail', 'revision_possible'}`` quand une taille ne s'applique pas à ce devis : son statut (geste TAILLE,
    passe-outre du directeur relu, jamais accordé ici), puis :func:`refus_sur_place` ; sinon ``None``."""
    from .modifiabilite import TAILLE, passe_outre_deja_accorde, verdict

    garde = verdict(devis, TAILLE)
    if not garde['modifiable'] and not passe_outre_deja_accorde(devis, (TAILLE,)):
        return {'detail': garde['raison_non_modifiable'] + '.', 'revision_possible': garde['revision_possible']}
    parti = refus_sur_place(devis)
    return {'detail': parti, 'revision_possible': True} if parti else None


def _cables_suivis(lignes):
    """Les lignes de câble DC que la longueur du calepinage fait bouger : vendues au mètre, quantité non tapée."""
    from .lignes import _classe_ligne

    return [li for li in lignes if li.produit is not None and not getattr(li, 'quantite_manuelle', False)
            and _classe_ligne(li, lambda nom: _is_cable_dc(nom) and _est_au_metre(nom))]


def longueur_a_montrer(devis, layout=None):
    """La longueur de liaison DC inhabituelle (``catalogue.LONGUEUR_DC_INHABITUELLE_M`` par sens ou plus) qui entre
    dans le prix de ce devis : aucun geste ne le recompose sans que son nouveau total ait été montré ; sinon
    ``None``."""
    from .lignes import _lignes_produit

    longueur = (liaison_a_porter(devis, layout) or {}).get('dc_m')
    if longueur is None or longueur < LONGUEUR_DC_INHABITUELLE_M or not _cables_suivis(_lignes_produit(devis)):
        return None
    return longueur


class ApercuAConfirmer(Exception):
    """Le geste changerait le total d'un devis où entre une longueur inhabituelle, et ce total n'a pas été montré :
    l'appelant annule tout. ``corps`` : la réponse 409, avec les deux totaux que l'écran fait confirmer."""

    def __init__(self, longueur, ancien, nouveau):
        detail = '%s Rien n’a été écrit : confirmez le nouveau total.' % ' '.join(
            avertissements_de_longueur_dc(longueur))
        super().__init__(detail)
        self.corps = {'detail': detail, 'code': 'apercu_a_confirmer',
                      'ancien_total_ttc': str(ancien), 'nouveau_total_ttc': str(nouveau)}


def exiger_total_confirme(devis, *, ttc_avant, total_confirme=None, total_montre=False):
    """Lue à la FIN d'un geste de Ventes, sous sa transaction : lève :class:`ApercuAConfirmer` quand une longueur
    inhabituelle entre dans un total qui change, sauf si ``total_confirme`` est ce nouveau total ou si l'appelant
    montre les deux totaux avant d'écrire (``total_montre`` : l'assistant)."""
    from core.money import quantize_mad

    from .modifiabilite import ttc_du_devis

    longueur = None if total_montre else longueur_a_montrer(devis)
    if longueur is None:
        return
    ancien, nouveau = quantize_mad(ttc_avant), quantize_mad(ttc_du_devis(devis))
    if nouveau != ancien and (total_confirme is None or quantize_mad(total_confirme) != nouveau):
        raise ApercuAConfirmer(longueur, ancien, nouveau)


@contextmanager
def total_a_confirmer(devis, *, total_confirme=None, total_montre=False):
    """Entoure un geste, DANS sa transaction : :func:`exiger_total_confirme` à la fin, avec le total d'avant lu à
    l'entrée."""
    from .modifiabilite import ttc_du_devis

    ttc_avant = ttc_du_devis(devis)
    yield
    exiger_total_confirme(devis, ttc_avant=ttc_avant, total_confirme=total_confirme, total_montre=total_montre)


def attente_de_l_apercu(devis, layout, designations, resultat):
    """La réponse « rien n'est écrit » d'une resynchronisation où entre une longueur inhabituelle
    (``catalogue.LONGUEUR_DC_INHABITUELLE_M`` par sens ou plus) sans que ses totaux aient été montrés ; sinon
    ``None``, l'écriture suit son cours. ``designations`` : ``apercu_confirme``, ou ``total_montre`` (l'assistant,
    qui affiche l'ancien et le nouveau total avant de publier). ``resultat`` : ce que la resynchronisation vient
    d'écrire, que l'appelant défait."""
    vus = designations or {}
    if vus.get('apercu_confirme') or vus.get('total_montre') or resultat.get('inchange'):
        return None
    longueur = longueur_a_montrer(devis, layout)
    if longueur is None:
        return None
    return {**resultat, 'inchange': True, 'lignes_modifiees': 0, 'lignes_ajoutees': 0,
            'avertissements': [*avertissements_de_longueur_dc(longueur), PHRASE_RIEN_SANS_APERCU]}


def ecarts_du_cable(devis, lignes, liaison, *, kwc, nb, nb_avec=None):
    """``[(variante, mètres au devis, mètres voulus)]`` : les métrés de câble DC que la longueur du calepinage, ou
    la règle de départ quand il n'en porte pas (la même qu'à la génération), changerait (ligne vendue au
    mètre, quantité non tapée par le vendeur). Même choix de ligne que la
    resynchronisation ; ``[]`` quand tout concorde ou que rien n'est à suivre."""
    if liaison is None or liaison.get('si_panneaux') or not (nb > 0 and kwc and kwc > 0):
        return []
    cables = _cables_suivis(lignes)
    if not cables:
        return []
    ecarts = []
    for variante, metres in metres_dc_du_devis(devis, kwc=kwc, paliers=1, nb=nb, nb_avec=nb_avec,
                                               longueur_m=liaison['dc_m'], par_paires=True):
        siens = [Decimal(str(li.quantite or 0)) for li in cables
                 if variante is None or (li.variante or '') == variante]
        if siens and max(siens) != metres:
            ecarts.append((variante, max(siens), metres))
    return ecarts


def phrases_du_cable(ecarts, liaison):
    """Pourquoi la ligne de câble DC change : une phrase par écart de :func:`ecarts_du_cable`."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS

    options = {VARIANTE_SANS: ', option sans batterie', VARIANTE_AVEC: ', option avec batterie'}
    if not ecarts:
        return []
    raison = ('à 30 m par sens et par entrée MPPT (aucune longueur au calepinage)' if liaison['dc_m'] is None
              else 'au calepinage (liaison de %s m par sens)' % en_metres(liaison['dc_m']))
    return ['%s%s : %s m au devis, %s m %s.' % (
        DEBUT_ECART_CABLE, options.get(variante, ''), en_metres(au_devis), en_metres(voulus), raison)
        for variante, au_devis, voulus in ecarts]


def apercu_confirme(intention):
    """Cette resynchronisation est-elle jouée par l'aperçu, ou confirmée sur lui ?"""
    from .creation_calepinage import SOURCE_DESIGNATIONS_CONFIRMEES

    return getattr(intention.cible, 'source', None) == SOURCE_DESIGNATIONS_CONFIRMEES


def raisons_du_cable(ecarts, liaison, reporte):
    """Les phrases de l'écart, celle de la longueur (inhabituelle ou absente), et celle du report en attente quand
    rien n'est écrit."""
    if not ecarts:
        return []
    return [*phrases_du_cable(ecarts, liaison), *avertissements_de_longueur_dc(liaison['dc_m']),
            *([] if reporte else [PHRASE_CABLE_A_CONFIRMER])]


def suivre_le_cable_dc(devis, lignes, liaison, porter, avertissements, *, kwc, nb, nb_avec, panneaux_ont_change,
                       confirme):
    """Le câble DC de la resynchronisation, quand les panneaux ont changé, ou la longueur de liaison sur un aperçu
    ``confirme`` (sinon l'écart est dit, rien n'est écrit) ; les raisons vont aux ``avertissements``.
    ``porter(prédicat, mètres, variante=)`` écrit la ligne. Rend le nombre de lignes portées."""
    if kwc <= 0:
        return 0
    if liaison is not None and panneaux_ont_change:
        liaison = {**liaison, 'si_panneaux': False}
    ecarts = ecarts_du_cable(devis, lignes, liaison, kwc=kwc, nb=nb, nb_avec=nb_avec)
    if not (ecarts or panneaux_ont_change):
        return 0
    reporte = panneaux_ont_change or confirme
    raisons = raisons_du_cable(ecarts, liaison, reporte)
    portees = 0
    for variante, metres in () if not reporte else metres_dc_du_devis(
            devis, kwc=kwc, paliers=max(1, _arrondi_js(kwc / 5)), nb=nb, nb_avec=nb_avec,
            longueur_m=(liaison or {}).get('dc_m'), par_paires=liaison is not None):
        portees += bool(porter(lambda nom: _is_cable_dc(nom) and _est_au_metre(nom), metres, variante=variante))
    if reporte and liaison is not None and devis.statut != 'brouillon' and _cables_suivis(lignes):  # la vendue
        ranger_longueur_vendue(devis, liaison['dc_m'])
    avertissements.extend(phrase for phrase in raisons if phrase not in avertissements)
    return portees


def ecart_du_cable(devis, calepinage):
    """La phrase d'un BROUILLON résidentiel dont le câble DC ne suit pas la longueur de liaison de son
    calepinage, sinon ``None`` : les entrées sont celles de la resynchronisation. Lecture seule."""
    from apps.ventes.coherence.regles_calepinage import _document_chiffre

    from .geometrie import extract_roof_config
    from .lignes import _lignes_produit
    from .resynchronisation import (
        _cible_panneaux_du_layout, _kit_hors_composition_residentielle, _kwc_des_panneaux, _watt_du_layout,
        kwc_vendu_du_layout)

    if not _suit_les_paires(devis):
        return None
    layout = _document_chiffre(devis, calepinage)
    if not isinstance(layout, dict) or not layout:
        return None
    lignes = _lignes_produit(devis)
    if _kit_hors_composition_residentielle(
            devis, False, any((getattr(li, 'groupe_index', None) or 0) >= 1 for li in lignes)):
        return None
    nb, nb_avec = _comptes_par_option(lignes)
    toiture = extract_roof_config(layout) or {}
    kwc = kwc_vendu_du_layout(layout, toiture) or _kwc_des_panneaux(
        nb, _watt_du_layout(layout, toiture, _cible_panneaux_du_layout(layout, toiture)))
    liaison = liaison_dc_du_devis(devis, layout)
    return ' '.join(phrases_du_cable(
        ecarts_du_cable(devis, lignes, liaison, kwc=kwc, nb=nb, nb_avec=nb_avec), liaison)) or None


def _comptes_par_option(lignes):
    """``(panneaux, panneaux de l'option avec)`` ; le second vaut ``None`` quand le champ est commun."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS, _classe_ligne

    panneaux = [li for li in lignes if _classe_ligne(li, _is_panel)]
    if not any(li.variante for li in panneaux):
        return sum(int(li.quantite or 0) for li in panneaux), None
    return tuple(sum(int(li.quantite or 0) for li in panneaux if (li.variante or '') in ('', option))
                 for option in (VARIANTE_SANS, VARIANTE_AVEC))


def pose_pour_le_kit(devis, pose, presentes):
    """La pose lue par la complétion du kit, SANS sa longueur DC quand le devis porte déjà son câble ou n'a pas
    à la suivre : la complétion ne réécrit pas une ligne, elle n'a rien à en dire."""
    if pose and 'longueur_dc_m' in pose and ('cable_dc' in presentes or not _suit_les_paires(devis)):
        return {cle: valeur for cle, valeur in pose.items() if cle != 'longueur_dc_m'}
    return pose


def _metre(lignes, nb, kwc, longueur_m=None):
    """Le métré de ``nb`` panneaux avec les onduleurs portés par ``lignes``."""
    from .composition_residentielle import _paires_mppt
    from .lignes import _classe_ligne

    panneaux = [li for li in lignes if _classe_ligne(li, _is_panel)]
    panneau = max(panneaux, key=lambda li: li.quantite or 0).produit if panneaux else None
    vendus = [(li.produit, int(li.quantite or 1)) for li in lignes if li.produit is not None and any(
        _classe_ligne(li, famille) for famille in (_is_reseau_inverter, _is_hybrid_inverter, _is_offgrid_inverter))]
    return metre_cable_dc_par_paires(_paires_mppt(1, True, nb, kwc, panneau, vendus), longueur_m)


def metres_dc_du_devis(devis, *, kwc, paliers, nb, nb_avec=None, longueur_m=None, par_paires=False):
    """``[(variante, mètres)]`` : ce que chaque ligne de câble DC doit porter.

    ``variante`` vaut ``None`` (toutes les lignes) sauf quand les deux options ont
    leur propre champ (``nb_avec``) : chacune a alors son métré, et une ligne
    commune prend le plus grand des deux. Un devis aux règles d'avant le
    27/10/2026, ou déjà envoyé, garde le compte par palier, sauf ``par_paires`` (son calepinage lié
    a changé ses panneaux). ``longueur_m`` : la
    liaison DC du calepinage (:func:`liaison_dc_du_devis`), sinon 30 m par sens."""
    from .lignes import VARIANTE_AVEC, VARIANTE_SANS, _lignes_produit

    if not (par_paires or _suit_les_paires(devis)):
        return [(None, metre_cable_dc(paliers))]
    lignes = _lignes_produit(devis)
    if nb_avec is None:
        return [(None, _metre(lignes, nb, kwc, longueur_m))]
    metres = []
    for option, compte in ((VARIANTE_SANS, nb), (VARIANTE_AVEC, nb_avec)):
        if compte > 0:
            siennes = [li for li in lignes if (li.variante or '') in ('', option)]
            metres.append((option, _metre(siennes, compte, kwc * compte / nb if nb else kwc, longueur_m)))
    return [*metres, ('', max(m for _option, m in metres))] if metres else []
