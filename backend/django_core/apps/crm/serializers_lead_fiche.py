"""Champs calculés servis par la FICHE seule (``retrieve``), extraits de
``LeadSerializer`` (L5F-017). La porte reste ``LeadSerializer.get_fields()``."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .serializers_journal import LeadActivitySerializer


# Sans docstring de classe : drf-spectacular la publierait dans le schéma.
# La métaclasse DRF est nécessaire pour que les champs déclarés soient hérités.
class LeadSerializerFicheMixin(metaclass=serializers.SerializerMetaclass):
    # LW30 — 50 dernières LeadActivity embarquées sur le RETRIEVE seulement
    # (jamais list() — payload) : voir get_fields() plus bas.
    chatter_recent = serializers.SerializerMethodField()
    # PV78 — conception 3D du lead {kwc, image_url}. RETRIEVE SEULEMENT, même
    # porte que chatter_recent : ce bloc coûte une requête devis + une URL
    # pré-signée PAR LEAD, ce qui serait un N+1 franc sur une liste de 50
    # cartes. Voir get_fields() plus bas.
    conception = serializers.SerializerMethodField()
    # CAD150/CAD159 — la PROVENANCE des champs captés par le site
    # (`selectors.provenance_site`) : RETRIEVE SEULEMENT, même porte que
    # `conception` (une requête par lead — jamais sur une liste).
    provenance_site = serializers.SerializerMethodField()
    # 17/11/2026 (décision fondateur) — les réponses BRUTES du formulaire
    # Meta, gardées à vie (`crm.reponses_meta`) : RETRIEVE SEULEMENT.
    reponses_meta = serializers.SerializerMethodField()
    # AGR404 (contrat AGR1 ``lead_pompage.json``) — les entrées du
    # dimensionnement agricole lues sur le lead, avec leur provenance :
    # RETRIEVE SEULEMENT (une requête d'historique), même porte.
    entrees_pompage = serializers.SerializerMethodField()
    # CIQ402 (contrat CIQ8 ``client_entreprise.json``) — l'identité légale
    # attendue d'un lead pro (manquants, requis_pour). Pur, sans requête ;
    # RETRIEVE SEULEMENT, même porte que les autres blocs de détail.
    identite_entreprise = serializers.SerializerMethodField()
    # CIQ405 (contrat CIQ1 ``lead_pro.json``) — les entrées du moteur C&I
    # lues sur le lead, avec leur provenance : RETRIEVE SEULEMENT (une
    # requête d'historique), même porte ; ``null`` hors commercial/industriel.
    entrees_ci = serializers.SerializerMethodField()
    # CIQ428 — indicateurs INTERNES du vendeur (« audit énergétique
    # obligatoire probable », loi 47-09) : DÉTAIL SEULEMENT, jamais la liste,
    # jamais une sortie client.
    indicateurs_internes = serializers.SerializerMethodField()
    # AGR405 (D-AGR-9, contrat ``lead_pompage.json``) — drapeau
    # d'incohérence entre le type du lead et le mode de ses devis : DÉTAIL
    # SEULEMENT (une requête ventes par lead — jamais sur la liste). Calculé
    # à la lecture ; le type du lead n'est JAMAIS écrit automatiquement.
    incoherence_segment = serializers.SerializerMethodField()
    # AGR406 (contrat ``lead_pompage.json``) — segment SUGGÉRÉ depuis la
    # première page et des mots-clés (``crm/segment_suggere.py``, pur, sans
    # requête) : DÉTAIL SEULEMENT, jamais écrit.
    segment_suggere = serializers.SerializerMethodField()

    @extend_schema_field(serializers.DictField())
    def get_conception(self, obj):
        """PV78 — ``{kwc, image_url}`` de la conception 3D du lead.

        Lecture cross-app par le SÉLECTEUR de l'app cible
        (``crm.selectors.conception_3d_du_lead`` → ``ventes.selectors``), jamais
        par un import des modèles ventes. Company-scopée côté ventes. Les deux
        clés sont TOUJOURS là : un lead sans devis calepiné vaut deux valeurs
        vides, jamais une clé absente.
        """
        from .selectors import conception_3d_du_lead
        servie = conception_3d_du_lead(obj)
        # Un devis ACCEPTÉ fixe la puissance de la fiche : ni un brouillon ni
        # une facture changée après la signature ne la remplacent.
        devis = servie.get('devis') or {}
        if devis.get('statut') == 'accepte' and devis.get('kwc'):
            servie['kwc'] = devis['kwc']
            servie.pop('estime', None)
        return servie

    @extend_schema_field(serializers.DictField())
    def get_entrees_ci(self, obj):
        """CIQ405 — ``{entrees, manquants, informations}`` (contrat CIQ1) :
        la SEULE lecture lead → entrées du moteur C&I."""
        return self._entrees_ci(obj)

    def _entrees_ci(self, obj):
        """CIQ428 — ``entrees_ci`` calculé UNE fois par lead sérialisé (lu
        par ``entrees_ci`` ET par ``indicateurs_internes``)."""
        from .selectors import entrees_ci_du_lead
        cache = getattr(self, '_cache_entrees_ci', None)
        if cache is None:
            cache = self._cache_entrees_ci = {}
        cle = id(obj)
        if cle not in cache:
            cache[cle] = entrees_ci_du_lead(obj)
        return cache[cle]

    @extend_schema_field(serializers.DictField())
    def get_indicateurs_internes(self, obj):
        """CIQ428 — ``{audit_47_09}`` : l'indicateur INTERNE « audit
        énergétique obligatoire probable » sur la seule électricité
        DÉCLARÉE (``apps/crm/audit_energetique.py``) ; ``None`` hors
        commercial / industriel. Vu par le vendeur seulement."""
        from .audit_energetique import indicateur_du_lead
        return {'audit_47_09': indicateur_du_lead(
            obj.type_installation, self._entrees_ci(obj))}

    @extend_schema_field(serializers.DictField())
    def get_identite_entreprise(self, obj):
        """CIQ402 — bloc ``identite_entreprise`` (contrat CIQ8) du lead :
        entreprise si le lead est commercial/industriel ou porte une
        raison sociale ; la raison sociale est ``societe``."""
        from .models import identite_entreprise
        entreprise = (obj.type_installation in ('commercial', 'industriel')
                      or bool((obj.societe or '').strip()))
        return identite_entreprise(
            entreprise=entreprise, raison_sociale=obj.societe,
            raison_a_confirmer=False, ice=obj.ice, rc=obj.rc,
            if_fiscal=obj.if_fiscal, adresse_siege=obj.adresse_siege,
            adresse=obj.adresse)

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_incoherence_segment(self, obj):
        """AGR405 — ``null`` ou ``{segment_lead, mode_devis, devis, message}``
        (contrat ``lead_pompage.json``). Lecture seule, D-AGR-9."""
        from apps.ventes.selectors import devis_par_mode_pour_lead

        from .serializers_lead import incoherence_segment
        return incoherence_segment(
            obj.type_installation,
            devis_par_mode_pour_lead(obj.pk, obj.company))

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_segment_suggere(self, obj):
        """AGR406 — ``null`` ou ``{valeur, raison}`` ; lecture seule."""
        from .segment_suggere import segment_suggere
        return segment_suggere(obj)

    @extend_schema_field(serializers.DictField())
    def get_entrees_pompage(self, obj):
        """AGR404 — ``{entrees, manquants}`` (contrat ``lead_pompage``) :
        la SEULE lecture lead → entrées du moteur agricole."""
        from .selectors import entrees_pompage_du_lead
        return entrees_pompage_du_lead(obj)

    @extend_schema_field(serializers.DictField())
    def get_provenance_site(self, obj):
        """CAD150/CAD159 — ``{champ: {valeur, le, ecrasee}}`` des champs
        captés par le site (contrat ``lead_provenance_site``)."""
        from .selectors import provenance_site
        return provenance_site(obj)

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_reponses_meta(self, obj):
        """``{reponses: [{question, reponse}], recues_le}`` ou ``null`` ;
        coordonnées masquées sans ``client_pii_voir`` (même règle que PII)."""
        from .reponses_meta import reponses_meta_du_lead
        return reponses_meta_du_lead(obj, masquer_pii=self._pii_masked())

    def get_chatter_recent(self, obj):
        """LW30 — 50 dernières LeadActivity (auto + notes), épingle-d'abord
        (tri LW28), ``select_related('user','attachment')`` pour éviter tout
        N+1 (même garde que LW8). Calculée uniquement quand get_fields() a
        gardé le champ (RETRIEVE) — jamais appelée sur une liste.

        CRX19 — le CONTEXTE est propagé : sans lui, le sérialiseur d'activité
        ne connaît pas l'utilisateur et le masquage PII du chatter ne
        s'appliquerait pas sur cette surface."""
        rows = (
            obj.activites
            .select_related('user', 'attachment')
            .order_by('-pinned', '-created_at', '-id')[:50]
        )
        return LeadActivitySerializer(
            rows, many=True, context=self.context).data
