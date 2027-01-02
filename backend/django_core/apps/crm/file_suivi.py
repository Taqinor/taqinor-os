"""SE12 — les groupes de la file du jour (« qui j'appelle d'abord »).

Cinq groupes, dans cet ordre. ``groupe_de`` est pure ; les faits qu'elle lit
sont chargés EN LOT, une fois pour toute la file (``annoter_reponses`` puis
``lire_faits``). Aucune comparaison d'échéance ici : ``controle_suivi``.
"""
from __future__ import annotations

import base64
import contextlib
import datetime
import functools
import json
import re
from dataclasses import dataclass

from django.db.models import (
    DateTimeField, Exists, ExpressionWrapper, F, OuterRef, Q, Subquery, Value,
)
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers
from rest_framework.response import Response

from core.dates import aujourd_hui_local

from . import cadence_absence, horaires, schema_docs as sd, stages
from .cadence_filet import (
    DEBUT_NOTE_INFOS, MOTIF_SUIVI_EN_PAUSE, NOTE_FIN_DES_REVEILS,
    NOTE_RELEVE_POINT_EAU,
)
from .cadence_plan import ISSUES_CLIENT_JOINT
from .controle_suivi import (
    LIBELLE_RAPPEL_MANUEL, annoter_echeance_echue, anciennete, etape_echue,
    etapes_en_retard,
    heure_passee, jours_de_retard_par_etape, rappels_manuels_en_retard,
)
from .models import LeadActivity, RelanceEtape
from .params_requete import entier_param
from .suite_touche import est_tache, type_etape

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
#: Calendrier lu d'un coup : le week-end écoulé, et dix jours ouvrés devant.
_AVANT = datetime.timedelta(days=14)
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


def _promis_le(etape):
    """L'heure du rappel promis, au format de ``due_at`` ; sinon ``None``."""
    if not est_un_rappel_promis(etape):
        return None
    return serializers.DateTimeField().to_representation(etape.due_at)


def _prochain_rappel_promis(rangees, maintenant):
    """L'heure du premier rappel promis PAS ENCORE dû (``None`` s'il n'y en a
    pas) : à cette heure-là, l'écran sait qu'un rappel promis est dû."""
    a_venir = [
        e.due_at for _g, e in rangees
        if est_un_rappel_promis(e) and not heure_passee(e, maintenant)
        and _peut_attendre(e.lead)]
    if not a_venir:
        return None
    return serializers.DateTimeField().to_representation(min(a_venir))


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


def _closes(company_id, lead_id):
    """Les étapes de la fiche, avec la fenêtre « même geste » de leur
    clôture."""
    def borne(valeur):
        return ExpressionWrapper(valeur, output_field=DateTimeField())

    return RelanceEtape.objects.filter(
        company_id=company_id, lead_id=lead_id,
    ).alias(
        traite_tot=borne(F('traite_le') - Value(_MEME_GESTE)),
        traite_tard=borne(F('traite_le') + Value(_MEME_GESTE)))


def annoter_reponses(qs):
    """La file ``qs`` avec, sur chaque étape, « une réponse du client est notée
    et rien ne l'a traitée pour elle » — lu dans LA requête de la liste, aucune
    de plus.

    La réponse : une ligne du journal saisie par une personne, issue
    « joint » / « intéressé » / « visite acceptée », écrite APRÈS la naissance
    de l'étape. La suite : une autre étape de la fiche close par le geste même
    qui a noté la réponse, ou née depuis — sauf née d'une clôture postérieure,
    qui traite sa propre étape et pas la réponse (L5S-274)."""
    reponse = LeadActivity.objects.filter(
        company_id=OuterRef('company_id'), lead_id=OuterRef('lead_id'),
        user__isnull=False, outcome__in=ISSUES_CLIENT_JOINT,
        created_at__gt=OuterRef('created_at'),
    ).order_by('-created_at')
    cloture_posterieure = _closes(
        OuterRef('company_id'), OuterRef('lead_id'),
    ).filter(
        traite_tot__gt=OuterRef(OuterRef('reponse_le')),
        traite_tot__lte=OuterRef('created_at'),
        traite_tard__gte=OuterRef('created_at'))
    suite = _closes(OuterRef('company_id'), OuterRef('lead_id')).filter(
        Q(created_at__gte=OuterRef('reponse_le'))
        & ~Exists(cloture_posterieure)
        | Q(traite_tot__lte=OuterRef('reponse_le'),
            traite_tard__gte=OuterRef('reponse_le')))
    return qs.annotate(
        reponse_le=Subquery(reponse.values('created_at')[:1]),
        reponse_texte=Subquery(reponse.values('body')[:1]),
    ).annotate(reponse_suivie=Exists(suite))


def annoter_lignes(qs):
    """La liste ``qs`` avec ce que ses lignes servent et que SA requête peut
    lire : la réponse restée sans suite (phrase) et l'échéance dépassée de la
    fiche (retard en jours ouvrés)."""
    return annoter_echeance_echue(annoter_reponses(qs), aujourd_hui_local())


def _lectures_des_devis(etapes):
    """Les lectures client des devis de ``etapes`` — une requête, et aucune
    sans devis."""
    from apps.ventes.selectors import share_link_lecture_map

    return share_link_lecture_map(
        {e.devis_id for e in etapes if e.devis_id})


def _devis_rouverts(etapes, lectures=None):
    """Les étapes dont le devis a été RELU depuis leur naissance (au moins
    deux lectures) ; ``lectures`` : celles déjà lues par l'appelant."""
    if lectures is None:
        lectures = _lectures_des_devis(etapes)
    rouverts = set()
    for etape in etapes:
        lu = lectures.get(etape.devis_id) or {}
        derniere = lu.get('derniere_consultation')
        if (derniere and lu.get('nombre_vues', 0) >= 2
                and datetime.datetime.fromisoformat(derniere)
                > etape.created_at):
            rouverts.add(etape.pk)
    return frozenset(rouverts)


