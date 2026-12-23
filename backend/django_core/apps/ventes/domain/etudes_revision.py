"""Lot 69 (reviser-rapide) — les études d'une révision, HORS de la requête.

« Réviser » calculait toutes les études de la V+1 avant de répondre (75 s
relevées une fois à l'écran). La V+1 naît désormais avec les blocs résidentiels
de la V1, qui gardent LEUR empreinte, et UN job Celery les vérifie : il ne
recalcule que ce que l'empreinte dit périmé. Ces blocs ne sont pas valides par
construction — ``jour_reference`` (date du devis), le lead ou le calepinage
peuvent avoir changé depuis —, donc jamais ré-estampillés.

Même file que l'écrêtage (``domain/ecretage_onduleur``) : un marqueur de cache
et une tâche ``apps/ventes/tasks``. Le job n'est qu'une AVANCE et le marqueur
qu'un affichage : la vérité est l'EMPREINTE. À chaque rendu client d'un
brouillon (:func:`assurer_etudes_a_jour`) et à l'envoi
(:func:`terminer_avant_envoi`), un bloc dont l'empreinte rangée n'est plus celle
des entrées est recalculé dans la requête, et RETIRÉ si le calcul échoue : les
chiffres de la V1 ne partent jamais sous la référence de la V+1.

Une étude ABSENTE n'a pas d'empreinte à comparer : quand le calcul vient de
passer sans rien pouvoir produire (C&I sans consommation, PVGIS injoignable),
un RENDU ne le relance pas pendant ``DUREE_SANS_ETUDE_S`` (:func:`_deja_tentee`).
Cette mémoire ne déclare jamais frais un bloc rangé, et l'envoi l'ignore.

Aucun statut, aucune ligne, aucun total écrit (règle #4)."""
import copy
import functools
import logging

from apps.ventes.domain.etudes import CLE_ETUDE_HORAIRE_SANS
from core.conflit_etat import ConflitEtat

logger = logging.getLogger('apps.ventes.services')

#: Les blocs que la V+1 reprend de la V1 : ceux dont l'empreinte des entrées
#: décide seule du recalcul (résidentiel). C&I et pompage restent recalculés.
CLES_REPRISES = ('etude_horaire', CLE_ETUDE_HORAIRE_SANS, 'dimensionnement',
                 'profils_comparatifs')

DUREE_MARQUEUR_S = 24 * 3600
ESSAIS = 3
_FORCER, _VERIFIER = 'forcer', 'verifier'
#: Durée pendant laquelle un rendu ne relance pas un calcul qui n'a produit aucune étude.
DUREE_SANS_ETUDE_S = 10 * 60

NOTE_ECHEC = ("Le recalcul de l'étude de cette version n'a pas abouti. "
              "Enregistrez le devis pour le relancer.")
NOTE_RETIREE = ("L'étude de ce devis n'était plus à jour et son recalcul n'a pas abouti : "
                "elle a été retirée du devis. Enregistrez le devis pour la relancer.")
NOTE_INCALCULABLE = ("L'étude de ce devis ne peut plus être calculée avec les informations "
                     "actuelles : elle a été retirée du devis. Vérifiez la consommation du "
                     "client et les panneaux du devis.")
PHRASE_RECALCUL = ('Étude en cours de recalcul : les chiffres affichés sont ceux de la '
                   'version précédente')
MSG_MODIFIE = ("Le devis vient d'être modifié pendant le calcul de son étude. "
               "Réessayez dans un instant.")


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


def _dire_l_echec(devis, note=NOTE_ECHEC):
    from apps.ventes import activity
    try:
        activity.log_devis_note(devis, None, note)
    except Exception:  # noqa: BLE001 — l'échec est déjà journalisé (D-ENF22-BLE001)
        logger.exception('R6-N1 : note du recalcul non posée sur %s', devis.reference)


def _mode(devis):
    return (devis.mode_installation or '').strip().lower()


