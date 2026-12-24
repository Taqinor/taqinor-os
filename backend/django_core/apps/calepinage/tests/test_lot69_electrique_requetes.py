"""Lot 69 (lenteurs) — les lectures de l'étape Électrique : mêmes octets, moins de requêtes.

Deux preuves, sur deux dossiers réels en base (catalogue de quatre onduleurs, une batterie, un optimiseur) :

* IDENTITÉ — la réponse JSON complète de chaque lecture est comparée champ par champ à la référence
  ``fixtures/lot69_electrique_reference.json``, produite AVANT les gains. Une sortie qui change VOLONTAIREMENT
  se régénère avec ``LOT69_REGENERER=1`` et se relit dans le diff ;
* REQUÊTES — chaque lecture tient son nombre de requêtes SQL (``REQUETES_MAX``).

Les identifiants sont posés (jamais tirés d'une séquence) et les dates remplacées par ``<date>`` : la référence ne
dépend ni de la base ni du jour.

Run :
    python manage.py test apps.calepinage.tests.test_lot69_electrique_requetes -v2
"""
import copy
import json
import os
import pathlib
import re
from decimal import Decimal
from unittest import mock

from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import CLE_ENTREE
from apps.calepinage.services.layout import empreinte_document
from apps.crm.models import Client, Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from .test_acal_cible_lead import ranger_conception
from .test_acal_materiel_electrique import TEMPERATURES
from .test_api_liste import BaseApiCalepinage, User, url_detail

REFERENCE = pathlib.Path(__file__).resolve().parent / 'fixtures' / 'lot69_electrique_reference.json'
CONTRATS = pathlib.Path(__file__).resolve().parent.parent / 'contract_samples'
_DATE = re.compile(r'\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?')

#: Base des identifiants posés à la main (hors de portée des séquences d'une base de test).
PK = 690000


#: Requêtes SQL admises par lecture : ``(dossier « conception », dossier « saisi »)``. Une lecture qui en demande
#: davantage relit ce qu'elle a déjà lu (réglages de la société, produits, fiches, lead, devis lié).
REQUETES_MAX = {
    'resultat/': (71, 33),
    'entree-electrique/': (77, 41),
    'configurations-onduleur/': (74, 34),
    'raccordement/': (69, 32),
    'troncons/': (64, 24),
    'equipements/': (5, 14),
    'apercu-devis/': (57, 9),
    'pret-a-envoyer/?etape=electrique': (71, 52),
    'evaluer-electrique/': (71, 55),
    'evaluer-electrique/ essai': (67, 28),
    'conception-electrique/': (None, 40),
}


