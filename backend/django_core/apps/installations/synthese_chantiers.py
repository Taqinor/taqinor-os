"""ACHT1310 — ``GET chantiers/synthese/`` et ``GET chantiers/aujourdhui/`` ;
contrats ``contract_samples/chantiers_synthese.json`` et
``chantiers_aujourdhui.json``.

Tout se calcule sur TOUS les chantiers non annulés du périmètre de
l'utilisateur (la société et la portée sont déjà dans ``queryset``), jamais
sur une page, avec un nombre constant de requêtes : un chargement des
chantiers, puis les lectures groupées du matériel
(``carte_chantier.resumes_materiel``) et des ventes
(``_tranches_dues``).

Le retard est CELUI de ``retard_chantier.retard_du_chantier`` (règle unique) ;
rien n'est recalculé autrement. Ce que le serveur ne sait pas est servi
``null`` ou liste vide. Aucun prix d'achat, aucune marge.

ACHT1900 — l'indisponibilité d'une équipe (``planning_semaine
.lire_indisponibilites``, LA lecture, celle du Planning) : l'équipe absente
aujourd'hui est servie ``indisponible`` avec son motif et son « jusqu'au »,
une ligne la dit dans les 7 jours, et le retard d'un chantier dont l'équipe de
pose était absente à la date de fin prévue porte ce motif en ``cause``.
ACHT1901 — ``meteo_a_risque`` : prévisions lues dans le seul cache.
ACHT1904 — « client sans nouvelle » : ``dernieres_nouvelles`` (en lot), seuil
``SEUIL_SANS_NOUVELLE_JOURS``, règle ``jours_sans_nouvelle`` (Aujourd'hui et
carte).

Rejeu C9 — « Aujourd'hui » : la fenêtre est ``date_de_pose.dans_les_7_jours``
(aujourd'hui et J+7 compris, la même que le bandeau du Matériel) ; une
intervention SANS équipe compte, servie sous le nom de son technicien
(``equipe_id`` ``None``, ``technicien_id`` posé), jamais effacée ; une
intervention du jour pas encore sur le terrain est servie dans ``jours`` à la
date du jour ; l'arrivée enregistrée (``arrivee_site_le``, check-in en ligne
qui ne change pas le statut) vaut « sur site ».

ACHT1530 (décision du 24/12/2026, remplace sur ce point D-CHL5-11 « acompte et
solde seulement ») — « À encaisser » : toute tranche exigible et NON PAYÉE
(acompte, matériel, mise en service, solde), facturée ou non.
``_tranches_dues`` est LA lecture ; la synthèse, « À régler » et
``tranches_a_encaisser`` (carte, fiche) en partent toutes. Une tranche est
exigible par un jalon atteint OU par le statut atteint par le chantier
(``_tranches_du_statut``) : un chantier passé « Matériel commandé » avant que
l'arrivée au statut ne pose le jalon doit sa livraison comme les autres.

« À l'heure » = ni en retard ni « à régler » : le niveau est celui de la carte
et de la fiche (``carte_chantier.niveaux_des_chantiers``).

Relecture sur le produit (24/12/2026) — « prêt à poser » compte aussi la
confirmation du client (``_prets_a_poser``) ; « À régler » commence par les
poses du jour sans équipe (``_poses_du_jour_sans_equipe``) et dit les conflits
d'ici J+7, personnes comprises (``_conflits_a_venir``).
"""
import re
from datetime import datetime, timedelta
from decimal import Decimal

from django.apps import apps as django_apps
from django.db.models import Max, prefetch_related_objects
from django.utils import timezone

from core.dates import aujourd_hui_local, maintenant_local

from .carte_chantier import (
    cles_a_emettre, etape_utile, geste_de_la_tranche, initiale_equipe, niveaux_des_chantiers,
    phrase_du_fait, phrase_finie, position_du_site, resumes_materiel)
from .conflits_chantier import a_dire_hors_conflit, lignes_des_conflits, phrase_du_conflit
from .date_de_pose import FENETRE_JOURS, poses_par_chantier
from .gps_tracking_service import fin_de_l_arret
from .jalon_reception import _STATUT_JALON_SUIVI, CLES_TRANCHE_PAR_PHASE, TRANCHE_INTERMEDIAIRE
from .models import Equipe, Installation, Intervention, JalonProjet
from .nom_client import nom_personne
from .prochaine_action import voit_montants_vente
from .retard_chantier import retard_du_chantier
from .selectors_lot import (
    jour_sur_total, jours_de_pose_par_chantier, statuts_avant_pose, verdict_de_pose,
)
from .weather import nature_exposee

#: ACHT1904 (D-CHL5-5) — un client est « sans nouvelle » après N jours.
SEUIL_SANS_NOUVELLE_JOURS = 7
#: Marque (champ ``field`` du journal du chantier) de la nouvelle donnée au
#: client depuis « Donner des nouvelles » : c'est CET événement qui retire la
#: ligne « sans nouvelle » (``noter_nouvelle_donnee``).
MARQUE_NOUVELLE_CLIENT = 'nouvelle_client'

_JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
         'septembre', 'octobre', 'novembre', 'décembre']
_AVANT_INSTALLE = [s.value for s in Installation.STATUT_ORDER[:Installation.STATUT_ORDER.index(
    Installation.Statut.INSTALLE)]]


def a_le_droit(user, code):
    """Même repli que ``voit_montants_vente`` : superuser ou compte sans rôle."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return False
    if getattr(user, 'is_superuser', False) or not getattr(user, 'role_id', None):
        return True
    return code in (user.role.permissions or [])


def _client(chantier):
    c = getattr(chantier, 'client', None)
    # Même ordre « prénom nom » que la fiche, le planning et le matériel.
    return f"{c.prenom or ''} {c.nom or ''}".strip() or None if c else None


def _montant(valeur):
    return f"{valeur.quantize(Decimal('0.01'))}"


#: ACHT1530 — phase du jalon → clés d'échéance qu'elle rend exigibles : celles
#: d'ACHT1514, plus la mise en service (jalon posé à la main aujourd'hui).
_CLES_PAR_PHASE = {**CLES_TRANCHE_PAR_PHASE, 'mes': ('mise_en_service',)}
_TRANCHES_FACTURE = ('acompte', 'intermediaire', 'solde')
#: Ce que lit ``Facture.montant_du`` (reste dû), préchargé en lot.
_RELATIONS_FACTURE = (
    'lignes', 'paiements', 'affectations_paiement__paiement', 'avoirs__lignes',
    'notes_debit__lignes', 'retenues_subies__paiement')


def _base(tranche):
    """Clé d'échéance sans son suffixe ``#n``."""
    return tranche['cle'].split('#')[0]


def _tranches_de_la_vente(devis, etat):
    """Tranches d'une vente ``[{cle, type, libelle, montant}]``, PAYÉES
    comprises (``montant`` 0) pour qu'un jalon retrouve la sienne au lieu de
    prendre la suivante : d'abord les factures de tranche de l'état (reste dû
    = ``Facture.montant_du``), puis les échéances pas encore facturées.

    ``montant`` ``None`` : facture d'une version antérieure du devis, dont ni
    la clé ni le reste dû ne sont servis ; elle occupe sa tranche sans être
    comptée. Facture complète, de BC ou consolidée : pas une tranche."""
    siennes = {f.pk: f for f in devis.factures.all()}
    tranches = []
    for vue in sorted(etat.get('factures') or [], key=lambda v: v['id']):
        if vue['nature'] not in _TRANCHES_FACTURE:
            continue
        facture = siennes.get(vue['id'])
        if facture is None:
            tranches.append({'cle': vue['nature'], 'type': vue['nature'],
                             'libelle': None, 'montant': None})
            continue
        # La facture dit « Acompte 30 % », l'échéancier « Acompte ».
        libelle = re.sub(r'\s+\d+(?:[.,]\d+)?\s*%$', '', (facture.libelle or '').strip())
        tranches.append({
            'cle': facture.cle_tranche or vue['nature'], 'type': vue['nature'],
            'libelle': libelle or str(facture.get_type_facture_display()),
            'montant': Decimal('0') if vue['statut'] == 'payee' else facture.montant_du})
    for e in etat.get('prochaines_echeances') or []:
        montant = e.get('montant_ttc')
        tranches.append({
            'cle': str(e.get('cle') or ''), 'type': e.get('type'),
            'libelle': str(e.get('libelle') or e.get('cle') or ''),
            'montant': None if montant is None else Decimal(str(montant))})
    return tranches


def _tranche_du_jalon(nature, phase, tranches, prises, cle='', stricte=False):
    """Rang de LA tranche qu'un jalon atteint rend exigible, ``None`` si
    l'échéancier n'en a pas (rien n'est deviné).

    Acompte, solde : sa clé, à défaut son type de facture (« commande »,
    « reception_definitive »…), jamais la libération de retenue, due plus
    tard. Intermédiaire : la clé de la PHASE du jalon, à défaut la première
    tranche intermédiaire qui n'est pas celle d'une autre phase connue.

    ``cle`` : la clé d'échéance que le jalon porte (``cle_echeance``, celle
    qu'« À facturer » compare) ; présente dans la vente, elle décide seule.
    ``stricte`` : tranche déduite du statut, jamais prise par son seul type."""
    if cle:
        rang = next((i for i, t in enumerate(tranches) if t['cle'] == cle), None)
        if rang is not None:
            return None if rang in prises else rang
    if nature == 'intermediaire':
        cles = _CLES_PAR_PHASE.get(phase, ())
        exclues = {c for cs in _CLES_PAR_PHASE.values() for c in cs} if cles else set()
    else:
        cles, exclues = (nature,), {'liberation_retenue'}
    libres = [(i, t) for i, t in enumerate(tranches) if i not in prises]
    return next(
        (i for i, t in libres if _base(t) in cles),
        None if stricte else next(
            (i for i, t in libres if t['type'] == nature and _base(t) not in exclues), None))


def _tranches_du_statut(chantier, siens):
    """``[(nature, phase)]`` des tranches que le STATUT atteint (ou dépassé) par
    le chantier rend exigibles et qu'aucun de ses jalons atteints (``siens``,
    ``[(nature, phase, cle)]``) ne porte : la table de l'arrivée au statut
    (``jalon_reception``), et le solde à « Réceptionné »
    (``services.notifier_reception_solde_a_facturer``). Lecture seule : rien
    n'est écrit pour les chantiers d'avant ces jalons."""
    ordre = [s.value for s in Installation.STATUT_ORDER]
    statut = Installation.canonical_statut(chantier.statut)
    if statut not in ordre:
        return []
    rang = ordre.index(statut)
    phases = {p for n, p, _c in siens if n == TRANCHE_INTERMEDIAIRE}
    rendues = [(TRANCHE_INTERMEDIAIRE, suivi[0]) for atteint, suivi in _STATUT_JALON_SUIVI.items()
               if rang >= ordre.index(atteint) and suivi[0] not in phases]
    if (rang >= ordre.index(Installation.Statut.RECEPTIONNE)
            and not any(n == 'solde' for n, _p, _c in siens)):
        rendues.append(('solde', 'reception'))
    return rendues


