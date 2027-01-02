"""D-ACAL-324 — dossier SANS batterie : le bilan de la simulation fait foi partout.

Le fondateur, 23/12/2026 : quand la simulation heure par heure du calepinage est à
jour, son bilan (autoconsommé, injecté, soutiré) remplace le calcul sur douze
journées moyennes du devis : écran du calepinage, fiche du lead, nouveaux devis,
rapport d'étude. Même règle, mêmes portes que l'option « avec batterie »
(D-ACAL-311, ``horaire/batterie_servie.py``), dont ce module reprend les outils.

Taux, énergie autoconsommée, surplus, soutirage, économies et factures bougent
ENSEMBLE, mois par mois ; le retour se lit sur ces économies. L'argent est
recalculé au barème, jamais extrapolé. Un bilan qui ne tient pas sur l'étude
(périmé, autre production, autre consommation) est refusé avec son motif et la
journée moyenne reste.

* conception du lead (devis en mémoire, sans identifiant) : le bilan est posé sur le
  devis par le moteur (:data:`ATTRIBUT_BILAN`), lu sur le calepinage de la pose ;
* brouillon : lu en direct, avec l'empreinte du bilan lu ;
* devis sorti du brouillon : le bilan RANGÉ à l'envoi, jamais le calepinage vivant ;
  sans bilan rangé, rien ne change.
"""
import logging

from apps.ventes.domain.regles_calcul import REGLES_COURANTES, regles_au_moins
from apps.ventes.horaire.batterie_servie import (
    _A_FAIRE, ECART_KWH, SOURCE_CALEPINAGE, TOLERANCE_BAREME_MAD, TOLERANCE_CONSO, TOLERANCE_PRODUCTION, _brouillon,
    _dict, _ecart, _mois_du_calepinage, _nombre, _tarifs, _taux, empreinte_servi)

logger = logging.getLogger(__name__)

#: La trace posée dans le bloc horaire aligné (le bilan du calepinage, et les valeurs du moteur).
CLE_BLOC_SANS = 'bilan_servi_sans'
#: Le motif posé dans le bloc quand le bilan du calepinage existe mais n'est pas lu.
CLE_REFUS_SANS = 'bilan_servi_sans_refus'
#: Le bilan imprimé par le brouillon, rangé à l'envoi (dérivée, hors empreinte).
CLE_SANS_ENVOI = 'bilan_sans_batterie_envoi'
#: Le bilan servi posé sur le devis EN MÉMOIRE du moteur de conception (jamais rangé).
ATTRIBUT_BILAN = 'bilan_sans_batterie_moteur'
#: Le calepinage ne sert aucun bilan : rien à lire, donc aucune clé de refus.
MOTIF_SANS_BILAN = 'le calepinage n’a pas de simulation sans batterie : l’étude garde ses douze journées moyennes'
CLES_BILAN_SANS = ('source', 'consommation_kwh', 'production_kwh', 'autoconsomme_kwh_an', 'injection_kwh_an',
                   'soutirage_kwh_an', 'par_mois', 'empreinte')
GESTE_REFUS_SANS = ('ouvrir le calepinage du devis et faire ce qui est indiqué : l’étude du devis se met à jour '
                    'à la simulation suivante')


