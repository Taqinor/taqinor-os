"""Lectures de la GED — point d'entrée pour les lectures cross-app.

Conformément au CLAUDE.md (frontière cross-app), une autre app qui a besoin de
LIRE la GED passe par ces fonctions plutôt que d'importer `ged.models`.
Toutes les lectures sont bornées à une société.
"""
from django.db.models import CharField, OuterRef, Subquery, Value
from django.db.models.functions import Cast, Concat

from .liens import source_du_partage
from .models import (
    ACL_RANK, AclGed, ArchivageLegal, Cabinet, Coffre, DemandeApprobation,
    DemandeSignatureDocument, Document, DocumentLien, DocumentTag,
    DocumentVersion, Folder, JournalAcces, LegalHold, PartageGed,
    PolitiqueRetention, RegleAclMetadonnee,
)
from core.scoping import portee_memorisee, scope_client_queryset, visible_user_ids
from core.user_display import nom_affiche

import logging

logger = logging.getLogger(__name__)


def tags_for_company(company):
    """GED9 — Tags de la taxonomie d'une société (QuerySet)."""
    return DocumentTag.objects.filter(company=company)


def tags_for_document(document):
    """GED9 — Tags appliqués à un document (QuerySet, distinct)."""
    return DocumentTag.objects.filter(
        company=document.company, assignments__document=document).distinct()


def documents_with_tag(tag, *, include_descendants=False):
    """GED9 — Documents portant un tag (option : + ses sous-tags descendants).

    Avec `include_descendants`, on inclut les documents étiquetés par n'importe
    quel descendant du tag dans la taxonomie (filtre hiérarchique). Borné à la
    société du tag.
    """
    tag_ids = [tag.pk]
    if include_descendants:
        frontier = [tag.pk]
        while frontier:
            children = list(DocumentTag.objects.filter(
                company=tag.company, parent_id__in=frontier
            ).values_list('pk', flat=True))
            children = [c for c in children if c not in tag_ids]
            tag_ids.extend(children)
            frontier = children
    return Document.objects.filter(
        company=tag.company, tag_assignments__tag_id__in=tag_ids).distinct()


def cabinets_for_company(company):
    """Cabinets d'une société (QuerySet, ordonné par nom)."""
    return Cabinet.objects.filter(company=company)


def coffres_for_user(user):
    """GED8 — Coffres-forts qu'un utilisateur peut voir (ACL propriétaire+admin).

    Un admin (ou superuser) voit tous les coffres de sa société ; un employé ne
    voit que SES coffres (`proprietaire`). Toujours borné à la société de
    l'utilisateur — jamais de fuite cross-société.
    """
    company = getattr(user, 'company', None)
    if company is None and not user.is_superuser:
        return Coffre.objects.none()
    qs = Coffre.objects.all()
    if user.company_id:
        qs = qs.filter(company_id=user.company_id)
    elif not user.is_superuser:
        return Coffre.objects.none()
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return qs
    return qs.filter(proprietaire_id=user.id)


#: Préfixes ``source_type`` des documents déposés en GED qui portent des
#: montants de vente (actes du dossier contractuel, ``apps.documents``).
SOURCES_A_MONTANTS_VENTE = ('documents.acte_',)
#: Suffixe ``source_type`` du PDF de la version SANS MONTANT d'un acte
#: (D-CHL5-18, ``documents.contrats.types.SUFFIXE_SANS_MONTANT``) : visible.
SUFFIXE_SANS_MONTANT = '_sans_montant'
#: ACHT1433 — sources de routage ZGED6 (``core.events.document_produit``) dont
#: le PDF porte des montants de vente (``apps/ventes/utils/pdf.py``). Un document
#: routé AVANT la pose de ``routage_source`` (clé absente) est traité comme tel :
#: jusque-là, seul ventes émettait ``document_produit``. Critique C2 : le
#: bordereau de remise (``bordereau_remise.html``) porte aussi des montants.
SOURCES_ROUTAGE_A_MONTANTS_VENTE = (
    'ventes_facture', 'ventes_avoir', 'ventes_note_debit', 'ventes_remise')


def _voit_montants_vente(user):
    """La règle des montants de vente (``ventes_voir`` ET ``prix_vente_voir`` ;
    compte hérité sans rôle fin : accès historique), lue sur l'utilisateur
    sans importer l'app qui la porte (``prochaine_action.voit_montants_vente``)."""
    if user.is_superuser or not getattr(user, 'role_id', None):
        return True
    return user.can_view_sale_prices and 'ventes_voir' in (user.role.permissions or [])


def _sans_les_sons_reserves(qs, user):
    """``qs`` sans les sons de mémos réservés au bureau pour ``user``, importés
    des pièces jointes. Mémo ou pièce supprimés depuis : plus rien ne dit si le
    son portait un montant, seul qui l'a déposé le garde. Le fichier fait foi,
    donc une copie du document est écartée aussi."""
    from apps.installations.selectors_sons import cles_des_sons_reserves
    from apps.records.models import Attachment
    from core.texte_libre import masque

    from .models import PieceJointeImportee
    if not user.company_id or not masque(user):
        return qs
    versions = DocumentVersion.objects.filter(company_id=user.company_id)
    cles = cles_des_sons_reserves(user)
    cles.update(versions.filter(
        mime__startswith='audio/',
        document_id__in=PieceJointeImportee.objects.filter(
            company_id=user.company_id, document__isnull=False).exclude(
            attachment_id__in=Attachment.objects.filter(
                company_id=user.company_id).values('pk')).values('document_id'),
    ).exclude(uploaded_by_id=user.pk, uploaded_by__isnull=False).values_list('file_key', flat=True))
    cles.discard('')
    if not cles:
        return qs
    return qs.exclude(pk__in=versions.filter(file_key__in=cles).values('document_id'))


def _sans_les_fiches_fermees(qs, user):
    """``qs`` sans les documents reliés SEULEMENT à des fiches que ``user``
    n'ouvre pas (le devis d'un collègue, un module hors de son rôle) : leurs
    fichiers suivent la fiche, comme ses pièces jointes. Restent à lui ce qu'il
    a déposé, son coffre, et le document qu'un droit d'accès lui ouvre par son
    nom ou son rôle."""
    from django.db.models import Q

    from apps.records.portee_fiches import sans_fiche_lisible

    liens = DocumentLien.objects.filter(company_id=user.company_id)
    nommes = AclGed.objects.filter(Q(utilisateur=user) | Q(role_id=user.role_id, role__isnull=False),
                                   company_id=user.company_id, document__isnull=False)
    a_lui = Q(created_by=user) | Q(coffre__proprietaire=user) | Q(pk__in=nommes.values('document_id'))
    return qs.filter(a_lui | ~sans_fiche_lisible(liens, user, 'document'))


@portee_memorisee()
def documents_visible_to_user(user):
    """GED8 + GED19 — Documents d'une société filtrés par l'ACL coffre-fort + GED19.

    Couche 1 (GED8) : les documents hors coffre (`coffre__isnull`) sont visibles
    de tout rôle ; ceux dans un coffre ne sont visibles que du propriétaire du
    coffre et des administrateurs. Couche 2 (GED19, SOFT) : si un document — ou
    un de ses dossiers ancêtres — porte une ACL GED19, l'utilisateur ne le voit
    QUE s'il y a au moins « lecture » effective (`acl_effective`). Les documents
    NON gouvernés par une ACL GED19 conservent strictement le comportement
    existant (backward-compat). Borné à la société de l'utilisateur ; l'admin /
    superuser voit tout.
    """
    if not user.company_id and not user.is_superuser:
        return Document.objects.none()
    # GED26 — la corbeille (soft-delete) est masquée par défaut : on ne liste que
    # les documents NON supprimés (`supprime_le__isnull=True`). Les documents en
    # corbeille restent en base (réversibles) mais hors des listes/recherches.
    return _bornes_de_lecture(Document.objects.filter(supprime_le__isnull=True), user)


