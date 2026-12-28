"""ACAL104 (C-ACAL-101, D-ACAL-6) — le résultat du calepinage et le rapport
d'étude publient l'écart entre la production du DEVIS (moteur devis, imprimée
au client) et le P50 de l'étude technique — jamais l'inverse.

* ``resultat.ecart_devis`` = ``{devis, reference, production_devis_kwh,
  p50_calepinage_kwh, ecart_pct, mention}`` (contrat
  ``calepinage_resultat.json``, ``exemple_ecart_devis``) ; la production du
  devis est LUE par ``apps.ventes.selectors_calepinage.conception_retenue_du_devis``
  (celle que l'étape Résultats cite, lot 57) — jamais un RENDU du devis : le rendu relit ce
  résultat (ombrage servi, D-RES-2710-1) et crée le profil société (ACON87) ;
* ``null`` sans devis lié, sans simulation, ou simulation périmée ;
* la section « Production » du rapport d'étude imprime les deux chiffres et
  l'écart (mêmes valeurs que le JSON).

``resultat_calepinage`` RÉEL (matériel injecté par son seam de test, comme
CALX70) ; sélecteur ventes RÉEL sur un devis en base.

Run :
    python manage.py test apps.calepinage.tests.test_acal_ecart_devis -v2
"""
import ast
import copy
import csv
import io
import json
import pathlib
import re
from decimal import Decimal
from html import escape
from types import SimpleNamespace
from unittest import mock

from django.core.management import call_command
from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext
from django.utils.timezone import localtime

from apps.calepinage.models import Calepinage, CalepinageVariante
from apps.calepinage.services.electrique import (
    BLOCS_SIMULATION, CLE_SIMULATION, resultat_calepinage,
)
from apps.calepinage.services.ecart_devis import (
    MENTION_ECART_DEVIS, MENTION_ECART_DEVIS_BROUILLON, MOTIFS_ECART_DEVIS, _ecart_devis, _ecart_devis_et_motif,
    cles_ecart_devis,
)
from apps.calepinage.services.rapport import energie_kwh_fr
from apps.calepinage.services.rapport.production import html_de_section
from apps.ventes.models import Devis

from .test_acal_cible_lead import _valeurs
from .test_acal_materiel_electrique import LAYOUT as LAYOUT_PAN, BaseMateriel
from .test_api_liste import BaseApiCalepinage
from .test_calx70_resultat_sert_la_simulation import (
    LAYOUT, LAYOUT_MODIFIE, MATERIEL, SIMULATION,
)
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

#: ACAL2017 — la pose du cas 1742 rejoué : 24 panneaux de 710 Wc (17,04 kWc) sur un pan sud.
LAYOUT_1742 = {**LAYOUT_PAN, 'zones': [dict(LAYOUT_PAN['zones'][0], neededPanels=24, result={'count': 24})]}

ECHANTILLONS = (pathlib.Path(__file__).resolve().parents[1]
                / 'contract_samples')
CONTRAT = json.loads(
    (ECHANTILLONS / 'calepinage_resultat.json').read_text(encoding='utf-8'))

P50 = 15606.0
PRODUCTION_DEVIS = 10340


def _simulation(empreinte):
    depose = {CLE_SIMULATION: {'hash_entree': empreinte,
                               'version_moteur': 'essai',
                               'calcule_le': '2026-10-01T09:00:00Z',
                               'duree_s': 3.0}}
    for cle in BLOCS_SIMULATION:
        depose[cle] = copy.deepcopy(SIMULATION['exemple'][cle])
    depose['production']['total']['p50_kwh'] = P50
    return depose


class EcartDevisTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-202610-0648', statut='brouillon',
            etude_params={'production_annuelle': PRODUCTION_DEVIS,
                          'production_source': 'saisie'})

    def _calepinage(self, *, devis=True, layout=LAYOUT, simule=True):
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a,
            devis=self.devis if devis is True else (devis or None), titre='ACAL104',
            roof_layout=copy.deepcopy(LAYOUT))
        if simule:
            empreinte = resultat_calepinage(
                calepinage, materiel=MATERIEL)['hash_entree']
            calepinage.resultat = _simulation(empreinte)
        calepinage.roof_layout = copy.deepcopy(layout)
        calepinage.save()
        return calepinage

    def test_acal2092_recu_suit_le_statut_du_devis(self):
        """ACAL2092 — `recu` : faux pour un brouillon (aucune mention « remis au client », aucune
        révision proposée), vrai pour un devis envoyé ou accepté (mention d'origine)."""
        calepinage = self._calepinage()
        for statut, recu in (('brouillon', False), ('envoye', True), ('accepte', True), ('refuse', False)):
            with self.subTest(statut=statut):
                Devis.objects.filter(pk=self.devis.pk).update(statut=statut)
                ecart = _ecart_devis(calepinage, P50)
                self.assertIs(ecart['recu'], recu)
                self.assertEqual(ecart['mention'], MENTION_ECART_DEVIS if recu else MENTION_ECART_DEVIS_BROUILLON)

    def test_acal2092_rapport_brouillon_ne_dit_pas_remis_au_client(self):
        exemple = copy.deepcopy(CONTRAT['exemple_ecart_devis'])
        exemple['ecart_devis'].update(recu=False, mention=MENTION_ECART_DEVIS_BROUILLON)
        for langue, remis in (('fr', 'déjà remise au client'), ('en', 'already given to the client')):
            with self.subTest(langue=langue):
                html = html_de_section({'resultat': exemple, 'langue': langue})
                self.assertIn('production-ecart-devis', html)
                self.assertNotIn(remis, html)
                self.assertNotIn('révision', html)
                self.assertIn('brouillon' if langue == 'fr' else 'still a draft', html)

    def test_acal2150_la_carte_de_l_assistant_ne_recoit_aucun_ecart_a_zero(self):
        """``resume_compact`` (carte du Copilote) : un écart arrondi à 0,0 % n'est pas servi (``null``)."""
        from apps.calepinage.services.assistant import resume_compact

        calepinage = self._calepinage()
        # P50 devis + 0,4 kWh : deux chiffres différents, un écart de 0,0 %.
        for production, attendu in ((P50 - 0.4, None), (PRODUCTION_DEVIS, 50.9)):
            with self.subTest(production=production):
                self.devis.etude_params = {'production_annuelle': production, 'production_source': 'saisie'}
                self.devis.save()
                frais = Calepinage.objects.get(pk=calepinage.pk)
                servi = resultat_calepinage(frais, materiel=MATERIEL)
                with mock.patch('apps.calepinage.selectors.resultat_servi', return_value=servi):
                    devis = resume_compact(frais)['devis']
                self.assertEqual(devis['id'], self.devis.pk)
                self.assertEqual(devis['ecart_pct'], attendu)

    def test_resultat_publie_ecart_devis(self):
        resultat = resultat_calepinage(self._calepinage(), materiel=MATERIEL)
        self.assertTrue(resultat['simule'])
        self.assertEqual(resultat['ecart_devis'], {
            'devis': self.devis.pk,
            'reference': 'DEV-202610-0648',
            'production_devis_kwh': float(PRODUCTION_DEVIS),
            'p50_calepinage_kwh': P50,
            'ecart_pct': 50.9,
            'recu': False,  # ACAL2092 : le devis de l'essai est brouillon
            'mention': MENTION_ECART_DEVIS_BROUILLON,
        })
        # Même forme (mêmes clés) que l'échantillon du contrat partagé.
        self.assertEqual(set(resultat['ecart_devis']),
                         set(CONTRAT['exemple_ecart_devis']['ecart_devis']))
        self.assertEqual(MENTION_ECART_DEVIS,
                         CONTRAT['exemple_ecart_devis']['ecart_devis'][
                             'mention'])
        # D-ACAL-6 — le devis ne lit JAMAIS le P50 : sa production est
        # inchangée après la lecture du résultat.
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.etude_params['production_annuelle'],
                         PRODUCTION_DEVIS)

    def test_lot67_simulation_incomplete_aucun_ecart_la_production_du_devis_retenue(self):
        """Lot 67 (L66R-G2-01) — pertes de la société non renseignées : le P50 de la pose est une « borne haute ».
        Ni écart en %, ni « le plus réaliste » : le motif dit que la production du devis est retenue, au résultat
        servi comme au rapport d'étude (règle : un seul chiffre ; deux chiffres ⇒ le dossier dit lequel et pourquoi)."""
        calepinage = self._calepinage()
        depose = calepinage.resultat
        depose['production']['total']['complete'] = False
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat=depose)
        calepinage.refresh_from_db()
        # ACAL2147 (D-ACAL-310) — seul un devis déjà émis garde sa production : le motif le dit.
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        resultat = resultat_calepinage(calepinage, materiel=MATERIEL)
        self.assertTrue(resultat['simule'])
        self.assertIsNone(resultat['ecart_devis'])
        self.assertEqual(resultat['ecart_devis_motif'], CONTRAT['acal1915_motifs']['simulation_incomplete'])
        html = html_de_section({'resultat': resultat, 'langue': 'fr'})
        self.assertIn('La production du devis est retenue', html)
        self.assertNotIn('le plus réaliste', html)
        # Brouillon : il reprendra le P50 du rapport au prochain rendu ; l'écart d'aujourd'hui est servi.
        Devis.objects.filter(pk=self.devis.pk).update(statut='brouillon')
        resultat = resultat_calepinage(calepinage, materiel=MATERIEL)
        self.assertEqual((resultat['ecart_devis']['p50_calepinage_kwh'], resultat['ecart_devis_motif']), (P50, ''))

    def test_lot69_liste_des_devis_deux_productions_lecture_seule(self):
        """Lot 69 (décision A du 21/12/2026) — ``lister_devis_deux_productions`` liste le devis dont la production
        diffère du P50 du rapport d'étude quand les pertes de la société sont incomplètes, avec les deux chiffres et
        l'écart ; pas celui qui porte déjà le P50. Aucune requête d'écriture, aucun nom de client dans la sortie."""
        egal = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-202610-0649', statut='brouillon',
            etude_params={'production_annuelle': P50, 'production_source': 'saisie'})
        for devis in (self.devis, egal):
            calepinage = self._calepinage(devis=devis)
            depose = calepinage.resultat
            depose['production']['total']['complete'] = False
            Calepinage.objects.filter(pk=calepinage.pk).update(resultat=depose)
        sortie, fin = io.StringIO(), io.StringIO()
        # Lot 69 (ombrage-envoi, R1) — la commande ne lit plus ``resultat_servi`` : sous ``productible_seul`` elle lit
        # ``production_servie_seule`` et ``resultat_calepinage(publication_croisee=False)``. Le matériel de l'essai est
        # donc imposé au calcul de la publication lui-même, que TOUS ces chemins appellent.

        def avec_le_materiel_de_l_essai(calepinage, **options):
            return resultat_calepinage(calepinage, **dict(options, materiel=options.get('materiel') or MATERIEL))

        # Lot 90, A73 — et aucune tâche en file : ni directe, ni après la transaction.
        with mock.patch('apps.calepinage.services.electrique.resultat_calepinage',
                        side_effect=avec_le_materiel_de_l_essai), \
                mock.patch('celery.app.task.Task.apply_async') as tache, \
                self.captureOnCommitCallbacks() as en_file, CaptureQueriesContext(connection) as requetes:
            call_command('lister_devis_deux_productions', company_id=self.company.pk, stdout=sortie, stderr=fin)
        tache.assert_not_called()
        self.assertEqual(en_file, [])
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')]
        self.assertEqual(ecritures, [])
        lignes = list(csv.DictReader(io.StringIO(sortie.getvalue())))
        self.assertEqual([(ligne['devis'], ligne['cas']) for ligne in lignes], [(str(self.devis.pk), 'A')])
        ligne = lignes[0]
        self.assertEqual(ligne['reference'], 'DEV-202610-0648')
        self.assertEqual(float(ligne['valeur_actuelle_kwh']), float(PRODUCTION_DEVIS))
        self.assertEqual(float(ligne['valeur_future_kwh']), P50)
        self.assertEqual(float(ligne['ecart_kwh']), P50 - PRODUCTION_DEVIS)
        self.assertEqual(float(ligne['ecart_pct']), 50.9)
        self.assertNotIn('écriture en base refusée', ligne['motif'])
        # ACAL2147 — double contrôle : la colonne dit si le prochain rendu change, la fin chiffre le plus grand écart.
        self.assertTrue(ligne['change_au_rendu'] == 'oui' or ligne['change_au_rendu'].startswith('non : '))
        self.assertIn('total : 1 ligne(s) (A : 1)', fin.getvalue())
        self.assertIn('plus grand écart : 50.9 %% (devis %s, DEV-202610-0648' % self.devis.pk, fin.getvalue())
        self.assertNotIn(self.client_a.nom, sortie.getvalue() + fin.getvalue())
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.etude_params['production_annuelle'], PRODUCTION_DEVIS)
        # ACAL2149 — bornée à la société demandée : une autre société ne voit aucun de ces devis.
        ailleurs = io.StringIO()
        with mock.patch('apps.calepinage.services.electrique.resultat_calepinage',
                        side_effect=avec_le_materiel_de_l_essai):
            call_command('lister_devis_deux_productions', company_id=self.autre.pk, stdout=ailleurs,
                         stderr=io.StringIO())
        self.assertEqual(list(csv.DictReader(io.StringIO(ailleurs.getvalue()))), [])

    def test_lot69_liste_des_tables_ombrage_perimees_lecture_seule(self):
        """Lot 69 (ombrage-perime) — ``lister_tables_ombrage_perimees`` liste le calepinage dont un pan porte une table
        d'accès d'une autre pose (12 panneaux, 2 valeurs) avec son devis envoyé ; pas le calepinage sain. Aucune
        requête d'écriture, aucun nom de client, la dernière ligne totalise."""
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        perime = copy.deepcopy(LAYOUT)
        perime['zones'][0]['geometry'].update(
            panels=[{'u': i, 'v': 0} for i in range(12)], solarAccess={'values': [0.9, 0.8]})
        touche, sain = self._calepinage(layout=perime), self._calepinage(devis=False)
        # Lot 69 (arrêt) — la variante retenue est lue aussi ; une simple option sans devis ne l'est pas.
        from apps.calepinage.services.variantes import bascule_autorisee

        with bascule_autorisee():  # ``retenue`` ne s'écrit que par la porte du service de variantes
            retenue = CalepinageVariante.objects.create(company=self.company, calepinage=sain, nom='B',
                                                        roof_layout=perime, retenue=True)
        CalepinageVariante.objects.create(company=self.company, calepinage=sain, nom='C', roof_layout=perime)
        sortie = io.StringIO()
        servi = (lambda calepinage, variante=None: resultat_calepinage(calepinage, materiel=MATERIEL))
        with mock.patch('apps.calepinage.selectors.resultat_servi', side_effect=servi), \
                CaptureQueriesContext(connection) as requetes:
            call_command('lister_tables_ombrage_perimees', company_id=self.company.pk, stdout=sortie)
        ecritures = [q['sql'] for q in requetes.captured_queries
                     if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')]
        self.assertEqual(ecritures, [])
        *lignes, total = list(csv.DictReader(io.StringIO(sortie.getvalue())))
        self.assertEqual([(ligne['calepinage'], ligne['variante']) for ligne in lignes],
                         [(str(touche.pk), ''), (str(sain.pk), str(retenue.pk))])  # ordre des pk
        ligne = next(ligne for ligne in lignes if not ligne['variante'])
        self.assertEqual(ligne['societe'], str(self.company.pk))
        self.assertEqual(ligne['pans_touches'], 'PAN-A : 2 valeur(s) / 12 panneau(x)')
        self.assertIn(ligne['simulation'], ('à jour', 'périmée'))
        self.assertTrue(ligne['devis'].startswith('%s DEV-202610-0648 envoye' % self.devis.pk))
        self.devis.refresh_from_db()
        self.assertIn('modifié le %s' % localtime(self.devis.updated_at).date().isoformat(), ligne['devis'])
        de_variante = next(ligne for ligne in lignes if ligne['variante'])
        self.assertEqual((de_variante['pans_touches'], de_variante['devis']),
                         ('PAN-A : 2 valeur(s) / 12 panneau(x)', ''))
        self.assertEqual((total['calepinage'], total['pans_touches'], total['variante'], total['devis']),
                         ('total', 'calepinages touchés : 1', 'variantes touchées : 1',
                          'liés à un devis envoyé : 1 ; liés à un devis accepté : 0'))
        self.assertNotIn(self.client_a.nom, sortie.getvalue())
        touche.refresh_from_db()
        self.assertEqual(touche.roof_layout['zones'][0]['geometry']['solarAccess'], {'values': [0.9, 0.8]})

    def test_acal2147_le_meme_nombre_a_la_fiche_au_devis_au_pdf_a_la_page_et_a_resultats(self):
        """ACAL2147 (D-ACAL-310) — la production du rapport d'étude est LUE à chaque endroit qui la montre : Résultats,
        liste des calepinages, rapport d'étude, fiche du devis, données et texte du PDF, page publique après l'envoi.
        Un seul nombre, simulation complète ou non (pertes de la société non renseignées : le cas de la décision)."""
        # 19 panneaux de 715 Wc = 13,585 kWc : le devis compte deux décimales, il imprimait 15 612 kWh.
        for complete, watt in ((True, 710), (False, 710), (True, 715)):
            with self.subTest(complete=complete, watt=watt):
                lus = self._production_lue_partout(complete, watt)
                self.assertEqual(lus, dict.fromkeys(lus, round(P50)))

    def _production_lue_partout(self, complete, watt):
        from rest_framework.test import APIClient

        from apps.stock.models import Produit
        from apps.ventes.domain.envoi import geler_document_engage
        from apps.ventes.domain.scenario import SCENARIO_LES_DEUX
        from apps.ventes.models import ShareLink
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.residential import render, renderer

        def imprimes(html):
            return {int(re.sub(r'\D', '', n)) for n in re.findall(
                r'(\d{2}[\s\u202f\u00a0]\d{3})(?:\s|&nbsp;)*kWh\s*/\s*an', re.sub('<[^>]+>', ' ', html))}

        devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-202612-0%d%d' % (watt, complete),
            statut='brouillon',
            mode_installation='residentiel', etude_params={'scenario': SCENARIO_LES_DEUX})
        for rang, (nom, quantite) in enumerate((
                ('Panneau Canadian Solar %dW' % watt, 19), ('Onduleur réseau Huawei 10kW Triphasé', 1),
                ('Onduleur hybride Deye 10kW Triphasé', 1), ('Batterie Deyness 10 kWh', 1))):
            produit = Produit.objects.create(company=self.company, nom=nom, sku='A2147-%d-%d-%d' % (
                watt, complete, rang), quantite_stock=50, prix_achat=Decimal('1'), prix_vente=Decimal('9000'))
            devis.lignes.create(produit=produit, designation=nom, quantite=quantite, prix_unitaire=Decimal('9000'))
        layout = copy.deepcopy(LAYOUT)
        for zone in layout['zones']:  # 19 panneaux : 13,49 ou 13,585 kWc
            modules = zone['geometry']['count']
            zone['result'] = {'count': modules, 'kwc': modules * watt / 1000}
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            calepinage = Calepinage.objects.create(
                company=self.company, client=self.client_a, devis=devis, titre='ACAL2147', roof_layout=layout)
            depose = _simulation(resultat_calepinage(calepinage)['hash_entree'])
            depose['production']['total'].update(kwc=19 * watt / 1000, complete=complete)
            depose['production']['mensuel'] = [{'mois': m, 'p50_kwh': P50 / 12} for m in range(1, 13)]
            Calepinage.objects.filter(pk=calepinage.pk).update(resultat=depose)
            base = '/api/django/calepinage/calepinages/'
            resultat = self.api.get('%s%s/resultat/' % (base, calepinage.pk)).json()
            liste = {li['id']: li for li in self.api.get(base).json()['results']}
            fiche = self.api.get('/api/django/ventes/devis/%s/' % devis.pk).json()['comparaison_options']['roi']
            donnees = build_quote_data(Devis.objects.get(pk=devis.pk), {})
            pdf = imprimes(render.build_html(renderer._augment(donnees)))
            calepinage.refresh_from_db()
            rapport = html_de_section({'resultat': resultat_calepinage(calepinage), 'langue': 'fr'})
            geler_document_engage(Devis.objects.get(pk=devis.pk), self.user, statut=Devis.Statut.ENVOYE)
            lien = ShareLink.objects.create(company=self.company, devis=devis)
            page = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token).json()
        self.assertIn(energie_kwh_fr(P50), rapport)
        self.assertTrue(pdf)
        lus = {'résultats': round(resultat['production']['total']['p50_kwh']),
               'liste des calepinages': liste[calepinage.pk]['production_kwh_an'],
               'page publique': page['quote']['prod_kwh']}
        lus.update({'fiche du devis ' + cle: fiche[cle] for cle in ('prod_kwh', 'prod_kwh_sans', 'prod_kwh_avec')})
        lus.update({'données du PDF ' + cle: donnees[cle] for cle in ('prod_kwh', 'prod_kwh_sans', 'prod_kwh_avec')})
        lus.update({'texte du PDF %d' % rang: nombre for rang, nombre in enumerate(sorted(pdf))})
        # Douze barres arrondies au kWh : leur somme ne peut s'écarter que de l'arrondi (un demi par mois).
        self.assertAlmostEqual(sum(page['monthly_production']), P50, delta=6)
        return lus

    def _deux_options_8_et_5(self):
        """Devis résidentiel né à 8 panneaux sur sa pose simulée, puis passé en deux options (8 sans, 5 avec batterie) :
        l'instant entre l'écriture des lignes et le recalcul des études. Rend ``(devis, lire)``."""
        from apps.crm.models import Lead
        from apps.stock.models import Produit
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis
        from apps.ventes.domain.scenario import SCENARIO_LES_DEUX
        from apps.ventes.quote_engine.builder import build_quote_data
        from apps.ventes.quote_engine.residential import render, renderer

        lead = Lead.objects.create(company=self.company, nom='Essai', ville='Casablanca', facture_hiver=800,
                                   ete_differente=False, type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, lead=lead, reference='DEV-202612-0777', statut='brouillon',
            mode_installation='residentiel', etude_params={'scenario': 'Sans batterie'})
        panneau, reseau, hybride, batterie = (Produit.objects.create(
            company=self.company, nom=nom, sku='L93F18-%d' % rang, quantite_stock=50, prix_achat=Decimal('1'),
            prix_vente=Decimal(prix)) for rang, (nom, prix) in enumerate((
                ('Panneau Canadian Solar 710W', 1200), ('Onduleur réseau Huawei 5kW Monophasé', 11666),
                ('Onduleur hybride Deye 5kW Monophasé', 14000), ('Batterie Dyness 5 kWh', 9000))))

        def ecrire(*lignes):
            devis.lignes.all().delete()
            for produit, quantite, variante in lignes:
                devis.lignes.create(produit=produit, designation=produit.nom, quantite=quantite,
                                    prix_unitaire=produit.prix_vente, variante=variante)

        ecrire((panneau, 8, ''), (reseau, 1, ''))
        layout, reste = copy.deepcopy(LAYOUT), 8
        for zone in layout['zones']:
            zone['geometry']['count'] = modules = min(reste, zone['geometry']['count'])
            zone['result'], reste = {'count': modules, 'kwc': modules * .71}, reste - modules
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis, lead_id=lead.pk, titre='L93F-18',
            roof_layout=layout)
        depose = _simulation(resultat_calepinage(calepinage)['hash_entree'])
        depose['production']['total'].update(kwc=5.68, complete=True, p50_kwh=10289.0)
        depose['production']['mensuel'] = [{'mois': m, 'p50_kwh': 10289 / 12} for m in range(1, 13)]
        Calepinage.objects.filter(pk=calepinage.pk).update(resultat=depose)
        rafraichir_etudes_du_devis(Devis.objects.get(pk=devis.pk), force=True)
        devis.refresh_from_db()
        Devis.objects.filter(pk=devis.pk).update(etude_params=dict(devis.etude_params, scenario=SCENARIO_LES_DEUX))
        ecrire((panneau, 8, 'sans'), (panneau, 5, 'avec'), (reseau, 1, 'sans'), (hybride, 1, 'avec'),
               (batterie, 1, 'avec'))

        def editeur():
            apercu = self.api.post('/api/django/ventes/conception/apercu/', {
                'lead': lead.pk, 'calepinage': calepinage.pk, 'devis': devis.pk, 'entrees': {}, 'imposes': {
                    'nb_panneaux': 5, 'panneau_produit_id': panneau.pk, 'onduleur_produit_id': hybride.pk,
                    'batterie_produit_id': batterie.pk}}, format='json').json()
            ligne = next(li for li in apercu['blocs']['dimensionnement']['tableau'] if li['panneaux'] == 5)
            return {'tuile': round(apercu['valeurs']['avec']['economies_annuelles']['valeur']),
                    'tableau': round(ligne['economie_avec_mad'] or ligne['stockage_refuse']['economie_mad'])}

        def lire():
            servi = self.api.get('/api/django/ventes/devis/%s/' % devis.pk).json()['comparaison_options']['roi']
            donnees = build_quote_data(Devis.objects.get(pk=devis.pk), {})
            texte = re.sub(r'(\s|&nbsp;)+', ' ', re.sub('<[^>]+>', ' ', render.build_html(renderer._augment(donnees))))
            return servi, donnees, texte, editeur()
        lire.editeur = editeur
        return Devis.objects.get(pk=devis.pk), lire

    def test_l93f18_une_seule_economie_par_option_stable_et_identique_partout(self):
        """L93F-18 — option « avec batterie » à 5 panneaux d'une pose de 8 : la tuile et le tableau de l'éditeur, les
        données servies, le PDF et la page du client disent la MÊME économie, avant comme après le recalcul des
        études, et sur un devis envoyé avant que ce recalcul ait eu lieu (4 575, puis 7 736 sans aucun geste)."""
        from rest_framework.test import APIClient

        from apps.ventes.domain.envoi import geler_document_engage
        from apps.ventes.models import ShareLink

        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            devis, lire = self._deux_options_8_et_5()
            lus = {}
            for moment in ('avant recalcul', 'envoyé'):
                servi, donnees, texte, editeur = lire()
                lus.update({(moment, cle): valeur for cle, valeur in editeur.items()})
                lus[moment, 'servi'], lus[moment, 'données du PDF'] = servi['eco_a_ann'], donnees['eco_a_ann']
                self.assertEqual({int(re.sub(r'\D', '', n)) for n in re.findall(
                    r'Économie calculée ≈ ([\d\s]+) MAD/an', texte)}, {servi['eco_s_ann'], servi['eco_a_ann']})
                self.assertEqual(donnees['savings_model_avec'], 'horaire')
                if moment == 'avant recalcul':
                    geler_document_engage(devis, self.user, statut=Devis.Statut.ENVOYE)
            lien = ShareLink.objects.create(company=self.company, devis=devis)
            page = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token).json()
        lus['page du client'], lus['page, par mois'] = page['quote']['eco_a_ann'], round(
            sum(page['quote']['eco_a_monthly']))
        self.assertEqual(lus, dict.fromkeys(lus, 7632))

    def test_l93k1_la_taille_vendue_ne_publie_la_simulation_qu_une_fois(self):
        """L93K-1 — la tuile de l'éditeur demande la taille vendue (5 panneaux, la pose en compte 8) : le calcul
        relisait 27 fois le résultat du calepinage et dimensionnait deux profils que l'écran ne lit pas (85 à 147 s sur
        l'ERP d'essai, coupés à 60). Mêmes chiffres, une seule publication."""
        from apps.calepinage.services import electrique, pose_pour_moteur
        from apps.ventes import profils_comparatifs

        manquants = pose_pour_moteur._manquants
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL), \
                mock.patch.object(pose_pour_moteur, '_manquants',  # la pose complète : la taille vendue s'en écarte
                                  side_effect=lambda *a, **k: (*manquants(*a, **k)[:2], [])):
            _devis, lire = self._deux_options_8_et_5()
            with mock.patch.object(electrique, 'conception_du_calepinage',
                                   wraps=electrique.conception_du_calepinage) as lue, \
                    mock.patch.object(profils_comparatifs, 'calculer_profils_comparatifs',
                                      wraps=profils_comparatifs.calculer_profils_comparatifs) as profils:
                editeur = lire.editeur()
        self.assertEqual(editeur, {'tuile': 7632, 'tableau': 7632})
        self.assertEqual((lue.call_count, profils.call_count), (2, 0))  # la pose, puis son résultat

    def test_l93k4_l_ecran_dit_l_economie_du_document_a_une_ou_deux_options(self):
        """L93K-4 — la même option « sans batterie » : seule, elle lit la simulation heure par heure du calepinage
        (5 814 au PDF, l'éditeur disait 5 550) ; colonne d'un devis à deux options, elle garde ses journées types."""
        from apps.calepinage.services import pose_pour_moteur
        from apps.stock.models import Produit

        manquants, lues = pose_pour_moteur._manquants, {}
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL), \
                mock.patch.object(pose_pour_moteur, '_manquants',
                                  side_effect=lambda *a, **k: (*manquants(*a, **k)[:2], [])):
            devis, lire = self._deux_options_8_et_5()
            imposes = {'nb_panneaux': 8, 'panneau_produit_id': Produit.objects.get(sku='L93F18-0').pk,
                       'onduleur_produit_id': Produit.objects.get(sku='L93F18-1').pk}
            corps = {'lead': devis.lead_id, 'devis': devis.pk, 'entrees': {}, 'imposes': imposes,
                     'calepinage': Calepinage.objects.get(devis=devis).pk}

            def apercu(**plus):
                return self.api.post('/api/django/ventes/conception/apercu/', dict(corps, **plus), format='json').json()
            mois = [{'mois': m['mois'], 'consommation_kwh': m['consommation_kwh'],
                     'production_kwh': m['production_kwh'], 'autoconsomme_kwh': m['autoconsomme_sans_kwh'] * 1.05,
                     'export_reseau_kwh': m['production_kwh'] - m['autoconsomme_sans_kwh'] * 1.05,
                     'import_reseau_kwh': m['consommation_kwh'] - m['autoconsomme_sans_kwh'] * 1.05}
                    for m in apercu()['blocs']['etude_horaire']['mois']]
            servi = {'perime': False, 'par_mois': mois, 'energie': {cle: sum(m[cle] for m in mois) for cle in (
                'production_kwh', 'consommation_kwh', 'autoconsomme_kwh')}}
            with mock.patch('apps.ventes.selectors_calepinage.bilan_de_la_pose',
                            side_effect=lambda *a, batterie=False: None if batterie else servi):
                for nom, plus in (('seule', {}), ('colonne', {'deux_options': True})):
                    lue = apercu(**plus)
                    lues[nom] = round(lue['valeurs']['sans']['economies_annuelles']['valeur'])
                    self.assertNotIn('autoconsommation_journees_moyennes', [s['code'] for s in lue['suppositions']])
            document = lire()[0]['eco_s_ann']
        self.assertEqual(lues['colonne'], document)
        self.assertGreater(lues['seule'], lues['colonne'])

    def test_l93f19_deux_tailles_la_production_du_calepinage_ne_recouvre_pas_celle_de_l_autre_option(self):
        """L93F-19 — « 8 · 5 panneaux » : la production venue du calepinage n'est pas une saisie qui vaut pour les
        deux options ; les données servies et le PDF donnent celle de chacune. Une production SAISIE reste une."""
        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            devis, lire = self._deux_options_8_et_5()
            lues = {}
            for source in ('calepinage', 'saisie'):
                etude = Devis.objects.get(pk=devis.pk).etude_params
                Devis.objects.filter(pk=devis.pk).update(
                    etude_params=dict(etude, production_annuelle=10289, production_source=source))
                servi, _donnees, texte, _editeur = lire()
                lues[source] = (servi['prod_kwh_sans'], servi['prod_kwh_avec']), texte.replace('\u202f', ' ')
        (sans, avec), texte = lues['calepinage']
        self.assertEqual((sans, avec), (10289, 5581))  # la pose simulée ; cinq panneaux au productible du devis
        self.assertIn('{:,} · {:,}'.format(sans, avec).replace(',', ' '), texte)
        self.assertEqual(lues['saisie'][0], (10289, 10289))

    def test_l93f19_un_devis_signe_reimprime_la_production_unique_qu_il_portait(self):
        """L93F-19 — règle du fondateur (21/12) : les envoyés se corrigent, les signés jamais. Le même devis, envoyé,
        dit une production par option ; signé, il réimprime la production unique d'avant, au PDF, dans les données
        servies et sur la page du client."""
        from rest_framework.test import APIClient

        from apps.ventes.domain.envoi import geler_document_engage
        from apps.ventes.models import ShareLink

        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            devis, lire = self._deux_options_8_et_5()
            lien = ShareLink.objects.create(company=self.company, devis=devis)
            geler_document_engage(devis, self.user, statut=Devis.Statut.ENVOYE)
            etude = Devis.objects.get(pk=devis.pk).etude_params
            lues = {}
            for statut in ('envoye', 'accepte'):
                Devis.objects.filter(pk=devis.pk).update(
                    statut=statut,
                    etude_params=dict(etude, production_annuelle=10289, production_source='calepinage'))
                servi, donnees, texte, _editeur = lire()
                page = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token).json()['quote']
                lues[statut] = {(lu['prod_kwh_sans'], lu['prod_kwh_avec']) for lu in (servi, donnees, page)}
                deux = re.search(r'([\d ]+) · ([\d ]+)\s*kWh', re.sub(r'[\u202f\xa0]', ' ', texte))
                lues[statut, 'pdf'] = deux and tuple(int(n.replace(' ', '')) for n in deux.groups())
        self.assertEqual((lues['envoye'], lues['envoye', 'pdf']), ({(10289, 5581)}, (10289, 5581)))
        self.assertEqual((lues['accepte'], lues['accepte', 'pdf']), ({(5581, 5581)}, None))

    def test_l93f18_envoye_avec_l_etude_d_une_autre_puissance_aucune_economie_jamais_un_forfait(self):
        """L93F-18 — un devis ENVOYÉ avant la correction, dont l'étude rangée décrit encore 8 panneaux sans batterie :
        ni les données servies, ni le PDF, ni la page du client n'impriment le forfait de repli (4 962 MAD/an).
        Un devis SIGNÉ garde ce que le client a signé."""
        from rest_framework.test import APIClient

        from apps.ventes.models import ShareLink

        with mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=MATERIEL):
            devis, lire = self._deux_options_8_et_5()
            Devis.objects.filter(pk=devis.pk).update(statut='envoye', date_envoi=localtime())
            avant, sortie = Devis.objects.get(pk=devis.pk).etude_params, io.StringIO()
            call_command('lister_devis_deux_options_bloc_perime', company=self.company.pk, stdout=sortie)
            self.assertIn('DEV-202612-0777 · envoye · option avec batterie : étude 5,68 kWc, vendue 3,55 kWc',
                          sortie.getvalue())
            self.assertIn('1 devis à deux tailles lus ; 1 avec une étude périmée', sortie.getvalue())
            self.assertEqual(Devis.objects.get(pk=devis.pk).etude_params, avant)
            servi, donnees, texte, _editeur = lire()
            lien = ShareLink.objects.create(company=self.company, devis=devis)
            page = APIClient().get('/api/django/public/proposal/%s/data/' % lien.token).json()
            Devis.objects.filter(pk=devis.pk).update(statut='accepte')
            signe = lire()[0]
        self.assertNotEqual(donnees['savings_model_avec'], 'horaire')  # le cas : aucune étude à cette puissance
        for lu in (servi, page['quote']):
            self.assertEqual((lu['eco_a_ann'], lu['roi_a']), (None, None))
        self.assertEqual(servi['eco_s_ann'], 5514)  # l'option de 8 panneaux garde la sienne à l'équipe
        self.assertIsNone(page.get('economies_mensuelles'))
        self.assertNotRegex(texte, r'MAD/an|Rentabilisé en')
        self.assertGreater(signe['eco_a_ann'], 0)

    def test_ecart_null_sans_devis_ou_perime(self):
        sans_devis = self._calepinage(devis=False)
        self.assertIsNone(resultat_calepinage(
            sans_devis, materiel=MATERIEL)['ecart_devis'])
        sans_devis.delete()
        non_simule = self._calepinage(simule=False)
        self.assertIsNone(resultat_calepinage(
            non_simule, materiel=MATERIEL)['ecart_devis'])
        non_simule.delete()
        perime = self._calepinage(layout=LAYOUT_MODIFIE)
        resultat = resultat_calepinage(perime, materiel=MATERIEL)
        self.assertTrue(resultat['simulation_perimee'])
        self.assertIsNone(resultat['ecart_devis'])
        # Devis sans production : rien à comparer.
        Devis.objects.filter(pk=self.devis.pk).update(etude_params={})
        perime.delete()
        frais = self._calepinage()
        self.assertIsNone(resultat_calepinage(
            frais, materiel=MATERIEL)['ecart_devis'])

    def test_figure_non_imprimee_jamais_dite_imprimee(self):
        """ACAL1274 (T2-F2-RESU-024) — la figure POSÉE par le calepinage
        (``production_source='calepinage'``) n'est plus imprimée par le PDF
        aux règles corrigées (AMOT15 : le moteur du devis la recalcule), ni
        une figure C&I (le PDF imprime le moteur C&I) : aucun écart « imprimé
        au client » n'est servi. Règles d'origine : le PDF imprime la figure
        stockée, l'écart est servi.

        Bascule 15 : le niveau 15 courant est un cas, et la garde en cause est
        dite (motif) — un toit seul (aucune surface de pose orientée) n'est
        pas périmé par le niveau du devis : un « non servi » pour simulation
        périmée ne passerait plus pour la garde ACAL1274."""
        calepinage = self._calepinage()
        cas = (({'production_source': 'calepinage'}, {}, False),
               ({'production_source': 'calepinage'}, {'regles_calcul': 15}, False),
               ({'production_source': 'saisie'}, {'mode_installation': 'commercial'}, False),
               ({'production_source': 'calepinage'}, {'regles_calcul': 1}, True))
        for source, champs, servi in cas:
            Devis.objects.filter(pk=self.devis.pk).update(
                etude_params=dict(source, production_annuelle=PRODUCTION_DEVIS),
                mode_installation=champs.get('mode_installation', 'residentiel'),
                regles_calcul=champs.get('regles_calcul', 14))
            resultat = resultat_calepinage(calepinage, materiel=MATERIEL)
            self.assertEqual(resultat['ecart_devis'] is not None, servi, (source, champs))
            self.assertEqual(resultat['ecart_devis_motif'], (
                '' if servi else CONTRAT['acal1915_motifs']['production_recalculee_au_rendu']), (source, champs))

    def test_devis_d_une_autre_conception_sans_ecart(self):
        """ACON27 (C-ACON-137) — le devis imprime une AUTRE conception (12
        modules, H1) que le calepinage (20 modules, H2) : aucun écart servi ni
        imprimé ; empreintes égales : écart servi ; empreinte inconnue : servi."""
        calepinage = self._calepinage()
        h1, h2 = 'a' * 64, 'b' * 64
        Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash=h2)
        calepinage.refresh_from_db()
        for empreinte_devis, servi in ((h1, False), (h2, True), (None, True)):
            Devis.objects.filter(pk=self.devis.pk).update(layout_hash=empreinte_devis)
            resultat = resultat_calepinage(calepinage, materiel=MATERIEL)
            with self.subTest(empreinte_devis=empreinte_devis):
                self.assertEqual(resultat['ecart_devis'] is not None, servi)
                self.assertEqual('production-ecart-devis' in html_de_section({'resultat': resultat}), servi)
                # ACAL1915 — jamais un silence : la garde en cause est dite.
                self.assertEqual(resultat['ecart_devis_motif'], (
                    '' if servi else CONTRAT['acal1915_motifs']['a_resynchroniser']))

    def _r27_devis_envoye_d_une_autre_conception(self):
        """Rejeu 27 (cas 1 d'ACAL2035) — un lead à conception rangée (10 × 550 W), son devis
        ENVOYÉ lié au calepinage, chiffré sur une AUTRE conception (empreintes différentes) ;
        la pose est simulée. Rend la réponse RÉELLE du serveur."""
        from django.utils import timezone

        from apps.crm.models import Lead

        from .test_acal_cible_lead import ranger_conception

        lead = Lead.objects.create(company=self.company, nom='Lead rejeu 27')
        version = ranger_conception(lead=lead, nb=10, option='sans')
        envoi = timezone.make_aware(timezone.datetime(2026, 12, 14, 10, 0))
        Devis.objects.filter(pk=self.devis.pk).update(
            statut='envoye', date_envoi=envoi, lead=lead, layout_hash='a' * 64)
        calepinage = self._calepinage()
        Calepinage.objects.filter(pk=calepinage.pk).update(lead_id=lead.pk, layout_hash='b' * 64)
        calepinage.refresh_from_db()
        # La réponse de ``GET resultat/`` (même fonction serveur ; matériel par son seam de test, CALX70).
        return (version.valeurs['sans']['production_annuelle']['valeur'],
                resultat_calepinage(calepinage, materiel=MATERIEL))

    def test_rejeu27_le_rapport_nomme_les_deux_productions_comme_l_ecran(self):
        """Rejeu 27 (cas 1 d'ACAL2035) — l'écran nomme « Production de la conception » et
        « Devis <réf> envoyé le <date> » ; le rapport imprimait un seul chiffre et « devis à
        resynchroniser ». Voulu : les DEUX chiffres, LUS dans ``conception`` de la même
        réponse (jamais un second calcul), et une explication sans mot interne."""
        conception_kwh, servi = self._r27_devis_envoye_d_une_autre_conception()
        self.assertIsNone(servi['ecart_devis'])
        self.assertEqual(servi['ecart_devis_motif'], MOTIFS_ECART_DEVIS['a_resynchroniser'])
        envoye = servi['conception']['devis_envoye']
        self.assertEqual((envoye['reference'], envoye['production_annuelle_kwh'], conception_kwh),
                         ('DEV-202610-0648', PRODUCTION_DEVIS, 8800.0))
        html = html_de_section({'resultat': servi}).replace('&#x27;', "'")
        self.assertIn('Production de la conception (kWh/an)', html)
        self.assertIn('8\u202f800', html)
        self.assertIn('Devis DEV-202610-0648 envoyé le 14/12/2026 (kWh/an)', html)
        self.assertIn('10\u202f340', html)
        self.assertNotIn('resynchronis', html)
        self.assertIn("Le devis envoyé a été chiffré sur une autre conception que cette pose", html)
        html_en = html_de_section({'resultat': servi, 'langue': 'en'})
        self.assertIn('Design yield (kWh/year)', html_en)
        self.assertIn('Quote DEV-202610-0648 sent on 14/12/2026 (kWh/year)', html_en)
        # Productions égales (au kWh, conception ET simulation) : un seul chiffre, rien d'ajouté.
        egal = copy.deepcopy(servi)
        egal['conception']['production_annuelle_kwh'] = egal['production']['total']['p50_kwh'] = PRODUCTION_DEVIS
        self.assertNotIn('Production de la conception', html_de_section({'resultat': egal}))
        # Sans devis envoyé : le rapport d'aujourd'hui (aucune ligne de conception).
        sans = copy.deepcopy(servi)
        sans['conception']['devis_envoye'] = None
        self.assertNotIn('Production de la conception', html_de_section({'resultat': sans}))

    def test_lot90_a58_le_rapport_nomme_la_production_du_devis_recu_et_sa_source(self):
        """Lot 90, A58 (ACAL2035, défaut D2) — le rapport se taisait sur le devis envoyé quand les deux productions
        sont égales, ou sans conception rangée. Lu dans la réponse du serveur ; brouillon ou sans devis : rien."""
        phrase = 'Production retenue par le devis DEV-202610-0648 : %s kWh par an'
        source = 'son étude heure par heure'

        def rapport(statut, kwh, **options):
            Devis.objects.filter(pk=self.devis.pk).update(statut=statut, layout_hash='a' * 64, etude_params={
                'etude_horaire': {'annuel': {'production_kwh': kwh}}})
            Calepinage.objects.filter(company=self.company, titre='ACAL104').delete()
            calepinage = self._calepinage(**options)
            Calepinage.objects.filter(pk=calepinage.pk).update(layout_hash='b' * 64)
            calepinage.refresh_from_db()
            return html_de_section({'resultat': resultat_calepinage(calepinage, materiel=MATERIEL)})

        autre = rapport('envoye', 10340.4)
        self.assertIn(phrase % '10\u202f340', autre)
        self.assertIn(source, autre)
        self.assertNotIn('le même chiffre', autre)
        egal = rapport('envoye', P50)
        self.assertIn(phrase % '15\u202f606', egal)
        self.assertIn('le même chiffre que cette étude', egal)
        for sans in (rapport('brouillon', 10340.4), rapport('envoye', 10340.4, devis=False)):
            self.assertNotIn('Production retenue par le devis', sans)
            self.assertNotIn(source, sans)

    def test_lot90_a58_un_tableau_qui_nomme_le_devis_dit_aussi_la_source(self):
        """Le chiffre n'est pas répété : seule la source s'ajoute ; un chiffre que le PDF n'imprime pas se tait."""
        self._r27_devis_envoye_d_une_autre_conception()
        calepinage = Calepinage.objects.get(company=self.company, titre='ACAL104')
        servi = resultat_calepinage(calepinage, materiel=MATERIEL)
        html = html_de_section({'resultat': servi})
        self.assertIn('La production du devis est lue dans le chiffre enregistré avec lui.', html)
        self.assertNotIn('Production retenue par le devis', html)
        servi['ecart_devis_motif'] = MOTIFS_ECART_DEVIS['production_recalculee_au_rendu']
        self.assertNotIn('note-production-devis', html_de_section({'resultat': servi}))

    def test_r27_2_brouillon_lie_le_rapport_nomme_aussi_le_devis_envoye(self):
        """R27-2 — « Réviser le devis » a re-lié le calepinage à la V2 brouillon : le rapport ne
        nommait que le brouillon. Voulu : le devis ENVOYÉ (V1, même chaîne de révision) nommé
        avec sa production, et la version plus récente dite. Lu dans la réponse du serveur."""
        from apps.ventes.domain.revision import reviser_devis

        self._r27_devis_envoye_d_une_autre_conception()
        calepinage = Calepinage.objects.get(company=self.company, titre='ACAL104')
        with self.captureOnCommitCallbacks(execute=True):
            v2 = reviser_devis(self.devis, user=self.user)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.devis_id, v2.pk)
        servi = resultat_calepinage(calepinage, materiel=MATERIEL)
        html = html_de_section({'resultat': servi}).replace('&#x27;', "'")
        self.assertIn('Devis DEV-202610-0648 envoyé le 14/12/2026 (kWh/an)', html)
        self.assertIn('10\u202f340', html)
        self.assertIn('Une version plus récente de ce devis existe déjà : %s.' % v2.reference, html)
        self.assertNotIn('resynchronis', html)

    def test_rapport_etude_imprime_ecart(self):
        exemple = CONTRAT['exemple_ecart_devis']
        html = html_de_section({'resultat': exemple})
        ecart = exemple['ecart_devis']
        self.assertIn('production-ecart-devis', html)
        self.assertIn(ecart['reference'], html)
        self.assertIn('12\u202f600', html)   # production du devis, telle quelle
        self.assertIn('13\u202f000', html)   # P50 de l'étude
        self.assertIn('+3,2 %', html)
        # ACAL1755 (D-ACAL-86, D-ACAL-96) — deux chiffres différents : chacun
        # NOMMÉ, et le devis envoyé n'est pas modifié (révision proposée).
        self.assertIn('Production retenue par le devis', html)
        # Lot 22 (réponse n° 1) — le rapport dit comme l'écran Résultats, en français ET en anglais.
        self.assertIn('Production la première année (kWh/an)', html)
        self.assertNotIn('Production simulée de la pose', html)
        self.assertNotIn('le chiffre le plus réaliste', html)
        html_en = html_de_section({'resultat': exemple, 'langue': 'en'})
        self.assertIn('First-year production (kWh/year)', html_en)
        self.assertNotIn('most realistic', html_en)
        self.assertNotIn('Simulated yield of the layout', html_en)
        self.assertIn("devis envoyé n'est pas modifié : une révision est proposée",
                      html.replace('&#x27;', "'"))
        self.assertNotIn('moteur du devis', html)
        self.assertNotIn('D-ACAL-6', html)
        # Sans écart servi : aucun bloc.
        sans = dict(exemple, ecart_devis=None)
        self.assertNotIn('production-ecart-devis',
                         html_de_section({'resultat': sans}))
        # Les MÊMES valeurs que le JSON servi, sur un vrai calepinage.
        servi = resultat_calepinage(self._calepinage(), materiel=MATERIEL)
        html = html_de_section({'resultat': servi})
        self.assertIn('10\u202f340', html)
        self.assertIn('15\u202f606', html)
        self.assertIn('+50,9 %', html)
        self.assertEqual(Decimal('50.9'),
                         Decimal(str(servi['ecart_devis']['ecart_pct'])))

    def test_acal2058_titre_neuf_valeur_et_mention_borne_haute_inchangees(self):
        """ACAL2058 : sous le titre neuf (FR et EN), la valeur et la mention « borne haute » restent."""
        exemple = CONTRAT['exemple_ecart_devis']
        mention = 'borne haute — 2 pertes non renseignées'
        total = dict(exemple['production']['total'], complete=False, mention=mention)
        incomplet = dict(exemple, production=dict(exemple['production'], total=total))
        html = html_de_section({'resultat': incomplet})
        self.assertIn('<th>Production la première année (kWh/an)</th><td>13\u202f000 '
                      '<span class="detail mention-borne-haute">%s</span></td>' % mention, html)
        html_en = html_de_section({'resultat': incomplet, 'langue': 'en'})
        self.assertIn('<th>First-year production (kWh/year)</th><td>13,000 '
                      '<span class="detail mention-borne-haute">', html_en)
        self.assertIn('Production retenue par le devis', html)

    def test_acal1956_production_retenue_par_le_devis_les_trois_etats(self):
        # Sans devis : rien.
        sans = self._calepinage(devis=False, simule=False)
        self.assertIsNone(resultat_calepinage(sans, materiel=MATERIEL)['production_devis'])
        sans.delete()
        # Devis encore brouillon : rien (le client ne l'a pas reçu).
        brouillon = self._calepinage(simule=False)
        self.assertIsNone(resultat_calepinage(brouillon, materiel=MATERIEL)['production_devis'])
        brouillon.delete()
        # Devis envoyé, SANS simulation : la production du devis, telle quelle.
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        non_simule = self._calepinage(simule=False)
        servi = resultat_calepinage(non_simule, materiel=MATERIEL)
        self.assertFalse(servi['simule'])
        self.assertEqual(servi['production_devis'], {
            'devis': self.devis.pk, 'reference': 'DEV-202610-0648', 'statut': 'envoye',
            'production_annuelle_kwh': float(PRODUCTION_DEVIS), 'production_origine': 'production_annuelle'})
        self.assertEqual(set(servi['production_devis']),
                         set(CONTRAT['exemple_ecart_devis']['production_devis']))
        non_simule.delete()
        # Devis envoyé, AVEC simulation : les deux chiffres côte à côte, devis inchangé.
        servi = resultat_calepinage(self._calepinage(), materiel=MATERIEL)
        self.assertEqual(servi['production_devis']['production_annuelle_kwh'], float(PRODUCTION_DEVIS))
        self.assertEqual(servi['production']['total']['p50_kwh'], P50)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.etude_params['production_annuelle'], PRODUCTION_DEVIS)

    def test_d_acal_106_ni_la_lecture_ni_l_enregistrement_ne_servent_la_phrase_sans_droit_devis(self):
        """De bout en bout : un compte qui dessine mais ne lit pas les devis ne reçoit la phrase d'écart (et ses
        MAD) ni de ``GET resultat/`` ni de la réponse de ``POST entree-electrique/`` ; qui lit les devis la reçoit."""
        from django.contrib.auth import get_user_model

        from apps.roles.models import Role
        from apps.ventes.models import ConceptionLead, Devis

        role = Role.objects.create(company=self.company, nom='Dessinateur sans ventes',
                                   permissions=['calepinage_voir', 'calepinage_gerer'])
        sans_devis = self._client(get_user_model().objects.create_user(
            username='sans_ventes', password='x', company=self.company, role=role))
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-ECART-0001', statut='brouillon',
            layout_hash='a' * 64, roof_layout={},
            etude_params={'etude_horaire': {'annuel': {'economie_sans_mad': 9229.2, 'consommation_kwh': 9000}}})
        cal = Calepinage.objects.create(company=self.company, client=self.client_a, devis=devis, titre='écart',
                                        layout_hash='a' * 64, roof_layout={'result': {'count': 10}})
        ConceptionLead.ranger(
            calepinage_id=cal.pk, company=self.company, etat='complet', refus=None, marche='residentiel',
            option_retenue='sans', blocs={}, entrees_utilisees={}, suppositions=[], empreinte='c' * 64,
            empreinte_pose='', niveau_regles=14, version_moteur='essai', declencheur={},
            valeurs={'sans': {'nb_panneaux': {'valeur': 10}, 'economies_annuelles': {'valeur': 8141.4},
                              'consommation_annuelle': {'valeur': 9000}}})
        base = '/api/django/calepinage/calepinages/%s/' % cal.pk
        with mock.patch('urllib.request.urlopen', side_effect=OSError('réseau coupé (essai)')):
            lie = self.api.get(base + 'resultat/').json()['conception']['devis_lie']
            self.assertIn('MAD par an au devis', lie['ecart'])
            for reponse in (sans_devis.get(base + 'resultat/'),
                            sans_devis.post(base + 'entree-electrique/', {'phases': 3}, format='json')):
                self.assertEqual(reponse.status_code, 200, reponse.content[:300])
                self.assertEqual(reponse.json()['conception']['devis_lie']['reference'], 'DEV-ECART-0001')
                self.assertNotIn('ecart', reponse.json()['conception']['devis_lie'])
                self.assertNotIn('MAD', reponse.content.decode())

    def test_r104_11_resultat_servi_dit_la_batterie_le_rapport_ne_la_recoit_pas(self):
        """Bout en bout : le devis lié vend une batterie, la simulation n'a ni batterie ni consommation."""
        from apps.ventes.models import LigneDevis

        calepinage = self._calepinage()
        LigneDevis.objects.create(devis=self.devis, designation='Batterie lithium 5 kWh', quantite=1,
                                  prix_unitaire=Decimal('100'))
        servi = resultat_calepinage(Calepinage.objects.get(pk=calepinage.pk), materiel=MATERIEL)
        self.assertNotIn('batterie_du_devis', servi)
        # Le résultat d'essai compte une batterie simulée : ici la simulation servie n'en a pas.
        servi = dict(servi, batterie=None, autoconsommation=None)
        with mock.patch('apps.calepinage.views.electrique.resultat_calepinage', return_value=servi):
            reponse = self.api.get('/api/django/calepinage/calepinages/%d/resultat/' % calepinage.pk)
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn('batterie_du_devis_non_simulee', reponse.data)
        self.assertEqual((reponse.data['batterie_du_devis']['lie'], reponse.data['batterie_du_devis']['reference']),
                         (True, 'DEV-202610-0648'))

    def test_lot92_l_onduleur_du_devis_juge_ne_relit_pas_le_resultat_sans_fin(self):
        """Lot 92 — boucle en production depuis le 23/12 : le résultat lit l'écart au devis, qui juge l'onduleur
        vendu, dont l'empreinte relit l'ombrage et la production de la pose, donc le résultat. Une seule publication
        croisée par lecture ; la phrase d'écrêtage reste servie ; ce que le devis relit ne change pas."""
        from apps.calepinage.selectors import ombrage_servi
        from apps.calepinage.selectors_devis import productible_pose_servi
        from apps.calepinage.services import electrique, equipements
        from apps.ventes.domain import ecretage_onduleur

        calepinage = self._calepinage()
        for modele, pk in ((Calepinage, calepinage.pk), (Devis, self.devis.pk)):
            modele.objects.filter(pk=pk).update(layout_hash='a' * 64)  # la même pose des deux côtés
        # Une consommation lisible : sans elle, l'empreinte ne relit ni l'ombrage ni la production.
        type(self.lead).objects.filter(pk=self.lead.pk).update(facture_hiver=1500)
        Devis.objects.filter(pk=self.devis.pk).update(lead_id=self.lead.pk, mode_installation='residentiel')
        self.devis.refresh_from_db()
        lectures, calcul = [], electrique._resultat_calepinage_calcule

        class Boucle(BaseException):
            """Hors de portée des ``except Exception`` qui avalaient ``RecursionError``."""

        def compter(*args, **options):
            lectures.append(options.get('publication_croisee', True))
            if len(lectures) > 40:
                raise Boucle('le résultat se relit sans fin')
            return calcul(*args, materiel=MATERIEL, **options)

        def relu():
            return (ombrage_servi(self.devis.pk, self.company),
                    productible_pose_servi(self.devis.pk, self.company, tolerance_kwc_ratio=0.02))

        with mock.patch.object(electrique, '_resultat_calepinage_calcule', side_effect=compter), \
                mock.patch.object(ecretage_onduleur, '_champ_de_l_option', return_value=(22, 550.0)):
            seul = relu()
            du_jour = ecretage_onduleur.empreinte(self.devis)  # lue hors du résultat, comme le calcul en file
            self.assertTrue(du_jour)
            Devis.objects.filter(pk=self.devis.pk).update(etude_params={
                **self.devis.etude_params, ecretage_onduleur.CLE: {'empreinte': du_jour, 'options': {'sans': {
                    'onduleur': {'designation': 'Onduleur réseau 5kW'}, 'panneaux': 22, 'kwc_option': 12.1,
                    'kwc_calepinage': 12.1, 'histogramme': None, 'vendu': {'pct': 12.34, 'kwh_an': 9}}}}})
            lectures.clear()
            dits, juger = [], equipements.devis_lie_et_pose
            with mock.patch.object(equipements, 'devis_lie_et_pose',
                                   side_effect=lambda lu: dits.append(juger(lu)) or dits[-1]):
                resultat_calepinage(Calepinage.objects.get(pk=calepinage.pk))
            # L'empreinte relue PENDANT la publication est celle lue hors d'elle : la phrase est servie.
            self.assertEqual(len(dits), 1)
            self.assertIn('écrête 12,3 %', dits[0]['ecart'])
            self.assertEqual(lectures.count(True), 1, lectures)
            lectures.clear()
            self.assertEqual(relu(), seul)
        self.assertIsNotNone(seul[0])
        self.assertIsNotNone(seul[1])

    def test_lot93_la_page_du_devis_calcule_le_resultat_trois_fois_au_plus(self):
        """R1 — onduleur jugé à 3,5 % : la page du devis relisait 12 fois le résultat du même dossier pour une phrase.
        Même réponse, octet pour octet, avec et sans la mémoire de l'appel ; rien ne survit entre deux lectures."""
        import contextlib
        import json

        from apps.calepinage.services import electrique, publication_unique
        from apps.ventes import selectors_calepinage
        from apps.ventes.domain import ecretage_onduleur
        from apps.ventes.domain.choix_article import ecart_avec_onduleur

        calepinage = self._calepinage()
        for modele, pk in ((Calepinage, calepinage.pk), (Devis, self.devis.pk)):
            modele.objects.filter(pk=pk).update(layout_hash='a' * 64)
        type(self.lead).objects.filter(pk=self.lead.pk).update(facture_hiver=1500)
        Devis.objects.filter(pk=self.devis.pk).update(lead_id=self.lead.pk, mode_installation='residentiel')
        self.devis.refresh_from_db()
        lectures, calcul = [], electrique._resultat_calepinage_calcule

        def compter(*args, **options):
            lectures.append(options.get('publication_croisee', True))
            return calcul(*args, materiel=MATERIEL, **options)

        def page():
            lectures.clear()
            servi = selectors_calepinage.calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))
            return json.dumps(servi, sort_keys=True, default=str, ensure_ascii=False), len(lectures)

        with mock.patch.object(electrique, '_resultat_calepinage_calcule', side_effect=compter), \
                mock.patch.object(ecretage_onduleur, '_champ_de_l_option', return_value=(22, 550.0)):
            Devis.objects.filter(pk=self.devis.pk).update(etude_params={
                **self.devis.etude_params, ecretage_onduleur.CLE: {
                    'empreinte': ecretage_onduleur.empreinte(self.devis), 'options': {'sans': {
                        'onduleur': {'designation': 'Onduleur réseau 5kW'}, 'panneaux': 22, 'kwc_option': 12.1,
                        'kwc_calepinage': 12.1, 'histogramme': None, 'vendu': {'pct': 3.5, 'kwh_an': 9}}}}})
            premiere, seconde = page(), page()
            with mock.patch.object(publication_unique, 'une_publication_par_dossier', contextlib.nullcontext):
                sans_memoire = page()
            # Le cas du vérificateur (lot 92, « 30 calculs ») : la lecture elle-même, hors de la page.
            directs = []
            for memoire in (publication_unique.une_publication_par_dossier, contextlib.nullcontext):
                lectures.clear()
                with mock.patch.object(publication_unique, 'une_publication_par_dossier', memoire):
                    phrase = ecart_avec_onduleur(Devis.objects.get(pk=self.devis.pk),
                                                 Calepinage.objects.get(pk=calepinage.pk), LAYOUT, True, None)
                directs.append((phrase, len(lectures)))
        self.assertIn('écrête 3,5 %', premiere[0])
        self.assertIn('écrête 3,5 %', directs[0][0])
        self.assertEqual(directs[0][0], directs[1][0])
        self.assertLessEqual(directs[0][1], 3)
        self.assertGreater(directs[1][1], 3)
        self.assertLessEqual(premiere[1], 3)
        self.assertEqual(seconde, premiere)  # recalculé : rien n'est gardé d'une lecture à l'autre
        self.assertGreater(sans_memoire[1], 3)
        self.assertEqual(sans_memoire[0], premiere[0])

    def test_lot93_la_memoire_de_l_appel_ne_sert_ni_partiel_ni_dossier_change(self):
        """R1 — une publication sans ses lectures croisées n'en sert jamais une complète, un dossier dont un champ a
        changé est recalculé, et corriger ce qu'on a reçu ne touche pas la relecture suivante."""
        from apps.calepinage.services import electrique
        from apps.calepinage.services.devis_apercu import sans_onduleur_du_devis
        from apps.calepinage.services.publication_unique import une_publication_par_dossier

        pk, vues = self._calepinage().pk, []

        def calcul(calepinage, publication_croisee=True):
            vues.append((calepinage.titre, publication_croisee))
            return {'complet': publication_croisee, 'liste': []}

        def lire(titre='a', **options):
            lu = Calepinage.objects.get(pk=pk)
            lu.titre = titre
            return electrique.resultat_calepinage(lu, **options)

        with mock.patch.object(electrique, '_resultat_calepinage_calcule', side_effect=calcul):
            with une_publication_par_dossier():
                self.assertFalse(lire(publication_croisee=False)['complet'])
                complet = lire()
                self.assertTrue(complet['complet'])
                complet['liste'].append('abîmé')
                self.assertEqual(lire(), {'complet': True, 'liste': []})
                lire(titre='b')
                with sans_onduleur_du_devis():  # la publication abrégée d'une décision en cours
                    lire()
            lire()
        self.assertEqual(vues, [('a', False), ('a', True), ('b', True), ('a', True), ('a', True)])
        # Le compte du vérificateur (lot 92) : 30 lectures du même dossier pour une phrase, chacune relue de la base.
        vues.clear()
        with mock.patch.object(electrique, '_resultat_calepinage_calcule', side_effect=calcul), \
                une_publication_par_dossier():
            servis = [lire(publication_croisee=bool(rang % 2)) for rang in range(30)]
        self.assertEqual(vues, [('a', False), ('a', True)])
        self.assertTrue(all(servi['complet'] for servi in servis[1::2]))  # jamais un partiel pour une lecture complète

    def test_lot93_une_boucle_traverse_les_lectures_du_cycle(self):
        """R2 — ces lectures avalaient ``RecursionError`` et passaient à la suivante, donc la boucle du lot 92
        ne finissait pas. Une autre panne reste avalée."""
        from apps.ventes import selectors_conception
        from apps.ventes.domain import ecretage_onduleur, inclinaison_residentielle
        from apps.ventes.horaire import ombrage, productible_pose

        devis = self.devis
        devis.etude_params = {**devis.etude_params, ecretage_onduleur.CLE: {'empreinte': 'x'}}
        sites = (
            ('apps.calepinage.selectors.ombrage_servi', ombrage.perte_ombrage_du_devis, (devis,)),
            ('apps.ventes.horaire.productible_pose._base_rangee', productible_pose._base_dessinee, (devis,)),
            ('apps.ventes.horaire.productible_pose._servi_du_brouillon', productible_pose._base_du_brouillon,
             (devis, None)),
            ('apps.ventes.domain.ecretage_onduleur.empreinte', ecretage_onduleur.bloc_frais, (devis,)),
            ('apps.ventes.horaire.productible_pose.base_de_production', inclinaison_residentielle._base_sert, (devis,)),
            ('apps.ventes.selectors_conception._empreinte_des_entrees', selectors_conception._perimee,
             (SimpleNamespace(pk=1),)),
        )
        for cible, lire, args in sites:
            with self.subTest(cible):
                with mock.patch(cible, side_effect=RecursionError), self.assertRaises(RecursionError):
                    lire(*args)
                with mock.patch(cible, side_effect=ValueError):
                    lire(*args)

    def test_lot92_une_publication_croisee_par_calepinage_a_la_fois(self):
        """La garde seule : le même calepinage relu pendant sa publication l'est sans les lectures croisées, un
        autre reste entier, et une erreur ne laisse rien derrière elle."""
        from apps.calepinage.services import electrique

        un, autre = SimpleNamespace(pk=1), SimpleNamespace(pk=2)
        vues = []

        def calcul(calepinage, publication_croisee=True):
            vues.append((calepinage.pk, publication_croisee))
            if publication_croisee:
                for lu in (un, autre):
                    electrique.resultat_calepinage(lu)
            elif calepinage is autre:
                raise ValueError('illisible')

        with mock.patch.object(electrique, '_resultat_calepinage_calcule', side_effect=calcul):
            for _tour in range(2):
                vues.clear()
                with self.assertRaises(ValueError):
                    electrique.resultat_calepinage(un)
                self.assertEqual(vues, [(1, True), (1, False), (2, True), (1, False), (2, False)])


