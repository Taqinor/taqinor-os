"""ACHT1320 — « Matériel » de tous les chantiers (contrat
``contract_samples/chantiers_materiel.json``).

Lecture seule. ``approvisionnement_lot`` lit en lot les valeurs de
``selectors.approvisionnement_chantier``, sur une fenêtre BORNÉE : chantiers non annulés ni clôturés, en
« à venir » (signé → planifié) plafonnés à ``PLAFOND_A_VENIR``, en pose
plafonnés à ``PLAFOND_EN_POSE``. AUCUN prix, ni d'achat ni de vente :
seules les clés nommées ci-dessous sortent des lignes d'approvisionnement.
« Matériel commandé » = bons de commande ENVOYÉS (``en_commande_envoye``).

``date_pose`` d'un chantier = ``carte_chantier.date_de_pose_dite`` (celle de la
carte : le premier jour d'une pose commencée, sinon la date retenue par
``date_de_pose``) ; ``prochaine_journee`` = la journée de pose qui vient. Bandeau
« poses des 7 prochains jours » = chaque jour de pose dans ``dans_les_7_jours``
(aujourd'hui et J+7 compris, rejeu C9), la même fenêtre que « Aujourd'hui », plus
chaque jour d'une autre intervention active (``planning_semaine.qui_sort``, la
grille du Planning) : voir ``_bandeau``.

Le dossier réseau 82-21 AVERTIT, il ne BLOQUE PAS (``avertissement``) ; seul
l'acompte non reçu retire le geste d'un chantier complet.

Le technicien et le commercial (ni ``stock_modifier`` ni ``achats_commander``)
ne lisent que ``{date, a_charger}`` (ACHT1320, D-CHL5-10), chacun dans SA portée.

« Chantier en manque » (carte, filtre et badge « Matériel manquant », « À
commander maintenant ») = UNE décision, ``chantiers_en_manque``, pose en cours
comprise.

MAT-1 — le compte d'un chantier (prêts, en route, manques) vient de
``carte_chantier.comptes_materiel``, la même source que la carte et la fiche.

« À charger » d'une sortie SANS liste préparée = ce qui reste à sortir de la
nomenclature du chantier (``source`` = ``nomenclature``) ; une liste préparée est
bornée au même reste (``listes_preparees``, lue aussi par Ma journée). Quand il ne
reste rien parce que tout est déjà parti du dépôt, ``source`` = ``deja_sorti`` le
dit ; tout coché « chargé » : ``charge`` ; aucun matériel connu : ``a_renseigner``. Une
ligne à charger dont le stock disponible ne couvre pas le reste à sortir est
servie ``etat`` = ``manquant`` (``carte_chantier.etat_de_ligne``)."""
from collections import OrderedDict
from datetime import date, timedelta

from django.db.models import Count, Exists, F, OuterRef, Q
from django.db.models.functions import Upper

from core.dates import aujourd_hui_local

from .models import (
    ComponentSerial, DemandeAchat, Installation, Intervention, Livraison,
    PreparationMaterielLigne,
)
from .permissions import lit_seulement_l_etat
from .approvisionnement_lot import approvisionnements, series_en_lot
from .prochaine_action import EQUIPE_A_CHOISIR, _jour, preparations_chantiers
from .carte_chantier import (
    _ajouter_jours_de_pose, _anterieures, _deja_sorties_en_lot,
    _lectures_groupees, _statuts_avant_installe, compte_des_lignes, comptes_materiel,
    date_de_pose_dite, etat_de_ligne, initiale_equipe,
)
from .date_de_pose import (
    dans_les_7_jours, date_retenue, equipe_de_pose, poses_par_chantier, poses_retenues,
)
from .entete_chantier import equipes_des_chantiers
from .nom_client import nom_personne
from .selectors import scoper_chantiers_etat
from .selectors_lot import (
    DOSSIER_RESEAU, jour_sur_total, jours_de_pose_par_chantier, manques_avant_pose, statuts_avant_pose,
)
from .selectors_portee import chantiers_du_compte
from .whatsapp_client import refus_de_contact

PLAFOND_A_VENIR = 60
PLAFOND_EN_POSE = 20
S = Installation.Statut
STATUTS_A_VENIR = (S.SIGNE, S.MATERIEL_COMMANDE, S.PLANIFIE, S.A_PLANIFIER)
STATUTS_EN_POSE = (S.EN_COURS, S.POSE_EN_COURS)
BCF_ENVOYE = 'envoye'
#: Point avant date BLOQUANT → fin de la ligne d'état d'un chantier complet. Le
#: dossier 82-21 n'y est pas : il avertit (``_avertissement_dossier``).
_ATTENTES = {'acompte': "attend l'acompte"}
#: Qui agit sur l'approvisionnement lit la vue entière ; les autres lecteurs du
#: module (technicien, commercial) ne lisent que ``{date, a_charger}``.
CODES_VUE_APPRO = ('stock_modifier', 'achats_commander')


def chantiers_en_manque(chantiers, materiel):
    """LA source du badge « Matériel » et de ``manques_a_commander`` : la liste
    des chantiers de ``chantiers``, non annulés, à venir ou en pose, dont
    ``materiel[pk]['etat']`` vaut ``a_commander``. Un article qui manque
    pendant la pose se commande comme les autres : la carte dit « 1 article
    manque », le filtre et l'écran le disent aussi. ``materiel`` = forme de
    ``carte_chantier.resumes_materiel`` (``{pk: {..., 'etat': ...}}``, ``comptes_materiel`` porte le même ``etat``).
    Fonction pure : aucune requête."""
    return [c for c in chantiers
            if not c.annule
            and Installation.canonical_statut(c.statut) in STATUTS_A_VENIR + STATUTS_EN_POSE
            and (materiel.get(c.pk) or {}).get('etat') == 'a_commander']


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


def _unites(produits):
    """Unité de stock par produit : ``produits`` déjà lus en lot (``_produits``),
    à défaut lue une fois par produit (``stock.selectors``)."""
    from apps.stock.selectors import get_produit_scoped
    cache = {pid: p.unite_stock or 'u' for pid, p in produits.items()}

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


def _nombre(quantite):
    """Quantité décimale → nombre JSON (entier quand elle l'est)."""
    return int(quantite) if quantite == int(quantite) else float(quantite)


