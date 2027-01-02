"""FG24 — export/import de la CONFIGURATION entre sociétés.

Distinct d'``ExportSauvegarde`` (données métier) : on n'exporte QUE de la
configuration reproductible — profil (réglages, jamais les secrets/clés/logo),
rôles personnalisés, modèles de message, règles d'automatisation (sans état
d'exécution), surcharges de statut, textes de documents. JAMAIS de données
métier (clients, devis, stock…), JAMAIS de secrets (RIB, providers OCR, etc.).

Import ADDITIF, admin uniquement, company-scopé (la cible est TOUJOURS la
société de l'appelant, jamais lue du corps). Deux modes :

* ``merge`` (défaut) — crée ce qui manque, NE touche PAS l'existant ;
* ``overwrite`` — crée le manquant ET met à jour l'existant (par clé naturelle).

TP-44 — ``?dry_run=1`` déroule le MÊME import puis annule la transaction : la
réponse dit ce qui serait créé, changé, ignoré ou refusé, et porte une
``empreinte``. Renvoyée à l'écriture (``?empreinte=``), elle garantit que
seul ce qui a été montré s'applique (sinon 409 et nouvel aperçu).

Les types d'intervention / étapes de checklist (app ``installations``) sont
HORS périmètre de cet outil : ils ont leur propre amorçage et ne sont pas
touchés ici (on ne franchit pas la frontière d'une autre app pour les écrire).
"""
import hashlib
import json
from contextvars import ContextVar

from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import (
    OpenApiParameter, extend_schema, inline_serializer,
)
from rest_framework import serializers
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes,
)
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAdminRole

from core import passe_outre
from core.champs_stricts import EntierStrict
from core.parametres_requete import choix_ou_400
from core.texte_libre import ignores

from core.conflit_etat import ConflitEtat

from .journal_lisible import NOMS_CHAMPS, libelle_import
from .models import CompanyProfile, MessageTemplate, SettingsAuditLog
from .models_documents import DEVIS_TEXT_KEYS, DocumentTemplates
from .models_email import EmailTemplate
from .models_statuses import StatutConfig
from .montants_reglages import CLES_ARGENT_REGLE, ecarter, retirer
from .requetes_strictes import valider_corps

# Champs de profil EXPORTABLES — réglages métier reproductibles uniquement.
# Volontairement SANS : identité légale (ice/rc/cnss…), coordonnées, secrets
# (rib/banque/providers), clés d'objets (logo/signature), responsables par
# défaut (FK propres à la société source).
PROFILE_CONFIG_FIELDS = [
    'couleur_principale', 'payment_terms', 'quote_validity_days',
    'agricole_pump_hours',
    # AGR208 — repères énergie agricole datés et sourcés (ex-« bonbonne »).
    'reperes_energie_agricole',
    # AGR107 — réglages pompage société (nullable, sans défaut).
    'agricole_part_debit_forage_pct', 'agricole_marge_cable_descente_m',
    'agricole_salissure_supp_pct',
    # Q5 — délais commerciaux (texte libre court ; vide ⇒ délai non affiché).
    'delai_visite_technique', 'delai_installation',
    'doc_prefixes', 'doc_numbering',
    'tva_standard', 'tva_panneaux', 'onee_tarif_kwh', 'productible_kwh_kwc',
    'rendement_global', 'prix_cible_kwc_defaut',
    'remise_max_pct', 'discount_approval_threshold',
    # CIQ614 — SURCHARGES 82-21 de la société (NULL = seuil sourcé des
    # textes, exposé à part en lecture par ``seuils_sources``).
    'seuil_regime_declaration_kwc', 'seuil_regime_anre_kwc',
    # AGR606 — écart de recette pompage toléré (%), sans défaut.
    'recette_pompage_ecart_max_pct',
    # CIQ622 — réglages C&I de recette / suivi / garantie, sans défaut.
    'recette_ecart_pmax_pct', 'recette_echantillon_iv_pct',
    'recette_pr_seuil_interne', 'delai_intervention_suivi_heures',
    'delai_reception_definitive_mois',
    'recette_isolement_min_mohm',  # ACAL669 — isolement minimal, sans défaut.
    'securite_obligatoire_avant_demarrage',
    'garantie_production_autorisee', 'garantie_production_validation',
    # AMOT96 — entretien minimum C&I (MAD HT/kWc/an), sans défaut.
    'entretien_minimum_mad_kwc_an',
    # AMOT100 — facteur d'émission du réseau (valeur, source, date).
    'facteur_co2_reseau_g_kwh', 'facteur_co2_reseau_source',
    'facteur_co2_reseau_date',
    'devise_defaut', 'lead_sla_hours', 'overage_seuil_pct',
    # MRY8 — fenêtres d'appel de la société (forme `fenetres_appel` du
    # contrat MRY25) : elles decident QUAND une touche de cadence tombe
    # et servent de base au KPI premier contact en minutes OUVRÉES.
    'message_heure_debut', 'appel_heure_debut', 'appel_heure_fin',
    'heure_depart_depot',
    'vendredi_pause_debut', 'vendredi_pause_fin',
    'ramadan_debut', 'ramadan_fin',
    'ramadan_appel_debut', 'ramadan_appel_fin',
    'premier_contact_objectif_min',
    # FG22 — politique de sécurité (réglages, pas de secret).
    'password_min_length', 'password_require_complexity',
    'lockout_max_attempts', 'lockout_duration_minutes', 'password_expiry_days',
    'session_absolute_hours', 'session_idle_minutes', 'max_concurrent_sessions',
    'step_up_actions', 'allow_device_trust', 'login_banner_text',
    'audit_retention_days', 'dormant_days',
    # TP-07 — réglages simples que l'export oubliait sans le dire.
    'conditions_generales', 'forfaits_ci', 'bande_prix_kwc_ci', 'variante_pct',
    'commission_mode', 'commission_valeur', 'referral_enabled',
    'referral_reward', 'round_robin_leads_actif',
    'round_robin_plafond_leads_ouverts', 'salles_vente_actif',
    'apporteurs_actif', 'premier_contact_alerte_min',
    'premier_contact_escalade_min', 'devis_auto_depuis_tunnel', 'seuil_mql',
    'lead_sla_deassign_hours', 'rappel_pre_echeance_jours',
    'escompte_pct_defaut', 'escompte_jours_defaut',
    'tolerance_ecart_reglement', 'revue_factures_active',
    'factures_immuables', 'credit_hold_actif', 'credit_hold_retard_jours',
    'arrondi_caisse', 'comptabilite_auto_ecritures', 'dgi_export_actif',
    'taux_horaire_sav', 'exiger_acompte_avant_planification',
    'mode_garde_habilitation', 'signature_client_obligatoire',
    'reserver_stock_bc', 'methode_reservation_stock',
    'jours_alerte_peremption', 'stock_lots_series_actif',
    'stock_colisage_actif', 'stock_scan_actif', 'double_optin_actif',
    'pression_marketing_max_par_contact', 'pression_marketing_periode_jours',
    'sunset_fenetre_jours', 'seuil_approbation_envoi_masse',
    'langue_repli', 'langue_interface_verrouillee',
]

