"""L5 (H2) — la fiche d'une demande : sa ligne, telle que la boîte la sert,
plus ce que la demande porte (champs, message, pièces, alertes, historique).

Visible seulement si la ligne l'est dans « À décider », « Mes demandes » ou
« Décidées » ; sinon 404. Ce que la source n'a pas reste ``None`` ou ``[]``.
Lecture seule.

``demander_complement`` : renvoyer une demande libre à son demandeur avec une
question ; l'écriture est celle d'``automation.services``.
"""
import datetime

from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes, schema)
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import IsAnyRole, codes_du_module
from core import passe_outre
from core.champs_stricts import ChaineStricte
from core.openapi_operations import mots_operation

from . import approbations, approbations_vues
from .approbations import ETAT_EN_ATTENTE
from .approbations_droits import (
    Decideur, demandeur_de, droit_sur, objets_en_attente)

INTROUVABLE = 'Demande introuvable.'
#: Le plus grand identifiant que la base accepte.
_ID_MAX = 2147483647


def _parmi(objets, pk):
    """L'objet ``pk`` d'un queryset ou d'une liste, ou ``None``."""
    if hasattr(objets, 'filter'):
        return objets.filter(pk=pk).first()
    return next((objet for objet in objets if objet.pk == pk), None)


def _trouver(user, source, pk):
    """``(objet, tranchee)`` si la ligne est dans une vue de ``user``, sinon
    ``(None, False)``. ``tranchee`` : il la voit dans « Décidées »."""
    company = user.company
    voit_tout = passe_outre.est_directeur(user)
    objet = _parmi(objets_en_attente(source, company), pk)
    if objet is not None and (
            voit_tout or droit_sur(source, objet, Decideur(user)).peut):
        return objet, False
    objet = _parmi(approbations_vues._DEMANDEES[source](user), pk)
    if objet is not None:
        return objet, False
    lire = approbations_vues._DECIDEES.get(source)
    if lire is None:
        return None, False
    depuis = timezone.now() - datetime.timedelta(
        days=approbations_vues.JOURS_DECIDEES)
    return _parmi(lire(company, depuis, None if voit_tout else user), pk), True


# ── Ce que chaque source porte ─────────────────────────────────────────────

def _jour(valeur):
    """Une date, ou la date ISO d'un formulaire, en ``jj/mm/aaaa``."""
    if isinstance(valeur, str):
        try:
            valeur = datetime.date.fromisoformat(valeur)
        except ValueError:
            return valeur
    if isinstance(valeur, datetime.datetime):
        valeur = timezone.localtime(valeur)
    return valeur.strftime('%d/%m/%Y')


def _nombre(valeur):
    """``3.00`` -> « 3 », ``2.50`` -> « 2,5 »."""
    texte = f'{valeur:f}'
    if '.' in texte:
        texte = texte.rstrip('0').rstrip('.')
    return texte.replace('.', ',')


def _champs(*couples):
    return [{'libelle': libelle, 'valeur': str(valeur)}
            for libelle, valeur in couples if valeur not in (None, '', [], {})]


def _du_module(user, module):
    """La règle de ``LectureDuModule``, qui garde les écrans du module."""
    return bool(
        user.is_superuser or user.is_admin_role or not user.role_id
        or codes_du_module(module) & set(user.role.permissions or []))


def _fiche_automation(approval, user):
    regle = approval.rule.nom if approval.rule_id else None
    return {'champs': _champs(('Règle', regle))}


def _valeur_du_formulaire(cle, valeur):
    return (_jour(valeur) if cle.startswith('date_')
            and isinstance(valeur, str) else valeur)


def _fiche_demande_libre(req, user):
    from apps.automation.selectors import (
        champs_de_la_demande, pieces_de_la_demande)
    from apps.records.selectors import document_reserve_au_bureau, nom_lu

    # Le montant lisible est déjà sur la ligne.
    lisible = approbations._montant_demande(req.payload) is not None
    champs = [(libelle, _valeur_du_formulaire(cle, valeur))
              for cle, libelle, valeur in champs_de_la_demande(req)
              if not (cle == 'montant' and lisible)]
    return {'champs': _champs(*champs), 'pieces': [
        {'nom': nom_lu(piece, user) or 'Pièce jointe',
         'url': '/api/django/reporting/approbations-en-attente/'
                f'demande_libre/{req.pk}/pieces/{piece.pk}/'}
        for piece in pieces_de_la_demande(req)
        if not document_reserve_au_bureau(piece, user)]}


