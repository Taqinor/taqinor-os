"""DT-54 — « À classer » : les documents que rien ne rattache à une fiche, avec
trois fiches proposées au plus. L'ERP propose, il ne relie et ne déplace jamais
seul : c'est le lien posé par une personne qui sort le document de la liste.
"""
import re
from collections import Counter

from django.db import transaction
from django.db.models import Count, Q
from django.db.models.signals import post_save
from django.dispatch import receiver

from core.recherche_fts import sans_accents
from core.scoping import portee_memorisee

from . import selectors
from .models import Document, DocumentLien
from .pieces_fiche import avec_details, fiches_liees, ligne_de_document
from .recherche_pieces import _fiches_par_cle, _modele
from .routage_source import CLE_CLIENT

#: Documents montrés à la fois, les plus récents d'abord.
LIMITE = 20
PROPOSITIONS = 3
MOTS_PAR_DOCUMENT = 8
#: Un dossier parle d'une fiche quand un quart de ses documents y tient ; un seul
#: document lié dans « Documentation » ne dit rien des autres.
PART_DU_DOSSIER = 4

# Mots qui disent la nature du fichier, jamais la personne ou l'affaire.
GENERIQUES = frozenset((
    'attestation bon chantier client copie des dev devis doc document documents docx dossier fac facture '
    'factures fichier image img jpeg jpg lead les livraison par pdf photo photos piece pieces plan png pour '
    'reception recu recues scan signe sur version whatsapp').split())
# À égalité, la personne d'abord, puis l'affaire.
RANGS = ('crm.client', 'crm.lead', 'installations.installation', 'ventes.devis', 'facturation.facture',
         'sav.equipement')
REFERENCE = re.compile(r'[A-Za-z]{2,}-\d[\d-]*\d')
# Un numéro de série n'a pas de forme à lui (« 2207123456 », « HV-2A31-7 ») ; une date, si.
NUMERO = re.compile(r'(?<![\w-])(?!(?:19|20)\d\d-?\d\d-?\d\d(?![\w-]))(?=(?:[\w-]*?\d){4})[A-Za-z0-9-]{6,}(?![\w-])')


#: Posé par une personne : un papier de la société, qui ne concerne aucune fiche.
AUCUNE_FICHE = 'aucune_fiche'


def ne_concerne_aucune_fiche(document, user, oui=True):
    """Le document quitte « À classer » (ou y revient) ; il ne change pas de place."""
    from .services import journaliser_evenement
    with transaction.atomic():
        donnees = Document.objects.select_for_update().values_list('custom_data', flat=True).get(pk=document.pk)
        donnees = dict(donnees) if isinstance(donnees, dict) else {}
        if oui == (AUCUNE_FICHE in donnees):
            return
        donnees.pop(AUCUNE_FICHE, None)
        Document.objects.filter(pk=document.pk).update(
            custom_data={**donnees, AUCUNE_FICHE: True} if oui else donnees)
    journaliser_evenement(
        document, type_evenement='rattachement', utilisateur=user,
        message='Ne concerne aucune fiche.' if oui else 'Remis dans « À classer ».')


@receiver(post_save, sender=DocumentLien, dispatch_uid='ged_un_lien_dit_la_fiche')
def _un_lien_dit_la_fiche(sender, instance, created, raw=False, **kwargs):
    """Relié depuis : le document concerne bien une fiche."""
    if created and not raw and Document.objects.filter(
            pk=instance.document_id, custom_data__has_key=AUCUNE_FICHE).exists():
        ne_concerne_aucune_fiche(instance.document, instance.created_by, oui=False)


def _simple(texte):
    return sans_accents(texte).lower()


