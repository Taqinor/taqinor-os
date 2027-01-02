"""ADEV21 (C-ADEV-025) — la portée équipe (``core/scoping.scope_queryset``,
mêmes ``owner_fields`` que ``DevisViewSet``) s'applique à
``LigneDevisViewSet`` et aux aperçus ``etude-ci`` / ``etude-pompage``.

Un Commercial de portée ``team`` (rôle canonique réel, ``records_scope_equipe``,
sans superviseur commun avec l'auteur du brouillon) ne lit ni ne modifie
aucune ligne d'un devis hors de sa portée (404) ; ses propres lignes restent
lisibles et modifiables.

Test-du-test : retirer ``scope_queryset`` de ``LigneDevisViewSet.get_queryset``
⇒ ``test_patch_404_hors_portee`` échoue.
"""
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.entites.models import Entite
from apps.roles.models import Role
from apps.roles.permissions_registre import (
    COMMERCIAL_PERMISSIONS, RESPONSABLE_PERMISSIONS)
from apps.stock.models import Produit
from apps.tiers.models import Tiers
from apps.ventes.domain import pompage
from apps.ventes.models import Devis, LigneDevis
from authentication.models import Company

User = get_user_model()

URL_LIGNES = '/api/django/ventes/devis-lignes/'
URL_POMPAGE = '/api/django/ventes/etude-pompage/preview/'


class PorteeLignesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='ADEV21', slug='adev21-co')
        role_equipe = Role.objects.create(
            company=cls.company, nom='Commercial',
            permissions=RESPONSABLE_PERMISSIONS + ['records_scope_equipe'],
            est_systeme=False)
        cls.commercial = User.objects.create_user(
            username='adev21_com', password='x', role=role_equipe,
            role_legacy='responsable', company=cls.company)
        cls.auteur = User.objects.create_user(
            username='adev21_auteur', password='x',
            role_legacy='responsable', company=cls.company)
        client = Client.objects.create(
            company=cls.company, nom='Client ADEV21',
            email='adev21@example.com')
        cls.devis_autrui = Devis.objects.create(
            company=cls.company, reference='DV-ADEV21-A', client=client,
            created_by=cls.auteur)
        cls.ligne_autrui = LigneDevis.objects.create(
            devis=cls.devis_autrui, designation='Accessoires',
            quantite=1, prix_unitaire=Decimal('1272.73'))
        cls.devis_propre = Devis.objects.create(
            company=cls.company, reference='DV-ADEV21-P', client=client,
            created_by=cls.commercial)
        # Une ligne PRODUIT référence un produit (XSAL14,
        # ``LigneDevisSerializer.validate``) : sans lui, le PATCH de la ligne
        # propre répond 400 « Une ligne produit doit référencer un produit. »
        # avant même la portée testée ici.
        cls.produit = Produit.objects.create(
            company=cls.company, nom='Câble solaire 6 mm²',
            sku='ADEV21-CAB', prix_vente=Decimal('100'))
        cls.ligne_propre = LigneDevis.objects.create(
            devis=cls.devis_propre, produit=cls.produit, designation='Câblage',
            quantite=1, prix_unitaire=Decimal('100'))

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.commercial)

    @staticmethod
    def _ids(resp):
        corps = resp.data
        lignes = corps.get('results', corps) if isinstance(corps, dict) else corps
        return {ligne['id'] for ligne in lignes}

    def test_liste_vide_hors_portee(self):
        resp = self.api.get(URL_LIGNES)
        self.assertEqual(resp.status_code, 200)
        ids = self._ids(resp)
        self.assertNotIn(self.ligne_autrui.pk, ids)
        self.assertIn(self.ligne_propre.pk, ids)
        detail = self.api.get('%s%s/' % (URL_LIGNES, self.ligne_autrui.pk))
        self.assertEqual(detail.status_code, 404)

    def test_patch_404_hors_portee(self):
        resp = self.api.patch(
            '%s%s/' % (URL_LIGNES, self.ligne_autrui.pk),
            {'prix_unitaire': '1.00'}, format='json')
        self.assertEqual(resp.status_code, 404)
        # CLAUSE PERSISTANCE — relue en base : prix inchangé.
        self.ligne_autrui.refresh_from_db()
        self.assertEqual(self.ligne_autrui.prix_unitaire, Decimal('1272.73'))

    def test_apercus_404_hors_portee(self):
        for url in ('/api/django/ventes/etude-ci/preview/',
                    '/api/django/ventes/etude-pompage/preview/'):
            resp = self.api.post(url, {'devis': self.devis_autrui.pk},
                                 format='json')
            self.assertEqual(resp.status_code, 404, url)

    def _codes(self, compte, devis):
        """Statuts de (lecture du devis, aperçu C&I, aperçu pompage)."""
        api = APIClient()
        api.force_authenticate(compte)
        return (
            api.get('/api/django/ventes/devis/%s/' % devis.pk).status_code,
            *(api.post(url, {'devis': devis.pk}, format='json').status_code
              for url in ('/api/django/ventes/etude-ci/preview/', URL_POMPAGE)))

    def test_apercus_ouverts_au_responsable_du_lead(self):
        """Qui peut ouvrir le devis d'un collègue sur SON lead en voit l'étude."""
        Devis.objects.filter(pk=self.devis_autrui.pk).update(
            lead=self._lead(self.commercial))
        self.assertEqual(self._codes(self.commercial, self.devis_autrui),
                         (200, 200, 200))

    def test_apercus_fermes_a_qui_ne_lit_pas_le_devis(self):
        lead = self._lead(self.auteur)
        Devis.objects.filter(pk=self.devis_autrui.pk).update(lead=lead)
        self.assertEqual(self._codes(self.commercial, self.devis_autrui),
                         (404, 404, 404))
        # Autre société : même « voit tout », rien.
        autre = Company.objects.create(nom='ADEV21 B', slug='adev21-b')
        etranger = User.objects.create_user(
            username='adev21_etr', password='x', role_legacy='admin',
            company=autre)
        self.assertEqual(self._codes(etranger, self.devis_autrui),
                         (404, 404, 404))
        # Un rôle sans aucun droit du module Ventes ne lit pas les devis (403),
        # même responsable du lead : ses aperçus n'en disent rien (404).
        sans_ventes = User.objects.create_user(
            username='adev21_sv', password='x', role_legacy='normal',
            company=self.company, role=Role.objects.create(
                company=self.company, nom='Magasin',
                permissions=['stock_voir'], est_systeme=False))
        lead.owner = sans_ventes
        lead.save(update_fields=['owner'])
        self.assertEqual(self._codes(sans_ventes, self.devis_autrui),
                         (403, 404, 404))

    def _portes(self, compte, devis):
        """Ce que chaque porte répond à ``compte`` : d'abord la référence
        (lire le devis, modifier son en-tête), puis les portes."""
        api = APIClient()
        api.force_authenticate(compte)
        v = '/api/django/ventes/'
        fiche = '%sdevis/%s/' % (v, devis.pk)
        horaire = api.post(v + 'etude-horaire/preview/',
                           {'devis': devis.pk}, format='json')
        self.assertEqual(horaire.status_code, 200, horaire.content[:300])
        # Cet aperçu-ci n'a pas de refus : il chiffre sans le devis.
        with mock.patch('apps.ventes.economie_ci.reglages_au_niveau_du_devis',
                        return_value=True) as niveau:
            api.post(v + 'economie-ci/preview/', {'devis': devis.pk},
                     format='json')
        return {
            'lire': api.get(fiche).status_code,
            'modifier': api.patch(fiche, {'note': 'x'},
                                  format='json').status_code,
            'horaire': 'Devis introuvable' not in horaire.content.decode(),
            'economie': niveau.called,
            'schema': api.get(fiche + 'schema-unifilaire/',
                              {'format': 'json'}).status_code,
            'declaration': api.get(
                fiche + 'declaration-raccordement/').status_code,
            # 409 : la porte est passée, c'est le devis (résidentiel) qui
            # ne s'y prête pas.
            'reviser': api.post(v + 'etude-ci/reviser-apres-visite/',
                                {'devis': devis.pk}, format='json').status_code,
            'recomposer': api.post(
                v + 'etude-ci/recomposer-batteries/',
                {'devis': devis.pk, 'nb_batteries': 1},
                format='json').status_code,
        }

    @staticmethod
    def _attendu(lire, modifier):
        ouvert = lire == 200
        return {
            'lire': lire, 'modifier': modifier,
            'horaire': ouvert, 'economie': ouvert,
            'schema': 200 if ouvert else 404,
            'declaration': lire,
            'reviser': 409 if modifier == 200 else modifier,
            'recomposer': 409 if modifier == 200 else modifier}

    def _compte(self, nom, permissions, company=None):
        company = company or self.company
        return User.objects.create_user(
            username=nom, password='x', role_legacy='responsable',
            company=company, role=Role.objects.create(
                company=company, nom=nom, permissions=permissions,
                est_systeme=False))

    def test_portes_responsable_du_lead(self):
        Devis.objects.filter(pk=self.devis_autrui.pk).update(
            lead=self._lead(self.commercial))
        self.assertEqual(self._portes(self.commercial, self.devis_autrui),
                         self._attendu(200, 200))

    def test_portes_hors_portee_et_autre_societe(self):
        Devis.objects.filter(pk=self.devis_autrui.pk).update(
            lead=self._lead(self.auteur))
        self.assertEqual(self._portes(self.commercial, self.devis_autrui),
                         self._attendu(404, 404))
        autre = Company.objects.create(nom='ADEV21 C', slug='adev21-c')
        etranger = User.objects.create_user(
            username='adev21_etr2', password='x', role_legacy='admin',
            company=autre)
        self.assertEqual(self._portes(etranger, self.devis_autrui),
                         self._attendu(404, 404))

    def test_portes_sans_droit_ventes(self):
        compte = self._compte('adev21_mag', ['stock_voir', 'stock_modifier'])
        Devis.objects.filter(pk=self.devis_autrui.pk).update(
            lead=self._lead(compte))
        self.assertEqual(self._portes(compte, self.devis_autrui),
                         self._attendu(403, 403))

    def test_portes_lire_n_est_pas_modifier(self):
        compte = self._compte('adev21_lec', ['ventes_voir', 'ventes_creer'])
        self.assertEqual(self._portes(compte, self.devis_autrui),
                         self._attendu(200, 403))

    def test_portes_compte_plateforme_sans_societe(self):
        """Le super-utilisateur sans société lit tout, comme sur la fiche."""
        plateforme = User.objects.create_superuser(
            username='adev21_root', password='x', email='r@example.com')
        User.objects.filter(pk=plateforme.pk).update(company=None)
        plateforme.refresh_from_db()
        obtenu = self._portes(plateforme, self.devis_autrui)
        self.assertEqual(obtenu, self._attendu(200, 200))

    def test_portes_portee_soi(self):
        """Portée « les siens » : le devis d'un collègue reste introuvable."""
        compte = self._compte(
            'adev21_soi', RESPONSABLE_PERMISSIONS + ['records_scope_soi'])
        self.assertEqual(self._portes(compte, self.devis_autrui),
                         self._attendu(404, 404))
        Devis.objects.filter(pk=self.devis_autrui.pk).update(created_by=compte)
        self.assertEqual(self._portes(compte, self.devis_autrui),
                         self._attendu(200, 200))

    def test_portes_perimetre_d_entites(self):
        ent_a, ent_b = (Entite.objects.create(
            company=self.company, nom=n, code=n) for n in 'AB')
        compte = self._compte('adev21_ent', RESPONSABLE_PERMISSIONS)
        compte.role.entites_visibles.set([ent_a])
        for entite, code in ((ent_b, 404), (ent_a, 200)):
            with self.subTest(entite=entite.nom):
                Devis.objects.filter(pk=self.devis_autrui.pk).update(
                    entite=entite)
                self.assertEqual(self._portes(compte, self.devis_autrui),
                                 self._attendu(code, code))

    def test_portes_devis_archive(self):
        """Archivé : les portes suivent la fiche, ouverte comme fermée."""
        Devis.objects.filter(pk=self.devis_autrui.pk).update(is_active=False)
        for compte in (self._compte('adev21_arc', RESPONSABLE_PERMISSIONS),
                       self.commercial):
            with self.subTest(compte=compte.username):
                obtenu = self._portes(compte, self.devis_autrui)
                lire = obtenu['lire']
                self.assertEqual(lire, 404 if compte == self.commercial
                                 else 200)
                attendu = self._attendu(lire, obtenu['modifier'])
                if lire == 200:  # le refus d'état (409) n'est pas un accès
                    attendu.update(reviser=409, recomposer=409)
                self.assertEqual(obtenu, attendu)

    def test_portes_compte_portail_et_anonyme(self):
        """Ni un compte portail ni un anonyme ne passe une seule porte : même
        doté d'un rôle interne, le portail ne modifie pas le devis (403 ou 404)."""
        portail = self._compte('adev21_por', RESPONSABLE_PERMISSIONS)
        User.objects.filter(pk=portail.pk).update(
            portee='portail_client',
            portail_client_id=self.devis_autrui.client_id)
        portail.refresh_from_db()
        v = '/api/django/ventes/'
        api = APIClient()
        api.force_authenticate(portail)
        self.assertIn(api.patch(
            '%sdevis/%s/' % (v, self.devis_autrui.pk), {'note': 'x'},
            format='json').status_code, {403, 404})
        for nom, compte, refus in (('portail', portail, {403, 404}),
                                   ('anonyme', None, {401, 403})):
            api = APIClient()
            if compte is not None:
                api.force_authenticate(compte)
            for url in ('etude-horaire/preview/', 'economie-ci/preview/',
                        'etude-ci/preview/', 'etude-pompage/preview/',
                        'etude-ci/reviser-apres-visite/',
                        'etude-ci/recomposer-batteries/'):
                with self.subTest(compte=nom, porte=url):
                    resp = api.post(v + url, {
                        'devis': self.devis_autrui.pk, 'nb_batteries': 1},
                        format='json')
                    self.assertIn(resp.status_code, refus)

    def test_portes_d_ecriture_devis_ci_envoye(self):
        """Un devis industriel ENVOYÉ : qui ne peut pas le modifier n'en
        change rien et n'apprend rien de son état."""
        Devis.objects.filter(pk=self.devis_autrui.pk).update(
            mode_installation='industriel', statut=Devis.Statut.ENVOYE)
        lecteur = self._compte('adev21_lec2', ['ventes_voir', 'ventes_creer'])
        avant = Devis.objects.values().get(pk=self.devis_autrui.pk)
        nombre = Devis.objects.count()
        for compte, code in ((self.commercial, 404), (lecteur, 403)):
            obtenu = self._portes(compte, self.devis_autrui)
            self.assertEqual(
                [obtenu[p] for p in ('modifier', 'reviser', 'recomposer')],
                [code] * 3, compte.username)
        self.assertEqual(Devis.objects.values().get(pk=self.devis_autrui.pk),
                         avant)
        self.assertEqual(Devis.objects.count(), nombre)

    def test_identifiant_de_devis_non_fini(self):
        """``1e999`` se lit « infini » : 400, jamais une erreur 500."""
        v = '/api/django/ventes/'
        for url in ('etude-horaire/preview/', 'economie-ci/preview/',
                    'etude-ci/preview/', 'etude-pompage/preview/',
                    'etude-ci/reviser-apres-visite/',
                    'etude-ci/recomposer-batteries/'):
            with self.subTest(porte=url):
                resp = self.api.generic(
                    'POST', v + url, '{"devis": 1e999, "nb_batteries": 1}',
                    content_type='application/json')
                self.assertEqual(resp.status_code, 400, resp.content[:300])

    def test_propres_lignes_ok(self):
        url = '%s%s/' % (URL_LIGNES, self.ligne_propre.pk)
        self.assertEqual(self.api.get(url).status_code, 200)
        resp = self.api.patch(url, {'designation': 'Câblage DC'},
                              format='json')
        self.assertEqual(resp.status_code, 200)
        self.ligne_propre.refresh_from_db()
        self.assertEqual(self.ligne_propre.designation, 'Câblage DC')

    # -- AGM11 : le lead de l'apercu pompage est borne a la portee equipe --

    def _lead(self, owner):
        return Lead.objects.create(
            company=self.company, owner=owner, nom='Agri', prenom='Lead',
            telephone='+212600000021', besoin_eau_m3j=Decimal('90'),
            besoin_eau_source='client')

    def _entrees_apercu_pompage(self, lead):
        with mock.patch.object(pompage, 'profils_horaires_site',
                               return_value=None), \
                mock.patch.object(pompage, 'temperatures_du_site',
                                  return_value=None):
            resp = self.api.post(URL_POMPAGE, {'lead': lead.pk},
                                 format='json')
        self.assertEqual(resp.status_code, 200, resp.content[:300])
        return resp.json()['entrees_resolues']

    def test_apercu_pompage_lead_hors_portee_ignore(self):
        # Le lead d'un autre proprietaire est ignore (comme un lead d'une
        # autre societe) : ses donnees (volume d'eau) ne sont pas lues.
        entrees = self._entrees_apercu_pompage(self._lead(self.auteur))
        self.assertNotIn('volume_m3_jour', entrees)

    def test_apercu_pompage_lead_propre_lu(self):
        entrees = self._entrees_apercu_pompage(self._lead(self.commercial))
        self.assertEqual(entrees['volume_m3_jour']['valeur'], 90)
        self.assertEqual(entrees['volume_m3_jour']['provenance']['origine'],
                         'lead')

    # -- ADVS24 : le lead du corps des portes de création, borné à la portée --

    def _corps_atomic(self, lead):
        return {'lead': lead.pk, 'taux_tva': '20.00', 'lignes': [{
            'produit': self.produit.pk, 'designation': 'Câblage',
            'quantite': '1', 'prix_unitaire': '100.00', 'taux_tva': '20'}]}

    def _portes_de_creation(self, lead):
        corps_composition = {'lead': lead.pk, 'nb_panneaux': 8,
                             'panel_watt': 550}
        return {
            'atomic': self.api.post('/api/django/ventes/devis/atomic/',
                                    self._corps_atomic(lead), format='json'),
            'auto': self.api.post('/api/django/ventes/devis/auto/',
                                  {'lead': lead.pk}, format='json'),
            'composition': self.api.post(
                '/api/django/ventes/devis/composition/', corps_composition,
                format='json'),
        }

    def test_lead_d_un_collegue_refuse_aux_trois_portes(self):
        lead = self._lead(self.auteur)
        reponses = self._portes_de_creation(lead)
        # atomic : le 404 d'un id d'une autre société (IdInconnu404Mixin), même
        # corps au pk près : le refus ne dit pas que le lead existe.
        self.assertEqual(reponses['atomic'].status_code, 404,
                         reponses['atomic'].content[:300])
        self.assertIn(str(lead.pk), str(reponses['atomic'].json()['lead']))
        for porte in ('auto', 'composition'):
            with self.subTest(porte=porte):
                self.assertEqual(reponses[porte].status_code, 404,
                                 reponses[porte].content[:300])
                self.assertEqual(reponses[porte].json()['detail'],
                                 'Lead inconnu.')
        # CLAUSE PERSISTANCE — relu en base : aucun devis créé sur ce lead.
        self.assertFalse(Devis.objects.filter(lead=lead).exists())

    def test_auto_par_client_refuse_si_son_lead_est_hors_portee(self):
        client = Client.objects.create(
            company=self.company, nom='Client du collegue',
            email='adv24-collegue@example.com')
        lead = self._lead(self.auteur)
        lead.client = client
        lead.save(update_fields=['client'])
        resp = self.api.post('/api/django/ventes/devis/auto/',
                             {'client': client.pk}, format='json')
        self.assertEqual(resp.status_code, 404, resp.content[:300])
        self.assertFalse(Devis.objects.filter(lead=lead).exists())

    def test_lead_d_une_autre_societe_refuse_comme_avant(self):
        autre = Company.objects.create(nom='ADEV21 B', slug='adev21-co-b')
        lead = Lead.objects.create(
            company=autre, nom='Etranger', prenom='Lead',
            telephone='+212600000022')
        reponses = self._portes_de_creation(lead)
        self.assertEqual(reponses['atomic'].status_code, 404)
        self.assertIn(str(lead.pk), str(reponses['atomic'].json()['lead']))
        self.assertEqual(reponses['auto'].status_code, 404)
        self.assertEqual(reponses['composition'].status_code, 404)

    def test_lead_propre_et_lead_de_l_equipe_atteignent_la_porte(self):
        # Le propriétaire et un responsable de sous-arbre passent la portée.
        role_sous_arbre = Role.objects.create(
            company=self.company, nom='Responsable equipe',
            permissions=RESPONSABLE_PERMISSIONS + ['records_scope_sous_arbre'],
            est_systeme=False)
        responsable = User.objects.create_user(
            username='adev21_resp', password='x', role=role_sous_arbre,
            role_legacy='responsable', company=self.company)
        membre = User.objects.create_user(
            username='adev21_membre', password='x', role_legacy='responsable',
            company=self.company, supervisor=responsable)
        for acteur, proprietaire in ((self.commercial, self.commercial),
                                     (responsable, membre)):
            with self.subTest(acteur=acteur.username):
                self.api.force_authenticate(acteur)
                lead = self._lead(proprietaire)
                resp = self.api.post('/api/django/ventes/devis/atomic/',
                                     self._corps_atomic(lead), format='json')
                self.assertEqual(resp.status_code, 201, resp.content[:300])
                self.assertTrue(Devis.objects.filter(lead=lead).exists())

    def test_lead_en_portee_atteint_auto_et_composition(self):
        """ADVS24 — un lead en portée passe les portes ``/auto`` et
        ``/composition`` (jamais le 404 « Lead inconnu. »), pour un Commercial
        aux ``COMMERCIAL_PERMISSIONS`` canoniques en portée « soi ».

        ECART À SIGNALER (non changé ici) : ``/composition`` répond 200 et
        n'écrit rien (aucun devis), alors que ``/auto`` crée le devis.
        """
        role_soi = Role.objects.create(
            company=self.company, nom='Commercial soi',
            permissions=COMMERCIAL_PERMISSIONS + ['records_scope_soi'],
            est_systeme=False)
        soi = User.objects.create_user(
            username='adev24_soi', password='x', role=role_soi,
            role_legacy='commercial', company=self.company)
        for acteur in (self.commercial, soi):
            with self.subTest(acteur=acteur.username):
                self.api.force_authenticate(acteur)
                lead = self._lead(acteur)
                reponses = self._portes_de_creation(lead)
                for porte in ('auto', 'composition'):
                    self.assertNotEqual(
                        reponses[porte].status_code, 404,
                        (porte, reponses[porte].content[:300]))
                self.assertEqual(reponses['composition'].status_code, 200,
                                 reponses['composition'].content[:300])
                # composition ne persiste rien : seul /auto a pu créer.
                crees_avant = Devis.objects.filter(lead=lead).count()
                self.api.post('/api/django/ventes/devis/composition/',
                              {'lead': lead.pk, 'nb_panneaux': 8,
                               'panel_watt': 550}, format='json')
                self.assertEqual(
                    Devis.objects.filter(lead=lead).count(), crees_avant)


