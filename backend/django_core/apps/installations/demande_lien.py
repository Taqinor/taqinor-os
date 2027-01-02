"""PT-18 (D-CHL5-16) — « Demander un nouveau lien » depuis un lien de suivi mort.

Le client appuie une fois, ne saisit rien et ne lit qu'une réponse neutre : la
page ne dit jamais si le dossier est reconnu. Quand le jeton est celui d'une
intervention dont le lien ne s'ouvre plus, la personne qui suit le dossier
reçoit UNE tâche (``records.Activity``) et une notification ; un nouvel appui
tant que la tâche est ouverte ne crée rien. Aucun envoi vers l'extérieur : c'est
elle qui renvoie un lien, au numéro déjà noté dans le dossier.
"""
import logging

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone

from .models import Installation, Intervention

logger = logging.getLogger(__name__)

RESUME_TACHE = 'Le client demande un nouveau lien de suivi'
NOTE_TACHE = ("Le lien de suivi qu'il a reçu ne s'ouvre plus. « Générer le lien de suivi », sur "
              "l'intervention, en donne un neuf : envoyez-le au numéro noté dans le dossier.")
# Un chantier ou une intervention annulés n'ont plus de lien à donner (409) : le
# geste demandé est un appel, jamais « générer ».
NOTE_TACHE_COUPE = ("Le lien de suivi qu'il a reçu a été coupé par l'équipe. « Liens envoyés », dans le portail "
                    "client, dit par qui et quand avant d'en donner un neuf : vérifiez à qui vous l'envoyez.")
NOTE_TACHE_ANNULE = ("Son lien ne s'ouvre plus : {quoi}, et aucun lien ne peut être refait dessus. "
                     "Appelez le client au numéro noté dans le dossier pour lui dire où il en est.")


def demander_nouveau_lien(token):
    """Enregistre la demande du porteur de ``token``. Rend la tâche créée, ou
    ``None`` : jeton inconnu, lien encore servi, demande déjà en attente.
    L'appelant répond la même chose dans tous les cas."""
    interv = (Intervention.objects.select_related('installation')
              .filter(lien_client_token=token).first())
    from .liens_envoyes import intervention_du_lien_coupe
    from .public_views import chantier_ferme_au_public
    interv = interv or intervention_du_lien_coupe(token)
    if interv is None or not _lien_mort(interv) or chantier_ferme_au_public(interv.installation):
        return None
    with transaction.atomic():
        # Verrou du chantier : deux appuis simultanés ne font qu'une tâche.
        chantier = (Installation.objects.select_for_update(of=('self',))
                    .select_related('company', 'technicien_responsable', 'created_by')
                    .get(pk=interv.installation_id))
        tache = _creer_tache(chantier, _note(interv))
    if tache is not None:
        from apps.notifications.types_evenements import EventType
        prevenir(tache, chantier, EventType.CHANTIER_LIEN_DEMANDE)
    return tache


def _lien_mort(interv):
    return bool(not interv.lien_client_token
                or interv.annulee or interv.installation.annule or interv.lien_client_expire)


def _note(interv):
    if interv.installation.annule:
        return NOTE_TACHE_ANNULE.format(quoi='le chantier est annulé')
    if interv.annulee:
        return NOTE_TACHE_ANNULE.format(quoi="l'intervention est annulée")
    return NOTE_TACHE if interv.lien_client_token else NOTE_TACHE_COUPE


def _creer_tache(chantier, note):
    from apps.records.models import Activity

    from .activity import log_note
    cible = {'company': chantier.company, 'object_id': chantier.pk, 'summary': RESUME_TACHE,
             'content_type': ContentType.objects.get_for_model(Installation)}
    if Activity.objects.filter(done=False, **cible).exists():
        return None
    tache = Activity.objects.create(
        note=note, due_date=timezone.localdate(), created_by=None, **cible)
    confier_tache(tache, chantier)
    log_note(chantier, None, f'{RESUME_TACHE}.')
    return tache


def confier_tache(tache, chantier):
    """Au responsable du chantier, à défaut à son créateur, à défaut au
    commercial du lead, s'il est actif ; sinon à personne."""
    from apps.crm.selectors import suivi_du_lead

    from .livraison_client_notify import assigne_tache_chantier
    if assigne_tache_chantier(tache, chantier) is not None:
        return
    conseiller = suivi_du_lead(chantier.company, chantier.lead_id)['commercial']
    if conseiller is not None and conseiller.is_active:
        tache.assigned_to = conseiller
        tache.save(update_fields=['assigned_to'])


def prevenir(tache, chantier, evenement):
    """La notification n'est jamais une condition : la tâche reste."""
    if tache.assigned_to is None:
        return
    from apps.notifications.services import notify
    try:
        notify(tache.assigned_to, evenement,
               f'{tache.summary} — {chantier.reference}', body=tache.note,
               link=f'/chantiers?id={chantier.pk}', company=chantier.company)
    except Exception:  # noqa: BLE001 — la tâche existe déjà, rien à perdre
        logger.exception('Notification non émise (chantier %s)', chantier.pk)