def lire_faits(etapes, company, maintenant, *, en_retard=None,
               calendrier=None, lectures=None):
    """Les faits de ``etapes`` (lues par ``annoter_reponses``), en lot.
    ``en_retard`` : les identifiants déjà jugés par l'appelant."""
    jour = aujourd_hui_local(maintenant)
    if en_retard is None:
        en_retard = [e.pk for e in etapes_en_retard(etapes, company, jour)]
    calendrier = calendrier or _Calendrier(company, maintenant)
    calendrier.en_retard = frozenset(en_retard)
    return Faits(
        aujourd_hui=jour,
        reponses=frozenset(
            e.pk for e in etapes if e.reponse_le and not e.reponse_suivie),
        devis_rouverts=_devis_rouverts(etapes, lectures),
        arrivees=_arrivees(etapes, calendrier),
        en_retard=calendrier.en_retard)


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
        if groupe == ARRIVEES:
            return (rang[groupe], etape.lead.date_origine, etape.pk)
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


class _Calendrier:
    """Les jours ouvrés et les fermetures autour d'aujourd'hui, lus UNE FOIS
    par requête et posés dans le cache de ``horaires``."""

    def __init__(self, company, maintenant):
        from apps.notifications.calendar_utils import jours_ouvres_entre

        self.company = company
        self.maintenant = maintenant
        self.jour = aujourd_hui_local(maintenant)
        self.debut = self.jour - _AVANT
        self.fin = self.jour + _HORIZON
        ouvres = jours_ouvres_entre(company, self.debut, self.fin)
        self._fermetures = cadence_absence.couverture(
            company, self.debut, self.fin, utilisateurs=())
        #: Les étapes jugées en retard, posées par ``lire_faits``.
        self.en_retard = frozenset()
        self._cache = {
            ('ouvre', company.pk, self.debut + datetime.timedelta(days=rang)):
            self.debut + datetime.timedelta(days=rang) in ouvres
            for rang in range((self.fin - self.debut).days + 1)}

    @contextlib.contextmanager
    def _horaires(self):
        jeton = horaires._CACHE.set(self._cache)
        try:
            yield
        finally:
            horaires._CACHE.reset(jeton)

    def fenetre(self, jour, canal='appel'):
        """``fenetre_du_jour``, ``None`` aussi un jour de fermeture."""
        if self._fermetures.couvre(None, jour):
            return None
        with self._horaires():
            return horaires.fenetre_du_jour(jour, self.company, canal=canal)

    def instant(self, jour, heure):
        with self._horaires():
            fuseau = horaires.fuseau(self.company)
        return datetime.datetime.combine(jour, heure, tzinfo=fuseau)


def fenetre_des_arrivees(calendrier):
    """``(fermeture du vendredi, ouverture du jour)`` quand aujourd'hui est le
    PREMIER jour ouvré de la semaine (le lundi, ou le suivant si le lundi est
    fermé) ; sinon ``None``."""
    jour = calendrier.jour
    lundi = jour - datetime.timedelta(days=jour.weekday())
    avant = [lundi + datetime.timedelta(days=i) for i in range(jour.weekday())]
    ouverture = calendrier.fenetre(jour)
    if ouverture is None or any(calendrier.fenetre(d) for d in avant):
        return None
    veille = lundi - datetime.timedelta(days=3)
    while veille > calendrier.debut and calendrier.fenetre(veille) is None:
        veille -= datetime.timedelta(days=1)
    fermeture = calendrier.fenetre(veille)
    if fermeture is None:
        return None
    return (calendrier.instant(veille, fermeture[1]),
            calendrier.instant(jour, ouverture[0]))


def _arrivees(etapes, calendrier):
    """Les étapes des fiches créées pendant que la société était fermée."""
    fenetre = fenetre_des_arrivees(calendrier) if etapes else None
    if fenetre is None:
        return frozenset()
    debut, fin = fenetre
    return frozenset(
        e.pk for e in etapes if debut <= e.lead.date_origine < fin)


def _heure(valeur):
    return f'{valeur:%H:%M}'


def _fenetre_servie(fenetre):
    debut, fin, pause = fenetre
    return {'debut': _heure(debut), 'fin': _heure(fin),
            'pause': ({'debut': _heure(pause[0]), 'fin': _heure(pause[1])}
                      if pause else None)}


def jours_ouvres(calendrier):
    """Les dix prochains jours ouvrés (aujourd'hui compris) et leurs fenêtres
    d'appel et de message ; ni férié ni fermeture de la société."""
    jour, servis = calendrier.jour, []
    while jour <= calendrier.fin and len(servis) < JOURS_OUVRES_SERVIS:
        appel = calendrier.fenetre(jour)
        if appel:
            servis.append({
                'date': jour.isoformat(),
                'appel': _fenetre_servie(appel),
                'message': _fenetre_servie(
                    calendrier.fenetre(jour, 'whatsapp'))})
        jour += datetime.timedelta(days=1)
    return servis


def jours_ouvres_de(company):
    """``jours_ouvres`` pour une route qui ne range pas la file (``suivi/``)."""
    return jours_ouvres(_Calendrier(company, timezone.now()))


def bloc_des_groupes(rangees, calendrier):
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
        'jours_ouvres': jours_ouvres(calendrier),
        'prochain_rappel_promis_a': _prochain_rappel_promis(
            rangees, calendrier.maintenant),
    }


def ranger_la_file_entiere(qs, company, maintenant):
    """``([(groupe, étape)], calendrier)`` de la file ``qs`` quand ses lignes
    ne sont pas servies (la frise d'une fiche porte quand même le bloc)."""
    etapes = list(annoter_reponses(qs))
    calendrier = _Calendrier(company, maintenant)
    faits = lire_faits(etapes, company, maintenant, calendrier=calendrier)
    return ranger(etapes, faits, maintenant), calendrier


def completer(file, rangee, request, owner):
    """Ajoute au bloc ``file`` les groupes de la file de l'appelant ;
    ``rangee`` à ``None`` : la liste servie n'était pas la file."""
    from .cadence_selectors import relance_etapes_dues

    company = request.user.company
    if rangee is None:
        rangee = ranger_la_file_entiere(relance_etapes_dues(
            company, request.user, scope='all', owner=owner),
            company, timezone.now())
    file.update(bloc_des_groupes(*rangee))
    file.update(bloc_des_retards(company, request.user, owner, *rangee))


