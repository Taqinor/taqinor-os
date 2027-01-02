"""Services du module Portail client (``apps.portail``).

SOLMVP16 — le corps de ces fonctions vivait encore, par ré-export transitoire
ODX12, dans le module compta (interleavé avec la logique comptable) ; il est
désormais relogé ICI, seul point d'accès stable pour le reste du code (urls,
appelants cross-app).

``portail`` ne lit ventes/crm/sav QUE via leurs selectors/services ou par
référence opaque — jamais leurs ``models`` (les fonctions ci-dessous
référencent devis_id/facture_id opaques et passent par le service ventes pour
l'acceptation). ``/proposal`` reste l'unique voie PDF devis (règle #4).
"""

from datetime import timedelta

from django.conf import settings
from django.utils import timezone
import logging

logger = logging.getLogger(__name__)


# ── FG229 — Acceptation / e-signature de devis dans le portail ─────────────

def signer_acceptation_devis(acceptation, *, nom=None, ip=None):
    """Matérialise la signature d'une acceptation de devis (FG229), idempotent.

    Pose le nom du signataire (si fourni), l'IP, le drapeau ``accepte`` et
    l'horodatage de signature. Une acceptation déjà signée n'est PAS resignée
    (idempotent). Renvoie l'acceptation. L'effet sur le statut du devis côté
    ``ventes`` (passage à ``accepte``) reste à la charge de l'app ventes via son
    service ; on ne touche jamais ses modèles ici (cross-app).
    """
    if acceptation.accepte:
        return acceptation
    if nom:
        acceptation.nom_signataire = nom
    if ip:
        acceptation.signature_ip = ip
    acceptation.accepte = True
    acceptation.signe_le = timezone.now()
    acceptation.save(update_fields=[
        'nom_signataire', 'signature_ip', 'accepte', 'signe_le'])
    return acceptation


# ── FG230 — Paiement en ligne des factures (portail, GATED CMI) ────────────

def cmi_actif():
    """Toggle de la passerelle de paiement carte CMI. OFF par défaut → NO-OP.

    Le founder l'active en posant ``CMI_ENABLED = True`` et une clé marchande
    ``CMI_MERCHANT_KEY`` (settings/env). Tant que c'est faux/sans clé, initier un
    paiement carte ne fait AUCUN appel réseau (intention reste « initie ») — le
    rapprochement reste manuel, comme le virement (blocage G/COST FG230).
    """
    return bool(getattr(settings, 'CMI_ENABLED', False)
                and getattr(settings, 'CMI_MERCHANT_KEY', ''))


def initier_paiement_facture(paiement):
    """Initie un paiement de facture portail (FG230), idempotent.

    Pose une référence locale si absente. Si la méthode est carte et que CMI est
    actif, l'intégration réelle (future) générerait l'URL de paiement ; tant que
    CMI est OFF, c'est un NO-OP propre (aucun appel réseau). Renvoie le paiement.
    """
    from .models import PaiementFacturePortail

    if paiement.statut != PaiementFacturePortail.Statut.INITIE:
        return paiement
    if not paiement.reference:
        import secrets
        paiement.reference = f'PF-{secrets.token_hex(8)}'
        paiement.save(update_fields=['reference'])
    # NO-OP gated : l'appel CMI réel n'a lieu que si cmi_actif() est vrai.
    return paiement


def rapprocher_paiement_facture(paiement, *, reference=None, user=None):
    """Marque un paiement de facture portail comme payé (FG230), idempotent.

    Sert le rapprochement auto (webhook CMI) ET le rapprochement manuel d'un
    virement reçu. Un paiement déjà payé/échoué n'est pas re-rapproché.

    AUD102 / B14 (03/09/2026) — CE REPORT N'ARRIVAIT JAMAIS. La docstring
    disait qu'il « reste à la charge de la chaîne ventes » : le grep n'a
    trouvé AUCUN appelant qui le fasse. L'argent réellement encaissé au
    portail (``portail.views_client``) n'entrait donc dans le
    ``montant_paye`` d'AUCUNE facture, et l'ERP relançait un client déjà
    réglé. Le report était fait par le service ventes dédié
    ``enregistrer_paiement_portail`` — SOLMVP11 (« ventes détaché de compta,
    litiges, marketing, grc, ecommerce_connect ») l'a supprimé de
    ``apps.ventes.domain.encaissements`` en même temps que le nettoyage
    compta, alors qu'il n'avait AUCUN lien avec compta (pont ventes<->portail
    pur) : chaque appel plantait en 500 (``ImportError`` sur un nom qui
    n'existe plus). Correctif CI SOLMVP, côté portail (``apps/ventes`` est
    hors périmètre de ce lot) : on recompose le même comportement avec les
    services ventes toujours en place — ``enregistrer_paiement`` (création)
    puis ``marquer_facture_soldee`` (bascule AUD102, seule porte qui pose
    ``Facture.Statut.PAYEE``) — toujours cross-app par
    ``apps.ventes.services``, jamais un import de ses modèles. Le montant est
    borné au reste dû ; la facture ne bascule que si son résiduel retombe à
    zéro (garde interne à ``marquer_facture_soldee``).

    ADOC143 — ATOMIQUE : sous ``transaction.atomic()`` avec le paiement
    verrouillé (``select_for_update``), l'encaissement ventes passe D'ABORD
    et le statut ``PAYE`` n'est posé qu'ENSUITE. Un refus ventes — notamment
    ``AcompteAvantDelaiLegal`` (loi 31-08, acompte d'un bon signé à domicile
    pendant le délai) — remonte à l'appelant et annule tout : le paiement
    reste ``INITIE`` (sans ``paye_le``), donc re-rapprochable une fois le
    délai passé. Avant, ``PAYE`` était posé en premier : le refus laissait un
    paiement « payé » sans aucun encaissement, et le rejeu était un no-op.
    Renvoie le paiement RELU sous verrou.
    """
    from decimal import Decimal

    from django.db import transaction

    from .models import PaiementFacturePortail

    with transaction.atomic():
        paiement = (PaiementFacturePortail.objects
                    .select_for_update()
                    .get(pk=paiement.pk))
        if paiement.statut != PaiementFacturePortail.Statut.INITIE:
            return paiement
        if reference:
            paiement.reference = reference

        if paiement.facture_id:
            from apps.ventes.services import (
                enregistrer_paiement, get_facture_or_none,
                marquer_facture_soldee,
            )
            facture = get_facture_or_none(
                company=paiement.company, facture_id=paiement.facture_id)
            if facture is not None:
                # AFAC100 — borné à l'EXIGIBLE (hors retenue de garantie
                # non libérée), jamais à `montant_du` qui l'inclut.
                montant = min(Decimal(str(paiement.montant)),
                              facture.montant_exigible)
                if montant > Decimal('0'):
                    mode = ('carte'
                            if paiement.methode == PaiementFacturePortail.Methode.CARTE
                            else 'virement')
                    enregistrer_paiement(
                        facture=facture, montant=montant, mode=mode,
                        date_paiement=timezone.localdate(), user=user,
                        reference=paiement.reference or '',
                        note='Paiement encaissé au portail client.')
                    marquer_facture_soldee(
                        facture, montant=montant, user=user,
                        source='portail_client')

        paiement.statut = PaiementFacturePortail.Statut.PAYE
        paiement.paye_le = timezone.now()
        paiement.save(update_fields=['reference', 'statut', 'paye_le'])
    return paiement


