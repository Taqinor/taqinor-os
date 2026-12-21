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
from .models import Equipe, Installation, Intervention
from .prochaine_action import preparations_chantiers
from .carte_chantier import initiale_equipe
from .permissions import peut_modifier_la_fiche

NB_JOURS = 6
MAX_A_PLACER = 30
_MANQUES = ('acompte', 'materiel', 'dossier_82_21')


def _client(inst):
    c = inst.client
    return f'{c.prenom or ""} {c.nom}'.strip() if inst.client_id else None


def _kwc(inst):
    return float(inst.puissance_installee_kwc) if inst.puissance_installee_kwc is not None else None


def _statuts_avant_pose():
    """Valeurs STOCKÉES (anciens statuts rabattus compris) dont la colonne
    canonique précède « En cours »."""
    ordre = list(Installation.STATUT_ORDER)
    avant = set(ordre[:ordre.index(Installation.Statut.EN_COURS)])
    valeurs = [s.value for s in ordre] + list(Installation.LEGACY_STATUT_MAP)
    return [v for v in valeurs if Installation.canonical_statut(v) in avant]


def _a_placer(installations, user, peut=True):
    """Chantiers avant « En cours », non annulés, sans date de pose au sens
    de ``date_de_pose`` (règle unique, rejeu C1) : ni ``date_pose_prevue`` ni
    intervention de pose non annulée datée.

    CRITIQUE I5 — filtre du statut EN BASE, préchargements du viewset
    retirés, tranche à ``MAX_A_PLACER`` AVANT le calcul par ligne."""
    datee = Intervention.objects.filter(
        installation=OuterRef('pk'), company_id=OuterRef('company_id'),
        type_intervention=Intervention.Type.POSE, annulee=False, date_prevue__isnull=False)
    lignes = (installations.prefetch_related(None)
              .filter(annule=False, date_pose_prevue__isnull=True,
                      statut__in=_statuts_avant_pose())
              .exclude(Exists(datee))
              .select_related('client', 'devis')
              .order_by('date_creation', 'pk')[:MAX_A_PLACER])
    lignes = list(lignes)
    preparations = preparations_chantiers(lignes, user)
    res = []
    for inst in lignes:
        points = {p['cle']: p['ok'] for p in
                  preparations[inst.pk]['pret_a_poser']['points']}
        manques = [c for c in _MANQUES if not points[c]]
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
            'technicien_nom': props[0]['nom'], 'date': props[0]['date']}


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


def _carte(iv, rang, total, en_conflit, peut_modifier):
    inst = iv.installation
    return {'intervention_id': iv.id, 'installation_id': inst.id,
            'reference': inst.reference, 'client': _client(inst),
            'ville': inst.site_ville, 'type': iv.type_intervention,
            'type_libelle': iv.get_type_intervention_display(),
            'puissance_kwc': _kwc(inst), 'statut': 'confirmee',
            'jour_rang': rang.get(iv.id),
            'jour_total': total[(iv.installation_id, iv.type_intervention)],
            'conflit': iv.id in en_conflit,
            'peut_modifier': peut_modifier}


def planning_semaine(company, installations, user, debut):
    """``installations`` = queryset de portée de l'écran (société + visibilité)."""
    # ACHT1426 — même garde que l'écriture (``planifier-pose``), une fois.
    peut = peut_modifier_la_fiche(user)
    fin = debut + datetime.timedelta(days=NB_JOURS - 1)
    jours = [debut + datetime.timedelta(days=i) for i in range(NB_JOURS)]
    ivs = list(selectors.interventions_actives(company, debut, fin)
               .filter(installation__in=installations.values('pk'))
               .select_related('installation', 'installation__client')
               .order_by('date_prevue', 'id'))
    # Rang « jour N sur M » : interventions de même type du chantier, par date.
    rang, total = {}, defaultdict(int)
    suivis = {iv.installation_id for iv in ivs}
    for i_id, t, pk in (Intervention.objects
                        .filter(company=company, annulee=False, installation_id__in=suivis,
                                date_prevue__isnull=False)
                        .order_by('date_prevue', 'id')
                        .values_list('installation_id', 'type_intervention', 'id')):
        total[(i_id, t)] += 1
        rang[pk] = total[(i_id, t)]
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

    lignes = [(e.id, e.nom, len(e.membres.all())) for e in sorted(set(equipes), key=lambda e: e.nom)]
    # ACHT1430 — une pose d'un technicien sans équipe : une ligne à SON nom.
    noms_tech = _noms_techniciens(company, par_equipe)
    lignes += [(k, noms_tech[k], None)
               for k in sorted(noms_tech, key=lambda k: (noms_tech[k], k))]
    if None in par_equipe:
        lignes.append((None, 'Sans équipe', None))
    rows, charge = [], []
    for eid, nom, nb in lignes:
        par_jour = par_equipe.get(eid, {})
        tech = int(eid[1:]) if isinstance(eid, str) else None
        eid = None if tech is not None else eid
        rows.append({'equipe_id': eid, 'technicien_id': tech, 'nom': nom,
                     'initiale': initiale_equipe(nom), 'nb_membres': nb,
                     'jours': [{'date': j.isoformat(),
                                'cartes': [_carte(iv, rang, total, en_conflit, peut) for iv in par_jour.get(j, [])]}
                               for j in jours]})
        charge.append({'equipe_id': eid, 'technicien_id': tech, 'nom': nom,
                       'nb_cartes': sum(len(v) for v in par_jour.values()),
                       'jours_occupes': len(par_jour),
                       'jours_en_double': [j.isoformat() for j, v in sorted(par_jour.items())
                                           if eid is not None
                                           and len({iv.installation_id for iv in v}) >= 2]})
    return {'debut': debut.isoformat(), 'jours': [{'date': j.isoformat()} for j in jours],
            'equipes': rows, 'conflits': conflits,
            'a_placer': _a_placer(installations, user, peut), 'charge': charge,
            'indisponibilites': None, 'meteo': None, 'a_confirmer_par_client': None}
