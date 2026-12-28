"""Sélecteurs LECTURE SEULE du calepinage et de la conception 3D du devis
(contexte de conception, calepinage et schéma unifilaire du devis, péremption
du layout, comparaison calepinage/devis) — sortis de
``apps/ventes/selectors.py`` par SPL144 (déplacement pur, corps inchangés ;
propriétaire : calepinage).

Les autres apps continuent de lire ces fonctions par la FAÇADE
``apps.ventes.selectors`` (ré-export en fin de fichier) ; ce module est PLAT :
aucun import de ``.selectors`` en tête (cycle).
"""


import logging


def bilan_batterie_du_calepinage(devis_id, company):
    """ACAL2148 (D-ACAL-311) — le bilan batterie ENTIER du calepinage qui porte le devis
    (``calepinage.services.batterie_devis``), en lecture seule : la porte unique du
    devis vers le calcul de batterie du calepinage (plafond des imports croisés)."""
    from apps.calepinage.services.batterie_devis import bilan_batterie_servi
    return bilan_batterie_servi(devis_id, company)


def bilan_sans_batterie_du_calepinage(devis_id, company):
    """D-ACAL-324 — le bilan heure par heure du calepinage SANS batterie qui porte le devis
    (``calepinage.services.batterie_devis``), en lecture seule ; ``None`` sinon."""
    from apps.calepinage.services.batterie_devis import bilan_sans_batterie_servi
    return bilan_sans_batterie_servi(devis_id, company)


def bilan_sans_batterie_de_la_pose(calepinage_id, company):
    """D-ACAL-324 — le même bilan lu par la conception du lead (aucun devis encore), sur le
    calepinage de la société ; ``None`` sinon. Lecture seule."""
    from apps.calepinage.services.batterie_devis import bilan_sans_batterie_de_la_pose as lire
    return lire(calepinage_de_societe(calepinage_id, company) if calepinage_id else None)


def lecture_sans_relance():
    """D-ACAL-324 — le bloc ``with`` d'un contrôle en LECTURE SEULE : le calepinage est lu tel
    que rangé, sans aucune relance mise en file (``devis_retenu.lecture_de_liste``)."""
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    return lecture_de_liste()


def refus_batterie_du_devis(devis_id, company):
    """C1 (lot 69, D-ACAL-311) — pour le contrôle avant envoi du calepinage, à côté de
    « un seul chiffre » : ``{cause, geste}`` quand le BROUILLON n'a pas pu lire la batterie
    du calepinage (ligne à régler, non bloquante), ``None`` sinon ou devis d'une autre
    société. D-ACAL-324 : ou, sans batterie, le bilan de la simulation (``sans_batterie``).
    Lecture seule de l'étude rangée, rien n'est recalculé."""
    from .horaire.batterie_servie import refus_a_regler
    from .horaire.bilan_sans_batterie import refus_sans_a_regler
    from .models import Devis

    if company is None or not devis_id:
        return None
    devis = Devis.objects.filter(company=company, pk=devis_id).first()
    if devis is None:
        return None
    sans = refus_sans_a_regler(devis)
    return refus_a_regler(devis) or (dict(sans, sans_batterie=True) if sans else None)


def conception_pour_lead(lead, company):
    """PV78 — la conception 3D la plus RÉCENTE d'un lead, en lecture seule.

    Rend TOUJOURS le même dict ``{kwc, image_url}`` — jamais une clé absente,
    jamais un ``None`` global : une fiche lead sans conception affiche deux
    valeurs vides, elle ne plante pas sur ``undefined``.

    * ``kwc`` — ACAL2021 : la puissance crête de la CONCEPTION courante du lead
      (moteur unique, ``conception_courante``), ``None`` sans conception — plus
      celle du dernier devis ni du calepinage ;
    * ``image_url`` — ACAL314 : chemin RELATIF du rendu 3D servi par Django
      (``/api/django/ventes/devis/<id>/roof-image/fichier/``, même origine,
      cookie httpOnly) — jamais une URL pré-signée portant l'hôte interne du
      magasin, jamais une URL de bucket publique.

    Company-scopée : seul un devis de ``company`` est regardé (un lead d'une
    autre société ne fait rien fuiter). Point d'entrée cross-app pour
    ``apps.crm`` — jamais un import des modèles ventes de son côté.
    """
    vide = {'kwc': None, 'image_url': None, 'calepinage': None, 'devis': None}
    lead_id = getattr(lead, 'pk', None) or getattr(lead, 'id', None)
    if not lead_id or company is None:
        return vide
    from .models import Devis
    tous = Devis.objects.filter(lead_id=lead_id, company=company)
    devis = (tous.filter(roof_layout__isnull=False)
             .order_by('-date_creation', '-id').first())

    # ACAL2021 — la pastille lit la CONCEPTION courante (moteur unique) : plus le
    # kWc du dernier devis ni du calepinage. R2-10 — le LIEN vers le calepinage
    # et le devis le plus récent restent servis (devis ou non).
    dernier = tous.order_by('-date_creation', '-id').first()
    ouvert = _calepinage_ouvert_mesure(company, lead_id, avec_kwc=False)
    calepinage = ouvert['calepinage'] if ouvert else None
    kwc, estime = _kwc_de_la_conception(company, lead_id)

    image_url = None
    if devis is not None and (devis.roof_image or '').strip():
        from .domain.stockage_toiture import url_fichier_toiture_devis
        image_url = url_fichier_toiture_devis(devis.pk)
    # Clé ADDITIVE : le devis le plus récent du lead (statut : « vendus » ne se
    # dit que d'un devis accepté).
    servie = {'kwc': kwc, 'image_url': image_url, 'calepinage': calepinage,
              'devis': _devis_servi(dernier)}
    if estime:  # Y-3 — clé ADDITIVE : aucun panneau posé, ce kWc est un besoin estimé
        servie['estime'] = True
    return servie


def _devis_servi(devis):
    """``{id, reference, statut}`` du devis le plus récent, ou ``None``.

    Il porte TOUJOURS ``kwc`` : SA puissance (``puissance_kwc_du_devis``, la
    règle unique du kWc d'un devis, lue sur ses lignes ; ``None`` illisible).
    La pastille ne dit « vendus » que si ce kWc est celui de la conception
    qu'elle affiche (ACAL2021) ; et « devisés » ne se dit qu'avec CE kWc, jamais
    celui de la conception (lot 51 : 11 panneaux conçus, 4 au devis).
    """
    if devis is None:
        return None
    servi = {'id': devis.pk, 'reference': devis.reference,
             'statut': devis.statut}
    from .domain.scenario import puissance_kwc_du_devis
    try:
        brut = puissance_kwc_du_devis(devis)
        servi['kwc'] = float(brut) if brut not in (None, '') else None
    except Exception as exc:  # noqa: BLE001 — une pastille ne casse jamais la fiche (D-ENF22-BLE001)
        logger.warning('ACAL2021 : kWc du devis %s illisible : %s', devis.pk, exc)
        servi['kwc'] = None
    return servi


logger = logging.getLogger(__name__)


def _kwc_de_la_conception(company, lead_id):
    """ACAL2021 — le kWc de l'option retenue de la conception COURANTE du lead
    (``kwc_de_la_conception_courante`` : une requête), ``None`` sans conception, en
    refus ou sans valeur : jamais un kWc supposé. Rend ``(kwc, estime)`` :
    ``estime`` quand aucune pose ne donne la taille (besoin estimé, Y-3)."""
    from .selectors_conception import _kwc_et_source_courants
    brut, source = _kwc_et_source_courants(company, lead_id)
    try:
        kwc = float(brut) if brut not in (None, '') else None
    except (TypeError, ValueError):
        kwc = None
    return kwc, kwc is not None and source not in ('pose', 'impose')


def _calepinage_ouvert_mesure(company, lead_id, avec_kwc=True):
    """ACAL273 / R2-10 — ``{'kwc', 'calepinage': {id, statut, reference}}`` du
    calepinage OUVERT du lead, lu par ``apps.calepinage.selectors`` (import
    fonction-local, jamais les modèles) ; ``kwc`` (``mesures_du_calepinage``)
    n'est lu que si ``avec_kwc`` (sinon ``None``) ; ``None`` sans calepinage
    ouvert."""
    try:
        from apps.calepinage.selectors import (
            calepinage_ouvert_du_lead, mesures_du_calepinage,
            reference_calepinage,
        )
        calepinage = calepinage_ouvert_du_lead(company, lead_id)
        if calepinage is None:
            return None
        mesure = mesures_du_calepinage(calepinage) if avec_kwc else {}
        kwc = (mesure or {}).get('kwc')
        return {'kwc': float(kwc) if kwc else None,
                'calepinage': {'id': calepinage.pk, 'statut': calepinage.statut,
                               'reference': reference_calepinage(calepinage)}}
    except Exception as exc:  # noqa: BLE001 — une pastille ne casse jamais la fiche (D-ENF22-BLE001)
        logger.warning('ACAL273 : calepinage du lead %s indisponible : %s', lead_id, exc)
        return None


def pose_du_lead(company, lead_id):
    """Relecture E3 M2 — ``(calepinage_id, empreinte_pose)`` du calepinage
    OUVERT du lead (``calepinage_ouvert_du_lead``) quand une pose y est
    enregistrée (``layout_hash`` : l'empreinte que ``pose_enregistree``
    transporte), sinon ``(None, '')``. Lecture seule."""
    from apps.calepinage.selectors import calepinage_ouvert_du_lead
    calepinage = calepinage_ouvert_du_lead(company, lead_id)
    if calepinage is None or not (calepinage.layout_hash or '').strip():
        return None, ''
    return calepinage.pk, calepinage.layout_hash


def calepinage_de_societe(calepinage_id, company):
    """ADEV136 — UN calepinage borné SOCIÉTÉ (appelants système), ou ``None`` ;
    passe par ``apps.calepinage.selectors.calepinage_detail``."""
    from apps.calepinage.selectors import calepinage_detail
    return calepinage_detail(calepinage_id, company)


def calepinage_visible_pour(user, company, calepinage_id):
    """ADEV137 — le calepinage que ``user`` VOIT dans ``company``, ou ``None``
    (``apps.calepinage.selectors.calepinages_visibles``, le prédicat d'accès)."""
    from apps.calepinage.selectors import calepinages_visibles
    if company is None:
        return None
    return calepinages_visibles(user).filter(pk=calepinage_id, company=company).first()


def productions_du_rendu(devis, affiche, data):
    """L93F-16 — ``{'sans': kWh, 'avec': kWh}`` (deux options) ou ``{'unique': kWh}`` : la production annuelle que le
    PDF de ce devis imprime, lue sur ``data`` (``build_quote_data``), jamais recalculée. ``None`` sans rendu, en
    pompage, ou quand rien n'est chiffré."""
    if not data or getattr(devis, 'mode_installation', None) == 'agricole':
        return None
    cles = {'sans': 'prod_kwh_sans', 'avec': 'prod_kwh_avec'} if affiche.get('nb_options') == 2 else {
        'unique': 'prod_kwh'}
    lues = {option: data.get(cle) for option, cle in cles.items()}
    return {option: round(float(kwh)) for option, kwh in lues.items()} if all(lues.values()) else None


def calepinage_du_devis(devis, company=None, *, productions=None):
    """CAL28 — le calepinage qui PILOTE ce devis, ou ``None``.

    Le lien inverse n'existait pas : la fiche devis ne savait pas qu'un calepinage la pilote, alors que c'est lui
    qui porte les versions, les variantes et la planche. Cette fonction est le pont — MINCE, en lecture seule, et
    passant par ``apps.calepinage.selectors`` (import FONCTION-LOCAL pour éviter le cycle au chargement) :
    ``ventes`` n'importe JAMAIS ``apps.calepinage.models``.

    ``a_jour`` est une COMPARAISON DES DEUX EMPREINTES, jamais un recalcul de
    géométrie : le devis et son calepinage portent la même empreinte tant que
    la conception n'a pas divergé ; rejeu 16 : puis le câblage (:func:`devis_a_jour`, LA règle de
    tous les lecteurs de ``a_jour``). Empreinte manquante d'un côté ⇒ ``None``
    (inconnu), jamais ``False`` — on ne déclare pas « périmé » ce qu'on n'a pas
    mesuré.
    """
    from apps.calepinage.selectors import calepinage_du_devis as _lire
    from apps.calepinage.selectors import reference_calepinage
    from .domain.choix_article import articles_en_ecart, ecart_avec_onduleur
    from .horaire.batterie_servie import origine_de_l_option_avec

    if devis is None:
        return None
    company = company or getattr(devis, 'company', None)
    calepinage = _lire(getattr(devis, 'pk', None), company)
    if calepinage is None:
        return None
    pose = _conception_a_jour(devis, calepinage)
    pose = _pose_comparee_au_devis(devis, calepinage) if pose is None else pose  # rejeu 24 : ancien devis
    a_jour = pose if pose is not True else _chiffres_a_jour(devis, calepinage)
    return {
        'id': calepinage.pk,
        'titre': calepinage.titre or '',
        # R2-12 — la référence dérivée, pour nommer un calepinage sans titre.
        'reference': reference_calepinage(calepinage),
        'layout_hash': (calepinage.layout_hash or '') or None,
        'a_jour': a_jour,
        # Lot 53 — POURQUOI le devis n'est plus à jour, en mots (``None`` sinon) : le bandeau de l'édition.
        'ecart': ecart_avec_onduleur(devis, calepinage, pose, a_jour, _ecart_en_mots(devis, calepinage, pose, a_jour)),
        # Rejeu 23 — devis sorti du brouillon : la pose de l'atelier diffère et pourquoi elle n'a pas été reprise.
        'non_reprise': _non_reprise(devis, calepinage) if a_jour is False and devis.statut != 'brouillon' else None,
        'articles': articles_en_ecart(devis, calepinage) if a_jour is False else [],  # P98-03 : devis / calepinage
        'origine_batterie': origine_de_l_option_avec(devis),  # ACAL2148 : le devis garde son calcul et le dit
        'productions': productions,  # L93F-16 : la production du PDF, où l'écran Résultats envoie la lire
    }