# ── FG228 — Provisionnement (gated) d'un compte portail client ─────────────

def provisionner_compte_portail(company, *, client_id):
    """Crée un compte portail client tokenisé (FG228).

    Token long/imprévisible (secrets). Idempotent par (company, client) :
    renvoie le compte existant plutôt que d'en dupliquer un. Le compte se lie
    au client PAR FK (``crm.Client``) et réutilise son email (DC32 — pas de
    2ᵉ copie d'identité) ; il NE duplique aucune donnée métier (devis/
    factures/chantiers lus à la volée via les selectors des apps cibles).

    AUD148(c) — cet appel NE RÉACTIVE JAMAIS un compte existant révoqué
    (``actif=False``) : c'était l'exact opposé de la politique portail posée
    par AUD138 (« re-provisionner ne réinitialise pas le mot de passe et NE
    RÉACTIVE JAMAIS un compte désactivé (révoqué) »). Un compte révoqué est
    renvoyé TEL QUEL ; la réactivation reste une action admin explicite
    (``reactiver_acces_client`` ci-dessous).
    """
    import secrets

    from .models import ComptePortailClient

    compte = ComptePortailClient.objects.filter(
        company=company, client_id=client_id).first()
    if compte is not None:
        return compte
    return ComptePortailClient.objects.create(
        company=company,
        client_id=client_id,
        token_acces=secrets.token_urlsafe(32),
    )


# ── NTPRT2 — Provisionnement d'un VRAI compte utilisateur portail client ─────
#
# Avant NTPRT2 l'accès portail d'un client reposait UNIQUEMENT sur
# ``ComptePortailClient.token_acces`` (jeton opaque dans un lien email). NTPRT2
# fait du compte utilisateur RÉEL le mécanisme PRIMAIRE : un ``CustomUser``
# ``portee=portail_client`` rattaché au client par ``portail_client_id``
# (fondation NTPRT1), qui se connecte par le login JWT STANDARD — jamais un
# second système d'auth. Le ``token_acces`` est CONSERVÉ tel quel (aucun lien
# email existant n'est cassé) mais devient un « magic-link » COMPLÉMENTAIRE.
#
# Décisions de sécurité (volontairement STRICTES) :
#   * Le mot de passe temporaire n'est JAMAIS renvoyé dans la réponse HTTP : il
#     part uniquement par email au client (backend console en local, SendGrid
#     gated en prod — no-op silencieux sans clé). Le compte est créé avec
#     ``must_change_password=True`` (N96) : le client DOIT le changer à sa
#     première session. AUD139 — cette garantie est désormais APPLIQUÉE côté
#     serveur : ``roles.permissions.exiger_mot_de_passe_change`` refuse toute
#     route portail (403, code ``mot_de_passe_a_changer``) tant que le mot de
#     passe temporaire n'est pas remplacé ; seuls ``/auth/me/``,
#     ``/auth/logout/`` et ``/auth/change-password/`` restent joignables.
#   * Idempotent SANS effet de bord : re-provisionner ne réinitialise pas le mot
#     de passe et NE RÉACTIVE JAMAIS un compte désactivé (révoqué). Réactiver
#     silencieusement un accès retiré serait un élargissement d'accès non
#     demandé — la réactivation reste une action admin explicite.
#   * Le compte porte le rôle système « Portail client » (permissions
#     ``portail_*`` uniquement, aucun code interne) : par construction il
#     n'atteint aucun endpoint interne (NTPRT1 + NTPRT5).

#: Longueur du mot de passe temporaire généré (jamais journalisé, jamais rendu).
LONGUEUR_MOT_DE_PASSE_TEMPORAIRE = 16


def _username_portail_disponible(base):
    """Renvoie un ``username`` LIBRE dérivé de ``base``.

    ``CustomUser.username`` est unique GLOBALEMENT (tous tenants confondus) :
    deux sociétés peuvent avoir un client avec le même email. On suffixe donc
    ``-2``, ``-3``… jusqu'à trouver un identifiant libre, sans jamais voler
    celui d'un compte existant.
    """
    from authentication.models import CustomUser

    base = (base or '').strip().lower()[:140] or 'portail-client'
    candidat = base
    suffixe = 1
    while CustomUser.objects.filter(username=candidat).exists():
        suffixe += 1
        candidat = f'{base}-{suffixe}'[:150]
    return candidat


#: PT-05 — la page où le titulaire d'un accès se connecte, par portail.
PAGE_PORTAIL = {'client': '/portail/client', 'partenaire': '/portail/partenaire'}


def adresse_portail(portee_libelle='client', request=None):
    """PT-05 — l'adresse ABSOLUE qui ouvre la connexion du portail (réglage
    ``PUBLIC_BASE_URL``, sinon l'hôte de la requête) ; ``''`` si rien ne la
    donne (jamais un chemin sans hôte dans un e-mail)."""
    from apps.ventes.services import public_url
    adresse = public_url(PAGE_PORTAIL[portee_libelle], request)
    return adresse if adresse.startswith('http') else ''


