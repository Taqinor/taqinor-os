"""ACHT1320 — « Matériel » de tous les chantiers (contrat
``contract_samples/chantiers_materiel.json``).

Lecture seule. Réutilise ``selectors.approvisionnement_chantier`` (jamais
recopié) sur une fenêtre BORNÉE : chantiers non annulés ni clôturés, en
« à venir » (signé → planifié) plafonnés à ``PLAFOND_A_VENIR``, en pose
plafonnés à ``PLAFOND_EN_POSE``. AUCUN prix, ni d'achat ni de vente :
seules les clés nommées ci-dessous sortent des lignes d'approvisionnement.
« Matériel commandé » = bons de commande ENVOYÉS (``en_commande_envoye``).

Date de pose d'un chantier = ``date_de_pose`` (règle unique, rejeu C1) ;
bandeau « poses des 7 prochains jours » = ``dans_les_7_jours`` (aujourd'hui
et J+7 compris, rejeu C9), la même fenêtre que « Aujourd'hui ».

Le technicien et le commercial (ni ``stock_modifier`` ni ``achats_commander``)
ne lisent que ``{date, a_charger}`` (ACHT1320, D-CHL5-10), chacun dans SA portée.

MAT-1 — le compte d'un chantier (prêts, en route, manques) vient de
``carte_chantier.comptes_materiel``, la même source que la carte et la fiche."""
from collections import OrderedDict
from datetime import date, timedelta

from django.db.models import F, Q
from django.utils import timezone

from core.scoping import visible_user_ids

from .models import (
    DemandeAchat, Installation, Intervention, Livraison, PreparationMaterielLigne,
)
from .permissions import lit_seulement_l_etat
from .prochaine_action import EQUIPE_A_CHOISIR, _jour, preparations_chantiers
from .carte_chantier import (
    compte_des_lignes, comptes_materiel, etat_de_ligne, initiale_equipe,
)
from .date_de_pose import dans_les_7_jours, date_retenue, equipe_de_pose, poses_par_chantier, poses_retenues
from .selectors import (
    approvisionnement_chantier, scoper_chantiers, scoper_chantiers_etat,
    scoper_interventions, serials_attendus_intervention,
)
from .selectors_lot import jour_sur_total, jours_de_pose_par_chantier, manques_avant_pose

PLAFOND_A_VENIR = 60
PLAFOND_EN_POSE = 20
S = Installation.Statut
STATUTS_A_VENIR = (S.SIGNE, S.MATERIEL_COMMANDE, S.PLANIFIE, S.A_PLANIFIER)
STATUTS_EN_POSE = (S.EN_COURS, S.POSE_EN_COURS)
BCF_ENVOYE = 'envoye'
TYPE_SERVICE = 'service'  # stock.Categorie.TypeEquipement.SERVICE
#: Point avant date manquant → fin de la ligne d'état d'un chantier complet.
_ATTENTES = {'acompte': "attend l'acompte",
             'dossier_82_21': 'attend le dossier réseau (loi 82-21)'}
#: Qui agit sur l'approvisionnement lit la vue entière ; les autres lecteurs du
#: module (technicien, commercial) ne lisent que ``{date, a_charger}``.
CODES_VUE_APPRO = ('stock_modifier', 'achats_commander')


def voit_l_approvisionnement(user):
    from .synthese_chantiers import a_le_droit
    return any(a_le_droit(user, code) for code in CODES_VUE_APPRO)


def _client(inst):
    c = inst.client
    if c is None:
        return None
    return ' '.join(p for p in (c.prenom, c.nom) if p) or None


def _ville(inst):
    # ``crm.Client`` n'a PAS de ville (``AttributeError`` → 500 dès qu'un
    # chantier sans ``site_ville`` avait un client) : la ville du chantier est
    # celle du site, comme l'en-tête de la fiche (``entete_chantier``).
    return (inst.site_ville or '').strip() or None


def _unites():
    """Unité de stock par produit, lue une fois par produit (``stock.selectors``)."""
    from apps.stock.selectors import get_produit_scoped
    cache = {}

    def unite(company, produit_id):
        if produit_id not in cache:
            p = get_produit_scoped(company, produit_id)
            cache[produit_id] = (p.unite_stock if p and p.unite_stock else 'u')
        return cache[produit_id]
    return unite


