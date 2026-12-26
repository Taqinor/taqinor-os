import re
import copy
import operator
from functools import reduce

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.db.models import (
    ProtectedError, Count, Min, Max, Prefetch, Q, Func, QuerySet, TextField,
    Value,
)
from django.db.models.functions import Lower
from django.http import HttpResponse
from drf_spectacular.utils import extend_schema, extend_schema_view, inline_serializer
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework import filters, serializers, status
from rest_framework.decorators import action
from rest_framework.response import Response
from core.champs_stricts import ChaineStricte, DecimalStricte, MOTIF_NON_BLANC_SANS_NUL, MOTIF_SANS_NUL
from core.entite_scoping import EntiteScopeMixin
from ..openapi_helpers import (
    BINARY, DATE, DATE_OU_VIDE, ID_OU_VIDE, INT, LISTE, OBJET, P, PDF, STR, XLSX, QuantiteComptee, corps,
)
from ..utils.params import (
    ID_MAX, MOTIF_IDS, choix_ou_400, corps_objet, date_ou_400, entier_ou_400, etiquette_options_ou_400,
    id_corps, id_requete_ou_400, ids_requete_ou_400, valeur_unique_ou_400,
)
from core.idempotency import IdempotentCreateMixin  # ACNC24
from core.viewsets import CompanyScopedModelViewSet
from ..corps_achats import ProduitDecoupeCorps, valider_corps
from ..erreurs_achats import ConflitEtat, IntrouvableMetier
from ..models import Produit, Categorie, Fournisseur, MouvementStock, EmplacementStock, RegleCodeBarres
from ..serializers import ProduitSerializer, PrixFournisseurSerializer
from ..permissions import (MasqueAchatRapportsProduitMixin, MasquePrixVenteProduitMixin, PeutSupprimerStock,
                           PeutVoirPrixAchat, cache_prix_vente)  # D-ACAL-152
from apps.roles.permissions import DroitDeLaGrille, droits_de_la_grille  # ASEC70
from authentication.permissions import (
    LectureDuModule,
    IsAdminRole,
    IsResponsableOrAdmin,
    HasPermissionOrLegacy,
    HasPermissionAndRole,
)
import logging

logger = logging.getLogger(__name__)

READ_ACTIONS = ['list', 'retrieve']
WRITE_ACTIONS = ['create', 'update', 'partial_update']

# STKCAT25 — nombre MAXIMUM de lignes par liste de l'onglet « Utilisé dans »
# (devis / leads / chantiers). Rendu DANS la réponse (clé ``limite``) pour que
# l'écran puisse dire « les 20 plus récents » sans le deviner, et pour qu'un
# produit très utilisé ne rende jamais une page sans fin.
UTILISE_DANS_LIMITE = 20

# NOTE: ce module fait partie du découpage de l'ancien views.py monolithe
# (un module par ressource). Comportement et symboles inchangés : le
# package __init__ ré-exporte toutes les vues publiques.

# QG4 — la CRÉATION de produits est restreinte partout (REST, import de
# données, OCR — qui réutilise ce create) aux rôles Directeur et Commercial
# responsable (décision Reda). Seule l'action `create` est durcie : lecture,
# modification et suppression gardent leurs règles historiques.
PRODUIT_CREATE_PERMISSION = HasPermissionAndRole(
    'stock_creer', 'Directeur', 'Commercial responsable')

# PVSYNC — les SEULS champs produit dont un changement peut rendre FAUX un
# devis déjà rédigé, donc les seuls qui émettent ``core.events.produit_modifie``
# (règle fondateur 2026-08-18 : « modifier une référence propage aux devis ») :
#
#   * ``nom``        — c'est la DÉSIGNATION recopiée ligne à ligne dans le
#     devis ; renommer la référence laisse sinon les devis parler d'un produit
#     qui n'existe plus sous ce nom ;
#   * ``prix_vente`` — c'est le prix catalogue auquel une ligne NON NÉGOCIÉE a
#     été posée ;
#   * ``tva``, ``prix_fixe_ht``, ``prix_par_panneau_ht`` (ASTK89) — la TVA et
#     le barème forfaitaire (forfait / par panneau) chiffrent aussi les lignes
#     d'un devis : les corriger sans émettre laissait les brouillons faux
#     (l'abonné ventes les retarife, ASTK142 ; il ignore d'ici là les clés
#     qu'il ne sait pas encore lire).
#
# Volontairement ABSENTS : ``description`` / ``marque`` / ``garantie`` /
# ``garantie_mois`` / la fiche technique. Ce ne sont pas des oublis : le moteur
# de proposition les relit sur le PRODUIT au moment du rendu (fiches produit du
# PDF), donc ils se propagent DÉJÀ sans qu'aucune ligne n'ait à être réécrite —
# les émettre ne ferait que réveiller une tâche Celery pour ne rien changer.
CHAMPS_PRODUIT_SUIVIS_DEVIS = (
    'nom', 'prix_vente', 'tva', 'prix_fixe_ht', 'prix_par_panneau_ht')

# ASTK87 — champs NON copiés par ``dupliquer`` (le reste de
# ``Produit._meta.concrete_fields`` l'est). Chaque entrée a sa raison : identité
# (id), société (posée côté serveur), nom (fourni), identifiants uniques
# (sku, code_barres), stock physique propre (quantite_stock), un clone naît
# actif (is_archived), horodatages auto, photo (pointeur vers UNE pièce jointe
# — jamais partagée entre deux produits).
CHAMPS_DUPLICATION_EXCLUS = frozenset({
    'id', 'company', 'nom', 'sku', 'code_barres', 'quantite_stock',
    'is_archived', 'date_creation', 'date_mise_a_jour', 'photo',
    # D-ACAL-169 — un clone n'est JAMAIS un second panneau par défaut (au plus
    # un par société, contrainte de base) : il naît à False.
    'panneau_par_defaut',
})


def _params_bulk(donnees):
    """ERR fuzz (produits/bulk) — paramètres d'action validés AVANT le service :
    un objet/liste (``categorie_id: {}``), une marque non texte ou trop longue,
    une garantie hors entier PostgreSQL levaient TypeError/AttributeError/
    DataError (500) ; chacun répond 400 nommant le champ. Les chaînes que
    l'écran envoie (``"12"``, ``""``) restent acceptées."""
    from rest_framework.exceptions import ValidationError
    params = {cle: donnees.get(cle) for cle in (
        'mode', 'valeur', 'garantie_mois', 'garantie_production_mois',
        'categorie_id', 'marque') if cle in donnees}
    for cle, valeur in params.items():
        if isinstance(valeur, (dict, list, bool)):
            raise ValidationError({cle: ['Valeur simple attendue.']})
    # CI #997 fuzz (2) — mode/valeur/marque : textes NON nuls (le schéma ne les
    # déclare pas nullables) ; mode non blanc ; valeur = décimal-chaîne publié
    # (un nombre JSON était lu) — contrôlés quelle que soit l'action.
    for cle in ('mode', 'valeur', 'marque'):
        if cle in params and not isinstance(params[cle], str):
            raise ValidationError({cle: ['Texte attendu.']})
    if 'mode' in params and not params['mode'].strip():
        raise ValidationError({'mode': ['Ce champ ne peut être vide.']})
    if 'valeur' in params:
        VALEUR_BULK.run_validation(params['valeur'])
    if len(params.get('marque') or '') > 100:
        raise ValidationError({'marque': ['100 caractères au plus.']})
    for cle in ('garantie_mois', 'garantie_production_mois'):
        if cle in params:
            params[cle] = entier_ou_400(params[cle], cle, mini=0, maxi=2147483647)
    if params.get('categorie_id') not in (None, '', 'null'):
        params['categorie_id'] = entier_ou_400(params['categorie_id'], 'categorie_id', maxi=2147483647)
    return params


#: Valeur d'une édition de prix en masse : décimal-chaîne (l'écran envoie le
#: texte saisi), le MÊME champ publie le schéma et valide le corps.
VALEUR_BULK = DecimalStricte(max_digits=12, decimal_places=2, required=False)

#: Ligne d'un comptage d'inventaire : produit NOMMÉ (id 1..ID_MAX) et quantité
#: comptée (``QuantiteComptee``), les deux requis.
LIGNE_INVENTAIRE = corps('ProduitInventaireLigneCorps',
                         produit=serializers.IntegerField(min_value=1, max_value=ID_MAX),
                         quantite_comptee=QuantiteComptee())


from .fournisseur_scm import ScmProduitTcoMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
from .negoce import AtpProduitMixin  # noqa: E402 — fin de module (anti-cycle) (D-ENF22)
from .promis import QuantitesProduitMixin  # noqa: E402 — fin de module (anti-cycle)


def _texte_champ(valeur):
    """PVSYNC — valeur de champ rendue en CHAÎNE pour le payload d'événement.

    Un ``Decimal`` traverserait mal une file Celery (JSON) et un ``None`` doit
    rester distinguable d'une chaîne vide côté abonné.
    """
    return '' if valeur is None else str(valeur)


def _instantane_suivi(produit):
    """ASTK88 — instantané AVANT des champs suivis par les devis."""
    return {champ: getattr(produit, champ, None)
            for champ in CHAMPS_PRODUIT_SUIVIS_DEVIS}


def _champs_modifies(avant, produit):
    """ASTK88 — calcul UNIQUE des champs suivis qui ont changé :
    ``{champ: [ancien, nouveau]}`` (textes), vide si rien n'a bougé. Partagé
    par l'édition unitaire (``perform_update``) et l'édition en masse
    (``services.apply_product_bulk``)."""
    champs = {}
    for champ in CHAMPS_PRODUIT_SUIVIS_DEVIS:
        apres = getattr(produit, champ, None)
        if avant[champ] != apres:
            champs[champ] = [_texte_champ(avant[champ]),
                             _texte_champ(apres)]
    return champs


def emettre_produit_modifie(produit, champs, company, user):
    """ASTK88 — annonce ``produit_modifie`` sur le bus (best-effort : un
    abonné en panne ne bloque jamais l'écriture). Sans champ modifié : rien."""
    if not champs:
        return
    try:
        from core.events import produit_modifie
        produit_modifie.send(
            sender=Produit, produit=produit, company=company, user=user,
            champs=champs)
    except Exception:  # noqa: BLE001 — jamais bloquant pour l'écriture (D-ENF22-BLE001)
        logger.warning("produit.emettre_produit_modifie : erreur ignorée (mode dégradé)", exc_info=True)


def _sans_accents(expression):
    """STKCAT27 — `public.f_unaccent(<expression>)`.

    L'enveloppe IMMUTABLE posée par la migration 0148. La MÊME expression est
    appliquée des DEUX côtés de la comparaison (colonne et terme saisi), et
    elle est écrite EXACTEMENT comme l'expression indexée — `f_unaccent(lower(
    <colonne>))` — pour que l'index GIN trigramme soit utilisable.
    """
    return Func(expression, function='public.f_unaccent',
                output_field=TextField())