def _fiche_ged(demande, user):
    from apps.ged.selectors import document_ids_visibles, latest_version

    fiche = {
        # Une fois tranchée, ce champ porte le motif du décideur.
        'message': (demande.commentaire or None
                    if approbations_vues.etat_de('ged', demande)
                    == ETAT_EN_ATTENTE else None)}
    if not _du_module(user, 'ged'):
        return fiche
    fiche['lien'] = '/ged/approbation'
    if document_ids_visibles(user).filter(pk=demande.document_id).exists():
        version = demande.version or latest_version(demande.document)
        if version is not None:
            fiche['pieces'] = [{
                'nom': version.filename or demande.document.nom,
                'url': f'/api/django/ged/versions/{version.pk}/apercu/'}]
    return fiche


def _sans_prix(texte, user):
    """Un prix d'achat ÉCRIT dans le texte se cache comme le montant."""
    if not texte or getattr(user, 'can_view_buy_prices', False):
        return texte
    from core.montants_ecrits import sans_montant_pour_lecteur_sans_droit
    from core.texte_libre import MENTION
    return sans_montant_pour_lecteur_sans_droit(texte, MENTION)


def _fiche_installations(da, user):
    lignes = [
        f'{_nombre(ligne.quantite)} × '
        f'{_sans_prix(ligne.designation, user) or ligne.produit or "Article"}'
        for ligne in da.lignes.all()]
    alertes = []
    if da.date_besoin and da.date_besoin < timezone.localdate():
        alertes.append(
            f'La date de besoin ({_jour(da.date_besoin)}) est dépassée.')
    return {
        'champs': _champs(
            ('Objet', _sans_prix(da.objet, user)),
            ('Chantier', da.chantier),
            ('Programme', da.programme),
            ('Priorité', da.get_priorite_display()),
            ('Date de besoin', da.date_besoin and _jour(da.date_besoin)),
            ('Articles', ' ; '.join(lignes))),
        'message': _sans_prix(da.note, user) or None,
        'alertes': alertes,
        'lien': ('/chantiers/demandes-achat'
                 if _du_module(user, 'installations') else None),
    }


def _reference(objet):
    """Ce qui désigne l'objet, sans le nom d'un client : sa référence ou son
    titre, sinon son numéro ; ``None`` s'il n'existe plus."""
    return objet and (getattr(objet, 'reference', None)
                      or getattr(objet, 'titre', None) or f'n° {objet.pk}')


def _montant_achat(objet, user):
    """Le total d'un achat, caché comme tout prix d'achat ; ``None`` pour un
    objet qui n'en a pas."""
    if not getattr(user, 'can_view_buy_prices', False):
        return None
    return getattr(objet, 'total_achat', None)


def _fiche_workflow(step, user):
    instance = step.instance
    modele, objet = instance.content_type.model_class(), instance.target
    alertes = []
    if objet is None:
        alertes.append("L'objet de ce circuit a été supprimé.")
    if step.sla_echeance and step.sla_echeance < timezone.now():
        alertes.append("L'échéance de cette étape "
                       f'({_jour(step.sla_echeance)}) est dépassée.')
    return {
        'champs': _champs(
            ('Circuit', instance.definition.nom),
            ('Concerne', modele and str(modele._meta.verbose_name)),
            ('Référence', _reference(objet)),
            ('À décider avant le',
             step.sla_echeance and _jour(step.sla_echeance))),
        'montant': _montant_achat(objet, user),
        'alertes': alertes,
    }


_FICHES = {
    'automation': _fiche_automation,
    'demande_libre': _fiche_demande_libre,
    'ged': _fiche_ged,
    'installations': _fiche_installations,
    'workflow': _fiche_workflow,
}


# ── L'historique ───────────────────────────────────────────────────────────

