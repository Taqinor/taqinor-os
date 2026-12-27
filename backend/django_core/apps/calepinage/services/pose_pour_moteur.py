"""ACAL2018 (D-ACAL-97) — la FAÇADE de la pose du calepinage pour le moteur unique.

Le moteur (``apps/ventes/conception/``) ne lit jamais ``simulation.py`` : il
passe par ces deux fonctions, porte ``services`` du calepinage.

* :func:`pose_servie` — ce que le toit tracé dit au moteur, LU sans rien
  écrire : ``{nb_panneaux, kwc, complete, a_la_main, empreinte_pose,
  manquants, module_produit}`` (``module_produit`` : le module posé,
  ADEV150). ``complete`` = la simulation peut partir (mêmes manques, mot
  pour mot, que ``services/manquants_simulation.py``, plus le module ou
  l'onduleur non désigné) ; ``a_la_main`` = la marque ``geometry.poseManuelle``
  écrite par l'outil de toiture (relecture E6 M2), sinon (document d'avant la
  marque) le compte POSÉ diffère du compte demandé (``neededPanels``) ; une pose
  portée par les seules surfaces hors toit (champ au sol, ombrière, façade) n'a
  ni marque ni compte demandé : incomplète, elle donne quand même la taille (ACAL2175).
* :func:`simuler_pose` — la production de LA simulation de la pose
  (``simulation.simuler_calepinage``, non modifiée, une seule simulation) pour
  le matériel du moteur ; ``Calepinage.resultat`` en garde le DÉTAIL au même
  ``hash_entree`` (c'est ce que ``simuler_calepinage`` écrit déjà, rien
  d'autre). Une pose incomplète n'est jamais simulée.
"""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar

from .devis_apercu import onduleur_du_devis, sans_onduleur_du_devis

#: Lot 69 — le matériel IMPOSÉ par le moteur à la dernière simulation de la pose (``{module, onduleur}`` :
#: désignations), noté pour la tâche qui relance le moteur : son refus « matériel divergent » nomme les deux.
_MATERIEL_SIMULE = ContextVar('materiel_simule_par_le_moteur', default=None)


@contextmanager
def noter_materiel_simule():
    """Lot 69 — le temps du bloc, :func:`simuler_pose` note dans le dictionnaire rendu les désignations du
    matériel que le moteur lui a imposé (clés ``module`` / ``onduleur``) ; vide quand rien n'a été imposé
    (la pose a été simulée avec le matériel que lit le calepinage). Hors du bloc, rien n'est noté."""
    note = {}
    jeton = _MATERIEL_SIMULE.set(note)
    try:
        yield note
    finally:
        _MATERIEL_SIMULE.reset(jeton)


def _noter_materiel_simule(resolu):
    note = _MATERIEL_SIMULE.get()
    if note is None:
        return
    note.clear()
    if resolu is None:  # rien d'imposé : la pose est simulée avec le matériel que lit le calepinage
        return
    designations = resolu.get('designations') or {}
    note.update({role: str(designations.get(role) or '').strip() for role in ('module', 'onduleur')})


def _calepinage(company, calepinage_id):
    from ..models import Calepinage

    if company is None or not calepinage_id:
        return None
    return Calepinage.objects.filter(company=company, pk=calepinage_id).first()


def _compte_demande(layout):
    """La somme des ``neededPanels`` des pans qui en portent, ``None`` sans aucun.

    ACAL2167 (D-ACAL-318) — l'outil n'écrit plus ce nombre pour un pan en automatique
    (``neededAuto``) : un tel pan sans nombre n'a rien demandé d'autre que ce qu'il pose, il
    compte pour ses panneaux posés. Un document qui porte encore le nombre se lit comme avant."""
    zones = (layout or {}).get('zones') if isinstance(layout, dict) else None
    portes, automatiques = [], 0
    for zone in zones or []:
        if not isinstance(zone, dict):
            continue
        nombre = zone.get('neededPanels')
        if isinstance(nombre, (int, float)) and not isinstance(nombre, bool):
            portes.append(nombre)
        elif zone.get('neededAuto') is True and isinstance(zone.get('geometry'), dict):
            automatiques += zone['geometry'].get('count') or 0
    return int(sum(portes) + automatiques) if portes else None