def bloc_des_retards(company, user, owner, rangees, calendrier):
    """``rappels_manuels`` (D-SUIVI-24) — les fiches à rappeler « maintenant »
    dont le seul retard est un rappel posé à la main : sans étape, donc hors
    des lignes et de ``count`` ; une fiche qui a déjà une ligne dans la file
    n'y revient pas. ``en_retard`` — LE nombre du contrôle du suivi, et ce qui
    le compose : les étapes, quel que soit leur groupe, et les rappels."""
    from .portee_selectors import leads_visibles
    from .serializers import nom_affichable_lead, nom_affichable_responsable

    leads = leads_visibles(user, company)
    if owner:
        leads = leads.filter(owner_id=owner)
    deja = {etape.lead_id for _groupe, etape in rangees}
    rappels = rappels_manuels_en_retard(leads, company, aujourd_hui_local())
    etapes = len(calendrier.en_retard)
    return {'en_retard': {
        'total': etapes + len(rappels), 'etapes': etapes,
        'rappels_manuels': len(rappels),
    }, 'rappels_manuels': [{
        'lead': lead.pk, 'lead_nom': nom_affichable_lead(lead),
        'lead_stage': lead.stage,
        'owner_nom': nom_affichable_responsable(lead.owner),
        'libelle': LIBELLE_RAPPEL_MANUEL,
        'relance_date': lead.relance_date.isoformat(),
        'jours_ouvres_retard': retard,
    } for lead, retard in rappels if lead.pk not in deja]}


# ── L5S-070 — la phrase de la ligne ─────────────────────────────────────────

#: Longueur maximale d'une phrase servie.
PHRASE_MAX = 90
#: Les lectures de devis déjà faites pour la réponse, dans le contexte.
_LECTURES = '_l5s070_lectures'
#: Les notes que le MOTEUR écrit d'UN bloc sur une étape. Aucune colonne ne
#: dit qui a écrit ``RelanceEtape.note`` : la reconnaissance se fait ICI et
#: nulle part ailleurs (``_note_de_la_personne``), sur la FORME COMPLÈTE de
#: la phrase écrite — ``_marques_du_moteur`` ajoute celles des modules chargés
#: plus tard et les phrases à variables.
_NOTES_MOTEUR_ENTIERES = (
    NOTE_RELEVE_POINT_EAU, NOTE_FIN_DES_REVEILS, MOTIF_SUIVI_EN_PAUSE,
    "Annulée : le dossier de subvention n'est plus « accordé ».",
    'Prise dans la liste froide.', 'visite planifiée', 'visite retirée',
    'devis envoyé', 'reprise : déjà passée')
#: La partie VARIABLE d'une phrase du moteur : jamais de point, la phrase
#: finit au sien — « … . Il préfère samedi » n'est donc plus cette phrase.
_VARIABLE = '[^.]*'
#: Mots de métier interne qu'aucune phrase servie ne reprend.
_MOTS_INTERNES = re.compile(r'\b(touches?|cadences?)\b', re.IGNORECASE)
#: La fin de validité d'un devis se dit à partir de ces jours avant (EX-15).
_PREAVIS_VALIDITE = 3
#: Les devis partis chez le client, seuls à avoir une validité à dire.
_DEVIS_PARTIS = ('envoye', 'expire')
_JAMAIS_OUVERT = 'Devis envoyé, jamais ouvert : renvoyez-lui le lien.'
_JOURS = ('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi',
          'dimanche')

#: La raison ordinaire, par type d'étape (``suite_touche.type_etape``).
_RAISONS = {
    'contact_appel': 'Premier contact à établir : appelez le client.',
    'contact_message': 'Premier contact à établir : envoyez le message.',
    'devis': 'Devis à préparer pour ce client.',
    'appel_apres_reponse': 'Appel à passer après la réponse du client.',
    'message_creneau': "Message à envoyer pour convenir d'un créneau d'appel.",
    'dernier_appel': 'Dernier appel prévu.',
    'rappel_convenu': 'Rappel convenu à passer.',
    'pieces_recues': 'Pièce reçue du client : à traiter.',
    'infos_devis': 'Informations à demander au client avant de chiffrer.',
    'decider_suite': 'Suite de la fiche à décider.',
    'suivi_appel': 'Appel de suivi du devis.',
    'suivi_message': 'Message de suivi du devis.',
    'question_prix': 'Question de prix à traiter.',
    'planifier': 'Visite technique à planifier.',
    'confirmation': 'Visite à confirmer avec le client.',
    'debrief': 'Visite faite : recueillez le retour du client.',
    'devis_modifie': 'Devis à modifier.',
    'reveil_appel': 'Dossier à reprendre : appelez le client.',
    'reveil_message': 'Dossier à reprendre : envoyez un message au client.',
}
_RAISONS_PAR_CANAL = {
    'appel': 'Appel prévu.', 'message': 'Message à envoyer.',
    'email': 'E-mail à envoyer.', 'tache': 'Tâche à faire.',
}


def _jour_dit(jour, aujourd_hui):
    ecart = (jour - aujourd_hui).days
    if ecart in (-1, 0, 1):
        return {-1: 'hier', 0: "aujourd'hui", 1: 'demain'}[ecart]
    if 1 < abs(ecart) < 7:
        return _JOURS[jour.weekday()]
    return f'le {jour:%d/%m}'


def _heure_dite(instant):
    minutes = f' {instant.minute:02d}' if instant.minute else ''
    return f'{instant.hour} h{minutes}'


def _citer(debut, texte):
    """``debut : « texte »`` en ``PHRASE_MAX`` signes au plus ; ``debut.``
    sans texte, ou si le texte parle le métier interne."""
    propre = ' '.join((texte or '').split())
    if not propre or _MOTS_INTERNES.search(propre):
        return f'{debut}.'
    place = PHRASE_MAX - len(debut) - len(' : «  »')
    if len(propre) > place:
        propre = propre[:place - 1].rstrip() + '…'
    return f'{debut} : « {propre} »'


