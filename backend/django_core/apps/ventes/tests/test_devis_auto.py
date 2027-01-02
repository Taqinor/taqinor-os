"""Copilote — devis AUTOMATIQUE (résidentiel) + garde-fou « toujours auto ».

``build_devis_auto()`` dimensionne un devis résidentiel depuis la fiche lead et
délègue à ``build_devis_from_layout``. L'agent n'a plus d'action de création
VIDE : seule ``ventes.devis.creer_auto`` subsiste, avec les actions d'édition
par chat.

RE-ANCRAGE DU 29/08/2026 (ordre fondateur « all sizing should go through the
new sizing tool, and i said ALL sizing »). Ce module épinglait la règle des
900 DH/mois (1800 MAD ⇒ 2 tranches × 8 = 16 panneaux à 710 Wc). Cette règle est
SUPPRIMÉE : une facture se dimensionne désormais par le moteur horaire. Les
tests n'épinglent donc plus un nombre magique — ils épinglent que le devis
porte EXACTEMENT ce que le moteur recommande pour ce fixture
(``panneaux_du_moteur``), et les fixtures ancrent leur ``ville`` (sans ancrage
de productible, le moteur ne peut RIEN calculer — leçon #86).

Run:
    python manage.py test apps.ventes.tests.test_devis_auto -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.stock.models import Produit
from apps.ventes.models import Devis
from apps.ventes.services import build_devis_auto, AutoDevisError
from apps.ventes.domain import taille as domaine_taille

User = get_user_model()


def make_company(slug):
    from authentication.models import Company
    c, _ = Company.objects.get_or_create(slug=slug, defaults={'nom': slug})
    return c


def seed_catalogue(company):
    """Catalogue minimal (mêmes désignations que seed_catalogue)."""
    def mk(nom, sku, prix):
        Produit.objects.create(
            company=company, nom=nom, sku=sku,
            prix_vente=Decimal(prix), prix_achat=Decimal('1'),
            quantite_stock=100)
    mk('Panneau Jinko 550W', f'PAN-{company.pk}', 1100)
    mk('Onduleur réseau Huawei 5kW Monophasé', f'ONDR-{company.pk}', 14000)
    mk('Onduleur hybride Deye 5kW Monophasé', f'ONDH-{company.pk}', 17000)
    mk('Batterie Dyness 5 kWh', f'BAT-{company.pk}', 17000)


def auth_client(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


AUTO_URL = '/api/django/ventes/devis/auto/'

#: Ancrage de productible des fixtures — sans ville ni GPS, le moteur ne sait
#: pas ce que produit le site et s'abstient (leçon #86).
VILLE_ANCRE = 'Casablanca'


def panneaux_du_moteur(lead, company):
    """``(nb_panneaux, panel_watt)`` que le MOTEUR recommande pour ce lead.

    Les tests s'y adossent au lieu d'épingler un nombre : le nombre juste est
    par définition celui du moteur, et il bougera légitimement le jour où le
    catalogue ou le barème bougent. Ce qui est épinglé, c'est que le devis n'a
    pas d'AUTRE source de dimensionnement."""
    from apps.ventes import services
    nb, watt, source, _avec = domaine_taille._panneaux_dimensionnement_horaire(
        lead=lead, company=company,
        phase=services.phase_client_pour_dimensionnement(lead))
    assert source == 'moteur_horaire', (
        'le moteur ne dimensionne pas ce fixture (motif « %s ») — le devis '
        'automatique le refuserait' % source)
    return nb, watt


