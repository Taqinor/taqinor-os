"""ACAL53 — plusieurs pans : météo AVANT les chaînes, phase ONDULEUR sur la
SOMME, cascade et PR de la somme.

Constats C-ACAL-077 / C-ACAL-078. Avant : ``contexte['meteo']`` n'était posé
qu'APRÈS la boucle des pans — chaque chaîne de pan tournait sans
``meteo.heure`` (IAM, horizon, inter-rangées, accès module omis en silence) ;
chaque pan passait SEUL dans l'onduleur de tout le site (écrêtage, η(P) et
fenêtre MPPT jugés sur la puissance d'un pan) ; la cascade publiée était
celle du pan le plus puissant et le PR celui de sa série au kWc total.

Désormais (``services/simulation.py::_chaine_par_phases``) : phase PAN pan
par pan, phase ONDULEUR sur la somme DC des pans rattachés, phase SITE ;
cascade, PR et écart PVcalc décrivent la SOMME. Un toit à UN pan est
strictement inchangé.

Chaîne RÉELLE (``simuler_calepinage``), météo REJOUÉE par un client double
qui répond une série DISTINCTE par orientation demandée — aucun mock de la
chaîne. Le golden est régénéré UNIQUEMENT à la main :

    python -m apps.calepinage.tests.test_acal_multi_pans --write

Run :
    python manage.py test apps.calepinage.tests.test_acal_multi_pans -v2
"""
from __future__ import annotations

import ast
import contextlib
import copy
import csv
import io
import json
import pathlib
import sys
from unittest import mock

if __name__ == '__main__':  # pragma: no cover — chemin « --write » seulement
    import os

    os.environ.setdefault('DJANGO_SETTINGS_MODULE',
                          'erp_agentique.settings.dev')
    import django

    django.setup()

from django.core.management import call_command
from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage
from apps.calepinage.services import chaine_pertes, simulation
from apps.calepinage.services.chaine_pertes import (
    ChaineInvalide, ETAPES_PAN, appliquer_chaine,
)
from apps.calepinage.services.chaines import affectation, normaliser_affectation_imposee
from apps.calepinage.services.production import avec_noms_distincts
from apps.calepinage.services.simulation import (
    MOTIF_ECRETAGE_SANS_AFFECTATION, simuler_calepinage,
)
from apps.calepinage.services.validation import ecart_vs_pvcalc
from apps.calepinage.tests.test_calx5_simulation import (
    MATERIEL, REGLAGES, _Calepinage, _reponse_meteo,
)
from apps.ventes.models import Devis
from .acal_livrables_helpers import patch_materiel, sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_api_liste import BaseApiCalepinage

GOLDEN = (pathlib.Path(__file__).resolve().parent / 'golden_simulation'
          / 'multi_pans_est_ouest_un_onduleur.json')

REFERENCE_CAS = 'Cas figé ACAL53 — réglages de TEST, aucune valeur produit'

#: Des postes SAISIS et sourcés : la cascade du cas travaille vraiment.
POSTES = [
    {'poste': 'salissure', 'pct': 2.0, 'source': 'societe',
     'reference': REFERENCE_CAS},
    {'poste': 'mismatch', 'pct': 2.0, 'source': 'societe',
     'reference': REFERENCE_CAS},
    {'poste': 'onduleur', 'pct': 3.0, 'source': 'societe',
     'reference': REFERENCE_CAS},
    {'poste': 'indisponibilite', 'pct': 3.0, 'source': 'societe',
     'reference': REFERENCE_CAS},
]

#: σ SAISIS (modèle, biais météo) — ils doivent s'appliquer par pan.
REGLAGES_SIGMAS = copy.deepcopy(REGLAGES)
REGLAGES_SIGMAS['simulation'].update({
    'sigma_modele_pct': {'valeur': 3.0, 'source': 'societe',
                         'reference': REFERENCE_CAS},
    'sigma_biais_meteo_pct': {'valeur': 1.0, 'source': 'societe',
                              'reference': REFERENCE_CAS},
})


def _materiel(ac_kw):
    materiel = copy.deepcopy(MATERIEL)
    materiel['onduleur']['ac_kw'] = ac_kw
    return materiel


def _zone(rang, modules, azimut=180.0):
    return {'id': 'z%d' % rang, 'label': 'PAN-%d' % rang,
            'geometry': {'count': modules, 'azimuthDeg': azimut,
                         'tiltDeg': 15.0, 'family': 'surimposition'}}


def _layout(*zones):
    return {'version': 2, 'pin': {'lat': 33.5731, 'lng': -7.5898},
            'zones': list(zones)}


def _reponse(crete=700.0, decalage=0.0):
    """La réponse rejouée, crête ``crete`` W/m² décalée de ``decalage`` h."""
    reponse = _reponse_meteo()
    for point in reponse['points']:
        ecart = abs(point['heure'] - (13 + decalage))
        globale = max(0.0, crete - ecart * crete / 7.7)
        point.update(gi_w_m2=globale, gb_i_w_m2=globale * 0.8,
                     gd_i_w_m2=globale * 0.18, gr_i_w_m2=globale * 0.02)
    return reponse


class _ClientParOrientation:
    """Un client double qui répond une série PROPRE à chaque orientation :
    est (aspect −90) le matin, ouest (+90) l'après-midi, sud au midi."""

    def __init__(self, crete=700.0):
        self.crete = crete
        self.demandes = []

    def serie_irradiance(self, **parametres):
        self.demandes.append(parametres)
        aspect = parametres.get('aspect_deg') or 0.0
        decalage = -3.0 if aspect < -45 else (3.0 if aspect > 45 else 0.0)
        return _reponse(self.crete, decalage)


def _simuler(layout, *, materiel=None, reglages=None, crete=700.0,
             pertes=None):
    calepinage = _Calepinage(layout=copy.deepcopy(layout), pertes=pertes)
    rendu = simuler_calepinage(
        calepinage, client=_ClientParOrientation(crete),
        materiel=materiel or _materiel(30.0), reglages=reglages or REGLAGES,
        enregistrer=False)
    return rendu['blocs']


def _etape(cascade, nom):
    return next(etape for etape in cascade['etapes'] if etape['etape'] == nom)