def _envoyer_identifiants_portail(
        user, mot_de_passe, company, *, portee_libelle='client', adresse=''):
    """Envoie le mot de passe temporaire au destinataire. Best-effort, jamais
    fatal. ``portee_libelle`` (« client »/« partenaire »/…) n'affecte que le
    libellé de l'email — jamais la logique d'accès.

    AMSG58 — rend True SEULEMENT si l'e-mail est réellement parti
    (``is_email_configured`` : clé posée ET backend qui envoie) ; sans envoi
    opérationnel (backend console de la prod) le provisionnement réussit
    quand même mais l'appelant le SAIT (False). On ne renvoie jamais le mot de
    passe à l'appelant HTTP.
    """
    from apps.notifications.services import _is_email_configured
    if not user.email or not _is_email_configured():  # AMSG58 — envoi réel
        return False
    try:
        from django.conf import settings
        from django.core.mail import send_mail

        # NTPRT19 — l'email portail porte la marque du TENANT (nom affiché de
        # ``TenantTheme``, repli ``CompanyProfile`` puis raison sociale) et
        # jamais le branding ERP par défaut.
        from .branding import marque_portail
        societe = (marque_portail(company).get('nom_affichage')
                   or 'votre prestataire')
        adresse = adresse or adresse_portail(portee_libelle)
        from .courriels import corps_identifiants, en_arabe, nom_du_client, sujet_identifiants
        ar = en_arabe(company, user.portail_client_id)
        return bool(send_mail(
            subject=sujet_identifiants(portee_libelle, societe, ar),
            message=corps_identifiants(
                nom_du_client(company, user.portail_client_id), portee_libelle,
                societe, adresse, user.username, mot_de_passe, ar),
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
            recipient_list=[user.email],
            fail_silently=False,
        ))
    except Exception:  # noqa: BLE001 — un email KO ne casse jamais l'accès (D-ENF22-BLE001)
        logger.warning("_envoyer_identifiants_portail : erreur absorbée, repli dégradé", exc_info=True)
        return False


class ProvisionnementSansEmail(Exception):
    """ADOC123 — ouvrir un accès portail exige l'e-mail du destinataire : le
    mot de passe temporaire part par e-mail et le « mot de passe oublié » en
    dépend. Levée AVANT toute création (aucun compte, aucun e-mail)."""


MESSAGE_PROVISIONNEMENT_SANS_EMAIL = (
    "Ajoutez l'adresse e-mail du client avant d'ouvrir son accès portail : "
    "le mot de passe temporaire part par e-mail.")


def provisionner_compte_portail_client(company, client_id, avec_envoi=False, adresse=''):
    """NTPRT2 — Crée (ou relie) le compte utilisateur portail d'un client.

    ADOC123 — un client SANS e-mail lève ``ProvisionnementSansEmail`` avant
    toute création (jamais un compte muet, sans mot de passe récupérable).

    Renvoie ``(user, cree)`` où ``cree`` dit si un ``CustomUser`` a été créé
    par CET appel — AMSG58 : ``avec_envoi=True`` rend ``(user, cree,
    envoye)``, ``envoye`` vrai seulement si l'e-mail des identifiants est
    réellement parti. Le ``ComptePortailClient`` (avec son ``token_acces``)
    est créé au besoin et laissé INTACT s'il existe déjà.

    Le client est résolu via ``apps.crm.selectors`` (jamais un import de
    ``apps.crm.models`` — frontière cross-app CLAUDE.md) et doit appartenir à
    ``company`` : un id d'une autre société renvoie ``(None, False)``, jamais
    un compte croisé.
    """
    import secrets

    from django.db import transaction
    from django.utils.crypto import get_random_string

    from apps.crm.selectors import get_company_client
    from apps.roles.models import Role
    from apps.roles.permissions_registre import (
        PORTAIL_CLIENT_PERMISSIONS,
        ROLE_PORTAIL_CLIENT,
    )
    from authentication.models import CustomUser

    from .models import ComptePortailClient

    def _rendu(user, cree, envoye=False):
        return (user, cree, envoye) if avec_envoi else (user, cree)

    if company is None or not client_id:
        return _rendu(None, False)
    client = get_company_client(company, client_id)
    if client is None:
        return _rendu(None, False)

    with transaction.atomic():
        # Le compte portail (porteur du token magic-link) reste la trace
        # métier ; on ne régénère JAMAIS un token déjà distribué.
        compte, _ = ComptePortailClient.objects.get_or_create(
            company=company,
            client=client,
            defaults={'token_acces': secrets.token_urlsafe(32)},
        )
        # N2 — deux demandes à la fois pour le même client passent l'une après l'autre :
        # la seconde trouve l'accès de la première, sans second compte ni second e-mail.
        ComptePortailClient.objects.select_for_update().get(pk=compte.pk)

        # Idempotence : un compte utilisateur déjà rattaché à CE client dans
        # CETTE société est renvoyé tel quel (ni mot de passe réinitialisé, ni
        # réactivation silencieuse d'un accès révoqué).
        existant = CustomUser.objects.filter(
            company=company,
            portee=CustomUser.PORTEE_PORTAIL_CLIENT,
            portail_client_id=client.id,
        ).first()
        if existant is not None:
            return _rendu(existant, False)

        email = (getattr(client, 'email', '') or '').strip()
        if not email:
            # La transaction annule aussi un ComptePortailClient tout juste
            # créé ci-dessus : rien ne reste en base.
            raise ProvisionnementSansEmail(MESSAGE_PROVISIONNEMENT_SANS_EMAIL)

        role, _ = Role.objects.get_or_create(
            company=company,
            nom=ROLE_PORTAIL_CLIENT,
            defaults={
                'permissions': list(PORTAIL_CLIENT_PERMISSIONS),
                'est_systeme': True,
            },
        )

        mot_de_passe = get_random_string(LONGUEUR_MOT_DE_PASSE_TEMPORAIRE)
        user = CustomUser(
            username=_username_portail_disponible(email or f'client-{client.id}'),
            email=email,
            company=company,
            role=role,
            portee=CustomUser.PORTEE_PORTAIL_CLIENT,
            portail_client_id=client.id,
            must_change_password=True,
            is_staff=False,
            is_superuser=False,
        )
        user.set_password(mot_de_passe)
        user.save()

    return _rendu(user, True, _envoyer_identifiants_portail(
        user, mot_de_passe, company, adresse=adresse))


