"""ACAL2148 (D-ACAL-311) — UN seul calcul de batterie, lu par l'étude du devis.

Le fondateur, 21/12/2026 : un seul calcul de la batterie (autoconsommation avec
batterie, énergie stockée et restituée, cycles), les mêmes chiffres à l'écran
du calepinage, dans l'étude du devis, au PDF et sur la page client. Le calcul
qui reste est celui du calepinage (année chronologique, servie par
``apps.calepinage.services.batterie_devis`` via ``ventes.selectors_calepinage``).

Reprise lot 69 (vérification contradictoire) : l'option « avec batterie » lit
le BILAN ENTIER du calepinage, mois par mois — autoconsommation (directe +
restituée), injection, soutirage —, jamais l'autoconsommation directe du moteur
du devis à laquelle on ajouterait la part batterie du calepinage. Pas de
facteur, pas de plafond : un bilan du calepinage qui ne tient pas sur l'étude
du devis (mois manquant, consommation ou production différentes, valeur
physiquement impossible) est REFUSÉ, avec son motif, et l'étude garde son
moteur. Mieux vaut pas de lecture du calepinage qu'un mélange.

L'option « sans batterie » d'un devis AVEC batterie reste celle du moteur du devis
(grandeur différente : aucun calepinage ne simule l'installation sans sa
batterie). Un dossier SANS batterie lit le bilan de la simulation :
``horaire/bilan_sans_batterie.py`` (D-ACAL-324).
L'argent est recalculé au barème (les deux factures, au mois), jamais extrapolé.

Mêmes portes que ``productible_pose`` (D-ACAL-181) :

* brouillon : lu en direct sur le calepinage, avec l'empreinte du bilan lu
  (un bilan qui bouge rend le bloc périmé) ;
* devis sorti du brouillon : le bilan RANGÉ (dans le bloc, sinon sous
  :data:`CLE_BATTERIE_ENVOI`, posé à l'envoi), jamais le calepinage vivant ;
  sans bilan rangé, le rendu d'aujourd'hui reste (devis signé : figé).
"""
import hashlib
import json
import logging

from apps.ventes.domain.regles_calcul import REGLES_COURANTES, regles_au_moins

logger = logging.getLogger(__name__)

#: L93F-22 — le bilan « avec batterie » de la pose, que le moteur de conception pose sur son devis EN MÉMOIRE.
ATTRIBUT_BILAN = 'bilan_batterie_moteur'
#: Le bilan imprimé par le brouillon, rangé à l'envoi (dérivée, hors empreinte).
CLE_BATTERIE_ENVOI = 'batterie_servie_envoi'
#: La trace posée dans le bloc horaire aligné (le bilan entier du calepinage).
CLE_BLOC = 'batterie_servie'
#: Le motif posé dans le bloc d'un brouillon quand le calepinage n'est PAS lu.
CLE_REFUS = 'batterie_servie_refus'
#: Le calepinage ne sert AUCUN bilan (pas de calepinage, ou pas de simulation de batterie) :
#: rien à lire, donc rien à dire — l'étude garde le calcul du devis, sans clé de refus.
MOTIF_SANS_BILAN = 'le calepinage ne sert aucun bilan de batterie : l’étude garde le calcul du devis'
SOURCE_CALEPINAGE = 'calepinage'
#: Même batterie : capacité utile du calepinage et du devis à 2 % (tolérance kWc du registre).
TOLERANCE_CAPACITE = 0.02
#: Même production : l'année brute du calepinage et celle que l'étude du devis affiche, à 0,5 %.
TOLERANCE_PRODUCTION = 0.005
#: Même consommation, mois par mois : à 0,5 % ou 1 kWh.
TOLERANCE_CONSO = 0.005
#: Écart d'arrondi admis sur un bilan d'énergie (kWh).
ECART_KWH = 1.0
#: Charge réseau admise (kWh/an, arrondis) : la batterie du devis ne charge que le surplus.
CHARGE_RESEAU_MAX_KWH = 0.5
#: Écart admis (MAD) quand on rejoue le barème sur un mois du moteur.
TOLERANCE_BAREME_MAD = 0.05
CLES_BILAN = ('source', 'strategie', 'capacite_utile_kwh', 'restitue_kwh_an', 'stocke_kwh_an', 'cycles_an',
              'consommation_kwh', 'production_kwh', 'autoconsomme_kwh_an', 'direct_kwh_an', 'injection_kwh_an',
              'soutirage_kwh_an', 'pertes_kwh_an', 'variation_stock_kwh_an', 'ecretage_recupere_kwh_an',
              'par_mois', 'empreinte')