def etudes_perimees(devis):
    """Les blocs résidentiels RANGÉS dont l'empreinte n'est plus celle des
    entrées d'aujourd'hui (mêmes contrôles que les rafraîchisseurs) ; un bloc
    absent n'affiche aucun chiffre et n'est pas listé. Au doute : périmé.

    Appelée à chaque lecture d'un brouillon : les entrées communes aux blocs et
    la conception du calepinage sont lues UNE fois, puis comparées en mémoire."""
    from apps.ventes.horaire.productible_pose import conception_lue_une_fois
    params = devis.etude_params or {}
    presents = [cle for cle in CLES_REPRISES if params.get(cle)]
    if not presents or _mode(devis) != 'residentiel':
        return []
    controles = _controles(devis, params)

    def _a_jour(cle):
        try:
            return controles[cle]()
        except Exception:  # noqa: BLE001 — au doute, périmé (D-ENF22-BLE001)
            logger.warning('fraîcheur de %s illisible sur %s', cle, devis.reference, exc_info=True)
            return False
    with conception_lue_une_fois():
        return [cle for cle in presents if not _a_jour(cle)]


def _controles(devis, params):
    """``{clé du bloc: contrôle}`` d'une passe : puissances et empreinte des
    entrées calculées au premier contrôle qui les demande, une seule fois."""
    from apps.ventes.domain import etudes
    from apps.ventes.domain.entrees import empreinte_entrees_du_devis
    from apps.ventes.profils_comparatifs import _empreinte_profils

    @functools.cache
    def _puissances():
        return etudes.puissances_etude_horaire(devis)

    @functools.cache
    def _empreinte():
        return empreinte_entrees_du_devis(devis)

    def _horaire(cle, rang):
        return etudes._bloc_horaire_deja_a_jour(
            devis, _puissances()[rang], cle=cle, empreinte=_empreinte())

    def _estampille(cle, empreinte):
        return bool(empreinte) and params[cle].get('_empreinte') == empreinte

    return {
        'etude_horaire': lambda: _horaire('etude_horaire', 0),
        CLE_ETUDE_HORAIRE_SANS: lambda: _horaire(CLE_ETUDE_HORAIRE_SANS, 1),
        'dimensionnement': lambda: _estampille('dimensionnement', _empreinte()),
        'profils_comparatifs': lambda: _estampille(
            'profils_comparatifs', _empreinte_profils(devis, base=_empreinte())),
    }


def phrase_recalcul(devis):
    """La phrase du bandeau quand la V+1 brouillon montre ENCORE un bloc périmé
    de la version précédente ; ``''`` sinon. Lue par empreinte, jamais au cache."""
    from apps.ventes.models import Devis
    if devis.statut != Devis.Statut.BROUILLON or not devis.version_parent_id:
        return ''
    perimees = etudes_perimees(devis)
    if not perimees:
        return ''
    precedente = Devis.objects.filter(
        company_id=devis.company_id, superseded_by_id=devis.pk).order_by('-version').first()
    hier = (precedente.etude_params if precedente else None) or {}
    return PHRASE_RECALCUL if any(devis.etude_params[cle] == hier.get(cle) for cle in perimees) else ''


def _etude_absente(devis):
    """Vrai quand la révision ne porte pas l'étude de son marché. Une étude
    présente a été calculée POUR elle : la copie retire celles de la V1 (C&I,
    pompage) et chaque enregistrement les rafraîchit."""
    params, mode = devis.etude_params or {}, _mode(devis)
    if mode in ('commercial', 'industriel'):
        return not params.get('etude_ci')
    if mode == 'agricole':
        return not (params.get('provenance_pompage') or {}).get('_empreinte')
    return mode == 'residentiel' and not params.get('etude_horaire')


def _cle_sans_etude(devis):
    """Le devis ET la fiche du lead dans la clé : une saisie sur l'un ou
    l'autre relance le calcul au rendu suivant."""
    lead = getattr(devis, 'lead', None)
    return '%s:sans:%s:%s' % (_cle(devis.pk), devis.updated_at.timestamp(),
                              lead.date_modification.timestamp() if lead else '')


def _deja_tentee(devis):
    """Le calcul vient-il de passer sur CE devis sans produire d'étude ?"""
    from django.core.cache import cache
    try:
        return cache.get(_cle_sans_etude(devis)) is not None
    except Exception:  # noqa: BLE001 — cache injoignable : on recalcule (D-ENF22-BLE001)
        logger.warning('études de %s : cache illisible', devis.reference, exc_info=True)
        return False


