import datetime
from datetime import timedelta
from types import SimpleNamespace

from drf_spectacular.utils import extend_schema_field, extend_schema_serializer
from rest_framework import serializers
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from django.db import models
from django.urls import resolve, reverse
from django.utils import timezone
from django.utils.functional import cached_property

from core.champs_stricts import (
    ChaineStricte, ChampsStrictsEntiersMixin, ChampsStrictsMixin,
    ChampsStrictsSansDecimalMixin, IdInconnu404Mixin, ListesStrictesMixin)
from core.conflit_etat import ConflitEtat
from core.jetons import SansJetonMixin
from core.parseurs import sans_nul
from core.mixins import SameCompanyFKSerializerMixin
from core.champs_stricts import TypageStrictMixin
from core.serializers import CompanyScopedRelationsMixin
from core.texte_libre import SansMontantMixin, masque

from apps.stock.permissions import MasqueMontantsAchatMixin
from . import cause_remede
from .regles_vues import refus_appareil_hors_chantier
from .messages_client import TextesClientField  # D1 / D18
from .champs_corps import TexteSansSubstitut, sans_substituts
from .dossier_fabricant import DelaisMarquesField
from .supervision_fiche import SupervisionFicheMixin
from .points_entretien import precedente
from .textes_reserves import valeurs_lues
from .models import (
    Equipement, Ticket, TicketActivity, PieceConsommee,
    SavSlaSettings, MaintenanceChecklistTemplate, MaintenanceChecklistItem,
    TicketChecklistItem, WarrantyClaim, KbArticle, AlarmeOnduleur,
    TicketSatisfaction, CauseDefaillance, RemedeDefaillance,
    EquipementDowntime, ReleveCompteurEquipement, ReponseType,
    CompatibilitePiece, PieceRetiree, PretEquipement, CategorieTicket,
    EquipeMaintenance, CategorieEquipement, TicketActiviteAFaire,
    WorksheetMaintenanceModele, TicketWorksheet, Probleme,
)


# Fenêtre « garantie expirant bientôt » (jours).
EXPIRING_SOON_DAYS = 90


def _suppression_permise(user):
    """``DELETE sav/equipements/<id>/`` laisse-t-elle passer ``user`` ? Les gardes
    de la route elle-même (son ``check_permissions``) ; la vue est lue dans les
    routes. L'état de l'appareil (409, encore référencé) n'est pas jugé."""
    route = resolve(reverse('equipement-detail', args=[1])).func.cls()
    route.action = 'destroy'
    route.request = SimpleNamespace(
        user=user, method='DELETE', data={}, query_params={}, authenticators=())
    try:
        route.check_permissions(route.request)
    except (PermissionDenied, NotAuthenticated):
        return False
    return True


class EquipementSerializer(SupervisionFicheMixin, SansMontantMixin,
                           IdInconnu404Mixin,
                           SameCompanyFKSerializerMixin,
                           serializers.ModelSerializer):
    # api-fuzz-full 27/10 (ENF11) — textes de modèle STRICTS (comme le ticket) :
    # leur motif publié exclut le caractère nul que DRF refuse — un
    # ``numero_serie`` à ``\u0000`` était « conforme » puis refusé 400.
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: ChaineStricte, models.TextField: ChaineStricte}
    # ENF17 — FK inscriptibles bornées à la société : un id d'ailleurs reçoit
    # la réponse d'un id absent (400), à la création comme au PATCH.
    same_company_fields = (
        'categorie', 'client_vente', 'installation', 'produit')
    produit_nom = serializers.CharField(source='produit.nom', read_only=True, allow_null=True)
    produit_marque = serializers.CharField(source='produit.marque', read_only=True, allow_null=True)
    produit_sku = serializers.CharField(source='produit.sku', read_only=True, allow_null=True)
    produit_fournisseur = serializers.IntegerField(
        source='produit.fournisseur_id', read_only=True, allow_null=True)
    installation_reference = serializers.CharField(
        source='installation.reference', read_only=True, allow_null=True)
    client_nom = serializers.SerializerMethodField()
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    garantie_etat = serializers.SerializerMethodField()
    garantie_jours_restants = serializers.SerializerMethodField()
    # L632 — qui/quand : nom du créateur (les dates sont déjà sérialisées).
    created_by_nom = serializers.CharField(
        source='created_by.username', read_only=True, allow_null=True)
    # L629 — référence du ticket SAV qui a remplacé l'appareil (statut remplacé).
    remplace_par_ticket_reference = serializers.CharField(
        source='remplace_par_ticket.reference', read_only=True, allow_null=True)
    # L624 — nombre de tickets SAV ouverts liés à cet équipement.
    nb_tickets_ouverts = serializers.SerializerMethodField()
    # FG90 — nombre de tickets correctifs sur les 12 derniers mois (citron).
    nb_tickets_12m = serializers.SerializerMethodField()
    # XSAV13 — garantie légale de conformité (loi 31-08), calculée.
    date_fin_garantie_legale = serializers.DateField(read_only=True, allow_null=True)
    date_fin_garantie_effective = serializers.DateField(read_only=True, allow_null=True)
    sous_garantie_legale_seule = serializers.BooleanField(read_only=True)
    # ZMFG2 — catégorie de parc (libellé lecture).
    categorie_nom = serializers.CharField(
        source='categorie.nom', read_only=True, allow_null=True)
    # Droit du compte qui lit : faux ⇔ la route de suppression lui répond 403.
    peut_supprimer = serializers.SerializerMethodField()

    class Meta:
        model = Equipement
        exclude = ['search_vector']  # NTPLT32 — index plein-texte, jamais servi
        # company / dates de garantie / created_by posés côté serveur — jamais
        # depuis le corps. Les dates de garantie sont CALCULÉES (read-only).
        read_only_fields = [
            'company', 'created_by', 'equipement_token', 'public_token',
            'date_fin_garantie', 'date_fin_garantie_production',
            'date_creation', 'date_modification',
            'garantie_plancher',  # ACSV55 - pose par le remplacement seul
            # ACSV56 - reserves a retirer_piece / mettre-au-rebut /
            # reactiver-rebut : jamais ecrits par un PATCH generique.
            'remplace_par_ticket', 'mis_au_rebut', 'date_rebut', 'motif_rebut',
            'couverture_decisions', 'garantie_fabricant_debut',  # D3/D17
            'garantie_fabricant_fin', 'garantie_fabricant_source',
        ]
        # L636 — l'unicité (company, numero_serie) est CONDITIONNELLE (séries
        # vides exclues). On désactive le UniqueTogetherValidator auto de DRF
        # (qui rendrait numero_serie obligatoire et casserait une série omise)
        # et on s'appuie sur validate_numero_serie + la contrainte DB.
        validators = []

    _RESERVES_PARC = ('mis_au_rebut', 'date_rebut', 'motif_rebut')

    def validate_statut(self, value):
        """ACSV56 - on n'entre ni ne sort de « Remplacé » par un PATCH :
        seul un nouveau remplacement (retirer_piece) le fait."""
        actuel = getattr(self.instance, 'statut', None)
        if value != actuel and Equipement.Statut.REMPLACE in (value, actuel):
            raise ConflitEtat({'statut': [
                '« Remplacé » ne se choisit pas ici : il se pose tout seul quand '
                "un ticket SAV enregistre le retrait de l'appareil."
                if value == Equipement.Statut.REMPLACE else
                'Un équipement remplacé ne revient au parc que par un '
                'nouveau remplacement.']})
        return value

    def validate(self, attrs):
        """ACSV56 - le rebut ne s'ecrit que par ses actions dediees (400 si
        un PATCH tente de le changer ; la valeur inchangee reste acceptee)."""
        if self.instance is not None:
            for champ in self._RESERVES_PARC:
                if champ not in self.initial_data:
                    continue
                actuel = getattr(self.instance, champ)
                voulu = self.initial_data[champ]
                if champ == 'mis_au_rebut':
                    change = (str(voulu).lower() in ('true', '1')) != bool(actuel)
                else:
                    change = str(voulu or '') != str(actuel or '')
                if change:
                    raise serializers.ValidationError({champ: [
                        'Champ réservé : utilisez mettre-au-rebut / '
                        'reactiver-rebut.']})
        return attrs

    def validate_numero_serie(self, value):
        """L636 — unicité du n° de série par société (les vides sont permis).

        Filet au niveau serializer en plus de la contrainte d'unicité DB
        conditionnelle, pour un message FR clair même si la contrainte est
        absente (collision avec des lignes existantes au déploiement)."""
        serie = (value or '').strip()
        if not serie:
            return value
        request = self.context.get('request')
        company = getattr(getattr(request, 'user', None), 'company', None)
        if company is None:
            return value
        qs = Equipement.objects.filter(
            company=company, numero_serie=serie)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            # ENF11 : doublon = refus d'ÉTAT (409), pas un corps mal formé.
            raise ConflitEtat({'numero_serie': [
                'Ce numéro de série existe déjà dans votre société.']})
        return value

    @cached_property
    def _peut_supprimer(self):
        # Jugé une fois : la liste sert toutes ses lignes avec ce même sérialiseur.
        user = getattr(self.context.get('request'), 'user', None)
        return user is not None and _suppression_permise(user)

    @extend_schema_field(serializers.BooleanField())
    def get_peut_supprimer(self, obj):
        return self._peut_supprimer

    @extend_schema_field(serializers.IntegerField())
    def get_nb_tickets_ouverts(self, obj):
        annote = getattr(obj, 'nb_tickets_ouverts_annote', None)
        if annote is not None:
            return annote  # APRF30 — annoté par la liste.
        return obj.tickets.filter(
            statut__in=Ticket.OPEN_STATUTS, annule=False).count()

    @extend_schema_field(serializers.IntegerField())
    def get_nb_tickets_12m(self, obj):
        """FG90 — compte les tickets correctifs des 12 derniers mois."""
        annote = getattr(obj, 'nb_tickets_12m_annote', None)
        if annote is not None:
            return annote  # APRF30 — annoté par la liste.
        since = timezone.localdate() - timedelta(days=365)
        return obj.tickets.filter(
            type=Ticket.Type.CORRECTIF,
            date_creation__date__gte=since,
        ).count()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_nom(self, obj):
        # XPOS9 — un équipement vendu au comptoir (sans chantier) porte son
        # client directement via `client_vente` ; sinon dérivé du chantier.
        c = getattr(obj.installation, 'client', None) or obj.client_vente
        if not c:
            return None
        return f"{c.nom} {c.prenom or ''}".strip()

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_garantie_jours_restants(self, obj):
        # ASAV44 — calculé sur la garantie EFFECTIVE (légale / constructeur).
        fin = obj.date_fin_garantie_effective
        if not fin:
            return None
        return (fin - timezone.localdate()).days

    @extend_schema_field(serializers.CharField())
    def get_garantie_etat(self, obj):
        """État de garantie : non_renseignee / sous_garantie / expire_bientot /
        hors_garantie. Sert d'indicateur clair côté écran.

        ASAV44 — sur ``date_fin_garantie_effective`` : même garantie que
        ``Ticket.sous_garantie_effectif``."""
        fin = obj.date_fin_garantie_effective
        if not fin:
            return 'non_renseignee'
        jours = (fin - timezone.localdate()).days
        if jours < 0:
            return 'hors_garantie'
        if jours <= EXPIRING_SOON_DAYS:
            return 'expire_bientot'
        return 'sous_garantie'


