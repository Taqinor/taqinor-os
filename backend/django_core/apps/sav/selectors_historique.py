"""XS-F15 — historique d'un appareil : tickets, pièces remplacées, dossiers
fabricant. Lecture seule, bornée à la société de l'appareil. AUCUN montant
(``cout_recupere`` n'est jamais lu). Module à part : ``selectors.py`` est un
fichier mur."""
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers

from authentication.scoping import scope_queryset
from core.texte_libre import extrait, sans_montant

from .models import PieceRetiree, Ticket, WarrantyClaim


class HistoriqueLigneSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=[
        'ticket', 'piece_remplacee', 'remplacement', 'dossier_fabricant'])
    date = serializers.DateField()
    titre = serializers.CharField()
    reference = serializers.CharField(allow_blank=True)
    statut = serializers.CharField()
    # Ticket pour une ligne « ticket » ou pièce, dossier sinon.
    cible_id = serializers.IntegerField()


def _ligne(type_, date, titre, reference, statut, cible_id):
    return {'type': type_, 'date': date, 'titre': titre,
            'reference': reference, 'statut': statut, 'cible_id': cible_id}


def _tickets(equipement, user):
    # Même portée de visibilité que la liste des tickets.
    return scope_queryset(
        Ticket.objects.filter(company=equipement.company), user,
        ['technicien_responsable', 'created_by'])


def _lignes_tickets(equipement, tickets):
    for ticket in tickets.filter(equipement=equipement):
        texte = (ticket.description or '').strip()
        titre = extrait(sans_montant(texte), 80) if texte else (
            f'Ticket {ticket.get_type_display().lower()}')
        yield _ligne(
            'ticket', ticket.date_reference_couverture, titre,
            ticket.reference,
            'Annulé' if ticket.annule else ticket.get_statut_display(),
            ticket.id)


def _lignes_pieces(equipement, tickets):
    retraits = PieceRetiree.objects.filter(
        Q(equipement_remplace=equipement) | Q(ticket__equipement=equipement),
        company=equipement.company, ticket__in=tickets,
    ).select_related('produit', 'ticket')
    for piece in retraits:
        appareil = piece.equipement_remplace_id == equipement.id
        titre = (f'Appareil remplacé : {piece.produit.nom}' if appareil
                 else f'Pièce remplacée : {piece.produit.nom} '
                      f'× {piece.quantite.normalize():f}')
        yield _ligne(
            'remplacement' if appareil else 'piece_remplacee',
            timezone.localtime(piece.date_creation).date(), titre,
            piece.ticket.reference, piece.get_destination_display(),
            piece.ticket_id)


def _lignes_dossiers(equipement):
    for dossier in WarrantyClaim.objects.filter(
            company=equipement.company, equipement=equipement):
        fournisseur = dossier.fournisseur_nom_cache
        yield _ligne(
            'dossier_fabricant',
            dossier.date_signalement
            or timezone.localtime(dossier.date_creation).date(),
            f'Dossier fabricant — {fournisseur}' if fournisseur
            else 'Dossier fabricant',
            dossier.rma_ref, dossier.get_statut_display(), dossier.id)


def historique_equipement(equipement, user):
    """Les lignes, de la plus récente à la plus ancienne."""
    tickets = _tickets(equipement, user)
    lignes = [*_lignes_tickets(equipement, tickets),
              *_lignes_pieces(equipement, tickets),
              *_lignes_dossiers(equipement)]
    return sorted(lignes, key=lambda li: li['date'], reverse=True)