def _etats_des_ventes(devis, user):
    """``etat_vente_map`` sous UN mémo de configuration : l'échéancier relit
    le profil société à chaque devis, mémorisé seulement pendant une requête
    HTTP (``core.request_cache``). Hors requête (tâche planifiée, appel
    direct), sans ce mémo : une requête de plus PAR VENTE. Dans une requête,
    le mémo déjà ouvert est gardé tel quel. Lecture seule, rien n'est écrit."""
    from apps.ventes.selectors import etat_vente_map
    from core import request_cache
    if request_cache.is_active():
        return etat_vente_map(devis, user)
    with request_cache.request_scope():
        return etat_vente_map(devis, user)


def _reste_sans_tranche(chantier, devis, etat, tranches, dues):
    """S2 — la part du reste à payer qu'aucune tranche due ne nomme : facture
    complète, de BC, consolidée, ou d'une version antérieure du devis.

    Réceptionné, ou clôturé d'un devis accepté (clôturer n'efface aucune
    dette) : TOUT le reste à payer de la vente, la lecture même de la carte
    (« Solde à encaisser »), moins les tranches déjà ``dues``. Avant :
    seulement ces factures-là, émises et impayées, jamais une échéance pas
    encore exigible (``tranches`` retirées du reste)."""
    reste = Decimal(str(etat.get('reste_a_payer_ttc') or 0))
    statut = Installation.canonical_statut(chantier.statut)
    if (statut == Installation.Statut.RECEPTIONNE
            or (statut == Installation.Statut.CLOTURE and devis.statut == 'accepte')):
        return reste - dues
    siennes = {f.pk for f in devis.factures.all()}
    emises = sum((
        Decimal(str(v.get('total_ttc') or 0)) - Decimal(str(v.get('montant_paye') or 0))
        for v in etat.get('factures') or []
        if v['statut'] in ('emise', 'en_retard')
        and (v['nature'] not in _TRANCHES_FACTURE or v['id'] not in siennes)), Decimal('0'))
    connues = sum((t['montant'] or Decimal('0') for t in tranches), Decimal('0'))
    return min(emises, reste - connues)


def _ajouter_les_soldes(chantiers, devis, etats, ventes, dues):
    """Ajoute à ``dues`` la ligne « Solde » du ``_reste_sans_tranche``, une
    fois par VENTE (toutes les versions d'un devis en sont une seule) : la
    carte ne dit plus « Solde à encaisser » d'un chantier absent d'« À
    encaisser ». Une tranche « solde » déjà due prend ce montant en plus."""
    def vente(c):
        return (etats.get(c.devis_id) or {}).get('tete_id') or c.devis_id
    comptes = {}
    for c in chantiers:
        comptes[vente(c)] = comptes.get(vente(c), Decimal('0')) + sum(
            (t['montant'] for _r, t in dues.get(c.pk, ())), Decimal('0'))
    vues = set()
    # Le réceptionné d'abord (sa carte le dit), puis la version en cours.
    for c in sorted(chantiers, key=lambda c: (
            Installation.canonical_statut(c.statut) != Installation.Statut.RECEPTIONNE,
            vente(c) != c.devis_id, c.pk)):
        if vente(c) in vues:
            continue
        vues.add(vente(c))
        reste = _reste_sans_tranche(c, devis[c.devis_id], etats.get(c.devis_id) or {},
                                    ventes[c.devis_id], comptes[vente(c)])
        if reste < Decimal('0.01'):
            continue
        lot = dues.setdefault(c.pk, [])
        n = next((n for n, (_r, t) in enumerate(lot) if t['cle'] == 'solde'), None)
        if n is None:
            lot.append((len(ventes[c.devis_id]), {
                'cle': 'solde', 'type': 'solde', 'libelle': 'Solde', 'montant': reste}))
        else:
            rang, tranche = lot[n]
            lot[n] = (rang, {**tranche, 'montant': tranche['montant'] + reste})


def _tranches_dues(company, user, chantiers):
    """ACHT1530 — ``{installation_id: [{cle, libelle, montant Decimal}]}`` :
    LA lecture des tranches exigibles et non payées, facturées ou non.

    Exigible = un jalon ATTEINT porte la tranche, OU le chantier d'un devis
    accepté a atteint ou dépassé le statut qui la rend due, même sans jalon
    posé (``_tranches_du_statut``). L'acompte, qu'aucun jalon ne porte tout
    seul, suit la règle de la carte (« Acompte attendu ») : exigible
    dès que le chantier d'un devis accepté existe, et clôturé compris : une
    clôture n'efface pas un acompte jamais encaissé.

    Une échéance n'est attribuée qu'UNE fois par VENTE (deux jalons, ou deux
    chantiers du même devis, ne la comptent pas deux fois). Ce qui reste à
    payer sans tranche à nommer (facture complète, de BC, consolidée, version
    antérieure) est un « Solde » (``_ajouter_les_soldes``). Requêtes en nombre
    constant : les jalons, les factures en lot, l'état des ventes en lot.
    Aucun contrôle de droit ici : l'appelant masque."""
    chantiers = [c for c in chantiers if c.company_id == company.pk and not c.annule]
    if not chantiers:
        return {}
    jalons = {}
    for pk, nature, phase, cle in (
            JalonProjet.objects
            .filter(company=company, installation_id__in=[c.pk for c in chantiers],
                    atteint=True, tranche_echeancier__in=_TRANCHES_FACTURE)
            .order_by('installation_id', 'ordre', 'id')
            .values_list('installation_id', 'tranche_echeancier', 'phase', 'cle_echeance')):
        jalons.setdefault(pk, []).append((nature, phase, cle or ''))
    prefetch_related_objects(chantiers, 'devis')
    # [(chantier, nature, phase, clé, déduite du statut ?)]
    demandes, avec_acompte = [], set()
    for c in chantiers:
        if not c.devis_id or c.devis.company_id != company.pk:
            continue
        siens = jalons.get(c.pk, [])
        if any(n == 'acompte' for n, _p, _cle in siens):
            avec_acompte.add(c.devis_id)
        demandes += [(c, n, p, cle, False) for n, p, cle in siens]
        if c.devis.statut == 'accepte':
            demandes += [(c, n, p, '', True) for n, p in _tranches_du_statut(c, siens)]
    for c in chantiers:
        if (c.devis_id and c.devis.company_id == company.pk and c.devis.statut == 'accepte'
                and c.devis_id not in avec_acompte):
            avec_acompte.add(c.devis_id)
            demandes.append((c, 'acompte', None, '', False))
    concernes = [c for c in chantiers if c.devis_id and c.devis.company_id == company.pk]
    if not concernes:
        return {}
    # L'acompte d'abord, puis les jalons dont la clé ou la phase nomme la
    # tranche ; un jalon libre ne prend que ce qui reste. Le statut passe en
    # dernier : il n'ajoute que ce qu'aucun jalon n'a pris.
    demandes.sort(key=lambda d: (
        d[4], d[1] != 'acompte',
        d[1] == 'intermediaire' and not d[3] and d[2] not in _CLES_PAR_PHASE))
    prefetch_related_objects(concernes, *(f'devis__factures__{r}' for r in _RELATIONS_FACTURE))
    devis = {c.devis_id: c.devis for c in concernes}
    etats = _etats_des_ventes(list(devis.values()), user)
    ventes = {pk: _tranches_de_la_vente(d, etats.get(pk) or {}) for pk, d in devis.items()}
    prises, dues = {}, {}
    for c, nature, phase, cle, du_statut in demandes:
        pris = prises.setdefault(c.devis_id, set())
        rang = _tranche_du_jalon(nature, phase, ventes[c.devis_id], pris, cle, stricte=du_statut)
        if rang is None:
            continue
        pris.add(rang)
        tranche = ventes[c.devis_id][rang]
        if tranche['montant'] is not None and tranche['montant'] > 0:
            dues.setdefault(c.pk, []).append((rang, tranche))
    _ajouter_les_soldes(concernes, devis, etats, ventes, dues)
    # Un même ordre partout : acompte, intermédiaires, solde.
    return {pk: [{'cle': t['cle'], 'libelle': t['libelle'], 'montant': t['montant']}
                 for _r, t in sorted(lot, key=lambda x: (
                     _TRANCHES_FACTURE.index(x[1]['type'])
                     if x[1]['type'] in _TRANCHES_FACTURE else 1, x[0]))]
            for pk, lot in dues.items()}


def _servir(tranches, voit_montants):
    return [{'cle': t['cle'], 'libelle': t['libelle'],
             'montant_ttc': _montant(t['montant']) if voit_montants else None}
            for t in tranches]


def _total_servi(tranches):
    """Somme des montants SERVIS (``_servir``) ; ``None`` sans tranche ou sans
    le droit des montants (``voit_montants_vente``) : rien ne fuit par le total."""
    montants = [t['montant_ttc'] for t in tranches]
    if not montants or None in montants:
        return None
    return _montant(sum(Decimal(m) for m in montants))


def tranches_a_encaisser(company, user, chantiers):
    """ACHT1530 — ``{installation_id: [{cle, libelle, montant_ttc|None}]}`` des
    tranches exigibles et non payées, pour la carte et la fiche : la MÊME
    lecture que « À encaisser » d'Aujourd'hui.

    ``chantiers`` : objets ``Installation`` déjà dans la portée de ``user``
    (la société est revérifiée ici) ; un chantier sans tranche due n'a pas de
    clé. Sans ``ventes_voir`` : ``{}``, aucune requête. Sans
    ``prix_vente_voir`` : ``montant_ttc`` ``None``. Requêtes constantes."""
    if not a_le_droit(user, 'ventes_voir'):
        return {}
    voit = voit_montants_vente(user)
    return {pk: _servir(t, voit)
            for pk, t in _tranches_dues(company, user, list(chantiers)).items()}


def _a_encaisser(dues, statut_de):
    """``(par_etape {cle: Decimal}, total Decimal|None, nb_etapes)`` des
    tranches de ``_tranches_dues`` : la somme et le compte couvrent les mêmes."""
    par_etape, total, nb = {}, None, 0
    for pk, tranches in dues.items():
        cle = Installation.canonical_statut(statut_de[pk])
        for t in tranches:
            par_etape[cle] = par_etape.get(cle, Decimal('0')) + t['montant']
            total = (total or Decimal('0')) + t['montant']
            nb += 1
    return par_etape, total, nb