class PorteeFicheApercusTests(TestCase):
    """Un aperçu lit le ``lead`` ou le ``client`` du corps EXACTEMENT quand la
    fiche répond 200 au même compte ; sinon il répond, à l'octet près, ce
    qu'il répond à un identifiant absent (aucun signal d'existence)."""

    V = '/api/django/ventes/'
    FICHES = {'lead': '/api/django/crm/leads/%s/',
              'client': '/api/django/crm/clients/%s/'}
    LECTEURS = {'lead': ('etude-ci', 'etude-horaire', 'etude-pompage'),
                'client': ('etude-pompage',)}
    ABSENT = 2_000_000_000

    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(nom='APF', slug='apf-co')
        cls.collegue = cls._compte('apf_collegue', RESPONSABLE_PERMISSIONS)
        cls.lead = Lead.objects.create(
            company=cls.company, owner=cls.collegue, nom='Agri', prenom='Lead',
            telephone='+212600000077', type_installation='industriel',
            ville='Taroudant', gps_lat=Decimal('30.47'),
            gps_lng=Decimal('-8.87'), besoin_eau_m3j=Decimal('90'),
            besoin_eau_source='client')
        cls.client_crm = Client.objects.create(
            company=cls.company, nom='Ferme', created_by=cls.collegue,
            tiers=Tiers.objects.create(
                company=cls.company, nom='Ferme', ville='Marrakech',
                gps_lat=Decimal('31.63'), gps_lng=Decimal('-7.99')))

    @classmethod
    def _compte(cls, nom, permissions, company=None):
        company = company or cls.company
        return User.objects.create_user(
            username=nom, password='x', role_legacy='responsable',
            company=company, role=Role.objects.create(
                company=company, nom=nom, permissions=permissions,
                est_systeme=False))

    def _apercu(self, api, porte, cle, valeur):
        brut = '{"%s": %s}' % (cle, valeur)
        with mock.patch.object(pompage, 'profils_horaires_site',
                               return_value=None), \
                mock.patch.object(pompage, 'temperatures_du_site',
                                  return_value=None):
            resp = api.generic('POST', '%s%s/preview/' % (self.V, porte), brut,
                               content_type='application/json')
        return resp.status_code, resp.content

    def _verifier(self, compte, cle, attendu):
        """La fiche répond ``attendu`` et chaque aperçu la suit."""
        api = APIClient()
        api.force_authenticate(compte)
        pk = {'lead': self.lead, 'client': self.client_crm}[cle].pk
        fiche = api.get(self.FICHES[cle] % pk)
        self.assertEqual(fiche.status_code, attendu, fiche.content[:300])
        for porte in self.LECTEURS[cle]:
            with self.subTest(compte=compte.username, cle=cle, porte=porte):
                absent = self._apercu(api, porte, cle, self.ABSENT)
                obtenu = self._apercu(api, porte, cle, pk)
                self.assertEqual((absent[0], obtenu[0]), (200, 200))
                self.assertEqual(obtenu != absent, attendu == 200,
                                 obtenu[1][:600])

    def test_portee_equipe_et_soi(self):
        for portee in ('records_scope_equipe', 'records_scope_soi'):
            compte = self._compte(
                'apf_' + portee, RESPONSABLE_PERMISSIONS + [portee])
            for cle in self.FICHES:
                self._verifier(compte, cle, 404)
            Lead.objects.filter(pk=self.lead.pk).update(owner=compte)
            Client.objects.filter(pk=self.client_crm.pk).update(
                created_by=compte)
            for cle in self.FICHES:
                self._verifier(compte, cle, 200)
            Lead.objects.filter(pk=self.lead.pk).update(owner=self.collegue)
            Client.objects.filter(pk=self.client_crm.pk).update(
                created_by=self.collegue)

    def test_role_sans_crm_voir(self):
        """403 sur la fiche, même responsable du lead et auteur du client."""
        compte = self._compte('apf_sans_crm', ['ventes_voir', 'ventes_creer'])
        Lead.objects.filter(pk=self.lead.pk).update(owner=compte)
        Client.objects.filter(pk=self.client_crm.pk).update(created_by=compte)
        for cle in self.FICHES:
            self._verifier(compte, cle, 403)

    def test_client_ouvert_au_sav_sans_crm_voir(self):
        """La fiche client s'ouvre aussi par ``sav_voir`` : l'aperçu de même."""
        compte = self._compte('apf_sav', ['ventes_voir', 'sav_voir'])
        self._verifier(compte, 'client', 200)
        self._verifier(compte, 'lead', 403)

    def test_compte_historique_sans_role(self):
        for legacy, code in (('responsable', 200), ('normal', 403)):
            compte = User.objects.create_user(
                username='apf_' + legacy, password='x', role_legacy=legacy,
                company=self.company)
            for cle in self.FICHES:
                self._verifier(compte, cle, code)

    def test_perimetre_d_entites(self):
        ent_a, ent_b = (Entite.objects.create(
            company=self.company, nom=n, code=n) for n in 'AB')
        compte = self._compte('apf_ent', RESPONSABLE_PERMISSIONS)
        compte.role.entites_visibles.set([ent_a])
        for entite, code in ((ent_b, 404), (ent_a, 200)):
            Lead.objects.filter(pk=self.lead.pk).update(entite=entite)
            self._verifier(compte, 'lead', code)

    def test_autre_societe_et_plateforme(self):
        autre = Company.objects.create(nom='APF B', slug='apf-b')
        etranger = self._compte('apf_etr', RESPONSABLE_PERMISSIONS, autre)
        plateforme = User.objects.create_superuser(
            username='apf_root', password='x', email='r2@example.com')
        User.objects.filter(pk=plateforme.pk).update(company=None)
        plateforme.refresh_from_db()
        for cle in self.FICHES:
            self._verifier(etranger, cle, 404)
            self._verifier(plateforme, cle, 200)

    def test_lead_archive_et_corbeille(self):
        compte = self._compte('apf_arc', RESPONSABLE_PERMISSIONS)
        Lead.objects.filter(pk=self.lead.pk).update(is_archived=True)
        self._verifier(compte, 'lead', 200)
        Lead.all_objects.filter(pk=self.lead.pk).update(is_deleted=True)
        self._verifier(compte, 'lead', 404)

    def test_portail_et_anonyme(self):
        portail = self._compte('apf_por', RESPONSABLE_PERMISSIONS)
        User.objects.filter(pk=portail.pk).update(
            portee='portail_client', portail_client_id=self.client_crm.pk)
        portail.refresh_from_db()
        connecte = APIClient()
        connecte.force_authenticate(portail)
        for api in (connecte, APIClient()):
            for cle, portes in self.LECTEURS.items():
                for porte in portes:
                    with self.subTest(porte=porte, cle=cle):
                        code, _ = self._apercu(api, porte, cle, self.lead.pk)
                        self.assertIn(code, (401, 403))

    def test_identifiant_illisible_comme_absent(self):
        """Ni ``1e999`` (infini) ni un texte ne font une erreur 500."""
        api = APIClient()
        api.force_authenticate(self.collegue)
        for cle, portes in self.LECTEURS.items():
            for porte in portes:
                absent = self._apercu(api, porte, cle, self.ABSENT)
                for valeur in ('1e999', '"abc"', '[1]'):
                    with self.subTest(porte=porte, cle=cle, valeur=valeur):
                        obtenu = self._apercu(api, porte, cle, valeur)
                        if porte == 'etude-horaire':  # corps validé : 400
                            self.assertEqual(obtenu[0], 400)
                        else:
                            self.assertEqual(obtenu, absent)
