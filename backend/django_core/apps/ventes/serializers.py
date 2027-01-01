from django.core.exceptions import ObjectDoesNotExist
from drf_spectacular.utils import extend_schema_field
from django.db.models import DecimalField, Q
from rest_framework import serializers
from rest_framework.fields import SkipField

from core.champs_stricts import (
    ChaineStricte, ChampsStrictsSansDecimalMixin, DecimalSouple,
    DecimalStricte,
    DecimalSoupleMixin, IdInconnu404Mixin, TexteLie,
)
from core.jetons import SansJetonMixin
from core.mixins import SameCompanyFKSerializerMixin, VerrouOptimisteSerializerMixin
from core.parseurs import ListeJSON, ObjetJSON
from core.serializer_mixins import _user_may_see
from core.serializers import (
    ChampsStrictsMixin, CompanyScopedPrimaryKeyRelatedField, request_company_id,
)
from .models import (
    Devis, LigneDevis, BonCommande, DevisActivity, DevisPreset,
    ListePrix, LignePrixListe, RegleListePrix,
    ParametresGammes,  # PVMRQ
    PlanCommission,  # WIR281/XSAL6
)
import logging

logger = logging.getLogger(__name__)


def _fallback_taux_tva(company, designation):
    """DC4 / ARC23 — taux de TVA de repli d'une ligne sans taux ni produit taxé.

    Une ligne PANNEAU retombe sur le défaut société panneaux
    (CompanyProfile.tva_panneaux, 10 %) ; toute autre ligne sur le taux standard.
    `Produit.tva` reste prioritaire côté appelant (DC7) : ce repli ne s'applique
    QUE lorsqu'il n'existe ni taux explicite ni produit portant un taux, donc le
    comportement reste identique tant que les produits portent leur taux (cas
    nominal après seed_catalogue).

    ARC23 — pour une ligne STANDARD, le knob éditable en Paramètres
    (`CompanyProfile.tva_standard`, réglé par l'utilisateur) est PRIORITAIRE :
    on le lit d'abord. D-APAR-1 (APAR44) : le profil est
    l'UNIQUE source du taux par défaut — le référentiel `parametres.TauxTVA` ne
    porte plus de défaut — puis la constante historique (20). Ainsi un tenant
    qui met « TVA standard » à 14 % voit 14 % sur ses lignes de repli. Un tenant
    qui n'a jamais touché le champ garde sa valeur par défaut (20 %), inchangée.
    Un taux déjà figé sur un document existant n'est JAMAIS réécrit (règle #4).
    """
    from apps.ventes.utils.company_settings import tva_standard, tva_panneaux
    from core.product_roles import est_prestation
    d = (designation or '').lower()
    if 'panneau' in d and not est_prestation(d):  # lot 90, C8
        return tva_panneaux(company)
    # Knob éditable (Paramètres) d'abord — l'édition de l'utilisateur prime.
    standard = tva_standard(company)
    if standard is not None:
        return standard
    # Repli ultime : constante historique (jamais atteint tant que le profil
    # rend un Decimal). D-APAR-1 : le référentiel TauxTVA ne porte plus de défaut.
    from decimal import Decimal
    return Decimal('20')


class _ProduitSocieteOuCatalogueGlobalField(CompanyScopedPrimaryKeyRelatedField):
    """ASEC22 — ``stock.Produit`` borné à la société de la requête OU au
    catalogue GLOBAL (``company IS NULL``).

    PV15 — le catalogue global est quotable : c'est la portée exacte que le
    jumeau ``domain/lignes.py`` (``replace-lines``) et ``services._pick_product``
    retiennent. Le borné strict de ``CompanyScopedPrimaryKeyRelatedField``
    refuserait ces produits sur une simple modification de ligne. Le produit
    d'une AUTRE société reste refusé comme un id absent (« objet inexistant »,
    aucun oracle d'existence inter-sociétés — ACAL298)."""

    def get_queryset(self):
        queryset = serializers.PrimaryKeyRelatedField.get_queryset(self)
        if queryset is None:
            return queryset
        # Lecteurs aval (constat 6) — la fiche jointe : la création d'une ligne
        # seule range le rôle qu'elle prouve, sans requête de plus par ligne.
        queryset = queryset.select_related('fiche_technique')
        company_id = request_company_id(self.context)
        if company_id is None:
            return queryset
        return queryset.filter(
            Q(company_id=company_id) | Q(company__isnull=True))


def _borne_saisie(valeur, champ, garde):
    """ATOT21 — une borne d'argent de la garde unique (`domain/bornes`
    `pourcentage_saisi` / `montant_saisi`) appliquée au niveau du
    sérialiseur : un 400 NOMMÉ en français, jamais l'IntegrityError d'une
    contrainte CHECK (500) ni son texte SQL."""
    if valeur is None:
        return valeur
    from .domain.bornes import montant_saisi, pourcentage_saisi
    if garde == 'pourcentage':
        nombre, erreur = pourcentage_saisi({champ: valeur}, champ, None)
    else:
        nombre, erreur = montant_saisi(valeur, champ)
    if erreur:
        raise serializers.ValidationError(erreur[champ])
    return nombre


#: ATOT21 — le message DRF « Ensure that there are no more than 2 decimal
#: places » remplacé par la règle française de la garde unique.
MSG_DEUX_DECIMALES = 'au plus 2 décimales.'


def _messages_decimaux(fields, noms):
    for nom in noms:
        champ = fields.get(nom)
        if champ is not None and hasattr(champ, 'error_messages'):
            champ.error_messages['max_decimal_places'] = MSG_DEUX_DECIMALES


class _PrixLigneNonVide(DecimalStricte):
    """ENF11 nocturne — le prix d'une ligne est ABSENT (``null``, section ou
    note) ou un décimal-chaîne : ``""`` n'est PAS un « non renseigné »
    (le motif publié de ``prix_unitaire`` l'exclut) → 400 nommant le champ,
    plus de prix effacé en silence."""

    def validate_empty_values(self, data):
        return serializers.Field.validate_empty_values(self, data)


class _ProduitTva(serializers.DecimalField):
    """CI #997 fuzz (24/10, « Response violates schema » sur ``PATCH
    devis-lignes/{id}/``) — DRF SAUTE un champ lu via ``source='produit.tva'``
    dont le ``produit`` est vide dès que le sérialiseur est ``partial`` (PATCH) :
    la clé ``produit_tva`` disparaissait de la réponse d'une section / note alors
    que le schéma la déclare obligatoire. Ici elle est rendue ``null``, comme sur
    un GET (même correctif que ``core.champs_stricts.TexteLie``)."""

    def get_attribute(self, instance):
        try:
            return super().get_attribute(instance)
        except SkipField:
            return None


class LigneDevisSerializer(IdInconnu404Mixin, ChampsStrictsMixin,
                           SameCompanyFKSerializerMixin,
                           serializers.ModelSerializer):
    """La ligne d'un devis, telle que l'écran la lit et l'écrit.

    ASEC22 (C-ASEC-005 site b) — ``produit`` et ``lot`` sont BORNÉS à la
    société de la requête : l'id d'une autre société (ou un id absent) donne
    400 sur le champ, sans écriture. ``produit`` admet en plus le catalogue
    global (``_ProduitSocieteOuCatalogueGlobalField``, parité avec le jumeau
    ``domain/lignes.py``). ENF17 — ``devis`` est borné de même (le devis d'une
    autre société = id absent, plus « Devis inconnu. ») ; la vue garde la
    portée équipe (``_check_tenant``, ADEV41).

    QJR59 / décision fondateur D12 — ``quantite_manuelle`` et ``prix_manuel``
    voyagent des DEUX côtés (``fields = '__all__'``) : une quantité ou un prix
    TAPÉS par le commercial sont des ENTRÉES commerciales PERSISTANTES, elles
    doivent revenir dans la lecture pour que l'écran les repose à
    l'enregistrement (sans quoi le premier rafraîchissement tarifaire ou la
    première resynchro les écraserait). Elles ne portent AUCUNE valeur : ce
    sont des marqueurs — le prix et la quantité restent, eux, dans leurs
    propres colonnes.
    """

    total_ht = serializers.DecimalField(max_digits=22, decimal_places=2, read_only=True)  # (10,2)x(10,2)
    # TVA-LIGNE (06/10/2026) — le taux de la FICHE produit (DC7, 10 %
    # panneaux PV), en lecture seule, ou null. L'écran le lit pour une ligne
    # historique sans taux au lieu de lui poser le taux du devis (20 %).
    # Seul ``tva`` est lu sur le produit — jamais ``prix_achat``.
    produit_tva = _ProduitTva(
        source='produit.tva', max_digits=5, decimal_places=2,
        read_only=True, allow_null=True, default=None)

    # AGNR56 — le NOM du produit lié (lecture seule ; jamais ``prix_achat``) :
    # l'écran compte les panneaux d'un devis rouvert sans catalogue chargé.
    produit_nom = TexteLie(
        source='produit.nom', read_only=True, default=None, allow_null=True)

    # R2 (fondateur 28/10/2026) — groupe CLIENT de la ligne, calculé du
    # ``role_ci`` du PRODUIT (une seule source : ``moteur_ci.composition``) :
    # 'tableau_ci' (Tableau de protection AC/DC) | 'supervision_ci'
    # (Supervision & comptage — R3, fondateur 28/10/2026) | 'installation_ci'
    # (Installation clé en main) | null. L'écran regroupe à l'AFFICHAGE sous un
    # en-tête de section ; rien n'est fusionné en base. Lecture seule.
    groupe_client = serializers.SerializerMethodField()

    same_company_fields = ('devis', 'produit', 'lot')
    #: Sous-ensemble de ``same_company_fields`` qui admet aussi le catalogue
    #: global (``company IS NULL``) — PV15.
    champs_catalogue_global = ('produit',)

    class Meta:
        model = LigneDevis
        fields = '__all__'

    @extend_schema_field(serializers.ChoiceField(
        choices=['tableau_ci', 'supervision_ci', 'installation_ci'],
        allow_null=True))
    def get_groupe_client(self, obj):
        from .moteur_ci.composition import groupe_client_du_role
        from .quote_engine.ci.installation import MODES_CI
        # Hors commercial / industriel le PDF ne regroupe rien : l'écran non
        # plus (un produit à ``role_ci`` sur un devis résidentiel reste nu).
        devis = getattr(obj, 'devis', None)
        mode = str(getattr(devis, 'mode_installation', '') or '').strip().lower()
        if mode not in MODES_CI:
            return None
        produit = getattr(obj, 'produit', None)
        return groupe_client_du_role(getattr(produit, 'role_ci', None))

    def get_fields(self):
        fields = super().get_fields()
        for nom in self.champs_catalogue_global:
            champ = fields.get(nom)
            # Seul un champ DÉJÀ borné par ``same_company_fields`` est élargi
            # au catalogue global : retirer le nom de ``same_company_fields``
            # retire la borne entière (garde du test ASEC22).
            if type(champ) is CompanyScopedPrimaryKeyRelatedField:
                champ.__class__ = _ProduitSocieteOuCatalogueGlobalField
        prix = fields.get('prix_unitaire')
        if type(prix) is DecimalStricte:
            prix.__class__ = _PrixLigneNonVide
        _messages_decimaux(fields, ('quantite', 'prix_unitaire', 'remise'))
        return fields

    # ATOT21 — bornes d'argent de la ligne : 400 nommé, jamais 500.
    def validate_remise(self, value):
        return _borne_saisie(value, 'remise', 'pourcentage')

    def validate_quantite(self, value):
        return _borne_saisie(value, 'quantite', 'montant')

    def validate_prix_unitaire(self, value):
        return _borne_saisie(value, 'prix_unitaire', 'montant')

    def validate(self, attrs):
        """XSAL14 — cohérence produit vs section/note.

        • Ligne PRODUIT (défaut) : un produit est requis (comportement
          historique — une LigneDevis produit référence un Produit du stock).
        • Ligne SECTION/NOTE : intertitre/texte sans prix — on NEUTRALISE tout
          produit/prix/quantité éventuellement fournis (jamais comptée dans les
          totaux). Une désignation (le libellé de la section / le texte de la
          note) reste requise.

        CI #997 fuzz — sur une MODIFICATION, un refus qui ne vient que de la
        ligne EXISTANTE (intitulé, produit ou base légale absents du corps et
        vides en base) est un refus d'ÉTAT : 409 ``ConflitEtat``, même corps
        par champ ; le corps lui-même reste jugé en 400."""
        instance = getattr(self, 'instance', None)

        def _refus(champ, message, corps=None):
            if instance is not None and not any(
                    c in attrs for c in (corps or (champ,))):
                from core.conflit_etat import ConflitEtat
                raise ConflitEtat({champ: message})
            raise serializers.ValidationError({champ: message})

        type_ligne = attrs.get(
            'type_ligne',
            getattr(instance, 'type_ligne', LigneDevis.TypeLigne.PRODUIT))
        if type_ligne in (LigneDevis.TypeLigne.SECTION,
                          LigneDevis.TypeLigne.NOTE):
            attrs['produit'] = None
            attrs['quantite'] = None
            attrs['prix_unitaire'] = None
            attrs['taux_tva'] = None
            if not (attrs.get('designation')
                    or getattr(instance, 'designation', '')):
                _refus('designation', 'Un intitulé est requis pour une ligne '
                                      'de section ou de note.')
        else:
            if attrs.get('produit') is None \
                    and getattr(instance, 'produit_id', None) is None:
                _refus('produit',
                       'Une ligne produit doit référencer un produit.')
            # AGR217 (contrat AGR200) — une ligne enregistrée à 0 % porte sa
            # base légale (création comme modification). Aucun taux changé.
            # ENF51 : en modification le refus vient du corps seulement quand
            # le corps porte le TAUX (règle publiée ``_REGLES_LIGNE_DEVIS``) ;
            # une base vidée sur une ligne déjà à 0 % = refus d'état, 409.
            taux = attrs.get('taux_tva', getattr(instance, 'taux_tva', None))
            base = attrs.get('tva_base_legale',
                             getattr(instance, 'tva_base_legale', ''))
            if taux is not None and taux == 0 and not (base or '').strip():
                _refus('tva_base_legale',
                       'Une base légale est obligatoire pour un taux de TVA '
                       'de 0 %.', corps=('taux_tva',))
            self._poser_marqueurs_saisie(attrs, instance)
        return attrs

    #: ADEV23 — (champ saisi, marqueur D12 qu'il pose).
    _MARQUEURS_SAISIE = (('prix_unitaire', 'prix_manuel'),
                         ('quantite', 'quantite_manuelle'))

    def _poser_marqueurs_saisie(self, attrs, instance):
        """ADEV23 (C-ADEV-030) — un prix (resp. une quantité) TAPÉ via
        ``/devis-lignes/`` est une entrée commerciale souveraine : il pose
        ``prix_manuel`` (resp. ``quantite_manuelle``), exactement comme
        l'écrivain de domaine (``creer_ligne`` / ``remplacer_lignes``), pour
        que la re-tarification des forfaits ne le remette pas au barème.

        Un corps qui fixe EXPLICITEMENT le marqueur garde son choix ; en
        modification, seule une valeur qui CHANGE est une saisie (renvoyer la
        valeur courante ne fige rien)."""
        brut = getattr(self, 'initial_data', None)
        if not hasattr(brut, 'keys'):
            return
        for champ, marqueur in self._MARQUEURS_SAISIE:
            if champ not in brut or marqueur in brut:
                continue
            if champ not in attrs or attrs[champ] is None:
                continue
            if instance is not None and getattr(instance, champ) == attrs[champ]:
                continue
            attrs[marqueur] = True

    def create(self, validated_data):
        # XSAL14 — une ligne section/note n'a pas de produit : pas de copie de
        # taux (le champ est neutralisé par validate). On saute alors la logique
        # de repli TVA (réservée aux lignes produit).
        if validated_data.get('type_ligne', LigneDevis.TypeLigne.PRODUIT) \
                != LigneDevis.TypeLigne.PRODUIT:
            return super(LigneDevisSerializer, self).create(validated_data)
        # Réforme TVA 2024–2026 : toute NOUVELLE ligne porte son propre taux,
        # copié du produit (10 % panneaux PV, 20 % le reste) quand il n'est pas
        # fourni. Repli sur le taux STANDARD éditable de la société (défaut 20 %
        # → comportement identique). Lignes historiques (NULL) inchangées.
        if validated_data.get('taux_tva') is None:
            produit = validated_data.get('produit')
            produit_tva = getattr(produit, 'tva', None)
            if produit_tva is not None:
                validated_data['taux_tva'] = produit_tva
            else:
                company = getattr(validated_data.get('devis'), 'company', None)
                validated_data['taux_tva'] = _fallback_taux_tva(
                    company, validated_data.get('designation'))
        # Lecteurs aval (constat 6) — une ligne produit créée seule range LE
        # rôle de l'écrivain unique (rôle déclaré, fiche jointe, mots-clés),
        # celui du générateur ; un rôle du corps n'est jamais recalculé. Un
        # devis envoyé avant ``COUPURE_CLASSE_PAR_ROLE`` garde l'écriture
        # d'hier : aucun rôle rangé (NULL, les mots-clés décident).
        if 'role_devis' not in validated_data:
            from .domain.lignes import _role_a_la_creation
            from .domain.regles_calcul import classe_par_role_ouverte
            devis = validated_data.get('devis')
            if classe_par_role_ouverte(devis):
                validated_data['role_devis'] = _role_a_la_creation(validated_data, devis)
        return super().create(validated_data)