def _demandes_en_attente(company, ids, auteur=None, depuis=None):
    """``{installation_id: [demande]}`` : les demandes d'achat SOUMISES du
    chantier (ni décidées ni archivées), la plus récente d'abord. Une demande =
    ``{id, libelle, lignes}`` ; une demande du terrain porte ce qui est demandé
    dans ses LIGNES (désignation libre ou produit), pas dans son objet. Une
    requête, aucun prix. Avec ``auteur`` : SES demandes depuis ``depuis``, tous
    statuts ; ``texte`` = ce qu'il a écrit en clair (ligne sans produit)."""
    demandes = {}
    voulues = ({'statut': DemandeAchat.Statut.SOUMISE} if auteur is None
               else {'created_by': auteur, 'date_creation__gte': depuis})
    for d in (DemandeAchat.objects.filter(
            company=company, chantier_id__in=ids, archivee=False, **voulues)
            .order_by('-date_creation', '-pk', 'lignes__pk')
            .values('pk', 'chantier_id', 'objet', 'lignes__designation',
                    'lignes__quantite', 'lignes__produit_id', 'lignes__produit__nom',
                    'lignes__produit__unite_stock', 'lignes__produit__quantite_stock',
                    'lignes__produit__fournisseur__nom')):
        demande = demandes.setdefault(d['chantier_id'], OrderedDict()).setdefault(
            d['pk'], {'id': d['pk'], 'libelle': (d['objet'] or '').strip(), 'texte': '', 'lignes': []})
        designation = ((d['lignes__designation'] or '').strip()
                       or d['lignes__produit__nom'])
        if designation and d['lignes__produit_id'] is None:
            demande['texte'] = ' ; '.join(filter(None, (demande['texte'], designation)))
        if designation and (d['lignes__quantite'] or 0) > 0:
            demande['lignes'].append({
                'produit_id': d['lignes__produit_id'], 'designation': designation,
                'quantite': _nombre(d['lignes__quantite']),
                'unite': d['lignes__produit__unite_stock'] or 'u',
                'fournisseur_nom': d['lignes__produit__fournisseur__nom'] or None,
                'stock_total': d['lignes__produit__quantite_stock']})
    return {iid: [d for d in lues.values() if d['libelle'] or d['lignes']]
            for iid, lues in demandes.items()}


def _demande_servie(demandes):
    """``deja_sur_chantier[].demande`` : la demande la plus récente, avec sa
    première ligne (toutes les lignes sont dans ``a_commander``)."""
    if not demandes:
        return None
    ligne = (demandes[0]['lignes'] or [{}])[0]
    return {'libelle': demandes[0]['libelle'] or ligne.get('designation'),
            'designation': ligne.get('designation'),
            'quantite': ligne.get('quantite'), 'unite': ligne.get('unite')}


def _designations(inst, lignes=(), produits=None):
    """Clé de recherche de l'écran : les désignations distinctes du MATÉRIEL du
    chantier (nomenclature gelée, puis ``lignes`` d'approvisionnement déjà
    lues). T6-3 — jamais une prestation : aucune liste ne la montre, chercher
    « installation » rendait tous les chantiers. ``produits`` = ``{id: produit}``
    (``_produits``) ; une ligne libre se reconnaît à son nom. Aucune requête."""
    from .field_services import _bom_lines
    connus = produits or {}
    materiel = [li for li in _bom_lines(inst) if not _est_prestation(
        connus.get(li['produit_id']), li['nature'],
        '' if li['produit_id'] else li['designation'])]
    return list(OrderedDict.fromkeys(
        li['designation'] for li in [*materiel, *lignes] if li['designation']))


def _est_prestation(produit, nature=None, designation=''):
    """Une prestation ne se charge pas et ne se commande pas : LA définition
    est celle du stock (``stock.selectors_prestation.est_prestation``)."""
    from apps.stock.selectors_prestation import est_prestation
    return est_prestation(produit, nature, designation)


def _produits(company, ids):
    """``{produit_id: produit}`` avec sa catégorie, en UNE requête."""
    from apps.stock.selectors import produits_qs
    if not ids:
        return {}
    return {p.pk: p for p in produits_qs(company)
            .filter(pk__in=ids).select_related('categorie')}


def _hors_stock(chantiers, restes):
    """``{pk: {produit_id}}`` : les produits dont le stock DISPONIBLE du chantier
    ne couvre pas le reste à sortir (``restes`` = ``{pk: {produit_id: reste}}``).
    Même règle et mêmes lectures en lot que ``comptes_materiel`` : le stock
    moins les réservations antérieures, jugé par ``etat_de_ligne``. Une
    commande en route n'est pas en stock : rien à mettre dans le camion."""
    concernes = [c for c in chantiers if restes.get(c.pk)]
    if not concernes:
        return {}
    stock, reservations, assemblage, *_commandes = _lectures_groupees(
        concernes, {pid for c in concernes for pid in restes[c.pk]})
    hors = {}
    for c in concernes:
        dispo = {pid: max(stock[pid] - _anterieures(c.pk, pid, reservations, assemblage), 0)
                 for pid in restes[c.pk] if pid in stock}
        hors[c.pk] = {pid for pid, libre in dispo.items()
                      if etat_de_ligne(restes[c.pk][pid], 0, libre, 0) != 'pret'}
    return hors


def _avertissement_dossier(preparation):
    """La phrase d'avertissement du dossier réseau 82-21, ou ``None``. Lue
    dans le point ``dossier_82_21`` de la préparation de la fiche
    (``carte_chantier.verdict_du_dossier``) : « Non concerné » dit par
    quelqu'un est acquis, donc sans avertissement. T10-2 — UNE tournure :
    « Dossier réseau (loi 82-21) » puis où il en est."""
    if not preparation:
        return None
    point = next((p for p in preparation['pret_a_poser']['points']
                  if p['cle'] == 'dossier_82_21'), None)
    # D-CHL5-99 — coché dès « Déposé » sur la fiche, l'avertissement reste.
    from .carte_chantier import DOSSIER_DEPOSE_NON_APPROUVE
    if point is None or (
            point['ok'] and point.get('valeur') != DOSSIER_DEPOSE_NON_APPROUVE):
        return None
    return f"{DOSSIER_RESEAU} {point.get('valeur') or 'non approuvé'}"