_IDENTITE = "identité légale ou coordonnées : propres à une société"
_PERSONNE = "désigne une personne de la société d'origine"
_SERVEUR = "dépend d'un branchement du serveur"
_LICENCE = "abonnement : réglé par l'éditeur"
#: Champs du profil que l'export laisse de côté, chacun avec sa raison. Un
#: champ nouveau qui n'est ni ici ni dans ``PROFILE_CONFIG_FIELDS`` échoue
#: dans ``tests_journal_sensible``.
PROFIL_NON_EXPORTE = {
    **dict.fromkeys((
        'nom', 'adresse', 'email', 'telephone', 'siret', 'tva_intra', 'ice',
        'identifiant_fiscal', 'rc', 'patente', 'cnss', 'capital_social',
        'forme_juridique', 'site_web', 'lien_avis_google', 'nif_cif',
        'numero_declaration_cndp', 'adresse_rue', 'adresse_code_postal',
        'adresse_ville', 'adresse_pays', 'adresse_provincia',
        'adresse_comunidad_autonoma', 'devise_tenant', 'fuseau_horaire',
        'timezone_affichage', 'logo_key', 'signature_key'), _IDENTITE),
    **dict.fromkeys(('rib', 'banque', 'instructions_paiement'),
                    "compte en banque : se saisit à l'écran, jamais par fichier"),
    **dict.fromkeys((
        'responsable_defaut_leads', 'responsable_leads_pro',
        'default_installer'), _PERSONNE),
    **dict.fromkeys((
        'dgi_transmission_actif', 'dgi_transmission_provider',
        'ocr_serie_provider', 'transcription_provider', 'photo_qa_provider',
        'rto_annonce_heures'), _SERVEUR),
    **dict.fromkeys(('plan', 'nb_sieges_max', 'essai_expire_le'), _LICENCE),
    'envois_client_coupes': 'exporté à part (« envois_client_coupes »)',
}


def champs_textes_documents():
    """APAR30 — textes de documents exportés, DÉRIVÉS de la source
    (``DEVIS_TEXT_KEYS`` + ``cgv_par_mode``) : la liste tenue à la main
    oubliait ``bpa_mention``, ``acceptance_stamp`` et ``cgv_par_mode``."""
    return list(DEVIS_TEXT_KEYS) + ['cgv_par_mode']


#: Champs exportés d'un modèle de message (APAR30 — EN/AR compris).
MESSAGE_FIELDS = ('corps_fr', 'corps_darija', 'corps_en', 'corps_ar')
#: Champs exportés d'un modèle d'e-mail (APAR30).
EMAIL_FIELDS = ('sujet', 'corps', 'sujet_en', 'corps_en', 'sujet_ar',
                'corps_ar')

#: APAR30 — v2 ajoute ``email_templates``, les textes EN/AR des messages et
#: les textes de documents dérivés. Un bundle v1 reste lisible (clés absentes
#: ignorées).
CONFIG_VERSION = 2


def _serialize_profile(profile, request=None):
    if profile is None:
        return {}
    return retirer({**{f: _jsonable(getattr(profile, f, None))
                       for f in PROFILE_CONFIG_FIELDS},
                    'envois_client_coupes': list(
                        profile.envois_client_coupes or [])}, request)


