"""ACAL2065 (étape 1) — À BLANC : devis non signés électroniquement restés sous
le niveau de règles 15, qui monteraient au niveau 15 SEUL (patron de la
migration 0165), SANS recalcul de l'étude.

Candidats : tout devis du périmètre dont ``regles_calcul`` < 15, brouillons
compris (lecture la plus large ; le statut est imprimé). Tous changeraient de
niveau : la LISTE les porte tous, chacun avec les figures client qui
changeraient dans son document. Chaque candidat est rendu trois fois en
mémoire par ``build_quote_data`` (chemin de production du document) : niveau
actuel, témoin du même état, puis ``regles_calcul = 15`` posé sur l'instance
(jamais enregistré). L'étude n'est PAS recalculée (aucun appel à
``rafraichir_etude_horaire_devis`` ni au pompage, contrairement à
``regles_calcul_ecarts_dryrun --niveau``) ; le statut n'est pas touché.
Un devis signé électroniquement n'est jamais candidat (compté à part).

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

    python manage.py acal_dryrun_niveau_15_seul [--company ID] [--ids 1,2] [--limit N] [--reseau] [--detail]
"""
from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, ajouter_options, construire, devis_du_perimetre, etat_en_memoire, figures_qui_changent,
    lecture_seule,
)


def niveau_cible():
    from apps.ventes.domain.regles_calcul import REGLES_POSE_REELLE_2111
    return REGLES_POSE_REELLE_2111  # le niveau 15


def comparer(devis):
    avant, temoin = construire(devis), construire(devis)
    with etat_en_memoire(devis, regles_calcul=niveau_cible()):
        apres = construire(devis)
    return figures_qui_changent(avant, temoin, apres)


class Command(BaseCommand):
    help = ("ACAL2065 — À BLANC : devis non signés sous le niveau de règles 15 qui y monteraient "
            "(niveau seul, sans recalcul d'étude), et les figures client qui changeraient. N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        cible = niveau_cible()
        bilan = Bilan(f'ACAL2065 — montée au niveau {cible} seul, sans recalcul d\'étude',
                      libelle_hors_tache=f'déjà au niveau {cible} ou plus')
        with lecture_seule() as etat:
            for devis in devis_du_perimetre(opts).iterator():
                bilan.trier(devis, concerne=devis.regles_calcul < cible)
            bilan.comparer(comparer, opts.get('limit'), reseau=opts.get('reseau'))
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'), liste=bilan.candidats)