def _pret_hors_dossier(appro, preparation):
    """« Prêt à poser » de la fiche, le dossier réseau mis à part (il avertit,
    il ne bloque pas)."""
    if appro['resume']['pret_a_poser']:
        return True
    if not preparation:
        return False
    # D-CHL5-99 — « déposé, pas encore approuvé » est coché sur la fiche ; ici
    # il compte comme avant, pour que ce verdict ne change pas.
    from .carte_chantier import DOSSIER_DEPOSE_NON_APPROUVE
    refus = [p['cle'] for p in preparation['pret_a_poser']['points']
             if not p['ok'] or p.get('valeur') == DOSSIER_DEPOSE_NON_APPROUVE]
    return refus == ['dossier_82_21']


def _evaluer(inst, appro, equipe, unite, date_pose, preparation=None, compte=None,
             note=None, tout_sorti=False, produits=None):
    """Une ligne de ``chantiers[]`` + ses manques ; nomenclature vide ⇒ état dit.
    Matériel complet : « prêt à poser » n'est dit que si l'acompte est reçu, lu
    par ``selectors_lot.manques_avant_pose`` comme « À placer » du planning. Le
    dossier 82-21 non approuvé ne retire ni l'état ni le geste : il est servi à
    part dans ``avertissement``.
    MAT-1 — ``compte`` = celui de ``comptes_materiel`` ; les lignes
    d'approvisionnement ne servent qu'à NOMMER ce qui manque ou est attendu
    (même règle, ``etat_de_ligne``), jamais une prestation (écartée à la source,
    ``stock.services.compute_besoin_materiel``).
    ``tout_sorti`` = plus rien à sortir du stock, selon la lecture même de la
    liste à charger (``_lignes_nomenclature``) : la ligne d'état le dit, après
    ce qui BLOQUE la pose (acompte)."""
    lignes = appro['lignes']
    etats = [etat_de_ligne(li['requis'], li['deja_sorti'], li['disponible'],
                           li.get('en_commande_envoye', 0)) for li in lignes]
    compte = compte or compte_des_lignes(etats)
    base = {
        'installation_id': inst.pk, 'reference': inst.reference,
        'client': _client(inst), 'ville': _ville(inst),
        'date_pose': date_pose.isoformat() if date_pose else None,
        'equipe': equipe, 'note': note, 'livraison_prevue': None,
        'designations': _designations(inst, lignes, produits),
        'avertissement': _avertissement_dossier(preparation),
    }
    if not compte:
        return dict(base, articles_ok=None, articles_total=None, manque=[],
                    etat='sans_nomenclature', geste=None,
                    ligne_etat='Nomenclature vide : à renseigner'), []
    manques = _manques(lignes)
    attente = [li for li, e in zip(lignes, etats) if e == 'en_route']
    nommes = [{'designation': li['designation'], 'quantite': li['manque'],
              'unite': unite(inst.company, li['produit_id'])} for li in manques]
    if compte['etat'] == 'a_commander':
        prete = all(li['manque'] <= li.get('en_commande_brouillon', 0) for li in manques)
        etat, livraison = 'a_commander', None
        ligne, geste = (('Commande au brouillon, à envoyer', 'envoyer_commande') if prete
                        else ('À commander', 'commander_manques'))
    elif compte['etat'] == 'en_route':
        livraison = _livraison(appro['bons_commande'])
        noms = ' et '.join(li['designation'] for li in attente[:2]) or 'Articles'
        quand = (f"attendus le {_jour(date.fromisoformat(livraison))}"
                 if livraison else 'attendus, date de livraison non communiquée')
        etat, ligne = 'en_route', f'{noms} {quand}'
        # Client opposé au contact : l'attente est dite, pas le geste de lui écrire.
        geste = None if refus_de_contact(inst) else 'donner_nouvelles'
    else:
        etat, livraison = 'complet', None
        attend = [c for c in manques_avant_pose(preparation) if c in _ATTENTES] if preparation else []
        if attend:
            # Lot 2, cohérence 1 : même lecture que « À placer » du planning. Le
            # fait bloquant d'abord, même quand tout est déjà sorti du stock.
            ligne, geste = f'Complet, {_ATTENTES[attend[0]]}', None
        elif tout_sorti:
            # Une seule phrase : ce que dit ``a_charger.source`` = ``deja_sorti``.
            ligne = 'Complet, déjà sorti du stock'
            geste = None if date_pose and equipe else 'fixer_date_pose'
        elif not date_pose:
            ligne, geste = "Complet, prêt à poser dès qu'une date est fixée", 'fixer_date_pose'
        elif not equipe:  # Rejeu R2 : une date sans équipe n'est pas « prêt »
            ligne, geste = f'Complet, {EQUIPE_A_CHOISIR}', 'fixer_date_pose'
        else:
            # ACHT1425 : « prêt à poser » n'est dit que si la fiche le dit.
            ligne = ((f'Complet, rangé pour {equipe}' if equipe else 'Complet, prêt à poser')
                     if _pret_hors_dossier(appro, preparation)
                     else 'Matériel complet, pose pas encore prête')
            geste = 'imprimer_chargement'
    return dict(base, articles_ok=compte['prets'], articles_total=compte['total'], manque=nommes,
                etat=etat, ligne_etat=ligne, livraison_prevue=livraison,
                geste=geste), manques


def _ajouter_manques(inst, manques, unite, regroupe, manques_par):
    """Les articles manquants d'UN chantier : son compte (``manques_par``) et
    les lignes « à commander », un article partagé sur une seule ligne."""
    if not manques:
        return
    client = _client(inst)
    manques_par.append({'installation_id': inst.pk, 'client': client, 'articles': len(manques)})
    for li in manques:
        r = regroupe.setdefault(li['produit_id'], {
            'produit_id': li['produit_id'], 'designation': li['designation'],
            'quantite': 0, 'au_brouillon': 0, 'unite': unite(inst.company, li['produit_id']),
            'fournisseur_nom': li['fournisseur_nom'] or None,
            'stock_total': li['stock_total'], 'chantiers': [],
            'origine': 'nomenclature', 'demande_id': None})
        r['quantite'] += li['manque']
        r['au_brouillon'] += min(li['manque'], li.get('en_commande_brouillon', 0))
        r['chantiers'].append({'installation_id': inst.pk, 'client': client})


