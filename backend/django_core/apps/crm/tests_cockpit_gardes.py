"""COCKPIT-CONTRÔLE B4 — deux gardes.

(a) ``sauter/`` sur une TÂCHE (préparer le devis, décider la suite, planifier
    la visite, devis modifié, question de prix) → 409 ``{"erreurs":
    {"etape": …}}`` et RIEN n'est écrit. L'écran masquait le bouton ; le
    serveur, lui, laissait tout passer.
(b) La note écrite par un REPORT (« Rappel demandé le … — touche « … »
    reportée. ») et par une MISE EN VEILLE ne pose plus
    ``first_contacted_at`` — même patron que CAD131 (la reconnaissance vit
    dans ``services``, là où la note est écrite ; le récepteur la consulte).
    Reporter la toute première touche d'un lead neuf ne l'horodate pas et
    n'éteint pas l'escalade.

L5S-003 — (c) la table « rôle × route » de TOUTES les routes du suivi : code
HTTP et nombre de lignes reçues par un Directeur, un Commercial, un Technicien
et le Directeur d'une AUTRE société. Une route ajoutée sans ligne rougit.

Horloge FIXE : mercredi 30/09/2026, 10 h à Casablanca (jour ouvré).
"""
import datetime
import io
import itertools
import json
import pathlib
import re
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import InternalError, connection, transaction
from django.test import SimpleTestCase, TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import delegation, horaires, stages, cadence_touche
from apps.crm import cadence_reperes, urls as crm_urls
from apps.crm import suite_touche as st
from apps.crm.cadence_config import (
    CLE_DECIDER_SUITE, CLE_DEVIS, CLE_DEVIS_MODIFIE, CLE_PLANIFIER)
from apps.crm.models import (
    EquipeCommerciale, Lead, LeadActivity, RelanceEtape)
from apps.crm.models_cadence import PeriodeAbsence
from apps.crm.cadence_selectors import ma_file_commercial_items
from apps.crm.cadence_views import (
    MESSAGE_ETAPE_DEJA_TRAITEE, MESSAGE_TACHE_NON_SAUTABLE,
    LeadCadenceActionsMixin, RelanceEtapeViewSet)
from apps.crm.views import LeadViewSet
from apps.notifications.models import Notification
from apps.parametres.models import CompanyProfile
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    CANONICAL_SYSTEM_ROLES, COMMERCIAL_PERMISSIONS,
    COMMERCIAL_RESP_PERMISSIONS, DIRECTEUR_PERMISSIONS, SCOPE_SUBTREE)
from apps.crm.controle_listes import LISTES as LISTES_DU_CONTROLE
from apps.crm.tests_cockpit_controle import URL as URL_CONTROLE
from apps.crm.tests_cockpit_controle import _Base as _BaseControle
from apps.crm.tests_cockpit_controle import _a, _jour

User = get_user_model()

GEL = datetime.datetime(2026, 9, 30, 10, 0, tzinfo=horaires.CASABLANCA)
URL = '/api/django/crm/relance-etapes/'
A_FAIRE = RelanceEtape.Statut.A_FAIRE
CONTRAT_CONTROLE = json.loads(
    (pathlib.Path(__file__).parent / 'contract_samples'
     / 'controle_suivi.json').read_text(encoding='utf-8'))

#: Une étape de chaque TYPE-TÂCHE de la table : (cadence, clé, libellé).
TACHES = (
    ('generique', CLE_DEVIS, 'Préparer le devis'),
    ('generique', CLE_DECIDER_SUITE, 'Décider la suite'),
    (cadence_reperes.VISITE_CADENCE, CLE_PLANIFIER, 'Planifier la visite'),
    (cadence_reperes.VISITE_CADENCE, CLE_DEVIS_MODIFIE, 'Devis modifié'),
    ('generique', '', cadence_reperes.QUESTION_PRIX_LIBELLE),
)

_seq = itertools.count(1)


class _Base(TestCase):

    def setUp(self):
        gel = frozen(GEL)
        gel.start()
        self.addCleanup(gel.stop)
        n = next(_seq)
        self.n = n
        self.company = Company.objects.create(
            nom=f'Cockpit gardes {n}', slug=f'cockpit-gardes-{n}')
        CompanyProfile.objects.get_or_create(company=self.company)
        self.acteur = User.objects.create_user(
            username=f'cockpit-gardes-resp-{n}', password='x',
            role_legacy='responsable', company=self.company)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        self._tel = itertools.count(1)

    def _lead(self, **champs):
        valeurs = {
            'company': self.company, 'nom': f'Prospect gardes {self.n}',
            'stage': stages.CONTACTED, 'owner': self.acteur,
            'telephone': f'+2126617{self.n:03d}{next(self._tel):02d}'}
        valeurs.update(champs)
        return Lead.objects.create(**valeurs)

    def _etape(self, lead, *, cadence='contact', cle='', libelle='Appel',
               canal=RelanceEtape.Canal.APPEL, ordre=2, heures=1, **champs):
        quand = GEL + datetime.timedelta(hours=heures)
        return RelanceEtape.objects.create(
            company=self.company, lead=lead, cadence=cadence, ordre=ordre,
            canal=canal, cle=cle, libelle=libelle, due_at=quand,
            due_date=quand.astimezone(horaires.CASABLANCA).date(),
            cadence_depart=GEL, **champs)


class PoserUneSuiteTests(_Base):
    """Besoin 3 de l'écran Contrôle — ``leads/<id>/relance/poser-suite/`` : une
    étape au type et à la date choisis, sur une fiche sans aucune suite.
    Horloge : mercredi 30/09/2026, 10 h."""

    CONTRAT = json.loads(
        (pathlib.Path(__file__).parent / 'contract_samples' / 'lead_poser_suite.json')
        .read_text(encoding='utf-8'))

    def _poser(self, lead, **corps):
        corps = {'type': 'appel', 'rappel_le': '2026-10-02', **corps}
        return self.api.post(f'/api/django/crm/leads/{lead.pk}/relance/'
                             'poser-suite/', corps, format='json')

    def _sans_suite(self):
        resp = self.api.get(f'{URL}controle/?liste=sans_prochaine_etape')
        return [ligne['lead'] for ligne in resp.data['liste']['lignes']]

    def test_la_fiche_sort_de_la_liste_sans_suite(self):
        lead = self._lead()
        self.assertEqual(self._sans_suite(), [lead.pk])
        corps = self.CONTRAT['corps']
        resp = self._poser(lead, **corps)
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertLessEqual(set(self.CONTRAT['exemple']), set(resp.data))
        for cle in ('cadence', 'libelle', 'canal', 'statut', 'due_date',
                    'type_etape', 'note'):
            self.assertEqual(resp.data[cle], self.CONTRAT['exemple'][cle], cle)
        self.assertEqual(self._sans_suite(), [])
        [etape] = lead.relance_etapes.all()
        self.assertEqual(
            etape.due_at.astimezone(horaires.CASABLANCA),
            datetime.datetime(2026, 10, 2, 11, 0, tzinfo=horaires.CASABLANCA))
        # Ni promesse au client, ni report compté.
        self.assertEqual((etape.rappel_convenu_le, etape.nb_reports), (None, 0))

    def test_poser_n_est_pas_contacter(self):
        lead = self._lead(stage=stages.NEW)
        LeadActivity.objects.filter(lead=lead).delete()
        self.assertEqual(self._poser(lead).status_code, 200)
        lead.refresh_from_db()
        self.assertEqual((lead.stage, lead.first_contacted_at),
                         (stages.NEW, None))
        ligne = LeadActivity.objects.get(lead=lead)
        self.assertIsNone(ligne.user_id)
        self.assertIn('« Appeler le client » le 02/10/2026', ligne.body)

    def test_chaque_type_pose_son_etape(self):
        for type_suite, attendu in (
                ('appel', 'generique'), ('devis', 'devis'),
                ('decider_suite', 'decider_suite')):
            with self.subTest(type=type_suite):
                resp = self._poser(self._lead(), type=type_suite)
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual((resp.data['type_etape'], resp.data['due_date']),
                                 (attendu, '2026-10-02'))

    def test_un_client_qui_ne_veut_que_whatsapp_n_est_pas_appele(self):
        resp = self._poser(self._lead(
            contact_preference=Lead.ContactPreference.WHATSAPP_ONLY))
        self.assertEqual((resp.data['canal'], resp.data['libelle']),
                         ('whatsapp', 'Écrire au client'))

    def test_aujourd_hui_sans_heure_ne_nait_pas_en_retard(self):
        resp = self._poser(self._lead(), rappel_le='2026-09-30')
        self.assertEqual(resp.status_code, 200, resp.data)
        etape = RelanceEtape.objects.get(pk=resp.data['id'])
        self.assertGreaterEqual(etape.due_at, GEL)
        self.assertEqual(str(etape.due_date), '2026-09-30')

    def test_un_corps_mal_ecrit_nomme_son_champ(self):
        lead = self._lead()
        for champ, corps in (
                ('type', {'type': 'visite'}), ('type', {'type': ''}),
                ('rappel_le', {'rappel_le': ''}),
                ('rappel_le', {'rappel_le': '31/12/2026'}),
                ('note', {'note': 'x' * 501})):
            with self.subTest(corps=corps):
                resp = self._poser(lead, **corps)
                self.assertEqual(resp.status_code, 400, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])
        self.assertFalse(RelanceEtape.objects.exists())

    def test_une_date_impossible_est_refusee_jamais_deplacee(self):
        lead = self._lead()
        for champ, corps in (
                ('rappel_le', {'rappel_le': '2026-09-29'}),        # hier
                ('rappel_le', {'rappel_le': '2026-10-04'}),        # dimanche
                ('rappel_heure', {'rappel_heure': '23:00'}),
                ('rappel_heure', {'rappel_le': '2026-09-30',
                                  'rappel_heure': '09:59'})):
            with self.subTest(corps=corps):
                resp = self._poser(lead, **corps)
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(list(resp.data['erreurs']), [champ])
        self.assertEqual(
            self._poser(lead, rappel_le='2026-10-04').data['erreurs'],
            self.CONTRAT['exemple_refus']['erreurs'])
        self.assertFalse(RelanceEtape.objects.exists())

    def test_les_fiches_qui_ne_recoivent_pas_de_suite(self):
        occupee = self._lead()
        self._etape(occupee)
        for lead in (occupee, self._lead(perdu=True),
                     self._lead(is_archived=True),
                     self._lead(ne_plus_contacter=True),
                     self._lead(stage=stages.SIGNED),
                     self._lead(stage=stages.COLD)):
            avant = lead.relance_etapes.count()
            with self.subTest(stage=lead.stage, perdu=lead.perdu):
                resp = self._poser(lead)
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertTrue(resp.data['detail'])
                self.assertEqual(lead.relance_etapes.count(), avant)
        self.assertEqual(self._poser(occupee).data['detail'],
                         self.CONTRAT['exemple_refus_fiche']['detail'])

    def test_un_double_clic_ne_pose_qu_une_etape(self):
        lead = self._lead()
        self.assertEqual([self._poser(lead).status_code for _ in range(2)],
                         [200, 409])
        self.assertEqual(lead.relance_etapes.count(), 1)


