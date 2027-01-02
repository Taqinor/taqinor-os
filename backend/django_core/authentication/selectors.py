"""Sélecteurs de lecture de l'app ``authentication`` (couche de fondation).

SCA19 — Source UNIQUE des sociétés « balayables » par les fan-outs beat
----------------------------------------------------------------------
``active_companies()`` renvoie le queryset des sociétés ACTIVES (opérationnelles
au sens SCA18 : ``Company.actif=True``, ce qui — via le pont bool↔statut — exclut
tout tenant ``suspendu``/``en fermeture``). Toute tâche périodique Celery qui
« fan-out » par société DOIT itérer sur ce sélecteur plutôt que de recopier un
filtre ``Company.objects.filter(actif=True)`` — de sorte qu'un tenant suspendu ne
soit plus jamais facturé, relancé ni balayé.

INVENTAIRE des fan-outs beat par société (audité site par site, 2026-07-10 puis
RÉ-AUDITÉ par AUD415 le 2026-09-04) et leur état vis-à-vis du sélecteur :

  MIGRÉS vers ``active_companies()`` — lot SCA19 (2026-07-10) :
    * apps/contrats/scheduled.py  (générer échéances récurrentes + relances)
    * apps/sav/tasks.py           (génération visites préventives dues)
    * apps/monitoring/tasks.py    (balayage monitoring quotidien)
    * apps/ged/tasks.py           (documents échus / corbeille / archives)
    * apps/rh/tasks.py            (échéances RH / alertes)
    * apps/automation/beat_tasks.py (moteur de règles automation)

  MIGRÉS vers ``active_companies()`` — lot AUD415 (2026-09-04). L'inventaire
  SCA19 n'avait jamais été rejoué depuis juillet ; ces 10 sites (21 appels)
  balayaient encore TOUTES les sociétés, dont un DESTRUCTIF :
    * apps/ged/services.py        (``purger_corbeille_toutes_societes`` — le
      SEUL fan-out ged resté non scopé, alors que ce module était listé
      « MIGRÉ » ci-dessus ; avec ``GED_PURGE_AUTO_APPLY=1`` la corbeille d'un
      tenant suspendu était purgée DÉFINITIVEMENT chaque nuit à 02:30)
    * apps/credit/tasks.py        (encours quotidien, alerte d'exposition)
    * apps/marketing/tasks.py     (journeys, purge jetons, rappels, scores)
    * apps/stock/tasks.py         (réappro, relance BCF, surcapacité,
      péremption — sa docstring affirmait déjà « par société active »)
    * apps/scm/tasks.py           (les 3 boucles + ``_companies_by_ids``)
    * apps/education/tasks.py     (séances de la semaine, réinscriptions)
    * apps/ai_governance/tasks.py (snapshot de dérive mensuel)
    * apps/ao/scheduled.py        (échéances AO dues)
    * apps/veille_ao/tasks.py     (collecte des sources — relève réseau réelle)
    * apps/ventes/scheduled.py    (rappels devis à facturer, relève IMAP)

  DÉJÀ SÛRS (aucun changement requis) :
    * apps/compta/tasks.py itère ``Company.objects.all()`` MAIS chaque écriture
      passe par un service scopé société ne produisant rien pour un tenant sans
      données — laissé tel quel pour ne pas modifier la sémantique compta ; il
      pourra migrer séparément si un skip explicite des suspendus est voulu.
    * apps/chat/tasks.py itère ``Company.objects.all()`` pour de la maintenance
      de sessions internes (pas de facturation/relance) — hors périmètre SCA19.
    * apps/adminops/tasks.py et apps/compta/scheduled.py recopient
      ``Company.objects.filter(actif=True)`` : sémantique DÉJÀ correcte (aucun
      tenant suspendu balayé), il leur reste seulement à passer par la source
      unique — à migrer par une tâche dédiée, sans urgence de sécurité.

CETTE LISTE NE SE MAINTIENT PLUS À LA MAIN. ``scripts/check_beat_active_
companies.py`` (AUD415, job CI ``backend-lint-fast``) échoue sur tout NOUVEAU
``Company.objects.all()`` / ``filter(actif=True)`` dans un ``tasks.py`` /
``scheduled.py`` / ``beat_tasks.py`` d'``apps/`` hors
``scripts/beat_active_companies_allow.txt`` — c'est la garde qui empêche
l'inventaire de re-dériver deux mois durant.

``authentication`` est une couche de fondation : ce module ne dépend d'AUCUNE
app métier. Les apps métier l'importent (import descendant autorisé).
"""
from __future__ import annotations