def _manques(lignes):
    return [li for li in lignes if etat_de_ligne(
        li['requis'], li['deja_sorti'], li['disponible'], li.get('en_commande_envoye', 0)) == 'manque']


def _portee_a_charger(company, user, jour, base):
    """ACHT1513 — la portée de « À charger » est celle des INTERVENTIONS du
    compte, pas seulement celle des chantiers dont il est responsable :
    ``(chantiers, ajoutes, miennes)``. « Ses » interventions = la règle du
    Planning (``planning_semaine._miennes`` : les siennes, celles de son équipe,
    membre ou chef, et de l'équipe ponctuelle). ``ajoutes`` = les chantiers hors
    ``base`` qui entrent parce qu'ils portent ce jour-là une de ces
    interventions (``miennes``, leurs clés). Ils sont lus depuis la table :
    ``base`` vient du ``get_queryset``, déjà borné aux chantiers du compte.
    Nombre de requêtes constant."""
    from .planning_semaine import _miennes
    # ``None`` = portée « tout » : rien à ajouter. MAT-6 — le commercial lit SES
    # ventes (``scoper_chantiers_etat``) : ``_miennes`` ne l'élargit jamais.
    portee = _miennes(company, user, jour, jour)
    miennes = portee[0] if portee else set()
    if not miennes:
        return base, set(), set()
    ids = set(Intervention.objects.filter(company=company, pk__in=miennes)
              .values_list('installation_id', flat=True))
    ajoutes = ids - set(base.filter(pk__in=ids).values_list('pk', flat=True))
    if not ajoutes:
        return base, set(), set()
    chantiers = (Installation.objects.filter(company=company, annule=False)
                 .filter(Q(pk__in=base.values('pk')) | Q(pk__in=ajoutes))
                 .select_related('client', 'company', 'devis', 'lead', 'technicien_responsable'))
    return chantiers, ajoutes, miennes


def _nomenclature(chantier):
    """Les lignes de la nomenclature ; jamais gelée, celle du devis (en mémoire
    seulement, jamais écrite)."""
    from .field_services import _bom_lines
    from .services import _freeze_bom
    if not chantier.bom and chantier.devis_id:
        chantier.bom = _freeze_bom(chantier.devis)
    return _bom_lines(chantier)


def _deja_partis(company, chantiers, voulus):
    """``{pk: {produit_id: quantité}}`` déjà partie du dépôt : le stock sorti
    (celui de l'écran Matériel, sortie à la pose comprise) et, s'il en dit
    moins, les appareils dont le numéro est déjà relevé sur le chantier : on ne
    recharge pas ce qui est posé. Requêtes en nombre constant."""
    sorties = _deja_sorties_en_lot(chantiers, voulus)
    releves = {(pk, pid): n for pk, pid, n in ComponentSerial.objects.filter(
        company=company, intervention__installation_id__in=[c.pk for c in chantiers],
        produit_id__isnull=False).exclude(numero_serie='').values_list(
        'intervention__installation_id', 'produit_id').annotate(
        n=Count(Upper('numero_serie'), distinct=True))}
    return {c.pk: {pid: max(sorties.get(c.pk, {}).get(pid, 0), releves.get((c.pk, pid), 0))
                   for pid in voulus.get(c.pk, ())} for c in chantiers}


def _lignes_nomenclature(company, chantiers):
    """``({pk: [(designation, reste, unite, produit_id)]}, tout_sorti,
    sans_liste)`` — ce qui reste à sortir de la nomenclature de chaque chantier
    (requis, au plafond, moins le déjà sorti) : la liste à charger d'une pose
    sans préparation. Lecture EN LOT (produits en
    une requête, sorties par ``carte_chantier._deja_sorties_en_lot``) ; seule
    exception, le repli sur le gel du devis d'une nomenclature vide
    (``quantites_nomenclature_chantier``). Chantier déjà installé : rien.
    Prestation (``_est_prestation``) et ligne libre (sans produit) exclues.
    ``tout_sorti`` = les chantiers dont la nomenclature porte du matériel et
    dont plus rien ne reste à sortir du stock : une liste vide qui s'explique,
    à ne pas confondre avec une nomenclature vide (``sans_liste``)."""
    avant = _statuts_avant_installe()
    boms = {}
    for c in chantiers:
        if Installation.canonical_statut(c.statut) not in avant:
            continue
        boms[c.pk] = _nomenclature(c)
    ids = {li['produit_id'] for lignes in boms.values() for li in lignes
           if li['produit_id']}
    if not boms:
        return {}, set(), set()
    produits = _produits(company, ids)
    requis = {pk: {li['produit_id']: 1 for li in lignes if li['produit_id']}
              for pk, lignes in boms.items()}
    sorties = _deja_partis(company, [c for c in chantiers if c.pk in boms], requis)
    out, avec_materiel = {}, set()
    for pk, lignes in boms.items():
        deja = dict(sorties.get(pk, {}))  # consommé ligne après ligne
        for li in lignes:
            pid, quantite = li['produit_id'], li['quantite']
            produit = produits.get(pid)
            if not pid or _est_prestation(produit, li['nature']):
                continue
            pris = min(quantite, max(deja.get(pid, 0), 0))
            deja[pid] = deja.get(pid, 0) - pris
            quantite -= pris
            avec_materiel.add(pk)
            if quantite <= 0:
                continue
            unite = getattr(produit, 'unite_stock', None) or 'u'
            out.setdefault(pk, []).append((li['designation'], quantite, unite, pid))
    return out, avec_materiel - set(out), set(boms) - avec_materiel