def synthese(queryset, user, company, aujourd_hui=None):
    """Réponse de ``chantiers/synthese/`` (contrat ``chantiers_synthese.json``).

    ``en_cours`` = ``a_l_heure`` + ``en_retard`` + ``nb_a_regler`` : ce dernier
    compte les chantiers que la carte et la fiche montrent « à régler » sans
    être en retard (conflit d'équipe, pose sans acompte…). Chacun a sa ligne
    dans « À régler » d'Aujourd'hui : ``_a_regler`` part de la même liste."""
    from .materiel_chantiers import chantiers_en_manque
    jour = aujourd_hui or aujourd_hui_local()
    base = queryset.prefetch_related(None).filter(annule=False)
    tous = list(base.values_list('pk', 'statut'))
    statut_de = dict(tous)
    cloture = Installation.Statut.CLOTURE
    actifs = list(base.exclude(statut=cloture).select_related('client', 'devis', 'lead').order_by('pk'))

    compte = {s.value: 0 for s in Installation.STATUT_ORDER}
    for _pk, st in tous:
        compte[Installation.canonical_statut(st)] = compte.get(Installation.canonical_statut(st), 0) + 1
    en_cours = sum(n for cle, n in compte.items() if cle != cloture)

    retards = []
    par = poses_par_chantier(actifs)  # N3 : la pose replanifiée, une requête
    for c in actifs:
        r = retard_du_chantier(c, jour, par[c.pk])
        if r['en_retard']:
            retards.append({
                'installation_id': c.pk, 'reference': c.reference, 'client': _client(c),
                'ville': c.site_ville or None, 'jours_retard': r['jours'],
                'fin_prevue': (jour - timedelta(days=r['jours'])).isoformat(),
                'cause': None})
    retards.sort(key=lambda x: (-x['jours_retard'], x['installation_id']))
    _causes_des_retards(company, retards, par, jour)

    avant = [c for c in actifs if Installation.canonical_statut(c.statut) in _AVANT_INSTALLE]
    materiel = resumes_materiel(avant)
    # Badge, filtre et « À régler » : LA source de l'écran Matériel, pose en cours comprise.
    manquants = chantiers_en_manque(avant, materiel)
    # Même niveau que la carte et la fiche ; un retard y est « à régler ».
    faits, etats = niveaux_des_chantiers(actifs, jour, materiel, par, user)
    en_retard = {r['installation_id'] for r in retards}
    a_regler = [(c, etats[c.pk]) for c in actifs
                if c.pk in etats and etats[c.pk]['niveau'] == 'a_regler' and c.pk not in en_retard]
    nb_a_regler = len(a_regler)
    # Lot 2, cohérence 2 : « prêt à poser » = pas encore commencé (Usine et
    # Al Kasbah, déjà en cours, n'y entrent plus), comme « À placer ».
    pas_commences = set(statuts_avant_pose())
    prets, a_confirmer, a_dater = _prets_a_poser(
        [c for c in avant if c.statut in pas_commences], user)

    droit_ventes = a_le_droit(user, 'ventes_voir')
    voit_montants = voit_montants_vente(user)
    par_etape_montant, total, nb_etapes, argent = {}, None, 0, []
    if droit_ventes:
        # Un chantier clôturé dont une tranche reste due compte toujours.
        clotures = base.filter(statut=cloture, devis__isnull=False).select_related(
            'client', 'devis').order_by('pk')
        chantiers = actifs + list(clotures)
        dues = _tranches_dues(company, user, chantiers)
        par_etape_montant, total, nb_etapes = _a_encaisser(dues, statut_de)
        argent = [(c, _servir(dues[c.pk], voit_montants)) for c in chantiers if c.pk in dues]
    libelles = dict(Installation.Statut.choices)
    sans_nouvelle = sorted(
        ({'installation_id': pk, 'jours': n,
          'derniere_nouvelle': (jour - timedelta(days=n)).isoformat()}
         for pk, n in jours_sans_nouvelle(company, actifs, jour).items()),
        key=lambda x: (-x['jours'], x['installation_id']))
    a_l_heure = en_cours - len(retards) - nb_a_regler
    out = {
        'date': jour.isoformat(),
        'en_cours': en_cours,
        'a_l_heure': a_l_heure,
        'en_retard': len(retards),
        'nb_a_regler': nb_a_regler,
        # Toutes les parts de ``en_cours``, dans l'ordre où l'écran les dit.
        'parts': [{'cle': 'a_l_heure', 'libelle': "à l'heure", 'nombre': a_l_heure},
                  {'cle': 'a_regler', 'libelle': 'à régler', 'nombre': nb_a_regler},
                  {'cle': 'en_retard', 'libelle': 'en retard', 'nombre': len(retards)}],
        'par_etape': [{
            'cle': s.value, 'libelle': str(libelles[s.value]), 'nombre': compte[s.value],
            'a_encaisser_ttc': (_montant(par_etape_montant[s.value])
                                if voit_montants and s.value in par_etape_montant else None),
        } for s in Installation.STATUT_ORDER],
        'filtres': {'tous': en_cours, 'en_retard': len(retards),
                    'materiel_manquant': len(manquants), 'prets_a_poser': len(prets)},
        'badge_materiel': len(manquants),
        'retards': retards,
        'prets_a_poser': {'nombre': len(prets), 'chantiers': prets},
        'prets_a_dater': {'nombre': len(a_dater), 'chantiers': a_dater},
        'positions': [_position(c) for c in actifs],
        'clients_sans_nouvelle': {'seuil_jours': SEUIL_SANS_NOUVELLE_JOURS,
                                  'chantiers': sans_nouvelle},
    }
    if droit_ventes:
        out['a_encaisser'] = {
            'montant_ttc': _montant(total) if voit_montants and total is not None else None,
            'nb_etapes': nb_etapes,
            # Pour l'écran, qui regroupe ``tranches`` en une ligne.
            'nb_tranches': sum(len(lot) for _c, lot in argent),
            'total_ttc': _total_servi([t for _c, lot in argent for t in lot]),
            'tranches': [{'installation_id': c.pk, **t} for c, lot in argent for t in lot]}
    out['_manquants'] = manquants   # retiré par ``aujourdhui`` / la vue
    out['_actifs'] = actifs
    out['_materiel'] = materiel
    out['_argent'] = argent
    out['_faits'] = faits   # ceux de la carte, déjà lus : pour ses mots
    out['_a_confirmer'] = a_confirmer
    out['_a_regler'] = a_regler   # les chantiers de ``nb_a_regler``, avec l'état de la carte
    out['_voit_montants'] = voit_montants
    return out


def _jour_local(instant):
    return timezone.localtime(instant).date() if instant is not None else None


def dernieres_nouvelles(company, chantiers):
    """ACHT1904 — ``{pk: date}`` de la dernière nouvelle donnée au client de
    chaque chantier, EN LOT (cinq requêtes quel que soit le nombre de
    chantiers). Comptent (D-CHL5-5) : un message au client (WhatsApp ou
    courriel notés au CRM, avis de livraison en route), un appel noté où le
    client a été joint (un appel « non joint » n'est pas une nouvelle), une
    visite (visite technique réalisée, arrivée de l'équipe sur le site) et un
    passage d'étape du chantier ; et la nouvelle donnée depuis « Donner des
    nouvelles » (``noter_nouvelle_donnee``). Plancher : la création du chantier (un
    chantier neuf n'est pas « sans nouvelle »).

    Le CRM et les visites sont lus par leurs sélecteurs
    (``derniers_contacts_par_lead``, ``dernieres_visites_par_lead``)."""
    chantiers = list(chantiers)
    dernier = {c.pk: _jour_local(c.date_creation) for c in chantiers}
    if not chantiers:
        return dernier
    ids = list(dernier)

    def retenir(pk, instant):
        d = _jour_local(instant)
        if d is not None and pk in dernier and (dernier[pk] is None or d > dernier[pk]):
            dernier[pk] = d

    from .models import InstallationActivity
    livraison = django_apps.get_model('installations', 'Livraison')
    for pk, instant in (InstallationActivity.objects
                        .filter(company=company, installation_id__in=ids,
                                field__in=('statut', MARQUE_NOUVELLE_CLIENT))
                        .values('installation_id').annotate(d=Max('created_at'))
                        .values_list('installation_id', 'd')):
        retenir(pk, instant)
    for pk, instant in (Intervention.objects
                        .filter(company=company, installation_id__in=ids, annulee=False,
                                arrivee_site_le__isnull=False)
                        .values('installation_id').annotate(d=Max('arrivee_site_le'))
                        .values_list('installation_id', 'd')):
        retenir(pk, instant)
    for pk, instant in (livraison.objects
                        .filter(company=company, installation_id__in=ids,
                                notifie_transit_le__isnull=False)
                        .values('installation_id').annotate(d=Max('notifie_transit_le'))
                        .values_list('installation_id', 'd')):
        retenir(pk, instant)
    par_lead = {}
    for c in chantiers:
        lead_id = c.lead_id or (c.devis.lead_id if c.devis_id else None)
        if lead_id:
            par_lead.setdefault(lead_id, []).append(c.pk)
    if par_lead:
        from apps.crm.selectors import derniers_contacts_par_lead
        from apps.visites.selectors_delais import dernieres_visites_par_lead
        for lecture in (derniers_contacts_par_lead, dernieres_visites_par_lead):
            for lead_id, instant in lecture(company, par_lead).items():
                for pk in par_lead[lead_id]:
                    retenir(pk, instant)
    return {pk: d or aujourd_hui_local() for pk, d in dernier.items()}


def jours_sans_nouvelle(company, chantiers, jour):
    """ACHT1904 — LA règle : ``{pk: jours}`` des seuls chantiers dont le client
    est sans nouvelle depuis ``SEUIL_SANS_NOUVELLE_JOURS`` jours révolus (le
    septième jour compte). Un chantier annulé ou clôturé n'attend plus de
    nouvelle. Aujourd'hui et la carte (``carte_chantier``) en partent."""
    suivis = [c for c in chantiers
              if not c.annule and c.statut != Installation.Statut.CLOTURE]
    ages = {pk: (jour - d).days for pk, d in dernieres_nouvelles(company, suivis).items()}
    return {pk: n for pk, n in ages.items() if n >= SEUIL_SANS_NOUVELLE_JOURS}


