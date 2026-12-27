"""ACHT1300 — clés de la carte chantier servies par la LISTE des chantiers
(``equipe_nom``, ``equipe_initiale``, ``materiel_resume``) ; contrat
``contract_samples/chantiers_liste_carte.json``.

Calcul PAR PAGE, en nombre constant de requêtes (stock, réservations,
réservations d'assemblage, lignes de BCF envoyés : une requête chacune, quel
que soit le nombre de chantiers) ; l'équipe se lit sur les interventions déjà
préchargées. Aucun prix : ni vente, ni achat.

Règle du matériel (mêmes SOURCES que ``besoin_materiel``, calcul groupé) :
lignes = nomenclature gelée du chantier (``Installation.bom``, repli sur le
gel du devis quand elle est vide, quantités au plafond : ``_quantites``) ;
disponible = stock − réservations antérieures (AAPV70) ; seul un BCF ENVOYÉ
non reçu sécurise un manque. ACHT1424 — le déjà sorti du chantier (vente
soldée, consommation terrain) est retranché comme l'écran Matériel
(``besoin − déjà sorti − disponible``), lu en lot (``_deja_sorties_en_lot``).
"""
from datetime import date as date_iso

from .models import Installation, StockReservation


def _statuts_avant_installe():
    ordre = list(Installation.STATUT_ORDER)
    return set(ordre[:ordre.index(Installation.Statut.INSTALLE)])


_MOT_EQUIPE = ('équipe', 'equipe')


def initiale_equipe(nom):
    """LA règle d'initiale d'équipe du lot (carte, synthèse, aujourd'hui,
    planning, matériel) : première lettre du NOM de l'équipe, sans le mot
    « Équipe » de tête, en majuscule. « Équipe Hamza » → « H » ; « Équipe Ben
    Ali » → « B » (le premier mot du nom, pas le dernier) ; « Youssef » → « Y ».
    Nom vide, blanc, absent ou réduit au seul mot « Équipe » (aucun nom) →
    ``None``, sans erreur."""
    mots = (nom or '').split()
    if mots and mots[0].casefold() in _MOT_EQUIPE:
        mots = mots[1:]
    return mots[0][:1].upper() if mots else None


def position_du_site(chantier):
    """ACHT1511 — ``(latitude, longitude)`` du site (``gps_lat`` / ``gps_lng``
    de la fiche) en nombres décimaux ; ``(None, None)`` dès qu'une des deux
    manque : jamais une moitié de position, jamais une position devinée depuis
    la ville. Lue par la synthèse (``positions``) et les cartes du planning."""
    lat, lng = chantier.gps_lat, chantier.gps_lng
    if lat is None or lng is None:
        return None, None
    return float(lat), float(lng)


def _quantites(chantier):
    """Critique C1 — LA source de ``besoin_materiel`` (et des raisons de
    l'écran Matériel) : ``quantites_nomenclature_chantier``, nomenclature
    gelée au plafond, REPLI sur le gel du devis quand elle est vide. Ce repli
    lit le devis : une lecture par chantier sans nomenclature gelée ET lié à
    un devis (rare : le gel se fait à la création du chantier)."""
    from .selectors import quantites_nomenclature_chantier
    return quantites_nomenclature_chantier(chantier, plafond=True)


