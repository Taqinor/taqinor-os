"""ACHT1330 — planning de la semaine : équipes x jours, conflits, « À placer »,
charge (contrat ``contract_samples/chantiers_planning_semaine.json``). Lecture
seule ; réutilise ``selectors.interventions_actives`` (même notion de « ressource
occupée » que calendrier / plan de charge / conflits) et
``selectors.suggerer_creneau`` (remède). Indisponibilités, météo et « à confirmer
par le client » : servis ``null`` (ACHT1900 à ACHT1902 non tranchées)."""
import datetime
from collections import defaultdict

from django.db.models import Exists, OuterRef, Q

from . import selectors
from .models import Equipe, Intervention
from .prochaine_action import preparations_chantiers
from .carte_chantier import initiale_equipe, position_du_site
from .permissions import peut_modifier_la_fiche
from .selectors_lot import (
    jour_sur_total, jours_de_pose_par_chantier, manques_avant_pose, statuts_avant_pose,
)

NB_JOURS = 6
MAX_A_PLACER = 30
#: ACHT1527 — la légende COMPLÈTE de la grille (les quatre entrées de la
#: maquette, dans l'ordre) : une seule source, l'écran ne l'écrit plus.
LEGENDE = (
    ('confirmee', 'Plein : confirmé'),
    ('a_confirmer', 'Contour pointillé : à confirmer par le client'),
    ('propose', 'Bleu nuit pointillé : proposé, à valider'),
    ('indisponible', 'Hachuré : indisponible'),
)


def _client(inst):
    c = inst.client
    return f'{c.prenom or ""} {c.nom}'.strip() if inst.client_id else None


def _kwc(inst):
    return float(inst.puissance_installee_kwc) if inst.puissance_installee_kwc is not None else None


def _pose_datee():
    """Sous-requête : le chantier a une intervention de pose non annulée datée."""
    return Intervention.objects.filter(
        installation=OuterRef('pk'), company_id=OuterRef('company_id'),
        type_intervention=Intervention.Type.POSE, annulee=False, date_prevue__isnull=False)


def _dates_sans_intervention(installations, debut, fin):
    """Lot 2, cohérence 3 — chantiers avant « En cours », non annulés, dont la
    date de pose (règle ``date_de_pose``) est la seule ``date_pose_prevue``
    tombant dans la semaine : ni dans la grille (faite d'interventions) ni dans
    « À placer » (ils ont une date), ils disparaissaient (Villa Idrissi). UNE
    requête ; ``{jour: [chantier]}``."""
    par_jour = defaultdict(list)
    for inst in (installations.prefetch_related(None)
                 .filter(annule=False, statut__in=statuts_avant_pose(),
                         date_pose_prevue__range=(debut, fin))
                 .exclude(Exists(_pose_datee()))
                 .select_related('client').order_by('date_pose_prevue', 'pk')):
        par_jour[inst.date_pose_prevue].append(inst)
    return par_jour


def qui_sort(company, installations, debut, fin):
    """ACHT1513 — LA lecture de « qui pose quel jour », une seule pour la
    grille du Planning et « À charger demain matin » du Matériel :
    ``(interventions, datees)``. ``interventions`` = interventions non annulées
    de la fenêtre (``selectors.interventions_actives``) sur les chantiers de la
    portée, par date puis clé ; ``datees`` = ``{jour: [chantier]}`` des poses
    datées sans intervention (``_dates_sans_intervention``). Deux requêtes."""
    interventions = list(
        selectors.interventions_actives(company, debut, fin)
        .filter(installation__in=installations.values('pk'))
        .select_related('installation', 'installation__client', 'equipe_ref', 'technicien')
        .order_by('date_prevue', 'id'))
    return interventions, _dates_sans_intervention(installations, debut, fin)


