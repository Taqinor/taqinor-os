"""D-ACAL-420 (fondateur, 28/12/2026 : « Lire le câblage réel ») — LECTURE SEULE : les calepinages CÂBLÉS À LA MAIN
dont le verdict de tension ou la production changerait quand la simulation et les contrôles liront le câblage dessiné,
plus les chaînes automatiques. À montrer au fondateur AVANT la mise en ligne.

Une ligne CSV par calepinage touché (numéros et références internes, jamais un nom de client ni un prix) : les
panneaux par chaîne de l'automatique et du câblage dessiné, le verdict de câblage de chacun (``bloquant``, ``alerte``
ou ``conforme``, contrôles ``tensions_chaines.CODES_DU_CABLAGE``), la tension par forte chaleur de la chaîne la plus
basse de chacun, le plancher de la plage de travail de l'onduleur et sa tension de démarrage.

* ``verdict_change`` : le verdict du câblage dessiné n'est pas celui de l'automatique ;
* ``production_change`` : les longueurs de chaîne dessinées ne sont pas celles de l'automatique, que l'étape de
  tension de la simulation lit aujourd'hui (``etapes/mppt.py``). La commande ne simule rien : elle dit QUE la
  production changerait, pas de combien ;
* ``controle_demarrage`` (D-ACAL-422) : ce que dira le sixième contrôle servi, « tension de démarrage de
  l'onduleur », lu sur le câblage dessiné : ``alerte`` (la chaîne la plus basse reste sous la tension de démarrage
  publiée : le devis ne sera plus « prêt à envoyer »), ``conforme``, ou ``non calcule`` (tension de démarrage absente
  de la fiche de l'onduleur). Un dossier en ``alerte`` est toujours listé.

La simulation garde son calcul (D-ACAL-423) : ``production_change`` reste une information, aucune production
affichée ne bouge à la mise en ligne.

Rien n'est écrit : une requête d'écriture est REFUSÉE pendant la lecture et le calepinage le dit ; aucune tâche en
file. Un devis signé ne change jamais : il n'est pas listé. Un calepinage en erreur est listé avec son motif.
La météo est lue dans le cache seul ; ``--reseau`` autorise à la demander à PVGIS.

    python manage.py lister_calepinages_cablage_a_la_main > calepinages_cablage_a_la_main.csv
    python manage.py lister_calepinages_cablage_a_la_main --company-id <id>
"""
from __future__ import annotations

import contextlib
import csv
import logging

from django.core.management.base import BaseCommand
from django.db import connection

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'calepinage', 'devis', 'reference', 'statut_devis', 'chaines_automatiques', 'chaines_cablees',
            'verdict_automatique', 'verdict_cablage', 'verdict_change', 'production_change', 'controle_demarrage',
            'tension_chaud_automatique_v', 'tension_chaud_cablage_v', 'plancher_onduleur_v', 'demarrage_v', 'motif')


def _verdict(conception):
    """``bloquant``, ``alerte`` ou ``conforme`` : le pire des contrôles de câblage de la conception."""
    from apps.calepinage.services.tensions_chaines import CODES_DU_CABLAGE
    from core.electrique.types import STATUT_BLOQUANT, STATUTS_ALERTANTS

    statuts = {v.statut for v in conception.resultat.verdicts if v.code in CODES_DU_CABLAGE}
    return ('bloquant' if STATUT_BLOQUANT in statuts
            else 'alerte' if statuts & set(STATUTS_ALERTANTS) else 'conforme')


def _longueurs(chaines):
    return sorted((c.nb_modules for c in chaines), reverse=True)


def _juger(calepinage, sans_reseau):
    """La ligne du calepinage câblé à la main que la lecture du câblage réel changerait, sinon ``None``."""
    from apps.calepinage.selectors_devis import garde_ce_qui_est_signe
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.electrique import conception_du_calepinage
    from apps.calepinage.services.temperatures_tmy import temperatures_sans_reseau
    from apps.calepinage.services.tensions_chaines import conception_cablee, imposee_et_refus

    if garde_ce_qui_est_signe(calepinage.devis):
        return None
    with lecture_de_liste(), temperatures_sans_reseau() if sans_reseau else contextlib.nullcontext():
        conception, _materiel, donnees, _document = conception_du_calepinage(calepinage)
    imposee, _refus = imposee_et_refus((donnees or {}).get('affectation_manuelle'))
    cablee = conception_cablee(conception, imposee)
    if cablee is conception or not conception.chaines or not cablee.resultat.chaines:
        return None  # rien de câblé à la main en vigueur : l'automatique est le câblage
    automatiques, dessinees = conception.chaines, cablee.resultat.chaines
    onduleur = conception.entree.onduleur
    basse = min(c.vmp_chaud_v for c in dessinees)
    ligne = {
        'chaines_automatiques': '+'.join(map(str, _longueurs(automatiques))),
        'chaines_cablees': '+'.join(map(str, _longueurs(dessinees))),
        'verdict_automatique': _verdict(conception), 'verdict_cablage': _verdict(cablee),
        'tension_chaud_automatique_v': round(min(c.vmp_chaud_v for c in automatiques), 1),
        'tension_chaud_cablage_v': round(basse, 1),
        'plancher_onduleur_v': onduleur.mppt_v_min, 'demarrage_v': onduleur.v_demarrage_v or '',
        'controle_demarrage': ('non calcule' if not onduleur.v_demarrage_v
                               else 'alerte' if basse < onduleur.v_demarrage_v - 1e-9 else 'conforme'),
    }
    ligne['verdict_change'] = 'oui' if ligne['verdict_automatique'] != ligne['verdict_cablage'] else 'non'
    ligne['production_change'] = 'oui' if _longueurs(automatiques) != _longueurs(dessinees) else 'non'
    touche = 'oui' in (ligne['verdict_change'], ligne['production_change']) or ligne['controle_demarrage'] == 'alerte'
    return ligne if touche else None


class Command(BaseCommand):
    help = ('D-ACAL-420 — liste en CSV (lecture seule) les calepinages câblés à la main dont le verdict ou la '
            'production changerait à la lecture du câblage réel.')

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, default=None, help='Une seule société (défaut : toutes).')
        parser.add_argument('--reseau', action='store_true', help='Autorise à demander à PVGIS une météo absente.')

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
                self._une_societe(company, calepinages_actifs(company), sortie, garde, not options['reseau'])

    def _une_societe(self, company, calepinages, sortie, garde, sans_reseau):
        lus = touches = en_erreur = 0
        for calepinage in calepinages.select_related('devis', 'company').order_by('pk'):
            lus, avant, motifs, ligne = lus + 1, len(garde.refusees), [], None
            try:
                ligne = _juger(calepinage, sans_reseau)
            except Exception as exc:  # noqa: BLE001 — un calepinage en erreur est listé, la suite continue
                logger.warning('lister_calepinages_cablage_a_la_main : calepinage %s illisible', calepinage.pk,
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
            'société %d : %d calepinage(s) lu(s), %d câblé(s) à la main changerai(en)t, %d en erreur ; rien écrit'
            % (company.pk, lus, touches, en_erreur))
