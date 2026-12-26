"""ASTK291 — l'abîmé d'une livraison : seul le bon état entre en stock.

Un article abîmé est noté sur sa ligne de réception (suite donnée, attente
envers le fournisseur) et ne produit aucun mouvement. « avoir » ou
« remboursement » : la quantité n'est plus attendue (``ResteAbandonne``) ;
« remplacement » ou « à décider » : elle reste en route. Aucun prix ne sort
de ce module.
"""
from django.contrib.contenttypes.models import ContentType
from django.db import transaction
from django.utils import timezone
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

from apps.records.models import Attachment
from core.refus_numero import NumeroRefuse

from .corps_achats import AbimesCorps
from .autres_reception import valider_autres
from .erreurs_achats import ConflitEtat, EtatIncompatible
from .models import (
    AbimeReception, BonCommandeFournisseur, DetailReception,
    LigneBonCommandeFournisseur, ReceptionFournisseur, ResteAbandonne,
)
from .services_verrous import verrouiller_commande
from .series_reception import refuser_repetitions, saisies_recues

ANNULATION = 'réception annulée'
_URL_PHOTO = '/api/django/stock/receptions-fournisseur/{}/photos/{}/fichier/'


# ── Formes publiées (schéma) ─────────────────────────────────────────────────

@extend_schema_serializer(component_name='PhotoReception')
class PhotoSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    url = serializers.CharField()


class AbimeSerializer(serializers.Serializer):
    """Un article abîmé (``contract_samples/reception_abimes.json``)."""
    id = serializers.IntegerField()
    ligne_reception = serializers.IntegerField()
    produit_id = serializers.IntegerField(allow_null=True)
    nom = serializers.CharField()
    quantite = serializers.IntegerField()
    suite = serializers.ChoiceField(choices=AbimeReception.Suite.choices)
    attente = serializers.ChoiceField(choices=AbimeReception.Attente.choices)
    numeros_serie = serializers.ListField(child=serializers.CharField())
    note = serializers.CharField(allow_blank=True)
    photos = PhotoSerializer(many=True)
    ouvert = serializers.BooleanField()
    regle_le = serializers.DateTimeField(allow_null=True)
    regle_par = serializers.CharField(allow_null=True)


class BonCommandeRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()


class ReclamationSerializer(AbimeSerializer):
    bon_commande = BonCommandeRefSerializer()
    fournisseur = serializers.CharField(allow_null=True)
    jours = serializers.IntegerField()


# ── Lecture ──────────────────────────────────────────────────────────────────

def photos_par_objet(company, modele, ids):
    """``{object_id: [pièces jointes]}`` d'une société, en une requête."""
    out = {}
    if not ids:
        return out
    pieces = Attachment.objects.filter(
        company=company, object_id__in=ids,
        content_type=ContentType.objects.get_for_model(modele)).order_by('pk')
    for piece in pieces:
        out.setdefault(piece.object_id, []).append(piece)
    return out


def photo(reception_id, piece):
    return {'id': piece.pk, 'url': _URL_PHOTO.format(reception_id, piece.pk)}


def abimes_de(reception):
    """Les abîmés d'une réception, dans l'ordre de saisie."""
    return sorted(
        (abime for ligne in reception.lignes.all() for abime in ligne.abimes.all()),
        key=lambda a: a.pk)


def presenter(abimes, company, pieces=None):
    """La forme ABIME de chaque article abîmé (photos lues en une requête, ou
    ``pieces`` déjà lues pour toute une page)."""
    if pieces is None:
        pieces = photos_par_objet(company, AbimeReception, [a.pk for a in abimes])
    return [_presenter_un(a, pieces.get(a.pk, [])) for a in abimes]


def _presenter_un(abime, pieces):
    ligne = abime.ligne_reception
    if ligne.produit_id:
        nom = ligne.produit.nom
    else:
        nom = getattr(ligne.ligne_commande, 'designation', '') or ''
    regle_le = abime.regle_le
    return {
        'id': abime.pk, 'ligne_reception': ligne.pk, 'produit_id': ligne.produit_id,
        'nom': nom, 'quantite': abime.quantite, 'suite': abime.suite,
        'attente': abime.attente, 'numeros_serie': abime.numeros_serie or [],
        'note': abime.note,
        'photos': [photo(ligne.reception_id, p) for p in pieces],
        'ouvert': abime.ouvert,
        'regle_le': timezone.localtime(regle_le).isoformat() if regle_le else None,
        'regle_par': abime.regle_par.username if abime.regle_par_id else None,
    }