def _lectures_groupees(chantiers, produit_ids):
    """Stock, réservations, assemblage, mis de côté et commandes
    (envoyées, au brouillon) :
    4 requêtes, plus une par société.

    Le disponible lu pour un chantier retire ce qui passe avant lui
    (``_anterieures``), jamais sa propre promesse ; ``assemblage`` porte donc
    aussi le « mis de côté », que personne ne peut prendre."""
    societes = {c.company_id for c in chantiers}
    ids_chantiers = [c.pk for c in chantiers]
    from apps.stock.selectors import produits_qs
    stock = dict(produits_qs().filter(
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
    from apps.stock.selectors_promis import mis_de_cote_par_article
    for societe in societes:
        for pid, qte in mis_de_cote_par_article(societe).items():
            assemblage[pid] = assemblage.get(pid, 0) + qte
    from apps.achats.selectors import quantites_en_route_des_chantiers
    return (stock, reservations, assemblage,
            *quantites_en_route_des_chantiers(societes, ids_chantiers, produit_ids))


def _deja_sorties_en_lot(chantiers, quantites):
    """ACHT1424 — ``{pk: {produit_id: int}}`` : la MÊME règle que
    ``selectors.quantites_deja_sorties_chantier`` (écran Matériel), lue en lot
    pour les chantiers dont on calcule le besoin. Chantier sans devis : posé ou
    sorti du stock (``sorties_de_stock.poses_ou_sortis`` : pose validée, passage
    à « Installé », magasin) + ventes soldées (marqueurs nets), en nombre
    constant de requêtes. Chantier né d'un devis : ``sorties_de_la_vente`` lue EN LOT
    (``sorties_des_ventes``, requêtes constantes par société, jamais par
    chantier), plancher le solde-vente. Arrondi HALF_UP à l'entier comme la
    nomenclature."""
    from decimal import ROUND_HALF_UP, Decimal
    from apps.ventes.selectors_sorties_vente import sorties_des_ventes
    from .models import InstallationActivity
    from .services import _MARQUEUR_SOLDE_VENTE
    from .sorties_de_stock import poses_ou_sortis
    cibles = [c for c in chantiers if quantites.get(c.pk)]
    if not cibles:
        return {}
    ids = [c.pk for c in cibles]
    solde = {}
    for iid, valeur in InstallationActivity.objects.filter(
            installation_id__in=ids, field=_MARQUEUR_SOLDE_VENTE,
    ).values_list('installation_id', 'new_value'):
        try:
            pid, qte = valeur.split(':', 1)
            cle = (iid, int(pid))
            solde[cle] = solde.get(cle, Decimal('0')) + Decimal(qte)
        except (ValueError, ArithmeticError):
            continue
    partis = poses_ou_sortis(c for c in cibles if not c.devis_id)
    ventes = {}
    for societe in {c.company_id for c in cibles if c.devis_id}:
        ventes.update(sorties_des_ventes(
            [c.devis_id for c in cibles
             if c.devis_id and c.company_id == societe], societe))
    out = {}
    for c in cibles:
        sorties = ventes.get(c.devis_id, {}) if c.devis_id else None
        par_produit = {}
        for pid in quantites[c.pk]:
            marque = solde.get((c.pk, pid), Decimal('0'))
            if sorties is not None:
                total = max(Decimal(str(sorties.get(pid, 0))), marque)
            else:
                total = partis[c.pk].get(pid, Decimal('0')) + marque
            par_produit[pid] = int(total.quantize(
                Decimal('1'), rounding=ROUND_HALF_UP))
        out[c.pk] = par_produit
    return out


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


def etat_de_ligne(requis, deja_sorti, disponible, en_commande_envoye):
    """MAT-1 — LA règle d'une ligne de nomenclature (un produit du catalogue) :
    ``pret`` = rien ne reste à recevoir ; ``en_route`` = le reste est couvert par
    un bon ENVOYÉ, pas encore reçu ; ``manque`` = le reste ne l'est pas."""
    brut = max(requis - deja_sorti - disponible, 0)
    if not brut:
        return 'pret'
    return 'manque' if brut > max(en_commande_envoye, 0) else 'en_route'


def compte_des_lignes(etats):
    """MAT-1 — ``{total, prets, en_route, manques, etat}`` d'une liste d'états
    de ligne (``etat_de_ligne``) ; ``None`` sans ligne. Une ligne en route n'est
    JAMAIS comptée prête : total = prets + en_route + manques."""
    if not etats:
        return None
    manques, en_route = etats.count('manque'), etats.count('en_route')
    return {'total': len(etats), 'prets': etats.count('pret'),
            'en_route': en_route, 'manques': manques,
            'etat': 'a_commander' if manques else 'en_route' if en_route else 'complet'}


def _sans_prestations(chantiers, quantites):
    """``quantites`` (``{pk: {produit_id: besoin}}``) sans les prestations :
    LA règle du stock (``stock.selectors_prestation.sans_prestations``, celle du
    besoin matériel), nature gelée de la nomenclature du chantier comprise. Une
    requête par société, aucune sans produit."""
    from apps.stock.selectors_prestation import sans_prestations

    from .materiel_chantiers import _produits
    produits = {
        societe: _produits(societe, {pid for c in chantiers if c.company_id == societe
                                     for pid in quantites[c.pk]})
        for societe in {c.company_id for c in chantiers}}
    restantes = {}
    for c in chantiers:
        connus = produits[c.company_id]
        materiel = sans_prestations(
            {pid: connus[pid] for pid in quantites[c.pk] if pid in connus}, c.bom)
        restantes[c.pk] = {pid: q for pid, q in quantites[c.pk].items() if pid in materiel}
    return restantes


def prestations_parmi(chantier, produit_ids):
    """ACHT1982 — ceux de ``produit_ids`` que ``comptes_materiel`` ne compte pas
    parce que ce sont des prestations (la règle de ``_sans_prestations``) ; une
    requête, aucune sans produit."""
    from apps.stock.selectors_prestation import sans_prestations

    from .materiel_chantiers import _produits
    connus = _produits(chantier.company_id, set(produit_ids))
    return set(connus) - set(sans_prestations(connus, chantier.bom))


def comptes_materiel(chantiers):
    """MAT-1 — LA source de l'état du matériel d'un chantier, en lot :
    ``{pk: {total, prets, en_route, manques, etat, commande_prete} ou None}``, en nombre
    constant de requêtes. Lue par la carte et la fiche (``resumes_materiel``)
    et par l'écran Matériel (``materiel_chantiers``).

    Unité = un produit du catalogue de la nomenclature gelée ; une ligne libre
    (sans produit) n'est pas comptée, une prestation non plus : elle ne se
    commande pas (``_sans_prestations``, la règle de l'écran Matériel).
    ``etat`` ∈ a_commander, en_route, complet, pose (chantier installé et
    après) ; ``None`` = aucun article à compter (nomenclature vide ou faite de
    seules prestations) : à renseigner, jamais « complet » ni « 0 / 0 »."""
    chantiers = list(chantiers)
    avant = _statuts_avant_installe()
    quantites = _sans_prestations(chantiers, {c.pk: _quantites(c) for c in chantiers})
    produit_ids = {pid for q in quantites.values() for pid in q}
    if not produit_ids:
        return {c.pk: None for c in chantiers}
    stock, reservations, assemblage, en_commande, brouillons = _lectures_groupees(
        chantiers, produit_ids)
    sorties = _deja_sorties_en_lot(
        [c for c in chantiers if Installation.canonical_statut(c.statut)
         in avant], quantites)
    out = {}
    for chantier in chantiers:
        requis = {pid: q for pid, q in quantites[chantier.pk].items() if pid in stock}
        if Installation.canonical_statut(chantier.statut) not in avant:
            compte = compte_des_lignes(['pret'] * len(requis))
            out[chantier.pk] = dict(compte, etat='pose', commande_prete=False) if compte else None
            continue
        sorti = sorties.get(chantier.pk, {})
        libres = {pid: max(stock[pid] - _anterieures(chantier.pk, pid, reservations, assemblage), 0)
                  for pid in requis}
        etats = [etat_de_ligne(besoin, sorti.get(pid, 0), libres[pid],
                               en_commande.get((chantier.pk, pid), 0))
                 for pid, besoin in requis.items()]
        # Tous les manques tiennent sur un bon AU BROUILLON : il reste à l'envoyer.
        restants = [etat_de_ligne(besoin, sorti.get(pid, 0), libres[pid], sum(
            m.get((chantier.pk, pid), 0) for m in (en_commande, brouillons)))
            for pid, besoin in requis.items()]
        compte = compte_des_lignes(etats)
        out[chantier.pk] = compte and dict(
            compte, commande_prete='manque' in etats and 'manque' not in restants)
    return out


def resumes_materiel(chantiers):
    """``{pk: resume ou None}`` : la forme servie (``materiel_resume``) de
    ``comptes_materiel``. MAT-1 — ``lignes_ok`` = les lignes PRÊTES : une ligne
    en route ne compte plus comme reçue. Aucune lecture d'équipe."""
    return {pk: None if c is None else {
        'lignes_ok': c['prets'], 'lignes_total': c['total'],
        'manques': c['manques'], 'etat': c['etat'], 'commande_prete': c['commande_prete'],
        'libelle': 'posé' if c['etat'] == 'pose' else f"{c['prets']} / {c['total']}"}
        for pk, c in comptes_materiel(chantiers).items()}


def _livraisons_prevues(chantiers):
    """``{pk: date}`` : plus proche date de livraison prévue des BCF ENVOYÉS
    dont le chantier est l'origine du besoin (une requête groupée)."""
    from apps.achats.selectors import livraisons_prevues_des_chantiers
    if not chantiers:
        return {}
    return livraisons_prevues_des_chantiers(
        {c.company_id for c in chantiers}, [c.pk for c in chantiers])


def _pluriel(n, singulier, pluriel):
    return f'{n} {singulier if n == 1 else pluriel}'


def phrase_finie(phrase):
    """M4 — la phrase avec UN seul point final : un mois abrégé (« 28 déc. »)
    ou un nom de société (« S.A. ») en porte déjà un."""
    return phrase if phrase.endswith('.') else f'{phrase}.'


def date_de_pose_dite(faits):
    """S3 — LA date de pose que la carte sert (``date_pose``) : le début RÉEL
    d'une pose commencée ou finie (``debuts_reels_de_pose``), comme
    ``entete_chantier.equipe_pose`` (fiche, page du client) ; sans fait réel,
    la date PRÉVUE retenue, jamais dite comme un début. La journée du jour et
    la prochaine se disent dans la phrase de l'état, jamais ici."""
    return faits.get('debut_pose') or faits.get('date')


def phrase_reception(chantier, jour):
    """ACHT1512 — LA phrase d'un chantier installé dont la réception n'est pas
    faite : « Installé depuis 9 jours, réception pas encore faite ». Une seule
    source pour la carte de « Par étape » et la ligne « À régler » de
    « Aujourd'hui » (toutes deux par ``etape_utile``) ; la fiche dit le même
    geste (``prochaine_action`` : « Fixer la réception avec le client »)."""
    depuis = ''
    if chantier.date_pose_reelle and chantier.date_pose_reelle < jour:
        depuis = f" depuis {_pluriel((jour - chantier.date_pose_reelle).days, 'jour', 'jours')}"
    return f'Installé{depuis}, réception pas encore faite'


def _pose_en_cours(faits):
    from .entete_chantier import _jour
    rang, prochaine = faits.get('pose_du_jour'), faits.get('prochaine_pose')
    if rang:
        return f"Pose jour {rang['n']} sur {rang['total']}"
    if prochaine:
        return f'Pose en cours, prochaine journée le {_jour(prochaine)}'
    return 'Pose en cours'


def geste_de_la_tranche(a_facturer):
    """« à facturer » tant que la facture de la tranche n'est pas émise (à créer
    ou en brouillon), « à encaisser » ensuite : les seuls mots de l'argent dû."""
    return 'à facturer' if a_facturer else 'à encaisser'


def phrase_du_fait(fait, chantier, faits):
    """ACHT1512 — ``(niveau, libelle)`` d'UN fait du chantier : les mots de la
    carte et de la fiche (``etape_utile``) ET des lignes « À régler »
    d'Aujourd'hui (``synthese_chantiers._a_regler``, ``_ligne_argent``), écrits
    ici seulement. ``etape_utile`` choisit le fait le plus urgent ; une ligne
    d'Aujourd'hui dit le sien. ``fait`` : ``manque`` (matériel), ``acompte``
    (pas reçu, avant la pose) ou ``argent`` (tranche due ; « Solde » quand
    ``tranche_due`` n'est pas nommée). Aucun montant. La tranche due dont la
    facture n'est pas émise (à créer ou en brouillon, ``tranche_a_facturer``)
    est « à facturer », comme au bloc argent de la fiche ; émise, « à
    encaisser »."""
    from .entete_chantier import _jour
    date, manques = faits.get('date'), faits.get('manques') or 0
    if fait == 'argent':
        geste = geste_de_la_tranche(faits.get('tranche_a_facturer'))
        return 'a_surveiller', f"{faits.get('tranche_due') or 'Solde'} {geste}"
    if fait == 'acompte':
        # L'acompte passe d'abord ; le manque de matériel reste dit.
        reste = f', {_articles_manquants(manques)}' if manques else ''
        return ('a_regler' if date or manques else 'a_surveiller',
                (f'Pose prévue le {_jour(date)}, acompte non reçu' if date
                 else 'Acompte attendu') + reste)
    if fait != 'manque':
        raise ValueError(f'Fait inconnu : {fait}')
    if Installation.canonical_statut(chantier.statut) == Installation.Statut.EN_COURS:
        return 'a_regler', f'{_pose_en_cours(faits)}, {_articles_manquants(manques)}'
    if date:
        prete = ', commande à envoyer' if faits.get('commande_prete') else ''
        return 'a_regler', f'{_articles_manquants(manques)} pour la pose du {_jour(date)}{prete}'
    if faits.get('commande_prete'):
        return 'a_regler', 'Commande de matériel au brouillon, à envoyer'
    if faits.get('acompte'):
        return 'a_regler', 'Acompte reçu, matériel à commander'
    return 'a_regler', _articles_manquants(manques)


def etape_utile(chantier, faits):
    """ACHT1512 — ``(cle, niveau, libelle)`` : LA seule décision de l'étape
    utile d'un chantier, appelée par la carte (``etat_et_action``) ET par la
    fiche (``prochaine_action``). Même jeu de ``faits`` des deux côtés
    (``faits_des_chantiers``), même ordre : conflit d'équipe du jour à J+7
    (``conflits_chantier``, avant toute étape), acompte, matériel, date et équipe
    de pose, confirmation de la date par le client, pose (le dossier 82-21
    avertit en plus, sans bloquer), réception, argent, réserves, clôture.
    ``cle`` est celle de ``prochaine_action`` (``None`` : clôturé, rien à
    faire). Aucun chiffre sans source ; un seul montant, celui que doit encore
    un chantier clôturé, pour qui voit les ventes (``_cloture_due``)."""
    from .entete_chantier import _jour
    S = Installation.Statut
    statut = Installation.canonical_statut(chantier.statut)
    if faits.get('conflit') and statut != S.CLOTURE:
        return 'regler_conflit', 'a_regler', faits['conflit']['phrase']
    if statut in (S.SIGNE, S.MATERIEL_COMMANDE, S.PLANIFIE):
        return _etape_avant_pose(chantier, faits)
    if statut == S.EN_COURS:
        if faits['manques']:
            return ('terminer_pose', *phrase_du_fait('manque', chantier, faits))
        libelle = _pose_en_cours(faits)
        if faits['etat_materiel'] == 'en_route':
            return 'terminer_pose', 'a_surveiller', f'{libelle}, {_materiel_en_route(faits)}'
        return 'terminer_pose', 'tout_va_bien', libelle
    if statut == S.INSTALLE:
        # Une mise en service datée (aujourd'hui ou plus tard) passe avant la
        # réception : c'est ce qui se fait d'abord sur le chantier.
        mise_en_service = faits.get('mise_en_service')
        if mise_en_service:
            return ('mettre_en_service', 'tout_va_bien',
                    "Mise en service aujourd'hui" if mise_en_service == faits['jour']
                    else f'Mise en service prévue le {_jour(mise_en_service)}')
        if not chantier.date_reception:
            return 'fixer_reception', 'a_surveiller', phrase_reception(chantier, faits['jour'])
        return ('fixer_reception', 'tout_va_bien',
                f'Installé, réception notée le {_jour(chantier.date_reception)}')
    if statut == S.RECEPTIONNE:
        # Un reste à payer, facturé ou non : jamais « tout va bien ». La
        # tranche vraiment due (lecture de « À encaisser ») pour qui voit les
        # ventes ; sinon le mot général. Le montant pour personne ici.
        if faits.get('reste_a_payer'):
            return ('facturer_etape', *phrase_du_fait('argent', chantier, faits))
        reserves = faits.get('reserves_ouvertes') or 0
        if reserves:
            return ('cloturer', 'a_surveiller',
                    _pluriel(reserves, 'réserve ouverte', 'réserves ouvertes'))
        return 'cloturer', 'tout_va_bien', 'Réceptionné, chantier à clôturer'
    if faits.get('reste_a_payer'):
        # Clôturer n'efface aucune dette : jamais de vert tant qu'il reste dû.
        return None, 'a_surveiller', _cloture_due(chantier, faits)
    return None, 'tout_va_bien', chantier.get_statut_display()


def _cloture_due(chantier, faits):
    """« Clôturé, 4 800 DH dus » pour qui voit les montants de vente ; sinon
    « Clôturé, reste dû »."""
    montant = faits.get('reste_du')
    return f"{chantier.get_statut_display()}, {f'{montant} dus' if montant else 'reste dû'}"


def _articles_manquants(n):
    return _pluriel(n, 'article manque', 'articles manquent')


def _materiel_en_route(faits):
    from .entete_chantier import _jour
    livraison = faits.get('livraison')
    return 'matériel en route' + (f', livraison {_jour(livraison)}' if livraison else '')


def cle_de_pose(confirmation):
    """ACHT1902 — ``confirmer_pose`` tant que le client n'a pas confirmé la date
    (pas de réponse, ou une autre date proposée), sinon ``poser``.
    ``confirmation`` : forme de ``confirmation_pose.confirmations_date_pose`` ;
    ``None`` = rien à confirmer (date passée, pose commencée)."""
    from .confirmation_pose import A_CONFIRMER, AUTRE_DATE_PROPOSEE
    etat = (confirmation or {}).get('etat')
    return 'confirmer_pose' if etat in (A_CONFIRMER, AUTRE_DATE_PROPOSEE) else 'poser'


def avertissement_dossier(faits):
    """« dossier réseau à renseigner » / « refusé » / « non approuvé », ``None``
    quand il est en règle. Le dossier 82-21 AVERTIT, il n'empêche jamais
    « prêt » et ne met jamais un chantier « à régler » : ces mots suivent la
    phrase de l'étape (carte, fiche) et sont servis à part (synthèse, Planning)."""
    if faits['dossier_ok']:
        return None
    detail = faits.get('dossier_detail')
    court = detail if detail in (DOSSIER_A_RENSEIGNER, DOSSIER_REFUSE) else 'non approuvé'
    return f'dossier réseau {court}'


def _etape_avant_pose(chantier, faits):
    """Avant la pose : le premier point manquant de « Prêt à poser ? », dans
    l'ordre de la fiche, puis la confirmation de la date par le client. Une
    pose déjà datée à qui il manque l'acompte ou le matériel est « à régler ».
    Le dossier réseau, lui, avertit (``avertissement_dossier``) : l'étape reste
    la sienne, « à surveiller » au plus. Il ne devient l'étape que s'il ne reste
    rien d'autre à faire, ou, sans aucune donnée, tant que la pose datée n'a pas
    d'équipe (N-1)."""
    if not faits['acompte']:
        return ('demander_acompte', *phrase_du_fait('acompte', chantier, faits))
    if faits['manques']:
        cle = 'envoyer_commande' if faits.get('commande_prete') else 'commander_manques'
        return (cle, *phrase_du_fait('manque', chantier, faits))
    cle, niveau, libelle = _etape_de_pose(faits)
    dossier = avertissement_dossier(faits)
    if dossier is None:
        return cle, niveau, libelle
    sans_equipe = faits['date'] and not faits['equipe']
    if niveau == 'tout_va_bien' or (
            sans_equipe and faits.get('dossier_detail') == DOSSIER_A_RENSEIGNER):
        cle = 'dossier_82_21'
    return cle, 'a_surveiller', f'{libelle}, {dossier}'


def _etape_de_pose(faits):
    """Acompte et matériel en règle : la date, l'équipe, la confirmation du
    client, puis la pose. Non confirmée, elle est « à surveiller ». Un premier
    jour de pose PASSÉ sans que le chantier soit « En cours » l'est aussi :
    jamais « tout va bien », même quand la fin prévue est encore à venir."""
    from .entete_chantier import _jour
    date = faits['date']
    pose = f'Pose prévue le {_jour(date)}' if date else ''
    en_route = faits['etat_materiel'] == 'en_route'
    if not date:
        if en_route:
            libelle = f'Acompte reçu, {_materiel_en_route(faits)} : date de pose à fixer'
        elif faits['etat_materiel'] == 'complet':
            libelle = 'Acompte reçu, matériel complet : date de pose à fixer'
        else:
            libelle = 'Acompte reçu, date de pose à fixer'
        return 'fixer_date_pose', 'a_surveiller', libelle
    if not faits['equipe']:
        return 'fixer_date_pose', 'a_surveiller', f'{pose}, équipe à choisir'
    confirmation = faits.get('confirmation')
    if cle_de_pose(confirmation) == 'confirmer_pose':
        proposee = confirmation.get('date_proposee')
        attente = (f'le client propose plutôt le {_jour(date_iso.fromisoformat(proposee))}'
                   if proposee else 'à confirmer avec le client')
        # Le matériel encore en route reste dit.
        reste = f', {_materiel_en_route(faits)}' if en_route else ''
        return 'confirmer_pose', 'a_surveiller', f'{pose}, {attente}{reste}'
    debut, partie = faits.get('pose_passee') or (date, False)
    if debut < faits['jour']:
        reste = f', {_materiel_en_route(faits)}' if en_route else ''
        suite = "commencée, étape à passer en cours" if partie else 'pas commencée'
        return 'poser', 'a_surveiller', f'Pose prévue le {_jour(debut)}, {suite}{reste}'
    if en_route:
        return 'poser', 'a_surveiller', _materiel_en_route(faits).capitalize()
    return 'poser', 'tout_va_bien', pose


def _pose_passee(poses, jour):
    """``(premier jour de pose passé, une équipe est-elle partie ?)`` ; ``None``
    sans jour de pose passé. L'équipe est partie dès qu'une de ces poses a
    dépassé « Prête » : son statut ne fait jamais avancer le chantier."""
    from .confirmation_pose import _AVANT_DEPART
    passees = [p for p in poses if p.date_prevue < jour]
    if not passees:
        return None
    return (min(p.date_prevue for p in passees),
            any(p.statut not in _AVANT_DEPART for p in passees))


def _ajouter_pose_passee(faits, chantiers, par, jour):
    """Pose le fait ``pose_passee`` (``_pose_passee``) : LA même lecture pour
    la carte et la fiche ; aucune requête."""
    for c in chantiers:
        faits[c.pk]['pose_passee'] = _pose_passee(par[c.pk], jour)


#: Tour 5, N-1 — ni dossier réglementaire, ni statut saisi sur le chantier.
DOSSIER_A_RENSEIGNER = 'à renseigner'
DOSSIER_REFUSE = 'refusé'


# D-CHL5-99 — le détail d'un dossier parti chez l'autorité, pas encore approuvé.
DOSSIER_DEPOSE_NON_APPROUVE = 'déposé, pas encore approuvé'


def verdict_du_dossier(statut, refuse=False, non_concerne=False):
    """``(en règle ?, détail)`` : LA règle de l'état du dossier réseau, pour la
    fiche, la carte, le Matériel, le Planning, la Réception et
    ``services.compute_chantier_readiness``. ``statut`` : celui du dossier
    réglementaire, à défaut la saisie du chantier. DEUX états distincts :
    « Non concerné » dit par quelqu'un (``non_concerne`` :
    ``dossier_reseau.dit_non_concerne``) n'est jamais un manque ; la même
    valeur restée PAR DÉFAUT est l'absence de donnée, « à renseigner », jamais
    un vert. Le détail est court et sans point, comme la maquette
    (« déclaration déposée ») : il suit toujours « Dossier réseau », comme
    dans ``avertissement_dossier``."""
    from .services import _STATUTS_CHANTIER_APPROUVES
    Dossier = Installation.DossierStatut
    if statut == Dossier.NON_CONCERNE and not refuse:
        return (True, str(Dossier.NON_CONCERNE.label)) if non_concerne else (False, DOSSIER_A_RENSEIGNER)
    if refuse:
        return False, DOSSIER_REFUSE
    if statut in _STATUTS_CHANTIER_APPROUVES:
        return True, str(Dossier(statut).label)
    return False, DOSSIER_DEPOSE_NON_APPROUVE if statut == Dossier.DEPOSE else 'à déposer'


def raison_du_dossier(statut):
    """ACHT1982 — le refus d'étape quand le dossier 82-21 n'est pas en règle
    (``None`` s'il l'est) :
    la tournure de la fiche et de l'écran Matériel (« Dossier réseau
    (loi 82-21) à déposer. »), jamais une seconde."""
    from .selectors_lot import DOSSIER_RESEAU
    ok, detail = verdict_du_dossier(statut)
    return None if ok else phrase_finie(f'{DOSSIER_RESEAU} {detail}')


def dossiers_en_lot(chantiers):
    """``{pk: (en règle ?, détail)}`` du dossier 82-21, en UNE requête au plus :
    ``verdict_du_dossier`` sur la même source que
    ``services.etat_dossier_8221``, qui lit un chantier à la fois : le dossier
    réglementaire le plus récent du devis, de la même société ; à défaut la
    saisie chantier."""
    from .dossier_reseau import dit_non_concerne
    from .services import STATUT_DOSSIER_VERS_CHANTIER
    statuts = {}
    avec_devis = [c for c in chantiers if c.devis_id and c.company_id]
    if avec_devis:
        from apps.ventes.selectors_reglementaire import statuts_des_dossiers_8221
        statuts = statuts_des_dossiers_8221(
            {c.company_id for c in avec_devis}, {c.devis_id for c in avec_devis})
    out = {}
    for c in chantiers:
        reglementaire = statuts.get((c.company_id, c.devis_id))
        out[c.pk] = verdict_du_dossier(
            c.dossier_statut if reglementaire is None
            else STATUT_DOSSIER_VERS_CHANTIER.get(
                reglementaire, Installation.DossierStatut.A_DEPOSER),
            reglementaire == 'refuse', dit_non_concerne(c))
    return out


def _reserves_ouvertes(chantiers):
    """``{pk: nombre}`` des réserves ouvertes (du chantier ou d'une de ses
    interventions), une requête ; « ouverte » = LA définition de
    ``selectors_recette.filtre_reserves_ouvertes`` (ouverte ET non retirée)."""
    from django.db.models import Q
    from .models import Reserve
    from .selectors_recette import filtre_reserves_ouvertes
    societe = {c.pk: c.company_id for c in chantiers}
    ouvertes = {}
    for reserve_societe, direct, par_intervention in (
            Reserve.objects
            .filter(Q(installation_id__in=societe)
                    | Q(intervention__installation_id__in=societe),
                    Q(company_id__in=set(societe.values())) | Q(company__isnull=True),
                    filtre_reserves_ouvertes())
            .values_list('company_id', 'installation_id',
                         'intervention__installation_id')):
        for pk in {direct, par_intervention}:  # jamais comptée deux fois
            if pk in societe and reserve_societe in (None, societe[pk]):
                ouvertes[pk] = ouvertes.get(pk, 0) + 1
    return ouvertes


def _series_onduleur(chantiers, user=None):
    """``{pk: [n° de série]}`` des onduleurs de ces chantiers, deux requêtes :
    ceux du PARC (``sav.Equipement``, ni remplacé, ni au rebut), puis ceux
    RELEVÉS sur une intervention non annulée et pas encore au parc, si ``user``
    lit les séries relevées (``recherche_serie`` : la même union que le filtre
    ``serie`` de la liste). Un numéro que le parc de CE chantier connaît suit le
    parc : l'onduleur remplacé ne revient pas par son relevé. « Onduleur » = le
    rôle du produit (``entete_chantier._genre``) ; relevé sans produit : omis."""
    from apps.sav.selectors_chantier import equipements_a_numero_de_serie
    from .entete_chantier import _genre
    from .recherche_serie import lit_les_series, series_relevees
    societe = {c.pk: c.company_id for c in chantiers}
    if not societe:
        return {}
    series, connus = {}, set()
    produit = ('produit__categorie', 'produit__fiche_technique')
    for e, en_service in equipements_a_numero_de_serie(set(societe.values()), societe):
        if e.company_id != societe[e.installation_id]:
            continue
        connus.add((e.installation_id, e.numero_serie.strip().upper()))
        if en_service and _genre(e.produit) == 'onduleur':
            series.setdefault(e.installation_id, []).append(e.numero_serie)
    if not lit_les_series(user):
        return series
    for r in (series_relevees()
              .filter(intervention__installation_id__in=societe, produit__isnull=False,
                      company_id__in=set(societe.values()))
              .select_related('intervention', *produit).order_by('id')):
        pk, numero = r.intervention.installation_id, r.numero_serie.strip()
        if (not numero or r.company_id != societe[pk] or (pk, numero.upper()) in connus
                or _genre(r.produit) != 'onduleur'):
            continue
        connus.add((pk, numero.upper()))
        series.setdefault(pk, []).append(numero)
    return series


def _mises_en_service_prevues(chantiers, jour):
    """``{pk: (date, équipe)}`` de la prochaine mise en service PRÉVUE (aujourd'hui ou
    plus tard) des chantiers installés : l'intervention « Mise en service » non
    annulée et pas encore terminée. Une requête, aucune sans chantier installé.
    ``date_mise_en_service`` du chantier est la date RÉELLE : renseignée, il
    n'y a plus rien de prévu. ``équipe`` : ``date_de_pose.equipe_de_pose`` de
    cette intervention (équipe, à défaut technicien), ``None`` sans personne."""
    from .date_de_pose import equipe_de_pose
    from .models import Intervention
    societe = {c.pk: c.company_id for c in chantiers
               if not c.annule and not c.date_mise_en_service
               and Installation.canonical_statut(c.statut) == Installation.Statut.INSTALLE}
    if not societe:
        return {}
    prevues = {}
    for i in (
            Intervention.objects
            .filter(installation_id__in=societe, company_id__in=set(societe.values()),
                    type_intervention=Intervention.Type.MISE_EN_SERVICE,
                    annulee=False, date_prevue__gte=jour)
            .exclude(statut__in=(Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE))
            .select_related('equipe_ref', 'technicien')
            .order_by('date_prevue', 'id')):
        if i.company_id == societe[i.installation_id]:
            prevues.setdefault(i.installation_id, (i.date_prevue, equipe_de_pose(i)))
    return prevues


def _tranches_dues_en_lot(chantiers, user):
    """``{pk: {cle, libelle, …}}`` de la PREMIÈRE tranche exigible et non payée : la
    lecture de « À encaisser » (``synthese_chantiers.tranches_a_encaisser``,
    ACHT1530), une fois par société. Vide sans ``ventes_voir``."""
    # Import local : ``synthese_chantiers`` importe ce module.
    from .synthese_chantiers import tranches_a_encaisser
    if user is None or not chantiers:
        return {}
    par_societe = {}
    for c in chantiers:
        par_societe.setdefault(c.company_id, []).append(c)
    return {pk: tranches[0]
            for lot in par_societe.values()
            for pk, tranches in tranches_a_encaisser(lot[0].company, user, lot).items()
            if tranches}


def cles_a_emettre(chantiers):
    """``{devis_id: clés}`` des tranches dont la facture n'est pas émise, sous
    UN mémo de configuration (comme ``synthese_chantiers._etats_des_ventes`` :
    hors requête HTTP, sinon, une lecture du profil société par vente)."""
    from apps.ventes.selectors import cles_des_tranches_a_emettre
    from core import request_cache
    devis = _devis_de_la_societe(chantiers)
    if not devis:
        return {}
    if request_cache.is_active():
        return cles_des_tranches_a_emettre(devis)
    with request_cache.request_scope():
        return cles_des_tranches_a_emettre(devis)


def _devis_de_la_societe(chantiers):
    """Les devis liés, sans jamais celui d'une autre société."""
    return [c.devis for c in chantiers
            if c.devis_id and c.devis.company_id == c.company_id]


def _solde_du_cloture(etat, voit_montants):
    """``{reste_a_payer, reste_du}`` d'un chantier clôturé : le montant en
    mots (« 4 800 DH »), ``None`` pour qui ne voit pas les ventes."""
    from decimal import Decimal

    from .fil_chantier import _en_dh
    reste = Decimal((etat or {}).get('reste_a_payer_ttc') or 0)
    du = reste >= Decimal('0.01')
    return {'reste_a_payer': du, 'reste_du': _en_dh(reste) if du and voit_montants else None}


def _clotures_vendus(chantiers):
    """Les chantiers clôturés d'un devis accepté : la règle d'« À encaisser »
    (``synthese_chantiers._reste_sans_tranche``)."""
    return [c for c in chantiers if not c.annule and c.devis_id
            and c.devis.company_id == c.company_id and c.devis.statut == 'accepte'
            and Installation.canonical_statut(c.statut) == Installation.Statut.CLOTURE]


def faits_des_chantiers(chantiers, materiel, poses, jour, etats=None, user=None,
                        reserves=None):
    """ACHT1512 — ``{pk: faits}`` : LE jeu de faits d'``etape_utile``, lu EN LOT
    pour la page de cartes comme pour la fiche. ``materiel`` :
    ``resumes_materiel`` ; ``poses`` : ``poses_retenues`` ; ``etats`` :
    ``etat_vente_map`` déjà lu par l'appelant, sinon lu ici en un appel pour
    les seuls chantiers réceptionnés ou clôturés d'un devis accepté. Le reste à
    payer n'est gardé qu'en oui / non ; son montant (``reste_du``) seulement
    pour un chantier clôturé et qui voit les ventes. ``confirmation`` : la réponse du client
    à la date de pose (ACHT1902), ``None`` quand rien n'est à confirmer.
    ``user`` : qui regarde, pour nommer la tranche due (``tranche_due``) à qui
    voit les ventes, sa clé d'échéancier (``tranche_due_cle``) et si sa facture
    reste à émettre (``tranche_a_facturer``) ; ``reserves`` :
    ``_reserves_ouvertes`` déjà lu."""
    from decimal import Decimal

    from apps.ventes.selectors import acomptes_payes_par_devis

    from .confirmation_pose import confirmations_date_pose
    from .date_de_pose import date_retenue
    from .entete_chantier import equipes_des_chantiers
    from .synthese_chantiers import _etats_des_ventes, voit_montants_vente
    chantiers = list(chantiers)
    devis = _devis_de_la_societe(chantiers)
    acomptes = acomptes_payes_par_devis(devis) if devis else {}
    dossiers = dossiers_en_lot(chantiers)
    recus = [c for c in chantiers if not c.annule
             and Installation.canonical_statut(c.statut) == Installation.Statut.RECEPTIONNE]
    clos = _clotures_vendus(chantiers)
    if etats is None:
        dus = _devis_de_la_societe(recus + clos)
        etats = _etats_des_ventes(dus, None) if dus else {}
    if reserves is None:
        reserves = _reserves_ouvertes(recus) if recus else {}
    mises_en_service = _mises_en_service_prevues(chantiers, jour)
    # Deux requêtes pour toute la page (poses, réponses), jamais par carte.
    confirmations = {f['installation']: f
                     for f in confirmations_date_pose(chantiers, jour=jour)}
    equipes = equipes_des_chantiers(chantiers, poses)  # au plus une requête
    faits = {}
    for c in chantiers:
        resume, pose = materiel.get(c.pk) or {}, poses.get(c.pk)
        dossier_ok, dossier_detail = dossiers[c.pk]
        # Installé, mise en service datée : personne n'est « à choisir » quand
        # elle a son technicien ; l'équipe de la pose, si connue, reste dite.
        date_mes, equipe_mes = mises_en_service.get(c.pk) or (None, None)
        faits[c.pk] = {
            'jour': jour, 'acompte': bool(acomptes.get(c.devis_id, False)),
            'manques': resume.get('manques') or 0, 'etat_materiel': resume.get('etat'),
            'commande_prete': resume.get('commande_prete', False),
            'dossier_ok': dossier_ok, 'dossier_detail': dossier_detail,
            'date': date_retenue(c, pose), 'equipe': equipes[c.pk] or equipe_mes,
            'confirmation': confirmations.get(c.pk),
            'mise_en_service': date_mes}
    for c in recus:
        etat = etats.get(c.devis_id) or {}
        faits[c.pk]['reste_a_payer'] = Decimal(etat.get('reste_a_payer_ttc') or 0) > 0
        faits[c.pk]['reserves_ouvertes'] = reserves.get(c.pk, 0)
    voit = voit_montants_vente(user)
    for c in clos:
        faits[c.pk].update(_solde_du_cloture(etats.get(c.devis_id), voit))
    tranches = _tranches_dues_en_lot(
        [c for c in recus if faits[c.pk]['reste_a_payer']], user)
    # Pas encore émise (à créer OU en brouillon) : « à facturer », la règle du
    # bloc argent de la fiche (``prochaine_tranche_a_emettre``).
    a_emettre = cles_a_emettre([c for c in recus if c.pk in tranches])
    devis_de = {c.pk: c.devis_id for c in recus}
    for pk, tranche in tranches.items():
        faits[pk].update(
            tranche_due=tranche['libelle'], tranche_due_cle=tranche['cle'],
            tranche_a_facturer=tranche['cle'] in a_emettre.get(devis_de[pk], ()))
    return faits


def premier_jour_de_pose(chantier):
    """M3 — le début RÉEL de la pose d'UN chantier, à tout statut (celui de
    ``debut_pose``, ``selectors_lot.debuts_reels_de_pose``) : la date de
    l'étape « En cours » de la frise de la fiche et de la page du client.
    ``None`` sans fait réel, jamais une date seulement prévue."""
    from .selectors_lot import debuts_reels_de_pose
    return debuts_reels_de_pose(chantier.company_id, [chantier.pk]).get(chantier.pk)


def _ajouter_jours_de_pose(faits, chantiers, par, jour):
    """Complète ``faits`` pour la carte d'un chantier en cours : « jour N sur
    M » de la pose du jour et prochaine journée (jours PRÉVUS), début RÉEL de
    la pose (``debuts_reels_de_pose``). En lot par société ; aucune requête
    sans chantier en cours ni posé. ``par`` ne porte que les poses datées : le
    début réel, qui lit aussi les poses sans date, fait sa propre lecture. Pose
    FINIE : le début réel seul, celui de l'en-tête (``periode_pose``)."""
    from .periode_pose import pose_finie
    from .selectors_lot import (
        debuts_reels_de_pose, jour_sur_total, jours_de_pose_par_chantier,
    )
    en_cours = [c for c in chantiers if not c.annule
                and Installation.canonical_statut(c.statut) == Installation.Statut.EN_COURS]
    posees = [c for c in chantiers if pose_finie(c)]
    for societe in {c.company_id for c in en_cours + posees}:
        lignes = [c for c in en_cours if c.company_id == societe]
        jours_pose = jours_de_pose_par_chantier(societe, [c.pk for c in lignes])
        finies = [c for c in posees if c.company_id == societe]
        debuts = debuts_reels_de_pose(societe, [c.pk for c in lignes + finies])
        for c in finies:
            faits[c.pk]['debut_pose'] = debuts.get(c.pk)
        for c in lignes:
            poses = sorted(par.get(c.pk, ()), key=lambda p: (p.date_prevue, p.pk))
            du_jour = next((p for p in poses if p.date_prevue == jour), None)
            faits[c.pk]['pose_du_jour'] = (jour_sur_total(du_jour, jours_pose)
                                           if du_jour is not None else None)
            faits[c.pk]['prochaine_pose'] = next(
                (p.date_prevue for p in poses if p.date_prevue > jour), None)
            faits[c.pk]['debut_pose'] = debuts.get(c.pk)


def pose_commencee(chantier):
    """T3-F6 — la pose d'UN chantier en cours, par le calcul même de la carte
    (``_ajouter_jours_de_pose``) : ``{pose_du_jour, prochaine_pose,
    debut_pose}`` ; ``{}`` hors « En cours » ou annulé."""
    from core.dates import aujourd_hui_local
    from .date_de_pose import poses_par_chantier
    if chantier.annule or (Installation.canonical_statut(chantier.statut)
                           != Installation.Statut.EN_COURS):
        return {}
    faits = {chantier.pk: {}}
    _ajouter_jours_de_pose(faits, [chantier], poses_par_chantier([chantier]), aujourd_hui_local())
    return faits[chantier.pk]


def etat_et_action(chantier, retard, faits):
    """``(etat_carte, action)`` d'une carte, construits UNIQUEMENT depuis des
    faits mesurés ; chantier annulé : ``(None, None)``. Un retard (calcul
    serveur) passe devant la phrase de l'étape ; sinon la carte dit l'étape
    utile (``etape_utile``), la même que la fiche. Le petit bouton « Matériel
    à commander » (« Commande à envoyer » quand le bon est déjà préparé) suit
    les manques, quelle que soit l'étape."""
    from .entete_chantier import _jour
    if chantier.annule:
        return None, None
    action = None
    if faits['manques']:
        action = ({'libelle': 'Commande à envoyer', 'geste': 'envoyer_commande'}
                  if faits.get('commande_prete') else
                  {'libelle': 'Matériel à commander', 'geste': 'commander_manques'})
    if retard and retard.get('en_retard'):
        jours = _pluriel(retard['jours'], 'jour', 'jours')
        # C5-4 : la prochaine journée planifiée d'une pose en cours, sauf si l'équipe y est aujourd'hui.
        suite = faits.get('prochaine_pose') if not faits.get('pose_du_jour') else None
        reprise = f', reprise le {_jour(suite)}' if suite else ''
        return {'niveau': 'a_regler', 'libelle': f'En retard de {jours}{reprise}'}, action
    _cle, niveau, libelle = etape_utile(chantier, faits)
    return {'niveau': niveau, 'libelle': libelle}, action


def _faits_et_etats(chantiers, jour, materiel, par, livraisons=None, user=None, reserves=None,
                    compte=None):
    """``(faits, {pk: (etat_carte, action)})`` : LE calcul de l'état d'un lot de
    chantiers. La carte, la fiche (``etat_de_la_fiche``) et « à l'heure »
    d'Aujourd'hui (``niveaux_des_chantiers``) en partent toutes les trois.
    ``compte`` : qui regarde, pour ne nommer dans un conflit que les chantiers
    qu'il lit (à défaut ``user``, qui nomme en plus la tranche due)."""
    from .conflits_chantier import conflits_par_chantier
    from .date_de_pose import poses_retenues
    from .retard_chantier import retard_du_chantier
    faits = faits_des_chantiers(chantiers, materiel, poses_retenues(chantiers, jour, par), jour,
                                user=user, reserves=reserves)
    _ajouter_jours_de_pose(faits, chantiers, par, jour)
    _ajouter_pose_passee(faits, chantiers, par, jour)
    conflits, etats = conflits_par_chantier(chantiers, jour, compte or user), {}
    for c in chantiers:
        faits[c.pk]['conflit'] = conflits.get(c.pk)
        faits[c.pk]['livraison'] = (livraisons or {}).get(c.pk)
        etats[c.pk] = etat_et_action(c, retard_du_chantier(c, jour, par[c.pk]), faits[c.pk])
    return faits, etats


def niveaux_des_chantiers(chantiers, jour, materiel, par, compte=None):
    """``(faits, {pk: {'niveau', 'libelle'}})`` : l'état de la carte (niveau
    ``a_regler``, ``a_surveiller``, ``tout_va_bien`` et sa phrase) pour un lot,
    sans carte à construire, et les faits lus pour lui, que les lignes
    d'Aujourd'hui redisent (``phrase_du_fait``) sans rien relire : requêtes en
    nombre constant.
    ``materiel`` : ``resumes_materiel`` ; ``par`` :
    ``poses_par_chantier`` ; ``compte`` : qui regarde (conflits). Un chantier
    annulé n'a pas de niveau."""
    faits, etats = _faits_et_etats(chantiers, jour, materiel, par, compte=compte)
    return faits, {pk: etat for pk, (etat, _action) in etats.items() if etat}


def _jours_sans_nouvelle(chantiers, jour):
    """ACHT1904 — ``{pk: jours}`` des clients sans nouvelle de la page, par LA
    règle d'Aujourd'hui (``synthese_chantiers.jours_sans_nouvelle``), en lot
    par société."""
    from .synthese_chantiers import jours_sans_nouvelle
    par_societe = {}
    for c in chantiers:
        par_societe.setdefault(c.company_id, []).append(c)
    muets = {}
    for company_id, lot in par_societe.items():
        muets.update(jours_sans_nouvelle(company_id, lot, jour))
    return muets


def pompe_cv(chantier):
    """ACHT1949 — CV de la pompe d'un chantier de pompage, lu sur son devis ;
    ``None`` si inconnu ou pour un autre type de chantier."""
    from apps.ventes.selectors_pompage import cv_de_la_pompe
    devis = chantier.devis if chantier.type_installation == Installation.TypeInstallation.AGRICOLE else None
    return cv_de_la_pompe(devis) if devis is not None and devis.company_id == chantier.company_id else None


def cartes_de_la_page(chantiers, user=None):
    """``{pk: {equipe_nom, equipe_initiale, materiel_resume, …}}`` pour une page
    de chantiers (instances), en nombre constant de requêtes. ``user`` : qui
    regarde ; sans lui, la tranche due n'est pas nommée (« Solde à
    encaisser ») et les séries relevées ne sont pas dites."""
    from core.dates import aujourd_hui_local
    from .date_de_pose import poses_par_chantier
    from .materiel_chantiers import chantiers_en_manque
    chantiers = list(chantiers)
    materiel = resumes_materiel(chantiers)
    en_manque = {c.pk for c in chantiers_en_manque(chantiers, materiel)}
    aujourd_hui = aujourd_hui_local()
    # Rejeu R2/R5 — la pose retenue (une requête) donne la date ET l'équipe,
    # comme « Date et équipe » de la fiche ; l'acompte est lu en lot.
    par = poses_par_chantier(chantiers)  # N3 : le retard lit les mêmes poses
    livraisons = _livraisons_prevues(chantiers)  # une requête groupée
    actifs = [c for c in chantiers if not c.annule]
    reserves = _reserves_ouvertes(actifs) if actifs else {}
    series = _series_onduleur(chantiers, user)
    muets = _jours_sans_nouvelle(actifs, aujourd_hui)
    faits, etats = _faits_et_etats(
        chantiers, aujourd_hui, materiel, par, livraisons, user, reserves)
    cartes = {}
    for chantier in chantiers:
        fait = faits[chantier.pk]
        equipe, livraison = fait['equipe'], livraisons.get(chantier.pk)
        pose = date_de_pose_dite(fait)
        etat, action = etats[chantier.pk]
        cartes[chantier.pk] = {
            'equipe_nom': equipe, 'equipe_initiale': initiale_equipe(equipe),
            'materiel_resume': materiel[chantier.pk],
            # S5 — LE filtre « Matériel manquant », la règle de son compteur
            # (``chantiers/synthese/`` ``filtres.materiel_manquant``).
            'materiel_manquant': chantier.pk in en_manque,
            # srv-complements — livraison, état et petit bouton de la carte.
            'livraison_prevue': livraison.isoformat() if livraison else None,
            # Rejeu C1, S3 — LA date de pose, celle de l'entête de la fiche.
            'date_pose': pose.isoformat() if pose else None,
            'etat_carte': etat, 'action': action,
            # ACHT1904 — second fait, à côté de l'état (qui dit le plus urgent)
            # et quel que soit son niveau ; ``None`` = rien à signaler.
            'sans_nouvelle_jours': muets.get(chantier.pk),
            # À tout statut (réserve retirée jamais comptée) ; 0 = aucune,
            # ``None`` = pas mesuré (chantier annulé).
            'reserves_ouvertes': None if chantier.annule else reserves.get(chantier.pk, 0),
            # Onduleurs du parc et relevés sur les interventions ; [] = aucun saisi.
            'series_onduleur': series.get(chantier.pk, []),
            'pompe_cv': pompe_cv(chantier)}
    return cartes


def cartes_de_la_liste(page, user):
    """Les cartes de la LISTE, avec ``peut_modifier`` : le verdict du PATCH de
    CHAQUE chantier (droits du compte ET portée d'écriture), en une requête pour
    la page. L'équipe se lit plus large qu'elle ne s'écrit : un Technicien
    responsable voit ses collègues, et leur chantier lui répond 404."""
    from .ecritures_ouvertes import _vue_de_la_route
    from .permissions import les_objets_ouverts
    cartes = cartes_de_la_page(page, user)
    ouverts = les_objets_ouverts(
        _vue_de_la_route('installation-detail'), 'partial_update', user, list(cartes), methode='PATCH')
    for pk, carte in cartes.items():
        carte['peut_modifier'] = pk in ouverts
    return cartes


def etat_de_la_fiche(chantier, user=None):
    """L'état de la CARTE (``{'niveau', 'libelle'}``, ``None`` si annulé) pour
    l'entête de la fiche : même calcul, donc même couleur des deux côtés. Le
    bandeau de la fiche ne lisait que ``retard`` et disait « À l'heure » en
    vert quand la carte était rouge (pose datée sans acompte ou sans matériel).
    Un chantier « à régler » n'est jamais « à l'heure »."""
    return cartes_de_la_page([chantier], user)[chantier.pk]['etat_carte']


def carte_de_la_fiche(serialiseur, chantier):
    """LA carte du chantier (``cartes_de_la_page``), calculée une fois par
    réponse d'UN chantier : la fiche y lit son état, ses réserves ouvertes et
    « sans nouvelle depuis N jours », donc jamais autre chose que le tableau."""
    cache = serialiseur.__dict__.setdefault('_cartes_fiche', {})
    if chantier.pk not in cache:
        user = getattr(serialiseur.context.get('request'), 'user', None)
        cache[chantier.pk] = cartes_de_la_page([chantier], user)[chantier.pk]
    return cache[chantier.pk]


def champ_de_carte(schema):
    """Champ de sérialiseur en lecture seule qui sert, sous son propre nom, la
    clé de la carte du chantier : dans la liste, ``context['cartes_chantier']``
    (rempli par ``cartes_de_la_page``) ; sur la fiche, ``carte_de_la_fiche``
    (``get_fields`` n'y laisse que les clés du détail) ; ``None`` sans vue.
    ``schema`` : le champ DRF qui le décrit au schéma. Une clé de plus sur la
    carte = une ligne au sérialiseur, sans méthode."""
    from drf_spectacular.utils import extend_schema_field
    from rest_framework import serializers

    @extend_schema_field(schema)
    class _CleDeCarte(serializers.Field):
        def __init__(self):
            super().__init__(source='*', read_only=True)

        def to_representation(self, obj):
            vue = self.parent.context.get('view')
            if getattr(vue, 'action', 'list') != 'list':
                return carte_de_la_fiche(self.parent, obj).get(self.field_name)
            cartes = self.parent.context.get('cartes_chantier') or {}
            return (cartes.get(obj.pk) or {}).get(self.field_name)

    return _CleDeCarte()
