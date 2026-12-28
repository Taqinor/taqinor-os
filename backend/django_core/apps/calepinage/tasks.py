"""CAL23 — le calcul LOURD en tâche de fond, suivi par ``BackgroundJob``.

AUCUNE file maison : le dispatch passe par ``core.jobs.submit(kind, task,
company=…, user=…)`` — la primitive plateforme (NTPLT29), partagée par tous
les kinds du dépôt. Elle crée le ``BackgroundJob`` (société et
utilisateur FORCÉS côté serveur) et transmet ``job_id`` à la tâche ; la tâche
est responsable de la progression et de l'issue.

UN SEUL KIND, ``calepinage``. Une soumission de PLUSIEURS documents passe par
ce MÊME kind (jamais une seconde file, jamais un second kind) : chaque élément
réussit ou échoue SÉPARÉMENT et NOMMÉMENT, et le job ne ment pas sur
l'ensemble — un lot à moitié réussi se lit comme tel.

LA TÂCHE PREND DES DONNÉES, JAMAIS DES INSTANCES de modèle : une instance
sérialisée puis rejouée après un retry est un risque de correction ET
d'idempotence (garde ``scripts/check_celery_tasks.py``).

IDEMPOTENCE : le résultat est rangé sous une clé DÉRIVÉE de l'empreinte de
l'entrée et de la version du moteur. Rejouer la tâche sur la même entrée écrit
donc la MÊME clé — un seul résultat, jamais deux.
"""
from __future__ import annotations

import logging

from celery import shared_task

from .services.documents import preparation_rapport

logger = logging.getLogger(__name__)

__all__ = ['KIND_CALEPINAGE', 'NATURE_BALAYAGE', 'NATURE_SIMULATION',
           'balayer_calepinage', 'calculer_calepinage', 'cle_resultat',
           'cle_job', 'preparer_rapport_etude', 'recalculer_pose_calepinage',
           'relancer_moteur_calepinage', 'resultat_du_job', 'simuler_calepinage']

#: Type logique du job de fond (``BackgroundJob.kind``) — UN SEUL pour tout le
#: module, y compris les soumissions multiples.
KIND_CALEPINAGE = 'calepinage'

#: Durée de conservation d'un résultat en cache (secondes).
DUREE_CACHE_S = 24 * 3600

#: CALX5 / D-CALX 12 — LA SIMULATION EMPRUNTE LE KIND EXISTANT et se
#: discrimine par cette ``nature`` dans la charge utile de ``core.jobs.submit``.
#: Un second kind rendrait ``GET moteur/resultat/<job_id>/`` 404, puisque cette
#: vue filtre sur ``kind=KIND_CALEPINAGE`` (``views/moteur.py``).
NATURE_SIMULATION = 'simulation'

#: ACAL468 / ACAL388 — le BALAYAGE d'orientation d'un pan, même kind.
NATURE_BALAYAGE = 'balayage'


def cle_resultat(hash_entree, version_moteur):
    """La clé de cache d'UN résultat — la version du moteur est DEDANS.

    L'invalidation au bump de version est donc structurelle : les résultats de
    l'ancien moteur deviennent inatteignables, sans purge à ne pas oublier.
    """
    return 'calepinage:resultat:%s:%s' % (hash_entree, version_moteur or '?')


def cle_job(job_id, calepinage_id=None):
    """La clé de cache de la charge utile d'un job (un ou plusieurs calculs).

    ACAL1247 — un job qui vise UN calepinage porte sa cible DANS la clé
    (``BackgroundJob.result_file_key``, posée dès la mise en file) : le suivi
    juge la portée sur la ligne du job, jamais sur un cache qui expire.
    """
    if calepinage_id is None:
        return 'calepinage:job:%s' % job_id
    return 'calepinage:job:%s:calepinage:%s' % (job_id, calepinage_id)


def cible_du_job(job):
    """L'id du calepinage visé par ``job`` (lu dans sa clé), ou ``None``."""
    morceaux = (getattr(job, 'result_file_key', '') or '').split(':calepinage:')
    return int(morceaux[1]) if len(morceaux) == 2 and morceaux[1].isdigit() else None


def soumettre_sur_calepinage(tache, *, company, user, calepinage_id, **kwargs):
    """``core.jobs.submit`` d'un travail sur UN calepinage, sa cible posée
    sur le job à la mise en file (ACAL1247) — la clé que la tâche publiera."""
    from core.jobs import submit

    job = submit(KIND_CALEPINAGE, tache, company=company, user=user,
                 calepinage_id=calepinage_id, **kwargs)
    job.result_file_key = cle_job(job.pk, calepinage_id)  # celle de la tâche
    job.save(update_fields=['result_file_key', 'updated_at'])
    return job


def resultat_du_job(job):
    """La charge utile d'un job TERMINÉ, ou ``None`` (best-effort).

    ``None`` veut dire « pas (encore) de résultat », jamais « résultat vide » :
    l'écran doit pouvoir distinguer les deux.
    """
    from core import cache as cache_tenant

    if job is None or not job.result_file_key:
        return None
    return cache_tenant.get(job.company_id, job.result_file_key)


@shared_task(name='calepinage.calculer')
def calculer_calepinage(job_id=None, company_id=None, entree=None,
                        entrees=None, suggestions=True):
    """Calcule un (ou plusieurs) calepinage hors requête et publie l'issue.

    Deux issues, jamais une troisième silencieuse : ``done`` avec la charge
    utile en cache, ou ``failed`` avec un motif FRANÇAIS. Un job qui reste
    « en cours » sans raison est ce qui fait perdre confiance à un écran.

    Sur une soumission MULTIPLE, chaque élément porte SA propre issue
    (``statut`` / ``motif``) : le lot est ``done`` dès qu'un élément a réussi,
    et les échecs restent lisibles un par un.
    """
    from core import cache as cache_tenant
    from core.models import BackgroundJob

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.calculer : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}

    documents = [d for d in (entrees or ([entree] if entree else []))
                 if isinstance(d, dict) and d]
    if not documents:
        job.marquer_echec("Aucun document de calepinage à calculer.")
        return {'statut': 'failed', 'motif': 'aucun document'}

    from .moteur_service import calepinage_json, erreurs_moteur_calepinage

    entree_invalide, incoherent = erreurs_moteur_calepinage()
    company = job.company
    elements = []
    reussites = 0
    motif_livraison = _livraison_de_trop(job)  # ACAL1622 — même borne que la simulation
    if motif_livraison:
        job.marquer_echec(motif_livraison)
        return {'statut': 'failed', 'motif': motif_livraison}
    job.marquer_progression(5)
    for index, document in enumerate(documents):
        repere = document.get('repere') or f'#{index + 1}'
        try:
            resultat = calepinage_json(document, company=company,
                                       user=job.user,
                                       suggestions=suggestions)
        except (entree_invalide, incoherent) as erreur:
            # ACAL1629 (suite) — le refus d'entrée est déjà une phrase ; le garde-fou
            # publie SA phrase précédée du repère en cause (panneau, obstacle : où
            # regarder), jamais le code « [controle] » (D-ACAL-228).
            motif = str(erreur)
            if isinstance(erreur, incoherent):
                motif = (('%s : ' % erreur.repere) if erreur.repere else '') + erreur.message
            elements.append({'index': index, 'repere': repere,
                             'statut': 'failed', 'motif': motif,
                             'resultat': None})
            continue
        except Exception:  # un élément ne casse pas le lot
            logger.exception('calepinage.calculer : élément %s en échec',
                             repere)
            # ACAL1629 (suite) — jamais le texte brut d'une exception à l'écran.
            elements.append({'index': index, 'repere': repere,
                             'statut': 'failed',
                             'motif': MOTIF_CALCUL_ERREUR_INATTENDUE,
                             'resultat': None})
            continue
        reussites += 1
        # IDEMPOTENT : même entrée ⇒ même empreinte ⇒ MÊME clé réécrite.
        cache_tenant.set(
            company.pk,
            cle_resultat(resultat.get('hash_entree'),
                         resultat.get('version_moteur')),
            resultat, timeout=DUREE_CACHE_S)
        elements.append({'index': index, 'repere': repere, 'statut': 'done',
                         'motif': '', 'resultat': resultat})
        job.marquer_progression(5 + int(90 * (index + 1) / len(documents)))

    charge = {'elements': elements,
              'resultat': elements[0]['resultat'] if len(elements) == 1
              else None}
    cache_tenant.set(company.pk, cle_job(job.pk), charge,
                     timeout=DUREE_CACHE_S)
    if not reussites:
        job.result_file_key = cle_job(job.pk)
        job.save(update_fields=['result_file_key', 'updated_at'])
        job.marquer_echec('; '.join(
            f"{e['repere']} : {e['motif']}" for e in elements) or 'échec')
        return {'statut': 'failed', 'elements': len(elements)}
    job.marquer_termine(cle_job(job.pk))
    return {'statut': 'done', 'reussites': reussites,
            'elements': len(elements)}