def sorties_du_jour(company, installations, jour):
    """ACHT1513 — qui sort le jour ``jour``, dans l'ordre de la grille : une
    entrée par (équipe ou technicien, chantier) avec ses interventions, puis
    les poses datées sans intervention (``interventions`` vide). Le Matériel y
    accroche ses listes de chargement ; une sortie sans liste reste servie."""
    interventions, datees = qui_sort(company, installations, jour, jour)
    jours_pose = jours_de_pose_par_chantier(
        company, {iv.installation_id for iv in interventions if iv.type_intervention == 'pose'})
    sorties = {}
    for iv in interventions:
        cle = (_cle_ligne(iv), iv.installation_id)
        if cle not in sorties:
            rang = jour_sur_total(iv, jours_pose) or {}
            sorties[cle] = {'equipe': iv.equipe_ref, 'technicien': iv.technicien,
                            'installation': iv.installation, 'interventions': [],
                            'type_libelle': iv.get_type_intervention_display(),
                            'jour_rang': rang.get('n'), 'jour_total': rang.get('total')}
        sorties[cle]['interventions'].append(iv)
    resultat = list(sorties.values())
    for inst in datees.get(jour, []):
        resultat.append({'equipe': None, 'technicien': None, 'installation': inst,
                         'interventions': [], 'type_libelle': Intervention.Type.POSE.label,
                         'jour_rang': None, 'jour_total': None})
    return resultat


def _carte_sans_intervention(inst, peut_modifier):
    """Carte d'une pose datée sans intervention : ``intervention_id`` et
    « jour N sur M » ``null`` (rien à compter), jamais en conflit (pas d'équipe)."""
    latitude, longitude = position_du_site(inst)
    return {'intervention_id': None, 'installation_id': inst.id,
            'reference': inst.reference, 'client': _client(inst),
            'ville': inst.site_ville, 'type': Intervention.Type.POSE.value,
            'type_libelle': Intervention.Type.POSE.label,
            'puissance_kwc': _kwc(inst), 'statut': 'confirmee',
            'jour_rang': None, 'jour_total': None, 'conflit': False,
            'peut_modifier': peut_modifier,
            'latitude': latitude, 'longitude': longitude}


def _a_placer(installations, user, peut=True):
    """Chantiers avant « En cours », non annulés, sans date de pose au sens
    de ``date_de_pose`` (règle unique, rejeu C1) : ni ``date_pose_prevue`` ni
    intervention de pose non annulée datée.

    CRITIQUE I5 — filtre du statut EN BASE, préchargements du viewset
    retirés, tranche à ``MAX_A_PLACER`` AVANT le calcul par ligne."""
    lignes = (installations.prefetch_related(None)
              .filter(annule=False, date_pose_prevue__isnull=True,
                      statut__in=statuts_avant_pose())
              .exclude(Exists(_pose_datee()))
              .select_related('client', 'devis', 'technicien_responsable')
              .order_by('date_creation', 'pk')[:MAX_A_PLACER])
    lignes = list(lignes)
    preparations = preparations_chantiers(lignes, user)
    res = []
    for inst in lignes:
        manques = manques_avant_pose(preparations[inst.pk])
        res.append({'installation_id': inst.id, 'reference': inst.reference,
                    'client': _client(inst), 'ville': inst.site_ville,
                    'puissance_kwc': _kwc(inst), 'prete': not manques,
                    'manques': manques, 'peut_modifier': peut})
    return res


def _remede(company, conflit_ivs, jour):
    """Première proposition pour la dernière intervention non commencée."""
    non_commencees = [iv for iv in conflit_ivs if iv.statut in (
        Intervention.Statut.A_PREPARER, Intervention.Statut.PRETE)]
    if not non_commencees:
        return None
    iv = max(non_commencees, key=lambda x: x.id)
    props = selectors.suggerer_creneau(
        company, chantier_id=iv.installation_id, type_intervention=iv.type_intervention,
        date_cible=jour + datetime.timedelta(days=1), n=1)['propositions']
    if not props:
        return None
    return {'installation_id': iv.installation_id, 'reference': iv.installation.reference,
            'technicien_nom': props[0]['nom'], 'date': props[0]['date'],
            # ACHT1527 — complétés en lot par ``_nommer_les_remedes``.
            'nom_personne': None, 'equipe_nom': None,
            '_technicien_id': props[0]['technicien_id']}


