"""ACAL2026 (D-ACAL-97 ; Q1 du 23/11/2026, le fondateur : « Same simulation, default
roof ») — le PLAN PAR DÉFAUT d'un lead sans toit tracé.

Un toit SUPPOSÉ — un seul pan, la pente déclarée du lead sinon la pente supposée (DITE :
20° depuis le 03/12/2026, ``pvgis_profils.angle_suppose_deg``), plein sud
sauf azimut donné, le kWc demandé au module près — simulé par LA simulation de la pose
(``simulation.simuler_calepinage``, non modifiée : même cascade de pertes, mêmes quatre
pertes de départ D-ACAL-82 quand aucune n'est saisie, même ``version_moteur``), sans
ombre proche (aucun obstacle dessiné). Le pivot est un ``Calepinage`` NON ENREGISTRÉ et
la simulation tourne en ``enregistrer=False`` : rien n'est écrit en base.

Appelants : ``remplir_conceptions --ecarts-sans-toit`` (ADEV154, la liste montrée au
fondateur), puis le moteur sans toit (ADEV155, gardé jusqu'à cette lecture).
"""
from __future__ import annotations

import re

__all__ = ['simuler_plan_par_defaut']

#: Plein sud, convention du document (0 = nord, 180 = sud).
AZIMUT_SUD_DEG = 180.0
#: La pente supposée quand le lead n'en déclare aucune (Q1 du 23/11) est
#: l'inclinaison SUPPOSÉE de l'ERP (fondateur 03/12/2026 : 20°, plus 30°) :
#: :func:`_pente_supposee_deg`, dite avec sa valeur.
MESSAGE_PENTE_SUPPOSEE = ('Pente du toit supposée à %g° : renseigner « Inclinaison » sur la fiche du lead '
                          'ou tracer le toit au calepinage.')
#: L'identifiant du seul pan du toit supposé.
PAN_SUPPOSE = 'toit-suppose'


#: Le modèle du document qui porte la puissance unitaire de la CONCEPTION quand la fiche
#: du module n'en publie aucune (``modules[].pmaxWc``, comme une pose réelle).
MODULE_DE_LA_CONCEPTION = 'module-conception'
MESSAGE_PUISSANCE_CONCEPTION = ('Puissance du module prise de la conception (%s Wc, %s panneaux) : la fiche '
                                'technique de « %s » ne porte pas sa puissance crête — renseigner la puissance crête '
                                'sur la fiche technique du produit dans Stock.')
MESSAGE_ETAPE_SANS_FICHE = ('Étape « %s » non appliquée : la fiche technique de « %s » ne porte pas « %s » — '
                            'renseigner la fiche technique du produit dans Stock.')
#: ACAL2045 — le geste qui lève la pose supposée : tracer le toit (relecture lot 5, tour 4 :
#: « Type de toiture » ne lève rien, il ne CHANGE la supposition que pour un toit plat).
A_TRACER_LE_TOIT = 'tracer le toit au calepinage'
A_RENSEIGNER_POSE = (A_TRACER_LE_TOIT + ' pour la confirmer ; « Type de toiture » sur la fiche du lead ne la '
                     'change que pour un toit plat (« Terrasse béton » : pose sur châssis)')


def _pente_supposee_deg():
    """La pente du toit supposé : l'inclinaison supposée du calcul en cours
    (``pvgis_profils.angle_suppose_deg`` — 20°, ou celle posée par l'appelant)."""
    from apps.parametres.pvgis_profils import angle_suppose_deg
    return float(angle_suppose_deg())


