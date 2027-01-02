"""ACAL1987 (D-ACAL-90, renversée le 23/11/2026) — la simulation PART SEULE.

Le fondateur : « Simulation must start by itself ». Quand une pose COMPLÈTE
(toit, panneaux posés, module et onduleur désignés, mode et fenêtre météo
réglés) est enregistrée, la simulation est mise en file d'elle-même, par la
file existante : ``core.jobs.submit`` sur le kind ``calepinage``, nature
``simulation`` — la MÊME tâche que le bouton « Simuler » (``tasks.simuler_calepinage``,
sa borne de livraisons ``LIVRAISONS_MAX`` comprise). Le bouton reste : il relance
à la main.

TROIS GARDES, UN SEUL JOB
-------------------------
* **Aucun changement de conception ⇒ aucun job** : l'appelant
  (``layout.enregistrer_layout``) ne vient ici que si l'empreinte « document »
  a changé ; ici, l'empreinte d'ENTRÉE de la simulation (``hash_entree``,
  réglages et matériel compris) est comparée à celle du résultat déjà
  enregistré, par LA garde du bouton (``simulation.empreinte_deja_calculee``) :
  égale et résultat servable ⇒ ``a_jour``, rien n'est lancé.
* **Pas de double** : un job déjà en file ou en cours pour la même empreinte
  (marqueur de cache posé au lancement) ⇒ ``deja_en_file`` ; un job encore EN
  ATTENTE d'une AUTRE empreinte aussi (ACAL2033 : il relit le document à son
  départ, donc simule le dernier état). Dix enregistrements en rafale, un
  seul job.
* **Pas de boucle** : écrire le résultat (``resultat``) ne passe JAMAIS par
  ``enregistrer_layout`` ; la tâche n'appelle donc jamais ce module.

POSE INCOMPLÈTE ⇒ AUCUN JOB, ET ON DIT CE QUI MANQUE
-----------------------------------------------------
``manquants`` reprend les lignes ``{champ, motif, cible}`` de
``services/manquants_simulation.py`` (mot pour mot : mode météo, pan équipé,
épingle…) et y ajoute le module ou l'onduleur non désigné. Rien n'est jamais
supposé.

Un calepinage FIGÉ (devis accepté, verrou ACON85) ne se re-simule pas ; sans
auteur (``user`` absent : commande, import système) rien n'est lancé — le job
de fond exige un utilisateur. Cette fonction ne lève jamais : une conception
enregistrée ne se perd pas parce qu'une simulation n'a pas pu partir.
"""
from __future__ import annotations

import hashlib
import logging

logger = logging.getLogger(__name__)

__all__ = ['ETAT_A_JOUR', 'ETAT_EN_FILE', 'ETAT_IGNOREE', 'ETAT_INCOMPLETE',
           'ETAT_LANCEE', 'calepinages_en_file', 'etat_simulation_automatique', 'simuler_sans_attendre_la_file',
           'lancer_simulation_automatique', 'par_le_moteur', 'relancer_pour_tout_recalculer',
           'relancer_sur_designation',
           'simulation_automatique_en_cours', 'soumettre_relance_du_moteur',
           'coupure_pvgis', 'oublier_reprise_pvgis', 'programmer_reprise_pvgis', 'reprise_pvgis',
           'noter_dernier_echec', 'oublier_dernier_echec',
           'pose_a_resimuler_pour_la_conso', 'noter_pose_resimulee']

ETAT_LANCEE = 'lancee'
ETAT_A_JOUR = 'a_jour'
ETAT_EN_FILE = 'deja_en_file'
ETAT_INCOMPLETE = 'incomplete'
ETAT_IGNOREE = 'ignoree'

#: Durée de conservation du marqueur « simulation partie seule » (secondes).
DUREE_MARQUEUR_S = 24 * 3600


def _cle_marqueur(calepinage):
    return 'calepinage:simulation_auto:%s' % calepinage.pk


def _ligne_materiel(champ, motif):
    return {'champ': champ, 'motif': motif, 'cible': None}


def _hors_ce_que_le_moteur_designera(calepinage, manquants):
    """Lot 66 (ACAL922, 3e tour) — pose du moteur dont la conception n'est pas encore faite : c'est elle qui désigne
    le module et l'onduleur. Leurs lignes (« non désigné », et « aucun pan équipé » quand des modules sont posés sans
    module désigné : cible ``None``) ne sont pas la cause et ne bloquent pas ; le moteur part au lieu d'un refus
    trompeur. Les autres manques (météo, site, rien de posé) restent dits."""
    from .equipements import materiel_de_la_conception

    materiel = [m for m in manquants if m.get('champ', '').startswith('materiel.')
                or (m.get('champ') == 'plans' and not m.get('cible'))]
    if not materiel or not par_le_moteur(calepinage) or materiel_de_la_conception(calepinage):
        return manquants
    return [m for m in manquants if m not in materiel]


