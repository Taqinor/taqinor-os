"""Le journal du stock : mouvements et gestes groupés, le plus récent d'abord.

Forme : ``contract_samples/journal_stock.json``. L'union des trois sources
(mouvements, gestes, transferts hors geste) est faite et paginée EN BASE ;
seules les lignes de la page sont ensuite détaillées, en lot. Aucun prix.
"""
from django.db.models import Case, CharField, Exists, F, IntegerField, OuterRef, Q, Value, When
from django.db.models.functions import Concat

from core.scoping import visible_user_ids

from .journal_series import series_des_poses
from .lieux import lieu_servi
from .models import (
    ContexteMouvement, EmplacementStock, GesteStock, LigneGeste, MouvementStock,
    PointAVerifier, TransfertStock,
)
from .profil_article import poser_noms_courts
from .services_annulation import geste_annulable, mouvement_annulable
from .services_sortie import NOTE_DEJA_SORTI, reference_du_vidage

GENRES = ('entree', 'sortie', 'chargement', 'retour', 'pose', 'casse', 'ajustement', 'annulation')
MOUVEMENT, GESTE, TRANSFERT = 1, 2, 3
_PREFIXES = {MOUVEMENT: 'mouvement', GESTE: 'geste', TRANSFERT: 'transfert'}


def chantiers_de_la_societe(company):
    """Les chantiers de la société, lus chez leur propriétaire."""
    from apps.installations.selectors import installation_qs_for_remise
    return (installation_qs_for_remise().select_related(None).prefetch_related(None)
            .filter(company=company))


def chantiers_lus_si_borne(user):
    """``None`` = le compte lit tout ; sinon les chantiers qu'il lit."""
    if visible_user_ids(user) is None:
        return None
    from apps.installations.selectors_portee import chantiers_du_compte
    return chantiers_du_compte(chantiers_de_la_societe(user.company), user)


def _references(chantiers, prefixe=''):
    """Sous-requête des références (``prefixe`` : ``RETOUR-``) de ``chantiers``."""
    qs = chantiers.order_by()
    if prefixe:
        return qs.annotate(ref=Concat(Value(prefixe), F('reference'), output_field=CharField())).values('ref')
    return qs.values('reference')


def _notes_de_vidage(chantiers):
    """Sous-requête des notes des transferts de pose de ``chantiers``."""
    debut, fin = NOTE_DEJA_SORTI
    return chantiers.order_by().annotate(
        texte=Concat(Value(debut), F('reference'), Value(fin), output_field=CharField())).values('texte')


def _genre_mouvement(chantiers):
    """LA règle du genre d'un mouvement, calculée en base."""
    T = MouvementStock.TypeMouvement
    depuis_camionnette = Q(contexte__installation__isnull=False,
                           contexte__emplacement__profil__est_camionnette=True)
    sorti_par_la_pose = Q(reference__in=_references(chantiers), note__startswith='Consommation ')
    return Case(
        When(contexte__annulation_de__isnull=False, then=Value('annulation')),
        When(type_mouvement=T.REBUT, then=Value('casse')),
        When(Q(type_mouvement=T.SORTIE) & (depuis_camionnette | sorti_par_la_pose), then=Value('pose')),
        When(type_mouvement=T.ENTREE, reference__in=_references(chantiers, 'RETOUR-'), then=Value('retour')),
        When(type_mouvement=T.TRANSFERT, then=Value('chargement')),
        default=F('type_mouvement'), output_field=CharField())


def _sources(company):
    """Les trois sources, chacune avec son ``nature`` (le genre)."""
    chantiers = chantiers_de_la_societe(company)
    mouvements = MouvementStock.objects.filter(company=company).annotate(
        nature=_genre_mouvement(chantiers)).exclude(nature='pose', quantite=0)
    gestes = GesteStock.objects.filter(company=company).annotate(nature=F('type'))
    transferts = TransfertStock.objects.filter(
        company=company, ligne_geste__isnull=True,
        statut__in=(TransfertStock.Statut.EXPEDIE, TransfertStock.Statut.RECU),
    ).annotate(nature=Case(
        When(note__in=_notes_de_vidage(chantiers), then=Value('pose')),
        When(source__profil__est_camionnette=True, then=Value('retour')),
        default=Value('chargement'), output_field=CharField()))
    return {MOUVEMENT: mouvements, GESTE: gestes, TRANSFERT: transferts}


