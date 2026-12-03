"""Suppression d'un ticket SAV — le directeur peut tout (règle fondateur du
03/12/2026).

ASUP21 : un ticket ne se supprime pas (405) — il se clôture ou s'annule. Cette
règle reste celle de l'équipe, mot pour mot. Le Directeur, lui, reçoit un 409
marqué ``passe_outre`` avec en ``passe_outre_effet`` ce qui disparaît avec le
ticket et ce qui en est seulement détaché ; sur son oui (en-tête), le ticket
est supprimé et le passe-outre inscrit au journal dans la même transaction.

Ce qui ne se passe JAMAIS outre (409 sans marque, la phrase de l'équipe en
tête puis ce qui retient) : une facture générée depuis le ticket, des pièces
sorties du stock (le journal de stock ne se réécrit jamais : retirer la pièce
du ticket enregistre son retour), un prêt d'équipement encore chez le client,
une intervention réalisée, une réclamation garantie fournisseur ou un retour
client en entrepôt (RMA).

Tout ce qui pointe vers un ticket est lu par ``_meta.related_objects`` (aucun
import d'un modèle d'un autre app) : CASCADE part avec lui, SET_NULL en est
détaché.
"""
from django.db import models, transaction
from drf_spectacular.utils import inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from core import passe_outre
from core.conflit_etat import ConflitEtat

#: La phrase de l'équipe — les gestes réels du module (« Clôturer », « Annuler »).
PHRASE = 'Un ticket ne se supprime pas : clôturez-le ou annulez-le.'

#: Réponses publiées du DELETE ``tickets/{id}/`` (le compte du fuzz d'API est
#: un Directeur : son 409 est publié ; les autres rôles gardent le 405).
REPONSES = {204: None, 409: inline_serializer('SavTicketSuppressionRefus', {
    'detail': serializers.CharField(),
    'passe_outre': serializers.CharField(required=False),
    'passe_outre_effet': serializers.CharField(required=False),
    'dependances': serializers.ListField(
        child=serializers.CharField(), required=False),
})}

#: Libellés français des relations connues (accesseur → singulier, pluriel) ;
#: une relation future retombe sur le ``verbose_name`` de son modèle.
_LIBELLES = {
    'activites': ("élément du fil d'activité", "éléments du fil d'activité"),
    'activites_a_faire': ('activité planifiée', 'activités planifiées'),
    'followers': ('abonné', 'abonnés'),
    'checklist_items': ('point de checklist', 'points de checklist'),
    'pieces': ('pièce prévue (jamais sortie du stock)',
               'pièces prévues (jamais sorties du stock)'),
    'pieces_retirees': ('pièce retirée', 'pièces retirées'),
    'prets_equipement': ("prêt d'équipement rendu ou jamais sorti",
                         "prêts d'équipement rendus ou jamais sortis"),
    'worksheet': ('feuille de maintenance', 'feuilles de maintenance'),
    'satisfaction': ('réponse au questionnaire de satisfaction',
                     'réponses au questionnaire de satisfaction'),
    'emails': ('message e-mail du fil', 'messages e-mail du fil'),
    'problemes_lies': ('liaison à un problème', 'liaisons à un problème'),
    'installations_projets': ('liaison à un programme',
                              'liaisons à un programme'),
    'interventions': ('intervention non réalisée',
                      'interventions non réalisées'),
    'reserves': ('réserve de chantier', 'réserves de chantier'),
    'alarmes_onduleur': ('alarme onduleur', 'alarmes onduleur'),
    'downtimes': ("période d'immobilisation", "périodes d'immobilisation"),
    'underperformance_flags': ('drapeau de sous-performance',
                               'drapeaux de sous-performance'),
    'demandes_portail': ('demande du portail client',
                         'demandes du portail client'),
    'equipements_remplaces': ('équipement marqué remplacé',
                              'équipements marqués remplacés'),
}


def _compter(morceaux, nombre, un, plusieurs):
    if nombre:
        morceaux.append(f'{nombre} {un if nombre == 1 else plusieurs}')


def _relations(ticket):
    """``[(accesseur, on_delete, nombre, (singulier, pluriel))]`` de tout ce qui
    pointe vers le ticket (lecture générique, sans import cross-app)."""
    lignes = []
    for relation in type(ticket)._meta.related_objects:
        if relation.many_to_many:  # Probleme.tickets : la table de liaison suffit
            continue
        nombre = (relation.related_model._base_manager
                  .filter(**{relation.field.name: ticket}).count())
        meta = relation.related_model._meta
        nom, noms = str(meta.verbose_name), str(meta.verbose_name_plural)
        libelle = _LIBELLES.get(relation.get_accessor_name(), (
            nom[:1].lower() + nom[1:], noms[:1].lower() + noms[1:]))
        lignes.append((relation.get_accessor_name(), relation.on_delete,
                       nombre, libelle))
    return lignes