class EcheancierTrancheSerializer(serializers.Serializer):
    """QJR21 — contrat de saisie d'UNE tranche d'échéancier (``Devis.echeancier``).

    Sérialiseur DÉDIÉ : le champ est un JSONField, donc rien ne validait sa
    forme. ``pct_or_montant`` porte désormais son unité :

      * ``unite`` (ou ``type``) = « pct » → pourcentage, ≤ 100 ;
      * ``unite`` (ou ``type``) = « montant » → montant TTC en dirhams ;
      * rien de déclaré → pourcentage, mais SEULEMENT jusqu'à 100 (au-delà la
        valeur est ambiguë et refusée — c'est le correctif QJR21).

    ``type`` garde sa signification historique de NATURE de la tranche
    ('acompte' / 'intermediaire' / 'solde') : seule une valeur d'unité y est
    lue comme une déclaration d'unité.
    """
    # CI #997 (4) — textes STRICTS (forme publiée : chaîne sans nul, null) ;
    # la forme entière est jugée par ``utils.echeancier.forme_tranche_ecriture``.
    libelle = ChaineStricte(
        required=False, allow_blank=True, allow_null=True,
        trim_whitespace=False)
    type = ChaineStricte(
        required=False, allow_blank=True, allow_null=True,
        trim_whitespace=False)
    unite = ChaineStricte(
        required=False, allow_blank=True, allow_null=True,
        trim_whitespace=False)
    # JSONField (et non FloatField) : la valeur brute doit atteindre
    # ``normaliser_tranche``, seule source de la règle ET des messages FR.
    # CI #997 (4) — null atteint aussi ``forme_tranche_ecriture`` (message
    # « tranche vide » nommant la tranche, jamais un 500).
    pct_or_montant = serializers.JSONField(required=False, allow_null=True)
    # AGR219 (contrat AGR200) — date prévue FACULTATIVE (ISO AAAA-MM-JJ,
    # null = non prévue). JSONField : la valeur brute atteint
    # ``normaliser_tranche``, seule source de la règle ET du message FR
    # nommant ``echeancier[i].date_prevue``.
    date_prevue = serializers.JSONField(required=False, allow_null=True)
    # CIQ212 / CIQ213 (contrat ``devis_replace_lines_entete.json``) — jalon,
    # délai de règlement DÉCLARÉ, semaines indicatives et payeur, FACULTATIFS.
    # JSONField : la valeur brute atteint ``normaliser_tranche``, seule source
    # de la règle ET du message FR nommant ``echeancier[i].<champ>``.
    jalon = serializers.JSONField(required=False, allow_null=True)
    delai_reglement_jours = serializers.JSONField(
        required=False, allow_null=True)
    semaines_indicatives = serializers.JSONField(
        required=False, allow_null=True)
    payeur = serializers.JSONField(required=False, allow_null=True)

    def validate(self, attrs):
        from .utils.echeancier import (
            EcheancierIncoherent, EcheancierInvalide, forme_tranche_ecriture,
            normaliser_tranche)
        index = self.context.get('index', 0)
        try:
            forme_tranche_ecriture(self.initial_data, index)
            normaliser_tranche(dict(attrs), index)
        except EcheancierIncoherent:
            pass  # CI #997 (4) — règle inter-clés : 409, jugée par le mixin
        except EcheancierInvalide as exc:
            raise serializers.ValidationError(str(exc))
        return attrs


class EcheancierValidationMixin:
    """QJR21 — refuse un échéancier hors forme (400) ou incohérent (409).

    Monté sur les DEUX sérialiseurs Devis (lecture et écriture) : le champ
    ``echeancier`` est un JSONField accepté tel quel depuis le corps de la
    requête, une saisie en dirhams y passait donc sans aucun contrôle.

    CI #997 (4) (api-fuzz ``PUT devis``, ``echeancier: [{}]``) — une tranche
    hors de la forme PUBLIÉE (``utils.echeancier.schema_echeancier`` :
    ``pct_or_montant`` obligatoire…) reste un 400 ; des tranches bien formées
    dont l'ENSEMBLE viole une règle que le schéma ne sait pas dire (somme ≠
    100 %, valeur > 100 selon l'unité déclarée — ``EcheancierIncoherent``)
    répondent 409 ``ConflitEtat`` sous ``echeancier``, même message, et
    seulement quand tout le reste du corps est valide (``validate``).
    """

    def validate(self, attrs):
        attrs = super().validate(attrs)
        incoherence = getattr(self, '_echeancier_incoherent', None)
        if (not incoherence and attrs.get('echeancier')
                and getattr(self, 'instance', None) is not None
                and not self.context.get('ttc_apres_lignes')):
            # AGNR50 — LA règle d'AGNR49 au TTC du devis (dernière = reste en
            # MAD dès qu'une tranche est en MAD ; dépassement ⇒ 409).
            from .domain.modifiabilite import echeancier_au_reste
            from .utils.echeancier import EcheancierIncoherent
            from .utils.options import option_totaux
            try:
                attrs['echeancier'] = echeancier_au_reste(
                    attrs['echeancier'], option_totaux(self.instance)['ttc'])
            except EcheancierIncoherent as exc:
                incoherence = str(exc)
        if incoherence:
            from core.conflit_etat import ConflitEtat
            raise ConflitEtat({'echeancier': [incoherence]})
        return attrs

    def validate_echeancier(self, value):
        self._echeancier_incoherent = None
        if value is None or value == '' or value == []:
            return value
        if not isinstance(value, list):
            raise serializers.ValidationError(
                "L'échéancier doit être une liste de tranches "
                "[{libelle, type, pct_or_montant}].")
        for index, entree in enumerate(value):
            if not isinstance(entree, dict):
                raise serializers.ValidationError(
                    f"Tranche n°{index + 1} : chaque tranche doit être un "
                    "objet {libelle, type, pct_or_montant}.")
            tranche = EcheancierTrancheSerializer(
                data=entree, context={'index': index})
            if not tranche.is_valid():
                # Message PLAT sous la clé « echeancier » : l'écran affiche la
                # phrase telle quelle, sans dépiler un non_field_errors imbriqué.
                raise serializers.ValidationError(
                    [str(m) if cle == 'non_field_errors'
                     else f"Tranche n°{index + 1} : « {cle} » : {m}"
                     for cle, msgs in tranche.errors.items()
                     for m in (msgs if isinstance(msgs, (list, tuple))
                               else [msgs])])
        # AGNR12 — somme d'un échéancier tout en % = 100 %, aucune tranche
        # vide (LA règle de ``utils.echeancier.valider_echeancier``) ;
        # CI #997 (4) — incohérence d'ensemble : 409 posé par ``validate``.
        from .utils.echeancier import (
            EcheancierIncoherent, EcheancierInvalide, valider_echeancier)
        try:
            valider_echeancier(value)
        except EcheancierIncoherent as exc:
            self._echeancier_incoherent = str(exc)
        except EcheancierInvalide as exc:
            raise serializers.ValidationError(str(exc))
        return value


