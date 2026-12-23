"""Serializers en LECTURE SEULE de l'API publique (N89).

Champs explicitement choisis (jamais `__all__`) pour exposer une vue publique
propre des objets métier. Aucun prix d'achat / marge n'est jamais sérialisé :
les lignes n'exposent que prix_unitaire (prix de VENTE) et totaux, jamais
`Produit.prix_achat`.
"""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.crm.models import Lead
from apps.ventes.models import Devis, LigneDevis, Facture, LigneFacture
from apps.installations.models import Installation
from apps.stock.models import Produit
from apps.uxviews.models import FavoriUtilisateur, SavedView

from .models import BulkJob


class PublicLeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lead
        fields = [
            'id', 'nom', 'prenom', 'societe', 'email', 'telephone',
            'ville', 'stage', 'canal', 'priorite', 'type_installation',
            'perdu', 'source', 'date_creation', 'date_modification',
        ]
        read_only_fields = fields


class PublicLigneDevisSerializer(serializers.ModelSerializer):
    total_ht = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = LigneDevis
        # prix_unitaire = prix de VENTE ; jamais de prix d'achat ici.
        fields = [
            'id', 'designation', 'quantite', 'prix_unitaire', 'remise',
            'taux_tva', 'total_ht',
        ]
        read_only_fields = fields


class PublicDevisSerializer(serializers.ModelSerializer):
    lignes = PublicLigneDevisSerializer(many=True, read_only=True)
    total_ht = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)
    total_tva = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)
    total_ttc = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True)
    client = serializers.PrimaryKeyRelatedField(read_only=True)
    lead = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Devis
        fields = [
            'id', 'reference', 'client', 'lead', 'statut',
            'date_creation', 'date_validite', 'taux_tva', 'remise_globale',
            'mode_installation', 'total_ht', 'total_tva', 'total_ttc',
            'lignes',
        ]
        read_only_fields = fields


class PublicLigneFactureSerializer(serializers.ModelSerializer):
    class Meta:
        model = LigneFacture
        fields = [
            'id', 'designation', 'quantite', 'prix_unitaire', 'remise',
            'taux_tva',
        ]
        read_only_fields = fields


class PublicFactureSerializer(serializers.ModelSerializer):
    lignes = PublicLigneFactureSerializer(many=True, read_only=True)
    client = serializers.PrimaryKeyRelatedField(read_only=True)
    devis = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Facture
        fields = [
            'id', 'reference', 'client', 'devis', 'statut', 'type_facture',
            'pourcentage', 'libelle', 'montant_ht', 'montant_tva',
            'montant_ttc', 'date_emission', 'date_echeance', 'taux_tva',
            'remise_globale', 'lignes',
        ]
        read_only_fields = fields


class PublicProduitSerializer(serializers.ModelSerializer):
    """XSTK23 — disponibilité produit UNIQUEMENT : SKU/nom/marque/catégorie/
    quantité disponible. JAMAIS `prix_achat` ni `prix_vente` ni aucun coût."""
    categorie = serializers.SlugRelatedField(
        slug_field='nom', read_only=True)
    quantite_disponible = serializers.SerializerMethodField()

    class Meta:
        model = Produit
        fields = [
            'id', 'sku', 'nom', 'marque', 'categorie', 'quantite_disponible',
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.IntegerField())
    def get_quantite_disponible(self, obj):
        from apps.stock.services import available_quantity
        return available_quantity(obj)


def cle_du_livrable(job, nom):
    """APRF46 — clé de stockage du livrable ``resultat`` (une fois `termine`)
    ou ``erreurs`` (dès qu'une ligne a échoué, même `en_cours`), sinon None."""
    if nom == 'resultat':
        return job.resultat_file_key if job.statut == BulkJob.STATUT_TERMINE else None
    return job.erreurs_file_key or None


