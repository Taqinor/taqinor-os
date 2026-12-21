"""Lot 69 (ombrage-perime) — LECTURE SEULE : les calepinages dont le document de pose porte, pour au
moins un pan, une table d'accès solaire (``geometry.solarAccess.values``) d'une AUTRE longueur que la
pose (``geometry.panels``). Avant la garde serveur (``services/ombrage_chaines.pans_a_acces_perime``),
la simulation module par module n'en simulait que le nombre de valeurs : la production et le kWc
RANGÉS de ces calepinages ont pu être lus par l'écran et par un devis. Une ligne CSV par calepinage
touché, puis une par variante touchée (retenue ou portant un devis : ``CalepinageVariante.roof_layout``) :

    societe,calepinage,variante,pans_touches,panneaux_poses,kwc_pose,kwc_simule,production_simulee_kwh,simulation,devis

* ``societe`` / ``calepinage`` / ``variante`` : les numéros internes (clés), jamais un titre ni un nom de client ;
  ``variante`` vide sur la ligne du calepinage lui-même ;
* ``pans_touches`` : ``repère : valeurs / panneaux`` de chaque pan touché (``pans_a_acces_perime``) ;
* ``panneaux_poses`` / ``kwc_pose`` : la pose RÉELLE du document (``services.production._pans_du_layout``,
  pans et surfaces de pose ; ``kwc_pose`` vide quand un pan n'a pas de puissance lisible) ;
* ``kwc_simule`` / ``production_simulee_kwh`` : ``production.total.kwc`` / ``p50_kwh`` du résultat RANGÉ
  (la dernière simulation, tel qu'enregistré : rien n'est relancé) ;
* ``simulation`` : ``aucune`` (rien de rangé), ``à jour`` ou ``périmée`` (LE verdict servi, lu par
  ``services.electrique.production_servie_seule`` : aucune relance mise en file) ; pour une variante, ``aucune`` ou
  ``rangée (fraîcheur non évaluée pour une variante)`` : aucun verdict n'est inventé ;
* ``devis`` : chaque devis lié (calepinage : le sien et ceux des variantes ; variante : le sien)
  ``numéro référence statut date_envoi modifié le <date>`` ; ``modifié le`` est la dernière modification
  du devis (``updated_at``) : le devis ne range pas de date de « dernier chiffrage » à part. Lu par la porte
  ``selectors_devis.devis_lu_par_pk`` (relais de ``ventes.selectors_calepinage``).

Dernière ligne : ``total`` (calepinages touchés ; dont liés à un devis envoyé — statut envoyé ou date
d'envoi rangée, accepté compris — ; dont liés à un devis accepté). Rien n'est écrit : toute requête
d'écriture est REFUSÉE pendant la lecture (la garde de ``lister_devis_deux_productions``) et le
calepinage concerné est listé avec ce motif ; chaque ligne est lue sous ``devis_retenu.lecture_de_liste``
(la conception rangée telle quelle : ni péremption, ni relance mise en file), comme ``lister_devis_deux_productions``.

    python manage.py lister_tables_ombrage_perimees --company-id <id> > tables_perimees.csv
"""
from __future__ import annotations

import csv
import logging
from numbers import Real

from django.apps import apps as registre
from django.core.management.base import BaseCommand
from django.db import connection
from django.db.models import Q
from django.utils.timezone import localtime

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'calepinage', 'variante', 'pans_touches', 'panneaux_poses', 'kwc_pose', 'kwc_simule',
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
    """``aucune`` / ``à jour`` / ``périmée`` : le verdict SERVI, jamais un second calcul.

    Lu par ``services.electrique.production_servie_seule`` (le ``simulation_perimee`` de ``resultat_servi``, même
    calcul) et jamais par ``resultat_servi`` : ses lectures croisées comprennent l'état de la simulation automatique,
    qui peut ranger un jeton en cache et mettre une relance du lead en file (``simulation_auto._relance_de_la_conso``)
    — rien que la garde SQL ne voit. Températures refusées : ``à jour``, comme ``resultat_servi``."""
    from apps.calepinage.services.electrique import CLE_SIMULATION, TemperaturesInvalides, production_servie_seule

    resultat = calepinage.resultat if isinstance(calepinage.resultat, dict) else {}
    entete = resultat.get(CLE_SIMULATION)
    if not (isinstance(entete, dict) and entete.get('hash_entree')):
        return 'aucune'
    try:
        perimee = production_servie_seule(calepinage).get('simulation_perimee')
    except TemperaturesInvalides:
        perimee = False
    return 'périmée' if perimee else 'à jour'