def noter_nouvelle_donnee(chantier, user):
    """S7 — « Donner des nouvelles » enregistre le geste : une ligne du journal
    du chantier (visible dans son fil), marquée ``MARQUE_NOUVELLE_CLIENT``.
    ``dernieres_nouvelles`` la lit : le chantier sort de « sans nouvelle »."""
    from .models import InstallationActivity
    return InstallationActivity.objects.create(
        company=chantier.company, installation=chantier, user=user,
        kind=InstallationActivity.Kind.NOTE, field=MARQUE_NOUVELLE_CLIENT,
        field_label='Nouvelles au client', body='Nouvelles données au client.')


def _causes_des_retards(company, retards, par, jour):
    """ACHT1900 — ``cause`` d'un retard : le motif de l'indisponibilité de
    l'équipe de pose (toute l'équipe absente) à la date de fin prévue, le jour
    où le chantier aurait dû finir. ``None`` sinon : rien n'est supposé.
    Deux requêtes pour tous les retards, aucune sans retard."""
    from .planning_semaine import lire_indisponibilites
    equipe_de = {}
    for r in retards:
        fin = jour - timedelta(days=r['jours_retard'])
        poses = [p for p in par.get(r['installation_id'], ()) if p.equipe_ref_id]
        if poses:
            pose = min(poses, key=lambda p: (abs((p.date_prevue - fin).days), p.pk))
            equipe_de[r['installation_id']] = (pose.equipe_ref_id, fin)
    if not equipe_de:
        return
    equipes = list(Equipe.objects.filter(
        company=company, id__in={e for e, _f in equipe_de.values()}).prefetch_related('membres'))
    _lignes, pleins = lire_indisponibilites(
        company, equipes, min(f for _e, f in equipe_de.values()), jour)
    for r in retards:
        equipe_id, fin = equipe_de.get(r['installation_id'], (None, None))
        info = pleins.get(equipe_id, {}).get(fin)
        if info:
            r['cause'] = info['libelle']


def _position(chantier):
    """ACHT1511 — un point de la vue « Carte » ; position absente → ``null``."""
    latitude, longitude = position_du_site(chantier)
    return {'installation_id': chantier.pk, 'reference': chantier.reference,
            'client': _client(chantier), 'ville': chantier.site_ville or None,
            'statut': Installation.canonical_statut(chantier.statut),
            'latitude': latitude, 'longitude': longitude}


def _prets_a_poser(avant, user):
    """Chantiers encore à poser dont la préparation de la fiche
    (``prochaine_action.preparations_chantiers``, LA définition) est complète :
    acompte, matériel, date et équipe, ET la confirmation de la date par le client, que
    la fiche compte en cinquième. Tant qu'elle manque, la même lecture rend
    ``confirmer_pose`` en prochaine action (``carte_chantier.cle_de_pose``) ;
    rien à confirmer (date passée, pose commencée) ne bloque pas.

    Rend ``(prêts, à confirmer, à dater)`` : les seconds sont les ``(chantier,
    prochaine action)`` à ``confirmer_pose``, de la même lecture (Aujourd'hui
    les dit) ; les derniers n'attendent qu'une date de pose, ce sont les
    « prête » de « À placer » du Planning (``selectors_lot.verdict_de_pose``).

    Le dossier réseau 82-21 avertit sans bloquer : ``avertissement_dossier``
    (« Dossier réseau non approuvé »), ``None`` quand il est en règle."""
    from .prochaine_action import liste_a_renseigner, preparations_chantiers
    preparations = preparations_chantiers(avant, user)
    listes = {'pret': ([], 'acompte reçu, date et équipe fixées'),
              'a_dater': ([], 'acompte reçu, date de pose à fixer')}
    a_confirmer = []
    for c in avant:
        verdict = verdict_de_pose(preparations[c.pk])
        if verdict == 'a_confirmer':
            a_confirmer.append((c, preparations[c.pk]['prochaine_action']))
        elif verdict in listes:
            liste, resume = listes[verdict]
            # T7-5 — sans liste de matériel, jamais « Matériel complet ».
            sans_liste = any(liste_a_renseigner(p['cle'], p.get('valeur')) for p in
                             preparations[c.pk]['pret_a_poser'].get('points', ()))
            materiel = 'Liste du matériel à renseigner' if sans_liste else 'Matériel complet'
            liste.append({'installation_id': c.pk, 'reference': c.reference,
                          'client': _client(c), 'ville': c.site_ville or None,
                          'resume': f'{materiel}, {resume}',
                          'avertissement_dossier': preparations[c.pk].get('avertissement_dossier')})
    return listes['pret'][0], a_confirmer, listes['a_dater'][0]


def nombre_prets_a_poser(queryset, user):
    """RF-2 — le nombre de « prêts à poser », datés (``prets_a_poser``) ou non
    (``prets_a_dater``), pour le Planning : mêmes chantiers et même verdict que
    ``synthese``, donc le nombre d'Aujourd'hui et de « Tous les chantiers »."""
    prets, _a_confirmer, a_dater = _prets_a_poser(list(
        queryset.prefetch_related(None).filter(annule=False, statut__in=statuts_avant_pose())
        .select_related('client', 'devis', 'lead').order_by('pk')), user)
    return len(prets) + len(a_dater)


def _public(donnees):
    return {k: v for k, v in donnees.items() if not k.startswith('_')}


def synthese_publique(queryset, user, company, aujourd_hui=None):
    return _public(synthese(queryset, user, company, aujourd_hui))


def _libelle_jour(jour):
    return f'{_JOURS[jour.weekday()]} {jour.day} {_MOIS[jour.month - 1]}'


#: geste servi → les routes que son bouton appelle : (route, action, méthode).
#: Un geste absent d'ici ne fait que mener à un écran.
_PLANIFIER = (('installation-detail', 'planifier_pose', 'POST'),)
_ECRIRE_AU_CLIENT = (('installation-detail', 'lien_whatsapp', 'GET'),)
_ROUTES_DU_GESTE = {
    'fixer_date_pose': _PLANIFIER,
    'replanifier_prevenir': _PLANIFIER,
    'commander_manques': (('installation-detail', 'commander_besoin', 'POST'),),
    'envoyer_rappel_whatsapp': _ECRIRE_AU_CLIENT,
    'demander_acompte': _ECRIRE_AU_CLIENT,
    'donner_nouvelles': _ECRIRE_AU_CLIENT + (
        ('installations-chantier-nouvelle-donnee', 'post', 'POST'),),
}


def _retirer_les_gestes_refuses(lignes, pks, user):
    """« À régler » : la ligne reste, son ``bouton`` et son ``geste`` passent à
    ``None`` quand une route du geste répondrait 403 ou 404 à ``user`` sur ce
    chantier (un équipier LIT des chantiers où il n'écrit pas). Jugé par les
    routes elles-mêmes (``permissions.les_objets_ouverts``), pour toute la page
    et pour tous les gestes : le nombre de requêtes ne suit pas les lignes.

    Une ligne ``a_encaisser`` porte aussi ``peut_demander_acompte`` : l'écran y
    offre « Demander l'acompte » même quand son geste est « Voir l'argent »."""
    from core.scoping import portee_memorisee

    from .ecritures_ouvertes import _vue_de_la_route
    from .permissions import les_objets_ouverts
    pks = set(pks) | {x['installation_id'] for x in lignes}
    lues = {}
    with portee_memorisee():
        ouverts = {
            route: les_objets_ouverts(_vue_de_la_route(route[0]), route[1], user, pks,
                                      methode=route[2], lues=lues)
            for route in dict.fromkeys(r for routes in _ROUTES_DU_GESTE.values() for r in routes)}
    for ligne in lignes:
        def ouvert(geste, pk=ligne['installation_id']):
            return all(pk in ouverts[r] for r in _ROUTES_DU_GESTE.get(geste, ()))
        if not ouvert(ligne['geste']):
            ligne.update(bouton=None, geste=None)
        if ligne['genre'] == 'a_encaisser':
            ligne['peut_demander_acompte'] = ouvert('demander_acompte')