class RechercheProduitSansAccents(filters.SearchFilter):
    """STKCAT27 — `?search=` insensible aux accents, SI la base le permet.

    « cable » trouve « Câble solaire 6mm² ». La sémantique de DRF est
    conservée telle quelle : les termes sont découpés par
    ``SearchFilter.get_search_terms`` (guillemets compris), chaque terme est
    cherché en OU sur tous les ``search_fields``, et les termes sont combinés
    en ET — « deye hybride » continue d'exiger les deux mots.

    DÉGRADATION GRACIEUSE, C'EST LE CŒUR DE LA TÂCHE : dès que les extensions
    (ou l'enveloppe) manquent — rôle de base sans droit `CREATE EXTENSION`,
    SQLite dans un test —, on rend la main à ``SearchFilter`` et le
    comportement redevient celui d'aujourd'hui, à l'octet près. Idem pour les
    deux cas particuliers que DRF gère et qu'on ne réimplémente PAS : un
    ``search_fields`` préfixé (`^`, `=`, `@`, `$`) et le dédoublonnage des
    jointures plusieurs-à-plusieurs.

    La sonde n'est faite QUE s'il y a un terme de recherche : une liste
    produits sans `?search=` n'exécute pas une requête de plus, donc le budget
    de `docs/query-budgets.yml` est intact.
    """

    def filter_queryset(self, request, queryset, view):
        if '\x00' in request.query_params.get(self.search_param, ''):
            # ENF11 — terme à caractère nul : le parent (rendu tolérant par
            # ``core.parametres_requete``) ne désigne aucune ligne.
            return super().filter_queryset(request, queryset, view)
        champs = self.get_search_fields(view, request)
        termes = self.get_search_terms(request)
        if not champs or not termes:
            return queryset
        if any(str(champ)[:1] in self.lookup_prefixes for champ in champs):
            return super().filter_queryset(request, queryset, view)
        if self.must_call_distinct(queryset, champs):
            return super().filter_queryset(request, queryset, view)

        from ..selectors import recherche_sans_accents_disponible
        if not recherche_sans_accents_disponible():
            return super().filter_queryset(request, queryset, view)

        # `alias()` et non `annotate()` : l'expression sert UNIQUEMENT à
        # filtrer, elle ne doit ni entrer dans le SELECT ni, surtout, dans le
        # GROUP BY du chemin `?show_archived=true` (qui agrège des Count).
        alias_par_champ = {
            str(champ): '_stkcat27_ua_%d' % rang
            for rang, champ in enumerate(champs)
        }
        qs = queryset.alias(**{
            alias: _sans_accents(Lower(champ))
            for champ, alias in alias_par_champ.items()
        })
        # Terme comparé via `__contains` (et non `icontains`) : les deux côtés
        # sont DÉJÀ passés par `lower()`, une seconde mise en casse par DRF
        # ferait diverger l'expression de celle de l'index. Les jokers `%` et
        # `_` tapés par l'utilisateur restent échappés par Django lui-même
        # (`pattern_esc` du backend PostgreSQL s'applique aux membres droits
        # qui sont des expressions), donc la parité avec `icontains` tient.
        conditions = [
            reduce(operator.or_, [
                Q(**{'%s__contains' % alias:
                     _sans_accents(Value(terme.lower()))})
                for alias in alias_par_champ.values()
            ])
            for terme in termes
        ]
        return qs.filter(reduce(operator.and_, conditions))


def _references_vivantes(produit, exclure=(), avec_protegees=True):
    """ASTK81 — relations inverses VIVANTES d'un produit (C-ASTK-017).

    Parcourt les relations inverses avec le collecteur Django
    (``NestedObjects``, celui de l'admin) — jamais une liste de modèles écrite
    à la main — et compte, par modèle, ce qu'une suppression détacherait
    (``SET_NULL``), supprimerait en cascade (``CASCADE``) ou refuserait
    (``PROTECT``, si ``avec_protegees``). Les modèles de ``exclure`` (classes)
    et le produit lui-même ne comptent pas. Retourne ``{(verbose_name,
    verbose_name_plural): nombre}``, vide si le produit n'est référencé par
    rien. Jumeau unique de ``destroy`` et ``force_delete``.
    """
    from django.contrib.admin.utils import NestedObjects
    from django.db import router
    collector = NestedObjects(using=router.db_for_write(Produit))
    collector.collect([produit])
    comptes = {}

    def _ajoute(modele, nombre):
        if modele._meta.model_name in ('produit', 'profilarticle') or modele in exclure or not nombre:
            return
        cle = (str(modele._meta.verbose_name),
               str(modele._meta.verbose_name_plural))
        comptes[cle] = comptes.get(cle, 0) + nombre

    for modele, objets in collector.model_objs.items():
        _ajoute(modele, len(objets))
    # Django 5 : `field_updates[(champ, valeur)]` est une LISTE de lots, chaque
    # lot étant un QuerySet (SET_NULL/SET_DEFAULT) ou une liste d'instances.
    for (_champ, _valeur), lots in collector.field_updates.items():
        for lot in lots:
            if isinstance(lot, QuerySet):
                _ajoute(lot.model, lot.count())
                continue
            for modele in {o.__class__ for o in lot}:
                _ajoute(modele, sum(1 for o in lot if o.__class__ is modele))
    if avec_protegees:
        for modele in {o.__class__ for o in collector.protected}:
            _ajoute(modele, sum(
                1 for o in collector.protected if o.__class__ is modele))
    return comptes


def _texte_references(comptes):
    """« 1 réservation de chantier, 2 lignes de bon de commande… »."""
    def _minuscule(nom):
        # En milieu de phrase : « 1 réservation de stock », pas « Réservation ».
        return nom[:1].lower() + nom[1:]

    return ', '.join(
        f'{n} {_minuscule(singulier if n == 1 else pluriel)}'
        for (singulier, pluriel), n in sorted(comptes.items()))


@extend_schema_view(list=extend_schema(parameters=[P('categorie', STR, False,
                                                     'Id(s) de catégorie, séparés par virgule'),
                                                   P('show_archived', STR, False,
                                                     'true pour inclure les produits archivés', ['true', 'false']),
                                                   P('entite', ID_OU_VIDE, False,
                                                     'Filtre optionnel par entité juridique (NTADM2)'),
                                                   P('etat', STR, False, 'État de stock de l\'article',
                                                     ['a_commander', 'bas_en_route', 'bon',
                                                      'seuil_a_definir']),
                                                   P('emplacement', INT, False,
                                                     'Id d\'un lieu : seuls les articles présents dans ce lieu')]))