def _jour(horodatage):
    return localtime(horodatage).date().isoformat() if horodatage else ''


def devis_lies(porteur, devis_ids=None):
    """``[(numéro, référence, statut, date d'envoi ISO ou '', modifié le ISO ou '')]`` des devis liés, de la
    société du porteur seulement ; ``devis_ids`` absent : ceux du calepinage (le sien et ceux des variantes)."""
    from apps.calepinage.selectors_devis import devis_ids_du_calepinage, devis_lu_par_pk

    lus = []
    for devis_id in (devis_ids_du_calepinage(porteur) if devis_ids is None else devis_ids):
        devis = devis_lu_par_pk(devis_id)
        if devis is None or devis.company_id != porteur.company_id:
            continue
        lus.append((devis.pk, devis.reference or '', devis.statut or '', _jour(devis.date_envoi),
                    _jour(getattr(devis, 'updated_at', None))))
    return lus


def cellule_des_devis(devis):
    """``numéro référence statut envoi modifié le <date>`` de chaque devis, séparés par `` ; ``. Pure."""
    return ' ; '.join('%s %s %s %s modifié le %s' % (pk, ref or 'sans référence', statut or 'sans statut',
                                                     envoi or 'non envoyé', modifie or 'inconnu')
                      for pk, ref, statut, envoi, modifie in devis)


def _ligne(porteur, perimes, devis, simulation, variante=''):
    modules, kwc = pose_du_document(porteur.roof_layout)
    kwc_simule, p50 = simulation_rangee(porteur.resultat)
    calepinage = getattr(porteur, 'calepinage_id', None) or porteur.pk
    return {
        'societe': porteur.company_id, 'calepinage': calepinage, 'variante': variante,
        'pans_touches': pans_touches_en_mots(perimes), 'panneaux_poses': modules,
        'kwc_pose': _cellule(kwc), 'kwc_simule': _cellule(kwc_simule), 'production_simulee_kwh': _cellule(p50),
        'simulation': simulation, 'devis': cellule_des_devis(devis),
        '_statuts': [(statut, envoi) for _pk, _ref, statut, envoi, _modifie in devis],
    }


def ligne_du_calepinage(calepinage):
    """La ligne du calepinage, ``None`` quand aucun pan n'a de table d'une autre longueur que sa pose."""
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.ombrage_chaines import pans_a_acces_perime

    perimes = pans_a_acces_perime(calepinage.roof_layout)
    if not perimes:
        return None
    with lecture_de_liste():  # la conception rangée telle quelle : ni péremption, ni relance
        return _ligne(calepinage, perimes, devis_lies(calepinage), etat_simulation(calepinage))


def ligne_de_variante(variante):
    """La ligne d'une variante (retenue ou portant un devis), ``None`` quand sa pose n'a aucune table périmée.
    Sa simulation est dite rangée ou absente, jamais « à jour » : aucun verdict de fraîcheur n'est calculé."""
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.electrique import CLE_SIMULATION
    from apps.calepinage.services.ombrage_chaines import pans_a_acces_perime

    perimes = pans_a_acces_perime(variante.roof_layout)
    if not perimes:
        return None
    resultat = variante.resultat if isinstance(variante.resultat, dict) else {}
    entete = resultat.get(CLE_SIMULATION)
    simulation = ('rangée (fraîcheur non évaluée pour une variante)'
                  if isinstance(entete, dict) and entete.get('hash_entree') else 'aucune')
    with lecture_de_liste():
        devis = devis_lies(variante, [variante.devis_id] if variante.devis_id else [])
        return _ligne(variante, perimes, devis, simulation, variante=variante.pk)


