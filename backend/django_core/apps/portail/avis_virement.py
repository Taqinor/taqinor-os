"""PT-25 (D-PP-2, D-PP-26) — « J'ai effectué le virement ».

Le client dit quand et combien il a viré, avec la photo du reçu s'il l'a. Le
bureau reçoit une tâche sur la facture. RIEN n'est encaissé ici : la facture
reste due tant que le bureau n'a pas enregistré le règlement (Facturation).
"""
import logging
import re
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
#: Ce qu'une correction laisse dans la note de la tâche (écrit par ``_corriger``).
CORRECTION = re.compile(r'Corrigé par le client le \S+ ; il avait dit .+? le \d{2}/\d{2}/\d{4}\.')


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
            'recu': f'/api/django/records/attachments/{avis.recu_id}/download/' if avis.recu_id else None,
            'annonce_le': avis.date_creation, 'a_verifier': ouvert,
            'corrections': corrections(avis.tache)})
    return sorted(lignes, key=lambda x: not x['a_verifier'])


def corrections(tache):
    """Ce que le client a dit avant, dans l'ordre : une phrase par correction."""
    return CORRECTION.findall(tache.note or '') if tache is not None else []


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


def prevenir(avis, company, client_id):
    """Le bureau apprend l'annonce, ou sa correction ; un renvoi (RES-3) ne le prévient pas deux fois."""
    from . import services
    if getattr(avis, 'rejoue', False):
        return
    services.notifier_demande_client(
        company, client_id, 'virement corrigé' if getattr(avis, 'corrige', False) else 'virement annoncé',
        f'Facture {avis.facture.reference} : à vérifier en banque. Elle reste due.',
        lien=f'/ventes/factures?facture={avis.facture_id}')


def _note(facture, montant, date_virement, recu_joint, avant=''):
    return (f'Facture {facture.reference} : le client dit avoir viré {_dh(montant)} le '
            f'{date_virement:%d/%m/%Y}. {avant}'
            + ('Son reçu est joint à la facture. ' if recu_joint else 'Aucun reçu joint. ')
            + "La facture reste due : si l'argent est arrivé, enregistrez le règlement ; "
              'sinon, appelez le client. Une fois la facture réglée, cette tâche se coche toute seule.')


def _dh(montant):
    return f'{montant:,.2f}'.replace(',', '\u202f').replace('.', ',') + ' MAD'


def _deja(facture, date_virement, montant, recu, corrige=False):
    """L'avis en cours si c'est le même envoi, ``None`` s'il faut écrire ; ``AvisRefuse`` si
    l'annonce dit autre chose sans être une correction, ou s'il n'y a plus rien à corriger."""
    avis = avis_en_cours(facture.company, [(facture.pk, facture.montant_du)]).get(facture.pk)
    if avis is None:
        if corrige:
            raise AvisRefuse(DEJA_VERIFIE)
        return None
    meme_recu = not recu or bool(avis.recu_id) and (
        not corrige or (avis.recu.filename, avis.recu.size) == (recu.name, recu.size))
    if (avis.date_virement, avis.montant) != (date_virement, montant) or not meme_recu:
        if corrige:
            return None
        raise AvisRefuse(DEJA_ANNONCE)
    avis.rejoue = True
    return avis


def annoncer(facture, date_virement, montant, recu=None, corrige=False):
    """Enregistre l'avis, le reçu (pièce jointe de la facture) et la tâche du
    bureau. ``AvisRefuse`` : date impossible, reçu illisible, avis en cours.
    RES-3 — le même avis renvoyé (réponse perdue) rend le premier, ``rejoue`` vrai.
    Question P (fondateur, 02/01/2027) — ``corrige`` : le client change son annonce tant que le
    bureau ne l'a pas vérifiée ; le même avis et la même tâche, qui garde ce qu'il disait avant."""
    from apps.records.models import Activity, Attachment
    from apps.records.storage import store_attachment
    from apps.ventes.selectors import facture_est_payable_portail
    from authentication.selectors import peut_se_connecter
    jour = aujourd_hui_local()
    if date_virement > jour:
        raise AvisRefuse("Ce jour n'est pas encore passé : indiquez la date du virement.", 'date')
    if date_virement < jour - timedelta(days=JOURS_MAX):
        raise AvisRefuse('Vérifiez la date du virement.', 'date')
    deja = _deja(facture, date_virement, montant, recu, corrige)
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
        # Réglée ou annulée pendant que le reçu montait : il n'y a plus rien à vérifier.
        facture.refresh_from_db()
        if not facture_est_payable_portail(facture):
            raise AvisRefuse(PLUS_A_REGLER)
        deja = _deja(facture, date_virement, montant, recu, corrige)
        if deja is not None:
            return deja
        piece = Attachment.objects.create(**cible, **donnees) if donnees else None
        if corrige:
            return _corriger(facture, date_virement, montant, piece)
        auteur = facture.created_by
        tache = Activity.objects.create(
            **cible, summary=RESUME_TACHE, due_date=timezone.localdate(),
            assigned_to=auteur if peut_se_connecter(auteur) else None,
            note=_note(facture, montant, date_virement, bool(piece)))
        return AvisVirementPortail.objects.create(
            company=facture.company, facture=facture, date_virement=date_virement,
            montant=montant, reste_du_avant=facture.montant_du, recu=piece, tache=tache)


def _corriger(facture, date_virement, montant, piece):
    """Récrit l'avis en cours et sa tâche, relus sous verrou : si le bureau la coche au même
    moment, la correction est refusée. Un reçu déjà envoyé reste joint à la facture."""
    from apps.records.models import Activity
    avis = avis_en_cours(facture.company, [(facture.pk, facture.montant_du)]).get(facture.pk)
    tache = avis and Activity.objects.select_for_update().filter(pk=avis.tache_id, done=False).first()
    if tache is None:
        raise AvisRefuse(DEJA_VERIFIE)
    avant = ''.join(f'{dite} ' for dite in corrections(tache)) + (
        f'Corrigé par le client le {aujourd_hui_local():%d/%m/%Y} ; il avait dit '
        f'{_dh(avis.montant)} le {avis.date_virement:%d/%m/%Y}. ')
    avis.date_virement, avis.montant, avis.recu = date_virement, montant, piece or avis.recu
    avis.save(update_fields=['date_virement', 'montant', 'recu'])
    tache.note = _note(facture, montant, date_virement, avis.recu_id is not None, avant)
    tache.save(update_fields=['note'])
    avis.corrige = True
    return avis


PLUS_A_REGLER = "Cette facture n'est plus à régler."
DEJA_ANNONCE = ('Vous avez déjà annoncé un virement pour cette facture : nous le vérifions. '
                'Pour le corriger, rechargez la page.')
DEJA_VERIFIE = ('Nous avons déjà vérifié votre annonce : elle ne se corrige plus. '
                'Rechargez la page, ou contactez-nous.')