def _borner(sources, user):
    """Un compte borné ne lit que ses gestes et ceux de ses chantiers."""
    chantiers = chantiers_lus_si_borne(user)
    if chantiers is None:
        return sources
    ids = chantiers.order_by().values('pk')
    return {
        MOUVEMENT: sources[MOUVEMENT].filter(
            Q(created_by=user) | Q(contexte__installation_id__in=ids)
            | Q(reference__in=_references(chantiers))
            | Q(reference__in=_references(chantiers, 'RETOUR-'))),
        GESTE: sources[GESTE].filter(Q(created_by=user) | Q(remis_a=user) | Q(installation_id__in=ids)),
        TRANSFERT: sources[TRANSFERT].filter(
            Q(created_by=user) | Q(note__in=_notes_de_vidage(chantiers))),
    }


def _ligne_de_geste(**filtre):
    return Exists(LigneGeste.objects.filter(geste=OuterRef('pk'), **filtre))


def _par_chantier(sources, company, pk):
    chantier = chantiers_de_la_societe(company).filter(pk=pk)
    return {
        MOUVEMENT: sources[MOUVEMENT].filter(
            Q(contexte__installation_id__in=chantier.values('pk'))
            | Q(reference__in=_references(chantier))
            | Q(reference__in=_references(chantier, 'RETOUR-'))),
        GESTE: sources[GESTE].filter(installation_id=pk),
        TRANSFERT: sources[TRANSFERT].filter(
            Q(note__in=_notes_de_vidage(chantier)) | Q(reference__in=_references(chantier))),
    }


def _par_emplacement(sources, company, pk):
    lieu = Q(source_id=pk) | Q(destination_id=pk)
    du_mouvement = Q(contexte__emplacement_id=pk)
    # Un mouvement sans lieu gardé touche le dépôt principal (part dérivée).
    if EmplacementStock.objects.filter(company=company, pk=pk, is_principal=True).exists():
        du_mouvement |= Q(contexte__emplacement__isnull=True)
    return {MOUVEMENT: sources[MOUVEMENT].filter(du_mouvement),
            GESTE: sources[GESTE].filter(lieu), TRANSFERT: sources[TRANSFERT].filter(lieu)}


def _chercher(sources, texte):
    article = Q(produit__nom__icontains=texte) | Q(produit__sku__icontains=texte)
    libres = Q(reference__icontains=texte) | Q(note__icontains=texte)
    lignes = _ligne_de_geste(produit__nom__icontains=texte) | _ligne_de_geste(produit__sku__icontains=texte)
    return {
        MOUVEMENT: sources[MOUVEMENT].filter(libres | article),
        GESTE: sources[GESTE].filter(libres | Q(installation__reference__icontains=texte) | Q(lignes)),
        TRANSFERT: sources[TRANSFERT].filter(libres | article),
    }


def _filtrer(sources, company, filtres):
    """Les filtres de la requête, déjà validés, appliqués à chaque source."""
    if filtres.get('genre'):
        sources = {k: qs.filter(nature__in=filtres['genre']) for k, qs in sources.items()}
    if filtres.get('produit'):
        pid = filtres['produit']
        sources = {MOUVEMENT: sources[MOUVEMENT].filter(produit_id=pid),
                   GESTE: sources[GESTE].filter(_ligne_de_geste(produit_id=pid)),
                   TRANSFERT: sources[TRANSFERT].filter(produit_id=pid)}
    if filtres.get('par'):
        sources = {k: qs.filter(created_by_id=filtres['par']) for k, qs in sources.items()}
    if filtres.get('installation'):
        sources = _par_chantier(sources, company, filtres['installation'])
    if filtres.get('emplacement'):
        sources = _par_emplacement(sources, company, filtres['emplacement'])
    if filtres.get('search'):
        sources = _chercher(sources, filtres['search'])
    for cle, borne in (('date_min', 'gte'), ('date_max', 'lte')):
        if filtres.get(cle):
            sources = {k: qs.filter(**{f'{"created_at" if k == GESTE else "date"}__date__{borne}': filtres[cle]})
                       for k, qs in sources.items()}
    return sources