def listes_preparees(company, interventions):
    """LA lecture d'une liste de chargement préparée, pour le Matériel et Ma
    journée : ``{intervention_id: ([(designation, reste, unite, produit_id)],
    source)}`` des ``interventions`` d'un même jour qui ont une préparation.

    La préparation d'un jour recopie toute la nomenclature du chantier : la
    quantité servie est ce qui RESTE à sortir (prévu moins ``_deja_partis``),
    jamais plus que la ligne préparée, une fois par chantier. Une ligne cochée
    « chargé », une prestation, une ligne libre n'y sont pas. ``source`` =
    ``preparation``, ou la raison d'une liste vide : ``deja_sorti`` (tout est
    parti du dépôt), ``charge`` (tout le reste est coché), ``a_renseigner``
    (aucun matériel sur la liste)."""
    par_iv = {}
    for lp in (PreparationMaterielLigne.objects
               .filter(preparation__intervention__company=company,
                       preparation__intervention_id__in=[iv.pk for iv in interventions])
               .select_related('preparation', 'produit', 'produit__categorie')
               .order_by('preparation__intervention_id', 'ordre', 'id')):
        par_iv.setdefault(lp.preparation.intervention_id, []).append(lp)
    par_iv = {pk: [lp for lp in lignes if lp.produit_id and not _est_prestation(lp.produit)]
              for pk, lignes in par_iv.items()}
    if not par_iv:
        return {}
    chantiers = {iv.installation_id: iv.installation for iv in interventions if iv.pk in par_iv}
    prevus = _prevus(par_iv, interventions, chantiers)
    return _restes_prepares(par_iv, interventions, prevus,
                            _deja_partis(company, list(chantiers.values()), prevus))


def _prevus(par_iv, interventions, chantiers):
    """``{pk: {produit_id: quantité prévue}}`` : la nomenclature du chantier, à
    défaut ce que ses listes préparées demandent. Chantier déjà installé : sa
    nomenclature est posée, il n'en reste rien à charger (0)."""
    avant = _statuts_avant_installe()
    demandes = {pk: {} for pk in chantiers}
    for iv in interventions:
        for lp in par_iv.get(iv.pk, ()):
            du_chantier = demandes[iv.installation_id]
            du_chantier[lp.produit_id] = du_chantier.get(lp.produit_id, 0) + lp.quantite_requise
    for pk, c in chantiers.items():
        gelee = {}
        a_poser = Installation.canonical_statut(c.statut) in avant
        for li in _nomenclature(c):
            gelee[li['produit_id']] = gelee.get(li['produit_id'], 0) + (li['quantite'] if a_poser else 0)
        demandes[pk].update({pid: gelee[pid] for pid in demandes[pk] if pid in gelee})
    return demandes


def _restes_prepares(par_iv, interventions, prevus, partis):
    """Répartit ce qui reste à sortir entre les lignes préparées (fonction pure)."""
    restes = {pk: {pid: max(n - partis.get(pk, {}).get(pid, 0), 0) for pid, n in voulu.items()}
              for pk, voulu in prevus.items()}
    out = {}
    for iv in interventions:
        if iv.pk not in par_iv:
            continue
        reste, liste = restes[iv.installation_id], []
        if not par_iv[iv.pk]:
            vide = 'a_renseigner'
        else:
            vide = 'charge' if any(reste[lp.produit_id] for lp in par_iv[iv.pk]) else 'deja_sorti'
        for lp in par_iv[iv.pk]:
            quantite = min(lp.quantite_requise, reste[lp.produit_id])
            reste[lp.produit_id] -= quantite
            if quantite > 0 and not lp.charge:
                liste.append((lp.designation, quantite, lp.produit.unite_stock or 'u', lp.produit_id))
        out[iv.pk] = (liste, 'preparation' if liste else vide)
    return out


#: Plusieurs listes sur une même sortie : la première source présente la dit.
_SOURCES_PREPAREES = ('preparation', 'charge', 'deja_sorti', 'a_renseigner')


def _sorties_a_lire(company, user, jour, base, passees=()):
    """``(sorties, listes préparées, préparée ?, chantiers à lire)`` du jour.
    ``passees`` : des sorties passées à lire avec (``_sorties_passees``)."""
    from .planning_semaine import sorties_du_jour
    chantiers, ajoutes, miennes = _portee_a_charger(company, user, jour, base)
    # Sur un chantier ajouté, seules MES sorties : ni celle d'un autre
    # technicien ou d'une autre équipe, ni une pose datée sans intervention.
    sorties = [s for s in sorties_du_jour(company, chantiers, jour)
               if s['installation'].pk not in ajoutes
               or any(iv.pk in miennes for iv in s['interventions'])]
    par_intervention = listes_preparees(
        company, [iv for s in [*sorties, *passees] for iv in s['interventions']])
    return _a_lire(sorties, par_intervention)


def _a_lire(sorties, par_intervention):
    """Ce que ``_sorties_a_lire`` rend, les listes préparées déjà lues."""
    preparees = [any(iv.pk in par_intervention for iv in s['interventions'])
                 for s in sorties]
    # Sans préparation, seule une POSE charge la nomenclature : un contrôle ou
    # un dépannage n'emporte pas tout le matériel du chantier.
    a_lire = {}
    for s, preparee in zip(sorties, preparees):
        if not preparee and (not s['interventions'] or any(
                iv.type_intervention == Intervention.Type.POSE
                for iv in s['interventions'])):
            a_lire[s['installation'].pk] = s['installation']
    return sorties, par_intervention, preparees, a_lire


def _a_charger(company, user, jour, base):
    """ACHT1513 — « À charger demain matin » : UNE lecture de « qui sort »
    avec le Planning (``planning_semaine.sorties_du_jour``). Chaque sortie du
    jour est servie, même sans liste de chargement préparée : une pose sans
    préparation est chargée d'après la nomenclature du chantier (``source``),
    jamais « Aucun chargement prévu » quand une équipe sort. ``base`` =
    chantiers de la portée de l'appelant, élargis pour ce seul bloc par
    ``_portee_a_charger``."""
    lues = _sorties_a_lire(company, user, jour, base)
    return _servir_a_charger(jour, lues, _lignes_nomenclature(company, list(lues[3].values())))