class BuildDevisAutoServiceTest(TestCase):
    def setUp(self):
        self.company = make_company('auto-co')
        self.user = User.objects.create_user(
            username='autouser', password='x', role_legacy='responsable',
            company=self.company)
        seed_catalogue(self.company)

    def _lead(self, **extra):
        extra.setdefault('ville', VILLE_ANCRE)
        extra.setdefault('email', 'auto@ex.com')
        return Lead.objects.create(
            company=self.company, nom='Auto', prenom='Lead', **extra)

    def test_la_facture_est_dimensionnee_par_le_moteur(self):
        """RE-ANCRÉ (29/08/2026) — le lead n'a QU'UNE facture d'hiver et aucun
        profil d'appel : c'est exactement le cas qui partait hier sur la règle
        des 900 DH/mois (1800 ⇒ 16 panneaux à 710 Wc). Il doit désormais sortir
        AU CHIFFRE DU MOTEUR, panneau catalogue réel compris."""
        lead = self._lead(facture_hiver=Decimal('1800'))
        attendu, watt = panneaux_du_moteur(lead, self.company)
        devis = build_devis_auto(
            lead=lead, user=self.user, company=self.company)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        panel = next(li for li in devis.lignes.all()
                     if 'Panneau' in li.designation)
        self.assertEqual(int(panel.quantite), attendu)
        # La règle historique aurait dit 16 panneaux de 710 Wc : le devis ne
        # doit surtout pas être tombé là-dessus par hasard. Deux options aux
        # champs divergents (le moteur recommande un champ « avec » à part —
        # 15 panneaux contre 11 à 20°, 03/12/2026) : le kWc d'un devis est celui
        # de l'option AVEC (QJR410, ``scenario._lignes_du_kwc``), celle du moteur.
        from apps.ventes import services
        avec = domaine_taille._panneaux_dimensionnement_horaire(
            lead=lead, company=self.company, phase=services.phase_client_pour_dimensionnement(lead))[3]
        self.assertEqual(
            float(devis.etude_params['puissance_kwc']),
            round(((avec or {}).get('nb_panneaux') or attendu) * watt / 1000, 2))
        # U2 (fondateur 20/08/2026) — le lead ne dit rien de la batterie, donc
        # le devis propose LES DEUX options (et non plus le réseau seul).
        desigs = [li.designation for li in devis.lignes.all()]
        self.assertTrue(any('réseau' in d for d in desigs))
        self.assertTrue(any('hybride' in d for d in desigs))
        self.assertTrue(any('Batterie' in d for d in desigs))
        self.assertEqual(devis.etude_params['scenario'],
                         'Les deux (Sans + Avec)')

    def test_deux_leads_meme_facture_meme_taille_avec_ou_sans_profil(self):
        """L'INCIDENT test18/test19, en test. Deux leads à 2500 MAD de facture
        d'hiver : l'un porte un profil d'appel (occupation déclarée), l'autre
        rien. Hier ils repartaient de DEUX règles différentes (moteur pour le
        premier, 900 DH pour le second — 16 panneaux). Aujourd'hui les deux
        passent par le moteur ; la présence d'un profil peut légitimement
        CHANGER la taille (c'est tout son intérêt), mais plus jamais la RÈGLE.
        """
        for email, extra in (('sans-profil@ex.com', {}),
                             ('avec-profil@ex.com',
                              {'occupation_jour': 'present'})):
            lead = self._lead(facture_hiver=Decimal('2500'), email=email,
                              **extra)
            attendu, _watt = panneaux_du_moteur(lead, self.company)
            devis = build_devis_auto(lead=lead, user=self.user,
                                     company=self.company)
            panel = next(li for li in devis.lignes.all()
                         if 'Panneau' in li.designation)
            self.assertEqual(int(panel.quantite), attendu, email)

    def test_sizes_from_taille_souhaitee(self):
        # U1 (fondateur 20/08/2026) — le compte de panneaux est un PLAFOND :
        # 6 kWc → ceil(6000 / 710) = 9 panneaux. Avec l'arrondi au plus proche
        # d'hier (8 panneaux = 5,68 kWc), le client payait 6 kWc et recevait
        # moins ; on ne descend JAMAIS sous la puissance vendue.
        devis = build_devis_auto(
            lead=self._lead(taille_souhaitee_kwc=Decimal('6')),
            user=self.user, company=self.company)
        panel = next(li for li in devis.lignes.all()
                     if 'Panneau' in li.designation)
        self.assertEqual(int(panel.quantite), 9)

    def test_taille_de_la_fiche_ecrit_une_alerte_au_vendeur(self):
        """RGEN1 — Given un lead avec taille souhaitée 16 kWc ET une facture,
        When on construit le devis auto, Then le journal dit au vendeur que la
        facture n'a pas servi ; sans taille, aucune phrase de ce genre."""
        journal = {}
        build_devis_auto(
            lead=self._lead(taille_souhaitee_kwc=Decimal('16'),
                            facture_hiver=Decimal('1800')),
            user=self.user, company=self.company, journal_auto=journal)
        self.assertTrue(any(
            'Taille demandée sur la fiche du lead : 16 kWc' in a['message']
            and a['code'] == 'taille_demandee'
            for a in journal.get('alertes', [])), journal)

        journal2 = {}
        build_devis_auto(
            lead=self._lead(facture_hiver=Decimal('1800'),
                            email='sans-taille@ex.com'),
            user=self.user, company=self.company, journal_auto=journal2)
        self.assertFalse(any(
            a['code'] == 'taille_demandee'
            for a in journal2.get('alertes', [])), journal2)

    def test_site_sans_reseau_dit_que_la_batterie_est_ajoutee(self):
        """RGEN1 — Given un lead « sans batterie » au raccordement « aucun »,
        When on construit le devis auto, Then le vendeur lit que la batterie
        est ajoutée d'office — que le catalogue de test sache ou non composer
        le kit autonome (l'alerte précède la composition)."""
        journal = {}
        try:
            build_devis_auto(
                lead=self._lead(taille_souhaitee_kwc=Decimal('5'),
                                raccordement='aucun',
                                batterie_souhaitee='sans',
                                email='isole@ex.com'),
                user=self.user, company=self.company, journal_auto=journal)
        except AutoDevisError:
            pass
        self.assertTrue(any(
            a['code'] == 'batterie_hors_reseau'
            and 'ajoutée d\'office' in a['message']
            for a in journal.get('alertes', [])), journal)

    def test_le_compte_de_panneaux_couvre_toujours_la_taille_demandee(self):
        """U1 — invariant du PLAFOND, sur tout le domaine résidentiel utile.

        Le cas signalé par le fondateur (5 kWc → 8 panneaux, jamais 7) n'est
        qu'un point ; la règle est que la puissance RÉELLEMENT posée n'est
        jamais inférieure à la taille demandée, et jamais gonflée d'un panneau
        entier de trop.
        """
        from apps.ventes.domain.taille import _residential_panel_count
        for kwc_x10 in range(10, 205, 5):           # 1,0 → 20,0 kWc
            kwc = Decimal(kwc_x10) / 10
            nb = _residential_panel_count(taille_kwc=kwc)
            pose = nb * 710 / 1000
            self.assertGreaterEqual(
                pose + 1e-9, float(kwc),
                '%s kWc : %d panneaux ne couvrent que %.3f kWc' % (
                    kwc, nb, pose))
            self.assertLess(
                (nb - 1) * 710 / 1000, float(kwc),
                '%s kWc : %d panneaux, un panneau de trop' % (kwc, nb))

    def test_le_plafond_est_stable_par_aller_retour(self):
        """U1 — miroir Python de la garde anti-dérive flottante de solar.js :
        un compte de panneaux repassé par son kWc doit se retrouver À
        L'IDENTIQUE, sans quoi chaque aller-retour ajouterait un panneau."""
        from apps.ventes.domain.taille import _residential_panel_count
        for nb in range(1, 61):
            kwc = Decimal(str(nb * 710 / 1000))
            self.assertEqual(
                _residential_panel_count(taille_kwc=kwc), nb,
                'aller-retour instable à %d panneaux' % nb)

    def test_battery_added_when_wanted(self):
        """U2 — un choix EXPLICITE « avec » reste souverain : on ne repropose
        pas au client l'option qu'il vient d'écarter."""
        devis = build_devis_auto(
            lead=self._lead(facture_hiver=Decimal('1800'),
                            batterie_souhaitee='avec'),
            user=self.user, company=self.company)
        desigs = [li.designation for li in devis.lignes.all()]
        self.assertTrue(any('hybride' in d for d in desigs))
        self.assertTrue(any('Batterie' in d for d in desigs))
        self.assertFalse(any('réseau' in d for d in desigs))
        self.assertEqual(devis.etude_params['scenario'], 'Avec batterie')

    def test_choix_explicite_sans_reste_sans(self):
        """U2 — l'autre moitié du choix explicite : « sans » compose le réseau
        SEUL, sans batterie ni onduleur hybride."""
        devis = build_devis_auto(
            lead=self._lead(facture_hiver=Decimal('1800'),
                            batterie_souhaitee='sans'),
            user=self.user, company=self.company)
        desigs = [li.designation for li in devis.lignes.all()]
        self.assertTrue(any('réseau' in d for d in desigs))
        self.assertFalse(any('hybride' in d for d in desigs))
        self.assertFalse(any('Batterie' in d for d in desigs))
        self.assertEqual(devis.etude_params['scenario'], 'Sans batterie')

    def test_defaut_deux_options_meme_sur_taille_souhaitee(self):
        """U2 — le défaut « les deux » ne dépend PAS du chemin de
        dimensionnement : une taille souhaitée en kWc le donne aussi."""
        devis = build_devis_auto(
            lead=self._lead(taille_souhaitee_kwc=Decimal('6')),
            user=self.user, company=self.company)
        desigs = [li.designation for li in devis.lignes.all()]
        self.assertTrue(any('réseau' in d for d in desigs))
        self.assertTrue(any('hybride' in d for d in desigs))
        self.assertTrue(any('Batterie' in d for d in desigs))
        self.assertEqual(devis.etude_params['scenario'],
                         'Les deux (Sans + Avec)')

    def test_deux_options_les_deux_paniers_sont_chiffrables(self):
        """U2 — la forme deux options n'a de sens que si CHAQUE panier tient
        debout tout seul : le panier « sans » (tout sauf batterie + hybride) et
        le panier « avec » (tout sauf réseau) doivent chacun porter des
        panneaux ET un onduleur. C'est le découpage exact que lisent l'écran
        (``optionTotalsTTC``) et le moteur PDF."""
        devis = build_devis_auto(
            lead=self._lead(facture_hiver=Decimal('1800')),
            user=self.user, company=self.company)
        lignes = list(devis.lignes.all())
        sans = [li for li in lignes
                if 'Batterie' not in li.designation
                and 'hybride' not in li.designation]
        avec = [li for li in lignes if 'réseau' not in li.designation]
        for nom, panier in (('sans', sans), ('avec', avec)):
            self.assertTrue(
                any('Panneau' in li.designation for li in panier),
                'panier « %s » sans panneaux' % nom)
            self.assertTrue(
                any('Onduleur' in li.designation for li in panier),
                'panier « %s » sans onduleur' % nom)
        self.assertTrue(any('Batterie' in li.designation for li in avec))
        self.assertFalse(any('Batterie' in li.designation for li in sans))

    def test_missing_data_raises(self):
        """Aucune facture, aucune taille : le moteur n'a rien à inverser — le
        refus NOMME la facture d'hiver."""
        with self.assertRaises(AutoDevisError) as ctx:
            build_devis_auto(lead=self._lead(), user=self.user,
                             company=self.company)
        self.assertEqual(ctx.exception.field, 'facture_hiver')

    def test_facture_faible_le_moteur_decide_quand_meme(self):
        """RE-ANCRÉ — 500 MAD tombait sous la tranche de 900 (0 panneau ⇒
        refus). Ce seuil n'existe plus : c'est le moteur qui décide, et lui
        seul. Le test épingle donc l'ACCORD avec le moteur, quel que soit son
        verdict — jamais l'arithmétique des tranches."""
        lead = self._lead(facture_hiver=Decimal('500'))
        from apps.ventes import services
        nb, watt, source, _avec = domaine_taille._panneaux_dimensionnement_horaire(
            lead=lead, company=self.company,
            phase=services.phase_client_pour_dimensionnement(lead))
        if nb > 0:
            devis = build_devis_auto(lead=lead, user=self.user,
                                     company=self.company)
            panel = next(li for li in devis.lignes.all()
                         if 'Panneau' in li.designation)
            self.assertEqual(int(panel.quantite), nb)
            self.assertEqual(source, 'moteur_horaire')
            self.assertGreater(watt, 0)
        else:
            with self.assertRaises(AutoDevisError):
                build_devis_auto(lead=lead, user=self.user,
                                 company=self.company)

    def test_la_taille_souhaitee_du_lead_reste_souveraine(self):
        """Le commercial sait ce qu'il vend : une taille sur la fiche passe
        devant le moteur, même quand le lead porte une facture ET un profil
        que le moteur saurait parfaitement dimensionner."""
        lead = self._lead(facture_hiver=Decimal('1800'),
                          occupation_jour='present',
                          taille_souhaitee_kwc=Decimal('6'))
        devis = build_devis_auto(lead=lead, user=self.user,
                                 company=self.company)
        panel = next(li for li in devis.lignes.all()
                     if 'Panneau' in li.designation)
        # 6 kWc → plafond ceil(6000/710) = 9 panneaux de 710 Wc : la
        # conversion, pas le moteur (qui aurait choisi son panneau catalogue).
        self.assertEqual(int(panel.quantite), 9)

    def test_target_kwc_reste_souverain(self):
        """Et la cible demandée POUR CE DEVIS passe devant tout le reste."""
        lead = self._lead(facture_hiver=Decimal('1800'),
                          taille_souhaitee_kwc=Decimal('6'))
        devis = build_devis_auto(lead=lead, user=self.user,
                                 company=self.company,
                                 target_kwc=Decimal('3'))
        panel = next(li for li in devis.lignes.all()
                     if 'Panneau' in li.designation)
        self.assertEqual(int(panel.quantite), 5)   # ceil(3000/710)

    def test_moteur_sans_localisation_refuse_en_nommant_la_ville(self):
        """LE POINT DUR DE L'ORDRE FONDATEUR : quand le moteur ne peut pas
        dimensionner, on REFUSE en nommant la donnée manquante. Aucun devis ne
        doit plus naître d'une autre règle — surtout pas des 900 DH/mois, qui
        auraient donné 16 panneaux ici."""
        lead = self._lead(facture_hiver=Decimal('1800'), ville='')
        with self.assertRaises(AutoDevisError) as ctx:
            build_devis_auto(lead=lead, user=self.user, company=self.company)
        self.assertEqual(ctx.exception.field, 'ville')
        self.assertEqual(Devis.objects.filter(company=self.company).count(), 0)

    def test_bouznika_est_dimensionnee_comme_rabat(self):
        """L'INCIDENT DU 31/08/2026 — un lead à Bouznika (sans GPS) était
        refusé « chantier non localisé » quand le même lead à Rabat passait.
        Bouznika est désormais une ville de table PVGIS à part entière : le
        devis automatique naît, sans réseau ni GPS."""
        lead = self._lead(facture_hiver=Decimal('1800'), ville='Bouznika')
        devis = build_devis_auto(lead=lead, user=self.user,
                                 company=self.company)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        self.assertTrue(any('Panneau' in li.designation
                            for li in devis.lignes.all()))

    def test_ville_du_gazetier_est_dimensionnee_par_l_ancre(self):
        """Fondateur 31/08/2026 — une ville marocaine HORS table mais au
        gazetier GeoNames (Skhirat) n'est plus refusée : le moteur la sert
        par l'ancre PVGIS la plus proche. Toute ville du Maroc passe."""
        lead = self._lead(facture_hiver=Decimal('1800'), ville='Skhirat')
        devis = build_devis_auto(lead=lead, user=self.user,
                                 company=self.company)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        self.assertTrue(any('Panneau' in li.designation
                            for li in devis.lignes.all()))

    def test_la_regle_des_900_dh_ne_dimensionne_plus_rien(self):
        """La branche « facture ÷ 900 × 8 » a QUITTÉ le code : la fonction de
        conversion ne connaît plus que les kWc."""
        from apps.ventes import services
        self.assertFalse(hasattr(services, '_AUTO_TRANCHE_MAD'))
        self.assertFalse(hasattr(services, '_AUTO_PANELS_PER_TRANCHE'))
        import inspect
        params = inspect.signature(
            domaine_taille._residential_panel_count).parameters
        self.assertNotIn('facture_hiver', params)

    def test_non_residential_raises(self):
        for marche in ('agricole', 'industriel', 'commercial'):
            with self.assertRaises(AutoDevisError):
                build_devis_auto(
                    lead=self._lead(facture_hiver=Decimal('1800'),
                                    type_installation=marche),
                    user=self.user, company=self.company)

    def test_blank_market_treated_residential(self):
        devis = build_devis_auto(
            lead=self._lead(facture_hiver=Decimal('900')),
            user=self.user, company=self.company)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)


