"""L5S-056 — les listes du « Contrôle du suivi » écrites à côté de
``controle_suivi.py`` (qui ne grossit plus). Lecture seule : aucune écriture.
"""
import datetime

from .cadence_reperes import CHAMP_MISE_AU_FROID
from .models import LeadActivity, RelanceEtape
from . import horaires, stages

#: Fenêtre de la liste des mises au Froid, aujourd'hui compris (jours
#: calendaires Africa/Casablanca).
MISES_AU_FROID_JOURS = 7


def mises_au_froid(company, portee_ids, today):
    """``[(owner_id, ligne)]`` des fiches de la portée passées au Froid sur les
    ``MISES_AU_FROID_JOURS`` derniers jours et qui y sont ENCORE (liste de
    l'instant), la plus ancienne d'abord, une ligne par fiche. UNE requête."""
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    depuis = datetime.datetime.combine(
        today - datetime.timedelta(days=MISES_AU_FROID_JOURS - 1),
        datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
    dernieres = {}
    for note in (LeadActivity.objects
                 .filter(company=company, field=CHAMP_MISE_AU_FROID,
                         created_at__gte=depuis, lead_id__in=portee_ids,
                         lead__stage=stages.COLD)
                 .select_related('lead', 'lead__owner')
                 .order_by('created_at', 'pk')):
        dernieres.pop(note.lead_id, None)
        dernieres[note.lead_id] = note
    return [(note.lead.owner_id, {
        'lead': note.lead_id,
        'lead_nom': nom_affichable_lead(note.lead),
        'owner_nom': nom_affichable_responsable(note.lead.owner),
        'date': note.created_at.astimezone(horaires.CASABLANCA).date().isoformat(),
        'raison': note.new_value,
    }) for note in dernieres.values()]


def _ranges_avec_raison(company):
    """Vrai pour une fiche rangée avec sa raison écrite : au Froid (journal de
    mise au Froid, L5S-055, ou ``parc_raison``), ou en Standby — parquée
    jusqu'à une date, et listée par ``standby_echus`` quand elle est passée."""
    from django.db.models import Exists, OuterRef, Q

    note = LeadActivity.objects.filter(
        company=company, lead_id=OuterRef('pk'), field=CHAMP_MISE_AU_FROID,
        new_value__gt='')
    froid = Q(stage=stages.COLD) & (Q(Exists(note)) | Q(parc_raison__gt=''))
    return froid | Q(parc_etat='standby', parc_raison__gt='')


def _restes_d_import(responsables):
    """``liste_froide._q_restes_odoo`` pour chaque responsable de la portée :
    la réponse ne dépend pas de qui lit."""
    from .liste_froide import _q_restes_odoo

    restes = _q_restes_odoo(None)
    for pk in sorted(responsables):
        restes |= _q_restes_odoo(pk)
    return restes


def sans_prochaine_etape(company, portee, proprietaire, today):
    """L5S-066 — ``[(owner_id, ligne)]`` de TOUTES les fiches sans suite : sans
    aucune étape ouverte, qu'elles en aient déjà eu une ou jamais. Écartées :
    perdues, « ne plus contacter », Signé, Froid avec raison, Standby, restes
    d'import.
    Une fiche en retard a une étape ouverte : elle n'y est pas. UNE requête.

    ``derniere_etape_le`` / ``depuis_jours`` (jours calendaires) sont nuls pour
    une fiche jamais placée ; le plus ancien d'abord, les inconnus à la fin."""
    from django.db.models import Exists, OuterRef, Subquery

    from .serializers import nom_affichable_lead, nom_affichable_responsable

    etapes = RelanceEtape.objects.filter(company=company,
                                         lead_id=OuterRef('pk'))
    derniere = (etapes.filter(traite_le__isnull=False)
                .order_by('-traite_le').values('traite_le')[:1])
    leads = (portee
             .filter(perdu=False, ne_plus_contacter=False)
             .exclude(stage=stages.SIGNED)
             .exclude(_ranges_avec_raison(company))
             .exclude(_restes_d_import(set(proprietaire.values()) - {None}))
             .annotate(_une_ouverte=Exists(etapes.filter(
                           statut=RelanceEtape.Statut.A_FAIRE)),
                       _derniere_etape=Subquery(derniere))
             .filter(_une_ouverte=False)
             # La portée d'un rôle restreint est un `DISTINCT` : on ne lit
             # que les colonnes servies.
             .select_related('owner')
             .only('id', 'nom', 'prenom', 'stage', 'owner',
                   'owner__username', 'owner__first_name',
                   'owner__last_name'))
    lignes = []
    for lead in leads:
        clos = lead._derniere_etape
        jour = clos.astimezone(horaires.CASABLANCA).date() if clos else None
        lignes.append((lead.owner_id, {
            'lead': lead.pk,
            'lead_nom': nom_affichable_lead(lead),
            'owner_nom': nom_affichable_responsable(lead.owner),
            'stage': lead.stage,
            'derniere_etape_le': jour.isoformat() if jour else None,
            'depuis_jours': (today - jour).days if jour else None,
        }))
    lignes.sort(key=lambda paire: (paire[1]['depuis_jours'] is None,
                                   -(paire[1]['depuis_jours'] or 0),
                                   paire[1]['lead']))
    return lignes


#: L5S-067 — les comptes disjoints de ``verdict.comptes`` (une étape, un sort).
SORTS = ('faites', 'tentees_sans_joindre', 'reportees', 'sautees', 'retirees',
         'ouvertes')


def _sort_de(etape):
    """Le sort d'une étape de la période, ou ``None`` : une étape ouverte déjà
    reportée se compte avec les ``reportees`` (leur propre fenêtre)."""
    if etape.statut == RelanceEtape.Statut.FAIT:
        return ('tentees_sans_joindre' if etape.outcome == 'non_joint'
                else 'faites')
    if etape.statut == RelanceEtape.Statut.SAUTEE:
        return 'sautees'
    return None if etape.nb_reports else 'ouvertes'


def etapes_par_sort(periode, retirees, reportees):
    """``{sort: [id d'étape]}`` — ``periode`` : les étapes dues de la période
    (retraits exclus) ; ``retirees`` : celles retirées pendant la période ;
    ``reportees`` : les lignes des étapes reportées de la période."""
    sorts = {sort: [] for sort in SORTS}
    for etape in periode:
        sort = _sort_de(etape)
        if sort:
            sorts[sort].append(etape.pk)
    sorts['retirees'] = [etape.pk for etape in retirees]
    sorts['reportees'] = [ligne['etape'] for ligne in reportees]
    return sorts


def comptes(sorts):
    """``verdict.comptes`` : les six nombres, et leur somme ``total``."""
    nombres = {sort: len(ids) for sort, ids in sorts.items()}
    return {'total': sum(nombres.values()), **nombres}


#: L5S-068 — les listes qu'on ouvre (``?liste=``) : celles des exceptions, puis
#: les comptes de ``verdict.comptes``. ``PAR_PAGE`` lignes à la fois.
EXCEPTIONS = ('en_retard', 'taches_en_attente', 'reports',
              'sans_prochaine_etape', 'premier_contact_hors_delai',
              'standby_echus', 'mises_au_froid')
LISTES = EXCEPTIONS + SORTS
PAR_PAGE = 50
MESSAGE_LISTE = f'Liste inconnue. Valeurs admises : {", ".join(LISTES)}.'
MESSAGE_PAGE = 'La page est un entier à partir de 1.'


def parametres_liste(parametres):
    """``(liste, page, erreurs)`` depuis ``?liste=`` et ``?page=`` ;
    ``liste`` absente → ``None`` (le contrôle entier)."""
    from .controle_suivi import entier_ascii

    liste, brut = parametres.get('liste'), (parametres.get('page') or '1')
    erreurs = {}
    if liste is not None and liste not in LISTES:
        erreurs['liste'] = MESSAGE_LISTE
    page = int(brut) if entier_ascii(brut.strip()) else 0
    if liste is not None and page < 1:
        erreurs['page'] = MESSAGE_PAGE
    return liste, page, erreurs


def liste_ouverte(liste, page, total=0, lignes=(), raison=None):
    """La forme servie d'une liste (contrat, ``exemple_liste``)."""
    return {'liste': liste, 'total': total, 'page': page,
            'par_page': PAR_PAGE, 'lignes': list(lignes), 'raison': raison}


def garder_les_listes(collecte, owner, sorts, exceptions):
    """Range dans ``collecte`` les listes ENTIÈRES du contrôle : ``sorts``
    (ids d'étapes) et ``exceptions`` (``[(owner_id, ligne)]``, filtrées ici sur
    ``owner`` comme les listes plafonnées)."""
    collecte.update(sorts)
    for nom, lignes in exceptions.items():
        collecte[nom] = [ligne for proprietaire, ligne in lignes
                         if owner is None or proprietaire == owner]


def _lignes_d_etapes(company, ids, debut):
    """Les lignes d'une page d'étapes, par échéance — UNE requête."""
    from .controle_suivi import _ligne_etape

    etapes = (RelanceEtape.objects.filter(company=company, pk__in=ids)
              .select_related('lead', 'lead__owner')
              .order_by('due_date', 'due_at', 'pk'))
    return [_ligne_etape(etape, {})
            for etape in etapes[debut:debut + PAR_PAGE]]


def ouvrir(company, user, liste, page, **parametres):
    """La page ``page`` de la liste derrière un nombre du contrôle : la MÊME
    lecture (filtre, portée, ``jours``/``owner``/``segment``), non plafonnée."""
    from .controle_suivi import controle_suivi

    collecte = {}
    controle_suivi(company, user, collecte=collecte, **parametres)
    trouves = collecte[liste]
    debut = (page - 1) * PAR_PAGE
    lignes = (_lignes_d_etapes(company, trouves, debut) if liste in SORTS
              else trouves[debut:debut + PAR_PAGE])
    return liste_ouverte(liste, page, len(trouves), lignes)
