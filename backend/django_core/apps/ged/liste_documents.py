"""APRF36 — ce qu'une liste de documents lit en une fois, quel que soit le
nombre de lignes : la liste d'un dossier, la corbeille et la recherche.
"""
from django.db.models import Count, Exists, IntegerField, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce

from .models import DocumentVersion, FavoriGed


def un_document(documents, user):
    """Les comptes joints et le favori de ``user`` (ADOC35). Sans préchargement :
    une action qui modifie le document puis le rend relirait un cache périmé."""
    favoris = FavoriGed.objects.filter(utilisateur_id=user.pk, document_id=OuterRef('pk'))
    return documents.select_related(
        'folder', 'coffre', 'created_by', 'locked_by', 'supprime_par', 'proprietaire', 'verrou_avertissement_par',
    ).annotate(favori_utilisateur=Exists(favoris))


def des_documents(documents, user):
    """``un_document``, avec étiquettes, nombre de versions et dernière version."""
    versions = DocumentVersion.objects.filter(document_id=OuterRef('pk')).order_by('-version')
    combien = (DocumentVersion.objects.filter(document_id=OuterRef('pk'))
               .order_by().values('document_id').annotate(n=Count('pk')).values('n'))
    return un_document(documents, user).prefetch_related('tag_assignments__tag').annotate(
        nb_versions_annote=Coalesce(Subquery(combien, output_field=IntegerField()), Value(0)),
        derniere_version_annotee=Subquery(versions.values('version')[:1]),
        derniere_mime_annotee=Subquery(versions.values('mime')[:1]))