def journal(user, filtres):
    """L'union triée (non évaluée) : ``{origine, ident, quand, nature}``."""
    sources = _filtrer(_borner(_sources(user.company), user), user.company, filtres)
    branches = [
        qs.order_by().annotate(
            origine=Value(origine, output_field=IntegerField()), ident=F('pk'),
            quand=F('created_at' if origine == GESTE else 'date'),
        ).values('origine', 'ident', 'quand', 'nature')
        for origine, qs in sources.items()]
    return branches[0].union(*branches[1:], all=True).order_by('-quand', '-origine', '-ident')


def personne(user):
    from apps.installations.nom_client import nom_personne
    return {'id': user.pk, 'nom': nom_personne(user)} if user is not None else None


def chantiers_servis(chantiers, poses=None):
    """``{pk: {id, reference, nom, ville, date_pose}}`` en lot."""
    from apps.installations.date_de_pose import date_retenue, poses_retenues
    from apps.installations.nom_client import nom_affiche_client
    if poses is None:
        poses = poses_retenues(chantiers) if chantiers else {}
    servis = {}
    for c in chantiers:
        nom = nom_affiche_client(c.client.prenom, c.client.nom) if c.client is not None else ''
        jour = date_retenue(c, poses.get(c.pk))
        servis[c.pk] = {'id': c.pk, 'reference': c.reference, 'nom': nom or c.reference,
                        'ville': (c.site_ville or '').strip() or None,
                        'date_pose': jour.isoformat() if jour else None}
    return servis


def _article(produit, quantite, en_tout, soldes, series=None):
    return {'produit_id': produit.pk, 'nom': produit.nom, 'quantite': quantite,
            'unite': produit.unite_stock or 'u', 'en_tout': en_tout, 'soldes': soldes,
            'numeros_serie': list(series or [])}


def _cle(origine, pk):
    return f'{_PREFIXES[origine]}-{pk}' if pk else None


def _lire_mouvements(company, ids):
    lignes = {m.pk: m for m in MouvementStock.objects.filter(company=company, pk__in=ids)
              .select_related('produit', 'created_by', 'contexte__installation')}
    contextes = {c.mouvement_id: c for c in ContexteMouvement.objects.filter(
        company=company, mouvement_id__in=ids).select_related('emplacement', 'emplacement__profil')}
    annules = dict(ContexteMouvement.objects.filter(company=company, annulation_de_id__in=ids)
                   .values_list('annulation_de_id', 'mouvement_id'))
    return lignes, contextes, annules


def _references_de_chantier(company, references):
    """``{référence: id du chantier}`` pour celles qui désignent un chantier."""
    refs = {(ref or '').removeprefix('RETOUR-') for ref in references if ref}
    if not refs:
        return {}
    trouves = dict(chantiers_de_la_societe(company).filter(reference__in=refs)
                   .values_list('reference', 'pk'))
    return {**trouves, **{f'RETOUR-{ref}': pk for ref, pk in trouves.items()}}


def _ligne_mouvement(m, contexte, annule_par, principal, series):
    T = MouvementStock.TypeMouvement
    deplace = m.type_mouvement == T.TRANSFERT
    lieu = contexte.emplacement if contexte and contexte.emplacement else principal
    entree = m.type_mouvement == T.ENTREE
    if m.type_mouvement == T.AJUSTEMENT:
        quantite = m.quantite_apres - m.quantite_avant
    else:
        quantite = m.quantite if entree or deplace else -m.quantite
    return {
        'reference': m.reference or '', 'note': m.note or '',
        'de': None if entree or deplace else lieu_servi(lieu),
        'vers': lieu_servi(lieu) if entree else None,
        'deplace': deplace,
        'articles': [_article(m.produit, quantite, None if deplace else m.quantite_apres,
                              [s for s in (contexte.soldes if contexte else None) or [] if 'series' not in s], series)],
        'annulable': mouvement_annulable(m, annule_par),
        'annulee_par': _cle(MOUVEMENT, annule_par),
        'annule_ligne': _cle(MOUVEMENT, contexte.annulation_de_id if contexte else None),
    }


def _soldes_de_ligne(geste, ligne):
    return [{'emplacement_id': lieu.pk, 'nom': lieu.nom, 'quantite': reste}
            for lieu, reste in ((geste.source, ligne.reste_source), (geste.destination, ligne.reste_destination))
            if lieu is not None and reste is not None]