def _serialize_document_templates(company):
    row = DocumentTemplates.objects.filter(company=company).first()
    if row is None:
        return {}
    return {f: _jsonable(getattr(row, f, None))
            for f in champs_textes_documents()}


def _jsonable(value):
    import datetime
    from decimal import Decimal
    if isinstance(value, Decimal):
        return str(value)
    # MRY8 — les fenêtres d'appel introduisent des TimeField/DateField dans le
    # paquet de configuration : on les sérialise en ISO (« 08:30:00 »), forme
    # que Django re-coerce telle quelle à la ré-import. Sans cela, la valeur
    # dépendrait du rendu JSON de l'appelant.
    if isinstance(value, (datetime.time, datetime.date, datetime.datetime)):
        return value.isoformat()
    return value


def _serialize_roles(company):
    from apps.roles.models import Role
    out = []
    for r in Role.objects.filter(company=company):
        out.append({
            'nom': r.nom,
            'permissions': list(r.permissions or []),
            'est_systeme': r.est_systeme,
        })
    return out


def _serialize_message_templates(company):
    return [
        dict({'cle': m.cle}, **{f: getattr(m, f, '') for f in MESSAGE_FIELDS})
        for m in MessageTemplate.objects.filter(company=company)
    ]


def _serialize_email_templates(company):
    return [
        dict({'cle': e.cle}, **{f: getattr(e, f, '') for f in EMAIL_FIELDS})
        for e in EmailTemplate.objects.filter(company=company)
    ]


def _serialize_automation_rules(company, request=None):
    from apps.automation.models import AutomationRule
    out = []
    for r in AutomationRule.objects.filter(company=company):
        out.append(retirer({
            'nom': r.nom,
            'enabled': r.enabled,
            'trigger_type': r.trigger_type,
            'trigger_config': r.trigger_config,
            'action_type': r.action_type,
            'action_config': r.action_config,
            'requires_approval': r.requires_approval,
            'approval_threshold': _jsonable(r.approval_threshold),
            'ordre': r.ordre,
        }, request, CLES_ARGENT_REGLE))
    return out


def _serialize_statuts(company):
    return [
        {'domaine': s.domaine, 'cle': s.cle, 'libelle': s.libelle,
         'ordre': s.ordre, 'actif': s.actif}
        for s in StatutConfig.objects.filter(company=company)
    ]


@extend_schema(responses=inline_serializer('ConfigExport', {
    'version': serializers.IntegerField(),
    'profile': serializers.JSONField(),
    'document_templates': serializers.JSONField(),
    'roles': serializers.JSONField(),
    'message_templates': serializers.JSONField(),
    'email_templates': serializers.JSONField(),
    'automation_rules': serializers.JSONField(),
    'statuts': serializers.JSONField(),
}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier, HasPermissionOrLegacy('parametres_voir')])  # ADRG83
def config_export(request):
    """Exporte la configuration de la société de l'appelant (JSON)."""
    company = request.user.company if request.user.company_id else None
    if company is None:
        return Response({'detail': 'Aucune société.'}, status=400)
    profile = CompanyProfile.objects.filter(company=company).first()
    bundle = {
        'version': CONFIG_VERSION,
        'profile': _serialize_profile(profile, request),
        'document_templates': _serialize_document_templates(company),
        'roles': _serialize_roles(company),
        'message_templates': _serialize_message_templates(company),
        'email_templates': _serialize_email_templates(company),
        'automation_rules': _serialize_automation_rules(company, request),
        'statuts': _serialize_statuts(company),
    }
    return Response(bundle)


class _Journal:
    """TP-44 — ce que l'import en cours fait (ou ferait) : lignes montrées à
    l'aperçu, refus (tous, pas seulement le premier) et trace des effets."""

    def __init__(self):
        self.details, self.refus, self.effets = [], {}, []


_JOURNAL = ContextVar('config_import_journal')


def _refuser(erreurs):
    _JOURNAL.get().refus.update(erreurs)


def _montrer(action, libelle):
    journal = _JOURNAL.get()
    journal.details.append({'action': action, 'libelle': libelle})
    journal.effets.append([action, libelle])


def _ignorer(quoi, nom):
    _montrer('ignore', f'{quoi} « {nom or "sans nom"} » : non reconnu')


_LISTES = {
    'roles': 'Rôles', 'message_templates': 'Modèles de message',
    'email_templates': "Modèles d'e-mail", 'statuts': 'Statuts',
    'profile': 'Réglages de la société',
    'document_templates': 'Textes des documents',
    'automation_rules': 'Automatisations',
}


def _lieu(champ):
    """``statuts[4].libelle`` → « Statuts, ligne 5, libellé »."""
    tete, _sep, reste = champ.partition('.')
    nom, _sep, rang = tete.partition('[')
    morceaux = [_LISTES.get(nom, nom)]
    if rang:
        morceaux.append(f'ligne {int(rang[:-1]) + 1}')
    if reste:
        from .views_profile import _PROFILE_AUDIT_FIELDS
        morceaux.append(_PROFILE_AUDIT_FIELDS.get(
            reste, NOMS_CHAMPS.get(reste, reste.replace('_', ' '))))
    return ', '.join(morceaux)


def _refus_montres(refus):
    return [{
        'champ': champ, 'lieu': _lieu(champ),
        'message': ' '.join(str(m) for m in (
            msg if isinstance(msg, (list, tuple)) else [msg])),
    } for champ, msg in refus.items()]


