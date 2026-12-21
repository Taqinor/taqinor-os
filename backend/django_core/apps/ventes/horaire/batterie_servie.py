"""ACAL2148 (D-ACAL-311) — UN seul calcul de batterie, lu par l'étude du devis.

Le fondateur, 21/12/2026 : un seul calcul de la batterie (autoconsommation avec
batterie, énergie stockée et restituée, cycles), les mêmes chiffres à l'écran
du calepinage, dans l'étude du devis, au PDF et sur la page client. Le calcul
qui reste est celui du calepinage (``apps.calepinage.services.batterie_devis``,
année chronologique) ; l'étude horaire du devis garde sa forme mensuelle et
remplace la part de SA batterie de jour type par l'énergie restituée du
calepinage, répartie sur les douze mois au prorata de la part mensuelle du
moteur, bornée par la consommation et la production de chaque mois. L'argent
est recalculé au barème (les deux factures, au mois), jamais extrapolé.

Mêmes portes que ``productible_pose`` (patron, D-ACAL-181 « partout dès
maintenant », sans date de coupure) :

* brouillon : lu en direct sur le calepinage ;
* devis sorti du brouillon (envoyé, accepté, signé…) : le bilan RANGÉ (dans
  le bloc horaire, sinon sous :data:`CLE_BATTERIE_ENVOI`, posé à l'envoi par
  ``domain/envoi.geler_document_engage``), jamais le calepinage vivant ;
  sans bilan rangé, le rendu d'aujourd'hui reste (devis signé : figé).

Toute garde qui ne passe pas laisse l'étude du moteur telle quelle et dit son
motif (relu par la commande ``lister_devis_batterie_unique``).
"""
import logging

from apps.ventes.domain.regles_calcul import REGLES_COURANTES, regles_au_moins

logger = logging.getLogger(__name__)

#: Le bilan imprimé par le brouillon, rangé à l'envoi (dérivée, hors empreinte).
CLE_BATTERIE_ENVOI = 'batterie_servie_envoi'
#: La trace posée dans le bloc horaire aligné.
CLE_BLOC = 'batterie_servie'
SOURCE_CALEPINAGE = 'calepinage'
#: Écart relatif admis entre le calepinage et le devis (capacité utile,
#: consommation et production annuelles) : au-delà, ils ne décrivent pas la
#: même installation et le devis garde son calcul.
TOLERANCE_RATIO = 0.05
#: Charge réseau admise (kWh/an, arrondis) : la batterie du devis ne charge que le surplus.
CHARGE_RESEAU_MAX_KWH = 0.5
#: Écart admis (MAD) quand on rejoue le barème sur un mois du moteur.
TOLERANCE_BAREME_MAD = 0.05
CLES_BILAN = ('source', 'strategie', 'capacite_utile_kwh', 'restitue_kwh_an', 'stocke_kwh_an',
              'cycles_an', 'consommation_kwh', 'production_kwh')
_CLES_AVEC = ('autoconsomme_avec_kwh', 'economie_avec_mad', 'facture_apres_avec_mad')


