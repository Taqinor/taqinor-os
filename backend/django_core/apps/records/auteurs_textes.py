"""Qui est le dernier auteur d'un texte libre de `records`
(``core.texte_libre``) : la dernière retouche journalisée, sinon le créateur
de la ligne. Une retouche faite par un autre que l'auteur en place est écrite
dans le chatter générique (``journaliser_retouches``)."""
from django.contrib.contenttypes.models import ContentType

from core.texte_libre import auteur, declarer_auteur

from .models import Activity

#: Les champs de texte libre qu'un PATCH peut retoucher.
CHAMPS_ACTIVITE = ('summary', 'note')
CHAMPS_COMMENTAIRE = ('body',)


def _retouche(objet, champ):
    return (Activity.objects
            .filter(content_type=ContentType.objects.get_for_model(type(objet)),
                    object_id=objet.pk, kind=Activity.Kind.MODIFICATION, field=champ)
            .order_by('-pk'))


def _auteur(champ_createur):
    def auteur_du_champ(objet, champ):
        if objet.pk is None:
            return None
        ligne = _retouche(objet, champ).values_list('created_by_id', flat=True)[:1]
        return ligne[0] if ligne else getattr(objet, champ_createur)
    return auteur_du_champ


def journaliser_retouches(objet, avant, user):
    """``avant`` : {champ: valeur avant sauvegarde}. Chaque champ changé par un
    autre que son auteur reçoit une ligne (sans le texte) qui le désigne."""
    from .services import log_activity
    for champ, ancienne in avant.items():
        if (getattr(objet, champ) or '') == (ancienne or ''):
            continue
        if auteur(objet, champ) == user.pk:
            continue
        log_activity(objet, Activity.Kind.MODIFICATION, user=user, field=champ,
                     field_label='Texte retouché', company=objet.company)


def declarer():
    declarer_auteur('records.activity', _auteur('created_by_id'))
    declarer_auteur('records.comment', _auteur('author_id'))
    # Le nom d'un fichier ne se retouche pas : son auteur est qui l'a déposé
    # (déjà sur la ligne, donc aucune requête par pièce dans une liste).
    declarer_auteur('records.attachment', lambda piece, champ: piece.uploaded_by_id)