def _empreinte(mode, corps, effets):
    """Change dès que le fichier, le mode ou l'effet sur la base change."""
    brut = json.dumps([mode, corps, effets], sort_keys=True, default=str)
    return hashlib.sha256(brut.encode()).hexdigest()


def _log_config_import_change(company, user, field, field_label, old, new,
                              cree=False, montre=True):
    """AUD808 — une ligne SettingsAuditLog par valeur réellement modifiée par
    ``config_import`` (section dédiée pour la distinguer des PATCH manuels du
    profil, qui restent en section 'profil'). Ignore les non-changements,
    comme ``_audit_profile_changes``."""
    if old == new:
        return
    _JOURNAL.get().effets.append([field, str(old), str(new)])
    if montre:
        _montrer('cree' if cree else 'change', libelle_import(field_label))
    SettingsAuditLog.log_change(
        company=company, user=user, section='config_import',
        field=field, field_label=field_label, old=old, new=new)


class ImportInvalide(Exception):
    """APAR29 — le bundle porte une valeur refusée par l'écran : l'import
    entier est annulé (tout-ou-rien) et l'appelant reçoit 400 nommant chaque
    champ."""

    def __init__(self, erreurs):
        super().__init__('Import de configuration invalide.')
        self.erreurs = erreurs


def _prefixer(prefixe, erreurs):
    return {f'{prefixe}.{champ}': msg for champ, msg in erreurs.items()}


def _nom(ligne):
    """Nom d'une ligne du fichier, vide s'il n'est pas un texte."""
    nom = ligne.get('nom')
    return nom.replace('\x00', '').strip() if isinstance(nom, str) else ''


def _connu(cle, valides):
    return isinstance(cle, str) and cle in valides


def _ligne_valide(lieu, ser):
    """Une ligne passe les contrôles de SON écran ; un refus d'état (dernier
    Directeur…) est montré comme un refus de valeur."""
    try:
        if ser.is_valid():
            return True
        erreurs = ser.errors
    except (ConflitEtat, PermissionDenied) as exc:
        detail = exc.detail
        erreurs = detail if isinstance(detail, dict) else {'detail': [detail]}
        erreurs = {k: v for k, v in erreurs.items() if k != 'code'}
    _refuser(_prefixer(lieu, erreurs))
    return False


def _textes_valides(lieu, modele, ligne, champs):
    """Chaque champ est un texte que la base accepte (type, longueur)."""
    refus = {}
    for champ in champs:
        valeur = ligne.get(champ)
        longueur = modele._meta.get_field(champ).max_length
        if valeur is not None and not isinstance(valeur, str):
            refus[champ] = ['Texte attendu.']
        elif valeur and '\x00' in valeur:
            refus[champ] = ['Caractère interdit.']
        elif valeur and longueur and len(valeur) > longueur:
            refus[champ] = [f'{longueur} caractères au plus.']
    _refuser(_prefixer(lieu, refus))
    return not refus


def _import_profile(company, data, overwrite, user=None, request=None):
    from .serializers_company import CompanyProfileSerializer
    from .views_profile import _PROFILE_AUDIT_FIELDS
    # Politique simple : merge n'écrase JAMAIS un profil existant déjà créé ;
    # overwrite applique. Comme un profil existe toujours (get_or_create),
    # on n'applique le profil qu'en mode overwrite.
    if not overwrite:
        return 0
    profile = CompanyProfile.get(company)
    for f in sorted(set(data) & set(PROFIL_NON_EXPORTE)
                    - {'envois_client_coupes'}):
        _montrer('ignore', f'{_PROFILE_AUDIT_FIELDS.get(f, f)} : '
                           f'{PROFIL_NON_EXPORTE[f]}')
    valeurs = {f: data[f] for f in PROFILE_CONFIG_FIELDS if f in data}
    envois = _import_envois(company, profile, data, user)
    if not valeurs:
        if envois:
            profile.save(update_fields=['envois_client_coupes'])
        return envois
    # APAR29 — les MÊMES validations que ``PATCH /parametres/update/`` : une
    # TVA négative ou une remise à 900 % n'entre plus par l'import.
    ser = CompanyProfileSerializer(
        profile, data=valeurs, partial=True, context={'request': request})
    if not ser.is_valid():
        _refuser(_prefixer('profile', ser.errors))
        return 0
    changed = []
    for f, new in ser.validated_data.items():
        old = getattr(profile, f, None)
        _log_config_import_change(
            company, user, f, _PROFILE_AUDIT_FIELDS.get(f, f), old, new)
        setattr(profile, f, new)
        changed.append(f)
    if changed:
        profile.save()
    return len(changed) + envois


def _import_envois(company, profile, data, user):
    """D-PP-44 — les messages coupés : une ligne de journal par message, avec
    les mots de la page « Ce que vos clients reçoivent »."""
    if 'envois_client_coupes' not in data:
        return 0
    from .envois_clients import TITRES_COUPABLES
    voulus = data['envois_client_coupes'] or []
    if not isinstance(voulus, list) or not all(
            isinstance(c, str) and c in TITRES_COUPABLES for c in voulus):
        _refuser({'profile.envois_client_coupes': [
            'Un des messages à couper ne se coupe pas ici.']})
        return 0
    avant, apres = set(profile.envois_client_coupes or []), set(voulus)
    mots = {True: 'Coupé', False: 'En marche'}
    for cle in sorted(avant ^ apres):
        _log_config_import_change(
            company, user, 'envois_client_coupes',
            f'Message au client « {TITRES_COUPABLES[cle]} »',
            mots[cle in avant], mots[cle in apres])
    profile.envois_client_coupes = sorted(apres)
    return int(avant != apres)