def _a_la_main(layout, nb):
    """Relecture E6 M2 — la marque ``zones[].geometry.poseManuelle`` que l'outil de toiture
    ÉCRIT à l'export (``hasManualEdits``) : vrai dès qu'un pan posé la porte à vrai. Un
    document enregistré AVANT cette marque (un pan posé sans elle) garde la règle d'avant :
    compte posé ≠ somme des ``neededPanels`` (fausse pour un toit trop petit pour la cible)."""
    zones = [z for z in (layout or {}).get('zones') or [] if isinstance(z, dict)]
    marques = [(z.get('geometry') or {}).get('poseManuelle') for z in zones
               if isinstance(z.get('geometry'), dict) and (z['geometry'].get('count') or 0)]
    if marques and all(isinstance(m, bool) for m in marques):
        return any(marques)
    demande = _compte_demande(layout)
    return bool(nb) and demande is not None and nb != demande


def _pose_hors_toit_seule(mesures):
    """ACAL2175 — tous les panneaux posés le sont HORS du toit (champ au sol, ombrière, façade :
    ``poseSurfaces``), d'après LE compte de :func:`mesures.mesures_du_document`. Rien n'y vient
    de la facture : ``zones`` ne porte ni marque ni ``neededPanels``."""
    kinds = {pan['kind'] for pan in mesures['pans'] if pan['modules'] > 0}
    return bool(kinds) and 'toit' not in kinds


def _manquants(calepinage, materiel=None, variante=None):
    """``(contexte, meta, manquants)`` — manques de la simulation de cette pose (ou de la
    conception de ``variante``)."""
    from .manquants_simulation import manquants_de_simulation
    from .simulation import SimulationRefusee, construire_contexte, fichier_meteo_depose
    from .simulation_auto import _manquants_du_materiel

    try:
        contexte, meta = construire_contexte(calepinage, materiel=materiel,
                                             layout=None if variante is None else variante.roof_layout)
    except SimulationRefusee as refus:
        return None, None, list(refus.manquants or [{'champ': refus.champ or 'simulation',
                                                     'motif': refus.motif, 'cible': None}])
    manquants = manquants_de_simulation(contexte, meta, fichier_depose=fichier_meteo_depose(calepinage))
    return contexte, meta, manquants + _manquants_du_materiel(contexte, calepinage)


def pose_servie(company, calepinage_id):
    """La pose du calepinage ``calepinage_id`` de ``company`` (``None`` s'il est
    introuvable pour elle), lue sans aucune écriture."""
    from .devis_retenu import lecture_de_liste
    from .mesures import mesures_du_document
    from .modules_pans import _produit_du_module_pose

    calepinage = _calepinage(company, calepinage_id)
    if calepinage is None:
        return None
    layout = calepinage.roof_layout if isinstance(calepinage.roof_layout, dict) else {}
    mesures = mesures_du_document(layout)
    # Bascule 15 — lue PAR le moteur pendant le calcul de la conception du lead (``pose_reelle``) :
    # la conception rangée y est lue telle quelle, sans rien du moteur (ni péremption, ni relance
    # en file : sinon chaque relance d'un lead à calepinage remettait une relance d'elle-même en
    # file, et son marqueur restait « en file » sous un jeton qu'aucune tâche ne prenait).
    with lecture_de_liste():
        _contexte, _meta, manquants = _manquants(calepinage)
        module_produit = _produit_du_module_pose(layout)
    nb = mesures['modules']
    complete = bool(nb) and not manquants
    # ACAL2175 — une pose COMPLÈTE donne déjà la taille au moteur (décision du 18/12/2026), avec le
    # module qu'il choisit : seule la pose hors toit incomplète laissait la facture dimensionner.
    a_la_main = bool(nb) and (_pose_hors_toit_seule(mesures) and not complete or _a_la_main(layout, nb))
    return {'nb_panneaux': nb, 'kwc': mesures['kwc'], 'complete': complete, 'a_la_main': a_la_main,
            'empreinte_pose': calepinage.layout_hash or '', 'manquants': manquants,
            'module_produit': module_produit}


