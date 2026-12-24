"""CAL24/CAL25 — le pont calepinage → devis, SANS doubler le chemin canonique.

Ce module n'écrit AUCUNE ligne de devis et ne produit AUCUN PDF (règle #4 : le
moteur de devis ne fait que rendre). Il appelle les services VENTES qui font
déjà ce travail, et il rattache le devis au calepinage :

* ``apps.ventes.services.build_devis_from_layout`` — la création (composition,
  études, référence anti-collision) ;
* ``apps.ventes.services.sync_devis_from_layout`` — la resynchronisation
  CHIRURGICALE (prix négociés, remises, sections et notes PRÉSERVÉS) ;
* ``apps.ventes.selectors.devis_brouillon_pour_layout`` — la dédup QJ17
  (``lead`` + ``layout_hash``) ;
* ``services.liens.lier_devis`` — le rattachement, côté calepinage.

LES REFUS DU SERVEUR VENTES SE PROPAGENT TELS QUELS. Un pré-vol de composition
qui rend 422 garde SES messages, et un devis émis qui rend 409 garde son
``revision_possible`` — ni traduits, ni adoucis, ni renumérotés. Deux façons de
dire le même refus, c'est un utilisateur qui apprend deux règles différentes
pour un seul comportement.
"""
from __future__ import annotations

import logging

from .devis_apercu import sans_onduleur_du_devis

logger = logging.getLogger(__name__)


class DevisRefuse(ValueError):
    """Refus métier, avec le statut HTTP que la vue doit rendre TEL QUEL."""

    def __init__(self, message, *, champ='', statut=400, donnees=None):
        super().__init__(message)
        self.champ = champ
        self.statut = statut
        #: La charge utile du serveur ventes, à propager MOT POUR MOT.
        self.donnees = donnees or {}


def _exiger_layout(calepinage):
    if calepinage is None or not getattr(calepinage, 'pk', None):
        raise DevisRefuse("Ce calepinage n'est pas enregistré.",
                          champ='calepinage')
    layout = getattr(calepinage, 'roof_layout', None)
    if not isinstance(layout, dict) or not layout:
        raise DevisRefuse(
            "Dessinez d'abord la toiture : sans conception, il n'y a rien à "
            "chiffrer.", champ='roof_layout')
    return layout


def _refuser_pans_superposes(porteur):
    """P102-01 — le point bloquant ``pans_superposes`` de « Prêt à envoyer ? » refuse aussi le devis (409
    ``roof_layout``) : les mêmes panneaux seraient chiffrés deux fois. Même contrôle, même phrase, aucune
    dérogation. ``porteur`` : le calepinage ou la variante dont le document est chiffré."""
    from .pret_a_envoyer import controle_pans_superposes

    controle = controle_pans_superposes(porteur)
    if controle['etat'] != 'bloquant':
        return
    raison = f"{controle['cause']}. {controle['geste']}."
    raise DevisRefuse(raison, champ='roof_layout', statut=409,
                      donnees={'roof_layout': [raison]})


def _layout_des_surfaces(layout, cles):
    """ACAL968 (D-ACAL-37) — la COPIE du document limitée aux surfaces
    COCHÉES (``cles`` de ``surfaces_chiffrables``) ; ``None`` ou tout coché ⇒
    le document lui-même. Vide, non-liste ou clé inconnue ⇒ 400 nommant
    ``surfaces_chiffrees``. Une zone retirée retire aussi le ``result``
    racine ; la sélection est écrite dans ``choixConception.surfacesChiffrees``."""
    import copy

    from ..serializers import surfaces_chiffrables

    if cles is None:
        return layout
    surfaces = surfaces_chiffrables(layout)
    connues = [s['cle'] for s in surfaces]
    if (not isinstance(cles, list) or not cles
            or any(not isinstance(c, str) or c not in connues for c in cles)):
        message = ("Cochez au moins une surface du calepinage parmi : %s."
                   % (', '.join(s['libelle'] for s in surfaces) or 'aucune surface posée'))
        raise DevisRefuse(message, champ='surfaces_chiffrees',
                          donnees={'surfaces_chiffrees': [message]})
    if set(cles) == set(connues):
        return layout
    copie = copy.deepcopy(layout)
    cle_zones = next((k for k in ('zones', 'areas', 'pans') if copie.get(k)), None)
    for cle_liste, prefixe in ((cle_zones, 'zone'), ('poseSurfaces', 'surface')):
        if not cle_liste or not isinstance(copie.get(cle_liste), list):
            continue
        gardees = []
        for index, element in enumerate(copie[cle_liste]):
            cle = (str(element.get('id') or '%s-%d' % (prefixe, index + 1))
                   if isinstance(element, dict) else None)
            if cle in connues and cle not in cles:
                if prefixe == 'zone':
                    copie.pop('result', None)
                continue
            if isinstance(element, dict) and not element.get('id'):
                element['id'] = cle  # la clé reste stable après retrait
            gardees.append(element)
        copie[cle_liste] = gardees
    choix = copie.get('choixConception')
    copie['choixConception'] = {**(choix if isinstance(choix, dict) else {}),
                                'surfacesChiffrees': list(cles)}
    return copie


def empreinte_des_surfaces(layout, cles):
    """ACAL968 — l'empreinte imprimée de LA copie que chiffrerait la sélection
    ``cles`` (même :func:`_layout_des_surfaces` que la création) ; ``''``
    quand la sélection ne s'applique plus (surface retirée du document)."""
    from apps.ventes.services import layout_hash

    try:
        return layout_hash(_layout_des_surfaces(layout, cles)) or ''
    except DevisRefuse:
        return ''


def _selection_du_devis(devis, porteur):
    """ACAL968 — la sélection écrite au devis (``roof_layout``), ou ``None`` ;
    ACAL1249 : lue contre le document de ``porteur`` (pan existant ignoré)."""
    from apps.ventes.selectors_calepinage import selection_lue_du_devis

    return selection_lue_du_devis(devis, porteur)


def _lead_et_client(calepinage):
    """Le lead ET le client du calepinage, résolus CÔTÉ SERVEUR.

    Jamais lus d'un corps de requête : ce sont ceux que le calepinage porte.
    Les lectures crm passent par ``apps.crm.selectors``.
    """
    from apps.crm.selectors import get_company_client, get_company_lead

    company = getattr(calepinage, 'company', None)
    lead = get_company_lead(company, getattr(calepinage, 'lead_id', None),
                            avec_corbeille=True)
    if lead is not None and getattr(lead, 'is_deleted', False):
        # ACAL178 — un lead à la corbeille n'est PAS « jamais rattaché » :
        # refus nommé, aucun devis créé.
        nom = ' '.join(p for p in [getattr(lead, 'nom', ''),
                                   getattr(lead, 'prenom', '') or '']
                       if p).strip() or f'Lead #{lead.pk}'
        raise DevisRefuse(
            f"Le lead #{lead.pk} « {nom} » est à la corbeille : restaurez-le "
            "avant de générer le devis.", champ='lead')
    client = get_company_client(company, getattr(calepinage, 'client_id',
                                                 None))
    if lead is None and client is None:
        raise DevisRefuse(
            "Ce calepinage n'est rattaché ni à un lead ni à un client : "
            "impossible de savoir pour qui chiffrer.", champ='client')
    return lead, client


def _refuser_lead_agricole(lead):
    """ACAL89 — 422 ``{type_installation}`` pour un lead agricole ; ACON90 :
    le message est LA constante du constructeur partagé (ventes)."""
    if lead is not None and getattr(lead, 'type_installation', '') == 'agricole':
        from apps.ventes.services import MESSAGE_LEAD_AGRICOLE

        raise DevisRefuse(MESSAGE_LEAD_AGRICOLE, champ='type_installation',
                          statut=422)


#: D-ACAL-276 (ACAL1239) — le refus de « Générer le devis » tant que la pose se simule.
MESSAGE_DEVIS_ATTEND_LA_SIMULATION = ('La simulation de la pose est en cours : le devis sera généré '
                                      'avec son chiffre dès qu’elle est finie.')

#: ACAL2090 (D-ACAL-276) — une pose posée qui ne peut pas être simulée : ce qui manque et où.
MESSAGE_POSE_INCOMPLETE = 'La pose ne peut pas être simulée : le devis attend son chiffre. Il manque : {manques}'


def _ou_le_renseigner(ligne):
    """ACAL2090 — l'étape où se renseigne un manque (``{champ, cible}`` de ``manquants_de_simulation``)."""
    champ, cible = ligne.get('champ') or '', ligne.get('cible') or {}
    etape = {'toit': 'Toit', 'panneaux': 'Panneaux'}.get(cible.get('etape'))
    if champ.startswith('parametres.'):
        return 'dans les Réglages, section Simulation'
    if etape:
        return f'à l’étape {etape}'
    if champ == 'site.pin':
        return 'sur la carte de l’atelier'
    return 'à l’étape Électrique'


def _refuser_la_pose_incomplete(manquants):
    """ACAL2090 — une pose PORTANT des modules mais impossible à simuler (mode météo, onduleur…) :
    le refus dit chaque manque et son étape, jamais un chiffre supposé. Rien de posé (ligne
    ``plans`` qui mène au Toit ou aux Panneaux) : le pré-vol de composition parle, pas cette garde."""
    if not manquants or any(ligne.get('champ') == 'plans' and (ligne.get('cible') or {}).get('etape')
                            for ligne in manquants):
        return
    detail = MESSAGE_POSE_INCOMPLETE.format(manques=' '.join(
        f"{(ligne.get('motif') or '').rstrip('. ')} ({_ou_le_renseigner(ligne)})." for ligne in manquants))
    raise DevisRefuse(detail, champ='calepinage', statut=409, donnees={
        'detail': detail, 'code': 'pose_incomplete', 'champ': manquants[0].get('champ') or 'calepinage',
        'manquants': manquants})


def _rien_de_neuf_a_chiffrer(calepinage):
    """ACAL2112 — des panneaux posés, TOUS sur des pans « Modules déjà en place » : il n'y a rien à
    simuler pour un devis, et c'est le pré-vol de composition qui dit la vraie raison (le pan à décocher)."""
    from apps.ventes.services import refus_tout_deja_en_place

    return refus_tout_deja_en_place(calepinage.roof_layout) is not None


def _attendre_la_pose_simulee(calepinage, user):
    """ACAL1239 — une pose complète pas encore simulée : le devis figerait la
    production de la ville, que l'atelier contredit dès la pose simulée. La
    simulation part (LA décision du bouton) et la génération est refusée en
    clair, comme le devis automatique (``SimulationEnCours``, 409).

    Jamais refusée sans issue : un travail du moteur déjà rangé pour ce
    calepinage (``_ranger_le_travail_du_moteur``) et plus aucune relance en
    file ni en cours ⇒ le moteur a déjà rendu ce qu'il rendra pour cette pose,
    attendre n'apporte rien et la génération passe (relance ratée comprise).
    D-ACAL-276 — la phrase dit ce que fait l'écran : il relance la génération
    seul (``BoutonDevis.jsx``) tant que la réponse est ``simulation_en_cours``.
    ACAL2090 — une pose incomplète est refusée en disant ce qui manque et l'étape
    (:func:`_refuser_la_pose_incomplete`) ; un dossier d'appel d'offres (hors moteur,
    ``par_le_moteur`` faux) n'attend aucune simulation : il n'est jamais bloqué ici."""
    from core import cache as cache_tenant

    from .layout import jeton_de_la_relance_du_moteur
    from .simulation_auto import (
        ETAT_EN_FILE, ETAT_INCOMPLETE, ETAT_LANCEE, _cle_marqueur, lancer_simulation_automatique,
        par_le_moteur, simuler_sans_attendre_la_file)

    if not par_le_moteur(calepinage) or _rien_de_neuf_a_chiffrer(calepinage):
        return
    deja_servi = (cache_tenant.get(calepinage.company_id, _cle_marqueur(calepinage)) is not None
                  and jeton_de_la_relance_du_moteur(calepinage) is None)
    lancee = lancer_simulation_automatique(calepinage, user=user)
    if lancee['etat'] == ETAT_INCOMPLETE:
        _refuser_la_pose_incomplete(lancee.get('manquants'))
    if lancee['etat'] in (ETAT_LANCEE, ETAT_EN_FILE) and not deja_servi:
        simuler_sans_attendre_la_file(calepinage, user=user)  # lot 40 (rejeu 8) : jamais derrière la masse
        raise DevisRefuse(MESSAGE_DEVIS_ATTEND_LA_SIMULATION, champ='calepinage',
                          statut=409, donnees={
                              'detail': MESSAGE_DEVIS_ATTEND_LA_SIMULATION,
                              'code': 'simulation_en_cours',
                              'champ': 'calepinage'})


def _refuser_autre_marche(devis, lead):
    """ACON90 (D-ACON-1) — 409 ``{devis}`` : la dédup ne rend jamais un
    brouillon d'un autre marché que celui du lead."""
    from apps.ventes.selectors_calepinage import refus_marche_du_brouillon

    motif = refus_marche_du_brouillon(devis, lead)
    if motif:
        raise DevisRefuse(motif, champ='devis', statut=409)


def lit_les_devis(user):
    """Lot 8 (D-ACAL-106) — LA garde de lecture d'un devis (``apps.ventes.selectors_assistant.
    lit_les_devis``), passée par ce module déjà importateur de ventes (cliquet
    ``test_imports_croises_ventes``)."""
    from apps.ventes.selectors_assistant import lit_les_devis as garde

    return garde(user)


def avertissements_sans_montant(avertissements):
    """Revue du 26/11 (D-ACAL-106/165) — les avertissements d'une resynchronisation sans montant de vente
    (``apps.ventes.services.avertissements_sans_montant``), passés par ce module déjà importateur de
    ventes (cliquet ``test_imports_croises_ventes``)."""
    from apps.ventes.services import avertissements_sans_montant as sans_montant

    return sans_montant(avertissements)


