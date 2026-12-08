"""L-QUEST — « questionnaire envoyable au client ».

Couvre les promesses du contrat
``apps/crm/contract_samples/questionnaire_lead.json`` :

  - la whitelist de sections est la seule vérité (clé inconnue → 400) ;
  - `manquantes` par cas, y compris le TROIS-ÉTATS des equip_* (``None`` =
    jamais posée ≠ ``False`` = le client a dit non) ;
  - le mint est IDEMPOTENT (même lien tant qu'il n'a pas expiré) et son
    défaut = les informations manquantes ;
  - le POST public est PARTIEL et REPRENABLE (le client revient là où il
    s'est arrêté) ;
  - on n'efface jamais une valeur déjà connue, et une section n'écrit que
    ses propres champs (le GPS survit à une réponse « contact ») ;
  - un lien expiré n'ouvre plus rien (404 à corps constant) ;
  - le jeton INTERNE donne un aperçu MUET (aucune trace au GET, 403 au POST)
    et n'est jamais l'URL du client.

Le débit (throttle) n'est pas testé ici — le patron de référence
``tests_xsal17_booking_link.py`` ne le teste pas non plus.
"""
import datetime
import json

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company

from apps.crm import questionnaire as quest
from apps.crm.models import Lead, LeadActivity, QuestionnaireLien
from apps.records.models import Attachment

User = get_user_model()

PUBLIC = '/api/django/crm/public/questionnaire/{}/'


def make_api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def lead_complet(company, **extra):
    """Lead dont TOUTES les sections sont renseignées — le point de départ
    des tests qui vérifient qu'on ne casse rien."""
    champs = dict(
        nom='Benali', prenom='Amina',
        email='amina@example.ma', adresse='12 rue X', ville='Casablanca',
        gps_lat=33.5, gps_lng=-7.6,
        facture_hiver=3500, ete_differente=False,
        tranche_onee='T3', raccordement=Lead.Raccordement.MONOPHASE,
        type_toiture=Lead.TypeToiture.TERRASSE_BETON, surface_toiture_m2=120,
        roof_age=5, ownership=Lead.Ownership.PROPRIETAIRE,
        occupation_jour=Lead.OccupationJour.PRESENT,
        equip_piscine=False, equip_voiture_electrique=False,
        equip_clim=True, equip_chauffe_eau_electrique=False,
    )
    champs.update(extra)
    return Lead.objects.create(company=company, **champs)


def joindre_photo(lead, filename):
    """Pièce jointe MINIMALE (aucun MinIO) : seul le LIBELLÉ compte pour la
    reconnaissance de section — c'est l'approximation documentée."""
    return Attachment.objects.create(
        company=lead.company,
        content_type=ContentType.objects.get_for_model(Lead),
        object_id=lead.pk,
        file_key='attachments/factice', filename=filename,
        size=1, mime='image/jpeg')


# ── Règles métier pures ──────────────────────────────────────────────────

class ManquantesTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor LQUEST', slug='taqinor-lquest')

    def test_lead_vide_tout_est_manquant(self):
        lead = Lead.objects.create(company=self.company, nom='Vide')
        manq = quest.manquantes(lead)
        # AGR411 — un lead non agricole garde le périmètre historique (les
        # sections de pompage ne le concernent pas).
        self.assertEqual(sorted(manq), sorted(quest.SECTIONS_HORS_POMPAGE))
        self.assertTrue(all(manq.values()), manq)

    def test_lead_complet_plus_les_trois_photos_ne_manque_rien(self):
        lead = lead_complet(self.company)
        joindre_photo(lead, 'facture-onee.jpg')
        joindre_photo(lead, 'compteur.jpg')
        joindre_photo(lead, 'tableau-electrique.jpg')
        manq = quest.manquantes(lead)
        self.assertFalse(any(manq.values()), manq)

    def test_equipements_none_manque_mais_false_ne_manque_pas(self):
        """Le cœur du trois-états : « jamais posée » ≠ « le client a dit non »."""
        lead = lead_complet(self.company)
        self.assertFalse(quest.manquantes(lead)['equipements'])
        # Le client a répondu NON à tout : la question a bien été posée.
        Lead.objects.filter(pk=lead.pk).update(
            equip_piscine=False, equip_voiture_electrique=False,
            equip_clim=False, equip_chauffe_eau_electrique=False)
        lead.refresh_from_db()
        self.assertFalse(quest.manquantes(lead)['equipements'])
        # Une seule jamais posée suffit à re-poser la section.
        Lead.objects.filter(pk=lead.pk).update(equip_clim=None)
        lead.refresh_from_db()
        self.assertTrue(quest.manquantes(lead)['equipements'])

    def test_toiture_manquante_seulement_si_le_type_de_toiture_est_vide(self):
        """L5 (08/12/2026) — la page ne demande plus surface, âge du toit ni
        statut : un lead qui ne porte QUE `type_toiture` n'a plus la section
        toiture manquante (sinon « à compléter » pour toujours)."""
        lead = lead_complet(self.company, surface_toiture_m2=None,
                            roof_age=None, ownership='')
        self.assertFalse(quest.manquantes(lead)['toiture'])
        vide = lead_complet(self.company, type_toiture='')
        self.assertTrue(quest.manquantes(vide)['toiture'])
        # Les colonnes retirées de la page restent écrites par la section.
        for col in ('surface_toiture_m2', 'roof_age', 'ownership'):
            self.assertIn(col, quest.colonnes_ecrites('toiture'))

    def test_gps_manque_des_qu_une_coordonnee_est_absente(self):
        lead = lead_complet(self.company, gps_lng=None)
        self.assertTrue(quest.manquantes(lead)['gps'])

    def test_la_tranche_vide_ne_rend_plus_la_section_energie_manquante(self):
        """CAD148 — `tranche_onee` est SORTIE de la condition « énergie » :
        c'est un texte libre qu'aucun calcul ne lit, et qui se DÉRIVE de la
        facture et de la consommation. Tant qu'elle comptait comme une
        information manquante, elle rouvrait l'écran Énergie pour une question
        qu'on ne doit pas poser (avant CAD148, ce lead-là était `True`)."""
        lead = lead_complet(self.company, tranche_onee='')
        self.assertFalse(quest.manquantes(lead)['energie'])

    def test_energie_manque_encore_quand_le_raccordement_est_inconnu(self):
        # CQST4 — « inconnu » n'est pas une réponse (hors réseau sinon).
        lead = lead_complet(self.company,
                            raccordement=Lead.Raccordement.INCONNU)
        self.assertTrue(quest.manquantes(lead)['energie'])

    def test_energie_manque_encore_quand_le_raccordement_est_vide(self):
        lead = lead_complet(self.company, raccordement='')
        self.assertTrue(quest.manquantes(lead)['energie'])

    def test_energie_manque_quand_la_regle_du_devis_auto_manque(self):
        lead = lead_complet(self.company, facture_hiver=None)
        self.assertTrue(quest.manquantes(lead)['energie'])

    def test_photo_reconnue_au_libelle_et_seulement_la_bonne(self):
        lead = lead_complet(self.company)
        joindre_photo(lead, 'ma-facture-de-janvier.JPG')
        manq = quest.manquantes(lead)
        self.assertFalse(manq['photo_facture'])
        # En cas de doute la section reste manquante : on repose la question.
        self.assertTrue(manq['photo_compteur'])
        self.assertTrue(manq['photo_tableau'])

    def test_prefill_ne_rend_que_les_sections_actives_sans_defaut_invente(self):
        lead = lead_complet(self.company, facture_ete=None)
        pre = quest.prefill(lead, ['gps', 'energie'])
        self.assertEqual(set(pre), set(
            quest.colonnes_ecrites('gps')
            + quest.colonnes_ecrites('energie')))
        # Une valeur absente vaut null — JAMAIS un défaut forfaitaire.
        self.assertIsNone(pre['facture_ete'])
        self.assertEqual(pre['facture_hiver'], 3500.0)

    def test_valider_questions_refuse_une_section_inconnue(self):
        with self.assertRaises(quest.SectionInconnue):
            quest.valider_questions({'gps': True, 'jardin': True})

    def test_l_ordre_des_sections_met_les_donnees_perso_en_dernier(self):
        """Recherche 25/08/2026 (« the right order ») — engagement CROISSANT :
        une tape d'abord, la permission GPS plus loin, l'effort physique des
        photos ensuite, les données personnelles TOUJOURS en dernier."""
        self.assertEqual(quest.SECTIONS[-1], 'contact')
        self.assertEqual(quest.SECTIONS[0], 'occupation')
        rang = {cle: i for i, cle in enumerate(quest.SECTIONS)}
        self.assertLess(rang['occupation'], rang['equipements'])
        self.assertLess(rang['equipements'], rang['energie'])
        self.assertLess(rang['energie'], rang['toiture'])
        self.assertLess(rang['toiture'], rang['gps'])
        self.assertLess(rang['gps'], rang['photo_facture'])
        for photo in ('photo_facture', 'photo_compteur', 'photo_tableau'):
            self.assertLess(rang[photo], rang['contact'])


class NeJamaisRedemanderTests(TestCase):
    """Ordre fondateur 25/08/2026 — « you are adding the address while the
    client already have given its GPS position ».

    Le grain de la décision est le CHAMP : une donnée déjà portée par le lead
    revient PRÉ-REMPLIE, et une donnée vide que le GPS couvre déjà DISPARAÎT.
    """

    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor LQUEST Redemande', slug='taqinor-lquest-redemande')

    def test_gps_connu_l_adresse_n_est_plus_une_question(self):
        lead = lead_complet(self.company, adresse='')
        self.assertTrue(quest._gps_connu(lead))
        carte = quest.champs_a_poser(lead, ['contact'])
        self.assertNotIn('adresse', carte['contact'])
        # Les deux autres colonnes de la section restent servies (connues →
        # pré-remplies, confirmables) : on ne cache que ce qui est REDONDANT.
        self.assertEqual(carte['contact'], ['email', 'ville'])

    def test_sans_gps_l_adresse_reste_une_vraie_question(self):
        lead = lead_complet(
            self.company, adresse='', gps_lat=None, gps_lng=None)
        carte = quest.champs_a_poser(lead, ['contact'])
        self.assertIn('adresse', carte['contact'])

    def test_gps_connu_l_adresse_deja_saisie_reste_confirmable(self):
        """Connue ET couverte : on l'affiche quand même, pré-remplie — elle
        n'est jamais reposée À VIDE, ce qui est la promesse exacte."""
        lead = lead_complet(self.company, adresse='12 rue X')
        self.assertIn('adresse', quest.champs_a_poser(lead, ['contact'])['contact'])

    def test_manquantes_contact_ignore_l_adresse_quand_le_gps_est_la(self):
        lead = lead_complet(self.company, adresse='')
        self.assertFalse(quest.manquantes(lead)['contact'])
        # Sans GPS, la même fiche redevient incomplète.
        Lead.objects.filter(pk=lead.pk).update(gps_lat=None, gps_lng=None)
        lead.refresh_from_db()
        self.assertTrue(quest.manquantes(lead)['contact'])

    def test_manquantes_contact_reste_vrai_si_l_email_manque(self):
        """Le GPS couvre l'ADRESSE, jamais l'e-mail ni la ville."""
        lead = lead_complet(self.company, adresse='', email='')
        self.assertTrue(quest.manquantes(lead)['contact'])
        lead = lead_complet(self.company, adresse='', ville='',
                            nom='Autre')
        self.assertTrue(quest.manquantes(lead)['contact'])

    def test_les_sections_photo_restent_servies_avec_une_liste_vide(self):
        lead = lead_complet(self.company)
        sections = ['photo_facture', 'contact']
        self.assertEqual(
            quest.champs_a_poser(lead, sections)['photo_facture'], [])
        self.assertIn('photo_facture',
                      quest.sections_a_servir(lead, sections))

    def test_une_section_sans_rien_a_montrer_n_ouvre_pas_d_ecran_mort(self):
        """Cas limite : si la seule colonne restante d'une section est vide ET
        couverte, l'écran n'a plus rien à dessiner — on ne l'ouvre pas."""
        lead = lead_complet(self.company, adresse='')
        original = dict(quest.CHAMPS_PAR_SECTION)
        quest.CHAMPS_PAR_SECTION['contact'] = ('adresse',)
        try:
            self.assertEqual(quest.champs_a_poser(lead, ['contact']),
                             {'contact': []})
            self.assertEqual(quest.sections_a_servir(lead, ['contact']), [])
        finally:
            quest.CHAMPS_PAR_SECTION.clear()
            quest.CHAMPS_PAR_SECTION.update(original)