class DeuxPansTest(SimpleTestCase):

    def test_deux_pans_identiques_egalent_un_pan(self):
        # Un onduleur large (aucun écrêtage) : seule la mécanique des pans
        # est jugée.
        mono = _simuler(_layout(_zone(1, 12)))
        deux = _simuler(_layout(_zone(1, 12), _zone(2, 12)))

        p50_mono = mono['production']['total']['p50_kwh']
        for ligne in deux['production']['par_pan']:
            self.assertAlmostEqual(ligne['p50_kwh'], p50_mono, delta=0.2)
        self.assertAlmostEqual(deux['production']['total']['p50_kwh'],
                               2 * p50_mono, delta=0.2)

    def test_chaque_chaine_de_pan_recoit_meteo_heure(self):
        vues = []
        reelle = chaine_pertes.appliquer_chaine

        def espion(serie, contexte=None, *args, **kwargs):
            if kwargs.get('phase') == 'pan':
                vues.append(copy.deepcopy((contexte or {}).get('meteo')))
            return reelle(serie, contexte, *args, **kwargs)

        with mock.patch.object(simulation, 'appliquer_chaine', espion):
            deux = _simuler(_layout(_zone(1, 12, 90.0), _zone(2, 12, 270.0)))
        self.assertEqual(len(vues), 2)
        for meteo in vues:
            self.assertIn('heure', meteo)
        # Les étapes de chaque pan ont le même état que la chaîne d'un pan
        # seul de même orientation (la météo y est donc bien arrivée).
        mono = _simuler(_layout(_zone(1, 12, 90.0)))
        cascade_mono = mono['ombrage']['par_pan'][0]['cascade']
        cascade_est = deux['ombrage']['par_pan'][0]['cascade']
        self.assertEqual(
            [(e['etape'], bool(e['motif_omission']))
             for e in cascade_est['etapes']],
            [(e['etape'], bool(e['motif_omission']))
             for e in cascade_mono['etapes']])

    def test_une_chaine_de_pan_sans_meteo_est_refusee(self):
        with self.assertRaises(ChaineInvalide) as refus:
            appliquer_chaine({'pas_minutes': 60, 'points': []}, {},
                             phase='pan')
        self.assertEqual(refus.exception.etape, 'meteo')

    def test_deux_pans_un_onduleur_ecretage_sur_la_somme(self):
        materiel = _materiel(3.0)
        unique = _simuler(_layout(_zone(1, 12)), materiel=materiel,
                          crete=1000.0)
        deux = _simuler(_layout(_zone(1, 6), _zone(2, 6)), materiel=materiel,
                        crete=1000.0)

        ecretage = _etape(deux['cascade'], 'ecretage')
        self.assertFalse(ecretage['motif_omission'])
        self.assertGreater(ecretage['perte_kwh'], 0.0)
        p50_unique = unique['production']['total']['p50_kwh']
        self.assertAlmostEqual(deux['production']['total']['p50_kwh'],
                               p50_unique, delta=p50_unique * 0.001)

    def test_sans_table_d_affectation_l_ecretage_est_omis_motive(self):
        with mock.patch(
                'apps.calepinage.services.agregation_electrique.'
                'affectation_du_calepinage',
                return_value={'affectation': (), 'motif': 'aucune table',
                              'avertissements': ()}):
            deux = _simuler(_layout(_zone(1, 6), _zone(2, 6)),
                            materiel=_materiel(3.0), crete=1000.0)
        ecretage = _etape(deux['cascade'], 'ecretage')
        self.assertEqual(ecretage['motif_omission'],
                         MOTIF_ECRETAGE_SANS_AFFECTATION)
        self.assertIsNone(ecretage['perte_pct'])

    def test_cascade_publiee_decrit_la_somme(self):
        deux = _simuler(_layout(_zone(1, 10, 90.0), _zone(2, 6, 270.0)),
                        pertes=POSTES)
        cascade = deux['cascade']
        par_pan = [ligne['cascade'] for ligne in deux['ombrage']['par_pan']]

        self.assertEqual(cascade['ordre'],
                         list(chaine_pertes.ORDRE_ETAPES))
        for nom in ETAPES_PAN:
            somme = sum(_etape(c, nom)['kwh_avant'] for c in par_pan)
            self.assertAlmostEqual(_etape(cascade, nom)['kwh_avant'], somme,
                                   delta=0.01, msg=nom)
        salissure = _etape(cascade, 'salissure')
        self.assertFalse(salissure['motif_omission'])
        self.assertAlmostEqual(salissure['perte_pct'], 2.0, delta=0.01)
        self.assertEqual(deux['production']['total']['total_loss_pct'],
                         cascade['total_pct'])
        for ligne in deux['ombrage']['par_pan']:
            self.assertIn('perte_ombrage_pct', ligne)
            self.assertIsInstance(ligne['cascade']['etapes'], list)
        self.assertNotIn(
            'cascade et la série horaire publiées sont celles du pan',
            ' '.join(deux.get('avertissements') or []))

    def test_pr_et_ecart_sur_la_somme(self):
        deux = _simuler(_layout(_zone(1, 10, 90.0), _zone(2, 6, 270.0)),
                        pertes=POSTES)
        self.assertEqual(deux['performance']['pr'],
                         deux['production']['total']['performance_ratio'])

        # L'écart PVcalc lit la sortie du SITE fournie, sans rejouer un pan.
        sortie = {'pas_minutes': 60, 'colonne_energie': 'p_ac_kw',
                  'points': [{'annee': 2020, 'mois': 1, 'jour': 1,
                              'heure': 12, 'p_ac_kw': 2.0}]}
        perte = sum(poste['pct'] for poste in POSTES)
        reponse = {'inputs': {'pv_module': {'peak_power': 5.0,
                                            'system_loss': perte}},
                   'outputs': {'monthly': {'fixed': [
                       {'month': 1, 'E_m': 2.0}]}}}
        bloc = ecart_vs_pvcalc({'points': []}, {}, reponse, kwc=5.0,
                               sortie=sortie,
                               cascade={'total_pct': perte, 'etapes': []})
        self.assertEqual(bloc['total_chaine_locale_kwh'], 2.0)

    def test_par_pan_p90_avec_sigmas_saisis(self):
        # ACAL49 : le socle physique saisi (sinon P90 masqué, borne haute).
        socle = [dict(POSTES[0], poste=nom, pct=1.0) for nom in (
            'salissure', 'mismatch', 'lid', 'ohmique_dc', 'ohmique_ac',
            'qualite_module', 'indisponibilite')]
        # D-ACAL-316 : sans Uc ni NOCT, le résultat est incomplet (P90 masqué).
        materiel = _materiel(30.0)
        materiel['module']['noct_c'] = 45.0
        deux = _simuler(_layout(_zone(1, 10, 90.0), _zone(2, 6, 270.0)), materiel=materiel,
                        reglages=REGLAGES_SIGMAS, pertes=socle)
        for ligne in deux['production']['par_pan']:
            self.assertIsNotNone(ligne['p90_kwh'], ligne['pan'])
            self.assertLess(ligne['p90_kwh'], ligne['p50_kwh'])

    def test_deux_pans_de_meme_nom_gardent_chacun_leur_production(self):
        """Lot 93, F1 — la série d'un pan est rangée sous son nom : à nom égal, le second écrasait le premier."""
        zones = [_zone(1, 10), _zone(2, 4, 90.0)]
        attendu = _simuler(_layout(*zones))['production']
        document = _layout(zones[0], dict(zones[1], label=zones[0]['label']))
        avant = copy.deepcopy(document)
        rendu = _simuler(document)['production']
        self.assertEqual(rendu['total'], attendu['total'])
        self.assertEqual([p['p50_kwh'] for p in rendu['par_pan']], [p['p50_kwh'] for p in attendu['par_pan']])
        self.assertEqual(document, avant)  # le document du dossier n'est pas renommé

    def test_un_pan_reste_strictement_inchange(self):
        # Mono-pan : une seule passe, toute la chaîne d'affilée.
        appels = []
        reelle = chaine_pertes.appliquer_chaine

        def espion(serie, contexte=None, *args, **kwargs):
            appels.append(kwargs.get('phase'))
            return reelle(serie, contexte, *args, **kwargs)

        with mock.patch.object(simulation, 'appliquer_chaine', espion):
            _simuler(_layout(_zone(1, 12)), pertes=POSTES)
        self.assertEqual(appels, [None])