def _apercu_de_ventes(devis, layout, user, designations):
    """ACAL1320 — la resynchronisation jouée puis annulée par ventes (``apercu_de_resynchronisation``) et
    son refus de statut (``SyncLayoutError``), passés par ce module (même cliquet)."""
    from apps.ventes.services import SyncLayoutError, apercu_de_resynchronisation

    try:
        return apercu_de_resynchronisation(devis, layout, user, designations=designations), None
    except SyncLayoutError as refus:
        return None, refus


def devis_suit_les_designations(devis):
    """Relecture D-ACAL-148 round 4 — le devis est-il né sous la règle des désignations
    (``apps.ventes.selectors_calepinage.devis_suit_les_designations``) ? Même cliquet."""
    from apps.ventes.selectors_calepinage import devis_suit_les_designations as suit

    return suit(devis)


def _refus_deja_rattache(lie):
    """ACAL89 — 409 NOMMÉ ``{detail, devis, reference, revision_possible}``.

    Le calepinage est déjà lié à un devis qu'on ne peut pas réutiliser
    (brouillon d'une autre empreinte, ou devis non brouillon) : aucun devis
    n'est créé et ``calepinage.devis`` ne bouge pas. ``revision_possible`` est
    LU sur ventes (``devis_modifiabilite``), jamais recalculé ici.
    """
    from apps.ventes.selectors import devis_modifiabilite

    reference = lie.reference or f'#{lie.pk}'
    try:
        libelle_statut = lie.get_statut_display()
    except Exception:  # un libellé manquant n'empêche pas le refus
        logger.warning("refus deja rattache : échec ignoré, comportement dégradé", exc_info=True)
        libelle_statut = lie.statut
    message = (f"Ce calepinage est déjà rattaché au devis {reference} "
               f"({libelle_statut}) : utilisez « Resynchroniser le devis ».")
    try:
        revision_possible = bool(
            devis_modifiabilite(lie).get('revision_possible'))
    except Exception:  # verdict illisible : jamais un 500
        logger.warning("refus deja rattache : échec ignoré, comportement dégradé", exc_info=True)
        revision_possible = False
    return DevisRefuse(message, champ='devis', statut=409, donnees={
        'detail': message, 'devis': lie.pk, 'reference': lie.reference,
        'revision_possible': revision_possible,
    })


def _empreinte_generee(calepinage, layout):
    """ACAL968 — l'empreinte du document que « Générer » chiffre (celle du calepinage quand il
    chiffre tout, sinon celle de la copie des surfaces cochées)."""
    from apps.ventes.services import layout_hash

    return (calepinage.layout_hash if layout is calepinage.roof_layout else None) or layout_hash(layout)


def _brouillon_rendu(calepinage, company, lead, empreinte, *, lie=None):
    """Lane E9b — le brouillon que « Générer le devis » RENDRAIT au lieu d'en composer un : le
    devis lié actif encore brouillon à la même empreinte (ACAL33), sinon le brouillon
    réutilisable du lead (ACAL89) ; ``None`` sinon. Lecture seule ; ``lie`` : le lien déjà lu."""
    lie = lie if lie is not None else _devis_lie_actif(calepinage)
    if lie is not None:
        return lie if lie.statut == 'brouillon' and (lie.layout_hash or '') == (empreinte or '') else None
    return _brouillon_reutilisable(company, lead, empreinte, calepinage) if lead is not None else None


#: Lot 8 (B1) — les issues de « Générer le devis », dans l'ordre où ``_generer_sous_verrou`` les tranche.
ISSUE_RENDU, ISSUE_DEJA_RATTACHE, ISSUE_BROUILLON_LIBRE, ISSUE_COMPOSER = (
    'rendu', 'deja_rattache', 'brouillon_libre', 'composer')


def _ordre_de_generation(lie, rendu, libres_lus):
    """Lot 8 (B1) — ``(issue, objet)`` : L'ORDRE des décisions de « Générer », partagé par la
    génération et l'aperçu. Lié actif d'abord (rendu s'il est ce brouillon, sinon 409 « déjà
    rattaché ») ; puis le brouillon rendu ; puis les brouillons libres du lead (question R2-22,
    ``libres_lus()`` lu seulement à ce rang) ; sinon composer. Pur : n'écrit ni ne lit rien."""
    if lie is not None:
        return (ISSUE_RENDU, lie) if rendu is not None else (ISSUE_DEJA_RATTACHE, lie)
    if rendu is not None:
        return ISSUE_RENDU, rendu
    libres = libres_lus()
    return (ISSUE_BROUILLON_LIBRE, libres) if libres else (ISSUE_COMPOSER, None)


def _onduleur_designe(calepinage):
    """D-ACAL-148 — ``{'produit_id', 'nombre'}`` de l'onduleur désigné à l'étape Électrique
    (``electrique.entree_stockee``), ``None`` sans désignation. Lu par la génération ET l'aperçu :
    ``ventes`` décide seul s'il est chiffré (catalogue, prix, forme du devis)."""
    from .electrique import entree_stockee
    from .onduleurs_minimum import nombre_saisi, onduleur_calcule_au_nombre_saisi
    from .variantes import onduleur_designe_a_la_main

    entree = entree_stockee(calepinage)
    if entree.get('onduleur_produit') in (None, ''):  # lot 74 : un nombre saisi seul va au devis
        return onduleur_calcule_au_nombre_saisi(calepinage, entree)
    # D-ACAL-205 (fondateur, 05/12/2026, « Celui de la copie s'il convient ») — un onduleur « repris de
    # l'original » (copie, ACAL1253) est proposé COMME une désignation quand il convient à la pose de la
    # copie ; sinon la composition choisit le sien (l'aperçu dit pourquoi : ``devis_apercu._ecarts_repris``).
    repris = not onduleur_designe_a_la_main(calepinage)
    if repris and raison_onduleur_repris_inadapte(calepinage) is not None:
        return None  # le nombre venait avec l'onduleur écarté
    # Critique lot 21-e (C3) — ``repris`` : les phrases de ``ventes`` le disent « repris de l'original ».
    marque = {'repris': True} if repris else {}
    entier, illisible = nombre_saisi(entree)
    if entier is None and not illisible:  # aucun nombre accepté : celui que le SCHÉMA dessine
        entier = _nombre_du_schema(calepinage)
    return {'produit_id': entree['onduleur_produit'], 'nombre': entier, 'nombre_illisible': illisible, **marque}


#: D-ACAL-205 — les raisons pour lesquelles l'onduleur repris de l'original ne convient pas à la pose de
#: la copie (la phrase d'écart de l'aperçu les dit, ``devis_apercu._ecarts_repris``).
RAISON_REPRIS_HORS_CATALOGUE = ('il n’est plus au catalogue de la société (supprimé, archivé ou d’une '
                                'autre société)')
RAISON_REPRIS_NON_CONFORME = 'il ne convient pas à cette pose : %s'
RAISON_REPRIS_NON_EVALUE = ('sa conformité à cette pose n’est pas établie : le contrôle électrique de la '
                            'conception ne le dimensionne pas')


@sans_onduleur_du_devis()  # rejeu 33 : le repris est jugé LUI, jamais l'onduleur du devis
def raison_onduleur_repris_inadapte(calepinage):
    """D-ACAL-205 — ``None`` quand l'entrée ne porte pas d'onduleur repris valide
    (``variantes.onduleur_repris_valide``) ou quand il CONVIENT à la pose de la copie ; sinon la raison.

    « Convient » = le jugement que le produit applique déjà à l'onduleur de l'entrée, désigné à la main
    compris, aucun critère de plus : produit actif de la société (``equipements._produit_actif``, la
    relecture de l'onduleur de la conception courante), puis AUCUN bloquant de
    ``chaines.evaluer_onduleurs`` sur ``electrique.conception_du_calepinage`` — le ``conforme`` / ``motif``
    que sert le bloc ``electrique`` (``chaines.bloc_electrique``), motif repris tel quel. ACAL2052 (rejeu 26,
    D-ACAL-217) — puis le panneau de la pose s'y raccorde (:func:`_raccordement_refuse`) et le ratio DC/AC
    passe la règle du contrôle « Prêt à envoyer » (``configurations_onduleur._alerte_du_ratio`` : seuil bas
    de la société compris) ; pour une désignation DU VENDEUR, le ratio reste une alerte. Le reste (prix, famille,
    raccordement, nombre) est jugé par ``ventes`` comme pour toute désignation
    (``creation_calepinage.decision_onduleur_designe``), repli et phrase compris. Lecture seule."""
    from .equipements import _produit_actif
    from .variantes import onduleur_repris_valide

    repris = onduleur_repris_valide(getattr(calepinage, 'resultat', None))
    if repris is None:
        return None
    try:
        identifiant = int(repris.get('onduleur_produit'))
    except (TypeError, ValueError):
        return RAISON_REPRIS_HORS_CATALOGUE
    if _produit_actif(getattr(calepinage, 'company', None), identifiant, 'onduleur') is None:
        return RAISON_REPRIS_HORS_CATALOGUE
    from .chaines import evaluer_onduleurs
    from .configurations_onduleur import _alerte_du_ratio
    from .electrique import _reglages_electrique_societe, conception_du_calepinage

    try:
        conception, materiel, donnees = conception_du_calepinage(calepinage, entree={})[:3]  # hors mémoire de lecture
        reglages = _reglages_electrique_societe(calepinage)
        evaluation = evaluer_onduleurs(conception, reglages=reglages)
        if evaluation is None or not getattr(evaluation, 'nombre', None):
            return RAISON_REPRIS_NON_EVALUE
        bloquants = [str(b) for b in getattr(evaluation, 'bloquants', ()) or () if str(b).strip()]
        if bloquants:
            return RAISON_REPRIS_NON_CONFORME % ' ; '.join(bloquants)
        # ACAL2052 (rejeu 26, D-ACAL-217) — « convient » = ce que le reste du produit exige de CET onduleur :
        # le panneau s'y raccorde (verdicts bloquants de la pose, ceux qui bloquent la génération), et le
        # ratio DC/AC passe LA règle du contrôle « Prêt à envoyer » (sous le seuil bas réglé par la société, il
        # est « à régler » : 150 kW pour 5,68 kWc n'est pas repris en silence).
        raccorde = _raccordement_refuse(conception, materiel, reglages)
        if raccorde:
            return raccorde
        ratio = getattr(getattr(evaluation, 'ratio_dc_ac', None), 'valeur', None)
        refus_ratio = _alerte_du_ratio(calepinage, conception, donnees, evaluation, ratio, reglages)
    # Critique lot 21-e : comme le jumeau ``_nombre_du_schema``, l'aperçu ne tombe jamais (températures, données).
    except Exception:  # noqa: BLE001 — conception illisible : non évalué, repli annoncé (D-ENF22-BLE001)
        logger.warning('onduleur repris : conception illisible, non évalué', exc_info=True)
        return RAISON_REPRIS_NON_EVALUE
    return RAISON_REPRIS_NON_CONFORME % refus_ratio.rstrip('. ') if refus_ratio else None


#: ACAL2052 — le panneau de la pose ne se raccorde pas à l'onduleur repris (les mots de la note de l'aperçu,
#: ``devis_apercu.MESSAGE_DEVIS_PREND_REFUSE``).
RAISON_REPRIS_NON_RACCORDE = 'il ne se raccorde pas au panneau « %s » : %s'


def _raccordement_refuse(conception, materiel, reglages):
    """ACAL2052 — la raison de :data:`RAISON_REPRIS_NON_RACCORDE` quand un verdict BLOQUANT de la pose de la copie
    refuse le couple panneau / onduleur (``electrique._verdicts_electriques`` : Voc à froid, fenêtre MPPT vide, Isc
    publié dépassé — ce qui bloque aussi la génération du devis), sinon ``None``. Jugé sur les chaînes de CETTE
    pose, jamais sur une configuration supposée."""
    from .electrique import _verdicts_electriques

    from .pret_a_envoyer import _phrase_du_verdict

    # Même chemin que ``pose_pour_moteur`` : la phrase COURTE servie (``raison``), pas le détail long de
    # l'installateur ; une phrase par refus, commençant par une minuscule puisqu'elle suit « : ».
    refus = [str(_phrase_du_verdict(v, v.get('detail') or v.get('libelle') or '')).strip()
             for v in _verdicts_electriques(conception, reglages=reglages) or ()
             if v.get('bloquant') and v.get('conforme') is False and v.get('code') != 'ratio_dc_ac']
    refus = [r[:1].lower() + r[1:] for r in refus if r]
    if not refus:
        return None
    nom = ((materiel or {}).get('designations') or {}).get('module') or 'produit inconnu'
    return RAISON_REPRIS_NON_RACCORDE % (nom, ' ; '.join(r.rstrip('. ') for r in refus))


def _batterie_designee(calepinage):
    """D-ACAL-164 — ``{'produit_id', 'packs', 'packs_illisible'}`` de la batterie désignée à l'étape
    Électrique (``entree_stockee(...)['batterie']['produit']``, saisie D-ACAL-157), ``None`` sans
    désignation. Le nombre de packs saisi (entier ≥ 1) ; autre chose ⇒ ``packs_illisible``, jamais
    tronqué ; absent ⇒ ``None`` (``ventes`` le dit). Lu par la génération, l'aperçu et la resynchro."""
    from .electrique import entree_stockee

    batterie = entree_stockee(calepinage).get('batterie')
    if not isinstance(batterie, dict) or batterie.get('produit') in (None, ''):
        return None
    brut = batterie.get('packs')
    entier = (int(brut) if isinstance(brut, (int, float)) and not isinstance(brut, bool)
              and float(brut).is_integer() and brut >= 1 else None)
    return {'produit_id': batterie['produit'], 'packs': entier,
            'packs_illisible': brut not in (None, '') and entier is None}


def _nombre_du_schema(calepinage):
    """D-ACAL-148 (relecture, point 1) — le nombre d'onduleurs que le schéma du calepinage
    dessine (``chaines.evaluer_onduleurs`` sur ``electrique.conception_du_calepinage``, la source
    de la table d'affectation), ``None`` quand il n'est pas établi (fiche incomplète…)."""
    from .chaines import evaluer_onduleurs
    from .electrique import conception_du_calepinage

    try:
        evaluation = evaluer_onduleurs(conception_du_calepinage(calepinage)[0])
    except Exception:  # noqa: BLE001 — conception illisible : nombre non établi, repli annoncé (D-ENF22-BLE001)
        logger.warning('onduleur désigné : nombre du schéma illisible', exc_info=True)
        return None
    nombre = getattr(evaluation, 'nombre', None)
    return int(nombre) if isinstance(nombre, int) and nombre >= 1 else None


