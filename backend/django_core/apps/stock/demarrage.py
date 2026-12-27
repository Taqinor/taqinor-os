"""Le démarrage guidé du stock : quatre étapes gardées par société, et l'import
d'articles qui s'annule en entier tant qu'aucun de ses articles n'a servi.

L'application d'import lit et écrit le fichier ; elle ne dit pas QUELS articles
une ligne a créés. Le stock le note donc ici, au moment où ils sont créés.
Annuler n'efface rien : mouvement inverse lié, puis article archivé.
"""
from contextlib import contextmanager
from threading import get_ident

from django.db import models, transaction
from django.db.models.signals import post_save
from django.http import Http404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from core.exceptions import ConflitEtat

from .droits_magasin import gere_le_magasin
from .lieux import lieux_ouverts
from .models import (
    DetailReception, MouvementStock, Produit, ReceptionFournisseur, StockEmplacement,
)
from .models_gestes import ArticleImporte, EtapeDemarrage, ImportDemarrage

ETATS_D_ETAPE = ['a_faire', 'en_cours', 'fait']
IMPORTS_SERVIS = 10
#: Ce qui décrit l'article, ou se juge à part : ce n'est pas « avoir servi ».
PAS_UN_USAGE = {'stock.articleimporte', 'stock.mouvementstock', 'stock.stockemplacement', 'stock.profilarticle'}


class ImportDejaServi(ConflitEtat):
    """409 qui nomme les articles, numéros gardés en nombres."""

    def __init__(self, articles):
        n = len(articles)
        sujet = '1 article a déjà servi' if n == 1 else f'{n} articles ont déjà servi'
        super().__init__(f'{sujet} : on ne peut plus annuler tout l’import.')
        self.detail = {'detail': str(self.detail), 'code': 'import_deja_servi', 'articles': articles}


# ── Les étapes ──────────────────────────────────────────────────────────────
def _fait(par, le):
    from apps.installations.nom_client import nom_personne
    return {'par': nom_personne(par), 'le': timezone.localtime(le).isoformat()} if le else None


def etape_servie(cle, etape):
    """La forme d'une étape ; ``etape`` vaut ``None`` tant qu'elle n'est pas commencée."""
    cles = EtapeDemarrage.Cle
    etat = 'a_faire' if etape is None else 'fait' if etape.termine_le else 'en_cours'
    return {
        'cle': cle, 'numero': cles.values.index(cle) + 1, 'titre': str(cles(cle).label), 'etat': etat,
        'fichier': (etape.fichier or None) if etape else None, 'lus': etape.lus if etape else None,
        'commence': _fait(etape.commence_par, etape.commence_le) if etape else None,
        'termine': _fait(etape.termine_par, etape.termine_le) if etape else None,
    }


def comptage_des_lieux(company):
    """Un lieu est ``fait`` dès qu'un comptage y est terminé ; une feuille ouverte dit où elle en est."""
    from apps.installations.services_comptage import comptages_par_lieu
    sessions, lignes = comptages_par_lieu(company), []
    for lieu in lieux_ouverts(company):
        cases = sessions.get(lieu.pk, {})
        fini, ouvert = cases.get('dernier'), cases.get('en_cours')
        session = fini or ouvert
        lignes.append({
            'id': lieu.pk, 'nom': lieu.nom, 'etat': 'fait' if fini else 'en_cours' if ouvert else 'a_faire',
            'comptes': session.comptes if session else 0, 'total': session.total if session else 0})
    return lignes


@transaction.atomic
def noter_etape(company, user, cle, *, fini=False, **champs):
    """Commence, reprend ou finit une étape ; qui l'a commencée ne change plus."""
    maintenant = timezone.now()
    EtapeDemarrage.objects.get_or_create(
        company=company, cle=cle, defaults={'commence_par': user, 'commence_le': maintenant})
    etape = EtapeDemarrage.objects.select_for_update(of=('self',)).select_related(
        'commence_par', 'termine_par').get(company=company, cle=cle)
    if fini and cle == EtapeDemarrage.Cle.COMPTAGE:
        restants = [li['nom'] for li in comptage_des_lieux(company) if li['etat'] != 'fait']
        if restants:
            raise ConflitEtat(f'Il reste à compter : {", ".join(restants)}.')
    if not fini:
        etape.termine_par, etape.termine_le = None, None
    elif etape.termine_le is None:
        etape.termine_par, etape.termine_le = user, maintenant
    for champ, valeur in champs.items():
        setattr(etape, champ, valeur)
    etape.save()
    return etape


