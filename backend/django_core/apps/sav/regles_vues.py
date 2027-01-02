"""Petites règles sorties de ``views.py`` (fichier au plafond de taille, C20).

- ``poser_dates_statut`` : dates d'une réclamation fournisseur (ASAV37).
- ``refus_fusion_doublon_facture`` : texte du refus de fusion d'un doublon
  déjà facturé (ACSV57).
- ``portee_du_parc`` : qui LIT quels appareils (D-ACSV-2, D22).
- ``refus_appareil_hors_chantier`` : l'appareil d'un ticket est de son
  chantier (D22).
"""
from django.db.models import F, Q
from django.utils import timezone

from authentication.scoping import visible_user_ids
from core.numbering import est_reference_provisoire

from .droits_sav import est_bureau
from .models import Ticket, WarrantyClaim


def poser_dates_statut(claim):
    """ASAV37 — le serveur pose ``date_envoi_fournisseur`` (envoi) et
    ``date_resolution`` (résolu / refusé) à la transition, si vides
    (date locale Maroc). Quitter résolu / refusé vide ``date_resolution``.
    Éditer un autre champ ne les touche pas."""
    champs = []
    aujourdhui = timezone.localdate()
    if (claim.statut == WarrantyClaim.Statut.ENVOYE
            and not claim.date_envoi_fournisseur):
        claim.date_envoi_fournisseur = aujourdhui
        champs.append('date_envoi_fournisseur')
    clos = claim.statut in (WarrantyClaim.Statut.RESOLU,
                            WarrantyClaim.Statut.REFUSE)
    if clos != bool(claim.date_resolution):
        claim.date_resolution = aujourdhui if clos else None
        champs.append('date_resolution')
    if champs:
        claim.save(update_fields=champs)


def refus_fusion_doublon_facture(company, facture_id):
    """ACSV57 — le refus cite la RÉFÉRENCE de la facture du doublon, jamais
    son identifiant interne ; une facture encore en brouillon (référence
    provisoire) ou introuvable n'affiche aucun numéro."""
    from apps.ventes.selectors import get_facture_scoped

    facture = get_facture_scoped(company, facture_id)
    if facture is None:
        precision = ''
    elif est_reference_provisoire(facture.reference):
        precision = ' (facture en brouillon)'
    else:
        precision = f' (facture {facture.reference})'
    return (f'Ce doublon est déjà facturé{precision} : '
            'annulez sa facture avant de fusionner.')


#: D22 — ce qu'un ticket confié ouvre sur l'appareil du chantier : ses
#: lectures, plus le relevé et l'arrêt que D7 ouvre au technicien. Le partage
#: QR n'y est pas : son GET crée un jeton public.
ACTIONS_D22 = (
    'list', 'retrieve', 'historique', 'fiabilite', 'disponibilite',
    'estimations_maintenance', 'releves_compteur', 'downtime',
    'cloturer_downtime')


def portee_du_parc(user, ids, action):
    """Appareils créés par soi ou l'équipe, OU d'un chantier visible
    (ACSV58, D-ACSV-2). D22 / XS-F4 : pour ``ACTIONS_D22``, aussi ceux du
    chantier d'un ticket non annulé confié à ``user`` ; un chantier d'un
    autre client que celui du ticket n'ouvre rien."""
    from apps.installations.selectors import chantiers_visibles

    portee = (Q(created_by__in=ids)
              | Q(installation__in=chantiers_visibles(user)))
    if action in ACTIONS_D22:
        portee |= Q(installation_id__in=_chantiers_des_tickets(user, {user.pk}))
    return portee


def _chantiers_des_tickets(user, ids):
    """Chantiers des tickets non annulés confiés à ``ids`` (D22 : lui seul ;
    contrats et retours : son équipe)."""
    return Ticket.objects.filter(
        company_id=user.company_id, technicien_responsable__in=ids,
        annule=False, installation__isnull=False,
        installation__client_id=F('client_id'),
    ).values('installation_id')


def contrats_lisibles(qs, user):
    """D8 (Reda, 02/01/2027) — hors bureau, les contrats des chantiers
    de son équipe seulement ; un contrat sans chantier suit ceux de son client. Une portée
    « toute la société » lit tout."""
    from apps.installations.selectors import chantiers_visibles

    ids = visible_user_ids(user)
    if ids is None or est_bureau(user):
        return qs
    chantiers = chantiers_visibles(user)
    clients = Ticket.objects.filter(
        company_id=user.company_id, technicien_responsable__in=ids,
        annule=False).values('client_id')
    return qs.filter(
        Q(installation__in=chantiers)
        | Q(installation_id__in=_chantiers_des_tickets(user, ids))
        | Q(installation__isnull=True) & (
            Q(client_id__in=chantiers.values('client_id'))
            | Q(client_id__in=clients)))


def retours_lisibles(qs, user):
    """D8 (Reda, 02/01/2027) — même portée pour les retours fabricant :
    l'appareil d'un de ses chantiers, ou un de ses tickets."""
    ids = visible_user_ids(user)
    if ids is None or est_bureau(user):
        return qs
    return retours_dans_la_portee(qs, user, ids)


def retours_dans_la_portee(qs, user, ids):
    from apps.installations.selectors import chantiers_visibles

    return qs.filter(
        Q(created_by__in=ids) | Q(equipement__created_by__in=ids)
        | Q(equipement__installation__in=chantiers_visibles(user))
        | Q(equipement__installation_id__in=_chantiers_des_tickets(user, ids))
        | Q(ticket__technicien_responsable__in=ids)
        | Q(ticket__created_by__in=ids))


def refus_appareil_hors_chantier(ticket, attrs):
    """D22 — texte du refus quand l'appareil lié n'est pas du chantier du
    ticket, sinon ``None``. Jugé seulement quand l'appareil ou le chantier
    CHANGE : un ticket ancien incohérent reste modifiable."""
    def valeur(champ):
        return attrs[champ] if champ in attrs else getattr(ticket, champ, None)

    if ticket is not None and all(
            getattr(attrs[champ], 'pk', None) == getattr(ticket, f'{champ}_id')
            for champ in ('equipement', 'installation') if champ in attrs):
        return None
    appareil, chantier = valeur('equipement'), valeur('installation')
    if appareil is None or chantier is None:
        return None
    if appareil.installation_id is not None:
        hors = appareil.installation_id != chantier.pk
    else:  # vente au comptoir : jamais celle d'un autre client.
        client = getattr(valeur('client'), 'pk', None)
        hors = appareil.client_vente_id not in (None, client)
    if not hors:
        return None
    return "Cet appareil n'appartient pas au chantier de ce ticket."
