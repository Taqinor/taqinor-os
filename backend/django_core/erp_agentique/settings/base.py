"""
Django settings for erp_agentique project.
Base settings - shared across all environments.
"""

import json as _json
import os
import sys
import warnings
from pathlib import Path
from datetime import timedelta

from . import placeholders
from .reglages_lus import *  # noqa: F403, F401 — réglages lus par le code, déclarés à côté (ENF15, D-ENF22)

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# SECURITY WARNING: keep the secret key used in production secret!
_DEBUG_FLAG = os.environ.get('DJANGO_DEBUG', 'True').lower() in ('true', '1', 'yes')
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', 'django-insecure-change-me' if _DEBUG_FLAG else '')

# AUD410 — le garde couvre désormais les PLACEHOLDERS PUBLIÉS du dépôt, pas
# seulement la chaîne vide et le littéral `django-insecure-change-me`.
# `.env.example` publie `DJANGO_SECRET_KEY=change_me_generate_with_python_secrets`
# et CLAUDE.md fait de « copy .env.example to .env » LE chemin d'installation :
# cette valeur passait le garde tel quel, donc une instance déployée depuis le
# modèle signait ses JWT avec une chaîne lisible sur GitHub. Le prédicat
# partagé vit dans `placeholders.py` — même définition pour le contrôle système
# QJR423 de `core/checks.py`, jamais deux listes à resynchroniser.
if not _DEBUG_FLAG and placeholders.est_placeholder(SECRET_KEY):
    raise RuntimeError(
        "La variable d'environnement DJANGO_SECRET_KEY est obligatoire en "
        "production, et ne peut pas rester un placeholder publié dans le dépôt "
        "(vide, « django-insecure-change-me », ou toute valeur commençant par "
        "« change_me » — dont le "
        "`change_me_generate_with_python_secrets` de .env.example). Générez "
        "une vraie clé : python -c \"from django.core.management.utils import "
        "get_random_secret_key; print(get_random_secret_key())\"."
    )

if _DEBUG_FLAG and placeholders.est_placeholder(SECRET_KEY):
    warnings.warn(
        "SECRET_KEY par défaut détectée. Générez une vraie clé avec :\n"
        "  python -c \"from django.core.management.utils import "
        "get_random_secret_key; print(get_random_secret_key())\"",
        stacklevel=1,
    )

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = _DEBUG_FLAG

ALLOWED_HOSTS = os.environ.get('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1').split(',')

# Origines de confiance CSRF (obligatoire derrière HTTPS : Django vérifie
# l'Origin des POST). Liste séparée par des virgules, schéma inclus,
# ex. CSRF_TRUSTED_ORIGINS=https://taqinor-os.example.com
CSRF_TRUSTED_ORIGINS = [
    o.strip() for o in os.environ.get('CSRF_TRUSTED_ORIGINS', '').split(',')
    if o.strip()
]

# YHARD1 — chiffrement au repos des champs sensibles (key-gated).
# Clé(s) Fernet (base64url 32 octets) pour ``core.crypto_fields``. Plusieurs
# clés séparées par des virgules → rotation (MultiFernet : la 1re chiffre,
# toutes déchiffrent). VIDE par défaut : les EncryptedCharField/TextField se
# comportent alors EXACTEMENT comme leurs équivalents en clair (aucun
# chiffrement, aucun crash) — comportement octet-identique à l'existant.
# Générer une clé : python -c "from cryptography.fernet import Fernet;
# print(Fernet.generate_key().decode())"
FIELD_ENCRYPTION_KEY = os.environ.get('FIELD_ENCRYPTION_KEY', '')

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    # Third-party apps
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',
    # YAPIC5 — génération de schéma OpenAPI 3 (management command `spectacular`
    # + templates Swagger/ReDoc). Requis par DEFAULT_SCHEMA_CLASS ci-dessous.
    'drf_spectacular',
    # Local apps
    # App de fondation : modèles abstraits, mixins, bus d'événements
    # (core.events), portée des enregistrements (core.scoping) et fondation IA
    # (core.ai — interfaces de fournisseurs IA NO-OP par défaut). Aucun modèle
    # concret → aucune migration. N'importe que vers le bas (import-linter).
    'core',
    'authentication',
    # ODX19 — Achats (bons de commande/réceptions/factures/paiements/retours
    # fournisseur, équivalent Odoo Purchase). Sorti de stock en préservant
    # les tables physiques (SeparateDatabaseAndState). Chargé AVANT stock :
    # le shim de ré-export de stock.models importe apps.achats.models.
    'apps.achats',
    'apps.stock',
    'apps.crm',
    # ODX17 — Facturation (Facture/LigneFacture/Paiement/Avoir/LigneAvoir/
    # FollowupLevel/RelanceLog, équivalent Odoo Invoicing séparé de Sales).
    # Sorti de ventes en préservant les tables physiques
    # (SeparateDatabaseAndState). Chargé AVANT ventes : le shim de ré-export
    # de ventes.models importe apps.facturation.models.
    'apps.facturation',
    'apps.ventes',
    'apps.reporting',
    'apps.parametres',
    'apps.roles',
    'apps.installations',
    'apps.sav',
    'apps.outillage',
    'apps.ged',
    'apps.records',
    'apps.customfields',
    'apps.documents',
    'apps.audit',
    # N97 — import/export réutilisable. Enregistré pour exposer la commande
    # de gestion `export_company_data` (aucun modèle, donc aucune migration).
    'apps.dataimport',
    # N50/N51/N52 — supervision de la production (monitoring) des systèmes
    # installés. Interface fournisseur swappable (no-op par défaut, squelette
    # FusionSolar) ; tout no-ope tant que rien n'est configuré.
    'apps.monitoring',
    # NTMFG1 — Production / MRP II (postes de charge, gammes, ordres de
    # fabrication capacitaires, MRP net, terminal atelier, coût standard).
    'apps.mrp',
    # N75 — moteur de notifications unifié (in-app + canaux existants).
    'apps.notifications',
    # N72 / N73 — moteur d'automatisations sans code (règles + approbations).
    'apps.automation',
    # N89 — API publique REST (clés API, scopes, webhooks signés).
    'apps.publicapi',
    # ODX9/ODX10 — Marketing (Email/SMS Marketing + Automation + Surveys +
    # Events + fidélité). Sorti de compta en préservant les tables physiques
    # (SeparateDatabaseAndState). Chargé AVANT compta : le shim de ré-export
    # de compta.models importe apps.marketing.models.
    'apps.marketing',
    # ODX11 — Appels d'offres (marchés publics/privés, FG222–227). Sorti de
    # compta en préservant les tables physiques (SeparateDatabaseAndState).
    # Chargé AVANT compta : le shim de ré-export de compta.models importe
    # apps.ao.models.
    'apps.ao',
    # CAL4 — Calepinage autonome (conception de toiture pour un lead, un
    # client ou un devis). Module additif : il ne remplace pas l'atelier 3D
    # ventes.
    'apps.calepinage',
    # ODX12 — Portail self-service client (FG228–233). Sorti de compta en
    # préservant les tables physiques (SeparateDatabaseAndState). Chargé AVANT
    # compta : le shim de ré-export de compta.models importe apps.portail.models.
    'apps.portail',
    # ODX15 — Notes de frais & indemnités (FG135/136 + ZACC6/XACC27/XACC28).
    # Sorti de compta en préservant les tables physiques
    # (SeparateDatabaseAndState, db_table 'compta_*' figé). Chargé AVANT compta :
    # le shim de ré-export de compta.models importe apps.frais.models. Le
    # POSTING COMPTABLE reste, lui, dans apps.compta.services.
    'apps.frais',
    # FG107-FG121 — Comptabilité générale (plan CGNC, journaux, écritures en
    # partie double, états de synthèse). Auto-écritures OFF par défaut.
    'apps.compta',
    # FLOTTE1 — Gestion de flotte (véhicules immatriculés + engins roulants).
    # Module interne multi-société, entièrement additif.
    'apps.flotte',
    # AG1 — Catalogue d'actions agentiques (déclarées en code, aucun modèle).
    # Expose ce que l'agent peut proposer au caller, filtré par permission +
    # société. Métadonnées seulement ; l'exécution re-vérifie côté endpoint.
    'apps.agent',
    # Group S — Messagerie interne d'équipe (« Discuss ») : DM + canaux,
    # pièces jointes/voix, mentions, réactions, partage d'enregistrement.
    # Multi-tenant strict ; temps réel par polling (pas de WebSocket en v1).
    'apps.chat',
    # Modules ERP greenfield (fondations) — multi-société, additifs, scopés
    # société côté serveur. RH (dossier employé master DC29), Paie (paramètres
    # CNSS/AMO/IR), Gestion de projet (multi-chantiers), Contrats (CLM), QHSE
    # (NCR/CAPA), Base de connaissances, Réclamations & litiges.
    'apps.rh',
    'apps.paie',
    'apps.gestion_projet',
    'apps.contrats',
    'apps.qhse',
    'apps.kb',
    'apps.litiges',
    # Groupe NTESG — Reporting ESG/durabilité consolidé (périodes figées,
    # agrégation cross-app EN LECTURE via selectors.py, catalogue GRI-lite,
    # rapports PDF/xlsx, trajectoires d'objectifs). Lit qhse/flotte/rh en
    # lecture seule ; ne réécrit jamais leurs données sources.
    'apps.esg',
    # XPOS1 — Vente comptoir (point of sale, accessoires).
    'apps.pos',
    # ARC17 — Répertoire unifié des tiers (res.partner). COUCHE FONDATION :
    # ne dépend d'aucune app de domaine ; les domaines la référenceront
    # (ARC18/19). Contrat import-linter `tiers-is-a-base-layer`.
    'apps.tiers',
    # NTSEC — Fondation Identité & accès (SSO/SCIM/politiques réseau &
    # session). N'importe aucune app métier ; scopée société côté serveur.
    # NTSEC11 y livre l'allowlist IP/CIDR (NetworkPolicy + middleware inerte
    # par défaut).
    'apps.identity',
    # NTSEC19/20 — Gouvernance des accès (revue d'accès + attestation, SoD).
    'apps.accessreview',
    # XPLT21 — Softphone VoIP intégré (SIP/WebRTC, gated). Interface
    # fournisseur SWAPPABLE (NoOp par défaut) — additif, company-scopé.
    'apps.voip',
    # Groupe ENG — Moteur publicitaire Meta Ads dans l'ERP (miroirs,
    # propose→approuve→applique, création TOUJOURS PAUSED). App satellite
    # multi-société ; tout no-ope sans token/clé configuré.
    'apps.adsengine',
    # Groupe NTDMO — Onboarding produit (checklist « Premiers pas », tours).
    # App légère : catalogue d'items global + avancement company-scopé, auto-
    # complété via le bus core.events (jamais d'import cross-app des modèles).
    'apps.onboarding',
    # NTCRM1 — Moteur de territoires (règles d'affectation round-robin par
    # territoire géo/segment/secteur). Additif, company-scopé, aucune
    # dépendance sur les modèles crm (lecture/écriture via imports fonction-
    # locaux + selectors.py côté crm, jamais un import module-level).
    'apps.territoires',
    # NTCRM8 — Contacts multi-rôles par client (organigramme d'achat).
    # Additif : ContactClient référence crm.Client par FK STRING, ne retire
    # rien aux champs contact existants sur Client (comportement inchangé).
    'apps.contacts',
    # Groupe NTCPQ — CPQ (Configure-Price-Quote) enterprise : options/
    # contraintes produit, moteur de règles, offres groupées, listes de prix
    # multi-segment, approbations de remise, configurateur guidé, clauses/CGV.
    # App satellite en aval de ventes ; string-FK vers ventes/stock/crm.
    'apps.cpq',
    # NTAGR1 — Vertical Agriculture (exploitations, parcelles, campagnes
    # culturales, intrants, main d'œuvre saisonnière). Multi-société,
    # additif ; intrants liés à apps.stock via string-ref (jamais dupliqué).
    'apps.agriculture',
    # Groupe NTPRO — Vertical immobilier & facilities (patrimoine, baux,
    # quittancement, GMAO bâtiment). App satellite multi-société ; aucune
    # écriture Facture ici (délègue à apps.ventes.services).
    'apps.immobilier',
    # Groupe NTHOT — Vertical hôtellerie & restauration (plan de chambres,
    # réservations, check-in/out, folio client unifié, housekeeping). Nouvelle
    # app greenfield, multi-société, additive.
    'apps.hospitality',
    # Groupe NTCON — Vertical BTP/EPC vendable : réserves géo-localisées sur
    # plan, RFI, visas de documents techniques, journal de chantier,
    # avenants, DGD. Nouvelle app greenfield, additive.
    'apps.btp_chantier',
    # NTEXT13 — registre de packages d'extension (marketplace interne no-code).
    # Catalogue READ-ONLY (registre global) ; installation par tenant hors
    # périmètre de ce lot (NTEXT14, non construite ici).
    'apps.extensions',
    # NTSAN1 — Santé (cabinet/clinique) : agenda multi-praticiens, admission,
    # nomenclature d'actes, facturation patient/tiers payant. Additive,
    # scopée société côté serveur ; aucune donnée médicale clinique stockée.
    'apps.sante',
    # Groupe NTIDE — Boîte à idées interne, campagnes d'innovation ciblées et
    # canal de feedback produit in-app. Additif, company-scopé ; le chatter
    # réutilise records.Activity (ARC8), aucun modèle *Activity maison.
    'apps.innovation',
    # Groupe NTCRD — Gestion du crédit client (limite de crédit, credit hold,
    # scoring, assurance-crédit, exposition consolidée). Foundation-adjacent :
    # ne modifie AUCUN modèle ventes/crm existant, string-FK uniquement.
    'apps.credit',
    # Groupe NTFPA — FP&A entreprise : cycles budgétaires par département,
    # prévisions glissantes, scénarios what-if, variance analysis. DISTINCT
    # du budget micro par chantier (gestion_projet.BudgetProjet, PROJ21/22).
    'apps.fpa',
    # Groupe NTMIG — Kits de migration ERP sortants (Odoo/Sage/Excel) : projets
    # + lots par entité + rapport de réconciliation obligatoire. Le chargement
    # est DÉLÉGUÉ à apps.dataimport (jamais un 2e importateur) ; aucune
    # écriture SQL vers Odoo (règle #1).
    'apps.migration',
    # Groupe NTJUR — Affaires juridiques (contentieux/précontentieux) :
    # dossiers, parties, audiences, prescriptions, conseils externes,
    # budget et provisions PROPOSÉES. Distincte de `litiges` (réclamation
    # client) et de `contrats` (CLM) — string-FK uniquement vers elles.
    'apps.juridique',
    # Groupe NTDOC (P2) — Salles de données sécurisées : collections
    # thématiques de documents GED ouvertes à des viewers NOMMÉS (lien et
    # expiration par personne, filigrane par viewer, journal de consultation).
    # Ne duplique aucun document : string-FK vers `ged` uniquement.
    'apps.datarooms',
    # Groupe NTASS — Registre des assurances & sinistres d'entreprise (RC pro,
    # décennale, multirisque, cyber, homme-clé) ; distinct des polices/sinistres
    # véhicule (flotte) et des cautions bancaires marché (compta).
    'apps.assurances',
    # Groupe NTADM — Administration enterprise. `apps.entites` : hiérarchie
    # d'entités intra-tenant (holding/filiale/agence), additive, aucun modèle
    # métier existant ne la référence encore (NTADM2 hors périmètre).
    'apps.entites',
    # Groupe NTADM — `apps.adminops` : health score, licences/sièges
    # (lecture), sandbox, packages de config, adoption, annonces produit,
    # diagnostic/support. Regroupe plusieurs sous-domaines admin plutôt que
    # de créer 5+ micro-apps.
    'apps.adminops',
    # NTEDU1 — Éducation (établissement scolaire) : structure année/niveau/
    # classe, dossier famille/élève, inscriptions (liste d'attente), scolarité
    # (grille tarifaire/remises/échéancier), présences, matières. Additive,
    # scopée société côté serveur.
    'apps.education',
    # NTUX1 — Vues sauvegardées serveur (personnelles/partagées), fondation de
    # la couche UX power-user (NTUX2-11). Additive, company-scopée.
    'apps.uxviews',
    'apps.transport',
    # NTUX7 — Corbeille transverse 30 jours : UNE table `ElementSupprime` pour
    # tout le repo, alimentée par l'événement `core.events.record_soft_deleted`
    # (aucune app émettrice n'importe la corbeille). Additive, company-scopée.
    'apps.trash',
    # NTMOB1 — File d'attente hors-ligne MULTI-MODULE : une table
    # `OfflineOperation` + un point de synchro unique qui rejoue chaque
    # opération vers le `services.py` de l'app visée (idempotence par clé
    # client). Additive, company-scopée.
    'apps.offlinesync',
    # Groupe NTMAR — Facturation électronique DGI (schéma XML derrière flag,
    # dry-run/réel), scaffold de signature électronique et file d'attente de
    # transmission Simpl inerte (gated, voir EINVOICE_ENABLED).
    'apps.einvoice',
    # Groupe NTMAR — Calendrier fiscal marocain, attestations tenant, registre
    # UBO et veille réglementaire actionnable.
    'apps.fiscal',
    # Groupe NTAI — couche AI-first posée AU-DESSUS de la fondation `core.ai`
    # (fournisseurs OCR/STT/LLM key-gated, NO-OP-safe) : copilotes contextuels
    # qui PROPOSENT des brouillons (jamais d'écriture métier implicite) et
    # surveillance des modèles. Sans clé, chaque surface dégrade proprement.
    'apps.ai_governance',
    # Groupe NTAI — conversations commerciales enregistrées : téléversement
    # d'un appel, transcription asynchrone key-gated (STT) puis analyse du
    # transcript. App DISTINCTE d'`ai_governance` (sa chaîne de migrations lui
    # appartient) ; rattachement CRM par FK déclarée en CHAÎNE uniquement.
    'apps.conversation_ai',
    # Groupe VAO — Veille appels d'offres : le SAS où atterrissent les avis de
    # marché, quelle que soit la porte (portail public, tuyau partenaire,
    # import). App NEUVE et DÉLIBÉRÉMENT DISTINCTE de `apps.ao` : la chaîne de
    # migrations d'`apps.ao` est mono-écrivain et réservée au groupe AOF
    # (`docs/PLAN.md`) — une migration VAO y décalerait toute la chaîne déjà
    # déclarée. Aucun avis ne devient automatiquement un `AppelOffre` : c'est
    # un sas, et c'est un humain qui tranche. Couplage vers `ao` par entier
    # opaque (`appel_offre_id`), jamais par FK.
    'apps.veille_ao',
    # Groupe VTA — Visites techniques terrain, sorties d'`apps.crm` (commande
    # fondateur 2026-09-12) : l'utilisateur qui fait la visite n'a pas l'accès
    # CRM. App NEUVE et distincte d'`apps.installations` (pré-vente rattachée
    # au Lead vs post-vente). Chargée APRÈS `apps.crm` : le move state-only
    # VTA2 recrée les modèles sur les tables `crm_visite*` existantes et la
    # migration crm compagnon doit les retirer de l'état AVANT.
    'apps.visites',
    # Groupe NTLOG — Douane & import/export (docs/plans/PLAN_SUPPLY.md).
    # NTLOG14 seulement (DossierExport) : le volet import (NTLOG10, GARDE
    # WIR80) reste BLOCKED, en conflit avec installations.DossierImport
    # (FG315, hors perimetre d'ecriture de cette lane).
    'apps.douane',
    # NTRET18/19 — Connecteurs Shopify/WooCommerce ([GATED: clé API] — no-op
    # total sans clé en .env). Additive, company-scopée.
    'apps.ecommerce_connect',
    # NTRET12 — Moteur de promotions panier (règles configurables : remise %
    # produit/catégorie, remise montant panier, N-pour-M, plage horaire
    # happy hour). NTRET13 y ajoute les coupons à code unique, NTRET15 les
    # cartes cadeaux. App satellite : `apps/pos/services.py` l'appelle en
    # import fonction-local (jamais l'inverse).
    'apps.promotions',
    # Groupe NTSCM — Planification supply chain (prévision de demande
    # saisonnière, politiques de stock ABC/stock de sécurité, cycle S&OP
    # mensuel) au-dessus de l'exécution `apps.stock` existante.
    'apps.scm',
    # Groupe NTDATA — couche SÉMANTIQUE : une métrique (mrr, dso, marge_brute)
    # se définit UNE fois, company-scopée, et se résout en une requête sur les
    # datasets que les apps métier déclarent (core.data_explorer). N'importe
    # aucun modèle d'app métier : le dataset est désigné par son NOM.
    'apps.semantic',
    # Groupe NTDATA — QUALITÉ DE DONNÉES : règles de validation d'entreprise,
    # complétude par module et dédoublonnage cross-module. Posée sur les
    # datasets déclarés par les apps métier (aucun import de leurs modèles) ;
    # elle MESURE et RAPPORTE, elle ne bloque aucune écriture.
    'apps.dataquality',
    # Groupe NTGRC — GRC & Privacy : registre des risques d'entreprise,
    # contrôles internes, RGPD/loi 09-08 outillé (portail DSR public, journal
    # de destruction, legal hold transverse, violations 72h). ÉTEND le socle
    # `core` (RegistreTraitement/ConsentRecord/DataSubjectRequest + registres
    # `core.dsr` et `core.retention`) — ne le duplique jamais.
    'apps.grc',
    # Groupe NTOBS — page de statut publique multi-région (composants +
    # incidents + post-mortems + historique 90j). Aucun modèle métier
    # importé : lit `core.health.check_services()` via un job beat.
    'apps.statuspage',
    # Groupe NTAI (P3) — MLOps par tenant : versionne les hyperparamètres/
    # seuils des scorers purs `core/*.py` par société (registre + feature
    # store léger). N'importe aucune app métier.
    'apps.mlops',
    'apps.taches',
]

