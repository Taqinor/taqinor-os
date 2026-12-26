"""« Aujourd'hui » : ce qui concerne les chantiers (L5 Stock). Lecture seule.

À charger et sorties sans chargement se lisent dans la lecture « Matériel »
des chantiers (``installations.materiel_chantiers``), déjà bornée au compte :
aucun manque n'est recalculé ici.
"""
from datetime import timedelta
from functools import cache

from apps.installations.date_de_pose import equipe_de_pose, poses_retenues
from apps.installations.materiel_chantiers import STATUTS_A_VENIR, a_charger_de_deux_journees
from core.dates import aujourd_hui_local

from .lieux import lieu_servi
from .selectors_journal import chantiers_de_la_societe, chantiers_lus_si_borne, chantiers_servis

PLAFOND_A_RENDRE = 20


def equipes_de_pose(chantiers, poses=None):
    """``{pk: nom de l'équipe de pose | None}``."""
    poses = poses_retenues(chantiers) if poses is None else poses
    return {pk: equipe_de_pose(pose) for pk, pose in poses.items()}


def lecture_des_sorties(user):
    """``lire() -> (sorties de demain, du jour, passées)``, telles que « Matériel »
    les sert : une seule lecture pour « à charger » et « sans chargement ».
    ``lire.blocs()`` : leurs chantiers tels qu'ils sont servis, lus une fois."""
    @cache
    def lire():
        qs = chantiers_de_la_societe(user.company)
        return tuple(bloc['equipes'] for bloc in a_charger_de_deux_journees(qs, user, aujourd_hui_local()))

    @cache
    def blocs():
        return chantiers_servis({r['installation_id']: r['installation']
                                 for liste in lire() for r in liste}.values())
    lire.blocs = blocs
    return lire


def _preparations(company, ids):
    """``({(chantier, produit)} prêts, {chantier: qui a commencé},
    {(chantier, article, camionnette)} chargés)``."""
    from .models import GesteStock, LigneGeste, PreparationChargement
    from apps.installations.nom_client import nom_personne
    prets, commence, chargees = set(), {}, set()
    for p in (PreparationChargement.objects.filter(company=company, installation_id__in=ids)
              .select_related('par').order_by('created_at', 'pk')):
        prets.add((p.installation_id, p.produit_id))
        commence.setdefault(p.installation_id, nom_personne(p.par))
    for li in (LigneGeste.objects.filter(
            geste__company=company, geste__installation_id__in=ids, geste__type=GesteStock.Type.CHARGEMENT,
            geste__annule_par__isnull=True, geste__annulation_de__isnull=True)
            .select_related('geste__created_by').order_by('geste__created_at', 'geste__pk', 'pk')):
        geste = li.geste
        chargees.add((geste.installation_id, li.produit_id, geste.destination_id))
        commence.setdefault(geste.installation_id, nom_personne(geste.created_by))
    return prets, commence, chargees


def _commandes_des_manques(company, ids):
    """``{produit_id: (« envoyee » | « brouillon », date d'arrivée | None)}``."""
    from .models import BonCommandeFournisseur as Bon, LigneBonCommandeFournisseur
    etats = {}
    for pid, statut, confirmee, prevue, voulu, recu in LigneBonCommandeFournisseur.objects.filter(
            bon_commande__company=company, produit_id__in=ids,
            bon_commande__statut__in=(Bon.Statut.ENVOYE, Bon.Statut.BROUILLON),
    ).values_list('produit_id', 'bon_commande__statut', 'bon_commande__date_confirmee_fournisseur',
                  'bon_commande__date_livraison_prevue', 'quantite', 'quantite_recue'):
        if voulu <= recu:
            continue
        if statut != Bon.Statut.ENVOYE:
            etats.setdefault(pid, ('brouillon', None))
            continue
        date = confirmee or prevue
        avant = etats.get(pid)
        if avant and avant[0] == 'envoyee' and avant[1] and (not date or avant[1] < date):
            date = avant[1]
        etats[pid] = ('envoyee', date)
    return etats


