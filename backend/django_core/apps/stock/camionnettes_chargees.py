"""Ce que chaque camionnette porte encore, et pour quel chantier (L5 Stock, D8).

LA seule arithmétique du « à rendre » : les faits se rejouent dans leur ordre.
Un chargement est un lot au nom de son chantier ; ce qui sort vide d'abord les
lots du même chantier, le plus ancien d'abord. Ce qui est posé ou rendu AU-DELÀ
du chargé ne se retranche jamais du chargement suivant.
"""
from types import SimpleNamespace

from core.conflit_etat import ConflitEtat

from .droits_gestes import chantiers_lus


class ChantierRequis(ConflitEtat):
    """409 : ce matériel a été chargé pour plusieurs chantiers ; à renvoyer avec
    ``installation``. Forme : ``exemple_409_chantier_requis``."""

    def __init__(self, chantiers):
        phrase = 'Ce matériel a été chargé pour plusieurs chantiers : dites lequel.'
        super().__init__(phrase)
        self.detail = {'detail': phrase, 'code': 'chantier_requis', 'chantiers': chantiers}


class Portage:
    """UN article dans UNE camionnette. ``lots`` : ``[[chantier ou None, quantité]]``,
    le plus ancien d'abord. ``rendus`` : ce qu'un retour sans chantier a rendu
    pour chacun."""

    def __init__(self):
        self.lots, self.rendus = [], {}

    def par_chantier(self, sauf=None):
        """``{chantier: quantité}`` nommés, le plus ancien lot d'abord."""
        restes = {}
        for chantier, quantite in self.lots:
            if chantier is not None and chantier != sauf and quantite > 0:
                restes[chantier] = restes.get(chantier, 0) + quantite
        return restes

    def charger(self, chantier, quantite):
        self.lots.append([chantier, quantite])

    def _prendre(self, quantite, concerne):
        pris = {}
        for lot in self.lots:
            part = min(lot[1], quantite)
            if part > 0 and concerne(lot[0]):
                lot[1] -= part
                quantite -= part
                pris[lot[0]] = pris.get(lot[0], 0) + part
        return pris

    def sortir(self, chantier, quantite, encore_la):
        """``encore_la`` : ce que la camionnette contenait juste après (None :
        inconnu). Au-delà de ses lots, le chantier prend d'abord ce qui n'est à
        personne ; ce qu'il prend aux autres, ils ne le doivent plus."""
        quantite -= sum(self._prendre(quantite, lambda c: c == chantier).values())
        quantite -= sum(self._prendre(quantite, lambda c: c is None).values())
        if encore_la is not None:
            manque = sum(self.par_chantier().values()) - encore_la
            self._prendre(min(quantite, max(manque, 0)), lambda c: c is not None)

    def rendre_sans_chantier(self, quantite):
        """Imputé à ce qui est chargé, le plus ancien d'abord. Rend ``{chantier: quantité}``."""
        quantite -= sum(self._prendre(quantite, lambda c: c is None).values())
        pris = self._prendre(quantite, lambda c: c is not None)
        for chantier, part in pris.items():
            self.rendus[chantier] = self.rendus.get(chantier, 0) + part
        return pris


def portages(company, produits, lieux, sauf_geste=None):
    """``{(article, camionnette): Portage}``, tous chantiers confondus. Trois
    requêtes, quel que soit leur nombre. ``sauf_geste`` : comme s'il n'avait
    jamais eu lieu (annulation)."""
    if not produits or not lieux:
        return {}
    resultat = {}
    for _le, cle, action, valeurs in sorted(
            _faits(company, produits, lieux, sauf_geste), key=lambda fait: fait[0]):
        getattr(resultat.setdefault(cle, Portage()), action)(*valeurs)
    return resultat


