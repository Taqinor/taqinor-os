"""ACHT1300 — clés de la carte chantier servies par la LISTE des chantiers
(``equipe_nom``, ``equipe_initiale``, ``materiel_resume``) ; contrat
``contract_samples/chantiers_liste_carte.json``.

Calcul PAR PAGE, en nombre constant de requêtes (stock, réservations,
réservations d'assemblage, lignes de BCF envoyés : une requête chacune, quel
que soit le nombre de chantiers) ; l'équipe se lit sur les interventions déjà
préchargées. Aucun prix : ni vente, ni achat.

Règle du matériel (mêmes SOURCES que ``besoin_materiel``, calcul groupé) :
lignes = nomenclature gelée du chantier (``Installation.bom``, quantités au
plafond) ; disponible = stock − réservations antérieures (AAPV70) ; seul un
BCF ENVOYÉ non reçu sécurise un manque. Écart connu : la quantité déjà sortie
du chantier (vente soldée, consommation terrain) n'est pas retranchée, elle
exige une lecture par chantier.
"""
from django.apps import apps as django_apps

from .models import Installation, StockReservation


def _statuts_avant_installe():
    ordre = list(Installation.STATUT_ORDER)
    return set(ordre[:ordre.index(Installation.Statut.INSTALLE)])


_MOT_EQUIPE = ('équipe', 'equipe')


def initiale_equipe(nom):
    """Initiale d'une équipe : la première lettre de son NOM, sans le mot
    « Équipe » de tête (« Équipe Hamza » → « H »), en majuscule. ``None`` pour
    un nom vide ou absent ; un nom réduit au seul mot « Équipe » garde sa
    propre initiale. Fonction commune (carte, planning, matériel)."""
    mots = (nom or '').split()
    if not mots:
        return None
    if len(mots) > 1 and mots[0].casefold() in _MOT_EQUIPE:
        mots = mots[1:]
    return mots[0][:1].upper()


def _equipe_du_chantier(chantier):
    """Équipe de l'intervention la plus récente (``date_prevue``) qui en a
    une ; ``(None, None)`` sans équipe affectée (le front écrit « équipe à
    choisir »)."""
    avec = [i for i in chantier.interventions.all()
            if i.equipe_ref_id and not getattr(i, 'annulee', False)]
    if not avec:
        return None, None
    derniere = max(avec, key=lambda i: (i.date_prevue is not None,
                                        i.date_prevue or 0, i.pk))
    nom = (derniere.equipe_ref.nom or '').strip()
    return (nom or None), initiale_equipe(nom)


def _quantites(chantier):
    from .selectors import _quantites_bom
    return _quantites_bom(chantier.bom or [], plafond=True)


def _lectures_groupees(chantiers, produit_ids):
    """Stock, réservations, assemblage et commandes envoyées : 4 requêtes."""
    societes = {c.company_id for c in chantiers}
    ids_chantiers = [c.pk for c in chantiers]
    produit = django_apps.get_model('stock', 'Produit')
    stock = dict(produit.objects.filter(
        company_id__in=societes, id__in=produit_ids,
    ).values_list('id', 'quantite_stock'))
    reservations = list(StockReservation.objects.filter(
        active=True, consomme=False, company_id__in=societes,
        produit_id__in=produit_ids,
    ).values_list('produit_id', 'installation_id', 'quantite',
                  'date_creation', 'id'))
    assemblage = {}
    from .models import ReservationAssemblage
    for pid, qte in ReservationAssemblage.objects.filter(
            active=True, consomme=False, company_id__in=societes,
            produit_id__in=produit_ids).values_list('produit_id', 'quantite'):
        assemblage[pid] = assemblage.get(pid, 0) + (qte or 0)
    bcf = django_apps.get_model('achats', 'BonCommandeFournisseur')
    ligne = django_apps.get_model('achats', 'LigneBonCommandeFournisseur')
    en_commande = {}
    for cid, pid, qte, recue in ligne.objects.filter(
            bon_commande__company_id__in=societes,
            bon_commande__statut=bcf.Statut.ENVOYE,
            bon_commande__chantier_origine_id__in=ids_chantiers,
            produit_id__in=produit_ids,
    ).values_list('bon_commande__chantier_origine_id', 'produit_id',
                  'quantite', 'quantite_recue'):
        cle = (cid, pid)
        en_commande[cle] = en_commande.get(cle, 0) + max((qte or 0) - (recue or 0), 0)
    return stock, reservations, assemblage, en_commande


def _anterieures(chantier_id, pid, reservations, assemblage):
    propre = next(((dc, rid) for p, ch, _q, dc, rid in reservations
                   if p == pid and ch == chantier_id), None)
    total = assemblage.get(pid, 0)
    for p, ch, qte, dc, rid in reservations:
        if p != pid or ch == chantier_id:
            continue
        if propre is None or (dc, rid) < propre:
            total += qte or 0
    return total


def _resume(lignes_ok, total, manques, en_route):
    if manques:
        etat = 'a_commander'
    elif en_route:
        etat = 'en_route'
    else:
        etat = 'complet'
    return {'lignes_ok': lignes_ok, 'lignes_total': total, 'manques': manques,
            'etat': etat, 'libelle': f'{lignes_ok} / {total}'}


def resumes_materiel(chantiers):
    """``{pk: resume ou None}`` du matériel d'une liste de chantiers
    (instances), en nombre constant de requêtes. Aucune lecture d'équipe."""
    chantiers = list(chantiers)
    avant = _statuts_avant_installe()
    quantites = {c.pk: _quantites(c) for c in chantiers}
    produit_ids = {pid for q in quantites.values() for pid in q}
    stock = reservations = assemblage = en_commande = None
    if produit_ids:
        stock, reservations, assemblage, en_commande = _lectures_groupees(
            chantiers, produit_ids)
    out = {}
    for chantier in chantiers:
        requis = quantites[chantier.pk]
        resume = None
        if requis:
            if Installation.canonical_statut(chantier.statut) not in avant:
                lignes = [p for p in requis if p in stock]
                if lignes:
                    resume = _resume(len(lignes), len(lignes), 0, False)
                    resume['etat'] = 'pose'
                    resume['libelle'] = 'posé'
            else:
                manques = couvertes = lignes = 0
                for pid, besoin in requis.items():
                    if pid not in stock:
                        continue
                    lignes += 1
                    dispo = max(stock[pid] - _anterieures(
                        chantier.pk, pid, reservations, assemblage), 0)
                    brut = max(besoin - dispo, 0)
                    if brut > max(en_commande.get((chantier.pk, pid), 0), 0):
                        manques += 1
                    elif brut:
                        couvertes += 1
                if lignes:
                    resume = _resume(lignes - manques, lignes, manques,
                                     bool(couvertes))
        out[chantier.pk] = resume
    return out


def cartes_de_la_page(chantiers):
    """``{pk: {equipe_nom, equipe_initiale, materiel_resume}}`` pour une page
    de chantiers (instances), en nombre constant de requêtes."""
    chantiers = list(chantiers)
    materiel = resumes_materiel(chantiers)
    cartes = {}
    for chantier in chantiers:
        nom, initiale = _equipe_du_chantier(chantier)
        cartes[chantier.pk] = {'equipe_nom': nom, 'equipe_initiale': initiale,
                               'materiel_resume': materiel[chantier.pk]}
    return cartes
