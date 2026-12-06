"""VTA16 — recherche lead MINIMALE servie par l'app Visites.

Ce que le test prouve :

* **la porte est sur l'ENDPOINT** — sans ``visites_valider``, un commercial
  terrain (rôle VTA4) reçoit 403 : un écran qui cacherait le champ ne
  protégerait rien, et sans cette garde n'importe quel terrain énumérerait le
  fichier leads au moteur de recherche ;
* **la portée société est SERVEUR** — le lead d'un autre locataire n'est jamais
  renvoyé, même en tapant son nom exact ;
* **la forme est EXACTEMENT celle du contrat** — ``{id, nom, ville,
  telephone}`` et rien d'autre : ni email, ni étape de pipeline, ni montant ;
* **une recherche vide ne renvoie RIEN** — on n'énumère pas l'annuaire quand
  l'utilisateur n'a pas tapé.
"""
import datetime
import json
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm import stages
from apps.crm.models import Client, Lead
from apps.notifications.models import WorkingHoursConfig
from apps.roles.models import Role
from apps.ventes.models import Devis
from apps.visites import selectors_delais
from apps.visites.models import VisiteTerrain
from authentication.models import Company

User = get_user_model()

URL = '/api/django/visites/leads-recherche/'
TERRAIN = ['visites_voir', 'visites_creer', 'visites_modifier']
BUREAU = TERRAIN + ['visites_valider']