def _livraison(bons):
    dates = [b['date_livraison_prevue'] for b in bons
             if b['statut'] == BCF_ENVOYE and b['date_livraison_prevue']]
    return min(dates) if dates else None


def _notes_de_livraison(company, ids):
    """``{installation_id: note}`` : la note de la prochaine livraison dépôt →
    site (``Livraison.note``) ni livrée ni annulée ; une requête."""
    notes = {}
    for iid, note in (Livraison.objects.filter(
            company=company, installation_id__in=ids, note__gt='',
            statut__in=(Livraison.Statut.PLANIFIEE, Livraison.Statut.EN_TRANSIT))
            .order_by(F('date_prevue').asc(nulls_last=True), 'pk')
            .values_list('installation_id', 'note')):
        if note.strip():
            notes.setdefault(iid, note.strip())
    return notes


def _demandes_en_attente(company, ids):
    """``{installation_id: {libelle}}`` : l'objet de la dernière demande d'achat
    SOUMISE du chantier (ni décidée ni archivée) ; une requête, aucun prix."""
    demandes = {}
    for iid, objet in (DemandeAchat.objects.filter(
            company=company, chantier_id__in=ids, archivee=False,
            statut=DemandeAchat.Statut.SOUMISE)
            .order_by('-date_creation', '-pk').values_list('chantier_id', 'objet')):
        if (objet or '').strip():
            demandes.setdefault(iid, {'libelle': objet.strip()})
    return demandes


def _evaluer(inst, appro, equipe, unite, date_pose, preparation=None, compte=None, note=None):
    """Une ligne de ``chantiers[]`` + ses manques ; nomenclature vide ⇒ état dit.
    Matériel complet : « prêt à poser » n'est dit que si les autres points
    avant date (acompte, dossier 82-21) sont en règle, lus par
    ``selectors_lot.manques_avant_pose`` comme « À placer » du planning.
    MAT-1 — ``compte`` = celui de ``comptes_materiel`` ; les lignes
    d'approvisionnement ne servent qu'à NOMMER ce qui manque ou est attendu
    (même règle, ``etat_de_ligne``)."""
    lignes = appro['lignes']
    etats = [etat_de_ligne(li['requis'], li['deja_sorti'], li['disponible'],
                           li.get('en_commande_envoye', 0)) for li in lignes]
    compte = compte or compte_des_lignes(etats)
    base = {
        'installation_id': inst.pk, 'reference': inst.reference,
        'client': _client(inst), 'ville': _ville(inst),
        'date_pose': date_pose.isoformat() if date_pose else None,
        'equipe': equipe, 'note': note, 'livraison_prevue': None,
    }
    if not compte:
        return dict(base, articles_ok=None, articles_total=None, manque=[],
                    etat='sans_nomenclature', geste=None,
                    ligne_etat='Nomenclature vide : à renseigner'), []
    manques = [li for li, e in zip(lignes, etats) if e == 'manque']
    attente = [li for li, e in zip(lignes, etats) if e == 'en_route']
    nommes = [{'designation': li['designation'], 'quantite': li['manque'],
              'unite': unite(inst.company, li['produit_id'])} for li in manques]
    if compte['etat'] == 'a_commander':
        etat, ligne, geste, livraison = 'a_commander', 'À commander', 'commander_manques', None
    elif compte['etat'] == 'en_route':
        livraison = _livraison(appro['bons_commande'])
        noms = ' et '.join(li['designation'] for li in attente[:2])
        quand = (f"attendus le {_jour(date.fromisoformat(livraison))}"
                 if livraison else 'attendus, date de livraison non communiquée')
        etat, ligne, geste = 'en_route', f'{noms} {quand}', 'donner_nouvelles'
    else:
        etat, livraison = 'complet', None
        attend = [c for c in manques_avant_pose(preparation) if c in _ATTENTES] if preparation else []
        if attend:
            # Lot 2, cohérence 1 : même lecture que « À placer » du planning.
            ligne, geste = f'Complet, {_ATTENTES[attend[0]]}', None
        elif not date_pose:
            ligne, geste = "Complet, prêt à poser dès qu'une date est fixée", 'fixer_date_pose'
        elif not equipe:  # Rejeu R2 : une date sans équipe n'est pas « prêt »
            ligne, geste = f'Complet, {EQUIPE_A_CHOISIR}', 'fixer_date_pose'
        else:
            # ACHT1425 : « prêt à poser » n'est dit que si la fiche le dit.
            ligne = ((f'Complet, rangé pour {equipe}' if equipe else 'Complet, prêt à poser')
                     if appro['resume']['pret_a_poser']
                     else 'Matériel complet, pose pas encore prête')
            geste = 'imprimer_chargement'
    return dict(base, articles_ok=compte['prets'], articles_total=compte['total'], manque=nommes,
                etat=etat, ligne_etat=ligne, livraison_prevue=livraison,
                geste=geste), manques