def _bornes_de_lecture(qs, user):
    """Les couches de `documents_visible_to_user`, communes aux documents en
    place et à ceux de la corbeille : supprimer un document ne l'ouvre à personne."""
    from django.db.models import Q
    if user.company_id:
        qs = qs.filter(company_id=user.company_id)
    qs = _sans_les_sons_reserves(qs, user)
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return qs
    # Couche 1 — ACL coffre-fort (GED8).
    qs = qs.filter(Q(coffre__isnull=True) | Q(coffre__proprietaire_id=user.id))
    qs = _sans_les_fiches_fermees(qs, user)
    # ALEC18 — document produit par un AUTRE module (routage ZGED6, dépôt
    # cross-app) : `client_pii_voir`, puis la portée de son auteur (même
    # borne que les factures).
    produit = (Q(custom_data__has_key='routage_reference')
               | Q(custom_data__has_key='source_type'))
    if not user.can_view_client_pii:
        qs = qs.exclude(produit)
    elif (ids := visible_user_ids(user)) is not None:
        qs = qs.filter(~produit | Q(created_by_id__in=ids))
    # Rejeu direct 4 (D-ACAL-165, figé n° 13) — le PDF figé d'un acte du
    # dossier contractuel porte les montants de vente : hors liste, détail,
    # versions et aperçu pour qui ne les voit pas, quel qu'en soit l'auteur.
    # Sous-requête : un ``exclude`` direct sur la clé JSON écarterait aussi
    # les documents SANS ``source_type`` (NOT NULL = NULL en SQL).
    # D-CHL5-18 : le PDF d'un acte émis ou signé dans sa version SANS
    # MONTANT (source suffixée, document à part dont aucune version n'a
    # porté de montant) reste visible.
    # ACHT1433 — même borne pour le PDF d'une facture, d'un avoir ou d'une
    # note de débit routé en GED (``routage_reference`` sans ``source_type``).
    if not _voit_montants_vente(user):
        qs = qs.exclude(pk__in=Document.objects.filter(
            Q(*[('custom_data__source_type__startswith', prefixe)
                for prefixe in SOURCES_A_MONTANTS_VENTE], _connector=Q.OR)
        ).exclude(custom_data__source_type__endswith=SUFFIXE_SANS_MONTANT)
            .values('pk'))
        qs = qs.exclude(pk__in=Document.objects.filter(
            custom_data__has_key='routage_reference').filter(
            ~Q(custom_data__has_key='routage_source')
            | Q(custom_data__routage_source__in=SOURCES_ROUTAGE_A_MONTANTS_VENTE)
        ).values('pk'))
    # Couche 2 — ACL GED19 (SOFT, backward-compatible). Si AUCUNE entrée ACL
    # n'existe dans la société, on n'a rien à filtrer : comportement existant
    # préservé sans le moindre travail supplémentaire (court-circuit).
    if not AclGed.objects.filter(company_id=user.company_id).exists():
        return qs
    # Sinon, on affine : on RETIRE les seuls documents gouvernés par une ACL
    # GED19 sur lesquels l'utilisateur n'a aucun droit de lecture effectif. Les
    # documents non gouvernés restent visibles tels quels.
    refused = [
        d.pk for d in qs.select_related('folder')
        if acl_governs_target(d) and acl_effective(d, user) is None
    ]
    if refused:
        qs = qs.exclude(pk__in=refused)
    return qs


def document_ids_visibles(user):
    """ADOC3 — Sous-requête des ids de documents VISIBLES de l'utilisateur
    (coffre GED8, ACL GED19, corbeille GED26 — exactement
    `documents_visible_to_user`). Seule source des filtres des listes et
    actions qui exposent un objet RATTACHÉ à un document (versions, aperçu,
    annotations, validations OCR, approbations, liens, affectations de tags) :
    là où GET /documents/<id>/ répond 404, ces routes répondent 404 / 0 ligne."""
    return documents_visible_to_user(user).values('pk')


def mes_recents(user, *, limit=10):
    """ZGED13 — Documents récemment CONSULTÉS par l'appelant, dédupliqués et
    ordonnés par dernier accès (le plus récent en premier).

    Dérivé de `JournalAcces` (GED35, déjà tracé — aucun nouveau modèle),
    filtré `utilisateur=user`. Exclut les documents en corbeille/hors ACL via
    `documents_visible_to_user` (jamais un document qu'un collègue ne devrait
    pas voir ne remonte dans ses récents). Un collègue n'a que SES PROPRES
    accès (jamais ceux d'un autre)."""
    visibles_ids = set(
        documents_visible_to_user(user).values_list('pk', flat=True))
    vus = []
    seen = set()
    qs = (JournalAcces.objects
          .filter(company_id=user.company_id, utilisateur=user)
          .exclude(document_id__isnull=True)
          .order_by('-created_at')
          .select_related('document')[:500])
    for acces in qs:
        doc_id = acces.document_id
        if doc_id in seen or doc_id not in visibles_ids:
            continue
        seen.add(doc_id)
        vus.append(acces.document)
        if len(vus) >= limit:
            break
    return vus


def mes_derniers_depots(user, *, limit=10):
    """ZGED13 — Derniers dépôts (nouvelles versions) de l'appelant, distincts
    par document, ordonnés par date. Optionnel (section « Récents »
    complémentaire à `mes_recents`, dérivé de `DocumentVersion.uploaded_by`,
    aucun nouveau modèle)."""
    visibles_ids = set(
        documents_visible_to_user(user).values_list('pk', flat=True))
    vus = []
    seen = set()
    qs = (DocumentVersion.objects
          .filter(company_id=user.company_id, uploaded_by=user)
          .order_by('-created_at')
          .select_related('document')[:500])
    for version in qs:
        doc_id = version.document_id
        if doc_id in seen or doc_id not in visibles_ids:
            continue
        seen.add(doc_id)
        vus.append(version.document)
        if len(vus) >= limit:
            break
    return vus


def documents_in_coffre(coffre):
    """Documents rattachés à un coffre (même société)."""
    return Document.objects.filter(company=coffre.company, coffre=coffre)


def coffres_occupes_du_client(client):
    """Coffres-forts du client qui portent encore des documents, corbeille
    comprise — ``[(nom du coffre, nombre de documents)]``.

    Supprimer le client emporte ses coffres (``Coffre.client`` en cascade) et
    laisserait leurs documents HORS coffre (``Document.coffre`` détaché), donc
    lisibles par tous les rôles (couche 1 de la visibilité : ``coffre__isnull``)
    : un droit de lecture élargi, que la suppression d'un client n'accorde pas.
    """
    from django.db.models import Count
    return list(
        Document._base_manager
        .filter(company_id=client.company_id, coffre__client_id=client.pk)
        .values_list('coffre__nom')
        .annotate(nombre=Count('pk'))
        .order_by('coffre__nom'))


def porte_dans_son_nom(query):
    """DT-22 — chaque mot tapé se trouve dans le nom du document ou du fichier,
    même au milieu (« fact » trouve « 2027_facture_Benzorgati.pdf ») : la
    recherche plein-texte ne lit que des mots entiers."""
    from django.db.models import Q

    from .mots_recherche import dans_le_nom, termes
    critere = Q()
    for terme in termes(query):
        critere &= dans_le_nom(terme)
    return critere or Q(pk__in=[])


def search_documents(user, query):
    """GED11 — Recherche plein-texte Postgres (SearchVector + GIN) avec ACL.

    Filtre les documents visibles de l'utilisateur (ACL coffre-fort + société)
    par le tsvector `search_vector` (config 'french'), ordonnés par pertinence
    (`SearchRank`). Une requête vide renvoie le queryset vide. La recherche
    couvre nom, description, métadonnées et texte OCR (cf.
    `services.update_search_vector`), plus tout morceau du nom (DT-22).
    """
    from django.contrib.postgres.search import SearchQuery, SearchRank
    from django.db.models import Q

    from .texte_pdf import critere_du_texte
    base = documents_visible_to_user(user)
    if not query or not str(query).strip():
        return base.none()
    sq = SearchQuery(str(query), config='french', search_type='websearch')
    return (base.filter(Q(search_vector=sq) | critere_du_texte(query) | porte_dans_son_nom(query))
            .annotate(rank=SearchRank('search_vector', sq))
            .order_by('-rank', 'nom'))


def semantic_search_documents(user, query, *, limit=20):
    """GED12 — Recherche sémantique (pgvector cosinus), KEY-GATED no-op.

    Quand l'embedding est activé (clé présente) et la requête vectorisable, on
    classe les documents visibles par distance cosinus à l'embedding de la
    requête. Sinon (clé absente / requête non vectorisable), on RETOMBE
    proprement sur la recherche plein-texte GED11 — la fonctionnalité dégrade
    sans jamais échouer ni appeler un service payant. Borné par l'ACL/société.
    """
    from . import services
    if not services.embedding_enabled():
        return search_documents(user, query)[:limit]
    vec = services.compute_embedding(str(query) if query else '')
    if vec is None:
        return search_documents(user, query)[:limit]
    from pgvector.django import CosineDistance
    base = documents_visible_to_user(user).filter(embedding__isnull=False)
    return (base.annotate(distance=CosineDistance('embedding', vec))
            .order_by('distance')[:limit])


