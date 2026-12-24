"""ACHT1528 — une réserve RETIRÉE (saisie par erreur) n'est plus une réserve
ouverte, pour aucun lecteur, et refuse tout geste (409 en clair).

Run :
    python manage.py test apps.installations.tests_reserve_retiree -v2
"""
import datetime
import json
import re
from pathlib import Path

from django.test import TestCase
from django.utils import timezone

from apps.installations.carte_chantier import _faits_de_la_page
from apps.installations.intervention_pdf import _reserves_payload
from apps.installations.models import (
    CommissioningRecord, Installation, Intervention, Reserve, StageModele,
)
from apps.installations.selectors import pv_recette_ci, recette_ci_portail
from apps.installations.services import (
    recette_a_reserve_ouverte, seed_stages, stage_gate_status,
)
from apps.installations.tests_ch3_commissioning import (
    BASE, auth, make_company, make_installation, make_user,
)

_ICI = Path(__file__).resolve().parent
_LIGNE = json.loads((_ICI / 'contract_samples' / 'recette_ci.json').read_text(
    encoding='utf-8'))['exemple']['reserves'][0]


class ReserveRetireeTests(TestCase):
    def setUp(self):
        self.company = make_company()
        seed_stages(self.company)
        self.user = make_user(self.company)
        self.api = auth(self.user)
        self.inst = make_installation(self.company, statut=Installation.Statut.RECEPTIONNE)
        Installation.objects.filter(pk=self.inst.pk).update(
            date_reception=datetime.date(2026, 10, 13),
            type_installation=Installation.TypeInstallation.INDUSTRIEL)
        self.inst.refresh_from_db()
        self.interv = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention='pose', created_by=self.user)
        self.chantier = f'{BASE}/chantiers/{self.inst.id}'
        self.iv = f'{BASE}/interventions/{self.interv.id}'

    def _reserve(self, *, retiree=True, **kw):
        kw = {'description': 'Rayure sur le cadre', 'intervention': self.interv, **kw}
        reserve = Reserve.objects.create(company=self.company, **kw)
        if retiree:
            self._retirer(reserve)
        return reserve

    def _retirer(self, reserve):
        reserve.retiree_le = timezone.now()
        reserve.retiree_par = self.user
        reserve.motif_retrait = 'Saisie en double'
        reserve.save()

    def _refuse(self, reponse, geste):
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('Réserve retirée le', reponse.data['detail'])
        self.assertIn(f'{geste} impossible', reponse.data['detail'])

    # ── Les lecteurs ────────────────────────────────────────────────────────
    def test_bloquante_retiree_n_empeche_plus_remise_ni_reception_definitive(self):
        reserve = self._reserve(retiree=False, bloquante=True, origine='recette')
        remise = StageModele.objects.get(company=self.company, cle='remise_client')

        def raisons():
            return ' '.join(stage_gate_status(self.inst, remise)['raisons'])
        self.assertIn('Rayure sur le cadre', raisons())
        definitive = f'{self.chantier}/reception-definitive/'
        self.assertEqual(self.api.post(definitive, {}, format='json').status_code, 409)
        self._retirer(reserve)
        self.assertNotIn('Rayure sur le cadre', raisons())
        self.assertFalse(recette_a_reserve_ouverte(self.inst))
        r = self.api.post(definitive, {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_absente_du_pv_du_portail_du_compte_rendu_et_des_compteurs(self):
        CommissioningRecord.objects.create(company=self.company, installation=self.inst)
        self._reserve()
        self._reserve(retiree=False, description='Goulotte à refixer')
        attendu = ['Goulotte à refixer']

        def textes(lignes):
            return [ligne['description'] for ligne in lignes]
        self.assertEqual(textes(pv_recette_ci(self.inst)['reserves']), attendu)
        self.assertEqual(textes(recette_ci_portail(
            self.company, self.inst.client_id, self.inst.id)['reserves_ouvertes']), attendu)
        self.assertEqual(textes(_reserves_payload(self.interv)), attendu)
        faits = _faits_de_la_page([self.inst], {}, timezone.localdate())
        self.assertEqual(faits[self.inst.pk]['reserves_ouvertes'], 1)
        self.assertEqual(self.api.get(f'{self.iv}/').data['reserves_ouvertes'], 1)
        r = self.api.get(f'{BASE}/interventions/')
        ligne = next(x for x in (r.data['results'] if 'results' in r.data else r.data)
                     if x['id'] == self.interv.id)
        self.assertEqual(ligne['reserves_ouvertes'], 1)

    def test_les_listes_disent_le_retrait(self):
        """La réserve retirée reste lisible, avec qui, quand et pourquoi."""
        self._reserve()
        en_vigueur = self._reserve(retiree=False)
        for url in (f'{self.chantier}/reserves/', f'{self.iv}/reserves/'):
            with self.subTest(url=url):
                lignes = {x['id']: x for x in self.api.get(url).data}
                self.assertEqual(len(lignes), 2)
                self.assertIsNone(lignes.pop(en_vigueur.id)['retrait'])
                retrait = lignes.popitem()[1]['retrait']
                self.assertEqual(set(retrait), {'le', 'par', 'motif'})
                self.assertEqual(retrait['motif'], 'Saisie en double')
        ligne = self.api.get(f'{self.chantier}/reserves/').data[0]
        self.assertEqual(set(ligne), set(_LIGNE))

    def test_une_seule_definition_d_une_reserve_ouverte(self):
        """Aucun module ne filtre « ouverte » hors de ``filtre_reserves_ouvertes``."""
        motif = re.compile(r'statut(__in)?=\[?(Reserve\.Statut\.OUVERTE)')
        for chemin in [*_ICI.glob('*.py'), *(_ICI / 'views').glob('*.py')]:
            if chemin.name.startswith('test') or chemin.name == 'selectors_recette.py':
                continue
            with self.subTest(module=chemin.name):
                self.assertIsNone(motif.search(chemin.read_text(encoding='utf-8')))

    # ── Les gestes ──────────────────────────────────────────────────────────
    def test_lever_refuse(self):
        reserve = self._reserve()
        self._refuse(self.api.post(f'{self.chantier}/reserves/{reserve.id}/lever/',
                                   {}, format='json'), 'levée')
        reserve.refresh_from_db()
        self.assertEqual(reserve.statut, Reserve.Statut.OUVERTE)

    def test_resoudre_et_rouvrir_refuses(self):
        reserve = self._reserve(statut=Reserve.Statut.RESOLUE)
        for statut in ('resolue', 'ouverte'):
            with self.subTest(statut=statut):
                self._refuse(self.api.post(
                    f'{self.iv}/resoudre-reserve/',
                    {'reserve': reserve.id, 'statut': statut}, format='json'),
                    'changement de statut')
        reserve.refresh_from_db()
        self.assertEqual(reserve.statut, Reserve.Statut.RESOLUE)

    def test_modifier_refuse(self):
        reserve = self._reserve()
        self._refuse(self.api.post(
            f'{self.iv}/modifier-reserve/',
            {'reserve': reserve.id, 'description': 'Autre'}, format='json'), 'modification')
        reserve.refresh_from_db()
        self.assertEqual(reserve.description, 'Rayure sur le cadre')

    def test_devis_de_reparation_refuse(self):
        from apps.ventes.models import Devis
        reserve = self._reserve()
        self._refuse(self.api.post(
            f'{self.iv}/generer-devis-reserve/', {'reserve': reserve.id}, format='json'),
            'devis de réparation')
        self.assertFalse(Devis.objects.filter(company=self.company).exists())

    def test_ticket_resolu_ne_leve_pas_une_reserve_retiree(self):
        """Les autres réserves du ticket sont levées, la retirée reste intacte."""
        from apps.installations.receivers import _lever_reserves_on_ticket_resolu
        from apps.sav.services import create_corrective_ticket
        ticket = create_corrective_ticket(
            company=self.company, client=self.inst.client, installation=self.inst,
            description='Rayure', created_by=self.user)
        retiree = self._reserve(ticket=ticket)
        autre = self._reserve(retiree=False, ticket=ticket)
        _lever_reserves_on_ticket_resolu(
            sender=None, ticket=ticket, company=self.company, user=self.user)
        retiree.refresh_from_db()
        autre.refresh_from_db()
        self.assertEqual((retiree.statut, autre.statut),
                         (Reserve.Statut.OUVERTE, Reserve.Statut.RESOLUE))
