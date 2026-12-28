"""SE12 — les groupes de la file du jour (« qui j'appelle d'abord »).

Cinq groupes, dans cet ordre. ``groupe_de`` est pure ; les faits qu'elle lit
sont chargés EN LOT, une fois pour toute la file (``annoter_reponses`` puis
``lire_faits``). Aucune comparaison d'échéance ici : ``controle_suivi``.
"""
from __future__ import annotations

import contextlib
import datetime
from dataclasses import dataclass

from django.db.models import (
    DateTimeField, Exists, ExpressionWrapper, F, OuterRef, Q, Subquery, Value,
)
from django.utils import timezone

from core.dates import aujourd_hui_local

from . import cadence_absence, horaires, stages
from .cadence_plan import ISSUES_CLIENT_JOINT
from .controle_suivi import (
    anciennete, etape_echue, etapes_en_retard, heure_passee,
)
from .models import LeadActivity, RelanceEtape
from .suite_touche import est_tache

CLIENT_ATTEND = 'client_attend'
ARRIVEES = 'arrivees_week_end'
EN_RETARD = 'en_retard'
AUJOURDHUI = 'aujourd_hui'
DES_MAINTENANT = 'des_maintenant'

#: Les groupes, dans l'ordre de la file, avec leur titre servi.
TITRES = {
    CLIENT_ATTEND: 'Le client nous attend',
    ARRIVEES: 'Arrivées depuis vendredi soir',
    EN_RETARD: 'En retard',
    AUJOURDHUI: "Aujourd'hui",
    DES_MAINTENANT: 'Dès maintenant',
}

#: Un traitement posé dans cette marge AVANT la réponse est le même geste.
_MEME_GESTE = datetime.timedelta(minutes=1)


#: Le groupe, dit dans la phrase de l'ordre.
_DANS_LA_PHRASE = {
    CLIENT_ATTEND: 'le client qui nous attend',
    ARRIVEES: 'les demandes du week-end',
    EN_RETARD: 'les retards',
    AUJOURDHUI: "les étapes d'aujourd'hui",
    DES_MAINTENANT: 'ce qui peut se faire dès maintenant',
}

#: Les comptes par nature de geste ; une visite se compte avec les tâches.
CANAUX = ('appel', 'message', 'tache', 'email')

JOURS_OUVRES_SERVIS = 10
#: Fenêtre de calendrier lue d'un coup : assez pour dix jours ouvrés.
_HORIZON = datetime.timedelta(days=60)


@dataclass(frozen=True)
class Faits:
    """Ce que ``groupe_de`` lit en plus de l'étape : des identifiants d'étape."""
    aujourd_hui: datetime.date
    reponses: frozenset = frozenset()
    devis_rouverts: frozenset = frozenset()
    arrivees: frozenset = frozenset()
    en_retard: frozenset = frozenset()


def est_un_rappel_promis(etape):
    """Vrai ssi un rappel a été CONVENU avec le client pour le jour où l'étape
    est datée (``rappel_convenu_le``, posé par un report humain)."""
    return bool(
        etape.rappel_convenu_le and etape.due_at
        and etape.due_at.astimezone(horaires.CASABLANCA).date()
        == etape.rappel_convenu_le)


def _peut_attendre(lead):
    """Une fiche signée, perdue ou opposée ne « nous attend » jamais."""
    return not (lead.stage == stages.SIGNED or lead.perdu
                or lead.ne_plus_contacter)


def _client_attend(etape, faits, maintenant):
    if not _peut_attendre(etape.lead):
        return False
    if est_un_rappel_promis(etape) and heure_passee(etape, maintenant):
        return True
    return etape.pk in faits.reponses or etape.pk in faits.devis_rouverts


def groupe_de(etape, faits, maintenant):
    """La clé du groupe de ``etape`` — pure, aucune requête."""
    if _client_attend(etape, faits, maintenant):
        return CLIENT_ATTEND
    if etape.pk in faits.arrivees:
        return ARRIVEES
    if etape.pk in faits.en_retard:
        return EN_RETARD
    if etape_echue(etape, faits.aujourd_hui):
        return AUJOURDHUI
    return DES_MAINTENANT