class SauterUneTacheTests(_Base):

    def test_chaque_tache_est_refusee_et_rien_n_est_ecrit(self):
        for cadence, cle, libelle in TACHES:
            lead = self._lead()
            etape = self._etape(lead, cadence=cadence, cle=cle,
                                libelle=libelle)
            self.assertTrue(st.est_tache(etape))
            activites_avant = LeadActivity.objects.filter(lead=lead).count()
            with self.subTest(cle=cle, libelle=libelle):
                resp = self.api.post(f'{URL}{etape.pk}/sauter/',
                                     {'note': 'essai'}, format='json')
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(resp.data,
                                 {'erreurs': {
                                     'etape': MESSAGE_TACHE_NON_SAUTABLE}})
                etape.refresh_from_db()
                self.assertEqual(etape.statut, A_FAIRE)
                self.assertIsNone(etape.traite_par)
                self.assertIsNone(etape.traite_le)
                self.assertEqual(etape.note, '')
                self.assertEqual(
                    LeadActivity.objects.filter(lead=lead).count(),
                    activites_avant)
                self.assertFalse(
                    lead.relance_etapes.exclude(pk=etape.pk).exists())

    def test_une_touche_du_protocole_se_saute_toujours(self):
        etape = self._etape(self._lead())
        resp = self.api.post(f'{URL}{etape.pk}/sauter/', {'note': ''},
                             format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['statut'], RelanceEtape.Statut.SAUTEE)

    def test_deja_traitee_prime_sur_le_refus_de_tache(self):
        lead = self._lead()
        etape = self._etape(lead, cadence='generique', cle=CLE_DEVIS,
                            libelle='Préparer le devis',
                            statut=RelanceEtape.Statut.FAIT,
                            traite_le=GEL, traite_par=self.acteur)
        resp = self.api.post(f'{URL}{etape.pk}/sauter/', {'note': ''},
                             format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['erreurs']['etape'],
                         MESSAGE_ETAPE_DEJA_TRAITEE)


class ReconnaissanceNoteDeReportTests(SimpleTestCase):
    """La règle vit là où la note est ÉCRITE — jamais un texte deviné."""

    def _note(self, corps, kind=LeadActivity.Kind.NOTE):
        return LeadActivity(kind=kind, body=corps)

    def test_la_note_d_un_report(self):
        corps = (cadence_reperes.PREFIXE_NOTE_REPORT
                 + '01/10/2026 à 09:00 — touche « Appel »'
                 + cadence_reperes.FIN_NOTE_REPORT)
        self.assertEqual(
            corps,
            'Rappel demandé le 01/10/2026 à 09:00 — touche « Appel » '
            'reportée.')
        self.assertTrue(cadence_reperes.est_note_de_report(self._note(corps)))

    def test_les_deux_notes_de_veille(self):
        for corps in ('Mise en veille jusqu’au 12/10/2026 à la demande du '
                      'client — la cadence reprendra à la touche « Appel ».',
                      'Mise en veille demandée jusqu’au 12/12/2026 : plus '
                      'd’un mois d’attente.'):
            with self.subTest(corps=corps):
                self.assertTrue(corps.startswith(cadence_reperes.PREFIXE_NOTE_VEILLE))
                self.assertTrue(
                    cadence_reperes.est_note_de_report(self._note(corps)))

    def test_une_note_ordinaire_reste_un_contact(self):
        for corps in ('Appelé, pas de réponse',
                      'Rappel demandé par le client : la prochaine touche '
                      'est ramenée au 30/09/2026 à 10:00.'):
            with self.subTest(corps=corps):
                self.assertFalse(
                    cadence_reperes.est_note_de_report(self._note(corps)))

    def test_une_ligne_typee_n_est_jamais_une_note_de_report(self):
        corps = cadence_reperes.PREFIXE_NOTE_VEILLE + 'jusqu’au 12/10/2026'
        self.assertFalse(cadence_reperes.est_note_de_report(
            self._note(corps, kind=LeadActivity.Kind.APPEL)))
        self.assertFalse(cadence_reperes.est_note_de_report(None))


class ReportNePosePasLePremierContactTests(_Base):

    def setUp(self):
        super().setUp()
        self.lead = self._lead(stage=stages.NEW)
        self.touche = self._etape(self.lead, ordre=1,
                                  canal=RelanceEtape.Canal.WHATSAPP,
                                  libelle="Message d'identité")

    def _toujours_escalade(self):
        """Mêmes critères que ``escalader_premier_contact`` (CAD31) : le lead
        reste visé tant qu'il n'est pas horodaté."""
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.first_contacted_at)
        self.assertEqual(self.lead.stage, stages.NEW)
        candidats = Lead.objects.filter(
            company=self.company, first_contacted_at__isnull=True,
            perdu=False, is_archived=False,
        ).exclude(source=Lead.Source.ODOO_IMPORT_TEST).exclude(
            stage__in=[stages.SIGNED, stages.COLD])
        self.assertIn(self.lead, list(candidats))

    def _jour(self, jours):
        return (GEL + datetime.timedelta(days=jours)).date().isoformat()

    def test_reporter_la_premiere_touche_ne_l_horodate_pas(self):
        resp = self.api.post(
            f'{URL}{self.touche.pk}/reporter/',
            {'rappel_le': self._jour(1), 'rappel_heure': '11:00'},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead,
            body__startswith=cadence_reperes.PREFIXE_NOTE_REPORT).exists())
        self._toujours_escalade()

    def test_mettre_en_veille_ne_l_horodate_pas(self):
        resp = self.api.post(
            f'{URL}{self.touche.pk}/reporter/',
            {'rappel_le': self._jour(12), 'rappel_heure': '11:00',
             'mode': 'veille'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead,
            body__startswith=cadence_reperes.PREFIXE_NOTE_VEILLE).exists())
        self._toujours_escalade()

    def test_la_date_de_relance_de_la_fiche_ne_l_horodate_pas(self):
        resp = self.api.patch(
            f'/api/django/crm/leads/{self.lead.pk}/',
            {'relance_date': self._jour(5)}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self._toujours_escalade()

    def test_un_vrai_contact_horodate_toujours(self):
        """Témoin : la touche FAITE (un message réellement envoyé) reste une
        tentative — MRY19/CAD131 ne sont pas défaits."""
        cadence_touche.marquer_etape_relance(
            self.touche, self.acteur, RelanceEtape.Statut.FAIT)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)


# ── L5S-003 — la table « rôle × route » du suivi ─────────────────────────────
CRM = '/api/django/crm/'
ROLES = ('directeur', 'commercial', 'technicien', 'autre_societe')
PERIODE = 'date_debut=2026-09-01&date_fin=2026-10-31'

