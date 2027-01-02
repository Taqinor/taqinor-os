"""D-ACAL-414 (J1-a, fondateur, 28/12/2026) — LECTURE SEULE : les calepinages dont la tension des chaînes par forte
chaleur est « conforme » à la température d'un panneau ventilé et passe EN ALERTE à celle de la pose réelle
(``services/chaud_de_pose.py``). À montrer au fondateur AVANT la mise en production.

Une ligne CSV par calepinage touché (numéros et références internes, jamais un nom de client ni un prix) : la pose de
la chaîne la plus basse, les panneaux par chaîne, la température et la tension avant / après, le plancher de la plage
de travail de l'onduleur et sa tension de démarrage, le seuil franchi, si le calepinage portait déjà un autre défaut
électrique, et ``panneaux_par_chaine_recompose`` : ce que l'automatique proposerait désormais. Le calepinage garde ses
chaînes tant qu'on ne les recompose pas. Un calepinage en erreur est listé avec son motif, la commande continue.

Rien n'est écrit : une requête d'écriture est REFUSÉE pendant la lecture et le calepinage le dit ; aucune tâche en
file. Un devis signé garde son jugement : il n'est jamais listé.
La météo est lue dans le cache seul : un calepinage dont l'année type n'y est pas est COMPTÉ comme non jugé
(la liste est alors incomplète) ; ``--reseau`` autorise à la demander à PVGIS.

    python manage.py lister_calepinages_chaud_de_pose > calepinages_chaud_de_pose.csv
    python manage.py lister_calepinages_chaud_de_pose --company-id <id> --reseau > calepinages_chaud_de_pose.csv

D-ACAL-421 — ``--recomposition`` liste À LA PLACE les calepinages dont la composition automatique des chaînes
changerait si on les recomposait (« Raccorder automatiquement », matériel ou pose changés), qu'ils passent en alerte
ou non : mêmes colonnes d'identité, ``panneaux_par_chaine`` (aujourd'hui) et ``panneaux_par_chaine_recompose``.
Hors liste : un devis signé, un câblage fait à la main, un calepinage déjà composé à la température de sa pose.

    python manage.py lister_calepinages_chaud_de_pose --recomposition > calepinages_chaines_recomposees.csv
"""
from __future__ import annotations

import contextlib
import csv
import logging

from django.core.management.base import BaseCommand
from django.db import connection

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'calepinage', 'devis', 'reference', 'statut_devis', 'pose', 'panneaux_par_chaine',
            'panneaux_par_chaine_recompose', 'alerte_apres_recomposition',
            'temperature_avant_c', 'temperature_apres_c', 'tension_avant_v', 'tension_apres_v',
            'plancher_onduleur_v', 'demarrage_v', 'seuil_franchi', 'autre_defaut', 'motif')


def _recomposee(calepinage, conception, proposee, donnees, document):
    """D-ACAL-421 — la ligne d'un calepinage dont « Raccorder automatiquement » changerait les chaînes, sinon ``None``.
    Hors liste : un devis signé (il garde tout), un câblage fait à la main (ce ne sont pas des chaînes automatiques),
    un calepinage déjà composé à la température de sa pose."""
    from apps.calepinage.selectors_devis import garde_ce_qui_est_signe
    from apps.calepinage.services.chaud_de_pose import (
        CODES_A_CHAUD, _pose_dite, panneaux_par_chaine_dits,
    )

    avant, apres = panneaux_par_chaine_dits(conception), panneaux_par_chaine_dits(proposee)
    if (avant == apres or calepinage.chaines_a_la_pose or (donnees or {}).get('affectation_manuelle')
            or garde_ce_qui_est_signe(calepinage.devis)):
        return None
    basse = min(conception.chaines, key=lambda c: c.vmp_chaud_v)
    return {'pose': _pose_dite(document, basse.pan), 'panneaux_par_chaine': avant,
            'panneaux_par_chaine_recompose': apres, 'alerte_apres_recomposition': 'oui' if any(
                v.code in CODES_A_CHAUD for v in proposee.resultat.verdicts) else 'non'}


