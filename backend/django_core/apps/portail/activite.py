"""ACT-1 — ce que les clients font par leurs liens, en UN endroit pour le bureau.

Un journal lu, jamais une alerte : ce qui attend un geste sonne déjà par les
Notifications et n'est pas répété ici. Rien n'est recopié : chaque ligne vient de
là où le geste est enregistré ; un document remis au client est noté au journal
d'audit, seul endroit où le portail écrit pour cet écran."""
from datetime import timedelta

from django.contrib.contenttypes.models import ContentType
from django.utils import timezone

from .models import AvisVirementPortail, DemandeTicketPortail, DocumentClientPortail, LienDossierClient

JOURS = 90
#: Les plus récentes ; au-delà, la fiche du client garde tout.
MAXIMUM = 500


def noter_document(lien, nom):
    """Le client a reçu ce document par « Votre dossier ». Personne n'est connecté."""
    from apps.audit.models import AuditLog
    from apps.audit.recorder import record
    record(AuditLog.Action.EXPORT, instance=lien, company=lien.company, user=None,
           object_repr='Votre dossier', detail=nom, via_portail=True)


def _ouvertures(company, clients, depuis):
    from apps.installations.liens_envoyes import liens_de_suivi

    from .lien_dossier import liens_de_dossier
    for lien in liens_de_suivi(company, clients) + liens_de_dossier(company, clients):
        suivi = lien['type'] == 'suivi'
        nom = 'Votre dossier'
        if suivi:
            nom = ' · '.join(x for x in ('Suivi du chantier', lien['lieu'], lien['objet']) if x)
        ou = f"/chantiers?id={lien['chantier']}" if suivi else '/portail/administration?onglet=liens-envoyes'
        # La dernière ouverture seulement : chaque lecture n'est pas comptée (PT-45).
        if lien['derniere_ouverture']:
            yield lien['derniere_ouverture'], 'lien_ouvert', lien['client'], nom, ou


def _documents(company, clients, depuis):
    from apps.audit.models import AuditLog
    liens = dict(LienDossierClient.objects.filter(
        company=company, client__in=clients).values_list('pk', 'client_id'))
    vus = set()
    for quand, objet, nom in AuditLog.objects.filter(
            company=company, action=AuditLog.Action.EXPORT, via_portail=True, timestamp__gte=depuis,
            content_type=ContentType.objects.get_for_model(LienDossierClient),
    ).order_by('-timestamp').values_list('timestamp', 'object_id', 'detail'):
        client = liens.get(int(objet)) if objet.isdigit() else None
        cle = (client, nom, timezone.localtime(quand).date())
        if client is None or cle in vus:  # relu le même jour : une ligne
            continue
        vus.add(cle)
        yield quand, 'document_ouvert', client, nom, f'/crm/clients?id={client}'


def _virements(company, clients, depuis):
    for a in AvisVirementPortail.objects.filter(
            company=company, facture__client__in=clients, date_creation__gte=depuis,
    ).select_related('facture'):
        yield (a.date_creation, 'virement_annonce', a.facture.client_id,
               f'Facture {a.facture.reference}', f'/ventes/factures?facture={a.facture_id}')


def _reponses_devis(company, clients, depuis):
    from apps.ventes.activity import CHAMP_REPONSE_CLIENT
    dits = {'refuser': 'devis_refuse', 'modifier': 'devis_a_modifier'}
    for client, devis, reference, quoi, quand in clients.filter(
            devis__activites__field=CHAMP_REPONSE_CLIENT, devis__activites__created_at__gte=depuis,
    ).values_list('pk', 'devis__pk', 'devis__reference', 'devis__activites__new_value',
                  'devis__activites__created_at'):
        if quoi in dits:
            yield quand, dits[quoi], client, f'Devis {reference}', f'/ventes/devis?devis={devis}'


def _pannes(company, clients, depuis):
    """Le premier mot du client ouvre la panne ; les suivants sont ses réponses."""
    from apps.sav.signalement_client import CHAMP_CLIENT
    for client, ticket, reference, description, mots, quand in clients.filter(
            tickets_sav__activites__field=CHAMP_CLIENT, tickets_sav__activites__created_at__gte=depuis,
    ).values_list('pk', 'tickets_sav__pk', 'tickets_sav__reference', 'tickets_sav__description',
                  'tickets_sav__activites__body', 'tickets_sav__activites__created_at'):
        premier = bool(description) and (mots or '').startswith(description)
        yield (quand, 'panne_signalee' if premier else 'message_sav', client,
               f'Ticket {reference}', f'/sav?id={ticket}')


def _portail_a_onglets(company, clients, depuis):
    for d in DocumentClientPortail.objects.filter(
            company=company, client__in=clients, date_depot__gte=depuis):
        yield (d.date_depot, 'document_depose', d.client_id, d.libelle or d.fichier_filename or 'Document',
               '/portail/administration?onglet=documents-client')
    for d in DemandeTicketPortail.objects.filter(
            company=company, client__in=clients, date_creation__gte=depuis):
        yield (d.date_creation, 'panne_signalee', d.client_id, d.sujet,
               '/portail/administration?onglet=demandes-ticket')


def du_bureau(company, clients, sav=True):
    """Les gestes des ``clients`` (queryset) depuis 90 jours, le plus récent d'abord.
    ``sav`` faux : la personne n'a pas le droit de lire l'après-vente."""
    from apps.installations.nom_client import nom_affiche_client
    depuis = timezone.now() - timedelta(days=JOURS)
    clients = clients.filter(is_anonymized=False)
    sources = [_ouvertures, _documents, _virements, _reponses_devis]
    if sav:
        sources += [_pannes, _portail_a_onglets]
    gestes = sorted({g for source in sources for g in source(company, clients, depuis) if g[0] >= depuis},
                    key=lambda g: g[0], reverse=True)[:MAXIMUM]
    noms = {pk: nom_affiche_client(prenom, nom) for pk, prenom, nom in clients.filter(
        pk__in={g[2] for g in gestes}).values_list('pk', 'prenom', 'nom')}
    return [{'quand': quand, 'geste': geste, 'client': client, 'client_nom': noms.get(client, ''),
             'objet': objet, 'lien': ou} for quand, geste, client, objet, ou in gestes]
