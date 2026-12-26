"""L'envoi d'une commande au fournisseur : n'est « envoyée » que ce qui part.

Ouvrir WhatsApp avec ``marquer: false`` ne change rien ; c'est la réponse de
la personne (« confirmer-envoi ») qui fait passer la commande en « envoyée ».
Chaque départ, et chaque courriel qui n'est pas parti, s'écrit au fil de la
commande avec la personne et l'heure.
"""
from django.utils import timezone
from rest_framework import serializers

from .services import log_bcf_chatter

# Canal reçu → la façon de le dire au fil de la commande.
CANAUX = {
    'whatsapp': 'par WhatsApp',
    'courriel': 'par courriel',
    'telephone': 'par téléphone',
    'autre': 'autrement',
}

PAS_PARTIE = "Pas partie : le courriel n'a pas pu partir"


class LienWhatsappCorps(serializers.Serializer):
    """``POST bons-commande-fournisseur/{id}/whatsapp/`` (tout facultatif)."""
    marquer = serializers.BooleanField(required=False)


class ConfirmerEnvoiCorps(serializers.Serializer):
    """``POST bons-commande-fournisseur/{id}/confirmer-envoi/``."""
    canal = serializers.ChoiceField(choices=list(CANAUX))


def tracer_envoi(bon_commande, canal, user):
    """Écrit au fil « Envoyée par <canal>, le … par … »."""
    quand = timezone.localtime().strftime('%d/%m/%Y à %H:%M')
    qui = user.get_full_name() or user.get_username()
    log_bcf_chatter(bon_commande, user=user,
                    body=f'Envoyée {CANAUX[canal]}, le {quand} par {qui}')


def tracer_echec_courriel(bon_commande, user):
    """Courriel non parti : dit au fil d'une commande restée en brouillon."""
    if bon_commande.statut == bon_commande.Statut.BROUILLON:
        log_bcf_chatter(bon_commande, user=user, body=PAS_PARTIE)