MIDDLEWARE = [
    # YAPIC4 — EN PREMIER : pose request.request_id (échoé/lu depuis
    # X-Request-Id) avant tout le reste de la pile, pour que
    # core.exceptions.taqinor_exception_handler (YAPIC3) et
    # core.observability.RequestObservabilityMiddleware le lisent tous deux.
    'core.middleware.RequestIdMiddleware',
    # ENF1b — URL d'API interne sans route → 404 JSON `ErreurApi`, jamais la
    # page HTML de Django (après RequestIdMiddleware : lit request.request_id).
    'core.middleware.ApiJson404Middleware',
    # NTAPI38-middleware — journalise chaque appel public (`/api/public/…`,
    # `publicapi.ApiCallLog` : latence, statut, request_id) ; APRÈS
    # RequestIdMiddleware dont il lit `request.request_id`. Test de préfixe
    # de chaîne pour tout le reste de l'ERP (aucune requête SQL ajoutée
    # hors `/api/public/`) — voir `apps/publicapi/middleware.py`.
    'apps.publicapi.middleware.PublicApiCallLogMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    # SCA43 / NTPLT16 — mémo de config société PAR REQUÊTE (contextvar). Ouvre un
    # scope de cache autour de chaque requête pour que les accesseurs de config
    # (CompanyProfile/DocumentTemplates/identité/TVA) lisent la config une seule
    # fois quel que soit le nombre de devis sérialisés (dé-N+1 de la liste). Hors
    # requête (Celery/PDF) → aucun scope → comportement historique inchangé.
    'core.request_cache.RequestConfigCacheMiddleware',
    # ODX4 — 404 sur les endpoints d'un module désactivé pour la société.
    # Défaut = actif (aucun 404 nouveau sans toggle). Placé après l'auth Django ;
    # résout lui-même le JWT DRF best-effort (aucun blocage sans jeton valide).
    'core.permissions.DisabledModuleMiddleware',
    # SCA18 — 403 sur les appels API d'un tenant suspendu/en fermeture (défaut
    # actif : aucun blocage sans société non-active). Placé après l'auth Django ;
    # résout le JWT DRF best-effort, superuser + endpoints /auth exemptés.
    # Porte la requête courante pour la capture du Journal d'activité (Feature G).
    'apps.audit.middleware.AuditActorMiddleware',
    # QJEQUIPE4 — après la vue, retient (société, plateforme, IP) de chaque
    # appel API authentifié pendant 2 h : une ouverture publique de proposition
    # qui présente le même triplet est une lecture ÉQUIPE (navigateur intégré
    # WhatsApp sans cookie), jamais une lecture client. Anonyme → no-op.
    'apps.crm.middleware.EquipeIpMiddleware',
    # NTPLT1 — pose le GUC Postgres app.current_company par requête (fondation
    # RLS, défense en profondeur multi-tenant). NO-OP TOTAL sans le flag env
    # POSTGRES_RLS_ENABLED=1 (défaut OFF) : aucune requête SQL supplémentaire.
    'core.tenant_context.TenantContextMiddleware',
    # NTSEC11 — allowlist IP/CIDR par société. INERTE par défaut : ne bloque
    # ni ne journalise rien tant qu'une société n'a pas de NetworkPolicy en
    # mode monitor/enforce. Endpoints publics jamais soumis.
    'apps.identity.middleware.NetworkPolicyMiddleware',
    # NTPLT43/44/51 — observabilité par requête (request_id, contexte tenant,
    # durée). Placé en DERNIER : mesure la durée au plus près de la vue. OPT-IN —
    # sans LOG_FORMAT=json / SLOW_REQUEST_MS / scrape /metrics, il ne fait que
    # poser un contextvar + deux lectures d'horloge (coût négligeable) et pose
    # l'en-tête X-Request-ID sur la réponse.
    'core.observability.RequestObservabilityMiddleware',
]

ROOT_URLCONF = 'erp_agentique.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
    {
        # Moteur Jinja2 pour les templates PDF (WeasyPrint)
        'BACKEND': 'django.template.backends.jinja2.Jinja2',
        'DIRS': [BASE_DIR / 'templates' / 'pdf'],
        'APP_DIRS': False,
        'OPTIONS': {
            'environment': 'erp_agentique.jinja2.environment',
        },
    },
]

WSGI_APPLICATION = 'erp_agentique.wsgi.application'

# Database
# YOPSB7 — CONN_MAX_AGE : sans lui, chaque requête HTTP/Celery ouvre/ferme une
# connexion Postgres. Avec plusieurs workers Django (threads) + workers Celery
# + FastAPI, on peut approcher `max_connections` sous charge. `CONN_MAX_AGE`
# (secondes, 0=désactivé/comportement historique) réutilise les connexions ;
# `CONN_HEALTH_CHECKS` revalide la connexion avant réemploi (évite de servir
# une connexion morte après un redémarrage Postgres). Pilotable par env :
# DB_CONN_MAX_AGE (défaut 60s). Voir docs/CODEMAP.md §7 pour la formule
# (répliques × workers × threads) < max_connections.
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': os.environ.get('DB_NAME', 'erp_db'),
        'USER': os.environ.get('DB_USER', 'erp_user'),
        'PASSWORD': os.environ.get('DB_PASSWORD', 'erp_password'),
        'HOST': os.environ.get('DB_HOST', 'db'),
        'PORT': os.environ.get('DB_PORT', '5432'),
        'CONN_MAX_AGE': int(os.environ.get('DB_CONN_MAX_AGE', '60')),
        'CONN_HEALTH_CHECKS': True,
        # NTPLT18 — statement_timeout par défaut au niveau connexion. Sans lui,
        # une requête ORM folle (jointure oubliée, LIKE non indexé sur des
        # millions de lignes) peut épingler un worker gunicorn indéfiniment.
        # Postgres tue tout statement dépassant ce délai (ms) — le worker se
        # libère au lieu de geler. Pilotable par DB_STATEMENT_TIMEOUT_MS (défaut
        # 30 000 = 30 s) ; 0 = désactivé (comportement historique). Les jobs
        # légitimement longs élargissent explicitement le délai via
        # `core.db_guards.statement_timeout()` (SET LOCAL). Les dumps/restores
        # passent par pg_dump/pg_restore (subprocess) et ne sont donc PAS
        # soumis à cette OPTION — aucun risque de les tronquer.
        #
        # `jit=off` (mesuré le 04/12/2026), dans la même option. Postgres
        # « compile » avant de l'exécuter toute requête dont le coût ESTIMÉ
        # dépasse 100 000. Celle de la liste des leads (≈ 300 colonnes, des
        # sous-requêtes par ligne) franchit ce seuil dès la page 7 de 50, et la
        # compilation coûte plus cher que la requête : en production 457 ms
        # avec, 69 ms sans (page 7), 549 → 156 ms (page 15), 471 → 97 ms (page 4
        # de 200) — soit ~0,4 s perdue sur 9 des 15 pages que l'écran des leads
        # charge à chaque ouverture. Au-delà d'un coût de 500 000 (≈ 1 700 leads
        # dans la liste en production, 708 ce jour-là) Postgres ajoute
        # l'optimisation complète : ~4 s PAR page, mesuré sur la base de charge
        # à 5 000 leads (page 100 seule : 4 064 ms, run 47371887764). C'est ce
        # qui tenait le test de charge hebdomadaire au rouge : à 20
        # utilisateurs, processeur à 100 % et p95 de 14 000 ms avec ; processeur
        # à ~25 %, p95 de 430 ms et 0 échec sur 2 909 requêtes sans (run
        # 47375354272). La compilation ne sert qu'aux longues requêtes
        # analytiques ; un traitement qui en a besoin la rallume pour lui seul
        # (`SET LOCAL jit = on`).
        'OPTIONS': {
            'options': (
                f"-c statement_timeout="
                f"{int(os.environ.get('DB_STATEMENT_TIMEOUT_MS', '30000'))}"
                " -c jit=off"
            ) if int(os.environ.get('DB_STATEMENT_TIMEOUT_MS', '30000')) > 0 else '-c jit=off',
        },
    }
}

# NTPLT3 — Rôle applicatif non-BYPASSRLS pour le RUNTIME quand RLS est actif.
#
# Quand POSTGRES_RLS_ENABLED=1 ET DB_APP_USER est défini, le process WEB
# (gunicorn, uvicorn, `manage.py runserver`) se connecte avec le rôle
# APPLICATIF (app_rls, sans BYPASSRLS — cf. backend/db/rls_roles.sql) : il est
# alors PHYSIQUEMENT soumis aux policies RLS (NTPLT2), et le GUC
# app.current_company (NTPLT1, posé par requête — ADEP30) décide des lignes
# visibles. Une fuite cross-tenant devient impossible même via SQL brut.
#
# ADEP7 — WEB SEULEMENT. Tout le reste (workers et beat Celery, et TOUTE
# commande `manage.py` : migrations, seed, dumps, `rls`, `audit_coherence`,
# `publier_documents_meryem`, tests…) reste sur le rôle OWNER : aucune tâche
# Celery n'est décorée `tenant_task` et aucune commande ne pose le GUC tenant,
# donc sous app_rls elles ne verraient AUCUNE ligne. Avant ADEP7 la règle était
# une liste d'exceptions (`_OWNER_COMMANDS`, 15 commandes + préfixe `seed`) :
# Celery et toute commande hors liste prenaient app_rls. Défaut OFF : sans le
# flag, la config est byte-identique à ci-dessus (l'owner partout).
_RLS_ENABLED = os.environ.get('POSTGRES_RLS_ENABLED', '0') == '1'
_DB_APP_USER = os.environ.get('DB_APP_USER', '').strip()


def _commande_manage() -> bool:
    """True si l'invocation courante est `manage.py <commande>`."""
    argv = sys.argv
    return len(argv) >= 2 and 'manage.py' in (argv[0] or '')


def _process_web() -> bool:
    """ADEP7 — True pour le process qui SERT les requêtes HTTP : gunicorn,
    uvicorn, ou `manage.py runserver`. Pur argv : relancer le même process
    donne le même rôle."""
    argv = sys.argv
    if _commande_manage():
        return argv[1] == 'runserver'
    exe = os.path.basename((argv[0] if argv else '') or '').lower()
    chemin = ((argv[0] if argv else '') or '').replace('\\', '/').lower()
    return any(nom in exe or f'/{nom}/' in chemin
               for nom in ('gunicorn', 'uvicorn'))


def _running_owner_command() -> bool:
    """True pour une commande de gestion `manage.py <cmd>` (hors runserver) :
    elle se connecte en DIRECT au rôle owner (jamais via pgbouncer, jamais en
    app_rls). Hors manage.py (gunicorn/celery) → False."""
    return _commande_manage() and sys.argv[1] != 'runserver'


if _RLS_ENABLED and _DB_APP_USER and _process_web():
    DATABASES['default']['USER'] = _DB_APP_USER
    DATABASES['default']['PASSWORD'] = os.environ.get('DB_APP_PASSWORD', '')

# NTPLT58 — pgbouncer OPTIONNEL (transaction pooling). Opt-in : quand
# PGBOUNCER=1, le service RUNTIME (gunicorn/celery/fastapi) se connecte via le
# pooler `pgbouncer` (service compose derrière le profil `scale`) au lieu de la
# DB directe. En transaction pooling, deux réglages sont OBLIGATOIRES (SCA14) :
# aucune connexion persistante (CONN_MAX_AGE=0) et aucun curseur serveur
# (DISABLE_SERVER_SIDE_CURSORS) — sinon corruption inter-requêtes sur une
# connexion serveur multiplexée. Le GUC tenant RLS (NTPLT1-4) reste compatible
# car posé en SET LOCAL par transaction (chaque transaction repose son GUC).
#
# Les commandes OWNER (migrate, dumps, seed, tests…) restent TOUJOURS sur la DB
# DIRECTE — le DDL et les curseurs serveur cassent sous le pooler — via
# `_running_owner_command()` (toute commande manage.py hors runserver). Défaut OFF :
# sans PGBOUNCER=1, la config est byte-identique (hôte DB direct partout).
if os.environ.get('PGBOUNCER') == '1' and not _running_owner_command():
    DATABASES['default']['HOST'] = os.environ.get('PGBOUNCER_HOST', 'pgbouncer')
    DATABASES['default']['PORT'] = os.environ.get('PGBOUNCER_PORT', '6432')
    DATABASES['default']['CONN_MAX_AGE'] = 0
    DATABASES['default']['DISABLE_SERVER_SIDE_CURSORS'] = True

# YHARD9 — réplica de LECTURE analytique OPTIONNEL (key-gated). Le BI embarqué
# (apps/reporting, apps/monitoring, core/data_explorer) agrège aujourd'hui
# DIRECTEMENT sur la base transactionnelle `default` : un pivot/dashboard lourd
# contend avec la charge OLTP. On expose une base `replica` séparée + un routeur
# (`core.analytics_db.AnalyticsRouter`) qui n'affecte QUE les lectures marquées
# via `core.analytics_db.analytics_queryset(qs)`.
#
# DÉFAUT OFF, STRICT : sans DB_REPLICA_HOST on n'ajoute AUCUN alias `replica`.
# `DATABASES` ne contient donc que `default` — les tests (qui ne configurent
# jamais de réplica) ont exactement une base, et `analytics_queryset` est un
# no-op qui n'ouvre JAMAIS de connexion `replica`. Byte-identique à l'existant.
#
# Placé APRÈS les mutations RLS/pgbouncer ci-dessus pour hériter du `default`
# final (rôle applicatif, hôte) quand un réplica physique est fourni.
_DB_REPLICA_HOST = os.environ.get('DB_REPLICA_HOST', '').strip()
if _DB_REPLICA_HOST:
    _replica = dict(DATABASES['default'])
    _replica['HOST'] = _DB_REPLICA_HOST
    _replica['PORT'] = os.environ.get('DB_REPLICA_PORT', DATABASES['default']['PORT'])
    _replica['NAME'] = os.environ.get('DB_REPLICA_NAME', DATABASES['default']['NAME'])
    _replica['USER'] = os.environ.get('DB_REPLICA_USER', DATABASES['default']['USER'])
    _replica['PASSWORD'] = os.environ.get(
        'DB_REPLICA_PASSWORD', DATABASES['default']['PASSWORD'])
    # Réplica = lecture seule : jamais de test DB propre ni de DDL — sous `test`
    # il MIROIRe `default` (base transactionnelle unique). Ce chemin ne s'active
    # QUE si DB_REPLICA_HOST est explicitement fourni pour un run de test dédié.
    _replica['TEST'] = {'MIRROR': 'default'}
    DATABASES['replica'] = _replica

# Routeur : interdit toute écriture / migration vers `replica` ; le routage des
# LECTURES analytiques reste EXPLICITE (via analytics_queryset), jamais un
# détournement global de tous les reads. Inoffensif avec une seule base.
DATABASE_ROUTERS = ['core.analytics_db.AnalyticsRouter']

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# Custom User Model
AUTH_USER_MODEL = 'authentication.CustomUser'

# Internationalization
LANGUAGE_CODE = 'fr-fr'
# AUD836 — le fuseau ACTIF est celui du métier, pas celui du serveur.
#
# Django vivait en UTC pendant que le métier ET le scheduler vivaient à
# Casablanca (`erp_agentique/celery.py` : « toute la logique de temps des jobs
# raisonne en Africa/Casablanca ; on planifie donc aussi le scheduler dans ce
# fuseau »). `timezone.localdate()` rendait donc la date UTC PARTOUT, et le
# Maroc étant à UTC+1 la majeure partie de l'année, la bascule de jour avait
# lieu à 01 h 00 locale : un paiement carte capturé à 00 h 30 heure du Maroc
# était daté DE LA VEILLE (`apps/ventes/receivers.py`, `date_paiement=
# timezone.localdate()`), et le balayage des factures en retard
# (`apps/automation/beat_tasks.py`, `date_echeance__lt=timezone.localdate()`)
# changeait de jour une heure trop tard. Tout marqueur d'idempotence ou rapport
# « du jour » clé-daté partageait le décalage.
#
# `USE_TZ = True` reste vrai : la base continue de STOCKER en UTC — seule
# l'interprétation locale change. `core.dates.aujourd_hui_local` (CRX26) reste
# le point de passage explicite du « aujourd'hui » métier ; les deux disent
# désormais la même chose au lieu de se contredire une heure par nuit.
TIME_ZONE = 'Africa/Casablanca'
USE_I18N = True
USE_TZ = True

