"""Les réservations de chantier dites en « promesses » (lues par le Stock)."""


def _nom_du_client(inst):
    client = inst.client
    return ' '.join(p for p in (client.prenom, client.nom) if p) if client is not None else ''


def _series_promises(company, produit_id, chantier_ids):
    """``{installation_id: [numéros]}`` réservés pour ces chantiers au registre des séries."""
    from .models import SerieEntrepot
    numeros = {}
    for pid, numero in (SerieEntrepot.objects.filter(
            company=company, produit_id=produit_id, installation_id__in=chantier_ids,
            statut=SerieEntrepot.Statut.RESERVE)
            .order_by('numero_serie').values_list('installation_id', 'numero_serie')):
        numeros.setdefault(pid, []).append(numero)
    return numeros


def _chantiers_du_lecteur(company, chantier_ids, user):
    """Ceux de ``chantier_ids`` où ``user`` travaille vraiment : il en est le
    technicien responsable, ou il y sort (lui ou son équipe). Pouvoir LIRE tous
    les chantiers (Magasinier, Directeur) n'en fait pas les siens."""
    if user is None:
        return set()
    from .models import Installation
    from .selectors_portee import mes_chantiers
    qs = Installation.objects.filter(company=company, pk__in=chantier_ids)
    return set(mes_chantiers(qs, user).values_list('pk', flat=True))


def besoins_du_chantier(installation, produit_ids):
    """``{produit_id: (encore promis, déjà posé ou sorti)}`` des articles de
    ``produit_ids`` que ce chantier demande : sa promesse, en cours ou soldée.
    Un article libéré ou jamais promis n'y est pas. Requêtes en nombre fixe."""
    from .carte_chantier import _deja_sorties_en_lot
    from .models import StockReservation
    promesses = list(StockReservation.objects.filter(
        installation=installation, produit_id__in=list(produit_ids), active=True,
    ).values_list('produit_id', 'quantite', 'consomme'))
    if not promesses:
        return {}
    sortis = _deja_sorties_en_lot([installation], {installation.pk: [p for p, _q, _c in promesses]})[installation.pk]
    return {produit: (0 if consomme else quantite, sortis.get(produit, 0))
            for produit, quantite, consomme in promesses}


def promesses_du_produit(company, produit_id, user=None):
    """Une ligne par chantier qui attend cet article : nom, ville, quantité,
    date de pose retenue, équipe. La pose la plus proche d'abord."""
    from .date_de_pose import date_retenue, poses_retenues
    from .entete_chantier import equipes_des_chantiers
    from .models import StockReservation
    resas = list(StockReservation.objects.filter(
        company=company, produit_id=produit_id, active=True, consomme=False, quantite__gt=0,
    ).select_related('installation', 'installation__client'))
    chantiers = [r.installation for r in resas]
    poses = poses_retenues(chantiers)
    equipes = equipes_des_chantiers(chantiers, poses)
    ids = [c.pk for c in chantiers]
    series = _series_promises(company, produit_id, ids)
    miens = _chantiers_du_lecteur(company, ids, user)
    lignes = []
    for resa in resas:
        inst = resa.installation
        jour = date_retenue(inst, poses.get(inst.pk))
        lignes.append({
            'installation_id': inst.pk, 'reference': inst.reference,
            'nom': _nom_du_client(inst) or inst.reference,
            'ville': (inst.site_ville or '').strip() or None, 'quantite': resa.quantite,
            'date_pose': jour.isoformat() if jour else None, 'equipe': equipes.get(inst.pk),
            'votre_chantier': inst.pk in miens, 'numeros_serie': series.get(inst.pk, [])})
    return sorted(lignes, key=lambda li: (li['date_pose'] is None, li['date_pose'] or '', li['installation_id']))


def produits_promis_depuis(company, depuis):
    """Les ``produit_id`` de ``depuis`` (``{produit_id: date}``) dont une
    promesse — chantier ou assemblage — a été créée après cette date, ou reste
    en cours en ayant été réécrite après elle. Une promesse seulement libérée
    n'en fait pas partie. Lecture seule."""
    from .models import ReservationAssemblage, StockReservation

    if not depuis:
        return set()
    chantier, assemblage = (modele.objects.filter(
        company=company, produit_id__in=list(depuis),
        date_modification__gt=min(depuis.values()),
    ).order_by().values_list('produit_id', 'date_creation', 'date_modification', 'active')
        for modele in (StockReservation, ReservationAssemblage))
    return {produit_id for produit_id, creee, modifiee, active in chantier.union(assemblage, all=True)
            if creee > depuis[produit_id] or (active and modifiee > depuis[produit_id])}
