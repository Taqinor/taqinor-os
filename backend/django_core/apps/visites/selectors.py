"""Lectures du module « Visites terrain » (``apps.visites``) — VTA3.

L'AGRÉGAT DE LA VISITE TECHNIQUE TERRAIN
----------------------------------------
``contexte_visite_terrain`` est la SOURCE DE VÉRITÉ de la forme servie par
``GET /api/django/visites/visites/<pk>/`` (contrat PACT10
``apps/visites/contract_samples/visite_terrain.json``). Les deux écrans —
wizard commercial mobile et revue bureau d'études — la lisent en UN appel.

LA COMPLÉTUDE EST CALCULÉE ICI, JAMAIS DANS LE NAVIGATEUR : le front AFFICHE
``completude.manquants``, il ne la reconstitue pas. Et cet agrégat n'émet
AUCUN verdict technique — il montre les mesures relevées ; c'est le bureau
d'études qui juge au moment du feu vert.

FRONTIÈRE M3 : toute lecture de ``crm``/``ventes`` passe par LEURS selectors,
en import PARESSEUX (fonction-local) — jamais par un import de leurs modèles.
"""

import re
from typing import NamedTuple

# Ré-export M3 (revue Fable 15/09) — le VOCABULAIRE de qualification (module
# pur, zéro modèle) fait partie de la surface de LECTURE de l'app : les
# autres apps (crm) le consomment d'ICI, jamais du module interne.
from .qualification import (
    conseil, devis_a_reprendre, jours_avant_rappel, phrase, rappel_explicite,
)

import logging

# Noms ré-exportés volontairement (façade) : pas la surface complète du module.
__all__ = [
    'conseil', 'devis_a_reprendre', 'jours_avant_rappel', 'phrase', 'rappel_explicite',
]

logger = logging.getLogger(__name__)


def _visite_url_photo(visite_id, media_id, taille='vignette'):
    """AVIS302 — URL de la route de la VISITE qui sert la photo (proxy Django,
    jamais MinIO direct) : bornée par la portée de la visite, lisible par le
    technicien assigné même sans accès au lead qui range la pièce."""
    return (f'/api/django/visites/visites/{visite_id}/photos/{media_id}/'
            f'fichier/?taille={taille}')


def _visite_decimal(valeur):
    """Un ``Decimal`` de coordonnée rendu en nombre JSON, ou ``None``."""
    return None if valeur is None else float(valeur)


def _visite_horodatage(valeur):
    """Un horodatage ISO, ou ``None`` — jamais une chaîne vide trompeuse."""
    return None if valeur is None else valeur.isoformat()


def _visite_photo(media):
    attachment = media.attachment
    return {
        'id': media.id,
        'url': _visite_url_photo(media.visite_id, media.id),
        'filename': getattr(attachment, 'filename', '') or '',
        'gps_lat': _visite_decimal(media.gps_lat),
        'gps_lng': _visite_decimal(media.gps_lng),
        'commentaire': media.commentaire or '',
        'a_refaire': bool(media.a_refaire),
        'motif_refaire': media.motif_refaire or '',
        # AVIS302 — le fichier d'origine (revue bureau), clé ajoutée en fin.
        'url_originale': _visite_url_photo(
            media.visite_id, media.id, 'originale'),
        # AVIS44 — la couche d'annotation (``annotation.py``), ``None`` sinon.
        'annotation': media.annotation or None,
    }


def _visite_etat_slot(declaration, photos):
    """``manquant`` / ``ok`` / ``a_refaire`` pour UN slot photo.

    Une photo marquée à refaire prime : tant qu'elle n'est pas remplacée, le
    slot n'est pas servi (peu importe le compte brut de photos).
    """
    if any(photo['a_refaire'] for photo in photos):
        return 'a_refaire'
    servies = [photo for photo in photos if not photo['a_refaire']]
    if len(servies) >= declaration['min_photos']:
        return 'ok'
    return 'manquant'


def _gabarit(visite):
    """AGR412 — le gabarit de LA visite (``toiture`` par défaut)."""
    return getattr(visite, 'gabarit', None) or 'toiture'


def contexte_checklist(visite):
    """CIQ651 / CIQ660 — ce qui fait varier la checklist ``ci`` d'UNE visite :
    ``{niveau, type_lead, locataire}`` (``{}`` pour les autres gabarits).

    ``niveau`` = la mesure saisie ``comptage.niveau_tension_constate`` (le
    supplément MT s'affiche quand elle vaut ``mt``) ; ``type_lead`` = le type
    du lead (``site_commerce`` requise pour un commercial) ; ``locataire`` =
    ce que le lead DÉCLARE, lu par ``crm.selectors`` — jamais ressaisi."""
    if _gabarit(visite) != 'ci':
        return {}
    from apps.crm import selectors as crm_selectors

    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    comptage = saisies.get('comptage')
    niveau = comptage.get('niveau_tension_constate') if isinstance(
        comptage, dict) else None
    lead = visite.lead
    statut = crm_selectors.releve_declare_ci(lead)['statut_occupation']
    return {
        'niveau': niveau,
        'type_lead': (getattr(lead, 'type_installation', None)
                      or 'inconnu'),
        'locataire': statut == 'locataire',
    }


def visite_precedente(visite):
    """AVIS61 — LA visite précédente du même lead : la plus récente avant
    celle-ci (``id`` inférieur, aucune horloge, comme ACVI64), ``terminee`` ou
    ``validee``, même société ; ``None`` sans elle. Une seule copie, lue par
    :func:`photos_visite_precedente` ET par la route ``photos/<media_id>/
    fichier/`` qui sert ses photos."""
    from .models import VisiteTerrain

    return _visites_du_lead(visite.company_id, visite.lead_id).filter(
        id__lt=visite.id,
        statut__in=(VisiteTerrain.Statut.TERMINEE,
                    VisiteTerrain.Statut.VALIDEE),
    ).order_by('-id').first()


def medias_calque_precedent(visite):
    """Les photos RETENUES (pas « à refaire ») de :func:`visite_precedente`
    — le calque « avant » de ``visite`` ; queryset vide sans elle."""
    from .models import VisiteMedia

    precedente = visite_precedente(visite)
    if precedente is None:
        return VisiteMedia.objects.none()
    return VisiteMedia.objects.filter(visite=precedente, a_refaire=False)


def photos_visite_precedente(visite):
    """AVIS61 (AVIS24 corrigée) — ``{slot_code: photo}`` de la visite PRÉCÉDENTE du même lead
    (:func:`visite_precedente`). Pour chaque emplacement, sa dernière photo
    retenue (une photo « à refaire » n'est pas une référence). ``{}`` sans
    visite précédente : rien d'inventé.

    L'URL passe par la route de la visite COURANTE (AVIS302) : celui qui lit
    cette visite lit son calque, même quand la précédente était assignée à un
    autre technicien ; la route n'accepte que les photos de CETTE visite ou de
    son calque précédent (même lead, même société), jamais une autre."""
    precedente = visite_precedente(visite)
    if precedente is None:
        return {}
    date = precedente.date_realisee or precedente.date_prevue
    par_slot = {}
    for media in medias_calque_precedent(visite).order_by('id'):
        par_slot[media.slot_code] = {
            'url': _visite_url_photo(visite.id, media.id),
            'visite_id': precedente.id,
            'date': date.isoformat() if date else None,
        }
    return par_slot


def _visite_checklist(visite, medias, precedentes=None):
    """``precedentes`` (AVIS61) : :func:`photos_visite_precedente`, servi
    par l'agrégat complet seulement — ailleurs ``photo_precedente`` vaut
    ``None`` (aucune requête de plus par ligne de liste)."""
    from . import visite_checklist as checklist

    precedentes = precedentes or {}
    par_slot = {}
    for media in medias:
        par_slot.setdefault(media.slot_code, []).append(_visite_photo(media))
    blocs = []
    for cat in checklist.categories(_gabarit(visite),
                                    **contexte_checklist(visite)):
        slots = []
        for declaration in cat['slots']:
            photos = par_slot.get(declaration['code'], [])
            slots.append({
                'code': declaration['code'],
                'libelle': declaration['libelle'],
                'guide': declaration['guide'],
                'requis': declaration['requis'],
                'min_photos': declaration['min_photos'],
                'etat': _visite_etat_slot(declaration, photos),
                'photos': photos,
                # AVIS61 — le MÊME emplacement à la visite précédente du lead
                # (calque avant / après), ou ``None``.
                'photo_precedente': precedentes.get(declaration['code']),
            })
        blocs.append({
            'categorie': cat['categorie'],
            'libelle': cat['libelle'],
            'slots': slots,
        })
    return blocs


def _visite_mesures(visite):
    """Les mesures DÉCLARÉES, remplies des valeurs saisies (``None`` sinon).

    Rendre la structure complète — et non le seul JSON stocké — garantit que
    l'écran affiche toujours les mêmes champs, dans le même ordre, qu'ils
    soient renseignés ou pas.
    """
    from . import visite_checklist as checklist

    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    rendu = {}
    gabarit = _gabarit(visite)
    for cat in checklist.categories(gabarit, **contexte_checklist(visite)):
        champs = cat['mesures']
        # CIQ600 — le contrat ``ci`` rend aussi les catégories sans mesure
        # (``general: {}``) ; les autres gabarits restent identiques.
        if not champs and gabarit != checklist.GABARIT_CI:
            continue
        valeurs = saisies.get(cat['categorie']) or {}
        rendu[cat['categorie']] = {
            champ['code']: valeurs.get(
                champ['code'],
                [] if champ['nature'] == checklist.LISTE else None)
            for champ in champs
        }
    return rendu


def zones_toiture_saisies(visite):
    """CIQ602 — les zones de toiture SAISIES d'une visite ``ci``, telles que
    stockées (liste de dicts) ; ``[]`` pour tout autre gabarit ou sans saisie.
    Fonction PURE sur l'objet reçu."""
    if _gabarit(visite) != 'ci':
        return []
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    bloc = saisies.get('toiture_ci') or {}
    zones = bloc.get('zones_toiture') if isinstance(bloc, dict) else None
    return [z for z in (zones or []) if isinstance(z, dict)]


def _non_releves_plats(visite):
    """CIQ601 — les états « non relevé » d'une visite ``ci`` à plat :
    ``{'<categorie>.<clé>': motif}`` (forme du contrat ``exemple_ci``). Vide
    pour tout autre gabarit : l'état n'existe que pour un site professionnel."""
    from . import visite_checklist as checklist

    if _gabarit(visite) != checklist.GABARIT_CI:
        return {}
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    plats = {}
    for cat in checklist.categories(checklist.GABARIT_CI,
                                    **contexte_checklist(visite)):
        bloc = saisies.get(cat['categorie']) or {}
        etats = bloc.get(checklist.CLE_NON_RELEVES) or {}
        if not isinstance(etats, dict):
            continue
        for cle, motif in etats.items():
            if motif in checklist.MOTIFS_NON_RELEVE:
                plats[f"{cat['categorie']}.{cle}"] = motif
    return plats


def _visite_manquants(blocs, mesures_rendues, gabarit=None,
                      non_releves=None, contexte=None):
    return _visite_exigences(blocs, mesures_rendues, gabarit, non_releves,
                             contexte)[0]


