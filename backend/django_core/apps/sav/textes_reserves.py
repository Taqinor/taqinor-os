"""Textes libres du SAV écrits ou lus hors sérialiseur (``core.texte_libre``) :
notes de checklist, feuille de maintenance, historique, recherche."""
from django.db.models import Q
from rest_framework.filters import SearchFilter

from core.montants_ecrits import portees
from core.texte_libre import (
    MENTION, ecrire, est_auteur, lecteur, masque, noter_ignore, sans_montant,
)

TYPES_STRUCTURES = ('nombre', 'mesure', 'case')


def valeur_historique(activite, champ, user=None):
    """``old_value`` / ``new_value`` d'une ligne d'historique telle que lue ;
    une ligne de COÛT est retirée sans le droit (même à son auteur)."""
    valeur = getattr(activite, champ, None) or ''
    if getattr(activite, 'field', None) == 'cout' and masque(user):
        return ''
    return sans_montant(valeur, user, activite, champ)


def _tracer(ticket, user, champ, libelle, avant, apres):
    """Ligne d'historique : la trace qui dira qui a écrit ce texte."""
    from .models import TicketActivity
    TicketActivity.objects.create(
        company=ticket.company, ticket=ticket, user=user,
        kind=TicketActivity.Kind.MODIFICATION, field=champ[:100],
        field_label=libelle[:150], old_value=avant, new_value=apres)


def ecrire_note(item, note, request):
    """Note d'un item de checklist : ignorée si réservée, tracée si changée."""
    if note == item.note or not ecrire(item, 'note', note, request.user, request):
        return
    _tracer(item.ticket, request.user, f'checklist:{item.cle}',
            f'Note de checklist — {item.libelle}', item.note, note)
    item.note = note


def _types(feuille):
    return {c.get('cle'): c for c in (feuille.modele.champs or [])}


def _texte_libre(definition, valeur):
    """Une valeur de feuille est-elle un texte libre (pas une mesure saisie) ?"""
    if not isinstance(valeur, str) or not valeur.strip():
        return False
    if definition.get('type') not in TYPES_STRUCTURES:
        return True
    try:
        float(valeur.strip().replace(',', '.'))
    except ValueError:
        return True
    return False


def valeur_lue(feuille, cle, valeur, user=None):
    """Une valeur de feuille telle que ``user`` la lit."""
    return sans_montant(valeur, user, feuille, f'valeurs:{cle}')


def valeurs_lues(feuille, valeurs, user=None):
    if not isinstance(valeurs, dict):
        return valeurs
    return {cle: valeur_lue(feuille, cle, v, user) for cle, v in valeurs.items()}


def ecrire_valeurs(feuille, nouvelles, request):
    """Fusionne ``nouvelles`` dans la feuille : une valeur réservée (elle porte
    un montant, écrite par un autre) reste telle quelle (``champs_ignores``),
    le reste s'écrit ; un texte écrit est tracé."""
    avant = dict(feuille.valeurs or {})
    valeurs = dict(avant)
    valeurs.update(nouvelles)
    types = _types(feuille)
    user = lecteur(request.user)
    for cle, nouveau in list(valeurs.items()):
        ancien = avant.get(cle)
        if cle in avant and nouveau == ancien:
            continue
        definition = types.get(cle) or {}
        if (portees(ancien) and masque(user)
                and not est_auteur(feuille, f'valeurs:{cle}', user)):
            valeurs[cle] = ancien
            noter_ignore(f'valeurs.{cle}', feuille, request, user)
        elif _texte_libre(definition, nouveau) or _texte_libre(definition, ancien):
            _tracer(feuille.ticket, request.user, f'feuille:{cle}',
                    f'Feuille — {definition.get("libelle") or cle}',
                    None if ancien is None else str(ancien), str(nouveau or ''))
    feuille.valeurs = valeurs
    feuille.save(update_fields=['valeurs'])


def _montre(texte, terme):
    return terme.casefold() in texte.replace(MENTION, ' ').casefold()


class RechercheSansMontant(SearchFilter):
    """``?search=`` d'une liste de tickets : pour un compte sans les montants
    de vente, un ticket trouvé par le seul montant écrit dans sa description
    n'est pas rendu (la recherche dirait le montant). L'auteur du texte, qui
    le lit en clair, le retrouve."""

    def _trouve_par_un_montant(self, ticket, terme, user):
        return (not _montre(sans_montant(ticket.description, user), terme)
                and not est_auteur(ticket, 'description', user))

    def filter_queryset(self, request, queryset, view):
        trouves = super().filter_queryset(request, queryset, view)
        termes = self.get_search_terms(request)
        if not termes or not masque(request.user):
            return trouves
        autres = [c for c in self.get_search_fields(view, request) if c != 'description']
        fiches = (trouves.select_related(None).prefetch_related(None).order_by()
                  .only('pk', 'description', 'created_by'))
        caches = set()
        for terme in termes:
            ailleurs = Q()
            for champ in autres:
                ailleurs |= Q(**{f'{champ}__icontains': terme})
            caches.update(
                t.pk for t in fiches.filter(description__icontains=terme).exclude(ailleurs)
                if portees(t.description) and self._trouve_par_un_montant(t, terme, request.user))
        return trouves.exclude(pk__in=caches) if caches else trouves
