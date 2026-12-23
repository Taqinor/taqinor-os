"""P98-04 — la production, les économies et le retour sur investissement d'un devis AVANT et APRÈS une
resynchronisation, pour son aperçu (:mod:`apercu_resynchro`).

Une LECTURE d'écran : ni moteur d'étude, ni PVGIS, ni ``build_quote_data``, ni écriture. L'« avant » est lu sur
l'étude RANGÉE du devis (``etude_params``), par les lecteurs du document. L'« après » ne sert que ce qui s'en
déduit : la production quand la pose ne change QUE de taille (productible spécifique rangé × nouvelle puissance),
les économies et le retour quand une étude rangée couvre déjà cette taille. Le reste vaut ``None`` et l'aperçu dit
« à confirmer par la simulation » : jamais un chiffre inventé."""
import json
import logging

__all__ = ['MESSAGE_A_CONFIRMER', 'etude_de_l_apercu']

logger = logging.getLogger(__name__)

MESSAGE_A_CONFIRMER = ("Production, économies et retour sur investissement de la nouvelle composition : "
                       "à confirmer par la simulation.")
_OPTIONS = ('sans', 'avec')
#: L'écart relatif au-delà duquel deux chiffres rangés ne décrivent plus la même installation.
_TOLERANCE = 0.02
#: Ce qui, dans une zone ou une surface du document, ne dit que la TAILLE ou le nom de la pose. L'orientation
#: est lue à part (``pans_du_document``) ; toute autre différence (obstacle, masque…) peut changer le productible.
_CLES_DE_TAILLE = frozenset(('geometry', 'result', 'engine', 'neededPanels', 'neededAuto', 'vertices', 'edges',
                             'label', 'libelle'))


def _positif(valeur, decimales=0):
    try:
        lu = round(float(valeur), decimales)
    except (TypeError, ValueError):
        return None
    return (int(lu) if decimales == 0 else lu) if lu > 0 else None


def _proches(a, b):
    try:
        a, b = float(a), float(b)
    except (TypeError, ValueError):
        return False
    return a > 0 and b > 0 and abs(a - b) / b <= _TOLERANCE


def _paniers(devis):
    """``{option: lignes produit}`` des options VENDUES, sur les lignes déjà chargées ; mêmes prédicats que le
    document (:mod:`utils.options`)."""
    from apps.ventes.utils.options import (
        AVEC_BATTERIE, SANS_BATTERIE, deux_options_declarees, familles_des_lignes, familles_servables,
        filter_lines_for_option, option_du_scenario_mono, scenario_declare)

    lignes = [ligne for ligne in devis.lignes.all() if ligne.type_ligne == 'produit']
    if deux_options_declarees(devis, lignes=lignes):
        return {'sans': filter_lines_for_option(lignes, SANS_BATTERIE, devis=devis),
                'avec': filter_lines_for_option(lignes, AVEC_BATTERIE, devis=devis)}
    mono = option_du_scenario_mono(scenario_declare(devis))
    if not mono:
        sans_ok, avec_ok = familles_servables(**familles_des_lignes(lignes))
        mono = AVEC_BATTERIE if avec_ok and not sans_ok else SANS_BATTERIE
    return {'avec' if mono == AVEC_BATTERIE else 'sans': lignes}


def _roles(devis, lignes):
    from .catalogue import classer_produit
    from .classe_ligne import role_de_ligne

    return [role_de_ligne(li, lambda li=li: classer_produit(getattr(li.produit, 'nom', '') or li.designation),
                          devis=devis) for li in lignes]


def _batteries(devis, lignes):
    """Les batteries d'un panier : ``[(produit, désignation, quantité)]`` triés."""
    return sorted((li.produit_id or 0, li.designation or '', float(li.quantite or 0))
                  for li, role in zip(lignes, _roles(devis, lignes), strict=True) if role == 'batterie')


def _taille(devis, lignes):
    """``(nombre de panneaux, watt, kWc)`` d'un panier, comme le document les imprime."""
    from apps.ventes.quote_engine.lignes_classement import kwc_des_lignes, panneaux_et_watt_lu

    nombre, watt = panneaux_et_watt_lu(lignes)
    return nombre, watt, kwc_des_lignes(lignes, nombre, watt, devis)


