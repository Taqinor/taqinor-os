"""
F5–F8 — services du module d'exécution terrain (interventions).

  * F5 — liste de préparation : matériel (nomenclature gelée du chantier) +
    outils (kit d'outillage), cases « chargé », confirmation « Tout est
    chargé », pourcentage de complétion, et drapeau « manquant » qui réutilise
    la réservation de stock existante (apps.stock.services.available_quantity).
  * F6 — distance entre la position GPS d'arrivée et le GPS du chantier.
  * F7 — shot list configurable (créneaux avant/pendant/après) + amorçage par
    défaut au standard de documentation d'un chantier solaire.
  * F8 — créneaux OBLIGATOIRES manquant de photo (garde la transition vers
    « Terminée »).
  * ZFSM1 — gabarit de fiche d'intervention configurable par type (mesures/
    cases/texte), matérialisé paresseusement par intervention ; un champ
    obligatoire non renseigné garde la transition vers « Terminée ».

Tout est company-scopé ; la société est posée côté serveur. Additif.
"""
import re
from math import asin, cos, radians, sin, sqrt

from django.utils import timezone

from .models import (
    Intervention, InterventionPreparation, PreparationMaterielLigne,
    PreparationOutilLigne, ShotListSlot,
)

import logging

logger = logging.getLogger(__name__)

# ── F7/F8 — shot list par défaut (standard de documentation chantier solaire) ─
# (cle, libellé, phase, obligatoire). Les créneaux « avant/après » de toiture et
# le tableau électrique sont obligatoires : ce sont les preuves d'installation.
DEFAULT_SHOTLIST = [
    ('toiture_avant', 'Toiture avant pose', 'avant', True),
    ('zone_onduleur_avant', 'Emplacement onduleur (avant)', 'avant', False),
    ('tableau_electrique_avant', 'Tableau électrique (avant)', 'avant', True),
    ('structure_posee', 'Structure de fixation posée', 'pendant', False),
    ('panneaux_en_pose', 'Pose des panneaux', 'pendant', False),
    ('cablage', 'Câblage DC/AC', 'pendant', False),
    ('toiture_apres', 'Toiture après pose', 'apres', True),
    ('onduleur_installe', 'Onduleur installé et raccordé', 'apres', True),
    ('tableau_electrique_apres', 'Tableau électrique (après)', 'apres', True),
    ('compteur', 'Compteur / point de comptage', 'apres', False),
    ('vue_ensemble', "Vue d'ensemble de l'installation", 'apres', True),
]

PHASE_ORDER = ['avant', 'pendant', 'apres']

# ACHT1517 — créneau de la photo « chantier nettoyé » du bilan du soir : une
# photo rangée sous cette clé est le seul fait qui dit le chantier nettoyé.
CRENEAU_CHANTIER_NETTOYE = 'chantier_nettoye'


def seed_shotlist_slots(company):
    """Amorce les créneaux de shot list par défaut une seule fois par société
    (idempotent, additif). Ne touche jamais un créneau existant."""
    if company is None or ShotListSlot.objects.filter(company=company).exists():
        return
    for i, (cle, libelle, phase, oblig) in enumerate(DEFAULT_SHOTLIST):
        ShotListSlot.objects.get_or_create(
            company=company, cle=cle,
            defaults={'libelle': libelle, 'phase': phase,
                      'obligatoire': oblig, 'ordre': i, 'protege': True})


def active_shotlist(company):
    """Créneaux actifs de la société (objet OU id — APRF40), triés (phase puis ordre)."""
    slots = list(ShotListSlot.objects.filter(company=company, actif=True))
    slots.sort(key=lambda s: (PHASE_ORDER.index(s.phase)
                              if s.phase in PHASE_ORDER else 99, s.ordre, s.id))
    return slots


# ── F6 — distance haversine (km) entre arrivée et GPS du chantier ────────────
def haversine_km(lat1, lng1, lat2, lng2):
    """Distance en kilomètres entre deux points GPS (formule de haversine).
    Renvoie None si une coordonnée manque. Aucun service externe."""
    if None in (lat1, lng1, lat2, lng2):
        return None
    try:
        lat1, lng1, lat2, lng2 = (
            float(lat1), float(lng1), float(lat2), float(lng2))
    except (TypeError, ValueError):
        return None
    r = 6371.0
    dlat = radians(lat2 - lat1)
    dlng = radians(lng2 - lng1)
    a = (sin(dlat / 2) ** 2
         + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2)
    return round(2 * r * asin(sqrt(a)), 3)


class CoordonneesInvalides(ValueError):
    """ACHT43 — lat/lng fournis mais non numériques."""


def _lire_gps(lat, lng):
    """(lat, lng) arrondis à 6 décimales, ou None si absents ; lève
    `CoordonneesInvalides` si fournis mais illisibles ou hors du globe
    (api-fuzz-full 27/10 : ``lat = 1e142`` débordait ``numeric(9, 6)`` → 500,
    vue ET synchro)."""
    if lat in (None, '') or lng in (None, ''):
        return None
    try:
        gps = round(float(lat), 6), round(float(lng), 6)
    except (TypeError, ValueError):
        raise CoordonneesInvalides('Coordonnées invalides.')
    if not (-90 <= gps[0] <= 90 and -180 <= gps[1] <= 180):  # NaN compris
        raise CoordonneesInvalides('Coordonnées invalides.')
    return gps