class RenvoiImpossible(Exception):
    """PT-06 — pas d'accès à renvoyer, ou accès fermé : dit tel quel au bureau."""


def _titulaires_portail_client():
    """Les comptes utilisateur TITULAIRES de l'espace client : ouverts par le
    bureau, jamais un collègue entré par invitation."""
    from authentication.models import CustomUser

    from .models import InvitationPortail
    return CustomUser.objects.filter(
        portee=CustomUser.PORTEE_PORTAIL_CLIENT,
    ).exclude(pk__in=InvitationPortail.objects.filter(
        utilisateur_cree__isnull=False).values('utilisateur_cree')).order_by('id')


def avec_identifiant(comptes):
    """PT-06 — ``comptes`` avec ``identifiant_acces`` : le nom d'utilisateur du
    titulaire, ``None`` tant qu'aucun accès n'est ouvert."""
    from django.db.models import OuterRef, Subquery
    return comptes.annotate(identifiant_acces=Subquery(
        _titulaires_portail_client().filter(
            company_id=OuterRef('company_id'),
            portail_client_id=OuterRef('client_id')).values('username')[:1]))


def renvoyer_identifiants_portail_client(company, client_id, adresse=''):
    """PT-06 — Nouveau mot de passe temporaire, envoyé à l'e-mail ACTUEL de la
    fiche client (une adresse corrigée est le cas courant). Rend ``(user,
    envoye)``. Le mot de passe ne change QUE si le message est parti : sinon le
    client perdrait un accès que personne ne pourrait lui redonner. Jamais
    rendu à l'appelant ; ses séances ouvertes se ferment."""
    from django.db import transaction
    from django.utils.crypto import get_random_string

    from apps.crm.selectors import get_company_client
    from authentication.adresse_courriel import adresse_changee
    from authentication.journal_comptes import COURANT, tracer
    from authentication.selectors import fermer_liens, peut_se_connecter, revoke_user_sessions

    client = get_company_client(company, client_id) if company and client_id else None
    user = None if client is None else _titulaires_portail_client().filter(
        company=company, portail_client_id=client.id).first()
    if user is None:
        raise RenvoiImpossible("Aucun accès n'est ouvert pour ce client.")
    if not user.is_active:
        raise RenvoiImpossible("L'accès de ce client est révoqué : rouvrez-le d'abord.")
    if not peut_se_connecter(user):
        raise RenvoiImpossible("Le dernier jour d'accès de ce client est passé : changez-le d'abord.")
    email = (getattr(client, 'email', '') or '').strip()
    if not email:
        raise RenvoiImpossible(MESSAGE_PROVISIONNEMENT_SANS_EMAIL)
    mot_de_passe = get_random_string(LONGUEUR_MOT_DE_PASSE_TEMPORAIRE)
    with transaction.atomic():
        ancienne, user.email = user.email, email
        user.must_change_password = True
        user.set_password(mot_de_passe)
        user.save(update_fields=['email', 'must_change_password', 'password'])
        envoye = _envoyer_identifiants_portail(user, mot_de_passe, company, adresse=adresse)
        if envoye:
            revoke_user_sessions(user)
            fermer_liens(user)
            adresse_changee(COURANT, user, ancienne)
            tracer(COURANT, user, 'Nouveaux identifiants envoyés', 'réinitialisé', champ='mot_de_passe')
        else:
            transaction.set_rollback(True)
    return user, envoye


def phrase_du_provisionnement(cree, envoye):
    """Le résultat dit au bureau — AMSG58 : « envoyé » seulement si l'e-mail
    est réellement parti."""
    if not cree:
        return 'Un accès portail existe déjà pour ce client.'
    return ('Accès portail créé — mot de passe temporaire envoyé par email.' if envoye
            else 'Accès portail créé — e-mail non opérationnel : identifiants non envoyés.')


# ── NTPRT4 — Provisionnement d'un VRAI compte utilisateur portail partenaire ─
#
# Même mécanique que NTPRT2 ci-dessus, pour ``crm.Partenaire`` (apporteurs/
# sous-revendeurs/installateurs — le modèle vit dans ``apps.crm`` depuis
# ODX13 ; lu ici via son sélecteur ``partenaire_pour_certification``, jamais
# un import de ``apps.crm.models`` — frontière cross-app CLAUDE.md). Le
# ``CustomUser`` ``portee=portail_partenaire`` rattaché par
# ``portail_partenaire_id`` devient le mécanisme d'accès PRIMAIRE, via le
# login JWT standard — jamais un second système d'auth.
# ``Partenaire.token_acces`` (lien ponctuel/legacy) reste intact et inchangé.