@functools.cache
def _marques_du_moteur():
    """``(notes entières, formes à variables, libellés de réponse)`` — toutes
    les notes que le code écrit lui-même sur une étape, chacune dans sa forme
    COMPLÈTE. Import tardif : ces modules chargent le moteur entier."""
    from .cadence_filet import DEBUT_NOTE_INFOS_MANQUANTES
    from .cadence_messages import RAISONS_ATTENTE
    from .cadence_placement import PLACEMENT_NOTE_PASSEE
    from .cadence_reponses import (
        NOTE_VISITE_ABANDONNEE, NOTES_DECISION_B2B, REPONSES_TOUCHE,
        TYPES_PIECE_RECUE, _texte_validite_a_renouveler,
    )
    from .cadence_signaux import LIBELLE_DEMANDE_VISITE_CLIENT
    from .cadence_visite import (
        NOTE_CONFIRMATION_VISITE_FAITE, NOTE_DEVIS_APRES_VISITE,
        NOTE_RETOUR_SANS_DEVIS,
    )
    from .leads_fusion import FUSION_TOUCHE_NOTE

    entieres = frozenset(_NOTES_MOTEUR_ENTIERES + (
        PLACEMENT_NOTE_PASSEE, NOTE_VISITE_ABANDONNEE, FUSION_TOUCHE_NOTE,
        NOTE_CONFIRMATION_VISITE_FAITE, NOTE_DEVIS_APRES_VISITE,
        NOTE_RETOUR_SANS_DEVIS,
    ) + tuple(f'Rappel convenu — {raison[1]}' for raison in RAISONS_ATTENTE))
    # La validité à renouveler : la phrase même du moteur, ses trois
    # variables (référence, deux dates) remplacées par leur motif.
    validite = re.escape(_texte_validite_a_renouveler(
        'REFERENCE', datetime.date(2000, 2, 1), datetime.date(2000, 4, 3)))
    for variable, motif in (('REFERENCE', r'\S+'), ('01/02', r'\d\d/\d\d'),
                            ('03/04', r'\d\d/\d\d')):
        validite = validite.replace(re.escape(variable), motif)
    e = re.escape
    formes = re.compile('|'.join(f'(?:{forme})' for forme in (
        rf'Posée automatiquement : {_VARIABLE}\.'
        rf'(?: {e(DEBUT_NOTE_INFOS_MANQUANTES)}{_VARIABLE}\.)?',
        rf'Posée : {_VARIABLE}\.',
        rf'{e(DEBUT_NOTE_INFOS)}{_VARIABLE}\.',
        rf'{e(LIBELLE_DEMANDE_VISITE_CLIENT)}(?: : {_VARIABLE})?\.',
        rf'Suite posée par {_VARIABLE}\.',
        validite,
    )), re.DOTALL)
    reponses = sorted(
        {spec['note'] for spec in REPONSES_TOUCHE.values()}
        | set(NOTES_DECISION_B2B.values())
        | {f'Pièce reçue — {piece.lower()}'
           for piece in TYPES_PIECE_RECUE.values()},
        key=len, reverse=True)
    return entieres, formes, tuple(reponses)


def _annulee_par_le_moteur(etape):
    """La marque sûre : une étape ANNULÉE sans auteur porte le MOTIF de son
    annulation (``arreter_cadence``, filets, fusion), jamais une note."""
    return (etape.statut == RelanceEtape.Statut.ANNULEE
            and etape.traite_par_id is None)


def _note_de_la_personne(etape):
    """Ce qu'une PERSONNE a écrit dans la note de l'étape, entier ; ``''``
    pour une note du moteur.

    RÈGLE DE FOND — dans le doute, la note est HUMAINE et elle est servie :
    une note du moteur affichée par erreur est un défaut mineur, une note de
    personne cachée est un bloquant. Une note n'est donc « du moteur » que si
    elle correspond à la FORME COMPLÈTE de la phrase que le code écrit —
    égalité stricte, ou expression ancrée au début ET à la fin, construite à
    partir de la constante et de ses variables — JAMAIS à son début.

    Une réponse typée (« Client joint au téléphone — il rappelle jeudi »,
    « Pièce reçue — facture — il envoie le verso jeudi ») ne garde que sa
    note libre. Le sens des mots n'y change rien : « Il touche son salaire
    le 5 » est une note humaine."""
    note = (etape.note or '').strip()
    if not note or _annulee_par_le_moteur(etape):
        return ''
    entieres, formes, reponses = _marques_du_moteur()
    if note in entieres or formes.fullmatch(note):
        return ''
    for libelle in reponses:
        if note == libelle:
            return ''
        if note.startswith(f'{libelle} — '):
            return note[len(libelle) + 3:].strip()
    return note


def note_personne(etape):
    """La clé ``note_personne`` d'une ligne : ``None`` sans note humaine,
    sinon ``{texte, report}`` — la note ENTIÈRE, jamais tronquée ;
    ``report`` : l'étape a été reportée au moins une fois. Pure, sans
    requête."""
    texte = _note_de_la_personne(etape)
    if not texte:
        return None
    return {'texte': texte, 'report': etape.nb_reports > 0}


def _texte_de_la_reponse(corps):
    """Ce que la personne a écrit dans la ligne du journal ; ``''`` quand la
    ligne n'est que la trace du moteur."""
    corps = (corps or '').strip()
    if ' Note : ' in corps:
        return corps.rsplit(' Note : ', 1)[1]
    return '' if ' marquée ' in corps else corps


def _raison_ordinaire(etape):
    return _RAISONS.get(type_etape(etape)) or _RAISONS_PAR_CANAL[_canal(etape)]


