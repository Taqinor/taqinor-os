"""« Aujourd'hui » : ce qui concerne les chantiers (L5 Stock). Lecture seule.

À charger et sorties sans chargement se lisent dans la lecture « Matériel »
des chantiers (``installations.materiel_chantiers``), déjà bornée au compte :
aucun manque n'est recalculé ici.
"""
from datetime import timedelta
from functools import cache

from apps.installations.date_de_pose import equipe_de_pose, poses_retenues
from apps.installations.materiel_chantiers import STATUTS_A_VENIR, _nomenclature, a_charger_de_deux_journees
from core.dates import aujourd_hui_local

from .lieux import lieu_servi
from .selectors_journal import chantiers_de_la_societe, chantiers_lus_si_borne, chantiers_servis

PLAFOND_A_RENDRE = 20


def _chantiers_par_pk(company, ids):
    return {c.pk: c for c in chantiers_de_la_societe(company).filter(pk__in=ids)
            .select_related('client', 'devis')}


def equipes_de_pose(chantiers, poses=None):
    """``{pk: nom de l'équipe de pose | None}``."""
    poses = poses_retenues(chantiers) if poses is None else poses
    return {pk: equipe_de_pose(pose) for pk, pose in poses.items()}


def lecture_des_sorties(user):
    """``lire() -> (sorties de demain, sorties du jour)``, telles que « Matériel »
    les sert : une seule lecture pour « à charger » et « sans chargement »."""
    @cache
    def lire():
        qs = chantiers_de_la_societe(user.company)
        return tuple(bloc['equipes'] for bloc in a_charger_de_deux_journees(qs, user, aujourd_hui_local()))
    return lire


def _preparations(company, ids):
    """``({(chantier, produit)} prêts, {chantier: qui a commencé})``."""
    from .models import GesteStock, PreparationChargement
    from apps.installations.nom_client import nom_personne
    prets, commence = set(), {}
    for p in (PreparationChargement.objects.filter(company=company, installation_id__in=ids)
              .select_related('par').order_by('created_at', 'pk')):
        prets.add((p.installation_id, p.produit_id))
        commence.setdefault(p.installation_id, nom_personne(p.par))
    charges = set()
    for g in (GesteStock.objects.filter(
            company=company, installation_id__in=ids, type=GesteStock.Type.CHARGEMENT,
            annule_par__isnull=True, annulation_de__isnull=True)
            .select_related('created_by').order_by('created_at', 'pk')):
        charges.add(g.installation_id)
        commence.setdefault(g.installation_id, nom_personne(g.created_by))
    return prets, commence, charges


def _produits_par_designation(company, chantier):
    """``{désignation: produit_id}`` d'un chantier : sa nomenclature."""
    return {li['designation']: li['produit_id'] for li in _nomenclature(chantier) if li['produit_id']}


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


def a_charger(user, sorties):
    """Les chargements de demain : une ligne par équipe et chantier qui emporte
    quelque chose."""
    company = user.company
    rangees = [r for r in sorties()[0] if r['lignes']]
    chantiers = _chantiers_par_pk(company, [r['installation_id'] for r in rangees])
    blocs = chantiers_servis(chantiers.values())
    prets, commence, charges = _preparations(company, list(chantiers))
    servis, manques = [], []
    for r in rangees:
        pk = r['installation_id']
        ids = _produits_par_designation(company, chantiers[pk])
        manque = [{'produit_id': ids.get(li['designation']), 'nom': li['designation'],
                   'quantite': li['quantite'], 'unite': li['unite']}
                  for li in r['lignes'] if li['etat'] == 'manquant']
        manques.extend(manque)
        servis.append({
            'installation': blocs[pk], 'equipe': r['equipe'], 'articles_total': len(r['lignes']),
            'articles_prets': sum(1 for li in r['lignes'] if (pk, ids.get(li['designation'])) in prets),
            'commence_par': commence.get(pk), 'charge': pk in charges, 'manque': manque})
    _completer_les_manques(company, manques)
    return servis


def sans_chargement(user, sorties):
    """Les sorties du jour du compte qui n'ont rien à charger."""
    rangees = [r for r in sorties()[1] if not r['lignes']]
    chantiers = _chantiers_par_pk(user.company, [r['installation_id'] for r in rangees])
    blocs = chantiers_servis(chantiers.values())
    return [{'installation_id': r['installation_id'], 'nom': blocs[r['installation_id']]['nom'],
             'ville': blocs[r['installation_id']]['ville'], 'equipe': r['equipe'],
             'genre': r['type_libelle']} for r in rangees]


def _chantiers_a_rendre(user):
    """Les chantiers chargés dont la pose est faite ou commencée (20 au plus,
    le chargement le plus récent d'abord)."""
    from .models import GesteStock
    gestes = GesteStock.objects.filter(
        company=user.company, type=GesteStock.Type.CHARGEMENT, installation__isnull=False,
        annule_par__isnull=True, annulation_de__isnull=True)
    bornes = chantiers_lus_si_borne(user)
    if bornes is not None:
        gestes = gestes.filter(installation_id__in=bornes.values('pk'))
    ids = list(dict.fromkeys(gestes.order_by('-created_at', '-pk').values_list('installation_id', flat=True)))
    chantiers = _chantiers_par_pk(user.company, ids)
    return [chantiers[pk] for pk in ids
            if pk in chantiers
            and chantiers[pk].canonical_statut(chantiers[pk].statut) not in STATUTS_A_VENIR][:PLAFOND_A_RENDRE]


def a_rendre(user):
    """Ce qui est encore dans une camionnette pour un chantier commencé."""
    from .bilan_chantier import restes_charges
    from .models import EmplacementStock, Produit
    company = user.company
    chantiers = _chantiers_a_rendre(user)
    restes = restes_charges(company, chantiers)
    lieux = {e.pk: e for e in EmplacementStock.objects.filter(
        company=company, pk__in={lieu for r in restes.values() for _p, lieu in r})
        .select_related('profil__equipe')}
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