def enregistrer_arrivee(interv, instant, lat, lng, user, *, suffixe=''):
    """ACHT43 — LE geste d'arrivée sur site (vue `checkin` ET synchro
    `intervention.checkin`) : horodatage, position GPS d'arrivée, ponctualité
    XFSM5 (`arrivee_dans_fenetre`, dérivée de l'instant vs la fenêtre promise,
    heure locale du serveur), trace au chatter. Lève `CoordonneesInvalides`
    AVANT toute écriture."""
    from . import intervention_activity

    gps = _lire_gps(lat, lng)
    interv.arrivee_site_le = instant
    fields = ['arrivee_site_le']
    if gps is not None:
        interv.arrivee_gps_lat, interv.arrivee_gps_lng = gps
        fields += ['arrivee_gps_lat', 'arrivee_gps_lng']
    if interv.fenetre_debut is not None and interv.fenetre_fin is not None:
        heure_arrivee = timezone.localtime(instant).time()
        interv.arrivee_dans_fenetre = (
            interv.fenetre_debut <= heure_arrivee <= interv.fenetre_fin)
        fields.append('arrivee_dans_fenetre')
    interv.save(update_fields=fields)
    dist = distance_to_site(interv)
    intervention_activity.log_note(
        interv, user,
        "Arrivée sur site enregistrée"
        + (f" (≈ {dist} km du chantier)" if dist is not None else "")
        + suffixe + ".")
    return interv


#: Fondateur 27/10/2026 — refus du départ dépôt / check-in d'un utilisateur
#: terrain qui n'a pas accepté les conditions d'utilisation (géolocalisation).
MESSAGE_ACCORD_GEOLOC_REQUIS = (
    "Acceptez les conditions d'utilisation (géolocalisation) dans « Ma "
    "journée » avant de partir.")


def refus_sans_accord_geoloc(user):
    """Raison du refus du départ dépôt / check-in (vue ET synchro hors-ligne,
    même règle), ou ``None``. Seul l'utilisateur TERRAIN agissant depuis son
    appareil est concerné : un responsable/administrateur qui pointe pour le
    compte d'un technicien ne l'est jamais. Accord = consentement actif ET
    accepté (``gps_tracking_service.has_acknowledged_consent``)."""
    from .gps_tracking_service import est_utilisateur_terrain, has_acknowledged_consent
    if not est_utilisateur_terrain(user):
        return None
    if has_acknowledged_consent(user.company, user):
        return None
    return MESSAGE_ACCORD_GEOLOC_REQUIS


def enregistrer_depart_depot(interv, instant, lat, lng, user, *, suffixe=''):
    """ACHT43 — LE geste de départ dépôt (vue `depart-depot` ET synchro) :
    horodatage + position de départ (XFSM7, sert à l'ETA du lien public ;
    des coordonnées illisibles sont ignorées, jamais bloquantes) + trace."""
    from . import intervention_activity

    interv.depart_depot_le = instant
    fields = ['depart_depot_le']
    try:
        gps = _lire_gps(lat, lng)
    except CoordonneesInvalides:
        gps = None
    if gps is not None:
        interv.depart_gps_lat, interv.depart_gps_lng = gps
        fields += ['depart_gps_lat', 'depart_gps_lng']
    interv.save(update_fields=fields)
    intervention_activity.log_note(
        interv, user, "Départ dépôt enregistré" + suffixe + ".")
    return interv


def distance_to_site(intervention):
    """F6 — distance (km) entre la position d'arrivée enregistrée et le GPS du
    chantier, ou None si l'une des deux manque."""
    inst = intervention.installation
    return haversine_km(
        intervention.arrivee_gps_lat, intervention.arrivee_gps_lng,
        getattr(inst, 'gps_lat', None), getattr(inst, 'gps_lng', None))


# ── F5 — construction / synchronisation de la liste de préparation ───────────
def _bom_lines(installation):
    """Lignes matériel (produit_id, designation, quantite entier ≥ 1) depuis la
    nomenclature gelée du chantier. Ignore les quantités nulles/illisibles.

    Revue chantier 26/10/2026 — arrondi au PLAFOND, comme
    ``quantites_nomenclature_chantier(plafond=True)`` (le besoin matériel du
    chantier) : la préparation et l'approvisionnement disent le même manque."""
    import math
    from decimal import Decimal, InvalidOperation
    out = []
    for ligne in (installation.bom or []):
        if not isinstance(ligne, dict):
            continue
        try:
            qte = int(math.ceil(Decimal(str(ligne.get('quantite') or 0))))
        except (InvalidOperation, TypeError, ValueError):
            continue
        if qte <= 0:
            continue
        out.append({
            'produit_id': ligne.get('produit_id'),
            'designation': ligne.get('designation') or 'Article',
            'quantite': qte,
            'nature': ligne.get('nature'),  # APDF40, gelée avec la nomenclature
        })
    return out


def _kit_for_intervention(intervention):
    """Kit d'outillage à pré-sélectionner : celui (actif) dont le
    `type_intervention` correspond au type de l'intervention, sinon None. Le
    type sur l'intervention est une clé texte (Intervention.Type)."""
    from apps.outillage.selectors import kit_du_type
    if intervention.company_id is None:
        return None
    return kit_du_type(intervention.company_id, intervention.type_intervention)