_CLES_AVEC = ('autoconsomme_avec_kwh', 'economie_avec_mad', 'facture_apres_avec_mad')
_ENERGIE = ('production_kwh', 'consommation_kwh', 'autoconsomme_kwh', 'export_kwh', 'import_reseau_kwh',
            'pertes_batterie_kwh', 'variation_stock_kwh', 'ecretage_recupere_kwh', 'charge_reseau_kwh')
_A_FAIRE = 'relancer la simulation du calepinage du devis'


def _nombre(valeur):
    if isinstance(valeur, bool):
        return None
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def _dict(valeur):
    return valeur if isinstance(valeur, dict) else {}


def _ecart(a, b):
    return abs(a - b) / b if b else float('inf')


def empreinte_servi(servi):
    """Empreinte du bilan servi par le calepinage (``None`` sans bilan)."""
    if not isinstance(servi, dict):
        return None
    brut = json.dumps(servi, sort_keys=True, default=str, ensure_ascii=True)
    return hashlib.sha256(brut.encode('ascii')).hexdigest()[:16]


def _mois_du_calepinage(par_mois):
    """Les douze lignes du calepinage rangées janvier → décembre, ou ``None``."""
    if not isinstance(par_mois, list) or len(par_mois) != 12:
        return None
    rangees = {}
    for ligne in par_mois:
        numero = _nombre(_dict(ligne).get('mois'))
        if numero is None or int(numero) not in range(1, 13):
            return None
        rangees[int(numero)] = ligne
    return [rangees[i] for i in range(1, 13)] if len(rangees) == 12 else None


