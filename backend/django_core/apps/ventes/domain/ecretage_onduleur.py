"""L'écrêtage de l'onduleur VENDU, rangé sur le devis (fondateur 04/12/2026).

D1 — jamais la règle des 80 % sur la page client : l'onduleur se juge par
l'écrêtage de la SIMULATION du calepinage, calculé avec l'onduleur des
LIGNES du devis (option par option), même si le calepinage n'en désigne
aucun. D2 — l'échelle des batteries lit ce bloc pour dire si l'onduleur
vendu tient un champ agrandi (≤ 2 %). D3 — la page client propose le modèle
supérieur quand la perte atteint 1 %.

LE CALCUL (job Celery ``ventes.calculer_ecretage_onduleur``, jamais dans une
requête) : pour chaque option qui vend UN modèle d'onduleur,
  (a) simulation à blanc du calepinage avec l'onduleur vendu (kW × quantité) ;
  (b) idem avec le modèle SUPÉRIEUR (même famille hybride/réseau, même phase,
      plus petit kW au-dessus, tarifé, catalogue de la société) ;
  (c) champ agrandi / champ de l'option ≠ champ simulé : l'histogramme de
      puissance de (a) mis à l'échelle (``calepinage.services.ecretage_devis``).
Le gain en dirhams REJOUE l'étude horaire du devis avec la production
augmentée des kWh récupérés (les kWh écrêtés sont de midi, surtout injectés :
jamais valorisés au prix plein du kWh) — résidentiel seulement ; ailleurs le
gain reste ``None`` et rien n'est recommandé.

L'EMPREINTE (:func:`empreinte`, inventaire dans :func:`_entrees_du_bloc`) couvre
TOUTES les entrées lues par le calcul du bloc ; elle est rangée avec le bloc :
un BROUILLON qui ne la retrouve pas ne sert RIEN. Aucun statut, aucune ligne,
aucun total n'est touché (règle #4).
"""
from __future__ import annotations

import contextlib
import hashlib
import json
import logging

logger = logging.getLogger(__name__)

CLE = 'onduleur_ecretage'
#: 2 (lot 69, ecretage-envoi, E2) : l'empreinte couvre TVA, mode, entrées de
#: l'étude, batterie, kWc de l'étude et modèle supérieur. Un brouillon au bloc
#: v1 n'est plus servi jusqu'au job suivant ; un devis engagé garde le sien
#: tel quel (:func:`bloc_frais` ne relit ni la version ni l'empreinte).
VERSION = 2
#: D3 — le bloc « onduleur supérieur » n'est montré qu'à partir de 1 %.
SEUIL_AFFICHAGE_PCT = 1.0
#: D2 — un palier garde l'onduleur vendu tant que l'écrêtage ≤ 2 %.
SEUIL_PALIER_PCT = 2.0
#: Écart de kWc sous lequel le champ simulé EST celui de l'option.
TOLERANCE_ECHELLE = 0.01


def _num(valeur, defaut=0.0):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return defaut


def _options_du_devis(devis):
    from apps.ventes.domain.dimensionnement_devis import (
        capacite_batterie_des_lignes)
    from apps.ventes.utils.options import has_two_options
    if has_two_options(devis):
        return ('avec', 'sans')
    return ('avec',) if capacite_batterie_des_lignes(devis) else ('sans',)


def onduleur_de_l_option(devis, option):
    """L'onduleur VENDU par l'option : ``{produit_id, designation, kw,
    quantite, prix_unitaire, ttc_brut, hybride, triphase}`` ou ``None``
    (aucun, plusieurs modèles, puissance ou produit illisible)."""
    from apps.ventes.compatibilites import est_triphase_produit
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.catalogue import _parse_kw
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    from apps.ventes.solar_classification import is_any_inverter, is_hybrid_inverter

    onduleurs = []
    for ligne in lignes_vendues_de_l_option(devis, option):
        designation = getattr(ligne, 'designation', '') or ''
        if est(ligne, is_any_inverter, lambda d=designation: is_any_inverter(d), devis=devis):
            onduleurs.append(ligne)
    produits = {getattr(ligne, 'produit_id', None) for ligne in onduleurs}
    if len(produits) != 1 or None in produits:
        return None
    produit = onduleurs[0].produit
    designation = onduleurs[0].designation or produit.nom
    kw = _parse_kw(designation) or _parse_kw(getattr(produit, 'nom', ''))
    quantite = int(sum(_num(ligne.quantite) for ligne in onduleurs))
    if not kw or quantite <= 0:
        return None
    ttc = sum(_num(ligne.quantite) * _num(ligne.prix_unitaire) * _facteur_ttc_ligne(
        produit, designation, devis.taux_tva, devis.company) for ligne in onduleurs)
    return {'produit_id': produit.pk, 'designation': designation, 'kw': kw,
            'quantite': quantite, 'prix_unitaire': str(onduleurs[0].prix_unitaire),
            'ttc_brut': round(ttc, 2),
            'hybride': bool(is_hybrid_inverter(designation) or is_hybrid_inverter(produit.nom)),
            'triphase': bool(est_triphase_produit(produit))}


