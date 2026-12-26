"""ACHT1330 — planning de la semaine : équipes x jours, conflits, « À placer »,
charge (contrat ``contract_samples/chantiers_planning_semaine.json``). Lecture
seule ; réutilise ``selectors.interventions_actives`` (même notion de « ressource
occupée » que calendrier / plan de charge / conflits) et
``selectors.suggerer_creneau`` (remède). Indisponibilités d'équipe :
``lire_indisponibilites`` (ACHT1900), lue aussi par « Aujourd'hui ». Météo à
risque : ``meteo_des_travaux`` (ACHT1901, cache seul, ``null`` sans prévision).

Relecture sur le produit (24/12/2026) : un compte borné voit SES poses, même sur
un chantier hors de sa portée (``_miennes``) ; une PERSONNE sur deux chantiers le
même jour est un conflit (``_conflits_de_personnes``) ; la réponse du client à la
date est sur chaque carte de pose (``confirmation_client``) ; le dimanche est un
7e jour quand il porte une carte.

S4 — une pose SANS équipe ni technicien (intervention de pose, ou pose datée sans
intervention) va sur la ligne de l'équipe que la fiche et la carte disent pour
son chantier (``equipes_heritees``, qui lit ``entete_chantier
.equipes_des_chantiers``). Cette équipe déduite ne fait jamais un conflit : seule
une affectation écrite en fait un."""
import datetime
from collections import defaultdict

from django.db.models import Exists, OuterRef, Q

from core.scoping import portee_memorisee, visible_user_ids

from . import selectors, weather
from .conflits_chantier import conflits_partages
from .date_de_pose import equipe_de_pose, est_estampillee, poses_retenues
from .ecritures_ouvertes import _vue_de_la_route
from .entete_chantier import equipes_des_chantiers
from .indisponibilites import indisponibilites_actives
from .models import Equipe, IndisponibiliteRessource, Installation, Intervention
from .prochaine_action import preparations_chantiers
from .carte_chantier import _livraisons_prevues, initiale_equipe, position_du_site, resumes_materiel
from .nom_client import nom_personne
from .permissions import (
    les_objets_ouverts, lit_seulement_l_etat, peut_modifier_la_fiche,
)
from .selectors_lot import (
    jour_sur_total, jours_de_pose_par_chantier, manques_avant_pose, statuts_avant_pose,
    verdict_de_pose,
)
from .selectors_portee import chantiers_du_compte, equipes_du_compte, interventions_du_compte

#: Lundi à samedi ; un 7e jour (dimanche) s'ajoute quand il porte une carte.
NB_JOURS = 6
MAX_A_PLACER = 30
#: ACHT1527 — la légende COMPLÈTE de la grille (les quatre entrées de la
#: maquette, dans l'ordre, puis le conflit) : une seule source, l'écran ne l'écrit plus.
LEGENDE = (
    ('confirmee', 'Plein : confirmé'),
    ('a_confirmer', 'Contour pointillé : à confirmer par le client'),
    ('propose', 'Bleu nuit pointillé : proposé, à valider'),
    ('indisponible', 'Hachuré : indisponible'),
    ('conflit', 'Cadre rouge et ⚠ : équipe ou personne prise deux fois le même jour'),
)


#: ACHT1900 — « Équipe Youssef en congé » : la tournure par type, une source.
_TOURNURE_INDISPO = {'conge': 'en congé', 'formation': 'en formation',
                     'arret': "à l'arrêt", 'autre': 'indisponible'}


def phrase_indisponibilite(nom_equipe, type_indispo, motif):
    """ACHT1900 — la phrase d'une équipe absente : « Équipe Karim indisponible :
    véhicule au garage » quand un motif est saisi, sinon « Équipe Youssef en
    congé » (tournure du type)."""
    if motif:
        return f'{nom_equipe} indisponible : {motif}'
    return f"{nom_equipe} {_TOURNURE_INDISPO.get(type_indispo, 'indisponible')}"


def _ligne_indisponibilite(equipe, membres, du, au, type_indispo, motif, paires, debut, fin):
    """Une ligne du contrat (``indisponibilites[]``) : les enregistrements par
    personne d'UN même geste (mêmes dates, type, motif), regroupés."""
    type_libelle = str(IndisponibiliteRessource.Type(type_indispo).label)
    premier, dernier = max(du, debut), min(au, fin)
    return {'ids': sorted({r.id for _m, r in paires}),
            'equipe_id': equipe.id, 'equipe_nom': equipe.nom,
            'toute_l_equipe': ({m.id for m, _r in paires if m is not None}
                               == {m.id for m in membres}),
            'personnes': [nom_personne(m) for m, _r in paires if m is not None],
            'du': du.isoformat(), 'au': au.isoformat(),
            'type': type_indispo, 'type_libelle': type_libelle,
            'motif': motif or None, 'libelle': motif or type_libelle,
            'jours': [(premier + datetime.timedelta(days=n)).isoformat()
                      for n in range((dernier - premier).days + 1)]}