def _import_document_templates(company, data, overwrite, user=None):
    from django.db.models import F

    from .serializers_documents import DocumentTemplatesSerializer
    from .views_documents import _refuser_accolades
    if not data or not overwrite:
        return 0
    row, _ = DocumentTemplates.objects.get_or_create(company=company)
    valeurs = {f: data[f] for f in champs_textes_documents() if f in data}
    if not valeurs:
        return 0
    # APAR30 — mêmes validations que l'écran (``cgv_bullets`` liste,
    # ``cgv_par_mode`` forme fermée).
    ser = DocumentTemplatesSerializer(row, data=valeurs, partial=True)
    if not ser.is_valid():
        _refuser(_prefixer('document_templates', ser.errors))
        return 0
    try:
        _refuser_accolades({f: getattr(row, f, None) for f in valeurs},
                           ser.validated_data)
    except ConflitEtat as exc:
        _refuser(_prefixer('document_templates', {
            f: phrase for f, phrase in exc.detail.items() if f != 'detail'}))
        return 0
    changed = []
    for f, new in ser.validated_data.items():
        old = getattr(row, f, None)
        if old == new:
            continue
        _log_config_import_change(
            company, user, f'document_template.{f}',
            f'Modèle de document — {f}', old, new)
        setattr(row, f, new)
        changed.append(f)
    if changed:
        row.save(update_fields=changed)
        # APAR30 — nouvelle révision des textes, comme l'écran (N67).
        DocumentTemplates.objects.filter(pk=row.pk).update(
            version=F('version') + 1)
    return len(changed)


def _import_roles(company, rows, overwrite, user=None, request=None):
    from apps.roles.models import Role
    from apps.roles.serializers import RoleSerializer
    created = updated = 0
    for i, r in enumerate(rows or []):
        nom = _nom(r)
        if not nom:
            _ignorer('Rôle', nom)
            continue
        # On ne réécrit JAMAIS les rôles système (perms canoniques gérées par
        # init_roles) — on n'importe que des rôles personnalisés.
        if r.get('est_systeme'):
            continue
        existing = Role.objects.filter(company=company, nom=nom).first()
        # APOD79 — seul un Directeur importe un rôle qui gagne ou perd le
        # passe-outre ; rien n'est écrit (tout-ou-rien de l'import).
        ecrit = existing is None or (overwrite and not existing.est_systeme)
        if ecrit and isinstance(r.get('permissions'), list) and passe_outre.octroi_refuse(
                user, existing.permissions if existing else [], r.get('permissions')):
            _refuser({'roles': [passe_outre.REFUS_OCTROI]})
            continue
        if not ecrit:
            continue
        # Les contrôles de l'écran Rôles, dernier Directeur compris : l'import
        # pouvait lui retirer ses droits et laisser la société sans personne.
        ser = RoleSerializer(
            existing, data={'nom': nom, 'permissions': r.get('permissions')},
            context={'request': request})
        if not _ligne_valide(f'roles[{i}]', ser):
            continue
        new_permissions = list(ser.validated_data['permissions'])
        if existing is None:
            Role.objects.create(
                company=company, nom=nom, permissions=new_permissions,
                est_systeme=False)
            _log_config_import_change(  # APAR29 — créations journalisées
                company, user, f'role.{nom}', f'Rôle « {nom} » — créé',
                None, new_permissions, cree=True)
            created += 1
        else:
            _log_config_import_change(
                company, user, f'role.{nom}.permissions',
                f'Rôle « {nom} » — permissions',
                list(existing.permissions or []), new_permissions)
            existing.permissions = new_permissions
            existing.save(update_fields=['permissions'])
            updated += 1
    return created, updated


