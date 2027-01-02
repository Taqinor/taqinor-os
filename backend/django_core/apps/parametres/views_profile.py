"""Vues du profil entreprise (lecture + mise à jour, avec audit N55).

Domaine « Société & identité / Devis & logique métier ». Extrait de l'ancien
``views.py`` sans aucun changement d'endpoint, de permission ni de
comportement."""
from django.db import transaction
from django.utils.dateparse import parse_datetime
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view, parser_classes, permission_classes,
)
from rest_framework.parsers import JSONParser
from rest_framework.response import Response

from authentication.permissions import (
    HasPermissionOrLegacy, IsAdminOrResponsableTier, IsAdminRole, IsAnyRole,
)
from core.texte_libre import ignores

from . import mise_en_route
from .erreurs_metier import valider_ou_conflit
from .models import CompanyProfile, SettingsAuditLog
from .selectors import reste_a_regler
from .serializers import CompanyProfileSerializer
from .views_common import _audit_company, _profile, societe_exigee


# AUD807 — libellés FR pour les champs de profil audités. Cette table n'est
# PLUS la source de vérité de « qui est audité » (voir
# `_build_profile_audit_fields` plus bas, dérivé par introspection du
# modèle) : elle fournit seulement de jolis libellés pour les champs déjà
# habillés ; un champ non listé ici reçoit un libellé par défaut.
_PROFILE_FIELD_LABELS = {
    'nom': 'Nom',
    'adresse': 'Adresse',
    'email': 'Email',
    'telephone': 'Téléphone',
    'siret': 'SIRET',
    'tva_intra': 'TVA intra',
    'ice': 'ICE',
    'identifiant_fiscal': 'Identifiant fiscal',
    'rc': 'Registre de commerce',
    'patente': 'Patente',
    'cnss': 'CNSS',
    'rib': 'RIB',
    'banque': 'Banque',
    'instructions_paiement': 'Instructions de paiement',
    'conditions_generales': 'Conditions générales',
    'couleur_principale': 'Couleur principale',
    'responsable_defaut_leads': 'Responsable par défaut des leads',
    'responsable_leads_pro':
        'Responsable des leads commerciaux et industriels',
    'default_installer': 'Installateur par défaut',
    'payment_terms': 'Échéancier de paiement',
    'quote_validity_days': 'Validité du devis (jours)',
    'agricole_pump_hours':
        "Heures de repli si l'irradiation du site est indisponible",
    'agricole_part_debit_forage_pct':
        'Part du débit déclaré du forage utilisable (%)',
    'agricole_marge_cable_descente_m':
        'Marge du câble de descente (m)',
    'agricole_salissure_supp_pct': 'Supplément de salissure (%)',
    'recette_pompage_ecart_max_pct':
        'Écart de recette pompage toléré (%)',
    'forfaits_ci': 'Forfaits des prestations C&I (sourcés)',
    'bande_prix_kwc_ci':
        'Contrôle interne du prix au kWc C&I (jamais imprimé)',
    'reperes_energie_agricole':
        'Repères énergie agricole (butane, gasoil — datés et sourcés)',
    'delai_visite_technique': 'Délai de visite technique (indicatif)',
    'delai_installation': "Délai d'installation (indicatif)",
    'doc_prefixes': 'Préfixes de numérotation',
    'doc_numbering': 'Numérotation (largeur / réinitialisation)',
    'tva_standard': 'TVA standard',
    'tva_panneaux': 'TVA panneaux',
    'onee_tarif_kwh': 'Tarif ONEE (kWh)',
    'productible_kwh_kwc': 'Productible (kWh/kWc)',
    'discount_approval_threshold': "Seuil d'approbation de remise",
    'rendement_global': 'Rendement global',
    'prix_cible_kwc_defaut': 'Prix cible /kWc par défaut',
    'remise_max_pct': 'Limite de remise (%)',
    'commission_mode': 'Commission — mode',
    'commission_valeur': 'Commission — valeur',
    'referral_enabled': 'Parrainage activé',
    'referral_reward': 'Parrainage — récompense par défaut',
    # WR12 — flags exposés en Paramètres (FG28 SLA + N105 export DGI).
    'lead_sla_hours': 'SLA premier contact (heures)',
    # MRY8 — fenêtres d'appel (libellés FR de l'écran Paramètres).
    'message_heure_debut': 'Début des messages',
    'heure_depart_depot': 'Heure de départ du dépôt',
    'appel_heure_debut': 'Début des appels',
    'appel_heure_fin': 'Fin des appels',
    'vendredi_pause_debut': 'Vendredi — début de pause',
    'vendredi_pause_fin': 'Vendredi — fin de pause',
    'ramadan_debut': 'Ramadan — début',
    'ramadan_fin': 'Ramadan — fin',
    'ramadan_appel_debut': 'Ramadan — début des appels',
    'ramadan_appel_fin': 'Ramadan — fin des appels',
    'premier_contact_objectif_min':
        'Objectif premier contact (minutes ouvrées)',
    'dgi_export_actif': 'Export DGI activé',
    # QG9 — pourcentage configurable des variantes de devis.
    'variante_pct': 'Pourcentage des variantes de devis',
    # Module d'exécution terrain (F9–F20) — interfaces swappables + seuil F12.
    'ocr_serie_provider': 'Fournisseur OCR n° de série (F9)',
    'transcription_provider': 'Fournisseur de transcription (F14)',
    'photo_qa_provider': 'Fournisseur QA photo IA (F20)',
    'overage_seuil_pct': 'Seuil de dépassement consommation (%) (F12)',
    # XFAC24 — immutabilité de la facture émise (opt-in, correction par avoir).
    'factures_immuables': 'Factures immuables après émission',
    # M-4 — sans ces noms, le journal et les refus montraient le nom technique.
    'seuil_regime_declaration_kwc': 'Seuil du régime de déclaration (kWc)',
    'seuil_regime_anre_kwc': 'Seuil du régime ANRE (kWc)',
    'recette_ecart_pmax_pct': 'Écart de puissance toléré à la recette (%)',
    'recette_echantillon_iv_pct':
        'Échantillon de courbes I-V à la recette (%)',
    'recette_pr_seuil_interne': 'Seuil interne de performance ratio (%)',
    'recette_isolement_min_mohm': 'Isolement minimal à la recette (MΩ)',
    'delai_intervention_suivi_heures':
        "Délai d'intervention du suivi (heures)",
    'delai_reception_definitive_mois': 'Délai de réception définitive (mois)',
    'securite_obligatoire_avant_demarrage':
        'Contrôle de sécurité obligatoire avant démarrage',
    'garantie_production_autorisee': 'Garantie de production autorisée',
    'garantie_production_validation':
        'Garantie de production : qui a validé et quand',
    'dgi_transmission_actif': 'Transmission à la DGI',
    'dgi_transmission_provider': 'Service de transmission à la DGI',
    'reserver_stock_bc': 'Réserver le stock au bon de commande',
    'password_min_length': 'Longueur minimale du mot de passe',
    'password_require_complexity': 'Mot de passe complexe exigé',
    'lockout_max_attempts': 'Échecs avant verrouillage',
    'lockout_duration_minutes': 'Durée du verrouillage (minutes)',
    'password_expiry_days': 'Expiration du mot de passe (jours)',
    'session_absolute_hours': "Durée maximale d'une session (heures)",
    'session_idle_minutes': 'Déconnexion après inactivité (minutes)',
    'max_concurrent_sessions': 'Nombre maximal de sessions par personne',
    'step_up_actions': 'Gestes qui redemandent une vérification',
    'allow_device_trust': 'Appareils de confiance permis',
    'login_banner_text': 'Message affiché à la connexion',
    'audit_retention_days': 'Conservation du journal (jours)',
    'dormant_days': 'Désactivation des comptes inactifs (jours)',
    'seuil_mql': 'Score à partir duquel un lead est qualifié',
    'lead_sla_deassign_hours': "Retrait d'un lead sans contact après (heures)",
    'rappel_pre_echeance_jours':
        "Rappel avant l'échéance d'une facture (jours)",
    'escompte_pct_defaut': 'Escompte proposé par défaut (%)',
    'escompte_jours_defaut': "Délai de l'escompte par défaut (jours)",
    'tolerance_ecart_reglement': 'Écart de règlement toléré (MAD)',
    'revue_factures_active': 'Relecture des factures avant émission',
    'credit_hold_actif': 'Blocage des clients en impayé',
    'credit_hold_retard_jours': 'Retard avant blocage pour impayé (jours)',
    'taux_horaire_sav': 'Taux horaire du service après-vente',
    'exiger_acompte_avant_planification': 'Acompte exigé avant de planifier',
    'mode_garde_habilitation': 'Contrôle des habilitations',
    'methode_reservation_stock': 'Méthode de réservation du stock',
    'jours_alerte_peremption': 'Alerte avant péremption (jours)',
    'numero_declaration_cndp': 'Numéro de déclaration CNDP',
    'double_optin_actif': "Double confirmation d'inscription",
    'pression_marketing_max_par_contact':
        'Messages marketing maximum par contact',
    'pression_marketing_periode_jours': 'Période de ce maximum (jours)',
    'sunset_fenetre_jours':
        'Arrêt des envois aux contacts inactifs après (jours)',
    'seuil_approbation_envoi_masse':
        'Accord exigé à partir de (destinataires)',
    'lien_avis_google': 'Lien des avis Google',
    'rto_annonce_heures': 'Délai de reprise annoncé (heures)',
    'nif_cif': 'NIF / CIF',
}


