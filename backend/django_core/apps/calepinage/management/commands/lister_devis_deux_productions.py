"""Lot 69 (décisions du fondateur du 21/12/2026) — LECTURE SEULE : les devis dont un chiffre de
production changerait, à montrer AVANT toute construction. Une ligne CSV par devis touché :

    devis,reference,statut,date_envoi,cas,option,valeur_actuelle_kwh,valeur_future_kwh,
    ecart_kwh,ecart_pct,effet_economies,motif,kwc_actuel,kwc_juste,ecart_prix_ttc,change_au_rendu

(A) « Deux productions vues par le client (pertes de la société incomplètes) : on garde celle du
rapport d'étude partout, le devis la reprend. »

* aujourd'hui : la production que le devis a retenue, LUE (``ventes.selectors_calepinage.
  conception_retenue_du_devis_id`` : étude horaire rangée, à défaut la figure recalée), celle que
  l'étape Résultats cite et que ``services/ecart_devis.py`` compare ;
* décision : le P50 que le rapport d'étude imprime (``production.total.p50_kwh`` du résultat servi,
  ``services/rapport/production.py::_bloc_totaux``), lu par ``selectors_devis.productible_pose_servi``
  (sous ``productible_seul`` et ``lecture_de_liste`` : les mêmes valeurs que le ``resultat_servi`` de
  ``GET resultat/``, sans relance) ;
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

(C) Câbles d'un devis resynchronisé depuis un calepinage à plusieurs surfaces (toit + sol) : la
resynchronisation (``ventes/domain/resynchronisation.py``, lecture du kWc) dimensionne les câbles DC
et de terre sur le kWc du TOIT seul (``result.kwc`` racine, sinon le kWc des pans), quand la création
du devis lit le kWc INSTALLÉ (``geometrie.lire_layout`` : pans + surfaces au sol pavées).

* ``kwc_actuel`` : ce que la resynchronisation lit (``result.kwc`` racine du document du devis, sinon
  le kWc des pans seuls) ;
* ``kwc_juste`` : le kWc installé lu par ``ventes.selectors_calepinage.kwc_lu_du_layout`` (vide, motif
  dit, quand une surface pavée n'a pas de puissance module : aucun kWc inventé) ;
* ``ecart_prix_ttc`` reste VIDE, motif dit : aucune fonction existante ne chiffre ce devis corrigé
  sans écrire (``ventes.services.apercu_de_resynchronisation`` joue la synchro en base puis l'annule,
  et ne recalcule les câbles que si le nombre de panneaux change) ;
* listé quand les deux kWc diffèrent après arrondi à 0,001 kWc (``DECIMALES_KWC_CAS_C``), sous l'un de trois
  motifs : surfaces de pose hors toit portant des modules, ou pans « existant » que la racine comptait
  (l'écart dépasse la moitié de leur puissance) (``MOTIF_C``) ; sinon la racine ``result.kwc`` ne vaut pas
  nombre × puissance de la fiche des modules posés (``MOTIF_C_RACINE``) ; sinon, sans racine, c'est le kWc
  écrit sur les pans qui ne le vaut pas ou qui manque (``MOTIF_C_PANS``).

Rien n'est écrit : toute requête d'écriture est REFUSÉE pendant la lecture et le devis concerné est
listé avec ce motif ; aucune tâche n'est lancée, aucun rendu n'est rangé. Aucun nom de client dans
la sortie. Un devis en erreur est listé avec son motif, la commande continue.
``effet_economies`` reste vide : aucune fonction ne recalcule les économies pour une autre production
sans refaire l'étude horaire du devis (un rendu).

Sur une base de production : PVGIS n'est lu que de ses caches, jamais appelé (une température absente des
caches le reste : la liste compare des chiffres rangés) et le cache n'est pas écrit.

ACAL2147 (D-ACAL-310 construite le 21/12/2026, double contrôle) — ``change_au_rendu`` dit, pour chaque
ligne du cas A, si le devis imprimera la production du rapport à son prochain rendu : « oui » pour un
brouillon que le résolveur sert désormais (``ventes.selectors_calepinage.production_annoncee_du_devis``,
le même ``diagnostic_base_de_production`` que le PDF), « non : … » avec la raison sinon (devis sorti du
brouillon : base rangée, rendu figé ; signé ; garde du kWc ou des lignes). En fin de sortie (sur la
sortie d'erreur, le CSV reste propre) : le total des lignes par cas, le nombre de devis qui changent au
rendu et le plus grand écart en %.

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

from core.calepinage.pans_poses import lire_pans

logger = logging.getLogger(__name__)

COLONNES = ('devis', 'reference', 'statut', 'date_envoi', 'cas', 'option', 'valeur_actuelle_kwh',
            'valeur_future_kwh', 'ecart_kwh', 'ecart_pct', 'effet_economies', 'motif',
            'kwc_actuel', 'kwc_juste', 'ecart_prix_ttc', 'change_au_rendu')
_ECRITURES = ('INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'COPY')
#: Cas C : les deux kWc sont comparés arrondis à ces décimales (0,001 kWc) ; un écart plus petit n'est pas listé.
DECIMALES_KWC_CAS_C = 3
MOTIF_ECRITURE_REFUSEE = 'écriture en base refusée pendant la lecture (%s)'
MOTIF_B_NON_SIMULE = ("simulation de la pose à refaire avec l'onduleur que lit le calepinage, non lancée "
                      '(lecture seule)')
MOTIF_C = ("câbles DC et de terre dimensionnés à la resynchronisation sur le kWc du toit seul (surfaces "
           "au sol non comptées, ou modules des pans existants comptés) ; l'onduleur proposé et le complément "
           "de kit lisent aussi ce kWc ; un devis créé depuis le calepinage et jamais resynchronisé a déjà "
           "les bonnes lignes")
MOTIF_C_RACINE = ("puissance écrite à la racine du document différente de la puissance des modules posés "
                  "(nombre × puissance de la fiche), sans qu'une surface au sol ou un pan existant l'explique : "
                  "document à rafraîchir ; une resynchronisation antérieure a pu dimensionner les câbles sur "
                  "la racine")
MOTIF_C_PANS = ("aucune puissance écrite à la racine du document : la puissance écrite sur les pans est absente "
                "ou différente de celle des modules posés (nombre × puissance de la fiche) : document à rafraîchir ; "
                "une resynchronisation antérieure a pu dimensionner les câbles sur la puissance écrite")
MOTIF_C_SANS_PRIX = ("écart de prix TTC non calculé : aucune fonction ne chiffre le devis corrigé sans "
                     "écrire en base")
MOTIF_C_KWC_INCONNU = "kWc installé inconnu : une surface au sol pavée n'a pas de puissance module"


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


def change_au_rendu(statut, annonce):
    """ACAL2147 — « oui » quand le prochain rendu du devis imprime la production du rapport d'étude
    (brouillon servi par le résolveur), sinon « non : » et la raison. ``annonce`` : le rendu de
    ``ventes.selectors_calepinage.production_annoncee_du_devis`` (``None`` : devis introuvable). Pure."""
    if not isinstance(annonce, dict):
        return 'non : devis introuvable dans la société'
    if annonce.get('signe'):
        return 'non : devis signé, rendu figé'
    if statut != 'brouillon':
        return 'non : devis %s, production rangée gardée (rendu figé)' % (statut or 'sans statut')
    if annonce.get('servie'):
        return 'oui'
    return 'non : %s' % (annonce.get('motif') or 'production du rapport non servie')


def _pct(valeur):
    try:
        return float(valeur)
    except (TypeError, ValueError):
        return None


def motif_d_erreur(exc):
    """Le type de l'erreur et sa première ligne utile (la première non vide du message ; sans message, l'endroit
    du dernier appel de la trace), sur une seule ligne et bornée : jamais la trace entière dans une cellule CSV."""
    premiere = next((ligne.strip() for ligne in str(exc).splitlines() if ligne.strip()), '')
    if not premiere and exc.__traceback__ is not None:
        trace = exc.__traceback__
        while trace.tb_next is not None:
            trace = trace.tb_next
        premiere = 'à %s:%s' % (trace.tb_frame.f_code.co_filename.replace('\\', '/').rsplit('/', 1)[-1],
                                trace.tb_lineno)
    premiere = premiere if len(premiere) <= 200 else premiere[:199] + '…'
    return '%s : %s' % (type(exc).__name__, premiere) if premiere else type(exc).__name__


def resume(lignes):
    """ACAL2147 — les lignes de fin de sortie : total par cas, devis qui changent au rendu, plus grand
    écart en % (en valeur absolue). Pure : lit les lignes déjà écrites."""
    # Lot 69 — un devis en erreur (cas « erreur ») est compté À PART : la liste est alors incomplète.
    non_lus = sorted({str(li.get('devis')) for li in lignes if li.get('cas') == 'erreur'})
    lignes = [li for li in lignes if li.get('cas') != 'erreur']
    par_cas = {}
    for ligne in lignes:
        par_cas[ligne.get('cas') or '?'] = par_cas.get(ligne.get('cas') or '?', 0) + 1
    changent = sorted({str(li.get('devis')) for li in lignes if li.get('change_au_rendu') == 'oui'})
    ecarts = [(abs(_pct(li.get('ecart_pct'))), li) for li in lignes if _pct(li.get('ecart_pct')) is not None]
    detail = ', '.join('%s : %d' % (cas, n) for cas, n in sorted(par_cas.items())) or 'aucune'
    sortie = ['total : %d ligne(s) (%s)' % (len(lignes), detail),
              'devis dont la production change au prochain rendu : %d%s' % (
                  len(changent), (' (%s)' % ', '.join(changent)) if changent else '')]
    if non_lus:
        sortie.insert(0, '%d devis non lus (%s) : la liste est incomplète' % (len(non_lus), ', '.join(non_lus)))
    if ecarts:
        _abs, li = max(ecarts, key=lambda paire: paire[0])
        sortie.append('plus grand écart : %s %% (devis %s, %s, cas %s, %s -> %s kWh)' % (
            li['ecart_pct'], li.get('devis'), li.get('reference') or 'sans référence', li.get('cas'),
            li.get('valeur_actuelle_kwh'), li.get('valeur_future_kwh')))
    else:
        sortie.append('plus grand écart : aucun écart chiffré')
    return sortie


def _onduleur_lu_par_le_calepinage(calepinage):
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.electrique import entree_stockee, resoudre_materiel

    with lecture_de_liste():  # la conception rangée telle quelle : ni péremption, ni relance
        lu = resoudre_materiel(calepinage.company, entree_stockee(calepinage), calepinage=calepinage)
    return (lu.get('produits') or {}).get('onduleur')


def _kwc(valeur):
    lisible = isinstance(valeur, (Real, str)) and str(valeur).strip()
    return round(float(valeur), DECIMALES_KWC_CAS_C) + 0.0 if lisible else None


def _surfaces_ou_pans_existants(layout, actuel, juste):
    """Une surface de pose qui porte des modules, ou des pans « existants » que la racine ``result.kwc``
    comptait : l'écart ``actuel`` - ``juste`` dépasse la moitié de leur puissance. Pure."""
    pans = lire_pans(layout)
    if any(p['kind'] != 'toit' and p['modules'] > 0 for p in pans):
        return True
    existants = sum(p['kwc'] or 0 for p in pans if p.get('existant') and p['modules'] > 0)
    racine = (layout.get('result') or {}).get('kwc')
    return bool(racine and existants and actuel and actuel - (juste or 0) > existants / 2)