def _visite_exigences(blocs, mesures_rendues, gabarit=None,
                      non_releves=None, contexte=None):
    """AVIS2 — LA règle des manquants, avec le NOMBRE d'exigences qu'elle a
    parcourues : ``(manquants, total)``. Une seule traversée : la complétude
    chiffrée (``faits = total - len(manquants)``) ne peut pas diverger de la
    liste. Une exigence = un slot requis (ou à refaire), une mesure requise ;
    une mesure ``LISTE`` compte ce qui lui manque (une liste complète n'ajoute
    rien aux deux termes)."""
    from . import visite_checklist as checklist

    # CIQ601 — une mesure « non relevée » AVEC son motif est traitée : elle
    # ne bloque pas « Terminer ».
    non_releves = non_releves or {}
    manquants = []
    total = 0
    for bloc in blocs:
        for slot in bloc['slots']:
            if slot['etat'] == 'a_refaire' or slot['requis']:
                total += 1
            if slot['etat'] == 'a_refaire':
                manquants.append({
                    'type': checklist.MANQUE_PHOTO_A_REFAIRE,
                    'categorie': bloc['categorie'],
                    'code': slot['code'],
                    'libelle': slot['libelle'],
                })
            elif slot['requis'] and slot['etat'] == 'manquant':
                manquants.append({
                    'type': checklist.MANQUE_PHOTO,
                    'categorie': bloc['categorie'],
                    'code': slot['code'],
                    'libelle': slot['libelle'],
                })
    for cat in checklist.categories(gabarit, **(contexte or {})):
        valeurs = mesures_rendues.get(cat['categorie']) or {}
        for champ in cat['mesures']:
            if champ['nature'] == checklist.LISTE:
                for code, libelle in checklist.liste_manquants(
                        champ, valeurs.get(champ['code'])):
                    total += 1
                    if f"{cat['categorie']}.{code}" in non_releves:
                        continue
                    manquants.append({
                        'type': checklist.MANQUE_MESURE,
                        'categorie': cat['categorie'],
                        'code': code,
                        'libelle': libelle,
                    })
                continue
            if not checklist.mesure_requise(champ, valeurs):
                continue
            total += 1
            valeur = valeurs.get(champ['code'])
            if (valeur is None or valeur == '') and (
                    f"{cat['categorie']}.{champ['code']}" in non_releves):
                continue
            if valeur is None or valeur == '':
                manquants.append({
                    'type': checklist.MANQUE_MESURE,
                    'categorie': cat['categorie'],
                    'code': champ['code'],
                    'libelle': champ['libelle'],
                })
    return manquants, total


def _visite_client_panel(lead):
    """Panneau LECTURE SEULE du client — coordonnées du lead uniquement."""
    nom = ' '.join(
        part for part in [(lead.prenom or '').strip(), (lead.nom or '').strip()]
        if part)
    return {
        'lead_nom': nom or (lead.nom or ''),
        'telephone': lead.telephone or '',
        'whatsapp': lead.whatsapp or '',
        'adresse': lead.adresse or '',
        'ville': lead.ville or '',
        'gps_lat': _visite_decimal(lead.gps_lat),
        'gps_lng': _visite_decimal(lead.gps_lng),
    }


def _visite_devis(lead):
    """Devis du lead pour le panneau lecture seule — VT3.

    Frontière M3 : la lecture passe par le SELECTOR de ``apps.ventes``, jamais
    par un import de ses modèles. Cette porte ne laisse sortir aucun
    ``prix_achat`` ni aucune donnée de marge (garde testée côté VT4).
    """
    from apps.ventes.selectors import devis_lecture_seule_pour_lead

    try:
        return devis_lecture_seule_pour_lead(lead)
    except Exception:  # pragma: no cover - défensif : un devis illisible ne
        # doit jamais empêcher le commercial d'ouvrir sa visite sur le terrain.
        logger.warning("visite devis : échec ignoré, comportement dégradé", exc_info=True)
        return []


def _completude_chiffree(manquants, total):
    """AVIS2 — ``pourcent`` / ``faits`` / ``total`` d'après la règle des
    manquants (``_visite_exigences``) ; sans exigence : 100 %."""
    total = max(total, len(manquants))
    faits = total - len(manquants)
    return {'pourcent': 100 if total == 0 else round(100 * faits / total),
            'faits': faits, 'total': total}


def _heure_hhmm(heure):
    """AVIS2 — ``'HH:MM'`` ou ``None``."""
    return heure.strftime('%H:%M') if heure else None


def _debut_prevu(visite):
    """AVIS2 — début du rendez-vous, aware (fuseau du projet, Africa/
    Casablanca), ou ``None`` sans date ou sans heure : jamais d'heure
    inventée."""
    import datetime

    from django.utils import timezone

    if visite.date_prevue is None or visite.heure_debut is None:
        return None
    from core.dates import TZ_METIER

    # Fuseau MÉTIER explicite : jamais le fuseau « courant », qu'un test ou un
    # middleware voisin peut avoir laissé activé sur UTC (vu en CI).
    return timezone.make_aware(
        datetime.datetime.combine(visite.date_prevue, visite.heure_debut),
        TZ_METIER)


def _fin_prevue(visite):
    """AVIS2 — ``date_prevue`` + ``heure_debut`` + ``duree_minutes`` en ISO
    (fuseau du projet), ou ``None`` si l'un des trois manque."""
    import datetime

    debut = _debut_prevu(visite)
    if debut is None or visite.duree_minutes is None:
        return None
    fin = debut + datetime.timedelta(minutes=visite.duree_minutes)
    return fin.isoformat()


def _nom_complet_lead(lead):
    nom = ' '.join(part for part in [(lead.prenom or '').strip(),
                                     (lead.nom or '').strip()] if part)
    return nom or (lead.nom or '')


def _visite_liens(visite, devis):
    """AVIS2 — ``liens`` : lead, client, chantier, devis du lead. Lectures
    par les selectors de ``crm`` / ``installations`` ; ``devis`` est la liste
    déjà lue (vide pour qui ne lit pas le panneau devis) réduite à
    ``{id, reference, statut}`` — aucun montant. Le chantier est le plus
    récent, non annulé, du client de la visite."""
    from apps.crm import selectors as crm_selectors
    from apps.installations import selectors as installations

    lead = visite.lead
    client = None
    chantier = None
    if lead.client_id:
        libelle = crm_selectors.client_label(visite.company, lead.client_id)
        if libelle is not None:
            client = {'id': lead.client_id, 'nom': libelle}
        chantiers = installations.chantiers_du_client_portail(
            visite.company, lead.client_id)
        if chantiers:
            chantier = {'id': chantiers[0]['id'],
                        'reference': chantiers[0]['reference']}
    return {
        'lead': {'id': lead.id, 'nom': _nom_complet_lead(lead)},
        'client': client,
        'chantier': chantier,
        'devis': [{'id': d['id'], 'reference': d['numero'],
                   'statut': d['statut']} for d in devis],
    }


def _medias_tries(visite):
    """ACVI82 — les photos d'une visite par id, préchargement respecté : une
    ligne de liste préchargée (``medias__attachment``) ne relit rien ; une
    visite seule fait UNE requête, pièces jointes comprises."""
    if 'medias' in getattr(visite, '_prefetched_objects_cache', {}):
        return sorted(visite.medias.all(), key=lambda media: media.id)
    return list(visite.medias.select_related('attachment').order_by('id'))


def visite_terrain_manquants(visite):
    """La liste SERVEUR des manquants d'une visite (gate de terminaison)."""
    medias = _medias_tries(visite)
    blocs = _visite_checklist(visite, medias)
    return _visite_manquants(blocs, _visite_mesures(visite),
                             _gabarit(visite), _non_releves_plats(visite),
                             contexte_checklist(visite))


def _nom_lead(lead):
    """AVIS320 — « Prénom Nom » du lead (le nom seul sans prénom)."""
    nom = ' '.join(
        part for part in [(lead.prenom or '').strip(), (lead.nom or '').strip()]
        if part)
    return nom or (lead.nom or '')


def _nom_technicien(commercial):
    """AVIS320 — ``{id, nom}`` du technicien, ``None`` sans technicien."""
    if commercial is None:
        return None
    return {'id': commercial.id,
            'nom': commercial.get_full_name() or commercial.username}


def _completude_visite(visite, medias=None):
    """AVIS320 — ``{pourcent, faits, total}`` d'une visite : LA règle de
    ``ligne_resume_visite`` (``_visite_exigences``), partagée par les lignes
    courtes pour qu'aucune ne recalcule la complétude à sa façon."""
    if medias is None:
        medias = _medias_tries(visite)
    manquants, total = _visite_exigences(
        _visite_checklist(visite, medias), _visite_mesures(visite),
        _gabarit(visite), _non_releves_plats(visite),
        contexte_checklist(visite))
    return _completude_chiffree(manquants, total)


class VersionVisite(NamedTuple):
    """Ce que la garde de conflit hors-ligne lit d'une visite (AANA40)."""

    id: int
    mesures: dict
    updated_at: object


def get_company_visite_version(company, visite_id):
    """Version courante d'une visite BORNÉE SOCIÉTÉ, ou ``None`` — lecture pure.

    AANA40 : ``apps.offlinesync`` s'en sert pour comparer le ``updated_at`` de
    la visite à la ``base_updated_at`` portée par l'op ``visite.mesures``. Un id
    inconnu, mal formé ou d'une autre société donne ``None`` (indiscernables) ;
    la décision reste au handler, qui a le bon message.
    """
    from .models import VisiteTerrain

    try:
        pk = int(visite_id)
    except (TypeError, ValueError):
        return None
    visite = (VisiteTerrain.objects.filter(company=company, pk=pk)
              .only('id', 'mesures', 'updated_at').first())
    if visite is None:
        return None
    return VersionVisite(
        id=visite.id,
        mesures=visite.mesures if isinstance(visite.mesures, dict) else {},
        updated_at=visite.updated_at,
    )


#: D-ACAL-106 — les droits qui lisaient DÉJÀ le panneau devis de la visite
#: (lecture des devis, planification, arbitrage) : le Technicien, qui n'a que
#: ``visites_voir``/``visites_modifier``, n'y lit ni devis ni prix.
DROITS_PANNEAU_DEVIS = ('ventes_voir', 'visites_creer', 'visites_valider')


def lit_le_panneau_devis(user):
    """Vrai si ``user`` lit le panneau devis (montants TTC) d'une visite."""
    from core.permissions import _user_has_or_legacy

    return user is None or any(
        _user_has_or_legacy(user, code) for code in DROITS_PANNEAU_DEVIS)


