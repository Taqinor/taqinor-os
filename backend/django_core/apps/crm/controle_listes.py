"""L5S-056 — les listes du « Contrôle du suivi » écrites à côté de
``controle_suivi.py`` (qui ne grossit plus). Lecture seule : aucune écriture.
"""
import datetime
import re

from .cadence_reperes import CHAMP_MISE_AU_FROID
from .models import LeadActivity, RelanceEtape
from . import horaires, stages

#: Fenêtre de la liste des mises au Froid, aujourd'hui compris (jours
#: calendaires Africa/Casablanca).
MISES_AU_FROID_JOURS = 7


#: D-SUIVI-29 — le jour où le journal des raisons (``CHAMP_MISE_AU_FROID``) est
#: entré en service : avant lui, une mise au Froid ne pouvait pas dire la sienne.
JOURNAL_DES_RAISONS_DEPUIS = datetime.date(2026, 12, 28)


#: L5S-270 — la phrase servie pour une raison que personne ne sait dire.
RAISON_FROID_AUTRE = 'autre raison'
#: Une clé (``Lead.ParcRaison`` ou autre code) : ni espace ni majuscule.
_CLE_BRUTE = re.compile(r'[a-z0-9_]*')


def raison_froid_servie(valeur):
    """L5S-270 — la phrase française d'une mise au Froid, jamais la clé brute.
    Un code de ``Lead.ParcRaison`` (geste d'une personne) rend son libellé, lu
    chez la fiche par ``selectors.libelle_raison_froid`` ; la phrase écrite
    par le moteur reste telle quelle ; un code inconnu ou une raison vide
    rend ``RAISON_FROID_AUTRE``."""
    from .selectors import libelle_raison_froid

    valeur = (valeur or '').strip()
    libelle = libelle_raison_froid(valeur)
    if libelle:
        return libelle
    return RAISON_FROID_AUTRE if _CLE_BRUTE.fullmatch(valeur) else valeur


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
        'lead_stage': note.lead.stage,
        'owner_nom': nom_affichable_responsable(note.lead.owner),
        'date': note.created_at.astimezone(horaires.CASABLANCA).date().isoformat(),
        'raison': raison_froid_servie(note.new_value),
    }) for note in dernieres.values()]


def passages_au_froid_avant(company, portee_ids, owner, today):
    """Combien de fiches, encore au Froid, y sont passées pendant les
    ``MISES_AU_FROID_JOURS`` jours juste AVANT la liste ``mises_au_froid`` :
    même règle, même longueur. UN COUNT."""
    fin = datetime.datetime.combine(
        today - datetime.timedelta(days=MISES_AU_FROID_JOURS - 1),
        datetime.time(0, 0), tzinfo=horaires.CASABLANCA)
    notes = LeadActivity.objects.filter(
        company=company, field=CHAMP_MISE_AU_FROID, lead_id__in=portee_ids,
        lead__stage=stages.COLD, created_at__lt=fin,
        created_at__gte=fin - datetime.timedelta(days=MISES_AU_FROID_JOURS))
    if owner is not None:
        notes = notes.filter(lead__owner_id=owner)
    return notes.values('lead_id').distinct().count()


#: L5S-226 — ce que compte « En retard » au contrôle, dit en clair : le
#: cockpit d'équipe compte le même retard sur un autre périmètre
#: (``cockpit_equipe.REGLE_RETARDS``).
REGLE_EN_RETARD = (
    'Étapes ouvertes dont l’échéance est passée d’au moins un jour ouvré, et '
    'fiches dont le seul retard est un rappel posé à la main. Les jours '
    'd’absence du responsable ne comptent pas. Seules les fiches que vous '
    'pouvez voir sont comptées.')


def avec_regle_premier_contact(controle):
    """L5S-226 — pose la RÈGLE, en clair, à côté du nombre de premiers contacts
    hors délai : la carte « SLA premier contact » voisine compte autrement
    (heures d'horloge sans rien retirer, fiches reprises de l'ancien CRM
    comprises). ``None`` sans délai (désactivé, ou hors rôle)."""
    controle['exceptions']['en_retard']['regle'] = REGLE_EN_RETARD
    delai = controle['seuils']['premier_contact_heures']
    controle['exceptions']['premier_contact_hors_delai']['regle'] = (
        f'Fiches à l’étape « {stages.STAGE_LABELS[stages.NEW]} », jamais '
        f'contactées, qui attendent depuis {delai} h ou plus. Les jours non '
        'ouvrés de la société ne comptent pas ; les fiches reprises de '
        'l’ancien CRM non plus.' if delai else None)
    return controle


