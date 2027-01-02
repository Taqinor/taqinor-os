"""MATIN-1 — ce qui attend le bureau dans le portail client, sur un seul écran.

Rien n'est recopié : chaque partie est lue là où elle vit. Un droit qui manque rend
``None`` (l'écran tait la partie), jamais une liste vide qui dirait « rien n'attend »."""
from datetime import timedelta

from django.utils import timezone

from .models import DemandeTicketPortail, InvitationPortail

JOURS_INVITES = 30


def _liens(company, clients, dossier):
    from apps.installations.liens_envoyes import liens_de_suivi

    from .lien_dossier import liens_de_dossier
    lignes = liens_de_suivi(company, clients) + (liens_de_dossier(company, clients) if dossier else [])
    return sorted((x for x in lignes if x['demande_le']), key=lambda x: x['demande_le'])


def _pannes(user):
    """Les pannes dites par un lien, et les demandes de l'espace à onglets : à confier d'abord.
    Mêmes fiches que les deux écrans où elles s'ouvrent : tickets visibles, demandes de la société."""
    from apps.installations.nom_client import nom_affiche_client
    from apps.sav.signalement_client import pannes_ouvertes_du_bureau
    lignes = [{**p, 'lien': f"/sav?id={p.pop('ticket_id')}"} for p in pannes_ouvertes_du_bureau(user)]
    lignes += [{
        'client_nom': nom_affiche_client(d.client.prenom, d.client.nom), 'objet': d.sujet, 'texte': d.description or '',
        'etat': d.get_statut_display(), 'confie_a': None, 'depuis': d.date_creation,
        'lien': '/portail/administration?onglet=demandes-ticket',
    } for d in DemandeTicketPortail.objects.filter(
        company=user.company, client__is_anonymized=False,
        statut=DemandeTicketPortail.Statut.SOUMISE).select_related('client')]
    return sorted(lignes, key=lambda x: (x['confie_a'] is not None, x['depuis']))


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


def du_bureau(user, clients, *, responsable, ventes, sav, crm):
    """Chaque partie, ou ``None`` si la personne n'a pas le droit de la lire."""
    from .avis_virement import pour_le_bureau
    company = user.company
    virements = pour_le_bureau(company, clients) if responsable and ventes else None
    return {
        'virements': virements and [v for v in virements if v['a_verifier']],
        'liens': _liens(company, clients, responsable) if ventes else None,
        'pannes': _pannes(user) if responsable and sav else None,
        'invites': _invites(company, clients) if responsable and crm else None}
