"""QJR77 — LA COUCHE LIÉE AU DEVIS du dimensionnement (déplacement PUR).

CE QUE CE MODULE EST. ``apps.ventes.dimensionnement`` était DEUX modules dans
un fichier : un balayage PUR — sans base de données, sans instance, testable
avec des nombres (``bornes_candidates``, ``balayer_tailles``,
``choisir_recommandation*``, ``recommander_taille``…) — et la couche qui LIT
un ``Devis`` (ses lignes, son ``roof_layout``, sa remise) et qui MUTE
l'instance qu'on lui passe (:data:`_MEMO_PLAFOND_PHYSIQUE`). La seconde vit
ici depuis le 29/08/2026.

CE DÉPLACEMENT NE CHANGE RIEN. Les corps sont repris À L'OCTET PRÈS ;
``apps.ventes.dimensionnement`` RÉ-EXPORTE chacun de ces noms, si bien
qu'aucun appelant n'a été touché et que ``from apps.ventes.dimensionnement
import plafond_toit_du_devis`` continue de fonctionner. Le pin de surface
``apps/ventes/tests/test_qjr_dimensionnement_surface.py`` garde ce contrat :
un ré-export oublié y est rouge en quelques secondes, là où flake8 ne
signale JAMAIS la disparition d'un nom importé par un AUTRE module.

RÈGLE #4 : ce module n'écrit RIEN (aucun statut, aucune ligne, aucun total,
aucun PDF) — il LIT un devis et rend des nombres de VENTE, jamais un prix
d'achat ni une marge.

QJR237 (31/08/2026) — CE MODULE N'IMPORTE PLUS PAR LA FAÇADE. Il lisait HUIT de
ses dépendances (13 noms) via ``apps.ventes.services`` — le motif exact que
``domain/__init__.py`` interdit, parce qu'il a déjà cassé tout l'import backend
une fois. C'était le SEUL violateur du paquet. Les 13 noms visent désormais les
modules qui PORTENT leur corps (``domain.geometrie``, ``domain.catalogue``,
``domain.composition``, ``domain.etudes``, ``domain.taille``) : remplacement
MÉCANIQUE, aucun changement de comportement (``services`` n'était qu'un jeu
d'alias vers ces mêmes objets). Les imports restent FONCTION-LOCAUX, comme
avant — c'est ce qui rendait le défaut latent plutôt que fatal, et c'est aussi
ce qui garde les cycles de ``domain/`` inoffensifs.

Les ≥ 10 cycles d'import de ``domain/`` sont, eux, une TOLÉRANCE CONÇUE
(``domain/__init__.py``, imports en bas de fichier) et ne sont PAS à corriger.

POURQUOI L'IMPORT DES OUTILS PURS EST EN BAS DE CE FICHIER. Les deux moitiés
se citent : celle-ci a besoin des outils du balayage (``_num``,
``_lire_composition``, ``_payback``…), et ``dimensionnement.py`` a besoin des
noms d'ici pour les ré-exporter. Placer LES DEUX imports en fin de fichier —
après toutes les définitions — rend le cycle inoffensif DANS LES DEUX SENS
d'import : quel que soit le module chargé le premier, l'autre trouve déjà
définis les noms qu'il vient chercher. Les fonctions, elles, ne résolvent
leurs globales qu'à l'APPEL, jamais à l'import.
"""
from __future__ import annotations

import logging
import math

from core.money import quantize_mad

logger = logging.getLogger(__name__)


# ════════════════════════════════════════════════════════════════════════════
# L'ÉCHELLE DE PALIERS BATTERIE (ordre fondateur, 25/08/2026)
# ════════════════════════════════════════════════════════════════════════════
#
# VERBATIM : « more than just 2 batteries in the web page battery option ; extra
# batteries might add extra panels with extra cost, that is still fine ».
#
# CE QUI CHANGE PAR RAPPORT À DIM2. Le mini-balayage de ``balayer_tailles``
# répond à « à CHAMP DONNÉ, que change une batterie de plus ? » — et la règle
# « batteries toujours pleines » y REJETTE tout palier qu'un champ trop petit
# ne saurait charger. La question du fondateur est l'INVERSE : « et si je veux
# CETTE banque de batteries, que faut-il ? ». La même règle ne rejette donc
# plus le palier : elle TIRE LES PANNEAUX NÉCESSAIRES. Des batteries en plus
# amènent des panneaux en plus, qui coûtent plus — « that is still fine ».

#: Nombre de paliers montrés AU-DELÀ du palier retenu. Ce n'est pas une règle
#: métier : c'est la LONGUEUR RAISONNABLE d'un choix à l'écran. La liste
#: s'arrête de toute façon d'elle-même au plafond du toit ou dès qu'un palier
#: ne se remplit plus, souvent bien avant.
#: BATHOMO (fondateur 26/08/2026) — « we can go up to 30 or 40 kWh using
#: 5 kWh batteries, no problem » : 8 → 16, marge explicite pour que l'échelle
#: n'écrête plus une installation qui peut légitimement monter à 6-8 packs
#: de 5 kWh au-delà du palier retenu (l'ancienne valeur suffisait déjà
#: mathématiquement combinée à ``MAX_PALIERS_STOCKAGE``, mais la coupait
#: PILE là où un grand champ commençait à devenir intéressant).
MAX_PALIERS_ECHELLE = 16

#: GARDE-FOU DE CALCUL : nombre maximal de tailles de champ réellement sondées.
#: Chaque sonde coûte une composition catalogue par palier PLUS douze
#: simulations journalières ; la recherche du champ minimal est DICHOTOMIQUE
#: (≈ log₂ du plafond, mutualisée entre paliers puisqu'ils montent ensemble),
#: si bien que ce plafond n'est jamais atteint sur un profil réel — il est là
#: pour qu'un catalogue pathologique ne puisse pas faire boucler un aperçu.
MAX_SONDES_ECHELLE = 24


