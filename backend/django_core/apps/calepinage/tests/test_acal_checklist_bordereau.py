# -*- coding: utf-8 -*-
"""ACAL159 — le bordereau et le schéma lisent la check-list DÉCIDÉE.

Un organe ÉCARTÉ (PAC1, motif écrit) disparaît du bordereau
(``resultat['nomenclature']``), du tableur et du schéma ; un organe AJOUTÉ par
la société entre au bordereau, marqué « décision société », jamais avec un
prix. Base RÉELLE, décisions posées par la porte HTTP.
"""
from __future__ import annotations

import datetime
import json
import re
from decimal import Decimal
from unittest import mock

from apps.calepinage.models import Calepinage, ParametresCalepinage
from apps.calepinage.services.export_tableur import table_nomenclature
from apps.stock.models import FicheTechnique, Produit

from .test_api_liste import BaseApiCalepinage, url_detail
from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS

LAYOUT = {
    'pin': {'lat': 33.5731, 'lng': -7.5898},
    'zones': [{
        'id': 'z1', 'label': 'Sud', 'neededPanels': 12,
        'result': {'count': 12},
        'facingAzimuthDeg': 180.0, 'pitchDeg': 15.0,
    }],
}

DECISIONS = {
    'ecartes': [{'repere': 'PAC1', 'motif': 'déjà posé'}],
    'ajouts': [{'designation': 'Coupe-circuit', 'quantite': 1,
                'motif': 'x'}],
}


def _url(pk, suffixe):
    return f'{url_detail(pk)}{suffixe}/'