def _shortfall_for(produit, requis, company, anterieures, en_commande=None,
                   deja_sorti=None, couverture=None):
    """F5 — manque sur un SKU au moment de la préparation : requis − disponible.
    Disponible = stock − réservations ANTÉRIEURES des autres chantiers, plancher
    0 (AAPV78). 0 si pas de produit catalogue ou pas de pénurie.

    Revue chantier 26/10/2026 — même formule que le besoin matériel du
    chantier (``compute_besoin_materiel``) : ``max(requis − déjà sorti −
    disponible, 0) − en commande sur un BCF ENVOYÉ`` (``en_commande`` /
    ``deja_sorti`` : maps ``{produit_id: qte}``) ; un brouillon ne compte
    pas.

    Revue chantier (F3) — la COUVERTURE d'un produit (déjà sorti + disponible
    + en commande envoyée, des totaux PAR PRODUIT) est consommée ligne à
    ligne via ``couverture`` (``{produit_id: reste}``, partagé par l'appelant
    entre les lignes) : deux lignes du même produit ne se servent plus deux
    fois des mêmes totaux, la SOMME des manques des lignes = le manque du
    produit. Équivalent à ``max(max(requis − sorti − dispo, 0) − en
    commande, 0)`` pour une ligne seule."""
    if produit is None:
        return 0
    if couverture is None:
        couverture = {}
    if produit.id not in couverture:
        # AAPV78 — comme le besoin matériel (AAPV15) : le stock sert d'abord les
        # réservations ANTÉRIEURES (``reservations_anterieures_map``), plancher 0.
        dispo = max(produit.quantite_stock - anterieures.get(produit.id, 0), 0)
        couverture[produit.id] = (
            dispo + (deja_sorti or {}).get(produit.id, 0)
            + (en_commande or {}).get(produit.id, 0))
    reste = couverture[produit.id]
    couverture[produit.id] = max(reste - requis, 0)
    return max(requis - reste, 0)


def ensure_preparation(intervention):
    """F5 — garantit la préparation de l'intervention et synchronise ses lignes
    matériel (depuis la nomenclature gelée) + outils (depuis le kit sélectionné
    ou auto-sélectionné). Idempotent : conserve les cases déjà cochées.
    Renvoie l'objet préparation."""
    company = intervention.company
    prep, _ = InterventionPreparation.objects.get_or_create(
        intervention=intervention, defaults={'company': company})
    if prep.company_id is None and company is not None:
        prep.company = company
        prep.save(update_fields=['company'])
    # Kit : auto-sélection au premier passage si rien n'est choisi.
    if prep.kit_id is None:
        kit = _kit_for_intervention(intervention)
        if kit is not None:
            prep.kit = kit
            prep.save(update_fields=['kit'])
    _sync_materiel(prep)
    _sync_outils(prep)
    return prep


def _sync_materiel(prep):
    """Synchronise les lignes matériel sur la nomenclature gelée du chantier,
    sans perdre l'état « chargé » des lignes déjà présentes. Recalcule le
    manque sur le disponible courant."""
    company = prep.company
    installation = prep.intervention.installation
    lignes = _bom_lines(installation)
    existing = {(li.produit_id, li.designation): li
                for li in prep.materiel.all()}
    seen = set()
    from apps.stock.selectors import get_produit_scoped
    from apps.stock.selectors_prestation import est_prestation
    from apps.stock.services import en_commande_chantier_par_statut
    from .selectors import quantites_deja_sorties_chantier, reservations_anterieures_map
    anterieures = reservations_anterieures_map(installation)
    en_commande_envoye, _brouillon = en_commande_chantier_par_statut(
        installation)
    deja_sorti = quantites_deja_sorties_chantier(
        installation, {b['produit_id'] for b in lignes if b['produit_id']})
    # F3 — couverture par produit consommée ligne à ligne (dans l'ordre).
    couverture = {}
    for i, b in enumerate(lignes):
        produit = None
        if b['produit_id']:
            produit = get_produit_scoped(company, b['produit_id'])
        # Rejeu V2 — une PRESTATION ne se charge pas et ne « manque » pas
        # (préparation, « Il me manque ») : LA définition du stock, celle
        # du besoin et d'« À charger » ; une ligne libre se lit à sa désignation.
        if est_prestation(produit, b.get('nature'), b['designation']):
            continue
        key = (produit.id if produit else None, b['designation'])
        seen.add(key)
        manque = _shortfall_for(produit, b['quantite'], company, anterieures,
                                en_commande=en_commande_envoye,
                                deja_sorti=deja_sorti, couverture=couverture)
        li = existing.get(key)
        if li is None:
            PreparationMaterielLigne.objects.create(
                company=company, preparation=prep, produit=produit,
                designation=b['designation'], quantite_requise=b['quantite'],
                manquant=manque > 0, quantite_manquante=manque, ordre=i)
        else:
            li.quantite_requise = b['quantite']
            li.manquant = manque > 0
            li.quantite_manquante = manque
            li.ordre = i
            li.save(update_fields=['quantite_requise', 'manquant',
                                   'quantite_manquante', 'ordre'])
    # Retire les lignes qui ne sont plus dans la nomenclature.
    for key, li in existing.items():
        if key not in seen:
            li.delete()


def _sync_outils(prep):
    """Synchronise les lignes outils sur le kit sélectionné, sans perdre l'état
    « coché ». Sans kit : aucune ligne outil (préparation sans outillage)."""
    company = prep.company
    kit = prep.kit
    existing = {li.outil_id: li for li in prep.outils.all()}
    seen = set()
    if kit is not None:
        items = kit.items.select_related('outil').all()
        for i, item in enumerate(items):
            outil = item.outil
            seen.add(outil.id)
            li = existing.get(outil.id)
            if li is None:
                PreparationOutilLigne.objects.create(
                    company=company, preparation=prep, outil=outil,
                    libelle=outil.nom, ordre=i)
            elif li.ordre != i or li.libelle != outil.nom:
                li.ordre = i
                li.libelle = outil.nom
                li.save(update_fields=['ordre', 'libelle'])
    # Retire les lignes d'un outil qui n'est plus dans le kit (ou kit changé).
    for outil_id, li in existing.items():
        if outil_id not in seen:
            if li.coche:  # ACHT134 — l'outil sorti est libéré (retour non confirmé)
                cocher_outil_ligne(li, False)
            li.delete()