# Static files
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# YOPSB14 — limites d'upload applicatives (Django) alignées sur
# `client_max_body_size 15m` déjà posé dans backend/nginx/nginx.conf. Sans
# elles, Django n'a AUCUNE limite propre : un upload énorme accepté par
# nginx pourrait épuiser la mémoire du worker (bufferisation complète avant
# rejet). 15 Mo = 15 * 1024 * 1024 octets, pilotable par env pour un futur
# réglage sans redéploiement de code.
DATA_UPLOAD_MAX_MEMORY_SIZE = int(
    os.environ.get('DATA_UPLOAD_MAX_MEMORY_SIZE', str(15 * 1024 * 1024)))
FILE_UPLOAD_MAX_MEMORY_SIZE = int(
    os.environ.get('FILE_UPLOAD_MAX_MEMORY_SIZE', str(15 * 1024 * 1024)))
DATA_UPLOAD_MAX_NUMBER_FIELDS = int(
    os.environ.get('DATA_UPLOAD_MAX_NUMBER_FIELDS', '2000'))

# Django REST Framework
REST_FRAMEWORK = {
    # ENF (D2, décision fondateur 09/10) : les vues sans fichier n'acceptent
    # que du JSON — le client de test envoie donc du JSON par défaut ; les
    # tests d'upload fixent explicitement format='multipart'.
    'TEST_REQUEST_DEFAULT_FORMAT': 'json',
    # ADCG61 — DRF 3.18 sert par défaut les erreurs d'un sérialiseur `many`
    # en dict indexé ({"0": {...}}) ; le contrat publié (contract_samples,
    # écrans, IdInconnu404ImbriquesMixin) est la LISTE de DRF 3.15 ([{...}, {}]).
    # Le reste de la parité 3.15 vit dans core/drf_compat.py.
    'LIST_SERIALIZER_ERRORS_AS_DICT': False,
    # ENF11 — un corps JSON qui n'est pas un objet : 400, jamais AttributeError.
    'DEFAULT_CONTENT_NEGOTIATION_CLASS': 'core.parseurs.NegociationCorpsObjet',
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'authentication.cookie_auth.CookieJWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'authentication.permissions.IsAuthenticatedInterne',
    ),
    # YAPIC1 — pagination partagée avec plafond dur : page_size=50 par défaut,
    # ``?page_size=`` autorisé, max_page_size=200 (plafond serveur). L'enveloppe
    # count/next/previous/results reste identique à DRF.
    'DEFAULT_PAGINATION_CLASS': 'core.pagination.StandardPagination',
    # ENF1b — OPTIONS ne répond jamais 500 sur une action de liste PUT/PATCH
    # ou une vue sans `serializer_class` (core/metadata.py).
    'DEFAULT_METADATA_CLASS': 'core.metadata.TaqinorMetadata',
    'PAGE_SIZE': 50,
    # YAPIC2 — backends de tri/recherche par défaut. Toute vue qui déclare son
    # PROPRE `filter_backends` (37/97 aujourd'hui) N'EST PAS affectée (un
    # attribut de classe explicite masque toujours ce défaut) ; les ~60
    # restantes gagnent un tri/recherche standard là où il n'y en avait
    # AUCUN. `ordering_fields`/`search_fields` restent None par défaut sur
    # ces vues (DRF n'active alors ni tri ni recherche réels — seule une vue
    # qui pose explicitement `ordering_fields`/`search_fields` les active) ;
    # `scripts`/`tests/test_api_ordering_whitelist.py` (YAPIC2) garde qu'une
    # vue posant `OrderingFilter` (explicitement OU via ce défaut) ET
    # `ordering_fields` NE SOIT JAMAIS `'__all__'` ou implicite.
    'DEFAULT_FILTER_BACKENDS': (
        'rest_framework.filters.OrderingFilter',
        'rest_framework.filters.SearchFilter',
    ),
    # NTPLT42 — throttle applicatif PAR TENANT posé en défaut global : protège
    # l'instance partagée du script fou d'UN client sans toucher les autres. Le
    # budget vient de DEFAULT_THROTTLE_RATES['tenant'] (env TENANT_RATE_LIMIT).
    # Rate None (env '0'/vide, ou sous les tests) = throttle inactif → aucun
    # changement de comportement. Les surfaces anonymes (login/register) gardent
    # leurs throttles dédiés (le throttle tenant se désactive sans société).
    'DEFAULT_THROTTLE_CLASSES': (
        'core.throttling.TenantRateThrottle',
    ),
    # Fix 1 : taux de throttle par scope (appliqués per-view)
    'DEFAULT_THROTTLE_RATES': {
        # 5 tentatives/min par IP sur /token/. Env LOGIN_RATE_LIMIT : la
        # matrice e2e (une IP, plusieurs comptes portail, workers en
        # parallèle) l'épuisait en 429 — relevé par les SEULS jobs e2e de la
        # CI, jamais en prod (variable absente = 5/minute, byte-identique).
        'login': (os.environ.get('LOGIN_RATE_LIMIT', '').strip()
                  or '5/minute'),
        'register': '3/hour',  # 3 inscriptions/h par IP sur /register/
        # N89 — débit de l'API publique, par CLÉ d'API (pas par IP).
        'publicapi': '120/minute',
        # XGED7 — dépôt public par jeton (GED), par IP + jeton.
        'ged_public_depot': '30/minute',
        # XPLT4 — webhook entrant automatisation, par jeton.
        'automation_webhook': '60/minute',
        # XSAL8 — scan de carte de visite (OCR), par utilisateur authentifié.
        'crm_ocr_scan': '20/hour',
        # Groupe NTAI — copilotes IA génératifs (brouillons), par utilisateur
        # authentifié : borne le coût LLM d'un clic répété.
        'ai_copilote': '60/hour',
        # Groupe NTAI — transcription d'un mémo vocal (STT, plus coûteux).
        'ai_transcription': '20/hour',
        # QX41 — scopes des throttles publics jusqu'ici codés inline, désormais
        # source de vérité UNIQUE ici (les classes lisent settings en priorité,
        # repli sur leur défaut). ``public_sharelink`` : liens publics
        # devis/facture/proposition (par IP+jeton) ; ``public_livechat`` :
        # ouverture de session chat public (par IP).
        'public_sharelink': '30/minute',
        'public_livechat': '30/minute',
        # NTAPI19 — émission d'un jeton OAuth2 client_credentials. SEULE
        # surface de l'API publique où un secret peut être deviné (l'endpoint
        # s'authentifie lui-même) : throttle par IP volontairement serré, très
        # au-dessus d'un usage légitime (un client échange son secret une fois
        # par heure, pas 20 fois par minute).
        'publicapi_oauth_token': '20/minute',
        # NTRET3 — PIN de verrouillage rapide caissier (POS). Cette entrée
        # existe uniquement pour que ``SimpleRateThrottle.get_rate()`` ne lève
        # pas ``ImproperlyConfigured`` (le scope doit être présent) — la
        # valeur elle-même est IGNORÉE : ``PinCaissierThrottle.parse_rate``
        # (apps/pos/views.py) câble en dur 5 tentatives / 5 minutes (300 s),
        # une granularité que le format natif DRF (minute/heure/jour) ne
        # peut pas exprimer.
        'pos_pin_caissier': '5/5min',
        # YJPB1 — journal des problèmes vécus par les utilisateurs
        # (frontend/src/lib/journalProblemes.js), PAR UTILISATEUR. Un
        # écran qui boucle en erreur peut en émettre des dizaines par
        # seconde ; 120/min reste très au-dessus d'un usage réel (le
        # navigateur dédoublonne déjà) tout en bornant l'écriture.
        'problemes_client': (
            os.environ.get('PROBLEMES_CLIENT_RATE_LIMIT', '').strip()
            or '120/minute'),
        # NTPLT42 — budget par société (env TENANT_RATE_LIMIT, défaut 1200/min).
        # '0'/vide → None = throttle tenant désactivé (rempli plus bas, après la
        # définition de TESTING, où il est forcé off pour ne pas fausser la suite).
        'tenant': None,
    },
    # YDATA9 — DRF sérialise déjà les `Decimal` en string par défaut (c'est
    # la valeur par défaut de DRF), mais rien ne le VERROUILLAIT explicitement
    # dans ce repo : un changement accidentel de ce réglage romprait la
    # précision des montants à la frontière API (un float JSON perd des
    # décimales). Posé explicitement pour que ce comportement soit un choix
    # documenté, testé, jamais un défaut implicite qui pourrait dériver.
    'COERCE_DECIMAL_TO_STRING': True,
    # YAPIC3 — enveloppe d'erreur unifiée : {"error": {"code","message",
    # "fields","request_id"}} sur TOUTE réponse d'erreur DRF (y compris les
    # exceptions non reconnues, repliées en 500 server_error). Ne change
    # jamais le statut HTTP ni la sémantique tenant — reformate seulement le
    # corps de réponse.
    'EXCEPTION_HANDLER': 'core.exceptions.taqinor_exception_handler',
    # YAPIC5 — schéma OpenAPI 3 auto-généré (drf-spectacular) : remplace le
    # AutoSchema DRF par défaut pour que /api/schema/ + Swagger/ReDoc reflètent
    # RÉELLEMENT les viewsets enregistrés (FG105 = page FR écrite à la main,
    # ne bouge pas, reste la doc de référence de l'API PUBLIQUE api/public/).
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    # YAPIC7 — stratégie de versionnement UNIQUE et documentée
    # (docs/api-conventions.md). URLPathVersioning : `request.version` vaut
    # 'v1' sur TOUTE vue, ancienne ('api/django/...') ou nouvelle
    # ('api/v1/...') — AUCUNE route ne capture de segment `<version>` dans
    # l'URL (préfixes littéraux dans erp_agentique/urls.py, délibérément :
    # une capture injecterait un kwarg `version` dans chaque vue), donc
    # `URLPathVersioning.determine_version` retombe systématiquement sur
    # DEFAULT_VERSION. Le comportement de rejet d'une version hors
    # ALLOWED_VERSIONS (propre, via `exceptions.NotFound`, jamais une 404
    # Django brute) est prouvé en isolation par
    # tests/test_api_versioning.py — pas par une route réelle.
    'DEFAULT_VERSIONING_CLASS': 'rest_framework.versioning.URLPathVersioning',
    'DEFAULT_VERSION': 'v1',
    'ALLOWED_VERSIONS': ('v1',),
}

# ENFP (décision fondateur D1, 09/10/2026) — un paramètre de requête NON déclaré
# au schéma OpenAPI de l'opération est refusé (400 `unknown_query_parameter`
# nommant le paramètre). Voir `core/parametres_requete.py`. FAUX par défaut tant
# que la garde « paramètres envoyés par le frontend ⊆ schéma » n'est pas verte
# (≈50 apps hors des lanes ENF3-ENF10 non balayées) : le job api-fuzz l'allume
# (env API_QUERY_PARAMS_STRICT=1) et les tests ENFP le forcent via
# override_settings. Ensuite : vrai en tests/CI, puis en production.
API_QUERY_PARAMS_STRICT = os.environ.get('API_QUERY_PARAMS_STRICT', '0') == '1'