def retrieve_chunks(user, query, *, limit=5):
    """FG352 — Outil de récupération RAG : top-k fragments pour une question.

    Renvoie les `limit` fragments de documents (`DocumentChunk`) les plus proches
    de la question par distance cosinus dans le magasin pgvector partagé. Les
    fragments sont bornés aux documents que l'utilisateur peut VOIR (ACL
    coffre-fort + société, via `documents_visible_to_user`) — jamais de fuite
    cross-société.

    KEY-GATED no-op : sans clé d'embedding ou si la question n'est pas
    vectorisable, on renvoie une liste vide (aucun appel réseau, aucun coût) — le
    DocQA dégrade proprement plutôt que d'échouer. Le résultat est une liste de
    `DocumentChunk` (ordre = plus proche d'abord), chacun annoté de `distance`.
    """
    from .models import DocumentChunk
    from . import services
    if not services.embedding_enabled():
        return []
    if not query or not str(query).strip():
        return []
    vec = services.compute_embedding(str(query))
    if vec is None:
        return []
    from pgvector.django import CosineDistance
    # Restreint aux documents visibles de l'utilisateur (ACL + société).
    visible_ids = documents_visible_to_user(user).values_list('id', flat=True)
    base = (DocumentChunk.objects
            .filter(document_id__in=visible_ids, embedding__isnull=False))
    return list(base.annotate(distance=CosineDistance('embedding', vec))
                .order_by('distance')[:max(1, int(limit))])


def folders_for_company(company):
    """Dossiers d'une société (QuerySet)."""
    return Folder.objects.filter(company=company)


def folder_descendants(folder):
    """Sous-arbre strict d'un dossier via le chemin matérialisé."""
    return folder.descendants()


def documents_in_folder(folder):
    """Documents directement rattachés à un dossier (même société)."""
    return Document.objects.filter(company=folder.company, folder=folder)


def documents_for_company(company):
    """Documents d'une société (QuerySet) — corbeille INCLUSE.

    Renvoie tous les documents de la société, y compris ceux en corbeille
    (`supprime_le` renseigné). Pour la vue « actifs uniquement » de l'UI, passer
    par `documents_visible_to_user` (qui exclut la corbeille)."""
    return Document.objects.filter(company=company)


def statut_hors_corbeille(user, pk):
    """409 pour un document de la société qui n'est pas à la corbeille (il vient
    peut-être d'être créé : le 404 disait qu'il n'existait pas), 404 sinon."""
    existe = documents_visible_to_user(user).filter(pk=pk).exists()
    return 409 if existe else 404


@portee_memorisee()
def documents_corbeille(user):
    """GED26 — Documents EN CORBEILLE visibles de l'utilisateur (vue corbeille).

    Symétrique de `documents_visible_to_user` mais ne renvoie QUE les documents
    soft-supprimés (`supprime_le__isnull=False`) de la société de l'utilisateur,
    en respectant l'ACL coffre-fort (GED8). Borné à la société — jamais de fuite
    cross-société ; l'admin/superuser voit toute la corbeille de sa société."""
    if not user.company_id and not user.is_superuser:
        return Document.objects.none()
    return _bornes_de_lecture(Document.objects.filter(supprime_le__isnull=False), user)


def sur_documents_lus(qs, user, champ='document_id'):
    """`qs` réduit aux lignes dont le document se lit, à sa place ou à la corbeille."""
    from django.db.models import Q
    if user.is_superuser or user.is_admin_role:
        return qs
    return qs.filter(Q(**{f'{champ}__in': document_ids_visibles(user)})
                     | Q(**{f'{champ}__in': documents_corbeille(user).values('pk')}))


def ids_documents_lus(ids, user):
    """Ceux des documents `ids` de la société que `user` lit."""
    siens = Document.objects.filter(company_id=user.company_id, pk__in=ids)
    return set(sur_documents_lus(siens, user, 'pk').values_list('pk', flat=True))


def sur_dossiers_lus(qs, user):
    """`qs` sans les lignes d'un dossier que `user` ne lit pas."""
    from django.db.models import Q
    dossiers = Folder.objects.filter(company_id=user.company_id)
    lisibles = folders_visibles(dossiers, user)
    return qs if lisibles is dossiers else qs.filter(
        Q(folder__isnull=True) | Q(folder_id__in=lisibles.values('pk')))


def latest_version(document):
    """Dernière version (numéro le plus élevé) d'un document, ou None."""
    return document.versions.order_by('-version').first()


def cle_stockage_referencee(cle):
    """ALEA13-revue — True si une version GED pointe encore sur l'objet de
    stockage ``cle`` (``DocumentVersion.file_key``).

    Garde-fou AVANT d'effacer un objet MinIO depuis une autre app (photo de
    visite supprimée…) : un fichier classé en GED ne doit jamais perdre son
    contenu. Exception délibérée à la règle « bornée à une société » : une
    clé de stockage est un identifiant physique unique, et le doute doit
    toujours conserver le fichier."""
    cle = (cle or '').strip()
    if not cle:
        return False
    return DocumentVersion.objects.filter(file_key=cle).exists()


# ── NTPRT13 — "Mes documents" (GED partagée avec le portail CLIENT) ────────
#
# Critère d'acceptation : un document GED SANS ACL explicite pour ce client
# n'apparaît JAMAIS côté portail. On ne résout donc QUE les ACL directement
# posées sur le DOCUMENT avec ``client_id`` — jamais l'héritage dossier
# (``AclGed.herite``/``folder``), qui resterait un canal invisible pour ce
# critère (hors périmètre de cette tâche — l'héritage sert la GED interne).

def documents_par_source(company, *, source_type, source_id, vivants=True):
    """TOUS les documents déposés pour cet objet métier source (liste, plus
    ancien d'abord), bornés à la société. ``services.find_document_by_source``
    n'en rend qu'un, le plus ancien, corbeille comprise : après une mise en
    corbeille suivie d'un nouveau dépôt, c'est l'ancien. ``vivants=True``
    (défaut) écarte la corbeille — le premier de la liste est alors le
    document que ``deposit_document(versionner_si_modifie=True)`` versionne ;
    ``vivants=False`` les rend tous (retirer un partage partout, y compris
    sur un document qu'on restaurerait de la corbeille). Lecture pure."""
    from .services import SOURCE_ID_KEY, SOURCE_TYPE_KEY
    if company is None or source_type is None or source_id is None:
        return []
    qs = Document.objects.filter(
        company=company,
        custom_data__contains={SOURCE_TYPE_KEY: source_type,
                               SOURCE_ID_KEY: source_id})
    if vivants:
        qs = qs.filter(supprime_le__isnull=True)
    return list(qs.order_by('id'))


def documents_partages_client_portail(company, client_id):
    """Documents GED partagés EXPLICITEMENT avec ``client_id`` (QuerySet, plus
    récent d'abord). ``company``/``client_id`` absents → queryset vide."""
    if company is None or not client_id:
        return Document.objects.none()
    from .models import LIFECYCLE_OBSOLETE
    doc_ids = (AclGed.objects
               .filter(company=company, client_id=client_id,
                       document__isnull=False)
               .values_list('document_id', flat=True))
    # ADOC128 — un document déclaré « obsolète » n'est plus diffusé au client
    # (liste, détail, téléchargement, export, recherche) ; « archivé » reste
    # visible (son propre document).
    return (Document.objects
            .filter(company=company, id__in=doc_ids,
                    supprime_le__isnull=True)
            .exclude(statut=LIFECYCLE_OBSOLETE)
            .order_by('-created_at', '-id'))


def noms_documents_partages_par_sources(company, client_id, sources):
    """Noms des documents partagés avec ``client_id`` (vivants, non obsolètes :
    ``documents_partages_client_portail``) dont la trace de dépôt est l'une des
    ``sources`` — ``[(source_type, source_id)]`` —, dans l'ordre des sources.
    Un document à la corbeille n'est jamais nommé ; son redépôt partagé l'est."""
    voulues = {(str(source_type), str(source_id)): rang
               for rang, (source_type, source_id) in enumerate(sources)}
    if not voulues:
        return []
    trouves = []
    for doc_id, nom, trace in documents_partages_client_portail(
            company, client_id).values_list('id', 'nom', 'custom_data'):
        trace = trace if isinstance(trace, dict) else {}
        rang = voulues.get((str(trace.get('source_type')),
                            str(trace.get('source_id'))))
        if rang is not None:
            trouves.append((rang, doc_id, nom))
    return [nom for _rang, _id, nom in sorted(trouves)]


def document_partage_client_portail(company, client_id, document_id):
    """UN document GED partagé avec ``client_id``, ou ``None``.

    Un document existant mais SANS ACL explicite pour ce client — ou d'une
    autre société — est INTROUVABLE : jamais « trouvé puis refusé »."""
    if not document_id:
        return None
    return documents_partages_client_portail(
        company, client_id).filter(pk=document_id).first()


