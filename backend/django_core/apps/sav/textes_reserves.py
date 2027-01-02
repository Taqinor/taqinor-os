"""Textes libres du SAV écrits ou lus hors sérialiseur (``core.texte_libre``) :
notes de checklist, feuille de maintenance, historique, recherche."""
from core.texte_libre import (
    MENTION, ecrire, lecteur, masque, noter_ignore, sans_montant,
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
    """Une valeur de feuille telle que ``user`` la lit ; les textes d'un point
    (``valeur`` objet) ont chacun leur auteur."""
    if isinstance(valeur, dict):
        return {k: sans_montant(v, user, feuille, f'valeurs:{cle}.{k}')
                for k, v in valeur.items()}
    return sans_montant(valeur, user, feuille, f'valeurs:{cle}')


def valeurs_lues(feuille, valeurs, user=None):
    if not isinstance(valeurs, dict):
        return valeurs
    return {cle: valeur_lue(feuille, cle, v, user) for cle, v in valeurs.items()}


def _fusionner_point(feuille, cle, libelle, ancien, nouveau, request, user):
    """Même règle, texte par texte d'un point (mesure, note) : réservé ou
    renvoyé masqué = l'original reste ; écrit = tracé sous SA clé, pour ne pas
    devenir l'auteur du montant d'un autre texte du même point."""
    ancien = ancien if isinstance(ancien, dict) else {}
    point = dict(nouveau)
    for sous in ('mesure', 'note'):
        avant, apres = ancien.get(sous), point.get(sous)
        if avant == apres:
            continue
        renvoye = isinstance(apres, str) and MENTION in apres
        if renvoye or valeur_lue(feuille, f'{cle}.{sous}', avant, user) != avant:
            point.pop(sous, None)
            if avant is not None:
                point[sous] = avant
            noter_ignore(f'valeurs.{cle}', feuille, request, user)
        elif isinstance(avant, str) or isinstance(apres, str):
            _tracer(feuille.ticket, request.user, f'feuille:{cle}.{sous}',
                    f'Feuille — {libelle} ({sous})',
                    None if avant is None else str(avant),
                    '' if apres is None else str(apres))
    return point


def ecrire_valeurs(feuille, nouvelles, request):
    """Fusionne ``nouvelles`` dans la feuille : une valeur réservée (elle porte
    un montant, écrite par un autre) reste telle quelle (``champs_ignores``),
    le reste s'écrit ; un texte écrit est tracé. Réservée = ce compte ne la lit
    pas entière (``valeur_lue``) : la garde a, par construction, la détection de
    la lecture, et la feuille renvoyée telle que lue n'écrase jamais rien."""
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
        if isinstance(nouveau, dict):
            valeurs[cle] = _fusionner_point(
                feuille, cle, definition.get('libelle') or cle, ancien, nouveau,
                request, user)
        elif valeur_lue(feuille, cle, ancien, user) != ancien:
            valeurs[cle] = ancien
            noter_ignore(f'valeurs.{cle}', feuille, request, user)
        elif _texte_libre(definition, nouveau) or _texte_libre(definition, ancien):
            _tracer(feuille.ticket, request.user, f'feuille:{cle}',
                    f'Feuille — {definition.get("libelle") or cle}',
                    None if ancien is None else str(ancien), str(nouveau or ''))
    feuille.valeurs = valeurs
    feuille.save(update_fields=['valeurs'])
