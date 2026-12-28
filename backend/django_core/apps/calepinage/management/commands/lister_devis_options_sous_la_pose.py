"""Lot 94, R5 — LECTURE SEULE : les devis BROUILLONS dont une option chiffre moins de panneaux que la pose du
calepinage lié. À montrer au fondateur avant de décider si deux options plus petites que la pose sont voulues.

Une ligne CSV par devis (numéros et références internes, jamais un nom de client ni un prix) :

* ``panneaux_sans``, ``panneaux_avec`` : les comptes du devis (vide : pas de cette option) ; ``panneaux_poses`` :
  la pose, aux surfaces que ce devis chiffre ; ``manque_sans``, ``manque_avec`` : l'écart de chaque option ;
* ``deux_options`` : les lignes de panneaux portent une option ; ``quantite_saisie`` : l'une d'elles est tapée ;
* ``mise_a_jour`` : « refusée » quand la règle d'aujourd'hui laisse ce devis « pas à jour » jusqu'à une correction
  à la main (aucune option à la pose), « possible » sinon.

Les devis de pompage ont leur propre règle : ils ne sont pas listés, leur nombre est dit à la fin. Un devis relié à
une VARIANTE d'un calepinage, et non au calepinage lui-même, n'est pas lu ; un devis inactif (remplacé) non plus.

Rien n'est écrit : une requête d'écriture est REFUSÉE pendant la lecture, et le devis le dit ; aucune tâche en file,
aucun appel à la météo. Un devis en erreur est listé avec son motif, la commande continue.

    python manage.py lister_devis_options_sous_la_pose --company-id <id> > devis_sous_la_pose.csv
"""
from __future__ import annotations

import csv
import logging

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'devis', 'reference', 'cree_le', 'marche', 'calepinage', 'deux_options', 'panneaux_sans',
            'panneaux_avec', 'panneaux_poses', 'manque_sans', 'manque_avec', 'quantite_saisie', 'mise_a_jour', 'motif')


def _oui(valeur):
    return 'oui' if valeur else 'non'


def _comptes(devis):
    """Les colonnes de comptes de ``devis``, ``None`` quand aucune option n'est sous la pose."""
    from apps.calepinage.selectors_devis import options_sous_la_pose

    lu = options_sous_la_pose(devis)
    if lu is None:
        return None
    return {'deux_options': _oui(lu['deux_options']), 'panneaux_poses': lu['poses'],
            'panneaux_sans': lu['sans'] or '', 'panneaux_avec': lu['avec'] or '',
            'manque_sans': max(lu['poses'] - lu['sans'], 0) if lu['sans'] else '',
            'manque_avec': max(lu['poses'] - lu['avec'], 0) if lu['avec'] else '',
            'quantite_saisie': _oui(lu['saisie']), 'mise_a_jour': 'refusée' if lu['refuse'] else 'possible'}


class Command(BaseCommand):
    help = 'Lot 94 — liste en CSV (lecture seule) les brouillons dont une option a moins de panneaux que la pose.'

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        from apps.calepinage.selectors import calepinages_actifs
        from apps.calepinage.selectors_devis import devis_lu_par_pk
        from authentication.models import Company

        company = Company.objects.filter(pk=options['company_id']).first()
        if company is None:
            raise CommandError('Société %s introuvable.' % options['company_id'])
        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, restval='', lineterminator='\n')
        sortie.writeheader()
        garde, vus, pompages, listes, refuses, en_erreur = _GardeLectureSeule(), set(), 0, 0, 0, 0
        lies = calepinages_actifs(company).filter(devis__company=company, devis__statut='brouillon',
                                                  devis__is_active=True)
        with connection.execute_wrapper(garde):
            lies = lies.order_by('devis_id', '-created_at', '-pk')  # le calepinage du devis : le plus récent
            for calepinage_id, devis_id in lies.values_list('pk', 'devis_id'):
                if devis_id in vus:
                    continue
                vus.add(devis_id)
                devis, avant, motifs = devis_lu_par_pk(devis_id), len(garde.refusees), []
                if devis.mode_installation == 'agricole':
                    pompages += 1
                    continue
                try:
                    comptes = _comptes(devis)
                except Exception as exc:  # noqa: BLE001 — un devis en erreur est listé, la suite continue
                    logger.warning('lister_devis_options_sous_la_pose : devis %s illisible', devis_id, exc_info=True)
                    comptes, motifs = None, [motif_d_erreur(exc)]
                if len(garde.refusees) > avant:
                    motifs.append(MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:]))
                if comptes is None and not motifs:
                    continue
                listes += comptes is not None
                refuses += (comptes or {}).get('mise_a_jour') == 'refusée'
                en_erreur += comptes is None
                sortie.writerow({'societe': company.pk, 'devis': devis.pk, 'reference': devis.reference,
                                 'cree_le': devis.date_creation.date().isoformat(), 'marche': devis.mode_installation,
                                 'calepinage': calepinage_id, 'motif': '; '.join(motifs), **(comptes or {})})
        self.stderr.write(
            'total : %d brouillon(s) relié(s) lu(s), dont %d de pompage non jugé(s) ; %d avec une option sous la pose, '
            'dont %d que la mise à jour refuse ; %d en erreur ; rien écrit' % (
                len(vus), pompages, listes, refuses, en_erreur))