class OutilIndisponible(Exception):
    """ACHT72 — l'outil ne peut pas être sorti (perdu, en réparation, déjà
    sorti) : 409 côté vue, `FieldOpError` côté synchro."""


def cocher_outil_ligne(ligne, coche):
    """ACHT72 — LE geste « charger / décharger un outil » de la préparation
    (vue `cocher-outil` ET op de synchro `intervention.cocher_outil`).

    Cocher sort l'outil du parc : statut « En intervention » (refus
    `OutilIndisponible` s'il est Perdu, En réparation ou déjà sorti).
    Décocher libère un outil que CETTE intervention avait sorti et dont le
    retour n'a pas encore été confirmé. Un outil retiré du parc (``outil``
    nul) ne porte que la case."""
    from apps.outillage.selectors import est_sorti, raison_sortie_impossible
    from apps.outillage.services import remettre_outil, sortir_outil

    outil = ligne.outil
    if outil is not None and coche and not ligne.coche:
        refus = raison_sortie_impossible(outil)
        if refus:
            raise OutilIndisponible(refus)
        # ACHT121 — l'emplacement quitté est mémorisé sur la ligne de retour
        # (même clé/defaults que `_tool_return_response`), puis vidé.
        interv = ligne.preparation.intervention
        tr, cree = interv.tool_returns.get_or_create(
            outil=outil, defaults={
                'company': interv.company,
                'emplacement_retour': outil.emplacement})
        if not cree and tr.confirme_le is None:
            tr.emplacement_retour = outil.emplacement
            tr.save(update_fields=['emplacement_retour'])
        sortir_outil(outil)
    elif outil is not None and not coche and ligne.coche:
        retours = ligne.preparation.intervention.tool_returns
        deja_confirme = retours.filter(
            outil=outil, confirme_le__isnull=False).exists()
        if est_sorti(outil) and not deja_confirme:
            tr = retours.filter(outil=outil).first()
            remettre_outil(outil, tr.emplacement_retour if tr else None)
    ligne.coche = coche
    ligne.save(update_fields=['coche'])
    return ligne


def preparation_completion(prep):
    """F5 — pourcentage de complétion = (lignes matériel chargées + outils
    cochés) / (total lignes). None si la préparation est vide."""
    mats = list(prep.materiel.all())
    outils = list(prep.outils.all())
    total = len(mats) + len(outils)
    if total == 0:
        return None
    done = sum(1 for m in mats if m.charge) + sum(1 for o in outils if o.coche)
    return round(100 * done / total)


def preparation_manques(prep):
    """F5 — lignes matériel en pénurie (manquant=True) recalculées."""
    return [li for li in prep.materiel.all() if li.manquant]


def can_confirm_charge(prep):
    """« Tout est chargé » exige que chaque ligne (matériel + outils) soit
    cochée. Une préparation vide est confirmable (rien à charger)."""
    mats = list(prep.materiel.all())
    outils = list(prep.outils.all())
    return all(m.charge for m in mats) and all(o.coche for o in outils)


# ── F7/F8 — photos de l'intervention par créneau de shot list ────────────────
def url_page_client(path, request=None):
    """Adresse ABSOLUE d'une page publique donnée au client, sur l'ÉCRAN et
    non sur le serveur d'API : ``PUBLIC_BASE_URL`` (le réglage qui porte
    l'adresse publique de l'ERP) d'abord ; sans lui, l'origine de l'écran qui
    appelle (en-tête ``Origin``, seulement si elle est une origine connue du
    serveur) ; à défaut le constructeur commun (hôte de la requête)."""
    from django.conf import settings

    from apps.ventes.services import public_url
    origine = (request.headers.get('Origin') or '').rstrip('/') if request is not None else ''
    connues = {o.rstrip('/') for o in (*getattr(settings, 'CORS_ALLOWED_ORIGINS', ()),
                                       *getattr(settings, 'CSRF_TRUSTED_ORIGINS', ()))}
    if not getattr(settings, 'PUBLIC_BASE_URL', '') and origine and origine in connues:
        return origine + path
    return public_url(path, request)


def url_photo(intervention_id, attachment_id):
    """Adresse du FICHIER d'une photo d'intervention, servie par le module
    (``views.photos_client.PhotoInterventionView``) dans la portée de
    l'intervention. L'adresse générique ``records/attachments/<id>/download/``
    rend 404 à tout compte non administrateur : ``installations.intervention``
    n'est pas une cible déclarée du module (rejeu P4 n° 1, défaut 1)."""
    return (f'/api/django/installations/interventions/{intervention_id}'
            f'/photos/{attachment_id}/fichier/')


MESSAGE_SON_RESERVE = (
    "Enregistrement réservé au bureau : ce mémo contient un montant.")


def son_reserve(memo, user=None):
    """Le SON de ``memo`` est-il réservé pour ``user`` (défaut : le lecteur de
    la requête) ? Un son ne se masque pas en partie : quand le texte du mémo
    est réservé (``core.texte_libre.reserve``, le verdict qui masque ce texte),
    l'enregistrement l'est tout entier. Le bureau l'entend, et qui l'a
    enregistré aussi, même si un autre a retouché le texte depuis. Un mémo sans
    texte n'est pas réservé : rien n'y dit un montant."""
    from core import texte_libre
    user = texte_libre.lecteur(user)
    return bool(memo.audio_id) and texte_libre.reserve(memo, 'transcript', user) and (
        memo.created_by_id is None or memo.created_by_id != user.pk)