def conception_rapide_du_devis(devis):
    """ACAL1196 — ``True`` si la conception du devis est « rapide » (non
    vérifiée). Porte de ``public_views`` vers ``calepinage.selectors``."""
    from apps.calepinage.selectors import calepinage_du_devis as _lire

    calepinage = _lire(getattr(devis, 'pk', None),
                       getattr(devis, 'company', None))
    return getattr(calepinage, 'etat_conception', '') == 'rapide'


def _conception_a_jour(devis, calepinage):
    """ACAL46 — LE prédicat « la conception du devis est celle de son
    calepinage » : comparaison des DEUX empreintes imprimées (ACAL40), jamais
    un recalcul de géométrie. ``True``/``False``, ou ``None`` (inconnu) dès
    qu'une empreinte manque — on ne déclare pas « périmé » ce qu'on n'a pas
    mesuré. Partagé par :func:`calepinage_du_devis` (badge ``a_jour``) et
    :func:`peremption_layout_devis` (``conception_divergente``)."""
    if devis is None or calepinage is None:
        return None
    empreinte_devis = getattr(devis, 'layout_hash', '') or ''
    empreinte_cal = getattr(calepinage, 'layout_hash', '') or ''
    if not (empreinte_devis and empreinte_cal):
        return None
    selection = selection_lue_du_devis(devis, calepinage)
    if selection is not None:
        # ACAL968 — un devis qui ne chiffre qu'une PARTIE des surfaces porte
        # l'empreinte de SA copie : comparée à la même copie du document courant.
        from apps.calepinage.selectors import empreinte_de_la_selection

        empreinte_cal = empreinte_de_la_selection(calepinage, selection)
    return empreinte_devis == empreinte_cal


def _pose_comparee_au_devis(devis, calepinage):
    """Rejeu 24 — une empreinte manque (devis d'avant les empreintes) : la pose du calepinage comparée au devis par
    ses panneaux (lignes vendues) ET sa puissance (même tolérance que le câblage). ``None`` quand la comparaison est
    impossible : un côté muet, ou un devis qui ne chiffre qu'une partie des surfaces. Lecture seule."""
    from apps.ventes.coherence.registre import TOLERANCES
    from apps.ventes.domain.comparaison_pose import nombre_de_panneaux
    from apps.ventes.domain.geometrie import lire_layout
    from apps.ventes.domain.scenario import puissance_kwc_du_devis

    document = getattr(calepinage, 'roof_layout', None)
    if not (isinstance(document, dict) and document) or surfaces_chiffrees_du_devis(devis) is not None:
        return None
    try:
        lue, vendus, kwc = lire_layout(document), nombre_de_panneaux(devis), puissance_kwc_du_devis(devis)
    except Exception:  # noqa: BLE001 — une page de devis ne tombe jamais sur une lecture illisible
        logger.warning('rejeu 24 : pose ou devis %s illisible, a_jour inconnu', getattr(devis, 'pk', None),
                       exc_info=True)
        return None
    if not (lue.compte and vendus > 0):
        return None
    if lue.compte != vendus:
        return False
    if not (lue.kwc and kwc):
        return None
    return abs(float(lue.kwc) - float(kwc)) / float(kwc) <= TOLERANCES['kwc_calepinage_ratio']


def devis_a_jour(devis, calepinage):
    """Rejeu 16 — LE ``a_jour`` servi (badge de la fiche, ``devis_lie`` du contexte de conception
    et du résultat) : :func:`_conception_a_jour` (la pose), PUIS le câblage. L'empreinte imprimée
    ignore le câblage ; or un module décâblé sort de la simulation (``hors_chaine``) et la
    production de la conception baisse. Un devis dont la base rangée vient de la POSE a été
    chiffré quand les modules posés étaient raccordés (sinon la base n'aurait pas pu se ranger,
    même tolérance) : si la simulation rangée en exclut maintenant au-delà de cette tolérance, le
    câblage a changé APRÈS le devis ⇒ ``False``. Base absente ou d'une autre source : l'ordre
    n'est pas prouvé, le verdict de la pose reste. Lecture seule : rien n'est écrit."""
    verdict = _conception_a_jour(devis, calepinage)
    return verdict if verdict is not True else _chiffres_a_jour(devis, calepinage)


def _chiffres_a_jour(devis, calepinage):
    """P94-01 — la pose étant à jour, le câblage (rejeu 16) puis les chiffres d'un brouillon
    (``domain.concordance_calepinage``) concordent-ils ?"""
    from .domain.concordance_calepinage import ecart_de_chiffres

    return _cablage_a_jour(devis, calepinage) and ecart_de_chiffres(devis, calepinage) is None


#: Lot 53 — les phrases du bandeau de l'édition d'un devis qui ne porte plus sa conception.
NON_REPRISE = "La pose de l'atelier diffère de ce devis et n'a pas été reprise. Le devis garde ses chiffres."
NON_REPRISE_REFUSEE = ("La pose de l'atelier diffère de ce devis et n'a pas été reprise : %s. "
                       "Le devis garde ses chiffres.")


def _non_reprise(devis, calepinage):
    from apps.ventes.conception.porte_calepinage import bloquants_electriques_en_mots

    raisons = bloquants_electriques_en_mots(calepinage)
    return NON_REPRISE_REFUSEE % ' ; '.join(r[:1].lower() + r[1:] for r in raisons) if raisons else NON_REPRISE


ECART_PANNEAUX = "La conception a changé : le calepinage pose %d panneaux, ce devis en chiffre %d."
ECART_POSE = "La conception a changé : la pose du calepinage n'est plus celle que ce devis chiffre."
ECART_PRODUCTION = ("La conception a changé : des panneaux posés ont été raccordés ou débranchés, "
                    "la production de ce devis n'est plus celle de la conception.")


def _ecart_en_mots(devis, calepinage, pose, a_jour):
    """Lot 53 — POURQUOI ``a_jour`` est faux : la pose (le nombre de panneaux, quand les deux documents le disent),
    sinon le câblage (:func:`_cablage_a_jour`), sinon la production (P94-01). À jour : un brouillon qui chiffre
    une partie des panneaux le dit. Lecture seule, aucun nombre inventé."""
    from .domain.concordance_calepinage import ecart_agricole, ecart_de_chiffres, ecart_de_selection
    if a_jour is not False:
        return ecart_de_selection(devis, calepinage) if a_jour else None
    if dit := ecart_agricole(devis, calepinage):
        return dit
    if pose is not False:
        # Le câblage d'abord (sa phrase dit la cause), puis P94-01 : la production.
        if not _cablage_a_jour(devis, calepinage):
            return ECART_PRODUCTION
        return ecart_de_chiffres(devis, calepinage)
    from apps.ventes.quote_engine.builder import _compte_du_layout
    du_devis = _compte_du_layout(getattr(devis, 'roof_layout', None))
    du_calepinage = _compte_du_layout(getattr(calepinage, 'roof_layout', None))
    if (du_devis and du_calepinage and du_devis != du_calepinage
            and surfaces_chiffrees_du_devis(devis) is None):
        return ECART_PANNEAUX % (du_calepinage, du_devis)
    return ECART_POSE


def _cablage_a_jour(devis, calepinage):
    """Rejeu 16 / D-ACAL-275 — la partie « câblage » de :func:`devis_a_jour`, la pose étant à jour."""
    verdict = True
    from apps.ventes.coherence.registre import TOLERANCES
    from apps.ventes.horaire.productible_pose import SOURCE_POSE, _base_rangee
    from apps.ventes.quote_engine.builder import _compte_du_layout

    base = _base_rangee(devis)[0]
    resultat = getattr(calepinage, 'resultat', None)
    production = resultat.get('production') if isinstance(resultat, dict) else None
    hors = production.get('hors_chaine') if isinstance(production, dict) else None
    retires = hors.get('modules') if isinstance(hors, dict) else None
    poses = _compte_du_layout(getattr(calepinage, 'roof_layout', None))
    if not (base and base.get('source') == SOURCE_POSE and isinstance(retires, int) and poses):
        return verdict
    # D-ACAL-275 — depuis ACAL2023, la pose rangée AVEC des modules hors chaîne (productible = P50 sur
    # le kWc posé) : le brouillon resynchronisé sur elle est à jour, celui rangé tous raccordés (17 533
    # pour 16 364) ne l'est pas. Le productible de la base comparé à celui de la pose actuelle, même
    # tolérance ; illisible : la règle du compte d'avant (sinon « à rejouer » à jamais après resync).
    from apps.calepinage.selectors_devis import production_comptee_du_calepinage
    courant = production_comptee_du_calepinage(calepinage)['kwh_kwc_annuel'] if retires else None
    rangee = base.get('kwh_kwc_annuel')
    if courant and isinstance(rangee, (int, float)) and not isinstance(rangee, bool):
        return abs(rangee - courant) / courant <= TOLERANCES['kwc_calepinage_ratio']
    return retires / poses <= TOLERANCES['kwc_calepinage_ratio']


def surfaces_chiffrees_du_devis(devis):
    """ACAL968 (D-ACAL-37) — les clés des surfaces que CE devis chiffre
    (``roof_layout.choixConception.surfacesChiffrees``), ou ``None`` : le devis
    chiffre tout le document. Lecture seule."""
    document = getattr(devis, 'roof_layout', None)
    choix = document.get('choixConception') if isinstance(document, dict) else None
    selection = choix.get('surfacesChiffrees') if isinstance(choix, dict) else None
    return selection if isinstance(selection, list) else None


def selection_lue_du_devis(devis, calepinage):
    """ACAL1249 — la sélection du devis LUE contre le document de
    ``calepinage`` : un pan existant (Critique D1, jamais vendu) coché avant
    X4 en est retiré ; la sélection rangée n'est pas réécrite."""
    from .domain.geometrie import pans_du_document
    if (selection := surfaces_chiffrees_du_devis(devis)) is None:
        return None
    existants = {p['cle'] for p in pans_du_document(getattr(calepinage, 'roof_layout', None) or {})
                 if p.get('existant')}
    return [cle for cle in selection if cle not in existants]


def figure_stockee_imprimee(devis):
    """ACAL1274 — la production lue SANS rendu (``selectors.
    production_attendue_pour_devis``) est-elle celle que le PDF imprime ? Non
    en C&I ni en agricole (moteur C&I, aucun kWh), ni quand le calepinage l'a
    posée aux règles corrigées (AMOT15 : le moteur du devis la recalcule)."""
    from .domain.etude_schema import PRODUCTION_CALEPINAGE
    from .domain.regles_calcul import calcul_corrige
    if (getattr(devis, 'mode_installation', None) or 'residentiel') != 'residentiel':
        return False
    source = (getattr(devis, 'etude_params', None) or {}).get('production_source')
    return not (source == PRODUCTION_CALEPINAGE and calcul_corrige(devis))


def kwc_lu_du_layout(layout):
    """Critique 22/11 — le kWc du document tel que LA composition le lit
    (``geometrie.lire_layout``), pour la garde ACAL914 du calepinage."""
    from .domain.geometrie import lire_layout

    return lire_layout(layout).kwc


def schema_unifilaire_svg(*, devis=None, entree=None, resultat=None,
                          cartouche=None, standard=False):
    """CAL195 — LE producteur de schéma unifilaire, par SA porte cross-app.

    Le schéma existe depuis PV46, mais il était enfermé : il part d'un DEVIS,
    et le seul chemin vers lui traverse le moteur vendorisé
    (``quote_engine.builder._sld_svg``). Or ce moteur REND — il ne s'importe
    pas (règle #4), et aucune autre app n'a le droit d'atteindre un de ses
    modules internes. Un calepinage sans devis n'avait donc aucun schéma, alors
    que le dessin lui-même est produit par un module PUR
    (``core.electrique.schema``) qui ne connaît ni devis, ni prix, ni statut.

    Cette fonction est la porte, et elle ne DESSINE rien :

    * ``devis=`` — délégation stricte à ``electrical_service.
      rendre_schema_du_devis``, l'appel que ``_sld_svg`` fait déjà. Le SVG
      d'un devis reste donc BYTE-IDENTIQUE : aucun paramètre n'est ajouté,
      aucun repli n'est introduit, et les trois portails (étude présente,
      fiches complètes, conception conforme) restent les siens.
    * ``entree=``/``resultat=`` — un appelant qui porte DÉJÀ les objets du
      moteur électrique (``core.electrique.types``) : c'est le cas d'
      ``apps.calepinage``, dont la ``Conception`` (CAL124) est bâtie sur ces
      mêmes types, chaînes par MPPT (CAL125), câbles dimensionnés (CAL131) et
      check-list d'organes (CAL132) comprises. Le dessin est alors celui du
      MÊME moteur, jamais une seconde planche.

    ``None`` dès qu'il manque de quoi dessiner — même discipline que
    PVFCH-ANNEXE : une fiche incomplète n'obtient PAS un schéma approximatif,
    elle n'en obtient aucun.
    """
    if devis is not None:
        from .electrical_service import rendre_schema_du_devis
        return rendre_schema_du_devis(devis, standard=standard)
    if entree is None or resultat is None:
        return None
    from core.electrique.schema import rendre_schema
    return rendre_schema(entree, resultat, cartouche=cartouche or {},
                         standard=standard)