_GESTES = {
    approbations_vues.ETAT_APPROUVEE: 'Approuvée',
    approbations_vues.ETAT_REFUSEE: 'Refusée',
    approbations_vues.ETAT_COMPLEMENT: 'Complément demandé',
}


def _geste(verbe, par=None, absent=None, motif=None):
    """« Refusée par X au nom de Y : trop cher »."""
    texte = verbe
    if par:
        texte += f' par {par}'
    if absent:
        texte += f' au nom de {absent}'
    return f'{texte} : {motif}' if motif else texte


def _voix(req):
    """Chaque voix d'une demande libre qui en attend encore une autre."""
    return [(voix.date_creation, _geste(
        'Accord donné', approbations.nom_de(voix.decided_by),
        approbations.nom_de(voix.on_behalf_of), voix.note))
        for voix in req.decisions.all()
        if voix.decision == voix.Decision.APPROVE]


def _etapes_passees(step):
    """Les étapes déjà décidées du même circuit."""
    return [(etape.decided_le, _geste(
        f'Étape « {etape.step_def.nom} » : '
        f'{etape.get_statut_display().lower()}', motif=etape.commentaire))
        for etape in step.instance.step_instances.select_related('step_def')
        if etape.decided_le]


def _historique(source, objet, ligne):
    """Les faits datés que la base garde, du plus ancien au plus récent."""
    demandeur = approbations.nom_de(demandeur_de(source, objet))
    faits = [(ligne['cree_le'], _geste('Demandée', demandeur)
              if demandeur else 'Demandée automatiquement')]
    if source == 'workflow':
        faits += _etapes_passees(objet)
    if ligne['derniere_relance_le']:
        faits.append((ligne['derniere_relance_le'],
                      'Transmise à un responsable supérieur'
                      if ligne['niveau_escalade'] == 'escalade'
                      else 'Relancée'))
    if source == 'demande_libre':
        voix = _voix(objet)
        # La voix qui a tranché est la décision, dite une seule fois.
        tranchee = ligne['etat'] == approbations_vues.ETAT_APPROUVEE
        faits += sorted(voix)[:-1] if tranchee else voix
    if ligne['etat'] in _GESTES and ligne['decide_le']:
        faits.append((ligne['decide_le'], _geste(
            _GESTES[ligne['etat']], ligne['decide_par'],
            ligne['au_nom_de'] and ligne['au_nom_de']['nom'],
            ligne['motif'])))
    return [{'quand': quand, 'texte': texte}
            for quand, texte in sorted(faits, key=lambda fait: fait[0])]


def fiche(user, source, pk):
    """La fiche servie à ``user``, ou ``None`` s'il ne voit pas la ligne."""
    if (not user.company_id or source not in _FICHES
            or not 0 < pk <= _ID_MAX):
        return None
    objet, tranchee = _trouver(user, source, pk)
    if objet is None:
        return None
    ligne = approbations_vues.Suivi(
        user, avec_voix=tranchee).ligne(source, objet)
    approbations._enrichir_urgence([ligne], user.company)
    approbations.masquer_achats([ligne], user)
    return {
        **ligne, 'champs': [], 'message': None, 'pieces': [],
        # ``None`` : cette source n'a rien à contrôler ; ``[]`` : contrôlé,
        # rien à signaler.
        'alertes': None,
        'historique': _historique(source, objet, ligne),
        **_FICHES[source](objet, user)}


_FICHE_REPONSE = inline_serializer('ApprobationsFicheReponse', {
    'source': drf_serializers.CharField(),
    'id': drf_serializers.IntegerField(),
    'libelle': drf_serializers.CharField(),
    'etat': drf_serializers.CharField(),
    'peut_decider': drf_serializers.BooleanField(),
    'motif_blocage': drf_serializers.CharField(allow_null=True),
    'passe_outre': drf_serializers.BooleanField(),
    'ma_demande': drf_serializers.BooleanField(),
    'complement_possible': drf_serializers.BooleanField(),
    'montant': drf_serializers.JSONField(allow_null=True),
    'au_nom_de': drf_serializers.JSONField(allow_null=True),
    'champs': drf_serializers.JSONField(),
    'message': drf_serializers.CharField(allow_null=True),
    'pieces': drf_serializers.JSONField(),
    'alertes': drf_serializers.JSONField(allow_null=True),
    'historique': drf_serializers.JSONField(),
    'lien': drf_serializers.CharField(allow_null=True),
})