def sons_reserves(intervention, user=None):
    """Les pièces jointes de l'intervention qui sont le son d'un mémo réservé
    pour ``user`` (``son_reserve``) ; aucune requête pour le bureau."""
    from core import texte_libre
    if not texte_libre.masque(user):
        return set()
    return {m.audio_id for m in intervention.voice_memos.all() if son_reserve(m, user)}


def url_son_memo(memo, user=None):
    """P49-01 — adresse du SON d'un mémo (``None`` : aucun son, ou son réservé
    au bureau, ``son_reserve``), servie par
    ``views.photos_client.SonMemoInterventionView`` à qui lit les mémos de
    l'intervention ; même raison que ``url_photo``."""
    return (f'/api/django/installations/interventions/{memo.intervention_id}'
            f'/memos/{memo.pk}/fichier/') if memo.audio_id and not son_reserve(memo, user) else None


def intervention_photos(intervention):
    """F7 — pièces jointes (records.Attachment) de l'intervention, réutilisant
    le stockage objet générique. Renvoie le queryset trié (récentes d'abord)."""
    from django.contrib.contenttypes.models import ContentType
    from apps.records.models import Attachment
    from .pieces_retirees import sans_pieces_retirees
    ct = ContentType.objects.get_for_model(Intervention)
    return (sans_pieces_retirees(Attachment.objects)
            .filter(content_type=ct, object_id=intervention.id,
                    company=intervention.company)
            .select_related('uploaded_by')
            .order_by('-created_at', 'id'))


def images_du_chantier(chantier):
    """Les IMAGES jointes à ce chantier ou à l'une de ses interventions, dans sa
    société : les seules qu'une réserve peut porter, et que ses routes servent."""
    from django.contrib.contenttypes.models import ContentType
    from django.db.models import Q
    from apps.records.models import Attachment
    from .models import Installation
    from .pieces_retirees import sans_pieces_retirees
    types = ContentType.objects.get_for_models(Installation, Intervention)
    return sans_pieces_retirees(Attachment.objects.filter(
        Q(content_type=types[Installation], object_id=chantier.pk)
        | Q(content_type=types[Intervention],
            object_id__in=chantier.interventions.values('pk')),
        company_id=chantier.company_id, mime__startswith='image/'))


#: Attribut où `precharger_photos` dépose les pièces jointes d'une intervention.
PHOTOS_PRECHARGEES_ATTR = '_photos_precharges'


def precharger_photos(interventions, shotlists=None):
    """APRF37 — charge en UNE requête les pièces jointes de toutes les
    `interventions` données (liste des chantiers : N chantiers × M
    interventions) et les dépose sur chacune, au lieu d'une requête
    `Attachment` par intervention dans `missing_required_shots`. Même filtre
    (type, objet, société de l'intervention) et même tri que
    `intervention_photos`.

    Même court-circuit que `missing_required_shots` : si aucune société des
    interventions n'a de créneau OBLIGATOIRE actif, il n'y a rien à comparer et
    rien n'est chargé (le repli par intervention reste de toute façon
    correct).

    ``shotlists`` (``{company_id: active_shotlist(company_id)}``, facultatif) :
    shot-lists déjà chargées par l'appelant — le court-circuit les lit au lieu
    de relancer une requête ``ShotListSlot`` (AUD324 : une seule par liste)."""
    interventions = list(interventions)
    societes = {i.company_id for i in interventions if i.company_id is not None}
    if not societes:
        return
    if shotlists is not None and societes <= set(shotlists):
        if not any(s.obligatoire for cid in societes for s in shotlists[cid]):
            return
    elif not ShotListSlot.objects.filter(
            company_id__in=societes, actif=True, obligatoire=True).exists():
        return
    from django.contrib.contenttypes.models import ContentType
    from apps.records.models import Attachment
    from .pieces_retirees import sans_pieces_retirees
    par_id = {i.id: i for i in interventions}
    for interv in interventions:
        setattr(interv, PHOTOS_PRECHARGEES_ATTR, [])
    ct = ContentType.objects.get_for_model(Intervention)
    pieces = (sans_pieces_retirees(Attachment.objects)
              .filter(content_type=ct, object_id__in=list(par_id))
              .select_related('uploaded_by')
              .order_by('-created_at', 'id'))
    for att in pieces:
        interv = par_id[att.object_id]
        if att.company_id == interv.company_id:
            getattr(interv, PHOTOS_PRECHARGEES_ATTR).append(att)


def est_un_son(att):
    """La pièce jointe est un enregistrement (mémo vocal), pas une photo."""
    return (att.mime or '').lower().startswith('audio/')


def photos_by_slot(intervention):
    """Map {slot_cle: [attachment, ...]} pour l'intervention (le créneau est
    porté par le `filename` préfixé `slot:<cle>|`, voir la vue photos).

    APRF37 — lit la liste déposée par `precharger_photos` quand elle existe
    (aucune requête) ; sinon la requête unitaire d'origine, inchangée.

    P410-03 — le son d'un mémo vocal n'est jamais une photo : ni dans la
    galerie, ni pour un créneau obligatoire. Il se lit par ``memos/``."""
    precharges = getattr(intervention, PHOTOS_PRECHARGEES_ATTR, None)
    photos = (precharges if precharges is not None
              else intervention_photos(intervention))
    out = {}
    for att in photos:
        if est_un_son(att):
            continue
        cle = _slot_of_attachment(att)
        out.setdefault(cle, []).append(att)
    return out


