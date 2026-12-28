"""ACAL999 (D-ACAL-36) — LE résolveur de la base de production d'un devis.

Brouillon résidentiel de niveau 15 : la pose réelle SERVIE par le calepinage
(``apps.calepinage.selectors_devis.productible_pose_servi``, contrat
``calepinage_productible_pose.json``) ; devis non brouillon : la base RANGÉE
au bloc horaire (``etude_params.etude_horaire.base_production``), jamais la
simulation vivante (même gel qu'ACON20). ``None`` ⇒ chemin d'aujourd'hui.
Ne lève jamais.
"""
from __future__ import annotations

import contextlib
import contextvars
import logging

from apps.ventes.coherence.registre import TOLERANCES
from apps.ventes.domain.regles_calcul import (
    REGLES_POSE_REELLE_2111, regles_au_moins)

logger = logging.getLogger('apps.ventes.etude_horaire')

SOURCE_POSE = 'calepinage_enregistre'
#: ADEV155 (D-ACAL-108, niveau 15 seulement) — la base du PLAN PAR DÉFAUT d'un lead sans
#: toit tracé (``conception/porte_calepinage.productible_du_plan_par_defaut``).
SOURCE_PLAN_PAR_DEFAUT = 'plan_par_defaut'
#: ACAL1237 — la base rangée À L'ENVOI (``domain/envoi.geler_document_engage``) quand le bloc
#: horaire n'en porte pas (sans 12 mois de consommation, l'étude horaire est ``None``).
CLE_BASE_ENVOI = 'base_production_envoi'


#: Lot 12 (devis 620 de la copie) — la simulation a lu un onduleur ou un module absent des lignes.
MOTIF_MATERIEL = ('onduleur ou module simulé absent des lignes du devis : '
                  'relancez la simulation avec le matériel du devis')
#: ACAL2147 (D-ACAL-310) — le motif rendu AVEC la base d'une simulation incomplète : la production
#: retenue est celle du rapport d'étude, et ce qui manque est dit (``%s`` : le motif du contrat).
MOTIF_INCOMPLET_RETENU = ("production du rapport d'étude retenue, simulation incomplète "
                          "(borne haute) : %s")


def _materiel_etranger(servi, produits):
    """Vrai quand le module ou l'onduleur simulé (déclaré) n'est sur aucune ligne du devis."""
    if produits is None:
        return False
    materiel = servi.get('materiel_simule')
    materiel = materiel if isinstance(materiel, dict) else {}
    return any(materiel.get(cle) not in (None, *produits)
               for cle in ('module_produit', 'onduleur_produit'))


def _produits_du_devis(devis):
    """Les identifiants produit des lignes du devis (toutes options), ou ``None`` sans lignes lisibles."""
    lignes = getattr(devis, 'lignes', None)
    if lignes is None:
        return None
    return {li.produit_id for li in lignes.all()
            if getattr(li, 'type_ligne', None) == 'produit' and li.produit_id}


def incomplete_seulement(servi):
    """ACAL2147 (D-ACAL-310) — vrai quand le SEUL défaut du productible servi est d'être incomplet
    (pertes de la société non renseignées : ``complete`` faux, toutes les surfaces simulées, un P50
    annuel et ses 12 mois publiés). C'est le chiffre que le rapport d'étude imprime (P50 dit « borne
    haute », ``calepinage/services/rapport/production._bloc_totaux``). Une simulation périmée pour une
    autre raison (conception changée, surface non simulée, période météo partielle) n'en est pas une :
    elle ne publie aucun chiffre annuel. Pure."""
    if not isinstance(servi, dict):
        return False
    return servi.get('complete') is False and _annee_de_la_pose(servi)


def _annee_de_la_pose(servi):
    mensuel = servi.get('kwh_kwc_mensuel')
    return (servi.get('couvre_toutes_les_surfaces') is True
            and bool(servi.get('kwh_kwc_annuel')) and isinstance(mensuel, list) and len(mensuel) == 12)


def batterie_changee_seulement(servi):
    """P94-02 — vrai quand le productible servi est complet, sur toutes les surfaces, et pourtant périmé : le contrat
    (``selectors_devis.contrat_depuis_servi``) ne publie alors ses chiffres que si SEULE la batterie du devis a
    changé depuis la simulation. La production de la pose n'en dépend pas : le brouillon la garde, le motif le dit
    (jamais un retour silencieux à la ville ou au dessin). Pure."""
    return (isinstance(servi, dict) and bool(servi.get('perime')) and servi.get('complete') is True
            and _annee_de_la_pose(servi))