def bilan_depuis_servi(servi, *, capacite_utile_kwh, mois_devis):
    """``(bilan | None, motif)`` — PUR. ``servi`` : le bilan batterie du calepinage
    (``batterie.total`` + ``perime`` + ``autoconsommation`` {par_mois, energie}) ;
    ``mois_devis`` : les douze mois de l'étude du devis (consommation et production
    affichées). Chaque refus dit ce qui ne va pas et quoi faire."""
    if not isinstance(servi, dict):
        return None, f'aucune simulation de batterie au calepinage : {_A_FAIRE}'
    if servi.get('perime'):
        return None, f'la simulation du calepinage est périmée : {_A_FAIRE}'
    strategie = servi.get('strategie')
    if strategie != 'autoconso':
        return None, (f'la batterie du calepinage suit la stratégie « {strategie} », pas l’autoconsommation '
                      'du devis : choisir l’autoconsommation au calepinage')
    energie = _dict(servi.get('energie'))
    valeurs = {cle: _nombre(energie.get(cle)) for cle in _ENERGIE}
    for cle in ('capacite_utile_kwh', 'energie_restituee_kwh', 'energie_stockee_kwh'):
        valeurs[cle] = _nombre(servi.get(cle))
    if None in valeurs.values() or valeurs['capacite_utile_kwh'] <= 0:
        return None, f'le bilan de batterie du calepinage est incomplet : {_A_FAIRE}'
    if valeurs['charge_reseau_kwh'] > CHARGE_RESEAU_MAX_KWH:
        return None, 'la batterie du calepinage charge sur le réseau : le devis ne charge que le surplus solaire'
    capacite_devis = _nombre(capacite_utile_kwh)
    if capacite_devis is None or _ecart(valeurs['capacite_utile_kwh'], capacite_devis) > TOLERANCE_CAPACITE:
        return None, ('la capacité utile de la batterie du calepinage diffère de celle du devis : '
                      'mettre la même batterie au calepinage et au devis')
    autoconso = _dict(servi.get('autoconsommation'))
    lignes_b = _mois_du_calepinage(autoconso.get('par_mois'))
    if not _dict(autoconso.get('energie')).get('apres_batterie') or lignes_b is None:
        return None, f'le calepinage ne publie pas son bilan mensuel avec batterie : {_A_FAIRE}'
    if not isinstance(mois_devis, list) or len(mois_devis) != 12:
        return None, 'l’étude du devis n’a pas ses douze mois'
    production_devis = sum(_nombre(m.get('production_kwh')) or 0.0 for m in mois_devis)
    if _ecart(valeurs['production_kwh'], production_devis) > TOLERANCE_PRODUCTION:
        return None, ('la production du calepinage diffère de celle que l’étude du devis affiche : '
                      'mettre à jour le devis depuis le calepinage')
    # Bilan d'énergie du calepinage (CALX63) : production + écrêtage récupéré + charge réseau
    # = autoconsommé + injecté + pertes + variation de stock.
    entree = valeurs['production_kwh'] + valeurs['ecretage_recupere_kwh'] + valeurs['charge_reseau_kwh']
    sortie = (valeurs['autoconsomme_kwh'] + valeurs['export_kwh'] + valeurs['pertes_batterie_kwh']
              + valeurs['variation_stock_kwh'])
    restitue, stocke = valeurs['energie_restituee_kwh'], valeurs['energie_stockee_kwh']
    if restitue <= 0:
        # C1 (lot 69) : ce n'est pas un bilan qui « ne se referme pas », c'est une batterie qui ne sert pas.
        return None, ('la batterie du calepinage n’a rien restitué sur l’année (0 kWh) : le devis vend une '
                      'batterie, un bilan où elle ne sert jamais ne peut pas chiffrer l’option avec batterie ; '
                      f'vérifier au calepinage la batterie posée et sa stratégie, puis {_A_FAIRE}')
    if abs(entree - sortie) > ECART_KWH or valeurs['pertes_batterie_kwh'] < -ECART_KWH \
            or restitue > stocke or restitue > valeurs['autoconsomme_kwh']:
        return None, f'le bilan d’énergie de la batterie du calepinage ne se referme pas : {_A_FAIRE}'
    conso_devis = sum(_nombre(m.get('consommation_kwh')) or 0.0 for m in mois_devis)
    # C1 (lot 69) : une consommation du devis un peu différente de celle du calepinage (dans la
    # tolérance du mois) se dit comme telle, avec les deux valeurs et l'endroit où la corriger.
    motif_conso = (f'la consommation du devis ({conso_devis:.0f} kWh/an) et celle du calepinage '
                   f'({valeurs["consommation_kwh"]:.0f} kWh/an) diffèrent : reprendre au calepinage les mêmes '
                   f'factures que le devis, puis {_A_FAIRE}')
    par_mois, rogne_par_la_conso = [], False
    for numero, (ligne, mois) in enumerate(zip(lignes_b, mois_devis), start=1):
        auto, injection, soutirage, conso_b = (_nombre(ligne.get(cle)) for cle in (
            'autoconsomme_kwh', 'export_reseau_kwh', 'import_reseau_kwh', 'consommation_kwh'))
        conso, production = _nombre(mois.get('consommation_kwh')), _nombre(mois.get('production_kwh'))
        if None in (auto, injection, soutirage, conso_b, conso, production):
            return None, f'le mois {numero} manque au bilan du calepinage : {_A_FAIRE}'
        if abs(conso_b - conso) > max(ECART_KWH, TOLERANCE_CONSO * conso):
            return None, (f'la consommation du mois {numero} diffère entre le devis ({conso:.0f} kWh) et le '
                          f'calepinage ({conso_b:.0f} kWh) : reprendre au calepinage les mêmes factures que '
                          f'le devis, puis {_A_FAIRE}')
        if min(auto, injection, soutirage) < -ECART_KWH or abs(auto + soutirage - conso_b) > ECART_KWH \
                or auto + injection > production * (1 + TOLERANCE_PRODUCTION) + ECART_KWH:
            return None, f'le bilan du mois {numero} au calepinage est physiquement impossible : {_A_FAIRE}'
        if auto > conso + ECART_KWH:
            return None, motif_conso
        rogne_par_la_conso = rogne_par_la_conso or auto > conso
        par_mois.append({'mois': numero, 'autoconsomme_kwh': round(max(0.0, min(auto, conso, production)), 2),
                         'production_livree_kwh': round(max(0.0, auto) + max(0.0, injection), 2),
                         'injection_kwh': round(max(0.0, injection), 2),
                         'soutirage_kwh': round(max(0.0, soutirage), 2)})
    somme = sum(m['autoconsomme_kwh'] for m in par_mois)
    if abs(somme - valeurs['autoconsomme_kwh']) > max(ECART_KWH, 0.001 * valeurs['autoconsomme_kwh']):
        return None, (motif_conso if rogne_par_la_conso
                      else f'les douze mois du calepinage ne refont pas son année : {_A_FAIRE}')
    capacite = valeurs['capacite_utile_kwh']
    return {'source': SOURCE_CALEPINAGE, 'strategie': strategie, 'capacite_utile_kwh': round(capacite, 3),
            'restitue_kwh_an': round(restitue, 1), 'stocke_kwh_an': round(stocke, 1),
            'cycles_an': round(restitue / capacite, 1),
            'consommation_kwh': round(valeurs['consommation_kwh'], 1),
            'production_kwh': round(valeurs['production_kwh'], 1),
            'autoconsomme_kwh_an': round(valeurs['autoconsomme_kwh'], 1),
            'direct_kwh_an': round(valeurs['autoconsomme_kwh'] - restitue, 1),
            'injection_kwh_an': round(valeurs['export_kwh'], 1),
            'soutirage_kwh_an': round(valeurs['import_reseau_kwh'], 1),
            'pertes_kwh_an': round(valeurs['pertes_batterie_kwh'], 1),
            'variation_stock_kwh_an': round(valeurs['variation_stock_kwh'], 1),
            'ecretage_recupere_kwh_an': round(valeurs['ecretage_recupere_kwh'], 1),
            'par_mois': par_mois}, ''


