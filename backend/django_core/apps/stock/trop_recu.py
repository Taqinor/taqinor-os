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

from core.champs_stricts import ChaineStricte, EntierStrict

from .abimes_reception import (
    AbimeSerializer, LigneAbimeeMixin, PhotoSerializer, abandonner_restes, abimes_de,
    clore_a_l_annulation, date_de_saisie, photo, photos_par_objet, poser_abimes_brouillon,
    poser_detail, presenter, recalculer_abandons,
)
from .autres_reception import (
    AutreArticleSerializer, autres_gardes, autres_saisis, lignes_autres, noms_des_autres,
    ouvrir_points_autres, valider_autres,
)
from .brouillon_reception import remplacer_contenu, verrouiller_brouillon
from .corps_achats import BcfRecevoirCorps, BcfRecevoirLigneCorps
from .envoi_fournisseur import BcfSuiviSerializer
from .erreurs_achats import ConflitEtat, EtatIncompatible, NumeroPrisAuStock
from .models import (
    AbimeReception, ContexteMouvement, DetailReception, MouvementStock, PointAVerifier,
    Produit, ReceptionFournisseur,
)
from .profil_article import noms_courts, poser_noms_courts
from .utils.params import ID_MAX
from .serializers import (
    LigneReceptionFournisseurSerializer, ReceptionFournisseurSerializer,
)
from .series_reception import (
    note_en_trop, numeros_hors_commande, refuser_deja_en_stock, refuser_repetitions,
    refuser_trop_de_numeros, saisies_gardees, series_en_trop,
)
from .services_verrous import verrouiller_commande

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
    ouvrir_points_autres(reception, user)
    abandonner_restes(reception, user)  # ASTK291 — avoir/remboursement


def lignes_trop_recu(reception, noms=None, courts=None):
    """Le trop-reçu d'une réception confirmée ; liste vide s'il n'y en a pas."""
    if reception.statut != ReceptionFournisseur.Statut.CONFIRME:
        return []
    points = _points_de(reception)
    if not points:
        return []
    sortie = [{
        'produit_id': ligne.produit_id, 'nom': ligne.produit.nom,
        'attendu': ligne.quantite_appliquee, 'compte': ligne.quantite,
        'entre': ligne.quantite_appliquee, 'en_trop': point.quantite, 'point_id': point.pk,
    } for ligne, point in _lignes_et_points(reception, points)]
    sortie += lignes_autres(reception, points, noms)
    if courts is None:
        return poser_noms_courts(reception.company_id, sortie)
    return [{**ligne, 'nom_court': courts.get(ligne['produit_id'], ligne['nom'])} for ligne in sortie]


def _points_de(reception):
    return sorted(
        (p for p in reception.points_a_verifier.all() if p.type == PointAVerifier.Type.TROP_RECU),
        key=lambda p: p.pk)


def _lignes_et_points(reception, points):
    """[(ligne en trop, son point)] ; les points reconnus sont retirés de
    ``points`` : il n'y reste que ceux des articles non commandés."""
    sortie = []
    for ligne in sorted(reception.lignes.all(), key=lambda lg: lg.pk):
        en_trop = _surplus(ligne)
        point = next((p for p in points if en_trop and p.produit_id == ligne.produit_id
                      and p.quantite == en_trop), None)
        if point is None:
            continue
        points.remove(point)
        sortie.append((ligne, point))
    return sortie


def _numeros_du_surplus(point, reception):
    """Les numéros de série saisis pour ce surplus, au plus un par unité."""
    for ligne, candidat in _lignes_et_points(reception, _points_de(reception)):
        if candidat.pk == point.pk:
            return series_en_trop(reception).get(ligne.pk, [])[-point.quantite:]
    return numeros_hors_commande(reception, point.produit_id)


