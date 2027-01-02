"""Services d'écriture / orchestration de l'app ``authentication`` (fondation).

SCA21 — Fermeture & purge de tenant (soft-close d'abord, purge gâchée)
--------------------------------------------------------------------
Cycle en DEUX temps, non destructif par défaut :

1. **Soft-close** (``mettre_en_fermeture``) : passe ``Company.statut`` à
   « fermeture » (accès login/API bloqué via SCA18) et horodate
   ``date_fermeture`` — les DONNÉES restent INTACTES pendant un délai de grâce
   (30 j) durant lequel une réactivation reste possible (``rouvrir``).
2. **Purge** (``purger_tenant``, appelée par la commande ``close_company``
   DERRIÈRE une double confirmation explicite) : supprime réellement les
   données de la société. Elle EXIGE un artefact d'export/backup préalable
   vérifié (un ``BackupRun`` terminé pour cette société) — sans lui elle REFUSE.
   Le délai de grâce doit aussi être écoulé.

Aucun import d'app métier : la purge délègue l'effacement aux fournisseurs DSR
enregistrés (``core.dsr``) + supprime la société elle-même. ``core`` reste une
fondation ; ``authentication`` en dépend (import descendant autorisé).
"""
from __future__ import annotations

import logging

from django.utils import timezone

from .selectors import peut_se_connecter

logger = logging.getLogger(__name__)

# Délai de grâce (jours) entre soft-close et purge autorisée.
GRACE_PERIOD_DAYS = 30


class PurgeRefusee(Exception):
    """Levée quand une purge est refusée (préconditions non satisfaites)."""


def mettre_en_fermeture(company, user=None):
    """Passe une société en FERMETURE (soft-close). Accès bloqué (SCA18),
    données intactes, délai de grâce démarré. Idempotent : re-appeler ne
    réinitialise pas ``date_fermeture`` si déjà posée."""
    from authentication.models import Company
    company.statut = Company.STATUT_FERMETURE
    if company.date_fermeture is None:
        company.date_fermeture = timezone.now()
    company.save()  # le pont bool↔statut met actif=False
    _journaliser(company, user, 'Passage en fermeture (soft-close).')
    return company


def rouvrir(company, user=None):
    """Réactive une société en fermeture (tant que la purge n'a pas eu lieu).
    Efface ``date_fermeture`` et repasse ``statut=actif`` — réversible."""
    from authentication.models import Company
    company.statut = Company.STATUT_ACTIF
    company.date_fermeture = None
    company.save()
    _journaliser(company, user, 'Réouverture (annulation de la fermeture).')
    return company


def artefact_backup_disponible(company):
    """True s'il existe un dump base RESTAURABLE pris APRÈS la mise en fermeture.

    Prérequis OBLIGATOIRE d'une purge : on ne détruit jamais les données sans
    une sauvegarde préalable vérifiée. ADCG33 (C-ADCG-013) — critère unique :
    ``BackupRun`` db_dump ``termine``, ``object_key`` posé, NON purgé
    (``purge_is_deleted``), ``termine_le`` ≥ ``date_fermeture``. L'« export »
    n'est qu'un manifeste de comptages (aucun fichier) : il ne compte plus."""
    from core.models import BackupRun
    if company.date_fermeture is None:
        return False
    return BackupRun.objects.filter(
        kind=BackupRun.KIND_DB_DUMP, statut=BackupRun.STATUT_TERMINE,
        purge_is_deleted=False, termine_le__gte=company.date_fermeture,
    ).exclude(object_key='').exists()


def delai_grace_ecoule(company, now=None):
    """True si le délai de grâce (30 j) depuis la mise en fermeture est écoulé."""
    if company.date_fermeture is None:
        return False
    now = now or timezone.now()
    from datetime import timedelta
    return now >= company.date_fermeture + timedelta(days=GRACE_PERIOD_DAYS)


