"""ACAL2174 — la PRÉPARATION du rapport d'étude et son état servi.

Le rapport met 90 à 120 s à se mettre en page : ``GET rapport-etude.pdf/`` ne
le fait plus attendre. Il répond aussitôt par un état (en cours, prêt, échec),
la mise en page part en tâche de fond (``tasks.preparer_rapport_etude``, même
patron que la simulation : ``core.jobs.submit`` + issue en cache) et l'écran
repose la même question jusqu'à l'issue.

L'état vit dans le cache PAR SOCIÉTÉ (``core.cache``), jamais dans un corps de
requête ; sa clé porte le calepinage, la langue et l'empreinte des entrées :
une donnée changée ouvre une préparation neuve. Une issue (prêt ou échec) se
lit UNE fois : le geste suivant prépare à neuf, comme avant.

P102-18 — le document as-built (CALX318), lui aussi long à mettre en page,
suit la MÊME préparation (``document='document_asbuilt'``).
"""
from __future__ import annotations

import logging
import time

from django.core.cache import cache

from core import cache as cache_tenant

logger = logging.getLogger(__name__)

EN_COURS = 'en_cours'
PRET = 'pret'
ECHEC = 'echec'

#: Type logique du job de fond : distinct de celui des simulations, qu'un
#: rapport en préparation ne doit pas faire passer pour « en cours ».
KIND_RAPPORT = 'calepinage_rapport'

#: Limites de la tâche (la limite générale de 120 s est trop courte ici).
LIMITE_DOUCE_S = 300
LIMITE_DURE_S = 330
#: Au-delà, file d'attente comprise, une préparation sans issue est un échec.
PERIME_S = 900
#: Durée de vie en cache d'une préparation puis de son issue non lue.
CONSERVATION_S = 3600
CONSERVATION_ISSUE_S = 600

MOTIF_ECHEC = ("La préparation du rapport d'étude n'a pas abouti. Relancez-la ; "
               "si cela se répète, signalez-le en donnant l'heure.")
#: P102-18 — les documents préparés en tâche de fond et leur motif d'échec.
RAPPORT = 'rapport_etude'
ASBUILT = 'document_asbuilt'
MOTIFS = {
    RAPPORT: MOTIF_ECHEC,
    ASBUILT: ("La préparation du plan de recollement (as-built) n'a pas abouti. "
              "Relancez-la ; si cela se répète, signalez-le en donnant "
              "l'heure."),
}


def octets_du_rapport(calepinage, langue=None):
    """Le PDF rendu maintenant, avec les sections réglées par la société."""
    from ...selectors import parametres_de_societe
    from ..rapport import rendre_rapport
    from ..rapport.sections_societe import sections_retenues

    sections = sections_retenues(parametres_de_societe(calepinage.company))
    return rendre_rapport(calepinage, company=calepinage.company,
                          langue=langue, sections=sections)


def octets_du_document(calepinage, document=RAPPORT, langue=None):
    """Les octets de ``document``, rendus maintenant."""
    if document == ASBUILT:
        from .document_asbuilt import rendre_document_asbuilt

        return rendre_document_asbuilt(calepinage, company=calepinage.company)
    return octets_du_rapport(calepinage, langue)


def _cle(calepinage, langue_demandee, document=RAPPORT):
    from .versions_document import empreinte_courante

    try:
        empreinte = empreinte_courante(
            calepinage, document, langue_demandee)
    except Exception:  # entrées illisibles : la tâche dira le refus
        logger.warning('rapport : empreinte illisible (calepinage %s)',
                       calepinage.pk, exc_info=True)
        empreinte = ''
    return 'calepinage:%s:%s:%s:%s' % (
        'rapport' if document == RAPPORT else document,
        calepinage.pk, langue_demandee, empreinte)


def publier(company_id, cle, etat, **donnees):
    """Range l'issue d'une préparation (``pret`` ou ``echec``)."""
    cache_tenant.set(company_id, cle, dict(donnees, etat=etat),
                     timeout=CONSERVATION_ISSUE_S)


def etat_de_la_preparation(calepinage, *, user, langue, langue_demandee,
                           document=RAPPORT):
    """L'état servi ; lance la préparation quand aucune n'est en cours.

    Rend ``{'etat': 'en_cours'}``, ``{'etat': 'pret', 'octets'}``,
    ``{'etat': 'echec', 'champ', 'motif'}`` — ou ``None`` quand le cache ne
    répond pas (aucun état possible : l'appelant rend alors sur place).
    """
    company_id = calepinage.company_id
    cle = _cle(calepinage, langue_demandee, document)
    etat = cache_tenant.get(company_id, cle)
    if etat is None:
        return _lancer(calepinage, user=user, langue=langue, cle=cle,
                       document=document)
    if etat['etat'] == EN_COURS:
        if time.time() - etat['depuis'] <= PERIME_S:
            return {'etat': EN_COURS}
        etat = {'etat': ECHEC, 'champ': 'resultat', 'motif': MOTIFS[document]}
    cache_tenant.invalidate(company_id, cle)  # une issue se lit une fois
    return etat


def _lancer(calepinage, *, user, langue, cle, document):
    from core.jobs import submit

    from ...tasks import preparer_rapport_etude

    company_id = calepinage.company_id
    # ``add`` : deux demandes simultanées ne lancent qu'UNE préparation.
    pose = cache.add(cache_tenant.tenant_key(company_id, cle),
                     {'etat': EN_COURS, 'depuis': time.time()}, CONSERVATION_S)
    if not pose:
        if cache_tenant.get(company_id, cle) is None:
            return None
        return {'etat': EN_COURS}
    try:
        submit(KIND_RAPPORT, preparer_rapport_etude,
               company=calepinage.company, user=user,
               calepinage_id=calepinage.pk, langue=langue, cle=cle,
               document=document)
    except Exception:  # file injoignable : dit, jamais « en cours » à vie
        logger.exception('rapport : envoi impossible (calepinage %s)',
                         calepinage.pk)
        cache_tenant.invalidate(company_id, cle)
        return {'etat': ECHEC, 'champ': 'resultat', 'motif': MOTIFS[document]}
    return {'etat': EN_COURS}