def lire_indisponibilites(company, equipes, debut, fin):
    """ACHT1900 — LA lecture des indisponibilités d'équipe sur ``[debut, fin]``
    (bornes comprises), pour le Planning et « Aujourd'hui » : ``(lignes,
    pleins)``.

    Seules les indisponibilités ACTIVES sont lues (``indisponibilites
    .indisponibilites_actives`` : une ligne retirée n'existe plus pour aucun
    écran). Deux formes : la ligne qui vise l'ÉQUIPE (elle vaut pour tous ses
    membres ; c'est celle que la saisie écrit) et les absences par personne
    (FG302) des membres posées par un même geste (mêmes dates, même type, même motif) que
    ``lignes`` regroupe (forme du contrat). ``pleins`` = ``{equipe_id: {jour: {...}}}`` des jours où TOUS
    les membres sont absents (quelle que soit la saisie) : c'est lui qui hachure
    une case et rend l'équipe « indisponible ». ``jusquau`` = dernier jour
    d'absence CONTINUE de toute l'équipe à partir de ce jour.
    ``equipes`` : membres préchargés. UNE requête, aucune par équipe."""
    equipes = sorted(equipes, key=lambda e: (e.nom, e.id))
    membres = {e.id: sorted(e.membres.all(), key=lambda m: m.id) for e in equipes}
    ids = {m.id for ms in membres.values() for m in ms}
    if not equipes:
        return [], {}
    cibles = Q(technicien_id__in=ids) | Q(equipe_id__in=[e.id for e in equipes])
    par_personne, de_l_equipe = defaultdict(list), defaultdict(list)
    for r in (indisponibilites_actives()
              .filter(cibles, company=company, date_debut__lte=fin, date_fin__gte=debut)
              .order_by('date_debut', 'id')):
        if r.technicien_id:
            par_personne[r.technicien_id].append(r)
        else:
            de_l_equipe[r.equipe_id].append(r)
    lignes, pleins = [], {}
    for equipe in equipes:
        ms = membres[equipe.id]
        gestes = defaultdict(list)
        for r in de_l_equipe.get(equipe.id, ()):
            cle = (r.date_debut, r.date_fin, r.type_indispo, (r.motif or '').strip())
            lignes.append(_ligne_indisponibilite(
                equipe, ms, cle[0], cle[1], cle[2], cle[3], [(m, r) for m in ms] or [(None, r)],
                debut, fin))
        for m in ms:
            for r in par_personne.get(m.id, ()):
                cle = (r.date_debut, r.date_fin, r.type_indispo, (r.motif or '').strip())
                gestes[cle].append((m, r))
        for (du, au, type_indispo, motif), paires in sorted(gestes.items()):
            lignes.append(_ligne_indisponibilite(
                equipe, ms, du, au, type_indispo, motif, paires, debut, fin))
        jours_pleins = {}
        for n in range((fin - debut).days + 1):
            jour = debut + datetime.timedelta(days=n)
            toute = [r for r in de_l_equipe.get(equipe.id, ()) if r.date_debut <= jour <= r.date_fin]
            couvrant = [toute + [r for r in par_personne.get(m.id, ())
                                 if r.date_debut <= jour <= r.date_fin] for m in ms] or [toute]
            if not all(couvrant):
                continue
            ref = couvrant[0][0]
            motif = (ref.motif or '').strip()
            jours_pleins[jour] = {
                'type': ref.type_indispo, 'motif': motif or None,
                'libelle': motif or str(IndisponibiliteRessource.Type(ref.type_indispo).label),
                'phrase': phrase_indisponibilite(equipe.nom, ref.type_indispo, motif),
                '_fin': min(max(r.date_fin for r in rs) for rs in couvrant)}
        # « Jusqu'au » : on prolonge tant que le lendemain de la fin est plein.
        for jour, info in jours_pleins.items():
            jusquau = info['_fin']
            while jusquau < datetime.date.max:   # jamais au-delà du calendrier
                suivant = jusquau + datetime.timedelta(days=1)
                if suivant not in jours_pleins or jours_pleins[suivant]['_fin'] <= jusquau:
                    break
                jusquau = jours_pleins[suivant]['_fin']
            info['jusquau'] = jusquau
        for info in jours_pleins.values():
            del info['_fin']
        if jours_pleins:
            pleins[equipe.id] = jours_pleins
    return lignes, pleins


def peut_saisir_indisponibilite(user):
    """ACHT1900 — qui pose une indisponibilité d'équipe : qui planifie (même
    garde que la route d'écriture des équipes), jamais le rôle Technicien."""
    return bool(peut_modifier_la_fiche(user) and getattr(user, 'is_responsable', False))


_TRAVAIL_FINI = ('terminee', 'validee')


