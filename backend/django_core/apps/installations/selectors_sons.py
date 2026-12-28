"""Lecture, pour les autres apps, du verdict « ce son est réservé au bureau »
(``field_services.son_reserve``, seule règle) à partir de la PIÈCE JOINTE :
le téléchargement générique de ``records`` et l'import dans la GED ne
connaissent que la pièce, pas le mémo qui la porte. Un mémo à la corbeille
compte (``all_objects``) : son enregistrement, gardé, reste réservé."""
from types import SimpleNamespace

#: Un compte interne sans aucun droit, auteur de rien : ce qui lui est réservé
#: l'est pour quiconque n'a pas le droit de voir les montants.
_SANS_AUCUN_DROIT = SimpleNamespace(
    pk=None, is_authenticated=True, is_superuser=False,
    role_id=-1, role=SimpleNamespace(permissions=()))


def piece_est_un_son_reserve(piece_id, user):
    """La pièce jointe est-elle le son d'un mémo réservé pour ``user`` ?
    Aucune requête pour qui voit les montants. L'appelant a déjà borné la
    pièce à la société du compte."""
    from core import texte_libre

    from .field_services import son_reserve
    from .models import VoiceMemo
    if not texte_libre.masque(user):
        return False
    return any(son_reserve(memo, user) for memo in VoiceMemo.all_objects.filter(audio_id=piece_id))


def sons_reserves_au_bureau(company=None):
    """Hors requête (commande, tâche) : les ids des pièces jointes qui sont le
    son d'un mémo réservé à qui voit les montants, d'une société ou de toutes."""
    from .field_services import son_reserve
    from .models import VoiceMemo
    memos = VoiceMemo.all_objects.filter(audio__isnull=False)
    if company is not None:
        memos = memos.filter(audio__company=company)
    return {memo.audio_id for memo in memos.iterator() if son_reserve(memo, _SANS_AUCUN_DROIT)}


def cles_des_sons_reserves(user):
    """Les clés de stockage des sons de mémos réservés pour ``user``, dans sa
    société : une copie dans la GED se reconnaît au fichier qu'elle partage.
    Vide, et aucune requête, pour qui voit les montants."""
    from core import texte_libre

    from .field_services import son_reserve
    from .models import VoiceMemo
    if not texte_libre.masque(user):
        return set()
    memos = (VoiceMemo.all_objects.filter(audio__company_id=user.company_id)
             .exclude(transcript='').select_related('audio'))
    return {memo.audio.file_key for memo in memos.iterator() if son_reserve(memo, user)}