def _import_message_templates(company, rows, overwrite, user=None):
    from .views_messages import (
        _unknown_placeholders, placeholders_autorises,
    )
    from .texte_modele import refus_accolade
    valid = {c.value for c in MessageTemplate.Cle}
    created = updated = 0
    for i, r in enumerate(rows or []):
        cle = r.get('cle')
        if not _connu(cle, valid):
            _ignorer('Modèle de message', cle)
            continue
        if not _textes_valides(
                f'message_templates[{i}]', MessageTemplate, r, MESSAGE_FIELDS):
            continue
        # APAR30 — même liste blanche que l'écran Messages (APAR12).
        refuse = False
        for champ in MESSAGE_FIELDS:
            accolade = refus_accolade(r.get(champ) or '')
            if accolade:
                refuse = True
                _refuser({f'message_templates[{i}].{champ}': [accolade]})
                continue
            inconnus = _unknown_placeholders(r.get(champ) or '', cle)
            if inconnus:
                refuse = True
                _refuser({
                    f'message_templates[{i}].{champ}': [
                        f'Mot entre accolades non reconnu : {", ".join(inconnus)}. '
                        f'Mots possibles : '
                        f'{" ".join(placeholders_autorises(cle)) or "aucun"}.']})
        if refuse:
            continue
        existing = MessageTemplate.objects.filter(
            company=company, cle=cle).first()
        if existing is None:
            MessageTemplate.objects.create(
                company=company, cle=cle,
                **{f: r.get(f, '') or '' for f in MESSAGE_FIELDS})
            _log_config_import_change(  # APAR29 — créations journalisées
                company, user, f'message_template.{cle}',
                f'Modèle de message « {cle} » — créé', None,
                r.get('corps_fr', '') or '', cree=True)
            for f in MESSAGE_FIELDS[1:]:  # TP-07 — les autres langues aussi
                _log_config_import_change(
                    company, user, f'message_template.{cle}.{f}',
                    f'Modèle de message « {cle} » — {f}', '',
                    r.get(f, '') or '', montre=False)
            created += 1
        elif overwrite:
            new_fr = r.get('corps_fr', '') or ''
            new_darija = r.get('corps_darija', '') or ''
            _log_config_import_change(
                company, user, f'message_template.{cle}.corps_fr',
                f'Modèle de message « {cle} » — corps FR',
                existing.corps_fr, new_fr)
            _log_config_import_change(
                company, user, f'message_template.{cle}.corps_darija',
                f'Modèle de message « {cle} » — corps Darija',
                existing.corps_darija, new_darija)
            existing.corps_fr = new_fr
            existing.corps_darija = new_darija
            for f in ('corps_en', 'corps_ar'):  # APAR30 — EN/AR aussi
                if f in r:
                    nouveau = r.get(f) or ''
                    _log_config_import_change(
                        company, user, f'message_template.{cle}.{f}',
                        f'Modèle de message « {cle} » — {f}',
                        getattr(existing, f, ''), nouveau)
                    setattr(existing, f, nouveau)
            existing.save(update_fields=list(MESSAGE_FIELDS))
            updated += 1
    return created, updated


def _import_email_templates(company, rows, overwrite, user=None):
    """APAR30 — modèles d'e-mail (absents de l'export jusqu'ici), validés
    comme l'écran : liste blanche de placeholders ET rendu (APAR13)."""
    from .models_email import erreur_de_rendu
    from .serializers_email import (
        EMAIL_TEMPLATE_PLACEHOLDERS, _unknown_placeholders,
    )
    valid = {c.value for c in EmailTemplate.Cle}
    created = updated = 0
    for i, r in enumerate(rows or []):
        cle = r.get('cle')
        if not _connu(cle, valid):
            _ignorer("Modèle d'e-mail", cle)
            continue
        if not _textes_valides(
                f'email_templates[{i}]', EmailTemplate, r, EMAIL_FIELDS):
            continue
        refuse = False
        for champ in EMAIL_FIELDS:
            texte = r.get(champ) or ''
            erreur = erreur_de_rendu(texte)
            inconnus = _unknown_placeholders(texte, cle)
            if erreur or inconnus:
                autorises = ' '.join(
                    EMAIL_TEMPLATE_PLACEHOLDERS.get(cle, [])) or 'aucun'
                refuse = True
                _refuser({f'email_templates[{i}].{champ}': [
                    erreur or (f'Mot entre accolades non reconnu : '
                               f'{", ".join(inconnus)}. Mots '
                               f'possibles : {autorises}.')]})
        if refuse:
            continue
        valeurs = {f: r.get(f, '') or '' for f in EMAIL_FIELDS if f in r}
        existing = EmailTemplate.objects.filter(
            company=company, cle=cle).first()
        if existing is None:
            EmailTemplate.objects.create(company=company, cle=cle, **valeurs)
            _log_config_import_change(
                company, user, f'email_template.{cle}',
                f"Modèle d'e-mail « {cle} » — créé", None,
                valeurs.get('sujet', ''), cree=True)
            for f in EMAIL_FIELDS[1:]:  # TP-07 — corps et traductions aussi
                _log_config_import_change(
                    company, user, f'email_template.{cle}.{f}',
                    f"Modèle d'e-mail « {cle} » — {f}", '',
                    valeurs.get(f, ''), montre=False)
            created += 1
        elif overwrite:
            for f, v in valeurs.items():
                _log_config_import_change(
                    company, user, f'email_template.{cle}.{f}',
                    f"Modèle d'e-mail « {cle} » — {f}",
                    getattr(existing, f, ''), v)
                setattr(existing, f, v)
            existing.save()
            updated += 1
    return created, updated


#: Champs d'une règle lus du fichier.
CHAMPS_REGLE = (
    'enabled', 'trigger_type', 'trigger_config', 'action_type',
    'action_config', 'requires_approval', 'approval_threshold', 'ordre')


def _champs_regle(ligne, existante):
    """Ce que la ligne change vraiment : une clé absente laisse la valeur en
    base (seuil retiré d'un export fait sans le droit des montants), et une
    ancienne règle reprise telle quelle ne repasse pas les contrôles."""
    data = {k: ligne[k] for k in CHAMPS_REGLE if k in ligne}
    for k in ('trigger_config', 'action_config'):
        if k in data and data[k] is None:
            data[k] = {}
    if existante is None:
        return data
    return {k: v for k, v in data.items()
            if _jsonable(getattr(existante, k)) != v}


