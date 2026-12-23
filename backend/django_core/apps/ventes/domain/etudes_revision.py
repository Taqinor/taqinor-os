"""Lot 69 (reviser-rapide) — les études d'une révision, HORS de la requête.

« Réviser » calculait toutes les études de la V+1 avant de répondre (75 s
relevées une fois à l'écran). La V+1 naît désormais avec les blocs résidentiels
de la V1, qui gardent LEUR empreinte, et UN job Celery les vérifie : il ne
recalcule que ce que l'empreinte dit périmé. Ces blocs ne sont pas valides par
construction — ``jour_reference`` (date du devis), le lead ou le calepinage
peuvent avoir changé depuis —, donc jamais ré-estampillés.

Même file que l'écrêtage (``domain/ecretage_onduleur``) : un marqueur de cache
et une tâche ``apps/ventes/tasks``. Le marqueur vaut « recalcul en cours » ; il
n'est effacé que par un calcul abouti, si bien qu'un ENVOI de la V+1 qui le
trouve encore là termine l'étude avant de la figer.

Aucun statut, aucune ligne, aucun total écrit (règle #4)."""
import copy
import logging

from apps.ventes.domain.etudes import CLE_ETUDE_HORAIRE_SANS

logger = logging.getLogger('apps.ventes.services')

#: Les blocs que la V+1 reprend de la V1 : ceux dont l'empreinte des entrées
#: décide seule du recalcul (résidentiel). C&I et pompage restent recalculés.
CLES_REPRISES = ('etude_horaire', CLE_ETUDE_HORAIRE_SANS, 'dimensionnement',
                 'profils_comparatifs')

DUREE_MARQUEUR_S = 24 * 3600
ESSAIS = 3
_FORCER, _VERIFIER = 'forcer', 'verifier'

NOTE_ECHEC = ("Le recalcul de l'étude de cette version n'a pas abouti. "
              "Enregistrez le devis pour le relancer.")


def _cle(devis_id):
    return 'ventes:etudes_revision:%s' % devis_id


def _marqueur(devis_id):
    from django.core.cache import cache
    try:
        return cache.get(_cle(devis_id))
    except Exception:  # noqa: BLE001 — cache injoignable : pas de marqueur (D-ENF22-BLE001)
        logger.warning('études de la révision %s : cache illisible', devis_id, exc_info=True)
        return None


def recalcul_en_cours(devis_id):
    """Vrai tant que les études de cette révision n'ont pas été vérifiées."""
    return _marqueur(devis_id) is not None


def reprendre_etudes(ancien, nouveau):
    """Pose sur la V+1 les blocs résidentiels de la V1, empreintes comprises
    (copie profonde). Rend vrai quand l'étude horaire est reprise."""
    from apps.ventes.domain.etude_schema import ranger_bloc
    if (nouveau.mode_installation or '').strip().lower() != 'residentiel':
        return False
    source = ancien.etude_params or {}
    repris = {cle: copy.deepcopy(source[cle]) for cle in CLES_REPRISES if source.get(cle)}
    if 'etude_horaire' not in repris:
        return False
    ranger_bloc(nouveau, {**(nouveau.etude_params or {}), **repris})
    return True


def mettre_en_file(devis, *, forcer):
    """Met LE job des études de la V+1 en file. Appelé APRÈS le commit et la
    re-liaison du calepinage. Ne lève jamais : la révision est actée, un échec
    est journalisé et dit dans l'historique du devis."""
    from django.core.cache import cache
    try:
        cache.set(_cle(devis.pk), _FORCER if forcer else _VERIFIER, DUREE_MARQUEUR_S)
        from apps.ventes.tasks import task_calculer_etudes_revision
        task_calculer_etudes_revision.apply_async(
            kwargs={'devis_id': devis.pk, 'company_id': devis.company_id, 'forcer': forcer},
            retry=False)
    except Exception:  # noqa: BLE001 — la révision est actée, l'échec est dit (D-ENF22-BLE001)
        logger.exception('R6-N1 : études de la révision %s non mises en file', devis.reference)
        _dire_l_echec(devis)


