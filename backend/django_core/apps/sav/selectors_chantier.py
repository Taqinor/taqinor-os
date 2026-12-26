"""P47-05 — les tickets SAV et les équipements d'un chantier, vus d'une fiche : combien il y en a,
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


def equipements_du_parc(installation, user):
    """``{'nombre', 'visibles', 'code', 'motif'}`` des équipements du parc de ce
    chantier, même sens que ``tickets_du_chantier``. ``nombre`` = le parc actif
    (hors rebut, comme la liste ``sav/equipements/`` par défaut) ; ``visibles`` =
    ceux que cette liste rendrait à ``user`` (droit ``equipement_voir``, puis sa
    portée). Jamais un numéro de série ni un prix."""
    from core.permissions import _user_has_or_legacy

    from .models import Equipement
    from .selectors_libelles import _equipements_visibles
    nombre = Equipement.objects.filter(
        company_id=installation.company_id, installation_id=installation.pk,
        mis_au_rebut=False).count()
    if not nombre:
        return {'nombre': 0, 'visibles': 0, 'code': None, 'motif': None}
    pluriel = 's' if nombre > 1 else ''
    if user is None or not _user_has_or_legacy(user, 'equipement_voir'):
        return {'nombre': nombre, 'visibles': 0, 'code': DROIT_MANQUANT,
                'motif': f'{nombre} équipement{pluriel} — réservé{pluriel} au SAV'}
    visibles = _equipements_visibles(user).filter(
        installation_id=installation.pk, mis_au_rebut=False).count()
    if visibles == nombre:
        return {'nombre': nombre, 'visibles': visibles, 'code': None, 'motif': None}
    reste = nombre - visibles
    s = 's' if reste > 1 else ''
    return {'nombre': nombre, 'visibles': visibles, 'code': HORS_PORTEE,
            'motif': f"{reste} équipement{s} de ce chantier suivi{s} par une autre personne"}


def chantiers_par_fragment_de_serie(company, fragment):
    """Sous-requête des ids de chantiers de ``company`` dont un équipement du
    parc (ni remplacé, ni au rebut) porte un n° de série contenant
    ``fragment`` (casse ignorée). Lu par
    ``installations.recherche_serie.filtrer_par_serie`` ; vide sans société ou
    sans fragment."""
    from .models import Equipement
    if company is None or not fragment:
        return Equipement.objects.none().values('installation_id')
    return (
        Equipement.objects
        .filter(company=company, installation__isnull=False,
                mis_au_rebut=False, numero_serie__icontains=fragment)
        .exclude(statut=Equipement.Statut.REMPLACE)
        .values('installation_id'))


def equipements_series_des_chantiers(company, installation_ids):
    """Équipements du parc de ces chantiers qui PORTENT déjà un n° de série
    (jamais un équipement remplacé), en dicts ``{id, installation_id,
    produit_id, numero_serie}`` : une requête, bornée à la société. Lu par
    ``installations`` pour compter les séries déjà au parc (import CSV,
    checklist) sans importer ``sav.models``."""
    from .models import Equipement
    ids = list(installation_ids)
    if company is None or not ids:
        return []
    return list(
        Equipement.objects
        .filter(company=company, installation_id__in=ids)
        .exclude(statut=Equipement.Statut.REMPLACE)
        .exclude(numero_serie__isnull=True).exclude(numero_serie='')
        .order_by('id')
        .values('id', 'installation_id', 'produit_id', 'numero_serie'))


def equipements_a_numero_de_serie(societes, installation_ids):
    """``[(équipement, en service ?)]`` du parc de ces chantiers qui portent un
    n° de série et un produit (catégorie et fiche technique chargées), en une
    requête bornée à ``societes`` (ids). Hors service = remplacé ou au rebut :
    servi quand même, son numéro reste connu du parc."""
    from .models import Equipement
    return [(e, e.statut != Equipement.Statut.REMPLACE and not e.mis_au_rebut) for e in (
        Equipement.objects
        .filter(installation_id__in=installation_ids, company_id__in=societes,
                produit__isnull=False)
        .exclude(numero_serie__isnull=True).exclude(numero_serie='')
        .select_related('produit__categorie', 'produit__fiche_technique').order_by('id'))]


def societe_du_ticket(ticket_id):
    """Identifiant de la société qui porte ce ticket, ou ``None`` (ticket
    inconnu ou sans société)."""
    from .models import Ticket
    return Ticket.objects.filter(pk=ticket_id).values_list('company_id', flat=True).first()