def _manquants_du_materiel(contexte, calepinage):
    """Le module ou l'onduleur non désigné : ils font partie de la pose.
    Un POMPAGE (D-ACAL-178) et un champ 100 % micro-onduleurs (ACAL162) n'ont pas
    d'onduleur de chaîne : jamais servi comme manquant."""
    from .micro_onduleurs import est_micro_onduleur
    from .rapport import est_pompage

    manquants = []
    if not contexte.get('fiche_module'):
        manquants.append(_ligne_materiel(
            'materiel.module', "Aucun module n'est désigné pour cette pose : "
            'choisissez le panneau posé.'))
    if (not contexte.get('fiche_onduleur') and not est_pompage(calepinage)
            and not est_micro_onduleur(contexte.get('fiche_optimiseur'))):
        manquants.append(_ligne_materiel(
            'materiel.onduleur', "Aucun onduleur n'est désigné pour cette "
            'pose : choisissez l\'onduleur.'))
    return manquants


def _job_du_marqueur(calepinage, *statuts):
    """Le job du marqueur s'il est dans l'un des ``statuts``, sinon ``None``."""
    from core import cache as cache_tenant
    from core.models import BackgroundJob

    marqueur = cache_tenant.get(calepinage.company_id,
                                _cle_marqueur(calepinage))
    job_id = marqueur.get('job_id') if isinstance(marqueur, dict) else None
    if not job_id:
        return None
    present = BackgroundJob.objects.filter(
        pk=job_id, company_id=calepinage.company_id,
        statut__in=[getattr(BackgroundJob, nom) for nom in statuts]).exists()
    return job_id if present else None


def simulation_automatique_en_cours(calepinage):
    """Le job de simulation PARTI SEUL et encore en file ou en cours pour ce
    calepinage (identifiant), ou ``None`` : de quoi dire « Simulation en
    cours… » sans clic. Lecture pure."""
    return _job_du_marqueur(calepinage, 'STATUT_QUEUED', 'STATUT_RUNNING')


def etat_simulation_automatique(calepinage, empreinte, motif=''):
    """``{en_cours, job_id, manquants}`` servi par ``GET resultat/`` (clé
    ``simulation_automatique``) : l'écran dit « Simulation en cours… » sans
    clic, ou « Il manque … » quand la dernière pose enregistrée était
    incomplète. ``manquants`` n'est servi que s'il décrit ENCORE ce dossier
    (même empreinte de simulation ``empreinte``) : une saisie faite depuis
    l'efface. ACAL1501 (O-7) — au niveau 15, ``en_cours`` est aussi vrai tant
    que la relance du moteur rangée pour CETTE empreinte est en file ou en
    cours (``job_id`` reste ``None`` : aucun ``BackgroundJob`` sur ce chemin).
    R27-1 — PVGIS n'a pas répondu à la simulation de CETTE pose : reprise en attente ⇒
    ``en_cours`` vrai et ``raison`` dit pourquoi (sinon ``None``) ; reprises épuisées ⇒ un
    manquant dit de relancer plus tard, ``en_cours`` faux.
    R28-1 — ``motif`` (celui de la simulation servie périmée) dit que la consommation de la
    conception du lead a changé : ``en_cours`` vrai et ``raison`` le dit tant que la relance du
    lead (qui re-simule la pose) est vivante ; aucune ⇒ UNE est remise en file, une fois par motif.
    Lot 69 — ``dernier_echec`` (``{champ, motif}`` ou ``None``) : la cause du dernier calcul refusé
    (simulation ou relance du moteur), servie tant que rien ne tourne, que la simulation rangée reste
    périmée et que l'empreinte d'entrée est celle du calcul refusé : un rechargement de page la redit.
    Lecture (quatre caches, au plus une requête ; au plus une mise en file) ; ne lève jamais."""
    rendu = {'en_cours': False, 'job_id': None, 'manquants': [], 'raison': None, 'dernier_echec': None}
    if (calepinage is None or not getattr(calepinage, 'pk', None)
            or getattr(calepinage, 'company_id', None) is None):
        return rendu
    try:
        from core import cache as cache_tenant

        job_id = simulation_automatique_en_cours(calepinage)
        marqueur = cache_tenant.get(calepinage.company_id,
                                    _cle_marqueur(calepinage))
        en_cours = job_id is not None or _travail_du_moteur_en_cours(
            calepinage, marqueur, empreinte)
        reprise = _reprise_de_cette_pose(calepinage, empreinte)
        echec = _dernier_echec_de_cette_entree(calepinage, empreinte)
    except Exception:  # noqa: BLE001 — une lecture d'état ne fait jamais tomber GET resultat/ (D-ENF22-BLE001)
        logger.exception('ACAL1987 : état de la simulation automatique '
                         'illisible (calepinage %s)', calepinage.pk)
        return rendu
    manquants = []
    if (isinstance(marqueur, dict) and empreinte
            and marqueur.get('etat') == ETAT_INCOMPLETE
            and marqueur.get('hash_entree') == empreinte):
        manquants = list(marqueur.get('manquants') or [])
    raison = None
    if not en_cours and job_id is None and _relance_de_la_conso(calepinage, motif):
        en_cours, raison = True, RAISON_CONSO_DU_LEAD
    if reprise is not None and job_id is None:
        if reprise.get('etat') == REPRISE_EN_ATTENTE:
            en_cours, raison = True, RAISON_REPRISE_PVGIS
        elif reprise.get('etat') == REPRISE_ABANDONNEE and not en_cours:
            manquants = manquants + [{'champ': 'simulation', 'motif': MOTIF_PVGIS_MUET, 'cible': None}]
    return dict(rendu, en_cours=en_cours, job_id=job_id,
                manquants=manquants, raison=raison,
                dernier_echec=None if en_cours or job_id is not None else echec)