# ── NTPRT31 — Ressources marketing partenaire (partage GLOBAL par rôle) ────
#
# Contrairement à NTPRT13 (partage PAR CLIENT via ``AclGed.client``), une
# ressource partenaire (logo, fiche produit, argumentaire) est partagée avec
# TOUS les partenaires d'une société en une seule ACL sur le RÔLE SYSTÈME
# « Portail partenaire » (``apps.roles.ROLE_PORTAIL_PARTENAIRE`` — le même
# rôle porté par CHAQUE compte partenaire provisionné, NTPRT4) — jamais un
# nouveau modèle de partage, jamais une ACL par partenaire à multiplier.

def ressources_partenaire_portail(company):
    """Documents GED partagés GLOBALEMENT avec le rôle « Portail partenaire »
    (QuerySet, plus récent d'abord). Un document SANS cette ACL explicite —
    « interne uniquement » — n'apparaît JAMAIS ici (critère d'acceptation
    NTPRT31), même consultable en interne par ailleurs."""
    from apps.roles.permissions_registre import ROLE_PORTAIL_PARTENAIRE

    if company is None:
        return Document.objects.none()
    from .models import LIFECYCLE_ARCHIVE, LIFECYCLE_OBSOLETE
    doc_ids = (AclGed.objects
               .filter(company=company, document__isnull=False,
                       role__nom=ROLE_PORTAIL_PARTENAIRE)
               .values_list('document_id', flat=True))
    # ADOC128 — une ressource « obsolète » ou « archivée » n'est plus diffusée
    # aux partenaires (ni listée, ni détaillée, ni téléchargeable).
    return (Document.objects
            .filter(company=company, id__in=doc_ids,
                    supprime_le__isnull=True)
            .exclude(statut__in=[LIFECYCLE_OBSOLETE, LIFECYCLE_ARCHIVE])
            .order_by('-created_at', '-id'))


def ressource_partenaire_portail(company, document_id):
    """UNE ressource marketing partagée globalement avec les partenaires, ou
    ``None`` — un document sans cette ACL (ou d'une autre société) est
    INTROUVABLE, jamais « trouvé puis refusé »."""
    if not document_id:
        return None
    return ressources_partenaire_portail(company).filter(pk=document_id).first()


def partages_for_company(company):
    """GED20 — Partages publics tokenisés d'une société (QuerySet).

    Borné à la société — jamais de fuite cross-société. Sert le CRUD de gestion
    (création/révocation/liste), distinct de l'accès public (token-only).

    DT-51 — ``derniere_ouverture`` : la dernière fois que le lien a servi son
    document (vide pour les ouvertures d'avant le 02/01/2027, comptées seulement)."""
    ouvertures = JournalAcces.objects.filter(
        document=OuterRef('document'),
        source_ref=Concat(Value(source_du_partage('')), Cast(OuterRef('pk'), CharField())),
    ).order_by('-created_at')
    return PartageGed.objects.filter(company=company).prefetch_related('autres_documents').annotate(
        derniere_ouverture=Subquery(ouvertures.values('created_at')[:1]))


def versions_for_document(document):
    """Versions d'un document (QuerySet, plus récente d'abord)."""
    return DocumentVersion.objects.filter(document=document)


def documents_for_target(company, target):
    """GED6 — Documents GED liés à un objet métier (reverse lookup, scopé société).

    `target` est une instance métier autorisée (lead, devis, facture, chantier…).
    Retourne les Documents (distincts) rattachés à cette cible via `DocumentLien`,
    bornés à `company`. Lecture cross-app sans importer `ged.models` ailleurs.
    """
    from django.contrib.contenttypes.models import ContentType
    ct = ContentType.objects.get_for_model(type(target))
    return Document.objects.filter(
        company=company,
        liens__content_type=ct,
        liens__object_id=target.pk,
    ).distinct()


def liens_for_target(company, target):
    """GED6 — Liens (DocumentLien) rattachés à un objet métier, scopés société."""
    from django.contrib.contenttypes.models import ContentType
    ct = ContentType.objects.get_for_model(type(target))
    return DocumentLien.objects.filter(
        company=company, content_type=ct, object_id=target.pk)


def demandes_approbation_for_company(company):
    """GED18 — Demandes d'approbation/revue d'une société (QuerySet)."""
    return DemandeApprobation.objects.filter(company=company)


def demandes_approbation_for_document(document):
    """GED18 — Demandes d'approbation d'un document (QuerySet, récentes d'abord)."""
    return DemandeApprobation.objects.filter(
        company=document.company, document=document)


def pending_demande_for_document(document):
    """GED18 — Demande EN ATTENTE d'un document (au plus une), ou None."""
    from .models import APPROBATION_EN_ATTENTE
    return (DemandeApprobation.objects
            .filter(company=document.company, document=document,
                    statut=APPROBATION_EN_ATTENTE)
            .first())


def demandes_approbation_en_attente(company):
    """XKB1 — Demandes d'approbation/revue EN ATTENTE d'une société
    (QuerySet). Sélecteur company-wide utilisé par l'agrégateur d'approbations
    cross-app (``apps/reporting``). Lecture seule, scopée société."""
    from .models import APPROBATION_EN_ATTENTE
    return (DemandeApprobation.objects
            .filter(company=company, statut=APPROBATION_EN_ATTENTE)
            .select_related('document', 'demandeur')
            .order_by('created_at', 'id'))


# ── GED19 — ACL par dossier/document (héritage + override) ──────────────

def _folder_chain_ids(folder):
    """pk des dossiers de la cible (le plus PROCHE d'abord) → racine.

    Décode le chemin matérialisé `Folder.path` ("/1/4/9/") en liste de pk du
    plus proche (la cible elle-même) au plus lointain (la racine). Pas de
    requête : la chaîne entière est portée par `path`.
    """
    if folder is None or not folder.path:
        return [folder.pk] if folder is not None and folder.pk else []
    ids = [int(p) for p in folder.path.strip('/').split('/') if p]
    ids.reverse()  # plus proche (self) d'abord, racine en dernier
    return ids


def acl_entries_for_target(target):
    """GED19 — Entrées ACL pertinentes pour une cible (document OU dossier).

    Retourne un QuerySet `AclGed` borné à la société, couvrant :
      * l'override direct sur la cible (document ou dossier), ET
      * toute la chaîne de dossiers ancêtres (héritage), via `Folder.path`.
    Ordonné du plus PROCHE (override) au plus lointain (racine) — la résolution
    `acl_effective` n'a plus qu'à prendre le premier scope qui statue.
    """
    from django.db.models import Q
    if isinstance(target, Document):
        company = target.company
        folder = target.folder
        cond = Q(document=target)
    else:  # Folder
        company = target.company
        folder = target
        cond = Q()
    chain = _folder_chain_ids(folder)
    if chain:
        cond = cond | Q(folder_id__in=chain)
    if not cond:
        return AclGed.objects.none()
    # ADOC16 — un partage PORTAIL (client NTPRT13, rôle portail NTPRT31) ne
    # gouverne pas la visibilité INTERNE : il ne cache jamais un document aux
    # employés. Le portail lit ces entrées par ses sélecteurs dédiés.
    from apps.roles.permissions_registre import CANONICAL_PORTAIL_ROLES
    noms_portail = [nom for nom, _perms in CANONICAL_PORTAIL_ROLES]
    return (AclGed.objects.filter(cond, company=company)
            .filter(client__isnull=True)
            .exclude(role__nom__in=noms_portail))


def _principal_matches(entry, user):
    """True si l'entrée ACL s'applique à `user` (par utilisateur OU par rôle)."""
    if entry.utilisateur_id and entry.utilisateur_id == user.id:
        return True
    if entry.role_id and getattr(user, 'role_id', None) == entry.role_id:
        return True
    return False