# ── le golden multi-pans dissymétrique ──────────────────────────────────

def _cas_golden():
    return _simuler(_layout(_zone(1, 10, 90.0), _zone(2, 6, 270.0)),
                    materiel=_materiel(3.0), crete=1000.0, pertes=POSTES,
                    reglages=REGLAGES_SIGMAS)


def _resume(blocs):
    total = blocs['production']['total']
    return {
        'total': {cle: total[cle] for cle in (
            'kwc', 'p50_kwh', 'p75_kwh', 'p90_kwh', 'performance_ratio',
            'specific_yield_kwh_kwc', 'total_loss_pct')},
        'par_pan': [{cle: ligne[cle] for cle in (
            'pan', 'kwc', 'p50_kwh', 'p75_kwh', 'p90_kwh')}
            for ligne in blocs['production']['par_pan']],
        'cascade': [{'etape': etape['etape'],
                     'omise': bool(etape['motif_omission']),
                     'kwh_avant': etape['kwh_avant'],
                     'kwh_apres': etape['kwh_apres'],
                     'perte_pct': etape['perte_pct']}
                    for etape in blocs['cascade']['etapes']],
        'ombrage_par_pan': [{'pan': ligne['pan'],
                             'perte_ombrage_pct': ligne['perte_ombrage_pct'],
                             'total_pct': ligne['cascade']['total_pct']}
                            for ligne in blocs['ombrage']['par_pan']],
    }