def etat_du_demarrage(company, user, importer):
    """Tout l'écran, en un nombre de requêtes qui ne dépend pas des articles."""
    notees = {e.cle: e for e in EtapeDemarrage.objects.filter(company=company).select_related(
        'commence_par', 'termine_par')} if company else {}
    etapes = [etape_servie(cle, notees.get(cle)) for cle in EtapeDemarrage.Cle.values]
    return {
        'termine': all(e['etat'] == 'fait' for e in etapes),
        'importer': importer, 'avancer': importer or gere_le_magasin(user), 'etapes': etapes,
        'comptage': comptage_des_lieux(company) if company else [],
        'imports': imports_servis(ImportDemarrage.objects.filter(company=company)[:IMPORTS_SERVIS], user, importer)
        if company else [],
    }


# ── L'import ────────────────────────────────────────────────────────────────
@contextmanager
def _articles_crees(company):
    """Les numéros des articles que CE fil d'exécution crée, ou reprend, pendant le bloc."""
    crees, fil = [], get_ident()

    def noter(sender, instance, created, raw=False, **_):
        ecrit = created or getattr(instance, 'repris_par_import', False)
        if ecrit and not raw and get_ident() == fil and instance.company_id == company.pk and instance.pk not in crees:
            crees.append(instance.pk)

    post_save.connect(noter, sender=Produit, weak=False)
    try:
        yield crees
    finally:
        post_save.disconnect(noter, sender=Produit)


def lire_le_fichier(company, user, contenu, nom):
    """Lit sans rien écrire au stock ; l'étape garde le fichier et son nombre de lignes."""
    from apps.dataimport.services import dry_run
    lus = dry_run(contenu, nom, 'products', company=company, user=user)['total_lignes']
    noter_etape(company, user, EtapeDemarrage.Cle.ARTICLES, fichier=nom[:255], lus=lus)
    return lus


def _ecrire_et_noter(contenu, nom, cible, company, user, *, meme_vide, **options):
    """``(import, rapport)`` : l'application d'import écrit, le stock note ce qu'elle a créé.
    Sans ``meme_vide``, un fichier qui n'a rien écrit ne laisse aucun import."""
    from apps.dataimport.services import commit
    avant = MouvementStock.objects.aggregate(dernier=models.Max('pk'))['dernier'] or 0
    with _articles_crees(company) as crees:
        rapport = commit(contenu, nom, cible, company, user, **options)
    # ``created`` retombe à 0 quand tout est annulé sur erreur : les numéros notés n'existent plus.
    if not (meme_vide or rapport['created']):
        return None, rapport
    lot = ImportDemarrage.objects.create(
        company=company, job_id=rapport['job_id'], fichier=nom[:255], ecrits=len(crees),
        a_corriger=len(rapport['skipped']), par=user)
    # Un article repris garde ses anciens mouvements : l'entrée est celui d'après.
    entrees = dict(MouvementStock.objects.filter(
        company=company, produit__in=crees, pk__gt=avant).values_list('produit_id', 'pk'))
    ArticleImporte.objects.bulk_create([
        ArticleImporte(company=company, lot=lot, produit_id=pk, mouvement_id=entrees.get(pk)) for pk in crees])
    return lot, rapport


@transaction.atomic
def importer_les_articles(company, user, contenu, nom):
    """``(import, rapport)`` de l'étape « articles » du démarrage guidé."""
    lot, rapport = _ecrire_et_noter(contenu, nom, 'products', company, user, meme_vide=True)
    noter_etape(company, user, EtapeDemarrage.Cle.ARTICLES, fichier=nom[:255], lus=rapport['total'])
    return lot, rapport


@transaction.atomic
def importer_depuis_la_liste(contenu, nom, cible, company, user, **options):
    """L'import « Importer » de la liste des produits : le rapport tel quel, et un
    import annulable s'il a écrit des articles. L'étape du démarrage ne bouge pas."""
    return _ecrire_et_noter(contenu, nom, cible, company, user, meme_vide=False, **options)[1]


# ── A-t-il servi ? ──────────────────────────────────────────────────────────
def articles_qui_ont_servi(company, lots):
    """Les numéros des articles de ces imports que quelque chose cite : tout
    autre mouvement que leur entrée, du stock dans un lieu, un document, un
    devis, un comptage. Les relations viennent des modèles, jamais d'une liste."""
    notes = ArticleImporte.objects.filter(company=company, lot__in=lots)
    articles = notes.values('produit_id')
    # L'entrée d'un import, le sien ou un ancien déjà annulé, et l'inverse de cette entrée.
    entrees = ArticleImporte.objects.filter(company=company, mouvement__isnull=False).values('mouvement_id')
    usages = [
        MouvementStock.objects.filter(produit__in=articles).exclude(pk__in=entrees).exclude(
            contexte__annulation_de__in=entrees).order_by().values_list('produit_id'),
        StockEmplacement.objects.filter(
            produit__in=articles).exclude(quantite=0).order_by().values_list('produit_id'),
    ]
    for relation in Produit._meta.get_fields(include_hidden=True):
        if not (relation.auto_created and (relation.one_to_many or relation.one_to_one)):
            continue
        modele, champ = relation.related_model, relation.field.attname
        if modele._meta.label_lower not in PAS_UN_USAGE:
            usages.append(modele._base_manager.filter(
                **{f'{relation.field.name}__in': articles}).order_by().values_list(champ))
    servis = {pk for (pk,) in usages[0].union(*usages[1:])}
    # Les « autres articles » d'une réception en brouillon n'ont pas de clé étrangère.
    for autres in DetailReception.objects.filter(
            company=company, reception__statut=ReceptionFournisseur.Statut.BROUILLON,
    ).values_list('saisie__autres', flat=True):
        servis.update(a['produit'] for a in autres or [])
    return servis