def lignes_produits_calepinage(devis):
    """CAL243 — les lignes PRODUIT « retenues » d'un devis, pour l'équipement
    d'un calepinage lié.

    Point d'entrée cross-app LECTURE SEULE (``apps.calepinage`` n'importe
    JAMAIS ``apps.ventes.models``) : un objet léger par ligne
    (``produit``, ``designation``, ``quantite``), jamais le modèle
    ``LigneDevis`` lui-même. Ne rend que les lignes de type ``'produit'``
    dont le produit est renseigné, et EXCLUT la variante ``'avec'`` (option
    « avec batterie ») : la disposition retient l'équipement de l'option PAR
    DÉFAUT (commune + « sans »), jamais un mélange des deux options d'un
    devis « Les deux ». Devis ``None`` -> liste vide.
    """
    from .domain.dimensionnement_devis import lignes_vendues_de_l_option
    # ADEV163 — sur un devis à deux options, les lignes « sans » par la règle des paniers, pas la seule étiquette.
    return [] if devis is None else [
        {'produit': ligne.produit, 'designation': ligne.designation,
         'quantite': ligne.quantite}
        for ligne in (devis.lignes
                      .filter(type_ligne='produit', produit_id__isnull=False, optionnelle=False,
                              pk__in=[li.pk for li in lignes_vendues_de_l_option(devis, 'sans')])
                      .exclude(variante='avec')
                      .select_related('produit')
                      .order_by('id'))
    ]


def cible_du_devis_agricole_du_lead(lead_id, company):
    """ACAL1268 (D-ACAL-66 = outil_pose) — le CHAMP DE PANNEAUX du devis agricole
    du lead : ``{panneaux, kwc, panel_watt, devis: {id, reference}}``, lu dans les
    lignes du devis agricole courant (ni refusé, ni expiré, ni remplacé) le plus
    récent QUI PORTE DES PANNEAUX (un brouillon vide plus récent ne masque pas un
    devis plus ancien), ou ``None``. La MÊME lecture que l'atelier devis
    (``cible_depuis_lignes``) : aucun second dimensionnement. Lecture seule,
    bornée par ``company``.

    ``pompe`` : la ligne de pompe de CE devis (``_pompe_du_devis``) ou ``None``."""
    from .models import Devis
    from .selectors import devis_en_jeu
    from .services import cible_depuis_lignes
    if not lead_id or company is None:
        return None
    candidats = (devis_en_jeu(Devis.objects.filter(
        company=company, lead_id=lead_id,
        mode_installation=Devis.ModeInstallation.AGRICOLE))
        .exclude(statut__in=[Devis.Statut.REFUSE, Devis.Statut.EXPIRE])
        .order_by('-id'))
    for devis in candidats:
        cible = cible_depuis_lignes(devis)
        if cible.get('panneaux'):
            return {'panneaux': int(cible['panneaux']), 'kwc': cible.get('kwc'),
                    'panel_watt': cible.get('panel_watt'),
                    'devis': {'id': devis.pk, 'reference': devis.reference or ''},
                    'pompe': _pompe_du_devis(devis)}
    return None


def _pompe_du_devis(devis):
    """La première ligne de POMPE du devis : ``{produit, designation, pompe_kw}``
    ou ``None``. Lignes retenues (ni optionnelle, ni variante « avec »), rôle lu
    par ``stock`` (``role_pompage_produit``). Aucun prix, jamais ``prix_achat``."""
    from apps.stock.selectors import role_pompage_produit

    lignes = (devis.lignes
              .filter(type_ligne='produit', produit_id__isnull=False, optionnelle=False)
              .exclude(variante='avec')
              .select_related('produit', 'produit__categorie')
              .order_by('id'))
    for ligne in lignes:
        if role_pompage_produit(ligne.produit) == 'pompe':
            kw = ligne.produit.pompe_kw
            return {'produit': ligne.produit_id,
                    'designation': ligne.designation or ligne.produit.nom,
                    'pompe_kw': float(kw) if kw else None}
    return None


def dernier_devis_recu_du_lead(company, lead_id):
    """ACAL1955 — le dernier devis ACTIF du lead que le client a reçu (envoyé ou
    accepté ; le plus récemment envoyé), ou ``None``. Borné société, lecture
    seule."""
    from .models import Devis

    if company is None or not lead_id:
        return None
    return (Devis.objects
            .filter(company=company, lead_id=lead_id, is_active=True,
                    statut__in=STATUTS_DEVIS_RECU)
            .order_by('-date_envoi', '-id').first())


def version_plus_recente_du_devis(devis):
    """R27-2 — ``{devis, reference, statut}`` de la version qui REMPLACE ``devis`` (tête de
    la chaîne ``superseded_by`` — ``modifiabilite.successeur_actif``, jamais
    ``version_parent``), ou ``None`` : l'étape Résultats ne propose pas une seconde
    révision d'un devis déjà révisé, elle nomme la version existante. Lecture seule."""
    from .domain.modifiabilite import successeur_actif
    from .models import Devis

    tete = successeur_actif(devis) if getattr(devis, 'superseded_by_id', None) else None
    if not tete:
        return None
    statut = Devis.objects.filter(pk=tete['id']).values_list('statut', flat=True).first()
    return {'devis': tete['id'], 'reference': tete['reference'] or '', 'statut': statut}


def autre_famille_d_onduleur_par_nom(nom):
    """D-HYB-1 — la famille d'onduleur AUTRE qu'hybride que le classifieur du catalogue lit
    dans le NOM d'un produit : ``'micro_onduleur'`` (``solar_classification.est_micro_onduleur``),
    ``'onduleur_offgrid'`` (``domain.catalogue.classer_produit``), ``''`` sinon — et ``''``
    quand le nom dit « onduleur hybride » (un micro-onduleur hybride reste hybride, ADCG45)."""
    from .domain.catalogue import classer_produit
    from .solar_classification import est_micro_onduleur

    classe = classer_produit(nom or '')
    if classe == 'onduleur_hybride':
        return ''
    if est_micro_onduleur(nom or ''):
        return 'micro_onduleur'
    return classe if classe == 'onduleur_offgrid' else ''


def borne_dc_ac_du_moteur_devis(mode_installation=None):
    """ACAL1954 / D-ACAL-91 — la borne haute du ratio DC/AC que le MOTEUR DE
    DEVIS applique quand la société n'a réglé aucune fourchette, LUE à sa
    source (jamais recopiée) : moteur C&I = borne usuelle de
    ``core.electrique.onduleurs.bornes_dc_ac`` (``moteur_ci/onduleurs``),
    résidentiel = ``solar_design.MAX_DC_AC``. Un nombre (kWc par kW AC)."""
    if (mode_installation or '') in ('commercial', 'industriel'):
        from core.electrique.onduleurs import bornes_dc_ac

        return float(bornes_dc_ac().borne_usuelle.valeur)
    from .solar_design import MAX_DC_AC

    return float(MAX_DC_AC)


#: ACAL1950 — les statuts d'un devis que le client a déjà reçu.
STATUTS_DEVIS_RECU = ('envoye', 'accepte')


def conception_retenue_du_devis_id(devis_id, company, lus=None):
    """ACAL1950 — :func:`conception_retenue_du_devis` du devis ``devis_id``
    de ``company`` (``None`` s'il n'existe pas ou appartient à une autre
    société), en UNE requête quand le devis a des lignes (lignes, produit et
    devis joints) : budget de requêtes des écrans du calepinage. ``lus`` : la table
    ``{pk: (devis, lignes)}`` où l'appelant garde ce qui vient d'être lu."""
    from .models import Devis, LigneDevis

    if not devis_id or company is None:
        return None
    lignes = list(LigneDevis.objects.filter(devis_id=devis_id, devis__company=company)
                  .select_related('devis', 'produit').order_by('id'))
    devis = (lignes[0].devis if lignes
             else Devis.objects.filter(pk=devis_id, company=company).first())
    if devis is not None:
        _garder_devis_lu(devis)
        if lus is not None:
            lus[devis.pk] = (devis, lignes)
    return conception_retenue_du_devis(devis, lignes=lignes) if devis is not None else None


def conception_retenue_du_devis_precharge(devis):
    """:func:`conception_retenue_du_devis_id` d'un devis dont l'appelant (une liste, borné à sa société) a
    PRÉCHARGÉ les lignes et leur produit : même ordre des lignes, aucune requête pour les lire."""
    _garder_devis_lu(devis)
    return conception_retenue_du_devis(devis, lignes=sorted(devis.lignes.all(), key=lambda ligne: ligne.pk))


def _cle_devis_lu(devis_id):
    return ('ventes.selectors_calepinage.devis_lu', devis_id)


def _garder_devis_lu(devis):
    """Coût des requêtes (lot 4) — le devis que :func:`conception_retenue_du_devis_id` vient de lire
    est gardé pour la requête (``core.request_cache``, aucun effet hors requête)."""
    from core import request_cache

    request_cache.memoize(_cle_devis_lu(devis.pk), lambda: devis)


def devis_lu_par_pk(devis_id):
    """Le devis ``devis_id`` (non borné : l'appelant vérifie la société) : celui déjà lu par
    :func:`conception_retenue_du_devis_id` dans la requête, sinon ``ventes.selectors.get_devis_by_pk``.
    Lecture pour un écran (écart d'un devis reçu), jamais avant une écriture."""
    from core import request_cache

    from .selectors import get_devis_by_pk

    return request_cache.memoize(_cle_devis_lu(devis_id), lambda: get_devis_by_pk(devis_id))


def conception_retenue_du_devis(devis, lignes=None):
    """ACAL1950 — LA conception que le devis a retenue, LUE (rien n'est
    recalculé, rien n'est écrit) : ce que le calepinage d'un devis envoyé doit
    reprendre au lieu de refaire son propre dimensionnement.

    Rend ``None`` sans devis, sinon (contrat
    ``apps/calepinage/contract_samples/calepinage_conception_retenue.json``) ::

        {devis, reference, statut, recu, option, deux_options, module,
         onduleurs, chaines, production_annuelle_kwh, production_origine}

    * ``option`` — ``'sans'`` | ``'avec'``. Un devis à DEUX options (lignes
      variantées, ou scénario « Les deux » — et l'option « avec » servable,
      ``option_avec_servable``) retient l'option RECOMMANDÉE
      (``recommended_option``, registre d'abord : ``scenario.
      recommended_option_effective``) ; sans recommandation lisible, la même
      option que le PDF met en avant (« Avec batterie »). Un devis à option
      unique retient celle qu'il sert.
    * ``module`` — ``{produit, designation, quantite, watt}`` de l'option
      (quantité = somme des lignes panneau de l'option, même classifieur que
      ``cible_depuis_lignes`` ; ``watt`` = libellé, sinon fiche, sinon
      ``None``) ; ``None`` sans ligne panneau.
    * ``onduleurs`` — ``[{produit, designation, quantite}]`` de l'option.
    * ``chaines`` — ``{nombre, longueurs, longueur}`` lus dans la conception
      électrique RANGÉE du devis (``electrical_design.chaines``), ``None``
      quand le devis n'en porte pas OU quand elle décrit l'autre option (la
      conception électrique d'un devis à deux options est celle de l'option
      « avec », ``electrical_service._option_choisie``) — jamais un mélange.
    * ``production_annuelle_kwh`` — la production annuelle que le devis a
      retenue : C&I ``etude_ci.bilan`` (option « avec » :
      ``etude_ci.option_avec.bilan``) ; résidentiel ``etude_horaire.annuel``
      (option « sans » d'un devis divergent : ``etude_horaire_sans``), à
      défaut ``production_annuelle`` (figure recalée, ACAL101) quand les deux
      options ont le même champ. Clé absente ⇒ ``None``, jamais un nombre
      supposé ; agricole ⇒ ``None``.
    * ``couverture_pct`` (ACAL1613) — la part couverte que le devis imprime,
      :func:`couverture_annoncee_du_devis` ; ``None`` quand il n'en imprime aucune lisible.
    """
    if devis is None:
        return None
    from . import solar_classification as classification
    from .domain import lignes as _lignes
    from .domain.scenario import (
        SCENARIO_LES_DEUX, SCENARIO_SANS_BATTERIE, recommended_option_effective)

    from .utils.options import (
        AVEC_BATTERIE, SANS_BATTERIE, familles_des_lignes, familles_servables, filter_lines_for_option)

    etude = devis.etude_params if isinstance(devis.etude_params, dict) else {}
    # UNE lecture des lignes (produit joint) : budget de requêtes des écrans ;
    # ``lignes`` déjà lues par l'appelant (``conception_retenue_du_devis_id``).
    if lignes is None:
        lignes = devis.lignes.select_related('produit').all()
    lignes = [li for li in lignes if getattr(li, 'type_ligne', 'produit') == 'produit']
    variantee = any((getattr(li, 'variante', '') or '') in ('sans', 'avec')
                    for li in lignes)
    # Même critère que ``option_avec_servable``, sur les lignes déjà lues.
    avec_servable = familles_servables(**familles_des_lignes(
        _lignes.lignes_de_variante(lignes, 'avec')))[1]
    deux_options = bool(avec_servable and (
        variantee or etude.get('scenario') == SCENARIO_LES_DEUX))
    if deux_options:
        reco = recommended_option_effective(devis, etude.get('recommended_option'))
        option = 'sans' if reco == SCENARIO_SANS_BATTERIE else 'avec'
    else:
        option = 'avec' if avec_servable else 'sans'
    # ADEV163 — deux options : la règle des paniers, pas la seule étiquette
    lignes_option = (filter_lines_for_option(lignes, SANS_BATTERIE if option == 'sans' else AVEC_BATTERIE, devis=devis)
                     if deux_options else _lignes.lignes_de_variante(lignes, option))
    panneaux = [li for li in lignes_option
                if _lignes._classe_ligne(li, _lignes._is_panel)]
    onduleurs = [li for li in lignes_option
                 if _lignes._classe_ligne(li, classification.is_inverter)]
    divergent = deux_options and (
        _compte_panneaux(lignes, 'sans', _lignes)
        != _compte_panneaux(lignes, 'avec', _lignes))
    production, origine = _production_retenue(devis, etude, option, divergent)
    module = _module_retenu(panneaux, _lignes)
    return {
        'devis': devis.pk,
        'reference': devis.reference,
        'statut': devis.statut,
        'recu': devis.statut in STATUTS_DEVIS_RECU,
        'option': option,
        'deux_options': deux_options,
        'module': module,
        'onduleurs': [{'produit': li.produit_id,
                       'designation': li.designation or getattr(li.produit, 'nom', '') or '',
                       'quantite': _quantite_entiere(li.quantite)}
                      for li in onduleurs],
        'chaines': (_chaines_rangees(devis)
                    if not deux_options or option == 'avec' else None),
        'production_annuelle_kwh': production,
        'production_origine': origine,
        # ACAL1613 — la part couverte que le devis imprime, LUE (jamais recalculée).
        'couverture_pct': couverture_annoncee_du_devis(devis, etude, option, divergent, _kwc_du_module(module)),
    }