def _sorties_passees(company, today, base):
    """Les poses PASSÉES d'un chantier pas encore commencé, sous la forme des
    sorties du jour : une sortie par chantier, le plus ancien d'abord, les
    ``PLAFOND_A_VENIR`` plus récents au plus. La date est celle de la carte : une
    pose replanifiée aujourd'hui ou plus tard n'est pas en retard. Nombre de
    requêtes constant. Un chantier commencé (ou au-delà), ou dont une pose est
    terminée ou validée, n'est jamais en retard."""
    poses_avant = Intervention.objects.filter(
        company=company, installation=OuterRef('pk'), type_intervention=Intervention.Type.POSE,
        annulee=False, date_prevue__lt=today)
    ordre = Intervention.STATUT_ORDER
    poses_finies = Intervention.objects.filter(
        company=company, installation=OuterRef('pk'), type_intervention=Intervention.Type.POSE,
        annulee=False, statut__in=ordre[ordre.index(Intervention.Statut.TERMINEE):])
    candidats = list(base.filter(Q(date_pose_prevue__lt=today) | Exists(poses_avant),
                                 statut__in=statuts_avant_pose())
                     .exclude(Exists(poses_finies)))
    poses = poses_retenues(candidats, today)
    dates = {c.pk: date_retenue(c, poses[c.pk]) for c in candidats}
    retards = sorted((c for c in candidats if dates[c.pk] and dates[c.pk] < today),
                     key=lambda c: (dates[c.pk], c.pk))[-PLAFOND_A_VENIR:]
    sorties = []
    for c in retards:
        pose = poses[c.pk]
        if pose:
            pose.installation = c
        sorties.append({
            'installation': c, 'interventions': [pose] if pose else [],
            'equipe': None, 'technicien': None, 'nom_equipe': equipe_de_pose(pose),
            'type_libelle': Intervention.Type.POSE.label, 'jour_rang': None, 'jour_total': None})
    return sorties


def _restes_des_sorties(lues, des_nomenclatures):
    """``(ce que chaque sortie emporte, {pk: {produit_id: reste à sortir}})``."""
    sorties, par_intervention, preparees, a_lire = lues
    lignes_lues = des_nomenclatures[0]
    nomenclature = {pk: liste for pk, liste in lignes_lues.items() if pk in a_lire}
    # Ce que chaque sortie emporte : (désignation, quantité, unité, produit).
    listes = []
    for s, preparee in zip(sorties, preparees):
        inst = s['installation']
        if preparee:
            listes.append([ligne for iv in s['interventions']
                           for ligne in par_intervention.get(iv.pk, ((), None))[0]])
        else:
            listes.append(nomenclature.get(inst.pk, []) if inst.pk in a_lire else [])
    # Reste à sortir par produit : celui de la nomenclature (compté UNE fois par
    # chantier), plus celui des listes préparées.
    avant = _statuts_avant_installe()
    restes = {}
    for pk, liste in nomenclature.items():
        voulu = restes.setdefault(pk, {})
        for _designation, quantite, _unite, pid in liste:
            voulu[pid] = voulu.get(pid, 0) + quantite
    for s, preparee, liste in zip(sorties, preparees, listes):
        inst = s['installation']
        if preparee and Installation.canonical_statut(inst.statut) in avant:
            voulu = restes.setdefault(inst.pk, {})
            for _designation, quantite, _unite, pid in liste:
                voulu[pid] = voulu.get(pid, 0) + quantite
    return listes, restes


def _servir_a_charger(jour, lues, des_nomenclatures, manquants=None, avec_produits=False):
    """Les lignes servies ; ``des_nomenclatures`` = ``_lignes_nomenclature`` d'au
    moins les chantiers à lire (chacun se lit indépendamment des autres).
    ``manquants`` = ``_hors_stock`` déjà lu pour plusieurs journées à la fois."""
    sorties, par_intervention, preparees, a_lire = lues
    _lues, tout_sorti, sans_liste = des_nomenclatures
    tout_sorti, sans_liste = tout_sorti & a_lire.keys(), sans_liste & a_lire.keys()
    listes, restes = _restes_des_sorties(lues, des_nomenclatures)
    if manquants is None:
        manquants = _hors_stock([s['installation'] for s in sorties], restes)
    equipes = []
    for s, preparee, liste in zip(sorties, preparees, listes):
        inst, eq = s['installation'], s['equipe']
        premiere = s['interventions'][0] if s['interventions'] else None
        # L'équipe de la sortie, à défaut son technicien : ce que le Planning
        # range sur sa ligne (``sorties_du_jour``).
        nom = eq.nom if eq else (
            nom_personne(s['technicien']) if s['technicien'] else s.get('nom_equipe'))
        lignes = OrderedDict()
        for designation, quantite, unite, pid in liste:
            agg = lignes.setdefault(designation, [0, unite, False, pid])
            agg[0] += quantite
            agg[1] = unite
            agg[2] = agg[2] or pid in manquants.get(inst.pk, ())
        # Liste vide : ``source`` en dit la raison.
        if preparee:
            sources = [par_intervention[iv.pk][1] for iv in s['interventions'] if iv.pk in par_intervention]
            source = next(cle for cle in _SOURCES_PREPAREES if cle in sources)
        elif inst.pk in tout_sorti:
            source = 'deja_sorti'
        else:
            source = 'a_renseigner' if inst.pk in sans_liste else 'nomenclature'
        equipes.append({
            'equipe_id': eq.pk if eq else None, 'equipe': nom,
            'initiale': initiale_equipe(nom),
            'chantier': ' — '.join(p for p in (_client(inst), _ville(inst)) if p) or inst.reference,
            'installation_id': inst.pk,
            'intervention_id': premiere.pk if premiere else None,
            'type_libelle': s['type_libelle'],
            'jour_rang': s['jour_rang'], 'jour_total': s['jour_total'],
            'source': source,
            'lignes': [{'designation': d, 'quantite': q, 'unite': u,
                        'etat': 'manquant' if manque else 'a_charger',
                        **({'produit_id': pid} if avec_produits else {})}
                       for d, (q, u, manque, pid) in lignes.items()],
            **({'installation': inst} if avec_produits else {})})
    return {'jour': jour.isoformat(), 'equipes': equipes}


def _en_pose(inst, series, equipe, pose_du_jour, jours_pose, date_pose, demande=None,
             prochaine=None, produits=None):
    """Lot 2, cohérence 7 — « jour N sur M » = ``selectors_lot.jour_sur_total``
    (LA règle) sur la pose du jour ; ``None`` sans pose datée aujourd'hui.
    NEUF-5 — ``date_pose`` = la date de la carte (``date_de_pose_dite``) ;
    ``prochaine`` = la journée de pose qui vient : sans pose ce jour-là, l'écran
    la dit au lieu de « à dater »."""
    series = series if series and series['attendues'] else None
    pct = int(round(100 * series['releves'] / series['attendues'])) if series else None
    rang = jour_sur_total(pose_du_jour, jours_pose) if pose_du_jour is not None else None
    jour, total = (rang['n'], rang['total']) if rang else (None, None)
    return {'installation_id': inst.pk, 'reference': inst.reference,
            'client': _client(inst), 'ville': _ville(inst), 'equipe': equipe,
            'jour': jour, 'jours_total': total, 'series': series,
            'date_pose': date_pose.isoformat() if date_pose else None,
            'prochaine_journee': prochaine.isoformat() if prochaine else None,
            'pourcentage': pct, 'demande': demande,
            'designations': _designations(inst, produits=produits)}