#: ACAL1622 — livraisons d'un MÊME job au-delà desquelles le calcul n'est plus
#: relancé. Un processus tué par le système (mémoire : SIGKILL, aucune
#: exception Python) remet son message en file (``CELERY_TASK_ACKS_LATE`` +
#: ``CELERY_TASK_REJECT_ON_WORKER_LOST``) : sans borne, la tâche repartait
#: sans fin et l'écran restait à 5 %. Deux essais tués ⇒ la 3e livraison dit
#: l'échec.
LIVRAISONS_MAX = 2

MOTIF_INTERROMPU = (
    'le calcul a été interrompu par le serveur (mémoire) : réessayez ou '
    'réduisez la fenêtre météo')

#: Lot 12 — limite PROPRE à ``calepinage.simuler`` (mesuré : 111-114 s pour une
#: simulation simple, donc trop près des 120 s / 180 s globaux de
#: ``settings/base.py``, laissés intacts). La dure reste sous le
#: ``stop_grace_period`` de 200 s. Une seule source pour le décorateur et les
#: messages. R27-7 : ``calepinage.relancer_moteur`` (le bouton Simuler au niveau
#: 15) la porte aussi — sans elle il héritait des 120 s globaux, l'écran disant 170.
LIMITE_DOUCE_SIMULATION_S = 170
LIMITE_DURE_SIMULATION_S = 180
DUREE_ALLOUEE_TEXTE = f'{LIMITE_DOUCE_SIMULATION_S} secondes'
#: T4-V1-012 — au-delà de la limite DOUCE de Celery
#: (``LIMITE_DOUCE_SIMULATION_S`` pour la simulation) la tâche
#: reçoit ``SoftTimeLimitExceeded`` : publiée par ``str(erreur)``, l'écran
#: affichait « SoftTimeLimitExceeded() ». La durée suit surtout le nombre
#: d'années de la série météo demandée (``parametres.simulation.
#: fenetre_annees``, une requête PVGIS horaire par pan et par base) : c'est le
#: levier nommé, et son champ fait apparaître le lien vers les réglages.
CHAMP_TEMPS_DEPASSE = 'parametres.simulation.fenetre_annees'
MOTIF_TEMPS_DEPASSE = (
    f'La simulation a dépassé le temps alloué ({DUREE_ALLOUEE_TEXTE}) : '
    'relancez-la ; si cela se reproduit, réduisez la « Fenêtre d’années '
    'météo » dans les réglages de simulation du calepinage.')
#: Lot 11 (durée) — mesuré le 04/12/2026 : 3 dépassements sur 4 tombent PENDANT
#: une demande à un service météo (PVGIS, NASA POWER). Le motif dit alors la
#: cause et quoi faire, en mots.
MOTIF_TEMPS_DEPASSE_SERVICE_METEO = (
    f'La simulation a dépassé le temps alloué ({DUREE_ALLOUEE_TEXTE}), car le '
    'service météo (PVGIS ou NASA POWER) n’a pas répondu à temps : relancez la simulation '
    'dans quelques minutes ; si cela se reproduit, réduisez la « Fenêtre '
    'd’années météo » dans les réglages de simulation du calepinage.')
#: Les fonctions qui attendent un service météo : ``(module, fonction)``.
_ATTENTES_SERVICE_METEO = frozenset({
    ('pvgis_serie', '_transport_urllib'), ('pvgis_serie', '_appeler'),
    ('nasa_power', '_charge'),
})
#: T4-V1-012 — toute autre erreur inattendue : jamais le nom ni le texte brut
#: d'une exception à l'écran (ils restent dans le journal du serveur).
MOTIF_ERREUR_INATTENDUE = (
    "La simulation a échoué sur une erreur inattendue du serveur : relancez-"
    "la ; si cela se reproduit, signalez-le à l'administrateur.")

#: ACAL1629 (suite) — un élément de ``calculer_calepinage`` en échec sur une erreur
#: non prévue : la phrase, jamais ``str(erreur)`` (« 'zones' », journal du serveur seul).
MOTIF_CALCUL_ERREUR_INATTENDUE = (
    "Le calcul du calepinage a échoué sur une erreur inattendue du serveur : "
    "relancez-le ; si cela se reproduit, signalez-le à l'administrateur.")


#: ACAL1629 — le balayage Optimiser : le levier d'un dépassement de temps est
#: la GRILLE (nombre d'orientations), pas la fenêtre météo de la simulation.
MOTIF_BALAYAGE_TEMPS_DEPASSE = (
    'Le balayage a dépassé le temps permis : réduisez la grille (moins '
    "d'inclinaisons ou d'orientations) puis relancez-le.")
#: ACAL1629 (suite) — l'erreur inattendue du balayage parle du BALAYAGE (l'onglet
#: Optimiser), jamais de « la simulation ».
MOTIF_BALAYAGE_ERREUR_INATTENDUE = (
    "Le balayage a échoué sur une erreur inattendue du serveur : relancez-"
    "le ; si cela se reproduit, signalez-le à l'administrateur.")
#: ACAL1629 — table fermée champ de refus météo → phrase de métier : jamais
#: une clé de réglage ni un nom de colonne (« gh_w_m2 ») à l'écran.
MOTIF_BALAYAGE_METEO = (
    "L'optimisation demande une année type ou une série horaire : passez la "
    'fenêtre météo à un an (Réglages simulation).')
CHAMP_METEO_PLURIANNUEL = 'meteo.gi_w_m2'
CHAMP_MODE_METEO = 'parametres.simulation.mode_meteo'


def motif_refus_balayage(refus):
    """Revue ACAL1629 — la phrase vraie d'un refus de simulation du balayage :
    la fenêtre à un an pour le seul cas pluriannuel ; le mode météo non choisi
    ou non reconnu garde SA phrase (``manquants_simulation``) ; sinon le motif."""
    from apps.calepinage.services import manquants_simulation

    if refus.champ == CHAMP_METEO_PLURIANNUEL:
        return MOTIF_BALAYAGE_METEO
    if refus.champ == CHAMP_MODE_METEO:
        return manquants_simulation.motif_mode_meteo_du_refus(refus)
    return refus.motif


def _pendant_un_service_meteo(erreur):
    """Lot 11 (durée) — la limite est-elle tombée PENDANT une demande à un
    service météo ? Lu sur la pile d'appels de l'exception, jamais deviné."""
    import os

    trace = erreur.__traceback__
    while trace is not None:
        code = trace.tb_frame.f_code
        module = os.path.splitext(os.path.basename(code.co_filename))[0]
        if (module, code.co_name) in _ATTENTES_SERVICE_METEO:
            return True
        trace = trace.tb_next
    return False


def _echec_inattendu(erreur, balayage=False):
    """``(champ, motif)`` FRANÇAIS d'une exception non prévue — T4-V1-012 ;
    ``balayage`` (ACAL1629) : le dépassement de temps parle de la grille, l'erreur
    inattendue du balayage ;
    Lot 11 : tombé pendant une demande météo, le motif nomme le service."""
    from celery.exceptions import SoftTimeLimitExceeded

    if isinstance(erreur, SoftTimeLimitExceeded):
        if balayage:
            return '', MOTIF_BALAYAGE_TEMPS_DEPASSE
        if _pendant_un_service_meteo(erreur):
            return CHAMP_TEMPS_DEPASSE, MOTIF_TEMPS_DEPASSE_SERVICE_METEO
        return CHAMP_TEMPS_DEPASSE, MOTIF_TEMPS_DEPASSE
    return '', MOTIF_BALAYAGE_ERREUR_INATTENDUE if balayage else MOTIF_ERREUR_INATTENDUE


#: Revue lot 6 (ACAL1963) — la base n'a pas pu compter la livraison : le
#: calcul n'est pas lancé et l'échec est DIT, jamais un job bloqué « en cours ».
MOTIF_COMPTE_INDISPONIBLE = (
    "le calcul n'a pas pu démarrer (base momentanément indisponible) : "
    'relancez-le dans un instant')

#: Le préfixe des compteurs de livraison (``core.SequenceCounter.cle``), et
#: leur durée de vie sans nouvelle livraison : au-delà, la ligne est supprimée.
PREFIXE_COMPTEUR_LIVRAISONS = 'calepinage:livraisons:'
HEURES_COMPTEUR_LIVRAISONS = 48