def meteo_des_travaux(interventions, datees=None, jour=None, lus=None):
    """ACHT1901 — risques météo des travaux datés (poses, électricité), lus
    par le Planning et « Aujourd'hui » : ``(risques, connues)`` de
    ``weather.risques_meteo`` (cache seul, aucun appel réseau). ``datees`` =
    ``{jour: [chantier]}`` des poses datées sans intervention. Un site sans
    position se lit à sa ville (``weather.point_meteo``, ``source``) ; ville
    inconnue : aucune entrée. Un travail déjà passé
    (avant ``jour``, le jour métier par défaut) ou terminé n'est plus « à
    revoir » : il n'est pas lu."""
    from core.dates import aujourd_hui_local
    jour = jour or aujourd_hui_local()
    travaux = []
    for iv in interventions:
        if iv.date_prevue < jour or iv.statut in _TRAVAIL_FINI:
            continue
        inst = iv.installation
        travaux.append({'jour': iv.date_prevue, 'type': iv.type_intervention,
                        'installation_id': inst.id, 'intervention_id': iv.id, 'client': _client(inst),
                        **weather.point_meteo(*position_du_site(inst), inst.site_ville)})
    for jour_pose, chantiers in (datees or {}).items():
        if jour_pose < jour:
            continue
        for inst in chantiers:
            travaux.append({'jour': jour_pose, 'type': Intervention.Type.POSE.value,
                            'installation_id': inst.id, 'intervention_id': None, 'client': _client(inst),
                            **weather.point_meteo(*position_du_site(inst), inst.site_ville)})
    risques, connues = weather.risques_meteo(travaux, lus)
    risques.sort(key=lambda r: (r['jour'], r['installation_id'], r['intervention_id'] or 0))
    return risques, connues


def voit_la_meteo_a_risque(user):
    """ACHT1901 (D-CHL5-2) — « bureau seulement » : le risque météo n'est
    servi ni au rôle Technicien ni, a fortiori, au client. Même règle que la
    fiche réservée au bureau (``permissions.peut_modifier_la_fiche``)."""
    return peut_modifier_la_fiche(user)


def _meteo(interventions, datees, user):
    """Clé ``meteo`` du planning : ``null`` tant qu'aucune prévision n'est
    connue pour la semaine (jamais « pas de risque » par défaut), et ``null``
    pour qui n'est pas du bureau. ``par_ville`` : les chantiers sans position
    dont la prévision LUE est celle de leur ville, jour par jour. ``ciels``
    (ACHT1940) : ciel et température de chaque jour lu, lieu par lieu."""
    if not voit_la_meteo_a_risque(user):
        return None
    lus = []
    risques, connues = meteo_des_travaux(interventions, datees, lus=lus)
    if not connues:
        return None
    return {'seuil_pluie_mm': weather.SEUIL_PLUIE_MM, 'seuil_vent_kmh': weather.SEUIL_VENT_KMH,
            'risques': [{'date': r['jour'].isoformat(), 'installation_id': r['installation_id'],
                         'intervention_id': r['intervention_id'], 'client': r['client'],
                         'ville': r['ville'], 'source': r['source'],
                         'nature': r['nature'], 'causes': r['causes'],
                         'temperature_c': weather.ciel_du_jour(r['prevision'])[1],
                         'texte': r['texte']} for r in risques],
            'ciels': weather.ciels_par_jour(lus),
            'par_ville': [{'date': jour.isoformat(), 'installation_id': pk} for jour, pk in sorted(
                {(t['jour'], t['installation_id']) for t in lus if t['source'] == 'ville'})]}


def _client(inst):
    c = inst.client
    return f'{c.prenom or ""} {c.nom}'.strip() if inst.client_id else None


def _ville_reconnue(inst):
    """D-CHL5-40 — la ville seule suffit-elle à lire la météo de ce chantier ?"""
    return weather.point_meteo(None, None, inst.site_ville)['source'] == 'ville'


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
                 .exclude(est_estampillee()).exclude(Exists(_pose_datee()))
                 .select_related('client', 'devis', 'lead').order_by('date_pose_prevue', 'pk')):
        par_jour[inst.date_pose_prevue].append(inst)
    return par_jour


def _miennes(company, user, debut, fin):
    """G1 — ``(ids d'interventions, ids d'équipes)`` d'un compte BORNÉ : les
    interventions de la fenêtre qui le concernent, même quand le chantier n'est
    pas dans sa portée (la portée d'un chantier se lit au responsable et au
    créateur : le poseur affecté lisait « Libre » le jour où il pose).

    « Le concernent » = ``selectors_portee.interventions_du_compte``, la source
    de la liste, de l'accueil et de la fiche. ``None`` pour un compte qui voit
    tout. Le lecteur « état seulement » n'est jamais élargi. Deux
    requêtes, quel que soit le nombre de chantiers."""
    if visible_user_ids(user) is None:
        return None
    if lit_seulement_l_etat(user):
        return set(), set()
    equipes = set(equipes_du_compte(user).values_list('id', flat=True))
    base = Intervention.objects.filter(
        company=company, annulee=False, date_prevue__range=(debut, fin),
        installation__company=company, installation__annule=False)
    return set(interventions_du_compte(base, user).values_list('pk', flat=True)), equipes


def qui_sort(company, installations, debut, fin, miennes=()):
    """ACHT1513 — LA lecture de « qui pose quel jour », une seule pour la
    grille du Planning et « À charger demain matin » du Matériel :
    ``(interventions, datees)``. ``interventions`` = interventions non annulées
    de la fenêtre (``selectors.interventions_actives``) sur les chantiers de la
    portée, par date puis clé ; ``datees`` = ``{jour: [chantier]}`` des poses
    datées sans intervention (``_dates_sans_intervention``). Deux requêtes.
    ``miennes`` (G1) = interventions ajoutées une à une, hors de cette portée :
    jamais les autres interventions du même chantier."""
    interventions = list(
        selectors.interventions_actives(company, debut, fin)
        .filter(Q(installation__in=installations.values('pk')) | Q(pk__in=miennes))
        .select_related('installation', 'installation__client', 'installation__devis',
                        'equipe_ref', 'technicien')
        .order_by('date_prevue', 'id'))
    return interventions, _dates_sans_intervention(installations, debut, fin)