def _bloc_range(devis, kwc, batteries, option):
    """``(bloc, lu)`` : l'étude horaire rangée qui décrit ``kwc`` et sa lecture par le document ; ``lu`` vaut
    ``None`` quand le bloc est absent ou d'une autre taille."""
    from apps.ventes.quote_engine.etude_chiffrage import _etude_horaire_sans_stockage, bloc_horaire_pour_kwc
    from apps.ventes.quote_engine.pricing import _lire_etude_horaire

    if not kwc:
        return None, None
    bloc = bloc_horaire_pour_kwc(devis.etude_params, kwc)
    if option == 'avec' and not batteries:  # batterie différée : l'option n'autoconsomme que le direct
        bloc = _etude_horaire_sans_stockage(bloc)
    return bloc, _lire_etude_horaire(bloc, kwc)


def _retour(devis, lignes, option, economie):
    """Le retour (années) que le document publie pour ce panier et cette économie
    (``pricing.payback_publiable``, comme ``selectors_conception._payback_servi``)."""
    from apps.ventes import offres_tailles
    from apps.ventes.quote_engine.pricing import payback_publiable
    from apps.ventes.utils.options import option_totaux

    if not economie:
        return None
    onduleur = offres_tailles._cout_onduleur_ttc(
        lignes, _roles(devis, lignes), 1 - float(devis.remise_globale or 0) / 100, devis.taux_tva, devis.company,
        devis)
    return _positif(payback_publiable(option_totaux(devis, '', lignes=lignes)['ttc'], economie,
                                      stockage=option == 'avec', cout_onduleur_ttc=onduleur,
                                      part_batterie=0)['payback_years'], 1)


def _chiffres(production=None, economies=None, retour=None):
    return {'production_kwh': production, 'economies_annuelles': economies, 'payback_annees': retour}


def _saisies(devis):
    """``(production, économies)`` SAISIES à la main dans l'étude : elles priment dans le document. Celles d'un
    calepinage portent leur marque et n'y sont pas imprimées."""
    from .etude_schema import PRODUCTION_CALEPINAGE

    etude = devis.etude_params or {}
    if etude.get('production_source') == PRODUCTION_CALEPINAGE:
        return None, None
    return _positif(etude.get('production_annuelle')), _positif(etude.get('economies_annuelles'))


def _avant(devis, paniers):
    from .regles_calcul import calcul_corrige

    production, economies = _saisies(devis)
    servis = dict.fromkeys(_OPTIONS)
    for option, lignes in paniers.items():
        _bloc, lu = _bloc_range(devis, _taille(devis, lignes)[2], _batteries(devis, lignes), option)
        lu = lu or {}
        # Règles d'origine ou économie saisie : le document chiffre l'argent autrement, il est omis.
        eco = _positif(lu.get('eco_' + option)) if calcul_corrige(devis) and not economies else None
        servis[option] = _chiffres(production or _positif(lu.get('prod_kwh')), eco,
                                   _retour(devis, lignes, option, eco))
    return servis


def _pose(layout):
    """``(parts par orientation, tout ce qui n'est pas la taille)`` d'un document de pose, ou ``None`` s'il n'en
    porte pas. Une seule orientation n'a pas besoin de compte par pan."""
    from .geometrie import pans_du_document, pans_vendus

    if not isinstance(layout, dict):
        return None
    modules = {}
    for pan in pans_vendus(pans_du_document(layout)):
        cle = tuple(str(pan.get(k)) for k in ('kind', 'azimut_deg', 'inclinaison_deg', 'affleurant'))
        modules[cle] = modules.get(cle, 0) + int(pan.get('modules') or 0)
    if len(modules) > 1:
        modules = {cle: compte for cle, compte in modules.items() if compte > 0}
    nb_modules = sum(modules.values())
    if not modules:
        return None
    parts = dict.fromkeys(modules, 1) if len(modules) == 1 else {
        cle: round(compte / nb_modules, 4) for cle, compte in modules.items()}
    reste = {cle: [{k: v for k, v in zone.items() if k not in _CLES_DE_TAILLE}
                   for zone in layout.get(cle) or () if isinstance(zone, dict)]
             for cle in ('zones', 'areas', 'pans', 'poseSurfaces')}
    reste['pin'] = layout.get('pin')
    return parts, json.dumps(reste, sort_keys=True, default=str)


