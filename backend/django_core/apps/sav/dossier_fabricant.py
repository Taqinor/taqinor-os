"""XS-F10 / D4 — le dossier de retour au fabricant d'une réclamation garantie.

Tout est DÉDUIT de la réclamation (dates, statut) : six étapes, pièces
attendues, qui doit agir, échéances. Les délais viennent uniquement du réglage
par marque (``SavSlaSettings.delais_garantie_marques``, rempli par la société
d'après les papiers de son distributeur) : réglage vide = aucune date.

Fichier à part : ``views.py`` dépasse 2 000 lignes et ne grossit plus.
"""
import unicodedata
from datetime import date, timedelta

from django.utils import timezone
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, extend_schema_field, inline_serializer,
)
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response

from authentication.permissions import LectureDuModule
from core.conflit_etat import ConflitEtat
from core.parseurs import PARSEURS_JSON

from . import activity
from .champs_corps import sans_substituts
from .droits_sav import EcritureBureauSav
from .models import Equipement, SavSlaSettings, Ticket, WarrantyClaim
from .query_params import ENTIER_ID, entier_param
from .regles_vues import retours_lisibles
from .validations_releve import exiger_objet

RAPPEL = 'Accord du fabricant avant de remplacer.'
A_REGLER = 'Délai à régler avec votre distributeur'
CLES_DELAI = ('declarer_jours', 'renvoyer_jours')
JOURS_MAX = 3650
#: Geste noté à la main → (champ de la réclamation, libellé).
GESTES = {
    'accord': ('accord_recu_le', 'Accord reçu'),
    'piece': ('piece_recue_le', 'Pièce reçue'),
    'renvoyee': ('ancienne_piece_renvoyee_le', 'Ancienne pièce renvoyée'),
}
_CLOS = (WarrantyClaim.Statut.RESOLU, WarrantyClaim.Statut.REFUSE)


def cle_marque(nom):
    """Marque comparée sans casse ni accents."""
    brut = unicodedata.normalize('NFKD', str(nom or ''))
    return ''.join(c for c in brut if not unicodedata.combining(c)).casefold().strip()


def valider_delais_marques(valeur):
    """``{marque: {declarer_jours, renvoyer_jours}}`` : entiers 1 à 3650 ou
    vide ; toute autre forme est refusée."""
    if valeur is None:
        return None
    if not isinstance(valeur, dict):
        raise serializers.ValidationError('Un réglage par marque est attendu.')
    valeur = sans_substituts(valeur)
    propre, vues = {}, set()
    for marque, delais in valeur.items():
        cle = cle_marque(marque)
        if not cle or cle in vues or len(marque) > 100 or '\x00' in marque:
            # Nom de clé : inexprimable au schéma 3.0, donc 409 (ENF11).
            raise ConflitEtat({'delais_garantie_marques': [
                f'Marque refusée : « {marque} ».']})
        vues.add(cle)
        if not isinstance(delais, dict) or set(delais) - set(CLES_DELAI):
            raise serializers.ValidationError(f'{marque} : réglage inconnu.')
        for jours in delais.values():
            if jours is not None and (
                    type(jours) is not int or not 1 <= jours <= JOURS_MAX):
                raise serializers.ValidationError(
                    f'{marque} : un nombre de jours entre 1 et {JOURS_MAX}, ou vide.')
        propre[marque.strip()] = delais
    return propre


@extend_schema_field({
    'type': 'object', 'nullable': True, 'additionalProperties': {
        'type': 'object', 'additionalProperties': False, 'properties': {
            cle: {'type': 'integer', 'nullable': True, 'minimum': 1,
                  'maximum': JOURS_MAX} for cle in CLES_DELAI}}})
class DelaisMarquesField(serializers.JSONField):
    def to_internal_value(self, data):
        return valider_delais_marques(data)


def delais_par_marque(company):
    reglages = SavSlaSettings.objects.filter(company=company).first()
    brut = getattr(reglages, 'delais_garantie_marques', None) or {}
    return {cle_marque(m): d for m, d in brut.items() if isinstance(d, dict)}


def _envoye(claim):
    return bool(claim.date_envoi_fournisseur) or claim.statut in (
        WarrantyClaim.Statut.ENVOYE, WarrantyClaim.Statut.EN_ATTENTE)


