"""Une absence déclarée depuis l'écran Équipe (L5S-082, L5S-083) : ce qui tombe
pendant ses dates, « Reporter au retour », et son retrait.

``cadence_absence`` LIT les absences pour neutraliser une mesure ; ici une
personne les écrit. Une absence ne change le responsable d'aucune fiche, ne
compte aucun report et ne pose aucune date promise. Un plan qui porte un rappel
promis au client, ou une visite, n'est JAMAIS déplacé : il est rendu à part,
pour être traité à la main.
"""
import datetime

from django.contrib.auth import get_user_model
from django.db import transaction

from core.conflit_etat import ConflitEtat
from core.dates import aujourd_hui_local

from . import horaires
from .cadence_initialisation import _verrouiller_lead
from .cadence_plan import reporter_prochaine_touche
from .cadence_touche import Demandeur
from .file_suivi import est_un_rappel_promis
from .models import LeadActivity, PeriodeAbsence, RelanceEtape

#: La durée au plus, et jusqu'où une absence se déclare à l'avance.
JOURS_MAX = 366

RAPPEL_PROMIS = 'rappel_promis'
VISITE = 'visite'


def _refus(champ, phrase):
    return ConflitEtat({'erreurs': {champ: phrase}})


def controler_dates(debut, fin):
    """Les règles entre les deux dates (409 : le schéma ne sait pas les dire)."""
    if fin < debut:
        raise _refus('date_fin', '« Dernier jour » : il précède le premier '
                                 'jour — choisissez une date plus tardive.')
    limite = datetime.timedelta(days=JOURS_MAX)
    if fin - debut > limite or fin - aujourd_hui_local() > limite:
        raise _refus('date_fin', '« Dernier jour » : une absence se déclare '
                                 'sur un an au plus.')


def personne_geree(demandeur, utilisateur_id, champ='utilisateur'):
    """Le compte actif de la société dont ``demandeur`` gère les dates : lui-même
    ou une personne qu'il encadre (``Demandeur``). Sinon 409, champ nommé —
    même phrase pour un inconnu et pour une personne hors de portée."""
    compte = (get_user_model().objects
              .filter(pk=utilisateur_id, company_id=demandeur.company_id,
                      is_active=True).first())
    if compte is None or not (compte.pk == demandeur.pk
                              or Demandeur(demandeur).encadre(compte.pk)):
        raise _refus(champ, '« Personne absente » : choisissez-vous, ou une '
                            'personne de votre équipe.')
    return compte


def _remplacant(company, remplacant_id, absent):
    if remplacant_id is None:
        return None
    compte = (get_user_model().objects
              .filter(pk=remplacant_id, company=company, is_active=True)
              .first())
    if compte is None or compte.pk == absent.pk:
        raise _refus('remplacant', '« Remplacé par » : choisissez un autre '
                                   'compte actif de la société.')
    return compte


def _plans_touches(demandeur, personne, debut, fin):
    """Les plans ``(première étape touchée, [étapes touchées], raison)`` des
    fiches de ``personne`` que ``demandeur`` peut ouvrir : ``raison`` = pourquoi le plan ne se déplace pas,
    ``''`` sinon. UNE requête."""
    from .portee_selectors import leads_visibles

    company = demandeur.company
    ouvertes = (RelanceEtape.objects
                .filter(company=company, statut=RelanceEtape.Statut.A_FAIRE,
                        lead__owner=personne, lead__is_archived=False,
                        lead_id__in=leads_visibles(
                            demandeur, company).values('pk'),
                        lead__exemple=False)
                .select_related('lead')
                .order_by('lead_id', 'due_date', 'due_at', 'ordre', 'pk'))
    plans = {}
    for etape in ouvertes:
        plans.setdefault((etape.lead_id, etape.cadence), []).append(etape)
    touches = []
    for (_lead, cadence), etapes in plans.items():
        dedans = [e for e in etapes
                  if e.due_date and debut <= e.due_date <= fin]
        if not dedans:
            continue
        raison = ''
        if any(est_un_rappel_promis(e) for e in etapes):
            raison = RAPPEL_PROMIS
        elif cadence == 'visite':
            raison = VISITE
        touches.append((dedans[0], dedans, raison))
    return touches


def _ligne(etape, raison):
    from .serializers import nom_affichable_lead
    return {'etape': etape.pk, 'lead': etape.lead_id,
            'nom': nom_affichable_lead(etape.lead), 'libelle': etape.libelle,
            'canal': etape.canal, 'due_date': etape.due_date.isoformat(),
            'rappel_promis': est_un_rappel_promis(etape), 'raison': raison}


def ce_qui_tombe(demandeur, personne, debut, fin):
    """L5S-082 — l'aperçu (contrat ``absences.json``). Rien n'est écrit."""
    touches = _plans_touches(demandeur, personne, debut, fin)
    etapes = [(e, raison) for _p, dedans, raison in touches for e in dedans]
    return {
        'utilisateur': personne.pk,
        'date_debut': debut.isoformat(), 'date_fin': fin.isoformat(),
        'retour_le': _retour(demandeur.company, fin).isoformat(),
        'rappels_promis': sum(est_un_rappel_promis(e) for e, _r in etapes),
        'autres_etapes': sum(not est_un_rappel_promis(e) for e, _r in etapes),
        'etapes_deplacables': sum(not raison for _e, raison in etapes),
        'a_traiter': [_ligne(e, raison) for e, raison in etapes if raison],
    }