def active_companies():
    """Queryset des sociétés opérationnelles (SCA18) à balayer par les beats.

    Un tenant suspendu ou en fermeture a ``actif=False`` (pont bool↔statut), il
    est donc exclu ici — jamais facturé ni balayé. Ordonné par id pour un
    parcours déterministe."""
    from authentication.models import Company
    return Company.objects.filter(actif=True).order_by('id')


def active_company_ids():
    """Ids des sociétés opérationnelles (variante légère sans charger les objets)."""
    return list(active_companies().values_list('id', flat=True))


def peut_se_connecter(user):
    """TR-76 — cette personne peut-elle se connecter aujourd'hui ? LA règle
    publique : compte actif, dernier jour d'accès pas passé. Lue par simplejwt
    (``USER_AUTHENTICATION_RULE``), à chaque requête, et par tout module qui
    écrit à quelqu'un ou lui confie un travail. Pour une liste :
    ``peuvent_se_connecter``.

    Un compte bloqué après des mots de passe faux reste vrai : ce blocage finit
    toujours seul (``password_policy.bloque_jusqua``). Un invité qui n'a pas
    encore choisi son mot de passe aussi : son accès est ouvert."""
    return user is not None and user.is_active and not user.acces_termine


def peuvent_se_connecter(comptes=None):
    """``peut_se_connecter`` en requête : ceux de ``comptes`` (tous par défaut)
    dont l'accès est ouvert. Sur une relation :
    ``filter(responsable__in=peuvent_se_connecter())``."""
    from django.db.models import Q
    from django.utils import timezone

    from authentication.models import CustomUser
    if comptes is None:
        comptes = CustomUser.objects.all()
    return comptes.filter(
        Q(acces_jusquau__isnull=True) | Q(acces_jusquau__gte=timezone.localdate()),
        is_active=True)


def oublier_appareils_retenus(user, sauf=''):
    """TR-65, TR-68 — le code à 6 chiffres est redemandé partout, sauf sur
    l'appareil qui présente le jeton ``sauf``. Rend le nombre d'appareils."""
    from django.utils import timezone
    retenus = user.trusted_devices.filter(revoque_le__isnull=True)
    if sauf:
        retenus = retenus.exclude(device_fingerprint=sauf)
    return retenus.update(revoque_le=timezone.now())


def fermer_liens(user):
    """Les liens de mot de passe encore ouverts de ``user`` ne servent plus."""
    from django.utils import timezone
    maintenant = timezone.now()
    user.liens_mot_de_passe.filter(
        utilise_le=None, expire_le__gt=maintenant).update(expire_le=maintenant)


def revoke_user_sessions(user, sauf_jti=None, sauf_appareil=''):
    """Révoque TOUTES les sessions actives d'un utilisateur (NTSEC5/10/25).

    Marque chaque ``UserSession`` non révoquée ``revoked=True`` ET blackliste
    son jeton de rafraîchissement (best-effort) pour qu'il ne puisse plus
    rafraîchir d'accès. Fondation partagée : révocation de sessions lors d'un
    déprovisioning SCIM, d'une éviction de session concurrente ou d'une
    désactivation de compte dormant. Renvoie le nombre de sessions révoquées.
    ``sauf_jti`` (TR-65) : la séance de l'appareil en main reste ouverte.

    Dans le même geste, aucun appareil ne reste dispensé du code à 6 chiffres
    (``sauf_appareil`` : celui en main), et les liens de mot de passe d'un
    compte désactivé ne se rouvrent pas à sa réactivation.
    """
    if user is None or not getattr(user, 'pk', None):
        return 0
    from authentication.models import UserSession
    oublier_appareils_retenus(user, sauf=sauf_appareil)
    if not user.is_active:
        fermer_liens(user)
    sessions = list(UserSession.objects.filter(
        user=user, revoked=False).exclude(jti=sauf_jti or ''))
    n = 0
    for s in sessions:
        try:
            from rest_framework_simplejwt.token_blacklist.models import (
                BlacklistedToken, OutstandingToken,
            )
            outstanding = OutstandingToken.objects.filter(jti=s.jti).first()
            if outstanding is not None:
                BlacklistedToken.objects.get_or_create(token=outstanding)
        except Exception:
            pass
        s.revoked = True
        s.save(update_fields=['revoked'])
        n += 1
    return n


