"""ACAL32 (C-ACAL-105) — un devis né d'un layout (module calepinage ET
from-layout) est composé avec la PHASE et le SITE ISOLÉ du lead, déduits UNE
fois (``taille.phase_et_isolement_du_lead``) dans ``build_devis_from_layout``
et dans le pré-vol ``validate_composition_for_layout``.

* lead triphasé, 10 panneaux (7,1 kWc < 10) : jamais un onduleur monophasé,
  et le module comme from-layout composent le MÊME onduleur ;
* lead « aucun » (site isolé) — ACAL361, deux tests distincts : catalogue
  qui sert un onduleur autonome + une batterie tarifés ⇒ 201, ce kit, jamais
  un onduleur réseau ; catalogue seedé seul ⇒ 409 NOMMÉ ``{hors_reseau: …}``,
  aucun devis créé, jamais un 500 ;
* le pré-vol compose avec la phase / le site isolé du lead.

Vrais produits : le catalogue RÉELLEMENT seedé (``seed_catalogue``), aucun
mock du catalogue ni du pipeline.

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_acal_phase_calepinage"
"""
import json
from decimal import Decimal
from io import StringIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.calepinage.models import Calepinage
from apps.crm.models import Lead
from apps.roles.models import Role
from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
from apps.stock.models import Produit
from apps.ventes.domain import catalogue as domaine_catalogue
from apps.ventes.domain.geometrie import layout_hash
from apps.ventes.models import Devis
from authentication.models import Company

User = get_user_model()

LAYOUT = {
    'scenario': 'reseau',
    'panelWatt': 710,
    'result': {'panels': 10, 'kwc': 7.1, 'annualKwh': 12000,
               'savings': 10000},
}

#: D-ACAL-93 — 6 × 710 W = 4,26 kWc : le plus petit onduleur ≥ 80 % du catalogue seedé est un monophasé.
PETIT_LAYOUT = {**LAYOUT, 'result': {**LAYOUT['result'], 'panels': 6, 'kwc': 4.26}}


def _norm(texte):
    return domaine_catalogue._sans_accents(texte or '')


def _onduleurs(devis):
    return [ligne.designation for ligne in devis.lignes.all()
            if 'onduleur' in _norm(ligne.designation)]


def _textes_onduleur(valeur):
    """Toutes les chaînes d'un ``build_quote_data`` qui parlent d'onduleur."""
    if isinstance(valeur, str):
        return [valeur] if 'onduleur' in _norm(valeur) else []
    if isinstance(valeur, dict):
        valeur = list(valeur.values())
    if isinstance(valeur, (list, tuple)):
        sortie = []
        for element in valeur:
            sortie.extend(_textes_onduleur(element))
        return sortie
    return []


