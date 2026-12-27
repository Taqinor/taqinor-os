"""« Aujourd'hui » du Stock en UNE lecture (L5 Stock). Lecture seule.

Une section interdite au compte vaut ``None`` ; une section qui n'a pas pu se
lire vaut ``None`` et est nommée dans ``sections_en_erreur``.
"""
import logging

from django.db import transaction
from django.utils import timezone

from apps.installations.nom_client import nom_personne
from apps.installations.permissions import lit_seulement_l_etat
from core.permissions import _user_has_or_legacy

from . import selectors_aujourdhui_achats as achats
from . import selectors_aujourdhui_terrain as terrain
from .droits_magasin import gere_le_magasin
from .lieux import lieux_ouverts
from .profil_article import poser_noms_courts

logger = logging.getLogger(__name__)

PLAFOND_POINTS = 5


def droits(user):
    """Ce que le compte peut faire. Règle PROVISOIRE pour « charger » (le
    magasin, ou un compte de terrain qui lit les chantiers). « compter » : au
    moins un lieu où ``lieux/`` annonce ``peut_compter``."""
    from apps.installations.services_comptage import lieux_ou_compter
    magasin = gere_le_magasin(user)
    lieux = lieux_ouverts(user.company) if user.company else []
    charger = magasin or (_user_has_or_legacy(user, 'installation_voir') and not lit_seulement_l_etat(user))
    return {
        'commander': _user_has_or_legacy(user, 'achats_commander'),
        'recevoir': _user_has_or_legacy(user, 'achats_receptionner'),
        'gerer_le_magasin': magasin, 'charger': charger, 'compter': bool(lieux_ou_compter(user, lieux)),
        'appliquer_un_ecart': bool(user.is_admin_role), 'demander_au_bureau': charger}


def comptage_initial(company):
    """Articles comptés au moins une fois, avec ou sans écart, feuille fermée
    ou non, sur les articles non archivés."""
    from django.db.models import Q

    from apps.installations.services_comptage import q_lignes_comptees

    from .models import Produit
    from .selectors_prestation import sans_prestations
    actifs = Produit.objects.filter(company=company, is_archived=False)
    articles = sans_prestations({p.pk: p for p in actifs.select_related('categorie')}, [])
    comptes = set(actifs.filter(
        Q(q_lignes_comptees('installations_comptage_lignes__'),
          installations_comptage_lignes__session__company=company,
          installations_comptage_lignes__quantite_comptee__isnull=False)
        | Q(installations_comptage_lignes__session__company=company,
            installations_comptage_lignes__applique_le__isnull=False)
        | Q(lignes_inventaire__session__company=company, lignes_inventaire__session__statut='valide')
    ).values_list('pk', flat=True))
    faits = len(comptes & set(articles))
    return {'comptes': faits, 'total': len(articles), 'fini': bool(articles) and faits == len(articles)}


def comptages(company):
    """Les comptages en cours."""
    sessions = (company.installations_sessions_comptage.filter(statut='en_cours')
                .select_related('emplacement', 'created_by').prefetch_related('lignes')
                .order_by('date_creation', 'pk'))
    servis = []
    for s in sessions:
        lignes = list(s.lignes.all())
        faites = [li for li in lignes if li.est_comptee]
        servis.append({
            'id': s.pk, 'reference': s.reference,
            'lieu': s.emplacement.nom if s.emplacement else None, 'intitule': s.intitule or None,
            'comptes': len(faites), 'total': len(lignes),
            'ecarts': sum(1 for li in faites if li.ecart and li.applique_le is None),  # à valider
            'par': nom_personne(s.created_by)})
    return servis


def _point_servi(point, blocs):
    """PROVISOIRE : la forme de ``points_a_verifier.json``."""
    from .lieux import lieu_servi
    par = point.created_by
    return {
        'id': point.pk, 'type': point.type, 'message': point.message,
        'produit': {'id': point.produit_id, 'nom': point.produit.nom, 'sku': point.produit.sku},
        'quantite': point.quantite, 'emplacement': lieu_servi(point.emplacement),
        'installation': blocs.get(point.installation_id),
        'geste_id': point.ligne_geste.geste_id if point.ligne_geste else None,
        'mouvement_id': point.mouvement_id, 'reception_id': point.reception_id,
        'par': {'id': par.pk, 'nom': nom_personne(par)} if par else None,
        'cree_le': timezone.localtime(point.created_at).isoformat(timespec='seconds'),
        'ouvert': True, 'regle_par': None, 'regle_le': None, 'note_reglement': point.note_reglement}


def a_verifier(company):
    """Le nombre de points ouverts et les derniers."""
    from .models import PointAVerifier
    from .selectors_journal import chantiers_servis
    ouverts = PointAVerifier.objects.filter(company=company, regle_le__isnull=True)
    points = list(ouverts.select_related(
        'produit', 'emplacement__profil', 'installation__client', 'ligne_geste', 'created_by')
        .order_by('-created_at', '-pk')[:PLAFOND_POINTS])
    blocs = chantiers_servis({p.installation for p in points if p.installation})
    return {'total': ouverts.count(), 'lignes': [_point_servi(p, blocs) for p in points]}


def _section(nom, permis, lire, erreurs):
    """Une section, isolée par un point de reprise : son échec (même SQL) ne
    prive pas l'écran des autres."""
    if not permis:
        return None
    try:
        with transaction.atomic():
            return lire()
    except Exception:  # noqa: BLE001 - une section en panne est nommée, les autres restent
        logger.exception('Aujourd’hui : la section %s n’a pas pu se lire.', nom)
        erreurs.append(nom)
        return None


def aujourdhui(user):
    """La réponse entière."""
    company, peut, erreurs = user.company, droits(user), []
    magasin, commander = peut['gerer_le_magasin'], peut['commander']
    commandes = commander or peut['recevoir']
    chantiers = peut['charger'] or _user_has_or_legacy(user, 'installation_voir')
    propositions = _section('a_commander', commander, lambda: achats.a_commander(company), erreurs)
    bons = achats.commandes_envoyees(company)  # une lecture pour « en retard » et « livraisons »
    sorties = terrain.lecture_des_sorties(user)  # « à charger » et « sans chargement »
    sections = (
        ('comptage_initial', magasin, lambda: comptage_initial(company)),
        ('en_retard', commandes, lambda: achats.en_retard(company, bons)),
        ('livraisons', commandes, lambda: achats.livraisons(company, bons)),
        ('a_charger', chantiers, lambda: terrain.a_charger(user, sorties)),
        ('a_rendre', chantiers, lambda: terrain.a_rendre(user)),
        ('comptages', magasin, lambda: comptages(company)),
        ('a_verifier', magasin, lambda: a_verifier(company)),
        ('demandes', commander or magasin or peut['demander_au_bureau'],
         lambda: achats.demandes(company, propositions, None if commander or magasin else user)),
        ('sans_chargement', chantiers, lambda: terrain.sans_chargement(user, sorties)),
    )
    corps = {'genere_le': timezone.localtime().isoformat(timespec='seconds'), 'droits': peut,
             'a_commander': propositions}
    for nom, permis, lire in sections:
        corps[nom] = _section(nom, permis, lire, erreurs)
    corps['sections_en_erreur'] = erreurs
    return poser_noms_courts(company, corps)