def _brouillon_reutilisable(company, lead, empreinte, calepinage):
    """ACAL89 — le brouillon de même empreinte, SEULEMENT s'il n'est lié à
    aucun AUTRE calepinage (la copie d'un calepinage ne vole jamais le devis
    de l'original — c'était le 500 de la porte PUB-10)."""
    from apps.ventes.selectors import devis_brouillon_pour_layout

    from ..selectors import calepinage_du_devis

    deja = devis_brouillon_pour_layout(company, lead.pk, empreinte)
    if deja is None:
        return None
    proprietaire = calepinage_du_devis(deja.pk, company)
    if proprietaire is not None and proprietaire.pk != calepinage.pk:
        return None
    return deja


def generer_devis(calepinage, *, user=None, taux_tva=None,
                  remise_globale=None, journal=None,
                  derogation_electrique=None, surfaces_chiffrees=None,
                  confirmer_taille=False, rattacher_devis=None,
                  creer_autre_devis=False, passe_outre_couple=None):
    """CAL24 — crée (ou RETROUVE) le devis de ce calepinage.

    Lot 69 — ``passe_outre_couple`` : la vue dit si le Directeur passe outre un couple panneau +
    onduleur incompatible (``core.passe_outre.accorde``) ; ``None`` ⇒ lu sur la requête courante.

    ACAL968 — ``surfaces_chiffrees`` : les clés des surfaces COCHÉES
    (``None`` = toutes) ; le devis compose la copie sans les décochées.
    ACAL922 — sans ``confirmer_taille``, une CRÉATION que rien ne dimensionne
    (``taille_non_dimensionnee``), ou dont la pose dépasse 2 × la cible des
    factures (recette R2-17), est annulée : 409 ``confirmation_taille``.
    Recette R2-22 (D-ACAL-1) — le lead a un brouillon libre né AVANT ce
    calepinage : 409 ``devis_existant`` ; ``rattacher_devis`` (son id) y
    rattache ce calepinage, ``creer_autre_devis`` en crée un autre.
    Recette R2-10 — une génération RÉUSSIE annonce ``layout_finalise`` une
    fois, après la transaction (jamais sur une dédup ni sur un refus).

    Args:
        journal: ACAL89 — dict facultatif rempli SUR PLACE avec ce que la
            composition n'a pas pu faire (``avertissements``,
            ``marques_manquantes``, canal U3 de ``build_devis_from_layout``) ;
            vide (listes vides) quand un brouillon existant est rendu.
            ACAL170 — y reçoit aussi ``electrique`` (verdict, manquantes,
            dérogation consignée).
        derogation_electrique: ACAL170 — ``{motif}`` qui lève un verdict
            électrique BLOQUANT (droit vérifié par la vue) ; consignée au
            fil ``journal_derogations`` et au chatter une fois le devis rendu.

    Returns:
        ``(devis, cree)`` — ``cree`` est ``False`` quand la dédup a rendu le
        brouillon EXISTANT : un second clic ne fabrique pas un doublon.

    Raises:
        DevisRefuse: conception absente, rattachement manquant, lead agricole
            (422 ``type_installation``), calepinage déjà rattaché à un devis
            non réutilisable (409 nommé), ou pré-vol de composition en échec
            (statut 422, messages du serveur ventes propagés MOT POUR MOT) ;
            ACAL170 — verdict électrique bloquant sans dérogation (422
            ``electrique``), dérogation sans motif (400).
    """
    from decimal import Decimal

    if journal is not None:
        journal.setdefault('avertissements', [])
        journal.setdefault('marques_manquantes', [])
    # ACAL116 (D-ACAL-24) — feu vert / approbation à jour AVANT toute
    # écriture ; no-op quand la société n'exige rien.
    from .feu_vert import GESTE_DEVIS, verifier_avant_publication

    verifier_avant_publication(calepinage, geste=GESTE_DEVIS)
    layout = _layout_des_surfaces(_exiger_layout(calepinage), surfaces_chiffrees)
    _refuser_pans_superposes(calepinage)
    company = calepinage.company
    lead, client = _lead_et_client(calepinage)
    _refuser_lead_agricole(lead)
    # ACAL277 — les montants sont VALIDÉS avant toute écriture (y compris le
    # rattachement d'un brouillon existant) : un refus n'écrit rien.
    montants = _montants(taux_tva, remise_globale, Decimal)
    # ACAL170 (D-ACAL-9) — le verdict électrique BLOQUANT refuse AVANT toute
    # écriture (422 nommant les bloquants) ; l'indéterminé passe.
    # Lot 69 (fondateur, 21/12/2026) — panneau et onduleur désigné incompatibles : refus 409 nommant le
    # champ, AVANT la garde électrique (une dérogation électrique ne le lève pas) ; seul le Directeur
    # passe outre (``core.passe_outre``), et c'est écrit au journal une fois le devis rendu.
    couple = _refuser_couple_incompatible(calepinage, user, passe_outre_couple)
    # Rejeu du 21/12 (ACAL2145) — le couple passé outre couvre aussi les bloquants électriques qui LE disent
    # (tension, courant des chaînes) : c'est le même fait ; tout autre bloquant reste refusé et nommé.
    garde = _garde_electrique(calepinage, derogation_electrique, user,
                              geste='généré', couple_passe_outre=couple)
    choix = _choix_de_generation(confirmer_taille, rattacher_devis,
                                 creer_autre_devis)
    _attendre_la_pose_simulee(calepinage, user)  # ACAL1239
    from django.db import transaction

    # Lot 69 (version2-fin) — ordre des écritures : (1) verrou du calepinage (borné, sinon 409 sans rien
    # écrire), (2) devis, lignes et lien, (3) trace du passe-outre, (4) dérogation électrique consignée ;
    # l'annonce de la conception part au COMMIT (``on_commit``). UNE transaction : un échec à n'importe quelle
    # étape défait tout, jamais un devis à moitié créé (devis sans lien, lien sans trace).
    with transaction.atomic():
        devis, cree = _generer(calepinage, layout, company, lead, client,
                               montants, user=user, journal=journal, choix=choix)
        if couple is not None:
            from core import passe_outre

            passe_outre.tracer(devis, GESTE_COUPLE_PASSE_OUTRE % couple, user=user)
        if cree or choix.get('rattache'):
            _annoncer_conception(devis, user)
        servi = _consigner_et_servir(calepinage, garde, user=user)
    if journal is not None:
        journal['electrique'] = servi
        # ACON28 — une conception REFUSÉE à l'approbation se DIT au devis.
        from .approbation import avertissement_refus

        refus = avertissement_refus(calepinage)
        if refus:
            journal['avertissements'] = [*journal.get('avertissements', ()),
                                         refus]
        # ACAL426 — pentes / faces jamais confirmées : dites, jamais bloquées.
        from .hypotheses_toit import avertissements_hypotheses

        journal['avertissements'] = [
            *journal.get('avertissements', ()),
            *avertissements_hypotheses(layout)]
    return devis, cree


def _garde_kwh_declare(devis):
    """ADVS26 — même refus qu'``/atomic`` : un kWh déclaré que les factures
    contredisent annule la création (409 ``{detail, code}``, sous sa
    transaction)."""
    from apps.ventes.selectors_calepinage import refus_kwh_declare_du_devis

    refus = refus_kwh_declare_du_devis(devis)
    if refus is not None:
        raise DevisRefuse(refus['detail'], champ='conso_mensuelle_kwh',
                          statut=409, donnees=refus)


def _cible_du_calepinage(calepinage):
    """ACAL2012 (règle 5 de la consolidation C4) — LE point de bascule de la cible :
    la conception COURANTE du lead (ou du calepinage sans lead), jamais un second
    dimensionnement ni le devis lié (``devis_retenu.cible_de_la_conception``).
    Lecture seule."""
    from .devis_retenu import cible_de_la_conception

    return cible_de_la_conception(calepinage)


def taille_non_dimensionnee(calepinage, *, cible=None):
    """ACAL861/ACAL922 — LA condition « rien ne dimensionne ce devis », écrite
    UNE fois (le contrôle « prêt à envoyer ? » la lit ; la porte 409 d'ACAL922
    la lira) : sans lead, ou lead dont la conception refuse faute de facture
    (``motif_code`` = ``MOTIF_FACTURE_ABSENTE``), ou n'est pas encore rangée
    alors que le lead n'a ni facture ni taille (ACAL2012). Rend ``{'refus': texte}`` ou ``None`` (dimensionné, ou refusé
    pour une AUTRE raison : agricole, kWh incohérent ne posent pas cette
    question). Lecture seule. ``cible`` : la cible déjà lue
    (``_cible_du_calepinage``), pour ne pas la relire."""
    from apps.ventes.services import MOTIF_FACTURE_ABSENTE

    from .devis_retenu import CODE_CONCEPTION_ABSENTE, CODE_CONCEPTION_EN_COURS

    if cible is None:
        cible = _cible_du_calepinage(calepinage)
    if not getattr(calepinage, 'lead_id', None):
        # Relecture E5 m1 — la conception du calepinage lui-même donne la taille : rien à demander.
        if (cible or {}).get('panneaux'):
            return None
        return {'refus': "Calepinage sans lead : aucune facture ne "
                         "dimensionne le système."}
    motif = (cible or {}).get('motif_code')
    if motif == MOTIF_FACTURE_ABSENTE or (motif in (CODE_CONCEPTION_ABSENTE, CODE_CONCEPTION_EN_COURS)
                                          and lead_sans_facture_ni_taille(calepinage)):
        return {'refus': cible.get('refus') or ''}
    return None


#: ACAL1342 — les champs du lead d'où le moteur tire une consommation (facture d'hiver,
#: d'été, kWh mensuel déclaré) et la taille souhaitée qui le court-circuite.
_CHAMPS_DIMENSIONNANTS = ('facture_hiver', 'facture_ete', 'conso_mensuelle_kwh',
                          'taille_souhaitee_kwc')


def lead_sans_facture_ni_taille(calepinage):
    """ACAL1342 — vrai quand le lead RÉSIDENTIEL ne porte AUCUN des champs dimensionnants :
    le moteur refuserait « facture absente » (``taille_non_dimensionnee``) sans qu'il soit
    utile de le lancer. Une seule lecture du lead ; un champ inconnu ⇒ faux (le moteur
    tranche alors, comme avant)."""
    from apps.crm.selectors import get_company_lead

    if not getattr(calepinage, 'lead_id', None):
        return False
    lead = get_company_lead(getattr(calepinage, 'company', None), calepinage.lead_id,
                            avec_corbeille=True)
    absent = object()
    valeurs = [getattr(lead, champ, absent) for champ in _CHAMPS_DIMENSIONNANTS]
    if lead is None or absent in valeurs:
        return False
    if (getattr(lead, 'type_installation', '') or '').lower() not in ('', 'residentiel'):
        return False
    return not any(_positif_ou_none(v) for v in valeurs)


def _positif_ou_none(valeur):
    try:
        return float(valeur) > 0 if valeur not in (None, '') else False
    except (TypeError, ValueError):
        return False


#: Recette R2-17 (Q2, décision de l'orchestrateur du 22/11/2026, réversible) —
#: au-delà de 2 × la cible tirée des FACTURES, la taille se confirme. Le facteur
#: 2 est celui de la règle du fondateur du 30/09/2026 (« kWh déclaré contredisant
#: les factures de plus de 2× », docs/claude-memory/kwh-declare-vs-factures.md).
FACTEUR_POSE_SUR_CIBLE = 2


def _panneaux_du_devis(devis):
    """Les panneaux que le devis composé vend (option par défaut, lignes
    produit dont la désignation dit « panneau », comme ``builder.py``)."""
    from apps.ventes.selectors_calepinage import lignes_produits_calepinage

    return int(sum(ligne['quantite'] or 0 for ligne in lignes_produits_calepinage(devis)
                   if 'panneau' in (ligne['designation'] or '').lower()))


def _question_pose_sur_cible(devis, cible):
    """R2-17 — ``{'refus', 'poses', 'cible'}`` quand les panneaux vendus
    dépassent ``FACTEUR_POSE_SUR_CIBLE`` × la cible tirée des factures ;
    ``None`` sans cible des factures (taille souhaitée, C&I, agricole, refus :
    ACAL922 ou rien). Lot 51 — la cible est comptée dans le module que le devis VEND par LA fonction de la carte
    « Couvrir la facture » (``devis_retenu.taille_de_la_cible_au_module``) : l'écran et la porte disent le même N.
    Un devis à plusieurs puissances de panneau garde la cible de la conception (aucun module unique où la compter,
    comme l'atelier sans module choisi)."""
    from core.electrique.types import fr

    from .devis_retenu import taille_de_la_cible_au_module

    if not cible or cible.get('source') != 'factures' or not cible.get('panneaux'):
        return None
    watts = {float(w) for _n, w in _paires_composees(devis) if w}
    attendus, kwc_cible = taille_de_la_cible_au_module(
        cible.get('kwc'), watts.pop() if len(watts) == 1 else None,
        panneaux=int(cible['panneaux']), watt_cible=cible.get('panel_watt'))
    if attendus is None:
        attendus, kwc_cible = int(cible['panneaux']), cible.get('kwc')
    poses = _panneaux_du_devis(devis)
    if poses <= FACTEUR_POSE_SUR_CIBLE * attendus:
        return None
    kwc = f" ({fr(float(kwc_cible), 2)} kWc)" if kwc_cible else ''
    return {'poses': poses, 'cible': attendus,
            'refus': (f'Cible tirée des factures du lead (dimensionnement du devis '
                      f'automatique) : {attendus} panneaux{kwc}.')}