class EcartDevisSansRenduTest(SimpleTestCase):
    """L'écart de l'atelier lit la figure du devis par le sélecteur YSERV8,
    jamais par un rendu ``build_quote_data`` : le rendu d'un devis brouillon
    relit ``resultat_calepinage`` (ombrage servi, D-RES-2710-1 — boucle) et
    crée le profil société absent, qui périme la simulation (ACON87). Sans
    base : devis et sélecteurs sont des doublures."""

    def _ecart(self, production):
        devis = SimpleNamespace(pk=71, company_id=3, reference='DEV-202611-0071', roof_layout={})
        calepinage = SimpleNamespace(devis_id=71, company_id=3, company=SimpleNamespace(pk=3))
        with mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=devis), \
                mock.patch('apps.ventes.selectors_calepinage._conception_a_jour', return_value=True), \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           return_value={'production_annuelle_kwh': production}) as lue, \
                mock.patch('apps.ventes.quote_engine.builder.build_quote_data') as rendu:
            ecart = _ecart_devis(calepinage, 4808.0)
        rendu.assert_not_called()
        lue.assert_called_once_with(71, calepinage.company)
        return ecart

    def test_lot69_un_ecart_arrondi_a_zero_ne_porte_aucune_mention(self):
        """Un écart affiché « 0,0 % » n'est pas un écart : la mention « deux chiffres… » disparaît."""
        for production in (4808.0, 4808.2):  # le second : -0,004 %, arrondi à 0,0
            with self.subTest(production=production):
                ecart = self._ecart(production)
                self.assertEqual(ecart['ecart_pct'], 0.0)
                self.assertEqual(ecart['mention'], '')
        self.assertEqual(self._ecart(4000.0)['mention'], MENTION_ECART_DEVIS_BROUILLON)

    def test_acal2150_le_rapport_n_imprime_aucune_ligne_d_ecart_a_zero(self):
        """Deux chiffres différents au kWh mais un écart de 0,0 % : le rapport garde les deux productions,
        sans ligne « Écart simulation / devis » ni note vide."""
        from apps.calepinage.services.documents.libelles_document import libelle

        ecart = self._ecart(Decimal('4809'))
        self.assertEqual(ecart['ecart_pct'], 0.0)
        for langue, figures in (('fr', ('4\u202f809', '4\u202f808')), ('en', ('4,809', '4,808'))):
            with self.subTest(langue=langue):
                html = html_de_section({'resultat': {'ecart_devis': ecart}, 'langue': langue})
                for figure in figures:
                    self.assertIn(figure, html)
                self.assertNotIn(libelle('prod_ecart_devis', langue), html)
                self.assertNotIn('<p class="note"></p>', html)
        autre = html_de_section({'resultat': {'ecart_devis': self._ecart(4000.0)}})
        self.assertIn(libelle('prod_ecart_devis', 'fr'), autre)

    def test_la_phrase_porte_la_figure_du_devis_sans_rendu(self):
        ecart = self._ecart(Decimal('3628'))
        self.assertEqual(ecart['production_devis_kwh'], 3628.0)
        self.assertEqual(ecart['ecart_pct'], round((4808 - 3628) / 3628 * 100, 1))
        self.assertIn('3\u202f628', html_de_section({'resultat': {'ecart_devis': ecart}}))

    def test_acal1755_un_seul_chiffre_quand_devis_et_simulation_sont_egaux(self):
        """ACAL1755 (D-ACAL-86) — même chiffre au kWh près : le rapport n'en
        imprime qu'UN, sans écart ni proposition de révision."""
        ecart = self._ecart(Decimal('4808.3'))
        html = html_de_section({'resultat': {'ecart_devis': ecart}})
        self.assertIn('production-ecart-devis', html)
        self.assertEqual(html.count('4 808'), 1)
        self.assertIn('Production — devis DEV-202611-0071 et simulation de la pose', html)
        self.assertNotIn('Écart', html)
        self.assertNotIn('révision', html)

    def test_sans_production_aucune_phrase(self):
        """Pompage : aucune production au devis ⇒ aucun écart, jamais un 0."""
        self.assertIsNone(self._ecart(None))
        self.assertEqual(html_de_section({'resultat': {'ecart_devis': None}}).count('production-ecart-devis'), 0)

    def test_acal2035_devis_lie_sans_ecart_le_rapport_dit_le_motif(self):
        """ACAL2035 (D-ACAL-96) — devis envoyé lié, écart non calculé (garde ACAL1915) : la section Production
        imprime la phrase servie à l'écran, jamais la production du devis ni une ligne d'écart ; sans motif : rien.
        Rejeu 27 — la garde « autre conception » se dit sans le mot interne « resynchroniser »."""
        from apps.calepinage.services.documents.libelles_document import libelle

        for cle, motif in MOTIFS_ECART_DEVIS.items():
            with self.subTest(garde=cle):
                html = html_de_section({'resultat': {'ecart_devis': None, 'ecart_devis_motif': motif}})
                dit = libelle('prod_devis_lie_autre_conception', 'fr') if cle == 'a_resynchroniser' else motif
                self.assertIn('<p class="note note-ecart-devis-motif">%s</p>' % escape(dit), html)
                self.assertNotIn('resynchronis', html)
                self.assertNotIn('production-ecart-devis', html)
        self.assertNotIn('note-ecart-devis-motif', html_de_section({'resultat': {'ecart_devis_motif': ''}}))

    def test_acal2058_la_ligne_de_la_pose_porte_le_titre_de_l_ecran_fr_et_en(self):
        """ACAL2058 (D-ACAL-219, D-ACAL-269) — devis et simulation différents : la ligne du P50 de l'étude
        s'intitule comme l'écran Résultats, unité comprise, en français ET en anglais ; la valeur, la mention
        « borne haute », la ligne d'écart et le titre de la production du devis remis ne bougent pas. Sans base :
        l'exemple du contrat, lu tel quel."""
        exemple = CONTRAT['exemple_ecart_devis']
        incomplet = copy.deepcopy(exemple)
        incomplet['production']['total'].update(complete=False, mention='borne haute — 2 pertes non renseignées')
        attendus = {
            'fr': ('Production la première année (kWh/an)', '13 000', '+3,2 %',
                   'Production retenue par le devis DEV-202610-0042, déjà remise au client (kWh/an)'),
            'en': ('First-year production (kWh/year)', '13,000', '+3.2 %',
                   'Yield used by quote DEV-202610-0042, already given to the client (kWh/year)')}
        for langue, (titre, p50, ecart, titre_devis) in attendus.items():
            with self.subTest(langue=langue):
                html = html_de_section({'resultat': exemple, 'langue': langue})
                self.assertIn('<tr><th>%s</th><td>%s</td></tr>' % (titre, p50), html)
                self.assertIn('<th>%s</th>' % titre_devis, html)
                self.assertIn(ecart, html)
                for ancien in ('Production simulée de la pose', 'le chiffre le plus réaliste',
                               'Simulated yield of the layout', 'most realistic'):
                    self.assertNotIn(ancien, html)
                html = html_de_section({'resultat': incomplet, 'langue': langue})
                self.assertIn('<tr><th>%s</th><td>%s <span class="detail mention-borne-haute">borne haute — 2 pertes'
                              ' non renseignées</span></td></tr>' % (titre, p50), html)

    def test_d_acal_106_sans_droit_sur_les_devis_la_phrase_d_ecart_n_est_pas_servie(self):
        """``GET resultat/`` : la phrase d'écart du devis lié porte ses montants (« 9 229 MAD par an au devis »).
        Un compte qui ne lit pas les devis (le technicien) ne la reçoit pas ; le reste du bloc est inchangé."""
        from apps.calepinage.views.electrique import _sans_ecart_du_devis

        lie = {'devis': 71, 'reference': 'DEV-202611-0071', 'statut': 'envoye', 'a_jour': True,
               'ecart': "L'économie annuelle n'est pas la même : 9 229 MAD par an au devis, 8 141 pour la "
                        'conception du calepinage.'}
        servi = {'conception': {'option': 'sans', 'devis_lie': dict(lie)}, 'electrique': None}
        with mock.patch('apps.calepinage.services.devis.lit_les_devis', return_value=False):
            rendu = _sans_ecart_du_devis(servi, object())
        self.assertNotIn('MAD', repr(rendu))
        self.assertEqual(rendu['conception']['devis_lie'], {c: v for c, v in lie.items() if c != 'ecart'})
        self.assertEqual(servi['conception']['devis_lie'], lie)  # la réponse d'origine n'est pas mutée
        with mock.patch('apps.calepinage.services.devis.lit_les_devis', return_value=True):
            self.assertIs(_sans_ecart_du_devis(servi, object()), servi)
        self.assertEqual(_sans_ecart_du_devis({'conception': None}, object()), {'conception': None})