#: (action, méthode, chemin sous ``crm/``, corps, puis pour chacun des ROLES :
#: (code HTTP, lignes reçues ; ``None`` quand la route ne rend pas de liste)).
#: « constat » = accès jugé trop ouvert, FIGÉ tel quel (correctif hors lot).
TABLE = (
    ('list', 'get', 'relance-etapes/?scope=all',
     {},
     (200, 3), (200, 2), (403, None), (200, 0)),
    ('list', 'get', 'relance-etapes/?lead={lead}',
     {},
     (200, 2), (200, 2), (403, None), (200, 0)),
    ('suivi', 'get', 'relance-etapes/suivi/?' + PERIODE,
     {},
     (200, 4), (200, 3), (403, None), (200, 0)),
    ('journal', 'get', 'relance-etapes/journal/?lead={lead}',
     {},
     (200, 1), (200, 1), (403, None), (404, None)),
    ('cadences_echues', 'get', 'relance-etapes/cadences-echues/?jours=0',
     {},
     (200, 1), (200, 1), (403, None), (200, 0)),
    ('chaine_commerciale', 'get', 'relance-etapes/chaine-commerciale/',
     {},
     (200, 0), (200, 0), (403, None), (200, 0)),
    # L5S-043 : sans droit CRM ni fiche à suivre, le contrôle est vide.
    ('controle', 'get', 'relance-etapes/controle/',
     {},
     (200, 2), (200, 1), (200, 0), (200, 0)),
    ('message', 'get', 'relance-etapes/{whatsapp}/message/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    ('fait', 'post', 'relance-etapes/{etape}/fait/',
     {'outcome': 'joint'},
     (200, None), (200, None), (403, None), (404, None)),
    ('sauter', 'post', 'relance-etapes/{etape}/sauter/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    ('annuler', 'post', 'relance-etapes/{faite}/annuler/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    ('whatsapp', 'post', 'relance-etapes/{whatsapp}/whatsapp/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    ('appel_compose', 'post', 'relance-etapes/{etape}/appel-compose/',
     {},
     (204, None), (204, None), (403, None), (404, None)),
    ('langue', 'post', 'relance-etapes/{etape}/langue/',
     {'langue': 'fr'},
     (200, None), (200, None), (403, None), (404, None)),
    ('piece_recue', 'post', 'relance-etapes/{etape}/piece-recue/',
     {'type_piece': 'facture'},
     (200, None), (200, None), (403, None), (404, None)),
    ('reporter', 'post', 'relance-etapes/{etape}/reporter/',
     {'rappel_le': '2026-10-01'},
     (200, None), (200, None), (403, None), (404, None)),
    # Un faux jeton : 409 pour qui a le droit du geste.
    ('annuler_report', 'post', 'relance-etapes/{etape}/annuler-report/',
     {'jeton': 'faux'},
     (409, None), (409, None), (403, None), (404, None)),
    ('absences', 'get', 'relance-etapes/absences/', {},
     (200, None), (200, None), (403, None), (200, None)),
    # 409 : ce compte n'est pas de la société.
    ('absences', 'post', 'relance-etapes/absences/',
     {'utilisateur': 999999999, 'date_debut': '2026-10-01',
      'date_fin': '2026-10-02'},
     (409, None), (409, None), (403, None), (409, None)),
    ('absences_apercu', 'get',
     'relance-etapes/absences/apercu/?utilisateur={commercial}&'
     'date_debut=2026-09-30&date_fin=2026-10-02', {},
     (200, None), (200, None), (403, None), (409, None)),
    ('absence_retirer', 'delete', 'relance-etapes/absences/999999999/', {},
     (404, None), (404, None), (403, None), (404, None)),
    ('relances', 'get', 'leads/relances/',
     {},
     (200, 2), (200, 1), (403, None), (200, 0)),
    # Bornés aux fiches du demandeur : ``test_les_agregats_suivent_la_portee``.
    ('kpi_cadences', 'get', 'leads/kpi-cadences/',
     {},
     (200, None), (200, None), (403, None), (200, None)),
    ('mesure_cadence', 'get', 'leads/mesure-cadence/',
     {},
     (200, None), (200, None), (403, None), (200, None)),
    ('panneau_appel', 'get', 'leads/{lead}/panneau-appel/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    ('liste_froide', 'get', 'leads/liste-froide/',
     {},
     (200, 0), (200, 0), (403, None), (200, 0)),
    ('liste_froide', 'post', 'leads/liste-froide/',
     {'nombre': 1},
     (409, None), (409, None), (403, None), (409, None)),
    ('deleguer', 'get', 'leads/deleguer/?de={commercial}',
     {},
     (200, 3), (403, None), (403, None), (404, None)),
    ('deleguer', 'post', 'leads/deleguer/',
     {'vers': '{commercial}'},
     (200, None), (403, None), (403, None), (404, None)),
    ('appliquer_plan', 'post', 'leads/{lead}/appliquer-plan/',
     {},
     (400, None), (400, None), (403, None), (404, None)),
    ('initialiser_relance', 'post', 'leads/{lead}/relance/initialiser/',
     {},
     (200, None), (200, None), (403, None), (404, None)),
    # 409 : la fiche a déjà une étape ouverte (elle se reporte).
    ('poser_suite', 'post', 'leads/{lead}/relance/poser-suite/',
     {'type': 'appel', 'rappel_le': '2026-10-01'},
     (409, None), (409, None), (403, None), (404, None)),
    ('arreter_relance', 'post', 'leads/{lead}/relance/arreter/',
     {'motif': 'essai'},
     (200, None), (200, None), (403, None), (404, None)),
    ('recontact', 'post', 'leads/{froid}/recontact/',
     {'canal': 'appel'},
     (200, None), (200, None), (403, None), (404, None)),
    ('placement_cadences', 'post', 'leads/placement-cadences/',
     {},
     (200, None), (200, None), (403, None), (200, None)),
    # Sans ``?equipe``, tout rôle reçoit 200 (liste vide) ; un Technicien,
    # toujours (L5S-099).
    ('cockpit_equipe', 'get', 'cockpit-equipe/',
     {},
     (200, 2), (200, 0), (200, 0), (200, 0)),
    ('cockpit_equipe', 'get', 'cockpit-equipe/?equipe={equipe}',
     {},
     (200, 2), (403, None), (200, 0), (404, None)),
)


def _lignes(data):
    """Le nombre de lignes d'une réponse, quelle que soit sa forme."""
    if isinstance(data, list):
        return len(data)
    for cle in ('results', 'lignes', 'membres', 'par_commercial'):
        if isinstance(data.get(cle), list):
            return len(data[cle])
    if 'joints_sans_devis' in data:
        return sum(data[c]['total'] for c in (
            'joints_sans_devis', 'visites_a_venir', 'devis_a_preparer'))
    if 'restes_odoo' in data:
        return (data['restes_odoo'] + data['dossiers_chiffres']
                + data['demandes_sans_reponse'])
    return data.get('dossiers')


def _routes_reelles():
    """Les (action, méthode) que le serveur expose VRAIMENT pour le suivi."""
    routes = {('cockpit_equipe', 'get')}
    for motif in crm_urls.router.urls:
        if getattr(motif.callback, 'cls', None) is RelanceEtapeViewSet:
            routes |= {(action, methode) for methode, action
                       in motif.callback.actions.items() if methode != 'head'}
    actions = [f for f in vars(LeadCadenceActionsMixin).values()
               if hasattr(f, 'mapping')]
    actions += [LeadViewSet.deleguer, LeadViewSet.liste_froide]
    for fonction in actions:
        routes |= {(fonction.__name__, methode)
                   for methode in fonction.mapping}
    return routes


class TableRolesRoutesTests(_Base):
    """L5S-003 — ce que chaque route du suivi rend, par rôle et par société."""

    def setUp(self):
        super().setUp()
        for cible in ('notify', 'notify_many'):
            patcheur = mock.patch(f'apps.notifications.services.{cible}')
            patcheur.start()
            self.addCleanup(patcheur.stop)
        directeur = self._compte(self.company, 'Directeur')
        self.comptes = {
            'directeur': directeur,
            'commercial': self._compte(self.company, 'Commercial', directeur),
            'technicien': self._compte(self.company, 'Technicien', directeur),
        }
        autre = Company.objects.create(
            nom=f'Essai suivi autre {self.n}', slug=f'essai-autre-{self.n}')
        CompanyProfile.objects.get_or_create(company=autre)
        self.comptes['autre_societe'] = self._compte(autre, 'Directeur')
        self.ids = self._donnees(self.company, directeur,
                                 self.comptes['commercial'])

    def _compte(self, company, nom_role, superieur=None):
        """Un compte portant le rôle SYSTÈME ``nom_role`` du registre."""
        role, _ = Role.objects.get_or_create(
            company=company, nom=nom_role, defaults={
                'permissions': list(dict(CANONICAL_SYSTEM_ROLES)[nom_role]),
                'est_systeme': True})
        return User.objects.create_user(
            username=f'essai-{nom_role.lower()}-{company.pk}', password='x',
            company=company, role=role, supervisor=superieur)

    def _fiche(self, company, owner, rang, **champs):
        return Lead.objects.create(
            company=company, owner=owner, nom=f'Essai suivi {company.pk}-{rang}',
            telephone=f'+212600{company.pk % 1000:03d}{rang:03d}', **champs)

    def _touche(self, lead, *, heures=1, **champs):
        quand = GEL + datetime.timedelta(hours=heures)
        valeurs = {'cadence': 'contact', 'ordre': 2, 'libelle': 'Appel',
                   'canal': RelanceEtape.Canal.APPEL}
        valeurs.update(champs)
        return RelanceEtape.objects.create(
            company=lead.company, lead=lead, due_at=quand,
            due_date=quand.astimezone(horaires.CASABLANCA).date(),
            cadence_depart=GEL, **valeurs)

    def _donnees(self, company, directeur, commercial):
        """Une fiche due par responsable, une fiche en retard à message, une
        touche déjà faite, une fiche au froid et une équipe."""
        jour = GEL.date()
        a, b = (self._fiche(company, qui, rang, stage=stages.CONTACTED,
                            relance_date=jour)
                for rang, qui in ((1, commercial), (2, directeur)))
        message = self._fiche(company, commercial, 3, stage=stages.CONTACTED)
        froid = self._fiche(company, commercial, 4, stage=stages.COLD)
        etape = self._touche(a)
        self._touche(b)
        whatsapp = self._touche(
            message, heures=-72, ordre=1, libelle="Message d'identité",
            canal=RelanceEtape.Canal.WHATSAPP)
        faite = self._touche(
            a, heures=-1, ordre=1, statut=RelanceEtape.Statut.FAIT,
            traite_le=GEL, traite_par=commercial)
        equipe = EquipeCommerciale.objects.create(
            company=company, nom=f'Équipe essai {company.pk}',
            responsable=directeur)
        equipe.membres.add(commercial)
        return {'etape': etape.pk, 'whatsapp': whatsapp.pk, 'faite': faite.pk,
                'lead': a.pk, 'froid': froid.pk, 'equipe': equipe.pk,
                'commercial': commercial.pk}

    def _appeler(self, role, methode, chemin, corps):
        """Une case de la table, dans son point de sauvegarde ANNULÉ : un geste
        qui écrit ne change rien à la case suivante."""
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=(
            f'Bearer {AccessToken.for_user(self.comptes[role])}'))
        url = CRM + chemin.format(**self.ids)
        with transaction.atomic():
            if methode == 'get':
                reponse = api.get(url)
            else:
                reponse = getattr(api, methode)(url, {
                    cle: self.ids['commercial'] if v == '{commercial}' else v
                    for cle, v in corps.items()}, format='json')
            transaction.set_rollback(True)
        return reponse

    def test_chaque_route_a_sa_ligne(self):
        ecrites = {(ligne[0], ligne[1]) for ligne in TABLE}
        self.assertEqual(_routes_reelles() - ecrites, set(),
                         'Route du suivi SANS ligne dans la table rôle × route.')
        self.assertEqual(ecrites - _routes_reelles(), set(),
                         'Ligne de table pour une route qui n’existe plus.')

    def test_table_roles_routes(self):
        for action, methode, chemin, corps, *attendus in TABLE:
            for role, attendu in zip(ROLES, attendus):
                with self.subTest(route=f'{methode} {chemin}', role=role):
                    reponse = self._appeler(role, methode, chemin, corps)
                    lignes = None
                    if reponse.status_code == 200 and methode == 'get':
                        lignes = _lignes(reponse.data)
                    self.assertEqual(
                        (reponse.status_code, lignes), attendu,
                        getattr(reponse, 'data', None))
        self.assertEqual(mail.outbox, [])

    def test_l_ordre_de_la_file_suit_la_portee_de_chaque_role(self):
        """L5S-203 — ``ordre=1`` rend, pour chaque RÔLE, exactement la file
        qu'il lit sans lui : ses fiches, son équipe, toute la société, rien."""
        self.comptes['chef'] = User.objects.create_user(
            username=f'essai-chef-ordre-{self.n}', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom="Chef d'équipe essai ordre",
                permissions=[*COMMERCIAL_RESP_PERMISSIONS, SCOPE_SUBTREE]))
        User.objects.filter(pk=self.comptes['commercial'].pk).update(
            supervisor=self.comptes['chef'])
        for role, attendues in (('directeur', 3), ('chef', 2),
                                ('commercial', 2), ('autre_societe', 0)):
            with self.subTest(role=role):
                file, ordre = (self._appeler(
                    role, 'get', f'relance-etapes/?scope=all{suite}', {})
                    for suite in ('', '&ordre=1'))
                self.assertEqual(ordre.status_code, 200, ordre.data)
                self.assertEqual(ordre.data, {
                    'count': attendues, 'ordre': [
                        {'lead': li['lead'], 'etape': li['id']}
                        for li in file.data['results']]})
        refus = self._appeler(
            'technicien', 'get', 'relance-etapes/?scope=all&ordre=1', {})
        self.assertEqual(refus.status_code, 403)

    def test_les_agregats_suivent_la_portee(self):
        """L5S-216 — un Commercial ne compte que ses fiches, un responsable
        d'équipe celles de son équipe, la direction toutes ; l'autre société,
        aucune."""
        from apps.crm import mesure_cadence
        from apps.crm.models import Client
        from apps.ventes.models import Devis

        directeur, commercial = (
            self.comptes[r] for r in ('directeur', 'commercial'))
        chef = User.objects.create_user(
            username=f'essai-chef-{self.n}', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom="Chef d'équipe essai",
                permissions=[*COMMERCIAL_RESP_PERMISSIONS, SCOPE_SUBTREE]))
        User.objects.filter(pk=commercial.pk).update(supervisor=chef)
        client = Client.objects.create(
            company=self.company, nom='Essai suivi client',
            email='essai@example.com')
        for rang, qui in enumerate((commercial, directeur, chef), start=10):
            lead = self._fiche(self.company, qui, rang, stage=stages.SIGNED)
            self._touche(lead, heures=-2, statut=RelanceEtape.Statut.FAIT,
                         traite_le=GEL - datetime.timedelta(hours=1),
                         traite_par=qui, outcome='joint')
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=qui, field='stage',
                kind=LeadActivity.Kind.MODIFICATION,
                new_value=stages.STAGE_LABELS[stages.SIGNED])
            Devis.objects.create(
                company=self.company, reference=f'DEV-ESSAI-{self.n}-{rang}',
                client=client, lead=lead, statut='envoye', taux_tva=20,
                date_envoi=GEL)
        mesure_cadence.enregistrer_geste_appareil(
            self.company, 'fait', 'iPhone Mobile')
        self.comptes['chef'] = chef
        # (rôle, fiches, dossiers du seul responsable signés/devis, appareils)
        for role, fiches, signees, appareils in (
                ('commercial', 4, 1, 0), ('chef', 5, 2, 0),
                ('directeur', 7, 3, 1), ('autre_societe', 0, 0, 0)):
            with self.subTest(role=role):
                kpi = self._appeler(role, 'get', 'leads/kpi-cadences/', {}).data
                self.assertEqual(
                    (kpi['leads_crees'], kpi['signatures'],
                     kpi['devis_envoyes']), (fiches, signees, signees))
                mesure = self._appeler(
                    role, 'get', 'leads/mesure-cadence/', {}).data
                self.assertEqual(
                    mesure['part_contact_et_langue']['nb_leads'], fiches)
                self.assertEqual(
                    sum(c['joints'] for c in mesure['taux_joint_par_creneau']),
                    signees)
                self.assertEqual(
                    sum(c['signatures'] for c in
                        mesure['signatures_par_touches_consommees']), signees)
                self.assertEqual(
                    sum(s['nb_leads'] for s in mesure['par_segment']), fiches)
                # La courbe compte les fiches qui ont une touche close.
                closes = sum(
                    bloc['leads'] for segments in
                    mesure['courbe_premier_joint'].values()
                    for bloc in segments.values())
                self.assertEqual(closes, signees + (role in (
                    'commercial', 'chef', 'directeur')))
                self.assertEqual(
                    len(mesure['gestes_par_appareil']), appareils)

    def _controle(self, role, requete=''):
        return self._appeler(
            role, 'get', 'relance-etapes/controle/' + requete, {})

    def test_froid_avant_regle_par_role_et_par_societe(self):
        """D-SUIVI-29 — la direction et le « Commercial responsable » lisent
        les fiches de toute leur société, un chef d'équipe celles de son
        équipe, un commercial les siennes ; l'autre société, les siennes."""
        directeur, commercial, voisin = (
            self.comptes[r] for r in ('directeur', 'commercial',
                                      'autre_societe'))
        self.comptes['responsable'] = self._compte(
            self.company, 'Commercial responsable', directeur)
        self.comptes['chef'] = User.objects.create_user(
            username=f'essai-chef-froid-{self.n}', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom="Chef d'équipe essai froid",
                permissions=[*COMMERCIAL_RESP_PERMISSIONS, SCOPE_SUBTREE]))
        User.objects.filter(pk=commercial.pk).update(
            supervisor=self.comptes['chef'])
        du_directeur = self._fiche(
            self.company, directeur, 20, stage=stages.COLD).pk
        ailleurs = self._fiche(
            voisin.company, voisin, 21, stage=stages.COLD).pk
        du_commercial = self.ids['froid']
        toutes = {du_commercial, du_directeur}
        for role, attendues in (
                ('directeur', toutes), ('responsable', toutes),
                ('chef', {du_commercial}), ('commercial', {du_commercial}),
                ('autre_societe', {ailleurs})):
            with self.subTest(role=role):
                servi = self._controle(role, '?liste=froid_avant_regle')
                self.assertEqual(servi.status_code, 200, servi.data)
                bloc = servi.data['exceptions']['froid_avant_regle']
                for lignes, total in (
                        (bloc['lignes'], bloc['total']),
                        (servi.data['liste']['lignes'],
                         servi.data['liste']['total'])):
                    self.assertEqual({li['lead'] for li in lignes}, attendues)
                    self.assertEqual(total, len(attendues))

    def test_sans_droit_ni_fiche_le_controle_est_vide_et_le_dit(self):
        """L5S-043 — 200 (jamais 403), aucune ligne, aucun nom, la raison ;
        les paramètres ne sont pas lus (aucun responsable devinable)."""
        commercial = self.comptes['commercial']
        for requete in ('', f'?owner={commercial.pk}', '?owner=999999',
                        '?jours=abc'):
            with self.subTest(requete=requete):
                reponse = self._controle('technicien', requete)
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(
                    reponse.data, CONTRAT_CONTROLE['exemple_hors_role'])
                corps = json.dumps(reponse.data)
                self.assertNotIn(commercial.username, corps)
                self.assertNotIn('Essai suivi', corps)

    def test_avec_le_droit_ou_une_fiche_le_controle_est_servi(self):
        """Témoin : une réponse servie porte ``raison`` nulle."""
        for role in ('directeur', 'commercial', 'autre_societe'):
            with self.subTest(role=role):
                self.assertIsNone(self._controle(role).data['raison'])
        self._touche(self._fiche(
            self.company, self.comptes['technicien'], 9,
            stage=stages.CONTACTED), heures=-72)
        reponse = self._controle('technicien')
        self.assertIsNone(reponse.data['raison'])
        self.assertIn(self.comptes['technicien'].pk,
                      [c['id'] for c in reponse.data['commerciaux']])

    def _lectures(self, roles):
        """Le corps JSON de chaque GET de la table, pour ces rôles, sans
        l'identifiant de requête (neuf à chaque refus)."""
        return {(role, chemin): re.sub(
                    r'"request_id": "[0-9a-f]+"', '', json.dumps(
                        getattr(self._appeler(role, methode, chemin, corps),
                                'data', None), sort_keys=True, default=str))
                for _, methode, chemin, corps, *_reste in TABLE
                if methode == 'get' for role in roles}

    def test_les_donnees_d_une_societe_ne_changent_rien_chez_l_autre(self):
        """Aucune ligne, aucun compteur : les lectures d'une société sont
        identiques avant et après la création de données chez l'autre."""
        notres = ('directeur', 'commercial', 'technicien')
        avant = self._lectures(notres)
        voisin = self.comptes['autre_societe']
        membre = self._compte(voisin.company, 'Commercial', voisin)
        self._donnees(voisin.company, voisin, membre)
        apres = self._lectures(notres)
        for cle, corps in avant.items():
            with self.subTest(cle=cle):
                self.assertEqual(apres[cle], corps)
                self.assertNotIn(
                    f'Essai suivi {voisin.company_id}-', apres[cle])
        for cle, corps in self._lectures(('autre_societe',)).items():
            with self.subTest(cle=cle):
                self.assertNotIn(f'Essai suivi {self.company.pk}-', corps)


