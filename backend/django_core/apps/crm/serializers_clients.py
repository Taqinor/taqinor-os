"""SPL76 — sérialiseurs du sous-parcours clients (salle de vente,
apporteurs, deals, défis, T-TRACE, partenaires ; SPL78 client ; SPL80
parrainage, objectifs, concurrents, plans d'activité, équipes, forecast,
plans de compte, playbooks), déplacés de
``serializers.py`` à l'identique (move only). Dépendance à sens unique : ce
module importe ``.serializers``, jamais l'inverse.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import RegexValidator
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import ChaineStricte, EntierStrict, IdInconnu404Mixin
from core.conflit_etat import ConflitEtat

from .champs_api import MAPPING_STRICT_COMPLET, MAPPING_TEXTE_STRICT, IcePublie
from .params_requete import UniciteEn409Mixin
from .models import (
    ConcurrentPerte, EquipeCommerciale, EtapePlanActivite, ForecastEntry,
    ForecastSnapshot, LeadPlaybookProgress, ObjectifCommercial, Parrainage,
    PlanActivite, PlanCompte, Playbook, PlaybookEtape, PlaybookTache, RevueCompte,
    AppareilEquipe, Apporteur, Client, DealEnregistre, Defi, Partenaire, SalleVente,
    SalleVenteItem, VisiteExterne,
)
from .serializers_communs import (
    _ClientEnPorteeMixin, _CompanyScopedRelationsMixin, _CurrentCompanyDefault,
    _LeadEnPorteeMixin, _scope_unique_validators,
)


class SalleVenteItemSerializer(_CompanyScopedRelationsMixin,
                               serializers.ModelSerializer):
    """NTCRM17 — un élément (devis/document/lien vidéo/note) d'une salle de vente."""

    scoped_relations = ('salle',)

    class Meta:
        model = SalleVenteItem
        fields = ['id', 'salle', 'type', 'reference', 'titre', 'ordre', 'created_at']
        read_only_fields = ['created_at']


class SalleVenteSerializer(IdInconnu404Mixin, _CompanyScopedRelationsMixin,
                           serializers.ModelSerializer):
    """NTCRM17 — salle de vente digitale (écran interne, authentifié).

    ``company`` est TOUJOURS posé côté serveur (jamais lu du corps).
    ``token``/``password_hash`` ne sont jamais exposés en écriture ; un mot
    de passe est posé via le champ ``write_only`` ``mot_de_passe`` (haché
    côté serveur, jamais stocké en clair). ``has_password`` expose
    seulement un booléen — jamais le hash."""

    # CRX13 — la salle référence exactement un lead OU un client : les deux
    # relations sont re-scopées société.
    scoped_relations = ('lead', 'client')

    serializer_field_mapping = MAPPING_TEXTE_STRICT  # nocturne 24/10 : pas de NUL
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    items = SalleVenteItemSerializer(many=True, read_only=True)
    has_password = serializers.BooleanField(read_only=True)
    lien_public = serializers.SerializerMethodField()
    mot_de_passe = ChaineStricte(
        write_only=True, required=False, allow_blank=True)

    class Meta:
        model = SalleVente
        fields = [
            'id', 'company', 'lead', 'client', 'titre', 'token', 'expires_at',
            'actif', 'has_password', 'mot_de_passe', 'lien_public', 'items',
            'created_by', 'created_at', 'updated_at',
        ]
        read_only_fields = ['token', 'created_by', 'created_at', 'updated_at']

    @extend_schema_field(serializers.CharField())
    def get_lien_public(self, obj):
        return f'/salle-vente/{obj.token}'

    def validate(self, attrs):
        # NTCRM17 — piège DRF/HTML : `BooleanField.default_empty_html` vaut
        # False, donc un `actif` ABSENT d'un POST/PUT en form-data (une case
        # décochée n'est pas envoyée par un navigateur) arrive ici à False et
        # créait une salle immédiatement RÉVOQUÉE (lien public en 410). Une
        # requête qui ne parle pas d'`actif` ne doit jamais le modifier : on
        # retombe sur le défaut du modèle (création) ou sur la valeur en base
        # (mise à jour). Un `actif: false` EXPLICITE reste évidemment honoré.
        if 'actif' in attrs and 'actif' not in getattr(self, 'initial_data', {}):
            attrs.pop('actif')
        # ENF51 — création et REMPLACEMENT (PUT) se jugent sur le corps seul
        # (règle publiée ``SALLE_CIBLE_UNIQUE``) : la relation absente d'un PUT
        # est remise à nul. PATCH : une relation absente se replie sur la
        # salle — le refus dépend alors de l'état, 409 (corps publié par
        # ``SALLE_CIBLE_PARTIELLE``).
        repli = self.instance if self.partial else None
        lead = attrs.get('lead', getattr(repli, 'lead', None))
        client = attrs.get('client', getattr(repli, 'client', None))
        if bool(lead) == bool(client):
            du_corps = not self.partial or ('lead' in attrs and 'client' in attrs)
            raise (serializers.ValidationError if du_corps else ConflitEtat)(
                'Une salle de vente doit référencer exactement un lead OU un '
                'client (jamais les deux, jamais ni l\'un ni l\'autre).')
        if not self.partial:
            attrs['lead'], attrs['client'] = lead, client
        return attrs

    def create(self, validated_data):
        mot_de_passe = validated_data.pop('mot_de_passe', '')
        instance = SalleVente(**validated_data)
        instance.set_password(mot_de_passe)
        instance.save()
        return instance

    def update(self, instance, validated_data):
        if 'mot_de_passe' in validated_data:
            instance.set_password(validated_data.pop('mot_de_passe'))
        return super().update(instance, validated_data)


