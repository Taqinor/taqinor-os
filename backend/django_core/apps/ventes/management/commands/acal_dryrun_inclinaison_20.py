"""ACAL2061 (étape 1) — À BLANC : devis non signés électroniquement dont une
figure client changerait si la coupure n° 11 était pliée (inclinaison supposée
20° au lieu de 30°, ``regles_calcul.COUPURE_INCLINAISON_20``, D-ACAL-222).

Candidats : devis du périmètre pour lesquels ``inclinaison_20_ouverte`` est
FAUX aujourd'hui (angle supposé 30°). Chacun est rendu trois fois en mémoire
par ``build_quote_data`` (chemin de production du document) : état actuel,
témoin du même état, puis coupure pliée (``inclinaison_20_ouverte`` rend vrai,
le seul lecteur étant ``angle_suppose_du_devis`` ; rien n'est enregistré).
Un devis signé électroniquement n'est jamais candidat (compté à part).

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

    python manage.py acal_dryrun_inclinaison_20 [--company ID] [--ids 1,2] [--limit N] [--reseau] [--detail]
"""
import contextlib

from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, ajouter_options, construire, devis_du_perimetre, figures_qui_changent, lecture_seule,
)


@contextlib.contextmanager
def coupure_11_pliee():
    """L'inclinaison supposée vaut 20° pour tout devis, en mémoire, le temps du bloc."""
    from apps.ventes.domain import regles_calcul
    origine = regles_calcul.inclinaison_20_ouverte
    regles_calcul.inclinaison_20_ouverte = lambda devis: True
    try:
        yield
    finally:
        regles_calcul.inclinaison_20_ouverte = origine


def comparer(devis):
    avant, temoin = construire(devis), construire(devis)
    with coupure_11_pliee():
        apres = construire(devis)
    return figures_qui_changent(avant, temoin, apres)


class Command(BaseCommand):
    help = ("ACAL2061 — À BLANC : devis non signés dont une figure client changerait "
            "si l'inclinaison supposée passait de 30° à 20° (coupure n° 11). N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        from apps.ventes.domain.regles_calcul import inclinaison_20_ouverte

        bilan = Bilan('ACAL2061 — coupure n° 11 pliée (angle supposé 30° -> 20°)')
        with lecture_seule() as etat:
            for devis in devis_du_perimetre(opts).iterator():
                bilan.trier(devis, concerne=not inclinaison_20_ouverte(devis))
            bilan.comparer(comparer, opts.get('limit'), reseau=opts.get('reseau'))
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'))