def _peut_annuler(lot, user):
    return lot.par_id == user.pk or gere_le_magasin(user)


def imports_servis(lots, user, importer):
    """La forme des imports, articles déjà servis nommés."""
    lots = list(lots)
    models.prefetch_related_objects(lots, 'par', 'annule_par')
    vivants = [lot.pk for lot in lots if lot.annule_le is None]
    servis, par_lot = {}, {}
    if vivants:
        company = lots[0].company_id
        utilises = articles_qui_ont_servi(company, vivants)
        noms = dict(Produit.objects.filter(company=company, pk__in=utilises).values_list('pk', 'nom'))
        for lot_id, produit_id in ArticleImporte.objects.filter(
                company=company, lot__in=vivants, produit__in=noms).values_list('lot_id', 'produit_id'):
            servis.setdefault(lot_id, []).append({'id': produit_id, 'nom': noms[produit_id]})
        par_lot = {pk: sorted(articles, key=lambda a: a['nom']) for pk, articles in servis.items()}
    return [{
        'id': lot.pk, 'fichier': lot.fichier, 'ecrits': lot.ecrits, 'a_corriger': lot.a_corriger,
        'fait': _fait(lot.par, lot.created_at), 'annule': _fait(lot.annule_par, lot.annule_le),
        'annulable': bool(importer and lot.annule_le is None and lot.ecrits and lot.pk not in par_lot
                          and _peut_annuler(lot, user)),
        'servis': par_lot.get(lot.pk, []),
    } for lot in lots]


# ── Annuler ─────────────────────────────────────────────────────────────────
@transaction.atomic
def annuler_un_import(*, company, user, pk):
    """``(import, nombre d'articles retirés)``. Tout ou rien."""
    from .services_annulation import _a, retirer_des_articles
    from .services_verrous import verrouiller_articles
    lot = ImportDemarrage.objects.select_for_update(of=('self',)).filter(company=company, pk=pk).first()
    if lot is None:
        raise Http404
    if not _peut_annuler(lot, user):
        raise PermissionDenied('Seul son auteur ou le magasin annule cet import.')
    if lot.annule_le is not None:
        raise ConflitEtat(f'Cet import est déjà annulé (le {_a(lot.annule_le, True)}).')
    if not lot.ecrits:
        raise ConflitEtat('Cet import n’a écrit aucun article : il n’y a rien à annuler.')
    notes = list(lot.articles.select_related('mouvement').order_by('produit_id'))
    verrouiller_articles([n.produit_id for n in notes])
    servis = articles_qui_ont_servi(company, [lot.pk])
    articles = {p.pk: p for p in Produit.objects.filter(
        company=company, pk__in=[n.produit_id for n in notes]).select_related('profil_stock')}
    refus = [{'id': p.pk, 'nom': p.nom} for p in sorted(articles.values(), key=lambda p: p.nom) if p.pk in servis]
    if refus:
        raise ImportDejaServi(refus)
    # Archivé à la main avant : son choix reste le sien.
    retires = [n for n in notes if n.produit_id in articles and not articles[n.produit_id].is_archived]
    retirer_des_articles(company, user, articles.values(), {n.produit_id: n.mouvement for n in notes if n.mouvement})
    for note in retires:
        note.version_archivee = articles[note.produit_id].lock_version
    ArticleImporte.objects.bulk_update(retires, ['version_archivee'])
    lot.annule_par, lot.annule_le = user, timezone.now()
    lot.save(update_fields=['annule_par', 'annule_le', 'updated_at'])
    _rouvrir_l_etape_articles(company)
    return lot, len(retires)


def _rouvrir_l_etape_articles(company):
    """Plus aucun import : l'étape « articles » finie pendant qu'un import était
    là redevient à finir. Une étape finie sans lui, ou jamais posée, ne bouge pas."""
    imports = ImportDemarrage.objects.filter(company=company, ecrits__gt=0)
    if imports.filter(annule_le__isnull=True).exists():
        return
    etapes = EtapeDemarrage.objects.select_for_update(of=('self',)).filter(
        company=company, cle=EtapeDemarrage.Cle.ARTICLES, termine_le__isnull=False)
    for etape in etapes:
        if imports.filter(created_at__lte=etape.termine_le, annule_le__gte=etape.termine_le).exists():
            etape.termine_par, etape.termine_le = None, None
            etape.save()
