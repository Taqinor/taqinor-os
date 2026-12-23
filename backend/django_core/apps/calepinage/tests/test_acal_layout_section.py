"""ACAL22 (C-ACAL-044) — écriture par SECTION du document + jeton If-Match.

Avant : un onglet du rail (Horizon, Terrain…) et l'atelier écrivaient chacun
le document ENTIER depuis leur copie ; le dernier arrivé annulait l'autre en
silence (200 ``inchange: true`` et géométrie D1 perdue — porte CYC-G2-05,
live ATL-02). Désormais :

* ``POST layout/section/`` remplace UNE clé (liste blanche) après avoir
  comparé ``base_empreinte`` à l'empreinte « document » STOCKÉE, relue sous
  verrou de ligne ;
* ``POST layout/`` compare l'en-tête ``If-Match`` de la même façon ;
* un jeton périmé ⇒ 409 ``{detail, code: 'document_modifie',
  empreinte_courante}`` et le document reste octet-identique.

Source réelle : ``services.layout`` + l'action réelle, APIClient réel, base
réelle — aucun mock.
"""
from __future__ import annotations

import copy
import json
import threading
import time
import uuid
from pathlib import Path

from django.db import connection, transaction
from django.test import TransactionTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.layout import (
    DocumentModifie, empreinte_document, enregistrer_layout,
    enregistrer_section,
)
from apps.crm.models import Client
from apps.ventes.models import Devis
from authentication.models import Company

from .test_api_liste import BaseApiCalepinage, url_detail

CONTRAT = json.loads(
    (Path(__file__).resolve().parent.parent / 'contract_samples'
     / 'calepinage_layout_section.json').read_text(encoding='utf-8'))

# Sommets en [lng, lat] (roof_layout_v2) : des pans d'une dizaine de mètres,
# pas des degrés entiers que la garde des 10 hectares (ACAL2167) refuse.
D0 = {
    'version': 2,
    'zones': [{'id': 'z1', 'label': 'Pan sud', 'pitchDeg': 15,
               'vertices': [[0, 0], [0.0001, 0], [0.0001, 0.00006], [0, 0.00006]]}],
    'panelWatt': 575,
}
# D1 : la géométrie redessinée par l'atelier (un second pan).
D1 = {
    'version': 2,
    'zones': [
        {'id': 'z1', 'label': 'Pan sud', 'pitchDeg': 15,
         'vertices': [[0, 0], [0.0001, 0], [0.0001, 0.00006], [0, 0.00006]]},
        {'id': 'z2', 'label': 'Pan est', 'pitchDeg': 20,
         'vertices': [[0.00012, 0], [0.00018, 0], [0.00018, 0.00005], [0.00012, 0.00005]]},
    ],
    'panelWatt': 575,
}
HORIZON = copy.deepcopy(CONTRAT['exemple_corps_section']['valeur'])


