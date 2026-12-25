"""ADEV2 — contrat d'abord (PACT10) de la page publique : `proposal_accept.json`
(corps, réponse 200, 409 aux codes FERMÉS, 409 `aucun_canal` de l'OTP) et les
cinq clés ADDITIVES de `proposal_data.json` (fragment `exemple_adev2`), en
copies JSON-égales backend ET `apps/web`.

Contrat seul : aucune vue n'est appelée ici.

Run :
    docker compose exec django_core python manage.py test \
        apps.ventes.tests.test_adev2_contrat_proposal_accept -v 2
"""
import json
from pathlib import Path

from django.test import SimpleTestCase, TestCase

ECHANTILLONS = Path(__file__).resolve().parent.parent / 'contract_samples'
DEPOT = Path(__file__).resolve().parents[5]
WEB = DEPOT / 'apps' / 'web' / 'src' / 'contract_samples'

CODES_409 = [
    'version_remplacee', 'inactive', 'expiree', 'brouillon',
    'empreinte_perimee', 'validation_requise', 'statut',
    'vente_active_existante', 'ice_divergent',
    'visite_avant_signature',  # CADV132
]
CLES_ADDITIVES = {
    'economies_cumul_25_ans', 'empreinte_contenu', 'offre_expiree',
    'date_expiration', 'pdf_disponible',
}


def _lire(chemin):
    return json.loads(chemin.read_text(encoding='utf-8'))


