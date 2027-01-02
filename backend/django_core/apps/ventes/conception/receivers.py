"""ADEV139 — ventes RELANCE la conception quand une entrée change (D-ACAL-97).

Abonnés de ``core.events`` (câblés par ``VentesConfig.ready``) :

* ``lead_entrees_modifiees`` (crm, ALEA68) — une colonne d'entrée du lead a
  changé ;
* ``pose_enregistree`` (calepinage, ACAL2011) — une pose d'empreinte nouvelle
  est enregistrée.

Aucun calcul dans la requête : l'abonné met UNE tâche ``ventes.
relancer_conception`` en file (``tasks.task_relancer_conception``) et rend la
main ; la tâche appelle l'écrivain unique ``conception/service.py::relancer``
(empreinte égale ⇒ rien n'est écrit).

DÉDUPLICATION par ``(porteur, empreinte)`` — patron de
``calepinage/services/simulation_auto.py`` (marqueur de cache posé au
lancement) :

* une tâche EN FILE (pas encore partie) pour le porteur ⇒ aucune seconde : elle
  relit le lead à son départ, donc calcule le dernier état ; les champs changés
  s'ajoutent à son déclencheur (premier « avant », dernier « après ») — dix
  modifications rapprochées, un calcul ;
* une tâche EN COURS pour la même empreinte d'événement ⇒ rien ; pour une autre,
  une tâche suivante est mise en file (elle verra la nouvelle valeur) ;
* un import de dix leads ⇒ dix porteurs, dix tâches : une par lead.

``core.jobs.submit`` n'est PAS utilisé : son ``BackgroundJob`` exige un
utilisateur, et un événement de fiche n'en porte aucun (la tâche du moteur
écrit avec ``calcule_par = None``) — la file est la file Celery existante, la
même que celle de ``submit``. Un échec (courtier, calcul) n'empêche jamais
l'enregistrement de la fiche : journalisé, jamais levé ; le filet d'empreinte
de la lecture (ADEV140) rattrape un événement perdu.
"""
import hashlib
import json
import logging
import uuid
from contextlib import contextmanager
from contextvars import ContextVar

from core.events import lead_entrees_modifiees, pose_enregistree

logger = logging.getLogger(__name__)

#: Durée de vie du marqueur (s) : au-delà, un marqueur orphelin (tâche
#: perdue) n'empêche plus une nouvelle relance.
DUREE_MARQUEUR_S = 600
#: Délai avant départ (s) : les enregistrements rapprochés s'y regroupent.
DELAI_REGROUPEMENT_S = 5
EN_FILE, EN_COURS = 'en_file', 'en_cours'
#: Origines nées d'un geste sur la fiche ou la pose (dites au chatter).
ORIGINES_GESTE = ('lead_entrees_modifiees', 'pose_enregistree')
#: D-ACAL-324 — clé de l'état du contexte de pose : cette relance suit elle-même le bilan simulé.
CLE_SUIVI_DU_BILAN = 'suit_le_bilan'
#: Lot 69 — le juge d'une lecture en LECTURE SEULE (:func:`lecture_sans_relance`), ``None`` hors d'elle.
_LECTURE_SANS_RELANCE = ContextVar('ventes_conception_lecture_sans_relance', default=None)


@contextmanager
def lecture_sans_relance(quand=None):
    """Lot 69 — le bloc d'une lecture faite sans droit d'écrire (lecteur, dossier archivé ou figé) : la
    conception est lue entière (« périmée » comprise) mais :func:`mettre_en_file` ne lance rien.
    ``quand(lead_id=…, calepinage_id=…)`` : le juge, appelé SEULEMENT quand une relance de ce porteur
    allait partir (aucun coût sinon), vrai = rien ne part ; absent, rien ne part du bloc."""
    jeton = _LECTURE_SANS_RELANCE.set(quand or (lambda **_porteur: True))
    try:
        yield
    finally:
        _LECTURE_SANS_RELANCE.reset(jeton)


def relance_permise(*, lead_id=None, calepinage_id=None):
    """Faux dans une :func:`lecture_sans_relance` dont le juge retient ce porteur."""
    juge = _LECTURE_SANS_RELANCE.get()
    return juge is None or not juge(lead_id=lead_id, calepinage_id=calepinage_id)


