"""ACAL2061 — À BLANC : devis non signés électroniquement dont une figure client
change quand la coupure n° 11 est pliée (inclinaison supposée 20° au lieu de
30°, ``regles_calcul.COUPURE_INCLINAISON_20``, D-ACAL-222, D-ACAL-298).

Candidats : devis du périmètre que l'ANCIENNE règle datée fermait (angle supposé
30°, ``inclinaison_20_ouverte_avant_retrait``), que l'instant du retrait soit
posé ou non. Chacun est rendu en mémoire par ``build_quote_data`` (chemin de
production du document), l'angle supposé forcé à 30° (avant) puis à 20° (après) ;
rien n'est enregistré. Un devis signé électroniquement n'est jamais candidat.

Coût (étape 2) : chaque rendu tourne dans son propre cache de requête (les
réglages de la société sont lus une fois par rendu, pas à chaque appel) ; un
rendu qui ne lit jamais l'angle supposé ne dépend pas de l'inclinaison : un seul
rendu, compté identique ; le témoin (même état que l'avant, pour écarter une
figure instable) n'est rendu que si l'après diffère.

Un devis dont aucune option ne contient d'onduleur (le moteur refuse son document
à options) est écarté, dit en clair, et compté à la fin ; les suivants sont rendus.
L'écart en % est imprimé par devis et au total de la liste, puis comparé à 2 %.

LECTURE SEULE (voir ``apps.ventes.management.acal_dryrun_commun``).

    python manage.py acal_dryrun_inclinaison_20 [--company ID] [--ids 1,2] [--limit N] [--reseau] [--detail]
"""
import contextlib
import logging
from numbers import Number

from django.core.management.base import BaseCommand

from apps.ventes.management.acal_dryrun_commun import (
    Bilan, _entete, ajouter_options, construire, devis_du_perimetre, ecart_pourcentage, figures_qui_changent,
    lecture_seule,
)
from core import request_cache

#: Le refus du moteur pour un devis sans onduleur (``quote_engine.builder``).
REFUS_SANS_ONDULEUR = "aucune option ne contient d'onduleur"
LIBELLE_ECARTE = "écarté : aucune option ne contient d'onduleur, le document à options ne se rend pas"
#: D-ACAL-298 : la coupure se plie tant que l'écart de la liste ne dépasse pas 2 %.
SEUIL_ECART_PCT = 2


class DevisSansOnduleur(Exception):
    """Le moteur refuse le document à options : aucune option ne contient d'onduleur."""


class _SansTraceSansOnduleur(logging.Filter):
    """Un devis écarté est dit dans le bilan : pas de trace d'erreur dans le journal."""

    def filter(self, record):
        return not (record.exc_info and isinstance(record.exc_info[1], DevisSansOnduleur))


@contextlib.contextmanager
def coupure_11(ouverte, lectures=None):
    """L'angle supposé vaut 20° (``ouverte``) ou 30° pour tout devis, en mémoire, le
    temps du bloc ; ``lectures`` (liste) reçoit une marque à chaque lecture."""
    from apps.ventes.domain import regles_calcul
    origine = regles_calcul.inclinaison_20_ouverte

    def forcee(devis):
        if lectures is not None:
            lectures.append(1)
        return ouverte
    regles_calcul.inclinaison_20_ouverte = forcee
    try:
        yield
    finally:
        regles_calcul.inclinaison_20_ouverte = origine


def _rendre(devis, ouverte, lectures=None):
    with coupure_11(ouverte, lectures), request_cache.request_scope():
        try:
            return construire(devis)
        except ValueError as exc:
            if REFUS_SANS_ONDULEUR in str(exc):
                raise DevisSansOnduleur(str(exc)) from exc
            raise


def comparer(devis):
    lectures = []
    avant = _rendre(devis, False, lectures)
    if not lectures:  # l'angle supposé n'a pas été lu : rien ne dépend de l'inclinaison
        return {}, set()
    apres = _rendre(devis, True)
    if apres == avant:
        return {}, set()
    return figures_qui_changent(avant, _rendre(devis, False), apres)


def _nombre(v):
    return isinstance(v, Number) and not isinstance(v, bool)


def _pct(v):
    return f'{v:.1f}'.replace('.', ',')


def lignes_ecart(changent):
    """L'écart en % par devis (le plus grand de ses figures), au total de la liste
    (somme avant -> somme après, par figure), puis le seuil de 2 %."""
    lignes = ['ÉCART EN % PAR DEVIS (le plus grand écart de ses figures) :']
    totaux, plus_grand = {}, 0.0
    for devis, change in changent:
        ecarts = []
        for figure, (avant, apres) in change.items():
            if not (_nombre(avant) and _nombre(apres)):
                continue
            somme = totaux.setdefault(figure, [0, 0])
            somme[0] += avant
            somme[1] += apres
            if avant:
                ecarts.append(((float(apres) - float(avant)) / abs(float(avant)) * 100, figure))
        if ecarts:
            pct, figure = max(ecarts, key=lambda e: abs(e[0]))
            plus_grand = max(plus_grand, abs(pct))
            lignes.append(f'  {_entete(devis)} : {_pct(pct)} % ({figure})')
        else:
            lignes.append(f'  {_entete(devis)} : écart en % non calculable (aucune figure chiffrée non nulle avant)')
    lignes.append('ÉCART EN % AU TOTAL DE LA LISTE (somme avant -> somme après, par figure) :')
    for figure, (avant, apres) in sorted(totaux.items()):
        lignes.append(f'  {figure} : {round(avant, 2)} -> {round(apres, 2)}{ecart_pourcentage(avant, apres)}')
    verdict = (f'il dépasse {SEUIL_ECART_PCT} % : la liste est à montrer au fondateur avant de plier la coupure'
               if plus_grand > SEUIL_ECART_PCT else f'il ne dépasse pas {SEUIL_ECART_PCT} %')
    lignes.append(f"plus grand écart d'un devis : {_pct(plus_grand)} % ; {verdict}")
    return lignes


class Command(BaseCommand):
    help = ("ACAL2061 — À BLANC : devis non signés dont une figure client changerait "
            "si l'inclinaison supposée passait de 30° à 20° (coupure n° 11), écart en %. N'écrit rien.")

    def add_arguments(self, parser):
        ajouter_options(parser)

    def handle(self, *args, **opts):
        from apps.ventes.domain.regles_calcul import inclinaison_20_ouverte_avant_retrait

        bilan = Bilan('ACAL2061 — coupure n° 11 pliée (angle supposé 30° -> 20°)')
        journal = logging.getLogger('apps.ventes.management.acal_dryrun_commun')
        filtre = _SansTraceSansOnduleur()
        journal.addFilter(filtre)
        try:
            with lecture_seule() as etat:
                for devis in devis_du_perimetre(opts).iterator():
                    bilan.trier(devis, concerne=not inclinaison_20_ouverte_avant_retrait(devis))
                bilan.comparer(comparer, opts.get('limit'), reseau=opts.get('reseau'))
        finally:
            journal.removeFilter(filtre)
        nom = DevisSansOnduleur.__name__
        ecartes = sum(1 for _, erreur in bilan.impossibles if erreur == nom)
        bilan.impossibles = [(d, LIBELLE_ECARTE if erreur == nom else erreur) for d, erreur in bilan.impossibles]
        pied = [f"devis écartés (aucune option ne contient d'onduleur) : {ecartes}"] + lignes_ecart(bilan.changent)
        bilan.imprimer(self.stdout.write, etat, detail=opts.get('detail'), pied=pied)
