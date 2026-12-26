"""Ce qui arrive en trop à une réception (L5 Stock).

La confirmation n'entre que le reste dû ; le surplus compté est dit
(``trop_recu``) et ouvre une ligne « à vérifier » par ligne en trop, qu'un
responsable tranche : ``rendre`` (rien n'entre) ou ``garder`` (le surplus
entre, sans prix : le coût moyen ne lit que les quantités de la commande).
Aucun prix ne sort de ce module.
"""
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers

from core.champs_stricts import ChaineStricte

from .corps_achats import BcfRecevoirCorps
from .erreurs_achats import ConflitEtat, EtatIncompatible
from .models import (
    ContexteMouvement, MouvementStock, PointAVerifier, Produit, ReceptionFournisseur,
)
from .profil_article import poser_noms_courts
from .serializers import BonCommandeFournisseurSerializer, ReceptionFournisseurSerializer

GARDER = 'garder'
RENDRE = 'rendre'


class TropRecuLigneSerializer(serializers.Serializer):
    """Une ligne arrivée en trop (``contract_samples/envoi_fournisseur.json``)."""
    produit_id = serializers.IntegerField()
    nom = serializers.CharField()
    nom_court = serializers.CharField()
    attendu = serializers.IntegerField()
    compte = serializers.IntegerField()
    entre = serializers.IntegerField()
    en_trop = serializers.IntegerField()
    point_id = serializers.IntegerField()


def _surplus(ligne):
    """Compté moins réellement entré, pour une ligne confirmée d'un article stocké."""
    if ligne.produit_id is None or ligne.quantite_appliquee is None:
        return 0
    return max(int(ligne.quantite or 0) - ligne.quantite_appliquee, 0)


def enregistrer_confirmation(reception, recu_par, lignes, user):
    """Passe la réception à « confirmée » et ouvre un point par ligne en trop.
    Appelée DANS la transaction de ``confirm_reception_fournisseur``."""
    reception.statut = ReceptionFournisseur.Statut.CONFIRME
    reception.recu_par = recu_par
    reception.save(update_fields=['statut', 'recu_par'])
    for ligne in lignes:
        en_trop = _surplus(ligne)
        if not en_trop or ligne.ligne_commande.sans_stock:
            continue
        message = (f'{ligne.produit.nom} : {ligne.quantite} comptés pour '
                   f'{ligne.quantite_appliquee} attendus à la réception '
                   f'{reception.reference}. {en_trop} en trop, pas entrés.')
        PointAVerifier.objects.create(
            company=reception.company, type=PointAVerifier.Type.TROP_RECU,
            message=message[:300], produit=ligne.produit, quantite=en_trop,
            reception=reception, created_by=user)


def lignes_trop_recu(reception):
    """Le trop-reçu d'une réception confirmée ; liste vide s'il n'y en a pas."""
    if reception.statut != ReceptionFournisseur.Statut.CONFIRME:
        return []
    points = sorted(
        (p for p in reception.points_a_verifier.all() if p.type == PointAVerifier.Type.TROP_RECU),
        key=lambda p: p.pk)
    if not points:
        return []
    sortie = []
    for ligne in sorted(reception.lignes.all(), key=lambda lg: lg.pk):
        en_trop = _surplus(ligne)
        point = next((p for p in points if en_trop and p.produit_id == ligne.produit_id
                      and p.quantite == en_trop), None)
        if point is None:
            continue
        points.remove(point)
        sortie.append({
            'produit_id': ligne.produit_id, 'nom': ligne.produit.nom,
            'attendu': ligne.quantite_appliquee, 'compte': ligne.quantite,
            'entre': ligne.quantite_appliquee, 'en_trop': en_trop, 'point_id': point.pk})
    return poser_noms_courts(reception.company_id, sortie)


@extend_schema_serializer(component_name='ReceptionFournisseur')  # même composant publié
class ReceptionAvecTropRecuSerializer(ReceptionFournisseurSerializer):
    trop_recu = serializers.SerializerMethodField()

    class Meta(ReceptionFournisseurSerializer.Meta):
        fields = [*ReceptionFournisseurSerializer.Meta.fields, 'trop_recu']

    @extend_schema_field(TropRecuLigneSerializer(many=True))
    def get_trop_recu(self, reception):
        return lignes_trop_recu(reception)


@extend_schema_serializer(component_name='BcfRecevoirCorps')
class BcfRecevoirAvecNoteCorps(BcfRecevoirCorps):
    """Le corps de ``recevoir``, avec la note facultative de la réception."""
    note = ChaineStricte(required=False, allow_blank=True, allow_null=True, max_length=2000)


def note_reception(bon_commande, note, series_en_trop):
    """La note de la réception : son origine, la saisie, puis les numéros de
    série comptés en trop (non enregistrés : leurs unités ne sont pas entrées)."""
    lignes = [f'Réception par le BCF {bon_commande.reference}', (note or '').strip()]
    if series_en_trop:
        lignes.append('Numéros de série en trop, non enregistrés : ' + ', '.join(series_en_trop))
    return '\n'.join(ligne for ligne in lignes if ligne)


class ReceptionRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()


class BcfRecuSerializer(BonCommandeFournisseurSerializer):
    """La commande rendue par ``recevoir`` : ``trop_recu`` et ``reception``
    sont posés par la vue."""
    trop_recu = TropRecuLigneSerializer(many=True, read_only=True)
    reception = ReceptionRefSerializer(read_only=True)

    class Meta(BonCommandeFournisseurSerializer.Meta):
        fields = [*BonCommandeFournisseurSerializer.Meta.fields, 'trop_recu', 'reception']


def trancher(point, decision, user):
    """La décision sur un trop-reçu : ``garder`` ou ``rendre``.

    À appeler sur un point encore OUVERT (avant de poser ``regle_le``) ; la
    note du responsable reste à l'appelant. 400 sur ``decision``, 409 si le
    point est déjà réglé."""
    if decision not in (GARDER, RENDRE):
        raise serializers.ValidationError({'decision': 'Choisissez « garder » ou « rendre ».'})
    with transaction.atomic():
        reception = (ReceptionFournisseur.objects.select_for_update()
                     .filter(pk=point.reception_id, company=user.company).first())
        verrou = PointAVerifier.objects.select_for_update().get(
            pk=point.pk, company=user.company, type=PointAVerifier.Type.TROP_RECU)
        if verrou.regle_le is not None or verrou.decision:
            raise ConflitEtat('Ce trop-reçu est déjà réglé.')
        if reception is None or reception.statut != ReceptionFournisseur.Statut.CONFIRME:
            raise ConflitEtat('La réception n’est plus confirmée.')
        if decision == GARDER:
            _entrer(verrou, reception, user)
        verrou.decision = decision
        verrou.regle_le = timezone.now()
        verrou.regle_par = user
        verrou.save(update_fields=[
            'decision', 'regle_le', 'regle_par', 'mouvement', 'emplacement', 'updated_at'])
    point.refresh_from_db()
    return point


def _entrer(point, reception, user):
    """Le surplus gardé entre là où la réception est entrée : dépôt de la
    commande, sinon dépôt principal ; en livraison directe il repart au
    chantier. Sans coût unitaire : aucun prix n'est inventé."""
    from .services import (
        affecter_livraison_directe_chantier, credit_emplacement_destination,
        record_stock_movement,
    )
    company, bc = point.company, reception.bon_commande
    produit = Produit.objects.select_for_update().get(pk=point.produit_id, company=company)
    avant, qte = produit.quantite_stock, point.quantite
    mouvement = record_stock_movement(
        company=company, produit=produit, type_mouvement=MouvementStock.TypeMouvement.ENTREE,
        quantite=qte, quantite_avant=avant, quantite_apres=avant + qte,
        reference=reception.reference, created_by=user,
        note=f'Trop-reçu gardé à la réception {reception.reference} : {qte} en plus de la commande')
    chantier = bc.chantier_livraison if bc and bc.chantier_livraison_id else None
    destination = None if bc is None or chantier else bc.emplacement_destination
    credit_emplacement_destination(company, produit, destination, qte)
    point.mouvement = mouvement
    point.emplacement = destination
    _contexte(mouvement, produit, destination, chantier)
    if chantier is not None:
        affecter_livraison_directe_chantier(company, user, bc, produit, qte, reception.reference)


def _contexte(mouvement, produit, emplacement, installation):
    """Lieu, chantier et soldes par lieu juste après le mouvement."""
    from .services import stock_breakdown
    produit.refresh_from_db()
    lieux = [ligne for ligne in stock_breakdown(produit) if ligne['emplacement_id'] is not None]
    principal = None
    if emplacement is None and installation is None:
        principal = next((lg['emplacement_id'] for lg in lieux if lg['is_principal']), None)
    ContexteMouvement.objects.create(
        company=mouvement.company, mouvement=mouvement, installation=installation,
        emplacement_id=emplacement.pk if emplacement is not None else principal,
        soldes=[{'emplacement_id': lg['emplacement_id'], 'nom': lg['emplacement_nom'],
                 'quantite': lg['quantite']} for lg in lieux])


def cloturer_annulation(reception, user):
    """Réception annulée : ses points encore ouverts se ferment. Un surplus
    déjà GARDÉ est en stock et l'annulation ne le reprendrait pas : 409, on
    passe par un retour. À appeler DANS la transaction d'annulation."""
    points = list(PointAVerifier.objects.select_for_update().filter(
        company=reception.company, reception=reception, type=PointAVerifier.Type.TROP_RECU))
    if any(point.decision == GARDER for point in points):
        raise EtatIncompatible(
            'Un trop-reçu de cette réception a été gardé en stock : passez par un retour.')
    for point in points:
        if point.regle_le is None:
            point.regle_le = timezone.now()
            point.regle_par = user
            point.note_reglement = 'réception annulée'
            point.save(update_fields=['regle_le', 'regle_par', 'note_reglement', 'updated_at'])