class TiersPayeurValidationMixin:
    """CIQ213 — ``tiers_payeur`` (organisme financeur) : APFS62, borné à la
    société par ``same_company_fields`` (id voisin = id absent)."""

    # ── CIQ214 — retenue, pénalités, caution : SEULEMENT à la demande du
    # client (D-CIQ-14), jamais de valeur par défaut ; formes normalisées
    # (enregistrer → rouvrir → enregistrer sans toucher = entête identique).
    # CI #997 (2) — forme publiée ET validation : ``domain/conditions_ci``.

    def validate_retenue_garantie(self, value):
        from .domain.conditions_ci import retenue
        return retenue(value)

    def validate_penalites_retard_livraison(self, value):
        from .domain.conditions_ci import penalites
        return penalites(value)

    def validate_caution(self, value):
        from .domain.conditions_ci import caution
        return caution(value)


def _peut_voir_marge(request):
    """ADVS9 — la marge interne : responsable ET ``marge_voir`` (repli légacy
    de ``_user_may_see``), en lecture comme dans la réponse d'écriture."""
    user = getattr(request, 'user', None)
    return bool(getattr(user, 'is_responsable', False)
                and _user_may_see(user, 'marge_voir'))


class DevisSerializer(SameCompanyFKSerializerMixin, TiersPayeurValidationMixin,
                      EcheancierValidationMixin, serializers.ModelSerializer):
    # ENF17 — client / lead / entité / approbateur d'une AUTRE société = id
    # absent (400 « objet inexistant »).
    same_company_fields = ('client', 'lead', 'entite', 'remise_approuvee_par',
                           'tiers_payeur')
    lignes = LigneDevisSerializer(many=True, read_only=True)
    total_ht = serializers.DecimalField(max_digits=22, decimal_places=2, read_only=True)  # (10,2)x(10,2)
    total_tva = serializers.DecimalField(max_digits=22, decimal_places=2, read_only=True)  # (10,2)x(10,2)
    total_ttc = serializers.DecimalField(max_digits=22, decimal_places=2, read_only=True)  # (10,2)x(10,2)
    # Total d'AFFICHAGE canonique : pour un devis à deux options, le total de
    # l'option 1 (remise incluse) — jamais la somme des deux options.
    #
    # QJR401 / DR1 (02/09/2026) — APRÈS SIGNATURE, C'EST LE TOTAL DE L'OPTION
    # SIGNÉE. Le correctif est ENTIÈREMENT à la source (``builder`` :
    # ``display_total`` lit désormais ``Devis.option_acceptee``) : ce champ,
    # le Kanban, le « CA signé » du tableau de bord, la page publique des
    # gammes et la salle de vente publique en héritent SANS être touchés —
    # ils lisent tous ``display_totals``.
    total_affiche = serializers.SerializerMethodField()
    nb_options = serializers.SerializerMethodField()
    client_nom = serializers.CharField(source='client.nom', read_only=True)
    # Adresse de la fiche client, pour préremplir « Envoyer par email ».
    client_email = serializers.CharField(
        source='client.email', read_only=True, allow_null=True, default=None)
    lead_nom = serializers.SerializerMethodField()
    # VX98 — auteur de la dernière modification (puce de fraîcheur). Lecture seule.
    updated_by_nom = serializers.CharField(
        source='updated_by.username', read_only=True, allow_null=True, default=None)
    # Contexte « quote-aware » du lead lié (profil énergétique) — lecture seule,
    # pour un aperçu au survol dans la liste des devis. None si pas de lead.
    lead_facture_hiver = serializers.SerializerMethodField()
    lead_type_installation = serializers.SerializerMethodField()
    # PUB53 — liens retour Devis → annonce d'origine : id d'attribution ADSENG1
    # du lead lié (même champ que crm.LeadSerializer, lu ici via la relation
    # `lead` déjà déclarée en string-FK 'crm.Lead' — même motif que
    # get_lead_facture_hiver/get_lead_type_installation juste au-dessus, jamais
    # un import de apps.crm.models). None si pas de lead ou lead non-Meta.
    lead_meta_ad_id = serializers.SerializerMethodField()
    # DC11 / QJR106 — LE CANAL DE LA BANNIÈRE « valeurs du lead modifiées
    # depuis ». Le devis porte une ESTAMPILLE de provenance
    # (``etude_params['provenance']``, posée par ``pipeline.appliquer``) ; ce
    # champ rend la liste des champs du lead qui ONT BOUGÉ depuis cette
    # capture, telle que ``apps.crm`` la calcule — jamais une comparaison
    # réinventée ici. Liste VIDE = rien n'a bougé ; ``None`` = pas d'estampille
    # (ou rendu en liste, voir ci-dessous), donc rien à dire.
    lead_valeurs_modifiees = serializers.SerializerMethodField()

    @extend_schema_field(serializers.ListField(
        child=serializers.CharField(), allow_null=True))
    def get_lead_valeurs_modifiees(self, obj):
        # NTCPQ21 — MÊME MOTIF que ``configuration`` : la détection coûte une
        # lecture du lead PAR DEVIS. Elle n'a de sens que sur le DÉTAIL (c'est
        # le GET que l'écran générateur fait en rouvrant un brouillon avec
        # ``?edit=``) ; en LISTE (``self.parent`` est le ListSerializer) on ne
        # la calcule pas, pour ne pas transformer une page de devis en N+1.
        if self.parent is not None:
            return None
        stamp = (obj.etude_params or {}).get('provenance')
        if not isinstance(stamp, dict):
            return None
        from apps.crm.selectors import lead_values_changed_since
        return lead_values_changed_since(stamp, company=obj.company)

    # CAL189 — LE CALEPINAGE DÉCRIT-IL ENCORE CE QUE LE DEVIS VEND ?
    # ``layout_stale`` n'existait que dans la charge utile PUBLIQUE de la
    # proposition : l'écran ERP ne pouvait pas le dire au commercial. Les deux
    # clés viennent du MÊME calcul que la page publique
    # (``selectors.peremption_layout_devis``), jamais d'une seconde règle.
    layout_stale = serializers.SerializerMethodField()
    layout_nb_panneaux = serializers.SerializerMethodField()

    @extend_schema_field(serializers.BooleanField(allow_null=True))
    def get_layout_stale(self, obj):
        return self._peremption_layout(obj)['layout_stale']

    @extend_schema_field(serializers.IntegerField(allow_null=True))
    def get_layout_nb_panneaux(self, obj):
        return self._peremption_layout(obj)['layout_nb_panneaux']

    # CAL28/CAL40 — LE CALEPINAGE QUI PILOTE CE DEVIS. Le sélecteur existait
    # (``selectors.calepinage_du_devis``) mais AUCUN sérialiseur ne le
    # publiait : le bloc ``BlocCalepinageDevis`` (CAL40) restait invisible,
    # faute de la clé ``calepinage`` qu'il lit sur la fiche devis. Lecture
    # seule, jamais écrite : la donnée appartient à ``apps.calepinage``.
    #
    # DÉTAIL seulement, même discipline que ``layout_stale`` juste au-dessus :
    # le sélecteur exécute une requête PAR devis, ce qui ferait de la liste un
    # N+1. En liste la clé vaut ``null`` = « non calculé ici », jamais « pas de
    # calepinage ».
    calepinage = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_calepinage(self, obj):
        if self.parent is not None:
            return None
        from .horaire.etude_du_rendu import productions_du_rendu
        from .selectors import calepinage_du_devis
        return calepinage_du_devis(obj, productions=productions_du_rendu(
            obj, self._display(obj), getattr(obj, '_display_data_cache', None)))

    def _peremption_layout(self, obj):
        """DÉTAIL seulement : en LISTE, les deux clés valent ``null``.

        Le calcul lit les LIGNES du devis — une par une, par devis. Le faire
        en liste transformerait une page de devis en N+1. ``null`` y veut dire
        « non calculé ici », jamais « à jour » : c'est la même discipline que
        ``lead_valeurs_modifiees`` juste au-dessus.
        """
        if self.parent is not None:
            return {'layout_stale': None, 'layout_nb_panneaux': None}
        if not hasattr(obj, '_peremption_layout_cache'):
            from .selectors import peremption_layout_devis
            obj._peremption_layout_cache = peremption_layout_devis(obj)
        return obj._peremption_layout_cache

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lead_facture_hiver(self, obj):
        return str(obj.lead.facture_hiver) if obj.lead_id and \
            obj.lead.facture_hiver is not None else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lead_meta_ad_id(self, obj):
        return obj.lead.meta_ad_id if obj.lead_id and \
            obj.lead.meta_ad_id else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lead_type_installation(self, obj):
        if not obj.lead_id:
            return None
        return obj.lead.get_type_installation_display() \
            if obj.lead.type_installation else None

    def _display(self, obj):
        if not hasattr(obj, '_display_totals_cache'):
            from .quote_engine.builder import display_totals
            # APRF5 — UN seul passage moteur par ligne : le ``data`` est
            # mémoïsé pour la carte A/B (``get_comparaison_options``), et une
            # page de LISTE (``self.parent``) sert ses lignes depuis le
            # préchargement du viewset (APRF3/APRF4).
            # ACAL2085 — en LISTE, le productible posé d'une ligne conçue se
            # lit sur la production servie seule (mêmes valeurs que le
            # résultat complet, sans sa publication électrique) ; le DÉTAIL
            # garde le résultat complet.
            import contextlib
            from .horaire.productible_pose import productible_de_liste
            from .quote_engine.etude_chiffrage import liste_sans_roi
            donnees = {}
            # ACAL2085 — les devis de la page (déjà chargés) : leurs
            # calepinages lus en une requête, jamais relus un à un.
            page = getattr(self.parent, 'instance', None)
            page = list(page) if isinstance(
                self.parent, serializers.ListSerializer) and page is not None else [obj]
            # ACAL2085 (option a) — en LISTE, ``comparaison_options.roi`` vaut ``None`` :
            # ni productible ni pose relus (``liste_sans_roi``).
            with (productible_de_liste(page, obj.company)
                  if self.parent is not None else contextlib.nullcontext()), \
                    (liste_sans_roi() if self.parent is not None else contextlib.nullcontext()):
                obj._display_totals_cache = display_totals(
                    obj, lignes_prechargees=self.parent is not None,
                    donnees=donnees)
            obj._display_data_cache = donnees or None
        return obj._display_totals_cache

    @extend_schema_field(serializers.FloatField())
    def get_total_affiche(self, obj):
        return self._display(obj)['total']

    @extend_schema_field(serializers.IntegerField())
    def get_nb_options(self, obj):
        return self._display(obj)['nb_options']

    option_recommandee = serializers.SerializerMethodField()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_option_recommandee(self, obj):
        """MAJEUR1i/1j — l'option que le DOCUMENT de ce devis à deux options recommande (celle du moteur de rendu, déjà
        lue pour le total affiché) ; ``None`` à une seule option ou sans rendu."""
        deux = self._display(obj)['nb_options'] == 2
        return (getattr(obj, '_display_data_cache', None) or {}).get('recommended') if deux else None

    # Solde du devis : total TTC, montant facturé, payé, restant + avancement
    # de l'échéancier. Calculé par l'unique helper apps.ventes.utils.echeancier.
    solde = serializers.SerializerMethodField()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_lead_nom(self, obj):
        if not obj.lead_id:
            return None
        return f"{obj.lead.nom} {obj.lead.prenom or ''}".strip()

    @extend_schema_field(serializers.DictField(child=serializers.CharField()))
    def get_solde(self, obj):
        return self._lot_vente(obj, 'solde')

    # VNT68 — l'état de la vente (contrat ``vente_etat.json``), liste ET
    # détail : ``solde`` et ``vente`` d'UNE page sont calculés ensemble, en
    # lot (``etat_vente_map`` sous ``ventes_prechargees``) — le nombre de
    # requêtes ne grandit pas avec le nombre de devis.
    vente = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField())
    def get_vente(self, obj):
        return self._lot_vente(obj, 'vente')

    def _lot_vente(self, obj, cle):
        """``solde`` / ``vente`` de ``obj``, calculés pour toute la page au
        premier appel ; chaque valeur est lue UNE fois (un second rendu du
        même devis recalcule : jamais un état d'avant une écriture)."""
        lots = self.context.setdefault('_lot_vente', {})
        if cle not in lots.get(obj.pk, {}):
            from .vente_facturation import etat_vente_map
            page = getattr(self.parent, 'instance', None)
            rows = list(page) if isinstance(
                self.parent, serializers.ListSerializer) and page is not None else []
            rows = rows if obj.pk is not None and obj in rows else [obj]
            request = self.context.get('request')
            soldes = {}
            ventes = etat_vente_map(rows, getattr(request, 'user', None),
                                    soldes=soldes)
            for d in rows:
                lots[d.pk] = {'vente': ventes[d.pk], 'solde': soldes[d.pk]}
        entree = lots[obj.pk]
        valeur = entree.pop(cle)
        if not entree:
            del lots[obj.pk]
        return valeur

    # Expiration calculée À LA VOLÉE (T7) — jamais persistée, ne touche pas le
    # lead. `is_expired` = en attente + date de validité dépassée.
    is_expired = serializers.SerializerMethodField()
    date_expiration = serializers.SerializerMethodField()

    # Référence de la version qui remplace ce devis (T10) — pour le lien
    # « remplacé par » dans l'UI.
    superseded_by_ref = serializers.SerializerMethodField()
    # Référence du devis parent (version précédente) — pour reconstituer la
    # chaîne de révisions dans l'UI (panneau historique des versions).
    version_parent_ref = serializers.SerializerMethodField()
    # WIR225 — ce devis EST-IL la RACINE d'un groupe de variantes ? Les trois
    # champs ci-dessus ne décrivent que le côté ENFANT (`version > 1`,
    # `version_parent_ref`, `superseded_by_ref`) : sur la racine ils sont tous
    # vides, si bien que l'écran n'avait AUCUN moyen de savoir qu'un groupe
    # existe — son entrée « Voir les versions » disparaissait au premier
    # rechargement. `DevisViewSet.get_queryset` annote `a_variantes_annote`
    # (un seul `Exists` pour toute la page) ; le repli ci-dessous ne sert
    # qu'aux appels hors liste (une requête, sur un objet unique).
    a_variantes = serializers.SerializerMethodField()

    # QJR516 (contrat QJR500 ``devis_modifiabilite.json``) — l'écran LIT la
    # règle au lieu de la redériver : un seul prédicat
    # (``domain/modifiabilite.verdict``), servi ici.
    modifiable = serializers.SerializerMethodField()
    raison_non_modifiable = serializers.SerializerMethodField()
    revision_possible = serializers.SerializerMethodField()
    gel_par_statut = serializers.SerializerMethodField()  # APOD38

    @staticmethod
    def _verdict_modifiabilite(obj):
        from .domain.modifiabilite import verdict
        return verdict(obj)

    def get_modifiable(self, obj) -> bool:
        return self._verdict_modifiabilite(obj)['modifiable']

    def get_raison_non_modifiable(self, obj) -> str:
        return self._verdict_modifiabilite(obj)['raison_non_modifiable']

    def get_revision_possible(self, obj) -> bool:
        return self._verdict_modifiabilite(obj)['revision_possible']

    def get_gel_par_statut(self, obj) -> bool:
        # D3 (relecture lot 5) — jamais sur un devis signé électroniquement :
        # l'écran n'ouvre pas au Directeur un éditeur que le serveur refuse.
        from .domain.modifiabilite import ENTETE, gel_du_geste
        return gel_du_geste(obj, ENTETE)

    # Lecteurs aval (suite 4, contrat ``devis_classe_par_role.json``) — l'écran lit la coupure.
    classe_par_role = serializers.SerializerMethodField()

    def get_classe_par_role(self, obj) -> bool:
        from .domain.regles_calcul import classe_par_role_ouverte
        return classe_par_role_ouverte(obj)

    # R28-2 — la V2 dit pourquoi sa production diffère du devis révisé (angle rangé de chacun).
    ecart_inclinaison_revision = serializers.SerializerMethodField()

    def get_ecart_inclinaison_revision(self, obj) -> str:
        from .domain.inclinaison_residentielle import phrase_ecart_revision
        return phrase_ecart_revision(obj)

    # Lot 69 — INTERNE : la production de ce brouillon est estimée sur une autre ville que la sienne.
    alerte_ville_production = serializers.SerializerMethodField()

    def get_alerte_ville_production(self, obj) -> dict | None:
        from .domain.ville_production import alerte_ville_production
        return alerte_ville_production(obj)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_superseded_by_ref(self, obj):
        return obj.superseded_by.reference if obj.superseded_by_id else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_version_parent_ref(self, obj):
        return obj.version_parent.reference if obj.version_parent_id else None

    def get_a_variantes(self, obj) -> bool:
        annote = getattr(obj, 'a_variantes_annote', None)
        if annote is not None:
            return bool(annote)
        return obj.versions_enfants.filter(is_active=True).exists()

    @extend_schema_field(serializers.BooleanField())
    def get_is_expired(self, obj):
        from .utils.expiry import is_expired
        return is_expired(obj)

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_date_expiration(self, obj):
        from .utils.expiry import date_expiration
        d = date_expiration(obj)
        return d.isoformat() if d else None

    # Chantier lié (s'il existe) — pour le lien devis ↔ chantier dans l'UI.
    chantier = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_chantier(self, obj):
        # N+1 réel corrigé (YOPSB13) : ``installation_for_devis`` exécute une
        # requête PAR devis (Installation.objects.filter(devis=devis).first())
        # — flagrant sur la liste. ``DevisViewSet.queryset`` précharge
        # désormais la relation inverse ``installations`` (FK
        # Installation.devis, related_name='installations' — string-FK
        # cross-app, jamais d'import de apps.installations.models ici) ; on
        # réutilise ce cache prefetch au lieu de rappeler le sélecteur, qui
        # reste la voie d'accès pour un usage hors liste (fiche détail unique).
        installations = getattr(obj, '_prefetched_objects_cache', {}).get(
            'installations')
        if installations is not None:
            inst = installations[0] if installations else None
        else:
            from apps.installations.selectors import installation_for_devis
            inst = installation_for_devis(obj)
        if inst is None:
            return None
        return {'id': inst.id, 'reference': inst.reference,
                'statut': inst.statut}

    # U5 — Factures générées depuis ce devis (échéancier : acompte/tranches),
    # lecture seule. Permet d'afficher des chips cliquables vers la facture dans
    # la liste/le détail. Bornées à la société par le devis lui-même (un Facture
    # partage toujours la company de son devis). Aucun nouveau chemin d'écriture.
    factures_liees = serializers.SerializerMethodField()
    # U5/U8 — Bon de commande lié (OneToOne) : référence + statut, et un drapeau
    # d'incohérence (U8) quand le devis est « accepté » mais que son BC est
    # annulé — ou qu'aucun BC n'existe. Lecture seule, dérivé de la relation
    # existante ; ne change aucun statut.
    bon_commande_etat = serializers.SerializerMethodField()

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_factures_liees(self, obj):
        # related_name='factures' depuis Facture.devis (FK). Triées par référence
        # pour un rendu stable. Référence + statut (+ libellé du statut) suffisent
        # pour une chip cliquable ; aucun montant client-sensible ajouté ici.
        # YOPSB13 — ``.order_by()`` sur le manager cloné IGNORE le cache
        # prefetch ('factures' préchargé par DevisViewSet) et ré-exécute une
        # requête par ligne (N+1). On trie en Python la liste déjà en cache.
        return [
            {
                'id': f.id,
                'reference': f.reference,
                'statut': f.statut,
                'statut_display': f.get_statut_display(),
                'type_facture': f.type_facture,
            }
            for f in sorted(obj.factures.all(), key=lambda f: f.reference)
        ]

    @extend_schema_field(serializers.DictField())
    def get_bon_commande_etat(self, obj):
        # Reverse OneToOne : l'accès lève RelatedObjectDoesNotExist quand aucun
        # BC n'existe — on le rattrape pour renvoyer un état « absent » propre.
        try:
            bc = obj.bon_commande
        except BonCommande.DoesNotExist:
            bc = None
        # U8 — un devis accepté DOIT normalement avoir un BC actif. On signale
        # l'incohérence quand le BC est annulé OU absent sur un devis accepté.
        is_accepte = obj.statut == 'accepte'
        if bc is None:
            return {
                'exists': False,
                'reference': None,
                'statut': None,
                'statut_display': None,
                'mismatch': is_accepte,
            }
        bc_annule = bc.statut == BonCommande.Statut.ANNULE
        return {
            'exists': True,
            'id': bc.id,
            'reference': bc.reference,
            'statut': bc.statut,
            'statut_display': bc.get_statut_display(),
            'mismatch': is_accepte and bc_annule,
        }

    # FG48 — comparaison deux options (Sans batterie / Avec batterie).
    # Données déjà calculées par build_quote_data ; on les expose ici pour
    # que le frontend puisse afficher la carte de comparaison A vs B avec ROI.
    # Vaut None pour un devis mono-option (pas de deuxième option).
    comparaison_options = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_comparaison_options(self, obj):
        """Retourne {sans, avec, roi, nb_options} si nb_options=2, sinon None.

        FG48 — expose les totaux des deux options (sans/avec batterie) et le
        ROI pour la carte de comparaison interactive dans DevisGenerator/detail.
        Données calculées par build_quote_data (même source que le PDF) — aucun
        nouveau calcul. ACAL2085 (option a) — en LISTE (``self.parent``), ``roi``
        vaut ``None`` : « non calculé ici », comme ``layout_stale`` ; le détail le sert.
        """
        d = self._display(obj)
        if d.get('nb_options', 1) != 2:
            return None
        try:
            # APRF5 — le ``data`` du passage moteur de ``_display`` (mêmes
            # totaux au centime) ; un second passage seulement s'il manque.
            data = getattr(obj, '_display_data_cache', None)
            if not data:
                from .quote_engine.builder import build_quote_data
                data = build_quote_data(obj, {'pdf_mode': 'onepage'})
            from .horaire.etude_du_rendu import retirer_economies_perimees
            data = data if self.parent is not None else retirer_economies_perimees(obj, dict(data))  # L93F-18
            # ERR-QAC-MULTIVILLA-TOTAL-XN — ×N villas : la comparaison montre
            # les totaux ×N, ceux du total affiché et facturé.
            multi = data.get('totaux_multi') or {}
            ts = multi.get('sans') or data.get('totaux_sans') or {}
            ta = multi.get('avec') or data.get('totaux_avec') or {}
            return {
                'nb_options': 2,
                'sans': {
                    'ttc': ts.get('ttc'),
                    'ht_net': ts.get('ht_net'),
                    'remise': ts.get('remise'),
                },
                'avec': {
                    'ttc': ta.get('ttc'),
                    'ht_net': ta.get('ht_net'),
                    'remise': ta.get('remise'),
                },
                'roi': None if self.parent is not None else {
                    'prod_kwh': data.get('prod_kwh'),
                    # ERR-QAH-FIG-EDITION-ETUDE-LIVE-VS-DOCUMENT — champs PV
                    # divergents : ``prod_kwh`` est celle de l'option AVEC ;
                    # la production de CHAQUE option, déjà chiffrée par le
                    # moteur, est servie à côté (aucun calcul ici).
                    'prod_kwh_sans': data.get('prod_kwh_sans'),
                    'prod_kwh_avec': data.get('prod_kwh_avec'),
                    'panneaux_divergents': bool(data.get('panneaux_divergents')),
                    'eco_s_ann': data.get('eco_s_ann'),
                    'eco_a_ann': data.get('eco_a_ann'),
                    'roi_s': data.get('roi_s'),
                    'roi_a': data.get('roi_a'),
                },
            }
        except Exception:
            # PVAB — moteur en échec mais deux options déclarées : les totaux
            # « A / B » viennent du repli léger déjà calculé par display_totals
            # (chaîne canonique, mêmes prédicats). Le ROI, lui, exige le moteur
            # → None, jamais un chiffre approximé.
            logger.warning("serializers.DevisSerializer.get_comparaison_options "
                           ": erreur ignorée (mode dégradé)", exc_info=True)
            repli = d.get('comparaison_repli')
            if not repli:
                return None

            def _f(valeur):
                return float(valeur) if valeur is not None else None

            return {
                'nb_options': 2,
                'sans': {'ttc': _f(repli['sans'].get('ttc')),
                         'ht_net': _f(repli['sans'].get('ht')),
                         'remise': _f(repli['sans'].get('remise'))},
                'avec': {'ttc': _f(repli['avec'].get('ttc')),
                         'ht_net': _f(repli['avec'].get('ht')),
                         'remise': _f(repli['avec'].get('remise'))},
                'roi': None if self.parent is not None else {
                    'prod_kwh': None, 'eco_s_ann': None,
                    'eco_a_ann': None, 'roi_s': None, 'roi_a': None},
            }

    # QJ22 — État de signature électronique (loi 53-05). Lecture seule.
    # ``est_signe`` : True si un DevisSignature immuable existe pour ce devis.
    # ``signature_info`` : dict minimal (signataire_nom, signed_at, has_pdf) —
    # jamais d'IP ni d'user_agent dans l'API interne (données personnelles) ;
    # jamais de prix_achat/marge.
    est_signe = serializers.SerializerMethodField()
    signature_info = serializers.SerializerMethodField()

    @extend_schema_field(serializers.BooleanField())
    def get_est_signe(self, obj):
        """True si un DevisSignature (loi 53-05) existe pour ce devis."""
        try:
            return obj.signature is not None
        except ObjectDoesNotExist:  # devis non signé : le cas normal, sans trace
            return False
        except Exception:
            logger.warning("serializers.DevisSerializer.get_est_signe : erreur ignorée (mode dégradé)", exc_info=True)
            return False

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_signature_info(self, obj):
        """Informations minimales de signature (sans données personnelles)."""
        try:
            sig = obj.signature
        except ObjectDoesNotExist:  # devis non signé : le cas normal, sans trace
            return None
        except Exception:
            logger.warning("serializers.DevisSerializer.get_signature_info "
                           ": erreur ignorée (mode dégradé)", exc_info=True)
            return None
        if sig is None:
            return None
        from .domain.pdf_signe import etat_pdf_signe
        return {
            'signataire_nom': sig.signataire_nom,
            'signed_at': sig.signed_at.isoformat() if sig.signed_at else None,
            'has_pdf': bool(sig.signed_pdf_key),
            # Signature du CLIENT (lien public, portail, avenant) et non une
            # acceptation saisie par l'équipe : consentement ET trace du
            # navigateur (la saisie au bureau n'en passe jamais, y compris
            # avant ADVS19 où elle posait les drapeaux de consentement).
            'signee_par_client': bool(
                (sig.consentement_explicite or sig.consent_esign)
                and (sig.ip_address or sig.user_agent)),
            # ERR-ACCEPTATION-PDF-SIGNE-SYNCHRONE — rendu hors requête :
            # « pret » / « en_preparation » / « refuse » / « absent ».
            'pdf_signe': etat_pdf_signe(sig),
            # ADEV96 — le certificat : sceau du contenu signé (v3 : étude C&I
            # comprise) et SHA-256 des octets du PDF signé remis.
            'empreinte_contenu': sig.content_hash or '',
            'empreinte_pdf': sig.signed_pdf_sha256 or '',
        }

    # QJ1 — Statistiques de consultation du lien public (lecture seule).
    # Agrégat sur tous les ShareLinks du devis (on prend le lien le plus récent
    # encore valide, ou le dernier tout court). Aucun prix d'achat/marge exposé.
    nombre_vues = serializers.SerializerMethodField()
    derniere_consultation = serializers.SerializerMethodField()
    deja_consulte = serializers.SerializerMethodField()

    def _active_share_link(self, obj):
        """Renvoie le ShareLink le plus récent lié à ce devis (valide en premier).

        YOPSB13 — réutilise le cache prefetch de DevisViewSet.queryset
        ('share_links') au lieu de ``obj.share_links.filter(...)`` : un
        ``.filter()`` sur un related manager ne réutilise JAMAIS le cache
        prefetch (il ré-exécute une requête, et ``.first()``/``.exists()``
        en ré-exécutent chacun une autre) — appelé 4× par ligne
        (nombre_vues/derniere_consultation/deja_consulte/engagement) c'était
        un N+1. Résultat mémoïsé sur l'instance pour ne calculer qu'une fois."""
        if hasattr(obj, '_active_share_link_cache'):
            return obj._active_share_link_cache
        from django.utils import timezone as tz
        cached = getattr(obj, '_prefetched_objects_cache', {}).get('share_links')
        if cached is not None:
            links = [lk for lk in cached if lk.devis_id == obj.id]
        else:
            links = list(obj.share_links.filter(devis=obj))
        links.sort(key=lambda lk: (lk.expires_at, lk.created_at), reverse=True)
        now = tz.now()
        valid = [lk for lk in links if lk.expires_at > now]
        result = valid[0] if valid else (links[0] if links else None)
        obj._active_share_link_cache = result
        return result

    @extend_schema_field(serializers.IntegerField())
    def get_nombre_vues(self, obj):
        link = self._active_share_link(obj)
        return link.view_count if link else 0

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_derniere_consultation(self, obj):
        link = self._active_share_link(obj)
        if link and link.last_viewed_at:
            return link.last_viewed_at.isoformat()
        return None

    @extend_schema_field(serializers.BooleanField())
    def get_deja_consulte(self, obj):
        link = self._active_share_link(obj)
        return bool(link and link.first_viewed_at is not None)

    # XSAL16 — résumé d'engagement par section (« a passé 2 min sur le prix,
    # n'a pas ouvert l'étude »). Vide sans beacon — comportement QJ1 inchangé.
    engagement = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField())
    def get_engagement(self, obj):
        link = self._active_share_link(obj)
        return link.engagement_summary if link else {}

    # QX23be / ADVS9 — marge interne figée, exposée UNIQUEMENT au porteur de
    # ``marge_voir`` (jamais dans un PDF ni une sortie client — prix_achat
    # rule). Les autres reçoivent toujours None ; ``fields='__all__'`` inclut
    # le champ modèle, cette méthode le NEUTRALISE (``_peut_voir_marge``).
    marge_snapshot = serializers.SerializerMethodField()

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_marge_snapshot(self, obj):
        if _peut_voir_marge(self.context.get('request')):
            val = obj.marge_snapshot
            return str(val) if val is not None else None
        return None

    def to_representation(self, instance):
        """QX23be / RULE #4 — the ``marge_snapshot`` KEY itself must never reach
        a client-facing / context-less path (a structural prix_achat/marge
        guard flags the mere presence of the key, not just its value). We keep
        the key ONLY when the serializer runs for an AUTHENTICATED internal
        user (commercial → None, responsable → valeur) ; any anonymous /
        context-less / public-token rendering drops the key entirely."""
        data = super().to_representation(instance)
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        is_auth = bool(user is not None and getattr(user, 'is_authenticated', False))
        if not is_auth:
            data.pop('marge_snapshot', None)
        # APRF6 (C-APRF-003) — la conception électrique (~55 % des octets
        # d'une ligne) n'est lue par AUCUN écran de liste : absente de la
        # représentation LISTE, servie identique au détail.
        if self.parent is not None:
            data.pop('electrical_design', None)
        return data

    class Meta:
        model = Devis
        # NTPLT32 — index plein-texte, jamais servi ; ADEV143 — le pointeur vers
        # la conception d'origine est interne (aucun contrat du devis ne le porte).
        exclude = ['search_vector', 'conception_source',
                   # ADEV162 — cache rangé de la synthèse, jamais servi.
                   'total_affiche_range', 'total_affiche_empreinte']
        # SCA47 — prix_par_kwc est DÉRIVÉ et gelé côté serveur (write-once au
        # save) : lecture seule sur l'API interne générateur/BI, JAMAIS accepté
        # du corps de requête (même régime interne que prix_achat, qui n'est
        # jamais exposé côté client/PDF).
        read_only_fields = ['reference', 'created_by', 'fichier_pdf',
                            'date_creation', 'prix_par_kwc',
                            # Snapshot de clauses figé à l'envoi et chaîne
                            # de renouvellement : posés côté serveur
                            # (services), jamais acceptés du corps.
                            'clauses_appliquees', 'devis_origine',
                            'numero_renouvellement',
                            # Lien de variante posé par le moteur.
                            'variante_de', 'variante_tier',
                            'updated_at', 'updated_by']  # VX98 — server-side only


