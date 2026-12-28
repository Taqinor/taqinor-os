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

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone

from apps.parametres.selectors import heure_depart_depot

from .nom_client import nom_affiche_client
from .field_services import CRENEAU_CHANTIER_NETTOYE
from .selectors_lot import jour_sur_total, jours_de_pose_par_chantier

# Type d'équipement « panneau » d'une catégorie du catalogue (valeur stockée ;
# lue par jointure, sans importer le modèle du stock).
TYPE_PANNEAU = 'panneau'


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
    """``({iv: nb de photos}, {iv: {créneaux couverts}})`` — une requête. Une
    photo est une IMAGE (règle de ``photos_client._images``) : le son d'un
    mémo, joint à la même intervention, n'en est pas une (RF2-3)."""
    from django.contrib.contenttypes.models import ContentType
    from apps.records.models import Attachment
    from .field_services import _slot_of_attachment
    from .models import Intervention
    from .pieces_retirees import sans_pieces_retirees
    ct = ContentType.objects.get_for_model(Intervention)
    nb, creneaux = defaultdict(int), defaultdict(set)
    for att in (sans_pieces_retirees(Attachment.objects)
                .filter(company=company, content_type=ct,
                        object_id__in=[i.pk for i in interventions])
                .only('object_id', 'filename', 'mime')):
        if (att.mime or '').startswith('image/'):
            nb[att.object_id] += 1
        creneaux[att.object_id].add(_slot_of_attachment(att))
    return nb, creneaux


def _series(company, interventions):
    """``({iv: séries du jour}, {installation: (relevées, attendues | None)},
    {iv: panneaux distincts})``. Le compte du chantier est celui de la fiche et
    de la capture (``selectors_lot.series_des_chantiers``) ; sans nomenclature,
    il n'y a rien d'attendu : les numéros distincts relevés. Numéros vides
    ignorés, doublons (casse ignorée) comptés une fois. Un panneau = une série
    dont le produit est rangé dans une catégorie de type « panneau »
    (ACHT1517). Une requête par source, quel que soit le nombre d'arrêts."""
    from .models import ComponentSerial
    from .selectors_lot import CHAMPS_RELEVE, series_des_chantiers
    jour, panneaux = defaultdict(int), defaultdict(set)
    distincts, releves = defaultdict(set), defaultdict(list)
    ids = {i.pk for i in interventions}
    chantiers = {i.installation_id: i.installation for i in interventions}
    for s in (ComponentSerial.objects
              .filter(company=company, intervention__installation_id__in=chantiers)
              .exclude(numero_serie='').order_by('id')
              .values(*CHAMPS_RELEVE, 'intervention__installation_id',
                      'produit__categorie__type_equipement')):
        numero, iv_id = (s['numero_serie'] or '').strip().upper(), s['intervention_id']
        if not numero:
            continue
        distincts[s['intervention__installation_id']].add(numero)
        releves[s['intervention__installation_id']].append(s)
        if iv_id in ids:
            jour[iv_id] += 1
            if s['produit__categorie__type_equipement'] == TYPE_PANNEAU:
                panneaux[iv_id].add(numero)
    comptes = series_des_chantiers(company, list(chantiers.values()), releves)
    return jour, {pk: (c['releves'], c['attendues']) if c else (len(distincts[pk]), None)
                  for pk, c in comptes.items()}, panneaux


#: Fuseau de la société (nom IANA) : l'écran affiche les heures servies (des
#: instants avec leur décalage) à l'heure de la société, pas du téléphone.
FUSEAU = settings.TIME_ZONE


def terminee_le(company, user, jour):
    """``journee_terminee_le`` de la réponse de « Ma journée » : l'instant où
    ce technicien a terminé sa journée (``None`` : pas terminée). Tout
    appareil du technicien le lit à l'ouverture : le suivi GPS est arrêté."""
    from .gps_tracking_service import journee_terminee_le
    return _instant_servi(journee_terminee_le(company, user, jour=jour))


def _instant_servi(instant):
    return timezone.localtime(instant).isoformat() if instant else None