def bilan_sans_depuis_servi(servi, *, mois_devis):
    """``(bilan | None, motif)`` — PUR. ``servi`` : ``{perime, energie, par_mois}`` du
    calepinage ; ``mois_devis`` : les douze mois de l'étude du devis."""
    if not isinstance(servi, dict):
        return None, MOTIF_SANS_BILAN
    if servi.get('perime'):
        return None, f'la simulation du calepinage est périmée : {_A_FAIRE}'
    energie = _dict(servi.get('energie'))
    annee = {cle: _nombre(energie.get(cle)) for cle in ('production_kwh', 'consommation_kwh', 'autoconsomme_kwh')}
    lignes = _mois_du_calepinage(servi.get('par_mois'))
    if None in annee.values() or lignes is None:
        return None, f'le bilan du calepinage est incomplet : {_A_FAIRE}'
    if not isinstance(mois_devis, list) or len(mois_devis) != 12:
        return None, 'l’étude du devis n’a pas ses douze mois'
    production_devis = sum(_nombre(m.get('production_kwh')) or 0.0 for m in mois_devis)
    if _ecart(annee['production_kwh'], production_devis) > TOLERANCE_PRODUCTION:
        return None, ('la production du calepinage diffère de celle que l’étude du devis affiche : '
                      'mettre à jour le devis depuis le calepinage')
    par_mois = []
    for numero, (ligne, mois) in enumerate(zip(lignes, mois_devis), start=1):
        auto, injection, soutirage, conso_c, production = (_nombre(ligne.get(cle)) for cle in (
            'autoconsomme_kwh', 'export_reseau_kwh', 'import_reseau_kwh', 'consommation_kwh', 'production_kwh'))
        conso = _nombre(mois.get('consommation_kwh'))
        if None in (auto, injection, soutirage, conso_c, production, conso):
            return None, f'le mois {numero} manque au bilan du calepinage : {_A_FAIRE}'
        if abs(conso_c - conso) > max(ECART_KWH, TOLERANCE_CONSO * conso):
            return None, (f'la consommation du mois {numero} diffère entre le devis ({conso:.0f} kWh) et le '
                          f'calepinage ({conso_c:.0f} kWh) : reprendre au calepinage les mêmes factures que '
                          f'le devis, puis {_A_FAIRE}')
        # Un plafond d'injection perd de l'énergie : autoconsommé + injecté ≤ production, jamais l'égalité.
        if min(auto, injection, soutirage) < -ECART_KWH or abs(auto + soutirage - conso_c) > ECART_KWH \
                or auto + injection > production + ECART_KWH:
            return None, f'le bilan du mois {numero} au calepinage est physiquement impossible : {_A_FAIRE}'
        par_mois.append({'mois': numero, 'autoconsomme_kwh': round(max(0.0, min(auto, conso)), 2),
                         'production_kwh': round(production, 2), 'injection_kwh': round(max(0.0, injection), 2),
                         'soutirage_kwh': round(max(0.0, soutirage), 2)})
    somme = sum(m['autoconsomme_kwh'] for m in par_mois)
    if abs(somme - annee['autoconsomme_kwh']) > max(ECART_KWH, 0.001 * annee['autoconsomme_kwh']):
        return None, f'les douze mois du calepinage ne refont pas son année : {_A_FAIRE}'
    return {'source': SOURCE_CALEPINAGE, 'consommation_kwh': round(annee['consommation_kwh'], 1),
            'production_kwh': round(annee['production_kwh'], 1),
            'autoconsomme_kwh_an': round(annee['autoconsomme_kwh'], 1),
            'injection_kwh_an': round(sum(m['injection_kwh'] for m in par_mois), 1),
            'soutirage_kwh_an': round(sum(m['soutirage_kwh'] for m in par_mois), 1),
            'par_mois': par_mois}, ''


def _poser_les_taux(cumul, production, suffixes):
    """Autoconsommé ÷ production de la simulation (la définition de l'écran) ; ÷ consommation."""
    for suffixe in suffixes:
        auto = cumul[f'autoconsomme_{suffixe}_kwh']
        cumul[f'taux_autoconso_{suffixe}'] = round(_taux(auto, production), 4)
        cumul[f'couverture_{suffixe}'] = round(_taux(auto, cumul['consommation_kwh']), 4)