#: T4-X4-005 — ce que l'écran de liste ne lit pas, retiré de la ligne de liste.
CHAMPS_RETIRES_LISTE_DEVIS = (
    'etude_params', 'roof_layout', 'pdf_render_meta', 'electrical_design',
    'offres_tailles_config', 'overrides', 'clauses_appliquees', 'custom_data')


class DevisListeSerializer(DevisSerializer):
    """T4-X4-005 (S2) — la forme LÉGÈRE d'une ligne de ``GET /ventes/devis/``.

    Sur une copie de la production, une ligne de liste pesait 52 à 82 Ko : le
    bloc d'étude, les lignes, le calepinage et les registres JSON voyageaient
    pour un écran qui n'en montre rien. Ils sont retirés ici ; à leur place,
    trois petites clés disent ce que la ligne montre (``etude_resume``,
    ``a_plan_toiture``) et ``detail_partiel`` dit qu'un geste qui a besoin du
    devis complet le relit au clic (``GET /ventes/devis/<id>/``, forme
    complète, inchangée). ``?forme=complete`` (dialogue « Signé », qui lit les
    lignes) garde l'ancienne forme. La marge reste masquée par la même règle
    (``get_marge_snapshot`` hérité)."""

    lignes = None
    ecart_inclinaison_revision = None  # R28-2 : écran d'édition seulement, aucune requête par ligne
    alerte_ville_production = None  # Lot 69 : idem
    etude_resume = serializers.SerializerMethodField()
    a_plan_toiture = serializers.SerializerMethodField()
    detail_partiel = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField())
    def get_etude_resume(self, obj):
        etude = obj.etude_params if isinstance(obj.etude_params, dict) else {}
        gamme = etude.get('gamme') if isinstance(etude.get('gamme'), dict) else {}
        return {'recommended_option': etude.get('recommended_option'),
                'gamme_nom': gamme.get('nom'),
                'a_etude': bool(etude)}

    def get_a_plan_toiture(self, obj) -> bool:
        return bool(obj.roof_layout)

    def get_detail_partiel(self, obj) -> bool:
        return True

    class Meta(DevisSerializer.Meta):
        exclude = DevisSerializer.Meta.exclude + list(
            CHAMPS_RETIRES_LISTE_DEVIS)