def cle_marqueur(lead_id=None, calepinage_id=None):
    """La clé du porteur : le lead, sinon le calepinage sans lead."""
    if lead_id:
        return 'ventes:conception:relance:lead:%s' % lead_id
    return 'ventes:conception:relance:calepinage:%s' % calepinage_id


def _cle(company_id, nom):
    from core.cache import tenant_key
    return tenant_key(company_id, nom)


def _empreinte_evenement(champs, empreinte_pose):
    canonique = json.dumps({'champs': [(c.get('champ'), c.get('apres')) for c in champs or []],
                            'pose': empreinte_pose}, sort_keys=True, default=str)
    return hashlib.sha256(canonique.encode('utf-8')).hexdigest()


def _fusionner(anciens, nouveaux):
    """Premier « avant », dernier « après » par champ, dans l'ordre d'arrivée."""
    par_champ = {c['champ']: dict(c) for c in anciens or []}
    for champ in nouveaux or []:
        if champ['champ'] in par_champ:
            par_champ[champ['champ']]['apres'] = champ.get('apres')
        else:
            par_champ[champ['champ']] = dict(champ)
    return list(par_champ.values())


def mettre_en_file(company_id, *, lead_id=None, calepinage_id=None, origine, champs=None,
                   empreinte_pose=None, file=None, passe_outre=False):
    """UNE tâche de relance par ``(porteur, empreinte)`` ; rend ``'lancee'``,
    ``'deja_en_file'`` ou ``'echec'``. Ne lève jamais. ``file`` (lot 41) : la file Celery d'un
    travail de masse (``'bulk'``), jamais devant le geste d'un commercial ; absente, celle de la tâche.
    Dans une :func:`lecture_sans_relance`, ni tâche ni marqueur : ``'deja_en_file'`` quand une relance
    vit déjà (le lecteur la voit), sinon ``'lecture_seule'``. ``passe_outre`` : la pose vient d'être écrite par
    le passe-outre du directeur sur un dossier figé ; le marqueur le garde pour SA tâche."""
    from django.core.cache import cache

    if not relance_permise(lead_id=lead_id, calepinage_id=calepinage_id):
        return 'deja_en_file' if relance_en_file(
            company_id, lead_id=lead_id, calepinage_id=calepinage_id) else 'lecture_seule'
    if not company_id or not (lead_id or calepinage_id):
        return 'echec'
    try:
        cle = _cle(company_id, cle_marqueur(lead_id, calepinage_id))
        empreinte = _empreinte_evenement(champs, empreinte_pose)
        jeton = uuid.uuid4().hex
        marqueur = {'etat': EN_FILE, 'jeton': jeton, 'empreinte': empreinte, 'origine': origine,
                    'champs': list(champs or []), 'empreinte_pose': empreinte_pose,
                    'calepinage_id': calepinage_id, 'passe_outre': calepinage_id if passe_outre else None}
        if not cache.add(cle, marqueur, DUREE_MARQUEUR_S):
            present = cache.get(cle) or {}
            if present.get('etat') == EN_FILE:
                # Relecture E3 M3 — un geste (fiche, pose) regroupé dans une
                # relance muette (filet…) la rend parlante au chatter.
                origine_fusionnee = origine if origine in ORIGINES_GESTE else present.get('origine')
                present.update(champs=_fusionner(present.get('champs'), champs), empreinte=empreinte,
                               origine=origine_fusionnee,
                               empreinte_pose=(empreinte_pose if empreinte_pose is not None
                                               else present.get('empreinte_pose')),
                               # Relecture E3 m-b — la pose regroupée garde son calepinage.
                               calepinage_id=calepinage_id or present.get('calepinage_id'),
                               passe_outre=marqueur['passe_outre'] or present.get('passe_outre'))
                cache.set(cle, present, DUREE_MARQUEUR_S)
                return 'deja_en_file'
            if present.get('etat') == EN_COURS and present.get('empreinte') == empreinte:
                return 'deja_en_file'
            cache.set(cle, marqueur, DUREE_MARQUEUR_S)
        from apps.ventes.tasks import task_relancer_conception
        try:
            # Relecture E3 (d) — des IDENTIFIANTS et le jeton seulement : les
            # valeurs avant / après (GPS, factures) restent dans le marqueur,
            # que l'effacement retire (``oublier_relance``), jamais au courtier.
            task_relancer_conception.apply_async(kwargs={
                'company_id': company_id, 'lead_id': lead_id, 'calepinage_id': calepinage_id,
                'jeton': jeton}, countdown=DELAI_REGROUPEMENT_S, retry=False,
                **({'queue': file} if file else {}))
        except Exception:
            cache.delete(cle)  # une prochaine modification retentera
            raise
        return 'lancee'
    except Exception:  # noqa: BLE001 — la fiche est enregistrée, le filet rattrape (D-ENF22-BLE001)
        logger.warning('ADEV139 : relance de la conception non mise en file (lead #%s, calepinage #%s)',
                       lead_id, calepinage_id, exc_info=True)
        return 'echec'


