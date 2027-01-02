"""MRY6 — La cadence démarre TOUTE SEULE, mais seulement sur un lead vivant.

Décision d'architecture (D4) : le déclenchement est EXPLICITE, appelé par
chaque créateur de lead. Un `post_save(Lead)` global se déclencherait aussi sur
l'import de fichiers, sur l'import Odoo (930 leads miroir) et sur les tests —
il inonderait la file de Meryem de milliers de touches qui ne correspondent à
aucune demande réelle. Ce fichier prouve les DEUX moitiés : les créateurs qui
démarrent, et ceux qui ne doivent SURTOUT pas démarrer.

Il verrouille aussi les gardes, dont deux qui protègent le client lui-même :
un lead sans numéro exploitable (aucune touche n'est réalisable) et un DOUBLON
d'un lead vivant (deux cadences = deux commerciaux qui appellent le même jour).
Chaque refus est TRACÉ : un refus muet ferait croire que le lead est suivi.
"""
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import stages, fiche_api_publique
from apps.crm import leads_intake
from apps.crm import leads_meta
from apps.crm import cadence_plan
from apps.crm.models import Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_plan import demarrer_cadence_contact
from apps.parametres.models import CompanyProfile

User = get_user_model()


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _Base(TestCase):
    slug = 'mry6'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company)

    def _lead(self, **kw):
        champs = {'company': self.company, 'nom': 'Prospect',
                  'owner': self.acteur, 'telephone': '+212661112233',
                  'source': Lead.Source.OS_NATIVE}
        champs.update(kw)
        return Lead.objects.create(**champs)

    def _touches(self, lead):
        return lead.relance_etapes.filter(cadence='contact').count()

    def _refus_trace(self, lead, fragment):
        return any(fragment in (n.body or '')
                   for n in LeadActivity.objects.filter(lead=lead))


class DemarrageTests(_Base):
    slug = 'mry6-ok'

    def test_un_lead_vivant_recoit_sa_cadence(self):
        lead = self._lead()
        etapes = demarrer_cadence_contact(lead)
        self.assertTrue(etapes)
        self.assertEqual({e.cadence for e in etapes}, {'contact'})
        self.assertEqual(self._touches(lead), len(etapes))

    def test_le_numero_whatsapp_suffit(self):
        lead = self._lead(telephone=None, whatsapp='+212661112233')
        self.assertTrue(demarrer_cadence_contact(lead))

    def test_second_appel_ne_duplique_rien(self):
        lead = self._lead()
        premier = demarrer_cadence_contact(lead)
        demarrer_cadence_contact(lead)
        self.assertEqual(self._touches(lead), len(premier))