def aligner_bloc_sans(bloc, bilan, *, tranches, charges_fixes_mad):
    """``(bloc aligné | None, motif)`` — PUR ; le bloc d'entrée n'est jamais modifié. Sans
    batterie, les clés « avec » du moteur sont le miroir des clés « sans » : elles suivent."""
    from apps.ventes.quote_engine import bareme

    mois = bloc.get('mois') if isinstance(bloc, dict) else None
    if not isinstance(mois, list) or len(mois) != 12 or not isinstance(bloc.get('annuel'), dict):
        return None, 'l’étude du devis n’a pas ses douze mois'
    if bloc.get(CLE_BLOC_SANS):
        return None, 'bloc déjà aligné'
    if bloc.get('glitch'):
        return None, 'l’étude du devis compte les pointes à cinq minutes : son moteur reste'
    par_mois = _dict(bilan).get('par_mois')
    if not isinstance(par_mois, list) or len(par_mois) != 12:
        return None, f'le bilan du calepinage n’a pas ses douze mois : {_A_FAIRE}'

    def factures(m, auto):
        return bareme.economie_deux_factures_mad(
            m['consommation_kwh'], max(0.0, m['consommation_kwh'] - auto), jours=m['jours'],
            tranches=tranches, charges_fixes_mad=charges_fixes_mad)

    # Double contrôle : le barème rejoué sur le moteur rend SES économies, sinon on n'y touche pas.
    for m in mois:
        if abs(factures(m, m['autoconsomme_sans_kwh'])['economie_mad'] - m['economie_sans_mad']) \
                > TOLERANCE_BAREME_MAD:
            return None, 'le barème ne se rejoue pas sur l’étude du devis : son moteur reste'
    annuel = bloc['annuel']
    miroir = all(m.get('autoconsomme_avec_kwh') == m['autoconsomme_sans_kwh'] for m in mois)
    suffixes = ('sans', 'avec') if miroir else ('sans',)
    sortie = dict(bloc, mois=[], annuel=dict(annuel),
                  saisons={s: dict(v) for s, v in (bloc.get('saisons') or {}).items()})
    productions = {}
    for m, ligne in zip(mois, par_mois):
        auto = ligne['autoconsomme_kwh']
        eco = factures(m, auto)
        neuves = {'surplus_sans_kwh': max(0.0, m['production_kwh'] - auto),
                  'import_sans_kwh': max(0.0, m['consommation_kwh'] - auto)}
        for suffixe in suffixes:
            neuves.update({f'autoconsomme_{suffixe}_kwh': auto, f'economie_{suffixe}_mad': eco['economie_mad'],
                           f'facture_apres_{suffixe}_mad': eco['facture_apres_mad']})
        neuves = {cle: round(valeur, 2) for cle, valeur in neuves.items() if cle in m}
        neuf = dict(m, **neuves)
        _poser_les_taux(neuf, ligne['production_kwh'], suffixes)
        sortie['mois'].append(neuf)
        for nom, cumul in (('annuel', sortie['annuel']), (m.get('saison'), sortie['saisons'].get(m.get('saison')))):
            if cumul is not None:
                productions[nom] = productions.get(nom, 0.0) + ligne['production_kwh']
                for cle in neuves:
                    cumul[cle] = round(cumul[cle] + neuf[cle] - m[cle], 2)
    for nom, cumul in (('annuel', sortie['annuel']), *sortie['saisons'].items()):
        if nom in productions:
            _poser_les_taux(cumul, productions[nom], suffixes)
    sortie[CLE_BLOC_SANS] = dict(
        bilan, taux_autoconso_moteur=annuel.get('taux_autoconso_sans'),
        couverture_moteur=annuel.get('couverture_sans'),
        autoconsomme_moteur_kwh=annuel.get('autoconsomme_sans_kwh'),
        economie_moteur_mad=annuel.get('economie_sans_mad'))
    return sortie, ''


def _en_memoire(devis):
    """Le devis du moteur de conception : jamais enregistré, son bilan posé par le moteur."""
    return not getattr(devis, 'pk', None) and hasattr(devis, ATTRIBUT_BILAN)


def _bloc_porteur_range(devis):
    """Le bloc RANGÉ qui porte la colonne « sans batterie » du devis : ``etude_horaire_sans`` quand les deux options
    n'ont pas la même taille, sinon ``etude_horaire``."""
    sans = _params(devis).get('etude_horaire_sans')
    return sans if isinstance(sans, dict) else _params(devis).get('etude_horaire')