def relance_en_file(company_id, *, lead_id=None, calepinage_id=None):
    """Une relance est-elle en file ou en cours pour ce porteur ? (lecture)."""
    from django.core.cache import cache
    try:
        return bool(cache.get(_cle(company_id, cle_marqueur(lead_id, calepinage_id))))
    except Exception:  # noqa: BLE001 — cache indisponible : rien en file (D-ENF22-BLE001)
        logger.warning('ADEV139 : marqueur de relance illisible (lead #%s, calepinage #%s)',
                       lead_id, calepinage_id, exc_info=True)
        return False


def jeton_de_la_relance(company_id, *, lead_id=None, calepinage_id=None):
    """ACAL1501 (O-7) — le ``jeton`` de LA relance en file ou en cours pour ce porteur, ``None``
    sinon (lecture, ne lève jamais). Le marqueur part à la fin de la tâche, réussie OU en échec
    (``executer_relance`` → ``_liberer``), et expire seul ``DUREE_MARQUEUR_S`` après sa dernière
    écriture (tâche perdue) : un jeton lu ici n'est jamais celui d'une tâche finie."""
    from django.core.cache import cache

    if not company_id or not (lead_id or calepinage_id):
        return None
    try:
        marqueur = cache.get(_cle(company_id, cle_marqueur(lead_id, calepinage_id)))
    except Exception:  # noqa: BLE001 — cache indisponible : rien en file (D-ENF22-BLE001)
        logger.warning('ACAL1501 : marqueur de relance illisible (lead #%s, calepinage #%s)',
                       lead_id, calepinage_id, exc_info=True)
        return None
    if isinstance(marqueur, dict) and marqueur.get('etat') in (EN_FILE, EN_COURS):
        return marqueur.get('jeton') or None
    return None


def oublier_relance(company_id, *, lead_id=None, calepinage_id=None):
    """Relecture E3 B1 — le marqueur du porteur retiré (lead effacé) : une
    tâche déjà en file ne le retrouve plus, ses champs regroupés (valeurs
    effacées) partent avec lui. Ne lève jamais."""
    from django.core.cache import cache
    try:
        cache.delete(_cle(company_id, cle_marqueur(lead_id, calepinage_id)))
    except Exception:  # noqa: BLE001 — cache indisponible : le marqueur expire seul (D-ENF22-BLE001)
        logger.warning('ADEV139 : marqueur du lead #%s non retiré', lead_id, exc_info=True)


def _prendre(cle, jeton):
    """La tâche part : son marqueur passe « en cours » ; rend les champs et la
    pose regroupés (``None`` si le marqueur a disparu ou est celui d'une autre)."""
    from django.core.cache import cache

    marqueur = cache.get(cle)
    if not isinstance(marqueur, dict) or marqueur.get('jeton') != jeton:
        return None
    marqueur['etat'] = EN_COURS
    cache.set(cle, marqueur, DUREE_MARQUEUR_S)
    return marqueur


def _liberer(cle, jeton):
    """Fin de la tâche : son marqueur part, sauf si une suivante l'a remplacé
    (autre jeton). Relecture E3 m-a : QUEL QUE SOIT son état — une fusion lue
    avant ``_prendre`` et écrite après le remet « en file » sous ce jeton ;
    gardé, il resterait orphelin (aucune tâche ne le prendrait plus)."""
    from django.core.cache import cache

    marqueur = cache.get(cle)
    if isinstance(marqueur, dict) and marqueur.get('jeton') == jeton:
        cache.delete(cle)