def _taux(numerateur, denominateur):
    return 0.0 if denominateur <= 0 else min(1.0, max(0.0, numerateur / denominateur))


#: C3 (lot 69) — la production LIVRÉE au compteur (autoconsommé + injecté) du calepinage,
#: dénominateur de son taux d'autoconsommation (``DEFINITION_TAUX`` du calepinage).
CLE_PRODUCTION_LIVREE = 'production_livree_avec_kwh'


def _taux_avec(bloc):
    # C3 (lot 69) : le taux d'autoconsommation « avec » est CELUI du calepinage — autoconsommé
    # ÷ production livrée au compteur, pas ÷ production brute (pertes et écrêtage exclus).
    livree = bloc.get(CLE_PRODUCTION_LIVREE)
    production = livree if isinstance(livree, (int, float)) and livree > 0 else bloc['production_kwh']
    bloc['taux_autoconso_avec'] = round(_taux(bloc['autoconsomme_avec_kwh'], production), 4)
    bloc['couverture_avec'] = round(_taux(bloc['autoconsomme_avec_kwh'], bloc['consommation_kwh']), 4)


def devis_lit_le_calepinage(devis):
    """R1 (lot 69) — l'étude rangée du devis porte-t-elle le bilan du calepinage ?"""
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    return isinstance(_dict(params.get('etude_horaire')).get(CLE_BLOC), dict)


def taux_au_compteur(cumul, rendement=None):
    """R1 (lot 69, D-ACAL-311) — le taux d'autoconsommation « avec » d'un cumul du MOTEUR du
    devis (taille comparée, autre profil), recalculé sur la définition du calepinage :
    autoconsommé ÷ production livrée au compteur (autoconsommé + injecté).

    Au régime établi du moteur (``simuler_batterie_jour``), la batterie rend ``η × charge`` :
    les pertes valent ``restitué × (1 − η) / η`` avec ``restitué = avec − sans``, d'où
    ``livrée = production − pertes``. Rien d'autre ne bouge (production affichée, couverture,
    économies : D-ACAL-310). Un cumul déjà au compteur (bloc aligné) ou incomplet est rendu
    tel quel ; le cumul d'entrée n'est jamais modifié."""
    if not isinstance(cumul, dict) or cumul.get(CLE_PRODUCTION_LIVREE):
        return cumul
    try:
        production = float(cumul['production_kwh'])
        restitue = max(0.0, float(cumul['autoconsomme_avec_kwh']) - float(cumul['autoconsomme_sans_kwh']))
    except (KeyError, TypeError, ValueError):
        return cumul
    if not (isinstance(rendement, (int, float)) and 0 < rendement <= 1):
        from apps.ventes.quote_engine.pricing import BATTERY_ROUNDTRIP
        rendement = BATTERY_ROUNDTRIP
    livree = production - restitue * (1 - rendement) / rendement
    if livree <= 0:
        return cumul
    sortie = dict(cumul, **{CLE_PRODUCTION_LIVREE: round(livree, 2)})
    sortie['taux_autoconso_avec'] = round(_taux(float(cumul['autoconsomme_avec_kwh']), livree), 4)
    return sortie