def _ttc_lisible(devis):
    """``(Decimal, '168 800,00 MAD TTC')`` du devis (total servi par ventes)."""
    from decimal import Decimal

    ttc = Decimal(str(devis.total_ttc or 0)).quantize(Decimal('0.01'))
    return ttc, f'{ttc:,.2f}'.replace(',', ' ').replace('.', ',') + ' MAD TTC'


def _kwc_compose_du_devis(devis):
    """ACAL1417 — le kWc que la composition vend : ``etude_params['puissance_kwc']``
    et, quand ce chemin de composition ne l'a pas posé, LA règle unique de
    ``ventes`` (``puissance_kwc_du_devis``, lue des lignes panneau) — jamais
    ``None`` faute de clé, ce qui faisait taire la garde du module substitué et
    vider le kWc de la question de taille. ``None`` seulement si rien n'est lisible."""
    from apps.ventes.services import puissance_kwc_du_devis

    kwc = (getattr(devis, 'etude_params', None) or {}).get('puissance_kwc')
    return kwc if kwc is not None else puissance_kwc_du_devis(devis)


def _garde_taille(devis, calepinage, confirmer_taille):
    """ACAL922 — un devis que rien ne dimensionne demande une CONFIRMATION :
    409 ``confirmation_taille`` avec le kWc et le TTC du devis composé, sous
    la transaction de la création (devis annulé) ; jamais un blocage.
    R2-17 — même question quand la pose dépasse 2 × la cible des factures.
    ACAL2091 (D-ACAL-277) — même question pendant le calcul de la conception du lead
    (motif ``conception_en_cours``) : aucune taille conseillée n'existe encore, le devis
    reprendrait la pose qui remplit le toit ; confirmé, il passe."""
    from core.electrique.types import fr

    from .devis_retenu import CODE_CONCEPTION_EN_COURS

    if confirmer_taille:
        return
    cible = _cible_du_calepinage(calepinage)
    question = taille_non_dimensionnee(calepinage, cible=cible)
    en_cours = question is None and (cible or {}).get('motif_code') == CODE_CONCEPTION_EN_COURS
    if en_cours:
        question = {'refus': cible.get('refus') or ''}
    au_dela = None if question is not None else _question_pose_sur_cible(devis, cible)
    if question is None and au_dela is None:
        return
    kwc = _kwc_compose_du_devis(devis)
    ttc, ttc_texte = _ttc_lisible(devis)
    chiffres = ([f'{fr(float(kwc), 2)} kWc'] if kwc is not None else []) + [ttc_texte]
    # Revue ACAL1738 — le motif STRUCTURÉ de la question (contrat ``calepinage_publication.json``) : ``facture_absente``
    # quand ``refus`` est celui de la cible de la conception (le bandeau de l'atelier le dit déjà : l'écran ne le
    # répète pas), ``sans_lead`` (aucun lead), ``pose_sur_cible`` (R2-17), ``conception_en_cours`` (ACAL2091).
    motif = 'facture_absente' if getattr(calepinage, 'lead_id', None) else 'sans_lead'
    if en_cours:
        motif = CODE_CONCEPTION_EN_COURS
        poses = _panneaux_du_devis(devis)
        compte = f'{poses} panneaux, ' if poses > 0 else ''
        detail = ('La taille conseillée pour ce lead n’est pas encore calculée (calcul de la conception en '
                  f'cours) : le devis reprendrait la pose qui remplit le toit ({compte}{", ".join(chiffres)}). '
                  'Attendez la fin du calcul puis relancez « Générer le devis », ou confirmez '
                  f'{"ce nombre de panneaux" if poses > 0 else "ce devis"}.')
    elif au_dela is not None:
        question = au_dela
        motif = 'pose_sur_cible'
        detail = (f"La pose compte {au_dela['poses']} panneaux ({', '.join(chiffres)}), "
                  f"plus de {FACTEUR_POSE_SUR_CIBLE} fois les {au_dela['cible']} panneaux "
                  'de la cible tirée des factures du lead. Confirmez, ou réduisez la '
                  'pose dans l’atelier.')
    else:
        detail = ('Aucune facture ni taille souhaitée sur le lead : le devis '
                  f'remplit le toit ({", ".join(chiffres)}). Confirmez, ou '
                  'renseignez la facture du lead.')
    raise DevisRefuse(detail, champ='confirmer_taille', statut=409, donnees={
        'detail': detail, 'code': 'confirmation_taille',
        'champ': 'confirmer_taille', 'total_ttc': str(ttc),
        'kwc': float(kwc) if kwc is not None else None,
        'refus': question['refus'], 'motif': motif})


#: Repli SANS puissance unitaire des deux côtés : le kWc dessiné est arrondi à deux décimales par l'outil de
#: toit et le kWc composé l'est aussi (``quote_engine.lignes_classement.kwc_lu_des_panneaux`` : ``round(…, 2)``,
#: arrondi de Python sur un flottant), les deux sur une règle d'arrondi qui peut différer : deux demi-unités,
#: soit 0,01 kWc — lu du code, jamais un seuil métier.
TOLERANCE_KWC_AFFICHE = 0.01

#: Un watt lu d'une fiche ou d'une désignation est entier (``_fiche_watt``, ``_parse_watt``) : un module de
#: 577,5 W dessiné se lit 577 ou 578 au catalogue.
TOLERANCE_WATT_LU = 0.5


def _module_est_substitue(dessine_kwc, compose_kwc, dessine=None, compose=None):
    """Le module que le devis composerait n'est-il PAS celui du dessin ?

    Fonction PURE. ``dessine`` / ``compose`` = ``[(quantité, watt unitaire)]`` des deux côtés (le dessin :
    ses pans vendus ; la composition : ses lignes panneau, lues par ``ventes``). Quand les deux sont
    connus, la comparaison ne dépend d'AUCUN arrondi de kWc : le compte total doit être le même et
    chaque puissance unitaire du dessin doit être celle d'une ligne composée (à l'entier du watt lu
    près). Sinon, repli sur les kWc avec ``TOLERANCE_KWC_AFFICHE``."""
    if dessine and compose and all(w for _n, w in dessine) and all(w for _n, w in compose):
        if sum(n for n, _w in dessine) != sum(n for n, _w in compose):
            return True
        watts_d = sorted({float(w) for _n, w in dessine})
        watts_c = sorted({float(w) for _n, w in compose})
        if len(watts_d) != len(watts_c):
            return True
        return any(abs(d - c) > TOLERANCE_WATT_LU + 1e-9 for d, c in zip(watts_d, watts_c))
    return abs(float(compose_kwc) - dessine_kwc) > TOLERANCE_KWC_AFFICHE + 1e-9


def _chiffres_distincts(dessine, compose):
    """Les deux kWc affichés, avec UNE décimale de plus dès que deux décimales les
    montreraient identiques : un refus n'imprime jamais deux chiffres égaux."""
    from core.electrique.types import fr

    for decimales in (2, 3, 4):
        a, b = fr(dessine, decimales), fr(compose, decimales)
        if a != b:
            break
    return a, b


def _kwc_exact(wc):
    """Un total en Wc EXACT écrit en kWc sans arrondi (deux décimales au moins) : 25 025 -> « 25,025 »."""
    from decimal import Decimal

    texte = format((Decimal(str(wc)) / 1000).normalize(), 'f')
    entier, _, decimales = texte.partition('.')
    return '%s,%s' % (entier, decimales.ljust(2, '0'))


def _phrase_module(paires):
    """« 35 panneaux de 715 W, soit 25,025 kWc » (le total seul si les modules sont mêlés)."""
    from decimal import Decimal

    nombre = sum(n for n, _w in paires)
    total = sum((n * Decimal(str(w)) for n, w in paires), Decimal(0))
    watts = {Decimal(str(w)) for _n, w in paires}
    unitaire = ' de %s W' % format(next(iter(watts)).normalize(), 'f') if len(watts) == 1 else ''
    return '%d panneaux%s, soit %s kWc' % (nombre, unitaire, _kwc_exact(total))


def _paires_composees(devis):
    """``[(quantité, watt)]`` des lignes panneau du devis composé, ou ``[]`` : la lecture de ``ventes``."""
    if getattr(devis, 'lignes', None) is None:
        return []
    from apps.ventes.services import panneaux_composes_du_devis

    return panneaux_composes_du_devis(devis)


def _paires_dessinees(pans):
    """``[(compte, watt unitaire)]`` des pans VENDUS, ou ``None`` dès qu'un pan vendu n'a pas l'un des deux
    (jamais de puissance supposée) ; le watt est le ``pmaxWc`` du modèle posé, EXACT (``Decimal``)."""
    from decimal import Decimal

    vendus = [p for p in pans if p['modules'] > 0 and not p.get('existant')]
    if not vendus or any(not p.get('module_wc') for p in vendus):
        return None
    return [(p['modules'], Decimal(str(p['module_wc']))) for p in vendus]


def _melange(paires):
    """« 25 × 710 W + 25 × 720 W » : les modules par puissance, du plus faible au plus fort."""
    from decimal import Decimal

    par_watt = {}
    for n, w in paires:
        par_watt[Decimal(str(w)).normalize()] = par_watt.get(Decimal(str(w)).normalize(), 0) + n
    return ' + '.join('%d × %s W' % (n, format(w, 'f')) for w, n in sorted(par_watt.items())) or 'aucun panneau'


def _detail_ecart_surfaces(vendus, composees, dessine, compose, panneau):
    """Refus de surfaces au catalogue : le NOMBRE diffère (les deux nombres) ou la RÉPARTITION des
    puissances (les deux mélanges ; un watt illisible : les deux kWc seuls)."""
    n_poses = sum(p['modules'] for p in vendus)
    n_chiffres = sum(n for n, _w in composees)
    if n_poses != n_chiffres:
        return ("%d modules posés, %d chiffrés : le devis composé ne reprend pas le nombre de modules du "
                "dessin%s. Le devis a été annulé : ajustez « Largeur du terrain », « Profondeur du terrain » ou "
                "« Modules par table » : onglet « Terrain » de l'étape Toit, en mode Expert, puis relancez."
                % (n_poses, n_chiffres, ' (%s)' % panneau if panneau else ''))
    geste = ("Le devis a été annulé : changez la puissance du module de la surface de pose (« Module — "
             "puissance (Wc) » : onglet « Terrain » de l'étape Toit, en mode Expert), puis relancez.")
    kwc_pose, kwc_chiffre = _chiffres_distincts(dessine, compose)
    if not all(w for _n, w in composees):
        return ("Le devis chiffrerait %s kWc au lieu de %s kWc posés, pour le même nombre de modules : une "
                "puissance du devis ne se lit pas dans sa désignation. %s" % (kwc_chiffre, kwc_pose, geste))
    poses = _paires_dessinees(vendus)
    return ("Le devis chiffrerait un mélange de puissances différent de la pose : %s (%s kWc) au lieu de "
            "%s (%s kWc). %s" % (_melange(composees), kwc_chiffre,
                                 _melange(poses) if poses else '%d modules' % n_poses, kwc_pose, geste))


def _garde_module_substitue(devis, layout):
    """ACAL914 — 409 ``module_substitue`` : la composition chiffre un autre module que le dessin."""
    from core.calepinage.pans_poses import cle_de_surface
    from core.electrique.types import fr

    from apps.ventes.selectors_calepinage import lignes_produits_calepinage
    from apps.ventes.services import pans_du_document

    from .valeurs import nombre

    pans = pans_du_document(layout)
    # Un pan existant (ACAL573) n'est pas vendu : la composition l'ignore aussi.
    dessine = sum(p['kwc'] for p in pans if p.get('kwc') and not p.get('existant'))
    paires = _paires_dessinees(pans)
    toit_resume = False
    if dessine and not any(p['kind'] == 'toit' and p['source'] != 'aucune' for p in pans):
        paires = None
        # Toit sans pan mesuré : résumé par le ``result`` racine, que la composition compte aussi.
        du_toit = nombre(((layout if isinstance(layout, dict) else {})
                          .get('result') or {}).get('kwc')) or 0.0
        dessine += du_toit
        toit_resume = du_toit > 0
    if any(p['kind'] == 'toit' and p['modules'] > 0 and not p.get('kwc')
           and not p.get('existant') for p in pans):
        # Critique 22/11 (soupçon 2) — un pan pavé sans kWc lisible : la
        # composition lit alors le toit à son résumé ; la somme partielle des
        # pans ferait un faux 409. Le dessin est lu par LA même lecture.
        from apps.ventes.selectors_calepinage import kwc_lu_du_layout

        dessine = kwc_lu_du_layout(layout)
        paires = None
    compose = _kwc_compose_du_devis(devis)
    if not dessine or compose is None:
        return
    composees = _paires_composees(devis)
    if not _module_est_substitue(dessine, compose, paires, composees):
        return
    # Le refus imprime les chiffres COMPARÉS : totaux EXACTS et puissances en compte × watt, sinon les deux
    # kWc (le ``kwc`` stocké d'un pan peut être périmé : jamais deux chiffres égaux).
    en_watts = bool(paires and composees and all(w for _n, w in composees))
    if en_watts:
        affiche_dessine = _phrase_module(paires)
        affiche_compose = _phrase_module(composees)
    else:
        affiche_dessine, affiche_compose = (
            '%s kWc' % a_ for a_ in _chiffres_distincts(dessine, float(compose)))
    panneau = next((ligne['designation'] for ligne in
                    lignes_produits_calepinage(devis)
                    if 'panneau' in (ligne['designation'] or '').lower()), '')
    vendus = [p for p in pans if p['modules'] > 0 and not p.get('existant')]
    champ = 'zones.0.geometry.moduleId'
    fautif = None
    if vendus and all(p['kind'] != 'toit' for p in vendus):
        fautif = next((p for p in vendus if p.get('module_wc') and not any(
            w and abs(float(w) - float(p['module_wc'])) <= TOLERANCE_WATT_LU + 1e-9
            for _n, w in composees)), None)
    # Un toit résumé ne prend le texte d'un toit que si AUCUN champ au sol n'est en faute.
    if vendus and all(p['kind'] != 'toit' for p in vendus) and not (toit_resume and fautif is None):
        surfaces = (layout.get('poseSurfaces') if isinstance(layout, dict) else None) or []
        cible = fautif or vendus[0]
        rang = next((i for i, sf in enumerate(surfaces)
                     if isinstance(sf, dict) and cle_de_surface(i, sf) == cible.get('cle')), 0)
        champ = 'poseSurfaces.%d.moduleWc' % rang  # le champ « Module — puissance (Wc) » de l'onglet Terrain
        if fautif is None and sum(p['modules'] for p in vendus) != sum(n for n, _w in composees):
            champ = 'poseSurfaces'  # écart de NOMBRE : pas la puissance
        if fautif is None:
            # Puissances au catalogue : seul l'écart de compte ou de répartition, jamais la puissance en cause.
            detail = _detail_ecart_surfaces(vendus, composees, dessine, float(compose), panneau)
        else:
            # ACAL1440 — une surface de pose (champ au sol…) n'a aucun choix de module : elle reprend
            # celui du pan actif à l'enregistrement (ACAL918). Le texte dit donc quoi changer et où.
            detail = ("%s : la puissance saisie (%s W) ne correspond à aucun module du catalogue ; "
                      "le devis chiffrerait « %s ». Corrigez « Module — puissance (Wc) » : onglet « Terrain » "
                      "de l'étape Toit, en mode Expert, avec la puissance d'un module du catalogue, puis relancez."
                      % (fautif['libelle'], fr(fautif['module_wc'], 0),
                         panneau or '%s kWc' % fr(float(compose), 2)))
    else:
        detail = ("Le dessin porte %s ; le catalogue compose %s%s. "
                  "Choisissez le module du catalogue dans l'atelier puis "
                  "relancez." % (affiche_dessine, affiche_compose,
                                 ' (%s)' % panneau if panneau else ''))
    raise DevisRefuse(detail, champ=champ, statut=409,
                      donnees={'detail': detail, 'code': 'module_substitue',
                               'champ': champ,
                               'kwc_dessine': round(dessine, 3),
                               'kwc_compose': round(float(compose), 3)})