class EcartDevisMotifTest(SimpleTestCase):
    """ACAL1915 — un devis LIÉ sans écart servi : ``ecart_devis_motif`` dit la
    garde en cause, phrase du contrat (``acal1915_motifs``) mot pour mot ;
    jamais un silence. ``''`` sans devis lié ou quand l'écart est servi."""

    MOTIFS = CONTRAT['acal1915_motifs']

    def _lu(self, *, p50=4808.0, devis_id=71, devis=True, societe=3, a_jour=True,
            imprimee=True, production=Decimal('3628'), origine=None):
        trouve = (SimpleNamespace(pk=71, company_id=societe, reference='DEV-202611-0071')
                  if devis else None)
        calepinage = SimpleNamespace(devis_id=devis_id, company_id=3, company=SimpleNamespace(pk=3))
        with mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=trouve), \
                mock.patch('apps.ventes.selectors_calepinage._conception_a_jour', return_value=a_jour), \
                mock.patch('apps.ventes.selectors_calepinage.figure_stockee_imprimee', return_value=imprimee), \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           return_value={'production_annuelle_kwh': production, 'production_origine': origine}), \
                mock.patch('apps.ventes.quote_engine.builder.build_quote_data') as rendu:
            lu = _ecart_devis_et_motif(calepinage, p50)
        rendu.assert_not_called()
        return lu

    def test_devis_lie_sans_ecart_toujours_un_motif_du_contrat(self):
        cas = {'simulation': {'p50': None},
               'devis_introuvable': {'devis': False},
               'autre_societe': {'societe': 9},
               'a_resynchroniser': {'a_jour': False},
               'production_recalculee_au_rendu': {'imprimee': False},
               'sans_production': {'production': None},
               'production_nulle': {'production': Decimal('0')}}
        attendu = {'autre_societe': 'devis_introuvable', 'production_nulle': 'sans_production'}
        for nom, champs in cas.items():
            with self.subTest(cas=nom):
                ecart, motif = self._lu(**champs)
                self.assertIsNone(ecart)
                self.assertEqual(motif, self.MOTIFS[attendu.get(nom, nom)])

    def test_lot67_simulation_incomplete_motif_apres_les_autres_gardes(self):
        with mock.patch('apps.ventes.selectors.get_devis_by_pk',
                        return_value=SimpleNamespace(pk=71, company_id=3, reference='R', statut='envoye')), \
                mock.patch('apps.ventes.selectors_calepinage._conception_a_jour', return_value=True), \
                mock.patch('apps.ventes.selectors_calepinage.figure_stockee_imprimee', return_value=True), \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           return_value={'production_annuelle_kwh': Decimal('3628'), 'production_origine': None}):
            calepinage = SimpleNamespace(devis_id=71, company_id=3, company=SimpleNamespace(pk=3))
            self.assertEqual(_ecart_devis_et_motif(calepinage, 4808.0, complete=False),
                             (None, self.MOTIFS['simulation_incomplete']))
            self.assertIsNotNone(_ecart_devis_et_motif(calepinage, 4808.0, complete=True)[0])
        # ACAL2147 — un brouillon reprend le P50 du rapport : l'écart est servi, aucun motif.
        with mock.patch('apps.ventes.selectors.get_devis_by_pk',
                        return_value=SimpleNamespace(pk=71, company_id=3, reference='R', statut='brouillon')), \
                mock.patch('apps.ventes.selectors_calepinage._conception_a_jour', return_value=True), \
                mock.patch('apps.ventes.selectors_calepinage.figure_stockee_imprimee', return_value=True), \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           return_value={'production_annuelle_kwh': Decimal('3628'), 'production_origine': None}):
            ecart, motif = _ecart_devis_et_motif(calepinage, 4808.0, complete=False)
            self.assertEqual((ecart['production_devis_kwh'], motif), (3628.0, ''))
        # Une garde d'avant reste en tête (le devis sans production n'a rien à retenir).
        self.assertEqual(self._lu(production=None)[1], self.MOTIFS['sans_production'])

    def test_sans_devis_ou_ecart_servi_aucun_motif(self):
        self.assertEqual(self._lu(devis_id=None), (None, ''))
        ecart, motif = self._lu()
        self.assertEqual(ecart['production_devis_kwh'], 3628.0)
        self.assertEqual(motif, '')
        # Le seul cas qui compte au rendu reste celui de ``_ecart_devis``.
        self.assertEqual(set(ecart), set(CONTRAT['exemple_ecart_devis']['ecart_devis']))

    def test_rejeu24_production_de_l_etude_horaire_rangee_ecart_servi_au_rapport(self):
        """Lot 59 (ACAL2035, rejeu 24) — la production du devis vient de son étude heure par heure RANGÉE (celle
        que l'étape Résultats cite « Devis … envoyé le … : N kWh par an ») : l'écart est servi même quand la figure
        recalée n'est pas imprimée (ACAL1274), et le rapport nomme les deux productions, l'écart et la mention."""
        for origine in ('etude_horaire', 'etude_horaire_sans'):
            with self.subTest(origine=origine):
                ecart, motif = self._lu(imprimee=False, origine=origine)
                self.assertEqual(motif, '')
                self.assertEqual((ecart['production_devis_kwh'], ecart['p50_calepinage_kwh']), (3628.0, 4808.0))
        ecart['recu'], ecart['mention'] = True, MENTION_ECART_DEVIS
        html = html_de_section({'resultat': {'ecart_devis': ecart, 'production': {'total': {'p50_kwh': 4808.0}}}})
        for attendu in ('DEV-202611-0071', '3\u202f628', '4\u202f808', '+32,5', escape(MENTION_ECART_DEVIS)):
            self.assertIn(attendu, html)
        self.assertNotIn('note-ecart-devis-motif', html)
        self.assertEqual(self._lu(imprimee=False, origine='production_annuelle')[1],
                         self.MOTIFS['production_recalculee_au_rendu'])

    def test_reference_du_devis_lie_servie_sans_conception_complete(self):
        """Lot 22 — le devis lié est NOMMÉ à la racine (``devis_lie_reference``) même quand la conception n'est pas
        complète (``conception`` vaut alors ``null``) ; ``''`` sans devis lié."""
        lie = {'devis': 71, 'reference': 'DEV-202611-0071', 'statut': 'brouillon', 'a_jour': False}
        with mock.patch('apps.calepinage.services.equipements.devis_lie_et_pose', return_value=lie), \
                mock.patch('apps.calepinage.services.ecart_devis._ecart_devis_et_motif',
                           return_value=(None, self.MOTIFS['simulation'])):
            cles = cles_ecart_devis(SimpleNamespace(devis_id=71, company_id=3), None)
        self.assertEqual(cles['devis_lie_reference'], 'DEV-202611-0071')
        self.assertEqual(cles['ecart_devis_motif'], self.MOTIFS['simulation'])
        with mock.patch('apps.calepinage.services.equipements.devis_lie_et_pose', return_value=None):
            cles = cles_ecart_devis(SimpleNamespace(devis_id=None, company_id=3), None)
        self.assertEqual(cles['devis_lie_reference'], '')

    def test_p94_02_la_batterie_du_devis_que_la_simulation_ne_compte_pas_est_dite(self):
        """Le devis lié vend une batterie, la simulation n'en compte aucune : la clé du contrat est servie, mot pour
        mot. Rien à dire (batterie simulée, devis sans batterie ou d'une autre société, aucun taux) : clé absente."""
        from apps.calepinage.services.batterie_du_devis import GESTE_DESIGNER, GESTE_RELANCER
        from apps.calepinage.services.etapes.batterie import MOTIF_SANS_DECLARATION, MOTIF_SANS_STRATEGIE
        sans = {'autoconsommation': {'taux_couverture': 0.521}, 'batterie': {'motif_absence': MOTIF_SANS_DECLARATION}}
        avec = dict(sans, batterie={'groupes': [{'groupe': 'G1'}]})
        sans_taux = dict(sans, autoconsommation={'taux_couverture': None, 'motif_absence': 'Aucune courbe.'})

        def cles(blocs, elements=('panneau', 'batterie'), societe=3, devis_id=71, libres=()):
            devis = SimpleNamespace(pk=71, company_id=societe, reference='DEV-202611-0071', is_active=True)
            calepinage = SimpleNamespace(devis_id=devis_id, company_id=3)
            with mock.patch('apps.calepinage.services.equipements.devis_lie_et_pose', return_value=None), \
                    mock.patch('apps.calepinage.services.ecart_devis._ecart_devis_et_motif', return_value=(None, '')), \
                    mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=devis), \
                    mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis',
                               return_value=[{'element': e, 'produit': None if i in libres else i}
                                             for i, e in enumerate(elements, 1)]):
                return cles_ecart_devis(calepinage, None, blocs=blocs)

        sans_strategie = dict(sans, batterie={'motif_absence': MOTIF_SANS_STRATEGIE + ' Champ.'})
        for blocs in (sans, dict(sans, batterie=None), sans_strategie):
            self.assertEqual(cles(blocs)['batterie_du_devis_non_simulee'], CONTRAT['batterie_du_devis_non_simulee'])
        # Deux batteries de fiches différentes : la simulation compte la somme, relancer suffit.
        deux = cles(sans, elements=('batterie', 'batterie'))['batterie_du_devis_non_simulee']
        self.assertEqual(deux['geste'], GESTE_RELANCER)
        # Relancer n'y changerait rien : le geste dit quoi faire (une ligne sans fiche), ou pourquoi (fiche muette).
        libre = cles(sans, elements=('batterie', 'batterie'), libres=(2,))['batterie_du_devis_non_simulee']
        self.assertEqual(libre['geste'], GESTE_DESIGNER)
        muette = cles(dict(sans, batterie={'motif_absence': 'Fiche sans rendement.'}))['batterie_du_devis_non_simulee']
        self.assertEqual(muette['geste'], 'Fiche sans rendement.')
        for rien in (cles(avec), cles(sans_taux), cles(sans, elements=('panneau',)), cles(sans, societe=9),
                     cles(sans, devis_id=None), cles(None)):
            self.assertNotIn('batterie_du_devis_non_simulee', rien)

    def _batterie(self, servi, *, lignes=(('batterie', ''),), devis_id=71, option='avec', deux=False,
                  recu=True, societe=3):
        """``avec_batterie_du_devis`` sur un devis double : lié (``devis_id``), sinon le dernier reçu du lead."""
        from apps.calepinage.services.ecart_devis import avec_batterie_du_devis

        devis = SimpleNamespace(pk=71, company_id=societe, reference='DEV-202611-0071', is_active=True)
        calepinage = SimpleNamespace(devis_id=devis_id, company_id=3, lead_id=5, company=None)
        conception = {'devis': 71, 'recu': True, 'option': option, 'deux_options': deux}
        with mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=devis), \
                mock.patch('apps.ventes.selectors_calepinage.devis_lu_par_pk', return_value=devis), \
                mock.patch('apps.calepinage.services.devis_retenu.conception_du_devis_lie', return_value=conception), \
                mock.patch('apps.calepinage.services.devis_retenu._devis_recu_du_calepinage',
                           return_value=conception if recu else None), \
                mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis',
                           return_value=[{'element': e, 'variante': v, 'produit': i}
                                         for i, (e, v) in enumerate(lignes, 1)]):
            return avec_batterie_du_devis(servi, calepinage).get('batterie_du_devis')

    SANS_PART = {'simule': True, 'autoconsommation': {'taux_couverture': None, 'motif_absence': 'Aucune courbe.'},
                 'batterie': None}

    def test_r104_11_devis_lie_dite_sans_consommation(self):
        """Aucune part de la consommation : l'ancienne clé se tait, la nouvelle est servie, mot pour mot."""
        self.assertEqual(self._batterie(self.SANS_PART), CONTRAT['batterie_du_devis'])
        avec_part = dict(self.SANS_PART, autoconsommation={'taux_couverture': 0.52})
        self.assertEqual(self._batterie(avec_part), CONTRAT['batterie_du_devis'])

    def test_r104_11_devis_recu_du_lead_non_lie(self):
        dite = self._batterie(self.SANS_PART, devis_id=None)
        self.assertIs(dite['lie'], False)
        self.assertEqual(dite['phrase'], CONTRAT['batterie_du_devis']['phrase'])
        self.assertEqual(dite['geste'], CONTRAT['batterie_du_devis_option']['geste'])

    def test_r104_11_deux_options_jamais_affirmer_la_batterie_de_l_autre(self):
        """Option « sans » retenue : la batterie, marquée « avec » ou commune (devis « Les deux »), est une option."""
        for variante in ('avec', ''):
            self.assertEqual(self._batterie(self.SANS_PART, devis_id=None, option='sans', deux=True,
                                            lignes=(('batterie', variante),)), CONTRAT['batterie_du_devis_option'])
        self.assertIn('comporte une batterie', self._batterie(
            self.SANS_PART, option='avec', deux=True, lignes=(('batterie', 'avec'),))['phrase'])

    def test_r104_11_rien_a_dire_cle_absente(self):
        avec = dict(self.SANS_PART, batterie={'groupes': [{'groupe': 'G1'}]})
        for rien in (self._batterie(avec), self._batterie(dict(self.SANS_PART, simule=False)),
                     self._batterie(self.SANS_PART, lignes=(('panneau', ''),)),
                     self._batterie(self.SANS_PART, devis_id=None, recu=False),
                     self._batterie(self.SANS_PART, devis_id=None, societe=9),
                     self._batterie(self.SANS_PART, societe=9)):
            self.assertIsNone(rien)

    def test_r104_11_le_rapport_ne_change_pas(self):
        """Le rapport lit la clé d'avant ; la nouvelle ne lui parvient pas et n'y changerait aucune phrase."""
        from apps.calepinage.services.rapport import phrase_batterie_du_devis

        ancienne = {'batterie_du_devis_non_simulee': CONTRAT['batterie_du_devis_non_simulee']}
        neuve = {'batterie_du_devis': CONTRAT['batterie_du_devis']}
        self.assertEqual(phrase_batterie_du_devis(dict(ancienne, **neuve)), phrase_batterie_du_devis(ancienne))
        self.assertEqual(phrase_batterie_du_devis(neuve), phrase_batterie_du_devis({}))

    def test_r104_12_la_consommation_qui_n_est_pas_celle_du_devis_est_dite(self):
        """R104-12 — les deux consommations et leur champ d'origine, mot pour mot celui du contrat ; clé absente quand
        elles concordent, ou quand l'une des deux n'est pas connue. Le devis n'est pas modifié."""
        cle = 'consommation_autre_que_le_devis'
        saisie = {'courbe_origine': 'profil_mensuel', 'total_kwh': 5856.0, 'total_charges_kwh': 0.0}

        def servie(consommation=saisie, kwh=6120.0, source='facture_hiver', societe=3, params=None, lead=None, **blocs):
            etude = {'annuel': {'consommation_kwh': kwh}, 'source_consommation': source}
            devis = SimpleNamespace(pk=71, company_id=societe, reference='DEV-202611-0071', is_active=True,
                                    etude_params={'etude_horaire': etude, **(params or {})})
            avant = copy.deepcopy(devis.etude_params)
            with mock.patch('apps.calepinage.services.equipements.devis_lie_et_pose', return_value=None), \
                    mock.patch('apps.calepinage.services.ecart_devis._ecart_devis_et_motif', return_value=(None, '')), \
                    mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=devis), \
                    mock.patch('apps.calepinage.services.consommation._lire_lead', return_value=lead), \
                    mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis', return_value=[]):
                rendu = cles_ecart_devis(SimpleNamespace(devis_id=71, company_id=3, company=None, lead_id=8), None,
                                         blocs={'consommation': consommation, **blocs})
            self.assertEqual(devis.etude_params, avant)
            return rendu.get(cle)

        self.assertEqual(servie(), CONTRAT[cle])
        # Chaque origine a son champ, du côté du devis puis du côté du calepinage.
        deux = {'factures_hiver_ete': {'hiver_mad': 900, 'ete_mad': 700}}
        for source, params, champ in (
                ('kwh_mensuels_saisis', None, 'douze mois de consommation saisis au devis'),
                ('kwh_mensuel_saisi', None, 'fiche du lead : consommation mensuelle déclarée (kWh)'),
                ('factures_mensuelles_reelles', None, 'douze factures saisies au devis'),
                ('facture_hiver_ete', None, "fiche du lead : facture d'hiver et facture d'été"),
                ('facture_hiver_ete', deux, "facture d'hiver et facture d'été saisies au devis"),
                ('facture_hiver', deux, "facture d'hiver saisie au devis"),
                ('inconnue', None, 'étude du devis')):
            self.assertIn("au devis DEV-202611-0071, d'après « %s »." % champ,
                          servie(source=source, params=params)['phrase'])
        lead = SimpleNamespace(ete_differente=False)
        self.assertIn("au calepinage, d'après « fiche du lead : facture d'hiver » ;", servie(
            dict(saisie, courbe_origine='facture_lead'), source='kwh_mensuels_saisis', lead=lead)['phrase'])
        self.assertIn("au calepinage, d'après « conception du lead » ;", servie(
            dict(saisie, courbe_origine='layout'),
            autoconsommation={'consommation_de_la_conception': {'version': 2}})['phrase'])
        # Les appareils ajoutés au calepinage expliquent l'écart : dits.
        charge = servie(dict(saisie, total_kwh=8120.0, total_charges_kwh=2000.0))
        self.assertIn('dont 2\u202f000 kWh d’appareils ajoutés', charge['phrase'])
        # Rien à dire : même consommation (arrondi, année bissextile), valeur inconnue, autre société, météo courte.
        for rien in (servie(kwh=5856.4), servie(dict(saisie, total_kwh=6136.8)), servie(kwh=None), servie(None),
                     servie(dict(saisie, total_kwh=None)), servie(societe=9),
                     servie(production={'total': {'portee': 'periode_partielle', 'mois_couverts': [1, 2, 3]}})):
            self.assertIsNone(rien)

    def test_le_contrat_porte_la_cle_dans_chaque_exemple(self):
        for etat in ('exemple', 'exemple_perime', 'exemple_vide', 'exemple_ecart_devis'):
            self.assertEqual(CONTRAT[etat]['ecart_devis_motif'], '', etat)
            self.assertEqual(CONTRAT[etat]['devis_lie_reference'], '', etat)
        self.assertEqual(CONTRAT['acal1915_ecart_devis_motif']['devis_lie_reference'], 'DEV-202611-0071')
        fragment = CONTRAT['acal1915_ecart_devis_motif']
        self.assertIsNone(fragment['ecart_devis'])
        self.assertIn(fragment['ecart_devis_motif'], self.MOTIFS.values())