def ligne_c(entete, layout):
    """(C) La ligne du devis dont le kWc que lisait la resynchronisation (``result`` racine, sinon le kWc
    des pans) diffère du kWc des panneaux VENDUS qu'elle lit aujourd'hui (lot 69, critique point 7) ;
    ``None`` sinon. Le motif dit la cause : surfaces au sol, ou pans « existant » comptés par la racine ; sinon
    la racine du document, ou sans elle les pans, portent un autre chiffre que les modules posés.
    Pure : aucune requête."""
    from apps.calepinage.selectors_devis import kwc_de_la_resynchro

    if not isinstance(layout, dict):
        return None
    lu = kwc_de_la_resynchro(layout)  # illisible : levé, la commande liste le devis avec son motif
    actuel, juste = _kwc(lu['avant']) or None, _kwc(lu['vendu']) or None
    if actuel == juste:
        return None
    if _surfaces_ou_pans_existants(layout, actuel, juste):
        cause = MOTIF_C
    else:
        cause = MOTIF_C_RACINE if (layout.get('result') or {}).get('kwc') else MOTIF_C_PANS
    motif = '; '.join(m for m in (cause, MOTIF_C_SANS_PRIX, '' if juste else MOTIF_C_KWC_INCONNU) if m)
    return dict(entete, cas='C', valeur_actuelle_kwh='', valeur_future_kwh='', ecart_kwh='', ecart_pct='',
                effet_economies='', kwc_actuel=_cellule(actuel), kwc_juste=_cellule(juste), ecart_prix_ttc='',
                motif=motif)