def dependances_retenant(ticket):
    """Ce qui retient le ticket, Directeur compris (liste vide : rien). Chaque
    entrée nomme ce qui retient et, s'il existe, le geste qui le lève."""
    from apps.installations.selectors import interventions_ouvertes_pour_ticket
    comptes = {acc: nombre for acc, _o, nombre, _l in _relations(ticket)}
    dependances = []
    if ticket.facture_id_ext:
        dependances.append(
            f'la facture n°{ticket.facture_id_ext} générée depuis ce ticket '
            '(son annulation la détache du ticket)')
    _compter(dependances, ticket.pieces.filter(stock_decremente=True).count(),
             'pièce sortie du stock (la retirer du ticket enregistre son '
             'retour au stock)',
             'pièces sorties du stock (les retirer du ticket enregistre leur '
             'retour au stock)')
    _compter(dependances, ticket.prets_equipement.filter(
        stock_sorti=True, stock_reintegre=False).count(),
        "prêt d'équipement encore chez le client (enregistrez son retour)",
        "prêts d'équipement encore chez le client (enregistrez leur retour)")
    realisees = (comptes.get('interventions', 0)
                 - len(interventions_ouvertes_pour_ticket(ticket.id)))
    _compter(dependances, realisees, 'intervention réalisée',
             'interventions réalisées')
    _compter(dependances, comptes.get('warranty_claims', 0),
             'réclamation garantie fournisseur (RMA)',
             'réclamations garantie fournisseur (RMA)')
    _compter(dependances, comptes.get('retours_entrepot', 0),
             'retour client en entrepôt (RMA)',
             'retours client en entrepôt (RMA)')
    return dependances


def effet_suppression_ticket(ticket):
    """La conséquence annoncée au Directeur avant son oui
    (``passe_outre_effet``) : ce qui part avec le ticket, ce qui en est
    seulement détaché, ce qui ne bouge pas."""
    part, detaches = [], []
    for _acc, on_delete, nombre, (un, plusieurs) in _relations(ticket):
        cible = part if on_delete is models.CASCADE else detaches
        _compter(cible, nombre, un, plusieurs)
    texte = f'Le ticket {ticket.reference} sera supprimé définitivement'
    texte += f", avec {', '.join(part)}." if part else '.'
    if detaches:
        texte += f" Resteront, détachés de tout ticket : {', '.join(detaches)}."
    if ticket.devis_id_ext:
        texte += ' Le devis créé depuis ce ticket reste, sans lien vers lui.'
    return texte + (" Le client, le chantier et l'équipement ne changent pas ; "
                    'les mouvements déjà passés restent au journal de stock.')


def methodes_permises(vue, methodes):
    """ASUP21 — l'en-tête ``Allow`` de ``tickets/{id}/`` n'annonce DELETE
    qu'au Directeur ; une sous-route (``pieces/{piece_id}/``) garde le sien."""
    action_map = getattr(vue, 'action_map', None) or {}
    user = getattr(getattr(vue, 'request', None), 'user', None)
    if action_map.get('delete') != 'destroy' or passe_outre.est_directeur(user):
        return methodes
    return [m for m in methodes if m != 'DELETE']


def supprimer_ticket(vue, request):
    """Le ``destroy`` de ``TicketViewSet``. Tout autre compte que le Directeur
    reçoit le 405 d'hier, mot pour mot. Le Directeur : 409 non marqué si
    quelque chose retient le ticket ; sinon 409 marqué sans l'en-tête, et
    suppression (plus la ligne de journal, même transaction) avec."""
    if not passe_outre.est_directeur(request.user):
        raise MethodNotAllowed(request.method)
    ticket = vue.get_object()
    dependances = dependances_retenant(ticket)
    if dependances:
        raise ConflitEtat({
            'detail': (f'{PHRASE} Passe-outre impossible tant que ceci en '
                       f"dépend : {', '.join(dependances)}."),
            'dependances': dependances})
    chantier = getattr(ticket.installation, 'reference', '') or '—'
    with transaction.atomic():  # pas de ligne de journal pour un ticket vivant
        passe_outre.franchir(
            {'detail': PHRASE}, request=request, objet=ticket, action='delete',
            effet=effet_suppression_ticket(ticket),
            geste=(f'Suppression du ticket SAV {ticket.reference} au statut '
                   f'« {ticket.get_statut_display()} » (client '
                   f'{ticket.client_id or "—"}, chantier {chantier})'),
            changes=[{'field': champ, 'old': ancien, 'new': None}
                     for champ, ancien in (('reference', ticket.reference),
                                           ('statut', ticket.statut),
                                           ('client', ticket.client_id),
                                           ('installation', chantier))])
        vue.perform_destroy(ticket)
    return Response(status=204)