def equipes_heritees(company, interventions, datees, jour=None):
    """S4 — ``{installation_id: (equipe | None, technicien | None)}`` pour les
    chantiers qui ont, dans la fenêtre, une pose sans équipe ni technicien :
    qui la fait selon LA lecture de la carte et de la fiche
    (``entete_chantier.equipes_des_chantiers``), jamais une seconde règle. Le
    nom rendu est ramené à sa ligne : le technicien de la pose retenue quand
    c'est lui qu'il nomme, sinon l'équipe de ce nom (unique par société). Rien
    pour un chantier que la fiche dit sans équipe. ``jour`` : celui que lit
    l'appelant, à défaut celui du serveur. Nombre de requêtes constant."""
    chantiers = {iv.installation_id: iv.installation for iv in interventions
                 if iv.type_intervention == Intervention.Type.POSE and _cle_ligne(iv) is None}
    for liste in datees.values():
        chantiers.update({i.pk: i for i in liste})
    if not chantiers:
        return {}
    poses = poses_retenues(chantiers.values(), jour)
    noms = equipes_des_chantiers(list(chantiers.values()), poses)
    equipes = {}
    if any(noms.values()):
        equipes = {e.nom.strip(): e for e in Equipe.objects.filter(company=company)}
    heritees = {}
    for pk, nom in noms.items():
        if nom is None:
            continue
        pose = poses.get(pk)
        if (pose is not None and not pose.equipe_ref_id and pose.technicien_id
                and (equipe_de_pose(pose) or '').strip() == nom):
            heritees[pk] = (None, pose.technicien)
        elif nom in equipes:
            heritees[pk] = (equipes[nom], None)
    return heritees


def _qui_pose(iv, heritees):
    """``(equipe, technicien)`` d'une intervention : les siens ; une pose qui
    n'a ni l'un ni l'autre prend ceux de son chantier (``equipes_heritees``).
    Une visite ou un contrôle sans personne reste sans équipe."""
    if iv.type_intervention == Intervention.Type.POSE and _cle_ligne(iv) is None:
        return heritees.get(iv.installation_id, (None, None))
    return iv.equipe_ref, iv.technicien


def _cle_de(equipe, technicien):
    """La ligne du planning de ``(equipe, technicien)`` (``_cle_ligne``)."""
    if equipe is not None:
        return equipe.id
    return f't{technicien.id}' if technicien is not None else None


def sorties_du_jour(company, installations, jour):
    """ACHT1513 — qui sort le jour ``jour``, dans l'ordre de la grille : une
    entrée par (équipe ou technicien, chantier) avec ses interventions, puis
    les poses datées sans intervention (``interventions`` vide). Le Matériel y
    accroche ses listes de chargement ; une sortie sans liste reste servie."""
    interventions, datees = qui_sort(company, installations, jour, jour)
    jours_pose = jours_de_pose_par_chantier(
        company, {iv.installation_id for iv in interventions if iv.type_intervention == 'pose'})
    heritees = equipes_heritees(company, interventions, datees)
    sorties = {}
    for iv in interventions:
        equipe, technicien = _qui_pose(iv, heritees)
        cle = (_cle_de(equipe, technicien), iv.installation_id)
        if cle not in sorties:
            rang = jour_sur_total(iv, jours_pose) or {}
            sorties[cle] = {'equipe': equipe, 'technicien': technicien,
                            'installation': iv.installation, 'interventions': [],
                            'type_libelle': iv.get_type_intervention_display(),
                            'jour_rang': rang.get('n'), 'jour_total': rang.get('total')}
        sorties[cle]['interventions'].append(iv)
    resultat = list(sorties.values())
    for inst in datees.get(jour, []):
        equipe, technicien = heritees.get(inst.pk, (None, None))
        resultat.append({'equipe': equipe, 'technicien': technicien, 'installation': inst,
                         'interventions': [], 'type_libelle': Intervention.Type.POSE.label,
                         'jour_rang': None, 'jour_total': None})
    return resultat


def _panneaux(company, chantiers):
    """``{pk: nombre de panneaux | None}`` : les lignes « panneau » de la
    nomenclature GELÉE, même règle que l'entête de la fiche
    (``entete_chantier._materiel``), en UNE lecture du catalogue pour toute la
    semaine. ``None`` sans nomenclature ou sans panneau : jamais « 0 panneau »."""
    from apps.stock.selectors import produits_qs
    from .entete_chantier import _genre
    boms = {i.pk: [li for li in (i.bom or []) if isinstance(li, dict) and li.get('produit_id')]
            for i in chantiers}
    ids = {li['produit_id'] for bom in boms.values() for li in bom}
    if not ids:
        return dict.fromkeys(boms)
    panneaux = {p.pk for p in produits_qs().filter(
        company=company, id__in=ids).select_related('categorie', 'fiche_technique')
        if _genre(p) == 'panneau'}
    totaux = {}
    for pk, bom in boms.items():
        total = 0
        for li in bom:
            if li['produit_id'] in panneaux:
                try:
                    total += float(li.get('quantite') or 0)
                except (TypeError, ValueError):
                    continue
        totaux[pk] = (int(total) if total == int(total) else total) if total > 0 else None
    return totaux