def _portee_a_charger(company, user, jour, base):
    """ACHT1513 — la portée de « À charger » est celle des INTERVENTIONS du
    compte (``scoper_interventions``), pas seulement celle des chantiers dont il
    est responsable : ``(chantiers, ajoutes, miennes)``. ``ajoutes`` = les
    chantiers hors ``base`` qui entrent parce qu'ils portent ce jour-là une
    intervention visible (``miennes``, ses clés). Ils sont lus depuis la table :
    ``base`` vient du ``get_queryset``, déjà borné aux chantiers du compte.
    Nombre de requêtes constant."""
    # Portée « tout » : rien à ajouter. MAT-6 — le commercial lit SES ventes
    # (``scoper_chantiers_etat``), jamais élargies par une intervention.
    if visible_user_ids(user) is None or lit_seulement_l_etat(user):
        return base, set(), set()
    visibles = dict(scoper_interventions(
        Intervention.objects.filter(
            company=company, annulee=False, date_prevue=jour,
            installation__company=company, installation__annule=False),
        user).values_list('pk', 'installation_id'))
    ids = set(visibles.values())
    ajoutes = ids - set(base.filter(pk__in=ids).values_list('pk', flat=True)) if ids else set()
    if not ajoutes:
        return base, set(), set()
    chantiers = (Installation.objects.filter(company=company, annule=False)
                 .filter(Q(pk__in=base.values('pk')) | Q(pk__in=ajoutes))
                 .select_related('client', 'company', 'devis', 'technicien_responsable'))
    return chantiers, ajoutes, set(visibles)


def _a_charger(company, user, jour, base):
    """ACHT1513 — « À charger demain matin » : UNE lecture de « qui sort »
    avec le Planning (``planning_semaine.sorties_du_jour``). Chaque sortie du
    jour est servie, même sans liste de chargement préparée (``lignes`` vide :
    l'écran dit « liste à préparer », jamais « Aucun chargement prévu » quand
    une équipe sort). ``base`` = chantiers de la portée de l'appelant, élargis
    pour ce seul bloc par ``_portee_a_charger``."""
    from collections import defaultdict
    from .date_de_pose import equipe_de_pose
    from .planning_semaine import sorties_du_jour
    chantiers, ajoutes, miennes = _portee_a_charger(company, user, jour, base)
    # Sur un chantier ajouté, seules MES sorties : ni celle d'un autre
    # technicien ou d'une autre équipe, ni une pose datée sans intervention.
    sorties = [s for s in sorties_du_jour(company, chantiers, jour)
               if s['installation'].pk not in ajoutes
               or any(iv.pk in miennes for iv in s['interventions'])]
    par_intervention = defaultdict(list)
    ids = [iv.pk for s in sorties for iv in s['interventions']]
    if ids:
        for lp in (PreparationMaterielLigne.objects
                   .filter(preparation__intervention__company=company,
                           preparation__intervention_id__in=ids)
                   # Lot 2, cohérence 8 : une prestation (« installation et mise en
                   # service ») ne se charge pas dans un camion ; même règle de nature
                   # que ``services._nature_ligne_bom`` (type de catégorie « service »).
                   # Une ligne libre (sans produit) reste servie.
                   .exclude(produit__categorie__type_equipement=TYPE_SERVICE)
                   .select_related('preparation', 'produit')
                   .order_by('preparation__intervention_id', 'ordre', 'id')):
            par_intervention[lp.preparation.intervention_id].append(lp)
    equipes = []
    for s in sorties:
        inst, eq = s['installation'], s['equipe']
        premiere = s['interventions'][0] if s['interventions'] else None
        # L'équipe de la sortie, à défaut son technicien (règle ``equipe_de_pose``).
        nom = eq.nom if eq else equipe_de_pose(premiere)
        lignes = OrderedDict()
        for iv in s['interventions']:
            for lp in par_intervention.get(iv.pk, ()):
                agg = lignes.setdefault(lp.designation, [0, 'u'])
                agg[0] += lp.quantite_requise
                agg[1] = (lp.produit.unite_stock if lp.produit_id and lp.produit.unite_stock else 'u')
        equipes.append({
            'equipe_id': eq.pk if eq else None, 'equipe': nom,
            'initiale': initiale_equipe(nom),
            'chantier': ' — '.join(p for p in (_client(inst), _ville(inst)) if p) or inst.reference,
            'installation_id': inst.pk,
            'intervention_id': premiere.pk if premiere else None,
            'type_libelle': s['type_libelle'],
            'jour_rang': s['jour_rang'], 'jour_total': s['jour_total'],
            'lignes': [{'designation': d, 'quantite': q, 'unite': u}
                       for d, (q, u) in lignes.items()]})
    return {'jour': jour.isoformat(), 'equipes': equipes}