def verifier_purge_possible(company, now=None):
    """Vérifie TOUTES les préconditions d'une purge. Lève ``PurgeRefusee`` avec
    un message français explicite si l'une manque. N'exécute AUCUNE suppression.

    Préconditions :
      * la société est en FERMETURE (soft-close préalable) ;
      * le délai de grâce (30 j) est écoulé ;
      * un artefact d'export/backup terminé existe (jamais de purge sans backup).
    """
    from authentication.models import Company
    if company.statut != Company.STATUT_FERMETURE:
        raise PurgeRefusee(
            "La société n'est pas en fermeture : effectuez d'abord le "
            "soft-close (mettre_en_fermeture).")
    if not delai_grace_ecoule(company, now=now):
        raise PurgeRefusee(
            f"Délai de grâce de {GRACE_PERIOD_DAYS} jours non écoulé depuis la "
            "mise en fermeture — purge refusée.")
    if not artefact_backup_disponible(company):
        raise PurgeRefusee(
            "Aucune sauvegarde restaurable prise après la mise en fermeture — "
            "purge refusée (sauvegarde préalable obligatoire).")


def purger_tenant(company, user=None, now=None):
    """Purge RÉELLE d'un tenant. Vérifie d'abord ``verifier_purge_possible``
    (lève ``PurgeRefusee`` sinon), puis efface les données via les fournisseurs
    DSR enregistrés (``core.dsr``) et supprime la société. Journalise tout.

    ATTENTION : destructif. Appelée uniquement par la commande ``close_company``
    derrière une double confirmation explicite (dry-run par défaut)."""
    verifier_purge_possible(company, now=now)
    company_id = company.id
    company_nom = company.nom
    # Effacement délégué aux fournisseurs DSR (chaque app efface ses données).
    resultats = {}
    try:
        from core import dsr
        # subject_identifier vide → on efface au niveau société entière : chaque
        # fournisseur DSR est déjà scopé société. On journalise le décompte.
        resultats = dsr.effacer(company, subject_identifier='*')
    except Exception as exc:  # noqa: BLE001 — un fournisseur KO n'arrête pas tout (D-ENF22-BLE001)
        logger.warning('purge tenant %s: DSR effacer a échoué: %s',
                       company_id, exc)
    _journaliser(company, user,
                 f'PURGE du tenant #{company_id} ({company_nom}). DSR: '
                 f'{resultats}')
    # Suppression finale de la société elle-même (cascade sur ses FK company).
    company.delete()
    return {'company_id': company_id, 'dsr': resultats, 'purge': True}


def _journaliser(company, user, message):
    """Journal d'audit best-effort (ne bloque jamais l'opération)."""
    try:
        from apps.audit.recorder import record
        from apps.audit.models import AuditLog
        record(AuditLog.Action.STATUS, user=user, company=company,
               detail=message)
    except Exception:
        pass


# ── NTADM8 — Gestion des licences/sièges ─────────────────────────────────────
def sieges_utilises(company):
    """Nombre de sièges UTILISÉS par ``company`` — comptes actifs (``is_active``)
    de la société. Utilisé par ``apps.adminops`` (bannière/alerte de quota,
    écran Licences NTADM9) — jamais bloquant, purement informatif : dépasser
    ``CompanyProfile.nb_sieges_max`` n'empêche jamais la création d'un compte
    (voir ``apps.adminops.receivers`` pour l'alerte de franchissement)."""
    if company is None:
        return 0
    from authentication.models import CustomUser
    return CustomUser.objects.filter(company=company, is_active=True).count()


# D-CHL5-73 — le compte d'un Directeur n'est pris que par un Directeur.
CODE_REINIT_DIRECTEUR = 'role_directeur'
REFUS_REINIT_DIRECTEUR = (
    'Seul un Directeur réinitialise le mot de passe d\'un Directeur : '
    'demandez à un autre Directeur.')
REFUS_COURRIEL_DIRECTEUR = (
    'Seul un Directeur change l\'adresse e-mail d\'un Directeur : '
    'demandez à un autre Directeur.')
REFUS_IDENTIFIANT_DIRECTEUR = (
    'Seul un Directeur change l\'identifiant d\'un Directeur : '
    'demandez à un autre Directeur.')

REFUS_DOUBLE_VERIFICATION_DIRECTEUR = (
    'Seul un Directeur retire la double vérification d\'un Directeur : '
    'demandez à un autre Directeur.')
REFUS_DOUBLE_VERIFICATION_SOI = (
    'Votre double vérification se retire dans « Mon compte », avec un code ou '
    'votre mot de passe.')

REFUS_DECONNEXION_DIRECTEUR = (
    'Seul un Directeur déconnecte un Directeur de ses appareils : '
    'demandez à un autre Directeur.')


