"""L5 (H4) — « Mes demandes » (ce qu'un compte a demandé, et où ça en est) et
« Décidées » (ce qui a été décidé par lui ou en son nom ; tout, pour le
Directeur).

Mêmes lignes que la boîte (``approbations._ligne``), plus le suivi : ``etat``,
``decide_par``, ``decide_le``, ``motif`` et ``attend`` (les noms de ceux qui
doivent décider, lus par ``approbations_droits``). Lecture seule.
"""
import datetime

from django.utils import timezone

from . import approbations
from .approbations import ETAT_EN_ATTENTE
from .approbations_droits import (
    Decideur, demandeur_de, droit_sur, objets_en_attente)

ETAT_APPROUVEE = 'approuvee'
ETAT_REFUSEE = 'refusee'
ETAT_COMPLEMENT = 'complement'

#: Ce que « Décidées » remonte.
JOURS_DECIDEES = 60

MOTIF_PLAN_ACHAT = (
    "Cette demande d'achat suit un circuit d'approbation par étapes.")

#: L'état lu sur l'objet de chaque source -> l'état servi.
_ETATS = {
    'pending': ETAT_EN_ATTENTE, 'approved': ETAT_APPROUVEE,
    'rejected': ETAT_REFUSEE, 'info_requested': ETAT_COMPLEMENT,
    'en_attente': ETAT_EN_ATTENTE, 'approuve': ETAT_APPROUVEE,
    'rejete': ETAT_REFUSEE, 'soumise': ETAT_EN_ATTENTE,
}


class _Approbateur(Decideur):
    """Un compte avec ses SEULS droits : sa suppléance n'en fait pas celui qui
    « doit décider »."""

    def delegants(self):
        return []


class Attendus:
    """Les noms de ceux qui doivent décider une demande. Les approbateurs de
    la société sont lus une fois, jamais une fois par demande."""

    def __init__(self, company):
        self.company = company
        self._approbateurs = None

    def _lire(self):
        if self._approbateurs is None:
            from apps.notifications.selectors import (
                utilisateurs_internes_actifs)
            comptes = (utilisateurs_internes_actifs(self.company)
                       .select_related('role', 'company')
                       .order_by('username'))
            self._approbateurs = [
                approbateur for approbateur in map(_Approbateur, comptes)
                if approbateur.approbateur or approbateur.user.is_responsable]
        return self._approbateurs

    def noms(self, source, objet):
        if source == 'ged':
            # Sans approbateur désigné, personne en particulier n'est attendu.
            designe = objet.approbateur
            return [approbations.nom_de(designe)] if designe else []
        demandeur = demandeur_de(source, objet)
        peuvent = [a for a in self._lire() if droit_sur(source, objet, a).peut]
        # Le demandeur n'est nommé que s'il est le seul à pouvoir décider (H7).
        autres = [a for a in peuvent
                  if not a.est(getattr(demandeur, 'pk', None))]
        return [approbations.nom_de(a.user) for a in autres or peuvent]


def _ged_de(user):
    from apps.ged.selectors import demandes_approbation_for_company
    return (demandes_approbation_for_company(user.company)
            .filter(demandeur=user)
            .select_related('document', 'demandeur', 'approbateur'))


def _achats_de(user):
    """Les demandes d'achat SOUMISES du compte, circuit par étapes compris :
    aucun sélecteur ne sert encore celles qui sont approuvées ou refusées."""
    from apps.installations.selectors import demandes_achat_soumises_stale
    return (demandes_achat_soumises_stale(user.company, timezone.now())
            .filter(created_by=user)
            .select_related('chantier', 'created_by')
            .prefetch_related('lignes'))


def _etapes_de(user):
    """Les étapes en cours des circuits que le compte a démarrés : ``core`` ne
    sert pas encore les étapes décidées."""
    return [etape for etape in objets_en_attente('workflow', user.company)
            if etape.instance.demandeur_id == user.pk]


def _automation_de(user):
    from apps.automation.selectors import approvals_demandees
    return approvals_demandees(user)


def _demandes_libres_de(user):
    from apps.automation.selectors import demandes_libres_demandees
    return demandes_libres_demandees(user)


_DEMANDEES = {
    'automation': _automation_de,
    'demande_libre': _demandes_libres_de,
    'ged': _ged_de,
    'installations': _achats_de,
    'workflow': _etapes_de,
}


def etat_de(source, objet):
    """Une étape de circuit servie ici est toujours en attente."""
    if source == 'workflow':
        return ETAT_EN_ATTENTE
    return _ETATS[getattr(objet, 'status', None) or objet.statut]