def _complements(company, chantiers, user):
    """``{pk: {...}}`` : ce que la carte dit de son chantier, lu EN LOT aux
    sources des autres écrans, jamais recalculé ici : ``nb_panneaux``
    (nomenclature gelée), ``materiel_manques`` (``resumes_materiel``, la liste
    des chantiers), ``materiel_en_route`` (rien ne manque mais tout n'est pas
    arrivé : ``{livraison_prevue}``, date ``null`` si le fournisseur ne l'a pas
    dite ; ``null`` sinon), ``retard_jours`` (``retard_du_chantier``) et
    ``confirmation`` (``confirmations_date_pose``, ACHT1902)."""
    from core.dates import aujourd_hui_local
    from .confirmation_pose import confirmations_date_pose
    from .date_de_pose import poses_par_chantier
    from .retard_chantier import retard_du_chantier
    chantiers = list({i.pk: i for i in chantiers}.values())
    if not chantiers:
        return {}
    jour = aujourd_hui_local()
    panneaux, resumes = _panneaux(company, chantiers), resumes_materiel(chantiers)
    poses = poses_par_chantier(chantiers)
    en_route = {pk for pk, r in resumes.items() if r and r['etat'] == 'en_route'}
    livraisons = _livraisons_prevues([c for c in chantiers if c.pk in en_route])
    # Même garde que la route des confirmations : pas au lecteur « état seulement ».
    confirmations = {} if lit_seulement_l_etat(user) else {
        f['installation']: {cle: f[cle] for cle in ('etat', 'date', 'date_proposee')}
        for f in confirmations_date_pose(chantiers, jour=jour)}
    return {i.pk: {'nb_panneaux': panneaux.get(i.pk),
                   'materiel_manques': (resumes.get(i.pk) or {}).get('manques'),
                   'materiel_en_route': {
                       'livraison_prevue': livraisons[i.pk].isoformat() if i.pk in livraisons else None,
                   } if i.pk in en_route else None,
                   'retard_jours': retard_du_chantier(i, jour, poses.get(i.pk, []))['jours'],
                   'confirmation': confirmations.get(i.pk)} for i in chantiers}


def _cles_du_chantier(complement, est_une_pose):
    """Les clés de ``_complements`` sur UNE carte. La réponse du client vaut
    pour la pose entière : servie à l'identique sur CHACUN de ses jours, et
    ``null`` sur une carte qui n'est pas une pose."""
    return {'nb_panneaux': complement['nb_panneaux'],
            'materiel_manques': complement['materiel_manques'],
            'materiel_en_route': complement['materiel_en_route'],
            'retard_jours': complement['retard_jours'],
            'confirmation_client': complement['confirmation'] if est_une_pose else None}


def _carte_sans_intervention(inst, complement):
    """Carte d'une pose datée sans intervention : ``intervention_id`` et
    « jour N sur M » ``null`` (rien à compter), jamais en conflit (aucune
    affectation écrite)."""
    latitude, longitude = position_du_site(inst)
    return {'intervention_id': None, 'installation_id': inst.id,
            'reference': inst.reference, 'client': _client(inst),
            'ville': inst.site_ville, 'type': Intervention.Type.POSE.value,
            'type_libelle': Intervention.Type.POSE.label,
            'puissance_kwc': _kwc(inst), 'statut': 'confirmee',
            'jour_rang': None, 'jour_total': None, 'conflit': False,
            'latitude': latitude, 'longitude': longitude, 'ville_reconnue': _ville_reconnue(inst),
            **_cles_du_chantier(complement, True)}


def _raisons_du_materiel(chantiers, preparations):
    """``{pk: raison}`` des chantiers qui attendent leur matériel : « commandé,
    en route » (tout est commandé), « commandé en partie », ou « pas encore
    commandé » (aucun bon parti ; un brouillon ne compte pas). Une requête."""
    from apps.achats.selectors import chantiers_deja_commandes
    a_commander = [c for c in chantiers
                   if preparations[c.pk].get('etat_materiel') == 'a_commander']
    partis = chantiers_deja_commandes(
        {c.company_id for c in a_commander}, [c.pk for c in a_commander]) if a_commander else set()
    raisons = {c.pk: 'commandé en partie' if c.pk in partis else 'pas encore commandé'
               for c in a_commander}
    return {**raisons, **{c.pk: 'commandé, en route' for c in chantiers
                          if preparations[c.pk].get('etat_materiel') == 'en_route'}}


