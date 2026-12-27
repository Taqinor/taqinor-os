"""Retirer une photo ou un fichier de la fiche d'un chantier, et l'y remettre.

Règle du fondateur : rien n'est supprimé. Le retrait pose une marque
(``PieceChantierRetiree``) ; la pièce et son fichier stocké restent. La marque
part à la corbeille commune (``apps.trash``) par l'événement
``record_soft_deleted``, et en revient par le restaurateur déclaré dans
``apps.py``. Aucune corbeille propre au chantier.
"""
from django.db import models, transaction
from django.utils import timezone

CLE = 'installations.piecechantierretiree'


def _marques_en_vigueur():
    from .models import PieceChantierRetiree
    return PieceChantierRetiree.objects.filter(restauree_le__isnull=True)


def sans_pieces_retirees(qs):
    """PUBLIC — un queryset de ``records.Attachment`` sans les pièces retirées
    de leur chantier."""
    return qs.exclude(pk__in=_marques_en_vigueur().values('attachment_id'))


def avec_marque_retrait(qs):
    """Le même queryset, chaque pièce disant si elle est retirée
    (``est_retiree``) : le fil garde l'ajout d'une photo retirée depuis."""
    return qs.annotate(est_retiree=models.Exists(
        _marques_en_vigueur().filter(attachment_id=models.OuterRef('pk'))))


def selon_retrait(qs, avec_retirees):
    """Les pièces en place, ou toutes (``avec_retirees``), chacune marquée."""
    return avec_marque_retrait(qs) if avec_retirees else sans_pieces_retirees(qs)


def nom_sans_montant(piece):
    """Le nom du fichier, lu ensuite par d'autres comptes (fil, corbeille) :
    aucun montant écrit n'y passe, quel que soit celui qui retire. Le préfixe
    technique du créneau d'une photo d'intervention n'est pas un nom."""
    from core import montants_ecrits
    from core.texte_libre import MENTION
    from .field_services import _SLOT_PREFIX, _SLOT_SEP
    nom = piece.filename or 'fichier sans nom'
    if nom.startswith(_SLOT_PREFIX) and _SLOT_SEP in nom:
        nom = nom.split(_SLOT_SEP, 1)[1]
    lisible = nom.replace('_', ' ')
    if not montants_ecrits.portees(lisible):
        return nom
    return montants_ecrits.sans_montant(lisible, MENTION, expression=True)


def _mots(piece):
    """(« Photo », « retirée », « restaurée »), ou au masculin pour un fichier."""
    if (piece.mime or '').startswith('image/'):
        return 'Photo', 'retirée', 'restaurée'
    return 'Fichier', 'retiré', 'restauré'


def _references():
    """Les champs de cette app qui pointent une pièce sans lui appartenir
    (photo d'une réserve, plaque d'un relevé…) : vidés au retrait, rendus à la
    restauration."""
    from apps.records.selectors import champs_pointant_une_piece
    return champs_pointant_une_piece('installations')


def _detacher(piece):
    """Détache la pièce de ce qui la montre et renvoie de quoi la rattacher."""
    from .field_capture import preuve_checklist_retiree
    from .models import PhotoChecklistMeta
    liens = {}
    references = {}
    for cle, modele, champ in _references():
        lignes = modele._base_manager.filter(**{champ: piece})
        ids = list(lignes.values_list('pk', flat=True))
        if ids:
            references[cle] = ids
            lignes.update(**{champ: None})
    if references:
        liens['references'] = references
    meta = PhotoChecklistMeta.objects.filter(attachment=piece).first()
    if meta is not None and meta.checklist_item_id:
        liens['etape'] = meta.checklist_item_id
        PhotoChecklistMeta.objects.filter(pk=meta.pk).update(checklist_item=None)
        # ``meta`` porte encore l'étape : même règle que pour une photo détruite
        # (étape à photo obligatoire décochée quand il n'en reste aucune).
        preuve_checklist_retiree(meta)
    return liens