def simuler_pose(calepinage, *, materiel=None, client=None, forcer=False, variante=None,
                 progression=None):
    """La production de la simulation de la pose, pour ``materiel`` (``{module,
    onduleur}`` : identifiants produit du moteur ; un rôle absent, ou désigné à
    l'étape Électrique, garde la résolution du calepinage). ``forcer`` : recalcule même sur une
    empreinte inchangée (Lot 69 : la consommation de la conception n'y compte pas).
    ``variante`` (ACAL2019) : SA conception est simulée et SON résultat écrit, jamais celui du
    calepinage ; la reprise PVGIS, propre à la pose principale, n'est ni programmée ni oubliée.
    Rend ``{complete: False, manquants}`` sans
    simuler quand la pose est incomplète, sinon ``{complete: True,
    production_annuelle, production_mensuelle, hash_entree}``."""
    from .devis_retenu import lecture_de_liste
    from .electrique import entree_stockee, resoudre_materiel
    from .equipements import onduleur_d_une_autre_option
    from .simulation import CLE_SIMULATION, SimulationRefusee, simuler_calepinage
    from .simulation_auto import coupure_pvgis, oublier_reprise_pvgis, programmer_reprise_pvgis

    entree = entree_stockee(calepinage) or {}
    # ACAL1666 — un rôle DÉSIGNÉ à l'étape Électrique garde la main, comme à la relecture
    # (``electrique.resoudre_materiel`` : la désignation explicite de l'entrée d'abord). Le
    # matériel du moteur l'écrasait ici : la simulation rangée portait l'empreinte d'un AUTRE
    # onduleur que celui que relit ``GET resultat/`` (``electrique.resultat_calepinage``),
    # périmée dès son écriture — « Simuler » finissait sur « pas à jour » et « Réessayer » bouclait.
    imposes = {'%s_produit' % role: pk for role, pk in (materiel or {}).items()
               if pk and entree.get('%s_produit' % role) in (None, '')}
    # Bascule 15 — jumeau de :func:`pose_servie` : simulée PAR le moteur (``porte_calepinage.
    # simuler_la_pose``) pendant le calcul de la conception du lead ; la résolution du matériel (un
    # rôle non imposé se lit par la conception du lead), le contrôle et la simulation lisent la
    # conception rangée telle quelle (ni péremption, ni relance remise en file pendant la relance).
    with lecture_de_liste():
        if imposes.get('onduleur_produit') and onduleur_du_devis(calepinage) is not None:
            # Lot 69 (rejeu 33 : UN onduleur par calepinage, celui que le devis prendra, PARTOUT) —
            # sans désignation ni devis lié, le calepinage lit l'onduleur que « Générer le devis »
            # prendrait (« proposé par le calcul ») : l'imposer ici simulait la pose avec celui de la
            # conception, périmée dès son écriture (« le matériel retenu par le moteur n'est pas celui
            # que lit le calepinage » sur une pose neuve). La simulation lit celui que l'écran montre.
            del imposes['onduleur_produit']
        elif onduleur_d_une_autre_option(calepinage, imposes.get('onduleur_produit')):
            # Lot 90, A16 — devis lié : le moteur donne l'hybride d'« avec batterie » d'abord, l'étape Électrique
            # lit l'onduleur de l'option que la pose porte. L'imposer périmait la simulation dès son écriture.
            del imposes['onduleur_produit']
        resolu = (resoudre_materiel(calepinage.company, {**entree, **imposes}, calepinage=calepinage)
                  if imposes else None)
        _noter_materiel_simule(resolu)
        de_variante = {} if variante is None else {'variante': variante}
        _contexte, _meta, manquants = _manquants(calepinage, materiel=resolu, **de_variante)
        if manquants:
            return {'complete': False, 'manquants': manquants}
        try:
            suite = {} if variante is None else {'variante': variante, 'progression': progression}
            rendu = simuler_calepinage(calepinage, materiel=resolu, client=client, forcer=forcer, **suite)
        except SimulationRefusee as refus:
            # R27-1 — PVGIS muet : la simulation est reprise seule, plus tard
            if variante is None and coupure_pvgis(refus):
                programmer_reprise_pvgis(calepinage, (_meta or {}).get('hash_entree'))
            raise
    porteur = calepinage if variante is None else variante
    if variante is None:
        oublier_reprise_pvgis(calepinage.company_id, calepinage.pk)
    porteur.refresh_from_db(fields=['resultat'])
    production = (porteur.resultat or {}).get('production') or {}
    return {'complete': True, 'hash_entree': rendu.get('hash_entree')
            or ((porteur.resultat or {}).get(CLE_SIMULATION) or {}).get('hash_entree'),
            'production_annuelle': (production.get('total') or {}).get('p50_kwh'),
            'production_mensuelle': [m.get('p50_kwh') for m in production.get('mensuel') or []] or None}