def _a_placer(installations, user):
    """Chantiers avant « En cours », non annulés, sans date de pose au sens
    de ``date_de_pose`` (règle unique, rejeu C1) : ni ``date_pose_prevue`` ni
    intervention de pose non annulée datée.

    CRITIQUE I5 — filtre du statut EN BASE, préchargements du viewset
    retirés, tranche à ``MAX_A_PLACER`` AVANT le calcul par ligne.

    ``prete`` = il ne manque QUE la date (``verdict_de_pose``) : ces chantiers
    sont ``prets_a_dater`` dans la synthèse, jamais ``prets_a_poser`` (qui exige
    date, équipe et accord du client) ; ``prete_libelle`` le dit.
    ``avertissement_dossier`` : le dossier réseau pas en règle, qui avertit sans
    empêcher « prête » ; ``None`` sinon."""
    lignes = (installations.prefetch_related(None)
              .filter(Q(date_pose_prevue__isnull=True) | est_estampillee(),
                      annule=False, statut__in=statuts_avant_pose())
              .exclude(Exists(_pose_datee()))
              .select_related('client', 'devis', 'lead', 'technicien_responsable')
              .order_by('date_creation', 'pk')[:MAX_A_PLACER])
    lignes = list(lignes)
    preparations = preparations_chantiers(lignes, user)
    raisons = _raisons_du_materiel(lignes, preparations)
    res = []
    for inst in lignes:
        manques = manques_avant_pose(preparations[inst.pk])
        prete = verdict_de_pose(preparations[inst.pk]) == 'a_dater'
        res.append({'installation_id': inst.id, 'reference': inst.reference,
                    'client': _client(inst), 'ville': inst.site_ville,
                    'puissance_kwc': _kwc(inst), 'prete': prete,
                    'prete_libelle': 'Prête, date de pose à fixer' if prete else None,
                    'avertissement_dossier': preparations[inst.pk].get('avertissement_dossier'),
                    'manques': manques, 'raison_materiel': raisons.get(inst.pk)})
    return res


def _remede(company, conflit_ivs, jour, pris=None):
    """Première proposition pour la dernière intervention non commencée.

    Tour 3 du Planning (G4) — ``pris`` : les créneaux ``(technicien, date)``
    déjà proposés à un autre conflit de la semaine ; deux remèdes ne visent
    jamais le même créneau (la proposition suivante est prise, sinon aucune)."""
    pris = set() if pris is None else pris
    non_commencees = [iv for iv in conflit_ivs if iv.statut in (
        Intervention.Statut.A_PREPARER, Intervention.Statut.PRETE)]
    if not non_commencees:
        return None
    iv = max(non_commencees, key=lambda x: x.id)
    props = selectors.suggerer_creneau(
        company, chantier_id=iv.installation_id, type_intervention=iv.type_intervention,
        date_cible=jour + datetime.timedelta(days=1), n=len(pris) + 1)['propositions']
    libre = next((p for p in props
                  if (p['technicien_id'], str(p['date'])) not in pris), None)
    if libre is None:
        return None
    pris.add((libre['technicien_id'], str(libre['date'])))
    return {'installation_id': iv.installation_id, 'reference': iv.installation.reference,
            'technicien_nom': libre['nom'], 'date': libre['date'],
            # ACHT1527 — complétés en lot par ``_nommer_les_remedes``.
            'nom_personne': None, 'equipe_nom': None,
            # « Proposé ici » : la ligne visée (l'équipe, à défaut la personne).
            'technicien_id': libre['technicien_id'], 'equipe_id': None}


def _nommer_les_remedes(company, conflits):
    """ACHT1527 — un remède nomme une PERSONNE (prénom et nom, D-CHL5-25,
    jamais un identifiant de compte) et son équipe quand elle en a une. Deux
    requêtes pour tous les conflits de la semaine, aucune sans remède."""
    from django.contrib.auth import get_user_model
    remedes = [(c['remede'], c['remede']['technicien_id'])
               for c in conflits if c['remede']]
    ids = {tech_id for _remede, tech_id in remedes}
    if not ids:
        return
    personnes = {u.id: u for u in get_user_model().objects.filter(company=company, id__in=ids)}
    equipes = {}
    for membre_id, equipe_id, nom in (
            Equipe.objects.filter(company=company, actif=True, membres__in=ids)
            .order_by('nom', 'id').values_list('membres', 'id', 'nom')):
        equipes.setdefault(membre_id, (equipe_id, nom))
    for remede, tech_id in remedes:
        personne = personnes.get(tech_id)
        remede['nom_personne'] = nom_personne(personne) if personne is not None else None
        remede['equipe_id'], remede['equipe_nom'] = equipes.get(tech_id, (None, None))


def _conflits_de_personnes(interventions, deja):
    """G2 — une même PERSONNE sur deux chantiers le même jour, quelle que soit
    la ligne : ``[(jour, [noms], [interventions])]``. Qui est sur une
    intervention : ``selectors.membres_intervention`` (technicien et équipe),
    lu dans le préchargement, sans requête. Les personnes prises par les mêmes
    interventions font UN conflit. ``deja`` = ``{jour: [ids]}`` des conflits
    d'équipe : un membre pris par ce seul conflit n'en fait pas un second."""
    prises, noms = defaultdict(list), {}
    for iv in interventions:
        equipe = iv.equipe_ref.membres if iv.equipe_ref_id else iv.equipe
        noms.update({p.id: nom_personne(p)
                     for p in [iv.technicien, *equipe.all()] if p is not None})
        for personne_id in selectors.membres_intervention(iv):
            prises[(iv.date_prevue, personne_id)].append(iv)
    groupes = {}
    for (jour, personne_id), ivs in prises.items():
        ids = {iv.id for iv in ivs}
        if (len({iv.installation_id for iv in ivs}) < 2
                or any(ids <= equipe for equipe in deja.get(jour, ()))):
            continue
        groupes.setdefault((jour, tuple(sorted(ids))), ([], ivs))[0].append(noms[personne_id])
    return [(jour, sorted(qui), ivs) for (jour, _ids), (qui, ivs) in sorted(
        groupes.items(), key=lambda g: g[0])]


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
    ids = [int(k[1:]) for k in par_equipe if isinstance(k, str)]
    noms = {f't{u.id}': nom_personne(u) or 'Technicien (nom à renseigner)'
            for u in get_user_model().objects.filter(company=company, id__in=ids)}
    return {k: noms.get(k, 'Technicien (nom à renseigner)')
            for k in par_equipe if isinstance(k, str)}


