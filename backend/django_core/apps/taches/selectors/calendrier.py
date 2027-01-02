"""Le calendrier de l'ERP (`/calendrier`, app Reporting) : ce que Tâches lui donne à montrer.

Deux lectures, au format d'évènement de ce calendrier : les tâches datées OUVERTES du compte
lui-même (jamais celles d'un autre, administrateur compris) et les jours fériés de sa société.
Rien d'ici ne doit entrer dans le lien `.ics` ni dans la vue d'un autre compte.
"""
import datetime

from django.db.models import Q
from django.utils import timezone

from apps.notifications.selectors import holidays_for_export
from apps.taches.choix import StatutTache
from apps.taches.confidentialite import ASSISTANT, ECRAN, nom_pour
from apps.taches.selectors.base import cle_ferie
from core.feature_flags import module_actif

MODULE = 'taches'
DROIT = 'taches_voir'
OUVERTES = (StatutTache.A_FAIRE, StatutTache.EN_ATTENTE)
#: Durée d'une tâche à heure sans estimation.
DUREE_DEFAUT_MINUTES = 30


def taches_pour_calendrier(user, debut, fin, assignee_id=None, *, requete):
    """Les tâches ouvertes et datées de `user` dans `[debut, fin]`, à leur jour prévu, sinon à leur échéance.

    `requete` : la requête de l'écran, obligatoire (`None` : un appel sans écran, dit par l'appelant).
    Sous l'en-tête de l'assistant, les titres confidentiels sont masqués ; une session d'assistance
    (support) ne reçoit rien, comme sur les routes du module. `assignee_id` d'un autre compte : rien.
    Module éteint ou sans `taches_voir` : rien."""
    # Import local : la lecture de la requête vit avec les vues du module (`views/base.py`).
    from apps.taches.views.base import est_assistant, session_d_assistance

    if requete is not None and session_d_assistance(requete):
        return []
    if not _peut_lire(user) or (assignee_id and assignee_id != user.pk):
        return []
    usage = ASSISTANT if requete is not None and est_assistant(requete) else ECRAN
    evenements = [_evenement_tache(tache, user, usage) for tache in _datees(user, debut, fin)]
    return sorted(evenements, key=lambda e: (e['date'], e['journee_entiere'], e['debut']))


def _peut_lire(user):
    company = getattr(user, 'company', None)
    return company is not None and module_actif(company, MODULE) and user.has_erp_permission(DROIT)


def _datees(user, debut, fin):
    """Les mêmes qu'à l'Agenda de Tâches (projet actif ou tâche triée, règle de la pause), ouvertes seulement."""
    from apps.taches.views.agenda import taches_de_la_periode

    return (taches_de_la_periode(user, debut, fin, J=timezone.localdate())
            .filter(Q(jour_prevu__range=(debut, fin)) | Q(jour_prevu__isnull=True, echeance__range=(debut, fin)),
                    statut__in=OUVERTES)
            .select_related('projet', 'parent', 'parent__projet')
            .order_by('pk'))


def _evenement_tache(tache, user, usage):
    titre = nom_pour(tache, usage)
    if tache.jour_prevu is not None:
        jour, heure = tache.jour_prevu, tache.heure_debut
    else:
        jour, heure, titre = tache.echeance, tache.echeance_heure, f'{titre} (à rendre)'
    return _evenement(
        cle=f'tache-{tache.pk}', type_='tache', type_label='Ma tâche', titre=titre, jour=jour,
        horaires=_horaires(jour, heure, tache.estimation_minutes), journee_entiere=heure is None,
        statut=tache.statut, statut_libelle=tache.get_statut_display(),
        assignee_id=user.pk, assignee_nom=user.get_full_name().strip() or user.username,
        obj_id=tache.pk, link_type='tache', link_id=tache.pk, url=f'/taches/aujourdhui?tache={tache.pk}')


def _horaires(jour, heure, estimation):
    """`(debut, fin)` ISO avec fuseau quand la tâche a une heure, sinon le jour seul."""
    if heure is None:
        return jour.isoformat(), jour.isoformat()
    debut = timezone.make_aware(datetime.datetime.combine(jour, heure))
    fin = debut + datetime.timedelta(minutes=estimation or DUREE_DEFAUT_MINUTES)
    return debut.isoformat(), fin.isoformat()


def _evenement(*, cle, type_, type_label, titre, jour, horaires, journee_entiere=True, statut=None,
               statut_libelle=None, assignee_id=None, assignee_nom='', obj_id=None, link_type=None,
               link_id=None, url=None):
    """La forme d'un évènement de `reporting/calendar.py` (celle des visites), jamais modifiable."""
    return {
        'id': cle, 'type': type_, 'type_label': type_label, 'title': titre, 'date': jour.isoformat(),
        'debut': horaires[0], 'fin': horaires[1], 'journee_entiere': journee_entiere,
        'statut': statut, 'statut_libelle': statut_libelle,
        'assignee_id': assignee_id, 'assignee_nom': assignee_nom, 'editable': False,
        'obj_id': obj_id, 'link_type': link_type, 'link_id': link_id, 'url': url,
    }


def feries_pour_calendrier(company, debut, fin):
    """Les jours fériés de `company` dans `[debut, fin]` : datés et annuels, sans doublon. Une requête."""
    dits = {}
    for ligne in holidays_for_export(company):
        for jour in _jours_de(ligne, debut, fin):
            dits.setdefault((jour, cle_ferie(ligne['nom'])), ligne['nom'])
    rangs, evenements = {}, []
    for (jour, _), nom in sorted(dits.items()):
        rangs[jour] = rangs.get(jour, 0) + 1
        evenements.append(_evenement(
            cle=f'ferie-{jour.isoformat()}-{rangs[jour]}', type_='ferie', type_label='Jour férié', titre=nom,
            jour=jour, horaires=(jour.isoformat(), jour.isoformat())))
    return evenements


def _jours_de(ligne, debut, fin):
    """Les jours de la plage où tombe une ligne de férié (annuel : une fois par année)."""
    if not ligne['recurrent_annuel']:
        return [ligne['date']] if debut <= ligne['date'] <= fin else []
    jours = []
    for annee in range(debut.year, fin.year + 1):
        try:
            jour = ligne['date'].replace(year=annee)
        except ValueError:  # 29 février d'une année qui n'en a pas
            continue
        if debut <= jour <= fin:
            jours.append(jour)
    return jours
