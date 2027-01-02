"""PT-25 (D-PP-2, D-PP-26) — « J'ai effectué le virement ».

Le client dit quand et combien il a viré, avec la photo du reçu s'il l'a. Le
bureau reçoit une tâche sur la facture. RIEN n'est encaissé ici : la facture
reste due tant que le bureau n'a pas enregistré le règlement (Facturation).
"""
import logging
from datetime import timedelta
from decimal import Decimal

from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone

from core.dates import aujourd_hui_local

from .models import AvisVirementPortail

logger = logging.getLogger(__name__)

RESUME_TACHE = 'Virement annoncé par le client : à vérifier en banque'
JOURS_MAX = 365


class AvisRefuse(Exception):
    """Refus en clair : ``champ`` du formulaire, ou ``None`` (avis déjà en cours)."""

    def __init__(self, message, champ=None):
        super().__init__(message)
        self.champ = champ


def avis_en_cours(company, factures):
    """``{facture_id: avis}`` des avis que le bureau n'a pas encore traités :
    sa tâche est ouverte et le reste dû n'a pas baissé depuis l'avis.
    ``factures`` : couples ``(id, reste dû)``."""
    reste = dict(factures)
    avis = AvisVirementPortail.objects.filter(
        company=company, facture_id__in=list(reste), tache__done=False).order_by('id')
    return {a.facture_id: a for a in avis
            if Decimal(reste[a.facture_id]) >= a.reste_du_avant}


def pour_le_bureau(company, clients):
    """BUR-5 — les virements annoncés par les ``clients`` (queryset), à vérifier d'abord.
    Traité : tâche cochée, ou reste dû qui a baissé. Les traités s'effacent à 90 jours."""
    lignes = []
    for avis in (AvisVirementPortail.objects.filter(company=company, facture__client__in=clients)
                 .select_related('facture__client', 'tache').order_by('-id')):
        facture = avis.facture
        ouvert = (avis.tache is not None and not avis.tache.done
                  and facture.montant_du >= avis.reste_du_avant)
        if not ouvert and avis.date_creation < timezone.now() - timedelta(days=90):
            continue
        lignes.append({
            'id': avis.pk, 'facture': facture.pk, 'facture_reference': facture.reference,
            'client_nom': f'{facture.client.prenom or ""} {facture.client.nom or ""}'.strip(),
            'date_virement': avis.date_virement, 'montant': f'{avis.montant:.2f}',
            'reste_du': f'{facture.montant_du:.2f}', 'recu_joint': avis.recu_id is not None,
            'annonce_le': avis.date_creation, 'a_verifier': ouvert})
    return sorted(lignes, key=lambda x: not x['a_verifier'])


def fermer_taches(company, facture_id, user=None):
    """VIR-1 — coche les tâches ouvertes des avis d'une facture réglée."""
    from apps.records.models import Activity
    Activity.objects.filter(
        company=company, done=False,
        pk__in=AvisVirementPortail.objects.filter(
            company=company, facture_id=facture_id).values('tache')).update(
        done=True, done_at=timezone.now(), done_by=user)


def servi(avis):
    """Ce que le client relit de son avis (``null`` : aucun en cours)."""
    if avis is None:
        return None
    return {'date': avis.date_virement.isoformat(), 'montant': f'{avis.montant:.2f}',
            'recu_joint': avis.recu_id is not None}


def _dh(montant):
    return f'{montant:,.2f}'.replace(',', '\u202f').replace('.', ',') + ' MAD'


def _deja(facture, date_virement, montant, recu):
    """L'avis en cours si c'est le même envoi ; ``AvisRefuse`` s'il dit autre chose."""
    avis = avis_en_cours(facture.company, [(facture.pk, facture.montant_du)]).get(facture.pk)
    if avis is None:
        return None
    if (avis.date_virement, avis.montant) != (date_virement, montant) or (recu and not avis.recu_id):
        raise AvisRefuse(DEJA_ANNONCE)
    avis.rejoue = True
    return avis


def annoncer(facture, date_virement, montant, recu=None):
    """Enregistre l'avis, le reçu (pièce jointe de la facture) et la tâche du
    bureau. ``AvisRefuse`` : date impossible, reçu illisible, avis en cours.
    RES-3 — le même avis renvoyé (réponse perdue) rend le premier, ``rejoue`` vrai."""
    from apps.records.models import Activity, Attachment
    from apps.records.storage import store_attachment
    from authentication.selectors import peut_se_connecter
    jour = aujourd_hui_local()
    if date_virement > jour:
        raise AvisRefuse("Ce jour n'est pas encore passé : indiquez la date du virement.", 'date')
    if date_virement < jour - timedelta(days=JOURS_MAX):
        raise AvisRefuse('Vérifiez la date du virement.', 'date')
    deja = _deja(facture, date_virement, montant, recu)
    if deja is not None:
        return deja
    donnees = None
    if recu is not None:
        donnees, refus = store_attachment(recu, company=facture.company)
        if donnees is None:
            raise AvisRefuse(refus, 'recu')
    cible = {'company': facture.company, 'object_id': facture.pk,
             'content_type': ContentType.objects.get_for_model(type(facture))}
    with transaction.atomic():
        # Deux appuis à la fois : le second attend le premier, puis lit son avis.
        type(facture).objects.select_for_update().filter(pk=facture.pk).values('pk').first()
        deja = _deja(facture, date_virement, montant, recu)
        if deja is not None:
            return deja
        piece = Attachment.objects.create(**cible, **donnees) if donnees else None
        auteur = facture.created_by
        tache = Activity.objects.create(
            **cible, summary=RESUME_TACHE, due_date=timezone.localdate(),
            assigned_to=auteur if peut_se_connecter(auteur) else None,
            note=(f'Facture {facture.reference} : le client dit avoir viré {_dh(montant)} le '
                  f'{date_virement:%d/%m/%Y}. '
                  + ('Son reçu est joint à la facture. ' if piece else 'Aucun reçu joint. ')
                  + "La facture reste due : si l'argent est arrivé, enregistrez le règlement ; "
                    'sinon, appelez le client. Une fois la facture réglée, cette tâche se coche toute seule.'))
        return AvisVirementPortail.objects.create(
            company=facture.company, facture=facture, date_virement=date_virement,
            montant=montant, reste_du_avant=facture.montant_du, recu=piece, tache=tache)


DEJA_ANNONCE = ('Vous avez déjà annoncé un virement pour cette facture : nous le vérifions. '
                'Pour le corriger, contactez-nous.')