def provisionner_compte_partenaire(company, partenaire_id, exiger_email=False,
                                   avec_envoi=False):
    """NTPRT4 — Crée (ou relie) le compte utilisateur portail d'un partenaire.

    ADOC123 — ``exiger_email=True`` lève ``ProvisionnementSansEmail`` avant
    toute création quand le partenaire n'a pas d'e-mail (ADOC124 l'active
    côté vue). Défaut ``False`` : comportement inchangé.

    Renvoie ``(user, cree)`` où ``cree`` dit si un ``CustomUser`` a été créé
    par CET appel — AMSG93 : ``avec_envoi=True`` rend ``(user, cree,
    envoye)``, ``envoye`` vrai seulement si l'e-mail est réellement parti.
    Idempotent SANS effet de bord : un compte déjà rattaché à
    CE partenaire dans CETTE société est renvoyé tel quel (ni mot de passe
    réinitialisé, ni réactivation silencieuse d'un accès révoqué). Le
    partenaire est résolu dans CETTE société uniquement — un id absent ou
    d'une autre société renvoie ``(None, False)``, jamais un compte croisé.
    """
    from django.db import transaction
    from django.utils.crypto import get_random_string

    from apps.crm.selectors import partenaire_pour_certification
    from apps.roles.models import Role
    from apps.roles.permissions_registre import (
        PORTAIL_PARTENAIRE_PERMISSIONS,
        ROLE_PORTAIL_PARTENAIRE,
    )
    from authentication.models import CustomUser

    def _rendu(user, cree, envoye=False):
        return (user, cree, envoye) if avec_envoi else (user, cree)

    if company is None or not partenaire_id:
        return _rendu(None, False)
    partenaire = partenaire_pour_certification(company, partenaire_id)
    if partenaire is None:
        return _rendu(None, False)

    with transaction.atomic():
        existant = CustomUser.objects.filter(
            company=company,
            portee=CustomUser.PORTEE_PORTAIL_PARTENAIRE,
            portail_partenaire_id=partenaire.id,
        ).first()
        if existant is not None:
            return _rendu(existant, False)

        if exiger_email and not (partenaire.email or '').strip():
            raise ProvisionnementSansEmail(
                "Ajoutez l'adresse e-mail du partenaire avant d'ouvrir son "
                "accès portail : le mot de passe temporaire part par e-mail.")

        role, _ = Role.objects.get_or_create(
            company=company,
            nom=ROLE_PORTAIL_PARTENAIRE,
            defaults={
                'permissions': list(PORTAIL_PARTENAIRE_PERMISSIONS),
                'est_systeme': True,
            },
        )

        email = (partenaire.email or '').strip()
        mot_de_passe = get_random_string(LONGUEUR_MOT_DE_PASSE_TEMPORAIRE)
        user = CustomUser(
            username=_username_portail_disponible(
                email or f'partenaire-{partenaire.id}'),
            email=email,
            company=company,
            role=role,
            portee=CustomUser.PORTEE_PORTAIL_PARTENAIRE,
            portail_partenaire_id=partenaire.id,
            must_change_password=True,
            is_staff=False,
            is_superuser=False,
        )
        user.set_password(mot_de_passe)
        user.save()

    return _rendu(user, True, _envoyer_identifiants_portail(
        user, mot_de_passe, company, portee_libelle='partenaire'))


# ── AUD138 — Révocation RÉELLE de l'accès portail d'un client ───────────────
#
# Avant AUD138, « révoquer » un compte portail ne posait que
# ``ComptePortailClient.actif = False``. Or ce drapeau n'était lu QUE par le
# chemin magic-link tokenisé (``compta.selectors.compte_portail_par_token``) :
# le mécanisme d'accès PRIMAIRE depuis NTPRT2 est le ``CustomUser``
# ``portee=portail_client`` + JWT, dont la garde ne le lisait jamais. Un client
# « révoqué » continuait donc de consulter ses devis et ses factures avec le
# jeton déjà émis.
#
# La révocation est désormais UNE action serveur qui, dans une transaction,
# ferme les DEUX portes : le drapeau ``actif`` (magic-link) ET
# ``CustomUser.is_active`` (JWT — SimpleJWT refuse un utilisateur inactif dès
# l'authentification, y compris sur un jeton déjà distribué). La réactivation
# est SYMÉTRIQUE et EXPLICITE : elle n'a lieu que sur cet appel-là, jamais en
# effet de bord d'un re-provisionnement (cf. la politique ci-dessus).


def _basculer_acces_portail_client(company, client_id, *, actif):
    """Pose ``actif`` sur le compte portail ET ``is_active`` sur ses comptes
    utilisateur portail, atomiquement. Renvoie ``(compte, nb_utilisateurs)``.

    ADOC115 — la RÉACTIVATION n'inclut jamais un membre d'équipe dont
    l'invitation a été RÉVOQUÉE par l'admin : rouvrir l'accès du client ne
    ressuscite pas un ex-membre (sa révocation est une décision distincte).
    """
    from django.db import transaction

    from authentication.models import CustomUser
    from authentication.selectors import basculer_acces_comptes

    from . import lien_dossier
    from .models import ComptePortailClient, InvitationPortail

    if company is None or not client_id:
        return None, 0

    with transaction.atomic():
        compte = (
            ComptePortailClient.objects
            .select_for_update()
            .filter(company=company, client_id=client_id)
            .first()
        )
        if compte is not None and compte.actif != actif:
            compte.actif = actif
            compte.save(update_fields=['actif'])
        utilisateurs = CustomUser.objects.filter(
            company=company,
            portee=CustomUser.PORTEE_PORTAIL_CLIENT,
            portail_client_id=client_id,
        )
        if actif:
            utilisateurs = utilisateurs.exclude(
                pk__in=InvitationPortail.objects.filter(
                    company=company,
                    statut=InvitationPortail.Statut.REVOQUEE,
                    utilisateur_cree__isnull=False,
                ).values('utilisateur_cree'))
        # TR-02 — fermer un accès ferme aussi les séances ouvertes et les liens
        # de mot de passe : sans cela, ils se rouvriraient à la réouverture.
        nb = basculer_acces_comptes(
            actif, company=company, pk__in=list(utilisateurs.values_list('pk', flat=True)))
        # VC-10 — « Votre dossier » montre les montants SANS compte : retirer
        # l'accès d'un client le ferme aussi. Rouvrir l'accès n'en recrée aucun.
        # SEC-1 — une invitation en attente ouvrirait un compte tout neuf après la coupure.
        if not actif:
            lien_dossier.fermer(company, client_id)
            InvitationPortail.objects.filter(
                company=company, compte_portail_client__client_id=client_id,
                statut=InvitationPortail.Statut.EN_ATTENTE,
            ).update(statut=InvitationPortail.Statut.REVOQUEE)
    return compte, nb


# ── AUD148 (a) — ``derniere_connexion`` n'était écrite par AUCUN code ───────
#
# La colonne existe (``portail/models.py``), l'écran ERP l'affiche, et grep sur
# ``backend/django_core`` ne rendait que le modèle et le serializer en lecture
# seule : ni le chemin tokenisé ni le login JWT ne la posaient. La colonne
# d'audit d'accès était donc vide le jour où l'on cherche qui a consulté quoi —
# alors que le patron existe déjà dans le dépôt (``education/public_views.py``
# met bien à jour SON équivalent).
#
# On écrit au plus une fois par PÉRIODE : une écriture par requête portail
# transformerait chaque GET en UPDATE (et « dernière connexion » n'a pas besoin
# d'une précision à la seconde).

