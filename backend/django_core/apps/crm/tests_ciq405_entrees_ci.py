"""CIQ405 — ``entrees_ci`` : UNE lecture lead → entrées du moteur C&I, avec
leur provenance, sans aucun défaut fabriqué (contrat CIQ1 ``lead_pro.json``,
bloc ``entrees_ci``).

Run :
    python manage.py test apps.crm.tests_ciq405_entrees_ci -v 2
"""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.crm.models import Lead
from apps.crm.selectors import entrees_ci_du_lead, entrees_ci_pour_lead_id

User = get_user_model()

CONTRAT = json.loads(
    (Path(__file__).resolve().parent / 'contract_samples'
     / 'lead_pro.json').read_text(encoding='utf-8'))

#: Clés servies (non colonnes) de l'exemple : jamais posées sur le modèle.
_SERVIES = {'id', 'entrees_ci', 'devis_auto', 'incoherence_segment',
            'segment_suggere', 'identite_entreprise',
            # CIQ428 — indicateur interne servi au détail.
            'indicateurs_internes'}


def _sans_date(entree):
    copie = dict(entree)
    copie['provenance'] = {k: v for k, v in entree['provenance'].items()
                           if k != 'date'}
    return copie


class EntreesCi(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='ciq405-co', defaults={'nom': 'CIQ405 Co'})

    def _lead(self, **kw):
        kw.setdefault('type_installation', 'commercial')
        return Lead.objects.create(company=self.company, nom='Pro', **kw)

    def test_lead_vide_aucune_valeur_tout_manquant(self):
        bloc = entrees_ci_du_lead(self._lead())
        self.assertEqual(bloc['entrees'], [])
        for colonne in ('conso_mensuelle_kwh', 'tension_raccordement',
                        'compteur_puissance_kva', 'jours_ouverture',
                        'categorie_commerciale', 'surface_toiture_m2',
                        'tva_recuperable'):
            self.assertIn(colonne, bloc['manquants'])

    def test_pente_et_orientation_du_toit_facultatives(self):
        # Fondateur 26/10/2026 — pente en degrés, orientation en azimut PVGIS ;
        # jamais « manquantes », « autre » n'émet rien.
        bloc = entrees_ci_du_lead(self._lead())
        self.assertNotIn('inclinaison_deg', bloc['manquants'])
        self.assertNotIn('orientation', bloc['manquants'])
        bloc = entrees_ci_du_lead(self._lead(inclinaison_deg=12,
                                             orientation='sud_ouest'))
        par_chemin = {e['chemin']: e['valeur'] for e in bloc['entrees']}
        self.assertEqual(par_chemin['toit.pente_deg'], 12)
        self.assertEqual(par_chemin['toit.azimut_deg'], 45)
        bloc = entrees_ci_du_lead(self._lead(orientation='autre'))
        self.assertNotIn('toit.azimut_deg',
                         [e['chemin'] for e in bloc['entrees']])

    def test_null_hors_commercial_et_industriel(self):
        for mode in ('residentiel', 'agricole', None):
            self.assertIsNone(entrees_ci_du_lead(
                self._lead(type_installation=mode)), mode)

    def test_tension_site_defaut_visible_est_inconnue(self):
        lead = self._lead(tension_raccordement='bt',
                          tension_source='site_defaut_visible')
        bloc = entrees_ci_du_lead(lead)
        tension = [e for e in bloc['entrees']
                   if e['colonne'] == 'tension_raccordement'][0]
        self.assertEqual(tension['valeur'], 'inconnue')
        self.assertIn('tension_raccordement', bloc['manquants'])

    def test_douze_mois_releve_provenance_facture(self):
        releve = {'mois': [{'mois': f'2025-{m:02d}', 'kwh': f'{1000 + m}.00'}
                           for m in range(1, 13)],
                  'source': 'lu_sur_facture'}
        lead = self._lead(releve_conso=releve,
                          conso_mensuelle_kwh=900)
        conso = entrees_ci_du_lead(lead)['entrees'][0]
        self.assertEqual(conso['colonne'], 'releve_conso')
        self.assertEqual(len(conso['valeur']), 12)
        self.assertEqual(conso['provenance']['detail'], 'facture')
        self.assertEqual(conso['provenance']['origine'], 'lead')

    # ── ADEV77 (D-ACI-1=b) — 0 = absent, relevé partiel ≠ masque ───────────

    def _colonnes_conso(self, lead):
        return [e['colonne'] for e in entrees_ci_du_lead(lead)['entrees']
                if e['cle_etude'] == 'consommation']

    def test_zero_kwh_et_facture_entree_facture(self):
        lead = self._lead(conso_mensuelle_kwh='0.00', facture_hiver=3500,
                          tension_raccordement='bt')
        self.assertEqual(self._colonnes_conso(lead), ['facture_hiver'])
        self.assertNotIn('conso_mensuelle_kwh',
                         entrees_ci_du_lead(lead)['manquants'])

    def test_releve_un_mois_et_kwh_deux_entrees(self):
        releve = {'mois': [{'mois': '2026-08', 'kwh': '3870.00'}],
                  'source': 'lu_sur_facture'}
        lead = self._lead(releve_conso=releve, conso_mensuelle_kwh=3870)
        self.assertEqual(self._colonnes_conso(lead),
                         ['releve_conso', 'conso_mensuelle_kwh'])

    def test_releve_douze_mois_et_kwh_releve_seul(self):
        releve = {'mois': [{'mois': f'2025-{m:02d}', 'kwh': 1000 + m}
                           for m in range(1, 13)]}
        lead = self._lead(releve_conso=releve, conso_mensuelle_kwh=900)
        self.assertEqual(self._colonnes_conso(lead), ['releve_conso'])

    def test_releve_douze_lignes_un_mois_en_double_reste_partiel(self):
        # 12 lignes, 11 mois DISTINCTS (mars 2025 et mars 2026) : partiel.
        lignes = [{'mois': f'2025-{m:02d}', 'kwh': 1000} for m in range(2, 13)]
        lignes.append({'mois': '2026-03', 'kwh': 1100})
        lead = self._lead(releve_conso={'mois': lignes},
                          conso_mensuelle_kwh=1000)
        self.assertEqual(self._colonnes_conso(lead),
                         ['releve_conso', 'conso_mensuelle_kwh'])

    # ── ALEA49 — l'audit énergétique lit la conso comme le moteur ──────────

    @staticmethod
    def _audit(entrees):
        from apps.crm.audit_energetique import indicateur_du_lead
        return indicateur_du_lead('commercial', {'entrees': entrees})

    @staticmethod
    def _releve(lignes):
        return {'colonne': 'releve_conso', 'valeur': lignes,
                'provenance': {'origine': 'lead', 'detail': 'facture'}}

    def test_audit_releve_trois_mois_moyenne_fois_douze_estimation(self):
        r = self._audit([self._releve([{'mois': '2026-0%d' % m, 'kwh': kwh}
                                       for m, kwh in ((6, 3000), (7, 4000), (8, 5000))])])
        self.assertEqual(r['tep_electricite'], round(4000 * 12 / 1e6 * 86, 1))
        self.assertIn('estimation (3 mois relevés)', r['motif'])
        self.assertNotIn('relevé de moins de 12 mois', r['motif'])

    def test_audit_zero_kwh_declare_est_absent(self):
        r = self._audit([{'colonne': 'conso_mensuelle_kwh', 'valeur': 0,
                          'provenance': {'origine': 'lead', 'detail': 'client'}}])
        self.assertIsNone(r['statut'])
        self.assertIsNone(r['tep_electricite'])

    def test_audit_douze_lignes_un_mois_en_double_onze_mois_distincts(self):
        lignes = [{'mois': '2025-%02d' % m, 'kwh': 1000} for m in range(2, 13)]
        lignes.append({'mois': '2026-03', 'kwh': 1000})
        r = self._audit([self._releve(lignes)])
        self.assertIn('estimation (11 mois relevés)', r['motif'])

    # ── L5F-073 — les DEUX ordres de repli, écrits noir sur blanc ───────────

    RELEVE_COMPLET = {'mois': [{'mois': f'2025-{m:02d}', 'kwh': 1000}
                               for m in range(1, 13)]}
    RELEVE_PARTIEL = {'mois': [{'mois': '2026-08', 'kwh': 1000}]}
    SOURCES = {'releve_conso': RELEVE_COMPLET, 'conso_mensuelle_kwh': 900,
               'bill_kwh': 800, 'facture_hiver': 3500,
               'puissance_max_appelee_kva': 40}

    def _lead_bt(self, **kw):
        return self._lead(tension_raccordement='bt',
                          contrat_electricite='bt_force_motrice', **kw)

    def test_les_deux_ordres_de_repli_de_la_consommation(self):
        """Toutes les sources remplies, puis la première retirée, une à une.

        ``devis_auto.source_conso`` nomme LA source qui suffit au devis
        automatique ; ``entrees_ci_du_lead`` sert les entrées au moteur. Même
        ordre : relevé, kWh saisi, kWh du site, facture, puissance maximale ;
        la puissance, elle, est toujours servie en plus."""
        from apps.crm.devis_auto import source_conso
        ordre = list(self.SOURCES)
        puissance = ordre[-1]
        for rang, attendue in enumerate(ordre):
            lead = self._lead_bt(
                **{k: self.SOURCES[k] for k in ordre[rang:]})
            with self.subTest(attendue):
                self.assertEqual(source_conso(lead), attendue)
                self.assertEqual(
                    self._colonnes_conso(lead),
                    [attendue] + [puissance] * (attendue != puissance))
        self.assertIsNone(source_conso(self._lead_bt()))

    def test_ecart_connu_releve_partiel(self):
        """ÉCART entre les deux ordres, figé tel quel (pas corrigé ici) : un
        relevé de moins de 12 mois est LA source du devis automatique, alors
        que le moteur reçoit aussi le kWh saisi et choisit."""
        from apps.crm.devis_auto import source_conso
        lead = self._lead_bt(releve_conso=self.RELEVE_PARTIEL,
                             conso_mensuelle_kwh=900)
        self.assertEqual(source_conso(lead), 'releve_conso')
        self.assertEqual(self._colonnes_conso(lead),
                         ['releve_conso', 'conso_mensuelle_kwh'])

    def test_ecart_connu_facture_sous_contrat_moyenne_tension(self):
        """ÉCART voulu (ALEA47) : sans contrat basse tension, la facture ne
        suffit pas au devis automatique, mais le moteur la reçoit."""
        from apps.crm.devis_auto import source_conso
        lead = self._lead(tension_raccordement='bt', facture_hiver=3500,
                          contrat_electricite='mt_general')
        self.assertIsNone(source_conso(lead))
        self.assertEqual(self._colonnes_conso(lead), ['facture_hiver'])

    def test_activity_profile_seulement_en_information(self):
        lead = self._lead(web_questionnaire={'activity_profile': 'continuous'})
        bloc = entrees_ci_du_lead(lead)
        self.assertNotIn('activity_profile',
                         [e['colonne'] for e in bloc['entrees']])
        self.assertIn('activity_profile',
                      [i['colonne'] for i in bloc['informations']])

    def test_la_sortie_egale_l_exemple_du_contrat(self):
        exemple = CONTRAT['exemple']
        champs = {k: v for k, v in exemple.items() if k not in _SERVIES}
        lead = self._lead(**champs)
        bloc = entrees_ci_du_lead(lead)
        attendu = exemple['entrees_ci']
        self.assertEqual(bloc['manquants'], attendu['manquants'])
        servies = {e['colonne']: _sans_date(e) for e in bloc['entrees']}
        for entree in attendu['entrees']:
            self.assertEqual(servies.get(entree['colonne']),
                             _sans_date(entree), entree['colonne'])

    def test_lecture_par_id_filtree_par_societe(self):
        autre, _ = Company.objects.get_or_create(
            slug='ciq405-autre', defaults={'nom': 'CIQ405 Autre'})
        lead = self._lead(tension_raccordement='mt')
        self.assertIsNotNone(entrees_ci_pour_lead_id(lead.pk, self.company))
        self.assertIsNone(entrees_ci_pour_lead_id(lead.pk, autre))