class ApporteurSerializer(serializers.ModelSerializer):
    """NTCRM20 — apporteur d'affaires. ``company`` posé côté serveur."""
    company = serializers.HiddenField(default=_CurrentCompanyDefault())

    class Meta:
        model = Apporteur
        fields = [
            'id', 'company', 'nom', 'type_apporteur', 'contact_email',
            'contact_telephone', 'taux_commission_pct', 'actif', 'rib',
            'created_at', 'token_acces',
        ]
        read_only_fields = ['created_at', 'token_acces']


class DealEnregistreSerializer(IdInconnu404Mixin, _LeadEnPorteeMixin,
                               _CompanyScopedRelationsMixin,
                               serializers.ModelSerializer):
    """NTCRM20 — deal enregistré par un apporteur. La fenêtre de protection
    (``clean()`` du modèle) est appliquée via ``full_clean()`` explicite
    (DRF n'invoque jamais la validation modèle automatiquement)."""

    # CRX13 — l'apporteur et le lead protégé doivent être de la société.
    scoped_relations = ('apporteur', 'lead')

    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    apporteur_nom = serializers.CharField(source='apporteur.nom', read_only=True)
    lead_nom = serializers.CharField(source='lead.nom', read_only=True)

    class Meta:
        model = DealEnregistre
        fields = [
            'id', 'company', 'apporteur', 'apporteur_nom', 'lead', 'lead_nom',
            'date_enregistrement', 'statut', 'expire_le',
            'montant_commission_estime', 'montant_commission_du',
        ]
        read_only_fields = [
            'date_enregistrement', 'statut', 'expire_le',
            'montant_commission_estime', 'montant_commission_du',
        ]

    def validate(self, attrs):
        instance = DealEnregistre(**{**attrs, 'pk': getattr(self.instance, 'pk', None)})
        try:
            instance.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else str(exc))
        return attrs


class DefiSerializer(serializers.ModelSerializer):
    """NTCRM23 — défi d'équipe. ``company`` posé côté serveur."""
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    metrique_display = serializers.CharField(
        source='get_metrique_display', read_only=True)

    class Meta:
        model = Defi
        fields = [
            'id', 'company', 'nom', 'periode_debut', 'periode_fin',
            'metrique', 'metrique_display', 'cible_equipe', 'recompense',
            'actif', 'created_at',
        ]
        read_only_fields = ['created_at']


class VisiteExterneSerializer(serializers.ModelSerializer):
    """T-TRACE — UNE trace de visite externe, lecture seule (voir
    ``apps/crm/visites.py`` pour tout ce que la finalité anti-fraude couvre).
    ``lead_nom`` est en lecture seule pour l'écran de revue."""
    point_display = serializers.CharField(
        source='get_point_display', read_only=True)
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)

    class Meta:
        model = VisiteExterne
        fields = [
            'id', 'point', 'point_display', 'contexte', 'token_suffixe',
            'ip', 'user_agent', 'langue', 'appareil_id', 'duree_s',
            'terminee', 'lead', 'lead_nom', 'created_at',
        ]
        read_only_fields = [
            'id', 'point', 'point_display', 'contexte', 'token_suffixe',
            'ip', 'user_agent', 'langue', 'appareil_id', 'duree_s',
            'terminee', 'lead', 'lead_nom', 'created_at',
        ]


class AppareilEquipeSerializer(serializers.ModelSerializer):
    """QJ-EQUIPE-2 — un appareil ÉQUIPE, exclu du traçage anti-fraude.

    La société et ``cree_par`` sont posés côté serveur (jamais lus du corps de
    requête, multi-tenant) ; voir ``crm.services.enregistrer_appareil_equipe``,
    l'unique chemin d'écriture du registre (``create`` et ``ce_navigateur``).
    """
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    cree_par = serializers.PrimaryKeyRelatedField(read_only=True)
    cree_par_nom = serializers.CharField(
        source='cree_par.get_full_name', read_only=True,
        allow_null=True)

    class Meta:
        model = AppareilEquipe
        fields = [
            'id', 'company', 'appareil_id', 'libelle',
            'cree_par', 'cree_par_nom', 'created_at',
        ]
        read_only_fields = ['created_at']
        # Pas de UniqueTogetherValidator auto (company, appareil_id) : la vue
        # rend le POST idempotent (re-marquer met à jour le libellé, jamais un
        # 400) — la contrainte DB reste le filet contre une vraie course.
        validators = []