def presenter_reclamations(abimes, company):
    """La liste des réclamations : ABIME + commande, fournisseur, ancienneté."""
    aujourdhui = timezone.localdate()
    sortie = presenter(abimes, company)
    for ligne, abime in zip(sortie, abimes):
        reception = abime.ligne_reception.reception
        bc = reception.bon_commande
        depuis = reception.date_reception or timezone.localdate(abime.created_at)
        ligne['bon_commande'] = {'id': bc.pk, 'reference': bc.reference}
        ligne['fournisseur'] = bc.fournisseur.nom if bc.fournisseur_id else None
        ligne['jours'] = max((aujourdhui - depuis).days, 0)
    return sortie


# ── Écriture ─────────────────────────────────────────────────────────────────

def date_de_saisie(reception):
    """``modifiee_le`` servi : la dernière saisie de la réception."""
    detail = getattr(reception, 'detail', None)
    return (detail and detail.modifiee_le) or reception.date_mise_a_jour


def poser_detail(reception, numero_bon=None, par=None, autres=None):
    """Numéro du bon de livraison, date et auteur de la dernière saisie, et
    articles non commandés (``None`` = inchangé)."""
    detail, _cree = DetailReception.objects.get_or_create(
        reception=reception, defaults={'company': reception.company})
    detail.modifiee_le = timezone.now()
    champs = ['modifiee_le', 'updated_at']
    if numero_bon is not None:
        detail.numero_bon = numero_bon.strip()
        champs.append('numero_bon')
    if par is not None:
        detail.saisie = {**(detail.saisie or {}), 'par': par.get_full_name() or par.username}
        champs.append('saisie')
    if autres is not None:
        detail.saisie = {**(detail.saisie or {}), 'autres': autres}
        champs.append('saisie')
    detail.save(update_fields=champs)
    reception.detail = detail
    return detail


def _series(numeros):
    return [n.strip() for n in numeros or [] if n and n.strip()]


def poser_abime(ligne_reception, saisie, detail=None):
    """Pose, corrige ou retire (``saisie`` vide) l'abîmé d'une ligne. La ligne
    est mise à jour sur place : les photos déjà jointes restent attachées ;
    celles d'un abîmé retiré passent en photos du bon (``detail``)."""
    existant = AbimeReception.objects.filter(ligne_reception=ligne_reception).first()
    if not saisie:
        if existant is not None:
            detail = detail or poser_detail(ligne_reception.reception)
            Attachment.objects.filter(
                company=existant.company, object_id=existant.pk,
                content_type=ContentType.objects.get_for_model(AbimeReception),
            ).update(content_type=ContentType.objects.get_for_model(DetailReception),
                     object_id=detail.pk)
            existant.delete()
        return None
    numeros = _series(saisie.get('numeros_serie'))
    _verifier_series(ligne_reception, saisie['quantite'], numeros)
    abime = existant or AbimeReception(
        company=ligne_reception.reception.company, ligne_reception=ligne_reception)
    abime.quantite = saisie['quantite']
    abime.suite = saisie['suite']
    abime.attente = saisie['attente']
    abime.numeros_serie = numeros
    abime.note = (saisie.get('note') or '').strip()
    abime.save()
    return abime


def _verifier_series(ligne_reception, quantite, numeros):
    """Jamais plus de numéros que d'abîmés, ni un numéro à la fois bon et abîmé."""
    from .services import motif_series_en_trop
    motif = motif_series_en_trop(len(numeros), quantite)
    doubles = sorted(set(numeros) & set(_series(ligne_reception.numeros_serie)))
    if motif:
        raise NumeroRefuse('abimes', motif, ligne_reception.produit_id, numeros[quantite])
    if doubles:
        motif = 'N° de série à la fois en bon état et abîmé : ' + ', '.join(doubles) + '.'
        raise NumeroRefuse('abimes', motif, ligne_reception.produit_id, doubles[0])


def enregistrer_a_la_reception(reception, saisie):
    """``recevoir`` : numéro du bon, abîmés et brouillon remplacé, avant la
    confirmation et dans la même transaction."""
    autres = valider_autres(
        reception.company, reception.bon_commande, saisie.get('autres') or [])
    detail = poser_detail(reception, saisie.get('numero_bon'),
                          par=reception.created_by, autres=autres)
    lignes = list(reception.lignes.order_by('pk'))
    en_trop = {}
    for rec in saisie['receptions']:
        if not rec.get('abimes') and not rec.get('series_en_trop'):
            continue
        ligne = next(lg for lg in lignes if lg.ligne_commande_id == rec['ligne'])
        lignes.remove(ligne)
        poser_abime(ligne, rec.get('abimes'), detail=detail)
        en_trop[str(ligne.pk)] = _series(rec.get('series_en_trop'))
    detail.saisie = {**detail.saisie, 'series_en_trop': en_trop}
    detail.save(update_fields=['saisie', 'updated_at'])
    refuser_repetitions(saisies_recues(reception.bon_commande, saisie))
    if saisie.get('brouillon'):
        remplacer_brouillon(
            reception, detail, saisie['brouillon'], saisie.get('modifiee_le_lu'))


