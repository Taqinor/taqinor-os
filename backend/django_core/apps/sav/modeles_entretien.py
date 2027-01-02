"""AGR619 / CIQ641 / D6 — les listes d'entretien semées pour chaque société.

Aucun intervalle, aucun seuil, aucun chiffre : la périodicité vient du contrat
et le seuil d'heures XSAV17 est saisi par la société.

Semées UNE SEULE FOIS, à l'affichage des modèles, jamais recréées si la société
les a renommées ou désactivées : on cherche leurs clés sur TOUS ses modèles.
"""
from django.db import transaction

# D6 — points approuvés par le fondateur le 02/01/2027
# (``docs/audits/l5-sav/textes-a-valider.md``).
MODELE_ENTRETIEN_RESEAU_NOM = 'Entretien maison raccordée au réseau'
MODELE_ENTRETIEN_RESEAU_ETAPES = [
    ('reseau_photos_arrivee', "Photos de l'installation à l'arrivée"),
    ('reseau_panneaux',
     'Panneaux : casse, saleté, nouvelle ombre ; nettoyage si besoin'),
    ('reseau_fixations_toiture',
     "Fixations et toiture : rien de desserré, aucune trace d'infiltration"),
    ('reseau_cables',
     'Câbles et connecteurs : ni abîmés, ni trace de chauffe'),
    ('reseau_coffrets',
     'Coffrets, hors tension : bornes serrées, parafoudres et câble de terre '
     'en bon état'),
    ('reseau_onduleur',
     'Onduleur : défauts enregistrés, ventilation dégagée, suivi à distance '
     'actif'),
    ('reseau_batterie',
     'Batterie (si posée) : aucun défaut, ni gonflement, ni chaleur anormale'),
    ('reseau_production_fin',
     'Production relevée au compteur, photos de fin, anomalies montrées au '
     'client'),
]

# « … ; nettoyage si besoin » coché ne dit pas qu'on a nettoyé : la clé ne
# contient pas « nettoyage » (``selectors_supervision`` date le nettoyage).
MODELE_ENTRETIEN_POMPAGE_NOM = 'Entretien pompage solaire'
MODELE_ENTRETIEN_POMPAGE_ETAPES = [
    ('pompage_photos_arrivee', "Photos de l'installation à l'arrivée"),
    ('pompage_panneaux',
     'Panneaux : casse, saleté, sable ; nettoyage si besoin'),
    ('pompage_connexions_terre',
     'Connexions et terre, hors tension : bornes serrées, aucune trace de '
     'chauffe'),
    ('pompage_variateur_reglages',
     'Variateur : défauts enregistrés et réglages contrôlés'),
    ('pompage_moteur_cable',
     'Moteur et câble : isolement mesuré, courant de chaque phase comparé à '
     'la plaque'),
    ('pompage_eau',
     'Eau : débit relevé, niveau dynamique relevé si possible, aucune fuite '
     'aux raccords'),
    ('pompage_sonde_marche_a_sec',
     'Sonde de marche à sec (si posée) : arrêt de la pompe vérifié'),
    ('pompage_releves_fin',
     'Heures et index m³ relevés, photos de fin, anomalies montrées au '
     'client'),
]
# Les dix points semés avant le 02/01/2027, remplacés par les huit ci-dessus.
ANCIENNES_ETAPES_POMPAGE = [
    ('pompage_nettoyage_panneaux', 'Nettoyage des panneaux (poussière, sable)'),
    ('pompage_connexions_dc_terre',
     'Serrage et état des connexions DC et de la terre'),
    ('pompage_isolement', 'Isolement moteur + câble mesuré'),
    ('pompage_courant_phase', 'Courant par phase comparé à la plaque'),
    ('pompage_variateur', 'Paramètres et journal de défauts du variateur'),
    ('pompage_clapet_colonne', 'Clapet, colonne et étanchéité des raccords'),
    ('pompage_niveau_dynamique', 'Niveau dynamique relevé'),
    ('pompage_releves', "Relevé des heures et de l'index m³"),
    ('pompage_marche_a_sec', 'Sonde marche à sec (si posée)'),
    ('pompage_photos', 'Photos'),
]