def _mots(texte):
    """Références (« FAC-202701-0007 ») et noms propres possibles d'un texte."""
    texte = (texte or '').replace('_', ' ')
    # « Tazi-2027-12 » a la forme d'une référence, et c'est un nom suivi d'une date :
    # au-delà de trois lettres, le mot est gardé aussi.
    reste = REFERENCE.sub(lambda r: f" {r[0].split('-')[0]} " if r[0].index('-') > 3 else ' ', texte)
    numeros = dict.fromkeys(trouvee.upper() for trouvee in REFERENCE.findall(texte) + NUMERO.findall(texte))
    return list(numeros) + [
        mot for mot in re.findall(r'[^\W\d]{3,}', reste) if _simple(mot) not in GENERIQUES]


def sans_fiche(user):
    """Documents visibles sans lien posé ni fiche d'origine connue."""
    # `has_key` et non une valeur vide : une donnée présente dit l'origine.
    produit = Q(pk__in=[])
    for cle in (CLE_CLIENT, 'routage_reference', 'source_type', AUCUNE_FICHE):
        produit |= Q(custom_data__has_key=cle)
    return selectors.documents_visible_to_user(user).exclude(
        pk__in=DocumentLien.objects.filter(company_id=user.company_id).values('document_id')).exclude(produit)


def _voisins(user, documents):
    """``{dossier: {fiches dont parle le dossier}}`` (``PART_DU_DOSSIER``)."""
    dossiers = {d.folder_id for d in documents}
    combien = dict(selectors.documents_visible_to_user(user).filter(folder__in=dossiers).order_by()
                   .values_list('folder_id').annotate(Count('pk', distinct=True)))
    par_dossier = {}
    for lien in DocumentLien.objects.filter(
            company_id=user.company_id, document__folder__in=dossiers,
            document__in=selectors.document_ids_visibles(user)).select_related('content_type', 'document'):
        par_dossier.setdefault(lien.document.folder_id, Counter())[_modele(lien), lien.object_id] += 1
    return {dossier: {cle for cle, lies in fiches.items() if lies * PART_DU_DOSSIER >= combien.get(dossier, 0)}
            for dossier, fiches in par_dossier.items()}


def _proposer(mots, candidates, voisines):
    """Les fiches qui partagent le plus de mots avec le document ; une fiche
    déjà liée dans le même dossier compte pour un mot."""
    voulus = {_simple(mot) for mot in mots}
    points = Counter()
    for cle, fiche in candidates.items():
        siens = {_simple(mot) for mot in _mots(f"{fiche['client_nom']} {fiche['libelle']}")}
        points[cle] = len(voulus & siens) + (cle in voisines)
    meilleures = sorted(
        (cle for cle, total in points.items() if total), key=lambda cle: (-points[cle], RANGS.index(cle[0]), -cle[1]))
    return [{'model': model, 'id': pk, 'libelle': _nom(candidates[model, pk])}
            for model, pk in meilleures[:PROPOSITIONS]]


def _nom(fiche):
    """« client Benali », « devis DEV-202701-0004, Benali »."""
    nom = fiche['client_nom']
    return fiche['libelle'] if not nom or nom in fiche['libelle'] else f"{fiche['libelle']}, {nom}"


@portee_memorisee()
def a_classer(user):
    """``(total, lignes)`` ; chaque ligne porte ses ``propositions``."""
    tous = sans_fiche(user)
    documents = list(avec_details(tous.select_related('folder').order_by('-created_at', '-pk')[:LIMITE]))
    mots = {d.pk: _mots(f"{d.nom} {d.folder.nom if d.folder_id else ''}")[:MOTS_PAR_DOCUMENT] for d in documents}
    voisins = _voisins(user, documents)
    cherches = sorted({mot for liste in mots.values() for mot in liste})
    candidates = {(f['model'], f['id']): f for f in fiches_liees(user, mots=cherches)} if cherches else {}
    candidates.update(_fiches_par_cle(user, {cle for cles in voisins.values() for cle in cles}))
    return tous.count(), [
        {**ligne_de_document(d, None), 'propositions': _proposer(
            mots[d.pk], candidates, voisins.get(d.folder_id, ()))} for d in documents]
