"""
Création d'un chantier À PARTIR D'UN DEVIS — pré-remplissage + anti-doublon.

Le chantier hérite : client, adresse du SITE (depuis le lead, éditable ensuite),
puissance (depuis l'étude du devis sinon la taille souhaitée du lead),
raccordement GELÉ (depuis le lead), type d'installation (depuis le devis).
Référence sans collision via l'utilitaire commun (jamais count()+1).
"""
import datetime as _dt
import logging
import re
from decimal import Decimal

from apps.ventes.utils.references import create_with_reference
from core.verrous import sous_verrou
from .listes_prechargees import relation
from .jalon_reception import CLE_RECEPTION_DEFAITE, defaire_jalons_quittes
from .models import (
    Installation, ChecklistTemplate, ChecklistEtapeModele,
    ChantierChecklistItem, StageModele, StockReservation,
    DemandeTransfert, DocumentProjet, JalonProjet,
)

logger = logging.getLogger(__name__)


def default_installer_for(company):
    """Installateur (technicien) par défaut configuré pour la société (N66).

    Renvoie l'utilisateur paramétré dans CompanyProfile.default_installer, ou
    None si rien n'est configuré (comportement actuel : repli sur le créateur).
    """
    if company is None:
        return None
    try:
        from apps.parametres.models import CompanyProfile
        prof = CompanyProfile.get(company)
        return prof.default_installer if prof else None
    except Exception:
        logger.warning("installations.default_installer_for : exception ignorée", exc_info=True)
        return None


# ── ZSTK11 — méthode de réservation du stock (réglage société) ─────────────
# Défaut 'confirmation' = comportement actuel byte-identique (réservation
# semée à la création du chantier). 'manuelle' = SEUL le déclencheur devient
# conditionnel ; le service `seed_reservations` reste inchangé et n'est
# jamais dupliqué.
METHODE_RESERVATION_MANUELLE = 'manuelle'


def methode_reservation_stock(company):
    """Valeur configurée `CompanyProfile.methode_reservation_stock` pour la
    société ('confirmation' par défaut — comportement historique si le
    profil est absent ou en erreur)."""
    if company is None:
        return 'confirmation'
    try:
        from apps.parametres.models import CompanyProfile
        prof = CompanyProfile.get(company)
        return getattr(prof, 'methode_reservation_stock', 'confirmation') \
            if prof else 'confirmation'
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations.methode_reservation_stock : exception ignorée", exc_info=True)
        return 'confirmation'


# Étapes de checklist d'exécution par défaut (N4). `capture_serie` marque les
# étapes où l'on relève des n° de série (N9). Toutes « système » (protégées).
# PV80 — « Schéma électrique validé » AJOUTÉE en fin de liste (jamais insérée
# au milieu) : ça préserve l'`ordre` de toutes les étapes historiques pour les
# sociétés déjà amorcées ; les sociétés existantes reçoivent le même ajout,
# à la même position relative (fin), via la migration de données PV80
# (0101_pv80_schema_electrique_checklist.py — même patron que 0006).
DEFAULT_CHECKLIST_ETAPES = [
    ('materiel_recu', 'Matériel reçu', False),
    ('structure_posee', 'Structure posée', False),
    ('panneaux_poses', 'Panneaux posés', True),
    ('onduleur_raccorde', 'Onduleur raccordé', True),
    ('mise_en_service', 'Mise en service', False),
    ('photos_prises', 'Photos prises', False),
    ('pv_reception_signe', 'PV de réception signé', False),
    ('schema_electrique_valide', 'Schéma électrique validé', False),
]

# N74 — nom du template de repli, sélectionné quand aucun template ne
# correspond au type d'installation du chantier.
DEFAULT_TEMPLATE_NOM = 'Défaut'


def ensure_default_template(company):
    """N74 — garantit l'existence du template « Défaut » de la société et qu'il
    porte les étapes de checklist d'aujourd'hui (idempotent, additif).

    Préserve le comportement historique : si la société a déjà des étapes
    « orphelines » (template=NULL, amorcées avant N74), on les RATTACHE au
    template « Défaut » plutôt que d'en créer de nouvelles — la checklist d'un
    chantier reste donc identique. Sinon on amorce les étapes par défaut sous
    ce template. Renvoie le template « Défaut »."""
    if company is None:
        return None
    # Le « Défaut » canonique est le template PROTÉGÉ (un seul par société).
    # On le cible par `protege=True` pour ne jamais le confondre avec un
    # éventuel template utilisateur sans type d'installation.
    template = ChecklistTemplate.objects.filter(
        company=company, protege=True).order_by('ordre', 'id').first()
    if template is None:
        template = ChecklistTemplate.objects.create(
            company=company, type_installation=None,
            nom=DEFAULT_TEMPLATE_NOM, ordre=0, protege=True, actif=True)
    # Rattache les étapes historiques (sans template) au template « Défaut ».
    # ENF2 — une à une, en sautant toute clé DÉJÀ portée par le « Défaut » :
    # l'unicité est (company, template, cle) et NULL ≠ NULL, donc plusieurs
    # orphelines peuvent partager une clé (ou reprendre celle d'une étape
    # système). Le `update()` en bloc d'avant violait alors la contrainte et
    # CHAQUE lecture (liste des modèles/étapes, checklist et étapes d'un
    # chantier) répondait 500 (fuzz api du 07/10). Une orpheline en doublon
    # reste orpheline — jamais supprimée, jamais rattachée.
    orphelines = ChecklistEtapeModele.objects.filter(
        company=company, template__isnull=True).order_by('ordre', 'id')
    if orphelines.exists():
        cles = set(template.etapes.values_list('cle', flat=True))
        for etape in orphelines:
            if etape.cle in cles:
                continue
            etape.template = template
            etape.save(update_fields=['template'])
            cles.add(etape.cle)
    # Aucune étape sous le Défaut (ni rattachée ni amorcée) → on amorce les
    # étapes système par défaut. Idempotent : ne touche rien si déjà présent.
    if not template.etapes.exists():
        ChecklistEtapeModele.amorcer_etapes(company, template, DEFAULT_CHECKLIST_ETAPES)
    return template


def dupliquer_checklist_template(template, *, user=None):
    """NTUX13 — Duplique un ``ChecklistTemplate`` (en-tête + toutes ses
    ``ChecklistEtapeModele``) en un template indépendant, TOUJOURS non
    protégé (``protege=False``) même si la source l'est — le template
    « Défaut » système reste unique, une copie n'en hérite jamais le statut
    protégé. ``type_installation`` n'est PAS recopié : deux templates avec le
    même type auto-sélectionné se marcheraient dessus (``template_for_
    installation`` ne sait choisir qu'UN match) — la copie reste sans type
    tant qu'un opérateur ne le réassigne pas explicitement. Chaque étape
    garde sa ``cle`` (l'unicité est PAR template, jamais globale — copier la
    même clé sous un NOUVEAU template ne collisionne jamais)."""
    copie = ChecklistTemplate.objects.create(
        company=template.company,
        nom=f'{template.nom[:112]} (copie)',  # nom <= 120 (sinon DataError 500)
        type_installation=None,
        ordre=template.ordre,
        actif=template.actif,
        protege=False,
    )
    for etape in template.etapes.all():
        ChecklistEtapeModele.objects.create(
            company=template.company, template=copie,
            cle=etape.cle, libelle=etape.libelle, ordre=etape.ordre,
            capture_serie=etape.capture_serie,
            photo_obligatoire=etape.photo_obligatoire,
            actif=etape.actif, protege=False,
        )
    return copie


def seed_checklist_etapes(company):
    """Amorce le template « Défaut » et ses étapes par défaut (idempotent,
    additif). Conservé pour l'amorçage à l'affichage des Paramètres (N4)."""
    ensure_default_template(company)


# AGR605 — checklist d'exécution « Pompage solaire » (chantier agricole).
# (cle, libelle, capture_serie, photo_obligatoire) — AUCUN chiffre : les
# mesures vivent dans la recette pompage (AGR608), jamais dans un libellé.
# Pas d'« Onduleur raccordé » : un kit de pompage n'a pas d'onduleur réseau.
POMPAGE_TEMPLATE_NOM = 'Pompage solaire'
POMPAGE_CHECKLIST_ETAPES = [
    ('materiel_recu', 'Matériel reçu', False, False),
    ('forage_verifie',
     'Forage vérifié (accès, tubage, profondeur relevée)', False, True),
    ('structure_sol_posee', 'Structure au sol posée', False, True),
    ('panneaux_poses', 'Panneaux posés', True, False),
    ('coffret_dc_terre', 'Coffret DC et mise à la terre', False, True),
    ('cable_colonne_poses', 'Câble de descente et colonne posés',
     False, False),
    ('pompe_descendue',
     'Pompe descendue (photo de la plaque signalétique)', True, True),
    ('variateur_parametre', 'Variateur posé et paramétré', True, True),
    ('recette_pompage', 'Recette pompage enregistrée', False, False),
    ('etiquette_sav', 'Étiquette SAV collée sur le coffret', False, False),
    ('client_forme',
     'Client formé (démarrage/arrêt, défauts du variateur, nettoyage des '
     'panneaux, relevés)', False, False),
    ('photos_prises', 'Photos prises', False, False),
    ('pv_reception_signe', 'PV de réception signé', False, False),
]


def ensure_template_agricole(company):
    """AGR605 — sème UNE SEULE FOIS le template « Pompage solaire » de la
    société (idempotent, additif). Jamais recréé dès qu'un template
    ``type_installation='agricole'`` existe, ACTIF OU NON : un template
    désactivé, renommé ou modifié par la société est respecté. Le template
    est ``protege=False`` (le seul protégé reste le « Défaut »). Renvoie le
    template créé, ou None s'il existait déjà."""
    if company is None:
        return None
    agricole = Installation.TypeInstallation.AGRICOLE
    if ChecklistTemplate.objects.filter(
            company=company, type_installation=agricole).exists():
        return None
    template = ChecklistTemplate.objects.create(
        company=company, type_installation=agricole,
        nom=POMPAGE_TEMPLATE_NOM, ordre=1, protege=False, actif=True)
    for i, (cle, libelle, capture, photo) in enumerate(
            POMPAGE_CHECKLIST_ETAPES):
        ChecklistEtapeModele.objects.create(
            company=company, template=template, cle=cle, libelle=libelle,
            ordre=i, capture_serie=capture, photo_obligatoire=photo,
            protege=True)
    return template


# CIQ611 — checklist d'exécution « Site professionnel (BT) » (chantier C&I,
# socle commun + BT ; le supplément MT relève de CIQ662).
# (cle, libelle, capture_serie, photo_obligatoire) — AUCUN chiffre dans les
# libellés : les mesures vivent dans la recette, jamais dans une étape.
CI_TEMPLATE_NOM = 'Site professionnel (BT)'
CI_CHECKLIST_ETAPES = [
    ('materiel_recu', 'Matériel reçu', False, False),
    ('plan_prevention_signe',
     'Plan de prévention et analyse de risques signés', False, True),
    ('acces_protections',
     'Accès et protections collectives en place', False, True),
    ('structure_posee', 'Structure posée et étanchéité contrôlée',
     False, True),
    ('panneaux_poses', 'Panneaux posés', True, False),
    ('chaines_dc_reperees', 'Chaînes DC repérées et étiquetées', False, True),
    ('onduleurs_poses',
     'Onduleurs posés (photo de la plaque signalétique)', True, True),
    ('raccordement_tgbt', 'Raccordement au tableau général', False, True),
    ('supervision_compteur',
     'Supervision et compteur de production en service', False, False),
    ('recette_enregistree', 'Recette enregistrée', False, False),
    ('client_forme', 'Client formé', False, False),
    ('photos_prises', 'Photos prises', False, False),
    ('pv_reception_signe', 'PV de réception signé', False, False),
    ('schema_electrique_valide', 'Schéma électrique validé', False, False),
]


def ensure_template_ci(company):
    """CIQ611 — sème UNE SEULE FOIS le template « Site professionnel (BT) »
    (type ``industriel``, niveau null = tous) de la société (idempotent,
    additif). Jamais recréé dès qu'un template ``industriel`` sans niveau
    existe, ACTIF OU NON : renommé, désactivé ou modifié par la société, il
    est respecté. ``protege=False`` (le seul protégé reste le « Défaut »).
    Renvoie le template créé, ou None s'il existait déjà."""
    if company is None:
        return None
    industriel = Installation.TypeInstallation.INDUSTRIEL
    if ChecklistTemplate.objects.filter(
            company=company, type_installation=industriel,
            niveau_tension__isnull=True).exists():
        return None
    template = ChecklistTemplate.objects.create(
        company=company, type_installation=industriel, niveau_tension=None,
        nom=CI_TEMPLATE_NOM, ordre=1, protege=False, actif=True)
    for i, (cle, libelle, capture, photo) in enumerate(CI_CHECKLIST_ETAPES):
        ChecklistEtapeModele.objects.create(
            company=company, template=template, cle=cle, libelle=libelle,
            ordre=i, capture_serie=capture, photo_obligatoire=photo,
            protege=True)
    return template


# CIQ662 — supplément MT du socle C&I : poste de livraison, réglages de
# protection, essais (quand exigés, CIQ663), mise sous tension coordonnée avec
# le distributeur, compteur de production si le site injecte (ANRE décision
# 04/26 art. 9). AUCUN chiffre, AUCUN réglage dans un libellé.
CI_MT_TEMPLATE_NOM = 'Site professionnel (MT)'
CI_MT_ETAPES_SUPPLEMENT = [
    ('poste_livraison_controle', 'Poste de livraison contrôlé', False, True),
    ('reglages_protection_appliques',
     "Réglages de protection reçus de l'étude du distributeur et appliqués",
     False, True),
    ('essais_injection_decouplage',
     "Essais de limitation d'injection et de découplage enregistrés "
     "(quand ils sont exigés)", False, False),
    ('mise_sous_tension_distributeur',
     'Mise sous tension coordonnée avec le distributeur (PV)', False, True),
    ('compteur_production_pose',
     'Compteur de production posé (si le site injecte)', False, False),
]
#: Les étapes du supplément s'insèrent avant la supervision, après le
#: raccordement au tableau général.
_CI_MT_AVANT = 'supervision_compteur'


def ci_mt_checklist_etapes():
    """CIQ662 — étapes du template MT : socle C&I + supplément MT."""
    etapes = []
    for etape in CI_CHECKLIST_ETAPES:
        if etape[0] == _CI_MT_AVANT:
            etapes.extend(CI_MT_ETAPES_SUPPLEMENT)
        etapes.append(etape)
    return etapes


def ensure_template_ci_mt(company):
    """CIQ662 — sème UNE SEULE FOIS le template « Site professionnel (MT) »
    (type ``industriel``, ``niveau_tension='mt'``) de la société (idempotent,
    additif). Jamais recréé dès qu'un template industriel MT existe, ACTIF OU
    NON. Renvoie le template créé, ou None s'il existait déjà."""
    if company is None:
        return None
    industriel = Installation.TypeInstallation.INDUSTRIEL
    if ChecklistTemplate.objects.filter(
            company=company, type_installation=industriel,
            niveau_tension='mt').exists():
        return None
    template = ChecklistTemplate.objects.create(
        company=company, type_installation=industriel, niveau_tension='mt',
        nom=CI_MT_TEMPLATE_NOM, ordre=2, protege=False, actif=True)
    for i, (cle, libelle, capture, photo) in enumerate(
            ci_mt_checklist_etapes()):
        ChecklistEtapeModele.objects.create(
            company=company, template=template, cle=cle, libelle=libelle,
            ordre=i, capture_serie=capture, photo_obligatoire=photo,
            protege=True)
    return template


# AGR605 — plan d'interventions standard d'un chantier agricole : jamais de
# « raccordement ». Repère des 30 premiers jours : Ignite, nextbillion.net
# « Four key lessons for implementing PAYGo ».
POMPAGE_PLAN_INTERVENTIONS = [
    ('pose', 'Pose du kit de pompage solaire'),
    ('mise_en_service', 'Mise en service et recette pompage'),
    ('controle',
     "Point des 30 premiers jours : l'eau coule-t-elle, relevé heures/m³, "
     "accord de référence demandé"),
]


def ensure_plan_interventions_agricole(company):
    """AGR605 — sème UNE SEULE FOIS le plan d'interventions standard
    agricole (idempotent, additif) : aucun plan agricole existant → pose,
    mise_en_service, controle. Un plan déjà présent (même modifié) n'est
    jamais touché. Renvoie le nombre de lignes créées."""
    if company is None:
        return 0
    from .models import TypeInterventionPlan
    agricole = Installation.TypeInstallation.AGRICOLE
    if TypeInterventionPlan.objects.filter(
            company=company, type_installation=agricole).exists():
        return 0
    for i, (cle, libelle) in enumerate(POMPAGE_PLAN_INTERVENTIONS):
        TypeInterventionPlan.objects.create(
            company=company, type_installation=agricole,
            type_intervention_cle=cle, libelle_contexte=libelle, ordre=i)
    return len(POMPAGE_PLAN_INTERVENTIONS)


def template_for_installation(installation):
    """N74 — template de checklist auto-sélectionné pour un chantier :
    celui (actif) dont `type_installation` correspond au type du chantier ;
    sinon le template « Défaut » (actif), sinon n'importe quel « Défaut ».

    Garantit toujours un template « Défaut » avec ses étapes (comportement
    historique préservé pour un chantier sans type spécifique)."""
    company = installation.company
    if company is None:
        return None
    default = ensure_default_template(company)
    type_install = installation.type_installation
    if type_install == Installation.TypeInstallation.AGRICOLE:
        ensure_template_agricole(company)  # AGR605 — une seule fois.
    elif type_install == Installation.TypeInstallation.INDUSTRIEL:
        ensure_template_ci(company)  # CIQ611 — une seule fois.
        if getattr(installation, 'niveau_tension', None) == 'mt':
            ensure_template_ci_mt(company)  # CIQ662 — une seule fois.
    if type_install:
        candidats = ChecklistTemplate.objects.filter(
            company=company, type_installation=type_install, actif=True
        ).order_by('ordre', 'id')
        # CIQ611 — d'abord (type, niveau du chantier), puis (type, tous).
        niveau = getattr(installation, 'niveau_tension', None)
        match = None
        if niveau:
            match = candidats.filter(niveau_tension=niveau).first()
        if match is None:
            match = candidats.filter(niveau_tension__isnull=True).first()
        if match is not None:
            return match
    return default


def raison_refus_cocher_etape(item, fait):
    """Revue chantier 26/10/2026 — LA garde du cochage d'une étape de
    checklist chantier, partagée par l'action ``cocher-checklist`` ET la
    synchro hors-ligne (``field_sync._h_cocher_checklist``) : une étape à
    ``photo_obligatoire`` ne se coche pas tant qu'aucune photo n'est liée à
    CETTE étape (``PhotoChecklistMeta``). Décocher reste toujours permis.
    Message FR ou ``None``."""
    if not fait or not getattr(item, 'photo_obligatoire', False):
        return None
    if item.photos.exists():
        return None
    return (f"Photo requise pour l'étape « {item.libelle} » : ajoutez une "
            "photo de cette étape avant de la cocher.")


def ensure_checklist_items(installation):
    """Matérialise les étapes de checklist d'un chantier depuis le template
    auto-sélectionné par son type d'installation (N74) — création paresseuse,
    sans doublon. À défaut de template typé, c'est le template « Défaut » (donc
    les étapes d'aujourd'hui) : comportement préservé. Renvoie la liste
    ordonnée des items du chantier.

    AUD323 (suite) — les lectures passent par le MANAGER, jamais par
    ``installation.checklist.all()`` : depuis que ``InstallationViewSet``
    précharge ``'checklist'``, ce descripteur sert un cache de prefetch FIGÉ au
    moment du ``get_object()``. Cette fonction matérialise justement les items
    APRÈS ce moment-là : lue via le cache, elle renvoyait une liste vide (0
    étape au lieu de 8) et, rappelée dans la même requête (plusieurs gates
    ``exige_*`` de l'écran « étapes »), croyait devoir tout recréer — violation
    de l'unicité ``(installation, cle)`` → 500. Le manager interroge la base."""
    company = installation.company
    a_jour = ChantierChecklistItem.objects.filter(installation=installation)
    # ACHT78 / D-ACHT-2 (ACHT95, option a) — la checklist d'un chantier est
    # FIGÉE à sa première matérialisation : ni ajout, ni renommage, ni option
    # du modèle ne la modifie ensuite (comme la désactivation, N57). Un
    # chantier jamais ouvert reçoit le modèle courant ; un chantier
    # réceptionné ou clôturé n'est plus JAMAIS modifié.
    if a_jour.exists():
        return list(a_jour)
    if Installation.canonical_statut(installation.statut) in (
            Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE):
        return []
    template = template_for_installation(installation)
    modeles = ChecklistEtapeModele.objects.filter(
        company=company, actif=True)
    if template is not None:
        modeles = modeles.filter(template=template)
    from .checklist_calepinage import creer_items_du_modele, items_de_pose
    creer_items_du_modele(installation, modeles)
    items_de_pose(installation)  # ACAL597 — points de pose du calepinage
    # `Meta.ordering = ['ordre', 'id']` — même ordre que le related manager.
    return list(ChantierChecklistItem.objects.filter(
        installation=installation))


def _devis_bon_commande(devis):
    """Le bon de commande lié au devis, ou None (reverse one-to-one)."""
    try:
        return devis.bon_commande
    except Exception:
        logger.debug("installations._devis_bon_commande : exception ignorée", exc_info=True)
        return None


def _nombre_proprietes(devis):
    """ERR-QAC-MULTIVILLA-MATERIEL-XN — N du devis « ×N villas identiques »,
    lu via le selector ventes (jamais ses models). 1 par défaut."""
    from apps.ventes.selectors import nombre_proprietes
    return nombre_proprietes(devis)


def _puissance_from(devis, lead, projet=False):
    """Puissance du devis (étude), sinon celle souhaitée sur le lead.

    ERR-QAC-MULTIVILLA-MATERIEL-XN — ``projet=True`` : la puissance de
    l'étude décrit UNE villa ; le chantier d'un devis ×N villas installe N
    fois cette puissance (kWc projet, cf. ``ventes.selectors
    .puissance_kwc_projet``). N=1 → valeur inchangée. Le repli lead (taille
    souhaitée) n'est jamais multiplié."""
    params = devis.etude_params or {}
    for key in ('puissance_kwc', 'puissance_installee_kwc', 'puissance'):
        val = params.get(key)
        if val:
            n = _nombre_proprietes(devis) if projet else 1
            if n > 1:
                from decimal import Decimal, InvalidOperation
                try:
                    return (Decimal(str(val)) * n).quantize(Decimal('0.01'))
                except (InvalidOperation, TypeError, ValueError):
                    return val
            return val
    if lead is not None and lead.taille_souhaitee_kwc:
        return lead.taille_souhaitee_kwc
    return None


def _niveau_tension_from_lead(lead):
    """CIQ610 — (niveau_tension, niveau_tension_source, puissance_souscrite_kva)
    recopiés des colonnes CIQ1 du lead (déjà corrigées par la visite, CIQ607).

    Niveau : seulement 'bt'/'mt' (« ne sait pas » → None). Provenance :
    ``mesure_visite`` si le relevé vient de la visite, ``declare`` pour toute
    réponse du client (fiche, appel, facture, site web saisi) ; un défaut
    pré-coché du site jamais modifié par le client (``site_defaut_visible``)
    n'est PAS une réponse → niveau None. Sans lead : tout None."""
    if lead is None:
        return None, None, None
    niveau = getattr(lead, 'tension_raccordement', None)
    source = getattr(lead, 'tension_source', None)
    if (niveau not in set(Installation.NiveauTension.values)
            or source == 'site_defaut_visible'):
        niveau, source_chantier = None, None
    elif source == Installation.NiveauTensionSource.MESURE_VISITE:
        source_chantier = Installation.NiveauTensionSource.MESURE_VISITE
    else:
        source_chantier = Installation.NiveauTensionSource.DECLARE
    return niveau, source_chantier, getattr(
        lead, 'compteur_puissance_kva', None)


def recaler_parc_apres_correction_reception(installation, ancienne_date, user):
    """ACHT48 — la ``date_reception`` d'un chantier DÉJÀ réceptionné est
    corrigée (PATCH) : les équipements du parc datés de l'ancienne date passent
    à la nouvelle via ``sav.services.recaler_garanties_chantier`` (même
    transaction que l'appelant) et une note au chatter le trace. Sans effet si
    la date n'a pas changé ou si le chantier n'était pas réceptionné.
    Renvoie le nombre d'équipements recalés."""
    nouvelle = installation.date_reception
    if ancienne_date is None or nouvelle is None or ancienne_date == nouvelle:
        return 0
    from apps.sav.services import recaler_garanties_chantier
    n = recaler_garanties_chantier(
        company=installation.company, installation=installation,
        ancienne_date=ancienne_date, nouvelle_date=nouvelle)
    from . import activity
    activity.log_note(
        installation, user,
        f"Garanties du parc recalées : {n} équipement(s) "
        f"({ancienne_date:%d/%m/%Y} → {nouvelle:%d/%m/%Y})")
    return n


def _nature_ligne_bom(produit):
    """APDF40 — nature d'une ligne de nomenclature : ``service`` si le type de
    sa catégorie produit est ``service``, sinon ``materiel`` (ligne libre
    incluse). Lecture par l'objet produit déjà chargé, sans import stock."""
    categorie = getattr(produit, 'categorie', None) if produit else None
    if getattr(categorie, 'type_equipement', None) == 'service':
        return 'service'
    return 'materiel'


def _freeze_bom(devis):
    """Nomenclature gelée depuis les lignes du devis (N1) : composants +
    quantités, pour le résumé système et la base parc. Ignore les lignes
    libres (sans produit catalogue).

    A3 — pour un devis à deux options accepté, ne gèle QUE les lignes de
    l'option retenue (batterie exclue/incluse selon le choix) ; un devis à
    option unique garde toutes ses lignes (comportement inchangé)."""
    bom = []
    try:
        from apps.ventes.utils.options import option_lines
        lignes = option_lines(devis)
    except Exception:
        logger.warning("installations._freeze_bom : exception ignorée", exc_info=True)
        return bom
    # ERR-QAC-MULTIVILLA-MATERIEL-XN — devis ×N villas : les lignes décrivent
    # UNE villa, le chantier en installe N (N=1 → inchangé).
    n_prop = _nombre_proprietes(devis)
    for ligne in lignes:
        produit = getattr(ligne, 'produit', None)
        try:
            qte = float(ligne.quantite) * n_prop
        except (TypeError, ValueError):
            qte = None
        bom.append({
            'produit_id': produit.id if produit else None,
            'designation': getattr(ligne, 'designation', None)
            or (produit.nom if produit else ''),
            'quantite': qte,
            'marque': getattr(produit, 'marque', None) if produit else None,
            'nature': _nature_ligne_bom(produit),
        })
    return bom


def divergence_devis_chantier(installation):
    """ACHT66 — écart entre la nomenclature GELÉE du chantier
    (``Installation.bom``) et ce que le devis lié produirait aujourd'hui
    (``_freeze_bom`` : option retenue × N villas, réutilisé tel quel, jamais
    recopié). Forme du contrat ``installation_divergence_devis.json`` :
    ``{diverge, lignes: [{produit_id, designation, quantite_bom,
    quantite_devis}]}`` ; une ligne n'apparaît que si les quantités diffèrent
    (``None`` = produit absent d'un côté). Sans devis : aucun écart."""
    devis = getattr(installation, 'devis', None)
    if devis is None:
        return {'diverge': False, 'lignes': []}

    def _cumul(bom):
        out = {}
        for ligne in bom or []:
            produit_id = ligne.get('produit_id')
            cle = ('p', produit_id) if produit_id else (
                'd', ligne.get('designation') or '')
            entree = out.setdefault(cle, {
                'produit_id': produit_id,
                'designation': ligne.get('designation') or '',
                'quantite': 0.0})
            try:
                entree['quantite'] += float(ligne.get('quantite') or 0)
            except (TypeError, ValueError):
                pass
        return out

    gele = _cumul(installation.bom)
    courant = _cumul(_freeze_bom(devis))
    lignes = []
    for cle in list(gele) + [c for c in courant if c not in gele]:
        a, b = gele.get(cle), courant.get(cle)
        qte_bom = round(a['quantite'], 4) if a else None
        qte_devis = round(b['quantite'], 4) if b else None
        if qte_bom == qte_devis:
            continue
        ref = a or b
        lignes.append({
            'produit_id': ref['produit_id'],
            'designation': ref['designation'],
            'quantite_bom': qte_bom,
            'quantite_devis': qte_devis,
        })
    return {'diverge': bool(lignes), 'lignes': lignes}


def _devis_successeurs_revision_ids(devis):
    """ACHT4 — ids des versions qui REMPLACENT ``devis`` (chaîne
    ``superseded_by`` : v1 → v2 → v3), même société, sans cycle. Lu par
    traversée de la FK du devis reçu (aucun import de ``ventes.models``)."""
    ids = []
    vus = {getattr(devis, 'pk', None)}
    courant = devis
    while True:
        suivant_id = getattr(courant, 'superseded_by_id', None)
        if not suivant_id or suivant_id in vus:
            return ids
        suivant = getattr(courant, 'superseded_by', None)
        if suivant is None or suivant.company_id != devis.company_id:
            return ids
        vus.add(suivant_id)
        ids.append(suivant_id)
        courant = suivant


def _rattacher_chantier_de_revision(devis, user, company):
    """QJR559 — si une version que ``devis`` REMPLACE (révision, lue par
    ``ventes.selectors.devis_predecesseurs_revision_ids``) a déjà un chantier,
    il passe sur ``devis`` (``installation.devis = v2``) avec une note de
    trace ; ASTK177 — sa nomenclature et ses réservations sont réalignées sur
    la V2 (``_realigner_nomenclature_revision``) tant qu'il n'est pas
    « Installé ». Renvoie le chantier rattaché, ou ``None``."""
    from apps.ventes.selectors import devis_predecesseurs_revision_ids

    for pred_id in devis_predecesseurs_revision_ids(devis):
        chantier = (Installation.objects
                    .filter(devis_id=pred_id, company=company)
                    .order_by('pk').first())
        if chantier is None:
            continue
        ancienne_ref = getattr(chantier.devis, 'reference', None) or pred_id
        chantier.devis = devis
        chantier.save(update_fields=['devis'])
        # ACSV1 — annulé par la désacceptation : réactivé (réaligne lui-même).
        if chantier.annule and chantier.motif_annulation == MOTIF_ANNULATION_DESACCEPTATION:
            _reactiver_chantier_reaccepte(chantier, devis, user)
            realigne = True
        else:
            realigne = _realigner_nomenclature_revision(chantier, devis)
        suite = ('nomenclature et réservations réalignées sur la révision'
                 if realigne else 'nomenclature gelée inchangée')
        from . import activity
        activity.log_note(
            chantier, user,
            f'Chantier rattaché à la révision {devis.reference} '
            f'(remplace {ancienne_ref}) — {suite}.')
        return chantier
    return None


def _chantier_realignable(chantier):
    """ASTK177 — un chantier se réaligne sur une révision tant qu'il n'est
    ni annulé, ni clôturé, ni « Installé » (ou au-delà : réceptionné…)."""
    if not chantier_peut_reserver(chantier):
        return False
    statut = Installation.canonical_statut(chantier.statut)
    ordre = Installation.STATUT_ORDER
    if statut not in ordre:
        return True
    return ordre.index(statut) < ordre.index(Installation.Statut.INSTALLE)


def _realigner_nomenclature_revision(chantier, devis):
    """ASTK177 (décision fondateur ASTK173 du 07/10/2026 : (a) « réaligner »,
    remplace le « nomenclature V1 gelée » de QJR559) — à l'acceptation d'une
    V2, regèle ``Installation.bom`` depuis la V2 (``_freeze_bom`` : option
    retenue × N villas) tant que le chantier n'est pas « Installé », rejoue
    ``seed_reservations`` et libère les réservations des SKU disparus.

    Gardes :
      * une réservation consommée par N14 n'est jamais touchée ; une
        réservation SOLDÉE à 0 (vente / F11) n'est rouverte que pour l'écart
        d'une V2 plus grande (ACHT1, ``_poser_reservation_ecart``) ;
      * une quantité déjà SORTIE (vente + F11 validée, source unique
        ``quantite_deja_sortie_chantier``) n'est jamais re-réservée — la V2
        ne réserve que son besoin moins ce déjà sorti ;
      * mode de réservation « manuelle » sans aucune réservation posée :
        la nomenclature est réalignée mais aucune réservation n'est créée
        (le bouton explicite reste le déclencheur).
    Le BC (``_bc_quantities``) lit la même ``Installation.bom`` : il suit la
    V2 sans autre changement. Renvoie True si le chantier a été réaligné."""
    if not _chantier_realignable(chantier):
        return False
    a_des_reservations = StockReservation.objects.filter(
        installation=chantier).exists()

    # AMET14 — DA déjà émises : marquées « à revoir (V2) », jamais modifiées.
    from .revision_achats import figer_bom_revisee
    nouveaux = figer_bom_revisee(
        chantier, devis, _freeze_bom, _bom_quantities)

    if (not a_des_reservations
            and methode_reservation_stock(chantier.company)
            == METHODE_RESERVATION_MANUELLE):
        return True
    # ACHT1 — le « déjà sorti » (vente + F11 validée) est lu à sa source
    # unique par `seed_reservations` (`quantite_deja_sortie_chantier`) :
    # la V2 ne réserve que l'écart, jamais ce qui est déjà sorti.
    seed_reservations(chantier)
    # SKU absents de la V2 : réservations non consommées libérées (jamais
    # supprimées — trace conservée, comme `release_reservations`).
    (StockReservation.objects
     .filter(installation=chantier, active=True, consomme=False)
     .exclude(produit_id__in=list(nouveaux))
     .update(active=False))
    return True


#: Décision fondateur (08/10/2026) — motif posé sur un chantier annulé parce
#: que l'acceptation de son devis a été annulée (lead sorti de « Signé »).
#: C'est le MARQUEUR qui autorise sa réactivation à la ré-acceptation.
MOTIF_ANNULATION_DESACCEPTATION = (
    'Acceptation du devis annulée (lead sorti de « Signé »)')


def annuler_chantiers_desaccepte(devis, user, company):
    """Décision fondateur (08/10/2026) — défait le chantier auto-créé par
    l'acceptation de ``devis`` quand cette acceptation est annulée.

    Le chantier n'est JAMAIS supprimé : il reçoit le drapeau d'annulation
    (comme l'action « Annuler ») avec le motif-marqueur
    ``MOTIF_ANNULATION_DESACCEPTATION``, ses réservations non consommées sont
    libérées et une note est posée au chatter. Le contrôle de blocage
    (``selectors_annulation.blocage_annulation_acceptation``) a déjà garanti qu'il était
    dans son état initial. N'attrape rien : appelé dans la transaction de
    dés-acceptation, une erreur annule tout. Rend le nombre de chantiers
    annulés."""
    from . import activity
    qs = (Installation.objects
          .select_for_update()
          .filter(devis_id=devis.pk, company=company, annule=False)
          .order_by('pk'))
    nb = 0
    for inst in qs:
        inst.annule = True
        inst.motif_annulation = MOTIF_ANNULATION_DESACCEPTATION[:255]
        inst.save(update_fields=['annule', 'motif_annulation'])
        annuler_interventions_ouvertes(inst, user)  # ACSV90 : non datées
        activity.log_note(
            inst, user,
            f"Chantier annulé automatiquement : l'acceptation du devis "
            f'{devis.reference} a été annulée (lead sorti de « Signé »).')
        liberees = release_reservations(inst)
        if liberees:
            activity.log_note(
                inst, user,
                f'Réservation de stock libérée — {liberees} référence(s) '
                '(acceptation annulée).')
        nb += 1
    return nb


def _reactiver_chantier_reaccepte(inst, devis, user):
    """Ré-acceptation d'un devis dés-accepté : le chantier annulé redevient
    actif (jamais un second), sa signature suit la nouvelle acceptation, puis
    (ACHT114, comme « Réactiver », APRÈS ``annule=False``) sa nomenclature est
    réalignée sur le gel du devis — à défaut, ses réservations réamorcées."""
    from . import activity
    inst.annule = False
    inst.motif_annulation = None
    champs = ['annule', 'motif_annulation']
    date_acc = getattr(devis, 'date_acceptation', None)
    if date_acc and inst.date_signature != date_acc:
        inst.date_signature = date_acc
        champs.append('date_signature')
    inst.save(update_fields=champs)
    reactiver_interventions_annulees(inst, user)  # ACSV90
    activity.log_note(inst, user, f'Chantier réactivé : le devis '
                      f'{devis.reference} a été accepté de nouveau.')
    if not realigner_nomenclature_si_divergente(
            inst, user, 'à la ré-acceptation') and inst.reservations.exists():
        seed_reservations(inst)


def realigner_nomenclature_si_divergente(chantier, user, contexte):
    """ACHT7 (C-ACHT-006) — un chantier ANNULÉ rattaché à une V2 a gardé la
    nomenclature V1 (``_chantier_realignable`` l'écarte tant qu'il est
    annulé). Au plus tard à sa réactivation (ou à ``reserver-stock``), si
    ``chantier.bom`` diffère du gel de ``chantier.devis``, on rejoue le
    survivant unique ``_realigner_nomenclature_revision`` (qui réamorce les
    réservations) et on le note au chatter. Renvoie True si réaligné."""
    devis = getattr(chantier, 'devis', None)
    if devis is None or not _chantier_realignable(chantier):
        return False
    if _quantites_depuis_bom(chantier.bom) == _quantites_depuis_bom(
            _freeze_bom(devis)):
        return False
    if not _realigner_nomenclature_revision(chantier, devis):
        return False
    from . import activity
    activity.log_note(
        chantier, user,
        f'Matériel : nomenclature réalignée sur {devis.reference} '
        f'{contexte}.')
    return True


def create_installation_from_devis(devis, user, company):
    """Retourne (installation, created).

    IDEMPOTENT : si un chantier existe déjà pour ce devis, on le RETOURNE tel
    quel (created=False) sans en créer un second. C'est ce garde-fou qui rend
    sûre l'auto-création sur l'événement ``devis_accepted`` (cf.
    ``apps/installations/receivers.py``) : ré-accepter un devis ou ré-émettre
    l'événement ne duplique jamais le chantier. Le chantier porte la société du
    devis (``company``), jamais une valeur issue d'une requête.
    """
    # Ce service est câblé au signal PARTAGÉ ``devis_accepted`` : un émetteur
    # d'un autre domaine (ex. la séquence d'inscription XMKT1) peut envoyer un
    # objet devis MINIMAL non persisté (sans pk). Un chantier ne peut exister
    # que pour un vrai devis enregistré — on ignore proprement le stub plutôt
    # que de laisser ``filter(devis=<objet non-modèle>)`` lever un TypeError.
    if getattr(devis, 'pk', None) is None:
        return None, False
    existing = Installation.objects.filter(
        devis=devis, company=company).first()
    if existing is not None:
        # Décision fondateur 08/10/2026 — un chantier annulé PAR une
        # dés-acceptation (lead sorti de « Signé ») est RÉACTIVÉ à la
        # ré-acceptation : il n'existe jamais qu'un seul chantier par devis.
        if (existing.annule and existing.motif_annulation
                == MOTIF_ANNULATION_DESACCEPTATION):
            _reactiver_chantier_reaccepte(existing, devis, user)
        return existing, False
    # ACHT4 (C-ACHT-004) — UN chantier par AFFAIRE : une version REMPLACÉE
    # (V1 révisée) dont l'affaire a déjà un chantier (porté par une version
    # plus récente) renvoie ce chantier, jamais un second.
    successeurs = _devis_successeurs_revision_ids(devis)
    if successeurs:
        existing = (Installation.objects
                    .filter(company=company, devis_id__in=successeurs)
                    .order_by('pk').first())
        if existing is not None:
            return existing, False
    # QJR559 — V2 d'un devis signé (D-QJR5-2) : le chantier de la version
    # remplacée est RATTACHÉ à la révision acceptée, jamais dupliqué.
    # ASTK177 (décision ASTK173 (a)) — tant que le chantier n'est pas
    # « Installé », sa nomenclature et ses réservations sont RÉALIGNÉES sur
    # la V2 ; une note trace le geste.
    rattache = _rattacher_chantier_de_revision(devis, user, company)
    if rattache is not None:
        return rattache, False

    lead = devis.lead
    type_install = devis.mode_installation or (
        lead.type_installation if lead else None)
    # Le lead peut porter 'commercial' (taxonomie CRM) ; le chantier ne connaît
    # que residentiel/industriel/agricole → on rabat 'commercial' sur industriel.
    if type_install == 'commercial':
        type_install = Installation.TypeInstallation.INDUSTRIEL
    valid_types = set(Installation.TypeInstallation.values)
    if type_install not in valid_types:
        type_install = None

    raccordement = lead.raccordement if lead else None
    if raccordement not in set(Installation.Raccordement.values):
        raccordement = None

    # N43 — régime loi 82-21 proposé comme DÉFAUT MODIFIABLE depuis la
    # puissance. Résidentiel à puissance inconnue : 'non_concerne' ;
    # l'utilisateur peut toujours le changer ensuite.
    # AGR602 — un chantier agricole (pompage) est suggéré HORS RÉSEAU
    # (modifiable) → régime « déclaration hors réseau » (loi 82-21, art. 3),
    # quelle que soit la puissance. Les autres types : inchangé (par kWc).
    # CIQ613 — le régime vient du noyau sourcé (core.reglementaire) avec les
    # surcharges société : kWc DC, kW AC des onduleurs de la nomenclature
    # gelée, niveau de tension (CIQ610), hors réseau. Un chantier C&I à
    # puissance inconnue reçoit « à qualifier ».
    # Décision du fondateur (02/12/2026) : la puissance retenue est la PLUS
    # PETITE des deux (panneaux, onduleurs) pour TOUT marché — 12 kWc de
    # panneaux derrière un onduleur de 10 kW = déclaration ; les onduleurs
    # de la nomenclature sont donc transmis pour chaque chantier.
    from .regime import kw_ac_onduleurs, suggest_for_company
    raccordement_reseau = (
        Installation.RaccordementReseau.HORS_RESEAU
        if type_install == Installation.TypeInstallation.AGRICOLE else None)
    # CIQ610 — niveau de tension + puissance souscrite recopiés du lead (null
    # si inconnus ; résidentiel sans colonnes pro → tout null, octet-identique).
    niveau_tension, niveau_source, puissance_kva = _niveau_tension_from_lead(
        None if type_install == Installation.TypeInstallation.RESIDENTIEL
        else lead)
    bom = _freeze_bom(devis)
    regime_suggere = suggest_for_company(
        _puissance_from(devis, lead), company,
        hors_reseau=raccordement_reseau is not None,
        kw_ac=kw_ac_onduleurs(bom, company),
        niveau=niveau_tension, type_installation=type_install)

    # Installateur par défaut (N66) : celui configuré en Paramètres, sinon le
    # créateur du chantier (comportement actuel). « Signé » est le 1er jalon de
    # l'entonnoir N1 ; la date de signature reprend la date d'acceptation du
    # devis quand elle existe.
    date_signature = getattr(devis, 'date_acceptation', None) or None
    installer = default_installer_for(company) or user

    def _create(ref):
        return Installation.objects.create(
            reference=ref,
            company=company,
            client=devis.client,
            devis=devis,
            bon_commande=_devis_bon_commande(devis),
            lead=lead,
            site_adresse=(lead.adresse if lead else None),
            site_ville=(lead.ville if lead else None),
            gps_lat=(lead.gps_lat if lead else None),
            gps_lng=(lead.gps_lng if lead else None),
            puissance_installee_kwc=_puissance_from(devis, lead, projet=True),
            raccordement=raccordement,
            type_installation=type_install,
            niveau_tension=niveau_tension,
            niveau_tension_source=niveau_source,
            puissance_souscrite_kva=puissance_kva,
            regime_8221=regime_suggere,
            raccordement_reseau=raccordement_reseau,
            statut=Installation.Statut.SIGNE,
            date_signature=date_signature,
            bom=bom,
            technicien_responsable=installer,
            created_by=user,
        )

    inst = create_with_reference(Installation, 'CHT', company, _create)
    # N14/ZSTK11 — réserve le stock des SKU de la nomenclature gelée (robuste
    # si le BOM est vide : aucune réservation, aucun plantage) — SEULEMENT en
    # mode 'confirmation' (défaut, byte-identique). En mode 'manuelle', le
    # déclencheur devient conditionnel : un bouton explicite
    # (`reserver-stock`) appelle le MÊME service, aucune logique dupliquée.
    if methode_reservation_stock(company) != METHODE_RESERVATION_MANUELLE:
        seed_reservations(inst)
    # PV80 — le chantier hérite du schéma : si le devis porte une conception
    # électrique (PV41), pose le document pointeur « schéma unifilaire » sur
    # le pack de remise (CH4/assemble_handover_pieces). Ré-accepter le devis
    # retourne le chantier existant (created=False) plus haut sans repasser
    # ici — pas de doublon, pas d'appel superflu au devis sans design.
    _seed_schema_unifilaire_document(inst, devis)
    # VX213 (a) — handoff AVAL : le plus gros transfert de l'entreprise
    # (chantier assigné à un technicien) n'est plus silencieux. Notify UNIQUEMENT
    # à la création (created=True) ; ré-accepter le devis retourne le chantier
    # existant (created=False) plus haut sans repasser ici — pas de doublon.
    _notifier_chantier_assigne(inst, inst.technicien_responsable)
    # AUD316 — la création journalise ELLE-MÊME au chatter. Les deux chemins
    # API (`perform_create`, `creer-depuis-devis`) appelaient `log_creation`
    # depuis la VUE ; le chemin ÉVÉNEMENTIEL (`receivers._creer_chantier_
    # on_devis_accepted` → ici) ne l'appelait jamais : un chantier né de
    # l'acceptation d'un devis n'avait aucune ligne « Chantier créé » dans son
    # Historique. Ici, les trois chemins l'obtiennent.
    from . import activity
    # P29 (revue chantier 26/10/2026) — l'acceptation en ligne du devis par
    # le client n'a pas d'utilisateur : la ligne le dit au lieu de « par ? ».
    reference_devis = getattr(devis, 'reference', None) or f'#{devis.pk}'
    username = getattr(user, 'username', None)
    activity.log_creation(
        inst, user,
        body=(f"Chantier créé à l'acceptation du devis {reference_devis} "
              f"par {username}" if username else
              f"Chantier créé à l'acceptation du devis {reference_devis} "
              "(acceptation client en ligne)"))
    return inst, True


def _seed_schema_unifilaire_document(installation, devis):
    """PV80 — « le chantier hérite du schéma ».

    Quand le devis porte une conception électrique (``Devis.electrical_design``,
    PV41), pose sur le chantier un ``DocumentProjet`` POINTEUR
    (``type_doc='schema_unifilaire'``) — c'est la pièce que
    ``assemble_handover_pieces`` (CH4) cherche déjà via
    ``installation.inst_documents`` et qui, aujourd'hui, était TOUJOURS absente
    (aucun code ne la créait). Volontairement THIN : on ne stocke JAMAIS de
    binaire ni de re-rendu ici — seulement une référence vers la SOURCE
    canonique, le brouillon SLD du devis (PV40, ``diagram_views.
    schema_unifilaire_devis`` / route ``devis/<id>/schema-unifilaire/``), qui
    se recalcule à la volée depuis les lignes + ``electrical_design`` à chaque
    consultation — donc jamais périmé. Un devis SANS conception électrique ne
    pose aucun document (dégradation propre : la pièce reste `present=False`
    dans le pack de remise, comme avant PV80).

    Idempotent et RAFRAÎCHISSABLE : un seul document par (chantier, type_doc)
    — le ré-appeler (ex. ré-acceptation, re-génération de l'étude électrique)
    ne duplique jamais la pièce, il réaligne son libellé/pointeur si la
    référence du devis a changé entre-temps."""
    design = getattr(devis, 'electrical_design', None)
    if not isinstance(design, dict) or not design:
        return None
    reference = devis.reference or str(devis.pk)
    titre = f'Schéma unifilaire — {reference}'
    pointeur = (
        f'Brouillon SLD du devis {reference} (dossier technique, PV40) : '
        f'/api/django/ventes/devis/{devis.pk}/schema-unifilaire/?format=pdf')
    from .services_seed_documents import poser_document_schema_unifilaire
    return poser_document_schema_unifilaire(installation, titre, pointeur)


def _notifier_chantier_assigne(inst, technicien):
    """VX213 (a)/(b) — notifie (best-effort, ne lève jamais) le technicien
    assigné à un chantier (création depuis devis, ou réassignation). No-op si
    aucun technicien. La société est celle du chantier (jamais d'une requête).

    ── QJR422 / QJR4-05 — L'ENVOI PART APRÈS LE COMMIT ──────────────────────

    CE QUI ÉTAIT FAUX. ``notify(...)`` est un envoi SMTP et web-push
    SYNCHRONE, et cette fonction est appelée depuis les abonnés à
    ``devis_accepted`` — c'est-à-dire DANS la transaction d'acceptation, alors
    que les verrous ``select_for_update`` du groupe de variantes sont tenus
    (``ventes/domain/cycle_vie.py``). Un serveur de messagerie lent tenait donc
    la transaction — et les verrous — ouverts pendant tout le délai réseau :
    contention garantie, dépassement de délai possible sur une acceptation
    client. Pire, une transaction qui échouait ENSUITE avait déjà notifié un
    chantier qui n'existe pas.

    LA RÈGLE. Le message est COMPOSÉ ici (données déjà en mémoire, aucune I/O)
    puis l'envoi est confié à ``transaction.on_commit`` : il ne part qu'une
    fois la transaction validée, et ne part PAS DU TOUT si elle échoue. Hors
    transaction (autocommit), Django exécute la fonction immédiatement — le
    contenu et le nombre des notifications sont donc inchangés."""
    if technicien is None or not getattr(technicien, 'pk', None):
        return
    try:
        from django.db import transaction
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
        client_nom = getattr(getattr(inst, 'client', None), 'nom', '') or ''
        titre = f"Nouveau chantier assigné — {inst.reference}"
        corps = (f"Le chantier « {inst.reference} »"
                 + (f" (client : {client_nom})" if client_nom else '')
                 + " vous est assigné.")
        # CHT7 — `/installations` n'est la route d'AUCUN écran : la fiche
        # chantier vit sur `/chantiers` (InstallationsPage.jsx:343 lit `id`).
        lien = f'/chantiers?id={inst.pk}'
        company = inst.company

        def _envoyer():
            try:
                notify(
                    technicien, EventType.CHANTIER_ASSIGNE, titre,
                    body=corps, link=lien, company=company)
            except Exception:  # pragma: no cover - défensif
                logger.warning('%s : échec ignoré (dégradé)', '_envoyer', exc_info=True)

        transaction.on_commit(_envoyer)
    except Exception:  # pragma: no cover - défensif
        logger.warning('%s : échec ignoré (dégradé)', '_notifier_chantier_assigne', exc_info=True)


# ── N14 — Réservation de stock sur chantier → consommation à « Installé » ─────
# La réservation ENGAGE le stock (le « disponible » d'un produit en tient
# compte) sans le décrémenter. Au passage à « Installé » la réservation est
# CONSOMMÉE (un seul MouvementStock SORTIE par SKU, idempotent). À
# l'annulation/clôture, la réservation NON consommée est LIBÉRÉE. On RÉUTILISE
# le mécanisme de mouvement de stock existant (MouvementStock SORTIE).

def _bom_quantities(installation):
    """Quantités requises par produit (entier ≥ 1) depuis la nomenclature gelée
    du chantier (`Installation.bom`). Ignore les lignes sans produit catalogue
    et les quantités nulles/illisibles. Renvoie {produit_id: quantite}.

    ACHT8 — alias : délègue au sélecteur unique
    ``selectors.quantites_nomenclature_chantier`` (repli sur le gel du devis
    quand la nomenclature est vide)."""
    from .selectors import quantites_nomenclature_chantier
    return quantites_nomenclature_chantier(installation)


def _quantites_depuis_bom(bom):
    """Cœur de `_bom_quantities` sur une nomenclature (liste de dicts
    `{produit_id, quantite}`) — partagé avec `_bc_quantities` (ASTK122)."""
    besoins = {}
    for produit_id, _designation, qte in lignes_bom_entieres(bom):
        if not produit_id:
            continue
        besoins[produit_id] = besoins.get(produit_id, 0) + qte
    return besoins


def lignes_bom_entieres(bom):
    """ASTK127 (C-ASTK-034) — LE lecteur unique d'une nomenclature gelée :
    rend ``(produit_id, designation, quantite_entiere)`` pour chaque ligne à
    quantité > 0, la quantité arrondie AU MÊME ARRONDI que la sortie de la
    vente (``ventes.domain.facturation_ops.decompter_stock_lignes`` : entier
    HALF_UP par ligne) — 12,5 m réserve 13 comme la facture en sort 13
    (``round`` Python arrondissait au pair : 12,5 → 12). Partagé par la
    réservation N14 (`_bom_quantities`), le BC (`_bc_quantities`) et la
    réconciliation terrain F11 (``field_capture._bom_quantities``).
    ``compute_besoin_materiel`` garde son plafond (ERR54 : commande
    prudente) — écart volontaire."""
    from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
    for ligne in (bom or []):
        if not isinstance(ligne, dict):
            continue
        try:
            qte = int(Decimal(str(ligne.get('quantite') or 0)).quantize(
                Decimal('1'), rounding=ROUND_HALF_UP))
        except (InvalidOperation, TypeError, ValueError):
            continue
        if qte <= 0:
            continue
        yield (ligne.get('produit_id'),
               ligne.get('designation') or 'Article', qte)


def chantier_peut_reserver(installation):
    """ASTK124 (C-ASTK-031) — LE prédicat unique « ce chantier peut-il
    (encore) engager du stock ? » : ni annulé, ni clôturé. Appelé par les
    trois écrivains de réservation (`seed_reservations`,
    `reserver_stock_depuis_bc`, `reserver_stock_recu_pour_chantier`) : une
    réception ou un BC ne réactive plus la réservation d'un chantier mort.
    Le contrôle a posteriori de `reporting/integrity.py` reste un filet."""
    if installation is None or getattr(installation, 'annule', False):
        return False
    return (Installation.canonical_statut(installation.statut)
            != Installation.Statut.CLOTURE)


def seed_reservations(installation):
    """N14 — réserve le stock des SKU de la nomenclature gelée du chantier.

    Idempotent et additif : une réservation par (chantier, produit), créée ou
    mise à jour à la quantité du BOM. Ne touche JAMAIS une réservation déjà
    CONSOMMÉE (le stock a déjà été décrémenté). Robuste au BOM vide (ne crée
    rien). Renvoie la liste des réservations actives du chantier.

    CAL210 — chaque réservation posée porte `origine_calepinage_id` : l'id du
    calepinage (module autonome) qui a dimensionné le devis du chantier, quand
    il en a un retenu (lu UNE fois via le sélecteur cross-app, jamais un
    import de `apps.calepinage.models`). Aucune nouvelle mécanique de
    réservation — juste sa provenance, pour qu'un magasinier sache quelle
    étude a engagé le stock. `None` pour un chantier sans calepinage
    (comportement quantitatif strictement inchangé)."""
    from .selectors import calepinage_retenu_du_chantier
    from apps.stock.selectors import valid_produit_ids
    if not chantier_peut_reserver(installation):
        return []
    company = installation.company
    besoins = _bom_quantities(installation)
    valid_ids = valid_produit_ids(company, list(besoins)) if besoins else set()
    bloc_calepinage = calepinage_retenu_du_chantier(installation)
    origine_calepinage_id = (
        bloc_calepinage['calepinage_id'] if bloc_calepinage else None)
    for produit_id, qte in besoins.items():
        if produit_id not in valid_ids:
            continue
        _poser_reservation_ecart(
            installation, produit_id, qte,
            origine_calepinage_id=origine_calepinage_id)
    return list(installation.reservations.filter(active=True))


def quantite_deja_sortie_chantier(installation, produit_id):
    """ACHT1 (D-ACHT-1, « une vente = une sortie ») — LA source unique de la
    quantité déjà SORTIE du stock pour ce chantier et ce produit HORS
    réservation N14 : la vente (réservations soldées par
    ``solder_reservations_vente``) + la consommation terrain F11 validée
    (lignes ``stock_applique``), arrondie à l'entier comme la nomenclature
    (HALF_UP). Lue par tout écrivain de réservation (``seed_reservations`` —
    V2, réactivation, ``reserver-stock`` — ``reserver_stock_depuis_bc`` et,
    ERR-ASTK121, ``reserver_stock_recu_pour_chantier``) pour ne réserver que
    l'écart."""
    from decimal import ROUND_HALF_UP
    from django.db.models import Sum
    from .models import ConsommationLigne
    if installation.devis_id:  # AAPV18 — les sorties de la vente font foi
        total = _sorties_vente_du_chantier(installation, produit_id)
        return int(total.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    f11 = (
        ConsommationLigne.objects
        .filter(consommation__intervention__installation=installation,
                produit_id=produit_id, stock_applique=True)
        .aggregate(total=Sum('quantite_utilisee'))['total']
    ) or Decimal('0')
    total = Decimal(str(f11)) + _quantite_soldee_par_vente(
        installation, produit_id)
    return int(total.quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def _sorties_vente_du_chantier(installation, produit_id):
    """AAPV18 — chantier né d'un devis : ``sorties_de_la_vente`` (F11, N14,
    livraison directe sous la référence du chantier ; vente sous devis et BC)
    est LA mesure du déjà-sorti — jamais « F11 + soldé vente » (double compte
    de la pose nettée par ASTK258). Plancher : le solde-vente des
    réservations (un marqueur sans mouvement sous les références de la vente
    reste compté, jamais additionné)."""
    from apps.ventes.selectors import sorties_de_la_vente
    return max(Decimal(str(sorties_de_la_vente(
        installation.devis_id, installation.company).get(produit_id, 0))),
        Decimal(str(_quantite_soldee_par_vente(installation, produit_id))))


def _poser_reservation_ecart(installation, produit_id, besoin,
                             origine_calepinage_id=None):
    """ACHT1 — pose/réaligne la réservation (chantier, produit) sur
    ``besoin − quantite_deja_sortie_chantier`` (borné à 0).

    * réservation non consommée : quantité réalignée sur l'écart, réactivée ;
    * réservation consommée par N14 (``quantite > 0``) : jamais touchée ;
    * réservation SOLDÉE à 0 par la vente ou F11 (``consomme`` et
      ``quantite == 0``) : rouverte, avec une note au chatter, si le besoin
      dépasse désormais le déjà sorti (V2 plus grande)."""
    from . import activity
    company = installation.company
    ecart = max(0, int(besoin) - quantite_deja_sortie_chantier(
        installation, produit_id))
    resa, created = StockReservation.objects.get_or_create(
        installation=installation, produit_id=produit_id,
        defaults={
            'company': company, 'quantite': ecart,
            'origine_calepinage_id': origine_calepinage_id,
        })
    if created:
        return resa
    changed = []
    if resa.consomme:
        if resa.quantite > 0 or ecart <= 0:
            return resa
        resa.consomme = False
        resa.date_consommation = None
        changed += ['consomme', 'date_consommation']
        activity.log_note(
            installation, None,
            f"Réservation {getattr(resa.produit, 'sku', '') or produit_id} "
            f"rouverte : {ecart} à réserver en plus du déjà sorti "
            f"(nomenclature agrandie).")
    if resa.quantite != ecart:
        resa.quantite = ecart
        changed.append('quantite')
    if not resa.active:
        resa.active = True
        changed.append('active')
    if resa.company_id is None:
        resa.company = company
        changed.append('company')
    if (resa.origine_calepinage_id is None
            and origine_calepinage_id is not None):
        resa.origine_calepinage_id = origine_calepinage_id
        changed.append('origine_calepinage_id')
    if changed:
        resa.save(update_fields=changed)
    return resa


def solder_reservations_consommation_terrain(installation, quantites):
    """ACHT1 — la consommation terrain F11 validée SOLDE la réservation N14
    du chantier (au lieu de la libérer) : pour chaque ``{produit_id: qte}``,
    la réservation active non consommée est décrémentée (bornée à 0) ; à 0
    elle porte ``consomme=True`` et une note « soldée par la consommation
    terrain ». `consume_reservations` à « Installé » ne sort donc plus ce
    qui l'a déjà été. Renvoie le nombre de réservations modifiées."""
    from decimal import ROUND_HALF_UP
    from django.utils import timezone
    from . import activity
    modifiees = 0
    for produit_id, qte in quantites.items():
        if not produit_id or qte <= 0:
            continue
        resa = (StockReservation.objects.select_for_update()
                .select_related('produit')
                .filter(installation=installation, produit_id=produit_id,
                        active=True, consomme=False)
                .first())
        if resa is None:
            continue
        decompte = min(
            int(Decimal(str(qte)).quantize(
                Decimal('1'), rounding=ROUND_HALF_UP)),
            resa.quantite)
        resa.quantite -= decompte
        changed = ['quantite']
        if resa.quantite <= 0:
            resa.consomme = True
            resa.date_consommation = timezone.now()
            changed += ['consomme', 'date_consommation']
            activity.log_note(
                installation, None,
                f"Réservation {resa.produit.sku or resa.produit.nom} soldée "
                f"par la consommation terrain ({decompte} posé(s)).")
        resa.save(update_fields=changed)
        modifiees += 1
    return modifiees


def consume_reservations(installation, user):
    """N14 — consomme les réservations du chantier au passage à « Installé ».

    Pour chaque réservation ACTIVE non encore consommée, crée UN MouvementStock
    SORTIE (mécanisme de stock existant) et décrémente `Produit.quantite_stock`.
    IDEMPOTENT : le drapeau `consomme` verrouille — repasser par « Installé » ne
    crée aucun mouvement supplémentaire. Renvoie le nombre de SKU consommés.

    CHT5 — une consommation PARTIELLE (stock en main insuffisant) soldait la
    réservation `consomme=True` en silence. Le manque est désormais tracé :
    UNE note chatter agrégée (toutes les références en manque, jamais une par
    SKU) est posée après la transaction."""
    from django.db import transaction
    from django.utils import timezone
    from apps.stock.selectors import lock_produit
    from apps.stock.services import (
        mouvement_type_sortie, record_stock_movement,
    )
    from .sortie_quarantaine import detail_manques, sortie_hors_quarantaine

    consumed = 0
    manques = []
    with transaction.atomic():
        reservations = (
            StockReservation.objects
            .select_for_update()
            .filter(installation=installation, active=True, consomme=False)
            .select_related('produit')
        )
        for resa in reservations:
            if resa.quantite <= 0:
                # Rien à sortir : on marque consommée pour ne pas la rejouer.
                resa.consomme = True
                resa.date_consommation = timezone.now()
                resa.save(update_fields=['consomme', 'date_consommation'])
                continue
            produit = lock_produit(resa.produit_id)
            qte_avant = produit.quantite_stock
            # ERR80 — garde plancher : ne pilote jamais le stock en négatif. On
            # sort au plus le stock en main (borné à zéro), comme la
            # réconciliation terrain et les pièces SAV.
            # ASTK249 — la part en quarantaine (rappel, réception non
            # conforme) ne sort jamais au nom du chantier.
            qte_sortie, en_q = sortie_hors_quarantaine(
                installation.company, produit, qte_avant, resa.quantite)
            qte_apres = qte_avant - qte_sortie
            record_stock_movement(
                company=installation.company, produit=produit,
                type_mouvement=mouvement_type_sortie(),
                quantite=qte_sortie,
                quantite_avant=qte_avant, quantite_apres=qte_apres,
                reference=installation.reference,
                note=_note_consommation_n14(installation),
                created_by=user)
            manquant = resa.quantite - qte_sortie
            if manquant > 0:
                manques.append((produit.sku or produit.nom, manquant, en_q))
            resa.consomme = True
            resa.date_consommation = timezone.now()
            resa.save(update_fields=['consomme', 'date_consommation'])
            consumed += 1
    if manques:
        from . import activity
        detail = detail_manques(manques)
        activity.log_note(
            installation, user,
            f"Consommation stock incomplète — {detail}.")
    return consumed


def release_reservations(installation, produits=None):
    """N14 — libère les réservations NON consommées du chantier (annulation /
    clôture). Une réservation consommée n'est jamais touchée (le stock a déjà
    été sorti). AAPV31 (D-AAPV-3) — ``produits`` borne la libération aux
    produits réconciliés par une F11. Renvoie le nombre libéré."""
    qs = StockReservation.objects.filter(
        installation=installation, active=True, consomme=False)
    if produits is not None:
        qs = qs.filter(produit_id__in=list(produits))
    return qs.update(active=False)


_MARQUEUR_SOLDE_VENTE = 'reservation_soldee_vente'


def solder_reservations_vente(installation, quantites_par_produit, reference,
                              user=None):
    """ASTK120 (C-ASTK-028) — « une vente = une sortie ».

    Le matériel d'une vente déjà SORTI du stock par un autre chemin (facture
    directe, BC livré, livraison directe chantier — appelants ASTK135 /
    ASTK98, via ce service, doctrine cross-app) SOLDE la réservation N14 du
    chantier : pour chaque ``{produit_id: quantite}``, la réservation active
    non consommée est DÉCRÉMENTÉE de la quantité sortie (bornée à zéro) ; à 0
    elle est marquée consommée (``consomme=True``, ``date_consommation``) —
    `consume_reservations` à « Installé » ne sort donc plus que le
    RELIQUAT. Chaque solde laisse une note chatter « soldée par
    <référence> ».

    IDEMPOTENT par (référence, produit) : un rejeu avec la même référence ne
    décrémente jamais deux fois (marqueur porté par la note chatter, relu
    sous verrou). No-op pour un chantier annulé ou clôturé, une quantité
    nulle, ou un produit sans réservation active. À appeler DANS la
    transaction de la sortie. Renvoie le nombre de réservations modifiées.
    """
    from django.db import transaction
    from django.utils import timezone
    from .models import InstallationActivity

    if installation is None or not quantites_par_produit:
        return 0
    if (installation.annule
            or Installation.canonical_statut(installation.statut)
            == Installation.Statut.CLOTURE):
        return 0
    reference = str(reference or '').strip()
    modifiees = 0
    with transaction.atomic():
        for produit_id, quantite in quantites_par_produit.items():
            try:
                qte = int(quantite or 0)
            except (TypeError, ValueError):
                continue
            if not produit_id or qte <= 0:
                continue
            resa = (StockReservation.objects.select_for_update()
                    .select_related('produit')
                    .filter(installation=installation, produit_id=produit_id,
                            active=True, consomme=False)
                    .first())
            if resa is None:
                continue
            from .services_solde_vente import net_marqueurs_vente  # ASTK263
            if net_marqueurs_vente(installation, produit_id, reference) > 0:
                continue
            decompte = min(qte, resa.quantite)
            resa.quantite -= decompte
            changed = ['quantite']
            if resa.quantite <= 0:
                resa.consomme = True
                resa.date_consommation = timezone.now()
                changed += ['consomme', 'date_consommation']
            resa.save(update_fields=changed)
            ref_produit = (resa.produit.sku or resa.produit.nom
                           if resa.produit_id else produit_id)
            reste = (f', reste {resa.quantite} réservé(s)'
                     if resa.quantite > 0 else '')
            InstallationActivity.objects.create(
                company=installation.company, installation=installation,
                user=user, kind=InstallationActivity.Kind.NOTE,
                field=_MARQUEUR_SOLDE_VENTE, old_value=reference,
                # « <produit_id>:<quantité soldée> » — relu par
                # `_quantite_soldee_par_vente` (retournable YSTCK4, ASTK128).
                new_value=f'{produit_id}:{decompte}',
                body=(f'Réservation {ref_produit} soldée par {reference} '
                      f'({decompte} déjà sorti(s) par la vente{reste}).'))
            modifiees += 1
    return modifiees


# ── YSTCK4 — retour chantier : matériel non posé rapporté au dépôt ─────────
# La consommation (N14/F11) est à SENS UNIQUE : rien ne permettait de faire
# remonter le surplus non installé vers le dépôt. `RetourMateriel`/
# `RetourMaterielLigne` matérialisent le blueprint « retour = mouvement
# ENTRÉE référencé à la sortie d'origine, plafonné à ce qui a RÉELLEMENT été
# sorti pour ce chantier, jamais un ajustement positif libre ».

def _note_consommation_n14(installation):
    """Note des mouvements SORTIE posés par `consume_reservations` (N14) —
    UNE définition, relue par `_quantite_sortie_chantier` (ASTK128)."""
    return f'Consommation chantier {installation.reference}'


def _quantite_sortie_chantier(installation, produit_id):
    """Quantité TOTALE réellement sortie pour ce chantier pour ce produit.

    ASTK128 (C-ASTK-034) — TOUTES les sorties réelles du chantier :
      * F11 : somme des `ConsommationLigne.quantite_utilisee` validées
        (stock_applique) de toutes les interventions du chantier ;
      * N14 : les mouvements SORTIE de `consume_reservations` au passage
        « Installé » (référence du chantier, note N14), au montant réellement
        sorti (le manque CHT5 n'est pas compté) ;
      * les réservations soldées par une vente (`solder_reservations_vente`,
        ASTK120) : le matériel est sorti par la facture/BC/livraison.
    Les retours validés sont soustraits par `quantite_retournable`."""
    from decimal import Decimal
    from django.db.models import Sum
    from apps.stock.selectors import mouvements_par_reference
    from apps.stock.services import mouvement_type_sortie
    from .models import ConsommationLigne
    if installation.devis_id:  # AAPV18
        return _sorties_vente_du_chantier(installation, produit_id)
    f11 = (
        ConsommationLigne.objects
        .filter(consommation__intervention__installation=installation,
                produit_id=produit_id, stock_applique=True)
        .aggregate(total=Sum('quantite_utilisee'))['total']
    ) or Decimal('0')
    n14 = (
        mouvements_par_reference(installation.company, installation.reference)
        .filter(produit_id=produit_id,
                type_mouvement=mouvement_type_sortie(),
                note=_note_consommation_n14(installation))
        .aggregate(total=Sum('quantite'))['total']
    ) or 0
    return (Decimal(str(f11)) + Decimal(str(n14))
            + _quantite_soldee_par_vente(installation, produit_id))


def _quantite_soldee_par_vente(installation, produit_id):
    """ASTK128 — Σ des quantités de réservation soldées par une vente
    (marqueurs posés par `solder_reservations_vente`), NETTE des
    contre-marqueurs de réouverture (ASTK263)."""
    from .services_solde_vente import net_marqueurs_vente
    return net_marqueurs_vente(installation, produit_id)


def _quantite_deja_retournee(installation, produit_id):
    """Quantité déjà retournée (retours VALIDÉS uniquement) pour ce produit
    sur ce chantier — un brouillon non validé ne compte pas encore."""
    from decimal import Decimal
    from django.db.models import Sum
    from .models_retour_materiel import RetourMateriel, RetourMaterielLigne
    total = (
        RetourMaterielLigne.objects
        .filter(retour__installation=installation, produit_id=produit_id,
                retour__statut=RetourMateriel.Statut.VALIDE)
        .aggregate(total=Sum('quantite'))['total']
    )
    return total or Decimal('0')


def quantite_retournable(installation, produit_id):
    """Solde encore retournable pour ce produit sur ce chantier = sorti −
    déjà retourné (jamais négatif)."""
    from decimal import Decimal
    sortie = _quantite_sortie_chantier(installation, produit_id)
    retournee = _quantite_deja_retournee(installation, produit_id)
    return max(sortie - retournee, Decimal('0'))


def materiel_sorti_non_retourne(installation):
    """Le directeur peut tout (règle fondateur du 03/12/2026) — matériel SORTI
    du stock AU NOM DU CHANTIER et pas encore revenu : ce qui interdit de
    supprimer le chantier, même au Directeur (le journal de stock garderait
    des sorties rattachées à un chantier disparu).

    Compte les seules sorties PROPRES au chantier : la consommation terrain
    F11 validée (``stock_applique``) et la consommation N14 au passage
    « Installé » (référence + note du chantier), moins les retours de
    matériel VALIDÉS. Jamais les sorties de la VENTE (BC, facture, livraison
    sous les références du devis) : elles appartiennent à la vente, qui
    survit au chantier. Rend ``[(libellé produit, quantité)]`` des seuls
    soldes > 0, triés par libellé."""
    from decimal import Decimal
    from django.db.models import Sum
    from apps.stock.selectors import mouvements_par_reference
    from apps.stock.services import mouvement_type_sortie
    from .models import ConsommationLigne
    from .models_retour_materiel import RetourMateriel, RetourMaterielLigne

    soldes, libelles = {}, {}

    def _cumuler(lignes, signe):
        for ligne in lignes:
            pid = ligne['produit_id']
            if pid is None:
                continue
            libelles[pid] = (ligne.get('produit__sku') or ligne.get('produit__nom')
                             or str(pid))
            soldes[pid] = soldes.get(pid, Decimal('0')) + signe * Decimal(
                str(ligne['total'] or 0))

    champs = ('produit_id', 'produit__sku', 'produit__nom')
    _cumuler(ConsommationLigne.objects
             .filter(consommation__intervention__installation=installation,
                     stock_applique=True)
             .values(*champs).annotate(total=Sum('quantite_utilisee')), 1)
    _cumuler(mouvements_par_reference(installation.company,
                                      installation.reference)
             .filter(type_mouvement=mouvement_type_sortie(),
                     note=_note_consommation_n14(installation))
             .values(*champs).annotate(total=Sum('quantite')), 1)
    _cumuler(RetourMaterielLigne.objects
             .filter(retour__installation=installation,
                     retour__statut=RetourMateriel.Statut.VALIDE)
             .values(*champs).annotate(total=Sum('quantite')), -1)
    return sorted(((libelles[pid], qte) for pid, qte in soldes.items()
                   if qte > 0), key=lambda paire: paire[0])


@sous_verrou('retour')
def valider_retour_materiel(retour, user):
    """YSTCK4 — valide un retour BROUILLON : pour chaque ligne {produit,
    quantité}, refuse si la quantité dépasse le solde retournable (sorti −
    déjà retourné), puis poste UN `MouvementStock` ENTREE référencé
    `RETOUR-<reference-chantier>` (idempotent via `stock_applique`).
    Lève ValueError si une ligne dépasse le retournable. Renvoie le nombre de
    lignes appliquées au stock."""
    # ENF15 — deux validations concurrentes du MÊME retour passaient toutes
    # deux la garde de statut (lue avant la transaction) et postaient chacune
    # l'entrée de stock : ``sous_verrou`` verrouille et RELIT le retour.
    from apps.stock.selectors import lock_produit
    from apps.stock.services import (
        mouvement_type_entree, record_stock_movement,
    )
    from .models_retour_materiel import RetourMateriel

    if retour.statut == RetourMateriel.Statut.VALIDE:
        raise ValueError('Retour déjà validé.')

    installation = retour.installation
    lignes = list(retour.lignes.select_related('produit').all())
    cumul = {}  # AAPV49 — le retournable se compare au CUMUL par produit
    for ligne in lignes:
        if ligne.produit_id is not None:
            cumul[ligne.produit_id] = cumul.get(ligne.produit_id, Decimal('0')) + (
                ligne.quantite or Decimal('0'))
    for ligne in lignes:
        if ligne.produit_id is None:
            continue
        qte = cumul[ligne.produit_id]
        retournable = quantite_retournable(installation, ligne.produit_id)
        if qte > retournable:
            raise ValueError(
                f'Quantité retournée ({qte}) supérieure à la quantité '
                f'réellement sortie pour ce chantier ({retournable}) pour '
                f'« {ligne.designation or ligne.produit_id} ».')

    applied = 0
    for ligne in lignes:
        if ligne.stock_applique or ligne.produit_id is None:
            continue
        qte = ligne.quantite or Decimal('0')
        if qte <= 0:
            ligne.stock_applique = True
            ligne.save(update_fields=['stock_applique'])
            continue
        produit = lock_produit(ligne.produit_id)
        qte_avant = produit.quantite_stock
        qte_apres = qte_avant + qte
        record_stock_movement(
            company=installation.company, produit=produit,
            type_mouvement=mouvement_type_entree(),
            quantite=qte,
            quantite_avant=qte_avant, quantite_apres=qte_apres,
            reference=f'RETOUR-{installation.reference}',
            note=f'Retour chantier {installation.reference}',
            created_by=user)
        ligne.stock_applique = True
        ligne.save(update_fields=['stock_applique'])
        applied += 1
    retour.statut = RetourMateriel.Statut.VALIDE
    retour.valide_par = user
    from django.utils import timezone as _tz
    retour.valide_le = _tz.now()
    retour.save(update_fields=['statut', 'valide_par', 'valide_le'])
    return applied


def reserver_stock_recu_pour_chantier(*, reception):
    """YPROC10 — à la confirmation d'une réception fournisseur dont le BCF
    porte un ``chantier_origine`` (distinct de la destination de livraison
    XPUR23), crée/complète les ``StockReservation`` actives du chantier pour
    les produits/quantités REÇUS sur cette réception (ASTK121 : complète
    seulement — ``max(existante, reçu plafonné)``, jamais une réduction ;
    ERR-ASTK121 : reçu net du déjà sorti, plafonné à besoin − déjà sorti).

    Plafonné à la quantité COMMANDÉE sur la ligne de BCF (posée par
    ``draft_bcf_for_shortfall`` = le manque au moment du brouillon — jamais de
    sur-réservation même si la réception dépasse ce qui était commandé) et à
    la quantité cumulée réellement REÇUE sur cette ligne
    (``ligne_commande.quantite_recue``, déjà tenue à jour par
    ``confirm_reception_fournisseur`` et stable entre deux appels : ne
    dépend PAS du stock live, qu'on ne recalcule donc jamais ici). La
    réservation est donc une fonction PURE de données déjà persistées → un
    rejeu du même événement (ou une confirmation partielle suivie d'une
    autre) retombe toujours sur la même valeur plafond, jamais une addition
    en boucle. No-op silencieux si le BCF n'a aucun ``chantier_origine``
    (comportement historique inchangé). Renvoie le nombre de réservations
    créées/modifiées."""
    bc = reception.bon_commande
    if bc is None or not getattr(bc, 'chantier_origine_id', None):
        return 0
    installation = bc.chantier_origine
    if not chantier_peut_reserver(installation):
        return 0

    # Plafond stable par produit = la quantité commandée sur CETTE ligne de
    # BCF (le manque figé au brouillon), et le « réalisé » = la quantité
    # cumulée reçue sur cette même ligne (toutes réceptions confondues).
    plafonds = {}
    recu_cumule_par_produit = {}
    for ligne in reception.lignes.select_related('ligne_commande').all():
        if ligne.produit_id is None:
            continue
        ligne_cmd = ligne.ligne_commande
        ligne_cmd.refresh_from_db()
        plafonds[ligne.produit_id] = max(
            plafonds.get(ligne.produit_id, 0), int(ligne_cmd.quantite or 0))
        recu_cumule_par_produit[ligne.produit_id] = max(
            recu_cumule_par_produit.get(ligne.produit_id, 0),
            int(ligne_cmd.quantite_recue or 0))

    if not plafonds:
        return 0

    # ERR-ASTK121 — le reçu cumulé inclut ce qui est DÉJÀ SORTI pour ce
    # chantier (vente partielle soldée, F11) : sans le retrancher, une
    # réception après une sortie partielle re-réservait le sorti et
    # « Installé » le sortait une seconde fois. On ne réserve que
    # ``reçu − déjà sorti``, plafonné à ``besoin − déjà sorti`` quand le
    # produit figure à la nomenclature (même règle que `_poser_reservation_ecart`).
    besoins = _bom_quantities(installation)

    count = 0
    for produit_id, plafond in plafonds.items():
        if plafond <= 0:
            continue
        deja_sorti = quantite_deja_sortie_chantier(installation, produit_id)
        qte_a_reserver = min(
            recu_cumule_par_produit.get(produit_id, 0), plafond) - deja_sorti
        if produit_id in besoins:
            qte_a_reserver = min(
                qte_a_reserver, int(besoins[produit_id]) - deja_sorti)
        if qte_a_reserver <= 0:
            continue
        resa, created = StockReservation.objects.get_or_create(
            installation=installation, produit_id=produit_id,
            defaults={'company': installation.company,
                      'quantite': qte_a_reserver})
        if created:
            count += 1
            continue
        if resa.consomme:
            # Réservation déjà consommée : ne jamais la rouvrir ici (le
            # stock a déjà été décrémenté pour ce chantier).
            continue
        # Fonction pure du plafond : un rejeu retombe sur la même valeur
        # (jamais d'addition), une réception ultérieure ne fait que monter
        # jusqu'au plafond.
        # ASTK121 (C-ASTK-029) — la réception ne fait que COMPLÉTER la
        # réservation : max(existante, reçu plafonné), jamais la RÉDUIRE (la
        # réservation N14 du besoin total du chantier n'est plus ramenée au
        # seul reçu).
        existante = resa.quantite if resa.active else 0
        nouvelle = max(existante, qte_a_reserver)
        if nouvelle != resa.quantite or not resa.active:
            resa.quantite = nouvelle
            resa.active = True
            resa.save(update_fields=['quantite', 'active'])
            count += 1
    return count


# ── YDOCF7 — Réservation de stock DEPUIS UN BonCommande (BC) ────────────────
# `bons-commande/{id}/confirmer` ne réservait rien (le stock n'était touché
# qu'à `marquer-livre`, décrément direct) : entre confirmation et livraison,
# deux BC confirmés pouvaient promettre le même stock. Ces fonctions
# réutilisent le mécanisme N14 EXISTANT (`StockReservation` — même modèle,
# mêmes gardes idempotentes) plutôt que d'en inventer un second : un BC
# rattaché à un chantier (via son devis ou directement) réserve sur CE
# chantier ; un BC sans chantier (devis pas encore accepté / BC manuel) est
# un no-op sûr (rien à réserver dessus, comportement identique à avant).
# Toujours derrière le toggle société `reserver_stock_bc` (défaut OFF) —
# l'appelant (views/bon_commande.py) vérifie le toggle avant d'appeler.

def _installation_pour_bc(bon_commande):
    """Chantier associé à ce BC — direct, sinon via son devis d'origine.
    Renvoie None si aucun chantier n'existe (BC sans chantier : no-op sûr)."""
    inst = Installation.objects.filter(bon_commande=bon_commande).first()
    if inst is not None:
        return inst
    if bon_commande.devis_id:
        inst = Installation.objects.filter(
            devis_id=bon_commande.devis_id).first()
    return inst


def _bc_quantities(bon_commande):
    """Quantités entières par produit à réserver pour un BC : la nomenclature
    GELÉE du chantier du BC (`_bom_quantities` — option RETENUE seulement,
    déjà ×N villas pour un devis ×N), mêmes lignes que celles que la
    livraison consomme (toggle ON : `consommer_reservation_bc`).

    ASTK122 (C-ASTK-030) — relisait TOUTES les lignes du devis : sur un devis
    à deux options accepté « sans batterie », la batterie et l'onduleur
    hybride non retenus étaient réservés puis sortis à la livraison. Sans
    chantier encore (devis pas encore converti en chantier), la même
    nomenclature est calculée depuis le devis (`_freeze_bom` : option
    retenue × N) — jamais toutes ses lignes."""
    installation = _installation_pour_bc(bon_commande)
    if installation is not None and installation.bom:
        return _bom_quantities(installation)
    # Chantier sans nomenclature gelée (créé hors `create_installation_from
    # _devis`) ou pas encore de chantier : même calcul depuis le devis.
    if not bon_commande.devis_id:
        return {}
    return _quantites_depuis_bom(_freeze_bom(bon_commande.devis))


def reserver_stock_depuis_bc(bon_commande):
    """YDOCF7 — réserve le stock des lignes du BC à sa CONFIRMATION.

    No-op sûr (renvoie []) si le BC n'a aucun chantier associé — un chantier
    n'existe qu'une fois le devis d'origine accepté ; un BC antérieur à cette
    étape (rare) reste un simple document sans effet sur le stock, comme
    avant ce toggle. Réutilise `StockReservation` (mêmes gardes qu'un
    chantier : idempotent, jamais deux réservations pour le même (chantier,
    produit))."""
    installation = _installation_pour_bc(bon_commande)
    if not chantier_peut_reserver(installation):
        return []
    besoins = _bc_quantities(bon_commande)
    if not besoins:
        return []
    from apps.stock.selectors import valid_produit_ids
    valid_ids = valid_produit_ids(installation.company, list(besoins))
    reservations = []
    for produit_id, qte in besoins.items():
        if produit_id not in valid_ids:
            continue
        # ACHT1 — même prédicat « déjà sorti » que `seed_reservations` :
        # le BC confirmé ne réserve que l'écart.
        reservations.append(
            _poser_reservation_ecart(installation, produit_id, qte))
    return reservations


def liberer_reservation_bc(bon_commande):
    """YDOCF7 — libère les réservations du chantier du BC à son ANNULATION.

    No-op sûr si aucun chantier associé. Ne touche jamais une réservation
    déjà consommée (mécanisme `release_reservations` réutilisé tel quel).

    ASTK123 (C-ASTK-031) — no-op tant que le chantier est VIVANT (ni annulé
    ni clôturé, `chantier_peut_reserver`) : annuler un BC ne retire plus au
    chantier la réservation de son propre besoin (N14). La libération d'un
    chantier mort reste celle de son annulation/clôture."""
    installation = _installation_pour_bc(bon_commande)
    if installation is None or chantier_peut_reserver(installation):
        return 0
    return release_reservations(installation)


def consommer_reservation_bc(bon_commande, user):
    """YDOCF7 — solde (consomme) les réservations du chantier du BC à sa
    LIVRAISON, au lieu d'un second décrément direct (double décrément évité :
    l'appelant, quand le toggle est ON, appelle CECI au lieu de sortir le
    stock lui-même). No-op sûr si aucun chantier associé."""
    installation = _installation_pour_bc(bon_commande)
    if installation is None:
        return 0
    return consume_reservations(installation, user)


# ── FG71 — Synthèse de coût / marge par chantier (INTERNE, jamais client) ─────
# Assemble la main-d'œuvre (jours estimés/réels), le coût matériel prévu (BoM
# gelé) vs réel (consommation terrain F11), et le total du devis, en une vue de
# marge. STRICTEMENT INTERNE : s'appuie sur `Produit.prix_achat` (interdit de
# bannière sur tout document client). Endpoint réservé admin (cf. la vue).

def _dec(value):
    from decimal import Decimal, InvalidOperation
    if value is None:
        return Decimal('0')
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal('0')


def _bom_material_cost(installation):
    """Coût matériel PRÉVU = somme(quantité BoM gelé × prix_achat catalogue).
    Les lignes sans produit catalogue sont ignorées (pas de prix d'achat)."""
    from decimal import Decimal
    from apps.stock.selectors import get_produit_scoped
    total = Decimal('0')
    detail = []
    for ligne in (installation.bom or []):
        if not isinstance(ligne, dict):
            continue
        produit_id = ligne.get('produit_id')
        if not produit_id:
            continue
        produit = get_produit_scoped(installation.company, produit_id)
        if produit is None:
            continue
        qte = _dec(ligne.get('quantite'))
        prix = _dec(getattr(produit, 'prix_achat', 0))
        cout = qte * prix
        total += cout
        detail.append({
            'produit_id': produit_id,
            'designation': ligne.get('designation') or produit.nom,
            'quantite': float(qte),
            'prix_achat': float(prix),
            'cout': float(cout),
        })
    return total, detail


def _consommation_material_cost(installation):
    """Coût matériel RÉEL = somme(quantité_utilisée × prix_achat) sur les
    réconciliations de consommation VALIDÉES (F11) des interventions du chantier.
    None si aucune réconciliation validée n'existe (→ on retombe sur le prévu)."""
    from decimal import Decimal
    lignes = []
    has_validee = False
    for interv in installation.interventions.all():
        conso = getattr(interv, 'consommation', None)
        if conso is None or not conso.valide:
            continue
        has_validee = True
        lignes.extend(conso.lignes.select_related('produit').all())
    if not has_validee:
        return None, []
    total = Decimal('0')
    detail = []
    for li in lignes:
        produit = li.produit
        prix = _dec(getattr(produit, 'prix_achat', 0)) if produit else Decimal('0')
        qte = _dec(li.quantite_utilisee)
        cout = qte * prix
        total += cout
        detail.append({
            'produit_id': li.produit_id,
            'designation': li.designation,
            'quantite_utilisee': float(qte),
            'prix_achat': float(prix),
            'cout': float(cout),
            'hors_nomenclature': li.hors_nomenclature,
        })
    return total, detail


def compute_chantier_cout(installation, tarif_jour=None):
    """FG71 — synthèse coût / marge d'un chantier (INTERNE, admin-only).

    Renvoie un dict :
      labour: jours estimés/réels + coût (si `tarif_jour` fourni, en MAD/jour) ;
      materiel: coût prévu (BoM gelé) + coût réel (consommation validée, si
        dispo) + écart ; chaque poste détaillé ;
      devis_total_ht / devis_total_ttc : le total du devis source (None sans
        devis) ;
      marge: total_ht − coût matériel (réel si dispo sinon prévu) − coût
        main-d'œuvre, + le taux (% du HT). None si le HT est inconnu.

    `Produit.prix_achat` est INTERNE : ce résultat ne doit jamais alimenter un
    document client (l'endpoint est réservé admin)."""
    from decimal import Decimal
    labour_estime = _dec(installation.labour_jours_estimes)
    labour_reel = _dec(installation.labour_jours_reels)
    tarif = _dec(tarif_jour) if tarif_jour not in (None, '') else None
    labour_cout_estime = (labour_estime * tarif) if tarif is not None else None
    labour_cout_reel = (labour_reel * tarif) if tarif is not None else None

    cout_prevu, detail_prevu = _bom_material_cost(installation)
    cout_reel, detail_reel = _consommation_material_cost(installation)
    materiel_retenu = cout_reel if cout_reel is not None else cout_prevu

    devis = installation.devis
    total_ht = None
    total_ttc = None
    if devis is not None:
        try:
            total_ht = _dec(devis.total_ht)
            total_ttc = _dec(devis.total_ttc)
        except Exception:  # pragma: no cover - défensif
            logger.warning("installations.compute_chantier_cout : exception ignorée", exc_info=True)
            total_ht = None

    marge = None
    marge_taux = None
    if total_ht is not None:
        cout_mo = labour_cout_reel if labour_cout_reel is not None else Decimal('0')
        marge = total_ht - materiel_retenu - cout_mo
        if total_ht != 0:
            marge_taux = float(round(marge / total_ht * 100, 1))

    return {
        'installation': installation.id,
        'reference': installation.reference,
        'labour': {
            'jours_estimes': float(labour_estime),
            'jours_reels': float(labour_reel),
            'tarif_jour': float(tarif) if tarif is not None else None,
            'cout_estime': float(labour_cout_estime)
            if labour_cout_estime is not None else None,
            'cout_reel': float(labour_cout_reel)
            if labour_cout_reel is not None else None,
        },
        'materiel': {
            'cout_prevu': float(cout_prevu),
            'cout_reel': float(cout_reel) if cout_reel is not None else None,
            'cout_retenu': float(materiel_retenu),
            'source_retenue': 'reel' if cout_reel is not None else 'prevu',
            'ecart': (float(cout_reel - cout_prevu)
                      if cout_reel is not None else None),
            'lignes_prevu': detail_prevu,
            'lignes_reel': detail_reel,
        },
        'devis_total_ht': float(total_ht) if total_ht is not None else None,
        'devis_total_ttc': float(total_ttc) if total_ttc is not None else None,
        'marge': float(marge) if marge is not None else None,
        'marge_taux': marge_taux,
    }


# ── CH1 — Étapes/gates configurables du cycle de vie chantier ─────────────────
# Le cycle de vie PV INTERNATIONAL est amorcé par société (idempotent, additif),
# puis entièrement configurable par le Directeur (ajout/retrait/réordonnancement,
# bloquant/consultatif, éléments requis). L'enum historique à 7 statuts
# (`Installation.statut`) N'EST PAS supprimé : chaque étape porte le statut
# hérité correspondant (`statut_legacy`), si bien que les effets de bord
# existants (consommation du stock à « Installé », remise de garantie/parc à
# « Réceptionné ») continuent de tirer, inchangés, sur les gates mappés.

_S = Installation.Statut

# (cle, libelle, statut_legacy, bloquant, exigences) — cycle de vie PV
# international. Toutes « système » (protégées contre la suppression, mais
# désactivables/réordonnables).
DEFAULT_LIFECYCLE_GATES = [
    ('etude_site', 'Visite technique (étude de site)', _S.SIGNE, False, {}),
    ('conception', 'Conception & ingénierie', _S.SIGNE, False, {}),
    ('autorisations', 'Autorisations & dossier 82-21', _S.SIGNE, True,
     {'exige_dossier': True}),
    ('approvisionnement', 'Approvisionnement matériel', _S.MATERIEL_COMMANDE,
     True, {'exige_materiel': True}),
    # CIQ623 — documents de sécurité exigés au montage, pour les NOUVEAUX
    # amorçages seulement (AUD313 : rien n'est semé implicitement). L'étape
    # reste NON bloquante par défaut (consultative, comportement historique
    # du franchissement) : le Directeur la rend bloquante dans Paramètres ;
    # pour un site pro, `_gardes_ci` exige ces documents dans tous les cas.
    ('montage_mecanique', 'Montage mécanique (structure & panneaux)',
     _S.EN_COURS, False, {'exige_hse': True}),
    ('installation_electrique', 'Installation électrique', _S.EN_COURS,
     False, {}),
    ('mise_en_service', 'Mise en service & essais (IEC 62446-1)', _S.INSTALLE,
     True, {'exige_tests': True}),
    ('inspection_raccordement', 'Inspection & raccordement réseau (PTO)',
     _S.INSTALLE, False, {}),
    ('remise_client', 'Remise au client (handover)', _S.RECEPTIONNE, True,
     {'exige_checklist': True, 'exige_series': True, 'exige_pack': True}),
    ('exploitation_maintenance', 'Exploitation & maintenance (O&M)',
     _S.CLOTURE, False, {}),
]

# Statut hérité CANONIQUE → clé de l'étape amorcée correspondante. Les statuts
# hérités hors entonnoir (a_planifier, pose…) passent d'abord par
# `Installation.canonical_statut`. Chaque statut historique mappe PROPREMENT
# sur une étape — aucun chantier existant n'est orphelin.
LEGACY_STATUT_TO_STAGE = {
    _S.SIGNE: 'etude_site',
    _S.MATERIEL_COMMANDE: 'approvisionnement',
    _S.PLANIFIE: 'montage_mecanique',
    _S.EN_COURS: 'montage_mecanique',
    _S.INSTALLE: 'mise_en_service',
    _S.RECEPTIONNE: 'remise_client',
    _S.CLOTURE: 'exploitation_maintenance',
}


def seed_stages(company):
    """CH1 — amorce le cycle de vie PV international de la société (idempotent,
    additif : ne touche jamais une étape existante — libellés, ordre, drapeaux
    et exigences édités par le Directeur sont préservés)."""
    if company is None:
        return []
    created = []
    for i, (cle, libelle, statut_legacy, bloquant, exiges) in enumerate(
            DEFAULT_LIFECYCLE_GATES):
        stage, was_created = StageModele.objects.get_or_create(
            company=company, cle=cle,
            defaults={
                'libelle': libelle, 'ordre': i, 'bloquant': bloquant,
                'statut_legacy': statut_legacy, 'protege': True,
                'actif': True, **exiges,
            })
        if was_created:
            created.append(stage)
    return created


def stages_actifs(company):
    """Étapes ACTIVES de la société, ordonnées — LECTURE PURE.

    AUD313 : cette fonction n'amorce PLUS le cycle par défaut. Elle est
    appelée depuis des GET ouverts à tout rôle (liste des étapes CH5, onglet
    « Jalons » d'une fiche chantier) ; y semer les 10
    `DEFAULT_LIFECYCLE_GATES` faisait basculer `stages_configures()` à True
    pour TOUTE la société sur une simple consultation, activant 4 gates
    BLOQUANTS que personne n'avait configurés. L'amorçage a désormais un seul
    point d'entrée : l'action d'écriture `POST /etapes-chantier/amorcer/`,
    réservée au Directeur (`seed_stages`). Société non amorcée → liste vide,
    donc comportement historique strictement préservé."""
    if company is None:
        return []
    return list(StageModele.objects.filter(company=company, actif=True)
                .order_by('ordre', 'id'))


def stages_configures(company):
    """True si la société a AU MOINS une étape définie — c'est l'interrupteur
    de l'application des gates (CH2) : une société qui n'a jamais touché aux
    étapes garde EXACTEMENT le comportement historique (aucun blocage)."""
    if company is None:
        return False
    return StageModele.objects.filter(company=company, actif=True).exists()


def stage_pour_statut(company, statut):
    """Étape mappée pour un statut hérité (canonique ou non) — ou None.

    Résolution : la clé du mapping LEGACY_STATUT_TO_STAGE si l'étape existe et
    est active, sinon la PREMIÈRE étape active portant ce `statut_legacy`
    (couvre les étapes renommées/personnalisées par le Directeur)."""
    if company is None or not statut:
        return None
    canon = Installation.canonical_statut(statut)
    cle = LEGACY_STATUT_TO_STAGE.get(canon)
    if cle:
        stage = StageModele.objects.filter(
            company=company, cle=cle, actif=True).first()
        if stage is not None:
            return stage
    return (StageModele.objects
            .filter(company=company, statut_legacy=canon, actif=True)
            .order_by('ordre', 'id').first())


def etape_courante(installation):
    """Étape courante d'un chantier : son pointeur `etape` s'il est posé (et
    actif, même société), sinon l'étape DÉRIVÉE de son statut hérité — les
    chantiers d'avant CH1 fonctionnent donc sans migration de données."""
    stage = installation.etape
    if (stage is not None and stage.actif
            and stage.company_id == installation.company_id):
        return stage
    return stage_pour_statut(installation.company, installation.statut)


def sync_etape_from_statut(installation):
    """Aligne le pointeur `etape` sur le statut hérité après un changement de
    statut par l'ancien flux (PATCH statut / mise-en-service) : les deux
    couches ne divergent jamais. Sans étape configurée → no-op."""
    stage = stage_pour_statut(installation.company, installation.statut)
    if stage is not None and installation.etape_id != stage.id:
        installation.etape = stage
        installation.save(update_fields=['etape'])
    return stage


# ── FG77 — Contrôle de préparation avant pose (readiness) ─────────────────────
# Avant de lancer la pose (passage à « En cours »), rien ne vérifie la
# disponibilité matériel ni l'état du dossier loi 82-21. Ce sélecteur AVISE
# (advisory) : il agrège le manque matériel (via besoin-materiel), l'état du
# dossier réglementaire et la date de planification en une checklist + un verdict
# « prêt / non prêt » destiné à une bannière. Il ne bloque RIEN par lui-même —
# l'appel reste autorisé ; le frontend peut proposer un override-à-confirmer.

def compute_chantier_readiness(installation, besoins=None):
    """FG77 — état de préparation avant pose d'un chantier (lecture seule).

    ``besoins`` (optionnel) : le ``compute_besoin_materiel`` déjà calculé par
    l'appelant (revue chantier 26/10/2026 — l'approvisionnement ne le
    recalcule pas). Seul un BCF ENVOYÉ y sécurise un manque.

    Renvoie un dict :
      pret (bool) : aucun bloqueur ;
      checks : [{cle, libelle, statut('ok'|'avertissement'|'bloquant'),
                 detail}] ;
      materiel : {nb_manques, manques:[{designation, manque}]} ;
      dossier : {regime, statut, requis(bool), ok(bool)} ;
      planning : {date_pose_prevue, defini(bool)}.

    Bloqueurs (advisory) : un manque matériel ; un dossier réglementaire requis
    non encore approuvé. Avertissement : pas de date de pose planifiée."""
    from apps.stock.services import compute_besoin_materiel

    checks = []

    # ── Matériel ────────────────────────────────────────────────────────────
    if besoins is None:
        besoins = compute_besoin_materiel(installation)
    manques = [
        {'designation': b['designation'], 'manque': b['manque']}
        for b in besoins if b.get('manque', 0) > 0
    ]
    nb_manques = len(manques)
    if nb_manques:
        checks.append({
            'cle': 'materiel',
            'libelle': 'Disponibilité du matériel',
            'statut': 'bloquant',
            'detail': f'{nb_manques} référence(s) en pénurie.',
        })
    else:
        checks.append({
            'cle': 'materiel',
            'libelle': 'Disponibilité du matériel',
            'statut': 'ok',
            'detail': 'Tout le matériel requis est disponible.',
        })

    # ── Dossier réglementaire loi 82-21 ──────────────────────────────────────
    regime = installation.regime_8221
    # CIQ617 — état UNIQUE : le dossier réglementaire s'il existe, sinon la
    # saisie chantier ; un dossier refusé n'est jamais « en règle ».
    dossier_statut, dossier_refuse, _resume = etat_dossier_8221(installation)
    NON_CONCERNE = Installation.Regime8221.NON_CONCERNE
    dossier_requis = regime != NON_CONCERNE
    # « Approuvé » ou « Compteur posé » = dossier en règle pour démarrer.
    dossier_ok = (not dossier_requis) or (
        not dossier_refuse and dossier_statut in _STATUTS_CHANTIER_APPROUVES)
    statut_label = (RAISON_DOSSIER_REFUSE if dossier_refuse
                    else Installation.DossierStatut(dossier_statut).label)
    if not dossier_requis:
        checks.append({
            'cle': 'dossier',
            'libelle': 'Dossier réglementaire (loi 82-21)',
            'statut': 'ok',
            'detail': 'Non concerné.',
        })
    elif dossier_ok:
        checks.append({
            'cle': 'dossier',
            'libelle': 'Dossier réglementaire (loi 82-21)',
            'statut': 'ok',
            'detail': statut_label,
        })
    else:
        checks.append({
            'cle': 'dossier',
            'libelle': 'Dossier réglementaire (loi 82-21)',
            'statut': 'bloquant',
            'detail': ('Dossier requis non approuvé '
                       f'({statut_label}).'),
        })

    # ── Planning ──────────────────────────────────────────────────────────────
    planning_defini = installation.date_pose_prevue is not None
    checks.append({
        'cle': 'planning',
        'libelle': 'Date de pose planifiée',
        'statut': 'ok' if planning_defini else 'avertissement',
        'detail': (str(installation.date_pose_prevue) if planning_defini
                   else 'Aucune date de pose prévue.'),
    })

    pret = not any(c['statut'] == 'bloquant' for c in checks)
    return {
        'installation': installation.id,
        'reference': installation.reference,
        'pret': pret,
        'checks': checks,
        'materiel': {'nb_manques': nb_manques, 'manques': manques},
        'dossier': {
            'regime': regime,
            'statut': dossier_statut,
            'requis': dossier_requis,
            'ok': dossier_ok,
        },
        'planning': {
            'date_pose_prevue': (str(installation.date_pose_prevue)
                                 if planning_defini else None),
            'defini': planning_defini,
        },
    }


# ── CH2 — Gates BLOQUANTS : application des exigences d'étape ────────────────
# Le contrôle consultatif FG77 devient APPLIQUÉ : une étape marquée `bloquant`
# ne peut pas être franchie tant que ses éléments requis (`exige_*`) ne sont
# pas réunis. Les étapes non bloquantes restent PUREMENT consultatives.
# INTERRUPTEUR : une société sans étape configurée (`stages_configures` False)
# garde EXACTEMENT le comportement historique.

def _gate_check_checklist(installation, stage=None):
    """Toutes les étapes de checklist du chantier sont faites.

    CHT23 — ADDITIF : quand ``stage.checklist_pct_min`` (défaut 100) est
    abaissé, un pourcentage de complétion suffit (« ≥ pct », comparaison en
    entiers pour éviter tout arrondi flottant). Au défaut 100, le
    comportement est OCTET POUR OCTET l'ancien (toutes faites, sinon la
    même liste/le même message)."""
    items = ensure_checklist_items(installation)
    manquants = [it.libelle for it in items if not it.fait]
    pct_min = getattr(stage, 'checklist_pct_min', 100) if stage is not None else 100
    if pct_min is None or pct_min >= 100 or not items:
        if manquants:
            return ("Checklist incomplète : "
                    + ", ".join(manquants[:5])
                    + (" …" if len(manquants) > 5 else "") + ".")
        return None
    nb_faits = len(items) - len(manquants)
    if nb_faits * 100 >= pct_min * len(items):
        return None
    return (
        f"Checklist incomplète ({nb_faits}/{len(items)}, {pct_min}% requis) : "
        + ", ".join(manquants[:5])
        + (" …" if len(manquants) > 5 else "") + ".")


def _gate_check_photos(installation, stage=None):
    """Les étapes de checklist à PHOTO OBLIGATOIRE (FG76) sont faites.

    CHT23 — ADDITIF : quand ``stage.photos_min`` (défaut 0) est renseigné,
    AJOUTE une contrainte de comptage RÉEL des photos déposées sur le
    chantier (``records.Attachment`` via ``selectors.chantier_photos`` —
    même source que ``PhotoChecklistMeta``/la galerie). Au défaut 0, le
    comportement est OCTET POUR OCTET l'ancien."""
    items = ensure_checklist_items(installation)
    manquants = [it.libelle for it in items
                 if it.photo_obligatoire and not it.fait]
    if manquants:
        return ("Photos requises manquantes : " + ", ".join(manquants) + ".")
    photos_min = getattr(stage, 'photos_min', 0) if stage is not None else 0
    if photos_min:
        from .selectors import chantier_photos
        nb = chantier_photos(installation.company, installation.id).count()
        if nb < photos_min:
            return f"Photos insuffisantes : {nb}/{photos_min} requises."
    return None


# ── CIQ633 — numéros de série : lot atomique, chaîne, gate C&I ──────────────
#: Produits SUIVIS d'un site pro : (clé, mots-clés de désignation alignés sur
#: ``quote_engine/builder.py``, libellé singulier). Le gate exige autant de
#: séries que la quantité GELÉE de la nomenclature, sauf « non relevé + motif ».
SERIES_SUIVIES_CI = (
    ('module', ('module', 'panneau'), 'module'),
    ('onduleur', ('onduleur',), 'onduleur'),
    ('compteur', ('compteur',), 'compteur'),
)
#: Désignations d'accessoires qui contiennent un mot suivi sans en être un.
_SERIES_EXCLUS = ('support', 'structure', 'fixation', 'rail', 'câble',
                  'cable', 'coffret', 'connecteur', 'bride')
_ENTETES_SERIES = ('serie', 'série', 'numero_serie', 'numéro de série',
                   'n° de série', 'n°', 'sn')


def _type_serie_suivie(designation):
    """CIQ633 — clé du produit suivi (module/onduleur/compteur) d'une ligne
    de nomenclature, ``None`` pour tout autre produit."""
    texte = str(designation or '').lower()
    if any(mot in texte for mot in _SERIES_EXCLUS):
        return None
    for cle, mots, _libelle in SERIES_SUIVIES_CI:
        if any(mot in texte for mot in mots):
            return cle
    return None


def series_attendues_ci(installation):
    """CIQ633 — ``{produit_id: (clé, quantité gelée)}`` des produits suivis
    de la nomenclature GELÉE (lignes sans produit ignorées)."""
    attendues = {}
    for ligne in (installation.bom or []):
        ligne = ligne or {}
        cle = _type_serie_suivie(ligne.get('designation'))
        produit_id = ligne.get('produit_id')
        if cle is None or not produit_id:
            continue
        try:
            quantite = int(Decimal(str(ligne.get('quantite') or 0)))
        except (ArithmeticError, ValueError):
            quantite = 0
        if quantite <= 0:
            continue
        _cle, deja = attendues.get(produit_id, (cle, 0))
        attendues[produit_id] = (cle, deja + quantite)
    return attendues


def series_manquantes_ci(installation):
    """CIQ633 — ``[(clé, manquantes)]`` : séries encore à relever par produit
    suivi, un « non relevé + motif » levant la garde du produit."""
    non_releves = installation.series_non_relevees or {}
    manquantes = []
    for produit_id, (cle, quantite) in series_attendues_ci(
            installation).items():
        if str(non_releves.get(str(produit_id)) or '').strip():
            continue
        releves = (installation.equipements
                   .filter(produit_id=produit_id)
                   .exclude(numero_serie__isnull=True)
                   .exclude(numero_serie='').count())
        if releves < quantite:
            manquantes.append((cle, quantite - releves))
    return manquantes


def _libelle_series_manquantes(cle, nombre):
    if nombre == 1:
        return f"1 série de {cle} manquante"
    return f"{nombre} séries de {cle} manquantes"


def lire_lignes_series(texte, produit_defaut=None):
    """CIQ633 — lignes d'un collage ou d'un CSV : une ligne = une série +
    un libellé de chaîne facultatif (séparateur ``;``, tabulation ou
    virgule). Lignes vides et ligne d'en-tête ignorées."""
    lignes = []
    for brut in str(texte or '').splitlines():
        brut = brut.strip()
        if not brut:
            continue
        morceaux = [m.strip() for m in re.split(r'[;\t,]', brut)]
        serie = morceaux[0] if morceaux else ''
        if not serie or serie.lower() in _ENTETES_SERIES:
            continue
        chaine = morceaux[1] if len(morceaux) > 1 else ''
        ligne = {'produit': produit_defaut, 'numero_serie': serie}
        if chaine:
            ligne['chaine'] = chaine
        lignes.append(ligne)
    return lignes


def enregistrer_series_lot(installation, lignes, user=None):
    """CIQ633 — crée les équipements d'un lot de séries dans UNE transaction
    et renvoie un résultat PAR LIGNE (``cree`` | ``doublon`` | ``autre_societe``
    | ``erreur``), jamais d'exception : un doublon n'interrompt pas le lot.
    La chaîne éventuelle est gardée dans la note de l'équipement (plan des
    chaînes)."""
    from django.db import transaction
    from django.utils import timezone

    from apps.sav.services import assurer_equipement_chantier

    from .services_bornes import produit_scope_ou_none

    resultats = []
    with transaction.atomic():
        for index, ligne in enumerate(lignes or [], start=1):
            ligne = ligne or {}
            serie = str(ligne.get('numero_serie') or '').strip()
            chaine = str(ligne.get('chaine') or '').strip()
            resultat = {'ligne': index, 'numero_serie': serie or None,
                        'produit': ligne.get('produit'), 'statut': 'erreur',
                        'message': None}
            resultats.append(resultat)
            if len(serie) > 120:  # colonne Equipement.numero_serie (CharField 120)
                resultat['message'] = "Numéro de série trop long (120 signes max)."
                continue
            produit = produit_scope_ou_none(
                installation.company, ligne.get('produit'))
            if produit is None:
                resultat['statut'] = 'autre_societe'
                resultat['message'] = "Produit inconnu de cette société."
                continue
            # ACHT47 — MÊME écrivain unique du parc que la poussée des
            # relevés d'intervention : date de pose = date de réception.
            from . import field_capture
            statut_parc, equip = assurer_equipement_chantier(
                company=installation.company, installation=installation,
                produit=produit, numero_serie=serie or None,
                quantite_ligne=field_capture._quantites_bom_par_produit(
                    installation).get(produit.id, 1),
                date_pose=(installation.date_reception
                           or installation.date_pose_reelle
                           or timezone.localdate()),
                created_by=user)
            if statut_parc == 'doublon':
                resultat['statut'] = 'doublon'
                resultat['message'] = "Numéro de série déjà enregistré."
                continue
            if chaine and equip is not None:
                equip.note = f"Chaîne : {chaine}"
                equip.save(update_fields=['note'])
            resultat['statut'] = 'cree'
            resultat['message'] = None
    return resultats


def _gate_check_series(installation, stage=None):
    """Au moins un n° de série / équipement relevé quand la checklist du
    chantier comporte une étape de capture de série (N9).

    CIQ633 — site pro : autant de séries que la quantité GELÉE des produits
    suivis (modules, onduleurs, compteur), ou un « non relevé + motif » par
    produit ; résidentiel inchangé."""
    if est_chantier_industriel(installation):
        if series_attendues_ci(installation):
            manquantes = series_manquantes_ci(installation)
            if not manquantes:
                return None
            return ("Séries manquantes : " + ", ".join(
                _libelle_series_manquantes(cle, nombre)
                for cle, nombre in manquantes) + ".")
    items = ensure_checklist_items(installation)
    if not any(it.capture_serie for it in items):
        return None  # aucun relevé de série attendu sur ce chantier.
    if installation.equipements.exists():
        return None
    from .models import ComponentSerial
    if ComponentSerial.objects.filter(
            intervention__installation=installation).exists():
        return None
    return ("Aucun n° de série relevé (panneaux/onduleur) alors que la "
            "checklist du chantier en attend.")


#: ACSV24 — fiche IEC structurée (CH3, 02/07/2026) : plus de repli `mes_*` après.
DATE_RECETTE_STRUCTUREE = _dt.datetime(2026, 7, 2, tzinfo=_dt.timezone.utc)


def _gate_check_tests(installation, stage=None):
    """CH3 — une fiche de recette IEC 62446-1 PASSÉE (conforme / conforme avec
    réserves) est requise pour franchir le gate « Mise en service ».

    Repli historique : si aucune fiche structurée n'a encore été ouverte mais
    que les champs libres `mes_*` / la date de mise en service portent déjà des
    valeurs (chantiers d'avant CH3), on considère l'essai enregistré — aucun
    chantier existant n'est bloqué rétroactivement.

    AGR610 — chantier AGRICOLE (pompage) : jugé sur la RECETTE POMPAGE
    (AGR608), jamais sur IEC 62446-1. Une fiche IEC seule ne suffit pas ;
    pas de repli `mes_*`."""
    if (installation.type_installation
            == Installation.TypeInstallation.AGRICOLE):
        from .models import RecettePompage
        recette = RecettePompage.objects.filter(
            installation=installation).first()
        if recette is None:
            return "Recette pompage non enregistrée."
        if not recette.passe:
            return ("Recette pompage non conforme "
                    f"({recette.get_resultat_display()}).")
        return None
    record = getattr(installation, 'commissioning_record', None)
    if record is not None:
        if record.passe:
            return None
        return ("Fiche de recette IEC 62446-1 non conforme "
                f"({record.get_resultat_display()}).")
    # Aucune fiche structurée : repli sur la saisie historique (chantiers d'avant CH3).
    if (installation.date_creation and installation.date_creation < DATE_RECETTE_STRUCTUREE) and (
            installation.date_mise_en_service
            or installation.mes_production_test is not None
            or installation.mes_tension is not None):
        return None
    return "Fiche de recette IEC 62446-1 non enregistrée."


def _gate_check_materiel(installation, stage=None):
    """Aucune pénurie sur le besoin matériel du chantier (FG77, appliqué)."""
    from apps.stock.services import compute_besoin_materiel
    besoins = compute_besoin_materiel(installation)
    manques = [b['designation'] for b in besoins if b.get('manque', 0) > 0]
    if manques:
        return ("Matériel en pénurie : "
                + ", ".join(manques[:5])
                + (" …" if len(manques) > 5 else "") + ".")
    return None


# AGR625 — régime « déclaration hors réseau » (loi 82-21, art. 3, posé par
# AGR602) : guichet et modalités NON sourcés (décret 2.25.100 non lu, AGRM14)
# → le gate dossier ne BLOQUE PAS ce régime, il AVERTIT seulement.
AVERTISSEMENT_DECLARATION_HORS_RESEAU = (
    "Déclaration hors réseau, art. 3 : modalités fixées par voie "
    "réglementaire, à vérifier")
REFERENCE_DECLARATION_HORS_RESEAU = (
    "Déclaration art. 3 — modalités à préciser")


def est_hors_reseau(installation):
    """AGR625 — chantier non raccordé au réseau (champ AGR602 ou régime
    « déclaration hors réseau »)."""
    return (
        getattr(installation, 'raccordement_reseau', None)
        == Installation.RaccordementReseau.HORS_RESEAU
        or installation.regime_8221
        == Installation.Regime8221.DECLARATION_HORS_RESEAU)


def etape_sans_objet(installation, stage):
    """AGR625 — l'étape « Inspection & raccordement réseau (PTO) » est SANS
    OBJET pour un chantier hors réseau : jamais exigée."""
    return (getattr(stage, 'cle', None) == 'inspection_raccordement'
            and est_hors_reseau(installation))


def _gate_avertissements(installation, stage):
    """AGR625 — avertissements CONSULTATIFS d'une étape (jamais bloquants,
    jamais comptés dans les raisons)."""
    avertissements = []
    if (getattr(stage, 'exige_dossier', False)
            and installation.regime_8221
            == Installation.Regime8221.DECLARATION_HORS_RESEAU):
        avertissements.append(AVERTISSEMENT_DECLARATION_HORS_RESEAU)
    # CIQ621 — mise en service d'un site pro : le compteur intelligent est
    # posé par le distributeur (loi 82-21 art. 18-19) ; avertissement tant
    # que le comptage n'est pas posé, jamais un blocage.
    if (getattr(stage, 'cle', None) == 'mise_en_service'
            and est_chantier_ci_raccorde(installation)):
        statut, _refuse, _resume = etat_dossier_8221(installation)
        if statut != Installation.DossierStatut.COMPTEUR_POSE:
            avertissements.append(AVERTISSEMENT_COMPTEUR_DISTRIBUTEUR)
    # CIQ628 — les réserves non bloquantes ouvertes sont listées.
    if getattr(stage, 'exige_pack', False):
        avertissement = avertissement_reserves_ouvertes(installation)
        if avertissement:
            avertissements.append(avertissement)
    return avertissements


#: CIQ613 — motif du gate dossier pour un régime 82-21 encore inconnu.
RAISON_REGIME_A_QUALIFIER = "Régime 82-21 à qualifier."

# ── CIQ617 — UN SEUL état du dossier 82-21 : le dossier réglementaire ──────
# (``ventes.RegulatoryDossier``, 7 statuts) est la source ; le chantier n'en
# garde qu'un MIROIR (5 statuts), écrit par ``refleter_dossier_8221`` à chaque
# changement du dossier. Table de correspondance ÉCRITE ; un dossier REFUSÉ
# ne se reflète JAMAIS en « approuvé » (le gate cite « Dossier refusé »).
STATUT_DOSSIER_VERS_CHANTIER = {
    'en_constitution': 'a_deposer',
    'depose': 'depose',
    'en_instruction': 'depose',
    'complement_demande': 'depose',
    'approuve': 'approuve',
    'comptage_pose': 'compteur_pose',
    'refuse': 'a_deposer',
}
RAISON_DOSSIER_REFUSE = "Dossier refusé."
MESSAGE_STATUT_GERE_PAR_DOSSIER = (
    "Le statut se gère dans le dossier réglementaire.")
#: Champs du chantier en LECTURE SEULE tant qu'un dossier existe.
CHAMPS_MIROIR_8221 = (
    'regime_8221', 'dossier_statut', 'dossier_reference',
    'dossier_operateur', 'dossier_date_depot', 'dossier_date_approbation')
_STATUTS_DOSSIER_APPROUVES = ('approuve', 'comptage_pose')
_STATUTS_CHANTIER_APPROUVES = (
    Installation.DossierStatut.APPROUVE, Installation.DossierStatut.COMPTEUR_POSE)


def resume_dossier_8221(installation):
    """CIQ617 — état 82-21 du chantier : le ``resume`` du dossier
    réglementaire de son devis (``ventes.selectors.dossier_8221_resume``),
    sinon la saisie chantier (``source: 'saisie_chantier'``)."""
    if installation.devis_id and installation.company_id:
        from apps.ventes.selectors import dossier_8221_resume
        resume = dossier_8221_resume(installation.company,
                                     installation.devis_id)
        if resume is not None:
            return resume
    return {
        'source': 'saisie_chantier',
        'statut': installation.dossier_statut,
        'reference': installation.dossier_reference,
        'operateur': installation.dossier_operateur,
        'date_depot': (installation.dossier_date_depot.isoformat()
                       if installation.dossier_date_depot else None),
        'date_decision': (installation.dossier_date_approbation.isoformat()
                          if installation.dossier_date_approbation else None),
    }


def etat_dossier_8221(installation):
    """CIQ617 — (statut chantier effectif, refusé ?, résumé) lus du dossier
    quand il existe, sinon de la saisie chantier (comportement historique)."""
    resume = resume_dossier_8221(installation)
    if resume.get('source') != 'dossier':
        return installation.dossier_statut, False, resume
    statut = STATUT_DOSSIER_VERS_CHANTIER.get(
        resume.get('statut'), Installation.DossierStatut.A_DEPOSER)
    return statut, resume.get('statut') == 'refuse', resume


def _date_iso(valeur):
    from datetime import date
    if not valeur:
        return None
    try:
        return date.fromisoformat(str(valeur)[:10])
    except ValueError:
        return None


def refleter_dossier_8221(chantier_id, resume, company=None):
    """CIQ617 — écrit le MIROIR du dossier 82-21 sur le chantier
    (régime, statut via ``STATUT_DOSSIER_VERS_CHANTIER``, référence,
    opérateur, dates). Appel de SERVICE depuis ``ventes`` (jamais un import
    de modèle). ``company`` borne l'écriture : un chantier d'une autre
    société n'est jamais touché. Renvoie le chantier mis à jour, ou None."""
    if not chantier_id or not resume:
        return None
    qs = Installation.objects.filter(pk=chantier_id)
    if company is not None:
        qs = qs.filter(company=company)
    inst = qs.first()
    if inst is None:
        return None
    statut_dossier = resume.get('statut')
    valeurs = {
        'dossier_statut': STATUT_DOSSIER_VERS_CHANTIER.get(
            statut_dossier, Installation.DossierStatut.A_DEPOSER),
        'dossier_reference': resume.get('reference'),
        'dossier_operateur': resume.get('operateur'),
        'dossier_date_depot': _date_iso(resume.get('date_depot')),
        'dossier_date_approbation': (
            _date_iso(resume.get('date_decision'))
            if statut_dossier in _STATUTS_DOSSIER_APPROUVES else None),
    }
    regime = resume.get('regime')
    if regime in set(Installation.Regime8221.values):
        valeurs['regime_8221'] = regime
    changes = [champ for champ, val in valeurs.items()
               if getattr(inst, champ) != val]
    if changes:
        for champ in changes:
            setattr(inst, champ, valeurs[champ])
        inst.save(update_fields=changes + ['date_modification'])
    return inst


def _gate_check_dossier(installation, stage=None):
    """Dossier réglementaire loi 82-21 approuvé quand il est requis.

    CIQ617 — lit l'état UNIQUE (``etat_dossier_8221``) : le dossier
    réglementaire s'il existe, sinon la saisie chantier."""
    if installation.regime_8221 == Installation.Regime8221.NON_CONCERNE:
        return None
    if installation.regime_8221 == Installation.Regime8221.A_QUALIFIER:
        # CIQ613 — régime inconnu = jamais approuvé, quel que soit le statut.
        return RAISON_REGIME_A_QUALIFIER
    if (installation.regime_8221
            == Installation.Regime8221.DECLARATION_HORS_RESEAU):
        return None  # AGR625 — consultatif : voir `_gate_avertissements`.
    statut, refuse, _resume = etat_dossier_8221(installation)
    if refuse:
        return RAISON_DOSSIER_REFUSE
    if statut in _STATUTS_CHANTIER_APPROUVES:
        return None
    return ("Dossier loi 82-21 requis non approuvé "
            f"({Installation.DossierStatut(statut).label}).")


#: CIQ623 — documents de sécurité chantier exigés (QHSE reste parqué).
DOCUMENTS_HSE = (
    DocumentProjet.TypeDoc.PLAN_PREVENTION,
    DocumentProjet.TypeDoc.ANALYSE_RISQUES,
    DocumentProjet.TypeDoc.PERMIS_TRAVAIL_HAUTEUR,
)


def _gate_check_hse(installation, stage=None):
    """CIQ623 — plan de prévention, analyse de risques et permis de
    travail en hauteur présents sur le chantier, chacun avec au moins une
    révision ; sinon une raison FR les nomme. Aucun article ni montant."""
    presents = set(
        DocumentProjet.objects.filter(
            installation=installation, type_doc__in=DOCUMENTS_HSE,
            inst_revisions__isnull=False)
        .values_list('type_doc', flat=True))
    manquants = [DocumentProjet.TypeDoc(t).label for t in DOCUMENTS_HSE
                 if t not in presents]
    if manquants:
        return ("Documents de sécurité manquants : "
                + ", ".join(manquants) + ".")
    return None


def _gate_check_pack(installation, stage=None):
    """CH4 — le pack de remise client doit assembler ses pièces OBLIGATOIRES.

    Assemble (à blanc, sans persister) l'état du pack et rejette tant qu'une
    pièce obligatoire manque. Dégrade proprement : les pièces facultatives
    absentes ne bloquent pas."""
    resume = assemble_handover_pieces(installation)
    manquantes = [
        p['libelle'] + (f" ({p['detail']})" if p.get('detail') else '')
        for p in resume['pieces']
        if p.get('obligatoire') and not p.get('present')]
    raisons = []
    if manquantes:
        raisons.append(
            "Pack de remise incomplet : " + ", ".join(manquantes) + ".")
    # CIQ628 — une réserve BLOQUANTE ouverte refuse aussi la remise.
    raison_reserves = raison_reserves_bloquantes(installation)
    if raison_reserves:
        raisons.append(raison_reserves)
    return " ".join(raisons) or None


# ── CIQ628 — réserves de réception au niveau du chantier ───────────────────
def reserves_chantier_qs(installation):
    """CIQ628 — les réserves du chantier : celles posées sur le chantier
    (recette, réception) ET celles de ses interventions."""
    from django.db.models import Q
    from .models import Reserve
    return (Reserve.objects
            .filter(Q(installation=installation)
                    | Q(intervention__installation=installation))
            .order_by('statut', 'date_echeance', 'id'))


def reserves_ouvertes(installation, *, bloquantes=None):
    """CIQ628 — réserves OUVERTES du chantier (``bloquantes`` True/False
    filtre, None = toutes)."""
    from .models import Reserve
    qs = reserves_chantier_qs(installation).filter(
        statut=Reserve.Statut.OUVERTE)
    if bloquantes is not None:
        qs = qs.filter(bloquante=bloquantes)
    return list(qs)


def _descriptions_reserves(reserves):
    return " ; ".join(r.description or f'réserve {r.id}' for r in reserves)


def raison_reserves_bloquantes(installation):
    """CIQ628 — raison FR qui refuse la remise tant qu'une réserve
    BLOQUANTE est ouverte (descriptions citées), sinon ``None``."""
    bloquantes = reserves_ouvertes(installation, bloquantes=True)
    if not bloquantes:
        return None
    return ("Réserve(s) bloquante(s) non levée(s) : "
            + _descriptions_reserves(bloquantes) + ".")


def avertissement_reserves_ouvertes(installation):
    """CIQ628 — les réserves NON bloquantes ouvertes sont LISTÉES (jamais
    un blocage)."""
    autres = reserves_ouvertes(installation, bloquantes=False)
    if not autres:
        return None
    return "Réserve(s) ouverte(s) : " + _descriptions_reserves(autres) + "."


def reserve_contrat(reserve):
    """CIQ628 — une réserve au format du contrat ``recette_ci.json``
    (bloc ``reserves``)."""
    return {
        'id': reserve.id,
        'description': reserve.description or '',
        'origine': reserve.origine,
        'bloquante': reserve.bloquante,
        'date_echeance': (reserve.date_echeance.isoformat()
                          if reserve.date_echeance else None),
        'responsable': reserve.responsable or '',
        'statut': reserve.statut,
        'levee_le': (reserve.resolue_le.isoformat()
                     if reserve.resolue_le else None),
    }


def reserves_contrat(installation):
    """CIQ628 — bloc ``reserves`` du contrat pour un chantier."""
    return [reserve_contrat(r) for r in reserves_chantier_qs(installation)]


def creer_reserve_chantier(installation, user, *, description, origine,
                           bloquante=False, date_echeance=None,
                           responsable=''):
    """CIQ628 — crée une réserve posée sur le chantier ; ``company`` vient
    du chantier (jamais du corps). Journalisée au chatter."""
    from . import activity
    from .models import Reserve
    if bloquante and installation.date_reception_definitive:  # ACSV97
        from core.conflit_etat import ConflitEtat
        raise ConflitEtat(f'Réception définitive prononcée le {installation.date_reception_definitive:%d/%m/%Y} : '
                          'ouvrez un ticket SAV.')
    reserve = Reserve.objects.create(
        company=installation.company, installation=installation,
        description=description, origine=origine, bloquante=bool(bloquante),
        date_echeance=date_echeance, responsable=responsable or '',
        created_by=user)
    activity.log_note(
        installation, user,
        f"Réserve ajoutée ({reserve.get_origine_display()}"
        + (", bloquante" if reserve.bloquante else "")
        + f") : {description}")
    return reserve


def lever_reserve_chantier(reserve, user, *, resolution=''):
    """CIQ628 — lève une réserve (statut résolue, date, auteur)."""
    from django.utils import timezone

    from django.db import transaction

    from . import activity
    from .models import Reserve
    with transaction.atomic():  # ACSV40 — relue sous verrou : jamais levée deux fois
        verrou = Reserve.objects.select_for_update().get(pk=reserve.pk)
        if verrou.statut == Reserve.Statut.RESOLUE:
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat(f'Réserve déjà levée le {timezone.localtime(verrou.resolue_le):%d/%m/%Y}.'
                              if verrou.resolue_le else 'Réserve déjà levée.')
        verrou.statut = Reserve.Statut.RESOLUE
        verrou.resolue_le = timezone.now()
        verrou.levee_par = user if getattr(user, 'pk', None) else None
        if resolution:
            verrou.resolution = resolution
        verrou.save(update_fields=['statut', 'resolue_le', 'levee_par',
                                   'resolution', 'date_modification'])
    reserve.refresh_from_db()
    chantier = reserve.installation or getattr(
        reserve.intervention, 'installation', None)
    if chantier is not None:
        activity.log_note(chantier, user,
                          f"Réserve levée : {reserve.description}")
    _resoudre_ticket_de_reserve(reserve, user, chantier)
    return reserve


def _resoudre_ticket_de_reserve(reserve, user, chantier):
    """ACSV66 — lever une réserve résout le ticket SAV né d'elle (transition
    système) ; ticket déjà résolu/clos : rien ; transition refusée : note au
    chantier (la réserve reste levée)."""
    from . import activity
    ticket = reserve.ticket
    if ticket is None or ticket.statut in ('resolu', 'cloture'):
        return
    from apps.sav.services import TransitionTicketRefusee, appliquer_transition_ticket
    try:
        appliquer_transition_ticket(ticket, 'resolu', user, systeme=True)
    except TransitionTicketRefusee as exc:
        if chantier is not None:
            activity.log_note(chantier, user, f"Ticket {ticket.reference} non résolu : {exc}")


# ── CIQ629 — réception provisoire puis définitive ──────────────────────────
RAISON_DEFINITIVE_SANS_PROVISOIRE = (
    "Réception définitive impossible : la réception provisoire n'est pas "
    "prononcée.")


class ReceptionDefinitiveRefusee(Exception):
    """CIQ629 — la réception définitive est refusée (raison FR)."""


def date_definitive_prevue(installation):
    """CIQ629 — provisoire + ``delai_reception_definitive_mois`` (réglage
    société CIQ622, sans défaut) ; ``None`` si l'un des deux manque."""
    if installation.date_reception is None:
        return None
    from dateutil.relativedelta import relativedelta
    from apps.parametres.models import CompanyProfile
    delai = (CompanyProfile.get(installation.company).delai_reception_definitive_mois
             if installation.company_id is not None else None)
    if not delai:
        return None
    try:
        return installation.date_reception + relativedelta(months=delai)
    except (ValueError, OverflowError):  # ERR-ENF11 : hors calendrier = aucune date prévue (500 sinon)
        return None


def raison_refus_reception_definitive(installation, *, user=None, motif_derogation=''):
    """CIQ629 — raison FR qui refuse la définitive (pas de provisoire, ou
    réserves ouvertes listées), sinon ``None``. ACSV35 (D-ACSV-1) — aussi un
    chantier annulé, et avant la date prévue sauf dérogation Directeur motivée."""
    if installation.annule:
        return 'Réception définitive impossible : chantier annulé.'
    if installation.date_reception is None:
        return RAISON_DEFINITIVE_SANS_PROVISOIRE
    ouvertes = reserves_ouvertes(installation)
    if ouvertes:
        return ("Réception définitive impossible : réserve(s) non "
                "levée(s) : " + _descriptions_reserves(ouvertes) + ".")
    prevue = date_definitive_prevue(installation)
    from django.utils import timezone
    if prevue and timezone.localdate() < prevue and not (motif_derogation and est_directeur(user)):
        return (f'Réception définitive possible à partir du {prevue:%d/%m/%Y} ; '
                "avant, dérogation d'un Directeur avec motif.")
    return None


def reception_contrat(installation):
    """CIQ629 — bloc ``reception`` du contrat ``recette_ci.json``."""
    def _iso(d):
        return d.isoformat() if d else None
    return {
        'date_reception_provisoire': _iso(installation.date_reception),
        'date_reception_definitive': _iso(
            installation.date_reception_definitive),
        'date_definitive_prevue': _iso(date_definitive_prevue(installation)),
        'definitive_possible': (
            installation.date_reception_definitive is None
            and raison_refus_reception_definitive(installation) is None),
    }


def prononcer_reception_definitive(installation, user, *, date=None, motif_derogation=''):
    """CIQ629 — pose ``date_reception_definitive`` (journalisée) ; lève
    :class:`ReceptionDefinitiveRefusee` avant la provisoire ou tant qu'une
    réserve est ouverte. Aucune écriture financière ici (la partie D2 lit
    le bloc ``reception``)."""
    from django.utils import timezone

    from . import activity
    raison = raison_refus_reception_definitive(installation, user=user, motif_derogation=motif_derogation)
    if raison:
        raise ReceptionDefinitiveRefusee(raison)
    if installation.date_reception_definitive is not None:
        return installation
    installation.date_reception_definitive = date or timezone.localdate()
    installation.save(update_fields=['date_reception_definitive'])
    prevue = date_definitive_prevue(installation)  # ACSV35 — dérogation tracée
    if prevue and installation.date_reception_definitive < prevue:
        activity.log_note(installation, user, 'Réception définitive prononcée par dérogation Directeur avant le '
                          f'{prevue:%d/%m/%Y} — motif : {motif_derogation}')
    activity.log_note(
        installation, user,
        "Réception définitive prononcée le "
        f"{installation.date_reception_definitive:%d/%m/%Y}.")
    return installation


#: CIQ628 — refus FR d'un « conforme avec réserves » sans réserve de recette.
RAISON_RESERVES_SANS_LISTE = (
    "« Conforme avec réserves » exige au moins une réserve de recette "
    "ouverte : ajoutez-la dans la liste des réserves du chantier.")


def recette_a_reserve_ouverte(installation):
    """CIQ628 — vrai si le chantier porte au moins une réserve d'origine
    ``recette`` ouverte."""
    from .models import Reserve
    return reserves_chantier_qs(installation).filter(
        origine=Reserve.Origine.RECETTE,
        statut=Reserve.Statut.OUVERTE).exists()


_GATE_CHECKS = [
    ('exige_checklist', _gate_check_checklist),
    ('exige_photos', _gate_check_photos),
    ('exige_series', _gate_check_series),
    ('exige_tests', _gate_check_tests),
    ('exige_materiel', _gate_check_materiel),
    ('exige_dossier', _gate_check_dossier),
    ('exige_pack', _gate_check_pack),
    ('exige_hse', _gate_check_hse),
]


def stage_gate_status(installation, stage):
    """État du gate d'une étape pour un chantier : exigences réunies ou non.

    Renvoie {cle, libelle, ordre, bloquant, satisfait, raisons[]} — les
    `raisons` sont des phrases FRANÇAISES prêtes à afficher.

    AGR625 — clés ADDITIVES : `avertissements` (liste consultative, jamais
    comptée dans les raisons bloquantes) et `sans_objet` (étape non
    applicable au chantier — ex. PTO d'un chantier hors réseau : satisfaite
    d'office, jamais exigée)."""
    raisons = []
    sans_objet = etape_sans_objet(installation, stage)
    if not sans_objet:
        for flag, check in _GATE_CHECKS:
            if not getattr(stage, flag, False):
                continue
            raison = check(installation, stage)
            if raison:
                raisons.append(raison)
    return {
        'cle': stage.cle,
        'libelle': stage.libelle,
        'ordre': stage.ordre,
        'bloquant': stage.bloquant,
        'satisfait': not raisons,
        'raisons': raisons,
        'avertissements': (
            [] if sans_objet else _gate_avertissements(installation, stage)),
        'sans_objet': sans_objet,
    }


def _gates_non_satisfaits(installation, stages, i, j):
    """Raisons des gates BLOQUANTS non satisfaits parmi stages[i:j+1] — les
    étapes franchies en avançant, DESTINATION COMPRISE : arriver à l'étape
    `j` exige que sa propre porte soit satisfaite (une mise en service n'est
    « atteinte » qu'une fois ses essais IEC 62446-1 passés, une remise client
    qu'une fois son pack assemblé). Les étapes non bloquantes ne bloquent
    jamais (consultatives)."""
    raisons = []
    for stage in stages[i:j + 1]:
        if not stage.bloquant:
            continue
        status = stage_gate_status(installation, stage)
        if not status['satisfait']:
            raisons.extend(
                f"Étape « {stage.libelle} » : {r}"
                for r in status['raisons'])
    return raisons


# ── AUD326 — « Clôturé » est un ÉTAT GELÉ ────────────────────────────────────
# `verifier_transition_statut` ne garde QUE les avancées (`j <= i → return []`,
# un recul n'est jamais bloqué) et c'est le seul gate appliqué à un changement
# de statut dans `perform_update` : un chantier CLÔTURÉ (situation soldée,
# garantie démarrée) repassait « En cours » par un simple
# PATCH {"statut": "en_cours"} de n'importe quel Responsable, sans motif, sans
# confirmation, même sur une société ayant pleinement configuré CH2. Le
# chantier redevenait librement modifiable pendant que facturation, garantie et
# parc en aval le considéraient toujours clos.

def est_directeur(user):
    """AUD326 — le compte porte-t-il l'autorité « Directeur » ?

    MÊME règle que `views.stage_config.IsDirecteur` (dupliquée ici pour que la
    couche service ne dépende pas d'un module de vues) : superuser toujours ;
    rôle fin → il porte `journal_activite_voir` (le signal réservé Directeur) ;
    compte hérité sans rôle fin → palier admin legacy (propriétaire)."""
    if not (user and getattr(user, 'is_authenticated', False)):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if getattr(user, 'role_id', None):
        return 'journal_activite_voir' in (user.role.permissions or [])
    return bool(getattr(user, 'is_admin_role', False))


#: Revue chantier 26/10/2026 (G14) — phrases FIXES des avertissements de
#: clôture (consultatifs, jamais un blocage : le fondateur ferme parfois un
#: chantier dont le solde n'est pas encaissé, en connaissance de cause).
AVERT_CLOTURE_SOLDE_NON_FACTURE = 'Solde non facturé'
AVERT_CLOTURE_SOLDE_NON_ENCAISSE = 'Solde non encaissé'
AVERT_CLOTURE_RECEPTION_DEFINITIVE = 'Réception définitive non prononcée'
AVERT_CLOTURE_PACK_INCOMPLET = 'Pack de remise incomplet'
_SEUIL_SOLDE = Decimal('0.01')


def _avertissements_cloture_financiers(installation):
    """(non facturé, non encaissé) d'après l'état de la vente du devis
    (``ventes.selectors.etat_vente`` — la source unique : jamais recalculé
    ici). Sans devis lié, ou état illisible : ni l'un ni l'autre."""
    devis = getattr(installation, 'devis', None)
    if devis is None:
        return False, False
    try:
        from apps.ventes.selectors import etat_vente
        etat = etat_vente(devis)
        prix = Decimal(str(etat['prix_convenu_ttc']))
        emis = Decimal(str(etat['emis_ttc']))
        a_payer = Decimal(str(etat['reste_a_payer_ttc']))
    except Exception:  # pragma: no cover - défensif, jamais bloquant
        logger.warning(
            'G14 — état de la vente illisible (chantier %s)',
            installation.pk, exc_info=True)
        return False, False
    a_facturer = max(prix - emis, Decimal('0'))
    non_facture = a_facturer > _SEUIL_SOLDE
    # Le dû des factures ÉMISES = reste à payer moins ce qui n'est pas encore
    # facturé (le reste à payer cumule les deux).
    non_encaisse = (a_payer - a_facturer) > _SEUIL_SOLDE
    return non_facture, non_encaisse


def _series_manquantes_au_parc(installation):
    """Nombre de n° de série attendus (produits porteurs de série de la
    nomenclature gelée) qui ne sont pas encore sur une fiche du parc."""
    from apps.sav.selectors import equipements_series_du_chantier
    from .selectors import produits_porteurs_de_serie
    porteurs = produits_porteurs_de_serie(installation)
    if not porteurs:
        return 0
    releves = {}
    for eq in equipements_series_du_chantier(
            installation.company, installation.pk):
        releves[eq['produit_id']] = releves.get(eq['produit_id'], 0) + 1
    return sum(max(attendu - releves.get(produit.pk, 0), 0)
               for produit, attendu in porteurs)


def avertissements_cloture(installation):
    """Revue chantier 26/10/2026 (G14) — phrases FR CONSULTATIVES à lire
    avant de CLÔTURER un chantier réceptionné : solde non facturé / non
    encaissé, réception définitive non prononcée (site pro seulement), n° de
    série manquants au parc, pack de remise incomplet. Liste vide = rien à
    signaler. N'empêche jamais la clôture (``cloture`` reste un changement de
    statut ordinaire). Lecture pure, bornée au chantier."""
    avertissements = []
    non_facture, non_encaisse = _avertissements_cloture_financiers(
        installation)
    if non_facture:
        avertissements.append(AVERT_CLOTURE_SOLDE_NON_FACTURE)
    if non_encaisse:
        avertissements.append(AVERT_CLOTURE_SOLDE_NON_ENCAISSE)
    if (est_chantier_industriel(installation)
            and installation.date_reception_definitive is None):
        avertissements.append(AVERT_CLOTURE_RECEPTION_DEFINITIVE)
    manquantes = _series_manquantes_au_parc(installation)
    if manquantes:
        avertissements.append(
            f"{manquantes} série manquante au parc" if manquantes == 1
            else f"{manquantes} séries manquantes au parc")
    pieces = assemble_handover_pieces(installation)
    if not pieces['complet']:
        absentes = [p['libelle'] for p in pieces['pieces']
                    if p.get('obligatoire') and not p.get('present')]
        avertissements.append(
            AVERT_CLOTURE_PACK_INCOMPLET
            + (' : ' + ', '.join(absentes) if absentes else ''))
    return avertissements


def verifier_reouverture_cloture(installation, nouveau_statut, user, motif):
    """AUD326 — raison FR qui bloque la RÉOUVERTURE d'un chantier clôturé, ou
    None quand le recul est permis.

    Un recul depuis CLOTURE exige DEUX conditions cumulées : un motif explicite
    et le rôle Directeur. Le reste (statut inchangé, chantier non clos, simple
    avancée) n'est jamais concerné — comportement historique intact."""
    canon_old = Installation.canonical_statut(installation.statut)
    canon_new = Installation.canonical_statut(nouveau_statut)
    if canon_old != Installation.Statut.CLOTURE:
        return None
    if canon_new == Installation.Statut.CLOTURE:
        return None
    if not (motif or '').strip():
        return ("Ce chantier est CLÔTURÉ : sa réouverture exige un motif "
                "explicite (`motif_reouverture`), journalisé à l'historique.")
    if not est_directeur(user):
        return ("Ce chantier est CLÔTURÉ : seul un Directeur peut le rouvrir "
                "(facturation, garantie et parc en aval le considèrent clos).")
    return None


def verifier_annulation_cloture(installation, user, motif):
    """CHT2 — raison FR qui bloque l'ANNULATION d'un chantier clôturé, ou None
    quand l'annulation est permise.

    L'annulation pose un DRAPEAU orthogonal au statut (elle ne passe donc
    jamais par `changer_statut_chantier`), mais ses EFFETS sont exactement ceux
    que le verrou AUD326 protège : elle libère les réservations de stock
    restantes et solde les interventions ouvertes d'un chantier que
    facturation, garantie et parc en aval considèrent clos. Sur un chantier
    CLÔTURÉ — statut canonique `CLOTURE` **ou** verrou `cloture_verrouillee`
    posé — elle exige donc les DEUX mêmes conditions cumulées que la
    réouverture : un motif explicite et le rôle Directeur.

    Hors clôture — le cas courant — la fonction ne dit jamais rien : le
    comportement historique de l'annulation reste intact."""
    clos = (
        Installation.canonical_statut(installation.statut)
        == Installation.Statut.CLOTURE
        or bool(getattr(installation, 'cloture_verrouillee', False))
    )
    if not clos:
        return None
    if not (motif or '').strip():
        return ("Ce chantier est CLÔTURÉ : son annulation exige un motif "
                "explicite (`motif`), journalisé à l'historique.")
    if not est_directeur(user):
        return ("Ce chantier est CLÔTURÉ : seul un Directeur peut l'annuler "
                "(l'annulation libère les réservations et solde les "
                "interventions d'un chantier soldé, garantie démarrée).")
    return None


def verifier_transition_statut(installation, nouveau_statut):
    """CH2 — raisons FRANÇAISES qui bloquent le passage du chantier (dans son
    état actuel) à `nouveau_statut`. Liste vide = transition autorisée.

    Ne s'applique que si la société a configuré ses étapes ; un recul de
    statut n'est jamais bloqué ; un statut non mappé n'est jamais bloqué."""
    company = installation.company
    if not stages_configures(company):
        return []
    canon_old = Installation.canonical_statut(installation.statut)
    canon_new = Installation.canonical_statut(nouveau_statut)
    if canon_old == canon_new:
        return []
    stages = stages_actifs(company)
    index = {s.id: k for k, s in enumerate(stages)}
    depuis = etape_courante(installation)
    cible = stage_pour_statut(company, nouveau_statut)
    if depuis is None or cible is None:
        return []
    i = index.get(depuis.id)
    j = index.get(cible.id)
    if i is None or j is None or j <= i:
        return []
    return _gates_non_satisfaits(installation, stages, i, j)


def verifier_avancement_etape(installation, cible):
    """CH2 — raisons qui bloquent l'avancement du chantier jusqu'à l'étape
    `cible` (StageModele). Liste vide = avancement autorisé. Un déplacement
    vers l'arrière n'est jamais bloqué."""
    stages = stages_actifs(installation.company)
    index = {s.id: k for k, s in enumerate(stages)}
    j = index.get(cible.id)
    if j is None:
        return []
    depuis = etape_courante(installation)
    i = index.get(depuis.id) if depuis is not None else 0
    if i is None:
        i = 0
    if j <= i:
        return []
    return _gates_non_satisfaits(installation, stages, i, j)


def generer_picklist_pour_chantier(installation, company, created_by=None,
                                   reference=None):
    """FG321 - genere un bon de prelevement depuis les reservations actives non
    consommees d'un chantier, une ligne par SKU, ordonnee par casier.

    Le casier de chaque produit est le casier affecte (FG319 BinAffectation) le
    plus rempli ; son `ordre` de parcours est recopie sur la ligne (les SKU sans
    casier passent en dernier). Ne touche jamais aux quantites canoniques.
    """
    from .models import (
        PickList, PickListLigne, StockReservation, BinAffectation,
    )
    pick = PickList.objects.create(
        company=company, installation=installation,
        reference=reference or '', created_by=created_by)
    reservations = StockReservation.objects.filter(
        installation=installation, active=True, consomme=False,
    ).select_related('produit')
    for resa in reservations:
        aff = BinAffectation.objects.filter(
            company=company, produit=resa.produit, bin__archived=False,
        ).select_related('bin').order_by('-quantite').first()
        bin_loc = aff.bin if aff is not None else None
        ordre = bin_loc.ordre if bin_loc is not None else 999999
        PickListLigne.objects.create(
            pick_list=pick, produit=resa.produit,
            designation=getattr(resa.produit, 'nom', None),
            bin=bin_loc, quantite_demandee=resa.quantite, ordre=ordre)
    return pick


def appliquer_landed_cost_au_stock(dossier):
    """DC38 — replie le coût débarqué (FG316) d'un dossier d'import dans le coût
    d'achat stock : pour chaque ligne de coût débarqué, écrit sa quote-part de
    frais dans `LigneBonCommandeFournisseur.frais_annexes` du BON DE COMMANDE
    d'origine, que `stock.average_cost_with_source` intègre déjà (FG67) — aucun
    champ de coût parallèle (l'intention de DC38).

    Sens de dépendance préservé : on LIT le coût débarqué via nos selectors et on
    ÉCRIT via `stock.services` (installations → stock). Nécessite un dossier lié à
    un bon de commande. Renvoie un dict {bon_commande_id, lignes_maj, lignes}.
    """
    from apps.stock.services import definir_frais_annexes_ligne_bcf
    from . import selectors

    bcf_id = dossier.bon_commande_id
    if not bcf_id:
        raise ValueError(
            "Le dossier d'import doit être rattaché à un bon de commande "
            "fournisseur pour reporter le coût débarqué dans le coût d'achat.")

    landed = selectors.landed_cost_dossier(dossier)
    lignes_maj = 0
    detail = []
    for ligne in landed['lignes']:
        produit_id = ligne.get('produit_id')
        if not produit_id:
            continue
        n = definir_frais_annexes_ligne_bcf(
            dossier.company, bcf_id, produit_id,
            ligne.get('quote_part_frais') or 0, via_cout_debarque=True)
        lignes_maj += n
        detail.append({
            'produit_id': produit_id,
            'quote_part_frais': ligne.get('quote_part_frais'),
            'lignes_bcf_maj': n,
        })
    return {
        'bon_commande_id': bcf_id,
        'lignes_maj': lignes_maj,
        'lignes': detail,
    }


# ── CH3 — Fiche de recette IEC 62446-1 (mise en service structurée) ──────────
# La fiche remplace la saisie libre (mes_*) par un jeu d'essais discret. La
# création est idempotente (un chantier ↔ une fiche). Un relevé I-V calcule
# son écart de puissance mesuré vs attendu et lève un drapeau de défaut.

# CIQ626 — plus AUCUNE tolérance codée : le défaut I-V est jugé contre le
# seuil SAISI par la société (``recette_ecart_pmax_pct``, CIQ622) ; vide =
# écart affiché, ``defaut_detecte`` null (aucun verdict).


def ensure_commissioning_record(installation, user=None):
    """Retourne la fiche de recette du chantier, en la créant si besoin
    (idempotent). La société est celle du chantier, jamais lue du corps."""
    from .models import CommissioningRecord
    record, _ = CommissioningRecord.objects.get_or_create(
        installation=installation,
        defaults={'company': installation.company, 'created_by': user})
    figer_promesse_recette_ci(record)  # CIQ627
    return record


#: CIQ627 — motifs d'une comparaison omise (jamais un chiffre inventé).
MOTIF_PROMESSE_ABSENTE = (
    "Promesse de production absente : le devis n'a pas d'étude C&I.")
MOTIF_MOINS_DE_12_MOIS = "Moins de 12 mois de relevés."


def figer_promesse_recette_ci(record):
    """CIQ627 — FIGE dans la fiche la promesse de production du devis
    (``ventes.selectors.promesse_production_devis``) à la première écriture
    où elle est disponible ; jamais réécrite ensuite (une V2 ne change pas
    l'attendu). Renvoie True si elle vient d'être figée."""
    from django.utils import timezone
    if record.promesse_figee or record.pk is None:
        return False
    devis_id = getattr(record.installation, 'devis_id', None)
    if not devis_id:
        return False
    from apps.ventes.selectors import promesse_production_devis
    promesse = promesse_production_devis(devis_id, record.installation.company)
    if not promesse:
        return False
    record.promesse_figee = dict(
        promesse, figee_le=timezone.now().isoformat())
    record.save(update_fields=['promesse_figee'])
    return True


def _reglage_recette(company, champ):
    """CIQ626 — réglage de recette SAISI par la société (CIQ622), ou None."""
    if company is None:
        return None
    try:
        from apps.parametres.models import CompanyProfile
        return getattr(CompanyProfile.get(company), champ, None)
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations._reglage_recette : exception ignorée", exc_info=True)
        return None


def seuil_ecart_pmax(company):
    """CIQ626 — écart de Pmax toléré (%) saisi par la société, ou None."""
    return _reglage_recette(company, 'recette_ecart_pmax_pct')


def compute_iv_ecart(reading, seuil=None):
    """Calcule l'écart relatif de Pmax (mesuré vs attendu) d'un relevé I-V.

    CIQ626 — ``defaut_detecte`` est jugé contre le seuil de la société
    (``recette_ecart_pmax_pct``) : écart négatif au-delà du seuil = défaut ;
    seuil non saisi (ou valeur manquante) → ``None`` (écart affiché, aucun
    verdict). ``seuil`` explicite = surcharge (tests, appelant qui l'a lu)."""
    from decimal import Decimal
    mesure = reading.pmax_mesure_w
    attendu = reading.pmax_attendu_w
    if mesure is None or attendu in (None, 0):
        reading.ecart_pmax_pct = None
        reading.defaut_detecte = None
        return reading
    ecart = (Decimal(mesure) - Decimal(attendu)) / Decimal(attendu) * 100
    reading.ecart_pmax_pct = ecart.quantize(Decimal('0.01'))
    if seuil is None:
        seuil = seuil_ecart_pmax(getattr(reading, 'company', None))
    reading.defaut_detecte = (
        None if seuil is None else ecart <= -Decimal(str(seuil)))
    return reading


#: CIQ626 — libellé OBLIGATOIRE du PR mesuré : jamais un verdict (D-CIQ-12).
LIBELLE_PR = "à titre d'information"


def pr_mesure_recette(record):
    """CIQ626 — PR mesuré = énergie ÷ (kWc × irradiation mesurée), ou None
    si une valeur manque. Toujours « à titre d'information »."""
    from decimal import Decimal
    kwc = getattr(record.installation, 'puissance_installee_kwc', None)
    energie = record.energie_mesuree_kwh
    irradiation = record.irradiation_kwh_m2
    if not kwc or energie is None or not irradiation:
        return None
    pr = Decimal(energie) / (Decimal(kwc) * Decimal(irradiation))
    return float(pr.quantize(Decimal('0.001')))


def etalonnage_expire(instrument):
    """XFSM12/CIQ626 — étalonnage FG80 expiré d'un instrument (None si
    l'instrument n'est pas soumis à calibration périodique)."""
    import datetime
    if instrument is None or not instrument.intervalle_calibration_mois:
        return None
    if instrument.date_prochaine_calibration is None:
        return True
    return instrument.date_prochaine_calibration <= datetime.date.today()


def instruments_par_essai_detail(record):
    """CIQ626 — ``{essai: {instrument_id, etalonnage_expire}}``."""
    from apps.outillage.models import Outillage
    ids = {essai: iid for essai, iid
           in (record.instruments_par_essai or {}).items() if iid}
    outils = {o.pk: o for o in Outillage.objects.filter(
        pk__in=list(ids.values()), company=record.company)}
    return {essai: {'instrument_id': iid,
                    'etalonnage_expire': etalonnage_expire(outils.get(iid))}
            for essai, iid in ids.items()}


def instruments_supprimes_recette(record):
    """ACHT73 — essais dont l'instrument (``instruments_par_essai``) ne
    pointe plus un outil de la société (supprimé avant la garde d'usage)."""
    from apps.outillage.models import Outillage
    ids = {essai: iid for essai, iid
           in (record.instruments_par_essai or {}).items() if iid}
    if not ids:
        return []
    vivants = set(Outillage.objects.filter(
        pk__in=list(ids.values()), company=record.company
    ).values_list('pk', flat=True))
    return [essai for essai, iid in ids.items() if iid not in vivants]


def comparaison_recette_ci(record):
    """CIQ626 — bloc ``comparaison`` du contrat ``recette_ci.json`` (part
    I-V, PR, avertissements d'étalonnage). Aucun seuil inventé."""
    from decimal import Decimal
    readings = list(record.iv_readings.all()) if record.pk else []
    ecarts = [r.ecart_pmax_pct for r in readings
              if r.ecart_pmax_pct is not None]
    defauts = [r.defaut_detecte for r in readings
               if r.defaut_detecte is not None]
    seuil = seuil_ecart_pmax(record.company)
    pr = pr_mesure_recette(record)
    promesse = record.promesse_figee or None
    comparaison = {
        # CIQ627 — promesse FIGÉE du devis ; PR mesuré vs PR modélisé « à
        # titre d'information » ; jamais des kWh annuels sur un jour d'essai.
        'promesse_figee': promesse,
        'pr_modelise': (promesse or {}).get('pr_modelise'),
        'promesse_motif': None if promesse else MOTIF_PROMESSE_ABSENTE,
        'comparaison_annuelle': None,
        'comparaison_annuelle_motif': (
            MOTIF_MOINS_DE_12_MOIS if promesse else MOTIF_PROMESSE_ABSENTE),
        'ecart_iv_pmax_pct': float(min(ecarts)) if ecarts else None,
        'seuil_ecart_pmax_pct': float(seuil) if seuil is not None else None,
        'defaut_detecte': any(defauts) if defauts else None,
        'pr_mesure': pr,
        'pr_libelle': LIBELLE_PR,
        'avertissements': [
            f"Instrument de l'essai « {essai} » : étalonnage expiré."
            for essai, detail in instruments_par_essai_detail(record).items()
            if detail['etalonnage_expire']] + [
            # ACHT73 — donnée héritée : l'outil référencé n'existe plus.
            f"Instrument de l'essai « {essai} » supprimé."
            for essai in instruments_supprimes_recette(record)],
    }
    seuil_pr = _reglage_recette(record.company, 'recette_pr_seuil_interne')
    if seuil_pr is not None and pr is not None:
        # Drapeau INTERNE (jamais servi au portail client, D-CIQ-12).
        comparaison['pr_sous_seuil_interne'] = (
            Decimal(str(pr)) * 100 < Decimal(str(seuil_pr)))
    return comparaison


# ── XFSM13 — re-vérification périodique IEC 62446-2 vs baseline de recette ──
def _pct_ecart(mesure, baseline):
    """Écart relatif (%) mesuré vs baseline, ou None si une valeur manque ou
    que la baseline est nulle (division impossible)."""
    from decimal import Decimal
    if mesure is None or baseline in (None, 0):
        return None
    ecart = (Decimal(mesure) - Decimal(baseline)) / Decimal(baseline) * 100
    return ecart.quantize(Decimal('0.01'))


def enregistrer_reverification(
        intervention, mesures, user=None, seuil_alerte_pct=20):
    """XFSM13 — enregistre une re-vérification IEC 62446-2 pour
    ``intervention`` (de type ``Intervention.Type.REVERIFICATION_62446``),
    compare ses mesures ``{isolement_mohm, continuite_terre_ohm,
    voc_par_string: {label: valeur}}`` à la baseline du chantier (la fiche de
    recette ``CommissioningRecord`` du chantier + ses ``CommissioningIVReading``),
    calcule la dérive, et crée une ``Reserve`` sur l'intervention si la dérive
    dépasse ``seuil_alerte_pct`` (défaut 20 %) sur au moins un point.

    Silencieux (dérive = None) sur tout point sans baseline correspondante —
    ne bloque jamais l'enregistrement. Idempotent au niveau caller : chaque
    appel crée une NOUVELLE re-vérification (l'historique de dérive dans le
    temps est la valeur du contrôle)."""
    from .models import CommissioningIVReading, Reserve, ReverificationMesure

    company = intervention.company
    installation = intervention.installation
    baseline = getattr(installation, 'commissioning_record', None)

    isolement_mesure = mesures.get('isolement_mohm')
    continuite_mesure = mesures.get('continuite_terre_ohm')
    isolement_ecart = _pct_ecart(
        isolement_mesure, getattr(baseline, 'isolement_mohm', None))

    voc_comparaison = []
    depassement = False
    if isolement_ecart is not None and abs(isolement_ecart) > seuil_alerte_pct:
        depassement = True

    if baseline is not None:
        baseline_iv = {
            r.string_label: r.voc_mesure_v
            for r in CommissioningIVReading.objects.filter(record=baseline)}
        for label, voc_mesure in (mesures.get('voc_par_string') or {}).items():
            voc_baseline = baseline_iv.get(label)
            ecart = _pct_ecart(voc_mesure, voc_baseline)
            voc_comparaison.append({
                'string_label': label,
                'voc_baseline_v': str(voc_baseline) if voc_baseline is not None else None,
                'voc_mesure_v': str(voc_mesure) if voc_mesure is not None else None,
                'ecart_pct': str(ecart) if ecart is not None else None,
            })
            if ecart is not None and abs(ecart) > seuil_alerte_pct:
                depassement = True

    reverif = ReverificationMesure.objects.create(
        company=company, intervention_id=intervention.id,
        record_baseline=baseline,
        isolement_mohm=isolement_mesure,
        continuite_terre_ohm=continuite_mesure,
        voc_comparaison=voc_comparaison,
        isolement_ecart_pct=isolement_ecart,
        seuil_alerte_pct=seuil_alerte_pct,
        depassement_detecte=depassement,
        observations=mesures.get('observations') or '',
        created_by=user)

    if depassement:
        reserve = Reserve.objects.create(
            company=company, intervention=intervention,
            description=(
                "Re-vérification IEC 62446-2 : dérive au-delà du seuil "
                f"({seuil_alerte_pct} %) détectée vs la recette initiale."),
            created_by=user)
        reverif.reserve_id = reserve.id
        reverif.save(update_fields=['reserve_id'])

    return reverif


# ── CH4 — Pack de remise client (handover) ───────────────────────────────────
# Le pack assemble les pièces du dossier remis au client + au vendeur en
# RÉFÉRENÇANT l'état réel du chantier (jamais de binaire stocké). Chaque pièce
# porte {type, libelle, reference, present, obligatoire}. Il DÉGRADE proprement
# quand une pièce manque (present=False plutôt qu'un plantage). Les pièces
# OBLIGATOIRES (as-built, certificat de recette, garanties, dossier 82-21 quand
# requis) sont ce que le gate « Remise au client » exige (CH2).

def garanties_prevues_nomenclature(installation):
    """Revue chantier 26/10/2026 (G1) — le parc SAV ne naît qu'à la réception
    (``sweep_bom_to_parc``, APRÈS le changement de statut) : la pièce
    « garanties » du pack ne peut donc pas attendre un équipement garanti
    pour passer. Lit la nomenclature gelée : pour chaque produit catalogue
    qui entrera au parc (catégorie hors ``types_equipement_hors_parc``),
    sa durée de garantie structurée. Renvoie ``(prevus, sans_garantie)`` :
    nombre de produits qui entreront au parc, et désignations de ceux dont
    ``garantie_mois`` n'est pas renseignée (leur équipement n'aurait aucune
    date de fin de garantie)."""
    from apps.sav.selectors import types_equipement_hors_parc
    from apps.stock.selectors import get_produit_scoped
    hors_parc = types_equipement_hors_parc()
    vus = set()
    prevus = 0
    sans_garantie = []
    for ligne in (installation.bom or []):
        produit_id = (ligne or {}).get('produit_id')
        if not produit_id or produit_id in vus:
            continue
        vus.add(produit_id)
        produit = get_produit_scoped(installation.company, produit_id)
        if produit is None:
            continue
        categorie = getattr(produit, 'categorie', None)
        if getattr(categorie, 'type_equipement', None) in hors_parc:
            continue
        prevus += 1
        if not (getattr(produit, 'garantie_mois', None) or 0) > 0:
            sans_garantie.append(
                (ligne or {}).get('designation')
                or getattr(produit, 'nom', '') or f'Produit {produit_id}')
    return prevus, sans_garantie


def assemble_handover_pieces(installation):
    """Assemble (SANS persister) la liste des pièces du pack de remise d'un
    chantier depuis son état réel. Renvoie {pieces: [...], complet: bool} —
    `complet` est True quand toutes les pièces OBLIGATOIRES sont présentes."""
    pieces = []

    # ── As-built / schémas (DocumentProjet — même app) ──
    docs = list(installation.inst_documents.all())
    schema = next((d for d in docs
                   if d.type_doc == 'schema_unifilaire'), None)
    if est_chantier_industriel(installation):
        # CIQ632 — site pro : as-built RÉEL = schéma unifilaire ou plan des
        # chaînes dont une révision est POSTÉRIEURE à la pose réelle (le
        # pointeur vers le schéma du devis semé à la création ne compte pas).
        as_built = as_built_reel_ci(installation)
        pieces.append({
            'type': 'as_built',
            'libelle': 'Dossier as-built / schéma unifilaire',
            'reference': as_built.titre if as_built is not None else None,
            'present': as_built is not None,
            'obligatoire': True,
        })
    else:
        pieces.append({
            'type': 'as_built',
            'libelle': 'Dossier as-built / schéma unifilaire',
            'reference': schema.titre if schema is not None else (
                docs[0].titre if docs else None),
            'present': bool(docs),
            'obligatoire': True,
        })

    # ── Fiches techniques (datasheets) des équipements du parc (FG70) ──
    equipements = [eq for eq in installation.equipements.all()
                   if getattr(eq, 'statut', None) != 'remplace']
    datasheets = [eq for eq in equipements
                  if getattr(getattr(eq, 'produit', None), 'description', None)]
    pieces.append({
        'type': 'datasheets',
        'libelle': 'Fiches techniques des équipements',
        'reference': f'{len(datasheets)} fiche(s)' if datasheets else None,
        'present': bool(datasheets),
        'obligatoire': False,
    })

    # ── Garanties (issues du parc SAV — FG70) ──
    garanties = [eq for eq in equipements
                 if getattr(eq, 'date_fin_garantie', None) is not None]
    # G1 — « présente » aussi quand le parc va produire les dates de garantie
    # à la réception : tout produit qui entrera au parc a une durée de
    # garantie structurée. Sinon le détail nomme les produits sans durée.
    prevus, sans_garantie = (0, [])
    if not garanties:
        prevus, sans_garantie = garanties_prevues_nomenclature(installation)
    garanties_prevues = bool(prevus) and not sans_garantie
    piece_garanties = {
        'type': 'garanties',
        'libelle': 'Garanties matériel & production',
        'reference': f'{len(garanties)} équipement(s) couvert(s)'
        if garanties else (
            f'{prevus} produit(s) garanti(s) — dates posées à la réception'
            if garanties_prevues else None),
        'present': bool(garanties) or garanties_prevues,
        'obligatoire': True,
        'detail': (
            'Garantie non renseignée : ' + ', '.join(sans_garantie)
            if (not garanties and sans_garantie) else None),
    }
    if est_chantier_industriel(installation):
        # CIQ634 — garanties de pose et d'étanchéité, listées à côté des
        # garanties fabricants (résidentiel octet-identique).
        installateur = garanties_installateur(installation)
        piece_garanties['installateur'] = installateur
        piece_garanties['reference'] = " ; ".join(
            ([piece_garanties['reference']]
             if piece_garanties['reference'] else [])
            + [g['texte'] for g in installateur])
    pieces.append(piece_garanties)

    # ── Certificat de recette IEC 62446-1 (CH3) ──
    # AGR610 — chantier agricole : « Procès-verbal de recette pompage »
    # (AGR608), jamais le certificat IEC 62446-1 du PV raccordé.
    if (installation.type_installation
            == Installation.TypeInstallation.AGRICOLE):
        from .models import RecettePompage
        recette = RecettePompage.objects.filter(
            installation=installation).first()
        pieces.append({
            'type': 'commissioning',
            'libelle': 'Procès-verbal de recette pompage',
            'reference': (recette.get_resultat_display()
                          if recette is not None else None),
            'present': recette is not None and recette.passe,
            'obligatoire': True,
        })
    else:
        record = getattr(installation, 'commissioning_record', None)
        recette_ok = record is not None and record.passe
        pieces.append({
            'type': 'commissioning',
            'libelle': 'Certificat de recette IEC 62446-1',
            'reference': (record.get_resultat_display()
                          if record is not None else None),
            'present': recette_ok,
            'obligatoire': True,
        })

    # ── Dossier réglementaire loi 82-21 (obligatoire seulement si requis) ──
    # AGR625 — « déclaration hors réseau » (art. 3) : modalités non sourcées
    # → pièce FACULTATIVE, référence « modalités à préciser ».
    hors_reseau_art3 = (installation.regime_8221
                        == Installation.Regime8221.DECLARATION_HORS_RESEAU)
    dossier_requis = (installation.regime_8221
                      != Installation.Regime8221.NON_CONCERNE)
    # CIQ617 — état UNIQUE (dossier réglementaire s'il existe) ; un dossier
    # refusé n'est jamais une pièce présente.
    statut_8221, refuse_8221, resume_8221 = etat_dossier_8221(installation)
    reference_8221 = resume_8221.get('reference')
    dossier_present = not refuse_8221 and (
        bool(reference_8221)
        or statut_8221 in _STATUTS_CHANTIER_APPROUVES)
    if hors_reseau_art3:
        pieces.append({
            'type': 'dossier_8221',
            'libelle': 'Dossier réglementaire loi 82-21',
            'reference': (reference_8221
                          or REFERENCE_DECLARATION_HORS_RESEAU),
            'present': dossier_present,
            'obligatoire': False,
        })
    else:
        pieces.append({
            'type': 'dossier_8221',
            'libelle': 'Dossier réglementaire loi 82-21',
            'reference': reference_8221 or (
                (RAISON_DOSSIER_REFUSE if refuse_8221
                 else Installation.DossierStatut(statut_8221).label)
                if dossier_requis else 'Non concerné'),
            'present': (not dossier_requis) or dossier_present,
            'obligatoire': dossier_requis,
        })

    # ── Accès monitoring / application ──
    pack = getattr(installation, 'handover_pack', None)
    monitoring = getattr(pack, 'monitoring_acces', None) if pack else None
    pieces.append({
        'type': 'monitoring',
        'libelle': 'Accès monitoring / application',
        'reference': monitoring,
        'present': bool(monitoring),
        'obligatoire': False,
    })

    if est_chantier_industriel(installation):
        pieces.extend(pieces_remise_ci(installation, docs))

    complet = all(p['present'] for p in pieces if p['obligatoire'])
    return {'pieces': pieces, 'complet': complet}


# ── CIQ632 — pack de remise C&I ─────────────────────────────────────────────
#: Pièces C&I listées et FACULTATIVES (les rendre obligatoires = décision
#: fondateur ou assureur).
PIECES_CI_FACULTATIVES = (
    'plan_chaines', 'reglages_protections', 'manuel_om',
    'attestation_formation', 'pv_mise_sous_tension', 'note_structure',
)
#: Pièces exigées pour EXPLOITER en accord de raccordement ou autorisation
#: (décret 2.25.100 art. 15) ; facultatives pour une déclaration (art. 9).
PIECES_CI_EXPLOITATION = ('certificat_organisme_agree',
                          'attestation_assurance')
SOURCE_PIECES_EXPLOITATION = (
    "décret 2.25.100 art. 15 (accord et autorisation seulement)")
#: CIQ632 — phrase FIXE, sans chiffre, du dossier de remise d'un site
#: raccordé sans batterie.
PHRASE_ARRET_COUPURE = (
    "Installation raccordée au réseau sans batterie : elle s'arrête "
    "automatiquement pendant une coupure du réseau")


def as_built_reel_ci(installation):
    """CIQ632 — le document as-built RÉEL d'un site pro : un schéma
    unifilaire ou un plan des chaînes portant une révision datée APRÈS
    ``date_pose_reelle`` ; ``None`` sinon (pose non datée comprise)."""
    if installation.date_pose_reelle is None:
        return None
    return (DocumentProjet.objects
            .filter(installation=installation,
                    type_doc__in=('schema_unifilaire', 'plan_chaines'),
                    inst_revisions__date_revision__gt=(
                        installation.date_pose_reelle))
            .order_by('id').first())


def regime_exige_pieces_exploitation(installation):
    """CIQ632 — accord de raccordement ou autorisation : certificat
    d'organisme agréé et assurance exigés (décret 2.25.100 art. 15)."""
    regime = installation.regime_8221
    resume = resume_dossier_8221(installation)
    if resume.get('source') == 'dossier' and resume.get('regime'):
        regime = resume['regime']
    return regime in (
        Installation.Regime8221.ACCORD_RACCORDEMENT,
        Installation.Regime8221.AUTORISATION_ANRE)


def pieces_remise_ci(installation, docs=None):
    """CIQ632 — pièces C&I du pack : exploitation (obligatoires sous
    accord/autorisation) puis pièces techniques facultatives."""
    if docs is None:
        docs = list(installation.inst_documents.all())
    par_type = {}
    for doc in docs:
        par_type.setdefault(doc.type_doc, doc)
    exige = regime_exige_pieces_exploitation(installation)
    pieces = []
    for code in PIECES_CI_EXPLOITATION + PIECES_CI_FACULTATIVES:
        doc = par_type.get(code)
        piece = {
            'type': code,
            'libelle': DocumentProjet.TypeDoc(code).label,
            'reference': doc.titre if doc is not None else None,
            'present': doc is not None,
            'obligatoire': exige and code in PIECES_CI_EXPLOITATION,
        }
        if code in PIECES_CI_EXPLOITATION:
            piece['source'] = SOURCE_PIECES_EXPLOITATION
        pieces.append(piece)
    return pieces


def bom_avec_batterie(installation):
    """CIQ632 — la nomenclature GELÉE contient-elle une batterie ?
    (mot-clé aligné sur ``quote_engine/builder.py``)."""
    return any('batter' in str((ligne or {}).get('designation') or '').lower()
               for ligne in (installation.bom or []))


def phrase_arret_coupure(installation):
    """CIQ632 — la phrase fixe pour un site pro raccordé SANS batterie
    dans sa nomenclature gelée, sinon ``None``."""
    if (est_chantier_industriel(installation)
            and not est_hors_reseau(installation)
            and not bom_avec_batterie(installation)):
        return PHRASE_ARRET_COUPURE
    return None


#: CIQ634 — mention d'une durée de garantie installateur non saisie.
GARANTIE_NON_RENSEIGNEE = 'non renseignée'


def garanties_installateur(installation):
    """CIQ634 — garanties de pose et d'étanchéité du chantier, durées
    SAISIES (aucun défaut) : ``[{type, libelle, duree_mois, perimetre,
    date_fin, texte}]``. Fin = réception PROVISOIRE + durée ; sans durée :
    « non renseignée ». Jamais de garantie de production (D-CIQ-12)."""
    from dateutil.relativedelta import relativedelta
    lignes = []
    for cle, libelle, mois, perimetre in (
            ('installation', 'Garantie de pose',
             installation.garantie_installation_mois,
             installation.garantie_installation_perimetre),
            ('etancheite', "Garantie d'étanchéité de la toiture",
             installation.garantie_etancheite_mois,
             installation.garantie_etancheite_perimetre)):
        fin = None
        if mois is None:
            texte = f"{libelle} : {GARANTIE_NON_RENSEIGNEE}"
        elif installation.date_reception is not None:
            fin = installation.date_reception + relativedelta(months=mois)
            texte = (f"{libelle} : {mois} mois, jusqu'au "
                     f"{fin.strftime('%d/%m/%Y')}")
        else:
            texte = (f"{libelle} : {mois} mois à compter de la réception "
                     f"provisoire")
        perimetre = (perimetre or '').strip()
        if perimetre:
            texte += f" ({perimetre})"
        lignes.append({
            'type': cle, 'libelle': libelle, 'duree_mois': mois,
            'perimetre': perimetre,
            'date_fin': fin.isoformat() if fin else None, 'texte': texte})
    return lignes


def generer_handover_pack(installation, user=None):
    """CH4 — assemble ET PERSISTE le pack de remise du chantier (idempotent :
    un chantier ↔ un pack ; le ré-assemblage rafraîchit les pièces). Renvoie le
    HandoverPack. Dégrade proprement : un pack incomplet est produit quand même
    (complet=False), il ne plante jamais."""
    from django.utils import timezone
    from .models import HandoverPack
    resume = assemble_handover_pieces(installation)
    pack, _ = HandoverPack.objects.get_or_create(
        installation=installation,
        defaults={'company': installation.company, 'created_by': user})
    pack.company = installation.company
    pack.pieces = resume['pieces']
    pack.complet = resume['complet']
    pack.date_generation = timezone.now()
    if not pack.titre:
        pack.titre = f'Pack de remise — {installation.reference}'
    pack.save(update_fields=[
        'company', 'pieces', 'complet', 'date_generation', 'titre'])
    return pack


# ── XMFG2 — Réservation & disponibilité des composants d'un ordre ────────────
# Même patron que StockReservation (N14, chantiers) : ENGAGE le stock sans le
# décrémenter. Seed depuis la BOM du kit à la création/confirmation de l'ordre
# (ou les lignes d'ordre XMFG6, repli BOM si absentes). Consommation marquée
# par XMFG1 (verrou d'idempotence côté backflush) ; libération à l'annulation.

def _besoin_avec_perte(quantite, taux_perte_pct):
    """XMFG11 — gonfle une quantité planifiée par le taux de perte attendu (%).
    Arrondi au SUPÉRIEUR (on ne sous-réserve jamais). Défaut 0 = inchangé."""
    from decimal import Decimal, ROUND_CEILING
    if not taux_perte_pct:
        return quantite
    facteur = Decimal('1') + Decimal(str(taux_perte_pct)) / Decimal('100')
    return int((Decimal(str(quantite)) * facteur).to_integral_value(
        rounding=ROUND_CEILING))


def _ordre_besoin_composants(ordre):
    """{produit_id: quantite} pour CET ordre : lignes XMFG6 si présentes
    (repli BOM du kit sinon, multipliées par `ordre.quantite` et gonflées du
    taux de perte attendu — XMFG11)."""
    lignes = list(getattr(ordre, 'lignes', None).all()) if hasattr(
        ordre, 'lignes') else []
    besoins = {}
    if lignes:
        for ligne in lignes:
            if ligne.produit_id is None:
                continue
            besoins[ligne.produit_id] = besoins.get(
                ligne.produit_id, 0) + (ligne.quantite or 0)
        return besoins
    for c in ordre.kit.composants.all():
        if c.produit_id is None:
            continue
        qte = _besoin_avec_perte(
            (c.quantite or 0) * ordre.quantite, c.taux_perte_pct)
        besoins[c.produit_id] = besoins.get(c.produit_id, 0) + qte
    return besoins


def seed_reservations_assemblage(ordre):
    """XMFG2 — réserve les composants du kit pour cet ordre. Idempotent : une
    réservation par (ordre, produit), réalignée à la quantité courante tant
    qu'elle n'est pas consommée. Renvoie la liste des réservations actives."""
    from .models import ReservationAssemblage
    company = ordre.company
    besoins = _ordre_besoin_composants(ordre)
    for produit_id, qte in besoins.items():
        resa, created = ReservationAssemblage.objects.get_or_create(
            ordre=ordre, produit_id=produit_id,
            defaults={'company': company, 'quantite': qte})
        if not created and not resa.consomme:
            changed = []
            if resa.quantite != qte:
                resa.quantite = qte
                changed.append('quantite')
            if not resa.active:
                resa.active = True
                changed.append('active')
            if changed:
                resa.save(update_fields=changed)
    return list(ordre.reservations.filter(active=True))


def release_reservations_assemblage(ordre):
    """XMFG2 — libère les réservations NON consommées de l'ordre (annulation).
    Une réservation déjà consommée n'est jamais touchée. Renvoie le nombre de
    réservations libérées."""
    from .models import ReservationAssemblage
    return (ReservationAssemblage.objects
            .filter(ordre=ordre, active=True, consomme=False)
            .update(active=False))


def disponibilite_par_ligne(ordre):
    """XMFG2 — disponibilité par composant pour l'écran ordre : liste de dicts
    {produit_id, designation, requis, disponible, statut}, `statut` ∈
    {'disponible','partiel','manquant'}. `disponible` = stock total − réservé
    (engagé non consommé, TOUTES réservations confondues, y compris celles de
    CET ordre puisqu'elles sont déjà comptées dans le besoin affiché)."""
    from apps.stock.services import reserved_quantity, available_quantity
    besoins = _ordre_besoin_composants(ordre)
    out = []
    produits = {p.id: p for p in
                _produits_for_ids(ordre.company, list(besoins))}
    for produit_id, requis in besoins.items():
        produit = produits.get(produit_id)
        if produit is None:
            continue
        disponible = available_quantity(produit, reserved_quantity(produit))
        if disponible >= requis:
            statut = 'disponible'
        elif disponible > 0:
            statut = 'partiel'
        else:
            statut = 'manquant'
        out.append({
            'produit_id': produit_id,
            'designation': produit.nom,
            'requis': requis,
            'disponible': disponible,
            'statut': statut,
        })
    out.sort(key=lambda x: x['designation'])
    return out


def _produits_for_ids(company, ids):
    from apps.stock.models import Produit
    if not ids:
        return Produit.objects.none()
    return Produit.objects.filter(company=company, id__in=ids)


def alerter_penurie_assemblage(ordre):
    """XMFG2 — alerte non bloquante (`apps.notifications`, import
    function-local) pour un ordre PLANIFIÉ dont un composant passe sous le
    besoin. Best-effort : ne lève jamais."""
    try:
        from apps.notifications.services import notify_many, resolve_recipients
        from apps.notifications.types_evenements import EventType
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations.alerter_penurie_assemblage : exception ignorée", exc_info=True)
        return
    manquants = [d for d in disponibilite_par_ligne(ordre)
                 if d['statut'] != 'disponible']
    if not manquants:
        return
    try:
        recipients = resolve_recipients(ordre.company, EventType.STOCK_LOW)
        titre = f'Composants manquants — ordre {ordre.reference}'
        corps = ', '.join(
            f"{m['designation']} (besoin {m['requis']}, dispo {m['disponible']})"
            for m in manquants)
        notify_many(recipients, EventType.STOCK_LOW, titre, body=corps,
                    company=ordre.company)
    except Exception:  # pragma: no cover - défensif
        logger.warning('%s : échec ignoré (dégradé)', 'alerter_penurie_assemblage', exc_info=True)


# ── XMFG6 — Composants personnalisables par ordre (kit sur-mesure) ───────────
# Les lignes (`OrdreAssemblageLigne`) sont copiées depuis la BOM du kit à la
# CRÉATION de l'ordre, puis éditables tant que l'ordre est planifié. XMFG1 et
# XMFG2 lisent ces lignes en priorité (repli BOM si absentes — voir
# `_ordre_besoin_composants` ci-dessus, déjà écrit pour ce repli).

def seed_lignes_assemblage(ordre):
    """XMFG6 — copie la BOM du kit en lignes d'ordre éditables, UNE fois (à la
    création), quantités gonflées du taux de perte attendu (XMFG11). Idempotent :
    n'écrase jamais des lignes déjà présentes (même partiellement personnalisées)."""
    from .models import OrdreAssemblageLigne
    # ACHT100 — seules les lignes issues du kit verrouillent l'idempotence :
    # une ligne ajoutée à la main ne doit pas empêcher la re-génération.
    if ordre.lignes.filter(
            origine=OrdreAssemblageLigne.Origine.KIT).exists():
        return list(ordre.lignes.all())
    lignes = [
        OrdreAssemblageLigne(
            ordre=ordre, produit=c.produit, designation=c.designation,
            quantite=_besoin_avec_perte(
                (c.quantite or 0) * ordre.quantite, c.taux_perte_pct),
            origine=OrdreAssemblageLigne.Origine.KIT)
        for c in ordre.kit.composants.all()
    ]
    OrdreAssemblageLigne.objects.bulk_create(lignes)
    return list(ordre.lignes.all())


def cout_prevu_assemblage(ordre):
    """XMFG6 — coût prévu de l'ordre : somme(lignes.quantite × produit.prix_achat)
    si des lignes existent, sinon somme(BOM du kit × ordre.quantite ×
    prix_achat) — repli BOM. Décimal, jamais négatif."""
    from decimal import Decimal
    total = Decimal('0')
    lignes = list(getattr(ordre, 'lignes', None).all()) if hasattr(
        ordre, 'lignes') else []
    if lignes:
        for ligne in lignes:
            if ligne.produit_id is None:
                continue
            prix = getattr(ligne.produit, 'prix_achat', None) or Decimal('0')
            total += Decimal(str(ligne.quantite or 0)) * Decimal(str(prix))
        return total
    for c in relation(ordre.kit, 'composants', 'produit'):  # APRF39 : cache préchargé de la liste
        if c.produit_id is None:
            continue
        prix = getattr(c.produit, 'prix_achat', None) or Decimal('0')
        qte = (c.quantite or 0) * ordre.quantite
        total += Decimal(str(qte)) * Decimal(str(prix))
    return total


# ── XMFG7 — Capture des numéros de série à l'assemblage + étiquette ──────────
# Comble le trou noir entre la réception (FG61) et la pose (`ComponentSerial`) :
# à la clôture, on relève les séries du composite produit (une par unité) et,
# en option, celles des composants sérialisés consommés (liées au composite).

def enregistrer_series_assemblage(ordre, *, series_composite, series_composants,
                                  user):
    """XMFG7 — enregistre les séries relevées à la clôture. `series_composite` =
    liste de numéros (une entrée par unité produite, dans l'ordre) ;
    `series_composants` = liste optionnelle de dicts
    {produit_id, numero_serie, composite_index} (`composite_index` = index
    dans `series_composite` pour lier le composant à son unité). Renvoie la
    liste des `SerieAssemblage` créées."""
    from .models import SerieAssemblage
    created = []
    composite_objs = []
    for numero in series_composite:
        numero = (numero or '').strip()
        if not numero:
            continue
        obj = SerieAssemblage.objects.create(
            company=ordre.company, ordre=ordre, produit=ordre.kit.produit_compose,
            numero_serie=numero, role=SerieAssemblage.Role.COMPOSITE,
            created_by=user)
        composite_objs.append(obj)
        created.append(obj)
    for entry in (series_composants or []):
        numero = (entry.get('numero_serie') or '').strip()
        if not numero:
            continue
        idx = entry.get('composite_index')
        composite_ref = None
        if isinstance(idx, int) and 0 <= idx < len(composite_objs):
            composite_ref = composite_objs[idx]
        from apps.stock.models import Produit
        produit = None
        produit_id = entry.get('produit_id')
        if produit_id:
            produit = Produit.objects.filter(
                id=produit_id, company=ordre.company).first()
        obj = SerieAssemblage.objects.create(
            company=ordre.company, ordre=ordre, produit=produit,
            numero_serie=numero, role=SerieAssemblage.Role.COMPOSANT,
            composite_ref=composite_ref, created_by=user)
        created.append(obj)
    return created


def etiquette_items_assemblage(ordre):
    """XMFG7 — items d'étiquette (jeton QR + titre + sous-titre, SANS AUCUN
    PRIX) pour chaque unité composite avec série enregistrée sur cet ordre.
    Format attendu par `apps.stock.labels.render_labels_html`."""
    from .models import SerieAssemblage
    series = ordre.series.filter(role=SerieAssemblage.Role.COMPOSITE)
    kit_nom = ordre.kit.nom
    items = []
    for s in series:
        items.append({
            'token': f'ASMSER:{s.id}',
            'titre': kit_nom,
            'sous_titre': s.numero_serie,
        })
    return items


# ── XMFG12 — Ordre de démontage (unbuild) ─────────────────────────────────────

#: ACHT17 — message unique d'un en-tête d'ordre figé.
MESSAGE_ORDRE_FIGE = "Ordre figé : annulez-le et recréez-le."

#: ACHT17 — champs d'en-tête figés hors « planifié » (assemblage / démontage).
CHAMPS_FIGES_ORDRE_ASSEMBLAGE = (
    'kit', 'quantite', 'quantite_produite', 'emplacement_source',
    'emplacement_destination', 'devis', 'chantier')
CHAMPS_FIGES_ORDRE_DEMONTAGE = (
    'kit', 'quantite', 'emplacement_source', 'emplacement_destination')


def champs_entete_ordre_modifies(ordre, donnees, champs):
    """ACHT17 — champs d'en-tête de ``champs`` dont ``donnees`` (corps
    validé) change réellement la valeur sur ``ordre``."""
    modifies = []
    for nom in champs:
        if nom not in donnees:
            continue
        nouveau = donnees[nom]
        nouveau = getattr(nouveau, 'pk', nouveau)
        actuel = getattr(ordre, f'{nom}_id', None) if hasattr(
            ordre, f'{nom}_id') else getattr(ordre, nom, None)
        if nouveau != actuel:
            modifies.append(nom)
    return modifies


def recreer_nomenclature_ordre_assemblage(ordre, user=None):
    """ACHT17 (C-ACHT-016) — un ordre d'assemblage PLANIFIÉ dont le kit ou la
    quantité change : ses lignes sont recopiées depuis la BOM du kit courant
    × la quantité courante, la révision de nomenclature est re-figée, et ses
    réservations composant sont re-semées (les non consommées des composants
    disparus sont libérées). La clôture consomme donc toujours la
    nomenclature du kit produit × la quantité produite."""
    from .models import OrdreAssemblageLigne, ReservationAssemblage
    # ACHT100 — seules les lignes issues du kit sont régénérées : les lignes
    # ajoutées à la main (origine « ajout ») sont conservées telles quelles.
    ordre.lignes.filter(origine=OrdreAssemblageLigne.Origine.KIT).delete()
    (ReservationAssemblage.objects
     .filter(ordre=ordre, active=True, consomme=False)
     .update(active=False))
    revision, _created = snapshot_revision_kit(ordre.kit, user=user)
    if ordre.revision_kit_numero != revision.numero:
        ordre.revision_kit_numero = revision.numero
        ordre.save(update_fields=['revision_kit_numero'])
    seed_lignes_assemblage(ordre)
    seed_reservations_assemblage(ordre)


def recreer_lignes_ordre_demontage(ordre_demontage):
    """ACHT17 — jumeau démontage : lignes recopiées depuis la BOM du kit
    courant × la quantité courante (ordre planifié)."""
    # ACHT100 (jumeau) — les lignes ajoutées à la main sont conservées.
    ordre_demontage.lignes.filter(
        origine=ordre_demontage.lignes.model.Origine.KIT).delete()
    seed_lignes_demontage(ordre_demontage)


def seed_lignes_demontage(ordre_demontage):
    """XMFG12 — copie la BOM du kit en lignes de démontage éditables (quantité
    ATTENDUE = BOM × ordre.quantite ; RÉCUPÉRÉE par défaut = attendue, éditable
    ligne à ligne avant la clôture). Idempotent."""
    from .models import OrdreDemontageLigne
    if ordre_demontage.lignes.filter(
            origine=OrdreDemontageLigne.Origine.KIT).exists():
        return list(ordre_demontage.lignes.all())
    lignes = [
        OrdreDemontageLigne(
            ordre=ordre_demontage, produit=c.produit, designation=c.designation,
            quantite_attendue=(c.quantite or 0) * ordre_demontage.quantite,
            quantite_recuperee=(c.quantite or 0) * ordre_demontage.quantite,
        )
        for c in ordre_demontage.kit.composants.all()
    ]
    OrdreDemontageLigne.objects.bulk_create(lignes)
    return list(ordre_demontage.lignes.all())


# ── XMFG13 — Contrôle qualité de fin d'assemblage (gate avant clôture) ───────

def instancier_controle_qualite(ordre):
    """XMFG13 — instancie la checklist QC du kit sur cet ordre (une fois),
    depuis `ControleQualiteItemModele`. Kit sans modèle (ou modèle inactif) →
    ne crée rien (comportement actuel inchangé). Idempotent."""
    from .models import ControleQualiteOrdre
    modele = getattr(ordre.kit, 'controle_qualite_modele', None)
    if modele is None or not modele.active:
        return []
    existants = set(
        ordre.controles_qualite.values_list('item_modele_id', flat=True))
    items = modele.items.all()
    a_creer = [
        ControleQualiteOrdre(ordre=ordre, item_modele=item)
        for item in items if item.id not in existants
    ]
    if a_creer:
        ControleQualiteOrdre.objects.bulk_create(a_creer)
    return list(ordre.controles_qualite.select_related('item_modele').all())


def controle_qualite_bloque_cloture(ordre):
    """XMFG13 — True si l'ordre a un modèle QC actif et que la checklist n'est
    PAS entièrement passée (tout item doit être `pass` ; un `fail` ou
    `en_attente` bloque). Kit sans modèle → jamais bloquant (False)."""
    modele = getattr(ordre.kit, 'controle_qualite_modele', None)
    if modele is None or not modele.active:
        return False
    from .models import ControleQualiteOrdre
    controles = instancier_controle_qualite(ordre)
    if not controles:
        return False
    return any(
        c.resultat != ControleQualiteOrdre.Resultat.PASS_ for c in controles)


class SaisieAtelierRefusee(ValueError):
    """ACHT26 — saisie d'atelier refusée ; ``erreurs`` = {champ: message}."""

    def __init__(self, erreurs):
        self.erreurs = erreurs
        super().__init__(' '.join(str(v) for v in erreurs.values()))


def _dec_txt(valeur):
    """ACHT26 — Decimal lisible (1.00 → « 1 », 2.50 → « 2.5 »), « — » si
    absent."""
    if valeur is None:
        return '—'
    from decimal import Decimal
    texte = format(Decimal(str(valeur)).normalize(), 'f')
    return texte


def _exiger_ordre_ouvert_saisie(ordre):
    """ACHT26 — aucune saisie de contrôle qualité ni d'étape une fois l'ordre
    terminé ou annulé."""
    from .models import OrdreAssemblage
    if ordre.statut in (OrdreAssemblage.Statut.TERMINE,
                        OrdreAssemblage.Statut.ANNULE):
        raise SaisieAtelierRefusee({'statut': (
            f"Ordre {ordre.get_statut_display().lower()} : saisie "
            "figée.")})


def enregistrer_controle_qualite(ordre, item_modele_id, *, resultat,
                                 valeur_mesuree=None, photo=None, user):
    """XMFG13 — enregistre le résultat d'un item QC pour cet ordre. Si une
    tolérance (valeur_min/max) est définie sur l'item ET qu'une valeur mesurée
    est fournie SANS résultat explicite, le pass/fail est déduit automatiquement."""
    from decimal import Decimal, InvalidOperation
    from django.utils import timezone
    from .models import ControleQualiteOrdre

    _exiger_ordre_ouvert_saisie(ordre)  # ACHT26
    controle = ControleQualiteOrdre.objects.select_related('item_modele').get(
        ordre=ordre, item_modele_id=item_modele_id)
    item = controle.item_modele

    if valeur_mesuree in ('',):
        valeur_mesuree = None
    if valeur_mesuree is not None and not isinstance(valeur_mesuree, Decimal):
        try:
            valeur_mesuree = Decimal(str(valeur_mesuree))
        except (InvalidOperation, ValueError, TypeError):
            raise ValueError('valeur_mesuree invalide.')
    # ACHT26 (C-ACHT-024) — résultat borné à la liste ; un « pass » saisi
    # hors tolérance est refusé (il faut enregistrer un échec).
    if resultat in ('',):
        resultat = None
    if resultat is not None and resultat not in ControleQualiteOrdre.Resultat.values:
        raise SaisieAtelierRefusee({'resultat': (
            f"Résultat « {resultat} » inconnu : pass, fail ou en_attente.")})
    if (resultat == ControleQualiteOrdre.Resultat.PASS_
            and valeur_mesuree is not None
            and ((item.valeur_min is not None
                  and valeur_mesuree < item.valeur_min)
                 or (item.valeur_max is not None
                     and valeur_mesuree > item.valeur_max))):
        raise SaisieAtelierRefusee({'resultat': (
            f"Valeur {_dec_txt(valeur_mesuree)} hors tolérance "
            f"[{_dec_txt(item.valeur_min)} ; {_dec_txt(item.valeur_max)}] : "
            "enregistrez un échec.")})

    if resultat is None and valeur_mesuree is not None and (
            item.valeur_min is not None or item.valeur_max is not None):
        ok = True
        if item.valeur_min is not None and valeur_mesuree < item.valeur_min:
            ok = False
        if item.valeur_max is not None and valeur_mesuree > item.valeur_max:
            ok = False
        resultat = (ControleQualiteOrdre.Resultat.PASS_ if ok
                    else ControleQualiteOrdre.Resultat.FAIL)

    controle.resultat = resultat or ControleQualiteOrdre.Resultat.EN_ATTENTE
    controle.valeur_mesuree = valeur_mesuree
    if photo is not None:
        controle.photo = photo
    controle.controle_par = user
    controle.date_controle = timezone.now()
    controle.save(update_fields=[
        'resultat', 'valeur_mesuree', 'photo', 'controle_par', 'date_controle'])

    return controle


# ── XMFG14 — Gamme légère : étapes d'assemblage ──────────────────────────────

def instancier_etapes_ordre(ordre):
    """XMFG14 — instancie la checklist d'exécution du kit sur cet ordre (une
    fois), depuis `EtapeAssemblage`. Kit sans étape → ne crée rien (mode
    opératoire absent = comportement actuel inchangé). Idempotent."""
    from .models import EtapeOrdre
    etapes_modele = ordre.kit.etapes_assemblage.all()
    if not etapes_modele:
        return []
    existants = {e.etape_modele_id for e in ordre.etapes.all()}  # APRF39 : cache préchargé de la liste
    a_creer = [
        EtapeOrdre(ordre=ordre, etape_modele=etape)
        for etape in etapes_modele if etape.id not in existants
    ]
    EtapeOrdre.objects.bulk_create(a_creer)  # liste vide : aucune requête
    return list(relation(ordre, 'etapes', 'etape_modele', frais=bool(a_creer)))


def cocher_etape_ordre(ordre, etape_modele_id, *, fait, duree_reelle_min, user):
    """XMFG14 — coche (ou décoche) une étape d'exécution avec la durée réelle
    saisie. `fait_par`/`fait_le` posés côté serveur quand `fait=True`."""
    from django.utils import timezone
    from .models import EtapeOrdre

    _exiger_ordre_ouvert_saisie(ordre)  # ACHT26 — même garde que le QC
    etape_ordre = EtapeOrdre.objects.get(
        ordre=ordre, etape_modele_id=etape_modele_id)
    etape_ordre.fait = bool(fait)
    etape_ordre.duree_reelle_min = duree_reelle_min
    if etape_ordre.fait:
        etape_ordre.fait_par = user
        etape_ordre.fait_le = timezone.now()
    else:
        etape_ordre.fait_par = None
        etape_ordre.fait_le = None
    etape_ordre.save(update_fields=[
        'fait', 'duree_reelle_min', 'fait_par', 'fait_le'])
    return etape_ordre


def totaux_temps_ordre(ordre):
    """XMFG14 — totaux prévu/réel (minutes) sur les étapes de cet ordre.
    Renvoie {'prevu': int|None, 'reel': int, 'complet': bool}. `prevu` est None
    si aucune étape n'a de durée attendue renseignée."""
    etapes = instancier_etapes_ordre(ordre)
    if not etapes:
        return {'prevu': None, 'reel': 0, 'complet': True}
    prevu = 0
    a_une_duree = False
    reel = 0
    for e in etapes:
        if e.etape_modele.duree_attendue_min is not None:
            prevu += e.etape_modele.duree_attendue_min
            a_une_duree = True
        if e.duree_reelle_min is not None:
            reel += e.duree_reelle_min
    return {
        'prevu': prevu if a_une_duree else None,
        'reel': reel,
        'complet': all(e.fait for e in etapes),
    }


# ── AUD819 — SEUL point d'écriture du statut des documents du kit ────────────
# Constat réparé : ``DemandeAchat``/``OrdreSousTraitance`` déclaraient une table
# ``TRANSITIONS`` (kit ``core.documents``) qui n'était JAMAIS consultée — douze
# sites écrivaient ``statut = …`` à la main, de sorte que (a) le graphe d'états
# avait deux propriétaires divergents et (b) ``core.events.document_statut_change``
# n'était jamais émis pour ces documents (tout futur abonné — audit, notification,
# KPI — restait silencieusement aveugle). Ce service est l'unique adaptateur : il
# route CHAQUE écriture par ``core.documents.changer_statut``.


def _log_transition_statut_chatter(instance, ancien, nouveau, *, user=None):
    """NTP2P44 — journalise ancien→nouveau sur le chatter générique
    (``records.Activity``) pour CHAQUE document du kit passant par
    ``appliquer_statut_document`` (``DemandeAchat``/``OrdreSousTraitance`` à
    ce jour — toutes deux déjà cibles ARC30 dans
    ``apps/installations/platform.py``, chatter câblé sur leur viewset via
    ``ChatterViewSetMixin``). Réutilise ``apps.records.services`` (fondation) :
    aucun modèle ``*Activity`` maison, exactement le patron ``crm.LeadActivity``/
    ``innovation.idee``. Best-effort strict — ne doit JAMAIS faire échouer la
    transition métier elle-même (même contrat que les émetteurs d'événement
    ``core.events`` de ce module)."""
    try:
        from apps.records.services import log_field_change
        log_field_change(
            instance, 'statut', ancien, nouveau, user=user,
            field_label='Statut')
    except Exception:  # best-effort, jamais bloquant
        import logging
        logging.getLogger(__name__).warning(
            'NTP2P44 : journal chatter de transition échoué (%s %s)',
            type(instance).__name__, getattr(instance, 'pk', '?'),
            exc_info=True)


def appliquer_statut_document(instance, cible, *, user=None, champs=None):
    """AUD819 — applique une transition de statut GARDÉE sur un document du kit.

    ``champs`` (dict champ→valeur) porte les champs annexes de l'action
    (``approuvee_par``, ``date_decision``, ``motif_refus``, ``date_emission``,
    ``montant_realise``…) : ils sont posés EN MÉMOIRE, persistés, puis la
    transition elle-même est déléguée à ``core.documents.changer_statut`` — qui
    vérifie la table ``TRANSITIONS`` du document, persiste le statut et ÉMET
    ``core.events.document_statut_change``. L'ensemble est atomique : une
    transition refusée (``TransitionRefusee``) annule aussi l'écriture des
    champs annexes — un refus ne laisse AUCUNE trace.

    Ré-application idempotente (``cible == instance.statut``) : conservée telle
    quelle, sans passer par le garde et SANS émettre d'événement. Les actions de
    vue historiques l'acceptent explicitement (re-soumettre une demande déjà
    soumise, re-clôturer un ordre déjà clos) et les tables ``TRANSITIONS`` ne la
    déclarent PAS — un document ne « transite » pas vers lui-même (cf. la
    docstring de ``changer_statut``), et rien n'a changé d'état à annoncer.

    NTP2P44 — une transition RÉELLE (pas la ré-application idempotente
    ci-dessus) pose EN OUTRE une entrée ancien→nouveau sur le chatter
    générique de l'instance (``_log_transition_statut_chatter``), best-effort.

    Retourne l'instance mutée.
    """
    from django.db import transaction

    from core.documents import changer_statut

    champs = dict(champs or {})
    for nom, valeur in champs.items():
        setattr(instance, nom, valeur)
    noms = list(champs)
    # ``date_modification`` (auto_now historique) n'est pas dans le
    # ``update_fields`` de ``changer_statut`` : on l'horodate ici pour garder
    # le comportement des actions de vue d'origine.
    if any(f.name == 'date_modification' for f in instance._meta.get_fields()):
        noms.append('date_modification')
    with transaction.atomic():
        if instance.statut == cible:
            instance.save(update_fields=['statut'] + noms)
            return instance
        if noms:
            instance.save(update_fields=noms)
        ancien = instance.statut
        changer_statut(instance, cible, user=user)
        _effets_statut_demande_achat(instance, cible)
    _log_transition_statut_chatter(instance, ancien, cible, user=user)
    return instance


def _effets_statut_demande_achat(instance, cible):
    """ACHT13 (C-ACHT-011) — effets attachés au POINT D'ÉCRITURE du statut
    d'une demande d'achat : toute entrée en « refusée » (action `refuser`,
    `rejeter-etape`, boîte d'approbations `decider_demande_achat`) rend
    l'enveloppe budgétaire engagée — une seule fois, dans la transaction de
    la transition."""
    from .models import DemandeAchat
    if (isinstance(instance, DemandeAchat)
            and cible == DemandeAchat.Statut.REFUSEE):
        liberer_budget_demande_achat(instance)


# ── NTP2P38 — Événements Procure-to-Pay émis sur le bus ``core.events`` ──────
# Deux gestes d'achat, deux émetteurs. Ils vivent ici (dans le service, jamais
# dans une vue) pour que TOUS les chemins de décision passent par le même
# point : ``apps.automation`` peut alors s'abonner une fois et voir chaque
# approbation, d'où qu'elle vienne.
#
# Best-effort, TOUJOURS : un abonné cassé (notification, webhook sortant) ne
# doit jamais faire échouer l'approbation elle-même — l'achat est le geste
# métier, la notification n'en est que la conséquence.


def emettre_demande_achat_approuvee(demande, *, user=None):
    """Émet ``core.events.demande_achat_approuvee`` pour ``demande`` (NTP2P38).

    À appeler UNIQUEMENT quand la réquisition vient d'atteindre ``approuvee``.
    Tout chemin d'approbation doit passer par ici — y compris
    ``views/demande_achat.py``, qui décide hors de ce module.
    """
    try:
        from core.events import demande_achat_approuvee
        demande_achat_approuvee.send(
            sender='apps.installations.services',
            demande=demande,
            company=demande.company,
            user=user,
            montant_estime=getattr(demande, 'montant_estime', None))
    except Exception:  # best-effort, jamais bloquant
        import logging
        logging.getLogger(__name__).warning(
            'NTP2P38 : émission demande_achat_approuvee échouée (demande %s)',
            getattr(demande, 'pk', '?'), exc_info=True)


# ── XKB1 — boîte d'approbations centralisée (écriture cross-app) ─────────────
class DecisionError(Exception):
    """Décision invalide sur une réquisition d'achat (statut non éligible)."""


@sous_verrou('demande_achat')
def decider_demande_achat(demande_achat, *, approuver, user, motif_refus=''):
    """XKB1 — approuve/refuse une réquisition d'achat (FG310) depuis
    l'agrégateur d'approbations cross-app (``apps/reporting``).

    Réutilise EXACTEMENT les règles de ``DemandeAchatViewSet.approuver`` /
    ``.refuser`` (seule une demande ``SOUMISE`` est décidable ; l'approbateur
    et la date de décision sont posés côté serveur). Lève ``DecisionError`` si
    la demande n'est pas au statut attendu.

    AUD312 — ce point d'entrée ne consultait pas
    ``workflow_approbation_achat_actif`` : une demande sous plan d'approbation
    NTP2P2 (N approbateurs séquentiels) était approuvée EN UN COUP depuis
    l'écran d'approbations générique, laissant des ``EtapeApprobationAchat``
    ``en_attente`` orphelines et perdant la séparation des tâches
    (``sod_stricte``) — perte d'intégrité.

    AAPV32 — la boîte d'approbations n'exigeait que le palier Responsable :
    le service exige désormais ``approuver_demande_achat`` (``PermissionDenied``,
    403) et la séparation créateur/décideur sous ``sod_stricte`` (409).
    """
    from django.core.exceptions import PermissionDenied
    from django.utils import timezone

    from core.documents import TransitionRefusee
    from core.permissions import _user_has_or_legacy

    from .models import DemandeAchat, EtapeApprobationAchat

    if not _user_has_or_legacy(user, 'approuver_demande_achat'):
        raise PermissionDenied(
            "Permission « approuver_demande_achat » requise pour décider une "
            "demande d'achat.")
    try:
        verifier_separation_taches_achat(demande_achat, user)
    except ApprobationAchatError as exc:
        raise DecisionError(str(exc))

    # ENF15 — deux décisions concurrentes passaient toutes deux la garde de
    # statut (lue avant la transaction) : ``sous_verrou`` verrouille et RELIT
    # la demande avant la garde (patron AUD217/AUD320).
    if demande_achat.statut != DemandeAchat.Statut.SOUMISE:
        raise DecisionError(
            "Seule une demande soumise peut être décidée.")
    # AUD312 — converge avec `DemandeAchatViewSet.approuver` : sous plan
    # d'approbation actif, la décision passe par « approuver-etape », jamais
    # par la boîte d'approbations générique.
    if workflow_approbation_achat_actif(demande_achat):
        raise DecisionError(
            "Un plan d'approbation est en cours sur cette demande : validez "
            "les étapes via « approuver-etape ».")

    # AUD819 — la transition passe par la table TRANSITIONS du kit (garde +
    # événement ``document_statut_change``), jamais par un ``statut = …`` direct.
    if approuver:
        cible, motif = DemandeAchat.Statut.APPROUVEE, None
    else:
        cible = DemandeAchat.Statut.REFUSEE
        motif = (motif_refus or '').strip() or None
    try:
        appliquer_statut_document(
            demande_achat, cible, user=user,
            champs={'approuvee_par': user,
                    'date_decision': timezone.now(),
                    'motif_refus': motif})
    except TransitionRefusee as exc:
        raise DecisionError(str(exc))
    if not approuver:
        # AUD312 — miroir exact du refus par la vue : plus d'étape orpheline.
        demande_achat.etapes_approbation.filter(
            statut=EtapeApprobationAchat.Statut.EN_ATTENTE
        ).update(statut=EtapeApprobationAchat.Statut.REJETE,
                 decision_le=timezone.now())
    else:
        # NTP2P38 — la réquisition est approuvée : le bus l'annonce.
        emettre_demande_achat_approuvee(demande_achat, user=user)
    return demande_achat


# ── XFSM3 — Replanification en masse d'une journée ───────────────────────────
# Construit sur XFSM2 (meilleur créneau) / FG301 (nivellement) : entrée = un
# jour + (optionnellement) un technicien absent ou une liste d'IDs. Sortie =
# propositions de nouveaux créneaux/techniciens (réutilise la même logique
# de scoring que XFSM2, respecte FG300/FG302), puis application en un appel.
# `?simuler=1` (dry-run) ne mute rien — jamais de conflit créé (les créneaux
# proposés excluent déjà les techniciens en conflit/indisponibles ce jour-là,
# héritage direct de XFSM2).

def previsualiser_replanification_masse(company, *, jour, technicien_id=None,
                                        intervention_ids=None):
    """XFSM3 — propositions de re-slot pour un jour donné (dry-run, NE MUTE
    RIEN). Cible soit toutes les interventions du `technicien_id` donné ce
    jour-là, soit une liste explicite `intervention_ids` (les deux
    combinables : filtre supplémentaire). Chaque proposition réutilise
    ``selectors.suggerer_creneau`` (habilitation/conflit/indispo/charge/
    distance) — le créneau proposé ne recrée jamais de conflit FG300. Un même
    couple (technicien, date) n'est JAMAIS proposé deux fois DANS le même lot
    (sinon deux interventions du lot se recréeraient un conflit entre elles
    avant même d'être enregistrées) : chaque proposition déjà retenue plus
    haut dans le lot est exclue des candidats suivants, en repliant sur le
    meilleur candidat restant (APRF41 : lot calculé par `suggerer_creneaux_lot`). Renvoie
    ``{jour, propositions: [{intervention_id, installation_id,
    type_intervention, technicien_actuel_id, proposition}]}``."""
    from .models import Intervention
    from .planification_lot import suggerer_creneaux_lot

    qs = Intervention.objects.filter(company=company, date_prevue=jour, annulee=False).exclude(  # ACSV10
        statut__in=(Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE))
    if technicien_id is not None:
        qs = qs.filter(technicien_id=technicien_id)
    if intervention_ids:
        qs = qs.filter(id__in=intervention_ids)

    propositions = []
    reserves_dans_le_lot = set()
    interventions = list(qs.select_related('installation'))
    # APRF41 — ressources de la fenêtre chargées UNE fois pour tout le lot.
    lot = suggerer_creneaux_lot(company, [i.installation_id for i in interventions], n=10)
    for interv in interventions:
        proposition = next((c for c in lot[interv.installation_id]['propositions']
                            if (c['technicien_id'], c['date']) not in reserves_dans_le_lot), None)
        if proposition is not None:
            reserves_dans_le_lot.add(
                (proposition['technicien_id'], proposition['date']))
        propositions.append({
            'intervention_id': interv.id,
            'installation_id': interv.installation_id,
            'type_intervention': interv.type_intervention,
            'technicien_actuel_id': interv.technicien_id,
            'proposition': proposition,
        })
    return {'jour': str(jour), 'propositions': propositions}


MESSAGE_DATE_INVALIDE = 'Date invalide (AAAA-MM-JJ).'


def parser_date_rdv(brut):
    """ACHT38 — date de rendez-vous parsée et validée (AAAA-MM-JJ). Lève
    `ValueError(MESSAGE_DATE_INVALIDE)` : jamais d'écriture d'une chaîne brute
    sur un `DateField` (500 + transaction cassée)."""
    import datetime
    from django.utils.dateparse import parse_date

    if isinstance(brut, datetime.datetime):
        return brut.date()
    if isinstance(brut, datetime.date):
        return brut
    try:
        valeur = parse_date(str(brut or '').strip())
    except ValueError:
        valeur = None
    if valeur is None:
        raise ValueError(MESSAGE_DATE_INVALIDE)
    return valeur


def enregistrer_report_rdv(intervention, ancienne_date, motif, user, *,
                           confirme=None, trace=True):
    """ACHT38 — effets d'un REPORT de rendez-vous (la date est déjà écrite) :
    confirmation remise à zéro (le client n'a pas accepté la nouvelle date),
    compteur `rdv_reschedule_count` incrémenté atomiquement (F, AUD829), trace
    au chatter. `confirme` (optionnel) repose explicitement la confirmation
    après le report (geste « confirmer-rdv » avec nouvelle date)."""
    from django.db.models import F
    from django.utils import timezone
    from . import intervention_activity

    intervention.rdv_confirme = bool(confirme)
    intervention.rdv_confirme_le = timezone.now() if confirme else None
    intervention.save(update_fields=['rdv_confirme', 'rdv_confirme_le'])
    type(intervention).objects.filter(pk=intervention.pk).update(
        rdv_reschedule_count=F('rdv_reschedule_count') + 1)
    intervention.refresh_from_db(fields=['rdv_reschedule_count'])
    if trace:
        motif = (motif or '').strip()
        intervention_activity.log_note(
            intervention, user,
            f"RDV reporté du {ancienne_date or '—'} au "
            f"{intervention.date_prevue}"
            f"{f' ({motif})' if motif else ''} "
            f"(report n°{intervention.rdv_reschedule_count}).")
    return intervention


def replanifier(intervention, date, motif, user, *, confirme=None,
                technicien_id=None, trace=True):
    """ACHT38 — SERVICE UNIQUE de report d'un rendez-vous d'intervention
    (`confirmer-rdv`, replanification de masse ; le PATCH de `date_prevue`
    passe par `enregistrer_report_rdv`). La date est PARSÉE avant toute
    écriture (`ValueError` → 400 côté vue). Une date identique à l'actuelle
    n'est pas un report : seule la confirmation éventuelle est posée.
    Renvoie `True` si c'était un report."""
    nouvelle = parser_date_rdv(date)
    ancienne = intervention.date_prevue
    champs = []
    if technicien_id is not None and (
            intervention.technicien_id != technicien_id):
        intervention.technicien_id = technicien_id
        champs.append('technicien')
    report = nouvelle != ancienne
    if report:
        intervention.date_prevue = nouvelle
        champs.append('date_prevue')
    if champs:
        intervention.save(update_fields=champs)
    if report:
        enregistrer_report_rdv(
            intervention, ancienne, motif, user, confirme=confirme,
            trace=trace)
    elif confirme is not None:
        from django.utils import timezone
        intervention.rdv_confirme = bool(confirme)
        intervention.rdv_confirme_le = timezone.now() if confirme else None
        intervention.save(update_fields=['rdv_confirme', 'rdv_confirme_le'])
    return report


def appliquer_replanification_masse(company, *, jour, motif, user,
                                    technicien_id=None, intervention_ids=None):
    """XFSM3 — applique en UN appel les propositions de
    ``previsualiser_replanification_masse`` : chaque intervention resolvable
    (une proposition existe) est déplacée vers le technicien + date proposés,
    le compteur `rdv_reschedule_count` (FG78) est incrémenté et un chatter
    (motif) est posé, et le technicien réassigné est notifié (best-effort,
    `apps.notifications`). Les interventions SANS proposition (aucun
    créneau disponible dans la fenêtre XFSM2) sont laissées INTACTES et
    listées à part. Renvoie
    ``{jour, deplacees: [...], non_resolues: [intervention_id...]}``."""
    from django.db import transaction
    from . import intervention_activity
    from .models import Intervention

    motif = (motif or '').strip()
    preview = previsualiser_replanification_masse(
        company, jour=jour, technicien_id=technicien_id,
        intervention_ids=intervention_ids)

    deplacees = []
    non_resolues = []
    with transaction.atomic():
        for entry in preview['propositions']:
            proposition = entry['proposition']
            if proposition is None:
                non_resolues.append(entry['intervention_id'])
                continue
            interv = Intervention.objects.select_for_update().get(
                id=entry['intervention_id'], company=company)
            ancien_tech_id = interv.technicien_id
            nouvelle_date = proposition['date']
            nouveau_tech_id = proposition['technicien_id']
            # ACHT38 — service unique : date parsée, compteur, confirmation
            # remise à zéro (la trace de masse ci-dessous reste la ligne).
            replanifier(interv, nouvelle_date, motif, user,
                        technicien_id=nouveau_tech_id, trace=False)
            intervention_activity.log_note(
                interv, user,
                f"Replanification en masse ({motif or 'sans motif'}) : "
                f"{ancien_tech_id or 'non assigné'} → {nouveau_tech_id}, "
                f"nouvelle date {nouvelle_date}.")
            _notifier_reassignation(interv, user)
            deplacees.append({
                'intervention_id': interv.id,
                'ancien_technicien_id': ancien_tech_id,
                'nouveau_technicien_id': nouveau_tech_id,
                'nouvelle_date': nouvelle_date,
            })
    return {
        'jour': str(jour), 'deplacees': deplacees,
        'non_resolues': non_resolues,
    }


def _notifier_intervention_assignee(interv, user):
    """CHT9 — notifie (best-effort, ne lève jamais) le technicien affecté OU
    RÉAFFECTÉ à une intervention (``views/intervention.py`` — ``perform_
    create``/``perform_update``, seulement quand le technicien change, garde
    YHIRE9). Sa PROPRE clé (``INTERVENTION_ASSIGNEE``) — jusqu'ici cette
    affectation n'était tout simplement notifiée à personne.

    QJR4-05 — même motif que ``_notifier_chantier_assigne``/``_notifier_
    reassignation`` : l'appelant peut exécuter ceci DANS une transaction
    (``perform_update`` ouvre un ``with transaction.atomic()``) ; l'envoi part
    donc par ``transaction.on_commit`` — jamais sous verrou, jamais du tout si
    la transaction échoue."""
    try:
        from django.db import transaction
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations._notifier_intervention_assignee : exception ignorée", exc_info=True)
        return
    if not interv.technicien_id:
        return
    try:
        titre = f"Intervention assignée — #{interv.id}"
        destinataire = interv.technicien
        corps = (f"Chantier {interv.installation.reference}."
                 if interv.installation_id else f"Intervention #{interv.id}.")
        if interv.date_prevue:
            corps += f" Prévue le {interv.date_prevue}."
        company = interv.company
        lien = f'/interventions?id={interv.id}'

        def _envoyer():
            try:
                notify(destinataire, EventType.INTERVENTION_ASSIGNEE, titre,
                       body=corps, link=lien, company=company)
            except Exception:  # pragma: no cover - défensif
                logger.warning('%s : échec ignoré (dégradé)', '_envoyer', exc_info=True)

        transaction.on_commit(_envoyer)
    except Exception:  # pragma: no cover - défensif
        logger.warning('%s : échec ignoré (dégradé)', '_notifier_intervention_assignee', exc_info=True)


def _notifier_reassignation(interv, user):
    """XFSM3 — notifie (best-effort, ne lève jamais) le technicien réassigné
    d'un changement de créneau.

    QJR422 — MÊME MOTIF que ``_notifier_chantier_assigne`` et plus directement
    vérifiable : l'appelant (``replanifier_en_masse``) exécute cette fonction
    DANS un ``with transaction.atomic()`` qui tient des
    ``select_for_update()`` sur chaque intervention déplacée. L'envoi part donc
    par ``transaction.on_commit`` : jamais sous verrou, et jamais du tout si la
    replanification est annulée."""
    try:
        from django.db import transaction
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations._notifier_reassignation : exception ignorée", exc_info=True)
        return
    if not interv.technicien_id:
        return
    try:
        titre = f"Intervention replanifiée — #{interv.id}"
        destinataire = interv.technicien
        corps = f"Nouvelle date : {interv.date_prevue}."
        company = interv.company
        # CHT9 — sa propre clé (INTERVENTION_REPLANIFIEE), plus l'emprunt de
        # CHANTIER_DUE, + lien réel (lisible depuis CHT8).
        lien = f'/interventions?id={interv.id}'

        def _envoyer():
            try:
                notify(destinataire, EventType.INTERVENTION_REPLANIFIEE,
                       titre, body=corps, link=lien, company=company)
            except Exception:  # pragma: no cover - défensif
                logger.warning('%s : échec ignoré (dégradé)', '_envoyer', exc_info=True)

        transaction.on_commit(_envoyer)
    except Exception:  # pragma: no cover - défensif
        logger.warning('%s : échec ignoré (dégradé)', '_notifier_reassignation', exc_info=True)


# ── XMFG16 — Assemblage sous-traité (façon) avec suivi des composants confiés
# Cycle : à la CONFIRMATION d'un ordre lié à un sous-traitant, les composants
# de sa BOM/lignes sont transférés (TransfertStock, `apps.stock.services`)
# vers un emplacement dédié « chez {sous-traitant} » (créé à la volée). À la
# RÉCEPTION du composite, le backflush XMFG1 consomme les composants DEPUIS
# cet emplacement (`emplacement_source` forcé) et le composite est valorisé
# coût composants + montant façon de l'OST (INTERNE — jamais client-facing,
# jamais dans un PDF).

def confier_composants_soustraitance(ordre):
    """XMFG16 — transfère les composants de l'ordre (lignes XMFG6, repli BOM
    du kit) vers l'emplacement dédié du sous-traitant lié, et POSE cet
    emplacement comme `emplacement_source` de l'ordre (le backflush XMFG1 à la
    clôture consommera DEPUIS cet emplacement). No-op si l'ordre n'a pas de
    `sous_traitant`. Idempotent : ne retransfère pas si `emplacement_source`
    pointe déjà vers l'emplacement du sous-traitant."""
    from apps.stock.services import (
        get_or_create_emplacement_soustraitant, transfer_stock,
        ensure_emplacements)

    if ordre.sous_traitant_id is None:
        return ordre

    emplacement = get_or_create_emplacement_soustraitant(
        ordre.company, ordre.sous_traitant.nom)
    if ordre.emplacement_source_id == emplacement.id:
        return ordre  # déjà confié — idempotent.

    from django.db import transaction

    depot_principal = ensure_emplacements(ordre.company)
    # ACHT24 (C-ACHT-022) — tout ou rien : un composant qui ne peut pas être
    # confié REFUSE le démarrage (ConfiageImpossible nomme le composant) ;
    # aucun transfert partiel ne reste (transaction annulée).
    with transaction.atomic():
        for produit, quantite in _composants_ordre_assemblage(ordre):
            try:
                transfer_stock(
                    company=ordre.company, user=ordre.created_by,
                    produit_id=produit.id, source_id=depot_principal.id,
                    destination_id=emplacement.id, quantite=quantite,
                    note=f'Confié sous-traitant — ordre {ordre.reference}')
            except ValueError as exc:
                raise ConfiageImpossible(
                    f"Composant « {produit.nom} » impossible à confier au "
                    f"sous-traitant : {exc}") from exc
        ordre.emplacement_source = emplacement
        ordre.save(update_fields=['emplacement_source'])
    return ordre


class ConfiageImpossible(Exception):
    """ACHT24 — un composant ne peut pas être confié au sous-traitant."""


def _composants_ordre_assemblage(ordre):
    """(produit, quantité) des composants d'un ordre : lignes XMFG6, repli
    BOM du kit × quantité. Quantités nulles et produits absents ignorés."""
    lignes = list(ordre.lignes.select_related('produit').all())
    composants = (
        [(ligne.produit, ligne.quantite) for ligne in lignes] if lignes
        else [(c.produit, (c.quantite or 0) * ordre.quantite)
              for c in ordre.kit.composants.select_related('produit').all()])
    return [(p, q) for p, q in composants if p is not None and q]


def rapatrier_composants_soustraitance(ordre, user=None):
    """ACHT24 (C-ACHT-022) — à l'annulation d'un ordre sous-traité DÉMARRÉ
    (composants confiés, jamais backflushés), contre-transfère vers le dépôt
    principal ce qui reste de SES composants à l'emplacement du
    sous-traitant (borné au solde réel), par le même `transfer_stock` que le
    confiage. No-op sans sous-traitant, sans confiage ou après backflush.
    Renvoie le nombre de produits rapatriés."""
    from apps.stock.services import ensure_emplacements, transfer_stock

    if (ordre.sous_traitant_id is None or ordre.emplacement_source_id is None
            or ordre.stock_mouvemente):
        return 0
    emplacement = ordre.emplacement_source
    if emplacement.is_principal:
        return 0
    depot_principal = ensure_emplacements(ordre.company)
    soldes = {se.produit_id: se.quantite
              for se in emplacement.stocks.all()}
    rapatries = 0
    for produit, quantite in _composants_ordre_assemblage(ordre):
        a_rendre = min(quantite, soldes.get(produit.id, 0) or 0)
        if a_rendre <= 0:
            continue
        transfer_stock(
            company=ordre.company, user=user or ordre.created_by,
            produit_id=produit.id, source_id=emplacement.id,
            destination_id=depot_principal.id, quantite=a_rendre,
            note=f'Rapatrié du sous-traitant — ordre {ordre.reference} '
                 'annulé')
        soldes[produit.id] = soldes.get(produit.id, 0) - a_rendre
        rapatries += 1
    return rapatries


def cout_composite_soustraite(ordre):
    """XMFG16 — coût du composite reçu d'un sous-traitant : coût composants
    (``cout_prevu_assemblage``, INTERNE) + montant façon de l'OST lié
    (``montant_realise`` si posé, sinon ``montant`` engagé). None si l'ordre
    n'a pas d'``ordre_sous_traitance``. JAMAIS client-facing ni dans un PDF."""
    from decimal import Decimal
    if ordre.ordre_sous_traitance_id is None:
        return None
    ost = ordre.ordre_sous_traitance
    montant_facon = (
        ost.montant_realise if ost.montant_realise is not None
        else ost.montant) or Decimal('0')
    return cout_prevu_assemblage(ordre) + Decimal(str(montant_facon))


def rapport_composants_chez_soustraitants(company):
    """XMFG16 — reliquat des composants restant CHEZ CHAQUE sous-traitant
    (emplacements « Chez {nom} » avec du stock ventilé non encore consommé —
    un ordre déjà backflushé, ``stock_mouvemente=True``, n'a plus de reliquat).
    Renvoie une liste [{sous_traitant_id, sous_traitant_nom, emplacement_id,
    lignes: [{produit_id, produit_nom, quantite}]}]. Lecture seule."""
    from .models import OrdreAssemblage

    # ACHT24 — calculé sur le SOLDE RÉEL des emplacements sous-traitants :
    # tant qu'un emplacement n'est pas soldé, il figure au rapport quel que
    # soit le statut de l'ordre qui l'a alimenté (annulé compris).
    ordres = (OrdreAssemblage.objects
              .filter(company=company, sous_traitant__isnull=False,
                      emplacement_source__isnull=False,
                      emplacement_source__is_principal=False)
              .select_related('sous_traitant', 'emplacement_source')
              .order_by('pk'))
    par_emplacement = {}
    for ordre in ordres:
        emp = ordre.emplacement_source
        if emp.id in par_emplacement:
            continue
        lignes = [
            {'produit_id': se.produit_id, 'produit_nom': se.produit.nom,
             'quantite': se.quantite}
            for se in emp.stocks.select_related('produit').all()
            if (se.quantite or 0) > 0]
        par_emplacement[emp.id] = {
            'sous_traitant_id': ordre.sous_traitant_id,
            'sous_traitant_nom': ordre.sous_traitant.nom,
            'emplacement_id': emp.id,
            'lignes': lignes,
        }
    return [e for e in par_emplacement.values() if e['lignes']]


def marquer_serie_entrepot_sortie(*, company, produit_id, numero_serie):
    """XPOS9 — si `numero_serie` est déjà enregistré au registre entrepôt
    (`SerieEntrepot`, FG323) pour ce produit/société, le marque SORTI (vente
    comptoir). No-op silencieux si la série n'y est pas enregistrée — un
    produit sérialisé peut très bien être vendu sans être jamais passé par
    l'entrepôt tracé. Renvoie l'objet mis à jour, ou None si non trouvé."""
    from .models_serie_entrepot import SerieEntrepot

    entry = SerieEntrepot.objects.filter(
        company=company, produit_id=produit_id,
        numero_serie=numero_serie).first()
    if entry is None:
        return None
    if entry.statut != SerieEntrepot.Statut.SORTI:
        entry.statut = SerieEntrepot.Statut.SORTI
        entry.save(update_fields=['statut', 'date_modification'])
    return entry


class TicketSansInstallationError(Exception):
    """YSERV2 — levée quand un ticket SAV sans chantier lié demande la
    création d'une intervention (rien à planifier sans Installation)."""


class ChantierAnnuleError(TicketSansInstallationError):
    """ACSV69 — chantier du ticket annulé (traduit en 409 par l'appelant)."""


def creer_intervention_depuis_ticket(*, ticket, user, company,
                                     type_intervention=None):
    """YSERV2 — Point d'entrée cross-app (services.py cible) pour créer une
    ``Intervention`` pré-remplie depuis un ticket SAV, appelé EXCLUSIVEMENT
    par ``apps.sav.views`` (jamais un import du modèle ``Intervention``
    depuis ``sav`` — frontière cross-app, CLAUDE.md).

    Le chantier (``installation``), le technicien (``technicien_responsable``
    du ticket) sont repris tels quels ; le type par défaut est DEPANNAGE
    (correctif) sauf ``type_intervention`` explicite. Refuse proprement
    (``TicketSansInstallationError``) si le ticket n'a pas d'installation
    liée — rien à planifier sans chantier. ``ticket`` est passé en instance
    déjà résolue/scopée société par l'appelant ; ``company`` est TOUJOURS
    posée côté serveur (jamais lue du corps de requête).

    Renvoie l'``Intervention`` créée.
    """
    from .models_intervention import Intervention

    if not ticket.installation_id:
        raise TicketSansInstallationError(
            "Ce ticket n'a pas de chantier lié — impossible de planifier "
            'une intervention.')
    if Installation.objects.filter(pk=ticket.installation_id, annule=True).exists():
        raise ChantierAnnuleError(
            'Ce chantier est annulé — impossible de créer une nouvelle intervention.')

    interv = Intervention.objects.create(
        company=company,
        installation_id=ticket.installation_id,
        ticket=ticket,
        type_intervention=type_intervention or Intervention.Type.DEPANNAGE,
        technicien=ticket.technicien_responsable,
        date_prevue=ticket.date_tournee,
        created_by=user,
    )
    _notifier_intervention_assignee(interv, user)  # ACSV69 — effet de la porte principale (CHT9)
    return interv


# ── YPROC3 — GR/IR automatique (provision à réception, lettrage à facture) ──
# Consommateurs des événements ``core.events.reception_fournisseur_confirmee``
# et ``core.events.facture_fournisseur_creee`` (abonnés dans receivers.py).
# Montants INTERNES (jamais client-facing).

def provisionner_gr_ir_reception(*, reception, company, user):
    """YPROC3 — crée la provision GR/IR (`ReceptionNonFacturee`) pour une
    réception fournisseur venant d'être CONFIRMÉE.

    Montant = Σ (quantité RÉELLEMENT entrée de la ligne de réception —
    `quantite_appliquee`, ASTK60 — × `prix_achat_unitaire` de sa ligne de
    BCF ; aucune provision si rien n'est entré). IDEMPOTENTE : une réception déjà provisionnée (à la main
    ou automatiquement) n'est jamais doublée — renvoie la provision existante.
    Sans BCF lié (réception hors flux normal), no-op (rien à provisionner).
    """
    from decimal import Decimal
    from .models_gr_ir import ReceptionNonFacturee

    if company is None or reception is None:
        return None
    bc = reception.bon_commande
    if bc is None:
        return None

    existante = ReceptionNonFacturee.objects.filter(
        company=company, reception=reception).first()
    if existante is not None:
        return existante

    # ASTK60 — la provision porte sur la quantité RÉELLEMENT entrée
    # (`quantite_appliquee`, persistée à la confirmation après plafonnement
    # au reste dû — ASTK59), jamais sur la saisie : une sur-réception ne
    # gonfle plus la dette latente et une ligne entrée à 0 (déjà soldée)
    # n'est pas provisionnée.
    from apps.stock.services import quantite_entree_ligne_reception
    montant = Decimal('0')
    lignes_entrees = 0
    for ligne in reception.lignes.select_related('ligne_commande').all():
        qte = quantite_entree_ligne_reception(ligne)
        if qte <= 0:
            continue
        lignes_entrees += 1
        pu = (ligne.ligne_commande.prix_achat_unitaire
              if ligne.ligne_commande else Decimal('0')) or Decimal('0')
        montant += Decimal(qte) * pu
    if not lignes_entrees:
        return None

    date_reception = reception.date_reception
    if date_reception is None and reception.date_creation:
        date_reception = reception.date_creation.date()

    provision = ReceptionNonFacturee.objects.create(
        company=company, reception=reception, bon_commande=bc,
        libelle=f'Réception {reception.reference}',
        montant_provision=montant,
        date_reception=date_reception,
        created_by=user,
    )
    # AAPV7 — provision née APRÈS la facture du BCF (« sur commande ») :
    # lettrée à sa création par cette facture si le cumul facturé la couvre.
    from apps.stock.selectors import derniere_facture_bcf
    facture = derniere_facture_bcf(bc)
    if facture is not None:
        lettrer_gr_ir_facture(facture=facture, company=company, user=user)
        provision.refresh_from_db()
    return provision


def lettrer_gr_ir_facture(*, facture, company, user):
    """YPROC3 — lettre AUTOMATIQUEMENT les provisions GR/IR ouvertes du bon de
    commande d'une facture fournisseur venant d'être CRÉÉE.

    Solde (`lettre=True`, `facture` posée, `date_lettrage`) les provisions non
    encore lettrées de ce BCF ENTIÈREMENT couvertes par le cumul facturé (HT)
    du BCF non encore lettré (ASTK125 — jamais une provision partiellement
    facturée) — ne touche
    jamais une provision d'un autre bon de commande. IDEMPOTENTE : une
    provision déjà lettrée est ignorée (jamais re-lettrée / re-décrémentée).
    Sans bon de commande sur la facture, no-op.
    """
    from django.utils import timezone
    from .models_gr_ir import ReceptionNonFacturee

    if company is None or facture is None:
        return []
    bc = getattr(facture, 'bon_commande', None)
    if bc is None:
        return []

    # ASTK125 (C-ASTK-032) — lettrage au CUMUL facturé du BCF : une
    # provision n'est lettrée que si le facturé non encore lettré la COUVRE
    # entièrement (une facture partielle de 100 sur une provision de 1 000
    # la laisse OUVERTE ; la facture suivante de 900 la lettre). Ordre FIFO
    # (date de création) : on s'arrête à la première provision non couverte.
    from decimal import Decimal
    from django.db.models import Sum
    from apps.stock.selectors import montant_facture_bcf
    deja_lettre = (ReceptionNonFacturee.objects
                   .filter(company=company, bon_commande=bc, lettre=True)
                   .aggregate(t=Sum('montant_provision'))['t']
                   or Decimal('0'))
    montant_restant = (Decimal(str(montant_facture_bcf(bc) or 0))
                       - Decimal(str(deja_lettre)))
    lettres = []
    # AAPV7 — la facture d'une réception lettre d'abord SA provision, puis FIFO.
    reception_id = getattr(facture, 'reception_id', None)
    provisions = sorted(
        ReceptionNonFacturee.objects.filter(
            company=company, bon_commande=bc, lettre=False),
        key=lambda p: (not (reception_id and p.reception_id == reception_id),
                       p.date_creation, p.pk))
    for prov in provisions:
        montant_prov = prov.montant_provision or Decimal('0')
        if montant_restant < montant_prov or montant_restant <= 0:
            break
        prov.facture = facture
        prov.lettre = True
        prov.date_lettrage = timezone.now().date()
        prov.save(update_fields=['facture', 'lettre', 'date_lettrage',
                                 'date_modification'])
        lettres.append(prov)
        montant_restant -= montant_prov
    return lettres


def delettrer_gr_ir_facture(facture):
    """ASTK126 (C-ASTK-018) — inverse UNIQUE de `lettrer_gr_ir_facture` :
    rouvre (``lettre=False``, ``date_lettrage=None``, ``facture=None``) les
    provisions GR/IR lettrées par CETTE facture, dans SA société seulement.
    Appelant prévu : la suppression autorisée d'une facture fournisseur
    (``stock`` perform_destroy, ASTK86), via ce service. No-op pour une
    facture sans provision. Renvoie le nombre de provisions rouvertes."""
    from .models_gr_ir import ReceptionNonFacturee

    if facture is None or getattr(facture, 'pk', None) is None:
        return 0
    company_id = getattr(facture, 'company_id', None)
    if company_id is None:
        return 0
    qs = ReceptionNonFacturee.objects.filter(
        company_id=company_id, facture_id=facture.pk, lettre=True)
    rouvertes = list(qs.select_related('bon_commande'))
    n = qs.update(lettre=False, date_lettrage=None, facture=None)
    # AAPV76 — provision de réception rouverte au reçu NET de son BCF (retours déduits).
    for bc in {p.bon_commande for p in rouvertes if p.bon_commande_id and p.reception_id}:
        _baisser_provisions_ouvertes(ReceptionNonFacturee.objects.filter(
            pk__in=[p.pk for p in rouvertes], bon_commande=bc, reception__isnull=False),
            _excedent_gr_ir_bcf(bc)[0])
    return n


# ── YSTCK7 — peuplement auto du registre entrepôt (SerieEntrepot) à la
# réception BCF. Consommateur du même événement `reception_fournisseur_
# confirmee` (abonné dans receivers.py) : DC37/FG61 capturent
# `LigneReceptionFournisseur.numeros_serie` mais rien ne créait de
# `SerieEntrepot` (FG323) — le registre devait être peuplé à la main.

def peupler_series_entrepot_reception(*, reception, company, user):
    """YSTCK7 — pour chaque série présente sur une ligne de la réception,
    upsert IDEMPOTENT d'un `SerieEntrepot` (produit, numéro, emplacement
    principal, statut « en stock »). Une série déjà enregistrée pour ce
    produit+société n'est jamais dupliquée (contrainte unique_together —
    `get_or_create`). Sans BCF ni séries, no-op. Renvoie le nombre de séries
    créées.

    ACHT14 (C-ACHT-013) — le registre « en stock » d'une ligne est PLAFONNÉ à
    la quantité RÉELLEMENT entrée (`stock.services.
    quantite_entree_ligne_reception`, survivant unique : les premières
    séries saisies, dans l'ordre) ; une série « retournée » (réception
    annulée, ASTK57) qui revient par une nouvelle réception repasse « en
    stock » avec la référence de CETTE réception. Une série sortie ou
    réservée n'est jamais remise en stock en silence."""
    from .models_serie_entrepot import SerieEntrepot
    from apps.stock.services import (
        ensure_emplacements, quantite_entree_ligne_reception,
    )

    if company is None or reception is None:
        return 0
    depot_principal = ensure_emplacements(company)
    # AAPV66 — livraison directe au chantier : séries « sorti » sur CH.
    chantier_id = getattr(reception.bon_commande, 'chantier_livraison_id', None)
    defaut = ({'statut': SerieEntrepot.Statut.SORTI, 'installation_id': chantier_id}
              if chantier_id else {'statut': SerieEntrepot.Statut.EN_STOCK,
                                   'emplacement': depot_principal})
    created = 0
    for ligne in reception.lignes.select_related('produit').all():
        if ligne.produit_id is None:
            continue
        series = getattr(ligne, 'numeros_serie', None) or []
        numeros = []
        for numero in series:
            numero = (numero or '').strip() if isinstance(numero, str) \
                else numero
            if numero and numero not in numeros:
                numeros.append(numero)
        plafond = max(0, quantite_entree_ligne_reception(ligne))
        for numero in numeros[:plafond]:
            serie, was_created = SerieEntrepot.objects.get_or_create(
                company=company, produit_id=ligne.produit_id,
                numero_serie=numero,
                defaults={
                    **defaut,
                    'reference_reception': reception.reference,
                    'created_by': user,
                })
            if was_created:
                created += 1
            elif serie.statut == SerieEntrepot.Statut.RETOURNE:
                serie.statut = SerieEntrepot.Statut.EN_STOCK
                serie.reference_reception = reception.reference
                serie.save(update_fields=['statut', 'reference_reception'])
    return created


# ── ASTK57 — abonnés de `reception_fournisseur_annulee` (C-ASTK-011) ──────
# Jumeaux SYMÉTRIQUES des trois abonnés de `reception_fournisseur_confirmee`
# (provision GR/IR, registre des séries, réservation YPROC10). Chacun relit
# l'état PERSISTÉ (jamais le payload seul) et est IDEMPOTENT : un second
# envoi du signal ne change rien.

def extourner_gr_ir_reception(*, reception, company):
    """ASTK57 — extourne la provision GR/IR OUVERTE d'une réception annulée :
    la marchandise est repartie, la dette latente n'existe plus. Une
    provision déjà lettrée (facture arrivée) n'est jamais touchée. Renvoie le
    nombre de provisions extournées (0 au rejeu)."""
    from .models_gr_ir import ReceptionNonFacturee

    if company is None or reception is None:
        return 0
    deleted, _ = ReceptionNonFacturee.objects.filter(
        company=company, reception=reception, lettre=False).delete()
    # AAPV7/AAPV77 — provision lettrée par la facture d'une AUTRE réception ou
    # SANS réception (OCR, UBL, PATCH) : supprimée, puis cette facture re-lettre
    # la provision sœur. Un lettrage manuel (facture nulle) ou par sa propre
    # facture n'est jamais touché.
    for prov in list(ReceptionNonFacturee.objects.filter(
            company=company, reception=reception, lettre=True,
            facture__isnull=False).exclude(
            facture__reception_id=reception.pk).select_related('facture')):
        facture = prov.facture
        prov.delete()
        deleted += 1
        lettrer_gr_ir_facture(facture=facture, company=company, user=None)
    return deleted


def retourner_series_entrepot_reception(*, reception, company):
    """ASTK57 — repasse en « retourné » les `SerieEntrepot` encore « en
    stock » créées par cette réception (séries capturées sur ses lignes). Une
    série déjà sortie/réservée n'est pas touchée. Renvoie le nombre de séries
    modifiées (0 au rejeu)."""
    from .models_serie_entrepot import SerieEntrepot

    if company is None or reception is None:
        return 0
    count = 0
    for ligne in reception.lignes.all():
        if ligne.produit_id is None:
            continue
        numeros = [
            n.strip() if isinstance(n, str) else n
            for n in (getattr(ligne, 'numeros_serie', None) or [])]
        numeros = [n for n in numeros if n]
        if not numeros:
            continue
        count += SerieEntrepot.objects.filter(
            company=company, produit_id=ligne.produit_id,
            numero_serie__in=numeros,
            # AAPV22 — seules les séries que CETTE réception a mises en stock.
            reference_reception=reception.reference,
            statut=SerieEntrepot.Statut.EN_STOCK,
        ).update(statut=SerieEntrepot.Statut.RETOURNE)
    return count


def retourner_series_retour(*, retour, company):
    """AAPV65 — sœur de ``retourner_series_entrepot_reception`` pour un
    RETOUR fournisseur validé : les séries citées sur ses lignes encore « en
    stock » passent « retourné » (sortie/réservée : intactes). Idempotent.
    Renvoie le nombre de séries modifiées."""
    from .models_serie_entrepot import SerieEntrepot
    if company is None or retour is None:
        return 0
    count = 0
    for ligne in retour.lignes.all():
        numeros = [n.strip() for n in (getattr(ligne, 'numeros_serie', None) or [])
                   if isinstance(n, str) and n.strip()]
        if not numeros or ligne.produit_id is None:
            continue
        count += SerieEntrepot.objects.filter(
            company=company, produit_id=ligne.produit_id, numero_serie__in=numeros,
            statut=SerieEntrepot.Statut.EN_STOCK,
        ).update(statut=SerieEntrepot.Statut.RETOURNE)
    return count


def replafonner_reservation_recue_pour_chantier(*, reception, company=None):
    """ASTK57 — après l'annulation d'une réception d'un BCF « besoin
    chantier » (YPROC10), re-plafonne la réservation du chantier : elle ne
    dépasse plus le reçu NET de la ligne de BCF (`quantite_recue`, déjà
    décrémentée par la contre-passation), sauf le besoin propre de la
    nomenclature gelée (réservation N14, jamais réduite ici). Ne fait que
    BAISSER une réservation active non consommée ; à 0, elle est désactivée.
    Fonction pure de l'état persisté → idempotente. Renvoie le nombre de
    réservations modifiées."""
    bc = reception.bon_commande
    if bc is None:
        return 0
    produit_ids = {lg.produit_id for lg in reception.lignes.all()
                   if lg.produit_id is not None and lg.ligne_commande_id is not None}
    return _replafonner_reservation_bcf(bc, produit_ids, company)


def _replafonner_reservation_bcf(bc, produit_ids, company):
    """ASTK57/AAPV9 — cœur PAR BCF : la réservation du chantier d'origine
    (YPROC10) ne dépasse plus le reçu NET des lignes du BCF pour
    ``produit_ids`` (`quantite_recue`), sauf le besoin propre de la
    nomenclature (N14, jamais réduit). Ne fait que BAISSER ; à 0, désactivée.
    Idempotent (état persisté)."""
    if bc is None or not getattr(bc, 'chantier_origine_id', None) or not produit_ids:
        return 0
    installation = bc.chantier_origine
    if installation is None:
        return 0
    if company is not None and installation.company_id != company.id:
        return 0

    recu_net = {}
    for ligne_cmd in bc.lignes.filter(produit_id__in=list(produit_ids)):
        cap = min(int(ligne_cmd.quantite_recue or 0),
                  int(ligne_cmd.quantite or 0))
        recu_net[ligne_cmd.produit_id] = max(
            recu_net.get(ligne_cmd.produit_id, 0), max(cap, 0))
    if not recu_net:
        return 0

    besoins_bom = _bom_quantities(installation)
    count = 0
    for produit_id, cap_recu in recu_net.items():
        plafond = max(cap_recu, besoins_bom.get(produit_id, 0))
        resa = StockReservation.objects.filter(
            installation=installation, produit_id=produit_id,
            active=True, consomme=False).first()
        if resa is None or resa.quantite <= plafond:
            continue
        resa.quantite = plafond
        changed = ['quantite']
        if plafond <= 0:
            resa.active = False
            changed.append('active')
        resa.save(update_fields=changed)
        count += 1
    return count


def replafonner_reservation_retour(*, retour, company=None):
    """AAPV9 — après un retour fournisseur validé : même re-plafonnement que
    l'annulation de réception, sur les produits retournés du BCF."""
    produit_ids = {lg.produit_id for lg in retour.lignes.all() if lg.produit_id}
    return _replafonner_reservation_bcf(retour.bon_commande, produit_ids, company)


def _excedent_gr_ir_bcf(bc):
    """AAPV9/AAPV76 — (Σ provisions − reçu NET `quantite_recue` × PU, PU par produit) du BCF."""
    from .models_gr_ir import ReceptionNonFacturee
    pu = {}
    attendu = Decimal('0')
    for lc in bc.lignes.all():
        prix = lc.prix_achat_unitaire or Decimal('0')
        pu.setdefault(lc.produit_id, prix)
        attendu += Decimal(int(lc.quantite_recue or 0)) * prix
    provisions = ReceptionNonFacturee.objects.filter(company_id=bc.company_id, bon_commande=bc)
    total = sum((p.montant_provision or Decimal('0') for p in provisions), Decimal('0'))
    return total - attendu, pu


def _baisser_provisions_ouvertes(cibles, reste):
    """AAPV9/AAPV76 — baisse de ``reste`` les ``cibles`` ouvertes, la plus récente d'abord (0 ⇒ supprimée)."""
    reduit = Decimal('0')
    for prov in cibles.select_for_update().filter(lettre=False).order_by('-date_creation', '-pk'):
        if reste <= 0:
            break
        part = min(reste, prov.montant_provision or Decimal('0'))
        prov.montant_provision = (prov.montant_provision or Decimal('0')) - part
        if prov.montant_provision <= 0:
            prov.delete()
        else:
            prov.save(update_fields=['montant_provision', 'date_modification'])
        reste -= part
        reduit += part
    return reduit


def reduire_gr_ir_retour(*, retour, company):
    """AAPV9 — un retour fournisseur validé baisse la provision GR/IR
    OUVERTE de son BCF de la valeur retournée (qté × PU de la ligne BCF), de
    la plus récente à la plus ancienne (supprimée à 0). Lu sur l'état
    persisté : la baisse est plafonnée à l'excédent Σ provisions − reçu NET
    valorisé du BCF, donc un second envoi ne change rien. Une provision
    lettrée n'est jamais touchée. Renvoie le montant réduit."""
    from .models_gr_ir import ReceptionNonFacturee
    bc = getattr(retour, 'bon_commande', None)
    if bc is None or company is None:
        return Decimal('0')
    excedent, pu = _excedent_gr_ir_bcf(bc)
    valeur = sum((Decimal(int(lg.quantite or 0)) * pu.get(lg.produit_id, Decimal('0'))
                  for lg in retour.lignes.all()), Decimal('0'))
    reduit = _baisser_provisions_ouvertes(
        ReceptionNonFacturee.objects.filter(company=company, bon_commande=bc), min(valeur, excedent))
    # AAPV75 — facture liée AVANT le retour : relance le lettrage de la provision réduite.
    from apps.stock.selectors import derniere_facture_bcf
    facture = derniere_facture_bcf(bc) if reduit else None
    if facture is not None:
        lettrer_gr_ir_facture(facture=facture, company=company, user=None)
    return reduit


# ── YSERV1 — Gate « acompte encaissé » avant planification (opt-in) ────────

def verifier_gate_acompte_planification(installation):
    """YSERV1 — renvoie une raison FRANÇAISE qui bloque le passage du
    chantier à PLANIFIE, ou ``None`` si la transition est autorisée.

    Toggle société `exiger_acompte_avant_planification` (défaut OFF = jamais
    de blocage, comportement historique byte-identique). ON : bloque tant
    qu'aucune Facture de type 'acompte' du devis lié n'est 'payee' — lue via
    `apps.ventes.selectors.acompte_paye_pour_devis` (jamais un import du
    modèle ventes). Un chantier sans devis lié n'est jamais bloqué (rien à
    vérifier)."""
    company = installation.company
    if company is None:
        return None
    try:
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations.verifier_gate_acompte_planification : exception ignorée", exc_info=True)
        return None
    if not getattr(profil, 'exiger_acompte_avant_planification', False):
        return None
    if not installation.devis_id:
        return None
    from apps.ventes.selectors import acompte_paye_pour_devis
    if acompte_paye_pour_devis(installation.devis_id, company):
        return None
    return ("Planification refusée : l'acompte de ce devis n'est pas "
            'encore encaissé (réglage société « acompte avant '
            'planification »).')


# ═════════════════════════════════════════════════════════════════════════════
# AUD316 — SERVICE UNIQUE de changement de statut d'un chantier
# ═════════════════════════════════════════════════════════════════════════════
# Trois chemins d'écriture réels posaient `Installation.statut` avec des
# chaînes d'effets DIVERGENTES malgré une arrivée commune à RECEPTIONNE :
# le PATCH générique (`perform_update`), POST `mise-en-service` et POST
# `avancer-etape`. `avancer-etape` — l'écran de timeline poussé par le produit
# — n'appelait JAMAIS `verifier_gate_acompte_planification`,
# `chantier_receptionne.send`, `notifier_reception_solde_a_facturer`, ni la note
# de chatter « Chantier réceptionné… » (absente aussi de `mise-en-service`).
# Conséquence mesurée : une société pilotant ses chantiers par la timeline
# n'obtenait jamais l'enquête NPS (compta), jamais la proposition de contrat
# d'entretien (sav — du revenu O&M perdu en silence), jamais la baseline de
# monitoring, jamais le rappel de facturation du solde ; et l'acompte-avant-
# planification était totalement contourné.
#
# Ce service est désormais LE SEUL endroit qui écrit `Installation.statut` : les
# trois vues sont des adaptateurs sans logique métier, et les aides d'effets
# (`_stamp_statut_dates`, `_apply_reception_handover`,
# `_apply_stock_statut_effects`) vivent ICI pour qu'une vue ne puisse plus les
# appeler à la carte. Une garde sémantique (`tests_parite_cascade.py`) échoue si
# un quatrième chemin réapparaît.

class TransitionRefusee(Exception):
    """AUD316 — refus de transition, porteur de TOUTES ses raisons (FR).

    Exception UNIQUE de la chaîne de gardes : les vues la traduisent en 400.
    `raisons` est toujours une liste, jamais une chaîne."""

    def __init__(self, raisons):
        self.raisons = list(raisons or [])
        super().__init__(' ; '.join(self.raisons))


# Jalon de statut canonique → champ date à horodater (N6/N7) si vide.
_STATUT_DATE_FIELD = {
    Installation.Statut.SIGNE: 'date_signature',
    Installation.Statut.MATERIEL_COMMANDE: 'date_materiel_commande',
    Installation.Statut.PLANIFIE: 'date_pose_prevue',
    Installation.Statut.INSTALLE: 'date_pose_reelle',
    Installation.Statut.RECEPTIONNE: 'date_reception',
    Installation.Statut.CLOTURE: 'date_cloture',
}


def _stamp_statut_dates(inst, old_statut, date_saisie=None):
    """Pose la date du jalon atteint si elle est vide (jamais d'écrasement).
    Travaille sur le statut CANONIQUE pour couvrir aussi les statuts hérités.
    AUD316 — migré de `views/installation.py` : un effet de bord de statut ne
    s'appelle plus « à la carte » depuis une vue."""
    from django.utils import timezone
    from django.utils.dateparse import parse_date
    canon = Installation.canonical_statut(inst.statut)
    if Installation.canonical_statut(old_statut) == canon:
        return None
    field = _STATUT_DATE_FIELD.get(canon)
    if field and getattr(inst, field, None) is None:
        # ACSV21 — réception prononcée par la mise en service : sa date saisie.
        saisie = parse_date(str(date_saisie)) if date_saisie and field == 'date_reception' else None
        setattr(inst, field, saisie or timezone.localdate())
        inst.save(update_fields=[field])
        return field
    return None


# ADOC172 — statut canonique atteint → (phase du jalon, libellé, champ date).
_STATUT_JALON_SUIVI = {
    Installation.Statut.MATERIEL_COMMANDE: (
        'appro', 'Matériel commandé', 'date_materiel_commande'),
    Installation.Statut.INSTALLE: (
        'pose', 'Installation', 'date_pose_reelle'),
}


def _publier_jalon_statut(inst, canon_old, canon_new, user):
    """ADOC172 — à l'ARRIVÉE à ``materiel_commande`` / ``installe``, atteint le
    jalon de phase correspondant (``appro`` / ``pose``) puis le publie au suivi
    client par ``synchroniser_jalon_portail`` (même primitive que la réception).
    Idempotent (contrainte unique installation+phase) ; un retour en arrière
    n'atteint rien de nouveau ; best-effort, ne bloque jamais la transition.
    AARG46 — le retour avant RÉCEPTIONNÉ défait le jalon RÉCEPTION."""
    defaire_jalons_quittes(inst, canon_old, canon_new)  # AARG46, ACSV3
    if canon_new == canon_old or canon_new not in _STATUT_JALON_SUIVI:
        return None
    phase, libelle, champ_date = _STATUT_JALON_SUIVI[canon_new]
    try:
        from django.db import transaction
        from django.utils import timezone
        with transaction.atomic():
            jalon, _ = JalonProjet.obtenir_ou_creer_phase(
                inst, phase,
                defaults={'company': inst.company, 'libelle': libelle})
            champs = []
            if not jalon.atteint:
                jalon.atteint = True
                champs.append('atteint')
            if jalon.date_reelle is None:
                jalon.date_reelle = (getattr(inst, champ_date, None)
                                     or timezone.localdate())
                champs.append('date_reelle')
            if champs:
                jalon.save(update_fields=champs)
        synchroniser_jalon_portail(jalon, user)
        return phase
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning('ADOC172 — jalon %s du chantier %s non publié',
                       phase, inst.pk, exc_info=True)
        return None


def _apply_stock_statut_effects(inst, canon_old, canon_new, user):
    """N14 — effets STOCK d'un changement de statut canonique du chantier.

    À l'arrivée à « Installé », consomme les réservations (une SORTIE par SKU,
    idempotente côté service). À l'arrivée à « Clôturé », libère les
    réservations restantes non consommées. Le service est idempotent : il ne
    rejoue jamais une réservation déjà consommée.
    AUD316 — migré de `views/installation.py`."""
    from . import activity
    if canon_new == canon_old:
        return {}
    if canon_new == Installation.Statut.INSTALLE:
        nb = consume_reservations(inst, user)
        if nb:
            activity.log_note(
                inst, user,
                f"Stock consommé — {nb} référence(s) sortie(s) du stock "
                f"(chantier « Installé »).")
        return {'consommees': nb}
    if canon_new == Installation.Statut.CLOTURE:
        nb = release_reservations(inst)
        if nb:
            activity.log_note(
                inst, user,
                f"Réservation de stock libérée — {nb} référence(s) "
                f"(chantier clôturé).")
        return {'liberees': nb}
    return {}


def _apply_reception_handover(inst, canon_old, canon_new, user):
    """FG70 — remise de garantie automatique au passage à « Réceptionné ».

    Balaye la nomenclature gelée du chantier (`inst.bom`) et garantit un
    équipement de parc (sans n° de série) par ligne de BoM ayant un produit
    catalogue. CROSS-APP : l'écriture passe par `apps.sav.services` (jamais
    d'import direct des modèles SAV). Idempotent. Assemble ensuite le pack de
    remise CH4. AUD316 — migré de `views/installation.py`."""
    from django.utils import timezone
    from . import activity
    if canon_new == canon_old or canon_new != Installation.Statut.RECEPTIONNE:
        return None
    from apps.sav.services import sweep_bom_to_parc
    from apps.stock.selectors import get_produit_scoped
    defaite = (inst.custom_data or {}).pop(CLE_RECEPTION_DEFAITE, None)  # ACSV31
    if defaite:
        inst.save(update_fields=['custom_data'])
        recaler_parc_apres_correction_reception(inst, _dt.date.fromisoformat(defaite), user)

    def _resolve(produit_id):
        return get_produit_scoped(inst.company, produit_id)

    date_pose = (inst.date_reception or inst.date_pose_reelle
                 or timezone.localdate())
    resume = sweep_bom_to_parc(
        installation=inst, company=inst.company, date_pose=date_pose,
        created_by=user, resolve_produit=_resolve)
    crees = resume['crees']
    existants = resume['existants']
    if crees or existants:
        couverts = ', '.join(
            ligne['designation'] for ligne in resume['lignes']
            if ligne['designation'])
        detail = f" — {couverts}" if couverts else ''
        activity.log_note(
            inst, user,
            "Remise de garantie : "
            f"{crees} équipement(s) ajouté(s) au parc"
            + (f", {existants} déjà couvert(s)" if existants else "")
            + detail + ".")
    # CH4 — au passage à « Réceptionné » (gate de remise), assemble le pack de
    # remise client (idempotent, dégrade proprement). Le pack RÉFÉRENCE l'état
    # réel du chantier ; sa génération n'échoue jamais.
    pack = generer_handover_pack(inst, user)
    activity.log_note(
        inst, user,
        "Pack de remise "
        + ("assemblé (complet)." if pack.complet
           else "assemblé (pièces manquantes — voir le détail)."))
    return resume


# ── CIQ621 — site pro : pas de pose avant l'accord et la convention ────────
# Loi 82-21 art. 4-6 : l'accord ou la déclaration AVANT d'entamer la
# réalisation (amendes art. 28-29) ; décret 2.25.100 art. 8, 13-14 : les
# travaux démarrent après la convention. Garde TOUJOURS armée pour un chantier
# C&I raccordé, même sans étapes configurées (AUD313 : rien n'est amorcé).
RAISON_CI_SANS_CONVENTION = (
    "Travaux refusés : convention de raccordement non signée ou décision "
    "d'autorisation non reçue (loi 82-21 art. 4-6 ; décret 2.25.100 art. 8, "
    "13-14). Dérogation possible par un Directeur, avec motif.")
AVERTISSEMENT_COMPTEUR_DISTRIBUTEUR = (
    "Compteur intelligent posé par le distributeur (loi 82-21 art. 18-19) : "
    "comptage pas encore posé.")
_STATUTS_TRAVAUX = (
    Installation.Statut.EN_COURS, Installation.Statut.INSTALLE,
    Installation.Statut.RECEPTIONNE, Installation.Statut.CLOTURE)


def est_chantier_ci_raccorde(installation):
    """CIQ621 — chantier C&I raccordé au réseau, sous un régime qualifié
    autre que « non concerné » (les gardes C&I s'y appliquent)."""
    return (installation.type_installation
            == Installation.TypeInstallation.INDUSTRIEL
            and installation.regime_8221
            != Installation.Regime8221.NON_CONCERNE
            and not est_hors_reseau(installation))


def autorisation_travaux_8221(installation):
    """CIQ621 — la convention est-elle signée (accord ou déclaration), ou la
    décision d'autorisation reçue ? Lu dans le ``resume`` unique (CIQ617)."""
    _statut, refuse, resume = etat_dossier_8221(installation)
    if refuse or resume.get('source') != 'dossier':
        return False
    if resume.get('convention_signee_le'):
        return True
    return (installation.regime_8221
            == Installation.Regime8221.AUTORISATION_ANRE
            and resume.get('statut') in _STATUTS_DOSSIER_APPROUVES
            and bool(resume.get('date_decision')))


#: CIQ630 — « Réceptionné » d'un site pro sans fiche de recette passée
#: (contrôle qualité interne, sans prémisse juridique).
RAISON_CI_SANS_RECETTE = (
    "Réception refusée : la fiche de recette du site professionnel n'est pas "
    "passée (conforme ou conforme avec réserves). Dérogation possible par un "
    "Directeur, avec motif.")
#: CIQ630 — « En cours » d'un chantier MT sans visite technique C&I validée
#: (D-CIQ-5).
RAISON_MT_SANS_VISITE = (
    "Montage refusé : aucune visite technique C&I validée pour ce site "
    "moyenne tension (poste, TGBT, toiture et niveau non vérifiés). "
    "Dérogation possible par un Directeur, avec motif.")
AVERTISSEMENT_SANS_VISITE_CI = (
    "Montage sans visite technique C&I validée : TGBT, toiture et niveau "
    "non vérifiés sur place.")


def est_chantier_industriel(installation):
    """CIQ630 — chantier de site professionnel (C&I)."""
    return (installation.type_installation
            == Installation.TypeInstallation.INDUSTRIEL)


def recette_ci_passee(installation):
    """CIQ630 — la fiche de recette du chantier est-elle PASSÉE ?"""
    from .models import CommissioningRecord
    record = CommissioningRecord.objects.filter(
        installation=installation).first()
    return bool(record and record.passe)


def visite_ci_validee(installation):
    """CIQ630 — relevé de la dernière visite ``ci`` VALIDÉE du lead du
    chantier (``visites.selectors.releve_ci_pour_lead``, CIQ606), ou
    ``None``."""
    lead = getattr(installation, 'lead', None)
    if lead is None:
        return None
    from apps.visites.selectors import releve_ci_pour_lead
    return releve_ci_pour_lead(lead)


def _entree(installation, nouveau_statut, statuts):
    canon_old = Installation.canonical_statut(installation.statut)
    canon_new = Installation.canonical_statut(nouveau_statut)
    return canon_new in statuts and canon_old not in statuts


def avertissements_ci(installation, nouveau_statut):
    """CIQ630 — avertissements CONSULTATIFS d'un passage de site pro : un
    chantier BT ou de tension inconnue entre en travaux sans visite C&I
    validée (jamais un blocage)."""
    if not est_chantier_industriel(installation):
        return []
    if (_entree(installation, nouveau_statut, _STATUTS_TRAVAUX)
            and installation.niveau_tension != 'mt'
            and visite_ci_validee(installation) is None):
        return [AVERTISSEMENT_SANS_VISITE_CI]
    return []


def _gardes_ci(installation, nouveau_statut, user=None,
               motif_derogation=None):
    """CIQ621 — raisons FR qui refusent l'entrée en travaux (« En cours » ou
    au-delà) d'un chantier C&I raccordé sans convention ni autorisation.
    CIQ628 — remise refusée tant qu'une réserve BLOQUANTE est ouverte.
    CIQ630 — pour TOUT chantier industriel, même sans étapes amorcées :
    « Réceptionné » exige une fiche de recette PASSÉE ; « En cours » exige
    une visite C&I validée pour un chantier MT (BT/inconnu : avertissement,
    voir :func:`avertissements_ci`). Résidentiel et agricole : jamais
    concernés. Dérogation Directeur avec motif (même patron que la
    dérogation d'acompte YSERV1)."""
    if not est_chantier_industriel(installation):
        return []
    raccorde = est_chantier_ci_raccorde(installation)
    raisons = []
    if _entree(installation, nouveau_statut,
               (Installation.Statut.RECEPTIONNE,)):
        raison_reserves = raison_reserves_bloquantes(installation)
        if raison_reserves:
            raisons.append(raison_reserves)
        if not recette_ci_passee(installation):
            raisons.append(RAISON_CI_SANS_RECETTE)
    if _entree(installation, nouveau_statut, _STATUTS_TRAVAUX):
        if raccorde:
            if not autorisation_travaux_8221(installation):
                raisons.append(RAISON_CI_SANS_CONVENTION)
            # CIQ623 — mêmes documents de sécurité avant « En cours » pour
            # un site pro raccordé, même sans gates amorcés.
            raison_hse = _gate_check_hse(installation)
            if raison_hse:
                raisons.append(raison_hse)
        if (installation.niveau_tension == 'mt'
                and visite_ci_validee(installation) is None):
            raisons.append(RAISON_MT_SANS_VISITE)
    if raisons and (motif_derogation or '').strip() and est_directeur(user):
        return []
    return raisons


def _derogation_ci_utilisee(installation, nouveau_statut, user,
                            motif_derogation):
    """CIQ621 — vrai quand la transition n'est autorisée QUE par la
    dérogation Directeur (à journaliser)."""
    return bool((motif_derogation or '').strip()) and bool(
        _gardes_ci(installation, nouveau_statut, user, None))


RAISON_CHANTIER_ANNULE = (
    "Chantier annulé : réactivez-le avant de changer son statut.")


def _ordre_statuts_effectif(company):
    """ACHT2 — l'entonnoir sur lequel se compte « un pas » : ``STATUT_ORDER``
    pour une société sans étapes CH2 ; sinon les seuls statuts canoniques que
    ses étapes ACTIVES portent (``statut_legacy``), dans l'ordre canonique —
    le cycle par défaut passe d'« Approvisionnement » (Matériel commandé) à
    « Montage » (En cours) sans étape « Planifié » : c'est UN pas."""
    if not stages_configures(company):
        return list(Installation.STATUT_ORDER)
    portes = {Installation.canonical_statut(s.statut_legacy)
              for s in stages_actifs(company) if s.statut_legacy}
    return [s for s in Installation.STATUT_ORDER if s in portes]


def raison_machine_etats(installation, nouveau_statut):
    """ACHT2 (D-ACHT-2) — table de transitions ADJACENTES du chantier, gardée
    par le serveur. Renvoie la raison française du refus, ou None.

    * chantier annulé : tout changement de statut canonique est refusé ;
    * pas de plus d'un rang canonique, en avant COMME en arrière (ACHT118,
      miroir de ``canMoveStatus``) : refusé — « un pas à la fois » ; seule
      exception : la réouverture d'un Clôturé (verrou AUD326, cible libre)."""
    canon_old = Installation.canonical_statut(installation.statut)
    canon_new = Installation.canonical_statut(nouveau_statut)
    if canon_old == canon_new:
        return None
    if getattr(installation, 'annule', False):
        return RAISON_CHANTIER_ANNULE
    ordre = _ordre_statuts_effectif(installation.company)
    if canon_old not in ordre or canon_new not in ordre:
        ordre = Installation.STATUT_ORDER
    if canon_old not in ordre or canon_new not in ordre:
        return None
    i, j = ordre.index(canon_old), ordre.index(canon_new)
    if abs(j - i) > 1 and canon_old != Installation.Statut.CLOTURE:
        libelles = dict(Installation.Statut.choices)
        return (f"Passage de {libelles.get(canon_old, canon_old)} à "
                f"{libelles.get(canon_new, canon_new)} refusé : un pas à la "
                f"fois.")
    return None


def _raisons_transition(installation, nouveau_statut, user,
                        motif_override_acompte, motif_reouverture,
                        motif_derogation_8221=None):
    """AUD316 — la chaîne de gardes COMPLÈTE, en un seul endroit.

    Ordre : gates CH2 (étapes configurées), puis le verrou de clôture AUD326,
    puis le gate d'acompte YSERV1 — ce dernier armé sur TOUTE arrivée à
    PLANIFIE, quel que soit le chemin (il n'était testé que par le PATCH) —
    puis CIQ621 : site pro sans convention, même sans étapes amorcées.

    ACHT2 (D-ACHT-2) — EN TÊTE, la machine d'états serveur : un chantier
    annulé ne change plus de statut, et aucun pas ne saute un rang
    canonique (miroir serveur de ``canMoveStatus``). Ces deux refus sont
    exclusifs : le reste de la chaîne n'est pas évalué."""
    raison_machine = raison_machine_etats(installation, nouveau_statut)
    if raison_machine:
        return [raison_machine]
    raisons = list(verifier_transition_statut(installation, nouveau_statut))
    raisons.extend(_gardes_ci(installation, nouveau_statut, user,
                              motif_derogation_8221))
    raison_cloture = verifier_reouverture_cloture(
        installation, nouveau_statut, user, motif_reouverture)
    if raison_cloture:
        raisons.append(raison_cloture)
    canon_old = Installation.canonical_statut(installation.statut)
    canon_new = Installation.canonical_statut(nouveau_statut)
    if (canon_new == Installation.Statut.PLANIFIE
            and canon_old != Installation.Statut.PLANIFIE
            and not (motif_override_acompte or '').strip()):
        raison = verifier_gate_acompte_planification(installation)
        if raison:
            raisons.append(raison)
    return raisons


def changer_statut_chantier(installation, nouveau_statut, user, *, etape=None,
                            motif_override_acompte=None,
                            motif_reouverture=None, verifier_gates=True,
                            champs_supplementaires=None, etat_avant=None,
                            motif_derogation_8221=None):
    """AUD316 — LE point d'écriture de `Installation.statut`.

    Applique, dans un ORDRE FIXE (celui du PATCH, le seul complet) :
      (a) relecture de l'ancien état ;
      (b) chaîne de gardes complète → `TransitionRefusee(raisons)` ;
      (c) écriture de `statut` (+ `etape`, + `champs_supplementaires`) en UN
          `save(update_fields=[...])` ;
      (d) chaîne d'effets INTÉGRALE et inconditionnelle : `_stamp_statut_dates`
          → `activity.log_changes` → note « système ajouté au parc installé »
          → `_apply_reception_handover` (FG70 + CH4) → `chantier_receptionne`
          (YSERV4) → `notifier_reception_solde_a_facturer` (YSERV7) →
          `_apply_stock_statut_effects` (N14) → verrou de clôture (AUD326) →
          `sync_etape_from_statut` ;
      (e) renvoi d'un REÇU `{'ancien', 'nouveau', 'effets': {...}}`.

    `verifier_gates=False` saute UNIQUEMENT (b) — jamais (d) : aucun appelant
    ne peut obtenir une écriture de statut sans sa cascade.

    `etat_avant` est l'instantané D'AVANT toute écriture, utilisé pour le diff
    du chatter. Le PATCH générique écrit ses autres champs AVANT d'appeler ce
    service : sans cet instantané, `log_changes` relirait un état déjà modifié
    et n'aurait plus qu'un diff de statut — les autres champs du même PATCH
    disparaîtraient de l'Historique. Les deux autres adaptateurs n'écrivent
    rien avant, et laissent donc la relecture par défaut.
    """
    from . import activity

    old = (etat_avant if etat_avant is not None
           else Installation.objects.get(pk=installation.pk))
    ancien_statut = old.statut
    if verifier_gates:
        raisons = _raisons_transition(
            old, nouveau_statut, user, motif_override_acompte,
            motif_reouverture, motif_derogation_8221)
        if raisons:
            raise TransitionRefusee(raisons)
    # CIQ621 — la dérogation Directeur est journalisée au chatter.
    derogation_8221 = _derogation_ci_utilisee(
        old, nouveau_statut, user, motif_derogation_8221)

    canon_old = Installation.canonical_statut(ancien_statut)
    fields = []
    if installation.statut != nouveau_statut:
        installation.statut = nouveau_statut
        fields.append('statut')
    if etape is not None and installation.etape_id != etape.id:
        installation.etape = etape
        fields.append('etape')
    for nom, valeur in (champs_supplementaires or {}).items():
        setattr(installation, nom, valeur)
        fields.append(nom)
    if fields:
        installation.save(update_fields=fields)
    canon_new = Installation.canonical_statut(installation.statut)

    effets = {}
    effets['date_jalon'] = _stamp_statut_dates(  # ACSV21
        installation, ancien_statut, (champs_supplementaires or {}).get('date_mise_en_service'))
    # ADOC172 — « Matériel » / « Installation » du suivi client.
    effets['jalon_suivi'] = _publier_jalon_statut(
        installation, canon_old, canon_new, user)
    activity.log_changes(old, installation, user)
    if (canon_new == Installation.Statut.RECEPTIONNE
            and canon_old != Installation.Statut.RECEPTIONNE):
        activity.log_note(
            installation, user,
            "Chantier réceptionné — système ajouté au parc installé.")
    effets['handover'] = _apply_reception_handover(
        installation, canon_old, canon_new, user)
    if (canon_new == Installation.Statut.RECEPTIONNE
            and canon_old != Installation.Statut.RECEPTIONNE):
        # YSERV4 — événement bus (best-effort, ne modifie aucun statut).
        # Abonnés : compta (enquête NPS), sav (proposition de contrat
        # d'entretien), monitoring (baseline de production attendue).
        from core.events import chantier_receptionne
        chantier_receptionne.send(
            sender=Installation, installation=installation,
            user=user, ancien_statut=ancien_statut)
        effets['evenement_reception'] = True
        # YSERV7 — rappel de facturation de la tranche SOLDE restante
        # (best-effort, idempotent, jamais de facture créée).
        try:
            effets['rappel_solde'] = notifier_reception_solde_a_facturer(
                installation, user)
        except Exception:  # pragma: no cover - défensif
            logger.warning("installations.changer_statut_chantier : exception ignorée", exc_info=True)
            effets['rappel_solde'] = None
    effets['stock'] = _apply_stock_statut_effects(
        installation, canon_old, canon_new, user)
    # AUD326 — pose / lève le verrou de clôture, côté serveur uniquement, et
    # journalise DISTINCTEMENT une réouverture motivée.
    if (canon_new == Installation.Statut.CLOTURE
            and not installation.cloture_verrouillee):
        installation.cloture_verrouillee = True
        installation.save(update_fields=['cloture_verrouillee'])
    elif (canon_old == Installation.Statut.CLOTURE
            and canon_new != Installation.Statut.CLOTURE):
        if installation.cloture_verrouillee:
            installation.cloture_verrouillee = False
            installation.save(update_fields=['cloture_verrouillee'])
        activity.log_note(
            installation, user,
            "Chantier CLÔTURÉ rouvert par un Directeur — motif : "
            f"{(motif_reouverture or '').strip()}")
    if canon_new != canon_old:
        sync_etape_from_statut(installation)
    if (motif_override_acompte or '').strip() and canon_new == (
            Installation.Statut.PLANIFIE) and canon_old != (
            Installation.Statut.PLANIFIE):
        activity.log_note(
            installation, user,
            f'Planifié sans acompte — motif : {motif_override_acompte.strip()}')
    if derogation_8221:
        # CIQ621/CIQ630 — la dérogation cite les gardes qu'elle franchit.
        franchies = _gardes_ci(old, nouveau_statut, user, None)
        activity.log_note(
            installation, user,
            'Passage autorisé par dérogation Directeur (site pro : '
            + ' '.join(franchies)
            + f') — motif : {motif_derogation_8221.strip()}')
    # CIQ630 — avertissements consultatifs (BT sans visite C&I validée).
    effets['avertissements'] = avertissements_ci(old, nouveau_statut)
    for avertissement in effets['avertissements']:
        activity.log_note(installation, user, avertissement)
    return {'ancien': ancien_statut, 'nouveau': installation.statut,
            'effets': effets}


def avancer_materiel_commande_si_couvert(installation, user=None, *,
                                         exiger_couverture=True, note=None):
    """Revue chantier (F2) — chantier « Signé » → « Matériel commandé » par
    ``changer_statut_chantier`` (gardes + cascade), UNE implémentation pour
    `commander-besoin` (tentative au brouillon, ``exiger_couverture=False`` :
    passe pour une société sans étapes) et l'ENVOI d'un BCF du chantier
    (``stock`` : « Matériel commandé » est atteint quand les commandes sont
    ENVOYÉES — avec l'étape bloquante `approvisionnement`, un brouillon ne
    sécurise rien). Avec ``exiger_couverture``, rien n'est tenté tant que
    ``compute_besoin_materiel`` montre un manque. Ne lève jamais : renvoie
    ``(avancé, raison)`` — raison None quand rien n'est à dire."""
    from apps.stock.services import compute_besoin_materiel
    from . import activity
    if (installation is None
            or Installation.canonical_statut(installation.statut)
            != Installation.Statut.SIGNE):
        return False, None
    if exiger_couverture:
        nb = sum(1 for b in compute_besoin_materiel(installation)
                 if b.get('manque', 0) > 0)
        if nb:
            return False, (f'{nb} article{"s" if nb > 1 else ""} '
                           'encore en manque.')
    try:
        changer_statut_chantier(
            installation, Installation.Statut.MATERIEL_COMMANDE, user)
    except TransitionRefusee as exc:
        # Refus AVANT toute écriture (gardes) : l'instance est intacte.
        return False, ' ; '.join(exc.raisons) or 'Transition refusée.'
    activity.log_note(
        installation, user,
        note or ("Chantier passé à « Matériel commandé » (bons de commande "
                 "fournisseur envoyés : le besoin matériel est couvert)."))
    return True, None


# ── YSERV6 — annulation de chantier : solder les interventions ouvertes ────

# ═════════════════════════════════════════════════════════════════════════════
# AUD317 — SERVICE UNIQUE de changement de statut d'une INTERVENTION
# ═════════════════════════════════════════════════════════════════════════════
# `Intervention.statut` avait CINQ chemins d'écriture, dont un seul complet :
#   I   PATCH (`views/intervention.py`) — COMPLET (garde F5/F8/ZFSM1,
#       `_stamp_date_realisee`, chatter chantier, `intervention_completed`,
#       `ensure_lien_rapport_token`) ;
#   II  CRÉATION — `statut` était directement ÉCRIVABLE au corps
#       (`fields='__all__'`) SANS aucune garde ni effet : créer directement en
#       `terminee` contournait totalement la garde F8 (photo obligatoire par
#       créneau) et n'émettait jamais `intervention_completed` — le ticket SAV
#       lié restait OUVERT alors que le webhook public partait quand même ;
#   III SYNCHRO TERRAIN HORS-LIGNE — AUCUN des 11 op_types n'écrivait
#       `Intervention.statut` : un technicien qui signe le client hors-ligne ne
#       pouvait JAMAIS clôturer l'intervention au retour en ligne (statut figé
#       sur « Sur site », ticket SAV et facturation ZFSM4 jamais déclenchés) ;
#   IV  réaffectation en masse — laisse `statut` intact (voulu) ;
#   V   annulation de chantier — pose `annulee=True` SANS toucher `statut`.
#
# DÉCISION EXPLICITE sur V (demandée par l'audit, à ne pas laisser ambiguë) :
# l'annulation d'un chantier NE TERMINE PAS ses interventions. `annulee` est un
# drapeau ORTHOGONAL au statut (même esprit que `Installation.annule`) : une
# intervention annulée n'a pas été RÉALISÉE, la marquer « Terminée » serait un
# mensonge sur le terrain (elle apparaîtrait dans les statistiques de
# réalisation, déclencherait la facturation ZFSM4 et résoudrait le ticket SAV).
# Le statut reste donc FIGÉ, et c'est `annulee` — déjà filtré par le kanban, le
# calendrier et « Ma tournée » — qui la retire des vues. Ce choix est ré-affirmé
# par `tests_parite_cascade.py`.

def verifier_securite_avant_demarrage(intervention, nouveau_statut):
    """CIQ624 — réglage société ``securite_obligatoire_avant_demarrage``
    (CIQ622, défaut faux = comportement actuel) : refuse le démarrage
    (« sur site ») et la fin (« terminée »/« validée ») tant que le sign-off
    sécurité n'est pas signé. Renvoie la raison FR qui liste les points non
    cochés, ou None."""
    from .models_intervention import Intervention as _Intervention
    if nouveau_statut not in (_Intervention.Statut.SUR_SITE,
                              _Intervention.Statut.TERMINEE,
                              _Intervention.Statut.VALIDEE):
        return None
    company = intervention.company
    if company is None:
        return None
    try:
        from apps.parametres.models import CompanyProfile
        profil = CompanyProfile.get(company)
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations.verifier_securite_avant_demarrage : exception ignorée", exc_info=True)
        return None
    if not getattr(profil, 'securite_obligatoire_avant_demarrage', False):
        return None
    from .field_capture import ensure_safety_signoff, points_non_coches
    signoff = ensure_safety_signoff(intervention)
    non_coches = points_non_coches(signoff)
    if signoff.signe and not non_coches:  # ACSV16 — signé ET complet
        return None
    detail = (' Points non cochés : ' + ' ; '.join(non_coches) + '.'
              if non_coches else '')
    return ("Consignes de sécurité non signées : démarrage et fin "
            "d'intervention refusés (réglage société « sécurité signée "
            "avant démarrage »)." + detail)


def changer_statut_intervention(intervention, nouveau_statut, user, *,
                                etat_avant=None):
    """AUD317 — LE point d'écriture de `Intervention.statut`.

    Applique la garde F5/F8/ZFSM1 (`field_services.transition_block_reason`)
    puis la chaîne d'effets COMPLÈTE, celle que seul le PATCH exécutait :
    `_stamp_date_realisee` → `intervention_activity.log_changes` → trace au
    chatter du CHANTIER → `intervention_completed` (YSERV2 : sav avance le
    ticket lié, ZFSM4 la facturation) → `ensure_lien_rapport_token` (ZFSM2).

    Lève `TransitionRefusee` quand la garde refuse. Renvoie un reçu
    `{'ancien', 'nouveau', 'effets': {...}}`. No-op (reçu sans effet) quand le
    statut demandé est déjà celui de l'intervention.

    ACHT35 — `etat_avant` (optionnel) : l'instance capturée AVANT la sauvegarde
    des autres champs d'un PATCH ; le chatter journalise alors TOUS les champs
    suivis modifiés (pas seulement le statut), patron de
    `changer_statut_chantier`."""
    from . import activity, field_services, intervention_activity
    from .models_intervention import Intervention as _Intervention

    ancien = intervention.statut
    if nouveau_statut == ancien:
        return {'ancien': ancien, 'nouveau': ancien, 'effets': {}}
    # Revue chantier 26/10/2026 — séries manquantes : CONSULTATIF (jamais
    # bloquant), rendu à côté des raisons de refus et dans le reçu.
    avertissements = field_services.avertissements_terminee(
        intervention, nouveau_statut)
    raison = field_services.transition_block_reason(
        intervention, nouveau_statut)
    if raison:
        refus = TransitionRefusee(
            [raison] if isinstance(raison, str) else raison)
        refus.avertissements = avertissements
        raise refus
    raison_securite = verifier_securite_avant_demarrage(
        intervention, nouveau_statut)
    if raison_securite:
        refus = TransitionRefusee([raison_securite])
        refus.avertissements = avertissements
        raise refus

    old = etat_avant if etat_avant is not None else (
        _Intervention.objects.get(pk=intervention.pk))
    termines = (_Intervention.Statut.TERMINEE, _Intervention.Statut.VALIDEE)
    intervention.statut = nouveau_statut
    champs_ecrits = ['statut']
    if ancien in termines and nouveau_statut not in termines:
        # ACHT36 — RECUL d'une intervention clôturée : la date de réalisation
        # est remise à vide (tracée au chatter) ; la re-clôture la reposera.
        intervention.date_realisee = None
        champs_ecrits.append('date_realisee')
    intervention.save(update_fields=champs_ecrits)

    effets = {}
    if avertissements:
        effets['avertissements'] = avertissements
    _stamp_date_realisee_intervention(intervention)
    effets['date_realisee'] = intervention.date_realisee
    intervention_activity.log_changes(old, intervention, user)
    if intervention.installation_id:
        activity.log_note(
            intervention.installation, user,
            f"Intervention modifiée : "
            f"{intervention.get_type_intervention_display()}")
        effets['chatter_chantier'] = True
    if (ancien not in termines and intervention.statut in termines
            and intervention.cloturee_notifiee_le is None):
        # YSERV2 — sav s'y abonne pour avancer le ticket lié (installations
        # n'importe JAMAIS sav) ; ZFSM4 y accroche la facturation.
        # ACHT36 — émis SEULEMENT à la première clôture.
        from django.utils import timezone as _tz
        from core.events import intervention_completed
        # ACNC31 — UPDATE conditionnel : seul l'appel qui pose l'horodatage émet.
        if _Intervention.objects.filter(pk=intervention.pk, cloturee_notifiee_le__isnull=True).update(
                cloturee_notifiee_le=(maintenant := _tz.now())):
            intervention.cloturee_notifiee_le = maintenant
            intervention_completed.send(
                sender=_Intervention, intervention=intervention,
                company=intervention.company, user=user)
            effets['intervention_completed'] = True
    if ancien not in termines and intervention.statut in termines:
        # ACHT37 — poussée des n° de série vers le parc SAV à la clôture
        # (idempotente via `pousse_parc`), plus depuis le GET compte-rendu.
        # Jamais bloquante pour la clôture.
        try:
            from django.db import transaction as _tx
            from . import field_capture
            with _tx.atomic():
                field_capture.push_serials_to_parc(intervention, user)
        except Exception:
            import logging
            logging.getLogger(__name__).warning(
                'ACHT37: poussée des séries au parc échouée (intervention %s)',
                intervention.pk, exc_info=True)
    if (ancien != _Intervention.Statut.VALIDEE
            and intervention.statut == _Intervention.Statut.VALIDEE):
        # ZFSM2 — jeton du lien public « compte-rendu signé » (lazy, idempotent).
        intervention.ensure_lien_rapport_token()
        effets['lien_rapport_token'] = bool(intervention.lien_rapport_token)
    return {'ancien': ancien, 'nouveau': intervention.statut, 'effets': effets}


def _stamp_date_realisee_intervention(interv):
    """Pose `date_realisee` à aujourd'hui si elle est vide et que le statut est
    « Terminée »/« Validée ».
    AUD317 — miroir de `_stamp_statut_dates` du chantier, côté service.
    ERR-QAH-CHANTIERS-DATE-REALISEE-COMPTE-RENDU — un `compte_rendu` rempli ne
    tamponne PLUS (aligné sur `InterventionViewSet._stamp_date_realisee`) :
    seul le statut de complétion fait foi."""
    from django.utils import timezone
    from .models_intervention import Intervention as _Intervention

    if interv.date_realisee is not None:
        return
    done = interv.statut in (
        _Intervention.Statut.TERMINEE, _Intervention.Statut.VALIDEE)
    if done:
        interv.date_realisee = timezone.localdate()
        interv.save(update_fields=['date_realisee'])


def annuler_interventions_ouvertes(installation, user):
    """YSERV6 — à l'annulation d'un chantier, marque `annulee=True` (drapeau
    ORTHOGONAL, la state machine F3 `STATUT_ORDER` reste intacte) toutes ses
    interventions NON terminées (statut hors TERMINEE/VALIDEE, pas déjà
    annulée), journalise une note par intervention et notifie les
    techniciens/équipe assignés (best-effort). Renvoie le nombre marquées.

    AUD317 — DÉCISION EXPLICITE, et non un oubli : `statut` reste FIGÉ.
    « Annulée sans statut = voulu ». Une intervention annulée n'a PAS été
    réalisée : la basculer « Terminée » la ferait entrer dans les statistiques
    de réalisation, déclencherait la facturation (ZFSM4) et résoudrait le
    ticket SAV lié — trois mensonges sur l'état du terrain. C'est `annulee`,
    déjà filtré par le kanban / le calendrier / « Ma tournée », qui la retire
    des vues. Ce choix est ré-affirmé par `tests_parite_cascade.py` ; le
    changer exige de le changer AUSSI dans ce test.
    """
    return _annuler_interventions(
        installation.interventions, user,
        f'Chantier {installation.reference} annulé', 'chantier annulé')


def _annuler_interventions(qs, user, motif, cause):
    """YSERV6/ACSV102 — annule les interventions ouvertes de ``qs`` (motif, note, notification)."""
    from .models_intervention import Intervention
    from .annulation_intervention import annuler_intervention  # ACSV4 — 1 implémentation
    count = 0
    for interv in qs.exclude(statut__in=[
            Intervention.Statut.TERMINEE, Intervention.Statut.VALIDEE]
    ).filter(annulee=False):
        annuler_intervention(interv, user, motif, f'Intervention annulée automatiquement — {cause}.')
        count += 1
    return count


def annuler_interventions_du_ticket(ticket_id, user, motif):
    """ACSV102 — annule les interventions ouvertes du ticket, motif « Ticket <réf> annulé »."""
    from .models_intervention import Intervention
    return _annuler_interventions(Intervention.objects.filter(ticket_id=ticket_id), user, motif, 'ticket SAV annulé')


def _notifier_intervention_annulee(interv, user):
    """YSERV6 — notifie (best-effort, ne lève jamais) le technicien principal
    et les membres d'équipe d'une intervention annulée."""
    try:
        from apps.notifications.services import notify
        from apps.notifications.types_evenements import EventType
    except Exception:  # pragma: no cover - défensif
        logger.warning("installations._notifier_intervention_annulee : exception ignorée", exc_info=True)
        return
    destinataires = set()
    if interv.technicien_id:
        destinataires.add(interv.technicien)
    try:
        destinataires.update(interv.equipe.all())
    except Exception:  # pragma: no cover - défensif
        logger.warning('%s : échec ignoré (dégradé)', '_notifier_intervention_annulee', exc_info=True)
    titre = f"Intervention annulée — chantier {interv.installation.reference}"
    # CHT9 — sa propre clé (INTERVENTION_ANNULEE), plus l'emprunt de
    # CHANTIER_DUE, + lien réel (lisible depuis CHT8).
    lien = f'/interventions?id={interv.id}'
    for dest in destinataires:
        try:
            notify(
                dest, EventType.INTERVENTION_ANNULEE, titre,
                body='Le chantier a été annulé, cette intervention ne '
                     'sera pas réalisée.',
                link=lien, company=interv.company)
        except Exception:  # pragma: no cover - défensif
            logger.warning('%s : échec ignoré (dégradé)', '_notifier_intervention_annulee', exc_info=True)


def reactiver_interventions_annulees(installation, user):
    """YSERV6 — à la réactivation d'un chantier, lève UNIQUEMENT le drapeau
    `annulee` des interventions qui l'ont reçu PAR CETTE annulation (motif
    traçant la provenance) — jamais une intervention annulée pour une autre
    raison. Renvoie le nombre réactivé."""
    marker = f'Chantier {installation.reference} annulé'
    return _relever_interventions(installation.interventions.filter(
        annulee=True, motif_annulation=marker), user, 'chantier réactivé')


def _relever_interventions(qs, user, cause):
    """Helper commun YSERV6 / ACSV102 : lève ``annulee`` sur ``qs``."""
    from . import intervention_activity
    count = 0
    for interv in qs:
        interv.annulee = False
        interv.motif_annulation = None
        interv.save(update_fields=['annulee', 'motif_annulation'])
        intervention_activity.log_note(
            interv, user, f'Intervention réactivée — {cause}.')
        count += 1
    return count


def reactiver_interventions_du_ticket(ticket_id, user):
    """ACSV102 — relève SEULES celles annulées par le ticket (motif « Ticket … annulé »)."""
    from .models_intervention import Intervention
    return _relever_interventions(Intervention.objects.filter(
        ticket_id=ticket_id, annulee=True, motif_annulation__startswith='Ticket ',
        motif_annulation__endswith=' annulé'), user, 'ticket SAV réactivé')


def rattacher_interventions_au_ticket(source_id, cible_id):
    """ACSV102 — fusion SAV : interventions de ``source_id`` portées par ``cible_id`` (même société)."""
    from .models_intervention import Intervention
    cible = Intervention._meta.get_field('ticket').related_model.objects.filter(
        pk=cible_id).values_list('company_id', flat=True).first()
    return Intervention.objects.filter(
        ticket_id=source_id, company_id=cible).update(ticket_id=cible_id)


# ── YSERV7 — jalons atteints & réception → rappel de facturation d'échéancier
# `JalonProjet.date_reelle`/`atteint` ne déclenchait RIEN côté facturation :
# atteindre le jalon lié à une tranche (acompte/intermediaire/solde) ou
# réceptionner le chantier (tranche SOLDE) ne signale jamais qu'une tranche
# est à facturer. Nudge SEULEMENT — aucune facture créée automatiquement, les
# statuts document restent inchangés. Lecture des factures du devis via
# `apps.ventes.selectors` (jamais les models ventes).

def notifier_jalon_a_facturer(jalon, user=None):
    """YSERV7 — à l'atteinte (`atteint=True`) d'un jalon lié à une tranche
    d'échéancier non encore facturée, notifie (best-effort) le responsable.
    Idempotent : `rappel_facturation_envoye` verrouille — ne notifie jamais
    deux fois pour le même jalon. No-op si le jalon n'est pas atteint, n'a pas
    de tranche liée, ou si le chantier n'a pas de devis source."""
    if not jalon.atteint or not jalon.tranche_echeancier:
        return False
    if jalon.rappel_facturation_envoye:
        return False
    installation = jalon.installation
    # ACHT2 — un chantier annulé ne réclame aucune facture de tranche.
    if getattr(installation, 'annule', False):
        return False
    devis = getattr(installation, 'devis', None)
    if devis is None:
        return False
    from apps.ventes.selectors import tranche_facturee
    if tranche_facturee(devis, jalon.tranche_echeancier):
        return False
    try:
        from apps.notifications.services import notify_many, resolve_recipients
        from apps.notifications.types_evenements import EventType
        libelle_tranche = dict(jalon.TRANCHE_CHOICES).get(
            jalon.tranche_echeancier, jalon.tranche_echeancier)
        # CHT9 — sa propre clé (TRANCHE_A_FACTURER), plus l'emprunt de
        # CHANTIER_DUE, + lien réel vers le chantier.
        recipients = resolve_recipients(
            jalon.company, EventType.TRANCHE_A_FACTURER)
        titre = f'Facture {libelle_tranche} à émettre — jalon {jalon.libelle} atteint'
        notify_many(
            recipients, EventType.TRANCHE_A_FACTURER, titre,
            body=f'Chantier {installation.reference} — tranche '
                 f'« {libelle_tranche} » non encore facturée.',
            link=f'/chantiers?id={installation.id}',
            company=jalon.company)
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning('%s : échec ignoré (dégradé)', 'notifier_jalon_a_facturer', exc_info=True)
    jalon.rappel_facturation_envoye = True
    jalon.save(update_fields=['rappel_facturation_envoye'])
    return True


# ── CHT11 — Synchro automatique jalons internes → portail client ────────────
# `JalonChantierPortail` (portail, FG232) et `JalonProjet` (interne, FG293)
# vivaient en DOUBLE SAISIE : rien ne propageait l'atteinte d'un jalon interne
# vers la timeline visible du client. SEUL point d'entrée cross-app :
# `apps.portail.services.upsert_jalon_chantier` (jamais un import de
# `apps.portail.models` depuis installations).

def synchroniser_jalon_portail(jalon, user=None):
    """CHT11 — publie UN jalon interne ATTEINT vers la timeline portail
    client (upsert idempotent par phase — fin de la double saisie).

    Câblée sur les DEUX chemins par lesquels un jalon devient atteint : le
    PATCH manuel (``views/projet.JalonProjetViewSet.perform_update``) ET
    l'auto-atteinte via ``changer_statut_chantier`` (aujourd'hui : la
    RÉCEPTION, posée par ``notifier_reception_solde_a_facturer`` — PLANIFIE/
    EN_COURS/INSTALLE n'ont aujourd'hui aucun hook qui marque un ``JalonProjet``
    atteint automatiquement, rien à synchroniser tant que ce n'est pas le cas).

    Best-effort STRICT (try/except + log) : ne bloque JAMAIS la transition
    appelante. No-op si le jalon n'est pas atteint, n'a pas de ``phase`` TYPE
    (jalon ad hoc — aucune clé stable pour l'upsert), le chantier est ANNULÉ
    (rien à publier au client d'un chantier qui ne se fera plus), ou la
    société est inconnue."""
    if jalon is None or not jalon.atteint or not jalon.phase:
        return
    installation = jalon.installation
    if installation is None or installation.annule:
        return
    company = installation.company
    if company is None:
        return
    try:
        from apps.portail import services as portail_services
        portail_services.upsert_jalon_chantier(
            company, installation.id, jalon.phase, jalon.libelle,
            atteint=True, date_jalon=jalon.date_reelle)
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning(
            'CHT11 — synchro portail du jalon %s (chantier %s) échouée',
            jalon.pk, installation.id, exc_info=True)
        return
    _notifier_client_jalon_atteint(installation, jalon)


def _notifier_client_jalon_atteint(installation, jalon):
    """CHT11 — avis best-effort au client d'un jalon atteint, jamais bloquant.

    AUCUN envoi WhatsApp automatique (le BSP n'est pas provisionné). ASOC27 —
    ``portail_jalon_chantier_atteint`` vers le compte portail ACTIF du client
    (cloche + e-mail selon sa préférence, défaut ON) via
    ``notifier_portail_client`` : plus de ``send_mail`` direct."""
    client = getattr(installation, 'client', None)
    if client is None:
        return
    try:
        corps = (
            'Bonjour,\n\n'
            f"Votre chantier {installation.reference} vient de franchir "
            f"l'étape « {jalon.libelle} ». Suivez son avancement depuis "
            'votre espace client.')
        # Revue chantier 26/10/2026 (G5/G6) — à la réception, les documents
        # de remise signés sont dans « Mes documents » du portail.
        if jalon.phase == jalon.Phase.RECEPTION:
            corps += (
                "\n\nLe procès-verbal de réception et le bon de livraison "
                "sont disponibles dans la rubrique « Mes documents » de "
                "votre espace client dès leur signature.")
        from apps.notifications.services import notifier_portail_client
        from apps.notifications.types_evenements import EventType
        notifier_portail_client(  # e-mail au commit (``notify``, ACSV98)
            installation.company, client.id, EventType.PORTAIL_JALON_CHANTIER_ATTEINT,
            f'Chantier {installation.reference} — {jalon.libelle} atteint',
            body=corps, link='/portail/client/chantiers')
    except Exception:  # pragma: no cover - défensif, best-effort
        logger.warning(
            'CHT11 — avis jalon portail (jalon %s) échoué', jalon.pk,
            exc_info=True)


def notifier_reception_solde_a_facturer(installation, user=None):
    """YSERV7 — à la réception du chantier (RECEPTIONNE), rappelle la tranche
    SOLDE si elle n'est pas encore facturée. Réutilise le même verrou
    d'idempotence que `notifier_jalon_a_facturer` : cherche (ou crée à la
    volée) le jalon RECEPTION du chantier pour y accrocher le drapeau, sans
    dupliquer le mécanisme de garde. No-op sans devis source."""
    devis = getattr(installation, 'devis', None)
    # ACSV39 — sans devis : jalon atteint et publié, sans tranche ni rappel.
    jalon, _ = JalonProjet.obtenir_ou_creer_phase(
        installation, JalonProjet.Phase.RECEPTION,
        defaults={
            'company': installation.company,
            'libelle': 'Réception',
            'tranche_echeancier': JalonProjet.TRANCHE_SOLDE if devis is not None else None,
        })
    changed_fields = []
    if not jalon.atteint:
        jalon.atteint = True
        changed_fields.append('atteint')
    if devis is not None and not jalon.tranche_echeancier:
        jalon.tranche_echeancier = JalonProjet.TRANCHE_SOLDE
        changed_fields.append('tranche_echeancier')
    if changed_fields:
        jalon.save(update_fields=changed_fields)
        # CHT11 — l'auto-atteinte de la RÉCEPTION (le seul passage de statut,
        # parmi PLANIFIE/EN_COURS/INSTALLE/RECEPTIONNE, qui marque aujourd'hui
        # un JalonProjet atteint automatiquement) se propage au portail.
        synchroniser_jalon_portail(jalon, user)
    if devis is None:
        return False
    return notifier_jalon_a_facturer(jalon, user)


def chantiers_a_facturer(company, user=None):
    """YSERV7 — sélecteur : chantiers ayant au moins une tranche due (jalon
    atteint ou chantier réceptionné) non encore facturée. Renvoie une liste de
    dicts plats `{installation_id, reference, tranche, jalon_id}` — un par
    tranche due (un chantier peut apparaître plusieurs fois si plusieurs
    tranches sont dues). Lecture seule ; import ventes via selectors seulement.
    ``user`` (optionnel) borne aux chantiers de SA portée, comme la liste des
    chantiers (``selectors.scoper_chantiers``)."""
    from apps.ventes.selectors import tranches_facturees
    from .models import Installation, JalonProjet
    out = []
    jalons = (
        JalonProjet.objects
        .filter(company=company, atteint=True, installation__annule=False,  # ACSV9
                tranche_echeancier__isnull=False)
        .exclude(tranche_echeancier='')
        .select_related('installation', 'installation__devis')
        .order_by('installation_id', 'ordre', 'id')
    )
    if user is not None:
        from .selectors import scoper_chantiers
        visibles = scoper_chantiers(
            Installation.objects.filter(company=company), user)
        jalons = jalons.filter(installation__in=visibles)
    # APRF24 — factures de TOUS les devis des jalons lues en lot (une
    # résolution pour N jalons ; le queryset évalué ici est réutilisé par la
    # boucle), même verdict que ``tranche_facturee`` unitaire.
    facturees = tranches_facturees([getattr(j.installation, 'devis', None) for j in jalons])
    for jalon in jalons:
        installation = jalon.installation
        devis = getattr(installation, 'devis', None)
        if devis is None or jalon.tranche_echeancier in facturees.get(devis.pk, ()):
            continue
        out.append({
            'installation_id': installation.id,
            'reference': installation.reference,
            'tranche': jalon.tranche_echeancier,
            'jalon_id': jalon.id,
            'jalon_libelle': jalon.libelle,
        })
    return out


# ── YSTCK5 — expédition/annulation de livraison ventile le grand livre ─────
# `LivraisonViewSet.expedier`/`livrer`/`annuler` ne changeaient QUE le statut :
# les `LivraisonLigne` (produit + quantité) ne réservaient ni ne déplaçaient
# jamais rien — la planification était déconnectée du grand livre. À
# `expedier`, on TRANSFÈRE (jamais un mouvement de sortie : le total ne
# change pas) les lignes du dépôt de la livraison vers l'emplacement
# chantier/van (« Camionnette », créée par `ensure_emplacements`) ; à
# `annuler` d'une livraison déjà expédiée, le contre-transfert. Idempotent via
# `Livraison.stock_mouvemente`. NB : ne double-compte jamais avec
# `consume_reservations` (sortie réelle à « Installé ») — ceci est un
# TRANSFERT interne (dépôt → van/site), pas une consommation.

def _emplacement_van(company):
    """Emplacement « Camionnette » (van/site) de la société — créé à la
    volée par `ensure_emplacements` si la société n'a encore aucun
    emplacement. `ensure_emplacements` ne sème le dépôt+camionnette que
    lorsque la société n'a AUCUN emplacement du tout : si un dépôt a déjà été
    créé par un autre chemin (ex. directement en base, sans passer par ce
    helper), il ne recrée jamais la camionnette manquante. On la garantit
    donc nous-mêmes ici via `get_or_create`, sans toucher au comportement
    (idempotent, additif) d'`ensure_emplacements` pour ses autres appelants."""
    from apps.stock.services import ensure_emplacements
    from apps.stock.models import EmplacementStock
    ensure_emplacements(company)
    van = (
        EmplacementStock.objects
        .filter(company=company, is_principal=False, archived=False)
        .order_by('ordre', 'id')
        .first()
    )
    if van is not None:
        return van
    van, _created = EmplacementStock.objects.get_or_create(
        company=company, nom='Camionnette',
        defaults={'is_principal': False, 'ordre': 10})
    return van


def ventiler_stock_livraison(livraison, user):
    """YSTCK5 — à `expedier` : transfère chaque ligne du dépôt de la
    livraison vers l'emplacement van. No-op sûr (renvoie 0) si la livraison
    n'a pas de dépôt source, si son mode est `direct_site` (jamais passé par
    le dépôt — rien à décrémenter), ou si `stock_mouvemente` est déjà posé
    (idempotent). Une ligne sans produit catalogue est ignorée.

    ACHT20 (C-ACHT-018) — EXACTE et ATOMIQUE : une ligne en stock
    insuffisant au dépôt REFUSE l'expédition (`ExpeditionImpossible` nomme
    la ligne : « Stock insuffisant pour B (3 < 4) ») et rien n'est transféré
    (transaction annulée) — l'annulation peut donc contre-transférer
    exactement les lignes."""
    from django.db import transaction
    from .models_livraison import Livraison
    if livraison.stock_mouvemente:
        return 0
    if livraison.mode_acheminement == Livraison.ModeAcheminement.DIRECT_SITE:
        return 0
    if livraison.depot_id is None:
        return 0
    van = _emplacement_van(livraison.company)
    if van is None:
        return 0
    from apps.stock.services import transfer_stock
    transferred = 0
    with transaction.atomic():
        for ligne in livraison.lignes.select_related('produit').all():
            if ligne.produit_id is None or not ligne.quantite:
                continue
            try:
                transfer_stock(
                    company=livraison.company, user=user,
                    produit_id=ligne.produit_id,
                    source_id=livraison.depot_id,
                    destination_id=van.id, quantite=ligne.quantite,
                    note=f'Expédition livraison {livraison.reference}')
            except ValueError as exc:
                dispo = _quantite_emplacement(
                    ligne.produit, livraison.depot_id)
                detail = (f' ({dispo} < {ligne.quantite})'
                          if dispo is not None else f' ({exc})')
                raise ExpeditionImpossible(
                    f'Stock insuffisant pour {ligne.produit.nom}'
                    f'{detail}.') from exc
            transferred += 1
        livraison.stock_mouvemente = True
        livraison.save(update_fields=['stock_mouvemente'])
    return transferred


class ExpeditionImpossible(Exception):
    """ACHT20 — une ligne de livraison ne peut pas être ventilée."""


def _quantite_emplacement(produit, emplacement_id):
    """ACHT20 — quantité d'un produit sur un emplacement (ventilation du
    service stock), ou None si illisible."""
    try:
        from apps.stock.services import stock_breakdown
        for ligne in stock_breakdown(produit):
            if ligne.get('emplacement_id') == emplacement_id:
                return ligne.get('quantite')
    except Exception:  # pragma: no cover - défensif, lecture d'appoint
        logger.warning("installations._quantite_emplacement : exception ignorée", exc_info=True)
        return None
    return 0


def contre_transferer_stock_livraison(livraison, user):
    """YSTCK5 — à `annuler` une livraison déjà ventilée : contre-transfert
    van → dépôt. No-op si jamais ventilée (`stock_mouvemente=False`)."""
    if not livraison.stock_mouvemente:
        return 0
    if livraison.depot_id is None:
        return 0
    van = _emplacement_van(livraison.company)
    if van is None:
        return 0
    from apps.stock.services import transfer_stock
    reversed_count = 0
    for ligne in livraison.lignes.select_related('produit').all():
        if ligne.produit_id is None or not ligne.quantite:
            continue
        try:
            transfer_stock(
                company=livraison.company, user=user,
                produit_id=ligne.produit_id, source_id=van.id,
                destination_id=livraison.depot_id, quantite=ligne.quantite,
                note=f'Annulation livraison {livraison.reference}')
            reversed_count += 1
        except ValueError:
            continue
    livraison.stock_mouvemente = False
    livraison.save(update_fields=['stock_mouvemente'])
    return reversed_count


# ── ZSTK8 — retour / transfert inverse depuis une Livraison validée ────────
# Odoo génère un « return picking » depuis une livraison validée. Les retours
# FOURNISSEUR existent (stock.RetourFournisseur) mais rien ne permettait de
# générer un retour CLIENT depuis une `Livraison` livrée. Le retour ré-
# incrémente le stock du DÉPÔT SOURCE de la livraison (jamais un ajustement
# libre) — plafonné à la quantité réellement livrée.

def generer_retour_livraison(livraison, user, motif=''):
    """ZSTK8 — crée un `RetourLivraison` BROUILLON pré-rempli depuis les
    lignes livrées de la livraison (quantité_livree = quantité de la ligne
    d'origine, quantite_retournee = 0 par défaut, éditable ensuite ≤ livrée).
    Renvoie le retour créé."""
    from .models_retour_livraison import RetourLivraison, RetourLivraisonLigne

    # ACHT21 — rien à retourner quand chaque produit livré est déjà couvert
    # par des retours (brouillon + validés).
    lignes_livrees = list(livraison.lignes.select_related('produit').all())
    if lignes_livrees and not any(
            _reliquat_retour_livraison(livraison, li.produit_id) > 0
            for li in lignes_livrees if li.produit_id):
        raise ValueError('Rien à retourner : la livraison est déjà '
                         'entièrement couverte par des retours.')
    retour = RetourLivraison.objects.create(
        company=livraison.company, livraison=livraison, motif=motif or '',
        created_by=user)
    for ligne in lignes_livrees:
        RetourLivraisonLigne.objects.create(
            retour=retour, produit_id=ligne.produit_id,
            designation=ligne.designation or (
                ligne.produit.nom if ligne.produit_id else ''),
            quantite_livree=ligne.quantite, quantite_retournee=0)
    return retour


def _reliquat_retour_livraison(livraison, produit_id, exclure_ligne_id=None):
    """ACHT21 — Σ livré du produit sur la livraison − Σ des retours
    (brouillon + validés) de ce produit, hors ``exclure_ligne_id`` ; ≥ 0."""
    from django.db.models import Sum
    from .models_retour_livraison import RetourLivraisonLigne

    livre = (livraison.lignes.filter(produit_id=produit_id)
             .aggregate(t=Sum('quantite'))['t']) or 0
    retours = RetourLivraisonLigne.objects.filter(
        retour__livraison=livraison, produit_id=produit_id)
    if exclure_ligne_id is not None:
        retours = retours.exclude(pk=exclure_ligne_id)
    deja = retours.aggregate(t=Sum('quantite_retournee'))['t'] or 0
    return max(0, int(livre) - int(deja))


def quantite_retournable_livraison(ligne):
    """ACHT21 (C-ACHT-019) — LA fonction unique : quantité qu'une ligne de
    retour peut encore porter = cumul livré du produit sur la livraison −
    les AUTRES retours (brouillon + validés) de ce produit. Une ligne sans
    produit catalogue reste plafonnée à sa quantité livrée."""
    if ligne.produit_id is None:
        return ligne.quantite_livree
    return _reliquat_retour_livraison(
        ligne.retour.livraison, ligne.produit_id, exclure_ligne_id=ligne.pk)


def valider_retour_livraison(retour, user):
    """ZSTK8 — valide le retour (idempotent via `stock_applique`). Renvoie le
    nombre de lignes appliquées.

    ACHT21 (C-ACHT-019) — un retour est un TRANSFERT de l'emplacement de
    destination de la livraison (camionnette/site, où l'expédition l'a
    ventilé) vers son dépôt d'origine, JAMAIS une entrée : le stock global
    ne bouge pas. Chaque ligne est plafonnée, sous verrou de la livraison,
    par ``quantite_retournable_livraison`` (cumul livré − autres retours) ;
    une destination qui n'a plus la quantité (consommée par le chantier)
    refuse lisiblement. Lève ValueError (message français) sinon."""
    from django.db import transaction
    from django.utils import timezone
    from apps.stock.services import transfer_stock
    from .models_livraison import Livraison
    from .models_retour_livraison import RetourLivraison

    if retour.statut == RetourLivraison.Statut.VALIDE:
        raise ValueError('Retour déjà validé.')
    livraison = retour.livraison
    if livraison.depot_id is None:
        raise ValueError('Cette livraison n\'a pas de dépôt source.')

    applied = 0
    with transaction.atomic():
        livraison = Livraison.objects.select_for_update().get(
            pk=livraison.pk)
        lignes = list(retour.lignes.select_related('produit').all())
        for ligne in lignes:
            plafond = quantite_retournable_livraison(ligne)
            if ligne.quantite_retournee > plafond:
                raise ValueError(
                    f'Quantité retournée ({ligne.quantite_retournee}) '
                    f'supérieure au reliquat retournable ({plafond}) '
                    f'pour « {ligne.designation or ligne.produit_id} ».')
        a_transferer = [
            li for li in lignes
            if not li.stock_applique and li.produit_id is not None
            and li.quantite_retournee > 0]
        if a_transferer and not livraison.stock_mouvemente:
            raise ValueError(
                'Livraison jamais ventilée depuis le dépôt : aucun '
                'transfert à reprendre.')
        van = _emplacement_van(livraison.company) if a_transferer else None
        for ligne in lignes:
            if ligne not in a_transferer:
                if not ligne.stock_applique:
                    ligne.stock_applique = True
                    ligne.save(update_fields=['stock_applique'])
                continue
            try:
                transfer_stock(
                    company=livraison.company, user=user,
                    produit_id=ligne.produit_id, source_id=van.id,
                    destination_id=livraison.depot_id,
                    quantite=ligne.quantite_retournee,
                    note=f'Retour livraison {livraison.reference}')
            except ValueError as exc:
                nom = ligne.designation or ligne.produit_id
                raise ValueError(
                    f'Retour impossible pour « {nom} » : la destination de '
                    f'la livraison n\'a plus cette quantité ({exc}).'
                ) from exc
            ligne.stock_applique = True
            ligne.save(update_fields=['stock_applique'])
            applied += 1
        retour.statut = RetourLivraison.Statut.VALIDE
        retour.valide_par = user
        retour.valide_le = timezone.now()
        retour.save(update_fields=['statut', 'valide_par', 'valide_le'])
    return applied


# ── ZSTK10 — regroupement de prélèvements en lot (batch transfer) ─────────
# Les pick-lists (FG321) sont générées par chantier ; Odoo permet de grouper
# plusieurs pickings en un « Batch Transfer » qu'un magasinier traite en une
# seule tournée. `LotPrelevement` regroupe des `PickList` du MÊME dépôt.

def _depot_pick_list(pick_list):
    """Emplacement (dépôt) déduit des lignes d'une pick-list : celui du
    premier casier renseigné, ou None si aucune ligne n'a de casier (une
    pick-list sans casier ne contraint aucun dépôt — jamais bloquant)."""
    ligne = pick_list.lignes.filter(bin__isnull=False).select_related(
        'bin').first()
    return ligne.bin.emplacement_id if ligne is not None else None


def creer_lot_prelevement(company, pick_list_ids, user):
    """ZSTK10 — crée un `LotPrelevement` depuis une sélection de pick-lists du
    MÊME dépôt (scopées société). Lève ValueError si les pick-lists visent des
    dépôts différents, ou si la sélection est vide/inconnue. Référence
    anti-collision via `apps.ventes.utils.references` (jamais count()+1)."""
    from .models import PickList, LotPrelevement

    pick_lists = list(PickList.objects.filter(
        company=company, id__in=pick_list_ids or []))
    if not pick_lists:
        raise ValueError('Aucune pick-list valide sélectionnée.')

    depots = {_depot_pick_list(pl) for pl in pick_lists}
    depots.discard(None)
    if len(depots) > 1:
        raise ValueError(
            'Les pick-lists sélectionnées ne partagent pas le même dépôt.')

    def _save(reference):
        lot = LotPrelevement.objects.create(
            company=company, reference=reference, created_by=user)
        lot.pick_lists.set(pick_lists)
        return lot

    return create_with_reference(LotPrelevement, 'LOTP', company, _save)


def lignes_lot_prelevement(lot):
    """ZSTK10 — lignes CONSOLIDÉES de toutes les pick-lists du lot, triées par
    casier (`BinLocation.ordre`, réutilise l'ordonnancement FG321) pour une
    passe unique de magasinier. Renvoie une liste de dicts plats."""
    lignes = []
    for pl in lot.pick_lists.prefetch_related('lignes__produit', 'lignes__bin'):
        for li in pl.lignes.all():
            lignes.append({
                'ligne_id': li.id,
                'pick_list_id': pl.id,
                'pick_list_reference': pl.reference,
                'produit_id': li.produit_id,
                'designation': li.designation,
                'bin_id': li.bin_id,
                'bin_code': li.bin.code if li.bin_id else None,
                'ordre': li.bin.ordre if li.bin_id else 999999,
                'quantite_demandee': li.quantite_demandee,
                'quantite_prelevee': li.quantite_prelevee,
                'preleve': li.preleve,
            })
    lignes.sort(key=lambda entry: (entry['ordre'], entry['ligne_id']))
    return lignes


def cocher_ligne_lot(lot, ligne_id, quantite_prelevee=None):
    """ZSTK10 — coche une ligne du lot : propage à la `PickListLigne` source
    (même modèle, jamais dupliqué). Lève ValueError si la ligne n'appartient
    à aucune pick-list du lot. Renvoie la ligne mise à jour."""
    from .models import PickListLigne

    ligne = PickListLigne.objects.filter(
        id=ligne_id, pick_list__in=lot.pick_lists.all()).first()
    if ligne is None:
        raise ValueError('Ligne introuvable dans ce lot.')
    ligne.preleve = True
    if quantite_prelevee is not None:
        ligne.quantite_prelevee = quantite_prelevee
    elif not ligne.quantite_prelevee:
        ligne.quantite_prelevee = ligne.quantite_demandee
    ligne.save(update_fields=['preleve', 'quantite_prelevee'])
    return ligne


def cloturer_lot_prelevement(lot):
    """ZSTK10 — clôture le lot (statut TERMINE) UNIQUEMENT si TOUTES ses
    pick-lists sont soldées (statut `PickList.Statut.TERMINE`). Lève
    ValueError sinon (message français). Idempotent."""
    from .models import PickList, LotPrelevement

    non_soldees = lot.pick_lists.exclude(statut=PickList.Statut.TERMINE)
    if non_soldees.exists():
        raise ValueError(
            "Le lot ne peut être clôturé : des pick-lists ne sont pas "
            'encore soldées.')
    lot.statut = LotPrelevement.Statut.TERMINE
    lot.save(update_fields=['statut', 'date_modification'])
    return lot


# ── ZFSM3 — Interventions récurrentes autonomes (sans contrat) ──────────────
def _prochaine_echeance_intervention(echeance, regle, intervalle, jour_ancrage=None):
    """ZFSM3 — avance `echeance` d'un pas de la règle. Même patron que
    `apps.gestion_projet.services._prochaine_echeance_suivante` (mensuelle
    clampée en fin de mois), étendu trimestrielle/semestrielle/annuelle en
    multiples de mois."""
    from .models import RecurrenceIntervention
    import calendar
    from datetime import timedelta as _timedelta

    pas_mois = {
        RecurrenceIntervention.Regle.MENSUELLE: 1,
        RecurrenceIntervention.Regle.TRIMESTRIELLE: 3,
        RecurrenceIntervention.Regle.SEMESTRIELLE: 6,
        RecurrenceIntervention.Regle.ANNUELLE: 12,
    }
    mois_pas = pas_mois.get(regle)
    if mois_pas is None:
        # Repli défensif (règle inconnue) : pas hebdomadaire — ne devrait
        # jamais se produire avec les choix fermés du modèle.
        return echeance + _timedelta(weeks=intervalle)
    mois_total = echeance.month - 1 + mois_pas * intervalle
    annee = echeance.year + mois_total // 12
    mois = mois_total % 12 + 1
    dernier_jour = calendar.monthrange(annee, mois)[1]
    jour = min(jour_ancrage or echeance.day, dernier_jour)  # ACEL46 — ancrage gardé
    return echeance.replace(year=annee, month=mois, day=jour)


def generer_interventions_recurrentes(company, *, aujourd_hui=None):
    """ZFSM3 — génère la PROCHAINE `Intervention` de chaque récurrence ACTIVE
    à échéance (prestation périodique SANS contrat : nettoyage trimestriel,
    contrôle semestriel…). IDEMPOTENT : `prochaine_echeance` avance
    immédiatement après chaque création, donc un re-run le même jour ne crée
    JAMAIS deux occurrences pour la même échéance. Respecte `date_fin` et
    `nb_occurrences` (désactive la récurrence une fois atteinte). Renvoie la
    liste des `Intervention` créées.

    Pattern FG1/XPRJ13 (`apps.gestion_projet.services.
    generer_taches_recurrentes`) — même forme, adaptée au domaine chantier."""
    from datetime import date as _date

    from django.db import transaction

    from .models import Intervention, RecurrenceIntervention

    if aujourd_hui is None:
        aujourd_hui = _date.today()

    crees = []
    with transaction.atomic():
        recurrences = RecurrenceIntervention.objects.select_for_update().filter(
            company=company, actif=True, prochaine_echeance__lte=aujourd_hui)
        for rec in recurrences:
            # Rattrape TOUTES les échéances passées (ex. planificateur arrêté
            # un moment) : une intervention par échéance, jamais deux pour la
            # même échéance (avance systématique avant l'itération suivante).
            while rec.actif and rec.prochaine_echeance <= aujourd_hui:
                if rec.date_fin is not None \
                        and rec.prochaine_echeance > rec.date_fin:
                    rec.actif = False
                    rec.save(update_fields=['actif'])
                    break
                if rec.nb_occurrences is not None \
                        and rec.nb_generees >= rec.nb_occurrences:
                    rec.actif = False
                    rec.save(update_fields=['actif'])
                    break
                if rec.installation.annule:
                    # YSERV6 — un chantier annulé n'engendre plus de nouvelle
                    # occurrence (comportement cohérent avec la garde de
                    # création manuelle d'intervention).
                    rec.actif = False
                    rec.save(update_fields=['actif'])
                    break

                interv = Intervention.objects.create(
                    company=rec.company,
                    installation=rec.installation,
                    type_intervention=rec.type_intervention,
                    technicien=rec.technicien_defaut,
                    date_prevue=rec.prochaine_echeance,
                )
                crees.append(interv)

                rec.nb_generees += 1
                rec.prochaine_echeance = _prochaine_echeance_intervention(
                    rec.prochaine_echeance, rec.regle, rec.intervalle, rec.jour_ancrage)
                if rec.date_fin is not None \
                        and rec.prochaine_echeance > rec.date_fin:
                    rec.actif = False
                if rec.nb_occurrences is not None \
                        and rec.nb_generees >= rec.nb_occurrences:
                    rec.actif = False
                rec.save(update_fields=[
                    'nb_generees', 'prochaine_echeance', 'actif'])
    return crees


# ─────────────────────────────────────────────────────────────────────────────
# XSTK20 — Réappro kanban deux-bacs par scan de carte.
# ─────────────────────────────────────────────────────────────────────────────

def demande_transfert_depuis_kanban(
        *, company, user, produit_id, emplacement_destination_id,
        quantite=None):
    """XSTK20 — Le scan d'une carte kanban (bac vide côté `emplacement_
    destination_id`) crée une DemandeTransfert préremplie depuis le DÉPÔT
    PRINCIPAL avec la quantité de recomplètement configurée sur la carte.

    IDEMPOTENT : si une demande NON TERMINALE (demandé/approuvé) existe déjà
    pour le même couple (produit, destination), elle est renvoyée SANS
    doublon (`created=False`). `quantite` : si non fournie, reprend le
    `StockEmplacement.seuil_max` (FG62) de cet emplacement pour ce produit ;
    à défaut, 1 (repli sûr — mieux qu'une demande à 0).

    Cross-app : `stock.EmplacementStock` / `stock.Produit` /
    `stock.StockEmplacement` lus via `apps.stock.selectors` uniquement —
    jamais leurs models importés ici."""
    from apps.stock.selectors import (
        emplacement_principal_scoped, get_emplacement_scoped,
        get_produit_scoped, seuil_max_emplacement,
    )

    produit = get_produit_scoped(company, produit_id)
    if produit is None:
        raise ValueError('Produit introuvable pour cette société.')
    destination = get_emplacement_scoped(company, emplacement_destination_id)
    if destination is None:
        raise ValueError('Emplacement introuvable pour cette société.')
    if destination.is_principal:
        raise ValueError(
            'Le dépôt principal ne peut pas être la destination d’un '
            'réappro kanban.')
    source = emplacement_principal_scoped(company)
    if source is None:
        raise ValueError(
            'Aucun dépôt principal configuré pour cette société.')

    existante = DemandeTransfert.objects.filter(
        company=company, produit_id=produit.id, source_id=source.id,
        destination_id=destination.id,
        statut__in=[DemandeTransfert.Statut.DEMANDE,
                    DemandeTransfert.Statut.APPROUVE],
    ).order_by('-date_creation').first()
    if existante is not None:
        return existante, False

    if quantite is None:
        quantite = seuil_max_emplacement(company, produit.id, destination.id)
    if not quantite or quantite <= 0:
        quantite = 1

    def _save(reference):
        return DemandeTransfert.objects.create(
            company=company, reference=reference, produit=produit,
            source=source, destination=destination, quantite=quantite,
            motif='Carte kanban scannée (bac vide) — réappro deux-bacs.',
            created_by=user)

    demande = create_with_reference(DemandeTransfert, 'DTR', company, _save)
    return demande, True


# ─────────────────────────────────────────────────────────────────────────────
# XMFG18 — Révisions de nomenclature + duplication (kits de pré-assemblage).
# ─────────────────────────────────────────────────────────────────────────────

def _composition_snapshot_kit(kit):
    """XMFG18 — sérialise la composition courante d'un kit de pré-assemblage
    en liste JSON-compatible. Aucun prix dans le snapshot."""
    out = []
    for c in kit.composants.select_related('produit').order_by('id'):
        out.append({
            'produit_id': c.produit_id,
            'designation': c.designation or (
                c.produit.nom if c.produit_id else ''),
            'quantite': c.quantite,
            'taux_perte_pct': str(c.taux_perte_pct),
        })
    return out


def snapshot_revision_kit(kit, user=None):
    """XMFG18 — crée une révision (snapshot JSON) de la composition COURANTE
    du kit de pré-assemblage si elle diffère de la dernière révision.
    Renvoie (revision, created). Idempotent — pas de doublon si la
    composition n'a pas changé."""
    from .models import RevisionKit
    composition = _composition_snapshot_kit(kit)
    derniere = kit.revisions.order_by('-numero').first()
    if derniere is not None and derniere.composition == composition:
        return derniere, False
    numero = (derniere.numero + 1) if derniere is not None else 1
    revision = RevisionKit.objects.create(
        company=kit.company, kit=kit, numero=numero,
        composition=composition, user=user)
    return revision, True


def composition_kit_au(kit, date_limite):
    """XMFG18 — « composition au JJ/MM/AAAA » : la dernière révision créée à
    la date donnée incluse. None si aucune révision à cette date."""
    return (kit.revisions
            .filter(date_creation__date__lte=date_limite)
            .order_by('-numero')
            .first())


def dupliquer_kit(kit, user=None, facteur_echelle=None):
    """XMFG18 — duplique un kit de pré-assemblage : en-tête copié
    (« <nom> (copie) », référence interne vidée), composants copiés avec
    facteur d'échelle optionnel sur les quantités (entier — arrondi propre
    ROUND_HALF_UP, jamais 0 pour un composant non nul). La copie reçoit sa
    révision n°1."""
    from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
    from .models import Kit, KitComposant

    facteur = None
    if facteur_echelle is not None:
        try:
            facteur = Decimal(str(facteur_echelle))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Facteur d'échelle invalide.")
        if not facteur.is_finite() or facteur <= 0:  # NaN : 400, jamais 500
            raise ValueError("Le facteur d'échelle doit être positif.")

    copie = Kit.objects.create(
        company=kit.company,
        nom=f'{kit.nom[:247]} (copie)',  # nom <= 255 (sinon DataError 500)
        reference_interne=None,
        produit_compose=kit.produit_compose,
        active=kit.active,
        note=kit.note,
        created_by=user)
    for c in kit.composants.all():
        quantite = c.quantite or 0
        if facteur is not None and quantite:
            quantite = int(
                (Decimal(quantite) * facteur).to_integral_value(
                    rounding=ROUND_HALF_UP))
            quantite = max(quantite, 1)
        KitComposant.objects.create(
            kit=copie, produit_id=c.produit_id, designation=c.designation,
            quantite=quantite, taux_perte_pct=c.taux_perte_pct)
    snapshot_revision_kit(copie, user=user)
    return copie


# ─────────────────────────────────────────────────────────────────────────────
# XMFG19 — Remplacement de masse d'un composant (kits de pré-assemblage).
# ─────────────────────────────────────────────────────────────────────────────

def remplacer_composant_kits(company, *, produit_ancien_id, produit_nouveau_id,
                             ratio=None, user=None):
    """XMFG19 — remplace `produit_ancien` par `produit_nouveau` dans TOUTES
    les nomenclatures de kits de pré-assemblage de la société, avec ratio de
    quantité optionnel (arrondi entier ROUND_HALF_UP, jamais 0 pour une ligne
    non nulle). Chaque kit modifié reçoit sa révision XMFG18. Renvoie la
    liste des kits modifiés [{kit_id, kit_nom, quantite_avant,
    quantite_apres}]. L'appelant (stock) enveloppe le tout dans UNE
    transaction atomique — pas de transaction ici."""
    from decimal import Decimal, ROUND_HALF_UP
    from .models import KitComposant

    modifies = []
    kits_touches = {}
    lignes = (KitComposant.objects
              .filter(kit__company=company, produit_id=produit_ancien_id)
              .select_related('kit')
              .order_by('kit__nom', 'id'))
    for c in lignes:
        quantite_avant = c.quantite
        quantite = c.quantite or 0
        if ratio is not None and quantite:
            quantite = int(
                (Decimal(quantite) * Decimal(str(ratio))).to_integral_value(
                    rounding=ROUND_HALF_UP))
            quantite = max(quantite, 1)
        c.produit_id = produit_nouveau_id
        c.quantite = quantite
        c.save(update_fields=['produit', 'quantite'])
        kits_touches[c.kit_id] = c.kit
        modifies.append({
            'kit_id': c.kit_id,
            'kit_nom': c.kit.nom,
            'quantite_avant': quantite_avant,
            'quantite_apres': quantite,
        })
    for kit in kits_touches.values():
        snapshot_revision_kit(kit, user=user)
    return modifies


# ══════════════════════════════════════════════════════════════════════════
# NTP2P2 — Plan d'approbation générique des demandes d'achat (FG310)
# ══════════════════════════════════════════════════════════════════════════
# Patron repris de ``contrats.services.lancer_workflow_approbation`` (règle par
# seuil → N étapes séquentielles) SANS import cross-app : les modèles vivent
# dans CETTE app (``models_approbation_achat``). Opt-in total : sans règle
# active couvrant le montant, aucune étape n'est créée et le cycle FG310
# historique (soumettre → approuver) reste byte-identique.


class ApprobationAchatError(Exception):
    """Règle métier d'approbation d'achat violée (mappée en 400 par la vue)."""


def resoudre_regle_approbation_achat(demande):
    """Renvoie la règle ACTIVE la plus spécifique couvrant cette demande.

    Arbitrage (identique au patron ``contrats``) : priorité décroissante, puis
    périmètre le plus ciblé (chantier/programme), puis intervalle de montant le
    plus étroit, puis id. Renvoie ``None`` si aucune règle ne couvre — c'est le
    cas historique (approbation directe, comportement inchangé).
    """
    from .models import RegleApprobationAchat

    montant = demande.montant_estime
    candidates = [
        regle for regle in RegleApprobationAchat.objects.filter(
            company=demande.company, actif=True)
        if regle.couvre(montant, chantier_id=demande.chantier_id,
                        programme_id=demande.programme_id)
    ]
    if not candidates:
        return None
    candidates.sort(
        key=lambda r: (-r.priorite, -r.specificite(),
                       r.largeur_intervalle(), r.id))
    return candidates[0]


def workflow_approbation_achat_actif(demande):
    """True si la demande a au moins une étape encore ``en_attente``."""
    from .models import EtapeApprobationAchat
    return demande.etapes_approbation.filter(
        statut=EtapeApprobationAchat.Statut.EN_ATTENTE).exists()


def lancer_workflow_approbation_achat(demande, *, regle=None):
    """Instancie les étapes d'approbation d'une demande SOUMISE.

    Renvoie la liste des étapes créées (vide si aucune règle ne couvre la
    demande — comportement historique). Idempotent : ne recrée rien tant qu'un
    workflow est encore en cours sur la demande.
    """
    from .models import EtapeApprobationAchat

    if workflow_approbation_achat_actif(demande):
        return list(demande.etapes_approbation.filter(
            statut=EtapeApprobationAchat.Statut.EN_ATTENTE))
    regle = regle or resoudre_regle_approbation_achat(demande)
    if regle is None:
        return []
    nombre = max(1, int(regle.nombre_approbateurs or 1))
    etapes = [
        EtapeApprobationAchat(
            company=demande.company,
            demande=demande,
            regle=regle,
            niveau=rang,
            niveau_approbation=regle.niveau_approbation,
            statut=EtapeApprobationAchat.Statut.EN_ATTENTE,
        )
        for rang in range(1, nombre + 1)
    ]
    return EtapeApprobationAchat.objects.bulk_create(etapes)


def prochaine_etape_approbation_achat(demande):
    """Première étape ``en_attente`` de la demande (ordre séquentiel), ou None."""
    from .models import EtapeApprobationAchat
    return demande.etapes_approbation.filter(
        statut=EtapeApprobationAchat.Statut.EN_ATTENTE
    ).order_by('niveau', 'id').first()


def verifier_separation_taches_achat(demande, approbateur):
    """NTP2P37 — SoD : le demandeur ne peut pas approuver sa propre demande.

    Contrôle SERVEUR (jamais un simple masquage d'écran), activé par
    ``stock.AchatsParametres.sod_stricte`` — défaut ``False`` pour ne pas
    casser les petites structures à un seul décideur. Lecture cross-app via
    ``stock.selectors`` uniquement. AAPV32 — prend la DEMANDE (les étapes
    passent ``etape.demande``) : décision directe et boîte comprises.
    """
    if approbateur is None or not getattr(approbateur, 'pk', None):
        return
    createur_id = getattr(demande, 'created_by_id', None)
    if createur_id is None or createur_id != approbateur.pk:
        return
    from apps.stock.selectors import sod_stricte_active
    if sod_stricte_active(demande.company):
        raise ApprobationAchatError(
            "Séparation des tâches : le créateur d'une demande d'achat ne "
            'peut pas la décider lui-même.')


def _decider_etape_approbation_achat(etape, *, statut_cible, approbateur,
                                     commentaire=''):
    """Décide UNE étape en respectant l'ordre séquentiel.

    CHT4 — verrou anti-course : l'étape est RELUE sous ``select_for_update()``
    à l'intérieur de la transaction, AVANT la garde EN_ATTENTE, pour que deux
    décisions concurrentes sur la même étape ne puissent jamais toutes les
    deux la franchir (patron ``tests_aud320_comptage_verrou.py``).
    """
    from django.db import transaction
    from django.utils import timezone
    from .models import EtapeApprobationAchat

    with transaction.atomic():
        etape = EtapeApprobationAchat.objects.select_for_update().get(
            pk=etape.pk)
        if etape.statut != EtapeApprobationAchat.Statut.EN_ATTENTE:
            raise ApprobationAchatError('Cette étape a déjà été décidée.')
        attendue = prochaine_etape_approbation_achat(etape.demande)
        if attendue is not None and attendue.pk != etape.pk:
            raise ApprobationAchatError(
                "Les étapes se décident dans l'ordre : l'étape "
                f'{attendue.niveau} est encore en attente.')
        verifier_separation_taches_achat(etape.demande, approbateur)
        _verifier_palier_etape_achat(etape, approbateur)
        etape.statut = statut_cible
        etape.approbateur = approbateur
        etape.decision_le = timezone.now()
        etape.commentaire = (commentaire or '').strip()
        etape.save(update_fields=['statut', 'approbateur', 'decision_le',
                                  'commentaire', 'updated_at'])
    return etape


def _verifier_palier_etape_achat(etape, approbateur):
    """AAPV33 — palier ``niveau_approbation`` de l'étape (responsable ⇒
    responsable ou admin ; administrateur/direction ⇒ admin) et approbateurs
    DISTINCTS d'une étape à l'autre de la même demande."""
    if approbateur is None or approbateur.is_superuser:
        return
    niveau = etape.niveau_approbation or 'responsable'
    admis = (approbateur.is_admin_role if niveau != 'responsable'
             else (approbateur.is_responsable or approbateur.is_admin_role))
    if not admis:
        raise ApprobationAchatError(
            f'Étape réservée au palier {etape.get_niveau_approbation_display()}.')
    if etape.demande.etapes_approbation.filter(
            statut=type(etape).Statut.APPROUVE, approbateur=approbateur
    ).exclude(pk=etape.pk).exists():
        raise ApprobationAchatError(
            'Vous avez déjà approuvé une étape de cette demande.')


def _notifier_prochaine_etape_approbation_achat(demande):
    """NTP2P45 — notifie IMMÉDIATEMENT (jamais d'attente du prochain cycle
    beat) les responsables/admins quand une NOUVELLE étape d'approbation
    devient active, après décision de la précédente.

    ``EtapeApprobationAchat`` est instanciée en bloc via ``bulk_create``
    (aucun signal ``post_save`` ne se déclenche — cf.
    ``apps.notifications.signals``, docstring de tête) : l'étape 1 est déjà
    couverte par la notification SOUMISE existante (VX99,
    ``demande_achat_post_save``, posée dans la MÊME requête que la
    soumission). Le trou réel — jusqu'ici totalement silencieux — est
    l'étape 2..N : rien ne notifiait le passage à l'étape suivante après
    l'approbation de la précédente. Best-effort, jamais bloquant."""
    try:
        etape = prochaine_etape_approbation_achat(demande)
        if etape is None or etape.niveau <= 1:
            return
        from apps.notifications.types_evenements import EventType
        from apps.notifications.services import (
            notify_many, resolve_recipients, resolve_recipients_reason,
        )
        recipients = resolve_recipients(
            demande.company, EventType.APPROVAL_REQUESTED)
        reason = resolve_recipients_reason(
            demande.company, EventType.APPROVAL_REQUESTED)
        # ACHT16 — le montant (estimation d'achat) n'est écrit que si TOUS
        # les destinataires voient les prix d'achat (`prix_achat_voir`).
        recipients = list(recipients)
        montant_ligne = (
            f'Montant estimé : {demande.montant_estime} DH.\n'
            if all(getattr(u, 'can_view_buy_prices', False)
                   for u in recipients) else '')
        notify_many(
            recipients, EventType.APPROVAL_REQUESTED,
            title=(f'Étape {etape.niveau} à approuver — réquisition '
                   f'{demande.reference}'),
            body=(f'La réquisition {demande.reference} attend votre '
                  f'approbation (étape {etape.niveau}).\n'
                  f'{montant_ligne}'
                  f'Objet : {demande.objet}'),
            link='/approbations?source=installations',
            company=demande.company, reason=reason)
    except Exception:  # jamais bloquant
        import logging
        logging.getLogger(__name__).warning(
            'NTP2P45: notification étape suivante échouée (demande %s)',
            getattr(demande, 'pk', '?'), exc_info=True)


def approuver_etape_achat(etape, *, approbateur, commentaire=''):
    """Approuve une étape ; bascule la demande ``approuvee`` à la dernière.

    CHT4 — décision de l'étape + transition de la demande sont ATOMIQUES
    (tout-ou-rien) : un échec de la transition annule aussi la décision.
    """
    from django.db import transaction
    from django.utils import timezone

    from core.documents import TransitionRefusee

    from .models import DemandeAchat, EtapeApprobationAchat

    approuvee_maintenant = False
    with transaction.atomic():
        etape = _decider_etape_approbation_achat(
            etape, statut_cible=EtapeApprobationAchat.Statut.APPROUVE,
            approbateur=approbateur, commentaire=commentaire)
        demande = etape.demande
        if not workflow_approbation_achat_actif(demande):
            # AUD819 — transition GARDÉE par la table TRANSITIONS + événement bus.
            try:
                appliquer_statut_document(
                    demande, DemandeAchat.Statut.APPROUVEE, user=approbateur,
                    champs={'approuvee_par': approbateur,
                            'date_decision': timezone.now(),
                            'motif_refus': None})
            except TransitionRefusee as exc:
                raise ApprobationAchatError(str(exc))
            approuvee_maintenant = True
        else:
            # NTP2P45 — la demande reste en attente : notifie IMMÉDIATEMENT
            # l'étape suivante devenue active (cf. docstring de
            # ``_notifier_prochaine_etape_approbation_achat``).
            _notifier_prochaine_etape_approbation_achat(demande)
    # NTP2P38 — émis APRÈS la transaction, et seulement si CETTE étape était la
    # dernière : un abonné ne doit jamais voir une approbation qu'un rollback
    # aurait finalement annulée, ni une étape intermédiaire prise pour une
    # décision finale.
    if approuvee_maintenant:
        emettre_demande_achat_approuvee(demande, user=approbateur)
    return etape


def rejeter_etape_achat(etape, *, approbateur, commentaire=''):
    """Rejette une étape : la demande bascule ``refusee`` immédiatement et les
    étapes restantes sont annulées (rejetées sans approbateur).

    CHT4 — tout-ou-rien : si la transition de la demande échoue, la décision
    de l'étape est annulée (l'étape reste EN_ATTENTE).
    """
    from django.db import transaction
    from django.utils import timezone

    from core.documents import TransitionRefusee

    from .models import DemandeAchat, EtapeApprobationAchat

    with transaction.atomic():
        etape = _decider_etape_approbation_achat(
            etape, statut_cible=EtapeApprobationAchat.Statut.REJETE,
            approbateur=approbateur, commentaire=commentaire)
        demande = etape.demande
        demande.etapes_approbation.filter(
            statut=EtapeApprobationAchat.Statut.EN_ATTENTE
        ).update(statut=EtapeApprobationAchat.Statut.REJETE,
                 decision_le=timezone.now())
        # AUD819 — transition GARDÉE par la table TRANSITIONS + événement bus.
        try:
            appliquer_statut_document(
                demande, DemandeAchat.Statut.REFUSEE, user=approbateur,
                champs={'approuvee_par': approbateur,
                        'date_decision': timezone.now(),
                        'motif_refus': (commentaire or '').strip() or None})
        except TransitionRefusee as exc:
            raise ApprobationAchatError(str(exc))
    return etape


# ══════════════════════════════════════════════════════════════════════════
# NTP2P4 — Contrôle budgétaire (société) à la soumission
# ══════════════════════════════════════════════════════════════════════════
# Cross-app STRICT : le budget est lu via ``stock.selectors`` et l'engagement
# écrit via ``stock.services``. Aucun import de ``models`` d'une autre app.
#
# SOLMVP12 (20/09/2026) — l'enveloppe n'est plus distinguée par département
# (le module RH a été détaché de ``stock`` ; SOLMVP13 a sorti ``rh`` du MVP
# solaire) : une SEULE enveloppe par société et par période. Le contrôle ne
# résout donc plus de département pour le demandeur — il engage directement
# sur le budget de la société.


class BudgetAchatError(Exception):
    """Budget de la société dépassé à la soumission (mappé en 400)."""


def controler_budget_demande_achat(demande, *, regle=None):
    """NTP2P4 — engage le budget de la société de la demande, ou refuse.

    No-op total quand le contrôle est désactivé (défaut) ou qu'aucun budget
    n'est configuré pour la société : la soumission reste ce qu'elle était.
    Une ``RegleApprobationAchat`` avec ``autorise_depassement_budget`` (NTP2P2)
    laisse passer le dépassement — la dérogation est alors tranchée par les
    étapes d'approbation, pas par un blocage muet.
    """
    from apps.stock import selectors as stock_selectors
    from apps.stock import services as stock_services

    company = demande.company
    if not stock_selectors.budget_departement_actif(company):
        return None
    regle = regle if regle is not None else resoudre_regle_approbation_achat(
        demande)
    autoriser = bool(regle and regle.autorise_depassement_budget)
    try:
        return stock_services.engager_budget(
            company, montant=demande.montant_estime,
            periode=getattr(demande, 'date_besoin', None),
            demande_achat_id=demande.pk,
            autoriser_depassement=autoriser,
            note=f'Demande {demande.reference}')
    except stock_services.BudgetDepasseError as exc:
        raise BudgetAchatError(
            'Budget départemental dépassé : il reste '
            f'{exc.restant} MAD, il manque {exc.manquant} MAD. '
            "Une règle d'approbation autorisant le dépassement est requise."
        ) from exc


def liberer_budget_demande_achat(demande):
    """NTP2P4 — rend l'enveloppe engagée (demande refusée/annulée)."""
    from apps.stock import services as stock_services
    return stock_services.liberer_engagements_demande(
        demande.company, demande.pk)


def consommer_budget_demande_achat(demande, bon_commande_id=None):
    """NTP2P4 — l'engagement devient RÉALISÉ (le BCF est émis)."""
    from apps.stock import services as stock_services
    return stock_services.consommer_engagements_demande(
        demande.company, demande.pk, bon_commande_id=bon_commande_id)


# ── CHT17 — Camion en maintenance = indisponible au planning ────────────────
# `flotte.changer_statut_vehicule` ignorait totalement le planning terrain :
# un camion passé en MAINTENANCE restait « disponible » pour
# `selectors.ressource_indisponible` (FG299-303) — rien n'empêchait de
# programmer une intervention dessus. Câblé en MIROIR du précédent
# `ventes/views/bon_commande.py` → `installations.services` (import
# fonction-local depuis l'appelant, cross-app par service).

_MOTIF_SYNC_MAINTENANCE = 'sync-auto-maintenance'


def sync_indisponibilite_maintenance(company, emplacement_stock_id,
                                     en_maintenance, user=None):
    """CHT17 — synchronise l'indisponibilité planning d'une camionnette avec
    son statut de maintenance (appelée depuis
    ``flotte.services.changer_statut_vehicule``, seulement sur les
    transitions ↔MAINTENANCE).

    Entrée en maintenance : crée UNE ``IndisponibiliteRessource`` (ARRET,
    marqueur ``motif='sync-auto-maintenance'``, un an de fenêtre) — SEULEMENT
    si aucune n'est déjà ouverte pour ce marqueur (idempotent, jamais de
    doublon). Sortie de maintenance : ramène ``date_fin`` à aujourd'hui SUR
    LES INDISPONIBILITÉS PORTANT CE MARQUEUR UNIQUEMENT — une indisponibilité
    saisie à la main (congé/formation/arrêt réel) n'est JAMAIS touchée.

    No-op si la société ou l'emplacement de stock (camionnette) sont
    inconnus. Le planning (FG299-303) lit déjà ``selectors.
    ressource_indisponible`` : zéro changement côté sélecteurs."""
    from datetime import timedelta

    from django.utils import timezone

    from .models import IndisponibiliteRessource

    if company is None or not emplacement_stock_id:
        return
    today = timezone.localdate()
    marquees = IndisponibiliteRessource.objects.filter(
        company=company, camionnette_id=emplacement_stock_id,
        motif=_MOTIF_SYNC_MAINTENANCE)
    if en_maintenance:
        if not marquees.filter(date_fin__gte=today).exists():
            IndisponibiliteRessource.objects.create(
                company=company, camionnette_id=emplacement_stock_id,
                type_indispo=IndisponibiliteRessource.Type.ARRET,
                motif=_MOTIF_SYNC_MAINTENANCE, date_debut=today,
                date_fin=today + timedelta(days=365), created_by=user)
    else:
        marquees.filter(date_fin__gte=today).update(date_fin=today)


# ── AGR609 — recette POMPAGE : la mesure face à la promesse du devis ────────

#: Clés de la promesse FIGÉE dans la fiche (contrat ``recette_pompage.json``,
#: ``comparaison.promesse``).
PROMESSE_POMPAGE_CLES = ('debit_hmt_m3h', 'hmt_m', 'm3_jour',
                         'heures_pompage', 'devis_reference', 'figee_le')

#: La formule, affichée en note à côté de l'écart (jamais une autre).
NOTE_FORMULE_ECART = (
    "Écart = (débit mesuré − débit promis) ÷ débit promis × 100. "
    "L'irradiance est affichée à côté : aucune correction n'est calculée.")


def figer_promesse_recette(recette):
    """AGR609 (a) — FIGE la promesse du devis dans la fiche, à la PREMIÈRE
    écriture, puis ne la relit plus jamais : une V2 du devis ne réécrit pas
    une recette. Lue via ``ventes.selectors.promesse_pompage_devis`` (devis
    du chantier, scopé société). Chantier sans devis ⇒ rien de figé (motif
    servi par la comparaison). Rend la promesse (dict, éventuellement vide).
    """
    if recette.promesse:
        return recette.promesse
    installation = recette.installation
    if not installation.devis_id:
        return {}
    from django.utils import timezone

    from apps.ventes.selectors import promesse_pompage_devis
    promesse = promesse_pompage_devis(installation.devis_id,
                                      installation.company)
    if promesse is None:
        return {}
    figee = {cle: promesse.get(cle) for cle in PROMESSE_POMPAGE_CLES}
    figee['figee_le'] = timezone.localdate().isoformat()
    recette.promesse = figee
    recette.save(update_fields=['promesse'])
    return figee


def _pompe_de_la_nomenclature(installation):
    """La pompe de la nomenclature GELÉE du chantier (``Installation.bom``),
    forme catalogue ``stock.selectors.produits_pompage`` — ou ``None``."""
    ids = [ligne.get('produit_id') for ligne in (installation.bom or [])
           if isinstance(ligne, dict) and ligne.get('produit_id')]
    if not ids:
        return None
    from apps.stock.selectors import produits_pompage
    par_id = {p['id']: p for p in produits_pompage(installation.company)
              if p.get('role_pompage') == 'pompe'}
    for produit_id in ids:
        if produit_id in par_id:
            return par_id[produit_id]
    return None


def _seuil_ecart_societe(company):
    if company is None:
        return None
    from apps.parametres.models import CompanyProfile
    seuil = (CompanyProfile.objects.filter(company=company)
             .values_list('recette_pompage_ecart_max_pct', flat=True)
             .first())
    return float(seuil) if seuil is not None else None


def _nombre(valeur):
    if valeur is None or isinstance(valeur, bool):
        return None
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def comparer_recette_pompage(recette):
    """AGR609 — le bloc ``comparaison`` du contrat ``recette_pompage.json``.

    * ``promesse`` : la copie FIGÉE (:func:`figer_promesse_recette`) — jamais
      relue en direct ;
    * ``debit_attendu_a_hmt_mesuree_m3h`` : la courbe de la pompe de la
      nomenclature gelée lue à la HMT MESURÉE par LA fonction serveur du
      moteur agricole (``core.pompage.hydraulique.debit_a_hmt``, AGR109) —
      jamais une 3e implémentation ; pompe sans courbe ⇒ null + motif ;
    * ``ecart_debit_pct`` = (débit mesuré − débit promis) ÷ débit promis ×
      100 (formule servie dans ``note_formule``) ; promesse absente ⇒ omis
      avec le motif « le devis ne porte pas de débit promis » ;
    * ``seuil_ecart_pct`` = réglage SOCIÉTÉ (AGR606), sans défaut : non saisi
      ⇒ ``hors_seuil`` null, aucun verdict ; au-delà ⇒ ``commentaire_requis``.

    Aucune correction d'irradiance (pas de formule sourcée) : l'irradiance
    reste affichée dans la fiche. Lecture seule, aucun statut touché.
    """
    promesse_stockee = recette.promesse or {}
    promesse = {cle: promesse_stockee.get(cle)
                for cle in PROMESSE_POMPAGE_CLES}
    omissions = []
    hmt = _nombre(recette.hmt_mesuree_m)
    mesure = _nombre(recette.debit_mesure_m3h)

    attendu = None
    pompe = _pompe_de_la_nomenclature(recette.installation)
    if pompe is None:
        omissions.append({
            'cle': 'debit_attendu_a_hmt_mesuree_m3h',
            'motif': "aucune pompe dans la nomenclature gelée du chantier : "
                     "débit attendu non calculable"})
    elif not (pompe.get('courbe_pompe') or {}).get('debits_m3h'):
        omissions.append({
            'cle': 'debit_attendu_a_hmt_mesuree_m3h',
            'motif': "pompe sans courbe constructeur : débit attendu non "
                     "calculable"})
    elif hmt is None:
        omissions.append({
            'cle': 'debit_attendu_a_hmt_mesuree_m3h',
            'motif': "HMT mesurée non saisie : débit attendu non "
                     "calculable"})
    else:
        from core.pompage.hydraulique import debit_a_hmt
        brut = debit_a_hmt(pompe['courbe_pompe'], hmt)
        attendu = round(brut, 1) if brut is not None else None
        if attendu is None:
            omissions.append({
                'cle': 'debit_attendu_a_hmt_mesuree_m3h',
                'motif': "HMT mesurée hors de la courbe de la pompe"})

    promis = _nombre(promesse.get('debit_hmt_m3h'))
    ecart = None
    if not promesse_stockee:
        omissions.append({
            'cle': 'promesse',
            'motif': "promesse du devis non encore figée dans la fiche"})
    if promis is None or promis <= 0:
        omissions.append({
            'cle': 'ecart_debit_pct',
            'motif': "le devis ne porte pas de débit promis"})
    elif mesure is None:
        omissions.append({
            'cle': 'ecart_debit_pct',
            'motif': "débit mesuré non saisi : écart non calculable"})
    else:
        ecart = round((mesure - promis) / promis * 100.0, 1)

    seuil = _seuil_ecart_societe(recette.company
                                 or recette.installation.company)
    hors_seuil = None
    if seuil is None:
        omissions.append({
            'cle': 'hors_seuil',
            'motif': "seuil d'écart non saisi par la société : aucun "
                     "verdict"})
    elif ecart is not None:
        hors_seuil = abs(ecart) > seuil
    return {
        'promesse': promesse,
        'debit_attendu_a_hmt_mesuree_m3h': attendu,
        'ecart_debit_pct': ecart,
        'seuil_ecart_pct': seuil,
        'hors_seuil': hors_seuil,
        'commentaire_requis': hors_seuil is True,
        'note_formule': NOTE_FORMULE_ECART,
        'omissions': omissions,
    }


def message_commentaire_requis(ecart):
    """Le refus FR quand un écart hors seuil n'a pas de commentaire."""
    texte = ('%.1f' % ecart).replace('.', ',')
    return ("Écart de %s %% au-delà du seuil de la société : commentaire "
            "requis" % texte)


def vue_portail_recette_pompage(recette, comparaison=None):
    """AGR608/AGR612 — le sous-objet ``vue_portail`` du contrat
    ``recette_pompage.json`` : ce que le CLIENT voit (date, HMT et débit
    mesurés, débit promis, écart, commentaire, résultat). LISTE BLANCHE —
    jamais l'instrument, le technicien, un prix ni ``prix_achat``."""
    if comparaison is None:
        comparaison = comparer_recette_pompage(recette)
    return {
        'date_essai': (recette.date_essai.isoformat()
                       if recette.date_essai else None),
        'hmt_mesuree_m': recette.hmt_mesuree_m,
        'debit_mesure_m3h': recette.debit_mesure_m3h,
        'debit_promis_m3h': comparaison['promesse'].get('debit_hmt_m3h'),
        'ecart_debit_pct': comparaison['ecart_debit_pct'],
        'commentaire_ecart': recette.commentaire_ecart,
        'resultat': recette.resultat,
    }


# ── CIQ625 — le résultat de la recette IEC 62446-1 est CALCULÉ ──────────────

#: Les ESSAIS de la fiche ``CommissioningRecord`` (booléens) qui font son
#: résultat (``core.recette.resultat``). Un relevé I-V en défaut est un essai
#: faux de plus.
ESSAIS_RECETTE = (
    'doc_dossier_ok', 'doc_schema_ok', 'doc_datasheets_ok',
    'visuel_structure_ok', 'visuel_cablage_ok', 'visuel_terre_ok',
    'continuite_terre_ok', 'polarite_ok', 'isolement_ok', 'performance_ok',
    'securite_coupure_ok', 'securite_signalisation_ok',
)


def essais_mt_exiges(installation):
    """CIQ663 — la limitation d'injection et le découplage sont-ils EXIGÉS à
    la recette ? Seulement pour un chantier ``mt`` ET quand le ``resume`` du
    dossier 82-21 porte ``etude.reglages_imposes`` (décret 2.25.100 art. 27 :
    l'étude du distributeur fixe des critères de réglage de l'exploitation),
    ou quand la sortie du moteur C&I indique une injection limitée
    (contrat CIQ2). Aucun réglage, aucun seuil écrits par le code."""
    if installation is None or installation.niveau_tension != 'mt':
        return False
    resume = resume_dossier_8221(installation)
    if (resume.get('etude') or {}).get('reglages_imposes'):
        return True
    if installation.devis_id and installation.company_id:
        from apps.ventes.selectors_reglementaire import (
            injection_limitee_devis,
        )
        return injection_limitee_devis(
            installation.company, installation.devis_id)
    return False


def essais_recette(record, modifications=None):
    """CIQ625 — la liste des essais de la fiche APRÈS ``modifications``
    (champs reçus d'un PATCH, ``None`` = l'état stocké) + un essai faux par
    relevé I-V en défaut."""
    modifications = modifications or {}
    essais = [modifications.get(champ, getattr(record, champ, None))
              for champ in ESSAIS_RECETTE]
    # CIQ626 — un essai C&I (limitation d'injection, découplage) déclaré non
    # conforme est un essai faux ; « sans objet » ne compte pas.
    # CIQ663 — en MT, quand l'étude du distributeur impose des réglages ou
    # que le devis limite l'injection, ces deux essais sont EXIGÉS : non
    # saisis (« sans objet » ou « à faire »), ils laissent le résultat « en
    # cours » ; « conforme » = vrai, « non conforme » = faux.
    exiges = essais_mt_exiges(getattr(record, 'installation', None)
                              if getattr(record, 'installation_id', None)
                              else None)
    for champ in ('limitation_injection_etat', 'decouplage_etat'):
        etat = modifications.get(champ, getattr(record, champ, None))
        if etat == 'non_ok':
            essais.append(False)
        elif exiges:
            essais.append(True if etat == 'ok' else None)
    if getattr(record, 'pk', None) is not None and \
            record.iv_readings.filter(defaut_detecte=True).exists():
        essais.append(False)
    return essais


def resultat_recette_fiche(record, modifications=None, choix=None):
    """CIQ625 — le résultat que la fiche DOIT porter : calculé par
    ``core.recette.resultat`` ; le seul choix humain admis est ``reserves``
    (tous les essais vrais). Un ``reserves`` déjà posé est CONSERVÉ tant que
    les essais restent tous vrais (un PATCH sans ``resultat`` ne le rétrograde
    pas). Lève ``core.recette.resultat.ReservesRefusees`` sur un ``reserves``
    DEMANDÉ alors qu'un essai n'est pas vrai."""
    from core.recette.resultat import (
        CONFORME, RESERVES, resultat_avec_choix, resultat_recette,
    )
    essais = essais_recette(record, modifications)
    if choix is None and getattr(record, 'resultat', None) == RESERVES \
            and resultat_recette(essais) == CONFORME:
        choix = RESERVES
    return resultat_avec_choix(essais, choix)


def recalculer_resultat_recette(record):
    """CIQ625 — recalcule et persiste le résultat après une écriture qui ne
    passe pas par le sérialiseur (relevé I-V ajouté). Aucun statut de devis
    touché (règle #4). Rend le résultat."""
    resultat = resultat_recette_fiche(record)
    if record.resultat != resultat:
        record.resultat = resultat
        record.save(update_fields=['resultat'])
    return resultat


# ── ASTK194 — quantité par casier tenue par les mouvements (C-ASTK-046) ────

def appliquer_mouvement_casier(company, produit_id, quantite,
                               bin_source_id=None, bin_destination_id=None):
    """ASTK194 — LE seul écrivain de `BinAffectation.quantite` hors CRUD
    manuel. Pour un mouvement de ``quantite`` unités du produit :

      * casier SOURCE (sortie ou transfert) : décrémenté, plafonné à 0
        (jamais négatif — PositiveIntegerField) ;
      * casier DESTINATION (entrée ou transfert) : incrémenté, l'affectation
        est créée au besoin.

    Société VÉRIFIÉE : un casier ou un produit d'une autre société lève
    ValueError (rien n'est écrit). Appelant prévu : `stock.record_stock_
    movement` (ASTK195, import fonction-local via ce service). Renvoie
    l'ÉCART non couvert côté source (unités demandées au casier source
    au-delà de ce qu'il portait ; 0 si tout était couvert)."""
    from django.db import transaction
    from apps.stock.selectors import valid_produit_ids
    from .models_bin_location import BinAffectation, BinLocation

    if company is None or not produit_id:
        raise ValueError('Société et produit requis.')
    try:
        qte = int(quantite or 0)
    except (TypeError, ValueError):
        raise ValueError('Quantité invalide.')
    if qte < 0:
        raise ValueError('Quantité négative.')
    if bin_source_id is None and bin_destination_id is None:
        raise ValueError('Casier source ou destination requis.')
    if produit_id not in valid_produit_ids(company, [produit_id]):
        raise ValueError("Produit d'une autre société.")
    bin_ids = [b for b in (bin_source_id, bin_destination_id) if b]
    if BinLocation.objects.filter(
            pk__in=bin_ids, company=company).count() != len(set(bin_ids)):
        raise ValueError("Casier d'une autre société.")
    if qte == 0:
        return 0

    ecart = 0
    with transaction.atomic():
        if bin_source_id:
            source = (BinAffectation.objects.select_for_update()
                      .filter(bin_id=bin_source_id, produit_id=produit_id)
                      .first())
            dispo = source.quantite if source is not None else 0
            retire = min(qte, dispo)
            ecart = qte - retire
            if source is not None and retire:
                source.quantite = dispo - retire
                source.save(update_fields=['quantite', 'date_modification'])
        if bin_destination_id:
            dest, created = (BinAffectation.objects.select_for_update()
                             .get_or_create(
                                 bin_id=bin_destination_id,
                                 produit_id=produit_id,
                                 defaults={'company': company,
                                           'quantite': qte}))
            if not created:
                dest.quantite = (dest.quantite or 0) + qte
                changed = ['quantite', 'date_modification']
                if dest.company_id is None:
                    dest.company = company
                    changed.append('company')
                dest.save(update_fields=changed)
    return ecart


def rouvrir_demande_achat_bcf_annule(*, bon_commande_id, company, user=None, supprime=False):
    """AAPV71 — abonné de ``bon_commande_fournisseur_annule`` : la demande
    d'achat commandée par ce BCF redevient « approuvée » (lien effacé) pour
    qu'un nouveau BCF puisse être généré. Relue sous verrou ; renvoie la DA
    rouverte ou ``None``."""
    from django.db import transaction
    from .models import DemandeAchat
    with transaction.atomic():
        da = (DemandeAchat.objects.select_for_update()
              .filter(company=company, bon_commande_id=bon_commande_id,
                      statut=DemandeAchat.Statut.COMMANDEE).first())
        if da is None:
            return None
        ref_bcf = da.bon_commande.reference if da.bon_commande_id else bon_commande_id
        appliquer_statut_document(
            da, DemandeAchat.Statut.APPROUVEE, user=user,
            champs={'bon_commande': None, 'bcf_annule_id': None if supprime else bon_commande_id})
    try:
        from apps.records.services import log_note
        log_note(da, user, f'BCF {ref_bcf} annulé : demande rouverte', company=company)
    except Exception:  # noqa: BLE001 — chatter best-effort (D-ENF22-BLE001)
        logger.warning('AAPV71 : note de réouverture non journalisée (DA %s)', da.pk)
    return da


def recommander_demande_achat_bcf_rouvert(bc, *, user=None):
    """AAPV85 (D-AAPV-5 = recommander) — « Réouvrir » le BCF ``bc`` dont
    l'annulation a rouvert une DA (AAPV71) : la DA, encore approuvée sans autre
    BCF, est re-commandée par ``bc`` et son engagement re-consommé (AAPV17
    défait). DA commandée ailleurs ou sortie d'« approuvée » : 409 nommé
    (``ConflitEtat``). BCF sans DA rouverte : ``None`` (réouverture inchangée).
    À appeler dans la transaction de la réouverture."""
    from core.conflit_etat import ConflitEtat
    from .models import DemandeAchat
    da = (DemandeAchat.objects.select_for_update()
          .filter(company=bc.company, bcf_annule_id=bc.pk).first())
    if da is None:
        return None
    if da.bon_commande_id or da.statut != DemandeAchat.Statut.APPROUVEE:
        etat = (f'commandée par {da.bon_commande.reference}' if da.bon_commande_id
                else f'« {da.get_statut_display()} »')
        raise ConflitEtat({'detail': (
            f"La demande d'achat {da.reference} est déjà {etat} : ce BCF ne peut "
            'pas être réouvert.')})
    appliquer_statut_document(da, DemandeAchat.Statut.COMMANDEE, user=user,
                              champs={'bon_commande_id': bc.pk, 'bcf_annule_id': None})
    consommer_budget_demande_achat(da, bon_commande_id=bc.pk)
    try:
        from apps.records.services import log_note
        log_note(da, user, f'BCF {bc.reference} réouvert : demande re-commandée', company=bc.company)
    except Exception:  # noqa: BLE001 — chatter best-effort (D-ENF22-BLE001)
        logger.warning('AAPV85 : note de re-commande non journalisée (DA %s)', da.pk)
    return da