def _generer(calepinage, layout, company, lead, client, montants, *, user,
             journal, choix):
    """CAL24 — la création (ou la dédup) APRÈS toutes les gardes."""
    from django.db import transaction

    from apps.ventes.services import (
        AutoDevisError, validate_composition_for_layout,
    )

    # Pré-vol de composition : le catalogue peut-il servir ce toit ? Le refus
    # est celui du serveur ventes, mot pour mot (422).
    # ACAL32 — le pré-vol compose avec la phase et le site isolé du LEAD,
    # comme la création ; un site isolé non servable est un 422 NOMMÉ.
    try:
        erreurs = validate_composition_for_layout(layout, company, lead=lead)
    except AutoDevisError as refus:
        raise DevisRefuse(refus.message, champ=refus.field or 'composition',
                          statut=422) from None
    if erreurs:
        raise DevisRefuse(erreurs[0], champ='composition', statut=422,
                          donnees={'detail': erreurs[0], 'errors': erreurs})

    # ACAL968 — une copie limitée aux surfaces cochées se dédoublonne sur SA empreinte.
    empreinte = _empreinte_generee(calepinage, layout)
    # ACON46 — UNE transaction sous verrou de ligne du calepinage : deux
    # générations concurrentes se sérialisent ; la seconde relit le lien posé
    # par la première (dédup) au lieu de créer un second devis.
    with transaction.atomic():
        # Lot 69 (version2-fin) — attente BORNÉE : une simulation qui tient le calepinage ⇒ 409 en clair.
        _prendre_le_calepinage_pour_generer(calepinage)
        calepinage.refresh_from_db(fields=['devis'])
        return _generer_sous_verrou(calepinage, layout, company, lead, client,
                                    montants, empreinte, user=user,
                                    journal=journal, choix=choix)


#: Lot 69 (version2-fin) — ``generer-devis`` rendait un 500 (request 618feb…) : l'instruction attendait le
#: verrou du calepinage, tenu par une simulation, jusqu'au délai de 30 s (``core/db_guards.py``). L'attente
#: est BORNÉE : assez pour qu'une seconde génération concurrente (double clic, ACON46) attende la première
#: et rende la dédup, jamais jusqu'au délai de l'instruction. Au-delà : 409 ``calepinage_occupe``, rien écrit.
CODE_CALEPINAGE_OCCUPE = 'calepinage_occupe'
MESSAGE_GENERATION_OCCUPEE = ("Une simulation est en cours sur ce calepinage : le devis n'a pas été créé et rien "
                              "n'a été écrit. Réessayez dans un instant.")
ATTENTE_VERROU_GENERATION = '10s'
#: Codes PostgreSQL d'une attente de verrou : verrou non obtenu, interblocage, instruction annulée par son délai.
CODES_ATTENTE_DE_VERROU = frozenset({'55P03', '40P01', '57014'})


def _attente_de_verrou(erreur):
    """Vrai quand l'``OperationalError`` est une attente de verrou (code PostgreSQL du pilote, ``__cause__``)."""
    return getattr(getattr(erreur, '__cause__', None), 'pgcode', None) in CODES_ATTENTE_DE_VERROU


def _verrouiller_le_calepinage(calepinage):
    """La ligne du calepinage prise ``FOR UPDATE`` (PostgreSQL : attente bornée à ``ATTENTE_VERROU_GENERATION``,
    puis le délai d'avant rétabli pour la suite de la transaction)."""
    from django.db import connection

    from ..models import Calepinage

    postgres = connection.vendor == 'postgresql'
    avant = None
    if postgres:
        with connection.cursor() as curseur:
            curseur.execute("SELECT current_setting('lock_timeout')")
            avant = curseur.fetchone()[0]
            curseur.execute("SELECT set_config('lock_timeout', %s, true)", [ATTENTE_VERROU_GENERATION])
    list(Calepinage.objects.select_for_update().filter(pk=calepinage.pk).values_list('pk', flat=True))
    if postgres:
        with connection.cursor() as curseur:
            curseur.execute("SELECT set_config('lock_timeout', %s, true)", [avant])


def _prendre_le_calepinage_pour_generer(calepinage):
    """ACON46 + lot 69 — le verrou de ligne de la génération, dans un point de sauvegarde : occupé au-delà de
    l'attente bornée ⇒ ``DevisRefuse`` 409 ``calepinage_occupe`` (rien n'est écrit) ; toute autre erreur remonte.
    À appeler DANS la transaction de la génération (le verrou tient jusqu'à son commit)."""
    from django.db import OperationalError, transaction

    try:
        with transaction.atomic():  # point de sauvegarde : le refus du verrou ne casse pas la transaction
            _verrouiller_le_calepinage(calepinage)
    except OperationalError as erreur:
        if not _attente_de_verrou(erreur):
            raise
        logger.warning('generer-devis : calepinage %s occupé (%s), 409 calepinage_occupe',
                       calepinage.pk, type(erreur.__cause__).__name__)
        raise DevisRefuse(MESSAGE_GENERATION_OCCUPEE, champ='calepinage', statut=409,
                          donnees={'detail': MESSAGE_GENERATION_OCCUPEE,
                                   'code': CODE_CALEPINAGE_OCCUPE}) from None


#: Lot 69 (version2-fin, tâche 3) — la phrase d'une attente de verrou qui remonte jusqu'à la vue (``sync-devis``,
#: ``generer-devis``) : l'opération n'a pas abouti, on réessaie ; rien n'est affirmé de plus.
MESSAGE_CALEPINAGE_OCCUPE = ("Une simulation est en cours sur ce calepinage : l'opération n'a pas abouti. "
                             "Réessayez dans un instant.")


def refus_calepinage_occupe(erreur, *, geste):
    """Le refus 409 ``calepinage_occupe`` d'une ``OperationalError`` d'attente de verrou ou d'interblocage reçue par
    la vue ; toute autre erreur de base est RELEVÉE telle quelle (jamais avalée, jamais déguisée en « occupé »)."""
    if not _attente_de_verrou(erreur):
        raise erreur
    logger.warning('%s : calepinage occupé (%s), 409 calepinage_occupe', geste, type(erreur.__cause__).__name__)
    return DevisRefuse(MESSAGE_CALEPINAGE_OCCUPE, champ='calepinage', statut=409,
                       donnees={'detail': MESSAGE_CALEPINAGE_OCCUPE, 'code': CODE_CALEPINAGE_OCCUPE})


def _generer_sous_verrou(calepinage, layout, company, lead, client, montants,
                         empreinte, *, user, journal, choix):
    """ACON46 — dédup, création et liaison, sous le verrou de ``_generer``."""
    from django.db import transaction

    from apps.ventes.services import (
        AutoDevisError, build_devis_from_layout, poser_layout_hash,
        rafraichir_etudes_du_devis,
    )

    # ACAL89 — le lien EXISTANT est lu AVANT toute création.
    lie = _devis_lie_actif(calepinage)
    # Lane E9b — LA décision « le brouillon rendu au lieu d'un devis neuf », lue aussi par l'aperçu.
    rendu = _brouillon_rendu(calepinage, company, lead, empreinte, lie=lie)
    # Lot 8 (B1) — L'ORDRE des issues, partagé avec l'aperçu (``_ordre_de_generation``) ; la
    # question R2-22 reste posée plus bas, selon le choix de l'utilisateur.
    issue, retenu = _ordre_de_generation(lie, rendu, list)
    # ACAL33 — un calepinage lié à un devis ACTIF n'est jamais re-pointé :
    # le même brouillon à la même empreinte est rendu (dédup, double clic,
    # client seul compris), tout autre cas est un 409 NOMMÉ avant toute
    # création (jamais un devis orphelin ni un 500).
    if issue == ISSUE_DEJA_RATTACHE:
        raise _refus_deja_rattache(retenu)
    if issue == ISSUE_RENDU and lie is not None:
        _refuser_autre_marche(lie, lead)  # ACON90
        _refuser_montants_differents(lie, montants)  # ACON49
        return lie, False
    if lead is not None:
        deja = retenu if issue == ISSUE_RENDU else None
        if deja is not None:
            _refuser_autre_marche(deja, lead)  # ACON90
            _refuser_montants_differents(deja, montants)  # ACON49
            _lier(calepinage, deja, user=user)
            # ACON85 — les études relues APRÈS le lien (ombrage servi).
            rafraichir_etudes_du_devis(deja)
            _poser_affiche(calepinage, deja)
            return deja, False
        # R2-22 (D-ACAL-1) — un brouillon libre né avant ce calepinage : la
        # question nommée, ou le rattachement choisi ; jamais un second devis
        # en silence.
        if not choix['creer_autre_devis']:
            libre = _brouillon_libre_choisi(calepinage, company, lead, choix)
            if libre is not None:
                choix['rattache'] = True
                return _rattacher_au_brouillon(
                    calepinage, layout, libre, lead, montants, empreinte,
                    user=user, journal=journal,
                    confirmer_taille=choix['confirmer_taille']), False

    from .pose_pour_moteur import cablage_de_la_pose
    journal_composition = {}
    try:
        with transaction.atomic():
            devis = build_devis_from_layout(
                layout=layout, user=user, company=company, lead=lead,
                client=client, journal=journal_composition,
                onduleur_designe=_onduleur_designe(calepinage),  # D-ACAL-148
                batterie_designee=_batterie_designee(calepinage),  # D-ACAL-164
                pose_cablee=cablage_de_la_pose(company, calepinage.pk, layout),  # D-ACAL-278
                marquer_designations=True, **montants)  # né sous la règle (relecture, point 1)
            _garde_kwh_declare(devis)
            _garde_module_substitue(devis, layout)  # ACAL914
            _garde_taille(devis, calepinage, choix['confirmer_taille'])  # ACAL922
    except AutoDevisError as refus:
        # ACAL32 — phase / site isolé du lead déduits par la création ; son
        # refus NOMMÉ (``hors_reseau``) remonte en 422, jamais un 500.
        raise DevisRefuse(refus.message, champ=refus.field or 'composition',
                          statut=422) from None
    # Le devis porte la MÊME empreinte que le calepinage : c'est ce qui rend
    # la dédup possible au clic suivant, et le badge « à jour » honnête.
    poser_layout_hash(devis, empreinte)
    _lier(calepinage, devis, user=user)
    # ACON85 — ``build_devis_from_layout`` a rafraîchi AVANT le lien
    # (``calepinage_du_devis`` ne trouvait rien) : l'ombrage du calepinage
    # n'entre dans le bloc horaire qu'ici.
    rafraichir_etudes_du_devis(devis)
    _poser_affiche(calepinage, devis)
    if journal is not None:
        # ACAL89 — ce que la composition a REFUSÉ de faire, tel quel.
        journal['avertissements'] = list(
            journal_composition.get('avertissements') or ())
        journal['marques_manquantes'] = list(
            journal_composition.get('marques_manquantes') or ())
    return devis, True


def reponses_du_corps(corps):
    """Les réponses aux questions de ``generer-devis`` lues du corps (la vue) :
    ``confirmer_taille`` (ACAL922) et ``creer_autre_devis`` comptent seulement
    à ``true`` ; ``rattacher_devis`` est validé par ``generer_devis``."""
    return {'confirmer_taille': corps.get('confirmer_taille') is True,
            'rattacher_devis': corps.get('rattacher_devis'),
            'creer_autre_devis': corps.get('creer_autre_devis') is True}


def _choix_de_generation(confirmer_taille, rattacher_devis, creer_autre_devis):
    """Les réponses de l'utilisateur aux questions de « Générer le devis » ;
    ``rattacher_devis`` : un identifiant entier, jamais avec ``creer_autre_devis``
    (400 nommant le champ)."""
    if rattacher_devis is not None and (isinstance(rattacher_devis, bool)
                                        or not isinstance(rattacher_devis, int)):
        raise DevisRefuse("Indiquez le numéro du devis à rattacher.",
                          champ='rattacher_devis')
    if rattacher_devis is not None and creer_autre_devis:
        raise DevisRefuse("Choisissez : rattacher ce calepinage au devis existant, "
                          "ou créer un autre devis — pas les deux.",
                          champ='rattacher_devis')
    return {'confirmer_taille': bool(confirmer_taille),
            'rattacher_devis': rattacher_devis,
            'creer_autre_devis': bool(creer_autre_devis), 'rattache': False}


