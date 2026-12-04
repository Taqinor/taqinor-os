"""Suppression d'un client (``DELETE crm/clients/{id}/``) — passe-outre du
directeur (règle fondateur du 03/12/2026).

Pour l'équipe, rien ne change : un client retenu par un document (devis,
facture…) répond le 409 d'hier. Ce n'est pas un gel par statut : des documents
dépendent du client. Pour le Directeur seulement :

* quoi que ce soit qui RETIENT le client — une relation protégée (facture, bon
  de commande, chantier, ticket SAV, contrat, calepinage…), un devis qui a
  lui-même une dépendance, ou un coffre-fort qui porte encore des documents
  (ils deviendraient lisibles par tous hors du coffre) — : refus NON
  franchissable, la phrase de l'équipe en tête, puis ce qui le retient, nommé ;
  chacun se retire d'abord par son geste ;
* sinon (ses seuls dépendants protégés sont des devis dont RIEN ne dépend) :
  409 marqué ``passe_outre`` ; avec l'en-tête, ses devis sont supprimés par le
  chemin de ``ventes`` (``services.suppression_client``) puis le client, dans
  UNE transaction, avec une ligne au journal.

Les relations des autres apps sont lues génériquement
(``Client._meta.related_objects``) : aucun import de modèle étranger.
"""
from django.db import transaction
from django.db.models import CASCADE, SET_NULL, ProtectedError
from rest_framework import status
from rest_framework.response import Response

from core import passe_outre

MESSAGE_EQUIPE = ("Ce client a des devis liés — supprimez ou réassignez ses "
                  "devis d'abord.")
#: Les devis du client (``ventes.Devis.client``), seule relation protégée qui
#: peut partir avec lui.
ACCES_DEVIS = 'devis'
_MAX_REFS = 5


def _libelle(relation, lignes):
    meta = relation.related_model._meta
    nombre = len(lignes)
    nom = str(meta.verbose_name if nombre == 1 else meta.verbose_name_plural)
    texte = f'{nombre} {nom[:1].lower()}{nom[1:]}'
    refs = [str(r) for r in lignes if r][:_MAX_REFS]
    if refs:
        suite = ', …' if nombre > len(refs) else ''
        texte += ' (%s%s)' % (', '.join(refs), suite)
    return texte


def _lignes(relation, client):
    modele = relation.related_model
    qs = modele._base_manager.filter(**{relation.field.name: client})
    noms = {f.name for f in modele._meta.concrete_fields}
    if 'reference' in noms:
        return list(qs.order_by('pk').values_list('reference', flat=True))
    return [None] * qs.count()


def _coffres_occupes(client):
    """Un coffre-fort du client qui porte encore des documents le RETIENT : le
    coffre partirait avec lui et ses documents, détachés, deviendraient
    lisibles par tous les rôles — un droit de lecture ne se passe jamais
    outre."""
    from apps.ged import selectors as ged_selectors
    return [
        'coffre-fort « %s » (%d document%s qui deviendrai%s lisible%s par '
        "tous hors du coffre : déplacez-les ou supprimez-les d'abord)" % (
            nom, nombre, *(('s', 'ent', 's') if nombre > 1 else ('', 't', '')))
        for nom, nombre in ged_selectors.coffres_occupes_du_client(client)]


def examiner(client):
    """``{retient, partants, part, detache, detaches_devis}`` (lecture seule) :
    ce qui retient la suppression (libellés nommés), les devis qui partent
    avec le client, et ce qui part ou se détache par la cascade d'hier."""
    from apps.ventes.services import suppression_client as ventes_suppression
    retient, part, detache = [], [], []
    for relation in type(client)._meta.related_objects:
        if relation.many_to_many or relation.get_accessor_name() == ACCES_DEVIS:
            continue
        lignes = _lignes(relation, client)
        if not lignes:
            continue
        regle = relation.on_delete
        if regle is CASCADE:
            part.append(_libelle(relation, lignes))
        elif regle is SET_NULL:
            detache.append(_libelle(relation, lignes))
        else:  # PROTECT et toute autre règle : un document retient le client.
            retient.append(_libelle(relation, lignes))
    devis = ventes_suppression.examiner_devis_du_client(client)
    retient += _coffres_occupes(client)
    return {'retient': devis['retenus'] + retient,
            'partants': devis['partants'], 'part': part, 'detache': detache,
            'detaches_devis': devis['detaches']}


def effet(examen):
    """La conséquence annoncée au Directeur avant son oui."""
    refs = examen['partants']
    pluriel = len(refs) > 1
    texte = ('Ses %d devis (%s) seront supprimés avec lui, avec leurs lignes '
             'et leurs liens de partage.' if pluriel else
             'Son devis (%s) sera supprimé avec lui, avec ses lignes et ses '
             'liens de partage.')
    texte = texte % ((len(refs), ', '.join(refs)) if pluriel else
                     (', '.join(refs),))
    if examen['part']:
        texte += ' Part aussi avec lui : %s.' % ', '.join(examen['part'])
    detache = examen['detache'] + examen['detaches_devis']
    if detache:
        texte += (' Restent, détachés du client supprimé : %s.'
                  % ' ; '.join(detache))
    return texte


def _refus_retenu(retient):
    return Response({
        'detail': '%s Passe-outre impossible tant que ceci en dépend : %s.' % (
            MESSAGE_EQUIPE, ' ; '.join(retient)),
        'dependances': retient,
    }, status=status.HTTP_409_CONFLICT)


def detruire_client(vue, request, destroy, *args, **kwargs):
    """``ClientViewSet.destroy`` — ``destroy`` : celui de la base DRF."""
    try:
        return destroy(request, *args, **kwargs)
    except ProtectedError:
        pass
    corps = {'detail': MESSAGE_EQUIPE}
    if not passe_outre.est_directeur(request.user):
        return Response(corps, status=status.HTTP_409_CONFLICT)
    client = vue.get_object()
    examen = examiner(client)
    if examen['retient'] or not examen['partants']:
        return _refus_retenu(examen['retient']) if examen['retient'] else (
            Response(corps, status=status.HTTP_409_CONFLICT))
    from apps.ventes.services import suppression_client as ventes_suppression
    nom = str(client)
    try:
        with transaction.atomic():
            passe_outre.franchir(
                corps, request=request, objet=client, action='delete',
                geste='Suppression du client %s et de ses devis %s' % (
                    nom, ', '.join(examen['partants'])),
                changes=[{'field': 'client', 'old': nom, 'new': None},
                         {'field': 'devis',
                          'old': ', '.join(examen['partants']), 'new': None}],
                effet=effet(examen))
            ventes_suppression.supprimer_devis_du_client(client, request.user)
            vue.perform_destroy(client)
    except ventes_suppression.ClientRetenu as exc:
        return _refus_retenu(exc.retenus)
    except ProtectedError as exc:  # retenu plus loin dans la cascade
        objets = sorted({str(o) for o in exc.protected_objects})
        return _refus_retenu(examiner(client)['retient'] or objets[:_MAX_REFS])
    return Response(status=status.HTTP_204_NO_CONTENT)