# YAPIC5 — réglages drf-spectacular. COMPONENT_SPLIT_REQUEST distingue les
# schémas Request/Response (champs read_only exclus du corps de requête dans
# le schéma généré). SERVE_PERMISSIONS gate /api/schema/, /api/docs/ et
# /api/redoc/ derrière un compte INTERNE (ni anonyme, ni compte client,
# fournisseur ou partenaire : c'est la carte de toute l'API).
# SORT_OPERATIONS désactivé pour préserver l'ordre naturel de
# `erp_agentique/urls.py` (plus lisible par app).
SPECTACULAR_SETTINGS = {
    'TITLE': 'TAQINOR OS — API',
    'DESCRIPTION': (
        "Schéma OpenAPI 3 auto-généré des ViewSets DRF de l'ERP interne "
        "(api/django/...). L'API publique par clé (api/public/...) garde sa "
        "propre page de référence FR écrite à la main (apps/publicapi/docs.py)."
    ),
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
    'SERVE_PERMISSIONS': ['authentication.permissions.IsAuthenticatedInterne'],
    # ENF2 (C2) — après le nommage des énums (crochet par défaut, conservé en
    # tête), chaque opération déclare l'enveloppe d'erreur qu'elle peut
    # réellement servir (400/401/403/404/409/429/500) : documenté == réel.
    'POSTPROCESSING_HOOKS': [
        'drf_spectacular.hooks.postprocess_schema_enums',
        'core.openapi_erreurs.declarer_enveloppe_erreur',
        # ENF11 (achats) — lignes non vides, quantités/montants > 0 : voir le module.
        'apps.stock.schema_contraintes.declarer_contraintes_achats',
        'core.openapi_erreurs.aligner_motifs_sur_drf',  # ERR-ENF11-FUZZ-CORE
    ],
    # YAPIC6 — nommage STABLE des jeux de choix partagés. Sans ces entrées,
    # drf-spectacular baptise un jeu de choix ambigu avec un suffixe de hachage
    # (`UniteF3aEnum`, `Regle614Enum`…) : un nom illisible pour un client
    # généré, ET instable — la moindre modification d'un libellé de choix
    # ailleurs change le hachage, donc le nom du composant. Chaque entrée
    # ci-dessous fixe le nom d'UN jeu de choix précis (clé = le jeu, pas le
    # champ), ce qui fusionne aussi ses doublons en un seul composant.
    #
    # C'est du NOMMAGE DE SCHÉMA UNIQUEMENT : aucune valeur de choix, aucun
    # modèle et aucune réponse d'API ne change. Les jeux visés sont ceux que le
    # générateur signalait comme non résolus ; plusieurs sont littéralement
    # partagés par deux champs de noms différents (`regle`/`periodicite` et
    # `unite`/`periodicite` ont les mêmes couples valeur/libellé), d'où un nom
    # neutre qui convient aux deux.
    'ENUM_NAME_OVERRIDES': {
        # Vague 6 (ERR-ENF11-FUZZ-NOTIFICATIONS) — le corps d'écriture d'une règle de
        # routage n'accepte que les événements ROUTABLES (sous-ensemble de
        # EventType) : sans nom propre, drf-spectacular signalait une collision
        # « event_type ». Nommage de schéma uniquement — aucun choix ne change.
        'EvenementRoutableEnum': 'apps.notifications.services.EVENEMENTS_ROUTABLES_CHOIX',
        # Le jeu COMPLET `event_type` (Notification, NotificationPreference,
        # NotificationRoutingRule) garde son nom historique.
        'EventTypeEnum': 'apps.notifications.types_evenements.EventType',
        # Vague 6 (ERR-ENF11-FUZZ-CALEPINAGE) — le corps de `remettre-document` énumère
        # ses codes de pièce ; le « code » des paliers API (core.ApiUsagePlan) garde
        # son nom historique « CodeEnum ». Nommage de schéma uniquement.
        'CodeEnum': 'core.models.ApiUsagePlan.Palier',
        # TP-57 — l'aperçu d'un e-mail reprend la clé des modèles : même nom.
        'EmailTemplateCleEnum': 'apps.parametres.models_email.EmailTemplate.Cle',
        # PEM5/PEM6 — le profil de la prise en main (« débute » / « connaît le métier ») : nom
        # de schéma propre, pour ne pas entrer en collision avec un autre champ « profil ».
        'ProfilPriseEnMainEnum': 'apps.onboarding.models.PriseEnMainAccord.PROFIL_CHOICES',
        # CI #997 (14/10/2026) — `ordre_lignes` ET les rôles par gamme de
        # `marques` (ParametresGammes) publient le MÊME jeu
        # ROLES_AUTO_COMPOSITION : un seul nom de schéma, sinon drf-spectacular
        # signale « multiple names for the same choice set ». Nommage seulement.
        'RoleAutoCompositionEnum': 'apps.ventes.models.ROLES_AUTO_COMPOSITION',
        # CADV104 (02/11/2026) — `demi_journee` des permanences d'équipe publie le
        # MÊME jeu (matin / après-midi) que `visit_window_part` du lead : un seul
        # nom de schéma, le nom historique. Nommage seulement.
        'VisitWindowPartEnum': 'apps.crm.models.Lead.VisitWindowPart',
        'CodeRemiseDocumentEnum': 'apps.calepinage.views.remise_document.CODES_REMISE',
        # CI #997 (w4) — le dépôt d'une photo de site énumère ses genres
        # (drone / oblique / sol) ; `genre` de image-document (ombrage) et
        # `classe` des nœuds d'hypothèse adsengine GARDENT leurs noms
        # historiques (« GenreEnum », « ClasseEnum ») : les deux jeux neufs
        # (genre des photos, classe tarifaire de consommation/proposer) les
        # auraient fait renommer. Nommage de schéma uniquement — aucun choix
        # ne change.
        'GenrePhotoSiteEnum': 'apps.calepinage.models.PhotoSite.Genre',
        # PR #1522 (ACAL558) — le corps publié de `systemes-fixation` énumère
        # le rôle d'un composant (rail, pince…) : sans nom propre,
        # drf-spectacular signalait une collision « role ». Nommage seulement.
        'RoleComposantFixationEnum': 'apps.calepinage.models.ComposantFixation.Role',
        'GenreEnum': 'apps.calepinage.services.images_document.GENRES_IMAGE',
        'ClasseEnum': 'apps.adsengine.models.AssumptionNode.Classe',
        # fr / en / ar — partagé par core.ContentTranslation et
        # parametres.TranslationOverride (jeu identique).
        'LocaleEnum': 'core.models.ContentTranslation.Locale',
        # ACHT100 — `origine` (kit / ajout) : jeu IDENTIQUE sur
        # OrdreAssemblageLigne et OrdreDemontageLigne. Nommage de schéma
        # uniquement — aucun choix ne change.
        'OrdreLigneOrigineEnum':
            'apps.installations.models_kitting.OrdreAssemblageLigne.Origine',
        # CI #956 (fuzz r13) — `Installation.dossier_statut` (non_concerne /
        # a_deposer / depose / approuve / compteur_pose) et `Dossier.statut`
        # (ouvert / en_cours / …) tombaient tous deux sur le nom
        # « DossierStatutEnum » : le second écrasait le premier, le schéma
        # annonçait « ouvert » comme choix valide du chantier et le fuzz
        # voyait un 400 sur un corps « conforme ». Nommage de schéma
        # uniquement — aucun choix ne change.
        'InstallationDossierStatutEnum':
            'apps.installations.models_installation.Installation.DossierStatut',
        # ALEA31 — `portee` est servi par UserSerializer ET MeSerializer
        # (/auth/me/) : même jeu, deux composants → le générateur ne savait
        # plus nommer l'enum (« PorteeB4dEnum »). On garde le nom historique.
        'UserPorteeEnum': 'authentication.models.CustomUser.PORTEE_CHOICES',
        # CIQ (vague 1, 05/10/2026) — deux jeux neufs partagés par deux champs
        # chacun : oui / non (crm.Lead `groupe_electrogene` ET
        # `export_ue_declare`, même Lead.OuiNon) et ac / dc
        # (stock.FicheTechnique `cable_cote` ET `prot_cote`, même
        # COTES_AC_DC). Sans ces entrées : « multiple names for the same
        # choice set ». Nommage de schéma uniquement — aucun choix ne change.
        'OuiNonEnum': 'apps.crm.models.Lead.OuiNon',
        # SPL113 — FicheTechnique vit dans stock/models_fiche_technique.py.
        'CoteAcDcEnum': 'apps.stock.models_fiche_technique.COTES_AC_DC',
        # CIQ626 — recette C&I : un même jeu « état d'essai » pour la
        # limitation d'injection ET le découplage, et un même jeu « source
        # d'irradiance » sur la recette C&I et la recette pompage (AGR6).
        # Nommage de schéma uniquement — aucun choix ne change.
        'EtatEssaiRecetteEnum': 'apps.installations.models_chantier.CommissioningRecord.EtatEssai',
        'SourceIrradianceEnum': 'apps.installations.models_chantier.CommissioningRecord.SourceIrradiance',
        # SOLMVP-sweep (2026-09-21) — `EtatGeneralPieceEnum`
        # (immobilier.PieceEtatLieux.EtatGeneral) est retiré : apps.immobilier
        # est sorti du MVP solaire (Groupe SOLMVP, coquille).
        #
        # mensuelle / trimestrielle / semestrielle / annuelle — même jeu sous
        # `regle` (installations.RecurrenceIntervention) et sous `periodicite`
        # (assurances.EcheancePrime).
        'RecurrenceMensuelleAnnuelleEnum':
            'apps.installations.models_intervention.RecurrenceIntervention.Regle',
        # matin / apres_midi / soir / journee — jeu IDENTIQUE porté par
        # crm.Lead.CreneauClim (equip_clim_creneau) et crm.Lead.CreneauPiscine
        # (equip_piscine_creneau) : deux questions d'appel distinctes, même
        # vocabulaire de créneau. Sans cette entrée le générateur émet
        # « multiple names for the same choice set » et deux composants
        # jumeaux. Nommage de schéma uniquement — aucun choix ne change.
        'CreneauEquipementEnum': 'apps.crm.models.Lead.CreneauClim',
        # Vague 5 (08/10/2026) — ASTK214 expose `periodicite_defaut`
        # (stock.Produit.PeriodiciteDefaut) : jeu IDENTIQUE à
        # sav.ContratMaintenance.Periodicite (mensuel/trimestriel/semestriel/
        # annuel). ASTK198 sert `statut` de DeclarationConsommation sous deux
        # composants (DeclarationFactureeSerializer en hérite). Sans ces
        # entrées : « multiple names for the same choice set » et des noms
        # hachés (PeriodiciteA1cEnum, Statut437Enum). On ré-épingle les noms
        # historiques. Nommage de schéma uniquement — aucun choix ne change.
        'ContratMaintenancePeriodiciteEnum':
            'apps.sav.models.ContratMaintenance.Periodicite',
        'DeclarationConsommationStatutEnum':
            'apps.stock.models_consignation.DeclarationConsommation.Statut',
        # particulier / entreprise
        'TypeTiersParticulierEntrepriseEnum': 'apps.tiers.models.Tiers.TypeTiers',
        # SOLMVP (21/09/2026) — `langue` (crm.MessageTemplate.Langue) et `langue`
        # (portail.PreferencePortail.Langue) portent deux jeux differents sous le meme nom
        # de champ : sans surcharge, drf-spectacular suffixe l'un des deux d'un
        # hash et avertit « multiple names for the same choice set ».
        'LangueEnum': 'apps.crm.models.MessageTemplate.Langue',
        'LanguePortailEnum': 'apps.portail.models.PreferencePortail.Langue',
        # SOLMVP (21/09/2026) — les surcharges PeriodiciteMensuelAnnuelEnum /
        # PeriodiciteMensuelleTrimestrielleEnum visaient contrats.PlanRecurrent et
        # compta.AllocationRecurrente : les deux apps sont des coquilles, le conflit
        # de nommage a disparu avec elles.
        # en_cours / conforme / non_conforme / reserves — jeu identique dans
        # installations.CommissioningRecord et ventes.CommissioningTest.
        'ResultatCommissioningEnum':
            'apps.installations.models_chantier.CommissioningRecord.Resultat',
        # SCA-lot-7-apps — le lot promotions/mrp/scm/fidelite/… (apps neuves)
        # a fait apparaître des champs `type_regle`/`motif_rebut`/
        # `type_evenement`/`classe_abc` qui portent le MÊME nom que des jeux
        # de choix déjà publiés sous un nom court (sans préfixe de modèle) :
        # sans les entrées ci-dessous, drf-spectacular retombe sur le nommage
        # `<Modèle><Champ>Enum` pour les DEUX jeux, ce qui fait DISPARAÎTRE le
        # nom historique du schéma (rupture pour tout client déjà généré).
        # On ré-épingle le nom historique sur le jeu PRÉEXISTANT et on donne
        # un nom explicite et stable (jamais un hachage auto-généré) au
        # nouveau.
        #
        # prix_fixe / remise_pct / formule_sur_prix_vente —
        # ventes.RegleListePrix (préexistant, garde le nom historique).
        # SOLMVP-sweep (2026-09-21) : le second jeu du couple,
        # `promotions.ReglexPromotion.TypeRegle` (`TypeReglePromotionEnum`),
        # est retiré — apps.promotions est sorti du MVP solaire (Groupe
        # SOLMVP, en cours de mise en coquille par la lane SOLMVP30b).
        'TypeRegleEnum': 'apps.ventes.models.RegleListePrix.TypeRegle',
        # casse / defaut / erreur / obsolete / perime / vol / autre —
        # stock.MouvementStock (préexistant, garde le nom historique).
        # SOLMVP-sweep (2026-09-21) : le second jeu du couple,
        # `mrp.OperationOF.MotifRebut` (`MotifRebutOFEnum`), est retiré —
        # apps.mrp est sorti du MVP solaire (Groupe SOLMVP, coquille).
        'MotifRebutEnum': 'apps.stock.models.MouvementStock.MotifRebut',
        # Le même jeu de choix sert plusieurs réponses (forme « après
        # réception », forme de sortie) : un nom fixé, sans suffixe aléatoire.
        'BonCommandeFournisseurStatutEnum': 'apps.achats.models.BonCommandeFournisseur.Statut',
        'TypeMouvementEnum': 'apps.stock.models.MouvementStock.TypeMouvement',
        'SuiteAbimeEnum': 'apps.stock.models_abimes.AbimeReception.Suite',
        'AttenteAbimeEnum': 'apps.stock.models_abimes.AbimeReception.Attente',
        'EtatEtapeDemarrageEnum': 'apps.stock.demarrage.ETATS_D_ETAPE',
        # SOLMVP-sweep (2026-09-21) — `TypeEvenementEnum`
        # (marketing.EvenementMarketing.Type) et `TypeEvenementDemandeEnum`
        # (scm.EvenementDemande.TypeEvenement) sont retirés : les deux apps du
        # couple sortent du MVP solaire (Groupe SOLMVP — marketing en cours de
        # mise en coquille par la lane SOLMVP30b, scm déjà en coquille).
        #
        # A/B/C/toutes — installations.SessionComptage (préexistant, comptage
        # tournant FG324) ; stock.models_wms.PlanComptageTournant (NTWMS13)
        # porte un jeu DISTINCT (mêmes lettres, libellés différents) sous le
        # même champ `classe_abc`.
        'ClasseAbcEnum':
            'apps.installations.models_comptage.SessionComptage.ClasseABC',
        'ClasseAbcPlanComptageTournantEnum':
            'apps.stock.models_wms.PlanComptageTournant.ClasseAbc',
        # SOLMVP-sweep (2026-09-21) — `ModeAcheminementPhysiqueEnum`
        # (transport.OrdreTransport.ModeAcheminementPhysique) est retiré :
        # apps.transport est sorti du MVP solaire (Groupe SOLMVP, coquille).
        #
        # operational/degraded/partial_outage/major_outage —
        # statuspage.ComponentStatus.statut est le jeu D'ORIGINE ;
        # ComponentStatusLog (journal d'historique) reprend LA MÊME liste de
        # choix sous deux autres noms de champ (`ancien_statut`/
        # `nouveau_statut`) : sans cette entrée, trois noms se disputent un
        # seul jeu de valeurs (« multiple names for the same choice set »).
        'StatutComposantPublicEnum':
            'apps.statuspage.models.ComponentStatus.Statut',
        # Vague 6 (08/10/2026) — sav.ReponseType.nouveau_statut (ASAV13) reprend
        # Ticket.Statut ; statuspage.ComponentStatusLog.nouveau_statut porte un
        # autre jeu sous le MÊME nom de champ : sans ré-épinglage, le générateur
        # émet « multiple names » + « non-optimally resolvable collision »
        # (NouveauStatutB32Enum / StatutB32Enum). On garde le nom historique
        # TicketStatutEnum. Nommage de schéma uniquement — aucun choix ne change.
        'TicketStatutEnum': 'apps.sav.models.Ticket.Statut',
        # SOLMVP-sweep (2026-09-21) — `MouvementEntreeSortieEnum`
        # (compta.MouvementCaisse.Sens) est retiré : apps.compta est sorti du
        # MVP solaire (Groupe SOLMVP, en cours de mise en coquille par la lane
        # SOLMVP30b). Le schéma régénéré (ci-après) confirme qu'aucune
        # collision « multiple names for the same choice set » ne réapparaît
        # sur les jeux entree/sortie restants (installations.GeofenceAlert…).
        #
        # ENF11 (14/10/2026) — les 16 dernières signatures de la base d'avertissements
        # OpenAPI : un nom STABLE pour chaque jeu de choix partagé par plusieurs
        # composants sous un même nom de champ (sinon `Statut4b1Enum`… et
        # « multiple names for the same choice set »). Nommage uniquement.
        # — champ « statut » (12 jeux)
        'DevisStatutEnum': 'apps.ventes.models.Devis.Statut',
        'FactureStatutEnum': 'apps.facturation.models.Facture.Statut',
        'InstallationStatutEnum':
            'apps.installations.models_installation.Installation.Statut',
        'DemandeAchatStatutEnum':
            'apps.installations.models_demande_achat.DemandeAchat.Statut',
        'StatutIncidentPublicEnum': 'apps.statuspage.models.IncidentPublic.Statut',
        'StatutApprobationEnum': 'apps.ged.models.APPROBATION_CHOICES',
        'StatutBrouillonEmiseAnnuleeEnum':
            'apps.ventes.models_commissioning.AttestationConformite.Statut',
        'StatutBrouillonValideAnnuleEnum': 'apps.achats.models.RetourFournisseur.Statut',
        'StatutBrouillonValideEnum':
            'apps.installations.models_retour_materiel.RetourMateriel.Statut',
        'StatutActifClosEnum': 'apps.stock.models_consignation.DepotConsignation.Statut',
        'StatutPlanifieEnCoursTermineEnum':
            'apps.installations.models_comptage.SessionComptage.Statut',
        'StatutPlanifieEnCoursTermineAnnuleEnum':
            'core.maintenance_windows.MaintenanceWindow.Statut',
        # — autres champs
        'CanalAcquisitionEnum': 'apps.crm.models.Lead.Canal',
        'CanalRelanceEnum': 'apps.crm.models_cadence.RelanceEtape.Canal',
        'CanalEnvoiRapportEnum': 'apps.reporting.models.SavedReport.CANAL_CHOICES',
        'GraviteInfoWarningCritiqueEnum': 'apps.sav.models.AlarmeOnduleur.Gravite',
        'GraviteMineureMajeureCritiqueEnum':
            'apps.stock.models_incident_fournisseur.IncidentQualiteFournisseur.Gravite',
        'KindActiviteEnum': 'apps.records.models.Activity.Kind',
        'KindDemandePersonneEnum': 'core.models.DataSubjectRequest.KIND_CHOICES',
        'ModePaiementClientEnum': 'apps.facturation.models.Paiement.Mode',
        'ModePaiementFournisseurEnum': 'apps.achats.models.PaiementFournisseur.Mode',
        'ModeImportEnum': 'apps.dataimport.views._MODES',
        'NiveauAclEnum': 'apps.ged.models.ACL_CHOICES',
        'PrioriteTroisNiveauxEnum': 'apps.crm.models.Lead.Priorite',
        'PrioriteQuatreNiveauxEnum': 'apps.sav.models.Ticket.Priorite',
        'RaccordementLeadEnum': 'apps.crm.models.Lead.Raccordement',
        'RaccordementInstallationEnum':
            'apps.installations.models_installation.Installation.Raccordement',
        'Regime8221Enum': 'apps.ventes.models_regulatory.REGIME_CHOICES',
        'LeadSourceEnum': 'apps.crm.models.Lead.Source',
        # W20 (fuzz calepinage/pertes) — la `source` d'un poste de pertes
        # (pvgis / fiche / societe / …) : nom propre, sinon collision « source »
        # avec LeadSourceEnum. Nommage de schéma uniquement.
        'SourcePertesEnum': 'apps.calepinage.services.pertes_politique.SOURCES_ADMISES',
        # Clés de `_SOURCE_LOADERS` (déjà triées : le ChoiceField les trie).
        'SourceApprobationEnum': 'apps.reporting.approbations._SOURCE_LOADERS',
        'TypeInstallationLeadEnum': 'apps.crm.models.Lead.TypeInstallation',
        'TypeInstallationChantierEnum':
            'apps.installations.models_installation.Installation.TypeInstallation',
        'MetriqueCommercialeEnum': 'apps.crm.models_clients.ObjectifCommercial.Metric',
        # CTC2 (24/11/2026) — dossier contractuel : `type`, `statut` et `langue`
        # d'un acte portent des jeux propres ; sans nom, drf-spectacular signalait
        # trois collisions. Nommage de schéma uniquement — aucun choix ne change.
        'TypeActeEnum': 'apps.documents.contrats.types.TYPES',
        'StatutActeEnum': 'apps.documents.contrats.types.STATUTS',
        'LangueActeEnum': 'apps.documents.contrats.types.LANGUES',
    },
}

# Simple JWT Configuration
SIMPLE_JWT = {
    # ERR87 — durée de vie courte du jeton d'accès (30 min). Le logout met le
    # refresh en liste noire mais ne peut pas révoquer un access déjà émis : on
    # borne donc sa fenêtre de validité. Le rafraîchissement transparent
    # (CookieTokenRefreshView + ROTATE_REFRESH_TOKENS) renouvelle l'access depuis
    # le cookie refresh, donc la session utilisateur reste fluide.
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=30),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'VERIFYING_KEY': None,
    'AUDIENCE': None,
    'ISSUER': None,
    'JWK_URL': None,
    'LEEWAY': 0,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_HEADER_NAME': 'HTTP_AUTHORIZATION',
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
    'USER_AUTHENTICATION_RULE': 'authentication.selectors.peut_se_connecter',  # TR-76
    'AUTH_TOKEN_CLASSES': ('rest_framework_simplejwt.tokens.AccessToken',),
    'TOKEN_TYPE_CLAIM': 'token_type',
    'TOKEN_USER_CLASS': 'rest_framework_simplejwt.models.TokenUser',
    'JTI_CLAIM': 'jti',
    'SLIDING_TOKEN_REFRESH_EXP_CLAIM': 'refresh_exp',
    'SLIDING_TOKEN_LIFETIME': timedelta(minutes=5),
    'SLIDING_TOKEN_REFRESH_LIFETIME': timedelta(days=1),
}

# Redis Cache Configuration
# SCA10 — le cache Django cible désormais une instance Redis DÉDIÉE
# (`redis_cache`, docker-compose.yml), séparée du broker Celery (`redis`,
# db0) qui garde `noeviction` + persistance AOF. REDIS_CACHE_HOST/
# REDIS_CACHE_PORT (env) retombent sur REDIS_HOST/REDIS_PORT si absents —
# RÉTRO-COMPATIBLE : sans ces nouvelles variables posées, CACHES pointe
# EXACTEMENT vers l'ancienne cible (même hôte que le broker, db1),
# comportement byte-identique à avant SCA10.
CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": (
            f"redis://{os.environ.get('REDIS_CACHE_HOST', os.environ.get('REDIS_HOST', 'redis'))}"
            f":{os.environ.get('REDIS_CACHE_PORT', os.environ.get('REDIS_PORT', '6379'))}/1"
        ),
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            # NTPLT24 — résilience Redis : une panne du cache dégrade en
            # cache-miss (get→None, set→no-op) AU LIEU de propager une
            # ConnectionError qui renverrait 500 sur TOUT l'ERP (chaque vue qui
            # lit/écrit le cache). django-redis journalise l'exception ignorée
            # via le logger 'django_redis' (LOGGING ci-dessous) pour ne pas
            # masquer une panne réelle. Argument SLA : une brique de cache qui
            # tombe ne couche pas le produit.
            #
            # CRX30 — CE QUE CE FAIL-OPEN COÛTE AUX THROTTLES, ÉCRIT NOIR SUR
            # BLANC. ``SimpleRateThrottle`` (donc TOUS les throttles DRF du
            # dépôt : login, register, publicapi, liens publics, tenant…) stocke
            # ses compteurs dans ``caches['default']`` — ce cache-ci. Avec
            # ``IGNORE_EXCEPTIONS``, une panne Redis rend ``get`` → ``None`` et
            # ``set`` → no-op : le compteur repart de zéro à chaque requête, donc
            # **la limitation applicative s'ouvre en grand** (fail-OPEN) au lieu
            # de renvoyer 500. C'est le compromis VOULU (une panne de cache ne
            # doit pas coucher l'ERP), mais il n'est tenable que parce qu'une
            # SECONDE couche, elle, survit à Redis : les zones ``limit_req`` de
            # ``backend/nginx/nginx.conf`` (login/register/contact/public_token/
            # public_flux/api), en mémoire nginx, sans aucune dépendance externe.
            # C'est la raison d'être de la couche nginx — ne jamais la retirer en
            # se disant « DRF limite déjà ». Symétriquement, un throttle DRF
            # nouveau qui protège une surface critique doit avoir sa zone nginx.
            "IGNORE_EXCEPTIONS": True,
        }
    }
}
# NTPLT24 — journaliser (WARNING) les exceptions Redis ignorées par django-redis
# au lieu de les avaler en silence. Fusionné avec toute config LOGGING existante.
DJANGO_REDIS_LOG_IGNORED_EXCEPTIONS = True
DJANGO_REDIS_LOGGER = 'django_redis'