def _kwc_du_module(module):
    """ACAL1613 — la puissance de l'option (panneaux × Wc de la ligne), ou ``None`` si le Wc manque."""
    if not module or not module.get('watt') or not module.get('quantite'):
        return None
    return module['quantite'] * float(module['watt']) / 1000


def couverture_annoncee_du_devis(devis, etude, option, divergent, kwc):
    """ACAL1613 — la part de la consommation couverte que le devis IMPRIME, en %, LUE dans son
    étude RANGÉE (aucun recalcul, rien n'est écrit), ou ``None`` quand il n'en imprime aucune
    lisible sans recalcul. ``kwc`` = la puissance de l'option retenue (``None`` : inconnue).

    * C&I — ``etude_ci.bilan.taux_couverture`` (option « avec » : ``etude_ci.option_avec``), au
      dixième (``ci.synthese._pct``), seulement quand l'étude décrit cette puissance (même
      tolérance que le PDF) et porte aussi le taux d'autoconsommation (sinon le PDF omet le bloc).
    * Résidentiel — ``couverture_sans`` / ``couverture_avec`` du bloc horaire de cette puissance
      (``etude_chiffrage.bloc_horaire_pour_kwc``), lu par LA garde du moteur du devis
      (``pricing._lire_etude_horaire``) ; avec ≥ sans ; entier borné à 1–100 comme la page 1.
      Deux options à comptes de panneaux différents : ``None`` (le bloc imprimé n'est pas
      déterminable sans le rendu).
    * Agricole — ``None``.
    """
    marche = getattr(devis, 'mode_installation', '') or 'residentiel'
    etude = etude if isinstance(etude, dict) else {}
    if marche == 'agricole':
        return None
    if marche in ('commercial', 'industriel'):
        return _couverture_ci(etude, option, kwc)
    if divergent or _nombre_positif(kwc) is None:
        return None
    from .quote_engine.etude_chiffrage import bloc_horaire_pour_kwc
    from .quote_engine.pricing import _lire_etude_horaire

    lu = _lire_etude_horaire(bloc_horaire_pour_kwc(etude, kwc), kwc)
    if not lu:
        return None
    sans, avec = lu.get('couverture_sans'), lu.get('couverture_avec')
    if sans is not None and avec is not None:
        avec = max(avec, sans)
    fraction = avec if option == 'avec' else sans
    return None if fraction is None else min(100, max(1, round(fraction * 100)))


def _couverture_ci(etude, option, kwc):
    """ACAL1613 — le taux de couverture que le bloc « énergie » du PDF C&I imprime, ou ``None``."""
    from .quote_engine.ci.synthese import TOLERANCE_KWC_ETUDE, _pct

    etude_ci = etude.get('etude_ci') if isinstance(etude.get('etude_ci'), dict) else {}
    bloc = etude_ci
    taille = etude_ci.get('taille') if isinstance(etude_ci.get('taille'), dict) else {}
    kwc_etude = taille.get('retenue_kwc')
    if option == 'avec' and isinstance(etude_ci.get('option_avec'), dict):
        bloc = etude_ci['option_avec']
        kwc_etude = bloc.get('kwc')
    bilan = bloc.get('bilan') if isinstance(bloc.get('bilan'), dict) else {}
    kwc_etude, kwc = _nombre_positif(kwc_etude), _nombre_positif(kwc)
    if kwc_etude is not None and kwc is not None and abs(kwc - kwc_etude) / kwc_etude > TOLERANCE_KWC_ETUDE:
        return None
    if _pct(bilan.get('taux_autoconso')) is None:
        return None
    return _pct(bilan.get('taux_couverture'))


def _quantite_entiere(valeur):
    """ACAL1950 — une quantité de ligne en entier (0 si illisible)."""
    from decimal import Decimal

    try:
        return int(Decimal(str(valeur or 0)))
    except (ArithmeticError, TypeError, ValueError):
        return 0


def _compte_panneaux(lignes, option, _lignes):
    """ACAL1950 — le nombre de panneaux de l'option ``option``."""
    return sum(_quantite_entiere(li.quantite)
               for li in _lignes.lignes_de_variante(lignes, option)
               if _lignes._classe_ligne(li, _lignes._is_panel))


def _module_retenu(panneaux, _lignes):
    """ACAL1950 — ``{produit, designation, quantite, watt}`` ou ``None``."""
    from decimal import Decimal

    from . import solar_classification as classification

    if not panneaux:
        return None
    dominante = max(panneaux, key=lambda li: Decimal(str(li.quantite or 0)))
    nom = dominante.designation or getattr(dominante.produit, 'nom', '') or ''
    # Le libellé d'abord (aucune requête), la fiche seulement s'il est muet.
    watt = (classification.parse_watt(dominante.designation or '')
            or classification.parse_watt(getattr(dominante.produit, 'nom', '') or '')
            or _lignes._pmax_wc_du_produit(dominante.produit))
    return {'produit': dominante.produit_id, 'designation': nom,
            'quantite': sum(_quantite_entiere(li.quantite) for li in panneaux),
            'watt': float(watt) if watt else None}


def _chaines_rangees(devis):
    """ACAL1950 — ``{nombre, longueurs, longueur}`` de la conception électrique
    rangée du devis, ou ``None`` (aucune chaîne lisible)."""
    design = getattr(devis, 'electrical_design', None)
    chaines = design.get('chaines') if isinstance(design, dict) else None
    longueurs = [_quantite_entiere(c.get('nb_modules'))
                 for c in (chaines if isinstance(chaines, list) else [])
                 if isinstance(c, dict)]
    longueurs = [n for n in longueurs if n > 0]
    if not longueurs:
        return None
    return {'nombre': len(longueurs), 'longueurs': longueurs,
            'longueur': max(longueurs)}


def _nombre_positif(valeur):
    """ACAL1950 — un nombre fini > 0, sinon ``None``."""
    import math

    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    return nombre if math.isfinite(nombre) and nombre > 0 else None


def _production_retenue(devis, etude, option, divergent):
    """ACAL1950 — ``(kWh/an, origine)`` retenus par le devis, ``(None, None)``
    quand la clé manque. Aucun recalcul."""
    marche = (getattr(devis, 'mode_installation', '') or 'residentiel')
    if marche == 'agricole':
        return None, None
    if marche in ('commercial', 'industriel'):
        etude_ci = etude.get('etude_ci') if isinstance(etude.get('etude_ci'), dict) else {}
        bloc, origine = etude_ci, 'etude_ci'
        if option == 'avec' and isinstance(etude_ci.get('option_avec'), dict):
            bloc, origine = etude_ci['option_avec'], 'etude_ci.option_avec'
        bilan = bloc.get('bilan') if isinstance(bloc.get('bilan'), dict) else {}
        production = _nombre_positif(bilan.get('production_kwh'))
        return (production, origine) if production is not None else (None, None)
    cle = 'etude_horaire_sans' if (option == 'sans' and divergent
                                   and isinstance(etude.get('etude_horaire_sans'), dict)) else 'etude_horaire'
    horaire = etude.get(cle) if isinstance(etude.get(cle), dict) else {}
    annuel = horaire.get('annuel') if isinstance(horaire.get('annuel'), dict) else {}
    production = _nombre_positif(annuel.get('production_kwh'))
    if production is not None and (cle == 'etude_horaire_sans' or not divergent or option == 'avec'):
        return production, cle
    if not divergent:
        from .domain.scenario import figure_production_du_devis

        production = _nombre_positif(figure_production_du_devis(devis))
        if production is not None:
            return production, 'production_annuelle'
    return None, None


def peremption_layout_devis(devis, calepinage=None):
    """CAL189 — ``{layout_stale, layout_nb_panneaux}`` d'un devis.

    LE MÊME CALCUL QUE LA PAGE PUBLIQUE, pas un second. ``layout_stale``
    n'était publié que dans la charge utile de la proposition
    (``public_views.py`` ← ``quote_engine/builder.py``) : l'API interne ne
    l'exposait nulle part, donc l'écran ERP ne pouvait pas dire au commercial
    que sa 3D ne décrit plus ce que le devis vend. Le compte de modules du
    layout est lu par le MÊME lecteur que le moteur PDF (ACAL60 :
    ``geometrie.lire_layout`` — un champ au sol compte).

    ACAL46 (C-ACAL-112) — les comptes des LIGNES viennent de LA règle
    partagée ``domain.dimensionnement_devis.comptes_panneaux_valides`` (lignes
    comptées dans les totaux — jamais une ligne optionnelle —, classifieur
    désignation + nom du produit, deux options sans/avec) : le moteur PDF lit
    la même, le recompte local est SUPPRIMÉ.

    Un document à DEUX OPTIONS a DEUX comptes valides (LAYSTALE) : le
    calepinage n'est périmé que s'il ne correspond à AUCUNE des deux — sinon on
    afficherait au client un avertissement FAUX.

    ``layout_stale`` vaut ``False`` quand le devis ne porte AUCUNE ligne de
    panneau : il n'y a alors rien à comparer, et un « périmé » là-dessus serait
    une alerte inventée.

    ACAL46 — ``calepinage`` (optionnel, le calepinage lié déjà lu par
    l'appelant) : la réponse porte en plus ``conception_divergente`` (les deux
    empreintes diffèrent — :func:`_conception_a_jour`, le prédicat du badge
    ``a_jour``) et ``calepinage_nb_panneaux``. Sans calepinage fourni, ces
    deux clés valent ``None`` (inconnu) et AUCUNE requête n'est ajoutée.
    Clés INTERNES : jamais dans la charge publique.
    """
    from apps.ventes.domain.dimensionnement_devis import (
        comptes_panneaux_valides)
    from apps.ventes.quote_engine.builder import (
        _compte_du_layout as _panneaux_du_layout)

    if devis is None:
        return {'layout_stale': None, 'layout_nb_panneaux': None,
                'conception_divergente': None,
                'calepinage_nb_panneaux': None}
    layout_nb_panneaux = _panneaux_du_layout(
        getattr(devis, 'roof_layout', None))
    valides = comptes_panneaux_valides(devis)
    a_jour = _conception_a_jour(devis, calepinage)
    return {
        'layout_stale': bool(layout_nb_panneaux and valides
                             and layout_nb_panneaux not in valides),
        'layout_nb_panneaux': layout_nb_panneaux,
        'conception_divergente': (None if a_jour is None else not a_jour),
        'calepinage_nb_panneaux': (
            _panneaux_du_layout(getattr(calepinage, 'roof_layout', None))
            if calepinage is not None else None),
    }


#: ACON90 — le marché d'un devis / d'un lead, dit en clair.
_LIBELLES_MARCHE = {'residentiel': 'résidentiel', 'industriel': 'industriel',
                    'commercial': 'commercial', 'agricole': 'agricole'}