class EcartDevisUneSourceTest(SimpleTestCase):
    """Lot 57 (rejeu 24) — la production du devis comparée au P50 est CELLE que l'étape Résultats cite
    (« Devis … envoyé le … : N kWh par an », ``conception_retenue_du_devis``) : un ANCIEN devis qui la range
    dans son étude horaire, champ ``production_annuelle`` vide, a son écart ; sans production nulle part, le
    motif « non calculé » et aucune phrase ne cite de kWh ; un devis récent est inchangé. Sans base : devis
    double, sélecteurs de ventes réels."""

    def _servi(self, etude_params, p50=5771.0):
        from apps.ventes.selectors_calepinage import conception_retenue_du_devis

        devis = SimpleNamespace(pk=71, company_id=3, reference='DEV-202611-0071', statut='envoye',
                                mode_installation='residentiel', etude_params=etude_params,
                                roof_layout={}, electrical_design=None)
        calepinage = SimpleNamespace(devis_id=71, company_id=3, company=SimpleNamespace(pk=3))
        en_base = mock.MagicMock()
        en_base.filter.return_value.first.return_value = devis
        with mock.patch('apps.ventes.selectors.get_devis_by_pk', return_value=devis), \
                mock.patch('apps.ventes.selectors_calepinage._conception_a_jour', return_value=True), \
                mock.patch.object(Devis, 'objects', en_base), \
                mock.patch('apps.ventes.selectors_calepinage.conception_retenue_du_devis_id',
                           side_effect=lambda *_: conception_retenue_du_devis(devis, lignes=[])), \
                mock.patch('apps.ventes.quote_engine.builder.build_quote_data') as rendu:
            ecart, motif = _ecart_devis_et_motif(calepinage, p50)
            cite = conception_retenue_du_devis(devis, lignes=[])['production_annuelle_kwh']
        rendu.assert_not_called()
        return ecart, motif, cite

    def test_ancien_devis_production_dans_l_etude_l_ecart_est_calcule(self):
        ecart, motif, cite = self._servi({'etude_horaire': {'annuel': {'production_kwh': 6157}}})
        self.assertEqual(cite, 6157.0)
        self.assertEqual(motif, '')
        self.assertEqual((ecart['production_devis_kwh'], ecart['p50_calepinage_kwh']), (cite, 5771.0))
        self.assertEqual(ecart['ecart_pct'], round((5771 - 6157) / 6157 * 100, 1))

    def test_sans_production_nulle_part_non_calcule_et_aucun_chiffre(self):
        ecart, motif, cite = self._servi({})
        self.assertIsNone(ecart)
        self.assertIsNone(cite)
        self.assertEqual(motif, MOTIFS_ECART_DEVIS['sans_production'])
        self.assertFalse(any(c.isdigit() for c in motif))

    def test_devis_recent_champ_rempli_inchange(self):
        ecart, motif, cite = self._servi({'production_annuelle': PRODUCTION_DEVIS, 'production_source': 'saisie'})
        self.assertEqual(motif, '')
        self.assertEqual(ecart['production_devis_kwh'], float(PRODUCTION_DEVIS))
        self.assertEqual(cite, float(PRODUCTION_DEVIS))