def _livraison_de_trop(job, tour=0):
    """ACAL1622 — le MOTIF d'échec de cette livraison, ``''`` si elle peut
    calculer : au-delà de :data:`LIVRAISONS_MAX` livraisons d'un même job,
    :data:`MOTIF_INTERROMPU`. ACAL1963 — le compte est DURABLE (une ligne
    ``core.SequenceCounter`` par job, incrémentée sous verrou de ligne) : un
    cache vidé ne le remet plus à 1. Revue lot 6 — une erreur de base pendant
    le compte est un échec DIT (:data:`MOTIF_COMPTE_INDISPONIBLE`) ; et la
    table reste bornée : les compteurs de livraison de la société restés sans
    livraison depuis :data:`HEURES_COMPTEUR_LIVRAISONS` heures sont supprimés
    (seul ce préfixe : jamais une séquence de numérotation)."""
    import datetime

    from django.db import DatabaseError
    from django.utils import timezone

    from core.models import SequenceCounter

    cree = getattr(job, 'created_at', None)
    cle = '%s%s:%s' % (PREFIXE_COMPTEUR_LIVRAISONS, job.pk,
                       int(cree.timestamp()) if cree else '')
    cle += ':%d' % tour if tour else ''  # Lot 63 — chaque tour d'un balayage poursuivi a SA borne
    limite = timezone.now() - datetime.timedelta(hours=HEURES_COMPTEUR_LIVRAISONS)
    try:
        rang = SequenceCounter.next(job.company, cle)
    except DatabaseError:
        logger.exception('calepinage : compte des livraisons du job #%s impossible', job.pk)
        return MOTIF_COMPTE_INDISPONIBLE
    try:
        # Revue lot 6 — le ménage a SON try : un verrou ou un interblocage entre
        # deux purges est journalisé et ne change jamais le verdict du compte.
        SequenceCounter.objects.filter(
            company_id=job.company_id, cle__startswith=PREFIXE_COMPTEUR_LIVRAISONS,
            updated_at__lt=limite).delete()
    except DatabaseError:
        logger.exception('calepinage : purge des compteurs de livraison impossible (job #%s)', job.pk)
    return MOTIF_INTERROMPU if rang > LIVRAISONS_MAX else ''


def _publier_echec(job, calepinage, champ, motif):
    """ACAL126 — l'échec d'une simulation, publié comme un succès : la charge
    ``{elements: [{index, repere, statut: 'failed', champ, motif}],
    resultat: None}`` en cache, ``job.message_erreur`` gardant son texte,
    jamais préfixé de la clé technique (ACAL1629)."""
    from core import cache as cache_tenant

    charge = {'elements': [{'index': 0, 'repere': str(calepinage.pk),
                            'statut': 'failed', 'champ': champ or '',
                            'motif': motif or '', 'resultat': None}],
              'resultat': None}
    cache_tenant.set(job.company_id, cle_job(job.pk, calepinage.pk), charge,
                     timeout=DUREE_CACHE_S)
    job.result_file_key = cle_job(job.pk, calepinage.pk)
    job.save(update_fields=['result_file_key', 'updated_at'])
    # D-ACAL-228 : le texte montré à l'écran dit la phrase, jamais « champ.technique : » ; le champ
    # reste servi à part dans ``elements[0].champ``. Rejeu 18 : « champ : motif » va au journal seul.
    logger.info('calepinage #%s : échec publié — %s : %s', calepinage.pk, champ or '-', motif or '')
    job.marquer_echec(motif or '')


def _publier_echec_du_calcul(job, calepinage, champ, motif):
    """Lot 69 — l'échec d'une simulation ou d'une relance du moteur, publié comme tout échec ET rangé
    (``simulation_auto.noter_dernier_echec``) : ``GET resultat/`` en redit la cause après un
    rechargement de page, tant que l'entrée du calcul n'a pas changé. Le balayage et le recalcul de
    la pose gardent ``_publier_echec`` seul.

    L'ordre compte : l'échec est publié D'ABORD (l'état du job devient terminé), puis rangé. Après la
    limite douce (170 s) il ne reste que 10 s avant l'arrêt forcé ; le rangement reconstruit tout le
    contexte d'entrée, et s'il passait avant, un dépassement laisserait le job « en cours » pour toujours.
    ``noter_dernier_echec`` ne lève jamais : un rangement raté est journalisé, l'état publié ne bouge pas."""
    from .services import simulation_auto

    _publier_echec(job, calepinage, champ, motif)
    simulation_auto.noter_dernier_echec(calepinage, champ, motif)


@shared_task(name='calepinage.simuler',
             soft_time_limit=LIMITE_DOUCE_SIMULATION_S,
             time_limit=LIMITE_DURE_SIMULATION_S)
def simuler_calepinage(job_id=None, company_id=None, calepinage_id=None,
                       nature=NATURE_SIMULATION, forcer=False,
                       variante_id=None):
    """CALX5 — la SIMULATION hors requête, sur le kind existant (D-CALX 12).

    Deux issues, jamais une troisième silencieuse : ``done`` avec le résumé du
    calcul en cache, ou ``failed`` avec un motif FRANÇAIS qui NOMME le champ
    fautif (mode météo non saisi, aucun pan équipé, site sans épingle). Le
    calepinage est relu ICI, borné à la société du job : une instance de
    modèle ne voyage jamais dans une charge utile Celery.
    """
    from core import cache as cache_tenant
    from core.models import BackgroundJob

    from .models import Calepinage
    from .services import simulation as service_simulation
    from .services.chaine_pertes import MeteoIndecise
    from .services.simulation import SimulationRefusee

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.simuler : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}

    calepinage = (Calepinage.objects
                  .filter(pk=calepinage_id, company=job.company)
                  .first())
    if calepinage is None:
        job.marquer_echec('Calepinage introuvable : la simulation est '
                          'abandonnée.')
        return {'statut': 'failed', 'motif': 'calepinage introuvable'}

    # ACAL112 — la variante est relue ICI, bornée au calepinage du job.
    variante = None
    if variante_id:
        variante = calepinage.variantes.filter(pk=variante_id).first()
        if variante is None:
            job.marquer_echec('Variante introuvable : la simulation est '
                              'abandonnée.')
            return {'statut': 'failed', 'motif': 'variante introuvable'}

    motif_livraison = _livraison_de_trop(job)
    if motif_livraison:
        _publier_echec_du_calcul(job, calepinage, '', motif_livraison)
        return {'statut': 'failed', 'motif': motif_livraison}
    job.marquer_progression(5)
    try:
        # Lot 11 (durée) — chaque étape franchie avance la barre (elle restait
        # figée au début pendant toute la simulation).
        rendu = service_simulation.simuler_calepinage(
            calepinage, forcer=bool(forcer), variante=variante,
            progression=job.marquer_progression)
    except (SimulationRefusee, MeteoIndecise) as refus:  # ACAL1629 : même champ, même motif
        # ACAL126 — l'échec est STRUCTURÉ comme un succès : la charge du
        # cache porte ``elements[0] = {statut, champ, motif}`` que
        # ``GET moteur/resultat/<job>/`` sert, et l'écran pointe le champ.
        _publier_echec_du_calcul(job, calepinage, refus.champ or 'simulation', refus.motif)
        return {'statut': 'failed', 'champ': refus.champ}
    except Exception as erreur:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.simuler : calepinage #%s en échec',
                         calepinage_id)
        champ, motif = _echec_inattendu(erreur)  # T4-V1-012
        _publier_echec_du_calcul(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}

    resume = {
        'calepinage': calepinage.pk,
        'variante': variante.pk if variante is not None else None,
        'nature': nature,
        'deja_calcule': rendu['deja_calcule'],
        'hash_entree': rendu.get('hash_entree'),
        'calcule_le': rendu.get('calcule_le'),
        'duree_s': rendu.get('duree_s'),
    }
    charge = {'elements': [{'index': 0, 'repere': str(calepinage.pk),
                            'statut': 'done', 'motif': '',
                            'resultat': resume}],
              'resultat': resume}
    cache_tenant.set(job.company_id, cle_job(job.pk, calepinage.pk), charge,
                     timeout=DUREE_CACHE_S)
    job.marquer_termine(cle_job(job.pk, calepinage.pk))
    from .services.simulation_auto import oublier_dernier_echec
    oublier_dernier_echec(job.company_id, calepinage.pk)  # lot 69 : un calcul réussi efface la cause d'avant
    return {'statut': 'done', 'calepinage': calepinage.pk}


@shared_task(name='calepinage.preparer_rapport',
             soft_time_limit=preparation_rapport.LIMITE_DOUCE_S,
             time_limit=preparation_rapport.LIMITE_DURE_S)
def preparer_rapport_etude(job_id=None, company_id=None, calepinage_id=None,
                           langue=None, cle=None,
                           document='rapport_etude'):
    """ACAL2174 — met en page le rapport d'étude hors requête et publie
    l'issue (``pret`` avec le PDF, ou ``echec`` avec le champ et le motif
    français) sous la clé d'état que la route relit. Aucune version remise
    n'est écrite (ACAL222) et aucun statut ne bouge."""
    from core.models import BackgroundJob

    from .models import Calepinage
    from .services.equipements import lecture_sans_relance
    from .services.rapport import RapportRefuse

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.preparer_rapport : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}

    def echec(champ, motif):
        preparation_rapport.publier(job.company_id, cle, preparation_rapport.ECHEC,
                                    champ=champ, motif=motif)
        job.marquer_echec(motif)
        return {'statut': 'failed', 'champ': champ}

    calepinage = (Calepinage.objects
                  .filter(pk=calepinage_id, company=job.company)
                  .first())
    if calepinage is None:
        return echec('resultat', 'Calepinage introuvable : la préparation est abandonnée.')
    motif_livraison = _livraison_de_trop(job)  # ACAL1622 — même borne
    if motif_livraison:
        return echec('resultat', motif_livraison)
    job.marquer_progression(5)
    try:
        with lecture_sans_relance():  # Lot 69 — un document demandé par une lecture ne relance aucun calcul
            octets = preparation_rapport.octets_du_document(calepinage, document, langue)
    except RapportRefuse as refus:
        return echec(refus.champ or 'resultat', str(refus))
    except Exception:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.preparer_rapport : calepinage #%s en échec',
                         calepinage_id)
        return echec('resultat', preparation_rapport.MOTIFS[document])
    preparation_rapport.publier(job.company_id, cle, preparation_rapport.PRET,
                                octets=bytes(octets))
    job.marquer_termine(cle)
    return {'statut': 'done', 'calepinage': calepinage.pk}


