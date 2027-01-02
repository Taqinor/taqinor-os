"""DT-52 — un lien peut porter plusieurs documents : chacun se télécharge, ou
tous ensemble en un fichier ZIP."""
import io
import zipfile

from django.db.models import F, Q
from rest_framework import serializers, status
from rest_framework.response import Response

from . import selectors, services
from .corps_requete import nom_fichier_sur
from .garde_ecriture import exiger_ecriture
from .liens import nom_libre
from .models import ACCES_PUBLIC, LIFECYCLE_OBSOLETE, Document
from .reponses import INLINE_MIMES, reponse_fichier

#: Un envoi reste un envoi : au-delà, c'est un dossier entier qui part.
DOCUMENTS_MAX = 20


def documents_du_partage(partage):
    """Le premier document puis les autres, sans ceux jetés ou obsolètes depuis."""
    autres = partage.autres_documents.filter(
        company=partage.company_id, supprime_le__isnull=True,
    ).exclude(statut=LIFECYCLE_OBSOLETE).exclude(pk=partage.document_id).order_by('pk')
    return [partage.document, *autres]


def liste_du_partage(partage):
    return [{'id': d.pk, 'nom': d.nom, 'mime': (v.mime or '') if (v := selectors.latest_version(d)) else ''}
            for d in documents_du_partage(partage)]


def partages_d_un_document(partages, document):
    """Les liens où ce document est parti, seul ou avec d'autres."""
    groupes = partages.model.autres_documents.through.objects.filter(document_id=document)
    return partages.filter(Q(document_id=document) | Q(pk__in=groupes.values('partageged_id')))


def _refus(detail, code):
    return Response({'detail': detail}, status=code)


def _filigrane(partage, document, data, mime):
    """GED21 — filigrane si CE lien ou le document le demande ; société du document."""
    if not (partage.watermark or document.watermark_diffusion):
        return data, mime
    data, marque = services.apply_watermark(data, mime, services.watermark_label(company=document.company))
    return data, 'image/png' if marque and mime in services._WATERMARK_IMAGE_MIMES else mime


def _zip(fichiers):
    tampon, pris = io.BytesIO(), set()
    with zipfile.ZipFile(tampon, 'w', zipfile.ZIP_DEFLATED) as archive:
        for nom, data, _mime in fichiers:
            archive.writestr(nom_libre(nom, pris), data)
    return reponse_fichier(tampon.getvalue(), 'application/zip', 'attachment', 'documents.zip')


def _rendre_telechargement(partage):
    """Le fichier n'est pas parti : le client garde son téléchargement."""
    type(partage).objects.filter(pk=partage.pk, telechargements__gt=0).update(
        telechargements=F('telechargements') - 1)


def servir_partage(partage, voulu, *, lire, ip):
    """La réponse d'un lien ouvert : ``?document=`` en choisit un (le premier par
    défaut), ``?tout=1`` les rend tous. Compte UN téléchargement par réponse, avant
    de lire, pour qu'un accès concurrent ne dépasse pas le quota ; rendu si le
    fichier n'a pas pu être lu. ``?liste=1`` ne rend que les noms (le mot de passe
    vient d'être vérifié) et ne compte rien."""
    if voulu.get('liste') == '1':
        return Response({'documents': liste_du_partage(partage)})
    documents, tout = documents_du_partage(partage), voulu.get('tout') == '1'
    if not tout:
        choisi = voulu.get('document') or str(partage.document_id)
        documents = [d for d in documents if str(d.pk) == choisi]
    a_servir = [(d, v) for d in documents if (v := selectors.latest_version(d)) is not None]
    if not a_servir:
        return _refus('Aucun fichier disponible pour ce document.', status.HTTP_404_NOT_FOUND)
    if not services.consume_partage_download(partage):
        return _refus("Ce lien de partage a expiré ou n'est plus disponible.", status.HTTP_410_GONE)
    fichiers = []
    for document, version in a_servir:
        data, err = lire(version)  # ASEC37
        if err:
            _rendre_telechargement(partage)
            # 503 : une panne se réessaie ; 404 dirait au client que son lien est mort.
            return _refus('Document indisponible pour le moment.', status.HTTP_503_SERVICE_UNAVAILABLE)
        data, mime = _filigrane(partage, document, data, version.mime or 'application/octet-stream')
        fichiers.append((nom_fichier_sur(version.filename or document.nom or 'document'), data, mime))
    # GED35 — journalise l'accès PUBLIC (utilisateur anonyme, best-effort).
    for document, _version in a_servir:
        services.journaliser_acces(
            document, type_acces=ACCES_PUBLIC, adresse_ip=ip, source_ref=selectors.source_du_partage(partage.pk))
    if tout:
        return _zip(fichiers)
    (nom, data, mime), = fichiers
    return reponse_fichier(data, mime, 'inline' if mime in INLINE_MIMES else 'attachment', nom)


class AutresDocumentsMixin(serializers.Serializer):
    """Création : les documents ajoutés au premier, tous visibles (404) et
    modifiables (403) par la personne ; figés ensuite."""
    autres_documents = serializers.PrimaryKeyRelatedField(
        many=True, required=False, queryset=Document.objects.all())

    def get_fields(self):
        champs = super().get_fields()
        requete = self.context.get('request')
        if self.instance is not None:
            champs['autres_documents'].read_only = True
        elif requete is not None and requete.user.is_authenticated:
            champs['autres_documents'].child_relation.queryset = (
                selectors.documents_visible_to_user(requete.user))
        return champs

    def validate_autres_documents(self, documents):
        if len(documents) >= DOCUMENTS_MAX:
            raise serializers.ValidationError(f'{DOCUMENTS_MAX} documents au plus dans un lien.')
        for document in documents:
            exiger_ecriture(document, self.context['request'].user)
        return documents
