"""L5 accueil (H4, A2) — qui peut décider quoi dans la boîte d'approbations.

Chaque source garde SA règle dans SON service (palier, séparation des tâches,
approbateur désigné, droit ``approuver_demande_achat``) : c'est lui qui refuse
au moment de décider. Ce module répond à la même question AVANT le geste, sans
effet de bord (ni ligne de journal, ni exception), pour que la file ne montre
que ce que le compte peut décider. Le test croisé
``tests_ody10_badges.TestDroitEgalDecision`` prouve, rôle par rôle et source
par source, que les deux réponses sont la même.

Une seule requête par source, plus une lecture des réglages : le nombre de
requêtes ne dépend pas du nombre de demandes."""
from dataclasses import dataclass
from types import SimpleNamespace

from core import passe_outre

MOTIF_PALIER = (
    'Cette décision est réservée aux responsables et aux administrateurs.')
MOTIF_PROPRE_DEMANDE = (
    'Vous avez fait cette demande : une autre personne doit la décider.')
MOTIF_AUTRE_APPROBATEUR = (
    'Une autre personne est désignée pour décider cette demande.')
MOTIF_DROIT_DOCUMENT = (
    'Votre rôle ne permet pas de décider un document.')
MOTIF_DOCUMENT_NON_VISIBLE = (
    "Ce document est dans un dossier que vous ne pouvez pas ouvrir.")
MOTIF_DROIT_ACHAT = (
    "Votre rôle ne permet pas de décider une demande d'achat.")


@dataclass(frozen=True)
class Droit:
    """Réponse à « ce compte peut-il décider cette demande ? »."""
    peut: bool
    motif: str | None = None
    #: Le compte absent que le décideur remplace pour CETTE demande.
    au_nom_de: object = None
    #: Sa propre demande, que le Directeur décide avec un motif écrit (H7).
    passe_outre: bool = False


_OUI = Droit(True)


class Decideur:
    """Le compte qui regarde la file, avec les réglages que les règles lisent
    (gardés en mémoire : une lecture par appel, pas par demande)."""

    def __init__(self, user):
        from core.workflow import a_palier_approbateur

        self.user = user
        self.company = user.company if user.company_id else None
        self.approbateur = a_palier_approbateur(user)
        self.admin = bool(getattr(user, 'is_admin_role', False))
        self.directeur = passe_outre.est_directeur(user)
        self._separation_achats = None
        self._delegants = None
        self._documents = None

    def delegants(self):
        """Les comptes absents qu'il remplace en ce moment (H5)."""
        if self._delegants is None:
            from apps.automation.selectors import delegants_actifs
            self._delegants = delegants_actifs(self.user)
        return self._delegants

    def droit_documents(self):
        """Le droit de la route de la GED elle-même (``approuver`` /
        ``rejeter``) : un rôle qui ÉCRIT dans les documents."""
        from authentication.permissions import IsResponsableOrAdmin
        return IsResponsableOrAdmin().has_permission(
            SimpleNamespace(user=self.user, method='POST'),
            SimpleNamespace(permission_module='ged'))

    def voit_document(self, document_id):
        """Une lecture pour toute la file : les documents en attente qu'il
        peut ouvrir."""
        if self._documents is None:
            from apps.ged import selectors as ged_selectors
            self._documents = set(
                ged_selectors.documents_visible_to_user(self.user).filter(
                    pk__in=ged_selectors.demandes_approbation_en_attente(
                        self.company).order_by().values('document_id'))
                .values_list('pk', flat=True))
        return document_id in self._documents

    def est(self, user_id):
        return user_id is not None and user_id == self.user.pk

    def separation_achats(self):
        if self._separation_achats is None:
            from apps.stock.selectors import sod_stricte_active
            self._separation_achats = bool(sod_stricte_active(self.company))
        return self._separation_achats


def etapes_actives(company):
    """Étapes BPM dont c'est le TOUR : l'étape courante de leur instance, et
    les membres en attente de son groupe parallèle (NTWFL10).

    ``pending_steps_for_company`` sert TOUTES les étapes ``en_attente`` : le
    moteur les crée dès le démarrage, donc l'étape 2 était listée, et
    décidable, avant l'étape 1."""
    from django.db.models import prefetch_related_objects

    from core import workflow as core_workflow

    etapes = core_workflow.pending_steps_for_company(company)
    groupes = {
        s.instance_id: s.step_def.groupe_parallele for s in etapes
        if s.ordre == s.instance.etape_courante}
    actives = [
        s for s in etapes
        if s.ordre == s.instance.etape_courante
        or (groupes.get(s.instance_id)
            and s.step_def.groupe_parallele == groupes[s.instance_id])]
    prefetch_related_objects(
        actives, 'instance__demandeur', 'step_def__formulaire')
    return actives


def _approbations_automatisation(company):
    from apps.automation import selectors as automation_selectors
    return automation_selectors.approvals_en_attente(company).select_related(
        'rule', 'requested_by')


def _demandes_libres(company):
    from apps.automation import selectors as automation_selectors
    return automation_selectors.demandes_libres_en_attente(company)


def _demandes_ged(company):
    from apps.ged import selectors as ged_selectors
    return ged_selectors.demandes_approbation_en_attente(company)


def _demandes_achat(company):
    from apps.installations import selectors as installations_selectors
    return installations_selectors.demandes_achat_en_attente(
        company).select_related('chantier', 'programme', 'created_by')


#: source -> lecture de ses demandes en attente (bornée à la société).
_LECTURES = {
    'automation': _approbations_automatisation,
    'demande_libre': _demandes_libres,
    'ged': _demandes_ged,
    'installations': _demandes_achat,
    'workflow': etapes_actives,
}