# CORS Configuration
CORS_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://localhost",
]
CORS_ALLOW_CREDENTIALS = True

# Celery Configuration
CELERY_BROKER_URL = f"redis://{os.environ.get('REDIS_HOST', 'redis')}:{os.environ.get('REDIS_PORT', '6379')}/0"
CELERY_RESULT_BACKEND = CELERY_BROKER_URL
# G9 — Celery Beat raisonne en Africa/Casablanca (cf. erp_agentique/celery.py).
# Le planning (beat_schedule) est défini dans celery.py ; on fige ici le fuseau
# côté CELERY pour cohérence si Beat est lancé via les settings.
CELERY_TIMEZONE = 'Africa/Casablanca'
CELERY_ENABLE_UTC = False

# YDATA13 — le broker Redis doit lui aussi border le délai de re-livraison
# d'un message NON acquitté (acks_late — voir YOPSB8 ci-dessous) : sans
# `visibility_timeout` explicite, la valeur par défaut de kombu/redis
# (souvent 1h) est une coïncidence. ACEL7 : > la plus longue limite dure
# déclarée + 10 % (core.dump_database / restore_drill : 4 200 s, ADCG35) —
# sinon un 2e dump démarre sous le 1er. Prix : un message tué au déploiement
# revient après 90 min au lieu de 60 (test_qx11_beat_reachability).
CELERY_BROKER_TRANSPORT_OPTIONS = {'visibility_timeout': 5400}

# YOPSB8 — réglages de production durcis. Sans limite de temps ni garde de
# perte de worker, une tâche bloquée (ex. rendu PDF WeasyPrint qui hangs)
# épingle un worker indéfiniment. Le rendu PDF mesuré est ~3-4,5s : marge
# large avec 120s/180s.
#   * CELERY_TASK_SOFT_TIME_LIMIT — lève SoftTimeLimitExceeded dans la tâche
#     (peut être attrapée pour un nettoyage propre) après 120s ;
#   * CELERY_TASK_TIME_LIMIT — tue le worker process après 180s (dur) ;
#   * CELERY_TASK_ACKS_LATE — ack APRÈS exécution (pas avant) : une tâche
#     interrompue par un crash worker est re-livrée, jamais perdue ;
#   * CELERY_TASK_REJECT_ON_WORKER_LOST — si le worker meurt EN COURS
#     d'exécution, la tâche est explicitement REJETÉE (donc re-livrée via
#     acks_late) plutôt que silencieusement perdue ;
#   * CELERY_WORKER_PREFETCH_MULTIPLIER=1 — équité : un worker ne pré-charge
#     qu'UNE tâche à la fois (pas de accaparement de la queue par un worker
#     lent pendant qu'un autre est inactif).
#
# IMPORTANT (documenté aussi dans docs/CODEMAP.md) : `acks_late` +
# `reject_on_worker_lost` signifient qu'UNE tâche à effet de bord PEUT être
# relancée après un crash worker — toute tâche Celery DOIT donc rester
# idempotente (les tâches ventes existantes le sont déjà via
# `_idempotent_cached_key`).
CELERY_TASK_SOFT_TIME_LIMIT = 120
CELERY_TASK_TIME_LIMIT = 180
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
# ADEP107 — prod lue le 04/12/2026 : 4 processus (un par cœur) gardaient
# 345-597 Mo chacun après leurs calculs, 1,85 Go sur 2 au repos, OOM du cgroup
# sur une simulation pluriannuelle (≈ 1,1 Gio). Processus remplacé au-delà de
# 400 Mo (Kio) ou après 50 tâches ; 2 processus par défaut (`--concurrency` gagne).
CELERY_WORKER_MAX_TASKS_PER_CHILD = 50
CELERY_WORKER_MAX_MEMORY_PER_CHILD = 400_000
CELERY_WORKER_CONCURRENCY = 2

# YOPSB9 — isolation des queues Celery par classe de travail. Sans ceci,
# toutes les tâches (rendu PDF interactif déclenché par un commercial, digests
# planifiés, sweeps de rétention, webhooks) partagent la queue `default` : un
# batch de nuit peut affamer un rendu PDF synchrone. Trois queues :
#   * `interactive` — rendus PDF déclenchés par une action utilisateur
#     synchrone (ventes.generate_*_pdf) + transcription vocale (chat.transcribe_*) ;
#   * `scheduled` — tout job planifié via Celery Beat (voir beat_schedule
#     dans erp_agentique/celery.py — TOUTES les tâches qui y apparaissent
#     sont, par construction, des jobs planifiés) ;
#   * `default` — le reste (webhooks entrants, tâches déclenchées par un
#     signal/événement synchrone non listé ci-dessus).
#
# AUCUN changement de comportement par défaut : une seule commande worker
# (`celery -A erp_agentique worker`) consomme TOUJOURS les 3 queues sans
# argument `-Q` (Celery route selon `task_routes` mais un worker sans `-Q`
# explicite écoute la/les queue(s) par défaut UNIQUEMENT — voir
# docs/CODEMAP.md pour la commande `-Q default,interactive,scheduled` à
# utiliser pour que le worker unique consomme bien les 3).
CELERY_TASK_ROUTES = {
    'ventes.generate_devis_pdf': {'queue': 'interactive'},
    'ventes.generate_facture_pdf': {'queue': 'interactive'},
    # TR-15 — la personne attend son courriel devant l'écran.
    'authentication.envoyer_lien_mot_de_passe': {'queue': 'interactive'},
    # SCA41 — export xlsx volumineux déclenché par une action utilisateur → même
    # queue `interactive` que les rendus PDF (pilote de NTPLT29/30).
    'ventes.build_async_export': {'queue': 'interactive'},
    # Toutes les tâches planifiées (beat_schedule) → `scheduled`.
    # NTUX29/NTUX30 — purge de corbeille (03h00) et digest des favoris
    # obsolètes (lundi 07h00), tous deux enregistrés au beat.
    'trash.purger_corbeille_transverse': {'queue': 'scheduled'},
    'uxviews.digest_favoris_obsoletes_hebdo': {'queue': 'scheduled'},
    'ventes.check_overdue_factures': {'queue': 'scheduled'},
    # NTSCM35/36 — ci-dessus : chaque tache du beat_schedule routee vers `scheduled`.
    'ventes.expire_stale_devis': {'queue': 'scheduled'},
    'ventes.ranger_totaux_affiches': {'queue': 'scheduled'},  # ADEV162
    'ventes.relance_reminders': {'queue': 'scheduled'},
    'ventes.devis_followup_nudges': {'queue': 'scheduled'},
    'ventes.releve_mensuel_reminders': {'queue': 'scheduled'},
    # QA-COHERENCE — audit nocturne des invariants (beat 04:15).
    'ventes.audit_coherence_nuit': {'queue': 'scheduled'},
    'crm.appointment_reminders': {'queue': 'scheduled'},
    'crm.attribuer_leads_echus': {'queue': 'scheduled'},
    'crm.traiter_chaine_acceptation': {'queue': 'scheduled'},
    'crm.recycler_leads_non_travailles': {'queue': 'scheduled'},
    # CRX22 — recalcul des scores de lead devenus obsoletes (beat) : voir le
    # commentaire ci-dessus, toute tache du beat_schedule DOIT etre routee.
    'crm.recalculer_scores_obsoletes': {'queue': 'scheduled'},
    # NTCRM6 — snapshot forecast hebdomadaire (beat, tâche planifiée).
    'crm.snapshot_forecast_hebdo': {'queue': 'scheduled'},
    # NTDMO29 — ré-ancrage quotidien des relances des leads démo.
    'crm.reancrer_relances_demo': {'queue': 'scheduled'},
    # MRY0 (lot C) — miroir Odoo -> ERP ; hors planning depuis AACQ97 (synchro manuelle).
    'crm.sync_odoo_leads': {'queue': 'scheduled'},
    # MRY17 — digest 08:30 des touches dues + escalade premier contact.
    'crm.notifier_relances_dues': {'queue': 'scheduled'},
    'crm.escalader_premier_contact': {'queue': 'scheduled'},
    # MRY21 — bilan hebdomadaire des relances (lundi 07:00).
    'crm.bilan_hebdo_relances': {'queue': 'scheduled'},
    'notifications.daily_digest': {'queue': 'scheduled'},
    'notifications.weekly_digest': {'queue': 'scheduled'},
    'notifications.sweep_daily': {'queue': 'scheduled'},
    'notifications.reveiller_snoozes': {'queue': 'scheduled'},
    # N1 — livraison des notifications différées hors fenêtre (toutes 5 min).
    'notifications.livrer_differees': {'queue': 'scheduled'},
    'notifications.purge_notifications_anciennes': {'queue': 'scheduled'},
    # NTI18N37 — rappel de saisie des fêtes mobiles N+1 (novembre-décembre).
    'notifications.rappel_fetes_mobiles': {'queue': 'scheduled'},
    'automation.time_triggers_daily': {'queue': 'scheduled'},
    # NTEXT7 — reprise des séquences d'automatisation suspendues (beat */5min).
    'automation.process_due_automation_steps': {'queue': 'scheduled'},
    'reporting.email_saved_reports': {'queue': 'scheduled'},
    'reporting.evaluate_kpi_alertes': {'queue': 'scheduled'},
    'reporting.controle_integrite': {'queue': 'scheduled'},
    'reporting.recalcul_nocturne_onboarding': {'queue': 'scheduled'},  # NTDMO41/42
    # NTDATA42 — détection hebdomadaire d'anomalies sur les métriques nommées.
    'semantic.detecter_anomalies_metriques': {'queue': 'scheduled'},
    # NTPLT6 — snapshot d'usage tenant (beat 01:45) → queue planifiée.
    'core.snapshot_tenant_usage': {'queue': 'scheduled'},
    'core.dispatch_outbox': {'queue': 'scheduled'},
    'core.ensure_partitions': {'queue': 'scheduled'},
    'core.scan_live_isolation': {'queue': 'scheduled'},
    # NTWFL17 — balayage quotidien des échéances de dossier dépassées.
    'core.notifier_dossiers_echeance_depassee': {'queue': 'scheduled'},
    'ged.purge_corbeille_echue': {'queue': 'scheduled'},
    'ged.signature_relances_expiration': {'queue': 'scheduled'},
    'ged.verifier_integrite_archives': {'queue': 'scheduled'},
    'ged.notifier_emetteurs_expiration_signature': {'queue': 'scheduled'},
    'ged.relancer_demandes_document_dues': {'queue': 'scheduled'},
    'ged.notifier_planifications_echues': {'queue': 'scheduled'},
    'installations.rappel_rdv_j1': {'queue': 'scheduled'},
    'installations.meteo_planning_j3': {'queue': 'scheduled'},
    'installations.alerter_poses_depassees': {'queue': 'scheduled'},  # PT-13
    # Revue chantier 26/10/2026 — purge quotidienne des positions GPS (30 j).
    'installations.purger_positions_gps': {'queue': 'scheduled'},
    # Fondateur 27/10/2026 — alertes « suivi GPS interrompu » (toutes les 10 min).
    'installations.signaler_interruptions_gps': {'queue': 'scheduled'},
    # NTP2P33 — relance RFQ non répondue à J-2 de la date limite de réponse.
    'installations.relancer_rfq_en_attente': {'queue': 'scheduled'},
    # NTP2P35 — archivage mensuel des brouillons de demande d'achat abandonnés.
    'installations.purger_demandes_achat_brouillon': {'queue': 'scheduled'},
    'sav.generer_visites_dues_quotidien': {'queue': 'scheduled'},
    # WIR30 — pré-alerte SLA (J-x) + escalade à la violation.
    'sav.scan_sla_pre_alerts_and_escalations_quotidien': {'queue': 'scheduled'},
    # NTSRV38 — violation SLA (FG81) rescannée au quart d'heure.
    'sav.scan_sla_breaches_quart_heure': {'queue': 'scheduled'},
    # ASAV33 — auto-clôture SAV planifiée (beat `sav-auto-cloture`).
    'sav.scan_auto_cloture_quotidien': {'queue': 'scheduled'},
    # WIR50 — commandes périodiques de sécurité/gouvernance (break-glass échu,
    # comptes dormants, escalade SLA workflow) planifiées au beat.
    'identity.revoke_expired_break_glass': {'queue': 'scheduled'},
    'authentication.desactiver_comptes_dormants': {'queue': 'scheduled'},
    # NTDMO30 — purge hebdomadaire des sociétés démo TAQINOR expirées.
    'authentication.purger_societes_demo_expirees': {'queue': 'scheduled'},
    'core.escalate_workflow_sla': {'queue': 'scheduled'},
    # NTDATA26 — exécution horaire des extraits planifiés dus.
    'core.executer_exports_planifies': {'queue': 'scheduled'},
    'stock.recompute_reordering': {'queue': 'scheduled'},
    # ASG2 / AGEN8 — Assumption Engine : oubli hebdo des posteriors + auto-pause
    # « rayon d'explosion » des créas générées (beat) → queue planifiée.
    'adsengine.decay_assumptions_weekly': {'queue': 'scheduled'},
    'adsengine.autopause_blast_radius': {'queue': 'scheduled'},
    'adsengine.run_reward_divergence_check': {'queue': 'scheduled'},
    'adsengine.run_daily_reconciliation': {'queue': 'scheduled'},
    # PUB (batch 2) — rollup mensuel des insights, purge des miroirs expirés et
    # veille EOL de version Graph API (beat) → queue planifiée.
    'adsengine.rollup_insights_monthly': {'queue': 'scheduled'},
    'adsengine.purge_expired_mirrors': {'queue': 'scheduled'},
    'adsengine.watch_graph_version_eol': {'queue': 'scheduled'},
    'core.dump_database': {'queue': 'scheduled'},
    'core.restore_drill': {'queue': 'scheduled'},
    'core.purge_backups': {'queue': 'scheduled'},
    'core.run_retention': {'queue': 'scheduled'},
    'core.beat_heartbeat': {'queue': 'scheduled'},
    'core.purge_idempotency_records': {'queue': 'scheduled'},
    'monitoring.balayage_quotidien': {'queue': 'scheduled'},
    # ACHT75 — échéances de calibration d'outils (beat quotidien).
    'outillage.calibrations_a_echeance': {'queue': 'scheduled'},
    'stock.expiration_alerts': {'queue': 'scheduled'},
    # NTWMS42 — alerte de sur-stockage par zone (quotidienne, heure creuse).
    'stock.alerter_surcapacite_zones': {'queue': 'scheduled'},
    'stock.relancer_bcf_en_retard': {'queue': 'scheduled'},
    # AUDV04 — les 2 alertes achats jusque-là sans cron (documents de
    # conformité fournisseur expirants + BCF en retard côté acheteur).
    'stock.notifier_documents_conformite_expirants': {'queue': 'scheduled'},
    'stock.notifier_bcf_en_retard_buyer': {'queue': 'scheduled'},
    # NTP2P20 — pieces d'onboarding fournisseur (NTP2P7) expirant sous 30 j.
    'stock.notifier_documents_fournisseur_expirants': {'queue': 'scheduled'},
    'crm.escalader_rappels_demandes': {'queue': 'scheduled'},
    # ALEA1 — réveil saisonnier CAD74 (beat juin → septembre).
    'crm.poser_reveils_saisonniers': {'queue': 'scheduled'},
    # QX11/QX36 — rappels d'échéance + relevés côté ventes.
    'ventes.pre_echeance_reminders': {'queue': 'scheduled'},
    'ventes.devis_a_facturer_reminder': {'queue': 'scheduled'},
    # QX — moteur de relance d'engagement + relève des boîtes entrantes.
    'ventes.engagement_followup_engine': {'queue': 'scheduled'},
    'ventes.poll_inbound_mailboxes': {'queue': 'scheduled'},
    # Notifications — balayage des leads chauds.
    'notifications.sweep_hot_leads': {'queue': 'scheduled'},
    # ENG6 — synchro quotidienne des insights publicitaires.
    'adsengine.sync_insights_daily': {'queue': 'scheduled'},
    # ENG11 — brief hebdomadaire déterministe.
    'adsengine.generate_weekly_brief': {'queue': 'scheduled'},
    # PUB76 — fraîcheur hebdo des assets (chiffre périmé / créa hors saison).
    'adsengine.flag_stale_assets': {'queue': 'scheduled'},
    # ADSDEEP62 — digest quotidien FR (dépense/conversations/leads/signatures/
    # alertes/top ad de la veille).
    'adsengine.daily_ads_digest': {'queue': 'scheduled'},
    # ADSDEEP27 — émission CAPI des signatures Odoo (boucle retour quotidienne).
    'adsengine.emit_capi_signatures': {'queue': 'scheduled'},
    # ADSDEEP42 — évaluation des règles à cadence 15 min (opt-in par RulePolicy).
    'adsengine.evaluate_quarter_hourly': {'queue': 'scheduled'},
    # ADSENG15 — boucles du Gardien (critique 6 h + optimisation quotidienne).
    'adsengine.evaluate_guardrails': {'queue': 'scheduled'},
    'adsengine.evaluate_optimization_rules': {'queue': 'scheduled'},
    # ADSENG35 — boucle du FlightRunner (quotidienne, autonomie gated).
    'adsengine.run_active_flightplans': {'queue': 'scheduled'},
    # ADSDEEP8/18 — sync hebdo des breakdowns + pull quotidien des leads.
    'adsengine.sync_breakdowns_weekly': {'queue': 'scheduled'},
    'adsengine.pull_meta_leads': {'queue': 'scheduled'},
    # MRY0 (lot B) — filet de rattrapage 15 min des leads Meta.
    'adsengine.pull_meta_leads_recent': {'queue': 'scheduled'},
    # PUB89 — score quotidien de qualité de la chaîne d'attribution.
    'adsengine.check_attribution_quality': {'queue': 'scheduled'},
    # PUB94 — snapshot hebdo d'observabilité de L'Arbre (branches mortes).
    'adsengine.flag_dead_branches_weekly': {'queue': 'scheduled'},
    # PLAN_VEILLE (VEIL16) — étape de découverte À LA DEMANDE (jamais au beat) :
    # une page d'une requête par tâche, relancée par countdown.
    'adsengine.veille_etape': {'queue': 'default'},
    # NTADM10/11/16/35/36/38 — jobs adminops planifiés (sandbox clone/purge/
    # rappel, health score, purge packages/usage).
    'publicapi.retry_webhook_deliveries': {'queue': 'scheduled'},
    'publicapi.expirer_jobs_bloques': {'queue': 'scheduled'},  # ACEL32
    'adminops.cloner_sandbox': {'queue': 'scheduled'},
    'adminops.purger_sandbox_expires': {'queue': 'scheduled'},
    # NTMIG30 — alerte planifiée d'expiration de certification partenaire.
    'adminops.rappeler_sandbox_a_expirer': {'queue': 'scheduled'},
    'adminops.recalculer_health_score_tenants': {'queue': 'scheduled'},
    'adminops.purger_config_packages_anciens': {'queue': 'scheduled'},
    'adminops.purger_evenements_usage': {'queue': 'scheduled'},
    # NTADM37 — péremption des demandes d'impersonation non consenties.
    'adminops.perimer_demandes_impersonation': {'queue': 'scheduled'},
    # WIR73 (GED7) — import récurrent des pièces jointes vers la GED
    # (hebdomadaire, lundi heure creuse) : job beat, donc queue `scheduled`.
    'ged.migrer_pieces_jointes': {'queue': 'scheduled'},
    # NTOBS/NTREP — envoi horaire des abonnements de rapports planifiés : job
    # beat, donc queue `scheduled`.
    'reporting.envoyer_rapports_planifies': {'queue': 'scheduled'},
    # AUD231 — les huit balayages qui existaient en commande de gestion « pour
    # Celery beat » sans aucune entrée de beat : désormais planifiés, donc
    # routés vers `scheduled` comme tous les jobs beat.
    'stock.generer_comptages_tournants': {'queue': 'scheduled'},   # NTWMS13
    'stock.liberer_vagues_planifiees': {'queue': 'scheduled'},     # NTWMS12
    'installations.generer_interventions_recurrentes': {
        'queue': 'scheduled'},                                     # ZFSM3
    # NTPLT27 — 4e queue `bulk` pour le travail de masse (imports dataimport,
    # exports planifiés volumineux, backfills, seed à l'échelle). Un import de
    # 100 000 lignes ne doit plus retarder un digest planifié ni un rendu PDF
    # interactif : il part sur `bulk`, consommée à part. Routage par CONVENTION
    # de nommage (fnmatch — Celery matche les clés glob de task_routes) pour
    # couvrir les tâches de masse présentes ET futures sans les énumérer une à
    # une : tout nom `*.import_*`, `*.export_bulk_*`, `*.backfill_*`,
    # `*.seed_*`. Aucune tâche existante ne matche ces motifs aujourd'hui —
    # ajout purement additif, zéro changement de routage pour l'existant.
    '*.import_*': {'queue': 'bulk'},
    '*.backfill_*': {'queue': 'bulk'},
    '*.seed_*': {'queue': 'bulk'},
    '*.export_bulk_*': {'queue': 'bulk'},
    # ADEV139 (relecture E3 m-e) — la relance de la conception (moteur unique,
    # calcul différé après une fiche ou une pose) part sur `bulk` : jamais sur
    # `default` avec les webhooks entrants ; `bulk` est consommée par le worker
    # `celery_worker` (-Q default,scheduled,bulk), jamais une file orpheline ; son suivi des brouillons aussi (E4 M2).
    'ventes.relancer_conception': {'queue': 'bulk'}, 'ventes.suivre_la_conception': {'queue': 'bulk'},
    # NTOBS1 — rafraîchissement 5 min des composants publics de statut.
    # `statuspage` est une app CONSERVÉE : sa route avait été retirée par
    # ricochet avec celles de ses voisines parquées (paie/grc/rh), alors que son
    # entrée beat reste déclarée dans erp_agentique/celery.py — la tâche
    # retombait donc sur la queue `default` (elle partageait la file
    # interactive). Toute tâche du beat_schedule DOIT être routée explicitement
    # vers `scheduled` (garde core/tests/test_celery_task_routes.py).
    'statuspage.rafraichir_composants': {'queue': 'scheduled'},
    # NTOBS3 — snapshot SLA mensuel de toutes les sociétés.
    'core.generer_sla_mensuel': {'queue': 'scheduled'},
    # NTOBS9 — notification 24h/1h avant une fenêtre de maintenance.
    'core.notifier_fenetres_maintenance': {'queue': 'scheduled'},
    # NTOBS13 — notification de seuil de quota (80%/100%), beat quotidien.
    'core.notifier_seuils_usage': {'queue': 'scheduled'},
    # NTOBS24 — purge mensuelle des vieilles données Fiabilité.
    'core.purger_donnees_fiabilite': {'queue': 'scheduled'},
    # NTOBS25 — recalcul quotidien des SlaSnapshot périmés par un incident
    # déclaré/modifié tardivement.
    'core.recalculer_sla_perimes': {'queue': 'scheduled'},
    # NTOBS34 — vérification quotidienne de la fraîcheur des TrustCenterEntry.
    'core.verifier_fraicheur_trust_center': {'queue': 'scheduled'},
    # NTOBS31 — garantit quotidiennement les 2 KpiAlerte fiabilité par défaut.
    'core.assurer_alertes_fiabilite_kpi': {'queue': 'scheduled'},
    # NTI18N39 — recalcul hebdomadaire de la couverture i18n (beat du lundi).
    'core.recalculer_couverture_i18n': {'queue': 'scheduled'},
    # NTI18N38 — purge mensuelle des traductions de contenu orphelines.
    'parametres.purger_traductions_orphelines': {'queue': 'scheduled'},
    # NTI18N51 — notification hebdomadaire des traductions manquantes.
    'parametres.notifier_traductions_manquantes_hebdo': {
        'queue': 'scheduled'},
    # APAR34 — purge quotidienne de rétention des journaux d'audit.
    'parametres.purge_audit_retention': {'queue': 'scheduled'},
    # ACEL11 — balayage des travaux de fond orphelins (toutes les 15 min).
    'core.balayer_travaux_orphelins': {'queue': 'scheduled'},
    # TCH99 — nuit des tâches personnelles (beat 03:00).
    'taches.nocturne': {'queue': 'scheduled'},
    'taches.balayer': {'queue': 'scheduled'},
    'calepinage.juger_simulations': {'queue': 'scheduled'},  # lot 92 (D1)
}
# Le worker par défaut (sans -Q) écoute la queue nommée dans
# task_default_queue — on la garde `default` pour ne rien casser ; en
# production, lancer le worker avec `-Q default,interactive,scheduled,bulk`
# (NTPLT27 ajoute `bulk`) pour qu'un worker UNIQUE consomme bien les 4
# (comportement mono-worker inchangé tant que ce -Q n'est pas explicitement
# restreint — voir docs/deploy-prod / docker-compose.prod.yml).
CELERY_TASK_DEFAULT_QUEUE = 'default'