def _etapes(claim):
    clos = claim.statut in _CLOS
    lignes = [
        ('prepare', 'Préparé', True, claim.date_signalement),
        ('envoye', 'Envoyé', _envoye(claim), claim.date_envoi_fournisseur),
        *[(cle, libelle, bool(getattr(claim, champ)), getattr(claim, champ))
          for cle, (champ, libelle) in GESTES.items()],
        ('clos', 'Clos', clos, claim.date_resolution if clos else None),
    ]
    return [{'cle': c, 'libelle': lib, 'fait': fait, 'date': jour}
            for c, lib, fait, jour in lignes]


def _pieces(claim):
    """Pièces attendues ; le numéro de série est LU sur l'équipement."""
    dossier = claim.pieces_dossier or {}
    serie = (claim.equipement.numero_serie or '').strip()
    code = str(dossier.get('code_erreur') or '').strip()
    lignes = (
        ('numero_serie', 'Numéro de série', bool(serie), serie, 'le numéro de série'),
        ('facture', "Facture d'achat", bool(dossier.get('facture')), '',
         "la facture d'achat"),
        ('photos', "Photos de l'étiquette et de l'écran d'erreur",
         bool(dossier.get('photos')), '', 'les photos'),
        ('code_erreur', "Code d'erreur", bool(code), code, "le code d'erreur"),
    )
    return [{'cle': c, 'libelle': lib, 'fourni': ok, 'valeur': v, 'manque': m}
            for c, lib, ok, v, m in lignes]


def _qui_agit(claim, dates):
    if claim.statut in _CLOS:
        return None
    if not _envoye(claim):
        return 'nous'
    if not claim.accord_recu_le:
        return 'fabricant'
    if claim.ancienne_piece_renvoyee_le:
        return 'nous'
    # Notre délai de renvoi de l'ancienne pièce court : c'est à nous.
    a_renvoyer = any(e['cle'] == 'renvoyer' and e['date'] for e in dates)
    return 'nous' if claim.piece_recue_le or a_renvoyer else 'fabricant'


def _echeance(cle, libelle, depart, jours, attente=''):
    jour = depart + timedelta(days=jours) if depart and jours else None
    texte = '' if jour else (attente if jours else A_REGLER)
    return {'cle': cle, 'libelle': libelle, 'date': jour, 'texte': texte,
            'en_retard': bool(jour and jour < timezone.localdate())}


def echeances(claim, delais):
    """Échéances des étapes PAS encore faites (aucune sur un dossier clos)."""
    if claim.statut in _CLOS:
        return []
    marque = claim.equipement.produit.marque if claim.equipement.produit else ''
    reglage = delais.get(cle_marque(marque), {})
    liste = []
    if not _envoye(claim):
        ouverture = claim.ticket.date_ouverture if claim.ticket else None
        liste.append(_echeance(
            'declarer', 'Déclarer la panne au fabricant',
            ouverture or claim.date_signalement, reglage.get('declarer_jours'),
            'Date d’ouverture à renseigner'))
    if not claim.ancienne_piece_renvoyee_le:
        liste.append(_echeance(
            'renvoyer', "Renvoyer l'ancienne pièce", claim.accord_recu_le,
            reglage.get('renvoyer_jours'), "Après l'accord du fabricant"))
    return liste


def dossier(claim, delais):
    pieces = _pieces(claim)
    manquent = [p['manque'] for p in pieces if not p['fourni']]
    produit = claim.equipement.produit
    dates = echeances(claim, delais)
    return {
        'id': claim.pk, 'statut': claim.statut,
        'equipement': claim.equipement_id,
        'produit': produit.nom if produit else '',
        'marque': (produit.marque or '') if produit else '',
        'ticket': claim.ticket_id,
        'ticket_reference': claim.ticket.reference if claim.ticket else '',
        'etapes': _etapes(claim), 'pieces': pieces,
        'incomplet': (f"Incomplet : il manque {', '.join(manquent)}"
                      if manquent else ''),
        'rappel': '' if claim.statut in _CLOS else RAPPEL,
        'qui_agit': _qui_agit(claim, dates), 'relance_le': claim.relance_le,
        'echeances': dates,
    }


def _a_traiter(claim, delais, jour):
    if claim.relance_le and claim.relance_le <= jour:
        return True
    return any(e['date'] and e['date'] <= jour for e in echeances(claim, delais))