def _fins(company, interventions, user):
    """Par arrêt, l'état SERVI que l'écran lit sans rien recalculer :
    ``journee_terminee_le`` = la journée de CET arrêt est finie (finir l'un ne
    ferme pas l'autre) ; ``suivi_arrete_le`` = après cet instant, une position
    de ce compte sur cet arrêt est refusée (409). Une requête pour tous."""
    from .gps_tracking_service import fin_de_l_arret, fins_du_suivi
    suivis = fins_du_suivi(company, user, interventions)
    return {i.pk: {'journee_terminee_le': _instant_servi(fin_de_l_arret(i)),
                   'suivi_arrete_le': _instant_servi(suivis[i.pk])} for i in interventions}


def _duree_sur_site(iv, maintenant=None):
    """Minutes arrivée -> retour déclarés (check-in, retour dépôt). Arrivée
    faite AUJOURD'HUI sans retour encore déclaré : minutes écoulées depuis
    l'arrivée (calculable dès l'arrivée). ``None`` sans heure d'arrivée.
    Jamais déduite d'une position GPS."""
    from .field_capture import _minutes_between, crew_time
    duree = crew_time(iv)['duree_sur_site_min']
    if duree is None and iv.arrivee_site_le is not None and iv.retour_depot_le is None:
        maintenant = maintenant or timezone.now()
        if timezone.localtime(iv.arrivee_site_le).date() == timezone.localtime(maintenant).date():
            return _minutes_between(iv.arrivee_site_le, maintenant)
    return duree


def contact_site(installation, user):
    """ACHT1516 — « Appeler le client » : ``{nom, telephone, peut_appeler,
    motif}`` ou ``None`` sans nom ni téléphone. Même source que l'en-tête de
    la fiche (``whatsapp_client.numero_du_chantier``), et le téléphone
    seulement pour un compte qui voit les coordonnées client. DERRIÈRE la règle de contact du CRM : une personne qui
    a demandé à ne plus être contactée n'a ni numéro ni appel, et le motif est
    dit. Une liste partage la lecture des oppositions (``partager_oppositions``)."""
    from apps.crm.selectors import MOTIF_CONTACT_REFUSE, peut_contacter

    from .whatsapp_client import numero_du_chantier
    client = installation.client if installation.client_id else None
    nom = ((installation.contact_site_nom or '').strip()
           or (nom_affiche_client(client.prenom, client.nom) if client else '') or None)
    tel = None
    if getattr(user, 'can_view_client_pii', False):
        tel = numero_du_chantier(installation)
    if nom is None and tel is None:
        return None
    if not peut_contacter(installation):
        return {'nom': nom, 'telephone': None, 'peut_appeler': False,
                'motif': MOTIF_CONTACT_REFUSE}
    return {'nom': nom, 'telephone': tel, 'peut_appeler': tel is not None, 'motif': None}


def telephone_servi_au_terrain(installation, user, telephone):
    """ACHT1516 — LA règle du téléphone du client servi au terrain : ``None``
    pour une personne qui a demandé à ne plus être contactée, sauf pour un
    compte du bureau (``peut_modifier_la_fiche``), qui garde le numéro. Sans
    compte connu (document imprimé) : traité comme le terrain. Lecteurs : le
    champ SAISISSABLE ``contact_site_telephone`` de la fiche (le bureau le
    corrige ; le vider l'effacerait à l'enregistrement), le compte rendu et le
    rapport de production (PDF). Les lectures qui servent à appeler
    (``entete_chantier.client_site``, ``masquer_contact_refuse``) ne font
    aucune exception pour le bureau (ACHT1923)."""
    from apps.crm.selectors import peut_contacter

    from .permissions import peut_modifier_la_fiche
    if not telephone or installation is None:
        return telephone or None
    if user is not None and peut_modifier_la_fiche(user):
        return telephone
    return telephone if peut_contacter(installation) else None


def masquer_contact_refuse(data, intervention, contexte):
    """ACHT1923 — UNE intervention sérialisée d'un client opposé ne sert
    ``contact_site_telephone`` à personne, bureau compris : l'écran en fait un
    lien d'appel et une fiche contact (le nom part avec le numéro). Le verdict
    d'un chantier est gardé dans le contexte du sérialiseur : une lecture par
    chantier."""
    from apps.crm.selectors import partager_oppositions, peut_contacter
    if not data.get('contact_site_telephone'):
        return
    vus = contexte.setdefault('_telephone_terrain', {})
    cle = intervention.installation_id
    if cle not in vus:
        partager_oppositions([intervention.installation], contexte.setdefault('_oppositions', {}))
        vus[cle] = peut_contacter(intervention.installation)
    if not vus[cle]:
        data['contact_site_telephone'] = None
        data['contact_site_nom'] = None


