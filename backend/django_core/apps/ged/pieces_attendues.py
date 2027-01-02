"""DT-49 — les pièces qu'un chantier attend, et celles qui sont déjà là.

La liste est celle que le bureau tient dans « Exigences » pour l'armoire ou le
dossier « Chantiers » (pièces obligatoires seulement). Liste vide : rien ne s'affiche. Une
pièce absente prévient, rien n'est bloqué (D-PP-3).
"""
import re

from django.db.models import Q
from django.utils.text import slugify

from .models import DEMANDE_DOC_SOLDEE, DemandeDocument, Document, DocumentLien, ExigenceDossier
from .pieces_fiche import cibles, fiches_de

RANGEMENT = 'Chantiers'


def mots(texte):
    """Mots d'un nom, sans accent ni casse (« CIN.pdf » → cin, pdf)."""
    return set(re.split(r'[^a-z0-9]+', slugify(re.sub(r'[\W_]+', ' ', texte or '')))) - {''}


def _libelles_attendus(company):
    libelles = ExigenceDossier.objects.filter(
        Q(cabinet__nom=RANGEMENT, folder__isnull=True) | Q(folder__nom=RANGEMENT), company=company, obligatoire=True,
    ).values_list('libelle', flat=True)
    return list(dict.fromkeys(libelles))


def _noms_presents(user, critere):
    """Noms des fichiers vivants des fiches visées. Lus sans regarder qui peut
    les ouvrir : une pièce réservée au bureau n'est pas « manquante »."""
    from apps.records.models import Attachment
    from apps.records.views import sans_pieces_retirees

    jointes = sans_pieces_retirees(Attachment.objects.filter(critere, company_id=user.company_id))
    documents = Document.objects.filter(
        company_id=user.company_id, supprime_le__isnull=True,
        pk__in=DocumentLien.objects.filter(critere).values('document_id'))
    return [*jointes.values_list('filename', flat=True), *documents.values_list('nom', flat=True)]


def pieces_attendues(user, model, objet):
    """``[{libelle, presente}]`` ; une pièce reçue par une demande du même
    libellé compte, quel que soit le nom du fichier."""
    libelles = _libelles_attendus(user.company) if model == 'installations.installation' else []
    if not libelles:
        return []
    critere, _index = cibles(fiches_de(user, model, objet))
    noms = [mots(nom) for nom in _noms_presents(user, critere)]
    recues = [mots(libelle) for libelle in DemandeDocument.objects.filter(
        critere, company=user.company, statut=DEMANDE_DOC_SOLDEE, document__isnull=False,
        document__supprime_le__isnull=True,
    ).values_list('libelle', flat=True)]
    return [{'libelle': libelle, 'presente': mots(libelle) in recues or any(mots(libelle) <= nom for nom in noms)}
            for libelle in libelles]