def contexte_visite_terrain(visite, user=None):
    """L'agrégat COMPLET d'une visite technique terrain (contrat VT0).

    ``user`` (D-ACAL-106) : un lecteur sans droit au panneau devis
    (:func:`lit_le_panneau_devis`) reçoit ``devis: []`` — la forme d'un lead
    sans devis, jamais un montant.
    """
    medias = _medias_tries(visite)
    blocs = _visite_checklist(visite, medias,
                              photos_visite_precedente(visite))
    mesures_rendues = _visite_mesures(visite)
    non_releves = _non_releves_plats(visite)
    manquants, total = _visite_exigences(
        blocs, mesures_rendues, _gabarit(visite), non_releves,
        contexte_checklist(visite))
    commercial = visite.commercial
    devis = _visite_devis(visite.lead) if lit_le_panneau_devis(user) else []
    agregat = {
        'id': visite.id,
        'lead': visite.lead_id,
        'commercial': None if commercial is None else {
            'id': commercial.id,
            'nom_affiche': (commercial.get_full_name()
                            or commercial.username),
        },
        'statut': visite.statut,
        # AGR412 — la checklist servie est celle de CE gabarit.
        'gabarit': _gabarit(visite),
        'date_prevue': (visite.date_prevue.isoformat()
                        if visite.date_prevue else None),
        'date_realisee': (visite.date_realisee.isoformat()
                          if visite.date_realisee else None),
        'notes': visite.notes or '',
        'retour_terrain': visite.retour_terrain or '',
        'modifiable': visite.modifiable,
        'raison_lecture_seule': visite.raison_lecture_seule,
        # AGR412 — aucun toit à assembler sur un relevé du point d'eau ;
        # CIQ600 — ni sur un relevé de site professionnel (zones de toiture).
        'photo_toit': None if _gabarit(visite) in ('point_eau', 'ci') else {
            'assemblage_etat': visite.assemblage_etat,
            'assemblage_erreur': visite.assemblage_erreur or '',
            'url': (f'/api/django/visites/visites/{visite.id}/photo-toit/'
                    if visite.photo_toit_key else None),
            'texture_calage': visite.texture_calage,
        },
        'checklist': blocs,
        'mesures': mesures_rendues,
        'completude': {
            'complet': not manquants,
            'manquants': manquants,
            # AVIS2 — la même règle, chiffrée : jamais une seconde règle.
            **_completude_chiffree(manquants, total),
        },
        'client_panel': _visite_client_panel(visite.lead),
        'devis': devis,
        # VTA6 — jalons de progression, horodatés SERVEUR. ``None`` tant que le
        # jalon n'est pas franchi : l'écran affiche « En route » ou « Arrivé »
        # à partir de CE fait, il ne le devine pas.
        'en_route_le': _visite_horodatage(visite.en_route_le),
        'arrivee_le': _visite_horodatage(visite.arrivee_le),
        # VISITE-CADENCE — la qualification de fin de visite, telle qu'elle a
        # été saisie. ``None`` tant que le terrain n'a rien rempli : l'écran
        # affiche alors le wizard vierge, il ne devine pas des valeurs.
        'qualification': visite.qualification,
        # AANA42 — la version lue de la visite : l'écran la renvoie comme
        # ``base_updated_at`` quand il met des mesures en file hors-ligne.
        'updated_at': _visite_horodatage(visite.updated_at),
        # AVIS2 (D-VIS-1) — le créneau et la fin prévue (heure locale du projet).
        'heure_debut': _heure_hhmm(visite.heure_debut),
        'duree_minutes': visite.duree_minutes,
        'fin_prevue': _fin_prevue(visite),
        # AVIS2 — où cette visite se range dans le dossier (lecture seule).
        'liens': _visite_liens(visite, devis),
        # AVIS29 (D-VIS-4) — la signature facultative du client, ou ``None``.
        'signature': signature_de_visite(visite),
    }
    if _gabarit(visite) == 'ci':
        # CIQ601 — les mesures « non relevées » et leur motif (contrat
        # ``exemple_ci._non_releves``) ; absent des autres gabarits.
        agregat['_non_releves'] = non_releves
        # CIQ606 — le relevé déclaré / constaté / écart (écran de revue) ;
        # la même fonction sert ``releve_ci_pour_lead`` (visite validée).
        agregat['releve_ci'] = releve_ci_de_visite(visite)
        # CSV9 — ce que la fiche du lead porte déjà (« Sur la fiche : … »),
        # lu par ``crm.selectors`` ; vide = rien de déclaré, rien d'inventé.
        from apps.crm import selectors as crm_selectors

        from . import visite_checklist as checklist

        agregat['declare'] = checklist.declare_depuis_lead(
            crm_selectors.entrees_ci_du_lead(visite.lead))
    return agregat


# ── CIQ606 — RELEVÉ C&I : DÉCLARÉ / CONSTATÉ / ÉCART ─────────────────────────
#
# Le lead DÉCLARE (colonnes CIQ1, lues par ``crm.selectors``), la visite
# CONSTATE ; l'écart est montré à l'ingénieur, jamais corrigé automatiquement
# et jamais jugé (aucun seuil : égal ou différent, point). Aucune seconde
# saisie : le constaté vient des mesures déjà relevées par la visite.

def _mesure_ci(visite, categorie, code):
    """``(valeur, motif_non_releve)`` d'une mesure d'une visite ``ci`` :
    la valeur SAISIE (``None`` si vide) et le motif si elle est « non
    relevée »."""
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    bloc = saisies.get(categorie) or {}
    valeur = bloc.get(code) if isinstance(bloc, dict) else None
    if isinstance(valeur, str) and not valeur.strip():
        valeur = None
    etats = bloc.get('_non_releves') if isinstance(bloc, dict) else None
    motif = (etats or {}).get(code) if isinstance(etats, dict) else None
    return valeur, motif


def _surface_zone(zone):
    """La surface utile d'UNE zone (m²) : ``surface_utile_m2``, sinon
    longueur × largeur ; ``None`` si aucune des deux n'est saisie."""
    surface = zone.get('surface_utile_m2')
    if surface not in (None, ''):
        return float(surface)
    longueur, largeur = zone.get('longueur_m'), zone.get('largeur_m')
    if longueur in (None, '') or largeur in (None, ''):
        return None
    return float(longueur) * float(largeur)


def _ecart_ci(declare, constate, comparables=None):
    """``False`` égal, ``True`` différent, ``None`` non comparable (l'un des
    deux manque, ou une valeur n'est pas dans ``comparables``)."""
    if declare is None or constate is None:
        return None
    if comparables is not None and (declare not in comparables
                                    or constate not in comparables):
        return None
    if isinstance(declare, (int, float)) and isinstance(constate, (int, float)):
        return round(float(declare), 2) != round(float(constate), 2)
    return declare != constate


def releve_ci_de_visite(visite, declare=None):
    """CIQ606 — le bloc ``releve_ci`` (contrat CIQ5) d'UNE visite ``ci`` :
    ``{niveau_tension, puissance_souscrite_kva, type_toiture, surface_utile,
    statut_occupation}`` chacun ``{declare, constate, ecart}`` + ``validee_le``.

    ``declare`` est lu par ``crm.selectors`` (jamais ressaisi) sauf s'il est
    fourni. Une mesure « non relevée » donne ``constate`` ``None`` et son
    motif (clé ``non_releve``). Le type de toiture se compare via la table
    CIQ603 ; plusieurs couvertures différentes ou une zone sans surface = non
    comparable (les zones restent exposées telles que saisies). EN PLUS du
    contrat, pour le moteur C&I (CIQ2) : ``visite_id``, ``zones_toiture``,
    ``trajets`` et ``non_releves`` (états à plat). Lecture SEULE."""
    from apps.crm import selectors as crm_selectors

    from . import visite_checklist as checklist

    if declare is None:
        declare = crm_selectors.releve_declare_ci(visite.lead)
    zones = zones_toiture_saisies(visite)
    constate = {}
    non_releve = {}

    tension, motif = _mesure_ci(visite, 'comptage', 'niveau_tension_constate')
    constate['niveau_tension'] = None if motif else tension
    non_releve['niveau_tension'] = motif
    puissance, motif = _mesure_ci(
        visite, 'comptage', 'puissance_souscrite_kva_constatee')
    constate['puissance_souscrite_kva'] = (
        None if motif or puissance is None else float(puissance))
    non_releve['puissance_souscrite_kva'] = motif

    couvertures = {z.get('couverture') for z in zones if z.get('couverture')}
    types = {checklist.toiture_lead_depuis_visite(c) for c in couvertures}
    types.discard(None)
    constate['type_toiture'] = next(iter(types)) if len(types) == 1 else None
    surfaces = [_surface_zone(z) for z in zones]
    constate['surface_utile'] = (
        round(sum(surfaces), 2)
        if zones and all(s is not None for s in surfaces) else None)
    # Aucune mesure de la visite ne porte le statut d'occupation : il reste
    # au lead (``ownership``) — non comparable tant qu'un constat n'existe pas.
    constate['statut_occupation'] = None

    releve = {}
    for champ in ('niveau_tension', 'puissance_souscrite_kva', 'type_toiture',
                  'surface_utile', 'statut_occupation'):
        bloc = {
            'declare': declare.get(champ),
            'constate': constate[champ],
            'ecart': _ecart_ci(
                declare.get(champ), constate[champ],
                ('bt', 'mt') if champ == 'niveau_tension' else None),
        }
        if non_releve.get(champ):
            bloc['non_releve'] = non_releve[champ]
        releve[champ] = bloc
    releve['validee_le'] = _visite_horodatage(visite.validee_le)
    releve['visite_id'] = visite.id
    releve['zones_toiture'] = zones
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    trajets = (saisies.get('cheminement') or {}).get('trajets')
    releve['trajets'] = [t for t in (trajets or []) if isinstance(t, dict)]
    releve['non_releves'] = _non_releves_plats(visite)
    # CIQ652 — le besoin de continuité DÉCLARÉ à la visite (``True`` /
    # ``False`` ; ``None`` = non renseigné ou « non relevé »). Un fait déclaré :
    # le CRM en tire une note interne, jamais un dimensionnement.
    commerce = saisies.get('site_commerce')
    commerce = commerce if isinstance(commerce, dict) else {}
    etats = commerce.get(checklist.CLE_NON_RELEVES)
    # CIQ664 — le poste de livraison RELEVÉ (transformateurs, cellule), seulement
    # pour un niveau de tension CONSTATÉ ``mt`` : c'est ce que le moteur
    # électrique lit pour dessiner l'étage MT, jamais une déduction.
    poste = saisies.get('poste_mt')
    poste = poste if isinstance(poste, dict) else {}
    releve['poste_mt'] = ({
        'cellule_protection': poste.get('cellule_protection') or None,
        'transformateurs': [t for t in (poste.get('transformateurs') or [])
                            if isinstance(t, dict)],
    } if constate['niveau_tension'] == 'mt' else None)
    releve['besoin_continuite_service'] = (
        None if isinstance(etats, dict)
        and 'besoin_continuite_service' in etats
        else commerce.get('besoin_continuite_service'))
    # CIQ5 (``retour_lead_ci`` du contrat) / CIQ660 — le cos φ et le groupe
    # électrogène RELEVÉS, pour le retour lead à la validation. Le cos φ n'est
    # repris que si sa source est connue (« seulement si `source_cos_phi` ≠
    # inconnu ») ; une mesure « non relevée » ou vide donne ``constate`` None.
    cos_phi, motif = _mesure_ci(visite, 'factures_mt', 'cos_phi_constate')
    source_cos_phi, _motif = _mesure_ci(visite, 'factures_mt', 'source_cos_phi')
    releve['cos_phi'] = {
        'constate': (None if motif or cos_phi is None
                     or source_cos_phi in (None, 'inconnu') else cos_phi),
        'source': source_cos_phi,
    }
    groupe, motif = _mesure_ci(visite, 'reactif_secours', 'groupe_kva')
    releve['groupe_kva'] = {'constate': None if motif else groupe}
    # CSV8 — la phase du compteur (monophase / triphase) relevée : retour lead
    # à la validation (``RETOUR_LEAD_CI``), « non relevé » ne remonte rien.
    phase, motif = _mesure_ci(visite, 'comptage', 'phases')
    releve['raccordement'] = {'constate': None if motif else phase}
    # R3 (fondateur 28/10/2026) — la mise à la terre existante RELEVÉE
    # (``conforme`` / ``a_creer`` / ``a_verifier``) ; aucun verdict ici (VT1) :
    # le moteur ventes décide si elle est nécessaire. « Non relevée » = None
    # + le motif.
    terre, motif = _mesure_ci(visite, 'comptage', 'mise_a_la_terre')
    releve['mise_a_la_terre'] = {
        'constate': None if motif else terre, 'motif': motif}
    return releve


def releve_ci_pour_lead(lead):
    """CIQ606 — le relevé C&I de la DERNIÈRE visite ``ci`` VALIDÉE du lead
    (bloc de ``releve_ci_de_visite``), ou ``None`` : une visite non validée
    n'est jamais reprise, une visite résidentielle non plus. La société est
    celle du lead. Lecture SEULE ; jamais mockée dans ses tests."""
    from .models import VisiteTerrain

    if lead is None:
        return None
    visite = _reference_validee(lead.company_id, lead.id,
                                gabarit=VisiteTerrain.Gabarit.CI)
    if visite is None:
        return None
    return releve_ci_de_visite(visite)