class AutoEndpointTest(TestCase):
    def setUp(self):
        self.company = make_company('autoep-co')
        self.user = User.objects.create_user(
            username='autoep', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)
        seed_catalogue(self.company)

    def test_creates_dimensioned_devis(self):
        lead = Lead.objects.create(
            company=self.company, nom='Ep', prenom='Lead',
            ville=VILLE_ANCRE, facture_hiver=Decimal('1800'))
        resp = self.api.post(AUTO_URL, {'lead': lead.id}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['statut'], 'brouillon')
        self.assertGreater(resp.data['nb_lignes'], 0)
        self.assertTrue(resp.data['reference'].startswith('DEV-'))

    def test_reponse_dit_l_option_unique_et_pourquoi(self):
        """T4-V2-013/015 — le bandeau « Devis créé » lisait les chiffres de
        l'option avec batterie sans le dire, et rien ne disait qu'un lead qui
        souhaite une batterie n'a QU'UNE option. La réponse sert les deux
        options (``options``) ou l'option unique et sa raison."""
        deux = Lead.objects.create(
            company=self.company, nom='Deux', prenom='Options', ville=VILLE_ANCRE,
            facture_hiver=Decimal('1800'))
        resp = self.api.post(AUTO_URL, {'lead': deux.id}, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual([o['variante'] for o in resp.data['options']], ['sans', 'avec'])
        self.assertIsNone(resp.data['option_unique'])
        for souhait, batterie in (('avec', True), ('sans', False)):
            lead = Lead.objects.create(
                company=self.company, nom='Une', prenom=souhait, ville=VILLE_ANCRE,
                facture_hiver=Decimal('1800'), batterie_souhaitee=souhait)
            resp = self.api.post(AUTO_URL, {'lead': lead.id}, format='json')
            self.assertEqual(resp.status_code, 201, resp.data)
            self.assertEqual(resp.data['option_unique'],
                             {'batterie': batterie, 'souhait_fiche': True}, souhait)

    def test_relecture_m2_option_imposee_par_la_requete_pas_par_la_fiche(self):
        """Relecture m2 — ``souhait_fiche`` n'est vrai que si l'option vient
        du souhait de la fiche : un ``scenario`` demandé par la requête
        l'impose, même quand la fiche dit pareil."""
        for souhait, scenario, batterie in (('avec', 'avec', True), ('', 'sans', False)):
            lead = Lead.objects.create(
                company=self.company, nom='Imposee', prenom=scenario, ville=VILLE_ANCRE,
                facture_hiver=Decimal('1800'), batterie_souhaitee=souhait)
            resp = self.api.post(AUTO_URL, {'lead': lead.id, 'scenario': scenario},
                                 format='json')
            self.assertEqual(resp.status_code, 201, resp.data)
            self.assertEqual(resp.data['option_unique'],
                             {'batterie': batterie, 'souhait_fiche': False}, scenario)

    def test_cross_tenant_lead_404(self):
        other = make_company('autoep-other')
        other_lead = Lead.objects.create(
            company=other, nom='Foreign', facture_hiver=Decimal('1800'))
        resp = self.api.post(AUTO_URL, {'lead': other_lead.id}, format='json')
        self.assertEqual(resp.status_code, 404, resp.data)
        self.assertEqual(
            Devis.objects.filter(company=self.company).count(), 0)

    def test_corps_ou_ids_mal_types_400(self):
        # CI #997 — ``client: [null, null]`` (TypeError du filtre ``pk=``) et
        # un corps tableau (AttributeError) finissaient en 500.
        for corps in ({'lead': None, 'client': [None, None]}, [None, None],
                      {'lead': 'abc'}):
            resp = self.api.post(AUTO_URL, corps, format='json')
            self.assertEqual(resp.status_code, 400, (corps, resp.data))
        self.assertEqual(
            Devis.objects.filter(company=self.company).count(), 0)

    def test_non_residential_422(self):
        # AGR124 — un lead agricole sans donnée hydraulique : 422 nommant le
        # premier champ manquant (AGR403), plus « type_installation ».
        lead = Lead.objects.create(
            company=self.company, nom='Agri', facture_hiver=Decimal('1800'),
            type_installation='agricole')
        resp = self.api.post(AUTO_URL, {'lead': lead.id}, format='json')
        self.assertEqual(resp.status_code, 409, resp.data)  # CI #997 fuzz : refus d'état, 409
        self.assertEqual(resp.data.get('field'), 'pompe_hmt_m')

    def test_requires_auth(self):
        lead = Lead.objects.create(
            company=self.company, nom='NoAuth', facture_hiver=Decimal('1800'))
        resp = APIClient().post(AUTO_URL, {'lead': lead.id}, format='json')
        self.assertIn(resp.status_code, (401, 403))


class CompositionImposeeTest(TestCase):
    """COP2-V3 — « 10 panneaux, onduleur triphasé de 10 kW, batterie de
    5 kWh » : composition IMPOSÉE sur ``POST devis/auto/`` (résidentiel),
    résolue par le résolveur catalogue unique ; 409 ``choix`` quand un élément
    a zéro ou plusieurs candidats ; jamais un prix d'achat dans la réponse."""

    CORPS = {'nb_panneaux': 10, 'onduleur_kw': 10, 'onduleur_phase': 'triphase',
             'batterie_kwh': 5}

    def setUp(self):
        self.company = make_company('cop2-impose')
        self.user = User.objects.create_user(
            username='cop2imp', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)

        def mk(nom, prix, company=None, stock=100):
            return Produit.objects.create(
                company=company or self.company, nom=nom,
                sku='CI-%s' % Produit.objects.count(),
                prix_vente=Decimal(prix), prix_achat=Decimal('123.45'),
                quantite_stock=stock)
        self.mk = mk
        self.panneau = mk('Panneau Canadien Solar 710W', '1400')
        mk('Panneau Jinko 550W', '1100')
        self.hybride = mk('Onduleur hybride Deye 10kW Triphasé', '28000')
        mk('Onduleur réseau Huawei 10kW Triphasé', '20000')
        mk('Onduleur hybride Deye 5kW Monophasé', '17000')
        self.batterie = mk('Batterie Dyness 5 kWh', '14000')

    def _lead(self, **extra):
        extra.setdefault('ville', VILLE_ANCRE)
        return Lead.objects.create(company=self.company, nom='Imp',
                                   prenom='Lead', **extra)

    def _post(self, lead, **corps):
        return self.api.post(AUTO_URL, {'lead': lead.id, **self.CORPS, **corps},
                             format='json')

    def test_lead_sans_facture_compose_le_kit_demande(self):
        lead = self._lead()
        resp = self._post(lead)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['devis_id'], resp.data['id'])
        self.assertEqual(resp.data['lead_id'], lead.id)
        par_nom = {li['designation']: li for li in resp.data['composition']}
        self.assertEqual(par_nom['Panneau Canadien Solar 710W']['quantite'], 10)
        self.assertEqual(
            par_nom['Onduleur hybride Deye 10kW Triphasé']['quantite'], 1)
        self.assertEqual(par_nom['Batterie Dyness 5 kWh']['quantite'], 1)
        self.assertNotIn('Onduleur réseau Huawei 10kW Triphasé', par_nom)
        # Sans consommation : aucune économie inventée.
        self.assertIsNone(resp.data['economie_an_1_ht'])
        self.assertIsNone(resp.data['retour_ans'])
        codes = {a['code'] for a in resp.data['alertes']}
        self.assertIn('composition_imposee', codes)
        self.assertIn('raccordement_suppose', codes)
        texte = str(resp.data).lower()
        self.assertNotIn('prix_achat', texte)
        self.assertNotIn('123.45', texte)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        marqueur = devis.etude_params['composition_imposee']
        self.assertEqual(marqueur['produits']['onduleur'], self.hybride.pk)
        self.assertEqual(marqueur['par'], self.user.pk)

    def test_catalogue_batterie_dit_le_nombre_que_la_composition_pose(self):
        """ADNV3 — une banque de 2 modules : la recherche catalogue dit le
        nombre et le prix TTC de la banque, celui que la composition pose."""
        Produit.objects.filter(pk=self.batterie.pk).update(
            nom='Batterie Dyness 5.12 kWh', prix_vente=Decimal('12000'),
            tva=Decimal('20.00'))
        url = '/api/django/ventes/assistant/catalogue/'
        for kwh, nombre, total in ((10, 2, '28800.00'), (5, 1, '14400.00')):
            with self.subTest(kwh=kwh):
                resp = self.api.get(url, {'genre': 'batterie', 'kwh': kwh})
                self.assertEqual(resp.status_code, 200, resp.data)
                self.assertEqual(resp.data['statut'], 'unique')
                self.assertEqual(
                    [li['prix_ttc'] for li in resp.data['lignes']], ['14400.00'])
                self.assertEqual(
                    (resp.data.get('nombre'), resp.data.get('prix_ttc_total')),
                    (nombre, total))
        compo = self._post(self._lead(), batterie_kwh=10)
        self.assertEqual(compo.status_code, 201, compo.data)
        self.assertEqual(
            [li['quantite'] for li in compo.data['composition']
             if li['designation'] == 'Batterie Dyness 5.12 kWh'], [2])
        self.mk('Batterie Dyness BX 5.12 kWh', '14500')
        for statut, params in (('ambigu', {'kwh': 5}), ('aucun', {'kwh': 7}),
                               ('', {})):
            with self.subTest(statut=statut or 'sans taille'):
                resp = self.api.get(url, {'genre': 'batterie', **params})
                self.assertEqual(resp.data['statut'], statut)
                self.assertIn('nombre', resp.data)
                self.assertIn('prix_ttc_total', resp.data)
                self.assertIsNone(resp.data['nombre'])
                self.assertIsNone(resp.data['prix_ttc_total'])

    def test_la_contradiction_kwh_bloque_toujours(self):
        lead = self._lead(facture_hiver=Decimal('1800'),
                          conso_mensuelle_kwh=Decimal('40'))
        resp = self._post(lead)
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'conso_mensuelle_kwh')

    def test_deux_batteries_candidates_409_choix_sans_rien_creer(self):
        self.mk('Batterie Dyness BX 5 kWh', '14500')
        resp = self._post(self._lead())
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'batterie_produit_id')
        self.assertEqual(len(resp.data['choix']), 2)
        self.assertTrue(all(c['produit_id'] for c in resp.data['choix']))
        for choix in resp.data['choix']:
            self.assertIn('produit %s' % choix['produit_id'],
                          resp.data['detail'])
        self.assertNotIn('123.45', str(resp.data))
        self.assertFalse(Devis.objects.filter(company=self.company).exists())

    def test_aucune_batterie_de_7_kwh_409_nomme_les_tailles(self):
        resp = self._post(self._lead(), batterie_kwh=7)
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'batterie_kwh')
        self.assertEqual(resp.data['choix'], [])
        self.assertIn('5 kWh', resp.data['detail'])

    def test_triphase_impose_sur_lead_monophase_refuse(self):
        resp = self._post(self._lead(raccordement='monophase'))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'raccordement')
        self.assertFalse(Devis.objects.filter(company=self.company).exists())

    def _post_par_puissance(self, lead):
        return self.api.post(AUTO_URL, {'lead': lead.id, 'nb_panneaux': 14,
                                        'onduleur_kw': 10}, format='json')

    def _deux_10kw_reseau(self):
        tri = Produit.objects.get(
            company=self.company, nom='Onduleur réseau Huawei 10kW Triphasé')
        return self.mk('Onduleur réseau Huawei 10kW Monophasé', '19000'), tri

    def test_onduleur_par_puissance_suit_la_phase_monophasee_du_lead(self):
        mono, _tri = self._deux_10kw_reseau()
        resp = self._post_par_puissance(self._lead(raccordement='monophase'))
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertIn(mono.pk, [li.produit_id for li in devis.lignes.all()])
        self.assertEqual(devis.etude_params['composition_imposee']
                         ['produits']['onduleur'], mono.pk)

    def test_onduleur_par_puissance_sans_mono_le_dit(self):
        resp = self._post_par_puissance(self._lead(raccordement='monophase'))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'onduleur_kw')
        self.assertEqual(resp.data['choix'], [])
        self.assertIn('monophasé', resp.data['detail'])
        self.assertFalse(Devis.objects.filter(company=self.company).exists())

    def test_onduleur_par_puissance_lead_tri_ou_inconnu_propose_les_deux(self):
        mono, tri = self._deux_10kw_reseau()
        for extra in ({'raccordement': 'triphase'}, {}):
            with self.subTest(extra=extra):
                resp = self._post_par_puissance(self._lead(**extra))
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(
                    {c['produit_id'] for c in resp.data['choix']},
                    {mono.pk, tri.pk})

    def _devis_hybride_impose_batterie_10(self):
        resp = self.api.post(AUTO_URL, {
            'lead': self._lead().id, 'nb_panneaux': 12,
            'onduleur_produit_id': self.hybride.pk, 'batterie_kwh': 10},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        devis = Devis.objects.get(pk=resp.data['id'])
        ligne = devis.lignes.get(produit=self.batterie)
        self.assertEqual(ligne.quantite, 2)
        ligne.delete()
        return devis

    def _resynchroniser_avec_batterie(self, devis):
        from apps.ventes.domain.resynchronisation import sync_devis_from_layout
        return sync_devis_from_layout(
            Devis.objects.get(pk=devis.pk),
            {'scenario': 'avec_batterie', 'panelWatt': 710,
             'result': {'panels': 12, 'kwc': 8.52, 'annualKwh': 13000,
                        'savings': 12000}}, user=self.user)

    def test_marqueur_ignore_quand_l_onduleur_impose_a_ete_remplace(self):
        devis = self._devis_hybride_impose_batterie_10()
        reseau = Produit.objects.get(
            company=self.company, nom='Onduleur réseau Huawei 10kW Triphasé')
        # Comme l'écran : la ligne est réécrite par l'écrivain unique (rôle compris).
        from apps.ventes.domain.lignes import creer_ligne
        devis.lignes.get(produit=self.hybride).delete()
        creer_ligne(devis, produit=reseau, designation=reseau.nom, quantite=1,
                    prix_unitaire=reseau.prix_vente)
        rendu = self._resynchroniser_avec_batterie(devis)
        self.assertNotIn('a été imposé', str(rendu['avertissements']))
        produits = {li.produit_id: li.quantite for li in devis.lignes.all()}
        self.assertIn(self.hybride.pk, produits)
        self.assertNotIn(reseau.pk, produits)
        # La batterie du CATALOGUE pour l'hybride posé (1), pas B × 2 imposée.
        self.assertEqual(produits.get(self.batterie.pk), 1)

    def test_marqueur_honore_tant_que_l_onduleur_impose_est_la(self):
        devis = self._devis_hybride_impose_batterie_10()
        self._resynchroniser_avec_batterie(devis)
        produits = {li.produit_id: li.quantite for li in devis.lignes.all()}
        self.assertEqual(produits.get(self.batterie.pk), 2)
        self.assertEqual(produits.get(self.hybride.pk), 1)

    def test_produit_etranger_ou_sans_prix_refuse(self):
        etranger = self.mk('Onduleur hybride Deye 10kW Triphasé', '28000',
                           company=make_company('cop2-imp-autre'))
        sans_prix = self.mk('Onduleur hybride Solis 10kW Triphasé', '0')
        for produit in (etranger, sans_prix):
            with self.subTest(produit=produit.pk):
                resp = self.api.post(AUTO_URL, {
                    'lead': self._lead().id, 'nb_panneaux': 10,
                    'onduleur_produit_id': produit.pk, 'batterie_kwh': 5},
                    format='json')
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(resp.data['field'], 'onduleur_produit_id')

    def test_target_kwc_les_deux_et_marche_non_residentiel_refuses(self):
        for corps, champ in (({'target_kwc': 6}, 'target_kwc'),
                             ({'scenario': 'les_deux'}, 'scenario')):
            with self.subTest(champ=champ):
                resp = self._post(self._lead(), **corps)
                self.assertEqual(resp.status_code, 409, resp.data)
                self.assertEqual(resp.data['field'], champ)
        resp = self._post(self._lead(type_installation='commercial'))
        self.assertEqual(resp.data['field'], 'type_installation')

    def test_rejeu_idempotent_rend_la_meme_composition(self):
        lead = self._lead()
        premier = self._post(lead)
        second = self._post(lead)
        self.assertEqual(premier.status_code, 201, premier.data)
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(second.data['id'], premier.data['id'])
        self.assertEqual(second.data['composition'],
                         premier.data['composition'])
        self.assertEqual(second.data['lead_id'], lead.id)

    def test_le_marqueur_ne_se_forge_pas_par_le_corps(self):
        resp = self.api.post(AUTO_URL, {
            'lead': self._lead(facture_hiver=Decimal('1800')).id,
            'etude_params': {'composition_imposee': {'par': 1}}},
            format='json')
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'etude_params')
        self.assertFalse(any(
            'composition_imposee' in (d.etude_params or {})
            for d in Devis.objects.filter(company=self.company)))

    def test_marque_epinglee_absente_sur_un_role_non_impose_refuse(self):
        """Revue E — une marque épinglée (Gammes) sans produit sur un rôle NON
        imposé (structure) refuse comme le devis automatique ordinaire :
        jamais un devis qui perd sa ligne en silence."""
        from apps.ventes.models import ParametresGammes
        ParametresGammes.objects.create(
            company=self.company,
            marques={'Essentielle': {'structure_acier': 'Inexistante'}})
        resp = self._post(self._lead())
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertEqual(resp.data['field'], 'marques')
        self.assertFalse(Devis.objects.filter(company=self.company).exists())

    def test_regenerer_sans_configuration_garde_le_marqueur(self):
        """Revue D — « régénérer » une taille qui n'a rien de stocké ne fait
        rien : le marqueur de composition imposée reste."""
        cree = self._post(self._lead())
        self.assertEqual(cree.status_code, 201, cree.data)
        resp = self.api.post(
            '/api/django/ventes/devis/%s/offres-tailles/regenerer/'
            % cree.data['id'], {'cle': 'eco'}, format='json')
        self.assertEqual(resp.status_code, 200, resp.data)
        devis = Devis.objects.get(pk=cree.data['id'])
        self.assertIn('composition_imposee', devis.etude_params)

    def test_sans_imposition_la_reponse_porte_aussi_la_composition(self):
        resp = self.api.post(AUTO_URL, {
            'lead': self._lead(facture_hiver=Decimal('1800')).id},
            format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['devis_id'], resp.data['id'])
        self.assertTrue(resp.data['composition'])
        devis = Devis.objects.get(pk=resp.data['id'])
        self.assertNotIn('composition_imposee', devis.etude_params or {})