# ── L5S-044 — deux sociétés aux mêmes noms et mêmes dates ────────────────────
#: Les routes d'ÉCRITURE de la table qui rendent un compteur.
ECRITURES_A_COMPTEUR = ('deleguer', 'placement_cadences', 'liste_froide')
#: Une seule chose lue (une fiche, une touche) : rien de neuf à y compter.
LECTURES_D_UNE_FICHE = ('message', 'journal', 'panneau_appel')


def _routes_a_liste_ou_compteur():
    return [(action, methode, chemin, corps)
            for action, methode, chemin, corps, *_ in TABLE
            if methode == 'get' or action in ECRITURES_A_COMPTEUR]


class MontantDuDevisTests(_Base):
    """L5S-072 — ``devis_montant`` sur la ligne de la file : le TTC du devis de
    l'étape, pour qui lit les ventes ; absent sinon ; jamais un prix d'achat
    ni une marge ; aucune requête par ligne ; rien d'une autre société."""

    _compte = TableRolesRoutesTests._compte
    _fiche = TableRolesRoutesTests._fiche
    _touche = TableRolesRoutesTests._touche

    def _devis(self, company, owner, rang, prix):
        from decimal import Decimal

        from apps.crm.services import resolve_client_for_lead
        from apps.ventes.models import Devis, LigneDevis
        lead = self._fiche(company, owner, rang, stage=stages.QUOTE_SENT)
        devis = Devis.objects.create(
            company=company, reference=f'DEV-MONTANT-{company.pk}-{rang}',
            client=resolve_client_for_lead(lead), lead=lead, statut='envoye',
            taux_tva=20, date_envoi=GEL)
        LigneDevis.objects.create(
            devis=devis, designation='Panneaux', quantite=2,
            prix_unitaire=Decimal(prix))
        etape = self._touche(lead, heures=-30, cadence='apres_devis',
                             devis=devis)
        return etape, devis

    def _lire(self, compte):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        with CaptureQueriesContext(connection) as requetes:
            resp = api.get(URL, {'scope': 'all'})
        self.assertEqual(resp.status_code, 200, resp.data)
        return ({li['id']: li for li in resp.data['results']},
                len(requetes.captured_queries), resp.content.decode())

    def test_le_montant_pour_qui_lit_les_ventes_absent_sinon(self):
        directeur = self._compte(self.company, 'Directeur')
        sans_ventes = User.objects.create_user(
            username=f'montant-sans-ventes-{self.n}', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom='Suivi sans ventes',
                permissions=['crm_voir', 'crm_modifier', 'client_pii_voir']))
        autre = Company.objects.create(
            nom=f'Montant autre {self.n}', slug=f'montant-autre-{self.n}')
        CompanyProfile.objects.get_or_create(company=autre)
        ailleurs = self._compte(autre, 'Directeur')
        etape, devis = self._devis(self.company, directeur, 1, '10000.00')
        etape_sans, _d = self._devis(self.company, sans_ventes, 2, '5000.00')
        etape_ailleurs, _d = self._devis(autre, ailleurs, 3, '7000.00')
        sans_devis = self._touche(self._fiche(self.company, directeur, 4),
                                  heures=-30)

        lignes, une, corps = self._lire(directeur)
        self.assertNotIn(etape_ailleurs.pk, lignes)
        self.assertEqual(lignes[etape.pk]['devis_montant'], {
            'ttc': str(devis.total_ttc), 'options': None})
        self.assertEqual(lignes[etape.pk]['devis_montant']['ttc'], '24000.00')
        self.assertEqual(lignes[etape_sans.pk]['devis_montant']['ttc'],
                         '12000.00')
        self.assertIsNone(lignes[sans_devis.pk]['devis_montant'])
        for interdit in ('prix_achat', 'marge'):
            self.assertNotIn(interdit, corps)
        # Aucune requête par ligne : dix devis de plus, le même nombre.
        for rang in range(10, 20):
            self._devis(self.company, directeur, rang, '1000.00')
        self.assertEqual(self._lire(directeur)[1], une)

        lignes, _n, corps = self._lire(sans_ventes)
        self.assertIn(etape_sans.pk, lignes)
        for ligne in lignes.values():
            self.assertNotIn('devis_montant', ligne)
        self.assertNotIn('devis_montant', corps)

        # Un rôle qui ne fait qu'encaisser entre dans le module Ventes sans y
        # lire le total d'un devis : le champ reste absent.
        caisse = User.objects.create_user(
            username=f'montant-caisse-{self.n}', password='x',
            company=self.company, role=Role.objects.create(
                company=self.company, nom='Suivi et caisse',
                permissions=['crm_voir', 'crm_modifier', 'encaisser']))
        self._devis(self.company, caisse, 30, '3000.00')
        lignes, _n, corps = self._lire(caisse)
        self.assertTrue(lignes)
        self.assertNotIn('devis_montant', corps)

        lignes, _n, _c = self._lire(ailleurs)
        self.assertEqual(list(lignes), [etape_ailleurs.pk])
        self.assertEqual(lignes[etape_ailleurs.pk]['devis_montant']['ttc'],
                         '16800.00')


