"""Lot 69 (décisions du fondateur du 21/12/2026) — LECTURE SEULE : les devis dont un chiffre de
production changerait, à montrer AVANT toute construction. Une ligne CSV par devis touché :

    devis,reference,statut,date_envoi,cas,option,valeur_actuelle_kwh,valeur_future_kwh,
    ecart_kwh,ecart_pct,effet_economies,motif

(A) « Deux productions vues par le client (pertes de la société incomplètes) : on garde celle du
rapport d'étude partout, le devis la reprend. »

* aujourd'hui : la production que le devis a retenue, LUE (``ventes.selectors_calepinage.
  conception_retenue_du_devis_id`` : étude horaire rangée, à défaut la figure recalée), celle que
  l'étape Résultats cite et que ``services/ecart_devis.py`` compare ;
* décision : le P50 que le rapport d'étude imprime (``production.total.p50_kwh`` du résultat servi,
  ``services/rapport/production.py::_bloc_totaux``), lu par ``selectors_devis.productible_pose_servi``
  (le même ``resultat_servi`` que ``GET resultat/``) ;
* listé quand ce résultat est incomplet (``complete`` faux : le contrat est dit périmé et la base de
  la pose est refusée au devis, ``ventes/horaire/productible_pose.py::base_depuis_servi``) et que
  les deux chiffres diffèrent au kWh près (la règle du rapport, ``rapport/production._meme_chiffre``).

(B) « Option avec batterie : un seul calcul, la simulation que lit le calepinage ; le moteur du devis
ne simule plus de son côté. »

* aujourd'hui : la production du devis, dont le moteur simule la pose avec l'onduleur de l'option
  « avec » d'abord (``ventes/conception/moteur.py::_materiel_des_lignes``, lu sur les lignes du devis
  par ``ventes.selectors.devis_et_onduleur_du_moteur``) ;
* décision : le P50 de la simulation que lit le calepinage (onduleur de ``electrique.resoudre_materiel``
  : désignation de l'étape Électrique, sinon l'option que porte le devis). Vide, motif dit, quand
  cette simulation n'est pas à jour : la lancer écrirait ;
* listé quand le devis a une option « avec » et que les deux onduleurs diffèrent.

Rien n'est écrit : toute requête d'écriture est REFUSÉE pendant la lecture et le devis concerné est
listé avec ce motif ; aucune tâche n'est lancée, aucun rendu n'est rangé. Aucun nom de client dans
la sortie. Un devis en erreur est listé avec son motif, la commande continue.
``effet_economies`` reste vide : aucune fonction ne recalcule les économies pour une autre production
sans refaire l'étude horaire du devis (un rendu).

    python manage.py lister_devis_deux_productions --company-id <id> > devis_touches.csv
"""
from __future__ import annotations

import csv
import logging
from numbers import Real

from django.apps import apps as registre
from django.core.management.base import BaseCommand
from django.db import connection
from django.utils.timezone import localtime

logger = logging.getLogger(__name__)

COLONNES = ('devis', 'reference', 'statut', 'date_envoi', 'cas', 'option', 'valeur_actuelle_kwh',
            'valeur_future_kwh', 'ecart_kwh', 'ecart_pct', 'effet_economies', 'motif')