def _dire_l_echec(devis):
    from apps.ventes import activity
    try:
        activity.log_devis_note(devis, None, NOTE_ECHEC)
    except Exception:  # noqa: BLE001 — l'échec est déjà journalisé (D-ENF22-BLE001)
        logger.exception('R6-N1 : note du recalcul non posée sur %s', devis.reference)


def terminer_avant_envoi(devis):
    """La V+1 part chez le client avant la fin du job : ses études sont
    terminées ICI, encore brouillon, sinon le document figerait celles de la
    V1. Sans marqueur : rien. Le job, lui, ne touche plus un devis envoyé."""
    marqueur = _marqueur(devis.pk)
    if marqueur is None:
        return
    from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
    rafraichir_etudes_du_devis(devis, force=marqueur == _FORCER)


def _brouillon(devis_id, company_id, *, verrou=False):
    """Le brouillon ACTIF, borné société, ou ``None``."""
    from apps.ventes.models import Devis
    qs = Devis.objects.filter(pk=devis_id, company_id=company_id, is_active=True,
                              statut=Devis.Statut.BROUILLON)
    return (qs.select_for_update(of=('self',)) if verrou else qs).first()


def _calculer_puis_ranger(devis_id, company_id, forcer):
    """Calcule SANS verrou ni écriture, puis range sous verrou si le devis n'a
    pas bougé (jeton d'édition et étude). Rend ``'range'``, ``'sans_objet'``
    (envoyé, remplacé, supprimé) ou ``'change'``. Le jeton d'édition n'avance
    pas : l'écran ouvert sur la V+1 enregistre sans refus."""
    from django.db import transaction

    from apps.ventes.domain import etudes
    from apps.ventes.domain.etude_schema import calcul_en_memoire, ranger_bloc

    devis = _brouillon(devis_id, company_id)
    if devis is None:
        return 'sans_objet'
    jeton, avant = devis.updated_at, copy.deepcopy(devis.etude_params)
    with calcul_en_memoire(devis):
        rendu = etudes.rafraichir_etudes_du_devis(devis, force=forcer, en_memoire=True)
    # Un rafraîchisseur avale son erreur et rend ``None`` en LAISSANT l'ancien
    # bloc ; une étude devenue incalculable, elle, est retirée.
    en_echec = [cle for cle in ('etude_horaire', 'dimensionnement', 'profils_comparatifs')
                if rendu.get(cle) is None and cle in (devis.etude_params or {})]
    if en_echec:
        raise RuntimeError('études non recalculées : %s' % ', '.join(en_echec))
    with transaction.atomic():
        verrou = _brouillon(devis_id, company_id, verrou=True)
        if verrou is None:
            return 'sans_objet'
        if verrou.updated_at != jeton or verrou.etude_params != avant:
            return 'change'
        if devis.etude_params != avant:
            ranger_bloc(verrou, devis.etude_params)
    # La conception électrique lit les LIGNES : sous son propre verrou, sur le
    # devis relu, elle ne peut pas décrire une composition d'avant.
    with transaction.atomic():
        verrou = _brouillon(devis_id, company_id, verrou=True)
        if verrou is not None:
            etudes.suivre_la_composition(verrou)
    return 'range'


def executer(devis_id, company_id, forcer):
    """Corps du job. Un échec ne défait pas la révision : il est journalisé et
    dit dans l'historique ; le marqueur reste, un envoi refera le calcul."""
    from django.core.cache import cache
    try:
        for _essai in range(ESSAIS):
            issue = _calculer_puis_ranger(devis_id, company_id, forcer)
            if issue != 'change':
                cache.delete(_cle(devis_id))
                return issue
        # Modifié pendant chaque essai : le vendeur enregistre, et chaque
        # enregistrement rafraîchit déjà les études. Le marqueur reste.
        logger.info('études de la révision %s : devis modifié pendant le calcul', devis_id)
        return 'change'
    except Exception:  # noqa: BLE001 — la révision est actée, l'échec est dit (D-ENF22-BLE001)
        logger.exception('R6-N1 : études de la révision %s non calculées', devis_id)
        devis = _brouillon(devis_id, company_id)
        if devis is not None:
            _dire_l_echec(devis)
        return 'echec'