def _pan(identifiant, label, azimut, nombre, decalage):
    ouest, sud = -7.6 + decalage, 33.5
    return {'id': identifiant, 'label': label, 'neededPanels': nombre, 'result': {'count': nombre},
            'facingAzimuthDeg': azimut, 'pitchDeg': 15.0,
            'vertices': [[ouest, sud], [ouest + 0.0002, sud], [ouest + 0.0002, sud + 0.0002], [ouest, sud + 0.0002]],
            'obstacles': [],
            'geometry': {'azimuthDeg': azimut, 'tiltDeg': 15.0, 'count': nombre, 'panelOrientation': 'portrait',
                         'origin': [ouest, sud],
                         'panels': [{'cx': 1.0 + 1.2 * (i % 6), 'cy': 1.5 + 2.5 * (i // 6)} for i in range(nombre)]}}


def _layout(*pans, **racine):
    return dict({'version': 2, 'panelWatt': 710, 'pin': {'lat': 33.5, 'lng': -7.6}, 'zones': list(pans),
                 'outline': [[33.5, -7.6], [33.5, -7.599], [33.501, -7.599], [33.501, -7.6]]}, **racine)


def _exemple(nom):
    return json.loads((CONTRATS / nom).read_text(encoding='utf-8'))['exemple']['electrical']


class DossiersElectriques(TestCase):
    """Deux dossiers : ``conception`` (lead dimensionné, deux pans, rien de saisi) et ``saisi`` (devis lié,
    matériel désigné, équipements et cheminements posés sur le plan)."""

    def setUp(self):
        cache.clear()
        ContentType.objects.get_for_model(Calepinage)
        file_ = mock.patch('celery.app.task.Task.apply_async')
        file_.start()
        self.addCleanup(file_.stop)
        self._rang = 0
        self.company = Company.objects.create(pk=PK, nom='Lot 69', slug='lot-69-electrique')
        role = Role.objects.create(company=self.company, nom='Directeur', permissions=list(DIRECTEUR_PERMISSIONS))
        self.api = BaseApiCalepinage._client(User.objects.create_user(
            username='lot69_electrique', password='x', company=self.company, role=role))
        self.client_a = Client.objects.create(pk=PK, company=self.company, nom='Bâtiment Atlas')
        self.module = self._produit('Module 710', 'module', vmp_v=41.4, voc_v=49.3, isc_a=18.59, imp_a=17.59,
                                    pmax_wc=710.0)
        self.autre_module = self._produit('Module 580', 'module', vmp_v=44.0, voc_v=52.0, isc_a=14.0, imp_a=13.2,
                                          pmax_wc=580.0)
        self.onduleurs = [self._produit(
            'Onduleur %d kW' % kw, 'onduleur', ond_n_mppt=2, ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=40.0, ond_ac_kw=float(kw), ond_phases=3) for kw in (8, 10, 12, 20)]
        self.batterie = self._produit('Batterie 5 kWh', 'batterie')
        self._produit('Optimiseur 700 W', 'optimiseur')
        cas = {'conception': self._dossier_conception(), 'saisi': self._dossier_saisi()}
        self.dossiers = {nom: calepinage.pk for nom, calepinage in cas.items()}

    def _produit(self, nom, type_fiche, **fiche):
        self._rang += 1
        produit = Produit.objects.create(
            pk=PK + self._rang, company=self.company, nom=nom, sku='LOT69-%d' % self._rang, prix_achat=Decimal('999'),
            prix_vente=Decimal('1500'), quantite_stock=10)
        FicheTechnique.objects.create(pk=PK + self._rang, company=self.company, produit=produit,
                                      type_fiche=type_fiche, **fiche)
        return produit

    def _calepinage(self, rang, layout, entree=None, devis=None):
        lead = Lead.objects.create(pk=PK + rang, company=self.company, nom='Lead %d' % rang, ville='Casablanca',
                                   facture_hiver=Decimal('2400'))
        ranger_conception(lead=lead, nb=20, watt=710, module=self.module.nom, module_produit=self.module.pk,
                          onduleur={'produit': self.onduleurs[1].pk, 'designation': self.onduleurs[1].nom,
                                    'quantite': 1})
        return Calepinage.objects.create(
            pk=PK + rang, company=self.company, lead_id=lead.pk, client=self.client_a, devis=devis,
            titre='Dossier %d' % rang, roof_layout=layout, layout_hash=empreinte_document(layout),
            resultat={CLE_ENTREE: dict(TEMPERATURES, **(entree or {}))})

    def _dossier_conception(self):
        return self._calepinage(1, _layout(_pan('z1', 'Sud', 180.0, 12, 0.0), _pan('z2', 'Est', 90.0, 8, 0.0005)))

    def _dossier_saisi(self):
        devis = Devis.objects.create(pk=PK, company=self.company, client=self.client_a, reference='DEV-LOT69-1')
        for produit, quantite in ((self.module, 20), (self.onduleurs[1], 1), (self.batterie, 1)):
            LigneDevis.objects.create(devis=devis, produit=produit, designation=produit.nom, variante='',
                                      quantite=Decimal(quantite), prix_unitaire=Decimal('100'), type_ligne='produit')
        electrique = dict(copy.deepcopy(_exemple('electrique_equipements.json')),
                          **copy.deepcopy(_exemple('electrique_cheminements.json')))
        for equipement in electrique['equipements']:
            equipement['produitId'] = {'onduleur': self.onduleurs[2].pk, 'batterie': self.batterie.pk}.get(
                equipement['type'])
        return self._calepinage(2, _layout(_pan('z1', 'Sud', 180.0, 20, 0.0), electrical=electrique), devis=devis,
                                entree={'module_produit': self.module.pk, 'onduleur_produit': self.onduleurs[2].pk})

    # ── Les lectures ───────────────────────────────────────────────────────
    def lectures(self, dossier):
        """``{nom: appel}`` — ce que l'écran demande en ouvrant l'étape Électrique du ``dossier``."""
        racine = url_detail(self.dossiers[dossier])

        def lire(suffixe):
            return lambda: self.api.get(racine + suffixe)

        def evaluer(corps):
            return lambda: self.api.post(racine + 'evaluer-electrique/', corps, format='json')

        appels = {suffixe: lire(suffixe) for suffixe in (
            'resultat/', 'entree-electrique/', 'configurations-onduleur/', 'raccordement/', 'troncons/',
            'equipements/', 'apercu-devis/', 'pret-a-envoyer/?etape=electrique')}
        appels['evaluer-electrique/'] = evaluer({})
        appels['evaluer-electrique/ essai'] = evaluer({'entree_electrique': {'onduleur_produit': self.onduleurs[3].pk}})
        if dossier == 'saisi':
            appels['conception-electrique/'] = lambda: self.api.get(
                '/api/django/ventes/devis/%d/conception-electrique/' % PK)
        return appels


def _sans_dates(texte):
    return _DATE.sub('<date>', texte)


class IdentiteDesLecturesTest(DossiersElectriques):
    maxDiff = 4000

    def test_chaque_lecture_rend_la_reference_champ_par_champ(self):
        servi = {}
        for dossier in self.dossiers:
            for nom, appel in self.lectures(dossier).items():
                reponse = appel()
                corps = json.loads(_sans_dates(reponse.content.decode('utf-8')))
                servi['%s : %s' % (dossier, nom)] = {'statut': reponse.status_code, 'corps': corps}
        if os.environ.get('LOT69_REGENERER') == '1':
            REFERENCE.parent.mkdir(exist_ok=True)
            REFERENCE.write_text(json.dumps(servi, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        reference = json.loads(REFERENCE.read_text(encoding='utf-8'))
        self.assertEqual(sorted(servi), sorted(reference))
        for cle, attendu in reference.items():
            with self.subTest(cle):
                self.assertEqual(attendu['statut'], 200)
                # L'ordre des clés compte aussi : ce sont les octets servis.
                self.assertEqual(json.dumps(servi[cle], ensure_ascii=False, indent=1),
                                 json.dumps(attendu, ensure_ascii=False, indent=1))


class RequetesDesLecturesTest(DossiersElectriques):

    def test_chaque_lecture_tient_son_nombre_de_requetes(self):
        """Chaque lecture part d'un cache vide : le nombre compté est celui du premier affichage."""
        for rang, dossier in enumerate(('conception', 'saisi')):
            for nom, appel in self.lectures(dossier).items():
                with self.subTest('%s : %s' % (dossier, nom)):
                    cache.clear()
                    with CaptureQueriesContext(connection) as lues:
                        self.assertEqual(appel().status_code, 200)
                    self.assertLessEqual(len(lues), REQUETES_MAX[nom][rang])