#: R28-1 — la facture du lead corrigée : la pose se re-simule seule (dit à l'écran, sans un chiffre).
RAISON_CONSO_DU_LEAD = 'La consommation du lead a changé : la simulation de la pose se refait.'


def _relance_de_la_conso(calepinage, motif):
    """R28-1 — vrai quand la simulation servie est périmée parce que la consommation de la conception
    du lead a changé ET qu'une relance du lead (sa tâche re-simule la pose) est vivante ou vient d'être
    remise en file. Une seule remise en file par motif (les versions y sont nommées) : une
    re-simulation qui échoue laisse « Calcul à refaire » et le bouton, jamais une boucle.
    ACAL2149 — sous ``lecture_de_liste`` (liste, commande de contrôle) : ni file, ni marqueur."""
    from core import cache as cache_tenant

    from . import devis_retenu
    from .etapes.autoconsommation import MOTIF_CONSO_DE_LA_CONCEPTION_CHANGEE

    if not motif or not getattr(calepinage, 'lead_id', None) or not motif.startswith(
            MOTIF_CONSO_DE_LA_CONCEPTION_CHANGEE.split('{')[0]):
        return False
    from apps.ventes.services import relance_permise, remettre_la_relance_en_file

    from .layout import jeton_de_la_relance_du_moteur

    try:
        if jeton_de_la_relance_du_moteur(calepinage):
            return True
        # Lot 69 — lecture seule : rien ne part, et le droit de l'éditeur reste entier.
        if not relance_permise(lead_id=calepinage.lead_id):
            return False
        cle = 'r28_1_conso_relancee:%s:%s' % (calepinage.pk, hashlib.sha256(motif.encode('utf-8')).hexdigest()[:16])
        if devis_retenu._EN_LISTE.get() or cache_tenant.get(calepinage.company_id, cle):
            return False
        cache_tenant.set(calepinage.company_id, cle, True, timeout=DUREE_MARQUEUR_S)
        return remettre_la_relance_en_file(calepinage.company_id, lead_id=calepinage.lead_id) in (
            'lancee', 'deja_en_file')
    except Exception:  # noqa: BLE001 — une lecture ne tombe jamais pour la relance (D-ENF22-BLE001)
        logger.exception('R28-1 : relance de la consommation non remise en file (calepinage %s)', calepinage.pk)
        return False


def _conso_de_la_conception_a_simuler(calepinage):
    """Lot 69 — l'empreinte de la consommation de la conception du lead quand la simulation RANGÉE de
    la pose a été faite SANS conception (lead neuf : simulée avant que le calcul de repli, en file, la
    range) ; ``''`` sinon (pose non simulée, sans lead, consommation imposée, simulée sur une
    conception : R27-5 la compare, ``motif_conso_de_la_conception_changee``). Lecture pure."""
    from .consommation import document_avec_conso_de_la_conception
    from .etapes.autoconsommation import CLE_CONSO_SIMULEE
    from .simulation import CLE_SIMULATION

    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    if not getattr(calepinage, 'lead_id', None) or not resultat.get(CLE_SIMULATION):
        return ''
    bloc = resultat.get('autoconsommation')
    if isinstance(bloc, dict) and isinstance(bloc.get(CLE_CONSO_SIMULEE), dict):
        return ''
    document = calepinage.roof_layout if isinstance(calepinage.roof_layout, dict) else {}
    source = ((document_avec_conso_de_la_conception(calepinage, document) or {}).get('consumption') or {}).get(
        'source') or {}
    if source.get('origine') != 'conception' or not source.get('empreinte'):
        return ''
    return str(source['empreinte'])


def pose_a_resimuler_pour_la_conso(calepinage):
    """Lot 69 — la clé de la consommation à suivre quand la pose fut simulée SANS la conception du
    lead (:func:`_conso_de_la_conception_a_simuler`) ; ``''`` sinon, sur un calepinage figé (devis
    accepté, e-signé compris) ou dont le devis est ENVOYÉ, et une fois la clé notée
    (:func:`noter_pose_resimulee`, posée APRÈS une simulation refaite). Ne lève jamais."""
    from core import cache as cache_tenant

    from .verrou import apres_envoi, est_verrouille

    try:
        conso = _conso_de_la_conception_a_simuler(calepinage)
        if not conso or est_verrouille(calepinage) or apres_envoi(calepinage):
            return ''
        cle = 'conso_de_la_conception_suivie:%s:%s' % (calepinage.pk, conso)
        return '' if cache_tenant.get(calepinage.company_id, cle) else cle
    except Exception:  # noqa: BLE001 — la conception rangée reste rangée (D-ENF22-BLE001)
        logger.exception('Lot 69 : pose à re-simuler illisible (calepinage %s)', getattr(calepinage, 'pk', None))
        return ''


def noter_pose_resimulee(calepinage, cle):
    """Lot 69 — la pose a été RÉELLEMENT re-simulée (forcée, complète) pour ``cle`` : plus de relance
    sur cette consommation pendant :data:`DUREE_MARQUEUR_S`. Une relance ratée ne la pose jamais."""
    from core import cache as cache_tenant

    cache_tenant.set(calepinage.company_id, cle, True, timeout=DUREE_MARQUEUR_S)