def comptes_dormants(company, seuil_jours):
    """Comptes actifs d'une société inactifs depuis plus de ``seuil_jours``.

    Inactivité = dernière ``UserSession.last_seen_at`` antérieure au seuil (ou
    aucune session du tout). ``seuil_jours <= 0`` → aucun compte (fonction
    inerte). Company-scopé ; exclut les super-admins (jamais désactivés
    automatiquement). Renvoie un queryset de ``CustomUser``."""
    if company is None or not seuil_jours or seuil_jours <= 0:
        from authentication.models import CustomUser
        return CustomUser.objects.none()
    from datetime import timedelta

    from django.db.models import Max, Q
    from django.utils import timezone

    from authentication.models import CustomUser

    cutoff = timezone.now() - timedelta(days=seuil_jours)
    return (
        CustomUser.objects.filter(
            company=company, is_active=True, is_superuser=False)
        .annotate(derniere_activite=Max('sessions__last_seen_at'))
        .filter(
            Q(derniere_activite__lt=cutoff)
            | Q(derniere_activite__isnull=True))
    )


# NTMOB6 — accueil mobile PAR DÉFAUT selon le rôle métier (nom du Role fin).
# Rôles composés (« Commercial responsable », « Technicien responsable ») :
# accueil d'équipe dédié par nom EXACT (ALEA31) ; les autres variantes
# retombent sur l'accueil de base de leur famille via un préfixe.
_MOBILE_HOME_EXACT = {
    'Directeur': '/mobile/cockpit',
    'Administrateur': '/mobile/cockpit',
    # VTA6 — le « Commercial terrain » n'a QUE l'app Visites (liste blanche
    # `app_visites_voir`) : son accueil mobile est « Ma journée ». Entrée
    # EXACTE, lue avant les préfixes — sans elle il retomberait sur le préfixe
    # « Commercial » → `/mobile/commercial`, un écran qu'il ne voit pas.
    'Commercial terrain': '/visites',
    # ALEA31 — les variantes « responsable » ont leur accueil d'équipe dédié
    # (NTMOB25/26). Cette table est désormais la SEULE : le frontend lit la
    # route suggérée dans `/auth/me/` (`mobile_home_route_suggeree`), il
    # n'en garde plus de copie.
    'Commercial responsable': '/mobile/equipe-commerciale',
    'Technicien responsable': '/mobile/equipe-terrain',
}
_MOBILE_HOME_PREFIX = (
    ('Technicien', '/ma-journee'),
    ('Commercial', '/mobile/commercial'),
)


def default_mobile_home_route(user):
    """Route d'accueil mobile suggérée pour ``user`` (fonction PURE, ne
    persiste rien) : Technicien → ``/ma-journee`` (déjà existant), Commercial
    → NTMOB4, Directeur/Administrateur → NTMOB5, tout autre rôle → ``''``
    (dashboard générique, comportement inchangé). Un compte HÉRITÉ sans Role
    fin retombe sur ``role_legacy``/``is_admin_role`` (même repli que
    ``menu_tier``)."""
    role_nom = user.role.nom if getattr(user, 'role', None) else ''
    if role_nom in _MOBILE_HOME_EXACT:
        return _MOBILE_HOME_EXACT[role_nom]
    for prefix, route in _MOBILE_HOME_PREFIX:
        if role_nom.startswith(prefix):
            return route
    if not role_nom and getattr(user, 'is_admin_role', False):
        return '/mobile/cockpit'
    return ''