def tickets_dossiers_a_traiter(qs, company):
    """Ids des tickets OUVERTS de ``qs`` dont un dossier non clos a une échéance
    ou une relance arrivée à sa date (trois requêtes au plus)."""
    ouverts = qs.filter(company=company, annule=False,
                        statut__in=Ticket.OPEN_STATUTS)
    claims = WarrantyClaim.objects.filter(
        company=company, ticket__in=ouverts.values('pk'),
    ).exclude(statut__in=_CLOS).select_related('equipement__produit', 'ticket')
    delais, jour = delais_par_marque(company), timezone.localdate()
    return {c.ticket_id for c in claims if _a_traiter(c, delais, jour)}


# ── Routes ────────────────────────────────────────────────────────────────

def _claims_visibles(user):
    """Société, puis la portée de la liste des retours."""
    qs = WarrantyClaim.objects.filter(company=user.company).select_related(
        'equipement__produit', 'ticket')
    return retours_lisibles(qs, user)


def _claim_ou_404(request, pk):
    claim = _claims_visibles(request.user).filter(pk=pk).first()
    if claim is None:
        raise NotFound('Réclamation inconnue.')
    return claim


def _jour(valeur, champ='date'):
    try:
        return date.fromisoformat(str(valeur))
    except ValueError:
        raise ValidationError({champ: ['Date attendue (AAAA-MM-JJ).']})


def _rendre(claim):
    return Response(dossier(claim, delais_par_marque(claim.company)))


def _refus_etape(claim, etape, jour):
    """Message clair quand l'ordre ou la date est impossible, sinon ''."""
    if claim.statut in _CLOS:
        return 'Le dossier est clos.'
    if jour > timezone.localdate():
        return 'La date ne peut pas être dans le futur.'
    if etape == 'accord':
        if not _envoye(claim):
            return "Envoyez d'abord le dossier au fabricant."
        avant = claim.date_envoi_fournisseur
        apres = [claim.piece_recue_le, claim.ancienne_piece_renvoyee_le]
    else:
        if not claim.accord_recu_le:
            return "Notez d'abord l'accord du fabricant."
        avant, apres = claim.accord_recu_le, []
    if avant and jour < avant:
        return f"La date ne peut pas précéder le {avant:%d/%m/%Y}."
    if any(a and jour > a for a in apres):
        return "L'accord ne peut pas suivre la pièce déjà notée."
    return ''


_ETAPE = inline_serializer('DossierFabricantEtape', {
    'cle': serializers.CharField(), 'libelle': serializers.CharField(),
    'fait': serializers.BooleanField(),
    'date': serializers.DateField(allow_null=True)})
_PIECE = inline_serializer('DossierFabricantPiece', {
    'cle': serializers.CharField(), 'libelle': serializers.CharField(),
    'fourni': serializers.BooleanField(),
    'valeur': serializers.CharField(allow_blank=True),
    'manque': serializers.CharField()})
_ECHEANCE = inline_serializer('DossierFabricantEcheance', {
    'cle': serializers.CharField(), 'libelle': serializers.CharField(),
    'date': serializers.DateField(allow_null=True),
    'texte': serializers.CharField(allow_blank=True),
    'en_retard': serializers.BooleanField()})
_DOSSIER = inline_serializer('DossierFabricant', {
    'id': serializers.IntegerField(), 'statut': serializers.CharField(),
    'equipement': serializers.IntegerField(),
    'produit': serializers.CharField(allow_blank=True),
    'marque': serializers.CharField(allow_blank=True),
    'ticket': serializers.IntegerField(allow_null=True),
    'ticket_reference': serializers.CharField(allow_blank=True),
    'etapes': serializers.ListField(child=_ETAPE),
    'pieces': serializers.ListField(child=_PIECE),
    'incomplet': serializers.CharField(allow_blank=True),
    'rappel': serializers.CharField(allow_blank=True),
    'qui_agit': serializers.CharField(allow_null=True),
    'relance_le': serializers.DateField(allow_null=True),
    'echeances': serializers.ListField(child=_ECHEANCE)})


@extend_schema(
    parameters=[OpenApiParameter('reclamation', ENTIER_ID),
                OpenApiParameter('equipement', ENTIER_ID)],
    responses={200: serializers.ListSerializer(child=_DOSSIER)})