class TicketActivitySerializer(SansJetonMixin, SansMontantMixin,
                               serializers.ModelSerializer):
    user_nom = serializers.SerializerMethodField()
    # NTSRV5 — libellé FR de l'issue d'appel ('' pour toute autre entrée).
    outcome_label = serializers.SerializerMethodField()

    class Meta:
        model = TicketActivity
        fields = [
            'id', 'kind', 'field', 'field_label', 'old_value', 'new_value',
            'body', 'user_nom', 'created_at',
            # NTSRV5 — trace structurée d'un appel (vide sur toutes les
            # entrées non-appel : comportement inchangé côté UI).
            'outcome', 'outcome_label', 'duree_minutes',
            # NTPRT12 — l'écran INTERNE montre si l'entrée est exposée au
            # client ; la valeur est posée par l'action `noter`, jamais ici.
            'visible_client',
        ]
        read_only_fields = ['outcome', 'duree_minutes', 'visible_client']

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_user_nom(self, obj):
        from .signalement_client import CHAMP_CLIENT
        if obj.field == CHAMP_CLIENT:  # PT-35 — écrit par le client, sans compte
            return 'le client'
        return getattr(obj.user, 'username', None)

    @extend_schema_field(serializers.CharField())
    def get_outcome_label(self, obj):
        return dict(TicketActivity.OUTCOMES).get(obj.outcome, '') or ''

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        if instance.field == 'cout' and masque(self._lecteur()):
            # Pas un texte : la valeur est retirée, même à son auteur.
            donnees['old_value'] = donnees['new_value'] = None
        return donnees


# ── ZSAV3 — Activités planifiées à échéance sur le ticket ────────────────────

class TicketActiviteAFaireSerializer(SansMontantMixin,
                                     SameCompanyFKSerializerMixin,
                                     serializers.ModelSerializer):
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('assigne',)
    # api-fuzz-full 27/10 (ENF11) — textes de modèle STRICTS (comme le ticket) :
    # un ``titre`` à ``\u0000`` était « conforme » puis refusé 400.
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: ChaineStricte, models.TextField: ChaineStricte}
    type_display = serializers.CharField(
        source='get_type_display', read_only=True)
    assigne_nom = serializers.CharField(
        source='assigne.username', read_only=True, allow_null=True)
    en_retard = serializers.BooleanField(read_only=True)

    class Meta:
        model = TicketActiviteAFaire
        fields = [
            'id', 'ticket', 'type', 'type_display', 'titre', 'echeance',
            'assigne', 'assigne_nom', 'fait', 'fait_le', 'en_retard',
            'date_creation',
        ]
        read_only_fields = [
            'id', 'ticket', 'fait', 'fait_le', 'date_creation',
        ]


class PieceRetireeSerializer(SansMontantMixin, SameCompanyFKSerializerMixin,
                             serializers.ModelSerializer):
    """XMFG10 — pièce retirée (lecture). Aucun prix d'achat exposé côté client."""
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('produit',)
    produit_nom = serializers.CharField(
        source='produit.nom', read_only=True, allow_null=True)
    produit_marque = serializers.CharField(
        source='produit.marque', read_only=True, allow_null=True)
    produit_sku = serializers.CharField(
        source='produit.sku', read_only=True, allow_null=True)
    destination_display = serializers.CharField(
        source='get_destination_display', read_only=True)
    # ZMFG8 — typage opérationnel explicite (ajout/retrait/recyclage).
    operation_display = serializers.CharField(
        source='get_operation_display', read_only=True)

    class Meta:
        model = PieceRetiree
        fields = [
            'id', 'produit', 'produit_nom', 'produit_marque', 'produit_sku',
            'quantite', 'numero_serie', 'destination', 'destination_display',
            'operation', 'operation_display',
            'restockee', 'warranty_claim', 'equipement_remplace',
            'date_creation',
        ]
        read_only_fields = [
            'restockee', 'warranty_claim', 'equipement_remplace',
            'date_creation',
        ]