def aligner_bloc(bloc, bilan, *, tranches, charges_fixes_mad):
    """``(bloc aligné | None, motif)`` — PUR (le barème est une fonction pure). Chaque mois
    de l'option « avec » prend l'autoconsommation du calepinage telle quelle ; le bloc
    d'entrée n'est jamais modifié, seules les clés « avec » bougent."""
    from apps.ventes.quote_engine import bareme

    mois = bloc.get('mois') if isinstance(bloc, dict) else None
    if not isinstance(mois, list) or len(mois) != 12 or not isinstance(bloc.get('annuel'), dict):
        return None, 'l’étude du devis n’a pas ses douze mois'
    if bloc.get(CLE_BLOC):
        return None, 'bloc déjà aligné'
    if bloc.get('glitch'):
        return None, 'l’étude du devis compte les pointes à cinq minutes : son moteur reste'
    par_mois = _dict(bilan).get('par_mois')
    if not isinstance(par_mois, list) or len(par_mois) != 12:
        return None, f'le bilan du calepinage n’a pas ses douze mois : {_A_FAIRE}'
    kwargs = {'tranches': tranches, 'charges_fixes_mad': charges_fixes_mad}

    def factures(m, auto):
        return bareme.economie_deux_factures_mad(
            m['consommation_kwh'], max(0.0, m['consommation_kwh'] - auto), jours=m['jours'], **kwargs)

    # Double contrôle : le barème rejoué sur le moteur rend SES économies, sinon on n'y touche pas.
    for m in mois:
        if abs(factures(m, m['autoconsomme_avec_kwh'])['economie_mad'] - m['economie_avec_mad']) \
                > TOLERANCE_BAREME_MAD:
            return None, 'le barème ne se rejoue pas sur l’étude du devis : son moteur reste'
    annuel = bloc['annuel']
    # pricing plancherait « avec » sur « sans » : ce serait un troisième chiffre, on refuse.
    if sum(ligne['autoconsomme_kwh'] for ligne in par_mois) < annuel['autoconsomme_sans_kwh'] - ECART_KWH:
        return None, ('avec batterie, le calepinage autoconsomme moins que l’étude sans batterie du devis : '
                      f'{_A_FAIRE}')
    sortie = dict(bloc, mois=[], annuel=dict(annuel),
                  saisons={s: dict(v) for s, v in (bloc.get('saisons') or {}).items()})
    for cumul in (sortie['annuel'], *sortie['saisons'].values()):
        cumul[CLE_PRODUCTION_LIVREE] = 0.0
    for m, ligne in zip(mois, par_mois):
        auto = ligne['autoconsomme_kwh']
        eco = factures(m, auto)
        livree = ligne.get('production_livree_kwh')
        if not isinstance(livree, (int, float)) or livree <= 0:
            livree = ligne['autoconsomme_kwh'] + ligne.get('injection_kwh', 0.0)
        neuf = dict(m, autoconsomme_avec_kwh=round(auto, 2), economie_avec_mad=round(eco['economie_mad'], 2),
                    facture_apres_avec_mad=round(eco['facture_apres_mad'], 2),
                    **{CLE_PRODUCTION_LIVREE: round(livree, 2)})
        _taux_avec(neuf)
        sortie['mois'].append(neuf)
        for cumul in (sortie['annuel'], sortie['saisons'].get(m.get('saison'))):
            if cumul is not None:
                for cle in _CLES_AVEC:
                    cumul[cle] = round(cumul[cle] + neuf[cle] - m[cle], 2)
                cumul[CLE_PRODUCTION_LIVREE] = round(cumul[CLE_PRODUCTION_LIVREE] + neuf[CLE_PRODUCTION_LIVREE], 2)
    for cumul in (sortie['annuel'], *sortie['saisons'].values()):
        _taux_avec(cumul)
    sortie[CLE_BLOC] = dict(
        bilan, taux_autoconso_avec_moteur=annuel.get('taux_autoconso_avec'),
        couverture_avec_moteur=annuel.get('couverture_avec'),
        autoconsomme_avec_moteur_kwh=annuel.get('autoconsomme_avec_kwh'),
        economie_avec_moteur_mad=annuel.get('economie_avec_mad'))
    return sortie, ''