def _brouillons_libres_anterieurs(calepinage, company, lead):
    """R2-22 — les brouillons ACTIFS du lead qu'aucun calepinage ne porte, nés
    AVANT ce calepinage (« Dessiner le toit » sur un lead qui avait déjà un
    devis), du plus récent au plus ancien. Lecture seule."""
    from apps.ventes.selectors import devis_par_mode_pour_lead, get_devis_by_pk

    from ..selectors import calepinage_du_devis

    ne_le = getattr(calepinage, 'created_at', None)
    libres = []
    for ligne in reversed(devis_par_mode_pour_lead(lead.pk, company)):
        if ligne.get('statut') != 'brouillon':
            continue
        devis = get_devis_by_pk(ligne['id'])
        if (devis is None or not getattr(devis, 'is_active', True)
                or (ne_le is not None and devis.date_creation >= ne_le)
                or calepinage_du_devis(devis.pk, company) is not None):
            continue
        libres.append(devis)
    return libres


def _brouillon_libre_choisi(calepinage, company, lead, choix):
    """R2-22 — le brouillon à RATTACHER (``choix['rattacher_devis']``, revérifié :
    brouillon actif, libre, du lead), ``None`` quand le lead n'en a aucun ; sans
    choix, 409 ``devis_existant`` nommant le plus récent. Un devis envoyé ou
    accepté n'est jamais rattaché par cette voie (400 nommant le champ)."""
    libres = _brouillons_libres_anterieurs(calepinage, company, lead)
    voulu = choix['rattacher_devis']
    if voulu is not None:
        devis = next((d for d in libres if d.pk == voulu), None)
        if devis is None:
            raise DevisRefuse(
                f"Le devis #{voulu} n'est pas un brouillon libre de ce lead : il ne "
                "peut pas recevoir ce calepinage (un devis envoyé ou accepté n'est "
                "jamais rattaché ici).", champ='rattacher_devis', statut=409)
        return devis
    if not libres:
        return None
    devis = libres[0]
    reference = devis.reference or f'#{devis.pk}'
    autres = len(libres) - 1
    ttc, ttc_texte = _ttc_lisible(devis)
    detail = (f"Ce lead a déjà le devis {reference} (brouillon, {ttc_texte}), créé "
              "avant ce calepinage"
              + (f" (et {autres} autre{'s' if autres > 1 else ''} brouillon"
                 f"{'s' if autres > 1 else ''})" if autres else '')
              + " : rattachez-lui ce calepinage, ou créez un autre devis.")
    raise DevisRefuse(detail, champ='rattacher_devis', statut=409, donnees={
        'detail': detail, 'code': 'devis_existant', 'champ': 'rattacher_devis',
        'devis': devis.pk, 'reference': devis.reference, 'total_ttc': str(ttc)})


def _rattacher_au_brouillon(calepinage, layout, devis, lead, montants,
                            empreinte, *, user, journal, confirmer_taille):
    """R2-22 (D-ACAL-1) — ce calepinage devient LA conception du brouillon :
    lien, puis la resynchronisation de ventes (prix négociés, remises et notes
    préservés) ; mêmes gardes que la dédup et que la création (marché,
    montants, taille), sous la transaction de ``_generer``."""
    from apps.ventes.services import (
        SyncLayoutError, poser_layout_hash, rafraichir_etudes_du_devis,
        resynchroniser_conception,
    )

    _refuser_autre_marche(devis, lead)  # ACON90
    _refuser_montants_differents(devis, montants)  # ACON49
    _lier(calepinage, devis, user=user)
    try:
        # L'annonce ``layout_finalise`` part une fois, après la transaction.
        resultat = resynchroniser_conception(devis, layout, user, emettre=False)
    except SyncLayoutError as refus:
        raise DevisRefuse(refus.detail, champ='devis', statut=409, donnees={
            'detail': refus.detail,
            'revision_possible': refus.revision_possible}) from refus
    if (resultat or {}).get('inchange'):
        rafraichir_etudes_du_devis(devis)  # ACON85 — l'ombrage lié est servi
    _garde_taille(devis, calepinage, confirmer_taille)  # R2-17
    poser_layout_hash(devis, empreinte)
    _poser_affiche(calepinage, devis)
    if journal is not None:
        journal['avertissements'] = list((resultat or {}).get('avertissements') or ())
    return devis


def _annoncer_conception(devis, user):
    """R2-10 — ``layout_finalise`` (bus ``core.events``) APRÈS la transaction :
    l'abonné crm note « Conception 3D finalisée » au lead (auteur et société
    lus du serveur), l'abonné calepinage relit un lien déjà posé. Jamais
    bloquant ; une génération annulée (aperçu de l'assistant) n'annonce rien."""
    from django.db import transaction

    from core.events import layout_finalise

    def envoyer():
        try:
            layout_finalise.send(sender='calepinage.services.devis', devis=devis,
                                 user=user)
        except Exception:  # noqa: BLE001 — un abonné cassé ne casse pas le devis (D-ENF22-BLE001)
            logger.warning('R2-10 : abonné en échec sur layout_finalise (devis %s)',
                           getattr(devis, 'pk', None), exc_info=True)

    transaction.on_commit(envoyer)


#: Lot 69 — le code du refus (le même que la resynchronisation ventes) et le champ à changer.
CODE_COUPLE_INCOMPATIBLE = 'couple_incompatible'
CHAMP_COUPLE_INCOMPATIBLE = 'onduleur_produit'
REFUS_COUPLE_INCOMPATIBLE = (
    'Le panneau « %(panneau)s » et l’onduleur « %(onduleur)s » ne vont pas ensemble : %(raison)s. '
    'Le devis n’est pas généré. Choisissez un autre onduleur à l’étape Électrique (champ Onduleur), '
    'ou un autre panneau dans la pose.')
GESTE_COUPLE_PASSE_OUTRE = ('devis généré avec le panneau « %(panneau)s » et l’onduleur « %(onduleur)s », '
                            'incompatibles : %(raison)s')
#: Rejeu du 21/12 (ACAL2145) — les contrôles de chaîne qui JUGENT le couple panneau / onduleur (``core.electrique.
#: chaines`` : tension par grand froid, plage MPPT, courant d'entrée, fenêtre de tension vide). Quand le Directeur passe
#: outre le couple, ces bloquants sont le même fait : ils ne refusent plus le devis une seconde fois.
CODES_BLOQUANTS_DU_COUPLE = frozenset({
    'CH_VOC_FROID_AU_DESSUS_V_MAX', 'CH_VMP_FROID_AU_DESSUS_MPPT', 'CH_VMP_CHAUD_SOUS_MPPT',
    'CH_VMP_CHAUD_SOUS_DEMARRAGE', 'CH_ISC_CUMULE_HORS_SPECIFICATION', 'CH_FENETRE_VIDE'})
#: Le motif de la dérogation électrique que ce passe-outre consigne (fil des dérogations et chatter).
MOTIF_COUPLE_PASSE_OUTRE = ('Passe-outre du directeur : le panneau « %(panneau)s » et l’onduleur « %(onduleur)s » '
                            'sont posés malgré leur incompatibilité (%(raison)s)')
#: Ce que dit le refus quand le couple est passé outre mais qu'un AUTRE contrôle électrique bloque.
REFUS_APRES_PASSE_OUTRE = ('Le passe-outre du couple panneau / onduleur est accordé, mais un autre contrôle '
                           'électrique bloque : le devis n’est pas %s. Réglez le point ci-dessous.')


def _couple_incompatible(calepinage):
    """Lot 69 — ``{panneau, onduleur, raison}`` quand le panneau de la pose et l'onduleur DÉSIGNÉ à l'étape
    Électrique sont incompatibles au verdict de ventes (``compatibilite_du_materiel``, aucun seuil ici) ;
    ``None`` sans onduleur désigné, sans panneau, ou pour tout autre verdict (réserve, inconnu).

    Critique lot 69, point 5 — le couple est jugé sur la pose RÉELLE : aucun panneau posé lu ⇒ aucun
    refus ; chaînes conçues qui jugent ce couple (``refus_du_couple_sur_la_pose``) sans refus bloquant ⇒
    aucun refus (une petite pose sur un grand onduleur compatible passe). Le verdict de ventes ne refuse
    seul que quand la pose ne juge pas encore le couple (chaînes non conçues) ; un refus bloquant de la pose
    refuse quel que soit ce verdict (lot 70, R5)."""
    from apps.stock.selectors import get_produit_scoped

    from .electrique import entree_stockee, resoudre_materiel
    from .equipements import compatibilite_du_materiel
    from .pose_pour_moteur import cablage_de_la_pose, refus_du_couple_sur_la_pose

    designe = _onduleur_designe(calepinage)
    if not designe or designe.get('calcule'):  # lot 74 : proposé par le calcul, jamais refusé comme un choix
        return None
    company = calepinage.company
    try:
        module = resoudre_materiel(company, entree_stockee(calepinage),
                                   calepinage=calepinage)['produits'].get('module')
    except Exception:  # noqa: BLE001 — un matériel illisible ne fabrique pas de refus
        logger.warning('Lot 69 : panneau du couple illisible (calepinage %s).',
                       getattr(calepinage, 'pk', None), exc_info=True)
        return None
    if module in (None, ''):
        return None
    pose = cablage_de_la_pose(company, calepinage.pk)
    if not (pose or {}).get('nb_panneaux'):
        return None
    # Lot 70 (R5, cohérence des trois juges) — la pose juge D'ABORD, comme « Prêt à envoyer ? » et la remise à
    # jour du devis : un refus bloquant de la pose refuse le couple même quand le balayage de ventes le dit
    # « sous réserve » (sinon il ne restait que la dérogation électrique, ouverte à tout rôle) ; aucun refus
    # de la pose ⇒ aucun refus. Le verdict de ventes ne décide seul que quand la pose ne juge pas (``None``).
    refus_pose = refus_du_couple_sur_la_pose(company, calepinage.pk, module, designe['produit_id'])
    if refus_pose == []:
        return None
    verdict = None
    if not refus_pose:
        try:
            verdict = compatibilite_du_materiel(module, designe['produit_id'], company)['panneau_onduleur']
        except Exception:  # noqa: BLE001 — un verdict illisible ne fabrique pas de refus
            logger.warning('Lot 69 : verdict du couple illisible (calepinage %s).',
                           getattr(calepinage, 'pk', None), exc_info=True)
            return None
        if (verdict or {}).get('statut') != 'incompatible':
            return None

    def nom(identifiant):
        produit = get_produit_scoped(company, identifiant)
        return getattr(produit, 'nom', None) or 'désigné'

    # Rejeu du 21/12 (ACAL2145) — la pose juge le couple : ses chiffres (ceux de l'étape Électrique), jamais ceux
    # de la configuration supposée par le balayage de ventes.
    raisons = [str(r).rstrip(' .') for r in (refus_pose or (verdict or {}).get('raisons') or ()) if r]
    return {'panneau': nom(module), 'onduleur': nom(designe['produit_id']),
            'raison': ' ; '.join(raisons) or 'aucune configuration de chaînes ne passe'}


def _refuser_couple_incompatible(calepinage, user, accorde=None):
    """Lot 69 (fondateur, 21/12/2026) — couple incompatible ⇒ ``DevisRefuse`` 409 ``couple_incompatible``
    nommant ``onduleur_produit``, marqué ``passe_outre`` pour le seul Directeur. Passé outre (``accorde``) ⇒
    rend le couple, que l'appelant écrit au journal une fois le devis rendu ; ``None`` quand rien n'est à
    refuser."""
    from core import passe_outre

    couple = _couple_incompatible(calepinage)
    if couple is None:
        return None
    if accorde is None:
        accorde = passe_outre.accorde(user=user)
    if accorde:
        return couple
    detail = REFUS_COUPLE_INCOMPATIBLE % couple
    raise DevisRefuse(detail, champ=CHAMP_COUPLE_INCOMPATIBLE, statut=409, donnees=passe_outre.marquer(
        {'detail': detail, 'code': CODE_COUPLE_INCOMPATIBLE, 'champ': CHAMP_COUPLE_INCOMPATIBLE}, user=user))


def _garde_electrique(calepinage, derogation, user, *, geste, couple_passe_outre=None):
    """ACAL170 — ``garde_publication`` traduite en refus du pont devis.

    Rejeu du 21/12 (ACAL2145) — ``couple_passe_outre`` : le couple que le Directeur vient de passer outre. Sans
    dérogation saisie, ses bloquants de chaîne (:data:`CODES_BLOQUANTS_DU_COUPLE`) sont couverts par ce passe-outre
    (une dérogation consignée, motif :data:`MOTIF_COUPLE_PASSE_OUTRE`) ; il ne reste au refus que les autres
    bloquants, nommés.

    Bloquant sans dérogation ⇒ 422 ``{detail, electrique{verdict,
    bloquants, derogation_possible}}`` (contrat
    ``calepinage_publication_electrique.json``) ; dérogation illisible ou
    sans motif ⇒ 400 nommant ``derogation_electrique``. N'écrit rien.
    """
    from .bloquants_en_mots import en_mots
    from .electrique import (
        CHAMP_DEROGATION_PUBLICATION, EntreeInvalide, PublicationBloquee,
        garde_publication,
    )

    try:
        return garde_publication(calepinage, derogation=derogation,
                                 user=user)
    except PublicationBloquee as refus:
        restants = list(refus.bloquants)
        detail = ("Le verdict électrique est bloquant : le devis n'est pas "
                  f"{geste}.")
        if couple_passe_outre is not None and derogation is None:
            restants = [b for b in restants if b.get('code') not in CODES_BLOQUANTS_DU_COUPLE]
            if not restants:
                return garde_publication(calepinage, user=user, derogation={
                    'motif': MOTIF_COUPLE_PASSE_OUTRE % couple_passe_outre})
            detail = REFUS_APRES_PASSE_OUTRE % geste
        raise DevisRefuse(detail, champ='electrique', statut=422, donnees={
            'detail': detail,
            'electrique': {'verdict': 'bloquant',
                           'bloquants': [en_mots(b) for b in restants],  # lot 42 : sans sigle
                           'derogation_possible': True},
        }) from None
    except EntreeInvalide as refus:
        raise DevisRefuse(str(refus), champ=(
            refus.champ or CHAMP_DEROGATION_PUBLICATION)) from None