@extend_schema(responses={
    200: _FICHE_REPONSE,
    404: inline_serializer('ApprobationsFicheIntrouvable', {
        'detail': drf_serializers.CharField()})})
@api_view(['GET'])
@permission_classes([IsAnyRole])
@schema(mots_operation(get='fiche'))
def fiche_approbation(request, source, pk):
    """``GET reporting/approbations-en-attente/<source>/<id>/`` : la ligne,
    ``champs``, ``message``, ``pieces``, ``alertes``, ``historique`` et
    ``lien``. 404, jamais 403, pour qui ne voit la ligne dans aucune vue."""
    servie = fiche(request.user, source, pk)
    if servie is None:
        raise NotFound(INTROUVABLE)
    return Response(servie)


@extend_schema(responses={(200, '*/*'): OpenApiTypes.BINARY})
@api_view(['GET'])
@permission_classes([IsAnyRole])
@schema(mots_operation(get='piece'))
def piece_de_la_demande(request, pk, piece):
    """``GET …/demande_libre/<id>/pieces/<piece>/`` (H6) : la pièce jointe,
    pour qui voit la demande (celui qui décide, son suppléant, le demandeur).
    404 pour tout autre, et pour une pièce d'une autre demande."""
    from apps.automation.selectors import pieces_de_la_demande
    from apps.records.selectors import document_reserve_au_bureau, nom_lu
    from apps.records.storage import fetch_attachment

    user = request.user
    demande = (_trouver(user, 'demande_libre', pk)[0]
               if user.company_id and pk <= _ID_MAX else None)
    jointe = (pieces_de_la_demande(demande).filter(pk=piece).first()
              if demande is not None and piece <= _ID_MAX else None)
    if jointe is None or document_reserve_au_bureau(jointe, user):
        raise NotFound(INTROUVABLE)
    contenu, erreur = fetch_attachment(jointe.file_key)
    if erreur:
        raise NotFound(erreur)
    nom = (nom_lu(jointe, user) or 'fichier').replace('"', '')
    return HttpResponse(
        contenu, content_type=jointe.mime or 'application/octet-stream',
        headers={'Content-Disposition': f'inline; filename="{nom}"',
                 'X-Content-Type-Options': 'nosniff'})


# ── Demander un complément ─────────────────────────────────────────────────

class ComplementSerializer(drf_serializers.Serializer):
    id = drf_serializers.IntegerField(min_value=1, max_value=_ID_MAX)
    motif = ChaineStricte(max_length=255)


@extend_schema(
    request=ComplementSerializer,
    responses={200: inline_serializer('ApprobationsComplementReponse', {
        'detail': drf_serializers.CharField()})})
@api_view(['POST'])
@parser_classes([JSONParser])
@permission_classes([IsAnyRole])
def demander_complement(request):
    """``POST reporting/approbations-en-attente/complement/`` ``{id, motif}`` :
    la demande libre repart chez son demandeur, sans être refusée. 403 pour
    qui ne peut pas la décider, 404 si elle n'attend pas dans sa société."""
    from apps.automation import services as automation_services

    entree = ComplementSerializer(data=request.data)
    entree.is_valid(raise_exception=True)
    user = request.user
    demande = _parmi(
        objets_en_attente('demande_libre', user.company),
        entree.validated_data['id']) if user.company_id else None
    if demande is None:
        raise NotFound(INTROUVABLE)
    droit = droit_sur('demande_libre', demande, Decideur(user))
    if not droit.peut:
        raise PermissionDenied(droit.motif)
    try:
        automation_services.request_more_info(
            demande, user=user, motif=entree.validated_data['motif'])
    except automation_services.ApprovalError as exc:
        raise drf_serializers.ValidationError({'detail': str(exc)}) from exc
    return Response({'detail': 'Complément demandé.'})
