"""Passe-outre du directeur — règle fondateur du 03/12/2026.

Reda, 03/12/2026 : « i have had enough of you fixing things that cannot
change, for commercials that is good, but not for director. I want to be able
to do everything, and even suppress a bill. »

Un gel PAR STATUT (devis accepté, facture émise, acte signé, chantier
clôturé…) reste la règle de l'équipe. Pour le Directeur ce n'est jamais une
impasse : le refus lui revient marqué ``passe_outre: "directeur"``, l'écran
lui propose « Passer outre » et rejoue la même requête avec l'en-tête
``X-Taqinor-Passe-Outre: directeur`` ; le geste passe alors, et laisse une
ligne au journal d'activité.

Ce module est l'UNIQUE source de cette règle. Une garde de gel s'écrit ::

    from core import passe_outre

    if facture.statut != Facture.Statut.BROUILLON:
        passe_outre.franchir(
            {'detail': 'Seule une facture brouillon peut être supprimée.'},
            request=self.request, objet=facture,
            geste="Suppression d'une facture émise")

``franchir`` lève le 409 habituel (``ConflitEtat``) tant que le passe-outre
n'est pas à la fois DEMANDÉ (l'en-tête) et PERMIS (un Directeur) ; sinon il
écrit la ligne de journal et rend la main. Une couche service, qui n'a pas la
requête, reçoit de sa vue le booléen ``accorde(request)`` et appelle
``tracer`` elle-même.

Sans l'en-tête, rien ne change pour personne, Directeur compris : le gel reste
le comportement par défaut, le passe-outre est un geste voulu.

Ce qui ne se passe JAMAIS outre, parce que ce ne sont pas des gels par statut :
le cloisonnement par société, les droits de lecture, la vérité d'un document
(montants d'un acte, paiement supposé) et l'unicité d'un numéro légal.
"""
import logging

from core import audit_registry
from core.conflit_etat import ConflitEtat

logger = logging.getLogger(__name__)

#: APOD1 (D-APOD-1) — le droit qui FAIT le Directeur ; lui seul l'octroie.
#: « Voir le journal » n'est qu'un droit de lecture.
CODE_DROIT = 'passe_outre_directeur'
#: En-tête que l'écran pose quand le Directeur a confirmé « Passer outre ».
ENTETE = 'X-Taqinor-Passe-Outre'
#: Sa seule valeur reconnue — et la valeur de la clé ``passe_outre`` du refus.
VALEUR = 'directeur'
#: Clé ajoutée au corps d'un refus qu'un Directeur peut passer outre.
CLE = 'passe_outre'
#: Clé de la CONSÉQUENCE annoncée au Directeur avant son oui (« le contrat
#: sera réémis en version 3 », « ses 2 paiements seront supprimés avec elle »).
CLE_EFFET = 'passe_outre_effet'
#: Début de la ligne écrite au journal d'activité.
PREFIXE_JOURNAL = 'Passe-outre du directeur'
#: Refus dit à qui touche au droit de passe-outre d'un rôle sans être Directeur.
REFUS_OCTROI = 'Seul le Directeur octroie le passe-outre.'
#: Refus dit à qui donne un rôle portant ce droit sans être Directeur.
REFUS_ATTRIBUTION = 'Seul un Directeur peut donner le rôle « Directeur ».'
CODE_ATTRIBUTION = 'role_directeur'
#: Nom du rôle livré avec l'application, réservé même sans le droit ci-dessus.
NOM_ROLE = 'Directeur'
#: Refus dit à qui modifie ou supprime un rôle réservé sans être Directeur.
REFUS_ROLE_RESERVE = (
    'Ce rôle porte les pouvoirs du Directeur : seul un Directeur le modifie ou '
    'le supprime. Vous pouvez le lire.')
#: Champ du corps où l'écran peut écrire le motif du passe-outre. Le motif est
#: TRACÉ quand il est écrit, JAMAIS exigé ici (décision de l'orchestrateur du
#: 24/12/2026 : aucune décision du fondateur ne l'impose à ces gels).
CHAMP_MOTIF = 'motif_passe_outre'