def _ne_change_que_de_taille(avant, apres):
    pose = _pose(avant.roof_layout)
    return pose is not None and pose == _pose(apres.roof_layout)


def _economie_rangee(devis, bloc, lu, option, nombre, kwc, production):
    """L'économie d'une taille que le balayage RANGÉ du devis (``etude_params['dimensionnement']``) couvre
    déjà, ou ``None``. Il n'est cru que s'il redit l'étude du devis à sa taille actuelle."""
    lignes = ((devis.etude_params or {}).get('dimensionnement') or {}).get('tableau') or ()
    cle = 'economie_%s_mad' % option

    def ligne_pour(puissance, attendue):
        return next((li for li in lignes if isinstance(li, dict) and _proches(li.get('kwc'), puissance)
                     and _proches(li.get('production_annuelle_kwh'), attendue)
                     and (option == 'sans'
                          or _proches(li.get('batterie_kwh'), bloc.get('batterie_kwh_utile')))), None)

    actuelle = ligne_pour(bloc.get('kwc'), lu.get('prod_kwh'))
    nouvelle = ligne_pour(kwc, production)
    if actuelle is None or nouvelle is None or nouvelle.get('panneaux') != nombre:
        return None
    return _positif(nouvelle.get(cle)) if _proches(actuelle.get(cle), lu.get('eco_' + option)) else None


def _apres(depart, paniers_avant, apres):
    """Ce qui se DÉDUIT des études rangées de ``depart`` pour la composition simulée ``apres``."""
    paniers = _paniers(apres)
    servis = {option: _chiffres() if option in paniers else None for option in _OPTIONS}
    if any(_saisies(depart)) or not _ne_change_que_de_taille(depart, apres):
        return servis
    for option, lignes in paniers.items():
        lignes_avant = paniers_avant.get(option)
        if lignes_avant is None:
            continue
        nombre, watt, kwc = _taille(apres, lignes)
        _nombre_avant, watt_avant, kwc_avant = _taille(depart, lignes_avant)
        batteries = _batteries(depart, lignes_avant)
        bloc, lu = _bloc_range(depart, kwc_avant, batteries, option)
        if not (lu and kwc and watt == watt_avant):
            continue
        production = _positif(float(lu['prod_kwh']) / float(bloc.get('kwc') or kwc_avant) * float(kwc))
        economie = None
        if option == 'sans' or batteries == _batteries(apres, lignes):
            economie = (_positif(lu['eco_' + option]) if kwc == kwc_avant
                        else _economie_rangee(depart, bloc, lu, option, nombre, kwc, production))
        servis[option] = _chiffres(production, economie, _retour(apres, lignes, option, economie))
    return servis


def etude_de_l_apercu(depart, apres, *, inchange, a_refaire):
    """La clé ``etude`` de l'aperçu : ``{avant, apres, a_confirmer, message}``, chaque côté ``{sans, avec}``
    (``None`` pour une option que le devis ne propose pas). ``depart`` et ``apres`` : les deux devis, lignes et
    produits PRÉCHARGÉS ; ``inchange`` : aucune ligne ne change ; ``a_refaire`` : le geste réel refait pourtant
    les études. ``None`` hors résidentiel (l'argent d'un devis professionnel ou d'un pompage vient d'une autre
    étude) ou si le devis n'est pas lisible."""
    from .regles_calcul import REGLES_COURANTES

    if (depart.mode_installation or '').strip().lower() != 'residentiel':
        return None
    try:
        paniers = _paniers(depart)
        avant = _avant(depart, paniers)
        if inchange and not a_refaire:
            return {'avant': avant, 'apres': avant, 'a_confirmer': False, 'message': None}
        if inchange:
            servis = {option: _chiffres() if option in paniers else None for option in _OPTIONS}
        else:
            apres.regles_calcul = REGLES_COURANTES  # en mémoire : le geste réel écrit aux règles courantes
            servis = _apres(depart, paniers, apres)
    except Exception:  # noqa: BLE001 — l'aperçu se sert sans ces chiffres, jamais avec des faux (D-ENF22-BLE001)
        logger.warning('P98-04 : étude rangée du devis %s illisible pour son aperçu', depart.pk, exc_info=True)
        return None
    return {'avant': avant, 'apres': servis, 'a_confirmer': True, 'message': MESSAGE_A_CONFIRMER}