# Email — django-anymail (N87). Compte d'envoi configurable : Brevo (ex-
# Sendinblue) via BREVO_API_KEY, ou SendGrid (héritage), ou SMTP. SANS clé,
# EMAIL_BACKEND reste le backend console → l'envoi est un NO-OP qui préserve le
# comportement actuel (aucun appel réseau, aucune exception). Pour activer
# Brevo en prod : EMAIL_BACKEND=anymail.backends.sendinblue.EmailBackend +
# BREVO_API_KEY=<clé> + DEFAULT_FROM_EMAIL=<expéditeur vérifié Brevo>.
ANYMAIL = {
    'SENDGRID_API_KEY': os.environ.get('SENDGRID_API_KEY', ''),
    # Clé API Brevo (anymail nomme ce backend « sendinblue »). Vide = NO-OP.
    'SENDINBLUE_API_KEY': os.environ.get('BREVO_API_KEY', ''),
}
EMAIL_BACKEND = os.environ.get(
    'EMAIL_BACKEND',
    'django.core.mail.backends.console.EmailBackend'  # console en dev, anymail en prod
)
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'noreply@erp.local')
# AMSG61 — enveloppe de destinataires (core/email_backends.py) : EMAIL_BACKEND la
# désigne, elle délègue au backend RÉEL ci-dessous. Hors production (DEBUG) ou dès
# qu'une liste est posée, seuls ses destinataires sont remis ; un domaine réservé
# (.invalid, .test, example.com…) jamais. Liste : EMAIL_DESTINATAIRES_AUTORISES (reglages_lus).
EMAIL_BACKEND_REEL = EMAIL_BACKEND
EMAIL_BACKEND = 'core.email_backends.EnveloppeEmailBackend'
CONTACT_EMAIL = os.environ.get('CONTACT_EMAIL', 'reda.kasri@taqinor.ma')

# N88 — Capture des emails entrants. Sans secret/host configuré, la capture est
# un NO-OP réseau (aucune connexion ouverte). BREVO_INBOUND_SECRET sécurise un
# futur webhook inbound Brevo ; INBOUND_EMAIL_HOST un futur relevé IMAP.
BREVO_INBOUND_SECRET = os.environ.get('BREVO_INBOUND_SECRET', '')
INBOUND_EMAIL_HOST = os.environ.get('INBOUND_EMAIL_HOST', '')

# Public contact form — PARKED by default. When off, the /api/django/contact/
# endpoint returns 404 and sends no email. Flip to '1' to re-enable (see CLAUDE.md).
CONTACT_FORM_ENABLED = os.environ.get('CONTACT_FORM_ENABLED', '0') == '1'
# APUB10 (D-APUB-2) — livechat public PARQUÉ : éteint, ses 3 vues rendent 404.
LIVECHAT_PUBLIC_ENABLED = os.environ.get('LIVECHAT_PUBLIC_ENABLED', '0') == '1'

# COP-G1 — interrupteur du copilote commercial : `aucun` | `admins` (défaut) | `tous` ; toute autre valeur = `aucun`.
ASSISTANT_COPILOTE = os.environ.get('ASSISTANT_COPILOTE', 'admins')
# AIC90 (D-COP-1) — plafond de dépense par jour et par commercial (USD) ;
# au-delà, repli Groq sans arrêt ; vide = aucune borne.
ASSISTANT_PLAFOND_JOUR_USD = os.environ.get('ASSISTANT_PLAFOND_JOUR_USD', '').strip()
ASSISTANT_EXPORT_TOKEN = os.environ.get('ASSISTANT_EXPORT_TOKEN', '').strip()  # AIC92 — tri nocturne ; vide = fermé
ASSISTANT_EXPORT_SOCIETE = os.environ.get('ASSISTANT_EXPORT_SOCIETE', '').strip()  # AIC92 — id de SA société

# VAO22/VAO4 — veille appels d'offres : interrupteur d'ARMEMENT de la collecte
# automatique, DÉSARMÉ par défaut (règle #5 volet (b) — l'accord explicite et
# daté du fondateur est requis AVANT la première exécution réelle). À 0, la
# tâche planifiée de 06:00 sort immédiatement, sans toucher la base et sans le
# moindre appel réseau ; le déclenchement manuel (bouton « Rafraîchir
# maintenant ») est soumis au MÊME drapeau. Passer à '1' est l'acte d'armement
# (VAO4) : il se consigne dans tos_risk/marchespublics_gov_ma.md.
VEILLE_AO_COLLECTE_ACTIVE = (
    os.environ.get('VEILLE_AO_COLLECTE_ACTIVE', '0') == '1')

# VAO26 — rétention du sas de veille : un avis « nouveau »/« ignoré » dont la
# date limite est dépassée depuis N mois est purgé. Un avis RETENU ou CONVERTI
# n'est JAMAIS purgé (il porte l'historique commercial et la mesure
# d'attribution de VAO31). 0 = purge désactivée.
VEILLE_AO_RETENTION_MOIS = int(
    os.environ.get('VEILLE_AO_RETENTION_MOIS', '12') or 12)

# N1 — `NOTIFICATIONS_QUIET_HOURS_ENABLED` (report des notifications hors de la
# fenêtre de travail) est défini PLUS BAS, après `TESTING` : son défaut dépend
# du test runner.

# N1 — types d'événement qui partent TOUJOURS immédiatement, même la nuit
# (liste de clés `notifications.EventType`, séparées par des virgules).
# Décision fondateur du 25/09/2026 : les notifications suivent les heures de
# travail. EXCEPTION fondateur du 04/10/2026 : les alertes de LEAD partent
# tout de suite, 24 h/24, 7 j/7 — la fenêtre des messages clients étant fermée
# le week-end, les leads arrivés du vendredi soir au dimanche n'étaient
# annoncés que le lundi 08:30 (« les nouveaux leads n'arrivent plus »).
# L'env peut remplacer la liste. Les alertes de SÉCURITÉ n'en ont pas besoin :
# leurs appelants passent déjà `respect_quiet_hours=False`.
NOTIFICATIONS_TOUJOURS_IMMEDIATES = tuple(
    cle.strip() for cle in os.environ.get(
        'NOTIFICATIONS_TOUJOURS_IMMEDIATES',
        'lead_new,lead_assigned,lead_callback_requested,taches_rappel').split(',')
    if cle.strip())

# XRH33 — public careers/recruitment page, PARKED (OFF) by default (same
# pattern as CONTACT_FORM_ENABLED). When off, both public rh careers
# endpoints (list + apply) return 404. Founder decision to expose (or not)
# recruitment publicly. Flip to '1' to re-enable.
CAREERS_ENABLED = os.environ.get('CAREERS_ENABLED', '0') == '1'

# N101(b) — inscription self-service des installateurs pilotes, PARQUÉE (OFF)
# par défaut (même patron que CONTACT_FORM_ENABLED). Éteint, l'endpoint public
# /api/django/auth/signup-demande/ renvoie 404 et n'enregistre rien. Même
# allumé il ne crée JAMAIS de compte ni de société : il dépose une demande que
# le fondateur approuve ensuite dans la console. Passer à '1' pour ouvrir.
TENANT_SIGNUP_ENABLED = os.environ.get('TENANT_SIGNUP_ENABLED', '0') == '1'

# Récepteur des leads du site public taqinor.ma (apps/crm/webhooks.py).
# Sans secret configuré, le endpoint répond 401 à tout — fermé par défaut.
WEBSITE_LEAD_WEBHOOK_SECRET = os.environ.get('WEBSITE_LEAD_WEBHOOK_SECRET', '')

# ASEC36 — webhook WhatsApp SAV entrant, FAIL-CLOSED : sans secret tout POST
# est refusé ; un numéro destinataire absent de SAV_WHATSAPP_NUMEROS
# (« <phone_number_id>=<company_id>,… ») ne se rattache à aucune société.
SAV_WHATSAPP_APP_SECRET = os.environ.get('SAV_WHATSAPP_APP_SECRET', '')
SAV_WHATSAPP_NUMEROS = os.environ.get('SAV_WHATSAPP_NUMEROS', '')
# ASEC40 — société ERP propriétaire du connecteur Odoo lecture seule ; vide =
# connecteur inactif pour tous (fail-closed).
ODOO_COMPANY_ID = os.environ.get('ODOO_COMPANY_ID', '')
# Tenant cible des leads web (id de Company) ; à défaut, la première Company.
WEBSITE_LEADS_COMPANY_ID = os.environ.get('WEBSITE_LEADS_COMPANY_ID') or None

# YBW51 — demandes de rendez-vous du site YanBow (apps/crm/webhooks.py::
# demande_rdv_webhook). Format : ``id_cle:slug_societe:secret,…`` (secret =
# ``secrets.token_hex(32)``). La société destinataire est CELLE du slug lié à
# l'identifiant de clé reçu en ``X-Site-Cle`` — jamais un repli. Vide par
# défaut = TOUT refusé (401).
SITE_RDV_CLES = os.environ.get('SITE_RDV_CLES', '')
# Limite PAR CLÉ (jamais par IP) : demandes acceptées par minute.
SITE_RDV_LIMITE_PAR_MINUTE = int(os.environ.get('SITE_RDV_LIMITE_PAR_MINUTE') or 30)

# URL publique par DÉFAUT de la plateforme (page proposition/suivi client). Un
# tenant white-label pointe ses liens sur SON propre site (CompanyProfile.site_web,
# cf. quote_engine.builder) ; SITE_URL n'est que le repli plateforme/fondateur,
# configurable par déploiement (SCA29 — pas de marque en dur dans le code app).
SITE_URL = os.environ.get('SITE_URL', 'https://taqinor.ma')

# Origine du SITE PUBLIC (apps/web) — la SEULE base valide pour un lien envoyé
# à un client. Revue critique du 25/08/2026, finding #6 : les liens publics
# (questionnaire, réservation de visite) se construisaient sur l'hôte de la
# REQUÊTE, c'est-à-dire l'API/ERP (api.taqinor.ma) où ces pages n'existent
# pas — le lien partait mort. Les pages vivent sur le site (Astro), jamais sur
# l'ERP : cette base est donc lue ici, jamais dérivée de la requête entrante.
# Repli sur SITE_URL pour qu'un déploiement qui n'a configuré que celui-ci
# continue de produire des liens valides.
# NB : ``or`` et non un défaut de ``get`` — ``.env.example`` livre la clé VIDE,
# et une variable présente mais vide doit retomber sur SITE_URL, pas produire
# une base vide (donc une URL relative envoyée à un client).
PUBLIC_SITE_URL = os.environ.get('PUBLIC_SITE_URL') or SITE_URL

# XMKT32 — Sync Meta Lead Ads → leads CRM (gated, API officielle, jamais de
# scraping). Sans META_LEAD_ADS_VERIFY_TOKEN, le webhook de vérification
# (GET hub.challenge) répond 404 ; sans META_LEAD_ADS_ACCESS_TOKEN, le POST
# de notification est un no-op silencieux (rien n'est créé). Voir
# apps/crm/webhooks.py::meta_lead_ads_webhook.
META_LEAD_ADS_VERIFY_TOKEN = os.environ.get('META_LEAD_ADS_VERIFY_TOKEN', '')
META_LEAD_ADS_ACCESS_TOKEN = os.environ.get('META_LEAD_ADS_ACCESS_TOKEN', '')
# PUB26 — App Secret Meta utilisé pour vérifier `X-Hub-Signature-256` sur le
# POST de notification (HMAC-SHA256 du corps brut, miroir exact de
# whatsapp_webhook._check_signature). Absent : rétro-compatible (log warning,
# payload accepté quand même) — voir apps/crm/webhooks.py::meta_lead_ads_webhook.
META_LEAD_ADS_APP_SECRET = os.environ.get('META_LEAD_ADS_APP_SECRET', '')
# Tenant cible des leads Meta Lead Ads (id de Company) ; à défaut, la
# première Company (même repli que WEBSITE_LEADS_COMPANY_ID).
META_LEAD_ADS_COMPANY_ID = os.environ.get('META_LEAD_ADS_COMPANY_ID') or None

# ── PLAN_VEILLE — VEIL12 : accès Meta Ad Library (pilote de veille) ─────────
# SÉPARÉ de TOUT ce qui sert aux campagnes TAQINOR (MetaConnection,
# META_SYSTEM_USER_TOKEN, META_LEAD_ADS_*) : lu UNIQUEMENT ici, depuis
# l'environnement, par apps/adsengine/veille_acces.py. Interrupteur faux par
# défaut ; jeton vide = « non configuré » et ZÉRO requête réseau.
META_AD_LIBRARY_ENABLED = os.environ.get(
    'META_AD_LIBRARY_ENABLED', '').strip().lower() in ('1', 'true', 'yes', 'on')
