"""Retirer une photo ou un fichier de la fiche d'un chantier, et l'y remettre.

Règle du fondateur : rien n'est supprimé. Le retrait pose une marque
(``PieceChantierRetiree``) ; la pièce et son fichier stocké restent. La marque
part à la corbeille commune (``apps.trash``) par l'événement
``record_soft_deleted``, et en revient par le restaurateur déclaré dans
``apps.py``. Aucune corbeille propre au chantier.

D-CHL5-101 — le mémo vocal d'une intervention suit le même chemin : la ligne
(``core.models.SoftDeleteModel``), le son et la transcription restent.
"""
from django.db import models, transaction
from django.utils import timezone

CLE = 'installations.piecechantierretiree'
CLE_MEMO = 'installations.voicememo'


def _marques_en_vigueur():
    from .models import PieceChantierRetiree
    return PieceChantierRetiree.objects.filter(restauree_le__isnull=True)


def sans_pieces_retirees(qs, champ='pk'):
    """PUBLIC — un queryset de ``records.Attachment`` sans les pièces retirées
    de leur chantier, ni le son d'un mémo à la corbeille. ``champ`` : celui qui
    porte la pièce quand ``qs`` est celui d'un autre modèle."""
    from .models import VoiceMemo
    sons = VoiceMemo.all_objects.filter(is_deleted=True, audio__isnull=False)
    return (qs.exclude(**{f'{champ}__in': _marques_en_vigueur().values('attachment_id')})
            .exclude(**{f'{champ}__in': sons.values('audio_id')}))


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
    if marque.restauree_le is None and _chantier_de(marque.attachment) is None:
        # L'intervention qui portait la pièce n'existe plus : rien à quoi la
        # rendre, la corbeille ne l'annonce pas restaurée.
        return None
    if marque.restauree_le is None:
        from .photos_client import garder_le_maximum
        _rattacher(marque)
        garder_le_maximum(marque.attachment_id)
        marque.restauree_le = timezone.now()
        marque.save(update_fields=['restauree_le', 'updated_at'])
    return marque


def remettre(piece, user):
    """PUBLIC — « Annuler » un retrait : la pièce revient sur la fiche par la
    corbeille commune, qui ferme son entrée et écrit au fil. 409 si elle ne
    peut plus revenir."""
    from apps.trash.selectors import entree_de
    from apps.trash.services import restaurer
    from core.conflit_etat import ConflitEtat
    with transaction.atomic():
        marque = _marques_en_vigueur().filter(attachment_id=piece.pk).first()
        if marque is None:
            return piece
        entree = entree_de(marque)
        if entree is None or restaurer(entree, user=user) is None:
            raise ConflitEtat('Cette pièce a quitté la corbeille : elle ne peut plus être remise sur la fiche.')
    return piece


def noter_restauration(marque, user):
    """Ligne au fil : qui a remis la pièce sur la fiche. Une pièce
    d'intervention : la ligne aussi au journal de l'intervention, qui dit
    qu'elle était partie."""
    from .models import Intervention
    piece = marque.attachment
    objet, _, restaure = _mots(piece)
    interv = (Intervention.objects.filter(pk=piece.object_id, installation_id=marque.installation_id).first()
              if piece.content_type.model == 'intervention' else None)
    _noter_partout(marque.installation, interv, user,
                   f'{objet} {restaure} depuis la corbeille : {nom_sans_montant(piece)}')


def _noter_partout(chantier, interv, user, texte):
    from . import activity, intervention_activity
    auteur = user if getattr(user, 'pk', None) else None
    activity.log_note(chantier, auteur, texte)
    if interv is not None:
        intervention_activity.log_note(interv, auteur, texte)


# ── Mémo vocal (D-CHL5-101) ──────────────────────────────────────────────────

def _nom_du_memo(memo):
    """D'où vient le mémo, jamais ce qu'il dit (un montant peut y être écrit)."""
    interv = memo.intervention
    jour = f" du {interv.date_prevue.strftime('%d/%m/%Y')}" if interv.date_prevue else ''
    return f'{interv.get_type_intervention_display()}{jour}'


def _liens_du_memo():
    """``(clé, modèle, champ)`` de ce qui cite un mémo sans lui appartenir
    (réserve, justification d'une ligne de consommation)."""
    from .models import ConsommationLigne, Reserve
    return (('installations.consommationligne.justification_memo', ConsommationLigne, 'justification_memo'),
            ('installations.reserve.memo', Reserve, 'memo'))


def retirer_memo(memo, user):
    """PUBLIC — met le mémo à la corbeille commune, sans rien détruire : il
    quitte toutes les lectures (``VoiceMemo.objects``), et ce qui le citait en
    est détaché comme lorsqu'il était effacé."""
    from core.events import record_soft_deleted

    from .activity import log_note
    from .models import VoiceMemo
    auteur = user if getattr(user, 'pk', None) else None
    chantier = memo.intervention.installation
    with transaction.atomic():
        if VoiceMemo.objects.select_for_update().filter(pk=memo.pk).first() is None:
            return  # déjà à la corbeille
        liens = {}
        for cle, modele, champ in _liens_du_memo():
            lignes = modele._base_manager.filter(**{champ: memo})
            ids = list(lignes.values_list('pk', flat=True))
            if ids:
                liens[cle] = ids
                lignes.update(**{champ: None})
        memo.liens_retires = liens
        memo.save(update_fields=['liens_retires'])
        # ``record=False`` : une seule corbeille, la commune ; elle seule dit au
        # fil qui restaure (``record_restored``).
        memo.soft_delete(auteur, record=False)
        nom = _nom_du_memo(memo)
        log_note(chantier, auteur, f'Mémo vocal mis à la corbeille : {nom}')
        record_soft_deleted.send(
            sender=VoiceMemo, instance=memo, company=chantier.company, user=auteur,
            type_libelle='Mémo vocal', libelle=f'{nom} · {chantier.reference}'[:255], donnees={})


def restaurer_memo(element):
    """Restaurateur de la corbeille : le mémo revient à son intervention avec
    son enregistrement et sa transcription, et à ce qui le citait, sauf où un
    autre a pris la place."""
    from .models import VoiceMemo
    memo = (VoiceMemo.all_objects.select_for_update(of=('self',))
            .filter(pk=element.object_id, intervention__company=element.company).first())
    if memo is None or not memo.is_deleted:
        return memo
    memo.restore()
    for cle, modele, champ in _liens_du_memo():
        if memo.liens_retires.get(cle):
            modele._base_manager.filter(
                pk__in=memo.liens_retires[cle], **{f'{champ}__isnull': True},
            ).update(**{champ: memo})
    memo.liens_retires = {}
    memo.save(update_fields=['liens_retires'])
    return memo


def noter_restauration_memo(memo, user):
    """Ligne au fil du chantier et au journal de l'intervention."""
    _noter_partout(memo.intervention.installation, memo.intervention, user,
                   f'Mémo vocal restauré depuis la corbeille : {_nom_du_memo(memo)}')