@api_view(['GET'])
@permission_classes([LectureDuModule])
def dossiers(request):
    """Dossiers d'une réclamation ou d'un équipement."""
    qs = _claims_visibles(request.user).order_by('-date_creation')
    reclamation = entier_param(request, 'reclamation')
    equipement = entier_param(request, 'equipement')
    if reclamation:
        qs = qs.filter(pk=reclamation)
    elif equipement:
        qs = qs.filter(equipement_id=equipement)
    else:
        raise ValidationError({'reclamation': ['Réclamation ou équipement.']})
    delais = delais_par_marque(request.user.company)
    return Response([dossier(c, delais) for c in qs])


@extend_schema(
    request=inline_serializer('DossierFabricantGeste', {
        'etape': serializers.ChoiceField(choices=list(GESTES)),
        'date': serializers.DateField(required=False)}),
    responses={200: _DOSSIER})
@api_view(['POST'])
@permission_classes([EcritureBureauSav])
@parser_classes(PARSEURS_JSON)
def noter_etape(request, pk):
    """Noter l'accord, la pièce reçue ou l'ancienne pièce renvoyée."""
    claim = _claim_ou_404(request, pk)
    corps = exiger_objet(request.data)
    etape = corps.get('etape')
    if etape not in list(GESTES):
        raise ValidationError({'etape': ['Étape inconnue.']})
    brut = corps.get('date')
    jour = _jour(brut) if brut else timezone.localdate()
    refus = _refus_etape(claim, etape, jour)
    if refus:
        raise ConflitEtat({'date': [refus]})  # selon l'état du dossier
    champ, libelle = GESTES[etape]
    setattr(claim, champ, jour)
    claim.save(update_fields=[champ])
    if claim.ticket:
        activity.log_note(claim.ticket, request.user,
                          f'Retour au fabricant : {libelle} le {jour:%d/%m/%Y}.')
    return _rendre(claim)


@extend_schema(
    request=inline_serializer('DossierFabricantPieces', {
        'facture': serializers.BooleanField(required=False),
        'photos': serializers.BooleanField(required=False),
        'code_erreur': serializers.CharField(required=False, allow_blank=True)}),
    responses={200: _DOSSIER})
@api_view(['POST'])
@permission_classes([EcritureBureauSav])
@parser_classes(PARSEURS_JSON)
def cocher_pieces(request, pk):
    """Cocher les pièces du dossier (le numéro de série se lit sur l'appareil)."""
    claim = _claim_ou_404(request, pk)
    pieces = dict(claim.pieces_dossier or {})
    for cle, valeur in exiger_objet(request.data).items():
        if cle in ('facture', 'photos') and isinstance(valeur, bool):
            pieces[cle] = valeur
        elif (cle == 'code_erreur' and isinstance(valeur, str)
              and len(valeur) <= 50 and '\x00' not in valeur):
            pieces[cle] = valeur.strip()
        else:
            raise ValidationError({cle: ['Valeur refusée.']})
    claim.pieces_dossier = pieces
    claim.save(update_fields=['pieces_dossier'])
    return _rendre(claim)


@extend_schema(
    request=inline_serializer('DossierFabricantRelance', {
        'date': serializers.CharField(allow_blank=True)}),
    responses={200: _DOSSIER})
@api_view(['POST'])
@permission_classes([EcritureBureauSav])
@parser_classes(PARSEURS_JSON)
def poser_relance(request, pk):
    """« À relancer le » ; date vide = retirer la relance."""
    claim = _claim_ou_404(request, pk)
    brut = exiger_objet(request.data).get('date')
    claim.relance_le = _jour(brut) if brut else None
    claim.save(update_fields=['relance_le'])
    return _rendre(claim)


@extend_schema(responses={200: serializers.ListSerializer(
    child=serializers.CharField())})
@api_view(['GET'])
@permission_classes([LectureDuModule])
def marques_du_parc(request):
    """Les marques réellement présentes au parc de la société."""
    noms = Equipement.objects.filter(company=request.user.company).exclude(
        produit__marque__isnull=True).values_list(
        'produit__marque', flat=True).distinct()
    uniques = {}
    for nom in sorted(noms):
        if cle_marque(nom):
            uniques.setdefault(cle_marque(nom), nom.strip())
    return Response(sorted(uniques.values(), key=cle_marque))
