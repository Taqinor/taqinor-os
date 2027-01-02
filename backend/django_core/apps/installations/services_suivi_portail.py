"""PT-11 (D-PP-22) — l'espace client répond à la date de pose comme le lien.

Porte d'écriture appelée par ``apps.portail`` : le chantier est déjà borné à la
société et au client du compte connecté."""
from . import confirmation_pose
from .models import ReponseDatePose


def repondre_date_de_pose(installation, corps):
    """``(corps de la réponse, code HTTP)`` : la règle de la page publique. C'est
    le client qui répond, d'où le même canal que son lien."""
    return confirmation_pose.repondre(
        installation, corps, ReponseDatePose.Canal.LIEN_CLIENT)