def aujourdhui(queryset, user, company, peut_commander, aujourd_hui=None):
    """Réponse de ``chantiers/aujourdhui/`` (contrat ``chantiers_aujourdhui.json``)."""
    from apps.crm.selectors import partager_oppositions

    from .selectors import scoper_chantiers
    from .selectors_portee import interventions_du_compte
    jour = aujourd_hui or aujourd_hui_local()
    donnees = synthese(queryset, user, company, jour)
    actifs, materiel = donnees['_actifs'], donnees['_materiel']
    ids = {c.pk for c in actifs} | {pk for pk in _pks_clotures(queryset)}
    interventions = interventions_du_compte(
        Intervention.objects.filter(company=company, installation_id__in=ids, annulee=False,
                                    date_prevue__gte=jour,
                                    date_prevue__lte=jour + timedelta(days=FENETRE_JOURS)),
        user).select_related('equipe_ref', 'technicien', 'installation', 'installation__client',
                             'installation__lead').prefetch_related('equipe_ref__membres').order_by('date_prevue', 'pk')
    interventions = list(interventions)
    du_jour = [i for i in interventions if i.date_prevue == jour]

    # S5 — les poses datées SANS intervention (la seule ``date_pose_prevue``)
    # que le Planning et le Matériel montrent : la même lecture (``qui_sort``),
    # qui donne aussi les interventions où chercher les conflits et les sorties
    # des équipes dont ``user`` est membre.
    from .permissions import peut_modifier_la_fiche
    from .planning_semaine import _miennes, equipes_heritees, qui_sort
    fin = jour + timedelta(days=FENETRE_JOURS)
    portee = _miennes(company, user, jour, fin)
    # Un compte borné : ses chantiers propres, PLUS ses interventions une à une
    # (celles d'une autre équipe du même chantier ne sont pas les siennes).
    planifiees, datees = qui_sort(
        company, scoper_chantiers(queryset, user) if portee else queryset,
        jour, fin, portee[0] if portee else ())
    # N3, N4 — UNE lecture de « qui pose » pour toutes les sections : « sur le
    # terrain », équipes sorties, absences, poses à déplacer, 7 jours.
    heritees = equipes_heritees(company, [*interventions, *planifiees], datees, jour)
    prefetch_related_objects([e for e, _t in heritees.values() if e is not None], 'membres')
    equipes_dites = _equipes_dites(heritees)
    detail, equipes_cachees = _equipes_sorties(interventions, du_jour, company, user, heritees,
                                               [i for i in planifiees if i.date_prevue == jour], datees,
                                               portee[1] if portee else ())
    absences = _absences_des_equipes(company, detail, jour)
    for d in detail:
        info = absences.get(d['equipe_id'], {}).get(jour)
        # Une équipe réellement partie reste « en route » / « sur site ».
        if info and d['statut'] == 'dispo':
            d.update(statut='indisponible', motif=info['libelle'],
                     jusquau=info['jusquau'].isoformat(), etat_libelle=None)
    equipes = [d for d in detail if d['equipe_id'] is not None]
    peut_planifier = peut_modifier_la_fiche(user)
    conflits = _conflits_a_venir(planifiees, jour)
    terrain, sur_le_terrain_ids = _sur_le_terrain(company, du_jour, equipes_dites, heritees)
    # Rang « jour N sur M » des poses listées : une requête, aucune sans pose.
    jours_pose = jours_de_pose_par_chantier(company, {
        i.installation_id for i in interventions
        if i.type_intervention == 'pose' and i.pk not in sur_le_terrain_ids})
    jours = _sept_jours(interventions, sur_le_terrain_ids, absences,
                        {d['equipe_id']: d['nom'] for d in detail if d['equipe_id']}, datees,
                        jours_pose, _en_conflit(conflits), equipes_dites, heritees)
    oppositions = {}
    partager_oppositions((), oppositions, getattr(company, 'pk', None))
    # Du plus urgent au moins urgent : l'ordre servi est l'ordre à afficher.
    a_deplacer = _poses_a_deplacer(
        [i for i in interventions if i.pk not in sur_le_terrain_ids],
        absences, jour, peut_planifier, heritees, datees, oppositions)
    a_regler = (
        _poses_du_jour_sans_equipe(planifiees, datees, equipes_dites, jour, peut_planifier)
        + lignes_des_conflits(conflits, donnees['_faits'], jour)
        + a_deplacer
        + _poses_a_confirmer(donnees['_a_confirmer'], planifiees, datees,
                             {x['installation_id'] for x in a_deplacer}
                             | {pk for pk, f in donnees['_faits'].items() if f.get('conflit')})
        + _securites_non_signees(company, user, ids, jour)
        + _a_regler(donnees, actifs, materiel, peut_commander, jour, oppositions))
    _retirer_les_gestes_refuses(a_regler, ids, user)
    return {
        'date': jour.isoformat(), 'jour_libelle': _libelle_jour(jour),
        'synthese': _public(donnees),
        # « Équipes sorties : N sur M » compte des ÉQUIPES, celles du Planning ; un
        # technicien seul, même sur site, reste dans ``detail`` et ``sur_le_terrain``.
        'equipes_sorties': {
            'sorties': sum(1 for d in equipes if d['statut'] in ('sur_site', 'en_route')),
            'total': len(equipes), 'detail': detail,
            'lecture_partielle': equipes_cachees or any(d['lecture_partielle'] for d in detail)},
        'a_regler': a_regler,
        # Deux unités pour « À régler » : la tuile compte des CHANTIERS
        # (``synthese.nb_a_regler``), le panneau liste des FAITS (ses lignes,
        # retards et clients sans nouvelle compris).
        'a_regler_chantiers': donnees['nb_a_regler'], 'a_regler_faits': len(a_regler),
        'sur_le_terrain': terrain,
        'meteo_a_risque': _meteo_a_risque(interventions, datees, user, jour), 'jours': jours,
    }


def _equipes_sorties(interventions, du_jour, company, user, heritees,
                     planifiees_du_jour=(), datees=None, mes_equipes=()):
    """``(détail, cachees)`` : les équipes (et techniciens seuls) du jour avec
    leur statut, puis ``cachees`` : la société a au moins une équipe active que
    ce compte ne voit pas. Une liste vide n'est alors pas « aucune équipe ».

    ``planifiees_du_jour`` : les interventions du jour lues par le Planning
    (``qui_sort``), équipes de ``user`` comprises. ``du_jour`` ne porte, pour
    un compte à portée réduite, que celles où il est le technicien DÉSIGNÉ :
    un équipier voyait son équipe « dispo » alors qu'elle était sortie. Seul
    le statut de l'équipe en est lu, et seulement pour une équipe visible.

    N3 — l'équipe est celle qui pose (``planning_semaine._qui_pose``), héritée
    du chantier comprise (``heritees``) : la même que « sur le terrain ».

    ``lecture_partielle`` — la règle du Planning (G1) : pour un compte borné,
    l'équipe d'un autre (hors ``mes_equipes``) n'est jamais dite sans chantier,
    il ne lit pas toute sa journée. Dit pour toute équipe d'un autre, occupée
    ou non : la réponse ne révèle pas qu'un chantier existe.

    Statut, heure (``depuis``) et mots (``etat_libelle``) : ``_journee``."""
    from core.scoping import visible_user_ids
    from .planning_semaine import _qui_pose
    par_equipe, seuls, comptes = {}, {}, visible_user_ids(user)
    connues = {i.pk for i in du_jour}
    d_equipe = [i for i in planifiees_du_jour
                if i.pk not in connues and _qui_pose(i, heritees)[0] is not None]
    for i in list(du_jour) + d_equipe:
        equipe, technicien = _qui_pose(i, heritees)
        if equipe is not None:
            par_equipe.setdefault(equipe.pk, []).append(i)
        elif technicien is not None:
            seuls.setdefault(technicien.pk, (technicien, []))[1].append(i)
    equipes = Equipe.objects.filter(company=company, actif=True).order_by('nom', 'pk')
    if comptes is not None:
        qui = [_qui_pose(i, heritees)[0] for i in interventions]
        qui += [heritees.get(c.pk, (None, None))[0] for lot in (datees or {}).values() for c in lot]
        visibles = {e.pk for e in qui if e is not None}
        actives = list(equipes.prefetch_related('membres'))
        equipes = [e for e in actives
                   if e.pk in visibles or any(m.pk == user.pk for m in e.membres.all())]
    else:
        actives = equipes = list(equipes)
    maintenant = _maintenant()
    detail = [{'equipe_id': e.pk, 'technicien_id': None, 'nom': e.nom,
               'initiale': initiale_equipe(e.nom),
               **_journee(par_equipe.get(e.pk, ()), maintenant), 'motif': None, 'jusquau': None,
               'lecture_partielle': comptes is not None and e.pk not in mes_equipes}
              for e in equipes]
    for tech_id, (tech, siennes) in sorted(seuls.items(), key=lambda kv: (_nom_technicien(kv[1][0]), kv[0])):
        nom = _nom_technicien(tech)
        detail.append({'equipe_id': None, 'technicien_id': tech_id, 'nom': nom,
                       'initiale': initiale_equipe(nom),
                       **_journee(siennes, maintenant, feminin=False),
                       'motif': None, 'jusquau': None,
                       'lecture_partielle': comptes is not None and tech_id not in comptes})
    return detail, len(actives) > len(equipes)


def _meteo_a_risque(interventions, datees, user, jour):
    """ACHT1901 — poses et travaux électriques des 7 jours dont la prévision
    EN CACHE dépasse un seuil (``weather``, règle unique) ; la lecture du
    Planning, aucun appel réseau. Sans prévision : aucune entrée. Bureau
    seulement (D-CHL5-2) : rien pour le rôle Technicien. Un travail terminé
    n'est plus « à revoir »."""
    from .planning_semaine import meteo_des_travaux, voit_la_meteo_a_risque
    if not voit_la_meteo_a_risque(user):
        return []
    risques, _connues = meteo_des_travaux(interventions, datees, jour)
    return [{'jour': r['jour'].isoformat(), 'ville': r['ville'],
             'installation_id': r['installation_id'], 'texte': r['texte'],
             'nature': r['nature'], 'causes': r['causes']} for r in risques]


def _absences_des_equipes(company, detail, jour):
    """ACHT1900 — ``{equipe_id: {jour: info}}`` des jours où toute l'équipe est
    absente, d'aujourd'hui à J+7, pour les équipes SERVIES à ce compte
    (``detail``) : la lecture du Planning, deux requêtes."""
    from .planning_semaine import lire_indisponibilites
    ids = [d['equipe_id'] for d in detail if d['equipe_id']]
    if not ids:
        return {}
    equipes = list(Equipe.objects.filter(company=company, id__in=ids).prefetch_related('membres'))
    _lignes, pleins = lire_indisponibilites(
        company, equipes, jour, jour + timedelta(days=FENETRE_JOURS))
    return pleins


def _en_conflit(conflits):
    """Les interventions prises dans un conflit (``_conflits_a_venir``) : la
    règle du Planning, tous types de travaux, équipe comme personne."""
    return {i.pk for _conflit, ivs in conflits for i in ivs}


def _absence(equipe, date, absences):
    """L'absence de toute l'``equipe`` à ``date`` (``_absences_des_equipes``),
    ``None`` sinon ou sans équipe."""
    return absences.get(equipe.pk, {}).get(date) if equipe is not None else None


def _a_deplacer(intervention, en_conflit, absences, heritees):
    """Une pose ou un travail électrique « à déplacer » : il est dans un
    conflit dit (``_en_conflit``, donc aussi contre une simple visite) ou son
    équipe est absente ce jour-là. Un travail déjà fini n'est plus à déplacer.
    N4 — son équipe = celle qui pose (``planning_semaine._qui_pose``), héritée
    du chantier comprise."""
    from .planning_semaine import _qui_pose
    i = intervention
    if not nature_exposee(i.type_intervention) or i.statut in _TERMINEES or _est_rentree(i):
        return False
    return (i.pk in en_conflit
            or _absence(_qui_pose(i, heritees)[0], i.date_prevue, absences) is not None)


def _poses_a_deplacer(interventions, absences, jour, peut_planifier, heritees, datees, oppositions):
    """Une ligne par chantier dont un travail des 7 jours est marqué « (à
    déplacer) » dans ``jours`` (même règle, ``_a_deplacer``) parce que son
    équipe est absente ce jour-là : le premier, avec la raison. Un travail en
    conflit a déjà sa ligne ``conflit`` : elle n'est pas répétée. Une pose
    datée sans intervention (``datees``) suit la même règle."""
    from apps.crm.selectors import partager_oppositions

    from .planning_semaine import _qui_pose
    from .whatsapp_client import refus_de_contact
    travaux = [(i.date_prevue, i.installation, i.get_type_intervention_display(),
                _qui_pose(i, heritees)[0])
               for i in interventions if _a_deplacer(i, (), absences, heritees)]
    travaux += [(d, c, Intervention.Type.POSE.label, heritees.get(c.pk, (None, None))[0])
                for d, chantiers in datees.items() for c in chantiers]
    partager_oppositions((t[1] for t in travaux), oppositions)  # ACHT1923
    lignes = {}
    for date, c, quoi, equipe in sorted(travaux, key=lambda t: t[0]):   # tri stable
        absence = _absence(equipe, date, absences)
        if c.pk in lignes or absence is None:
            continue
        lignes[c.pk] = {
            'genre': 'pose_a_deplacer', 'installation_id': c.pk, 'reference': c.reference,
            'titre': _titre(c),
            'detail': phrase_finie(
                f"{quoi} {_quand(date, jour)} à déplacer, {absence['phrase']}"),
            'bouton': (None if not peut_planifier else 'Replanifier' if refus_de_contact(c)
                       else 'Replanifier et prévenir'),
            'geste': 'replanifier_prevenir' if peut_planifier else None}
    return list(lignes.values())


