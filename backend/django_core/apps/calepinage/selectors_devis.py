"""ACAL997 (D-ACAL-36) — le RENDEMENT DE LA POSE RÉELLE servi au devis.

Module frère de ``selectors.py`` (lu par ``apps.ventes``) : forme du contrat
``contract_samples/calepinage_productible_pose.json`` (ACAL996). Lecture
PURE ; la tolérance de kWc vient TOUJOURS de l'appelant (registre de
cohérence de ventes), jamais d'ici. Un résultat incomplet n'est jamais servi
comme production (``perime: True``).
"""
import contextlib
import contextvars

from .selectors import (
    MOTIF_CONCEPTION_DIVERGENTE, _calepinage_lisible_pour_devis,
    lignes_lues_une_fois, resultat_servi, variante_portant_le_devis)
from .services.batterie_du_devis import seule_la_batterie_a_change
from .services.periode_meteo import periode_partielle

MOTIF_SURFACES = ('une surface posée n’a pas été simulée : '
                  'relancez la simulation')
#: ACAL1008 — rien d'une conception « rapide » (ACAL1006) ne sort côté client.
MOTIF_CONCEPTION_RAPIDE = ("conception rapide non vérifiée : "
                           "enregistrez-la dans l'atelier")
MOTIF_AUCUN_LIEN = 'aucun calepinage lié'
MOTIF_AUCUNE_SIMULATION = 'aucune simulation du calepinage'


def conception_rapide(calepinage):
    """ACAL1008 — vrai si personne n'a encore vérifié ce calepinage."""
    return getattr(calepinage, 'etat_conception', None) == 'rapide'


_CLES_PAN = ('pan', 'kwc', 'inclinaison_deg', 'azimut_deg',
             'specific_yield_kwh_kwc')