def _faits(company, produits, lieux, sauf_geste):
    """``[(instant, (article, camionnette), action de Portage, ses valeurs)]``."""
    from django.db.models import Q

    from .models import GesteStock, LigneGeste
    from .services_sortie import vidages
    faits, chantiers = [], {}
    lignes = LigneGeste.objects.filter(
        Q(geste__destination__in=lieux, geste__type=GesteStock.Type.CHARGEMENT) | Q(geste__source__in=lieux),
        geste__company=company, geste__annulation_de__isnull=True, geste__annule_par__isnull=True,
        produit__in=produits).exclude(geste=sauf_geste).order_by('pk').values_list(
            'geste__created_at', 'geste__type', 'geste__source_id', 'geste__destination_id', 'produit_id',
            'quantite', 'reste_source', 'geste__installation_id', 'geste__installation__reference')
    for le, genre, source, destination, produit, quantite, reste, chantier, reference in lignes:
        if chantier is not None:
            chantiers[chantier] = SimpleNamespace(pk=chantier, reference=reference)
        if genre == GesteStock.Type.RETOUR and chantier is None:
            faits.append((le, (produit, source), 'rendre_sans_chantier', (quantite,)))
            continue
        if source in lieux:
            faits.append((le, (produit, source), 'sortir', (chantier, quantite, reste)))
        if genre == GesteStock.Type.CHARGEMENT and destination in lieux:
            faits.append((le, (produit, destination), 'charger', (chantier, quantite)))
    faits += _sorties(company, produits, lieux, chantiers.values())
    faits += [(le, (produit, lieu), 'sortir', (chantier, quantite, None))
              for le, chantier, produit, lieu, quantite in vidages(company, list(chantiers.values()))
              if produit in produits and lieu in lieux]
    return faits


def _sorties(company, produits, lieux, chantiers):
    """Ce qui est sorti du stock DEPUIS ces camionnettes : la pose, le magasin,
    la casse. Une casse ne vide que ce que la camionnette a vraiment perdu, au nom
    du chantier que sa référence dit ; sans chantier dit, ce qui n'est à personne d'abord."""
    from .models import ContexteMouvement, MouvementStock
    from .services_sortie import solde_retenu
    T = MouvementStock.TypeMouvement
    par_reference, sorties = {c.reference: c.pk for c in chantiers}, []
    for c in ContexteMouvement.objects.filter(
            company=company, emplacement__in=lieux, mouvement__produit__in=produits,
            mouvement__type_mouvement__in=(T.SORTIE, T.REBUT),
            annulation_de__isnull=True, mouvement__contexte_annulation__isnull=True,
    ).select_related('mouvement').order_by('pk'):
        solde = solde_retenu(c, c.emplacement_id)
        chantier, quantite = c.installation_id, c.mouvement.quantite
        if c.mouvement.type_mouvement == T.REBUT:
            chantier, quantite = par_reference.get(c.mouvement.reference), solde.get('perdu', quantite)
        sorties.append((c.mouvement.date, (c.mouvement.produit_id, c.emplacement_id), 'sortir', (
            chantier, quantite, solde.get('quantite'))))
    return sorties


def charge_pour_les_autres(company, produits, emplacement, installation=None):
    """``{article: {chantier: quantité}}`` : ce que cette camionnette porte pour
    d'autres chantiers que celui-ci. Vide pour un lieu qui n'en est pas une."""
    from .lieux import est_camionnette
    if not est_camionnette(emplacement):
        return {}
    sauf = installation.pk if installation is not None else None
    portes = portages(company, {p.pk for p in produits}, {emplacement.pk})
    return {produit: autres for (produit, _lieu), portage in portes.items() if (autres := portage.par_chantier(sauf))}