def _import_automation_rules(company, rows, overwrite, user=None,
                             request=None):
    from apps.automation.models import (
        ActionType, AutomationRule, TriggerType, creer_version_automation_rule,
    )
    from apps.automation.serializers import AutomationRuleSerializer
    valid_trig = {c.value for c in TriggerType}
    valid_act = {c.value for c in ActionType}
    created = updated = 0
    for i, r in enumerate(rows or []):
        r = ecarter(r, request, CLES_ARGENT_REGLE)
        nom = _nom(r)
        trig = r.get('trigger_type')
        act = r.get('action_type')
        if not nom or not _connu(trig, valid_trig) or not _connu(act, valid_act):
            _ignorer('Règle', nom)
            continue
        existing = AutomationRule.objects.filter(
            company=company, nom=nom).first()
        if existing is not None and not overwrite:
            continue
        # Les contrôles de l'écran Automatisations (« enabled »: "false"
        # mettait la règle en marche).
        data = _champs_regle(r, existing)
        ser = AutomationRuleSerializer(
            existing, data={'nom': nom, **data}, partial=existing is not None,
            context={'request': request})
        if not _ligne_valide(f'automation_rules[{i}]', ser):
            continue
        valeurs = {k: v for k, v in ser.validated_data.items() if k != 'nom'}
        if existing is None:
            AutomationRule.objects.create(company=company, nom=nom, **valeurs)
            _log_config_import_change(  # APAR29 — créations journalisées
                company, user, f'automation_rule.{nom}',
                f'Règle « {nom} » — créée', None, f'{trig} → {act}',
                cree=True)
            created += 1
            continue
        if valeurs:  # restaurable, comme une modification à l'écran
            creer_version_automation_rule(existing, auteur=user)
        for k, v in valeurs.items():
            _log_config_import_change(
                company, user, f'automation_rule.{nom}.{k}',
                f'Règle « {nom} » — {k}', getattr(existing, k, None), v)
            setattr(existing, k, v)
        existing.save()
        updated += 1
    return created, updated


def _import_statuts(company, rows, overwrite, user=None):
    from .serializers_statuses import StatutConfigSerializer
    from .statuses_defaults import (
        VALID_DOMAINES, default_keys, nom_du_statut,
    )
    created = updated = 0
    for i, r in enumerate(rows or []):
        domaine = r.get('domaine')
        cle = r.get('cle')
        if not _connu(domaine, VALID_DOMAINES) or not _connu(
                cle, default_keys(domaine)):
            _ignorer('Statut', cle)
            continue
        existing = StatutConfig.objects.filter(
            company=company, domaine=domaine, cle=cle).first()
        if existing is not None and not overwrite:
            continue
        # APAR29 — mêmes validations que l'écran (libellé ≤ 120…) ; une
        # ligne refusée annule TOUT l'import.
        ser = StatutConfigSerializer(data={
            'domaine': domaine, 'cle': cle,
            'libelle': r.get('libelle', '') or '',
            'ordre': r.get('ordre') or 0,
            'actif': r.get('actif', True)})
        if not ser.is_valid():
            _refuser(_prefixer(f'statuts[{i}]', ser.errors))
            continue
        if existing is None:
            StatutConfig.objects.create(
                company=company, domaine=domaine, cle=cle,
                libelle=ser.validated_data.get('libelle', ''),
                ordre=ser.validated_data.get('ordre', 0),
                actif=ser.validated_data.get('actif', True))
            _log_config_import_change(  # APAR29 — créations journalisées
                company, user, f'statut.{domaine}.{cle}',
                f'{nom_du_statut(domaine, cle)} — créé', None,
                ser.validated_data.get('libelle', ''), cree=True)
            created += 1
        else:
            new_vals = {
                'libelle': ser.validated_data.get('libelle', ''),
                'ordre': ser.validated_data.get('ordre', 0),
                'actif': ser.validated_data.get('actif', True),
            }
            for k, v in new_vals.items():
                _log_config_import_change(
                    company, user, f'statut.{domaine}.{cle}.{k}',
                    f'{nom_du_statut(domaine, cle)} — {k}',
                    getattr(existing, k, None), v)
                setattr(existing, k, v)
            existing.save(update_fields=['libelle', 'ordre', 'actif'])
            updated += 1
    return created, updated


class ConfigImportRequestSerializer(serializers.Serializer):
    """ENF11 — forme du bundle d'import (celle de l'export). Clés toutes
    optionnelles (un bundle v1 en porte moins) ; une clé de FORME fausse (liste
    de lignes qui n'en est pas une, ligne non objet) répond 400 au lieu de
    lever en cours d'import (500) ou d'être ignorée en 200."""

    version = EntierStrict(required=False, allow_null=True)
    profile = serializers.DictField(required=False, allow_null=True)
    document_templates = serializers.DictField(
        required=False, allow_null=True)
    roles = serializers.ListField(
        child=serializers.DictField(), required=False, allow_null=True)
    message_templates = serializers.ListField(
        child=serializers.DictField(), required=False, allow_null=True)
    email_templates = serializers.ListField(
        child=serializers.DictField(), required=False, allow_null=True)
    automation_rules = serializers.ListField(
        child=serializers.DictField(), required=False, allow_null=True)
    statuts = serializers.ListField(
        child=serializers.DictField(), required=False, allow_null=True)