def onduleur_superieur(devis, vendu):
    """D3 — le modèle SUPÉRIEUR : même famille, même phase, plus petit kW
    strictement au-dessus du kW vendu, tarifé, contrat complet, jamais un
    micro-onduleur ; à kW égal le moins cher. ``{produit_id, designation, kw,
    prix_ttc}`` (TTC catalogue unitaire, avant remise) ou ``None``."""
    from decimal import Decimal

    from apps.stock.selectors import produits_qs
    from apps.ventes.compatibilites import est_triphase_produit
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.catalogue import (
        _filtrer_onduleurs_complets, _has_price, _parse_kw, _pas_micro_onduleur)
    from apps.ventes.solar_classification import is_hybrid_inverter, is_reseau_inverter
    from django.db.models import Q

    famille = is_hybrid_inverter if vendu['hybride'] else is_reseau_inverter
    qs = (produits_qs().filter(Q(company=devis.company) | Q(company__isnull=True),
                               is_archived=False).select_related('fiche_technique'))
    candidats = _filtrer_onduleurs_complets(
        [p for p in qs if famille(p.nom) and _has_price(p) and _pas_micro_onduleur(p)
         and bool(est_triphase_produit(p)) == vendu['triphase']])
    plus_grands = [(_parse_kw(p.nom), Decimal(p.prix_vente), p.pk, p) for p in candidats
                   if (_parse_kw(p.nom) or 0) > vendu['kw'] + 1e-9]
    if not plus_grands:
        return None
    kw, _prix, _pk, produit = min(plus_grands, key=lambda c: (c[0], c[1], c[2]))
    ttc = float(produit.prix_vente) * _facteur_ttc_ligne(
        produit, produit.nom, devis.taux_tva, devis.company)
    return {'produit_id': produit.pk, 'designation': produit.nom, 'kw': kw,
            'prix_ttc': round(ttc, 2)}


def _champ_de_l_option(devis, option):
    from apps.ventes.domain.dimensionnement_devis import lignes_vendues_de_l_option
    from apps.ventes.quote_engine.lignes_classement import panneaux_et_watt_lu
    panneaux, watt = panneaux_et_watt_lu(lignes_vendues_de_l_option(devis, option))
    return int(panneaux or 0), _num(watt)


def _entrees_du_bloc(devis, conception):
    """Lot 69 (ecretage-envoi, E2) — l'inventaire de ce que lit le calcul du
    bloc (:func:`_calculer_bloc`, :func:`_ecretage_option`, :func:`_gain_mad`) :

    * conception : calepinage et variante simulés (``layout_hash``,
      ``hash_simulation``) ;
    * options du devis (deux options, capacité batterie des lignes) ;
    * par option, l'onduleur VENDU entier (produit, désignation, kW,
      quantité, prix unitaire, TTC brut — donc la TVA de la ligne —,
      famille, phase), le champ (panneaux, watt) et le modèle SUPÉRIEUR du
      catalogue (produit, kW, TTC) ;
    * remise (facteur lignes + ``remise_globale``), ``taux_tva``,
      ``mode_installation`` (gain résidentiel seulement) ;
    * étude horaire rejouée : kWc des lignes (``puissances_etude_horaire``),
      empreinte des entrées (consommation, source, ville, GPS, occupation,
      équipements, tarif, jour de référence, ombrage, productible, base de
      production, hors réseau, inclinaison : ``entrees.empreinte_entrees``)."""
    from apps.ventes.domain.dimensionnement_devis import (
        capacite_batterie_des_lignes, facteur_remise_du_devis)
    from apps.ventes.domain.entrees import empreinte_entrees_du_devis
    from apps.ventes.domain.etudes import puissances_etude_horaire

    options = {}
    for option in _options_du_devis(devis):
        vendu = onduleur_de_l_option(devis, option)
        options[option] = {'vendu': vendu, 'champ': list(_champ_de_l_option(devis, option)),
                           'superieur': onduleur_superieur(devis, vendu) if vendu else None}
    return {'v': VERSION, 'layout': conception['layout_hash'],
            'simulation': conception['hash_simulation'], 'options': options,
            'remise': '%.6f' % facteur_remise_du_devis(devis),
            'taux_tva': getattr(devis, 'taux_tva', None),
            'mode_installation': getattr(devis, 'mode_installation', None),
            'batterie': capacite_batterie_des_lignes(devis),
            'kwc_etude': list(puissances_etude_horaire(devis)),
            'entrees': empreinte_entrees_du_devis(devis)}


def empreinte(devis, conception=None):
    """L'empreinte de tout ce qui décide du bloc (:func:`_entrees_du_bloc`),
    ou ``None`` sans conception simulée. ``conception`` :
    ``empreinte_simulation_du_devis``."""
    from apps.calepinage.selectors_devis import empreinte_simulation_du_devis

    if conception is None:
        conception = empreinte_simulation_du_devis(devis.pk, devis.company)
    if conception is None:
        return None
    brut = json.dumps(_entrees_du_bloc(devis, conception), sort_keys=True, default=str)
    return hashlib.sha256(brut.encode('utf-8')).hexdigest()


