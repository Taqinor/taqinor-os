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
from django.apps import apps as django_apps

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


def _equipe_du_chantier(chantier):
    """``(nom, initiale)`` de l'équipe de pose du chantier : ACHT1423, la même
    règle que l'entête de la fiche (``entete_chantier.equipe_du_chantier``) ;
    ``(None, None)`` sans équipe affectée (le front écrit « équipe à
    choisir »)."""
    from .entete_chantier import equipe_du_chantier
    equipe = equipe_du_chantier(chantier)
    nom = (equipe.nom or '').strip() if equipe is not None else ''
    return (nom or None), initiale_equipe(nom)


def _quantites(chantier):
    """Critique C1 — LA source de ``besoin_materiel`` (et des raisons de
    l'écran Matériel) : ``quantites_nomenclature_chantier``, nomenclature
    gelée au plafond, REPLI sur le gel du devis quand elle est vide. Ce repli
    lit le devis : une lecture par chantier sans nomenclature gelée ET lié à
    un devis (rare : le gel se fait à la création du chantier)."""
    from .selectors import quantites_nomenclature_chantier
    return quantites_nomenclature_chantier(chantier, plafond=True)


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


def _deja_sorties_en_lot(chantiers, quantites):
    """ACHT1424 — ``{pk: {produit_id: int}}`` : la MÊME règle que
    ``selectors.quantites_deja_sorties_chantier`` (écran Matériel), lue en lot
    pour les chantiers dont on calcule le besoin. Chantier sans devis :
    consommation terrain F11 validée + ventes soldées (marqueurs nets), une
    requête chacune quel que soit le nombre de chantiers (la sortie N14 de
    l'état « Installé » ne concerne pas ces chantiers : « posé » n'est pas
    calculé). Chantier né d'un devis : ``sorties_de_la_vente`` lue EN LOT
    (``sorties_des_ventes``, requêtes constantes par société, jamais par
    chantier), plancher le solde-vente. Arrondi HALF_UP à l'entier comme la
    nomenclature."""
    from decimal import ROUND_HALF_UP, Decimal
    from django.db.models import Sum
    from apps.ventes.selectors_sorties_vente import sorties_des_ventes
    from .models import ConsommationLigne, InstallationActivity
    from .services import _MARQUEUR_SOLDE_VENTE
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
    sans_devis = [c.pk for c in cibles if not c.devis_id]
    f11 = {}
    if sans_devis:
        for iid, pid, total in ConsommationLigne.objects.filter(
                consommation__intervention__installation_id__in=sans_devis,
                stock_applique=True,
        ).values_list('consommation__intervention__installation_id',
                      'produit_id').annotate(t=Sum('quantite_utilisee')):
            f11[(iid, pid)] = Decimal(str(total or 0))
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
                total = f11.get((c.pk, pid), Decimal('0')) + marque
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
    sorties = _deja_sorties_en_lot(
        [c for c in chantiers if Installation.canonical_statut(c.statut)
         in avant], quantites) if produit_ids else {}
    out = {}
    for chantier in chantiers:
        requis = quantites[chantier.pk]
        sorti = sorties.get(chantier.pk, {})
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
                    brut = max(besoin - sorti.get(pid, 0) - dispo, 0)
                    if brut > max(en_commande.get((chantier.pk, pid), 0), 0):
                        manques += 1
                    elif brut:
                        couvertes += 1
                if lignes:
                    resume = _resume(lignes - manques, lignes, manques,
                                     bool(couvertes))
        out[chantier.pk] = resume
    return out


def _livraisons_prevues(chantiers):
    """``{pk: date}`` : plus proche date de livraison prévue des BCF ENVOYÉS
    dont le chantier est l'origine du besoin (une requête groupée)."""
    from django.db.models import Min
    if not chantiers:
        return {}
    bcf = django_apps.get_model('achats', 'BonCommandeFournisseur')
    return dict(bcf.objects.filter(
        company_id__in={c.company_id for c in chantiers},
        statut=bcf.Statut.ENVOYE,
        chantier_origine_id__in=[c.pk for c in chantiers],
        date_livraison_prevue__isnull=False,
    ).values('chantier_origine_id').annotate(
        d=Min('date_livraison_prevue')).values_list('chantier_origine_id', 'd'))