def _consigner_et_servir(calepinage, garde, *, user=None):
    """ACAL170 — consigne la dérogation (fil + chatter) et rend la clé
    ``electrique`` de la réponse ``{verdict, manquantes, derogation}``."""
    from .electrique import consigner_derogation_publication
    from .pret_a_envoyer import points_a_regler  # ACAL934 / ACAL1937 — le nombre du rail

    trace = garde.get('derogation')
    derogation = None
    if trace:
        consigner_derogation_publication(calepinage, trace, user=user)
        derogation = {
            'motif': trace['motif'],
            'auteur': {'id': trace.get('auteur_id'),
                       'nom_complet': trace['auteur']},
            'horodatage': trace['horodatage'],
        }
    return {'verdict': garde['verdict'],
            'manquantes': list(garde.get('manquantes') or ()),
            'etat': garde['etat'], 'points': points_a_regler(calepinage, garde),
            'derogation': derogation}


def _poser_affiche(calepinage, devis):
    """ACAL98 (C-ACAL-107) — l'affiche 3D du calepinage COPIÉE sur le devis
    (``apps.ventes.services.poser_affiche_depuis``, clé du devis, jamais une
    clé partagée). Best-effort : un magasin injoignable ne fait pas échouer
    une génération déjà réussie (le PDF se rend alors sans affiche)."""
    cle = getattr(calepinage, 'roof_image', None)
    if not cle:
        return
    from apps.ventes.services import poser_affiche_depuis

    try:
        poser_affiche_depuis(devis, cle)
    except Exception:  # cf. docstring
        logger.warning('ACAL98 : affiche non copiée du calepinage %s',
                       getattr(calepinage, 'pk', None), exc_info=True)


def _devis_lie_actif(calepinage):
    """ACAL33 — le devis lié s'il est ACTIF (même société), sinon ``None``."""
    from apps.ventes.selectors import get_devis_by_pk

    if not calepinage.devis_id:
        return None
    lie = get_devis_by_pk(calepinage.devis_id)
    if (lie is None or lie.company_id != calepinage.company_id
            or not getattr(lie, 'is_active', True)):
        return None
    return lie


def _lier(calepinage, devis, *, user=None):
    """``lier_devis`` dont le refus devient un 409 NOMMÉ (jamais un 500)."""
    from .liens import LiaisonRefusee, lier_devis

    try:
        lier_devis(calepinage, devis.pk, user=user)
    except LiaisonRefusee as refus:
        raise DevisRefuse(str(refus), champ='devis', statut=409) from None


def _refuser_montants_differents(brouillon, montants):
    """ACON49 — une génération DÉDUPLIQUÉE ne change jamais en silence les
    montants demandés : TVA ou remise différente du brouillon rendu ⇒ 409
    nommant le champ (le brouillon se modifie depuis le devis), rien écrit."""
    for cle, quoi, geste in (('taux_tva', 'à {} %', 'la TVA'),
                             ('remise_globale', 'avec une remise de {} %',
                              'la remise')):
        actuel = getattr(brouillon, cle, None)
        if cle in montants and actuel is not None and montants[cle] != actuel:
            message = (f"Le devis {brouillon.reference} existe déjà "
                       f"{quoi.format(_pourcentage_lisible(actuel))} : "
                       f"changez {geste} depuis le devis.")
            raise DevisRefuse(message, champ=cle, statut=409,
                              donnees={cle: message})


def _pourcentage_lisible(valeur):
    """ACON49 — ``Decimal('20.00')`` ⇒ ``'20'``, ``5.50`` ⇒ ``'5,5'``."""
    texte = f'{valeur:f}'
    if '.' in texte:
        texte = texte.rstrip('0').rstrip('.')
    return texte.replace('.', ',')


def _montants(taux_tva, remise_globale, Decimal):
    """Les deux montants optionnels — absents, on laisse les DÉFAUTS ventes.

    On ne réinvente pas un taux de TVA ni une remise « par défaut » ici : ce
    que l'appelant ne dit pas, le service ventes le décide comme il le décide
    pour tous ses autres appelants.
    """
    from .valeurs import nombre_fini

    montants = {}
    for cle, libelle, brut in (('taux_tva', 'Taux de TVA', taux_tva),
                               ('remise_globale', 'Remise globale',
                                remise_globale)):
        if brut in (None, ''):
            continue
        # ACAL277 — un pourcentage FINI dans [0, 100], deux décimales au
        # plus : « NaN », « 123456 », « 150 » ou « -5 » sont refusés en
        # nommant le champ, jamais un 500 ni un devis aberrant.
        nombre_fini(brut, cle, libelle=libelle, mini=0, maxi=100,
                    decimales=2, erreur=DevisRefuse)
        montants[cle] = Decimal(str(brut))
    return montants


def _onduleur_juge(calepinage, devis, refus=None):
    """Lane E6e (T4-X5-010) — un refus de resynchro juge l'onduleur du DEVIS ; quand
    l'étape Électrique en désigne un AUTRE, la phrase le dit et nomme les deux. T4-X7-007 —
    elle ne propose plus de désigner l'onduleur du devis (geste qui ne lève pas un refus
    jugé sur ce même onduleur) : elle nomme les gestes qui le lèvent (un autre module à
    l'étape Électrique, ou un autre onduleur dans le devis). ``''`` sinon (refus inchangé)."""
    from apps.stock.selectors import get_produit_scoped
    from apps.ventes.selectors_calepinage import lignes_produits_calepinage
    from apps.ventes.services import classer_produit

    from .electrique import entree_stockee

    try:
        designe = int((entree_stockee(calepinage) or {}).get('onduleur_produit'))
    except (TypeError, ValueError):
        return ''
    onduleurs = [li['produit'] for li in lignes_produits_calepinage(devis)
                 if (classer_produit(li['produit'].nom or li['designation']) or '').startswith('onduleur')]
    produit = get_produit_scoped(calepinage.company, designe)
    if not onduleurs or produit is None or designe in {o.pk for o in onduleurs}:
        return ''
    du_devis = onduleurs[0].nom
    from .variantes import onduleur_designe_a_la_main  # revue du 26/11 : un onduleur repris n'est pas « désigné »
    mot = 'désigné' if onduleur_designe_a_la_main(calepinage) else 'repris de l’original'
    phrase = (f" L'étape Électrique juge l'onduleur {mot} « {produit.nom} » ; ce devis porte "
              f"« {du_devis} », c'est lui que ce refus juge : désigner un onduleur à l'étape "
              f"Électrique ne le change pas.")
    if getattr(refus, 'code', '') == 'couple_incompatible':  # ventes.domain.resynchronisation.COUPLE_INCOMPATIBLE
        phrase += (f" Pour lever ce refus, choisissez un autre module à l'étape Électrique "
                   f"(Matériel électrique), ou remplacez « {du_devis} » dans le devis, puis "
                   f"resynchronisez.")
    return phrase


def _avant_resynchro(calepinage, devis_id):
    """``(variante, layout)`` — les décisions d'ENTRÉE de « Resynchroniser le devis », partagées avec
    son aperçu (ACAL1320) : feu vert, document (celui de la VARIANTE qui porte ``devis_id``),
    refus de lecture seule (409). N'écrit rien."""
    from .feu_vert import GESTE_DEVIS, verifier_avant_publication

    verifier_avant_publication(calepinage, geste=GESTE_DEVIS)
    layout = _exiger_layout(calepinage)
    # ACON6/ACON80 — un devis porté par une variante de CE calepinage suit
    # le document de la variante ; tout autre ``devis_id`` est ignoré.
    from ..selectors import variante_portant_le_devis

    variante = variante_portant_le_devis(calepinage, devis_id)
    if variante is not None:
        layout = _exiger_layout(variante)
    _refuser_pans_superposes(variante or calepinage)
    # ACAL373 — agricole / multi-villa : la raison de l'écran, 409, rien n'est
    # écrit (le refus de STATUT reste celui de ventes, revision_possible compris).
    from apps.ventes.selectors_calepinage import raison_lecture_seule_conception

    from .verrou import est_verrouille
    lie = (variante.devis if variante is not None
           else getattr(calepinage, 'devis', None))
    if lie is not None and not est_verrouille(calepinage, devis=lie):
        raison = raison_lecture_seule_conception(lie)
        if raison:
            raise DevisRefuse(raison, champ='roof_layout', statut=409,
                              donnees={'roof_layout': [raison]})
    return variante, layout


def _devis_a_resynchroniser(calepinage, variante, layout, surfaces_chiffrees):
    """``(devis, layout)`` — le devis lié (société bornée) et le document aux surfaces chiffrées
    (ACAL968 : absentes ⇒ la sélection écrite au devis), partagés avec l'aperçu (ACAL1320)."""
    from apps.ventes.selectors import get_devis_by_pk

    devis_id = (variante.devis_id if variante is not None
                else getattr(calepinage, 'devis_id', None))
    if not devis_id:
        raise DevisRefuse(
            "Aucun devis n'est rattaché à ce calepinage : utilisez d'abord "
            "« Générer le devis ».", champ='devis')
    devis = get_devis_by_pk(devis_id)
    company = getattr(calepinage, 'company', None)
    if devis is None or (company is not None
                         and devis.company_id != company.pk):
        raise DevisRefuse(f"Devis introuvable (#{devis_id}).", champ='devis')
    layout = _layout_des_surfaces(layout, surfaces_chiffrees if surfaces_chiffrees
                                  is not None else _selection_du_devis(devis, variante or calepinage))
    return devis, layout


def _designations_de(porteur, *, apercu_confirme=False):
    """D-ACAL-148 / 159 / 164 — les désignations de l'étape Électrique que la resynchro (et son
    aperçu) transmet à ``ventes``, qui les juge. Revue du 26/11 (D-ACAL-73) — ``apercu_confirme`` :
    la resynchro a été confirmée sur la carte d'aperçu ; sans lui, un devis ENVOYÉ ne les reçoit pas."""
    return {'onduleur': _onduleur_designe(porteur), 'batterie': _batterie_designee(porteur),
            'apercu_confirme': bool(apercu_confirme), 'onduleur_ecarte': _onduleur_repris_ecarte(porteur)}


def _onduleur_repris_ecarte(calepinage):
    """Critique lot 21-e (C1, D-ACAL-205) — ``{'produit_id', 'raison'}`` quand l'onduleur repris de
    l'original ne convient plus à la pose de la copie (:func:`raison_onduleur_repris_inadapte`), ``None``
    sinon. Transmis à la resynchronisation (``ventes`` : ``cible_des_designations(onduleur_ecarte=…)``),
    qui dit CETTE raison au lieu de « n'est plus désigné » quand le devis portait ce repris. Lecture seule."""
    from .variantes import onduleur_repris_valide

    raison = raison_onduleur_repris_inadapte(calepinage)
    repris = onduleur_repris_valide(getattr(calepinage, 'resultat', None)) if raison is not None else None
    if repris is None:
        return None
    return {'produit_id': repris.get('onduleur_produit'), 'raison': raison}


#: Revue du 26/11 — l'aperçu confirmé ne décrit plus ce que la resynchronisation écrirait (contrat
#: ``calepinage_apercu_resync.json``, ``reponse_409_apercu_perime``).
MESSAGE_APERCU_PERIME = "L'aperçu a changé depuis son affichage : relancez-le avant de confirmer."
CODE_APERCU_PERIME = 'apercu_perime'


def _exiger_apercu_a_jour(devis, layout, designations, apercu_confirme, jeton_apercu):
    """La confirmation est LIÉE à l'aperçu : ``apercu_confirme`` sans jeton ⇒ 400 nommant
    ``jeton_apercu`` ; un jeton qui ne décrit plus les entrées d'aujourd'hui ⇒ 409 ``apercu_perime``.
    Sans confirmation : rien à vérifier (les autres appelants n'appliquent rien de plus à un envoyé)."""
    if not apercu_confirme:
        return
    if not isinstance(jeton_apercu, str) or not jeton_apercu:
        raise DevisRefuse("La confirmation de l'aperçu doit renvoyer son jeton : relancez l'aperçu.",
                          champ='jeton_apercu')
    from apps.ventes.services import jeton_de_resynchronisation

    if jeton_de_resynchronisation(devis, layout, designations) != jeton_apercu:
        raise DevisRefuse(MESSAGE_APERCU_PERIME, champ='jeton_apercu', statut=409,
                          donnees={'detail': MESSAGE_APERCU_PERIME, 'code': CODE_APERCU_PERIME})


def _refus_de_resynchro(calepinage, devis, refus):
    """Le ``SyncLayoutError`` de ventes traduit en 409 du pont (``revision_possible`` compris),
    l'onduleur jugé nommé (E6e) — le même pour la resynchro et son aperçu."""
    detail = refus.detail + _onduleur_juge(calepinage, devis, refus)
    # Passe-outre du directeur (vague 2) — le gel par statut, marqué pour le seul Directeur (``{}`` sinon).
    return DevisRefuse(detail, champ='devis', statut=409,
                       donnees={'detail': detail, 'revision_possible': refus.revision_possible,
                                **(getattr(refus, 'passe_outre', None) or {})})