def _validites(etapes):
    """``{devis_id: date de fin de validité}`` des devis partis chez le client.
    Sans date posée, le délai de la société se lit UNE fois."""
    from apps.ventes.selectors import date_validite_effective

    delais, validites = {}, {}
    for etape in etapes:
        devis = etape.devis if etape.devis_id else None
        if devis is None or devis.statut not in _DEVIS_PARTIS:
            continue
        if devis.date_validite or not devis.date_creation:
            validites[devis.pk] = devis.date_validite
            continue
        creation = devis.date_creation.date()
        if devis.company_id not in delais:
            fin = date_validite_effective(devis)
            delais[devis.company_id] = fin and fin - creation
        if delais[devis.company_id] is not None:
            validites[devis.pk] = creation + delais[devis.company_id]
    return validites


def _dans(jours):
    if jours < 2:
        return "aujourd'hui" if jours == 0 else 'demain'
    return f'dans {jours} jours'


def _phrase_du_devis(lu, fin, rouvert, jour):
    """Ce que le devis a de pressant : relu par le client, ou près de sa fin de
    validité (``fin``) ; ``''`` sinon. ``lu`` : ses lectures. Pure."""
    reste = (fin - jour).days if fin else None
    bientot = reste is not None and 0 <= reste <= _PREAVIS_VALIDITE
    if rouvert:
        vues = f"{lu['nombre_vues']} ouvertures"
        if bientot:
            return (f'A rouvert son devis ({vues}) ; '
                    f'il expire {_dans(reste)}.')
        if reste is not None and reste < 0:
            depuis = 'hier' if reste == -1 else f'{-reste} jours'
            return (f'A rouvert son devis, périmé depuis {depuis} : '
                    'proposez une mise à jour.')
        premiere = datetime.datetime.fromisoformat(lu['premiere_consultation'])
        depuis = _jour_dit(
            premiere.astimezone(horaires.CASABLANCA).date(), jour)
        return f'A rouvert son devis : {vues} depuis {depuis}.'
    if not bientot:
        return ''
    if lu is not None and not lu['nombre_vues']:
        return (f'Le devis expire {_dans(reste)}, jamais ouvert : '
                'renvoyez le lien.')
    return f'Le devis expire {_dans(reste)}.'


def _jamais_ouvert(etape, lu):
    """Un lien a été partagé pour ce devis envoyé, et personne ne l'a ouvert."""
    return bool(lu is not None and not lu['nombre_vues']
                and etape.devis.statut == 'envoye')


def _phrase_de(etape, maintenant, *, reponse=None, remarque='', devis='',
               jamais_ouvert=False):
    """``{code, texte}`` : la PREMIÈRE phrase qui existe — rappel promis,
    réponse notée, remarque du responsable, devis rouvert ou fin de validité,
    note du report, raison ordinaire (« jamais ouvert » en est une).
    ``reponse`` : ``(instant, corps)``. Pure."""
    ouverte = etape.statut == RelanceEtape.Statut.A_FAIRE
    aujourd_hui = aujourd_hui_local(maintenant)
    note = _note_de_la_personne(etape)
    if ouverte and est_un_rappel_promis(etape):
        quand = etape.due_at.astimezone(horaires.CASABLANCA)
        jour = ('' if quand.date() == aujourd_hui
                else f' {_jour_dit(quand.date(), aujourd_hui)}')
        return {'code': 'rappel', 'texte': _citer(
            f'Rappel promis au client{jour} à {_heure_dite(quand)}', note)}
    if ouverte and reponse:
        jour = _jour_dit(
            reponse[0].astimezone(horaires.CASABLANCA).date(), aujourd_hui)
        return {'code': 'reponse', 'texte': _citer(
            f'A répondu {jour}', _texte_de_la_reponse(reponse[1]))}
    if ouverte and remarque:
        return {'code': 'remarque',
                'texte': _citer('Remarque du responsable', remarque)}
    if ouverte and devis:
        return {'code': 'devis', 'texte': devis}
    if note and not _MOTS_INTERNES.search(note):
        debut = 'Note du report' if etape.nb_reports else 'Note'
        return {'code': 'note', 'texte': _citer(debut, note)}
    if ouverte and jamais_ouvert:
        return {'code': 'devis', 'texte': _JAMAIS_OUVERT}
    return {'code': 'ordinaire', 'texte': _raison_ordinaire(etape)}


def _reponses_notees(etapes):
    """``{pk: (instant, corps)}`` des réponses restées sans suite — lues sur
    les étapes annotées par ``annoter_reponses``, sinon en une requête."""
    if not all(hasattr(e, 'reponse_le') for e in etapes):
        etapes = annoter_reponses(RelanceEtape.objects.filter(
            pk__in=[e.pk for e in etapes],
            company_id__in={e.company_id for e in etapes}))
    return {e.pk: (e.reponse_le, e.reponse_texte) for e in etapes
            if e.reponse_le and not e.reponse_suivie
            and _peut_attendre(e.lead)}


def phrases_par_etape(contexte, etapes):
    """``{pk: {code, texte}}`` — la phrase de chaque étape, lue en lot."""
    maintenant = timezone.now()
    lectures = contexte[_LECTURES] = _lectures_des_devis(etapes)
    rouverts = _devis_rouverts(etapes, lectures)
    reponses = _reponses_notees(
        [e for e in etapes if e.pk is not None])
    validites = _validites(etapes)
    jour = aujourd_hui_local(maintenant)
    phrases = {}
    for e in etapes:
        devis, jamais = '', False
        if e.devis_id and _peut_attendre(e.lead):
            lu = lectures.get(e.devis_id)
            devis = _phrase_du_devis(
                lu, validites.get(e.devis_id), e.pk in rouverts, jour)
            jamais = _jamais_ouvert(e, lu)
        phrases[e.pk] = _phrase_de(
            e, maintenant, reponse=reponses.get(e.pk), devis=devis,
            jamais_ouvert=jamais)
    return phrases


# ── L5S-072 — le montant du devis de la ligne ───────────────────────────────


def lit_les_montants(user) -> bool:
    """Ce compte lit-il les montants des devis ? Un compte interne qui lit le
    module Ventes (``peut_lire_module``) ET, pour un rôle fin non
    administrateur, qui porte ``ventes_voir`` : un rôle qui ne fait
    qu'encaisser entre dans le module sans y lire le total d'un devis. Sans
    compte connecté, non."""
    from authentication.permissions import peut_lire_module
    if not (getattr(user, 'is_authenticated', False)
            and peut_lire_module(user, 'ventes')):
        return False
    if (getattr(user, 'is_superuser', False)
            or getattr(user, 'is_admin_role', False)
            or not getattr(user, 'role_id', None)):
        return True
    return user.has_erp_permission('ventes_voir')


