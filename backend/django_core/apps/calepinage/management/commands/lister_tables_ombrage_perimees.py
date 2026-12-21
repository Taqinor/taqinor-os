"""Lot 69 (ombrage-perime) — LECTURE SEULE : les calepinages dont le document de pose porte, pour au
moins un pan, une table d'accès solaire (``geometry.solarAccess.values``) d'une AUTRE longueur que la
pose (``geometry.panels``). Avant la garde serveur (``services/ombrage_chaines.pans_a_acces_perime``),
la simulation module par module n'en simulait que le nombre de valeurs : la production et le kWc
RANGÉS de ces calepinages ont pu être lus par l'écran et par un devis. Une ligne CSV par calepinage
touché :

    calepinage,pans_touches,panneaux_poses,kwc_pose,kwc_simule,production_simulee_kwh,simulation,devis

* ``calepinage`` : le numéro interne (clé), jamais un titre ni un nom de client ;
* ``pans_touches`` : ``repère : valeurs / panneaux`` de chaque pan touché (``pans_a_acces_perime``) ;
* ``panneaux_poses`` / ``kwc_pose`` : la pose RÉELLE du document (``services.production._pans_du_layout``,
  pans et surfaces de pose ; ``kwc_pose`` vide quand un pan n'a pas de puissance lisible) ;
* ``kwc_simule`` / ``production_simulee_kwh`` : ``production.total.kwc`` / ``p50_kwh`` du résultat RANGÉ
  (la dernière simulation, tel qu'enregistré : rien n'est relancé) ;
* ``simulation`` : ``aucune`` (rien de rangé), ``à jour`` ou ``périmée`` (LE verdict servi,
  ``services.comparaison.simulation_perimee_du_calepinage``) ;
* ``devis`` : chaque devis lié (le sien et ceux des variantes) ``numéro référence statut date_envoi``,
  lu par la porte ``selectors_devis.devis_lu_par_pk`` (relais de ``ventes.selectors_calepinage``).

Dernière ligne : ``total`` (calepinages touchés ; dont liés à un devis envoyé — statut envoyé ou date
d'envoi rangée, accepté compris — ; dont liés à un devis accepté). Rien n'est écrit : toute requête
d'écriture est REFUSÉE pendant la lecture (la garde de ``lister_devis_deux_productions``) et le
calepinage concerné est listé avec ce motif ; aucune simulation n'est lancée.

    python manage.py lister_tables_ombrage_perimees --company-id <id> > tables_perimees.csv
"""
from __future__ import annotations

import csv
import logging
from numbers import Real

from django.apps import apps as registre
from django.core.management.base import BaseCommand
from django.db import connection
from django.utils.timezone import localtime

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('calepinage', 'pans_touches', 'panneaux_poses', 'kwc_pose', 'kwc_simule',
            'production_simulee_kwh', 'simulation', 'devis')
DEVIS_ENVOYES = ('envoye', 'accepte')


def _nombre(valeur):
    return float(valeur) if isinstance(valeur, Real) and not isinstance(valeur, bool) else None


def _cellule(valeur):
    return '' if valeur is None else valeur


def pans_touches_en_mots(perimes):
    """``repère : valeurs / panneaux`` de chaque pan touché, séparés par `` ; ``. Pure."""
    return ' ; '.join('%s : %d valeur(s) / %d panneau(x)' % (pan, valeurs, panneaux)
                      for pan, valeurs, panneaux in perimes)


def pose_du_document(layout):
    """``(panneaux posés, kWc)`` du document : la primitive des pans (``_pans_du_layout``) ; kWc ``None`` quand
    un pan posé n'a pas de puissance lisible (aucun kWc inventé). Aucune requête."""
    from apps.calepinage.services.production import _pans_du_layout

    pans = _pans_du_layout(layout)
    modules = sum(pan['modules'] for pan in pans)
    if any(pan['kwc'] is None for pan in pans if pan['modules']):
        return modules, None
    return modules, round(sum(pan['kwc'] or 0.0 for pan in pans), 3)


def simulation_rangee(resultat):
    """``(kWc, P50 kWh)`` du total RANGÉ de la dernière simulation, ``(None, None)`` sans total. Pure."""
    production = resultat.get('production') if isinstance(resultat, dict) else None
    total = production.get('total') if isinstance(production, dict) else None
    total = total if isinstance(total, dict) else {}
    return _nombre(total.get('kwc')), _nombre(total.get('p50_kwh'))