class DevisWriteSerializer(IdInconnu404Mixin, DecimalSoupleMixin,
                           SameCompanyFKSerializerMixin,
                           TiersPayeurValidationMixin,
                           EcheancierValidationMixin,
                           VerrouOptimisteSerializerMixin,  # NTPLT17 — opt-in
                           serializers.ModelSerializer):
    """Création/modification sans lignes imbriquées.

    Le client devient optionnel À LA CRÉATION quand un lead est fourni : il est
    alors résolu côté serveur depuis le lead (apps.crm.services), jamais déduit
    côté navigateur. La vue garantit qu'au moins l'un des deux est présent et
    que lead/client appartiennent à la société de l'utilisateur.

    QJR21 — ``echeancier`` passe par ``EcheancierValidationMixin`` : c'est LE
    chemin d'écriture du champ (``DevisViewSet.get_serializer_class``).

    QJR67 (audit L3 du 29/08/2026) — ``exclude`` → ``fields`` EXPLICITES.
    ``exclude = ['reference', 'fichier_pdf']`` faisait de CHAQUE autre colonne
    du modèle une surface d'écriture ouverte, y compris SIX JSONField BRUTS
    sans forme ni provenance : ``etude_params``, ``roof_layout``,
    ``layout_hash``, ``offres_tailles_config``, ``marge_snapshot`` et
    ``overrides``. Le navigateur pouvait donc poster n'importe quel chiffre
    CLIENT-FACING (``puissance_kwc``, ``production_annuelle``,
    ``economies_annuelles``, ``scenario``, ``etude_horaire``…) DIRECTEMENT dans
    les entrées du PDF et de la page proposition — en contournant toute la
    garde « zéro chiffre inventé » que les sérialiseurs dédiés appliquent. Ces
    six champs passent en LECTURE SEULE : chacun a son chemin d'écriture nommé
    et gardé — ``PATCH /devis/<id>/etude-params/`` (fusion validée par
    ``domain.etude_schema``), ``POST /devis/<id>/layout/`` (qui pose aussi
    ``layout_hash``), ``PATCH /devis/<id>/offres-tailles/config/``
    (``OffreTailleConfigSerializer``), ``services.refresh_marge_snapshot``
    (interne, jamais client), et ``PATCH /devis/<id>/overrides/``.

    ``overrides`` (colonne QJR58, décision fondateur D12) EST le sixième —
    ajouté par ARBITRAGE ORCHESTRATEUR du 29/08/2026, même classe et même
    vague que les cinq autres. Laissé ouvert, il contournait exactement la
    garde qui fait sa valeur : ``OverridesSerializer.to_internal_value`` refuse
    en 400 tout ``CHAMPS_DERIVES`` et tout chemin inconnu, et un PATCH y
    FUSIONNE au lieu de remplacer. Un corps de devis brut n'aurait respecté ni
    l'un ni l'autre — et ce registre alimente des nombres client-facing.

    ``echeancier`` RESTE ÉCRIVABLE ICI, délibérément : ce n'est PAS un champ
    brut. C'est le chemin d'écriture prévu du champ (le vendeur édite
    l'échéancier depuis la fiche devis) et il est VALIDÉ par
    ``EcheancierValidationMixin`` (QJR21) — forme imposée
    ``[{libelle, type, pct_or_montant}]``, valeur ambiguë refusée en 400
    français. Le passer en lecture seule le rendrait silencieusement
    inécrivable (DRF ignore un champ read-only sans rien dire) et supprimerait
    du même coup son 400 — cf. ``tests/test_qjr_echeancier_validation.py``,
    classe ``ApiEcheancier``.

    La liste ci-dessous est la surface d'écriture d'AVANT, mot pour mot, moins
    ``reference``/``fichier_pdf`` : un champ de modèle ajouté demain n'y entre
    plus tout seul — il faut l'y écrire, en connaissance de cause
    (``tests/test_qjr_serializer_surface.py`` fait rougir l'oubli).

    ENF17 — ``client``, ``lead`` et ``entite`` sont BORNÉS à la société de la
    requête : l'id d'une autre société reçoit la réponse d'un id absent
    (400 « objet inexistant ») au lieu du « Client/Lead inconnu. » de la vue.

    CI #997 — décimaux en ``DecimalSouple`` : chaîne OU nombre JSON (le
    générateur envoie des nombres), publiés ``anyOf`` au schéma.
    """
    # CI #997 — décimaux souples (générateur : chaîne OU nombre) + texte et
    # booléens STRICTS (``reference_commande_client: 0`` était converti).
    serializer_field_mapping = {
        **ChampsStrictsSansDecimalMixin.serializer_field_mapping,
        DecimalField: DecimalSouple,
    }

    same_company_fields = ('client', 'lead', 'entite', 'tiers_payeur')

    # ENF11 — lecture seule (posée par ``/accepter/``) : DRF retire
    # ``allow_blank`` d'un champ de modèle en lecture seule, donc le schéma
    # n'annonçait que les deux options alors que le serveur sert ``""`` tant
    # qu'aucune n'est retenue. Déclaré explicitement pour dire la vérité.
    option_acceptee = serializers.ChoiceField(
        choices=Devis.OptionAcceptee.choices, allow_blank=True,
        read_only=True)

    class Meta:
        model = Devis
        fields = [
            'id',
            # Identité commerciale + statut du document.
            'statut', 'date_creation', 'date_validite', 'taux_tva',
            'remise_globale', 'note',
            # Cycle de vie envoi / acceptation / refus.
            'date_envoi', 'date_acceptation', 'accepte_par_nom', 'date_refus',
            'motif_refus', 'option_acceptee',
            # Marché + étude. ``etude_params`` est en LECTURE SEULE (voir la
            # docstring) ; ``echeancier`` reste écrivable, VALIDÉ par le mixin.
            'mode_installation', 'etude_params', 'echeancier',
            # Prix cible + prix/kWc gelé (SCA47).
            'prix_cible_kwc', 'prix_par_kwc', 'remise_approuvee',
            # ADEV33 — profondeur de remise approuvée (lecture seule).
            'remise_approuvee_pct',
            # Versionnage / cycle de vie technique. ``lock_version`` : verrou
            # optimiste NTPLT17 (lecture seule, ``version`` = révision V1/V2).
            'version', 'lock_version', 'is_active', 'custom_data', 'devise', 'taux_change',
            # Calepinage 3D + rendus. ``roof_layout`` et ``layout_hash`` sont
            # posés par ``POST /devis/<id>/layout/``, jamais par ce corps.
            'roof_layout', 'roof_image', 'layout_hash', 'pdf_render_meta',
            'electrical_design', 'electrical_design_hash',
            # Marge interne (staff-only, figée côté serveur).
            'marge_snapshot',
            'updated_at',
            # Variantes / renouvellements / clauses.
            'variante_tier', 'numero_renouvellement', 'clauses_appliquees',
            # Tailles Éco/Recommandé/Max + registre de surcharges D12.
            'offres_tailles_config', 'overrides',
            # Relations.
            'company', 'client', 'lead', 'created_by', 'remise_approuvee_par',
            'version_parent', 'superseded_by', 'updated_by', 'variante_de',
            'devis_origine', 'entite',
            # CIQ213 — payeur tiers (client de la même société, validé par
            # ``TiersPayeurValidationMixin``).
            'tiers_payeur',
            # CIQ214 — conditions C&I à la demande du client (D-CIQ-14).
            'retenue_garantie', 'penalites_retard_livraison', 'caution',
            # CIQ216 — référence de commande du client (≤ 60, facultative).
            'reference_commande_client',
            # Règles de calcul du rendu (décision fondateur 08/10/2026) —
            # jamais écrivables depuis le corps.
            'regles_calcul',
        ]
        # company is force-assigned in perform_create — never accept it from the body.
        # SCA47 — prix_par_kwc est dérivé/gelé côté serveur (write-once), jamais
        # accepté du corps de requête.
        read_only_fields = ['created_by', 'date_creation', 'company',
                            'prix_par_kwc',
                            # QJR539 — l'approbation T17 n'est jamais
                            # auto-attribuable par PATCH : seuls l'action
                            # admin `approuver-remise` et la garde de domaine
                            # (admin implicite) l'écrivent.
                            'remise_approuvee', 'remise_approuvee_par',
                            # ADEV33 — la PROFONDEUR approuvée suit la même
                            # règle : seule l'approbation (domaine
                            # ``tarification``) la pose ; un PATCH qui
                            # l'élèverait s'auto-approuverait une remise.
                            'remise_approuvee_pct',
                            # Règles de calcul du rendu : posées par la
                            # migration / le défaut du modèle seulement.
                            'regles_calcul',
                            # Posés côté serveur uniquement.
                            'clauses_appliquees', 'devis_origine',
                            'numero_renouvellement',
                            'variante_de', 'variante_tier',
                            # QJR67 — les SIX JSONField BRUTS : chacun a son
                            # endpoint dédié et gardé (voir la docstring).
                            # ``echeancier`` n'en fait PAS partie : il est
                            # validé, pas brut.
                            'etude_params', 'roof_layout', 'layout_hash',
                            'offres_tailles_config', 'marge_snapshot',
                            'overrides',
                            # ADVS11 — même classe : posés par la conception
                            # (``build_electrical_design``) et le rendu PDF.
                            'electrical_design', 'electrical_design_hash',
                            'pdf_render_meta',
                            # QJR541 — statut et champs de CYCLE DE VIE :
                            # ignorés au PATCH/POST (DRF, jamais un 400).
                            # Chacun a sa porte dédiée et gardée : envoi
                            # (lien / courriel / WhatsApp → mark_devis_sent),
                            # ``/accepter/``, ``/refuser/``, ``reviser``.
                            # ``is_active`` RESTE écrivable (désactivation
                            # seule, test_ydocf2).
                            'statut', 'date_envoi', 'date_acceptation',
                            'accepte_par_nom', 'date_refus', 'motif_refus',
                            'option_acceptee', 'superseded_by',
                            'version_parent', 'version',
                            # ASEC22 (C-ASEC-008) — la clé du toit n'est
                            # écrite QUE par la génération du calepinage
                            # (``roofs/<company_id>/<ref>.png``,
                            # ``devis_calepinage.roof_image``) ; l'auteur de
                            # la dernière modification est posé par le
                            # serveur (``request.user``), jamais du corps.
                            'roof_image', 'updated_by']
        extra_kwargs = {'client': {'required': False}}

    # ATOT21 — la remise globale bornée 0-100 (2 décimales) au sérialiseur :
    # PATCH « 150 » répondait 500 (contrainte ck_devis_remise_globale_0_100).
    def get_fields(self):
        from .domain.conditions_ci import publier
        fields = super().get_fields()
        _messages_decimaux(fields, ('remise_globale',))
        publier(fields)  # CI #997 (2) — retenue / pénalités / caution
        return fields

    def validate_remise_globale(self, value):
        return _borne_saisie(value, 'remise_globale', 'pourcentage')

    def validate_date_validite(self, value):
        """T4-X4-013 — un devis ne naît pas expiré : une date de validité déjà
        passée est refusée (400 qui nomme le champ). Un devis EXISTANT dont la
        date est déjà passée reste modifiable : la date inchangée (l'écran la
        renvoie telle quelle) passe ; seule une AUTRE date passée est refusée."""
        if value is None:
            return value
        from django.utils import timezone
        if value >= timezone.localdate():
            return value
        instance = getattr(self, 'instance', None)
        if instance is not None and instance.date_validite == value:
            return value
        raise serializers.ValidationError(
            "Cette date est déjà passée : choisissez aujourd'hui ou une date à venir.")

    def to_representation(self, instance):
        """ADVS9 — la réponse du PATCH/POST masque la marge comme la lecture."""
        data = super().to_representation(instance)
        if not _peut_voir_marge(self.context.get('request')):
            data['marge_snapshot'] = None
        return data

    def create(self, validated_data):
        """ASEC22 — l'auteur est TOUJOURS ``request.user`` (le corps ne
        choisit pas ``updated_by`` : lecture seule). En mise à jour,
        ``DevisViewSet.perform_update`` le repose après le geste (VX98)."""
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and getattr(user, 'is_authenticated', False):
            validated_data['updated_by'] = user
        return super().create(validated_data)