class AncienneteDuRetardTests(_BaseControle):

    def test_la_liste_par_personne_dit_depuis_quand_et_si_c_est_ancien(self):
        """L5S-097 — quatre jours ouvrés : pas ancien ; cinq : ancien."""
        autre = self._utilisateur('autre', role_legacy='responsable')
        # Mercredi 30 : jeudi 24 = 4 jours ouvrés, mercredi 23 = 5.
        for owner, jour in ((autre, _jour(-6)), (autre, _jour(-7)),
                            (self.acteur, _jour(-1))):
            lead = self._lead(owner=owner)
            self._suivi(lead)
            self._etape(lead, jour, cree_le=_a(_jour(-12)))
        equipe = {c['id']: c['en_retard_actuel']
                  for c in self._controle()['par_commercial']}
        self.assertEqual(equipe, {autre.pk: 2, self.acteur.pk: 1})
        for compte, attendu in ((autre, [(5, True), (4, False)]),
                                (self.acteur, [(1, False)])):
            resp = self.api.get(
                URL_CONTROLE, {'liste': 'en_retard', 'owner': compte.pk})
            self.assertEqual(resp.status_code, 200, resp.data)
            liste = resp.data['liste']
            self.assertEqual(liste['total'], equipe[compte.pk])
            self.assertEqual({li['owner'] for li in liste['lignes']},
                             {compte.pk})
            self.assertEqual([(li['jours_de_retard'], li['ancien'])
                              for li in liste['lignes']], attendu)


class MaFileEtLaFileTests(_Base):
    """L5S-099 — « Ma file » et la file du suivi annoncent les mêmes retards."""

    def _en_retard(self, heures, **champs):
        lead = self._lead()
        etape = self._etape(lead, heures=heures, **champs)
        Lead.objects.filter(pk=lead.pk).update(relance_date=etape.due_date)
        return lead

    def test_les_memes_fiches_en_retard_dans_le_meme_ordre(self):
        recente = self._en_retard(-24)
        ancienne = self._en_retard(-24 * 8)
        tache = self._en_retard(-24 * 5, cadence='generique', cle=CLE_DEVIS)
        self._en_retard(1)        # due aujourd'hui
        self._en_retard(24 * 3)   # à venir
        attendues = [ancienne.pk, tache.pk, recente.pk]
        ma_file = [int(item['link'].rsplit('=', 1)[1])
                   for item in ma_file_commercial_items(
                       self.company, self.acteur)
                   if item['kind'] == 'relance']
        resp = self.api.get(URL, {'scope': 'overdue'})
        self.assertEqual(resp.status_code, 200, resp.data)
        file = [ligne['lead'] for ligne in resp.data['results']]
        self.assertEqual(ma_file, attendues)
        self.assertEqual(ma_file, file)

    def _ma_file(self):
        return [(int(item['link'].rsplit('=', 1)[1]), item['due'])
                for item in ma_file_commercial_items(self.company, self.acteur)
                if item['kind'] == 'relance']

    def test_la_date_de_la_fiche_ne_decide_plus(self):
        """D18 — une date de relance périmée ou absente sur la fiche ne cache
        ni n'invente un retard : ce sont les étapes qui comptent."""
        jour = GEL.date()
        cachee = self._lead()
        due = self._etape(cachee, heures=-24 * 5).due_date
        Lead.objects.filter(pk=cachee.pk).update(relance_date=None)
        a_venir = self._lead()
        close = self._etape(a_venir, heures=-24 * 8,
                            statut=RelanceEtape.Statut.FAIT)
        self._etape(a_venir, heures=24 * 3)
        Lead.objects.filter(pk=a_venir.pk).update(relance_date=close.due_date)
        # Deux étapes en retard : une seule ligne, la plus ancienne.
        double = self._lead()
        vieille = self._etape(double, heures=-24 * 7).due_date
        self._etape(double, heures=-24 * 2, ordre=3)
        # D-SUIVI-24 — le rappel posé à la main, sans étape, reste dans la file.
        manuel = self._lead()
        rappel = jour - datetime.timedelta(days=9)
        Lead.objects.filter(pk=manuel.pk).update(relance_date=rappel)
        RelanceEtape.objects.filter(lead=manuel).delete()
        self.assertEqual(self._ma_file(), [
            (double.pk, vieille), (cachee.pk, due), (manuel.pk, rappel)])

    def test_un_technicien_ne_recoit_rien_a_repartir(self):
        role = Role.objects.create(
            company=self.company, nom='Technicien', est_systeme=True,
            permissions=list(dict(CANONICAL_SYSTEM_ROLES)['Technicien']))
        compte = User.objects.create_user(
            username=f'cockpit-gardes-tech-{self.n}', password='x',
            company=self.company, role=role)
        self._lead(owner=None)
        api = APIClient()
        api.force_authenticate(compte)
        resp = api.get('/api/django/crm/dispatch/')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual((resp.data['en_attente'], resp.data['leads'],
                          resp.data['membres'], resp.data['equipes_reglables']),
                         (0, [], [], []))
        # La vue d'équipe : la même réponse vide, quel que soit le paramètre.
        equipe = EquipeCommerciale.objects.create(
            company=self.company, nom='Équipe essai', responsable=self.acteur)
        vide = json.loads((pathlib.Path(__file__).parent / 'contract_samples'
                           / 'cockpit_equipe.json').read_text(
                               encoding='utf-8'))['exemple_vide']
        for requete in ({}, {'equipe': equipe.pk}, {'equipe': 999999999},
                        {'equipe': 'x'}):
            with self.subTest(requete=requete):
                resp = api.get('/api/django/crm/cockpit-equipe/', requete)
                self.assertEqual((resp.status_code, resp.json()), (200, vide))