class PansDeMemeNomTest(BaseApiCalepinage):
    """Lot 93, F1 — ``compter_pans_meme_nom`` : le dossier dont deux pans portent le même nom, son devis, la production
    qu'il sert et celle du calcul corrigé ; lecture seule."""

    def _dossier(self, statut, *noms):
        zones = [_zone(1, 10), _zone(2, 4, 90.0)]
        for zone, nom in zip(zones, noms):
            zone['label'] = nom
        devis = Devis.objects.create(company=self.company, client=self.client_a, statut=statut,
                                     reference='DEV-202612-9%03d' % Devis.objects.count())
        return Calepinage.objects.create(company=self.company, client=self.client_a, devis=devis,
                                         roof_layout=_layout(*zones),
                                         resultat={'production': {'total': {'p50_kwh': 61.4}}})

    def test_la_commande_liste_sans_rien_ecrire_ni_mettre_en_file(self):
        touche = self._dossier('envoye', 'Zone 1', 'Zone 1')
        self._dossier('brouillon', 'Zone 1', 'Zone 2')
        attendue = _simuler(_layout(_zone(1, 10), _zone(2, 4, 90.0)))['production']['total']['p50_kwh']
        client = _ClientParOrientation()
        sortie, fin = io.StringIO(), io.StringIO()
        with patch_materiel(), mock.patch('apps.calepinage.services.simulation.ClientPvgis', return_value=client), \
                mock.patch('celery.app.task.Task.apply_async') as tache, self.captureOnCommitCallbacks() as en_file, \
                CaptureQueriesContext(connection) as requetes:
            call_command('compter_pans_meme_nom', company_id=self.company.pk, stdout=sortie, stderr=fin)
        tache.assert_not_called()
        self.assertEqual(en_file, [])
        self.assertEqual([q['sql'] for q in requetes.captured_queries
                          if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')], [])
        ligne, = csv.DictReader(io.StringIO(sortie.getvalue()))
        self.assertEqual([ligne[cle] for cle in ('calepinage', 'statut_devis', 'pans_meme_nom', 'panneaux_meme_nom',
                                                 'simulation', 'motif')],
                         [str(touche.pk), 'envoye', '2', '14', 'jamais', ''])
        self.assertEqual(float(ligne['production_servie_kwh']), 61.4)
        self.assertAlmostEqual(float(ligne['production_corrigee_kwh']), attendue, places=1)
        self.assertIn('2 document(s) lu(s), 1 touché(s) (envoye : 1) ; rien écrit', fin.getvalue())
        self.assertNotIn(self.client_a.nom, sortie.getvalue() + fin.getvalue())
        self.assertNotIn('Zone 1', sortie.getvalue())

    def test_un_lead_jamais_calcule_est_liste_sans_relancer_sa_conception(self):
        """Matériel du stock réel (aucune fiche) et conception jamais calculée : rien n'est écrit ni relancé, le
        dossier reste listé, avec sa raison quand il ne se simule pas."""
        from apps.crm.models import Lead
        from apps.parametres.models_tariff import TariffSettings

        TariffSettings.get(company=self.company)  # la ligne de réglages, déjà là pour toute société en service
        dossier = self._dossier('brouillon', 'Zone 1', 'Zone 1')
        lead = Lead.objects.create(company=self.company, nom='Essai F1', facture_hiver=900, ville='Casablanca')
        Calepinage.objects.filter(pk=dossier.pk).update(client=None, lead_id=lead.pk)
        sortie = io.StringIO()
        with mock.patch('apps.calepinage.services.simulation.ClientPvgis', return_value=_ClientParOrientation()), \
                mock.patch('celery.app.task.Task.apply_async') as tache, self.captureOnCommitCallbacks() as en_file, \
                mock.patch('apps.ventes.conception.receivers.mettre_en_file') as relance, \
                CaptureQueriesContext(connection) as requetes:
            call_command('compter_pans_meme_nom', company_id=self.company.pk, stdout=sortie, stderr=io.StringIO())
        tache.assert_not_called()
        relance.assert_not_called()
        self.assertEqual(en_file, [])
        self.assertEqual([q['sql'] for q in requetes.captured_queries
                          if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')], [])
        ligne, = csv.DictReader(io.StringIO(sortie.getvalue()))
        self.assertEqual(ligne['calepinage'], str(dossier.pk))
        self.assertNotIn('écriture en base refusée', ligne['motif'])
        self.assertTrue(ligne['production_corrigee_kwh'] or ligne['motif'], ligne)

    def test_les_noms_distincts_ne_touchent_ni_le_document_ni_un_nom_deja_pris(self):
        document = _layout(*[dict(_zone(rang, 1), label=nom) for rang, nom in
                             enumerate(('Zone 1', 'Zone 1', 'Zone 1 (2)'), start=1)])
        document['poseSurfaces'] = [{'id': 's1', 'label': 'Zone 1'}]
        avant = copy.deepcopy(document)
        rendu = avec_noms_distincts(document)
        self.assertEqual([e['label'] for e in rendu['zones'] + rendu['poseSurfaces']],
                         ['Zone 1', 'Zone 1 (3)', 'Zone 1 (2)', 'Zone 1 (4)'])
        self.assertEqual(document, avant)
        self.assertIs(avec_noms_distincts(rendu), rendu)


class GoldenMultiPansTest(SimpleTestCase):
    """Est 10 modules + ouest 6 modules sur UN onduleur de 3 kW : écrêtage
    sur la somme, cascade de la somme, pans dissymétriques."""

    def test_le_golden_est_reproduit(self):
        attendu = json.loads(GOLDEN.read_text(encoding='utf-8'))['attendu']
        obtenu = json.loads(json.dumps(_resume(_cas_golden())))
        self.assertEqual(obtenu, attendu)


def ecrire_le_golden():  # pragma: no cover — chemin « --write » seulement
    document = {
        '_provenance': {
            'tache': 'ACAL53',
            'produit_par': ('python -m apps.calepinage.tests.'
                            'test_acal_multi_pans --write'),
            'cas': ('Est 10 modules (aspect -90) + ouest 6 modules (aspect '
                    '+90), 710 Wc, onduleur 3 kW, crête 1000 W/m² rejouée, '
                    'postes salissure 2 / mismatch 2 / onduleur 3 / '
                    'indisponibilité 3 %, σ modèle 3 % et biais 1 %.'),
            'comment_regenerer': (
                'Relancer la commande À LA MAIN, lire le diff, dire dans le '
                'message de commit POURQUOI la cascade a bougé.'),
        },
        'attendu': _resume(_cas_golden()),
    }
    GOLDEN.write_text(json.dumps(document, ensure_ascii=False, indent=1)
                      + '\n', encoding='utf-8')
    return GOLDEN


if __name__ == '__main__':  # pragma: no cover — chemin « --write » seulement
    if '--write' not in sys.argv[1:]:
        raise SystemExit('--write est obligatoire : écrire écrase le golden.')
    print(ecrire_le_golden())


class ListeDesOptionsSousLaPoseTest(BaseApiCalepinage):
    """Lot 94, R5 — ``lister_devis_options_sous_la_pose`` : les brouillons dont une option a moins de panneaux que la
    pose de leur calepinage, ce que la mise à jour en ferait ; lecture seule."""

    def _dossier(self, *lignes, pose=23, **champs):
        """Un devis aux lignes de panneaux ``(variante, quantité, tapée)`` et le calepinage lié, posé à ``pose``."""
        devis = Devis.objects.create(**{'company': self.company, 'client': self.client_a, 'statut': 'brouillon',
                                        'reference': 'DEV-202612-8%03d' % Devis.objects.count(), **champs})
        for variante, quantite, tapee in lignes:
            devis.lignes.create(designation='Panneau Canadian Solar 715 Wc', variante=variante, quantite=quantite,
                                quantite_manuelle=tapee, prix_unitaire=1000)
        Calepinage.objects.create(company=self.company, client=self.client_a, devis=devis,
                                  roof_layout=_layout(_zone(1, pose)))
        return devis

    def _lister(self):
        sortie, fin = io.StringIO(), io.StringIO()
        with mock.patch('celery.app.task.Task.apply_async') as tache, self.captureOnCommitCallbacks() as en_file, \
                mock.patch('urllib.request.urlopen', side_effect=AssertionError('aucun appel réseau')), \
                CaptureQueriesContext(connection) as requetes:
            call_command('lister_devis_options_sous_la_pose', company_id=self.company.pk, stdout=sortie, stderr=fin)
        tache.assert_not_called()
        self.assertEqual(en_file, [])
        self.assertEqual([q['sql'] for q in requetes.captured_queries
                          if (q['sql'] or 'refusée').split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')], [])
        self.assertNotIn(self.client_a.nom, sortie.getvalue() + fin.getvalue())
        return list(csv.DictReader(io.StringIO(sortie.getvalue()))), fin.getvalue()

    def test_la_commande_liste_sans_rien_ecrire_ni_mettre_en_file(self):
        deux = self._dossier(('sans', 10, False), ('avec', 12, False))
        une_seule = self._dossier(('sans', 10, False), ('avec', 23, False))
        tapee = self._dossier(('', 10, True))
        suivra = self._dossier(('', 10, False))
        self._dossier(('sans', 23, False), ('avec', 23, False))  # à la pose
        self._dossier(('', 30, False))  # au-dessus : une autre question
        self._dossier(('', 10, False), statut='envoye')
        self._dossier(('', 10, False), is_active=False)
        self._dossier(('', 10, False), mode_installation='agricole')
        lignes, fin = self._lister()
        cles = ('deux_options', 'panneaux_sans', 'panneaux_avec', 'panneaux_poses', 'manque_sans', 'manque_avec',
                'quantite_saisie', 'mise_a_jour', 'motif')
        self.assertEqual({int(li['devis']): tuple(li[cle] for cle in cles) for li in lignes}, {
            deux.pk: ('oui', '10', '12', '23', '13', '11', 'non', 'refusée', ''),
            une_seule.pk: ('oui', '10', '23', '23', '13', '0', 'non', 'possible', ''),
            tapee.pk: ('non', '10', '10', '23', '13', '13', 'oui', 'refusée', ''),
            suivra.pk: ('non', '10', '10', '23', '13', '13', 'non', 'possible', '')})
        self.assertIn('7 brouillon(s) relié(s) lu(s), dont 1 de pompage non jugé(s) ; 4 avec une option sous la pose, '
                      'dont 2 que la mise à jour refuse ; 0 en erreur ; rien écrit', fin)

    def test_un_devis_en_erreur_ou_qui_ecrirait_est_dit_et_la_liste_continue(self):
        """La garde de lecture seule refuse l'écriture ; le devis suivant est lu quand même."""
        from apps.calepinage import selectors_devis

        casse, bon = self._dossier(('', 10, False)), self._dossier(('', 10, False))
        lire = selectors_devis.options_sous_la_pose

        def ecrit(devis):
            if devis.pk == casse.pk:
                with connection.cursor() as curseur:
                    curseur.execute("UPDATE ventes_devis SET note = 'essai' WHERE id = %s", [devis.pk])
            return lire(devis)

        with mock.patch.object(selectors_devis, 'options_sous_la_pose', side_effect=ecrit):
            lignes, fin = self._lister()
        self.assertEqual([int(li['devis']) for li in lignes], [casse.pk, bon.pk])
        self.assertIn('écriture en base refusée', lignes[0]['motif'])
        self.assertEqual((lignes[1]['panneaux_poses'], lignes[1]['motif']), ('23', ''))
        self.assertIn('1 en erreur', fin)


class ListeDuChaudDeLaPoseTest(BaseApiCalepinage):
    """J1-a — ``lister_calepinages_chaud_de_pose`` : les calepinages « conformes » que la température de la pose
    réelle met en alerte ; lecture seule, par société."""

    AIR = {'temperature_min_c': 5.0, 'temperature_max_c': 35.0, 'base': 'essai'}
    TABLE = {'simulation': {'thermique_par_pose': {'source': 'texte', 'reference': 'essai', 'valeur': {
        'dos_isole': {'uc_w_m2k': 15.0, 'uv_w_m3sk': 0.0, 'source': 'texte', 'reference': 'essai'},
        'pose_libre': {'uc_w_m2k': 29.0, 'uv_w_m3sk': 0.0, 'source': 'texte', 'reference': 'essai'}}}}}

    def _calepinage(self, pose, flush, **champs):
        zone = _zone(1, pose)
        zone['geometry'].pop('family', None)
        zone['geometry']['flush'] = flush
        return Calepinage.objects.create(**{'company': self.company, 'client': self.client_a,
                                            'roof_layout': _layout(zone), **champs})

    @contextlib.contextmanager
    def _site(self, air, **onduleur):
        from apps.calepinage.services import electrique as E
        from .test_calx5_simulation import MATERIEL

        materiel = copy.deepcopy(MATERIEL)
        materiel['module'].update(vmp_v=40.40, voc_v=48.3, noct_c=45.0, pmax_wc=710.0, temp_coeff_pmax_pct_c=-0.29)
        materiel['onduleur'].update(**{'mppt_v_min': 140.0, 'mppt_v_max': 980.0, 'n_mppt': 2, 'v_max_abs': 1100.0,
                                       **onduleur})
        ancien = E.enregistrer_fournisseur_temperatures(lambda lat, lon: air and dict(air))
        try:
            with mock.patch('celery.app.task.Task.apply_async') as tache, \
                    mock.patch.object(E, 'resoudre_materiel', return_value=materiel), \
                    mock.patch.object(E, 'parametres_societe', return_value=self.TABLE), \
                    mock.patch('urllib.request.urlopen', side_effect=AssertionError('aucun appel réseau')):
                yield tache
        finally:
            E.enregistrer_fournisseur_temperatures(ancien)

    def _lister(self, air, recomposition=False, commande='lister_calepinages_chaud_de_pose', **onduleur):
        sortie, fin = io.StringIO(), io.StringIO()
        with self._site(air, **onduleur) as tache, CaptureQueriesContext(connection) as requetes:
            call_command(commande, company_id=self.company.pk, stdout=sortie, stderr=fin,
                         **({'recomposition': True} if recomposition else {}))
        tache.assert_not_called()
        self.assertEqual([q['sql'] for q in requetes.captured_queries
                          if (q['sql'] or 'refusée').split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')], [])
        self.assertNotIn(self.client_a.nom, sortie.getvalue() + fin.getvalue())
        return list(csv.DictReader(io.StringIO(sortie.getvalue()))), fin.getvalue()

    def test_liste_la_seule_pose_a_plat_trop_courte(self):
        devis = Devis.objects.create(company=self.company, client=self.client_a, statut='envoye',
                                     reference='DEV-202612-8999')
        touche = self._calepinage(4, True, devis=devis)
        self._calepinage(4, False)  # sur châssis : conforme avant comme après
        self._calepinage(8, True)  # à plat, chaîne assez longue
        # signé avant la règle : elle ne le touche pas
        self._calepinage(4, True, chaines_a_la_pose=None, devis=Devis.objects.create(
            company=self.company, client=self.client_a, statut='accepte', reference='DEV-202612-8998'))
        lignes, fin = self._lister(self.AIR)
        self.assertEqual(lignes, [{
            'societe': str(self.company.pk), 'calepinage': str(touche.pk), 'devis': str(devis.pk),
            'reference': 'DEV-202612-8999', 'statut_devis': 'envoye', 'pose': 'à plat sur la couverture',
            'panneaux_par_chaine': '4', 'panneaux_par_chaine_recompose': '4', 'alerte_apres_recomposition': 'oui',
            'temperature_avant_c': '66.2', 'temperature_apres_c': '101.7',
            'tension_avant_v': '142.3', 'tension_apres_v': '125.7', 'plancher_onduleur_v': '140.0',
            'demarrage_v': lignes[0]['demarrage_v'], 'seuil_franchi': lignes[0]['seuil_franchi'],
            'autre_defaut': lignes[0]['autre_defaut'], 'motif': ''}])
        self.assertIn('plage de travail', lignes[0]['seuil_franchi'])
        self.assertIn('4 calepinage(s) lu(s), 1 passe(nt) en alerte, 0 non jugé(s)', fin)

    def test_sans_meteo_le_calepinage_est_compte_non_juge(self):
        self._calepinage(4, True)
        lignes, fin = self._lister(None)
        self.assertEqual(lignes, [])
        self.assertIn('1 calepinage(s) lu(s), 0 passe(nt) en alerte, 1 non jugé(s)', fin)

    #: Un onduleur qui prend 4 à 7 panneaux par chaîne à la température du site, 5 à 7 à plat sur la couverture.
    COURT = {'mppt_v_max': 330.0, 'v_max_abs': 380.0, 'n_mppt': 4}

    @staticmethod
    def _chaines(calepinage):
        from apps.calepinage.services.chaud_de_pose import CODES_A_CHAUD
        from apps.calepinage.services.electrique import conception_du_calepinage

        conception = conception_du_calepinage(calepinage)[0]
        return (sorted((c.nb_modules for c in conception.chaines), reverse=True),
                any(v.code in CODES_A_CHAUD for v in conception.resultat.verdicts), conception)

    def test_l_automatique_compose_a_la_temperature_de_la_pose(self):
        """« Aligner l'automatique » : 16 panneaux à plat faisaient 4 × 4, que le contrôle mettait en alerte."""
        from apps.calepinage.services.chaines import verdict_affectation

        a_plat, chassis = self._calepinage(16, True), self._calepinage(16, False)
        ancien = self._calepinage(16, True, chaines_a_la_pose=None)
        huit = self._calepinage(8, True)
        with self._site(self.AIR, **self.COURT):
            chaines, alerte, conception = self._chaines(a_plat)
            self.assertEqual((chaines, alerte), ([6, 5, 5], False))
            self.assertEqual(self._chaines(chassis)[:2], ([4, 4, 4, 4], False))
            # Un dossier d'avant garde ses chaînes, et son alerte.
            anciennes, alerte, conception_ancienne = self._chaines(ancien)
            self.assertEqual((anciennes, alerte), ([4, 4, 4, 4], True))
            # 5 au moins laisserait trois panneaux sur huit hors chaîne : tous restent câblés, l'alerte le dit.
            self.assertEqual(self._chaines(huit)[:2], ([4, 4], True))
            # Le câblage à la main : quatre panneaux sont refusés là où l'automatique n'en pose plus quatre.
            modules = [ligne['module'] for ligne in affectation(conception)][:4]
            quatre = normaliser_affectation_imposee([{'module': m, 'chaine': 9, 'mppt': 1} for m in modules])
            refus = [r for r in verdict_affectation(conception, quatre) if 'minimum 5' in r and '102 °C' in r]
            self.assertEqual(len(refus), 1, verdict_affectation(conception, quatre))
            self.assertFalse([r for r in verdict_affectation(conception_ancienne, quatre) if 'minimum' in r])

    def test_un_dossier_d_avant_garde_ses_chaines_tant_qu_on_ne_le_recompose_pas(self):
        from apps.calepinage.services.electrique import enregistrer_entree
        from apps.calepinage.services.layout import enregistrer_layout

        raccorde, redessine = (self._calepinage(16, True, chaines_a_la_pose=None) for _ in range(2))
        sans_effet = self._calepinage(12, True, chaines_a_la_pose=None)
        with self._site(self.AIR, **self.COURT):
            enregistrer_entree(raccorde, {'ac_m': 12})
            self.assertEqual(self._chaines(raccorde)[0], [4, 4, 4, 4])
            for calepinage in (raccorde, sans_effet):
                enregistrer_entree(calepinage, {'affectation_manuelle': []})  # « Raccorder automatiquement »
            raccorde.refresh_from_db()
            sans_effet.refresh_from_db()
            self.assertEqual(self._chaines(raccorde)[:2], ([6, 5, 5], False))
            self.assertEqual((raccorde.chaines_a_la_pose, sans_effet.chaines_a_la_pose), (True, None))
            document = copy.deepcopy(redessine.roof_layout)
            enregistrer_layout(redessine, dict(document, note='essai'))
            redessine.refresh_from_db()
            self.assertIsNone(redessine.chaines_a_la_pose)
            zone = _zone(1, 17)
            zone['geometry'].pop('family', None)
            zone['geometry']['flush'] = True
            enregistrer_layout(redessine, _layout(zone))
            redessine.refresh_from_db()
            self.assertTrue(redessine.chaines_a_la_pose)
            # Signé après avoir été composé à la pose : il garde ces chaînes-là.
            raccorde.devis = Devis.objects.create(company=self.company, client=self.client_a, statut='accepte',
                                                  reference='DEV-202612-8997')
            self.assertEqual(self._chaines(raccorde)[0], [6, 5, 5])

    def test_la_liste_dit_ce_que_l_automatique_proposerait(self):
        change = self._calepinage(16, True, chaines_a_la_pose=None)
        garde = self._calepinage(8, True, chaines_a_la_pose=None)
        lignes, _fin = self._lister(self.AIR, **self.COURT)
        self.assertEqual([(li['calepinage'], li['panneaux_par_chaine'], li['panneaux_par_chaine_recompose'],
                           li['alerte_apres_recomposition']) for li in lignes],
                         [(str(change.pk), '4+4+4+4', '6+5+5', 'non'), (str(garde.pk), '4+4', '4+4', 'oui')])

    def test_d_acal_421_la_liste_des_compositions_qui_changeraient_ne_cite_que_celles_la(self):
        """D-ACAL-421 — ``--recomposition`` : le seul dossier d'avant la règle dont « Raccorder automatiquement »
        changerait les chaînes. Ni celui qui garderait les siennes, ni un dossier déjà composé à sa pose, ni un devis
        signé, ni un câblage fait à la main. Rien n'est écrit, aucun nom de client (``_lister``)."""
        from apps.calepinage.services.electrique import conception_du_calepinage, enregistrer_entree

        change = self._calepinage(16, True, chaines_a_la_pose=None)
        self._calepinage(8, True, chaines_a_la_pose=None)  # 4+4 resterait 4+4
        self._calepinage(16, True)  # né sous la règle : déjà 6+5+5
        self._calepinage(16, True, chaines_a_la_pose=None, devis=Devis.objects.create(
            company=self.company, client=self.client_a, statut='accepte', reference='DEV-202612-8996'))
        a_la_main = self._calepinage(16, True, chaines_a_la_pose=None)
        with self._site(self.AIR, **self.COURT):
            lignes = affectation(conception_du_calepinage(a_la_main)[0])
            enregistrer_entree(a_la_main, {'affectation_manuelle': [
                {'module': li['module'], 'chaine': li['chaine'], 'mppt': li['mppt']} for li in lignes]})
        lignes, fin = self._lister(self.AIR, recomposition=True, **self.COURT)
        self.assertEqual([(li['calepinage'], li['pose'], li['panneaux_par_chaine'], li['panneaux_par_chaine_recompose'],
                           li['alerte_apres_recomposition'], li['motif']) for li in lignes],
                         [(str(change.pk), 'à plat sur la couverture', '4+4+4+4', '6+5+5', 'non', '')])
        self.assertIn('5 calepinage(s) lu(s), 1 changerai(en)t de chaînes', fin)

    def _cable_en_chaines_de(self, calepinage, longueur, **onduleur):
        """Câble À LA MAIN tous les panneaux du calepinage en chaînes de ``longueur``, sur l'entrée 1."""
        from apps.calepinage.services.electrique import conception_du_calepinage, enregistrer_entree

        with self._site(self.AIR, **onduleur):
            modules = [li['module'] for li in affectation(conception_du_calepinage(calepinage)[0])]
            enregistrer_entree(calepinage, {'affectation_manuelle': [
                {'module': m, 'chaine': 1 + i // longueur, 'mppt': 1} for i, m in enumerate(modules)]})

    def test_d_acal_420_la_liste_des_cablages_a_la_main_que_la_lecture_du_cablage_reel_changerait(self):
        """D-ACAL-420 — 8 panneaux câblés à la main en 2 chaînes de 4, onduleur qui démarre à 200 V : l'automatique
        (une chaîne de 8) est « conforme », le câblage dessiné reste sous le démarrage. Listé ; ni le même câblage
        d'un devis signé, ni un câblage à la main égal à l'automatique, ni un calepinage sans câblage à la main."""
        demarre = {'v_demarrage_v': 200.0}
        touche = self._calepinage(8, False)
        signe, pareil = self._calepinage(8, False), self._calepinage(8, False)
        self._calepinage(8, False)
        for calepinage, longueur in ((touche, 4), (signe, 4), (pareil, 8)):
            self._cable_en_chaines_de(calepinage, longueur, **demarre)
        Calepinage.objects.filter(pk=signe.pk).update(devis=Devis.objects.create(
            company=self.company, client=self.client_a, statut='accepte', reference='DEV-202612-8995'))
        lignes, fin = self._lister(self.AIR, commande='lister_calepinages_cablage_a_la_main', **demarre)
        self.assertEqual([{cle: li[cle] for cle in (
            'calepinage', 'chaines_automatiques', 'chaines_cablees', 'verdict_automatique', 'verdict_cablage',
            'verdict_change', 'production_change', 'controle_demarrage', 'demarrage_v', 'motif')} for li in lignes], [{
                'calepinage': str(touche.pk), 'chaines_automatiques': '8', 'chaines_cablees': '4+4',
                'verdict_automatique': 'conforme', 'verdict_cablage': 'alerte', 'verdict_change': 'oui',
                'production_change': 'oui', 'controle_demarrage': 'alerte', 'demarrage_v': '200.0', 'motif': ''}])
        self.assertIn('4 calepinage(s) lu(s), 1 câblé(s) à la main changerai(en)t', fin)

    def _servi(self, calepinage, **onduleur):
        """``(contrôles servis par resultat/, lignes « prêt à envoyer » des contrôles électriques)``, chacun par code ;
        la ligne ``None`` porte ``pret`` (même calcul que la route, sans la carte de compatibilité du catalogue)."""
        from apps.calepinage.services import pret_a_envoyer as P

        with self._site(self.AIR, **onduleur):
            servi = self.api.get('/api/django/calepinage/calepinages/%d/resultat/' % calepinage.pk)
            envoi = P.agreger(Calepinage.objects.get(pk=calepinage.pk), (P.controles_electriques,))
        self.assertEqual(servi.status_code, 200, servi.content[:300])
        return ({v['code']: v for v in servi.data['electrique']['verdicts']},
                {None: envoi['pret'], **{li['code']: li for li in envoi['controles']}})

    def test_d_acal_422_resultat_sert_le_controle_de_demarrage_sur_le_cablage_dessine(self):
        """D-ACAL-420 / 422 — 8 panneaux câblés à la main en 2 chaînes de 4, onduleur qui démarre à 200 V :
        ``resultat/`` juge le câblage dessiné (140,8 V) et sert un sixième contrôle « tension de démarrage » en
        alerte ; le devis n'est plus prêt à envoyer. Le même dossier en câblage automatique reste conforme ; un
        devis signé garde ses contrôles, jugés sur l'automatique."""
        demarre = {'v_demarrage_v': 200.0}
        touche, automatique, signe = (self._calepinage(8, False) for _ in range(3))
        for calepinage in (touche, signe):
            self._cable_en_chaines_de(calepinage, 4, **demarre)
        Calepinage.objects.filter(pk=signe.pk).update(devis=Devis.objects.create(
            company=self.company, client=self.client_a, statut='accepte', reference='DEV-202612-8994'))
        verdicts, lignes = self._servi(touche, **demarre)
        self.assertEqual(list(verdicts), ['voc_cold_under_vmax', 'vmp_cold_under_mppt_max', 'vmp_hot_over_mppt_min',
                                          'vmp_hot_over_demarrage', 'courant_par_entree_mppt', 'ratio_dc_ac'])
        demarrage = verdicts['vmp_hot_over_demarrage']
        self.assertEqual((demarrage['conforme'], demarrage['bloquant'], demarrage['source']), (False, False, 'fiche'))
        self.assertIn('140,8 V', demarrage['detail'])
        self.assertIn('tension de démarrage de l’onduleur (200,0 V)', demarrage['detail'])
        self.assertIn('140,8 V', verdicts['vmp_hot_over_mppt_min']['detail'])  # le câblage dessiné, plus les 281,5 V
        self.assertEqual((lignes['tension_demarrage']['etat'], lignes[None]), ('a_regler', False))
        self.assertIn('risque de ne pas démarrer', lignes['tension_demarrage']['cause'])
        for calepinage in (automatique, signe):
            verdicts, lignes = self._servi(calepinage, **demarre)
            self.assertIs(verdicts['vmp_hot_over_demarrage']['conforme'], True, calepinage.pk)
            self.assertIn('281,5 V', verdicts['vmp_hot_over_mppt_min']['detail'])
            self.assertEqual(lignes['tension_demarrage']['etat'], 'ok')
        # Sans tension de démarrage sur la fiche : le contrôle le dit, jamais un vert ni une alerte inventée.
        verdicts, lignes = self._servi(automatique)
        self.assertIsNone(verdicts['vmp_hot_over_demarrage']['conforme'])
        self.assertEqual(lignes['tension_demarrage']['etat'], 'info')

    def test_d_acal_420_resultat_juge_les_chaines_dessinees_sur_un_second_pan(self):
        """Deux pans de 6 panneaux : le second redessiné à la main en trois chaînes de 2. ``resultat/`` servait
        encore « conforme » (lu sur l'automatique) ; il juge maintenant les chaînes dessinées, pan par pan."""
        from apps.calepinage.services.electrique import conception_du_calepinage, enregistrer_entree
        from apps.calepinage.services.tensions_chaines import conception_cablee, imposee_et_refus

        zones = [_zone(1, 6), _zone(2, 6)]
        for zone in zones:
            zone['geometry'].pop('family', None)
            zone['geometry']['flush'] = False
        calepinage = Calepinage.objects.create(company=self.company, client=self.client_a, roof_layout=_layout(*zones))
        with self._site(self.AIR):
            table = affectation(conception_du_calepinage(calepinage)[0])
            second = [li['module'] for li in table if li['pan'] == 'PAN-2']
            self.assertEqual(len(second), 6)
            cablage = [{'module': li['module'], 'chaine': 1, 'mppt': 1} for li in table if li['pan'] == 'PAN-1']
            cablage += [{'module': m, 'chaine': 2 + i // 2, 'mppt': 2} for i, m in enumerate(second)]
            enregistrer_entree(calepinage, {'affectation_manuelle': cablage})
            conception, _materiel, donnees, _document = conception_du_calepinage(calepinage)
            cablee = conception_cablee(conception, imposee_et_refus(donnees['affectation_manuelle'])[0])
        self.assertEqual(sorted(c.nb_modules for c in cablee.resultat.chaines), [2, 2, 2, 6])
        verdicts, lignes = self._servi(calepinage)
        self.assertIs(verdicts['vmp_hot_over_mppt_min']['conforme'], False)
        self.assertIn('70,4 V', verdicts['vmp_hot_over_mppt_min']['detail'])
        self.assertIs(lignes[None], False)


class CommandesListerSansRelanceTest(SimpleTestCase):
    """Lot 69 (ecretage-fige, point 4) — garde STRUCTURELLE (arbre syntaxique, aucune exécution, aucune base) :
    dans une commande ``lister_*`` (lecture seule), chaque appel d'un lecteur qui peut mettre une relance de la
    conception en file est fait sous ``devis_retenu.lecture_de_liste``, directement ou dans une fonction du module
    que l'on n'appelle que sous ce bloc. Un nouvel appel nu fait rougir ce test."""

    #: Les lecteurs dont la lecture peut aboutir à ``conception_ou_calcul`` sans ``en_liste`` (relance en file).
    RELANCENT = frozenset({
        'resultat_servi', 'resultat_calepinage', 'production_servie_seule', 'productible_pose_servi',
        'production_annoncee_du_devis', 'productible_pose_du_calepinage', 'conception_du_calepinage',
        'materiel_de_la_conception', 'resoudre_materiel', 'conception_ou_calcul', 'conception_courante'})
    GARDE = 'lecture_de_liste'

    @staticmethod
    def _nom(noeud):
        return noeud.id if isinstance(noeud, ast.Name) else noeud.attr if isinstance(noeud, ast.Attribute) else None

    def _sites(self, arbre):
        """``[(nom appelé ou référencé, fonction englobante, sous la garde)]`` de tout le module."""
        sites = []

        def visiter(noeud, fonction, garde):
            if isinstance(noeud, (ast.FunctionDef, ast.AsyncFunctionDef)):
                fonction, garde = noeud.name, False
            elif isinstance(noeud, ast.With) and any(
                    isinstance(i.context_expr, ast.Call) and self._nom(i.context_expr.func) == self.GARDE
                    for i in noeud.items):
                garde = True
            if isinstance(noeud, ast.Call) and self._nom(noeud.func):
                sites.append((self._nom(noeud.func), fonction, garde))
            elif isinstance(noeud, ast.Name) and isinstance(noeud.ctx, ast.Load):
                sites.append((noeud.id, fonction, garde))  # une fonction passée en valeur : un appel à venir
            for enfant in ast.iter_child_nodes(noeud):
                if not (isinstance(noeud, ast.Call) and enfant is noeud.func):
                    visiter(enfant, fonction, garde)

        visiter(arbre, None, False)
        return sites

    def _appels_nus(self, source):
        arbre = ast.parse(source)
        fonctions = {n.name for n in ast.walk(arbre) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))}
        sites = self._sites(arbre)
        gardees, change = set(), True
        while change:  # point fixe : une fonction n'est appelée que sous la garde ou par une fonction gardée
            change = False
            for nom in fonctions - gardees:
                appels = [(f, g) for n, f, g in sites if n == nom and f != nom]
                if appels and all(g or f in gardees for f, g in appels):
                    gardees.add(nom)
                    change = True
        return sorted({'%s() dans %s' % (n, f) for n, f, g in sites
                       if n in self.RELANCENT and not g and f not in gardees})

    def test_chaque_commande_lister_lit_sous_lecture_de_liste(self):
        dossier = pathlib.Path(__file__).resolve().parents[1] / 'management' / 'commands'
        commandes = sorted(dossier.glob('lister_*.py'))
        self.assertTrue(commandes)
        for chemin in commandes:
            with self.subTest(commande=chemin.name):
                self.assertEqual(self._appels_nus(chemin.read_text(encoding='utf-8')), [])

    def test_la_garde_voit_un_appel_nu_et_suit_les_fonctions_appelees_sous_le_bloc(self):
        nu = 'def ligne(c):\n    return resoudre_materiel(c.company, {}, calepinage=c)\n'
        self.assertEqual(self._appels_nus(nu), ['resoudre_materiel() dans ligne'])
        couvert = ('def _lire(c):\n    return production_servie_seule(c)\n\n'
                   'def ligne(c):\n    with lecture_de_liste():\n        return _lire(c)\n')
        self.assertEqual(self._appels_nus(couvert), [])
        en_valeur = couvert + '\ndef handle(c):\n    return list(map(_lire, [c]))\n'
        self.assertEqual(self._appels_nus(en_valeur), ['production_servie_seule() dans _lire'])