def acl_effective(document_or_folder, user):
    """GED19 — Niveau d'accès EFFECTIF d'un utilisateur sur un document/dossier.

    Résout les droits en remontant la chaîne du chemin matérialisé `Folder.path`
    (HÉRITAGE) et en appliquant l'OVERRIDE le plus proche :

      * l'admin / superuser de la société a toujours « gestion » (jamais bloqué
        par une ACL) ;
      * le scope le PLUS PROCHE qui statue gagne — un override direct sur le
        document l'emporte sur son dossier, un dossier proche sur un ancêtre ;
      * à scope égal, le niveau le PLUS PERMISSIF parmi les entrées qui matchent
        le principal (utilisateur ET/OU rôle) gagne ;
      * une entrée d'un dossier ANCÊTRE ne se propage que si `herite=True` ; une
        entrée posée DIRECTEMENT sur la cible (document, ou le dossier lui-même)
        s'applique toujours, `herite` ou non.

    BACKWARD-COMPAT : si AUCUNE entrée ne couvre la cible, on renvoie ``None``
    (« pas d'ACL GED19 sur cette cible ») — l'appelant retombe alors sur le
    comportement existant (ACL coffre-fort GED8 + scoping société). Renvoie
    l'un de 'lecture'/'ecriture'/'gestion', ou ``None`` si non gouverné.

    Toujours borné à la société ; jamais de fuite cross-société.
    """
    if user is None or not getattr(user, 'is_authenticated', False):
        return None
    # Hors société de la cible : non gouverné par cette ACL (le scoping société
    # de l'appelant tranche). APFS114 (D-APFS-2) — seul le superuser SANS
    # société est excepté (même prédicat que ``core.mixins.company_qs``).
    target_company_id = getattr(document_or_folder, 'company_id', None)
    plateforme = user.is_superuser and not user.company_id
    if not plateforme and user.company_id != target_company_id:
        return None
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return 'gestion'

    is_document = isinstance(document_or_folder, Document)
    if is_document:
        direct_id = ('document', document_or_folder.pk)
        chain = _folder_chain_ids(document_or_folder.folder)
    else:
        direct_id = ('folder', document_or_folder.pk)
        chain = _folder_chain_ids(document_or_folder)

    entries = list(acl_entries_for_target(document_or_folder))
    # XGED21 — une règle ACL par métadonnée qui matche compte comme une entrée
    # DIRECTE sur la cible (proximité 0) : elle ne fait qu'AJOUTER une
    # candidate au calcul du meilleur rang, jamais un court-circuit — un
    # override direct plus spécifique reste possible au même scope.
    metadonnee_rank = (
        _acl_metadonnee_rank(document_or_folder, user) if is_document else None)
    if not entries and metadonnee_rank is None:
        return None

    # Rang de proximité de chaque scope : 0 = override direct (le plus proche),
    # puis 1, 2… en remontant la chaîne de dossiers vers la racine.
    proximity = {}
    if is_document:
        proximity[('document', document_or_folder.pk)] = 0
        for depth, fid in enumerate(chain):
            proximity[('folder', fid)] = depth + 1
    else:
        for depth, fid in enumerate(chain):
            proximity[('folder', fid)] = depth

    best_scope = None       # rang de proximité le plus petit qui statue
    best_rank = 0           # niveau le plus permissif à ce scope
    if metadonnee_rank is not None:
        best_scope = 0
        best_rank = metadonnee_rank
    for entry in entries:
        if not _principal_matches(entry, user):
            continue
        scope = (('document', entry.document_id) if entry.document_id
                 else ('folder', entry.folder_id))
        prox = proximity.get(scope)
        if prox is None:
            continue
        # Une entrée d'un ancêtre (pas le scope direct) ne compte que si elle
        # est marquée héritée vers le bas.
        is_direct = (scope == direct_id)
        if not is_direct and not entry.herite:
            continue
        rank = ACL_RANK.get(entry.niveau, 0)
        if best_scope is None or prox < best_scope:
            best_scope = prox
            best_rank = rank
        elif prox == best_scope and rank > best_rank:
            best_rank = rank

    if best_scope is None:
        return None
    for code, r in ACL_RANK.items():
        if r == best_rank:
            return code
    return None


def _acl_metadonnee_rank(document, user):
    """XGED21 — Rang ACL le plus permissif qu'une `RegleAclMetadonnee` ACTIVE
    octroie à `user` (via son rôle) sur `document`, ou ``None`` si aucune règle
    active ne matche/ne cible son rôle.

    Recalcul IMMÉDIAT à chaque appel (aucune ligne matérialisée) : poser ou
    retirer un tag/une métadonnée change instantanément le résultat. Réutilise
    le même contexte plat que `RegleDossier`/`RegleApprobationGed` (XGED19/20)
    pour rester cohérent avec le reste du moteur de règles GED."""
    role_id = getattr(user, 'role_id', None)
    if not role_id:
        return None
    regles = list(
        RegleAclMetadonnee.objects
        .filter(company_id=document.company_id, actif=True, role_id=role_id)
        .order_by('-priorite', '-id'))
    if not regles:
        return None
    from core.rules import evaluate_condition_group

    from . import services
    contexte = services._document_contexte_regle(document)
    best_rank = None
    for regle in regles:
        try:
            matched = evaluate_condition_group(regle.condition_group, contexte)
        except Exception:  # pragma: no cover - défensif, jamais bloquant.
            logger.warning("acl metadonnee rank : échec ignoré, comportement dégradé", exc_info=True)
            matched = False
        if not matched:
            continue
        rank = ACL_RANK.get(regle.niveau, 0)
        if best_rank is None or rank > best_rank:
            best_rank = rank
    return best_rank


def acl_governs_target(target):
    """GED19 — True si AU MOINS une entrée ACL couvre la cible (override/héritage).

    Permet à l'appelant de savoir si la cible est gouvernée par une ACL GED19
    (et donc si `acl_effective` est l'autorité) ou si elle retombe sur le
    comportement existant (backward-compat).
    """
    return acl_entries_for_target(target).exists()


ACL_MESSAGES = {
    'lecture': "Droit de lecture requis sur cette cible.",
    'ecriture': "Droit d'écriture requis sur cette cible.",
    'gestion': "Droit de gestion requis sur cette cible.",
}


def assert_acl_niveau(target, user, niveau):
    """ADOC5 — LA garde des écritures GED : lève `PermissionError` si
    `user` n'a pas au moins `niveau` ('lecture'/'ecriture'/'gestion') sur
    `target` (document ou dossier) selon l'ACL GED19 effective.

    Une cible NON gouvernée par une ACL garde le comportement existant
    (aucun refus : les paliers de rôle de la vue tranchent). Une cible
    gouvernée sans aucun droit pour l'utilisateur est refusée. L'admin a
    toujours « gestion ». Renvoie le niveau effectif (ou ``None``)."""
    effectif = acl_effective(target, user)
    if effectif is None:
        if acl_governs_target(target):
            raise PermissionError(ACL_MESSAGES[niveau])
        return None
    if ACL_RANK.get(effectif, 0) < ACL_RANK[niveau]:
        raise PermissionError(ACL_MESSAGES[niveau])
    return effectif


def folder_lisible(folder, user):
    """ADOC5 — True si `user` peut LIRE ce dossier (ACL GED19 : un dossier
    gouverné sans droit effectif pour lui est invisible)."""
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return True
    if acl_effective(folder, user) is not None:
        return True
    return not acl_governs_target(folder)


def folders_visibles(qs, user):
    """ADOC5 — Restreint un QuerySet de dossiers à ceux que `user` peut lire
    (même règle SOFT que `documents_visible_to_user` : sans aucune ACL dans
    la société, rien n'est filtré)."""
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return qs
    if not AclGed.objects.filter(company_id=user.company_id).exists():
        return qs
    refuses = [f.pk for f in qs if not folder_lisible(f, user)]
    if refuses:
        qs = qs.exclude(pk__in=refuses)
    return qs


def acls_for_document(document):
    """GED19 — Entrées ACL posées DIRECTEMENT sur un document (QuerySet)."""
    return AclGed.objects.filter(company=document.company, document=document)


def acls_for_folder(folder):
    """GED19 — Entrées ACL posées DIRECTEMENT sur un dossier (QuerySet)."""
    return AclGed.objects.filter(company=folder.company, folder=folder)


# ── XGED22 — Rapport de permissions effectives ──────────────────────────────

def permissions_effectives(document_or_folder):
    """XGED22 — Niveau effectif de CHAQUE utilisateur/rôle de la société sur
    une cible (document OU dossier), avec la JUSTIFICATION de la résolution.

    Pour chaque `CustomUser` de la société (admin ET non-admin) renvoie un
    dict ``{'type': 'utilisateur', 'id', 'label', 'niveau', 'source'}`` où
    `source` est l'une de : ``admin`` (contournement inconditionnel GED19),
    ``override_document``/``override_dossier`` (entrée ACL DIRECTE sur la
    cible), ``heritage_dossier`` (entrée ACL héritée d'un ancêtre — le libellé
    précise le dossier d'où elle vient), ``regle_metadonnee`` (XGED21),
    ``aucune`` (non gouverné — comportement GED19 par défaut). Le rang le PLUS
    PERMISSIF gagne quand plusieurs sources s'appliquent au même utilisateur
    (même règle que `acl_effective`), mais on conserve ici la source qui a
    PRODUIT ce rang pour l'audit. Ne modifie jamais rien (lecture seule).

    Toujours bornée à la société de la cible (aucune fuite cross-société).
    """
    from django.contrib.auth import get_user_model

    company = document_or_folder.company
    User = get_user_model()

    lignes = []
    for user in (User.objects.filter(company=company)
                 .select_related('role').order_by('username')):
        niveau = acl_effective(document_or_folder, user)
        source = _justifie_acl_effective(document_or_folder, user, niveau)
        lignes.append({
            'type': 'utilisateur',
            'id': user.pk,
            'label': user.username,
            'niveau': niveau,
            'source': source,
            'voit': _ouvre(document_or_folder, user),
        })
    return lignes