def lancer_simulation_automatique(calepinage, *, user, emettre_pose=True):
    """Met la simulation en file si la pose est complète et pas déjà simulée.

    Returns:
        ``{etat, job_id, manquants}`` — ``etat`` parmi ``lancee``, ``a_jour``,
        ``deja_en_file``, ``incomplete`` (``manquants`` dit quoi) et
        ``ignoree`` (figé, ou sans auteur). Ne lève jamais.
    """
    rendu = {'etat': ETAT_IGNOREE, 'job_id': None, 'manquants': []}
    if calepinage is None or not getattr(calepinage, 'pk', None) \
            or user is None:
        return rendu
    try:
        return _lancer(calepinage, user, rendu, emettre_pose)
    except Exception:  # noqa: BLE001 — un enregistrement ne se perd pas pour une simulation (D-ENF22-BLE001)
        logger.exception('ACAL1987 : simulation automatique en échec '
                         '(calepinage %s)', calepinage.pk)
        return rendu


def _lancer(calepinage, user, rendu, emettre_pose=True):
    from core import cache as cache_tenant

    from ..tasks import NATURE_SIMULATION, soumettre_sur_calepinage
    from ..tasks import simuler_calepinage as tache_de_simulation
    from .manquants_simulation import manquants_de_simulation
    from .simulation import (
        SimulationRefusee, construire_contexte, empreinte_deja_calculee,
        fichier_meteo_depose, rafraichir_empreinte_pose)
    from .verrou import est_verrouille

    if est_verrouille(calepinage):  # ACON85 — figé : jamais re-simulé
        return rendu
    try:
        contexte, meta = construire_contexte(calepinage)
        manquants = manquants_de_simulation(
            contexte, meta, fichier_depose=fichier_meteo_depose(calepinage))
        manquants = _hors_ce_que_le_moteur_designera(
            calepinage, manquants + _manquants_du_materiel(contexte, calepinage))
    except SimulationRefusee as refus:
        return dict(rendu, etat=ETAT_INCOMPLETE, manquants=(
            refus.manquants or [_ligne_materiel(
                refus.champ or 'simulation', refus.motif)]))
    empreinte = meta['hash_entree']
    cle = _cle_marqueur(calepinage)
    if manquants:
        # Rangés pour ``GET resultat/`` (« Il manque … »), avec l'empreinte :
        # servis seulement tant qu'ils décrivent ce dossier.
        cache_tenant.set(calepinage.company_id, cle,
                         {'hash_entree': empreinte, 'etat': ETAT_INCOMPLETE,
                          'manquants': manquants},
                         timeout=DUREE_MARQUEUR_S)
        return dict(rendu, etat=ETAT_INCOMPLETE, manquants=manquants)

    # Lot 22 (reprise A-2) — « à jour » est LA décision du bouton
    # (``empreinte_deja_calculee``, lue aussi par ``simuler_calepinage`` et la
    # vue ``POST simuler/``), jamais la seule empreinte : un résultat rangé
    # comme une année sur un fichier météo court garde son empreinte mais est
    # servi périmé ; répondre « à jour » laissait le devis attendre
    # (``SimulationEnCours``) une simulation que rien ne lançait.
    if empreinte_deja_calculee(calepinage, empreinte):
        rafraichir_empreinte_pose(calepinage)  # ACAL2070 (reprise) : même écriture que « Simuler »
        return dict(rendu, etat=ETAT_A_JOUR)
    if par_le_moteur(calepinage):
        # ACAL2019 — niveau 15 : la pose enregistrée part par la FILE DU MOTEUR
        # (ADEV139, dédupliquée par porteur), qui simule la pose (ADEV149) ; jamais la
        # tâche directe.
        from django.db import transaction

        from .layout import _emettre_pose_enregistree

        if emettre_pose:  # ACAL2011 : ``enregistrer_layout`` a déjà émis (une seule émission)
            _emettre_pose_enregistree(calepinage, getattr(calepinage, 'layout_hash', '') or '')
        # ACAL1501 (O-7) — le travail du moteur est rangé comme celui du chemin direct :
        # APRÈS l'émission (enregistrée avant, donc jouée avant), son jeton et l'empreinte.
        transaction.on_commit(lambda: _ranger_le_travail_du_moteur(calepinage, empreinte))
        return dict(rendu, etat=ETAT_LANCEE)

    marqueur = cache_tenant.get(calepinage.company_id, cle)
    if (isinstance(marqueur, dict) and empreinte
            and marqueur.get('hash_entree') == empreinte
            and simulation_automatique_en_cours(calepinage)):
        return dict(rendu, etat=ETAT_EN_FILE, job_id=marqueur.get('job_id'))
    # ACAL2033 — un job encore EN ATTENTE (pas démarré) relira le document à
    # son départ : il simulera cet état-ci. Aucun second job ; le marqueur
    # porte la dernière empreinte. Un job EN COURS ne compte pas ici.
    en_file = _job_du_marqueur(calepinage, 'STATUT_QUEUED')
    if en_file:
        cache_tenant.set(calepinage.company_id, cle,
                         {'hash_entree': empreinte, 'job_id': en_file},
                         timeout=DUREE_MARQUEUR_S)
        return dict(rendu, etat=ETAT_EN_FILE, job_id=en_file)

    job = soumettre_sur_calepinage(
        tache_de_simulation,
        company=calepinage.company, user=user,
        calepinage_id=calepinage.pk, nature=NATURE_SIMULATION,
        forcer=False)
    cache_tenant.set(calepinage.company_id, cle,
                     {'hash_entree': empreinte, 'job_id': job.pk},
                     timeout=DUREE_MARQUEUR_S)
    return dict(rendu, etat=ETAT_LANCEE, job_id=job.pk)