class DevisActivitySerializer(SansJetonMixin, SameCompanyFKSerializerMixin,
                              serializers.ModelSerializer):
    """Chatter d'un devis (N25) — lecture seule côté API."""
    # ENF17 — FK en lecture seule (read_only_fields = fields) ; bornées
    # société si l'une redevient inscriptible.
    same_company_fields = ('devis',)
    user_nom = serializers.CharField(
        source='user.username', read_only=True, allow_null=True, default=None)

    class Meta:
        model = DevisActivity
        fields = ['id', 'devis', 'kind', 'field', 'field_label',
                  'old_value', 'new_value', 'body', 'user_nom', 'created_at']
        read_only_fields = fields


class EmailLogSerializer(SansJetonMixin, SameCompanyFKSerializerMixin,
                         serializers.ModelSerializer):
    """Fil des emails (N87/N88) — lecture seule côté API."""
    # D10 — le corps ENREGISTRÉ est celui qui est parti (lien compris) ; le fil
    # le montre sans le jeton du lien.
    champs_sans_jeton = ('sujet', 'corps', 'erreur')
    # ENF17 — FK en lecture seule (read_only_fields = fields) ; bornées
    # société si l'une redevient inscriptible.
    same_company_fields = ('client', 'devis', 'facture')
    created_by_nom = serializers.CharField(
        source='created_by.username', read_only=True, allow_null=True, default=None)

    class Meta:
        from .models import EmailLog
        model = EmailLog
        fields = ['id', 'direction', 'statut', 'client', 'devis', 'facture',
                  'to_email', 'from_email', 'sujet', 'corps', 'reference',
                  'piece_jointe', 'erreur', 'created_at', 'created_by_nom']
        read_only_fields = fields