def _ouvre(cible, user):
    """Ce que la personne voit VRAIMENT : mêmes bornes que les listes (droit du module, coffre, fiches
    fermées, montants, ACL). Un niveau vide veut dire « aucune règle posée », pas « aucun accès »."""
    from types import SimpleNamespace

    from authentication.permissions import LectureDuModule
    from authentication.selectors import peut_se_connecter
    from .views import DocumentViewSet
    if not peut_se_connecter(user) or not LectureDuModule().has_permission(
            SimpleNamespace(method='GET', user=user), DocumentViewSet()):
        return False
    if isinstance(cible, Document):
        return _bornes_de_lecture(Document.objects.filter(pk=cible.pk), user).exists()
    return folder_lisible(cible, user)


def _justifie_acl_effective(document_or_folder, user, niveau):
    """XGED22 — Détermine la SOURCE du niveau résolu par `acl_effective` pour
    `user` sur `document_or_folder` (audit — jamais de second calcul du
    niveau lui-même, uniquement de sa provenance)."""
    if user is None or not getattr(user, 'is_authenticated', False):
        return 'aucune'
    target_company_id = getattr(document_or_folder, 'company_id', None)
    if not user.is_superuser and user.company_id != target_company_id:
        return 'aucune'
    if getattr(user, 'is_admin_role', False) or user.is_superuser:
        return 'admin'
    if niveau is None:
        return 'aucune'

    is_document = isinstance(document_or_folder, Document)
    direct_folder = (
        document_or_folder.folder if is_document else document_or_folder)

    # Override direct sur la cible elle-même (document ou dossier lui-même).
    direct_entries = (
        acls_for_document(document_or_folder) if is_document
        else acls_for_folder(document_or_folder))
    for entry in direct_entries:
        if _principal_matches(entry, user) and entry.niveau == niveau:
            return 'override_document' if is_document else 'override_dossier'

    # Règle XGED21 par métadonnée (documents uniquement).
    if is_document and _acl_metadonnee_rank(document_or_folder, user) == \
            ACL_RANK.get(niveau, 0):
        return 'regle_metadonnee'

    # Héritage d'un dossier ancêtre.
    chain = _folder_chain_ids(direct_folder)
    for fid in chain:
        for entry in AclGed.objects.filter(
                company=target_company_id, folder_id=fid, herite=True):
            if _principal_matches(entry, user) and entry.niveau == niveau:
                return 'heritage_dossier'
    return 'aucune'


# ── GED22 — Politiques de rétention (durée de conservation + échéance) ─────

def politiques_retention_for_company(company, *, actif_only=False):
    """GED22 — Politiques de rétention d'une société (QuerySet, scopé société).

    Avec `actif_only`, ne renvoie que les politiques actives. Borné à la société
    — jamais de fuite cross-société.
    """
    qs = PolitiqueRetention.objects.filter(company=company)
    if actif_only:
        qs = qs.filter(actif=True)
    return qs


def _politique_couvre_document(politique, document):
    """True si une politique (active) couvre ce document, selon sa portée.

    Portées :
      * dossier  : le document vit dans ce dossier OU son sous-arbre (chemin
        matérialisé `Folder.path`) ;
      * cabinet  : le dossier du document appartient à ce cabinet ;
      * type     : la catégorie (`type_document`) correspond — comparée au
        `type_document` du document s'il existe (sinon non couvert) ;
      * global   : couvre tous les documents de la société.
    Toujours dans la même société (présupposé par l'appelant).
    """
    scope = politique.scope
    if scope == 'dossier':
        folder = document.folder
        if folder is None:
            return False
        target = politique.folder
        if target is None:
            return False
        # Le dossier du document est la cible elle-même OU un descendant
        # (son chemin matérialisé commence par celui de la cible).
        return bool(folder.path and target.path
                    and folder.path.startswith(target.path))
    if scope == 'cabinet':
        folder = document.folder
        return folder is not None and folder.cabinet_id == politique.cabinet_id
    if scope == 'type':
        doc_type = _document_type(document)
        if not doc_type:
            return False
        return doc_type.lower() == politique.type_document.strip().lower()
    # global — couvre tout document de la société.
    return True


def _document_type(document):
    """Catégorie libre d'un document, pour la portée `type` d'une politique.

    Le modèle Document n'a pas de champ catégorie dédié : on lit une éventuelle
    valeur dans ses métadonnées typées (`custom_data`) sous l'une des clés
    usuelles (`type_document`/`type`/`categorie`). Renvoie '' si absente — un
    document sans catégorie n'est jamais couvert par une politique typée."""
    data = getattr(document, 'custom_data', None) or {}
    if not isinstance(data, dict):
        return ''
    for key in ('type_document', 'type', 'categorie'):
        val = data.get(key)
        if val:
            return str(val).strip()
    return ''


def politique_applicable(document, *, politiques=None):
    """GED22 — Politique de rétention ACTIVE la PLUS SPÉCIFIQUE pour un document.

    Parmi les politiques actives de la société qui couvrent le document, retient
    la plus spécifique (dossier > cabinet > type > global) ; à spécificité égale,
    la durée de conservation la PLUS COURTE l'emporte (la contrainte la plus
    stricte gagne), puis le plus petit id (déterministe). Renvoie la
    `PolitiqueRetention` retenue, ou ``None`` si aucune ne couvre le document.

    `politiques` permet de passer une liste pré-chargée (évite une requête par
    document quand on en balaie plusieurs).
    """
    if politiques is None:
        politiques = list(
            politiques_retention_for_company(document.company, actif_only=True))
    best = None
    for pol in politiques:
        if not _politique_couvre_document(pol, document):
            continue
        if best is None:
            best = pol
            continue
        if pol.scope_rank > best.scope_rank:
            best = pol
        elif pol.scope_rank == best.scope_rank:
            if pol.duree_conservation_jours < best.duree_conservation_jours:
                best = pol
            elif (pol.duree_conservation_jours == best.duree_conservation_jours
                  and pol.pk < best.pk):
                best = pol
    return best


def duree_retention_applicable(company, *, type_document=''):
    """GED22 — Durée de conservation (en JOURS) applicable à une CATÉGORIE.

    Point d'entrée cross-app LECTURE SEULE (NTDOC32) : une autre app qui
    conserve ses propres pièces (ex. les dépôts de contrepartie de
    ``contrats``) a besoin de la durée de rétention configurée par la société
    SANS avoir de ``ged.Document`` à présenter — et surtout sans coder une
    durée en dur.

    Parmi les politiques ACTIVES de la société, ne retient que celles qui
    peuvent s'appliquer hors arborescence GED : portée ``global`` (couvre
    tout) et portée ``type`` dont la catégorie correspond à ``type_document``.
    Les portées ``cabinet``/``dossier`` sont ignorées (elles n'ont de sens que
    pour un document rangé dans l'arborescence). À spécificité égale, la durée
    la PLUS COURTE gagne (la contrainte la plus stricte), puis le plus petit
    id (déterministe).

    Renvoie un entier de jours, ou ``None`` si aucune politique ne s'applique —
    l'appelant NE DOIT alors rien purger (jamais de durée par défaut).
    """
    cible = (type_document or '').strip().lower()
    best = None
    for pol in politiques_retention_for_company(company, actif_only=True):
        scope = pol.scope
        if scope == 'type':
            if not cible or pol.type_document.strip().lower() != cible:
                continue
        elif scope != 'global':
            continue
        if best is None:
            best = pol
            continue
        if pol.scope_rank > best.scope_rank:
            best = pol
        elif pol.scope_rank == best.scope_rank:
            if pol.duree_conservation_jours < best.duree_conservation_jours:
                best = pol
            elif (pol.duree_conservation_jours == best.duree_conservation_jours
                  and pol.pk < best.pk):
                best = pol
    return best.duree_conservation_jours if best is not None else None