def refus_marche_du_brouillon(devis, lead):
    """ACON90 (D-ACON-1) — LE refus des portes de dédup (« Générer le
    devis », ``from-layout``) : le brouillon ``devis`` n'est pas au marché du
    ``lead`` (``type_installation``, résidentiel par défaut). Le message, ou
    ``None`` quand les marchés concordent (ou sans lead)."""
    from .models import Devis

    if devis is None or lead is None:
        return None
    marches = Devis.ModeInstallation
    attendu = (getattr(lead, 'type_installation', '') or '').lower()
    attendu = attendu if attendu in marches.values else marches.RESIDENTIEL
    actuel = devis.mode_installation or marches.RESIDENTIEL
    if actuel == attendu:
        return None
    return (f'Le devis {devis.reference} est au marché '
            f'{_LIBELLES_MARCHE.get(actuel, actuel)}, le lead est '
            f'{_LIBELLES_MARCHE.get(attendu, attendu)} : archivez ce brouillon '
            '(ou corrigez son marché) puis générez à nouveau.')


def refus_kwh_declare_du_devis(devis):
    """ADVS26 — la garde kWh déclaré / factures, lue par le module calepinage (une
    seule règle : ``etude_horaire.controle_kwh_declare_du_devis``) : le corps
    ``{detail, code}`` du refus, ou ``None`` quand rien ne contredit."""
    from .etude_horaire import controle_kwh_declare_du_devis as controle
    from .horaire.conso import CODE_KWH_INCOHERENT, MESSAGE_KWH_INCOHERENT
    resultat = controle(devis)
    if resultat is None or resultat['coherent']:
        return None
    return {'detail': MESSAGE_KWH_INCOHERENT, 'code': CODE_KWH_INCOHERENT}


def compatibilite_du_materiel(panneau_id, onduleur_id, company, batterie_id=None,
                              devis_id=None):
    """ACAL901 — la compatibilité du matériel DÉSIGNÉ au calepinage, RELAYÉE
    telle quelle de ``compatibilites.verdict_panneau_onduleur`` /
    ``verdict_batterie_onduleur`` (aucun recalcul, aucune correspondance).

    Produits lus bornés société (``get_produit_scoped``) : un id inconnu ou
    d'une autre société ⇒ ``inconnu`` nommé. Rend ``{panneau_onduleur:
    {statut, raisons}, batterie_onduleur: {statut, raisons} | None}`` ; aucun
    verdict optimiseur n'existe dans ventes, il n'est pas servi.

    Critique lot22 (F2) — ``devis_id`` donné : la sortie porte EN PLUS
    ``refus_au_devis``, la raison que la génération du devis opposera à ce
    couple (``composition._refuser_couple_panneau_onduleur_impossible`` : même
    ``verdict_panneau_onduleur``, au même froid ``froid_du_lead``), ou
    ``None`` si elle le laisse passer. Sans ``devis_id``, sortie inchangée.
    Lot 69 (couple-suite) — la pose du calepinage lié juge d'abord
    (``composition._refus_sur_la_pose_du_devis``, la fonction de la garde)."""
    from apps.stock.selectors import get_produit_scoped

    from .compatibilites import (
        STATUT_INCOMPATIBLE, STATUT_INCONNU, froid_du_lead,
        verdict_batterie_onduleur, verdict_panneau_onduleur)

    def produit(identifiant):
        if identifiant in (None, '') or company is None:
            return None
        return get_produit_scoped(company, identifiant)

    def introuvable(*paires):
        manquants = [nom for nom, objet in paires if objet is None]
        return {'statut': STATUT_INCONNU, 'raisons': [
            '%s introuvable dans le catalogue de la société' % nom
            for nom in manquants]}

    def relayer(verdict):
        return {'statut': verdict.get('statut'),
                'raisons': list(verdict.get('raisons') or [])}

    panneau, onduleur = produit(panneau_id), produit(onduleur_id)
    sortie = {'panneau_onduleur': (
        relayer(verdict_panneau_onduleur(panneau, onduleur))
        if panneau is not None and onduleur is not None
        else introuvable(('panneau', panneau), ('onduleur', onduleur))),
        'batterie_onduleur': None}
    if batterie_id not in (None, ''):
        batterie = produit(batterie_id)
        sortie['batterie_onduleur'] = (
            relayer(verdict_batterie_onduleur(batterie, onduleur))
            if batterie is not None and onduleur is not None
            else introuvable(('batterie', batterie), ('onduleur', onduleur)))
    if devis_id not in (None, ''):
        sortie['refus_au_devis'] = None
        if panneau is not None and onduleur is not None and company is not None:
            from .models import Devis

            from .domain.composition import _refus_sur_la_pose_du_devis

            devis = Devis.objects.filter(company=company, pk=devis_id).first()
            # Lot 69 (couple-suite) — LA fonction de la garde du devis : la pose du calepinage lié juge
            # d'abord ses chaînes réelles (``[]`` : elle passe, aucun refus annoncé) ; la configuration
            # supposée ne décide que quand la pose ne juge pas (``None``), comme à la resynchronisation.
            sur_la_pose = (_refus_sur_la_pose_du_devis(devis, panneau, onduleur)
                           if devis is not None else None)
            if sur_la_pose is not None:
                sortie['refus_au_devis'] = sur_la_pose[0] if sur_la_pose else None
            elif devis is not None:
                verdict = verdict_panneau_onduleur(
                    panneau, onduleur,
                    froid=froid_du_lead(getattr(devis, 'lead', None), devis))
                if verdict.get('statut') == STATUT_INCOMPATIBLE:
                    raisons = verdict.get('raisons') or []
                    sortie['refus_au_devis'] = (
                        raisons[0] if raisons else
                        'le couple sort des bornes de la fiche constructeur')
    return sortie


def devis_est_signe(devis):
    """ACAL2056 — UNE définition de « signé électroniquement » : le CLIENT a
    consenti à signer en ligne (lien public, portail, avenant).

    Relecture lot 5, D3 — la présence d'une ``DevisSignature`` ne suffit pas :
    « Accepter » au bureau en crée une aussi (l'empreinte du contenu accepté),
    sans consentement (ADVS19). La lire comme une signature du client fermait
    le devis à tous, Directeur compris. L'accès inverse absent lève une
    ``AttributeError``, lue comme « non signé ». Lecture pure."""
    return any(getattr(getattr(devis, 'signature', None), marque, False)
               for marque in ('consentement_explicite', 'consent_esign'))


#: ACAL2055 — jour où le niveau « pose réelle » a été déclaré (D-ACAL-36, 21/11/2026).
NIVEAU_POSE_REELLE_DECLARE_LE = (2026, 11, 21)


def production_annoncee_du_devis(devis_id, company):
    """ACAL1171 — ce que le PDF du devis imprimera comme production : celle de
    la pose réelle SERVIE par le calepinage, ou le standard de la ville.

    Relaye le résolveur du marché (``diagnostic_plan_pose_pompage`` pour
    l'agricole, ``diagnostic_base_de_production`` sinon) : rien n'est recalculé.
    Rend ``{regles_a_jour, servie, incomplete, motif, signe, cree_apres_le_niveau}`` — ``motif`` dit pourquoi la
    ville sert quand ``servie`` est faux ; ``signe`` (ACAL2056) :
    :func:`devis_est_signe` ; ``cree_apres_le_niveau`` (ACAL2055) : créé
    strictement après le jour du niveau, faux sans date — ou ``None`` (devis inconnu / d'une autre
    société). Lecture pure, ne lève pas."""
    from datetime import date

    from .domain.regles_calcul import REGLES_POSE_REELLE_2111, regles_au_moins
    from .models import Devis

    if company is None or not devis_id:
        return None
    devis = Devis.objects.filter(company=company, pk=devis_id).first()
    if devis is None:
        return None
    if devis.mode_installation == Devis.ModeInstallation.AGRICOLE:
        from .domain.pompage_pose import diagnostic_plan_pose_pompage as lire
    else:
        from .horaire.productible_pose import (
            diagnostic_base_de_production as lire)
    base, motif = lire(devis)
    cree = getattr(devis, 'date_creation', None)
    jour = cree.date() if hasattr(cree, 'date') else cree
    return {'regles_a_jour': regles_au_moins(devis, REGLES_POSE_REELLE_2111),
            # D-ACAL-325 : une base ESTIMÉE aux pans dessinés n'est pas une pose simulée servie
            'servie': bool(base) and not base.get('estimee') and base.get('source') != 'pose_dessinee', 'motif': motif,
            # D-ACAL-310 : base servie mais simulation incomplète (borne haute), lu sur le fait
            'incomplete': isinstance(base, dict) and base.get('complete') is False,
            'signe': devis_est_signe(devis),
            'cree_apres_le_niveau': (
                jour is not None and jour > date(*NIVEAU_POSE_REELLE_DECLARE_LE))}


def pose_reelle_au_niveau(niveau):
    """Relecture du lot 4, m2 — vrai quand un résultat rangé au niveau de règles ``niveau``
    (``ConceptionLead.niveau_regles``) suit les règles de la pose réelle (niveau 15,
    ``REGLES_POSE_REELLE_2111``) ; ``None`` suit les règles courantes. Lecture pure."""
    from types import SimpleNamespace

    from .domain.regles_calcul import REGLES_POSE_REELLE_2111, regles_au_moins

    return regles_au_moins(None if niveau is None else SimpleNamespace(regles_calcul=niveau),
                           REGLES_POSE_REELLE_2111)


def liaison_dc_tracee_ouverte(jour=None):
    """Liaison DC tracée (suite ACAL1317) — un calcul du calepinage fait le ``jour``
    (aujourd'hui, fuseau du projet, par défaut) prend-il le tracé DC du plan ? Voir
    ``domain.regles_calcul.COUPURE_LIAISON_DC_TRACEE``. Lecture pure."""
    from django.utils import timezone

    from .domain.regles_calcul import liaison_dc_tracee_ouverte as ouverte

    return ouverte(jour if jour is not None else timezone.localdate())


def longueurs_saisies_ouvertes(jour=None):
    """Lot 73 (D4) — un calcul du calepinage fait le ``jour`` (aujourd'hui, fuseau du
    projet, par défaut) compte-t-il les longueurs ``dc_m`` / ``ac_m`` saisies ? Voir
    ``domain.regles_calcul.COUPURE_LONGUEURS_SAISIES``. Lecture pure."""
    from django.utils import timezone

    from .domain.regles_calcul import longueurs_saisies_ouvertes as ouvertes

    return ouvertes(jour if jour is not None else timezone.localdate())


def liaison_ac_tracee_ouverte(jour=None):
    """Liaison AC tracée — un calcul du calepinage fait le ``jour`` (aujourd'hui, fuseau
    du projet, par défaut) prend-il le tracé AC du plan ? Voir
    ``domain.regles_calcul.COUPURE_LIAISON_AC_TRACEE``. Lecture pure."""
    from django.utils import timezone

    from .domain.regles_calcul import liaison_ac_tracee_ouverte as ouverte

    return ouverte(jour if jour is not None else timezone.localdate())


def production_imprimee_detaillee(devis):
    """Lot 25 — ``(unique, par_option)`` : la production que le PDF ``/proposal`` imprime pour ce devis
    (instance), lue sur UN rendu. ``unique`` est ``quote_engine.figures.production_imprimee`` (kWh,
    ``Decimal``, ``None`` quand le document n'en imprime pas UNE). Quand les options divergent (le
    document imprime « sans · avec »), ``par_option`` est ``{'sans': kWh, 'avec': kWh}`` des options
    présentées, lu par la lecture de parité du moteur (``figures_depuis_proposition``, identité
    ``production_annuelle_kwh@<option>``) — aucune règle ici, aucun recalcul ; ``{}`` sinon (et toujours
    en pompage / C&I, dont le document n'imprime pas ces champs PV). ``(None, {})`` sans devis ou rendu en échec.

    UN APPEL = UN RENDU (mêmes réserves que ``production_imprimee_du_devis``)."""
    from .quote_engine.builder import build_quote_data
    from .quote_engine.figures import (
        MODES_CI, OPTIONS, figures_depuis_proposition, identite, production_imprimee)

    if devis is None:
        return None, {}
    try:
        quote = build_quote_data(devis, {'pdf_mode': 'full'})
        unique = production_imprimee(quote)
        mode = str((quote or {}).get('mode_installation') or '').strip().lower()
        if unique is not None or mode == 'agricole' or mode in MODES_CI:
            return unique, {}
        mesures = figures_depuis_proposition({'quote': quote})
        par_option = {opt: mesures[identite('production_annuelle_kwh', opt)][0].valeur
                      for opt in OPTIONS if mesures.get(identite('production_annuelle_kwh', opt))}
        return None, par_option
    except Exception:  # noqa: BLE001 — document jamais bloqué par le rendu (D-ENF22-BLE001)
        logger.warning('production imprimée indisponible', exc_info=True)
        return None, {}


def option_acceptee_du_devis(devis):
    """Lot 25 — l'option que le client a ACCEPTÉE (``Devis.option_acceptee``, ce qui sera FACTURÉ) :
    ``'sans'`` | ``'avec'``, ``''`` quand le devis ne la porte pas (ou sans devis). Lue, jamais déduite :
    l'option « retenue » d'une conception (``conception_retenue_du_devis``) est la RECOMMANDÉE, qui peut
    différer de celle que le client a acceptée."""
    brut = str(getattr(devis, 'option_acceptee', '') or '')
    return {'sans_batterie': 'sans', 'avec_batterie': 'avec'}.get(brut, '')