# QJ16 — Preset serializer (company-scoped, read-only company field).
# Company is never accepted from the request body — forced server-side.

class DevisPresetSerializer(serializers.ModelSerializer):
    created_by_nom = serializers.CharField(
        source='created_by.username', read_only=True, allow_null=True, default=None)

    class Meta:
        model = DevisPreset
        fields = [
            'id', 'nom', 'description', 'mode_installation',
            'taux_tva', 'remise_globale', 'lignes_snapshot',
            'etude_params_snapshot', 'created_by_nom', 'created_at',
        ]
        read_only_fields = ['id', 'created_by_nom', 'created_at']


class LignePrixListeSerializer(SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """XSAL1 — jamais `prix_achat` : seul `prix_unitaire` (prix négocié) est
    exposé, `produit` reste une simple string-FK id."""
    # ENF17 — liste / produit d'une AUTRE société = id absent (400).
    same_company_fields = ('liste', 'produit')
    produit_nom = serializers.CharField(source='produit.nom', read_only=True)

    class Meta:
        model = LignePrixListe
        fields = ['id', 'liste', 'produit', 'produit_nom', 'prix_unitaire']
        read_only_fields = ['id']


class SaisiePrixListeSerializer(serializers.Serializer):
    """ADEV39 (C-ADEV-056) — le prix saisi par ``POST /listes-prix/<id>/
    lignes/`` : fini (NaN/Infini refusés par ``DecimalField``), ≥ 0 et dans
    la plage de ``LignePrixListe.prix_unitaire`` (10 chiffres, 2 décimales).
    Un refus est un 400 nommant ``prix_unitaire``, jamais un 500."""
    prix_unitaire = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=0)