class PartenaireSerializer(serializers.ModelSerializer):
    """Partenaires commerciaux (apporteurs/sous-revendeurs/installateurs,
    FG234/FG237) + couche certification NTMIG26.

    SOLMVP10/SOLMVP30b — ce serializer vivait dans ``apps.compta`` (shim
    ODX13, réexporté ici) ; compta est désormais une coquille parquée sans
    aucune url (``core.parked``), donc ``crm.Partenaire`` — qui n'a jamais
    quitté cette app — reprend nativement sa propre surface API. Aucun champ
    n'a changé : seule la maison a bougé.
    """
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts
    certification_expiree = serializers.BooleanField(read_only=True)
    rang_certification = serializers.IntegerField(read_only=True)
    # CI #997 (2) : liste FERMÉE publiée (motif), éléments texte stricts.
    specialites = serializers.ListField(
        child=ChaineStricte(validators=[RegexValidator(
            '^(?:' + '|'.join(Partenaire.SPECIALITES_CLES) + ')$',
            message='Spécialité inconnue.')]),
        required=False)

    class Meta:
        model = Partenaire
        fields = [
            'id', 'nom', 'type_partenaire', 'email', 'telephone',
            'taux_commission', 'token_acces', 'actif',
            'statut_onboarding', 'numero_agrement', 'zone', 'date_activation',
            'niveau_certification', 'date_certification',
            'date_expiration_certification', 'specialites',
            'nb_deploiements_reussis', 'certification_expiree',
            'rang_certification',
            'date_creation',
        ]
        read_only_fields = [
            'token_acces', 'date_activation', 'date_creation',
            # NTMIG26 — le compteur de déploiements est de l'HISTORIQUE : il
            # s'alimente par l'enregistrement d'un déploiement (NTMIG28), pas
            # par un PATCH qui permettrait de gonfler son propre score.
            'nb_deploiements_reussis', 'certification_expiree',
            'rang_certification',
        ]

    def validate_specialites(self, value):
        """NTMIG26 — spécialités prises dans la liste FERMÉE du référentiel.

        Une valeur libre rendrait l'annuaire des certifiés infiltrable :
        « Compta », « compta » et « COMPTA » seraient trois spécialités
        distinctes qu'aucun filtre ne retrouverait ensemble.
        """
        if value in (None, ''):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError(
                'Les spécialités doivent être une liste de clés de module.')
        connues_cles = Partenaire.SPECIALITES_CLES
        inconnues = [str(v) for v in value if str(v) not in connues_cles]
        if inconnues:
            connues = ', '.join(connues_cles)
            raise serializers.ValidationError(
                f"Spécialité(s) inconnue(s) : {', '.join(inconnues)}. "
                f'Valeurs acceptées : {connues}.')
        # Dédoublonne en préservant l'ordre de saisie.
        vues, propres = set(), []
        for v in value:
            if str(v) in vues:
                continue
            vues.add(str(v))
            propres.append(str(v))
        return propres

    def validate(self, attrs):
        """NTMIG26 — une échéance de certification antérieure à sa date de
        délivrance décrirait une certification née expirée."""
        attrs = super().validate(attrs)
        instance = getattr(self, 'instance', None)
        debut = attrs.get(
            'date_certification', getattr(instance, 'date_certification', None))
        fin = attrs.get(
            'date_expiration_certification',
            getattr(instance, 'date_expiration_certification', None))
        if debut and fin and fin < debut:
            # Nocturne 24/10 : règle ENTRE deux champs (le schéma ne peut pas
            # la dire) : refus d'état, 409.
            raise ConflitEtat({
                'date_expiration_certification': [
                    "L'expiration ne peut pas précéder la date de "
                    'certification.']})
        return attrs


