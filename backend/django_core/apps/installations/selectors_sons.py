"""Lecture, pour les autres apps, du verdict « ce son est réservé au bureau »
(``field_services.son_reserve``, seule règle) à partir de la PIÈCE JOINTE :
le téléchargement générique de ``records`` et l'import dans la GED ne
connaissent que la pièce, pas le mémo qui la porte."""


def piece_est_un_son_reserve(piece_id, user):
    """La pièce jointe est-elle le son d'un mémo réservé pour ``user`` ?
    Aucune requête pour qui voit les montants. L'appelant a déjà borné la
    pièce à la société du compte."""
    from core import texte_libre

    from .field_services import son_reserve
    from .models import VoiceMemo
    if not texte_libre.masque(user):
        return False
    return any(son_reserve(memo, user) for memo in VoiceMemo.objects.filter(audio_id=piece_id))