_ECRITURES = ('INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'COPY')
MOTIF_ECRITURE_REFUSEE = 'écriture en base refusée pendant la lecture (%s)'
MOTIF_B_NON_SIMULE = ("simulation de la pose à refaire avec l'onduleur que lit le calepinage, non lancée "
                      '(lecture seule)')


class EcritureRefusee(Exception):
    """Une requête d'écriture tentée pendant la lecture."""


class _GardeLectureSeule:
    """``connection.execute_wrapper`` : refuse toute requête d'écriture et la retient."""

    def __init__(self):
        self.refusees = []

    def __call__(self, execute, sql, params, many, context):
        texte = sql.decode() if isinstance(sql, bytes) else str(sql)
        mots = texte.split(None, 1)
        if mots and mots[0].upper() in _ECRITURES:
            self.refusees.append(' '.join(texte.split()[:3]))
            raise EcritureRefusee(MOTIF_ECRITURE_REFUSEE % ' '.join(texte.split()[:3]))
        return execute(sql, params, many, context)


def _kwh(valeur):
    return float(valeur) if isinstance(valeur, Real) and not isinstance(valeur, bool) else None


def _cellule(valeur):
    return '' if valeur is None else valeur


def _ligne(entete, cas, actuelle, future, motif=''):
    ecart_kwh = ecart_pct = None
    if actuelle is not None and future is not None:
        ecart_kwh = round(future - actuelle, 1) + 0.0
        ecart_pct = round((future - actuelle) / actuelle * 100.0, 1) + 0.0 if actuelle else None
    return dict(entete, cas=cas, valeur_actuelle_kwh=_cellule(actuelle), valeur_future_kwh=_cellule(future),
                ecart_kwh=_cellule(ecart_kwh), ecart_pct=_cellule(ecart_pct), effet_economies='', motif=motif)


def _onduleur_lu_par_le_calepinage(calepinage):
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.electrique import entree_stockee, resoudre_materiel

    with lecture_de_liste():  # la conception rangée telle quelle : ni péremption, ni relance
        lu = resoudre_materiel(calepinage.company, entree_stockee(calepinage), calepinage=calepinage)
    return (lu.get('produits') or {}).get('onduleur')


def lignes_du_devis(devis_id, calepinage):
    """Les lignes (A, B) du devis ``devis_id`` porté par ``calepinage`` ; ``[]`` s'il n'est pas touché."""
    from apps.calepinage.selectors_devis import productible_pose_servi
    from apps.calepinage.services.rapport.production import _meme_chiffre
    from apps.ventes.coherence.registre import TOLERANCES
    from apps.ventes.selectors import devis_et_onduleur_du_moteur
    from apps.ventes.selectors_calepinage import conception_retenue_du_devis_id

    company = calepinage.company
    devis = devis_et_onduleur_du_moteur(devis_id, company)
    if devis is None:
        return [_ligne({'devis': devis_id}, 'erreur', None, None, 'devis introuvable dans la société')]
    retenue = conception_retenue_du_devis_id(devis_id, company) or {}
    entete = {'devis': devis['devis'], 'reference': devis['reference'], 'statut': devis['statut'],
              'date_envoi': localtime(devis['date_envoi']).date().isoformat() if devis['date_envoi'] else '',
              'option': retenue.get('option') or ''}
    actuelle = _kwh(retenue.get('production_annuelle_kwh'))
    servi = productible_pose_servi(devis_id, company,
                                   tolerance_kwc_ratio=TOLERANCES['kwc_calepinage_ratio']) or {}
    p50 = _kwh(servi.get('p50_kwh'))
    lignes = []
    if servi.get('complete') is False and p50 is not None and not _meme_chiffre(actuelle, p50):
        motif = ((servi.get('motif') or '') if actuelle is not None
                 else 'le devis ne porte aucune production lisible')
        lignes.append(_ligne(entete, 'A', actuelle, p50, motif))
    if retenue.get('deux_options') or retenue.get('option') == 'avec':
        du_moteur, du_calepinage = devis['onduleur_du_moteur'], _onduleur_lu_par_le_calepinage(calepinage)
        if str(du_moteur or '') != str(du_calepinage or ''):
            a_jour = servi and not servi.get('perime') and p50 is not None
            motif = 'onduleur du moteur %s, onduleur lu par le calepinage %s' % (du_moteur, du_calepinage)
            if not a_jour:
                motif = '%s ; %s' % (motif, servi.get('motif') or MOTIF_B_NON_SIMULE)
            lignes.append(_ligne(entete, 'B', actuelle, p50 if a_jour else None, motif))
    return lignes


class Command(BaseCommand):
    help = ('Lot 69 — liste en CSV (lecture seule) les devis dont la production changerait avec les '
            'décisions A et B du 21/12/2026.')

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        Calepinage = registre.get_model('calepinage', 'Calepinage')
        from apps.calepinage.selectors_devis import devis_ids_du_calepinage

        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n')
        sortie.writeheader()
        garde, vus = _GardeLectureSeule(), set()
        qs = (Calepinage.objects.filter(company_id=options['company_id'])
              .select_related('company').order_by('pk'))
        with connection.execute_wrapper(garde):
            for calepinage in qs.iterator(chunk_size=200):
                for devis_id in devis_ids_du_calepinage(calepinage):
                    if devis_id in vus:
                        continue
                    vus.add(devis_id)
                    avant = len(garde.refusees)
                    try:
                        lignes = lignes_du_devis(devis_id, calepinage)
                    except Exception as exc:  # noqa: BLE001 — un devis en erreur est listé, la liste continue
                        # Lot 69 — l'erreur est aussi journalisée (trace complète), jamais seulement réduite au CSV.
                        logger.warning('lister_devis_deux_productions : devis %s non lu', devis_id, exc_info=True)
                        lignes = [_ligne({'devis': devis_id}, 'erreur', None, None,
                                         '%s : %s' % (type(exc).__name__, exc))]
                    if len(garde.refusees) > avant:  # une écriture avalée par un chemin est DITE
                        refus = MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:])
                        lignes = [dict(li, motif='; '.join(m for m in (li['motif'], refus) if m))
                                  for li in lignes] or [_ligne({'devis': devis_id}, 'erreur', None, None, refus)]
                    for ligne in lignes:
                        sortie.writerow(ligne)