def _pose_servie(company, lead_id, calepinage_id, empreinte_pose, lead=None):
    """``(toit, calepinage_id)`` : la pose de l'événement ; sans pose dans l'événement (fiche,
    filet), celle que le calepinage ouvert du lead a ENREGISTRÉE (lot 55 : la pose de la version
    courante pouvait avoir une pose de retard, le filet la recalculait à l'identique), sinon celle
    que la version courante a utilisée (une fiche modifiée ne fait pas oublier le toit)."""
    from types import SimpleNamespace

    from apps.ventes.models import ConceptionLead

    if empreinte_pose is None and lead is not None:
        from apps.ventes.conception.porte_calepinage import calepinage_du_lead
        ouvert, toit = calepinage_du_lead(company, lead)
        if toit is not None:
            return toit, ouvert
    if empreinte_pose is None:
        filtre = {'lead_id': lead_id} if lead_id else {'lead__isnull': True, 'calepinage_id': calepinage_id}
        courante = ConceptionLead.objects.filter(company=company, courante=True, **filtre).first()
        empreinte_pose = courante.empreinte_pose if courante is not None else ''
        calepinage_id = calepinage_id or (courante.calepinage_id if courante is not None else None)
    toit = SimpleNamespace(empreinte=empreinte_pose, plafond_panneaux=None) if empreinte_pose else None
    return toit, calepinage_id


def _bilan_a_suivre(conception, company, calepinage_id):
    """D-ACAL-324, L93F-22 — l'étude de cette conception résidentielle, sans ou avec batterie, a-t-elle
    lu un autre bilan que celui de la simulation à jour du calepinage ? Lecture seule."""
    from apps.ventes.horaire import batterie_servie, bilan_sans_batterie
    from apps.ventes.selectors_calepinage import bilan_de_la_pose

    blocs = getattr(conception, 'blocs', None)
    bloc = blocs.get('etude_horaire') if isinstance(blocs, dict) else None
    if not calepinage_id or getattr(conception, 'marche', None) != 'residentiel' or not isinstance(bloc, dict) \
            or not isinstance(bloc.get('annuel'), dict):
        return False
    batterie, blocs_sans = bool(bloc.get('batterie_kwh_utile')), blocs.get('etude_horaire_sans')
    # D-ACAL-416 — à deux options, la colonne « sans » suit aussi la simulation : son bloc, ou le bloc principal.
    lectures = [(batterie_servie, True, bloc), (bilan_sans_batterie, False, blocs_sans if isinstance(
        blocs_sans, dict) else bloc)] if batterie else [(bilan_sans_batterie, False, bloc)]
    for lecteur, avec_batterie, lu in lectures:
        servi = bilan_de_la_pose(calepinage_id, company, batterie=avec_batterie)
        if servi is not None and not servi.get('perime') and not lecteur.trace_a_jour(lu, servi):
            return True
    return False


def _suivre_le_bilan_de_la_pose(relance, lead, company, toit, calepinage_id):
    """D-ACAL-324 — la pose a été simulée APRÈS la conception (bouton « Simuler », consommation du
    jour) : l'empreinte des entrées n'a pas bougé, mais le bilan qui fait foi, si. UNE version
    forcée le relit ; jamais deux (la trace du bloc porte l'empreinte du bilan lu)."""
    from apps.ventes.conception.porte_calepinage import calepinage_du_lead
    from apps.ventes.conception.service import relancer

    if lead is None or not _bilan_a_suivre(relance.conception, company,
                                           calepinage_du_lead(company, lead, calepinage_id)[0]):
        return relance
    suite = relancer(lead, company=company, declencheur={'origine': 'calepinage_simule', 'champs': []},
                     toit=toit, calepinage_id=calepinage_id, forcer=True)
    return suite if suite.ecrite else relance


def suivre_la_simulation(company_id, calepinage_id, lead_id):
    """D-ACAL-324 — une simulation vient d'être rangée : la conception du lead qui n'a pas lu ce
    bilan est relancée (tâche dédupliquée). Rien à l'intérieur d'une relance : elle le fait
    elle-même (:func:`_suivre_le_bilan_de_la_pose`). Rend l'issue de la mise en file, ou ``None``."""
    from authentication.models import Company

    from apps.crm.selectors import get_company_lead, lead_efface
    from apps.ventes.conception.porte_calepinage import calepinage_du_lead, etat_du_contexte_de_pose
    from apps.ventes.models import ConceptionLead

    if not (company_id and calepinage_id and lead_id) or etat_du_contexte_de_pose().get(CLE_SUIVI_DU_BILAN):
        return None
    courante = ConceptionLead.objects.filter(company_id=company_id, lead_id=lead_id, courante=True).first()
    company = Company.objects.filter(pk=company_id).first() if courante is not None else None
    lead = get_company_lead(company, lead_id) if company is not None else None
    if lead is None or lead_efface(lead) or calepinage_du_lead(company, lead)[0] != calepinage_id \
            or not _bilan_a_suivre(courante, company, calepinage_id):
        return None
    return mettre_en_file(company_id, lead_id=lead_id, origine='calepinage_simule')