#: ACAL2019 — le moteur unique n'a rien rangé (dossier hors moteur, porteur introuvable).
MOTIF_RELANCE_REFUSEE = "Le moteur n'a pas pu recalculer cette conception : %s"
#: F28-4 — le code du refus de lieu du moteur (contrat ``conception_lead.json``) : SANS lead, c'est le fonctionnement
#: normal d'un calepinage (la production vient de la simulation de la pose), servi ``nature: 'information'``.
CODE_REFUS_LIEU = 'localisation_inconnue'
NATURE_INFORMATION = 'information'


def conception_refusee_servie(refus, message, sans_lead):
    """``conception_refusee`` servie (job « Simuler » et ``GET resultat/``) : ``{champ, motif}``, la phrase d'alerte ;
    F28-4 — calepinage sans lead refusé faute de lieu : la phrase du moteur seule et ``nature: 'information'``."""
    champ = refus.get('champ') or 'conception'
    if sans_lead and refus.get('code') == CODE_REFUS_LIEU:
        return {'champ': champ, 'motif': message, 'nature': NATURE_INFORMATION}
    return {'champ': champ, 'motif': MOTIF_RELANCE_REFUSEE % message}


#: Lot 22 — un refus du moteur sans phrase : dit en clair, jamais son code technique.
MOTIF_REFUS_SANS_PHRASE = 'le motif du refus n\'a pas été transmis, relancez « Simuler »'

#: Lot 22 (simulation 534) — la relance a fini sans que la simulation RANGÉE soit à jour, et sans
#: refus nommé de la pose ni du moteur : dit tel quel, jamais « terminé » sur une simulation périmée.
#: ACAL1666 (R86) — la phrase dit ce qui ne va pas ET le geste ; champ ``simulation`` (hors des champs
#: que l'écran propose de « Réessayer ») : relancer tel quel referait la même simulation périmée.
MOTIF_POSE_NON_SIMULEE = ("La simulation de la pose n'a pas pu être mise à jour : le matériel retenu par le "
                          "moteur n'est pas celui que lit le calepinage, la simulation affichée n'est donc pas "
                          "à jour. Désignez le module et l'onduleur à l'étape Électrique, puis relancez "
                          "la simulation.")
#: Lot 66 / relance — champ À LUI (jamais ``simulation``, partagé par d'autres refus) : l'écran y met le geste
#: « Reprendre le matériel du devis et relancer » (``PanneauProduction.jsx::BoutonCalculer``).
CHAMP_POSE_NON_SIMULEE = 'simulation.materiel'
#: Lot 69 — le même refus SANS devis lié : il n'y a pas de matériel du devis à reprendre, l'écran n'offre donc
#: pas « Reprendre le matériel du devis et relancer » ; le champ ``plans`` y met « Ouvrir le matériel électrique »
#: (``suiviSimulation.js::CIBLES_HORS_REGLAGES``), le geste qui fixe le matériel, sans « Réessayer » qui boucle.
CHAMP_MATERIEL_SANS_DEVIS = 'plans'
#: Lot 69 (D-ACAL-228) — le refus « matériel divergent » nomme les DEUX matériels comparés : celui avec lequel
#: le moteur a simulé la pose, et celui que le calepinage lit à l'étape Électrique ; puis le geste.
MOTIF_MATERIEL_DIVERGENT = ("La simulation de la pose n'a pas pu être mise à jour : le moteur l'a simulée avec "
                            "%s, alors que le calepinage lit %s à l'étape Électrique (matériel électrique). "
                            "La simulation affichée n'est donc pas à jour. %s")
GESTE_MATERIEL_AVEC_DEVIS = ("Reprenez le matériel du devis et relancez, ou désignez le module et l'onduleur "
                             "à l'étape Électrique puis relancez la simulation.")
GESTE_MATERIEL_SANS_DEVIS = ("Désignez le module et l'onduleur à l'étape Électrique pour les fixer, "
                             "puis relancez la simulation.")
#: Lot 22 (simulation 534, R1) — la relance a fini sans qu'AUCUNE simulation soit rangée, sans
#: manque ni refus nommé : jamais « terminé / déjà calculé » sur une simulation qui n'existe pas.
MOTIF_POSE_JAMAIS_SIMULEE = ("La pose n'a pas été simulée : le moteur a recalculé la conception sans lire "
                             "cette pose, aucune simulation n'est rangée.")
#: Lot 22 (simulation 534, R2) — devis de POMPAGE (marché ``agricole``) : le moteur ne lit pas la pose
#: (``moteur.pose_reelle`` rend ``None``), la relancer ne la simulera jamais. Dit en clair, champ
#: ``marche`` (hors ``CHAMPS_RELANCABLES`` de l'écran : pas de « Réessayer » qui boucle).
MOTIF_POSE_POMPAGE = ("La simulation de la pose n'est pas encore disponible pour un devis de pompage : "
                      "le moteur ne simule pas la pose d'un dossier agricole.")
CHAMP_POSE_POMPAGE = 'marche'


def _entete_de_simulation(calepinage, cle):
    """L'entête rangée de la simulation (``{hash_entree, calcule_le, duree_s…}``), ``{}`` sans."""
    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    entete = resultat.get(cle)
    return dict(entete) if isinstance(entete, dict) else {}


def _premier_manquant(manquants):
    """``(champ, motif)`` du premier manque de la pose (liste de ``{champ, motif}``)."""
    premier = manquants[0] if isinstance(manquants[0], dict) else {}
    return premier.get('champ') or '', premier.get('motif') or MOTIF_POSE_NON_SIMULEE


def _refus_brut_du_moteur(relance):
    """Le refus RANGÉ tel quel (``{code, champ, message[, refus_code]}``) de la conception que cette relance
    laisse courante (le résultat du moteur, sinon la version rangée), ``{}`` quand elle n'est pas refusée."""
    refus = getattr(getattr(relance, 'resultat', None), 'refus', None)
    if refus is None and getattr(getattr(relance, 'conception', None), 'etat', None) == 'refus':
        refus = getattr(relance.conception, 'refus', None)
    return refus if isinstance(refus, dict) else {}


def _refus_du_moteur(relance, sans_lead=False):
    """``{champ, motif[, nature]}`` (:func:`conception_refusee_servie`) du refus de la conception que cette relance
    laisse courante (le résultat du moteur, sinon la version rangée), ``None`` quand elle n'est pas refusée."""
    refus = _refus_brut_du_moteur(relance)
    if refus.get('message'):
        from core.electrique.en_mots import redire  # lot 42 (S3-3) : même phrase que la lecture
        return conception_refusee_servie(refus, redire(refus['message']), sans_lead)
    return None


def _simulee_avant_la_conception(calepinage, relance, etat):
    """Lot 41 — le moteur simule la pose PENDANT son calcul, donc avec la conception d'AVANT : quand
    la relance range une conception complète qui change ce que la simulation en lit (consommation,
    matériel — une conception jusque-là refusée, par exemple), la simulation rangée est périmée dès
    son écriture. Vrai alors : la tâche relance UNE seconde fois, la pose est simulée avec la
    conception qu'elle vient de ranger (un seul appui sur « Simuler » suffit). ACAL2109 — que CETTE
    relance ait écrit ou non : la version rangée pendant elle par la relance qu'une désignation a
    mise en file change la lecture tout autant ; seule la simulation périmée en décide."""
    from .services.comparaison import simulation_perimee_du_calepinage
    from .services.devis_retenu import lecture_de_liste

    if (getattr(relance, 'refus', None)
            or etat.get('refus_pose') is not None or etat.get('manquants_pose')
            or _refus_du_moteur(relance) is not None):
        return False
    calepinage.refresh_from_db(fields=['resultat'])
    with lecture_de_liste():
        return simulation_perimee_du_calepinage(calepinage)


def _echec_passager(etat):
    """Lot 42 (S3-1) — la simulation de la pose a échoué pour une cause PASSAGÈRE : délai dépassé,
    erreur inattendue, source météo injoignable. Un refus NOMMÉ (une saisie manque, une pose
    incomplète) n'en est pas un : lui se corrige à l'écran."""
    from .services.layout import porte_de_la_tache_qui_simule
    from .services.nasa_power import NasaPowerIndisponible
    from .services.pvgis_serie import PvgisIndisponible
    from .services.simulation import SimulationRefusee

    refus = etat.get('refus_pose')
    if refus is None or isinstance(refus, porte_de_la_tache_qui_simule().SimulationEnCours):
        return False
    if isinstance(refus, SimulationRefusee):
        return isinstance(refus.__cause__, (PvgisIndisponible, NasaPowerIndisponible))
    return True