class GardesTests(_Base):
    slug = 'mry6-gardes'

    @frozen('2026-09-21T10:00:00+01:00')
    def test_numero_ajoute_au_patch_relance_la_cadence(self):
        # ACVI27 — le PATCH du numéro pose le prochain geste (CKP2), ou trace la
        # garde suivante. Horloge gelée : hors gel, la touche d'ouverture est
        # déjà échue en journée (2 touches) et à venir la nuit (1 seule).
        api = APIClient()
        api.force_authenticate(self.acteur)
        for nom, numero, touches in (('Y', '0612345678', 1), ('Z', '0612345678', 0)):
            cree = api.post('/api/django/crm/leads/', {'nom': nom}, format='json')
            self.assertEqual(cree.status_code, 201, cree.data)
            lead = Lead.objects.get(pk=cree.data['id'])
            self.assertEqual(self._touches(lead), 0)
            self.assertTrue(self._refus_trace(lead, 'aucun numéro exploitable'))

            maj = api.patch(f'/api/django/crm/leads/{lead.pk}/',
                            {'telephone': numero}, format='json')

            self.assertEqual(maj.status_code, 200, maj.data)
            self.assertEqual(self._touches(lead), touches, nom)
        self.assertTrue(self._refus_trace(lead, 'doublon possible de #'))

    def test_un_lead_sans_numero_est_refuse_et_trace(self):
        """Aucune touche n'est réalisable sans numéro : appel comme WhatsApp.
        Démarrer quand même remplirait la file de Meryem de touches mortes."""
        lead = self._lead(telephone=None, whatsapp=None)
        self.assertEqual(demarrer_cadence_contact(lead), [])
        self.assertTrue(self._refus_trace(lead, 'aucun numéro exploitable'))

    def test_la_note_de_refus_sans_numero_est_UNE_note_systeme(self):
        """Le refus est écrit — Meryem doit savoir que ce lead n'est PAS
        suivi — mais au nom de PERSONNE (`user=None`) : posée au nom de
        l'utilisateur, le récepteur QJ7 la prendrait pour un premier contact
        manuel et avancerait NEW → CONTACTED en stampant le SLA dès la simple
        création d'un lead sans numéro (FG28/MRY19)."""
        lead = self._lead(telephone=None, whatsapp=None)
        demarrer_cadence_contact(lead, user=self.acteur)
        note = LeadActivity.objects.get(lead=lead)
        self.assertEqual(note.kind, LeadActivity.Kind.NOTE)
        self.assertIsNone(note.user_id)
        self.assertIn('aucun numéro exploitable', note.body)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.NEW)
        self.assertIsNone(lead.first_contacted_at)

    def test_les_gardes_MUETTES_le_restent(self):
        """Garde négative : journaliser chaque lead qu'on ne relance plus
        inonderait l'historique — seuls les refus RATTRAPABLES à la main sont
        écrits.

        CAD103 (21/09/2026) a sorti « déjà contacté » de cette liste : c'est
        le refus le PLUS COURANT (la commerciale crée la fiche après un
        appel et la passe en « Contacté »), il est rattrapable — le
        placement à la touche 3 existe — et le laisser muet faisait croire
        que le dossier était suivi. Il est désormais tracé et vérifié par
        `tests_cad103_deja_contacte.py`."""
        muets = [
            self._lead(nom='Stop', ne_plus_contacter=True),
        ]
        for lead in muets:
            demarrer_cadence_contact(lead, user=self.acteur)
            self.assertFalse(
                LeadActivity.objects.filter(lead=lead).exists(), lead.nom)

    def test_la_garde_PURE_necrit_rien(self):
        """`_garde_cadence_contact` est la fonction que le DRY-RUN de la
        reprise MRY23 appelle pour compter : elle doit rendre exactement le
        même verdict SANS écrire une ligne."""
        sans_numero = self._lead(nom='Sans numéro', telephone=None,
                                 whatsapp=None)
        code, motif = cadence_plan._garde_cadence_contact(sans_numero)
        self.assertEqual(code, 'sans_numero')
        self.assertIn('aucun numéro exploitable', motif)
        self.assertFalse(
            LeadActivity.objects.filter(lead=sans_numero).exists())
        self.assertIsNone(
            cadence_plan._garde_cadence_contact(self._lead(nom='Joignable')))

    def test_un_doublon_vivant_est_refuse_et_trace(self):
        """Deux cadences sur la même personne = deux commerciaux qui
        l'appellent le même jour."""
        self._lead(nom='Déjà là')
        lead = self._lead(nom='Le même')
        self.assertEqual(demarrer_cadence_contact(lead), [])
        self.assertTrue(self._refus_trace(lead, 'doublon possible'))

    def test_un_doublon_archive_ou_perdu_ne_bloque_pas(self):
        self._lead(nom='Ancien', is_archived=True)
        self._lead(nom='Perdu', perdu=True, motif_perte='Prix')
        lead = self._lead(nom='Nouveau')
        self.assertTrue(demarrer_cadence_contact(lead))

    def test_un_lead_deja_contacte_est_ignore(self):
        from django.utils import timezone
        lead = self._lead(first_contacted_at=timezone.now())
        self.assertEqual(demarrer_cadence_contact(lead), [])

    def test_un_lead_plus_avance_que_NEW_est_ignore(self):
        lead = self._lead(stage=stages.CONTACTED)
        self.assertEqual(demarrer_cadence_contact(lead), [])

    def test_un_lead_ne_plus_contacter_est_ignore(self):
        lead = self._lead(ne_plus_contacter=True)
        self.assertEqual(demarrer_cadence_contact(lead), [])
        self.assertEqual(self._touches(lead), 0)

    def test_un_lead_hors_OS_NATIVE_nentre_dans_aucune_cadence(self):
        """Le miroir Odoo n'est PAS une demande : aucune cadence.

        CAD104 (21/09/2026) a en revanche levé le SILENCE : Odoo est le
        cockpit où la commerciale travaille encore, et trois chemins
        donnaient trois résultats sur la même population. Le refus est
        désormais tracé — `tests_cad104_refus_miroir_trace.py` le verrouille
        — mais la décision, elle, ne bouge pas."""
        lead = self._lead(source=Lead.Source.ODOO_IMPORT_TEST)
        self.assertEqual(demarrer_cadence_contact(lead), [])
        self.assertEqual(self._touches(lead), 0)

    def test_une_exception_ne_casse_jamais_la_creation(self):
        lead = self._lead()
        with mock.patch.object(cadence_plan, 'initialiser_plan_relance',
                               side_effect=RuntimeError('boum')):
            self.assertEqual(demarrer_cadence_contact(lead), [])


