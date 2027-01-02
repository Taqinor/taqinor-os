"""N1 — ce que le serveur a vraiment fait du lien de signature.

L'envoi est « au mieux » : sans e-mail opérationnel, rien ne part. La réponse à
une création le dit, pour que le bureau transmette le lien lui-même. Rien n'est
enregistré : relue plus tard, la demande rend ``null`` (on ne sait pas).
"""
from rest_framework import serializers


class CourrielPartiMixin(serializers.Serializer):
    """``email_envoye`` d'une demande (un signataire) ou d'un destinataire."""
    email_envoye = serializers.SerializerMethodField()

    def get_email_envoye(self, obj) -> bool | None:
        if hasattr(obj, 'demande'):  # un destinataire du circuit
            return getattr(obj.demande, 'courriels', {}).get(obj.pk)
        return getattr(obj, 'email_envoye', None)