CONTRAT = (Path(__file__).resolve().parents[1]
           / 'contract_samples' / 'leads_recherche.json')


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class LeadsRechercheTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='VTA16 Solaire',
                                             slug='vta16-a')
        cls.autre = Company.objects.create(nom='VTA16 Concurrent',
                                           slug='vta16-b')
        cls.terrain = cls._user(cls.company, 'vta16-terrain', TERRAIN)
        cls.bureau = cls._user(cls.company, 'vta16-bureau', BUREAU)
        cls.lead = Lead.objects.create(
            company=cls.company, nom='Bennani', prenom='Karim',
            ville='Bouskoura', telephone='0600112233',
            email='bennani@example.ma')
        cls.lead_autre = Lead.objects.create(
            company=cls.autre, nom='Bennani', ville='Rabat',
            telephone='0611223344')

    @staticmethod
    def _user(company, username, permissions):
        role = Role.objects.create(company=company, nom=f'role-{username}',
                                   permissions=list(permissions))
        return User.objects.create_user(
            username=username, password='x', company=company,
            role_legacy='normal', role=role)

    # ── La porte ────────────────────────────────────────────────────────────
    def test_sans_visites_valider_est_refuse(self):
        resp = auth(self.terrain).get(URL, {'q': 'Ben'})
        self.assertEqual(resp.status_code, 403)

    def test_anonyme_refuse(self):
        resp = APIClient().get(URL, {'q': 'Ben'})
        self.assertIn(resp.status_code, (401, 403))

    # ── La portée société ───────────────────────────────────────────────────
    def test_ne_renvoie_jamais_le_lead_d_une_autre_societe(self):
        resp = auth(self.bureau).get(URL, {'q': 'Bennani'})
        self.assertEqual(resp.status_code, 200)
        ids = [ligne['id'] for ligne in resp.data['results']]
        self.assertEqual(ids, [self.lead.id])
        self.assertNotIn(self.lead_autre.id, ids)

    # ── La forme ────────────────────────────────────────────────────────────
    def test_champs_exacts_du_contrat_et_rien_d_autre(self):
        resp = auth(self.bureau).get(URL, {'q': 'Ben'})
        ligne = resp.data['results'][0]
        self.assertEqual(set(ligne), {'id', 'nom', 'ville', 'telephone'})
        self.assertEqual(ligne['nom'], 'Bennani')
        self.assertEqual(ligne['ville'], 'Bouskoura')
        self.assertEqual(ligne['telephone'], '0600112233')

    def test_la_forme_servie_est_celle_du_contrat_committe(self):
        attendu = json.loads(CONTRAT.read_text(encoding='utf-8'))
        exemple = attendu['exemple']['results'][0]
        resp = auth(self.bureau).get(URL, {'q': 'Ben'})
        self.assertEqual(set(resp.data), set(attendu['exemple']))
        self.assertEqual(set(resp.data['results'][0]), set(exemple))

    def test_recherche_par_telephone(self):
        resp = auth(self.bureau).get(URL, {'q': '0011'})
        self.assertEqual([ligne['id'] for ligne in resp.data['results']],
                         [self.lead.id])

    def test_recherche_par_prenom_et_par_ville(self):
        """Correction T2 — l'aide dit « nom, ville, téléphone » : le prénom
        (« Leila ») et la ville (« Casablanca ») trouvaient 0 résultat."""
        leila = Lead.objects.create(company=self.company, nom='Alaoui',
                                    prenom='Leila', ville='Casablanca')
        Lead.objects.create(company=self.autre, nom='Etranger',
                            prenom='Leila', ville='Casablanca')
        for terme in ('Leila', 'casablanca'):
            resp = auth(self.bureau).get(URL, {'q': terme})
            self.assertEqual(resp.status_code, 200, resp.content)
            self.assertEqual([ligne['id'] for ligne in resp.data['results']],
                             [leila.id], terme)

    def test_terme_vide_ne_renvoie_rien(self):
        for terme in ('', '   '):
            resp = auth(self.bureau).get(URL, {'q': terme})
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.data['results'], [])

    def test_limite_plafonnee(self):
        for i in range(12):
            Lead.objects.create(company=self.company, nom=f'Zahra {i}')
        resp = auth(self.bureau).get(URL, {'q': 'Zahra'})
        self.assertEqual(len(resp.data['results']), 10)
        resp = auth(self.bureau).get(URL, {'q': 'Zahra', 'limit': 3})
        self.assertEqual(len(resp.data['results']), 3)

    def test_limite_non_entiere_refusee_en_400(self):
        # ENF11 — ``limit=null`` était accepté en silence (200).
        for brut in ('null', 'abc', '2.5', '5_0', '+5', ' 5', '٥'):
            resp = auth(self.bureau).get(URL, {'q': 'Zahra', 'limit': brut})
            self.assertEqual(resp.status_code, 400, (brut, resp.data))
            self.assertIn('limit', resp.data)

    def test_lead_supprime_est_hors_resultat(self):
        supprime = Lead.objects.create(company=self.company, nom='Ben Corbeille')
        supprime.soft_delete(self.bureau)
        ids = [ligne['id'] for ligne in
               auth(self.bureau).get(URL, {'q': 'Ben'}).data['results']]
        self.assertNotIn(supprime.id, ids)

    def test_nocturne_2410_nul_refuse_limite_vide_acceptee(self):
        # api-fuzz-full 24/10 : un caractère nul dans ``q`` (Postgres : 500) ->
        # 400 nommé ; ``limit=`` vide = défaut (le schéma le publie).
        resp = auth(self.bureau).get(URL, {'q': 'Ben' + chr(0)})
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('q', resp.data)
        resp = auth(self.bureau).get(URL, {'q': 'Ben', 'limit': ''})
        self.assertEqual(resp.status_code, 200, resp.content)


# ── AVIS300 — tableau de bord des délais ──────────────────────────────────────
URL_DELAIS = '/api/django/visites/visites/delais/'
CONTRAT_DELAIS = (Path(__file__).resolve().parents[1]
                  / 'contract_samples' / 'delais.json')


def _il_y_a(jours):
    return timezone.now() - datetime.timedelta(days=jours)