def _chaines_de_la_pose(electrique):
    """``(nombre de chaînes, longueur commune ou None, panneaux raccordés)`` de l'affectation servie,
    câblage manuel compris ; ``(0, None, 0)`` tant que rien n'est câblé."""
    from collections import Counter

    chaines = Counter((ligne.get('onduleur'), ligne.get('chaine')) for ligne in electrique.get('affectation') or ()
                      if ligne.get('chaine') is not None)
    longueurs = set(chaines.values())
    return len(chaines), (longueurs.pop() if len(longueurs) == 1 else None), sum(chaines.values())


@sans_onduleur_du_devis()  # la même lecture à la génération et une fois le devis lié
def micro_onduleurs_seuls(calepinage):
    """Vrai quand le matériel retenu n'a que des micro-onduleurs (règle de ``chaines`` : aucun onduleur de chaîne,
    une fiche de micro-onduleur) : sans chaîne, aucune liaison DC à chiffrer au devis. Lu sur le matériel et non
    sur le résultat servi, qui lit lui-même l'écart du devis. Lecture pure."""
    from .devis_retenu import lecture_de_liste
    from .electrique import entree_stockee, resoudre_materiel
    from .micro_onduleurs import est_micro_onduleur

    entree = entree_stockee(calepinage) or {}
    if entree.get('optimiseur_produit') in (None, ''):  # seule source d'un micro-onduleur
        return False
    with lecture_de_liste():
        materiel = resoudre_materiel(calepinage.company, entree, calepinage=calepinage)
    return not materiel.get('onduleur') and est_micro_onduleur(materiel.get('optimiseur'))