class ServiAuDetailSeulement(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='ciq405-api', defaults={'nom': 'CIQ405 Api'})
        self.user = User.objects.create_user(
            username='ciq405_user', password='x', role_legacy='responsable',
            company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.lead = Lead.objects.create(
            company=self.company, nom='Hôtel', type_installation='commercial',
            tension_raccordement='bt', tension_source='declare')

    def test_detail_sert_entrees_ci(self):
        lu = self.api.get(f'/api/django/crm/leads/{self.lead.id}/').data
        self.assertEqual(set(lu['entrees_ci']),
                         {'entrees', 'manquants', 'informations'})

    def test_la_liste_ne_sert_pas_entrees_ci_et_garde_ses_requetes(self):
        def _compte():
            from django.db import connection
            from django.test.utils import CaptureQueriesContext
            with CaptureQueriesContext(connection) as ctx:
                resp = self.api.get('/api/django/crm/leads/')
            self.assertEqual(resp.status_code, 200)
            return resp, len(ctx.captured_queries)

        # ALEA63 — GET de chauffe : le catalogue C&I (cache 5 min) est servi
        # aussi sur la liste ; la mesure compare deux lectures à cache chaud.
        self.api.get('/api/django/crm/leads/')
        resp, avant = _compte()
        lignes = resp.data.get('results', resp.data)
        for ligne in lignes:
            self.assertNotIn('entrees_ci', ligne)
        Lead.objects.filter(pk=self.lead.pk).update(
            jours_ouverture=[1, 2, 3], regime_equipes='1x8',
            surface_toiture_m2=300)
        _resp, apres = _compte()
        self.assertEqual(apres, avant)