def mesures_point_eau_pour_lead(visite):
    """AGR413 — les mesures SAISIES d'un relevé du point d'eau, ``{categorie:
    {code: valeur}}``, ou ``{}`` pour une visite toiture.

    Seules les valeurs réellement saisies sortent (``False`` et ``0``
    compris ; ``None`` et la chaîne vide jamais) : une mesure vide n'efface
    donc jamais rien côté lead. Voyage dans l'événement ``visite_validee``
    (kwarg ``mesures_point_eau``) ; le moteur agricole lit par ici les
    mesures sans colonne Lead (niveau dynamique, refoulement, conduite).
    Fonction PURE sur l'objet reçu (aucune requête)."""
    from . import visite_checklist as checklist

    if _gabarit(visite) != checklist.GABARIT_POINT_EAU:
        return {}
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}
    rendu = {}
    for cat in checklist.categories(checklist.GABARIT_POINT_EAU):
        valeurs = saisies.get(cat['categorie'])
        valeurs = valeurs if isinstance(valeurs, dict) else {}
        bloc = {champ['code']: valeurs[champ['code']]
                for champ in cat['mesures']
                if _releve_valeur_saisie(valeurs.get(champ['code']))}
        if bloc:
            rendu[cat['categorie']] = bloc
    return rendu


def visite_point_eau_validee_du_lead(lead):
    """AGR121 — la DERNIÈRE visite « relevé du point d'eau » VALIDÉE du lead,
    ou ``None``. Porte de lecture du moteur agricole ventes (jamais
    ``visites.models``) ; ses mesures se lisent ensuite par
    :func:`mesures_point_eau_pour_lead`. Société = celle du LEAD."""
    from . import visite_checklist as checklist

    if lead is None or getattr(lead, 'pk', None) is None:
        return None
    return _reference_validee(lead.company_id, lead.id,
                              gabarit=checklist.GABARIT_POINT_EAU)


def leads_a_point_eau_valide(company_id, lead_ids):
    """ERR-APRF-LISTE-LEADS-POINT-EAU-N1 — l'ensemble des leads dont la visite de
    référence « relevé du point d'eau » est VALIDÉE, en UNE requête : même règle
    que :func:`visite_point_eau_validee_du_lead`, pour une page de liste."""
    from . import visite_checklist as checklist
    from .models import VisiteTerrain

    lignes = VisiteTerrain.objects.filter(
        company_id=company_id, lead_id__in=lead_ids,
        gabarit=checklist.GABARIT_POINT_EAU,
    ).exclude(
        statut__in=(VisiteTerrain.Statut.BROUILLON, VisiteTerrain.Statut.ANNULEE),
    ).order_by('lead_id', '-id').distinct('lead_id').values_list('lead_id', 'statut')
    return {lead_id for lead_id, statut in lignes
            if statut == VisiteTerrain.Statut.VALIDEE}


def texture_toit_pour_lead(lead):
    """VT12 — la texture de toit CALÉE d'un lead, ou des valeurs nulles.

    C'est la porte par laquelle le reste de l'ERP (atelier 3D/calepinage,
    carte de la fiche lead) lit le toit réaliste SANS rien connaître du module
    visite : il demande « la texture de ce lead », pas « la visite n° 7 ».

    Règles :

    * seule une visite **VALIDÉE** (feu vert du bureau d'études) compte — une
      visite encore en cours ou renvoyée ne doit jamais peindre un toit ;
    * la référence doit être validée (un renvoi retire la texture) ; validée
      sans photo, c'est la dernière validée qui en a une (ACVI100, ``-id`` :
      déterministe, aucune horloge) ;
    * la société vient du LEAD, jamais de la requête — une visite d'une autre
      société ne peut structurellement pas sortir d'ici ;
    * sans visite validée, ou sans image assemblée, les MÊMES clés sortent à
      ``None`` — l'appelant n'a jamais à distinguer deux formes de réponse, et
      rien n'est inventé pour combler le vide.
    """
    from .models import VisiteTerrain

    vide = {'visite_id': None, 'url': None, 'texture_calage': None}
    if lead is None:
        return vide
    visite = _reference_validee(lead.company_id, lead.id)
    if visite is not None and not visite.photo_toit_key:
        visite = _visites_du_lead(lead.company_id, lead.id).filter(
            statut=VisiteTerrain.Statut.VALIDEE,
        ).exclude(photo_toit_key='').order_by('-id').first()
    if visite is None:
        return vide
    return {
        'visite_id': visite.id,
        'url': f'/api/django/visites/visites/{visite.id}/photo-toit/',
        'texture_calage': visite.texture_calage,
    }


def recap_visite_terrain(visite):
    """VT12 — le récap COURT (FR) écrit en retour sur ``Lead.visite_notes``.

    Ne contient QUE des valeurs réellement saisies : une mesure absente est
    OMISE de la phrase, jamais remplacée par un défaut forfaitaire (règle
    « zéro chiffre inventé »). Si rien n'a été relevé, seule la ligne de date
    sort — et si même la date manque, la phrase la tait aussi.
    """
    saisies = visite.mesures if isinstance(visite.mesures, dict) else {}

    def valeur(categorie, code):
        bloc = saisies.get(categorie) or {}
        brute = bloc.get(code)
        if brute is None or brute == '':
            return None
        return brute

    def nombre(categorie, code):
        brute = valeur(categorie, code)
        if brute is None:
            return None
        try:
            flottant = float(brute)
        except (TypeError, ValueError):
            return None
        entier = int(flottant)
        return str(entier) if flottant == entier else f'{flottant:g}'

    morceaux = []
    if _gabarit(visite) == 'point_eau':
        # AGR412 — relevé du point d'eau : les SEULES valeurs saisies, jamais
        # un défaut ni une mesure de toit.
        source = valeur('point_eau', 'source_eau')
        if source:
            morceaux.append(source)
        niveau = nombre('point_eau', 'niveau_statique_m')
        if niveau:
            morceaux.append(f'niveau statique {niveau} m')
        elif valeur('point_eau', 'niveau_non_mesurable') is True:
            morceaux.append('niveau non mesurable')
        debit = nombre('point_eau', 'debit_mesure_m3h')
        if debit:
            morceaux.append(f'débit {debit} m³/h')
        elif valeur('point_eau', 'debit_non_mesurable') is True:
            morceaux.append('débit non mesurable')
        profondeur = nombre('point_eau', 'profondeur_forage_m')
        if profondeur:
            morceaux.append(f'forage {profondeur} m')
        electricite = valeur('electricite', 'electricite_sur_place')
        if electricite:
            morceaux.append(f'électricité {electricite}')
        distance = nombre('site_pv', 'distance_forage_champ_m')
        if distance:
            morceaux.append(f'pose à {distance} m du forage')
        autorisation = valeur('administratif', 'autorisation_prelevement')
        if autorisation:
            morceaux.append(f'autorisation ABH {autorisation}')
        moment = visite.date_realisee or visite.date_prevue
        entete = "Relevé du point d'eau validé"
        if moment is not None:
            entete += f' — réalisé le {moment.strftime("%d/%m/%Y")}'
        if not morceaux:
            return entete + '.'
        return entete + ' : ' + ', '.join(morceaux) + '.'
    if _gabarit(visite) == 'ci':
        # CIQ600 — relevé d'un site professionnel : seules les valeurs
        # réellement saisies, jamais une mesure résidentielle ni un défaut.
        calibre = nombre('tableau_general', 'calibre_a')
        if calibre:
            morceaux.append(f"appareil de tête {calibre} A")
        tension = valeur('comptage', 'niveau_tension_constate')
        if tension:
            morceaux.append(f'tension {tension}')
        puissance = nombre('comptage', 'puissance_souscrite_kva_constatee')
        if puissance:
            morceaux.append(f'puissance souscrite {puissance} kVA')
        # CIQ602 — zones de toiture saisies ; le fibrociment pose le drapeau
        # (précaution : aucune réglementation citée).
        zones = zones_toiture_saisies(visite)
        if zones:
            morceaux.append(f'{len(zones)} zone(s) de toiture')
        fibro = [z.get('libelle') or z.get('id') or 'zone'
                 for z in zones if z.get('fibrociment')
                 or z.get('couverture') == 'fibrociment']
        if fibro:
            morceaux.append('amiante possible — diagnostic requis ('
                            + ', '.join(str(nom) for nom in fibro) + ')')
        # CIQ601 — une mesure « non relevée » se dit « non vérifié (motif) »,
        # jamais avec une valeur par défaut.
        from . import visite_checklist as checklist

        connus = {
            cat['categorie']: {m['code']: m for m in cat['mesures']}
            for cat in checklist.categories(
                'ci', **contexte_checklist(visite))}
        for cle, motif in _non_releves_plats(visite).items():
            categorie_code, _, reste = cle.partition('.')
            libelle = checklist.libelle_cle_non_releve(
                connus.get(categorie_code, {}), reste)
            if libelle:
                morceaux.append(
                    f'{libelle} non vérifié '
                    f'({checklist.MOTIFS_NON_RELEVE[motif]})')
        moment = visite.date_realisee or visite.date_prevue
        entete = 'Relevé du site professionnel validé'
        if moment is not None:
            entete += f' — réalisé le {moment.strftime("%d/%m/%Y")}'
        if not morceaux:
            return entete + '.'
        return entete + ' : ' + ', '.join(morceaux) + '.'
    longueur = nombre('toiture', 'longueur_m')
    largeur = nombre('toiture', 'largeur_m')
    if longueur and largeur:
        morceaux.append(f'zone utile {longueur} × {largeur} m')
    if valeur('toiture', 'toit_plat') is True:
        morceaux.append('toit plat')
    else:
        pente = nombre('toiture', 'pente_deg')
        if pente:
            morceaux.append(f'pente {pente}°')
    orientation = valeur('toiture', 'orientation')
    if orientation:
        morceaux.append(f'orientation {orientation}')
    couverture = valeur('toiture', 'type_couverture')
    if couverture:
        morceaux.append(f'couverture {couverture}')
    calibre = nombre('tableau', 'calibre_disjoncteur_a')
    if calibre:
        morceaux.append(f'disjoncteur {calibre} A')
    alimentation = valeur('tableau', 'type_alimentation')
    if alimentation:
        morceaux.append(f'alimentation {alimentation}')

    moment = visite.date_realisee or visite.date_prevue
    entete = 'Visite technique validée'
    if moment is not None:
        entete += f' — réalisée le {moment.strftime("%d/%m/%Y")}'
    if not morceaux:
        return entete + '.'
    return entete + ' : ' + ', '.join(morceaux) + '.'


# ── VISITE-CADENCE — CE QUE LE CRM A LE DROIT DE LIRE DE LA VISITE ───────────
#
# Doctrine fondateur (15/09/2026) : la visite technique est une ÉTAPE DU SUIVI
# COMMERCIAL, placée APRÈS l'envoi du devis. La fiche lead doit donc montrer
# les visites du dossier, et le retour du terrain doit redescendre dans son
# historique.
#
# Ces deux lectures sont la PORTE de cette app vers le CRM (frontière M3) :
# ``apps.crm`` les appelle, il n'importe JAMAIS ``apps.visites.models``. Et
# elles ne portent aucune garde de visibilité : la portée dure « mes visites »
# (VTA6) est celle de l'APP TERRAIN, sur SES routes ; la fiche lead, elle, est
# déjà gardée par la portée CRM de l'appelant — la recopier ici masquerait à un
# responsable CRM les visites de son propre dossier.