class ProduitViewSet(QuantitesProduitMixin, MasquePrixVenteProduitMixin,  # D-ACAL-152 — prix de vente masqués
                     MasqueAchatRapportsProduitMixin, ScmProduitTcoMixin, AtpProduitMixin, EntiteScopeMixin,
                     IdempotentCreateMixin, CompanyScopedModelViewSet):
    # YOPSB13 — le FournisseurSerializer imbriqué (ProduitSerializer.fournisseur)
    # lit contacts.all() + nb_produits/nb_bons_commande (repli .count()) PAR
    # ligne : N+1. On précharge le fournisseur avec les mêmes annotations que
    # FournisseurViewSet + ses contacts → nombre de requêtes fixe quel que soit
    # le nombre de produits.
    # PVOND — `fiche_technique` (OneToOne) est préchargée : le bloc
    # `specs_solaire` du serializer la lit sur CHAQUE ligne (contrat onduleur +
    # appariement batterie). Sans ce select_related, la liste catalogue ferait
    # une requête par produit.
    # APRF32 — `company` et `unite` chargés avec la ligne : le sérialiseur lit
    # `obj.unite` / `obj.company` (libellé d'unité) sans requête par produit.
    queryset = Produit.objects.select_related(
        'profil_stock', 'categorie', 'fiche_technique', 'company', 'unite'
    ).prefetch_related(
        Prefetch(
            'fournisseur',
            queryset=Fournisseur.objects.annotate(
                nb_produits_annot=Count('produits', distinct=True),
                nb_bons_commande_annot=Count('bons_commande', distinct=True),
            ).prefetch_related('contacts'),
        ),
    ).all()
    serializer_class = ProduitSerializer
    # STKCAT27 — `RechercheProduitSansAccents` EST un `SearchFilter` : mêmes
    # `search_fields`, même découpage des termes, même schéma OpenAPI. Il ne
    # change la requête que si la base porte `unaccent` + `pg_trgm` +
    # l'enveloppe `public.f_unaccent` ; sinon il délègue au parent.
    filter_backends = [RechercheProduitSansAccents, filters.OrderingFilter]
    search_fields = ['nom', 'sku', 'description', 'categorie__nom']
    ordering_fields = [
        'nom', 'quantite_stock', 'prix_vente', 'date_creation', 'disponible'
    ]
    ordering = ['nom']

    parser_classes = [JSONParser]

    def get_permissions(self):
        # Écritures Stock : permission ERP granulaire (rôles fins type
        # « Commerciale » = lecture seule) avec comportement historique
        # pour les comptes hérités sans rôle fin.
        if self.action in READ_ACTIONS + [
                'export_xlsx', 'resolve', 'previsionnel', 'tracer',
                'casiers', 'plan_picking',
                'classe_abc', 'tracabilite',
                # PVCOMPAT — `compatibilites` est LECTURE SEULE et ne rend
                # AUCUN prix (que des grandeurs électriques et des verdicts) :
                # même garde `LectureDuModule` que `previsionnel`. Ce cas explicite
                # est OBLIGATOIRE — `get_permissions` prime sur le
                # `permission_classes` de l'@action, sinon repli IsAdminRole.
                'compatibilites',
                # STKCAT25 — `utilise-dans` est LECTURE SEULE et ne rend AUCUN
                # prix d'achat ni marge (des références de devis/leads/
                # chantiers déjà visibles dans leur propre module, chacun avec
                # SA portée rejouée). Même garde `LectureDuModule` que
                # `compatibilites` — ce cas explicite est OBLIGATOIRE :
                # `get_permissions` prime sur le `permission_classes` de
                # l'@action, sinon repli IsAdminRole.
                'utilise_dans',
                # NTDST10 — `atp` est LECTURE SEULE (aucun prix, aucun coût).
                'atp', 'promis', 'compteurs',
                # NTRET17 — étiquette PRIX de rayon : impression, LECTURE
                # SEULE, jamais de prix d'achat (même garde qu'`etiquettes`).
                'etiquettes_prix',
                # CCAT8 — « Prêt pour le devis C&I » : LECTURE SEULE, jamais de prix.
                'pret_devis_ci',
                # CCAT13 — idem pour le volet agricole (pompage).
                'pret_devis_agricole',
                # CCAT16 — idem pour le volet résidentiel.
                'pret_devis_residentiel']:
            # XSTK3/XSTK4 — `resolve` (scan code-barres/GS1) est LECTURE
            # SEULE, accessible à tout rôle authentifié — même garde que
            # `@action(permission_classes=[LectureDuModule])` sur l'action
            # (`get_permissions` prime sur le `permission_classes` de
            # l'@action, d'où ce cas explicite — sinon repli IsAdminRole).
            # ZSTK3 — `previsionnel` est LECTURE SEULE, même garde.
            # XSTK7 — `tracer` (rapport de traçabilité) est LECTURE SEULE,
            # même garde. ASEC70 — l'export applique EN PLUS `stock_export`.
            return [LectureDuModule(), *droits_de_la_grille(self, export_xlsx=[DroitDeLaGrille('stock_export')])]
        elif self.action in ('create', 'dupliquer'):
            # QG4 — création réservée à Directeur + Commercial responsable.
            # QP2 — le clone (`dupliquer`) EST une création : même garde. Ce
            # `get_permissions` prime sur le `permission_classes` de l'action,
            # donc la garde DOIT être posée ici (sinon repli IsAdminRole).
            return [PRODUIT_CREATE_PERMISSION()]
        elif self.action in WRITE_ACTIONS + [
                'bulk', 'rebuter', 'decoupes', 'photo']:
            # XSTK16/ADRG45 — rebut et découpe sont des MOUVEMENTS (`stock_mouvement`) ; `get_permissions`
            # prime sur le `permission_classes` de l'@action (sinon repli IsAdminRole).
            # APX18 — `photo` (poser/retirer la photo produit) EST une écriture catalogue :
            # même garde `stock_modifier` (sinon repli IsAdminRole, photo impossible).
            return [HasPermissionOrLegacy('stock_mouvement' if self.action in ('rebuter', 'decoupes')
                                          else 'stock_modifier')()]
        elif self.action in ('destroy', 'force_delete'):  # ADRG44 : destroy suit `stock_supprimer`
            return [PeutSupprimerStock() if self.action == 'destroy' else IsAdminRole()]
        elif self.action == 'emplacements':
            # AAPV74 (rejeu 08/11) — la ventilation par emplacement alimente le
            # dialogue « Transférer » : même droit que le transfert lui-même
            # (`stock_mouvement`, cf. TransfertStockViewSet). Aucun prix ni
            # valorisation dans la réponse (`stock_breakdown`), donc rien à
            # masquer. Cas explicite OBLIGATOIRE (sinon repli IsAdminRole →
            # un responsable ne voyait que « dispo 0 »).
            return [HasPermissionOrLegacy('stock_mouvement')()]
        elif self.action in ('prix_fournisseurs', 'historique_prix'):
            # AUD213 — cette action ne renvoie QUE des prix d'ACHAT (et leurs
            # paliers) : même gate `prix_achat_voir` que le ViewSet dédié et
            # que le champ `prix_achat` de `ProduitSerializer`. Sans ce cas
            # explicite elle retombait sur `IsAdminRole` (`get_permissions`
            # prime sur le `permission_classes` de l'@action), qu'un rôle
            # « roles_gerer » SANS `prix_achat_voir` franchissait.
            # NTP2P18 — `historique_prix` porte le même risque (prix reçus
            # historiques), même garde.
            return [HasPermissionOrLegacy('prix_achat_voir')()]
        elif self.action in (
                'analyse_achats', 'analyse_achats_export_xlsx',
                'analyse_achats_pdf',
                # NTSCM26 — le TCO expose des COÛTS internes (prix d'achat,
                # coût qualité) : jamais ouvert au-delà de responsable/admin.
                'comparer_tco'):
            # XPUR24/ZPUR9 — tableau de bord + rapport imprimable achats :
            # Admin/Responsable uniquement (get_permissions prime sur le
            # permission_classes de l'@action, d'où ce cas explicite —
            # sinon repli IsAdminRole). ERR-STK-PRIX-ACHAT-3-ROUTES — montants
            # et prix d'achat (prix_nu, engagements) : `prix_achat_voir` EN PLUS.
            return [IsResponsableOrAdmin(), PeutVoirPrixAchat()]
        # XSTK10 — `rapport_pertes` reste admin-only (valeur d'achat
        # interne, jamais client-facing) via le repli ci-dessous.
        return [IsAdminRole()]

    def get_queryset(self):
        # CI #997 fuzz — ``?entite=null`` était ignoré en silence (filtre NTADM2) : 400.
        id_requete_ou_400(self.request, 'entite')
        qs = super().get_queryset()
        # ── STKCAT6 — filtre MANUEL par CATÉGORIE (`?categorie=<id[,id]>`) ──
        # Posé JUSTE APRÈS le scoping société de ``super()`` (donc avant les
        # trois sorties ci-dessous) : il vaut pour la liste normale comme pour
        # la vue archivée. Le filtrage est MANUEL, comme partout dans cette app
        # (patron de ``qualite_reception.get_queryset``) — un
        # ``filterset_fields`` serait un NO-OP SILENCIEUX ici, aucun
        # ``DjangoFilterBackend`` n'étant monté sur ce viewset.
        # Liste séparée par des virgules acceptée (patron de l'action
        # ``etiquettes``), et une valeur NON NUMÉRIQUE est simplement IGNORÉE :
        # ``categorie_id=<texte>`` lèverait un ``ValueError`` → 500 sur un
        # paramètre d'URL mal tapé, ce qu'un filtre de confort ne doit jamais
        # faire.
        categories = self.request.query_params.getlist('categorie')
        if len(categories) == 1 and ',' in categories[0]:
            categories = categories[0].split(',')
        categories = [c for c in (str(x).strip() for x in categories)
                      if c.isascii() and c.isdigit()]
        if categories:
            qs = qs.filter(categorie_id__in=categories)
        if choix_ou_400(self.request.query_params.get('show_archived'),
                        'show_archived', ('true', 'false')) == 'true':
            return qs.annotate(
                nb_mouvements=Count('mouvements'),
                premiere_date_mouvement=Min('mouvements__date'),
                derniere_date_mouvement=Max('mouvements__date'),
            )
        if self.action in ('force_delete', 'unarchive'):
            return qs  # archived products must be visible for these actions
        return qs.filter(is_archived=False)

    def perform_update(self, serializer):
        """PVSYNC — écrit le produit, PUIS annonce ce qui a changé sur le bus.

        L'événement ``core.events.produit_modifie`` est émis ICI, au point de
        mise à jour REST, et JAMAIS depuis un ``post_save`` de modèle : un
        signal de modèle partirait aussi sur les écritures internes (mouvement
        de stock qui rafraîchit ``quantite_stock``, recatégorisation du seeder,
        migration de données) et ferait resynchroniser des devis pour rien.

        L'instantané AVANT est pris sur l'instance encore non écrite ; le
        payload transporte l'avant ET l'après, parce qu'une fois la référence
        réécrite, plus personne ne peut distinguer une ligne de devis restée AU
        PRIX CATALOGUE d'une ligne dont le prix a été négocié.

        Best-effort : l'émission ne peut pas faire échouer l'enregistrement du
        produit (un abonné en panne ne doit pas bloquer le magasinier).

        ASTK88 : l'édition EN MASSE (action ``bulk``) passe par
        ``services.apply_product_bulk`` et émet le MÊME événement, avec le même
        calcul (``_champs_modifies``) — la variation de prix en masse recale
        les devis comme l'édition unitaire.
        """
        avant = _instantane_suivi(serializer.instance)
        if serializer.validated_data.get('is_archived') and not serializer.instance.is_archived:
            from ..services import motif_archivage_refuse  # AAPV19
            motif = motif_archivage_refuse(serializer.instance)
            if motif:
                raise ConflitEtat({'detail': motif})
        # L'écriture PASSE PAR ``super()`` : c'est lui qui force la société côté
        # serveur (``TenantMixin.perform_update``). Sauvegarder soi-même ici
        # défairait cette garde d'isolation.
        super().perform_update(serializer)
        produit = serializer.instance
        # rien de significatif n'a bougé : aucun événement (helper ASTK88)
        emettre_produit_modifie(
            produit, _champs_modifies(avant, produit),
            getattr(self.request.user, 'company', None),
            getattr(self.request, 'user', None))

    @extend_schema(responses={204: None, 200: corps(
        'ProduitArchiveReponse', archived=serializers.BooleanField(),
        detail=serializers.CharField(), nb_mouvements=serializers.IntegerField())})
    def destroy(self, request, *args, **kwargs):
        produit = self.get_object()
        from ..services import motif_archivage_refuse  # AAPV19 — stock ≠ 0 : refus
        motif = motif_archivage_refuse(produit)
        if motif:
            return Response({'detail': motif}, status=status.HTTP_409_CONFLICT)
        # ASTK81 — un produit référencé par une relation vivante (réservation
        # chantier, ligne BCF, conditionnement…) est ARCHIVÉ, jamais supprimé :
        # plus de donnée détachée (SET_NULL) ni effacée en cascade.
        comptes = _references_vivantes(produit)
        if not comptes:
            try:
                return super().destroy(request, *args, **kwargs)
            except ProtectedError:
                comptes = _references_vivantes(produit)
        nb = produit.mouvements.count()
        produit.is_archived = True
        produit.save(update_fields=['is_archived'])
        raison = _texte_references(comptes) or f'{nb} mouvement(s) de stock'
        return Response(
            {
                'archived': True,
                'detail': (
                    f'Ce produit a été archivé : il est référencé par '
                    f'{raison}. L\'historique est conservé.'
                ),
                'nb_mouvements': nb,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(request=corps('ProduitBulkCorps', action=serializers.ChoiceField(choices=['set_price',
                                                                                             'set_warranty',
                                                                                             'set_category',
                                                                                             'set_brand']),
                                 ids=serializers.ListField(child=serializers.IntegerField(), min_length=1),
                                 mode=serializers.CharField(required=False, help_text='percent ou fixed'),
                                 valeur=VALEUR_BULK,
                                 garantie_mois=serializers.IntegerField(required=False, allow_null=True, min_value=0,
                                                                        max_value=2147483647),
                                 garantie_production_mois=serializers.IntegerField(
                                     required=False, allow_null=True, min_value=0, max_value=2147483647),
                                 categorie_id=serializers.IntegerField(required=False, allow_null=True),
                                 marque=ChaineStricte(required=False, allow_blank=True, max_length=100)),
                   responses=OBJET)
    @action(detail=False, methods=['post'], url_path='bulk',
            permission_classes=[HasPermissionOrLegacy('stock_modifier')])
    def bulk(self, request):
        """Édition en masse d'une sélection de produits (prix %/fixe, garantie,
        catégorie, marque). Le prix d'achat n'est jamais modifié."""
        from ..services import BULK_ACTIONS, apply_product_bulk
        donnees = corps_objet(request)  # corps non objet -> 400 (ERR fuzz)
        op = donnees.get('action')
        ids = donnees.get('ids') or []
        if not isinstance(op, str) or op not in BULK_ACTIONS:  # {} : TypeError (500)
            return Response({'detail': 'Action en masse inconnue.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if not isinstance(ids, list) or not ids:
            return Response({'detail': 'Sélectionnez au moins un produit.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # ERR fuzz : un id non entier ({}, liste…) levait TypeError (500) ;
        # CI #997 fuzz (2) : entier JSON seulement (``null``/``"5"`` lus).
        if any(isinstance(i, bool) or not isinstance(i, int) for i in ids):
            return Response({'detail': 'Identifiants entiers attendus.'},
                            status=status.HTTP_400_BAD_REQUEST)
        # ASTK20 (D-ASTK-3) — la variation de prix en masse = écriture du prix
        # catalogue : même helper que ProduitSerializer (jumeau unique).
        from ..serializers import peut_modifier_prix_catalogue
        if op == 'set_price' and not peut_modifier_prix_catalogue(
                request.user):
            return Response(
                {'detail': ("Permission « catalogue_prix_modifier » requise "
                            "pour modifier le prix catalogue (prix_vente).")},
                status=status.HTTP_403_FORBIDDEN)
        try:
            # ACNC24 — tout-ou-rien (une transaction) et rejouable sans cumul (Idempotency-Key).
            reponse = self._avec_idempotence(request, lambda: Response(transaction.atomic(apply_product_bulk)(
                company=request.user.company, user=request.user, ids=ids, op=op, params=_params_bulk(donnees))),
                suffixe='bulk')
        except IntrouvableMetier as exc:  # catégorie inconnue : ressource absente (404)
            return Response({'detail': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({'detail': str(exc)},
                            status=status.HTTP_400_BAD_REQUEST)
        return reponse

    @extend_schema(request=corps('ProduitInventaireCorps', motif=serializers.CharField(required=False,
                                                                                       allow_blank=True,
                                                                                       allow_null=True),
                                 lignes=serializers.ListField(child=LIGNE_INVENTAIRE, min_length=1)),
                   responses=OBJET)
    @action(detail=False, methods=['post'], url_path='inventaire',
            permission_classes=[IsAdminRole])
    def inventaire(self, request):
        """N16 — inventaire physique : pose un comptage par produit et publie
        l'écart en ajustement de stock (audité). Réservé admin.

        Corps : {"motif": <str>, "lignes": [{"produit": <id>,
                 "quantite_comptee": <int>}]}.
        """
        from ..services import apply_inventory_count
        donnees = corps_objet(request)  # CI #997 fuzz : `[null, null]` -> 400
        lignes = donnees.get('lignes') or []
        if not isinstance(lignes, list) or not lignes:
            return Response({'detail': 'Aucune ligne de comptage fournie.'},
                            status=status.HTTP_400_BAD_REQUEST)
        motif = donnees.get('motif')
        # api-fuzz-full 41773314544 : un NUL atteignait la note du mouvement (500).
        if motif is not None and (not isinstance(motif, str) or '\x00' in motif):
            raise serializers.ValidationError({'motif': ['Texte sans caractère nul attendu.']})
        # CI #997 fuzz (4) — chaque ligne est un objet qui NOMME son produit (clé
        # requise du schéma publié) ; la quantité est contrôlée par le service.
        if any(not isinstance(lg, dict) or id_corps(lg.get('produit')) is None for lg in lignes):
            raise serializers.ValidationError({'lignes': ['Produit : identifiant entier attendu.']})
        result = apply_inventory_count(
            company=request.user.company, user=request.user,
            motif=motif, lignes=lignes)
        return Response(result)

    @extend_schema(request=corps('ProduitExportXlsxCorps',
                                 ids=serializers.ListField(child=serializers.IntegerField(),
                                                           min_length=1)), responses={XLSX: BINARY})
    @action(detail=False, methods=['post'], url_path='export-xlsx',
            permission_classes=[LectureDuModule, DroitDeLaGrille('stock_export')])
    def export_xlsx(self, request):
        """Exporte une sélection de produits en .xlsx (prix d'achat exclu)."""
        from ..services import export_products_xlsx
        ids = (request.data.get('ids') or []
               if isinstance(request.data, dict) else [])
        if (not isinstance(ids, list) or not ids or any(
                isinstance(i, bool) or not isinstance(i, int) for i in ids)):
            return Response({'detail': 'Sélectionnez au moins un produit.'},
                            status=status.HTTP_400_BAD_REQUEST)
        produits = (Produit.objects.filter(company=request.user.company, id__in=ids)
                    .select_related('categorie').order_by('nom'))
        return export_products_xlsx(produits, sans_prix_vente=cache_prix_vente(request))  # D-ACAL-152

    @extend_schema(responses=OBJET)
    @action(detail=False, methods=['get'], url_path='valorisation',
            permission_classes=[IsAdminRole])
    def valorisation(self, request):
        """N18 — valorisation du stock par emplacement au coût moyen d'achat.
        INTERNE (admin) — les prix d'achat ne sont jamais client-facing."""
        from ..services import stock_valuation_by_location
        return Response(stock_valuation_by_location(request.user.company))

    @extend_schema(responses={XLSX: BINARY})
    @action(detail=False, methods=['get'], url_path='valorisation-xlsx',
            permission_classes=[IsAdminRole])
    def valorisation_xlsx(self, request):
        """Export Excel de la valorisation du stock (admin/INTERNE) —
        les prix d'achat/coûts ne sont jamais client-facing."""
        from ..exports_valorisation import export_valorisation_selon_droit  # STK1 : coûts selon le droit
        return export_valorisation_selon_droit(request)

    @extend_schema(parameters=[P('date', DATE, True, 'Date de valorisation (AAAA-MM-JJ)')], responses=OBJET)
    @action(detail=False, methods=['get'], url_path='valorisation-a-date',
            permission_classes=[IsAdminRole])
    def valorisation_date(self, request):
        """XSTK13 — valorisation du stock reconstruite à une date passée
        (CGNC). Paramètre requis : ``date`` (YYYY-MM-DD). INTERNE (admin)."""
        from datetime import datetime
        from ..services import valorisation_a_date
        raw = request.query_params.get('date')
        if not raw:
            return Response({'detail': 'Paramètre "date" requis (YYYY-MM-DD).'},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            date = datetime.strptime(raw, '%Y-%m-%d').date()
        except ValueError:
            return Response({'detail': 'Date invalide (attendu YYYY-MM-DD).'},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(valorisation_a_date(request.user.company, date))

    @extend_schema(request=ProduitDecoupeCorps,
                   responses={200: corps('ProduitDecoupeReponse', reference=serializers.CharField(),
                                         valeur_transferee=serializers.CharField(),
                                         cout_unitaire=serializers.CharField(),
                                         produit_source_quantite_stock=serializers.IntegerField(),
                                         produit_cible_quantite_stock=serializers.IntegerField(),
                                         numero_lot=serializers.CharField(allow_null=True))})
    @action(detail=False, methods=['post'], url_path='decoupes',  # headless: D-ENF15-STOCK-22
            permission_classes=[HasPermissionOrLegacy('stock_mouvement')])
    def decoupes(self, request):
        """XSTK16 — découpe/reconditionnement : débite `produit_source` et
        crédite `produit_cible` (peut être le même SKU) en transférant la
        valeur au coût moyen. Corps : {"produit_source", "quantite_consommee",
        "produit_cible", "quantite_produite", "emplacement" (optionnel),
        "lot_source" (optionnel, id LotEntrepot)}. Réponse 200 (jamais 201 :
        aucune ressource n'est créée sous une URL). Produit/lot/emplacement
        inconnu : 404 ; stock ou lot insuffisant : 409."""
        from ..services import decouper_produit
        company = request.user.company
        saisie = valider_corps(ProduitDecoupeCorps, request)
        source = Produit.objects.filter(company=company, id=saisie['produit_source']).first()
        cible = Produit.objects.filter(company=company, id=saisie['produit_cible']).first()
        if source is None or cible is None:
            return Response(
                {'detail': 'Produit source ou cible introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
        lot_source = None
        if saisie.get('lot_source'):
            from ..models import LotEntrepot
            lot_source = LotEntrepot.objects.filter(
                company=company, id=saisie['lot_source']).first()
            if lot_source is None:
                return Response(
                    {'detail': 'Lot source introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
        emplacement = None
        if saisie.get('emplacement'):
            emplacement = EmplacementStock.objects.filter(
                company=company, id=saisie['emplacement']).first()
            if emplacement is None:
                return Response(
                    {'detail': 'Emplacement introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
        try:
            result = decouper_produit(
                company=company, produit_source=source,
                quantite_consommee=saisie['quantite_consommee'], produit_cible=cible,
                quantite_produite=saisie['quantite_produite'], user=request.user,
                emplacement=emplacement, lot_source=lot_source)
        except ValueError as exc:  # stock / lot insuffisant, lot périmé ou bloqué : refus d'état
            raise ConflitEtat(detail=str(exc)) from exc
        return Response({
            'reference': result['reference'],
            'valeur_transferee': str(result['valeur_transferee']),
            'cout_unitaire': str(result['cout_unitaire']),
            'produit_source_quantite_stock': result['produit_source'].quantite_stock,
            'produit_cible_quantite_stock': result['produit_cible'].quantite_stock,
            'numero_lot': result['numero_lot'],
        })

    @extend_schema(parameters=[P('fournisseur', INT, True, 'Fournisseur (id)')], responses=OBJET)
    @action(detail=True, methods=['get'], url_path='historique-prix',
            permission_classes=[HasPermissionOrLegacy('prix_achat_voir')])
    def historique_prix(self, request, *args, **kwargs):
        """NTP2P18 — historique des prix reçus de ce produit chez UN
        fournisseur (``?fournisseur=<id>``, obligatoire), avec écart vs le
        catalogue courant et alerte de dérive. Donnée INTERNE (prix d'achat),
        même garde que ``prix-fournisseurs``."""
        from .. import selectors as stock_selectors

        produit = self.get_object()
        fournisseur_id = request.query_params.get('fournisseur')
        if not fournisseur_id:
            return Response(
                {'detail': 'Le paramètre ?fournisseur= est requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        return Response(stock_selectors.historique_prix_fournisseur(
            request.user.company, produit.id, fournisseur_id))

    @extend_schema(responses=PrixFournisseurSerializer(many=True))
    @action(detail=True, methods=['get'], url_path='prix-fournisseurs',
            pagination_class=None,
            permission_classes=[HasPermissionOrLegacy('prix_achat_voir')])
    def prix_fournisseurs(self, request, *args, **kwargs):
        """N17 — liste de prix multi-fournisseurs de ce produit (INTERNE),
        triée du moins cher au plus cher.

        AUD213 — gardée par `prix_achat_voir` (la garde effective est celle de
        `get_permissions` ci-dessus, qui prime ; ce `permission_classes` la
        double pour que la lecture du décorateur ne mente pas)."""
        produit = self.get_object()
        qs = produit.prix_fournisseurs.select_related('fournisseur').order_by(
            'prix_achat')
        return Response(PrixFournisseurSerializer(
            qs, many=True, context=self.get_serializer_context()).data)

    @extend_schema(responses=LISTE)
    @action(detail=True, methods=['get'], url_path='emplacements',
            permission_classes=[HasPermissionOrLegacy('stock_mouvement')])
    def emplacements(self, request, *args, **kwargs):
        """N15 — ventilation du stock de ce produit par emplacement (le dépôt
        principal détient le reste = total − somme des autres)."""
        from ..services import stock_breakdown
        produit = self.get_object()
        return Response(stock_breakdown(produit))

    @extend_schema(responses=LISTE)
    @action(detail=True, methods=['get'], url_path='casiers',
            permission_classes=[LectureDuModule])
    def casiers(self, request, *args, **kwargs):
        """NTWMS1 — localisation CASIER PAR CASIER de ce produit (zone/allée/
        casier), dans l'ordre de parcours physique du magasin.

        La hiérarchie de casiers est celle de FG319 (`installations
        .BinLocation`/`BinAffectation`) — lue ici par l'accesseur inverse posé
        sur `Produit`, jamais dupliquée dans stock. Liste vide tant qu'aucun
        casier n'est affecté (comportement historique)."""
        from ..selectors import localisation_casiers
        produit = self.get_object()
        return Response(localisation_casiers(produit))

    @extend_schema(responses=corps('ProduitClasseAbc', produit=serializers.IntegerField(),
                                   classe_abc=serializers.CharField(allow_null=True), depuis=serializers.DateField(),
                                   jusqu_a=serializers.DateField()))
    @action(detail=True, methods=['get'], url_path='classe-abc',  # headless: D-ENF15-STOCK-22
            permission_classes=[LectureDuModule])
    def classe_abc(self, request, *args, **kwargs):
        """NTWMS13 — classe ABC de rotation de ce produit sur 12 mois
        glissants (A = 20 % de la valeur de rotation cumulée, B = 30 %
        suivants, C = reste). LECTURE SEULE."""
        import datetime
        from django.utils import timezone
        from ..selectors import classe_abc_produit
        from ..services import FENETRE_ROTATION_JOURS

        produit = self.get_object()
        jusqu_a = timezone.localdate()
        depuis = jusqu_a - datetime.timedelta(days=FENETRE_ROTATION_JOURS)
        return Response({
            'produit': produit.id,
            'classe_abc': classe_abc_produit(
                produit, depuis=depuis, jusqu_a=jusqu_a),
            'depuis': depuis,
            'jusqu_a': jusqu_a,
        })

    @extend_schema(parameters=[P('quantite', INT, False, 'Quantité à prélever (défaut 1)'),
                               P('strategie', STR, False, 'Stratégie de prélèvement',
                                 ['aucune', 'fifo', 'fefo', 'zone'], vide=True)],
                   responses=corps('ProduitPlanPicking', strategie=serializers.CharField(),
                                   lignes=serializers.ListField(child=serializers.DictField())))
    @action(detail=True, methods=['get'], url_path='plan-picking',  # headless: D-ENF15-STOCK-22
            permission_classes=[LectureDuModule])
    def plan_picking(self, request, *args, **kwargs):
        """NTWMS3 — plan de prélèvement de ce produit pour la quantité
        demandée (`?quantite=`), ordonné par la stratégie de sa catégorie
        (FIFO/FEFO/ZONE) ou libre (`aucune`, défaut historique).
        `?strategie=` force ponctuellement une stratégie. LECTURE SEULE."""
        from ..selectors import (
            resoudre_allocation_picking, strategie_picking_produit,
        )
        produit = self.get_object()
        try:
            quantite = int(request.query_params.get('quantite') or 1)
        except (TypeError, ValueError):
            return Response({'detail': 'Quantité invalide.'},
                            status=status.HTTP_400_BAD_REQUEST)
        strategie = valeur_unique_ou_400(request, 'strategie') or None
        if strategie and strategie not in dict(
                Categorie.StrategiePicking.choices):
            return Response({'detail': 'Stratégie de prélèvement inconnue.'},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response({
            'strategie': strategie or strategie_picking_produit(produit),
            'lignes': resoudre_allocation_picking(
                produit, quantite, strategie),
        })

    @extend_schema(methods=['POST'], request={'multipart/form-data': corps('ProduitPhotoCorps',
                                                                           file=serializers.FileField())},
                   responses={201: corps('ProduitPhotoReponse', image_url=serializers.CharField())})
    @extend_schema(methods=['DELETE'], request=None, responses={204: None})
    @action(detail=True, methods=['post', 'delete'], url_path='photo',
            parser_classes=[MultiPartParser, JSONParser])
    def photo(self, request, *args, **kwargs):
        """APX18 — pose (POST multipart `file`) ou retire (DELETE) LA photo.

        ARC26 : le fichier n'est JAMAIS un FileField de plus — il part dans
        MinIO par la primitive plateforme `records.Attachment` (validation par
        octets magiques + plafond 10 Mo assurés par `records.storage`), et le
        produit ne garde qu'un POINTEUR vers la pièce jointe canonique.

        Un seul aller-retour client : téléverser ET rattacher se font ici, dans
        la même transaction — pas de pièce jointe orpheline si le client coupe
        entre deux appels. `get_object()` passe par le queryset scopé
        (TenantMixin) : on ne pose jamais de photo sur le produit d'une autre
        société.

        La réponse ne contient AUCUNE donnée d'achat : elle se limite à
        `image_url`. La photo n'entre dans aucun PDF ni sortie client.
        """
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        # Import LOCAL : le module est résolu à l'appel, donc un test qui
        # patche `apps.records.storage.store_attachment` est bien pris en
        # compte (et aucun cycle d'import au chargement).
        from apps.records.storage import delete_attachment, store_attachment

        produit = self.get_object()
        company = getattr(request.user, 'company', None)
        ancienne = produit.photo

        if request.method == 'DELETE':
            if ancienne is None:
                return Response(status=status.HTTP_204_NO_CONTENT)
            produit.photo = None
            produit.save(update_fields=['photo'])
            delete_attachment(ancienne.file_key, liberee_par=(ancienne,))
            ancienne.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)

        fichier = request.FILES.get('file')
        if not fichier:
            return Response({'detail': 'Aucun fichier fourni.'},
                            status=status.HTTP_400_BAD_REQUEST)
        meta, err = store_attachment(fichier, company=company)
        if err:
            # Message déjà en français, issu de la primitive plateforme.
            return Response({'detail': err},
                            status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            piece = Attachment.objects.create(
                company=company,
                content_type=ContentType.objects.get_for_model(Produit),
                object_id=produit.pk,
                uploaded_by=request.user,
                **meta)
            produit.photo = piece
            produit.save(update_fields=['photo'])
        # Remplacer une photo ne laisse pas l'ancienne traîner dans MinIO.
        if ancienne is not None:
            delete_attachment(ancienne.file_key, liberee_par=(ancienne,))
            ancienne.delete()
        return Response(
            {'image_url':
                f'/api/django/records/attachments/{piece.pk}/download/'},
            status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[P('ids', STR, True, 'Ids produits (répétés ou séparés par virgule)',
                                 pattern=MOTIF_IDS),
                               P('symbology', STR, False, 'Symbologie', ['qr', 'code128'], vide=True),
                               P('sortie', STR, False, 'html (aperçu) ou pdf', ['html', 'pdf'], vide=True)],
                   responses={PDF: BINARY, (200, 'text/html'): STR})
    @action(detail=False, methods=['get'], url_path='etiquettes',
            permission_classes=[IsAdminRole])
    def etiquettes(self, request):
        """N20 — Étiquettes imprimables (QR/CODE128) pour une sélection de SKU.

        Encode un jeton stable `PRODUIT:<id>` + un texte LISIBLE (nom + SKU).
        Le jeton scanné est résolu par `resolve` (lecture seule). On n'imprime
        JAMAIS de prix d'achat / marge — uniquement nom + SKU + jeton.

        Paramètres :
          - ``ids`` : liste d'identifiants (répétée ou séparée par virgules) ;
          - ``symbology`` : ``qr`` (défaut) | ``code128`` ;
          - ``sortie`` : ``html`` (aperçu) | ``pdf`` (défaut). On utilise
            ``sortie`` et non ``format`` (réservé par DRF).
        """
        from .. import labels
        from apps.ventes.utils.pdf import _html_to_pdf

        ids = ids_requete_ou_400(request)

        symbology, sortie = etiquette_options_ou_400(request)

        produits = (Produit.objects
                    .filter(company=request.user.company, id__in=ids)
                    .order_by('nom'))
        items = [{
            'token': labels.produit_token(p.id),
            'titre': p.nom,
            'sous_titre': p.sku or '',
        } for p in produits]
        if not items:
            return Response({'detail': 'Aucun produit correspondant.'},
                            status=status.HTTP_404_NOT_FOUND)

        html = labels.render_labels_html(items, symbology=symbology)
        if sortie == 'html':
            return HttpResponse(html, content_type='text/html; charset=utf-8')
        pdf_bytes = _html_to_pdf(html)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = (
            'inline; filename="etiquettes-produits.pdf"')
        return response

    @extend_schema(parameters=[P('categorie', ID_OU_VIDE, False, 'Catégorie (ou ids / zone)'),
                               P('ids', STR, False, 'Ids produits séparés par virgule'),
                               P('zone', STR, False, 'Zone de casiers'),
                               P('largeur', INT, False, 'Largeur du gabarit (mm, 30-105)', vide=True),
                               P('sortie', STR, False, 'html (aperçu) ou pdf', ['html', 'pdf'], vide=True)],
                   responses={PDF: BINARY, (200, 'text/html'): STR})
    @action(detail=False, methods=['get'], url_path='etiquettes-prix',  # headless: D-ENF15-STOCK-22
            permission_classes=[LectureDuModule])
    def etiquettes_prix(self, request):
        """NTRET17 — Étiquettes PRIX de rayon (EAN-13 + prix TTC en gros).

        Réimpression EN MASSE après un changement de tarif : au lieu d'une
        liste d'ids, on cible toute une ``?categorie=`` (ou une ``?zone=`` de
        casiers, NTWMS1/FG319) — un clic réimprime le rayon entier.

        Paramètres : ``ids`` OU ``categorie`` OU ``zone`` ; ``largeur`` (mm,
        gabarit imprimante) ; ``sortie=html|pdf`` (``format`` est réservé par
        DRF). JAMAIS de prix d'achat — c'est une étiquette CLIENT.
        """
        from apps.ventes.utils.pdf import _html_to_pdf

        from .. import labels

        company = request.user.company
        produits = Produit.objects.filter(
            company=company, is_archived=False)

        ids = request.query_params.getlist('ids')
        if len(ids) == 1 and ',' in ids[0]:
            ids = ids[0].split(',')
        ids = [i for i in (str(x).strip() for x in ids) if i.isascii() and i.isdigit()]
        categorie = id_requete_ou_400(request, 'categorie')
        sortie = choix_ou_400(valeur_unique_ou_400(request, 'sortie'), 'sortie', ('html', 'pdf'))
        zone = (request.query_params.get('zone') or '').strip()

        if ids:
            produits = produits.filter(id__in=ids)
        elif categorie:
            produits = produits.filter(categorie_id=categorie)
        elif zone:
            # Réimpression par ZONE de casiers : les produits réellement
            # affectés à un casier de cette zone (FG319, lu par l'accesseur
            # inverse de la string-FK — jamais un import d'installations).
            produits = produits.filter(
                installations_bin_affectations__bin__zone__iexact=zone,
                installations_bin_affectations__bin__archived=False,
            ).distinct()
        else:
            # Aucune sélection : le schéma ne sait pas dire « l'un des trois »
            # (tous facultatifs) — une requête conforme sans sélection ne
            # désigne AUCUN produit : 404 comme toute sélection vide.
            produits = produits.none()

        produits = list(produits.order_by('nom', 'id'))
        if not produits:
            return Response({'detail': 'Aucun produit correspondant (précisez « ids », '
                                       '« categorie » ou « zone »).'},
                            status=status.HTTP_404_NOT_FOUND)

        largeur = entier_ou_400(valeur_unique_ou_400(request, 'largeur'), 'largeur', 58)
        largeur = max(30, min(largeur, 105))

        lignes = [{
            'nom': produit.nom,
            'marque': produit.marque or '',
            'sku': produit.sku or '',
            'code_barres': produit.code_barres or '',
            'prix_ttc': produit.prix_vente,
        } for produit in produits]

        html = labels.render_etiquettes_prix_html(
            lignes, largeur_mm=largeur)
        if sortie == 'html':
            return HttpResponse(html, content_type='text/html; charset=utf-8')
        response = HttpResponse(_html_to_pdf(html),
                                content_type='application/pdf')
        response['Content-Disposition'] = (
            'inline; filename="etiquettes-prix.pdf"')
        return response

    @extend_schema(responses=LISTE)
    @action(detail=False, methods=['get'], url_path='a-reapprovisionner',
            permission_classes=[IsAdminRole])
    def a_reapprovisionner(self, request):
        """FG54 — Liste des produits dont le stock est <= seuil_alerte,
        avec fournisseur le moins cher et quantité suggérée. INTERNE."""
        from ..services import produits_a_reapprovisionner
        return Response(produits_a_reapprovisionner(request.user.company))

    @extend_schema(request=corps('ProduitGenererBcfReapproCorps',
                                 fournisseur_id=serializers.IntegerField(required=False, allow_null=True)),
                   responses={201: OBJET})
    @action(detail=False, methods=['post'], url_path='generer-bcf-reappro',
            permission_classes=[IsAdminRole])
    def generer_bcf_reappro(self, request):
        """FG54 — Génère un BCF BROUILLON pour tous les produits sous seuil.
        Réutilise create_with_reference('BCF'). INTERNE."""
        from ..services import generer_bcf_reappro
        # ERR fuzz : corps non objet / id non entier ([null, null]) -> 400.
        fournisseur_id = entier_ou_400(
            corps_objet(request).get('fournisseur_id'), 'fournisseur_id')
        try:
            result = generer_bcf_reappro(
                company=request.user.company,
                user=request.user,
                fournisseur_id=fournisseur_id)
        except ValueError as exc:
            # ERR fuzz : le corps était conforme — fournisseur inconnu = 404,
            # « rien à réapprovisionner » = refus d'ÉTAT (409), jamais 400.
            code = (status.HTTP_404_NOT_FOUND if 'introuvable' in str(exc)
                    else status.HTTP_409_CONFLICT)
            return Response({'detail': str(exc)}, status=code)
        return Response(result, status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[P('jours', INT, False, 'Fenêtre en jours (défaut 180)',
                                 mini=0, maxi=36500, vide=True)], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='rotation',
            permission_classes=[IsAdminRole])
    def rotation(self, request):
        """FG57 — Rapport de rotation / dead-stock (admin). Indique le dernier
        mouvement SORTIE, les jours sans mouvement, et le bucket de rotation."""
        from ..services import rotation_report
        from ..utils.params import entier_ou_400
        jours = entier_ou_400(
            valeur_unique_ou_400(request, 'jours'), 'jours', 180, 0, 36500)
        return Response(rotation_report(request.user.company, jours=jours))

    @extend_schema(responses=LISTE)
    @action(detail=True, methods=['get'], url_path='comparer-fournisseurs',
            permission_classes=[IsAdminRole])
    def comparer_fournisseurs(self, request, *args, **kwargs):
        """FG58 — Comparaison des prix multi-fournisseurs d'un produit (admin).
        Trié du moins cher au plus cher. INTERNE."""
        from ..services import comparer_fournisseurs
        produit = self.get_object()
        return Response(comparer_fournisseurs(request.user.company, produit))

    @extend_schema(parameters=[P('jours', INT, False, 'Horizon en jours (défaut 90)',
                                 mini=0, maxi=36500, vide=True)], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='expirant-bientot',
            permission_classes=[IsAdminRole])
    def expirant_bientot(self, request):
        """FG64 — Rapport des produits expirant bientôt (admin). Paramètre
        ?jours=90 (défaut 90 jours). INTERNE."""
        from ..services import produits_expirant_bientot
        from ..utils.params import entier_ou_400
        jours = entier_ou_400(
            valeur_unique_ou_400(request, 'jours'), 'jours', 90, 0, 36500)
        return Response(produits_expirant_bientot(request.user.company, jours=jours))

    @extend_schema(parameters=[P('nb_mois', INT, False, 'Nombre de mois (défaut 6)',
                                 mini=1, maxi=120, vide=True)], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='previsions-reappro',
            permission_classes=[IsAdminRole])
    def previsions_reappro(self, request):
        """FG65 — Prévisions de réapprovisionnement basées sur la consommation
        historique (SORTIE) des `nb_mois` derniers mois. Admin-only. INTERNE."""
        from ..services import previsions_reappro
        from ..utils.params import entier_ou_400
        nb_mois = entier_ou_400(
            valeur_unique_ou_400(request, 'nb_mois'), 'nb_mois', 6, 1, 120)
        return Response(previsions_reappro(request.user.company, nb_mois=nb_mois))

    @extend_schema(parameters=[P('nb_mois', INT, False, 'Nombre de mois (défaut 6)',
                                 mini=0, maxi=120, vide=True), P('date_debut', DATE_OU_VIDE),
                               P('date_fin', DATE_OU_VIDE)], responses=OBJET)
    @action(detail=False, methods=['get'], url_path='analyse-achats',
            permission_classes=[IsResponsableOrAdmin])
    def analyse_achats(self, request):
        """XPUR24 — tableau de bord achats : dépenses par fournisseur/
        catégorie/mois, dérive de prix moyen par SKU, engagements ouverts,
        top produits achetés, temps de cycle DA→BCF→réception→facture.
        Admin/Responsable uniquement — JAMAIS client-facing. INTERNE."""
        from ..services import analyse_achats_dashboard
        from ..utils.params import entier_ou_400
        nb_mois = entier_ou_400(
            valeur_unique_ou_400(request, 'nb_mois'), 'nb_mois', 6, 0, 120)
        return Response(analyse_achats_dashboard(
            request.user.company,
            date_debut=date_ou_400(
                request.query_params.get('date_debut'), 'date_debut'),
            date_fin=date_ou_400(
                request.query_params.get('date_fin'), 'date_fin'),
            nb_mois=nb_mois))

    @extend_schema(parameters=[P('nb_mois', INT, False, 'Nombre de mois (défaut 6)', mini=0, maxi=120, vide=True),
                               P('date_debut', DATE_OU_VIDE), P('date_fin', DATE_OU_VIDE)],
                   responses={XLSX: BINARY})
    @action(detail=False, methods=['get'], url_path='analyse-achats/export-xlsx',
            permission_classes=[IsResponsableOrAdmin])
    def analyse_achats_export_xlsx(self, request):
        """XPUR24 — export xlsx du tableau de bord achats. Admin/Responsable
        uniquement — un non-autorisé reçoit 403."""
        from ..services import export_analyse_achats_xlsx
        from ..utils.params import entier_ou_400
        nb_mois = entier_ou_400(
            valeur_unique_ou_400(request, 'nb_mois'), 'nb_mois', 6, 0, 120)
        return export_analyse_achats_xlsx(
            request.user.company,
            date_debut=date_ou_400(
                request.query_params.get('date_debut'), 'date_debut'),
            date_fin=date_ou_400(
                request.query_params.get('date_fin'), 'date_fin'),
            nb_mois=nb_mois)

    @extend_schema(parameters=[P('nb_mois', INT, False, 'Nombre de mois (défaut 6)', mini=0, maxi=120, vide=True),
                               P('date_debut', DATE_OU_VIDE), P('date_fin', DATE_OU_VIDE)],
                   responses={PDF: BINARY})
    @action(detail=False, methods=['get'], url_path='analyse-achats/pdf',
            permission_classes=[IsResponsableOrAdmin])
    def analyse_achats_pdf(self, request):
        """ZPUR9 — rapport imprimable « analyse d'achats » (PDF, au-delà du
        dashboard écran XPUR24) : dépenses par fournisseur/catégorie, top
        produits, engagements ouverts, identité société (ICE/IF/RC).
        Admin/Responsable uniquement — document INTERNE, jamais côté client.
        Réutilise `analyse_achats_dashboard` (jamais recalculé)."""
        from django.http import HttpResponse
        from ..utils.pdf_analyse_achats import generate_analyse_achats_pdf
        from ..utils.params import entier_ou_400
        nb_mois = entier_ou_400(
            valeur_unique_ou_400(request, 'nb_mois'), 'nb_mois', 6, 0, 120)
        pdf_bytes = generate_analyse_achats_pdf(
            request.user.company,
            date_debut=date_ou_400(
                request.query_params.get('date_debut'), 'date_debut'),
            date_fin=date_ou_400(
                request.query_params.get('date_fin'), 'date_fin'),
            nb_mois=nb_mois)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = (
            'inline; filename="analyse-achats.pdf"')
        return response

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='previsionnel',
            permission_classes=[LectureDuModule])
    def previsionnel(self, request, pk=None):
        """ZSTK3 — rapport prévisionnel (Forecasted report) : disponible +
        entrées attendues (BCF ouverts) + sorties attendues (réservations
        chantier/assemblage) → solde projeté daté. INTERNE, lecture seule."""
        from ..services import forecast_produit
        produit = self.get_object()
        return Response(forecast_produit(request.user.company, produit))

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='compatibilites',
            permission_classes=[LectureDuModule])
    def compatibilites(self, request, pk=None):
        """PVCOMPAT — ce produit est-il INSTALLABLE avec le reste du stock ?

        La fiche produit ne doit pas seulement dire si la FICHE est complète :
        elle doit dire quelle composition ce produit rejoindrait, quels
        produits des autres familles lui vont, et NOMMER le problème quand rien
        ne convient (« courant maxi par MPPT inférieur au courant de chaque
        panneau »).

        Le CALCUL vit côté Ventes (moteur ``core.electrique``) et se lit par le
        sélecteur de cette app — jamais un import de ses modèles. Forme
        contractuelle : ``contract_samples/produit_compatibilites.json``.
        Company-scopé par ``get_object`` (le produit d'une autre société est un
        404), LECTURE SEULE, aucun prix dans la réponse.
        """
        from apps.ventes.selectors import compatibilites_du_produit
        produit = self.get_object()
        return Response(
            compatibilites_du_produit(produit, request.user.company))

    @extend_schema(responses=OBJET)
    @action(detail=True, methods=['get'], url_path='utilise-dans',
            permission_classes=[LectureDuModule])
    def utilise_dans(self, request, pk=None):
        """STKCAT25 — OÙ ce produit est-il utilisé ? Devis / leads / chantiers.

        La fiche produit savait dire ce qui est en commande et ce que le
        produit vaut, jamais ce qu'il PORTE : quels devis le chiffrent, quels
        leads en dépendent, quels chantiers l'ont réservé. Un seul appel
        agrégé, LECTURE SEULE.

        CHAQUE LISTE EST PRODUITE PAR L'APP PROPRIÉTAIRE, via son
        ``selectors.py`` — jamais un import de ses modèles depuis le Stock :
        ``ventes.selectors.devis_utilisant_produit`` (qui REJOUE la visibilité
        COMPLÈTE de la liste /ventes/devis : portail NTPRT10 puis
        ``scope_queryset(created_by)``, cf. ``apps/ventes/views/devis.py``),
        ``crm.selectors.leads_utilisant_produit`` (portée ``owner`` de
        LeadViewSet) et ``installations.selectors.chantiers_utilisant_produit``
        (portée ``technicien_responsable``/``created_by``, lien réel
        ``StockReservation``). Un commercial ne voit donc JAMAIS par le Stock
        un document que son propre module lui masque.

        Company-scopé par ``get_object`` (le produit d'une autre société est un
        404). Aucun prix d'ACHAT, aucune marge : seuls des totaux TTC de VENTE,
        déjà visibles côté Ventes. Forme contractuelle :
        ``contract_samples/produit_utilise_dans.json``.
        """
        from apps.crm.selectors import leads_utilisant_produit
        from apps.installations.selectors import chantiers_utilisant_produit
        from apps.ventes.selectors import devis_utilisant_produit
        produit = self.get_object()
        company = request.user.company
        return Response({
            'devis': devis_utilisant_produit(
                request.user, produit.id, limit=UTILISE_DANS_LIMITE),
            'leads': leads_utilisant_produit(
                company, produit.id, limit=UTILISE_DANS_LIMITE,
                user=request.user),
            'chantiers': chantiers_utilisant_produit(
                company, produit.id, limit=UTILISE_DANS_LIMITE,
                user=request.user),
            'limite': UTILISE_DANS_LIMITE,
        })

    @extend_schema(parameters=[P('serie', STR, True, 'Numéro de série (ou lot via le paramètre lot)',
                                 pattern=MOTIF_NON_BLANC_SANS_NUL),
                               P('lot', STR, False, 'Numéro de lot', pattern=MOTIF_SANS_NUL)], responses=OBJET)
    @action(detail=False, methods=['get'], url_path='tracer',
            permission_classes=[LectureDuModule])
    def tracer(self, request):
        """XSTK7 — rapport de traçabilité bout-en-bout (rappel fabricant) :
        `?serie=<numero>` ou `?lot=<numero>`. Remonte réception fournisseur
        → emplacement entrepôt → équipement installé/client en un appel.
        Numéro inconnu / hors société → 404. INTERNE, lecture seule."""
        from rest_framework.exceptions import ValidationError

        from ..selectors import trace_serie

        # ENF11 (nocturne 15/10) — un caractère nul atteignait la requête SQL
        # (ValueError 500) : les motifs PUBLIÉS sont appliqués (400 sinon).
        for nom, motif in (('serie', MOTIF_NON_BLANC_SANS_NUL), ('lot', MOTIF_SANS_NUL)):
            brut = request.query_params.get(nom)
            if brut is not None and not re.fullmatch(motif, brut):
                raise ValidationError({nom: ['Valeur invalide (texte sans caractère nul attendu).']})
        numero_serie = (request.query_params.get('serie') or '').strip()
        numero_lot = (request.query_params.get('lot') or '').strip()
        if not numero_serie and not numero_lot:
            return Response(
                {'detail': 'Paramètre serie ou lot requis.'},
                status=status.HTTP_400_BAD_REQUEST)
        result = trace_serie(
            request.user.company,
            numero_serie=numero_serie or None,
            numero_lot=numero_lot or None)
        if result is None:
            return Response(
                {'detail': 'Aucune traçabilité trouvée pour ce numéro.'},
                status=status.HTTP_404_NOT_FOUND)
        return Response(result)

    @extend_schema(parameters=[P('lot', STR, False, 'Numéro de lot', pattern=MOTIF_NON_BLANC_SANS_NUL),
                               P('serie', STR, False, 'Numéro de série', pattern=MOTIF_NON_BLANC_SANS_NUL)],
                   responses={
        200: inline_serializer('StockTracabiliteChaine', {
            'lot': serializers.CharField(),
            'serie': serializers.CharField(),
            'produit': serializers.DictField(allow_null=True),
            'amont': serializers.ListField(child=serializers.DictField()),
            'stock': serializers.DictField(),
            'aval': serializers.ListField(child=serializers.DictField()),
        }),
        404: inline_serializer('StockTracabiliteInconnue', {
            'detail': serializers.CharField(),
        }),
    })
    @action(detail=False, methods=['get'], url_path='tracabilite',
            permission_classes=[LectureDuModule])
    def tracabilite(self, request):
        """NTWMS16 — traçabilité AMONT/AVAL bout-en-bout : ``?lot=`` ou
        ``?serie=``.

        Amont : fournisseur + réception d'origine. Stock : quantité restante
        et casiers. Aval : vagues de prélèvement (chantier demandeur), colis
        expédiés, équipement installé chez le client. Étend le rapport XSTK7
        (`tracer`) en arbre exploitable par l'écran Traçabilité. INTERNE,
        lecture seule."""
        from ..selectors import tracabilite_produit

        # CI #1001 fuzz — un paramètre blanc ou avec caractère de contrôle viole le
        # motif publié : 400 nommé. CI #1247 fuzz — vide, il ne désigne aucun numéro :
        # le même 404 que l'absence, que les deux oracles du fuzz acceptent.
        for nom in ('lot', 'serie'):
            brut = request.query_params.get(nom)
            if brut == '':
                return Response({'detail': 'Aucune traçabilité sans numéro de lot ou de série.'},
                                status=status.HTTP_404_NOT_FOUND)
            if brut is not None and not re.fullmatch(MOTIF_NON_BLANC_SANS_NUL, brut):
                return Response({nom: ['Numéro vide, blanc ou avec caractère de contrôle.']},
                                status=status.HTTP_400_BAD_REQUEST)
        lot = (request.query_params.get('lot') or '').strip()
        serie = (request.query_params.get('serie') or '').strip()
        if not lot and not serie:
            # Ni lot ni série : le schéma ne sait pas dire « l'un OU l'autre »
            # (deux paramètres facultatifs) ; aucun numéro = aucune chaîne à
            # remonter -> 404, comme un numéro inconnu (plus un 400 sur une
            # requête conforme).
            return Response({'detail': 'Aucune traçabilité sans numéro de lot ou de série.'},
                            status=status.HTTP_404_NOT_FOUND)
        chaine = tracabilite_produit(
            request.user.company, lot=lot or None, serie=serie or None)
        if chaine is None:
            return Response(
                {'detail': 'Aucune traçabilité trouvée pour ce numéro.'},
                status=status.HTTP_404_NOT_FOUND)
        return Response(chaine)

    @extend_schema(responses=OBJET)
    @action(detail=False, methods=['get'], url_path='pret-devis-ci',
            permission_classes=[LectureDuModule])
    def pret_devis_ci(self, request):
        """CCAT8 — chaque poste du devis C&I : statut, article en cause, raison,
        lien où corriger. Lecture seule, bornée à la société, jamais de prix."""
        from ..pret_devis_ci import pret_devis_ci
        return Response(pret_devis_ci(request.user.company))

    @extend_schema(responses=OBJET)
    @action(detail=False, methods=['get'], url_path='pret-devis-agricole',
            permission_classes=[LectureDuModule])
    def pret_devis_agricole(self, request):
        """CCAT13 — jumeau agricole de ``pret_devis_ci`` : chaque poste du kit de
        pompage (pompes à courbe tri/mono, variateur, panneau, structure,
        barème INST-PMP, transport, options). Lecture seule, bornée à la
        société, jamais de prix."""
        from ..pret_devis_agricole import pret_devis_agricole
        return Response(pret_devis_agricole(request.user.company))

    @extend_schema(responses=OBJET)
    @action(detail=False, methods=['get'], url_path='pret-devis-residentiel',
            permission_classes=[LectureDuModule])
    def pret_devis_residentiel(self, request):
        """CCAT16 — volet résidentiel du même tableau : les règles sont celles
        du composeur résidentiel, servies par ``apps.ventes.selectors`` (RSIZ11).
        Lecture seule, bornée à la société, jamais de prix."""
        from apps.ventes.selectors import postes_pret_devis_residentiel
        return Response(postes_pret_devis_residentiel(request.user.company))

    @extend_schema(parameters=[P('code', STR, True, 'Code scanné (PRODUIT:<id> / SYSTEME:<id>)',
                                 pattern=MOTIF_NON_BLANC_SANS_NUL)], responses=OBJET)
    @action(detail=False, methods=['get'], url_path='resolve',
            permission_classes=[LectureDuModule])
    def resolve(self, request):
        """N20 — Résout un code scanné (`PRODUIT:<id>` / `SYSTEME:<id>`) vers
        l'enregistrement correspondant, STRICTEMENT scopé à la société.

        Lecture seule : ne modifie JAMAIS d'installation (import paresseux,
        aucune écriture). Renvoie ``{type, id, label, route}`` pour que le
        front navigue vers la bonne fiche, ou 404 si le code est inconnu /
        hors société."""
        from .. import labels

        code = (request.query_params.get('code') or '').strip()
        if not code or '\x00' in code:  # ENF11 : nul publié interdit (500 SQL avant)
            return Response(
                {'detail': 'Code illisible.'},
                status=status.HTTP_400_BAD_REQUEST)

        # ZSTK12 — la nomenclature de code-barres ACTIVE de la société (s'il
        # y en a une) est consultée AVANT tout parsing GS1/EAN en dur. Sans
        # nomenclature définie, ce bloc est un no-op total (repli byte-
        # identique au comportement historique ci-dessous).
        from ..selectors import resolve_via_nomenclature
        matched = resolve_via_nomenclature(request.user.company, code)
        if matched is not None:
            encode, regle = matched
            remainder = (
                code[len(regle.motif):] if not regle.est_regex else code)
            remainder = remainder.strip(':').strip()
            if encode == RegleCodeBarres.Encode.EMPLACEMENT and \
                    remainder.isascii() and remainder.isdigit():
                emplacement = (EmplacementStock.objects
                               .filter(company=request.user.company,
                                       id=int(remainder))
                               .first())
                if emplacement is not None:
                    return Response({
                        'type': 'emplacement',
                        'id': emplacement.id,
                        'label': emplacement.nom,
                        'route': '/stock',
                    })
            elif encode == RegleCodeBarres.Encode.PRODUIT and \
                    remainder.isascii() and remainder.isdigit():
                produit = (Produit.objects
                           .filter(company=request.user.company,
                                   id=int(remainder))
                           .first())
                if produit is not None:
                    return Response({
                        'type': 'produit',
                        'id': produit.id,
                        'label': produit.nom,
                        'sku': produit.sku or '',
                        'route': '/stock',
                    })
            # Une règle a matché mais la cible n'existe pas (ou le type
            # encode/lot/série n'a pas encore de résolveur dédié) : repli
            # sur le comportement historique ci-dessous plutôt qu'un 404
            # prématuré — un futur module peut compléter ce routage.

        # XSTK3 — un EAN/UPC/GTIN imprimé par le FABRICANT n'a pas de ':'
        # (contrairement aux jetons internes `PRODUIT:<id>`). On matche
        # d'abord les jetons internes (ci-dessous) puis, si le code ne suit
        # pas ce format, `Produit.code_barres` — scopé société.
        if ':' not in code:
            # XSTK4 — un composite GS1-128/DataMatrix commence par l'AI '01'
            # (GTIN, 14 chiffres) suivi d'autres AI (lot/péremption/série) :
            # plus long qu'un simple EAN/GTIN nu. On décompose d'abord et on
            # résout par GTIN (= code_barres) ; sinon repli sur un match
            # direct du code brut (EAN/UPC simple, comportement XSTK3).
            gtin = None
            gs1_extra = {}
            if code[:2] == '01' and len(code) > 16 and code[2:16].isascii() and code[2:16].isdigit():
                from ..gs1 import parse_gs1
                parsed = parse_gs1(code)
                gtin = parsed.get('gtin')
                if gtin:
                    gs1_extra = {
                        'numero_lot': parsed.get('lot'),
                        'date_peremption': (
                            parsed['date_peremption'].isoformat()
                            if parsed.get('date_peremption') else None),
                        'numero_serie': parsed.get('serie'),
                    }
            lookup_code = gtin or code
            produit = (Produit.objects
                       .filter(company=request.user.company,
                               code_barres=lookup_code)
                       .first())
            if produit is None:
                return Response(
                    {'detail': 'Produit introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            data = {
                'type': 'produit',
                'id': produit.id,
                'label': produit.nom,
                'sku': produit.sku or '',
                'route': '/stock',
            }
            if gs1_extra:
                data['gs1'] = gs1_extra
            return Response(data)

        # ZSTK6 — jetons LOT:<produit_id>:<valeur> / SERIE:<produit_id>:
        # <valeur> (3 segments, contrairement aux jetons internes à 2
        # segments type PRODUIT:<id>) : traités AVANT le split générique
        # ci-dessous car leur second segment n'est pas un simple entier.
        first_prefix = code.split(':', 1)[0].strip().upper()
        if first_prefix in (labels.LOT_PREFIX, labels.SERIE_PREFIX):
            parts = code.split(':', 2)
            if len(parts) != 3 or not (parts[1].strip().isascii() and parts[1].strip().isdigit()):
                return Response(
                    {'detail': 'Code illisible.'},
                    status=status.HTTP_404_NOT_FOUND)
            produit_id = int(parts[1].strip())
            valeur = parts[2].strip()
            if first_prefix == labels.LOT_PREFIX:
                from ..models import LotEntrepot
                lot = (LotEntrepot.objects
                       .filter(company=request.user.company,
                               produit_id=produit_id, numero_lot=valeur)
                       .select_related('produit', 'emplacement')
                       .first())
                if lot is None:
                    return Response(
                        {'detail': 'Lot introuvable.'},
                        status=status.HTTP_404_NOT_FOUND)
                return Response({
                    'type': 'lot',
                    'id': lot.id,
                    'label': f'{lot.produit.nom} — lot {lot.numero_lot}',
                    'numero_lot': lot.numero_lot,
                    'quantite_restante': lot.quantite_restante,
                    'date_peremption': (
                        lot.date_peremption.isoformat()
                        if lot.date_peremption else None),
                    'route': '/stock',
                })
            # SERIE — lecture seule via installations.selectors (jamais son
            # modèle importé directement).
            from apps.installations.selectors import (
                serie_entrepot_scoped_by_serial,
            )
            serie = serie_entrepot_scoped_by_serial(
                request.user.company, produit_id, valeur)
            if serie is None:
                return Response(
                    {'detail': 'Série introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            return Response({
                'type': 'serie_entrepot',
                'id': serie.id,
                'label': f'N° série {serie.numero_serie}',
                'numero_serie': serie.numero_serie,
                'statut': serie.statut,
                'route': '/chantiers' if serie.installation_id else '/stock',
            })

        # XSTK20 — jeton KANBAN:<produit_id>:<emplacement_id> (3 segments,
        # même raison que LOT/SERIE ci-dessus). Le scan (bac vide) CRÉE — de
        # façon idempotente — une DemandeTransfert préremplie depuis le dépôt
        # principal ; jamais d'import du modèle installations (services).
        if first_prefix == labels.KANBAN_PREFIX:
            parts = code.split(':', 2)
            if len(parts) != 3 or not (parts[1].strip().isascii() and parts[1].strip().isdigit()) \
                    or not (parts[2].strip().isascii() and parts[2].strip().isdigit()):
                return Response(
                    {'detail': 'Code illisible.'},
                    status=status.HTTP_404_NOT_FOUND)
            produit_id = int(parts[1].strip())
            emplacement_id = int(parts[2].strip())
            from apps.installations.services import (
                demande_transfert_depuis_kanban,
            )
            try:
                demande, created = demande_transfert_depuis_kanban(
                    company=request.user.company, user=request.user,
                    produit_id=produit_id,
                    emplacement_destination_id=emplacement_id)
            except ValueError as exc:
                return Response(
                    {'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            return Response({
                'type': 'demande_transfert',
                'id': demande.id,
                'label': f'Demande {demande.reference}',
                'reference': demande.reference,
                'quantite': demande.quantite,
                'statut': demande.statut,
                'created': created,
                'route': '/stock',
            })

        prefix, _, raw_id = code.partition(':')
        prefix = prefix.strip().upper()
        raw_id = raw_id.strip()
        if not (raw_id.isascii() and raw_id.isdigit()):  # '²'.isdigit() : int() levait (500)
            return Response(
                {'detail': 'Code illisible.'},
                status=status.HTTP_404_NOT_FOUND)
        obj_id = int(raw_id)

        if prefix == labels.PRODUIT_PREFIX:
            produit = (Produit.objects
                       .filter(company=request.user.company, id=obj_id)
                       .first())
            if produit is None:
                return Response(
                    {'detail': 'Produit introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            return Response({
                'type': 'produit',
                'id': produit.id,
                'label': produit.nom,
                'sku': produit.sku or '',
                'route': '/stock',
            })

        if prefix == labels.SYSTEME_PREFIX:
            # Import paresseux : résolution en LECTURE SEULE, jamais d'écriture.
            from apps.installations.selectors import installation_scoped
            inst = installation_scoped(request.user.company, obj_id)
            if inst is None:
                return Response(
                    {'detail': 'Système installé introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            client_nom = getattr(inst.client, 'nom', '') if inst.client_id \
                else ''
            return Response({
                'type': 'systeme',
                'id': inst.id,
                'label': inst.reference,
                'client': client_nom,
                'statut': inst.statut,
                'route': '/chantiers',
            })

        if prefix == labels.INTERVENTION_PREFIX:
            # F23 — résolution LECTURE SEULE vers une intervention (sortie
            # chantier), scopée société. Import paresseux, aucune écriture.
            from apps.installations.selectors import intervention_scoped
            itv = intervention_scoped(request.user.company, obj_id)
            if itv is None:
                return Response(
                    {'detail': 'Intervention introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            inst = itv.installation
            client_nom = (getattr(inst.client, 'nom', '')
                          if inst and inst.client_id else '')
            return Response({
                'type': 'intervention',
                'id': itv.id,
                'label': itv.get_type_intervention_display(),
                'chantier': inst.reference if inst else '',
                'client': client_nom,
                'statut': itv.statut,
                'route': '/interventions',
            })

        if prefix == labels.EQUIP_PREFIX:
            # FG85 — résolution LECTURE SEULE vers un équipement SAV, scopé société.
            # Import paresseux, aucune écriture.
            from apps.sav.models import Equipement, Ticket
            equip = Equipement.objects.select_related(
                'produit', 'installation', 'installation__client',
            ).filter(company=request.user.company, id=obj_id).first()
            if equip is None:
                return Response(
                    {'detail': 'Équipement introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            produit_nom = equip.produit.nom if equip.produit_id else '—'
            client_nom = ''
            if equip.installation_id and equip.installation.client_id:
                c = equip.installation.client
                client_nom = f'{c.nom} {c.prenom or ""}'.strip()
            nb_tickets_ouverts = equip.tickets.filter(
                statut__in=Ticket.OPEN_STATUTS, annule=False).count()
            return Response({
                'type': 'equipement',
                'id': equip.id,
                'label': produit_nom,
                'serie': equip.numero_serie or '',
                'statut': equip.statut,
                'date_fin_garantie': (
                    equip.date_fin_garantie.isoformat()
                    if equip.date_fin_garantie else None),
                'client': client_nom,
                'nb_tickets_ouverts': nb_tickets_ouverts,
                'route': '/sav/equipements',
            })

        if prefix == labels.COLIS_PREFIX:
            # ZSTK5 — résolution LECTURE SEULE vers un colis de préparation
            # (FG322), scopé société. Import paresseux, aucune écriture.
            from apps.installations.selectors import colis_scoped
            colis = colis_scoped(request.user.company, obj_id)
            if colis is None:
                return Response(
                    {'detail': 'Colis introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)
            inst = colis.installation
            client_nom = (getattr(inst.client, 'nom', '')
                          if inst and inst.client_id else '')
            return Response({
                'type': 'colis',
                'id': colis.id,
                'label': colis.reference,
                'chantier': inst.reference if inst else '',
                'client': client_nom,
                'statut': colis.statut,
                'route': '/stock',
            })

        return Response(
            {'detail': 'Type de code inconnu.'},
            status=status.HTTP_404_NOT_FOUND)

    @extend_schema(request=corps('ProduitRebutCorps', quantite=serializers.IntegerField(min_value=1),
                                 motif=serializers.ChoiceField(choices=MouvementStock.MotifRebut.choices),
                                 emplacement=serializers.IntegerField(required=False, allow_null=True),
                                 reference_chantier=serializers.CharField(required=False, allow_blank=True,
                                                                          allow_null=True, max_length=100)),
                   responses={201: corps('ProduitRebutReponse', mouvement_id=serializers.IntegerField(),
                                         valeur_perdue=serializers.CharField())})
    @action(detail=True, methods=['post'], url_path='rebuter')
    def rebuter(self, request, *args, **kwargs):
        """XSTK10 — met au rebut une quantité de ce produit (casse/obsolète/
        périmé/vol…). Corps : ``{"quantite": int, "motif": "casse"|
        "obsolete"|"perime"|"vol"|"defaut"|"erreur"|"autre",
        "emplacement": id (optionnel), "reference_chantier": str
        (optionnel)}``. Motif obligatoire ; respecte le garde de stock
        négatif (XSTK8)."""
        produit = self.get_object()
        # ENF11 : corps non objet, motif non texte, emplacement illisible ou
        # référence trop longue (> 100) = 400, jamais une 500.
        # ENF11 (nocturne 15/10) — entier JSON >= 1 et motif de l'énumération
        # PUBLIÉE (400 sinon) ; casier inconnu 404 ; refus du service = état (409).
        donnees = request.data if isinstance(request.data, dict) else {}
        quantite = donnees.get('quantite')
        if isinstance(quantite, bool) or not isinstance(quantite, int) or quantite < 1:
            return Response(
                {'detail': 'Quantité invalide.'},
                status=status.HTTP_400_BAD_REQUEST)
        motif = donnees.get('motif')
        if motif not in MouvementStock.MotifRebut.values:
            return Response(
                {'detail': 'Le motif est obligatoire (valeur de la liste publiée).'},
                status=status.HTTP_400_BAD_REQUEST)
        reference = donnees.get('reference_chantier')
        if reference is not None and (
                not isinstance(reference, str) or len(reference) > 100):
            return Response(
                {'detail': 'reference_chantier : texte de 100 caractères max.'},
                status=status.HTTP_400_BAD_REQUEST)

        emplacement = None
        emplacement_id = donnees.get('emplacement')
        if emplacement_id is not None:
            if isinstance(emplacement_id, bool) or not isinstance(emplacement_id, int):
                return Response({'detail': 'Emplacement : identifiant entier attendu.'},
                                status=status.HTTP_400_BAD_REQUEST)
            emplacement = EmplacementStock.objects.filter(
                company=request.user.company, id=id_corps(emplacement_id)).first()
            if emplacement is None:
                return Response(
                    {'detail': 'Emplacement introuvable.'},
                    status=status.HTTP_404_NOT_FOUND)

        from ..services import rebuter_produit
        try:
            result = rebuter_produit(
                company=request.user.company, produit=produit,
                quantite=quantite, motif=motif, user=request.user,
                emplacement=emplacement, reference_chantier=reference)
        except ValueError as exc:
            return Response(
                {'detail': str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response({
            'mouvement_id': result['mouvement'].id,
            'valeur_perdue': str(result['valeur_perdue']),
        }, status=status.HTTP_201_CREATED)

    @extend_schema(parameters=[P('date_debut', DATE), P('date_fin', DATE)], responses=LISTE)
    @action(detail=False, methods=['get'], url_path='rapport-pertes')
    def rapport_pertes_view(self, request):
        """XSTK10 — rapport « pertes de la période » (quantités + valeur au
        coût moyen, par motif). Admin-only, jamais client-facing."""
        from ..services import rapport_pertes
        rapport = rapport_pertes(
            request.user.company,
            date_debut=request.query_params.get('date_debut'),
            date_fin=request.query_params.get('date_fin'))
        return Response([
            {
                'produit_id': e['produit_id'],
                'produit_nom': e['produit_nom'],
                'quantite_totale': e['quantite_totale'],
                'valeur_totale': str(e['valeur_totale']),
                'par_motif': {
                    motif: {'quantite': v['quantite'],
                            'valeur': str(v['valeur'])}
                    for motif, v in e['par_motif'].items()
                },
            }
            for e in rapport
        ])

    @extend_schema(request=corps('ProduitDupliquerCorps',
                                 nom=ChaineStricte(max_length=Produit._meta.get_field('nom').max_length)),
                   responses={201: ProduitSerializer})
    @action(detail=True, methods=['post'], url_path='dupliquer')
    def dupliquer(self, request, *args, **kwargs):
        """QP2 — Clone ce produit sous un nouveau nom (rename → « créer un
        nouveau produit dans le stock »).

        Copie SERVEUR de tous les champs commerciaux/techniques (dont
        ``prix_achat`` — jamais transmis/accepté depuis le corps de la
        requête), ``company`` forcée à celle de l'utilisateur, SKU réinitialisé
        (le SKU d'origine n'est jamais dupliqué — évite un doublon
        (company, sku)). Réservé Directeur + Commercial responsable, comme
        toute création de produit (QG4).

        Corps : {"nom": "<nouveau nom>"} (requis).
        """
        source = self.get_object()
        nom = (request.data.get('nom') if isinstance(request.data, dict)
               else None) or ''
        nom = nom.strip() if isinstance(nom, str) else ''
        # CI #997 fuzz (4) — le nom suit la forme PUBLIÉE : texte non blanc, sans
        # caractère nul, au plus la longueur de la colonne (sinon full_clean/base).
        if not nom or '\x00' in nom or len(nom) > Produit._meta.get_field('nom').max_length:
            return Response(
                {'detail': 'Le nom du nouveau produit est requis (255 caractères au plus, sans caractère nul).'},
                status=status.HTTP_400_BAD_REQUEST)

        # ASTK87 — copie GÉNÉRIQUE de tous les champs concrets (méta-données
        # Django) moins ``CHAMPS_DUPLICATION_EXCLUS`` : un champ ajouté plus
        # tard au modèle est copié par défaut, jamais oublié en silence (le
        # constructeur explicite d'avant perdait forfait, unité, rôles…).
        valeurs = {
            f.attname: copy.deepcopy(getattr(source, f.attname))
            for f in Produit._meta.concrete_fields
            if f.name not in CHAMPS_DUPLICATION_EXCLUS
        }
        clone = Produit(
            company=request.user.company,
            nom=nom,
            sku=None,  # jamais dupliqué : évite un doublon (company, sku)
            quantite_stock=0,  # un clone démarre sans stock physique propre
            **valeurs,
        )
        # ASTK94 — le clone naît actif et sans SKU : même garde d'unicité du
        # nom que la création (400 {nom}, jamais d'IntegrityError 500).
        from ..serializers import valider_nom_sans_sku
        valider_nom_sans_sku(request.user.company, nom, None, False)
        clone.full_clean(exclude=['sku'])
        with transaction.atomic():
            clone.save()
            # La fiche technique (OneToOne) suit : même copie générique.
            try:
                fiche = source.fiche_technique
            except ObjectDoesNotExist:
                fiche = None
            if fiche is not None:
                champs_fiche = {
                    f.attname: copy.deepcopy(getattr(fiche, f.attname))
                    for f in type(fiche)._meta.concrete_fields
                    if f.name not in ('id', 'produit', 'company')
                }
                type(fiche).objects.create(
                    produit=clone, company=request.user.company,
                    **champs_fiche)
        serializer = self.get_serializer(clone)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses=ProduitSerializer)
    @action(detail=True, methods=['patch'], url_path='unarchive')
    def unarchive(self, request, *args, **kwargs):
        produit = self.get_object()
        if not produit.is_archived:
            return Response(
                {'detail': 'Ce produit n\'est pas archivé.'},
                status=status.HTTP_409_CONFLICT,
            )
        # ASTK94 — un homonyme actif sans SKU bloquerait le désarchivage par
        # la contrainte DB (500) : même garde que le serializer, 400 {nom}.
        from ..serializers import valider_nom_sans_sku
        valider_nom_sans_sku(
            produit.company, produit.nom, produit.sku, False, produit)
        produit.is_archived = False
        produit.save(update_fields=['is_archived'])
        serializer = self.get_serializer(produit)
        return Response(serializer.data)

    @extend_schema(request=None, responses={200: OBJET})  # DELETE servi 200 + detail (api-fuzz-full 24/10)
    @action(detail=True, methods=['delete'], url_path='force-delete')
    def force_delete(self, request, *args, **kwargs):
        produit = self.get_object()
        if not produit.is_archived:
            return Response(
                {
                    'detail': (
                        'Seuls les produits archivés peuvent être '
                        'supprimés définitivement.'
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )
        # ASTK81 — mêmes références vivantes que destroy (helper commun) : on
        # archive au lieu de détacher/cascader ; les PROTECT gardent leur refus
        # 409 plus bas. ASUP4 (D-ASUP-3) : des mouvements ⇒ 409, rien effacé.
        comptes = _references_vivantes(
            produit, exclure=(MouvementStock,), avec_protegees=False)
        if comptes:
            return Response(
                {
                    'archived': True,
                    'detail': (
                        'Ce produit a été archivé : il est référencé par '
                        f'{_texte_references(comptes)}. '
                        'L\'historique est conservé.'
                    ),
                    'nb_mouvements': produit.mouvements.count(),
                },
                status=status.HTTP_200_OK,
            )
        if (nb := produit.mouvements.count()):
            return Response({'detail': f'Suppression définitive refusée : ce produit porte {nb} mouvement'
                             f'{"s" if nb > 1 else ""} de stock (registre conservé). L\'archive suffit.'},
                            status=status.HTTP_409_CONFLICT)
        try:
            produit.delete()
        except ProtectedError as exc:
            # Données réelles rattachées (prix fournisseur/contractuel, ligne
            # de liste de prix, fiche technique, lot, série…) : on refuse.
            bloquants = sorted({
                obj._meta.verbose_name for obj in exc.protected_objects
            })
            return Response(
                {
                    'detail': (
                        'Suppression définitive refusée : ce produit porte '
                        'encore des données réelles rattachées '
                        f'({", ".join(bloquants)}). Supprimez-les d\'abord '
                        'ou laissez le produit archivé.'
                    ),
                    'bloquants': bloquants,
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(
            {
                'detail': 'Produit supprimé définitivement.'
            },
            status=status.HTTP_200_OK,
        )