def _poses_a_confirmer(a_confirmer, planifiees, datees, a_deplacer):
    """Une ligne par chantier posé dans les 7 jours dont le client n'a pas
    confirmé la date. La règle, la phrase et le geste sont ceux de la fiche
    (``prochaine_action``, clé ``confirmer_pose``, décidée par
    ``carte_chantier.etape_utile``) : un chantier à qui il manque l'acompte ou
    du matériel a cette étape-là d'abord, donc cette ligne-là. Une date à
    déplacer (``a_deplacer``, conflits compris) ne se fait pas confirmer. ``planifiees`` et
    ``datees`` (``qui_sort``) bornent aux 7 jours, sans requête."""
    dans_les_jours = {i.installation_id for i in planifiees if i.type_intervention == 'pose'}
    dans_les_jours |= {c.pk for chantiers in datees.values() for c in chantiers}
    return [{'genre': 'pose_a_confirmer', 'installation_id': c.pk, 'reference': c.reference,
             'titre': _titre(c), 'detail': action['detail'],
             'bouton': action['libelle'] if action['geste'] else None, 'geste': action['geste']}
            for c, action in a_confirmer
            if c.pk in dans_les_jours and c.pk not in a_deplacer]


def _quand(date, jour):
    """« aujourd'hui », « lundi » ; à J+7, même jour de semaine qu'aujourd'hui,
    la date entière : « jeudi 31 décembre »."""
    if date == jour:
        return "aujourd'hui"
    if (date - jour).days >= 7:
        return _libelle_jour(date).lower()
    return _JOURS[date.weekday()].lower()


def _equipes_dites(heritees):
    """S4 — ``{installation_id: nom}`` des chantiers qui ont une pose sans
    équipe ni technicien, ou une date de pose sans intervention : le nom de
    ``planning_semaine.equipes_heritees``, LA lecture de la carte et de la
    fiche. Une pose sans affectation prend ce nom partout dans « Aujourd'hui » ;
    chantier absent = « sans équipe ». Aucune requête."""
    return {pk: equipe.nom if equipe is not None else _nom_technicien(technicien)
            for pk, (equipe, technicien) in heritees.items()}


def _nom_de_l_equipe(intervention, equipes_dites):
    """Qui fait cette intervention : son équipe, à défaut son technicien ; une
    pose sans personne, l'équipe que la carte dit (``_equipes_dites``)."""
    i = intervention
    nom = i.equipe_ref.nom if i.equipe_ref_id else _nom_technicien(i.technicien)
    if nom is None and i.type_intervention == 'pose':
        return equipes_dites.get(i.installation_id)
    return nom


def _poses_du_jour_sans_equipe(planifiees, datees, equipes_dites, jour, peut_planifier):
    """Une pose AUJOURD'HUI sans personne pour la faire : la ligne la plus
    urgente d'« À régler ». « Sans équipe » = la carte et la fiche n'en disent
    aucune (``_equipes_dites``) : une deuxième journée non affectée d'une pose
    de l'Équipe A n'est pas « sans équipe ». Deux formes : la date seule
    (``datees``) et l'intervention de pose non affectée. Une ligne par
    chantier ; aucune si une autre pose du jour y a son équipe, ou si la pose
    est finie. Le bouton est réservé à qui planifie
    (``permissions.peut_modifier_la_fiche``)."""
    sans = {c.pk: c for c in datees.get(jour, ()) if equipes_dites.get(c.pk) is None}
    couverts = set()
    for i in planifiees:
        if i.date_prevue != jour or i.type_intervention != 'pose':
            continue
        if _nom_de_l_equipe(i, equipes_dites) is not None:
            couverts.add(i.installation_id)
        elif i.statut not in _TERMINEES and not _est_rentree(i):
            sans[i.installation_id] = i.installation
    return [{'genre': 'pose_sans_equipe', 'installation_id': pk, 'reference': c.reference,
             'titre': _titre(c), 'detail': "Pose aujourd'hui sans équipe.",
             'bouton': "Choisir l'équipe de pose" if peut_planifier else None,
             'geste': 'fixer_date_pose' if peut_planifier else None}
            for pk, c in sorted(sans.items()) if pk not in couverts]


def _securites_non_signees(company, user, ids, jour):
    """D-CHL5-76 — une ligne par chantier où une journée des 7 derniers jours,
    aujourd'hui compris, a été terminée (retour au dépôt noté) sans signature
    de la sécurité : la plus récente. Consignes jamais ouvertes = pas signées.
    La signature reste possible après coup : elle retire la ligne. Une requête,
    quel que soit le nombre de chantiers."""
    from .selectors_portee import interventions_du_compte
    finies = interventions_du_compte(
        Intervention.objects.filter(
            company=company, installation_id__in=ids, annulee=False,
            retour_depot_le__date__gte=jour - timedelta(days=FENETRE_JOURS),
            retour_depot_le__date__lte=jour).exclude(safety_signoff__signe=True),
        user).select_related('installation__client', 'installation__lead').order_by('-retour_depot_le', '-pk')
    lignes = {}
    for i in finies:
        fin = fin_de_l_arret(i)
        if fin is None or i.installation_id in lignes:
            continue
        date, c = timezone.localtime(fin).date(), i.installation
        quand = "d'aujourd'hui" if date == jour else f'du {date.day} {_MOIS[date.month - 1]}'
        lignes[c.pk] = {
            'genre': 'securite_non_signee', 'installation_id': c.pk, 'reference': c.reference,
            'titre': _titre(c), 'detail': f'Journée {quand} terminée, sécurité non signée.',
            'bouton': None, 'geste': None}
    return list(lignes.values())


def _conflits_a_venir(planifiees, jour):
    """Conflits du Planning, d'aujourd'hui à J+7 comme les autres lignes
    (un jour passé ne se règle plus) : ``[(identité, [interventions])]``, où
    l'identité a les clés et les valeurs de ``planning-semaine/``
    ``conflits[]`` (sans le remède, qui coûte des requêtes par conflit).

    Lignes et personnes : ``planning_semaine._cle_ligne`` et
    ``_conflits_de_personnes``, sans requête. Seul le regroupement par équipe
    (deux chantiers sur une ligne, un jour) est écrit dans le corps de
    ``planning_semaine()`` et n'est pas appelable : il est redit ici, et
    ``test_conflits_de_la_semaine_identiques_au_planning`` les tient égaux.

    S6 — la MÊME liste que le Planning, sans tri de plus ici : seule
    ``_conflits_de_personnes`` décide qu'un conflit de personne redit celui de
    son équipe."""
    from .planning_semaine import _cle_ligne, _conflits_de_personnes
    fin = jour + timedelta(days=FENETRE_JOURS)
    semaine = [i for i in planifiees if jour <= i.date_prevue <= fin]
    par_equipe = {}
    for i in semaine:
        cle = _cle_ligne(i)
        if isinstance(cle, int):   # ni « Sans équipe » ni un technicien seul
            par_equipe.setdefault((i.date_prevue, cle), []).append(i)
    conflits, deja = [], {}
    for (date, equipe_id), ivs in par_equipe.items():
        if len({i.installation_id for i in ivs}) >= 2:
            deja.setdefault(date, []).append({i.pk for i in ivs})
            conflits.append((date, equipe_id, ivs[0].equipe_ref.nom, 'equipe', [], ivs))
    conflits += [(date, None, ', '.join(qui), 'personne', qui, ivs)
                 for date, qui, ivs in _conflits_de_personnes(semaine, deja)]
    conflits.sort(key=lambda c: c[0])   # tri stable : l'équipe avant la personne
    return [({'date': date.isoformat(), 'equipe_id': equipe_id, 'equipe_nom': nom,
              'genre': genre, 'personnes': qui, 'cartes': [i.pk for i in ivs]}, ivs)
            for date, equipe_id, nom, genre, qui, ivs in conflits]


def conflit_id(conflit):
    """Identité stable d'un conflit, calculable à l'identique depuis une entrée
    de ``planning-semaine/`` ``conflits[]`` : ``<date>:equipe:<equipe_id>`` ;
    un conflit de personne ne porte aucun identifiant de personne, ce sont ses
    interventions qui le désignent : ``<date>:personne:<cartes triées, « - »>``."""
    qui = (conflit['equipe_id'] if conflit['genre'] == 'equipe'
           else '-'.join(str(pk) for pk in sorted(conflit['cartes'])))
    return f"{conflit['date']}:{conflit['genre']}:{qui}"


def _ligne_conflit(conflit, ivs, jour):
    """Ligne d'« À régler » d'un conflit : elle porte le chantier de la
    dernière intervention créée et nomme le ou les autres dans le détail ;
    ``installation_ids`` les donne tous, ``conflit_id`` l'identifie (l'écran
    n'a pas à lire une phrase pour savoir qu'un conflit est déjà dit)."""
    chantier = ivs[-1].installation
    autres = {i.installation_id: _titre(i.installation) for i in ivs
              if i.installation_id != chantier.pk}
    return {
        'genre': 'conflit', 'installation_id': chantier.pk, 'reference': chantier.reference,
        'titre': _titre(chantier),
        'detail': phrase_finie(phrase_du_conflit(
            ivs[-1].date_prevue, conflit['equipe_nom'], autres.values(), jour)),
        'bouton': 'Ouvrir le planning', 'geste': 'ouvrir_planning', 'conflit': conflit,
        'conflit_id': conflit_id(conflit),
        'installation_ids': list(dict.fromkeys(i.installation_id for i in ivs))}


def _etat_argent(chantier, tranches, faits, a_emettre=()):
    """ACHT1512 — ``{niveau, libelle}`` de l'argent dû, dans les mots de la
    carte (``phrase_du_fait``) : l'acompte pas reçu avant la pose, sinon la
    première tranche due, celle que la carte nomme."""
    fait = 'argent'
    if (tranches[0]['cle'].split('#')[0] == 'acompte' and not faits.get('acompte')
            and Installation.canonical_statut(chantier.statut) in statuts_avant_pose()):
        fait = 'acompte'
    niveau, libelle = phrase_du_fait(
        fait, chantier, {**faits, 'tranche_due': tranches[0]['libelle'],
                         'tranche_a_facturer': tranches[0]['cle'] in a_emettre})
    return {'niveau': niveau, 'libelle': libelle}