class ContratProposalAcceptTests(SimpleTestCase):

    def setUp(self):
        self.accept = _lire(ECHANTILLONS / 'proposal_accept.json')
        self.data = _lire(ECHANTILLONS / 'proposal_data.json')

    def test_codes_409_fermes_et_corps(self):
        doc = self.accept
        self.assertEqual(
            doc['endpoint'], 'POST /api/django/public/proposal/<token>/accept/')
        # Corps : l'empreinte du contenu lu est déclarée et documentée.
        self.assertIn('empreinte_contenu', doc['exemple'])
        self.assertIsInstance(doc['exemple']['empreinte_contenu'], str)
        self.assertTrue(doc['exemple']['empreinte_contenu'])
        self.assertIn('empreinte_contenu', doc['corps'])
        # Réponse 200 : porte `paiement`.
        self.assertIn('paiement', doc['reponse_200'])
        self.assertEqual(doc['reponse_200']['statut'], 'accepte')
        # 409 : liste FERMÉE, chaque code a sa réponse {detail, code} exacte.
        self.assertEqual(doc['codes_409'], CODES_409)
        reponses = {k: v for k, v in doc['reponses_409'].items()
                    if k != 'forme'}
        self.assertEqual(set(reponses), set(CODES_409))
        for code, corps in reponses.items():
            with self.subTest(code=code):
                self.assertEqual(set(corps), {'detail', 'code'})
                self.assertEqual(corps['code'], code)
                self.assertTrue(corps['detail'].strip())

    def test_recu_deux_empreintes_nommees(self):
        """ADEV104 — le reçu nomme le défi reçu (``empreinte_lue``) et le
        sceau stocké (``empreinte_scellee``) ; ``empreinte_contenu`` reste
        servie un cycle, alias du sceau. Forme = sortie réelle de ``recu_de``."""
        from datetime import datetime
        from types import SimpleNamespace
        from apps.ventes.public.signature_views import recu_de
        recu = self.accept['reponse_200']['recu']
        self.assertEqual(recu['empreinte_lue'],
                         self.accept['exemple']['empreinte_contenu'])
        self.assertNotEqual(recu['empreinte_lue'], recu['empreinte_scellee'])
        self.assertEqual(recu['empreinte_contenu'], recu['empreinte_scellee'])
        sig = SimpleNamespace(
            content_hash=recu['empreinte_scellee'],
            signed_pdf_sha256=recu['empreinte_pdf'],
            signed_at=datetime.fromisoformat(recu['signe_le']))
        self.assertEqual(recu_de(sig, recu['empreinte_lue']), recu)
        self.assertEqual(recu_de(sig)['empreinte_lue'], '')
        for cle in ('empreinte_lue', 'empreinte_scellee', 'empreinte_contenu'):
            self.assertIn(f'`{cle}`', self.accept['corps']['recu'])

    def test_otp_409_aucun_canal(self):
        otp = self.accept['otp']
        self.assertEqual(otp['reponse_409']['code'], 'aucun_canal')
        self.assertEqual(set(otp['reponse_409']), {'detail', 'code'})
        self.assertEqual(otp['reponse_200'], {'detail': 'Code envoyé.'})

    def test_aucun_statut_nouveau(self):
        """Règle #4 : la réponse ne connaît que les statuts Devis existants."""
        from apps.ventes.models import Devis
        self.assertIn(self.accept['reponse_200']['statut'],
                      set(Devis.Statut.values))

    def test_cles_additives_de_proposal_data(self):
        fragment = self.data['exemple_adev2']
        self.assertEqual(set(fragment), CLES_ADDITIVES)
        # Additives : jamais `null` dans le contrat (bloc additif_vs_null).
        for cle, valeur in fragment.items():
            with self.subTest(cle=cle):
                self.assertIsNotNone(valeur)
        self.assertEqual(
            fragment['economies_cumul_25_ans'],
            {'sans_batterie': 342314, 'avec_batterie': 346653})
        self.assertIsInstance(fragment['offre_expiree'], bool)
        self.assertIsInstance(fragment['pdf_disponible'], bool)
        self.assertEqual(
            fragment['empreinte_contenu'],
            self.accept['exemple']['empreinte_contenu'])
        for cle in CLES_ADDITIVES:
            self.assertIn(cle, self.data['notes_adev2'])
        # `exemple` (forme_serveur: complete) ne porte une de ces clés que
        # lorsque la vue l'émet (moitié serveur ADEV49-ADEV52, PACT11).
        vue = (ECHANTILLONS.parent / 'public_views.py').read_text(
            encoding='utf-8')
        for cle in CLES_ADDITIVES:
            if cle in self.data['exemple']:
                with self.subTest(cle=cle):
                    self.assertIn(f"payload['{cle}']", vue)
                    self.assertEqual(self.data['exemple'][cle], fragment[cle])

    def test_date_de_modification_apres_acceptation_sans_l_instantane(self):
        """APOD77 — seule la date part chez le client, jamais l'instantané ni
        son identifiant ; ``null`` sans modification ou marqueur illisible."""
        from apps.ventes.public.payload_visite import modification_publique
        self.assertEqual(
            modification_publique({'modifie_apres_acceptation': {
                'date': '2026-12-05', 'instantane': 42}}),
            {'date': '2026-12-05'})
        for etude in (None, {}, {'modifie_apres_acceptation': None},
                      {'modifie_apres_acceptation': True},
                      {'modifie_apres_acceptation': {'instantane': 42}}):
            with self.subTest(etude=etude):
                self.assertIsNone(modification_publique(etude))
        self.assertIsNone(self.data['exemple']['modifie_apres_acceptation'])

    def test_avenant_vnt2(self):
        """VNT2 : réponse `avenant_signe` et clé `avenant` (fragments)."""
        rep = self.accept['avenant_signe']['reponse_200']
        self.assertIn('signe_le', rep['avenant_signe'])
        self.assertEqual(rep['statut'], 'accepte')
        for nom, a_signer in (('exemple_avenant_a_signer', True),
                              ('exemple_avenant_signe', False)):
            with self.subTest(nom=nom):
                avenant = self.data[nom]['avenant']
                self.assertEqual(set(avenant),
                                 {'a_signer', 'remplace', 'signe_le'})
                self.assertIs(avenant['a_signer'], a_signer)
                self.assertIn('reference', avenant['remplace'])
        # Additive : `avenant` n'est déclaré que dans `exemple` (VNT61, la
        # page publique le lit) et dans les deux exemples dédiés — jamais
        # dans les autres exemples existants.
        self.assertEqual(set(self.data['exemple']['avenant']),
                         {'a_signer', 'remplace', 'signe_le'})
        for nom, exemple in self.data.items():
            if (nom.startswith('exemple') and isinstance(exemple, dict)
                    and nom not in ('exemple', 'exemple_avenant_a_signer',
                                    'exemple_avenant_signe')):
                with self.subTest(nom=nom):
                    self.assertNotIn('avenant', exemple)

    def test_copies_web_json_egales(self):
        if not WEB.is_dir():  # pragma: no cover — image backend sans apps/web
            self.skipTest('apps/web absent de cet environnement')
        for nom in ('proposal_accept.json', 'proposal_data.json'):
            with self.subTest(nom=nom):
                self.assertEqual(_lire(WEB / nom), _lire(ECHANTILLONS / nom))