def annoter_reponses(qs):
    """La file ``qs`` avec, sur chaque étape, « une réponse du client est notée
    et rien n'a suivi » — lu dans LA requête de la liste, aucune de plus.

    La réponse : une ligne du journal saisie par une personne, issue
    « joint » / « intéressé » / « visite acceptée », écrite APRÈS la naissance
    de l'étape. La suite : une autre étape de la fiche née ou traitée depuis."""
    reponse = LeadActivity.objects.filter(
        company_id=OuterRef('company_id'), lead_id=OuterRef('lead_id'),
        user__isnull=False, outcome__in=ISSUES_CLIENT_JOINT,
        created_at__gt=OuterRef('created_at'),
    ).order_by('-created_at').values('created_at')[:1]
    suite = RelanceEtape.objects.filter(
        company_id=OuterRef('company_id'), lead_id=OuterRef('lead_id'),
    ).alias(
        traite_marge=ExpressionWrapper(
            F('traite_le') + Value(_MEME_GESTE),
            output_field=DateTimeField()),
    ).filter(
        Q(created_at__gte=OuterRef('reponse_le'))
        | Q(traite_marge__gte=OuterRef('reponse_le')))
    return qs.annotate(reponse_le=Subquery(reponse)).annotate(
        reponse_suivie=Exists(suite))


def _devis_rouverts(etapes):
    """Les étapes dont le devis a été RELU depuis leur naissance (au moins
    deux lectures) — une requête, et aucune sans devis dans la file."""
    from apps.ventes.selectors import share_link_lecture_map

    lectures = share_link_lecture_map(
        {e.devis_id for e in etapes if e.devis_id})
    rouverts = set()
    for etape in etapes:
        lu = lectures.get(etape.devis_id) or {}
        derniere = lu.get('derniere_consultation')
        if (derniere and lu.get('nombre_vues', 0) >= 2
                and datetime.datetime.fromisoformat(derniere)
                > etape.created_at):
            rouverts.add(etape.pk)
    return frozenset(rouverts)


def lire_faits(etapes, company, maintenant, *, en_retard=None):
    """Les faits de ``etapes`` (lues par ``annoter_reponses``), en lot.
    ``en_retard`` : les identifiants déjà jugés par l'appelant."""
    jour = aujourd_hui_local(maintenant)
    if en_retard is None:
        en_retard = [e.pk for e in etapes_en_retard(etapes, company, jour)]
    return Faits(
        aujourd_hui=jour,
        reponses=frozenset(
            e.pk for e in etapes if e.reponse_le and not e.reponse_suivie),
        devis_rouverts=_devis_rouverts(etapes),
        en_retard=frozenset(en_retard))


#: Les groupes triés « le plus ancien d'abord ».
_PAR_ANCIENNETE = frozenset({CLIENT_ATTEND, EN_RETARD})


def ranger(etapes, faits, maintenant):
    """``(groupe, étape)`` dans l'ordre de la file : les groupes, puis le plus
    ancien d'abord (identifiant à égalité). ``etapes`` arrive triée par
    ``trier_file_du_jour`` : « Aujourd'hui » et « Dès maintenant » gardent cet
    ordre-là (le tri est stable)."""
    rang = {cle: i for i, cle in enumerate(TITRES)}
    groupees = [(groupe_de(e, faits, maintenant), e) for e in etapes]

    def cle(paire):
        groupe, etape = paire
        if groupe in _PAR_ANCIENNETE:
            return (rang[groupe], anciennete(etape), etape.pk)
        return (rang[groupe],)

    return sorted(groupees, key=cle)


def _canal(etape):
    if est_tache(etape) or etape.canal == RelanceEtape.Canal.VISITE:
        return 'tache'
    return {RelanceEtape.Canal.WHATSAPP: 'message',
            RelanceEtape.Canal.EMAIL: 'email'}.get(etape.canal, 'appel')


def _ordre_phrase(presents):
    dits = [texte for cle, texte in _DANS_LA_PHRASE.items()
            if cle != ARRIVEES or cle in presents]
    return f"D'abord {', puis '.join(dits)}."