class PhaseSansRaccordementTest(TestCase):
    """Lot 41 — fiche SANS raccordement : la composition prend la phase des « Saisies
    électriques » du calepinage et cite sa source ; sans cette saisie non plus, le triphasé
    supposé (RSIZ6) arrive dans les suppositions servies. La fiche renseignée reste prioritaire."""

    MONO, TRI = 'Onduleur réseau Huawei 10kW Monophasé', 'Onduleur réseau Huawei 10kW Triphasé'

    def setUp(self):
        self.company = make_company('lot41-phase')
        for rang, (nom, prix) in enumerate((('Panneau Canadien Solar 710W', '1400'), (self.MONO, '19000'),
                                            (self.TRI, '20000'), ('Onduleur hybride Deye 10kW Triphasé', '28000'),
                                            ('Onduleur hybride Deye 10kW Monophasé', '27000'),
                                            ('Batterie Dyness 5 kWh', '14000'))):
            Produit.objects.create(company=self.company, nom=nom, sku='L41-%s' % rang, prix_vente=Decimal(prix),
                                   prix_achat=Decimal('1'), quantite_stock=100)

    def _concevoir(self, saisie=None, **fiche):
        """``(phases de TOUS les onduleurs composés, {code: supposition} du champ « raccordement »)``."""
        from apps.calepinage.models import Calepinage
        from apps.ventes.conception.moteur import calculer_conception

        lead = Lead.objects.create(company=self.company, nom='Phase', prenom='Lead', ville=VILLE_ANCRE, **fiche)
        if saisie:
            Calepinage.objects.create(company=self.company, lead_id=lead.pk, titre='Pose lot 41',
                                      resultat={'entree_electrique': {'phases': saisie}})
        resultat = calculer_conception(lead, self.company, imposes={'nb_panneaux': 12, 'scenario': 'sans'})
        self.assertIsNone(resultat.refus, resultat.refus)
        onduleurs = {ligne.designation.split()[-1] for ligne in resultat.lignes if 'Onduleur' in ligne.designation}
        return onduleurs, {sup['code']: sup for sup in resultat.suppositions if sup['champ'] == 'raccordement'}

    def test_la_phase_saisie_au_calepinage_compose_l_onduleur_et_cite_sa_source(self):
        onduleurs, dites = self._concevoir(saisie=1)
        self.assertEqual(onduleurs, {'Monophasé'})
        self.assertEqual(list(dites), ['phase_du_calepinage'])
        self.assertEqual(dites['phase_du_calepinage']['valeur'], 'monophase')
        self.assertEqual(dites['phase_du_calepinage']['message'], (
            'Raccordement non renseigné sur la fiche : phase monophasée lue dans les Saisies électriques du '
            'calepinage. Renseignez « Raccordement » sur la fiche pour la confirmer.'))

    def test_la_fiche_renseignee_reste_prioritaire(self):
        onduleurs, dites = self._concevoir(saisie=1, raccordement='triphase')
        self.assertEqual(onduleurs, {'Triphasé'})
        self.assertEqual(dites, {})

    def test_ni_fiche_ni_calepinage_le_triphase_suppose_est_dit(self):
        from apps.ventes.domain.composition import avertissement_phase_supposee_triphasee

        onduleurs, dites = self._concevoir()
        self.assertEqual(onduleurs, {'Triphasé'})
        self.assertEqual(list(dites), ['suppose_triphase'])
        self.assertEqual(dites['suppose_triphase']['valeur'], 'triphase')
        self.assertEqual(dites['suppose_triphase']['message'], avertissement_phase_supposee_triphasee())

    def test_changer_la_phase_saisie_recompose_la_conception_rangee(self):
        from apps.calepinage.models import Calepinage
        from apps.ventes.conception.entrees import entrees_pour
        from apps.ventes.conception.service import relancer

        lead = Lead.objects.create(company=self.company, nom='Phase', prenom='Rangee', ville=VILLE_ANCRE)
        sans_saisie = entrees_pour(lead, self.company).empreinte
        pose = Calepinage.objects.create(company=self.company, lead_id=lead.pk, titre='Pose lot 41',
                                         resultat={'entree_electrique': {'phases': 1}})

        def relance():
            rendu = relancer(lead, company=self.company, declencheur={'champs': [], 'origine': 'pose_enregistree'},
                             imposes={'nb_panneaux': 12, 'scenario': 'sans'})
            lignes = rendu.resultat.lignes if rendu.resultat is not None else ()
            return rendu, {ligne.designation.split()[-1] for ligne in lignes if 'Onduleur' in ligne.designation}

        premiere, onduleurs = relance()
        self.assertTrue(premiere.ecrite)
        self.assertEqual(onduleurs, {'Monophasé'})
        self.assertEqual(premiere.conception.entrees_utilisees['raccordement'],
                         {'valeur': 'monophase', 'source': 'calepinage'})
        self.assertFalse(relance()[0].ecrite)  # même phase : rien n'est rangé

        Calepinage.objects.filter(pk=pose.pk).update(resultat={'entree_electrique': {'phases': 3}})
        suivante, onduleurs = relance()
        self.assertTrue(suivante.ecrite)
        self.assertEqual((suivante.conception.version, onduleurs), (2, {'Triphasé'}))
        # La phrase « pourquoi » dit d'où vient la phase, jamais « Raccordement Monophasé → Triphasé ».
        self.assertTrue(suivante.conception.declencheur['raison'].endswith(
            ' : Raccordement triphasé, lu dans les Saisies électriques du calepinage'),
            suivante.conception.declencheur['raison'])

        # Une fiche qui dit son raccordement garde l'empreinte d'avant, saisie ou non : rien de périmé.
        Calepinage.objects.filter(pk=pose.pk).delete()
        self.assertEqual(entrees_pour(lead, self.company).empreinte, sans_saisie)
        dit = Lead.objects.create(company=self.company, nom='Phase', prenom='Dite', ville=VILLE_ANCRE,
                                  raccordement='triphase')
        avant = entrees_pour(dit, self.company).empreinte
        Calepinage.objects.create(company=self.company, lead_id=dit.pk, titre='Pose lot 41',
                                  resultat={'entree_electrique': {'phases': 1}})
        self.assertEqual(entrees_pour(dit, self.company).empreinte, avant)