class ModificationApresAcceptationServieTests(TestCase):
    """APOD77 — la route publique : la date seule à la racine, et le marqueur
    brut absent de ``quote`` (qui republie l'étude du devis)."""

    def test_date_servie_sans_instantane_nulle_part(self):
        from apps.ventes.models import ShareLink
        from apps.ventes.tests.test_adev50_cumul_25_ans_servi import (
            devis_deux_options, lire)
        for slug, marque, attendu in (
                ('apod77a', {'date': '2026-12-05', 'instantane': 987654321},
                 {'date': '2026-12-05'}),
                ('apod77b', None, None)):
            with self.subTest(slug=slug):
                devis = devis_deux_options(slug, statut='accepte')
                if marque:
                    devis.etude_params['modifie_apres_acceptation'] = marque
                    devis.save(update_fields=['etude_params'])
                lien = ShareLink.objects.create(company=devis.company, devis=devis)
                resp = lire(lien.token)
                self.assertEqual(resp.status_code, 200, resp.content[:300])
                corps = resp.json()
                self.assertIn('modifie_apres_acceptation', corps)
                self.assertEqual(corps['modifie_apres_acceptation'], attendu)
                self.assertNotIn('modifie_apres_acceptation',
                                 corps['quote'].get('etude') or {})
                self.assertNotIn('instantane', resp.content.decode())
                self.assertNotIn('987654321', resp.content.decode())


class RefusVisiteAvantSignatureTests(TestCase):
    """CADV132 (fondateur 12/12/2026) — avant le devis final, les trois portes
    de signature de la page publique rendent le 409 ``visite_avant_signature``
    du contrat, sans aucun effet ; après « Devis final », l'agricole et
    l'acceptation par l'équipe : inchangés."""

    def setUp(self):
        import uuid
        from decimal import Decimal
        from django.core.cache import cache
        from rest_framework.test import APIClient
        from apps.crm.models import Client
        from apps.ventes.models import Devis, ShareLink
        from authentication.models import Company
        cache.clear()
        self.company = Company.objects.create(nom='cadv132', slug='cadv132')
        client = Client.objects.create(company=self.company, nom='Client', prenom='CADV132')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-CADV132-1', client=client,
            statut=Devis.Statut.ENVOYE, taux_tva=Decimal('20'))
        self.link = ShareLink.objects.create(
            company=self.company, devis=self.devis, token=str(uuid.uuid4()))
        self.api = APIClient()
        self.refus = _lire(ECHANTILLONS / 'proposal_accept.json')[
            'ajout_cadv127_refus_visite']['reponse_409']

    def _post(self, suffixe, corps=None):
        return self.api.post(f'/api/django/public/proposal/{self.link.token}/{suffixe}/',
                             corps or {}, format='json')

    def _corps_signature(self):
        from apps.ventes.public.signature_views import empreinte_contenu
        return {'nom': 'M. Client', 'consent_esign': True,
                'empreinte_contenu': empreinte_contenu(self.devis)}

    def _cocher_devis_final(self):
        from apps.ventes.models import Devis
        Devis.objects.filter(pk=self.devis.pk).update(etude_params={'devis_final': True})
        self.devis.refresh_from_db()

    def test_trois_portes_409_contrat_sans_effet(self):
        from django.core.cache import cache
        from apps.ventes.domain.cycle_vie import _otp_cache_key
        from apps.ventes.models import Devis, DevisSignature
        for porte, corps in (('accept', self._corps_signature()), ('otp', {}), ('virement', {})):
            with self.subTest(porte=porte):
                resp = self._post(porte, corps)
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(resp.data, self.refus)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ENVOYE)
        self.assertEqual(self.devis.accepte_par_nom or '', '')
        self.assertFalse(DevisSignature.objects.filter(devis=self.devis).exists())
        self.assertIsNone(cache.get(_otp_cache_key(self.link.token)))
        self.assertIn('visite_avant_signature', _lire(ECHANTILLONS / 'proposal_accept.json')['codes_409'])

    def test_devis_final_coche_signe_comme_avant(self):
        from apps.ventes.models import Devis
        self._cocher_devis_final()
        resp = self._post('accept', self._corps_signature())
        self.assertEqual(resp.status_code, 200, resp.data)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)

    def test_agricole_garde_la_signature(self):
        from apps.ventes.models import Devis
        Devis.objects.filter(pk=self.devis.pk).update(mode_installation='agricole')
        self.devis.refresh_from_db()
        resp = self._post('otp')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertNotEqual(resp.data.get('code'), 'visite_avant_signature')

    def test_acceptation_par_l_equipe_inchangee(self):
        from apps.ventes.models import Devis
        from apps.ventes.services import accept_devis
        accepte = accept_devis(devis=self.devis, user=None, nom='M. Client', ip='81.0.0.1')
        self.assertEqual(accepte.statut, Devis.Statut.ACCEPTE)
