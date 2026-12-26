"""ASTK291 — corriger une réception encore en brouillon.

``PATCH`` avec ``lignes`` remplace tout le contenu, en une transaction et sous
verrou : même réception, photos gardées, l'ancien contenu n'est pas déduit du
reste attendu. Rien n'entre en stock ici. Aucun prix.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .abimes_reception import date_de_saisie, poser_abime, poser_detail
from .autres_reception import valider_autres
from .erreurs_achats import ConflitEtat
from .models import LigneReceptionFournisseur, ReceptionFournisseur


def verifier_reste(bcf_lignes, lignes, exclure_reception_id=None):
    """ASTK59 — plafond à la saisie : jamais plus que le reste dû NET des
    autres réceptions en brouillon (une sur-livraison SEULE reste acceptée, la
    confirmation la plafonne). 409 ; ``bcf_lignes`` = {id: ligne de commande}."""
    from .services import reste_du_net_ligne_bcf
    demande = {}
    for ligne in lignes:
        ligne_cmd = bcf_lignes.get(ligne['ligne_commande'].id)
        if ligne_cmd is None:
            raise ConflitEtat('Ligne de commande hors de ce bon de commande.')
        demande[ligne_cmd.id] = demande.get(ligne_cmd.id, 0) + ligne['quantite']
        reste = reste_du_net_ligne_bcf(ligne_cmd, exclure_reception_id=exclure_reception_id)
        reste_brut = max(ligne_cmd.quantite_restante, 0)
        if demande[ligne_cmd.id] > reste and (reste < reste_brut or reste <= 0):
            libelle = getattr(ligne_cmd.produit, 'nom', None) or ligne_cmd.designation or 'ligne'
            raise ConflitEtat(
                f'La quantité reçue pour « {libelle} » dépasse le reste '
                f'dû ({reste}, réceptions en brouillon déduites).')


def verrouiller_brouillon(reception, lu_le=None):
    """Verrouille la réception : 409 si elle n'est plus un brouillon, ou si
    elle a changé depuis ``lu_le`` (le ``modifiee_le`` lu par l'écran)."""
    verrou = ReceptionFournisseur.objects.select_for_update().get(
        pk=reception.pk, company=reception.company)
    if verrou.statut != ReceptionFournisseur.Statut.BROUILLON:
        raise ConflitEtat('Cette réception n’est plus un brouillon : non modifiable.')
    refuser_si_modifiee(verrou, lu_le)


def refuser_si_modifiee(verrou, lu_le):
    """409 si la réception, déjà verrouillée, a changé depuis ``lu_le``."""
    quand = date_de_saisie(verrou)
    if lu_le is not None and lu_le != quand:
        detail = getattr(verrou, 'detail', None)
        par = (detail and (detail.saisie or {}).get('par')) or getattr(
            verrou.created_by, 'username', 'un collègue')
        heure = timezone.localtime(quand).strftime('%d/%m à %H:%M')
        raise ConflitEtat(
            f'Réception modifiée entre-temps par {par} le {heure} : rien n’a '
            'été écrasé, rechargez-la.')


@transaction.atomic
def remplacer_contenu(reception, lignes, autres, numero_bon, user):
    """Remplace les lignes (``None`` = inchangées) et les articles non commandés
    (``None`` = inchangés) d'un brouillon déjà verrouillé."""
    if autres is not None:
        autres = valider_autres(reception.company, reception.bon_commande, autres)
    detail = poser_detail(reception, numero_bon, par=user, autres=autres)
    if lignes is None:
        return
    for saisie in lignes:
        manquants = [c for c in ('ligne_commande', 'quantite') if c not in saisie]
        if manquants:
            raise serializers.ValidationError(
                {'lignes': [{c: ['Ce champ est obligatoire.'] for c in manquants}]})
    bcf_lignes = {lg.id: lg for lg in reception.bon_commande.lignes.all()}
    verifier_reste(bcf_lignes, lignes, exclure_reception_id=reception.pk)
    anciennes = list(LigneReceptionFournisseur.objects.filter(
        reception=reception).order_by('pk'))
    for saisie in lignes:
        commande = bcf_lignes[saisie['ligne_commande'].id]
        ligne = next((lg for lg in anciennes if lg.ligne_commande_id == commande.id), None)
        if ligne is None:
            ligne = LigneReceptionFournisseur(reception=reception, ligne_commande=commande)
        else:
            anciennes.remove(ligne)
        ligne.produit = commande.produit
        ligne.quantite = saisie['quantite']
        for champ in ('numeros_serie', 'numero_lot', 'date_peremption'):
            setattr(ligne, champ, saisie.get(champ))
        ligne.save()
        poser_abime(ligne, saisie.get('abimes'), detail=detail)
    for ligne in anciennes:
        poser_abime(ligne, None, detail=detail)
        ligne.delete()
