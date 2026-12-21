"""ACHT1340 / ACHT1360 — compléments de « Ma journée » (téléphone).

Greffés sur ``GET interventions/ma-tournee/`` (contrat
``contract_samples/ma_tournee_journee.json``) : par arrêt ``photos_demandees``,
``checklist``, ``series`` et ``bilan_du_jour`` ; au niveau de la réponse
``demain``. Lecture pure, bornée à la société, NOMBRE DE REQUÊTES CONSTANT
(une requête par source pour tous les arrêts, jamais une par arrêt).

Règles : aucune clé de prix (le technicien n'en reçoit aucune) ; un compteur
sans source est ``None`` (jamais 0) ; aucune position GPS lue ni servie, la
durée sur site vient des heures d'arrivée / retour DÉCLARÉES.
"""
from collections import defaultdict
from datetime import date, timedelta

from django.db.models import Count, Q

from .nom_client import nom_affiche_client


def _paire(faits, total):
    return {'faits': faits, 'total': total} if total else None


def _checklists(company, installation_ids):
    """``({installation_id: {faits, total}}, {(installation_id, jour): faits})``
    — une requête agrégée par (chantier, jour du point fait) : le compte du
    chantier somme les groupes, celui du jour lit le groupe ``fait_le`` = jour
    (ACHT1416)."""
    from django.db.models.functions import TruncDate
    from .models import ChantierChecklistItem
    lignes = (ChantierChecklistItem.objects
              .filter(company=company, installation_id__in=installation_ids)
              .annotate(jour=TruncDate('fait_le'))
              .values('installation_id', 'jour')
              .annotate(total=Count('id'), faits=Count('id', filter=Q(fait=True))))
    totaux, faits_chantier, par_jour = defaultdict(int), defaultdict(int), {}
    for x in lignes:
        totaux[x['installation_id']] += x['total']
        faits_chantier[x['installation_id']] += x['faits']
        if x['jour'] is not None and x['faits']:
            par_jour[(x['installation_id'], x['jour'])] = x['faits']
    return ({i: _paire(faits_chantier[i], t) for i, t in totaux.items()},
            par_jour)


def _photos(company, interventions):
    """``({iv: nb de photos}, {iv: {créneaux couverts}})`` — une requête."""
    from django.contrib.contenttypes.models import ContentType
    from apps.records.models import Attachment
    from .field_services import _slot_of_attachment
    from .models import Intervention
    ct = ContentType.objects.get_for_model(Intervention)
    nb, creneaux = defaultdict(int), defaultdict(set)
    for att in (Attachment.objects
                .filter(company=company, content_type=ct,
                        object_id__in=[i.pk for i in interventions])
                .only('object_id', 'filename')):
        nb[att.object_id] += 1
        creneaux[att.object_id].add(_slot_of_attachment(att))
    return nb, creneaux


def _series(company, interventions):
    """``({iv: séries du jour}, {installation: séries distinctes})`` — une
    requête. Numéros vides ignorés ; doublons (casse ignorée) comptés une fois."""
    from .models import ComponentSerial
    jour, distincts = defaultdict(int), defaultdict(set)
    ids = {i.pk for i in interventions}
    chantiers = {i.installation_id for i in interventions}
    for iv_id, inst_id, numero in (
            ComponentSerial.objects
            .filter(company=company, intervention__installation_id__in=chantiers)
            .exclude(numero_serie='')
            .values_list('intervention_id', 'intervention__installation_id',
                         'numero_serie')):
        numero = (numero or '').strip().upper()
        if not numero:
            continue
        distincts[inst_id].add(numero)
        if iv_id in ids:
            jour[iv_id] += 1
    return jour, distincts


def _attendus(company, interventions):
    """``{installation_id: séries attendues | None}`` (ACHT1414) — la règle de
    ``selectors.serials_attendus_intervention`` lue en lot, pas par arrêt."""
    from .selectors_lot import nb_series_attendues_chantiers
    chantiers = {i.installation_id: i.installation for i in interventions}
    return nb_series_attendues_chantiers(company, list(chantiers.values()))


def _duree_sur_site(iv):
    """Minutes arrivée -> retour déclarés (check-in, retour dépôt) ; ``None``
    sans les deux heures. Jamais déduite d'une position GPS."""
    from .field_capture import crew_time
    return crew_time(iv)['duree_sur_site_min']