def _build_profile_audit_fields():
    """Dérive par introspection les champs de profil suivis par l'audit N55.

    AUD807 — l'ancienne liste tenue à la main ne couvrait que 47/102 champs
    réels de `CompanyProfile` ; les 55 muets incluaient TOUTE la politique de
    sécurité (`password_min_length`, `lockout_max_attempts`…) et
    `audit_retention_days` (le levier de purge du journal lui-même). Un champ
    est audité PAR DÉFAUT dès qu'il est concret sur le modèle, sauf s'il est
    déjà en lecture seule côté serializer (`company`/`plan`/`nb_sieges_max`/…
    — non modifiables par ce endpoint) ou le `id` technique. Aucun opt-out
    manuel additionnel aujourd'hui : tout champ concret restant DOIT être
    audité."""
    read_only = set(CompanyProfileSerializer.Meta.read_only_fields)
    excluded = read_only | {'id'}
    fields = {}
    for f in CompanyProfile._meta.concrete_fields:
        if f.name in excluded:
            continue
        label = _PROFILE_FIELD_LABELS.get(f.name)
        if not label:
            label = str(f.verbose_name).capitalize()
        fields[f.name] = label
    return fields


# Champs du profil entreprise suivis par l'audit (N55) : libellé FR par champ.
# Calculé une fois à l'import — dérivé du modèle, jamais une liste manuelle.
_PROFILE_AUDIT_FIELDS = _build_profile_audit_fields()