# ── Mint (endpoint privé) ────────────────────────────────────────────────

class MintTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor LQUEST Mint', slug='taqinor-lquest-mint')
        self.user = User.objects.create_user(
            username='lquest_resp', password='x',
            role_legacy='responsable', company=self.company)
        self.api = make_api(self.user)
        self.lead = lead_complet(self.company, gps_lat=None, gps_lng=None)

    def _post(self, body=None, api=None):
        api = api or self.api
        return api.post(
            f'/api/django/crm/leads/{self.lead.pk}/questionnaire-lien/',
            data=json.dumps(body or {}), content_type='application/json')

    def test_defaut_les_informations_manquantes(self):
        res = self._post()
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        # Seul le GPS manque sur ce lead : c'est la seule question posée.
        self.assertTrue(data['questions']['gps'])
        self.assertFalse(data['questions']['contact'])
        self.assertEqual(data['manquantes']['gps'], True)
        self.assertIn('/questionnaire/', data['url'])
        self.assertTrue(data['token'])

    def test_url_interne_differente_de_l_url_client(self):
        data = self._post().json()
        self.assertNotEqual(data['url_interne'], data['url'])
        lien = QuestionnaireLien.objects.get(lead=self.lead)
        self.assertIn(lien.token, data['url'])
        self.assertIn(lien.token_interne, data['url_interne'])
        self.assertNotIn(lien.token_interne, data['url'])
        # Le jeton interne n'est JAMAIS renvoyé nu au client.
        self.assertEqual(data['token'], lien.token)

    def test_idempotent_meme_lien_questions_mises_a_jour(self):
        premier = self._post().json()
        second = self._post({'questions': {'gps': False, 'toiture': True}})
        self.assertEqual(second.status_code, 200, second.content)
        second = second.json()
        self.assertEqual(QuestionnaireLien.objects.filter(
            lead=self.lead).count(), 1)
        self.assertEqual(second['token'], premier['token'])
        self.assertFalse(second['questions']['gps'])
        self.assertTrue(second['questions']['toiture'])

    def test_le_lien_pointe_sur_le_site_public_jamais_sur_l_api(self):
        """Revue critique 25/08/2026, finding #6 — LE LIEN ÉTAIT MORT.

        La page ``/questionnaire/<token>/`` vit dans ``apps/web`` (Astro,
        taqinor.ma) ; l'ERP ne la sert nulle part. Construite avec
        ``build_absolute_uri``, l'URL sortait sur l'hôte de la requête
        (api.taqinor.ma en prod, ``testserver`` ici) : le client cliquait sur
        un 404. Les DEUX URL (client et aperçu interne) doivent partir de
        ``PUBLIC_SITE_URL``."""
        with self.settings(PUBLIC_SITE_URL='https://exemple-site.ma'):
            data = self._post().json()
        for cle in ('url', 'url_interne'):
            self.assertTrue(
                data[cle].startswith('https://exemple-site.ma/questionnaire/'),
                f'{cle} = {data[cle]}')
            self.assertNotIn('testserver', data[cle])

    def test_un_host_forge_ne_choisit_pas_le_domaine_du_lien(self):
        """Corollaire : aucun en-tête entrant ne décide plus où pointe un lien
        envoyé à un client."""
        with self.settings(PUBLIC_SITE_URL='https://exemple-site.ma',
                           ALLOWED_HOSTS=['*']):
            res = self.api.post(
                f'/api/django/crm/leads/{self.lead.pk}/questionnaire-lien/',
                data=json.dumps({}), content_type='application/json',
                HTTP_HOST='pirate.example')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertNotIn('pirate.example', res.json()['url'])

    def test_section_inconnue_400(self):
        res = self._post({'questions': {'jardin': True}})
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('jardin', res.json()['detail'])
        self.assertEqual(QuestionnaireLien.objects.count(), 0)

    def test_note_chatter_a_la_creation_puis_silence_si_rien_ne_change(self):
        # Recalage fold 25/08 — le libellé ne dit JAMAIS « envoyé » : le mint
        # se produit aussi à la simple OUVERTURE du dialogue ERP (lecture des
        # manquantes), et l'envoi WhatsApp réel n'est pas observable côté
        # serveur. Création → « créé » ; changement de questions → « mis à
        # jour » ; re-POST identique → aucune trace.
        self._post()
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Lien questionnaire créé')
        self.assertEqual(notes.count(), 1)
        self.assertIn('localisation GPS', notes.first().body)
        self._post()  # re-POST identique → aucune nouvelle trace
        self.assertEqual(notes.count(), 1)
        toutes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Lien questionnaire')
        self.assertEqual(toutes.count(), 1)

    def test_lead_oppose_perdu_ou_archive_409_sans_lien(self):
        """AMSG1 (C-AMSG-001, D-ACVI-7) — opposé, perdu, archivé : 409 nommé,
        aucun lien frappé, aucune note ; le témoin garde son 200 + url.
        Mutant : retirer `garde_contact_du_lead` ⇒ 200 + url."""
        # Un contact PAR lead : l'opposition (« ne plus contacter ») suit la
        # personne par empreinte e-mail/téléphone (D-ACVI-6, ACRM62) — un même
        # contact ferait naître les leads suivants opposés.
        for n, extra, motif in (
                (71, {'ne_plus_contacter': True}, 'ne plus contacter'),
                (73, {'perdu': True}, 'perdu/archivé'),
                (74, {'is_archived': True}, 'perdu/archivé')):
            self.lead = lead_complet(
                self.company, telephone=f'+2126000000{n}',
                email=f'amina{n}@example.ma', **extra)
            res = self._post()
            self.assertEqual(res.status_code, 409, res.content)
            # L'enveloppe d'erreur de la plateforme (`error`) accompagne le
            # `detail` nommé : on vérifie le motif et son code, pas l'absence
            # de l'enveloppe.
            corps = res.json()
            self.assertEqual(corps['detail'], f'Message refusé : {motif}.')
            self.assertEqual(corps['error']['code'], 'state_conflict')
            self.assertFalse(QuestionnaireLien.objects.filter(lead=self.lead).exists())
            self.assertFalse(LeadActivity.objects.filter(
                lead=self.lead, body__startswith='Lien questionnaire').exists())
        self.lead = lead_complet(self.company, telephone='+212600000072')
        res = self._post()
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIn('/questionnaire/', res.json()['url'])

    def test_company_scope_un_intrus_ne_voit_pas_le_lead(self):
        autre = Company.objects.create(nom='Autre', slug='autre-lquest')
        intrus = User.objects.create_user(
            username='lquest_intrus', password='x',
            role_legacy='responsable', company=autre)
        self.assertEqual(self._post(api=make_api(intrus)).status_code, 404)

    def test_role_fin_commerciale_autorise(self):
        """get_permissions() PRIME sur l'@action : sans la ligne ajoutée dans
        la branche WRITE, la Commerciale — qui envoie le questionnaire —
        serait refusée."""
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom='Commerciale LQUEST',
            permissions=['crm_voir', 'crm_creer', 'crm_modifier'])
        commerciale = User.objects.create_user(
            username='lquest_commerciale', password='x',
            role=role, company=self.company)
        self.assertEqual(self._post(api=make_api(commerciale)).status_code, 200)