def _pose_supposee(type_installation=None, type_toiture=None):
    """ACAL2045 — LA règle de D-ACAL-107 (fondateur, 25/11/2026 : « By roof type »), la seule
    place où elle vit. ``(flush, supposition)`` : sur châssis quand le lead déclare un toit plat
    (« Terrasse béton ») ou est un site commercial ou industriel (agricole : champ de pompage,
    posé sur châssis) ; sinon affleurante (toit en pente d'une maison, marché non dit). Le
    document la dit par ``flush`` comme une pose réelle : l'étape « Échauffement des modules »
    la relie à la table société (D-ACAL-84), aucun coefficient n'est posé ici."""
    # B2 (relecture lot 5, tours 2 et 4) — la phrase nomme le geste qui LÈVE la supposition :
    # toujours le toit tracé au calepinage ; « Type de toiture », vide sur un lead résidentiel
    # (ou de marché non dit), est dit dans son vrai rôle : il ne CHANGE la pose supposée que
    # pour un toit plat. Rempli, ou site commercial / industriel / agricole : le toit tracé seul.
    if type_toiture == 'terrasse_beton':
        flush, champ, raison, quoi = False, 'type_toiture', 'toit plat déclaré', A_TRACER_LE_TOIT
    elif type_installation in ('commercial', 'industriel', 'agricole'):
        flush, champ, raison, quoi = False, 'type_installation', 'lead %s' % type_installation, A_TRACER_LE_TOIT
    else:
        flush, champ, raison = True, 'type_toiture', 'panneaux à plat sur la couverture'
        quoi = A_TRACER_LE_TOIT if type_toiture else A_RENSEIGNER_POSE
    valeur = 'affleurante' if flush else 'sur châssis'
    return flush, {'code': 'pose_supposee', 'champ': champ, 'valeur': valeur, 'source': 'defaut',
                   'message': 'Pose des panneaux supposée %s (%s) : %s.' % (valeur, raison, quoi)}


def _document_du_plan(lat, lon, nb_panneaux, *, pente_deg, azimut_deg, watt_document=None, flush=True):
    """Le document ``roof_layout`` v2 du toit supposé : l'épingle (sans point donné : aucune,
    le site est alors celui du lead, résolu comme pour sa pose) et UN pan posé ;
    ``watt_document`` : la puissance unitaire portée par le document (``modules[].pmaxWc``,
    lue par la pose comme celle d'un pan) quand la fiche n'en a pas ; ``flush`` : la pose
    supposée (ACAL2045)."""
    epingle = {'pin': {'lat': lat, 'lng': lon}} if lat is not None and lon is not None else {}
    geometrie = {'count': nb_panneaux, 'azimuthDeg': azimut_deg, 'tiltDeg': pente_deg, 'family': 'surimposition',
                 'flush': flush}
    modeles = {}
    if watt_document:
        geometrie['moduleId'] = MODULE_DE_LA_CONCEPTION
        modeles = {'modules': [{'id': MODULE_DE_LA_CONCEPTION, 'pmaxWc': watt_document}]}
    return {'version': 2, **epingle, **modeles,
            'zones': [{'id': PAN_SUPPOSE, 'label': 'Toit supposé', 'geometry': geometrie}]}


def _watt_de_la_designation(designation):
    """Le watt écrit dans la désignation du module (la regex unique ``core.product_roles.WATT_RE``), sinon ``None``."""
    from core.product_roles import WATT_RE

    trouve = WATT_RE.search(designation) if isinstance(designation, str) else None
    return float(trouve.group(1)) if trouve else None


def _taille(kwc, watt_fiche, nb_conception, watt_conception=None):
    """``(nb, watt, watt_document)`` : la fiche publie sa puissance ⇒ le kWc au module près ;
    sinon le compte de la CONCEPTION et la puissance unitaire LUE de son module (``watt_conception`` : la désignation
    de la ligne module), portés par le document ; ni l'un ni l'autre ⇒ ``(0, 0, None)`` (la simulation refuse,
    nommée). JAMAIS kWc ÷ panneaux : le kWc est rangé ARRONDI (3 × 715 W = 2,145 → 2,15 → « 716,7 W »), ce quotient
    invente un module qui n'existe pas — un watt illisible refuse, il ne se devine pas."""
    if watt_fiche:
        return max(1, int(round(float(kwc) * 1000 / watt_fiche))), watt_fiche, None
    if nb_conception and kwc and watt_conception and float(watt_conception) > 0:
        watt = float(watt_conception)
        return int(nb_conception), watt, watt
    return 0, 0.0, None