class PhaseDuLeadSurLeLayout(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ACAL32 Co',
                                             slug='acal32-co')
        call_command('seed_catalogue', company_slug=cls.company.slug,
                     stdout=StringIO())

    def setUp(self):
        role = Role.objects.create(company=self.company, nom='Directeur',
                                   permissions=list(DIRECTEUR_PERMISSIONS))
        self.user = User.objects.create_user(
            username='acal32', password='x', company=self.company,
            role=role, role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.n = 0

    def _lead(self, raccordement, type_installation=None):
        from apps.calepinage.tests.test_acal_cible_lead import ranger_conception

        self.n += 1
        lead = Lead.objects.create(
            company=self.company, nom='ACAL32', prenom='Lead%d' % self.n,
            email='acal32-%d@example.test' % self.n,
            raccordement=raccordement, type_installation=type_installation,
            taille_souhaitee_kwc=Decimal('5'))  # ACAL922 : lead dimensionné
        # ACAL2091 (D-ACAL-277) — taille décidée : la conception du lead est terminée et rangée.
        ranger_conception(lead=lead, nb=9)
        return lead

    def _generer_module(self, lead, layout=LAYOUT):
        calepinage = Calepinage.objects.create(
            company=self.company, lead_id=lead.pk, titre='ACAL32',
            roof_layout=dict(layout), layout_hash=layout_hash(layout))
        return self.api.post(
            f'/api/django/calepinage/calepinages/{calepinage.pk}/'
            'generer-devis/', {}, format='json')

    def _from_layout(self, lead):
        return self.api.post('/api/django/ventes/devis/from-layout/',
                             {'layout': dict(LAYOUT), 'lead': lead.pk},
                             format='json')

    def _assert_jamais_mono(self, devis):
        onduleurs = _onduleurs(devis)
        self.assertTrue(onduleurs, 'aucun onduleur composé')
        for designation in onduleurs:
            self.assertNotIn('monophas', _norm(designation), designation)
        # Ce que le client voit (PDF /proposal) : même lignes.
        from apps.ventes.quote_engine.builder import build_quote_data
        for texte in _textes_onduleur(build_quote_data(devis)):
            self.assertNotIn('monophas', _norm(texte), texte)
        return onduleurs

    def test_generer_devis_module_lead_triphase_sans_onduleur_mono(self):
        r = self._generer_module(self._lead('triphase'))
        self.assertEqual(r.status_code, 201, r.data)
        devis = Devis.objects.get(pk=r.data['devis'])
        self._assert_jamais_mono(devis)

    def test_lead_ci_sans_phase_triphase_suppose_jamais_mono(self):
        # D-ACAL-93 (fondateur 23/11/2026, « supposer_tri ») — un lead commercial ou industriel sans
        # phase (vide ou « je ne sais pas ») : triphasé supposé, comme l'étude C&I (``suppositions_ci``).
        # 4,26 kWc : sans la règle, le plus petit onduleur ≥ 80 % du kWc est un monophasé de 5 kW.
        from apps.ventes.domain.suppositions_ci import MESSAGE_PHASE_SUPPOSEE
        from apps.ventes.domain.taille import phase_et_isolement_du_lead, phase_et_isolement_pour_composer
        for segment, raccordement in (('commercial', None), ('industriel', 'inconnu')):
            lead = self._lead(raccordement, segment)
            self.assertEqual(phase_et_isolement_du_lead(lead), ('triphase', False))
            self.assertEqual(phase_et_isolement_pour_composer(lead), ('triphase', False))
            r = self._generer_module(lead, PETIT_LAYOUT)
            self.assertEqual(r.status_code, 201, r.data)
            self.assertIn(MESSAGE_PHASE_SUPPOSEE, r.data['avertissements'])
            self._assert_jamais_mono(Devis.objects.get(pk=r.data['devis']))
        # Jumeaux hors décision : résidentiel sans phase inchangé (aucun filtre : le monophasé de 5 kW reste
        # coté), phase déclarée gardée, site isolé jamais « triphasé ».
        r = self._generer_module(self._lead(None, 'residentiel'), PETIT_LAYOUT)
        self.assertTrue(any('monophas' in _norm(o) for o in _onduleurs(Devis.objects.get(pk=r.data['devis']))))
        self.assertNotIn(MESSAGE_PHASE_SUPPOSEE, r.data['avertissements'])
        self.assertEqual(phase_et_isolement_du_lead(self._lead(None, 'residentiel')), (None, False))
        self.assertEqual(phase_et_isolement_du_lead(self._lead('monophase', 'commercial')), ('monophase', False))
        self.assertEqual(phase_et_isolement_du_lead(self._lead('aucun', 'industriel')), (None, True))

    def test_devis_ci_mono_existant_jamais_reecrit_dans_son_dos(self):
        # D-ACAL-93 sur l'existant : un devis composé AVANT la règle (monophasé) pour un lead devenu C&I
        # sans phase. « Resynchroniser » une pose que l'onduleur sert encore : brouillon et envoyé gardent
        # leur onduleur et aucune phrase ne nomme un triphasé absent du devis ; accepté et signé : refus
        # (409), aucune ligne ne bouge.
        from django.utils import timezone

        from apps.ventes.models import DevisSignature
        devis = {}
        for statut in ('brouillon', 'envoye', 'accepte', 'signe'):
            lead = self._lead(None, 'residentiel')
            r = self._generer_module(lead, PETIT_LAYOUT)
            self.assertEqual(r.status_code, 201, r.data)
            devis[statut] = Devis.objects.get(pk=r.data['devis'])
            self.assertTrue(any('monophas' in _norm(o) for o in _onduleurs(devis[statut])))
            Lead.objects.filter(pk=lead.pk).update(type_installation='commercial')
            Devis.objects.filter(pk=devis[statut].pk).update(statut=statut if statut != 'signe' else 'accepte')
            if statut == 'signe':
                DevisSignature.objects.create(
                    company=self.company, devis=devis[statut], signataire_nom='Signataire test',
                    consentement_explicite=True, ip_address='10.0.0.1', signed_at=timezone.now())
        pose = {**PETIT_LAYOUT, 'result': {**PETIT_LAYOUT['result'], 'panels': 7, 'kwc': 4.97}}
        for statut, d in devis.items():
            with self.subTest(statut=statut):
                avant = [(li.produit_id, li.designation, li.quantite, li.prix_unitaire) for li in d.lignes.all()]
                calepinage = Calepinage.objects.get(lead_id=d.lead_id)
                Calepinage.objects.filter(pk=calepinage.pk).update(roof_layout=pose, layout_hash=layout_hash(pose))
                url = f'/api/django/calepinage/calepinages/{calepinage.pk}/'
                corps = {}
                if statut == 'envoye':  # lot 69 : un devis envoyé ne se resynchronise que par la carte confirmée
                    corps = {'apercu_confirme': True,
                             'jeton_apercu': self.api.get(f'{url}apercu-resync/').data['jeton']}
                r = self.api.post(f'{url}sync-devis/', corps, format='json')
                d.refresh_from_db()
                if statut in ('brouillon', 'envoye'):
                    self.assertEqual(r.status_code, 200, r.data)
                    self.assertEqual(_onduleurs(d), [a[1] for a in avant if 'onduleur' in _norm(a[1])])
                    self.assertFalse([a for a in r.data['avertissements'] if 'triphas' in _norm(a)])
                else:
                    self.assertEqual(r.status_code, 409)
                    self.assertEqual([(li.produit_id, li.designation, li.quantite, li.prix_unitaire)
                                      for li in d.lignes.all()], avant)

    def test_from_layout_et_module_meme_onduleur(self):
        r_module = self._generer_module(self._lead('triphase'))
        self.assertEqual(r_module.status_code, 201, r_module.data)
        r_vente = self._from_layout(self._lead('triphase'))
        self.assertEqual(r_vente.status_code, 201, r_vente.data)
        module = self._assert_jamais_mono(
            Devis.objects.get(pk=r_module.data['devis']))
        vente = self._assert_jamais_mono(
            Devis.objects.get(pk=r_vente.data['id']))
        self.assertEqual(sorted(module), sorted(vente))

    def test_module_lead_isole_compose_onduleur_autonome(self):
        from apps.ventes.solar_classification import (
            is_offgrid_inverter, is_reseau_inverter)
        for nom, sku, prix in (
                ('Onduleur Off-Grid Deye 8kW', 'A361-OFF-8', '16000'),
                ('Batterie lithium 5 kWh', 'A361-BAT-5', '15000')):
            Produit.objects.create(
                company=self.company, nom=nom, sku=sku,
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=100)
        for geste in (self._generer_module, self._from_layout):
            with self.subTest(geste=geste.__name__):
                r = geste(self._lead('aucun'))
                self.assertEqual(r.status_code, 201, r.data)
                pk = r.data.get('devis') or r.data.get('id')
                devis = Devis.objects.get(pk=pk)
                onduleurs = _onduleurs(devis)
                self.assertTrue(any(is_offgrid_inverter(o)
                                    for o in onduleurs), onduleurs)
                self.assertFalse(any(is_reseau_inverter(o)
                                     for o in onduleurs), onduleurs)
                self.assertTrue(any('batterie' in _norm(ligne.designation)
                                    for ligne in devis.lignes.all()))

    def test_module_lead_isole_sans_kit_autonome_refus_nomme(self):
        # CI #1004 — chaque porte garde SON statut publié : le module
        # calepinage (generer-devis) remonte le refus ventes « mot pour mot »
        # (contrat calepinage, test_api_generer_devis) ; les deux gestes servent
        # le 409 d'état (e8ca995cd). Pas de subTest : un échec doit rester un
        # texte simple (classe de bug 30, MaybeEncodingError).
        for geste, statut in ((self._generer_module, 409), (self._from_layout, 409)):
            avant = Devis.objects.filter(company=self.company).count()
            r = geste(self._lead('aucun'))
            self.assertEqual(r.status_code, statut, '%s : %s' % (geste.__name__, r.content.decode()))
            self.assertIn('hors_reseau', r.data, geste.__name__)
            self.assertTrue(str(r.data['hors_reseau']).strip(), geste.__name__)
            self.assertEqual(
                Devis.objects.filter(company=self.company).count(), avant, geste.__name__)

    def test_from_layout_refus_conformes_au_contrat(self):
        # ACAL368 — le contrat nomme les deux refus 409 (ENF11), plus aucun 422.
        contrat = json.loads((Path(__file__).resolve().parent.parent / 'contract_samples'
                              / 'devis_from_layout.json').read_text(encoding='utf-8'))
        self.assertFalse([k for k in contrat if k.startswith('exemple_422')])
        self.assertEqual(sorted(contrat['exemple_409_preflight']), ['detail', 'errors'])
        r = self._from_layout(self._lead('aucun'))
        self.assertEqual(r.status_code, 409, r.content.decode())
        self.assertEqual(sorted(r.data), sorted(contrat['exemple_409_hors_reseau']))

    def test_preflight_lit_la_phase_du_lead(self):
        from apps.ventes.domain import geometrie
        from apps.ventes.domain.taille import AutoDevisError

        reel = geometrie.verifier
        with mock.patch.object(geometrie, 'verifier',
                               side_effect=reel) as espion:
            geometrie.validate_composition_for_layout(
                dict(LAYOUT), self.company, lead=self._lead('triphase'))
        intention = espion.call_args.args[0]
        self.assertEqual(intention.phase, 'triphase')
        self.assertFalse(intention.hors_reseau)

        with mock.patch.object(geometrie, 'verifier',
                               side_effect=reel) as espion:
            try:
                geometrie.validate_composition_for_layout(
                    dict(LAYOUT), self.company, lead=self._lead('aucun'))
            except AutoDevisError as refus:
                self.assertEqual(refus.field, 'hors_reseau')
        self.assertTrue(espion.call_args.args[0].hors_reseau)

        # Sans lead : aucun filtre, comportement d'hier.
        with mock.patch.object(geometrie, 'verifier',
                               side_effect=reel) as espion:
            geometrie.validate_composition_for_layout(dict(LAYOUT),
                                                      self.company)
        self.assertIsNone(espion.call_args.args[0].phase)
        self.assertFalse(espion.call_args.args[0].hors_reseau)