class DepartageDesEgalitesTests(_Base):
    """L5S-240 — deux étapes à égalité TOTALE de tri (même jour, même heure,
    même rang, même fiche jumelle) sortent toujours dans le même ordre : par
    identifiant. Sans départage, la base rend l'ordre qu'elle veut."""

    def _deux_etapes_a_egalite(self):
        etapes = [self._etape(self._lead(nom='Prospect égalité'))
                  for _ in range(2)]
        # Réécrire la PREMIÈRE la place après la seconde dans la table : sans
        # départage, c'est l'ordre que la base rend.
        RelanceEtape.objects.filter(pk=etapes[0].pk).update(libelle='Appel')
        return [e.pk for e in etapes]

    def _ids_servis(self, url):
        reponse = self.api.get(url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        if not isinstance(lignes, list):
            lignes = lignes['results']
        return [ligne['id'] for ligne in lignes]

    def test_la_file_departage_par_identifiant(self):
        attendus = self._deux_etapes_a_egalite()
        for _ in range(3):
            self.assertEqual(self._ids_servis(URL + '?scope=all'), attendus)

    def test_le_suivi_departage_par_identifiant(self):
        attendus = self._deux_etapes_a_egalite()
        jour = GEL.astimezone(horaires.CASABLANCA).date()
        url = (f'{URL}suivi/?date_debut={jour - datetime.timedelta(days=1)}'
               f'&date_fin={jour + datetime.timedelta(days=1)}')
        for _ in range(3):
            self.assertEqual(self._ids_servis(url), attendus)


class DeuxSocietesTests(_Base):
    """L5S-044 — chaque liste et chaque compteur du suivi, lus dans une société
    qui a une JUMELLE : mêmes noms, mêmes dates, mêmes gestes."""

    _appeler = TableRolesRoutesTests._appeler
    _compte = TableRolesRoutesTests._compte
    _touche = TableRolesRoutesTests._touche

    def setUp(self):
        super().setUp()
        for cible in ('notify', 'notify_many'):
            patcheur = mock.patch(f'apps.notifications.services.{cible}')
            patcheur.start()
            self.addCleanup(patcheur.stop)
        jumelle = Company.objects.create(
            nom=f'Essai jumelle {self.n}', slug=f'essai-jumelle-{self.n}')
        CompanyProfile.objects.get_or_create(company=jumelle)
        self.societes = {'ici': self._societe(self.company),
                         'jumelle': self._societe(jumelle)}

    def _societe(self, company):
        directeur = self._compte(company, 'Directeur')
        commercial = self._compte(company, 'Commercial', directeur)
        for compte, prenom in ((directeur, 'Essai D'), (commercial, 'Essai C')):
            compte.first_name = prenom
            compte.save(update_fields=['first_name'])
        equipe = EquipeCommerciale.objects.create(
            company=company, nom='Équipe essai', responsable=directeur)
        equipe.membres.add(commercial)
        return {'company': company, 'directeur': directeur,
                'commercial': commercial, 'equipe': equipe, 'rang': 0}

    def _fiche_jumelle(self, societe, owner, **champs):
        societe['rang'] += 1
        champs.setdefault('stage', stages.CONTACTED)
        return Lead.objects.create(
            company=societe['company'], owner=owner,
            nom=f'Essai jumeau {societe["rang"]:03d}',
            telephone=f'+212600001{societe["rang"]:03d}', **champs)

    def _lot(self, nom):
        """De quoi faire bouger chaque liste et chaque compteur."""
        societe = self.societes[nom]
        lots = {}
        for qui in (societe['commercial'], societe['directeur']):
            lots[qui.pk] = self._lot_de(societe, qui)
        societe.setdefault('lot', lots[societe['commercial'].pk])

    def _lot_de(self, societe, qui):
        jour = GEL.date()
        due = self._fiche_jumelle(societe, qui, relance_date=jour)
        etape = self._touche(due)
        whatsapp = self._touche(
            self._fiche_jumelle(societe, qui), heures=-72, ordre=1,
            libelle="Message d'identité", canal=RelanceEtape.Canal.WHATSAPP)
        self._touche(due, heures=-1, ordre=1, statut=RelanceEtape.Statut.FAIT,
                     traite_le=GEL, traite_par=qui, outcome='joint')
        joint = self._fiche_jumelle(societe, qui)
        LeadActivity.objects.create(
            company=societe['company'], lead=joint, user=qui,
            kind=LeadActivity.Kind.APPEL, outcome='joint', body='Essai')
        self._fiche_jumelle(societe, qui, visite_prevue_le=jour
                            + datetime.timedelta(days=3))
        self._touche(self._fiche_jumelle(societe, qui), cadence='generique',
                     cle=CLE_DEVIS, libelle='Préparer le devis')
        self._fiche_jumelle(societe, qui, stage=stages.NEW)
        self._fiche_jumelle(societe, qui, stage=stages.COLD)
        # Une cadence menée à son terme : le compteur absolu du bilan.
        self._touche(self._fiche_jumelle(societe, qui),
                     statut=RelanceEtape.Statut.FAIT, traite_le=GEL,
                     traite_par=qui, outcome='joint')
        # Loin de toute mesure : seule la liste des absences la lit.
        PeriodeAbsence.objects.create(
            company=societe['company'], utilisateur=qui,
            date_debut='2027-03-01', date_fin='2027-03-05')
        self._fiche_jumelle(societe, None, stage=stages.NEW,
                            source=Lead.Source.ODOO_IMPORT_TEST)
        return {'lead': due.pk, 'etape': etape.pk, 'whatsapp': whatsapp.pk}

    def _lire(self, nom):
        """Les réponses de la société ``nom``, pour son Directeur et son
        Commercial, sans l'identifiant de requête ni celui de la touche qu'une
        écriture annulée venait de créer (neufs à chaque appel)."""
        societe = self.societes[nom]
        self.comptes = {role: societe[role]
                        for role in ('directeur', 'commercial')}
        self.ids = {**societe['lot'], 'equipe': societe['equipe'].pk,
                    'commercial': societe['commercial'].pk}
        lues = {}
        for action, methode, chemin, corps in _routes_a_liste_ou_compteur():
            for role in self.comptes:
                reponse = self._appeler(role, methode, chemin, corps)
                lues[action, methode, chemin, role] = (
                    reponse.status_code, re.sub(
                        r'"request_id": "[0-9a-f]+"'
                        + (r'|"etape": \d+' if methode == 'post' else ''), '',
                        json.dumps(getattr(reponse, 'data', None),
                                   sort_keys=True, default=str)))
        return lues

    def _inchangees(self, avant, apres):
        for cle, lue in avant.items():
            with self.subTest(route=cle):
                self.assertEqual(apres[cle], lue)

    def test_rien_de_la_jumelle_dans_les_listes_ni_les_compteurs(self):
        self._lot('ici')
        self._lot('jumelle')
        ici = self._lire('ici')
        self._lot('jumelle')
        self._inchangees(ici, self._lire('ici'))
        jumelle = self._lire('jumelle')
        self._lot('ici')
        self._inchangees(jumelle, self._lire('jumelle'))
        # Témoin : le même lot posé ICI se voit sur chaque route — aucune ne
        # passe l'essai parce qu'elle ne lisait rien.
        apres = self._lire('ici')
        muettes = {f'{methode} {chemin}'
                   for (action, methode, chemin, role), lue in ici.items()
                   if action not in LECTURES_D_UNE_FICHE
                   and '?lead=' not in chemin
                   and all(apres[action, methode, chemin, r] == ici[
                       action, methode, chemin, r]
                       for r in ('directeur', 'commercial'))}
        self.assertEqual(muettes, set())


class PorteeServieTests(_BaseControle):
    """L5S-271 — ``portee`` dit ce que couvrent les chiffres du demandeur."""

    def _compte(self, nom, permissions, **champs):
        role, _ = Role.objects.get_or_create(
            company=self.company, nom=nom,
            defaults={'permissions': list(permissions)})
        return self._utilisateur(
            f'p{next(self._k)}', role=role, **champs)

    def _portee(self, compte, requete=''):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        resp = api.get(URL_CONTROLE + requete)
        self.assertEqual(resp.status_code, 200, resp.data)
        return resp.data['portee']

    def test_un_commercial_lit_ses_dossiers(self):
        commercial = self._compte('Commercial', COMMERCIAL_PERMISSIONS)
        self.assertEqual(self._portee(commercial), 'mes_dossiers')
        self.assertEqual(
            self._portee(commercial, f'?owner={commercial.pk}'),
            'mes_dossiers')

    def test_un_commercial_qui_encadre_lit_son_equipe(self):
        chef = self._compte('Commercial', COMMERCIAL_PERMISSIONS)
        membre = self._compte(
            'Commercial', COMMERCIAL_PERMISSIONS, supervisor=chef)
        self.assertEqual(self._portee(chef), 'mon_equipe')
        # La portée est celle du DEMANDEUR, pas celle du filtre ``owner``.
        self.assertEqual(
            self._portee(chef, f'?owner={membre.pk}'), 'mon_equipe')
        self.assertEqual(self._portee(membre), 'mes_dossiers')

    def test_un_commercial_responsable_lit_toute_la_societe(self):
        compte = self._compte(
            'Commercial responsable', COMMERCIAL_RESP_PERMISSIONS)
        self.assertEqual(self._portee(compte), 'toute_la_societe')

    def test_un_directeur_lit_toute_la_societe(self):
        compte = self._compte('Directeur', DIRECTEUR_PERMISSIONS)
        self.assertEqual(self._portee(compte), 'toute_la_societe')
        self.assertEqual(
            self._portee(compte, f'?owner={self.acteur.pk}'),
            'toute_la_societe')


# ═══════════════════════════════════════════════════════════════════════════
# Les bornes publiées de CHAQUE paramètre de requête des routes du suivi
# ═══════════════════════════════════════════════════════════════════════════
HORS_DE_TOUT = 10 ** 30


class BornesPublieesDesParametresTests(_Base):
    """Le schéma publié dit, pour CHAQUE paramètre de requête des lectures du
    suivi, ce que la route accepte (api-fuzz) : toute valeur limite publiée
    est servie, toute valeur juste hors des bornes publiées est refusée en
    4xx, et un entier publié sans borne est servi quel qu'il soit."""

    #: Les paramètres publiés SANS borne d'un côté au moins : la route les
    #: sert quel que soit l'entier ou le texte. Un paramètre neuf sans borne
    #: rougit ici tant qu'il n'est pas borné ou inscrit.
    SANS_BORNE = {
        ('', 'lead'), ('', 'owner'), ('', 'scope'),
        ('suivi/', 'owner'), ('journal/', 'lead'),
        ('cadences-echues/', 'jours'), ('cockpit-equipe/', 'equipe'),
    }

    #: Un paramètre que la route ne lit qu'AVEC un autre : ``page`` est la
    #: page d'une ``liste`` (sans ``liste``, le contrôle entier est servi et
    #: ``page`` n'est pas lue).
    AVEC = {('controle/', 'page'): {'liste': LISTES_DU_CONTROLE[0]}}

    def setUp(self):
        super().setUp()
        self.lead = self._lead()
        self.etape = self._etape(self.lead)
        jour = GEL.date().isoformat()
        base = 'api/django/crm/'
        self.routes = {
            '': (f'/{base}relance-etapes/', {}),
            'suivi/': (f'/{base}relance-etapes/suivi/',
                       {'date_debut': jour, 'date_fin': jour}),
            'controle/': (f'/{base}relance-etapes/controle/', {}),
            'journal/': (f'/{base}relance-etapes/journal/',
                         {'lead': self.lead.pk}),
            'cadences-echues/': (
                f'/{base}relance-etapes/cadences-echues/', {'jours': 3}),
            'message/': (
                f'/{base}relance-etapes/{self.etape.pk}/message/', {}),
            'cockpit-equipe/': (f'/{base}cockpit-equipe/', {}),
        }

    def _publies(self):
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        schema = SchemaGenerator(patterns=[
            path('api/django/crm/', include(crm_urls)),
        ]).get_schema(request=None, public=True)
        publies = {}
        for nom, (url, _base) in self.routes.items():
            chemin = url.replace(f'/{self.etape.pk}/', '/{id}/')
            operation = schema['paths'][chemin]['get']
            publies[nom] = {
                p['name']: p['schema']
                for p in operation.get('parameters', ())
                if p['in'] == 'query'}
        return publies

    @staticmethod
    def _sondes(schema):
        """``(servies, refusées, sans borne)`` : les valeurs limites que le
        schéma admet, celles juste au-delà, et s'il laisse un côté ouvert."""
        servies, refusees, ouvert = [], [], False
        for forme in schema.get('anyOf', [schema]):
            if 'enum' in forme:
                servies += forme['enum']
            elif forme['type'] == 'integer':
                for cle, pas, loin in (('minimum', -1, -HORS_DE_TOUT),
                                       ('maximum', 1, HORS_DE_TOUT)):
                    if cle in forme:
                        servies.append(forme[cle])
                        refusees.append(forme[cle] + pas)
                    else:
                        servies.append(loin)
                        ouvert = True
            elif forme.get('maxLength') == 0:
                servies.append('')
            elif not ('format' in forme
                      or {'pattern', 'maxLength'} <= forme.keys()):
                servies += ['x' * 5000, 'é ù']
                ouvert = True
        return servies, refusees, ouvert

    def test_chaque_borne_publiee_est_celle_de_la_route(self):
        sans_borne, fautes, sondes = set(), [], 0
        for route, parametres in self._publies().items():
            url, base = self.routes[route]
            for nom, schema in parametres.items():
                servies, refusees, ouvert = self._sondes(schema)
                if ouvert:
                    sans_borne.add((route, nom))
                for attendu, valeurs in (('servie', servies),
                                         ('refusée', refusees)):
                    for valeur in valeurs:
                        sondes += 1
                        statut = self.api.get(url, {
                            **base, **self.AVEC.get((route, nom), {}),
                            nom: valeur}).status_code
                        juste = (400 <= statut < 500 if attendu == 'refusée'
                                 else statut != 400 and statut < 500)
                        if not juste:
                            fautes.append(
                                f'{route}?{nom}={str(valeur)[:24]} : '
                                f'{statut}, attendue {attendu}')
        self.assertEqual(fautes, [])
        self.assertEqual(sans_borne, self.SANS_BORNE)
        self.assertGreater(sondes, 60)


# ═══════════════════════════════════════════════════════════════════════════
# L5S-214 — la liste à blanc avant de confier les fiches de plusieurs comptes
# ═══════════════════════════════════════════════════════════════════════════
class ListeABlancDelegationTests(_Base):

    def setUp(self):
        super().setUp()
        self.a, self.b, self.c = (self._compte(nom) for nom in 'abc')
        suivi = self._lead(owner=self.b, nom='NomSecret')
        self._etape(suivi, heures=-24 * 10)
        promis = self._etape(suivi, ordre=3, heures=24)
        promis.rappel_convenu_le = promis.due_date
        promis.save(update_fields=['rappel_convenu_le'])
        # Reportée depuis : la date convenue n'est plus celle de l'étape.
        self._etape(suivi, ordre=4, heures=72,
                    rappel_convenu_le=promis.due_date)
        froid = self._lead(owner=self.b, stage=stages.COLD)
        signee = self._lead(owner=self.b, stage=stages.SIGNED)
        self._etape(signee)
        self._lead(owner=self.b, stage=stages.SIGNED)
        opposee = self._lead(owner=self.b, ne_plus_contacter=True)
        self._etape(opposee)
        self.chez_c = self._lead(owner=self.c)
        self._lead(owner=self.a)
        self.ids_b = [suivi.pk, froid.pk]

    def _compte(self, nom):
        return User.objects.create_user(
            username=f'blanc-{nom}-{self.n}', password='x',
            role_legacy='responsable', company=self.company)

    def _lister(self, *comptes, vers=None, options=()):
        sortie = io.StringIO()
        call_command(
            'liste_a_blanc_delegation', f'--company={self.company.pk}',
            f'--par={self.acteur.pk}', f'--vers={(vers or self.a).pk}',
            *(f'--de={c.pk}' for c in comptes), *options, stdout=sortie)
        return sortie.getvalue()

    def _etat(self):
        return (
            list(Lead.all_objects.order_by('pk').values()),
            list(RelanceEtape.objects.order_by('pk').values()),
            LeadActivity.objects.count(), Notification.objects.count())

    def test_la_liste_compte_sans_nom_et_sans_rien_ecrire(self):
        avant = self._etat()
        texte = self._lister(self.b, self.c, options=['--ids'])
        self.assertEqual(self._etat(), avant)
        self.assertEqual(texte.splitlines(), [
            f'Compte {self.b.pk}',
            '  fiches à confier : 2', '  étapes ouvertes : 3',
            '  dont en retard : 1', '  dont rappels promis : 1',
            '  fiches qui resteraient : 3', '  dont fiches signées : 2',
            '  étapes ouvertes qui resteraient : 2',
            '  identifiants : ' + ','.join(map(str, self.ids_b)),
            f'Compte {self.c.pk}',
            '  fiches à confier : 1', '  étapes ouvertes : 0',
            '  dont en retard : 0', '  dont rappels promis : 0',
            '  fiches qui resteraient : 0', '  dont fiches signées : 0',
            '  étapes ouvertes qui resteraient : 0',
            f'  identifiants : {self.chez_c.pk}',
            'Total',
            '  fiches à confier : 3', '  étapes ouvertes : 3',
            '  dont en retard : 1', '  dont rappels promis : 1',
            '  fiches qui resteraient : 3', '  dont fiches signées : 2',
            '  étapes ouvertes qui resteraient : 2',
            'Liste à blanc : rien n’a été écrit.'])

    def test_le_geste_reel_confie_exactement_la_liste(self):
        liste = delegation.liste_a_blanc(self.acteur, self.b)
        resultat = delegation.deleguer_dossiers(self.acteur, self.b, self.a)
        self.assertEqual(resultat['confies'], liste['dossiers'])
        self.assertEqual(
            set(Lead.objects.filter(owner=self.a, pk__in=self.ids_b)
                .values_list('pk', flat=True)), set(liste['lead_ids']))
        self.assertEqual(Lead.objects.filter(owner=self.b).count(),
                         liste['fiches_restantes'])

    def test_toute_ecriture_est_refusee_par_la_base(self):
        def ecrire(_user, _de):
            Lead.objects.filter(pk=self.chez_c.pk).update(nom='Écrit')

        with mock.patch('apps.crm.management.commands.liste_a_blanc_delegation'
                        '.liste_a_blanc', ecrire):
            with self.assertRaisesMessage(InternalError, 'read-only'):
                self._lister(self.b)
        self.chez_c.refresh_from_db()
        self.assertNotEqual(self.chez_c.nom, 'Écrit')

    def test_une_autre_societe_et_la_meme_personne_sont_refusees(self):
        ailleurs = User.objects.create_user(
            username=f'blanc-ailleurs-{self.n}', password='x',
            role_legacy='responsable', company=Company.objects.create(
                nom=f'Ailleurs {self.n}', slug=f'blanc-ailleurs-{self.n}'))
        for de, vers, motif in (
                (ailleurs, self.a, 'introuvable dans cette société'),
                (self.b, ailleurs, 'introuvable dans cette société'),
                (self.a, self.a, 'appartiennent déjà à cette personne')):
            with self.subTest(de=de.username, vers=vers.username):
                with self.assertRaisesMessage(CommandError, motif):
                    self._lister(de, vers=vers)


class PremierContactDeuxChiffresTests(_Base):
    """L5S-226 — « premiers contacts hors délai » du contrôle et la carte
    « SLA premier contact » : même délai, même population, DEUX horloges. Le
    contrôle retire les jours non ouvrés, la carte compte les heures du
    calendrier : l'écart est exactement fait des jours fermés."""

    def _nouveau(self, quand, **champs):
        lead = self._lead(stage=stages.NEW, **champs)
        Lead.objects.filter(pk=lead.pk).update(date_creation=quand)
        return lead.pk

    def _deux_listes(self, maintenant):
        gel = frozen(maintenant)
        gel.start()
        api = APIClient()
        api.force_authenticate(self.acteur)
        try:
            carte = api.get(CRM + 'leads/sla-breach/?resume=1')
            controle = api.get(
                f'{URL}controle/?liste=premier_contact_hors_delai')
        finally:
            gel.stop()
        self.assertEqual(carte.status_code, 200, carte.data)
        self.assertEqual(controle.status_code, 200, controle.data)
        bloc = controle.data['exceptions']['premier_contact_hors_delai']
        lignes = {li['lead'] for li in controle.data['liste']['lignes']}
        self.assertEqual(bloc['total'], len(lignes))
        self.assertEqual(carte.data['count'], len(carte.data['ids']))
        return set(carte.data['ids']), lignes

    def test_sans_jour_ferme_les_deux_nombres_sont_les_memes(self):
        en_retard = {self._nouveau(GEL - datetime.timedelta(hours=h))
                     for h in (25, 47)}
        self._nouveau(GEL - datetime.timedelta(hours=23))
        for champs in ({'perdu': True}, {'ne_plus_contacter': True},
                       {'is_archived': True},
                       {'first_contacted_at': GEL}):
            self._nouveau(GEL - datetime.timedelta(hours=40), **champs)
        self.assertEqual(self._deux_listes(GEL), (en_retard, en_retard))

    def test_l_ecart_est_fait_des_seuls_jours_fermes(self):
        lundi = GEL - datetime.timedelta(days=2)            # lundi 28/09, 10 h
        vendredi = self._nouveau(lundi - datetime.timedelta(days=3, hours=1))
        samedi = self._nouveau(lundi - datetime.timedelta(days=2))
        carte, controle = self._deux_listes(lundi)
        self.assertEqual(carte, {vendredi, samedi})
        self.assertEqual(controle, {vendredi})

    def test_la_regle_du_controle_est_servie_en_clair(self):
        """La phrase dit les deux écarts avec la carte : les jours fermés et
        les fiches reprises de l'ancien CRM ; sans délai, aucune phrase."""
        reprise = self._nouveau(GEL - datetime.timedelta(hours=30),
                                source=Lead.Source.ODOO_IMPORT_TEST)
        self.assertEqual(self._deux_listes(GEL), ({reprise}, set()))
        api = APIClient()
        api.force_authenticate(self.acteur)

        def regle():
            with frozen(GEL):
                return api.get(f'{URL}controle/').data['exceptions'][
                    'premier_contact_hors_delai']['regle']

        CompanyProfile.objects.filter(company=self.company).update(
            lead_sla_hours=24)
        self.assertEqual(regle(), CONTRAT_CONTROLE['exemple']['exceptions'][
            'premier_contact_hors_delai']['regle'])
        CompanyProfile.objects.filter(company=self.company).update(
            lead_sla_hours=48)
        self.assertIn('depuis 48 h ou plus', regle())
        CompanyProfile.objects.filter(company=self.company).update(
            lead_sla_hours=0)
        self.assertIsNone(regle())


class NoteDeLaPersonneTests(MontantDuDevisTests):
    """``note_personne`` sur chaque ligne de la file : la note qu'une PERSONNE
    a écrite, entière, avec ``report`` ; ``null`` pour une note du moteur ;
    aucune requête de plus ; rien d'une autre société."""

    def _notee(self, company, owner, rang, note, **champs):
        etape = self._touche(self._fiche(company, owner, rang), heures=-30)
        RelanceEtape.objects.filter(pk=etape.pk).update(note=note, **champs)
        return etape.pk

    def test_la_note_humaine_entiere_jamais_celle_du_moteur(self):
        from apps.crm import file_suivi
        from apps.crm.cadence_filet import (
            DEBUT_NOTE_INFOS, NOTE_RELEVE_POINT_EAU,
        )
        from apps.crm.cadence_reponses import _texte_validite_a_renouveler
        from apps.crm.cadence_signaux import LIBELLE_DEMANDE_VISITE_CLIENT

        directeur = self._compte(self.company, 'Directeur')
        autre = Company.objects.create(
            nom=f'Note autre {self.n}', slug=f'note-autre-{self.n}')
        CompanyProfile.objects.get_or_create(company=autre)
        ailleurs = self._compte(autre, 'Directeur')
        sans_note = self._touche(self._fiche(self.company, directeur, 1),
                                 heures=-30).pk
        _lignes, une, _corps = self._lire(directeur)

        longue = ('Le client rappelle après la paie. ' * 15)[:500]
        self.assertEqual(len(longue), 500)
        rang = itertools.count(2)

        def notee(note, **champs):
            return self._notee(self.company, directeur, next(rang), note,
                               **champs)
        humaine = notee('Il touche son salaire le 5, cadence mensuelle')
        reportee = notee('Rappeler après la paie', nb_reports=2)
        entiere = notee(longue)
        commence_comme = notee('visite planifiée samedi avec le mari')
        # Le DÉBUT d'une phrase du moteur ne suffit jamais : servies entières.
        debuts = [notee(note) for note in (
            'La proposition est trop chère, il veut moins de panneaux',
            'Le client a demandé une visite. Il préfère samedi',
            'Rappel demandé le soir, après 19 h',
            'Mise en veille à sa demande, il rappelle en mars',
            'Posée automatiquement par erreur, à revoir avec lui',
            'Rappel convenu — sa sœur décide',
        )]
        moteur = [notee(note) for note in (
            'Posée automatiquement : aucune autre relance ouverte.',
            'Posée : créneau d’appel convenu avec le client.',
            f'{DEBUT_NOTE_INFOS}facture, adresse.',
            f'{LIBELLE_DEMANDE_VISITE_CLIENT} : samedi matin.',
            f'{LIBELLE_DEMANDE_VISITE_CLIENT}.',
            NOTE_RELEVE_POINT_EAU,
            'Rappel convenu — La direction / le comité',
            _texte_validite_a_renouveler(
                'DEV-2701-0007', datetime.date(2027, 1, 5),
                datetime.date(2027, 1, 9)),
            'Suite posée par Meryem.',
            'Prise dans la liste froide.',
            'visite planifiée : le devis se prépare après la visite',
        )]
        ailleurs_pk = self._notee(autre, ailleurs, 90, 'Note de l’autre société')

        lignes, nombre, corps = self._lire(directeur)
        self.assertEqual(nombre, une)          # aucune requête de plus
        self.assertNotIn(ailleurs_pk, lignes)
        self.assertNotIn('autre société', corps)
        self.assertIsNone(lignes[sans_note]['note_personne'])
        self.assertEqual(lignes[humaine]['note_personne'], {
            'texte': 'Il touche son salaire le 5, cadence mensuelle',
            'report': False})
        self.assertEqual(lignes[reportee]['note_personne'], {
            'texte': 'Rappeler après la paie', 'report': True})
        self.assertEqual(lignes[entiere]['note_personne'],
                         {'texte': longue, 'report': False})
        self.assertEqual(lignes[commence_comme]['note_personne']['texte'],
                         'visite planifiée samedi avec le mari')
        for pk in moteur:
            self.assertIsNone(lignes[pk]['note_personne'],
                              RelanceEtape.objects.get(pk=pk).note)
        for pk in debuts:
            self.assertEqual(lignes[pk]['note_personne'], {
                'texte': RelanceEtape.objects.get(pk=pk).note,
                'report': False})
        self.assertEqual(
            self._lire(ailleurs)[0][ailleurs_pk]['note_personne'],
            {'texte': 'Note de l’autre société', 'report': False})

        # Étapes closes (hors de la file du jour) : la fonction, directement.
        def lue(**champs):
            return file_suivi.note_personne(RelanceEtape(nb_reports=0, **champs))
        A = RelanceEtape.Statut
        self.assertIsNone(lue(statut=A.ANNULEE, note='lead perdu'))
        self.assertIsNone(lue(statut=A.ANNULEE, note='motif libre tapé'))
        self.assertEqual(
            lue(statut=A.ANNULEE, note='Numéro faux', traite_par=directeur),
            {'texte': 'Numéro faux', 'report': False})
        self.assertIsNone(lue(statut=A.FAIT, note='Client joint au téléphone'))
        self.assertEqual(
            lue(statut=A.FAIT,
                note='Client joint au téléphone — il rappelle jeudi'),
            {'texte': 'il rappelle jeudi', 'report': False})
        self.assertIsNone(lue(statut=A.FAIT, note='Pièce reçue — facture'))
        self.assertEqual(
            lue(statut=A.FAIT,
                note='Pièce reçue — facture — il envoie le verso jeudi'),
            {'texte': 'il envoie le verso jeudi', 'report': False})
        self.assertIsNone(lue(statut=A.FAIT, note='annulée — fusion de fiches'))

    def test_chaque_note_du_moteur_entiere_et_jamais_a_son_debut(self):
        """PROPRIÉTÉ — pour chaque note que le code écrit : la note exacte
        rend ``None`` ET la même note suivie d'un texte humain est servie,
        entière. Une note ajoutée au code sans passer ici casse."""
        from apps.crm import (
            cadence_filet, cadence_messages, cadence_placement,
            cadence_reponses, cadence_signaux, cadence_visite, file_suivi,
            leads_fusion, liste_froide, suite_choisie,
        )
        visite = cadence_signaux.LIBELLE_DEMANDE_VISITE_CLIENT
        notes = [
            cadence_filet.NOTE_RELEVE_POINT_EAU,
            cadence_filet.NOTE_FIN_DES_REVEILS,
            cadence_filet.MOTIF_SUIVI_EN_PAUSE,
            cadence_filet.DEBUT_NOTE_INFOS + 'facture, adresse.',
            'Posée automatiquement : aucune autre relance ouverte.',
            ('Posée automatiquement : aucune autre relance ouverte. '
             f'{cadence_filet.DEBUT_NOTE_INFOS_MANQUANTES}facture, adresse.'),
            'Posée automatiquement : visite technique planifiée.',
            'Posée : créneau d’appel convenu avec le client.',
            'Posée : pièce reçue du client (facture).',
            "Annulée : le dossier de subvention n'est plus « accordé ».",
            f'{visite}.', f'{visite} : samedi matin ou lundi 10 h.',
            'Suite posée par Meryem.',
            'Prise dans la liste froide.',
            cadence_reponses._texte_validite_a_renouveler(
                'DEV-2701-0007', datetime.date(2027, 1, 5),
                datetime.date(2027, 1, 9)),
            cadence_placement.PLACEMENT_NOTE_PASSEE,
            cadence_reponses.NOTE_VISITE_ABANDONNEE,
            cadence_visite.NOTE_DEVIS_APRES_VISITE,
            cadence_visite.NOTE_RETOUR_SANS_DEVIS,
            cadence_visite.NOTE_CONFIRMATION_VISITE_FAITE,
            leads_fusion.FUSION_TOUCHE_NOTE,
            'visite planifiée', 'visite retirée', 'devis envoyé',
            'reprise : déjà passée',
            *[f'Rappel convenu — {raison[1]}'
              for raison in cadence_messages.RAISONS_ATTENTE],
            *[spec['note'] for spec in cadence_reponses.REPONSES_TOUCHE.values()],
            *cadence_reponses.NOTES_DECISION_B2B.values(),
            *[f'Pièce reçue — {piece.lower()}'
              for piece in cadence_reponses.TYPES_PIECE_RECUE.values()],
        ]
        # Les phrases écrites en dur ailleurs existent toujours telles quelles.
        import inspect
        self.assertIn("'Prise dans la liste froide.'",
                      inspect.getsource(liste_froide))
        self.assertIn("f'Suite posée par {auteur}.'",
                      inspect.getsource(suite_choisie))

        def lue(note):
            return file_suivi.note_personne(RelanceEtape(
                statut=RelanceEtape.Statut.FAIT, nb_reports=0, note=note))
        for note in notes:
            with self.subTest(note=note):
                self.assertIsNone(lue(note))
                suivie = f'{note}. Il préfère samedi'
                self.assertEqual(lue(suivie),
                                 {'texte': suivie, 'report': False})

    test_le_montant_pour_qui_lit_les_ventes_absent_sinon = None