def base_depuis_servi(servi, *, kwc=None, produits=None):
    """``(base, motif)`` depuis le productible posé servi — pure (ACAL992).

    ``base`` = ``{kwh_kwc_annuel, kwh_kwc_mensuel, pertes_incluses, source}``,
    plus ``meteo_source`` quand le contrat la dit (L67-METEO) ;
    ``None`` quand rien n'est servi, périmé, que
    ``kwc`` s'écarte du kWc simulé au-delà de la tolérance du registre, ou
    (lot 12) que le matériel simulé n'est pas sur les lignes ``produits``.

    ACAL2147 (D-ACAL-310, fondateur 21/12/2026 : « la production du rapport d'étude partout, le devis
    la reprend ») — un résultat INCOMPLET seulement (:func:`incomplete_seulement`) est servi : la base
    porte alors ``complete: False`` et le ``motif`` rendu le DIT (jamais un retour silencieux à la
    ville). Aucun abattement du devis par-dessus (``pertes_incluses``) : un seul chiffre, celui du
    rapport. Périmé pour une autre raison : ``None`` et son motif, comme avant."""
    if not isinstance(servi, dict):
        return None, 'aucune simulation du calepinage'
    incomplet, batterie_changee = incomplete_seulement(servi), batterie_changee_seulement(servi)
    if servi.get('perime') and not (incomplet or batterie_changee):
        return None, servi.get('motif') or 'simulation périmée'
    annuel, mensuel = servi.get('kwh_kwc_annuel'), servi.get('kwh_kwc_mensuel')
    if (not (servi.get('pertes_et_ombrage_inclus') or incomplet) or not annuel
            or not isinstance(mensuel, list) or len(mensuel) != 12):
        return None, 'résultat du calepinage incomplet'
    simule = servi.get('kwc_simule')
    if kwc is not None and simule:
        ecart = abs(float(kwc) - float(simule)) / float(simule)
        if ecart > TOLERANCES['kwc_calepinage_ratio']:
            return None, 'lignes du devis différentes du calepinage'
    if _materiel_etranger(servi, produits):
        return None, MOTIF_MATERIEL
    # ADEV155 — la source servie (le contrat de la pose dit toujours ``SOURCE_POSE``).
    base = {'kwh_kwc_annuel': annuel, 'kwh_kwc_mensuel': list(mensuel),
            'pertes_incluses': True, 'source': servi.get('source') or SOURCE_POSE}
    if servi.get('meteo_source'):  # L67-METEO — la base d'irradiance lue par la pose, dite au PDF
        base['meteo_source'] = servi['meteo_source']
    if servi.get('plan_pose'):  # P08-1 — le plan par défaut simulé
        base['plan_pose'] = dict(servi['plan_pose'])
    if incomplet:  # ACAL2147 — la production du rapport d'étude, dite incomplète
        base['complete'] = False
        return base, MOTIF_INCOMPLET_RETENU % (servi.get('motif') or 'résultat incomplet')
    return base, servi.get('motif') or '' if batterie_changee else ''


def _base_rangee(devis):
    etude = getattr(devis, 'etude_params', None)
    bloc = etude.get('etude_horaire') if isinstance(etude, dict) else None
    base = bloc.get('base_production') if isinstance(bloc, dict) else None
    if not isinstance(base, dict) or not base.get('kwh_kwc_annuel'):
        base = etude.get(CLE_BASE_ENVOI) if isinstance(etude, dict) else None  # ACAL1237
    if not isinstance(base, dict) or not base.get('kwh_kwc_annuel'):
        return None, 'aucune base rangée au bloc horaire'
    return dict(base), ''


def base_a_ranger_a_l_envoi(devis):
    """ACAL1237 — la base que le BROUILLON imprime, à ranger sous :data:`CLE_BASE_ENVOI` (appel
    avant la bascule) ; ``None`` quand le bloc horaire la porte déjà, au niveau ≤ 14 ou en ville."""
    bloc = (getattr(devis, 'etude_params', None) or {}).get('etude_horaire')
    base = bloc.get('base_production') if isinstance(bloc, dict) else None
    if isinstance(base, dict) and base.get('kwh_kwc_annuel'):
        return None
    return base_de_production(devis)