def _carte(iv, jours_pose, en_conflit, complement):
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
            'latitude': latitude, 'longitude': longitude, 'ville_reconnue': _ville_reconnue(inst),
            **_cles_du_chantier(complement, iv.type_intervention == Intervention.Type.POSE)}


def _dire_ce_qui_se_deplace(rows, a_placer, user):
    """Pose ``peut_modifier`` sur chaque carte de ``rows`` et chaque « à placer »
    (rendus tels quels). La semaine se LIT plus large qu'elle ne s'écrit (son
    équipe, G1) : vrai seulement si les routes que l'écran appelle acceptent CE
    chantier de CE compte. Changer la date = ``planifier-pose`` ; retirer = la
    date de chaque pose, puis celle du chantier. Un jour de pose refusé fige
    les autres : ils bougent ensemble. Une requête par portée distincte."""
    cartes = [c for eq in rows for j in eq['jours'] for c in j['cartes']]
    poses = {c['intervention_id']: c['installation_id'] for c in cartes
             if c['intervention_id'] and c['type'] == Intervention.Type.POSE}
    ids, lues = {c['installation_id'] for c in cartes + a_placer}, {}
    chantier = _vue_de_la_route('installation-detail')
    with portee_memorisee():
        ouverts = les_objets_ouverts(chantier, 'planifier_pose', user, ids, lues=lues)
        ouverts &= les_objets_ouverts(chantier, 'partial_update', user, ids, methode='PATCH',
                                      corps={'date_pose_prevue': None}, lues=lues)
        libres = les_objets_ouverts(_vue_de_la_route('intervention-detail'), 'partial_update', user,
                                    poses, methode='PATCH', corps={'date_prevue': None}, lues=lues)
    figes = {inst for iv, inst in poses.items() if iv not in libres}
    for c in cartes + a_placer:
        c['peut_modifier'] = c['installation_id'] in ouverts - figes
    return a_placer