def montants_par_etape(etapes):
    """``{pk: {ttc, options} | None}`` — le total TTC du devis de chaque étape,
    lu EN LOT par le sélecteur de Ventes (jamais un prix d'achat ni une
    marge), ``None`` sans devis. ``options`` reste ``None`` : Ventes n'a pas
    encore de sélecteur en lot pour les deux options d'un devis."""
    from decimal import Decimal

    from apps.ventes.selectors import montants_devis
    par_societe = {}
    for e in etapes:
        if e.devis_id:
            par_societe.setdefault(e.company_id, set()).add(e.devis_id)
    lus = {}
    for societe, ids in par_societe.items():
        lus.update(montants_devis(sorted(ids), societe))
    centime = Decimal('0.01')
    return {
        e.pk: ({'ttc': str(lus[e.devis_id]['ttc'].quantize(centime)),
                'options': None} if e.devis_id in lus else None)
        for e in etapes}


# ── L5S-202 — les jours de retard de la ligne ───────────────────────────────


def jours_retard_par_etape(contexte, etapes):
    """``{pk: jours de retard COMPTÉS}`` de ``etapes`` (d'une seule société),
    0 pour une étape close ou pas en retard. La règle et son calendrier sont
    ceux de la pastille (``controle_suivi``), lus une fois."""
    ouvertes = [e for e in etapes if e.statut == RelanceEtape.Statut.A_FAIRE]
    retards = jours_de_retard_par_etape(
        ouvertes, ouvertes[0].company_id, aujourd_hui_local(),
        memo=contexte.setdefault('_alea32_retard', {})) if ouvertes else {}
    return {e.pk: retards.get(e.pk, 0) for e in etapes}


def jours_ouvres_retard_par_etape(contexte, etapes):
    """L5S-262 — ``{id de fiche: retard de la FICHE}`` pour les lignes
    ``etapes`` : ``cadence_selectors.jours_ouvres_retard_par_lead``. Les
    échéances lues par ``annoter_lignes`` évitent de les relire."""
    from .cadence_selectors import jours_ouvres_retard_par_lead

    echues = None
    if all(hasattr(e, 'echue_depuis') for e in etapes):
        echues = {e.lead_id: e.echue_depuis for e in etapes if e.echue_depuis}
    return jours_ouvres_retard_par_lead(
        {e.lead_id: e.lead for e in etapes}.values(),
        memo=contexte.setdefault('_alea32_retard', {}), echues=echues)


# ── L5S-074 — la file par pages, à la demande ──────────────────────────────

#: Au plus ce nombre de lignes par page.
PAGE_MAXI = 200

#: Longueur au-delà de laquelle un curseur n'est même pas décodé : le plus
#: long qu'``_ecrire_curseur`` produise reste en dessous.
CURSEUR_MAXI = 400

#: La forme d'un curseur (base64url), vide compris.
MOTIF_CURSEUR = r'^([A-Za-z0-9_-]+={0,2})?$'

#: Les valeurs d'un drapeau : ``1`` demande la réponse, ``0`` ne demande rien.
DRAPEAUX = ('0', '1')

#: Un instant ``date-time`` (RFC 3339) : le fuseau est obligatoire.
_INSTANT = re.compile(
    r'\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})')

#: Les paramètres facultatifs de la file, publiés au schéma.
#: ``verifier_les_parametres`` refuse tout ce qui en sort.
PARAMETRES = [
    sd.param('scope', description=(
        'Portée de la liste : overdue, today (défaut), all (la file), '
        'tomorrow, week, faites (les étapes faites aujourd’hui).')),
    sd.param_entier_borne(
        'limite', 1, PAGE_MAXI, 'Lignes par page (scope=all ou faites).'),
    sd.param_texte_motif(
        'curseur', MOTIF_CURSEUR, CURSEUR_MAXI,
        'Le curseur_suivant d’une page reçue, tel quel : toute autre valeur '
        'est refusée en 400 quand la page est demandée (limite).'),
    sd.param_enum_ou_vide(
        'canal', CANAUX, 'Un seul type de geste (scope=all ou faites).'),
    sd.param_instant_ou_vide(
        'depuis', 'Instant de la dernière lecture, avec fuseau (compte=1).'),
    sd.param_enum_ou_vide(
        'compte', DRAPEAUX, '1 : les deux nombres, sans ligne (avec depuis).'),
    sd.param_enum_ou_vide(
        'ordre', DRAPEAUX, '1 : fiche et étape, dans l’ordre.'),
]


def _cle_de_rang(groupe, etape):
    """La place de ``etape`` dans la file, en nombres : l'ordre de ``ranger``
    et de ``trier_file_du_jour``, relisible même quand l'étape qui la porte a
    été traitée entre deux pages."""
    quand = ((etape.due_date or datetime.date.max).toordinal(),
             int(etape.due_at is None),
             etape.due_at.timestamp() if etape.due_at else 0)
    if groupe == ARRIVEES:
        place = (etape.lead.date_origine.timestamp(),)
    elif groupe in _PAR_ANCIENNETE:
        place = quand
    else:
        score = etape.lead.score
        place = (*quand, etape.cad83_priorite_rang, int(score is None),
                 -(score or 0), etape.ordre)
    return (list(TITRES).index(groupe), *place, etape.pk)


def _encoder(cle):
    return base64.urlsafe_b64encode(json.dumps(cle).encode()).decode()


def _ecrire_curseur(paire):
    return _encoder(_cle_de_rang(*paire))


#: Les places d'une clé après son groupe, selon ``_cle_de_rang`` : ``i``
#: entier, ``j`` jour, ``d`` drapeau, ``f`` instant, ``h`` instant ou 0.
_PLACES_ARRIVEES = 'fi'
_PLACES_PAR_ANCIENNETE = 'jdhi'
_PLACES_ORDINAIRES = 'jdhidiii'