class BulkJobSerializer(serializers.ModelSerializer):
    """NTAPI16 — suivi d'un `BulkJob` : statut/progression/compteurs/liens.

    APRF46 — `resultat_url`/`erreurs_url` sont des chemins de l'API publique
    (`/api/public/v1/jobs/<id>/resultat/`, `.../erreurs/`) gardés par la clé,
    jamais l'URL MinIO interne (injoignable de l'intégrateur). `resultat_url`
    n'apparaît qu'une fois `termine` ; `erreurs_url` dès qu'au moins une ligne
    a échoué (même job encore `en_cours`, pour un import partiel)."""
    progression_pct = serializers.IntegerField(read_only=True)
    resultat_url = serializers.SerializerMethodField()
    erreurs_url = serializers.SerializerMethodField()

    class Meta:
        model = BulkJob
        fields = [
            'id', 'type', 'entite', 'statut', 'progression_pct',
            'total', 'traites', 'succes', 'erreurs',
            'resultat_url', 'erreurs_url', 'message_erreur',
            'created_at', 'updated_at', 'termine_le',
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_resultat_url(self, obj):
        return f'/api/public/v1/jobs/{obj.pk}/resultat/' if cle_du_livrable(obj, 'resultat') else None

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_erreurs_url(self, obj):
        return f'/api/public/v1/jobs/{obj.pk}/erreurs/' if cle_du_livrable(obj, 'erreurs') else None


class PublicChantierSerializer(serializers.ModelSerializer):
    """Installation = « Chantier » (verbose_name) côté métier."""
    client = serializers.PrimaryKeyRelatedField(read_only=True)
    devis = serializers.PrimaryKeyRelatedField(read_only=True)
    lead = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Installation
        fields = [
            'id', 'reference', 'client', 'devis', 'lead', 'statut',
            'site_ville', 'puissance_installee_kwc', 'raccordement',
            'type_installation',
            # FG104 — exposé pour la synchro incrémentale (?updated_since=).
            'date_creation', 'date_modification',
        ]
        read_only_fields = fields


class PublicSavedViewSerializer(serializers.ModelSerializer):
    """NTUX33 — vue sauvegardée (apps.uxviews.SavedView, NTUX1), LECTURE
    SEULE. Sans `?owner=`, seules les vues d'ÉQUIPE (déjà visibles en
    interne de toute la société) atteignent ce serializer — voir
    `public_uxviews_views.PublicSavedViewViewSet.get_queryset`."""
    owner = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = SavedView
        fields = [
            'id', 'ecran', 'nom', 'configuration', 'visibilite',
            'est_defaut_role', 'owner', 'created_at', 'updated_at',
        ]
        read_only_fields = fields


class PublicFavoriSerializer(serializers.ModelSerializer):
    """NTUX33 — favori épinglé (apps.uxviews.FavoriUtilisateur, NTUX12),
    LECTURE SEULE. STRICTEMENT scopé à `?owner=` (jamais servi sans, voir
    `public_uxviews_views.PublicFavoriViewSet.get_queryset`) : un favori
    d'un collègue ne doit jamais fuiter, même par clé d'API."""
    modele = serializers.SerializerMethodField()
    libelle = serializers.SerializerMethodField()
    owner = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = FavoriUtilisateur
        fields = [
            'id', 'modele', 'object_id', 'libelle', 'ordre', 'owner',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_modele(self, obj) -> str:
        return obj.cle_modele

    def get_libelle(self, obj) -> str | None:
        # AANA38 — le libellé est une LECTURE de l'entité ciblée : il n'est
        # publié que si la clé porte le scope de lecture de cette entité
        # (celui de sa ressource publique). Sans ressource publique, ou sans
        # le scope, ``null`` — jamais le nom d'un lead lu par `read:favoris`.
        requete = self.context.get('request')
        api_key = getattr(requete, 'auth', None)
        content_type = getattr(obj, 'content_type', None)
        modele = content_type.model_class() if content_type else None
        scope = scope_de_lecture_du_modele(modele)
        if scope is None or not hasattr(api_key, 'has_scope') \
                or not api_key.has_scope(scope):
            return None
        cible = obj.cible
        return str(cible) if cible is not None else None


def scope_de_lecture_du_modele(modele):
    """AANA38 — le scope de LECTURE de la ressource publique qui sert
    ``modele`` (``required_scope`` du ``PublicReadOnlyViewSet`` dont le
    ``queryset`` porte ce modèle), ``None`` si aucune ressource publique ne
    le sert (fail-closed).

    Les ressources sont lues sur les sous-classes de ``PublicReadOnlyViewSet``
    (toutes chargées par le routeur public au démarrage) — jamais en important
    ``public_urls`` d'ici, ce qui tirerait tout le graphe des vues publiques
    dans ce module (contrat import-linter)."""
    if modele is None:
        return None
    from .public_views import PublicReadOnlyViewSet

    a_voir = list(PublicReadOnlyViewSet.__subclasses__())
    while a_voir:
        viewset = a_voir.pop(0)
        a_voir.extend(viewset.__subclasses__())
        queryset = getattr(viewset, 'queryset', None)
        if getattr(queryset, 'model', None) is modele:
            return getattr(viewset, 'required_scope', None)
    return None


class PublicCalepinageSerializer(serializers.Serializer):
    """CAL214 — un calepinage du module autonome, en LECTURE SEULE publique.

    **Serializer PLAT (pas un ``ModelSerializer``), volontairement.** La
    frontière inter-apps veut que toute lecture de ``apps.calepinage`` passe
    par son ``selectors.py`` ; un ``ModelSerializer`` exigerait
    ``model = Calepinage``, c'est-à-dire exactement l'import de modèle que
    cette frontière interdit. Les champs sont donc déclarés un par un — ce qui
    a un second effet utile : la liste ci-dessous EST le contrat, et rien ne
    peut s'y ajouter par inadvertance parce qu'un champ est apparu au modèle.

    CE QUI N'EST JAMAIS PUBLIÉ (gardes testées, `tests_cal214_calepinage.py`) :

    * la GÉOMÉTRIE brute — ni ``roof_layout``, ni les plans/rangées/tables du
      ``resultat`` du moteur : l'empreinte ``layout_hash`` suffit à une
      intégration pour savoir qu'une conception a changé, le dessin lui-même
      reste dans l'atelier ;
    * tout COÛT interne — ``Produit.prix_achat`` n'entre dans aucune de ces
      clés, même règle que ``PublicProduitSerializer`` (XSTK23) ;
    * le contrat publié du détail interne
      (``apps/calepinage/contract_samples/calepinage_detail.json``) reste le
      plafond : cette vue publique en expose un SOUS-ENSEMBLE, jamais une clé
      de plus.

    ``kwc`` et ``modules`` sont LUS du résultat SERVI
    (``selectors.puissance_et_modules`` : bloc ``pose``, repli
    ``production.total.kwc``). Sans résultat ils valent ``null``, JAMAIS
    ``0`` : publier un zéro ferait lire « toiture vide » là où rien n'a
    encore été calculé.
    """
    id = serializers.IntegerField(read_only=True)
    titre = serializers.CharField(read_only=True)
    statut = serializers.CharField(read_only=True)
    statut_libelle = serializers.SerializerMethodField()
    lead_id = serializers.IntegerField(read_only=True, allow_null=True)
    client_id = serializers.IntegerField(read_only=True, allow_null=True)
    devis_id = serializers.IntegerField(read_only=True, allow_null=True)
    appel_offre_id = serializers.IntegerField(read_only=True, allow_null=True)
    layout_hash = serializers.CharField(read_only=True, allow_blank=True)
    version_moteur = serializers.CharField(read_only=True, allow_blank=True)
    kwc = serializers.SerializerMethodField()
    modules = serializers.SerializerMethodField()
    liens = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    def get_statut_libelle(self, obj) -> str:
        libelle = getattr(obj, 'get_statut_display', None)
        if callable(libelle):
            return libelle()
        return str(getattr(obj, 'statut', '') or '')

    def _puissance(self, obj) -> dict:
        """ACAL275 — kWc et modules du résultat SERVI, lus UNE fois par objet."""
        from apps.calepinage.selectors import puissance_et_modules
        cache = self.__dict__.setdefault('_puissances', {})
        if id(obj) not in cache:
            cache[id(obj)] = puissance_et_modules(obj)
        return cache[id(obj)]

    def get_kwc(self, obj) -> float | None:
        return self._puissance(obj)['kwc']

    def get_modules(self, obj) -> int | None:
        return self._puissance(obj)['modules']

    def get_liens(self, obj) -> dict:
        """Les SORTIES du calepinage : aujourd'hui l'aperçu rendu.

        Lien présigné COURTE durée (1 h), comme les autres liens d'image du
        dépôt — jamais la clé de stockage brute. Sans rendu enregistré, ou si
        le stockage ne répond pas, la clé reste PRÉSENTE à ``null`` : une
        intégration ne doit jamais avoir à deviner si une clé manque parce
        qu'il n'y a pas d'image ou parce que le serveur l'a omise.
        """
        return {'apercu': _url_apercu_calepinage(obj)}


def _resultat_calepinage(obj):
    """Le résultat du moteur, TOUJOURS un dict (jamais ``None`` à lire)."""
    valeur = getattr(obj, 'resultat', None)
    return valeur if isinstance(valeur, dict) else {}


def _nombre_calepinage(valeur):
    """Un nombre RÉEL, ou ``None`` — jamais une valeur inventée, jamais 0."""
    if valeur is None or isinstance(valeur, bool):
        return None
    if isinstance(valeur, (int, float)):
        return float(valeur)
    return None


def _url_apercu_calepinage(obj):
    """ACAL314 (C-ACAL-019) — le chemin RELATIF du proxy Django de l'aperçu
    (``apps.calepinage.selectors.url_apercu_calepinage``), plus jamais une URL
    pré-signée portant l'hôte interne du magasin (``minio:9000``)."""
    from apps.calepinage.selectors import url_apercu_calepinage
    return url_apercu_calepinage(obj)


# ── CALX369 — le RÉSULTAT DE SIMULATION d'un calepinage, en lecture ────────

#: Le motif publié quand aucune simulation n'est servie (jamais simulée). Une
#: simulation PÉRIMÉE publie, elle, le motif du module, qui nomme la date du
#: calcul (CALX70).
MOTIF_RESULTAT_NON_SIMULE = (
    "Ce calepinage n'a pas été simulé : aucune production n'est publiée — "
    'les grandeurs valent null, jamais 0.')


class PublicPostePerteSerializer(serializers.Serializer):
    """CALX369 — UN poste de la chaîne de pertes, champ par champ.

    ``pourcentage`` vaut ``null`` quand l'étape a été OMISE (son ``motif`` dit
    pourquoi) ; ``gain`` est vrai pour une étape qui AJOUTE de l'énergie (le
    froid, par exemple) ; ``source`` dit d'où vient la valeur (``pvgis``,
    ``fiche``, ``saisie``, ``mesure``…) et vaut ``null`` pour un poste non
    sourcé — il est publié tel quel, jamais masqué.
    """
    code = serializers.CharField(read_only=True)
    libelle = serializers.CharField(read_only=True, allow_blank=True)
    pourcentage = serializers.FloatField(read_only=True, allow_null=True)
    source = serializers.CharField(read_only=True, allow_null=True)
    gain = serializers.BooleanField(read_only=True)
    motif = serializers.CharField(read_only=True, allow_blank=True)


class PublicCalepinageResultatSerializer(serializers.Serializer):
    """CALX369 — ``GET calepinages/<pk>/resultat/`` : serializer PLAT.

    Chaque champ qui sort est déclaré ci-dessous — la liste EST le contrat,
    et rien ne s'y ajoute parce qu'un bloc est apparu dans le résultat
    interne. Elle est un sous-ensemble renommé du contrat interne
    ``apps/calepinage/contract_samples/calepinage_resultat.json`` (plafond) :
    ni ``roof_layout``, ni pose/rangées, ni électrique, ni coût.

    * ``production_annuelle_kwh`` — l'énergie annuelle SIMULÉE, c'est-à-dire
      l'année médiane : c'est la même grandeur que ``p50_kwh``, publiée sous
      son nom métier (le résultat ne porte aucune autre énergie annuelle) ;
    * ``rendement_specifique_kwh_kwc`` — kWh produits par kWc installé ;
    * ``ratio_performance`` — le PR, en FRACTION (0,80 = 80 %) ;
    * ``p50_kwh``/``p75_kwh``/``p90_kwh`` — quantiles annuels ;
    * ``pertes`` — la chaîne de pertes réellement appliquée ;
    * ``calcule_le`` — l'horodatage enregistré PAR la simulation servie.

    Non simulé (ou simulation périmée) ⇒ ``simule`` faux, toutes les
    grandeurs à ``null`` (jamais ``0``), ``pertes`` à ``null`` et ``motif``
    dit pourquoi.
    """
    calepinage_id = serializers.IntegerField(read_only=True)
    simule = serializers.BooleanField(read_only=True)
    production_annuelle_kwh = serializers.FloatField(read_only=True,
                                                     allow_null=True)
    rendement_specifique_kwh_kwc = serializers.FloatField(read_only=True,
                                                          allow_null=True)
    ratio_performance = serializers.FloatField(read_only=True,
                                               allow_null=True)
    p50_kwh = serializers.FloatField(read_only=True, allow_null=True)
    p75_kwh = serializers.FloatField(read_only=True, allow_null=True)
    p90_kwh = serializers.FloatField(read_only=True, allow_null=True)
    pertes = PublicPostePerteSerializer(many=True, read_only=True,
                                        allow_null=True)
    calcule_le = serializers.CharField(read_only=True, allow_null=True)
    simulation_perimee = serializers.BooleanField(read_only=True)
    motif = serializers.CharField(read_only=True, allow_blank=True)
    # ACAL51 — champs ADDITIFS : la complétude de la simulation servie
    # (ACAL49, ``production.total.complete``/``mention``), lue, jamais
    # recalculée ici.
    complet = serializers.BooleanField(read_only=True, allow_null=True)
    mention_production = serializers.CharField(read_only=True,
                                               allow_blank=True)


def _texte_ou_null(valeur):
    texte = str(valeur).strip() if valeur is not None else ''
    return texte or None


def _postes_de_pertes_publics(servi):
    """La chaîne de pertes SERVIE, aplatie poste par poste.

    La cascade de la simulation (CALX147) fait foi : c'est elle qui a produit
    le P50. Un résultat plus ancien, sans cascade, publie la liste plate des
    postes saisis qu'il porte (forme CAL139). Aucun poste n'est inventé.
    """
    cascade = servi.get('cascade')
    etapes = cascade.get('etapes') if isinstance(cascade, dict) else None
    if isinstance(etapes, list) and etapes:
        return [{
            'code': str(etape.get('etape') or ''),
            'libelle': str(etape.get('libelle') or ''),
            'pourcentage': _nombre_calepinage(etape.get('perte_pct')),
            'source': _texte_ou_null(etape.get('source')),
            'gain': etape.get('gain') is True,
            'motif': str(etape.get('motif_omission') or ''),
        } for etape in etapes if isinstance(etape, dict)]
    postes = servi.get('pertes')
    if not isinstance(postes, list):
        return []
    return [{
        'code': str(poste.get('poste') or ''),
        'libelle': str(poste.get('libelle') or ''),
        'pourcentage': _nombre_calepinage(poste.get('pct')),
        'source': _texte_ou_null(poste.get('source')),
        'gain': False,
        'motif': '',
    } for poste in postes if isinstance(poste, dict)]


def resultat_calepinage_public(calepinage_id, servi):
    """Aplatit le résultat SERVI par le module (``selectors.resultat_servi``).

    ``simule`` est le verdict du module (CALX70 : vrai seulement si la
    production est un nombre ET que la simulation décrit encore ce toit) —
    il n'est jamais recalculé ici.
    """
    servi = servi if isinstance(servi, dict) else {}
    simule = servi.get('simule') is True
    production = servi.get('production') if simule else None
    total = production.get('total') if isinstance(production, dict) else None
    total = total if isinstance(total, dict) else {}

    # ACAL51 / D-ACAL-7 — une simulation INCOMPLÈTE (socle physique non
    # saisi) ne publie ni PR ni quantile : seul le P50 sort, avec sa mention
    # « borne haute ». ``complete`` est le verdict de la simulation servie.
    complet = total.get('complete') if simule else None
    complet = complet if isinstance(complet, bool) else None
    incomplet = complet is False

    def lire(cle):
        return _nombre_calepinage(total.get(cle)) if simule else None

    def lire_si_complet(cle):
        return None if incomplet else lire(cle)

    p50 = lire('p50_kwh')
    return {
        'calepinage_id': calepinage_id,
        'simule': simule,
        'production_annuelle_kwh': p50,
        'rendement_specifique_kwh_kwc': lire('specific_yield_kwh_kwc'),
        'ratio_performance': lire_si_complet('performance_ratio'),
        'p50_kwh': p50,
        'p75_kwh': lire_si_complet('p75_kwh'),
        'p90_kwh': lire_si_complet('p90_kwh'),
        'pertes': _postes_de_pertes_publics(servi) if simule else None,
        'calcule_le': (_texte_ou_null(servi.get('calcule_le'))
                       if simule else None),
        'simulation_perimee': servi.get('simulation_perimee') is True,
        'motif': ('' if simule and not servi.get('simulation_perimee') else
                  (str(servi.get('motif') or '').strip()
                   or MOTIF_RESULTAT_NON_SIMULE)),
        'complet': complet,
        'mention_production': (str(total.get('mention') or '').strip()
                               if simule else ''),
    }