def _pluriel(n, singulier, pluriel):
    return f'{n} {singulier if n == 1 else pluriel}'


_LIRE = object()


#: Rejeu R5 — manque avant pose (lu en lot) → (niveau, fin du libellé).
_MANQUES_POSE = {'acompte': ('a_regler', 'acompte non reçu'),
                 'equipe': ('a_surveiller', 'équipe à choisir')}


def phrase_reception(chantier, jour):
    """ACHT1512 — LA phrase d'un chantier installé dont la réception n'est pas
    faite : « Installé depuis 9 jours, réception pas encore faite ». Une seule
    source pour la carte de « Par étape » et la ligne « À régler » de
    « Aujourd'hui » (``synthese_chantiers._a_regler``) ; la fiche dit le même
    geste (``prochaine_action`` : « Fixer la réception avec le client »)."""
    depuis = ''
    if chantier.date_pose_reelle and chantier.date_pose_reelle < jour:
        depuis = f" depuis {_pluriel((jour - chantier.date_pose_reelle).days, 'jour', 'jours')}"
    return f'Installé{depuis}, réception pas encore faite'


def etape_utile(chantier, materiel, manques_pose, faits):
    """ACHT1512 — ``(cle, niveau, libelle)`` : ce qu'il y a d'utile à dire d'un
    chantier que rien ne bloque (ni retard, ni manque, ni livraison attendue,
    ni pose à venir), au lieu de répéter le nom de sa colonne. ``cle`` est
    celle de la « prochaine action » de la fiche (``prochaine_action``), lue
    dans le même ordre sur les mêmes faits : acompte, matériel, date de pose,
    puis pose, réception, argent. ``faits`` (``_faits_de_la_page``, en lot) :
    ``jour``, ``pose_du_jour`` ``{n, total}``, ``prochaine_pose``,
    ``a_encaisser``, ``reserves_ouvertes``. Aucun chiffre sans source."""
    from .entete_chantier import _jour
    S = Installation.Statut
    statut = Installation.canonical_statut(chantier.statut)
    ordre = list(Installation.STATUT_ORDER)
    if statut not in ordre:
        return None, 'tout_va_bien', chantier.get_statut_display()
    if ordre.index(statut) < ordre.index(S.EN_COURS):
        if 'acompte' in manques_pose:
            return 'demander_acompte', 'a_surveiller', 'Acompte attendu'
        if (materiel or {}).get('etat') == 'complet':
            return ('fixer_date_pose', 'a_surveiller',
                    'Acompte reçu, matériel complet : date de pose à fixer')
        return 'fixer_date_pose', 'a_surveiller', 'Acompte reçu, date de pose à fixer'
    if statut == S.EN_COURS:
        rang = faits.get('pose_du_jour')
        if rang:
            return 'terminer_pose', 'tout_va_bien', f"Pose jour {rang['n']} sur {rang['total']}"
        prochaine = faits.get('prochaine_pose')
        if prochaine:
            return ('terminer_pose', 'tout_va_bien',
                    f'Pose en cours, prochaine journée le {_jour(prochaine)}')
        return 'terminer_pose', 'tout_va_bien', 'Pose en cours'
    if statut == S.INSTALLE:
        if not chantier.date_reception:
            return 'fixer_reception', 'a_surveiller', phrase_reception(chantier, faits['jour'])
        return ('fixer_reception', 'tout_va_bien',
                f'Installé, réception notée le {_jour(chantier.date_reception)}')
    if statut == S.RECEPTIONNE:
        # Une carte de « Réceptionné » qui a un reste à encaisser ne dit
        # jamais « tout va bien » (même source que l'en-tête de la colonne).
        if faits.get('a_encaisser'):
            return 'facturer_etape', 'a_surveiller', 'Solde à encaisser'
        reserves = faits.get('reserves_ouvertes') or 0
        if reserves:
            return (None, 'a_surveiller',
                    _pluriel(reserves, 'réserve ouverte', 'réserves ouvertes'))
        return 'cloturer', 'tout_va_bien', 'Réceptionné, chantier à clôturer'
    return None, 'tout_va_bien', chantier.get_statut_display()