def _place_possible(sorte, valeur):
    """``valeur`` peut-elle occuper une place de cette ``sorte`` ? Un booléen
    n'est jamais un nombre ; ``NaN`` et l'infini ne sont jamais un instant."""
    if type(valeur) is float:
        # 3e11 secondes : au-delà de l'an 9999.
        return sorte in 'fh' and abs(valeur) < 3e11
    if type(valeur) is not int or abs(valeur) >= 2 ** 63:
        return False
    if sorte == 'j':
        return 1 <= valeur <= datetime.date.max.toordinal()
    if sorte == 'd':
        return valeur in (0, 1)
    return sorte == 'i' or (sorte == 'h' and valeur == 0)


def _cle_possible(cle):
    """``cle`` a-t-elle la forme d'une clé de ``_cle_de_rang`` ?"""
    groupes = list(TITRES)
    if not (isinstance(cle, list) and cle and type(cle[0]) is int
            and 0 <= cle[0] < len(groupes)):
        return False
    groupe = groupes[cle[0]]
    if groupe == ARRIVEES:
        places = _PLACES_ARRIVEES
    elif groupe in _PAR_ANCIENNETE:
        places = _PLACES_PAR_ANCIENNETE
    else:
        places = _PLACES_ORDINAIRES
    return len(cle) == len(places) + 1 and all(
        map(_place_possible, places, cle[1:]))


def _cle_de_faite(etape):
    """La place d'une étape faite : la plus récente d'abord."""
    return (-etape.traite_le.timestamp(), -etape.pk)


def _cle_de_faite_possible(cle):
    """``cle`` a-t-elle la forme d'une clé de ``_cle_de_faite`` ?"""
    return (isinstance(cle, list) and len(cle) == 2
            and type(cle[0]) is float and _place_possible('f', cle[0])
            and _place_possible('i', cle[1]))


def _lire_curseur(brut, possible=_cle_possible):
    """La clé portée par ``curseur`` ; ``None`` pour la première page. Tout ce
    qu'``_encoder`` n'aurait pas pu écrire est refusé."""
    if not brut:
        return None
    if len(brut) <= CURSEUR_MAXI:
        try:
            cle = json.loads(base64.urlsafe_b64decode(brut.encode()))
            if possible(cle) and brut == _encoder(cle):
                return tuple(cle)
        except (ValueError, RecursionError):
            pass
    raise serializers.ValidationError({'curseur': 'Curseur illisible.'})


def _coupe_demandee(request, possible=_cle_possible):
    """``(limite, curseur lu, canal)`` de la requête (déjà vérifiée par
    ``verifier_les_parametres``)."""
    limite = entier_param(request, 'limite')
    apres = None if limite is None else _lire_curseur(
        request.query_params.get('curseur'), possible)
    canal = request.query_params.get('canal') or None
    return limite, apres, canal


def ligne_servie(ligne, groupe, etape):
    """La ligne sérialisée, telle que la file la sert."""
    return {**ligne, 'groupe': groupe, 'promis_le': _promis_le(etape)}


def lire_la_file(qs, serialiser, request, exemples):
    """``(réponse, (rangées, calendrier))`` de la file ``qs``. Les rangées et
    ``count`` sont ceux de la file ENTIÈRE ; ``canal`` puis ``limite`` ne
    coupent que les lignes servies. Sans page, le retard est celui déjà jugé
    par le sérialiseur (``overdue``) ; par pages, seules les lignes de la page
    sont sérialisées."""
    limite, apres, canal = _coupe_demandee(request)
    company, maintenant = request.user.company, timezone.now()
    etapes = list(annoter_lignes(qs))
    calendrier = _Calendrier(company, maintenant)
    lignes, deja_lu = {}, {}
    if limite is None:
        serie = serialiser(etapes, many=True)
        lignes = {ligne['id']: ligne for ligne in serie.data}
        deja_lu = {
            'lectures': serie.context.get(_LECTURES),
            'en_retard': [pk for pk, li in lignes.items() if li['overdue']]}
    faits = lire_faits(
        etapes, company, maintenant, calendrier=calendrier, **deja_lu)
    rangees = ranger(etapes, faits, maintenant)
    voulues = [(g, e) for g, e in rangees if canal in (None, _canal(e))]
    suite = None
    if limite is not None:
        if apres:
            voulues = [p for p in voulues if _cle_de_rang(*p) > apres]
        if len(voulues) > limite:
            voulues = voulues[:limite]
            suite = _ecrire_curseur(voulues[-1])
        lignes = {ligne['id']: ligne for ligne in serialiser(
            [e for _g, e in voulues], many=True).data}
    reponse = {'count': len(rangees), 'results': ([] if apres else exemples) + [
        ligne_servie(lignes[e.pk], g, e) for g, e in voulues]}
    if limite is not None:
        reponse['curseur_suivant'] = suite
        reponse['results'], reponse['suites_par_type'] = partager_les_suites(
            reponse['results'])
    return reponse, (rangees, calendrier)


def partager_les_suites(lignes):
    """L5S-227 — ``(lignes, suites_par_type)`` : par pages, ``suites`` (un
    quart du poids d'une ligne, répété d'une ligne à l'autre) sort de la
    ligne. Chaque jeu de suites est servi UNE fois dans ``suites_par_type`` ;
    la ligne n'en porte que la référence, ``suites_ref`` — le type d'étape,
    suivi de « ~2 », « ~3 »… quand deux étapes du même type n'ont pas les
    mêmes suites (dernière étape du plan, fiche au Froid) ; ``None`` quand
    l'étape n'annonce rien."""
    jeux, refs, par_type, servies = {}, {}, {}, []
    for ligne in lignes:
        ligne = dict(ligne)
        suites = ligne.pop('suites', None) or {}
        ref = None
        if suites:
            empreinte = (ligne.get('type_etape') or '', json.dumps(
                suites, sort_keys=True))
            ref = refs.get(empreinte)
            if ref is None:
                rang = par_type[empreinte[0]] = par_type.get(
                    empreinte[0], 0) + 1
                ref = refs[empreinte] = empreinte[0] + (
                    f'~{rang}' if rang > 1 else '')
                jeux[ref] = suites
        ligne['suites_ref'] = ref
        servies.append(ligne)
    return servies, jeux