def _retour_commentaires_photos(visite):
    """Les commentaires de photos NON VIDES, avec le LIBELLÉ de leur slot.

    Le libellé (« Vue d'ensemble du toit ») plutôt que le code (``toit_vue``) :
    la phrase part dans le chatter du lead, lu par des commerciaux qui ne
    connaissent pas la nomenclature de la checklist. Un slot inconnu (photo
    d'une version antérieure de la checklist) garde son code plutôt que de
    disparaître — on ne perd jamais un commentaire du terrain.
    """
    from . import visite_checklist as checklist

    lignes = []
    for media in _medias_tries(visite):
        commentaire = (media.commentaire or '').strip()
        if not commentaire:
            continue
        declaration = checklist.slot(media.slot_code)
        libelle = (declaration or {}).get('libelle') or media.slot_code
        lignes.append({'slot': libelle, 'commentaire': commentaire})
    return lignes


def retour_visite(visite):
    """Le RETOUR TERRAIN d'une visite — payload de ``visite_terminee``.

    ``{'notes': str, 'commentaires_photos': [{'slot', 'commentaire'}],
    'nb_photos': int}``. C'est le TEXTE LIBRE du technicien : exactement ce que
    ``recap_visite_terrain`` (mesures seules) ne transporte pas, et qui restait
    donc enfermé dans l'app terrain. Rien n'est inventé ni complété : un retour
    muet sort avec des valeurs vides, et l'abonné le dit tel quel.
    """
    # ACVI55 — ``retour_terrain`` (wizard) : jamais ``notes``, qui porte la
    # planification et les lignes système. La clé du signal reste ``notes``.
    return {
        'notes': (visite.retour_terrain or '').strip(),
        'commentaires_photos': _retour_commentaires_photos(visite),
        'nb_photos': visite.medias.count(),
    }


def ligne_visite_pour_lead(visite):
    """UNE ligne de l'onglet « Visites » de la fiche lead (côté CRM).

    ``retour_disponible`` dit s'il y a du TEXTE LIBRE à lire (notes du
    technicien ou commentaire sur au moins une photo) — jamais « il existe une
    visite » : l'écran s'en sert pour proposer d'ouvrir le retour, et une
    pastille qui ouvrirait sur du vide serait un mensonge d'interface.
    """
    commercial = visite.commercial
    nom = ''
    if commercial is not None:
        nom = (commercial.get_full_name() or commercial.username or '')
    return {
        'id': visite.id,
        'statut': visite.statut,
        'statut_libelle': visite.get_statut_display(),
        'date_prevue': (visite.date_prevue.isoformat()
                        if visite.date_prevue else None),
        'date_realisee': (visite.date_realisee.isoformat()
                          if visite.date_realisee else None),
        'commercial_nom': nom,
        # ACVI55 — les deux écrans la lisent comme « Retour terrain ».
        'notes': visite.retour_terrain or '',
        'retour_disponible': bool(
            (visite.retour_terrain or '').strip()
            or _retour_commentaires_photos(visite)),
        # AVIS320 — le créneau et le lien de l'écran de la visite.
        'heure_debut': _heure_hhmm(visite.heure_debut),
        'duree_minutes': visite.duree_minutes,
        'url': f'/visites/{visite.id}',
    }


def visites_recentes_par_lead(company, lead_ids):
    """D2 — la visite technique la PLUS RÉCENTE de CHAQUE lead de ``lead_ids``,
    en UNE requête (jamais une par lead : la file du jour coûtait 2 requêtes
    PAR lead ayant une visite — mesuré 11 requêtes pour 1 lead, 21 pour 6).

    Rend ``{lead_id: {'id', 'retour_disponible'}}`` — seuls les leads qui ONT
    au moins une visite y figurent ; un lead absent de ce ``dict`` n'en a
    aucune. Bornée par ``company`` (jamais une société lue d'une requête,
    même discipline que ``visites_pour_lead``).

    Tri IDENTIQUE à ``visites_pour_lead`` (« la plus récente d'abord ») mais
    écrit avec ``F('date_prevue').desc(nulls_last=True)`` — PAS le
    ``'-date_prevue'`` nu de Django : sous Postgres, un DESC nu met les NULL
    EN TÊTE, ce qui ferait passer une visite SANS date prévue devant une
    visite plus récente et RÉELLEMENT datée. ``-id`` départage ensuite les
    égalités (même stabilité que ``visites_pour_lead``).
    """
    from django.db.models import F

    from .models import VisiteTerrain

    lead_ids = [lid for lid in set(lead_ids) if lid is not None]
    if not lead_ids:
        return {}
    visites = (VisiteTerrain.objects
               .filter(company=company, lead_id__in=lead_ids)
               .select_related('commercial')
               .prefetch_related('medias')
               .order_by('lead_id', F('date_prevue').desc(nulls_last=True),
                         '-id'))
    resultat = {}
    for visite in visites:
        if visite.lead_id in resultat:
            # Déjà la plus récente de ce lead (premier rang de son groupe,
            # l'ordre ci-dessus le garantit) — les suivantes sont ignorées.
            continue
        ligne = ligne_visite_pour_lead(visite)
        resultat[visite.lead_id] = {
            'id': ligne['id'], 'retour_disponible': ligne['retour_disponible'],
        }
    return resultat


def nombre_visites_planifiees(company, lead_ids, *, depuis):
    """COCKPIT-CONTRÔLE (30/09/2026) — combien de visites techniques ont été
    PLANIFIÉES depuis ``depuis`` (instant aware) sur les leads ``lead_ids``
    (un itérable ou une sous-requête d'identifiants), pour le bloc
    « Contrôle du suivi » du CRM — un RÉSULTAT lu à côté de l'effort.

    Planifiée = créée sur la période avec une date prévue encore posée : un
    rendez-vous annulé (``annuler_rendez_vous`` vide ``date_prevue``, SUIVI
    E4) ne compte pas. Bornée par ``company`` ; lecture cross-app pour
    ``apps.crm`` (frontière M3 : il n'importe jamais ces modèles). UN COUNT."""
    from .models import VisiteTerrain

    return VisiteTerrain.objects.filter(
        company=company, lead_id__in=lead_ids, created_at__gte=depuis,
        date_prevue__isnull=False).count()


def lead_ids_visite_a_venir(company_id, today):
    """ACVI65 — les leads qui ont une visite À VENIR : brouillon ou en cours,
    datée d'aujourd'hui ou plus tard (une sous-requête d'identifiants). Lecture
    cross-app pour ``apps.crm`` (frontière M3)."""
    from .models import VisiteTerrain

    return VisiteTerrain.objects.filter(
        company_id=company_id, date_prevue__gte=today,
        statut__in=(VisiteTerrain.Statut.BROUILLON,
                    VisiteTerrain.Statut.EN_COURS),
    ).values('lead_id')


def visites_export_dsr(company, lead_ids):
    """ASOC67 — export DSR des visites des leads ``lead_ids`` (société bornée)."""
    from .models import VisiteTerrain
    return [{'id': v.pk, 'lead': v.lead_id, 'statut': v.statut, 'notes': v.notes or '',
             'date_prevue': v.date_prevue.isoformat() if v.date_prevue else None,
             'retour_terrain': v.retour_terrain or ''} for v in VisiteTerrain.objects.filter(
                company=company, lead_id__in=list(lead_ids)).order_by('pk')]


def visites_pour_lead(lead):
    """Les visites techniques d'un lead, de la PLUS RÉCENTE à la plus ancienne.

    Bornée par la SOCIÉTÉ DU LEAD (jamais une société lue d'une requête) : une
    visite d'un autre locataire ne peut structurellement pas sortir d'ici. Un
    lead absent rend une liste vide plutôt qu'une exception — l'onglet d'une
    fiche ne casse jamais la fiche.

    Tri : ``-date_prevue`` puis ``-id``, donc STABLE et déterministe même quand
    plusieurs visites partagent la même date (ou n'en ont aucune).
    """
    from .models import VisiteTerrain

    if lead is None:
        return []
    visites = (VisiteTerrain.objects
               .filter(lead=lead, company_id=lead.company_id)
               .select_related('commercial')
               .prefetch_related('medias')
               .order_by('-date_prevue', '-id'))
    return [ligne_visite_pour_lead(visite) for visite in visites]


def visites_visibles(user, *, base=None, mine=False):
    """LA portée de lecture des visites d'un compte (VTA6 + ACVI8) — une seule
    copie, lue par le viewset (``get_queryset``) ET par tout ce que l'assistant
    sert (agenda, fiche, libellés, charge) : un GET sur la visite d'un collègue
    rend 404, jamais 403.

    * sans ``visites_valider`` : SES visites seulement (``commercial=user``) ;
    * avec ``visites_valider`` : l'équipe — les visites des leads en portée du
      compte (ACVI8, D-ACVI-3) et celles qui lui sont assignées ; le bureau
      d'études dédié (``visites_valider`` sans ``visites_modifier``) voit toute
      la société ;
    * ``mine`` (le ``?mine=1`` historique) RESTREINT encore un valideur à ses
      propres visites, il n'élargit jamais la portée de personne.

    ``base`` : le queryset de départ (le viewset passe le sien, déjà borné à la
    société) ; absent, toutes les visites de la société de ``user``.
    """
    from core.mixins import company_qs
    from core.permissions import _user_has_or_legacy

    from .models import VisiteTerrain

    if base is None:
        base = company_qs(
            VisiteTerrain.objects.select_related('lead', 'commercial'), user)
    if not _user_has_or_legacy(user, 'visites_valider'):
        return base.filter(commercial=user)
    if _user_has_or_legacy(user, 'visites_modifier'):
        from apps.crm import selectors as crm_selectors
        base = (base.filter(
            lead__in=crm_selectors.leads_en_portee(user).values('pk'))
            | base.filter(commercial=user))
    if mine:
        base = base.filter(commercial=user)
    return base


def lead_ids_des_visites_assignees(user):
    """D-ACAL-106 — les identifiants des leads dont une visite est ASSIGNÉE à
    ``user`` (``commercial=user``, sa société seule), en sous-requête.

    Lu par ``apps.calepinage`` : le technicien qui monte sur le toit ouvre le
    calepinage du lead de SA visite, même quand ce lead appartient à un
    commercial hors de sa portée.
    """
    from .models import VisiteTerrain

    company_id = getattr(user, 'company_id', None)
    if company_id is None or not getattr(user, 'pk', None):
        return VisiteTerrain.objects.none().values('lead_id')
    return lead_ids_des_visites_assignees_a(company_id, [user.pk])


def lead_ids_des_visites_assignees_a(company_id, user_ids):
    """D-ACAL-126 — les identifiants des leads dont une visite de ``company_id``
    est ASSIGNÉE à l'un des comptes ``user_ids`` (l'assigné de la VISITE, jamais
    le propriétaire du lead), en sous-requête. Société absente ou liste vide :
    aucune ligne."""
    from .models import VisiteTerrain

    ids = [pk for pk in (user_ids or ()) if pk]
    if company_id is None or not ids:
        return VisiteTerrain.objects.none().values('lead_id')
    return VisiteTerrain.objects.filter(
        company_id=company_id, commercial_id__in=ids).values('lead_id')


#: AVIS3 — plafond des lignes de la forme courte (une fiche client ou un
#: chantier n'en porte jamais autant ; protège un appel sans filtre).
LIMITE_RESUME = 200


def visites_filtrees(company, base=None, *, lead_id=None, client_id=None,
                     installation_id=None):
    """AVIS3 — les visites de ``company`` (ou de ``base``, déjà bornée par la
    portée du lecteur) d'un lead, d'un client (via le client du lead) ou d'un
    chantier (via le client du chantier, lu par ``installations.selectors``),
    de la plus récente à la plus ancienne (sans date en dernier). Un chantier
    inconnu ou sans client ne rend aucune visite."""
    from django.db.models import F

    from .models import VisiteTerrain

    if base is None:
        base = (VisiteTerrain.objects.filter(company=company)
                .select_related('lead', 'commercial')
                .prefetch_related('medias__attachment'))
    if lead_id is not None:
        base = base.filter(lead_id=lead_id)
    if client_id is not None:
        base = base.filter(lead__client_id=client_id)
    if installation_id is not None:
        from apps.installations import selectors as installations

        client_du_chantier = installations.chantier_client_id(
            company, installation_id)
        if client_du_chantier is None:
            return base.none()
        base = base.filter(lead__client_id=client_du_chantier)
    return (base.prefetch_related('medias__attachment')
            .order_by(F('date_prevue').desc(nulls_last=True), '-id'))


