"""Question J — dans l'espace à onglets, les pannes signalées depuis le lien de suivi."""
from rest_framework import serializers

from . import services


class MaPanneParLienSerializer(serializers.Serializer):
    """Question J — une panne signalée depuis le lien de suivi, en lecture."""
    ticket_id = serializers.IntegerField()
    reference = serializers.CharField()
    description = serializers.CharField()
    statut = serializers.CharField()
    statut_display = serializers.CharField()
    ouverte = serializers.BooleanField()
    chantier_id = serializers.IntegerField(allow_null=True)
    date_creation = serializers.DateTimeField()
    jeton = serializers.CharField(allow_null=True)


def pannes_par_lien(company, client_id, user):
    """Celles du client connecté, sans celles qui sont déjà une de ses demandes. La page du
    ticket laisse répondre : un compte en lecture seule n'en reçoit pas l'adresse."""
    from apps.sav.signalement_client import pannes_signalees_par_lien

    from .models import DemandeTicketPortail
    deja = set(DemandeTicketPortail.objects.filter(
        company=company, client_id=client_id, ticket_id__isnull=False).values_list('ticket_id', flat=True))
    pannes = [p for p in pannes_signalees_par_lien(company, client_id) if p['ticket_id'] not in deja]
    return pannes if services.peut_ecrire_portail_client(user) else [{**p, 'jeton': None} for p in pannes]
