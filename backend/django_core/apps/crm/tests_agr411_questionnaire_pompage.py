"""AGR411 — lien « questionnaire client » : une section POMPAGE, et plus jamais
piscine/clim/toit pour un agriculteur.

Contrats partagés : ``contract_samples/questionnaire_lead.json``
(``exemple_agricole``, ``segment_agricole``, ``colonnes_ecrites.pompage``) et
``contract_samples/questionnaire_lien_mint.json`` (``exemple_agricole``).

Run :
    python manage.py test apps.crm.tests_agr411_questionnaire_pompage -v 2
"""
import datetime
import json
from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm import questionnaire as quest
from apps.crm.models import Lead, LeadActivity, QuestionnaireLien

User = get_user_model()

ICI = Path(__file__).resolve().parent / 'contract_samples'
CONTRAT = json.loads((ICI / 'questionnaire_lead.json').read_text(
    encoding='utf-8'))
CONTRAT_MINT = json.loads((ICI / 'questionnaire_lien_mint.json').read_text(
    encoding='utf-8'))
PUBLIC = '/api/django/crm/public/questionnaire/{}/'


class SectionPompageTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='AGR411 Co', slug='agr411-co')
        self.user = User.objects.create_user(
            username='agr411_resp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _mint(self, lead, corps=None):
        return self.api.post(
            f'/api/django/crm/leads/{lead.pk}/questionnaire-lien/',
            corps or {}, format='json')

    def _agricole(self, **extra):
        return Lead.objects.create(
            company=self.company, nom='Fellah', prenom='Brahim',
            type_installation='agricole', **extra)

    def test_contrat_colonnes_pompage_egale_la_fonction(self):
        self.assertEqual(CONTRAT['colonnes_ecrites']['pompage'],
                         list(quest.colonnes_ecrites('pompage')))
        self.assertEqual(CONTRAT['sections'], list(quest.SECTIONS))
        for orale in ('autorisation_prelevement', 'deja_beneficiaire_fda',
                      'decideur'):
            self.assertNotIn(orale, quest.CHAMPS_PAR_SECTION['pompage'])

    def test_envoi_agricole_sans_corps_coche_les_sections_attendues(self):
        lead = self._agricole()
        res = self._mint(lead)
        self.assertEqual(res.status_code, 200, res.data)
        coches = sorted(c for c, oui in res.data['questions'].items() if oui)
        # CQST7 — pompe neuve par défaut : la plaque n'est pas cochée.
        self.assertEqual(coches, sorted(
            set(quest.SECTIONS_DEFAUT_AGRICOLE) - {'photo_pompe'}))
        attendu = CONTRAT_MINT['exemple_agricole']
        self.assertEqual(sorted(res.data['questions']),
                         sorted(attendu['questions']))
        self.assertEqual(sorted(res.data['manquantes']),
                         sorted(attendu['manquantes']))
        for refusee in quest.SECTIONS_REFUSEES_AGRICOLE:
            self.assertNotIn(refusee, res.data['questions'])

    def test_sections_maison_refusees_en_400_qui_nomme_la_section(self):
        lead = self._agricole()
        for section in quest.SECTIONS_REFUSEES_AGRICOLE:
            res = self._mint(lead, {'questions': {section: True}})
            self.assertEqual(res.status_code, 409, section)  # ENF11 : hors segment
            self.assertIn(section, res.data['detail'])

    def test_post_section_pompage_n_ecrit_que_ses_colonnes(self):
        lead = self._agricole(email='b@example.ma', facture_hiver=900,
                              culture='olivier')
        # Un lien qui ne pose QUE le pompage : les autres sections permises
        # sont explicitement à False (« clé absente → posée »,
        # ``QuestionnaireLien.question_posee``).
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        get = self.client.get(PUBLIC.format(lien.token))
        self.assertEqual(get.status_code, 200, get.content)
        self.assertEqual(sorted(get.json()),
                         sorted(CONTRAT['exemple_agricole']))
        self.assertEqual(get.json()['sections'], ['pompage'])
        res = self.client.post(
            PUBLIC.format(lien.token),
            data=json.dumps({'section': 'pompage', 'reponses': {
                'source_eau': 'puits', 'niveau_statique_m': 18,
                'mois_irrigation': [5, 6, 7], 'compteur_eau': False,
                'carburant_prix_unitaire_mad': 50,
                'facture_hiver': 4000, 'email': 'pirate@example.ma',
                'autorisation_prelevement': 'oui'}}),
            content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()
        self.assertEqual(lead.source_eau, 'puits')
        self.assertEqual(lead.niveau_statique_m, Decimal('18'))
        self.assertEqual(lead.niveau_statique_source, 'declare')
        self.assertEqual(lead.mois_irrigation, [5, 6, 7])
        self.assertIs(lead.compteur_eau, False)
        self.assertIsNotNone(lead.carburant_prix_declare_le)
        # Hors section : jamais écrit.
        self.assertEqual(lead.facture_hiver, Decimal('900'))
        self.assertEqual(lead.email, 'b@example.ma')
        self.assertIsNone(lead.autorisation_prelevement)
        # Une valeur existante non répondue n'est jamais vidée.
        self.assertEqual(lead.culture, 'olivier')

    def test_post_pompage_debloque_le_devis_note_au_responsable(self):
        # CQST3 + CQST5 — HMT et débit actuel avec ses heures : le devis
        # automatique n'est plus bloqué ; l'agricole ne part PAS par le chemin
        # du tunnel (refus voulu, AGR124) : une note UNE fois ; la plaque
        # d'une pompe neuve n'est jamais écrite ; 45.1 en flottant est lu.
        from unittest import mock
        # ALEA67 — la phase est déclarée : sans elle le moteur agricole refuse
        # (AGQ7 « Alimentation de la pompe inconnue »), et la fiche le dit.
        lead = self._agricole(source_eau='forage', niveau_statique_m=20,
                              surface_irriguee_ha=4, pompe_alim_actuelle='butane',
                              besoin_eau_m3j=60, raccordement='triphase')
        self.assertTrue(quest.manquantes(lead)['pompage'])
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        corps = {'section': 'pompage', 'reponses': {
            'pompe_hmt_m': 45.1, 'pompe_actuelle_debit_m3h': 12,
            'pompage_heures_jour': 6.3, 'mode_pompe': 'neuve',
            'pompe_actuelle_kw': 5.5}}
        with mock.patch('apps.ventes.services.'
                        'planifier_devis_automatique_pour_lead') as file_:
            with self.captureOnCommitCallbacks(execute=True):
                res = self.client.post(PUBLIC.format(lien.token),
                                       data=json.dumps(corps),
                                       content_type='application/json')
            self.assertEqual(res.status_code, 200, res.content)
            self.assertIs(res.json()['devis_possible'], True)
            with self.captureOnCommitCallbacks(execute=True):
                self.client.post(PUBLIC.format(lien.token),
                                 data=json.dumps(corps),
                                 content_type='application/json')
            file_.assert_not_called()
        self.assertEqual(LeadActivity.objects.filter(
            lead=lead, body__contains='suffisent au devis').count(), 1)
        lead.refresh_from_db()
        self.assertEqual(lead.pompe_hmt_m, Decimal('45.1'))
        self.assertEqual(lead.pompage_heures_jour, Decimal('6.3'))
        self.assertIsNone(lead.pompe_actuelle_kw)
        self.assertFalse(quest.manquantes(lead)['pompage'])

    def test_post_pompage_sans_phase_le_devis_reste_bloque(self):
        # ALEA67 — mêmes réponses, phase du site inconnue : le devis automatique
        # reste bloqué (le moteur refuserait), aucune note « suffisent au devis ».
        lead = self._agricole(source_eau='forage', niveau_statique_m=20,
                              surface_irriguee_ha=4, pompe_alim_actuelle='butane',
                              besoin_eau_m3j=60)
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        corps = {'section': 'pompage', 'reponses': {
            'pompe_hmt_m': 45.1, 'pompe_actuelle_debit_m3h': 12,
            'pompage_heures_jour': 6.3, 'mode_pompe': 'neuve'}}
        with self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(PUBLIC.format(lien.token), data=json.dumps(corps),
                                   content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIs(res.json()['devis_possible'], False)
        self.assertFalse(LeadActivity.objects.filter(
            lead=lead, body__contains='suffisent au devis').exists())

    def test_post_pompage_plaque_ecrite_si_pompe_conservee(self):
        lead = self._agricole()
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        self.client.post(PUBLIC.format(lien.token), data=json.dumps({
            'section': 'pompage', 'reponses': {
                'mode_pompe': 'existante', 'pompe_actuelle_kw': 5.5,
                'pompe_actuelle_tension_v': 380, 'pompe_actuelle_phases': 'tri',
                'pompe_hmt_m': -3}}), content_type='application/json')
        lead.refresh_from_db()
        self.assertEqual(lead.pompe_actuelle_kw, Decimal('5.5'))
        self.assertIsNone(lead.pompe_hmt_m)  # -3 : ignorée
        # CQST6 — forage déclaré, avec sa provenance.
        self.client.post(PUBLIC.format(lien.token), data=json.dumps({
            'section': 'pompage', 'reponses': {
                'profondeur_forage_m': 80, 'debit_forage_m3h': 9,
                'pompe_hmt_m': 60}}), content_type='application/json')
        lead.refresh_from_db()
        self.assertEqual(lead.profondeur_forage_m, Decimal('80'))
        self.assertEqual(lead.debit_forage_source, 'client')
        self.assertEqual(lead.pompe_hmt_source, 'declaree')
        self.assertEqual(lead.pompe_actuelle_tension_v, 380)

    def _envoyer_pompage(self, lead, *envois):
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        for reponses in envois:
            res = self.client.post(PUBLIC.format(lien.token), data=json.dumps({
                'section': 'pompage', 'reponses': reponses}), content_type='application/json')
            self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()

    def test_depense_electricite_ecrite_seulement_pompe_electrique(self):
        # CQST8 — facultative : écrite pour une pompe « électrique » (≤ 0
        # ignorée), ignorée pour toute autre alimentation, hors `manquantes`.
        lead = self._agricole(pompe_alim_actuelle='electrique', pompe_hmt_m=Decimal('30'))
        manquantes_avant = quest.manquantes(lead)['pompage']
        self._envoyer_pompage(lead, {'depense_electricite_pompe_mad_mois': 0})
        self.assertIsNone(lead.depense_electricite_pompe_mad_mois)
        lead = self._agricole(pompe_alim_actuelle='electrique', pompe_hmt_m=Decimal('30'))
        self._envoyer_pompage(lead, {'depense_electricite_pompe_mad_mois': 850})
        self.assertEqual(lead.depense_electricite_pompe_mad_mois, Decimal('850'))
        self.assertEqual(quest.manquantes(lead)['pompage'], manquantes_avant)
        autre = self._agricole(pompe_alim_actuelle='butane')
        self._envoyer_pompage(autre, {'depense_electricite_pompe_mad_mois': 850, 'pompe_hmt_m': 30})
        self.assertIsNone(autre.depense_electricite_pompe_mad_mois)
        self.assertEqual(autre.pompe_hmt_m, Decimal('30'))

    def test_photo_de_la_plaque_seulement_pompe_conservee(self):
        # CQST7 — pompe neuve (ou mode inconnu) : la plaque n'est pas demandée.
        self.assertFalse(quest.manquantes(self._agricole())['photo_pompe'])
        self.assertTrue(quest.manquantes(
            self._agricole(mode_pompe='existante'))['photo_pompe'])

    def test_butane_le_prix_reglemente_est_pose_sans_le_demander(self):
        # Fondateur 09/12/2026 — la page ne demande plus le prix de la
        # bouteille : les bouteilles par jour suffisent, le serveur pose le
        # prix réglementé (et le date) ; un prix déjà saisi n'est pas touché.
        lead = self._agricole()
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: True for s in quest.sections_du_lead(lead)})

        def poster(reponses):
            res = self.client.post(PUBLIC.format(lien.token), data=json.dumps(
                {'section': 'pompage', 'reponses': reponses}),
                content_type='application/json')
            self.assertEqual(res.status_code, 200, res.content)
            lead.refresh_from_db()

        poster({'pompe_alim_actuelle': 'butane', 'butane_bouteilles_jour': 3})
        self.assertEqual(lead.carburant_prix_unitaire_mad, Decimal(
            quest.PRIX_BUTANE_12KG_REGLEMENTE_MAD))
        self.assertIsNotNone(lead.carburant_prix_declare_le)
        Lead.objects.filter(pk=lead.pk).update(
            carburant_prix_unitaire_mad=Decimal('55'))
        lead.refresh_from_db()
        poster({'pompe_alim_actuelle': 'butane', 'butane_bouteilles_jour': 4})
        self.assertEqual(lead.carburant_prix_unitaire_mad, Decimal('55'))
        # Gasoil : jamais de prix posé à la place du client.
        autre = self._agricole()
        champs = quest._prix_butane_reglemente(
            autre, {'pompe_alim_actuelle': 'diesel'})
        self.assertNotIn('carburant_prix_unitaire_mad', champs)

    def test_sans_pompe_actuelle_ni_plaque_ni_debit_ecrits(self):
        # CQST9 — alimentation « aucune » : rien de la pompe actuelle n'est
        # écrit, une « pompe conservée » antérieure passe en neuve, la plaque
        # n'est plus exigée ni servie (aucun cul-de-sac pour le client).
        # Critique Fable round 3 : valeurs déjà sur le lead EFFACÉES (plus de
        # « volume déclaré » d'une pompe inexistante), casse ignorée.
        lead = self._agricole(
            mode_pompe='existante', pompe_actuelle_debit_m3h=Decimal('10'),
            pompage_heures_jour=Decimal('8'), pompe_actuelle_kw=Decimal('5.5'),
            carburant_prix_unitaire_mad=Decimal('12.5'),
            carburant_prix_declare_le=datetime.date(2026, 12, 1),
            carburant_litres_mois=Decimal('140'),
            depense_carburant_mad_mois=Decimal('1800'))
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: True for s in quest.sections_du_lead(lead)})
        self.assertIn('photo_pompe', quest.sections_a_servir(
            lead, lien.sections_actives()))
        self.client.post(PUBLIC.format(lien.token), data=json.dumps({
            'section': 'pompage', 'reponses': {
                'pompe_alim_actuelle': 'Aucune', 'mode_pompe': 'existante',
                'pompe_actuelle_debit_m3h': 10, 'pompage_heures_jour': 8,
                'pompe_actuelle_kw': 5.5, 'pompe_hmt_m': 40}}),
            content_type='application/json')
        lead.refresh_from_db()
        self.assertEqual(lead.pompe_alim_actuelle, 'aucune')
        self.assertEqual(lead.mode_pompe, 'neuve')
        self.assertIsNone(lead.pompe_actuelle_debit_m3h)
        self.assertIsNone(lead.pompage_heures_jour)
        self.assertIsNone(lead.pompe_actuelle_kw)
        # Recette L5 — pas de pompe, pas de carburant : rien ne survit.
        self.assertIsNone(lead.carburant_prix_unitaire_mad)
        self.assertIsNone(lead.depense_carburant_mad_mois)
        self.assertIsNone(lead.carburant_litres_mois)
        self.assertIsNone(lead.carburant_prix_declare_le)
        self.assertEqual(lead.pompe_hmt_m, Decimal('40'))
        self.assertFalse(quest.manquantes(lead)['photo_pompe'])
        self.assertNotIn('photo_pompe', quest.sections_a_servir(
            lead, lien.sections_actives()))

    def test_sans_pompe_ne_defait_pas_une_correction_de_l_equipe(self):
        # CQST9 / QJR597 — le client renvoie « aucune » tel qu'il l'a vu,
        # l'équipe a entre-temps mis « électrique » + pompe conservée : la
        # remise à zéro suit l'alimentation RETENUE (celle de l'équipe).
        lead = self._agricole(pompe_alim_actuelle='electrique',
                              mode_pompe='existante',
                              pompe_actuelle_kw=Decimal('5.5'))
        lien = QuestionnaireLien.objects.create(
            company=self.company, lead=lead,
            questions={s: s == 'pompage' for s in quest.sections_du_lead(lead)})
        self.client.post(PUBLIC.format(lien.token), data=json.dumps({
            'section': 'pompage',
            'reponses': {'pompe_alim_actuelle': 'aucune', 'pompe_hmt_m': 30},
            'prefill_vu': {'pompe_alim_actuelle': 'aucune'}}),
            content_type='application/json')
        lead.refresh_from_db()
        self.assertEqual(lead.pompe_alim_actuelle, 'electrique')
        self.assertEqual(lead.mode_pompe, 'existante')
        self.assertEqual(lead.pompe_actuelle_kw, Decimal('5.5'))
        self.assertEqual(lead.pompe_hmt_m, Decimal('30'))

    def test_lien_residentiel_identique(self):
        lead = Lead.objects.create(company=self.company, nom='Maison')
        res = self._mint(lead)
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(list(res.data['questions']),
                         list(quest.SECTIONS_HORS_POMPAGE))
        self.assertEqual(sorted(res.data['questions']),
                         sorted(CONTRAT_MINT['exemple']['questions']))
        for section in quest.SECTIONS_AGRICOLES_SEULES:
            self.assertNotIn(section, res.data['questions'])
            self.assertNotIn(section, res.data['manquantes'])
        res = self._mint(lead, {'questions': {'pompage': True}})
        self.assertEqual(res.status_code, 409)  # ENF11 : section connue, hors segment
        self.assertEqual(res.data['detail'], 'Section inconnue : « pompage ».')
