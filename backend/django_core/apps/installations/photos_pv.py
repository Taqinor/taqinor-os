"""D-CHL5-96 — une photo portée par un procès-verbal SIGNÉ ne se retire plus.

« Interdit à l'équipe ; le Directeur seul, par passe-outre, avec une ligne au
journal. » Deux photos sont concernées : celle d'une réserve ouverte à la
signature du PV de réception (les seules que le PV énonce), et celle de la
preuve d'une livraison signée. UNE règle (``photos_figees``), lue par toutes
les routes qui retirent ou remplacent une photo et par la réponse qui éteint le
bouton de l'écran.
"""
from dataclasses import dataclass

from django.db.models import Count, Max, Q

from core import passe_outre

MESSAGE_RESERVE = (
    'Cette photo est portée par une réserve du PV de réception signé : elle '
    'ne se retire plus et ne se remplace plus.')
MESSAGE_LIVRAISON = (
    'Cette photo prouve une livraison signée par le client : elle ne se '
    'retire plus et ne se remplace plus.')
EFFET_RETRAIT = (
    'La photo part à la corbeille, d’où elle peut revenir. Le document '
    'signé par le client ne change pas.')
EFFET_REMPLACEMENT = (
    'La nouvelle photo prend sa place ; l’ancienne reste sur le chantier. Le '
    'document signé par le client ne change pas.')


@dataclass(frozen=True)
class PhotoFigee:
    """Pourquoi la photo ne bouge plus, et le chantier du document signé."""
    raison: str
    chantier: object


def _signatures(chantiers):
    """``{chantier_id: (signé, le)}`` : le PV de réception de chaque chantier,
    signé sur le chantier ou par l'acte du dossier contractuel. ``le`` : la
    dernière signature connue, ``None`` quand aucune n'est datée."""
    from .models import Installation
    acte = Q(actes_contractuels__type='pv_reception',
             actes_contractuels__statut='signe')
    lignes = Installation.objects.filter(pk__in=chantiers).annotate(
        actes_signes=Count('actes_contractuels', filter=acte),
        acte_signe_le=Max('actes_contractuels__signe_le', filter=acte),
    ).values_list('pk', 'signe_le', 'actes_signes', 'acte_signe_le')
    return {
        pk: (bool(signe_le or actes),
             max((d for d in (signe_le, acte_le) if d), default=None))
        for pk, signe_le, actes, acte_le in lignes}


def _preuve_signee(preuve):
    """La règle de ``PreuveLivraisonViewSet.destroy_guard_message``."""
    return bool(preuve.horodatage and (
        (preuve.signature_data or '').strip()
        or (preuve.signataire_nom or '').strip()))


def _ouverte_a(reserve, le):
    """La réserve était-elle ouverte à l'instant ``le`` de la signature ?"""
    return not any(fin and fin < le for fin in (reserve.resolue_le, reserve.retiree_le))


def photos_figees(pieces):
    """PUBLIC — ``{id de pièce: PhotoFigee}`` pour les ``pieces`` (d'une même
    société) qu'un document signé porte. Au plus trois requêtes, quel que soit
    leur nombre."""
    from .models import PreuveLivraison, Reserve
    pieces = {piece.pk: piece for piece in pieces}
    if not pieces:
        return {}
    societes = {piece.company_id for piece in pieces.values()}
    figees = {}
    for preuve in PreuveLivraison.objects.filter(
            photo_id__in=pieces, company_id__in=societes,
    ).select_related('livraison__installation'):
        if _preuve_signee(preuve):
            figees[preuve.photo_id] = PhotoFigee(
                MESSAGE_LIVRAISON, preuve.livraison.installation)
    portees = [
        (reserve, chantier) for reserve in Reserve.objects.filter(
            photo_id__in=pieces, company_id__in=societes,
        ).select_related('installation', 'intervention__installation')
        if (chantier := reserve.installation or getattr(
            reserve.intervention, 'installation', None)) is not None]
    signatures = _signatures({c.pk for _, c in portees}) if portees else {}
    for reserve, chantier in portees:
        signe, le = signatures.get(chantier.pk, (False, None))
        piece = pieces[reserve.photo_id]
        # Signature sans date connue : dans le doute, la photo reste.
        if signe and (le is None or (
                reserve.date_creation <= le and piece.created_at <= le
                and _ouverte_a(reserve, le))):
            figees[piece.pk] = PhotoFigee(MESSAGE_RESERVE, chantier)
    return figees


def photo_figee(piece):
    """PUBLIC — ``PhotoFigee`` de cette pièce, ou ``None``."""
    return photos_figees([piece]).get(piece.pk) if piece is not None else None


def exiger_retirable(piece, *, user=None, request=None, remplacee=False):
    """PUBLIC — LA garde, à appeler dans la transaction du retrait. Photo
    libre : rien. Portée par un document signé : 409 qui dit pourquoi, marqué
    pour le Directeur ; avec son passe-outre, une ligne au journal, et le PV
    signé d'abord gardé tel quel (``garder_le_pv_signe``)."""
    figee = photo_figee(piece)
    if figee is None:
        return
    from .pieces_retirees import nom_sans_montant
    from .views.commissioning import garder_le_pv_signe
    geste = 'Remplacement' if remplacee else 'Retrait'
    passe_outre.franchir(
        {'detail': figee.raison}, request=request, user=user,
        objet=figee.chantier,
        effet=EFFET_REMPLACEMENT if remplacee else EFFET_RETRAIT,
        geste=(f"{geste} d'une photo portée par un document signé du chantier "
               f'{figee.chantier.reference} : {nom_sans_montant(piece)}'))
    garder_le_pv_signe(figee.chantier, figee.raison, cle='detail')


def refuser_a_l_equipe(piece, user):
    """La photo figée d'un compte qui n'est pas Directeur : le 409, tout de
    suite (avant de lui demander quoi que ce soit). Renvoie la ``PhotoFigee``
    du Directeur, ``None`` pour une photo libre."""
    figee = photo_figee(piece)
    if figee is not None and not passe_outre.est_directeur(user):
        raise passe_outre.refus({'detail': figee.raison}, user=user)
    return figee