def _delais_des_manques(company, ids):
    """``{produit_id: délai en jours}`` du fournisseur le moins cher."""
    from .models import PrixFournisseur
    from .selectors_fournisseur import tarif_proposable
    delais = {}
    for pid, delai in (PrixFournisseur.objects.filter(
            tarif_proposable(), produit__company=company, produit_id__in=ids, prix_achat__gt=0)
            .order_by('produit_id', 'prix_achat', 'pk')
            .values_list('produit_id', 'delai_livraison_jours')):
        delais.setdefault(pid, delai)
    return delais


def _completer_les_manques(company, manques):
    """Commande, arrivée et « au plus tôt » de chaque article manquant."""
    ids = [m['produit_id'] for m in manques if m['produit_id']]
    etats, delais = _commandes_des_manques(company, ids), _delais_des_manques(company, ids)
    for m in manques:
        commande, arrivee = etats.get(m['produit_id'], ('non', None))
        delai = delais.get(m['produit_id'])
        m['commande'] = commande
        m['arrivee_prevue'] = arrivee.isoformat() if arrivee else None
        m['au_plus_tot'] = ((aujourd_hui_local() + timedelta(days=delai)).isoformat()
                            if commande == 'non' and delai is not None else None)


def _rangees_a_charger(sorties):
    """``[(jour, sortie)]`` qui emportent quelque chose : le retard, puis
    aujourd'hui, puis demain. Un chantier n'est dit qu'à son jour le plus proche
    du retard."""
    demain, du_jour, passees = sorties
    rangees, dits = [], set()
    for jour, liste in (('en_retard', passees), ('aujourdhui', du_jour), ('demain', demain)):
        du_groupe = [(jour, r) for r in liste if r['lignes'] and r['installation_id'] not in dits]
        dits.update(r['installation_id'] for _j, r in du_groupe)
        rangees += du_groupe
    return rangees


def _poses_dites(company, ids):
    """Les chantiers dont la pose a déjà sorti un article d'une camionnette."""
    from .models import ContexteMouvement, MouvementStock
    return set(ContexteMouvement.objects.filter(
        company=company, installation_id__in=ids, emplacement__profil__est_camionnette=True,
        mouvement__type_mouvement=MouvementStock.TypeMouvement.SORTIE,
        annulation_de__isnull=True, mouvement__contexte_annulation__isnull=True,
    ).values_list('installation_id', flat=True))


def _restant_a_charger(company, rangees, chargees):
    """Les rangées réduites à ce qui n'est pas dans une camionnette (aucune
    ligne = tout est chargé). Sortent : le retard entièrement chargé, et le
    retard dont la pose est dite.
    ``chargees`` = ``{(chantier, article, camionnette)}`` des chargements."""
    from .camionnettes_chargees import portages
    portes = portages(company, {p for _c, p, _l in chargees}, {lieu for _c, _p, lieu in chargees})
    charge = {}
    for (produit, _lieu), portage in portes.items():
        for chantier, quantite in portage.par_chantier().items():
            charge[chantier, produit] = charge.get((chantier, produit), 0) + quantite
    # Une pose ne se dit que sur un chargement.
    dites = _poses_dites(company, {r['installation_id'] for jour, r in rangees if jour == 'en_retard'}
                         & {chantier for chantier, _p, _l in chargees})
    servies = []
    for jour, r in rangees:
        pk = r['installation_id']
        if jour == 'en_retard' and pk in dites:
            continue
        deja, lignes = dict(charge), []
        for li in r['lignes']:
            pris = min(li['quantite'], deja.get((pk, li['produit_id']), 0))
            deja[pk, li['produit_id']] = deja.get((pk, li['produit_id']), 0) - pris
            if li['quantite'] > pris:
                lignes.append({**li, 'quantite': li['quantite'] - pris})
        if lignes or jour != 'en_retard':
            servies.append((jour, {**r, 'lignes': lignes}))
    return servies