def _ligne_geste(geste):
    annule_par = getattr(geste, 'annule_par', None)
    return {
        'reference': geste.reference or '', 'note': geste.note or '',
        'de': lieu_servi(geste.source), 'vers': lieu_servi(geste.destination), 'deplace': True,
        'articles': [_article(li.produit, li.quantite, li.en_tout, _soldes_de_ligne(geste, li), li.numeros_serie)
                     for li in sorted(geste.lignes.all(), key=lambda li: li.pk)],
        'annulable': geste_annulable(geste, annule_par),
        'annulee_par': _cle(GESTE, annule_par.pk if annule_par else None),
        'annule_ligne': _cle(GESTE, geste.annulation_de_id),
    }


def _ligne_transfert(t, genre):
    # Le transfert d'un vidage de camionnette SE LIT comme la pose : il n'y a
    # pas d'autre ligne pour ces unités, déjà sorties du stock.
    pose = genre == 'pose'
    return {
        'reference': t.reference or '', 'note': t.note or '',
        'de': lieu_servi(t.source), 'vers': None if pose else lieu_servi(t.destination), 'deplace': not pose,
        'articles': [_article(t.produit, -t.quantite if pose else t.quantite, None, [])],
        'annulable': False, 'annulee_par': None, 'annule_ligne': None,
    }


def _points_ouverts(company, mouvement_ids, geste_ids):
    ouverts = PointAVerifier.objects.filter(company=company, regle_le__isnull=True).filter(
        Q(mouvement_id__in=mouvement_ids) | Q(ligne_geste__geste_id__in=geste_ids))
    paires = ouverts.values_list('mouvement_id', 'ligne_geste__geste_id')
    return ({(MOUVEMENT, m) for m, _ in paires if m} | {(GESTE, g) for _, g in paires if g})


def lignes_du_journal(company, page):
    """Les lignes servies d'une page de :func:`journal`, lues en lot."""
    ids = {o: [r['ident'] for r in page if r['origine'] == o] for o in _PREFIXES}
    mouvements, contextes, annules = _lire_mouvements(company, ids[MOUVEMENT])
    gestes = {g.pk: g for g in GesteStock.objects.filter(company=company, pk__in=ids[GESTE])
              .select_related('created_by', 'source', 'source__profil', 'destination',
                              'destination__profil', 'annule_par')
              .prefetch_related('lignes__produit')}
    transferts = {t.pk: t for t in TransfertStock.objects.filter(company=company, pk__in=ids[TRANSFERT])
                  .select_related('produit', 'created_by', 'source', 'source__profil',
                                  'destination', 'destination__profil')}
    vidages = {pk: reference_du_vidage(t.note) for pk, t in transferts.items()}
    par_reference = _references_de_chantier(
        company, [*(m.reference for m in mouvements.values()), *vidages.values()])
    series = series_des_poses(company, mouvements.values())
    chantier_de = {(GESTE, pk): g.installation_id for pk, g in gestes.items()}
    chantier_de.update({(TRANSFERT, pk): par_reference.get(vidages[pk] or t.reference)
                        for pk, t in transferts.items()})
    for pk, m in mouvements.items():
        contexte = contextes.get(pk)
        chantier_de[(MOUVEMENT, pk)] = (
            contexte.installation_id if contexte and contexte.installation_id
            else par_reference.get(m.reference))
    chantiers = chantiers_servis(list(chantiers_de_la_societe(company).select_related('client')
                                      .filter(pk__in=[pk for pk in chantier_de.values() if pk])))
    principal = EmplacementStock.objects.filter(
        company=company, is_principal=True).select_related('profil').first()
    ouverts = _points_ouverts(company, ids[MOUVEMENT], ids[GESTE])
    servies = []
    for r in page:
        origine, pk = r['origine'], r['ident']
        if origine == MOUVEMENT:
            objet = mouvements[pk]
            corps = _ligne_mouvement(
                objet, contextes.get(pk), annules.get(pk), principal, series.get(pk))
        else:
            objet = gestes[pk] if origine == GESTE else transferts[pk]
            corps = _ligne_geste(objet) if origine == GESTE else _ligne_transfert(objet, r['nature'])
        servies.append({
            'cle': _cle(origine, pk), 'genre': r['nature'], 'date': r['quand'],
            'par': personne(objet.created_by),
            'installation': chantiers.get(chantier_de.get((origine, pk))),
            **corps, 'a_verifier': (origine, pk) in ouverts})
    return poser_noms_courts(company, servies)