class DelaisVisitesTests(TestCase):
    """Délais lead → visite → validation → devis, et dossiers en retard."""

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='AVIS300 Solaire', slug='avis44-a')
        cls.autre = Company.objects.create(nom='AVIS300 Autre', slug='avis44-b')
        cls.terrain = LeadsRechercheTests._user(cls.company, 'a44-terrain', TERRAIN)
        cls.bureau = LeadsRechercheTests._user(cls.company, 'a44-bureau', BUREAU)
        cls.bureau_autre = LeadsRechercheTests._user(cls.autre, 'a44-autre', BUREAU)

    def _lead(self, nom, age, company=None):
        lead = Lead.objects.create(company=company or self.company, nom=nom,
                                   owner=self.bureau)
        Lead.objects.filter(pk=lead.pk).update(date_creation=_il_y_a(age))
        return lead

    def _visite(self, lead, *, cree, statut, realisee=None, validee=None,
                company=None):
        v = VisiteTerrain.objects.create(
            company=company or self.company, lead=lead, statut=statut,
            commercial=self.terrain, date_realisee=realisee, validee_le=validee)
        VisiteTerrain.objects.filter(pk=v.pk).update(created_at=cree)
        return v

    def _get(self, user=None, **params):
        return auth(user or self.bureau).get(URL_DELAIS, params)

    def _devis_envoye(self, lead, reference, envoye_le):
        # ``ventes.Devis.client`` est obligatoire : un client de la société,
        # comme les autres tests visites (test_visite_compte_rendu_calque).
        client = Client.objects.create(company=self.company, nom=lead.nom)
        return Devis.objects.create(
            company=self.company, reference=reference, client=client,
            lead=lead, statut=Devis.Statut.ENVOYE, date_envoi=envoye_le)

    def test_sans_visites_valider_est_refuse(self):
        self.assertEqual(self._get(self.terrain).status_code, 403)

    def test_anonyme_refuse(self):
        self.assertIn(APIClient().get(URL_DELAIS).status_code, (401, 403))

    def test_periode_invalide_est_un_400_nomme(self):
        for brut in ('abc', '0', '-3', '366', '2.5'):
            resp = self._get(jours=brut)
            self.assertEqual(resp.status_code, 400, (brut, resp.content))
            self.assertIn('jours', resp.data)

    def test_mediane_et_p80_par_etape_technicien_et_commercial(self):
        lead = self._lead('Delais A', 10)
        v = self._visite(lead, cree=_il_y_a(8), statut='validee',
                         realisee=_il_y_a(5), validee=_il_y_a(4))
        self._devis_envoye(lead, 'DEV-A44-1', _il_y_a(2))
        resp = self._get()
        self.assertEqual(resp.status_code, 200, resp.content)
        par_cle = {e['cle']: e for e in resp.data['etapes']}
        self.assertEqual(
            [par_cle[k]['mediane'] for k in (
                'lead_visite_planifiee', 'planifiee_realisee',
                'realisee_validee', 'validee_devis')], [2.0, 3.0, 1.0, 2.0])
        self.assertEqual(par_cle['validee_devis']['p80'], 2.0)
        self.assertEqual(par_cle['validee_devis']['n'], 1)
        self.assertEqual(resp.data['par_technicien'][0]['id'], v.commercial_id)
        self.assertEqual(resp.data['par_commercial'][0]['id'], self.bureau.id)
        self.assertEqual(resp.data['par_commercial'][0]['etapes'][0]['mediane'], 2.0)

    def test_devis_envoye_avant_la_validation_ne_compte_pas(self):
        lead = self._lead('Delais B', 10)
        self._visite(lead, cree=_il_y_a(8), statut='validee',
                     realisee=_il_y_a(5), validee=_il_y_a(4))
        self._devis_envoye(lead, 'DEV-A44-2', _il_y_a(7))
        par_cle = {e['cle']: e for e in self._get().data['etapes']}
        self.assertEqual(par_cle['validee_devis']['n'], 0)
        self.assertIsNone(par_cle['validee_devis']['mediane'])

    def test_les_trois_sortes_de_retard_et_les_liens(self):
        lead1 = self._lead('Retard terminee', 30)
        v1 = self._visite(lead1, cree=_il_y_a(25), statut='terminee',
                          realisee=_il_y_a(20))
        lead2 = self._lead('Retard sans devis', 30)
        v2 = self._visite(lead2, cree=_il_y_a(25), statut='validee',
                          realisee=_il_y_a(20), validee=_il_y_a(15))
        lead3 = self._lead('Retard sans visite', 20)
        recent = self._lead('Pas en retard', 0)
        self._visite(recent, cree=_il_y_a(0), statut='terminee',
                     realisee=_il_y_a(0))
        resp = self._get()
        lignes = {(r['type'], r['lead_id']): r for r in resp.data['en_retard']}
        self.assertEqual(set(lignes), {
            ('visite_non_validee', lead1.id), ('validee_sans_devis', lead2.id),
            ('lead_sans_visite', lead3.id)})
        self.assertEqual(lignes[('visite_non_validee', lead1.id)]['url'],
                         f'/visites/{v1.id}')
        self.assertEqual(lignes[('validee_sans_devis', lead2.id)]['visite_id'], v2.id)
        self.assertEqual(lignes[('lead_sans_visite', lead3.id)]['url'],
                         f'/crm/leads/{lead3.id}')
        self.assertEqual(resp.data['en_retard_total'], 3)

    def test_isolation_societe(self):
        lead = self._lead('Etranger', 30, company=self.autre)
        self._visite(lead, cree=_il_y_a(25), statut='terminee',
                     realisee=_il_y_a(20), company=self.autre)
        resp = self._get()
        self.assertEqual(resp.data['en_retard'], [])
        self.assertEqual(resp.data['leads'], 0)
        chez_eux = self._get(self.bureau_autre)
        self.assertEqual(chez_eux.data['en_retard_total'], 1)

    def test_forme_du_contrat_et_aucun_prix(self):
        lead = self._lead('Forme', 20)
        self._visite(lead, cree=_il_y_a(15), statut='terminee',
                     realisee=_il_y_a(10))
        attendu = json.loads(CONTRAT_DELAIS.read_text(encoding='utf-8'))['exemple']
        resp = self._get()
        self.assertEqual(set(resp.data), set(attendu))
        self.assertEqual(set(resp.data['etapes'][0]), set(attendu['etapes'][0]))
        self.assertEqual(set(resp.data['par_technicien'][0]),
                         set(attendu['par_technicien'][0]))
        self.assertEqual(set(resp.data['en_retard'][0]),
                         set(attendu['en_retard'][0]))
        self.assertNotIn('prix', json.dumps(resp.data).lower())

    # ── Corrections T2 (L5 visites) ───────────────────────────────────────────
    def _signer(self, lead):
        Lead.objects.filter(pk=lead.pk).update(stage=stages.SIGNED)

    def test_lead_signe_compte_dans_les_medianes_pas_dans_les_retards(self):
        signe = self._lead('Signe mesure', 10)
        self._visite(signe, cree=_il_y_a(8), statut='validee',
                     realisee=_il_y_a(5), validee=_il_y_a(4))
        self._devis_envoye(signe, 'DEV-T2-S3', _il_y_a(2))
        self._signer(signe)
        signe_sans_visite = self._lead('Signe sans visite', 20)
        self._signer(signe_sans_visite)
        resp = self._get()
        self.assertEqual(resp.data['leads'], 2)
        par_cle = {e['cle']: e for e in resp.data['etapes']}
        self.assertEqual(par_cle['validee_devis']['n'], 1)
        self.assertEqual(par_cle['lead_visite_planifiee']['mediane'], 2.0)
        self.assertNotIn(signe_sans_visite.id,
                         [r['lead_id'] for r in resp.data['en_retard']])

    def test_validee_sans_devis_seulement_pour_les_leads_vivants(self):
        leads = {}
        for nom in ('vivant', 'perdu', 'archive', 'signe'):
            leads[nom] = self._lead(f'Validee {nom}', 30)
            self._visite(leads[nom], cree=_il_y_a(25), statut='validee',
                         realisee=_il_y_a(20), validee=_il_y_a(15))
        Lead.objects.filter(pk=leads['perdu'].pk).update(perdu=True)
        Lead.objects.filter(pk=leads['archive'].pk).update(is_archived=True)
        self._signer(leads['signe'])
        resp = self._get()
        self.assertEqual(
            [r['lead_id'] for r in resp.data['en_retard']
             if r['type'] == 'validee_sans_devis'], [leads['vivant'].id])

    def test_plafond_retards_de_visite_avant_leads_sans_visite(self):
        self._lead('Ancien sans visite', 60)
        lead = self._lead('Visite a valider', 15)
        self._visite(lead, cree=_il_y_a(14), statut='terminee',
                     realisee=_il_y_a(10))
        with patch.object(selectors_delais, 'LIMITE_LIGNES_EN_RETARD', 1):
            resp = self._get()
        self.assertEqual([r['type'] for r in resp.data['en_retard']],
                         ['visite_non_validee'])
        self.assertEqual(resp.data['en_retard_total'], 2)

    def test_jours_ouvres_du_calendrier_de_la_societe(self):
        # Société ouverte 7 j / 7 : 14 jours calendaires = 14 jours ouvrés
        # (le lundi-vendredi codé en dur en comptait toujours 10).
        WorkingHoursConfig.objects.update_or_create(
            company=self.company, defaults={'working_days': 0b1111111})
        lead = self._lead('Ouvert 7 sur 7', 20)
        self._visite(lead, cree=_il_y_a(16), statut='terminee',
                     realisee=_il_y_a(14))
        ligne, = [r for r in self._get().data['en_retard']
                  if r['type'] == 'visite_non_validee']
        self.assertEqual(ligne['jours'], 14)

    def test_lead_aux_visites_toutes_annulees_est_sans_visite(self):
        annulees = self._lead('Toutes annulees', 20)
        for age in (18, 12):
            self._visite(annulees, cree=_il_y_a(age), statut='annulee')
        planifiee = self._lead('Une planifiee', 20)
        self._visite(planifiee, cree=_il_y_a(18), statut='annulee')
        self._visite(planifiee, cree=_il_y_a(12), statut='brouillon')
        sans_visite = [r['lead_id'] for r in self._get().data['en_retard']
                       if r['type'] == 'lead_sans_visite']
        self.assertEqual(sans_visite, [annulees.id])

    def test_rendez_vous_manque_et_visite_renvoyee_sont_des_retards(self):
        """Finale L5 (D4) — visite prévue ou à refaire dont la date est passée :
        ligne `rendez_vous_manque` ; date à venir ou lead perdu : rien."""
        import datetime

        from django.utils import timezone
        jour = timezone.localdate()
        attendus = {}
        for nom, statut, ecart in (('Manqué', 'brouillon', -6),
                                   ('Renvoyé', 'a_refaire', -2),
                                   ('À venir', 'brouillon', 2),
                                   ('Perdu', 'brouillon', -4)):
            lead = self._lead(nom, 10)
            v = self._visite(lead, cree=_il_y_a(9), statut=statut)
            VisiteTerrain.objects.filter(pk=v.pk).update(
                date_prevue=jour + datetime.timedelta(days=ecart))
            attendus[nom] = v
        Lead.objects.filter(pk=attendus['Perdu'].lead_id).update(perdu=True)
        lignes = {r['visite_id']: r for r in self._get().data['en_retard']
                  if r['type'] == 'rendez_vous_manque'}
        self.assertEqual(set(lignes),
                         {attendus['Manqué'].id, attendus['Renvoyé'].id})
        manque = lignes[attendus['Manqué'].id]
        self.assertEqual(manque['jours'], 6)
        self.assertEqual(manque['url'], f"/visites/{attendus['Manqué'].id}")