def _rattacher(marque):
    """Rend la pièce à ce qui la montrait, sauf où une autre a pris la place."""
    from .models import ChantierChecklistItem, PhotoChecklistMeta
    references = marque.liens.get('references') or {}
    for cle, modele, champ in _references():
        if references.get(cle):
            modele._base_manager.filter(
                pk__in=references[cle], **{f'{champ}__isnull': True},
            ).update(**{champ: marque.attachment_id})
    etape = ChantierChecklistItem.objects.filter(
        pk=marque.liens.get('etape'), installation_id=marque.installation_id).first()
    if etape is not None:
        PhotoChecklistMeta.objects.filter(
            attachment_id=marque.attachment_id, checklist_item__isnull=True,
        ).update(checklist_item=etape)


def _chantier_de(piece):
    """Le chantier de la fiche qui porte ``piece`` : le sien, ou celui de son
    intervention (``object_id`` n'est alors pas un numéro de chantier)."""
    from .models import Installation, Intervention
    if piece.content_type.model == 'intervention':
        interv = Intervention.objects.filter(
            pk=piece.object_id, company_id=piece.company_id).select_related('installation').first()
        return interv and interv.installation
    return Installation.objects.filter(
        pk=piece.object_id, company_id=piece.company_id).first()


def retirer(piece, user, chantier=None):
    """PUBLIC — retire ``piece`` de la fiche de son chantier : marque, ligne au
    fil (qui, quand), entrée de corbeille. Renvoie la marque ; ``None`` si le
    chantier n'existe plus. Une pièce déjà retirée garde sa marque.
    ``chantier`` : par défaut, celui de la fiche ou de l'intervention qui la
    porte (``_chantier_de``).
    D-CHL5-96 : portée par un document signé, 409 sauf passe-outre."""
    from apps.records.models import Attachment
    from core.events import record_soft_deleted

    from .activity import log_note
    from .models import PieceChantierRetiree
    from .photos_pv import exiger_retirable
    chantier = chantier or _chantier_de(piece)
    if chantier is None:
        return None
    auteur = user if getattr(user, 'pk', None) else None
    with transaction.atomic():
        Attachment.objects.select_for_update().get(pk=piece.pk)
        deja = _marques_en_vigueur().filter(attachment=piece).first()
        if deja is not None:
            return deja
        exiger_retirable(piece, user=user)
        nom, (objet, retire, _) = nom_sans_montant(piece), _mots(piece)
        marque = PieceChantierRetiree.objects.create(
            company=chantier.company, installation=chantier, attachment=piece,
            retiree_par=auteur, liens=_detacher(piece))
        log_note(chantier, auteur, f'{objet} {retire} du chantier : {nom}')
        record_soft_deleted.send(
            sender=PieceChantierRetiree, instance=marque, company=chantier.company,
            user=auteur, type_libelle=f'{objet} de chantier',
            libelle=f'{nom} · {chantier.reference}'[:255], donnees={})
    return marque


def restaurer_piece(element):
    """Restaurateur de la corbeille (``apps.trash.registry``) : la pièce
    revient sur la fiche. Une étape décochée le reste : cocher est un geste."""
    from .models import PieceChantierRetiree
    marque = (PieceChantierRetiree.objects.select_for_update()
              .filter(pk=element.object_id, company=element.company).first())
    if marque is None:
        return None
    if marque.restauree_le is None:
        _rattacher(marque)
        marque.restauree_le = timezone.now()
        marque.save(update_fields=['restauree_le', 'updated_at'])
    return marque


def noter_restauration(marque, user):
    """Ligne au fil : qui a remis la pièce sur la fiche."""
    from .activity import log_note
    objet, _, restaure = _mots(marque.attachment)
    log_note(marque.installation, user if getattr(user, 'pk', None) else None,
             f'{objet} {restaure} depuis la corbeille : {nom_sans_montant(marque.attachment)}')