def _colonne_sans(devis, bloc, porte_sans=None):
    """D-ACAL-416 (fondateur, 28/12/2026) — ce bloc AVEC batterie porte-t-il une colonne « sans batterie » qui lit la
    simulation ? Oui pour un devis neuf ou un brouillon, sur le bloc de l'option « sans » (``porte_sans`` : dit par
    le calcul ; ``None`` : lu sur les blocs rangés). Un devis sorti du brouillon garde ses chiffres : seulement s'il
    est parti avec cette colonne déjà lue sur la simulation (sa trace est dans le bloc rangé)."""
    range_ = _bloc_porteur_range(devis)
    if porte_sans is None:
        porte_sans = range_ is None or bloc is range_ or bloc == range_
    if not porte_sans:
        return False
    if _en_memoire(devis) or _brouillon(devis):
        return True
    return isinstance(range_, dict) and bool(range_.get('batterie_kwh_utile')) \
        and isinstance(range_.get(CLE_BLOC_SANS), dict)


def _hors_champ(devis, bloc, porte_sans=None):
    """Motif pour lequel le bilan « sans batterie » ne concerne pas ce bloc ('' sinon)."""
    if devis is None or not (getattr(devis, 'pk', None) or _en_memoire(devis)):
        return 'devis non enregistré'
    if not regles_au_moins(devis, REGLES_COURANTES):
        return 'règles d’avant le 21/11'
    if getattr(devis, 'mode_installation', None) != 'residentiel':
        return 'marché non résidentiel'
    if not isinstance(bloc, dict) or (bloc.get('batterie_kwh_utile') and not _colonne_sans(devis, bloc, porte_sans)):
        return 'étude avec batterie'
    return ''