class LayoutSectionApiTest(BaseApiCalepinage):

    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL22')
        enregistrer_layout(self.calepinage, copy.deepcopy(D0), user=self.user)
        self.url = f'{url_detail(self.calepinage.pk)}layout/'
        self.url_section = f'{self.url}section/'

    def _lire(self):
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _poster_layout(self, document, if_match=None):
        extra = {'HTTP_IF_MATCH': if_match} if if_match is not None else {}
        return self.api.post(self.url, {'roof_layout': document},
                             format='json', **extra)

    def _section(self, cle, valeur, base, **autres):
        corps = {'cle': cle, 'valeur': valeur, 'base_empreinte': base}
        corps.update(autres)
        return self.api.post(self.url_section, corps, format='json')

    # ── le scénario S-B : l'atelier périmé ne détruit plus la section ──────
    def test_atelier_perime_apres_section_horizon_409_et_document_intact(self):
        # L'atelier enregistre D1, puis lit sa base E(D1).
        e0 = self._lire()['empreinte_document']
        premier = self._poster_layout(copy.deepcopy(D1), if_match=e0)
        self.assertEqual(premier.status_code, 200, premier.data)
        base_atelier = premier.data['empreinte_document']
        self.assertEqual(base_atelier, empreinte_document(D1))

        # L'onglet Horizon écrit SA section avec la base lue.
        section = self._section('horizonProfile', HORIZON, base_atelier)
        self.assertEqual(section.status_code, 200, section.data)
        self.assertFalse(section.data['inchange'])

        # L'atelier (resté sur E(D1)) ré-enregistre sa copie SANS horizon.
        avant = self._lire()['roof_layout']
        modifie = copy.deepcopy(D1)
        modifie['zones'][1]['pitchDeg'] = 25
        refus = self._poster_layout(modifie, if_match=base_atelier)
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'document_modifie')
        self.assertEqual(sorted(refus.data),
                         sorted(CONTRAT['exemple_conflit_409']))

        apres = self._lire()
        self.assertEqual(apres['roof_layout'], avant)
        self.assertEqual(apres['roof_layout']['horizonProfile'], HORIZON)
        self.assertEqual(apres['roof_layout']['zones'], D1['zones'])
        self.assertEqual(refus.data['empreinte_courante'],
                         apres['empreinte_document'])

    def test_onglet_perime_ne_reverse_pas_la_geometrie_d1(self):
        base_onglet = self._lire()['empreinte_document']  # E(D0)
        atelier = self._poster_layout(copy.deepcopy(D1), if_match=base_onglet)
        self.assertEqual(atelier.status_code, 200, atelier.data)
        versions = self.calepinage.versions.count()

        refus = self._section('horizonProfile', HORIZON, base_onglet)
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'document_modifie')

        relu = self._lire()
        self.assertEqual(relu['roof_layout'], D1)
        self.assertNotIn('horizonProfile', relu['roof_layout'])
        self.assertEqual(self.calepinage.versions.count(), versions)

    def test_section_hors_liste_blanche_400(self):
        base = self._lire()['empreinte_document']
        for cle in ('pin', 'zones_bidon', None):
            with self.subTest(cle=cle):
                reponse = self._section(cle, {'x': 1}, base)
                self.assertEqual(reponse.status_code, 400, reponse.data)
                self.assertIn('cle', reponse.data)
        champ = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base,
            'champs': {'vertices': [[0, 0], [1, 1], [0, 1]]}}, format='json')
        self.assertEqual(champ.status_code, 400, champ.data)
        self.assertIn('champs', champ.data)
        self.assertEqual(self._lire()['roof_layout'], D0)

    def test_zone_inconnue_404_et_liste_blanche_publiee(self):
        """ERR-ENF11-FUZZ-CALEPINAGE — une zone NOMMÉE absente du document
        répond 404 (elle répondait 400) ; la clé et les champs de zone admis
        sont publiés au schéma (``cle: "j1_pdf"`` y était « conforme »)."""
        from drf_spectacular.generators import SchemaGenerator
        from django.urls import include, path

        from apps.calepinage import urls as calepinage_urls

        base = self._lire()['empreinte_document']
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z-inconnue', 'base_empreinte': base,
            'champs': {'pitchDeg': 20}}, format='json')
        self.assertEqual(reponse.status_code, 404, reponse.data)
        self.assertIn('zone_id', reponse.data)
        chemins = SchemaGenerator(patterns=[
            path('api/django/calepinage/', include(calepinage_urls)),
        ]).get_schema(request=None, public=True)['paths']
        corps = chemins['/api/django/calepinage/calepinages/{id}/layout/section/'][
            'post']['requestBody']['content']['application/json']['schema']
        self.assertIn('anyOf', corps['allOf'][1])

    def test_section_de_zone_ecrit_les_seuls_champs_du_pan(self):
        base = self._lire()['empreinte_document']
        corps = copy.deepcopy(CONTRAT['exemple_zone']['corps'])
        corps['base_empreinte'] = base
        reponse = self.api.post(self.url_section, corps, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        zone = self._lire()['roof_layout']['zones'][0]
        self.assertEqual(zone['pitchDeg'], 18)
        self.assertEqual(zone['pitchSource'], {'mode': 'degres', 'degres': 18})
        self.assertEqual(zone['vertices'], D0['zones'][0]['vertices'])

    def test_section_renvoyee_a_l_identique_inchange(self):
        base = self._lire()['empreinte_document']
        premier = self._section('horizonProfile', HORIZON, base)
        self.assertEqual(premier.status_code, 200, premier.data)
        versions = self.calepinage.versions.count()
        second = self._section('horizonProfile', HORIZON,
                               premier.data['empreinte_document'])
        self.assertEqual(second.status_code, 200, second.data)
        self.assertTrue(second.data['inchange'])
        self.assertIsNone(second.data['version'])
        self.assertEqual(self.calepinage.versions.count(), versions)

    def test_post_layout_sans_if_match_428(self):
        # ACAL316 — If-Match OBLIGATOIRE : rien n'est écrit sans jeton.
        avant = self._lire()
        versions = self.calepinage.versions.count()
        reponse = self._poster_layout(copy.deepcopy(D1))
        self.assertEqual(reponse.status_code, 428, reponse.data)
        self.assertEqual(
            reponse.data['detail'],
            'Jeton de version manquant : rechargez la conception avant '
            'd\'enregistrer.')
        apres = self._lire()
        self.assertEqual(apres, avant)
        self.assertEqual(apres['roof_layout'], D0)
        self.assertEqual(self.calepinage.versions.count(), versions)

    def test_post_layout_archive_sans_if_match_428_avant_le_409(self):
        # ENF11 nocturne — l'en-tête obligatoire manquant est refusé AVANT
        # l'état : archivé + sans If-Match = 428 ; archivé + If-Match = 409.
        from django.utils import timezone
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            archive_le=timezone.now())
        sans = self._poster_layout(copy.deepcopy(D1))
        self.assertEqual(sans.status_code, 428, sans.data)
        avec = self._poster_layout(copy.deepcopy(D1),
                                   if_match=self._lire()['empreinte_document'])
        self.assertEqual(avec.status_code, 409, avec.data)

    def test_post_layout_etag_vide_est_le_jeton_d_un_document_vide(self):
        # Un document encore vide n'a pas d'empreinte : ``If-Match: ""``.
        neuf = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL316')
        url = f'{url_detail(neuf.pk)}layout/'
        sans = self.api.post(url, {'roof_layout': copy.deepcopy(D1)},
                             format='json')
        self.assertEqual(sans.status_code, 428, sans.data)
        vide = self.api.post(url, {'roof_layout': copy.deepcopy(D1)},
                             format='json', HTTP_IF_MATCH='""')
        self.assertEqual(vide.status_code, 200, vide.data)
        perime = self.api.post(url, {'roof_layout': copy.deepcopy(D0)},
                               format='json', HTTP_IF_MATCH='""')
        self.assertEqual(perime.status_code, 409, perime.data)

    def test_section_sur_document_vide_jeton_vide(self):
        # ACAL360 (C-ACAL-VER-003) — calepinage neuf : ``GET layout/`` sert
        # ``empreinte_document: null`` ; la section s'écrit avec ``''``.
        neuf = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='QA-ACAL360')
        url = f'{url_detail(neuf.pk)}layout/'
        self.assertIsNone(self.api.get(url).data['empreinte_document'])
        corps = {'cle': 'horizonProfile', 'valeur': HORIZON,
                 'base_empreinte': ''}
        premier = self.api.post(f'{url}section/', corps, format='json')
        self.assertEqual(premier.status_code, 200, premier.data)
        relu = self.api.get(url).data
        self.assertEqual(relu['roof_layout']['horizonProfile'], HORIZON)
        self.assertTrue(premier.data['empreinte_document'])
        self.assertEqual(relu['empreinte_document'],
                         premier.data['empreinte_document'])
        # Le document n'est plus vide : le même jeton vide est périmé.
        second = self.api.post(f'{url}section/', corps, format='json')
        self.assertEqual(second.status_code, 409, second.data)
        # Jeton absent ou null : toujours 400.
        for absent in ({'cle': 'horizonProfile', 'valeur': HORIZON},
                       {**corps, 'base_empreinte': None}):
            refus = self.api.post(f'{url}section/', absent, format='json')
            self.assertEqual(refus.status_code, 400, refus.data)
            self.assertIn('base_empreinte', refus.data)

    def test_section_allee_technique_garde_les_autres_cles(self):
        # ACAL364 (C-ACAL-VER-013) — l'allée s'écrit par section : l'horizon
        # écrit entre-temps par un autre onglet reste intact.
        base = self._lire()['empreinte_document']
        horizon = self._section('horizonProfile', HORIZON, base)
        self.assertEqual(horizon.status_code, 200, horizon.data)
        allee = {'largeurM': 0.9, 'source': 'saisie'}
        reponse = self._section('alleeTechnique', allee,
                                horizon.data['empreinte_document'])
        self.assertEqual(reponse.status_code, 200, reponse.data)
        relu = self._lire()['roof_layout']
        self.assertEqual(relu['alleeTechnique'], allee)
        self.assertEqual(relu['horizonProfile'], HORIZON)
        self.assertEqual(relu['zones'], D0['zones'])
        # Jeton périmé (celui d'avant l'horizon) : 409, rien d'écrit.
        perime = self._section('alleeTechnique', {'largeurM': 1.5,
                                                  'source': 'saisie'}, base)
        self.assertEqual(perime.status_code, 409, perime.data)
        self.assertEqual(self._lire()['roof_layout']['alleeTechnique'], allee)

    def test_verrou_reste_409_roof_layout(self):
        client = Client.objects.create(company=self.company, nom='Verrou 22')
        devis = Devis.objects.create(
            company=self.company, client=client, reference='DEV-ACAL22-1',
            statut=Devis.Statut.ACCEPTE)
        self.calepinage.devis = devis
        self.calepinage.save(update_fields=['devis'])
        base = self._lire()['empreinte_document']
        reponse = self._section('horizonProfile', HORIZON, base)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('roof_layout', str(reponse.data))
        self.assertNotEqual(
            (reponse.data or {}).get('code'), 'document_modifie')
        self.assertEqual(self._lire()['roof_layout'], D0)

    def test_autre_societe_404(self):
        base = self._lire()['empreinte_document']
        reponse = self.api_autre.post(self.url_section, {
            'cle': 'horizonProfile', 'valeur': HORIZON,
            'base_empreinte': base}, format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_exemple_contrat_section(self):
        base = self._lire()['empreinte_document']
        reponse = self._section('horizonProfile', HORIZON, base)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(sorted(reponse.data), sorted(CONTRAT['exemple']))
        refus = self._section('pin', {}, reponse.data['empreinte_document'])
        self.assertEqual(sorted(refus.data),
                         sorted(CONTRAT['exemple_refus_cle_400']))
        perime = self._section('horizonProfile', None, base)
        self.assertEqual(perime.status_code, 409, perime.data)
        self.assertEqual(sorted(perime.data),
                         sorted(CONTRAT['exemple_conflit_409']))

    def test_design_context_rend_l_empreinte_document(self):
        reponse = self.api.get(f'{url_detail(self.calepinage.pk)}'
                               'design-context/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['geometrie']['empreinte_document'],
                         empreinte_document(D0))

    # ── Lot 50 (rejeu 18) — la pente d'un pan reste dans les bornes du moteur ──
    def _pente_refusee(self, reponse, champ, *morceaux):
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn(champ, reponse.data)
        for morceau in ('« Pan sud »',) + morceaux:
            self.assertIn(morceau, reponse.data[champ])
        self.assertEqual(self._lire()['roof_layout']['zones'][0]['pitchDeg'], 15)

    def test_pente_200_refusee_en_clair_par_post_layout(self):
        """Mutant : retirer l'appel de ``bornes_saisie`` dans ``layout`` ⇒ 200, rouge."""
        document = copy.deepcopy(D0)
        document['zones'][0]['pitchDeg'] = 200
        reponse = self._poster_layout(document, if_match=self._lire()['empreinte_document'])
        self._pente_refusee(reponse, 'zones.0.pitchDeg', 'entre 0 et 90°', '200° n’est pas possible')

    def test_pan_de_plus_de_10_hectares_refuse_a_l_enregistrement_en_nommant_le_pan(self):
        """ACAL2167 — un tracé refusé à l'écran n'est jamais rangé. Mutant : retirer ``_pan_trop_grand`` de
        ``saisie_hors_bornes`` ⇒ 200, rouge."""
        document = copy.deepcopy(D0)
        document['zones'][0]['vertices'] = [[-7.0, 33.0], [-6.0, 33.0], [-6.0, 34.0], [-7.0, 34.0]]
        reponse = self._poster_layout(document, if_match=self._lire()['empreinte_document'])
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn('zones.0.vertices', reponse.data)
        for morceau in ('« Pan sud »', '10 hectares', 'retracez'):
            self.assertIn(morceau, reponse.data['zones.0.vertices'])

    def test_pan_de_taille_de_toit_et_pan_deja_stocke_ne_sont_pas_refuses(self):
        from apps.calepinage.services.bornes_saisie import _pan_trop_grand

        petit = [[-7.5898, 33.5731], [-7.5896, 33.5731], [-7.5896, 33.5733], [-7.5898, 33.5733]]
        grand = [[-7.0, 33.0], [-6.0, 33.0], [-6.0, 34.0], [-7.0, 34.0]]
        self.assertIsNone(_pan_trop_grand({'zones': [{'id': 'z1', 'vertices': petit}]}))
        self.assertIsNotNone(_pan_trop_grand({'zones': [{'id': 'z1', 'vertices': grand}]}))
        stocke = {'zones': [{'id': 'z1', 'vertices': grand}]}
        self.assertIsNone(_pan_trop_grand(copy.deepcopy(stocke), stocke))

    def test_cote_de_pan_de_plus_de_1000_m_refusee_en_nommant_le_pan(self):
        """M1 (lot 69) — 5 000 × 8 m passe la surface mais pas la cote. Mutant : retirer la cote ⇒ rouge."""
        from apps.calepinage.services.bornes_saisie import _pan_trop_grand

        long = [[-7.59, 33.5], [-7.536, 33.5], [-7.536, 33.50007], [-7.59, 33.50007]]
        _, message = _pan_trop_grand({'zones': [{'id': 'z1', 'label': 'A', 'vertices': long}]})
        self.assertIn('« A »', message)
        self.assertIn('1000 m', message)

    def test_pente_200_refusee_en_clair_par_section(self):
        """Mutant : retirer l'appel de ``bornes_saisie`` dans ``layout_section`` ⇒ 200, rouge."""
        base = self._lire()['empreinte_document']
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base,
            'champs': {'pitchDeg': 200, 'pitchSource': {'mode': 'degres', 'degres': 200}}}, format='json')
        self._pente_refusee(reponse, 'zones.0.pitchDeg', '200° n’est pas possible')

    def test_pourcentage_negatif_et_borne_90_refuses_par_section(self):
        base = self._lire()['empreinte_document']
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base,
            'champs': {'pitchSource': {'mode': 'pourcentage', 'pourcentage': -5}}}, format='json')
        self._pente_refusee(reponse, 'zones.0.pitchSource.pourcentage', '-5 % n’est pas possible')
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base, 'champs': {'pitchDeg': 90}}, format='json')
        self._pente_refusee(reponse, 'zones.0.pitchDeg', '90° n’est pas possible')
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base, 'champs': {'pitchDeg': 89.9}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)

    def test_pente_deja_stockee_hors_bornes_ne_bloque_pas_un_autre_geste(self):
        """Un document déjà stocké n'est jamais rendu illisible : seule une pente NOUVELLE est refusée."""
        ancien = copy.deepcopy(D0)
        ancien['zones'][0]['pitchDeg'] = 200
        enregistrer_layout(self.calepinage, ancien, user=self.user)
        modifie = copy.deepcopy(ancien)
        modifie['panelWatt'] = 580
        reponse = self._poster_layout(modifie, if_match=self._lire()['empreinte_document'])
        self.assertEqual(reponse.status_code, 200, reponse.data)

    # ── Lot 50 (suite) — les bornes du schéma v2 sur les voies qui ne le valident pas ──
    def _hors_borne(self, reponse, champ, *morceaux):
        self.assertEqual(reponse.status_code, 400, reponse.data)
        self.assertIn(champ, reponse.data)
        for morceau in morceaux:
            self.assertIn(morceau, reponse.data[champ])
        self.assertNotIn('M', reponse.data[champ].replace('« Pan sud »', ''))  # jamais « retraitM »
        self.assertEqual(self._lire()['roof_layout'], D0)

    def test_retrait_rangs_hauteur_obstacle_hors_bornes_refuses_par_post_layout(self):
        """Mutant : ``_borne_du_schema`` rend ``{}`` (schéma non lu) ⇒ 200, rouge."""
        cas = (
            ({'edges': [{'index': 1, 'type': 'rive', 'retraitM': -0.5}]}, 'zones.0.edges.0.retraitM',
             'Le retrait de l’arête 2 du pan « Pan sud » doit valoir 0 m ou plus : -0,5 m n’est pas possible.'),
            ({'chassis': {'rangs': 0, 'modulesParRang': 4, 'source': 'saisie'}}, 'zones.0.chassis.rangs',
             'Le nombre de rangs du châssis du pan « Pan sud » doit valoir au moins 1 : 0 n’est pas possible.'),
            ({'obstacles': [{'id': 'o1', 'centerLng': 1, 'centerLat': 1, 'lengthM': 1, 'widthM': 1,
                             'heightM': -2}]}, 'zones.0.obstacles.0.heightM',
             'La hauteur de l’obstacle 1 du pan « Pan sud » doit valoir 0 m ou plus : -2 m n’est pas possible.'),
        )
        for champs, chemin, phrase in cas:
            with self.subTest(chemin=chemin):
                document = copy.deepcopy(D0)
                document['zones'][0].update(champs)
                reponse = self._poster_layout(document, if_match=self._lire()['empreinte_document'])
                self._hors_borne(reponse, chemin, phrase)
        document = copy.deepcopy(D0)
        document['setbacksM'] = {'lateralM': -1, 'extremityM': 0.5, 'parapetM': 0.5, 'jointM': 0}
        reponse = self._poster_layout(document, if_match=self._lire()['empreinte_document'])
        self._hors_borne(reponse, 'setbacksM.lateralM',
                         'Le retrait latéral des rives doit valoir 0 m ou plus : -1 m n’est pas possible.')

    def test_cotes_de_pente_et_allee_hors_bornes_refusees_par_section(self):
        """Mutant : ``_borne_du_schema`` rend ``{}`` ⇒ 200, rouge. Retrait, châssis et obstacles ne
        s'écrivent PAS par section (liste blanche) : refusés là avant toute borne."""
        base = self._lire()['empreinte_document']
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base,
            'champs': {'pitchSource': {'mode': 'cotes', 'porteeM': 0, 'hauteurFaitageM': 1}}}, format='json')
        self._hors_borne(reponse, 'zones.0.pitchSource.porteeM',
                         'La portée (m) du pan « Pan sud » doit valoir plus de 0 m : 0 m n’est pas possible.')
        reponse = self._section('poseSurfaces', [{'id': 'sol-1', 'label': 'Champ est', 'alleeM': -1}], base)
        self._hors_borne(reponse, 'poseSurfaces.0.alleeM',
                         'L’allée entre rangées de la surface « Champ est » doit valoir 0 m ou plus')
        for champs in ({'chassis': {'rangs': 0, 'modulesParRang': 1, 'source': 's'}},
                       {'edges': [{'index': 0, 'type': 'rive', 'retraitM': -1}]},
                       {'obstacles': [{'id': 'o1', 'heightM': -1}]}):
            reponse = self.api.post(self.url_section, {'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': base,
                                                       'champs': champs}, format='json')
            self.assertEqual(reponse.status_code, 400, reponse.data)
            self.assertEqual(self._lire()['roof_layout'], D0)

    def test_valeur_hors_bornes_deja_stockee_ne_bloque_pas_un_autre_geste(self):
        """Un retrait négatif déjà stocké (document d'avant la borne) ne bloque ni ``layout`` ni une section."""
        ancien = copy.deepcopy(D0)
        ancien['zones'][0]['edges'] = [{'index': 0, 'type': 'rive', 'retraitM': -1}]
        ancien['poseSurfaces'] = [{'id': 'sol-1', 'alleeM': -1}]
        enregistrer_layout(self.calepinage, ancien, user=self.user)
        modifie = copy.deepcopy(ancien)
        modifie['panelWatt'] = 580
        reponse = self._poster_layout(modifie, if_match=self._lire()['empreinte_document'])
        self.assertEqual(reponse.status_code, 200, reponse.data)
        reponse = self.api.post(self.url_section, {
            'cle': 'zones', 'zone_id': 'z1', 'base_empreinte': self._lire()['empreinte_document'],
            'champs': {'pitchDeg': 20}}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        reponse = self._section('poseSurfaces', [{'id': 'sol-1', 'alleeM': -1, 'label': 'Sol'}],
                                self._lire()['empreinte_document'])
        self.assertEqual(reponse.status_code, 200, reponse.data)

    def test_borne_de_pente_90_exclu(self):
        """89,9° s'enregistre, 90° est refusé : la même paire que l'écran (``SaisiePente.test.jsx``)."""
        from core.calepinage.types import INCLINAISON_MAX_DEG

        from apps.calepinage.services.bornes_saisie import pente_hors_bornes
        self.assertEqual(INCLINAISON_MAX_DEG, 90.0)

        refusees = [pente_hors_bornes({'zones': [{'id': 'z1', 'label': 'A', 'pitchDeg': pente}]}) is not None
                    for pente in (0, 89.9, 90, 200)]
        self.assertEqual(refusees, [False, False, True, True])


class CourseDeuxConnexionsTest(TransactionTestCase):
    """Deux écrivains concurrents : le second attend le verrou de ligne, relit
    le document du premier et refuse (409) — sans ``select_for_update`` il
    lirait l'ancien document, verrait son jeton « valide » et écraserait D2."""

    def setUp(self):
        self.company = Company.objects.create(nom='Course Co',
                                              slug=f'course-co-acal22-{uuid.uuid4().hex[:8]}')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Client Course')
        self.calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, roof_layout=D1)

    @staticmethod
    def _ecrivain_bloque_sur_le_verrou():
        with connection.cursor() as curseur:
            curseur.execute('SELECT count(*) FROM pg_locks WHERE granted = false')
            return curseur.fetchone()[0] > 0

    def test_le_second_ecrivain_voit_le_jeton_perime(self):
        base_d1 = empreinte_document(D1)
        d2 = dict(copy.deepcopy(D1), horizonProfile=HORIZON)
        issues = []

        def ecrivain():
            try:
                cible = Calepinage.objects.get(pk=self.calepinage.pk)
                enregistrer_section(cible, 'poseSurfaces', [{'id': 'sol-1'}],
                                    base_empreinte=base_d1)
                issues.append('ecrit')
            except DocumentModifie as conflit:
                issues.append(conflit)
            except Exception as autre:  # pragma: no cover - diagnostic
                issues.append(autre)
            finally:
                connection.close()

        with transaction.atomic():
            Calepinage.objects.select_for_update().get(pk=self.calepinage.pk)
            Calepinage.objects.filter(pk=self.calepinage.pk).update(
                roof_layout=d2)
            fil = threading.Thread(target=ecrivain)
            fil.start()
            # Attente de CONDITION, jamais un délai arbitraire : le second
            # écrivain doit être RÉELLEMENT bloqué sur le verrou en base
            # (``pg_locks.granted = false``) avant de relâcher la transaction.
            pacage = threading.Event()  # jamais signalé : régulateur de boucle
            limite = time.monotonic() + 10
            while not self._ecrivain_bloque_sur_le_verrou():
                self.assertLess(time.monotonic(), limite,
                                'le second écrivain ne s’est jamais bloqué')
                pacage.wait(0.05)
        fil.join(timeout=20)

        self.assertEqual(len(issues), 1, issues)
        self.assertIsInstance(issues[0], DocumentModifie)
        self.assertEqual(issues[0].empreinte_courante, empreinte_document(d2))
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, d2)