def production_imprimee_du_devis(devis, option=None):
    """R2-14 (D-ACAL-6) — LA production annuelle (kWh, ``Decimal``) que le PDF
    ``/proposal`` imprime pour ce devis (instance) : le MÊME rendu que
    ``chiffrage_conception._depuis_devis`` (``build_quote_data(devis,
    {'pdf_mode': 'full'})``), lu par ``quote_engine.figures.
    production_imprimee``. ``None`` sans devis, sans production imprimée
    (pompage, production nulle) ou rendu en échec.

    Options divergentes (le document imprime une production PAR option) : ``None``
    par défaut ; avec ``option`` (``'sans'`` | ``'avec'``, lot 25) c'est la
    production imprimée pour CETTE option (``production_imprimee_detaillee``),
    ``None`` si le document ne la présente pas.

    UN APPEL = UN RENDU, qui n'est pas une lecture pure (le rendu crée le
    profil société absent, ACON87) : réservé à un DOCUMENT généré à la demande
    (présentation compacte). Jamais dans ``resultat_calepinage`` : le rendu du
    devis relit ce résultat (ombrage servi, D-RES-2710-1) — boucle — et le
    profil créé périmerait la simulation lue juste avant."""
    unique, par_option = production_imprimee_detaillee(devis)
    if unique is not None or not option:
        return unique
    return par_option.get(option)


def economie_imprimee_du_devis(devis, option):
    """Lot 22 (reprise finale, ACAL1010) — L'économie annuelle (MAD, ``Decimal``)
    que le document ``/proposal`` imprime pour l'option ``option`` (``'sans'`` |
    ``'avec'``) de ce devis (instance) : le MÊME rendu que
    ``production_imprimee_du_devis`` (``build_quote_data(devis, {'pdf_mode':
    'full'})``), lu par la lecture de parité du moteur
    (``quote_engine.figures.figures_depuis_proposition``, identité
    ``economie_annuelle@<option>``) — aucune règle ici : le bloc horaire retenu,
    le refus d'un bloc périmé et l'arrondi sont ceux du moteur. ``None`` sans
    devis, option inconnue ou non présentée par le document, économie absente
    ou nulle, ou rendu en échec.

    UN APPEL = UN RENDU, comme ``production_imprimee_du_devis`` : mêmes
    réserves (jamais dans ``resultat_calepinage``)."""
    from .quote_engine.builder import build_quote_data
    from .quote_engine.figures import OPTIONS, figures_depuis_proposition, identite

    if devis is None or option not in OPTIONS:
        return None
    try:
        quote = build_quote_data(devis, {'pdf_mode': 'full'})
        mesures = figures_depuis_proposition({'quote': quote}).get(identite('economie_annuelle', option))
    except Exception:  # noqa: BLE001 — document jamais bloqué par le rendu (D-ENF22-BLE001)
        logger.warning('économie imprimée indisponible', exc_info=True)
        return None
    return mesures[0].valeur if mesures else None


def devis_brouillon_pour_layout(company, lead_id, empreinte):
    """CAL24 — le BROUILLON déjà né de ce calepinage, ou ``None``.

    C'est la dédup de QJ17 (``lead`` + ``layout_hash``), rendue lisible aux
    autres apps : re-cliquer « Générer le devis » doit redonner le brouillon
    EXISTANT, jamais un doublon. Elle vivait inline dans la vue ``from-layout``
    de ventes ; tout autre créateur (le module Calepinage) l'aurait recopiée,
    donc fait dériver.

    Scopée société, et seulement les BROUILLONS : un devis déjà envoyé ne se
    « réutilise » pas — il se révise.

    ACAL88 (C-ACAL-104) — et seulement les brouillons ACTIFS : un brouillon
    archivé (``is_active=False``, QJR661) n'est plus jamais rendu.
    """
    from .models import Devis

    if company is None or not lead_id or not empreinte:
        return None
    return (Devis.objects
            .filter(company=company, lead_id=lead_id, is_active=True,
                    statut=Devis.Statut.BROUILLON, layout_hash=empreinte)
            .order_by('-date_creation')
            .first())


def brouillons_des_leads(company, lead_ids):
    """Liste des calepinages — les paires ``(lead, empreinte)`` (lead en texte) où
    :func:`devis_brouillon_pour_layout` trouverait un brouillon, pour TOUS ``lead_ids`` en UNE
    requête (mêmes filtres : société, actif, brouillon, empreinte renseignée)."""
    from .models import Devis

    ids = [pk for pk in lead_ids if pk]
    if company is None or not ids:
        return set()
    return {(str(lead), empreinte) for lead, empreinte in Devis.objects.filter(
        company=company, lead_id__in=ids, is_active=True, statut=Devis.Statut.BROUILLON,
        layout_hash__gt='').values_list('lead_id', 'layout_hash').distinct()}


# ── AOF164 — comparaison A/B du calepinage d'un devis (LECTURE SEULE) ───────
#
# C'est le SEUL endroit qui confronte le compte d'un devis EXISTANT au compte
# du moteur. Il ne récrit rien : ni les lignes, ni ``etude_params``, ni
# ``layout_hash``. **Un devis déjà émis ne doit jamais voir son compte bouger
# rétroactivement** — un client qui a reçu « 24 panneaux » a reçu 24 panneaux,
# quelle que soit l'opinion ultérieure du moteur. La fonction refuse donc
# explicitement tout devis hors ``brouillon``, avec un motif en français.

#: Le seul statut dont le compte est encore malléable.
STATUT_RECALCULABLE = 'brouillon'


def comparaison_calepinage_devis(devis):
    """Compare le compte STOCKÉ du devis au compte du moteur — sans rien écrire.

    Rend un dict ``{'recalculable', 'motif', 'compte_stocke', 'compte_moteur',
    'ecart'}``. ``recalculable`` est ``False`` dès que le devis a quitté le
    brouillon : la comparaison reste LISIBLE (elle informe l'arbitrage), mais
    aucun appelant n'a le droit de l'appliquer.
    """
    from .domain.classe_ligne import texte_de_panneau
    from .services import compte_moteur_du_layout

    if devis is None:
        return None
    statut = getattr(devis, 'statut', '')
    stocke = sum(int(ligne.quantite or 0) for ligne in devis.lignes.all()
                 if texte_de_panneau(ligne, ligne.designation, devis=devis))

    if statut != STATUT_RECALCULABLE:
        return {
            'recalculable': False,
            'motif': ("Devis %s au statut « %s » : un devis déjà émis n'est "
                      'jamais recalculé.'
                      % (devis.reference, devis.get_statut_display())),
            'compte_stocke': stocke,
            'compte_moteur': None,
            'ecart': None,
        }

    # PV42 — le moteur calepine sur le PANNEAU du devis (kit-produit, PV12) :
    # sans lui, cette comparaison opposerait un compte posé sur le module vendu
    # à un compte posé sur le kit générique — un écart inventé de toutes pièces.
    mesure = compte_moteur_du_layout(
        devis.roof_layout, company=getattr(devis, 'company', None),
        devis=devis)
    if mesure is None:
        return {
            'recalculable': True,
            'motif': ('Aucune géométrie exploitable : le moteur ne se '
                      'prononce pas sur ce devis.'),
            'compte_stocke': stocke,
            'compte_moteur': None,
            'ecart': None,
        }
    return {
        'recalculable': True,
        'motif': '',
        'compte_stocke': stocke,
        'compte_moteur': int(mesure['modules']),
        'ecart': int(mesure['modules']) - stocke,
    }


# ── PV17 — contexte COMPLET de l'écran de conception 3D d'un devis ──────────
#
# UN SEUL appel, UN SEUL dict, TOUTES les clés TOUJOURS présentes (contrat
# ``apps/ventes/contract_samples/devis_design_context.json``). L'écran ne doit
# jamais avoir à deviner : une clé absente, c'est un ``.map()`` sur
# ``undefined`` en production — l'incident exact que ``check_api_shapes.py``
# garde. Un panier vide vaut ``[]``, une valeur inconnue vaut ``None`` ou
# ``''``, jamais une clé manquante.
#
# LECTURE PURE : aucun statut, aucune ligne, aucun layout n'est écrit ici.


def config_carte():
    """ACAL282 — LA lecture UNIQUE des clés carte du builder 3D.

    ``PUBLIC_MAPTILER_KEY`` / ``PUBLIC_MAPBOX_TOKEN`` (déclarées dans
    ``.env.example``), forme ``{available, maptilerKey, mapboxToken}`` : servie
    telle quelle par ``GET /ventes/roof-config/``, par le contexte de conception
    devis et par le design-context calepinage (import fonction-local) — trois
    portes, une réponse. Aucune donnée société, aucune écriture.
    """
    import os

    maptiler = os.environ.get('PUBLIC_MAPTILER_KEY', '') or ''
    mapbox = os.environ.get('PUBLIC_MAPBOX_TOKEN', '') or ''
    return {
        'available': bool(maptiler),
        'maptilerKey': maptiler,
        'mapboxToken': mapbox or None,
    }


#: CALX104/CALX403 — les sections de réglages société que l'atelier 3D lit
#: (option de boot ``reglagesAtelier``). Les NOMS sont ceux de
#: ``apps.calepinage.selectors.SECTIONS_PARAMETRES`` : l'atelier les consomme
#: sans traduction de clé, donc on ne les renomme pas au passage.
SECTIONS_ATELIER_3D = ('zones_types', 'degagements')


def _reglages_atelier(company):
    """CALX104/CALX403 — les deux sections de réglages que l'atelier 3D lit.

    ``zones_types`` porte les gabarits d'obstacle saisis par la société,
    ``degagements`` le retrait de rive et la largeur d'allée. L'écran de
    conception en mode DEVIS tient une garantie testée — « un seul appel :
    rien n'est complété par une requête annexe » — donc ces deux sections
    voyagent DANS le contexte agrégé plutôt que par une seconde porte.

    FRONTIÈRE INTER-APPS : la lecture passe par le selector de l'app
    propriétaire (``apps.calepinage.selectors``), jamais par ses modèles.

    ÉQUIVALENCE : une société qui n'a rien réglé reçoit ``{}`` pour chacune —
    donc aucun gabarit proposé, aucune largeur préremplie, l'atelier
    d'aujourd'hui exactement. Rien n'est inventé ici.
    """
    from apps.calepinage.selectors import parametres_de_societe

    reglages = parametres_de_societe(company) or {}
    return {section: (reglages.get(section) or {})
            for section in SECTIONS_ATELIER_3D}


def devis_concevables(qs):
    """QJR636 — les devis de ``qs`` dont la toiture se calepine encore.

    La règle de statut est LUE dans la table de ``domain/modifiabilite``
    (geste CALEPINAGE, devis actif) — jamais recopiée ici ; s'y ajoutent les
    deux exclusions propres à l'écran 3D : un devis agricole ENVOYÉ (D-AGR-16 :
    brouillon, il se conçoit) et un devis multi-villa (une ligne ``groupe_index >= 1``). Ne borne pas la
    société : l'appelant passe un queryset déjà scopé. Présence ici ⇔
    ``contexte_conception_devis(...)['modifiable']``.
    """
    from django.db.models import Exists, OuterRef

    from .domain.modifiabilite import (
        CALEPINAGE, GESTES, STATUTS_CONCEPTION_AGRICOLE_FIGEE)
    from .models import Devis, LigneDevis
    return (qs.filter(is_active=True, statut__in=GESTES[CALEPINAGE])
            .exclude(mode_installation=Devis.ModeInstallation.AGRICOLE,
                     statut__in=STATUTS_CONCEPTION_AGRICOLE_FIGEE)
            .exclude(Exists(LigneDevis.objects.filter(
                devis=OuterRef('pk'), groupe_index__gte=1))))


def raison_lecture_seule_conception(devis):
    """ACAL373 — raison de lecture seule de la conception toiture (``''`` si
    modifiable) : UNE règle (``devis_concevables``, QJR636), les branches la
    NOMMENT. Lue par l'écran (``contexte_conception_devis``) ET par la porte
    d'écriture du calepinage (``verrou.verifier_ecriture_autorisee``)."""
    from .domain.modifiabilite import (
        CALEPINAGE, RAISON_CONCEPTION_MULTI_VILLA, conception_hors_statut,
        phrase_du_refus, verdict as _verdict)
    from .models import Devis
    if devis_concevables(Devis.objects.filter(pk=devis.pk)).exists():
        return ''
    if not _verdict(devis, CALEPINAGE)['modifiable']:
        return phrase_du_refus(devis, (
            'Devis « %s » : le calepinage n\'est plus modifiable. Utilisez '
            '« Réviser » pour en créer une nouvelle version.'
        ) % devis.get_statut_display())
    return conception_hors_statut(devis) or RAISON_CONCEPTION_MULTI_VILLA


# ── Passe-outre du directeur sur la conception (vague 2, 03/12/2026) ───────
# Les ponts de ``apps.calepinage`` vers la règle de ventes
# (``domain/modifiabilite``) : son verrou et sa resynchro les lisent, sa vue
# suit la trace. Aucun n'écrit de donnée métier ; la trace (une ligne au
# journal, une note au fil du devis) n'est écrite qu'à la réponse, si le geste
# a abouti.

def passe_outre_conception(devis):
    """``True`` quand le Directeur franchit le gel par statut de la
    conception de ce devis (en-tête, devis actif, pas multi-villa, vue qui
    suit la trace) — noté pour sa trace."""
    from .domain.modifiabilite import passe_outre_conception as _franchie
    return _franchie(devis)


def marques_refus_conception(devis):
    """Les clés ``passe_outre`` / ``passe_outre_effet`` à ajouter au refus
    d'une écriture de conception, ``{}`` hors Directeur ou hors gel."""
    from .domain.modifiabilite import marques_conception
    return marques_conception(devis)