class ChecklistDecidee(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        ParametresCalepinage.objects.create(
            company=self.company,
            norme_electrique={'norme': 'nf_c_15_100'})
        module = self._produit(
            nom='Module 710', type_fiche='module', vmp_v=41.4, voc_v=49.3,
            isc_a=18.59, imp_a=17.59, pmax_wc=710.0)
        onduleur = self._produit(
            nom='Onduleur 10 kW', type_fiche='onduleur', ond_n_mppt=2,
            ond_mppt_v_min=160.0, ond_mppt_v_max=950.0,
            ond_v_max_abs=1100.0, ond_i_max_mppt_a=26.0, ond_ac_kw=10.0,
            ond_phases=3)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa',
            roof_layout=LAYOUT)
        reponse = self.api.post(_url(self.calepinage.pk, 'entree-electrique'), {
            'module_produit': module.pk, 'onduleur_produit': onduleur.pk,
            'temperature_min_c': -5.0, 'temperature_max_c': 70.0,
            'phases': 3, 'regime': 'TT', 'protections': DECISIONS,
        }, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)

    def _produit(self, *, nom, type_fiche, **champs_fiche):
        produit = Produit.objects.create(
            company=self.company, nom=nom, sku=f'ACAL159-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=produit, type_fiche=type_fiche,
            **champs_fiche)
        return produit

    def _resultat(self):
        reponse = self.api.get(_url(self.calepinage.pk, 'resultat'))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_ecarte_absent_du_bordereau_et_du_schema(self):
        resultat = self._resultat()
        pac1 = next(organe for organe in resultat['protections']
                    if organe['repere'] == 'PAC1')
        self.assertFalse(pac1['retenu'])
        self.assertTrue(resultat['nomenclature'])
        self.assertFalse([ligne for ligne in resultat['nomenclature']
                          if ligne['designation'].startswith('PAC1')])
        schema = self.api.get(_url(self.calepinage.pk, 'schema-unifilaire'))
        self.assertEqual(schema.status_code, 200, schema.data)
        clefs = [bloc['clef'] for bloc in schema.data['blocs']]
        self.assertNotIn('parafoudre_ac', clefs)
        self.assertIn('disjoncteur_ac', clefs)
        # L'organe ajouté, non dessinable, est SIGNALÉ sur la planche.
        self.assertIn('Coupe-circuit', schema.data['svg'])

    def test_ajout_present_au_bordereau_sans_prix(self):
        resultat = self._resultat()
        lignes = [ligne for ligne in resultat['nomenclature']
                  if 'Coupe-circuit' in ligne['designation']]
        self.assertEqual(len(lignes), 1)
        self.assertEqual(lignes[0]['quantite'], 1)
        self.assertIn('décision société — x', lignes[0]['spec'])
        texte = json.dumps(resultat['nomenclature'], ensure_ascii=False)
        self.assertNotIn('prix', texte)

    def test_cables_sans_longueur_non_calcules_jamais_zero(self):
        # Rien de tracé ni de saisi : les lignes W1/W2 n'ont pas de quantité.
        cables = [ligne for ligne in self._resultat()['nomenclature']
                  if ligne['categorie'] in ('Câblage DC', 'Câblage AC')]
        self.assertEqual(len(cables), 2)
        for ligne in cables:
            self.assertIsNone(ligne['quantite'])
            self.assertIn('longueur non calculée', ligne['spec'])

    def test_longueur_inconnue_a_mesurer_au_tableur_comme_au_schema(self):
        # D107-1 : la même liaison W1 / W2 disait « 0,0 m » au schéma et « à mesurer à la visite »
        # au bordereau du même dossier : une seule fonction décide, pour les deux.
        from core.electrique.nomenclature import metre_imprime

        _entetes, lignes = table_nomenclature(self._resultat())
        self.assertEqual({ligne[1] for ligne in lignes if ligne[2] == 'm'}, {'à mesurer à la visite'})
        for inconnue in (None, 0, 0.0, 0.02):
            self.assertEqual(metre_imprime(inconnue, 2), 'à mesurer à la visite')
        self.assertEqual(metre_imprime(30.4, 2), '60,8 m')
        imprime = ' '.join(str(cellule) for ligne in lignes for cellule in ligne)
        self.assertNotRegex(imprime, r'(?<![\d,])0,0+ (m|%)(?!\w)')

    def test_parafoudre_dc_sans_longueur_a_confirmer_jamais_ecarte(self):
        # P96-14 : une liaison non relevée ne prouve pas l'absence du parafoudre.
        resultat = self._resultat()
        (ligne,) = [ligne for ligne in resultat['nomenclature']
                    if ligne['designation'].startswith('PDC1')]
        self.assertIsNone(ligne['quantite'])
        self.assertIn(
            'parafoudre DC : à confirmer à la visite — longueur de la '
            'liaison DC non relevée', resultat['avertissements'])
        self.assertNotIn('parafoudre DC non exigé',
                         json.dumps(resultat, ensure_ascii=False, default=str))
        _entetes, lignes = table_nomenclature(resultat)
        self.assertIn('à confirmer à la visite', [li[1] for li in lignes])

    def test_terre_sans_longueur_non_calculee(self):
        (terre,) = [ligne for ligne in self._resultat()['nomenclature']
                    if ligne['categorie'] == 'Mise à la terre'
                    and ligne['unite'] == 'm']
        self.assertIsNone(terre['quantite'])
        self.assertIn('longueur non calculée', terre['spec'])

    def test_troncon_sans_longueur_le_metre_se_dit_partiel(self):
        self.calepinage.roof_layout = dict(LAYOUT, electrical={
            'cheminements': [
                {'id': 'ch1', 'cote': 'dc', 'longueurSaisieM': 18.4},
                {'id': 'ch2', 'cote': 'dc'},
            ]})
        self.calepinage.save(update_fields=['roof_layout'])
        resultat = self._resultat()
        (dc,) = [ligne for ligne in resultat['nomenclature']
                 if ligne['categorie'] == 'Câblage DC']
        self.assertIn('1 tronçon(s) à mesurer à la visite', dc['spec'])
        _entetes, lignes = table_nomenclature(resultat)
        self.assertIn(
            '36,8 m mesurés, 1 tronçon(s) à mesurer à la visite',
            [ligne[1] for ligne in lignes])

    def test_export_tableur_suit_le_bordereau(self):
        _entetes, lignes = table_nomenclature(self._resultat())
        designations = [str(ligne[0]) for ligne in lignes]
        self.assertFalse([texte for texte in designations
                          if texte.startswith('PAC1')])
        self.assertTrue([texte for texte in designations
                         if 'Coupe-circuit' in texte])

    def test_rouvrir_rend_le_meme_bordereau(self):
        self.assertEqual(self._resultat()['nomenclature'],
                         self._resultat()['nomenclature'])

    def _planche_et_bordereau(self):
        """``({repère: quantité} de la planche, {repère: quantité} du bordereau imprimé, désignations, clefs)``."""
        servi = self.api.get(_url(self.calepinage.pk, 'schema-unifilaire'))
        self.assertEqual(servi.status_code, 200, servi.data)
        self.assertIsNotNone(servi.data['svg'], (servi.data['bloquants'], servi.data['manquantes']))
        organe = re.compile(r'(?:F|PDC|QDC|QAC|PAC|DDR|ARM|T)\d+$')
        planche = {}
        for ligne in re.findall(r'<g data-(?:repere|note)="[^"]*">(.*?)</g>', servi.data['svg']):
            textes = re.findall(r'>([^<]+)</text>', ligne)
            if organe.match(textes[0]):
                planche[textes[0]] = textes[-1]
            elif textes[0].startswith('parafoudre DC'):
                planche['PDC1'] = 'à confirmer à la visite'
        _entetes, lignes = table_nomenclature(self._resultat())
        bordereau = {}
        for designation, quantite, unite in lignes:
            repere = str(designation).split(' — ', 1)[0]
            if organe.match(repere):
                bordereau[repere] = quantite if isinstance(quantite, str) else '%d %s' % (quantite, unite)
        return planche, bordereau, lignes, [bloc['clef'] for bloc in servi.data['blocs']]

    def test_p102_10_la_planche_et_le_bordereau_portent_les_memes_organes(self):
        """Trois pans, liaison DC longue : saisie avant et après la coupure, sur un tronçon, ou inconnue.
        Le coffret DC dessiné a sa ligne au bordereau, et le coffret AC n'y est compté qu'une fois."""
        from apps.ventes.domain.regles_calcul import COUPURE_LONGUEURS_SAISIES

        coupure = datetime.date(*COUPURE_LONGUEURS_SAISIES)
        pans = [dict(LAYOUT['zones'][0], id='z%d' % rang, label=nom, facingAzimuthDeg=azimut)
                for rang, (nom, azimut) in enumerate((('Sud', 180.0), ('Est', 90.0), ('Ouest', 270.0)), 1)]
        traces = {'cheminements': [{'id': 'ch1', 'cote': 'dc', 'longueurSaisieM': 28.0}]}
        cas = (('rien', {}, {}, 0, 'à confirmer à la visite'),
               ('saisie avant la coupure', {'dc_m': 28.0, 'ac_m': 12.0}, {}, -1, 'à confirmer à la visite'),
               ('saisie comptée', {'dc_m': 28.0, 'ac_m': 12.0}, {}, 0, '1 u'),
               ('tronçon saisi, course du pan inconnue', {}, traces, 0, 'à confirmer à la visite'))
        self.calepinage.refresh_from_db()
        entree = dict(self.calepinage.resultat or {})
        for nom, longueurs, electrique, decalage, parafoudre in cas:
            with self.subTest(nom), mock.patch('django.utils.timezone.localdate',
                                               return_value=coupure + datetime.timedelta(days=decalage)):
                self.calepinage.refresh_from_db()
                self.calepinage.resultat = json.loads(json.dumps(entree))
                self.calepinage.roof_layout = dict(LAYOUT, zones=pans, electrical=electrique)
                self.calepinage.save(update_fields=['roof_layout', 'resultat'])
                if longueurs:
                    pose = self.api.post(_url(self.calepinage.pk, 'entree-electrique'), longueurs, format='json')
                    self.assertEqual(pose.status_code, 200, pose.data)
                planche, bordereau, lignes, clefs = self._planche_et_bordereau()
                self.assertEqual(planche, bordereau)
                self.assertEqual(planche['PDC1'], parafoudre)
                self.assertIn('coffret_dc', clefs)
                coffrets = [ligne for ligne in lignes if 'Coffret' in ligne[0]]
                self.assertEqual([ligne[1] for ligne in coffrets if ligne[0].startswith('Coffret DC')],
                                 ['à confirmer à la visite'])
                self.assertEqual(len([ligne for ligne in coffrets if 'protection AC' in ligne[0]]), 1, coffrets)
