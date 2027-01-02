"""Ce qu'un lien de signature qui ne sert plus dit : signé, refusé, annulé, échu.

Le ``code`` dit à la page quoi afficher ; rien d'autre n'est rendu (ni nom, ni
titre du document) : un lien mort ne raconte rien de ce qu'il ouvrait.
"""
from rest_framework import status
from rest_framework.response import Response

from .models import (
    SIGNATAIRE_REFUSE, SIGNATAIRE_SIGNE, SIGNATURE_ANNULE, SIGNATURE_EN_ATTENTE, SIGNATURE_REFUSE, SIGNATURE_SIGNE,
)

SIGNE, REFUSE, ANNULE, EXPIRE, CLOSE = 'signe', 'refuse', 'annule', 'expire', 'close'

PHRASES = {
    SIGNE: 'Vous avez déjà signé ce document.',
    REFUSE: 'Vous avez déjà refusé de signer ce document.',
    ANNULE: 'Cette demande de signature a été annulée.',
    EXPIRE: 'Ce lien de signature a expiré.',
    CLOSE: 'Cette demande de signature est close.',
}


def raison(demande, signataire=None):
    """Code de fin du lien, ou ``None`` s'il sert encore.

    Ce que la personne a fait passe avant la date : un document signé reste
    signé une fois l'échéance passée. ``signataire`` : le destinataire d'un
    circuit, dont la réponse n'est pas celle de la demande entière."""
    if demande.statut == SIGNATURE_ANNULE:
        return ANNULE
    sienne = signataire.statut if signataire else demande.statut
    if sienne in (SIGNATAIRE_SIGNE, SIGNATURE_SIGNE):
        return SIGNE
    if sienne in (SIGNATAIRE_REFUSE, SIGNATURE_REFUSE):
        return REFUSE
    if demande.statut != SIGNATURE_EN_ATTENTE:
        return CLOSE
    return EXPIRE if demande.is_expired else None


def reponse(code):
    return Response({'detail': PHRASES[code], 'code': code}, status=status.HTTP_410_GONE)