def telephone_de_la_liste(installation, contexte, telephone):
    """``telephone_servi_au_terrain`` pour UN chantier sérialisé : toute la
    réponse partage la lecture des oppositions."""
    from apps.crm.selectors import partager_oppositions
    partager_oppositions([installation], contexte.setdefault('_oppositions', {}))
    return telephone_servi_au_terrain(
        installation, getattr(contexte.get('request'), 'user', None), telephone)


def demandes_du_compte(company, user, installation_ids):
    """``{installation_id: {designation, quantite, autres}}`` : la demande de
    matériel que CE compte a envoyée pour le chantier et qui attend encore une
    décision. ``autres`` = ses autres articles en attente. Une requête, aucun
    prix ; une demande approuvée, refusée ou archivée n'y est plus."""
    from .models import DemandeAchat
    lues = {}
    for iid, libre, produit, quantite in (
            DemandeAchat.objects.filter(
                company=company, created_by=user, archivee=False,
                chantier_id__in=[i for i in installation_ids if i],
                statut=DemandeAchat.Statut.SOUMISE, lignes__quantite__gt=0)
            .order_by('-date_creation', '-pk', 'lignes__pk')
            .values_list('chantier_id', 'lignes__designation',
                         'lignes__produit__nom', 'lignes__quantite')):
        designation = (libre or '').strip() or produit
        if not designation:
            continue
        if iid in lues:
            lues[iid]['autres'] += 1
            continue
        entiere = quantite == int(quantite)
        lues[iid] = {'designation': designation, 'autres': 0,
                     'quantite': int(quantite) if entiere else float(quantite)}
    return lues


def calculer_arrets(company, interventions, user=None):
    """``{intervention_id: {photos_demandees, checklist, series, bilan_du_jour,
    contact_site}}`` ; ``user`` : le compte qui lit (coordonnées client)."""
    from apps.crm.selectors import partager_oppositions

    from .field_services import active_shotlist, refus_terminee
    from .droits_intervention import droits_intervention
    from .ecritures_ouvertes import ecritures_des_interventions
    from .photos_client import compteurs_par_intervention
    if not interventions:
        return {}
    partager_oppositions(i.installation for i in interventions)  # ACHT1923
    obligatoires = [s.cle for s in active_shotlist(company) if s.obligatoire]
    checklists, faits_du_jour = _checklists(
        company, {i.installation_id for i in interventions})
    nb_photos, creneaux = _photos(company, interventions)
    series_jour, series_cumul, panneaux = _series(company, interventions)
    # ACHT1903 — photos proposées pour le client : une requête pour tous.
    pour_le_client = compteurs_par_intervention(company, [i.pk for i in interventions])
    droits = droits_intervention(user)
    # Lue par le seul compte qui ouvre SA journée ; la synthèse appelle sans compte.
    ecritures = ecritures_des_interventions(interventions, user) if user is not None else {}
    fins = _fins(company, interventions, user) if user is not None else {}
    demandes = (demandes_du_compte(company, user, {i.installation_id for i in interventions})
                if user is not None else {})
    # ACHT1342 / critique C4 : « jour N sur M », la règle unique.
    jours_pose = jours_de_pose_par_chantier(
        company, {i.installation_id for i in interventions})
    out = {}
    for iv in interventions:
        couverts = sum(1 for c in obligatoires if c in creneaux[iv.pk])
        checklist = checklists.get(iv.installation_id)
        cumul, attendues = series_cumul[iv.installation_id]
        # ACHT1416 : points faits CE jour (date de l'arrêt) ; ``None`` sans
        # check-list, 0 réel sinon. La clé ``checklist`` garde son sens.
        du_jour = (None if checklist is None else {
            'faits': faits_du_jour.get((iv.installation_id, iv.date_prevue), 0),
            'total': checklist['total']})
        # Seulement pour le compte qui lit SA journée (``user``) : la synthèse
        # du bureau appelle sans compte et ne lit ni contact ni fiche du lead.
        contact = contact_site(iv.installation, user) if user is not None else None
        out[iv.pk] = {
            'jour_chantier': jour_sur_total(iv, jours_pose),
            'contact_site': contact,
            'demande_materiel': demandes.get(iv.installation_id),
            'photos_client': pour_le_client[iv.pk],
            # ACHT1529 — gestes du bureau : une valeur par compte, aucune requête.
            'peut_valider': droits['peut_valider'], 'peut_annuler': droits['peut_annuler'],
            'peut_redater': droits['peut_redater'],
            **({'ecritures': ecritures[iv.pk]} if iv.pk in ecritures else {}),
            **fins.get(iv.pk, {}),
            # B4-02 — retour noté : pourquoi « Terminée » serait refusé maintenant.
            **({'refus_terminee': refus_terminee(iv)}
               if user is not None and iv.retour_depot_le else {}),
            'photos_demandees': _paire(couverts, len(obligatoires)),
            'checklist': checklist,
            'series': {'jour': series_jour[iv.pk], 'faits': cumul,
                       'total': attendues},
            'bilan_du_jour': {
                # ACHT1517 : panneaux dont le numéro a été saisi sur CET arrêt ;
                # ``None`` (jamais 0) quand aucun n'est saisi : rien n'est déduit.
                'panneaux_poses': len(panneaux[iv.pk]) or None,
                'chantier_nettoye': CRENEAU_CHANTIER_NETTOYE in creneaux[iv.pk],
                'photos': nb_photos[iv.pk],
                'checklist': checklist,
                'checklist_jour': du_jour,
                'series_jour': series_jour[iv.pk],
                'series_total': cumul,
                'duree_sur_site_min': _duree_sur_site(iv),
            },
        }
        if contact is not None and contact['motif']:
            # Contact refusé : le numéro ne sort par AUCUNE clé de l'arrêt
            # (celles du sérialiseur d'intervention comprises).
            out[iv.pk].update(contact_site_telephone=None, contact_site_nom=None)
    return out