def est_compte_de_directeur(cible):
    """D-CHL5-73 — ``cible`` est-il le compte d'un Directeur ? Celui dont le rôle
    est suspendu par un accès d'urgence le reste : la révocation le lui rendra."""
    from core.passe_outre import est_directeur
    from apps.identity.selectors import retrouvera_role_directeur
    return est_directeur(cible) or retrouvera_role_directeur(cible)


def _exiger_directeur_ou_soi(acteur, cible, refus):
    from core.passe_outre import est_directeur
    soi_meme = acteur is not None and acteur.pk is not None and acteur.pk == cible.pk
    if soi_meme or est_directeur(acteur) or not est_compte_de_directeur(cible):
        return
    from rest_framework.exceptions import PermissionDenied
    raise PermissionDenied({'detail': refus, 'code': CODE_REINIT_DIRECTEUR})


def exiger_reinitialisation(acteur, cible):
    """D-CHL5-73 — 403 ``role_directeur`` quand un non-Directeur réinitialise le
    mot de passe d'un Directeur (il prendrait son compte, donc ses pouvoirs).
    Chacun garde la main sur son propre compte."""
    _exiger_directeur_ou_soi(acteur, cible, REFUS_REINIT_DIRECTEUR)


def exiger_courriel(acteur, cible, nouveau):
    """D-CHL5-73 — même refus quand un non-Directeur remplace l'adresse e-mail
    d'un Directeur. Une adresse renvoyée telle quelle passe ; ``acteur`` absent
    (annuaire externe) n'est pas un Directeur."""
    if (nouveau or '') != (cible.email or ''):
        _exiger_directeur_ou_soi(acteur, cible, REFUS_COURRIEL_DIRECTEUR)


def gere_les_comptes(user):
    """ASEC10 / D-ASEC-4 — le droit « Gérer les utilisateurs » ou le palier
    administrateur ; un compte hérité sans rôle fin garde son palier."""
    if not (user and user.is_authenticated):
        return False
    return bool(user.is_superuser or getattr(user, 'is_admin_role', False)
                or not getattr(user, 'role_id', None)
                or user.has_erp_permission('users_gerer'))


def retirer_double_verification(acteur, cible):
    """TR-68 — téléphone perdu : la double vérification de ``cible`` est remise
    à zéro et la personne prévenue. Jamais pour soi (une séance volée s'en
    servirait), jamais pour un Directeur sans en être un. ``False`` : rien à
    retirer."""
    from rest_framework.exceptions import PermissionDenied
    if acteur.pk == cible.pk:
        raise PermissionDenied(REFUS_DOUBLE_VERIFICATION_SOI)
    _exiger_directeur_ou_soi(acteur, cible, REFUS_DOUBLE_VERIFICATION_DIRECTEUR)
    if not cible.totp_enabled:
        return False
    cible.totp_enabled, cible.totp_secret, cible.totp_recovery_codes = False, None, []
    cible.save(update_fields=['totp_enabled', 'totp_secret', 'totp_recovery_codes'])
    from apps.notifications.services import notify_security_change

    from .selectors import oublier_appareils_retenus
    oublier_appareils_retenus(cible)
    notify_security_change(
        cible, 'Votre double vérification a été retirée',
        f'{acteur.get_full_name() or acteur.username} l\'a retirée de votre compte. '
        'Si vous ne l\'avez pas demandé, prévenez tout de suite votre Directeur.',
        link='/mon-compte')
    return True


def exiger_deconnexion(acteur, cible):
    """TR-37 — même refus pour déconnecter un Directeur de ses appareils."""
    _exiger_directeur_ou_soi(acteur, cible, REFUS_DECONNEXION_DIRECTEUR)


def exiger_identifiant(acteur, cible, nouveau):
    """D-CHL5-95 — même refus quand un non-Directeur remplace l'identifiant de
    connexion d'un Directeur. Un identifiant renvoyé tel quel passe."""
    if nouveau != cible.username:
        _exiger_directeur_ou_soi(acteur, cible, REFUS_IDENTIFIANT_DIRECTEUR)


# D-CHL5-95 — un compte de Directeur ne sort que par un Directeur, jamais le dernier.
REFUS_SORTIE_DIRECTEUR = (
    'Seul un Directeur désactive ou supprime le compte d\'un Directeur : '
    'demandez à un Directeur.')