def est_directeur(user):
    """Le compte porte-t-il l'autorité « Directeur » ?

    UNIQUE source de la règle (APOD10 : ``installations.services``, la
    configuration des étapes et le dossier contractuel la lisent ici) :
    superuser toujours ; rôle fin → il porte ``passe_outre_directeur``, que
    seul un Directeur octroie (APOD1) ; compte hérité sans rôle fin → palier
    administrateur (le propriétaire). Jamais un compte client, fournisseur
    ou partenaire, même si un rôle du bureau est posé dessus."""
    if not (user and getattr(user, 'is_authenticated', False)):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if getattr(user, 'est_externe', False):
        return False
    if getattr(user, 'role_id', None):
        return CODE_DROIT in (user.role.permissions or [])
    return bool(getattr(user, 'is_admin_role', False))


def octroi_refuse(user, avant, apres):
    """Ce compte touche-t-il, sans être Directeur, aux droits d'un rôle qui porte
    le passe-outre (ou va le porter) ? Des droits renvoyés tels quels passent.
    ``user`` absent = appel interne, permis."""
    avant, apres = set(avant or []), set(apres or [])
    return (CODE_DROIT in avant | apres and avant != apres
            and user is not None and not est_directeur(user))


def role_reserve(user, role):
    """Décision du 02/01/2027 — le rôle « Directeur » et tout rôle qui porte le
    passe-outre (copies comprises) ne se modifient ni ne se suppriment que par
    un Directeur ; les autres le lisent."""
    return (role.nom == NOM_ROLE or CODE_DROIT in (role.permissions or [])) \
        and not est_directeur(user)


def exiger_ecriture_role(user, role):
    """403 ``role_directeur`` quand ``role_reserve``."""
    if role_reserve(user, role):
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied(
            {'detail': REFUS_ROLE_RESERVE, 'code': CODE_ATTRIBUTION})


def attribution_refusee(user, role, role_id_avant=None):
    """D-CHL5-71 — donner à un compte (ou à une fonction) un rôle qui porte le
    passe-outre appartient au Directeur. Le rôle déjà porté (``role_id_avant``)
    n'est pas donné. Sans auteur connu (annuaire externe), c'est refusé."""
    return (role is not None and CODE_DROIT in (role.permissions or [])
            and role.pk != role_id_avant and not est_directeur(user))


def exiger_attribution(user, role, role_id_avant=None):
    """403 ``role_directeur`` quand ``attribution_refusee``."""
    if attribution_refusee(user, role, role_id_avant):
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied(
            {'detail': REFUS_ATTRIBUTION, 'code': CODE_ATTRIBUTION})


def _requete(request=None):
    return request if request is not None else audit_registry.current_request()


def _utilisateur(request=None, user=None):
    if user is not None:
        return user
    return getattr(_requete(request), 'user', None)


def memoriser_requete(request):
    """Rend le corps lu par la vue (JSON) lisible à une trace écrite dans un
    service qui ne reçoit pas la requête : le motif n'est jamais perdu en
    route. ``accorde(request)`` le fait déjà pour qui l'appelle."""
    brut = getattr(request, '_request', None)
    if brut is not None:
        brut.requete_drf = request


def demande(request=None):
    """La requête porte-t-elle l'en-tête de passe-outre ? Ne dit rien du
    droit de celui qui l'envoie."""
    requete = _requete(request)
    if requete is None:
        return False
    entetes = getattr(requete, 'headers', None)
    valeur = entetes.get(ENTETE) if entetes is not None else None
    return (valeur or '').strip().lower() == VALEUR


def accorde(request=None, user=None):
    """Vrai quand le passe-outre est DEMANDÉ (en-tête) par un DIRECTEUR.

    ``request`` : la requête de la vue ; à défaut, celle que le middleware du
    journal a posée pour ce fil. ``user`` : à défaut, celui de la requête."""
    requete = _requete(request)
    memoriser_requete(requete)
    return demande(requete) and est_directeur(_utilisateur(requete, user))