def _ligne_argent(chantier, tranches, faits=None, a_emettre=()):
    """ACHT1530 — UNE ligne par chantier, qui nomme chaque tranche due (jamais
    deux lignes du même chantier) ; montant dit seulement s'il est servi.
    ACHT1512 — ``etat`` redit l'argent dû avec les mots de la carte, sans
    montant ; ``faits`` : ceux de la carte (aucun pour un chantier clôturé).

    ``a_emettre`` : les clés dont la facture n'est pas émise (à créer ou en
    brouillon), lues par ``cles_a_emettre`` comme la carte. Ces tranches se
    disent « À facturer », les autres « À encaisser » ; ``cles_a_facturer``
    les nomme pour l'écran, qui regroupe les lignes."""
    from .fil_chantier import _en_dh
    dites = {}
    for t in sorted(tranches, key=lambda t: t['cle'] in a_emettre):
        dites.setdefault(geste_de_la_tranche(t['cle'] in a_emettre), []).append(
            t['libelle'] + (f" ({_en_dh(t['montant_ttc'])})" if t['montant_ttc'] is not None else ''))
    detail = ' '.join(
        phrase_finie(f"{geste[0].upper()}{geste[1:]} : {', '.join(noms)}")
        for geste, noms in dites.items())
    acompte_seul = [t['cle'].split('#')[0] for t in tranches] == ['acompte']
    return {
        'genre': 'a_encaisser', 'installation_id': chantier.pk, 'reference': chantier.reference,
        'titre': _titre(chantier), 'detail': detail,
        'etat': _etat_argent(chantier, tranches, faits or {}, a_emettre),
        'bouton': "Demander l'acompte" if acompte_seul else "Voir l'argent",
        'geste': 'demander_acompte' if acompte_seul else 'facturer_etape',
        'nb_tranches': len(tranches), 'total_ttc': _total_servi(tranches),
        'cles_a_facturer': [t['cle'] for t in tranches if t['cle'] in a_emettre]}


def _a_regler(donnees, actifs, materiel, peut_commander, jour, oppositions=None):
    """Retards, manques de matériel, réceptions à fixer, tranches à encaisser
    et clients sans nouvelle.

    Lot 2, cohérence 4 — un manque de matériel est TOUJOURS dit (Riad Fassi
    disparaissait pour qui n'a pas ``achats_commander``) : seul le bouton
    « Commander les manques » reste réservé à ce droit. Le conflit d'équipe
    a SA ligne (``lignes_des_conflits``) : il n'est pas redit ici.

    ACHT1904 — une ligne par FAIT : un chantier en retard dont le client est
    aussi sans nouvelle a ses deux lignes, le retard d'abord.

    ACHT1512 — le manque et l'argent dû se disent avec les mots de la carte
    (``carte_chantier.phrase_du_fait``), depuis les faits déjà lus.

    Chaque chantier de ``nb_a_regler`` (``donnees['_a_regler']``) a sa ligne
    « conflit » ou UNE ligne dont ``etat`` est celui de sa carte : l'acompte à encaisser
    (``a_encaisser``), sinon le manque, sinon ``acompte_attendu`` (acompte
    attendu sans tranche servie : pas d'échéancier, ou pas le droit aux
    ventes). Aucune limite de longueur.

    Client opposé au contact : le fait reste dit, jamais le geste de lui
    écrire (« Replanifier » sans « et prévenir » ; aucun « Donner des
    nouvelles »)."""
    from apps.crm.selectors import partager_oppositions

    from .whatsapp_client import refus_de_contact
    a_regler = []
    faits = donnees.get('_faits', {})
    dus = donnees.get('_argent', ())
    a_emettre = cles_a_emettre([c for c, _tranches in dus])
    argent = [_ligne_argent(c, tranches, faits.get(c.pk), a_emettre.get(c.devis_id, ()))
              for c, tranches in dus]
    dits = {x['installation_id'] for x in argent if x['etat']['niveau'] == 'a_regler'}
    a_dire = {c.pk: (c, etat) for c, etat in a_dire_hors_conflit(
        donnees.get('_a_regler', ()), faits) if c.pk not in dits}
    par_pk = {c.pk: c for c in actifs}
    partager_oppositions(actifs, oppositions)  # ACHT1923
    for r in donnees['retards']:
        n = r['jours_retard']
        a_regler.append({
            'genre': 'retard', 'installation_id': r['installation_id'], 'reference': r['reference'],
            'titre': _titre(par_pk[r['installation_id']]),
            'detail': f"En retard de {n} jour{'s' if n > 1 else ''}.",
            'bouton': ('Replanifier' if refus_de_contact(par_pk[r['installation_id']])
                       else 'Replanifier et prévenir'),
            'geste': 'replanifier_prevenir'})
    for c in donnees['_manquants']:
        _c, etat = a_dire.pop(c.pk, (c, None))
        # La carte dit l'acompte d'abord, le manque ensuite : la même phrase.
        acompte_dabord = (etat and not faits.get(c.pk, {}).get('acompte')
                          and Installation.canonical_statut(c.statut) in statuts_avant_pose())
        _niveau, phrase = phrase_du_fait(
            'acompte' if acompte_dabord else 'manque', c,
            {**faits.get(c.pk, {}), 'manques': materiel[c.pk]['manques'],
             'commande_prete': materiel[c.pk].get('commande_prete', False)})
        bouton, geste = (('Envoyer la commande', 'envoyer_commande')
                         if materiel[c.pk].get('commande_prete')
                         else ('Commander les manques', 'commander_manques'))
        a_regler.append({
            'genre': 'manque', 'installation_id': c.pk, 'reference': c.reference,
            'titre': _titre(c),
            'detail': phrase_finie(phrase),
            'bouton': bouton if peut_commander else None,
            'geste': geste if peut_commander else None,
            **({'etat': etat} if etat else {})})
    demander = donnees.get('_voit_montants')
    for c, etat in a_dire.values():
        a_regler.append({
            'genre': 'acompte_attendu', 'installation_id': c.pk, 'reference': c.reference,
            'titre': _titre(c), 'detail': phrase_finie(etat['libelle']), 'etat': etat,
            'bouton': "Demander l'acompte" if demander else None,
            'geste': 'demander_acompte' if demander else None})
    for c in actifs:
        if Installation.canonical_statut(c.statut) == Installation.Statut.INSTALLE and not c.date_reception:
            # ACHT1512, S1, N9 — l'étape, la phrase et le niveau de la carte et
            # de la fiche : une étape « tout va bien » (mise en service datée)
            # n'est pas à régler, elle n'a pas de ligne.
            _cle, niveau, phrase = etape_utile(c, {'jour': jour, **faits.get(c.pk, {}), 'conflit': None})
            if niveau == 'tout_va_bien':
                continue
            a_regler.append({
                'genre': 'reception', 'installation_id': c.pk, 'reference': c.reference,
                'titre': _titre(c), 'detail': phrase_finie(phrase),
                'bouton': 'Fixer la réception', 'geste': 'fixer_reception'})
    a_regler += argent
    # ACHT1904 — client sans nouvelle : en dernier, donc après le retard du
    # même chantier s'il en a un (deux faits, deux gestes).
    for s in donnees.get('clients_sans_nouvelle', {}).get('chantiers', ()):
        c = par_pk.get(s['installation_id'])
        if c is None:
            continue
        joignable = refus_de_contact(c) is None
        a_regler.append({
            'genre': 'client_sans_nouvelle', 'installation_id': c.pk, 'reference': c.reference,
            'titre': _titre(c), 'detail': f"Client sans nouvelle depuis {s['jours']} jours.",
            'bouton': 'Donner des nouvelles' if joignable else None,
            'geste': 'donner_nouvelles' if joignable else None})
    return a_regler


def _reste_a_faire(checklist):
    """« 5 points à faire » : ce qui reste de la check-list de « Ma journée »
    ({faits, total}) ; ``None`` sans check-list ou quand tout est fait."""
    reste = checklist['total'] - checklist['faits'] if checklist else 0
    if reste <= 0:
        return None
    return f"{reste} point{'s' if reste > 1 else ''} à faire"


def _sur_le_terrain(company, du_jour, equipes_dites, heritees):
    """Lignes « sur le terrain » du jour et ids des interventions concernées.

    Lot 2, cohérence 5 — « jour N sur M » (règle C4 ``jour_sur_total``),
    check-list, photos et séries = ceux de « Ma journée » pour la même
    intervention : ``journee_terrain.calculer_arrets``, un appel en lot
    (nombre de requêtes constant, jamais une requête par carte).

    ``depuis`` : l'heure du dernier fait réel (``_fait_reel`` : départ,
    arrivée, retour), ``None`` si elle n'a pas été notée.
    ``arrivee_prevue`` = début de la fenêtre promise au client
    (``fenetre_debut``), seulement tant qu'elle est à venir et que personne
    n'est arrivé ; passée sans arrivée, ``etat_libelle`` le dit. ``client_prevenu_a`` reste ``None`` : aucun envoi
    « nous arrivons » n'est horodaté en base (le rappel de la veille et la
    confirmation du RDV disent autre chose), rien n'est supposé."""
    from .journee_terrain import calculer_arrets
    from .planning_semaine import _qui_pose
    retenues = [(i, _statut_terrain(i) or _pas_parti(i)) for i in du_jour]
    retenues = [(i, s) for i, s in retenues if s is not None]
    arrets = calculer_arrets(company, [i for i, _s in retenues])
    maintenant = _maintenant()
    terrain, sur_le_terrain_ids = [], set()
    for i, statut in retenues:
        if statut != 'rentre':  # une rentrée reste aussi listée dans « jours »
            sur_le_terrain_ids.add(i.pk)
        e = _qui_pose(i, heritees)[0]
        nom = _nom_de_l_equipe(i, equipes_dites)
        etat = _journee([i], maintenant, feminin=e is not None)
        attendue = statut in ('en_route', 'pas_parti') and not _attente_passee(i, maintenant)
        arret = arrets[i.pk]
        jour_pose = arret['jour_chantier'] or {}
        series = arret['series']
        terrain.append({
            'equipe': nom, 'initiale': initiale_equipe(nom),
            'nb_poseurs': len(e.membres.all()) if e else None,
            'installation_id': i.installation_id, 'chantier': _titre(i.installation),
            'libelle': i.get_type_intervention_display(),
            'jour': jour_pose.get('n'), 'jours_total': jour_pose.get('total'),
            'statut': statut,
            'depuis': etat['depuis'], 'etat_libelle': etat['etat_libelle'],
            'arrivee_prevue': (i.fenetre_debut.strftime('%H:%M')
                               if attendue and i.fenetre_debut else None),
            'client_prevenu_a': None, 'a_faire': _reste_a_faire(arret['checklist']),
            'checklist': arret['checklist'], 'photos': arret['bilan_du_jour']['photos'],
            'series': ({'releves': series['faits'], 'attendues': series['total']}
                       if series['total'] else None)})
    return terrain, sur_le_terrain_ids