def _nombre(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def _ecart(a, b):
    return abs(a - b) / b if b else float('inf')


def bilan_depuis_servi(total, *, capacite_utile_kwh, conso_annuelle_kwh, production_annuelle_kwh):
    """``(bilan | None, motif)`` — PUR. ``total`` : le ``resultat['batterie']['total']`` du
    calepinage (``perime`` en plus) ; les trois grandeurs du devis le confrontent."""
    if not isinstance(total, dict):
        return None, 'aucune simulation de batterie au calepinage'
    if total.get('perime'):
        return None, 'simulation du calepinage périmée'
    strategie = total.get('strategie')
    if strategie != 'autoconso':
        return None, f'stratégie « {strategie} » : pas l’autoconsommation du devis'
    energie = total.get('energie') if isinstance(total.get('energie'), dict) else {}
    if (_nombre(energie.get('charge_reseau_kwh')) or 0.0) > CHARGE_RESEAU_MAX_KWH:
        return None, 'la batterie du calepinage charge sur le réseau'
    capacite = _nombre(total.get('capacite_utile_kwh'))
    restitue = _nombre(total.get('energie_restituee_kwh'))
    stocke = _nombre(total.get('energie_stockee_kwh'))
    conso = _nombre(energie.get('consommation_kwh'))
    production = _nombre(energie.get('production_kwh'))
    if None in (capacite, restitue, stocke, conso, production) or capacite <= 0:
        return None, 'bilan du calepinage incomplet'
    for nom, servi, devis in (('capacité utile', capacite, _nombre(capacite_utile_kwh)),
                              ('consommation', conso, _nombre(conso_annuelle_kwh)),
                              ('production', production, _nombre(production_annuelle_kwh))):
        if devis is None or _ecart(servi, devis) > TOLERANCE_RATIO:
            return None, f'{nom} du calepinage différente du devis'
    if restitue <= 0:
        return None, 'aucune énergie restituée au calepinage'
    return {'source': SOURCE_CALEPINAGE, 'strategie': strategie, 'capacite_utile_kwh': round(capacite, 3),
            'restitue_kwh_an': round(restitue, 1), 'stocke_kwh_an': round(stocke, 1),
            'cycles_an': round(restitue / capacite, 1), 'consommation_kwh': round(conso, 1),
            'production_kwh': round(production, 1)}, ''


def _taux(numerateur, denominateur):
    return 0.0 if denominateur <= 0 else min(1.0, max(0.0, numerateur / denominateur))


def _taux_avec(bloc):
    bloc['taux_autoconso_avec'] = round(_taux(bloc['autoconsomme_avec_kwh'], bloc['production_kwh']), 4)
    bloc['couverture_avec'] = round(_taux(bloc['autoconsomme_avec_kwh'], bloc['consommation_kwh']), 4)


def aligner_bloc(bloc, bilan, *, tranches, charges_fixes_mad):
    """``(bloc aligné | None, motif)`` — PUR (le barème est une fonction pure). Le bloc
    d'entrée n'est jamais modifié ; seules les clés « avec » bougent, le reste est identique."""
    from apps.ventes.quote_engine import bareme

    mois = bloc.get('mois') if isinstance(bloc, dict) else None
    if not isinstance(mois, list) or len(mois) != 12 or not isinstance(bloc.get('annuel'), dict):
        return None, 'bloc horaire sans ses douze mois'
    if bloc.get(CLE_BLOC):
        return None, 'bloc déjà aligné'
    if bloc.get('glitch'):
        return None, 'pointes à cinq minutes : le moteur du devis reste'
    kwargs = {'tranches': tranches, 'charges_fixes_mad': charges_fixes_mad}

    def factures(m, auto):
        return bareme.economie_deux_factures_mad(
            m['consommation_kwh'], max(0.0, m['consommation_kwh'] - auto), jours=m['jours'], **kwargs)

    # Double contrôle : le barème rejoué sur le moteur rend SES économies, sinon on n'y touche pas.
    for m in mois:
        if abs(factures(m, m['autoconsomme_avec_kwh'])['economie_mad'] - m['economie_avec_mad']) \
                > TOLERANCE_BAREME_MAD:
            return None, 'barème non reproduit sur l’étude du moteur'
    parts = [max(0.0, m['autoconsomme_avec_kwh'] - m['autoconsomme_sans_kwh']) for m in mois]
    part_moteur = sum(parts)
    if part_moteur <= 0:
        return None, 'le moteur du devis ne restitue rien'
    facteur = bilan['restitue_kwh_an'] / part_moteur
    sortie = dict(bloc, mois=[], annuel=dict(bloc['annuel']),
                  saisons={s: dict(v) for s, v in (bloc.get('saisons') or {}).items()})
    for m, part in zip(mois, parts):
        auto = min(m['autoconsomme_sans_kwh'] + part * facteur, m['consommation_kwh'], m['production_kwh'])
        eco = factures(m, auto)
        neuf = dict(m, autoconsomme_avec_kwh=round(auto, 2), economie_avec_mad=round(eco['economie_mad'], 2),
                    facture_apres_avec_mad=round(eco['facture_apres_mad'], 2))
        _taux_avec(neuf)
        sortie['mois'].append(neuf)
        for cumul in (sortie['annuel'], sortie['saisons'].get(m.get('saison'))):
            if cumul is not None:
                for cle in _CLES_AVEC:
                    cumul[cle] = round(cumul[cle] + neuf[cle] - m[cle], 2)
    for cumul in (sortie['annuel'], *sortie['saisons'].values()):
        _taux_avec(cumul)
    annuel = bloc['annuel']
    sortie[CLE_BLOC] = dict(
        bilan, restitue_moteur_kwh_an=round(part_moteur, 1),
        restitue_retenu_kwh_an=round(sortie['annuel']['autoconsomme_avec_kwh']
                                     - annuel['autoconsomme_sans_kwh'], 1),
        taux_autoconso_avec_moteur=annuel.get('taux_autoconso_avec'),
        couverture_avec_moteur=annuel.get('couverture_avec'))
    return sortie, ''


def _bilan_range(devis):
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    etude = params.get('etude_horaire') if isinstance(params.get('etude_horaire'), dict) else {}
    for range_ in (etude.get(CLE_BLOC), params.get(CLE_BATTERIE_ENVOI)):
        if isinstance(range_, dict) and range_.get('restitue_kwh_an'):
            return {cle: range_[cle] for cle in CLES_BILAN if cle in range_}, ''
    return None, 'aucun bilan de batterie rangé à l’envoi'


def diagnostic_bilan_batterie(devis, bloc, *, lire_vivant=False):
    """``(bilan | None, motif)`` du devis pour son bloc horaire ``bloc``.
    ``lire_vivant`` : la commande de contrôle relit aussi le calepinage d'un devis
    envoyé (lecture seule, jamais appliqué)."""
    if devis is None or not getattr(devis, 'pk', None):
        return None, 'devis non enregistré'
    if not regles_au_moins(devis, REGLES_COURANTES):
        return None, 'règles d’avant le 21/11'
    if getattr(devis, 'mode_installation', None) != 'residentiel':
        return None, 'marché non résidentiel'
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return None, 'étude sans batterie'
    if getattr(devis, 'statut', 'brouillon') != 'brouillon' and not lire_vivant:
        return _bilan_range(devis)
    try:
        from apps.calepinage.services.batterie_devis import bilan_batterie_servi
        total = bilan_batterie_servi(devis.pk, getattr(devis, 'company', None))
    except Exception:  # noqa: BLE001 — lecture cross-app, jamais bloquante (D-ENF22-BLE001)
        logger.warning('bilan batterie illisible (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return None, 'calepinage illisible'
    annuel = bloc.get('annuel') or {}
    return bilan_depuis_servi(total, capacite_utile_kwh=bloc.get('batterie_kwh_utile'),
                              conso_annuelle_kwh=annuel.get('consommation_kwh'),
                              production_annuelle_kwh=annuel.get('production_kwh'))


def _tarifs(devis):
    from apps.ventes.etude_horaire import _reglages_tarifaires
    return _reglages_tarifaires(getattr(devis, 'company', None))


def bloc_aligne_du_devis(devis, bloc, *, lire_vivant=False):
    """``(bloc, motif)`` — LA fonction unique : le bloc horaire du devis dont la batterie
    est celle du calepinage, ou le bloc tel quel et le motif qui l'en empêche."""
    bilan, motif = diagnostic_bilan_batterie(devis, bloc, lire_vivant=lire_vivant)
    if bilan is None:
        return bloc, motif
    tranches, charges_fixes = _tarifs(devis)
    aligne, motif = aligner_bloc(bloc, bilan, tranches=tranches, charges_fixes_mad=charges_fixes)
    return (bloc, motif) if aligne is None else (aligne, '')


def batterie_unique(devis, bloc):
    """Le bloc horaire calculé par ``etude_horaire_pour_devis``, aligné (ou intact)."""
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return bloc
    return bloc_aligne_du_devis(devis, bloc)[0]


def bilan_a_ranger_a_l_envoi(devis):
    """Le bilan que le BROUILLON imprime, lu AVANT la bascule de statut (``None`` sans)."""
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    bloc = params.get('etude_horaire')
    if isinstance(bloc, dict) and isinstance(bloc.get(CLE_BLOC), dict):
        return {cle: bloc[CLE_BLOC][cle] for cle in CLES_BILAN if cle in bloc[CLE_BLOC]}
    return None


def comparaison_du_devis(devis):
    """Ligne de la commande de contrôle (LECTURE SEULE) : autoconsommation et
    couverture du moteur (avant) et du calcul unique (après), écart en points."""
    params = devis.etude_params if isinstance(devis.etude_params, dict) else {}
    bloc = params.get('etude_horaire')
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return None
    trace = bloc.get(CLE_BLOC)
    if isinstance(trace, dict):
        avant = (trace.get('taux_autoconso_avec_moteur'), trace.get('couverture_avec_moteur'))
        apres_bloc, motif = bloc, 'déjà aligné'
    else:
        annuel = bloc.get('annuel') or {}
        avant = (annuel.get('taux_autoconso_avec'), annuel.get('couverture_avec'))
        apres_bloc, motif = bloc_aligne_du_devis(devis, bloc, lire_vivant=True)
    apres = ((apres_bloc.get('annuel') or {}).get('taux_autoconso_avec'),
             (apres_bloc.get('annuel') or {}).get('couverture_avec'))
    ecart = None
    if None not in avant + apres:
        ecart = round(max(abs(apres[0] - avant[0]), abs(apres[1] - avant[1])) * 100, 2)
    return {'reference': getattr(devis, 'reference', ''), 'statut': getattr(devis, 'statut', ''),
            'autoconso_avant': avant[0], 'autoconso_apres': apres[0],
            'couverture_avant': avant[1], 'couverture_apres': apres[1],
            'ecart_points': ecart, 'motif': motif}