class OnduleurDeLaPoseCompleteTest(TestCase):
    """ACAL2095 (reprise) — pose COMPLÈTE de 6 panneaux sous un hybride 5 kW désigné : la pose
    donne le compte, l'hybride désigné sert l'option « avec batterie » (il n'est plus écarté
    faute de scénario), et un autre onduleur composé est jugé sur les 6 panneaux réels."""

    def setUp(self):
        from apps.stock.models import FicheTechnique

        self.company = make_company('lot41-pose-hybride')

        def mk(nom, prix, **fiche):
            produit = Produit.objects.create(company=self.company, nom=nom, sku='PH-%s' % Produit.objects.count(),
                                             prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=100)
            if fiche:
                FicheTechnique.objects.create(company=self.company, produit=produit, **fiche)
            return produit
        onduleur = dict(type_fiche='onduleur', ond_ac_kw=Decimal('5.00'), ond_phases=1, ond_n_mppt=2,
                        ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('500.0'),
                        ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'))
        self.panneau = mk('Panneau Canadien Solar 710W', '1400', type_fiche='module', pmax_wc=Decimal('710.00'),
                          voc_v=Decimal('48.30'), vmp_v=Decimal('40.40'), isc_a=Decimal('18.59'),
                          imp_a=Decimal('17.59'), temp_coeff_voc_pct_c=Decimal('-0.250'),
                          temp_coeff_pmax_pct_c=Decimal('-0.290'))
        # Le réseau 5 kW n'accepte pas l'Isc du 710 Wc (18,0 A publiés) : refusé quel que soit le compte.
        self.reseau = mk('Onduleur réseau Huawei 5kW Monophasé', '14000', ond_isc_max_mppt_a=Decimal('18.0'),
                         **onduleur)
        self.hybride = mk('Onduleur hybride Deye 5kW Monophasé', '17000', ond_isc_max_mppt_a=Decimal('39.0'),
                          ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'), **onduleur)
        mk('Batterie Dyness 5 kWh', '14000', type_fiche='batterie', bat_kwh_nominal=Decimal('5.12'),
           bat_kwh_usable=Decimal('4.6'), bat_dod_pct=Decimal('90.0'), bat_v_nominal=Decimal('51.2'),
           bat_max_charge_kw=Decimal('3.84'))
        self.lead = Lead.objects.create(company=self.company, nom='Pose', prenom='Lead', ville=VILLE_ANCRE,
                                        raccordement='monophase', facture_hiver=Decimal('900'))

    def _pose_cablee(self, onduleur, nb):
        """``cablage_de_la_pose`` : ``nb`` panneaux en une chaîne sous ``onduleur``, que ses chaînes acceptent."""
        return {'nb_panneaux': nb, 'nb_chaines': 1, 'longueur_chaine': nb, 'raccordes': nb, 'jugee': True,
                'module': self.panneau.pk, 'onduleur': onduleur.pk, 'refus': [], 'reserves': []}

    def _concevoir(self, designes):
        """La conception du lead sur une pose complète de 6 panneaux câblée sous l'hybride."""
        from unittest import mock

        from apps.ventes.conception import moteur

        pose = {'a_la_main': False, 'complete': True, 'nb_panneaux': 6, 'module_produit': self.panneau.pk}

        pose_cablee = self._pose_cablee(self.hybride, 6)  # la pose ne juge que SON onduleur
        with mock.patch.object(moteur, 'pose_reelle', return_value=pose), \
                mock.patch.object(moteur, '_base_de_la_pose'), \
                mock.patch('apps.ventes.conception.porte_calepinage.designations_ecartees', return_value=[]), \
                mock.patch('apps.ventes.conception.porte_calepinage.cablage_de_la_pose', return_value=pose_cablee):
            return moteur.calculer_conception(self.lead, self.company, calepinage_id=1, imposes=designes,
                                              souple=designes is not None)

    def test_l_hybride_designe_de_la_pose_sert_l_option_avec_batterie(self):
        resultat = self._concevoir({'onduleur_produit_id': self.hybride.pk})
        self.assertIsNone(resultat.refus, resultat.refus)
        self.assertEqual([s['message'] for s in resultat.suppositions if s['code'] == 'designation_ecartee'], [])
        avec = resultat.valeurs['avec']
        self.assertEqual(avec['nb_panneaux']['valeur'], 6)
        self.assertEqual(avec['onduleur_produit']['valeur'], self.hybride.pk)
        # Lot 41 — l'option « sans batterie » ne peut pas être composée (le réseau 5 kW refuse le
        # courant du module) : la conception le DIT, elle ne la retire jamais en silence.
        self.assertNotIn('sans', resultat.valeurs)
        dites = [s for s in resultat.suppositions if s['code'] == 'option_non_proposee']
        self.assertEqual([(s['valeur'], s['champ']) for s in dites], [('sans', 'onduleur_produit')])
        self.assertTrue(dites[0]['message'].startswith('Option sans batterie non proposée : '), dites[0]['message'])
        self.assertIn('Onduleur réseau Huawei 5kW Monophasé', dites[0]['message'])

    def test_lot41_l_autre_option_reste_composee_par_le_moteur_dans_la_phase_du_site(self):
        """12 panneaux en monophasé sous un hybride 10 kW désigné : l'option « sans batterie » reste,
        composée par le moteur avec un onduleur réseau monophasé que le module accepte."""
        from unittest import mock

        from apps.stock.models import FicheTechnique
        from apps.ventes.conception import moteur

        def onduleur(nom, prix, **plus):
            produit = Produit.objects.create(company=self.company, nom=nom, sku='PH10-%s' % Produit.objects.count(),
                                             prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=100)
            FicheTechnique.objects.create(
                company=self.company, produit=produit, type_fiche='onduleur', ond_ac_kw=Decimal('10.00'),
                ond_phases=1, ond_n_mppt=2, ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('500.0'),
                ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'),
                ond_isc_max_mppt_a=Decimal('39.0'), **plus)
            return produit
        reseau = onduleur('Onduleur réseau Huawei 10kW Monophasé', '19000')
        hybride = onduleur('Onduleur hybride Deye 10kW Monophasé', '27000', ond_bat_v_min=Decimal('40.0'),
                           ond_bat_v_max=Decimal('60.0'))
        pose = {'a_la_main': False, 'complete': True, 'nb_panneaux': 12, 'module_produit': self.panneau.pk}
        with mock.patch.object(moteur, 'pose_reelle', return_value=pose), \
                mock.patch.object(moteur, '_base_de_la_pose'), \
                mock.patch('apps.ventes.conception.porte_calepinage.designations_ecartees', return_value=[]), \
                mock.patch('apps.ventes.conception.porte_calepinage.cablage_de_la_pose',
                           return_value=self._pose_cablee(hybride, 12)):
            resultat = moteur.calculer_conception(self.lead, self.company, calepinage_id=1, souple=True,
                                                  imposes={'onduleur_produit_id': hybride.pk})
        self.assertIsNone(resultat.refus, resultat.refus)
        self.assertEqual([s['message'] for s in resultat.suppositions if s['code'] == 'option_non_proposee'], [])
        self.assertEqual(resultat.valeurs['avec']['onduleur_produit']['valeur'], hybride.pk)
        self.assertEqual((resultat.valeurs['sans']['onduleur_produit']['valeur'],
                          resultat.valeurs['sans']['nb_panneaux']['valeur']), (reseau.pk, 12))

    def test_lot43_aucun_onduleur_reseau_assez_puissant_la_vraie_cause_est_dite(self):
        """12 panneaux (8,52 kWc) en monophasé sous un hybride 10 kW désigné, catalogue réseau réduit au
        5 kW : l'option « sans batterie » n'est pas proposée parce qu'aucun réseau monophasé n'atteint
        80 % de la puissance posée — c'est cette cause qui est dite, pas le couple du plus gros."""
        from unittest import mock

        from apps.stock.models import FicheTechnique
        from apps.ventes.conception import moteur

        hybride = Produit.objects.create(company=self.company, nom='Onduleur hybride Deye 10kW Monophasé',
                                         sku='PH43-hybride', prix_vente=Decimal('27000'), prix_achat=Decimal('1'),
                                         quantite_stock=100)
        FicheTechnique.objects.create(
            company=self.company, produit=hybride, type_fiche='onduleur', ond_ac_kw=Decimal('10.00'),
            ond_phases=1, ond_n_mppt=2, ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('500.0'),
            ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'), ond_isc_max_mppt_a=Decimal('39.0'),
            ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
        pose = {'a_la_main': False, 'complete': True, 'nb_panneaux': 12, 'module_produit': self.panneau.pk}
        with mock.patch.object(moteur, 'pose_reelle', return_value=pose), \
                mock.patch.object(moteur, '_base_de_la_pose'), \
                mock.patch('apps.ventes.conception.porte_calepinage.designations_ecartees', return_value=[]), \
                mock.patch('apps.ventes.conception.porte_calepinage.cablage_de_la_pose',
                           return_value=self._pose_cablee(hybride, 12)):
            resultat = moteur.calculer_conception(self.lead, self.company, calepinage_id=1, souple=True,
                                                  imposes={'onduleur_produit_id': hybride.pk})
        self.assertIsNone(resultat.refus, resultat.refus)
        self.assertNotIn('sans', resultat.valeurs)
        dites = [s['message'] for s in resultat.suppositions
                 if s['code'] == 'option_non_proposee' and s['valeur'] == 'sans']
        self.assertEqual(len(dites), 1, dites)
        self.assertIn("Aucun onduleur réseau monophasé du catalogue n'atteint 6,82 kW", dites[0])
        self.assertIn('8,52 kWc', dites[0])
        self.assertIn('le plus gros fait 5 kW', dites[0])
        self.assertNotIn('court-circuit', dites[0])

    def test_lot51_reseau_designe_sur_8_52_kwc_l_option_avec_batterie_manquante_est_dite(self):
        """ACAL2110 (D-ACAL-289), cas inverse : 12 panneaux (8,52 kWc) en monophasé sous un onduleur RÉSEAU
        10 kW désigné, catalogue hybride réduit au 5 kW : le réseau sert « sans batterie » et l'option
        « avec batterie » n'est pas proposée, DITE en une phrase (supposition ``option_non_proposee``)."""
        from unittest import mock

        from apps.stock.models import FicheTechnique
        from apps.ventes.conception import moteur

        reseau = Produit.objects.create(company=self.company, nom='Onduleur réseau Huawei 10kW Monophasé',
                                        sku='PH51-reseau', prix_vente=Decimal('19000'), prix_achat=Decimal('1'),
                                        quantite_stock=100)
        FicheTechnique.objects.create(
            company=self.company, produit=reseau, type_fiche='onduleur', ond_ac_kw=Decimal('10.00'),
            ond_phases=1, ond_n_mppt=2, ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('500.0'),
            ond_v_max_abs=Decimal('800.0'), ond_i_max_mppt_a=Decimal('26.0'), ond_isc_max_mppt_a=Decimal('39.0'))
        pose = {'a_la_main': False, 'complete': True, 'nb_panneaux': 12, 'module_produit': self.panneau.pk}
        with mock.patch.object(moteur, 'pose_reelle', return_value=pose), \
                mock.patch.object(moteur, '_base_de_la_pose'), \
                mock.patch('apps.ventes.conception.porte_calepinage.designations_ecartees', return_value=[]), \
                mock.patch('apps.ventes.conception.porte_calepinage.cablage_de_la_pose',
                           return_value=self._pose_cablee(reseau, 12)):
            resultat = moteur.calculer_conception(self.lead, self.company, calepinage_id=1, souple=True,
                                                  imposes={'onduleur_produit_id': reseau.pk})
        self.assertIsNone(resultat.refus, resultat.refus)
        self.assertEqual(resultat.valeurs['sans']['onduleur_produit']['valeur'], reseau.pk)
        self.assertNotIn('avec', resultat.valeurs)
        dites = [s for s in resultat.suppositions if s['code'] == 'option_non_proposee']
        self.assertEqual([(s['valeur'], s['champ']) for s in dites], [('avec', 'onduleur_produit')])
        self.assertTrue(dites[0]['message'].startswith('Option avec batterie non proposée : '), dites[0]['message'])
        self.assertIn("L'onduleur désigné à la main sert l'option sans batterie", dites[0]['message'])
        # Le contrat partagé (lu par l'écran Résultats) porte la MÊME phrase que celle que le service sert.
        import json
        from pathlib import Path

        import apps.calepinage
        echantillon = Path(apps.calepinage.__file__).parent / 'contract_samples' / 'calepinage_resultat.json'
        contrat = json.loads(echantillon.read_text(encoding='utf-8'))['acal2110_conception']['designations']
        self.assertEqual(contrat, [dites[0]['message']])

    def test_un_autre_onduleur_est_juge_sur_les_panneaux_reels_de_la_pose(self):
        resultat = self._concevoir(None)  # rien de désigné : le moteur compose le réseau 5 kW
        self.assertEqual(resultat.etat, 'refus')
        self.assertIn('nombre de panneaux de la pose, chaînes recalculées pour cet onduleur (6 panneaux',
                      resultat.refus['message'])
        self.assertNotIn('configuration supposée', resultat.refus['message'])


class MarqueurCompositionImposeeTest(SimpleTestCase):
    """Revue B / C — le marqueur ``composition_imposee`` (sans base)."""

    def test_permutation_abstenue_seulement_si_un_onduleur_est_impose(self):
        from types import SimpleNamespace
        from apps.ventes.domain.composition_imposee import abstention_onduleur
        ligne = SimpleNamespace(designation='Onduleur réseau Huawei 5kW',
                                produit_id=88)
        impose = SimpleNamespace(
            lignes=SimpleNamespace(all=lambda: [ligne]),
            etude_params={'composition_imposee': {
                'produits': {'onduleur': 88, 'panneau': 12}}})
        panneaux_seuls = SimpleNamespace(etude_params={'composition_imposee': {
            'produits': {'onduleur': None, 'panneau': 12}}})
        avertissements = []
        self.assertTrue(abstention_onduleur(impose, ligne, avertissements))
        self.assertEqual(len(avertissements), 1)
        avertissements = []
        self.assertFalse(abstention_onduleur(panneaux_seuls, ligne,
                                             avertissements))
        self.assertFalse(abstention_onduleur(
            SimpleNamespace(etude_params={}), ligne, avertissements))
        self.assertEqual(avertissements, [])

    def test_le_marqueur_ne_passe_jamais_a_une_copie(self):
        from apps.ventes.domain.etudes import etude_params_pour_copie
        copie = etude_params_pour_copie({
            'composition_imposee': {'produits': {'onduleur': 88}},
            'scenario': 'Avec batterie'})
        self.assertNotIn('composition_imposee', copie)
        self.assertEqual(copie.get('scenario'), 'Avec batterie')


class GuardrailTest(TestCase):
    """Le Copilote ne peut PLUS créer un devis vide : seules l'auto-création et
    l'édition par chat subsistent au catalogue."""

    def test_empty_create_actions_gone_auto_present(self):
        from apps.agent.registry import all_actions
        keys = {a.key for a in all_actions()}
        self.assertNotIn('ventes.devis.create', keys)
        self.assertNotIn('ventes.devis.creer', keys)
        self.assertIn('ventes.devis.creer_auto', keys)

    def test_edit_actions_present_with_expected_risk(self):
        from apps.ventes.agent_actions import (
            LIGNE_AJOUTER, LIGNE_MODIFIER, LIGNE_SUPPRIMER, REMISE_DEVIS,
        )
        from apps.agent.registry import RISK_OUTWARD
        # COP-G3 — tout ce qui change un montant du devis → confirmation.
        for action in (LIGNE_AJOUTER, LIGNE_MODIFIER, REMISE_DEVIS,
                       LIGNE_SUPPRIMER):
            self.assertEqual(action.risk, RISK_OUTWARD, action.key)
            self.assertTrue(action.confirm_summary, action.key)

    def test_creer_auto_inputs_have_no_company(self):
        from apps.ventes.agent_actions import CREER_AUTO
        self.assertNotIn('company', CREER_AUTO.inputs.get('properties', {}))


#: ADEV142 — les noyaux de calcul d'une conception résidentielle (module, nom) :
#: leurs appelants les importent à l'appel, l'espion du module les compte tous.
NOYAUX_RESIDENTIELS = (
    ('apps.ventes.domain.creation_auto_residentiel', '_panneaux_dimensionnement_horaire'),
    ('apps.ventes.dimensionnement', 'recommander_taille'),
    ('apps.ventes.etude_horaire', 'etude_horaire_pour_devis'),
    ('apps.ventes.profils_comparatifs', 'profils_comparatifs_estampilles'),
)


class DevisAutoDepuisLaConceptionTest(TestCase):
    """ADEV142 (D-ACAL-97) — le devis automatique LIT la conception courante
    du lead : à jour ⇒ aucun noyau appelé ; absente ou périmée ⇒ UNE relance
    (le moteur tourne une fois, dans la requête) ; le devis reste brouillon."""

    def setUp(self):
        from unittest import mock

        self.company = make_company('auto-conception')
        self.user = User.objects.create_user(
            username='auto-conception', password='x', role_legacy='responsable',
            company=self.company)
        seed_catalogue(self.company)
        coupure = mock.patch('urllib.request.urlopen', side_effect=OSError('ADEV142 hors réseau'))
        coupure.start()
        self.addCleanup(coupure.stop)

    def _lead(self, **extra):
        return Lead.objects.create(company=self.company, nom='Conception', prenom='Lead',
                                   ville=VILLE_ANCRE, facture_hiver=Decimal('1800'), **extra)

    def _compter(self, noyaux):
        """``{nom: espion}`` : chaque noyau espionné (``wraps``) jusqu'à la fin du test."""
        import importlib
        from unittest import mock

        compteurs = {}
        for module, nom in noyaux:
            cible = importlib.import_module(module)
            espion = mock.patch.object(cible, nom, wraps=getattr(cible, nom))
            compteurs[nom] = espion.start()
            self.addCleanup(espion.stop)
        return compteurs

    @staticmethod
    def _espions(noyaux):
        """Les mêmes espions, le temps d'un bloc (``with``)."""
        import contextlib
        import importlib
        from unittest import mock

        @contextlib.contextmanager
        def bloc():
            with contextlib.ExitStack() as pile:
                yield {nom: pile.enter_context(mock.patch.object(
                    importlib.import_module(module), nom,
                    wraps=getattr(importlib.import_module(module), nom))) for module, nom in noyaux}
        return bloc()

    @staticmethod
    def _appels(compteurs):
        return {nom: espion.call_count for nom, espion in compteurs.items()}

    def _relancer(self, lead):
        from apps.ventes.conception.service import relancer
        with self.captureOnCommitCallbacks(execute=True):
            return relancer(lead, company=self.company, declencheur={'origine': 'remplissage', 'champs': []})

    def _creer(self, lead):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as requetes, self.captureOnCommitCallbacks(execute=True):
            devis = build_devis_auto(lead=lead, user=self.user, company=self.company)
        self.requetes = len(requetes)
        return devis

    def test_conception_a_jour_aucun_noyau_appele(self):
        from apps.ventes.models import ConceptionLead

        lead = self._lead()
        version = self._relancer(lead).conception
        compteurs = self._compter(NOYAUX_RESIDENTIELS)
        devis = self._creer(lead)
        self.assertEqual(self._appels(compteurs), {nom: 0 for nom in compteurs})  # mutant « rappeler le moteur »
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        self.assertEqual(ConceptionLead.objects.filter(lead=lead).count(), 1)  # aucune version de plus
        panneaux = {li.variante or '': int(li.quantite) for li in devis.lignes.all() if 'Panneau' in li.designation}
        attendu = {option: valeurs['nb_panneaux']['valeur'] for option, valeurs in version.valeurs.items()}
        self.assertEqual({option: panneaux.get(option, panneaux.get('')) for option in attendu}, attendu)
        # Mesuré le 24/11/2026 : 370 requêtes (budget e2e de la route : 15 s). 01/01/2027 : 454, dont 6 pour les deux
        # lectures de la simulation « sans batterie » du calepinage par un devis à deux options (D-ACAL-416).
        self.assertLess(self.requetes, 465, self.requetes)

    def _absente_ou_perimee(self, perimee):
        from apps.ventes.models import ConceptionLead

        lead = self._lead()
        if perimee:
            self._relancer(lead)
            Lead.objects.filter(pk=lead.pk).update(facture_hiver=Decimal('2600'))
            lead.refresh_from_db()
        from apps.ventes.conception.moteur import calculer_conception
        with self._espions(NOYAUX_RESIDENTIELS) as compteurs:  # UNE exécution du moteur, rien d'écrit
            calculer_conception(lead, self.company)
        une_execution = self._appels(compteurs)
        with self._espions(NOYAUX_RESIDENTIELS) as compteurs:
            devis = self._creer(lead)
        # Le moteur tourne UNE fois (la relance) ; le devis n'appelle aucun noyau de plus.
        appels = self._appels(compteurs)
        self.assertEqual(appels, une_execution)  # mutant « dimensionner au devis » : un appel de plus
        self.assertEqual(appels['_panneaux_dimensionnement_horaire'], 1, appels)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)
        courante = ConceptionLead.objects.get(lead=lead, courante=True)
        self.assertEqual(courante.version, 2 if perimee else 1)
        self.assertEqual(courante.entrees_utilisees['facture_hiver']['valeur'], 2600.0 if perimee else 1800.0)
        # Mesuré le 24/11/2026 : 527 (absente) / 569 (périmée) requêtes, moteur compris.
        self.assertLess(self.requetes, 700, self.requetes)
        return appels

    def test_conception_absente_une_relance_le_moteur_tourne_une_fois(self):
        self._absente_ou_perimee(False)

    def test_conception_perimee_une_relance_le_moteur_tourne_une_fois(self):
        self._absente_ou_perimee(True)


class BatterieServieSansBilanTest(SimpleTestCase):
    """CI lot 70 — le devis auto d'un lead n'a pas de calepinage : le calepinage ne sert
    AUCUN bilan de batterie (D-ACAL-311, un seul calcul batterie : rien à lire). Le bloc
    reste tel quel, sans clé de refus ni ligne « à régler », et il n'est pas périmé (le
    devis lit sa conception sans relancer le noyau horaire). Une trace d'avant (refus ou
    lecture) sans bilan servi aujourd'hui : périmée, une fois. Calepinage illisible : refus dit."""

    SERVI = 'apps.ventes.selectors_calepinage.bilan_batterie_du_calepinage'

    def test_sans_bilan_servi_rien_a_dire_et_pas_de_recalcul(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.horaire import batterie_servie as BS
        bloc = {'batterie_kwh_utile': 4.6, 'gain_avec_batterie_mad': 1200.0}
        brouillon = SimpleNamespace(pk=21, statut='brouillon', mode_installation='residentiel', company=None,
                                    etude_params={})
        with mock.patch(self.SERVI, return_value=None), \
                mock.patch.object(BS, '_tarifs', side_effect=AssertionError('rien à aligner')):
            self.assertIs(BS.batterie_unique(brouillon, bloc), bloc)
            self.assertNotIn(BS.CLE_REFUS, bloc)
            self.assertTrue(BS.batterie_servie_a_jour(brouillon, bloc))
            self.assertEqual(BS.diagnostic_bilan_batterie(brouillon, bloc), (None, BS.MOTIF_SANS_BILAN))
            brouillon.etude_params = {'etude_horaire': bloc}
            self.assertIsNone(BS.refus_a_regler(brouillon))
            ancien_refus = dict(bloc, **{BS.CLE_REFUS: {'motif': 'aucune simulation', 'empreinte': None}})
            self.assertFalse(BS.batterie_servie_a_jour(brouillon, ancien_refus))
            ancienne_lecture = dict(bloc, **{BS.CLE_BLOC: {'empreinte': BS.empreinte_servi({'restitue_kwh_an': 9})}})
            self.assertFalse(BS.batterie_servie_a_jour(brouillon, ancienne_lecture))
        with mock.patch(self.SERVI, side_effect=RuntimeError('illisible')):
            refuse = BS.batterie_unique(brouillon, bloc)
            self.assertIn('illisible', refuse[BS.CLE_REFUS]['motif'])
            self.assertFalse(BS.batterie_servie_a_jour(brouillon, bloc))
        # Bilan servi, brouillon sans trace : périmé (recalculé une fois) — inchangé.
        with mock.patch(self.SERVI, return_value={'restitue_kwh_an': 9}):
            self.assertFalse(BS.batterie_servie_a_jour(brouillon, bloc))