def conception_franchissable(devis, user):
    """L'atelier s'ouvre-t-il à ``user`` sur ce devis figé ? ``True`` ssi son
    seul gel est un gel par statut (devis ACTIF accepté, refusé ou expiré, ou
    agricole envoyé ; jamais multi-villa) ET que ``user`` est Directeur — l'écran lit ce
    booléen, il ne redéduit jamais la règle."""
    if devis is None:
        return False
    from core import passe_outre
    from .domain.modifiabilite import (
        CALEPINAGE, conception_hors_statut, gel_du_geste)
    return bool(gel_du_geste(devis, CALEPINAGE) and passe_outre.est_directeur(user)
                and not conception_hors_statut(devis))


def suivre_passe_outre_conception(request):
    """La vue (son ``initial``) écrit à sa réponse la trace des passe-outre
    accordés : sans cet appel, aucun gel ne tombe."""
    from .domain.modifiabilite import suivre_passe_outre
    suivre_passe_outre(request)


def tracer_passe_outre_conception(request, reponse):
    """À la réponse (``finalize_response``) : la ligne « Passe-outre du
    directeur : … » de chaque devis franchi, seulement sur un 2xx — et jamais
    quand la réponse dit ``inchange`` (conception identique réenregistrée,
    resynchronisation sans écart) : rien n'a été modifié, rien n'est noté."""
    from .domain.modifiabilite import tracer_passe_outre_edition
    donnees = getattr(reponse, 'data', None)
    tracer_passe_outre_edition(
        request, reponse.status_code,
        rien_ecrit=isinstance(donnees, dict) and donnees.get('inchange') is True)


def contexte_conception_devis(devis, company):
    """PV17 — tout ce que l'écran de conception toiture doit savoir d'un devis.

    Rend ``None`` quand le devis appartient à une AUTRE société (l'appelant
    répond alors 404 — jamais d'oracle d'existence). Sinon un dict à la forme
    FIXE :

        {devis: {id, reference, statut, mode_installation, lead, client,
                 client_nom},
         geometrie: {source, roof_layout, pin, outline, contour_client},
         cible: {panneaux, kwc, panel_watt, scenario, batterie,
                 avertissements, bill_kwh},
         carte: {available, maptilerKey, mapboxToken},
         modifiable, raison_lecture_seule, avertissements}

    L-MAP (fondateur 26/08/2026 : « i want it visible on the map in the 3D
    layouter ») — ``geometrie.contour_client`` porte TOUJOURS le contour
    ORIGINAL dessiné par le client sur le tunnel public (``Lead.roof_outline``,
    tel quel, jamais recalculé), À PART de ``outline`` qui peut déjà être le
    contour COURANT du calepinage une fois le devis édité (``layout.get
    ('outline')``). Sans ce champ distinct, un devis déjà calepiné perdait
    toute trace de ce que le client avait réellement tracé. Liste vide (jamais
    ``None``) sans lead ou sans contour posé.

    CTX3D (25/08/2026) — ``cible`` décrit L'OPTION 1 (« sans batterie »), celle
    que l'écran dessine par défaut : son compte de panneaux ET son scénario
    viennent maintenant du MÊME sous-ensemble de lignes (avant, le scénario
    était lu sur tout le devis et pouvait annoncer « avec_batterie » au-dessus
    d'un compte de panneaux « sans »).

    UNE CLÉ SŒUR OPTIONNELLE, ``cible_avec`` (même forme que ``cible``, ses six
    clés PV16 — sans ``bill_kwh``, la consommation du client étant unique et
    déjà portée par ``cible``), décrit L'OPTION 2 d'un devis qui la sert
    réellement. Elle n'est présente QUE si les lignes peuvent livrer l'option
    « Avec batterie » — onduleur hybride ET batterie, le MÊME critère
    ``avec_ok`` que le moteur PDF, ``variantes_servables`` et
    ``dimensionnement_options`` (``services.option_avec_servable``) — et ABSENTE
    sinon : jamais une option que ce devis ne peut pas livrer. Un écran qui ne
    la lit pas est strictement inchangé (clé purement additive).

    ``geometrie.source`` vaut ``'devis'`` (le devis porte déjà un layout 3D),
    ``'lead'`` (repli sur l'épingle/le contour posés au diagnostic) ou
    ``'none'``. ``modifiable`` est faux — avec une raison FRANÇAISE dans
    ``raison_lecture_seule`` — pour un devis sorti du cycle d'édition
    (accepté/refusé/expiré), un devis agricole envoyé et un devis
    multi-villa. ``raison_lecture_seule`` vaut ``''`` quand le devis est
    modifiable, jamais ``None``.
    """
    from .services import cible_depuis_lignes, option_avec_servable

    if devis is None:
        return None
    # Garde société DÉFENSIVE (le queryset de l'appelant borne déjà) : un
    # superutilisateur sans société passe outre, comme partout ailleurs.
    company_id = getattr(company, 'id', None)
    if company_id is not None and devis.company_id != company_id:
        return None

    lead = getattr(devis, 'lead', None)
    # O4 (revue adversariale 26/08/2026, défense en profondeur) — un
    # `devis.lead` ne devrait JAMAIS appartenir à une AUTRE société que le
    # devis lui-même (la garde ci-dessus ne borne que `devis.company_id`),
    # mais si cet invariant était un jour rompu (bug ailleurs, migration de
    # données), aucun champ du lead (contour, GPS, téléphone, adresse…) ne
    # doit fuiter par cet endpoint : on le traite comme absent, exactement
    # le repli déjà utilisé partout ci-dessous (`if lead else None`).
    if lead is not None and company_id is not None \
            and getattr(lead, 'company_id', None) != company_id:
        lead = None

    # L-MAP (fondateur 26/08/2026) — le contour ORIGINAL du client, capturé
    # UNE FOIS pour toutes ici, AVANT toute logique de layout : `outline`
    # ci-dessous peut déjà être le contour COURANT du calepinage (celui du
    # layout, potentiellement édité par le commercial) ; `contour_client` ne
    # bouge JAMAIS avec lui. La validation (>= 3 sommets exploitables) est
    # déjà l'affaire de `traceToit.js` côté écran (MÊME fonction que la fiche
    # lead, PR #568) — on ne la refait pas ici, on transmet tel quel.
    contour_lead_brut = getattr(lead, 'roof_outline', None) if lead else None
    contour_client = contour_lead_brut if isinstance(contour_lead_brut, list) else []

    # ── Cible : ce que le devis DIT aujourd'hui (PV16) + la conso du lead ──
    cible = cible_depuis_lignes(devis)
    bill_kwh = getattr(lead, 'bill_kwh', None) if lead is not None else None
    try:
        cible['bill_kwh'] = float(bill_kwh) if bill_kwh is not None else None
    except (TypeError, ValueError):
        cible['bill_kwh'] = None

    # CTX3D — L'OPTION 2, quand ce devis la sert VRAIMENT. Sur un devis « Les
    # deux » les deux options n'ont ni le même champ ni le même scénario : la
    # cible seule ne pouvait en décrire qu'une, et l'écran n'avait aucun moyen
    # de savoir que l'autre existait. Critère = celui du moteur PDF (onduleur
    # hybride ET batterie dans le panier « avec »), jamais une option inventée.
    cible_avec = (cible_depuis_lignes(devis, variante='avec')
                  if option_avec_servable(devis) else None)

    # ── Géométrie : le layout du devis PRIME sur le repère du lead ──
    # QJR598 — LE repère toit du lead (crm.selectors.repere_toit) : le GPS
    # corrigé prime sur l'épingle du tunnel, sinon l'épingle, sinon le GPS.
    # ACAL250 — le drapeau ``contour_utilisable`` est PUBLIÉ, jamais jeté :
    # un contour où le repère ne tombe pas reste le calque ``contour_client``
    # mais n'ensemence aucun pan (``outline`` = []).
    from apps.crm.selectors import REPERE_SOURCE_GPS, repere_toit
    pin_lead, source_lead, contour_utilisable = (
        repere_toit(lead) if lead is not None else (None, None, False))
    source_repere = ('gps' if source_lead == REPERE_SOURCE_GPS
                     else 'roof_point' if source_lead else None)
    contour_graine = contour_client if contour_utilisable else []
    layout = devis.roof_layout if isinstance(devis.roof_layout, dict) else None
    # ACON80 (D-ACON-2) — un devis porté par une VARIANTE dessine SON document.
    from apps.calepinage.selectors import conception_du_devis
    variante = (conception_du_devis(devis.pk, company) or {}).get('variante')
    if variante is not None and isinstance(variante.roof_layout, dict):
        layout = variante.roof_layout
    if layout:
        source = 'devis'
        roof_layout = layout
        pin_brut = layout.get('pin')
        contour = layout.get('outline')
        pin = pin_brut if isinstance(pin_brut, dict) else None
        outline = contour if isinstance(contour, list) else []
        # ── AUTO-PIPELINE (ordre fondateur 26/08/2026) — LE TRACÉ DU CLIENT
        # NE DOIT JAMAIS SE PERDRE DERRIÈRE UN LAYOUT SANS GÉOMÉTRIE ──────────
        # Un devis peut porter un `roof_layout` qui ne décrit AUCUNE géométrie :
        # c'est le cas de tout devis AUTOMATIQUE d'avant ce lot (le layout de
        # `build_devis_auto` ne portait que `result`/`panelWatt`/`scenario`).
        # `outline` valait alors `[]` et `zones` était absent : côté écran,
        # `hydrateFromDevis` ne trouvait ni zone ni contour, retombait sur
        # l'épingle seule, et le commercial devait RE-DESSINER le toit pour voir
        # un seul panneau — alors que le tracé du client était là, juste à côté,
        # dessiné en calque passif (`contour_client`). C'était LA cause du
        # « le calepinage ne se fait pas tout seul ».
        #
        # Repli STRICTEMENT non destructif : il ne s'applique que si le layout
        # ne dit RIEN de la géométrie (ni `outline` exploitable, ni `zones`) —
        # un devis déjà calepiné garde son dessin, intact, en toutes
        # circonstances. Le contour rendu reste celui du CLIENT (`contour_client`,
        # `Lead.roof_outline` tel quel), jamais une géométrie inventée.
        if not outline and not (layout.get('zones') or layout.get('areas')):
            outline = contour_graine
    else:
        roof_layout = None
        pin = pin_lead
        outline = contour_graine
        source = 'lead' if (pin or contour_client) else 'none'
    # Un layout sans épingle centre quand même la carte sur le repère du lead
    # (n'écrit rien nulle part ; jamais une valeur inventée).
    if pin is None and pin_lead is not None:
        pin = pin_lead
        if source == 'none':
            source = 'lead'

    # ── Modifiable ? UNE raison de lecture seule (ACAL373), partagée avec la
    # porte d'écriture du calepinage ──
    raison = raison_lecture_seule_conception(devis)

    avertissements = list(cible['avertissements'])
    if source == 'none':
        avertissements.append(
            'Aucune géométrie de toiture connue pour ce devis : commencez par '
            'situer le bâtiment sur la carte.')

    client = getattr(devis, 'client', None)
    # PV23bis (fondateur 20/08/2026 : « link this 3D layouter to the quote »)
    # — l'outil 3D doit connaître le CLIENT du devis, pas seulement son nom :
    # téléphone, ville et adresse alimentent le formulaire du builder
    # (`hydrateFromDevis` sait déjà les lire) et le centrage de la carte quand
    # aucune géométrie n'existe. Client d'abord, repli sur le lead (même
    # priorité whatsapp > téléphone que le mode lead de l'écran) ; vide quand
    # personne ne le sait — jamais une valeur inventée.
    telephone = (getattr(client, 'telephone', '') or '').strip() if client else ''
    adresse = (getattr(client, 'adresse', '') or '').strip() if client else ''
    ville = ''  # crm.Client ne porte pas de ville — elle vient du lead.
    if lead is not None:
        telephone = telephone or (getattr(lead, 'whatsapp', '') or '').strip() \
            or (getattr(lead, 'telephone', '') or '').strip()
        adresse = adresse or (getattr(lead, 'adresse', '') or '').strip()
        ville = (getattr(lead, 'ville', '') or '').strip()
    contexte = {
        'devis': {
            'id': devis.pk,
            'reference': devis.reference,
            'statut': devis.statut,
            'mode_installation': devis.mode_installation or '',
            'lead': devis.lead_id,
            'client': devis.client_id,
            'client_nom': (getattr(client, 'nom', '') or '') if client else '',
            'client_telephone': telephone,
            'client_ville': ville,
            'client_adresse': adresse,
        },
        'geometrie': {
            'source': source,
            'roof_layout': roof_layout,
            'pin': pin,
            'outline': outline,
            'contour_client': contour_client,
            'contour_utilisable': bool(contour_utilisable),
            'source_repere': source_repere,
        },
        'cible': cible,
        'carte': config_carte(),
        'modifiable': not raison,
        'raison_lecture_seule': raison,
        'avertissements': avertissements,
        # CALX104/CALX403 câblage — les DEUX sections de réglages société que
        # l'atelier 3D consomme (`reglagesAtelier`) : les gabarits d'obstacle
        # (`zones_types`) et la largeur d'allée / le retrait de rive
        # (`degagements`). Les modes lead et calepinage les lisent sur
        # ``GET /api/django/calepinage/parametres/`` ; le mode DEVIS, lui, tient
        # la garantie testée « un seul appel : rien n'est complété par une
        # requête annexe », donc elles voyagent ICI.
        #
        # Servies TELLES QUELLES, par le selector de l'app propriétaire (jamais
        # ses modèles — frontière cross-app). ÉQUIVALENCE : une société qui n'a
        # rien réglé reçoit ``{}`` pour chacune, donc aucun gabarit proposé et
        # aucune largeur préremplie : l'atelier d'aujourd'hui exactement.
        **_reglages_atelier(company),
    }
    # CTX3D — clé OPTIONNELLE : présente seulement quand l'option 2 est
    # réellement servable. Absente (et non ``None``) sinon : un écran qui teste
    # sa présence sait alors qu'il n'y a rien à proposer, sans avoir à
    # distinguer « pas d'option » de « option vide ».
    if cible_avec is not None:
        contexte['cible_avec'] = cible_avec
    return contexte