def _nommer_les_remedes(company, conflits):
    """ACHT1527 — un remède nomme une PERSONNE (prénom et nom, D-CHL5-25,
    jamais un identifiant de compte) et son équipe quand elle en a une. Deux
    requêtes pour tous les conflits de la semaine, aucune sans remède."""
    from django.contrib.auth import get_user_model
    from .nom_client import nom_personne
    remedes = [(c['remede'], c['remede'].pop('_technicien_id'))
               for c in conflits if c['remede']]
    ids = {tech_id for _remede, tech_id in remedes}
    if not ids:
        return
    personnes = {u.id: u for u in get_user_model().objects.filter(company=company, id__in=ids)}
    equipes = {}
    for membre_id, nom in (Equipe.objects.filter(company=company, actif=True, membres__in=ids)
                           .order_by('nom', 'id').values_list('membres', 'nom')):
        equipes.setdefault(membre_id, nom)
    for remede, tech_id in remedes:
        personne = personnes.get(tech_id)
        remede['nom_personne'] = nom_personne(personne) if personne is not None else None
        remede['equipe_nom'] = equipes.get(tech_id)


def _cle_ligne(iv):
    """Ligne du planning : l'équipe ; à défaut le technicien (``'t<id>'``) ;
    sinon ``None`` (« Sans équipe »)."""
    if iv.equipe_ref_id or not iv.technicien_id:
        return iv.equipe_ref_id
    return f't{iv.technicien_id}'


def _noms_techniciens(company, par_equipe):
    """``{'t<id>': nom}`` des techniciens seuls (une requête) : prénom et nom,
    à défaut l'adresse courriel, jamais l'identifiant de connexion."""
    from django.contrib.auth import get_user_model
    from .fil_chantier import nom_personne
    ids = [int(k[1:]) for k in par_equipe if isinstance(k, str)]
    noms = {f't{u.id}': nom_personne(u) or 'Technicien (nom à renseigner)'
            for u in get_user_model().objects.filter(company=company, id__in=ids)}
    return {k: noms.get(k, 'Technicien (nom à renseigner)')
            for k in par_equipe if isinstance(k, str)}


def _carte(iv, jours_pose, en_conflit, peut_modifier):
    inst = iv.installation
    jour = jour_sur_total(iv, jours_pose) or {}
    latitude, longitude = position_du_site(inst)
    return {'intervention_id': iv.id, 'installation_id': inst.id,
            'reference': inst.reference, 'client': _client(inst),
            'ville': inst.site_ville, 'type': iv.type_intervention,
            'type_libelle': iv.get_type_intervention_display(),
            'puissance_kwc': _kwc(inst), 'statut': 'confirmee',
            'jour_rang': jour.get('n'), 'jour_total': jour.get('total'),
            'conflit': iv.id in en_conflit,
            'peut_modifier': peut_modifier,
            'latitude': latitude, 'longitude': longitude}