def charge_sans_promesse(company, produits, installation=None):
    """``{article: quantité}`` que les AUTRES chantiers portent en camionnette
    au-delà de ce qui leur est promis : encore dans « En stock », retenu par
    aucune promesse, et pourtant pris. Nombre de requêtes fixe."""
    from django.db.models import Sum

    from .models import GesteStock, LigneGeste
    produits, portes = {p.pk for p in produits}, {}
    lieux = set(LigneGeste.objects.filter(
        geste__company=company, geste__type=GesteStock.Type.CHARGEMENT, geste__installation__isnull=False,
        geste__annule_par__isnull=True, produit__in=produits).values_list('geste__destination_id', flat=True))
    for (produit, _lieu), portage in portages(company, produits, lieux).items():
        for chantier, quantite in portage.par_chantier(installation and installation.pk).items():
            portes[(chantier, produit)] = portes.get((chantier, produit), 0) + quantite
    if not portes:
        return {}
    chantiers = GesteStock._meta.get_field('installation').related_model.objects.filter(
        company=company, pk__in={chantier for chantier, _produit in portes},
        reservations__active=True, reservations__consomme=False, reservations__produit__in=produits)
    promis = {(chantier, produit): quantite for chantier, produit, quantite in chantiers.order_by().values_list(
        'pk', 'reservations__produit_id').annotate(Sum('reservations__quantite'))}
    resultat = {}
    for (chantier, produit), quantite in portes.items():
        resultat[produit] = resultat.get(produit, 0) + max(quantite - promis.get((chantier, produit), 0), 0)
    return resultat


def imputer_un_retour(company, demandes, source):
    """Un retour sans chantier compte pour ceux que la camionnette portait, le
    plus ancien d'abord. Rend la phrase qui dit lesquels (vide : aucun) ;
    ``ChantierRequis`` quand plusieurs, encore ouverts, peuvent être le bon."""
    from .services_gestes import est_ferme, nom_du_chantier
    portes = portages(company, {p.pk for p in demandes}, {source.pk})
    noms = chantiers_nommes(company, {c for portage in portes.values() for c in portage.par_chantier()})
    ambigus, comptes = {}, {}
    for produit, demande in demandes.items():
        portage = portes.get((produit.pk, source.pk))
        if portage is None:
            continue
        restes = portage.par_chantier()
        possibles = [pk for pk in restes if not est_ferme(noms[pk])]
        parts = portage.rendre_sans_chantier(demande)
        if len(possibles) > 1 and 0 < sum(parts.values()) < sum(restes.values()):
            ambigus.update(dict.fromkeys(possibles))
        for pk, part in parts.items():
            comptes.setdefault(pk, []).append(f'{part} × {produit.nom}')
    if ambigus:
        raise ChantierRequis([{'id': pk, 'nom': nom_du_chantier(noms[pk])} for pk in ambigus])
    return ' ; '.join(f'Compté pour {nom_du_chantier(noms[pk])} : {", ".join(parts)}' for pk, parts in comptes.items())


def dont_charges_pour(company, autres, lecteur=None):
    """« 6 chargés pour Riad Fassi et 2 pour Villa Idrissi » : la suite de la
    phrase d'un dépassement qui prendrait ce qu'un autre chantier attend."""
    from .services_gestes import nom_du_chantier
    noms = chantiers_nommes(company, autres)
    lus = chantiers_lus(company, lecteur, autres)
    pour = [(nom_du_chantier(noms[pk]), q) for pk, q in autres.items() if pk in lus]
    tus = [q for pk, q in autres.items() if pk not in lus]
    if tus:
        pour.append((autres_chantiers(len(tus)), sum(tus)))
    parts = [f'{q}{(" chargé" if q == 1 else " chargés") if rang == 0 else ""} pour {nom}'
             for rang, (nom, q) in enumerate(pour)]
    return parts[0] if len(parts) == 1 else f'{", ".join(parts[:-1])} et {parts[-1]}'


def autres_chantiers(n):
    """Ce qu'un refus dit des ``n`` chantiers que son lecteur ne lit pas."""
    return 'un autre chantier' if n == 1 else 'd’autres chantiers'


def chantiers_nommes(company, ids):
    """``{id: chantier}`` avec son client, une requête ; aucune sans ``ids``."""
    from .models import GesteStock
    chantiers = GesteStock._meta.get_field('installation').related_model.objects
    return chantiers.filter(company=company).select_related('client').in_bulk(list(ids)) if ids else {}