class PariteLead1742Test(BaseMateriel):
    """ACAL2017 (C4-E5, PARITÉ) — le lead 1742 rejoué en fabrique, dans SA vérité : résidentiel,
    deux options, conception rangée à 35 panneaux de 710 Wc (option « sans », onduleur HYBRIDE de
    12 kW à capacité publiée de 18 kWc, chaînes de 12), pose réelle de 24 panneaux (17,04 kWc :
    dans les 18 kWc publiés). Le calepinage lit la cible, le matériel et la chaîne de la
    conception : 35, l'hybride de l'option « sans », 12, aucun « contre 16 » — sur un BROUILLON,
    SANS devis et avec le devis ENVOYÉ, à l'identique.

    Revue E6 m4 — le test d'avant (capacité relevée à 30, cas du devis envoyé retiré, état jugé
    par ``assertNotEqual``) est rétabli. Les verdicts rangés sont ceux que le moteur juge pour SA
    conception (``porte_calepinage.verdicts_electriques`` sur 35 panneaux, 24,85 kWc), rangés
    par l'écrivain du modèle. Le contrôle de ratio de « Prêt à envoyer ? » doit juger la POSE
    réelle : « ok » (aucune alerte 1,50 nulle part, vérifié dès aujourd'hui) — c'est l'item M4
    de la lane du moteur (``pret_a_envoyer.py``), d'où le seul test marqué « échec attendu »."""

    def setUp(self):
        super().setUp()
        from apps.ventes.conception.porte_calepinage import verdicts_electriques
        from apps.ventes.models import ConceptionLead

        self.hybride = self._produit(
            nom='Onduleur hybride Deye 12 kW', type_fiche='onduleur', ond_n_mppt=2, ond_mppt_v_min=160.0,
            ond_mppt_v_max=950.0, ond_v_max_abs=1100.0, ond_i_max_mppt_a=26.0, ond_ac_kw=12.0, ond_phases=3,
            ond_dc_max_kwc=Decimal('18'))
        hybride = {'produit': self.hybride.pk, 'designation': self.hybride.nom, 'quantite': 1}
        chaines = [{'nb_modules': 12, 'conforme': True}] * 2 + [{'nb_modules': 11, 'conforme': True}]
        design = {'ratio_dc_ac': 2.07, 'chaines': chaines,
                  'materiel': {'onduleur': {'designation': self.hybride.nom, 'ac_kw': 12.0}}}
        verdicts = {'valeur': verdicts_electriques(self.company, design, [hybride], 24.85),
                    'unite': None, 'source': 'moteur'}
        option = dict(_valeurs(35, watt=710, module=self.module_devis.nom, module_produit=self.module_devis.pk,
                               onduleur=hybride, longueur=12), verdicts=verdicts)
        self.option_sans = option
        ConceptionLead.ranger(
            lead=self.lead, etat='complet', refus=None, marche='residentiel', option_retenue='sans',
            valeurs={'sans': option, 'avec': option}, blocs={}, entrees_utilisees={}, suppositions=[],
            empreinte='c' * 64, empreinte_pose='', niveau_regles=14, version_moteur='moteur-unique-1',
            declencheur={'raison': 'remplissage', 'champs': [], 'origine': 'remplissage'})

    def _cas(self):
        """Les trois cas du lead 1742 : ``{nom: devis}`` — brouillon, aucun devis, devis ENVOYÉ."""
        envoye = self._devis(self.module_devis, self.hybride)
        Devis.objects.filter(pk=envoye.pk).update(statut=Devis.Statut.ENVOYE, reference='DEV-ACAL56-2')
        return {'brouillon': self._devis(self.module_devis, self.hybride), 'sans_devis': None,
                'envoye': Devis.objects.get(pk=envoye.pk)}

    def _lu(self, devis):
        """``(cible, onduleur, provenance, longueur de référence)``, le contrôle de ratio, le texte servi."""
        from apps.calepinage.services.devis import _cible_du_calepinage
        from apps.calepinage.services.electrique import resoudre_materiel
        from apps.calepinage.services.pret_a_envoyer import controles_electriques

        calepinage = self._calepinage(devis=devis)
        calepinage.roof_layout = copy.deepcopy(LAYOUT_1742)
        calepinage.save(update_fields=['roof_layout'])
        cible = _cible_du_calepinage(calepinage)
        materiel = resoudre_materiel(self.company, {}, calepinage=calepinage)
        servi = resultat_calepinage(calepinage)
        ratio = next(c for c in controles_electriques(calepinage) if c['code'] == 'ratio_dc_ac')
        return ((cible['panneaux'], materiel['produits']['onduleur'], materiel['provenances']['onduleur'],
                 servi['longueur_chaine']['longueur_dossier']), ratio,
                json.dumps([servi, ratio], ensure_ascii=False, default=str))

    def test_lead_1742_trente_cinq_hybride_chaines_de_douze_sans_seize_ni_1_50(self):
        for cas, devis in self._cas().items():
            with self.subTest(cas=cas):
                lu, _ratio, texte = self._lu(devis)
                self.assertEqual(lu, (35, self.hybride.pk, 'moteur', 12))
                self.assertNotIn('contre 16', texte)
                self.assertNotIn('1,50', texte)

    def test_acal2017_l_onduleur_lu_est_celui_de_l_option_sans_pas_de_l_avec_ni_du_devis(self):
        """ACAL2017 — la fabrique 1742 sert l'onduleur de l'option « sans », pas celui d'« avec » ni du devis."""
        from apps.ventes.models import ConceptionLead

        autre = {'produit': self.onduleur.pk, 'designation': self.onduleur.nom, 'quantite': 1}
        avec = dict(_valeurs(35, watt=710, module=self.module_devis.nom, module_produit=self.module_devis.pk,
                             onduleur=autre, longueur=12), verdicts=self.option_sans['verdicts'])
        ConceptionLead.ranger(
            lead=self.lead, etat='complet', refus=None, marche='residentiel', option_retenue='sans',
            valeurs={'sans': self.option_sans, 'avec': avec}, blocs={}, entrees_utilisees={}, suppositions=[],
            empreinte='d' * 64, empreinte_pose='', niveau_regles=14, version_moteur='moteur-unique-1',
            declencheur={'raison': 'remplissage', 'champs': [], 'origine': 'remplissage'})
        self.assertNotEqual(self.onduleur.pk, self.hybride.pk)
        lu, _ratio, texte = self._lu(self._devis(self.module_devis, self.onduleur))
        self.assertEqual(lu, (35, self.hybride.pk, 'moteur', 12))
        self.assertNotIn('contre 16', texte)
        self.assertNotIn('1,50', texte)

    def test_lead_1742_ratio_juge_pour_la_pose_reelle_ok(self):
        for cas, devis in self._cas().items():
            with self.subTest(cas=cas):
                _lu, ratio, _texte = self._lu(devis)
                self.assertEqual(ratio['etat'], 'ok', ratio)