def _base_du_plan_rangee(devis):
    """ADEV155 — la base du PLAN PAR DÉFAUT rangée sur un brouillon né du moteur, ou ``None``.
    Résidentiel : ``etude_horaire.base_production`` (source ``plan_par_defaut``). C&I : l'étude
    ne range pas la base telle quelle, mais son bloc ``etude_ci.production`` porte ses 12
    kWh/kWc (``moteur_ci/production.bloc_production_ci``, origine ``calepinage``) et ses
    ``hypotheses`` la source (``base_etude_ci``) : la base en est relue, aucune clé neuve."""
    rangee = _base_rangee(devis)[0]
    if rangee and rangee.get('source') == SOURCE_PLAN_PAR_DEFAUT:
        return rangee
    etude = getattr(devis, 'etude_params', None)
    ci = etude.get('etude_ci') if isinstance(etude, dict) else None
    ci = ci if isinstance(ci, dict) else {}
    production = ci.get('production') if isinstance(ci.get('production'), dict) else {}
    mensuel = production.get('kwh_kwc_mensuel')
    if (production.get('source') != 'calepinage' or not isinstance(mensuel, list) or len(mensuel) != 12
            or any(m is None for m in mensuel)
            or not any(isinstance(h, dict) and h.get('source') == SOURCE_PLAN_PAR_DEFAUT
                       for h in ci.get('hypotheses') or ())):
        return None
    return dict({'kwh_kwc_annuel': round(sum(float(m) for m in mensuel), 1), 'kwh_kwc_mensuel': list(mensuel),
                 'pertes_incluses': True, 'source': SOURCE_PLAN_PAR_DEFAUT},
                **({'plan_pose': production['plan_pose']} if production.get('plan_pose') else {}))


#: Bascule 15 — le servi d'un brouillon, lu UNE fois par construction (:func:`servi_lu_une_fois`) ;
#: ``None`` hors d'un tel bloc : chaque lecture relit le calepinage (chemin d'aujourd'hui).
_SERVI_MEMO = contextvars.ContextVar('productible_pose_servi_memo', default=None)


@contextlib.contextmanager
def servi_lu_une_fois():
    """Bascule 15 — le bloc où le devis CONSTRUIT n'est lié à aucun calepinage (``build_devis_auto`` ne
    lie rien) : sa pose servie y est lue une fois. Sans lui, le prix, les entrées et l'étude du
    brouillon neuf la relisaient à chaque lecture (calepinage, variante, devis : 3 requêtes chacune)."""
    jeton = _SERVI_MEMO.set({})
    try:
        yield
    finally:
        _SERVI_MEMO.reset(jeton)


#: ACAL2085 — vrai dans :func:`productible_de_liste` : le kWc d'une ligne s'y lit sur
#: les lignes de devis PRÉCHARGÉES par la vue (jamais relues).
_EN_LISTE = contextvars.ContextVar('productible_pose_en_liste', default=False)


@contextlib.contextmanager
def productible_de_liste(page=(), company=None):
    """ACAL2085 — le bloc de la LISTE des devis (``DevisSerializer._display`` quand
    ``self.parent``) : le productible posé s'y lit sur la production servie seule
    (``apps.calepinage.selectors_devis.productible_seul``), mêmes valeurs que le résultat
    complet. Les devis ``page`` (déjà chargés par la vue) y sont déclarés à la page de
    liste (``apps.calepinage.selectors.devis_de_la_page`` : leurs calepinages lus en
    une requête, le devis non relu) ; le kWc se lit sur les lignes préchargées. Le
    détail, le PDF et l'atelier ne l'ouvrent jamais. Rien ne survit au bloc."""
    from apps.calepinage.selectors import devis_de_la_page
    from apps.calepinage.selectors_devis import productible_seul

    devis_de_la_page(page, company)
    jeton = _EN_LISTE.set(True)
    try:
        with productible_seul():
            yield
    finally:
        _EN_LISTE.reset(jeton)