def pieces_lisibles_par_creneau(intervention, user):
    """``photos_by_slot`` telle que ``user`` la lit : sans le son d'un mémo
    réservé (``sons_reserves``) — ni son adresse, ni sa corbeille."""
    reserves = sons_reserves(intervention, user)
    return {cle: [att for att in pieces if att.pk not in reserves]
            for cle, pieces in photos_by_slot(intervention).items()}


_SLOT_PREFIX = 'slot:'
_SLOT_SEP = '|'


def encode_slot_filename(slot_cle, filename):
    """Encode le créneau de shot list dans le nom de fichier stocké, pour
    réutiliser le modèle Attachment générique sans nouveau champ croisé."""
    if not slot_cle:
        return filename
    return f'{_SLOT_PREFIX}{slot_cle}{_SLOT_SEP}{filename}'


def libelle_creneau(cle, company=None):
    """Le nom d'un créneau de photo en clair, jamais sa clé : celui de la
    société si elle est donnée, sinon celui du standard, sinon les mots de la clé."""
    slot = (ShotListSlot.objects.filter(company=company, cle=cle).first()
            if company is not None and cle else None)
    connus = {CRENEAU_CHANTIER_NETTOYE: 'Chantier nettoyé', **{c: nom for c, nom, *_ in DEFAULT_SHOTLIST}}
    return (slot and slot.libelle) or connus.get(cle) or (cle or '').replace('_', ' ')


def creneau_en_clair(corps):
    """Une ligne d'historique déjà écrite avec la clé du créneau (« Photo
    ajoutée — chantier_nettoye. ») se lit avec son nom ; aucune requête."""
    return re.sub(r'^(Photo (?:ajoutée|supprimée|mise à la corbeille) — )(\w+)(?=[ .]|$)',
                  lambda m: m[1] + libelle_creneau(m[2]), corps or '')


def _slot_of_attachment(att):
    name = att.filename or ''
    if name.startswith(_SLOT_PREFIX) and _SLOT_SEP in name:
        return name[len(_SLOT_PREFIX):].split(_SLOT_SEP, 1)[0]
    return ''


def display_filename(att):
    """Nom de fichier sans le préfixe technique de créneau, ni le montant qu'un
    lecteur sans le droit des prix ne lit pas (``records.selectors.nom_lu``)."""
    from apps.records.selectors import nom_lu
    from core.texte_libre import TexteLu
    name = nom_lu(att)
    if name.startswith(_SLOT_PREFIX) and _SLOT_SEP in name:
        # ``split`` rend un texte ordinaire : sans ce type, la vue rejugerait
        # le nom avec la détection large du texte libre.
        return TexteLu(name.split(_SLOT_SEP, 1)[1])
    return name


def _nombre_ou_none(valeur, borne=None):
    """Nombre fini (|x| ≤ ``borne`` si donnée) ou ``None`` — jamais
    d'exception : la géoloc d'une photo est best-effort."""
    import math
    if valeur in (None, ''):
        return None
    try:
        nombre = float(valeur)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(nombre) or (borne is not None and abs(nombre) > borne):
        return None
    return nombre


def enregistrer_meta_photo_intervention(intervention, attachment, data):
    """Revue chantier 26/10/2026 — méta d'une photo d'intervention
    (``PhotoChecklistMeta`` liée à l'intervention) : horodatage SERVEUR posé
    à la création, géoloc ``lat``/``lng``/``accuracy_m`` et instant appareil
    ``client_ts`` BEST-EFFORT (valeur illisible = ignorée, jamais un refus de
    la photo). Renvoie la méta créée."""
    from decimal import Decimal
    from django.utils.dateparse import parse_datetime
    from .models import PhotoChecklistMeta
    lat = _nombre_ou_none(data.get('lat'), 90)
    lng = _nombre_ou_none(data.get('lng'), 180)
    if lat is None or lng is None:
        lat = lng = None
    precision = _nombre_ou_none(data.get('accuracy_m'))
    if precision is not None and precision < 0:
        precision = None
    horodatage_client = None
    brut = data.get('client_ts')
    if isinstance(brut, str) and brut.strip():
        try:
            horodatage_client = parse_datetime(brut.strip())
        except ValueError:
            horodatage_client = None
        if horodatage_client is not None and timezone.is_naive(
                horodatage_client):
            horodatage_client = timezone.make_aware(horodatage_client)
    return PhotoChecklistMeta.objects.create(
        company=intervention.company, attachment=attachment,
        intervention=intervention,
        latitude=(Decimal(str(round(lat, 6))) if lat is not None else None),
        longitude=(Decimal(str(round(lng, 6))) if lng is not None else None),
        precision_m=precision, horodatage_client=horodatage_client)


def metas_photos_intervention(intervention):
    """``{attachment_id: PhotoChecklistMeta}`` des photos de l'intervention."""
    from .models import PhotoChecklistMeta
    return {m.attachment_id: m for m in PhotoChecklistMeta.objects.filter(
        company=intervention.company, intervention=intervention)}


def meta_photo_payload(meta):
    """Champs additifs d'une photo : ``lat``, ``lng``, ``accuracy_m``,
    ``horodatage_serveur``, ``client_ts`` (``None`` quand absents)."""
    if meta is None:
        return {'lat': None, 'lng': None, 'accuracy_m': None,
                'horodatage_serveur': None, 'client_ts': None}
    return {
        'lat': float(meta.latitude) if meta.latitude is not None else None,
        'lng': float(meta.longitude) if meta.longitude is not None else None,
        'accuracy_m': meta.precision_m,
        'horodatage_serveur': meta.horodatage_capture,
        'client_ts': meta.horodatage_client,
    }