# Whitelist stricte des routes mobile persistables (défense en profondeur :
# jamais une route arbitraire écrite depuis le corps de requête).
MOBILE_HOME_ALLOWED_ROUTES = frozenset(
    # VTA6 — `/visites` : l'accueil « Ma journée » de l'app Visites terrain.
    # À NE PAS confondre avec `/ma-journee`, la journée des TECHNICIENS
    # (post-vente), qui appartient à `apps.installations` — deux métiers, deux
    # routes, jamais fusionnées.
    # ALEA31 — les accueils d'équipe (NTMOB25/26), suggérés par
    # `default_mobile_home_route` : sans eux, leur persistance était refusée.
    {'', '/ma-journee', '/mobile/commercial', '/mobile/cockpit', '/visites',
     '/mobile/equipe-commerciale', '/mobile/equipe-terrain',
     # TCH132 — « En faire mon accueil » d'Aujourd'hui (Tâches, api.md §7).
     '/taches/aujourdhui'})


def refus_societe_non_demo(slug):
    """ASEC16 — message de refus si ``slug`` désigne une société EXISTANTE qui
    n'est pas marquée ``Company.est_demo=True`` ; ``None`` sinon (société
    démo, ou société inexistante qui sera créée démo).

    Seul critère : ``est_demo`` — jamais une sous-chaîne « demo » du slug
    (une société RÉELLE peut s'appeler ``taqinor-demo``), jamais
    ``settings.DEBUG``. Partagé par reset_demo_company, seed_demo,
    seed_demo_company et l'assistant de démonstration."""
    from authentication.models import Company
    company = Company.objects.filter(slug=slug).only('est_demo').first()
    if company is not None and not company.est_demo:
        return (f"Refus : la société « {slug} » n'est pas une société de "
                "démonstration (Company.est_demo=False). Les commandes et "
                "l'assistant de démonstration ne touchent QUE les sociétés "
                "est_demo=True.")
    return None


def basculer_acces_comptes(actif, **filtre):
    """Pose ``is_active=actif`` sur les comptes désignés par ``filtre``.

    TR-02 — à la fermeture (``actif=False``), les séances ouvertes de chaque
    compte encore actif sont fermées dans le même geste : sans cela, une
    séance d'avant la fermeture se rouvrirait à la réouverture de l'accès.
    ``filtre`` porte toujours la société (``company=...``). Renvoie le nombre
    de comptes touchés.
    """
    from authentication.journal_comptes import tracer_acces
    from authentication.models import CustomUser
    comptes = CustomUser.objects.filter(**filtre)
    changes = list(comptes.exclude(is_active=actif))
    a_fermer = [] if actif else changes
    nb = comptes.update(is_active=actif)
    for compte in a_fermer:
        compte.is_active = False
        revoke_user_sessions(compte)
    for compte in changes:
        tracer_acces(compte, actif)
    return nb


def compte_de_connexion(identifiant):
    """Le compte que CET identifiant ouvre : l'écriture exacte d'abord (c'est
    elle que le mot de passe prouve), sinon la même sans la casse. Deux comptes
    « nadia » et « Nadia » ne partagent ni verrou, ni séance, ni appareil."""
    from .models import CustomUser
    identifiant = (identifiant or '').strip()
    if not identifiant:
        return None
    proches = CustomUser.objects.filter(username__iexact=identifiant)
    return min(proches, key=lambda c: (c.username != identifiant, c.pk), default=None)


def identifiant_pris(identifiant, sauf=None):
    """Un autre compte, de n'importe quelle société, a-t-il cet identifiant à la
    casse près ? « nadia » et « Nadia » se confondraient à la connexion."""
    from .models import CustomUser
    return CustomUser.objects.filter(
        username__iexact=(identifiant or '').strip()).exclude(pk=getattr(sauf, 'pk', None)).exists()
