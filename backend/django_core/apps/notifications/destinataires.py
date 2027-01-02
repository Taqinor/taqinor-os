"""Qui reçoit une notification, et qui n'en reçoit pas (NT-04 et suivantes).

NT-04 : personne n'est prévenu de son propre geste. L'auteur est le compte de
la requête en cours (``core.audit_registry.current_user``) ; hors requête
(tâche planifiée, page publique du client) il n'y en a pas, rien ne change.
"""
from authentication.selectors import peut_se_connecter

from .types_evenements import EventType

#: NT-04 — valeur par défaut de ``notify(auteur=…)`` : l'auteur est lu dans la
#: requête. Un appelant qui rejoue un envoi plus tard donne l'auteur d'alors.
AUTEUR_COURANT = object()

#: NT-04 — ce qui s'adresse à l'auteur LUI-MÊME. Soit la réponse à sa demande
#: (son export est prêt, son rappel sonne), soit un état qu'il ne connaît pas
#: et que son geste n'a fait que révéler (stock bas, sécurité de son compte).
POUR_L_AUTEUR_AUSSI = frozenset({
    EventType.SECURITY_ALERT, EventType.SECURITY_CHANGE,
    EventType.DIGEST, EventType.SNOOZE_REVEIL,
    EventType.EXPORT_REVERSIBILITE_PRET, EventType.TRAVAIL_DE_FOND_ECHOUE,
    EventType.USAGE_QUOTA_SEUIL_FRANCHI, EventType.COHERENCE_VIOLATION,
    EventType.IDEA_RECEIVED,
    EventType.TACHES_PLAN_DU_JOUR, EventType.TACHES_BILAN_SOIR,
    EventType.TACHES_RELANCE, EventType.TACHES_RAPPEL,
    EventType.STOCK_LOW, EventType.STOCK_EXPIRATION_SOON, EventType.BCF_LATE,
    # Une échéance ou une facture à faire reste à faire, qui que soit l'auteur.
    EventType.TRANCHE_A_FACTURER, EventType.OUTILLAGE_CALIBRATION_PROCHE,
    EventType.VISITEUR_APPAREIL_PARTAGE,
    EventType.VISITEUR_CONCURRENT_SUSPECTE,
    EventType.MONITORING_SOUS_PERFORMANCE,
    EventType.ADMIN_ALERTE, EventType.REGLAGES_INFO,
})


def pk_auteur(auteur):
    if auteur is AUTEUR_COURANT:
        from core.audit_registry import current_user
        auteur = current_user()
    return getattr(auteur, 'pk', auteur)


def auteur_a_ecrire(auteur):
    """NT-11 — la clé de l'auteur à garder sur la ligne. Une clé rejouée plus
    tard (outbox) peut viser un compte supprimé depuis : alors, pas d'auteur."""
    pk = pk_auteur(auteur)
    if pk is None or pk != auteur:
        return pk
    from django.contrib.auth import get_user_model
    return get_user_model().objects.filter(pk=pk).values_list(
        'pk', flat=True).first()


def est_son_propre_geste(user, event_type, auteur=AUTEUR_COURANT):
    """NT-04 — vrai si ``user`` est l'auteur du geste annoncé. ``auteur`` : un
    compte, sa clé, ``None`` (aucun auteur) ou ``AUTEUR_COURANT``."""
    if event_type in POUR_L_AUTEUR_AUSSI:
        return False
    return user.pk == pk_auteur(auteur)


#: NT-06 — travail À PRENDRE : quelqu'un doit agir et personne n'est désigné.
#: C'est la seule « file commune » : elle prévient l'équipe de décision. Tout
#: autre type sans personne liée ne va qu'au Directeur.
FILE_COMMUNE = frozenset({
    EventType.APPROVAL_REQUESTED, EventType.APPROVAL_REMINDER,
    EventType.APPROVAL_ESCALATED, EventType.DA_SOUMISE_STALE,
    EventType.TRANCHE_A_FACTURER, EventType.BON_COMMANDE_CREE,
    EventType.DEVIS_NUDGE_DUE, EventType.SAV_TICKET_BREACHING,
    EventType.SAV_DEMANDE_CONTRAT_PORTAIL, EventType.PORTAIL_DEMANDE_CLIENT,
    EventType.FOURNISSEUR_CANDIDATURE,
})


#: D-PP-16 — le stock bas prévient qui tient le magasin : le rôle système
#: « Magasinier ». Le Directeur reste ajouté (à son résumé).
ROLE_MAGASINIER = 'Magasinier'


def destinataires_par_defaut(internes, event_type):
    """NT-06 — sans règle de routage ni personne liée : l'équipe de décision
    pour une file commune, le Directeur sinon. Une société sans Directeur
    garde ses responsables (un envoi n'est jamais perdu)."""
    from core.passe_outre import est_directeur

    from .services import est_manager
    comptes = list(internes.select_related('role'))
    magasin = [u for u in comptes if event_type == EventType.STOCK_LOW
               and u.role_id and u.role.nom == ROLE_MAGASINIER]
    directeurs = [] if event_type in FILE_COMMUNE else [
        u for u in comptes if est_directeur(u)]
    decideurs = directeurs or [u for u in comptes if est_manager(u)]
    return magasin + [u for u in decideurs if u not in magasin]


def personnes_du_devis(devis):
    """NT-05 — les personnes liées à un devis qui peuvent se connecter, sans
    doublon : son créateur, la commerciale du lead, le responsable du chantier
    lié ; si aucune ne le peut plus, qui répond de la société."""
    from apps.installations.selectors import installation_for_devis

    chantier = installation_for_devis(devis)
    liees = (devis.created_by, getattr(devis.lead, 'owner', None),
             getattr(chantier, 'technicien_responsable', None))
    presents = {u.pk: u for u in liees if peut_se_connecter(u)}
    if presents or not any(liees):
        return list(presents.values())
    from .selectors import utilisateurs_internes_actifs
    return destinataires_par_defaut(
        utilisateurs_internes_actifs(devis.company), EventType.DEVIS_ACCEPTED)