def _materiel_en_mots(designations, a_defaut):
    """« le module « A » et l'onduleur « B » » (les rôles nommés seulement), ``a_defaut`` sans aucun."""
    designations = designations or {}
    morceaux = [('le module « %s »' % designations['module']) if designations.get('module') else '',
                ("l'onduleur « %s »" % designations['onduleur']) if designations.get('onduleur') else '']
    return ' et '.join(m for m in morceaux if m) or a_defaut


def _designations_lues(calepinage):
    """Les désignations du matériel que lit le calepinage (celles que sert ``GET resultat/``)."""
    from .services.devis_retenu import lecture_de_liste
    from .services.electrique import entree_stockee, resoudre_materiel

    with lecture_de_liste():
        resolu = resoudre_materiel(calepinage.company, entree_stockee(calepinage) or {}, calepinage=calepinage)
    return (resolu or {}).get('designations') or {}


def _refus_materiel_divergent(calepinage, materiel_moteur):
    """Lot 69 (D-ACAL-228) — ``(champ, motif)`` du refus « matériel divergent » : la phrase nomme le matériel
    simulé par le moteur et celui que lit le calepinage ; avec un devis lié, le champ à lui (l'écran offre
    « Reprendre le matériel du devis et relancer ») ; sans devis, :data:`CHAMP_MATERIEL_SANS_DEVIS`."""
    simule = _materiel_en_mots(materiel_moteur, "un matériel qu'il n'a pas nommé")
    lu = _materiel_en_mots(_designations_lues(calepinage), 'aucun matériel désigné')
    if getattr(calepinage, 'devis_id', None):
        return CHAMP_POSE_NON_SIMULEE, MOTIF_MATERIEL_DIVERGENT % (simule, lu, GESTE_MATERIEL_AVEC_DEVIS)
    return CHAMP_MATERIEL_SANS_DEVIS, MOTIF_MATERIEL_DIVERGENT % (simule, lu, GESTE_MATERIEL_SANS_DEVIS)


def _refus_de_la_pose(calepinage, relance, etat, entete, materiel_moteur=None):
    """Lot 22 (simulation 534) — ``(champ, motif)`` NOMMÉ quand la relance n'a pas laissé une
    simulation à jour, ``None`` sinon. Le moteur (``moteur._base_de_la_pose``) garde la
    production de la ville sur un refus de la pose : la tâche lit ce refus dans l'``etat`` du
    contexte (``refus_pose`` / ``manquants_pose``). Puis : une simulation RANGÉE encore périmée
    (empreinte d'entrée ≠ celle que sert ``GET resultat/``) n'est jamais « terminée » — elle
    dit les manques de la pose, sinon le refus du moteur, sinon :data:`MOTIF_POSE_NON_SIMULEE`.
    R1 — AUCUNE simulation rangée n'est pas « déjà calculé » : mêmes motifs, sinon
    :data:`MOTIF_POSE_JAMAIS_SIMULEE` (champ ``simulation`` : rien à réessayer tel quel).
    R2 — un devis de pompage (marché ``agricole``) sans simulation à jour dit
    :data:`MOTIF_POSE_POMPAGE` avant tout manque ou refus : le moteur agricole ne lit pas la pose."""
    from .services.comparaison import simulation_perimee_du_calepinage
    from .services.devis_retenu import lecture_de_liste
    from .services.layout import porte_de_la_tache_qui_simule
    from .services.pose_pour_moteur import pose_servie
    from .services.simulation import SimulationRefusee

    porte = porte_de_la_tache_qui_simule()
    refus = etat.get('refus_pose')
    if isinstance(refus, porte.SimulationEnCours):
        return '', porte.message_en_cours
    if isinstance(refus, SimulationRefusee):
        return refus.champ or 'simulation', refus.motif
    if refus is not None:
        logger.error('calepinage.relancer_moteur : simulation de la pose du calepinage #%s en échec',
                     calepinage.pk, exc_info=refus)
        return _echec_inattendu(refus)
    if etat.get('manquants_pose'):
        return _premier_manquant(etat['manquants_pose'])
    # Lecture de liste (Bascule 15) : la conception rangée est lue telle quelle, sans relance remise en file.
    simulee = bool(entete.get('hash_entree'))
    with lecture_de_liste():
        if simulee and not simulation_perimee_du_calepinage(calepinage):
            return None  # la simulation rangée EST celle que sert ``GET resultat/``
        if getattr(getattr(relance, 'resultat', None), 'marche', None) == 'agricole':
            # R2 — ni un manque de la pose ni un refus du moteur : les corriger ne ferait toujours pas
            # simuler la pose d'un pompage. Le dire, sans bouton qui relance la même impasse.
            return CHAMP_POSE_POMPAGE, MOTIF_POSE_POMPAGE
        manquants = (pose_servie(calepinage.company, calepinage.pk) or {}).get('manquants') or []
    if manquants:
        return _premier_manquant(manquants)
    refus_moteur = _refus_du_moteur(relance)
    if refus_moteur is not None:
        return refus_moteur['champ'], refus_moteur['motif']
    return (_refus_materiel_divergent(calepinage, materiel_moteur) if simulee
            else ('simulation', MOTIF_POSE_JAMAIS_SIMULEE))


def _pose_malgre_le_refus_du_moteur(calepinage, relance, etat, echec, materiel_moteur=None):
    """Lot 70 (parcours commerciale) — le marché C&I refuse AVANT de simuler la pose quand un prix de
    prestation manque (``decisions.decider_ci`` → ``etude_ci.refus_devis_auto_ci``) : la production ne
    dépend pourtant pas du prix, qui ne sert qu'au chiffrage du devis à blanc. Quand le seul échec est
    CE refus du moteur, la pose est simulée seule avec SON matériel (la porte de « Tout recalculer »)
    et le verdict est relu : la simulation aboutit, le refus reste dit à part (``conception_refusee``).
    Rend le nouvel échec ``(champ, motif)`` ou ``None`` ; tout autre échec est rendu tel quel.
    Lot 69 (parcours-refus) — SEUL le refus « prix à renseigner » (``refus_code`` =
    ``CODE_PRIX_A_RENSEIGNER``) poursuit : un refus du matériel, une incompatibilité, un toit sans pan…
    gardent l'échec d'avant, motif dit, rien de simulé ni de rangé. P94-02 — une simulation FORCÉE que ce
    même refus a empêchée (``forcer_pose`` resté dans l'état) se fait ici aussi, sans échec à relire."""
    from .services.layout import code_prix_a_renseigner

    refus_moteur, forcer = _refus_du_moteur(relance), bool(etat.get('forcer_pose'))
    if (refus_moteur is None or (echec != (refus_moteur['champ'], refus_moteur['motif'])
                                 and not (forcer and echec is None))
            or _refus_brut_du_moteur(relance).get('refus_code') != code_prix_a_renseigner()
            or etat.get('refus_pose') is not None or etat.get('manquants_pose')):
        return echec
    from .services.chaine_pertes import MeteoIndecise
    from .services.pose_pour_moteur import simuler_pose
    from .services.simulation import CLE_SIMULATION, SimulationRefusee

    try:
        rendu = simuler_pose(calepinage, **({'forcer': True} if forcer else {}))
    except (SimulationRefusee, MeteoIndecise) as refus:  # un refus NOMMÉ de la pose se dit tel quel
        return refus.champ or 'simulation', refus.motif
    if not rendu.get('complete'):
        return _premier_manquant(rendu['manquants']) if rendu.get('manquants') else echec
    calepinage.refresh_from_db(fields=['resultat'])
    return _refus_de_la_pose(calepinage, relance, etat, _entete_de_simulation(calepinage, CLE_SIMULATION),
                             materiel_moteur=materiel_moteur)


@shared_task(name='calepinage.relancer_moteur',
             soft_time_limit=LIMITE_DOUCE_SIMULATION_S, time_limit=LIMITE_DURE_SIMULATION_S)
