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
MOTIF_AUTRE_CLIENT = (
    "Le client du chantier a changé depuis la signature : ce compte rendu reste "
    "à l'ancien client et n'est plus ouvert par le lien public.")


def changements_de_client(interventions):
    """Les changements de client (journal d'audit) des chantiers dont une de
    ces interventions est signée : une seule lecture pour toute une liste."""
    signees = [i for i in interventions if getattr(i, 'signe_le', None)]
    if not signees:
        return {}
    from core.audit_registry import anciennes_valeurs_du_champ

    from .models import Installation
    return anciennes_valeurs_du_champ(
        Installation, {i.installation_id for i in signees}, 'client',
        signees[0].company)


def _signe_par_un_autre_client(interv, changements=None):
    """D-CHL5-66 — le client du chantier à la signature (la première ancienne
    valeur NON VIDE depuis celle-ci) n'est plus celui d'aujourd'hui. Un chantier
    encore sans client ne désigne personne ; sans ancienne valeur : même client."""
    signe_le = getattr(interv, 'signe_le', None)
    if not signe_le:
        return False
    if changements is None:
        changements = changements_de_client([interv])
    for quand, ancien in changements.get(str(interv.installation_id), ()):
        if quand > signe_le and ancien not in (None, ''):
            return str(ancien) != str(interv.installation.client_id)
    return False


def motif_non_partageable(interv, changements=None):
    """Pourquoi le client ne peut pas ouvrir le compte-rendu, ``None`` s'il le
    peut. ACHT36 : terminée ou validée ; critique tour 3 (M1) : ni
    l'intervention ni le chantier n'est ANNULÉ ; APUB7 : au plus 90 jours après
    la clôture (``cloturee_notifiee_le``, repli ``date_realisee`` puis
    ``date_creation``) ; D-CHL5-66 : jamais un compte rendu signé par un autre
    client. Chantier déjà chargé : une requête au plus, et seulement pour un
    compte rendu signé sans ``changements`` (``changements_de_client``)."""
    from .models import Intervention
    if interv.annulee or getattr(interv.installation, 'annule', False):
        return MOTIF_ANNULEE
    if interv.statut not in (
            Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE):
        return MOTIF_NON_TERMINEE
    if _signe_par_un_autre_client(interv, changements):
        return MOTIF_AUTRE_CLIENT
    ref = interv.cloturee_notifiee_le or interv.date_realisee or interv.date_creation
    if isinstance(ref, datetime.datetime):
        ref = timezone.localdate(ref)
    if (timezone.localdate() - ref).days > DUREE_LIEN_RAPPORT_JOURS:
        return MOTIF_EXPIRE
    return None


def rapport_partageable(interv, changements=None):
    return motif_non_partageable(interv, changements) is None