class ListeDesDevisCasCTest(SimpleTestCase):
    """Lot 69 (cas C) — ``lister_devis_deux_productions.ligne_c`` liste le devis dont le document porte un
    champ au sol : le kWc lu par la resynchronisation (toit seul, 6,6) et le kWc installé lu par
    ``geometrie.lire_layout`` (toit + sol, 16,5) ; l'écart de prix TTC reste vide, motif dit. Un document toit
    seul n'est pas listé. Pur : aucune base, rien de doublé."""

    TOIT_ET_SOL = {
        'scenario': 'reseau', 'panelWatt': 550,
        'zones': [{'id': 'z1', 'label': 'Pan sud',
                   'geometry': {'count': 12, 'kwc': 6.6, 'azimuthDeg': 180, 'tiltDeg': 30}}],
        'result': {'panels': 12, 'kwc': 6.6},
        'poseSurfaces': [{'id': 'TERRAIN', 'kind': 'sol', 'label': 'Champ au sol', 'moduleWc': 550,
                          'rowAzimuthDeg': 180, 'tiltDeg': 25, 'engine': {'modules': 18}}],
    }

    def test_acal2149_option_batterie_onduleur_du_moteur_contre_onduleur_du_calepinage(self):
        """ACAL2149 (décision B, D-ACAL-311) — devis à option batterie : listé quand l'onduleur du moteur
        n'est pas celui que lit le calepinage ; la valeur future n'est donnée que sur une simulation à jour."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import (
            MOTIF_B_NON_SIMULE, lignes_du_devis,
        )

        module = 'apps.calepinage.management.commands.lister_devis_deux_productions.'
        base = 'apps.calepinage.selectors_devis.'
        calepinage = SimpleNamespace(pk=7, company_id=1, company=SimpleNamespace(pk=1))
        devis = {'devis': 5, 'reference': 'DEV-5', 'statut': 'envoye', 'date_envoi': None,
                 'onduleur_du_moteur': 11}

        def lire(option, du_calepinage, perime=False):
            with mock.patch(base + 'devis_et_onduleur_du_moteur', return_value=devis), \
                    mock.patch(base + 'conception_retenue_du_devis_id',
                               return_value=dict(option, production_annuelle_kwh=10000.0)), \
                    mock.patch(base + 'productible_pose_servi',
                               return_value={'p50_kwh': 9000.0, 'complete': True, 'perime': perime}), \
                    mock.patch(base + 'tolerance_kwc_calepinage', return_value=0.1), \
                    mock.patch(base + 'devis_lu_par_pk', return_value=None), \
                    mock.patch(module + '_onduleur_lu_par_le_calepinage', return_value=du_calepinage):
                return lignes_du_devis(5, calepinage)

        for option in ({'option': 'avec'}, {'option': 'sans', 'deux_options': True}):
            with self.subTest(option=option):
                [ligne] = lire(option, 22)
                self.assertEqual((ligne['cas'], float(ligne['valeur_actuelle_kwh']),
                                  float(ligne['valeur_future_kwh'])), ('B', 10000.0, 9000.0))
                self.assertEqual(ligne['motif'], 'onduleur du moteur 11, onduleur lu par le calepinage 22')
        [perimee] = lire({'option': 'avec'}, 22, perime=True)
        self.assertEqual(perimee['valeur_future_kwh'], '')
        self.assertIn(MOTIF_B_NON_SIMULE, perimee['motif'])
        self.assertEqual(lire({'option': 'avec'}, 11), [])  # même onduleur : rien à lister
        self.assertEqual(lire({'option': 'sans'}, 22), [])  # sans option batterie : rien

    def test_toit_et_sol_liste_les_deux_kwc_sans_prix_invente(self):
        from apps.calepinage.management.commands.lister_devis_deux_productions import (
            COLONNES, MOTIF_C_SANS_PRIX, ligne_c,
        )

        ligne = ligne_c({'devis': 7, 'reference': 'DEV-7'}, copy.deepcopy(self.TOIT_ET_SOL))
        self.assertEqual((ligne['cas'], ligne['kwc_actuel'], ligne['kwc_juste'], ligne['ecart_prix_ttc']),
                         ('C', 6.6, 16.5, ''))
        self.assertIn(MOTIF_C_SANS_PRIX, ligne['motif'])
        self.assertTrue(set(ligne) <= set(COLONNES), set(ligne) - set(COLONNES))

    def test_acal2147_change_au_rendu_et_resume(self):
        """ACAL2147 — double contrôle pur : seul le brouillon servi change au rendu ; signé, envoyé,
        accepté gardent leur rendu ; la fin de sortie compte et nomme le plus grand écart (valeur absolue)."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import (
            COLONNES, change_au_rendu, resume,
        )
        self.assertIn('change_au_rendu', COLONNES)
        self.assertEqual(change_au_rendu('brouillon', {'servie': True, 'signe': False}), 'oui')
        self.assertEqual(change_au_rendu('brouillon', {'servie': False, 'motif': 'kWc différent'}),
                         'non : kWc différent')
        self.assertEqual(change_au_rendu('accepte', {'servie': True, 'signe': True}), 'non : devis signé, rendu figé')
        self.assertTrue(change_au_rendu('envoye', {'servie': True}).startswith('non : devis envoye'))
        self.assertEqual(change_au_rendu('brouillon', None), 'non : devis introuvable dans la société')
        lignes = [{'devis': 7, 'reference': 'DEV-7', 'cas': 'A', 'ecart_pct': '12.5', 'change_au_rendu': 'oui',
                   'valeur_actuelle_kwh': '100', 'valeur_future_kwh': '112.5'},
                  {'devis': 8, 'reference': 'DEV-8', 'cas': 'A', 'ecart_pct': '-30.0', 'change_au_rendu': 'non : x',
                   'valeur_actuelle_kwh': '100', 'valeur_future_kwh': '70'},
                  {'devis': 9, 'cas': 'C', 'ecart_pct': ''}]
        self.assertEqual(resume(lignes), [
            'total : 3 ligne(s) (A : 2, C : 1)',
            'devis dont la production change au prochain rendu : 1 (7)',
            'plus grand écart : -30.0 % (devis 8, DEV-8, cas A, 100 -> 70 kWh)'])
        self.assertEqual(resume([])[-1], 'plus grand écart : aucun écart chiffré')

    def test_devis_en_erreur_dit_son_type_et_est_compte_a_part(self):
        """Lot 69 — une erreur sur un devis s'affiche avec son type et sa première ligne utile ; le résumé compte
        les devis non lus à part (la liste est alors incomplète), hors du total par cas."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import motif_d_erreur, resume

        self.assertEqual(motif_d_erreur(RecursionError('maximum recursion depth exceeded\nsuite')),
                         'RecursionError : maximum recursion depth exceeded')
        self.assertEqual(motif_d_erreur(ValueError('\n  premier mot utile  \nautre')), 'ValueError : premier mot utile')
        self.assertTrue(len(motif_d_erreur(KeyError('x' * 500))) < 230)
        try:
            raise RuntimeError()
        except RuntimeError as vide:
            self.assertRegex(motif_d_erreur(vide), r'^RuntimeError : à test_acal_ecart_devis\.py:\d+$')
        lignes = [{'devis': 7, 'cas': 'A', 'ecart_pct': '10.0', 'valeur_actuelle_kwh': '1', 'valeur_future_kwh': '2'},
                  {'devis': 8, 'cas': 'erreur', 'motif': 'RecursionError : x'},
                  {'devis': 9, 'cas': 'erreur', 'motif': 'ValueError : y'}]
        fin = resume(lignes)
        self.assertEqual(fin[0], '2 devis non lus (8, 9) : la liste est incomplète')
        self.assertEqual(fin[1], 'total : 1 ligne(s) (A : 1)')

    def test_toit_seul_ou_surfaces_vides_non_liste(self):
        from apps.calepinage.management.commands.lister_devis_deux_productions import ligne_c

        toit_seul = {cle: v for cle, v in self.TOIT_ET_SOL.items() if cle != 'poseSurfaces'}
        self.assertIsNone(ligne_c({'devis': 7}, toit_seul))
        self.assertIsNone(ligne_c({'devis': 7}, dict(toit_seul, poseSurfaces=[])))
        self.assertIsNone(ligne_c({'devis': 7}, None))

    def test_surface_au_sol_sans_puissance_module_kwc_juste_vide(self):
        from apps.calepinage.management.commands.lister_devis_deux_productions import (
            MOTIF_C_KWC_INCONNU, ligne_c,
        )

        layout = copy.deepcopy(self.TOIT_ET_SOL)
        del layout['poseSurfaces'][0]['moduleWc']
        ligne = ligne_c({'devis': 7}, layout)
        self.assertEqual((ligne['kwc_actuel'], ligne['kwc_juste']), (6.6, ''))
        self.assertIn(MOTIF_C_KWC_INCONNU, ligne['motif'])

    def test_pan_existant_compte_par_la_racine_est_liste(self):
        """Lot 69 (critique, point 7) — 6,6 kWc vendus + un pan « existant » de 5,5 kWc : la resynchronisation
        lisait 12,1 (``result`` racine), elle lit 6,6 ; le devis est listé, sans surface au sol."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import ligne_c

        existant = {'id': 'z2', 'label': 'Pan est', 'existant': True,
                    'geometry': {'count': 10, 'kwc': 5.5, 'azimuthDeg': 90, 'tiltDeg': 30}}
        layout = {'scenario': 'reseau', 'panelWatt': 550,
                  'zones': [copy.deepcopy(self.TOIT_ET_SOL['zones'][0]), existant],
                  'result': {'panels': 22, 'kwc': 12.1}}
        ligne = ligne_c({'devis': 7}, layout)
        self.assertEqual((ligne['cas'], ligne['kwc_actuel'], ligne['kwc_juste']), ('C', 12.1, 6.6))