def _ranger_le_travail_du_moteur(calepinage, empreinte):
    """ACAL1501 (O-7) — le marqueur du chemin du moteur : ``{hash_entree, job_id: None,
    jeton_moteur}``. Pas de ``BackgroundJob`` sur ce chemin (file ADEV139) : l'identité du
    travail est le jeton de la relance du porteur, lu juste après sa mise en file. ``job_id``
    reste ``None`` : l'écran ne suit par ``moteur/resultat/<job_id>/`` qu'un ``BackgroundJob``.
    Ne lève jamais (callback de fin de transaction)."""
    from core import cache as cache_tenant

    from .layout import jeton_de_la_relance_du_moteur

    try:
        cache_tenant.set(calepinage.company_id, _cle_marqueur(calepinage),
                         {'hash_entree': empreinte, 'job_id': None,
                          'jeton_moteur': jeton_de_la_relance_du_moteur(calepinage)},
                         timeout=DUREE_MARQUEUR_S)
    except Exception:  # noqa: BLE001 — enregistrement fait ; l'état dit « pas en cours » (D-ENF22-BLE001)
        logger.exception('ACAL1501 : travail du moteur non rangé (calepinage %s)',
                         calepinage.pk)


def _travail_du_moteur_en_cours(calepinage, marqueur, empreinte):
    """Vrai tant que LA relance du moteur rangée (``jeton_moteur``) pour CETTE empreinte est
    en file ou en cours. Finie (réussie ou en échec) : son marqueur de ventes est retiré
    (``receivers._liberer``) ; perdue : il expire (``receivers.DUREE_MARQUEUR_S``). Une
    relance lancée pour une ANCIENNE empreinte ne compte pas pour le document servi."""
    if not (isinstance(marqueur, dict) and marqueur.get('jeton_moteur') and empreinte
            and marqueur.get('hash_entree') == empreinte):
        return False
    from .layout import jeton_de_la_relance_du_moteur

    return jeton_de_la_relance_du_moteur(calepinage) == marqueur['jeton_moteur']


def par_le_moteur(calepinage):
    """ACAL2019 (lié au niveau de règles 15, comme ADEV149) — vrai quand le bouton et
    l'enregistrement de CE calepinage passent par le moteur unique : niveau courant ≥ 15
    et calepinage hors appel d'offres (un dossier d'appel d'offres reste hors du moteur,
    ``Relance.refus``). Faux ⇒ chemin d'aujourd'hui, octet pour octet.

    Lot 53 — un calepinage SANS lead n'y passe jamais : le moteur du lead refuse tout porteur sans
    lieu (``conception.moteur.refus_localisation`` sur ``lead_du_calepinage``) AVANT de simuler la
    pose, le bouton finissait sur ce refus sans un kWh rangé. Il simule la pose directement, au
    lieu du calepinage (son épingle, posée par la carte ou par le toit tracé)."""
    if getattr(calepinage, 'appel_offre_id', None) or not getattr(calepinage, 'lead_id', None):
        return False
    from .layout import moteur_simule_la_pose

    return moteur_simule_la_pose()


def soumettre_relance_du_moteur(calepinage, *, user, hash_entree, forcer=False, variante_id=None):
    """ACAL2019 — le bouton au niveau 15 : UN job du kind ``calepinage`` (même accusé
    202, même suivi ``moteur/resultat/<job_id>/``) dont la tâche relance le moteur unique
    en forçant (``tasks.relancer_moteur_calepinage``). Le marqueur « simulation en cours »
    porte ce job : l'écran dit « Simulation en cours… » par le même chemin. ``forcer`` (P94-02) : la pose est
    re-simulée même quand la simulation rangée est à jour (elle a omis la batterie du devis).
    ``variante_id`` (D-ACAL-279) : la variante passe par la MÊME tâche, SANS ce marqueur, qui dit
    la seule pose principale."""
    from ..tasks import NATURE_SIMULATION, relancer_moteur_calepinage, soumettre_sur_calepinage

    options = {'forcer': True} if forcer else {}
    if variante_id:
        return soumettre_sur_calepinage(
            relancer_moteur_calepinage, company=calepinage.company, user=user,
            calepinage_id=calepinage.pk, nature=NATURE_SIMULATION, variante_id=variante_id, **options)
    return _soumettre_suivi(relancer_moteur_calepinage, calepinage, user, hash_entree, **options)