def _en_pose(inst, interv, equipe, pose_du_jour, jours_pose, date_pose, demande=None):
    """Lot 2, cohérence 7 — « jour N sur M » = ``selectors_lot.jour_sur_total``
    (LA règle) sur la pose du jour ; ``None`` sans pose datée aujourd'hui.
    NEUF-5 — ``date_pose`` = LA date de pose (``date_de_pose``) : sans pose ce
    jour-là, l'écran dit la prochaine au lieu de « à dater »."""
    series = pct = None
    if interv is not None:
        s = serials_attendus_intervention(interv)
        if s['nb_attendus']:
            series = {'releves': s['nb_releves'], 'attendues': s['nb_attendus']}
            pct = int(round(100 * s['nb_releves'] / s['nb_attendus']))
    rang = jour_sur_total(pose_du_jour, jours_pose) if pose_du_jour is not None else None
    jour, total = (rang['n'], rang['total']) if rang else (None, None)
    return {'installation_id': inst.pk, 'reference': inst.reference,
            'client': _client(inst), 'ville': _ville(inst), 'equipe': equipe,
            'jour': jour, 'jours_total': total, 'series': series,
            'date_pose': date_pose.isoformat() if date_pose else None,
            'pourcentage': pct, 'demande': demande}


def _borne(qs, plafond):
    """CRITIQUE I6 — ``(lignes plafonnées, total)`` : le plafond s'applique en
    base AVANT tout calcul par chantier ; le total n'est compté (une requête)
    que si le plafond coupe vraiment."""
    lignes = list(qs.order_by('date_pose_prevue', 'pk')[:plafond + 1])
    if len(lignes) <= plafond:
        return lignes, len(lignes)
    return lignes[:plafond], qs.count()