def _chainage_absent(etape, noms, fiche):
    """Le SEUL faux manque de fiche connu : « Fenêtre MPPT » et « Pertes ohmiques DC » nomment
    ``fiche_module.vmp_v`` quand le Vmp manque OU quand le chaînage (modules par chaîne) manque
    (``etapes/mppt.py``, ``etapes/ohmique_dc.py`` : ``if not vmp or not modules…``). Le Vmp lu
    par le lecteur de ces étapes (``valeurs.nombre``, non nul comme elles l'exigent) ⇒ c'est le
    chaînage qui manque, pas la fiche."""
    from .etapes import mppt, ohmique_dc
    from .valeurs import nombre

    return (etape.get('libelle') in (mppt.LIBELLE, ohmique_dc.LIBELLE) and noms == ['vmp_v']
            and bool(nombre((fiche or {}).get('vmp_v'))))


def _champ_de_fiche(etape, fiche):
    """Le champ manquant d'une étape omise pour une raison ``fiche_module.*`` (le texte entier
    de « Champ manquant : « … » », qui peut nommer aussi le réglage société qui la lève), sinon
    ``None``. Relecture lot 5 (tour 4) : la valeur brute de la fiche n'est PAS rejugée ici —
    l'étape l'a lue avec son propre lecteur et l'a refusée (« -0,35 », ``uc_w_m2k: 0``, une
    technologie faite d'espaces…) : c'est un manque. Seule exception : :func:`_chainage_absent`."""
    motif = etape.get('motif_omission') or ''
    noms = re.findall(r'fiche_module\.(\w+)', motif)
    if not noms or _chainage_absent(etape, noms, fiche):
        return None
    entier = re.search(r'Champ manquant : « ([^»]*fiche_module\.[^»]*) »', motif)
    return entier.group(1).strip() if entier is not None else 'fiche_module.' + noms[0]


def _nom_du_champ(champ):
    """Le champ de fiche manquant EN MOTS (jamais ``fiche_module.<clé>``) ; inconnu : « une valeur de sa fiche »."""
    from .rapport.champs_lisibles import champ_en_clair

    return champ_en_clair(champ) or 'une valeur de sa fiche'


def _suppositions_du_module(rendu, materiel, nb, watt_document):
    """Rien d'inventé : la puissance prise de la conception (fiche sans ``pmax_wc``), puis
    CHAQUE étape de la cascade omise pour une raison ``fiche_module.*`` — que la fiche porte
    sa puissance ou non (relecture lot 5, B1 : une fiche à puissance sans coefficient de
    température faisait omettre l'échauffement en silence) —, le produit et le champ nommés."""
    nom = ((materiel or {}).get('designations') or {}).get('module') or 'module du moteur'
    dites = [{'code': 'puissance_module_de_la_conception', 'champ': 'fiche_technique', 'valeur': watt_document,
              'source': 'conception', 'message': MESSAGE_PUISSANCE_CONCEPTION % (
                  '{:g}'.format(watt_document), nb, nom)}] if watt_document else []
    for etape in (rendu['blocs'].get('cascade') or {}).get('etapes') or ():
        champ = _champ_de_fiche(etape, (materiel or {}).get('module'))
        if champ is None:
            continue
        dites.append({'code': 'fiche_module_incomplete', 'champ': 'fiche_technique', 'valeur': champ,
                      'source': 'defaut',
                      'message': MESSAGE_ETAPE_SANS_FICHE % (etape.get('libelle'), nom, _nom_du_champ(champ))})
    return dites