def _noter_si_sans_etude(devis):
    from django.core.cache import cache
    if not devis.version_parent_id or not _etude_absente(devis):
        return
    try:
        cache.set(_cle_sans_etude(devis), 1, DUREE_SANS_ETUDE_S)
    except Exception:  # noqa: BLE001 — cache injoignable : le rendu suivant recalcule (D-ENF22-BLE001)
        logger.warning('études de %s : cache non écrit', devis.reference, exc_info=True)


def _recalcul_a_faire(devis, *, rendu=False):
    """``None`` quand rien n'est à refaire, sinon le ``force`` du recalcul. Une
    révision née SANS étude (C&I, pompage, V1 sans bloc horaire) attend le job :
    son étude est calculée ici s'il n'est pas passé. ``rendu`` : un calcul qui
    vient d'échouer à en produire une n'est pas relancé (:func:`_deja_tentee`)."""
    from apps.ventes.domain import etudes
    from apps.ventes.domain.entrees import empreinte_entrees_du_devis
    if etudes_perimees(devis):
        return False
    if not devis.version_parent_id or not _etude_absente(devis) or (rendu and _deja_tentee(devis)):
        return None
    mode = _mode(devis)
    if mode == 'agricole':
        return False
    sans_panneau = not any(etudes.puissances_etude_horaire(devis))
    if mode != 'residentiel':
        return None if sans_panneau else True
    if sans_panneau and (devis.etude_params or {}).get('dimensionnement'):
        return None  # seul le tableau des tailles se calcule sans panneau : il est là
    # Sans consommation exploitable, aucune étude n'est possible : rien à refaire.
    return False if empreinte_entrees_du_devis(devis) else None


def _recalculer(devis, forcer):
    """Recalcule en mémoire, sur CETTE instance. Rend ``(en_echec, retirees)`` :
    les blocs périmés que le moteur n'a pas pu refaire (un rafraîchisseur avale
    son erreur et LAISSE l'ancien bloc), et les études retirées parce qu'elles
    ne sont plus calculables."""
    from apps.ventes.domain import etudes
    from apps.ventes.domain.etude_schema import calcul_en_memoire
    avant, perimees = copy.deepcopy(devis.etude_params or {}), etudes_perimees(devis)
    with calcul_en_memoire(devis):
        rendu = etudes.rafraichir_etudes_du_devis(devis, force=forcer, en_memoire=True)
    apres = devis.etude_params or {}
    en_echec = [cle for cle in perimees if cle in apres and apres[cle] == avant[cle]
                and rendu.get('etude_horaire' if cle == CLE_ETUDE_HORAIRE_SANS else cle) is None]
    retirees = [cle for cle in ('etude_horaire', 'dimensionnement')
                if avant.get(cle) and not apres.get(cle)]
    return en_echec, retirees


def _recalculer_ou_retirer(devis, forcer):
    """Comme :func:`_recalculer`, mais un bloc périmé non refait est RETIRÉ de
    l'instance. Rend la note d'historique à poser, ou ``None``."""
    from apps.ventes.domain import etude_schema
    avant = copy.deepcopy(devis.etude_params or {})
    try:
        en_echec, retirees = _recalculer(devis, forcer)
    except Exception:  # noqa: BLE001 — l'étude périmée est retirée, jamais servie (D-ENF22-BLE001)
        logger.exception('études de %s non recalculées avant le document client', devis.reference)
        etude_schema.rendre_en_memoire(devis, avant)
        en_echec, retirees = etudes_perimees(devis), []
    if en_echec:
        logger.error('études périmées retirées de %s : %s', devis.reference, ', '.join(en_echec))
        for cle in en_echec:
            etude_schema.appliquer(
                devis, proprietaire=etude_schema.SCHEMA[cle]['proprietaire'], **{cle: None})
        return NOTE_RETIREE
    return NOTE_INCALCULABLE if retirees else None