def _faits_de_la_page(chantiers, par, jour):
    """ACHT1512 — ``{pk: faits}`` lus EN LOT pour ``etape_utile`` : « jour N
    sur M » de la pose du jour et prochaine journée (chantiers en cours, une
    requête), tranche due non facturée et réserves ouvertes (chantiers
    réceptionnés, trois requêtes). Aucune requête sans chantier concerné."""
    from django.db.models import Count
    from .models import Reserve
    from .selectors_lot import jour_sur_total, jours_de_pose_par_chantier
    from .selectors_recette import filtre_reserves_ouvertes
    S = Installation.Statut
    faits = {c.pk: {'jour': jour} for c in chantiers}
    canon = {c.pk: Installation.canonical_statut(c.statut) for c in chantiers}
    en_cours = [c for c in chantiers if canon[c.pk] == S.EN_COURS and not c.annule]
    for societe in {c.company_id for c in en_cours}:
        jours_pose = jours_de_pose_par_chantier(
            societe, [c.pk for c in en_cours if c.company_id == societe])
        for c in en_cours:
            if c.company_id != societe:
                continue
            poses = sorted(par.get(c.pk, ()), key=lambda p: (p.date_prevue, p.pk))
            du_jour = next((p for p in poses if p.date_prevue == jour), None)
            faits[c.pk]['pose_du_jour'] = (jour_sur_total(du_jour, jours_pose)
                                           if du_jour is not None else None)
            faits[c.pk]['prochaine_pose'] = next(
                (p.date_prevue for p in poses if p.date_prevue > jour), None)
    recus = [c for c in chantiers if canon[c.pk] == S.RECEPTIONNE and not c.annule]
    if recus:
        from .services import chantiers_a_facturer
        ids = [c.pk for c in recus]
        dus = {d['installation_id'] for societe in {c.company_id for c in recus}
               for d in chantiers_a_facturer(societe)}
        ouvertes = {}
        for champ in ('installation_id', 'intervention__installation_id'):
            for pk, n in (Reserve.objects
                          .filter(filtre_reserves_ouvertes(), **{f'{champ}__in': ids})
                          .values_list(champ).annotate(n=Count('id'))):
                ouvertes[pk] = ouvertes.get(pk, 0) + n
        for c in recus:
            faits[c.pk]['a_encaisser'] = c.pk in dus
            faits[c.pk]['reserves_ouvertes'] = ouvertes.get(c.pk, 0)
    return faits


def etat_et_action(chantier, materiel, retard, livraison, date_pose=_LIRE, manques_pose=(),
                   faits=None):
    """``(etat_carte, action)`` d'une carte, construits UNIQUEMENT depuis des
    faits mesurés (retard serveur, manques du matériel, BCF en route, date de
    pose ``date_de_pose`` — règle unique, rejeu C1). Chantier annulé :
    ``(None, None)``. Aucun chiffre sans source. Rejeu R5 — ``manques_pose`` :
    points de « prêt à poser » lus en lot (acompte, équipe de pose) ; une
    pose datée qui en manque ne dit jamais « tout va bien ». ACHT1512 —
    ``faits`` (``_faits_de_la_page``) : sans blocage ni pose à venir, la carte
    dit l'étape utile (``etape_utile``) au lieu du nom de sa colonne ; sans
    ``faits`` (appel isolé), l'ancien repli sur le libellé du statut tient."""
    from .entete_chantier import _jour
    if chantier.annule:
        return None, None
    manques = (materiel or {}).get('manques') or 0
    action = ({'libelle': 'Matériel à commander', 'geste': 'commander_manques'}
              if manques else None)
    if retard and retard.get('en_retard'):
        jours = _pluriel(retard['jours'], 'jour', 'jours')
        return {'niveau': 'a_regler', 'libelle': f'En retard de {jours}'}, action
    if date_pose is _LIRE:
        from .date_de_pose import date_de_pose
        date_pose = date_de_pose(chantier)
    pose = date_pose
    statut = Installation.canonical_statut(chantier.statut)
    avant_pose = statut in _statuts_avant_installe() and statut != Installation.Statut.EN_COURS
    if manques:
        if faits is not None and not pose and avant_pose and 'acompte' not in manques_pose:
            # ACHT1512 — la phrase de la maquette : l'acompte est là, il reste à commander.
            return {'niveau': 'a_regler', 'libelle': 'Acompte reçu, matériel à commander'}, action
        libelle = (_pluriel(manques, 'article manque', 'articles manquent')
                   + (f' pour la pose du {_jour(pose)}' if pose else ''))
        return {'niveau': 'a_regler', 'libelle': libelle}, action
    if (materiel or {}).get('etat') == 'en_route':
        libelle = 'Matériel en route' + (f', livraison {_jour(livraison)}' if livraison else '')
        return {'niveau': 'a_surveiller', 'libelle': libelle}, action
    if pose and (avant_pose or (faits is None and statut in _statuts_avant_installe())):
        manque = next((m for m in _MANQUES_POSE if m in manques_pose), None)
        if manque:
            niveau, quoi = _MANQUES_POSE[manque]
            return {'niveau': niveau, 'libelle': f'Pose prévue le {_jour(pose)}, {quoi}'}, action
        return {'niveau': 'tout_va_bien', 'libelle': f'Pose prévue le {_jour(pose)}'}, action
    if faits is not None:
        _cle, niveau, libelle = etape_utile(chantier, materiel, manques_pose, faits)
        return {'niveau': niveau, 'libelle': libelle}, action
    return {'niveau': 'tout_va_bien', 'libelle': chantier.get_statut_display()}, action