def lignes_du_devis(devis_id, calepinage):
    """Les lignes (A, B, C) du devis ``devis_id`` porté par ``calepinage`` ; ``[]`` s'il n'est pas touché.

    Lot 69 (ombrage-envoi, R1) — lues sous ``selectors_devis.productible_seul`` : le productible servi (et celui que
    relit la production annoncée) vient de ``production_servie_seule``, mêmes valeurs que ``resultat_servi`` mais sans
    l'état de la simulation automatique, qui peut ranger un jeton en cache et mettre une relance du lead en file —
    rien que la garde SQL ne voit.

    Lot 69 (ecretage-fige, point 3) — et sous ``devis_retenu.lecture_de_liste`` : hors des lectures croisées que
    coupe ``productible_seul``, le productible relit encore le matériel de la conception (``electrique.
    resoudre_materiel`` → ``equipements.materiel_de_la_conception`` → ``devis_retenu.conception_du_calepinage``),
    dont la porte met le premier calcul du lead en file. En liste : la version rangée telle quelle, sans relance."""
    from apps.calepinage.selectors_devis import productible_seul
    from apps.calepinage.services.devis_retenu import lecture_de_liste
    from apps.calepinage.services.temperatures_tmy import temperatures_sans_reseau
    from apps.parametres.pvgis_profils import sans_reseau

    # Lecture de production : PVGIS n'est lu que de ses caches (les deux clients), sans appel ni écriture. Les
    # températures de repli n'entrent ni dans le P50 rangé ni dans son empreinte : la liste n'en dépend pas.
    with productible_seul(), lecture_de_liste(), temperatures_sans_reseau(sans_ecriture=True), sans_reseau():
        return _lignes_du_devis(devis_id, calepinage)