def ligne_resume_visite(visite):
    """AVIS3 — UNE ligne de la forme courte « résumé de visite »
    (``contract_samples/visite_resume.json``) : de quoi montrer la visite sur
    une fiche client ou un chantier, sans prix."""
    from .models import VisiteTerrain

    medias = _medias_tries(visite)
    commercial = visite.commercial
    lead = visite.lead
    return {
        'id': visite.id,
        'statut': visite.statut,
        'statut_libelle': VisiteTerrain.Statut(visite.statut).label,
        'gabarit': _gabarit(visite),
        'date_prevue': (visite.date_prevue.isoformat()
                        if visite.date_prevue else None),
        'heure_debut': _heure_hhmm(visite.heure_debut),
        'duree_minutes': visite.duree_minutes,
        'technicien': None if commercial is None else {
            'id': commercial.id,
            'nom': commercial.get_full_name() or commercial.username,
        },
        'completude_pourcent': _completude_visite(visite, medias)['pourcent'],
        'photos_count': len(medias),
        'validee_le': _visite_horodatage(visite.validee_le),
        'url': f'/visites/{visite.id}',
        # AVIS320 — QUI : le planning dit le client et la ville, plus « Visite #60 ».
        'lead_nom': _nom_lead(lead) if lead is not None else '',
        'ville': (lead.ville or '') if lead is not None else '',
    }


def visites_resume(company, *, lead_id=None, client_id=None,
                   installation_id=None, base=None):
    """AVIS3 — LE sélecteur de la forme courte : les lignes
    ``ligne_resume_visite`` des visites d'un lead, d'un client ou d'un
    chantier, par date décroissante. ``base`` : un queryset déjà borné par la
    portée du lecteur (``visites_visibles``) — la vue le passe toujours ; une
    autre app qui lit pour le compte de la société entière l'omet. Les autres
    apps (fiche client, chantier) lisent par CE sélecteur, jamais le modèle."""
    visites = visites_filtrees(
        company, base, lead_id=lead_id, client_id=client_id,
        installation_id=installation_id)
    return [ligne_resume_visite(visite)
            for visite in visites[:LIMITE_RESUME]]


def visites_pour_calendrier(company, debut, fin, user):
    """AVIS4 — les visites planifiées entre ``debut`` et ``fin`` (dates, ou
    datetimes réduites à leur jour ; bornes comprises), dans la forme d'une
    entrée de calendrier (``contract_samples/calendrier_visite.json``) que le
    reporting lit. Portée = ``visites_visibles(user)`` (sans ``visites_valider``,
    ses seules visites) ; jamais une société étrangère ; les visites annulées
    et sans date n'ont pas de place au calendrier. Une visite SANS heure est
    « journée entière » (``debut``/``fin`` = le jour) ; avec heure, ``debut`` et
    ``fin`` sont des datetimes ISO du fuseau du projet (durée absente : celle
    du gabarit, ``services.DUREE_PAR_DEFAUT_MIN``)."""
    import datetime

    from .models import VisiteTerrain
    from .services import DUREE_PAR_DEFAUT_MIN

    jour = datetime.datetime
    debut = debut.date() if isinstance(debut, jour) else debut
    fin = fin.date() if isinstance(fin, jour) else fin
    base = (VisiteTerrain.objects
            .filter(company=company, date_prevue__gte=debut,
                    date_prevue__lte=fin)
            .exclude(statut=VisiteTerrain.Statut.ANNULEE)
            .select_related('lead', 'commercial'))
    visites = visites_visibles(user, base=base).order_by(
        'date_prevue', 'heure_debut', 'id')
    entrees = []
    for visite in visites:
        commercial = visite.commercial
        entree_debut = _debut_prevu(visite)
        if entree_debut is None:
            valeur_debut = valeur_fin = visite.date_prevue.isoformat()
        else:
            duree = (visite.duree_minutes if visite.duree_minutes is not None
                     else DUREE_PAR_DEFAUT_MIN.get(_gabarit(visite), 60))
            valeur_debut = entree_debut.isoformat()
            valeur_fin = (entree_debut
                          + datetime.timedelta(minutes=duree)).isoformat()
        entrees.append({
            'type': 'visite',
            'id': visite.id,
            'titre': f'Visite — {_nom_complet_lead(visite.lead)}',
            'debut': valeur_debut,
            'fin': valeur_fin,
            'journee_entiere': entree_debut is None,
            'technicien': None if commercial is None else {
                'id': commercial.id,
                'nom': commercial.get_full_name() or commercial.username,
            },
            'statut': visite.statut,
            'statut_libelle': VisiteTerrain.Statut(visite.statut).label,
            'url': f'/visites/{visite.id}',
        })
    return entrees


def ligne_visite_terrain(visite):
    """UNE ligne de la liste ``GET /visites/visites/`` (badge de complétude)."""
    completude = _completude_visite(visite)
    manquants_count = completude['total'] - completude['faits']
    lead = visite.lead
    nom = _nom_lead(lead)
    return {
        'id': visite.id,
        'lead': visite.lead_id,
        'lead_nom': nom,
        'ville': lead.ville or '',
        'statut': visite.statut,
        'date_prevue': (visite.date_prevue.isoformat()
                        if visite.date_prevue else None),
        'complet': manquants_count == 0,
        'manquants_count': manquants_count,
        # AVIS320 — QUAND et QUI : créneau, technicien, complétude chiffrée.
        'heure_debut': _heure_hhmm(visite.heure_debut),
        'duree_minutes': visite.duree_minutes,
        'technicien': _nom_technicien(visite.commercial),
        'completude_pourcent': completude['pourcent'],
    }


# -- VTA6 -- "MA JOURNEE" : L'ACCUEIL DE L'APP --------------------------------
#
# Recherche field-service : l'ecran d'accueil d'un terrain est SA JOURNEE, pas
# un tableau de bord. Le serveur compose la liste ; le front n'invente rien --
# ``complet`` et ``manquants_count`` viennent d'ici, comme dans la liste.
#
# Contrat : ``apps/visites/contract_samples/ma_journee.json``.

def ligne_ma_journee(visite):
    """UNE carte de "Ma journee" (contrat ``ma_journee.json``)."""
    lead = visite.lead
    nom = _nom_lead(lead)
    completude = _completude_visite(visite)
    manquants_count = completude['total'] - completude['faits']
    return {
        'id': visite.id,
        'lead_nom': nom,
        'ville': lead.ville or '',
        'adresse': lead.adresse or '',
        'gps_lat': _visite_decimal(lead.gps_lat),
        'gps_lng': _visite_decimal(lead.gps_lng),
        'date_prevue': (visite.date_prevue.isoformat()
                        if visite.date_prevue else None),
        'statut': visite.statut,
        'en_route_le': _visite_horodatage(visite.en_route_le),
        'arrivee_le': _visite_horodatage(visite.arrivee_le),
        'complet': manquants_count == 0,
        'manquants_count': manquants_count,
        # AVIS47 — le créneau (mêmes formats que l'agrégat AVIS2).
        'heure_debut': _heure_hhmm(visite.heure_debut),
        'duree_minutes': visite.duree_minutes,
        'fin_prevue': _fin_prevue(visite),
        # AVIS320 — le type de visite et l'avancement en points (mêmes nombres
        # que ``completude.faits`` / ``total`` de l'agrégat).
        'gabarit': _gabarit(visite),
        'points_faits': completude['faits'],
        'points_total': completude['total'],
    }


def ma_journee(visites, *, aujourdhui):
    """La journee d'un terrain : les visites DU JOUR + celles EN RETARD.

    ``visites`` est un queryset DEJA scope (societe + portee dure "mes
    visites") -- ce selector ne decide d'aucune permission, il compose.
    ``aujourdhui`` est une date passee par l'appelant (la vue la lit sur
    l'horloge serveur, dans le fuseau du projet) : aucune horloge n'est lue
    ici, ce qui rend la fonction testable sans dependre du jour ou le test
    tourne.

    EN RETARD = une visite dont la date prevue est PASSEE et qui n'est ni
    terminee, ni validee. Une visite SANS date prevue n'est jamais "en
    retard" : on ne peut pas etre en retard sur un rendez-vous qu'on n'a pas
    pris (elle reste visible dans la liste complete de l'app).
    """
    import datetime

    from .models import VisiteTerrain

    closes = (VisiteTerrain.Statut.TERMINEE, VisiteTerrain.Statut.VALIDEE)
    du_jour = visites.filter(date_prevue=aujourdhui)
    en_retard = (visites
                 .filter(date_prevue__lt=aujourdhui)
                 .exclude(statut__in=closes))
    lignes = sorted(
        list(en_retard) + list(du_jour),
        # Les retards d'abord (la dette la plus ancienne en tete), puis le
        # jour ; tri DETERMINISTE (l'id departage), jamais laisse au SGBD.
        # AVIS47 — dans le jour, par heure de début, sans heure en dernier.
        key=lambda visite: (visite.date_prevue or aujourdhui,
                            visite.heure_debut is None,
                            visite.heure_debut or datetime.time.min,
                            visite.id))
    return {
        'date': aujourdhui.isoformat(),
        'en_retard_count': en_retard.count(),
        'visites': [ligne_ma_journee(visite) for visite in lignes],
    }


def ma_journee_du_commercial(company, user, *, aujourdhui):
    """AIC35 — SA journée (visites du jour + en retard dont ``user`` est le
    commercial), société bornée : la porte de lecture cross-app pour
    ``apps.crm`` (digest du matin de l'assistant), même règle « mes visites »
    que ``MaJourneeView`` sans ``?tous``. Lecture seule."""
    from .models import VisiteTerrain

    visites = (VisiteTerrain.objects
               .select_related('lead', 'commercial')
               .prefetch_related('medias__attachment')
               .filter(company=company, commercial=user))
    return ma_journee(visites, aujourdhui=aujourdhui)


def brief_visites(user, aujourdhui):
    """Copilote vague 2 (BRF) — le bloc « visites de l'équipe » du point du
    matin, pour ``user`` : ``{sans_technicien, a_valider, en_retard,
    plus_ancienne_a_valider_le, lignes[≤ 5], lien}`` — des compteurs entiers, la
    date ISO de la plus ancienne visite à valider (``None`` s'il n'y en a pas),
    et au plus 5 lignes de la forme de ``contract_samples/assistant_agenda.json``.
    ``None`` pour un compte qui ne valide pas les visites (``visites_valider``) :
    c'est le droit de lire le bloc. Portée de l'écran (``visites_visibles``).
    Lecture seule ; deux agrégats et au plus 5 lignes (``aujourdhui`` : la date
    du jour, passée par l'appelant)."""
    from . import assistant

    return assistant.brief_visites(user, aujourdhui)


def visites_validees_sans_calepinage(company, depuis):
    """Copilote vague 2 (BRF) — les visites VALIDÉES depuis ``depuis`` (date ou
    horodatage) dans ``company``, au plus une par lead (la plus récente),
    la plus récente d'abord : ``[{visite_id, lead_id, lead_nom, validee_le,
    a_faire: 'preparer_calepinage', lien}]``. Ce sont les CANDIDATS « visite
    validée, calepinage à préparer » : le calepinage n'est jamais lu ici
    (frontière M3), l'appelant écarte les leads qui ont déjà un calepinage ouvert
    (via les selectors du calepinage) et applique sa propre portée de leads."""
    from . import assistant

    return assistant.visites_validees(company, depuis)