def _f(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def _materiel_simule(servi):
    """Lot 12 — l'identifiant du module et de l'onduleur que la simulation a lus
    (entrée électrique du calepinage) ; ``None`` quand l'entrée n'en déclare pas."""
    entree = servi.get('entree_electrique')
    entree = entree if isinstance(entree, dict) else {}
    return {'module_produit': entree.get('module_produit'),
            'onduleur_produit': entree.get('onduleur_produit')}


def _meteo_source(production):
    """L67-METEO — la base d'irradiance que la simulation a lue (``production.base.source`` de
    ``chaine_pertes._base_production``, celle du rapport d'étude) : ``'fichier'`` | ``'pvgis'``,
    ``None`` quand le résultat n'en publie aucune."""
    base = production.get('base')
    source = base.get('source') if isinstance(base, dict) else None
    return source if source in ('fichier', 'pvgis') else None


def contrat_depuis_servi(servi, kwc_document, *, tolerance_kwc_ratio):
    """Le contrat ACAL996 depuis un ``resultat_servi`` ; ``None`` sans
    simulation. Pure (testée sans base)."""
    servi = servi or {}
    rendu = {'perime': True, 'motif': '', 'source': 'calepinage_enregistre',
             'calcule_le': servi.get('calcule_le'), 'kwc_simule': None,
             'kwc_document': kwc_document, 'p50_kwh': None,
             'kwh_kwc_annuel': None, 'kwh_kwc_mensuel': [],
             'complete': False, 'etapes_omises': [],
             'pertes_et_ombrage_inclus': False,
             'couvre_toutes_les_surfaces': False, 'pans': [],
             'materiel_simule': _materiel_simule(servi), 'meteo_source': None}
    # P94-02 — seule la batterie du devis a changé : la production de la pose reste servie, dite périmée.
    batterie_changee = bool(servi.get('simule')) and seule_la_batterie_a_change(servi)
    if servi.get('simulation_perimee') and not batterie_changee:
        return dict(rendu, motif=servi.get('motif') or '')
    production = servi.get('production')
    production = production if isinstance(production, dict) else {}
    total = production.get('total') or {}
    kwc, p50 = _f(total.get('kwc')), _f(total.get('p50_kwh'))
    # Lot 22 (R62) — un fichier météo qui ne couvre pas douze mois : la somme
    # de ses mois n'est JAMAIS un productible annuel. Périmé avec la période
    # en motif, aucun chiffre annuel ni mensuel servi (rangé avant la règle
    # ou après : ``periode_partielle`` lit les deux).
    periode = periode_partielle(servi) if servi.get('simule') else None
    if periode and kwc:
        # Reprise lot 22 — LA phrase de l'écran Production (mois manquants,
        # geste), une seule source : ``periode_meteo.MESSAGE_PERIODE_PARTIELLE``.
        return dict(rendu, motif=periode['message'], kwc_simule=kwc)
    if not servi.get('simule') or not kwc or p50 is None:
        return None
    complete = total.get('complete') is True
    # ACAL2023 — le P50 ne compte que les panneaux RACCORDÉS ; les autres, simulés hors chaîne,
    # sont posés : le productible est rapporté au kWc POSÉ (le devis remultiplie le kWc posé et
    # relit le P50 de l'écran), jamais un faux « surface non simulée » sur 14 des 15 panneaux.
    hors = production.get('hors_chaine')
    if (isinstance(hors, dict) and (_f(hors.get('modules')) or 0) > 0
            and kwc_document and kwc < kwc_document):
        kwc = kwc_document
    ecart = abs(kwc - kwc_document) / kwc_document if kwc_document else 1.0
    couvre = ecart <= tolerance_kwc_ratio
    motif = ''
    if not complete:
        motif = 'résultat incomplet : %d pertes non renseignées' % len(
            total.get('socle_manquant') or ())
    elif not couvre:
        motif = MOTIF_SURFACES
    if batterie_changee:
        motif = ' ; '.join(partie for partie in (motif, servi.get('motif')) if partie)
    cascade = servi.get('cascade') or {}
    rendu.update(
        perime=bool(motif), motif=motif, kwc_simule=kwc, p50_kwh=p50,
        # ACAL2147 — SANS arrondi, comme ses 12 mois (ACAL2029) : au dixième, remultiplié par 13,49 kWc, le devis
        # imprimait 15 607 kWh pour un P50 de 15 606.
        kwh_kwc_annuel=p50 / kwc,
        kwh_kwc_mensuel=_mensuel_au_p50(production.get('mensuel') or (), p50, kwc),
        complete=complete, pertes_et_ombrage_inclus=complete,
        etapes_omises=list(cascade.get('etapes_omises') or ()),
        couvre_toutes_les_surfaces=couvre, meteo_source=_meteo_source(production),
        pans=[{c: p.get(c) for c in _CLES_PAN}
              for p in production.get('par_pan') or ()
              if isinstance(p, dict)])
    return rendu


def _mensuel_au_p50(mensuel, p50, kwc):
    """ACAL2029 — les 12 kWh/kWc que le devis multiplie par son kWc, SANS arrondi et ramenés au P50
    annuel servi (somme × ``kwc`` = ``p50``) : arrondis au dixième, la conception du lead 3730
    annonçait 8 066 kWh pour un P50 de 8 065,3 (douze arrondis cumulés)."""
    valeurs = [_f(m.get('p50_kwh')) or 0.0 for m in mensuel if isinstance(m, dict)]
    somme = sum(valeurs)
    echelle = p50 / somme if somme > 0 else 1.0
    return [v * echelle / kwc for v in valeurs]


def _kwc_document(porteur):
    from .services.production import _pans_du_layout

    pans = _pans_du_layout(porteur.roof_layout)
    return round(sum(p['kwc'] or 0.0 for p in pans), 3)


def productible_pose_du_calepinage(calepinage, *, variante=None,
                                   tolerance_kwc_ratio):
    """Le productible posé d'un calepinage (sans devis) — même chiffre que
    le futur devis (C2)."""
    if conception_rapide(calepinage):  # ACAL1008 — jamais servi au devis
        return None
    return contrat_depuis_servi(
        _servi_pour_le_contrat(calepinage, variante),
        _kwc_document(variante or calepinage),
        tolerance_kwc_ratio=tolerance_kwc_ratio)


#: ACAL2085 — vrai dans :func:`productible_seul` : le contrat du productible
#: posé se calcule sur la production servie SEULE (mêmes valeurs), jamais sur
#: toute la publication du résultat. ``False`` hors bloc (chemin d'aujourd'hui).
_PRODUCTIBLE_SEUL = contextvars.ContextVar('productible_pose_seul',
                                           default=False)


@contextlib.contextmanager
def productible_seul():
    """ACAL2085 — dans ce bloc (ouvert par la LISTE des devis seule), le
    productible posé lit ``services.electrique.production_servie_seule`` :
    les clés de ``resultat_servi`` qui entrent dans le contrat, aux MÊMES valeurs
    (même conception, même empreinte, même verdict de fraîcheur), sans la
    publication électrique ni le bloc ``conception``. Rien n'est mémorisé :
    chaque lecture recalcule, seul le travail inutile au contrat est sauté.
    Le détail d'un devis, le PDF et l'atelier n'ouvrent jamais ce bloc."""
    jeton = _PRODUCTIBLE_SEUL.set(True)
    try:
        yield
    finally:
        _PRODUCTIBLE_SEUL.reset(jeton)


def _servi_pour_le_contrat(calepinage, variante):
    """``resultat_servi`` — ou, sous :func:`productible_seul`, sa projection
    sur ``CLES_PRODUCTION_SERVIE`` (même refus de températures, même forme)."""
    if not _PRODUCTIBLE_SEUL.get():
        return resultat_servi(calepinage, variante=variante)
    from .services.electrique import (
        TemperaturesInvalides, production_servie_seule)

    with lignes_lues_une_fois():
        try:
            if variante is not None:  # ACON80 — la simulation de LA variante
                return production_servie_seule(
                    calepinage, layout=variante.roof_layout,
                    porteur_simulation=variante)
            return production_servie_seule(calepinage)
        except TemperaturesInvalides as refus:  # même repli que ``resultat_servi``
            return {'calepinage': getattr(calepinage, 'pk', None),
                    'simule': False, 'calcule_le': None, 'production': None,
                    'pertes': [], 'cascade': None,
                    'simulation_perimee': False, 'motif': str(refus),
                    'avertissements': [str(refus)]}


def productible_pose_servi(devis_id, company, *, tolerance_kwc_ratio):
    """Le productible posé de la conception d'un devis, ``None`` ou périmé —
    mêmes verdicts de fraîcheur qu'``ombrage_servi`` (patron).

    Lot 25 — lecture PURE sous :func:`selectors.lignes_lues_une_fois` : la
    ligne du calepinage est lue (et son ``resultat`` décodé) UNE fois, même
    quand l'empreinte de la conception (``ventes.selectors_conception``) la
    redemande deux fois. Un appelant qui sert plusieurs devis ouvre le même
    bloc autour de sa boucle pour lire chaque calepinage une seule fois."""
    with lignes_lues_une_fois():
        return _productible_pose_servi(
            devis_id, company, tolerance_kwc_ratio=tolerance_kwc_ratio)


def _productible_pose_servi(devis_id, company, *, tolerance_kwc_ratio):
    calepinage = _calepinage_lisible_pour_devis(devis_id, company)
    if calepinage is None or conception_rapide(calepinage):
        return None
    variante = variante_portant_le_devis(calepinage, devis_id)
    porteur = variante or calepinage
    if str(calepinage.devis_id) == str(devis_id) or variante is not None:
        from apps.ventes.selectors import get_devis_by_pk
        from apps.ventes.selectors_calepinage import _conception_a_jour

        from .selectors import devis_lu_par_la_page

        # ACAL2085 — le devis de la page de liste n'est pas relu (hors page : relu).
        devis = devis_lu_par_la_page(devis_id, company) or get_devis_by_pk(devis_id)
        if _conception_a_jour(devis, porteur) is False:
            return contrat_depuis_servi(
                {'simulation_perimee': True,
                 'motif': MOTIF_CONCEPTION_DIVERGENTE},
                _kwc_document(porteur),
                tolerance_kwc_ratio=tolerance_kwc_ratio)
    return productible_pose_du_calepinage(
        calepinage, variante=variante,
        tolerance_kwc_ratio=tolerance_kwc_ratio)


def motif_sans_pose(devis_id, company):
    """Lot 90, A12 — pourquoi :func:`productible_pose_servi` ne rend rien : aucun calepinage lié, une conception
    rapide, ou un calepinage LIÉ dont la pose n'est pas simulée (il se disait « aucun calepinage lié »)."""
    calepinage = _calepinage_lisible_pour_devis(devis_id, company)
    if calepinage is None:
        return MOTIF_AUCUN_LIEN
    return MOTIF_CONCEPTION_RAPIDE if conception_rapide(calepinage) else MOTIF_AUCUNE_SIMULATION


def _reseau_interdit(fournisseur):
    """Vrai sous la suite de tests quand ``fournisseur`` est le fournisseur réel
    d'année type (PVGIS) : aucun test ne sort sur le réseau par le devis."""
    from django.conf import settings
    return bool(getattr(settings, 'TESTING', False)
                and getattr(fournisseur, '__name__', '') == 'temperatures_tmy')


def froid_dimensionnement_au_point(lat, lng, *, fournisseur=None):
    """ADEV122 (D-ACAL-80) — la température froide des chaînes au point d'un
    site, pour le devis : LA règle partagée
    (``core.electrique.types.froid_de_dimensionnement``) sur le minimum de
    l'année type lu par le MÊME fournisseur que le calcul électrique du
    calepinage (``services.electrique``, cache PVGIS partagé — jamais un
    second appel météo). Sans point ni année type : −5 °C, dit. Ne lève
    jamais (un service météo en panne ne bloque pas un devis)."""
    from core.electrique.types import froid_de_dimensionnement
    from .services import electrique
    if fournisseur is None:
        fournisseur = electrique._fournisseur_temperatures()
        # Sous la suite de tests, le fournisseur RÉEL (PVGIS) n'est jamais appelé par le devis : la longueur des
        # chaînes d'un test ne dépend pas du réseau (critique finale du 23/11). Un test qui veut le froid du site
        # injecte son fournisseur.
        if _reseau_interdit(fournisseur):
            return froid_de_dimensionnement(None)
    tmy = electrique._depuis_fournisseur({'lat': lat, 'lng': lng}, fournisseur)
    return froid_de_dimensionnement(tmy[0] if tmy else None)


def empreinte_simulation_du_devis(devis_id, company):
    """Fondateur 04/12/2026 (D1) — ``{calepinage, variante, layout_hash,
    hash_simulation}`` de la conception du devis, ou ``None`` sans conception
    ou sans simulation enregistrée. Lecture PURE : l'empreinte de l'écrêtage
    servi à la page client (``ventes.domain.ecretage_onduleur``) en dépend."""
    from .selectors import conception_du_devis

    conception = conception_du_devis(devis_id, company)
    if conception is None:
        return None
    porteur = conception['variante'] or conception['calepinage']
    resultat = getattr(porteur, 'resultat', None)
    entete = (resultat or {}).get('simulation') if isinstance(resultat, dict) else None
    hash_simulation = (entete or {}).get('hash_entree') if isinstance(entete, dict) else None
    if not hash_simulation:
        return None
    return {'calepinage': conception['calepinage'],
            'variante': conception['variante'],
            'layout_hash': conception['layout_hash'],
            'hash_simulation': str(hash_simulation)}


def devis_ids_du_calepinage(calepinage):
    """Les devis que porte ce calepinage (le sien et ceux de ses variantes)."""
    from .models import CalepinageVariante

    ids = [calepinage.devis_id] if getattr(calepinage, 'devis_id', None) else []
    ids += list(CalepinageVariante.objects.filter(
        calepinage=calepinage, company_id=calepinage.company_id,
        devis_id__isnull=False).values_list('devis_id', flat=True))
    return list(dict.fromkeys(ids))


def etats_des_devis_du_calepinage(calepinage):
    """ACAL1250 — ``[(statut, signé)]`` des devis que porte ce calepinage (le sien et ceux de
    ses variantes, :func:`devis_ids_du_calepinage`), de SA société seulement. « Signé » = LA
    définition de ventes (``selectors_calepinage.devis_est_signe``). Lecture pure."""
    from apps.ventes.selectors_calepinage import devis_est_signe, devis_lu_par_pk

    etats = []
    for devis_id in devis_ids_du_calepinage(calepinage):
        devis = devis_lu_par_pk(devis_id)
        if devis is not None and devis.company_id == calepinage.company_id:
            etats.append((devis.statut, devis_est_signe(devis)))
    return etats


def phase_saisie_du_calepinage(calepinage):
    """La phase des « Saisies électriques » d'un calepinage DÉJÀ lu : ``'monophase'``, ``'triphase'``
    ou ``None`` sans saisie lisible (jamais une phase supposée). Aucune requête."""
    from .services.electrique import CLE_ENTREE

    entree = (getattr(calepinage, 'resultat', None) or {}).get(CLE_ENTREE)
    saisie = entree.get('phases') if isinstance(entree, dict) else None
    return {'1': 'monophase', '3': 'triphase'}.get(str(saisie).split('.')[0])


def longueurs_de_cable_du_calepinage(calepinage, layout=None):
    """Les longueurs de liaison RETENUES du dossier (aller simple, en mètres), pour le devis :
    ``{'dc_m': float | None, 'ac_m': float | None}``, ou ``None`` quand il n'en porte aucune. La règle est
    celle du calcul des câbles (``services.cables.longueurs_des_liaisons`` : tracé, cheminement, sinon
    saisie). Une longueur nulle, négative, illisible ou au-delà de la borne de l'étape Électrique
    (``LONGUEUR_LIAISON_MAX_M``) n'en est pas une, ni une liaison DC sous micro-onduleurs seuls (aucune chaîne).
    ``layout`` : le document chiffré. Lecture pure."""
    from types import SimpleNamespace

    from .champs_entree import LONGUEUR_LIAISON_MAX_M
    from .services.cables import longueurs_des_liaisons
    from .services.electrique import entree_stockee
    from .services.pose_pour_moteur import micro_onduleurs_seuls

    entree = entree_stockee(calepinage)
    document = layout if isinstance(layout, dict) else getattr(calepinage, 'roof_layout', None)
    dc, _dc, ac, _ac = longueurs_des_liaisons(
        document if isinstance(document, dict) else {}, entree.get('cheminement'),
        SimpleNamespace(dc_m=entree.get('dc_m'), ac_m=entree.get('ac_m')))
    dc_m, ac_m = (round(longueur.valeur_m, 2)
                  if longueur is not None and 0 < longueur.valeur_m <= LONGUEUR_LIAISON_MAX_M else None
                  for longueur in (dc, ac))
    if dc_m is not None and micro_onduleurs_seuls(calepinage):
        dc_m = None
    return None if dc_m is None and ac_m is None else {'dc_m': dc_m, 'ac_m': ac_m}


def phase_saisie_du_lead(company, lead_id):
    """:func:`phase_saisie_du_calepinage` du calepinage OUVERT du lead (D-ACAL-12 : un seul, le plus
    récent sinon — le même que le moteur lit) ; ``None`` sans calepinage. Lue par la composition de
    ventes quand le raccordement du lead est vide."""
    from .selectors import calepinage_ouvert_du_lead

    return phase_saisie_du_calepinage(calepinage_ouvert_du_lead(company, lead_id))


def _pose_rangee(calepinage, resultat):
    """D-ACAL-275 (lot 53) — ``{'total_modules', 'kwc'}`` de la pose d'un calepinage DÉJÀ lu, aucune
    requête : le bloc ``pose`` du résultat quand il y est, sinon la pose du document (``roof_layout``).
    La simulation ne range JAMAIS de bloc ``pose`` (``services.electrique.resultat_calepinage`` le
    pose à la lecture) : sans ce repli, la phrase « 14 des 15 » n'était jamais dite sur une ligne lue."""
    from .services.production import _pans_du_layout

    pose = resultat.get('pose')
    if isinstance(pose, dict) and pose.get('kwc') is not None:
        return pose
    pans = _pans_du_layout(getattr(calepinage, 'roof_layout', None))
    if not pans or any(pan['kwc'] is None for pan in pans):
        return {}
    return {'total_modules': sum(pan['modules'] for pan in pans),
            'kwc': round(sum(pan['kwc'] for pan in pans), 3)}


def production_comptee_du_calepinage(calepinage):
    """D-ACAL-275 — ``{'hors_chaine', 'phrase', 'kwh_kwc_annuel'}`` de la production RANGÉE d'un
    calepinage DÉJÀ lu, aucune requête : le nombre de panneaux posés hors chaîne (0 : tous
    raccordés), LA phrase de « Montrer au client » (``rapport.synthese.phrase_production_comptee``,
    ``''`` sans panneau hors chaîne) et le productible que le contrat sert (P50 sur le kWc POSÉ
    quand des panneaux sont hors chaîne, règle de :func:`contrat_depuis_servi` ; ``None`` sans
    P50 ni surface posée lisibles : le contrat ne servirait rien). Le câblage n'entre pas dans
    ``layout_hash`` : la conception et le devis lisent ici ce qu'un module décâblé change."""
    from .services.agregation_electrique import non_raccordes_servis
    from .services.rapport.synthese import phrase_production_comptee

    resultat = getattr(calepinage, 'resultat', None)
    resultat = resultat if isinstance(resultat, dict) else {}
    production = resultat.get('production') if isinstance(resultat.get('production'), dict) else {}
    servis = non_raccordes_servis(production)
    if not servis:
        return {'hors_chaine': 0, 'phrase': '', 'kwh_kwc_annuel': None}
    total = production.get('total') if isinstance(production.get('total'), dict) else {}
    p50, kwc, kwc_document = _f(total.get('p50_kwh')), _f(total.get('kwc')), _kwc_document(calepinage)
    if kwc_document and (kwc or 0) < kwc_document:
        kwc = kwc_document  # la règle ACAL2023 du contrat : le P50 rapporté au kWc POSÉ
    return {'hors_chaine': servis['modules'],
            'phrase': phrase_production_comptee(resultat, _pose_rangee(calepinage, resultat)),
            'kwh_kwc_annuel': p50 / kwc if p50 and kwc and kwc_document else None}


def _p50_nul(resultat):
    """Rejeu 25 — ``True`` quand le P50 de ``resultat`` est un nombre ≤ 0 (la pose ne produit rien)."""
    production = resultat.get('production') if isinstance(resultat, dict) else None
    total = production.get('total') if isinstance(production, dict) else None
    p50 = _f(total.get('p50_kwh')) if isinstance(total, dict) else None
    return p50 is not None and p50 <= 0


_PRODUCTION_NULLE_EN_COURS = contextvars.ContextVar('production_nulle_en_cours', default=frozenset())


def _servi_de_la_production_nulle(calepinage):
    """``resultat_servi`` — ou, sous :func:`productible_seul` (la liste des devis), la MÊME publication sans ses
    lectures croisées (``publication_croisee=False``) : l'état de la simulation automatique, que la publication
    entière lit, peut mettre une relance du lead en file, ce qu'une commande en lecture ne fait jamais. Le P50 et
    les verdicts électriques lus ici sont ceux de la publication entière (ACAL2149, lot 69)."""
    if not _PRODUCTIBLE_SEUL.get():
        return resultat_servi(calepinage)
    from .services.electrique import TemperaturesInvalides, resultat_calepinage

    with lignes_lues_une_fois():
        try:
            return resultat_calepinage(calepinage, publication_croisee=False)
        except TemperaturesInvalides:  # même repli que ``resultat_servi`` : aucune production servie
            return {}


def production_nulle_du_calepinage(calepinage):
    """Lot 59 (rejeu 25) — ``None``, ou ``{'raisons': [...]}`` quand la pose simulée ne produit rien :
    les raisons MÊMES que l'étape Résultats dit (``GET resultat/``, ``electrique.verdicts[].raison``
    des contrôles non conformes, sans doublon, dans l'ordre), ``[]`` quand aucune n'est nommée. Le
    résultat servi n'est relu que si le P50 rangé est nul : une pose qui produit ne coûte rien."""
    if not _p50_nul(getattr(calepinage, 'resultat', None)):
        return None
    # ACAL2149 — servir le résultat relit la conception, dont la forme relit... cette production nulle : sans garde,
    # le cycle resultat_servi → conception → production_nulle → resultat_servi va jusqu'au RecursionError (liste des
    # devis, PDF). Rentré pour le MÊME calepinage pendant qu'on le sert : la pose rangée est nulle, raisons non relues.
    cle = (getattr(calepinage, 'company_id', None), getattr(calepinage, 'pk', None))
    en_cours = _PRODUCTION_NULLE_EN_COURS.get()
    if cle in en_cours:
        return {'raisons': []}
    jeton = _PRODUCTION_NULLE_EN_COURS.set(en_cours | {cle})
    try:
        servi = _servi_de_la_production_nulle(calepinage) or {}
    finally:
        _PRODUCTION_NULLE_EN_COURS.reset(jeton)
    if not _p50_nul(servi):
        return None
    electrique = servi.get('electrique') if isinstance(servi.get('electrique'), dict) else {}
    raisons = [v['raison'] for v in electrique.get('verdicts') or () if isinstance(v, dict)
               and v.get('conforme') is False and isinstance(v.get('raison'), str) and v['raison']]
    return {'raisons': list(dict.fromkeys(raisons))}


def puissance_et_modules_du_servi(servi):
    """ACAL275 — ``{'kwc', 'modules'}`` d'un résultat SERVI (corps de
    ``selectors.puissance_et_modules``) : ``pose`` d'abord, repli
    ``production.total.kwc`` ; un nombre RÉEL strictement positif, sinon
    ``None`` — jamais 0 (0 module = rien de posé, pas une mesure)."""
    servi = servi if isinstance(servi, dict) else {}
    pose = servi.get('pose') if isinstance(servi.get('pose'), dict) else {}
    production = servi.get('production')
    total = production.get('total') if isinstance(production, dict) else None
    total = total if isinstance(total, dict) else {}

    def reel(valeur):
        ok = isinstance(valeur, (int, float)) and not isinstance(valeur, bool)
        return valeur if ok and valeur > 0 else None

    kwc = reel(pose.get('kwc'))
    kwc = kwc if kwc is not None else reel(total.get('kwc'))
    return {'kwc': None if kwc is None else float(kwc),
            'modules': reel(pose.get('total_modules'))}


# ── Lot 69 (critique, point 4) — les lectures ventes de ``lister_devis_deux_productions`` ─────────
# La commande n'importe rien de ``apps.ventes`` (cliquet ``tests/test_imports_croises_ventes``) :
# elle lit par ces relais, chacun la porte selectors de ventes, jamais un second calcul.
def tolerance_kwc_calepinage():
    """L'écart de kWc devis / calepinage toléré (``ventes.selectors.tolerance_kwc_calepinage_ratio``)."""
    from apps.ventes.selectors import tolerance_kwc_calepinage_ratio
    return tolerance_kwc_calepinage_ratio()


def devis_et_onduleur_du_moteur(devis_id, company):
    """Relais de ``ventes.selectors.devis_et_onduleur_du_moteur``."""
    from apps.ventes.selectors import devis_et_onduleur_du_moteur as lire
    return lire(devis_id, company)


def conception_retenue_du_devis_id(devis_id, company):
    """Relais de ``ventes.selectors_calepinage.conception_retenue_du_devis_id``."""
    from apps.ventes.selectors_calepinage import conception_retenue_du_devis_id as lire
    return lire(devis_id, company)


def devis_est_signe(devis):
    """Relais de ``ventes.selectors_calepinage.devis_est_signe``."""
    from apps.ventes.selectors_calepinage import devis_est_signe as lire
    return lire(devis)


def garde_ce_qui_est_signe(devis):
    """Relais de ``ventes.selectors_conception.garde_ce_qui_est_signe`` (D-ACAL-414)."""
    from apps.ventes.selectors_conception import garde_ce_qui_est_signe as lire
    return lire(devis)


def devis_lu_par_pk(devis_id):
    """Relais de ``ventes.selectors_calepinage.devis_lu_par_pk``."""
    from apps.ventes.selectors_calepinage import devis_lu_par_pk as lire
    return lire(devis_id)


def kwc_lu_du_layout(layout):
    """Relais de ``ventes.selectors_calepinage.kwc_lu_du_layout`` (le kWc installé du document)."""
    from apps.ventes.selectors_calepinage import kwc_lu_du_layout as lire
    return lire(layout)


def kwc_de_la_resynchro(layout):
    """Relais de ``ventes.selectors.kwc_de_la_resynchro`` (kWc lu avant ACAL968 / kWc vendu)."""
    from apps.ventes.selectors import kwc_de_la_resynchro as lire
    return lire(layout)


def production_annoncee_du_devis(devis_id, company):
    """Relais de ``ventes.selectors_calepinage.production_annoncee_du_devis``."""
    from apps.ventes.selectors_calepinage import production_annoncee_du_devis as lire
    return lire(devis_id, company)


def prefetch_lignes_avec_produit():
    """Le préchargement des lignes de devis d'une page de liste, produit joint
    (``apps.ventes.selectors_listes.prefetch_lignes_avec_produit``), passé par ce module déjà
    importateur de ventes (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.selectors_listes import prefetch_lignes_avec_produit as prefetch

    return prefetch()


def document_du_devis_lie(devis):
    """Lot 90, C14 — le document courant du calepinage lié DIRECTEMENT à ``devis``, aux surfaces que ce devis chiffre
    (celui que « Mettre à jour le devis » lui jouerait) ; ``None`` sans lien direct ni pose. Lecture seule."""
    from .selectors import calepinage_du_devis
    from .services.devis import DevisRefuse, _layout_des_surfaces, _selection_du_devis

    calepinage = calepinage_du_devis(devis.pk, devis.company)
    layout = getattr(calepinage, 'roof_layout', None)
    if calepinage is None or calepinage.devis_id != devis.pk or not isinstance(layout, dict) or not layout:
        return None
    try:
        return _layout_des_surfaces(layout, _selection_du_devis(devis, calepinage))
    except DevisRefuse:  # la sélection écrite au devis ne désigne plus aucune surface posée
        return None


def options_sous_la_pose(devis):
    """Relais de ``ventes.domain.compte_de_la_pose.options_sous_la_pose``, sur le document du calepinage lié."""
    from apps.ventes.selectors_listes import options_sous_la_pose as lire

    layout = document_du_devis_lie(devis)
    return lire(devis, layout) if layout else None