def _ligne_de_pose(intervention, jours_pose):
    """``libelle``, ``jour_rang`` et ``jour_total`` d'une intervention des 7
    jours. Règle unique ``jour_sur_total`` ; pose de plusieurs jours : « Usine
    Atlas Plast, jour 3 » dès le deuxième jour (le premier garde le type, comme
    la maquette). Un seul jour ou hors pose : rang et total ``None``."""
    rang = jour_sur_total(intervention, jours_pose)
    if rang is None or rang['total'] <= 1:
        rang = {'n': None, 'total': None}
    quoi = f"jour {rang['n']}" if (rang['n'] or 0) > 1 else intervention.get_type_intervention_display()
    chantier = intervention.installation
    return {'libelle': f'{_client(chantier) or chantier.reference}, {quoi}',
            'jour_rang': rang['n'], 'jour_total': rang['total']}


def _sept_jours(interventions, sur_le_terrain_ids, absences=None, noms_equipes=None,
                datees=None, jours_pose=None, en_conflit=(), equipes_dites=None,
                heritees=None):
    """Les 7 prochains jours : aujourd'hui (hors « sur le terrain ») à J+7.

    ACHT1900 — une équipe entièrement absente un jour y a SA ligne (« Équipe
    Youssef en congé », ``installation_id`` ``null``), après les chantiers du
    jour ; une pose ou un travail électrique prévu ce jour-là pour cette équipe
    est « à déplacer », comme un travail en conflit (``en_conflit``)."""
    absences, noms_equipes = absences or {}, noms_equipes or {}
    equipes_dites, heritees = equipes_dites or {}, heritees or {}
    # Pose datée sans intervention : sa ligne, avec l'équipe que la carte dit
    # (``None`` : « équipe à choisir »).
    sans_intervention = {
        d: [{'libelle': f'{_client(c) or c.reference}, {Intervention.Type.POSE.label}',
             'installation_id': c.pk, 'equipe': equipes_dites.get(c.pk),
             'a_deplacer': _absence(
                 heritees.get(c.pk, (None, None))[0], d, absences) is not None,
             'jour_rang': None, 'jour_total': None} for c in chantiers]
        for d, chantiers in (datees or {}).items()}
    lignes_par_jour = {}
    for i in interventions:
        if i.pk not in sur_le_terrain_ids:
            lignes_par_jour.setdefault(i.date_prevue, []).append(i)
    absents_par_jour = {}
    for equipe_id in sorted(absences, key=lambda e: (noms_equipes.get(e, ''), e)):
        for d, info in absences[equipe_id].items():
            absents_par_jour.setdefault(d, []).append({
                'libelle': info['phrase'], 'installation_id': None,
                'equipe': noms_equipes.get(equipe_id), 'a_deplacer': False,
                'jour_rang': None, 'jour_total': None})
    jours = []
    for d in sorted(set(lignes_par_jour) | set(absents_par_jour) | set(sans_intervention)):
        jours.append({'date': d.isoformat(), 'lignes': [{
            **_ligne_de_pose(i, jours_pose or {}),
            'installation_id': i.installation_id,
            'equipe': _nom_de_l_equipe(i, equipes_dites),
            'a_deplacer': _a_deplacer(i, en_conflit, absences, heritees),
        } for i in lignes_par_jour.get(d, [])] + sans_intervention.get(d, [])
            + absents_par_jour.get(d, [])})
    return jours


_TERMINEES = ('terminee', 'validee')
_RANG_TERRAIN = {'terminee': 1, 'rentre': 2, 'en_route': 3, 'sur_site': 4}


def _maintenant():
    """L'heure locale, naïve, comparable à ``date_prevue`` + ``fenetre_debut``."""
    return maintenant_local().replace(tzinfo=None)


def _fait_reel(intervention):
    """``(statut, instant)`` : le DERNIER fait réel d'une intervention du jour,
    ``(None, None)`` si rien n'est encore arrivé. ``instant`` est ``None``
    quand l'heure n'a pas été notée (la fin du travail n'est pas horodatée) :
    jamais une heure prévue à la place."""
    statut = _statut_terrain(intervention)
    if statut == 'sur_site':
        return statut, _sorties_du_jour(intervention)[1]
    if statut == 'en_route':
        return statut, _sorties_du_jour(intervention)[0]
    if statut == 'rentre' or _est_rentree(intervention):
        return 'rentre', intervention.retour_depot_le
    if intervention.statut in _TERMINEES:
        return 'terminee', None
    return None, None


def _attente_passee(intervention, maintenant):
    debut = intervention.fenetre_debut
    return debut is not None and datetime.combine(intervention.date_prevue, debut) < maintenant


def _attendue(interventions, maintenant):
    """« attendue à 14:00 » tant que l'heure est à venir ; « attendue à 09:00,
    pas d'arrivée notée » une fois passée ; ``None`` sans heure promise."""
    promises = sorted((i for i in interventions if i.fenetre_debut), key=lambda i: i.fenetre_debut)
    if not promises:
        return None
    suite = ", pas d'arrivée notée" if _attente_passee(promises[0], maintenant) else ''
    return f"attendue à {promises[0].fenetre_debut.strftime('%H:%M')}{suite}"


def _journee(interventions, maintenant, feminin=True):
    """``{statut, depuis, etat_libelle}`` d'une équipe (ou d'un technicien seul,
    ``feminin=False``) pour ses interventions du jour : son DERNIER fait réel.

    ``en_route`` / ``sur_site`` (sortie), ``rentre`` / ``terminee`` (journée
    faite), ``dispo`` : rien de commencé, ou rentrée avec un autre chantier
    encore à faire (``etat_libelle`` dit les deux). Une heure prévue n'est dite
    que comme telle ; ``etat_libelle`` est ``None`` quand rien n'est su."""
    faits = [(*_fait_reel(i), i) for i in interventions]
    reels = [f for f in faits if f[0]]
    attente = _attendue([i for st, _quand_, i in faits if not st], maintenant)
    statut, instant, phrases = 'dispo', None, [attente]
    if reels:
        horodates = all(f[1] for f in reels)
        statut, instant, derniere = max(
            reels, key=lambda f: f[1] if horodates else _RANG_TERRAIN[f[0]])
        heure = timezone.localtime(instant).strftime('%H:%M') if instant else None
        depuis = f' depuis {heure}' if heure else ''
        if statut == 'sur_site':
            phrases = [f'sur site{depuis}']
        elif statut == 'en_route':
            phrases = [f'en route{depuis}', _attendue([derniere], maintenant)]
        else:
            fait = 'travail terminé' if statut == 'terminee' else (
                f"{'rentrée' if feminin else 'rentré'}{f' à {heure}' if heure else ''}")
            phrases = [fait, attente]
            if len(reels) < len(faits):  # un autre chantier l'attend encore
                statut, instant = 'dispo', None
    libelle = ', '.join(p for p in phrases if p) or None
    if libelle and not feminin:
        libelle = libelle.replace('attendue à', 'attendu à')
    return {'statut': statut, 'etat_libelle': libelle,
            'depuis': timezone.localtime(instant).strftime('%H:%M') if instant else None}


def _est_rentree(intervention):
    """La journée de cette intervention est finie : même état que celui servi au
    technicien (``fin_de_l_arret``), jamais déduit de l'ordre des heures."""
    return fin_de_l_arret(intervention) is not None


def _sorties_du_jour(intervention):
    """``(départ, arrivée)`` de la journée en cours : sur une intervention
    reportée après un retour, une heure d'avant ce retour ne compte plus."""
    retour = None if _est_rentree(intervention) else intervention.retour_depot_le
    return tuple(None if x and retour and x <= retour else x
                 for x in (intervention.depart_depot_le, intervention.arrivee_site_le))


def _statut_terrain(intervention):
    """``sur_site`` / ``en_route`` / ``rentre`` / ``None`` : le statut, à défaut les
    horodatages réels (le check-in en ligne pose ``arrivee_site_le`` sans
    changer le statut ; le départ dépôt pose ``depart_depot_le``).
    Rejeu N5 — un retour au dépôt noté clôt la journée de terrain, même daté
    avant l'arrivée (horloges décalées) : l'équipe n'est plus sortie. Reportée
    ensuite, l'intervention attend un nouveau départ. ACHT1444 —
    arrivée puis retour sur une intervention non terminée : ``rentre``
    (« Rentré au dépôt »), jamais « Pas de chantier aujourd'hui »."""
    if _est_rentree(intervention):
        if intervention.arrivee_site_le and intervention.statut not in _TERMINEES:
            return 'rentre'
        return None
    depart, arrivee = _sorties_du_jour(intervention)
    if intervention.retour_depot_le and not (depart or arrivee):
        return None
    if intervention.statut in ('sur_site', 'en_route'):
        return intervention.statut
    if intervention.statut in _TERMINEES:
        return None
    if arrivee:
        return 'sur_site'
    if depart:
        return 'en_route'
    return None


def _pas_parti(intervention):
    """Rejeu direct 4 F1 — ``pas_parti`` : intervention du jour ni partie,
    ni terminée, ni close par un retour au dépôt (a_preparer / prete). Elle
    est montrée « sur le terrain aujourd'hui » avec son chantier, sans
    compter dans les équipes sorties ; ``None`` sinon."""
    if intervention.statut in _TERMINEES or _est_rentree(intervention):
        return None
    return 'pas_parti'


def _nom_technicien(user):
    """Nom affiché du technicien d'une intervention sans équipe, ``None``
    sans technicien (jamais un nom inventé)."""
    if user is None:
        return None
    return nom_personne(user)  # ACHT1503


def _pks_clotures(queryset):
    return queryset.prefetch_related(None).filter(
        annule=False, statut=Installation.Statut.CLOTURE).values_list('pk', flat=True)


def _titre(chantier):
    nom, ville = _client(chantier), chantier.site_ville
    return ' — '.join(x for x in (nom, ville) if x) or chantier.reference