def servi_sans_du_devis(devis):
    """``(bilan servi | None, lisible)`` — lecture seule, par ``ventes.selectors_calepinage``."""
    if _en_memoire(devis):
        return getattr(devis, ATTRIBUT_BILAN), True
    try:
        from apps.ventes.selectors_calepinage import bilan_sans_batterie_du_calepinage
        return bilan_sans_batterie_du_calepinage(devis.pk, getattr(devis, 'company', None)), True
    except Exception:  # noqa: BLE001 — lecture cross-app, jamais bloquante (D-ENF22-BLE001)
        logger.warning('bilan sans batterie illisible (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return None, False


def _params(devis):
    return _dict(getattr(devis, 'etude_params', None))


def _bilan_range(devis):
    for range_ in (_dict(_bloc_porteur_range(devis)).get(CLE_BLOC_SANS),
                   _params(devis).get(CLE_SANS_ENVOI)):
        if isinstance(range_, dict) and isinstance(range_.get('par_mois'), list):
            return {cle: range_[cle] for cle in CLES_BILAN_SANS if cle in range_}, ''
    return None, 'aucun bilan sans batterie rangé à l’envoi'


def _diagnostic(devis, bloc, *, lire_vivant=False, porte_sans=None):
    """``(bilan | None, motif, empreinte du bilan lu)``."""
    motif = _hors_champ(devis, bloc, porte_sans)
    if motif:
        return None, motif, None
    if not _brouillon(devis) and not lire_vivant:
        bilan, motif = _bilan_range(devis)
        return bilan, motif, (bilan or {}).get('empreinte')
    servi, lisible = servi_sans_du_devis(devis)
    if not lisible:
        return None, 'le calepinage du devis est illisible : rouvrir le calepinage', None
    if servi is None:
        return None, MOTIF_SANS_BILAN, None
    empreinte = empreinte_servi(servi)
    bilan, motif = bilan_sans_depuis_servi(servi, mois_devis=bloc.get('mois'))
    if bilan is not None:
        bilan['empreinte'] = empreinte
    return bilan, motif, empreinte


def bloc_sans_aligne_du_devis(devis, bloc, *, lire_vivant=False, tarifs=None, porte_sans=None):
    """``(bloc, motif, empreinte)`` — le bloc horaire sur le bilan du calepinage, ou le bloc
    tel quel et le motif qui l'en empêche."""
    bilan, motif, empreinte = _diagnostic(devis, bloc, lire_vivant=lire_vivant, porte_sans=porte_sans)
    if bilan is None:
        return bloc, motif, empreinte
    tranches, charges_fixes = tarifs if tarifs is not None else _tarifs(devis)
    aligne, motif = aligner_bloc_sans(bloc, bilan, tranches=tranches, charges_fixes_mad=charges_fixes)
    return (bloc, motif, empreinte) if aligne is None else (aligne, '', empreinte)


def bilan_sans_unique(devis, bloc, *, porte_sans=True):
    """Le bloc horaire calculé par ``etude_horaire_pour_devis``, aligné (ou intact). Un bilan
    servi mais refusé laisse son motif sous :data:`CLE_REFUS_SANS`, jamais un repli muet.
    ``porte_sans`` (D-ACAL-416) : ce bloc porte la colonne « sans batterie » du devis (faux pour le bloc de l'option
    « avec » d'un devis à deux tailles, dont l'option « sans » a son propre bloc)."""
    if not isinstance(bloc, dict) or _hors_champ(devis, bloc, porte_sans):
        return bloc
    sortie, motif, empreinte = bloc_sans_aligne_du_devis(devis, bloc, porte_sans=porte_sans)
    if motif and motif != MOTIF_SANS_BILAN and _brouillon(devis):
        return dict(bloc, **{CLE_REFUS_SANS: {'motif': motif, 'empreinte': empreinte}})
    return sortie


def refus_sans_a_regler(devis):
    """``{cause, geste}`` quand un BROUILLON sans batterie garde ses douze journées moyennes
    alors que son calepinage a une simulation ; ``None`` sinon."""
    if not _brouillon(devis):
        return None
    motif = _dict(_dict(_params(devis).get('etude_horaire')).get(CLE_REFUS_SANS)).get('motif')
    if not motif:
        return None
    return {'cause': 'l’autoconsommation et les économies du devis sont calculées sur douze journées moyennes, '
                     f'pas sur la simulation du calepinage : {motif}', 'geste': GESTE_REFUS_SANS}


def bilan_sans_a_jour(devis, bloc):
    """Le bilan lu par ce bloc est-il encore celui du calepinage ? Même règle que
    ``batterie_servie_a_jour`` : toujours vrai hors brouillon ou hors champ."""
    if not isinstance(bloc, dict) or not _brouillon(devis) or _hors_champ(devis, bloc):
        return True
    servi, lisible = servi_sans_du_devis(devis)
    return lisible and trace_a_jour(bloc, servi)


def trace_a_jour(bloc, servi):
    """La trace du bloc (lecture ou refus) est-elle celle du bilan ``servi`` ? PUR."""
    trace = bloc.get(CLE_BLOC_SANS) if isinstance(bloc.get(CLE_BLOC_SANS), dict) else bloc.get(CLE_REFUS_SANS)
    if servi is None:
        return not isinstance(trace, dict)
    return isinstance(trace, dict) and trace.get('empreinte') == empreinte_servi(servi)


def simulation_lue_par_le_devis(etude_params, blocs, economie):
    """L93F-13 — le devis « Sans batterie » lit la simulation du calepinage (D-ACAL-324) ; la conception du lead à
    deux options garde ses douze journées moyennes, même pour son option sans batterie : 5 814 MAD d'un côté, 5 550
    de l'autre, sans qu'aucune donnée ne diffère. Rend le bilan annuel du devis quand la méthode est le SEUL écart
    (avant la simulation, le devis comptait ``economie``, celle de la conception), sinon ``None``. PUR."""
    bloc, conception = _dict(_dict(etude_params).get('etude_horaire')), _dict(_dict(blocs).get('etude_horaire'))
    moteur = _nombre(_dict(bloc.get(CLE_BLOC_SANS)).get('economie_moteur_mad'))
    if None in (moteur, economie) or bloc.get('batterie_kwh_utile') or not conception.get('batterie_kwh_utile'):
        return None
    return _dict(bloc.get('annuel')) if round(moteur) == round(float(economie)) else None


def bilan_sans_a_ranger_a_l_envoi(devis):
    """Le bilan que le BROUILLON imprime, lu AVANT la bascule de statut ; ``None`` sans bilan
    ou quand il n'est plus celui du calepinage."""
    bloc = _bloc_porteur_range(devis)
    if not isinstance(bloc, dict) or not isinstance(bloc.get(CLE_BLOC_SANS), dict) \
            or not bilan_sans_a_jour(devis, bloc):
        return None
    return {cle: bloc[CLE_BLOC_SANS][cle] for cle in CLES_BILAN_SANS if cle in bloc[CLE_BLOC_SANS]}


def supposition_journee_moyenne(resultat):
    """D-ACAL-324 — la conception d'un lead dont la pose existe mais dont l'étude sans batterie
    tourne sur douze journées moyennes le DIT (``[supposition]``), ``[]`` sinon."""
    bloc = resultat.etude_params.get('etude_horaire')
    if resultat.marche != 'residentiel' or resultat.pose_a_produire is None or not isinstance(bloc, dict) \
            or bloc.get('batterie_kwh_utile') or isinstance(bloc.get(CLE_BLOC_SANS), dict):
        return []
    motif = _dict(bloc.get(CLE_REFUS_SANS)).get('motif') or 'aucune simulation à jour au calepinage'
    return [{'code': 'autoconsommation_journees_moyennes', 'champ': 'calepinage', 'valeur': None, 'source': 'defaut',
             'message': 'Autoconsommation et économies calculées sur douze journées moyennes, pas sur la '
                        f'simulation heure par heure du calepinage : {motif}.'}]


def comparaison_sans_du_devis(devis):
    """Ligne de la commande de contrôle (LECTURE SEULE) d'un devis sans batterie : taux,
    couverture et économies des douze journées moyennes (avant) et de la simulation (après) ;
    ``None`` pour une étude avec batterie, hors champ, ou sans simulation à lire."""
    bloc = _params(devis).get('etude_horaire')
    if _hors_champ(devis, bloc):
        return None
    trace = bloc.get(CLE_BLOC_SANS)
    if isinstance(trace, dict):
        avant = (trace.get('taux_autoconso_moteur'), trace.get('couverture_moteur'), trace.get('economie_moteur_mad'))
        apres_bloc, motif = bloc, 'déjà aligné'
    else:
        annuel = _dict(bloc.get('annuel'))
        avant = (annuel.get('taux_autoconso_sans'), annuel.get('couverture_sans'), annuel.get('economie_sans_mad'))
        tarifs = _tarifs(devis, lecture_seule=True)
        if tarifs is None:
            apres_bloc, motif = bloc, 'société sans réglage tarifaire : rien n’est créé, écart non calculé'
        else:
            apres_bloc, motif, _ = bloc_sans_aligne_du_devis(devis, bloc, lire_vivant=True, tarifs=tarifs)
            if motif == MOTIF_SANS_BILAN:
                return None
    annuel_apres = _dict(apres_bloc.get('annuel'))
    apres = (annuel_apres.get('taux_autoconso_sans'), annuel_apres.get('couverture_sans'),
             annuel_apres.get('economie_sans_mad'))
    complet = None not in avant + apres
    societe = getattr(devis, 'company', None)
    return {'reference': getattr(devis, 'reference', ''),
            'societe_id': getattr(devis, 'company_id', None) or getattr(societe, 'pk', None),
            'societe_nom': getattr(societe, 'nom', None) or getattr(societe, 'name', None),
            'autoconso_avant': avant[0], 'autoconso_apres': apres[0],
            'couverture_avant': avant[1], 'couverture_apres': apres[1],
            'economie_avant_mad': avant[2], 'economie_apres_mad': apres[2],
            'ecart_points': round(abs(apres[0] - avant[0]) * 100, 2) if complet else None,
            'ecart_mad': round(apres[2] - avant[2], 2) if complet else None, 'motif': motif}