# ── Page publique ────────────────────────────────────────────────────────

class PublicQuestionnaireTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor LQUEST Public', slug='taqinor-lquest-public')
        self.lead = lead_complet(
            self.company, gps_lat=None, gps_lng=None, facture_ete=None)
        self.lien = QuestionnaireLien.objects.create(
            company=self.company, lead=self.lead,
            questions={'gps': True, 'energie': True, 'contact': True,
                       'toiture': False, 'occupation': False,
                       'equipements': False, 'photo_facture': False,
                       'photo_compteur': False, 'photo_tableau': False})

    def _get(self, token=None):
        return self.client.get(PUBLIC.format(token or self.lien.token))

    def test_cqst5_la_reponse_qui_debloque_met_le_devis_en_file_une_fois(self):
        # CQST5 — résidentiel : facture d'hiver absente ⇒ devis bloqué ; la
        # réponse énergie qui la donne le met en file, une seule fois.
        from unittest import mock
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=None)
        self.lead.refresh_from_db()
        corps = {'section': 'energie', 'reponses': {'facture_hiver': 4200}}
        with mock.patch('apps.ventes.services.'
                        'planifier_devis_automatique_pour_lead') as file_:
            for _ in range(2):
                with self.captureOnCommitCallbacks(execute=True):
                    res = self._post(corps)
                self.assertEqual(res.status_code, 200, res.content)
                self.assertIs(res.json()['devis_possible'], True)
        file_.assert_called_once_with(self.lead.pk, self.company.pk)

    def _post(self, body, token=None):
        return self.client.post(
            PUBLIC.format(token or self.lien.token),
            data=json.dumps(body), content_type='application/json')

    def test_lien_ferme_sur_lead_clos_et_suit_la_fusion(self):
        # ACVI96 — 404 sur une fiche perdue, opposée ou archivée, sans écriture ;
        # le lien d'un absorbé écrit sur le survivant.
        from apps.crm.leads_fusion import merge_leads
        corps = {'section': 'energie', 'reponses': {'facture_ete': 1500}}
        self.assertEqual(self._get().status_code, 200)
        for champs in ({'perdu': True, 'motif_perte': 'prix'},
                       {'ne_plus_contacter': True}, {'is_archived': True}):
            with self.subTest(champs=champs):
                Lead.objects.filter(pk=self.lead.pk).update(**champs)
                avant = LeadActivity.objects.filter(lead=self.lead).count()
                self.assertEqual(self._get().status_code, 404)
                self.assertEqual(self._post(corps).status_code, 404)
                self.lead.refresh_from_db()
                self.assertIsNone(self.lead.facture_ete)
                self.assertEqual(
                    LeadActivity.objects.filter(lead=self.lead).count(), avant)
                self.assertEqual(
                    quest.appliquer_section(self.lien, 'energie', corps['reponses']), [])
                Lead.objects.filter(pk=self.lead.pk).update(
                    perdu=False, motif_perte='', ne_plus_contacter=False,
                    is_archived=False)
        self.lead.refresh_from_db()
        survivant = lead_complet(self.company, facture_ete=None)
        merge_leads(survivant, [self.lead], None)
        self.lien.refresh_from_db()
        self.assertEqual(self.lien.lead_id, survivant.pk)
        self.assertEqual(self._post(corps).status_code, 200)
        survivant.refresh_from_db()
        self.lead.refresh_from_db()
        self.assertEqual(survivant.facture_ete, 1500)
        self.assertIsNone(self.lead.facture_ete)

    def test_get_sert_les_sections_actives_et_le_prefill(self):
        res = self._get()
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        # Ordre = SECTIONS_CLES (engagement croissant, `contact` en dernier).
        self.assertEqual(data['sections'], ['energie', 'gps', 'contact'])
        self.assertEqual(data['entreprise'], 'Taqinor LQUEST Public')
        self.assertEqual(data['prenom'], 'Amina')
        self.assertFalse(data['interne'])
        self.assertEqual(data['repondu'], {})
        # Prefill : la valeur connue est servie, l'inconnue vaut null.
        self.assertEqual(data['prefill']['ville'], 'Casablanca')
        self.assertIsNone(data['prefill']['gps_lat'])
        self.assertIsNone(data['prefill']['facture_ete'])
        # Aucun champ d'une section NON demandée ne fuit.
        self.assertNotIn('type_toiture', data['prefill'])

    def test_le_payload_servi_ne_reposte_pas_l_adresse_quand_le_gps_est_la(self):
        """LA garantie d'entrée (ordre fondateur) : un lead qui a DÉJÀ donné
        sa position ne voit AUCUNE question d'adresse dans ce qu'on lui sert.

        La section GPS, elle, RESTE servie — mais en mode « position déjà
        enregistrée, repartagez-la seulement pour la corriger » : ses deux
        colonnes reviennent PRÉ-REMPLIES aux coordonnées RÉELLES du lead
        (`apps/web` questionnaire/[token].astro dérive son annonce
        `gpsDejaConnu` exactement de ce préremplissage). Ce qui ne doit JAMAIS
        réapparaître, c'est la question ADRESSE.
        """
        Lead.objects.filter(pk=self.lead.pk).update(
            gps_lat=33.5, gps_lng=-7.6, adresse='')
        res = self._get()
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        # L'adresse ne figure NULLE PART dans les questions — la garantie.
        for colonnes in data['champs'].values():
            self.assertNotIn('adresse', colonnes)
        # Ce que le client a lui-même fourni reste servi, pré-rempli.
        self.assertEqual(data['champs']['contact'], ['email', 'ville'])
        self.assertEqual(data['prefill']['ville'], 'Casablanca')
        # La section GPS est servie EN MODE CORRECTION : elle porte ses deux
        # colonnes et le préremplissage aux VRAIES coordonnées — sans quoi la
        # page ne pourrait pas annoncer « Position déjà enregistrée (…) » et
        # redemanderait la position à blanc.
        self.assertIn('gps', data['sections'])
        self.assertEqual(data['champs']['gps'], ['gps_lat', 'gps_lng'])
        self.assertEqual(float(data['prefill']['gps_lat']), 33.5)
        self.assertEqual(float(data['prefill']['gps_lng']), -7.6)

    def test_sans_gps_l_adresse_est_bien_posee(self):
        Lead.objects.filter(pk=self.lead.pk).update(adresse='')
        data = self._get().json()
        self.assertIn('adresse', data['champs']['contact'])

    def test_champs_couvre_exactement_les_sections_servies(self):
        """Aucune fuite : `champs` ne parle que des sections servies — jamais
        d'une colonne d'une section que le commercial n'a pas demandée."""
        data = self._get().json()
        self.assertEqual(sorted(data['champs']), sorted(data['sections']))
        for section, colonnes in data['champs'].items():
            self.assertLessEqual(
                set(colonnes), set(quest.colonnes_ecrites(section)))

    def test_jeton_inconnu_404_a_corps_constant(self):
        res = self._get('jeton-qui-nexiste-pas')
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json(), {'detail': 'Introuvable.'})

    def test_jeton_expire_404_meme_corps(self):
        QuestionnaireLien.objects.filter(pk=self.lien.pk).update(
            expires_at=timezone.now() - datetime.timedelta(minutes=1))
        res = self._get()
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json(), {'detail': 'Introuvable.'})
        self.assertEqual(self._post(
            {'section': 'gps', 'reponses': {'gps_lat': 1}}).status_code, 404)

    def test_lead_supprime_ferme_le_lien(self):
        """``Lead.objects`` masque la corbeille : sans garde, la page
        s'ouvrirait encore et l'écriture planterait plus loin."""
        self.lead.soft_delete()
        self.assertEqual(self._get().status_code, 404)
        self.assertEqual(self._post(
            {'section': 'gps', 'reponses': {'gps_lat': 1}}).status_code, 404)

    def test_post_partiel_puis_reprise(self):
        res = self._post({'section': 'gps',
                          'reponses': {'gps_lat': 33.9, 'gps_lng': -6.9}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['ok'], True)
        self.assertEqual(sorted(res.json()['enregistrees']),
                         ['gps_lat', 'gps_lng'])
        self.lead.refresh_from_db()
        self.assertEqual(float(self.lead.gps_lat), 33.9)
        # Le client revient : la page lui montre où il en est.
        data = self._get().json()
        self.assertEqual(data['repondu'], {'gps': True})
        self.assertEqual(data['prefill']['gps_lat'], 33.9)
        # …et il finit une AUTRE section.
        res2 = self._post({'section': 'energie',
                           'reponses': {'facture_ete': 4200,
                                        'ete_differente': True}})
        self.assertEqual(res2.status_code, 200, res2.content)
        self.assertEqual(sorted(self._get().json()['repondu']),
                         ['energie', 'gps'])
        self.lien.refresh_from_db()
        self.assertIsNotNone(self.lien.derniere_reponse_at)

    def test_jamais_ecraser_une_valeur_non_vide_par_du_vide(self):
        res = self._post({'section': 'contact',
                          'reponses': {'ville': '', 'adresse': None,
                                       'email': 'nouvelle@example.ma'}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['enregistrees'], ['email'])
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.ville, 'Casablanca')
        self.assertEqual(self.lead.adresse, '12 rue X')
        self.assertEqual(self.lead.email, 'nouvelle@example.ma')

    def test_l_email_normalise_de_dedup_suit_la_correction_du_client(self):
        """``Lead.save()`` recalcule les colonnes de dédup (QW10) : un
        ``update_fields`` qui les oublierait laisserait la fiche introuvable
        par son NOUVEL e-mail."""
        self._post({'section': 'contact',
                    'reponses': {'email': 'Amina.NOUVELLE@Example.MA'}})
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.email_normalise, 'amina.nouvelle@example.ma')

    def test_une_reponse_contact_ne_touche_jamais_le_gps(self):
        Lead.objects.filter(pk=self.lead.pk).update(gps_lat=33.5, gps_lng=-7.6)
        self._post({'section': 'contact',
                    'reponses': {'ville': 'Rabat', 'adresse': '3 av Y',
                                 'gps_lat': 0, 'gps_lng': 0}})
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.ville, 'Rabat')
        self.assertEqual(float(self.lead.gps_lat), 33.5)
        self.assertEqual(float(self.lead.gps_lng), -7.6)

    def test_section_inconnue_400(self):
        res = self._post({'section': 'jardin', 'reponses': {}})
        self.assertEqual(res.status_code, 400, res.content)
        self.assertIn('jardin', res.json()['detail'])

    def test_section_non_demandee_400(self):
        res = self._post({'section': 'toiture',
                          'reponses': {'roof_age': 3}})
        self.assertEqual(res.status_code, 400, res.content)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.roof_age, 5)

    def test_section_manquante_400(self):
        self.assertEqual(self._post({'reponses': {}}).status_code, 400)

    def test_reponse_ecrit_une_note_de_section_et_le_detail_des_champs(self):
        self._post({'section': 'gps',
                    'reponses': {'gps_lat': 34.0, 'gps_lng': -6.8}})
        # CAD136 × CAD130 — la réponse pose aussi une touche « Questionnaire
        # complété — appeler », qui laisse SA note système : on compte ici la
        # seule note de SECTION.
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Questionnaire — section')
        self.assertEqual(notes.count(), 1)
        self.assertIn('localisation GPS', notes.first().body)
        modifs = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.MODIFICATION)
        self.assertEqual(
            sorted(modifs.values_list('field', flat=True)),
            ['gps_lat', 'gps_lng'])

    def test_une_seule_note_de_section_quand_la_page_envoie_ecran_par_ecran(self):
        from unittest import mock
        with mock.patch(
                'apps.crm.cadence_signaux.notifier_signal_client') as cloche:
            self._post({'section': 'gps', 'reponses': {'gps_lat': 34.0}})
            self._post({'section': 'gps', 'reponses': {'gps_lng': -6.8}})
        # Une cloche par section aussi : pas une notification par écran.
        self.assertEqual(cloche.call_count, 1)
        notes = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.NOTE,
            body__startswith='Questionnaire — section')
        self.assertEqual(notes.count(), 1)
        modifs = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.MODIFICATION)
        self.assertEqual(
            sorted(modifs.values_list('field', flat=True)),
            ['gps_lat', 'gps_lng'])

    def test_equipements_le_client_peut_repondre_non(self):
        QuestionnaireLien.objects.filter(pk=self.lien.pk).update(
            questions={'equipements': True})
        self.lien.refresh_from_db()
        Lead.objects.filter(pk=self.lead.pk).update(equip_piscine=None)
        res = self._post({'section': 'equipements',
                          'reponses': {'equip_piscine': False}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['enregistrees'], ['equip_piscine'])
        self.lead.refresh_from_db()
        # « Non » est une RÉPONSE : elle est enregistrée, pas ignorée.
        self.assertIs(self.lead.equip_piscine, False)


# ── Jeton interne : aperçu MUET ──────────────────────────────────────────

class ColonnesEcritesTests(TestCase):
    """QJR596 — le questionnaire public ne promet que les colonnes que la
    page sait poser ; les questions orales restent au panneau d'appel."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor QJR596', slug='taqinor-qjr596')

    def _lien(self, lead, **questions):
        base = {cle: False for cle in quest.SECTIONS}
        base.update(questions)
        return QuestionnaireLien.objects.create(
            company=self.company, lead=lead, questions=base)

    def test_le_get_public_ne_sert_plus_les_colonnes_orales(self):
        lead = lead_complet(self.company, type_bien='villa')
        lien = self._lien(lead, energie=True, toiture=True)
        res = self.client.get(PUBLIC.format(lien.token))
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        for colonnes in data['champs'].values():
            self.assertNotIn('type_bien', colonnes)
            self.assertNotIn('tranche_onee', colonnes)
        self.assertNotIn('type_bien', data['prefill'])
        self.assertNotIn('tranche_onee', data['prefill'])
        self.assertIn('conso_mensuelle_kwh', data['champs']['energie'])

    def test_le_post_n_ecrit_pas_une_colonne_orale(self):
        lead = lead_complet(self.company, tranche_onee='T3')
        lien = self._lien(lead, energie=True)
        res = self.client.post(
            PUBLIC.format(lien.token),
            data=json.dumps({'section': 'energie', 'reponses': {
                'tranche_onee': 'T5', 'facture_hiver': 4000}}),
            content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()
        self.assertEqual(lead.tranche_onee, 'T3')
        self.assertEqual(float(lead.facture_hiver), 4000.0)

    def test_colonnes_ecrites_du_contrat_egale_la_fonction(self):
        import os
        chemin = os.path.join(
            os.path.dirname(__file__), 'contract_samples',
            'questionnaire_lead.json')
        with open(chemin, encoding='utf-8') as f:
            contrat = json.load(f)
        attendu = {s: list(quest.colonnes_ecrites(s))
                   for s in contrat['colonnes_ecrites']}
        self.assertEqual(contrat['colonnes_ecrites'], attendu)

    # ── 08/12/2026 (refonte L5) — trois colonnes écrites par le client ──

    def _post_section(self, lien, section, reponses, **extra):
        return self.client.post(
            PUBLIC.format(lien.token),
            data=json.dumps({'section': section, 'reponses': reponses,
                             **extra}),
            content_type='application/json')

    def test_le_post_ecrit_creneau_chauffe_eau_statut_ve_et_batterie(self):
        lead = lead_complet(self.company)
        lien = self._lien(lead, equipements=True, energie=True)
        res = self._post_section(lien, 'equipements', {
            'equip_chauffe_eau_creneau': 'nuit', 'equip_ve_statut': 'prevu'})
        self.assertEqual(res.status_code, 200, res.content)
        res = self._post_section(lien, 'energie', {
            'batterie_souhaitee': 'les_deux'})
        self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()
        self.assertEqual(lead.equip_chauffe_eau_creneau, 'nuit')
        self.assertEqual(lead.equip_ve_statut, 'prevu')
        self.assertEqual(lead.batterie_souhaitee, 'les_deux')
        # Le chatter journalise l'ancienne et la nouvelle valeur.
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, kind=LeadActivity.Kind.MODIFICATION,
            field='batterie_souhaitee').exists())

    def test_persistance_un_nouveau_get_rend_les_valeurs_ecrites(self):
        lead = lead_complet(self.company)
        lien = self._lien(lead, equipements=True, energie=True)
        self._post_section(lien, 'equipements', {
            'equip_chauffe_eau_creneau': 'soir', 'equip_ve_statut': 'possede'})
        self._post_section(lien, 'energie', {'batterie_souhaitee': 'avec'})
        data = self.client.get(PUBLIC.format(lien.token)).json()
        self.assertIn('equip_chauffe_eau_creneau',
                      data['champs']['equipements'])
        self.assertIn('equip_ve_statut', data['champs']['equipements'])
        self.assertIn('batterie_souhaitee', data['champs']['energie'])
        self.assertEqual(data['prefill']['equip_chauffe_eau_creneau'], 'soir')
        self.assertEqual(data['prefill']['equip_ve_statut'], 'possede')
        self.assertEqual(data['prefill']['batterie_souhaitee'], 'avec')

    def test_un_choix_hors_liste_est_ignore_en_silence(self):
        lead = lead_complet(
            self.company, equip_chauffe_eau_creneau='matin',
            equip_ve_statut='possede', batterie_souhaitee='sans')
        lien = self._lien(lead, equipements=True, energie=True)
        res = self._post_section(lien, 'equipements', {
            'equip_chauffe_eau_creneau': 'minuit',
            'equip_ve_statut': 'peut-etre', 'equip_clim': False})
        self.assertEqual(res.status_code, 200, res.content)
        res = self._post_section(lien, 'energie', {
            'batterie_souhaitee': 'beaucoup', 'facture_hiver': 4100})
        self.assertEqual(res.status_code, 200, res.content)
        lead.refresh_from_db()
        self.assertEqual(lead.equip_chauffe_eau_creneau, 'matin')
        self.assertEqual(lead.equip_ve_statut, 'possede')
        self.assertEqual(lead.batterie_souhaitee, 'sans')
        self.assertEqual(float(lead.facture_hiver), 4100.0)

    def test_une_valeur_vide_n_efface_jamais_les_trois_colonnes(self):
        lead = lead_complet(
            self.company, equip_chauffe_eau_creneau='journee',
            equip_ve_statut='prevu', batterie_souhaitee='avec')
        lien = self._lien(lead, equipements=True, energie=True)
        self._post_section(lien, 'equipements', {
            'equip_chauffe_eau_creneau': '', 'equip_ve_statut': None,
            'equip_clim': False})
        self._post_section(lien, 'energie', {
            'batterie_souhaitee': '', 'facture_hiver': 4100})
        lead.refresh_from_db()
        self.assertEqual(lead.equip_chauffe_eau_creneau, 'journee')
        self.assertEqual(lead.equip_ve_statut, 'prevu')
        self.assertEqual(lead.batterie_souhaitee, 'avec')

    def test_prefill_vu_protege_la_correction_de_l_equipe(self):
        lead = lead_complet(self.company, batterie_souhaitee='sans')
        lien = self._lien(lead, energie=True)
        Lead.objects.filter(pk=lead.pk).update(batterie_souhaitee='avec')
        res = self._post_section(
            lien, 'energie', {'batterie_souhaitee': 'sans'},
            prefill_vu={'batterie_souhaitee': 'sans'})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['ignorees'], ['batterie_souhaitee'])
        lead.refresh_from_db()
        self.assertEqual(lead.batterie_souhaitee, 'avec')

    def test_pro_et_agricole_ne_recoivent_pas_batterie_souhaitee(self):
        for type_installation in (Lead.TypeInstallation.COMMERCIAL,
                                  Lead.TypeInstallation.INDUSTRIEL,
                                  Lead.TypeInstallation.AGRICOLE):
            lead = lead_complet(
                self.company, type_installation=type_installation,
                batterie_souhaitee='avec')
            lien = QuestionnaireLien.objects.create(
                company=self.company, lead=lead, questions={})
            data = self.client.get(PUBLIC.format(lien.token)).json()
            self.assertNotIn('batterie_souhaitee', data['prefill'])
            for colonnes in data['champs'].values():
                self.assertNotIn('batterie_souhaitee', colonnes)

    def test_le_panneau_d_appel_pose_toujours_type_bien(self):
        from apps.crm import panneau_appel
        champs = [q['champ'] for q in panneau_appel.questions_a_poser(
            Lead(nom='Prospect'))]
        self.assertIn('type_bien', champs)
        self.assertIn('type_bien', quest.CHAMPS_PAR_SECTION['toiture'])
        self.assertIn('type_bien', quest.CHAMPS_ORAUX_SEULEMENT)


class PrefillVuTests(TestCase):
    """QJR597 — une réponse restée au pré-remplissage n'écrase pas une valeur
    corrigée par l'équipe depuis l'ouverture du lien."""

    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor QJR597', slug='taqinor-qjr597')
        self.lead = lead_complet(self.company, facture_hiver=900)
        base = {cle: False for cle in quest.SECTIONS}
        base.update({'energie': True, 'gps': True})
        self.lien = QuestionnaireLien.objects.create(
            company=self.company, lead=self.lead, questions=base)

    def _post(self, body):
        return self.client.post(
            PUBLIC.format(self.lien.token), data=json.dumps(body),
            content_type='application/json')

    def test_reponse_inchangee_ne_l_emporte_pas_sur_la_correction(self):
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=1100)
        res = self._post({'section': 'energie',
                          'reponses': {'facture_hiver': 900},
                          'prefill_vu': {'facture_hiver': 900}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['ignorees'], ['facture_hiver'])
        self.lead.refresh_from_db()
        self.assertEqual(float(self.lead.facture_hiver), 1100.0)
        self.assertTrue(LeadActivity.objects.filter(
            lead=self.lead, body__contains='non appliquée').exists())

    def test_correction_volontaire_du_client_passe(self):
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=1100)
        res = self._post({'section': 'energie',
                          'reponses': {'facture_hiver': 1000},
                          'prefill_vu': {'facture_hiver': 900}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['ignorees'], [])
        self.lead.refresh_from_db()
        self.assertEqual(float(self.lead.facture_hiver), 1000.0)

    def test_sans_prefill_vu_comportement_inchange(self):
        Lead.objects.filter(pk=self.lead.pk).update(facture_hiver=1100)
        res = self._post({'section': 'energie',
                          'reponses': {'facture_hiver': 900}})
        self.assertEqual(res.json()['ignorees'], [])
        self.lead.refresh_from_db()
        self.assertEqual(float(self.lead.facture_hiver), 900.0)

    def test_meme_garde_sur_le_gps(self):
        Lead.objects.filter(pk=self.lead.pk).update(
            gps_lat=34.0, gps_lng=-6.8)
        res = self._post({'section': 'gps',
                          'reponses': {'gps_lat': 33.5, 'gps_lng': -7.6},
                          'prefill_vu': {'gps_lat': 33.5, 'gps_lng': -7.6}})
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(sorted(res.json()['ignorees']),
                         ['gps_lat', 'gps_lng'])
        self.lead.refresh_from_db()
        self.assertEqual(float(self.lead.gps_lat), 34.0)
        self.assertEqual(float(self.lead.gps_lng), -6.8)


class ApercuInterneTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor LQUEST Interne', slug='taqinor-lquest-interne')
        self.lead = lead_complet(self.company, gps_lat=None, gps_lng=None)
        self.lien = QuestionnaireLien.objects.create(
            company=self.company, lead=self.lead, questions={'gps': True})

    def test_get_interne_meme_page_marquee_et_sans_aucune_trace(self):
        avant = LeadActivity.objects.filter(lead=self.lead).count()
        res = self.client.get(PUBLIC.format(self.lien.token_interne))
        self.assertEqual(res.status_code, 200, res.content)
        data = res.json()
        self.assertTrue(data['interne'])
        self.assertIn('gps', data['sections'])
        # Rien n'a bougé : ni chatter, ni progression, ni horodatage.
        self.assertEqual(
            LeadActivity.objects.filter(lead=self.lead).count(), avant)
        self.lien.refresh_from_db()
        self.assertEqual(self.lien.sections_repondues, {})
        self.assertIsNone(self.lien.derniere_reponse_at)

    def test_post_interne_refuse_et_n_ecrit_rien(self):
        res = self.client.post(
            PUBLIC.format(self.lien.token_interne),
            data=json.dumps({'section': 'gps',
                             'reponses': {'gps_lat': 30.0, 'gps_lng': -9.0}}),
            content_type='application/json')
        self.assertEqual(res.status_code, 403, res.content)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.gps_lat)
        self.lien.refresh_from_db()
        self.assertEqual(self.lien.sections_repondues, {})
        self.assertIsNone(self.lien.derniere_reponse_at)


# ── Base d'URL publique (revue critique 25/08/2026, finding #6) ───────────

class UrlPubliqueTests(TestCase):
    """``url_publique`` est la SEULE convention d'URL du questionnaire, et
    elle part TOUJOURS du site public — jamais de l'hôte de la requête."""

    def test_base_prise_sur_le_site_public(self):
        with self.settings(PUBLIC_SITE_URL='https://exemple-site.ma'):
            self.assertEqual(
                quest.url_publique('AbC'),
                'https://exemple-site.ma/questionnaire/AbC/')

    def test_barre_finale_du_reglage_jamais_doublee(self):
        with self.settings(PUBLIC_SITE_URL='https://exemple-site.ma/'):
            self.assertEqual(
                quest.url_publique('AbC'),
                'https://exemple-site.ma/questionnaire/AbC/')

    def test_reglage_vide_replie_sur_site_url_jamais_une_url_relative(self):
        """Un déploiement qui n'a configuré que ``SITE_URL`` continue de
        produire un lien ABSOLU — jamais ``/questionnaire/...`` tout court."""
        with self.settings(PUBLIC_SITE_URL='',
                           SITE_URL='https://repli-site.ma'):
            self.assertEqual(
                quest.url_publique('AbC'),
                'https://repli-site.ma/questionnaire/AbC/')

    def test_request_est_ignore_meme_quand_il_est_fourni(self):
        """La signature reste tolérante pour les appelants historiques, mais
        aucun hôte entrant ne décide plus où pointe le lien."""
        from django.test import RequestFactory
        requete = RequestFactory().get('/', HTTP_HOST='pirate.example')
        with self.settings(PUBLIC_SITE_URL='https://exemple-site.ma'):
            url = quest.url_publique('AbC', request=requete)
        self.assertEqual(url, 'https://exemple-site.ma/questionnaire/AbC/')