REFUS_COMPTE_PROTEGE = (
    'Ce compte propriétaire est protégé : il ne peut pas être rétrogradé ni '
    'désactivé.')
REFUS_PROPRE_COMPTE = (
    'Vous ne pouvez pas désactiver votre propre compte : demandez à une autre '
    'personne habilitée de le faire.')
CODE_PROPRE_COMPTE = 'propre_compte'
REFUS_DERNIER_PROPRIETAIRE = (
    'Impossible de rétrograder le dernier propriétaire : le système doit '
    'toujours garder un administrateur.')


def exiger_sortie_directeur(acteur, cible):
    """D-CHL5-95 — désactiver ou supprimer ``cible`` : 403 ``role_directeur`` si
    c'est un Directeur (ou un super-administrateur) et que l'acteur n'en est pas
    un ; 409 ``dernier_directeur`` si c'est le dernier, quel que soit l'acteur.
    ``acteur`` absent (annuaire externe) n'est pas un Directeur."""
    from .role_tiers import exiger_un_autre_directeur
    _exiger_directeur_ou_soi(acteur, cible, REFUS_SORTIE_DIRECTEUR)
    exiger_un_autre_directeur(cible)


def exiger_compte_conserve(acteur, cible, *, desactive, role_apres=None):
    """LA garde de toute écriture qui désactive un compte (``desactive``) ou lui
    retire son rôle d'administrateur (il porterait ``role_apres``) : compte
    protégé, Directeur, son propre compte (TR-01, D-PP-5 : personne ne se
    désactive soi-même, quel que soit son rôle), puis dernier propriétaire."""
    from rest_framework.exceptions import PermissionDenied
    from .role_tiers import exiger_retrait_directeur
    if cible.is_protected:
        raise PermissionDenied({'detail': REFUS_COMPTE_PROTEGE})
    if desactive:
        exiger_sortie_directeur(acteur, cible)
        if acteur is not None and acteur.pk == cible.pk:
            raise PermissionDenied(
                {'detail': REFUS_PROPRE_COMPTE, 'code': CODE_PROPRE_COMPTE})
    else:
        exiger_retrait_directeur(acteur, cible, role_apres)
    if cible.est_dernier_proprietaire():
        raise PermissionDenied({'detail': REFUS_DERNIER_PROPRIETAIRE})


def exiger_fin_acces(acteur, cible, jusquau):
    """TR-76 — poser une fin d'accès désactive à terme : gardes de la
    désactivation. La retirer : jamais soi-même, ni un Directeur sans en être un."""
    from rest_framework.exceptions import PermissionDenied
    if jusquau == cible.acces_jusquau:
        return
    if jusquau is not None:
        exiger_compte_conserve(acteur, cible, desactive=True)
    elif acteur is not None and acteur.pk == cible.pk:
        raise PermissionDenied({'detail': REFUS_PROPRE_COMPTE, 'code': CODE_PROPRE_COMPTE})
    else:
        _exiger_directeur_ou_soi(acteur, cible, REFUS_SORTIE_DIRECTEUR)


# ── ASEC3 — Réinitialisation du mot de passe par un gérant ───────────────────
def reinitialiser_mot_de_passe(acteur, cible, nouveau):
    """SEULE voie d'écriture du hash d'un AUTRE compte par l'API.

    Applique la politique (``validate_new_password``), pose le hash, force la
    rotation à la prochaine connexion, révoque TOUTES les sessions de la cible
    et journalise (acteur, cible — jamais la valeur). La garde de rang
    (``role_tiers.peut_gerer``) est appliquée par l'appelant ; celle du
    Directeur (D-CHL5-73) l'est ici, pour tout appelant.

    Retourne la liste des erreurs de politique (vide = réinitialisé)."""
    from authentication.password_policy import validate_new_password
    from authentication.selectors import revoke_user_sessions

    exiger_reinitialisation(acteur, cible)
    errors = validate_new_password(
        nouveau, getattr(cible, 'company', None), user=cible)
    if errors:
        return errors
    cible.set_password(nouveau)
    cible.must_change_password = True
    cible.password_changed_at = timezone.now()
    cible.save(update_fields=[
        'password', 'must_change_password', 'password_changed_at'])
    revoke_user_sessions(cible)
    try:  # AMSG82 — NTSEC30 : la personne concernée est TOUJOURS avertie
        from apps.notifications.services import notify_security_change
        notify_security_change(cible, 'Mot de passe réinitialisé', (
            "Le mot de passe de votre compte a été réinitialisé par un administrateur ; "
            "choisissez-en un nouveau à la prochaine connexion. Si vous n'êtes pas à "
            "l'origine de cette demande, contactez immédiatement votre administrateur."))
    except Exception:
        logger.exception('AMSG82 : avertissement de réinitialisation non émis')
    try:
        from apps.parametres.models import SettingsAuditLog
        SettingsAuditLog.log_change(
            company=getattr(acteur, 'company', None), user=acteur,
            section='utilisateurs',
            field=f'user:{cible.username}:mot_de_passe',
            field_label='Mot de passe réinitialisé',
            old=None, new='réinitialisé',
        )
    except Exception:
        logger.exception('ASEC3 : journal de réinitialisation non écrit')
    return []