def a_charger(user, sorties):
    """Ce qui reste à charger : une ligne par équipe et chantier, avec son
    ``jour`` (``en_retard``, ``aujourdhui``, ``demain``)."""
    company = user.company
    rangees = _rangees_a_charger(sorties())
    prets, commence, chargees = _preparations(company, [r['installation_id'] for _j, r in rangees])
    rangees = _restant_a_charger(company, rangees, chargees)
    blocs = sorties.blocs()
    servis, manques = [], []
    for jour, r in rangees:
        pk = r['installation_id']
        manque = [{'produit_id': li['produit_id'], 'nom': li['designation'],
                   'quantite': li['quantite'], 'unite': li['unite']}
                  for li in r['lignes'] if li['etat'] == 'manquant']
        manques.extend(manque)
        servis.append({
            'installation': blocs[pk], 'jour': jour, 'equipe': r['equipe'],
            'articles_total': len(r['lignes']),
            'articles_prets': sum(1 for li in r['lignes'] if (pk, li['produit_id']) in prets),
            'commence_par': commence.get(pk), 'charge': not r['lignes'], 'manque': manque})
    _completer_les_manques(company, manques)
    return servis


def sans_chargement(user, sorties):
    """Les sorties du jour du compte qui n'ont rien à charger."""
    rangees = [r for r in sorties()[1] if not r['lignes']]
    blocs = sorties.blocs()
    return [{'installation_id': r['installation_id'], 'nom': blocs[r['installation_id']]['nom'],
             'ville': blocs[r['installation_id']]['ville'], 'equipe': r['equipe'],
             'genre': r['type_libelle']} for r in rangees]


def _chantiers_a_rendre(user):
    """``(chantiers, {pk: camionnette})`` : les chantiers chargés dont la pose
    est faite ou commencée (20 au plus, le chargement le plus récent d'abord)."""
    from .models import GesteStock
    gestes = GesteStock.objects.filter(
        company=user.company, type=GesteStock.Type.CHARGEMENT, installation__company=user.company,
        annule_par__isnull=True, annulation_de__isnull=True)
    bornes = chantiers_lus_si_borne(user)
    if bornes is not None:
        gestes = gestes.filter(installation_id__in=bornes.values('pk'))
    gestes = list(gestes.select_related(
        'installation__client', 'installation__devis', 'destination__profil__equipe'
    ).order_by('-created_at', '-pk'))
    chantiers = {g.installation_id: g.installation for g in gestes}
    return ([c for c in chantiers.values()
             if c.canonical_statut(c.statut) not in STATUTS_A_VENIR][:PLAFOND_A_RENDRE],
            {g.destination_id: g.destination for g in gestes})


def a_rendre(user):
    """Ce qui est encore dans une camionnette pour un chantier commencé."""
    from .bilan_chantier import restes_charges
    from .models import Produit
    company = user.company
    chantiers, lieux = _chantiers_a_rendre(user)
    restes = restes_charges(company, chantiers)
    produits = Produit.objects.filter(
        company=company, pk__in={p for r in restes.values() for p, _l in r}).in_bulk()
    poses = poses_retenues(chantiers)
    blocs, equipes = chantiers_servis(chantiers, poses), equipes_de_pose(chantiers, poses)
    servis = []
    for c in chantiers:
        for lieu_id in sorted({lieu for _p, lieu in restes[c.pk] if lieu in lieux}):
            lieu = lieux[lieu_id]
            equipe = getattr(getattr(lieu, 'profil', None), 'equipe', None)
            servis.append({
                'installation_id': c.pk, 'nom': blocs[c.pk]['nom'], 'emplacement': lieu_servi(lieu),
                'equipe': equipe.nom if equipe else equipes[c.pk],
                'articles': [{'produit_id': pid, 'nom': produits[pid].nom, 'quantite': q,
                              'unite': produits[pid].unite_stock or 'u'}
                             for (pid, lid), q in sorted(restes[c.pk].items()) if lid == lieu_id]})
    return servis