class ClientSerializer(UniciteEn409Mixin, IdInconnu404Mixin,
                       _CompanyScopedRelationsMixin,
                       serializers.ModelSerializer):
    # Nocturne 24/10 : textes/booléens STRICTS — le schéma exclut le caractère
    # nul (Postgres le refuse : 400 sur un corps « conforme »).
    serializer_field_mapping = MAPPING_TEXTE_STRICT
    # CRX13 — la liste de prix négociée et la fiche du répertoire unifié sont
    # deux relations SORTANTES (ventes/tiers) : sans re-scope, un PATCH pouvait
    # rattacher le client au tarif d'une autre société.
    scoped_relations = ('liste_prix', 'tiers')

    devis_count = serializers.SerializerMethodField()
    total_facture_ttc = serializers.SerializerMethodField()
    total_paye = serializers.SerializerMethodField()
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    # Traçabilité (L16) : qui a créé le client + dernière modification.
    # created_by est forcé côté serveur (perform_create) — jamais lu du corps.
    created_by = serializers.PrimaryKeyRelatedField(
        read_only=True, allow_null=True)
    created_by_nom = serializers.SerializerMethodField()
    # CIQ402 (contrat CIQ8 ``client_entreprise.json``, D-CIQ-11) — ce qui
    # manque à l'identité légale d'un client entreprise et ce que chaque
    # étape exige (rien ne bloque un devis). Pur, sans requête.
    identite_entreprise = serializers.SerializerMethodField()
    # D-CHL5-69 — la fiche client éteint « Appeler » et « WhatsApp » d'une
    # personne opposée et dit pourquoi : même nom de clé que la fiche lead.
    ne_plus_contacter = serializers.SerializerMethodField()

    # FG20 — coordonnées personnelles masquées quand le rôle n'a pas
    # ``client_pii_voir``. Source unique des champs PII partagée avec le Lead.
    PII_FIELDS = ('telephone', 'email', 'adresse', 'cin', 'adresse_siege')  # ALEC31

    def get_validators(self):
        # ENF15 — l'unicité (société, code_parrainage) est contrôlée par
        # ``validate_code_parrainage`` : le validateur DRF auto-généré de la
        # contrainte rendait le code OBLIGATOIRE à la création (400).
        from rest_framework.validators import UniqueTogetherValidator
        return [v for v in super().get_validators()
                if not (isinstance(v, UniqueTogetherValidator)
                        and 'code_parrainage' in v.fields)]

    def validate_code_parrainage(self, valeur):
        """Doublon dans la MÊME société → code ``unique`` (409 par
        ``UniciteEn409Mixin``) ; le code d'une autre société n'est jamais
        révélé (ENF15)."""
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if valeur and company is not None:
            autres = Client.objects.filter(company=company,
                                           code_parrainage=valeur)
            if self.instance is not None:
                autres = autres.exclude(pk=self.instance.pk)
            if autres.exists():
                raise serializers.ValidationError(
                    'Ce code de parrainage est déjà utilisé.', code='unique')
        return valeur

    def validate(self, attrs):
        # Champs personnalisés (T11, L808) : valider/nettoyer le custom_data du
        # client contre les définitions du module « client », même chemin que
        # Lead. À la création on valide toujours (champs obligatoires) ; en
        # mise à jour, uniquement si custom_data est fourni.
        is_create = self.instance is None
        if is_create or 'custom_data' in attrs:
            from apps.customfields.serializers import validate_custom_data
            request = self.context.get('request')
            company = getattr(getattr(request, 'user', None), 'company', None)
            if company is not None:
                attrs['custom_data'] = validate_custom_data(
                    'client', company, attrs.get('custom_data'))
        return attrs

    def validate_ice(self, value):
        # NTI18N19 — validateur MA formalisé (framework extensible par
        # pack_pays, NTI18N16 — pas encore construit, GATED-founder : en
        # attendant, 'MA' est passé en dur, comportement historique puisque
        # toute société actuelle EST marocaine). Jamais bloquant pour un
        # champ vide (optionnel côté modèle).
        from apps.parametres.tax_id_validators import validate_tax_id
        resultat = validate_tax_id('MA', 'ice', value)
        if not resultat['valide']:
            raise serializers.ValidationError(resultat['message'])
        return value

    def validate_parent(self, value):
        # XSAL9 — anti-cycle + même société, appliqué ici car DRF n'invoque
        # PAS Model.clean() automatiquement à l'écriture API (seul
        # full_clean() le ferait — jamais appelé sur ce chemin).
        if value is None:
            return value
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is not None and value.company_id != company.id:
            raise serializers.ValidationError(
                'La société mère doit appartenir à la même société.')
        if self.instance is not None:
            # Nocturne 24/10 : l'identité (corps vs chemin) et le cycle sont des
            # règles d'ÉTAT que le schéma ne peut pas dire : 409, pas 400.
            if value.pk == self.instance.pk:
                raise ConflitEtat({'parent': [
                    "Un client ne peut pas être sa propre société mère."]})
            seen = {self.instance.pk}
            current = value
            depth = 0
            while current is not None:
                if current.pk in seen or depth > 100:
                    raise ConflitEtat({'parent': [
                        'Cette hiérarchie créerait un cycle.']})
                seen.add(current.pk)
                current = current.parent
                depth += 1
        return value

    def get_fields(self):
        fields = super().get_fields()
        # FG20 — masque la PII en LECTURE pour les rôles non autorisés. On rend
        # les champs lecture-seule (plutôt que de les retirer) afin de ne jamais
        # casser une écriture légitime, et on les vide à la sérialisation.
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and not getattr(user, 'can_view_client_pii', True):
            for name in self.PII_FIELDS:
                if name in fields:
                    fields[name].read_only = True
        return fields

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and not getattr(user, 'can_view_client_pii', True):
            for name in self.PII_FIELDS:
                if name in data:
                    data[name] = None
        return data

    class Meta:
        model = Client
        # L5F-066 (D-CRXB, S-49) — liste EXPLICITE, dans l'ordre servi : un champ
        # neuf du modèle n'entre dans l'API que s'il est ajouté ici.
        # NTPLT32 — ``search_vector`` (index plein-texte) n'y est jamais.
        fields = [
            'id',
            'devis_count',
            'total_facture_ttc',
            'total_paye',
            'company',
            'created_by',
            'created_by_nom',
            'identite_entreprise',
            'ne_plus_contacter',
            'exemple',
            'nom',
            'prenom',
            'email',
            'telephone',
            'adresse',
            'type_client',
            'cin',
            'ice',
            'if_fiscal',
            'rc',
            'adresse_siege',
            'contact_nom',
            'contact_fonction',
            'tva_recuperable',
            'raison_sociale_a_confirmer',
            'date_creation',
            'date_modification',
            'custom_data',
            'plafond_credit',
            'is_anonymized',
            'anonymized_at',
            'langue_document',
            'releve_mensuel_auto',
            'delai_paiement_jours',
            'fin_de_mois',
            'code_parrainage',
            'avertissement_vente',
            'avertissement_bloquant',
            'derniere_alerte_dormance',
            'liste_prix',
            'parent',
            'tiers',
        ]
        read_only_fields = ['date_modification']
        # CI #997 (fuzz) — motif d'ICE publié (validation : ``validate_ice``).
        # ENF15 : la contrainte (société, code_parrainage) ne rend pas le
        # code obligatoire — il est dérivé du pk à la première sauvegarde.
        extra_kwargs = {'ice': {'validators': [IcePublie()]},
                        'code_parrainage': {'required': False}}

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_created_by_nom(self, obj):
        return getattr(obj.created_by, 'username', None)

    @extend_schema_field(serializers.BooleanField())
    def get_ne_plus_contacter(self, obj):
        """Lu une fois par société pour toute la liste (jamais par ligne)."""
        from .leads_doublons import lecteur_des_clients_opposes
        lecteurs = self.context.setdefault('_clients_opposes', {})
        if obj.company_id not in lecteurs:
            lecteurs[obj.company_id] = lecteur_des_clients_opposes(obj.company_id)
        return lecteurs[obj.company_id](obj)

    @extend_schema_field(serializers.DictField())
    def get_identite_entreprise(self, obj):
        from .models import identite_entreprise
        return identite_entreprise(
            entreprise=obj.type_client == Client.TypeClient.ENTREPRISE,
            raison_sociale=obj.nom,
            raison_a_confirmer=obj.raison_sociale_a_confirmer,
            ice=obj.ice, rc=obj.rc, if_fiscal=obj.if_fiscal,
            adresse_siege=obj.adresse_siege, adresse=obj.adresse)

    @extend_schema_field(serializers.IntegerField())
    def get_devis_count(self, obj):
        return obj.devis.count()

    @extend_schema_field(serializers.CharField())
    def get_total_facture_ttc(self, obj):
        """Valeur cumulée FACTURÉE (TTC) du client : somme des factures non
        annulées. total_ttc est une propriété calculée → agrégation en Python.
        Aucun prix d'achat ni marge n'intervient (totaux client-facing)."""
        from decimal import Decimal
        total = Decimal('0')
        for f in obj.factures.all():
            if f.statut != 'annulee':
                total += f.total_ttc
        return str(total)

    @extend_schema_field(serializers.CharField())
    def get_total_paye(self, obj):
        """Total ENCAISSÉ du client (somme des montant_paye des factures)."""
        from decimal import Decimal
        total = Decimal('0')
        for f in obj.factures.all():
            if f.statut != 'annulee':
                total += f.montant_paye
        return str(total)