def lignes_de_la_page():
    """Lot 25 / ACAL2085 — le bloc de la LISTE des devis (``DevisViewSet.list``) : la ligne de
    chaque calepinage y est lue une fois pour la page, les lectures de société une fois
    (``apps.calepinage.selectors.page_de_liste``, vidée par tout enregistrement, rien ne
    survit à la requête). Porte unique de la vue vers le
    calepinage : la vue n'importe pas ``apps.calepinage`` (cliquet ACAL1009)."""
    from apps.calepinage.selectors import page_de_liste
    return page_de_liste()


def _servi_du_brouillon(devis):
    from apps.calepinage.selectors_devis import productible_pose_servi

    company = getattr(devis, 'company', None)
    memo, cle = _SERVI_MEMO.get(), (devis.pk, getattr(company, 'pk', None))
    if memo is not None and cle in memo:
        return memo[cle]
    servi = productible_pose_servi(devis.pk, company, tolerance_kwc_ratio=TOLERANCES['kwc_calepinage_ratio'])
    if memo is not None:
        memo[cle] = servi
    return servi


def _base_au_kwc_du_devis(devis, servi, kwc, produits=None):
    """ACAL2147 — :func:`base_depuis_servi`, rapportée au kWc que l'étude RÉSIDENTIELLE remultiplie (deux décimales)
    quand la pose compte les mêmes panneaux : 19 × 715 Wc font 13,585 kWc au toit et 13,59 au devis, qui imprimait
    15 612 kWh pour un P50 de 15 606. L'étude C&I compte des panneaux entiers à leur puissance exacte : inchangée."""
    base, motif = base_depuis_servi(servi, kwc=kwc, produits=produits)
    simule = servi.get('kwc_simule') if isinstance(servi, dict) else None
    if (base and simule and kwc and getattr(devis, 'mode_installation', None) == 'residentiel'
            and round(round(float(simule), 3), 2) == round(float(kwc), 2)):
        juste = float(simule) / float(kwc)
        base.update(kwh_kwc_annuel=base['kwh_kwc_annuel'] * juste,
                    kwh_kwc_mensuel=[mois * juste for mois in base['kwh_kwc_mensuel']])
    return base, motif


def _kwc_du_devis(devis):
    from apps.ventes.domain.scenario import puissance_kwc_du_devis
    if _EN_LISTE.get():
        return puissance_kwc_du_devis(devis, lignes_prechargees=True)
    return puissance_kwc_du_devis(devis)


def diagnostic_base_de_production(devis, *, kwc=None, marches=('residentiel',)):
    """``(base | None, motif)`` — le motif dit pourquoi la ville sert.
    ``marches`` : ACAL1195 — seule l'étude C&I passe ``('commercial', 'industriel')``."""
    ouvert = getattr(devis, 'devis_ouvert', None)
    if ouvert is not None and getattr(devis, 'pk', None) is None:
        # MAJEUR1i — l'aperçu d'un devis ENREGISTRÉ à une autre taille que sa pose : la base de CE devis, celle que
        # lisent son étude rangée et son document (figée une fois parti), au kWc de l'écran.
        return diagnostic_base_de_production(ouvert, kwc=_kwc_du_devis(devis) if kwc is None else kwc, marches=marches)
    servi_moteur = getattr(devis, 'productible_pose_moteur', None)
    if servi_moteur is not None and getattr(devis, 'pk', None) is None:
        # Relecture E6 M1 — le devis EN MÉMOIRE du moteur unique (jamais enregistré) porte
        # le productible de SA pose (``conception/moteur._base_de_la_pose``) : mêmes gardes.
        if not regles_au_moins(devis, REGLES_POSE_REELLE_2111):
            return None, 'règles d’avant le 21/11'
        if getattr(devis, 'mode_installation', None) not in marches:
            return None, 'marché non résidentiel'
        return _base_au_kwc_du_devis(devis, servi_moteur, _kwc_du_devis(devis) if kwc is None else kwc)
    if devis is None or not getattr(devis, 'pk', None):
        return None, 'devis non enregistré'
    if not regles_au_moins(devis, REGLES_POSE_REELLE_2111):
        return None, 'règles d’avant le 21/11'
    if getattr(devis, 'mode_installation', None) not in marches:
        return None, 'marché non résidentiel'
    if getattr(devis, 'statut', 'brouillon') != 'brouillon':
        return _base_rangee(devis)
    base, motif = _base_du_brouillon(devis, kwc)
    if base is None and getattr(devis, 'mode_installation', None) == 'residentiel':
        dessinee = _base_dessinee(devis)
        if dessinee:
            return dessinee, MOTIF_POSE_DESSINEE % motif
    return base, motif


