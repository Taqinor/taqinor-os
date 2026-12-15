"""QJR565 — le portail client dit « Document mis à jour le … » sur un devis
corrigé après envoi : ``devis_du_client_portail`` (servi par GET
/api/django/portail/mes-devis/) porte ``mis_a_jour_le`` = date de
``etude_params.resync_apres_envoi`` (null sinon, jamais updated_at).

Contrat partagé : ``apps/portail/contract_samples/mes_devis_liste.json``
(QJR514).

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_portail_devis_mis_a_jour"
"""
import json
from decimal import Decimal
from pathlib import Path

from django.test import TestCase

from apps.crm.models import Client
from apps.ventes.models import Devis
from apps.ventes.selectors import devis_du_client_portail
from authentication.models import Company

CONTRAT = json.loads(
    (Path(__file__).resolve().parents[2] / 'portail' / 'contract_samples'
     / 'mes_devis_liste.json').read_text(encoding='utf-8'))


class TestPortailDevisMisAJour(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='QJR565 Co', slug='qjr565-co')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client QJR565')

    def _devis(self, reference, statut, etude_params=None):
        return Devis.objects.create(
            company=self.company, reference=reference,
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'),
            etude_params=etude_params or {})

    def _lignes(self):
        return {ligne['id']: ligne for ligne in
                devis_du_client_portail(self.company, self.client_obj.id)}

    def test_envoye_corrige_porte_la_date(self):
        date = CONTRAT['exemple']['results'][0]['mis_a_jour_le']
        d = self._devis('DEV-QJR565-1', 'envoye',
                        {'resync_apres_envoi': {'date': date}})
        self.assertEqual(self._lignes()[d.id]['mis_a_jour_le'], date)

    def test_envoye_jamais_corrige_null(self):
        d = self._devis('DEV-QJR565-2', 'envoye')
        self.assertIsNone(self._lignes()[d.id]['mis_a_jour_le'])

    def test_brouillon_toujours_exclu(self):
        d = self._devis('DEV-QJR565-3', 'brouillon',
                        {'resync_apres_envoi': {'date': '2026-09-29T14:05:00+00:00'}})
        self.assertNotIn(d.id, self._lignes())

    def test_ligne_porte_les_cles_du_contrat(self):
        d = self._devis('DEV-QJR565-4', 'envoye')
        self.assertEqual(set(self._lignes()[d.id]),
                         set(CONTRAT['exemple']['results'][0]))

    def test_acceptable_servi_par_le_serveur(self):
        # ERR-PORTAIL-ACCEPTER-DEVIS-REFUSE — « Accepter » ne se propose que
        # pour un devis que accept_devis accepterait (une seule source).
        # CADV132/S3 — « Devis final » coché : la signature est ouverte.
        attendu = {'envoye': True, 'accepte': False, 'refuse': False,
                   'expire': False}
        ids = {s: self._devis('DEV-ERRP-%s' % s, s, {'devis_final': True}).id
               for s in attendu}
        lignes = self._lignes()
        for statut, ok in attendu.items():
            self.assertIs(lignes[ids[statut]]['acceptable'], ok, statut)

    def test_envoye_non_final_pas_acceptable_au_portail(self):
        # S3 (revue r3) — même règle que la garde (signature_ouverte) : un
        # devis envoyé pas encore final ne propose pas « Accepter ».
        from apps.ventes.public.payload_visite import signature_ouverte
        d = self._devis('DEV-ERRP-NONFINAL', 'envoye')
        self.assertIs(self._lignes()[d.id]['acceptable'], signature_ouverte(d))
        self.assertIs(self._lignes()[d.id]['acceptable'], False)
        # T2-05 — le portail dit POURQUOI (même règle, aucune copie).
        self.assertEqual(self._lignes()[d.id]['motif_non_acceptable'],
                         'visite_avant_signature')

    def test_motif_null_quand_acceptable_ou_hors_visite(self):
        final = self._devis('DEV-T205-FINAL', 'envoye', {'devis_final': True})
        refuse = self._devis('DEV-T205-REFUSE', 'refuse')
        lignes = self._lignes()
        self.assertIsNone(lignes[final.id]['motif_non_acceptable'])
        self.assertIsNone(lignes[refuse.id]['motif_non_acceptable'])