#: Granularité de l'horodatage de connexion portail.
PERIODE_HORODATAGE_CONNEXION = 3600  # secondes


def enregistrer_connexion_portail(compte_id, derniere_connexion=None,
                                  maintenant=None):
    """AUD148 — Horodate ``derniere_connexion``, au plus une fois par période.

    ``compte_id`` / ``derniere_connexion`` viennent d'une lecture DÉJÀ faite
    par l'appelant (``selectors.etat_compte_portail_client``, ou le compte
    résolu par token) : cette fonction n'ajoute JAMAIS de SELECT, seulement un
    UPDATE ciblé quand il est utile. Renvoie l'horodatage posé, ou ``None``.
    """
    from datetime import timedelta

    from django.utils import timezone

    from .models import ComptePortailClient

    if not compte_id:
        return None
    maintenant = maintenant or timezone.now()
    if derniere_connexion is not None and (
            maintenant - derniere_connexion
            < timedelta(seconds=PERIODE_HORODATAGE_CONNEXION)):
        return None
    (ComptePortailClient.objects
     .filter(pk=compte_id)
     .update(derniere_connexion=maintenant))
    return maintenant


def revoquer_acces_client(company, client_id):
    """AUD138 — Ferme l'accès portail d'un client : magic-link ET compte JWT."""
    return _basculer_acces_portail_client(company, client_id, actif=False)


def effacer_identites_portail(company, client_id):
    """SEC-8 (loi 09-08) — e-mail, identifiant, nom, téléphone et adresse des comptes portail
    d'un client effacé, et e-mail de ses invitations. Les lignes restent (qui, quand, quel rôle)."""
    from authentication.models import CustomUser

    from .models import InvitationPortail
    for pk in CustomUser.objects.filter(
            company=company, portee=CustomUser.PORTEE_PORTAIL_CLIENT,
            portail_client_id=client_id).values_list('pk', flat=True):
        CustomUser.objects.filter(pk=pk).update(
            username=f'portail-efface-{pk}', email='', first_name='', last_name='',
            phone_number=None, address=None, avatar_key='')
    InvitationPortail.objects.filter(
        company=company, compte_portail_client__client_id=client_id).update(email='')


def reactiver_acces_client(company, client_id):
    """AUD138 — Rouvre l'accès portail d'un client (action ADMIN explicite).

    Symétrique de ``revoquer_acces_client`` : c'est le SEUL chemin qui
    réactive un accès retiré — jamais un re-provisionnement silencieux.
    """
    return _basculer_acces_portail_client(company, client_id, actif=True)


# ── CHT10 — Publier un jalon de chantier au portail client ──────────────────
#
# Avant CHT10, AUCUNE fonction d'écriture propre n'existait pour publier un
# jalon de chantier : seul le ModelViewSet CRUD legacy
# (``JalonChantierPortailViewSet`` + son action ``marquer_atteint``, alors
# dans compta.views) écrivait ``JalonChantierPortail``. ``upsert_jalon_
# chantier`` est le SEUL point d'entrée cross-app — ``installations`` n'importe
# jamais ``apps.portail.models`` (contrat d'import CI).

def upsert_jalon_chantier(company, chantier_id, cle_phase, libelle,
                          atteint=False, date_jalon=None):
    """CHT10 — Publie (crée ou met à jour) UN jalon de chantier au portail.

    Idempotent par ``(company, chantier_id, cle_phase)`` : la même phase
    republiée met simplement à jour la ligne existante, jamais une nouvelle.
    Jamais de suppression. ``cle_phase`` vide/None est un no-op (aucune clé
    stable pour discriminer une phase) — renvoie ``None``.
    """
    from .models import JalonChantierPortail

    if not company or not chantier_id or not cle_phase:
        return None
    defaults = {'libelle': libelle, 'atteint': bool(atteint)}
    if date_jalon is not None:
        defaults['date_jalon'] = date_jalon
    jalon, _created = JalonChantierPortail.objects.update_or_create(
        company=company, chantier_id=chantier_id, cle_phase=cle_phase,
        defaults=defaults)
    return jalon


# ── NTPRT6 — Invitation & gestion de l'équipe du portail client ─────────────
#
# L'admin client du portail (le PREMIER compte provisionné, NTPRT2 — aucune
# ``InvitationPortail`` ne le concerne) invite des collègues depuis
# ``/portail/client/equipe`` avec un rôle ``lecture`` ou ``ecriture``. Seul
# l'admin peut inviter (garde côté vue : un compte lié à une invitation
# n'est jamais admin). L'invité reçoit un email avec un lien tokenisé, pose
# SON PROPRE mot de passe (jamais un mot de passe temporaire généré ici —
# à la différence de NTPRT2/4, c'est l'invité qui le choisit à l'acceptation)
# et devient un 2ᵉ ``CustomUser`` ``portee=portail_client`` lié au MÊME
# ``client_id`` que l'admin.

#: Durée de validité d'une invitation avant expiration.
DUREE_VALIDITE_INVITATION = timedelta(days=7)


def _envoyer_invitation_portail(invitation, company, base_url=None):
    """Envoie le lien d'invitation à l'email invité. Best-effort, jamais
    fatal — sans email envoyé, l'admin peut toujours transmettre le lien
    autrement (le token reste valable jusqu'à expiration).

    ADOC116 — le lien est construit sur l'hôte ERP de la REQUÊTE
    (``base_url``, patron WIR216 ``request.build_absolute_uri``), jamais sur
    ``SITE_URL`` : le site public n'a aucune page portail. Sans base
    explicite (usage programmatique), AUCUN e-mail n'est envoyé plutôt
    qu'un lien vers un autre hôte.
    """
    from apps.notifications.services import _is_email_configured
    base = (base_url or '').strip().rstrip('/')
    if not base or not _is_email_configured():  # AMSG58 — envoi réel seul
        return False
    try:
        from django.conf import settings
        from django.core.mail import send_mail

        from .branding import marque_portail
        from .courriels import corps_invitation, en_arabe, nom_du_client, sujet_invitation
        ar = en_arabe(company, invitation.compte_portail_client.client_id)
        societe = (marque_portail(company).get('nom_affichage')
                   or 'votre prestataire')
        lien = (f'{base}/portail/invitation/accepter'
                f'#token={invitation.token_invitation}')  # SEC-2 : jamais envoyé au serveur ni journalisé
        return bool(send_mail(
            subject=sujet_invitation(societe, ar),
            message=corps_invitation(
                nom_du_client(company, invitation.compte_portail_client.client_id),
                societe, lien, f'{base}{PAGE_PORTAIL["client"]}', invitation.expire_le, ar),
            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
            recipient_list=[invitation.email],
            fail_silently=False,
        ))
    except Exception:  # noqa: BLE001 — un email KO ne casse jamais l'invitation (D-ENF22-BLE001)
        logger.warning("_envoyer_invitation_portail : erreur absorbée, repli dégradé", exc_info=True)
        return False