def relancer_moteur_calepinage(job_id=None, company_id=None, calepinage_id=None,
                               nature=NATURE_SIMULATION, reprise=None, forcer=False,
                               variante_id=None):
    """ACAL2019 (niveau de règles 15) — le bouton « Relancer la simulation » hors requête :
    UNE relance FORCÉE du moteur unique (``services.layout.relancer_le_moteur``), qui
    exécute la simulation de la pose (ADEV149) et écrit ``Calepinage.resultat`` ; le job
    publie la même charge que ``simuler_calepinage`` (``elements[0]`` + ``resultat``).
    ``variante_id`` : :func:`_simuler_la_variante`."""
    from django.db import transaction

    from core.models import BackgroundJob

    from .models import Calepinage
    from .services.chaine_pertes import MeteoIndecise
    from .services.layout import porte_de_la_tache_qui_simule, relancer_le_moteur
    from .services.pose_pour_moteur import noter_materiel_simule
    from .services.simulation import CLE_SIMULATION, SimulationRefusee

    if job_id is None and reprise:  # R27-1 — la reprise automatique : aucun job, aucun auteur
        return _reprendre_simulation_pvgis(company_id, calepinage_id, **reprise)
    porte = porte_de_la_tache_qui_simule()  # cliquet ACAL1009 : la vente lue par services/layout

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.relancer_moteur : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}
    calepinage = Calepinage.objects.filter(pk=calepinage_id, company=job.company).first()
    if calepinage is None:
        job.marquer_echec('Calepinage introuvable : la relance est abandonnée.')
        return {'statut': 'failed', 'motif': 'calepinage introuvable'}
    if variante_id:
        return _simuler_la_variante(job, calepinage, variante_id, nature, forcer)
    motif_livraison = _livraison_de_trop(job)
    if motif_livraison:
        _publier_echec_du_calcul(job, calepinage, '', motif_livraison)
        return {'statut': 'failed', 'motif': motif_livraison}
    job.marquer_progression(5)
    entete_avant = _entete_de_simulation(calepinage, CLE_SIMULATION)
    try:
        # Lot 22 (simulation 534) — comme son jumeau ``receivers.executer_relance`` : la tâche
        # SIMULE la pose (porte de la vente) ; sans ce contexte la porte de la pose levait
        # ``SimulationEnCours`` et le bouton finissait sur « erreur inattendue ».
        with transaction.atomic(), porte.contexte() as etat, noter_materiel_simule() as materiel_moteur:
            etat['forcer_pose'] = forcer
            relance = relancer_le_moteur(calepinage, user=job.user)
            if _simulee_avant_la_conception(calepinage, relance, etat):
                relance = relancer_le_moteur(calepinage, user=job.user)
            if entete_avant.get('hash_entree') and _echec_passager(etat):
                # Lot 42 (S3-1) — le moteur rangeait quand même une conception calculée sur la
                # production de la ville : elle périmait la simulation rangée, que ``GET resultat/``
                # ne servait plus. Un échec passager n'écrit RIEN : la conception d'avant reste, son
                # résultat reste servi, et le job dit l'échec.
                transaction.set_rollback(True)
    except porte.SimulationEnCours:
        # Lot 22 (simulation 534) — un refus PRÉVU dit sa phrase (sans clé de champ), jamais
        # « erreur inattendue ».
        _publier_echec(job, calepinage, '', porte.message_en_cours)
        return {'statut': 'failed', 'champ': '', 'motif': porte.message_en_cours}
    except (SimulationRefusee, MeteoIndecise) as refus_nomme:  # jumeau de simuler_calepinage
        champ = refus_nomme.champ or 'simulation'
        _publier_echec_du_calcul(job, calepinage, champ, refus_nomme.motif)
        return {'statut': 'failed', 'champ': champ, 'motif': refus_nomme.motif}
    except Exception as erreur:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.relancer_moteur : calepinage #%s en échec', calepinage_id)
        champ, motif = _echec_inattendu(erreur)
        _publier_echec_du_calcul(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}
    try:
        # Lot 69 — le verdict lit encore la pose et le matériel (lecture lourde, limite douce possible) :
        # une erreur ICI laissait le job « en cours » à 5 % pour toujours. Elle finit en échec, motif dit.
        refus = getattr(relance, 'refus', None)
        if refus:
            # Lot 22 — la phrase du refus, jamais son ``code`` technique à l'écran.
            motif = MOTIF_RELANCE_REFUSEE % (refus.get('message') or MOTIF_REFUS_SANS_PHRASE)
            _publier_echec_du_calcul(job, calepinage, refus.get('champ') or 'conception', motif)
            return {'statut': 'failed', 'motif': motif}
        calepinage.refresh_from_db(fields=['resultat'])
        entete = _entete_de_simulation(calepinage, CLE_SIMULATION)
        echec_de_la_pose = _refus_de_la_pose(calepinage, relance, etat, entete, materiel_moteur=materiel_moteur)
        if echec_de_la_pose is not None or etat.get('forcer_pose'):
            echec_de_la_pose = _pose_malgre_le_refus_du_moteur(calepinage, relance, etat, echec_de_la_pose,
                                                               materiel_moteur=materiel_moteur)
            entete = _entete_de_simulation(calepinage, CLE_SIMULATION)
        if echec_de_la_pose is not None:
            champ, motif = echec_de_la_pose
            _publier_echec_du_calcul(job, calepinage, champ, motif)
            return {'statut': 'failed', 'champ': champ, 'motif': motif}
        _publier_succes(job, calepinage, nature, entete_avant, entete,
                        conception_refusee=_refus_du_moteur(relance, sans_lead=not calepinage.lead_id))
    except Exception as erreur:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.relancer_moteur : verdict du calepinage #%s en échec', calepinage_id)
        champ, motif = _echec_inattendu(erreur)
        _publier_echec_du_calcul(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}
    return {'statut': 'done', 'calepinage': calepinage.pk}


def _reprendre_simulation_pvgis(company_id, calepinage_id, layout_hash='', essai=1, jeton=None):
    """R27-1 — la reprise AUTOMATIQUE d'une simulation de pose que PVGIS a laissée sans réponse
    (programmée par ``simulation_auto.programmer_reprise_pvgis``, 1 min puis 5 min après, comme
    ``relancer_moteur_calepinage(reprise=…)`` SANS job). Le chemin du bouton : la relance
    du moteur unique simule la pose et range la conception du lead. Abandonnée si la pose a
    changé entre-temps ou si une autre reprise l'a remplacée (jeton) ; PVGIS encore muet ⇒ la
    reprise suivante, sinon l'abandon dit."""
    from django.db import transaction

    from .models import Calepinage
    from .services import simulation_auto
    from .services.layout import porte_de_la_tache_qui_simule, relancer_le_moteur
    from .services.simulation import CLE_SIMULATION

    reprise = simulation_auto.reprise_pvgis(company_id, calepinage_id)
    if not reprise or not jeton or reprise.get('jeton') != jeton:
        return {'statut': 'ignoree'}
    calepinage = Calepinage.objects.filter(pk=calepinage_id, company_id=company_id).first()
    if calepinage is None or (calepinage.layout_hash or '') != (layout_hash or ''):
        simulation_auto.oublier_reprise_pvgis(company_id, calepinage_id)
        return {'statut': 'abandonnee'}
    porte = porte_de_la_tache_qui_simule()
    entete_avant = _entete_de_simulation(calepinage, CLE_SIMULATION)
    try:
        with transaction.atomic(), porte.contexte() as etat:
            relance = relancer_le_moteur(calepinage, user=None)
            if _simulee_avant_la_conception(calepinage, relance, etat):
                relance = relancer_le_moteur(calepinage, user=None)
            coupure = simulation_auto.coupure_pvgis(etat.get('refus_pose'))
            if coupure and entete_avant.get('hash_entree'):
                transaction.set_rollback(True)  # Lot 42 (S3-1) : la simulation d'avant reste servie
    except Exception:  # noqa: BLE001 — pose changée pendant, refus nommé : la reprise s'arrête (D-ENF22-BLE001)
        logger.exception('R27-1 : reprise de la simulation du calepinage #%s en échec', calepinage_id)
        simulation_auto.oublier_reprise_pvgis(company_id, calepinage_id)
        return {'statut': 'abandonnee'}
    if coupure:
        return {'statut': simulation_auto.programmer_reprise_pvgis(
            calepinage, reprise.get('hash_entree'), essai=essai + 1)}
    simulation_auto.oublier_reprise_pvgis(company_id, calepinage_id)
    return {'statut': 'done'}


def _simuler_a_la_porte(tache, calepinage, **porte):
    """LA porte du moteur unique (``pose_pour_moteur.simuler_pose``, sans relancer la conception) :
    ``('', '')`` quand la simulation est rangée, sinon le ``(champ, motif)`` de l'échec."""
    from .services.chaine_pertes import MeteoIndecise
    from .services.pose_pour_moteur import simuler_pose
    from .services.simulation import SimulationRefusee

    try:
        rendu = simuler_pose(calepinage, **porte)
    except (SimulationRefusee, MeteoIndecise) as refus:  # jumeau de simuler_calepinage
        return refus.champ or 'simulation', refus.motif
    except Exception as erreur:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.%s : calepinage #%s en échec', tache, calepinage.pk)
        return _echec_inattendu(erreur)
    return ('', '') if rendu.get('complete') else _premier_manquant(rendu['manquants'])