MODELE_ENTRETIEN_CI_NOM = 'Entretien site professionnel'
MODELE_ENTRETIEN_CI_ETAPES = [
    ('ci_panneaux_etat_nettoyage', 'État et nettoyage des panneaux'),
    ('ci_connexions_dc_ac',
     'Serrage et échauffement des connexions DC/AC (thermographie si prévue '
     'au contrat)'),
    ('ci_parafoudres', 'État des parafoudres'),
    ('ci_onduleurs',
     'Filtres, ventilation et journal de défauts des onduleurs'),
    ('ci_protections_coupure',
     'Essai des protections et du dispositif de coupure'),
    ('ci_continuite_terre', 'Continuité de terre'),
    ('ci_etiquetage', 'Étiquetage'),
    ('ci_supervision_compteur',
     'Relevé de la supervision et du compteur de production'),
    ('ci_structure_etancheite', 'Structure, fixations et étanchéité'),
    ('ci_photos', 'Photos'),
]


def _ecrire_etapes(modele, etapes):
    from .models import MaintenanceChecklistItem

    for i, (cle, libelle) in enumerate(etapes):
        MaintenanceChecklistItem.objects.create(
            company=modele.company, template=modele, cle=cle,
            libelle=libelle, ordre=i)


def _semer(company, nom, etapes, anciennes=()):
    """Renvoie le modèle créé, ou None s'il existait déjà (ou sans société)."""
    from .models import MaintenanceChecklistItem, MaintenanceChecklistTemplate

    if company is None:
        return None
    marqueurs = [liste[0][0] for liste in (etapes, anciennes) if liste]
    if (MaintenanceChecklistItem.objects.filter(
            company=company, cle__in=marqueurs).exists()
            or MaintenanceChecklistTemplate.objects.filter(
                company=company, nom=nom).exists()):
        return None
    modele = MaintenanceChecklistTemplate.objects.create(
        company=company, nom=nom, actif=True, protege=False)
    _ecrire_etapes(modele, etapes)
    return modele


def ensure_modele_entretien_reseau(company):
    return _semer(company, MODELE_ENTRETIEN_RESEAU_NOM,
                  MODELE_ENTRETIEN_RESEAU_ETAPES)


def ensure_modele_entretien_pompage(company):
    return _semer(company, MODELE_ENTRETIEN_POMPAGE_NOM,
                  MODELE_ENTRETIEN_POMPAGE_ETAPES, ANCIENNES_ETAPES_POMPAGE)


def ensure_modele_entretien_ci(company):
    return _semer(company, MODELE_ENTRETIEN_CI_NOM, MODELE_ENTRETIEN_CI_ETAPES)


def raccourcir_modele_pompage(company):
    """D6 — remplace les dix anciens points par les huit approuvés, seulement
    si la société n'a RIEN changé au modèle (nom, points, libellés, actifs).
    Les fiches déjà posées sur un ticket sont des copies : elles ne bougent pas."""
    from .models import MaintenanceChecklistTemplate

    with transaction.atomic():
        modele = MaintenanceChecklistTemplate.objects.select_for_update().filter(
            company=company, nom=MODELE_ENTRETIEN_POMPAGE_NOM,
            items__cle=ANCIENNES_ETAPES_POMPAGE[0][0]).first()
        if modele is None:
            return False
        points = modele.items.order_by('ordre').values_list(
            'cle', 'libelle', 'actif')
        if list(points) != [(c, t, True) for c, t in ANCIENNES_ETAPES_POMPAGE]:
            return False
        modele.items.all().delete()
        _ecrire_etapes(modele, MODELE_ENTRETIEN_POMPAGE_ETAPES)
    return True


def preparer_modeles(company):
    """À l'affichage des modèles de la société."""
    if company is None:
        return
    raccourcir_modele_pompage(company)
    ensure_modele_entretien_reseau(company)
    ensure_modele_entretien_pompage(company)
    ensure_modele_entretien_ci(company)