def _soumettre_suivi(tache, calepinage, user, hash_entree, **options):
    """UN job ``tache`` du kind ``calepinage`` sur ce calepinage, porté par le marqueur
    « simulation en cours » (l'écran dit « Simulation en cours… » par le même chemin)."""
    from core import cache as cache_tenant

    from ..tasks import NATURE_SIMULATION, soumettre_sur_calepinage

    job = soumettre_sur_calepinage(
        tache, company=calepinage.company, user=user,
        calepinage_id=calepinage.pk, nature=NATURE_SIMULATION, **options)
    cache_tenant.set(calepinage.company_id, _cle_marqueur(calepinage),
                     {'hash_entree': hash_entree, 'job_id': job.pk}, timeout=DUREE_MARQUEUR_S)
    return job


def relancer_pour_tout_recalculer(calepinage, *, user):
    """Lot 40 (D-ACAL-279, un seul moteur) — le passage d'UN calepinage du geste « tout
    recalculer » : UN job suivi (``moteur/resultat/<job_id>/``) de
    ``tasks.recalculer_pose_calepinage``, file ``bulk``, qui simule la POSE TELLE QUELLE avec
    SON matériel par la porte du moteur unique (``pose_pour_moteur.simuler_pose``) et, si la
    simulation a changé, relance le chiffrage des brouillons comme une pose enregistrée. Rend
    l'id du job. Lot 40 (rejeu 8) — SANS le marqueur « simulation en cours » : un job de masse
    qui attend sa place (30 min pour 165) ne dit jamais « en cours » à l'atelier et ne retient
    jamais la simulation qu'un utilisateur demande (``_lancer`` : ``deja_en_file``)."""
    from ..tasks import NATURE_SIMULATION, recalculer_pose_calepinage, soumettre_sur_calepinage

    return soumettre_sur_calepinage(recalculer_pose_calepinage, company=calepinage.company, user=user,
                                    calepinage_id=calepinage.pk, nature=NATURE_SIMULATION).pk


def calepinages_en_file(company, calepinage_id=None):
    """Lot 40 (rejeu 8) — les calepinages de ``company`` (ou le seul ``calepinage_id``) dont un job
    du kind ``calepinage`` est en file ou en cours, en UNE requête (sa cible est dans sa clé,
    ``tasks.cible_du_job``). Un job plus vieux que ``DUREE_MARQUEUR_S`` ne compte plus : perdu
    par le worker, il ne retient pas le calepinage au-delà."""
    from core.models import BackgroundJob

    from ..tasks import cible_du_job

    jobs = _jobs_vivants(getattr(company, 'pk', company), calepinage_id,
                         BackgroundJob.STATUT_QUEUED, BackgroundJob.STATUT_RUNNING)
    return {cible for cible in map(cible_du_job, jobs.only('result_file_key')) if cible}


def _jobs_vivants(company_id, calepinage_id, *statuts):
    """Les jobs du kind ``calepinage`` de la société dans l'un des ``statuts``, créés depuis moins
    de ``DUREE_MARQUEUR_S`` (de ``calepinage_id`` seul s'il est donné) : un queryset."""
    from datetime import timedelta

    from django.utils import timezone

    from core.models import BackgroundJob

    from ..tasks import KIND_CALEPINAGE

    jobs = BackgroundJob.objects.filter(
        company_id=company_id, kind=KIND_CALEPINAGE, statut__in=statuts,
        created_at__gte=timezone.now() - timedelta(seconds=DUREE_MARQUEUR_S))
    if calepinage_id is not None:
        jobs = jobs.filter(result_file_key__endswith=':calepinage:%s' % calepinage_id)
    return jobs


def simuler_sans_attendre_la_file(calepinage, *, user):
    """Lot 40 (rejeu 8) — « Générer le devis » attend la relance du moteur de la pose, mise en
    file ``bulk`` (``ventes.relancer_conception``) DERRIÈRE les jobs de « Tout recalculer » :
    409 « simulation en cours » tant que la file se vide. La pose part donc aussi par le chemin
    du bouton « Simuler » (``soumettre_relance_du_moteur``, file ``default``), une seule fois :
    rien ne part si une simulation de CE calepinage tourne, ou si celle demandée ainsi attend
    encore (clé à part : le marqueur, lui, est réécrit à la fin de chaque requête). Un job de
    masse EN ATTENTE ne retient rien. Rend l'id du job, ou ``None`` ; ne lève jamais."""
    from core import cache as cache_tenant
    from core.models import BackgroundJob

    cle = 'calepinage:simulation_du_devis:%s' % calepinage.pk
    try:
        vivants = _jobs_vivants(calepinage.company_id, calepinage.pk,
                                BackgroundJob.STATUT_QUEUED, BackgroundJob.STATUT_RUNNING)
        demande = cache_tenant.get(calepinage.company_id, cle)
        # En cours (celui de la masse compris : il simule déjà la pose), ou la demande d'avant
        # qui attend encore ; un job de masse qui attend sa place ne compte pas.
        if vivants.filter(statut=BackgroundJob.STATUT_RUNNING).exists() or (
                demande and vivants.filter(pk=demande).exists()):
            return None
        job = soumettre_relance_du_moteur(calepinage, user=user, hash_entree=None)
        cache_tenant.set(calepinage.company_id, cle, job.pk, timeout=DUREE_MARQUEUR_S)
        return job.pk
    except Exception:  # noqa: BLE001 — le refus en clair suit ; la simulation de la file viendra (D-ENF22-BLE001)
        logger.exception('Lot 40 : simulation du devis non soumise (calepinage %s)', calepinage.pk)
        return None