def objets_en_attente(source, company):
    return _LECTURES[source](company)


def demandeur_de(source, objet):
    """Celui qui a fait la demande, ou ``None`` (demande du système)."""
    if source == 'automation':
        return objet.requested_by
    if source == 'installations':
        return objet.created_by
    if source == 'workflow':
        return objet.instance.demandeur
    return objet.demandeur


def _droit_palier(demandeur_id, decideur):
    """Palier approbateur, et jamais sa propre demande hors administrateur :
    ``automation.services.verifier_decideur_approval`` et
    ``core.workflow.verifier_decideur``. H7 — celle du Directeur lui revient,
    en passe-outre ; l'Administrateur garde sa décision journalisée."""
    return _droit_hors_sa_demande(
        demandeur_id, decideur, decideur.approbateur, MOTIF_PALIER)


def _droit_hors_sa_demande(demandeur_id, decideur, peut, refus):
    if not peut:
        return Droit(False, refus)
    if decideur.est(demandeur_id):
        if not decideur.admin:
            return Droit(False, MOTIF_PROPRE_DEMANDE)
        return Droit(True, passe_outre=decideur.directeur)
    return _OUI


def _droit_palier_ou_suppleant(objet, demandeur_id, decideur, etape=None):
    """``_droit_palier``, sinon celui d'un absent qu'il remplace (H5). G1 —
    avec ``etape``, ``core.workflow.peut_decider_etape`` remplace le palier,
    pour l'un comme pour l'autre."""
    from apps.automation.services import delegant_pour
    from core import workflow as core_workflow

    def peut(compte):
        return (core_workflow.a_palier_approbateur(compte) if etape is None
                else core_workflow.peut_decider_etape(compte, etape))

    if etape is None or not etape.step_def.role_requis.strip():
        refus = MOTIF_PALIER
    else:
        refus = core_workflow.motif_refus_etape(etape)
    droit = _droit_hors_sa_demande(
        demandeur_id, decideur, peut(decideur.user), refus)
    if droit.peut:
        return droit
    absent = delegant_pour(
        decideur.user, company_id=objet.company_id, demandeur_id=demandeur_id,
        peut=peut, delegants=decideur.delegants())
    return droit if absent is None else Droit(True, au_nom_de=absent)


def _droit_automation(approval, decideur):
    return _droit_palier_ou_suppleant(
        approval, approval.requested_by_id, decideur)


def _droit_demande_libre(req, decideur):
    """``automation.services.decide_request`` : le palier (celui du type
    quand il est réservé aux administrateurs), jamais sa propre demande, et
    une seule décision par personne ; sinon le droit d'un absent (H5)."""
    from apps.automation import services as automation_services

    droit = _droit_palier(req.demandeur_id, decideur)
    if droit.peut:
        obstacle = automation_services.obstacle_demande(req, decideur.user)
        if obstacle is None:
            return droit
        droit = Droit(False, str(obstacle))
    absent = automation_services.delegant_demande(
        req, decideur.user, delegants=decideur.delegants())
    return droit if absent is None else Droit(True, au_nom_de=absent)


def _droit_workflow(step, decideur):
    return _droit_palier_ou_suppleant(
        step.instance, step.instance.demandeur_id, decideur, etape=step)


def _droit_ged(demande, decideur):
    """``ged.services._assert_peut_decider`` : jamais le demandeur, même
    administrateur ; sinon l'approbateur désigné, ou un administrateur. Avant
    lui, les deux gardes de la route de la GED : un rôle qui écrit dans les
    documents, et un document que le compte peut ouvrir."""
    if not decideur.droit_documents():
        return Droit(False, MOTIF_DROIT_DOCUMENT)
    if not decideur.voit_document(demande.document_id):
        return Droit(False, MOTIF_DOCUMENT_NON_VISIBLE)
    if decideur.est(demande.demandeur_id):
        return Droit(False, MOTIF_PROPRE_DEMANDE)
    if (demande.approbateur_id is not None
            and not decideur.est(demande.approbateur_id)
            and not decideur.admin):
        return Droit(False, MOTIF_AUTRE_APPROBATEUR)
    return _OUI


def _droit_installations(da, decideur):
    """Le palier de la boîte (VX101), puis les deux gardes de
    ``installations.services.decider_demande_achat``."""
    from core.permissions import _user_has_or_legacy

    if not (decideur.user.is_responsable
            and _user_has_or_legacy(decideur.user, 'approuver_demande_achat')):
        return Droit(False, MOTIF_DROIT_ACHAT)
    if decideur.est(da.created_by_id):
        if decideur.separation_achats():
            return Droit(False, MOTIF_PROPRE_DEMANDE)
        return Droit(True, passe_outre=decideur.directeur)
    return _OUI


_DROITS = {
    'automation': _droit_automation,
    'demande_libre': _droit_demande_libre,
    'ged': _droit_ged,
    'installations': _droit_installations,
    'workflow': _droit_workflow,
}


def droit_sur(source, objet, decideur):
    return _DROITS[source](objet, decideur)


def examiner(decideur, sources=None):
    """``(source, objet, droit)`` pour chaque demande en attente de la société
    du compte ; rien pour un compte sans société."""
    if decideur.company is None:
        return
    for source in (sources or _LECTURES):
        for objet in objets_en_attente(source, decideur.company):
            yield source, objet, droit_sur(source, objet, decideur)


def compter_a_decider(user):
    """Nombre de demandes que ``user`` peut décider maintenant : le chiffre du
    menu, du bandeau d'accueil et de l'onglet « À décider »."""
    if user is None or not getattr(user, 'company_id', None):
        return 0
    return sum(1 for _s, _o, droit in examiner(Decideur(user)) if droit.peut)