# -- CALX363 -- LA PORTE VISITE TECHNIQUE -> CALEPINAGE ------------------------
#
# Jusqu'ici la seule porte de sortie de cette app vers le reste de l'ERP etait
# ``texture_toit_pour_lead`` (une image) : les MESURES que le commercial a
# relevees sur le toit et les PHOTOS de la checklist ne sortaient nulle part,
# et le concepteur du calepinage les ressaisissait. ``releve_pour_calepinage``
# est cette porte, sur le MEME patron de bornage : le calepinage demande « le
# releve de ce lead », il ne connait ni ``VisiteTerrain`` ni ``VisiteMedia``
# (``apps.calepinage`` n'importe jamais ``apps.visites.models``).
#
# Contrat partage (PACT10) : ``apps/calepinage/contract_samples/
# calepinage_releve_visite.json`` — cette lecture en sert ``visite_id``,
# ``validee_le``, ``mesures``, ``photos`` et ``motif_absence`` ; ``deja_repris``
# et ``releve`` appartiennent a l'action du calepinage (CALX364), qui seule
# sait si CE calepinage a deja repris la visite.

#: Les deux raisons d'absence, publiees TELLES QUELLES par l'onglet de reprise
#: (CALX365) : il nomme ce qui manque au lieu d'afficher un vide muet. La
#: seconde est recopiee mot pour mot dans ``exemple_vide`` du contrat.
MOTIF_AUCUNE_VISITE = (
    "Aucune visite technique n'a été faite pour ce lead : il n'y a ni mesure "
    'ni photo de terrain à reprendre.')
MOTIF_VISITE_NON_VALIDEE = (
    "La visite technique de ce lead n'est pas encore validée par le bureau "
    "d'études : ses mesures et ses photos ne sont pas reprises tant que le "
    'feu vert n\'est pas donné.')

#: L'unite DECLAREE par le libelle d'une mesure de la checklist — la
#: parenthese finale (« Longueur de la zone utile (m) » -> « m »). La
#: checklist reste la seule autorite : aucune unite n'est ecrite ici.
_UNITE_DU_LIBELLE = re.compile(r'\(([^()]+)\)\s*$')


def _releve_unite(champ):
    """L'unite d'une mesure NOMBRE, lue dans son libelle — ``None`` sinon.

    Un choix, un booleen, un texte ou un nombre sans unite declaree (le
    nombre d'emplacements libres) n'a PAS d'unite : ``None`` le dit, rien
    n'est suppose.
    """
    from . import visite_checklist as checklist

    if champ.get('nature') != checklist.NOMBRE:
        return None
    trouve = _UNITE_DU_LIBELLE.search(champ.get('libelle') or '')
    return trouve.group(1).strip() if trouve else None


def _releve_valeur_saisie(valeur):
    """Vrai si la valeur a REELLEMENT ete saisie (``False`` et ``0`` compris).

    ``None``, la chaine vide ou une chaine d'espaces = « non relevee » :
    la mesure est alors OMISE, jamais servie a ``None``.
    """
    if valeur is None:
        return False
    if isinstance(valeur, str) and not valeur.strip():
        return False
    return True


def _releve_mesures_saisies(mesures_json):
    """Les mesures SAISIES d'une visite, dans l'ordre de la checklist.

    ``mesures_json`` est le JSON stocke (``{categorie: {code: valeur}}``).
    Chaque mesure DECLAREE et reellement saisie sort en
    ``{code, libelle, valeur, unite}`` ; une mesure vide est OMISE (jamais
    ``valeur: None``) et une cle inconnue de la checklist n'est pas servie
    (la checklist est la seule autorite sur ce qui est une mesure). Aucune
    valeur n'est convertie ni completee : l'orientation reste le choix saisi,
    jamais un azimut devine. Fonction PURE (aucune base).
    """
    from . import visite_checklist as checklist

    saisies = mesures_json if isinstance(mesures_json, dict) else {}
    rendu = []
    for cat in checklist.categories():
        valeurs = saisies.get(cat['categorie'])
        valeurs = valeurs if isinstance(valeurs, dict) else {}
        for champ in cat['mesures']:
            valeur = valeurs.get(champ['code'])
            if not _releve_valeur_saisie(valeur):
                continue
            rendu.append({
                'code': champ['code'],
                'libelle': champ['libelle'],
                'valeur': valeur,
                'unite': _releve_unite(champ),
            })
    return rendu


def _releve_photos_retenues(medias):
    """Les photos RETENUES d'une visite : ``[{slot_code, libelle,
    attachment_id}]``, dans l'ordre des medias recus.

    Une photo marquee « a refaire » n'est pas une prise de vue acceptee : elle
    ne sort pas. Le libelle est celui du slot de la checklist ; un slot
    inconnu (photo d'une version anterieure de la checklist) garde son code
    plutot que de disparaitre. La piece jointe n'est PAS copiee : seul son
    identifiant sort. Fonction PURE sur des objets deja lus.
    """
    from . import visite_checklist as checklist

    photos = []
    for media in medias:
        if getattr(media, 'a_refaire', False):
            continue
        declaration = checklist.slot(media.slot_code)
        photos.append({
            'slot_code': media.slot_code,
            'libelle': (declaration or {}).get('libelle') or media.slot_code,
            'attachment_id': media.attachment_id,
        })
    return photos


def _visites_du_lead(company_id, lead_id):
    """La requête de BASE des visites d'un lead, bornée à la société.

    Partagée par ``releve_pour_calepinage`` et ``visite_feu_vert`` (ALEA5) :
    une seule définition de « les visites de ce lead » — la société vient
    toujours de l'appelant serveur, jamais d'un corps de requête.
    """
    from .models import VisiteTerrain

    return VisiteTerrain.objects.filter(lead_id=lead_id,
                                        company_id=company_id)


def _visite_de_reference(company_id, lead_id, gabarit=None):
    """ACVI64 — LA visite de référence d'un lead : la plus récente (``-id``,
    aucune horloge) hors ``brouillon`` et ``annulee``. Un rendez-vous ajouté ou
    annulé ne retire donc ni le feu vert ni le relevé de la visite déjà faite.
    ``gabarit`` : la référence de ce type de relevé."""
    from .models import VisiteTerrain

    visites = _visites_du_lead(company_id, lead_id).exclude(
        statut__in=(VisiteTerrain.Statut.BROUILLON,
                    VisiteTerrain.Statut.ANNULEE))
    if gabarit is not None:
        visites = visites.filter(gabarit=gabarit)
    return visites.order_by('-id').first()


def _reference_validee(company_id, lead_id, gabarit=None):
    """La visite de référence si elle est VALIDÉE, sinon ``None`` : un renvoi
    retire le feu vert et le relevé ensemble."""
    from .models import VisiteTerrain

    visite = _visite_de_reference(company_id, lead_id, gabarit=gabarit)
    if visite is None or visite.statut != VisiteTerrain.Statut.VALIDEE:
        return None
    return visite


def releve_pour_calepinage(lead):
    """CALX363 — le releve de terrain d'un lead, pour le calepinage.

    Regles (memes que ``texture_toit_pour_lead``) :

    * seule une visite **VALIDEE** (feu vert du bureau d'etudes) sort — une
      visite en cours, terminee ou renvoyee n'est jamais reprise ;
    * la visite de reference (``_visite_de_reference``, ACVI64) doit etre
      validee : la meme definition que le feu vert ;
    * la societe vient du LEAD, jamais d'une requete : une visite d'une autre
      societe ne peut structurellement pas sortir d'ici ;
    * sans visite validee, les MEMES cles sortent a ``None`` — jamais une
      seconde forme de reponse — et ``motif_absence`` NOMME ce qui manque
      (aucune visite, ou visite pas encore validee) ;
    * LECTURE SEULE : rien n'est ecrit, ni ici ni sur le lead.

    ``validee_le`` (CIQ604) est l'horodatage ISO que
    ``services.valider_visite`` pose cote serveur ; il sort a ``None`` pour une
    visite validee AVANT cette tache (aucune reprise des anciennes) — aucune
    autre date (``date_realisee``, ``updated_at``) n'est presentee a sa place,
    ce serait une date inventee.

    Returns:
        dict — ``{visite_id, validee_le, mesures, photos, motif_absence}``.
    """
    vide = {
        'visite_id': None,
        'validee_le': None,
        'mesures': None,
        'photos': None,
        'motif_absence': MOTIF_AUCUNE_VISITE,
    }
    if lead is None:
        return vide
    visites = _visites_du_lead(lead.company_id, lead.id)
    visite = _reference_validee(lead.company_id, lead.id)
    if visite is None:
        if visites.exists():
            return dict(vide, motif_absence=MOTIF_VISITE_NON_VALIDEE)
        return vide
    medias = visite.medias.filter(company_id=lead.company_id).order_by('id')
    releve = {
        'visite_id': visite.id,
        # CIQ604 — la date du feu vert, posée par ``valider_visite`` ; ``None``
        # pour une visite validée avant la tâche (aucune date inventée).
        'validee_le': _visite_horodatage(visite.validee_le),
        'mesures': _releve_mesures_saisies(visite.mesures),
        'photos': _releve_photos_retenues(medias),
        'motif_absence': None,
    }
    if getattr(visite, 'gabarit', None) == 'ci':
        # CIQ602 — site professionnel : le relevé expose la LISTE des zones
        # (une visite résidentielle garde exactement la forme historique).
        releve['zones_toiture'] = zones_toiture_saisies(visite)
    return releve


def visite_feu_vert(company_id, lead_id):
    """ALEA5 — le FEU VERT du bureau d'études pour un lead, ou ``None``.

    Rend ``{visite_id, validee_le, validee_par_id}`` si et seulement si la
    visite de RÉFÉRENCE du lead (``_visite_de_reference``, ACVI64 : un brouillon
    ajouté ne compte pas) est ``validee``. ``None`` sinon : aucune visite, visite terminée
    mais pas encore validée, ou visite renvoyée (``a_refaire``) après un feu
    vert — une validation plus ancienne ne survit pas à un renvoi.

    * bornée à ``company_id`` : un lead d'une autre société rend ``None`` ;
    * ne lit JAMAIS ``Lead.visite_effectuee`` (qui garde le sens « visite
      réalisée » côté CRM) ;
    * LECTURE PURE : rien n'est écrit.

    ``validee_le`` est l'objet ``datetime`` posé par ``valider_visite``
    (``None`` pour une visite validée avant CIQ604 — jamais une date
    inventée).
    """
    if company_id is None or lead_id is None:
        return None
    visite = _reference_validee(company_id, lead_id)
    if visite is None:
        return None
    return {
        'visite_id': visite.id,
        'validee_le': visite.validee_le,
        'validee_par_id': visite.validee_par_id,
    }


def signature_de_visite(visite):
    """AVIS29 (D-VIS-4) — ``{nom, signee_le, url}`` ou ``None`` tant que le
    client n'a pas signé. L'image est servie par le proxy Django
    (``signature-image``), jamais par une URL de stockage directe."""
    if not visite.signature_client_key:
        return None
    return {
        'nom': visite.signature_nom or '',
        'signee_le': _visite_horodatage(visite.signee_le),
        'url': f'/api/django/visites/visites/{visite.id}/signature-image/',
    }