def _lignes_du_devis(devis_id, calepinage):
    # Lot 69 (critique, point 4) — aucune lecture directe de ``apps.ventes`` : la porte du calepinage.
    from apps.calepinage.selectors_devis import (
        conception_retenue_du_devis_id, devis_et_onduleur_du_moteur, devis_lu_par_pk, production_annoncee_du_devis,
        productible_pose_servi,
        tolerance_kwc_calepinage,
    )
    from apps.calepinage.services.rapport.production import _meme_chiffre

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
                                   tolerance_kwc_ratio=tolerance_kwc_calepinage()) or {}
    p50 = _kwh(servi.get('p50_kwh'))
    lignes = []
    if servi.get('complete') is False and p50 is not None and not _meme_chiffre(actuelle, p50):
        motif = ((servi.get('motif') or '') if actuelle is not None
                 else 'le devis ne porte aucune production lisible')
        ligne_a = _ligne(entete, 'A', actuelle, p50, motif)
        ligne_a['change_au_rendu'] = change_au_rendu(devis['statut'], production_annoncee_du_devis(devis_id, company))
        lignes.append(ligne_a)
    if retenue.get('deux_options') or retenue.get('option') == 'avec':
        du_moteur, du_calepinage = devis['onduleur_du_moteur'], _onduleur_lu_par_le_calepinage(calepinage)
        if str(du_moteur or '') != str(du_calepinage or ''):
            a_jour = servi and not servi.get('perime') and p50 is not None
            motif = 'onduleur du moteur %s, onduleur lu par le calepinage %s' % (du_moteur, du_calepinage)
            if not a_jour:
                motif = '%s ; %s' % (motif, servi.get('motif') or MOTIF_B_NON_SIMULE)
            lignes.append(_ligne(entete, 'B', actuelle, p50 if a_jour else None, motif))
    lu = devis_lu_par_pk(devis_id)
    if lu is not None and lu.company_id == company.pk:
        c = ligne_c(entete, lu.roof_layout)
        if c is not None:
            lignes.append(c)
    return lignes


class Command(BaseCommand):
    help = ('Lot 69 — liste en CSV (lecture seule) les devis dont la production changerait avec les '
            'décisions A et B du 21/12/2026, et (C) ceux dont le kWc que lisait la resynchronisation (câbles) '
            'diffère du kWc des panneaux vendus. N\'écrit ni en base ni dans le cache, ne met aucune tâche en file, '
            'n\'appelle pas PVGIS.')

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        Calepinage = registre.get_model('calepinage', 'Calepinage')
        from apps.calepinage.selectors_devis import devis_ids_du_calepinage

        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n')
        sortie.writeheader()
        garde, vus, ecrites = _GardeLectureSeule(), set(), []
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
                                         motif_d_erreur(exc))]
                    if len(garde.refusees) > avant:  # une écriture avalée par un chemin est DITE
                        refus = MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:])
                        lignes = [dict(li, motif='; '.join(m for m in (li['motif'], refus) if m))
                                  for li in lignes] or [_ligne({'devis': devis_id}, 'erreur', None, None, refus)]
                    for ligne in lignes:
                        sortie.writerow(ligne)
                        ecrites.append(ligne)
        for texte in resume(ecrites):  # ACAL2147 — le double contrôle, hors du CSV
            self.stderr.write(texte)