_CREE_MAJ = inline_serializer('ConfigImportCompte', {
    'created': serializers.IntegerField(),
    'updated': serializers.IntegerField(),
})


@extend_schema(
    parameters=[OpenApiParameter(
        'mode', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False,
        enum=['merge', 'overwrite'],
        description='merge (défaut, additif) ou overwrite.'),
        OpenApiParameter(
            'dry_run', OpenApiTypes.STR, OpenApiParameter.QUERY,
            required=False, enum=['0', '1'],
            description='1 : aperçu seul, rien n’est écrit.'),
        OpenApiParameter(
            'empreinte', OpenApiTypes.STR, OpenApiParameter.QUERY,
            required=False,
            description='Empreinte de l’aperçu accepté (409 si périmée).')],
    request=ConfigImportRequestSerializer,
    responses=inline_serializer('ConfigImportResultat', {
        'mode': serializers.CharField(),
        'roles': _CREE_MAJ,
        'message_templates': _CREE_MAJ,
        'email_templates': _CREE_MAJ,
        'automation_rules': _CREE_MAJ,
        'statuts': _CREE_MAJ,
        'profile_fields_changed': serializers.JSONField(),
        'document_template_fields_changed': serializers.JSONField(),
        'apercu': serializers.BooleanField(required=False),
        'details': serializers.JSONField(required=False),
        'refus': serializers.JSONField(required=False),
        'empreinte': serializers.CharField(required=False),
    }))
@api_view(['POST'])
# TP-16 — gérer les rôles ne suffit pas : l'import écrit des réglages.
@permission_classes([IsAdminRole, HasPermissionOrLegacy('parametres_modifier')])
@parser_classes([JSONParser])  # ENF8 (D2) — aucun upload
def config_import(request):
    """Importe une configuration dans la société de l'appelant (additif).

    Corps : le bundle exporté. ``?mode=merge`` (défaut) ou ``?mode=overwrite``.
    La société cible est TOUJOURS celle de l'appelant (jamais lue du corps)."""
    company = request.user.company if request.user.company_id else None
    if company is None:
        return Response({'detail': 'Aucune société.'}, status=400)
    # ENF11 — mode hors énumération publiée et bundle de forme fausse : 400.
    mode = choix_ou_400(request, 'mode', ('merge', 'overwrite'))
    overwrite = mode == 'overwrite'
    apercu = choix_ou_400(request, 'dry_run', ('0', '1')) == '1'
    attendue = request.query_params.get('empreinte')
    data = valider_corps(ConfigImportRequestSerializer, request)
    # S-11 — un autre fichier JSON se lisait « rien à changer ».
    if request.data and not set(data) - {'version'}:
        raise ConflitEtat("Ce fichier n'est pas une configuration exportée "
                          'depuis ces réglages.')

    user = request.user
    # APAR29 — TOUT-OU-RIEN : une valeur refusée annule l'import entier
    # (transaction), et la réponse nomme chaque champ fautif.
    journal = _Journal()
    jeton = _JOURNAL.set(journal)
    try:
        with transaction.atomic():
            roles_c, roles_u = _import_roles(
                company, data.get('roles'), overwrite, user=user,
                request=request)
            msg_c, msg_u = _import_message_templates(
                company, data.get('message_templates'), overwrite, user=user)
            mail_c, mail_u = _import_email_templates(
                company, data.get('email_templates'), overwrite, user=user)
            rule_c, rule_u = _import_automation_rules(
                company, data.get('automation_rules'), overwrite, user=user,
                request=request)
            stat_c, stat_u = _import_statuts(
                company, data.get('statuts'), overwrite, user=user)
            profile_changed = _import_profile(
                company, data.get('profile') or {}, overwrite, user=user,
                request=request)
            doc_changed = _import_document_templates(
                company, data.get('document_templates') or {}, overwrite,
                user=user)
            empreinte = _empreinte(
                'overwrite' if overwrite else 'merge', request.data,
                [journal.effets, sorted(journal.refus)])
            perime = bool(attendue) and attendue != empreinte
            if journal.refus and not apercu:
                raise ImportInvalide(journal.refus)
            if apercu or perime:
                transaction.set_rollback(True)
    except ImportInvalide as exc:
        return Response(exc.erreurs, status=400)
    finally:
        _JOURNAL.reset(jeton)

    bilan = {
        'mode': 'overwrite' if overwrite else 'merge',
        'roles': {'created': roles_c, 'updated': roles_u},
        'message_templates': {'created': msg_c, 'updated': msg_u},
        'email_templates': {'created': mail_c, 'updated': mail_u},
        'automation_rules': {'created': rule_c, 'updated': rule_u},
        'statuts': {'created': stat_c, 'updated': stat_u},
        'profile_fields_changed': profile_changed,
        'document_template_fields_changed': doc_changed,
    }
    if apercu or perime:
        bilan.update(
            apercu=True, details=journal.details, empreinte=empreinte,
            refus=_refus_montres(journal.refus))
    notes = ignores(request)
    if notes:
        bilan['champs_ignores'] = notes
    return Response(bilan, status=409 if perime and not apercu else 200)