META_AD_LIBRARY_ACCESS_TOKEN = os.environ.get('META_AD_LIBRARY_ACCESS_TOKEN', '')
META_AD_LIBRARY_APP_ID = os.environ.get('META_AD_LIBRARY_APP_ID', '')
META_AD_LIBRARY_APP_SECRET = os.environ.get('META_AD_LIBRARY_APP_SECRET', '')
# D-VEIL-12 — identifiants des sociétés autorisées à lancer une découverte sous
# ce jeton (liste séparée par des virgules). Défaut VIDE = personne.
VEILLE_SOCIETES_AUTORISEES = [
    int(_v) for _v in os.environ.get('VEILLE_SOCIETES_AUTORISEES', '').split(',')
    if _v.strip().isdigit()
]
# VEIL13 — transport de REJEU du client ads_archive : posé ET interrupteur
# faux → lecture de `<mot_cle>_<pays>_<page>.json` dans ce dossier, AUCUNE
# connexion (démonstrations sans jeton, e2e VEIL46).
META_AD_LIBRARY_FIXTURES_DIR = os.environ.get('META_AD_LIBRARY_FIXTURES_DIR', '')
# VEIL16 — pause préventive quand X-App-Usage atteint ce pourcentage.
VEILLE_PAUSE_USAGE_PCT = int(os.environ.get('VEILLE_PAUSE_USAGE_PCT') or 75)
# VEIL19 — conservation des TEXTES des pubs vues (jours) ; agrégats et
# verdicts gardés. 90 = choix de prudence (Platform Terms §3.d.i).
VEILLE_CONSERVATION_PUBS_JOURS = int(
    os.environ.get('VEILLE_CONSERVATION_PUBS_JOURS') or 90)
# VEIL22 — tri IA DANS l'ERP (mise en service) : ÉTEINT sans clé. Clé séparée
# de CLAUDE_API_KEY (service FastAPI) ; modèles en réglages, jamais en dur.
# Dépendance PAYANTE (API Anthropic), inactive tant que la clé est vide.
VEILLE_IA_CLE_API = os.environ.get('VEILLE_IA_CLE_API', '')
VEILLE_IA_MODELE_TRI = os.environ.get('VEILLE_IA_MODELE_TRI', '')
VEILLE_IA_MODELE_AMBIGU = os.environ.get('VEILLE_IA_MODELE_AMBIGU', '')
VEILLE_IA_SEUIL_AMBIGU = float(os.environ.get('VEILLE_IA_SEUIL_AMBIGU') or 0.7)
VEILLE_IA_DELAI_S = float(os.environ.get('VEILLE_IA_DELAI_S') or 60)
# VEIL23 — seuils fixés AVANT la mesure (D-VEIL-9, 03/10/2026).
VEILLE_SEUIL_LISTE_PRECISION = 0.90
VEILLE_SEUIL_LISTE_RAPPEL = 0.90
VEILLE_SEUIL_DROPSHIPPER_PRECISION = 0.80

# Stockage fichiers — MinIO / S3 (Phase 2 Sem. 4)
MINIO_ENDPOINT = os.environ.get('MINIO_ENDPOINT', 'minio:9000')
MINIO_ACCESS_KEY = os.environ.get('MINIO_ROOT_USER', 'erp_admin')
MINIO_SECRET_KEY = os.environ.get('MINIO_ROOT_PASSWORD', 'erp_minio_password')
MINIO_BUCKET_PDF = os.environ.get('MINIO_BUCKET_PDF', 'erp-pdf')
MINIO_BUCKET_UPLOADS = os.environ.get('MINIO_BUCKET_UPLOADS', 'erp-uploads')

# Branding entreprise (champs remplis via le dashboard Sem. 7)
ENTREPRISE_NOM = os.environ.get('ENTREPRISE_NOM', 'Mon Entreprise')
ENTREPRISE_ADRESSE = os.environ.get('ENTREPRISE_ADRESSE', '')
ENTREPRISE_EMAIL = os.environ.get('ENTREPRISE_EMAIL', '')
ENTREPRISE_TELEPHONE = os.environ.get('ENTREPRISE_TELEPHONE', '')
ENTREPRISE_COULEUR = os.environ.get('ENTREPRISE_COULEUR', '#2563EB')

# Quote PDF engine. When True (default), client quote PDFs are rendered by the
# vendored premium engine (apps.ventes.quote_engine). Set to '0' to fall back to
# the legacy ventes WeasyPrint quote PDF. Only affects QUOTES, never invoices.
USE_PREMIUM_QUOTE_ENGINE = os.environ.get('USE_PREMIUM_QUOTE_ENGINE', '1') != '0'

# ACAL331 (D-ACAL-17) — bascule A/B du compte de panneaux résidentiel sur le
# moteur partagé ``core/calepinage`` (AOF164). OFF par défaut : chaque devis
# garde le compte historique. Ne lever qu'après le dry-run
# ``manage.py comparer_compte_moteur_calepinage`` soumis au fondateur ; un
# devis déjà émis n'est jamais recalculé.
USE_MOTEUR_CALEPINAGE = os.environ.get('USE_MOTEUR_CALEPINAGE', '0') == '1'

# ARC21 — DÉCISION founder-gated : Tiers comme source d'écriture de l'identité.
# OFF par défaut → comportement byte-identique à aujourd'hui (les modèles
# historiques restent maîtres, Tiers n'est qu'un miroir one-way ARC18/19/56).
# ON (transition) → double-écriture via apps.tiers.services (Tiers source,
# historique miroir lecture). Réversible ; à n'activer qu'après le dossier
# docs/decisions/ARC21-tiers-source-ecriture.md (vidage des doublons ARC20 +
# non-régression PDF/exports). NE PAS activer sans décision fondateur.
TIERS_SOURCE_ECRITURE = os.environ.get('TIERS_SOURCE_ECRITURE', '0') == '1'

# XFSM12 — trace d'étalonnage de l'instrument sur la fiche de recette IEC
# 62446-1 (CommissioningRecord.instrument_id). Paramétrable warn/block (défaut
# warn) : quand True, enregistrer une fiche référençant un instrument dont
# l'étalonnage FG80 est expiré est REFUSÉ (400) ; par défaut ce n'est qu'un
# avertissement non-bloquant côté client (le payload API le signale quand
# même via `instrument_etalonnage_expire`).
INSTRUMENT_ETALONNAGE_BLOQUANT = (
    os.environ.get('INSTRUMENT_ETALONNAGE_BLOQUANT', '0') == '1')

# GED12 — recherche sémantique documentaire (pgvector). KEY-GATED : OFF par
# défaut, donc l'indexation d'embeddings est un no-op (aucun appel/coût) et la
# recherche sémantique retombe sur le plein-texte GED11. Le founder l'active en
# posant GED_EMBEDDING_ENABLED=1 + la clé du provider d'embeddings.
GED_EMBEDDING_ENABLED = os.environ.get('GED_EMBEDDING_ENABLED', '0') == '1'

# GED25 — purge automatique de la corbeille (GED26 soft-delete). DRY-RUN PAR
# DÉFAUT : la tâche planifiée `ged.purge_corbeille_echue` ne SUPPRIME RIEN tant
# que GED_PURGE_AUTO_APPLY n'est pas explicitement à 1 (elle se contente de
# compter/logger). `GED_PURGE_GRACE_DAYS` est le délai de grâce (jours) qu'un
# document doit passer EN CORBEILLE avant de devenir éligible (défaut 30). Les
# gardes légales GED23 (write-once) / GED24 (legal hold) restent toujours
# respectées — un document protégé n'est jamais purgé.
GED_PURGE_AUTO_APPLY = os.environ.get('GED_PURGE_AUTO_APPLY', '0') == '1'
GED_PURGE_GRACE_DAYS = int(os.environ.get('GED_PURGE_GRACE_DAYS', '30'))

# YOPSB3 — purge GFS automatique des dumps Postgres (core.BackupRun
# kind=db_dump). DRY-RUN PAR DÉFAUT (même convention que GED_PURGE_AUTO_APPLY
# ci-dessus) : la tâche planifiée `core.purge_backups` ne supprime rien tant
# que BACKUP_PURGE_AUTO_APPLY n'est pas explicitement à 1. Schéma configurable
# (défauts codés) : BACKUP_RETENTION_DAILY=7, WEEKLY=4, MONTHLY=12 sont lus
# directement depuis l'environnement dans `core.backup._retention_settings`.
BACKUP_PURGE_AUTO_APPLY = os.environ.get('BACKUP_PURGE_AUTO_APPLY', '0') == '1'

# YOPSB10 — registre de rétention partagé (core.retention). DRY-RUN PAR
# DÉFAUT (même convention que GED_PURGE_AUTO_APPLY/BACKUP_PURGE_AUTO_APPLY
# ci-dessus) : la tâche planifiée `core.run_retention` transmet
# `apply_=False` à CHAQUE politique enregistrée tant que
# RETENTION_AUTO_APPLY n'est pas explicitement à 1 — aucune politique ne
# doit alors supprimer quoi que ce soit (contrat imposé à chaque politique).
RETENTION_AUTO_APPLY = os.environ.get('RETENTION_AUTO_APPLY', '0') == '1'

# NTDMO30 — purge automatique des sociétés démo TAQINOR expirées (staging/
# marketing uniquement). DÉSACTIVÉE PAR DÉFAUT (même convention que
# GED_PURGE_AUTO_APPLY/BACKUP_PURGE_AUTO_APPLY/RETENTION_AUTO_APPLY
# ci-dessus) : la tâche planifiée `authentication.purger_societes_demo_expirees`
# ne supprime AUCUNE société tant que DEMO_AUTO_PURGE_ENABLED n'est pas
# explicitement à 1 — le founder l'active en production le jour où il le
# souhaite. Ne touche jamais une société non-démo (garde stricte est_demo=True).
DEMO_AUTO_PURGE_ENABLED = os.environ.get('DEMO_AUTO_PURGE_ENABLED', '0') == '1'

# AUD730 — les deux balayages RH nouvellement PLANIFIÉS dont l'effet n'est pas
# neutre. Même convention que GED_PURGE_AUTO_APPLY ci-dessus : DRY-RUN PAR
# DÉFAUT, la tâche compte et journalise sans rien écrire, le fondateur pose la
# variable le jour où il veut l'exécution réelle.
#   * `rh.purger_candidatures` (XRH24) anonymise IRRÉVERSIBLEMENT les
#     candidatures rejetées hors vivier au-delà de la rétention CNDP.
#   * `rh.planifier_appreciations` (ZRH8) crée les évaluations des jalons
#     d'ancienneté franchis — la CADENCE d'un cycle d'appréciation est une
#     décision métier, pas un défaut technique.
# Les deux autres balayages du même lot (`rh.accruer_conges`,
# `rh.clore_pointages_ouverts`) sont idempotents et non destructifs : ils
# s'appliquent directement, sans variable d'opt-in.
RH_PURGE_CANDIDATURES_AUTO_APPLY = os.environ.get(
    'RH_PURGE_CANDIDATURES_AUTO_APPLY', '0') == '1'
RH_APPRECIATIONS_AUTO_APPLY = os.environ.get(
    'RH_APPRECIATIONS_AUTO_APPLY', '0') == '1'

# GED33/GED34 — OCR de pièces + classification automatique. KEY-GATED : OFF par
# défaut → tout est un no-op déterministe (aucun appel réseau, aucun coût, aucune
# dépendance nouvelle). Le founder branchera un provider réel (Zhipu/…) en posant
# le flag + la clé. Tant que c'est OFF, l'extraction OCR et la classification IA
# se contentent de signaler « non disponible » sans rien inventer.
GED_OCR_ENABLED = os.environ.get('GED_OCR_ENABLED', '0') == '1'
GED_CLASSIFICATION_ENABLED = (
    os.environ.get('GED_CLASSIFICATION_ENABLED', '0') == '1')

# QK6 — OCR de la photo de facture/compteur captée par le site (webhook CRM).
# KEY-GATED : OFF par défaut → la photo est simplement jointe au lead (aucun
# appel réseau, aucun coût). Le founder l'active en posant le flag une fois la
# clé Zhipu configurée côté service FastAPI IA.
CRM_CAPTURE_OCR_ENABLED = (
    os.environ.get('CRM_CAPTURE_OCR_ENABLED', '0') == '1')

# GED36 — quota de stockage par société (octets). 0 = illimité (défaut). Sert de
# valeur PAR DÉFAUT quand une société n'a pas de quota explicite (`QuotaStockage`).
GED_QUOTA_DEFAUT_OCTETS = int(os.environ.get('GED_QUOTA_DEFAUT_OCTETS', '0'))

# XGED9 — Ingestion par email → GED (alias par cabinet/dossier). KEY-GATED :
# OFF par défaut → no-op (aucune connexion IMAP tentée par ce chemin). Réutilise
# la même config IMAP que FG373 (`core.email_intake`, IntegrationConfig
# `email_in`) — ce flag n'active QUE le routage des pièces jointes vers la GED
# (le founder l'active une fois les réglages IMAP posés).
GED_MAIL_INTAKE_ENABLED = os.environ.get('GED_MAIL_INTAKE_ENABLED', '0') == '1'

# XGED5 — Horodatage qualifié RFC 3161 (TSA) du scellement PAdES des PDF
# signés. KEY-GATED : vide par défaut → no-op (le sceau PAdES, s'il est posé
# via pyHanko, l'est SANS horodatage TSA). Le founder configurera l'URL d'une
# TSA (ex. un service conforme loi 43-20) pour activer ce volet.
GED_TSA_URL = os.environ.get('GED_TSA_URL', '')

# NTDOC22 — TSA de SECOURS (liste séparée par des virgules), essayées DANS
# L'ORDRE après `GED_TSA_URL` : la première qui répond gagne. Vide par défaut →
# comportement XGED5 strictement inchangé. Si toutes échouent, le document est
# scellé PAdES SANS horodatage plutôt que de rester non scellé (l'horodatage
# est un plus, jamais un préalable bloquant).
GED_TSA_URLS = os.environ.get('GED_TSA_URLS', '')

# Security headers (safe in all environments)
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = 'DENY'
SECURE_BROWSER_XSS_FILTER = True

# ─────────────────────────────────────────────────────────────────────────────
# N92 — Web push (PWA). Clés VAPID lues depuis l'environnement. Par défaut VIDES
# → le push est un NO-OP TOTAL : `notify()` n'envoie aucune notification push et
# l'endpoint de clé publique renvoie une chaîne vide. Pour activer, générer une
# paire VAPID (ex. `vapid --gen` / web-push) et renseigner ces variables :
#   VAPID_PUBLIC_KEY   — clé publique (base64url), exposée au navigateur ;
#   VAPID_PRIVATE_KEY  — clé privée (base64url), serveur uniquement ;
#   VAPID_ADMIN_EMAIL  — contact mailto: requis par la spec Web Push (claim VAPID).
# Tant que la clé privée est vide, AUCUN envoi push n'a lieu (comportement actuel
# préservé). Aucune dépendance n'est chargée tant que rien n'est configuré.
VAPID_PUBLIC_KEY = os.environ.get('VAPID_PUBLIC_KEY', '')
VAPID_PRIVATE_KEY = os.environ.get('VAPID_PRIVATE_KEY', '')
VAPID_ADMIN_EMAIL = os.environ.get('VAPID_ADMIN_EMAIL', '')

# SOLMVP — runner du projet : `DiscoverRunner` + purge de fin de
# `TransactionTestCase` en `TRUNCATE … CASCADE`. Les apps parquées gardent leurs
# TABLES (coquilles de migrations) sans garder leurs MODÈLES : leurs clés
# étrangères vers les tables conservées font refuser un TRUNCATE non cascadé.
# Le POURQUOI complet est dans `core/test_runner.py`.
TEST_RUNNER = 'core.test_runner.TaqinorTestRunner'

TESTING = ('test' in sys.argv) or bool(os.environ.get('PYTEST_CURRENT_TEST'))
# WOW2 — sous le test runner UNIQUEMENT, hacher les mots de passe en MD5 (rapide)
# au lieu du PBKDF2 par défaut (des milliers d'itérations). Chaque test qui crée
# un utilisateur / s'authentifie (quasi tous, la portée multi-société crée des
# users partout) paie sinon le coût PBKDF2 → 2-5× de gain sur toute la suite.
# JAMAIS actif en prod (TESTING n'y est jamais vrai). Patron documenté par Django.
if TESTING:
    PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']
    # WOW1 — sous les tests, cache LOCAL par process (pas le Redis partagé) : en
    # `--parallel`, les N workers partagent le MÊME Redis, donc un `cache.clear()`
    # d'un test efface l'état des AUTRES workers en plein milieu (idempotence
    # cache-based cassée — ex. test_qj27 already_sent). LocMemCache est isolé par
    # process = par worker, donc chaque test voit uniquement son propre cache.
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        }
    }
# REP-3 — un compte de l'équipe SANS rôle ne voit rien (décidé le 02/01/2027).
# Jamais réglable par l'environnement. Éteint sous le test runner seulement : des
# milliers d'essais d'avant les rôles créent leurs comptes avec l'ancien palier
# (``role_legacy``) ; ceux de la règle l'allument (``override_settings``).
COMPTE_SANS_ROLE_REFUSE = not TESTING

# N109 — auto-generate a VAPID keypair (persisted DB singleton) in production
# when no keys are provided via env, so web push works out of the box. OFF under
# the test runner so the "unconfigured => empty endpoint => no-op" contract holds.
VAPID_AUTOGENERATE = os.environ.get('VAPID_AUTOGENERATE', '0' if TESTING else '1') == '1'

# N1 (décision fondateur du 25/09/2026) — REPORT des notifications émises hors
# de la fenêtre de travail de leur société (fenêtre des MESSAGES de
# `apps.crm.horaires` : jours ouvrés, fériés, Ramadan). ALLUMÉ par défaut : une
# notification de 23 h est créée tout de suite mais livrée (cloche, e-mail,
# WhatsApp, push) au prochain créneau ouvré, jamais sautée. '0' coupe le report
# (urgence / débogage : tout repart à toute heure). Avant N1 (VX209/CAD120) ce
# drapeau était OFF par défaut et, allumé, il SUPPRIMAIT les canaux hors-app
# au lieu de les reporter.
# SOUS LE TEST RUNNER : toujours OFF, variable d'environnement ignorée — un
# `.env` local copié de `.env.example` ne doit jamais rendre la suite
# dépendante de l'heure à laquelle elle tourne. Les tests du report
# l'allument explicitement (`override_settings`).
NOTIFICATIONS_QUIET_HOURS_ENABLED = (not TESTING) and (
    os.environ.get('NOTIFICATIONS_QUIET_HOURS_ENABLED', '1') == '1')