#: M-4 — un refus peut concerner un autre onglet que celui qui est ouvert.
_NOMS_ONGLETS = {
    'societe': 'Société & identité', 'devis': 'Devis & Factures',
    'leads': 'Leads', 'envois': 'Ce que vos clients reçoivent',
    'stock': 'Stock', 'securite': 'Sécurité & terrain',
    'avance': 'Calculs, chantiers et champs',
}


def nom_du_champ(champ):
    """Le nom d'un réglage tel que l'équipe le lit, avec son onglet."""
    from .journal_lisible import onglet_de
    nom = _PROFILE_AUDIT_FIELDS.get(champ, champ)
    onglet = _NOMS_ONGLETS.get(onglet_de('profil', champ))
    return f'{nom} (onglet {onglet})' if onglet else nom


def _audit_profile_changes(request, profile, before):
    """Écrit une ligne SettingsAuditLog par champ de profil modifié.

    `before` est un dict {field: valeur} capturé AVANT save ; on compare aux
    valeurs APRÈS save et on journalise chaque écart (ancien→nouveau)."""
    company = _audit_company(request)
    for field, label in _PROFILE_AUDIT_FIELDS.items():
        old = before.get(field)
        new = getattr(profile, field, None)
        if old == new:
            continue
        SettingsAuditLog.log_change(
            company=company, user=request.user, section='profil',
            field=field, field_label=label, old=old, new=new,
        )


def _auteur_derniere_ecriture(request, profile):
    """Nom de l'auteur de la dernière écriture journalisée du profil."""
    ligne = (SettingsAuditLog.objects
             .filter(company=_audit_company(request), section='profil')
             .select_related('user').order_by('-timestamp', '-id').first())
    user = getattr(ligne, 'user', None)
    if user is None:
        return 'un autre utilisateur'
    return user.get_full_name() or user.get_username()


def _conflit_verrou(request, profile):
    """APAR16 — verrou optimiste. Si le corps porte ``updated_at`` (lu au
    chargement par l'écran) et qu'il diffère de l'horodatage courant du
    profil, quelqu'un a écrit entre-temps : 409, rien n'est écrit. Un appelant
    qui n'envoie pas ``updated_at`` (sections qui ne patchent qu'un champ)
    garde le comportement historique."""
    if 'updated_at' not in request.data:
        return None
    brut = request.data.get('updated_at')
    lu = parse_datetime(brut) if isinstance(brut, str) and brut else None
    if brut not in (None, '') and lu is None:
        return Response({'updated_at': ['Horodatage illisible.']},
                        status=status.HTTP_400_BAD_REQUEST)
    if lu == profile.updated_at:
        return None
    auteur = _auteur_derniere_ecriture(request, profile)
    return Response({
        'detail': (f'Le profil a été modifié par {auteur} entre-temps : '
                   "recharger la page avant d'enregistrer."),
        'code': 'profil_modifie',
        'updated_at': CompanyProfileSerializer(profile).data.get('updated_at'),
    }, status=status.HTTP_409_CONFLICT)


@extend_schema(responses=inline_serializer(
    name='ResteARegler', fields={'manques': serializers.ListField(
        child=serializers.DictField(child=serializers.CharField()))}))