def ligne_a_charger(ligne):
    """ACHT1926 — un article à charger, avec son unité : « 30 m », jamais
    « 30 ». ``ligne`` = celle de ``materiel_chantiers.listes_preparees``, LA
    liste de chargement (la même que l'écran Matériel)."""
    designation, quantite, unite, _produit_id = ligne
    return {'designation': designation, 'quantite': quantite, 'unite': unite}


def demain(company, technicien, jour):
    """Première intervention du lendemain du technicien : chantier et lignes de
    la préparation qui restent à charger ; ``installations`` = tous ses chantiers
    du lendemain. ``None`` sans intervention ; ``a_charger``
    ``None`` sans préparation (jamais une liste vide qui dirait « rien »)."""
    from .selectors import interventions_actives
    lendemain = date.fromisoformat(str(jour)) + timedelta(days=1)
    # Rejeu P4 n° 1 (défaut 4) — LA lecture de « qui sort ce jour-là » du
    # Planning et du Matériel (``selectors.interventions_actives``, celle de
    # ``planning_semaine.qui_sort``), bornée à la personne (désignée ou membre
    # de l'équipe : la règle de Ma journée, ``selectors_portee``).
    from .selectors_portee import interventions_de_la_personne
    toutes = list(interventions_de_la_personne(
        interventions_actives(company, lendemain, lendemain).prefetch_related(None),
        technicien)
                  .select_related('installation', 'installation__client', 'installation__devis')
                  .order_by('id'))
    if not toutes:
        return None
    iv = toutes[0]
    from .materiel_chantiers import listes_preparees
    preparee = listes_preparees(company, toutes).get(iv.pk)
    client = getattr(iv.installation, 'client', None)
    return {
        'date': str(lendemain),
        'installation': iv.installation_id,
        # TOUS les chantiers du lendemain du technicien, dans l'ordre : l'écran
        # y filtre le « à charger » du Matériel (deux poses = deux chantiers).
        'installations': list(dict.fromkeys(i.installation_id for i in toutes)),
        'installation_reference': iv.installation.reference,
        'client_nom': (nom_affiche_client(client.prenom, client.nom)
                       if client else None),
        'jour_chantier': jour_sur_total(
            iv, jours_de_pose_par_chantier(company, {iv.installation_id})),
        # ACHT1951 — l'heure réglée par la société ; ``None`` sans réglage (jamais
        # une heure par défaut) : l'écran n'affiche alors pas la ligne.
        'heure_depart_depot': heure_depart_depot(company),
        'a_charger': None if preparee is None else [
            ligne_a_charger(ligne) for ligne in preparee[0]],
        # La raison d'une liste vide (``listes_preparees``) ; ``None`` sans préparation.
        'a_charger_source': None if preparee is None else preparee[1],
    }
