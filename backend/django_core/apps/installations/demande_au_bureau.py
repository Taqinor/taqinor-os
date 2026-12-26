"""« Demander au bureau » : la demande, ses lignes et sa soumission en UN envoi.

Aucune règle neuve : la référence, le contrôle de budget, le passage à
« soumise », le plan d'approbation et les notifications sont ceux de la demande
d'achat (``services`` et signaux existants). Ni prix ni fournisseur.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from core.numbering import create_with_reference

from . import services
from .entete_chantier import _nom_client
from .models import DemandeAchat, DemandeAchatLigne

#: LA table des libellés de statut servis à qui demande.
LIBELLES_STATUT = {
    DemandeAchat.Statut.BROUILLON: 'Brouillon',
    DemandeAchat.Statut.SOUMISE: 'Envoyée au bureau',
    DemandeAchat.Statut.APPROUVEE: 'Acceptée par le bureau',
    DemandeAchat.Statut.REFUSEE: 'Refusée par le bureau',
    DemandeAchat.Statut.COMMANDEE: 'Commandée',
}


def _nom_chantier(chantier):
    if chantier is None:
        return None
    return _nom_client(chantier) or chantier.reference


def _creer(user, chantier, note):
    nom = _nom_chantier(chantier)
    objet = f'Demande au bureau — {nom}' if nom else 'Demande au bureau'

    def _save(reference):
        return DemandeAchat.objects.create(
            company=user.company, created_by=user, reference=reference,
            objet=objet[:255], chantier=chantier, note=note or None)

    return create_with_reference(DemandeAchat, 'DA', user.company, _save)


def _ajouter_lignes(demande, lignes, texte):
    """Une ligne par article ; le texte libre est une ligne SANS article
    (quantité 1), que le bureau lit avec les autres."""
    for ligne in lignes:
        DemandeAchatLigne.objects.create(
            demande=demande, produit_id=ligne['produit'], quantite=ligne['quantite'])
    if texte:
        DemandeAchatLigne.objects.create(
            demande=demande, designation=texte, quantite=1)


def _soumettre(demande, user):
    regle = services.resoudre_regle_approbation_achat(demande)
    try:
        services.controler_budget_demande_achat(demande, regle=regle)
    except services.BudgetAchatError as exc:
        # Levé DANS la transaction : la demande et ses lignes sont annulées.
        raise ValidationError({'detail': str(exc)})
    services.appliquer_statut_document(
        demande, DemandeAchat.Statut.SOUMISE, user=user)
    services.lancer_workflow_approbation_achat(demande, regle=regle)


@transaction.atomic
def demander(user, chantier, *, note='', texte='', lignes=()):
    """Crée, remplit et soumet ; tout ou rien."""
    demande = _creer(user, chantier, note)
    _ajouter_lignes(demande, lignes, texte)
    _soumettre(demande, user)
    return demande


def forme(demande):
    """La demande telle que ``demander_au_bureau.json`` la décrit."""
    lignes = list(demande.lignes.select_related('produit').order_by('id'))
    return {
        'id': demande.pk,
        'installation_id': demande.chantier_id,
        'chantier': _nom_chantier(demande.chantier),
        'statut': demande.statut,
        'statut_libelle': LIBELLES_STATUT[demande.statut],
        'cree_le': timezone.localtime(demande.date_creation).isoformat(timespec='seconds'),
        'note': demande.note or '',
        'texte': '\n'.join(li.designation for li in lignes if li.produit_id is None),
        'lignes': [{
            'produit_id': li.produit_id,
            'nom': li.produit.nom,
            'quantite': int(li.quantite),
            'unite': li.produit.unite_stock,
        } for li in lignes if li.produit_id is not None],
    }