def _jours_pose(company, installation_ids):
    """``{installation_id: [dates de pose prévues, triées, distinctes]}`` — une
    requête pour tous les chantiers. Interventions de type pose non annulées
    qui ont une date prévue ; rien d'autre ne compte comme « jour de pose »."""
    from .models import Intervention
    jours = defaultdict(set)
    for inst_id, jour in (Intervention.objects.actives()
                          .filter(company=company,
                                  installation_id__in=installation_ids,
                                  type_intervention=Intervention.Type.POSE,
                                  date_prevue__isnull=False)
                          .values_list('installation_id', 'date_prevue')):
        jours[inst_id].add(jour)
    return {i: sorted(j) for i, j in jours.items()}


def _jour_chantier(iv, jours_pose):
    """ACHT1342 — ``{n, total}`` : rang du jour de cette intervention parmi les
    jours de pose prévus du chantier. ``None`` hors pose ou sans date (jamais
    un rang inventé)."""
    if iv.type_intervention != 'pose' or iv.date_prevue is None:
        return None
    jours = jours_pose.get(iv.installation_id) or []
    if iv.date_prevue not in jours:
        return None
    return {'n': jours.index(iv.date_prevue) + 1, 'total': len(jours)}


def calculer_arrets(company, interventions):
    """``{intervention_id: {photos_demandees, checklist, series, bilan_du_jour}}``."""
    from .field_services import active_shotlist
    if not interventions:
        return {}
    obligatoires = [s.cle for s in active_shotlist(company) if s.obligatoire]
    checklists, faits_du_jour = _checklists(
        company, {i.installation_id for i in interventions})
    nb_photos, creneaux = _photos(company, interventions)
    series_jour, series_cumul = _series(company, interventions)
    attendus = _attendus(company, interventions)
    jours_pose = _jours_pose(company, {i.installation_id for i in interventions})
    out = {}
    for iv in interventions:
        couverts = sum(1 for c in obligatoires if c in creneaux[iv.pk])
        checklist = checklists.get(iv.installation_id)
        cumul = len(series_cumul[iv.installation_id])
        # ACHT1416 : points faits CE jour (date de l'arrêt) ; ``None`` sans
        # check-list, 0 réel sinon. La clé ``checklist`` garde son sens.
        du_jour = (None if checklist is None else {
            'faits': faits_du_jour.get((iv.installation_id, iv.date_prevue), 0),
            'total': checklist['total']})
        out[iv.pk] = {
            'jour_chantier': _jour_chantier(iv, jours_pose),
            'photos_demandees': _paire(couverts, len(obligatoires)),
            'checklist': checklist,
            'series': {'jour': series_jour[iv.pk], 'faits': cumul,
                       'total': attendus.get(iv.installation_id)},
            'bilan_du_jour': {
                'panneaux_poses': None,
                'photos': nb_photos[iv.pk],
                'checklist': checklist,
                'checklist_jour': du_jour,
                'series_jour': series_jour[iv.pk],
                'series_total': cumul,
                'duree_sur_site_min': _duree_sur_site(iv),
            },
        }
    return out


def demain(company, technicien, jour):
    """Première intervention du lendemain du technicien : chantier et lignes de
    la préparation pas encore chargées. ``None`` sans intervention ; ``a_charger``
    ``None`` sans préparation (jamais une liste vide qui dirait « rien »)."""
    from .models import Intervention
    lendemain = date.fromisoformat(str(jour)) + timedelta(days=1)
    iv = (Intervention.objects.actives()
          .filter(company=company, technicien=technicien, date_prevue=lendemain)
          .select_related('installation', 'installation__client')
          .prefetch_related('preparation__materiel')
          .order_by('id').first())
    if iv is None:
        return None
    prep = getattr(iv, 'preparation', None)
    client = getattr(iv.installation, 'client', None)
    return {
        'date': str(lendemain),
        'installation': iv.installation_id,
        'installation_reference': iv.installation.reference,
        'client_nom': (nom_affiche_client(client.prenom, client.nom)
                       if client else None),
        'jour_chantier': _jour_chantier(
            iv, _jours_pose(company, {iv.installation_id})),
        # ACHT1342 — AUCUNE heure de départ PRÉVUE n'est stockée : ``depart_depot_le``
        # est le départ DÉCLARÉ (réel), ``fenetre_debut`` l'arrivée promise au
        # client. Rien à servir, donc ``None`` (jamais une heure par défaut) ;
        # l'écran n'affiche alors pas « Départ du dépôt à ».
        'heure_depart_depot': None,
        'a_charger': None if prep is None else [
            {'designation': m.designation, 'quantite': m.quantite_requise}
            for m in prep.materiel.all() if not m.charge],
    }