def renvoyer_invitation_portail(invitation, base_url=None):
    """Nouvelle échéance (comme à la création) puis même e-mail ; ``True`` s'il est parti."""
    invitation.expire_le = timezone.now() + DUREE_VALIDITE_INVITATION
    invitation.save(update_fields=['expire_le'])
    return _envoyer_invitation_portail(invitation, invitation.company, base_url=base_url)


def inviter_membre_portail(company, client_id, email, role, base_url=None):
    """NTPRT6 — Crée une invitation « équipe portail » et l'envoie par email.

    ``client_id`` doit correspondre à un ``ComptePortailClient`` déjà
    provisionné (NTPRT2) de CETTE société — sinon ``None`` (jamais
    d'invitation flottante sans compte cible). ``role`` invalide retombe sur
    ``lecture`` (le choix le moins permissif — jamais un défaut permissif
    silencieux).

    ADOC116 — ``base_url`` : racine de l'hôte ERP de la requête (construite
    par la vue) où pointe le lien de l'e-mail ; absente ⇒ invitation créée,
    aucun e-mail.
    """
    import secrets

    from django.utils import timezone

    from .models import ComptePortailClient, InvitationPortail

    if company is None or not client_id or not (email or '').strip():
        return None
    compte = ComptePortailClient.objects.filter(
        company=company, client_id=client_id).first()
    if compte is None:
        return None
    if role not in InvitationPortail.Role.values:
        role = InvitationPortail.Role.LECTURE

    invitation = InvitationPortail.objects.create(
        company=company,
        compte_portail_client=compte,
        email=email.strip().lower(),
        role=role,
        token_invitation=secrets.token_urlsafe(32),
        expire_le=timezone.now() + DUREE_VALIDITE_INVITATION,
    )
    # AMSG92 — le résultat d'envoi voyage sur l'objet (non persisté).
    invitation.email_envoye = bool(_envoyer_invitation_portail(
        invitation, company, base_url=base_url))
    return invitation


class MotDePasseInvitationRefuse(Exception):
    """ADOC122 — le mot de passe choisi à l'acceptation d'une invitation est
    refusé par la politique (``validate_new_password``). ``messages`` porte
    les raisons, rendues telles quelles par la vue publique (400)."""

    def __init__(self, messages):
        super().__init__('; '.join(messages))
        self.messages = list(messages)


def _invitation_vivante(token):
    """SEC-1 — l'invitation de ce jeton si elle ouvre encore quelque chose : en attente,
    non expirée, et l'accès du client qui invite toujours ouvert."""
    from .models import InvitationPortail

    if not token:
        return None
    invitation = InvitationPortail.objects.filter(
        token_invitation=token, statut=InvitationPortail.Statut.EN_ATTENTE,
        company__actif=True, compte_portail_client__actif=True,
        compte_portail_client__client__is_anonymized=False,
    ).select_related('company', 'compte_portail_client').first()
    return None if invitation is None or invitation.expiree else invitation


def accepter_invitation_portail(token, mot_de_passe, valider_mot_de_passe=None):
    """NTPRT6 — L'invité pose son mot de passe et devient un VRAI compte.

    ADOC122 — ``valider_mot_de_passe(mot_de_passe, company, user)`` (la vue
    publique passe ``authentication.password_policy.validate_new_password``,
    la même politique que les autres entrées de mot de passe neuf) est
    appelé AVANT toute création, avec la société de l'invitation et un
    utilisateur PROVISOIRE : une liste d'erreurs non vide ⇒
    ``MotDePasseInvitationRefuse`` levée, aucun compte créé, invitation
    toujours en attente. Injecté (et non importé ici) : ``password_policy``
    importe ``apps.audit``, et ce module est importé par des tests ventes —
    contrat import-linter « ventes n'importe pas audit ».

    Refuse (renvoie ``None``) un token inconnu, déjà accepté, révoqué, ou
    expiré — une invitation expirée reste visible (trace), mais n'ouvre plus
    jamais d'accès. Idempotent SANS double compte : un second appel sur une
    invitation déjà acceptée est un no-op (renvoie ``None``, le compte
    existant n'est jamais retouché).
    """
    from django.db import transaction
    from django.utils import timezone

    from apps.roles.models import Role
    from apps.roles.permissions_registre import (
        PORTAIL_CLIENT_PERMISSIONS,
        ROLE_PORTAIL_CLIENT,
    )
    from authentication.models import CustomUser

    from .models import InvitationPortail

    if not token or not (mot_de_passe or '').strip():
        return None
    invitation = _invitation_vivante(token)
    if invitation is None:
        return None

    # ADOC122 — validation AVANT création, avec la société de l'invitation et
    # un utilisateur PROVISOIRE (non sauvegardé) pour la règle de similarité.
    if valider_mot_de_passe is not None:
        provisoire = CustomUser(
            username=invitation.email or f'invite-{invitation.id}',
            email=invitation.email)
        erreurs = valider_mot_de_passe(
            mot_de_passe, invitation.company, user=provisoire)
        if erreurs:
            raise MotDePasseInvitationRefuse(erreurs)

    with transaction.atomic():
        # SEC-3 — relue sous verrou : un second envoi, ou une coupure pendant la
        # saisie, rend le refus unique et ne crée rien.
        InvitationPortail.objects.select_for_update().filter(pk=invitation.pk).values('pk').first()
        invitation = _invitation_vivante(token)
        if invitation is None:
            return None
        compte = invitation.compte_portail_client
        role, _ = Role.objects.get_or_create(
            company=invitation.company,
            nom=ROLE_PORTAIL_CLIENT,
            defaults={
                'permissions': list(PORTAIL_CLIENT_PERMISSIONS),
                'est_systeme': True,
            },
        )
        user = CustomUser(
            username=_username_portail_disponible(
                invitation.email or f'invite-{invitation.id}'),
            email=invitation.email,
            company=invitation.company,
            role=role,
            portee=CustomUser.PORTEE_PORTAIL_CLIENT,
            portail_client_id=compte.client_id,
            # C'est l'invité qui choisit son mot de passe MAINTENANT — pas de
            # mot de passe temporaire à changer (à la différence de NTPRT2).
            must_change_password=False,
            is_staff=False,
            is_superuser=False,
        )
        user.set_password(mot_de_passe)
        # Un mot de passe trop court/faible reste de la responsabilité du
        # formulaire appelant (mêmes règles que le changement de mot de passe
        # standard) — on ne réinvente pas ici une 2ᵉ politique de complexité.
        user.save()

        invitation.utilisateur_cree = user
        invitation.statut = InvitationPortail.Statut.ACCEPTEE
        invitation.date_acceptation = timezone.now()
        invitation.save(update_fields=[
            'utilisateur_cree', 'statut', 'date_acceptation'])

    return user