def ligne_totaux(lignes):
    """La dernière ligne : calepinages touchés, dont liés à un devis envoyé, dont à un devis accepté ; un calepinage
    non lu est compté À PART (la liste est alors incomplète) ; une ligne de variante compte comme variante. Pure."""
    touches = [li for li in lignes if li.get('pans_touches')]
    variantes = sum(1 for li in touches if li.get('variante'))
    envoyes = sum(1 for li in touches if any(st in DEVIS_ENVOYES or envoi for st, envoi in li.get('_statuts', ())))
    acceptes = sum(1 for li in touches if any(st == 'accepte' for st, _envoi in li.get('_statuts', ())))
    non_lus = len(lignes) - len(touches)
    return {'calepinage': 'total', 'pans_touches': 'calepinages touchés : %d' % (len(touches) - variantes),
            'variante': 'variantes touchées : %d' % variantes,
            'simulation': 'calepinages non lus : %d (liste incomplète)' % non_lus if non_lus else '',
            'devis': 'liés à un devis envoyé : %d ; liés à un devis accepté : %d' % (envoyes, acceptes)}


class Command(BaseCommand):
    help = ("Lot 69 — liste en CSV (lecture seule) les calepinages dont un pan porte une table d'accès solaire "
            "d'une autre longueur que sa pose, avec la simulation rangée et les devis liés.")

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        Calepinage = registre.get_model('calepinage', 'Calepinage')
        Variante = registre.get_model('calepinage', 'CalepinageVariante')

        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n', extrasaction='ignore')
        sortie.writeheader()
        garde, lignes = _GardeLectureSeule(), []
        qs = (Calepinage.objects.filter(company_id=options['company_id'])
              .select_related('company').order_by('pk'))
        variantes = {}
        with connection.execute_wrapper(garde):
            for variante in (Variante.objects.filter(company_id=options['company_id'])
                             .filter(Q(retenue=True) | Q(devis__isnull=False)).order_by('pk')):
                variantes.setdefault(variante.calepinage_id, []).append(variante)
            for calepinage in qs.iterator(chunk_size=200):
                for porteur, lire in [(calepinage, ligne_du_calepinage)] + [
                        (variante, ligne_de_variante) for variante in variantes.get(calepinage.pk, ())]:
                    ligne = self._lire(garde, porteur, lire)
                    if ligne is not None:
                        sortie.writerow(ligne)
                        lignes.append(ligne)
        sortie.writerow(ligne_totaux(lignes))

    @staticmethod
    def _lire(garde, porteur, lire):
        """La ligne d'un calepinage ou d'une variante ; illisible : listée avec son motif, la liste continue."""
        avant = len(garde.refusees)
        variante = getattr(porteur, 'calepinage_id', None) is not None
        try:
            ligne = lire(porteur)
        except Exception as exc:  # noqa: BLE001 — un calepinage illisible est listé, la liste continue
            logger.warning('lister_tables_ombrage_perimees : %s %s non lu', 'variante' if variante else 'calepinage',
                           porteur.pk, exc_info=True)
            ligne = {'societe': porteur.company_id, 'calepinage': porteur.calepinage_id if variante else porteur.pk,
                     'variante': porteur.pk if variante else '', 'simulation': 'non lu : %s' % motif_d_erreur(exc)}
        if len(garde.refusees) > avant and ligne is not None:  # une écriture avalée est DITE
            refus = MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:])
            ligne['simulation'] = '; '.join(m for m in (ligne.get('simulation'), refus) if m)
        return ligne