def _simuler_la_variante(job, calepinage, variante_id, nature, forcer):
    """ACAL2019 (D-ACAL-279) — une VARIANTE par le moteur unique : sa conception est simulée par la
    porte de « Tout recalculer ». La conception du lead (une par porteur) n'est pas relancée, et rien
    de la pose principale ne bouge : résultat, marqueur, cause du dernier échec, reprise PVGIS."""
    from .services.simulation import CLE_SIMULATION

    variante = calepinage.variantes.filter(pk=variante_id).first()
    if variante is None:
        job.marquer_echec('Variante introuvable : la simulation est abandonnée.')
        return {'statut': 'failed', 'motif': 'variante introuvable'}
    champ, motif = '', _livraison_de_trop(job)
    if not motif:
        job.marquer_progression(5)
        entete_avant = _entete_de_simulation(variante, CLE_SIMULATION)
        champ, motif = _simuler_a_la_porte('relancer_moteur', calepinage, variante=variante,
                                           forcer=bool(forcer), progression=job.marquer_progression)
    if motif:
        _publier_echec(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}
    variante.refresh_from_db(fields=['resultat'])
    _publier_succes(job, calepinage, nature, entete_avant,
                    _entete_de_simulation(variante, CLE_SIMULATION), variante=variante)
    return {'statut': 'done', 'calepinage': calepinage.pk}


def _publier_succes(job, calepinage, nature, entete_avant, entete, conception_refusee=None, variante=None):
    """La charge d'un job fini (``elements[0]`` + ``resultat``, celle de ``simuler_calepinage``) ;
    rend vrai quand la simulation rangée a CHANGÉ. Lot 22 (simulation 534) — l'heure ne ment pas :
    rien de recalculé ⇒ ``deja_calcule`` et l'heure du calcul EXISTANT (sans durée) ; recalculé ⇒
    son heure et sa durée. Lot 41 — ``conception_refusee`` (``{champ, motif[, nature]}`` de
    :func:`_refus_du_moteur`) : la simulation de la pose a réussi mais le moteur refuse la conception ;
    le job reste « terminé » et le DIT (clé ``conception_refusee``, sinon ``null``)."""
    from core import cache as cache_tenant

    recalcule = bool(entete.get('hash_entree')) and (
        (entete.get('hash_entree'), entete.get('calcule_le'))
        != (entete_avant.get('hash_entree'), entete_avant.get('calcule_le')))
    resume = {'calepinage': calepinage.pk, 'variante': None if variante is None else variante.pk,
              'nature': nature, 'deja_calcule': not recalcule,
              'hash_entree': entete.get('hash_entree'), 'calcule_le': entete.get('calcule_le'),
              'duree_s': entete.get('duree_s') if recalcule else None,
              'conception_refusee': conception_refusee or None}
    charge = {'elements': [{'index': 0, 'repere': str(calepinage.pk), 'statut': 'done', 'motif': '',
                            'resultat': resume}],
              'resultat': resume}
    cache_tenant.set(job.company_id, cle_job(job.pk, calepinage.pk), charge, timeout=DUREE_CACHE_S)
    job.marquer_termine(cle_job(job.pk, calepinage.pk))
    if variante is None:  # lot 69 : un calcul réussi de la pose efface la cause d'avant
        from .services.simulation_auto import oublier_dernier_echec
        oublier_dernier_echec(job.company_id, calepinage.pk)
    return recalcule


@shared_task(name='calepinage.recalculer_pose', queue='bulk',
             soft_time_limit=LIMITE_DOUCE_SIMULATION_S, time_limit=LIMITE_DURE_SIMULATION_S)
def recalculer_pose_calepinage(job_id=None, company_id=None, calepinage_id=None,
                               nature=NATURE_SIMULATION):
    """Lot 40 — « Tout recalculer » pour UN calepinage, dans la file ``bulk`` (déclarée sur la
    tâche, la table ``CELERY_TASK_ROUTES`` vivant dans un fichier ≥ 2 000 lignes) : jamais devant
    le « Simuler » d'un utilisateur (file ``default``). La POSE TELLE QUELLE est simulée avec SON
    matériel par la porte du moteur unique (``pose_pour_moteur.simuler_pose``, sans matériel
    imposé), sans relancer la conception : son contrôle du couple module / onduleur laissait
    périmées, sans le dire, les simulations qu'il refusait. Une simulation rangée qui a CHANGÉ
    part comme une pose enregistrée (``pose_enregistree`` : le chiffrage des brouillons, par
    son chemin habituel). Même charge que ``simuler_calepinage`` ; un échec est publié nommé."""
    from core.models import BackgroundJob

    from .models import Calepinage
    from .services.layout import _emettre_pose_enregistree, premier_calcul_de_la_conception_en_masse
    from .services.simulation import CLE_SIMULATION

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.recalculer_pose : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}
    calepinage = Calepinage.objects.filter(pk=calepinage_id, company=job.company).first()
    if calepinage is None:
        job.marquer_echec('Calepinage introuvable : la simulation est abandonnée.')
        return {'statut': 'failed', 'motif': 'calepinage introuvable'}
    motif = _livraison_de_trop(job)
    if motif:
        _publier_echec(job, calepinage, '', motif)
        return {'statut': 'failed', 'motif': motif}
    job.marquer_progression(5)
    entete_avant = _entete_de_simulation(calepinage, CLE_SIMULATION)
    champ, motif = _simuler_a_la_porte('recalculer_pose', calepinage)
    if motif:
        _publier_echec(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}
    if _publier_succes(job, calepinage, nature, entete_avant,
                       _entete_de_simulation(calepinage, CLE_SIMULATION)):
        _emettre_pose_enregistree(calepinage, calepinage.layout_hash or '')
    else:
        # Lot 41 — simulation inchangée : aucune relance ne part ; un lead SANS conception rangée
        # reçoit son premier calcul, dans la file de masse.
        premier_calcul_de_la_conception_en_masse(calepinage)
    return {'statut': 'done', 'calepinage': calepinage.pk}


#: ACAL2115 — marge sous la limite douce de la tâche (Lot 63 : ``LIMITE_DOUCE_SIMULATION_S``, qu'elle
#: PORTE ; elle héritait des 120 s globales) pour publier les cases faites AVANT qu'elle ne tombe ; et le silence du
#: suivi (l'écran interroge toutes les 2 s, délai réseau 20 s) au-delà duquel le client
#: est parti : la grille s'arrête, plus aucun calcul ni appel PVGIS.
MARGE_BALAYAGE_S = 15
SUIVI_PERDU_S = 45
#: Lot 63 (ACAL2115) — un balayage arrêté au temps permis se POURSUIT dans une nouvelle livraison
#: (même job, cases faites transmises) tant que chaque tour avance, au plus ``REPRISES_BALAYAGE_MAX`` fois.
REPRISES_BALAYAGE_MAX = 10
DELAI_REPRISE_BALAYAGE_S = 1
#: Lot 63 — durée prévue d'une case (ACAL2115 : ~10 s observées, marge × 1,5) : les cases d'un tour, dites à l'écran.
SECONDES_PAR_CASE_PREVUES = 15
MOTIF_BALAYAGE_SUIVI_PERDU = ("Le balayage a été arrêté : l'écran ne le suivait plus. "
                              'Relancez-le depuis l’onglet Optimiser.')


def _horloge():
    import time
    return time.time()


def cle_suivi(job_id):
    """ACAL2115 — la clé du dernier passage du suivi (``GET moteur/resultat``)."""
    return 'calepinage:job:%s:suivi' % job_id


def noter_suivi(job):
    """ACAL2115 — l'écran suit encore ce job (best-effort : une panne du cache n'arrête rien)."""
    from core import cache as cache_tenant
    try:
        cache_tenant.set(job.company_id, cle_suivi(job.pk), _horloge(), timeout=600)
    except Exception:  # noqa: BLE001 — le suivi ne casse jamais la lecture
        logger.info('calepinage : suivi du job #%s non noté', job.pk)


def _dernier_suivi(job):
    from core import cache as cache_tenant
    try:
        vu = cache_tenant.get(job.company_id, cle_suivi(job.pk))
    except Exception:  # noqa: BLE001 — cache muet = client présumé là
        logger.warning('Suivi du balayage %s illisible : écran présumé présent', job.pk, exc_info=True)
        return None
    return vu if isinstance(vu, (int, float)) else None


def _arret_du_balayage(job):
    """ACAL2115 — ``arret()`` lu avant chaque case : ``temps`` si la case suivante (au pire
    pas déjà vu) finirait après la limite douce QUE PORTE LA TÂCHE moins la marge ; ``suivi`` si
    l'écran a interrogé puis s'est tu plus de ``SUIVI_PERDU_S``. Jamais vu interroger = jamais « parti »."""
    from .services.balayage import ARRET_SUIVI, ARRET_TEMPS

    debut = _horloge()
    echeance = debut + LIMITE_DOUCE_SIMULATION_S - MARGE_BALAYAGE_S
    etat = {'avant': debut, 'pire': 0.0}

    def arret():
        maintenant = _horloge()
        etat['pire'] = max(etat['pire'], maintenant - etat['avant'])
        etat['avant'] = maintenant
        if maintenant + etat['pire'] > echeance:
            return ARRET_TEMPS
        vu = _dernier_suivi(job)
        return ARRET_SUIVI if vu is not None and maintenant - vu > SUIVI_PERDU_S else None
    return arret


