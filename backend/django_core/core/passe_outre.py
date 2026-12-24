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
from core import audit_registry
from core.conflit_etat import ConflitEtat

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
#: Champ du corps où l'écran écrit le motif du passe-outre, et clé du 409 qui
#: le demande (l'intercepteur commun rejoue alors la requête avec le motif).
CHAMP_MOTIF = 'motif_passe_outre'
CLE_MOTIF_REQUIS = 'motif_requis'
RAISON_MOTIF = (
    "Passe-outre refusé : écrivez le motif de ce passe-outre. Il sera inscrit "
    "au journal d'activité avec votre nom.")


def est_directeur(user):
    """Le compte porte-t-il l'autorité « Directeur » ?

    UNIQUE source de la règle (APOD10 : ``installations.services``, la
    configuration des étapes et le dossier contractuel la lisent ici) :
    superuser toujours ; rôle fin → il porte ``journal_activite_voir``, le
    droit réservé au Directeur ; compte hérité sans rôle fin → palier
    administrateur (le propriétaire)."""
    if not (user and getattr(user, 'is_authenticated', False)):
        return False
    if getattr(user, 'is_superuser', False):
        return True
    if getattr(user, 'role_id', None):
        return 'journal_activite_voir' in (user.role.permissions or [])
    return bool(getattr(user, 'is_admin_role', False))


def _requete(request=None):
    return request if request is not None else audit_registry.current_request()


def _utilisateur(request=None, user=None):
    if user is not None:
        return user
    return getattr(_requete(request), 'user', None)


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


def exiger_motif(request=None, user=None, effet=None, champ=None):
    """Le motif écrit du passe-outre, ou le 409 qui le demande.

    Tout passe-outre d'un gel se MOTIVE (décision du 24/12/2026) : sans motif
    non vide, le Directeur reçoit un 409 marqué qui porte ``motif_requis`` (le
    champ à remplir) ; l'écran y répond par le motif écrit dans le dialogue,
    sans seconde question. ``champ`` : range la phrase sous une clé de champ
    (``statut``…) quand les refus voisins le font."""
    motif = motif_ecrit(request)
    if not motif:
        corps = {champ: [RAISON_MOTIF]} if champ else {'detail': RAISON_MOTIF}
        raise ConflitEtat({**marquer(corps, request, user, effet),
                           CLE_MOTIF_REQUIS: CHAMP_MOTIF})
    return motif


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
    des valeurs. Jamais bloquant (le journal est écrit au mieux)."""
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
    ``motif`` : le motif écrit par le Directeur, inscrit par ``tracer`` dans
    la même forme que partout (« … — motif : … »)."""
    if not accorde(request, user):
        raise refus(corps, request, user, code, effet)
    tracer(objet, geste, request=request, user=user,
           action=action, changes=changes, motif=motif)
    return True


def franchir_motive(corps, *, request=None, user=None, objet=None, geste='',
                    action='update', changes=None, code=None, effet=None,
                    champ=None):
    """``franchir`` pour un passe-outre MOTIVÉ — la seule fonction que lisent
    les gels du chantier (champs gelés, suppression, réouverture, annulation).

    Passe-outre non accordé : le 409 de ``corps``, marqué pour un Directeur.
    Accordé sans motif écrit : le 409 ``motif_requis`` (``exiger_motif``).
    Accordé et motivé : UNE ligne au journal, « … — motif : … », et rend le
    motif."""
    if not accorde(request, user):
        raise refus(corps, request, user, code, effet)
    motif = exiger_motif(request, user, effet, champ)
    tracer(objet, geste, request=request, user=user,
           action=action, changes=changes, motif=motif)
    return motif
