"""CIQ628 — réserves de réception au niveau du chantier (bloquante ou non,
échéance, responsable), exigées par « conforme avec réserves ».
"""
import json
from pathlib import Path
from unittest import mock

from django.test import TestCase

from apps.installations.models import (
    Installation, Intervention, Reserve, StageModele,
)
from apps.installations.services import (
    ESSAIS_RECETTE, _gardes_ci, ensure_commissioning_record, seed_stages,
    stage_gate_status,
)
from apps.installations.tests_ch3_commissioning import (
    BASE, auth, make_company, make_installation, make_user,
)

TOUS_VRAIS = {champ: True for champ in ESSAIS_RECETTE}
_CONTRAT = (Path(__file__).resolve().parent / 'contract_samples'
            / 'recette_ci.json')


class ReservesChantierTests(TestCase):
    def setUp(self):
        self.company = make_company()
        seed_stages(self.company)
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.inst = make_installation(self.company)
        self.url = f'{BASE}/chantiers/{self.inst.id}/reserves/'

    def _ajouter(self, **corps):
        corps.setdefault('description', 'Étiquette manquante coffret AC')
        return self.api.post(self.url, corps, format='json')

    def _stage_remise(self):
        return StageModele.objects.get(company=self.company,
                                       cle='remise_client')

    def test_corps_hors_schema_400_jamais_500(self):
        # api-fuzz full : NUL, date non stricte, énumération, types.
        for corps in ({'description': 'a\x00b'}, {'description': '   '},
                      {'description': 'x', 'date_echeance': '2026-1-5'},
                      {'description': 'x', 'origine': 'inconnue'},
                      {'description': 'x', 'bloquante': 'true'},
                      {'description': 12}, {}):
            r = self.api.post(self.url, corps, format='json')
            self.assertEqual(r.status_code, 400, (corps, r.content))
        r = self.api.post(self.url, [1, 2], format='json')
        self.assertEqual(r.status_code, 400, r.content)
        self.assertEqual(Reserve.objects.filter(
            installation=self.inst).count(), 0)

    def test_reserve_bloquante_ouverte_remise_refusee_puis_levee(self):
        r = self._ajouter(bloquante=True, origine='recette',
                          date_echeance='2026-10-26',
                          responsable='Équipe pose')
        self.assertEqual(r.status_code, 201, r.data)
        statut = stage_gate_status(self.inst, self._stage_remise())
        self.assertTrue(any('Étiquette manquante coffret AC' in raison
                            for raison in statut['raisons']), statut)
        r = self.api.post(f"{self.url}{r.data['id']}/lever/", {},
                          format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'resolue')
        self.assertIsNotNone(r.data['levee_le'])
        statut = stage_gate_status(self.inst, self._stage_remise())
        self.assertFalse(any('Réserve' in raison
                             for raison in statut['raisons']), statut)
        reserve = Reserve.objects.get(pk=r.data['id'])
        self.assertEqual(reserve.levee_par, self.user)

    def test_reserve_non_bloquante_listee_sans_bloquer(self):
        self._ajouter(bloquante=False, description='Nettoyage final')
        statut = stage_gate_status(self.inst, self._stage_remise())
        self.assertFalse(any('Nettoyage' in r for r in statut['raisons']))
        self.assertTrue(any('Nettoyage' in a
                            for a in statut['avertissements']))

    def test_conforme_avec_reserves_sans_reserve_409_fr(self):
        rec = ensure_commissioning_record(self.inst)
        url = f'{BASE}/recettes-commissioning/{rec.id}/'
        r = self.api.patch(url, dict(TOUS_VRAIS, resultat='reserves'),
                           format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('réserve de recette', str(r.data['resultat']))
        self._ajouter(origine='recette')
        r = self.api.patch(url, dict(TOUS_VRAIS, resultat='reserves'),
                           format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['resultat'], 'reserves')

    def test_reserve_d_une_autre_societe_404(self):
        autre = make_company()
        inst_autre = make_installation(autre)
        reserve = Reserve.objects.create(
            company=autre, installation=inst_autre, description='X',
            origine='recette')
        r = self.api.post(f'{self.url}{reserve.id}/lever/', {},
                          format='json')
        self.assertEqual(r.status_code, 404)
        r = self.api.get(f'{BASE}/chantiers/{inst_autre.id}/reserves/')
        self.assertEqual(r.status_code, 404)

    def test_lever_rid_hors_borne_404_et_resolution_typee(self):
        # ERR-ENF11-FUZZ-INSTALLATIONS — un `rid` au-delà de la clé entière
        # PostgreSQL rendait une réponse vide sans Content-Type : 404 JSON ;
        # `resolution: 0` n'est plus avalé par un `or ''` (400).
        r = self.api.post(f'{self.url}37970605590221951622647947373513489266/lever/',
                          {}, format='json')
        self.assertEqual(r.status_code, 404)
        self.assertEqual(r['Content-Type'], 'application/json')
        r = self._ajouter()
        r = self.api.post(f"{self.url}{r.data['id']}/lever/",
                          {'resolution': 0}, format='json')
        self.assertEqual(r.status_code, 400, r.data)
        self.assertIn('resolution', r.data)

    def test_lever_deux_fois_409_et_resoudre_trace_l_auteur(self):
        """ACSV40 (C-ACSV-144) — une seule porte de levée : lever une réserve
        déjà levée rend 409 sans réécrire date ni auteur ; « Résoudre » de
        l'intervention délègue la levée (auteur, note, résolution gardée).
        ROUGE AVANT : 200, `resolue_le` réécrit ; `levee_par` vide."""
        import datetime

        from django.utils import timezone

        from apps.installations.models import InstallationActivity
        leve_le = timezone.make_aware(datetime.datetime(2026, 11, 1, 10, 0))
        r1 = Reserve.objects.create(
            company=self.company, installation=self.inst, description='Câble',
            statut=Reserve.Statut.RESOLUE, resolue_le=leve_le,
            levee_par=self.user, resolution='Câble posé')
        b = make_user(self.company)
        api_b = auth(b)
        r = api_b.post(f'{self.url}{r1.id}/lever/', {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], 'Réserve déjà levée le 01/11/2026.')
        r1.refresh_from_db()
        self.assertEqual((r1.resolue_le, r1.levee_par_id), (leve_le, self.user.id))
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user)
        r2 = Reserve.objects.create(
            company=self.company, intervention=iv, description='Joint',
            resolution='Joint repris')
        r = api_b.post(f'{BASE}/interventions/{iv.id}/resoudre-reserve/',
                       {'reserve': r2.id, 'resolution': ''}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r2.refresh_from_db()
        self.assertEqual(r2.statut, Reserve.Statut.RESOLUE)
        self.assertEqual(r2.levee_par, b)
        self.assertEqual(r2.resolution, 'Joint repris')
        self.assertTrue(InstallationActivity.objects.filter(
            installation=self.inst, body='Réserve levée : Joint').exists())

    def test_reserve_bloquante_apres_definitive_409(self):
        """ACSV97 (C-ACSV-045 c) — définitive prononcée : une réserve
        bloquante rend 409 sans rien créer ; une non bloquante reste acceptée.
        ROUGE AVANT : 201."""
        import datetime
        Installation.objects.filter(pk=self.inst.pk).update(
            date_reception=datetime.date(2026, 10, 1),
            date_reception_definitive=datetime.date(2026, 11, 6))
        r = self._ajouter(bloquante=True, origine='reception')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'],
                         'Réception définitive prononcée le 06/11/2026 : ouvrez un ticket SAV.')
        self.assertFalse(Reserve.objects.filter(installation=self.inst).exists())
        r = self._ajouter(bloquante=False, origine='reception')
        self.assertEqual(r.status_code, 201, r.data)
        # Le Directeur n'est jamais dans une impasse : son passe-outre crée.
        from core import passe_outre
        with mock.patch.object(passe_outre, 'accorde', return_value=True), \
                mock.patch.object(passe_outre, 'tracer') as tracer:
            r = self._ajouter(bloquante=True, origine='reception')
        self.assertEqual((r.status_code, r.data['bloquante']), (201, True))
        tracer.assert_called_once()

    def test_company_jamais_prise_du_corps(self):
        autre = make_company()
        r = self._ajouter(company=autre.id)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Reserve.objects.get(pk=r.data['id']).company,
                         self.company)

    def test_reserves_d_intervention_inchangees_et_listees(self):
        interv = Intervention.objects.create(
            company=self.company, installation=self.inst)
        Reserve.objects.create(company=self.company, intervention=interv,
                               description='Reprise câble')
        r = self.api.get(self.url)
        self.assertEqual(r.status_code, 200)
        self.assertEqual([x['origine'] for x in r.data], ['intervention'])

    def test_sortie_conforme_au_contrat(self):
        contrat = json.loads(_CONTRAT.read_text(encoding='utf-8'))
        modele = contrat['exemple']['reserves'][0]
        r = self._ajouter(origine='recette', date_echeance='2026-10-26')
        self.assertEqual(set(r.data), set(modele))
        ensure_commissioning_record(self.inst)
        r = self.api.get(f'{BASE}/chantiers/{self.inst.id}/recette/')
        self.assertEqual(set(r.data['reserves'][0]), set(modele))

    def test_gardes_ci_refuse_receptionne_avec_bloquante(self):
        self.inst.type_installation = 'industriel'
        self.inst.regime_8221 = 'declaration_bt'
        self.inst.statut = Installation.Statut.INSTALLE
        self.inst.save()
        Reserve.objects.create(company=self.company, installation=self.inst,
                               description='Garde-corps', bloquante=True,
                               origine='reception')
        raisons = _gardes_ci(self.inst, Installation.Statut.RECEPTIONNE)
        self.assertTrue(any('Garde-corps' in r for r in raisons), raisons)