def etat_simulation(calepinage):
    """``aucune`` / ``à jour`` / ``périmée`` : le verdict SERVI, jamais un second calcul."""
    from apps.calepinage.services.comparaison import simulation_perimee_du_calepinage
    from apps.calepinage.services.electrique import CLE_SIMULATION

    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    entete = resultat.get(CLE_SIMULATION)
    if not (isinstance(entete, dict) and entete.get('hash_entree')):
        return 'aucune'
    return 'périmée' if simulation_perimee_du_calepinage(calepinage) else 'à jour'


def devis_lies(calepinage):
    """``[(numéro, référence, statut, date d'envoi ISO ou '')]`` des devis liés, de SA société seulement."""
    from apps.calepinage.selectors_devis import devis_ids_du_calepinage, devis_lu_par_pk

    lus = []
    for devis_id in devis_ids_du_calepinage(calepinage):
        devis = devis_lu_par_pk(devis_id)
        if devis is None or devis.company_id != calepinage.company_id:
            continue
        envoi = localtime(devis.date_envoi).date().isoformat() if devis.date_envoi else ''
        lus.append((devis.pk, devis.reference or '', devis.statut or '', envoi))
    return lus


def ligne_du_calepinage(calepinage):
    """La ligne du calepinage, ``None`` quand aucun pan n'a de table d'une autre longueur que sa pose."""
    from apps.calepinage.services.ombrage_chaines import pans_a_acces_perime

    perimes = pans_a_acces_perime(calepinage.roof_layout)
    if not perimes:
        return None
    modules, kwc = pose_du_document(calepinage.roof_layout)
    kwc_simule, p50 = simulation_rangee(calepinage.resultat)
    devis = devis_lies(calepinage)
    cellule_devis = ' ; '.join('%s %s %s %s' % (pk, ref or 'sans référence', statut or 'sans statut',
                                                envoi or 'non envoyé') for pk, ref, statut, envoi in devis)
    return {
        'calepinage': calepinage.pk, 'pans_touches': pans_touches_en_mots(perimes), 'panneaux_poses': modules,
        'kwc_pose': _cellule(kwc), 'kwc_simule': _cellule(kwc_simule), 'production_simulee_kwh': _cellule(p50),
        'simulation': etat_simulation(calepinage),
        'devis': cellule_devis,
        '_statuts': [(statut, envoi) for _pk, _ref, statut, envoi in devis],
    }


def ligne_totaux(lignes):
    """La dernière ligne : calepinages touchés, dont liés à un devis envoyé, dont à un devis accepté ; un calepinage
    non lu est compté À PART (la liste est alors incomplète). Pure."""
    touches = [li for li in lignes if li.get('pans_touches')]
    envoyes = sum(1 for li in touches if any(st in DEVIS_ENVOYES or envoi for st, envoi in li.get('_statuts', ())))
    acceptes = sum(1 for li in touches if any(st == 'accepte' for st, _envoi in li.get('_statuts', ())))
    non_lus = len(lignes) - len(touches)
    return {'calepinage': 'total', 'pans_touches': 'calepinages touchés : %d' % len(touches),
            'simulation': 'calepinages non lus : %d (liste incomplète)' % non_lus if non_lus else '',
            'devis': 'liés à un devis envoyé : %d ; liés à un devis accepté : %d' % (envoyes, acceptes)}


class Command(BaseCommand):
    help = ("Lot 69 — liste en CSV (lecture seule) les calepinages dont un pan porte une table d'accès solaire "
            "d'une autre longueur que sa pose, avec la simulation rangée et les devis liés.")

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        Calepinage = registre.get_model('calepinage', 'Calepinage')

        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n', extrasaction='ignore')
        sortie.writeheader()
        garde, lignes = _GardeLectureSeule(), []
        qs = (Calepinage.objects.filter(company_id=options['company_id'])
              .select_related('company').order_by('pk'))
        with connection.execute_wrapper(garde):
            for calepinage in qs.iterator(chunk_size=200):
                avant = len(garde.refusees)
                try:
                    ligne = ligne_du_calepinage(calepinage)
                except Exception as exc:  # noqa: BLE001 — un calepinage illisible est listé, la liste continue
                    logger.warning('lister_tables_ombrage_perimees : calepinage %s non lu', calepinage.pk,
                                   exc_info=True)
                    ligne = {'calepinage': calepinage.pk, 'simulation': 'non lu : %s' % motif_d_erreur(exc)}
                if len(garde.refusees) > avant and ligne is not None:  # une écriture avalée est DITE
                    refus = MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:])
                    ligne['simulation'] = '; '.join(m for m in (ligne.get('simulation'), refus) if m)
                if ligne is not None:
                    sortie.writerow(ligne)
                    lignes.append(ligne)
        sortie.writerow(ligne_totaux(lignes))
