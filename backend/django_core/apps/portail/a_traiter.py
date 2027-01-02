"""MATIN-1 — ce qui attend le bureau dans le portail client, sur un seul écran.

Rien n'est recopié : chaque partie est lue là où elle vit. Un droit qui manque rend
``None`` (l'écran tait la partie), jamais une liste vide qui dirait « rien n'attend »."""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from .models import DemandeTicketPortail, InvitationPortail

JOURS_INVITES = 30


def _liens(company, clients, dossier):
    from apps.installations.liens_envoyes import liens_de_suivi

    from .lien_dossier import liens_de_dossier
    lignes = liens_de_suivi(company, clients) + (liens_de_dossier(company, clients) if dossier else [])
    return sorted((x for x in lignes if x['demande_le']), key=lambda x: x['demande_le'])


def _pannes(user, tickets, demandes):
    """Les pannes dites par un lien, et les demandes de l'espace à onglets : à confier d'abord.
    Mêmes fiches que les deux écrans où elles s'ouvrent : tickets visibles, demandes de la société."""
    from apps.installations.nom_client import nom_affiche_client
    from apps.sav.signalement_client import pannes_ouvertes_du_bureau
    dites = pannes_ouvertes_du_bureau(user) if tickets else []
    lignes = [{**p, 'lien': f"/sav?id={p.pop('ticket_id')}"} for p in dites]
    lignes += [{
        'client_nom': nom_affiche_client(d.client.prenom, d.client.nom), 'objet': d.sujet, 'texte': d.description or '',
        'etat': d.get_statut_display(), 'confie_a': None, 'depuis': d.date_creation,
        'lien': '/portail/administration?onglet=demandes-ticket',
    } for d in DemandeTicketPortail.objects.filter(
        company=user.company, client__is_anonymized=False,
        statut=DemandeTicketPortail.Statut.SOUMISE).select_related('client')] if demandes else []
    return sorted(lignes, key=lambda x: (x['confie_a'] is not None, x['depuis']))


def _pannes_de_ses_clients(clients):
    """Question U (fondateur, 02/01/2027) — la commerciale lit qu'un de SES clients a signalé un
    problème, et où il en est : une ligne par problème, l'état du ticket dès qu'il y en a un. Ni
    adresse à ouvrir, ni nom à qui c'est confié, ni geste, ni montant écrit dans le texte."""
    from apps.installations.nom_client import nom_affiche_client
    from apps.sav.signalement_client import CHAMP_CLIENT
    from core.montants_ecrits import sans_montant_pour_lecteur_sans_droit
    from core.texte_libre import MENTION
    ticket, statuts = clients.model._meta.get_field('tickets_sav').related_model, DemandeTicketPortail.Statut
    lignes = {}
    for pk, prenom, nom, objet, texte, statut, depuis in clients.filter(
            tickets_sav__activites__field=CHAMP_CLIENT, tickets_sav__created_by__isnull=True,
            tickets_sav__annule=False, tickets_sav__type=ticket.Type.CORRECTIF,
            tickets_sav__statut__in=ticket.OPEN_STATUTS,
    ).values_list('tickets_sav__pk', 'prenom', 'nom', 'tickets_sav__reference', 'tickets_sav__description',
                  'tickets_sav__statut', 'tickets_sav__date_creation'):
        lignes['ticket', pk] = prenom, nom, objet, texte, depuis, ticket.Statut(statut).label
    # Dite dans l'espace à onglets : ses mots à lui, et l'état du ticket lié (rouvert, il revient).
    for d in DemandeTicketPortail.objects.filter(
            Q(ticket__isnull=True, statut__in=(statuts.SOUMISE, statuts.PRISE_EN_CHARGE))
            | Q(ticket__annule=False, ticket__statut__in=ticket.OPEN_STATUTS),
            client__in=clients).exclude(statut=statuts.REFUSEE).select_related('client', 'ticket'):
        etat = (d.ticket.get_statut_display() if d.ticket
                else 'Pas encore prise en charge' if d.statut == statuts.SOUMISE else d.get_statut_display())
        lignes[('ticket', d.ticket_id) if d.ticket else ('demande', d.pk)] = (
            d.client.prenom, d.client.nom, d.sujet, d.description, d.date_creation, etat)

    def sans_montant(texte):
        return sans_montant_pour_lecteur_sans_droit(texte, MENTION) if texte else ''
    return sorted(({
        'client_nom': nom_affiche_client(prenom, nom), 'objet': sans_montant(objet), 'texte': sans_montant(texte),
        'etat': etat, 'confie_a': None, 'depuis': depuis, 'lien': None,
    } for prenom, nom, objet, texte, depuis, etat in lignes.values()), key=lambda x: x['depuis'])


def _invites(company, clients):
    """Les collègues que les clients ont invités : ils lisent les mêmes montants que lui."""
    from apps.installations.nom_client import nom_affiche_client
    lignes = []
    for i in (InvitationPortail.objects.filter(
            company=company, compte_portail_client__client__in=clients, compte_portail_client__actif=True,
            created_at__gte=timezone.now() - timedelta(days=JOURS_INVITES))
            .exclude(statut=InvitationPortail.Statut.REVOQUEE)
            .select_related('compte_portail_client__client').order_by('-created_at')):
        client = i.compte_portail_client.client
        accepte = i.statut == InvitationPortail.Statut.ACCEPTEE
        lignes.append({
            'client_nom': nom_affiche_client(client.prenom, client.nom), 'email': i.email,
            'role': i.get_role_display(), 'etat': 'acceptee' if accepte else 'expiree' if i.expiree else 'en_attente',
            'depuis': i.date_acceptation if accepte else i.created_at})
    return lignes


def du_bureau(user, clients, *, dossier, virements, liens, tickets, demandes, invites, pannes_lues=False):
    """Chaque partie, ou ``None`` si l'écran où elle vit est fermé à la personne. ``pannes_lues`` :
    elle lit les problèmes de ses clients sans les traiter."""
    from .avis_virement import pour_le_bureau
    company, joignables = user.company, clients.filter(is_anonymized=False)
    return {
        'virements': [v for v in pour_le_bureau(company, clients) if v['a_verifier']] if virements else None,
        'liens': _liens(company, joignables, dossier) if liens else None,
        'pannes': (_pannes_de_ses_clients(joignables) if pannes_lues
                   else _pannes(user, tickets, demandes) if tickets or demandes else None),
        'invites': _invites(company, joignables) if invites else None}
