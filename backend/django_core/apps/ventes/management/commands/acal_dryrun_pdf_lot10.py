"""ACAL2059 (étape 1) — À BLANC : devis marqués ``regles_pdf_historique_lot10``
(migration 0164) et non signés électroniquement dont le DOCUMENT changerait si
la marque était ignorée (D-ACAL-221).

La marque n'est lue qu'au rendu HTML, par ``ci.onepage.pdf_historique_lot10`` :
``legacy_onepage`` (document une-page, tout marché : adresse et téléphone) et
``agricole.pages.page1`` (document agricole complet : liste du point d'eau).
Chaque candidat est donc rendu, pour chaque document qui le concerne, jusqu'au
HTML remis à WeasyPrint : charge utile par ``build_quote_data`` (chemin de
production) puis ``render_html_for`` (une-page) ou ``agricole.pages.build_html``
(premier passage du renderer agricole, avant la répartition du vide). Trois
rendus en mémoire : marque lue, témoin du même état, marque retirée de
``etude_params`` sur l'instance (jamais enregistrée). Un HTML identique donne
un PDF identique ; un HTML différent hors fragments instables (témoin) est
compté comme « le PDF change ».

Non rendus ici : l'affiche du toit et la planche du calepinage, lues dans le
stockage d'objets par le seul chemin PDF (sans rapport avec la marque).
Un devis signé électroniquement n'est jamais candidat (compté à part).

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).
``--detail`` : taille du HTML avant -> après (caractères), jamais son contenu.

    python manage.py acal_dryrun_pdf_lot10 [--company ID] [--ids 1,2] [--limit N] [--detail]
"""
import copy
from collections import Counter

from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, ajouter_options, construire, devis_du_perimetre, etat_en_memoire, lecture_seule,
)

UNE_PAGE = 'document une-page'
AGRICOLE = 'document agricole complet'


def _drapeau():
    from apps.ventes.quote_engine.ci.onepage import DRAPEAU_PDF_HISTORIQUE_LOT10
    return DRAPEAU_PDF_HISTORIQUE_LOT10


def est_marque(devis):
    etude = devis.etude_params
    return isinstance(etude, dict) and bool(etude.get(_drapeau()))


def html_une_page(data):
    """Le HTML du une-page, tel que ``generate_premium_pdf`` le remet à WeasyPrint."""
    from apps.ventes.quote_engine.generate_devis_premium import _RENDER_LOCK, render_html_for
    with _RENDER_LOCK:
        return render_html_for(data)


def html_agricole(data):
    """Le HTML du premier passage de ``agricole.renderer.render_pdf_bytes``."""
    from apps.ventes.quote_engine.agricole import pages, renderer
    from apps.ventes.quote_engine.builder import echapper_textes_client
    from apps.ventes.quote_engine.montants import poser_regles_origine
    poser_regles_origine(data.get('regles_calcul_origine'),
                         arrondi_historique=data.get('regles_arrondi_historique'))
    return pages.build_html(renderer._augment(echapper_textes_client(data)))


def documents(devis):
    """``[(nom, options de rendu)]`` des documents qui lisent la marque pour ce devis."""
    docs = [(UNE_PAGE, {'pdf_mode': 'onepage'})]
    if (getattr(devis, 'mode_installation', '') or '').strip().lower() == 'agricole':
        docs.append((AGRICOLE, {'pdf_mode': 'full'}))
    return docs


def _rendre(nom, devis, options):
    data = construire(devis, options)
    return html_une_page(data) if nom == UNE_PAGE else html_agricole(data)


def _fragments(html):
    return Counter(str(html).replace('>', '>\n').splitlines())


def ecart_html(avant, temoin, apres):
    """``(fragments qui changent, instable)`` — un fragment qui diffère déjà
    entre deux rendus du même état n'est jamais compté."""
    if avant == apres:
        return 0, avant != temoin
    a, t, b = _fragments(avant), _fragments(temoin), _fragments(apres)
    instables = set((a - t) + (t - a))
    return sum(n for frag, n in ((a - b) + (b - a)).items() if frag not in instables), bool(instables)


def comparer(devis):
    change, instables = {}, set()
    sans_marque = {k: v for k, v in copy.deepcopy(devis.etude_params).items() if k != _drapeau()}
    for nom, options in documents(devis):
        avant, temoin = _rendre(nom, devis, options), _rendre(nom, devis, options)
        with etat_en_memoire(devis, etude_params=sans_marque):
            apres = _rendre(nom, devis, options)
        fragments, instable = ecart_html(avant, temoin, apres)
        if instable:
            instables.add(nom)
        if fragments:
            change[nom] = (len(avant), len(apres))
    return change, instables


class Command(BaseCommand):
    help = ("ACAL2059 — À BLANC : devis marqués par la migration 0164, non signés, dont le "
            "document changerait si la marque du lot 10 était ignorée. N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        bilan = Bilan('ACAL2059 — marque regles_pdf_historique_lot10 ignorée')
        with lecture_seule() as etat:
            for devis in devis_du_perimetre(opts).iterator():
                bilan.trier(devis, concerne=est_marque(devis))
            bilan.comparer(comparer, opts.get('limit'))
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'))