def _ged_decidees(company, depuis, compte):
    """Une fois la demande tranchée, ``approbateur`` est celui qui l'a
    décidée."""
    from apps.ged.selectors import demandes_approbation_for_company
    decidees = (demandes_approbation_for_company(company)
                .filter(decision_le__gte=depuis,
                        statut__in=('approuve', 'rejete'))
                .select_related('document', 'demandeur', 'approbateur'))
    return decidees if compte is None else decidees.filter(approbateur=compte)


def _automation_decidees(company, depuis, compte):
    from apps.automation.selectors import approvals_decidees
    return approvals_decidees(company, depuis, compte)


def _demandes_libres_decidees(company, depuis, compte):
    from apps.automation.selectors import demandes_libres_decidees
    return demandes_libres_decidees(company, depuis, compte)


#: ``installations`` et ``core`` ne servent pas encore leurs décisions.
_DECIDEES = {
    'automation': _automation_decidees,
    'demande_libre': _demandes_libres_decidees,
    'ged': _ged_decidees,
}


def _derniere_voix(req):
    """La dernière voix d'une demande qui en attend encore une autre."""
    voix = max(req.decisions.all(), key=lambda d: (d.date_creation, d.pk),
               default=None)
    if voix is None:
        return None, None, None, None
    return voix.decided_by, voix.date_creation, voix.note, voix.on_behalf_of


class Suivi:
    """Les lignes de suivi d'un compte, avec ce qu'une page entière partage."""

    def __init__(self, user, avec_voix=False):
        self.decideur = Decideur(user)
        self.attendus = Attendus(self.decideur.company)
        #: « Décidées » montre aussi la voix donnée à une demande qui attend
        #: encore la suivante.
        self.avec_voix = avec_voix
        self._achats_directs = None

    def _sous_plan(self, source, objet):
        """Une demande d'achat dont le circuit par étapes est en cours ne se
        décide pas ici."""
        if source != 'installations':
            return False
        if self._achats_directs is None:
            self._achats_directs = {
                da.pk for da in objets_en_attente(
                    'installations', self.decideur.company)}
        return objet.pk not in self._achats_directs

    def _decision(self, source, objet, etat):
        """``(par, le, motif, au nom de)`` ; que des ``None`` sans
        décision."""
        if etat == ETAT_EN_ATTENTE:
            if self.avec_voix and source == 'demande_libre':
                return _derniere_voix(objet)
            return None, None, None, None
        if source == 'ged':
            return (objet.approbateur, objet.decision_le, objet.commentaire,
                    None)
        if source == 'automation':
            from apps.automation.selectors import suppleances_notees
            absent = suppleances_notees([objet]).get(objet.pk)
        else:
            absent = objet.decided_on_behalf_of
        return objet.decided_by, objet.decided_at, objet.decision_note, absent

    def _decidable(self, source, objet):
        """``(peut_decider, motif_blocage, attend, au nom de)`` d'une
        demande qui attend."""
        if self._sous_plan(source, objet):
            return False, MOTIF_PLAN_ACHAT, [], None
        droit = droit_sur(source, objet, self.decideur)
        return (droit.peut, droit.motif, self.attendus.noms(source, objet),
                droit.au_nom_de)

    def ligne(self, source, objet):
        etat = etat_de(source, objet)
        par, le, motif, absent = self._decision(source, objet, etat)
        peut, blocage, attend, remplace = (
            self._decidable(source, objet)
            if etat == ETAT_EN_ATTENTE else (False, None, [], None))
        demandeur = demandeur_de(source, objet)
        ma_demande = self.decideur.est(getattr(demandeur, 'pk', None))
        return {
            **approbations._ligne(source, objet),
            'etat': etat,
            'decide_par': approbations.nom_de(par),
            'decide_le': le,
            'motif': motif or None,
            'au_nom_de': approbations._au_nom_de(absent or remplace),
            'peut_decider': peut, 'motif_blocage': blocage,
            'ma_demande': ma_demande, 'attend': attend,
            # On ne se demande pas un complément à soi-même.
            'complement_possible': (
                source == 'demande_libre' and peut and not ma_demande),
        }


def lignes_mes_demandes(user, sources):
    """Tout ce que ``user`` a demandé dans sa société."""
    suivi = Suivi(user)
    return [suivi.ligne(source, objet)
            for source in sources for objet in _DEMANDEES[source](user)]


def lignes_decidees(user, sources, voit_tout):
    """Les décisions des 60 derniers jours : les siennes et celles prises en
    son nom ; toutes celles de la société pour le Directeur."""
    suivi = Suivi(user, avec_voix=True)
    depuis = timezone.now() - datetime.timedelta(days=JOURS_DECIDEES)
    compte = None if voit_tout else user
    return [
        suivi.ligne(source, objet)
        for source in sources if source in _DECIDEES
        for objet in _DECIDEES[source](user.company, depuis, compte)]