def invitation_ouverte(token):
    """PT-09 — ce que la page d'invitation montre AVANT toute saisie : la marque
    de la société et la langue du compte qui invite, ou ``None`` pour tout lien
    mort (inconnu, expiré, utilisé, révoqué — jamais distingués). Ni e-mail, ni
    nom, ni rôle ; rien n'est écrit."""
    from .branding import marque_portail
    from .models import PreferencePortail

    invitation = _invitation_vivante(token)
    if invitation is None:
        return None
    langue = PreferencePortail.objects.filter(
        company=invitation.company,
        utilisateur__in=_titulaires_portail_client().filter(
            portail_client_id=invitation.compte_portail_client.client_id),
    ).values_list('langue', flat=True).first()
    return {'marque': marque_portail(invitation.company), 'langue': langue or 'fr'}


def revoquer_invitation_portail(company, invitation_id):
    """NTPRT6 — Révoque une invitation. Si déjà acceptée, ferme AUSSI l'accès
    du compte utilisateur créé (même garantie que ``revoquer_acces_client`` :
    une révocation ferme réellement la porte JWT, jamais un simple drapeau
    métier non lu par l'auth). Ses séances ouvertes sont closes dans le même
    geste : une réactivation du compte n'en rouvre aucune."""
    from django.db import transaction

    from authentication.selectors import basculer_acces_comptes

    from .models import InvitationPortail

    if company is None or not invitation_id:
        return None
    with transaction.atomic():
        invitation = (InvitationPortail.objects
                      .select_for_update()
                      .filter(company=company, pk=invitation_id)
                      .first())
        if invitation is None:
            return None
        invitation.statut = InvitationPortail.Statut.REVOQUEE
        invitation.save(update_fields=['statut'])
        if invitation.utilisateur_cree_id:
            basculer_acces_comptes(False, company=company, pk=invitation.utilisateur_cree_id)
    return invitation


def role_portail_client(user):
    """NTPRT6 — Rôle « équipe portail » (lecture/écriture) du compte connecté.

    Le compte ADMIN (premier provisionné par NTPRT2 — AUCUNE
    ``InvitationPortail`` ne le concerne) a toujours accès plein : renvoie
    ``ECRITURE``. Un compte créé par acceptation d'une invitation porte le
    rôle choisi par l'admin à l'invitation, gelé au moment de l'acceptation.

    ADOC115 — un compte lié à une invitation qui n'est PAS (ou plus)
    acceptée (révoquée, notamment) vaut ``LECTURE`` : seul un compte SANS
    aucune invitation est l'admin. Avant, ce cas retombait sur ``ECRITURE``.
    """
    from .models import InvitationPortail

    invitations = InvitationPortail.objects.filter(utilisateur_cree=user)
    acceptee = invitations.filter(
        statut=InvitationPortail.Statut.ACCEPTEE).first()
    if acceptee is not None:
        return acceptee.role
    if invitations.exists():
        return InvitationPortail.Role.LECTURE
    return InvitationPortail.Role.ECRITURE


def peut_ecrire_portail_client(user):
    """NTPRT6 — Faux pour un membre d'équipe en rôle ``lecture`` SEULEMENT.

    Critère d'acceptation : un compte « lecture » ne peut ni accepter un
    devis, ni ouvrir un ticket SAV — seulement consulter. L'admin et un
    membre ``ecriture`` gardent exactement le comportement d'aujourd'hui.
    """
    from .models import InvitationPortail
    return role_portail_client(user) != InvitationPortail.Role.LECTURE


def est_admin_portail_client(user):
    """NTPRT6 — Seul l'admin (compte SANS invitation, premier provisionné par
    NTPRT2) peut inviter/révoquer des collègues. Un membre d'équipe, même en
    rôle ``ecriture``, ne gère jamais l'équipe lui-même."""
    from .models import InvitationPortail
    return not InvitationPortail.objects.filter(utilisateur_cree=user).exists()


def notifier_demande_client(company, client_id, titre, detail, onglet=None, lien=None):
    """ASOC46 — prévient l'interne (type ``portail_demande_client``, routage
    par défaut) d'un geste du client sur le portail. BEST-EFFORT : un échec de
    notification ne fait jamais échouer le geste, déjà enregistré. NT-10 —
    ``onglet`` : celui de l'écran d'administration qui porte la demande ;
    ``lien`` : la fiche elle-même, quand la demande vit ailleurs (une facture)."""
    try:
        from apps.crm.selectors import client_label
        from apps.notifications.services import notify_many, resolve_recipients

        nom = client_label(company, client_id) or 'Un client'
        notify_many(
            resolve_recipients(company, 'portail_demande_client'),
            'portail_demande_client', f'{nom} : {titre}', body=detail,
            link=lien or f'/portail/administration?onglet={onglet}', company=company)
    except Exception:  # noqa: BLE001 — best-effort, ne casse jamais (D-ENF22-BLE001)
        logger.warning('ASOC46 : notification portail échouée (client %s)',
                       client_id, exc_info=True)