def prevenir_changement_de_role(cible, ancien, nouveau):
    """TR-49 — la personne dont le rôle change est prévenue (best-effort)."""
    try:
        from apps.notifications.services import notify_security_change
        notify_security_change(
            cible, 'Votre rôle a changé',
            (f'Votre compte n\'a plus de rôle (avant : « {ancien} »). ' if nouveau == '—'
             else f'Votre nouveau rôle est « {nouveau} » (avant : « {ancien} »). ')
            +
            'Ce que vous voyez et faites dans l\'application a changé. '
            'Une question ? Parlez-en à votre Directeur.',
            link='/mon-compte')
    except Exception:
        logger.exception('TR-49 : avertissement de changement de rôle non émis')


def corps_du_jeton_refuse(refresh_raw):
    """Corps du refus d'un rafraîchissement invalide, expiré ou révoqué.

    Fermer un compte révoque ses jetons : sans ce regard, l'écran ouvert ne
    verrait qu'un jeton invalide et demanderait un mot de passe qui ne peut plus
    marcher. Seul le porteur d'un jeton signé par nous et non expiré l'apprend
    (``UntypedToken`` vérifie signature et date, pas la liste noire) ; pour tout
    autre appelant la réponse est la même qu'avant. Ne rouvre rien."""
    from rest_framework_simplejwt.exceptions import TokenError
    from rest_framework_simplejwt.tokens import UntypedToken

    from authentication.models import CustomUser
    try:
        uid = UntypedToken(refresh_raw).get('user_id')
    except TokenError:
        uid = None
    refus = refus_de_rafraichir(CustomUser.objects.select_related(
        'company').filter(pk=uid).first()) if uid else None
    if refus is not None and refus[1] == 401:
        return refus[0]
    return {'detail': 'Refresh token invalide ou expire.'}


def refus_de_rafraichir(user):
    """Dit si le rafraîchissement du jeton de ``user`` est refusé.

    Renvoie ``None`` (autorisé) ou ``(corps, code HTTP)`` ; le ``code`` stable du
    corps dit à l'écran pourquoi la séance s'arrête. Deux refus, dans l'ordre :

    - TR-02 — compte désactivé → 401. Vaut aussi pour un jeton sans ligne
      ``UserSession``, que la révocation des séances ne peut pas atteindre.
    - SCA18 — société suspendue ou en fermeture → 403 (le superuser du
      support reste exempté).
    """
    if user is None:
        return None
    if not peut_se_connecter(user):
        raison = "L'accès de ce compte est terminé." if user.is_active else 'Ce compte est désactivé.'
        return {'detail': raison, 'code': 'compte_ferme'}, 401
    if (not user.is_superuser and user.company is not None
            and not user.company.est_operationnel):
        return {'detail': "L'accès de votre société est suspendu.",
                'code': 'societe_suspendue'}, 403
    return None


def tracer_et_prevenir(user, titre, message, valeur, champ):
    """La personne a changé sa propre protection : une ligne au journal et le
    message obligatoire (NTSEC30), qui n'empêche jamais le geste."""
    from .journal_comptes import tracer
    tracer(user, user, titre, valeur, champ=champ)
    try:
        from apps.notifications.services import notify_security_change
        notify_security_change(user, titre, message)
    except Exception:
        logger.exception('NTSEC30 : message de sécurité non émis')
