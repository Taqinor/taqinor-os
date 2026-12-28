"""ACAL2173 (lot 93, I1) — LECTURE SEULE : les simulations que la liste et le dossier ouvert ne jugent pas pareil.

Une ligne CSV par dossier en désaccord (numéros internes, jamais un nom) :

* ``verdict_liste`` : ce que la carte de la liste dit (``lecture_liste.production_nature``) ;
* ``verdict_resultat`` : ce que ``GET resultat/`` dit, l'empreinte entière recalculée maintenant ;
* ``jugement_range`` : le verdict que la liste relit — « jamais jugée », « jugée sur un autre contenu » (la simulation,
  la pose ou une saisie a changé depuis), ou le verdict rangé sur CE contenu. Sa date n'est pas enregistrée ;
* ``champs_differents`` : les parties de l'empreinte qui ont changé depuis le calcul (pose, materiel, reglages…) ;
* ``version_rangee`` / ``version_du_jour`` : la version du calcul ; ``motif`` : la phrase que le dossier ouvert dit.

La dernière ligne (sortie d'erreur) dit où la dernière passe de jugement s'est arrêtée. À jouer AVANT d'ouvrir les
dossiers : l'ouverture range le bon verdict et efface le désaccord. Rien n'est écrit (une requête d'écriture est
refusée), rien n'est mis en file, la météo n'est pas appelée.

    python manage.py comparer_verdicts_liste_resultat --company-id <id> [--ids 515,503] > verdicts.csv
"""
from __future__ import annotations

import csv
import logging

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'calepinage', 'verdict_liste', 'verdict_resultat', 'jugement_range', 'champs_differents',
            'version_rangee', 'version_du_jour', 'calcule_le', 'motif')


def _parties_differentes(calepinage, rangees):
    """Les parties de l'empreinte rangée qui ne sont plus celles d'aujourd'hui, par leur nom."""
    from apps.calepinage.services.electrique import conception_du_calepinage, parametres_societe
    from apps.calepinage.services.simulation import empreinte_et_parties

    if not isinstance(rangees, dict) or not rangees:
        return 'parties non enregistrées'
    _conception, materiel, donnees, document = conception_du_calepinage(calepinage)
    actuelles = empreinte_et_parties(calepinage, document=document, donnees=donnees, materiel=materiel,
                                     reglages=parametres_societe(calepinage))[1]
    return ' '.join(nom for nom in actuelles if actuelles[nom] != rangees.get(nom))


def _jugement(calepinage):
    from apps.calepinage.services import jugement_simulation as jugement

    if calepinage.jugement_simulation is None:
        return 'jamais jugée'
    return jugement.nature_jugee(calepinage.jugement_simulation, jugement._cle_du_calepinage(calepinage)) or (
        'jugée sur un autre contenu')


def comparer(calepinage):
    """La ligne du dossier, ou ``None`` quand la liste et le dossier ouvert disent la même chose."""
    from apps.calepinage.services import fraicheur
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.jugement_simulation import servi_du_jour
    from apps.calepinage.services.lecture_liste import nature_de_la_carte
    from apps.calepinage.services.simulation import VERSION_SIMULATION
    from apps.calepinage.services.temperatures_tmy import temperatures_sans_reseau

    liste, servi = nature_de_la_carte(calepinage), servi_du_jour(calepinage) or {}
    resultat = servi.get('production_nature')
    # La liste ne dit jamais « à jour » : sur une simulation à jour, « non vérifiée » est son bon verdict.
    if (liste == fraicheur.NATURE_SIMULATION_PERIMEE) == (resultat == fraicheur.NATURE_SIMULATION_PERIMEE):
        return None
    en_tete = calepinage.resultat['simulation']
    with lecture_de_liste(), temperatures_sans_reseau():
        champs = _parties_differentes(calepinage, en_tete.get('parties'))
    return {'verdict_liste': liste, 'verdict_resultat': resultat, 'jugement_range': _jugement(calepinage),
            'champs_differents': champs, 'version_rangee': en_tete.get('version_simulation'),
            'version_du_jour': VERSION_SIMULATION, 'calcule_le': en_tete.get('calcule_le'),
            'motif': servi.get('motif')}


class Command(BaseCommand):
    help = 'Liste en CSV (lecture seule) les simulations que la liste et le dossier ouvert ne jugent pas pareil.'

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')
        parser.add_argument('--ids', default='', help='Numéros séparés par des virgules (défaut : tous).')

    def handle(self, *args, **options):
        from apps.calepinage.models import Calepinage
        from apps.calepinage.services.jugement_simulation import CLE_REPRISE, simulees
        from authentication.models import Company
        from core import cache as cache_societe

        company = Company.objects.filter(pk=options['company_id']).first()
        if company is None:
            raise CommandError('Société %s introuvable.' % options['company_id'])
        try:
            voulus = {int(pk) for pk in options['ids'].split(',') if pk.strip()}
        except ValueError as exc:
            raise CommandError('--ids attend des numéros séparés par des virgules.') from exc
        lues = simulees(company)
        pks = list((lues.filter(pk__in=voulus) if voulus else lues).values_list('pk', flat=True))
        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, restval='', lineterminator='\n')
        sortie.writeheader()
        garde, desaccords, erreurs = _GardeLectureSeule(), 0, 0
        with connection.execute_wrapper(garde):
            for pk in pks:  # un à la fois : ``resultat`` porte la série horaire (plusieurs Mo)
                avant = len(garde.refusees)
                calepinage = Calepinage.objects.select_related('company').get(pk=pk, company=company)
                try:
                    ligne = comparer(calepinage)
                    desaccords += ligne is not None
                except Exception as exc:  # noqa: BLE001 — un dossier illisible est listé, la liste continue
                    logger.warning('comparer_verdicts : calepinage %s non comparé', pk, exc_info=True)
                    ligne, erreurs = {'motif': motif_d_erreur(exc)}, erreurs + 1
                if len(garde.refusees) > avant:
                    ligne = dict(ligne or {}, motif=MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:]))
                if ligne is not None:
                    sortie.writerow({'societe': company.pk, 'calepinage': pk, **ligne})
        repere = cache_societe.get(company.pk, CLE_REPRISE)
        self.stderr.write('total : %d simulation(s) lue(s), %d désaccord(s), %d erreur(s) ; dernière passe de jugement '
                          'arrêtée au dossier %s ; rien écrit' % (len(pks), desaccords, erreurs, repere or 'inconnu'))