class GardeProductionNulleTest(SimpleTestCase):
    """Lot 70 (garde de récursion de ``selectors_devis.production_nulle_du_calepinage``) — servir le résultat relit la
    conception, qui relit la production nulle (``ventes/selectors_conception.py:139`` → ``:121`` →
    ``ventes/conception/porte_calepinage.py:501-503``). La boucle est montée ici : ``resultat_servi`` rappelle
    ``production_nulle_du_calepinage`` du MÊME calepinage. Sans la garde : RecursionError. Pur : aucune base."""

    RAISON = 'Onduleur trop petit pour le champ'
    SERVI = {'production': {'total': {'p50_kwh': 0}},
             'electrique': {'verdicts': [{'conforme': False, 'raison': 'Onduleur trop petit pour le champ'}]}}

    def _calepinage(self, pk=7):
        return SimpleNamespace(pk=pk, company_id=1, company=SimpleNamespace(pk=1),
                               resultat={'production': {'total': {'p50_kwh': 0}}}, roof_layout=None)

    def _servi_qui_relit_la_production_nulle(self, appels, relus):
        from apps.calepinage.selectors_devis import production_nulle_du_calepinage

        def servi(calepinage, variante=None):
            appels.append(calepinage.pk)
            relus.append(production_nulle_du_calepinage(calepinage))  # la lecture de la conception
            return copy.deepcopy(self.SERVI)
        return servi

    def test_la_boucle_ne_recurse_pas_et_la_valeur_rendue_est_coherente(self):
        from apps.calepinage.selectors_devis import _PRODUCTION_NULLE_EN_COURS, production_nulle_du_calepinage

        calepinage, appels, relus = self._calepinage(), [], []
        with mock.patch('apps.calepinage.selectors_devis.resultat_servi',
                        side_effect=self._servi_qui_relit_la_production_nulle(appels, relus)):
            rendu = production_nulle_du_calepinage(calepinage)
            rendu_encore = production_nulle_du_calepinage(calepinage)  # la garde est relâchée après la lecture
        self.assertEqual(rendu, {'raisons': [self.RAISON]})
        self.assertEqual(rendu_encore, rendu)
        self.assertEqual(appels, [7, 7])  # le résultat n'est servi qu'une fois par appel extérieur
        self.assertEqual(relus, [{'raisons': []}, {'raisons': []}])  # relue : pose nulle, sans raisons
        self.assertEqual(_PRODUCTION_NULLE_EN_COURS.get(), frozenset())

    def test_une_pose_qui_produit_ne_sert_rien(self):
        from apps.calepinage.selectors_devis import production_nulle_du_calepinage

        calepinage = self._calepinage()
        calepinage.resultat = {'production': {'total': {'p50_kwh': 9000}}}
        with mock.patch('apps.calepinage.selectors_devis.resultat_servi') as servi:
            self.assertIsNone(production_nulle_du_calepinage(calepinage))
        servi.assert_not_called()

    def test_la_commande_liste_le_devis_au_lieu_de_tomber(self):
        """``lignes_du_devis`` (corps de ``lister_devis_deux_productions``) lit la conception retenue puis le
        productible servi : les deux relisent la production nulle de la même pose. Le devis est LISTÉ (cas A),
        pas remplacé par une ligne ``erreur`` « RecursionError ».

        ACAL2149 (lot 69, pa1-liste) — sous la liste, la production nulle relit la publication SANS ses lectures
        croisées (``publication_croisee=False``) : jamais ``resultat_servi`` entier, dont l'état de la simulation
        automatique peut mettre une relance du lead en file. Les raisons de la pose nulle restent les mêmes."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import lignes_du_devis
        from apps.calepinage.selectors_devis import production_nulle_du_calepinage

        calepinage, croisees, relus, raisons = self._calepinage(), [], [], []

        def publication(calepinage, **options):  # la publication relit la conception, donc la production nulle
            croisees.append(options.get('publication_croisee', True))
            relus.append(production_nulle_du_calepinage(calepinage))
            return copy.deepcopy(self.SERVI)

        def conception_retenue(devis_id, company):
            raisons.append(production_nulle_du_calepinage(calepinage))
            return {'option': 'sans', 'production_annuelle_kwh': 10000.0}

        def productible(devis_id, company, **kw):
            raisons.append(production_nulle_du_calepinage(calepinage))
            return {'p50_kwh': 12000.0, 'complete': False, 'motif': 'pertes incomplètes'}

        devis = {'devis': 5, 'reference': 'DEV-5', 'statut': 'brouillon', 'date_envoi': None,
                 'onduleur_du_moteur': None}
        base = 'apps.calepinage.selectors_devis.'
        with mock.patch(base + 'resultat_servi', side_effect=AssertionError('publication entière en liste')), \
                mock.patch('apps.calepinage.services.electrique.resultat_calepinage', side_effect=publication), \
                mock.patch(base + 'devis_et_onduleur_du_moteur', return_value=devis), \
                mock.patch(base + 'conception_retenue_du_devis_id', side_effect=conception_retenue), \
                mock.patch(base + 'productible_pose_servi', side_effect=productible), \
                mock.patch(base + 'tolerance_kwc_calepinage', return_value=0.1), \
                mock.patch(base + 'production_annoncee_du_devis', return_value={'servie': True, 'signe': False}), \
                mock.patch(base + 'devis_lu_par_pk', return_value=None):
            lignes = lignes_du_devis(5, calepinage)
        self.assertEqual([(ligne['devis'], ligne['cas']) for ligne in lignes], [(5, 'A')])
        self.assertEqual(float(lignes[0]['valeur_actuelle_kwh']), 10000.0)
        self.assertEqual(float(lignes[0]['valeur_future_kwh']), 12000.0)
        self.assertEqual(croisees, [False, False])  # une lecture par appel extérieur, sans lectures croisées
        self.assertEqual(relus, [{'raisons': []}, {'raisons': []}])  # la boucle est coupée au 2e tour
        self.assertEqual(raisons, [{'raisons': [self.RAISON]}] * 2)  # mêmes raisons que la lecture complète

    def test_la_commande_lit_le_productible_seul_jamais_la_publication_entiere(self):
        """R1 (lot 69, ombrage-envoi) — ``lignes_du_devis`` lit le productible et la production annoncée sous
        ``productible_seul`` (``production_servie_seule``) : jamais l'état de la simulation automatique de
        ``resultat_servi``, qui peut mettre une relance du lead en file pendant une commande en lecture."""
        from apps.calepinage.management.commands.lister_devis_deux_productions import lignes_du_devis
        from apps.calepinage.selectors_devis import _PRODUCTIBLE_SEUL

        vu = []
        devis = {'devis': 5, 'reference': 'DEV-5', 'statut': 'brouillon', 'date_envoi': None,
                 'onduleur_du_moteur': None}
        base = 'apps.calepinage.selectors_devis.'
        with mock.patch(base + 'devis_et_onduleur_du_moteur', return_value=devis), \
                mock.patch(base + 'conception_retenue_du_devis_id',
                           return_value={'option': 'sans', 'production_annuelle_kwh': 10000.0}), \
                mock.patch(base + 'productible_pose_servi', side_effect=lambda *a, **k: vu.append(
                    _PRODUCTIBLE_SEUL.get()) or {'p50_kwh': 12000.0, 'complete': False, 'motif': 'x'}), \
                mock.patch(base + 'tolerance_kwc_calepinage', return_value=0.1), \
                mock.patch(base + 'production_annoncee_du_devis', side_effect=lambda *a: vu.append(
                    _PRODUCTIBLE_SEUL.get()) or {'servie': True, 'signe': False}), \
                mock.patch(base + 'devis_lu_par_pk', return_value=None):
            lignes = lignes_du_devis(5, self._calepinage())
        self.assertEqual([ligne['cas'] for ligne in lignes], ['A'])
        self.assertEqual(vu, [True, True])
        self.assertFalse(_PRODUCTIBLE_SEUL.get())  # rendu après la lecture

    def test_le_materiel_de_la_conception_lu_par_le_productible_ne_met_aucune_relance_en_file(self):
        """Lot 69 (ecretage-fige, point 3) — hors des lectures croisées coupées par ``productible_seul``, le
        productible relit le matériel de la conception (``electrique.resoudre_materiel`` →
        ``equipements.materiel_de_la_conception`` → ``devis_retenu.conception_du_calepinage``). Sans version rangée
        du lead, cette porte mettait le premier calcul en file : la commande en lecture n'en met AUCUN (ni tâche, ni
        marqueur de cache), que la conception rangée soit absente (« premier calcul ») ou PÉRIMÉE (filet ADEV140).

        ``productible_pose_servi`` n'est PAS doublé : seuls la lecture de la ligne, le calcul lourd de la publication
        (``electrique.resultat_calepinage``, dont le doublure appelle le VRAI ``resoudre_materiel``) et la ligne de
        version sont remplacés ; ``conception_ou_calcul``, ``_perimee`` et ``receivers.mettre_en_file`` sont réels."""
        from authentication.models import Company

        from apps.calepinage.management.commands.lister_devis_deux_productions import lignes_du_devis
        from apps.calepinage.services import electrique
        from apps.ventes import selectors_conception

        perimee_reelle, resoudre_reel = selectors_conception._perimee, electrique.resoudre_materiel
        version = SimpleNamespace(pk=3, company_id=1, lead_id=42, calepinage_id=None, empreinte='ancienne')

        def forme(version, suivi_des_devis=True, peremption=True):  # le seul champ lu ici : ``perimee`` (l. 137)
            return {'etat': 'incomplet', 'valeurs': {},
                    'perimee': perimee_reelle(version) if peremption else False}

        def publication(calepinage, **options):
            resoudre_reel(calepinage.company, {}, calepinage=calepinage)
            return {'calepinage': calepinage.pk, 'simule': True, 'simulation_perimee': False,
                    'production': {'total': {'kwc': 7.2, 'p50_kwh': 12000.0, 'complete': False}}}

        devis = {'devis': 5, 'reference': 'DEV-5', 'statut': 'brouillon', 'date_envoi': None,
                 'onduleur_du_moteur': None}
        base, conception = 'apps.calepinage.selectors_devis.', 'apps.ventes.selectors_conception.'
        for cas, rangee in (('absente', None), ('perimee', version)):
            calepinage = SimpleNamespace(pk=7, lead_id=42, company=Company(pk=1), company_id=1, devis_id=99,
                                         appel_offre_id=None, roof_layout=None, resultat={})
            versions = mock.Mock()
            versions.return_value.filter.return_value.select_related.return_value.first.return_value = rangee
            with self.subTest(conception=cas), \
                    mock.patch(base + 'devis_et_onduleur_du_moteur', return_value=devis), \
                    mock.patch(base + 'conception_retenue_du_devis_id',
                               return_value={'option': 'sans', 'production_annuelle_kwh': 10000.0}), \
                    mock.patch(base + '_calepinage_lisible_pour_devis', return_value=calepinage), \
                    mock.patch(base + 'variante_portant_le_devis', return_value=None), \
                    mock.patch(base + 'tolerance_kwc_calepinage', return_value=0.1), \
                    mock.patch(base + 'production_annoncee_du_devis', return_value={'servie': True, 'signe': False}), \
                    mock.patch(base + 'devis_lu_par_pk', return_value=None), \
                    mock.patch.object(electrique, 'resultat_calepinage', side_effect=publication), \
                    mock.patch('apps.stock.selectors.get_produit_scoped', return_value=None), \
                    mock.patch(conception + '_versions', versions), \
                    mock.patch(conception + '_forme', side_effect=forme), \
                    mock.patch(conception + '_empreinte_des_entrees', return_value='nouvelle'), \
                    mock.patch('apps.ventes.tasks.task_relancer_conception') as tache, \
                    mock.patch('django.core.cache.cache') as cache:
                cache.add.return_value = True
                lignes = lignes_du_devis(5, calepinage)
                self.assertEqual([ligne['cas'] for ligne in lignes], ['A'])
                self.assertEqual(float(lignes[0]['valeur_future_kwh']), 12000.0)
                versions.assert_called()  # la conception a bien été lue par le productible
                tache.apply_async.assert_not_called()
                tache.delay.assert_not_called()
                cache.add.assert_not_called()
                cache.set.assert_not_called()


class TablesOmbragePerimeesVarianteTest(SimpleTestCase):
    """Lot 69 (arrêt) — ``lister_tables_ombrage_perimees`` : la ligne d'une variante et les totaux, sans base."""

    PERIME = {'zones': [{'id': 'PAN-A', 'label': 'PAN-A', 'geometry': {
        'panels': [{'u': i, 'v': 0} for i in range(12)], 'solarAccess': {'values': [0.9, 0.8]}}}]}

    def _variante(self, layout, resultat=None):
        return SimpleNamespace(pk=7, calepinage_id=3, company_id=2, devis_id=None, roof_layout=layout,
                               resultat=resultat)

    def test_variante_perimee_listee_sans_verdict_invente(self):
        from apps.calepinage.management.commands.lister_tables_ombrage_perimees import ligne_de_variante
        from apps.calepinage.services.devis_retenu import _EN_LISTE
        from apps.calepinage.services.electrique import CLE_SIMULATION

        vu = []
        with mock.patch('apps.calepinage.management.commands.lister_tables_ombrage_perimees._ligne',
                        side_effect=lambda *a, **k: vu.append(_EN_LISTE.get()) or {}):
            ligne_de_variante(self._variante(self.PERIME))
        self.assertEqual(vu, [True])  # lue sous lecture_de_liste : aucune relance mise en file
        ligne = ligne_de_variante(self._variante(self.PERIME, {CLE_SIMULATION: {'hash_entree': 'h'}}))
        self.assertEqual((ligne['societe'], ligne['calepinage'], ligne['variante']), (2, 3, 7))
        self.assertEqual(ligne['pans_touches'], 'PAN-A : 2 valeur(s) / 12 panneau(x)')
        self.assertEqual(ligne['simulation'], 'rangée (fraîcheur non évaluée pour une variante)')
        self.assertEqual(ligne['devis'], '')
        a_jour = copy.deepcopy(self.PERIME)
        a_jour['zones'][0]['geometry']['solarAccess']['values'] = [0.9] * 12
        self.assertIsNone(ligne_de_variante(self._variante(a_jour)))

    def test_etat_simulation_lu_sans_resultat_servi_ni_relance(self):
        """R1 — le verdict de fraîcheur vient de ``production_servie_seule`` : ni ``resultat_servi`` ni l'état de la
        simulation automatique (qui peut mettre une relance en file) ne sont appelés."""
        from apps.calepinage.management.commands.lister_tables_ombrage_perimees import etat_simulation
        from apps.calepinage.services.electrique import CLE_SIMULATION

        calepinage = SimpleNamespace(pk=3, company_id=2, resultat={CLE_SIMULATION: {'hash_entree': 'h'}})
        interdit = AssertionError('chemin qui peut mettre une relance en file')
        with mock.patch('apps.calepinage.selectors.resultat_servi', side_effect=interdit), \
                mock.patch('apps.calepinage.services.simulation_auto.etat_simulation_automatique',
                           side_effect=interdit), \
                mock.patch('apps.calepinage.services.electrique.production_servie_seule',
                           side_effect=[{'simulation_perimee': True}, {'simulation_perimee': False}]) as lue:
            self.assertEqual(etat_simulation(calepinage), 'périmée')
            self.assertEqual(etat_simulation(calepinage), 'à jour')
            self.assertEqual(etat_simulation(SimpleNamespace(resultat={})), 'aucune')
        self.assertEqual(lue.call_count, 2)

    def test_cellule_des_devis_et_totaux(self):
        from apps.calepinage.management.commands.lister_tables_ombrage_perimees import (
            cellule_des_devis, ligne_totaux,
        )

        self.assertEqual(cellule_des_devis([(5, 'DEV-1', 'envoye', '2026-10-02', '2026-10-01'),
                                            (6, '', '', '', '')]),
                         '5 DEV-1 envoye 2026-10-02 modifié le 2026-10-01 ; '
                         '6 sans référence sans statut non envoyé modifié le inconnu')
        total = ligne_totaux([{'pans_touches': 'x', 'variante': '', '_statuts': [('accepte', '')]},
                              {'pans_touches': 'x', 'variante': 7, '_statuts': []},
                              {'calepinage': 9, 'simulation': 'non lu : x'}])
        self.assertEqual((total['pans_touches'], total['variante'], total['devis']),
                         ('calepinages touchés : 1', 'variantes touchées : 1',
                          'liés à un devis envoyé : 1 ; liés à un devis accepté : 1'))
        self.assertIn('non lus : 1', total['simulation'])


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