def lire_les_faites(qs, serialiser, request, exemples):
    """L5S-286 — ``(réponse, None)`` de ``scope=faites`` : ``canal``, ``limite`` et
    ``curseur`` y agissent comme sur la file, ``count`` reste celui de la
    liste ENTIÈRE ; seules les lignes de la page sont sérialisées."""
    limite, apres, canal = _coupe_demandee(request, _cle_de_faite_possible)
    etapes = list(annoter_lignes(qs))
    voulues = [e for e in etapes if canal in (None, _canal(e))
               and (apres is None or _cle_de_faite(e) > apres)]
    page = voulues[:limite]
    reponse = {'count': len(etapes), 'results': ([] if apres else exemples)
               + list(serialiser(page, many=True).data)}
    if limite is not None:
        reponse['curseur_suivant'] = (
            _encoder(_cle_de_faite(page[-1])) if len(voulues) > limite
            else None)
    return reponse, None


# ── L5S-076 — ce qui est arrivé depuis la dernière lecture ─────────────────


def _lire_instant(brut):
    """L'instant ``depuis`` en UTC ; ``None`` s'il est absent ou vide."""
    if not brut:
        return None
    instant = None
    if _INSTANT.fullmatch(brut):
        with contextlib.suppress(ValueError):
            instant = parse_datetime(brut.upper())
    if instant is None:
        raise serializers.ValidationError({'depuis': (
            'Une date et une heure ISO 8601 avec fuseau sont attendues.')})
    try:
        return instant.astimezone(datetime.timezone.utc)
    except OverflowError:  # l'an 1 ou 9999, poussé hors bornes par le fuseau
        borne = datetime.datetime.min if instant.year == 1 else (
            datetime.datetime.max)
        return borne.replace(tzinfo=datetime.timezone.utc)


def verifier_les_parametres(request):
    """Refuse en 400, en le nommant, tout paramètre de la file hors de ce que
    ``PARAMETRES`` publie — que la requête s'en serve ou non. Vide = absent."""
    params = request.query_params
    limite = entier_param(request, 'limite')
    if limite is not None and not 1 <= limite <= PAGE_MAXI:
        raise serializers.ValidationError(
            {'limite': f'Un entier de 1 à {PAGE_MAXI} est attendu.'})
    curseur = params.get('curseur') or ''
    if len(curseur) > CURSEUR_MAXI or not re.fullmatch(MOTIF_CURSEUR, curseur):
        raise serializers.ValidationError({'curseur': 'Curseur illisible.'})
    for nom, valeurs in (('canal', CANAUX), ('compte', DRAPEAUX),
                         ('ordre', DRAPEAUX)):
        if params.get(nom) and params[nom] not in valeurs:
            raise serializers.ValidationError(
                {nom: f"Valeurs admises : {', '.join(valeurs)}."})
    _lire_instant(params.get('depuis'))


def _compter_depuis(qs, depuis, maintenant):
    """``nouvelles`` : les demandes de la file arrivées après ``depuis`` ;
    ``promis_dus`` : ses rappels promis dont l'heure est passée. Une requête,
    sans lire la file entière."""
    etapes = qs.filter(
        Q(lead__date_creation__gt=depuis)
        | Q(lead__date_creation_origine__gt=depuis)
        | Q(rappel_convenu_le__isnull=False, due_at__lte=maintenant))
    nouvelles, promis_dus = set(), 0
    for etape in etapes:
        if etape.lead.date_origine > depuis:
            nouvelles.add(etape.lead_id)
        if (est_un_rappel_promis(etape) and heure_passee(etape, maintenant)
                and _peut_attendre(etape.lead)):
            promis_dus += 1
    return {'nouvelles': len(nouvelles), 'promis_dus': promis_dus}


def reponse_courte(request, lead_id, owner):
    """La réponse SANS ligne demandée sur la file (``scope=all``, sans
    ``lead``), dans la portée de l'appelant ; sinon ``None``."""
    params = request.query_params
    if lead_id is not None or params.get('scope') != 'all':
        return None
    compte, ordre = params.get('compte') == '1', params.get('ordre') == '1'
    if not (compte or ordre):
        return None
    from .cadence_selectors import relance_etapes_dues

    depuis = _lire_instant(params.get('depuis')) if compte else None
    if compte and depuis is None:
        raise serializers.ValidationError(
            {'depuis': 'Obligatoire avec compte=1.'})
    company = request.user.company
    qs = relance_etapes_dues(company, request.user, scope='all', owner=owner)
    if compte:
        return _compter_depuis(qs, depuis, timezone.now())
    return ordre_de_la_file(qs, company, timezone.now())


def servir_les_reponses_courtes(liste):
    """Décore ``list`` de la file : les paramètres sont vérifiés, puis
    ``?compte=1`` et ``?ordre=1`` sont servis ICI. Le corps de ``list`` ne rend que la liste, seule forme que la garde
    des formes d'API (``check_api_shapes``) doit y lire."""
    @functools.wraps(liste)
    def enveloppe(self, request, *args, **kwargs):
        verifier_les_parametres(request)
        courte = reponse_courte(
            request, entier_param(request, 'lead'),
            entier_param(request, 'owner'))
        if courte is not None:
            return Response(courte)
        return liste(self, request, *args, **kwargs)
    return enveloppe


# ── L5S-203 — l'ordre de la file, pour la fiche ────────────────────────────


def ordre_de_la_file(qs, company, maintenant):
    """``{count, ordre: [{lead, etape}]}`` de la file ``qs`` ENTIÈRE, dans
    l'ordre servi à l'écran ; ni nom ni numéro."""
    rangees, _calendrier = ranger_la_file_entiere(qs, company, maintenant)
    return {'count': len(rangees), 'ordre': [
        {'lead': e.lead_id, 'etape': e.pk} for _g, e in rangees]}