def motif_ecrit(request=None):
    """Le motif que le Directeur a écrit dans le dialogue (corps de la
    requête, ``motif_passe_outre``), nettoyé ; vide s'il n'y en a pas."""
    requete = _requete(request)
    requete = getattr(requete, 'requete_drf', requete)
    corps = getattr(requete, 'data', None)
    if not hasattr(corps, 'get'):
        return ''
    valeur = corps.get(CHAMP_MOTIF)
    return valeur.strip() if isinstance(valeur, str) else ''


def _motif_a_tracer(request=None):
    """``motif_ecrit`` pour ``tracer`` : le geste est déjà fait, un corps
    illisible ne l'annule pas et se dit au journal technique."""
    from rest_framework.exceptions import APIException
    try:
        return motif_ecrit(request)
    except APIException:
        logger.warning('passe-outre : motif illisible, non tracé',
                       exc_info=True)
        return ''


def marquer(corps, request=None, user=None, effet=None):
    """Le corps d'un refus de gel, marqué ``passe_outre: "directeur"`` quand
    celui qui le reçoit est Directeur — c'est ce que l'écran lit pour lui
    proposer « Passer outre ». Inchangé pour tout autre compte.

    ``effet`` : la conséquence du passe-outre, en une phrase française, relue
    dans le dialogue après la phrase du refus (``passe_outre_effet``). La
    phrase du refus, elle, reste celle de l'équipe : on n'y écrit jamais ce
    que seul le Directeur peut faire."""
    if not isinstance(corps, dict):
        corps = {'detail': corps}
    if est_directeur(_utilisateur(request, user)):
        corps = {**corps, CLE: VALEUR}
        if effet:
            corps[CLE_EFFET] = str(effet)
    return corps


def refus(corps, request=None, user=None, code=None, effet=None):
    """Le ``ConflitEtat`` (409) d'un gel par statut, marqué pour un Directeur."""
    return ConflitEtat(marquer(corps, request, user, effet), code)


def tracer(objet, geste, *, request=None, user=None,
           action='update', changes=None, motif=None):
    """Une ligne au journal d'activité : qui a passé outre quoi, sur quel
    objet. ``changes`` : ``[{"field", "old", "new"}]`` quand le geste modifie
    des valeurs. Jamais bloquant (le journal est écrit au mieux).

    ``motif`` : à défaut, celui que le Directeur a écrit dans le dialogue
    (``motif_ecrit``) — écrit, il est inscrit QUEL QUE SOIT le geste, sans que
    chaque appelant ait à y penser."""
    motif = motif or _motif_a_tracer(request)
    acteur = _utilisateur(request, user)
    # Sans acteur connu ici, le journal le résout lui-même depuis la requête.
    qui = {} if acteur is None else {'user': acteur}
    audit_registry.record(
        action, instance=objet,
        detail=(f'{PREFIXE_JOURNAL} : {geste}'.strip()
                + (f' — motif : {motif}' if motif else '')),
        changes=changes, **qui)


def franchir(corps, *, request=None, user=None, objet=None, geste='',
             action='update', changes=None, code=None, effet=None,
             motif=None):
    """À appeler là où un GEL PAR STATUT refuse.

    Passe-outre accordé → écrit la ligne de journal et rend ``True`` : la
    garde laisse passer. Sinon lève le 409 ``ConflitEtat`` de ``corps``,
    marqué pour un Directeur (avec ``effet``, la conséquence annoncée).
    ``motif`` : le motif du Directeur ; à défaut, ``tracer`` lit celui qu'il a
    écrit dans le dialogue et l'inscrit dans la même forme que partout
    (« … — motif : … ») ; jamais exigé : sans motif, le passe-outre passe et la ligne n'en porte pas."""
    if not accorde(request, user):
        raise refus(corps, request, user, code, effet)
    tracer(objet, geste, request=request, user=user, action=action,
           changes=changes, motif=motif)
    return True
