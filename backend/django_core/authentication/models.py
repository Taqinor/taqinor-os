import uuid
from django.contrib.auth.models import AbstractUser, Group, Permission
from django.db import models
from django.utils.text import slugify

from core.crypto_fields import EncryptedCharField


class Company(models.Model):
    # SCA18 — cycle de vie du tenant. ``actif`` (bool historique) est CONSERVÉ
    # intact (jamais supprimé) et reste le drapeau lu partout ; ``statut`` ajoute
    # une granularité (actif / suspendu / en fermeture) appliquée au JWT et à
    # l'API. Un PONT de synchro bidirectionnel réversible garde les deux
    # cohérents : ``statut != actif`` → ``actif`` recalculé (seul ``actif``
    # signifie « opérationnel »). Backfill : chaque société existante prend
    # ``statut=actif`` si ``actif`` sinon ``suspendu`` — comportement inchangé.
    STATUT_ACTIF = 'actif'
    STATUT_SUSPENDU = 'suspendu'
    STATUT_FERMETURE = 'fermeture'
    STATUT_CHOICES = [
        (STATUT_ACTIF, 'Actif'),
        (STATUT_SUSPENDU, 'Suspendu'),
        (STATUT_FERMETURE, 'En fermeture'),
    ]

    nom = models.CharField(max_length=255)
    slug = models.SlugField(unique=True, blank=True)
    actif = models.BooleanField(default=True)
    statut = models.CharField(
        'Statut du compte', max_length=12, choices=STATUT_CHOICES,
        default=STATUT_ACTIF,
        help_text="Cycle de vie du tenant : seul « actif » autorise login/API. "
                  "« suspendu »/« en fermeture » bloquent l'accès (rule SCA18).")
    # SCA21 — date de passage en fermeture : démarre le délai de grâce (30 j)
    # pendant lequel les données restent intactes avant qu'une purge explicite
    # (management command, double confirmation) puisse être exécutée.
    date_fermeture = models.DateTimeField(
        'Date de mise en fermeture', null=True, blank=True)
    # SCA22 — annotation libre du fondateur (console tenants) : note de plan /
    # remarque libre, JAMAIS de billing ici. Additif, défaut vide.
    plan_flag = models.CharField(
        'Note de plan (fondateur)', max_length=255, blank=True, default='')
    # SCA46 — consentement au benchmarking anonymisé agrégé. Le CONSENTEMENT est
    # une donnée (Boolean, défaut False — opt-in strict) ; AUCUNE agrégation
    # n'est construite ici. Une future feature d'agrégation devra pointer ce
    # champ (voir NTDATA46) au lieu de re-modéliser le consentement.
    benchmarking_opt_in = models.BooleanField(
        'Consentement benchmarking anonymisé', default=False)
    # SOL8 — PAYS du tenant (ISO 3166-1 alpha-2). Additif, défaut ``MA`` : TOUTES
    # les sociétés existantes restent marocaines, donc AUCUN comportement ne
    # change. SOLMVP3 : le semis « modules off par défaut » a disparu avec le
    # mécanisme d'édition ; ce champ reste la seule source du pays du tenant
    # (formats, fuseau, textes légaux) et un `ModuleToggle` s'éteint désormais
    # à la main depuis Paramètres.
    pays = models.CharField(
        'Pays (ISO 3166-1 alpha-2)', max_length=2, default='MA',
        help_text="Code pays ISO du tenant (MA = Maroc). Détermine le « pack "
                  "pays » éteint au démarrage : einvoice, fiscal, paie.")
    # ── NTDMO8 — Démo & mode présentation (additifs, défaut False) ──────────
    # ``est_demo`` : True pour un tenant de DÉMONSTRATION créé par
    # ``seed_demo_company`` (NTDMO1). Jamais posé via l'API publique — gate des
    # fonctionnalités démo (reset-demo NTDMO7, widgets démo, mode présentation).
    est_demo = models.BooleanField(
        'Société de démonstration', default=False,
        help_text="True pour un tenant de démonstration (seed_demo_company). "
                  "Jamais posé via l'API publique.")
    # ``mode_presentation_actif`` : masque les PII (email/téléphone/adresse) en
    # LECTURE pour une démo devant prospect (NTDMO9/10). Additif, défaut False →
    # AUCUNE société n'est affectée tant qu'il reste False (non-régression
    # totale). Togglable par un admin d'une société démo uniquement.
    # NOTE (NTDMO8) : le plan situait ce drapeau sur ``CompanyProfile`` ; il vit
    # ici sur ``Company`` car la lane Démo n'écrit que dans ``authentication``
    # (CompanyProfile est dans ``apps.parametres``). NTDMO9 lit
    # ``request.user.company.mode_presentation_actif``.
    mode_presentation_actif = models.BooleanField(
        'Mode présentation actif', default=False,
        help_text="Quand True, masque les coordonnées PII des clients/leads en "
                  "LECTURE seule (jamais en écriture, jamais les factures). "
                  "Réservé aux sociétés démo.")
    # ── NTDMO27 — toggle global « tours contextuels » par société ──────────
    # Additif, défaut True = comportement actuel byte-identique pour TOUTE
    # société existante (les visites guidées NTDMO14/15 restent actives).
    # Une société qui ne veut plus jamais voir de `<ProductTour>` le désactive
    # une fois pour toutes ici (regroupé dans l'onglet Paramètres « Démo &
    # Onboarding »). Jamais réservé aux sociétés démo (contrairement à
    # `mode_presentation_actif` ci-dessus) : toute société, réelle ou démo,
    # peut couper les tours.
    tours_actifs = models.BooleanField(
        'Visites guidées actives', default=True,
        help_text="Désactive l'apparition automatique de toute visite guidée "
                  "(<ProductTour>, NTDMO14/15) pour les nouveaux utilisateurs "
                  "de cette société. Actif par défaut (comportement inchangé).")
    # ── AUD704 — IDENTITÉ EMPLOYEUR (mentions obligatoires du bulletin) ─────
    # Le bulletin de paie est le seul document remis au salarié, et il ne
    # portait AUCUNE identité de l'employeur : le modèle ne connaissait que
    # ``nom``. Additifs, tous vides par défaut → aucune société existante n'est
    # affectée, et le gabarit n'imprime que les mentions RENSEIGNÉES (jamais un
    # libellé vide, jamais une valeur inventée).
    adresse = models.TextField(
        'Adresse', blank=True, default='',
        help_text="Adresse du siège, imprimée en en-tête du bulletin de paie.")
    registre_commerce = models.CharField(
        'Registre du commerce (RC)', max_length=50, blank=True, default='')
    identifiant_fiscal = models.CharField(
        'Identifiant fiscal (IF)', max_length=50, blank=True, default='')
    ice = models.CharField(
        'ICE', max_length=50, blank=True, default='',
        help_text="Identifiant Commun de l'Entreprise.")
    numero_cnss_employeur = models.CharField(
        "N° d'affiliation CNSS employeur", max_length=50, blank=True,
        default='')
    date_creation = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Entreprise"
        verbose_name_plural = "Entreprises"

    def __str__(self):
        return self.nom

    @property
    def est_operationnel(self):
        """True si le tenant est ACTIF (login + API autorisés). Un tenant
        suspendu ou en fermeture n'est pas opérationnel."""
        return self.statut == self.STATUT_ACTIF and self.actif

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.nom)
            self.slug = base or f"company-{uuid.uuid4().hex[:8]}"
        # SCA18 — pont de synchro bool↔statut (réversible, sans perte).
        # ``actif`` (bool historique) et ``statut`` (granulaire) doivent toujours
        # s'accorder sur l'état OPÉRATIONNEL. Réconciliation :
        #   * si un code historique a mis ``actif=False`` alors que ``statut`` est
        #     resté « actif » → on promeut ``statut`` en « suspendu » (le bool
        #     mène) : une désactivation existante reste effective ;
        #   * sinon ``actif`` suit ``statut`` (« actif » ⇔ True). Un tenant
        #     suspendu/en fermeture a donc toujours ``actif=False``, ce qui fait
        #     que TOUT code qui ne lit que ``actif`` bloque déjà ces tenants.
        ancien_statut, ancien_actif = self.statut, self.actif
        # Qui mène ? Comparaison à l'état PERSISTÉ : si l'appelant n'a touché
        # que le bool historique ``actif``, le bool mène (dans les deux sens) ;
        # sinon ``statut`` mène. Sans cela, réactiver via ``statut = actif``
        # était re-dégradé en « suspendu » (l'actif=False persistant gagnait).
        db = (Company.objects.filter(pk=self.pk)
              .values('statut', 'actif').first()) if self.pk else None
        if db is not None:
            statut_change = self.statut != db['statut']
            actif_change = self.actif != db['actif']
            if actif_change and not statut_change:
                if self.actif is False and self.statut == self.STATUT_ACTIF:
                    self.statut = self.STATUT_SUSPENDU
                elif self.actif is True and self.statut != self.STATUT_ACTIF:
                    self.statut = self.STATUT_ACTIF
        elif self.statut == self.STATUT_ACTIF and self.actif is False:
            self.statut = self.STATUT_SUSPENDU
        self.actif = (self.statut == self.STATUT_ACTIF)
        # Un save(update_fields=[…]) partiel doit persister la réconciliation
        # du pont s'il a modifié statut/actif — sinon la base divergerait.
        update_fields = kwargs.get('update_fields')
        if update_fields is not None:
            extra = set()
            if self.statut != ancien_statut:
                extra.add('statut')
            if self.actif != ancien_actif:
                extra.add('actif')
            if extra:
                kwargs['update_fields'] = list(set(update_fields) | extra)
        super().save(*args, **kwargs)