def _juger(calepinage, sans_reseau, recomposition=False):
    """``(ligne ou None, jugé)`` du calepinage enregistré. ``recomposition`` : la ligne de :func:`_recomposee`."""
    from apps.calepinage.services.chaud_de_pose import (
        CODES_A_CHAUD, RACCORDER, panneaux_par_chaine_dits, passage_en_alerte,
    )
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.electrique import SOURCE_SAISIE, conception_du_calepinage
    from apps.calepinage.services.temperatures_tmy import temperatures_sans_reseau

    with lecture_de_liste(), temperatures_sans_reseau() if sans_reseau else contextlib.nullcontext():
        conception, _materiel, donnees, document = conception_du_calepinage(calepinage)
        proposee = conception_du_calepinage(calepinage, entree=RACCORDER)[0]
    if not conception.chaines:
        return None, True  # rien de chaîné : aucun contrôle à chaud, avant comme après
    temperatures = conception.temperatures
    if temperatures.source != SOURCE_SAISIE and temperatures.ambiante_max_c is None:
        return None, False
    if recomposition:
        return _recomposee(calepinage, conception, proposee, donnees, document), True
    ligne = passage_en_alerte(conception, document)
    if ligne is not None:
        a_chaud = {v.libelle for v in conception.resultat.verdicts if v.code in CODES_A_CHAUD}
        autres = set(conception.resultat.bloquants + conception.resultat.alertes) - a_chaud
        ligne['panneaux_par_chaine_recompose'] = panneaux_par_chaine_dits(proposee)
        ligne['alerte_apres_recomposition'] = 'oui' if any(
            v.code in CODES_A_CHAUD for v in proposee.resultat.verdicts) else 'non'
        ligne['autre_defaut'] = 'oui' if autres else 'non'
    return ligne, True


class Command(BaseCommand):
    help = 'J1-a — liste en CSV (lecture seule) les calepinages que la température de la pose réelle met en alerte.'

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, default=None, help='Une seule société (défaut : toutes).')
        parser.add_argument('--reseau', action='store_true', help='Autorise à demander à PVGIS une météo absente.')
        parser.add_argument('--recomposition', action='store_true',
                            help='D-ACAL-421 : liste à la place les calepinages dont la composition automatique des '
                                 'chaînes changerait si on les recomposait.')

    def handle(self, *args, **options):
        from apps.calepinage.selectors import calepinages_actifs
        from authentication.models import Company

        societes = Company.objects.order_by('pk')
        if options['company_id'] is not None:
            societes = societes.filter(pk=options['company_id'])
        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, restval='', lineterminator='\n')
        sortie.writeheader()
        garde = _GardeLectureSeule()
        with connection.execute_wrapper(garde):
            for company in societes:
                self._une_societe(company, calepinages_actifs(company), sortie, garde, not options['reseau'],
                                  options['recomposition'])

    def _une_societe(self, company, calepinages, sortie, garde, sans_reseau, recomposition=False):
        lus = touches = non_juges = en_erreur = 0
        for calepinage in calepinages.select_related('devis', 'company').order_by('pk'):
            lus, avant, motifs, ligne = lus + 1, len(garde.refusees), [], None
            try:
                ligne, juge = _juger(calepinage, sans_reseau, recomposition)
                non_juges += not juge
            except Exception as exc:  # noqa: BLE001 — un calepinage en erreur est listé, la suite continue
                logger.warning('lister_calepinages_chaud_de_pose : calepinage %s illisible', calepinage.pk,
                               exc_info=True)
                motifs, en_erreur = [motif_d_erreur(exc)], en_erreur + 1
            if len(garde.refusees) > avant:
                motifs.append(MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:]))
            if ligne is None and not motifs:
                continue
            touches += ligne is not None
            devis = calepinage.devis
            sortie.writerow({'societe': company.pk, 'calepinage': calepinage.pk, 'motif': '; '.join(motifs),
                             'devis': devis.pk if devis else '', 'reference': devis.reference if devis else '',
                             'statut_devis': devis.statut if devis else '', **(ligne or {})})
        self.stderr.write(
            'société %d : %d calepinage(s) lu(s), %d %s, %d non jugé(s) (météo du site absente du '
            'cache), %d en erreur ; rien écrit' % (
                company.pk, lus, touches, 'changerai(en)t de chaînes' if recomposition else 'passe(nt) en alerte',
                non_juges, en_erreur))
