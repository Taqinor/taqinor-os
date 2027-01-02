"""RES-6 — un envoi du portail à onglets refait à l'identique ne compte qu'une fois.

Sur un réseau faible la réponse se perd souvent APRÈS l'enregistrement : l'écran dit alors
« Réessayez, il ne comptera qu'une fois ». Passé l'heure, c'est une nouvelle demande.
"""
from datetime import timedelta

from django.utils import timezone

from .models import DemandeTicketPortail, DocumentClientPortail

RENVOI = timedelta(hours=1)


def verrouiller(user):
    """Deux envois simultanés du même compte passent l'un après l'autre (dans une transaction)."""
    type(user).objects.select_for_update().filter(pk=user.pk).values('pk').first()


def demande_deja_recue(**champs):
    return DemandeTicketPortail.objects.filter(
        **champs, date_creation__gte=timezone.now() - RENVOI).first()


def document_deja_depose(company, client_id, donnees):
    """Même type, même libellé, même nom et même taille exacte ; sans fichier, jamais."""
    fichier = donnees.get('fichier')
    if not fichier:
        return None
    return DocumentClientPortail.objects.filter(
        company=company, client_id=client_id, type_document=donnees.get('type_document'),
        libelle=donnees.get('libelle') or '', fichier_filename=fichier.name,
        fichier_size=fichier.size, date_depot__gte=timezone.now() - RENVOI).first()