def plafond_toit_du_devis(devis):
    """Le nombre de panneaux que le calepinage 3D DESSINE — la cible du devis.

    CE N'EST PAS LA CONTENANCE DU TOIT, et cette docstring a menti jusqu'au
    26/08/2026 : elle annonçait « panneaux PHYSIQUEMENT POSABLES » alors
    qu'elle délègue à ``services._cible_panneaux_du_layout``, qui lit
    ``layout.result.panels`` — LE NOMBRE DE PANNEAUX QUE LE COMMERCIAL A
    DESSINÉS. Il dessine ce dont le client a besoin, puis s'arrête : le toit en
    tient presque toujours davantage. Le mensonge a coûté une vraie régression
    (devis live test15) : la taille « Max » d'``offres_tailles`` s'ancrait ici,
    Recommandé est resynchronisé sur ce MÊME dessin, donc Max valait Recommandé
    sur TOUT devis calepiné et la troisième carte s'effondrait toujours.

    CE NOMBRE-CI RESTE LE BON POUR LA RESYNCHRONISATION ET POUR L'ÉCHELLE DE
    PALIERS : ce qui a été dessiné EST la cible de resynchronisation, et il est
    lu par la MÊME fonction qu'elle (``_cible_panneaux_du_layout`` sur
    ``Devis.roof_layout``) — deux lectures du toit finiraient par diverger.

    LA CONTENANCE, elle, se MESURE sur la géométrie réelle :
    :func:`apps.ventes.calepinage_options.capacite_toit_du_devis` (panneaux
    conservés + extension maximale prouvée à l'intérieur du polygone). C'est
    elle, et elle seule, qui a le droit de dire « ce toit accepte N panneaux ».

    ``None`` quand le devis ne porte aucun calepinage — l'échelle n'est alors
    bornée que par ses garde-fous de calcul, jamais par une surface inventée.
    """
    layout = getattr(devis, 'roof_layout', None)
    if not isinstance(layout, dict):
        return None
    from apps.ventes.domain.geometrie import (
        _cible_panneaux_du_layout, extract_roof_config)
    try:
        toiture = extract_roof_config(layout) or {}
    except Exception:  # noqa: BLE001 — un layout illisible n'est pas un plafond (D-ENF22-BLE001)
        logger.warning("dimensionnement_devis.plafond_toit_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
        toiture = {}
    try:
        cible = int(_cible_panneaux_du_layout(layout, toiture) or 0)
    except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
        logger.warning("dimensionnement_devis.plafond_toit_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
        return None
    return cible if cible > 0 else None


def contour_du_devis_lnglat(devis):
    """Les anneaux ``[[lng, lat], …]`` du TRACÉ CLIENT de ce devis, ou ``[]``.

    DEUX SOURCES, DANS CET ORDRE, ET AUCUNE N'INVENTE UNE GÉOMÉTRIE :

    1. les zones du calepinage porté par le devis (``roof_layout['zones']``,
       ``vertices`` en ``[[lng, lat], …]`` — la convention de
       ``services.zone_toit_depuis_contour``, qui y recopie précisément le
       contour dessiné par le client) ;
    2. à défaut, ``Lead.roof_outline`` via ``services.contour_client_lnglat``
       (qui porte déjà les deux formes réellement stockées et le seuil de trois
       sommets).

    Un anneau de moins de trois sommets est écarté, jamais réparé.
    """
    anneaux = []
    layout = getattr(devis, 'roof_layout', None)
    if isinstance(layout, dict):
        for zone in (layout.get('zones') or []):
            if not isinstance(zone, dict):
                continue
            anneau = []
            for point in (zone.get('vertices') or []):
                if not isinstance(point, (list, tuple)) or len(point) < 2:
                    continue
                try:
                    anneau.append([float(point[0]), float(point[1])])
                except (TypeError, ValueError):
                    continue
            if len(anneau) >= 3:
                anneaux.append(anneau)
    if anneaux:
        return anneaux
    from apps.ventes.domain.geometrie import contour_client_lnglat
    contour = contour_client_lnglat(getattr(devis, 'lead', None))
    return [contour] if contour else []


#: Mémo posé sur l'INSTANCE de devis — même patron que
#: ``calepinage_options._MEMO_CAPACITE``. La borne physique lit le catalogue
#: (le produit panneau et sa fiche technique) : sans mémo, un endpoint public
#: non caché la relirait une fois par carte et par variante.
_MEMO_PLAFOND_PHYSIQUE = '_taqinor_plafond_physique'


def plafond_physique_du_devis(devis):
    """La BORNE PHYSIQUE DURE du tracé client — ``None`` si indéterminable.

    ``aire du contour ÷ aire d'un panneau``, prononcée par la fonction qui la
    porte déjà (:func:`apps.ventes.services.plafond_physique_du_contour`) : on
    ne réécrit pas ici une seconde formule de surface. Plusieurs zones se
    SOMMENT — chacune est un morceau de toit réel.

    CE QUE CETTE BORNE EST, ET CE QU'ELLE N'EST PAS. Elle ne dépend d'aucun
    paramètre que le client ne nous a pas donné (ni pente, ni azimut, ni retrait
    de rive) : elle n'invente rien, et elle est LARGE par construction — un
    calepinage réel tient toujours nettement moins. Ce n'est donc PAS une
    contenance ; c'est le mur au-delà duquel une taille serait physiquement
    impossible. Elle ne sert qu'à PLAFONNER, jamais à proposer un nombre.

    Ne lève JAMAIS : un catalogue ou une géométrie illisibles ne valent pas un
    plafond, ils valent ``None``.
    """
    memo = getattr(devis, _MEMO_PLAFOND_PHYSIQUE, None)
    if isinstance(memo, tuple) and len(memo) == 1:
        return memo[0]
    plafond = None
    try:
        from apps.ventes.domain.geometrie import (
            _panneau_pour_calepinage, plafond_physique_du_contour)
        anneaux = contour_du_devis_lnglat(devis)
        if anneaux:
            produit, _societe = _panneau_pour_calepinage(
                getattr(devis, 'roof_layout', None) or {},
                company=getattr(devis, 'company', None), devis=devis)
            total = 0
            for anneau in anneaux:
                part = plafond_physique_du_contour(anneau, produit)
                if part:
                    total += int(part)
            plafond = total or None
    except Exception:  # noqa: BLE001 — une géométrie illisible n'est pas un (D-ENF22-BLE001)
        # plafond : on n'en publie aucun.
        logger.warning('plafond physique du toit indisponible', exc_info=True)
        plafond = None
    try:
        setattr(devis, _MEMO_PLAFOND_PHYSIQUE, (plafond,))
    except Exception:  # noqa: BLE001 — un objet non mutable ne coûte que le (D-ENF22-BLE001)
        # mémo, jamais le résultat.
        logger.warning(
            "dimensionnement_devis.plafond_physique_du_devis : erreur ignorée (mode dégradé)", exc_info=True)
    return plafond


def plus_grande_contenance(capacite, plafond, borne_physique=None):
    """LA RÈGLE « ce toit accepte N panneaux », en UN SEUL endroit.

    LA CONTENANCE MESURÉE COMMANDE. Quand elle existe, le compte DESSINÉ n'est
    qu'un plancher : le ``max()`` n'est pas une hésitation, la contenance vaut
    par construction au moins le posé (elle part de lui et ne fait qu'ajouter),
    si bien que le second terme ne l'emporte que sur un layout dont le
    ``result.panels`` déclaré dépasse les panneaux réellement sérialisés. Dans
    ce cas-là, refuser de compter la différence RÉTRÉCIRAIT une borne qui
    existait déjà — on ne durcit jamais un plafond de toit sur une incohérence
    de données.

    SANS CONTENANCE MESURÉE, LE COMPTE DESSINÉ NE PINCE PLUS RIEN (correction
    ordonnée le 28/08/2026). Un devis AUTOMATIQUE naît avec un layout
    CONTOUR-SEUL (``services.zone_toit_depuis_contour``) : aucun panneau n'y est
    sérialisé, donc rien n'est mesurable, et ``result.panels`` n'y porte que la
    CIBLE VENDUE. Le prendre pour un plafond de toit revenait à dire « ce toit
    accepte exactement ce que je viens de vendre » — Max valait Recommandé, la
    troisième carte s'effondrait sur tout devis automatique, et la présence du
    layout court-circuitait en plus le repli « dernière taille éligible du
    balayage ». Le dessin reste ce qu'il est — la cible de RESYNCHRONISATION —
    et la seule borne honnête qui subsiste est la borne PHYSIQUE du tracé
    (:func:`plafond_physique_du_devis`).

    ``None`` quand rien n'aboutit : pas de plafond de toit du tout (jamais une
    surface inventée).
    """
    if capacite:
        valeurs = [int(v) for v in (capacite, plafond) if v]
        return max(valeurs)
    return int(borne_physique) if borne_physique else None


def contenance_toit_du_devis(devis):
    """Le plus grand nombre de panneaux que le TOIT de ce devis accepte.

    LA FONCTION QUE TOUT CE QUI PROPOSE UNE TAILLE DOIT LIRE — l'échelle de
    paliers batterie comme les trois tailles Éco/Recommandé/Max. Elle mesure
    (:func:`~apps.ventes.calepinage_options.capacite_toit_du_devis` : panneaux
    conservés + extension maximale PROUVÉE dans le polygone réel) ; à défaut de
    géométrie mesurable, elle retombe sur la BORNE PHYSIQUE du tracé client
    (:func:`plafond_physique_du_devis`) — et sur rien d'autre : le compte
    DESSINÉ ne borne plus le toit (voir :func:`plus_grande_contenance`). Sans
    tracé ni calepinage : ``None`` et AUCUNE borne de toit, exactement comme
    avant.

    UN SEUL BALAYAGE PAR REQUÊTE : la mesure est mémoïsée sur l'instance de
    devis, si bien que l'échelle, les cartes et la clé publique la partagent.
    Le mur physique, lui, n'est LU QUE si la mesure a échoué — il interroge le
    catalogue, et le calculer d'office coûterait une requête par dérivation
    pour un nombre que :func:`plus_grande_contenance` jetterait.
    """
    from apps.ventes.calepinage_options import capacite_toit_du_devis
    capacite = capacite_toit_du_devis(devis)
    physique = None if capacite else plafond_physique_du_devis(devis)
    return plus_grande_contenance(capacite, plafond_toit_du_devis(devis),
                                  physique)


def _compter_modules_batterie(lignes_vue):
    """``(nb de modules 5 kWh, nb de modules 10 kWh)`` LUS sur la composition.

    Le kWh est celui du NOM du produit — c'est-à-dire le NOMINAL imprimé sur
    l'étiquette, la grandeur avec laquelle le fondateur et le client comptent
    (« deux batteries de 10 »), là où ``capacite_kwh`` porte la capacité UTILE
    fichée. Les deux coexistent volontairement : l'une se compte, l'autre se
    calcule.

    Un module d'une AUTRE taille (le jour où le catalogue en référence un) ne
    tombe dans aucun des deux compteurs — jamais reclassé de force dans le
    voisin le plus proche : ``capacite_kwh`` continue, lui, à dire la vérité.
    """
    from apps.ventes.domain.catalogue import _parse_kwh
    cinq = dix = 0
    for ligne in (lignes_vue or []):
        if ligne.get('role') != 'batterie':
            continue
        nominal = _num(_parse_kwh(ligne.get('designation') or ''))
        quantite = int(_num(ligne.get('quantite')))
        if quantite <= 0:
            continue
        if abs(nominal - 5.0) < 1.0:
            cinq += quantite
        elif abs(nominal - 10.0) < 1.0:
            dix += quantite
    return cinq, dix


def _compter_modules_batterie_generique(lignes_vue):
    """``(nb_modules, module_kwh)`` — GÉNÉRALISATION de
    :func:`_compter_modules_batterie` à N'IMPORTE QUEL calibre (A1, revue
    adversariale Fable 26/08/2026) : ``nb_batteries_5``/``nb_batteries_10``
    rendent ``(0, 0)`` pour un devis dont le module vendu n'est NI 5 NI
    10 kWh (le Deye BOS-B-Pack16, 16 kWh, un produit RÉEL des gammes) — une
    composition pourtant bien réelle (prix, capacité) semblerait alors « sans
    batterie ».

    Une composition est TOUJOURS HOMOGÈNE (BATHOMO — jamais un mélange de
    calibres) : au plus UN nominal apparaît réellement sur les lignes
    batterie d'UNE composition. Ce compteur additionne leurs quantités et
    rend ce nominal-là, quel qu'il soit — jamais restreint à 5/10.
    ``(0, None)`` si aucune ligne batterie lisible n'est présente — jamais
    un calibre inventé."""
    from apps.ventes.domain.catalogue import _parse_kwh
    total = 0
    module_kwh = None
    for ligne in (lignes_vue or []):
        if ligne.get('role') != 'batterie':
            continue
        quantite = int(_num(ligne.get('quantite')))
        if quantite <= 0:
            continue
        nominal = _parse_kwh(ligne.get('designation') or '')
        if nominal is None or nominal <= 0:
            continue
        total += quantite
        if module_kwh is None:
            module_kwh = nominal
    return (total, module_kwh) if total > 0 else (0, None)


def lignes_vendues(devis, option=None):
    """AMOT31 (C-AMOT-032) — LES LIGNES VENDUES d'un devis, ou ``[]``.

    LE sélecteur des lecteurs de dimensionnement (capacité batterie, module,
    configuration vendue, facteur de remise, matériel, compte de modules,
    « Appliquer » une taille) : seule une ligne qui COMPTE DANS LES TOTAUX
    (``LigneDevis.compte_dans_totaux`` : ligne produit NON optionnelle) est
    vendue. Une ligne OPTIONNELLE non activée (XSAL5) ne change donc aucune
    capacité, aucun calibre, aucun matériel ni aucun facteur de remise — et
    « Appliquer » ne l'écrit jamais.

    ``option`` (``'sans'`` / ``'avec'``) — la variante L-2OPT : lignes
    communes + lignes de CETTE option (une ligne réservée à l'autre option
    est écartée). ``None`` ⇒ toutes les lignes vendues. Ne lève jamais (un
    devis non sauvegardé n'a pas de lignes)."""
    try:
        lignes = list(devis.lignes.all())
    except Exception:  # noqa: BLE001 — devis détaché / sans lignes (D-ENF22-BLE001)
        logger.warning("dimensionnement_devis.lignes_vendues : erreur ignorée (mode dégradé)", exc_info=True)
        return []
    from apps.ventes.domain.regles_calcul import calcul_corrige
    # Décision fondateur 08/10/2026 — devis envoyé avant AMOT31
    # (``regles_calcul = 1``) : toute ligne produit compte, optionnelle
    # comprise, comme hier.
    _corrige = calcul_corrige(devis)
    autre = {'sans': 'avec', 'avec': 'sans'}.get(option)
    vendues = []
    for ligne in lignes:
        compte = getattr(ligne, 'compte_dans_totaux', None)
        if not _corrige:
            compte = getattr(ligne, 'est_ligne_produit', True)
        elif compte is None:
            compte = (getattr(ligne, 'est_ligne_produit', True)
                      and not getattr(ligne, 'optionnelle', False))
        if not compte:
            continue
        if ligne.quantite is None or ligne.prix_unitaire is None:
            continue
        if autre and (getattr(ligne, 'variante', '') or '') == autre:
            continue
        vendues.append(ligne)
    return vendues


def lignes_vendues_de_l_option(devis, variante):
    """T4-X4-004 — les lignes VENDUES (:func:`lignes_vendues`) de l'option ``variante``
    ('sans'/'avec') : sur un devis à deux options, par ``utils.options.filter_lines_for_option``
    (variante déclarée, rôle, mots-clés, QF9 — la règle du PDF et du noyau monnaie), jamais par
    la seule étiquette ``variante`` (une batterie non étiquetée tombait dans « sans »). Devis à
    une option : la lecture d'avant, inchangée. Vit ICI et non dans ``utils/options`` : ce
    module-là est importé par ``models`` (contrat d'imports M1, CI rouge du 25/11)."""
    from apps.ventes.utils.options import (AVEC_BATTERIE, SANS_BATTERIE, filter_lines_for_option,
                                           has_two_options)
    if not has_two_options(devis):
        return lignes_vendues(devis, variante)
    option = SANS_BATTERIE if variante == 'sans' else AVEC_BATTERIE
    return filter_lines_for_option(lignes_vendues(devis), option, devis=devis)


def _compter_modules_du_devis(devis):
    """Le NOMBRE de modules batterie des lignes réelles (0 = aucun).

    Lecteurs en aval — une ligne BATTERIE : son rôle RANGÉ d'abord
    (``domain.classe_ligne.est``, même lecture que la resynchronisation),
    sinon les mots-clés d'hier. Un compte à 0 sur une batterie au nom muet
    faisait écrire ``battery: None`` dans la cible d'« Appliquer », et la
    resynchronisation (qui lit le rôle) SUPPRIMAIT la ligne de batterie."""
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.services import _is_battery

    total = 0
    # AMOT31 — lignes VENDUES de l'option avec (jamais une optionnelle).
    for ligne in lignes_vendues(devis, 'avec'):
        if not est(ligne, _is_battery, lambda li=ligne: _is_battery(
                getattr(li, 'designation', '') or ''), devis=devis):
            continue
        total += int(_num(getattr(ligne, 'quantite', 0)))
    return total


def _lignes_produit_du_devis(devis):
    """Les LIGNES PRODUIT réellement facturées par ce devis, ou ``[]``.

    Les intertitres de section et les notes (``XSAL14``) ne portent ni prix ni
    quantité : ils ne comptent dans aucun total, donc dans aucune lecture de
    ce module. AMOT31 — ni les lignes OPTIONNELLES non activées : c'est
    :func:`lignes_vendues` (toutes options). Ne lève jamais."""
    return lignes_vendues(devis)


def comptes_panneaux_valides(devis, option=None):
    """ACAL46 (C-ACAL-112) — LES comptes de panneaux « valides » d'un devis :
    l'ensemble ``{n_sans, n_avec}`` (non nuls) contre lequel un calepinage
    est jugé périmé. UNE seule règle, lue par le moteur PDF
    (``quote_engine.builder``, ``layout_stale``) ET par le sélecteur de la
    fiche (``selectors.peremption_layout_devis``) — jamais un recompte de
    plus.

    * lignes PRODUIT comptées dans les totaux : ni section/note, ni ligne
      ``optionnelle`` (add-on hors total, XSAL5 — le même filtre que le
      moteur de rendu) ;
    * classifieur partagé ``solar_classification.is_panel(designation,
      produit.nom)`` — une désignation libre dont le PRODUIT est un panneau
      compte ;
    * deux options (L-2OPT) : une ligne ``sans`` ne compte que dans l'option
      sans, ``avec`` dans l'option avec, une ligne COMMUNE dans les deux.

    ``option`` (``'sans'``/``'avec'``) — un document RÉTRÉCI à une seule
    option (lien public d'une variante) n'imprime que le compte de CETTE
    option : seul celui-là est alors valide. ``None`` ⇒ les deux.

    Un devis sans aucune ligne panneau rend un ensemble VIDE (rien à
    comparer : jamais une alerte inventée). Lecture pure, ne lève jamais."""
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.solar_classification import is_panel

    try:
        lignes = list(devis.lignes.all())
    except Exception:  # noqa: BLE001 — devis détaché / sans lignes (D-ENF22-BLE001)
        logger.warning(
            "dimensionnement_devis.comptes_panneaux_valides : erreur ignorée (mode dégradé)", exc_info=True)
        return set()
    comptes = {'sans': 0, 'avec': 0}
    for ligne in lignes:
        if (getattr(ligne, 'type_ligne', 'produit') or 'produit') != 'produit':
            continue
        if getattr(ligne, 'optionnelle', False):
            continue
        produit = getattr(ligne, 'produit', None)
        # Lecteurs en aval — le rôle RANGÉ sur la ligne d'abord (``domain.classe_ligne``).
        if not est(ligne, is_panel, lambda li=ligne, p=produit: is_panel(
                getattr(li, 'designation', '') or '', getattr(p, 'nom', '') or ''), devis=devis):
            continue
        try:
            quantite = int(round(float(getattr(ligne, 'quantite', 0) or 0)))
        except (TypeError, ValueError):
            continue
        variante = getattr(ligne, 'variante', '') or ''
        if variante not in ('sans', 'avec'):
            variante = ''  # inconnue ⇒ commune (``_variante_de_ligne``)
        if variante in ('', 'sans'):
            comptes['sans'] += quantite
        if variante in ('', 'avec'):
            comptes['avec'] += quantite
    if option in comptes:
        return {comptes[option]} if comptes[option] > 0 else set()
    return {n for n in comptes.values() if n > 0}


def facteur_remise_du_devis(devis) -> float:
    """Le facteur multiplicatif de remise RÉELLEMENT appliqué par ce devis.

    POURQUOI CE FACTEUR EXISTE. Les paliers de l'échelle sont chiffrés sur une
    composition CATALOGUE (prix publics bruts), alors que la carte de la page
    publique affiche le TTC du DEVIS — remise comprise. Sans ce facteur, la
    pilule « retenue » et la carte annonçaient deux prix différents pour le
    MÊME kit, et l'écart entre deux pilules d'un devis remisé était faux.

    LA MÊME SOURCE QUE LE MOTEUR DE RENDU. ``quote_engine.builder`` chiffre une
    ligne à ``prix_unitaire × (1 − remise_ligne/100)`` puis applique
    ``Devis.remise_globale`` au sous-total HT : ce facteur est exactement le
    rapport ``HT net / HT brut`` de cette chaîne, lu sur les lignes RÉELLES.

    PORTÉE : les lignes que l'option AVEC BATTERIE facture — les lignes
    communes (``variante = ''``) et les lignes ``'avec'``, jamais les lignes
    réservées à l'option SANS batterie (L-2OPT). Sur un devis mono-option,
    toutes les lignes sont communes : la portée est le devis entier.

    APPROXIMATION ASSUMÉE ET UNIQUE : quand les lignes portent des remises
    UNITAIRES DIFFÉRENTES, un seul facteur ne peut pas les représenter toutes —
    c'est alors la remise MOYENNE (pondérée par le montant) qui est appliquée à
    chaque palier. Le cas courant (aucune remise de ligne, une remise globale)
    est rendu au centime près. Vaut ``1.0`` (aucune remise) dès que rien n'est
    lisible : jamais un rabais inventé sur un devis qui n'en porte pas.
    """
    try:
        lignes = lignes_vendues(devis, 'avec')
        brut = sum(_num(ligne.quantite) * _num(ligne.prix_unitaire)
                   for ligne in lignes)
        if brut <= 0:
            return 1.0
        apres_lignes = sum(
            _num(ligne.quantite) * _num(ligne.prix_unitaire)
            * (1.0 - _num(getattr(ligne, 'remise', 0)) / 100.0)
            for ligne in lignes)
        globale = _num(getattr(devis, 'remise_globale', 0))
        facteur = (apres_lignes / brut) * (1.0 - globale / 100.0)
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('facteur de remise illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return 1.0
    # Un facteur nul, négatif ou non fini (NaN compris — toute comparaison
    # avec NaN est fausse) ne décrit aucune remise réelle : on rend le prix
    # catalogue plutôt qu'un prix fabriqué.
    if not 0 < facteur < math.inf:
        return 1.0
    return facteur


def prix_client_composition(cout_catalogue, devis=None, *, facteur=None):
    """AMOT59 (C-AMOT-035) — LE prix de VENTE d'une composition catalogue
    proposée au client (palier du curseur batterie, échelle de paliers,
    cartes Éco/Max) : coût catalogue × facteur de remise du devis
    (:func:`facteur_remise_du_devis`, ou ``facteur`` déjà lu), ramené au
    palier ``PAS_ARRONDI_DEVIS`` inférieur comme le total de tout devis
    (ARRONDI-100). ``None`` si le coût est illisible ou nul. Une fonction,
    trois lecteurs : un pack de plus ne fait plus « sauter » la remise.
    ADVS3 (D-ADVS-4) — ce prix annonce le total du devis : à moins d'1 MAD sous
    une centaine il y remonte, comme le noyau (``devis`` au niveau < 11 : palier d'hier)."""
    cout = _num(cout_catalogue)
    if cout <= 0:
        return None
    if facteur is None:
        facteur = facteur_remise_du_devis(devis) if devis is not None else 1.0
    prix = cout * float(facteur or 1.0)
    from apps.ventes.domain.argent import PAS_ARRONDI_DEVIS, centaine_remontee
    from apps.ventes.domain.noyau_totaux import _ARRONDI_TOLERANCE_MONTEE
    pas = float(PAS_ARRONDI_DEVIS)
    if prix >= pas:
        inferieur = math.floor(prix / pas) * pas
        monte = (inferieur + pas - prix < float(_ARRONDI_TOLERANCE_MONTEE)
                 and centaine_remontee(devis))
        prix = inferieur + pas if monte else inferieur
    from decimal import Decimal, ROUND_HALF_UP
    return float(Decimal(str(prix)).quantize(Decimal('0.01'),
                                             rounding=ROUND_HALF_UP))


def capacite_batterie_des_lignes(devis, lignes=None):
    """La capacité batterie des LIGNES RÉELLES de ce devis, ou ``None``.

    QJR609 — ``lignes`` (facultatif) : les lignes ORM DÉJÀ découpées par
    option (le builder passe celles de l'option AVEC) ; ``None`` ⇒ toutes les
    lignes produit du devis, comportement inchangé.

    C'EST LA CAPACITÉ QUE LE CLIENT ACHÈTE, pas celle que le moteur aurait
    conseillée. Le générateur pose les lignes sur un champ arrondi
    (``autoFillLines`` cible ``round(kwc/5)×5``), si bien que l'optimum du
    moteur et les lignes vendues peuvent désigner deux capacités différentes :
    marquer « Retenu pour ce devis » d'après le moteur affichait alors le prix
    d'une AUTRE capacité que celle du devis.

    Mesurée avec la MÊME grandeur que les paliers de l'échelle
    (:func:`capacite_utile_batterie` — fiche technique d'abord, nom ensuite),
    sans quoi la comparaison opposerait des utiles à des nominaux.

    ``None`` quand le devis ne porte AUCUNE ligne batterie : aucun palier n'est
    alors marqué ``retenu`` — jamais un marquage au hasard."""
    try:
        from apps.ventes.domain.catalogue import _is_battery
        from apps.ventes.domain.classe_ligne import est

        capacite_kwh = 0.0
        source = (_lignes_produit_du_devis(devis) if lignes is None
                  else [li for li in lignes
                        if getattr(li, 'est_ligne_produit', True)
                        and getattr(li, 'quantite', None) is not None])
        for ligne in source:
            designation = getattr(ligne, 'designation', '') or ''
            # Lecteurs en aval — le rôle RANGÉ sur la ligne d'abord (``domain.classe_ligne``).
            if not est(ligne, _is_battery, lambda d=designation: _is_battery(d), devis=devis):
                continue
            quantite = _num(ligne.quantite)
            if quantite <= 0:
                continue
            capacite_kwh += _num(capacite_utile_batterie(
                getattr(ligne, 'produit', None), designation)) * quantite
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('capacité batterie des lignes illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return None
    return round(capacite_kwh, 2) if capacite_kwh > 0 else None


def module_batterie_du_devis(devis):
    """BATHOMO (fondateur 26/08/2026) — le CALIBRE (en kWh, un flottant
    POSITIF quelconque — voir F6 ci-dessous) DÉJÀ engagé par les LIGNES
    RÉELLES de ce devis, ou ``None`` si aucune ligne batterie n'existe
    encore.

    « the battery-related features in the quote web page should ALWAYS use
    the quote items — if the quote has 5 kWh batteries the web page should
    only show 5 kWh batteries ; and we can go up to 30 or 40 kWh using 5 kWh
    batteries, no problem. » :func:`echelle_paliers_batterie` passe cette
    valeur en ``batterie_module_kwh`` à CHAQUE composition qu'elle sonde
    (:func:`apps.ventes.services.composition_residentielle`) : l'échelle
    grandit alors en N modules de CE SEUL calibre — jamais un re-choix
    catalogue qui basculerait vers l'autre calibre au passage d'un multiple
    de 10.

    F6 (revue adversariale 26/08/2026) — GÉNÉRALISÉ à N'IMPORTE QUEL calibre
    positif, jamais un whitelist figé sur 5/10. Un devis qui vend le VRAI
    Deye BOS-B-Pack16 (16 kWh, présent dans les gammes) perdait SILENCIEUSEMENT
    son pin sous l'ancien whitelist — retombant sur un re-choix catalogue,
    exactement la violation « la page suit les articles du devis » que F1
    corrige par ailleurs. Les lignes sont regroupées PAR CALIBRE LE PLUS
    PROCHE (tolérance ±1 kWh, la même que l'ancien couple 5/10) : deux
    lectures d'un même module à l'arrondi près (5.0 / 5.12) ne doivent
    JAMAIS ouvrir deux compartiments distincts.

    F6 — MÊME FILTRE DE VARIANTE que :func:`facteur_remise_du_devis`
    (``variante != 'sans'``) : une ligne réservée à l'option SANS batterie
    (L-2OPT) n'a, par construction, jamais de ligne batterie — mais aligner
    la lecture évite toute divergence future entre les deux fonctions.

    LECTURE, JAMAIS UNE RECOMPOSITION — même source que
    :func:`_compter_modules_batterie` (le nom des lignes déjà vendues). Un
    devis historique EXCEPTIONNELLEMENT mélangé (un devis composé avant ce
    correctif) retient le calibre qui porte la plus grande capacité totale —
    égalité tranchée par le PLUS PETIT calibre (jamais un chiffre inventé,
    la meilleure lecture d'un fait imparfait plutôt qu'un blocage).
    ``None`` (devis sans ligne batterie, ou un devis qui n'existe pas
    encore) ⇒ l'appelant retombe sur le choix ÉCONOMIQUE normal du
    catalogue (comportement inchangé)."""
    try:
        from apps.ventes.domain.catalogue import _is_battery, _parse_kwh
        from apps.ventes.domain.classe_ligne import est

        capacites = {}  # calibre (kWh, ouvert par la 1re ligne) -> capacité
        for ligne in lignes_vendues(devis, 'avec'):
            designation = getattr(ligne, 'designation', '') or ''
            # Lecteurs en aval — le rôle RANGÉ sur la ligne d'abord (``domain.classe_ligne``).
            if not est(ligne, _is_battery, lambda d=designation: _is_battery(d), devis=devis):
                continue
            quantite = _num(ligne.quantite)
            if quantite <= 0:
                continue
            nominal = _num(_parse_kwh(designation))
            if nominal <= 0:
                continue
            calibre = next(
                (c for c in capacites if abs(c - nominal) < 1.0), nominal)
            capacites[calibre] = (
                capacites.get(calibre, 0.0) + nominal * quantite)
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('module batterie du devis illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return None
    if not capacites:
        return None
    # Capacité totale DÉCROISSANTE, égalité tranchée par le calibre
    # CROISSANT (déterministe, jamais dépendant de l'ordre des lignes).
    return min(capacites, key=lambda c: (-capacites[c], c))


def echelle_paliers_batterie(devis, *, plancher_vendu=False, ttc_offert=None):
    """L'ÉCHELLE des paliers de batterie proposables sur CE devis résidentiel.

    PAGE CLIENT — ``plancher_vendu=True`` (fondateur, 04/12/2026) : la règle
    « chaque batterie se remplit » est GARDÉE, mais le champ VENDU (panneaux et
    kWc des lignes de l'option « avec ») est un PLANCHER — jamais un palier
    avec moins de panneaux que le devis (16 → 15 en ajoutant une batterie
    était le défaut vu par le fondateur). Une banque inférieure ou égale à la
    banque vendue garde le champ vendu tel quel ; une banque plus grande prend
    ``max(vendu, champ_minimal)``. Chaque palier porte en plus
    ``panneaux_ajoutes``, ``toit_accueille``, ``onduleur_conserve`` et
    ``onduleur_propose`` (:func:`_echelle_plancher_vendu`) et son prix est
    ancré sur ``ttc_offert`` (TTC de l'option « avec » servi au client) : seul
    l'ÉCART de lignes (batteries, panneaux ajoutés avec ce qui se chiffre au
    panneau, onduleur quand il change) est ajouté, remisé comme le devis.
    Champ vendu illisible ⇒ liste vide. Défaut ``False`` : le comportement
    historique ci-dessous, octet pour octet.

    CONTRAT (PACT10 — écrit AVANT les deux moitiés qui le consomment). Renvoie
    une LISTE de dicts, capacité croissante, chacun portant EXACTEMENT :

    * ``capacite_kwh`` — capacité UTILE réellement livrée par la composition
      catalogue de ce palier (fiche technique, jamais l'étiquette) ;
    * ``nb_batteries_5`` / ``nb_batteries_10`` — combien de modules 5 kWh et
      10 kWh la composition contient, tels qu'on les COMPTE. UNE BANQUE EST
      TOUJOURS HOMOGÈNE (fondateur 26/08/2026) : ces deux compteurs ne sont
      JAMAIS non nuls tous les deux sur le MÊME palier — mélanger des
      calibres dans une même banque est électriquement interdit, et c'est ce
      mélange composé côté serveur qui a fait retirer le Dyness 10 kWh du
      stock de production (cf. ``apps.ventes.services.composition_
      residentielle``, ``apps.stock.management.commands.seed_catalogue``) ;
      restent ``0``/``0`` — MUETS, jamais faux — pour un calibre NI 5 NI
      10 kWh (le Deye BOS-B-Pack16, 16 kWh, un produit RÉEL des gammes) ;
    * ``nb_modules`` / ``module_kwh`` (A1, revue adversariale Fable
      26/08/2026, AJOUT ADDITIF) — la GÉNÉRALISATION de ce même compte à
      N'IMPORTE QUEL calibre : combien de modules IDENTIQUES la composition
      contient, et leur capacité NOMINALE (kWh, étiquette — même grandeur que
      ``nb_batteries_5``/``10``). ``(0, None)`` seulement si aucune batterie
      n'est composée sur ce palier. Pour un calibre 5 ou 10 kWh,
      ``nb_modules`` égale ``nb_batteries_5 + nb_batteries_10`` (un seul des
      deux est non nul) et ``module_kwh`` vaut ``5.0``/``10.0`` — ces deux
      nouvelles clés ne REMPLACENT PAS les anciennes, elles les complètent ;
    * ``nb_panneaux`` — le champ PV que ce palier EXIGE (voir plus bas) ;
    * ``puissance_kwc`` — ce champ en kWc, au wattage du panneau réel ;
    * ``prix_ttc`` — prix de VENTE TTC de la composition complète, **REMISE DU
      DEVIS APPLIQUÉE** (:func:`facteur_remise_du_devis`, la même chaîne que
      ``quote_engine.builder``) : les paliers se comparent alors entre eux ET
      avec le prix affiché sur la carte du devis, jamais un mélange de bases.
      Règle #4 : jamais un prix d'achat, jamais une marge ;
    * ``economies_annuelles`` — MAD/an du moteur horaire sur ce couple
      champ × stockage (une remise change le prix, jamais l'énergie) ;
    * ``payback_annees`` — ``prix_ttc / economies_annuelles``, ou ``None``
      quand l'économie n'est pas chiffrable (jamais un zéro fabriqué) ;
    * ``remplissage_ok`` — la batterie se remplit-elle TOUS LES JOURS ?
    * ``retenu`` — ce palier est-il celui des LIGNES BATTERIE RÉELLES de ce
      devis (:func:`capacite_batterie_des_lignes`) ? Aucune correspondance
      exacte ⇒ AUCUN palier retenu, jamais un marquage approché.

    LA RÈGLE FONDATEUR EST RETOURNÉE, PAS ABANDONNÉE. DIM2 demande « à champ
    donné, quel stockage se remplit ? » et REFUSE les paliers trop gros. Ici la
    question est « pour CETTE banque, que faut-il ? » : la même règle
    (« batteries toujours pleines », 24/08/2026) ne rejette plus le palier, elle
    TIRE LE CHAMP — ``nb_panneaux`` est le PLUS PETIT champ dont le surplus
    quotidien du mois le plus faible charge la banque entièrement. C'est
    exactement ce que le fondateur a autorisé le 25/08 : « extra batteries might
    add extra panels with extra cost, that is still fine ».

    LE CHAMP EST BORNÉ, ET CHAQUE BORNE EST JUSTIFIÉE : la CONTENANCE DU TOIT
    quand le devis porte un calepinage (:func:`contenance_toit_du_devis` — on ne
    propose pas des panneaux qui ne tiennent pas), ET :data:`FACTEUR_MAX_FALAISE`
    × la taille de parité de CE client, plafonnée par
    :data:`MAX_PANNEAUX_BALAYAGE` (2 000, RSIZ8 — règles ≥ 3 ; un devis aux
    règles d'origine garde l'ancien plafond de 120 panneaux,
    :data:`SEUIL_PANNEAUX_RESIDENTIEL`).

    LA BORNE DE TOIT SE MESURE, ELLE NE SE DÉCLARE PAS (26/08/2026). Elle lisait
    :func:`plafond_toit_du_devis`, qui rend le nombre de panneaux DESSINÉS par
    le commercial — pas ce que le toit tient. Sur un devis calepiné, un palier
    que le toit peut nourrir se retrouvait grisé « ne se remplit pas », et
    l'échelle S'ARRÊTAIT là (voir la boucle : ``champ_minimal`` rend ``None``,
    on rend le palier en ``remplissage_ok=False`` puis on ``break``) — les
    capacités supérieures ne s'affichaient jamais.

    ET SUR UN DEVIS AUTOMATIQUE, ELLE NE SE DÉCLARE PLUS DU TOUT (28/08/2026) :
    son layout est CONTOUR-SEUL — rien n'y est mesurable et ``result.panels``
    n'y porte que la cible vendue —, si bien que la borne retombe désormais sur
    le MUR PHYSIQUE du tracé (:func:`plafond_physique_du_devis`) au lieu de
    figer l'échelle sur ce qu'on venait de vendre.

    ``remplissage_ok=False`` n'apparaît QUE sur le premier palier que même le
    champ MAXIMAL ne remplit pas — il est montré (avec son prix et son champ)
    pour que la limite se LISE, puis l'échelle s'arrête.

    LES ENTRÉES SONT CELLES DU TABLEAU DÉJÀ RANGÉ SUR LE DEVIS
    (``services.entrees_dimensionnement_du_devis``, et les mêmes réglages par
    défaut que ``rafraichir_dimensionnement_devis``) : sans cela l'échelle
    désignerait un palier « retenu » calculé sur d'autres hypothèses que celles
    qui l'ont retenu.

    LISTE VIDE quand rien n'est dérivable — devis non résidentiel, sans société,
    sans profil de consommation, localisation non résolue, catalogue sans
    batterie. Jamais un chiffre inventé pour remplir l'écran. Ne lève JAMAIS et
    n'écrit RIEN (aucun statut, aucune ligne, aucun total — règle #4).
    """
    try:
        return _echelle_paliers_batterie(devis, plancher_vendu=plancher_vendu,
                                         ttc_offert=ttc_offert)
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('échelle de paliers batterie indisponible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return []


def _cibles_au_dessus_du_plancher_ve(cibles, equipements):
    """QJR612 — retire les paliers sous le plancher de recharge VE nocturne.

    Sans recharge VE nocturne : ``cibles`` rendu tel quel. Sinon le plancher
    est la plus petite taille d'offre couvrant la recharge (ou la plus grande
    quand le catalogue ne la couvre pas — jamais une taille inventée)."""
    from apps.ventes.horaire.ve_nocturne import plancher_batterie_recharge_ve

    plancher = plancher_batterie_recharge_ve(0.0, equipements, cibles)
    taille = (plancher or {}).get('taille_retenue_kwh')
    if not taille:
        return list(cibles)
    return [c for c in cibles if c >= taille - 0.05]


def _borne_champ_echelle(devis, panneaux_parite):
    """RSIZ8 — le champ maximal de l'échelle de paliers batterie : falaise ×
    parité, plafonné à 2 000 (règles ≥ 3) ; un devis aux règles d'origine
    garde ses paliers servis (plafond 120)."""
    from apps.ventes.domain.regles_calcul import (
        REGLES_CORRIGEES_2710, regles_au_moins)
    plafond = (MAX_PANNEAUX_BALAYAGE
               if regles_au_moins(devis, REGLES_CORRIGEES_2710)
               else SEUIL_PANNEAUX_RESIDENTIEL)
    return min(plafond, int(math.ceil(panneaux_parite * FACTEUR_MAX_FALAISE)))


def _champ_vendu_du_devis(devis):
    """``(panneaux, watt)`` du champ VENDU par l'option « avec » de ce devis,
    ou ``(None, None)``. Lecture ``panneaux_et_watt_lu`` (celle du moteur de
    devis) sur :func:`lignes_vendues_de_l_option` — jamais une seconde
    dérivation ; ``watt`` ``None`` quand il est illisible."""
    try:
        from apps.ventes.quote_engine.lignes_classement import panneaux_et_watt_lu
        panneaux, watt = panneaux_et_watt_lu(lignes_vendues_de_l_option(devis, 'avec'))
    except Exception:  # noqa: BLE001 — un aperçu ne casse jamais un écran (D-ENF22-BLE001)
        logger.warning('champ vendu illisible sur %s',
                       getattr(devis, 'reference', '?'), exc_info=True)
        return None, None
    panneaux = int(panneaux or 0)
    watt = _num(watt)
    return (panneaux if panneaux > 0 else None), (watt if watt > 0 else None)


def _couts_composition(lignes, taux_tva, company=None):
    """Coûts TTC CATALOGUE d'une composition, par rôle : ``batterie``,
    ``onduleur`` (rôles ``core.product_roles.est_onduleur_devis``) et
    ``total`` — TVA de la ligne (``_facteur_ttc_ligne``), la même que
    ``_lire_composition``."""
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from core.product_roles import est_onduleur_devis
    roles = list(getattr(lignes, 'roles', ()) or ())
    couts = {'batterie': 0.0, 'onduleur': 0.0, 'total': 0.0}
    for index, ligne in enumerate(lignes or ()):
        role = roles[index] if index < len(roles) else None
        montant = (_num(getattr(ligne, 'quantite', 0))
                   * _num(getattr(ligne, 'prix_unitaire', 0))
                   * _facteur_ttc_ligne(getattr(ligne, 'produit', None),
                                        getattr(ligne, 'designation', '') or '',
                                        taux_tva, company))
        couts['total'] += montant
        if role == 'batterie':
            couts['batterie'] += montant
        elif est_onduleur_devis(role):
            couts['onduleur'] += montant
    return {cle: round(valeur, 2) for cle, valeur in couts.items()}


def _equipement_vendu(devis, taux_tva):
    """Ce que l'option « avec » VEND, lu sur ses lignes : coûts TTC BRUTS
    (quantité × P.U. × TVA de la ligne, avant remise) des batteries et des
    onduleurs, et la puissance onduleur TOTALE (kW du nom × quantité, la
    lecture de ``_lire_composition``) — ``kw`` ``None`` si illisible."""
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.catalogue import _parse_kw
    from apps.ventes.domain.classe_ligne import est
    from apps.ventes.solar_classification import is_any_inverter, is_battery
    vendu = {'batterie_ttc': 0.0, 'onduleur_ttc': 0.0, 'kw': 0.0}
    kw_lisible = True
    for ligne in lignes_vendues_de_l_option(devis, 'avec'):
        designation = getattr(ligne, 'designation', '') or ''
        montant = (_num(ligne.quantite) * _num(ligne.prix_unitaire)
                   * _facteur_ttc_ligne(getattr(ligne, 'produit', None), designation,
                                        taux_tva, getattr(devis, 'company', None)))
        # L'onduleur d'abord : « Onduleur hybride … compatible batterie » est
        # aussi lu batterie par ``is_battery`` (mots-clés).
        if est(ligne, is_any_inverter, lambda d=designation: is_any_inverter(d), devis=devis):
            vendu['onduleur_ttc'] += montant
            kw = _parse_kw(designation)
            if kw:
                vendu['kw'] += kw * _num(ligne.quantite)
            else:
                kw_lisible = False
        elif est(ligne, is_battery, lambda d=designation: is_battery(d), devis=devis):
            vendu['batterie_ttc'] += montant
    vendu = {cle: round(valeur, 2) for cle, valeur in vendu.items()}
    if not kw_lisible or vendu['kw'] <= 0:
        vendu['kw'] = None
    return vendu


def _prix_ancre_sur_le_devis(ttc_offert, facteur, ecart_catalogue):
    """Fondateur 04/12/2026 — prix d'un palier de la page client : le TTC de
    l'option « avec » + facteur de remise du devis × écart CATALOGUE des seules
    lignes qui changent, arrondi au dirham (moitié vers le haut) — la formule
    de ``public.payload_batterie._ancrer_paliers_sur_le_devis`` pour le
    curseur. Écart nul ⇒ le TTC tel quel. ``None`` si le TTC est illisible ou
    si le prix ne serait pas strictement positif."""
    from decimal import ROUND_HALF_UP, Decimal
    try:
        total = float(ttc_offert)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(total) or total <= 0:
        return None
    if abs(_num(ecart_catalogue)) < 0.005:
        return total
    prix = float(Decimal(str(total + float(facteur or 1.0) * _num(ecart_catalogue))
                         ).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    return prix if prix > 0 else None


def _echelle_paliers_batterie(devis, plancher_vendu=False, ttc_offert=None):
    """Le calcul de :func:`echelle_paliers_batterie`, sans son filet."""
    from apps.ventes.domain.regles_calcul import calcul_corrige
    # Décision fondateur 08/10/2026 — devis envoyé avant AMOT29/AMOT59
    # (``regles_calcul = 1``) : prix et payback des paliers d'hier.
    _corrige = calcul_corrige(devis)
    from apps.parametres.pvgis_profils import productible_mensuel
    from apps.ventes.etude_horaire import balayer_stockage_horaire
    from apps.ventes.horaire.batterie_lignes import (
        # L-DECH — SOURCE UNIQUE des bornes de puissance batterie.
        puissances_batterie_des_lignes,
    )
    from apps.ventes.domain.etudes import entrees_dimensionnement_du_devis
    from apps.ventes.domain.etape_composer import (
        composer_sonde,
        contexte_sonde_du_devis,
        sonder_wattage,
    )

    entrees = entrees_dimensionnement_du_devis(devis)
    conso = (entrees or {}).get('conso_kwh_mensuelles')
    if not conso:
        return []
    conso_annuelle = sum(_num(v) for v in conso)
    if conso_annuelle <= 0:
        return []

    from apps.ventes.domain.entrees import kwargs_moteur_de_l_etude  # angle rangé de l'étude (03/12/2026)
    mensuel = productible_mensuel(ville=entrees['ville'], lat=entrees['lat'], lon=entrees['lon'],
                                  angle_deg=kwargs_moteur_de_l_etude(entrees, devis)['angle_deg'])
    if not mensuel:
        return []
    productibles, _source = mensuel
    productible_annuel = sum(_num(v) for v in productibles)
    if productible_annuel <= 0:
        return []

    # QJR605 — L'INTENTION DU DEVIS (gamme, phase, MPPT, TVA du devis,
    # hors-réseau, structure vendue) : chaque palier se compose par
    # ``pipeline.composer_sonde``, le même constructeur que le devis. Avant,
    # l'échelle composait en direct, TVA 20 figée, sans phase ni gamme.
    sonde_devis = contexte_sonde_du_devis(devis)
    # BATHOMO (fondateur 26/08/2026) — DÉNOMINATION PAR LE DEVIS. Un devis
    # qui vend déjà des batteries impose ce calibre à TOUTE l'échelle
    # sondée ci-dessous : jamais un re-choix catalogue qui ferait basculer un
    # rang de l'échelle vers un autre calibre que celui réellement vendu.
    # ``None`` (devis sans ligne batterie) ⇒ le choix ÉCONOMIQUE normal.
    module_devis = module_batterie_du_devis(devis)

    # Le wattage du panneau RÉELLEMENT retenu par le catalogue — LA sonde
    # partagée avec ``balayer_tailles`` et les cartes de taille.
    panel_watt = _num(sonder_wattage(sonde_devis))
    if panel_watt <= 0:
        return []
    import dataclasses
    sonde_devis = dataclasses.replace(sonde_devis, panel_watt=panel_watt)
    # La TVA DU DEVIS (repli de lecture des lignes composées).
    taux_tva = sonde_devis.taux_tva
    # Fondateur 04/12/2026 — page client : le champ VENDU est un plancher.
    # Le wattage du champ (kWc simulé et publié) est celui LU sur les lignes ;
    # le wattage catalogue ne sert qu'à composer.
    watt_champ = panel_watt
    panneaux_vendus = None
    if plancher_vendu:
        panneaux_vendus, watt_vendu = _champ_vendu_du_devis(devis)
        if panneaux_vendus is None:
            return []
        watt_champ = watt_vendu or panel_watt

    def composer(panneaux, kwc, cible, journal):
        """Une composition catalogue AVEC batterie, ou ``None`` — jamais une
        exception : un palier impossible ne fait pas tomber l'échelle."""
        try:
            return composer_sonde(
                sonde_devis, panneaux, avec_batterie=True, cible_kwh=cible,
                module_kwh=module_devis, avertissements=journal)
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning('composition impossible à %s panneaux / %s kWh',
                           panneaux, cible, exc_info=True)
            return None

    # ── LES BORNES DU CHAMP ──────────────────────────────────────────────────
    panneaux_parite = max(1, int(math.ceil(
        (conso_annuelle / productible_annuel) * 1000.0 / panel_watt)))
    # RSIZ8 — LA MÊME borne que le balayage des tailles (falaise × parité,
    # plafond dur 2 000, fondateur 23/10) : le 120 est un SIGNAL, plus un
    # plafond. Sous 120 la borne est inchangée.
    max_champ = _borne_champ_echelle(devis, panneaux_parite)
    # Page client : la borne SANS toit, pour dire si c'est le toit qui arrête
    # un palier ; jamais sous le champ vendu.
    borne_sans_toit = (max(max_champ, panneaux_vendus)
                       if panneaux_vendus is not None else max_champ)
    # LA BORNE DE TOIT EST LA CONTENANCE, PAS LE DESSIN (fondateur, 26/08/2026).
    #
    # Elle valait ``plafond_toit_du_devis``, c'est-à-dire le nombre de panneaux
    # que le commercial a DESSINÉS. Or ``max_champ`` n'est pas un décor : c'est
    # le champ maximal que ``champ_minimal`` a le droit de tirer pour REMPLIR
    # une banque. Le caper au dessiné avait donc deux effets, tous deux faux sur
    # un devis calepiné — et c'est EXACTEMENT la conflation qui effondrait la
    # carte « Max » :
    #   1. un palier que le toit peut nourrir était rendu ``remplissage_ok =
    #      False``, grisé « ne se remplirait pas », alors que la géométrie le
    #      permet ;
    #   2. pire, l'échelle S'ARRÊTE à ce palier-là (``break``) — toutes les
    #      capacités au-dessus disparaissaient de l'écran.
    # Le commercial dessine ce dont le client a besoin, puis s'arrête : ce n'est
    # pas la limite du toit. La contenance, elle, est MESURÉE sur le polygone
    # réel. Sans calepinage exploitable, ``None`` ⇒ aucune borne de toit, le
    # comportement d'avant au panneau près.
    contenance_toit = contenance_toit_du_devis(devis)
    if contenance_toit:
        max_champ = min(max_champ, int(contenance_toit))
    max_champ = max(1, max_champ)
    if panneaux_vendus is not None:
        max_champ = max(max_champ, panneaux_vendus)  # jamais sous le vendu

    # ── L'ÉCHELLE DES CAPACITÉS, DÉRIVÉE DU CATALOGUE ────────────────────────
    kwc_max = max_champ * panel_watt / 1000.0
    vivier_journal = []
    sonde_batterie = composer(max_champ, kwc_max, None, vivier_journal)
    if sonde_batterie is None:
        return []
    cibles = paliers_stockage_candidats(
        list(getattr(sonde_batterie, 'capacites_batterie_vivier', ()) or ()),
        maximum=MAX_PALIERS_STOCKAGE)
    if not cibles:
        return []
    # QJR612 — LE PLANCHER RECHARGE VE NOCTURNE s'applique aussi à l'échelle
    # servie au client (``balayer_tailles`` l'applique déjà) : aucun palier
    # public sous la recharge nocturne du lead.
    cibles = _cibles_au_dessus_du_plancher_ve(cibles, entrees['equipements'])
    if not cibles:
        return []

    etude_kwargs = dict(kwargs_moteur_de_l_etude(entrees, devis),
                        conso_kwh_mensuelles=conso)  # RSIZ7 : + ombrage ; angle rangé (03/12/2026)

    sondes = {}

    def sonder(panneaux):
        """Ce que CE champ sait faire de CHAQUE cible de l'échelle — mémoïsé.

        Un seul parcours des douze jours types sert toutes les capacités
        (``balayer_stockage_horaire``), et les bornes de puissance sont lues
        composition par composition : 15 kWh (TROIS modules de 5 — une banque
        est toujours HOMOGÈNE, fondateur 26/08/2026) et 20 kWh (deux 10)
        n'ont ni le même prix ni la même puissance de décharge.
        """
        if panneaux in sondes:
            return sondes[panneaux]
        if len(sondes) >= MAX_SONDES_ECHELLE:
            return None
        kwc = panneaux * watt_champ / 1000.0
        vues, bornes, reels, batteries = {}, {}, {}, {}
        for cible in cibles:
            journal = []
            lignes = composer(panneaux, kwc, cible, journal)
            if lignes is None:
                continue
            vue = _lire_composition(lignes, taux_tva, sonde_devis.company)
            capacite = round(_num(vue.get('batterie_kwh')), 3)
            if capacite <= 0:
                continue
            reels[cible] = capacite
            vues[cible] = vue
            batteries[cible] = _couts_composition(lignes, taux_tva,
                                                  sonde_devis.company)
            puissances = puissances_batterie_des_lignes(  # AMOT128 : niveau du devis
                lignes, roles=getattr(lignes, 'roles', None), devis=devis)
            bornes[capacite] = {
                'decharge_kw': puissances['packs_decharge_kw'],
                'decharge_onduleur_kw': puissances['ond_decharge_kw'],
                'charge_kw': puissances['charge_kw'],
            }
        if not reels:
            sondes[panneaux] = None
            return None
        energie = balayer_stockage_horaire(
            kwc=kwc, capacites_kwh=sorted(set(reels.values())),
            puissances_par_capacite=bornes, **etude_kwargs)
        if energie is None:
            sondes[panneaux] = None
            return None
        par_capacite = {p['capacite_kwh']: p for p in energie['paliers']}
        par_cible = {}
        for cible, capacite in reels.items():
            palier = par_capacite.get(round(capacite, 2))
            if palier is None:
                continue
            par_cible[cible] = {'capacite_kwh': capacite,
                                'vue': vues[cible], 'palier': palier,
                                'couts': batteries[cible]}
        sondes[panneaux] = {'panneaux': panneaux, 'par_cible': par_cible}
        return sondes[panneaux]

    def remplit(panneaux, cible):
        """Ce champ charge-t-il CETTE banque tous les jours ? ``None`` = pas de
        réponse (palier non composable à cette taille)."""
        entree = ((sonder(panneaux) or {}).get('par_cible') or {}).get(cible)
        if entree is None:
            return None
        return bool(entree['palier']['se_remplit_tous_les_jours'])

    def champ_minimal(cible, depart):
        """Le PLUS PETIT champ qui remplit cette banque, ou ``None``.

        DICHOTOMIE — légitime parce que le surplus quotidien du mois le plus
        faible (LE plafond de remplissage) CROÎT avec la taille du champ : la
        production monte, l'autoconsommation directe est bornée par la
        consommation, donc ce qui reste pour charger ne peut que grandir. On
        vérifie d'abord le champ MAXIMAL : s'il ne remplit pas, aucun ne
        remplira, et c'est la réponse.
        """
        if remplit(max_champ, cible) is not True:
            return None
        bas, haut = max(1, int(depart)), max_champ
        while bas < haut:
            milieu = (bas + haut) // 2
            if remplit(milieu, cible) is True:
                haut = milieu
            else:
                bas = milieu + 1
        return haut

    # La capacité RÉELLEMENT vendue par ce devis (jamais l'optimum du moteur :
    # les lignes sont posées sur un champ arrondi et les deux divergent) et la
    # remise que ce devis applique — lues UNE fois, hors de la boucle.
    capacite_retenue = capacite_batterie_des_lignes(devis)
    facteur_remise = facteur_remise_du_devis(devis)

    def rendu(entree, panneaux, remplissage_ok, prix=None, extra=None):
        """Un palier de l'échelle, au format EXACT du contrat. ``prix`` : le
        prix ancré sur le devis de la page client (fondateur 04/12/2026), qui
        remplace le prix de la composition complète ; ``extra`` : les clés que
        la page client ajoute (:func:`_echelle_plancher_vendu`)."""
        vue, palier = entree['vue'], entree['palier']
        capacite = round(_num(entree['capacite_kwh']), 2)
        # MÊME base de prix que la carte du devis : la composition catalogue
        # est brute, le devis est remisé. Sans ce facteur, l'écart entre deux
        # pilules d'un devis remisé était faux (bases mélangées).
        # AMOT59 — LE prix de vente partagé (remise du devis + palier).
        if prix is not None:
            cout = prix
        elif _corrige:
            cout = prix_client_composition(vue.get('cout_ttc'), devis,
                                           facteur=facteur_remise) or 0.0
        else:
            # Règles d'origine (avant AMOT59) : coût × remise, sans palier.
            cout = float(quantize_mad(_num(vue.get('cout_ttc')) * facteur_remise))
        economie = round(_num(palier['economie_mad']), 2)
        cinq, dix = _compter_modules_batterie(vue.get('lignes'))
        # A1 (revue adversariale Fable, 26/08/2026) — GÉNÉRALISATION additive :
        # ``nb_modules``/``module_kwh`` couvrent N'IMPORTE QUEL calibre (le
        # Deye BOS-B-Pack16, 16 kWh) là où ``nb_batteries_5``/
        # ``nb_batteries_10`` restent CORRECTS mais MUETS hors 5/10 — les
        # anciennes clés ne bougent pas (rétrocompatibilité contrat PACT10).
        nb_modules, module_kwh = _compter_modules_batterie_generique(
            vue.get('lignes'))
        palier_rendu = {
            'capacite_kwh': capacite,
            'nb_batteries_5': cinq,
            'nb_batteries_10': dix,
            'nb_modules': nb_modules,
            'module_kwh': module_kwh,
            'nb_panneaux': int(panneaux),
            'puissance_kwc': round(panneaux * watt_champ / 1000.0, 3),
            'prix_ttc': cout,
            'economies_annuelles': economie,
            # AMOT29 — LE payback publié (cashflow 25 ans du document, avec
            # provision d'onduleur au prix remisé de SA ligne) ; ``None``
            # quand non chiffrable ou jamais remboursé — jamais le ratio
            # simple, qui ne sert plus qu'au tri interne.
            'payback_annees': (
                _payback_publie_palier(
                    cout, economie, vue.get('lignes'), facteur_remise,
                    devis=devis, taux_tva=taux_tva)
                if _corrige
                # Règles d'origine (avant AMOT29) : le ratio simple d'hier.
                else _arrondi(_payback(cout, economie))),
            'remplissage_ok': bool(remplissage_ok),
            'retenu': bool(capacite_retenue is not None
                           and abs(capacite - _num(capacite_retenue)) < 0.05),
        }
        if extra:
            palier_rendu.update(extra)
        return palier_rendu

    if panneaux_vendus is not None:
        import types
        return _echelle_plancher_vendu(types.SimpleNamespace(
            cibles=cibles,
            par_cible=lambda n: (sonder(n) or {}).get('par_cible') or {},
            remplit=remplit, champ_minimal=champ_minimal, rendu=rendu,
            panneaux_vendus=panneaux_vendus, watt_champ=watt_champ,
            max_champ=max_champ, borne_sans_toit=borne_sans_toit,
            contenance=(int(contenance_toit) if contenance_toit else None),
            capacite_retenue=capacite_retenue, facteur=facteur_remise,
            ttc_offert=ttc_offert,
            vendu=_equipement_vendu(devis, taux_tva)))

    echelle = []
    capacites_vues = set()
    depart = 1
    apres_retenu = 0
    for cible in cibles:
        panneaux = champ_minimal(cible, depart)
        if panneaux is None:
            # MÊME LE CHAMP MAXIMAL NE REMPLIT PAS. On montre ce palier-là avec
            # son champ et son prix — la limite se lit —, puis on s'arrête : les
            # capacités au-dessus ne se rempliront pas davantage.
            entree = ((sonder(max_champ) or {}).get('par_cible')
                      or {}).get(cible)
            if entree is not None:
                palier = rendu(entree, max_champ, False)
                if palier['capacite_kwh'] not in capacites_vues:
                    capacites_vues.add(palier['capacite_kwh'])
                    echelle.append(palier)
            break
        depart = panneaux
        entree = ((sonder(panneaux) or {}).get('par_cible') or {}).get(cible)
        if entree is None:
            break
        palier = rendu(entree, panneaux, True)
        if palier['capacite_kwh'] in capacites_vues:
            # Deux cibles nominales servies par la MÊME banque réelle : un seul
            # palier à l'écran, jamais deux lignes identiques.
            continue
        capacites_vues.add(palier['capacite_kwh'])
        echelle.append(palier)
        if palier['retenu']:
            apres_retenu = 0
        elif any(p['retenu'] for p in echelle):
            apres_retenu += 1
            if apres_retenu >= MAX_PALIERS_ECHELLE:
                break
        elif len(echelle) >= MAX_PALIERS_ECHELLE + 1:
            # Aucun palier retenu (le moteur n'a désigné aucun optimum avec) :
            # l'écran reste tout de même borné.
            break
    return echelle


def _toit_accueille(panneaux, contenance):
    """``True``/``False`` : ce champ tient-il dans la contenance MESURÉE du
    toit ? ``None`` sans contenance connue — jamais inventé."""
    if not contenance:
        return None
    return int(panneaux) <= int(contenance)


def _echelle_plancher_vendu(ctx):
    """Fondateur 04/12/2026 — l'échelle de la PAGE CLIENT, champ vendu en
    plancher. ``ctx`` porte les sondes de :func:`_echelle_paliers_batterie`
    (``par_cible(n)``, ``remplit``, ``champ_minimal``, ``rendu``) et les
    lectures du devis (``panneaux_vendus``, ``watt_champ``, ``max_champ``,
    ``borne_sans_toit``, ``contenance``, ``capacite_retenue``, ``facteur``,
    ``ttc_offert``, ``vendu`` = :func:`_equipement_vendu`).

    PANNEAUX. Banque ≤ banque vendue : le champ vendu, tel quel (le palier
    retenu reste exactement le devis). Banque plus grande :
    ``max(vendu, champ_minimal)`` — la règle « chaque batterie se remplit »,
    jamais sous le vendu. Si même le champ maximal ne remplit pas, le palier
    est montré au champ maximal, ``remplissage_ok`` faux, puis l'échelle
    s'arrête (comme l'échelle historique).

    CLÉS AJOUTÉES. ``panneaux_ajoutes`` (≥ 0) ; ``toit_accueille`` (le champ
    tient dans la contenance mesurée ; ``False`` aussi quand c'est le toit qui
    empêche de remplir la banque ; ``None`` sans calepinage mesuré) ;
    ``onduleur_conserve`` (la règle des 80 % du fondateur,
    ``dimensionnement.RATIO_ONDULEUR_MIN`` : kW onduleur vendu ≥ 80 % du kWc
    du palier ; ``None`` si la puissance vendue est illisible ; toujours vrai
    sans panneau ajouté) ; ``onduleur_propose`` (désignation de l'onduleur
    que la composition du palier retient, seulement quand il n'est pas
    conservé).

    PRIX. ``ttc_offert`` + facteur × écart CATALOGUE : batteries du palier −
    batteries de référence (palier retenu, sinon lignes vendues) ; avec des
    panneaux ajoutés, + l'écart de ce qui n'est ni batterie ni onduleur entre
    la composition du palier et celle de référence au champ vendu (panneaux,
    structure, pose et accessoires au panneau) ; onduleur non conservé, +
    onduleur de la composition − onduleur vendu. TTC illisible ⇒ prix de la
    composition (repli d'avant)."""
    from apps.ventes.dimensionnement import RATIO_ONDULEUR_MIN

    vendus = ctx.panneaux_vendus
    retenue = ctx.capacite_retenue
    au_vendu = ctx.par_cible(vendus)

    choisis = []  # (entree, panneaux, remplissage_ok, toit)
    capacites_vues = set()
    depart = vendus
    for cible in ctx.cibles:
        arret = False
        entree_vendu = au_vendu.get(cible)
        if (retenue is not None and entree_vendu is not None
                and _num(entree_vendu['capacite_kwh']) <= _num(retenue) + 0.05):
            panneaux = vendus
            remplit = ctx.remplit(panneaux, cible) is True
            toit = _toit_accueille(panneaux, ctx.contenance)
        else:
            besoin = ctx.champ_minimal(cible, depart)
            if besoin is None:
                arret = True
                panneaux = ctx.max_champ
                remplit = False
                toit = _toit_accueille(panneaux, ctx.contenance)
                if (ctx.contenance and ctx.borne_sans_toit > ctx.max_champ
                        and ctx.remplit(ctx.borne_sans_toit, cible) is True):
                    toit = False  # le toit, et lui seul, empêche de remplir
            else:
                panneaux = max(vendus, int(besoin))
                depart = panneaux
                remplit = ctx.remplit(panneaux, cible) is True
                toit = _toit_accueille(panneaux, ctx.contenance)
        entree = ctx.par_cible(panneaux).get(cible)
        if entree is None:
            if arret:
                break
            continue
        capacite = round(_num(entree['capacite_kwh']), 2)
        if capacite not in capacites_vues:
            capacites_vues.add(capacite)
            choisis.append((entree, panneaux, remplit, toit))
        if arret:
            break
    if not choisis:
        return []

    def est_retenu(entree):
        return bool(retenue is not None and abs(
            round(_num(entree['capacite_kwh']), 2) - _num(retenue)) < 0.05)

    vendu = ctx.vendu or {}
    retenus = [e for e, n, _r, _t in choisis if est_retenu(e) and n == vendus]
    reference = retenus[0] if retenus else next(iter(au_vendu.values()), None)
    batterie_ref = (retenus[0]['couts']['batterie'] if retenus
                    else _num(vendu.get('batterie_ttc')))
    reste_ref = (None if reference is None else
                 reference['couts']['total'] - reference['couts']['batterie']
                 - reference['couts']['onduleur'])
    kw_vendu = vendu.get('kw')

    echelle = []
    apres_retenu = 0
    for entree, panneaux, remplit, toit in choisis:
        couts = entree['couts']
        ajoutes = max(0, int(panneaux) - int(vendus))
        if ajoutes == 0:
            conserve = True
        elif kw_vendu is None:
            conserve = None
        else:
            kwc = panneaux * ctx.watt_champ / 1000.0
            conserve = kw_vendu >= RATIO_ONDULEUR_MIN * kwc - 1e-9
        ecart = couts['batterie'] - batterie_ref
        prix_ok = True
        if ajoutes > 0:
            if reste_ref is None:
                prix_ok = False
            else:
                ecart += (couts['total'] - couts['batterie']
                          - couts['onduleur']) - reste_ref
        if conserve is False:
            ecart += couts['onduleur'] - _num(vendu.get('onduleur_ttc'))
        propose = None
        if conserve is False:
            vue = entree.get('vue') or {}
            quantite = int(_num(vue.get('onduleur_quantite')))
            propose = vue.get('onduleur')
            if propose and quantite > 1:
                propose = '%d × %s' % (quantite, propose)
        palier = ctx.rendu(
            entree, panneaux, remplit,
            prix=(_prix_ancre_sur_le_devis(ctx.ttc_offert, ctx.facteur, ecart)
                  if prix_ok else None),
            extra={'panneaux_ajoutes': ajoutes, 'toit_accueille': toit,
                   'onduleur_conserve': conserve,
                   'onduleur_propose': propose})
        echelle.append(palier)
        if palier['retenu']:
            apres_retenu = 0
        elif any(p['retenu'] for p in echelle):
            apres_retenu += 1
            if apres_retenu >= MAX_PALIERS_ECHELLE:
                break
        elif len(echelle) >= MAX_PALIERS_ECHELLE + 1:
            break
    return echelle


def est_onduleur_provisionne(role, devis=None):
    """AMOT120 — rôle d'onduleur dont la provision de remplacement compte : au niveau 12
    (``REGLES_ECARTS_0411`` ; devis absent ⇒ courantes) les trois rôles ``est_onduleur_devis`` (hors réseau
    compris, comme le PDF), sinon le tuple d'hier réseau/hybride."""
    from apps.ventes.domain.regles_calcul import REGLES_ECARTS_0411, regles_au_moins
    from core.product_roles import est_onduleur_devis
    if regles_au_moins(devis, REGLES_ECARTS_0411):
        return est_onduleur_devis(role)
    return role in ('onduleur_reseau', 'onduleur_hybride')


def _payback_publie_palier(cout, economie, lignes, facteur_remise,
                           devis=None, taux_tva=None):
    """AMOT29 — payback PUBLIÉ d'un palier de l'échelle batterie :
    ``pricing.payback_publiable`` sur son prix (déjà remisé) et son économie,
    stockage présent, provision d'onduleur = Σ lignes onduleur de la
    composition (P.U. HT × qté × 1,20 × remise du devis), ``None`` sans ligne
    onduleur. AMOT102 — niveau 7 (``REGLES_ECARTS_3110``) : la définition de
    ``roi_a`` (part stockée 0 — économie horaire déjà nette —, rendement du
    devis, TVA de la ligne ``_facteur_ttc_ligne`` comme
    ``offres_tailles._cout_onduleur_ttc``)."""
    from apps.ventes.dimensionnement import _facteur_ttc_ligne
    from apps.ventes.domain.regles_calcul import REGLES_ECARTS_3110, regles_au_moins
    from apps.ventes.quote_engine.pricing import payback_publiable
    roi_a = devis is not None and regles_au_moins(devis, REGLES_ECARTS_3110)
    onduleur = 0.0
    for ligne in (lignes or []):
        if est_onduleur_provisionne((ligne or {}).get('role'), devis):
            onduleur += (_num(ligne.get('quantite')) * _num(ligne.get('prix_unitaire_ht')) * (
                _facteur_ttc_ligne(None, ligne.get('designation') or '', taux_tva,
                                   getattr(devis, 'company', None)) if roi_a else 1.2))
    onduleur *= float(facteur_remise or 1.0)
    definition = {}
    if roi_a:
        from apps.ventes.horaire.batterie_lignes import rendement_batterie_du_devis
        definition = {'part_batterie': 0.0, 'battery_roundtrip': rendement_batterie_du_devis(devis).get('rendement')}
    try:
        return payback_publiable(
            cout, economie, stockage=True,
            cout_onduleur_ttc=(round(onduleur, 2) if onduleur > 0
                               else None), **definition)['payback_years']
    except Exception:  # noqa: BLE001 — un payback indisponible s'omet (D-ENF22-BLE001)
        logger.warning("dimensionnement_devis._payback_publie_palier : erreur ignorée (mode dégradé)", exc_info=True)
        return None


def _payback_servi(data, variante, *, repli):
    """ERR-RHOR8-TAILLES-JAMAIS-RENTABILISE — le payback SERVI d'une option
    (``roi_s``/``roi_a`` de ``build_quote_data``) pour la carte Recommandé de
    ``offres_tailles``, ou ``None``.

    « Jamais remboursé » (``roi_*_jamais``, sentinelle 25,0 de
    ``pricing.compute_cashflow_payback``) ⇒ ``None`` : la clé est OMISE, comme
    sur les cartes Éco/Max (AMOT29) et le bandeau des périodes (RHOR5) —
    jamais « Rentabilisé en 25 ans ». ``repli()`` n'est appelé QUE si aucun
    payback strictement positif n'a été servi (jamais en concurrence).
    """
    cle = 'roi_s' if variante == 'sans' else 'roi_a'
    data = data or {}
    if data.get(cle + '_jamais'):
        return None
    try:
        servi = float(data.get(cle))
    except (TypeError, ValueError):
        servi = 0.0
    return servi if servi > 0 else repli()


# ── LES OUTILS PURS DU BALAYAGE ─────────────────────────────────────────────
# EN BAS À DESSEIN (voir la docstring du module) : cet import et le bloc de
# ré-exports de ``dimensionnement.py`` ferment un cycle que seule cette
# position rend sûre dans les deux ordres de chargement. Ne pas le remonter.
from apps.ventes.dimensionnement import (  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
    FACTEUR_MAX_FALAISE,
    MAX_PALIERS_STOCKAGE,
    MAX_PANNEAUX_BALAYAGE,
    _arrondi,
    _lire_composition,
    _num,
    _payback,
    capacite_utile_batterie,
    paliers_stockage_candidats,
)
from apps.ventes.balayage_adaptatif import SEUIL_PANNEAUX_RESIDENTIEL  # noqa: E402 — fin de module (D-ENF22)