@sans_onduleur_du_devis()  # rejeu 33 : la composition lit la pose pour DÉCIDER son onduleur
def cablage_de_la_pose(company, calepinage_id, layout=None):
    """R47-3 / R48-1 (D-ACAL-278) — LA lecture de la pose pour qui juge un couple panneau / onduleur :
    le compte de panneaux posés et les chaînes de la conception électrique servie (les verdicts de
    « Prêt à envoyer ? », jamais un second contrôle). ``None`` sans calepinage de la société ou sans
    panneau posé ; sinon ``{nb_panneaux, nb_chaines, longueur_chaine, raccordes, module, onduleur, jugee,
    refus, reserves}`` : ``nb_chaines`` 0 = chaînes non conçues ; ``jugee`` = ces chaînes jugent le couple
    ``module`` / ``onduleur`` (faux sans verdict ou sous micro-onduleurs), ``refus`` ses phrases
    bloquantes et ``reserves`` les autres. ``layout`` : le document réellement chiffré ; s'il ne porte
    qu'une partie des panneaux (surfaces choisies), son compte sert et les chaînes ne le jugent pas.
    ``longueur_dc_m`` : la liaison DC retenue (``None`` : à dire), que le devis chiffre au câble solaire."""
    from .. import selectors
    from ..selectors_devis import longueurs_de_cable_du_calepinage
    from .chaines import MOTIF_MICRO_SEUL
    from .devis_retenu import lecture_de_liste
    from .electrique import entree_stockee, resoudre_materiel
    from .mesures import mesures_du_document
    from .pret_a_envoyer import _CHAMP_DU_VERDICT_DE_CHAINE, _phrase_du_verdict

    calepinage = _calepinage(company, calepinage_id)
    if calepinage is None:
        return None
    pose = calepinage.roof_layout if isinstance(calepinage.roof_layout, dict) else {}
    nb = mesures_du_document(pose)['modules']
    chiffres = nb if layout is None else mesures_du_document(layout)['modules']
    lecture = {'nb_panneaux': chiffres, 'nb_chaines': 0, 'longueur_chaine': None, 'raccordes': 0,
               'module': None, 'onduleur': None, 'jugee': False, 'refus': [], 'reserves': [],
               'longueur_dc_m': (longueurs_de_cable_du_calepinage(calepinage, layout) or {}).get('dc_m')}
    if micro_onduleurs_seuls(calepinage):
        del lecture['longueur_dc_m']  # aucune liaison DC : ni longueur à chiffrer, ni longueur à réclamer
    if not chiffres or chiffres != nb:
        return lecture if chiffres else None
    with lecture_de_liste():
        materiel = resoudre_materiel(company, entree_stockee(calepinage) or {}, calepinage=calepinage)
        produits = materiel.get('produits') or {}
        electrique = (selectors.resultat_servi(calepinage) or {}).get('electrique') or {}
    verdicts = [v for v in electrique.get('verdicts') or () if v.get('code') in _CHAMP_DU_VERDICT_DE_CHAINE]
    nb_chaines, longueur, raccordes = _chaines_de_la_pose(electrique)
    micro_seul = any(v.get('detail') == MOTIF_MICRO_SEUL for v in verdicts)

    def phrases(bloquant):
        dites = [_phrase_du_verdict(v, v.get('detail') or '') for v in verdicts
                 if v.get('conforme') is False and bool(v.get('bloquant')) is bloquant]
        return [phrase[:1].lower() + phrase[1:] for phrase in dites]
    return dict(lecture, nb_chaines=nb_chaines, longueur_chaine=longueur, raccordes=raccordes,
                module=produits.get('module'), onduleur=produits.get('onduleur'),
                jugee=bool(verdicts) and not micro_seul,
                refus=phrases(True), reserves=phrases(False))


def refus_du_couple_sur_la_pose(company, calepinage_id, module_produit, onduleur_produit):
    """ACAL2095 — ce couple panneau / onduleur jugé sur les chaînes RÉELLES de la pose : la liste
    des refus BLOQUANTS (vide : la pose passe), lue par :func:`cablage_de_la_pose`. ``None`` quand la
    pose ne peut pas le juger : calepinage introuvable, autre module ou autre onduleur que ceux de la
    pose, pose sans chaîne ou sous micro-onduleurs — l'appelant garde alors son contrôle d'avant."""
    pose = cablage_de_la_pose(company, calepinage_id)
    if pose is None or not pose['jugee'] or [str(pose['module']), str(pose['onduleur'])] != [
            str(module_produit), str(onduleur_produit)]:
        return None
    return ['pose relue — ' + phrase for phrase in pose['refus']]