@api_view(['GET'])
@permission_classes([IsAdminOrResponsableTier])
def get_reste_a_regler(request):
    """TP-28 — les réglages vides qui servent aux documents (ma société)."""
    return Response({'manques': reste_a_regler(_audit_company(request))})


@extend_schema(methods=['POST'], request=inline_serializer(
    name='ConfirmerEtape', fields={'etape': serializers.CharField()}))
@extend_schema(responses=inline_serializer(
    name='MiseEnRoute', fields={
        'terminee': serializers.BooleanField(),
        'etapes': serializers.ListField(child=serializers.DictField())}))
@api_view(['GET', 'POST'])
@parser_classes([JSONParser])
@permission_classes([IsAdminRole, HasPermissionOrLegacy('parametres_modifier')])
def premiere_mise_en_route(request):
    """Les huit étapes d'une société neuve ; un POST en confirme une."""
    company = societe_exigee(request)
    if request.method == 'POST':
        cle = request.data.get('etape') if isinstance(request.data, dict) else None
        return Response(mise_en_route.confirmer(company, request.user, cle))
    return Response(mise_en_route.etapes(company))


@extend_schema(responses=CompanyProfileSerializer)
@api_view(['GET'])
@permission_classes([IsAnyRole])
def get_profile(request):
    profile = _profile(request)
    return Response(CompanyProfileSerializer(
        profile, context={'request': request}).data)


# ENF11 — deux 409 : le verrou optimiste (``code`` + ``updated_at``) ET le refus
# d'une règle métier (``detail`` seul, enveloppe ``ConflitEtat``).
_CONFLIT_PROFIL = inline_serializer('ProfilConflit', {
    'detail': serializers.CharField(),
    'code': serializers.CharField(required=False),
    'updated_at': serializers.DateTimeField(allow_null=True, required=False),
})


@extend_schema(request=CompanyProfileSerializer,
               responses={200: CompanyProfileSerializer,
                          409: _CONFLIT_PROFIL})
@api_view(['PUT', 'PATCH'])
@parser_classes([JSONParser])  # ENF8 (D2) — logo/signature : routes dédiées
# ASEC31 — écriture des réglages société : palier ET droit
# `parametres_modifier` (D-ASEC-4/5 : Admin RH, Technicien responsable
# n'y touchent plus).
@permission_classes([IsAdminOrResponsableTier,
                     HasPermissionOrLegacy('parametres_modifier')])
def update_profile(request):
    # ENF11 (api-fuzz) — un corps JSON non-objet (``0``, liste…) cassait le
    # verrou (`in request.data`) en 500 : 400 français, comme tout corps hors schéma.
    if not isinstance(request.data, dict):
        raise serializers.ValidationError(
            {'non_field_errors': ['Corps attendu : un objet JSON.']})
    profile = _profile(request)
    conflit = _conflit_verrou(request, profile)
    if conflit is not None:
        return conflit
    # Le changement et ses lignes de journal ensemble ; le profil créé à la
    # première lecture reste hors transaction (un refus ne l'efface pas).
    with transaction.atomic():
        partial = request.method == 'PATCH'
        # Capture l'état AVANT save pour l'audit (N55).
        before = {f: getattr(profile, f, None) for f in _PROFILE_AUDIT_FIELDS}
        serializer = CompanyProfileSerializer(
            profile, data=request.data, partial=partial,
            context={'request': request},
        )
        # ENF11 — les refus de règle métier (ICE, échéancier, commission…) sur un
        # corps conforme au schéma répondent 409, pas 400.
        valider_ou_conflit(serializer, nom_du_champ)
        updated = serializer.save()
        _audit_profile_changes(request, updated, before)
        # SCA46 — consentement au benchmarking anonymisé : le champ vit sur
        # ``authentication.Company`` (donnée du tenant). Posé côté serveur sur la
        # société de l'APPELANT uniquement (jamais un id de société du corps),
        # audité comme les autres champs. Absent du corps = inchangé.
        if 'benchmarking_opt_in' in request.data:
            company = getattr(request.user, 'company', None)
            if company is not None:
                nouveau = bool(request.data.get('benchmarking_opt_in'))
                ancien = bool(company.benchmarking_opt_in)
                if nouveau != ancien:
                    company.benchmarking_opt_in = nouveau
                    company.save(update_fields=['benchmarking_opt_in'])
                    SettingsAuditLog.log_change(
                        company=company, user=request.user, section='profil',
                        field='benchmarking_opt_in',
                        field_label='Consentement benchmarking anonymisé',
                        old=ancien, new=nouveau,
                    )
    donnees = CompanyProfileSerializer(
        updated, context={'request': request}).data
    # Réglages d'argent envoyés sans le droit des montants : non écrits, dits.
    notes = ignores(request)
    return Response({**donnees, 'champs_ignores': notes} if notes else donnees)