def executer_relance(company_id, *, lead_id=None, calepinage_id=None, origine, champs=None,
                     empreinte_pose=None, jeton=None):
    """Corps de ``tasks.task_relancer_conception`` : relit le porteur (de la
    société de l'événement seulement) et appelle ``relancer``. Rend ``{version,
    ecrite}`` ou ``None`` (porteur disparu, échec). Ne lève jamais. Lot 69 — le résultat d'un
    calepinage archivé ou figé par son devis n'est jamais refait ici, sauf la pose que le directeur
    vient de modifier en passe-outre (dit par le marqueur de CETTE relance)."""
    from authentication.models import Company

    from apps.crm.selectors import get_company_lead, lead_efface
    from apps.ventes.conception.porte_calepinage import SimulationEnCours
    from apps.ventes.conception.service import relancer

    cle, franchi = _cle(company_id, cle_marqueur(lead_id, calepinage_id)), None
    try:
        marqueur = _prendre(cle, jeton) if jeton else None
        if jeton and marqueur is None:
            # Marqueur retiré (lead effacé) ou expiré : la tâche ne porte aucune
            # valeur à rejouer ; le filet de la lecture (ADEV140) rattrape.
            logger.info('ADEV139 : relance sans marqueur ignorée (lead #%s, calepinage #%s)',
                        lead_id, calepinage_id)
            return None
        if marqueur is not None:
            origine, champs = marqueur.get('origine') or origine, marqueur.get('champs') or []
            empreinte_pose = marqueur.get('empreinte_pose', empreinte_pose)
            calepinage_id = marqueur.get('calepinage_id') or calepinage_id
            franchi = marqueur.get('passe_outre')
        company = Company.objects.filter(pk=company_id).first()
        lead = get_company_lead(company, lead_id) if company is not None and lead_id else None
        if company is None or (lead_id and lead is None) or lead_efface(lead):
            return None  # porteur disparu ou effacé (loi 09-08, relecture E3 B1) : rien
        toit, calepinage_id = _pose_servie(company, lead_id, calepinage_id, empreinte_pose, lead)
        # ADEV147 (relecture E4 M2) — le suivi des brouillons n'est plus fait
        # ici : toute version rangée (tâche, devis demandé, remplissage) met
        # en file ``task_suivre_la_conception`` (``service._annoncer_apres_validation``).
        from apps.ventes.conception.porte_calepinage import CLE_GARDE_LE_GEL, CLE_PASSE_OUTRE, contexte_de_pose
        with contexte_de_pose(simuler=True) as etat:  # relecture E6 : la TÂCHE simule la pose, jamais une requête
            etat[CLE_SUIVI_DU_BILAN] = etat[CLE_GARDE_LE_GEL] = True
            etat[CLE_PASSE_OUTRE] = franchi
            relance = relancer(lead, company=company, declencheur={'origine': origine, 'champs': champs or []},
                               toit=toit, calepinage_id=calepinage_id)
            if not relance.ecrite:
                # R28-1 — version déjà rangée ailleurs (requête, relance sœur) ou refusée : la pose
                # suit quand même la conception du jour (``relancer`` ne le fait qu'après SON écriture).
                from apps.ventes.conception.porte_calepinage import calepinage_du_lead, resimuler_si_la_conso_a_change
                resimuler_si_la_conso_a_change(company, calepinage_du_lead(company, lead, calepinage_id)[0])
            relance = _suivre_le_bilan_de_la_pose(relance, lead, company, toit, calepinage_id)
        return {'version': getattr(relance.conception, 'version', None), 'ecrite': relance.ecrite}
    except SimulationEnCours:
        # R26-8 — la pose a changé pendant la simulation : rien n'est rangé, la relance suivante range.
        logger.info('ADEV139 : pose changée pendant la simulation, rien rangé (lead #%s, calepinage #%s)',
                    lead_id, calepinage_id)
        return None
    except Exception:  # noqa: BLE001 — une relance ratée n'écrit rien ; le filet la rejoue (D-ENF22-BLE001)
        logger.exception('ADEV139 : relance de la conception en échec (lead #%s, calepinage #%s)',
                         lead_id, calepinage_id)
        return None
    finally:
        if jeton:
            try:
                _liberer(cle, jeton)
            except Exception:  # noqa: BLE001 — cache indisponible : le marqueur expire seul (D-ENF22-BLE001)
                logger.debug('ADEV139 : marqueur non libéré', exc_info=True)