def documents_echus(company, today=None):
    """GED22 — Documents ÉCHUS au regard de leur politique de rétention applicable.

    Pour chaque document de la société, on résout la politique de rétention
    ACTIVE la plus spécifique (`politique_applicable`) puis on compare l'ÂGE du
    document — calculé depuis sa date de création (`Document.created_at`) jusqu'à
    `today` — à la durée de conservation. Un document est échu quand son âge (en
    jours) DÉPASSE STRICTEMENT la durée de conservation de sa politique.

    L'échéance est purement CONSULTATIVE : cette fonction LIT et LISTE seulement
    — elle ne modifie ni ne supprime jamais aucun document (jamais destructif).

    `today` (date OU datetime) est INJECTABLE et propagé jusqu'au calcul d'âge ;
    par défaut on prend la date du jour (`timezone.localdate()`). Renvoie une
    liste de tuples ``(document, politique, jours_depasses)`` triée du plus en
    retard au moins en retard, bornée à la société.
    """
    import datetime

    from django.utils import timezone

    if today is None:
        today = timezone.localdate()
    elif isinstance(today, datetime.datetime):
        # datetime → date (on raisonne en jours pleins)
        today = today.date()

    politiques = list(
        politiques_retention_for_company(company, actif_only=True))
    if not politiques:
        return []

    documents = (Document.objects.filter(company=company)
                 .select_related('folder', 'folder__cabinet'))
    echus = []
    for document in documents:
        politique = politique_applicable(document, politiques=politiques)
        if politique is None:
            continue
        created = document.created_at
        if created is None:
            continue
        created_date = created.date() if hasattr(created, 'date') else created
        age_jours = (today - created_date).days
        depasses = age_jours - politique.duree_conservation_jours
        if depasses > 0:
            echus.append((document, politique, depasses))
    echus.sort(key=lambda item: (-item[2], item[0].pk))
    return echus


def archivages_legaux_for_company(company):
    """GED23 — Archivages légaux d'une société (QuerySet, scopé société).

    Lecture seule, bornée à la société — jamais de fuite cross-société. Les
    archivages sont des traces immuables (write-once) ; on ne les modifie ni ne
    les supprime via cette couche."""
    return (ArchivageLegal.objects.filter(company=company)
            .select_related('document', 'version', 'archive_par'))


def archivage_legal_for_document(document):
    """GED23 — Archivage légal d'un document (ou None s'il n'est pas archivé)."""
    return (ArchivageLegal.objects
            .filter(document=document)
            .select_related('document', 'version', 'archive_par')
            .first())


def legal_holds_for_company(company):
    """GED24 — Rétentions légales (legal holds) d'une société (QuerySet).

    Lecture bornée à la société — jamais de fuite cross-société. Inclut les
    holds actifs ET levés (l'historique est conservé) ; filtrer sur `actif` au
    besoin côté appelant."""
    return (LegalHold.objects.filter(company=company)
            .select_related('document', 'place_par', 'leve_par'))


def legal_hold_actif_for_document(document):
    """GED24 — Premier legal hold ACTIF d'un document (ou None s'il est libre)."""
    return (LegalHold.objects
            .filter(document=document, actif=True)
            .select_related('document', 'place_par')
            .first())


def demandes_signature_for_company(company):
    """GED30 — Demandes de signature électronique d'une société (QuerySet).

    Lecture bornée à la société — jamais de fuite cross-société. Inclut tous les
    statuts (en attente / signée / refusée / annulée) ; filtrer côté appelant au
    besoin."""
    from .models import DemandeSignatureDocument
    return (DemandeSignatureDocument.objects.filter(company=company)
            .select_related('document', 'created_by'))


def signataires_for_demande(demande):
    """XGED2 — Destinataires ordonnés d'une demande de signature (QuerySet)."""
    return demande.signataires.all()


# ── GED35 — Journal d'audit d'accès aux documents ───────────────────────────

def type_acces_public():
    """GED35 — Clé du type d'accès « lien public tokenisé » (lecture seule).

    Accesseur cross-app : une app SUPÉRIEURE (une salle de données, par
    exemple) qui journalise un accès public via ``services.journaliser_acces``
    a besoin de cette clé SANS importer ``ged.models``."""
    from .models import ACCES_PUBLIC
    return ACCES_PUBLIC


def journal_acces_for_company(company, *, document=None, utilisateur=None,
                              type_acces=None, source_refs=None):
    """GED35 — Entrées d'audit d'accès d'une société (QuerySet, scopé société).

    Lecture bornée à la société — jamais de fuite cross-société. Filtres
    optionnels : `document`, `utilisateur`, `type_acces`, et `source_refs`
    (NTDOC14 — itérable de références opaques ``"<app>.<objet>:<id>"``, pour
    qu'un module supérieur relise SON propre journal sans importer la GED).
    Ordonné du plus récent au plus ancien (cf. Meta.ordering)."""
    from .models import JournalAcces
    qs = JournalAcces.objects.filter(company=company).select_related(
        'document', 'utilisateur')
    if document is not None:
        qs = qs.filter(document=document)
    if utilisateur is not None:
        qs = qs.filter(utilisateur=utilisateur)
    if type_acces:
        qs = qs.filter(type_acces=type_acces)
    if source_refs is not None:
        qs = qs.filter(source_ref__in=list(source_refs))
    return qs


# ── XGED17 — Comparaison de versions ────────────────────────────────

def comparer_versions(v1, v2):
    """XGED17 — Diff de métadonnées (toujours) + diff textuel unifié (si les
    deux versions ont un texte plein-texte/OCR). `v1`/`v2` sont des
    `DocumentVersion` du MÊME document (validé par l'appelant)."""
    meta_fields = ['filename', 'size', 'mime', 'checksum']
    diff_meta = {}
    for f in meta_fields:
        a, b = getattr(v1, f, None), getattr(v2, f, None)
        if a != b:
            diff_meta[f] = {'v1': a, 'v2': b}
    uploaded_by_1 = nom_affiche(v1.uploaded_by)
    uploaded_by_2 = nom_affiche(v2.uploaded_by)
    if uploaded_by_1 != uploaded_by_2:
        diff_meta['uploaded_by'] = {'v1': uploaded_by_1, 'v2': uploaded_by_2}
    # ADOC17 — le texte OCR et les métadonnées custom vivent sur le DOCUMENT,
    # pas sur la version : les comparer entre deux versions du même document
    # annoncerait « aucune différence » à tort. Le comparateur ne prétend
    # donc rien sur eux (aucun texte n'est stocké par version).
    return {
        'metadonnees': diff_meta,
        'texte_disponible': False,
        'diff_texte': [],
        'message': 'Comparaison du texte indisponible : le texte OCR '
                   "n'est pas conservé par version.",
    }


# ── XGED15 — Timeline documentaire (journal auto + chatter FG7) ─────

def timeline_document(document):
    """XGED15 — Timeline mêlant le journal automatique (`DocumentActivity`) et
    les notes/@mentions génériques (`records.Comment`), triée chronologiquement
    (plus récent d'abord). Réutilise le chatter FG7 déjà branché sur
    `ged.document` via `ALLOWED_TARGETS` — pas de système parallèle."""
    from django.contrib.contenttypes.models import ContentType

    from .models import DocumentActivity

    entries = []
    for act in DocumentActivity.objects.filter(document=document).select_related(
            'utilisateur'):
        entries.append({
            'type': 'activite',
            'evenement': act.type_evenement,
            'message': act.message,
            'utilisateur': nom_affiche(act.utilisateur),
            'created_at': act.created_at,
        })
    try:
        from apps.records.models import Comment
        ct = ContentType.objects.get(app_label='ged', model='document')
        for com in Comment.objects.filter(
                content_type=ct, object_id=document.pk).select_related('author'):
            entries.append({
                'type': 'note',
                'evenement': 'note',
                'message': com.body,
                'utilisateur': nom_affiche(com.author),
                'created_at': com.created_at,
            })
    except Exception:  # pragma: no cover - défensif (ContentType absent en test).
        logger.warning("timeline document : échec ignoré, comportement dégradé", exc_info=True)
    entries.sort(key=lambda e: e['created_at'], reverse=True)
    return entries


def regles_acl_metadonnee_for_company(company):
    """XGED21 — Règles ACL par métadonnée d'une société (QuerySet).

    Lecture bornée à la société — jamais de fuite cross-société."""
    return (RegleAclMetadonnee.objects
            .filter(company=company)
            .select_related('role', 'created_by'))


# ── XGED26 — Analytique workflow & signature ────────────────────────────────

def _duree_moyenne_jours(paires):
    """Moyenne (en JOURS, float) des écarts `(fin - debut)` d'une liste de
    tuples `(debut, fin)` — DIVIDE-BY-ZERO gardé (liste vide → None, jamais
    une ZeroDivisionError)."""
    ecarts = [
        (fin - debut).total_seconds() / 86400.0
        for debut, fin in paires if debut is not None and fin is not None
    ]
    if not ecarts:
        return None
    return round(sum(ecarts) / len(ecarts), 2)