def logo_entete_html(uri, *, variante='clair', role='entete', alt='logo'):
    """ACHT112 — le logo société en en-tête d'un document hors devis (rapport
    énergie du chantier, actes du dossier contractuel) : MÊME module image que
    les devis (rognage, détourage, bloc et taille du rôle), par la porte
    cross-app de ventes — jamais un import du moteur de devis depuis une autre
    app (CAL195). ``variante`` : ``clair`` sur fond clair, ``sombre`` sur un
    en-tête bleu nuit (encre sombre passée en blanc, comme la couverture du
    devis) ; ``role`` : un emplacement de ``quote_engine.logo.CAPITALE_MM``.
    ``None`` si l'image n'est pas un raster lisible (SVG, corrompu) :
    l'appelant garde son repli."""
    from .quote_engine import logo
    b64 = logo.societe_b64(uri, variante=variante) if uri else None
    if not b64:
        return None
    return logo.img_html(logo.pour_role(b64, role), role, alt=alt)


def logos_societe_html(company, roles=('entete',), *, variante='clair',
                       alt='logo'):
    """« Un seul logo partout » (fondateur, 24/11/2026) — les balises du logo
    du DEVIS de la société ``company``, une par rôle demandé : ``{rôle:
    balise}``. Le logo est celui du profil (``CompanyProfile.logo_key``), lu
    UNE fois en data URI par le contexte des PDF, puis rendu par
    ``logo_entete_html`` (même module image que les devis). Porte cross-app
    des documents du calepinage, qui n'importent jamais le moteur (règle
    n° 4). Chaque balise vaut ``''`` sans société, sans logo ou sur toute
    erreur — journalisée, jamais levée : un logo ne fait jamais tomber une
    pièce."""
    vide = {role: '' for role in roles}
    if company is None:
        return vide
    try:
        from apps.parametres.models import CompanyProfile

        from .utils.pdf import _company_context

        # Lecture PURE : ``_company_context`` passe par ``CompanyProfile.get``
        # qui CRÉE le profil absent (défauts, dont le fuseau du site) — lire
        # un logo ne doit rien écrire ; sans profil, il n'y a pas de logo.
        if not CompanyProfile.objects.filter(company=company).exists():
            return vide
        uri = (_company_context(company) or {}).get('logo_uri')
        return {role: logo_entete_html(uri, variante=variante, role=role,
                                       alt=alt) or '' for role in roles}
    except Exception:  # un logo ne fait jamais tomber une pièce
        logger.warning("logos societe : échec ignoré, pièce sans logo",
                       exc_info=True)
        return vide


def poids_solaires_mensuels():
    """AMON29 / règle #4 — profil mensuel de production imprimé au devis
    (``MOROCCO_SOLAR_MONTHLY_WEIGHTS``, somme = 1), lu par le monitoring sans
    importer le moteur hors d'``apps.ventes``."""
    from .quote_engine.constants import MOROCCO_SOLAR_MONTHLY_WEIGHTS
    return MOROCCO_SOLAR_MONTHLY_WEIGHTS


def plafond_injection_loi_8221():
    """ACAL783 — le plafond légal d'injection de la loi 82-21 (art. 12) et la
    mention « aucune revente en basse tension », lus de la constante du moteur
    C&I : le calepinage n'en recopie aucune valeur."""
    from .quote_engine.constants_82_21 import (
        MENTION_BT, PLAFOND_INJECTION_PCT, PLAFOND_INJECTION_SOURCE,
    )
    return {'pct': PLAFOND_INJECTION_PCT, 'source': PLAFOND_INJECTION_SOURCE,
            'mention_bt': MENTION_BT}


def forme_horaire_du_lead(lead):
    """ACAL1967 — la forme horaire de consommation que le DEVIS prend pour ce
    lead : la silhouette 24 h (somme = 1) de sa présence en journée
    (``crm.Lead.occupation_jour``), PRÉSENCE par défaut (décision fondateur D4
    du 29/08/2026) — le même traducteur (``occupation_du_lead``) et la même
    silhouette que le moteur de devis, jamais une seconde règle.

    Rend ``{forme, occupation, libelle, suppose, reponse}`` : ``suppose`` vrai
    quand l'occupation est un défaut appliqué (le champ ``occupation_jour`` n'a
    pas de réponse), ``reponse`` la valeur brute du champ ; ``None`` si la
    silhouette n'est pas lisible. Lecture pure."""
    from . import courbes_journalieres as cj

    drapeau, source = cj.occupation_du_lead(lead)
    forme = cj.silhouette_occupation(drapeau)
    if forme is None:
        return None
    libelles = {cj.OCCUPATION_PRESENCE: 'présence en journée',
                cj.OCCUPATION_ABSENCE: 'absence en journée',
                cj.OCCUPATION_PARTIELLE: 'présence partielle en journée'}
    return {'forme': list(forme), 'occupation': drapeau,
            'libelle': libelles.get(drapeau, drapeau),
            'suppose': cj.profil_suppose(source),
            'reponse': str(getattr(lead, 'occupation_jour', '') or '')}


def conso_kwh_du_lead(lead, company):
    """Critique M, B3 (ACAL1608) — les douze kWh mensuels que le DEVIS prend pour ce
    lead, ``(kwh_mensuels | None, source, detail)`` : la règle CAD166 (kWh mensuel
    déclaré AVANT les factures, barème de la société), jamais une seconde règle
    (``domain.entrees.conso_kwh_du_lead``). ``source`` vaut ``'kwh_mensuel_saisi'``
    quand le kWh déclaré l'emporte. Lecture pure."""
    from .domain.entrees import conso_kwh_du_lead as conso

    return conso(lead, company)


def marche_du_lead(lead):
    """ACAL1608 (R100) — le marché du lead tel que l'étape Panneaux et le devis le lisent
    (``conception.entrees.marche_du_lead`` : vide ⇒ résidentiel), jamais une seconde règle.
    ``ValueError`` pour un marché inconnu du moteur. Lecture pure."""
    from .conception.entrees import marche_du_lead as marche

    return marche(lead)


def devis_suit_les_designations(devis):
    """Relecture D-ACAL-148 round 4 — le devis est-il NÉ sous la règle des désignations (il porte le
    marqueur privé de sa création depuis un calepinage) ? Lecture seule, lue par l'aperçu du calepinage."""
    from .domain.creation_calepinage import suit_les_designations

    return suit_les_designations(devis)


def phase_saisie_du_lead(company, lead_id):
    """Lot 41 — la phase des « Saisies électriques » du calepinage ouvert du lead (sélecteur du
    calepinage) ; ``None`` sans saisie. Lue quand la fiche ne dit pas son raccordement."""
    from apps.calepinage.selectors_devis import phase_saisie_du_lead as lue

    return lue(company, lead_id)


def option_du_devis_pour_la_pose(company, lead_id, layout):
    """Rejeu 29 — l'option (``'sans'``, ``'avec'`` ou ``'les_deux'``) que « Générer le devis » compose pour
    ``layout`` : la MÊME lecture que la création (``geometrie.scenario_du_layout``) ; une pose sans choix
    d'option (``geometrie.scenario_ambigu``) lit le lead (D-ACAL-109, M2), relu dans ce seul cas."""
    from apps.ventes.domain.geometrie import scenario_ambigu, scenario_du_layout

    layout = layout if isinstance(layout, dict) else {}
    lead = None
    if lead_id and scenario_ambigu(layout):
        from apps.crm.selectors import get_company_lead

        lead = get_company_lead(company, lead_id, avec_corbeille=True)
    return scenario_du_layout(layout, lead=lead, company=company)


#: Rejeu 29 (d) — LA raison d'un onduleur triphasé plus gros que la pose, servie à l'étape Électrique et à
#: l'aperçu du devis (une seule phrase, une seule source) : L-TRI, jamais un monophasé chez un client triphasé.
MESSAGE_TRIPHASE_SANS_PLUS_PETIT = ('Client triphasé : aucun onduleur triphasé de moins de %s kW n’est au catalogue '
                                    'avec un prix, d’où %s kW pour %s kWc de panneaux (un onduleur monophasé ne se '
                                    'raccorde pas à un compteur triphasé).')


def _nombre_fr(valeur):
    return ('%g' % round(float(valeur), 2)).replace('.', ',')


def raison_calibre_onduleur(company, lead_id, onduleur_id, kwc, nom=None):
    """Rejeu 29 (d) — :data:`MESSAGE_TRIPHASE_SANS_PLUS_PETIT` quand l'onduleur ``onduleur_id`` (``nom`` : sa
    désignation déjà lue, aucune requête tant qu'elle ne dit pas un triphasé plus puissant que la pose) est un
    triphasé (``compatibilites.est_triphase_produit``, le juge de la composition) plus puissant que la pose
    (``kwc``, lu sur ses fiches), que le client est triphasé (la phase de
    la composition : ``taille.phase_et_isolement_pour_composer``) et qu'AUCUN onduleur triphasé tarifé de sa
    famille n'est plus petit ; sinon ``None`` (jamais une raison supposée). Lecture seule."""
    from apps.crm.selectors import get_company_lead
    from apps.stock.selectors import get_produit_scoped, produits_qs
    from apps.ventes.compatibilites import PHASE_TRI, est_triphase_produit
    from apps.ventes.domain.catalogue import _has_price, _parse_kw, classer_produit
    from apps.ventes.domain.taille import phase_et_isolement_pour_composer

    def calibre(texte):
        kw = _parse_kw(texte or '')
        return kw if kw and isinstance(kwc, (int, float)) and 0 < kwc < kw else None

    if onduleur_id in (None, '') or not lead_id or (nom is not None and calibre(nom) is None):
        return None
    try:
        onduleur = get_produit_scoped(company, int(onduleur_id))
    except (TypeError, ValueError):
        return None
    nom = getattr(onduleur, 'nom', None) or ''
    kw = calibre(nom) if onduleur is not None and est_triphase_produit(onduleur) else None
    lead = get_company_lead(company, lead_id, avec_corbeille=True) if kw else None
    if lead is None or phase_et_isolement_pour_composer(lead)[0] != PHASE_TRI:
        return None
    famille = classer_produit(nom)
    if any(classer_produit(p.nom) == famille and est_triphase_produit(p) and (_parse_kw(p.nom) or kw) < kw
           and _has_price(p) for p in produits_qs(company).exclude(pk=int(onduleur_id))):
        return None
    return MESSAGE_TRIPHASE_SANS_PLUS_PETIT % (_nombre_fr(kw), _nombre_fr(kw), _nombre_fr(kwc))


def onduleurs_au_raccordement_du_lead(company, lead_id, produits):
    """Lot 67 — L-TRI (24/08/2026) hors composition : les onduleurs ``produits`` que la composition garderait
    pour le client du lead (``composition._vivier_onduleurs_par_phase``, LA règle : jamais un monophasé chez
    un triphasé), sur la phase de la composition (``taille.phase_et_isolement_pour_composer`` : fiche, saisie
    du calepinage, triphasé supposé d'un C&I — D-ACAL-93). Rend ``(produits gardés, phase)`` ; sans lead ni
    phase : ``(produits, None)``. Lecture seule."""
    from apps.crm.selectors import get_company_lead
    from apps.ventes.domain.composition import _vivier_onduleurs_par_phase
    from apps.ventes.domain.taille import phase_et_isolement_pour_composer

    produits = list(produits or [])
    lead = get_company_lead(company, lead_id, avec_corbeille=True) if lead_id and produits else None
    phase = phase_et_isolement_pour_composer(lead)[0] if lead is not None else None
    return _vivier_onduleurs_par_phase(produits, phase)[0], phase


def empreintes_du_materiel():
    """Lot 69 — ``(marques épinglées, vivier onduleurs et batteries, lead, catalogue entier)`` : les empreintes de
    ce que la composition lit pour choisir le matériel (``domain.catalogue``, ``domain.taille``,
    ``conception.societe``), rendues au calepinage
    par cette porte. Lecture seule, résolues à l'appel."""
    from .conception.societe import empreinte_catalogue
    from .domain.catalogue import empreinte_des_marques_preferees, empreinte_du_vivier_onduleurs_batteries
    from .domain.taille import empreinte_du_lead_pour_le_materiel

    return (empreinte_des_marques_preferees, empreinte_du_vivier_onduleurs_batteries,
            empreinte_du_lead_pour_le_materiel, empreinte_catalogue)


def conception_du_devis(devis_pk, company):
    """La conception liée au devis, lue chez le calepinage (porte de lecture de ``ventes``)."""
    from apps.calepinage import selectors
    return selectors.conception_du_devis(devis_pk, company)