@extend_schema_serializer(component_name='LigneReceptionFournisseur')
class LigneReceptionAbimeeSerializer(LigneAbimeeMixin, LigneReceptionFournisseurSerializer):
    class Meta(LigneReceptionFournisseurSerializer.Meta):
        fields = [*LigneReceptionFournisseurSerializer.Meta.fields, 'abimes']

    def validate(self, attrs):
        partiel = self.root.partial
        if partiel and 'quantite' not in attrs:
            return attrs
        # Trop de numéros : refusé plus haut, en disant l'article et le numéro.
        numeros = attrs.pop('numeros_serie', None)
        attrs = super().validate(attrs)
        return attrs if numeros is None else {**attrs, 'numeros_serie': numeros}


def _lot_de_page(receptions):
    """Photos et noms de toute une page, lus une fois (requêtes constantes)."""
    if not receptions:
        return None
    company = receptions[0].company
    abimes = [a.pk for r in receptions for a in abimes_de(r)]
    details = [r.detail.pk for r in receptions if getattr(r, 'detail', None)]
    return {
        'abimes': photos_par_objet(company, AbimeReception, abimes),
        'bon': photos_par_objet(company, DetailReception, details),
        'noms': noms_des_autres(company, receptions),
        'courts': noms_courts(company, {
            *(lg.produit_id for r in receptions for lg in r.lignes.all() if _surplus(lg)),
            *(a['produit'] for r in receptions for a in autres_saisis(r))}),
    }


@extend_schema_serializer(component_name='ReceptionFournisseur')  # même composant publié
class ReceptionAvecTropRecuSerializer(ReceptionFournisseurSerializer):
    lignes = LigneReceptionAbimeeSerializer(many=True)
    trop_recu = serializers.SerializerMethodField()
    numero_bon = ChaineStricte(
        source='detail.numero_bon', required=False, allow_blank=True, max_length=80)
    abimes = serializers.SerializerMethodField()
    photos_bon = serializers.SerializerMethodField()
    modifiee_le = serializers.SerializerMethodField()
    modifiee_le_lu = serializers.DateTimeField(write_only=True, required=False)
    autres = AutreArticleSerializer(many=True, required=False)

    class Meta(ReceptionFournisseurSerializer.Meta):
        fields = [*ReceptionFournisseurSerializer.Meta.fields, 'trop_recu',
                  'numero_bon', 'abimes', 'photos_bon', 'modifiee_le', 'modifiee_le_lu',
                  'autres']

    def to_representation(self, reception):
        page = self.parent
        if (isinstance(page, serializers.ListSerializer) and page is self.root
                and 'lot' not in self.context):
            self.context['lot'] = _lot_de_page(list(page.instance))
        sortie = super().to_representation(reception)
        sortie['numero_bon'] = sortie.get('numero_bon') or ''
        return sortie

    def validate_lignes(self, value):
        return value  # vide accepté si `autres` ne l'est pas : voir `validate`

    def validate(self, attrs):
        attrs = super().validate(attrs)
        lignes, autres = attrs.get('lignes'), attrs.get('autres')
        if lignes is None and autres is None:
            return attrs
        if self.instance is not None:  # ce qui n'est pas envoyé reste
            lignes = self.instance.lignes.all() if lignes is None else lignes
            autres = autres_gardes(self.instance) if autres is None else autres
        if not lignes and not autres:
            if self.instance is not None:  # rien d'écrit et rien d'envoyé
                raise ConflitEtat('Au moins une ligne est requise.')
            raise serializers.ValidationError({'lignes': ['Au moins une ligne est requise.']})
        return attrs

    def create(self, validated_data):
        numero_bon = validated_data.pop('detail', {}).get('numero_bon')
        validated_data.pop('modifiee_le_lu', None)
        autres = validated_data.pop('autres', [])
        lignes = validated_data['lignes']
        refuser_trop_de_numeros(lignes)
        with transaction.atomic():
            commande = verrouiller_commande(validated_data['bon_commande'].pk)
            if commande.statut == commande.Statut.ANNULE:  # entre-temps
                raise ConflitEtat('Ce bon de commande est annulé.')
            reception = super().create(validated_data)
            autres = valider_autres(reception.company, reception.bon_commande, autres)
            poser_abimes_brouillon(reception, lignes, numero_bon)
            poser_detail(reception, autres=autres)
            refuser_repetitions(saisies_gardees(reception))
        return reception

    def update(self, reception, validated_data):
        """``lignes`` remplace TOUT le contenu d'un brouillon, sous verrou."""
        numero_bon = validated_data.pop('detail', {}).get('numero_bon')
        lu_le = validated_data.pop('modifiee_le_lu', None)
        lignes = validated_data.pop('lignes', None)
        autres = validated_data.pop('autres', None)
        bon = validated_data.get('bon_commande')
        if bon is not None and bon.pk != reception.bon_commande_id:
            raise ConflitEtat('Le bon de commande d’une réception ne change pas.')
        refuser_trop_de_numeros(lignes)
        with transaction.atomic():
            verrouiller_commande(reception.bon_commande_id)
            verrouiller_brouillon(reception, lu_le)
            reception = super().update(reception, validated_data)
            remplacer_contenu(reception, lignes, autres, numero_bon,
                              self.context['request'].user)
            refuser_repetitions(saisies_gardees(reception))
        return reception

    @extend_schema_field(AbimeSerializer(many=True))
    def get_abimes(self, reception):
        lot = self.context.get('lot')
        return presenter(
            abimes_de(reception), reception.company, lot and lot['abimes'])

    @extend_schema_field(PhotoSerializer(many=True))
    def get_photos_bon(self, reception):
        lot = self.context.get('lot')
        # Seul, on relit le détail : il a pu naître après le chargement.
        detail = (getattr(reception, 'detail', None) if lot else
                  DetailReception.objects.filter(reception=reception).first())
        if detail is None:
            return []
        pieces = lot['bon'] if lot else photos_par_objet(
            reception.company, DetailReception, [detail.pk])
        return [photo(reception.pk, p) for p in pieces.get(detail.pk, [])]

    @extend_schema_field(serializers.DateTimeField())
    def get_modifiee_le(self, reception):
        return timezone.localtime(date_de_saisie(reception)).isoformat()

    @extend_schema_field(TropRecuLigneSerializer(many=True))
    def get_trop_recu(self, reception):
        lot = self.context.get('lot') or {}
        return lignes_trop_recu(reception, lot.get('noms'), lot.get('courts'))