def planning_semaine(company, installations, user, debut):
    """``installations`` = queryset de portée de l'écran (société + visibilité)."""
    # G5 — la semaine se lit sur sept jours ; le dernier n'est servi que s'il
    # porte une carte (une pose du dimanche n'était nulle part à l'écran).
    dimanche = debut + datetime.timedelta(days=NB_JOURS)
    portee = _miennes(company, user, debut, dimanche)
    miennes, mes_equipes = portee or ((), ())
    ivs, sans_iv = qui_sort(company, installations, debut, dimanche, miennes)
    nb_jours = NB_JOURS + (dimanche in sans_iv or any(iv.date_prevue == dimanche for iv in ivs))
    jours = [debut + datetime.timedelta(days=i) for i in range(nb_jours)]
    fin = jours[-1]
    complements = _complements(
        company, [iv.installation for iv in ivs] + [i for v in sans_iv.values() for i in v], user)
    # « Jour N sur M » : la règle unique (critique C4), poses seules.
    jours_pose = jours_de_pose_par_chantier(
        company, {iv.installation_id for iv in ivs if iv.type_intervention == 'pose'})
    # Cartes par équipe (None = sans équipe canonique) et par jour.
    # ``affectees`` = les affectations écrites, seules lues par les conflits ;
    # ``par_equipe`` et ``datees_par_ligne`` = la grille et la charge, où une
    # pose sans personne suit l'équipe de son chantier (S4).
    heritees = equipes_heritees(company, ivs, sans_iv)
    affectees = defaultdict(lambda: defaultdict(list))
    par_equipe = defaultdict(lambda: defaultdict(list))
    for iv in ivs:
        affectees[_cle_ligne(iv)][iv.date_prevue].append(iv)
        par_equipe[_cle_de(*_qui_pose(iv, heritees))][iv.date_prevue].append(iv)
    datees_par_ligne = defaultdict(lambda: defaultdict(list))
    for jour, chantiers in sans_iv.items():
        for inst in chantiers:
            cle = _cle_de(*heritees.get(inst.pk, (None, None)))
            datees_par_ligne[cle][jour].append(inst)
    lignes_servies = list(par_equipe) + [k for k in datees_par_ligne if k not in par_equipe]
    conflits, en_conflit, deja, pris = [], set(), defaultdict(list), set()
    equipes = list(Equipe.objects.filter(company=company).filter(
        Q(actif=True) | Q(id__in=[k for k in lignes_servies if isinstance(k, int)])
    ).prefetch_related('membres'))
    noms = {e.id: e.nom for e in equipes}
    for eid, par_jour in affectees.items():
        if not isinstance(eid, int):   # I7 — ni « Sans équipe » ni un technicien seul
            continue
        for jour, cartes in sorted(par_jour.items()):
            if len({iv.installation_id for iv in cartes}) >= 2:
                en_conflit.update(iv.id for iv in cartes)
                deja[jour].append({iv.id for iv in cartes})
                conflits.append({
                    'date': jour.isoformat(), 'equipe_id': eid,
                    'equipe_nom': noms.get(eid, 'Sans équipe'),
                    'genre': 'equipe', 'personnes': [],
                    'cartes': [iv.id for iv in cartes],
                    'remede': _remede(company, cartes, jour, pris)})
    for jour, qui, cartes in _conflits_de_personnes(ivs, deja):
        en_conflit.update(iv.id for iv in cartes)
        conflits.append({
            # ``equipe_nom`` = QUI est en double : la phrase de l'écran reste juste.
            'date': jour.isoformat(), 'equipe_id': None, 'equipe_nom': ', '.join(qui),
            'genre': 'personne', 'personnes': qui,
            'cartes': [iv.id for iv in cartes],
            'remede': _remede(company, cartes, jour, pris)})
    if portee is not None and ivs:   # D2 — compte borné : la source de la fiche
        partages = conflits_partages(
            getattr(company, 'pk', None), debut, {iv.id for iv in ivs}, conflits)
        en_conflit.update(pk for c in partages for pk in c['cartes'])
        conflits += partages
    conflits.sort(key=lambda c: c['date'])   # tri stable : l'équipe avant la personne
    # Identité stable, la même que sur « Aujourd'hui » : une seule fonction.
    from .synthese_chantiers import conflit_id, nombre_prets_a_poser
    for conflit in conflits:
        conflit['conflit_id'] = conflit_id(conflit)

    _nommer_les_remedes(company, conflits)
    indisponibilites, pleins = lire_indisponibilites(company, equipes, debut, fin)
    lignes = [(e.id, e.nom, len(e.membres.all())) for e in sorted(set(equipes), key=lambda e: e.nom)]
    # ACHT1430 — une pose d'un technicien sans équipe : une ligne à SON nom.
    noms_tech = _noms_techniciens(company, lignes_servies)
    lignes += [(k, noms_tech[k], None)
               for k in sorted(noms_tech, key=lambda k: (noms_tech[k], k))]
    if None in lignes_servies:
        lignes.append((None, 'Sans équipe', None))
    rows, charge = [], []
    visibles = visible_user_ids(user)
    # P49-05 — la portée « mes chantiers » de la synthèse et d'« Aujourd'hui »
    # (responsable OU sien par une intervention OU par son équipe) : la grille
    # reçoit ``installations``, plus étroit, qui rendait 0 au Technicien.
    prets = installations if lit_seulement_l_etat(user) else chantiers_du_compte(
        Installation.objects.filter(company=company), user)
    for eid, nom, nb in lignes:
        par_jour = par_equipe.get(eid, {})
        datees = datees_par_ligne.get(eid, {})
        tech = int(eid[1:]) if isinstance(eid, str) else None
        eid = None if tech is not None else eid
        rows.append({'equipe_id': eid, 'technicien_id': tech, 'nom': nom,
                     'initiale': initiale_equipe(nom), 'nb_membres': nb,
                     # G1 — compte borné : une case vide de CETTE ligne ne
                     # prouve pas que l'équipe est libre.
                     'lecture_partielle': visibles is not None and not (
                         eid in mes_equipes or tech in visibles),
                     'jours': [{'date': j.isoformat(),
                                'cartes': [_carte(iv, jours_pose, en_conflit,
                                                  complements[iv.installation_id])
                                           for iv in par_jour.get(j, [])]
                                + [_carte_sans_intervention(i, complements[i.pk])
                                   for i in datees.get(j, [])]}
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
                       # ACHT1900 — jours où TOUTE l'équipe est absente (hachures).
                       'jours_indisponibles': [j.isoformat() for j in sorted(pleins.get(eid, {}))],
                       # La raison de chaque jour haché (« véhicule au garage »).
                       'raisons_indisponibles': [
                           {'date': j.isoformat(), 'libelle': info['libelle'],
                            'phrase': info['phrase'], 'jusquau': info['jusquau'].isoformat()}
                           for j, info in sorted(pleins.get(eid, {}).items())],
                       # G2 — les jours où une carte de la ligne est en conflit.
                       'jours_en_double': [j.isoformat() for j, v in sorted(par_jour.items())
                                           if any(iv.id in en_conflit for iv in v)]})
    return {'debut': debut.isoformat(), 'jours': [{'date': j.isoformat()} for j in jours],
            'equipes': rows, 'conflits': conflits,
            'a_placer': _dire_ce_qui_se_deplace(rows, _a_placer(installations, user), user),
            'charge': charge,
            'nb_prets_a_poser': nombre_prets_a_poser(prets, user),
            'indisponibilites': indisponibilites,
            'peut_saisir_indisponibilite': peut_saisir_indisponibilite(user),
            'meteo': _meteo(ivs, sans_iv, user), 'a_confirmer_par_client': None,
            'legende': [{'cle': cle, 'libelle': libelle} for cle, libelle in LEGENDE]}
