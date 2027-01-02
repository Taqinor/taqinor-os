"""MAQ-1 (D-CHL5-16) — « Demander un nouveau lien » depuis un lien « Votre dossier »
mort : même geste et même silence que le lien de suivi (``installations.demande_lien``).

Une seule tâche ouverte par client, sur sa fiche ; refaire son lien la termine."""
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone

RESUME_TACHE = 'Le client demande un nouveau lien « Votre dossier »'
NOTE_TACHE = ("Le lien « Votre dossier » qu'il a reçu ne s'ouvre plus. Dans « Liens envoyés », « Copier » "
              "donne le message et son lien neuf : envoyez-le au numéro noté dans le dossier.")


def _demandes(company):
    from apps.records.models import Activity

    from .models import LienDossierClient
    return Activity.objects.filter(
        company=company, done=False, summary=RESUME_TACHE,
        content_type=ContentType.objects.get_for_model(
            LienDossierClient._meta.get_field('client').related_model))


def jours_des_demandes(company):
    """``{client: jour}`` des demandes encore ouvertes."""
    return {pk: timezone.localtime(le).date()
            for pk, le in _demandes(company).values_list('object_id', 'created_at')}


def demander(token):
    """La tâche créée, ou ``None`` : jeton inconnu, lien qui s'ouvre encore, client
    anonymisé, demande déjà en attente. La page répond la même chose dans tous les cas."""
    from apps.records.models import Activity

    from . import lien_dossier, services
    from .models import LienDossierClient
    lien = (LienDossierClient.objects.select_related('company', 'client', 'cree_par')
            .filter(token=token, company__actif=True, client__is_anonymized=False).first())
    if lien is None or lien_dossier.resoudre(token) is not None:
        return None
    with transaction.atomic():
        type(lien.client).objects.select_for_update().filter(pk=lien.client_id).values('pk').first()
        if _demandes(lien.company).filter(object_id=lien.client_id).exists():
            return None
        auteur = lien.cree_par
        tache = Activity.objects.create(
            company=lien.company, object_id=lien.client_id, summary=RESUME_TACHE, note=NOTE_TACHE,
            content_type=ContentType.objects.get_for_model(type(lien.client)),
            due_date=timezone.localdate(),
            assigned_to=auteur if auteur is not None and auteur.is_active else None)
    services.notifier_demande_client(
        lien.company, lien.client_id, 'nouveau lien demandé', NOTE_TACHE, onglet='liens-envoyes')
    return tache


def terminer(company, client_id, user):
    """Le lien vient d'être refait : la demande n'attend plus personne."""
    _demandes(company).filter(object_id=client_id).update(
        done=True, done_at=timezone.now(), done_by=user)