def avertissements_terminee(intervention, new_statut):
    """Revue chantier 26/10/2026 — avertissements CONSULTATIFS (jamais
    bloquants) d'un passage à « Terminée » / « Validée » : séries de
    composants encore à relever (« Séries manquantes : 8 panneaux,
    1 onduleur »). Liste vide hors de ce passage. Aucun réglage société
    ne le rend bloquant aujourd'hui."""
    order = list(Intervention.STATUT_ORDER)

    def rank(s):
        try:
            return order.index(s)
        except ValueError:
            return -1

    if not (rank(new_statut) >= rank(Intervention.Statut.TERMINEE)
            and rank(intervention.statut) < rank(Intervention.Statut.TERMINEE)):
        return []
    try:
        from .selectors import avertissement_series_manquantes
        phrase = avertissement_series_manquantes(intervention)
    except Exception:
        logger.warning("avertissements terminee : échec ignoré, comportement dégradé", exc_info=True)
        return []
    return [phrase] if phrase else []


def missing_required_shots(intervention, slots=None):
    """F8 — créneaux OBLIGATOIRES (actifs) sans aucune photo pour cette
    intervention. Renvoie la liste des ShotListSlot manquants.

    AUD324 — `slots` permet à un appelant qui sérialise N interventions de
    passer la shot-list DÉJÀ chargée (une requête `ShotListSlot` par appel de
    liste au lieu d'une par intervention). Et la carte des photos n'est plus
    chargée du tout quand la société n'a AUCUN créneau obligatoire : il n'y
    avait alors rien à comparer, la requête `Attachment` était pure perte."""
    if slots is None:
        slots = active_shotlist(intervention.company)
    obligatoires = [s for s in slots if s.obligatoire]
    if not obligatoires:
        return []
    by_slot = photos_by_slot(intervention)
    return [slot for slot in obligatoires if not by_slot.get(slot.cle)]


# ── ZFSM1 — gabarit de fiche d'intervention configurable par type ────────────
def fiche_template_for(intervention):
    """ZFSM1 — gabarit actif correspondant au `type_intervention` de
    l'intervention, ou None si aucun gabarit n'est configuré pour ce type
    (comportement inchangé : pas de relevé requis)."""
    company = intervention.company
    if company is None:
        return None
    from .models import FicheInterventionTemplate
    return (FicheInterventionTemplate.objects
            .filter(company=company,
                    type_intervention=intervention.type_intervention,
                    actif=True)
            .first())


def ensure_fiche_releve(intervention):
    """ZFSM1 — garantit le relevé matérialisé de l'intervention depuis son
    gabarit (idempotent : conserve les valeurs déjà saisies ; ajoute les
    nouveaux champs, retire ceux qui ont disparu du gabarit). Renvoie None si
    aucun gabarit ne correspond au type de l'intervention."""
    template = fiche_template_for(intervention)
    if template is None:
        return None
    from .models import FicheInterventionReleve, FicheInterventionValeur
    releve, _created = FicheInterventionReleve.objects.get_or_create(
        intervention=intervention,
        defaults={'company': intervention.company, 'template': template})
    if releve.template_id != template.id:
        releve.template = template
        releve.save(update_fields=['template'])
    existing = {v.champ_id: v for v in releve.valeurs.all()}
    for champ in template.champs.all():
        if champ.id not in existing:
            FicheInterventionValeur.objects.create(
                company=intervention.company, releve=releve, champ=champ)
    # ACHT73 — on ne supprime JAMAIS une valeur saisie (changement de gabarit,
    # champ retiré) : l'historique des mesures est conservé.
    return releve


def missing_required_fiche_champs(intervention):
    """ZFSM1 — champs OBLIGATOIRES du gabarit sans valeur renseignée (garde la
    transition vers « Terminée »). Liste vide si pas de gabarit ou tout est
    renseigné."""
    releve = ensure_fiche_releve(intervention)
    if releve is None:
        return []
    missing = []
    for val in releve.valeurs.select_related('champ').all():
        # ACHT73 — seuls les champs du gabarit COURANT comptent (les valeurs
        # d'un ancien gabarit restent en historique).
        if val.champ.template_id != releve.template_id:
            continue
        if not val.champ.obligatoire:
            continue
        valeur = (val.valeur or '').strip()
        # ACSV15 — une case obligatoire n'est renseignée qu'à « true ».
        if not valeur or (val.champ.type_champ == val.champ.TypeChamp.CASE and valeur != 'true'):
            missing.append(val.champ)
    return missing


#: ACSV15 — saisies admises pour une case à cocher (insensibles à la casse).
CASE_VRAI = frozenset({'true', '1', 'oui', 'vrai', 'yes', 'on', 'x'})
CASE_FAUX = frozenset({'false', '0', 'non', 'faux', 'no', 'off'})


def normaliser_valeur_fiche(champ, brute):
    """ACSV15 — valeur d'un champ de fiche contrôlée par son type : case ⇒
    « true » / « false » ; nombre et mesure ⇒ décimal fini (virgule admise) ;
    texte ⇒ ``strip``. Vide = effacement (champ non renseigné). Lève
    ``ValueError`` (message français) sur une saisie illisible."""
    from decimal import Decimal, InvalidOperation
    texte = str('' if brute is None else brute).strip()
    if not texte:
        return ''
    TypeChamp = champ.TypeChamp
    if champ.type_champ == TypeChamp.CASE:
        if texte.lower() in CASE_VRAI:
            return 'true'
        if texte.lower() in CASE_FAUX:
            return 'false'
        raise ValueError(f'« {champ.libelle} » est une case : oui ou non attendu.')
    if champ.type_champ in (TypeChamp.NOMBRE, TypeChamp.MESURE):
        try:
            nombre = Decimal(texte.replace(',', '.').replace(' ', ''))
        except InvalidOperation:
            nombre = None
        if nombre is None or not nombre.is_finite():
            raise ValueError(f'« {champ.libelle} » attend un nombre.')
        return str(nombre)
    return texte