def remplacer_brouillon(reception, detail, brouillon_id, lu_le=None):
    """Le brouillon que cette réception remplace est annulé (sinon son stock
    pourrait entrer une seconde fois) ; ses photos la suivent.

    404 s'il est inconnu de la société, 409 s'il n'est pas un brouillon de
    cette commande ou s'il a changé depuis ``lu_le`` ; rien n'est alors reçu."""
    from .brouillon_reception import refuser_si_modifiee
    from .services import annuler_reception_brouillon
    brouillon = get_object_or_404(
        ReceptionFournisseur.objects.select_for_update(),
        pk=brouillon_id, company=reception.company)
    if (brouillon.bon_commande_id != reception.bon_commande_id
            or brouillon.statut != ReceptionFournisseur.Statut.BROUILLON):
        raise EtatIncompatible('Ce brouillon n’est plus un brouillon de cette commande.')
    refuser_si_modifiee(brouillon, lu_le)
    annuler_reception_brouillon(brouillon)
    _reprendre_photos(brouillon, reception, detail)
    clore_a_l_annulation(brouillon, reception.created_by)
    reception.brouillon_annule = True


def _reprendre_photos(brouillon, reception, detail):
    """Photos du bon → bon de la nouvelle réception ; photos d'un abîmé →
    abîmé de la même ligne de commande, à défaut le bon (jamais perdues)."""
    company = reception.company
    type_abime = ContentType.objects.get_for_model(AbimeReception)
    type_detail = ContentType.objects.get_for_model(DetailReception)
    Attachment.objects.filter(
        company=company, content_type=type_detail,
        object_id__in=DetailReception.objects.filter(
            company=company, reception=brouillon).values('pk'),
    ).update(object_id=detail.pk)
    nouveaux = {a.ligne_reception.ligne_commande_id: a.pk
                for a in AbimeReception.objects.select_related('ligne_reception').filter(
                    company=company, ligne_reception__reception=reception)}
    anciens = AbimeReception.objects.select_related('ligne_reception').filter(
        company=company, ligne_reception__reception=brouillon)
    for ancien in anciens:
        cible = nouveaux.get(ancien.ligne_reception.ligne_commande_id)
        Attachment.objects.filter(
            company=company, content_type=type_abime, object_id=ancien.pk,
        ).update(content_type=type_abime if cible else type_detail,
                 object_id=cible or detail.pk)


# ── Ce qui n'est plus attendu ────────────────────────────────────────────────

def ajuster_abandon(abime, user):
    """Aligne le reste abandonné sur l'attente de l'abîmé."""
    ResteAbandonne.objects.filter(company=abime.company, abime=abime).delete()
    ligne_id = abime.ligne_reception.ligne_commande_id
    if abime.attente not in AbimeReception.SANS_NOUVELLE_LIVRAISON or not ligne_id:
        return
    ligne = LigneBonCommandeFournisseur.objects.select_for_update().get(
        pk=ligne_id, bon_commande__company=abime.company)
    quantite = min(abime.quantite, ligne.quantite_restante)
    if quantite > 0:
        ResteAbandonne.objects.create(
            company=abime.company, ligne_commande=ligne, abime=abime,
            quantite=quantite, par=user,
            motif=f'Abîmé à la réception : {abime.get_attente_display().lower()}')


def abandonner_restes(reception, user):
    """À la confirmation (bon état déjà entré) : retire des attentes ce qui
    sera réglé par un avoir ou un remboursement."""
    abimes = AbimeReception.objects.select_related('ligne_reception').filter(
        company=reception.company, ligne_reception__reception=reception,
        regle_le__isnull=True)
    for abime in abimes:
        ajuster_abandon(abime, user)


def recaler_statut(bon_commande_id, company):
    """Reçue quand plus rien n'est attendu, sinon de nouveau envoyée."""
    bc = BonCommandeFournisseur.objects.select_for_update().get(
        pk=bon_commande_id, company=company)
    statuts = BonCommandeFournisseur.Statut
    if bc.statut not in (statuts.ENVOYE, statuts.RECU):
        return
    voulu = statuts.RECU if bc.est_entierement_recu else statuts.ENVOYE
    if voulu != bc.statut:
        bc.statut = voulu
        bc.save(update_fields=['statut'])