def _en_memoire(devis):
    """Le devis du moteur de conception : jamais enregistré, son bilan posé par le moteur."""
    return not getattr(devis, 'pk', None) and hasattr(devis, ATTRIBUT_BILAN)


def _hors_champ(devis, bloc):
    """Motif pour lequel le calepinage ne concerne pas ce bloc ('' s'il le concerne)."""
    if devis is None or not (getattr(devis, 'pk', None) or _en_memoire(devis)):
        return 'devis non enregistré'
    if not regles_au_moins(devis, REGLES_COURANTES):
        return 'règles d’avant le 21/11'
    if getattr(devis, 'mode_installation', None) != 'residentiel':
        return 'marché non résidentiel'
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return 'étude sans batterie'
    return ''


def _brouillon(devis):
    return getattr(devis, 'statut', 'brouillon') == 'brouillon'


def servi_du_devis(devis):
    """``(bilan servi | None, lisible)`` — lecture seule, par la porte ``ventes.selectors_calepinage``."""
    if _en_memoire(devis):
        return getattr(devis, ATTRIBUT_BILAN), True
    try:
        from apps.ventes.selectors_calepinage import bilan_batterie_du_calepinage
        return bilan_batterie_du_calepinage(devis.pk, getattr(devis, 'company', None)), True
    except Exception:  # noqa: BLE001 — lecture cross-app, jamais bloquante (D-ENF22-BLE001)
        logger.warning('bilan batterie illisible (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return None, False


def _bilan_range(devis):
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    etude = params.get('etude_horaire') if isinstance(params.get('etude_horaire'), dict) else {}
    for range_ in (etude.get(CLE_BLOC), params.get(CLE_BATTERIE_ENVOI)):
        if isinstance(range_, dict) and range_.get('restitue_kwh_an') and isinstance(range_.get('par_mois'), list):
            return {cle: range_[cle] for cle in CLES_BILAN if cle in range_}, ''
    return None, 'aucun bilan de batterie rangé à l’envoi'


def _diagnostic(devis, bloc, *, lire_vivant=False):
    """``(bilan | None, motif, empreinte du bilan lu)``."""
    motif = _hors_champ(devis, bloc)
    if motif:
        return None, motif, None
    if not _brouillon(devis) and not lire_vivant:
        bilan, motif = _bilan_range(devis)
        return bilan, motif, (bilan or {}).get('empreinte')
    servi, lisible = servi_du_devis(devis)
    empreinte = empreinte_servi(servi)
    if not lisible:
        return None, 'le calepinage du devis est illisible : rouvrir le calepinage', None
    if servi is None:
        return None, MOTIF_SANS_BILAN, None
    bilan, motif = bilan_depuis_servi(servi, capacite_utile_kwh=bloc.get('batterie_kwh_utile'),
                                      mois_devis=bloc.get('mois'))
    if bilan is not None:
        bilan['empreinte'] = empreinte
    return bilan, motif, empreinte


def diagnostic_bilan_batterie(devis, bloc, *, lire_vivant=False):
    """``(bilan | None, motif)`` du devis pour son bloc horaire ``bloc``."""
    return _diagnostic(devis, bloc, lire_vivant=lire_vivant)[:2]


def _tarifs(devis, *, lecture_seule=False):
    """``(tranches, charges fixes)``. ``lecture_seule`` : ``None`` quand la société n'a
    pas de réglage tarifaire (``TariffSettings.get`` le créerait — on ne crée rien)."""
    company = getattr(devis, 'company', None)
    if lecture_seule:
        from apps.parametres.models_tariff import TariffSettings
        if company is None or not TariffSettings.objects.filter(company=company).exists():
            return None
    from apps.ventes.etude_horaire import _reglages_tarifaires
    return _reglages_tarifaires(company)


def bloc_aligne_du_devis(devis, bloc, *, lire_vivant=False, tarifs=None):
    """``(bloc, motif, empreinte)`` — LA fonction unique : le bloc horaire du devis dont la
    batterie est celle du calepinage, ou le bloc tel quel et le motif qui l'en empêche."""
    bilan, motif, empreinte = _diagnostic(devis, bloc, lire_vivant=lire_vivant)
    if bilan is None:
        return bloc, motif, empreinte
    tranches, charges_fixes = tarifs if tarifs is not None else _tarifs(devis)
    aligne, motif = aligner_bloc(bloc, bilan, tranches=tranches, charges_fixes_mad=charges_fixes)
    return (bloc, motif, empreinte) if aligne is None else (aligne, '', empreinte)


def batterie_unique(devis, bloc):
    """Le bloc horaire calculé par ``etude_horaire_pour_devis``, aligné (ou intact).
    Brouillon concerné et refusé : le motif est gardé sous :data:`CLE_REFUS`
    (avec l'empreinte du bilan lu), jamais un repli silencieux. Sans bilan servi
    (:data:`MOTIF_SANS_BILAN`) il n'y a rien à lire : le bloc reste tel quel, sans clé."""
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return bloc
    sortie, motif, empreinte = bloc_aligne_du_devis(devis, bloc)
    if motif and motif != MOTIF_SANS_BILAN and _brouillon(devis) and not _hors_champ(devis, bloc):
        return dict(bloc, **{CLE_REFUS: {'motif': motif, 'empreinte': empreinte}})
    return sortie


def motif_refus(devis):
    """Le motif pour lequel le brouillon ne lit pas la batterie du calepinage ('' sinon)."""
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    return _dict(_dict(params.get('etude_horaire')).get(CLE_REFUS)).get('motif') or ''


#: C1 (lot 69) — le geste de la ligne « à régler » quand le brouillon ne lit pas la batterie.
GESTE_REFUS = ('ouvrir le calepinage du devis et faire ce qui est indiqué : l’étude du devis se met à jour '
               'à la simulation suivante')


def refus_a_regler(devis):
    """C1 (lot 69) — le repli n'est jamais muet : ``{cause, geste}`` quand un BROUILLON
    n'a pas pu lire la batterie du calepinage (l'option avec batterie garde alors le
    calcul du devis), ``None`` sinon. Ligne NON bloquante du contrôle avant envoi."""
    if not _brouillon(devis):
        return None
    motif = motif_refus(devis)
    if not motif:
        return None
    return {'cause': f'le devis n’a pas pu lire la batterie du calepinage : {motif}', 'geste': GESTE_REFUS}


def origine_de_l_option_avec(devis):
    """ACAL2148 (L93F, Z5) — l'économie « avec batterie » que CE devis porte vient de son propre calcul, pas de la
    simulation du calepinage : la phrase pour l'ÉQUIPE (fiche du devis, éditeur), jamais pour le client. ``None``
    sans batterie à l'étude, hors résidentiel, ou quand la simulation est bien celle qui est lue. Lit l'étude
    rangée seule ; aucun recalcul, aucune requête."""
    params = _dict(getattr(devis, 'etude_params', None))
    bloc = _dict(params.get('etude_horaire'))
    if getattr(devis, 'mode_installation', None) != 'residentiel' or not bloc.get('batterie_kwh_utile') \
            or isinstance(bloc.get(CLE_BLOC), dict):
        return None
    motif = motif_refus(devis)
    return ('Option avec batterie : l’économie vient du calcul du devis, pas d’une simulation de batterie au '
            'calepinage%s.' % (f' ({motif})' if motif else ''))


def batterie_servie_a_jour(devis, bloc):
    """Le bilan du calepinage lu par ce bloc est-il encore celui du calepinage ? Toujours
    vrai hors brouillon ou hors champ. Le calepinage ne sert aucun bilan : à jour sans
    trace (rien à lire, rien de lu), périmé avec une trace (lecture ou refus d'avant).
    Il sert un bilan : un brouillon sans trace est périmé."""
    if not isinstance(bloc, dict) or not _brouillon(devis) or _hors_champ(devis, bloc):
        return True
    servi, lisible = servi_du_devis(devis)
    return lisible and trace_a_jour(bloc, servi)


def trace_a_jour(bloc, servi):
    """La trace du bloc (lecture ou refus) est-elle celle du bilan ``servi`` ? PUR."""
    trace = bloc.get(CLE_BLOC) if isinstance(bloc.get(CLE_BLOC), dict) else bloc.get(CLE_REFUS)
    if servi is None:
        return not isinstance(trace, dict)
    return isinstance(trace, dict) and trace.get('empreinte') == empreinte_servi(servi)


def bilan_a_ranger_a_l_envoi(devis):
    """Le bilan que le BROUILLON imprime, lu AVANT la bascule de statut ; ``None`` sans
    bilan ou quand il n'est plus celui du calepinage (un bilan périmé n'est jamais rangé)."""
    params = devis.etude_params if isinstance(getattr(devis, 'etude_params', None), dict) else {}
    bloc = params.get('etude_horaire')
    if not isinstance(bloc, dict) or not isinstance(bloc.get(CLE_BLOC), dict):
        return None
    if not batterie_servie_a_jour(devis, bloc):
        return None
    return {cle: bloc[CLE_BLOC][cle] for cle in CLES_BILAN if cle in bloc[CLE_BLOC]}


def comparaison_du_devis(devis):
    """Ligne de la commande de contrôle (LECTURE SEULE, brouillons) : autoconsommation,
    couverture et économies « avec batterie » du moteur (avant) et du calcul unique
    (après) ; écart en points et en MAD par an."""
    params = devis.etude_params if isinstance(devis.etude_params, dict) else {}
    bloc = params.get('etude_horaire')
    if not isinstance(bloc, dict) or not bloc.get('batterie_kwh_utile'):
        return None
    trace = bloc.get(CLE_BLOC)
    if isinstance(trace, dict):
        avant = (trace.get('taux_autoconso_avec_moteur'), trace.get('couverture_avec_moteur'),
                 trace.get('economie_avec_moteur_mad'))
        apres_bloc, motif = bloc, 'déjà aligné'
    else:
        annuel = _dict(bloc.get('annuel'))
        avant = (annuel.get('taux_autoconso_avec'), annuel.get('couverture_avec'), annuel.get('economie_avec_mad'))
        tarifs = _tarifs(devis, lecture_seule=True)
        if tarifs is None:
            apres_bloc, motif = bloc, 'société sans réglage tarifaire : rien n’est créé, écart non calculé'
        else:
            apres_bloc, motif, _ = bloc_aligne_du_devis(devis, bloc, lire_vivant=True, tarifs=tarifs)
    annuel_apres = _dict(apres_bloc.get('annuel'))
    apres = (annuel_apres.get('taux_autoconso_avec'), annuel_apres.get('couverture_avec'),
             annuel_apres.get('economie_avec_mad'))
    ecart = ecart_mad = None
    if None not in avant + apres:
        ecart = round(abs(apres[0] - avant[0]) * 100, 2)
        ecart_mad = round(apres[2] - avant[2], 2)
    societe = getattr(devis, 'company', None)
    # Lot 69 (C6) — l'option SANS : le calcul unique ne la touche pas (même valeur avant
    # et après), elle est listée pour que chaque chiffre du devis soit vu.
    return {'reference': getattr(devis, 'reference', ''), 'statut': getattr(devis, 'statut', ''),
            'societe_id': getattr(devis, 'company_id', None) or getattr(societe, 'pk', None),
            'societe_nom': getattr(societe, 'nom', None) or getattr(societe, 'name', None),
            'autoconso_sans': annuel_apres.get('taux_autoconso_sans'),
            'economie_sans_mad': annuel_apres.get('economie_sans_mad'),
            'autoconso_avant': avant[0], 'autoconso_apres': apres[0],
            'couverture_avant': avant[1], 'couverture_apres': apres[1],
            'economie_avant_mad': avant[2], 'economie_apres_mad': apres[2],
            'ecart_points': ecart, 'ecart_mad': ecart_mad, 'motif': motif}