def _retour(company, fin):
    """Le premier jour ouvré après l'absence."""
    return horaires.prochain_jour_ouvre(
        fin + datetime.timedelta(days=1), company)


def servir(periode):
    """Une absence telle que les routes la servent."""
    from .serializers import nom_affichable_responsable
    return {
        'id': periode.pk, 'utilisateur': periode.utilisateur_id,
        'utilisateur_nom': (nom_affichable_responsable(periode.utilisateur)
                            if periode.utilisateur_id else None),
        'date_debut': periode.date_debut.isoformat(),
        'date_fin': periode.date_fin.isoformat(),
        'motif': periode.motif, 'motif_libelle': periode.get_motif_display(),
        'remplacant': periode.remplacant_id,
        'remplacant_nom': (nom_affichable_responsable(periode.remplacant)
                           if periode.remplacant_id else None),
    }


def absences_a_venir(user):
    """Les absences en cours ou à venir que ``user`` peut lire : les siennes,
    celles des personnes qu'il encadre, les fermetures de la société."""
    periodes = (PeriodeAbsence.objects
                .filter(company_id=user.company_id,
                        date_fin__gte=aujourd_hui_local())
                .select_related('utilisateur', 'remplacant')
                .order_by('date_debut', 'pk'))
    demandeur = Demandeur(user)
    return [servir(p) for p in periodes
            if p.utilisateur_id is None or p.utilisateur_id == user.pk
            or demandeur.encadre(p.utilisateur_id)]


def _reporter_au_retour(premiere, user, personne, retour):
    """UN appel par plan, sur sa première étape touchée : la suite et l'ancre
    glissent du même écart (``reporter_prochaine_touche``)."""
    from .activity import journal_systeme

    lead = premiere.lead
    heure = (premiere.due_at.astimezone(horaires.CASABLANCA).time()
             if premiere.due_at else datetime.time(0, 0))
    etape = reporter_prochaine_touche(
        lead, user, datetime.datetime.combine(
            retour, heure, tzinfo=horaires.CASABLANCA),
        etape=premiere, journaliser=False, compter_report=False)
    journal_systeme(
        company=lead.company, lead=lead, kind=LeadActivity.Kind.NOTE,
        body=(f'Étape « {etape.libelle} » et sa suite reportées au '
              f'{etape.due_date:%d/%m/%Y} : absence de '
              f'{personne.first_name or personne.username}.'))


@transaction.atomic
def declarer(user, personne, debut, fin, *, motif, remplacant_id=None,
             reporter_au_retour=False):
    """L5S-083 — enregistre l'absence et, si demandé, reporte au premier jour
    ouvré du retour les plans qui peuvent bouger. Rend ``(absence, nombre
    d'étapes reportées, lignes à traiter à la main)``."""
    company = user.company
    controler_dates(debut, fin)
    remplacant = _remplacant(company, remplacant_id, personne)
    # Verrou sur la personne : un double clic ne déclare qu'une absence.
    get_user_model().objects.select_for_update().get(pk=personne.pk)
    if PeriodeAbsence.objects.filter(
            company=company, utilisateur=personne,
            date_debut__lte=fin, date_fin__gte=debut).exists():
        raise _refus('date_debut', '« Premier jour » : une absence est déjà '
                                   'déclarée sur ces dates — annulez-la '
                                   'd’abord.')
    periode = PeriodeAbsence.objects.create(
        company=company, utilisateur=personne, date_debut=debut, date_fin=fin,
        motif=motif, remplacant=remplacant)
    if reporter_au_retour:
        for lead in {p.lead_id: p.lead for p, _d, _r in _plans_touches(
                user, personne, debut, fin)}.values():
            _verrouiller_lead(lead)
    # Relus APRÈS les verrous : une étape faite entre-temps ne bouge pas.
    touches = _plans_touches(user, personne, debut, fin)
    a_traiter = [_ligne(e, raison) for _p, dedans, raison in touches if raison
                 for e in dedans]
    reportees = 0
    if reporter_au_retour:
        retour = _retour(company, fin)
        for premiere, dedans, raison in touches:
            if not raison:
                _reporter_au_retour(premiere, user, personne, retour)
                reportees += len(dedans)
    return periode, reportees, a_traiter


def retirer(user, absence_id):
    """Retire une absence en cours ou à venir. Les étapes déjà reportées au
    retour restent où elles sont. Une absence finie ne se retire plus : elle
    excuse des retards déjà mesurés."""
    periode = (PeriodeAbsence.objects
               .filter(pk=absence_id, company_id=user.company_id,
                       utilisateur__isnull=False).first())
    if periode is None or not (
            periode.utilisateur_id == user.pk
            or Demandeur(user).encadre(periode.utilisateur_id)):
        return None
    if periode.date_fin < aujourd_hui_local():
        raise _refus('date_fin', 'Cette absence est terminée : elle ne se '
                                 'retire plus.')
    periode.delete()
    return periode
