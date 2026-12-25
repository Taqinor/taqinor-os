"""P48-02 — LA règle du compte-rendu partageable avec le client. La page
publique (``public_views``), le lien demandé par le bureau (``lien-rapport``)
et la clé ``rapport_partageable`` des interventions lisent cette fonction :
un lien donné est un lien qui s'ouvre."""
import datetime

from django.utils import timezone

#: APUB7 (D-APUB-4) — durée de vie du lien public après la clôture.
DUREE_LIEN_RAPPORT_JOURS = 90

MOTIF_NON_TERMINEE = (
    "Terminez d'abord l'intervention : le compte rendu n'est visible par le "
    "client qu'une fois l'intervention terminée.")
MOTIF_ANNULEE = (
    "Intervention ou chantier annulé : le compte rendu n'est plus visible par "
    "le client.")
MOTIF_EXPIRE = (
    f"Clôture de plus de {DUREE_LIEN_RAPPORT_JOURS} jours : le lien public du "
    "compte rendu n'est plus ouvert. Téléchargez le PDF et envoyez-le au client.")


def motif_non_partageable(interv):
    """Pourquoi le client ne peut pas ouvrir le compte-rendu, ``None`` s'il le
    peut. ACHT36 : terminée ou validée ; critique tour 3 (M1) : ni
    l'intervention ni le chantier n'est ANNULÉ ; APUB7 : au plus 90 jours après
    la clôture (``cloturee_notifiee_le``, repli ``date_realisee`` puis
    ``date_creation``). Aucune requête quand le chantier est déjà chargé."""
    from .models import Intervention
    if interv.annulee or getattr(interv.installation, 'annule', False):
        return MOTIF_ANNULEE
    if interv.statut not in (
            Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE):
        return MOTIF_NON_TERMINEE
    ref = interv.cloturee_notifiee_le or interv.date_realisee or interv.date_creation
    if isinstance(ref, datetime.datetime):
        ref = timezone.localdate(ref)
    if (timezone.localdate() - ref).days > DUREE_LIEN_RAPPORT_JOURS:
        return MOTIF_EXPIRE
    return None


def rapport_partageable(interv):
    return motif_non_partageable(interv) is None
