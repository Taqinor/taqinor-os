from decimal import Decimal

from drf_spectacular.extensions import OpenApiSerializerExtension
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from core.champs_stricts import (  # ENF11
    BooleenStrict,
    ChaineStricte,
    ChampsStrictsEntiersMixin,
    ChampsStrictsMixin,
    ChampsStrictsSansDecimalMixin,
    ChampsTexteStrictsMixin,
    DecimalBornee,
    IdInconnu404Mixin,
    ListesStrictesMixin,
    TexteLie,
)
from core.conflit_etat import ConflitEtat
from core.mixins import SameCompanyFKSerializerMixin, VerrouOptimisteSerializerMixin
from core.unicite import UniciteEn409Mixin

from .garde_absence import PoseEquipePresenteMixin
from .listes_prechargees import totaux_temps_memo
from .carte_chantier import champ_de_carte
from .champs_detail import ComplementDetail
from .nom_client import ClientNomChantierMixin, ClientNomInterventionMixin, NomPersonneLu, nom_personne
from .selectors_recette import filtre_reserves_ouvertes, retrait_reserve
from core.texte_libre import SansMontantMixin
from .serializers_blocs import (
    MasqueBudgetProjet, MasqueCoutPrevu, MasqueCoutTransport, MasqueLandedCost, MasqueMontant, MasqueMontantApprouve,
    MasquePrixConvenu, MasquePrixNegocie, SansJetonsPublicsMixin, bloc_avertissements_cloture, bloc_calepinage,
    bloc_dossier_8221_resume, bloc_regime_suggere, MasqueTarifBase)
from .serializers_stage import (
    CautionTotaleMixin, refus_protege, valider_unicite_societe)
from .serializers_gps import GeofenceAlertGpsChampsMixin, InterventionGpsChampsMixin

from .models import (
    Equipe,
    Installation, Intervention, InstallationActivity, InterventionActivity,
    TypeIntervention, ChecklistTemplate, ChecklistEtapeModele,
    ChantierChecklistItem, ShotListSlot, InterventionPreparation,
    PreparationMaterielLigne, PreparationOutilLigne,
    ComponentSerial, PhotoAnnotation, PhotoChecklistMeta,
    MaterielConsommation, ConsommationLigne,
    VoiceMemo, Reserve, ToolReturn, SafetyChecklistSlot, SafetySignoff,
    ReverificationMesure,
    SafetyCheckItem,
    FicheInterventionTemplate, FicheInterventionChamp,
    FicheInterventionReleve, FicheInterventionValeur,
    TypeInterventionPlan,
    Projet, ProjetTache, ProjetChantier, ProjetDevis, ProjetTicket,
    BudgetProjet, BudgetEngagement,
    DemandeAchat,
    DemandeAchatLigne,
    RegleApprobationAchat,
    EtapeApprobationAchat,
    SeuilApprobationBCF,
    ApprobationBCF,
    CommandeCadre,
    CommandeCadreLigne,
    AppelCommande,
    DossierImport,
    FraisImport,
    LandedCostLigne,
    ReceptionNonFacturee,
    ContratPrixFournisseur,
    ContratPrixLigne,
    BinLocation,
    BinAffectation,
    PutAway,
    PickList,
    PickListLigne,
    Colis,
    ColisLigne,
    SerieEntrepot,
    SessionComptage,
    ComptageLigne,
    DemandeTransfert,
    RegleReappro,
    MaterielConsigne,
    Kit,
    KitComposant,
    RevisionKit,
    OrdreAssemblage,
    OrdreAssemblageActivity,
    OrdreAssemblageLigne,
    SerieAssemblage,
    OrdreDemontage,
    OrdreDemontageLigne,
    ControleQualiteModele,
    ControleQualiteItemModele,
    ControleQualiteOrdre,
    EtapeAssemblage,
    EtapeOrdre,
    Livraison,
    LivraisonLigne,
    PreuveLivraison,
    Transporteur,
    RetourMateriel,
    RetourMaterielLigne,
    RetourLivraison,
    RetourLivraisonLigne,
    CategorieStockage,
    RegleRangement,
    LotPrelevement,
    GpsConsentRecord,
    PositionTechnicien,
    GeofenceAlert,
)
from .serializers_bornes import (
    CautionUnitaireBorneMixin, CustomDataObjetMixin, MontantProvisionBorneMixin, MotifSansNulMixin,
    PrixEstimeNonNegatifMixin, SeuilResponsableBorneMixin,
)


class ChecklistEtapeModeleSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                                     serializers.ModelSerializer):
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('template',)

    class Meta:
        model = ChecklistEtapeModele
        fields = ['id', 'template', 'cle', 'libelle', 'ordre', 'capture_serie',
                  # FG76 — gate photo obligatoire.
                  'photo_obligatoire',
                  'actif', 'protege']
        read_only_fields = ['protege']

    def validate_cle(self, value):
        if self.instance and self.instance.protege and value != self.instance.cle:
            raise refus_protege('cle',
                                "La clé d'une étape protégée ne peut pas être modifiée.")
        return value

    def validate(self, attrs):
        # ACHT76 — unicité (société, modèle, clé) : 400 sous `cle`, pas 500.
        cle = attrs.get('cle', getattr(self.instance, 'cle', None))
        template = attrs.get(
            'template', getattr(self.instance, 'template', None))
        if cle is not None and template is not None:
            try:
                valider_unicite_societe(
                    self, 'cle', cle,
                    "Cette clé d'étape existe déjà dans ce modèle.",
                    template=template)
            except serializers.ValidationError as exc:
                raise serializers.ValidationError({'cle': exc.detail})
        return attrs


class ChecklistTemplateSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """N74 — modèle nommé de checklist + ses étapes ordonnées (imbriquées en
    lecture). `type_installation` auto-sélectionne le template à la création
    d'un chantier ; le template « Défaut » (type vide) est le repli protégé."""
    etapes = ChecklistEtapeModeleSerializer(many=True, read_only=True)
    type_installation_display = serializers.CharField(
        source='get_type_installation_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ChecklistTemplate
        fields = ['id', 'nom', 'type_installation', 'type_installation_display',
                  'ordre', 'actif', 'protege', 'etapes']
        read_only_fields = ['protege']

    def validate_type_installation(self, value):
        # Le template « Défaut » (protégé, type vide) garde son type vide.
        if (self.instance and self.instance.protege
                and value != self.instance.type_installation):
            raise refus_protege('type_installation',
                                "Le type du template « Défaut » ne peut pas être modifié.")
        return value or None


class FicheInterventionChampSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('template',)

    class Meta:
        model = FicheInterventionChamp
        fields = ['id', 'template', 'cle', 'libelle', 'type_champ', 'unite',
                  'ordre', 'obligatoire']


class FicheInterventionTemplateSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """ZFSM1 — gabarit de fiche d'intervention + ses champs ordonnés (imbriqués
    en lecture). `type_intervention` sélectionne le gabarit appliqué à une
    intervention de ce type."""
    champs = FicheInterventionChampSerializer(many=True, read_only=True)

    class Meta:
        model = FicheInterventionTemplate
        fields = ['id', 'nom', 'type_intervention', 'actif', 'protege', 'champs']
        read_only_fields = ['protege']

    def validate_type_intervention(self, value):
        if (self.instance and self.instance.protege
                and value != self.instance.type_intervention):
            raise refus_protege('type_intervention',
                                "Le type d'un gabarit protégé ne peut pas être modifié.")
        return valider_unicite_societe(
            self, 'type_intervention', value,
            "Un gabarit existe déjà pour ce type d'intervention.")


class FicheInterventionValeurSerializer(serializers.ModelSerializer):
    champ_libelle = serializers.CharField(source='champ.libelle', read_only=True)
    champ_type = serializers.CharField(source='champ.type_champ', read_only=True)
    champ_unite = serializers.CharField(source='champ.unite', read_only=True)
    champ_obligatoire = serializers.BooleanField(
        source='champ.obligatoire', read_only=True)
    champ_cle = serializers.CharField(source='champ.cle', read_only=True)

    class Meta:
        model = FicheInterventionValeur
        fields = ['id', 'champ', 'champ_cle', 'champ_libelle', 'champ_type',
                  'champ_unite', 'champ_obligatoire', 'valeur', 'renseigne_le']
        read_only_fields = ['champ']


class FicheInterventionReleveSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    valeurs = FicheInterventionValeurSerializer(many=True, read_only=True)
    template_nom = TexteLie(
        source='template.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = FicheInterventionReleve
        fields = ['id', 'intervention', 'template', 'template_nom', 'valeurs',
                  'date_creation', 'date_modification']
        read_only_fields = ['intervention', 'template']


class ChantierChecklistItemSerializer(serializers.ModelSerializer):
    fait_par_nom = NomPersonneLu(source='fait_par')  # rejeu 2 R1 : ACHT1430, jamais `username`
    # NTMOB11 — nombre de photos déjà capturées pour cette étape (pellicule
    # côté client), sans requête séparée. `source='photos.count'` : DRF
    # appelle automatiquement la méthode du related manager.
    photos_count = serializers.IntegerField(source='photos.count', read_only=True)

    class Meta:
        model = ChantierChecklistItem
        fields = ['id', 'cle', 'libelle', 'ordre', 'capture_serie',
                  # FG76 — photo obligatoire.
                  'photo_obligatoire',
                  'fait', 'fait_par_nom', 'fait_le', 'photos_count']


class PhotoChecklistMetaSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """NTMOB11 — métadonnées d'une photo liée à une étape de checklist
    (horodatage serveur + géoloc best-effort)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('checklist_item', 'attachment')

    class Meta:
        model = PhotoChecklistMeta
        fields = [
            'id', 'attachment', 'checklist_item',
            'latitude', 'longitude', 'precision_m', 'horodatage_capture',
        ]
        read_only_fields = ['id', 'horodatage_capture']


class TypeInterventionSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    en_usage = serializers.SerializerMethodField()

    class Meta:
        model = TypeIntervention
        fields = ['id', 'cle', 'libelle', 'ordre', 'protege', 'archived', 'en_usage']
        read_only_fields = ['protege']

    @extend_schema_field(serializers.IntegerField())
    def get_en_usage(self, obj):
        return Intervention.objects.filter(
            company=obj.company, type_intervention=obj.cle).count()

    def validate_cle(self, value):
        if self.instance and self.instance.protege and value != self.instance.cle:
            raise refus_protege('cle',
                                "La clé d'un type protégé ne peut pas être modifiée.")
        return value


class InstallationActivitySerializer(SansMontantMixin, serializers.ModelSerializer):
    user_nom = serializers.SerializerMethodField()

    class Meta:
        model = InstallationActivity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'user_nom', 'created_at',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        return nom_personne(obj.user)  # ACHT1430


class InterventionSerializer(SansMontantMixin, PoseEquipePresenteMixin,  # Planning tour 2 (G1) : équipe absente
                             ClientNomInterventionMixin, SansJetonsPublicsMixin,  # ALEC37
                             InterventionGpsChampsMixin, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                             ChampsTexteStrictsMixin,  # api-fuzz-full 26/10 : NUL
                             VerrouOptimisteSerializerMixin,  # NTPLT17 — opt-in
                             serializers.ModelSerializer):
    # ASEC32 — un technicien / une équipe d'une autre société reçoit la
    # réponse d'un id absent (400), à la création comme au PATCH.
    # ENF17 — + camionnette, ticket (FK cross-app bornées).
    same_company_fields = (
        'technicien', 'equipe', 'equipe_ref', 'installation', 'camionnette',
        'ticket')
    type_intervention_display = serializers.CharField(
        source='get_type_intervention_display', read_only=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    # F3 — position du statut dans la machine à états PROPRE de l'intervention
    # (pour un tri kanban non-alphabétique). Aucun lien avec le chantier.
    statut_ordre = serializers.SerializerMethodField()
    technicien_nom = serializers.SerializerMethodField()
    equipe_noms = serializers.SerializerMethodField()
    camionnette_nom = TexteLie(
        source='camionnette.nom', read_only=True, default=None, allow_null=True)
    # Données héritées du chantier (lecture seule) : référence, client, devis,
    # ville et GPS du site sont tirés de l'installation, jamais ressaisis.
    installation_reference = TexteLie(
        source='installation.reference', read_only=True, default=None, allow_null=True)
    client_nom = serializers.SerializerMethodField()
    devis_reference = TexteLie(
        source='installation.devis.reference', read_only=True, default=None, allow_null=True)
    site_ville = TexteLie(
        source='installation.site_ville', read_only=True, default=None, allow_null=True)
    gps_lat = serializers.DecimalField(
        source='installation.gps_lat', max_digits=9, decimal_places=6,
        read_only=True, default=None)
    gps_lng = serializers.DecimalField(
        source='installation.gps_lng', max_digits=9, decimal_places=6,
        read_only=True, default=None)
    # XFSM8 — notes d'accès du chantier, reprises en lecture sur chaque
    # intervention (jamais ressaisies) : affichées sur « Ma journée » F22 et
    # le compte-rendu F19.
    contact_site_nom = TexteLie(
        source='installation.contact_site_nom', read_only=True, default=None, allow_null=True)
    contact_site_telephone = TexteLie(
        source='installation.contact_site_telephone', read_only=True, default=None, allow_null=True)
    acces_instructions = TexteLie(
        source='installation.acces_instructions', read_only=True, default=None, allow_null=True)
    horaires_acces = TexteLie(
        source='installation.horaires_acces', read_only=True, default=None, allow_null=True)
    # F6 — distance (km) entre la position d'arrivée et le GPS du chantier.
    distance_site_km = serializers.SerializerMethodField()
    # F5 — avancement de la préparation (0–100, ou null si pas de préparation).
    preparation_completion = serializers.SerializerMethodField()
    preparation_confirmee = serializers.SerializerMethodField()
    # F8 — nombre de créneaux obligatoires sans photo (garde « Terminée »).
    photos_obligatoires_manquantes = serializers.SerializerMethodField()
    # F15 — temps d'équipe (durée sur site + trajet, minutes).
    crew_time = serializers.SerializerMethodField()
    # F16 — nombre de réserves ouvertes.
    reserves_ouvertes = serializers.SerializerMethodField()
    # Revue chantier 26/10/2026 — séries de composants encore à relever
    # (consultatif). Calculé sur la fiche seule ; `null` dans une liste.
    series_manquantes = serializers.SerializerMethodField()

    class Meta:
        model = Intervention
        exclude = ['lien_client_token', 'lien_rapport_token']  # ALEC37 : hors schéma (api-fuzz)
        # company/created_by posés côté serveur — jamais depuis le corps. Les
        # horodatages F6 et les coordonnées d'arrivée sont posés par leurs
        # endpoints dédiés (check-in/départ/retour), pas par un PATCH générique.
        read_only_fields = [
            'company', 'created_by', 'date_creation',
            'depart_depot_le', 'arrivee_site_le', 'retour_depot_le',
            'arrivee_gps_lat', 'arrivee_gps_lng',
            # XFSM21 — posé uniquement par le sweep Beat météo, jamais du corps.
            'meteo_risque', 'meteo_verifie_le',
            # YSERV6 — posés uniquement par le chemin d'annulation chantier
            # (annuler/reactiver), jamais par un PATCH générique.
            'annulee', 'motif_annulation',
            # ASEC32 — signature client posée UNIQUEMENT par l'action
            # `signer-client` (et la synchro terrain field_sync, qui écrit
            # le modèle directement) : jamais par un PATCH générique.
            'signature_client', 'signataire_nom', 'signe_le',
            # ACHT6 — posés par leurs actions (generer-facture,
            # confirmer-rdv / replanification, check-in) : jamais du corps.
            'facture_id', 'rdv_confirme', 'rdv_confirme_le',
            'rdv_reschedule_count', 'arrivee_dans_fenetre',
            # api-fuzz full : horodatage de notification pose par le serveur
            # (service de cloture), jamais du corps (an 1194 -> offset LMT).
            'cloturee_notifiee_le', 'devis_upsell_id',
            # AMSG76 — posé uniquement par le balayage rappel J-1.
            'rappel_j1_traite_le',
        ]

    @extend_schema_field(serializers.IntegerField())
    def get_statut_ordre(self, obj):
        order = list(Intervention.STATUT_ORDER)
        try:
            return order.index(obj.statut)
        except ValueError:
            return len(order)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_technicien_nom(self, obj):
        return nom_personne(obj.technicien)  # ACHT1430

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_equipe_noms(self, obj):
        return [nom_personne(u) for u in obj.equipe.all()]

    @extend_schema_field(serializers.FloatField(allow_null=True))
    def get_distance_site_km(self, obj):
        from .field_services import distance_to_site
        return distance_to_site(obj)

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_preparation_completion(self, obj):
        from .field_services import preparation_completion
        prep = getattr(obj, 'preparation', None)
        if prep is None:
            return None
        return preparation_completion(prep)

    @extend_schema_field(serializers.BooleanField())
    def get_preparation_confirmee(self, obj):
        prep = getattr(obj, 'preparation', None)
        return bool(prep and prep.tout_charge)

    def _shotlist(self, cid):
        """AUD324 — shot-list MÉMOÏSÉE pour toute la passe de sérialisation.

        `active_shotlist(company)` était ré-exécutée à l'identique pour CHAQUE
        intervention sérialisée (kanban, calendrier, ma-tournée) : ~50
        interventions = 50 requêtes `ShotListSlot` rigoureusement identiques.
        Le cache vit dans le contexte, partagé par toutes les instances d'une
        même passe (`self.context` remonte à la racine du serializer)."""
        cache = self.context.get('_shotlist_cache')
        if cache is None:
            cache = self.context['_shotlist_cache'] = {}
        if cid not in cache:  # APRF40 : par company_id, sans charger la FK `company`
            from .field_services import active_shotlist
            cache[cid] = active_shotlist(cid)
        return cache[cid]

    @extend_schema_field(serializers.IntegerField())
    def get_photos_obligatoires_manquantes(self, obj):
        from .field_services import missing_required_shots
        return len(missing_required_shots(
            obj, slots=self._shotlist(obj.company_id)))

    @extend_schema_field(serializers.DictField())
    def get_crew_time(self, obj):
        from .field_capture import crew_time
        return crew_time(obj)

    @extend_schema_field(serializers.IntegerField())
    def get_reserves_ouvertes(self, obj):
        # AUD324 — quand l'appelant a préchargé les réserves OUVERTES (Prefetch
        # filtré déposé par `views.intervention.dispatch_prefetches()`), on lit
        # la liste au lieu de tirer un COUNT par intervention sur les écrans de
        # dispatch. Repli inchangé quand rien n'est préchargé.
        prefetch = getattr(obj, '_reserves_ouvertes_prefetch', None)
        if prefetch is not None:
            return len(prefetch)
        return obj.reserves.filter(filtre_reserves_ouvertes()).count()

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_series_manquantes(self, obj):
        # Lecture de nomenclature + parc : seulement sur la FICHE (GET détail,
        # PATCH de statut) — jamais N fois dans une liste ou une tournée.
        view = self.context.get('view')
        if (isinstance(self.parent, serializers.ListSerializer)
                or getattr(view, 'action', None) not in (
                    'retrieve', 'update', 'partial_update')):
            return None
        from .selectors import serials_attendus_intervention
        attendus = serials_attendus_intervention(obj)
        return sum(p['manquant'] for p in attendus['produits'])


class ShotListSlotSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    phase_display = serializers.CharField(
        source='get_phase_display', read_only=True)

    class Meta:
        model = ShotListSlot
        fields = ['id', 'cle', 'libelle', 'phase', 'phase_display',
                  'obligatoire', 'ordre', 'actif', 'protege']
        read_only_fields = ['protege']

    def validate_cle(self, value):
        if self.instance and self.instance.protege and value != self.instance.cle:
            raise refus_protege('cle',
                                "La clé d'un créneau protégé ne peut pas être modifiée.")
        return valider_unicite_societe(
            self, 'cle', value, 'Cette clé de créneau existe déjà.')

    def validate_phase(self, value):
        if value not in dict(ShotListSlot.Phase.choices):
            raise serializers.ValidationError("Phase inconnue.")
        return value


class PreparationMaterielLigneSerializer(serializers.ModelSerializer):
    class Meta:
        model = PreparationMaterielLigne
        fields = ['id', 'produit', 'designation', 'quantite_requise',
                  'charge', 'manquant', 'quantite_manquante', 'ordre']
        read_only_fields = ['produit', 'designation', 'quantite_requise',
                            'manquant', 'quantite_manquante', 'ordre']


class PreparationOutilLigneSerializer(serializers.ModelSerializer):
    class Meta:
        model = PreparationOutilLigne
        fields = ['id', 'outil', 'libelle', 'coche', 'ordre']
        read_only_fields = ['outil', 'libelle', 'ordre']


class InterventionPreparationSerializer(SameCompanyFKSerializerMixin,
                                        serializers.ModelSerializer):
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('kit',)
    materiel = PreparationMaterielLigneSerializer(many=True, read_only=True)
    outils = PreparationOutilLigneSerializer(many=True, read_only=True)
    completion = serializers.SerializerMethodField()
    confirme_par_nom = NomPersonneLu(source='confirme_par')  # ACHT1503
    kit_nom = TexteLie(
        source='kit.nom', read_only=True, default=None, allow_null=True)
    nb_manques = serializers.SerializerMethodField()

    class Meta:
        model = InterventionPreparation
        fields = ['id', 'intervention', 'kit', 'kit_nom', 'tout_charge',
                  'confirme_par_nom', 'confirme_le', 'materiel', 'outils',
                  'completion', 'nb_manques']
        read_only_fields = ['intervention', 'tout_charge', 'confirme_le']

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_completion(self, obj):
        from .field_services import preparation_completion
        return preparation_completion(obj)

    @extend_schema_field(serializers.IntegerField())
    def get_nb_manques(self, obj):
        return sum(1 for li in obj.materiel.all() if li.manquant)


class InterventionActivitySerializer(SansMontantMixin, serializers.ModelSerializer):
    user_nom = serializers.SerializerMethodField()

    class Meta:
        model = InterventionActivity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'user_nom', 'created_at',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        return nom_personne(obj.user)  # ACHT1430


#: Clés du DÉTAIL servies par ``entete_chantier.complements_detail``.
_CLES_COMPLEMENTS_DETAIL = ('entete', 'frise', 'etape_rang', 'etape_total',
                            'equipe_pose', 'client_site', 'tickets_sav')
#: Clés de la LISTE seulement (carte ACHT1300) — ``get_fields`` les retire de
#: toute autre réponse que ``list``.
_CLES_LISTE_SEULEMENT = ('equipe_nom', 'equipe_initiale', 'materiel_resume',
                         'livraison_prevue', 'etat_carte', 'action',
                         'materiel_manquant', 'reserves_ouvertes', 'series_onduleur',
                         'sans_nouvelle_jours')
#: Clés du détail ET de la liste, d'aucune autre action.
_CLES_DETAIL_ET_LISTE = ('peut_modifier', 'date_pose')
#: Clés du DÉTAIL seulement — ``get_fields`` les retire de la liste.
_CLES_DETAIL_SEULEMENT = ('divergence_devis', 'pret_a_poser', 'prochaine_action',
                          'peut_remplir', 'peut_lire_confirmation', 'etat_fiche', *_CLES_COMPLEMENTS_DETAIL)


class InstallationSerializer(SansMontantMixin, ClientNomChantierMixin, IdInconnu404Mixin,  # id inconnu → 404 (ENF11)
                             ChampsStrictsEntiersMixin, SameCompanyFKSerializerMixin, CustomDataObjetMixin,  # ACSV113
                             serializers.ModelSerializer):
    # ASEC32 — technicien responsable d'une autre société = id absent (400).
    # ENF17 — + client, lead (FK cross-app bornées).
    # CI #993 api-fuzz — texte/booléen/décimal/entier stricts (``0`` pour un
    # texte → 400) ; libellés de choix vides et ``devis_reference`` publiés
    # null-ables et TOUJOURS servis, y compris sur un PATCH.
    same_company_fields = ('technicien_responsable', 'etape', 'client', 'lead')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    raccordement_display = serializers.CharField(
        source='get_raccordement_display', read_only=True, default=None,
        allow_null=True)
    type_installation_display = serializers.CharField(
        source='get_type_installation_display', read_only=True, default=None,
        allow_null=True)
    # CIQ610 — niveau de tension recopié du lead (éditable via `niveau_tension`
    # du `__all__`) ; libellé en lecture seule.
    niveau_tension_display = serializers.CharField(
        source='get_niveau_tension_display', read_only=True, default=None,
        allow_null=True)
    # Position dans l'entonnoir — pour un tri non-alphabétique côté UI.
    statut_ordre = serializers.SerializerMethodField()
    # Statut rabattu sur sa colonne canonique (kanban/parc) — les valeurs
    # héritées tombent dans la bonne colonne sans réécrire la donnée stockée.
    statut_canonique = serializers.SerializerMethodField()
    # N7 — le chantier est-il un « système installé » actif (réceptionné) ?
    est_parc = serializers.SerializerMethodField()
    # N4 — avancement de la checklist d'exécution (0–100, ou null si vide).
    checklist_completion = serializers.SerializerMethodField()
    client_nom = serializers.SerializerMethodField()
    technicien_nom = serializers.SerializerMethodField()
    devis_reference = TexteLie(
        source='devis.reference', read_only=True, default=None, allow_null=True)
    lead_nom = serializers.SerializerMethodField()
    interventions = InterventionSerializer(many=True, read_only=True)
    nb_interventions = serializers.SerializerMethodField()
    # N43 — régime loi 82-21 suggéré pour la puissance du chantier (seuils
    # éditables). Lecture seule : un repère, le champ regime_8221 reste maître.
    regime_suggere = serializers.SerializerMethodField()
    # Parc — état de garantie AGRÉGÉ du système (le PIRE état parmi ses
    # équipements posés). Lecture seule : un repère pour la liste du parc, dérivé
    # du même calcul que sav.Equipement.garantie_etat. None si aucun équipement.
    parc_garantie_etat = serializers.SerializerMethodField()
    # CAL245 — le calepinage RETENU du devis d'origine, ou None. Lu via le
    # sélecteur cross-app (jamais un champ : règle fondateur « le chantier ne
    # garde que son cœur », CAL209).
    calepinage = serializers.SerializerMethodField()
    # CIQ617 — état UNIQUE du dossier 82-21 : le ``resume`` du dossier
    # réglementaire (contrat ``dossier_8221.json``), sinon la saisie chantier
    # (``source: 'saisie_chantier'``). Lecture seule.
    dossier_8221_resume = serializers.SerializerMethodField()
    # ACHT66 — écart nomenclature gelée / devis lié (contrat
    # ``installation_divergence_devis.json``), calculé par le serveur ; clé du
    # DÉTAIL seulement (la liste ne la calcule pas : aucune requête par ligne).
    divergence_devis = serializers.SerializerMethodField()
    # ACHT1001 — « Prêt à poser ? » et « Prochaine action » (contrat
    # ``chantier_pret_a_poser.json``) : DÉTAIL seulement, calculés au serveur.
    pret_a_poser = serializers.SerializerMethodField()
    prochaine_action = serializers.SerializerMethodField()
    # L'état de la CARTE, servi à la fiche (même fonction, même phrase).
    etat_fiche = serializers.SerializerMethodField()
    # Rejeu N2 — CE compte peut-il écrire CE chantier ? Règle même du PATCH
    # (``InstallationViewSet.peut_modifier_le_chantier``) ; DÉTAIL seulement.
    peut_modifier = serializers.SerializerMethodField()
    # ACHT1432 — CE compte peut-il remplir les cases de terrain de CE chantier
    # (``InstallationViewSet.peut_remplir_le_chantier``) ; DÉTAIL seulement.
    peut_remplir = serializers.SerializerMethodField()
    # RF-4 — CE compte peut-il lire ``confirmation-date-pose/`` ? Règle même de
    # la route (``InstallationViewSet.peut_lire_la_confirmation``) ; DÉTAIL seulement.
    peut_lire_confirmation = serializers.SerializerMethodField()
    # G14 (revue chantier 26/10/2026) — phrases CONSULTATIVES à lire avant de
    # clôturer (solde non facturé / non encaissé, réception définitive, séries
    # manquantes au parc, pack incomplet). Liste de textes, ``null`` en liste
    # et pour tout statut autre que « Réceptionné » (contrat
    # ``contract_samples/chantier_avertissements_cloture.json``).
    avertissements_cloture = serializers.SerializerMethodField()
    # ACHT1000 — retard calculé par le SERVEUR seul (règle unique,
    # ``retard_chantier.py``) ; liste et détail, aucune requête.
    retard = serializers.SerializerMethodField()
    # ACHT1300 — carte de la LISTE (``carte_chantier.py``, calcul par page).
    equipe_nom = champ_de_carte(serializers.CharField(allow_null=True))
    equipe_initiale = champ_de_carte(serializers.CharField(allow_null=True))
    materiel_resume = champ_de_carte(serializers.DictField(allow_null=True))
    # srv-complements — clés de la carte (liste seulement), même contexte.
    livraison_prevue = serializers.SerializerMethodField()
    etat_carte = serializers.SerializerMethodField()
    date_pose = serializers.SerializerMethodField()  # rejeu C1 — liste seulement
    action = serializers.SerializerMethodField()
    # S5 — le filtre « Matériel manquant » et les faits à part de la carte.
    materiel_manquant = champ_de_carte(serializers.BooleanField(allow_null=True))
    reserves_ouvertes = champ_de_carte(serializers.IntegerField(allow_null=True))
    series_onduleur = champ_de_carte(serializers.ListField(child=serializers.CharField(), allow_null=True))
    sans_nouvelle_jours = champ_de_carte(serializers.IntegerField(allow_null=True))
    # Compléments du DÉTAIL (``entete_chantier.py``, contrat
    # ``chantier_pret_a_poser.json``) : sources réelles, ``null`` sinon.
    entete = serializers.SerializerMethodField()
    frise = serializers.SerializerMethodField()
    etape_rang = serializers.SerializerMethodField()
    etape_total = serializers.SerializerMethodField()
    equipe_pose = serializers.SerializerMethodField()
    client_site = ComplementDetail()  # {nom, suivi_par, adresse, acces, telephone, ...}
    tickets_sav = ComplementDetail()  # P47-05 {nombre, visibles, code, motif}

    class Meta:
        model = Installation
        exclude = ['search_vector']  # NTPLT32 — index plein-texte, jamais servi
        # company/reference/created_by posés côté serveur — jamais du corps.
        read_only_fields = [
            'company', 'reference', 'created_by',
            'date_creation', 'date_modification',
            # AUD305 — la preuve de livraison signée (NTMOB16) ne s'écrit QUE
            # par l'action dédiée `signer-client` (gardée contre la
            # re-signature et journalisée) : un PATCH générique ne peut plus
            # l'écraser ni la vider.
            'signature_client', 'signataire_nom', 'signe_le',
            # CIQ631 — signataire nommé et co-signature : action
            # `signer-client` uniquement.
            'signataire_fonction', 'signataire_societe', 'cosignataire_nom',
            'cosignataire_fonction', 'cosignataire_organisme',
            # AUD326 — le verrou de clôture est posé/levé côté serveur (à
            # l'entrée en CLOTURE, et à une réouverture Directeur motivée) :
            # jamais lu du corps, sinon la garde se désarme d'un PATCH.
            'cloture_verrouillee',
            # CIQ629 — la réception définitive ne se prononce QUE par
            # l'action `reception-definitive` (réserves toutes levées).
            'date_reception_definitive',
            # CIQ633 — « non relevé + motif » : action `series-lot` seule.
            'series_non_relevees',
            # ASEC32 — l'étape configurable n'avance QUE par ses transitions
            # gardées (`avancer-etape`, gates CH2) : jamais par un PATCH.
            'etape',
            # ACHT4 — un chantier par affaire : le devis d'origine n'est posé
            # que par `creer-depuis-devis` / l'acceptation (et le rattachement
            # à une révision), jamais par un POST ou un PATCH générique.
            'devis',
            # ACHT6 — drapeau d'annulation (actions `annuler`/`reactiver`,
            # garde CHT2), nomenclature gelée (devis / révision) et BC
            # d'origine : posés par le serveur, jamais par un PATCH.
            'annule', 'motif_annulation', 'bom', 'bon_commande',
        ]

    def validate(self, attrs):
        # CHT3 — durcissement SCOPÉ (pas un bug, pas la garde AUD326 sur le
        # statut) : la BoM est déjà « gelée » contre l'édition du DEVIS ;
        # ici on la gèle aussi contre l'édition du CHANTIER une fois
        # `cloture_verrouillee` (situation soldée, garantie démarrée). Même
        # verrou pour la puissance contractuelle et le devis/client d'origine.
        # `dossier_statut`/`regime_8221`/`parc_actif`/`mes_*`/notes RESTENT
        # éditables : le dossier 82-21 continue de vivre après la clôture
        # travaux (patron crm/serializers.py:794-803).
        # Le directeur peut tout (03/12/2026) — le gel et son passe-outre
        # vivent dans ``serializers_gel_cloture.verifier_gel_cloture``.
        from .serializers_gel_cloture import verifier_gel_cloture
        verifier_gel_cloture(self, attrs)
        # CIQ617 — tant qu'un dossier réglementaire existe, le régime et le
        # statut 82-21 du chantier sont un MIROIR en lecture seule : ils se
        # gèrent dans le dossier (``/ventes/dossiers-reglementaires``).
        if self.instance is not None:
            from .services import (
                CHAMPS_MIROIR_8221, MESSAGE_STATUT_GERE_PAR_DOSSIER,
                resume_dossier_8221)
            modifies = [
                champ for champ in CHAMPS_MIROIR_8221
                if champ in attrs
                and attrs[champ] != getattr(self.instance, champ)]
            if modifies and resume_dossier_8221(
                    self.instance).get('source') == 'dossier':
                raise serializers.ValidationError({
                    champ: MESSAGE_STATUT_GERE_PAR_DOSSIER
                    for champ in modifies})
        return attrs

    def get_fields(self):
        fields = super().get_fields()
        view = self.context.get('view')
        # ACHT66 — clé du DÉTAIL (et des réponses d'écriture d'UN chantier) :
        # ni la liste ni les actions agrégées ne la calculent.
        if view is not None and getattr(view, 'action', None) not in (
                'retrieve', 'create', 'update', 'partial_update'):
            for cle in _CLES_DETAIL_SEULEMENT:  # détail seulement
                fields.pop(cle, None)
        if view is not None and getattr(view, 'action', None) not in (
                'retrieve', 'create', 'update', 'partial_update', 'list'):
            for cle in _CLES_DETAIL_ET_LISTE:  # ACHT1426
                fields.pop(cle, None)
        if view is not None and getattr(view, 'action', None) != 'list':
            for cle in _CLES_LISTE_SEULEMENT:  # ACHT1300 — liste seulement
                fields.pop(cle, None)
        return fields

    def _carte(self, obj):
        return (self.context.get('cartes_chantier') or {}).get(obj.pk) or {}

    @extend_schema_field(serializers.DateField(allow_null=True))
    def get_livraison_prevue(self, obj):
        return self._carte(obj).get('livraison_prevue')

    def to_representation(self, instance):
        """L'estampille de « Planifié » (jour du clic) n'est jamais servie comme
        une date de pose : ``date_de_pose.date_saisie``."""
        from .date_de_pose import date_saisie
        data = super().to_representation(instance)
        if data.get('date_pose_prevue') and date_saisie(instance) is None:
            data['date_pose_prevue'] = None
        if data.get('contact_site_telephone'):  # ACHT1516 — client opposé : rien au terrain
            from .journee_terrain import telephone_servi_au_terrain
            data['contact_site_telephone'] = telephone_servi_au_terrain(
                instance, getattr(self.context.get('request'), 'user', None),
                data['contact_site_telephone'])
        return data

    @extend_schema_field(serializers.DateField(allow_null=True))
    def get_date_pose(self, obj):
        # Rejeu C1 — LA date de pose (``carte_chantier.date_de_pose_dite``), sous
        # la même clé partout : lue en lot par la carte en liste, par l'en-tête
        # au détail.
        if getattr(self.context.get('view'), 'action', None) == 'list':
            return self._carte(obj).get('date_pose')
        return (self._complements(obj)['equipe_pose'] or {}).get('date_debut')

    @extend_schema_field(serializers.DictField(allow_null=True))  # {niveau, libelle}
    def get_etat_carte(self, obj):
        return self._carte(obj).get('etat_carte')

    @extend_schema_field(serializers.DictField(allow_null=True))  # {libelle, geste}
    def get_action(self, obj):
        return self._carte(obj).get('action')

    @extend_schema_field(serializers.DictField())
    def get_divergence_devis(self, obj):
        from .services import divergence_devis_chantier
        return divergence_devis_chantier(obj)

    def _preparation(self, obj):
        from .prochaine_action import preparation_chantier
        cache = self.__dict__.setdefault('_preparations', {})
        if obj.pk not in cache:
            request = self.context.get('request')
            cache[obj.pk] = preparation_chantier(obj, getattr(request, 'user', None))
        return cache[obj.pk]

    def _complements(self, obj):
        from .entete_chantier import complements_detail
        cache = self.__dict__.setdefault('_complements_detail', {})
        if obj.pk not in cache:
            request = self.context.get('request')
            cache[obj.pk] = complements_detail(obj, getattr(request, 'user', None))
        return cache[obj.pk]

    @extend_schema_field(serializers.DictField())  # {client, ville, type_libelle, resume_materiel}
    def get_entete(self, obj):
        return self._complements(obj)['entete']

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_frise(self, obj):
        return self._complements(obj)['frise']

    @extend_schema_field(serializers.IntegerField())
    def get_etape_rang(self, obj):
        return self._complements(obj)['etape_rang']

    @extend_schema_field(serializers.IntegerField())
    def get_etape_total(self, obj):
        return self._complements(obj)['etape_total']

    @extend_schema_field(serializers.DictField(allow_null=True))  # {equipe_nom, date_debut, date_fin}
    def get_equipe_pose(self, obj):
        return self._complements(obj)['equipe_pose']

    @extend_schema_field(serializers.DictField())  # {ok, nombre_ok, total, points}
    def get_pret_a_poser(self, obj):
        return self._preparation(obj)['pret_a_poser']

    @extend_schema_field(serializers.DictField(allow_null=True))  # {cle, libelle, detail, geste}
    def get_prochaine_action(self, obj):
        return self._preparation(obj)['prochaine_action']

    @extend_schema_field(serializers.DictField(allow_null=True))  # {niveau, libelle}
    def get_etat_fiche(self, obj):
        from .carte_chantier import etat_de_la_fiche
        return etat_de_la_fiche(obj, getattr(self.context.get('request'), 'user', None))

    @extend_schema_field(serializers.BooleanField())
    def get_peut_modifier(self, obj):
        if getattr(self.context.get('view'), 'action', None) == 'list':
            # Liste : la garde seule (ne dépend que du compte, 0 requête/ligne).
            from .permissions import peut_modifier_la_fiche
            return bool(peut_modifier_la_fiche(self.context['request'].user))
        regle = getattr(self.context.get('view'), 'peut_modifier_le_chantier',
                        None)
        return bool(regle(obj)) if regle is not None else False

    @extend_schema_field(serializers.BooleanField())
    def get_peut_remplir(self, obj):
        regle = getattr(self.context.get('view'), 'peut_remplir_le_chantier',
                        None)
        return bool(regle(obj)) if regle is not None else False

    @extend_schema_field(serializers.BooleanField())
    def get_peut_lire_confirmation(self, obj):
        regle = getattr(self.context.get('view'), 'peut_lire_la_confirmation', None)
        return bool(regle()) if regle is not None else False

    @extend_schema_field(serializers.DictField())  # {en_retard, jours|null}
    def get_retard(self, obj):
        from core.dates import aujourd_hui_local
        from .retard_chantier import retard_du_chantier
        return retard_du_chantier(obj, aujourd_hui_local())

    @extend_schema_field(serializers.ListField(
        child=serializers.CharField(), allow_null=True))  # null hors « Réceptionné »
    def get_avertissements_cloture(self, obj):
        return bloc_avertissements_cloture(self, obj)

    @extend_schema_field(serializers.DictField(allow_null=True))  # APRF37 : null en liste
    def get_dossier_8221_resume(self, obj):
        return bloc_dossier_8221_resume(self, obj)  # APRF37 : null en liste

    @extend_schema_field(serializers.IntegerField())
    def get_statut_ordre(self, obj):
        order = list(Installation.STATUT_ORDER)
        try:
            return order.index(Installation.canonical_statut(obj.statut))
        except ValueError:
            return len(order)

    @extend_schema_field(serializers.CharField())
    def get_statut_canonique(self, obj):
        return Installation.canonical_statut(obj.statut)

    @extend_schema_field(serializers.DictField(allow_null=True))  # APRF37 : null en liste
    def get_regime_suggere(self, obj):
        return bloc_regime_suggere(self, obj)  # APRF37 : null en liste

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_parc_garantie_etat(self, obj):
        # Pire état de garantie parmi les équipements EN SERVICE du système.
        # Sévérité : hors_garantie > expire_bientot > non_renseignee >
        # sous_garantie. Mêmes seuils que sav (90 j « expire bientôt »). None
        # quand le système n'a encore aucun équipement enregistré.
        from datetime import date
        equipements = [
            eq for eq in obj.equipements.all()
            if eq.statut != 'remplace'
        ]
        if not equipements:
            return None
        today = date.today()
        severity = {
            'hors_garantie': 3, 'expire_bientot': 2,
            'non_renseignee': 1, 'sous_garantie': 0,
        }
        worst = 'sous_garantie'
        for eq in equipements:
            fin = eq.date_fin_garantie
            if not fin:
                etat = 'non_renseignee'
            else:
                jours = (fin - today).days
                if jours < 0:
                    etat = 'hors_garantie'
                elif jours <= 90:
                    etat = 'expire_bientot'
                else:
                    etat = 'sous_garantie'
            if severity[etat] > severity[worst]:
                worst = etat
        return worst

    # YAPIC6 — nature DÉCLARÉE : le bloc « calepinage retenu » est un objet,
    # ou `null` quand le chantier n'a ni devis ni variante retenue.
    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_calepinage(self, obj):
        return bloc_calepinage(self, obj)  # APRF37 : null en liste

    @extend_schema_field(serializers.BooleanField())
    def get_est_parc(self, obj):
        return obj.est_du_parc  # AMON80 — règle unique sur le modèle

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_checklist_completion(self, obj):
        items = list(obj.checklist.all())
        if not items:
            return None
        done = sum(1 for it in items if it.fait)
        return round(100 * done / len(items))

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_technicien_nom(self, obj):
        return nom_personne(obj.technicien_responsable)  # ACHT1430

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lead_nom(self, obj):
        if not obj.lead_id:
            return None
        return f"{obj.lead.nom} {obj.lead.prenom or ''}".strip()

    @extend_schema_field(serializers.IntegerField())
    def get_nb_interventions(self, obj):
        return obj.interventions.count()


class _InstallationClesSelonAction(OpenApiSerializerExtension):
    """api-fuzz-pr (L5 Chantiers) — UN composant ``Installation`` sert la liste,
    le détail, les réponses d'écriture et les actions ; ``get_fields`` y retire
    les clés de la liste hors ``list`` et celles du détail hors détail/écriture.
    Ces clés ne sont donc PAS servies par toutes les réponses : le contrat ne
    les exige plus (``"action" is a required property`` sur ``GET/PUT/PATCH
    chantiers/{id}/`` et ``POST chantiers/``). Les autres clés restent exigées.
    Pas de second composant pour la liste : il dédoublerait l'énum
    ``regime_8221`` (nom haché ``Regime8221…Enum``)."""
    target_class = InstallationSerializer

    def map_serializer(self, auto_schema, direction):
        schema = auto_schema._map_serializer(self.target, direction, bypass_extensions=True)
        if direction == 'request' or 'required' not in schema:
            return schema
        conditionnelles = (set(_CLES_LISTE_SEULEMENT) | set(_CLES_DETAIL_SEULEMENT)
                           | set(_CLES_DETAIL_ET_LISTE))
        return {**schema, 'required': [
            cle for cle in schema['required'] if cle not in conditionnelles]}


# ── F9 — n° de série de composant ────────────────────────────────────────────
class ComponentSerialSerializer(SameCompanyFKSerializerMixin,
                                serializers.ModelSerializer):
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('plaque_attachment', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    plaque_url = serializers.SerializerMethodField()
    # Revue chantier 26/10/2026 — caractéristiques de plaque (dict plat
    # ≤ 10 clés, valeurs texte/nombre) et source de la capture.
    caracteristiques = serializers.JSONField(required=False)

    class Meta:
        model = ComponentSerial
        fields = ['id', 'intervention', 'produit', 'produit_nom', 'designation',
                  'slot_cle', 'numero_serie', 'plaque_attachment', 'plaque_url',
                  'serie_ocr', 'caracteristiques', 'capture_source',
                  'pousse_parc', 'date_creation']
        read_only_fields = ['intervention', 'serie_ocr', 'pousse_parc',
                            'date_creation']

    def validate_caracteristiques(self, value):
        from .field_capture import valider_caracteristiques
        propre, erreur = valider_caracteristiques(value)
        if erreur:
            raise serializers.ValidationError(erreur)
        return propre

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_plaque_url(self, obj):
        if not obj.plaque_attachment_id:
            return None
        return (f'/api/django/records/attachments/'
                f'{obj.plaque_attachment_id}/download/')


# ── F10 — annotation de photo ────────────────────────────────────────────────
class PhotoAnnotationSerializer(SansMontantMixin, serializers.ModelSerializer):
    class Meta:
        model = PhotoAnnotation
        fields = ['id', 'attachment', 'drawing', 'caption', 'probleme',
                  'date_modification']
        read_only_fields = ['attachment', 'date_modification']


# ── F11/F12 — réconciliation matériel consommé ───────────────────────────────
class ConsommationLigneSerializer(SansMontantMixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('justification_memo', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    variance = serializers.SerializerMethodField()
    justification_requise = serializers.SerializerMethodField()

    class Meta:
        model = ConsommationLigne
        fields = ['id', 'produit', 'produit_nom', 'designation',
                  'quantite_prevue', 'quantite_utilisee', 'hors_nomenclature',
                  'justification', 'justification_memo', 'stock_applique',
                  'variance', 'justification_requise', 'ordre',
                  'date_modification']
        read_only_fields = ['stock_applique', 'ordre', 'date_modification']

    # api-fuzz-full 27/10 (ENF11) : l'écart (Decimal) est SERVI en nombre JSON
    # (encodeur DRF) — publié ``number`` (il était annoncé chaîne).
    @extend_schema_field(serializers.FloatField())
    def get_variance(self, obj):
        return obj.variance

    @extend_schema_field(serializers.BooleanField())
    def get_justification_requise(self, obj):
        from .field_capture import ligne_needs_justification
        return ligne_needs_justification(obj)


class MaterielConsommationSerializer(SansMontantMixin, serializers.ModelSerializer):
    lignes = ConsommationLigneSerializer(many=True, read_only=True)
    valide_par_nom = NomPersonneLu(source='valide_par')  # ACHT1503
    nb_variances = serializers.SerializerMethodField()
    overage = serializers.SerializerMethodField()

    class Meta:
        model = MaterielConsommation
        fields = ['id', 'intervention', 'valide', 'valide_par_nom', 'valide_le',
                  'lignes', 'nb_variances', 'overage']
        read_only_fields = ['intervention', 'valide', 'valide_le']

    @extend_schema_field(serializers.IntegerField())
    def get_nb_variances(self, obj):
        return sum(1 for li in obj.lignes.all() if li.variance != 0)

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_overage(self, obj):
        from .field_capture import consommation_overage
        return consommation_overage(obj)


# ── F13/F14 — mémo vocal ──────────────────────────────────────────────────────
class VoiceMemoSerializer(SansMontantMixin, serializers.ModelSerializer):
    audio_url = serializers.SerializerMethodField()
    created_by_nom = NomPersonneLu(source='created_by')  # ACHT1503

    class Meta:
        model = VoiceMemo
        fields = ['id', 'intervention', 'cible', 'audio', 'audio_url',
                  'transcript', 'transcrit', 'created_by_nom', 'date_creation']
        read_only_fields = ['intervention', 'audio', 'transcrit',
                            'date_creation']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_audio_url(self, obj):
        if not obj.audio_id:
            return None
        return f'/api/django/records/attachments/{obj.audio_id}/download/'


# ── F16 — réserve (punch-list) ────────────────────────────────────────────────
class ReserveSerializer(SansMontantMixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('assignee', 'memo', 'photo')
    assignee_nom = NomPersonneLu(source='assignee')  # ACHT1503
    photo_url = serializers.SerializerMethodField()
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    retrait = serializers.SerializerMethodField()

    class Meta:
        model = Reserve
        fields = ['id', 'intervention', 'description', 'photo', 'photo_url',
                  'memo', 'assignee', 'assignee_nom', 'statut', 'statut_display',
                  'resolution', 'resolue_le', 'suivi_intervention', 'ticket',
                  'devis_repare_id', 'date_creation',
                  # CIQ628 — réserve de chantier (origine, bloquante, …).
                  'installation', 'origine', 'bloquante', 'date_echeance',
                  'responsable', 'levee_par', 'retrait']
        read_only_fields = ['intervention', 'suivi_intervention', 'ticket',
                            'devis_repare_id', 'resolue_le', 'date_creation',
                            'installation', 'levee_par']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_photo_url(self, obj):
        if not obj.photo_id:
            return None
        return f'/api/django/records/attachments/{obj.photo_id}/download/'

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_retrait(self, obj):
        """ACHT1528 — ``{le, par, motif}`` d'une réserve retirée, sinon ``null``."""
        return retrait_reserve(obj)


# ── XFSM13 — re-vérification IEC 62446-2 vs baseline ────────────────────────
class ReverificationMesureSerializer(SansMontantMixin, serializers.ModelSerializer):
    class Meta:
        model = ReverificationMesure
        fields = [
            'id', 'intervention_id', 'record_baseline',
            'isolement_mohm', 'continuite_terre_ohm', 'voc_comparaison',
            'isolement_ecart_pct', 'seuil_alerte_pct', 'depassement_detecte',
            'reserve_id', 'observations', 'date_creation',
        ]
        read_only_fields = [
            'intervention_id', 'record_baseline', 'voc_comparaison',
            'isolement_ecart_pct', 'depassement_detecte', 'reserve_id',
            'date_creation',
        ]


# ── F17 — retour d'outil ─────────────────────────────────────────────────────
class ToolReturnSerializer(SansMontantMixin, SameCompanyFKSerializerMixin,
                           serializers.ModelSerializer):
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('emplacement_retour',)
    outil_nom = TexteLie(
        source='outil.nom', read_only=True, default=None, allow_null=True)
    emplacement_nom = TexteLie(
        source='emplacement_retour.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ToolReturn
        fields = ['id', 'intervention', 'outil', 'outil_nom', 'rendu',
                  'emplacement_retour', 'emplacement_nom', 'note', 'confirme_le']
        read_only_fields = ['intervention', 'outil', 'confirme_le']


# ── F18 — consignes de sécurité ──────────────────────────────────────────────
class SafetyChecklistSlotSerializer(ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    class Meta:
        model = SafetyChecklistSlot
        fields = ['id', 'cle', 'libelle', 'ordre', 'actif', 'protege']
        read_only_fields = ['protege']

    def validate_cle(self, value):
        if self.instance and self.instance.protege and value != self.instance.cle:
            raise refus_protege('cle',
                                "La clé d'une consigne protégée ne peut pas être modifiée.")
        return valider_unicite_societe(
            self, 'cle', value, 'Cette clé de consigne existe déjà.')


class SafetyCheckItemSerializer(serializers.ModelSerializer):
    coche_par_nom = NomPersonneLu(source='coche_par')  # ACHT1503

    class Meta:
        model = SafetyCheckItem
        fields = ['id', 'cle', 'libelle', 'ordre', 'coche', 'coche_par_nom',
                  'coche_le']


class SafetySignoffSerializer(serializers.ModelSerializer):
    items = SafetyCheckItemSerializer(many=True, read_only=True)
    signe_par_nom = NomPersonneLu(source='signe_par')  # ACHT1503

    class Meta:
        model = SafetySignoff
        fields = ['id', 'intervention', 'signe', 'signe_par_nom', 'signe_le',
                  'items']
        read_only_fields = ['intervention', 'signe', 'signe_le']


# ── FG79 — Plan d'interventions standard ─────────────────────────────────────

class TypeInterventionPlanSerializer(serializers.ModelSerializer):
    """FG79 — sérialise un élément du plan d'interventions standard
    (type_installation + type_intervention_cle + ordre)."""
    type_installation_display = serializers.CharField(
        source='get_type_installation_display', read_only=True)

    class Meta:
        model = TypeInterventionPlan
        fields = [
            'id', 'type_installation', 'type_installation_display',
            'type_intervention_cle', 'libelle_contexte', 'ordre',
        ]
        # company posée côté serveur.
        read_only_fields = []


# ── FG291 — Programme / Projet multi-chantiers ───────────────────────────────

class ProjetChantierSerializer(
    IdInconnu404Mixin, ChampsTexteStrictsMixin,  # fuzz 01/11 : `libelle` sans NUL
    UniciteEn409Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG291 — rattachement d'un chantier à un programme. La société est posée
    côté serveur ; le chantier est validé tenant côté vue."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('installation', 'projet')
    installation_reference = TexteLie(
        source='installation.reference', read_only=True, default=None, allow_null=True)
    installation_statut = TexteLie(
        source='installation.statut', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ProjetChantier
        fields = [
            'id', 'projet', 'installation', 'installation_reference',
            'installation_statut', 'libelle', 'ordre', 'date_creation',
        ]
        read_only_fields = ['date_creation']


class ProjetDevisSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG291 — rattachement d'un devis à un programme (string-FK, statut intact)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('projet', 'devis')
    devis_reference = TexteLie(
        source='devis.reference', read_only=True, default=None, allow_null=True)
    devis_statut = TexteLie(
        source='devis.statut', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ProjetDevis
        fields = [
            'id', 'projet', 'devis', 'devis_reference', 'devis_statut',
            'date_creation',
        ]
        read_only_fields = ['date_creation']


class ProjetTicketSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG291 — rattachement d'un ticket SAV à un programme (string-FK, statut
    intact)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('projet', 'ticket')
    ticket_reference = TexteLie(
        source='ticket.reference', read_only=True, default=None, allow_null=True)
    ticket_statut = TexteLie(
        source='ticket.statut', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ProjetTicket
        fields = [
            'id', 'projet', 'ticket', 'ticket_reference', 'ticket_statut',
            'date_creation',
        ]
        read_only_fields = ['date_creation']


class ProjetSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                       serializers.ModelSerializer):
    """FG291 — programme/projet multi-chantiers regroupant chantiers + devis +
    tickets d'un même client/site. `reference`, company et `created_by` sont
    posés côté serveur (jamais lus du corps). Le statut est PROPRE au programme
    (jamais l'entonnoir commercial). Les rattachements sont imbriqués en
    lecture."""
    # ACHT52 — FK inscriptibles bornées à la société (id étranger/inconnu = 404 ENF11, sans écriture)
    # ENF17 — + client (FK cross-app bornées).
    same_company_fields = ('responsable', 'client')
    reference = serializers.CharField(read_only=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    responsable_nom = NomPersonneLu(source='responsable')  # ACHT1503
    chantiers = ProjetChantierSerializer(many=True, read_only=True)
    devis = ProjetDevisSerializer(many=True, read_only=True)
    tickets = ProjetTicketSerializer(many=True, read_only=True)
    nb_chantiers = serializers.SerializerMethodField()

    class Meta:
        model = Projet
        fields = [
            'id', 'reference', 'nom', 'client', 'site_adresse', 'site_ville',
            'statut', 'statut_display', 'description', 'date_debut',
            'date_fin_cible', 'responsable', 'responsable_nom',
            'chantiers', 'devis', 'tickets', 'nb_chantiers',
            'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'date_creation', 'date_modification',
        ]

    @extend_schema_field(serializers.IntegerField())
    def get_nb_chantiers(self, obj):
        return obj.chantiers.count()


# ── FG292 — Tâches & sous-tâches de projet avec dépendances ───────────────────

class ProjetTacheSerializer(
    ChampsStrictsSansDecimalMixin,
    IdInconnu404Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG292 — tâche/sous-tâche de programme avec dépendances. La société est
    posée côté serveur ; `projet`, `parent`, `predecesseur` et `assigne` sont
    validés tenant côté vue. Le statut est PROPRE à la tâche (jamais
    l'entonnoir commercial). Les sous-tâches sont imbriquées en lecture."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('assigne', 'projet')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    assigne_nom = NomPersonneLu(source='assigne')  # ACHT1503
    predecesseur_libelle = TexteLie(
        source='predecesseur.libelle', read_only=True, default=None, allow_null=True)
    nb_sous_taches = serializers.SerializerMethodField()

    class Meta:
        model = ProjetTache
        fields = [
            'id', 'projet', 'parent', 'predecesseur', 'predecesseur_libelle',
            'libelle', 'description', 'assigne', 'assigne_nom', 'date_echeance',
            'statut', 'statut_display', 'ordre', 'nb_sous_taches',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    @extend_schema_field(serializers.IntegerField())
    def get_nb_sous_taches(self, obj):
        return obj.sous_taches.count()


# ── FG294 — Budget projet vs réel (engagé / dépensé) ──────────────────────────

class BudgetEngagementSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
                                 SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """FG294 — rattachement d'un coût fournisseur (BCF ou facture fournisseur)
    à un budget de programme, par string-FK (jamais d'import des modèles stock).
    `source`/`categorie` ventilent la dépense ; la société est posée côté
    serveur."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('budget', 'bon_commande', 'facture')
    source_display = serializers.CharField(
        source='get_source_display', read_only=True, default=None, allow_null=True)
    categorie_display = serializers.CharField(
        source='get_categorie_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = BudgetEngagement
        fields = [
            'id', 'budget', 'source', 'source_display',
            'categorie', 'categorie_display',
            'bon_commande', 'facture', 'libelle', 'date_creation',
        ]
        read_only_fields = ['date_creation']

    def validate(self, attrs):
        """L'engagement doit pointer le bon objet selon `source` : un BCF pour
        `bon_commande`, une facture pour `facture` — jamais les deux ni aucun."""
        source = attrs.get(
            'source', getattr(self.instance, 'source', None))
        bon = attrs.get(
            'bon_commande', getattr(self.instance, 'bon_commande', None))
        facture = attrs.get(
            'facture', getattr(self.instance, 'facture', None))
        if source == BudgetEngagement.Source.BON_COMMANDE:
            if bon is None:
                raise ConflitEtat(
                    {'bon_commande': ['Requis pour un engagement « bon de '
                                      'commande ».']})
            if facture is not None:
                raise ConflitEtat(
                    {'facture': ['À laisser vide pour un bon de commande.']})
        elif source == BudgetEngagement.Source.FACTURE:
            if facture is None:
                raise ConflitEtat(
                    {'facture': ['Requis pour un engagement « facture ».']})
            if bon is not None:
                raise ConflitEtat(
                    {'bon_commande': ['À laisser vide pour une facture.']})
        return attrs


class BudgetProjetSerializer(
    IdInconnu404Mixin, ChampsTexteStrictsMixin,  # api-fuzz-full 28/10 : `devise` sans NUL
    MasqueBudgetProjet, UniciteEn409Mixin, SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG294 — budget d'un programme (enveloppes par catégorie + seuil d'alerte).
    La société et `created_by` sont posés côté serveur ; le `projet` est validé
    tenant côté vue. Ne touche aucun statut. La synthèse vs réel (engagé/dépensé,
    dépassement) est exposée par l'action `synthese` de la vue, calculée par le
    sélecteur `budget_projet_synthese`."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('projet',)
    budget_total = serializers.SerializerMethodField()
    engagements = BudgetEngagementSerializer(many=True, read_only=True)

    class Meta:
        model = BudgetProjet
        fields = [
            'id', 'projet', 'devise',
            'budget_materiel', 'budget_main_oeuvre', 'budget_sous_traitance',
            'budget_divers', 'budget_total', 'tarif_jour_mo',
            'seuil_alerte_pct', 'note', 'engagements',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    @extend_schema_field(serializers.FloatField())
    def get_budget_total(self, obj):
        return float(obj.budget_total)

    def validate_seuil_alerte_pct(self, value):
        if value is not None and (value < 0 or value > 100):
            raise ConflitEtat({'seuil_alerte_pct': [
                'Le seuil d\'alerte doit être compris entre 0 et 100 %.']})
        return value


class EquipeSerializer(
    IdInconnu404Mixin,
    ListesStrictesMixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """DC40 — équipe terrain CANONIQUE. La société et `created_by` sont posés
    côté serveur (jamais lus du corps) ; les `membres` (M2M → utilisateurs) et
    le `chef` doivent appartenir à la société de l'utilisateur (validé côté
    viewset). Expose les noms des membres en lecture pour l'affichage."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('chef', 'membres', 'departement')
    membres_noms = serializers.SerializerMethodField()
    chef_nom = serializers.SerializerMethodField()
    nb_membres = serializers.SerializerMethodField()

    class Meta:
        model = Equipe
        fields = [
            'id', 'nom', 'membres', 'membres_noms', 'nb_membres',
            'chef', 'chef_nom', 'actif', 'description', 'departement',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'company', 'created_by', 'date_creation', 'date_modification']

    def validate_nom(self, value):
        # ACHT76 — unicité (société, nom) : 400 sous `nom`, pas 500.
        return valider_unicite_societe(
            self, 'nom', value, 'Une équipe porte déjà ce nom.')

    @staticmethod
    def _nom(user):
        return nom_personne(user)  # ACHT1430 : jamais l'identifiant

    @extend_schema_field(serializers.ListField(child=serializers.CharField(allow_null=True)))
    def get_membres_noms(self, obj):
        return [self._nom(u) for u in obj.membres.all()]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_chef_nom(self, obj):
        return self._nom(getattr(obj, 'chef', None))

    @extend_schema_field(serializers.IntegerField())
    def get_nb_membres(self, obj):
        return obj.membres.count()


class SousTraitantSerializer(serializers.Serializer):
    """DC34 — façade de l'annuaire des sous-traitants. Un sous-traitant N'EST
    PLUS un modèle parallèle : c'est un ``stock.Fournisseur`` de type « service »
    porteur d'un ``SousTraitantProfile``. Ce sérialiseur EXPOSE une vue à plat
    (raison sociale + métier + identité + archivage) au-dessus du couple
    Fournisseur/profil, et l'écriture passe par les services stock (société posée
    serveur). Aucun import de ``apps.stock.models`` — la vue orchestre via les
    sélecteurs/services stock.

    Le champ historique ``raison_sociale`` reste le libellé public (mappé sur
    ``Fournisseur.nom``) et ``contact_nom`` sur ``Fournisseur.contact_personne``
    pour préserver le contrat d'API FG304."""
    id = serializers.IntegerField(read_only=True)
    raison_sociale = ChaineStricte(max_length=255)
    metier = serializers.ChoiceField(
        choices=[  # miroir de stock.SousTraitantProfile.Metier
            ('terrassement', 'Terrassement'),
            ('genie_civil', 'Génie civil'),
            ('electricite', 'Électricité'),
            ('levage', 'Levage'),
            ('transport', 'Transport'),
            ('autre', 'Autre'),
        ],
        required=False, default='autre')
    metier_display = serializers.SerializerMethodField()
    # api-fuzz full : longueurs des colonnes stock.Fournisseur PUBLIEES (un
    # telephone de 29 chiffres faisait lever la base -> 500).
    contact_nom = ChaineStricte(
        required=False, allow_blank=True, allow_null=True, max_length=255)
    telephone = ChaineStricte(
        required=False, allow_blank=True, allow_null=True, max_length=20)
    email = serializers.EmailField(
        required=False, allow_blank=True, allow_null=True, max_length=254)
    ice = ChaineStricte(
        required=False, allow_blank=True, allow_null=True, max_length=20)
    rib = ChaineStricte(
        required=False, allow_blank=True, allow_null=True, max_length=50)
    adresse = ChaineStricte(
        required=False, allow_blank=True, allow_null=True)
    # Un sous-traitant est ACTIF par défaut ; `default=True` garantit « actif » à
    # la création quel que soit le type de contenu (un BooleanField absent en
    # form-data serait sinon lu comme False et écraserait le défaut).
    actif = BooleenStrict(required=False, default=True)
    note = ChaineStricte(
        required=False, allow_blank=True, allow_null=True)
    date_creation = serializers.DateTimeField(read_only=True, allow_null=True)
    date_modification = serializers.DateTimeField(read_only=True, allow_null=True)

    _METIER_LABELS = {
        'terrassement': 'Terrassement', 'genie_civil': 'Génie civil',
        'electricite': 'Électricité', 'levage': 'Levage',
        'transport': 'Transport', 'autre': 'Autre',
    }

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_metier_display(self, obj):
        profil = getattr(obj, 'profil_sous_traitant', None)
        code = getattr(profil, 'metier', None)
        return self._METIER_LABELS.get(code)

    def validate_raison_sociale(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError(
                'La raison sociale est obligatoire.')
        return value

    def to_representation(self, obj):
        """`obj` est un stock.Fournisseur(type='service') ; on aplatit le couple
        Fournisseur + profil vers le contrat d'API FG304."""
        profil = getattr(obj, 'profil_sous_traitant', None)
        return {
            'id': obj.id,
            'raison_sociale': obj.nom,
            'metier': getattr(profil, 'metier', 'autre'),
            'metier_display': self.get_metier_display(obj),
            'contact_nom': obj.contact_personne,
            'telephone': obj.telephone,
            'email': obj.email,
            'ice': obj.ice,
            'rib': obj.rib,
            'adresse': obj.adresse,
            'actif': getattr(profil, 'actif', True),
            'note': getattr(profil, 'note', None),
            'date_creation': getattr(profil, 'date_creation', None),
            'date_modification': getattr(profil, 'date_modification', None),
        }


def _retirer_estimations_achat(serializer, fields):
    """ACHT16 (D-ACHT / ACHT90 option a) — sans `prix_achat_voir`
    (`can_view_buy_prices`), les estimations d'achat d'une demande sont
    retirées de la sortie (comme `prix_achat` sur le produit stock) ; la
    saisie de `prix_estime` reste acceptée (champ écriture seule)."""
    request = serializer.context.get('request') if hasattr(
        serializer, 'context') else None
    user = getattr(request, 'user', None)
    if user is not None and not getattr(user, 'can_view_buy_prices', True):
        for nom in ('total_estime', 'montant_estime'):
            fields.pop(nom, None)
        champ = fields.get('prix_estime')
        if champ is not None:
            champ.write_only = True
    return fields


class DemandeAchatLigneSerializer(PrixEstimeNonNegatifMixin, IdInconnu404Mixin,
                                  SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """FG310 — ligne d'une demande d'achat (produit catalogue OU désignation
    libre, quantité, prix estimé INTERNE)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('demande', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    total_estime = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = DemandeAchatLigne
        fields = [
            'id', 'demande', 'produit', 'produit_nom', 'designation',
            'quantite', 'prix_estime', 'total_estime',
        ]

    def get_fields(self):
        return _retirer_estimations_achat(self, super().get_fields())

    def validate_quantite(self, value):
        # ACHT11 — quantité finie et strictement positive.
        if value is None or not value.is_finite() or value <= 0:
            raise ConflitEtat({'quantite': ['La quantité doit être supérieure à 0.']})
        if value != value.to_integral_value():  # AAPV47 — un BCF se commande en unités
            raise ConflitEtat({'quantite': [
                'Quantité entière exigée : un bon de commande fournisseur se commande en unités.']})
        return value

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une désignation.']})
        return attrs


class DemandeAchatSerializer(
    IdInconnu404Mixin,
    ChampsStrictsMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG310 — réquisition d'achat soumise à approbation. La référence, la
    société et `created_by` sont posés CÔTÉ SERVEUR ; `reference` est
    anti-collision (`DA-YYYYMM-NNNN`). Le `statut`, l'approbateur et la date de
    décision avancent via les actions de cycle de vie
    (`soumettre`/`approuver`/`refuser`/`marquer_commandee`) — jamais écrits
    librement. `montant_estime` est dérivé (INTERNE)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('chantier', 'programme', 'fournisseur_suggere')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    priorite_display = serializers.CharField(
        source='get_priorite_display', read_only=True, default=None, allow_null=True)
    lignes = DemandeAchatLigneSerializer(many=True, read_only=True)
    montant_estime = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = DemandeAchat
        fields = [
            'id', 'reference', 'objet', 'chantier', 'programme',
            'fournisseur_suggere', 'bon_commande', 'priorite',
            'priorite_display',
            'date_besoin', 'statut', 'statut_display', 'motif_refus',
            'approuvee_par', 'date_decision', 'note', 'lignes',
            'montant_estime',
            'created_by', 'date_creation', 'date_modification',
            # NTP2P35 — `epinglee` est le SEUL des trois que le terrain écrit
            # (protéger un brouillon de l'archivage automatique) ; `archivee`
            # et `date_archivage` sont posés par la tâche planifiée.
            'archivee', 'epinglee', 'date_archivage',
            # AMET14 — « à revoir (V2) » + diff, posés par le serveur.
            'a_revoir_v2', 'diff_v2',
        ]
        read_only_fields = [
            'reference', 'statut', 'bon_commande', 'approuvee_par',
            'date_decision', 'motif_refus', 'created_by', 'date_creation',
            'date_modification', 'archivee', 'date_archivage',
            'a_revoir_v2', 'diff_v2',
        ]

    def get_fields(self):
        # ACHT16 — estimations masquées sans `prix_achat_voir` (la ligne
        # imbriquée applique la même règle via son propre get_fields).
        return _retirer_estimations_achat(self, super().get_fields())

    def validate_objet(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("L'objet est obligatoire.")
        return value


class RegleApprobationAchatSerializer(
    IdInconnu404Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """NTP2P2 — règle d'approbation des demandes d'achat (seuil de montant +
    périmètre chantier/programme optionnel). La société est posée CÔTÉ
    SERVEUR (jamais lue du corps)."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('chantier', 'programme')
    niveau_approbation_display = serializers.CharField(
        source='get_niveau_approbation_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = RegleApprobationAchat
        extra_kwargs = {'nombre_approbateurs': {'min_value': 1}}
        fields = [
            'id', 'libelle', 'montant_min', 'montant_max', 'chantier',
            'programme', 'niveau_approbation', 'niveau_approbation_display',
            'nombre_approbateurs', 'autorise_depassement_budget', 'priorite',
            'actif', 'date_creation',
        ]
        read_only_fields = ['date_creation']

    def validate_libelle(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le libellé est obligatoire.')
        return value

    def validate(self, attrs):
        mini = attrs.get('montant_min', getattr(
            self.instance, 'montant_min', None))
        maxi = attrs.get('montant_max', getattr(
            self.instance, 'montant_max', None))
        if mini is not None and maxi is not None and mini > maxi:
            raise ConflitEtat({'montant_max': ['Le montant maximum doit être ≥ au minimum.']})
        return attrs


class EtapeApprobationAchatSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """NTP2P2 — étape d'approbation séquentielle (lecture seule côté API : les
    décisions passent par les actions `approuver-etape`/`rejeter-etape`)."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('approbateur', 'demande', 'regle')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    approbateur_nom = NomPersonneLu(source='approbateur')  # ACHT1503

    class Meta:
        model = EtapeApprobationAchat
        fields = [
            'id', 'demande', 'regle', 'niveau', 'niveau_approbation',
            'approbateur', 'approbateur_nom', 'statut', 'statut_display',
            'decision_le', 'commentaire', 'date_creation',
        ]
        read_only_fields = fields


class SeuilApprobationBCFSerializer(SeuilResponsableBorneMixin, ChampsStrictsMixin, serializers.ModelSerializer):
    """FG312 — seuil (MAD) par société : un BCF au-dessus du seuil exige un
    Administrateur. La société est posée CÔTÉ SERVEUR."""

    class Meta:
        model = SeuilApprobationBCF
        fields = [
            'id', 'seuil_responsable', 'actif',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate_seuil_responsable(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError(
                'Le seuil ne peut pas être négatif.')
        return value


class ApprobationBCFSerializer(MasqueMontantApprouve, SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """FG312 — approbation d'un BCF (string-FK vers stock). Le palier, le montant
    approuvé, l'approbateur et la société sont posés CÔTÉ SERVEUR par l'action
    `approuver` ; ce serializer est essentiellement en lecture."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('bcf',)
    palier_display = serializers.CharField(
        source='get_palier_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ApprobationBCF
        fields = [
            'id', 'bcf', 'palier', 'palier_display', 'montant_approuve',
            'approuve_par', 'note', 'date_approbation',
        ]
        read_only_fields = [
            'palier', 'montant_approuve', 'approuve_par', 'date_approbation',
        ]


class CommandeCadreLigneSerializer(MasquePrixNegocie, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                   serializers.ModelSerializer):
    """FG314 — ligne d'un contrat-cadre (SKU, prix négocié INTERNE, volume
    engagé). `volume_consomme`/`volume_restant` sont dérivés (lecture seule)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('commande_cadre', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    volume_consomme = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True)
    volume_restant = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = CommandeCadreLigne
        fields = [
            'id', 'commande_cadre', 'produit', 'produit_nom', 'designation',
            'prix_negocie', 'volume_engage',
            'volume_consomme', 'volume_restant',
        ]

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une désignation.']})
        return attrs


class CommandeCadreSerializer(ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """FG314 — contrat-cadre (prix négociés + volume engagé). La référence et la
    société sont posées CÔTÉ SERVEUR ; `reference` est anti-collision
    (`CC-YYYYMM-NNNN`). Le `statut` avance via `activer`/`cloturer`. Les lignes
    sont imbriquées en lecture."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('fournisseur',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    fournisseur_nom = TexteLie(
        source='fournisseur.nom', read_only=True, default=None, allow_null=True)
    lignes = CommandeCadreLigneSerializer(many=True, read_only=True)

    class Meta:
        model = CommandeCadre
        fields = [
            'id', 'reference', 'intitule', 'fournisseur', 'fournisseur_nom',
            'date_debut', 'date_fin', 'statut', 'statut_display', 'note',
            'lignes', 'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate_intitule(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("L'intitulé est obligatoire.")
        return value


class AppelCommandeSerializer(MasqueMontant, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """FG314 — commande d'appel sur une ligne de contrat-cadre. La société et
    `created_by` sont posés CÔTÉ SERVEUR. `montant` est dérivé (quantité × prix
    négocié, INTERNE)."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('chantier',)
    montant = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = AppelCommande
        fields = [
            'id', 'ligne', 'quantite', 'date_appel', 'chantier', 'note',
            'montant', 'created_by', 'date_creation',
        ]
        read_only_fields = ['created_by', 'date_creation']

    def validate_quantite(self, value):
        if value is None or value <= 0:
            raise ConflitEtat({'quantite': ['La quantité appelée doit être strictement positive.']})
        return value


class DossierImportSerializer(
    IdInconnu404Mixin,
    ChampsStrictsMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG315 — dossier d'import / dédouanement d'un conteneur. La référence et la
    société sont posées CÔTÉ SERVEUR ; `reference` est anti-collision
    (`IMP-YYYYMM-NNNN`). Le `statut_douane` avance via l'action `avancer`."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('bon_commande', 'fournisseur')
    statut_douane_display = serializers.CharField(
        source='get_statut_douane_display', read_only=True, default=None, allow_null=True)
    incoterm_display = serializers.CharField(
        source='get_incoterm_display', read_only=True, default=None, allow_null=True)
    fournisseur_nom = TexteLie(
        source='fournisseur.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = DossierImport
        fields = [
            'id', 'reference', 'designation', 'fournisseur', 'fournisseur_nom',
            'bon_commande', 'incoterm', 'incoterm_display', 'numero_bl',
            'numero_conteneur', 'port_arrivee', 'date_depart',
            'date_arrivee_port', 'date_dedouanement',
            'statut_douane', 'statut_douane_display', 'note',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut_douane', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate_designation(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("La désignation est obligatoire.")
        return value


class FraisImportSerializer(
    MasqueMontant, IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG316 — frais imputé à un dossier d'import (fret/douane/TVA import/
    transit…). La société et `created_by` sont posés CÔTÉ SERVEUR. Montant
    INTERNE."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('dossier',)
    categorie_display = serializers.CharField(
        source='get_categorie_display', read_only=True, default=None, allow_null=True)
    # ENF11 (nocturne 15/10) — « jamais négatif » PUBLIÉ (motif sans signe) et
    # appliqué par le même champ : « -1 » était conforme au schéma puis refusé.
    montant = DecimalBornee(max_digits=12, decimal_places=2, min_value=Decimal('0'), required=False)

    class Meta:
        model = FraisImport
        fields = [
            'id', 'dossier', 'categorie', 'categorie_display', 'libelle',
            'montant', 'date_frais', 'created_by', 'date_creation',
        ]
        read_only_fields = ['created_by', 'date_creation']


class LandedCostLigneSerializer(ChampsTexteStrictsMixin, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                MasqueLandedCost, serializers.ModelSerializer):
    """FG316 — ligne de coût débarqué par SKU (valeur FOB + quantité). La société
    est posée CÔTÉ SERVEUR. `cout_fob_unitaire` est dérivé ; la quote-part de
    frais + le coût débarqué se lisent via l'action `landed-cost` du dossier."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('dossier', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    # 14 chiffres : valeur FOB maximale (10 entiers) / quantité minimale (0,01). À 12,
    # InvalidOperation au rendu : 500 à la création, puis sur toute la liste.
    cout_fob_unitaire = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = LandedCostLigne
        fields = [
            'id', 'dossier', 'produit', 'produit_nom', 'designation',
            'quantite', 'valeur_fob', 'cout_fob_unitaire', 'date_creation',
        ]
        read_only_fields = ['date_creation']

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une désignation.']})
        return attrs


class ReceptionNonFactureeSerializer(MontantProvisionBorneMixin,
                                     IdInconnu404Mixin, ChampsStrictsMixin, SameCompanyFKSerializerMixin,
                                     serializers.ModelSerializer):
    """FG317 — provision de dette latente (réceptionné-non-facturé). La société
    et `created_by` sont posés CÔTÉ SERVEUR ; `lettre`/`date_lettrage`/`facture`
    n'avancent que par l'action `lettrer`. `montant_a_provisionner` est dérivé
    (0 une fois lettré). Montants INTERNES."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('bon_commande', 'reception')
    montant_a_provisionner = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = ReceptionNonFacturee
        fields = [
            'id', 'reception', 'bon_commande', 'facture', 'libelle',
            'montant_provision', 'date_reception',
            'lettre', 'date_lettrage', 'note', 'montant_a_provisionner',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'facture', 'lettre', 'date_lettrage', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate_montant_provision(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError(
                'Le montant provisionné ne peut pas être négatif.')
        return value


class ContratPrixLigneSerializer(MasquePrixConvenu, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                 serializers.ModelSerializer):
    """FG318 — ligne de prix convenu d'un contrat fournisseur (SKU + prix
    négocié INTERNE + remise % optionnelle)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('contrat', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ContratPrixLigne
        fields = [
            'id', 'contrat', 'produit', 'produit_nom', 'designation',
            'prix_convenu', 'remise_pct',
        ]

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une désignation.']})
        return attrs


class ContratPrixFournisseurSerializer(ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                                       serializers.ModelSerializer):
    """FG318 — contrat de prix fournisseur daté/versionné. La référence et la
    société sont posées CÔTÉ SERVEUR ; `reference` est anti-collision
    (`CPF-YYYYMM-NNNN`). Le `statut` avance via `activer`/`expirer`. Les lignes
    sont imbriquées en lecture."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('fournisseur',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    fournisseur_nom = TexteLie(
        source='fournisseur.nom', read_only=True, default=None, allow_null=True)
    lignes = ContratPrixLigneSerializer(many=True, read_only=True)

    class Meta:
        model = ContratPrixFournisseur
        fields = [
            'id', 'reference', 'intitule', 'fournisseur', 'fournisseur_nom',
            'version', 'date_debut', 'date_fin', 'statut', 'statut_display',
            'note', 'lignes', 'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate_intitule(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("L'intitulé est obligatoire.")
        return value


class BinAffectationSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG319 — affectation produit ↔ casier (quantité indicative)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('bin', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = BinAffectation
        fields = [
            'id', 'bin', 'produit', 'produit_nom', 'quantite',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']


class BinLocationSerializer(
    IdInconnu404Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG319 — casier de rangement adressable sous un `EmplacementStock`. La
    societe et `created_by` sont poses COTE SERVEUR. Les affectations produit
    sont imbriquees en lecture."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('categorie', 'emplacement')
    emplacement_nom = TexteLie(
        source='emplacement.nom', read_only=True, default=None, allow_null=True)
    categorie_nom = TexteLie(
        source='categorie.nom', read_only=True, default=None, allow_null=True)
    affectations = BinAffectationSerializer(many=True, read_only=True)

    class Meta:
        model = BinLocation
        fields = [
            'id', 'emplacement', 'emplacement_nom', 'code', 'zone', 'allee',
            'casier', 'ordre', 'categorie', 'categorie_nom', 'note',
            'archived', 'affectations',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'date_creation', 'date_modification',
        ]

    def validate_code(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le code du casier est requis.')
        return value


class PutAwaySerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
                        SameCompanyFKSerializerMixin,
                        serializers.ModelSerializer):
    """FG320 - rangement guide. La societe, `created_by`, `bin_suggere`, le
    statut et les champs de tracage sont poses COTE SERVEUR. Le magasinier
    confirme via l'action `ranger` (qui pose `bin_effectif`/`range_par`/date)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('emplacement', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    bin_suggere_code = TexteLie(
        source='bin_suggere.code', read_only=True, default=None, allow_null=True)
    bin_effectif_code = TexteLie(
        source='bin_effectif.code', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = PutAway
        fields = [
            'id', 'produit', 'produit_nom', 'emplacement', 'quantite',
            'bin_suggere', 'bin_suggere_code',
            'bin_effectif', 'bin_effectif_code',
            'statut', 'statut_display', 'reference_reception', 'note',
            'range_par', 'date_rangement',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'bin_suggere', 'bin_effectif', 'statut', 'range_par',
            'date_rangement', 'created_by',
            'date_creation', 'date_modification',
        ]


class PickListLigneSerializer(SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """FG321 - ligne de prelevement (SKU + casier + avancement)."""
    # ACHT52 — FK inscriptibles bornées à la société (id étranger/inconnu = 404 ENF11, sans écriture)
    # ENF17 — + produit (FK cross-app bornées).
    same_company_fields = ('bin', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    bin_code = TexteLie(
        source='bin.code', read_only=True, default=None, allow_null=True)

    class Meta:
        model = PickListLigne
        fields = [
            'id', 'pick_list', 'produit', 'produit_nom', 'designation',
            'bin', 'bin_code', 'quantite_demandee', 'quantite_prelevee',
            'ordre', 'preleve',
        ]
        read_only_fields = ['pick_list', 'ordre']


class PickListSerializer(
    IdInconnu404Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG321 - bon de prelevement d'un chantier. La reference, la societe et
    `created_by` sont poses COTE SERVEUR ; les lignes sont generees serveur
    depuis les reservations (action `generer`) et imbriquees en lecture."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('installation',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    lignes = PickListLigneSerializer(many=True, read_only=True)

    class Meta:
        model = PickList
        fields = [
            'id', 'reference', 'installation', 'statut', 'statut_display',
            'note', 'lignes', 'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]


class ColisLigneSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """FG322 - article emballe dans un colis (SKU + quantite + controle OK)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('colis', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = ColisLigne
        fields = [
            'id', 'colis', 'produit', 'produit_nom', 'designation',
            'quantite', 'controle_ok',
        ]

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une designation.']})
        return attrs


class ColisSerializer(
    IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG322 - colis de preparation d'un chantier. Reference/societe/`created_by`
    poses COTE SERVEUR ; le statut avance via `controler`/`expedier` (qui posent
    `controle_par`/date). Lignes imbriquees en lecture."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('installation',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    lignes = ColisLigneSerializer(many=True, read_only=True)

    class Meta:
        model = Colis
        fields = [
            'id', 'reference', 'installation', 'statut', 'statut_display',
            'poids_kg', 'note', 'lignes', 'controle_par', 'date_controle',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'controle_par', 'date_controle',
            'created_by', 'date_creation', 'date_modification',
        ]


class SerieEntrepotSerializer(
    IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG323 - n0 de serie suivi en entrepot. La societe et `created_by` sont
    poses COTE SERVEUR ; le statut avance via les actions `reserver`/`sortir`
    (ou par mise a jour du `bin`)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('bin', 'installation', 'emplacement', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    bin_code = TexteLie(
        source='bin.code', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = SerieEntrepot
        fields = [
            'id', 'produit', 'produit_nom', 'numero_serie', 'emplacement',
            'bin', 'bin_code', 'statut', 'statut_display', 'installation',
            'reference_reception', 'note',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'statut', 'created_by', 'date_creation', 'date_modification',
        ]

    def validate_numero_serie(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le numero de serie est requis.')
        return value


class ComptageLigneSerializer(SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """FG324 - ligne de comptage (SKU + theorique snapshot + comptee + ecart)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('produit',)
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    ecart = serializers.IntegerField(read_only=True, allow_null=True)  # ENF11 : null tant que non comptée

    class Meta:
        model = ComptageLigne
        fields = [
            'id', 'session', 'produit', 'produit_nom', 'designation',
            'quantite_theorique', 'quantite_comptee', 'compte', 'ecart',
        ]
        read_only_fields = ['session', 'quantite_theorique']


class SessionComptageSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                                serializers.ModelSerializer):
    """FG324 - session de comptage tournant. Reference/societe/`created_by`
    poses COTE SERVEUR ; le statut avance via `demarrer`/`terminer` ; les
    lignes sont generees serveur (action `generer-lignes`)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('emplacement',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    classe_abc_display = serializers.CharField(
        source='get_classe_abc_display', read_only=True, default=None, allow_null=True)
    lignes = ComptageLigneSerializer(many=True, read_only=True)

    class Meta:
        model = SessionComptage
        fields = [
            'id', 'reference', 'intitule', 'emplacement', 'classe_abc',
            'classe_abc_display', 'statut', 'statut_display', 'date_planifiee',
            'note', 'lignes', 'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]


class DemandeTransfertSerializer(MotifSansNulMixin, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                 serializers.ModelSerializer):
    """FG325 - demande de transfert inter-emplacements. Reference/societe/
    `created_by` poses COTE SERVEUR ; le statut et les champs d'approbation/
    execution avancent via les actions `approuver`/`refuser`/`executer`."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('destination', 'produit', 'source')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    source_nom = TexteLie(
        source='source.nom', read_only=True, default=None, allow_null=True)
    destination_nom = TexteLie(
        source='destination.nom', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = DemandeTransfert
        extra_kwargs = {'quantite': {'min_value': 1, 'required': True}}  # ENF11 : défaut modèle 0 servi hors schéma
        fields = [
            'id', 'reference', 'produit', 'produit_nom', 'source', 'source_nom',
            'destination', 'destination_nom', 'quantite', 'statut',
            'statut_display', 'motif', 'motif_refus', 'approuve_par',
            'date_approbation', 'date_execution',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'motif_refus', 'approuve_par',
            'date_approbation', 'date_execution', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate(self, attrs):
        source = attrs.get('source') if 'source' in attrs else getattr(
            self.instance, 'source', None)
        destination = attrs.get('destination') if 'destination' in attrs else (
            getattr(self.instance, 'destination', None))
        if source is not None and destination is not None and (
                source == destination):
            raise ConflitEtat({'destination': ['La destination doit differer de la source.']})
        return attrs


class RegleReapproSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                             serializers.ModelSerializer):
    """FG326 - regle min/max de reapprovisionnement. La societe et `created_by`
    sont poses COTE SERVEUR. `seuil_max` doit etre >= `seuil_min`."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = (
        'emplacement_cible', 'emplacement_source', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    emplacement_cible_nom = TexteLie(
        source='emplacement_cible.nom', read_only=True, default=None, allow_null=True)
    emplacement_source_nom = TexteLie(
        source='emplacement_source.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = RegleReappro
        fields = [
            'id', 'produit', 'produit_nom', 'emplacement_cible',
            'emplacement_cible_nom', 'emplacement_source',
            'emplacement_source_nom', 'seuil_min', 'seuil_max', 'active',
            'note', 'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'date_creation', 'date_modification',
        ]

    def validate(self, attrs):
        seuil_min = attrs.get('seuil_min') if 'seuil_min' in attrs else getattr(
            self.instance, 'seuil_min', 0)
        seuil_max = attrs.get('seuil_max') if 'seuil_max' in attrs else getattr(
            self.instance, 'seuil_max', 0)
        if seuil_max < seuil_min:
            raise ConflitEtat({'seuil_max': ['Le seuil max doit etre >= au seuil min.']})
        return attrs


class MaterielConsigneSerializer(CautionUnitaireBorneMixin, CautionTotaleMixin, ChampsStrictsMixin,
                                 SameCompanyFKSerializerMixin,
                                 serializers.ModelSerializer):
    """FG327 - materiel consigne retournable. Societe/`created_by` poses COTE
    SERVEUR ; le statut et la trace de retour avancent via l'action `retourner`.
    `caution_totale` est derivee (INTERNE). Champs stricts ; `fournisseur_nom` servi meme sur PATCH (fuzz r12)."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('fournisseur',)
    fournisseur_nom = TexteLie(source='fournisseur.nom', read_only=True, default=None, allow_null=True)
    type_materiel_display = serializers.CharField(
        source='get_type_materiel_display', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    caution_totale = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = MaterielConsigne
        fields = [
            'id', 'designation', 'type_materiel', 'type_materiel_display',
            'fournisseur', 'fournisseur_nom', 'quantite', 'caution_unitaire',
            'caution_totale', 'statut', 'statut_display', 'reference_externe',
            'date_reception', 'date_retour', 'note', 'retourne_par',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'statut', 'date_retour', 'retourne_par', 'created_by',
            'date_creation', 'date_modification',
        ]

    def validate_designation(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('La designation est requise.')
        return value


class KitComposantSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """FG328 - composant de la nomenclature d'un kit."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('kit', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = KitComposant
        fields = [
            'id', 'kit', 'produit', 'produit_nom', 'designation', 'quantite',
            'taux_perte_pct',
        ]

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une designation.']})
        return attrs


class KitSerializer(ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                    serializers.ModelSerializer):
    """FG328 - definition d'un kit (article compose + nomenclature). Societe et
    `created_by` poses COTE SERVEUR. Les composants sont imbriques en lecture."""
    # ENF17 — FK cross-app inscriptibles bornées à la société (id
    # d'une autre société = id absent, 400).
    same_company_fields = ('produit_compose',)
    produit_compose_nom = TexteLie(
        source='produit_compose.nom', read_only=True, default=None, allow_null=True)
    composants = KitComposantSerializer(many=True, read_only=True)

    class Meta:
        model = Kit
        fields = [
            'id', 'nom', 'reference_interne', 'produit_compose',
            'produit_compose_nom', 'active', 'note', 'composants',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'date_creation', 'date_modification',
        ]

    def validate_nom(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le nom du kit est requis.')
        return value


class RevisionKitSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG18 - revision (snapshot) de la nomenclature d'un kit de
    pre-assemblage. Lecture seule : creees automatiquement cote serveur."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('user', 'kit')
    user_nom = serializers.SerializerMethodField()

    class Meta:
        model = RevisionKit
        fields = ['id', 'kit', 'numero', 'composition', 'user', 'user_nom',
                  'date_creation']
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        return nom_personne(obj.user)  # ACHT1430


class OrdreAssemblageLigneSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG6 - ligne de composant PERSONNALISABLE d'un ordre. `origine` posee
    cote serveur (kit vs ajout) ; l'editabilite (planifie uniquement) est
    controlee par la vue."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('ordre', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = OrdreAssemblageLigne
        fields = [
            'id', 'ordre', 'produit', 'produit_nom', 'designation',
            'quantite', 'origine',
        ]
        read_only_fields = ['origine']

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une designation.']})
        return attrs


class OrdreAssemblageSerializer(MasqueCoutPrevu, IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                                ChampsStrictsSansDecimalMixin, serializers.ModelSerializer):
    """FG328 - ordre d'assemblage de N kits. Reference/societe/`created_by`
    poses COTE SERVEUR ; le statut avance via `demarrer`/`terminer`/`annuler`."""
    # ACHT52 — FK inscriptibles bornées à la société (id étranger/inconnu = 404 ENF11, sans écriture)
    # ENF17 — + devis, emplacements source/destination, sous-traitant
    # (FK cross-app bornées).
    same_company_fields = (
        'chantier', 'ordre_sous_traitance', 'responsable', 'kit', 'devis',
        'emplacement_destination', 'emplacement_source', 'sous_traitant')
    kit_nom = TexteLie(
        source='kit.nom', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    responsable_nom = NomPersonneLu(source='responsable')  # ACHT1503
    lignes = OrdreAssemblageLigneSerializer(many=True, read_only=True)
    cout_prevu = serializers.SerializerMethodField()
    temps_prevu_min = serializers.SerializerMethodField()
    temps_reel_min = serializers.SerializerMethodField()

    class Meta:
        model = OrdreAssemblage
        extra_kwargs = {'quantite': {'min_value': 1}}
        fields = [
            'id', 'reference', 'kit', 'kit_nom', 'quantite', 'statut',
            'statut_display', 'note', 'date_terminaison',
            'emplacement_source', 'emplacement_destination',
            'quantite_produite', 'stock_mouvemente',
            'devis', 'chantier',
            'date_prevue', 'responsable', 'responsable_nom',
            'motif_annulation', 'lignes', 'cout_prevu',
            'temps_prevu_min', 'temps_reel_min',
            # XMFG16 — assemblage sous-traité (façon).
            'sous_traitant', 'ordre_sous_traitance',
            # XMFG18 — révision de nomenclature figée à la création.
            'revision_kit_numero',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'date_terminaison', 'created_by',
            'stock_mouvemente', 'motif_annulation',
            'revision_kit_numero',
            'date_creation', 'date_modification',
        ]

    @extend_schema_field(serializers.CharField())
    def get_cout_prevu(self, obj):
        from .services import cout_prevu_assemblage
        return str(cout_prevu_assemblage(obj))

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_temps_prevu_min(self, obj):
        return totaux_temps_memo(self, obj)['prevu']  # APRF39 : un calcul par ordre

    @extend_schema_field(serializers.IntegerField())
    def get_temps_reel_min(self, obj):
        return totaux_temps_memo(self, obj)['reel']


class OrdreAssemblageActivitySerializer(serializers.ModelSerializer):
    """XMFG4 - chatter de l'ordre d'assemblage."""
    user_nom = serializers.SerializerMethodField()

    class Meta:
        model = OrdreAssemblageActivity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'user_nom', 'created_at',
        ]

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        return nom_personne(obj.user)  # ACHT1430


class SerieAssemblageSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG7 - n° de série relevé à la clôture d'un ordre d'assemblage."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('ordre', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = SerieAssemblage
        fields = [
            'id', 'ordre', 'produit', 'produit_nom', 'numero_serie', 'role',
            'composite_ref', 'created_by', 'date_creation',
        ]
        read_only_fields = ['created_by', 'date_creation']

    def validate_numero_serie(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Numéro de série requis.')
        return value


class OrdreDemontageLigneSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG12 - ligne de démontage : quantité attendue (BOM) vs récupérée
    (éditable ligne à ligne avant clôture)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('ordre', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = OrdreDemontageLigne
        fields = [
            'id', 'ordre', 'produit', 'produit_nom', 'designation',
            'quantite_attendue', 'quantite_recuperee', 'origine',
        ]
        read_only_fields = ['quantite_attendue', 'origine']


class ControleQualiteItemModeleSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG13 - item du modèle de checklist QC d'un kit."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('modele',)

    class Meta:
        model = ControleQualiteItemModele
        fields = [
            'id', 'modele', 'libelle', 'ordre', 'valeur_min', 'valeur_max',
            'unite', 'photo_requise',
        ]


class ControleQualiteModeleSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """XMFG13 - modèle de checklist QC par kit. Société posée COTE SERVEUR."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('kit',)
    items = ControleQualiteItemModeleSerializer(many=True, read_only=True)

    class Meta:
        model = ControleQualiteModele
        fields = ['id', 'kit', 'active', 'items',
                  'date_creation', 'date_modification']
        read_only_fields = ['date_creation', 'date_modification']


class ControleQualiteOrdreSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG13 - exécution d'un item QC pour un ordre d'assemblage donné."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('ordre', 'photo')
    item_libelle = TexteLie(
        source='item_modele.libelle', read_only=True, default=None, allow_null=True)
    valeur_min = serializers.DecimalField(
        source='item_modele.valeur_min', max_digits=12, decimal_places=3,
        read_only=True, default=None)
    valeur_max = serializers.DecimalField(
        source='item_modele.valeur_max', max_digits=12, decimal_places=3,
        read_only=True, default=None)

    class Meta:
        model = ControleQualiteOrdre
        fields = [
            'id', 'ordre', 'item_modele', 'item_libelle', 'resultat',
            'valeur_mesuree', 'valeur_min', 'valeur_max', 'photo',
            'controle_par', 'date_controle',
        ]
        read_only_fields = ['controle_par', 'date_controle']


class OrdreDemontageSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                               ChampsTexteStrictsMixin, serializers.ModelSerializer):
    """XMFG12 - ordre de démontage (unbuild) : composite → composants.
    Référence/société/`created_by` posés COTE SERVEUR."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = (
        'kit', 'emplacement_destination', 'emplacement_source')
    kit_nom = TexteLie(
        source='kit.nom', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    lignes = OrdreDemontageLigneSerializer(many=True, read_only=True)

    class Meta:
        model = OrdreDemontage
        extra_kwargs = {'quantite': {'min_value': 1}}
        fields = [
            'id', 'reference', 'kit', 'kit_nom', 'quantite', 'statut',
            'statut_display', 'note', 'date_terminaison',
            'emplacement_source', 'emplacement_destination',
            'stock_mouvemente', 'lignes',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'date_terminaison', 'stock_mouvemente',
            'created_by', 'date_creation', 'date_modification',
        ]


class EtapeAssemblageSerializer(
    IdInconnu404Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """XMFG14 - étape de la gamme (mode opératoire) d'un kit."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('kit', 'piece_jointe')

    class Meta:
        model = EtapeAssemblage
        fields = [
            'id', 'kit', 'ordre', 'libelle', 'instructions',
            'duree_attendue_min', 'piece_jointe',
        ]

    def validate_libelle(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("Le libellé de l'étape est requis.")
        return value


class EtapeOrdreSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XMFG14 - étape d'exécution pour un ordre d'assemblage donné."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('ordre',)
    libelle = TexteLie(
        source='etape_modele.libelle', read_only=True, default=None, allow_null=True)
    instructions = TexteLie(
        source='etape_modele.instructions', read_only=True, default=None, allow_null=True)
    duree_attendue_min = serializers.IntegerField(
        source='etape_modele.duree_attendue_min', read_only=True, default=None)
    piece_jointe = serializers.PrimaryKeyRelatedField(
        source='etape_modele.piece_jointe', read_only=True, default=None)
    fait_par_nom = NomPersonneLu(source='fait_par')  # ACHT1503

    class Meta:
        model = EtapeOrdre
        fields = [
            'id', 'ordre', 'etape_modele', 'libelle', 'instructions',
            'duree_attendue_min', 'piece_jointe', 'fait', 'fait_par',
            'fait_par_nom', 'fait_le', 'duree_reelle_min',
        ]
        read_only_fields = ['fait_par', 'fait_le']


class LivraisonLigneSerializer(
    IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG329 - article d'une livraison (SKU + quantite)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('livraison', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = LivraisonLigne
        fields = [
            'id', 'livraison', 'produit', 'produit_nom', 'designation',
            'quantite',
        ]

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        designation = attrs.get('designation') if 'designation' in attrs else (
            getattr(self.instance, 'designation', None))
        if produit is None and not (designation or '').strip():
            raise ConflitEtat(
                {'designation': ['Indiquez un produit ou une designation.']})
        return attrs


class LivraisonSerializer(
    MasqueCoutTransport, IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG329 - livraison planifiee depot -> site. Reference/societe/`created_by`
    poses COTE SERVEUR ; le statut avance via les actions
    `expedier`/`livrer`/`annuler`. Lignes imbriquees en lecture."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('installation', 'transporteur', 'depot')
    installation_reference = TexteLie(
        source='installation.reference', read_only=True, default=None, allow_null=True)
    depot_nom = TexteLie(
        source='depot.nom', read_only=True, default=None, allow_null=True)
    transporteur_obj_nom = TexteLie(
        source='transporteur.nom', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    mode_acheminement_display = serializers.CharField(
        source='get_mode_acheminement_display', read_only=True, default=None, allow_null=True)
    lignes = LivraisonLigneSerializer(many=True, read_only=True)

    class Meta:
        model = Livraison
        fields = [
            'id', 'reference', 'installation', 'installation_reference',
            'depot', 'depot_nom', 'transporteur_nom', 'transporteur',
            'transporteur_obj_nom', 'cout_transport', 'mode_acheminement',
            'mode_acheminement_display', 'date_prevue', 'numero_suivi',
            'statut', 'statut_display', 'adresse_site', 'note', 'lignes',
            'stock_mouvemente',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by', 'stock_mouvemente',
            'date_creation', 'date_modification',
        ]


class PreuveLivraisonSerializer(
    IdInconnu404Mixin,
    UniciteEn409Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """FG330 - preuve de livraison (signature + photo + GPS horodate). La
    societe et `created_by` sont poses COTE SERVEUR. Une seule preuve par
    livraison (OneToOne)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('livraison', 'photo')

    class Meta:
        model = PreuveLivraison
        fields = [
            'id', 'livraison', 'signataire_nom', 'signature_data', 'photo',
            'gps_lat', 'gps_lng', 'horodatage', 'note',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'date_creation', 'date_modification',
        ]


class TransporteurSerializer(MasqueTarifBase, ChampsStrictsMixin, serializers.ModelSerializer):
    """FG331 - transporteur (interne/tiers) + tarif de base (INTERNE). La
    societe et `created_by` sont poses COTE SERVEUR. Champs stricts (api-fuzz r12)."""
    type_transporteur_display = serializers.CharField(
        source='get_type_transporteur_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = Transporteur
        fields = [
            'id', 'nom', 'type_transporteur', 'type_transporteur_display',
            'contact', 'telephone', 'tarif_base', 'active', 'note',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'created_by', 'date_creation', 'date_modification',
        ]

    def validate_nom(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('Le nom du transporteur est requis.')
        return value


class RetourMaterielLigneSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin,
                                    SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """YSTCK4 - ligne d'un retour de materiel chantier (SKU + quantite)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('retour', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = RetourMaterielLigne
        fields = [
            'id', 'retour', 'produit', 'produit_nom', 'designation',
            'quantite', 'stock_applique',
        ]
        read_only_fields = ['stock_applique']


class RetourMaterielSerializer(
    IdInconnu404Mixin,
    ChampsStrictsSansDecimalMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """YSTCK4 - retour de materiel non pose, d'un chantier vers le depot.
    Societe/`created_by` poses COTE SERVEUR ; le statut avance via l'action
    `valider`. Lignes imbriquees en lecture."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('installation',)
    installation_reference = TexteLie(
        source='installation.reference', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    lignes = RetourMaterielLigneSerializer(many=True, read_only=True)

    class Meta:
        model = RetourMateriel
        fields = [
            'id', 'installation', 'installation_reference', 'statut',
            'statut_display', 'note', 'lignes', 'created_by', 'valide_par',
            'valide_le', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'statut', 'created_by', 'valide_par', 'valide_le',
            'date_creation', 'date_modification',
        ]


class RetourLivraisonLigneSerializer(IdInconnu404Mixin, SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """ZSTK8 - ligne d'un retour de livraison (SKU, livre vs retourne)."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('retour', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    class Meta:
        model = RetourLivraisonLigne
        fields = [
            'id', 'retour', 'produit', 'produit_nom', 'designation',
            'quantite_livree', 'quantite_retournee', 'stock_applique',
        ]
        read_only_fields = ['quantite_livree', 'stock_applique']

    def validate(self, attrs):
        instance = self.instance
        qte_livree = attrs.get(
            'quantite_livree',
            getattr(instance, 'quantite_livree', None))
        qte_retournee = attrs.get(
            'quantite_retournee',
            getattr(instance, 'quantite_retournee', 0))
        if qte_livree is not None and qte_retournee > qte_livree:
            raise ConflitEtat(  # ENF11 : la quantité livrée est stockée, pas saisie
                {'quantite_retournee':
                 ['La quantité retournée ne peut pas dépasser la quantité '
                  'livrée.']})
        # ACHT21 — plafond CUMULÉ : livré − les autres retours (brouillon +
        # validés) du même produit sur la livraison.
        if instance is not None and 'quantite_retournee' in attrs:
            from .services import quantite_retournable_livraison
            reliquat = quantite_retournable_livraison(instance)
            if qte_retournee > reliquat:
                raise ConflitEtat({'quantite_retournee': [
                    f'Au plus {reliquat} à retourner (cumul déjà couvert '
                    'par d\'autres retours de cette livraison).']})
        return attrs


class RetourLivraisonSerializer(
    IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """ZSTK8 - retour client genere depuis une Livraison livree. Societe/
    `created_by` poses COTE SERVEUR ; le statut avance via l'action
    `valider`. Lignes imbriquees en lecture, pre-remplies a la generation."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('livraison',)
    livraison_reference = TexteLie(
        source='livraison.reference', read_only=True, default=None, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    lignes = RetourLivraisonLigneSerializer(many=True, read_only=True)

    class Meta:
        model = RetourLivraison
        fields = [
            'id', 'livraison', 'livraison_reference', 'statut',
            'statut_display', 'motif', 'lignes', 'created_by', 'valide_par',
            'valide_le', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'statut', 'created_by', 'valide_par', 'valide_le',
            'date_creation', 'date_modification',
        ]


class CategorieStockageSerializer(ChampsStrictsMixin, serializers.ModelSerializer):
    """ZSTK9 - categorie de stockage (capacite/compatibilite) posable sur un
    BinLocation. Societe posee COTE SERVEUR."""

    class Meta:
        model = CategorieStockage
        fields = [
            'id', 'nom', 'poids_max_kg', 'qte_max', 'melange_autorise',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate_nom(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError(
                'Le nom de la categorie est requis.')
        return value


class RegleRangementSerializer(
    IdInconnu404Mixin,
    ChampsStrictsEntiersMixin,
    SameCompanyFKSerializerMixin,
        serializers.ModelSerializer):
    """ZSTK9 - regle de rangement configurable (produit ou categorie produit
    -> casier cible, par priorite). Societe posee COTE SERVEUR."""
    # ACHT53/ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('bin_cible', 'produit')
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)
    bin_cible_code = TexteLie(
        source='bin_cible.code', read_only=True, default=None, allow_null=True)

    class Meta:
        model = RegleRangement
        fields = [
            'id', 'produit', 'produit_nom', 'categorie_produit', 'bin_cible',
            'bin_cible_code', 'priorite', 'actif',
            'date_creation', 'date_modification',
        ]
        read_only_fields = ['date_creation', 'date_modification']

    def validate(self, attrs):
        produit = attrs.get('produit') if 'produit' in attrs else getattr(
            self.instance, 'produit', None)
        categorie_produit = (
            attrs.get('categorie_produit')
            if 'categorie_produit' in attrs
            else getattr(self.instance, 'categorie_produit', None))
        if produit is None and not (categorie_produit or '').strip():
            raise ConflitEtat({'categorie_produit': ['Indiquez un produit ou une categorie produit.']})
        return attrs


class LotPrelevementSerializer(SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """ZSTK10 - lot de prelevement regroupant plusieurs pick-lists du meme
    depot. Societe/`created_by`/reference poses COTE SERVEUR."""
    # ACHT52 — FK inscriptibles bornées à la société (id étranger/inconnu = 404 ENF11, sans écriture)
    same_company_fields = ('operateur',)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True, default=None, allow_null=True)
    operateur_nom = NomPersonneLu(source='operateur')  # ACHT1503
    pick_list_ids = serializers.PrimaryKeyRelatedField(
        source='pick_lists', many=True, read_only=True)

    class Meta:
        model = LotPrelevement
        fields = [
            'id', 'reference', 'statut', 'statut_display', 'operateur',
            'operateur_nom', 'pick_list_ids',
            'created_by', 'date_creation', 'date_modification',
        ]
        read_only_fields = [
            'reference', 'statut', 'created_by',
            'date_creation', 'date_modification',
        ]


class GpsConsentRecordSerializer(IdInconnu404Mixin, ChampsStrictsSansDecimalMixin, SameCompanyFKSerializerMixin,
                                 serializers.ModelSerializer):
    """XFSM23 — trace de consentement GPS (déjà obtenu). company/technicien/
    recorded_by posés côté serveur ; jamais posée/révoquée par le corps client
    mobile — seule une action responsable/admin dédiée révoque."""
    # ACHT52 — FK inscriptibles bornées à la société (id étranger/inconnu = 404 ENF11, sans écriture)
    same_company_fields = ('technicien',)
    technicien_nom = NomPersonneLu(source='technicien')  # ACHT1503
    is_active = serializers.BooleanField(read_only=True)
    # Revue chantier 26/10/2026 — accusé de réception du technicien (posé par
    # lui seul, `mon-consentement/accepter`) : lecture seule ici.
    is_acknowledged = serializers.BooleanField(read_only=True)
    statut = serializers.CharField(read_only=True)
    # Une seule notice EN VIGUEUR (v2 depuis le 27/10/2026) : liste fermée.
    notice_version = serializers.ChoiceField(choices=['v2'], required=False)

    class Meta:
        model = GpsConsentRecord
        fields = [
            'id', 'technicien', 'technicien_nom', 'consent_ref',
            'consent_recorded_at', 'recorded_by', 'revoked_at',
            'revoked_reason', 'is_active',
            'notice_version', 'recepisse_cndp', 'accepte_le',
            'is_acknowledged', 'statut',
        ]
        read_only_fields = [
            'consent_recorded_at', 'recorded_by', 'revoked_at',
            'revoked_reason', 'accepte_le',
        ]


class PositionTechnicienSerializer(SameCompanyFKSerializerMixin, serializers.ModelSerializer):
    """XFSM23 — position GPS live d'un technicien. company/technicien posés
    côté serveur ; ``distance_site_km``/``hors_perimetre`` sont calculés par
    le service (jamais fournis par le client)."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('intervention',)
    technicien_nom = NomPersonneLu(source='technicien')  # ACHT1503

    class Meta:
        model = PositionTechnicien
        fields = [
            'id', 'technicien', 'technicien_nom', 'intervention', 'lat',
            'lng', 'accuracy_m', 'captured_at', 'distance_site_km',
            'hors_perimetre',
        ]
        read_only_fields = [
            'company', 'technicien', 'captured_at', 'distance_site_km',
            'hors_perimetre',
        ]


class GeofenceAlertSerializer(GeofenceAlertGpsChampsMixin, SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """XFSM23/NTMOB9 — franchissement du rayon attendu du chantier pendant une
    intervention active : ``sortie`` (position hors rayon) ou ``entree``
    (arrivée sur site, NTMOB9). Lecture seule côté API — généré uniquement par
    le service ``enregistrer_position``."""
    # ACHT53 — FK inscriptibles bornées à la société.
    same_company_fields = ('acquittee_par',)
    technicien_nom = NomPersonneLu(source='technicien')  # ACHT1503
    type_franchissement_display = serializers.CharField(
        source='get_type_franchissement_display', read_only=True, default=None, allow_null=True)

    class Meta:
        model = GeofenceAlert
        fields = [
            'id', 'intervention', 'technicien', 'technicien_nom', 'position',
            'distance_site_km', 'rayon_attendu_km', 'created_at', 'captured_at',
            'type_franchissement', 'type_franchissement_display',
            'acquittee', 'acquittee_par', 'acquittee_le', 'suivi_interrompu_depuis_min',
        ]
        read_only_fields = [
            'intervention', 'technicien', 'position', 'distance_site_km',
            'rayon_attendu_km', 'created_at', 'captured_at', 'type_franchissement',
        ]