def _deja_decidees():
    """Vrai pour une fiche dont la suite est DÉCIDÉE (L5S-050) : signée, au
    Froid (raison écrite ou non), ou en Standby — parquée jusqu'à une date, et
    listée par ``standby_echus`` quand elle est passée."""
    from django.db.models import Q

    return (Q(stage__in=(stages.SIGNED, stages.COLD))
            | Q(parc_etat='standby', parc_raison__gt=''))


def _restes_d_import(responsables):
    """``liste_froide._q_restes_odoo`` pour chaque responsable de la portée :
    la réponse ne dépend pas de qui lit."""
    from .liste_froide import _q_restes_odoo

    restes = _q_restes_odoo(None)
    for pk in sorted(responsables):
        restes |= _q_restes_odoo(pk)
    return restes


def _sans_etape_ouverte(company, portee, proprietaire):
    """Les fiches de la portée sans AUCUNE étape ouverte, hors perdues, « ne
    plus contacter » et restes d'import, avec leur responsable."""
    from django.db.models import Exists, OuterRef

    return (portee
            .filter(perdu=False, ne_plus_contacter=False)
            .exclude(_restes_d_import(set(proprietaire.values()) - {None}))
            .annotate(_une_ouverte=Exists(RelanceEtape.objects.filter(
                company=company, lead_id=OuterRef('pk'),
                statut=RelanceEtape.Statut.A_FAIRE)))
            .filter(_une_ouverte=False)
            # La portée d'un rôle restreint est un `DISTINCT` : on ne lit
            # que les colonnes servies.
            .select_related('owner')
            .only('id', 'nom', 'prenom', 'stage', 'owner',
                  'owner__username', 'owner__first_name',
                  'owner__last_name'))


def froid_avant_regle(company, portee, proprietaire):
    """D-SUIVI-29 — ``[(owner_id, ligne)]`` des fiches rangées au Froid AVANT
    ``JOURNAL_DES_RAISONS_DEPUIS`` et sans raison écrite : à part de
    ``sans_prochaine_etape`` (mêmes autres exclusions), et sans raison
    inventée. Une fiche passée au Froid depuis n'y est jamais. UNE requête.

    ``date`` : le dernier passage au Froid lu au journal, nul s'il n'y a pas
    laissé de trace ; le plus ancien d'abord, les inconnus à la fin."""
    from django.db.models import Exists, OuterRef, Q, Subquery

    from .serializers import nom_affichable_lead, nom_affichable_responsable

    regle = datetime.datetime.combine(
        JOURNAL_DES_RAISONS_DEPUIS, datetime.time(0, 0),
        tzinfo=horaires.CASABLANCA)
    notes = LeadActivity.objects.filter(
        company=company, lead_id=OuterRef('pk'))
    passage = (notes.filter(field='stage', new_value__in=(
                   stages.COLD, stages.STAGE_LABELS[stages.COLD]))
               .order_by('-created_at').values('created_at')[:1])
    leads = (_sans_etape_ouverte(company, portee, proprietaire)
             .filter(stage=stages.COLD)
             .filter(Q(parc_raison__isnull=True) | Q(parc_raison=''))
             .exclude(Exists(notes.filter(field=CHAMP_MISE_AU_FROID,
                                          new_value__gt='')))
             .annotate(_passage=Subquery(passage))
             .filter(Q(_passage__lt=regle)
                     | Q(_passage__isnull=True, date_creation__lt=regle)))
    lignes = []
    for lead in leads:
        jour = (lead._passage.astimezone(horaires.CASABLANCA).date()
                if lead._passage else None)
        lignes.append((lead.owner_id, {
            'lead': lead.pk,
            'lead_nom': nom_affichable_lead(lead),
            'lead_stage': lead.stage,
            'owner_nom': nom_affichable_responsable(lead.owner),
            'date': jour.isoformat() if jour else None,
        }))
    lignes.sort(key=lambda paire: (paire[1]['date'] is None,
                                   paire[1]['date'] or '', paire[1]['lead']))
    return lignes