#: Relecture E4 M2 — marqueur du suivi des brouillons d'un lead (une tâche en file).
CLE_SUIVI = 'ventes:conception:suivi:lead:%s'


def mettre_suivi_en_file(company_id, lead_id):
    """ADEV147 (relecture E4 M2) — après CHAQUE version rangée d'un lead (le
    seul point de passage : ``service._annoncer_apres_validation``, après
    validation), UNE tâche ``ventes.suivre_la_conception`` par lead tant
    qu'elle n'est pas partie. Jamais dans la requête ; ne lève jamais."""
    from django.core.cache import cache

    if not company_id or not lead_id:
        return 'echec'
    try:
        cle = _cle(company_id, CLE_SUIVI % lead_id)
        if not cache.add(cle, 1, DUREE_MARQUEUR_S):
            return 'deja_en_file'
        from apps.ventes.tasks import task_suivre_la_conception
        try:
            task_suivre_la_conception.apply_async(kwargs={'company_id': company_id, 'lead_id': lead_id},
                                                  countdown=DELAI_REGROUPEMENT_S, retry=False)
        except Exception:
            cache.delete(cle)  # la prochaine version retentera
            raise
        return 'lancee'
    except Exception:  # noqa: BLE001 — la version est rangée ; « Mettre à jour » reste offert (D-ENF22-BLE001)
        logger.warning('ADEV147 : suivi des brouillons non mis en file (lead #%s)', lead_id, exc_info=True)
        return 'echec'


def executer_suivi(company_id, lead_id):
    """Corps de ``tasks.task_suivre_la_conception`` : le marqueur part AVANT la
    lecture (une version rangée pendant le suivi remet une tâche en file), puis
    les brouillons intacts suivent la version COURANTE du lead. Rend les ids
    réalignés ; un lead effacé ou disparu : rien. Ne lève jamais."""
    from authentication.models import Company
    from django.core.cache import cache

    from apps.crm.selectors import get_company_lead, lead_efface
    from apps.ventes.conception.brouillons import suivre_la_conception
    from apps.ventes.models import ConceptionLead

    try:
        cache.delete(_cle(company_id, CLE_SUIVI % lead_id))
        company = Company.objects.filter(pk=company_id).first()
        lead = get_company_lead(company, lead_id) if company is not None else None
        if lead is None or lead_efface(lead):
            return []
        return suivre_la_conception(ConceptionLead.objects.filter(
            company=company, lead=lead, courante=True).first())
    except Exception:  # noqa: BLE001 — un suivi raté est rattrapé par « Mettre à jour » (D-ENF22-BLE001)
        logger.exception('ADEV147 : suivi des brouillons en échec (lead #%s)', lead_id)
        return []


def _sur_entrees_modifiees(sender, company_id=None, lead_id=None, champs=None, **kwargs):
    mettre_en_file(company_id, lead_id=lead_id, origine='lead_entrees_modifiees', champs=champs or [])


def _sur_pose_enregistree(sender, company_id=None, calepinage_id=None, lead_id=None,
                          empreinte_pose=None, passe_outre=False, **kwargs):
    mettre_en_file(company_id, lead_id=lead_id, calepinage_id=calepinage_id, origine='pose_enregistree',
                   empreinte_pose=empreinte_pose or '', passe_outre=passe_outre)


lead_entrees_modifiees.connect(_sur_entrees_modifiees, dispatch_uid='ventes_relancer_conception_lead')
pose_enregistree.connect(_sur_pose_enregistree, dispatch_uid='ventes_relancer_conception_pose')