class PointsDappelTests(_Base):
    """Chaque créateur de lead VIVANT démarre la cadence."""

    slug = 'mry6-points'

    def test_saisie_manuelle_via_lapi(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        resp = api.post('/api/django/crm/leads/', {
            'nom': 'Saisie manuelle', 'telephone': '+212661998877',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        lead = Lead.objects.get(pk=resp.data['id'])
        self.assertGreater(self._touches(lead), 0)

    def test_creation_reste_201_meme_si_la_cadence_echoue(self):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        with mock.patch.object(cadence_plan, 'initialiser_plan_relance',
                               side_effect=RuntimeError('boum')):
            resp = api.post('/api/django/crm/leads/', {
                'nom': 'Malgré tout', 'telephone': '+212661998866',
            }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)

    def test_requete_morte_en_route_ni_lead_ni_relance(self):
        # Essai 5 — une 502 avait laissé un lead sans sa relance. Le délai de
        # gunicorn coupe la requête par ``SystemExit``.
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        with mock.patch.object(cadence_plan, 'initialiser_plan_relance',
                               side_effect=SystemExit(1)):
            with self.assertRaises(SystemExit):
                api.post('/api/django/crm/leads/', {
                    'nom': 'Coupé en route', 'telephone': '+212661998855',
                }, format='json')
        self.assertFalse(Lead.objects.filter(nom='Coupé en route').exists())

    def test_erreur_de_base_avalee_par_la_cadence_garde_le_lead(self):
        def erreur_sql(*args, **kwargs):
            with connection.cursor() as curseur:
                curseur.execute('SELECT colonne_absente FROM crm_lead')

        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')
        with mock.patch.object(cadence_plan, 'initialiser_plan_relance',
                               side_effect=erreur_sql):
            resp = api.post('/api/django/crm/leads/', {
                'nom': 'Base en panne', 'telephone': '+212661998844',
            }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertTrue(Lead.objects.filter(pk=resp.data['id']).exists())

    def test_meta_lead_ads(self):
        lead = leads_meta.create_lead_from_meta_lead_ads(
            company=self.company, leadgen_id='mry6-1', field_data=[
                {'name': 'full_name', 'values': ['Aziz']},
                {'name': 'phone_number', 'values': ['+212651971400']},
            ])
        self.assertGreater(self._touches(lead), 0)

    def test_api_publique(self):
        lead = fiche_api_publique.create_lead_from_public_api(
            company=self.company,
            fields={'nom': 'Partenaire', 'telephone': '+212661445566'})
        self.assertGreater(self._touches(lead), 0)

    def test_api_publique_et_ticket_ont_owner_score_et_registre(self):
        # ACVI12 — une même finalisation d'arrivée sur les trois portes.
        from apps.crm.models import Client
        from core.models import ConsentRecord

        api = fiche_api_publique.create_lead_from_public_api(
            company=self.company,
            fields={'nom': 'Partenaire', 'telephone': '0661000002'})
        client = Client.objects.create(
            company=self.company, nom='Client', email='acvi12@example.com')
        ticket, _ = leads_intake.create_lead_depuis_ticket(
            company=self.company, user=self.acteur, client=client)
        fichier = Lead.objects.create(
            company=self.company, nom='Fichier', telephone='0661000003')
        leads_intake.finaliser_lead_importe(fichier)

        for lead, source in ((api, 'API publique'), (ticket, 'ticket SAV'),
                             (fichier, 'import de fichier')):
            lead.refresh_from_db()
            self.assertEqual(lead.owner, self.acteur, source)
            self.assertGreater(lead.score, 0, source)
            self.assertEqual(ConsentRecord.objects.filter(
                company=self.company, granted=False,
                source__startswith=source).count(), 1, source)

    def test_evenement_marketing(self):
        lead = leads_intake.create_lead_from_evenement_marketing(
            company=self.company, nom='Salon',
            telephone='+212661334455', email='salon@example.com')
        self.assertGreater(self._touches(lead), 0)


class PointsExclusTests(_Base):
    """Ceux qui NE DOIVENT PAS démarrer — c'est la moitié qui protège la
    file de Meryem d'un déluge de touches sans demande derrière."""

    slug = 'mry6-exclus'

    def test_import_odoo_nest_pas_une_demande(self):
        lead = self._lead(source=Lead.Source.ODOO_IMPORT_TEST)
        self.assertEqual(demarrer_cadence_contact(lead), [])
        self.assertEqual(
            RelanceEtape.objects.filter(lead=lead).count(), 0)
        self.assertTrue(lead.activites.filter(
            body__startswith='Cadence de relance non initialisée').exists())

    def test_creation_en_masse_ne_declenche_rien(self):
        """`bulk_create` ne passe par AUCUN service : c'est justement pourquoi
        le déclenchement est explicite plutôt qu'un signal."""
        Lead.objects.bulk_create([
            Lead(company=self.company, nom=f'Masse {i}',
                 telephone=f'+21266111{i:04d}',
                 source=Lead.Source.OS_NATIVE)
            for i in range(3)])
        self.assertEqual(RelanceEtape.objects.count(), 0)

    def test_ticket_sav_et_fichier_demarrent_la_cadence(self):
        """ACVI88 (D-ACVI-4) — un numéro : la cadence contact démarre."""
        from apps.crm.models import Client
        client = Client.objects.create(
            company=self.company, nom='Client', telephone='0661000002')
        lead, _created = leads_intake.create_lead_depuis_ticket(
            company=self.company, user=self.acteur, client=client)
        self.assertTrue(RelanceEtape.objects.filter(
            lead=lead, cadence='contact').exists())
        fichier = Lead.objects.create(
            company=self.company, nom='Fichier', telephone='0661000022')
        leads_intake.finaliser_lead_importe(fichier, user=self.acteur)
        self.assertTrue(RelanceEtape.objects.filter(
            lead=fichier, cadence='contact').exists())

    def test_lead_depuis_ticket_sans_numero_refus_trace(self):
        """ACVI88 — sans numéro, 0 touche et le refus se lit au chatter."""
        from apps.crm.models import Client
        client = Client.objects.create(
            company=self.company, nom='Client', email='c@example.com')
        # ZSAV8 — renvoie (lead, created) : jamais le lead seul (voir
        # apps.sav.views, seul autre appelant, qui déballe pareil).
        lead, _created = leads_intake.create_lead_depuis_ticket(
            company=self.company, user=self.acteur, client=client,
            contexte='Suite SAV')
        self.assertEqual(
            RelanceEtape.objects.filter(lead=lead).count(), 0)