def planning_semaine(company, installations, user, debut):
    """``installations`` = queryset de portée de l'écran (société + visibilité)."""
    # ACHT1426 — même garde que l'écriture (``planifier-pose``), une fois.
    peut = peut_modifier_la_fiche(user)
    fin = debut + datetime.timedelta(days=NB_JOURS - 1)
    jours = [debut + datetime.timedelta(days=i) for i in range(NB_JOURS)]
    ivs, sans_iv = qui_sort(company, installations, debut, fin)
    # « Jour N sur M » : la règle unique (critique C4), poses seules.
    jours_pose = jours_de_pose_par_chantier(
        company, {iv.installation_id for iv in ivs if iv.type_intervention == 'pose'})
    # Cartes par équipe (None = sans équipe canonique) et par jour.
    par_equipe = defaultdict(lambda: defaultdict(list))
    for iv in ivs:
        par_equipe[_cle_ligne(iv)][iv.date_prevue].append(iv)
    conflits, en_conflit = [], set()
    equipes = list(Equipe.objects.filter(company=company).filter(
        Q(actif=True) | Q(id__in=[k for k in par_equipe if isinstance(k, int)])).prefetch_related('membres'))
    noms = {e.id: e.nom for e in equipes}
    for eid, par_jour in par_equipe.items():
        if not isinstance(eid, int):   # I7 — ni « Sans équipe » ni un technicien seul
            continue
        for jour, cartes in sorted(par_jour.items()):
            if len({iv.installation_id for iv in cartes}) >= 2:
                en_conflit.update(iv.id for iv in cartes)
                conflits.append({
                    'date': jour.isoformat(), 'equipe_id': eid,
                    'equipe_nom': noms.get(eid, 'Sans équipe'),
                    'cartes': [iv.id for iv in cartes],
                    'remede': _remede(company, cartes, jour)})

    _nommer_les_remedes(company, conflits)
    lignes = [(e.id, e.nom, len(e.membres.all())) for e in sorted(set(equipes), key=lambda e: e.nom)]
    # ACHT1430 — une pose d'un technicien sans équipe : une ligne à SON nom.
    noms_tech = _noms_techniciens(company, par_equipe)
    lignes += [(k, noms_tech[k], None)
               for k in sorted(noms_tech, key=lambda k: (noms_tech[k], k))]
    if None in par_equipe or sans_iv:
        lignes.append((None, 'Sans équipe', None))
    rows, charge = [], []
    for eid, nom, nb in lignes:
        par_jour = par_equipe.get(eid, {})
        datees = sans_iv if eid is None else {}   # « Sans équipe » seule
        tech = int(eid[1:]) if isinstance(eid, str) else None
        eid = None if tech is not None else eid
        rows.append({'equipe_id': eid, 'technicien_id': tech, 'nom': nom,
                     'initiale': initiale_equipe(nom), 'nb_membres': nb,
                     'jours': [{'date': j.isoformat(),
                                'cartes': [_carte(iv, jours_pose, en_conflit, peut)
                                           for iv in par_jour.get(j, [])]
                                + [_carte_sans_intervention(i, peut) for i in datees.get(j, [])]}
                               for j in jours]})
        occupes = sorted(set(par_jour) | set(datees))
        chantiers = ({iv.installation_id for v in par_jour.values() for iv in v}
                     | {i.id for v in datees.values() for i in v})
        charge.append({'equipe_id': eid, 'technicien_id': tech, 'nom': nom,
                       'nb_cartes': (sum(len(v) for v in par_jour.values())
                                     + sum(len(v) for v in datees.values())),
                       # ACHT1527 — le NOMBRE de jours et leur étendue (« 4
                       # jours · lun. 21 au jeu. 24 »), jamais « jours » seul.
                       'jours_occupes': len(occupes),
                       'nb_chantiers': len(chantiers),
                       'premier_jour': occupes[0].isoformat() if occupes else None,
                       'dernier_jour': occupes[-1].isoformat() if occupes else None,
                       'jours_indisponibles': [],
                       'jours_en_double': [j.isoformat() for j, v in sorted(par_jour.items())
                                           if eid is not None
                                           and len({iv.installation_id for iv in v}) >= 2]})
    return {'debut': debut.isoformat(), 'jours': [{'date': j.isoformat()} for j in jours],
            'equipes': rows, 'conflits': conflits,
            'a_placer': _a_placer(installations, user, peut), 'charge': charge,
            'indisponibilites': [], 'peut_saisir_indisponibilite': peut,
            'meteo': None, 'a_confirmer_par_client': None,
            'legende': [{'cle': cle, 'libelle': libelle} for cle, libelle in LEGENDE]}