def cartes_de_la_page(chantiers):
    """``{pk: {equipe_nom, equipe_initiale, materiel_resume}}`` pour une page
    de chantiers (instances), en nombre constant de requêtes."""
    from apps.ventes.selectors import acomptes_payes_par_devis
    from core.dates import aujourd_hui_local
    from .date_de_pose import date_retenue, equipe_de_pose, poses_par_chantier, poses_retenues
    from .retard_chantier import retard_du_chantier
    from .selectors_lot import statuts_avant_pose
    chantiers = list(chantiers)
    materiel = resumes_materiel(chantiers)
    aujourd_hui = aujourd_hui_local()
    # Rejeu R2/R5 — la pose retenue (une requête) donne la date ET l'équipe,
    # comme « Date et équipe » de la fiche ; l'acompte est lu en lot.
    par = poses_par_chantier(chantiers)  # N3 : le retard lit les mêmes poses
    poses = poses_retenues(chantiers, aujourd_hui, par)
    devis = [c.devis for c in chantiers if c.devis_id and c.devis.company_id == c.company_id]
    acomptes = acomptes_payes_par_devis(devis) if devis else {}
    avant_pose = set(statuts_avant_pose())
    livraisons = _livraisons_prevues(chantiers)  # une requête groupée
    faits = _faits_de_la_page(chantiers, par, aujourd_hui)  # ACHT1512, en lot
    cartes = {}
    for chantier in chantiers:
        equipe = equipe_de_pose(poses.get(chantier.pk))
        nom, initiale = ((equipe, initiale_equipe(equipe)) if equipe
                         else _equipe_du_chantier(chantier))
        cartes[chantier.pk] = {'equipe_nom': nom, 'equipe_initiale': initiale,
                               'materiel_resume': materiel[chantier.pk]}
        manques = [] if chantier.statut not in avant_pose else [
            m for m, absent in (('acompte', not acomptes.get(chantier.devis_id, False)),
                                ('equipe', equipe is None)) if absent]
        # srv-complements — livraison, état et petit bouton de la carte.
        livraison = livraisons.get(chantier.pk)
        carte = cartes[chantier.pk]
        carte['livraison_prevue'] = livraison.isoformat() if livraison else None
        # Rejeu C1 — LA date de pose (règle unique ``date_de_pose``) pour la carte.
        pose = date_retenue(chantier, poses.get(chantier.pk))
        carte['date_pose'] = pose.isoformat() if pose else None
        carte['etat_carte'], carte['action'] = etat_et_action(
            chantier, carte['materiel_resume'],
            retard_du_chantier(chantier, aujourd_hui, par[chantier.pk]), livraison, pose, manques,
            faits[chantier.pk])
    return cartes
