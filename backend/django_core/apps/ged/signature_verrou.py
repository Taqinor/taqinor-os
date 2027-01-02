"""Une demande de signature ne reçoit qu'une réponse, même si deux arrivent
ensemble (double appui, deux téléphones, annulation du bureau au même moment).
"""
from functools import wraps

from django.db import transaction
from rest_framework.permissions import SAFE_METHODS

from .models import DemandeSignatureDocument


def une_reponse_a_la_fois(chemin_du_jeton):
    """Décore une vue publique : la réponse (POST) attend son tour AVANT que la
    vue ne lise l'état de la demande. La seconde lit donc ce que la première a
    enregistré, et reçoit sa vraie fin (410) au lieu d'écraser les preuves ou de
    laisser un circuit ouvert quand ses deux derniers signataires signent ensemble.

    ``chemin_du_jeton`` : le champ qui porte le jeton, vu de la demande."""
    def decorer(vue):
        @wraps(vue)
        def jouer(request, token):
            if request.method in SAFE_METHODS:
                return vue(request, token)
            with transaction.atomic():
                demandes = DemandeSignatureDocument.objects.filter(**{chemin_du_jeton: token})
                list(DemandeSignatureDocument.objects.select_for_update().filter(
                    pk__in=demandes.values('pk')).values_list('pk'))
                return vue(request, token)
        return jouer
    return decorer