def tour_de_balayage():
    """Lot 63 — le tour que l'écran annonce (``balayage_tour`` du détail) : la limite douce que porte
    ``calepinage.balayer`` et les cases qu'elle laisse calculer, des MÊMES constantes que ``arret()``."""
    return {'limite_s': LIMITE_DOUCE_SIMULATION_S,
            'cases': (LIMITE_DOUCE_SIMULATION_S - MARGE_BALAYAGE_S) // SECONDES_PAR_CASE_PREVUES}


@shared_task(name='calepinage.balayer',  # Lot 63 — sa limite propre, celle qu'``arret()`` compte et que dit l'écran
             soft_time_limit=LIMITE_DOUCE_SIMULATION_S, time_limit=LIMITE_DURE_SIMULATION_S)
def balayer_calepinage(job_id=None, company_id=None, calepinage_id=None,
                       corps=None, nature=NATURE_BALAYAGE, reprise=None):
    """ACAL468 — le BALAYAGE d'orientation hors requête (``nature`` =
    ``balayage``, même kind que la simulation, D-CALX 12).

    Prend des DONNÉES (``corps`` = ``{pan, axes}``), jamais une instance : le
    calepinage est relu ICI, borné à la société du job. Le résultat vit dans le
    cache du job (``cle_job``, 24 h) ; mené à son terme, il est aussi RANGÉ au
    calepinage (``ranger_balayage``, R27-8 : relu à la réouverture).
    Un refus est publié comme celui d'une simulation (champ nommé).
    """
    from celery.exceptions import SoftTimeLimitExceeded

    from core import cache as cache_tenant
    from core.models import BackgroundJob

    from .models import Calepinage
    from .services.balayage import (
        ARRET_SUIVI, ARRET_TEMPS, BalayageInvalide, balayer, balayer_objectif, ranger_balayage,
    )
    from .services.chaine_pertes import MeteoIndecise
    from .services.simulation import SimulationRefusee

    job = BackgroundJob.objects.filter(pk=job_id).first()
    if job is None:
        logger.info('calepinage.balayer : job #%s introuvable', job_id)
        return {'statut': 'inconnu'}

    calepinage = (Calepinage.objects
                  .filter(pk=calepinage_id, company=job.company)
                  .first())
    if calepinage is None:
        job.marquer_echec('Calepinage introuvable : le balayage est '
                          'abandonné.')
        return {'statut': 'failed', 'motif': 'calepinage introuvable'}

    reprise = reprise if isinstance(reprise, dict) else {}
    tour = int(reprise.get('tour') or 0)
    # R27-8 — la pose balayée est celle lue au 1er tour : son empreinte suit les tours.
    empreinte = reprise['empreinte'] if 'empreinte' in reprise else (getattr(calepinage, 'layout_hash', '') or '')
    motif_livraison = _livraison_de_trop(job, tour)  # ACAL1622 — même borne que la simulation
    if motif_livraison:
        _publier_echec(job, calepinage, '', motif_livraison)
        return {'statut': 'failed', 'motif': motif_livraison}
    if not tour:
        job.marquer_progression(5)
    try:
        # ACAL835 : un objectif de couverture cherche N sur la série stockée.
        if 'objectif' in (corps or {}):
            resultat = balayer_objectif(calepinage, corps, progression=job.marquer_progression)
        else:  # ACAL2115 — arrêtée au temps permis ou au départ du client, les cases faites rendues
            resultat = balayer(calepinage, corps, progression=job.marquer_progression,
                               arret=_arret_du_balayage(job), interruptions=(SoftTimeLimitExceeded,),
                               deja=reprise)
    except BalayageInvalide as refus:
        _publier_echec(job, calepinage, refus.champ or 'balayage', str(refus))
        return {'statut': 'failed', 'champ': refus.champ}
    except (SimulationRefusee, MeteoIndecise) as refus:  # ACAL1629
        motif = motif_refus_balayage(refus)
        _publier_echec(job, calepinage, refus.champ or 'simulation', motif)
        return {'statut': 'failed', 'champ': refus.champ}
    except Exception as erreur:  # l'issue est publiée, pas avalée
        logger.exception('calepinage.balayer : calepinage #%s en échec',
                         calepinage_id)
        champ, motif = _echec_inattendu(erreur, balayage=True)  # T4-V1-012
        _publier_echec(job, calepinage, champ, motif)
        return {'statut': 'failed', 'champ': champ, 'motif': motif}

    manque = resultat.get('manque')
    if manque:
        logger.info('calepinage.balayer : job #%s arrêté (%s), %s case(s) faite(s), %s manquante(s)',
                    job.pk, manque['raison'], len(resultat['grille']), len(manque['cases']))
        if not resultat['grille']:
            motif = (MOTIF_BALAYAGE_SUIVI_PERDU if manque['raison'] == ARRET_SUIVI
                     else MOTIF_BALAYAGE_TEMPS_DEPASSE)
            _publier_echec(job, calepinage, '', motif)
            return {'statut': 'failed', 'champ': '', 'motif': motif}
        if (manque['raison'] == ARRET_TEMPS and tour < REPRISES_BALAYAGE_MAX
                and len(resultat['grille']) > len(reprise.get('grille') or ())):
            suite = _poursuivre_balayage(job, calepinage, corps, nature, resultat, tour, empreinte)
            if suite:
                return suite
    charge = {'elements': [{'index': 0, 'repere': str(calepinage.pk),
                            'statut': 'done', 'motif': (manque or {}).get('motif', ''),
                            'resultat': resultat}],
              'resultat': resultat}
    cache_tenant.set(job.company_id, cle_job(job.pk, calepinage.pk), charge,
                     timeout=DUREE_CACHE_S)
    if 'objectif' not in (corps or {}):  # R27-8 — relu tel quel à la réouverture de « Optimiser »
        ranger_balayage(calepinage, corps, resultat, empreinte)
    job.marquer_termine(cle_job(job.pk, calepinage.pk))
    return {'statut': 'done', 'calepinage': calepinage.pk}


def _poursuivre_balayage(job, calepinage, corps, nature, resultat, tour, empreinte=''):
    """Lot 63 (ACAL2115) — le temps permis est atteint et ce tour a avancé : les cases faites sont
    publiées (l'écran les lit en suivant le job, resté « en cours ») et le balayage repart dans une
    NOUVELLE livraison du même job, ses cases faites transmises : il va seul jusqu'au bout."""
    from core import cache as cache_tenant

    from .services.balayage import suite_du_balayage

    manque = resultat['manque']
    motif_final = manque['motif']
    suite = dict(suite_du_balayage(resultat), tour=tour + 1, empreinte=empreinte)
    cache_tenant.set(job.company_id, cle_job(job.pk, calepinage.pk),
                     {'elements': [{'index': 0, 'repere': str(calepinage.pk), 'statut': 'running',
                                    'motif': manque['motif'], 'resultat': resultat}],
                      'resultat': resultat}, timeout=DUREE_CACHE_S)
    try:
        balayer_calepinage.apply_async(kwargs={
            'job_id': job.pk, 'company_id': job.company_id, 'calepinage_id': calepinage.pk,
            'corps': corps, 'nature': nature, 'reprise': suite}, countdown=DELAI_REPRISE_BALAYAGE_S)
    except Exception:  # noqa: BLE001 — file injoignable : les cases faites sont publiées comme avant
        logger.exception('calepinage.balayer : poursuite du job #%s impossible', job.pk)
        manque['motif'] = motif_final
        return None
    return {'statut': 'suite', 'calepinage': calepinage.pk, 'tour': tour + 1}


@shared_task(name='calepinage.juger_simulations', soft_time_limit=1500, time_limit=1800)
def juger_simulations_calepinage(company_id=None, portee=None):
    """ACAL2173 (D-ACAL-395) — range le verdict « à jour » ou « périmée » des simulations de ``portee`` (un lead, un
    devis, un calepinage, sinon la société) après une écriture. Sans société (chaque nuit) : toutes les sociétés
    actives, pour les écritures en masse qui n'émettent aucun signal. Une passe coupée par sa durée remet en file le
    reste de son tour, et la nuit les sociétés qu'elle n'a pas commencées. Rend le nombre de verdicts changés."""
    from authentication.selectors import active_companies

    from .services.jugement_simulation import (
        PasseCoupee, juger_apres_ecriture, juger_les_autres, liberer, societes_de_la_nuit,
    )

    portee = dict(portee or {})
    societes = active_companies()
    if company_id is not None:
        liberer(company_id, portee)
        societes = societes.filter(pk=company_id)
    else:
        societes = societes_de_la_nuit(societes)
    commencees, changees = set(), 0
    for company in societes:
        commencees.add(company.pk)
        try:
            changees += juger_apres_ecriture(company, **portee)
        except PasseCoupee as coupee:
            logger.info('calepinage.juger_simulations : société %s, %s', company.pk, coupee)
            changees += len(coupee.changees)
            if company_id is None:  # plus le temps : chaque société non commencée a sa propre passe
                juger_les_autres(active_companies(), sauf=commencees)
            break
    return changees