#: ACAL2013 — les désignations de l'étape Électrique qui sont des ENTRÉES imposées du moteur.
DESIGNATIONS_IMPOSEES = ('module_produit', 'onduleur_produit')


def relancer_sur_designation(calepinage, avant, apres, saisie=None):
    """ACAL2013 (D-ACAL-97) — un module ou un onduleur désigné (ou retiré) À LA MAIN
    relance le moteur unique de son porteur : ``pose_enregistree`` part après validation
    (même chemin qu'une pose changée, file dédupliquée ADEV139) ; le moteur relit la
    désignation comme entrée IMPOSÉE (``relancer`` → ``designations_du_calepinage``) et
    range une nouvelle version avec sa phrase « pourquoi ». ``saisie`` : ce que la personne vient de poster ; un
    calepinage d'avant la règle de la pose réelle y est recomposé s'il le faut (``chaud_de_pose``)."""
    from .chaud_de_pose import recomposer_a_la_pose

    recomposer_a_la_pose(calepinage, avant, saisie)
    # Lot 41 — la phase saisie compte aussi : elle compose l'onduleur d'une fiche sans raccordement
    # (``ventes.conception.entrees.completer`` la porte dans l'empreinte de la conception).
    if not any((avant or {}).get(cle) != (apres or {}).get(cle) for cle in (*DESIGNATIONS_IMPOSEES, 'phases')):
        return False
    # Un calepinage sans identité rangée (pivot en mémoire, jamais enregistré) n'a ni porteur ni
    # conception : rien à relancer.
    if not getattr(calepinage, 'pk', None) or not getattr(calepinage, 'company_id', None):
        return False
    from .layout import _emettre_pose_enregistree

    _emettre_pose_enregistree(calepinage, getattr(calepinage, 'layout_hash', '') or '')
    return True


# ── R27-1 : PVGIS ne répond pas, la simulation de la pose est reprise seule ──────────────
#: Les reprises, en secondes après l'échec : une après 1 min, puis une après 5 min.
DELAIS_REPRISE_PVGIS_S = (60, 300)
#: L'état d'une reprise ABANDONNÉE (``{layout_hash, hash_entree, essai, etat}``) vit une heure.
DUREE_REPRISE_PVGIS_S = 3600
REPRISE_EN_ATTENTE = 'en_attente'
REPRISE_ABANDONNEE = 'abandon'
#: Une reprise en attente n'est plus dite au-delà de son délai plus cette marge (tâche perdue).
MARGE_REPRISE_PVGIS_S = 900
#: Les phrases de l'écran (``GET resultat/`` › ``simulation_automatique``), en clair.
RAISON_REPRISE_PVGIS = 'PVGIS ne répond pas, nouvel essai automatique dans quelques minutes.'
MOTIF_PVGIS_MUET = 'PVGIS ne répond pas. Relancez la simulation dans quelques minutes.'


def _cle_reprise(calepinage_id):
    return 'calepinage:reprise_pvgis:%s' % calepinage_id


def coupure_pvgis(refus):
    """Vrai quand ``refus`` est le refus d'une simulation que PVGIS a laissée sans réponse (le
    client a épuisé ses propres reprises, ``pvgis_serie.ClientPvgis._appeler``) ; un vrai refus
    de PVGIS (4xx) n'est jamais repris."""
    from .pvgis_serie import PvgisIndisponible
    from .simulation import SimulationRefusee

    cause = getattr(refus, '__cause__', None)
    return (isinstance(refus, SimulationRefusee) and isinstance(cause, PvgisIndisponible)
            and bool(cause.passager))


def reprise_pvgis(company_id, calepinage_id):
    """L'état rangé de la reprise de ce calepinage, ou ``None``. Lecture pure."""
    from core import cache as cache_tenant

    etat = cache_tenant.get(company_id, _cle_reprise(calepinage_id))
    return etat if isinstance(etat, dict) else None


def _reprise_de_cette_pose(calepinage, empreinte):
    """La reprise rangée si elle porte sur la pose ACTUELLE (même ``layout_hash``, même empreinte
    de simulation quand les deux sont connues), sinon ``None``."""
    reprise = reprise_pvgis(calepinage.company_id, calepinage.pk)
    if reprise is None or reprise.get('layout_hash') != (getattr(calepinage, 'layout_hash', '') or ''):
        return None
    if empreinte and reprise.get('hash_entree') and reprise.get('hash_entree') != empreinte:
        return None
    return reprise


def oublier_reprise_pvgis(company_id, calepinage_id):
    """La reprise de ce calepinage est finie (réussie, abandonnée) : son état part."""
    from core import cache as cache_tenant

    cache_tenant.invalidate(company_id, [_cle_reprise(calepinage_id)])


def _cle_dernier_echec(calepinage_id):
    return 'calepinage:dernier_echec:%s' % calepinage_id