@transaction.atomic
def clore_a_l_annulation(reception, user):
    """Réception annulée : ses abîmés se ferment, leurs abandons disparaissent."""
    verrouiller_commande(reception.bon_commande_id)
    ResteAbandonne.objects.filter(
        company=reception.company,
        abime__ligne_reception__reception=reception).delete()
    AbimeReception.objects.filter(
        company=reception.company, ligne_reception__reception=reception,
        regle_le__isnull=True,
    ).update(regle_le=timezone.now(), regle_par=user, note_reglement=ANNULATION,
             updated_at=timezone.now())


def recalculer_abandons(reception, user):
    """Une réception confirmée vient d'être annulée : ce qu'elle avait apporté
    n'est plus là, mais un avoir ou un remboursement déjà accordé sur une autre
    réception de la commande continue de solder sa quantité."""
    soldes = AbimeReception.objects.select_related('ligne_reception').filter(
        company=reception.company, attente__in=AbimeReception.SANS_NOUVELLE_LIVRAISON,
        ligne_reception__reception__bon_commande_id=reception.bon_commande_id,
        ligne_reception__reception__statut=ReceptionFournisseur.Statut.CONFIRME,
    ).order_by('pk')
    for abime in soldes:
        if not ResteAbandonne.objects.filter(
                company=abime.company, abime=abime, quantite=abime.quantite).exists():
            ajuster_abandon(abime, user)
    recaler_statut(reception.bon_commande_id, reception.company)


def refuser_facture_sans_bon(reception):
    """Tout est abîmé ou hors commande : rien n'est entré, rien à facturer (409)."""
    lignes = reception.lignes.all()
    if (abimes_de(reception) or not lignes) and not any(lg.quantite_appliquee for lg in lignes):
        raise EtatIncompatible(
            f'Rien à facturer : aucun article en bon état à la réception {reception.reference}.')


@transaction.atomic
def regler(abime, user, attente=None, note=None, clore=False):
    """Change l'attente envers le fournisseur et/ou clôt la réclamation."""
    verrouiller_commande(abime.ligne_reception.reception.bon_commande_id)
    reception = ReceptionFournisseur.objects.select_for_update().get(
        pk=abime.ligne_reception.reception_id, company=user.company)
    verrou = AbimeReception.objects.select_for_update().get(pk=abime.pk, company=user.company)
    if not verrou.ouvert:
        raise ConflitEtat('Cette réclamation est déjà close.')
    if reception.statut != ReceptionFournisseur.Statut.CONFIRME:
        raise ConflitEtat('La réception n’est pas confirmée.')
    if note is not None:
        verrou.note_reglement = note.strip()
    if attente and attente != verrou.attente:
        verrou.attente = attente
        ajuster_abandon(verrou, user)
        recaler_statut(reception.bon_commande_id, user.company)
    if clore:
        verrou.regle_le, verrou.regle_par = timezone.now(), user
    verrou.save(update_fields=[
        'attente', 'note_reglement', 'regle_le', 'regle_par', 'updated_at'])


# ── Brouillon de réception ───────────────────────────────────────────────────

class LigneAbimeeMixin(serializers.Serializer):
    """``abimes`` sur une ligne de brouillon : même forme qu'à ``recevoir``.
    Une ligne peut n'avoir que de l'abîmé (0 bon)."""
    abimes = AbimesCorps(required=False, allow_null=True, write_only=True)

    def to_internal_value(self, data):
        # Refus dès la lecture du champ (400 prime sur une ligne inconnue).
        if (hasattr(data, 'get') and str(data.get('quantite')) == '0'
                and not data.get('abimes')):
            raise serializers.ValidationError(
                {'quantite': ['La quantité doit être positive.']})
        return super().to_internal_value(data)

    def validate_quantite(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError('La quantité doit être positive.')
        return value


def poser_abimes_brouillon(reception, lignes, numero_bon):
    """Écrit les abîmés saisis sur un brouillon à sa création."""
    restantes = list(reception.lignes.order_by('pk'))
    for saisie in lignes:
        commande = saisie.get('ligne_commande')
        ligne = next(lg for lg in restantes if lg.ligne_commande_id == commande.pk)
        restantes.remove(ligne)
        if 'abimes' in saisie:
            poser_abime(ligne, saisie['abimes'])
    poser_detail(reception, numero_bon, par=reception.created_by)
