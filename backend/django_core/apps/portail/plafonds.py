"""SEC-10 — plafonds des gestes du client connecté."""
from rest_framework.throttling import UserRateThrottle


class _PlafondEcriture(UserRateThrottle):
    """SEC-10 — par compte : chaque invitation part en e-mail au nom de la société, chaque
    demande prévient le bureau. Large pour une personne, étroit pour une boucle."""

    def get_rate(self):
        return self.taux


class PlafondInvitations(_PlafondEcriture):
    scope, taux = 'portail_invitations', '20/hour'


class PlafondDemandesSav(_PlafondEcriture):
    scope, taux = 'portail_demandes_sav', '30/hour'