class PretEquipementSerializer(SansMontantMixin, SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """XSAV27 — prêt d'équipement (loaner). Statut/mouvements posés par les
    actions dédiées du service (jamais en écriture directe du corps)."""
    # ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('produit', 'ticket')
    produit_nom = serializers.CharField(
        source='produit.nom', read_only=True, allow_null=True)
    produit_marque = serializers.CharField(
        source='produit.marque', read_only=True, allow_null=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    en_retard = serializers.BooleanField(read_only=True)

    class Meta:
        model = PretEquipement
        fields = [
            'id', 'ticket', 'produit', 'produit_nom', 'produit_marque',
            'numero_serie', 'statut', 'statut_display', 'date_sortie',
            'date_retour_prevue', 'date_retour_reelle', 'stock_sorti',
            'stock_reintegre', 'en_retard', 'date_creation',
        ]
        read_only_fields = [
            'statut', 'date_sortie', 'date_retour_reelle', 'stock_sorti',
            'stock_reintegre', 'date_creation',
        ]


class PieceConsommeeSerializer(SansMontantMixin, SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """N46 — pièce consommée (lecture). Aucun prix d'achat exposé côté client."""
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('produit',)
    produit_nom = serializers.CharField(
        source='produit.nom', read_only=True, allow_null=True)
    produit_marque = serializers.CharField(
        source='produit.marque', read_only=True, allow_null=True)
    produit_sku = serializers.CharField(
        source='produit.sku', read_only=True, allow_null=True)

    class Meta:
        model = PieceConsommee
        fields = [
            'id', 'produit', 'produit_nom', 'produit_marque', 'produit_sku',
            'quantite', 'stock_decremente', 'date_creation',
        ]
        read_only_fields = ['stock_decremente', 'date_creation']


class TicketInterventionSerializer(SansMontantMixin, serializers.Serializer):
    """Vue légère des interventions liées à un ticket (lecture seule)."""
    id = serializers.IntegerField()
    type_intervention = serializers.CharField()
    type_intervention_display = serializers.CharField(
        source='get_type_intervention_display')
    installation_id = serializers.IntegerField()
    # ENF11 (api-fuzz-full) : ces trois colonnes sont nullables (intervention
    # non encore réalisée) — le schéma les annonçait non nulles.
    date_prevue = serializers.DateField(allow_null=True)
    date_realisee = serializers.DateField(allow_null=True)
    compte_rendu = serializers.CharField(allow_null=True)
    technicien_nom = serializers.SerializerMethodField()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_technicien_nom(self, obj):
        return getattr(obj.technicien, 'username', None)


class TicketChecklistItemSerializer(SansMontantMixin, serializers.ModelSerializer):
    """FG82 — Item de checklist sur un ticket (coché/non coché)."""
    coche_par_nom = serializers.CharField(
        source='coche_par.username', read_only=True, allow_null=True)

    class Meta:
        model = TicketChecklistItem
        fields = [
            'id', 'cle', 'libelle', 'ordre', 'coche', 'note',
            'coche_par_nom', 'date_coche',
        ]
        read_only_fields = ['cle', 'libelle', 'ordre', 'coche_par_nom', 'date_coche']


class TicketListSerializer(serializers.ListSerializer):
    """ERR-PERF-SAV-REPORTING-N1 — précharge la couverture de contrat de TOUTE
    la page en requêtes constantes. Les caches APRF31 de ``TicketSerializer``
    sont clés par client (contrat actif) et par (client, date d'ouverture)
    (contrat couvrant) : sur des tickets de clients/dates distincts, chaque
    ligne relisait ``sav_contratmaintenance`` (APRF42 : 13 → 36 → 61
    requêtes à 5/25/50 lignes). Ici : contrats actifs des clients de la page
    (1 requête) + leurs registres (1) + tickets de l'année des contrats
    retenus (1), puis les caches de l'enfant sont remplis avec EXACTEMENT les
    sélections de ``Ticket._contrat_couvrant``,
    ``ContratMaintenance.actif_pour_client``/``valide_pour_client`` et
    ``droits_restants`` — JSON inchangé."""

    def to_representation(self, data):
        lignes = list(data.all() if isinstance(data, models.manager.BaseManager)
                      else data)
        if lignes:
            self._precharger_contrats(lignes)
            self.child._a_renseigner = cause_remede.a_renseigner(lignes)
        return super().to_representation(lignes)

    def _precharger_contrats(self, tickets):
        from django.db.models import Prefetch
        from .models import ContratMaintenance
        enfant = self.child
        clients = {t.client_id for t in tickets if t.client_id}
        if not clients:
            return
        par_client = {}
        for c in (ContratMaintenance.objects
                  .filter(client_id__in=clients, actif=True)
                  .order_by('-date_creation')
                  .prefetch_related(Prefetch(
                      'equipements', queryset=Equipement.objects.only('pk')))):
            par_client.setdefault(c.client_id, []).append(c)
            ids = {e.pk for e in c.equipements.all()}
            enfant._registre_cache.setdefault(c.pk, (bool(ids), ids))

        def premier(cid, test):
            return next((c for c in par_client.get(cid, ()) if test(c)), None)

        def avec_override(c):
            return c.est_actif() and not (
                c.sla_response_days is None and c.sla_resolution_days is None)

        retenus = {}
        for t in tickets:
            if not t.client_id:
                continue
            if t.client_id not in enfant._contrat_actif_cache:
                enfant._contrat_actif_cache[t.client_id] = (
                    premier(t.client_id, avec_override)
                    or premier(t.client_id, lambda c: c.est_actif()))
            ref = t.date_reference_couverture
            cle = (t.client_id, ref)
            if cle not in enfant._contrat_recent_cache:
                enfant._contrat_recent_cache[cle] = premier(
                    t.client_id, lambda c, r=ref: c.est_actif(r))
            contrat = enfant._contrat_recent_cache[cle]
            if contrat is not None:
                retenus.setdefault(contrat.pk, (contrat, set()))[1].add(ref.year)
        self._precharger_droits(retenus.values(), enfant._droits_cache,
                                enfant._registre_cache)

    @staticmethod
    def _precharger_droits(retenus, droits_cache, registre_cache=None):
        """Même lecture que ``droits_restants`` (ASAV122 : la MÊME règle
        ``droits_contrat.lignes_consommatrices`` — tickets que le contrat
        couvre dans l'année, pas avant ``date_debut``), pour tous les contrats
        retenus en UNE requête."""
        from django.db.models import Q
        from .droits_contrat import lignes_consommatrices, tickets_dates
        a_lire = [(c, a) for c, annees in retenus for a in annees
                  if (c.pk, a) not in droits_cache
                  and (c.installation_id or c.client_id)]
        if not a_lire:
            return
        portee = Q()
        for c, _a in a_lire:
            if c.installation_id:
                portee |= Q(company_id=c.company_id,
                            installation_id=c.installation_id)
            else:
                portee |= Q(company_id=c.company_id, client_id=c.client_id)
        annees = {a for _c, a in a_lire}
        lus = list(tickets_dates(
            portee,
            date_ref_couverture__gte=datetime.date(min(annees), 1, 1),
            date_ref_couverture__lte=datetime.date(max(annees), 12, 31)))
        for c, a in a_lire:
            droits_cache[(c.pk, a)] = lignes_consommatrices(
                c, a, lus, registre_cache)


_DESCRIPTION_TICKET_REQUISE = (
    'Décrivez le problème signalé ou la demande du client pour ouvrir le '
    'ticket.')


class DescriptionTicket(ChaineStricte):
    """T4-V1-008 — la description du problème est OBLIGATOIRE pour ouvrir un
    ticket (le bouton du chantier créait un ticket vide, POST 201 description
    null). Un ancien ticket sans description est servi en texte vide : le
    schéma publié n'est pas nullable (``null`` est refusé en écriture)."""

    def __init__(self, **kwargs):
        kwargs.setdefault('error_messages', {
            cle: _DESCRIPTION_TICKET_REQUISE
            for cle in ('required', 'blank', 'null')})
        super().__init__(required=True, allow_blank=False, allow_null=False,
                         **kwargs)

    def get_attribute(self, instance):
        valeur = super().get_attribute(instance)
        return '' if valeur is None else valeur


class TicketSerializer(SansMontantMixin, MasqueMontantsAchatMixin,
                       IdInconnu404Mixin, SameCompanyFKSerializerMixin,
                       serializers.ModelSerializer):
    champs_montants_achat = ('cout',)  # ALEC17 — coût interne : ``prix_achat_voir``
    # Le Technicien complète un texte du bureau dont un montant lui est masqué :
    # ses ajouts sont gardés, le montant reste à sa place.
    champs_ajoutables = ('description', 'instructions')
    description = DescriptionTicket()
    # api-fuzz-full 24/10 — textes de modèle STRICTS (chaîne JSON seulement) :
    # leur motif publié exclut le caractère nul que DRF refuse (400).
    serializer_field_mapping = {
        **serializers.ModelSerializer.serializer_field_mapping,
        models.CharField: ChaineStricte, models.TextField: ChaineStricte}
    # ASEC34 — un id d'une autre société reçoit la réponse d'un id absent
    # (400 « objet inexistant »), à la création comme au PATCH.
    # ENF17 — étendu à toutes les FK inscriptibles (client, chantier,
    # équipement, équipe, taxonomie cause/remède).
    same_company_fields = (
        'technicien_responsable', 'categorie', 'categorie_equipement',
        'cause', 'client', 'equipe', 'equipement', 'installation', 'remede')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    type_display = serializers.CharField(
        source='get_type_display', read_only=True)
    priorite_display = serializers.CharField(
        source='get_priorite_display', read_only=True)
    statut_ordre = serializers.SerializerMethodField()
    client_nom = serializers.SerializerMethodField()
    # VX108 — tap-to-call : numéro du client du ticket (lecture seule).
    client_telephone = serializers.SerializerMethodField()
    installation_reference = serializers.CharField(
        source='installation.reference', read_only=True, allow_null=True)
    equipement_serie = serializers.CharField(
        source='equipement.numero_serie', read_only=True, allow_null=True)
    equipement_produit = serializers.CharField(
        source='equipement.produit.nom', read_only=True, allow_null=True)
    equipement_fin_garantie = serializers.DateField(
        source='equipement.date_fin_garantie', read_only=True, allow_null=True)
    # ASAV44 — fin de garantie EFFECTIVE (max légale / constructeur), celle
    # que ``sous_garantie_effectif`` utilise ; la constructeur reste servie
    # ci-dessus.
    equipement_fin_garantie_effective = serializers.DateField(
        source='equipement.date_fin_garantie_effective', read_only=True, allow_null=True)
    # ASAV39 — l'utilisateur courant suit-il ce ticket ?
    je_suis_abonne = serializers.SerializerMethodField()
    # ASAV43 — transitions que le serveur accepte depuis le statut courant.
    statuts_suivants = serializers.SerializerMethodField()
    # Résolu sans cause ni remède (intervention ou réserve) : ce qui manque pour clôturer.
    a_renseigner = serializers.SerializerMethodField()
    technicien_nom = serializers.SerializerMethodField()
    # Garantie effective : calculée depuis l'équipement lié, sinon manuelle.
    sous_garantie_effectif = serializers.SerializerMethodField()
    sous_garantie_effectif_display = serializers.SerializerMethodField()
    interventions = TicketInterventionSerializer(many=True, read_only=True)
    nb_interventions = serializers.SerializerMethodField()
    # FG81 — SLA : drapeaux calculés en lecture.
    sla_breach = serializers.BooleanField(read_only=True)
    sla_due_at = serializers.DateField(read_only=True, allow_null=True)
    date_premiere_reponse = serializers.DateTimeField(
        read_only=True, allow_null=True)
    # XSAV5 — échéance SLA EFFECTIVE (décalée du temps de pause), et pause.
    sla_due_at_effectif = serializers.SerializerMethodField()
    en_attente_client = serializers.BooleanField(read_only=True)
    attente_depuis = serializers.DateField(read_only=True, allow_null=True)
    jours_pause = serializers.IntegerField(read_only=True)
    # XSAV11 — compteur de réouvertures (côté serveur uniquement).
    reopen_count = serializers.IntegerField(read_only=True)
    # XSAV14 — taxonomie panne / cause / remède (libellés lecture).
    cause_nom = serializers.CharField(
        source='cause.nom', read_only=True, allow_null=True)
    remede_nom = serializers.CharField(
        source='remede.nom', read_only=True, allow_null=True)
    # ZSAV2 — catégorie de ticket configurable (libellé lecture).
    categorie_nom = serializers.CharField(
        source='categorie.libelle', read_only=True, allow_null=True)
    # ZMFG1 — équipe de maintenance assignée (libellé lecture).
    equipe_nom = serializers.CharField(
        source='equipe.nom', read_only=True, allow_null=True)
    # ZMFG7 — catégorie d'équipement d'origine (libellé lecture, routage
    # par alias e-mail).
    categorie_equipement_nom = serializers.CharField(
        source='categorie_equipement.nom', read_only=True, allow_null=True)
    # XCTR2 — couverture de l'équipement lié par le contrat de maintenance
    # ACTIF du client (registre XCTR2). None si aucun contrat/équipement.
    equipement_couvert = serializers.SerializerMethodField()
    # XCTR4 — routage de couverture PROPOSÉ (garantie/contrat/facturable),
    # calculé en lecture — distinct de `couverture` (valeur stockée).
    couverture_proposee = serializers.SerializerMethodField()
    # YSERV12 — canal de résolution PROPOSÉ (sur_site si intervention liée
    # terminée, sinon à_distance), distinct de `canal_resolution` (stocké).
    canal_resolution_propose = serializers.SerializerMethodField()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # YOPSB13 — caches {client_id: ContratMaintenance|None} partagés pour
        # TOUTE la page sérialisée : avec ``many=True``, DRF réutilise UNE
        # seule instance enfant pour chaque ligne, donc un cache d'instance
        # survit d'un ticket à l'autre. Évite une requête ContratMaintenance
        # par ticket (N+1 réel) quand plusieurs tickets d'une liste partagent
        # le même client. DEUX caches distincts : get_equipement_couvert
        # (registre XCTR2 — n'importe quel contrat actif, priorité à celui
        # avec override SLA) et get_couverture_proposee/couverture_calculee
        # (XCTR4 — contrat actif le plus récent, sans condition d'override) —
        # des requêtes différentes, jamais interchangeables.
        self._contrat_actif_cache = {}
        self._contrat_recent_cache = {}
        # APRF31 — registre des équipements et tickets de l'année PAR
        # CONTRAT, lus une fois par page (jamais par ticket).
        self._registre_cache = {}
        self._droits_cache = {}
        self._a_renseigner = None  # {id: champs}, posé par la liste

    def _contrat_actif_pour_client(self, client):
        from .models import ContratMaintenance
        if client is None:
            return None
        if client.id not in self._contrat_actif_cache:
            contrat = ContratMaintenance.actif_pour_client(client)
            if contrat is None:
                contrat = ContratMaintenance.valide_pour_client(client.id)
            self._contrat_actif_cache[client.id] = contrat
        return self._contrat_actif_cache[client.id]

    class Meta:
        model = Ticket
        exclude = ['search_vector']  # NTPLT32 — index plein-texte, jamais servi
        list_serializer_class = TicketListSerializer
        # company / reference / created_by posés côté serveur — jamais du corps.
        read_only_fields = [
            'company', 'reference', 'created_by',
            'date_creation', 'date_modification',
            'sla_breach', 'sla_due_at', 'date_premiere_reponse',
            # ASAV19 — échéance de première réponse, posée par le serveur.
            'sla_reponse_due_at',
            # ASAV21 — échéance horodatée (heures ouvrées), posée par le serveur.
            'sla_echeance_at',
            # FG88 — date_tournee est posée par l'action de planification de
            # tournée (bulk-assign), jamais directement du corps de requête.
            'date_tournee',
            # XSAV5 — la pause se pilote via les actions dédiées, jamais en
            # écriture directe du corps de requête.
            'en_attente_client', 'attente_depuis', 'jours_pause',
            'attente_motif', 'attente_retour_le', 'couverture_decisions', 'gardes_appareil',  # D3/D5/D19
            # XSAV11 — incrémenté côté serveur uniquement (perform_update).
            'reopen_count',
            # YDOCF1 — machine d'états GARDÉE : le statut ne se change plus
            # par un PATCH direct du corps de requête, seulement via les
            # actions guardées `planifier/demarrer/resoudre/cloturer`
            # (+ `annuler`/`reactiver` existants qui restent un DRAPEAU
            # séparé, jamais une valeur de `statut`).
            'statut',
            # AUD529 — champ historique (action d'escalade retirée), jamais
            # écrit depuis le corps d'une requête.
            'reclamation_id_ext',
            # NTSRV1/2/3/5 — le CANAL D'OUVERTURE est posé par le producteur
            # côté serveur (handler e-mail, portail public, webhook WhatsApp,
            # saisie back-office = `manuel`), jamais depuis le corps.
            'canal_ouverture',
            # NTSRV12 — mémoire d'idempotence des paliers d'escalade, écrite
            # par le balayage SLA uniquement.
            'sla_escalade_paliers_notifies',
            # ASEC34 — posés côté serveur uniquement : la récidive et
            # l'exclusion de facturation par la détection XFSM15
            # (``TicketViewSet`` à la création), le coût interne hors du
            # corps d'un PATCH générique.
            'non_facturable', 'est_recidive', 'cout',
            # ASAV14 — posée/vidée par le service de transition uniquement.
            'date_resolution',
            # ACSV54 — pointeurs de facturation / provenance : posés par les
            # services (facturer, creer-devis, récidive), jamais du corps.
            'facture_id_ext', 'devis_id_ext', 'lead_id_ext',
            'intervention_origine_id',
            # ACSV108 — l'annulation passe par la porte gardée (annuler).
            'annule',
        ]
        # client peut être déduit côté serveur d'un équipement lié (ticket
        # ouvert depuis le parc) ; sinon il reste exigé — voir
        # TicketViewSet.perform_create qui rejette un ticket sans client résolu.
        extra_kwargs = {'client': {'required': False}}

    @extend_schema_field(serializers.ListField(
        child=serializers.ChoiceField(choices=['cause', 'remede'])))
    def get_a_renseigner(self, obj):
        lus = self._a_renseigner
        return (cause_remede.a_renseigner([obj]) if lus is None else lus).get(obj.pk, [])

    @extend_schema_field(serializers.IntegerField())
    def get_statut_ordre(self, obj):
        order = list(Ticket.STATUT_ORDER)
        try:
            return order.index(obj.statut)
        except ValueError:
            return len(order)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_nom(self, obj):
        c = obj.client
        if not c:
            return None
        return f"{c.nom} {c.prenom or ''}".strip()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_client_telephone(self, obj):
        # APFS27 — masqué sans ``client_pii_voir`` (``can_view_client_pii``).
        user = getattr(self.context.get('request'), 'user', None)
        c = obj.client
        if not c or not getattr(user, 'can_view_client_pii', True):
            return None
        return c.telephone

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_technicien_nom(self, obj):
        return getattr(obj.technicien_responsable, 'username', None)

    @extend_schema_field(serializers.CharField())
    def get_sous_garantie_effectif(self, obj):
        return obj.sous_garantie_calcule

    @extend_schema_field(serializers.BooleanField())
    def get_je_suis_abonne(self, obj):
        """ASAV39 — vrai si l'utilisateur de la requête est suiveur. La
        liste précharge ``_suivis_de_moi`` (une requête pour toute la page) ;
        hors liste (détail unique), une seule requête."""
        suivis = getattr(obj, '_suivis_de_moi', None)
        if suivis is not None:
            return len(suivis) > 0
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is None or not getattr(user, 'pk', None):
            return False
        return obj.followers.filter(user=user).exists()

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_statuts_suivants(self, obj):
        from . import machine_etats
        return machine_etats.statuts_suivants(obj)

    @extend_schema_field(serializers.CharField())
    def get_sous_garantie_effectif_display(self, obj):
        if obj.garantie_chantier_a_confirmer:  # ASAV117 (D-ASAV-2 a)
            from .couverture import travail_tranche
            if travail_tranche(obj):  # D3 — un responsable a tranché
                return 'Décidé, voir « Qui paie ? »'
            return 'À confirmer (garantie de chantier)'
        return dict(Ticket.SousGarantie.choices).get(
            obj.sous_garantie_calcule, obj.sous_garantie_calcule)

    @extend_schema_field(serializers.IntegerField())
    def get_nb_interventions(self, obj):
        # Reuse the prefetch cache (interventions__technicien on
        # TicketViewSet.queryset) instead of .count(), which would re-query
        # per row and defeat the N+1 fix.
        return len(obj.interventions.all())

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_sla_due_at_effectif(self, obj):
        due = obj.sla_due_at_effectif()
        return due.isoformat() if due else None

    @extend_schema_field(serializers.BooleanField(allow_null=True))
    def get_equipement_couvert(self, obj):
        """XCTR2 — indicateur « couvert / non couvert » calculé sur le ticket :
        None si pas d'équipement lié ou pas de contrat actif du client, sinon
        True/False selon le registre `ContratMaintenance.equipements`.

        N+1 réel corrigé (YOPSB13) : réutilise le cache par client partagé
        avec ``get_couverture_proposee`` au lieu de requêter
        ``ContratMaintenance`` à chaque ticket."""
        if obj.equipement_id is None:
            return None
        contrat = self._contrat_actif_pour_client(obj.client)
        if contrat is None:
            return None
        return contrat.couvre_equipement(
            obj.equipement, cache=self._registre_cache)

    @extend_schema_field(serializers.CharField())
    def get_couverture_proposee(self, obj):
        # N+1 réel corrigé (YOPSB13) : partage le cache ContratMaintenance
        # (contrat actif le plus récent, sans condition d'override SLA — un
        # cache DISTINCT de get_equipement_couvert) par client sur toute la
        # page au lieu d'une requête par ticket.
        return obj.couverture_calculee(
            contrat_cache=self._contrat_recent_cache,
            registre_cache=self._registre_cache,
            droits_cache=self._droits_cache)

    @extend_schema_field(serializers.CharField())
    def get_canal_resolution_propose(self, obj):
        return obj.canal_resolution_propose()

    def validate_technicien_responsable(self, value):
        """Un compte de portail (client, fournisseur, partenaire) n'est jamais
        technicien ; un ticket déjà posé ainsi reste modifiable."""
        avant = getattr(self.instance, 'technicien_responsable_id', None)
        if value is not None and value.pk != avant and value.portee != value.PORTEE_INTERNE:
            raise serializers.ValidationError('Technicien inconnu.')
        return value

    def validate_equipement(self, value):
        """ACSV71 — un équipement retiré (remplacé, rebut) n'ouvre plus de
        NOUVEAU ticket ; un ticket existant garde le sien."""
        if (value is not None and value.est_retire and (
                self.instance is None
                or value.pk != self.instance.equipement_id)):
            raise serializers.ValidationError(
                "Cet équipement n'est plus en service (remplacé ou mis au rebut).")
        return value

    def _palier_responsable(self):
        """ACSV54 - palier Administrateur/Responsable (hors requete : vrai)."""
        from authentication.models import CustomUser
        request = self.context.get('request')
        if request is None:
            return True
        return getattr(request.user, 'menu_tier', None) in (
            CustomUser.ROLE_ADMIN, CustomUser.ROLE_RESPONSABLE)

    def validate_couverture(self, value):
        """ACSV54 - la couverture decide qui paie : changement reserve au
        palier responsable/admin (403 sinon) ; ACSV107 : creation comprise."""
        actuelle = (self.instance.couverture if self.instance is not None
                    else Ticket.Couverture.A_DETERMINER)
        if value != actuelle and not self._palier_responsable():
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied(
                'Seul un responsable ou un administrateur change la couverture.')
        return value

    def validate(self, attrs):
        # ACSV54/ACSV107 - la date d'ouverture (donc la couverture/le SLA)
        # n'est posee/corrigee que par le palier responsable/admin (ASAV15),
        # a la creation comme a la mise a jour (sinon : date du jour).
        if not self._palier_responsable():
            attrs.pop('date_ouverture', None)
        refus = refus_appareil_hors_chantier(self.instance, attrs)
        if refus:
            # Relation entre deux objets, inexprimable au schéma : 409 (ENF11).
            raise ConflitEtat({'equipement': [refus]})
        return super().validate(attrs)

    def update(self, instance, validated_data):
        ancienne = instance.couverture
        instance = super().update(instance, validated_data)
        if instance.couverture != ancienne:
            from . import activity
            activity.log_note(
                instance, getattr(self.context.get('request'), 'user', None),
                f'Couverture : {ancienne} → {instance.couverture}')
        return instance


# ── FG81 — Réglages SLA ────────────────────────────────────────────────────────

# ENF11 — `list` renvoie l'objet unique (singleton société), pas un tableau.
@extend_schema_serializer(many=False)
class SavSlaSettingsSerializer(ChampsStrictsMixin, serializers.ModelSerializer):
    textes_client = TextesClientField(required=False, allow_null=True)
    delais_garantie_marques = DelaisMarquesField(required=False, allow_null=True)

    class Meta:
        model = SavSlaSettings
        fields = [
            'id', 'sla_response_days', 'sla_resolution_days',
            'sla_par_priorite', 'sla_breach_enabled',
            'notifications_client_sav', 'sla_jours_ouvres',
            # NTSRV11 — fenêtre horaire ouvrée (OFF par défaut).
            'horaires_ouvres', 'sla_heures_ouvrees_actif',
            'sla_warning_days', 'escalade_activee', 'affectation_auto_sav',
            'auto_cloture_jours', 'recidive_fenetre_jours',
            # YSERV5 — génération automatique planifiée des visites.
            'generation_auto_visites', 'visites_avance_jours',
            # ZMFG6 — feuilles de maintenance (worksheets).
            'worksheets_maintenance_actifs',
            # NTSRV23 — enquête CSAT détaillée (OFF = formulaire inchangé).
            'csat_detaille_actif',
            'textes_client',  # D1 / D18 — textes des messages au client
            # D4 — délais fabricant par marque (validés ci-dessous).
            'delais_garantie_marques',
            'date_modification',
        ]
        read_only_fields = ['date_modification']
        # CI #997 (api-fuzz) — ces délais en jours alimentent des ``timedelta`` /
        # échéances (SLA, alerte, auto-clôture, fenêtre de récidive, avance des
        # visites) : un entier à 10 chiffres faisait déborder le calcul (500).
        extra_kwargs = {cle: {'max_value': 3650} for cle in (
            'sla_response_days', 'sla_resolution_days', 'sla_warning_days',
            'auto_cloture_jours', 'recidive_fenetre_jours',
            'visites_avance_jours')}


# ── FG82 — Checklist templates ────────────────────────────────────────────────

class MaintenanceChecklistItemSerializer(SansMontantMixin, serializers.ModelSerializer):
    class Meta:
        model = MaintenanceChecklistItem
        fields = ['id', 'cle', 'libelle', 'ordre', 'actif']
        read_only_fields = ['id']


class MaintenanceChecklistTemplateSerializer(SansMontantMixin,
                                             ChampsStrictsMixin,
                                             serializers.ModelSerializer):
    # ENF11 (api-fuzz) — ``nom``/``actif``/``protege`` stricts : un ``0`` pour un
    # booléen (ou un nombre pour le nom) → 400, comme le schéma le déclare.
    items = MaintenanceChecklistItemSerializer(many=True, read_only=True)

    class Meta:
        model = MaintenanceChecklistTemplate
        fields = ['id', 'nom', 'actif', 'protege', 'items']
        read_only_fields = ['id']


# ── FG83 — Réclamation garantie fournisseur ───────────────────────────────────

class WarrantyClaimSerializer(SansMontantMixin, MasqueMontantsAchatMixin,
                              ChampsStrictsEntiersMixin,
                              SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    champs_montants_achat = ('cout_recupere',)  # interne : ``prix_achat_voir``
    # CI #997 api-fuzz (2e passe) : ``cout_recupere`` (chaîne décimale ou vide),
    # ``fournisseur_id_ext`` (entier) et les textes sont STRICTS ; l'écran
    # n'envoie que des textes, des dates et ``Number(fournisseur)``.
    # ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('equipement', 'ticket')
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    resolution_display = serializers.CharField(
        source='get_resolution_display', read_only=True)
    equipement_serie = serializers.CharField(
        source='equipement.numero_serie', read_only=True, allow_null=True)
    equipement_produit = serializers.CharField(
        source='equipement.produit.nom', read_only=True, allow_null=True)
    # ASAV123 — résolution « remplacement » : l'appareil neuf entre au parc.
    serie_neuve = ChaineStricte(
        write_only=True, required=False, allow_blank=True, max_length=120)
    produit_neuf = serializers.IntegerField(
        write_only=True, required=False, allow_null=True)

    def create(self, validated_data):
        validated_data.pop('serie_neuve', None)
        validated_data.pop('produit_neuf', None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        """ASAV123 — ``statut=resolu`` + ``resolution=remplacement`` +
        ``serie_neuve`` : le neuf entre au parc et au registre du contrat par
        ``services.remplacer_equipement`` (même transaction que la
        réclamation ; série déjà au parc => 409, rien écrit)."""
        serie_neuve = (validated_data.pop('serie_neuve', '') or '').strip()
        produit_neuf_id = validated_data.pop('produit_neuf', None)
        if not serie_neuve:
            return super().update(instance, validated_data)
        from django.db import transaction

        from apps.stock.selectors import (
            get_produit_or_raise, produit_does_not_exist,
        )

        from .services import SerieNeuveDejaAuParcError, remplacer_equipement
        statut = validated_data.get('statut', instance.statut)
        resolution = validated_data.get('resolution', instance.resolution)
        if (statut != WarrantyClaim.Statut.RESOLU
                or resolution != WarrantyClaim.Resolution.REMPLACEMENT):
            # api-fuzz (ENF11) — l'état de la réclamation, pas la forme du corps.
            raise ConflitEtat({'serie_neuve': [
                "Réservé à une réclamation résolue par remplacement."]})
        ticket = validated_data.get('ticket', instance.ticket)
        if ticket is None:
            raise ConflitEtat({'serie_neuve': [
                "La réclamation n'est liée à aucun ticket."]})
        request = self.context.get('request')
        produit_neuf = None
        if produit_neuf_id:
            try:
                produit_neuf = get_produit_or_raise(
                    instance.company, produit_neuf_id)
            except (produit_does_not_exist(), ValueError, TypeError):
                raise serializers.ValidationError(
                    {'produit_neuf': ['Produit inconnu.']})
        try:
            with transaction.atomic():
                claim = super().update(instance, validated_data)
                remplacer_equipement(
                    ticket=ticket, ancien=claim.equipement,
                    produit_neuf=produit_neuf, serie_neuve=serie_neuve,
                    date_pose=timezone.localdate(),
                    user=getattr(request, 'user', None))
        except SerieNeuveDejaAuParcError as exc:
            raise ConflitEtat({'serie_neuve': [str(exc)]}) from exc
        return claim

    class Meta:
        model = WarrantyClaim
        fields = '__all__'
        # ASAV37 — les dates d'envoi / de résolution sont posées par le
        # SERVEUR à la transition de statut (jamais lues du corps).
        read_only_fields = [
            'company', 'created_by', 'date_creation', 'date_modification',
            'date_envoi_fournisseur', 'date_resolution',
            'accord_recu_le', 'piece_recue_le', 'relance_le',  # D4
            'ancienne_piece_renvoyee_le', 'pieces_dossier',
        ]


# ── FG87 — Base de connaissances ──────────────────────────────────────────────

class KbArticleSerializer(SansMontantMixin, ChampsStrictsMixin,
                          SameCompanyFKSerializerMixin,
                          serializers.ModelSerializer):
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('produit',)
    # CI #997 api-fuzz : le schéma publiait n'importe quel JSON (null compris)
    # pour ce JSONField non nul → 400 ; il dit maintenant « liste de textes ».
    tags = serializers.ListField(
        child=ChaineStricte(allow_blank=True), required=False)
    produit_nom = serializers.CharField(
        source='produit.nom', read_only=True, allow_null=True)
    created_by_nom = serializers.CharField(
        source='created_by.username', read_only=True, allow_null=True)

    class Meta:
        model = KbArticle
        fields = '__all__'
        read_only_fields = [
            'company', 'created_by', 'date_creation', 'date_modification',
        ]


# ── XSAV10 — Satisfaction (CSAT) ──────────────────────────────────────────────

class TicketSatisfactionSerializer(SansMontantMixin, serializers.ModelSerializer):
    class Meta:
        model = TicketSatisfaction
        # NTSRV23 — `sous_notes` est LECTURE SEULE ici : la saisie se fait sur
        # la page publique (share_token), jamais depuis le back-office.
        fields = ['id', 'ticket', 'note', 'commentaire', 'sous_notes',
                  'date_creation']
        read_only_fields = ['id', 'ticket', 'sous_notes', 'date_creation']


# ── FG280 — Alarmes / défauts onduleur ────────────────────────────────────────

class AlarmeOnduleurSerializer(SansMontantMixin, ChampsStrictsSansDecimalMixin,
                               SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('equipement',)
    gravite_display = serializers.CharField(
        source='get_gravite_display', read_only=True)
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    equipement_serie = serializers.CharField(
        source='equipement.numero_serie', read_only=True, allow_null=True)
    equipement_produit = serializers.CharField(
        source='equipement.produit.nom', read_only=True, allow_null=True)
    ticket_reference = serializers.CharField(
        source='ticket.reference', read_only=True, allow_null=True)
    acquittee_par_nom = serializers.CharField(
        source='acquittee_par.username', read_only=True, allow_null=True)
    # ENF11 (api-fuzz-full) — rendue en UTC (``…Z``) : le fuseau local rendait
    # le décalage historique ``-00:30:20`` des dates anciennes, invalide en
    # RFC 3339 (la réponse violait son propre schéma).
    date_detection = serializers.DateTimeField(
        required=False, allow_null=True,
        default_timezone=datetime.timezone.utc)

    class Meta:
        model = AlarmeOnduleur
        fields = '__all__'
        # Acquittement, escalade, société et créateur sont posés côté serveur —
        # jamais depuis le corps de la requête.
        read_only_fields = [
            'company', 'created_by', 'statut',
            'acquittee_par', 'date_acquittement', 'ticket',
            'date_creation', 'date_modification',
        ]


# ── XSAV14 — Taxonomie panne / cause / remède ─────────────────────────────────

class CauseDefaillanceSerializer(SansMontantMixin, TypageStrictMixin, serializers.ModelSerializer):
    class Meta:
        model = CauseDefaillance
        fields = ['id', 'nom', 'ordre', 'archived']
        read_only_fields = ['id']


class RemedeDefaillanceSerializer(SansMontantMixin, TypageStrictMixin, serializers.ModelSerializer):
    class Meta:
        model = RemedeDefaillance
        fields = ['id', 'nom', 'ordre', 'archived']
        read_only_fields = ['id']


class CategorieTicketSerializer(SansMontantMixin, TypageStrictMixin, serializers.ModelSerializer):
    class Meta:
        model = CategorieTicket
        fields = ['id', 'libelle', 'ordre', 'actif']
        read_only_fields = ['id']


# ── ZMFG1 — Équipes de maintenance ────────────────────────────────────────────

class EquipeMaintenanceSerializer(SansMontantMixin, IdInconnu404Mixin,
                                  CompanyScopedRelationsMixin,
                                  ListesStrictesMixin,
                                  ChampsStrictsSansDecimalMixin,
                                  serializers.ModelSerializer):
    responsable_nom = serializers.CharField(
        source='responsable.username', read_only=True, allow_null=True)
    membres_count = serializers.SerializerMethodField()

    class Meta:
        model = EquipeMaintenance
        fields = [
            'id', 'nom', 'membres', 'membres_count', 'responsable',
            'responsable_nom', 'actif',
            # NTSRV8 — capacité (vide = aucune limite, aucun débordement).
            'capacite_max_tickets_ouverts',
            'date_creation',
        ]
        read_only_fields = ['id', 'date_creation']

    @extend_schema_field(serializers.IntegerField())
    def get_membres_count(self, obj):
        return obj.membres.count()

    def validate_membres(self, value):
        req = self.context.get('request')
        company_id = req.user.company_id if req else None
        for membre in value:
            if company_id and membre.company_id != company_id:
                raise serializers.ValidationError(
                    "Un membre doit appartenir à la même société.")
        return value


# ── ZMFG2 — Catégories d'équipement ───────────────────────────────────────────

class CategorieEquipementSerializer(SansMontantMixin, IdInconnu404Mixin,
                                    ChampsStrictsSansDecimalMixin,
                                    SameCompanyFKSerializerMixin,
                                    serializers.ModelSerializer):
    # ENF17 / APFS62 — équipe et utilisateur responsables bornés à la société
    # (id voisin = id absent).
    same_company_fields = ('equipe_responsable', 'responsable')
    responsable_nom = serializers.CharField(
        source='responsable.username', read_only=True, allow_null=True)
    # Compteur d'équipements par catégorie (smart-button façon Odoo).
    nb_equipements = serializers.SerializerMethodField()
    # ZMFG7 — équipe responsable (libellé lecture).
    equipe_responsable_nom = serializers.CharField(
        source='equipe_responsable.nom', read_only=True, allow_null=True)

    class Meta:
        model = CategorieEquipement
        fields = [
            'id', 'nom', 'responsable', 'responsable_nom', 'commentaire',
            'nb_equipements',
            # ZMFG7 — alias e-mail → routage auto de demande.
            'alias_email', 'equipe_responsable', 'equipe_responsable_nom',
        ]
        read_only_fields = ['id']

    @extend_schema_field(serializers.IntegerField())
    def get_nb_equipements(self, obj):
        annote = getattr(obj, 'nb_equipements_annote', None)
        if annote is not None:
            return annote  # APRF30 — annoté par la liste.
        return obj.equipements.count()


# ── XSAV16 — Journal d'immobilisation (downtime) ──────────────────────────────

class EquipementDowntimeSerializer(SansMontantMixin,
                                   SameCompanyFKSerializerMixin,
                                   serializers.ModelSerializer):
    # ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('equipement', 'ticket')
    ticket_reference = serializers.CharField(
        source='ticket.reference', read_only=True, allow_null=True)
    en_cours = serializers.SerializerMethodField()

    class Meta:
        model = EquipementDowntime
        fields = [
            'id', 'equipement', 'debut', 'fin', 'ticket', 'ticket_reference',
            'motif', 'en_cours', 'date_creation',
        ]
        read_only_fields = [
            'id', 'company', 'created_by', 'date_creation',
        ]

    @extend_schema_field(serializers.BooleanField())
    def get_en_cours(self, obj):
        return obj.fin is None


# ── XSAV17 — Relevés compteur (heures / kWh) ──────────────────────────────────

class ReleveCompteurEquipementSerializer(SameCompanyFKSerializerMixin,
                                         serializers.ModelSerializer):
    # ENF17 — FK inscriptible bornée à la société.
    same_company_fields = ('equipement',)
    # AGR615 — moyenne par jour depuis le relevé précédent du même type
    # (null au premier relevé ; contrat partagé releves_compteur.json).
    moyenne_jour_depuis_precedent = serializers.SerializerMethodField()

    class Meta:
        model = ReleveCompteurEquipement
        fields = ['id', 'equipement', 'type', 'valeur', 'date', 'date_creation',
                  'moyenne_jour_depuis_precedent']
        read_only_fields = ['id', 'company', 'created_by', 'date_creation']

    @extend_schema_field(serializers.FloatField(allow_null=True))
    def get_moyenne_jour_depuis_precedent(self, obj):
        from .selectors import moyenne_jour_depuis_precedent
        return moyenne_jour_depuis_precedent(obj)


# ── XSAV23 — Réponses types (macros) SAV ──────────────────────────────────────

class ReponseTypeSerializer(SansMontantMixin, ChampsStrictsMixin, serializers.ModelSerializer):
    # CI #997 api-fuzz : JSONField publié « n'importe quoi » alors que seule
    # une liste de canaux connus (ou null) est acceptée → schéma exact.
    canaux_autorises = serializers.ListField(
        child=serializers.ChoiceField(choices=ReponseType.CANAUX),
        required=False, allow_null=True)

    class Meta:
        model = ReponseType
        fields = [
            'id', 'titre', 'corps', 'nouveau_statut', 'archived',
            # NTSRV34 — canaux autorisés (vide = tous, comportement d'origine).
            'canaux_autorises',
            'date_creation',
        ]
        read_only_fields = ['id', 'company', 'date_creation']

    def validate_canaux_autorises(self, value):
        """NTSRV34 — refuse un canal inconnu au lieu de l'avaler en silence.

        ``None`` et ``[]`` restent acceptés tels quels : ils veulent dire
        « aucune restriction » (comportement XSAV23 inchangé)."""
        if value in (None, ''):
            return None
        if not isinstance(value, list):
            raise serializers.ValidationError(
                'Attendu : une liste de canaux.')
        inconnus = sorted({c for c in value if c not in ReponseType.CANAUX})
        if inconnus:
            raise serializers.ValidationError(
                f'Canal inconnu : {", ".join(inconnus)}. Valeurs possibles : '
                f'{", ".join(ReponseType.CANAUX)}.')
        # Dédoublonne en conservant l'ordre de saisie.
        vus, sortie = set(), []
        for canal in value:
            if canal not in vus:
                vus.add(canal)
                sortie.append(canal)
        return sortie


# ── XSAV25 — Compatibilité pièces ─────────────────────────────────────────────

class CompatibilitePieceSerializer(SansMontantMixin,
                                   ChampsStrictsSansDecimalMixin,
                                   SameCompanyFKSerializerMixin,
                                   serializers.ModelSerializer):
    # ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('piece', 'produit_equipement', 'remplace_par')
    produit_equipement_nom = serializers.CharField(
        source='produit_equipement.nom', read_only=True, allow_null=True)
    piece_nom = serializers.CharField(
        source='piece.nom', read_only=True, allow_null=True)
    remplace_par_nom = serializers.CharField(
        source='remplace_par.nom', read_only=True, allow_null=True)

    class Meta:
        model = CompatibilitePiece
        fields = [
            'id', 'produit_equipement', 'produit_equipement_nom',
            'piece', 'piece_nom', 'note', 'remplace_par',
            'remplace_par_nom', 'date_creation',
        ]
        read_only_fields = ['id', 'company', 'date_creation']


# ── ZMFG6 — Feuilles de maintenance (worksheets) ─────────────────────────────

class _ChampsSansNul:
    """Corps d'une feuille type nettoyé avant validation. Placé APRÈS
    ``SansMontantMixin``, qui écarte d'abord les champs réservés."""

    def to_internal_value(self, data):
        # ENF11 (api-fuzz-full) : le caractère nul et les substituts isolés,
        # clés comprises, sont refusés par le stockage ``jsonb`` (500).
        if isinstance(data, dict):
            data = sans_substituts(data)
            if 'champs' in data:
                data = {**data, 'champs': sans_nul(data['champs'])}
        return super().to_internal_value(data)


class WorksheetMaintenanceModeleSerializer(SansMontantMixin, _ChampsSansNul,
                                           ChampsStrictsMixin,
                                           serializers.ModelSerializer):
    # CI #997 api-fuzz : JSONField non nul publié « n'importe quoi » (null
    # compris, refusé en 400) → liste de définitions de champs.
    champs = serializers.ListField(
        child=serializers.DictField(), required=False)

    class Meta:
        model = WorksheetMaintenanceModele
        fields = [
            'id', 'nom', 'type_ticket_applicable', 'champs', 'actif',
            'date_creation',
        ]
        read_only_fields = ['id', 'company', 'date_creation']


class TicketWorksheetSerializer(SansMontantMixin, SameCompanyFKSerializerMixin,
                                serializers.ModelSerializer):
    # ENF17 — FK inscriptibles bornées à la société.
    same_company_fields = ('modele', 'ticket')
    modele_nom = serializers.CharField(
        source='modele.nom', read_only=True, allow_null=True)
    champs_requis_manquants = serializers.SerializerMethodField()
    precedente = serializers.SerializerMethodField()

    class Meta:
        model = TicketWorksheet
        fields = [
            'id', 'ticket', 'modele', 'modele_nom', 'valeurs', 'complete',
            'complete_par', 'complete_le', 'champs_requis_manquants',
            'precedente', 'date_creation',
        ]
        read_only_fields = [
            'id', 'company', 'complete', 'complete_par', 'complete_le',
            'date_creation',
        ]

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_champs_requis_manquants(self, obj):
        return obj.champs_requis_manquants()

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_precedente(self, obj):
        return precedente(obj, self._lecteur())

    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        donnees['valeurs'] = valeurs_lues(instance, donnees.get('valeurs'), self._lecteur())
        return donnees


# ── NTSRV16 — Gestion Problème (Problem Management) ─────────────────────────

class ProblemeSerializer(SansMontantMixin, ChampsStrictsMixin, serializers.ModelSerializer):
    """NTSRV16 — un problème + le NOMBRE de tickets rattachés.

    ``reference`` et ``company`` sont posés côté serveur (numérotation
    fondation PRB-) : jamais lus du corps de la requête. Le rattachement des
    tickets passe par les actions explicites ``lier-ticket`` /
    ``delier-ticket``, jamais par une écriture de liste ici — sinon un PATCH
    partiel détacherait silencieusement des incidents.
    """
    statut_display = serializers.CharField(
        source='get_statut_display', read_only=True)
    nb_tickets = serializers.SerializerMethodField()
    anciennete_jours = serializers.SerializerMethodField()
    impact = serializers.SerializerMethodField()

    class Meta:
        model = Probleme
        fields = [
            'id', 'reference', 'titre', 'description', 'statut',
            'statut_display', 'cause_racine', 'created_at', 'updated_at',
            'nb_tickets', 'anciennete_jours', 'impact',
        ]
        read_only_fields = [
            'id', 'reference', 'created_at', 'updated_at', 'statut_display',
            'nb_tickets', 'anciennete_jours', 'impact',
        ]

    def get_nb_tickets(self, obj) -> int:
        """Nombre de tickets rattachés — lit l'annotation de la vue liste
        quand elle est là (zéro requête par ligne), sinon compte."""
        annote = getattr(obj, 'nb_tickets_annote', None)
        if annote is not None:
            return annote
        return obj.incidents.count()

    def get_anciennete_jours(self, obj) -> int:
        if not obj.created_at:
            return 0
        return max(0, (timezone.now() - obj.created_at).days)

    def get_impact(self, obj) -> int:
        """NTSRV16 — score d'impact = nb de tickets × ancienneté (jours).

        Un problème d'un jour avec 10 tickets et un problème de 10 jours avec
        1 ticket ne pèsent pas pareil dans une file d'analyse ; ce score les
        départage. Ancienneté minimale de 1 jour pour qu'un problème tout
        neuf mais massif ne soit pas écrasé à 0."""
        return self.get_nb_tickets(obj) * max(1, self.get_anciennete_jours(obj))

    def validate_titre(self, value):
        if not (value or '').strip():
            raise serializers.ValidationError(
                'Le titre du problème est obligatoire.')
        return value


class DowntimeEntreeSerializer(SansMontantMixin, serializers.Serializer):
    """ENF11 — corps de ``POST equipements/{id}/downtime/`` : validé AVANT
    toute lecture (date ISO8601 mal formée ou id non entier => 400, jamais
    500). Société et auteur restent posés côté serveur."""

    debut = serializers.DateTimeField(required=False, allow_null=True)
    ticket = serializers.IntegerField(
        required=False, allow_null=True, min_value=1, max_value=2147483647)
    motif = TexteSansSubstitut(
        required=False, allow_blank=True, allow_null=True)


def equipement_neuf_resume(equipement):
    """ASAV119 — résumé de l'équipement neuf posé en remplacement (réponse de
    « Retirer une pièce ») ; ``fin_garantie`` = garantie effective ISO (même
    source que ``EquipementSerializer``), ``None`` sans neuf."""
    if equipement is None:
        return None
    fin = equipement.date_fin_garantie_effective
    return {
        'id': equipement.id, 'numero_serie': equipement.numero_serie,
        'statut': equipement.statut, 'installation': equipement.installation_id,
        'client': equipement.client_vente_id,
        'fin_garantie': fin.isoformat() if fin else None,
    }