def terminer_avant_envoi(devis):
    """Le devis part chez le client, encore brouillon : une étude dont
    l'empreinte ne concorde plus est refaite ICI, ou retirée. Ni le marqueur ni
    le job ne sont consultés."""
    from apps.ventes.domain.etude_schema import ranger_bloc
    from apps.ventes.domain.etudes import suivre_la_composition
    from apps.ventes.models import Devis
    if devis.statut != Devis.Statut.BROUILLON:
        return
    forcer = _recalcul_a_faire(devis)
    if forcer is None:
        return
    note = _recalculer_ou_retirer(devis, forcer)
    ranger_bloc(devis, devis.etude_params)
    suivre_la_composition(devis)
    if note:
        _dire_l_echec(devis, note)


def assurer_etudes_a_jour(devis):
    """À appeler AVANT tout rendu client d'un brouillon (PDF partagé,
    ``/proposal``, PDF généré, aperçu de la page publique) : le document relit
    le devis en base, l'étude y est donc rangée à jour, ou retirée. Rien sur un
    devis engagé. Lève ``ConflitEtat`` (409) si le devis bouge à chaque essai."""
    from apps.ventes.models import Devis
    if devis is None or devis.statut != Devis.Statut.BROUILLON or not devis.is_active:
        return
    forcer = _recalcul_a_faire(devis, rendu=True)
    if forcer is None:
        return
    for _essai in range(ESSAIS):
        if _calculer_puis_ranger(devis.pk, devis.company_id, forcer, document=True) != 'change':
            devis.refresh_from_db(fields=[
                'etude_params', 'regles_calcul', 'electrical_design', 'electrical_design_hash'])
            return
    raise ConflitEtat(MSG_MODIFIE, code='etude_en_recalcul')


def _brouillon(devis_id, company_id, *, verrou=False):
    """Le brouillon ACTIF, borné société, ou ``None``."""
    from apps.ventes.models import Devis
    qs = Devis.objects.filter(pk=devis_id, company_id=company_id, is_active=True,
                              statut=Devis.Statut.BROUILLON)
    return (qs.select_for_update(of=('self',)) if verrou else qs).first()


def _calculer_puis_ranger(devis_id, company_id, forcer, *, document=False):
    """Calcule SANS verrou ni écriture, puis range sous verrou si le devis n'a
    pas bougé (jeton d'édition et étude). Rend ``'range'``, ``'sans_objet'``
    (envoyé, remplacé, supprimé) ou ``'change'``. Le jeton d'édition n'avance
    pas : l'écran ouvert sur la V+1 enregistre sans refus. Moteur en échec :
    le job lève (le bloc reste, l'écran le dit périmé) ; ``document`` le retire."""
    from django.db import transaction

    from apps.ventes.domain import etudes
    from apps.ventes.domain.etude_schema import ranger_bloc

    devis = _brouillon(devis_id, company_id)
    if devis is None:
        return 'sans_objet'
    jeton, avant = devis.updated_at, copy.deepcopy(devis.etude_params)
    if document:
        note = _recalculer_ou_retirer(devis, forcer)
    else:
        en_echec, retirees = _recalculer(devis, forcer)
        if en_echec:
            raise RuntimeError('études non recalculées : %s' % ', '.join(en_echec))
        note = NOTE_INCALCULABLE if retirees else None
    with transaction.atomic():
        verrou = _brouillon(devis_id, company_id, verrou=True)
        if verrou is None:
            return 'sans_objet'
        if verrou.updated_at != jeton or verrou.etude_params != avant:
            return 'change'
        if devis.etude_params != avant:
            ranger_bloc(verrou, devis.etude_params)
    if note:
        _dire_l_echec(devis, note)
    # La conception électrique lit les LIGNES : sous son propre verrou, sur le
    # devis relu, elle ne peut pas décrire une composition d'avant.
    with transaction.atomic():
        verrou = _brouillon(devis_id, company_id, verrou=True)
        if verrou is not None:
            etudes.suivre_la_composition(verrou)
            _noter_si_sans_etude(verrou)
    return 'range'


def executer(devis_id, company_id, forcer):
    """Corps du job. Un échec ne défait pas la révision : il est journalisé et
    dit dans l'historique ; un rendu client ou un envoi refera le calcul."""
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