def analytique_approbations(company, *, date_debut=None, date_fin=None):
    """XGED26 — KPIs d'approbation documentaire (GED18/XGED20) sur une période.

    Renvoie un dict :
      * ``temps_cycle_moyen_jours`` — délai moyen création → décision
        (`en_attente`→`approuve`/`rejete`), toutes demandes DÉCIDÉES de la
        période ;
      * ``par_statut`` — compte de demandes par statut ;
      * ``par_emetteur`` — compte de demandes par demandeur (username) ;
      * ``goulots`` — pour les demandes routées via `RegleApprobationGed`
        (XGED20, `ChaineApprobationGed`), le délai moyen PAR RANG d'étape
        (rang → jours moyens jusqu'à approbation de ce rang) — l'étape la
        plus lente ressort en tête (triée décroissant).

    DIVIDE-BY-ZERO gardé (aucune donnée → moyennes `None`, compteurs `0`).
    Bornée à la société — jamais de fuite cross-société."""
    from django.db.models import Count

    qs = DemandeApprobation.objects.filter(company=company)
    if date_debut is not None:
        qs = qs.filter(created_at__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(created_at__lte=date_fin)

    decidees = qs.exclude(decision_le__isnull=True)
    temps_cycle_moyen = _duree_moyenne_jours(
        [(d.created_at, d.decision_le) for d in decidees])

    par_statut = {
        row['statut']: row['n']
        for row in qs.values('statut').annotate(n=Count('id'))
    }
    par_emetteur = {
        (row['demandeur__username'] or '—'): row['n']
        for row in qs.values('demandeur__username').annotate(n=Count('id'))
    }

    # Goulots — délai moyen par rang d'étape des chaînes séquentielles XGED20.
    from .models import ChaineApprobationGed
    delais_par_rang = {}
    chaines = (ChaineApprobationGed.objects
               .filter(company=company, demande__in=qs)
               .select_related('demande'))
    for chaine in chaines:
        debut = chaine.demande.created_at
        for rang, etape in enumerate(chaine.etapes or []):
            decision_iso = etape.get('decision_le')
            if not decision_iso:
                continue
            try:
                from django.utils.dateparse import parse_datetime
                fin = parse_datetime(decision_iso)
            except Exception:  # pragma: no cover - défensif.
                logger.warning("analytique approbations : échec ignoré, comportement dégradé", exc_info=True)
                fin = None
            if fin is None:
                continue
            delais_par_rang.setdefault(rang, []).append((debut, fin))
    goulots = [
        {'rang': rang, 'delai_moyen_jours': _duree_moyenne_jours(paires)}
        for rang, paires in delais_par_rang.items()
    ]
    goulots.sort(
        key=lambda g: (g['delai_moyen_jours'] is None, -(g['delai_moyen_jours'] or 0)))

    return {
        'temps_cycle_moyen_jours': temps_cycle_moyen,
        'par_statut': par_statut,
        'par_emetteur': par_emetteur,
        'goulots': goulots,
        'total': qs.count(),
    }


def analytique_signatures(company, *, date_debut=None, date_fin=None):
    """XGED26 — KPIs de signature électronique (GED30/XGED1/XGED2) sur une
    période.

    Renvoie un dict :
      * ``taux_completion`` — pourcentage (0-100) de demandes SIGNÉES parmi
        toutes les demandes de la période (None si aucune demande) ;
      * ``delai_moyen_envoi_signature_jours`` — délai moyen entre
        `date_demande` et `date_signature` pour les demandes SIGNÉES ;
      * ``par_statut`` — compte de demandes par statut ;
      * ``par_emetteur`` — compte de demandes par créateur (username).

    DIVIDE-BY-ZERO gardé. Bornée à la société — jamais de fuite cross-société."""
    from django.db.models import Count

    qs = DemandeSignatureDocument.objects.filter(company=company)
    if date_debut is not None:
        qs = qs.filter(date_demande__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(date_demande__lte=date_fin)

    total = qs.count()
    signees = qs.filter(statut='signe')
    taux_completion = (
        round((signees.count() / total) * 100, 2) if total else None)
    delai_moyen = _duree_moyenne_jours(
        [(d.date_demande, d.date_signature) for d in signees])

    par_statut = {
        row['statut']: row['n']
        for row in qs.values('statut').annotate(n=Count('id'))
    }
    par_emetteur = {
        (row['created_by__username'] or '—'): row['n']
        for row in qs.values('created_by__username').annotate(n=Count('id'))
    }

    return {
        'taux_completion': taux_completion,
        'delai_moyen_envoi_signature_jours': delai_moyen,
        'par_statut': par_statut,
        'par_emetteur': par_emetteur,
        'total': total,
    }


# ── ZGED3 — Tableau de bord des demandes de signature (kanban + suivi) ─────

def tableau_bord_signatures(company, *, emetteur=None, date_debut=None,
                            date_fin=None, user=None):
    """ZGED3 — Demandes de signature (GED30) GROUPÉES par statut, avec pour
    chacune : document, signataires + leur statut individuel (XGED2), %
    complétion, date d'envoi, échéance/expiration, dernier événement.

    Contrairement à XGED26 (agrégats analytiques purs), ce tableau est une
    liste OPÉRATIONNELLE par statut avec DRILL-DOWN par demande — pensé pour
    un affichage kanban (colonnes = statuts). Filtrable par `emetteur` (id
    utilisateur) et par période d'ENVOI (`date_debut`/`date_fin` sur
    `date_demande`). Bornée à la société — jamais de fuite cross-société.

    Renvoie `{"colonnes": {statut: [ligne, ...]}, "total": <int>}` où chaque
    `ligne` = `{id, document_id, document_nom, statut, emetteur, date_demande,
    expires_at, pourcentage_completion, signataires: [...], dernier_evenement}`.
    """
    qs = demandes_signature_for_company(company).prefetch_related(
        'signataires')
    if user is not None:
        qs = sur_documents_lus(qs, user)
    if emetteur is not None:
        qs = qs.filter(created_by_id=emetteur)
    if date_debut is not None:
        qs = qs.filter(date_demande__gte=date_debut)
    if date_fin is not None:
        qs = qs.filter(date_demande__lte=date_fin)

    colonnes = {}
    total = 0
    for demande in qs:
        signataires = list(demande.signataires.all())
        if signataires:
            signes = sum(1 for s in signataires if s.statut == 'signe')
            pourcentage = round((signes / len(signataires)) * 100, 2)
            signataires_data = [
                {'id': s.pk, 'nom': s.nom, 'ordre': s.ordre, 'role': s.role,
                 'statut': s.statut}
                for s in signataires
            ]
            dernier_evt = max(
                (s.date_action for s in signataires if s.date_action),
                default=demande.date_demande)
        else:
            # Rétrocompatible : demande mono-signataire (XGED1, aucun
            # SignataireDemande) — 0/1 ou 1/1 selon le statut global.
            signes = 1 if demande.statut == 'signe' else 0
            pourcentage = 100.0 if demande.statut == 'signe' else 0.0
            signataires_data = [{
                'id': None, 'nom': demande.signataire_nom, 'ordre': 1,
                'role': 'signataire', 'statut': demande.statut,
            }]
            dernier_evt = demande.date_signature or demande.date_demande

        ligne = {
            'id': demande.pk,
            'document_id': demande.document_id,
            'document_nom': demande.document.nom,
            'statut': demande.statut,
            'emetteur': nom_affiche(demande.created_by),
            'date_demande': demande.date_demande,
            'expires_at': demande.expires_at,
            'pourcentage_completion': pourcentage,
            'signataires': signataires_data,
            'dernier_evenement': dernier_evt,
        }
        colonnes.setdefault(demande.statut, []).append(ligne)
        total += 1

    return {'colonnes': colonnes, 'total': total}


def lots_envoi_lus(qs, user):
    """Un lot nomme tous ses destinataires, e-mails compris : il se lit comme les
    documents qu'il a produits (coordonnées des clients, puis portée de l'auteur)."""
    if user.is_superuser or user.is_admin_role:
        return qs
    if not user.can_view_client_pii:
        return qs.filter(created_by=user)
    ids = visible_user_ids(user)
    return qs if ids is None else qs.filter(created_by_id__in=ids)


def destinataires_depuis_clients(user, client_ids):
    """XGED27 / CI #993 api-fuzz — destinataires d'un envoi en masse depuis des
    identifiants clients (lus via `crm.selectors.client_base_qs`, jamais
    `crm.models`). Rend ``(destinataires, inconnus)`` : ``inconnus`` = ids bien
    formés ne désignant aucun client que ``user`` ouvre (la vue répond 404 en les
    nommant, au lieu d'un 400 « aucun destinataire » trompeur)."""
    from apps.crm import selectors as crm_selectors
    from .corps_requete import _pks
    ids = _pks(client_ids)
    clients = list(scope_client_queryset(
        crm_selectors.client_base_qs(user.company), user).filter(pk__in=ids))
    destinataires = [{
        'nom': ' '.join(p for p in [c.nom, getattr(c, 'prenom', '')]
                        if p).strip() or c.nom,
        'email': c.email or '',
    } for c in clients]
    trouves = {c.pk for c in clients}
    return destinataires, sorted({i for i in ids if i not in trouves})