def materiel_tous_chantiers(chantiers_qs, user, today=None):
    """``chantiers_qs`` = chantiers visibles de l'appelant (société + portée)."""
    today = today or timezone.localdate()
    company = user.company
    # MAT-6 (D-CHL5-10) — le commercial lit les chantiers de SES ventes, la
    # portée même de sa liste ; il n'est responsable technique d'aucun.
    scoper = scoper_chantiers_etat if lit_seulement_l_etat(user) else scoper_chantiers
    base = (scoper(chantiers_qs.filter(company=company, annule=False), user)
            .select_related('client', 'company', 'devis', 'technicien_responsable'))
    demain = today + timedelta(days=1)
    # D-CHL5-10 — le lecteur de l'état (commercial) : « à charger » SEULEMENT,
    # quel que soit un droit d'achat porté par ailleurs.
    if lit_seulement_l_etat(user) or not voit_l_approvisionnement(user):
        return {'date': today.isoformat(),
                'a_charger': _a_charger(company, user, demain, base)}
    a_venir, total_a_venir = _borne(base.filter(statut__in=STATUTS_A_VENIR), PLAFOND_A_VENIR)
    en_pose, total_en_pose = _borne(base.filter(statut__in=STATUTS_EN_POSE), PLAFOND_EN_POSE)
    tronque = None
    if total_a_venir > len(a_venir) or total_en_pose > len(en_pose):
        tronque = {'a_venir_servis': len(a_venir), 'a_venir_total': total_a_venir,
                   'en_pose_servis': len(en_pose), 'en_pose_total': total_en_pose}
    ids = [i.pk for i in a_venir + en_pose]
    equipes, interventions, poses_du_jour = {}, {}, {}
    for it in (Intervention.objects.filter(company=company, installation_id__in=ids)
               .select_related('equipe_ref').order_by('date_prevue', 'pk')):
        interventions.setdefault(it.installation_id, it)
        if (it.type_intervention == Intervention.Type.POSE and it.date_prevue == today
                and not it.annulee):
            poses_du_jour.setdefault(it.installation_id, it)
        if it.equipe_ref_id and it.installation_id not in equipes:
            equipes[it.installation_id] = it.equipe_ref.nom
    # Rejeu R2/R5 — l'équipe d'un chantier à venir est CELLE DE SA POSE
    # (``equipe_de_pose``, la règle de « Date et équipe ») ; en pose, repli
    # sur la première équipe nommée.
    # NEUF-5 — les poses des chantiers à venir ET en pose, en une requête.
    retenues = poses_retenues(a_venir + en_pose, today, poses_par_chantier(a_venir + en_pose))
    equipes_pose = {pk: equipe_de_pose(p) for pk, p in retenues.items()}
    unite = _unites()
    dates = {i.pk: date_retenue(i, retenues[i.pk]) for i in a_venir + en_pose}

    # À venir : jamais NULL en tête (les dates fixées d'abord, dans l'ordre).
    a_venir.sort(key=lambda i: (dates[i.pk] is None, dates[i.pk] or today, i.pk))
    lignes_ch, manques_par, regroupe = [], [], OrderedDict()
    par_jour = OrderedDict()
    preparations = preparations_chantiers(a_venir, user)  # LA définition, en lot
    comptes = comptes_materiel(a_venir)  # MAT-1 : LE compte, en lot
    notes = _notes_de_livraison(company, [i.pk for i in a_venir])
    demandes = _demandes_en_attente(company, [i.pk for i in en_pose])
    for inst in a_venir:
        appro = approvisionnement_chantier(inst, preparations[inst.pk])
        ligne, manques = _evaluer(inst, appro, equipes_pose.get(inst.pk), unite, dates[inst.pk],
                                  preparations[inst.pk], comptes[inst.pk], notes.get(inst.pk))
        lignes_ch.append(ligne)
        if manques:
            manques_par.append({'installation_id': inst.pk, 'client': ligne['client'],
                                'articles': len(manques)})
        for li in manques:
            r = regroupe.setdefault(li['produit_id'], {
                'produit_id': li['produit_id'], 'designation': li['designation'],
                'quantite': 0, 'unite': unite(company, li['produit_id']),
                'fournisseur_nom': li['fournisseur_nom'] or None,
                'stock_total': li['stock_total'], 'chantiers': []})
            r['quantite'] += li['manque']
            r['chantiers'].append({'installation_id': inst.pk, 'client': ligne['client']})
        d = dates[inst.pk]
        if dans_les_7_jours(d, today):
            par_jour[d] = par_jour.get(d, True) and ligne['etat'] == 'complet'
    attente = [{'installation_id': c['installation_id'], 'client': c['client'],
                'livraison_prevue': c['livraison_prevue']}
               for c in lignes_ch if c['etat'] == 'en_route']
    jours = [{'date': d.isoformat(), 'etat': 'pret' if p else 'manque'}
             for d, p in sorted(par_jour.items())]
    complets = [{'installation_id': c['installation_id'], 'client': c['client']}
                for c in lignes_ch if c['etat'] == 'complet']
    jours_pose = jours_de_pose_par_chantier(company, [i.pk for i in en_pose])  # une requête
    return {
        'date': today.isoformat(),
        'poses_7_jours': {'jours': len(jours),
                          'prets': sum(1 for j in jours if j['etat'] == 'pret'),
                          'avec_manque': sum(1 for j in jours if j['etat'] == 'manque'),
                          'par_jour': jours},
        'complets': {'nombre': len(complets), 'chantiers': complets},
        'en_attente_livraison': {'nombre': len(attente), 'chantiers': attente},
        'manques_a_commander': {'articles': sum(m['articles'] for m in manques_par),
                                'chantiers': len(manques_par), 'par_chantier': manques_par},
        'chantiers': lignes_ch,
        'deja_sur_chantier': [_en_pose(i, interventions.get(i.pk), equipes.get(i.pk),
                                       poses_du_jour.get(i.pk), jours_pose, dates[i.pk],
                                       demandes.get(i.pk))
                              for i in en_pose],
        'a_commander': list(regroupe.values()),
        'tronque': tronque,
        'a_charger': _a_charger(company, user, demain, base),
    }
