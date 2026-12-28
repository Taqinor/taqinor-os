"""CAD164 — [TRANCHÉ 21/09/2026] le client est locataire : demander le
propriétaire, sinon « Perdu — Locataire ».

Done : répondre « locataire » PROPOSE la création de la fiche du propriétaire,
liée ; le refus de communiquer le propriétaire clôt avec le motif
« Locataire ». Aucune valeur d'énumération neuve. Contrat partagé :
``apps/crm/contract_samples/lead_locataire.json``.
"""
import datetime
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from testkit.time import frozen

from apps.crm import horaires, stages, cadence_messages
from apps.crm import cadence_reponses
from apps.crm.leads_intake import (
    create_lead_from_evenement_marketing, create_lead_from_livechat)
from apps.crm.models import Lead, LeadActivity, MotifPerte, RelanceEtape
from apps.visites import services as visites_services
from apps.parametres.models import CompanyProfile

User = get_user_model()

CONTRAT = json.loads(
    (Path(__file__).resolve().parent / 'contract_samples'
     / 'lead_locataire.json').read_text(encoding='utf-8'))

GEL_PARITE = datetime.datetime(2026, 9, 23, 10, 0, tzinfo=horaires.CASABLANCA)
VISITE_PARITE = datetime.date(2026, 9, 28)
#: (écrite par l'acteur, kind, champ, ancienne, nouvelle, corps) — figé sur le
#: code d'avant la réunion.
ACTIVITES_PARITE = [
    (True, 'modification', 'perdu', 'Non', 'Oui', ''),
    (True, 'modification', 'motif_perte', '—', 'Locataire', ''),
    (False, 'note', '', '', '',
     'Cadence toutes cadences arrêtée (2 touche(s)) : Locataire.'),
    (True, 'modification', 'visite_prevue_le', '2026-09-28', '—', ''),
    (False, 'note', '', '', '',
     'Rendez-vous de visite du 28/09/2026 annulé (le technicien est prévenu) : '
     'dossier perdu (Locataire).'),
]
#: (ordre, libellé, note, sans auteur) des étapes annulées.
ETAPES_PARITE = [
    (1, 'Appel 1', 'visite planifiée', True),
    (2, 'Appel 2', 'visite planifiée', True),
    (90, 'Confirmer la visite (veille)', 'Locataire', True),
    (91, 'Débrief visite — rappeler le client', 'Locataire', True),
]


class LocatairePurTests(SimpleTestCase):

    def test_la_proposition_a_la_forme_du_contrat(self):
        oui = cadence_reponses.proposition_locataire(
            Lead(nom='x', ownership=Lead.Ownership.LOCATAIRE))
        non = cadence_reponses.proposition_locataire(
            Lead(nom='x', ownership=Lead.Ownership.PROPRIETAIRE))
        self.assertEqual(oui, CONTRAT['exemple'])
        self.assertEqual(non, CONTRAT['exemple_pas_locataire'])

    def test_aucune_valeur_d_enumeration_neuve(self):
        self.assertIn(cadence_reponses.MOTIF_PERTE_LOCATAIRE, ('Locataire',))
        self.assertIn(Lead.Canal.REFERENCE, Lead.Canal.values)
        self.assertIn(Lead.Ownership.LOCATAIRE, Lead.Ownership.values)

    def test_un_proprietaire_sans_numero_est_refuse_en_nommant_le_champ(self):
        self.assertEqual(
            cadence_reponses.refus_proprietaire({'nom': 'Tazi', 'telephone': ''}),
            CONTRAT['exemple_erreur_proprietaire']['proprietaire'])
        self.assertIsNone(cadence_reponses.refus_proprietaire(
            CONTRAT['corps_proprietaire']['proprietaire']))


class LocataireApiTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(nom='CAD164 Solaire',
                                              slug='cad164-solaire')
        CompanyProfile.objects.get_or_create(company=self.company)
        MotifPerte.objects.create(company=self.company, nom='Locataire')
        self.acteur = User.objects.create_user(
            username='cad164-resp', password='x', role_legacy='responsable',
            company=self.company)
        self.locataire = Lead.objects.create(
            company=self.company, nom='Idrissi', prenom='Salma',
            stage=stages.CONTACTED, owner=self.acteur,
            telephone='+212661000164', ville='Casablanca',
            type_installation=Lead.TypeInstallation.RESIDENTIEL)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _url(self):
        return f'/api/django/crm/leads/{self.locataire.pk}/locataire/'

    def test_repondre_locataire_propose_la_fiche_du_proprietaire(self):
        resp = self.api.patch(f'/api/django/crm/leads/{self.locataire.pk}/',
                              {'ownership': 'locataire'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        propose = self.api.get(self._url())
        self.assertEqual(propose.status_code, 200, propose.data)
        self.assertEqual(propose.data, CONTRAT['exemple'])

    def test_la_fiche_du_proprietaire_est_creee_et_liee(self):
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        attendu = CONTRAT['exemple_proprietaire_cree']
        self.assertEqual(set(resp.data), set(attendu))
        self.assertEqual(resp.data['issue'], attendu['issue'])
        self.assertEqual(set(resp.data['locataire']),
                         set(attendu['locataire']))
        proprietaire = Lead.objects.get(pk=resp.data['lead_proprietaire']['id'])
        donnees = CONTRAT['corps_proprietaire']['proprietaire']
        self.assertEqual(proprietaire.company, self.company)
        self.assertEqual(proprietaire.nom, donnees['nom'])
        self.assertEqual(proprietaire.canal, Lead.Canal.REFERENCE)
        self.assertEqual(proprietaire.ownership, Lead.Ownership.PROPRIETAIRE)
        self.assertEqual(proprietaire.owner, self.acteur)
        self.assertEqual(proprietaire.ville, 'Casablanca')
        # Le lien : une note de chaque côté, jamais une fusion.
        self.assertTrue(proprietaire.activites.filter(
            body__startswith=cadence_messages.PREFIXE_LIEN_LOCATAIRE).exists())
        self.assertTrue(self.locataire.activites.filter(
            body__contains=f'#{proprietaire.pk}').exists())
        # Le locataire reste le prescripteur — son PRÉNOM, lu sur le lien.
        self.assertEqual(cadence_messages._nom_prescripteur(proprietaire), 'Salma')
        self.locataire.refresh_from_db()
        self.assertEqual(self.locataire.ownership, Lead.Ownership.LOCATAIRE)
        self.assertFalse(self.locataire.perdu)

    def test_locataire_anonymise_phrase_omise(self):
        """ASOC63 (C-ASOC-062) — un locataire effacé n'est plus rendu comme
        prescripteur (jamais « Anonymisé nous a parlé de vous »)."""
        from apps.crm.dsr_provider import anonymiser_lead
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        proprietaire = Lead.objects.get(pk=resp.data['lead_proprietaire']['id'])
        anonymiser_lead(self.company, self.locataire, motif='test ASOC63')
        self.assertEqual(cadence_messages._nom_prescripteur(proprietaire), '')

    def test_un_proprietaire_deja_connu_est_relie_jamais_duplique(self):
        deja = Lead.objects.create(
            company=self.company, nom='Tazi',
            telephone=CONTRAT['corps_proprietaire']['proprietaire']['telephone'])
        avant = Lead.objects.filter(company=self.company).count()
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['issue'], 'proprietaire_relie')
        self.assertEqual(resp.data['lead_proprietaire']['id'], deja.pk)
        self.assertEqual(Lead.objects.filter(company=self.company).count(),
                         avant)

    def _numero_proprietaire(self):
        return CONTRAT['corps_proprietaire']['proprietaire']['telephone']

    def test_doublon_archive_donne_une_fiche_neuve(self):
        """ACVI13 (D-ACVI-5) — mutant : garder les archivés ⇒ A rendu, 0 touche."""
        a = Lead.objects.create(company=self.company, nom='A', is_archived=True,
                                telephone=self._numero_proprietaire())
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        neuf = Lead.objects.get(pk=resp.data['lead_proprietaire']['id'])
        self.assertNotEqual(neuf.pk, a.pk)
        self.assertTrue(RelanceEtape.objects.filter(
            lead=neuf, cadence='contact',
            statut=RelanceEtape.Statut.A_FAIRE).exists())
        a.refresh_from_db()
        self.assertTrue(a.is_archived)
        self.assertFalse(a.activites.filter(body__startswith=cadence_messages.PREFIXE_LIEN_LOCATAIRE).exists())

    def test_doublon_perdu_donne_une_fiche_neuve(self):
        a = Lead.objects.create(company=self.company, nom='A', perdu=True,
                                telephone=self._numero_proprietaire())
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertNotEqual(resp.data['lead_proprietaire']['id'], a.pk)

    def test_doublon_oppose_la_fiche_neuve_nait_opposee(self):
        a = Lead.objects.create(
            company=self.company, nom='A', ne_plus_contacter=True,
            telephone=self._numero_proprietaire())
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        neuf = Lead.objects.get(pk=resp.data['lead_proprietaire']['id'])
        self.assertNotEqual(neuf.pk, a.pk)
        self.assertTrue(neuf.ne_plus_contacter)
        self.assertFalse(RelanceEtape.objects.filter(
            lead=neuf, statut=RelanceEtape.Statut.A_FAIRE).exists())

    def test_doublon_au_froid_est_rouvert(self):
        a = Lead.objects.create(
            company=self.company, nom='A', stage=stages.COLD, owner=self.acteur,
            telephone=self._numero_proprietaire())
        avant = Lead.objects.filter(company=self.company).count()
        resp = self.api.post(self._url(), CONTRAT['corps_proprietaire'],
                             format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['lead_proprietaire']['id'], a.pk)
        self.assertEqual(Lead.objects.filter(company=self.company).count(), avant)
        a.refresh_from_db()
        self.assertEqual(a.stage, stages.CONTACTED)

    def test_livechat_n_absorbe_que_dans_un_doublon_vivant(self):
        numero = '+212661000165'
        archive = Lead.objects.create(company=self.company, nom='Arch',
                                      telephone=numero, is_archived=True)
        neuf = create_lead_from_livechat(
            company=self.company, nom='Chat', telephone=numero)
        self.assertNotEqual(neuf.pk, archive.pk)
        self.assertEqual(create_lead_from_livechat(
            company=self.company, nom='Chat', telephone=numero).pk, neuf.pk)

    def test_livechat_rouvre_un_froid(self):
        numero = '+212661000166'
        froid = Lead.objects.create(company=self.company, nom='Froid',
                                    telephone=numero, stage=stages.COLD,
                                    owner=self.acteur)
        self.assertEqual(create_lead_from_livechat(
            company=self.company, nom='Chat', telephone=numero).pk, froid.pk)
        froid.refresh_from_db()
        self.assertEqual(froid.stage, stages.CONTACTED)

    def test_evenement_jumeau_du_livechat(self):
        numero = '+212661000167'
        perdu = Lead.objects.create(company=self.company, nom='Perdu',
                                    telephone=numero, perdu=True)
        neuf = create_lead_from_evenement_marketing(
            company=self.company, nom='Salon', telephone=numero)
        self.assertNotEqual(neuf.pk, perdu.pk)

    def test_proprietaire_inconnu_clot_perdu_locataire(self):
        maintenant = timezone.now().astimezone(horaires.CASABLANCA)
        touche = RelanceEtape.objects.create(
            company=self.company, lead=self.locataire, cadence='contact',
            ordre=2, canal=RelanceEtape.Canal.APPEL, libelle='Appel 2',
            due_at=maintenant, due_date=maintenant.date())
        resp = self.api.post(self._url(),
                             CONTRAT['corps_proprietaire_inconnu'],
                             format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data, {
            **CONTRAT['exemple_perdu_locataire'],
            'locataire': {**CONTRAT['exemple_perdu_locataire']['locataire'],
                          'id': self.locataire.pk}})
        self.locataire.refresh_from_db()
        self.assertTrue(self.locataire.perdu)
        self.assertEqual(self.locataire.motif_perte, 'Locataire')
        touche.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.ANNULEE)

    def test_un_corps_vide_est_refuse_en_nommant_le_champ(self):
        resp = self.api.post(self._url(), {}, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('proprietaire', resp.data)

    def test_un_proprietaire_sans_numero_ne_cree_rien(self):
        avant = Lead.objects.filter(company=self.company).count()
        resp = self.api.post(
            self._url(), {'proprietaire': {'nom': 'Tazi', 'telephone': ''}},
            format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.data, CONTRAT['exemple_erreur_proprietaire'])
        self.assertEqual(Lead.objects.filter(company=self.company).count(),
                         avant)
        self.assertFalse(LeadActivity.objects.filter(
            body__startswith=cadence_messages.PREFIXE_LIEN_LOCATAIRE).exists())

    def test_fuzz_1176_coordonnees_trop_longues_400_nomme(self):
        """api-fuzz PR #1176 — un prénom de 256 caractères (colonne 255)
        faisait lever Postgres (DataError, 500) : 400 nommant le champ."""
        avant = Lead.objects.filter(company=self.company).count()
        resp = self.api.post(self._url(), {'proprietaire': {
            'nom': '0', 'prenom': '0' * 256, 'telephone': '3'}}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('prenom', resp.data['proprietaire'])
        resp = self.api.post(self._url(), {'proprietaire': {
            'nom': 'Tazi', 'telephone': '06' * 26}}, format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('telephone', resp.data['proprietaire'])
        self.assertEqual(Lead.objects.filter(company=self.company).count(), avant)

    def test_fuzz_1176_numero_de_plus_de_20_chiffres_jamais_500(self):
        """api-fuzz PR #1176 — un téléphone CONFORME (49 caractères ≤ 50
        publiés) mais de 48 chiffres utiles débordait ``phone_normalise``
        (varchar 20) dans ``Lead.save`` : DataError, 500. La clé de dédup
        est tronquée comme la colonne (comme ``whatsapp_normalise``)."""
        telephone = '03' + '0' * 47
        resp = self.api.post(self._url(), {
            'proprietaire': {'nom': '0', 'prenom': '', 'telephone': telephone,
                             'whatsapp': ''},
            'proprietaire_inconnu': False}, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        proprietaire = Lead.objects.get(pk=resp.data['lead_proprietaire']['id'])
        self.assertEqual(proprietaire.telephone, telephone)
        self.assertEqual(len(proprietaire.phone_normalise), 20)


class PariteCloreEnPerduTests(TestCase):
    """L5S-035 — « Perdu — Locataire » et ``marquer_lead_perdu`` laissent les
    mêmes activités et les mêmes étapes annulées."""

    def setUp(self):
        gel = frozen(GEL_PARITE)
        gel.start()
        self.addCleanup(gel.stop)
        self.company = Company.objects.create(
            nom='CAD164 parité', slug='cad164-parite')
        CompanyProfile.objects.get_or_create(company=self.company)
        MotifPerte.objects.create(company=self.company, nom='Locataire')
        self.acteur = User.objects.create_user(
            username='cad164-parite', password='x',
            role_legacy='responsable', company=self.company)

    def _fiche(self, numero):
        lead = Lead.objects.create(
            company=self.company, nom=f'Essai suivi {numero}',
            stage=stages.CONTACTED, owner=self.acteur,
            telephone=f'+21260000016{numero}',
            ownership=Lead.Ownership.LOCATAIRE)
        for ordre in (1, 2):
            RelanceEtape.objects.create(
                company=self.company, lead=lead, cadence='contact',
                ordre=ordre, canal=RelanceEtape.Canal.APPEL,
                libelle=f'Appel {ordre}', due_at=GEL_PARITE,
                due_date=GEL_PARITE.date())
        _visite, erreurs = visites_services.planifier_visite(
            lead, self.acteur, VISITE_PARITE, commercial=self.acteur)
        self.assertEqual(erreurs, {})
        lead.refresh_from_db()
        return lead

    def _trace(self, lead, geste):
        deja = list(lead.activites.values_list('pk', flat=True))
        self.assertTrue(geste(lead))
        activites = [
            (a.user_id == self.acteur.pk, a.kind, a.field or '',
             a.old_value or '', a.new_value or '', a.body or '')
            for a in lead.activites.exclude(pk__in=deja).order_by('pk')]
        etapes = sorted(
            (e.ordre, e.libelle, e.note, e.traite_par_id is None)
            for e in lead.relance_etapes.filter(
                statut=RelanceEtape.Statut.ANNULEE))
        lead.refresh_from_db()
        return activites, etapes, (lead.perdu, lead.motif_perte)

    def test_les_deux_chemins_laissent_les_memes_traces(self):
        locataire = self._trace(
            self._fiche(1),
            lambda lead: cadence_reponses.clore_locataire_sans_proprietaire(
                lead, self.acteur))
        perdu = self._trace(
            self._fiche(2),
            lambda lead: cadence_reponses.marquer_lead_perdu(
                lead, self.acteur, 'Locataire'))
        self.assertEqual(locataire, perdu)
        activites, etapes, fiche = locataire
        self.assertEqual(fiche, (True, 'Locataire'))
        self.assertEqual(activites, ACTIVITES_PARITE)
        self.assertEqual(etapes, ETAPES_PARITE)