def bloc_frais(devis):
    """BROUILLON : le bloc rangé SEULEMENT si son empreinte est celle
    d'aujourd'hui. Hors brouillon (lot 69, ecretage-servi) : le bloc figé
    (:func:`calculer_et_ranger` n'y écrit plus) est servi TEL QUEL, sans
    relire l'empreinte du moment — une re-simulation du calepinage après
    l'envoi ne retire pas au client ce qu'il a reçu. Sans bloc : ``None``,
    rien n'est calculé à la volée."""
    bloc = (getattr(devis, 'etude_params', None) or {}).get(CLE)
    if not isinstance(bloc, dict) or not bloc.get('empreinte'):
        return None
    if not est_brouillon(devis):
        return bloc
    try:
        return bloc if bloc['empreinte'] == empreinte(devis) else None
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — une lecture ne casse jamais une page (D-ENF22-BLE001)
        logger.warning('empreinte écrêtage illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return None


def ecretage_au_champ(option_bloc, kwc):
    """``{pct, kwh_an}`` de l'onduleur vendu à ``kwc`` (histogramme mis à
    l'échelle ; le résultat de la simulation tel quel au champ simulé)."""
    from apps.calepinage.services.ecretage_devis import ecretage_mis_a_l_echelle
    simule = (option_bloc or {}).get('vendu') or {}
    kwc_simule = _num((option_bloc or {}).get('kwc_calepinage'))
    if kwc_simule <= 0 or not kwc or kwc <= 0:
        return None
    facteur = float(kwc) / kwc_simule
    if abs(facteur - 1.0) < TOLERANCE_ECHELLE and simule.get('pct') is not None:
        return {'pct': simule['pct'], 'kwh_an': simule.get('kwh_an')}
    return ecretage_mis_a_l_echelle(option_bloc.get('histogramme'), facteur)


# ── LE CALCUL (job Celery et commande de gestion — jamais une requête) ──────

def _gain_mad(devis, option, kwh_recuperes):
    """D3 — DH/an : l'étude horaire du devis REJOUÉE avec la production
    augmentée des kWh récupérés (le champ de l'option à kWc × (1 + ΔkWh ÷
    production)), moins l'étude telle qu'elle est. Résidentiel seulement."""
    if (getattr(devis, 'mode_installation', '') or '').strip().lower() != 'residentiel':
        return None
    if not kwh_recuperes or kwh_recuperes <= 0:
        return 0.0
    from apps.ventes.conception.etudes_lignes import blocs_horaires_des_lignes
    from apps.ventes.domain.etudes import puissances_etude_horaire

    kwc, kwc_sans = puissances_etude_horaire(devis)
    kwc = kwc_sans if option == 'sans' and kwc_sans else kwc
    cle = 'economie_avec_mad' if option == 'avec' else 'economie_sans_mad'
    base = ((blocs_horaires_des_lignes(devis, kwc=kwc)[0] or {}).get('annuel') or {})
    production = _num(base.get('production_kwh'))
    if not kwc or production <= 0 or base.get(cle) is None:
        return None
    plus = ((blocs_horaires_des_lignes(
        devis, kwc=kwc * (1.0 + kwh_recuperes / production))[0] or {}).get('annuel') or {})
    if plus.get(cle) is None:
        return None
    return round(max(0.0, _num(plus[cle]) - _num(base[cle])), 0)


def _au_dirham(montant):
    from decimal import ROUND_HALF_UP, Decimal
    return float(Decimal(str(montant)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def _ecretage_superieur(devis, option, vendu, superieur, bloc, imposer):
    """(b) — l'écrêtage du modèle supérieur au champ de l'option, son surcoût
    TTC remisé, les kWh récupérés et leur gain en dirhams."""
    from apps.calepinage.services.ecretage_devis import (
        EcretageIndisponible, ecretage_mis_a_l_echelle)
    from apps.ventes.domain.dimensionnement_devis import facteur_remise_du_devis

    facteur = bloc['kwc_option'] / bloc['kwc_calepinage']
    ecretage, methode = None, 'histogramme'
    if abs(facteur - 1.0) < TOLERANCE_ECHELLE:
        try:
            simule = imposer(superieur['produit_id'], superieur['kw'])
            ecretage, methode = {'pct': simule['pct'], 'kwh_an': simule['kwh_an']}, 'simulation'
        except EcretageIndisponible:
            logger.info('écrêtage du modèle supérieur : simulation refusée, histogramme')
    if ecretage is None:
        ecretage = ecretage_mis_a_l_echelle(
            bloc['histogramme'], facteur, borne_kw=superieur['kw'] * vendu['quantite'])
    perte = _num((bloc.get('au_champ') or {}).get('kwh_an'))
    recuperes = (round(max(0.0, perte - _num(ecretage['kwh_an'])), 1)
                 if ecretage is not None else None)
    # Le surcoût suit la convention de ``paliers_plancher_vendu.prix_ancre_sur_le_devis`` : facteur
    # de remise du devis × écart CATALOGUE, arrondi au dirham (moitié en haut).
    ecart = superieur['prix_ttc'] * vendu['quantite'] - vendu['ttc_brut']
    surcout = _au_dirham(facteur_remise_du_devis(devis) * ecart)
    return dict(superieur, ecretage=ecretage, methode=methode, surcout_ttc=surcout,
                kwh_recuperes_an=recuperes,
                gain_mad_an=(_gain_mad(devis, option, recuperes) if recuperes is not None else None))


def _ecretage_option(devis, conception, option, *, client=None, simuler=None):
    """(a)+(b) pour une option : le bloc rangé (voir le contrat
    ``contract_samples/onduleur_ecretage.json``, clé ``stocke``)."""
    from apps.calepinage.services.ecretage_devis import (
        EcretageIndisponible, ecretage_onduleur_impose)

    vendu = onduleur_de_l_option(devis, option)
    if vendu is None:
        return {'motif': "aucun modèle d'onduleur unique et lisible sur l'option"}
    panneaux, watt = _champ_de_l_option(devis, option)

    def imposer(produit_id, kw):
        return ecretage_onduleur_impose(
            conception['calepinage'], produit_id=produit_id,
            ac_kw_total=kw * vendu['quantite'], variante=conception['variante'],
            client=client, simuler=simuler)

    onduleur = {cle: vendu[cle] for cle in ('produit_id', 'designation', 'kw', 'quantite')}
    try:
        simule = imposer(vendu['produit_id'], vendu['kw'])
    except EcretageIndisponible as exc:
        return {'onduleur': onduleur, 'motif': str(exc)}
    bloc = {'onduleur': onduleur, 'panneaux': panneaux,
            'kwc_option': round(panneaux * watt / 1000.0, 3) or simule['kwc'],
            'kwc_calepinage': simule['kwc'], 'histogramme': simule['histogramme'],
            'vendu': {cle: simule[cle] for cle in ('pct', 'kwh_an', 'recupere_batterie_kwh')},
            'superieur': None, 'motif': ''}
    bloc['au_champ'] = ecretage_au_champ(bloc, bloc['kwc_option'])
    superieur = onduleur_superieur(devis, vendu)
    if superieur is not None:
        bloc['superieur'] = _ecretage_superieur(devis, option, vendu, superieur, bloc, imposer)
    return bloc


def est_brouillon(devis):
    """Seul un devis BROUILLON reçoit un rangement automatique ; même
    prédicat que ``brouillons.py`` (``Devis.Statut.BROUILLON``). Un objet
    sans statut (fixture) compte comme brouillon, comme ``productible_pose``."""
    from apps.ventes.models import Devis

    return getattr(devis, 'statut', Devis.Statut.BROUILLON) == Devis.Statut.BROUILLON


# ── LA NAISSANCE DU BLOC (lot 69, ecretage-reserves) ────────────────────────
#
# Un devis peut sortir du brouillon AVANT que son calcul en file n'ait tourné :
# l'avenant négocié révise, met le calcul en file et ACCEPTE la version 2 dans
# la même transaction (``negociation.appliquer_prix_negocie``) ; un brouillon
# accepté ou envoyé pendant les 5 s d'attente et la simulation (jusqu'à 600 s).
# Le gel rendait alors ``None`` et le devis n'avait JAMAIS de bloc.
#
# Calcul synchrone écarté : jusqu'à quatre simulations complètes du calepinage
# (``simuler_calepinage(forcer=True)`` par option, onduleur vendu puis
# supérieur), « jamais dans une requête » (``calepinage.services.ecretage_devis``),
# 600 s de plafond pour le job (``tasks.task_calculer_ecretage_onduleur``) —
# dans la transaction verrouillée de l'acceptation.
#
# À la place, un drapeau EXPLICITE posé par le geste d'engagement sur le
# brouillon (:func:`preparer_naissance`) : ``{"naissance": true}`` sous la
# clé, sans empreinte (donc rien n'est servi). Le calcul en file, qui tourne
# après le commit, peut alors ranger UNE fois sur ce devis engagé ; le bloc né
# remplace le drapeau et le gel reprend. Aucun autre devis engagé n'est touché.

#: Clé du drapeau « calcul de naissance » posé à la place du bloc.
CLE_NAISSANCE = 'naissance'

#: Clé, dans le drapeau, de l'empreinte du devis à l'engagement (jamais ``empreinte`` : rien n'est servi).
CLE_EMPREINTE_ENGAGEE = 'empreinte_engagee'

#: Fenêtre (s) pendant laquelle le drapeau ouvre l'écriture sur un devis
#: engagé : le job plafonne à 600 s (``time_limit`` 660 s), plus l'attente en
#: file, avec marge. Passé ce délai, le drapeau n'ouvre plus rien : une
#: re-simulation des semaines plus tard ne fait pas naître un bloc neuf sur un
#: devis envoyé ou accepté (seule ``--reparer-engage`` le peut, voulue et relue).
FENETRE_NAISSANCE_S = 30 * 60

#: Tolérance (s) d'un ``demandee_le`` légèrement dans le futur (horloges).
_AVANCE_TOLEREE_S = 60


def _maintenant():
    from django.utils import timezone

    return timezone.now()


def _age_du_drapeau_s(bloc):
    """L'âge (s) du drapeau, ou ``None`` quand ``demandee_le`` manque ou est illisible."""
    from datetime import datetime

    from django.utils import timezone

    try:
        pose = datetime.fromisoformat(str(bloc.get('demandee_le') or ''))
    except ValueError:
        return None
    if timezone.is_naive(pose):
        pose = timezone.make_aware(pose, timezone.get_default_timezone())
    return (_maintenant() - pose).total_seconds()


def _est_drapeau(bloc):
    return isinstance(bloc, dict) and bloc.get(CLE_NAISSANCE) is True and not bloc.get('empreinte')


def naissance_attendue(devis):
    """Vrai quand le bloc rangé est le drapeau de :func:`preparer_naissance`
    (pas encore de bloc né) ET qu'il a été posé il y a au plus
    :data:`FENETRE_NAISSANCE_S` : un drapeau sans date lisible ou plus vieux
    n'ouvre plus aucune écriture (lot 69, ecretage-envoi). Sans empreinte, le
    drapeau n'est jamais servi, récent ou non (:func:`bloc_frais`)."""
    bloc = (getattr(devis, 'etude_params', None) or {}).get(CLE)
    if not _est_drapeau(bloc):
        return False
    age = _age_du_drapeau_s(bloc)
    return age is not None and -_AVANCE_TOLEREE_S <= age <= FENETRE_NAISSANCE_S


def naissance_a_demander(devis):
    """La DÉCISION, prise sur le BROUILLON avant qu'il ne s'engage
    (``envoi.geler_document_engage``, avant la bascule) : vrai quand le bloc
    manque ou n'est plus frais ET qu'il y a de quoi le calculer (calepinage
    simulé) ou un bloc périmé à masquer. Un devis déjà engagé, un bloc frais
    ou un devis sans calepinage simulé : faux. N'écrit rien."""
    if getattr(devis, 'pk', None) is None or not est_brouillon(devis):
        return False
    if bloc_frais(devis) is not None:
        return False
    if isinstance((devis.etude_params or {}).get(CLE), dict):
        return True  # un bloc périmé (ou illisible) à masquer
    from apps.calepinage.selectors_devis import empreinte_simulation_du_devis
    try:
        return empreinte_simulation_du_devis(devis.pk, devis.company) is not None
    except Exception:  # noqa: BLE001 — conception illisible : aucun bloc à faire naître (D-ENF22-BLE001)
        logger.warning('écrêtage : conception illisible avant engagement de %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return False


@contextlib.contextmanager
def _etat_engage(devis, statut_engage):
    """Projection EN MÉMOIRE de la bascule qui suit le gel, le temps d'une
    lecture (rendue telle qu'elle était à la sortie) : l'acceptation d'un
    brouillon se gèle AVANT que ``accept_devis`` n'écrive statut et
    ``date_acceptation`` (le jour d'acceptation par défaut : aujourd'hui)."""
    from apps.ventes.models import Devis

    if statut_engage is None or getattr(devis, 'statut', None) == statut_engage:
        yield
        return
    statut_avant = devis.statut
    date_avant = getattr(devis, 'date_acceptation', None)
    devis.statut = statut_engage
    if statut_engage == Devis.Statut.ACCEPTE and date_avant is None:
        from django.utils import timezone
        devis.date_acceptation = timezone.localdate()
    try:
        yield
    finally:
        devis.statut = statut_avant
        if statut_engage == Devis.Statut.ACCEPTE:
            devis.date_acceptation = date_avant


def poser_naissance(devis, *, statut_engage=None):
    """La POSE, une fois la naissance décidée (:func:`naissance_a_demander`) :
    drapeau de naissance (jamais servi) et calcul mis en file (après le
    commit). Rend ``True``.

    Lot 69 (ecretage-envoi, F1) — appelée à la FIN du gel, sur l'état D'APRÈS
    gel (statut, ``date_envoi``, base de production et bilan batterie rangés) :
    :data:`CLE_EMPREINTE_ENGAGEE` est l'empreinte que le job relira après le
    commit. Lue en brouillon, elle différait toujours (l'ombrage, la base de
    production et l'inclinaison se lisent autrement hors brouillon) et aucun
    bloc ne naissait. ``statut_engage`` : la bascule encore à venir
    (acceptation), projetée le temps de la lecture (:func:`_etat_engage`).
    Illisible : drapeau posé quand même (il masque un bloc périmé), mais rien
    ne peut naître."""
    try:
        with _etat_engage(devis, statut_engage):
            engagee = empreinte(devis)
    except Exception:  # noqa: BLE001 — rien ne naîtra, le drapeau masque le périmé (D-ENF22-BLE001)
        logger.warning('écrêtage : empreinte illisible à l\'engagement de %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        engagee = None
    from apps.ventes.domain.etude_schema import MOTEUR_ECRETAGE, ecrire

    ecrire(devis, proprietaire=MOTEUR_ECRETAGE,
           **{CLE: {CLE_NAISSANCE: True, 'demandee_le': _maintenant().isoformat(),
                    CLE_EMPREINTE_ENGAGEE: engagee}})
    mettre_en_file(devis.pk, getattr(devis, 'company_id', None))
    return True


def preparer_naissance(devis, *, statut_engage=None):
    """:func:`naissance_a_demander` puis :func:`poser_naissance`, d'un trait
    (un appelant dont l'état ne change plus entre les deux). Rend ``True``
    quand le drapeau est posé."""
    if not naissance_a_demander(devis):
        return False
    return poser_naissance(devis, statut_engage=statut_engage)


class EtatChangePendantLeCalcul(Exception):
    """Le devis (lignes, conception, entrées de l'étude) a changé pendant le
    calcul : le bloc mêlerait deux états, il n'est jamais rangé."""


def _calculer_bloc(devis, *, client=None, simuler=None):
    """Le bloc calculé (sans rien écrire), ou ``None`` sans conception simulée.

    Lot 69 (ecretage-envoi, E1) — UN état cohérent : l'empreinte est relue à
    la FIN du calcul ; si elle a changé depuis le début (remise, lignes,
    dessin, consommation corrigés pendant les simulations), lève
    :class:`EtatChangePendantLeCalcul` : rien n'est rangé, le job mis en file
    par la correction recalcule."""
    from django.utils import timezone

    from apps.calepinage.selectors_devis import empreinte_simulation_du_devis

    conception = empreinte_simulation_du_devis(devis.pk, devis.company)
    if conception is None:
        return None
    debut = empreinte(devis, conception)
    options = {option: _ecretage_option(devis, conception, option, client=client, simuler=simuler)
               for option in _options_du_devis(devis)}
    if empreinte(devis) != debut:
        raise EtatChangePendantLeCalcul(
            'devis %s modifié pendant le calcul de son écrêtage' % getattr(devis, 'pk', '?'))
    return {'version': VERSION, 'empreinte': debut,
            'calcule_le': timezone.now().isoformat(), 'options': options}


def calculer_et_ranger(devis, *, client=None, simuler=None):
    """Calcule le bloc et le range (``etude_schema``, propriétaire
    ``MOTEUR_ECRETAGE``). Sans conception simulée, la clé est RETIRÉE (Z2).
    Rend le bloc rangé, ou ``None``.

    Lot 69 (ecretage-fige) — règle fondateur : un devis envoyé garde ce que
    le client a reçu. Hors BROUILLON, rien n'est calculé ni écrit (rend
    ``None``), sauf la NAISSANCE attendue (:func:`preparer_naissance`) ; la
    réparation d'un devis engagé est un geste voulu et relu
    (:func:`reparer_engage`, commande ``--reparer-engage``).

    Lot 69 (ecretage-envoi, D1-bis/Q5) — ``devis`` est l'instance LUE par le
    job (``executer``, la commande) : le drapeau qu'elle porte est celui du
    job, transmis à :func:`ranger`. Hors brouillon, rien n'est simulé si le
    dessin n'est plus celui de l'engagement.

    Lot 69 (ecretage-envoi, F1) — chaque refus d'un devis engagé est journalisé
    (niveau info, identifiant du devis seulement) avec la garde qui refuse."""
    drapeau = _drapeau_lu(devis)
    if not est_brouillon(devis):
        if not naissance_attendue(devis):
            logger.info('écrêtage onduleur : devis %s engagé, garde naissance_attendue : '
                        'aucun drapeau de naissance dans la fenêtre, rien de calculé', devis.pk)
            return None
        engagee = drapeau.get(CLE_EMPREINTE_ENGAGEE)
        if not engagee:
            logger.info('écrêtage onduleur : devis %s engagé, garde empreinte_engagee : '
                        'drapeau sans empreinte d\'engagement, rien de calculé', devis.pk)
            return None
        if empreinte(devis) != engagee:  # autre dessin que celui de l'engagement : le drapeau expirera seul
            logger.info('écrêtage onduleur : devis %s engagé, garde empreinte_differente : '
                        'état relu différent de celui de l\'engagement, rien de calculé', devis.pk)
            return None
    try:
        bloc = _calculer_bloc(devis, client=client, simuler=simuler)
    except EtatChangePendantLeCalcul:
        # E1 : ni rangé ni retiré (un bloc plus frais peut être là) ; le drapeau reste et expire seul.
        logger.info('écrêtage onduleur : devis %s modifié pendant le calcul, rien de rangé', devis.pk)
        return None
    ranger(devis.pk, bloc, drapeau)
    return bloc


def _refus(devis, garde):
    """Journalise (info, identifiant seulement) la garde de :func:`ranger` qui refuse ; rend ``devis``."""
    logger.info('écrêtage onduleur : devis %s, garde %s : rien de rangé', devis.pk, garde)
    return devis


def _drapeau_lu(devis):
    """Copie du drapeau de naissance porté par ``devis`` (lu par le job), ou ``None``."""
    drapeau = (getattr(devis, 'etude_params', None) or {}).get(CLE)
    return dict(drapeau) if _est_drapeau(drapeau) else None


def ranger(devis_id, bloc, drapeau_du_job=None):
    """Range ``bloc`` sous :data:`CLE`, relu sous verrou ; ``update_fields``
    limité à ``etude_params`` : ni statut ni jeton d'édition (règle #4).
    Le statut est relu SOUS le verrou : un devis passé hors BROUILLON entre
    le calcul et l'écriture n'est pas réécrit (lot 69, ecretage-fige), sauf
    s'il attend encore la naissance de son bloc (ecretage-reserves).

    Lot 69 (ecretage-envoi, D1-bis/Q5) — hors brouillon, le SEUL bloc qui
    naît est celui d'un job qui a lu le devis APRÈS son engagement
    (``drapeau_du_job`` identique au drapeau relu, même ``demandee_le``) et
    calculé sur le dessin de l'engagement (``bloc['empreinte']`` égale
    :data:`CLE_EMPREINTE_ENGAGEE`). Sinon rien n'est écrit et le drapeau
    reste (au job à jour, ou il expire seul) : un job parti en brouillon
    (lu avant la pose du drapeau) ou un nouveau
    dessin après l'envoi ne fait jamais naître de bloc.

    Lot 69 (ecretage-envoi, E1) — le devis RELU sous le verrou doit encore
    porter l'empreinte du bloc : hors brouillon celle de l'engagement (un
    devis envoyé corrigé sur place depuis ne fait naître aucun bloc, le
    drapeau expire), en brouillon celle du bloc (sinon rien n'est écrit ni
    retiré : le job mis en file par la correction recalcule)."""
    from django.db import transaction

    from apps.ventes.domain.etude_schema import MOTEUR_ECRETAGE, appliquer
    from apps.ventes.models import Devis

    with transaction.atomic():
        devis = Devis.objects.select_for_update().filter(pk=devis_id).first()
        if devis is None:
            return None
        if not est_brouillon(devis):
            if not naissance_attendue(devis) or drapeau_du_job is None:
                return _refus(devis, 'naissance_attendue_sous_verrou')
            relu = (devis.etude_params or {}).get(CLE)
            engagee = relu.get(CLE_EMPREINTE_ENGAGEE)
            if relu != drapeau_du_job or bloc is None or not engagee or bloc.get('empreinte') != engagee:
                return _refus(devis, 'drapeau_ou_bloc_d_un_autre_engagement')
            if empreinte(devis) != engagee:
                return _refus(devis, 'empreinte_differente_sous_verrou')
        elif bloc is not None and bloc.get('empreinte') != empreinte(devis):
            return _refus(devis, 'brouillon_modifie_depuis_le_calcul')
        if bloc is None and CLE not in (devis.etude_params or {}):
            return devis
        appliquer(devis, proprietaire=MOTEUR_ECRETAGE, **{CLE: bloc})
        devis.save(update_fields=['etude_params'])
    return devis


# ── LA RÉPARATION VOLONTAIRE D'UN DEVIS ENGAGÉ (lot 69, ecretage-reserves) ──
#
# Règle fondateur du 03/12/2026 (``core/passe_outre.py``) : un gel par statut
# est la règle de l'équipe, jamais une impasse pour le Directeur. Ici la porte
# est la commande ``calculer_ecretage_onduleur --reparer-engage <id>`` (accès
# serveur) : un devis à la fois, l'ancien et le nouveau bloc montrés côte à
# côte, rien d'écrit sans ``--appliquer``, une ligne au journal quand elle écrit.

class ReparationRefusee(Exception):
    """Refus nommé de :func:`reparer_engage` (le message dit pourquoi)."""


def _signe_electroniquement(devis):
    """Le client a signé en ligne : même définition que ``selectors_calepinage.devis_est_signe``,
    relue en base (une acceptation au bureau, sans consentement, n'en est pas une)."""
    from django.db.models import Q

    from apps.ventes.models import DevisSignature

    return DevisSignature.objects.filter(
        Q(consentement_explicite=True) | Q(consent_esign=True), devis_id=devis.pk).exists()


def reparer_engage(devis, *, appliquer=False, client=None, simuler=None):
    """Recalcule le bloc d'un devis ENGAGÉ (hors brouillon) : rend
    ``(ancien, nouveau, ecrit)``. Sans ``appliquer``, RIEN n'est écrit (aperçu).
    Avec ``appliquer`` : le nouveau bloc est rangé sous verrou (statut et
    signature relus), une note au journal du devis et une ligne de passe-outre
    au journal d'activité (``core.passe_outre.tracer``). Lève
    :class:`ReparationRefusee` pour un brouillon (la voie ordinaire le calcule)
    ou un devis signé électroniquement (sa preuve porte le contenu signé)."""
    reference = getattr(devis, 'reference', '?')
    if est_brouillon(devis):
        raise ReparationRefusee(
            'Le devis %s est un brouillon : la commande sans --reparer-engage le calcule.' % reference)
    if _signe_electroniquement(devis):
        raise ReparationRefusee(
            'Le devis %s est signé électroniquement : son bloc ne se répare pas, révisez-le.' % reference)
    ancien = (getattr(devis, 'etude_params', None) or {}).get(CLE)
    try:
        nouveau = _calculer_bloc(devis, client=client, simuler=simuler)
    except EtatChangePendantLeCalcul as exc:
        raise ReparationRefusee(
            'Le devis %s a changé pendant le calcul : relancez la réparation.' % reference) from exc
    if not appliquer:
        return ancien, nouveau, False

    from django.db import transaction

    from apps.ventes import activity
    from apps.ventes.domain.etude_schema import MOTEUR_ECRETAGE, appliquer as fusionner_cles
    from apps.ventes.models import Devis
    from core import passe_outre

    with transaction.atomic():
        verrou = (Devis.objects.select_for_update()
                  .filter(pk=devis.pk, company_id=devis.company_id).first())
        if verrou is None:
            raise ReparationRefusee('Le devis %s est introuvable.' % reference)
        if est_brouillon(verrou) or _signe_electroniquement(verrou):
            raise ReparationRefusee(
                'Le devis %s a changé pendant le calcul : relancez la réparation.' % reference)
        ancien = (verrou.etude_params or {}).get(CLE)
        fusionner_cles(verrou, proprietaire=MOTEUR_ECRETAGE, **{CLE: nouveau})
        verrou.save(update_fields=['etude_params'])
        texte = ("Écrêtage de l'onduleur recalculé sur le devis %s engagé (réparation volontaire, "
                 'commande calculer_ecretage_onduleur) : empreinte %s remplacée par %s.'
                 % (reference, (ancien or {}).get('empreinte') or 'aucune',
                    (nouveau or {}).get('empreinte') or 'aucune (bloc retiré)'))
        activity.log_devis_note(verrou, None, texte)
        passe_outre.tracer(verrou, texte, changes=[{
            'field': 'etude_params.%s' % CLE, 'old': (ancien or {}).get('empreinte'),
            'new': (nouveau or {}).get('empreinte')}])
    logger.info('écrêtage : bloc du devis engagé %s réparé', reference)
    return ancien, nouveau, True


#: Le marqueur de cache qui regroupe les demandes rapprochées (s).
DUREE_MARQUEUR_S = 120


def mettre_en_file(devis_id, company_id):
    """Met UN job en file après la transaction (regroupé par devis). Ne lève
    jamais : un échec est rattrapé par l'empreinte (rien de périmé n'est
    servi) et par la commande ``calculer_ecretage_onduleur``."""
    from django.core.cache import cache
    from django.db import transaction

    def lancer():
        cle = 'ventes:ecretage_onduleur:%s' % devis_id
        try:
            if not cache.add(cle, 1, DUREE_MARQUEUR_S):
                return
            from apps.ventes.tasks import task_calculer_ecretage_onduleur
            task_calculer_ecretage_onduleur.apply_async(
                kwargs={'devis_id': devis_id, 'company_id': company_id},
                countdown=5, retry=False)
        except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
            cache.delete(cle)
            logger.warning('écrêtage onduleur non mis en file (devis %s)', devis_id, exc_info=True)

    try:
        transaction.on_commit(lancer)
    except Exception:  # noqa: BLE001 — jamais bloquant (D-ENF22-BLE001)
        logger.warning('écrêtage onduleur : on_commit indisponible', exc_info=True)


def executer(devis_id, company_id):
    """Corps du job : relit le devis borné société, calcule, range."""
    from django.core.cache import cache

    from apps.ventes.models import Devis

    cache.delete('ventes:ecretage_onduleur:%s' % devis_id)
    devis = Devis.objects.filter(pk=devis_id, company_id=company_id).first()
    if devis is None:
        return None
    drapeau = (devis.etude_params or {}).get(CLE)
    drapeau = dict(drapeau) if _est_drapeau(drapeau) else None
    empreinte_du_job = _ILLISIBLE
    try:
        if drapeau is not None:
            empreinte_du_job = empreinte(devis)
        return calculer_et_ranger(devis)
    except Exception:  # noqa: BLE001 — drapeau retiré puis erreur re-levée (D-ENF22-BLE001)
        logger.warning('écrêtage onduleur : calcul en échec pour le devis %s', devis_id, exc_info=True)
        if drapeau is not None:
            retirer_naissance(devis_id, drapeau, empreinte_du_job)
        raise


#: Empreinte du job inconnue (illisible au départ) : le drapeau n'est pas retiré.
_ILLISIBLE = object()


def retirer_naissance(devis_id, drapeau_du_job, empreinte_du_job):
    """Après un job en échec (y compris ``SoftTimeLimitExceeded``) : retire,
    sous verrou, le drapeau de naissance que CE job a lu, si le devis est
    encore dans l'état que ce job calculait (même empreinte). Le devis reste
    sans bloc (rien de servi) ; la voie voulue reste ``--reparer-engage``.

    Lot 69 (ecretage-envoi, O1) : un vieux job (état périmé, ou drapeau posé
    après sa lecture) qui échoue laisse le drapeau au job à jour en file ; au
    pire le drapeau expire seul (:data:`FENETRE_NAISSANCE_S`). Un bloc né
    n'est jamais touché. Ne lève jamais : l'erreur du job reste celle qui
    remonte."""
    from django.db import transaction

    from apps.ventes.domain.etude_schema import MOTEUR_ECRETAGE, appliquer
    from apps.ventes.models import Devis

    if empreinte_du_job is _ILLISIBLE:
        return False
    try:
        with transaction.atomic():
            devis = Devis.objects.select_for_update().filter(pk=devis_id).first()
            if devis is None or (devis.etude_params or {}).get(CLE) != drapeau_du_job:
                return False
            if empreinte(devis) != empreinte_du_job:
                return False
            appliquer(devis, proprietaire=MOTEUR_ECRETAGE, **{CLE: None})
            devis.save(update_fields=['etude_params'])
        return True
    except Exception:  # noqa: BLE001 — l'erreur du job prime (D-ENF22-BLE001)
        logger.warning('écrêtage onduleur : drapeau de naissance non retiré (devis %s)', devis_id, exc_info=True)
        return False