#: D-ACAL-325 (fondateur, 23/12/2026) — le motif rendu AVEC la base estimée aux pans dessinés.
MOTIF_POSE_DESSINEE = 'production estimée à la pose dessinée au calepinage (inclinaison et orientation des pans) : %s'


def _base_dessinee(devis):
    """D-ACAL-325 — la base ESTIMÉE aux pans dessinés (``domain/pose_dessinee.py``) d'un brouillon
    résidentiel sans simulation servie. Un brouillon déjà envoyé une fois garde celle qui est rangée."""
    from apps.ventes.domain.inclinaison_residentielle import a_quitte_le_brouillon
    from apps.ventes.domain.pose_dessinee import SOURCE_POSE_DESSINEE, base_pose_dessinee
    try:
        rangee = _base_rangee(devis)[0]
        if a_quitte_le_brouillon(devis):
            return rangee if rangee and rangee.get('source') == SOURCE_POSE_DESSINEE else None
        return base_pose_dessinee(devis, rangee=rangee, en_liste=_EN_LISTE.get())
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — dessin ou PVGIS illisible : chemin d'aujourd'hui (D-ENF22-BLE001)
        logger.warning('pose dessinée illisible (devis %s)', getattr(devis, 'pk', None), exc_info=True)
        return None


def _base_du_brouillon(devis, kwc):
    """``(base | None, motif)`` d'un brouillon : la pose simulée servie, sinon le plan par défaut rangé."""
    try:
        servi = _servi_du_brouillon(devis)
        rangee = _base_du_plan_rangee(devis) if servi is None else None
        if rangee:
            # ADEV155 — brouillon né du moteur d'un lead SANS toit tracé (résidentiel ou C&I) : il
            # garde la base du plan par défaut rangée (aucune simulation au rendu) tant
            # qu'aucune pose n'est servie.
            return rangee, ''
        if not isinstance(servi, dict) or (servi.get('perime') and not incomplete_seulement(servi)
                                           and not batterie_changee_seulement(servi)):
            # Bascule 15 (budget de requêtes) : verdict rendu avant le kWc et les lignes, que
            # ``base_depuis_servi`` ne lit pas ici — un brouillon sans pose ne les relit plus.
            # ACAL2147 : une simulation seulement incomplète passe, elle, les gardes du kWc et des lignes.
            return base_depuis_servi(servi)
        return _base_au_kwc_du_devis(
            devis, servi, _kwc_du_devis(devis) if kwc is None else kwc, _produits_du_devis(devis))
    except RecursionError:
        raise  # lot 93 (R2) : une boucle se voit, elle ne se relance pas
    except Exception:  # noqa: BLE001 — lecture cross-app, jamais bloquante (D-ENF22-BLE001)
        logger.warning('base de production illisible (devis %s)',
                       getattr(devis, 'pk', None), exc_info=True)
        return None, 'calepinage illisible'


def base_de_production(devis, *, kwc=None, marches=('residentiel',)):
    """La base de production du devis, ou ``None`` (chemin d'aujourd'hui)."""
    return diagnostic_base_de_production(devis, kwc=kwc, marches=marches)[0]


def base_etude_ci(devis, *, kwc=None):
    """ACAL1195 (D-ACAL-44) — ``(base | None, hypothèse | None)`` de l'étude C&I d'un BROUILLON de niveau
    15 (un devis émis garde son bloc figé) : la base dit sa forme horaire supposée (comme ACAL1169), son
    absence dit son motif ; niveau ≤ 14 ou non brouillon : ``(None, None)``, chemin d'aujourd'hui."""
    from apps.ventes.horaire.base import FORME_HORAIRE_BASE

    if getattr(devis, 'statut', None) != 'brouillon' or not regles_au_moins(devis, REGLES_POSE_REELLE_2111):
        return None, None
    base, motif = diagnostic_base_de_production(devis, kwc=kwc, marches=('commercial', 'industriel'))
    if base:
        return base, {'cle': 'forme_horaire', 'valeur': FORME_HORAIRE_BASE, 'statut': 'estimation',
                      'source': base['source']}
    return None, {'cle': 'base_production', 'valeur': None, 'statut': 'estimation',
                  'source': 'production de la ville : ' + motif}