def noter_dernier_echec(calepinage, champ, motif):
    """Lot 69 — le calcul de ce calepinage vient d'être refusé : sa cause ``{champ, motif}`` est
    rangée avec l'empreinte d'entrée qu'il a lue, pour que ``GET resultat/`` la redise après un
    rechargement. Empreinte illisible ⇒ rien n'est rangé (jamais une cause qui ne décrit plus ce
    dossier). Ne lève jamais : l'échec, lui, est déjà publié par le job."""
    from django.utils import timezone

    from core import cache as cache_tenant

    from .simulation import construire_contexte

    try:
        empreinte = construire_contexte(calepinage)[1]['hash_entree']
        if not empreinte or not motif:
            return
        cache_tenant.set(calepinage.company_id, _cle_dernier_echec(calepinage.pk),
                         {'champ': champ or '', 'motif': motif, 'hash_entree': empreinte,
                          'le': timezone.now().isoformat()},  # Lot 73 (P87-2) : quand
                         timeout=DUREE_MARQUEUR_S)
    except Exception:  # noqa: BLE001 — l'échec est déjà publié ; sa mémoire ne le fait pas tomber (D-ENF22-BLE001)
        logger.exception('Lot 69 : cause du dernier échec non rangée (calepinage %s)', calepinage.pk)


def oublier_dernier_echec(company_id, calepinage_id):
    """Lot 69 — un calcul a réussi : la cause du dernier échec part."""
    from core import cache as cache_tenant

    cache_tenant.invalidate(company_id, [_cle_dernier_echec(calepinage_id)])


def _dernier_echec_de_cette_entree(calepinage, empreinte):
    """``{champ, motif}`` du dernier calcul refusé s'il décrit ENCORE ce dossier (même empreinte
    d'entrée, simulation rangée d'une autre empreinte), sinon ``None``."""
    from core import cache as cache_tenant

    from .simulation import CLE_SIMULATION

    if not empreinte:
        return None
    note = cache_tenant.get(calepinage.company_id, _cle_dernier_echec(calepinage.pk))
    if not isinstance(note, dict) or note.get('hash_entree') != empreinte or not note.get('motif'):
        return None
    rangee = (getattr(calepinage, 'resultat', None) or {}).get(CLE_SIMULATION)
    if isinstance(rangee, dict) and rangee.get('hash_entree') == empreinte:
        return None
    return {'champ': note.get('champ') or '', 'motif': note['motif'],
            **({'le': note['le']} if note.get('le') else {})}


def programmer_reprise_pvgis(calepinage, hash_entree, *, essai=1):
    """R27-1 — PVGIS n'a pas répondu à la simulation de la pose : la tâche
    ``tasks.relancer_moteur_calepinage`` (``reprise=…``, sans job) est mise en file
    ``DELAIS_REPRISE_PVGIS_S[essai - 1]`` secondes plus tard ; au-delà du dernier délai, la
    reprise est ABANDONNÉE (l'écran le dit).
    Une seule reprise par pose : une autre déjà rangée pour la MÊME pose ⇒
    ``deja_en_file``.
    Rend ``programmee``, ``deja_en_file``, ``abandon`` ou ``ignoree`` ; ne lève jamais."""
    import uuid

    from django.core.cache import cache

    from core.cache import tenant_key

    if not getattr(calepinage, 'pk', None) or not par_le_moteur(calepinage):
        return 'ignoree'  # hors du moteur, le job du bouton dit l'échec lui-même
    try:
        cle = tenant_key(calepinage.company_id, _cle_reprise(calepinage.pk))
        pose = getattr(calepinage, 'layout_hash', '') or ''
        etat = {'layout_hash': pose, 'hash_entree': hash_entree, 'essai': essai}
        if essai > len(DELAIS_REPRISE_PVGIS_S):
            cache.set(cle, dict(etat, etat=REPRISE_ABANDONNEE), DUREE_REPRISE_PVGIS_S)
            return 'abandon'
        etat.update(etat=REPRISE_EN_ATTENTE, jeton=uuid.uuid4().hex)
        if essai == 1:
            rangee = cache.get(cle)
            if (isinstance(rangee, dict) and rangee.get('layout_hash') == pose
                    and rangee.get('etat') == REPRISE_EN_ATTENTE):
                return 'deja_en_file'
            cache.delete(cle)  # celle d'une AUTRE pose : abandonnée par sa tâche
            if not cache.add(cle, etat, DELAIS_REPRISE_PVGIS_S[0] + MARGE_REPRISE_PVGIS_S):
                return 'deja_en_file'
        else:
            cache.set(cle, etat, DELAIS_REPRISE_PVGIS_S[essai - 1] + MARGE_REPRISE_PVGIS_S)
        from ..tasks import relancer_moteur_calepinage
        try:
            relancer_moteur_calepinage.apply_async(
                kwargs={'company_id': calepinage.company_id, 'calepinage_id': calepinage.pk,
                        'reprise': {'layout_hash': pose, 'essai': essai, 'jeton': etat['jeton']}},
                countdown=DELAIS_REPRISE_PVGIS_S[essai - 1])
        except Exception:
            cache.delete(cle)  # rien en file : la prochaine coupure reprogramme
            raise
        return 'programmee'
    except Exception:  # noqa: BLE001 — une reprise manquée ne fait rien tomber (D-ENF22-BLE001)
        logger.exception('R27-1 : reprise de la simulation non programmée (calepinage %s)', calepinage.pk)
        return 'ignoree'