class CustomUser(AbstractUser):
    ROLE_ADMIN = 'admin'
    ROLE_RESPONSABLE = 'responsable'
    ROLE_NORMAL = 'normal'
    ROLE_CHOICES = [
        (ROLE_ADMIN, 'Administrateur'),
        (ROLE_RESPONSABLE, 'Utilisateur Responsable'),
        (ROLE_NORMAL, 'Utilisateur Normal'),
    ]

    # Legacy role field kept for backward compat and migration reference
    role_legacy = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        default=ROLE_NORMAL,
    )
    # New FK to custom Role model (null until init_roles runs)
    role = models.ForeignKey(
        'roles.Role',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='users',
    )
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    # Poste / intitulé du métier (ex. « Commerciale », « Technicien »).
    # Purement informatif, affiché dans l'admin et à côté de l'avatar.
    # Champ texte LIBRE : c'est le SEUL porteur de l'intitulé de poste côté
    # compte applicatif. Le FK ``poste_ref`` vers le référentiel ``rh.Poste``
    # (DC17/FG160) a été retiré par SOLMVP30b — ``rh`` sort du MVP solaire
    # (``core.parked``) et une app gardée ne peut pas pointer une app parquée.
    # Rien n'est perdu : la table ``rh_poste`` reste intacte et cette colonne
    # garde l'intitulé lisible (retour du module : docs/parked-modules.md §5).
    poste = models.CharField(max_length=120, blank=True, default='')
    # Organigramme (fondateur, 27/10/2026) — FONCTION du compte : donne son
    # département et son rôle par défaut. Son intitulé est recopié dans
    # ``poste`` (gardé pour l'affichage). Référence string (app fondation).
    fonction = models.ForeignKey(
        # on_delete: le compte survit à la suppression de sa fonction
        'roles.Poste', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='titulaires')
    # Clé MinIO (bucket erp-uploads) de la photo de profil. Vide = avatar
    # à initiales. Même mécanisme de stockage que logo/signature entreprise
    # (boto3, jamais de FileField/ImageField) — aucune dépendance nouvelle.
    avatar_key = models.CharField(max_length=500, blank=True, default='')
    company = models.ForeignKey(
        Company,
        on_delete=models.SET_NULL,  # on_delete: assigné informatif — l'enregistrement survit à l'utilisateur supprimé
        null=True,
        blank=True,
        related_name='users',
    )
    # XPLT19 — Accès multi-sociétés. Un utilisateur (ex. le fondateur qui opère
    # une EI ET une SARL) peut être MEMBRE de plusieurs sociétés. ``company``
    # ci-dessus reste la société d'attache (« home », défaut de connexion) ;
    # ``societes_autorisees`` liste TOUTES les sociétés qu'il peut opérer.
    # ADDITIF & rétrocompatible : une migration de données backfille chaque
    # compte existant avec {sa ``company``}, donc un compte mono-société a
    # exactement {sa société} — comportement byte-identique (il ne peut pas
    # switcher). La société ACTIVE d'une requête est portée par un claim JWT et
    # appliquée par ``ActiveCompanyMiddleware`` (voir ``active_company.py``) —
    # jamais un ``save()`` : le FK ``company`` d'attache n'est jamais modifié.
    societes_autorisees = models.ManyToManyField(
        Company,
        blank=True,
        related_name='membres_autorises',
        verbose_name='Sociétés autorisées',
        through='AppartenanceSociete',  # APFS66 — porte le rôle par société
    )
    # Compte propriétaire protégé : ne peut être ni supprimé ni rétrogradé,
    # par personne (y compris lui-même). Garantit, avec la garde « dernier
    # propriétaire », qu'on ne peut jamais se verrouiller dehors. La
    # récupération passe par l'accès SSH au serveur (management command), pas
    # par un secret en dur. Additif, défaut False.
    is_protected = models.BooleanField(default=False)
    # NTADM22 — membre du STAFF SUPPORT de l'éditeur (Taqinor), habilité à
    # DEMANDER une session d'impersonation sur un tenant client. Volontairement
    # SÉPARÉ des rôles métier (`role`/`role_legacy`) et de `is_staff` : ce n'est
    # pas un privilège dans la société de l'utilisateur, c'est une habilitation
    # côté ÉDITEUR. Ne donne AUCUN accès par lui-même — sans le consentement
    # explicite de l'Administrateur du tenant cible, aucune session n'existe
    # (cf. `apps.adminops.impersonation_service`). Additif, défaut False : aucun
    # compte existant ne devient support par cette migration.
    is_taqinor_support = models.BooleanField(
        default=False, verbose_name='Staff support éditeur')
    # Superviseur direct (hiérarchie d'équipe, Feature E). Auto-référence
    # nullable : un Directeur/Admin l'assigne dans Paramètres → Équipe. L'« équipe »
    # d'un utilisateur = tous ceux partageant son superviseur direct (ses pairs),
    # plus — pour un responsable — tout son sous-arbre. Sert à la portée de
    # visibilité des enregistrements (Feature F). Additif, défaut NULL : tant
    # qu'aucun superviseur n'est posé, l'arbre est plat. SET_NULL : retirer un
    # manager ne supprime jamais ses subordonnés.
    supervisor = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='subordinates',
    )

    # NTMOB6 — accueil mobile CHOISI/mémorisé par l'utilisateur (sélecteur de
    # démarrage par rôle). Tri-état intentionnel : NULL = « pas encore décidé »
    # (calculé au premier atterrissage mobile puis persisté ici) ; '' = opt-out
    # explicite (« revenir au dashboard classique via le menu », plus jamais
    # recalculé) ; une valeur = route stockée (`/ma-journee`,
    # `/mobile/commercial`, `/mobile/cockpit`). Additif, nullable : un compte
    # existant démarre à NULL (comportement desktop actuel inchangé tant qu'il
    # ne se connecte pas d'un mobile).
    mobile_home_route = models.CharField(
        max_length=32, null=True, blank=True, default=None,
    )

    # NTI18N3 — langue d'INTERFACE de cet utilisateur, persistée serveur (pas
    # seulement `localStorage`) pour qu'il retrouve la même langue en se
    # connectant depuis un autre poste. Additif, défaut FR : tout compte
    # existant garde le comportement N93 actuel (FR par défaut) tant qu'il n'a
    # pas explicitement changé de langue. Distincte de `Client.langue_document`
    # (apps.crm — langue des DOCUMENTS envoyés à un client) et de
    # `Lead.langue_preferee` : ceci ne pilote QUE l'interface de CET
    # utilisateur. S'écrit UNIQUEMENT via `LangueInterfaceView`
    # (`PATCH /auth/me/langue/`), jamais par le PATCH générique du profil
    # (voir `UserSerializer.Meta.read_only_fields`, même patron que
    # `mobile_home_route`/NTMOB6 ci-dessus).
    class LangueInterface(models.TextChoices):
        FR = 'fr', 'Français'
        EN = 'en', 'English'
        AR = 'ar', 'العربية'

    langue_interface = models.CharField(
        max_length=2,
        choices=LangueInterface.choices,
        default=LangueInterface.FR,
        verbose_name="Langue d'interface",
    )

    # NTI18N12 — préférence d'AFFICHAGE : montrer la date hégirienne EN PLUS de
    # la date grégorienne (jamais en remplacement, jamais stockée — calcul de
    # conversion 100% côté client, `frontend/src/lib/hijriDate.js`). Additif,
    # défaut False : aucun compte existant ne voit apparaître de date
    # hégirienne tant qu'il ne l'active pas. N'a d'effet visuel QUE combinée à
    # `langue_interface='ar'` (le frontend applique les DEUX conditions), mais
    # le réglage lui-même reste indépendant (un admin peut le préparer pour un
    # utilisateur avant qu'il ne bascule en arabe). Éditable via le PATCH
    # générique du profil (Équipe & rôles, contrairement à `langue_interface`/
    # `mobile_home_route` ci-dessus) ET via un endpoint self-service dédié
    # (`PATCH /auth/me/calendrier-hegirien/`, profil utilisateur — un rôle
    # limité sans accès à Équipe & rôles doit pouvoir régler SA PROPRE
    # préférence d'affichage).
    calendrier_hegirien = models.BooleanField(
        default=False,
        verbose_name='Afficher le calendrier hégirien',
        help_text="Montre la date hégirienne à côté de la date grégorienne "
                  "(affichage seul, jamais stocké) quand la langue d'interface "
                  "est l'arabe.",
    )

    # ── Double authentification (2FA TOTP) — strictement OPT-IN (N96) ──────
    # Le secret TOTP partagé (base32). Posé dès la phase de configuration mais
    # le 2FA n'est ACTIF qu'une fois ``totp_enabled`` passé à True (après
    # vérification d'un premier code). Nullable/vide par défaut : tout compte
    # existant a donc le 2FA DÉSACTIVÉ et se connecte exactement comme avant —
    # aucun verrouillage possible.
    totp_secret = EncryptedCharField(max_length=64, blank=True, null=True)
    # Drapeau d'activation. Défaut False : 2FA inactif tant que l'utilisateur
    # ne l'a pas explicitement activé et vérifié lui-même.
    totp_enabled = models.BooleanField(default=False)
    # Codes de secours à usage unique, stockés HACHÉS (jamais en clair).
    # Liste JSON de hachages (make_password). Permet de se reconnecter si le
    # téléphone d'authentification est perdu. Additif, défaut liste vide.
    totp_recovery_codes = models.JSONField(default=list, blank=True)
    # ASEC5 — dernier pas TOTP (``timecode``, fenêtre de 30 s) CONSOMMÉ par ce
    # compte : un code déjà accepté (ou d'un pas antérieur) est refusé, même
    # dans sa fenêtre de validité (anti-rejeu). Persisté en base (jamais en
    # cache local) pour que tout processus le voie. Null = aucun code consommé.
    totp_dernier_pas = models.IntegerField(null=True, blank=True)

    def verify_totp(self, code):
        """Valide un code TOTP courant (ou un code de secours à usage unique).

        Retourne True si le code est valide. Un code de secours consommé est
        retiré de ``totp_recovery_codes`` et persisté. Tolérance d'une fenêtre
        (±30 s) pour absorber les petites dérives d'horloge.

        ASEC5 — un code TOTP n'est accepté qu'UNE fois : son pas est consommé
        atomiquement (UPDATE conditionnel ``totp_dernier_pas < pas``) ; un
        second usage pose ``self._totp_rejeu = True`` et renvoie False."""
        self._totp_rejeu = False
        secret = self.totp_secret
        if not secret:
            return False
        import time

        import pyotp
        from django.contrib.auth.hashers import check_password
        from django.db.models import Q
        code = (str(code) if code is not None else '').strip().replace(' ', '')
        if not code:
            return False
        totp = pyotp.TOTP(secret)
        now = time.time()
        pas_courant = int(now // totp.interval)
        pas_valide = None
        for decalage in (1, 0, -1):
            pas = pas_courant + decalage
            if totp.at(pas * totp.interval) == code:
                pas_valide = pas
                break
        if pas_valide is not None:
            if self.pk is None:
                return True
            consomme = type(self).objects.filter(pk=self.pk).filter(
                Q(totp_dernier_pas__isnull=True)
                | Q(totp_dernier_pas__lt=pas_valide)
            ).update(totp_dernier_pas=pas_valide)
            if consomme:
                self.totp_dernier_pas = pas_valide
                return True
            self._totp_rejeu = True
            return False
        # Repli : code de secours à usage unique (haché en base).
        for hashed in list(self.totp_recovery_codes or []):
            if check_password(code, hashed):
                return self._consommer_code_de_secours(hashed)
        return False

    def _consommer_code_de_secours(self, hashed):
        """Ligne verrouillée, liste relue : deux connexions simultanées n'usent pas
        le même code et ne se rendent pas l'une l'autre un code consommé."""
        from django.db import transaction
        if self.pk is None:
            return True
        with transaction.atomic():
            lignes = type(self).objects.select_for_update().filter(pk=self.pk)
            codes = list(lignes.values_list('totp_recovery_codes', flat=True)[0] or [])
            trouve = hashed in codes
            self.totp_recovery_codes = [h for h in codes if h != hashed]
            lignes.update(totp_recovery_codes=self.totp_recovery_codes)
        return trouve

    @staticmethod
    def tier_for_role(role):
        """Palier de menu hérité correspondant à un Role (ou None sans rôle).

        Délègue à la source unique de vérité ``role_tiers`` : le palier dérive
        d'abord du signal de permission faisant autorité du rôle (``roles_gerer``
        → 'admin', ``users_voir`` → 'responsable') — robuste à toute dérive de
        nom/``est_systeme`` laissée par le mapping rétroactif des rôles — puis,
        à défaut, du nom système (Administrateur/Directeur → 'admin', Responsable
        → 'responsable', Utilisateur / rôle personnalisé → 'normal')."""
        if role is None:
            return None
        from authentication.role_tiers import tier_for_role_fields
        return tier_for_role_fields(
            role.nom, role.est_systeme, role.permissions or [])

    @property
    def menu_tier(self):
        """Palier de menu FAISANT AUTORITÉ, dérivé du NOUVEAU rôle.

        C'est le signal que le frontend doit utiliser pour choisir le menu : il
        vient toujours du Role assigné, jamais du champ ``role_legacy`` qui peut
        dériver (un Administrateur créé avec role_legacy='normal' obtenait à
        tort le menu limité). Repli sur ``role_legacy`` uniquement pour les
        comptes encore sans rôle."""
        if self.is_superuser:
            return self.ROLE_ADMIN
        if self.est_externe:
            return self.ROLE_NORMAL
        if self.role_id:
            return self.tier_for_role(self.role)
        return self.role_legacy

    @property
    def est_externe(self):
        """Compte d'un client, fournisseur ou partenaire : quel que soit le
        rôle posé dessus, il n'a AUCUN droit du bureau."""
        return self.portee != self.PORTEE_INTERNE and not self.is_superuser

    @property
    def is_admin_role(self):
        if self.is_superuser or self.est_externe:
            return self.is_superuser
        if self.role:
            return 'roles_gerer' in (self.role.permissions or [])
        return self.role_legacy == self.ROLE_ADMIN

    @staticmethod
    def admins_actifs_qs(company):
        """Ceux qui peuvent se connecter et ont le rôle propriétaire/admin.

        Couvre les deux modèles de rôle : FK Role avec 'roles_gerer', et le
        legacy role_legacy='admin'. Sert à empêcher la suppression/rétrogradation
        du DERNIER propriétaire.
        """
        from django.db.models import Q

        from .selectors import peuvent_se_connecter
        qs = peuvent_se_connecter()
        if company is not None:
            qs = qs.filter(company=company)
        return qs.filter(
            Q(portee=CustomUser.PORTEE_INTERNE) & (
                Q(role__permissions__contains=['roles_gerer'])
                | Q(role__isnull=True, role_legacy=CustomUser.ROLE_ADMIN))
            | Q(is_superuser=True)
        )

    @property
    def acces_termine(self):
        """TR-76 — le dernier jour d'accès est passé."""
        from django.utils import timezone
        return (self.acces_jusquau is not None
                and self.acces_jusquau < timezone.localdate())

    def est_dernier_proprietaire(self):
        """True si retirer ce compte laisserait sa société sans aucun admin."""
        if not self.is_admin_role:
            return False
        # TR-76 — un administrateur dont l'accès a une fin ne compte pas : le
        # jour venu, il ne resterait personne.
        autres = self.admins_actifs_qs(self.company).exclude(
            pk=self.pk).filter(acces_jusquau__isnull=True)
        return not autres.exists()

    @property
    def is_responsable(self):
        """Porte les endpoints d'écriture/gestion gardés par
        ``IsResponsableOrAdmin``.

        Bug historique (ERR4) : renvoyait True dès qu'un Role était posé, ce qui
        laissait passer les rôles STRICTEMENT lecture seule (Viewer,
        Utilisateur…) sur tous les endpoints d'écriture — y compris validation de
        devis, émission de facture, mouvements de stock, édition/réassignation de
        leads, etc.

        Correctif : pour un compte portant un Role fin, on n'est « responsable »
        que si le rôle accorde AU MOINS UNE permission d'écriture/gestion — un
        rôle ne portant que des permissions de lecture (suffixe ``_voir``) et/ou
        des marqueurs de portée (``records_scope_*``) est désormais EXCLU. Cela
        bloque les rôles lecture seule sans pénaliser les rôles métier
        légitimes (Commercial, Technicien…) qui détiennent leurs droits
        d'écriture fins. Les comptes HÉRITÉS sans Role fin gardent exactement
        leur comportement via ``role_legacy`` (aucune régression légacy)."""
        if self.is_superuser or self.est_externe:
            return self.is_superuser
        if self.role_id:
            return self._role_grants_write(self.role.permissions or [])
        return self.role_legacy in (
            self.ROLE_RESPONSABLE, self.ROLE_ADMIN
        )

    @staticmethod
    def _role_grants_write(permissions):
        """True si la liste de permissions accorde au moins une action
        d'écriture/gestion (toute permission qui n'est ni une lecture
        ``*_voir`` ni un marqueur de portée ``records_scope_*``)."""
        from authentication.permissions import codes_du_registre
        connus = codes_du_registre()  # ATST13 — registre absent : ImproperlyConfigured
        for perm in permissions:
            if perm.endswith('_voir') or perm.endswith('_view'):  # _voir FR + _view EN = lecture
                continue
            if perm not in connus:  # ATST13 (D-ATST-1) : un code hors registre n'accorde rien
                continue
            if perm.startswith('records_scope'):
                continue
            # NTPRT1 — les marqueurs d'accès portail (``portail_*``) sont un axe
            # de permission EXTERNE distinct du catalogue interne : ils
            # n'accordent JAMAIS une action d'écriture INTERNE. Un compte portail
            # n'est donc jamais considéré « responsable » interne et ne peut
            # franchir aucune garde ``IsResponsableOrAdmin`` — l'enforcement fin
            # (accès borné aux endpoints portail) arrive avec NTPRT5.
            if perm.startswith('portail_'):
                continue
            return True
        return False

    def has_erp_permission(self, code):
        """Check if user has a specific ERP permission code."""
        return self.is_superuser or self._porte(code, sans_role=False)

    def _porte(self, code, sans_role):
        """Le rôle fin accorde-t-il ``code`` ? ``sans_role`` : la réponse d'un
        compte interne hérité, sans rôle fin. Un compte externe ne porte que
        ses codes ``portail_*``."""
        if self.est_externe and not code.startswith('portail_'):
            return False
        return code in (self.role.permissions or []) if self.role_id else sans_role

    @property
    def can_view_buy_prices(self):
        """Voir les prix d'achat & marges (Feature D). Réservé par permission
        explicite (Directeur/Admin), avec REPLI historique pour les comptes
        SANS rôle fin (légacy) — comme ``HasPermissionOrLegacy`` : on ne retire
        jamais l'accès aux comptes hérités."""
        # compte légacy sans rôle fin → comportement historique
        return self.is_superuser or self._porte('prix_achat_voir', sans_role=True)

    @property
    def can_view_sale_prices(self):
        """D-ACAL-152 — voir les prix de VENTE du catalogue (permission
        ``prix_vente_voir``, portée par tous les rôles système sauf Technicien
        et Technicien responsable). Même repli que ``can_view_buy_prices`` :
        un compte légacy SANS rôle fin garde l'accès historique."""
        # compte légacy sans rôle fin → comportement historique
        return self.is_superuser or self._porte('prix_vente_voir', sans_role=True)

    @property
    def can_view_marge(self):
        """FG20 — voir la marge interne calculée (donnée sensible). Permission
        explicite ``marge_voir`` (Directeur/Admin par défaut), avec repli
        historique pour les comptes SANS rôle fin (légacy) : on ne retire jamais
        l'accès aux comptes hérités. Superuser toujours autorisé."""
        # compte légacy sans rôle fin → comportement historique
        return self.is_superuser or self._porte('marge_voir', sans_role=True)

    @property
    def can_view_client_pii(self):
        """FG20 — voir les coordonnées personnelles d'un client/lead
        (téléphone, email, adresse, WhatsApp, GPS). Permission ``client_pii_voir``
        (accordée par défaut aux rôles opérationnels), repli historique pour les
        comptes légacy. Superuser toujours autorisé."""
        # compte légacy sans rôle fin → comportement historique
        return self.is_superuser or self._porte('client_pii_voir', sans_role=True)

    @property
    def can_view_cout_non_qualite(self):
        """XQHS22 — voir les montants du coût de la non-qualité QHSE (NCR/
        CAPA/incident). Permission ``cout_non_qualite_voir`` (même palier que
        ``marge_voir``/``prix_achat_voir``), repli historique pour les comptes
        légacy. Superuser toujours autorisé."""
        # compte légacy sans rôle fin → comportement historique
        return self.is_superuser or self._porte('cout_non_qualite_voir', sans_role=True)

    @property
    def can_view_activity_log(self):
        """Voir le Journal d'activité (Feature G). Permission explicite
        (Directeur par défaut). Superuser toujours autorisé."""
        return self.is_superuser or self._porte('journal_activite_voir', sans_role=False)

    def record_scope(self):
        """'all' | 'subtree' | 'team' | 'self' — portée de visibilité (Feature F).

        Un rôle SANS marqueur de portée voit tout (légacy/personnalisé/admin)."""
        from authentication.scoping import record_scope_for
        return record_scope_for(self)

    def visible_user_ids(self):
        """Ensemble d'ids utilisateurs dont cet utilisateur peut voir les
        enregistrements (lui-même toujours inclus). Voir ``scoping``."""
        from authentication.scoping import visible_user_ids
        return visible_user_ids(self)

    # ── XPLT19 — accès multi-sociétés & société active ────────────────────────
    def societes_operables(self):
        """Liste des sociétés que ce compte peut opérer (home + M2M), dédupliquée.

        Un compte mono-société renvoie exactement {sa société} — il ne peut donc
        pas switcher (comportement inchangé)."""
        from authentication.active_company import companies_for_user
        return companies_for_user(self)

    def peut_operer_societe(self, company_id):
        """True si ce compte est membre de la société ``company_id`` (home ou
        ``societes_autorisees``). Un switch n'est autorisé que vers une société
        pour laquelle ceci est True."""
        from authentication.active_company import user_can_operate
        return user_can_operate(self, company_id)

    def peut_basculer_vers(self, company_id):
        """APFS66 (D-APFS-3) — membre de ``company_id`` ET y portant un rôle."""
        from authentication.active_company import role_dans_societe
        return self.peut_operer_societe(company_id) and role_dans_societe(self, company_id)[0]

    # ── Rotation forcée des identifiants (N96) — strictement OPT-IN ──────────
    # Drapeau de rotation : quand un administrateur le passe à True, l'utilisateur
    # est invité à changer son mot de passe à sa PROCHAINE session (le frontend
    # lit ``must_change_password`` dans /auth/me/ et force le formulaire). Le
    # changement de mot de passe efface le drapeau. Défaut False : AUCUN compte
    # existant n'est jamais verrouillé ni forcé — comportement inchangé tant
    # qu'un admin ne l'active pas explicitement.
    must_change_password = models.BooleanField(default=False)
    # ── FG22 — verrouillage de compte (par société, opt-in) ──────────────────
    # Compteur d'échecs CONSÉCUTIFS de connexion (remis à 0 sur succès) et date
    # de fin de verrouillage temporaire. Additifs, défaut inerte : tant que la
    # société n'active pas ``lockout_max_attempts`` (>0), rien ne se verrouille.
    # TR-76 — dernier jour d'accès (compris) ; vide : aucune fin.
    acces_jusquau = models.DateField(
        null=True, blank=True, verbose_name="Accès jusqu'au")
    # REP-4 — adresse e-mail changée par une autre personne qu'un Directeur : aucun
    # lien de mot de passe avant cette heure. Posé par ``adresse_courriel`` seul.
    liens_a_partir_de = models.DateTimeField(
        null=True, blank=True, verbose_name='Liens de mot de passe à partir de')
    failed_login_count = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    # Horodatage du dernier changement de mot de passe (informatif, affiché dans
    # l'onglet sécurité). Nullable : null pour tout compte qui n'a jamais changé
    # son mot de passe via le flux dédié — additif, aucun défaut imposé.
    password_changed_at = models.DateTimeField(null=True, blank=True)

    # ── NTPRT1 — Portée du compte : interne (ERP) vs portail externe ──────────
    # ``portee`` distingue un collaborateur INTERNE (défaut — comportement
    # inchangé : tout compte existant reste ``interne``) d'un compte PORTAIL
    # externe en libre-service (client / fournisseur / partenaire). Le login JWT
    # standard est réutilisé TEL QUEL — jamais un second système d'auth.
    # Les ids ci-dessous rattachent un compte portail à SON entité par
    # STRING-REF (l'entier de l'id cible SEUL), JAMAIS un ForeignKey cross-app :
    # aucun import du modèle d'une autre app (crm.Client / fournisseur /
    # partenaire). La classe de permission qui borne un compte portail à ses
    # seuls endpoints ``/api/django/portail/*`` (et à SON id) est posée par une
    # tâche ultérieure (NTPRT5) ; ces champs en sont la fondation DONNÉE.
    # Additifs, défaut ``interne`` / NULL → aucun compte existant n'est affecté.
    PORTEE_INTERNE = 'interne'
    PORTEE_PORTAIL_CLIENT = 'portail_client'
    PORTEE_PORTAIL_FOURNISSEUR = 'portail_fournisseur'
    PORTEE_PORTAIL_PARTENAIRE = 'portail_partenaire'
    PORTEE_CHOICES = [
        (PORTEE_INTERNE, 'Interne'),
        (PORTEE_PORTAIL_CLIENT, 'Portail client'),
        (PORTEE_PORTAIL_FOURNISSEUR, 'Portail fournisseur'),
        (PORTEE_PORTAIL_PARTENAIRE, 'Portail partenaire'),
    ]
    portee = models.CharField(
        max_length=24,
        choices=PORTEE_CHOICES,
        default=PORTEE_INTERNE,
    )
    portail_client_id = models.PositiveIntegerField(null=True, blank=True)
    portail_fournisseur_id = models.PositiveIntegerField(null=True, blank=True)
    portail_partenaire_id = models.PositiveIntegerField(null=True, blank=True)

    groups = models.ManyToManyField(
        Group,
        verbose_name='groups',
        blank=True,
        related_name="customuser_set",
        related_query_name="customuser",
    )
    user_permissions = models.ManyToManyField(
        Permission,
        verbose_name='user permissions',
        blank=True,
        related_name="customuser_set",
        related_query_name="customuser",
    )

    class Meta:
        verbose_name = "Utilisateur"
        verbose_name_plural = "Utilisateurs"

    def __str__(self):
        return self.username

    @staticmethod
    def portee_membres(company, ecriture=False):
        """APFS66 — comptes de ``company`` : attachés, plus en LECTURE ses membres
        par appartenance ; une écriture ne vise jamais le compte d'une autre société."""
        from django.db.models import Q
        if ecriture:
            return Q(company=company)
        membres = AppartenanceSociete.objects.filter(company=company).values('user_id')
        return Q(company=company) | Q(pk__in=membres)


class AppartenanceSociete(models.Model):
    """APFS66 (D-APFS-3) — appartenance d'un compte à une société AVEC son rôle dans
    elle. Table de l'ancien M2M auto (aucune ligne perdue) ; ``role`` nul = aucun
    rôle dans cette société → bascule refusée jusqu'à attribution."""
    user = models.ForeignKey(
        CustomUser, on_delete=models.CASCADE,  # on_delete: suit le compte (ex-M2M)
        db_column='customuser_id', related_name='appartenances')
    company = models.ForeignKey(
        Company, on_delete=models.CASCADE,  # on_delete: purge tenant (ex-M2M)
        related_name='appartenances')
    role = models.ForeignKey(
        'roles.Role', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='appartenances')

    class Meta:
        db_table = 'authentication_customuser_societes_autorisees'
        unique_together = [('user', 'company')]


class UserSession(models.Model):
    """Session de connexion visible et révocable (N96).

    Chaque connexion réussie crée une ligne tracée (appareil/navigateur, IP,
    horodatages) liée à l'utilisateur ET à sa société (multi-tenant). Le ``jti``
    du jeton de rafraîchissement permet de relier la session au jeton JWT et de
    le blacklister à la révocation. Additif : aucune session existante n'est
    affectée ; les comptes qui ne se reconnectent pas n'ont simplement aucune
    ligne tant qu'ils ne se connectent pas à nouveau.

    Révoquer une session = marquer ``revoked=True`` (elle disparaît de la liste)
    ET blacklister son jeton de rafraîchissement (via ``token_blacklist``) pour
    qu'il ne puisse plus rafraîchir d'accès."""

    company = models.ForeignKey(
        Company,
        on_delete=models.CASCADE,  # on_delete: purge tenant
        related_name='user_sessions',
        null=True,
        blank=True,
    )
    user = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='sessions',
    )
    # Identifiant du jeton de rafraîchissement (claim ``jti``) — sert à relier la
    # session au jeton JWT et à le blacklister. Indexé pour retrouver la session
    # courante d'une requête à partir de son cookie refresh.
    jti = models.CharField(max_length=255, db_index=True)
    user_agent = models.CharField(max_length=400, blank=True, default='')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    # NTSEC13 — empreinte d'appareil (hash SHA-256 de user_agent + plateforme).
    # À la première apparition d'une empreinte pour un utilisateur, une alerte
    # « appareil inconnu » est levée. Vide pour le legacy (aucune alerte).
    device_fingerprint = models.CharField(
        max_length=64, blank=True, default='', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    # Révocation : la session reste en base (trace) mais sort de la liste active.
    revoked = models.BooleanField(default=False)
    # NTSEC9 — horodatage de la dernière ré-authentification MFA (TOTP/passkey)
    # rattachée à CETTE session. Posé à la connexion quand un second facteur a
    # été vérifié ; lu par `apps.identity.stepup.require_recent_mfa` pour exiger
    # une MFA récente sur les actions sensibles. NULL = jamais de MFA récente
    # sur cette session (additif : les sessions existantes restent NULL).
    last_mfa_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Session utilisateur"
        verbose_name_plural = "Sessions utilisateur"
        ordering = ('-last_seen_at',)

    def __str__(self):
        return f"{self.user_id} — {self.user_agent[:40]}"


class LienMotDePasse(models.Model):
    """TR-15 — lien reçu par courriel pour choisir un nouveau mot de passe.

    Seule l'EMPREINTE du jeton est gardée : lire cette table n'ouvre aucun
    compte. Un lien sert une seule fois (``utilise_le``) et expire
    (``expire_le``). Une seule construction pour tout lien à usage unique
    d'un compte (oubli, lien envoyé par un gérant, invitation).

    ``adresse`` et ``role`` sont ceux du compte quand le lien est créé : il ne
    sert plus si l'adresse change, ni, pour une invitation (qu'un gérant peut
    copier), si un autre rôle est donné entre-temps."""

    OUBLI, INVITATION = 'oubli', 'invitation'

    company = models.ForeignKey(
        Company,
        on_delete=models.CASCADE,  # on_delete: purge tenant
        related_name='liens_mot_de_passe',
        null=True,
        blank=True,
    )
    user = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.CASCADE,  # on_delete: lié à l'utilisateur
        related_name='liens_mot_de_passe',
    )
    nature = models.CharField(
        max_length=12, default=OUBLI, db_default=OUBLI,
        choices=[(OUBLI, 'Mot de passe oublié'), (INVITATION, 'Invitation')])
    adresse = models.CharField(max_length=254, blank=True, default='', db_default='')
    role = models.ForeignKey(
        'roles.Role',
        on_delete=models.SET_NULL,
        related_name='+',
        null=True,
        blank=True,
    )
    token_hash = models.CharField(max_length=64, unique=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    expire_le = models.DateTimeField()
    utilise_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Lien de mot de passe"
        verbose_name_plural = "Liens de mot de passe"
        ordering = ('-cree_le',)

    def __str__(self):
        return f"{self.user_id} — {self.cree_le:%d/%m/%Y %H:%M}"