@extend_schema_serializer(component_name='BcfRecevoirCorps')
class BcfRecevoirAvecNoteCorps(BcfRecevoirCorps):
    """Le corps de ``recevoir`` : note et numéro du bon de livraison facultatifs."""
    note = ChaineStricte(required=False, allow_blank=True, allow_null=True, max_length=2000)
    numero_bon = ChaineStricte(required=False, allow_blank=True, max_length=80)
    # Le brouillon de cette commande que la réception remplace (et annule).
    brouillon = EntierStrict(required=False, allow_null=True, min_value=1, max_value=ID_MAX)
    # Le `modifiee_le` de ce brouillon, tel que lu par l'écran (409 s'il a changé).
    modifiee_le_lu = serializers.DateTimeField(required=False, allow_null=True)
    # « Autre chose est arrivé » : articles hors commande, rien n'entre.
    autres = AutreArticleSerializer(many=True, required=False)
    # Vide quand la livraison ne contient QUE autre chose.
    receptions = serializers.ListField(child=BcfRecevoirLigneCorps())

    def validate(self, attrs):
        if not attrs['receptions'] and not attrs.get('autres'):
            raise serializers.ValidationError(
                {'receptions': ['Indiquez au moins un article reçu.']})
        return super().validate(attrs)


def note_reception(bon_commande, saisie):
    """La note de la réception : son origine, la saisie, puis les numéros de
    série comptés en trop (non enregistrés : leurs unités ne sont pas entrées)."""
    lignes = [f'Réception par le BCF {bon_commande.reference}', (saisie.get('note') or '').strip()]
    series_en_trop = [n for rec in saisie['receptions'] for n in rec.get('series_en_trop') or []]
    if series_en_trop:
        lignes.append(note_en_trop(series_en_trop))
    return '\n'.join(ligne for ligne in lignes if ligne)


class ReceptionRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()


@extend_schema_serializer(component_name='BcfRecu')
class BcfRecuSerializer(BcfSuiviSerializer):
    """La commande rendue par ``recevoir`` : ``trop_recu`` et ``reception``
    sont posés par la vue."""
    trop_recu = TropRecuLigneSerializer(many=True, read_only=True)
    reception = ReceptionRefSerializer(read_only=True)
    abimes = serializers.SerializerMethodField()
    brouillon_annule = serializers.SerializerMethodField()

    class Meta(BcfSuiviSerializer.Meta):
        fields = [*BcfSuiviSerializer.Meta.fields, 'trop_recu', 'reception',
                  'abimes', 'brouillon_annule']

    @extend_schema_field(serializers.BooleanField())
    def get_brouillon_annule(self, bon_commande):
        return getattr(bon_commande.reception, 'brouillon_annule', False)

    @extend_schema_field(AbimeSerializer(many=True))
    def get_abimes(self, bon_commande):
        reception = bon_commande.reception
        return presenter(abimes_de(reception), reception.company)


def trancher(point, decision, user):
    """La décision sur un trop-reçu : ``garder`` ou ``rendre``.

    À appeler sur un point encore OUVERT (avant de poser ``regle_le``) ; la
    note du responsable reste à l'appelant. 400 sur ``decision``, 409 si le
    point est déjà réglé."""
    if decision not in (GARDER, RENDRE):
        raise serializers.ValidationError({'decision': 'Choisissez « garder » ou « rendre ».'})
    with transaction.atomic():
        if point.reception_id:
            verrouiller_commande(point.reception.bon_commande_id)
        reception = (ReceptionFournisseur.objects.select_for_update()
                     .filter(pk=point.reception_id, company=user.company).first())
        verrou = PointAVerifier.objects.select_for_update().get(
            pk=point.pk, company=user.company, type=PointAVerifier.Type.TROP_RECU)
        if verrou.regle_le is not None or verrou.decision:
            raise ConflitEtat('Ce trop-reçu est déjà réglé.')
        if reception is None or reception.statut != ReceptionFournisseur.Statut.CONFIRME:
            raise ConflitEtat('La réception n’est plus confirmée.')
        if decision == GARDER:
            try:
                _entrer(verrou, reception, user)
            except EtatIncompatible as exc:  # numéro de série déjà en stock
                vise = getattr(exc, 'vise', None)
                raise (NumeroPrisAuStock(str(exc), **vise) if vise else ConflitEtat(str(exc))) from exc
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
    from apps.installations.series_reception import enregistrer_series
    company, bc = point.company, reception.bon_commande
    produit = Produit.objects.select_for_update().get(pk=point.produit_id, company=company)
    numeros = _numeros_du_surplus(point, reception)
    refuser_deja_en_stock(company, produit.pk, numeros)
    avant, qte = produit.quantite_stock, point.quantite
    mouvement = record_stock_movement(
        company=company, produit=produit, type_mouvement=MouvementStock.TypeMouvement.ENTREE,
        quantite=qte, quantite_avant=avant, quantite_apres=avant + qte,
        reference=reception.reference, created_by=user,
        note=f'Trop-reçu gardé à la réception {reception.reference} : {qte} en plus de la commande')
    chantier = bc.chantier_livraison if bc and bc.chantier_livraison_id else None
    destination = None if bc is None or chantier else bc.emplacement_destination
    credit_emplacement_destination(company, produit, destination, qte)
    enregistrer_series(
        company=company, user=user, produit_id=produit.pk, numeros=numeros,
        reference=reception.reference, chantier_id=chantier and chantier.pk,
        emplacement=destination)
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
    clore_a_l_annulation(reception, user)  # ASTK291
    recalculer_abandons(reception, user)