def resynchroniser_devis(calepinage, *, user=None,
                         derogation_electrique=None, devis_id=None,
                         surfaces_chiffrees=None, apercu_confirme=False, jeton_apercu=None,
                         version_si_envoye=True, version_annoncee=False):
    """CAL25 — resynchronise le devis lié sur la conception COURANTE.

    Revue du 26/11 (D-ACAL-73) — ``apercu_confirme`` : vrai SEULEMENT quand le vendeur confirme la
    carte d'aperçu (vue ``sync-devis``) ; faux (tous les autres appelants), un devis ENVOYÉ ne reçoit
    pas l'onduleur / la batterie désignés et une phrase le dit. ``jeton_apercu`` (obligatoire avec
    ``apercu_confirme``) : le ``jeton`` de l'aperçu ; s'il ne décrit plus les entrées d'aujourd'hui,
    409 ``apercu_perime`` et rien n'est écrit.

    ACAL968 — ``surfaces_chiffrees`` absent : la sélection ÉCRITE au devis
    (``choixConception.surfacesChiffrees``) est relue ; aucune ⇒ tout.

    ACON6 — ``devis_id`` : le devis à resynchroniser, lu par
    ``selectors.conception_du_devis`` (un devis porté par une VARIANTE suit
    le document de la variante, jamais celui du calepinage).

    Le service ventes fait le travail chirurgical (quantités, batterie,
    onduleur accordé au scénario) et PRÉSERVE prix négociés, remises, sections
    et notes. Son 409 sur un devis émis — avec ``revision_possible`` — remonte
    TEL QUEL : le bon geste est « Réviser », et l'écran doit lire exactement ce
    que dit la porte d'écriture.

    Returns:
        Le dictionnaire du service ventes (``inchange``, ``lignes_ajoutees``,
        ``avertissements``…), inchangé.

    Raises:
        DevisRefuse: aucun devis lié (400, le message NOMME le geste
            « Générer le devis »), ou refus 409 du serveur ventes propagé.

    Lot 69 (D-ACAL-73, fondateur 21/12/2026) — un devis ENVOYÉ lié ou porté par une variante (:func:`cree_une_version`)
    n'est plus corrigé sur place : la V+1 est créée par la révision de ventes, le calepinage y est
    re-lié et la mise à jour s'y applique ; la réponse porte ``version_creee``. La V1 garde lignes,
    totaux, statut, PDF et lien public. Une seconde mise à jour trouve la V+1 brouillon : sur place.

    ``version_si_envoye`` — vrai pour les gestes du CALEPINAGE (« Mettre à jour le devis », l'assistant) ;
    faux pour l'écriture de la conception DEPUIS le devis dans Ventes (``sync-layout`` / ``layout``,
    ``ventes.domain.resynchronisation.ecrire_conception_du_devis``) : la décision du 21/12/2026 ne vise
    que « Mettre à jour le devis », ce chemin garde la correction sur place tracée (QJR557, ACAL41).

    Critique lot 69, point 2 (D-ACAL-73 : on le dit AVANT de le faire) — la V+1 ne naît que d'un geste
    qui l'a annoncée : l'aperçu confirmé (``apercu_confirme``) ou la publication de l'assistant, dont
    l'aperçu annonce la version (``version_annoncee``). Sinon :func:`_envoye_sans_apercu`.
    """
    variante, layout = _avant_resynchro(calepinage, devis_id)
    # Passe-outre du directeur (vague 2) — la resynchro RÉELLE d'un devis figé est franchie à son entrée
    # (en-tête + Directeur ; jamais un devis inactif, agricole ou multi-villa) ; sans lui : no-op.
    # Jamais dans ``_avant_resynchro`` : l'aperçu la partage et n'écrit rien (aucune trace à poser).
    from apps.ventes.selectors_calepinage import passe_outre_conception
    passe_outre_conception(variante.devis if variante is not None else getattr(calepinage, 'devis', None))
    # ACAL170 — même cliquet électrique que la génération, AVANT toute
    # écriture (un devis ENVOYÉ suit le même refus).
    garde = _garde_electrique(calepinage, derogation_electrique, user,
                              geste='resynchronisé')
    devis, layout = _devis_a_resynchroniser(calepinage, variante, layout, surfaces_chiffrees)
    if version_si_envoye:  # critique lot 69, point 6 : la route Ventes garde son comportement d'avant le lot
        _refuser_envoye_signe(devis)
    designations = _designations_de(variante or calepinage, apercu_confirme=apercu_confirme)
    _exiger_apercu_a_jour(devis, layout, designations, apercu_confirme, jeton_apercu)

    envoye = version_si_envoye and cree_une_version(calepinage, variante, devis)
    if envoye and not (apercu_confirme or version_annoncee):
        resultat = _envoye_sans_apercu(calepinage, variante, devis, layout, user, designations)
    elif envoye:
        # Lot 69 (D-ACAL-73, fondateur 21/12/2026) — un devis ENVOYÉ ne bouge plus : la V+1 naît par la
        # révision de ventes, le calepinage y est re-lié, la mise à jour s'y applique. Une seule
        # transaction : un refus (ou rien à changer) défait la V+1 et le lien, la V1 reste active.
        from django.db import transaction

        try:
            with transaction.atomic():
                v2 = _version_suivante(calepinage, variante, devis, user)
                resultat = _resynchroniser_sur(calepinage, variante, v2, layout, user, designations,
                                               forcer_etudes=True)
                if resultat.get('inchange'):
                    transaction.set_rollback(True)
        except DevisRefuse:
            # Critique lot 69, point 8 — le refus a défait la V+1 en base : le lien en mémoire suit.
            _relier_en_memoire(calepinage, variante, devis)
            raise
        if resultat.get('inchange'):
            # Rien n'a été écrit : le lien en mémoire revient à la V1.
            _relier_en_memoire(calepinage, variante, devis)
        else:
            resultat['version_creee'] = _version_creee(devis, v2, user)
    else:
        resultat = _resynchroniser_sur(calepinage, variante, devis, layout, user, designations)
    resultat['electrique'] = _consigner_et_servir(calepinage, garde,
                                                  user=user)
    return resultat


def _relier_en_memoire(calepinage, variante, devis):
    """Le lien EN MÉMOIRE revient à ``devis`` (la V1) quand la transaction de la V+1 est défaite."""
    if variante is not None:
        variante.devis_id = devis.pk
    else:
        calepinage.devis_id = devis.pk


CODE_VERSION_A_CONFIRMER = 'version_a_confirmer'


def _envoye_sans_apercu(calepinage, variante, devis, layout, user, designations):
    """Critique lot 69, point 2 — devis ENVOYÉ, geste sans aperçu confirmé : aucune version n'est créée.
    La resynchronisation est jouée sur la V1 dans une transaction : rien à changer ⇒ la réponse d'avant
    le lot (200, désignations retenues et dites) ; sinon tout est défait et un 409
    ``version_a_confirmer`` annonce la version que l'aperçu confirmé créera."""
    from django.db import transaction

    with transaction.atomic():
        resultat = _resynchroniser_sur(calepinage, variante, devis, layout, user, designations)
        if resultat.get('inchange'):
            return resultat
        transaction.set_rollback(True)
    annonce = annonce_de_version(devis, (getattr(devis, 'version', None) or 1) + 1, lit_les_devis(user),
                                 'la mise à jour')
    message = (f"{annonce['message']} Rien n'a été écrit : ouvrez l'aperçu de la mise à jour dans "
               "l'atelier pour voir le changement et le confirmer.")
    raise DevisRefuse(message, champ='devis', statut=409, donnees={
        'detail': message, 'code': CODE_VERSION_A_CONFIRMER, 'version_annoncee': annonce})


def cree_une_version(calepinage, variante, devis):
    """Lot 69 (D-ACAL-73) — vrai quand « Mettre à jour le devis » crée une version suivante au lieu
    d'écrire sur ``devis`` : un devis ENVOYÉ, actif, NON signé électroniquement, lié DIRECTEMENT à ce
    calepinage ou porté par une de ses VARIANTES (lot 69, suite : la variante suit la V+1 comme le
    calepinage, :func:`_relier_variante_a_la_version`). Un brouillon se met à jour sur place ; accepté /
    refusé / expiré gardent le refus de ventes (409 ``revision_possible``). Lecture."""
    from apps.ventes.selectors_calepinage import devis_est_signe

    porte = (variante.devis_id == devis.pk if variante is not None
             else calepinage.devis_id == devis.pk)
    return (porte and getattr(devis, 'statut', None) == 'envoye'
            and getattr(devis, 'is_active', True) and not devis_est_signe(devis))


def _refuser_envoye_signe(devis):
    """Lot 69 (D-ACAL-73) — un devis ENVOYÉ déjà signé électroniquement n'est jamais écrit par la
    mise à jour (ni corrigé sur place, ni révisé d'ici) : 409, rien n'est écrit. Lecture."""
    from apps.ventes.selectors_calepinage import devis_est_signe

    if getattr(devis, 'statut', None) == 'envoye' and devis_est_signe(devis):
        message = ("Ce devis est déjà signé par le client : la mise à jour ne peut pas le modifier. "
                   "Rien n'a été écrit.")
        raise DevisRefuse(message, champ='devis', statut=409, donnees={'detail': message, 'code': 'signe'})


def _version_suivante(calepinage, variante, devis, user):
    """La V+1 de ``devis`` (révision de ventes) et le calepinage re-lié à elle (version figée
    « Version envoyée — <réf.> » comprise) — ou, devis porté par ``variante``, cette variante re-liée
    à elle (le calepinage garde son propre devis). Refus de la révision ⇒ 409 nommé ; re-liaison
    impossible ⇒ 409 (l'appelant défait tout). À appeler DANS une transaction."""
    from apps.ventes.services import RevisionError, reviser_pour_la_conception

    from .liens import relier_au_devis_revise

    try:
        v2 = reviser_pour_la_conception(devis, user=user)
    except RevisionError as refus:
        donnees = {'detail': refus.message, 'code': refus.code or ''}
        if refus.successeur:
            donnees['successeur'] = refus.successeur
        raise DevisRefuse(refus.message, champ='devis', statut=409, donnees=donnees) from None
    relie = (_relier_variante_a_la_version(variante, devis, v2) if variante is not None
             else relier_au_devis_revise(devis, v2, user=user) is not None)
    if not relie:
        message = (f"La nouvelle version du devis {devis.reference} n'a pas pu être reliée à ce "
                   "calepinage : rien n'a été écrit.")
        raise DevisRefuse(message, champ='devis', statut=409, donnees={'detail': message})
    if variante is None:
        calepinage.devis_id = v2.pk  # l'instance de la vue suit le lien écrit (jamais une sauvegarde périmée)
    return v2


def _relier_variante_a_la_version(variante, v1, v2):
    """Lot 69 (suite) — la variante qui portait la V1 envoyée porte désormais la V+1 (une variante,
    un devis). Écrite seulement si elle porte encore la V1 ; vrai quand le lien est écrit."""
    from ..models import CalepinageVariante

    ecrit = CalepinageVariante.objects.filter(
        pk=variante.pk, company_id=variante.company_id, devis_id=v1.pk).update(devis_id=v2.pk)
    if ecrit:
        variante.devis_id = v2.pk
    return bool(ecrit)


def _version_creee(v1, v2, user):
    """La clé ``version_creee`` de la réponse : la V+1 créée, la version envoyée qu'elle remplace, et la
    phrase qui le dit. D-ACAL-106 — sans le droit de lire les devis, ni référence ni identifiant."""
    if not lit_les_devis(user):
        return {'version': v2.version, 'message': (
            f"Ce devis avait déjà été envoyé : la version {v2.version} a été créée et porte la "
            "mise à jour ; le devis envoyé ne change pas.")}
    return {'id': v2.pk, 'reference': v2.reference, 'version': v2.version,
            'remplace': {'id': v1.pk, 'reference': v1.reference},
            'message': (f"Ce devis avait déjà été envoyé : la version {v2.version} ({v2.reference}) a "
                        f"été créée et porte la mise à jour ; le devis envoyé {v1.reference} ne change pas.")}


def annonce_de_version(v1, version, lit, geste):
    """Lot 69 (D-ACAL-73) — l'ANNONCE, avant d'agir, de la version suivante qu'un geste créera : même
    forme que ``version_creee`` de la réponse, moins ce qui n'existe pas encore (identifiant et
    référence de la version créée). ``geste`` : « la mise à jour » ou « la publication ». ``lit`` : le
    droit de lire les devis (D-ACAL-106, :func:`lit_les_devis`) ; sans lui, ni référence ni identifiant.
    Partagée par l'aperçu de resynchronisation et l'assistant : une seule règle."""
    if lit:
        return {'version': version, 'remplace': {'id': v1.pk, 'reference': v1.reference},
                'message': (f"Ce devis a déjà été envoyé : {geste} créera la version {version}, "
                            f"le devis envoyé {v1.reference} ne change pas.")}
    return {'version': version, 'message': (
        f"Ce devis a déjà été envoyé : {geste} créera la version {version}, "
        "le devis envoyé ne change pas.")}


def _resynchroniser_sur(calepinage, variante, devis, layout, user, designations, forcer_etudes=False):
    """La resynchronisation de ventes jouée sur ``devis`` ; son refus traduit en 409 du pont.

    Lot 69 (version2-duree) — ``forcer_etudes`` : la V+1 d'un devis envoyé reçoit ses études UNE fois,
    forcées, dans la transaction de la création (plus de second calcul au commit de la révision).
    """
    from apps.ventes.services import SyncLayoutError, resynchroniser_conception

    try:
        # ACAL34 — l'enveloppe ventes UNIQUE : resynchro + quatre études
        # (étude horaire, profils… décrivent les lignes). L'annonce
        # layout_finalise depuis le module est branchée par D02-T14.
        # ACAL38 — la resynchro du MODULE annonce enfin ``layout_finalise``
        # (UNE fois) : le rattachement n'écrit plus rien sur un calepinage
        # existant (plus de miroir), et l'abonné crm note la conception.
        # ACAL98 — l'affiche du calepinage suit (copie sous la clé du devis).
        # ACON6/ACON80 — un devis porté par une VARIANTE ne reçoit JAMAIS
        # l'affiche du conteneur C1 (image client de /proposal et du PDF).
        resultat = resynchroniser_conception(
            devis, layout, user, emettre=True,
            roof_image=None if variante is not None else (
                getattr(calepinage, 'roof_image', None) or None),
            # D-ACAL-148 / 159 — la MÊME décision que « Générer le devis » (ventes la juge).
            designations=designations,
            **({'forcer_etudes': True} if forcer_etudes else {}))
    except SyncLayoutError as refus:
        raise _refus_de_resynchro(calepinage, devis, refus) from refus
    return dict(resultat or {})