# ── Garde de transition de statut (F5 départ + F8 arrivée + ZFSM1 fiche) ─────
#: ACHT34 — message unique d'une intervention annulée (statut et saisie).
MESSAGE_INTERVENTION_ANNULEE = 'Intervention annulée — réactivez le chantier.'


def transition_block_reason(intervention, new_statut):
    """Renvoie un message FR si la transition de statut est interdite, sinon
    None. Garde PROPRE à l'intervention — ne lit/écrit JAMAIS le statut chantier
    ni STAGES.py.

    F5 : quitter « À préparer » exige la confirmation « Tout est chargé ».
    F8 : passer à « Terminée » exige une photo par créneau obligatoire.
    ZFSM1 : passer à « Terminée » exige une valeur pour chaque champ
    obligatoire du gabarit de fiche d'intervention (si un gabarit s'applique).
    EZ7 : passer à « Terminée » exige la signature du client SI la société a
    activé « Signature client obligatoire pour clôturer » (défaut OFF —
    comportement historique byte-identique)."""
    if new_statut == intervention.statut:
        return None
    # ACHT34 (C-ACHT-030) — une intervention annulée (drapeau YSERV6) ne
    # change plus de statut tant que son chantier n'est pas réactivé : elle
    # n'émet donc jamais `intervention_completed`.
    if getattr(intervention, 'annulee', False):
        return MESSAGE_INTERVENTION_ANNULEE
    order = list(Intervention.STATUT_ORDER)

    def rank(s):
        try:
            return order.index(s)
        except ValueError:
            return -1

    # F5 — on ne peut AVANCER au-delà de « À préparer » que si « Tout est
    # chargé » a été confirmé. Un recul (vers À préparer) reste permis.
    if (intervention.statut == Intervention.Statut.A_PREPARER
            and rank(new_statut) > rank(Intervention.Statut.A_PREPARER)):
        prep = getattr(intervention, 'preparation', None)
        if prep is None or not prep.tout_charge:
            return ("Confirmez « Tout est chargé » dans la liste de préparation "
                    "avant de quitter « À préparer ».")

    # F8 / ZFSM1 — on ne peut atteindre « Terminée » (ou au-delà) que si chaque
    # créneau obligatoire a au moins une photo ET chaque champ obligatoire du
    # gabarit de fiche d'intervention est renseigné.
    if (rank(new_statut) >= rank(Intervention.Statut.TERMINEE)
            and rank(intervention.statut) < rank(Intervention.Statut.TERMINEE)):
        missing = missing_required_shots(intervention)
        if missing:
            noms = ', '.join(s.libelle for s in missing)
            return ("Photos obligatoires manquantes avant « Terminée » : "
                    f"{noms}.")
        missing_champs = missing_required_fiche_champs(intervention)
        if missing_champs:
            noms = ', '.join(c.libelle for c in missing_champs)
            return ("Champs obligatoires de la fiche d'intervention manquants "
                    f"avant « Terminée » : {noms}.")
        # EZ7 — signature client, UNIQUEMENT si la société l'exige.
        if signature_client_requise(intervention) and not (
                intervention.signature_client or '').strip():
            return ("Signature du client manquante avant « Terminée » "
                    "(réglage société « Signature client obligatoire »).")
    return None


#: B4-02 — la partie du chantier qui lève chaque refus (début du message ci-dessus).
PARTIES_DU_REFUS = (('Confirmez', 'prep'), ('Photos obligatoires', 'photos'),
                    ('Champs obligatoires', 'fiche'), ('Signature du client', 'signature'))


def refus_terminee(intervention):
    """B4-02 — ce qui ferait refuser « Terminée » maintenant : ``{motif,
    partie}``, les deux ``None`` quand rien ne bloque."""
    motif = transition_block_reason(intervention, Intervention.Statut.TERMINEE)
    return {'motif': motif, 'partie': next(
        (p for debut, p in PARTIES_DU_REFUS if motif and motif.startswith(debut)), None)}


def signature_client_requise(intervention):
    """EZ7 — la société exige-t-elle la signature client pour clôturer ?

    Lit le drapeau ADDITIF ``CompanyProfile.signature_client_obligatoire``
    (défaut False). Toute indisponibilité (pas de company, profil absent, champ
    absent d'une base pas encore migrée) retombe sur False : la garde reste
    exactement celle d'avant EZ7."""
    company = getattr(intervention, 'company', None)
    if company is None:
        return False
    try:
        from apps.parametres.models import CompanyProfile
        prof = CompanyProfile.lire(company)
        return bool(getattr(prof, 'signature_client_obligatoire', False))
    except Exception:
        logger.warning("signature client requise : échec ignoré, comportement dégradé", exc_info=True)
        return False


def confirm_charge(prep, user):
    """F5 — pose la confirmation « Tout est chargé » (acteur + date côté
    serveur). Lève ValueError si toutes les lignes ne sont pas cochées."""
    if not can_confirm_charge(prep):
        raise ValueError(
            "Toutes les lignes (matériel + outils) doivent être cochées.")
    prep.tout_charge = True
    prep.confirme_par = user
    prep.confirme_le = timezone.now()
    prep.save(update_fields=['tout_charge', 'confirme_par', 'confirme_le'])
    return prep