def _borne(qs, plafond):
    """CRITIQUE I6 — ``(lignes plafonnées, total)`` : le plafond s'applique en
    base AVANT tout calcul par chantier ; le total n'est compté (une requête)
    que si le plafond coupe vraiment."""
    lignes = list(qs.order_by('date_pose_prevue', 'pk')[:plafond + 1])
    if len(lignes) <= plafond:
        return lignes, len(lignes)
    return lignes[:plafond], qs.count()


def _sorties_des_7_jours(company, user, today, base):
    """``[(jour, chantier, est une pose)]`` d'aujourd'hui à J+7 : la lecture de
    la grille du Planning (``planning_semaine.qui_sort`` : interventions actives
    de tout type, plus les poses datées sans intervention), même portée."""
    from .planning_semaine import _miennes, qui_sort
    fin = today + timedelta(days=7)
    portee = _miennes(company, user, today, fin)
    interventions, datees = qui_sort(company, base, today, fin, portee[0] if portee else ())
    return [(iv.date_prevue, iv.installation, iv.type_intervention == Intervention.Type.POSE)
            for iv in interventions] + [
        (jour, inst, True) for jour, chantiers in datees.items() for inst in chantiers]


def _bandeau(jours, comptes, sorties):
    """``poses_7_jours.par_jour`` ; ``jours`` = ``{jour: {pk: porte une pose}}``,
    ``comptes`` = ``comptes_materiel``, ``sorties`` = ``_sorties_des_7_jours``.
    ``nb_interventions`` = tout ce qui sort ce jour-là (chaque intervention, et
    chaque pose datée qui n'en a pas), dont ``nb_poses``. Un jour est « manque » dès qu'un de ses
    chantiers a un article en manque ou en route, ou pose sans nomenclature ;
    ``manques`` = articles en manque du jour (le « N manquent » du Planning).
    Sans aucun compte à lire ni pose, le jour n'est pas servi : jamais « prêt »
    sans donnée."""
    servis = []
    for jour, chantiers in sorted(jours.items()):
        connus = [comptes[pk] for pk in chantiers if comptes.get(pk)]
        manque = (any(c['etat'] in ('a_commander', 'en_route') for c in connus)
                  or any(pose and not comptes.get(pk) for pk, pose in chantiers.items()))
        if manque or connus:
            du_jour = [(c.pk, pose) for d, c, pose in sorties if d == jour]
            avec_pose = {pk for pk, pose in du_jour if pose}
            # Un jour de pose que la lecture des sorties ne porte pas compte un.
            a_part = sum(1 for pk, pose in chantiers.items() if pose and pk not in avec_pose)
            servis.append({'date': jour.isoformat(), 'etat': 'manque' if manque else 'pret',
                           'manques': sum(c['manques'] for c in connus),
                           'nb_poses': sum(1 for _pk, pose in du_jour if pose) + a_part,
                           'nb_interventions': len(du_jour) + a_part})
    return servis


def _base_des_chantiers(chantiers_qs, user):
    """Les chantiers de la société que le compte lit sur « Matériel »."""
    # MAT-6 (D-CHL5-10) — le commercial lit les chantiers de SES ventes, la
    # portée même de sa liste ; il n'est responsable technique d'aucun.
    scoper = scoper_chantiers_etat if lit_seulement_l_etat(user) else chantiers_du_compte
    return (scoper(chantiers_qs.filter(company=user.company, annule=False), user)
            .select_related('client', 'company', 'devis', 'lead', 'technicien_responsable'))


def a_charger_de_deux_journees(chantiers_qs, user, today):
    """``(demain, aujourd'hui, passées)`` du bloc « à charger » (« Aujourd'hui »
    du Stock), les nomenclatures et le stock lus UNE fois pour les trois ;
    chaque sortie porte en plus son ``installation`` et chaque ligne son
    ``produit_id``."""
    company, base = user.company, _base_des_chantiers(chantiers_qs, user)
    jours = (today + timedelta(days=1), today, today)
    retards = _sorties_passees(company, today, base)
    lues = [_sorties_a_lire(company, user, jours[0], base),
            _sorties_a_lire(company, user, today, base, passees=retards)]
    lues.append(_a_lire(retards, lues[1][1]))
    nomenclatures = _lignes_nomenclature(
        company, list({pk: c for lue in lues for pk, c in lue[3].items()}.values()))
    restes, chantiers = {}, {}
    for lue in lues:
        chantiers.update({s['installation'].pk: s['installation'] for s in lue[0]})
        for pk, voulu in _restes_des_sorties(lue, nomenclatures)[1].items():
            du_chantier = restes.setdefault(pk, {})
            for pid, quantite in voulu.items():
                du_chantier[pid] = max(du_chantier.get(pid, 0), quantite)
    manquants = _hors_stock(list(chantiers.values()), restes)
    return tuple(_servir_a_charger(jour, lue, nomenclatures, manquants, avec_produits=True)
                 for jour, lue in zip(jours, lues))


