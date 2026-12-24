"""P47-05 — les tickets SAV d'un chantier, vus d'une fiche : combien il y en a,
combien ce compte peut en ouvrir, et la raison de l'écart dite en clair. Un
refus de droit ne se sert jamais comme une liste vide. Un nombre, jamais une
référence, un texte, un statut ni un montant."""

DROIT_MANQUANT = 'droit_manquant'
HORS_PORTEE = 'hors_portee'


def tickets_du_chantier(installation, user):
    """``{'nombre', 'visibles', 'code', 'motif'}`` : tous les tickets du
    chantier (annulés compris, comme la liste ``?ouvert=tous``), ceux que la
    liste SAV rendrait à ``user``, et pourquoi il en manque (``code`` et
    ``motif`` à ``None`` quand rien ne manque)."""
    from core.permissions import _user_has_or_legacy

    from .models import Ticket
    from .selectors_assistant import tickets_visibles
    nombre = Ticket.objects.filter(
        company_id=installation.company_id, installation_id=installation.pk).count()
    if not nombre:
        return {'nombre': 0, 'visibles': 0, 'code': None, 'motif': None}
    pluriel = 's' if nombre > 1 else ''
    if user is None or not _user_has_or_legacy(user, 'sav_voir'):
        return {'nombre': nombre, 'visibles': 0, 'code': DROIT_MANQUANT,
                'motif': f'{nombre} ticket{pluriel} — réservé{pluriel} au SAV'}
    visibles = tickets_visibles(user).filter(installation_id=installation.pk).count()
    if visibles == nombre:
        return {'nombre': nombre, 'visibles': visibles, 'code': None, 'motif': None}
    reste = nombre - visibles
    return {'nombre': nombre, 'visibles': visibles, 'code': HORS_PORTEE,
            'motif': (f'{reste} ticket{"s" if reste > 1 else ""} de ce chantier '
                      f'suivi{"s" if reste > 1 else ""} par une autre personne du SAV')}