class ParrainageSerializer(_LeadEnPorteeMixin, _ClientEnPorteeMixin,
                           serializers.ModelSerializer):
    """N98 — parrainage. Société posée côté serveur ; parrain/filleul vérifiés
    appartenir à la même société (multi-tenant) ET à la portée du rôle
    (ACRM52)."""
    champs_lead_portee = ('filleul_lead',)
    champs_client_portee = ('parrain', 'filleul_client')
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    parrain_nom = serializers.CharField(
        source='parrain.nom', read_only=True,
        allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    # DC14 — nom du filleul à afficher : le FK lié prime sur le texte libre
    # (``filleul_nom`` peut diverger du client/lead réellement référencé).
    filleul_display_nom = serializers.CharField(read_only=True)

    class Meta:
        model = Parrainage
        fields = [
            'id', 'company', 'parrain', 'parrain_nom', 'filleul_lead',
            'filleul_client', 'filleul_nom', 'filleul_display_nom',
            'statut', 'statut_display',
            'recompense', 'notes', 'date_creation',
        ]
        read_only_fields = ['date_creation']

    def _same_company(self, obj):
        req = self.context.get('request')
        return not (obj and req and obj.company_id != req.user.company_id)

    def validate_parrain(self, value):
        if not self._same_company(value):
            raise serializers.ValidationError('Client inconnu.')
        return value

    def validate_filleul_client(self, value):
        if value and not self._same_company(value):
            raise serializers.ValidationError('Client inconnu.')
        return value

    def validate_filleul_lead(self, value):
        if value and not self._same_company(value):
            raise serializers.ValidationError('Lead inconnu.')
        return value

    def validate(self, attrs):
        """ASOC71 — ni auto-parrainage, ni second parrainage d'un filleul
        (borné à la société ; l'instance modifiée et ses champs non envoyés exclus)."""
        attrs = super().validate(attrs)
        parrain = attrs.get('parrain', getattr(self.instance, 'parrain', None))
        client = attrs.get('filleul_client', getattr(self.instance, 'filleul_client', None))
        if client is not None and parrain is not None and client.pk == parrain.pk:
            raise serializers.ValidationError(
                {'filleul_client': 'Un client ne peut pas se parrainer lui-même.'})
        autres = Parrainage.objects.filter(company=self.context['request'].user.company)
        autres = autres.exclude(pk=self.instance.pk) if self.instance is not None else autres
        for cle in ('filleul_client', 'filleul_lead'):
            if attrs.get(cle) is not None and autres.filter(**{cle: attrs[cle]}).exists():
                raise serializers.ValidationError({cle: 'Ce filleul a déjà un parrainage.'})
        return attrs


class ObjectifCommercialSerializer(UniciteEn409Mixin, IdInconnu404Mixin,
                                   _CompanyScopedRelationsMixin,
                                   serializers.ModelSerializer):
    """Sérialise un objectif commercial + champs lecture optionnels."""

    # CRX13 — le porteur de l'objectif doit être un utilisateur de la société.
    scoped_relations = ('owner',)
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts

    owner_nom = serializers.SerializerMethodField()
    metric_display = serializers.SerializerMethodField()
    period_type_display = serializers.SerializerMethodField()

    def run_validation(self, data=serializers.empty):
        # Cockpit d'équipe (28/10/2026) — les contraintes d'unicité
        # CONDITIONNELLES (mois / trimestre) font exiger par DRF les DEUX
        # champs de période à la création : un objectif mensuel sans
        # ``period_quarter`` répondait 400. Le champ hors sujet vaut null.
        if self.instance is None and isinstance(data, dict):
            data = {'period_month': None, 'period_quarter': None, **data}
        return super().run_validation(data)

    class Meta:
        model = ObjectifCommercial
        fields = [
            'id', 'company', 'owner', 'owner_nom',
            'metric', 'metric_display',
            'period_type', 'period_type_display',
            'period_year', 'period_month', 'period_quarter',
            'cible', 'notes',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'company', 'created_by', 'date_creation', 'date_modification',
        ]
        # ERR-ENF11-FUZZ-CRM — bornes publiées (``0`` était « conforme » puis
        # lu comme absent : « Requis pour un objectif mensuel »).
        # ENF11 (nocturne 15/10) — année bornée (publiée et appliquée) : 17866
        # était enregistrée puis faisait un 500 au calcul du réalisé (date).
        extra_kwargs = {
            'period_year': {'min_value': 2000, 'max_value': 2100},
            'period_month': {'min_value': 1, 'max_value': 12},
            'period_quarter': {'min_value': 1, 'max_value': 4},
        }

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_owner_nom(self, obj):
        return getattr(obj.owner, 'username', None)

    @extend_schema_field(serializers.CharField())
    def get_metric_display(self, obj):
        return obj.get_metric_display()

    @extend_schema_field(serializers.CharField())
    def get_period_type_display(self, obj):
        return obj.get_period_type_display()

    def to_representation(self, instance):
        # ALEC24 — cible d'un objectif hors portée du rôle : null.
        from .portee_selectors import masquer_objectifs_hors_portee
        return masquer_objectifs_hors_portee([super().to_representation(
            instance)], getattr(self.context.get('request'), 'user', None))[0]

    def validate(self, attrs):
        pt = attrs.get('period_type', getattr(self.instance, 'period_type', None))
        for type_periode, champ, message in (
                ('month', 'period_month', 'Requis pour un objectif mensuel.'),
                ('quarter', 'period_quarter', 'Requis pour un objectif trimestriel.')):
            if pt == type_periode and not attrs.get(champ, getattr(self.instance, champ, None)):
                # api-fuzz PR #1176 — PATCH : quand le type OU sa période vient
                # de la LIGNE (absent du corps), le refus dépend de l'état de
                # l'objectif, pas du corps (publié par OBJECTIF_PERIODE_PARTIEL) : 409.
                du_corps = not self.partial or ('period_type' in attrs and champ in attrs)
                raise (serializers.ValidationError if du_corps else ConflitEtat)({champ: [message]})
        month = attrs.get('period_month', getattr(self.instance, 'period_month', None))
        if month is not None and not (1 <= month <= 12):
            raise serializers.ValidationError(
                {'period_month': 'Doit être entre 1 et 12.'}
            )
        quarter = attrs.get('period_quarter', getattr(self.instance, 'period_quarter', None))
        if quarter is not None and not (1 <= quarter <= 4):
            raise serializers.ValidationError(
                {'period_quarter': 'Doit être entre 1 et 4.'}
            )
        return attrs


class ObjectifAttainmentSerializer(serializers.Serializer):
    """Lecture seule — objectif + réalisé + taux d'atteinte."""
    id = serializers.IntegerField()
    metric = serializers.CharField()
    metric_display = serializers.CharField()
    period_type = serializers.CharField()
    period_year = serializers.IntegerField()
    period_month = serializers.IntegerField(allow_null=True)
    period_quarter = serializers.IntegerField(allow_null=True)
    cible = serializers.DecimalField(max_digits=14, decimal_places=2,
                                     allow_null=True)  # ALEC24 : hors portée
    owner = serializers.IntegerField(allow_null=True)
    owner_nom = serializers.CharField(allow_null=True)
    realise = serializers.DecimalField(max_digits=14, decimal_places=2,
                                       allow_null=True)
    taux = serializers.FloatField(allow_null=True)
    period_start = serializers.DateField()
    period_end = serializers.DateField()


class ConcurrentPerteSerializer(IdInconnu404Mixin, _LeadEnPorteeMixin,
                                serializers.ModelSerializer):
    """FG242 — concurrent gagnant + prix saisis sur un lead perdu.

    La société est posée côté serveur (HiddenField depuis l'utilisateur courant
    — multi-tenant, jamais lue du corps de requête) ; ``saisi_par`` est forcé
    dans ``perform_create``. Le lead doit appartenir à la même société
    (validate_lead). ``lead_nom`` est en lecture seule pour l'UI.
    """
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts
    company = serializers.HiddenField(default=_CurrentCompanyDefault())
    saisi_par = serializers.PrimaryKeyRelatedField(read_only=True)
    saisi_par_nom = serializers.SerializerMethodField()
    lead_nom = serializers.CharField(
        source='lead.nom', read_only=True,
        allow_null=True)

    class Meta:
        model = ConcurrentPerte
        fields = [
            'id', 'company', 'lead', 'lead_nom',
            'concurrent_nom', 'concurrent_prix', 'devise', 'motif', 'notes',
            'saisi_par', 'saisi_par_nom', 'saisi_le', 'date_modification',
        ]
        read_only_fields = [
            'saisi_par', 'saisi_le', 'date_modification',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_saisi_par_nom(self, obj):
        return getattr(obj.saisi_par, 'username', None)

    def validate_lead(self, value):
        req = self.context.get('request')
        if req and value.company_id != getattr(req.user, 'company_id', None):
            raise serializers.ValidationError('Lead inconnu.')
        return value

    def validate_concurrent_prix(self, value):
        # Prix optionnel mais jamais négatif (garde Decimal explicite en plus du
        # validateur modèle, pour un message clair côté API).
        if value is not None and value < 0:
            raise serializers.ValidationError(
                'Le prix du concurrent ne peut pas être négatif.')
        return value

    def validate_concurrent_nom(self, value):
        if not (value or '').strip():
            raise serializers.ValidationError(
                'Le nom du concurrent est obligatoire.')
        return value


class EtapePlanActiviteSerializer(_CompanyScopedRelationsMixin,
                                  serializers.ModelSerializer):
    scoped_relations = ('plan', 'activity_type', 'assigne_par_defaut')

    class Meta:
        model = EtapePlanActivite
        fields = [
            'id', 'plan', 'ordre', 'activity_type', 'delai_jours',
            'resume_defaut', 'assigne_par_defaut',
        ]


class PlanActiviteSerializer(serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    etapes = EtapePlanActiviteSerializer(many=True, read_only=True)

    class Meta:
        model = PlanActivite
        fields = ['id', 'company', 'nom', 'actif', 'date_creation', 'etapes']
        read_only_fields = ['company', 'date_creation']


class EquipeCommercialeSerializer(IdInconnu404Mixin, _CompanyScopedRelationsMixin,
                                  serializers.ModelSerializer):
    # CRX13 — responsable ET membres (M2M) : le ``ManyRelatedField`` délègue à
    # son ``child_relation``, promu lui aussi.
    scoped_relations = ('responsable', 'membres', 'departement')
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11

    responsable_nom = serializers.CharField(
        source='responsable.username', read_only=True,
        allow_null=True)
    nb_membres = serializers.IntegerField(source='membres.count', read_only=True)
    # Attribution par le responsable (27/10/2026) — délai en minutes OUVRÉES,
    # borné à une journée de travail.
    delai_attribution_minutes = EntierStrict(
        min_value=1, max_value=480, required=False)

    class Meta:
        model = EquipeCommerciale
        fields = [
            'id', 'company', 'nom', 'responsable', 'responsable_nom',
            'membres', 'nb_membres', 'actif', 'recoit_leads', 'date_creation',
            'departement', 'confirmation_responsable',
            'delai_attribution_minutes', 'file_a_prendre',
            'commercial_par_defaut',
        ]
        # Le commercial par défaut s'écrit par ``PATCH crm/dispatch/reglages/``
        # (validé membre actif de l'équipe) ; ici lecture seule.
        read_only_fields = ['company', 'date_creation', 'commercial_par_defaut']

    def validate(self, attrs):
        # Fondateur 26/10/2026 — une personne n'appartient qu'à UNE équipe
        # active, et l'équipe pose son superviseur (authentication.
        # equipes_structure). Contrôlé sur l'état FINAL de l'équipe.
        from authentication.equipes_structure import valider_membres_uniques
        attrs = super().validate(attrs)
        inst = self.instance
        actif = attrs.get('actif', inst.actif if inst else True)
        if actif:
            actuels = list(inst.membres.all()) if inst else []
            membres = attrs.get('membres', actuels)
            nouveaux = {u.pk for u in membres} - {u.pk for u in actuels}
            chef = attrs.get(
                'responsable', inst.responsable if inst else None)
            valider_membres_uniques(inst, membres, chef, nouveaux)
        return attrs

    def save(self, **kwargs):
        from django.db import transaction
        from authentication.equipes_structure import (
            recalculer_hierarchie, synchroniser_superviseurs)
        inst = self.instance
        chef_avant = inst.responsable if inst else None
        membres_avant = list(inst.membres.all()) if inst else []
        with transaction.atomic():  # organigramme : boucle refusée = rollback
            equipe = super().save(**kwargs)
            synchroniser_superviseurs(
                equipe.company_id, chef_avant, membres_avant,
                equipe.responsable, list(equipe.membres.all()), equipe.actif)
            recalculer_hierarchie(equipe.company_id)
            if chef_avant is not None and chef_avant.pk != equipe.responsable_id:
                from .dispatch import responsable_change
                responsable_change(equipe, chef_avant.pk)
        # Une seule équipe reçoit les nouveaux leads par société : cocher
        # celle-ci décoche les autres (même société uniquement).
        if equipe.recoit_leads:
            EquipeCommerciale.objects.filter(
                company_id=equipe.company_id, recoit_leads=True,
            ).exclude(pk=equipe.pk).update(recoit_leads=False)
        return equipe

    def to_internal_value(self, data):
        # CI #997 (fuzz) — ``membres`` = ``{}`` passait pour une liste vide
        # (``ManyRelatedField`` accepte tout itérable) alors que le schéma
        # déclare un tableau : 400 nommé pour tout JSON non-liste.
        if (hasattr(data, 'get') and not hasattr(data, 'getlist')
                and data.get('membres') is not None
                and not isinstance(data.get('membres'), list)):
            raise serializers.ValidationError(
                {'membres': "Une liste d'identifiants est attendue."})
        return super().to_internal_value(data)


class ForecastEntrySerializer(UniciteEn409Mixin, _LeadEnPorteeMixin,
                              _CompanyScopedRelationsMixin,
                              serializers.ModelSerializer):
    # CRX13 — ``lead`` est un OneToOne : DRF lui greffe automatiquement un
    # ``UniqueValidator`` sur TOUTES les sociétés. Le champ est re-scopé ET son
    # validateur d'unicité aussi, sinon « déjà utilisé » sur un lead voisin
    # resterait un oracle d'existence.
    scoped_relations = ('lead',)
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts

    categorie_display = serializers.CharField(
        source='get_categorie_display', read_only=True)
    montant_effectif = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True)
    owner_id = serializers.IntegerField(
        source='lead.owner_id', read_only=True, allow_null=True)

    class Meta:
        model = ForecastEntry
        fields = [
            'id', 'lead', 'categorie', 'categorie_display', 'montant_prevu',
            'montant_effectif', 'owner_id', 'commentaire',
            'mis_a_jour_par', 'mis_a_jour_le',
        ]
        read_only_fields = ['mis_a_jour_par', 'mis_a_jour_le']

    def get_fields(self):
        fields = super().get_fields()
        _scope_unique_validators(fields.get('lead'))
        return fields


class ForecastSnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = ForecastSnapshot
        fields = [
            'id', 'semaine_iso', 'categorie', 'montant_total', 'nb_leads',
            'owner', 'created_at',
        ]
        read_only_fields = [
            'id', 'semaine_iso', 'categorie', 'montant_total', 'nb_leads',
            'owner', 'created_at',
        ]


class RevueCompteSerializer(IdInconnu404Mixin, _CompanyScopedRelationsMixin,
                            serializers.ModelSerializer):
    # CRX13 — ``plan`` est la SEULE frontière société de ce modèle (RevueCompte
    # n'a pas de ``company`` propre) : sans re-scope, une revue pouvait être
    # accrochée au plan de compte d'une autre société.
    scoped_relations = ('plan',)
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # nocturne 24/10 : pas de NUL

    class Meta:
        model = RevueCompte
        fields = [
            'id', 'plan', 'date_revue', 'participants', 'decisions',
            'prochaine_action', 'prochaine_action_date', 'created_by',
            'created_at',
        ]
        read_only_fields = ['created_by', 'created_at']


class PlanCompteSerializer(UniciteEn409Mixin, _ClientEnPorteeMixin,
                           _CompanyScopedRelationsMixin,
                           serializers.ModelSerializer):
    # CRX13 — le client du plan de compte, à la CRÉATION comme au PATCH.
    scoped_relations = ('client',)
    serializer_field_mapping = MAPPING_STRICT_COMPLET  # CI #997 (2) : tous types JSON exacts

    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    revues = RevueCompteSerializer(many=True, read_only=True)

    class Meta:
        model = PlanCompte
        fields = [
            'id', 'client', 'objectifs_strategiques', 'potentiel_estime',
            'concurrents_presents', 'swot_forces', 'swot_faiblesses',
            'swot_opportunites', 'swot_menaces', 'prochaine_revue', 'statut',
            'statut_display', 'created_by', 'mis_a_jour_par', 'revues',
            'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'mis_a_jour_par', 'date_creation', 'date_modification',
        ]


class PlaybookTacheSerializer(IdInconnu404Mixin, serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # api-fuzz-full 25/10 : NUL publié

    class Meta:
        model = PlaybookTache
        fields = ['id', 'etape', 'libelle', 'obligatoire', 'ordre']


class PlaybookEtapeSerializer(UniciteEn409Mixin, IdInconnu404Mixin,
                              _CompanyScopedRelationsMixin,
                              serializers.ModelSerializer):
    scoped_relations = ('playbook',)
    stage_display = serializers.SerializerMethodField()
    taches = PlaybookTacheSerializer(many=True, read_only=True)

    class Meta:
        model = PlaybookEtape
        fields = ['id', 'playbook', 'stage', 'stage_display', 'ordre', 'taches']

    @extend_schema_field(serializers.CharField())
    def get_stage_display(self, obj):
        from . import stages
        return stages.STAGE_LABELS.get(obj.stage, obj.stage)


class PlaybookSerializer(serializers.ModelSerializer):
    serializer_field_mapping = MAPPING_TEXTE_STRICT  # ENF11
    etapes = PlaybookEtapeSerializer(many=True, read_only=True)

    class Meta:
        model = Playbook
        # CRX35 — 'bloquant' retiré : le champ n'existe plus (rien ne le lisait).
        fields = ['id', 'nom', 'actif', 'condition', 'etapes', 'date_creation']
        read_only_fields = ['date_creation']


class LeadPlaybookProgressSerializer(_CompanyScopedRelationsMixin,
                                     serializers.ModelSerializer):
    scoped_relations = ('lead',)
    tache_libelle = serializers.CharField(source='tache.libelle', read_only=True)
    tache_obligatoire = serializers.BooleanField(
        source='tache.obligatoire', read_only=True)
    etape_stage = serializers.CharField(source='tache.etape.stage', read_only=True)
    fait_par_nom = serializers.CharField(
        source='fait_par.username', read_only=True,
        allow_null=True)
    # AGR526 (contrat `lead_playbook.json`, AGR507) — la clé du TEXTE que la
    # tâche propose (`dossier_fda` / `dossier_8221`), ou null.
    cle_message = serializers.SerializerMethodField()

    class Meta:
        model = LeadPlaybookProgress
        fields = [
            'id', 'lead', 'tache', 'tache_libelle', 'tache_obligatoire',
            'etape_stage', 'fait', 'fait_par', 'fait_par_nom', 'fait_le',
            'created_at', 'cle_message',
        ]
        read_only_fields = ['fait_par', 'fait_le', 'created_at']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_cle_message(self, obj):
        """AGR526 — la ``cle_message`` de l'entrée ``PLAYBOOKS_SEGMENT_CAD125``
        dont le ``nom`` est celui du playbook de la tâche, SEULEMENT si
        ``cle_message_segment(lead)`` la confirme ; ``None`` sinon."""
        from .cadence_messages import PLAYBOOKS_SEGMENT_CAD125, cle_message_segment
        playbook = getattr(getattr(obj.tache, 'etape', None), 'playbook', None)
        nom = getattr(playbook, 'nom', None)
        entree = next((e for e in PLAYBOOKS_SEGMENT_CAD125 if e['nom'] == nom),
                      None)
        if entree is None:
            return None
        cle = entree['cle_message']
        return cle if cle_message_segment(obj.lead) == cle else None