def kpi_visites(company):
    """AVIS8 — trois tuiles du hub KPI fédéré (``reporting.kpi_federes``) :
    visites à venir (brouillon ou en cours, datées d'aujourd'hui ou plus tard,
    même règle que ``lead_ids_visite_a_venir``), visites en attente du feu vert
    (terminées) et visites validées sur 30 jours. Lecture seule, bornée à la
    société ; aucun prix, aucun montant."""
    from datetime import timedelta

    from django.utils import timezone

    from .models import VisiteTerrain

    base = VisiteTerrain.objects.filter(company=company)
    aujourd_hui = timezone.localdate()
    return [
        {'id': 'visites_a_venir', 'label': 'Visites à venir',
         'valeur': base.filter(
             date_prevue__gte=aujourd_hui,
             statut__in=(VisiteTerrain.Statut.BROUILLON,
                         VisiteTerrain.Statut.EN_COURS)).count(),
         'unite': ''},
        {'id': 'visites_attente_feu_vert', 'label': 'En attente du feu vert',
         'valeur': base.filter(statut=VisiteTerrain.Statut.TERMINEE).count(),
         'unite': ''},
        {'id': 'visites_validees_30j', 'label': 'Visites validées (30 j)',
         'valeur': base.filter(
             statut=VisiteTerrain.Statut.VALIDEE,
             validee_le__gte=timezone.now() - timedelta(days=30)).count(),
         'unite': ''},
    ]


# ── AVIS300 — tableau de bord des délais (responsable) ────────────────────────
#
# Seuils de « dossier en retard » : CHOIX DE L'ORCHESTRATEUR (05/12/2026),
# modifiables ici seulement (jamais recopiés dans un écran ni dans un test).
SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES = 2
SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES = 3
SEUIL_LEAD_SANS_VISITE_JOURS = 5
#: Fenêtre de lecture des leads « sans visite planifiée » (au-delà, le dossier
#: est un ancien lead, pas un retard de la visite).
FENETRE_LEADS_SANS_VISITE_JOURS = 90
PERIODE_DELAIS_DEFAUT_JOURS = 30
PERIODE_DELAIS_MAX_JOURS = 365
LIMITE_LIGNES_EN_RETARD = 200

ETAPES_DELAIS = (
    ('lead_visite_planifiee', 'Lead créé → visite planifiée'),
    ('planifiee_realisee', 'Visite planifiée → réalisée'),
    ('realisee_validee', 'Visite réalisée → validée'),
    ('validee_devis', 'Visite validée → premier devis envoyé'),
)


def _jours_ouvres_entre(debut, fin):
    """Jours ouvrés (lundi-vendredi) écoulés entre deux dates ``debut`` < ``fin``."""
    import datetime
    if debut is None or fin is None or fin <= debut:
        return 0
    n = 0
    jour = debut
    while jour < fin:
        jour += datetime.timedelta(days=1)
        if jour.weekday() < 5:
            n += 1
    return n


def _jours_entre(debut, fin):
    """Délai en jours (décimal, 1 chiffre) ; ``None`` si une borne manque ou si
    l'ordre est inversé (donnée reprise : jamais un délai négatif)."""
    if debut is None or fin is None or fin < debut:
        return None
    return round((fin - debut).total_seconds() / 86400, 1)


def _mediane_p80(valeurs):
    """``{n, mediane, p80}`` (jours) — rang le plus proche pour le 80e centile."""
    import math
    import statistics
    v = sorted(x for x in valeurs if x is not None)
    if not v:
        return {'n': 0, 'mediane': None, 'p80': None}
    return {'n': len(v), 'mediane': round(statistics.median(v), 1),
            'p80': v[max(math.ceil(0.8 * len(v)) - 1, 0)]}


def _nom_utilisateur(user):
    return None if user is None else (user.get_full_name() or user.username)


def _dossiers_en_retard(leads, visites_base, company, aujourd_hui):
    """AVIS300 — les dossiers EN RETARD du tableau des délais (visite terminée non
    validée, validée sans devis, lead sans visite), triés du plus ancien."""
    import datetime

    from django.utils import timezone

    from apps.ventes import selectors as ventes_selectors

    from .models import VisiteTerrain

    retards = []
    terminees = visites_base.filter(statut=VisiteTerrain.Statut.TERMINEE)
    for v in terminees.select_related('lead', 'commercial'):
        ref = timezone.localtime(v.date_realisee or v.updated_at).date()
        age = _jours_ouvres_entre(ref, aujourd_hui)
        if age > SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES:
            retards.append({
                'type': 'visite_non_validee', 'visite_id': v.id,
                'lead_id': v.lead_id, 'lead_nom': v.lead.nom,
                'technicien': _nom_utilisateur(v.commercial),
                'depuis': ref.isoformat(), 'jours': age,
                'url': f'/visites/{v.id}'})
    validees = list(visites_base.filter(
        statut=VisiteTerrain.Statut.VALIDEE, validee_le__isnull=False
    ).select_related('lead', 'commercial'))
    envois_val = {}
    for ligne in ventes_selectors.devis_envoyes_par_lead(
            company, [v.lead_id for v in validees]):
        envois_val.setdefault(ligne['lead_id'], []).append(ligne['date_envoi'])
    for v in validees:
        if any(d >= v.validee_le for d in envois_val.get(v.lead_id, [])):
            continue
        ref = timezone.localtime(v.validee_le).date()
        age = _jours_ouvres_entre(ref, aujourd_hui)
        if age > SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES:
            retards.append({
                'type': 'validee_sans_devis', 'visite_id': v.id,
                'lead_id': v.lead_id, 'lead_nom': v.lead.nom,
                'technicien': _nom_utilisateur(v.commercial),
                'depuis': ref.isoformat(), 'jours': age,
                'url': f'/visites/{v.id}'})
    seuil_lead = timezone.now() - datetime.timedelta(
        days=SEUIL_LEAD_SANS_VISITE_JOURS)
    fenetre = timezone.now() - datetime.timedelta(
        days=FENETRE_LEADS_SANS_VISITE_JOURS)
    for lead in leads.filter(perdu=False, date_creation__lte=seuil_lead,
                             date_creation__gte=fenetre,
                             visites_terrain__isnull=True):
        ref = timezone.localtime(lead.date_creation).date()
        retards.append({
            'type': 'lead_sans_visite', 'visite_id': None,
            'lead_id': lead.id, 'lead_nom': lead.nom,
            'technicien': None, 'depuis': ref.isoformat(),
            'jours': (aujourd_hui - ref).days,
            'url': f'/crm/leads/{lead.id}'})
    retards.sort(key=lambda r: (-r['jours'], r['lead_id']))
    return retards


def delais_visites(user, jours=PERIODE_DELAIS_DEFAUT_JOURS, *, aujourd_hui=None):
    """AVIS300 — le tableau des DÉLAIS du responsable (contrat
    ``contract_samples/delais.json``) : pour les leads créés sur les ``jours``
    derniers jours (portée de ``user``), les délais lead créé → visite planifiée
    → réalisée → validée → premier devis envoyé après la validation (médiane et
    80e centile par étape, globalement, par technicien et par commercial), et
    les dossiers EN RETARD (seuils nommés ci-dessus).

    Lecture seule, bornée à la société de ``user`` ; jamais un prix ni un
    montant — seulement des dates et des comptes. Les devis se lisent via
    ``ventes.selectors`` (jamais ses modèles)."""
    import datetime

    from django.utils import timezone

    from apps.crm import selectors as crm_selectors
    from apps.ventes import selectors as ventes_selectors

    from .models import VisiteTerrain

    aujourd_hui = aujourd_hui or timezone.localdate()
    debut = timezone.now() - datetime.timedelta(days=jours)
    company = user.company

    leads = (crm_selectors.leads_en_portee(user)
             .filter(is_archived=False)
             .exclude(crm_selectors.lead_signe_q()))
    leads_periode = list(leads.filter(date_creation__gte=debut)
                         .select_related('owner'))
    visites_base = visites_visibles(user).exclude(
        statut=VisiteTerrain.Statut.ANNULEE)

    # Une visite de référence par lead : la plus ancienne non annulée.
    premiere = {}
    for v in visites_base.filter(
            lead_id__in=[lead.id for lead in leads_periode]
    ).select_related('commercial').order_by('created_at', 'id'):
        premiere.setdefault(v.lead_id, v)

    envois = {}
    for ligne in ventes_selectors.devis_envoyes_par_lead(
            company, [lead.id for lead in leads_periode]):
        envois.setdefault(ligne['lead_id'], []).append(ligne['date_envoi'])

    par_etape = {cle: [] for cle, _ in ETAPES_DELAIS}
    par_tech, par_comm = {}, {}

    def groupe(registre, cle, nom):
        return registre.setdefault(
            cle, {'id': cle, 'nom': nom or 'Non assigné',
                  'valeurs': {k: [] for k, _ in ETAPES_DELAIS}})

    for lead in leads_periode:
        v = premiere.get(lead.id)
        if v is None:
            continue
        envoi = next((d for d in sorted(envois.get(lead.id, []))
                      if v.validee_le and d >= v.validee_le), None)
        delais = {
            'lead_visite_planifiee': _jours_entre(lead.date_creation, v.created_at),
            'planifiee_realisee': _jours_entre(v.created_at, v.date_realisee),
            'realisee_validee': _jours_entre(v.date_realisee, v.validee_le),
            'validee_devis': _jours_entre(v.validee_le, envoi),
        }
        tech = v.commercial
        cibles = (groupe(par_tech, tech.id if tech else None, _nom_utilisateur(tech)),
                  groupe(par_comm, lead.owner_id, _nom_utilisateur(lead.owner)))
        for cle, valeur in delais.items():
            par_etape[cle].append(valeur)
            for g in cibles:
                g['valeurs'][cle].append(valeur)

    def etapes(valeurs):
        return [{'cle': cle, 'libelle': libelle, **_mediane_p80(valeurs[cle])}
                for cle, libelle in ETAPES_DELAIS]

    def groupes(registre):
        return sorted(
            ({'id': g['id'], 'nom': g['nom'], 'etapes': etapes(g['valeurs'])}
             for g in registre.values()), key=lambda g: g['nom'])

    retards = _dossiers_en_retard(leads, visites_base, company, aujourd_hui)

    return {
        'jours': jours,
        'du': timezone.localtime(debut).date().isoformat(),
        'au': aujourd_hui.isoformat(),
        'leads': len(leads_periode),
        'seuils': {
            'visite_non_validee_jours_ouvres': SEUIL_VISITE_NON_VALIDEE_JOURS_OUVRES,
            'validee_sans_devis_jours_ouvres': SEUIL_VALIDEE_SANS_DEVIS_JOURS_OUVRES,
            'lead_sans_visite_jours': SEUIL_LEAD_SANS_VISITE_JOURS,
        },
        'etapes': etapes(par_etape),
        'par_technicien': groupes(par_tech),
        'par_commercial': groupes(par_comm),
        'en_retard': retards[:LIMITE_LIGNES_EN_RETARD],
        'en_retard_total': len(retards),
    }


# ── AVIS70 — le tableau de bord du responsable (moteur : selectors_tableau) ──

def tableau_de_bord_visites(company, periode, maintenant=None):
    """AVIS70 — les chiffres du tableau de bord des visites de ``company`` sur
    ``periode`` jours (contrat ``contract_samples/tableau_de_bord.json``) :
    délais du parcours (médiane, 80e centile), visites par semaine et par
    technicien, part validée du premier coup, annulations, rendez-vous non
    tenus, visites terminées en attente de revue. Lecture seule, sans prix."""
    from .selectors_tableau import calculer_tableau

    return calculer_tableau(company, periode, maintenant)


def liste_tableau_de_bord(company, periode, indicateur, *, semaine=None,
                          technicien=None, maintenant=None):
    """AVIS70 — les visites derrière UN chiffre du tableau de bord (contrat
    ``contract_samples/tableau_de_bord_liste.json``) : exactement celles que
    le chiffre compte."""
    from .selectors_tableau import calculer_liste

    return calculer_liste(company, periode, indicateur, semaine=semaine,
                          technicien=technicien, maintenant=maintenant)