class RegleListePrixSerializer(SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """XSAL2 — règle de prix / palier de quantité.

    ASEC22 — ``produit`` borné à la société de la requête (parité avec la
    sœur ``ListePrixViewSet.lignes``, CRX18, ``get_produit_scoped``) : l'id
    d'une autre société ou un id absent → 400 sur ``produit``. Exige le
    ``request`` dans le contexte (``ListePrixViewSet.regles`` le passe).
    ENF17 — ``liste`` bornée de même (la vue pose la liste de l'URL)."""
    same_company_fields = ('liste', 'produit')

    class Meta:
        model = RegleListePrix
        fields = [
            'id', 'liste', 'produit', 'categorie_nom', 'marque',
            'type_regle', 'valeur', 'quantite_min', 'priorite', 'actif',
        ]
        read_only_fields = ['id']


class _BooleenStrict(serializers.BooleanField):
    """ENF11 — un VRAI booléen JSON seulement. ``BooleanField`` de DRF accepte
    aussi « 0 », « on », « yes »… : le schéma dit ``boolean``, la vue prenait
    en silence une chaîne que le contrat ne prévoit pas."""

    def to_internal_value(self, data):
        if isinstance(data, bool):
            return data
        self.fail('invalid', input=data)


class ListePrixSerializer(ChampsStrictsSansDecimalMixin,
                          serializers.ModelSerializer):
    """XSAL1/XSAL2 — liste de prix clients + ses règles de paliers.
    `company` toujours forcée côté serveur (jamais acceptée du body — voir
    ListePrixViewSet.perform_create)."""
    lignes = LignePrixListeSerializer(many=True, read_only=True)
    regles = RegleListePrixSerializer(many=True, read_only=True)
    est_active = serializers.BooleanField(read_only=True)
    archived = _BooleenStrict(required=False)

    class Meta:
        model = ListePrix
        fields = [
            'id', 'company', 'nom', 'devise', 'date_debut', 'date_fin',
            'archived', 'created_at', 'lignes', 'regles', 'est_active',
        ]
        read_only_fields = ['id', 'company', 'created_at']


# ── PVMRQ — Réglages « offre à deux gammes » par société (fondateur 18/08) ──

class _MarquesParGamme(ObjetJSON):
    """CI #997 — ``marques`` publié EXACT : objet non nul ``{slot: {rôle:
    marque texte}}`` (``_erreurs_marques``) ; ``null`` était conforme au
    schéma ``{}`` puis refusé « Ce champ ne peut être nul. »."""

    def __init__(self, **kwargs):
        from drf_spectacular.drainage import set_override
        from .models import ROLES_AUTO_COMPOSITION

        super().__init__(**kwargs)
        roles = {'type': 'object', 'additionalProperties': False,
                 'properties': {r: {'type': 'string'}
                                for r in ROLES_AUTO_COMPOSITION}}
        set_override(self, 'field', {
            'type': 'object', 'additionalProperties': False,
            'properties': {slot: roles for slot in ParametresGammes.SLOTS}})


class _OrdreLignes(ListeJSON):
    """CI #997 — ``ordre_lignes`` publié EXACT : liste de rôles connus,
    uniques (``_erreurs_ordre_lignes``) ; ``{}`` était conforme au schéma
    ``{}`` puis refusé."""

    def __init__(self, **kwargs):
        from drf_spectacular.drainage import set_override
        from .models import ROLES_AUTO_COMPOSITION

        super().__init__(element=str, **kwargs)
        set_override(self, 'field', {
            'type': 'array', 'uniqueItems': True,
            'items': {'type': 'string',
                      'enum': list(ROLES_AUTO_COMPOSITION)}})


class ParametresGammesSerializer(ChampsStrictsSansDecimalMixin,  # CI #997 (2)
                                 serializers.ModelSerializer):
    """PVMRQ — réglages « gammes » de la société (singleton, GET/PATCH).

    ``marques`` est validé avec la MÊME règle que ``ParametresGammes.clean()``
    (``_erreurs_marques``) : une gamme hors des SLOTS fixes, un rôle hors de
    ``ROLES_AUTO_COMPOSITION`` ou une valeur non textuelle sont rejetés ici,
    AVANT d'atteindre la base — un ``PATCH`` invalide échoue en 400, jamais un
    ``ValidationError`` non attrapé à l'écriture.

    ``ordre_lignes`` (PVORD, fondateur 19/08/2026) — MÊME patron de
    validation (``_erreurs_ordre_lignes``) : une liste de rôles
    ``ROLES_AUTO_COMPOSITION`` uniques. Liste vide = ordre canonique du
    simulateur (comportement historique).
    """
    marques = _MarquesParGamme(required=False)
    ordre_lignes = _OrdreLignes(required=False)

    class Meta:
        model = ParametresGammes
        fields = [
            'id', 'deux_gammes', 'nom_essentielle', 'nom_premium', 'marques',
            'ordre_lignes', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_marques(self, value):
        from .models import _erreurs_marques
        erreurs = _erreurs_marques(value)
        if erreurs:
            raise serializers.ValidationError(erreurs)
        return value

    def validate_ordre_lignes(self, value):
        from .models import _erreurs_ordre_lignes
        erreurs = _erreurs_ordre_lignes(value)
        if erreurs:
            raise serializers.ValidationError(erreurs)
        return value


# ════════════════════════════════════════════════════════════════════════════
# TAILLES (ordre fondateur, 26/08/2026) — l'ÉDITION des trois tailles
# ════════════════════════════════════════════════════════════════════════════

#: Code d'erreur d'un id de produit bien formé mais absent de la société.
CODE_PRODUIT_INCONNU = 'does_not_exist'
#: api-fuzz-full 28/10 (ENF11) — produit existant mais sans prix : état du
#: catalogue, refus 409 (seul ; à côté d'un id inconnu, le 404 l'emporte).
CODE_PRODUIT_SANS_PRIX = 'sans_prix'
#: ASUP53 — produit archivé : même refus d'état (409) que sans prix.
CODE_PRODUIT_ARCHIVE = 'archive'


class OffreTailleConfigSerializer(serializers.Serializer):
    """La CONFIGURATION d'UNE taille — et rien d'autre.

    LE POINT CENTRAL : ce sérialiseur n'accepte QUE des ENTRÉES (le champ PV,
    la banque en modules du devis, les produits substitués). Tout nombre
    DÉRIVÉ — prix TTC, économie, payback, couverture, kWc, production, cumul
    25 ans — est REFUSÉ en 400, jamais ignoré en silence.

    POURQUOI UN REFUS BRUYANT. Ignorer un champ dérivé le ferait disparaître
    sans que personne ne l'apprenne : le vendeur croirait avoir fixé un prix,
    l'écran afficherait autre chose, et la confiance dans les chiffres de la
    page mourrait là. Le refus rend la règle « zéro chiffre inventé »
    STRUCTURELLE plutôt que déclarative — il n'existe aucun chemin par lequel
    un prix tapé à la main puisse entrer dans le stockage, donc aucun par
    lequel il puisse ressortir sur une page client.
    """

    nb_panneaux = serializers.IntegerField(min_value=1, max_value=500,
                                           required=False)
    batterie_nb_modules = serializers.IntegerField(min_value=0, max_value=100,
                                                   required=False)
    equipements = serializers.DictField(child=serializers.IntegerField(),
                                        required=False)

    def to_internal_value(self, data):
        """LE REFUS SE FAIT ICI, ET C'EST LA SEULE PLACE QUI MARCHE.

        ``self.initial_data`` n'existe QUE lorsqu'un sérialiseur est construit
        avec ``data=…``. Imbriqué comme CHAMP d'un parent (le cas de
        production : ``OffreTailleEcritureSerializer.config``), DRF instancie
        ce sérialiseur à la déclaration de la classe et appelle
        ``run_validation(data)`` sans jamais poser ``initial_data`` — le lire
        depuis ``validate()`` levait donc un ``AttributeError``, soit un 500
        sur CHAQUE PATCH, légitime ou non. Mes tests unitaires passaient parce
        qu'ils construisaient le sérialiseur avec ``data=`` : un chemin que la
        production ne prend jamais.

        ``to_internal_value`` reçoit le dict BRUT dans les DEUX chemins — c'est
        donc ici, et pas dans ``validate()``, que la comparaison au dictionnaire
        d'origine est possible.

        ET SURTOUT PAS ``getattr(self, 'initial_data', {})`` : ce pansement
        rendrait la garde SILENCIEUSEMENT inopérante en production (DRF écarte
        les clés inconnues, donc ``prix_ttc`` passerait en 200 « ignoré ») —
        exactement ce que la docstring de cette classe interdit. Une garde qui
        ne garde plus rien est pire que pas de garde : elle rassure.
        """
        from .offres_tailles import CHAMPS_CONFIG, CHAMPS_DERIVES

        if isinstance(data, dict):
            derives = sorted(set(data) & set(CHAMPS_DERIVES))
            if derives:
                raise serializers.ValidationError({
                    champ: (
                        'Champ calculé par le moteur : il ne peut pas être '
                        'saisi. Modifiez la configuration (panneaux, '
                        'batterie, matériel) et le moteur le recalculera.'
                    ) for champ in derives})
            inconnus = sorted(set(data) - set(CHAMPS_CONFIG))
            if inconnus:
                raise serializers.ValidationError({
                    champ: "Champ inconnu dans la configuration d'une taille."
                    for champ in inconnus})
        return super().to_internal_value(data)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                'Configuration vide : rien à enregistrer.')
        return attrs

    def validate_batterie_nb_modules(self, value):
        """Zéro module n'exprime PAS « sans batterie » — la variante le fait.

        Une taille sert DEUX variantes : ``sans`` (aucune batterie, par
        construction) et ``avec``. Demander « avec batterie, zéro module » est
        une contradiction : la carte ``avec`` disparaîtrait sans que personne
        ne sache pourquoi. On le DIT au lieu de composer un kit vide.
        """
        if value == 0:
            raise serializers.ValidationError(
                'Zéro module n\'exprime pas « sans batterie » : la variante '
                '« sans » de cette taille s\'en charge déjà. Indiquez au moins '
                'un module, ou laissez le moteur dimensionner la banque.')
        return value

    def validate_equipements(self, value):
        """Les substitutions produit — rôle connu, société, ET PRIX RÉEL.

        La garde multi-société se tient ICI, une seule fois : un identifiant
        d'une autre société est refusé en 400 (jamais silencieusement ignoré,
        ce qui aurait laissé croire à une substitution appliquée). C'est aussi
        pourquoi la dérivation, en aval, ne re-vérifie pas la société — une
        garde recopiée finit par diverger de son original.

        LE PRIX EST UNE GARDE À PART ENTIÈRE, ET LE CATALOGUE LA REND
        NÉCESSAIRE : les 11 pompes OSP 30-series y sont DÉLIBÉRÉMENT sans prix
        (« prix à renseigner » tant que le fondateur ne les a pas chiffrées),
        et d'autres articles peuvent l'être. Substituer un produit à 0 MAD
        ferait tomber le prix de la carte — une batterie GRATUITE affichée à
        un client. C'est exactement la discipline « jamais un produit sans
        prix » que l'auto-remplissage applique déjà côté composition.
        """
        from apps.stock.selectors import produits_qs  # ADEV56
        from .models import ROLES_AUTO_COMPOSITION

        company = self.context.get('company')
        if company is None:
            raise serializers.ValidationError(
                'Société indéterminée : substitution refusée.')
        erreurs = {}
        for role, produit_id in (value or {}).items():
            if role not in ROLES_AUTO_COMPOSITION:
                erreurs[role] = 'Rôle de composition inconnu.'
                continue
            produit = produits_qs().filter(
                pk=produit_id, company=company).first()
            if produit is None:
                erreurs[role] = serializers.ErrorDetail(
                    'Produit introuvable dans votre catalogue.',
                    code=CODE_PRODUIT_INCONNU)
                continue
            if produit.is_archived:
                erreurs[role] = serializers.ErrorDetail(
                    'Ce produit est archivé : choisissez un produit actif du catalogue.',
                    code=CODE_PRODUIT_ARCHIVE)
                continue
            if not (produit.prix_vente or 0) > 0:
                erreurs[role] = serializers.ErrorDetail(
                    'Ce produit n\'a pas encore de prix de vente : il ne peut '
                    'pas chiffrer une taille (elle s\'afficherait gratuite '
                    'chez le client). Renseignez son prix au catalogue.',
                    code=CODE_PRODUIT_SANS_PRIX)
        if erreurs:
            raise serializers.ValidationError(erreurs)
        return value


class OffreTailleEcritureSerializer(serializers.Serializer):
    """Le corps d'un PATCH de configuration : QUELLE taille, et sa config."""

    cle = serializers.CharField()
    config = OffreTailleConfigSerializer()

    def is_valid(self, *, raise_exception=False):
        """api-fuzz — un id de produit BIEN FORMÉ absent de la société (ou
        d'une autre) est une ressource manquante : 404, même corps que le 400
        (aucun oracle inter-société). Toute autre erreur, seule ou mêlée, garde
        le 400."""
        valide = super().is_valid(raise_exception=False)
        if not valide and raise_exception:
            from rest_framework.exceptions import NotFound
            from core.conflit_etat import ConflitEtat
            config = self.errors.get('config')
            codes = set()
            if (list(self.errors) == ['config'] and isinstance(config, dict)
                    and list(config) == ['equipements']
                    and isinstance(config['equipements'], dict)):
                codes = {getattr(d, 'code', None)
                         for details in config['equipements'].values()
                         for d in (details if isinstance(details, list)
                                   else [details])}
            if codes and codes <= {CODE_PRODUIT_INCONNU, CODE_PRODUIT_SANS_PRIX, CODE_PRODUIT_ARCHIVE}:
                if CODE_PRODUIT_INCONNU in codes:
                    raise NotFound(self.errors)
                raise ConflitEtat(self.errors)
            raise serializers.ValidationError(self.errors)
        return valide

    def validate_cle(self, value):
        from .offres_tailles import CLES
        if value not in CLES:
            raise serializers.ValidationError(
                'Taille inconnue : attendu %s.' % ', '.join(CLES))
        return value


class OffreTailleRegenerationSerializer(serializers.Serializer):
    """Le corps d'une régénération : QUELLE taille redériver, elle SEULE."""

    cle = serializers.CharField()

    def validate_cle(self, value):
        from .offres_tailles import CLES
        if value not in CLES:
            raise serializers.ValidationError(
                'Taille inconnue : attendu %s.' % ', '.join(CLES))
        return value


class PlanCommissionSerializer(ChampsStrictsMixin, SameCompanyFKSerializerMixin,
                               serializers.ModelSerializer):
    """WIR281/XSAL6 - plan de commission d'un commercial (ou plan PAR DEFAUT
    de la societe quand ``owner`` est nul).

    GARDE MARGE : aucun montant de marge ni prix d'achat n'est expose ici.
    ``base`` n'est qu'une ETIQUETTE de mode (``ca_devis_signe`` /
    ``marge_interne`` / ``par_kwc``), ``taux_pct`` un pourcentage de regle et
    ``montant_par_kwc`` un bareme - jamais un CA, jamais une marge calculee.
    L'endpoint entier reste gate ``prix_achat_voir`` (cf. la vue).

    ``company`` n'apparait PAS dans les champs : elle est TOUJOURS posee cote
    serveur (``perform_create``/``perform_update``), jamais lue du corps.
    Contrat partage : ``apps/ventes/contract_samples/plan_commission.json``.

    ENF17 — ``owner`` d'une AUTRE societe = id absent (400 « objet
    inexistant »), avant la garde de la vue (« Commercial inconnu. »)."""
    same_company_fields = ('owner',)
    owner_nom = serializers.CharField(  # ENF11 : sans default, PATCH la rend
        source='owner.username', read_only=True, allow_null=True)
    base_display = serializers.CharField(
        source='get_base_display', read_only=True, allow_null=True, default=None)
    # CI #997 fuzz — les paliers PUBLIÉS tels que ``validate_paliers`` les
    # lit (le schéma vide laissait « conformes » un texte, un objet, un
    # palier sans taux) : liste d'objets {seuil_atteinte_pct, taux} NOMBRES.
    paliers = ListeJSON(element=dict, required=False, allow_null=True, items={
        'type': 'object', 'required': ['seuil_atteinte_pct', 'taux'],
        'properties': {'seuil_atteinte_pct': {'type': 'number'},
                       'taux': {'type': 'number'}}})

    class Meta:
        model = PlanCommission
        fields = [
            'id', 'owner', 'owner_nom', 'base', 'base_display',
            'taux_pct', 'montant_par_kwc', 'paliers', 'actif', 'created_at',
        ]
        read_only_fields = ['id', 'owner_nom', 'base_display', 'created_at']

    def validate_paliers(self, value):
        """Les paliers d'acceleration sont une LISTE d'objets
        ``{seuil_atteinte_pct, taux}`` - un JSON libre rendrait
        ``PlanCommission.taux_effectif`` imprevisible au moment du calcul."""
        if value is None:
            return None
        for palier in value:
            if 'seuil_atteinte_pct' not in palier or 'taux' not in palier:
                raise serializers.ValidationError(
                    'Chaque palier exige `seuil_atteinte_pct` et `taux`.')
            for cle in ('seuil_atteinte_pct', 'taux'):
                # CI #997 fuzz — un NOMBRE JSON (le schéma le publie) : un
                # texte (``"5"``) ou un booléen passaient par ``float()``.
                if isinstance(palier[cle], bool) or not isinstance(
                        palier[cle], (int, float)):
                    raise serializers.ValidationError(
                        '`%s` doit etre un nombre.' % cle)
        return value

    def validate(self, attrs):
        """Le bareme doit correspondre a la base choisie : un plan ``par_kwc``
        sans ``montant_par_kwc`` (ou un plan au pourcentage sans ``taux_pct``)
        produirait une commission nulle silencieuse.

        api-fuzz-pr 30/10 (ENF11) — création et PUT remplacent le plan
        ENTIER : le barème absent du corps vaut nul (le schéma le publie
        requis, un PUT sans ``taux_pct`` passait grâce à l'ancienne valeur).
        Seul le PATCH complète par le plan stocké — et un refus qui ne vient
        que de ce plan stocké (base ou barème absents du corps) est un refus
        d'ÉTAT : 409 ``ConflitEtat``, même corps par champ."""
        partiel = self.instance is not None and self.partial

        def _valeur(cle):
            if cle in attrs:
                return attrs[cle]
            return getattr(self.instance, cle, None) if partiel else None

        def _refus(cle, message):
            if partiel and ('base' not in attrs or cle not in attrs):
                from core.conflit_etat import ConflitEtat
                raise ConflitEtat({cle: message})
            raise serializers.ValidationError({cle: message})

        base = _valeur('base')
        if base == PlanCommission.Base.PAR_KWC:
            if _valeur('montant_par_kwc') is None:
                _refus('montant_par_kwc',
                       'Requis pour un plan « MAD par kWc installe ».')
        elif base in (PlanCommission.Base.CA_DEVIS_SIGNE,
                      PlanCommission.Base.MARGE_INTERNE):
            if _valeur('taux_pct') is None:
                _refus('taux_pct', 'Requis pour un plan au pourcentage.')
        return attrs


# ════════════════════════════════════════════════════════════════════════════
# QJR57 — LE REGISTRE DE SURCHARGES D'UN DEVIS (décision fondateur D12)
# ════════════════════════════════════════════════════════════════════════════

class OverridesSerializer(serializers.Serializer):
    """PATCH ``/ventes/devis/<id>/overrides/`` — la seule porte d'écriture.

    LE CORPS est une carte ``{chemin: valeur}`` ou ``{chemin: {valeur,
    origine?}}``, **FUSIONNÉE** dans le registre existant : envoyer
    ``{"taille.nb_panneaux": {"valeur": 14}}`` ne touche AUCUN autre chemin
    déjà posé. Jamais un remplacement intégral, jamais une clé indexée par la
    POSITION d'une ligne.

    LE REFUS SE FAIT DANS ``to_internal_value``, ET C'EST LA SEULE PLACE QUI
    MARCHE — même raison qu'``OffreTailleConfigSerializer`` juste au-dessus :
    imbriqué comme CHAMP d'un parent, DRF n'expose pas ``initial_data``, et il
    ÉCARTE les clés inconnues. Une garde posée dans ``validate()`` serait donc
    SILENCIEUSEMENT inopérante en production — un champ DÉRIVÉ passerait en
    200 « ignoré », le vendeur croirait avoir fixé une valeur et l'écran en
    afficherait une autre. Une garde qui ne garde plus rien est pire que pas de
    garde : elle rassure.

    Les RÈGLES elles-mêmes vivent avec la liste blanche qu'elles appliquent
    (``apps.ventes.domain.overrides``) : ce sérialiseur ne fait que les
    traduire en 400 avec un message FR qui NOMME le chemin refusé.
    """

    def to_internal_value(self, data):
        """LES REFUS SONT DES DICTS, JAMAIS DES CHAÎNES NUES.

        ``ValidationError('texte')`` range son détail dans une LISTE. Un
        ``Serializer`` racine, lui, rend ``.errors`` via ``ReturnDict(detail)``
        — et ``dict(['texte'])`` explose en ``ValueError: dictionary update
        sequence element #0 has length 38; 2 is required``. Le refus légitime
        devenait donc un 500 illisible au lieu du 400 FR attendu (deux tests
        QJR en ERROR, CI M2). Chaque refus nomme donc SA clé : le chemin fautif
        quand on le connaît (patron d'``OffreTailleConfigSerializer``), sinon
        ``NON_FIELD_ERRORS_KEY``. Les messages FR sont inchangés.
        """
        from rest_framework.settings import api_settings

        from .domain.overrides import erreurs_de_chemins, normaliser_patch

        non_field = api_settings.NON_FIELD_ERRORS_KEY
        if not isinstance(data, dict):
            raise serializers.ValidationError({non_field: [
                'Corps invalide : un objet {chemin: valeur} est attendu.']})
        if not data:
            raise serializers.ValidationError({non_field: [
                'Aucune surcharge à poser : corps vide.']})
        erreurs = erreurs_de_chemins(data)
        if erreurs:
            raise serializers.ValidationError(erreurs)
        try:
            return normaliser_patch(data)
        except ValueError as exc:
            raise serializers.ValidationError({non_field: [str(exc)]})