@contextlib.contextmanager
def _calendrier(company, debut, fin):
    """Les jours ouvrés de ``[debut, fin]`` lus EN UNE FOIS et posés dans le
    cache de ``horaires`` : ``fenetre_du_jour`` ne relit plus chaque jour."""
    from apps.notifications.calendar_utils import jours_ouvres_entre

    ouvres = jours_ouvres_entre(company, debut, fin)
    with horaires.cache_local():
        cache = horaires._CACHE.get()
        for rang in range((fin - debut).days + 1):
            jour = debut + datetime.timedelta(days=rang)
            cache[('ouvre', company.pk, jour)] = jour in ouvres
        yield


def _heure(valeur):
    return f'{valeur:%H:%M}'


def _fenetre(jour, company, canal):
    debut, fin, pause = horaires.fenetre_du_jour(jour, company, canal=canal)
    return {'debut': _heure(debut), 'fin': _heure(fin),
            'pause': ({'debut': _heure(pause[0]), 'fin': _heure(pause[1])}
                      if pause else None)}


def jours_ouvres(company, maintenant):
    """Les dix prochains jours ouvrés (aujourd'hui compris) et leurs fenêtres
    d'appel et de message ; ni férié ni fermeture de la société."""
    jour = aujourd_hui_local(maintenant)
    fin = jour + _HORIZON
    fermetures = cadence_absence.couverture(company, jour, fin,
                                            utilisateurs=())
    servis = []
    with _calendrier(company, jour, fin):
        while jour <= fin and len(servis) < JOURS_OUVRES_SERVIS:
            if (not fermetures.couvre(None, jour)
                    and horaires.fenetre_du_jour(jour, company)):
                servis.append({
                    'date': jour.isoformat(),
                    'appel': _fenetre(jour, company, 'appel'),
                    'message': _fenetre(jour, company, 'whatsapp')})
            jour += datetime.timedelta(days=1)
    return servis


def bloc_des_groupes(rangees, company, maintenant):
    """Ce que le bloc ``file`` ajoute pour les ``rangees`` de la file."""
    comptes = dict.fromkeys(TITRES, 0)
    canaux = dict.fromkeys(CANAUX, 0)
    for groupe, etape in rangees:
        comptes[groupe] += 1
        canaux[_canal(etape)] += 1
    presents = [cle for cle, compte in comptes.items() if compte]
    return {
        'groupes': [{'cle': cle, 'titre': TITRES[cle], 'compte': comptes[cle]}
                    for cle in presents],
        'canaux': canaux,
        'ordre_phrase': _ordre_phrase(presents),
        'jours_ouvres': jours_ouvres(company, maintenant),
    }


def ranger_la_file_entiere(qs, company, maintenant):
    """``[(groupe, étape)]`` de la file ``qs`` quand ses lignes ne sont pas
    servies (la frise d'une fiche porte quand même le bloc ``file``)."""
    etapes = list(annoter_reponses(qs))
    return ranger(
        etapes, lire_faits(etapes, company, maintenant), maintenant)


def completer(file, rangees, request, owner):
    """Ajoute au bloc ``file`` les groupes de la file de l'appelant ;
    ``rangees`` à ``None`` : la liste servie n'était pas la file."""
    from .cadence_selectors import relance_etapes_dues

    company, maintenant = request.user.company, timezone.now()
    if rangees is None:
        rangees = ranger_la_file_entiere(relance_etapes_dues(
            company, request.user, scope='all', owner=owner),
            company, maintenant)
    file.update(bloc_des_groupes(rangees, company, maintenant))


def lire_la_file(qs, serialiser, company, maintenant):
    """``(lignes servies, [(groupe, étape)])`` de la file ``qs``, rangées. Le
    retard est celui déjà jugé par le sérialiseur (``overdue``)."""
    etapes = list(annoter_reponses(qs))
    lignes = {ligne['id']: ligne
              for ligne in serialiser(etapes, many=True).data}
    faits = lire_faits(
        etapes, company, maintenant,
        en_retard=[pk for pk, ligne in lignes.items() if ligne['overdue']])
    rangees = ranger(etapes, faits, maintenant)
    return [{**lignes[e.pk], 'groupe': g} for g, e in rangees], rangees