# NTPLT42 — résolution du budget throttle PAR TENANT (après TESTING). Env
# TENANT_RATE_LIMIT (défaut '1200/min'). '0' ou vide → None (throttle désactivé).
# Sous le test runner, DÉSACTIVÉ par défaut : une suite qui boucle des centaines
# de requêtes pour la même société ne doit jamais échouer sur un 429 parasite
# (un test ciblant explicitement le throttle pose TENANT_RATE_LIMIT lui-même).
_tenant_rate = os.environ.get(
    'TENANT_RATE_LIMIT', '0' if TESTING else '1200/min').strip()
REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']['tenant'] = (
    _tenant_rate if _tenant_rate and _tenant_rate != '0' else None)

# ─────────────────────────────────────────────────────────────────────────────
# CRX30 — TOPOLOGIE DE PROXY DÉCLARÉE (le pendant Django de la couche realip
# de `backend/nginx/nginx.conf` — les deux se lisent ENSEMBLE).
#
# CE QUE `NUM_PROXIES` COMMANDE, ET CHEZ DEUX LECTEURS DIFFÉRENTS :
#   1. `core.throttling.ip_de_requete` (QJR416), LA primitive d'adresse IP du
#      dépôt : elle saute les N derniers sauts de `X-Forwarded-For` pour
#      retrouver le visiteur ;
#   2. le `get_ident` NATIF de DRF, celui dont héritent les ~56 sous-classes de
#      `SimpleRateThrottle` qui ne portent PAS `IdentIpPartageeMixin`.
#
# POURQUOI 1 EN PRODUCTION. Depuis CRX30, nginx réécrit `$remote_addr` avec
# l'adresse réelle du visiteur (module realip) PUIS l'ajoute à
# `X-Forwarded-For`. Django reçoit donc une chaîne dont le DERNIER saut est le
# visiteur, ajouté par notre propre proxy : `NUM_PROXIES = 1` désigne exactement
# ce saut chez les deux lecteurs. Les entrées forgées par l'appelant restent
# plus à gauche et sont ignorées.
#
# POURQUOI SURTOUT PAS 0. `get_ident` de DRF traite 0 comme « aucun proxy » et
# renvoie `REMOTE_ADDR` — qui, derrière nginx, vaut le conteneur nginx pour
# TOUT LE MONDE. Ce serait précisément le seau global unique que CRX30 ferme
# (5 tentatives de login par minute pour tout Internet), et en pire : partout.
#
# SOUS LE TEST RUNNER : réglage ABSENT (None), comportement DRF historique
# byte-identique — aucune suite existante ne change de seau, et la primitive
# retombe sur son défaut « dernier saut » (cf.
# apps/crm/tests/test_qjr416_primitive_ip.py, qui teste ce défaut).
_num_proxies = os.environ.get('NUM_PROXIES', '' if TESTING else '1').strip()
NUM_PROXIES = int(_num_proxies) if _num_proxies.isdigit() else None
# Posé AUSSI dans REST_FRAMEWORK : c'est là que DRF le lit (`api_settings`),
# et la primitive QJR416 honore les deux emplacements. Une seule source, deux
# adresses de lecture — jamais deux valeurs.
REST_FRAMEWORK['NUM_PROXIES'] = NUM_PROXIES

# ASEC52 — HTTPS VU AU BORD. Caddy termine le TLS public puis parle HTTP à
# nginx ; nginx relaie le `X-Forwarded-Proto` de Caddy (pair de confiance, mêmes
# plages que realip) au lieu de son propre `$scheme`. `request.is_secure()` est
# donc vrai pour une requête arrivée en HTTPS, même sous `settings.dev` — c'est
# ce qui pose `Secure` sur les cookies JWT et `device_trust_id`
# (`authentication.views._cookie_secure`). Un appelant direct ne peut pas forger
# l'en-tête : nginx l'écrase pour tout pair hors plages de confiance.
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
# Forçage optionnel de l'attribut `Secure` des cookies d'authentification :
# `1` toujours, `0` jamais (secours si un accès en HTTP pur doit rester
# connecté) ; absent ⇒
# décidé par requête (HTTPS au bord ⇒ Secure ; sinon `not DEBUG`).
_auth_cookie_secure = os.environ.get('AUTH_COOKIE_SECURE', '').strip().lower()
AUTH_COOKIE_SECURE = (
    True if _auth_cookie_secure in ('1', 'true', 'yes')
    else False if _auth_cookie_secure in ('0', 'false', 'no')
    else None)

# AFAC22 — origine publique de l'ERP pour les liens CLIENT absolus (lien de
# paiement, QR du PDF facture, partages WhatsApp, liens de signature GED).
# Lue par `getattr(settings, 'PUBLIC_BASE_URL', '')` dans ventes/ged : avant
# AFAC22 elle n'était déclarée nulle part, donc poser la variable dans le
# `.env` restait SANS effet. Vide (défaut) = comportement inchangé.
PUBLIC_BASE_URL = os.environ.get('PUBLIC_BASE_URL', '').strip()

# ADEP39 — fournisseur de paiement carte (PSP) de la page publique de
# paiement : lu par `getattr(settings, 'PAYMENT_PROVIDER', '')` dans
# `apps/ventes/public/paiement_views.py`. Avant ADEP39 il n'était déclaré
# nulle part, donc poser la variable dans le `.env` restait SANS effet.
# Vide (défaut) ou 'noop' = aucun lien carte (comportement inchangé).
PAYMENT_PROVIDER = os.environ.get('PAYMENT_PROVIDER', '').strip()

# ─────────────────────────────────────────────────────────────────────────────
# Fondation IA (core.ai) — sélection des fournisseurs par capacité.
# Dict {capacité: clé_fournisseur}. Le DÉFAUT de chaque capacité est 'noop' :
# sans configuration explicite, AUCUN appel externe n'a lieu, aucune dépendance
# n'est chargée et rien n'est facturé (la fonctionnalité « ne fait rien » plutôt
# que de casser). Pour activer une capacité, enregistrer un vrai fournisseur
# (core.ai.register_provider) et le sélectionner ici, ex. :
#   AI_PROVIDERS = {'ocr': 'zhipu', 'stt': 'whisper', 'llm': 'groq'}
# Un fournisseur sélectionné mais non configuré (clé absente) retombe lui-même
# sur le NO-OP — garantie « aucun appel sans config ». Capacités : 'ocr', 'stt',
# 'vision_qa', 'llm', 'vision_toit'. Lue depuis AI_PROVIDERS_JSON (JSON) si présente.
try:
    AI_PROVIDERS = _json.loads(os.environ.get('AI_PROVIDERS_JSON', '') or '{}')
    if not isinstance(AI_PROVIDERS, dict):
        AI_PROVIDERS = {}
except (ValueError, TypeError):
    AI_PROVIDERS = {}

# NTAI3 — masquage des données personnelles avant envoi à un LLM EXTERNE
# (« Trust Layer »). 'auto' (défaut) = actif dès qu'un fournisseur réel est
# utilisé, SAUF s'il est déclaré auto-hébergé ci-dessous ; '1' = toujours ;
# '0' = jamais (le chemin redevient octet-identique à l'existant). Le masquage
# ne touche QUE le texte transmis — jamais la donnée stockée.
AI_PII_REDACTION = os.environ.get('AI_PII_REDACTION', 'auto')

# NTAI3 — fournisseurs tournant SUR NOTRE infrastructure : la donnée ne quitte
# pas la maison, le masquage n'a donc pas lieu d'être (liste de clés séparées
# par des virgules, ex. « ollama,vllm »).
AI_SELF_HOSTED_PROVIDERS = tuple(
    cle.strip() for cle in
    (os.environ.get('AI_SELF_HOSTED_PROVIDERS', '') or '').split(',')
    if cle.strip())

# NTAI1 — tarifs des fournisseurs IA, en MAD pour 1 000 jetons :
#   AI_TOKEN_COSTS = {'groq': {'prompt': '0.02', 'completion': '0.06'}}
# VIDE par défaut, et c'est volontaire : un fournisseur sans tarif configuré
# produit un coût estimé de 0 accompagné de « cout_tarife: false » — un coût
# INCONNU, jamais présenté comme un coût nul (règle « zéro chiffre inventé »).
# Lue depuis AI_TOKEN_COSTS_JSON (JSON) si présente.
try:
    AI_TOKEN_COSTS = _json.loads(os.environ.get('AI_TOKEN_COSTS_JSON', '') or '{}')
    if not isinstance(AI_TOKEN_COSTS, dict):
        AI_TOKEN_COSTS = {}
except (ValueError, TypeError):
    AI_TOKEN_COSTS = {}

# NTAI17 — file de traitement documentaire IA (classification + extraction à
# l'upload GED). ÉTEINTE par défaut : sans clé IA, empiler des jobs que rien ne
# peut traiter n'apporte rien, et le dépôt d'une pièce reste byte-identique.
# L'activer (AI_DOCUMENT_JOBS_ENABLED=1) crée un job par pièce déposée ; le
# traitement lui-même reste key-gated (extraction no-op sans provider OCR).
AI_DOCUMENT_JOBS_ENABLED = (
    os.environ.get('AI_DOCUMENT_JOBS_ENABLED', '0') == '1')

# NTAI24 — index sémantique cross-module (core.ai.search). ÉTEINT par défaut :
# sans lui, aucune ligne d'index n'est écrite et chaque écriture métier reste
# byte-identique. Activé, l'index se remplit au post_save des fiches déclarées
# indexables ; le VECTEUR reste key-gated à part (sans fournisseur
# d'embeddings, la recherche retombe sur le plein-texte, sans appel réseau).
AI_SEMANTIC_INDEX_ENABLED = (
    os.environ.get('AI_SEMANTIC_INDEX_ENABLED', '0') == '1')

# ─────────────────────────────────────────────────────────────────────────────
# YHARD6 — endpoint /metrics (Prometheus). JAMAIS public par défaut : la vue
# (core/views.py::metrics_view) exige soit un utilisateur authentifié admin
# (IsAdminRole), soit — pour un scrape Prometheus sans session — une IP dans
# cet allowlist (ex. l'IP du serveur de monitoring interne). Vide par défaut =
# accès admin-only uniquement (aucune IP autorisée). ``django-prometheus`` est
# une dépendance OSS OPTIONNELLE (cf. requirements.txt) pour les métriques
# HTTP/DB standard ; l'endpoint fonctionne même sans elle (collecteurs custom
# YHARD6 en pur stdlib, cf. core/metrics.py).
METRICS_ALLOWED_IPS = [
    ip.strip() for ip in os.environ.get('METRICS_ALLOWED_IPS', '').split(',')
    if ip.strip()
]

# ─────────────────────────────────────────────────────────────────────────────
# NTPLT43 — logs JSON structurés taggés tenant (request_id/company/user/path/
# status/duration_ms). ACTIVABLE par LOG_FORMAT=json ; par défaut, AUCUNE config
# LOGGING n'est posée ici → le format actuel (défaut Django, ou celui de dev.py)
# reste strictement inchangé. En mode json, chaque ligne de log est un objet JSON
# ingérable tel quel par Loki/CloudWatch (doc: docs/observability.md).
LOG_FORMAT = os.environ.get('LOG_FORMAT', '').strip().lower()
if LOG_FORMAT == 'json':
    from core.logging_ext import build_logging_config
    LOGGING = build_logging_config(
        level=os.environ.get('LOG_LEVEL', 'INFO').upper())

# NTPLT43 — access log structuré par requête (une ligne INFO 'core.request' par
# requête). OFF par défaut ; automatiquement activé quand LOG_FORMAT=json.
REQUEST_ACCESS_LOG = (
    os.environ.get('REQUEST_ACCESS_LOG', '1' if LOG_FORMAT == 'json' else '0')
    == '1')

# NTPLT51 — trace des requêtes HTTP lentes. 0 (défaut) = désactivée. Au-delà du
# seuil (ms), une ligne WARNING 'core.slow_request' est émise (durée/path/tenant),
# et en DEBUG le compte SQL + les 3 requêtes les plus longues (CaptureQueries).
SLOW_REQUEST_MS = int(os.environ.get('SLOW_REQUEST_MS', '0') or '0')

# ─────────────────────────────────────────────────────────────────────────────
# Groupe NTMAR — Maroc & Afrique : e-invoicing DGI, PSP & mobile money (gated).
#
# NTMAR5 — flag maître de la facturation électronique DGI (apps.einvoice).
# OFF par défaut : l'app reste entièrement inerte (aucune écriture, aucun
# appel réseau) tant que le founder ne l'active pas explicitement.
EINVOICE_ENABLED = os.environ.get('EINVOICE_ENABLED', '0') == '1'

# NTMAR6 — provider de signature électronique certifiée. ``noop`` (défaut) :
# ``preparer_signature`` calcule l'empreinte mais ne signe JAMAIS — la
# signature certifiée dépend de la plateforme DGI live (gaté G14, décret non
# publié). Aucun provider réel n'est câblé dans ce lot.
EINVOICE_SIGNATURE_PROVIDER = os.environ.get(
    'EINVOICE_SIGNATURE_PROVIDER', 'noop')

# NTMAR7 — étend G14 : transmission Simpl réelle. OFF par défaut ; sans URL/clé
# configurée, ``transmettre()`` enregistre seulement l'intention (statut
# ``en_attente``) et n'émet AUCUNE requête sortante.
DGI_TRANSMISSION_ENABLED = os.environ.get('DGI_TRANSMISSION_ENABLED', '0') == '1'
DGI_TRANSMISSION_URL = os.environ.get('DGI_TRANSMISSION_URL', '')

# ─────────────────────────────────────────────────────────────────────────────
# ADEP32 — réglages de sécurité LUS par le code mais jamais déclarés
# (C-ADEP-004, D-ADEP-3 : aucune de ces clés n'est posée en prod → rien ne
# s'active au déploiement). Absentes = comportement inchangé.
#
# apps.identity (anomaly._geolocate) — chemin de la base GeoLite2 City. Vide =
# repli sur GEOIP2_CITY_DB puis géolocalisation inerte.
GEOIP_PATH = os.environ.get('GEOIP_PATH', '')
# core.search_backend — URL du cluster OpenSearch. Vide = Postgres FTS.
OPENSEARCH_URL = os.environ.get('OPENSEARCH_URL', '')
# core.throttling (ip_de_requete) — n'honorer l'en-tête CF-Connecting-IP que si
# Cloudflare est déclaré proxy de confiance. Booléen STRICT : seuls « 1 » et
# « true » l'activent ; toute autre valeur ou absente = faux.
CF_CONNECTING_IP_TRUSTED = (
    os.environ.get('CF_CONNECTING_IP_TRUSTED', '').strip().lower()
    in ('1', 'true'))

# ─────────────────────────────────────────────────────────────────────────────
# ADEP35 — apps.adsengine : webhook WhatsApp Cloud (attribution CTWA). Lus par
# whatsapp_webhook.py ET par l'écran santé (audit.boucle CTWA) — même source.
# Vides = webhook 404 + écran « inactif » (D-ADEP-3 : absentes en prod).
WHATSAPP_CLOUD_VERIFY_TOKEN = os.environ.get('WHATSAPP_CLOUD_VERIFY_TOKEN', '')
WHATSAPP_CLOUD_APP_SECRET = os.environ.get('WHATSAPP_CLOUD_APP_SECRET', '')
# Société ERP cible des conversations (sans elle : repli bruyant, écran inactif).
WHATSAPP_CLOUD_COMPANY_ID = os.environ.get('WHATSAPP_CLOUD_COMPANY_ID') or None

# ─────────────────────────────────────────────────────────────────────────────
# ADEP36 — apps.notifications : WhatsApp Business Cloud (BSP), lus par
# views_whatsapp_bsp._whatsapp_actif(). OFF tant que les DEUX ne sont pas posés
# (D-ADEP-3 : absents en prod). Booléen STRICT : seuls « 1 » et « true ».
WHATSAPP_ENABLED = (
    os.environ.get('WHATSAPP_ENABLED', '').strip().lower() in ('1', 'true'))
WHATSAPP_ACCESS_TOKEN = os.environ.get('WHATSAPP_ACCESS_TOKEN', '')

# ─────────────────────────────────────────────────────────────────────────────
# ADEP37 — apps.ged : signature électronique, co-édition Office, PAdES. Lus par
# `esign_active()`, `esign_provider_name()`, `office_edit_active()` et la
# signature PAdES de `apps/ged/services.py`. Avant ADEP37 ils n'étaient déclarés
# nulle part : les poser dans l'environnement restait SANS effet (C-ADEP-004).
# Absents = comportement inchangé (stub local, co-édition inactive).
# ESIGN_ENABLED : booléen STRICT, seuls « 1 » et « true » l'activent.
ESIGN_ENABLED = (
    os.environ.get('ESIGN_ENABLED', '').strip().lower() in ('1', 'true'))
ESIGN_PROVIDER = os.environ.get('ESIGN_PROVIDER', '').strip()
GED_OFFICE_URL = os.environ.get('GED_OFFICE_URL', '').strip()
GED_PADES_CERT_PATH = os.environ.get('GED_PADES_CERT_PATH', '').strip()
GED_PADES_KEY_PATH = os.environ.get('GED_PADES_KEY_PATH', '').strip()

# ─────────────────────────────────────────────────────────────────────────────
# ADEP38 — apps.portail : passerelle de paiement carte CMI, lus par `cmi_actif()`
# (`apps/portail/services.py`). Actif seulement si CMI_ENABLED (« 1 »/« true »,
# strict) ET CMI_MERCHANT_KEY non vide. Absents = faux, comme avant.
CMI_ENABLED = (
    os.environ.get('CMI_ENABLED', '').strip().lower() in ('1', 'true'))
CMI_MERCHANT_KEY = os.environ.get('CMI_MERCHANT_KEY', '').strip()

# taches — lien du raccourci Siri (vide = non proposé).
TACHES_RACCOURCI_SIRI_URL = os.environ.get('TACHES_RACCOURCI_SIRI_URL', '')
# ACAL489 (D-ACAL-33) — détection du toit par IA (core.ai.fournisseurs_claude, API Anthropic PAYANTE).
# Vides = éteinte (NO-OP). Active si AI_PROVIDERS['vision_toit'] = 'claude' ET les deux réglages posés.
# ACAL485 : DETECTION_TOIT_CAPTURE_CARTE (faux) ouvre l'origine « carte » après lecture des conditions par Reda.
VISION_TOIT_CLE_API, VISION_TOIT_MODELE, DETECTION_TOIT_CAPTURE_CARTE = (
    os.environ.get('VISION_TOIT_CLE_API', '').strip(), os.environ.get('VISION_TOIT_MODELE', '').strip(),
    os.environ.get('DETECTION_TOIT_CAPTURE_CARTE', '').strip().lower() in ('1', 'true'))
