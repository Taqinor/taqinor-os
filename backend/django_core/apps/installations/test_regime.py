"""Tests N43 — suggestion configurable du régime loi 82-21."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.events import devis_accepted

from apps.crm.models import Client, Lead
from apps.records.models import Attachment
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis

from apps.installations.models import (
    Installation, Intervention, InterventionPreparation, Reserve,
    ShotListSlot,
)
from apps.installations.regime import suggest_regime_8221, suggest_for_company
from apps.installations.services import create_installation_from_devis
from apps.installations.tests import make_company, auth, make_accepted_devis

User = get_user_model()
BASE = '/api/django/installations/chantiers/'


class TestSuggestRegimePure(TestCase):
    """Cœur pur de la suggestion (sans Django/DB)."""

    def test_small_is_declaration(self):
        self.assertEqual(suggest_regime_8221(6.5), 'declaration_bt')
        self.assertEqual(suggest_regime_8221(10.99), 'declaration_bt')

    def test_medium_is_accord(self):
        self.assertEqual(suggest_regime_8221(11), 'accord_raccordement')
        self.assertEqual(suggest_regime_8221(500), 'accord_raccordement')
        self.assertEqual(suggest_regime_8221(1000), 'accord_raccordement')

    def test_large_is_autorisation_from_5_mw(self):
        # CIQ613 — seuil sourcé (décret 2.25.100 art. 5, 18) : autorisation
        # à partir de 5 MW ; 1 à 5 MW = accord de raccordement.
        self.assertEqual(suggest_regime_8221(1000.01), 'accord_raccordement')
        self.assertEqual(suggest_regime_8221(2500), 'accord_raccordement')
        self.assertEqual(suggest_regime_8221(5000), 'autorisation_anre')

    def test_industriel_inconnu_a_qualifier(self):
        # CIQ613 — jamais « non concerné » par défaut pour un C&I.
        self.assertEqual(
            suggest_regime_8221(None, type_installation='industriel'),
            'a_qualifier')
        self.assertEqual(suggest_regime_8221(None), 'non_concerne')

    def test_puissance_des_onduleurs_retenue(self):
        # Décision du fondateur (02/12/2026) : la plus petite des deux
        # puissances (panneaux, onduleurs) ; la seule connue à défaut.
        self.assertEqual(suggest_regime_8221(8, kw_ac=12),
                         'declaration_bt')
        self.assertEqual(suggest_regime_8221(20.59, kw_ac=20),
                         'accord_raccordement')
        self.assertEqual(suggest_regime_8221(12.07, kw_ac=10),
                         'declaration_bt')
        self.assertEqual(suggest_regime_8221(12), 'accord_raccordement')

    def test_mt_sous_seuil_a_qualifier(self):
        self.assertEqual(
            suggest_regime_8221(8, niveau='mt', type_installation='industriel'),
            'a_qualifier')

    def test_libelles_sans_seuil_ni_anre(self):
        labels = dict(Installation.Regime8221.choices)
        self.assertEqual(labels['declaration_bt'], 'Déclaration')
        self.assertEqual(labels['accord_raccordement'],
                         'Accord de raccordement')
        self.assertEqual(labels['autorisation_anre'], 'Autorisation (ministère)')
        self.assertEqual(labels['a_qualifier'], 'À qualifier')
        for label in labels.values():
            self.assertNotIn('ANRE', label)
            # Aucun seuil dans un libellé (l'article de loi reste permis).
            self.assertNotRegex(label, r'kW|MW|[<>]')

    def test_unknown_is_non_concerne(self):
        self.assertEqual(suggest_regime_8221(None), 'non_concerne')
        self.assertEqual(suggest_regime_8221(0), 'non_concerne')
        self.assertEqual(suggest_regime_8221('pas un nombre'), 'non_concerne')

    def test_custom_thresholds(self):
        # Seuil déclaration relevé à 20 kWc → 15 kWc retombe en déclaration.
        self.assertEqual(
            suggest_regime_8221(15, seuil_declaration=20, seuil_anre=1000),
            'declaration_bt')


class TestRegimeOnChantierCreation(TestCase):
    def setUp(self):
        self.company = make_company(slug='reg-co', nom='Reg Co')
        self.user = User.objects.create_user(
            username='reg_user', password='x', role_legacy='responsable',
            company=self.company)

    def test_creation_sets_suggested_regime(self):
        # make_accepted_devis → etude_params puissance 7.2 kWc → déclaration.
        devis, _client, _lead = make_accepted_devis(self.company)
        inst, created = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertTrue(created)
        self.assertEqual(inst.regime_8221, 'declaration_bt')

    def test_company_thresholds_applied(self):
        from apps.parametres.models import CompanyProfile
        prof = CompanyProfile.get(company=self.company)
        prof.seuil_regime_declaration_kwc = Decimal('5')  # 7.2 > 5 → accord
        prof.save()
        self.assertEqual(
            suggest_for_company(Decimal('7.2'), self.company),
            'accord_raccordement')


class TestRegimeSuggestionEndpoint(TestCase):
    def setUp(self):
        self.company = make_company(slug='reg-ep-co', nom='Reg EP Co')
        self.user = User.objects.create_user(
            username='reg_ep_user', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)

    def test_endpoint_returns_suggestion(self):
        url = '/api/django/installations/chantiers/regime-suggestion/'
        r = self.api.get(url, {'kwc': '6'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['code'], 'declaration_bt')
        self.assertIn('label', r.data)
        r2 = self.api.get(url, {'kwc': '300'})
        self.assertEqual(r2.data['code'], 'accord_raccordement')
        r3 = self.api.get(url, {'kwc': '5000'})
        self.assertEqual(r3.data['code'], 'autorisation_anre')

    def test_endpoint_kwc_illisible_400(self):
        """ERR-ENF11-FUZZ-INSTALLATIONS — ``kwc``/``kw_ac`` non numériques :
        400 nommant le paramètre (ils étaient lus comme « inconnu »)."""
        url = '/api/django/installations/chantiers/regime-suggestion/'
        for params, champ in (({'kwc': 'abc'}, 'kwc'),
                              ({'kwc': '5', 'kw_ac': 'x'}, 'kw_ac')):
            r = self.api.get(url, params)
            self.assertEqual(r.status_code, 400, r.data)
            self.assertIn(champ, r.data)

    def test_endpoint_parametres_publies_lus_strictement(self):
        # api-fuzz full : nombre >= 0 et énumérations publiés = lus (« false »,
        # un négatif, un niveau/type inconnu étaient acceptés en silence).
        url = '/api/django/installations/chantiers/regime-suggestion/'
        for params, champ in (
                ({'kwc': 'false'}, 'kwc'), ({'kwc': '-1'}, 'kwc'),
                ({'kwc': '1_0'}, 'kwc'), ({'kw_ac': '-0.5'}, 'kw_ac'),
                ({'hors_reseau': 'garbage'}, 'hors_reseau'),
                ({'niveau': 'xx'}, 'niveau'),
                ({'type_installation': 'xx'}, 'type_installation')):
            r = self.api.get(url, params)
            self.assertEqual(r.status_code, 400, (params, r.content))
            self.assertIn(champ, r.json())
        r = self.api.get(url, {'kwc': '', 'niveau': 'bt', 'hors_reseau': 'non',
                               'type_installation': 'residentiel'})
        self.assertEqual(r.status_code, 200, r.content)

    def test_endpoint_kw_ac_et_type(self):
        url = '/api/django/installations/chantiers/regime-suggestion/'
        # 12 kWc derrière 10 kW d'onduleur : la plus petite des deux, 10 kW.
        r = self.api.get(url, {'kwc': '12', 'kw_ac': '10'})
        self.assertEqual(r.data['code'], 'declaration_bt')
        r2 = self.api.get(url, {'type_installation': 'industriel'})
        self.assertEqual(r2.data['code'], 'a_qualifier')
        self.assertEqual(r2.data['label'], 'À qualifier')

    def test_serializer_exposes_regime_suggere(self):
        devis, _client, _lead = make_accepted_devis(
            self.company, with_lead=False)
        devis.etude_params = {'puissance_kwc': 250}
        devis.save()
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        r = self.api.get(
            f'/api/django/installations/chantiers/{inst.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            Installation.objects.get(pk=inst.id).regime_8221,
            'accord_raccordement')
        self.assertEqual(r.data['regime_suggere']['code'], 'accord_raccordement')


class TestRegimeHorsReseauAGR602(TestCase):
    """AGR602 — loi 82-21, art. 3 : toute installation non raccordée relève
    d'une déclaration, sans seuil de puissance."""

    def setUp(self):
        self.company = make_company(slug='reg-hr-co', nom='Reg HR Co')
        self.user = User.objects.create_user(
            username='reg_hr_user', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)

    def test_pure_hors_reseau_any_power(self):
        for kwc in (None, 0, 5, 10.65, 42, 5000):
            self.assertEqual(
                suggest_regime_8221(kwc, hors_reseau=True),
                'declaration_hors_reseau')
        # Sans le drapeau : comportement historique octet-identique.
        self.assertEqual(suggest_regime_8221(10.65), 'declaration_bt')
        self.assertEqual(suggest_regime_8221(42), 'accord_raccordement')

    def test_agricole_devis_gives_hors_reseau_chantier(self):
        # 15 panneaux de 710 W = 10,65 kWc ; devis agricole accepté.
        devis, _client, lead = make_accepted_devis(self.company)
        lead.type_installation = 'agricole'
        lead.save()
        devis.mode_installation = 'agricole'
        devis.etude_params = {'puissance_kwc': 15 * 0.71}
        devis.save()
        inst, created = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertTrue(created)
        self.assertEqual(inst.type_installation, 'agricole')
        self.assertEqual(inst.regime_8221, 'declaration_hors_reseau')
        self.assertEqual(inst.raccordement_reseau, 'hors_reseau')
        r = self.api.get(f'/api/django/installations/chantiers/{inst.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            r.data['regime_suggere']['code'], 'declaration_hors_reseau')

    def test_agricole_switched_to_raccorde_gets_kwc_suggestion(self):
        devis, _client, _lead = make_accepted_devis(self.company)
        devis.mode_installation = 'agricole'
        devis.etude_params = {'puissance_kwc': 42}
        devis.save()
        inst, _ = create_installation_from_devis(
            devis, self.user, self.company)
        r = self.api.patch(
            f'/api/django/installations/chantiers/{inst.id}/',
            {'raccordement_reseau': 'raccorde'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(
            r.data['regime_suggere']['code'], 'accord_raccordement')

    def test_residentiel_and_industriel_unchanged(self):
        devis, _client, _lead = make_accepted_devis(self.company)
        inst, _ = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertEqual(inst.regime_8221, 'declaration_bt')
        self.assertIsNone(inst.raccordement_reseau)
        devis2, _c, _l = make_accepted_devis(self.company, with_lead=False)
        devis2.mode_installation = 'industriel'
        devis2.etude_params = {'puissance_kwc': 250}
        devis2.save()
        inst2, _ = create_installation_from_devis(
            devis2, self.user, self.company)
        self.assertEqual(inst2.regime_8221, 'accord_raccordement')
        self.assertIsNone(inst2.raccordement_reseau)

    def test_endpoint_hors_reseau(self):
        url = '/api/django/installations/chantiers/regime-suggestion/'
        r = self.api.get(url, {'kwc': '10', 'hors_reseau': '1'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['code'], 'declaration_hors_reseau')
        r2 = self.api.get(url, {'kwc': '10'})
        self.assertEqual(r2.data['code'], 'declaration_bt')


class TestRegimeCIQ613(TestCase):
    """CIQ613 — chantier C&I : régime du noyau sourcé, « à qualifier » au lieu
    de « non concerné », gate dossier bloqué tant que le régime est inconnu."""

    def setUp(self):
        self.company = make_company(slug='reg-ciq613', nom='Reg CIQ613')
        self.user = User.objects.create_user(
            username='reg_ciq613', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth(self.user)

    def _devis_industriel(self, etude):
        devis, _client, lead = make_accepted_devis(self.company)
        lead.type_installation = 'industriel'
        lead.save()
        devis.mode_installation = 'industriel'
        devis.etude_params = etude
        devis.save()
        return devis

    def test_industriel_1200_kwc_accord(self):
        devis = self._devis_industriel({'puissance_kwc': 1200})
        inst, created = create_installation_from_devis(
            devis, self.user, self.company)
        self.assertTrue(created)
        self.assertEqual(inst.regime_8221, 'accord_raccordement')

    def test_industriel_puissance_inconnue_a_qualifier_et_gate(self):
        from apps.installations.services import (
            RAISON_REGIME_A_QUALIFIER, _gate_check_dossier)
        devis = self._devis_industriel({})
        devis.lead.taille_souhaitee_kwc = None
        devis.lead.save()
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        self.assertEqual(inst.regime_8221, 'a_qualifier')
        self.assertEqual(_gate_check_dossier(inst), RAISON_REGIME_A_QUALIFIER)
        # Même un statut « approuvé » saisi ne franchit pas un régime inconnu.
        inst.dossier_statut = Installation.DossierStatut.APPROUVE
        self.assertEqual(_gate_check_dossier(inst), RAISON_REGIME_A_QUALIFIER)
        r = self.api.get(f'/api/django/installations/chantiers/{inst.id}/')
        self.assertEqual(r.data['regime_suggere']['code'], 'a_qualifier')

    def test_kw_ac_des_onduleurs_de_la_nomenclature(self):
        from apps.stock.models import Produit
        from apps.stock.models_fiche_technique import FicheTechnique
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau', sku='OND-613',
            prix_vente=Decimal('1000'), quantite_stock=5)
        FicheTechnique.objects.create(
            company=self.company, produit=onduleur, type_fiche='onduleur',
            ond_ac_kw=Decimal('5'))
        devis = self._devis_industriel({'puissance_kwc': 15})
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        inst.bom = [{'produit_id': onduleur.id, 'designation': 'Onduleur',
                     'quantite': 2, 'marque': None}]
        inst.save()
        r = self.api.get(f'/api/django/installations/chantiers/{inst.id}/')
        # Onduleurs : 2 × 5 kW AC = 10 kW, sous les 15 kWc des panneaux : la
        # plus petite des deux est retenue → déclaration (les kWc seuls
        # auraient donné l'accord : la nomenclature est bien lue).
        self.assertEqual(r.data['regime_suggere']['code'],
                         'declaration_bt')

    def test_residentiel_identique(self):
        devis, _client, _lead = make_accepted_devis(self.company)
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        self.assertEqual(inst.regime_8221, 'declaration_bt')

    def test_residentiel_12_kwc_derriere_un_onduleur_de_10_kw_declaration(self):
        # Décision du fondateur (02/12/2026), tout marché : 12 kWc de panneaux
        # derrière un onduleur de 10 kW (nomenclature gelée du devis) =
        # déclaration ; les kWc seuls auraient donné l'accord.
        from apps.stock.models_fiche_technique import FicheTechnique
        onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau 10 kW', sku='OND-0212',
            prix_vente=Decimal('1000'), quantite_stock=5)
        FicheTechnique.objects.create(
            company=self.company, produit=onduleur, type_fiche='onduleur',
            ond_ac_kw=Decimal('10'))
        devis, _client, _lead = make_accepted_devis(self.company)
        devis.etude_params = {'puissance_kwc': 12}
        devis.save()
        LigneDevis.objects.create(
            devis=devis, produit=onduleur, designation=onduleur.nom,
            quantite=Decimal('1'), prix_unitaire=Decimal('1000'))
        inst, _ = create_installation_from_devis(devis, self.user, self.company)
        self.assertEqual(inst.type_installation, 'residentiel')
        self.assertEqual(inst.regime_8221, 'declaration_bt')


# APRF37 (C-APRF-016) — la LISTE de chantiers sert regime_suggere/calepinage/dossier_8221_resume à
# `null` (enfant d'un ListSerializer) ; le DÉTAIL les sert inchangés ; budget de requêtes plat.
LIGNES = 11


class ChantiersListeBlocsDetailTests(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='co-aprf37', defaults={'nom': 'Co APRF37'})
        self.user = User.objects.create_user(
            username='resp-aprf37', password='x', company=self.company,
            role_legacy='responsable')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        self.produits = [
            Produit.objects.create(
                company=self.company, nom=f'Produit {i}', sku=f'AP37-{i}',
                prix_vente=Decimal('100'), quantite_stock=100)
            for i in range(LIGNES)]
        self.n = 0

    def _chantier(self):
        self.n += 1
        client = Client.objects.create(
            company=self.company, nom=f'Site{self.n}', prenom='Client',
            email=f'aprf37-{self.n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom=f'Site{self.n}', prenom='Client',
            stage='SIGNED', type_installation='residentiel')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-AP37-{self.n}',
            client=client, lead=lead, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20'), mode_installation='residentiel')
        for produit in self.produits:
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=Decimal('2'), prix_unitaire=Decimal('100'))
        devis_accepted.send(sender=None, devis=devis, user=self.user,
                            ancien_statut='envoye')
        return Installation.objects.get(devis=devis)

    def _requetes_liste(self):
        with CaptureQueriesContext(connection) as ctx:
            r = self.api.get(BASE, {'page_size': 50})
        self.assertEqual(r.status_code, 200)
        self.sql = [q['sql'] for q in ctx.captured_queries]
        return len(ctx), r

    def test_budget_de_la_liste_identique_a_deux_tailles(self):
        for _ in range(3):
            self._chantier()
        self._requetes_liste()  # échauffement (caches de session, société)
        petit, _ = self._requetes_liste()
        for _ in range(5):
            self._chantier()
        grand, _ = self._requetes_liste()
        self.assertEqual(petit, grand)

    def test_blocs_de_detail_nuls_en_liste_et_servis_au_detail(self):
        chantier = self._chantier()
        _, r = self._requetes_liste()
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        ligne = next(x for x in rows if x['id'] == chantier.id)
        for cle in ('regime_suggere', 'calepinage', 'dossier_8221_resume'):
            self.assertIn(cle, ligne)
            self.assertIsNone(ligne[cle], cle)
        detail = self.api.get(f'{BASE}{chantier.id}/')
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(set(detail.data['regime_suggere']), {'code', 'label'})
        self.assertIsInstance(detail.data['dossier_8221_resume'], dict)
        self.assertIn('calepinage', detail.data)

    def _chantier_aux_interventions(self, nb=11):
        """ERR-APRF37-INTERVENTIONS-IMBRIQUEES — un chantier portant `nb`
        interventions (technicien, équipe, préparation 1 sur 2, réserve ouverte
        1 sur 3, photo du créneau obligatoire 1 sur 4). Renvoie
        {id intervention: (photos obligatoires manquantes, réserves ouvertes)}."""
        self.n += 1
        chantier = Installation.objects.create(
            company=self.company, reference=f'APRF37-INT-{self.n}',
            statut=Installation.Statut.EN_COURS)
        ct = ContentType.objects.get_for_model(Intervention)
        attendu = {}
        for k in range(nb):
            interv = Intervention.objects.create(
                company=self.company, installation=chantier,
                type_intervention=Intervention.Type.POSE,
                statut=Intervention.Statut.PRETE, technicien=self.user)
            interv.equipe.add(self.user)
            if k % 2 == 0:
                InterventionPreparation.objects.create(
                    company=self.company, intervention=interv)
            if k % 3 == 0:
                Reserve.objects.create(
                    company=self.company, intervention=interv,
                    description='Reprise', statut=Reserve.Statut.OUVERTE)
            if k % 4 == 0:
                Attachment.objects.create(
                    company=self.company, content_type=ct,
                    object_id=interv.id, file_key=f'aprf37/{interv.id}',
                    filename='slot:avant|toit.jpg')
            attendu[interv.id] = (0 if k % 4 == 0 else 1,
                                  1 if k % 3 == 0 else 0)
        return attendu

    def test_interventions_imbriquees_budget_identique_5_et_10_chantiers(self):
        """ROUGE avant le correctif : 4 requêtes par intervention imbriquée
        (préparation, société, pièces jointes, réserves) — 9 requêtes pour 5
        chantiers de 11 interventions, 231 pour 10."""
        ShotListSlot.objects.create(
            company=self.company, cle='avant', libelle='Avant travaux',
            phase='avant', obligatoire=True, ordre=0)
        attendu = {}
        for _ in range(5):
            attendu.update(self._chantier_aux_interventions())
        self._requetes_liste()  # échauffement (caches de session, société)
        cinq, _ = self._requetes_liste()
        for _ in range(5):
            attendu.update(self._chantier_aux_interventions())
        dix, r = self._requetes_liste()
        self.assertEqual(cinq, dix)
        table = Attachment._meta.db_table
        self.assertEqual(sum(1 for s in self.sql if table in s), 1)
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        servi = {
            interv['id']: (interv['photos_obligatoires_manquantes'],
                           interv['reserves_ouvertes'])
            for chantier in rows for interv in chantier['interventions']}
        self.assertEqual(servi, attendu)

    def test_sans_creneau_obligatoire_aucune_requete_pieces_jointes(self):
        ShotListSlot.objects.create(
            company=self.company, cle='avant', libelle='Avant travaux',
            phase='avant', obligatoire=False, ordre=0)
        self._chantier_aux_interventions(3)
        self._requetes_liste()
        table = Attachment._meta.db_table
        self.assertEqual(sum(1 for s in self.sql if table in s), 0)

    def test_liste_pente_nulle_chantiers_complets_5_et_25(self):
        """ERR-PERF-SAV-REPORTING-N1 — APRF42 mesure 9 → 17 sur la liste des
        chantiers : garde de pente sur des chantiers COMPLETS (client, lead,
        devis accepté, nomenclature, une intervention chacun). Les niveaux de
        préchargement ne tirent leur requête que s'ils ont des lignes (marche
        constante) ; une requête PAR chantier ferait échouer ce test."""
        def lot(nb):
            for _ in range(nb):
                Intervention.objects.create(
                    company=self.company, installation=self._chantier(),
                    type_intervention=Intervention.Type.POSE,
                    statut=Intervention.Statut.PRETE, technicien=self.user)
        lot(5)
        self._requetes_liste()  # échauffement (caches de session, société)
        cinq, _ = self._requetes_liste()
        lot(20)
        vingt_cinq, r = self._requetes_liste()
        rows = r.data['results'] if isinstance(r.data, dict) else r.data
        self.assertEqual(len(rows), 25)
        self.assertLessEqual(abs(vingt_cinq - cinq), 1, (cinq, vingt_cinq))