def simuler_plan_par_defaut(company, lat, lon, kwc, *, pente=None, azimut=AZIMUT_SUD_DEG, pertes=None,
                            lead_id=None, produits=None, nb_panneaux=None, materiel=None, reglages=None,
                            client=None, type_installation=None, type_toiture=None, watt_conception=None):
    """La production du plan par défaut de ``kwc`` kWc au point ``(lat, lon)``, SANS ÉCRITURE.

    ``lat`` / ``lon`` à ``None`` : le point du lead ``lead_id`` (repère toit, sinon ville de
    référence), lu par la simulation comme pour une pose de ce lead ;
    ``pente`` : la pente déclarée du lead (``None`` ⇒ :func:`_pente_supposee_deg`, dite dans ``suppositions``) ;
    ``pertes`` : postes saisis (``None`` ⇒ aucun : les valeurs de départ de la cascade) ;
    ``produits`` : ``{module, onduleur}`` identifiants produit (le matériel du moteur ;
    un rôle absent garde la résolution du calepinage) ; ``nb_panneaux`` : le compte de la
    CONCEPTION, employé seulement quand la fiche du module ne porte aucune puissance (le plan
    se pose alors à la taille de la conception, puissance portée par le document comme une
    pose réelle, et le dit dans ``suppositions``) ; ``watt_conception`` : la puissance unitaire de
    ce module lue par l'appelant (``None`` ⇒ lue ici sur la désignation du module du matériel,
    ``WATT_RE``) — illisible, le plan refuse au lieu de diviser le kWc arrondi par le compte.
    ``materiel`` / ``reglages`` / ``client`` : substitutions internes et de test de ``construire_contexte``.
    ``type_installation`` / ``type_toiture`` : les champs du lead qui font la pose supposée
    (:func:`_pose_supposee`, toujours dite dans ``suppositions``).

    Rend ``{production_annuelle, production_mensuelle, nb_panneaux, kwc, pente_deg,
    azimut_deg, version_moteur, hash_entree, complete, suppositions, document}``
    (``complete`` : le total de la cascade est complet, aucune perte du socle manquante —
    ADEV155 ne sert au moteur qu'un plan complet). Lève
    ``SimulationRefusee`` (champ nommé) comme la simulation de la pose."""
    from ..models import Calepinage
    from .devis_retenu import lecture_de_liste
    from .electrique import resoudre_materiel
    from .simulation import CLE_SIMULATION, simuler_calepinage

    pivot = Calepinage(company=company, lead_id=lead_id, roof_layout={}, pertes=list(pertes or []))
    # Bascule 15 — le plan est simulé PAR le moteur, pendant le calcul de la conception du lead : le pivot
    # (lead_id posé pour le point) lit la conception rangée telle quelle, sans rien du moteur (ni
    # péremption, ni relance en file : sinon chaque relance remettait une relance d'elle-même en file).
    # La résolution du matériel en fait partie : un rôle que le moteur n'impose pas (l'optimiseur) se
    # résout par la conception du lead (``equipements.materiel_de_la_conception``).
    with lecture_de_liste():
        if materiel is None:
            imposes = {'%s_produit' % role: pk for role, pk in (produits or {}).items() if pk}
            materiel = resoudre_materiel(company, imposes, calepinage=pivot)
        nb, watt, watt_document = _taille(
            kwc, float(((materiel or {}).get('module') or {}).get('pmax_wc') or 0), nb_panneaux,
            watt_conception if watt_conception is not None
            else _watt_de_la_designation(((materiel or {}).get('designations') or {}).get('module')))
        pente_deg = float(pente) if pente is not None else _pente_supposee_deg()
        flush, pose_dite = _pose_supposee(type_installation, type_toiture)
        pivot.roof_layout = _document_du_plan(lat, lon, nb, pente_deg=pente_deg, azimut_deg=float(azimut),
                                              watt_document=watt_document, flush=flush)
        # Les comparaisons (autre base météo, NASA, plan optimal) ne changent aucun chiffre rendu ici : pas d'attente.
        rendu = simuler_calepinage(pivot, forcer=True, enregistrer=False, materiel=materiel, reglages=reglages,
                                   client=client, comparer=False)
    production = rendu['blocs'].get('production') or {}
    return {
        'production_annuelle': (production.get('total') or {}).get('p50_kwh'),
        'production_mensuelle': [m.get('p50_kwh') for m in production.get('mensuel') or []] or None,
        'nb_panneaux': nb, 'kwc': round(nb * watt / 1000, 3),
        'pente_deg': pente_deg, 'azimut_deg': float(azimut),
        'version_moteur': rendu['blocs'][CLE_SIMULATION]['version_moteur'],
        'hash_entree': rendu['hash_entree'],
        'complete': (production.get('total') or {}).get('complete') is True,
        'suppositions': ([] if pente is not None else [{
            'code': 'pente_supposee', 'champ': 'inclinaison_deg', 'valeur': pente_deg,
            'source': 'defaut', 'message': MESSAGE_PENTE_SUPPOSEE % pente_deg}]) + [pose_dite]
        + _suppositions_du_module(rendu, materiel, nb, watt_document),
        'document': pivot.roof_layout,
    }