def materiel_tous_chantiers(chantiers_qs, user, today=None):
    """``chantiers_qs`` = chantiers visibles de l'appelant (société + portée)."""
    from .field_services import _bom_lines
    today = today or aujourd_hui_local()
    company = user.company
    base = _base_des_chantiers(chantiers_qs, user)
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
    interventions, poses_du_jour = {}, {}
    for it in (Intervention.objects.filter(company=company, installation_id__in=ids)
               .order_by('date_prevue', 'pk')):
        interventions.setdefault(it.installation_id, it)
        if (it.type_intervention == Intervention.Type.POSE and it.date_prevue == today
                and not it.annulee):
            poses_du_jour.setdefault(it.installation_id, it)
    # NEUF-5 — les poses des chantiers à venir ET en pose, en une requête.
    poses = poses_par_chantier(a_venir + en_pose)
    retenues = poses_retenues(a_venir + en_pose, today, poses)
    # S4 / M1 — « qui pose » se lit à UNE source, celle de la carte et de la
    # fiche ; jamais l'équipe d'une intervention d'un autre type prise au hasard.
    equipes_pose = equipes_des_chantiers(a_venir + en_pose, retenues)
    dates = {i.pk: date_retenue(i, retenues[i.pk]) for i in a_venir + en_pose}
    # S3 — la date DITE est celle de la carte, par ses fonctions mêmes.
    faits = {pk: {'date': d} for pk, d in dates.items()}
    _ajouter_jours_de_pose(faits, a_venir + en_pose, poses, today)
    dites = {pk: date_de_pose_dite(f) for pk, f in faits.items()}
    prochaines = {pk: d if d and d >= today else None for pk, d in dates.items()}

    # À venir : jamais NULL en tête (les dates fixées d'abord, dans l'ordre).
    a_venir.sort(key=lambda i: (dates[i.pk] is None, dates[i.pk] or today, i.pk))
    lignes_ch, manques_par, regroupe = [], [], OrderedDict()
    sorties = _sorties_des_7_jours(company, user, today, base)
    autres = {c.pk: c for _jour_sorti, c, _pose in sorties if c.pk not in set(ids)}
    # MAT-1 : LE compte, en lot (chantiers servis et ceux qui sortent sous 7 jours).
    comptes = comptes_materiel(a_venir + en_pose + list(autres.values()))
    en_manque = {c.pk for c in chantiers_en_manque(a_venir + en_pose, comptes)}
    pose_en_manque = [c for c in en_pose if c.pk in en_manque]
    preparations = preparations_chantiers(a_venir + pose_en_manque, user)  # LA définition, en lot
    notes = _notes_de_livraison(company, [i.pk for i in a_venir])
    demandes = _demandes_en_attente(company, ids)
    jours_pose = jours_de_pose_par_chantier(company, ids)  # une requête
    appros, series = (approvisionnements(company, a_venir + pose_en_manque, preparations),
                      series_en_lot(company, en_pose, interventions))
    tout_sorti = _lignes_nomenclature(company, a_venir)[1]  # la règle de « À charger »
    # T6-3 — les produits des nomenclatures, en une requête : trier les prestations.
    produits = _produits(company, {li['produit_id'] for i in a_venir + en_pose
                                   for li in _bom_lines(i) if li['produit_id']})
    unite = _unites(produits)
    for inst in pose_en_manque:  # l'équipe est déjà sur place : dits en premier
        _ajouter_manques(inst, _manques(appros[inst.pk]['lignes']), unite, regroupe, manques_par)
    for inst in a_venir:
        ligne, manques = _evaluer(
            inst, appros[inst.pk], equipes_pose.get(inst.pk), unite, dites[inst.pk],
            preparations[inst.pk], comptes[inst.pk], notes.get(inst.pk),
            inst.pk in tout_sorti, produits)
        ligne['prochaine_journee'] = (
            prochaines[inst.pk].isoformat() if prochaines[inst.pk] else None)
        lignes_ch.append(ligne)
        if inst.pk in en_manque:  # UNE décision, celle du badge
            _ajouter_manques(inst, manques, unite, regroupe, manques_par)
    # N8 — CHAQUE jour de pose de la fenêtre, à venir comme en cours (une pose
    # de plusieurs jours compte tous les siens), puis chaque autre sortie.
    par_jour = {}
    for inst in a_venir + en_pose:
        for d in jours_pose.get(inst.pk, ([dates[inst.pk]], None))[0]:
            if dans_les_7_jours(d, today):
                par_jour.setdefault(d, {})[inst.pk] = True
    for d, inst, pose in sorties:
        du_jour = par_jour.setdefault(d, {})
        du_jour[inst.pk] = du_jour.get(inst.pk, False) or pose
    # Demandé par le terrain : une ligne à part, jamais fondue dans un manque de
    # nomenclature ni comptée dans ``manques_a_commander`` (compte du badge).
    terrain = [dict(li, chantiers=[{'installation_id': i.pk, 'client': _client(i)}],
                    origine='terrain', demande_id=da['id'])
               for i in a_venir + en_pose for da in demandes.get(i.pk, ())
               for li in da['lignes']]
    attente = [{'installation_id': c['installation_id'], 'client': c['client'],
                'livraison_prevue': c['livraison_prevue']}
               for c in lignes_ch if c['etat'] == 'en_route']
    jours = _bandeau(par_jour, comptes, sorties)
    complets = [{'installation_id': c['installation_id'], 'client': c['client']}
                for c in lignes_ch if c['etat'] == 'complet']
    return {
        'date': today.isoformat(),
        # La clé garde son nom (l'écran la lit) ; son libellé dit ce qu'elle
        # compte : TOUTE intervention qui sort, pas les seules poses.
        'poses_7_jours': {'jours': len(jours),
                          'libelle': f"{len(jours)} jour{'s' if len(jours) > 1 else ''} d'intervention",
                          'prets': sum(1 for j in jours if j['etat'] == 'pret'),
                          'avec_manque': sum(1 for j in jours if j['etat'] == 'manque'),
                          'par_jour': jours},
        'complets': {'nombre': len(complets), 'chantiers': complets},
        'en_attente_livraison': {'nombre': len(attente), 'chantiers': attente},
        'manques_a_commander': {'articles': sum(m['articles'] for m in manques_par),
                                'chantiers': len(manques_par), 'par_chantier': manques_par},
        'chantiers': lignes_ch,
        'deja_sur_chantier': [_en_pose(i, series.get(i.pk),
                                       equipes_pose.get(i.pk),
                                       poses_du_jour.get(i.pk), jours_pose, dites[i.pk],
                                       _demande_servie(demandes.get(i.pk)), prochaines[i.pk],
                                       produits)
                              for i in en_pose],
        'a_commander': list(regroupe.values()),
        # À part : une ligne « terrain » n'a pas de produit et ne se commande
        # pas par ``commander-besoin`` (l'écran y envoie les produits d'``a_commander``).
        'demandes_terrain': terrain,
        'tronque': tronque,
        'a_charger': _a_charger(company, user, demain, base),
    }