def sans_prochaine_etape(company, portee, proprietaire, today):
    """L5S-066 — ``[(owner_id, ligne)]`` de TOUTES les fiches sans suite : sans
    aucune étape ouverte, qu'elles en aient déjà eu une ou jamais. Écartées :
    perdues, « ne plus contacter », Signé, Froid, Standby, restes d'import.
    Une fiche en retard a une étape ouverte : elle n'y est pas. UNE requête.

    ``derniere_etape_le`` / ``depuis_jours`` (jours calendaires) sont nuls pour
    une fiche jamais placée ; le plus ancien d'abord, les inconnus à la fin."""
    from django.db.models import OuterRef, Subquery

    from .serializers import nom_affichable_lead, nom_affichable_responsable

    derniere = (RelanceEtape.objects
                .filter(company=company, lead_id=OuterRef('pk'),
                        traite_le__isnull=False)
                .order_by('-traite_le').values('traite_le')[:1])
    leads = (_sans_etape_ouverte(company, portee, proprietaire)
             .exclude(_deja_decidees())
             .annotate(_derniere_etape=Subquery(derniere)))
    lignes = []
    for lead in leads:
        clos = lead._derniere_etape
        jour = clos.astimezone(horaires.CASABLANCA).date() if clos else None
        lignes.append((lead.owner_id, {
            'lead': lead.pk,
            'lead_nom': nom_affichable_lead(lead),
            'lead_stage': lead.stage,
            'owner_nom': nom_affichable_responsable(lead.owner),
            'stage': lead.stage,
            'derniere_etape_le': jour.isoformat() if jour else None,
            'depuis_jours': (today - jour).days if jour else None,
        }))
    lignes.sort(key=lambda paire: (paire[1]['depuis_jours'] is None,
                                   -(paire[1]['depuis_jours'] or 0),
                                   paire[1]['lead']))
    return lignes


#: L5S-079 — sous ce nombre de cas, un pourcentage ne dit rien de sûr.
CAS_MIN = 20


def repere(cas, precedent):
    """L5S-079 — ce qui permet de LIRE un pourcentage : ``cas`` (son
    dénominateur), ``precedent`` (le même pourcentage sur la période de même
    longueur juste avant, ``None`` sans étape jugée) et ``assez_de_cas``."""
    return {'cas': cas, 'precedent': precedent,
            'assez_de_cas': cas >= CAS_MIN}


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


def periode_precedente(debut, debut_courant, sorts, contact, resultats, froids):
    """Le repère de chaque nombre du contrôle : les MÊMES mesures sur la
    période juste avant (autant de jours ouvrés), lues aujourd'hui (contrat,
    ``notes.periode_precedente``). ``resultats`` = ``(depuis le début d'avant,
    depuis le début courant)`` : leur différence est la période d'avant. Pur."""
    depuis_avant, depuis_courant = resultats
    return {
        'du': debut.isoformat(),
        'au': (debut_courant - datetime.timedelta(days=1)).isoformat(),
        'comptes': comptes(sorts),
        'premier_contact': {cle: contact[cle] for cle in (
            'nouveaux', 'dans_le_delai', 'mediane_minutes')},
        'resultats': {cle: nombre - depuis_courant[cle]
                      for cle, nombre in depuis_avant.items()},
        'mises_au_froid': froids,
    }


#: L5S-068 — les listes qu'on ouvre (``?liste=``) : celles des exceptions, puis
#: les comptes de ``verdict.comptes``. ``PAR_PAGE`` lignes à la fois.
EXCEPTIONS = ('en_retard', 'taches_en_attente', 'reports',
              'sans_prochaine_etape', 'premier_contact_hors_delai',
              'standby_echus', 'mises_au_froid', 'froid_avant_regle')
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


def bloc_de_liste(liste, page, total=0, lignes=()):
    """Le bloc ``liste`` servi (contrat, ``exemple_liste``)."""
    return {'cle': liste, 'total': total, 'page': page,
            'par_page': PAR_PAGE, 'lignes': list(lignes)}


def _lignes_d_etapes(company, ids, debut):
    """Les lignes d'une page d'étapes, par échéance — UNE requête."""
    from .controle_suivi import _ligne_etape

    # Au-delà de la dernière ligne : rien à lire, et un décalage géant
    # déborderait ``OFFSET`` (``bigint``).
    if debut >= len(ids):
        return []
    etapes = (RelanceEtape.objects.filter(company=company, pk__in=ids)
              .select_related('lead', 'lead__owner')
              .order_by('due_date', 'due_at', 'pk'))
    return [_ligne_etape(etape, {})
            for etape in etapes[debut:debut + PAR_PAGE]]


def page_de_liste(company, ouverte, owner, sorts, exceptions):
    """La page ouverte derrière un nombre : ``ouverte`` = ``(clé, page)`` ;
    ``sorts`` (ids d'étapes) et ``exceptions`` (``[(owner_id, ligne)]``) sont
    les lectures MÊMES des nombres, non plafonnées."""
    liste, page = ouverte
    debut = (page - 1) * PAR_PAGE
    if liste in SORTS:
        ids = sorts[liste]
        return bloc_de_liste(liste, page, len(ids),
                             _lignes_d_etapes(company, ids, debut))
    lignes = [ligne for proprietaire, ligne in exceptions[liste]
              if owner is None or proprietaire == owner]
    return bloc_de_liste(liste, page, len(lignes),
                         lignes[debut:debut + PAR_PAGE])
