# -*- coding: utf-8 -*-
"""U3 — UNE SEULE SOURCE DE VÉRITÉ pour la composition résidentielle.

Ce que ces tests verrouillent, et pourquoi :

Le 20/08/2026 le fondateur constate en production « il y a encore DEUX sortes
de devis ». C'était vrai : l'écran composait le kit en JavaScript
(``solar.js::autoFillLines``) pendant que le serveur le composait en Python
(``services.composition_residentielle``). Deux implémentations de la même
règle métier dérivent toujours — et elles avaient dérivé sur QUATRE points
mesurables : le câble au mètre (l'écran en posait deux lignes, le serveur
aucune), les marques épinglées, l'ordre des lignes, et l'arrondi du nombre de
panneaux.

Depuis U3, la composition vit UNIQUEMENT côté serveur et deux chemins la
lisent :

* ``POST /ventes/devis/composition/`` — le DRY-RUN : il compose et rend les
  lignes sans RIEN créer (l'écran générateur préremplit avec) ;
* ``POST /ventes/devis/auto/`` — il compose ET crée (la fiche lead).

**Le test de non-divergence** ci-dessous est celui qui compte : pour la même
entrée, les DEUX chemins doivent produire EXACTEMENT les mêmes lignes. Tant
qu'il est vert, il ne peut pas exister deux sortes de devis — c'est
littéralement la même composition qu'on lit deux fois.

Run :
    python manage.py test apps.ventes.tests.test_composition_source_unique -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.stock.models import Produit
from apps.ventes import services

User = get_user_model()

AUTO_URL = '/api/django/ventes/devis/auto/'
COMPO_URL = '/api/django/ventes/devis/composition/'

#: Catalogue riche : il porte de quoi éprouver CHAQUE règle migrée — deux
#: onduleurs (forme deux options), deux capacités de batterie, les deux
#: structures, et surtout les DEUX conditionnements de câble (au mètre ET
#: rouleau) pour prouver que seul le mètre est coté.
CATALOGUE = [
    ('Panneau Canadien Solar 710W', 'PAN710', '1450'),
    ('Panneau Jinko 550W', 'PAN550', '1100'),
    ('Onduleur réseau Huawei 5kW Monophasé', 'ONDR5', '14000'),
    ('Onduleur hybride Deye 5kW Monophasé', 'ONDH5', '17000'),
    ('Batterie Dyness 5 kWh', 'BAT5', '16000'),
    ('Batterie Dyness 10 kWh', 'BAT10', '30000'),
    ('Structures acier', 'STR-ACIER', '500'),
    ('Structures aluminium', 'STR-ALU', '850'),
    ('Socles', 'SOC', '80'),
    ('Smart Meter', 'SMART', '1800'),
    ('Wifi Dongle', 'WIFI', '1200'),
    ('Câble solaire Nexans 6 mm² (au mètre)', 'CAB-DC-M', '14.40'),
    ('Câble de terre Nexans 6 mm² (au mètre)', 'CAB-TER-M', '14.40'),
    # Le PIÈGE de l'incident fondateur du 19/08 : un rouleau de 100 m, chiffré,
    # que personne ne doit jamais quantifier EN MÈTRES (60 « unités » de
    # rouleau = 71 400 MAD de câble).
    ('Câble solaire 6mm² (100m)', 'CAB-DC-ROLL', '1190'),
    ('Accessoires', 'ACC', '2000'),
    ('Tableau De Protection AC/DC', 'TAB', '2000'),
    ('Installation', 'INST', '4800'),
    ('Transport', 'TRANS', '1000'),
]


def make_company(slug):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    return company


def seed(company):
    for nom, sku, prix in CATALOGUE:
        Produit.objects.create(
            company=company, nom=nom, sku='%s-%s' % (sku, company.pk),
            prix_vente=Decimal(prix), prix_achat=Decimal('1'),
            quantite_stock=1000)


def auth_client(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION='Bearer %s' % AccessToken.for_user(user))
    return api


class _Base(TestCase):
    slug = 'u3-source-unique'

    def setUp(self):
        self.company = make_company(self.slug)
        self.user = User.objects.create_user(
            username='u3-%s' % self.slug, password='x',
            company=self.company, role_legacy='admin')
        seed(self.company)
        self.api = auth_client(self.user)

    def lead(self, **extra):
        return Lead.objects.create(
            company=self.company, nom='Source', prenom='Unique',
            email='u3@example.com', **extra)

    @staticmethod
    def _sou(valeur):
        """Prix au centime — les deux chemins doivent tomber sur le MÊME, mais
        rien n'oblige leurs représentations à porter le même nombre de
        décimales : c'est la VALEUR qui est le contrat, pas sa chaîne."""
        return Decimal(str(valeur)).quantize(Decimal('0.01'))

    @classmethod
    def _empreinte_devis(cls, devis):
        """Ce qui doit concorder entre les deux chemins, dans l'ORDRE."""
        return [
            (li.designation, int(li.quantite), cls._sou(li.prix_unitaire))
            for li in devis.lignes.order_by('ordre', 'id')
        ]

    @classmethod
    def _empreinte_dry_run(cls, charge):
        return [
            (li['designation'], li['quantite'], cls._sou(li['prix_unitaire_ht']))
            for li in charge['lignes']
        ]


class LeDryRunEtLaCreationNeDiverguentPas(_Base):
    """LE test de U3 : une entrée, deux chemins, des lignes IDENTIQUES."""

    slug = 'u3-non-divergence'

    def test_meme_entree_memes_lignes_par_les_deux_chemins(self):
        lead = self.lead(taille_souhaitee_kwc=Decimal('5'))

        cree = self.api.post(AUTO_URL, {'lead': lead.id}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        from apps.ventes.models import Devis
        devis = Devis.objects.get(pk=cree.data['id'])

        # Le dry-run reçoit EXACTEMENT ce que le devis a réellement retenu :
        # sa puissance. Si les deux chemins composaient différemment, c'est
        # ici que ça se verrait — c'est tout l'objet du test.
        blanc = self.api.post(COMPO_URL, {
            'kwc': devis.etude_params['puissance_kwc'],
            'panel_watt': 710,
        }, format='json')
        self.assertEqual(blanc.status_code, 200, blanc.data)

        self.assertEqual(
            self._empreinte_devis(devis),
            self._empreinte_dry_run(blanc.data),
            'le dry-run et la création ne composent plus la même chose : '
            'il existe à nouveau DEUX sortes de devis')
        # Garde-fou du garde-fou : une empreinte vide passerait l'égalité
        # ci-dessus sans rien prouver.
        self.assertGreater(len(blanc.data['lignes']), 5)

    def test_composition_imposee_meme_kit_a_blanc_et_a_la_creation(self):
        """COP2-V3 (règle U3) — la composition IMPOSÉE compose le MÊME kit
        par le dry-run et par la création : onduleur imposé à l'unité,
        batterie imposée, compte de panneaux souverain."""
        corps = {'nb_panneaux': 9, 'onduleur_kw': 5,
                 'onduleur_phase': 'monophase', 'batterie_kwh': 5}
        lead = self.lead(ville='Casablanca')
        cree = self.api.post(AUTO_URL, {'lead': lead.id, **corps},
                             format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        from apps.ventes.models import Devis
        devis = Devis.objects.get(pk=cree.data['id'])
        blanc = self.api.post(COMPO_URL, {'lead': lead.id, **corps},
                              format='json')
        self.assertEqual(blanc.status_code, 200, blanc.data)
        self.assertEqual(self._empreinte_devis(devis),
                         self._empreinte_dry_run(blanc.data))
        par_nom = {d: q for d, q, _p in self._empreinte_devis(devis)}
        self.assertEqual(par_nom['Onduleur hybride Deye 5kW Monophasé'], 1)
        self.assertEqual(par_nom['Panneau Canadien Solar 710W'], 9)
        self.assertEqual(par_nom['Batterie Dyness 5 kWh'], 1)
        self.assertNotIn('Onduleur réseau Huawei 5kW Monophasé', par_nom)
        # 10 kWh : deux banques servent (Dyness 5 × 2, Dyness 10 × 1) — le
        # serveur ne choisit pas : 409 ``choix`` nommant les deux, à blanc
        # comme à la création.
        for url in (COMPO_URL, AUTO_URL):
            refus = self.api.post(url, {'lead': lead.id, **corps,
                                        'batterie_kwh': 10}, format='json')
            self.assertEqual(refus.status_code, 409, refus.data)
            self.assertEqual(len(refus.data['choix']), 2)

    def test_nb_panneaux_seul_reste_l_entree_non_imposee_du_dry_run(self):
        """COP2-V3 — sur le dry-run, ``nb_panneaux`` SEUL est l'entrée
        historique ``{kwc | nb_panneaux}`` : aucun mode imposé (le wattage
        demandé est lu, ni 409 de panneau 710 Wc, ni alerte « imposée »),
        avec ou sans lead."""
        lead = self.lead(ville='Casablanca')
        for corps in ({'nb_panneaux': 8, 'panel_watt': 550},
                      {'lead': lead.id, 'nb_panneaux': 8, 'panel_watt': 550},
                      {'nb_panneaux': 250, 'panel_watt': 550}):
            with self.subTest(corps=corps):
                reponse = self.api.post(COMPO_URL, corps, format='json')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(reponse.data['nb_panneaux'],
                                 corps['nb_panneaux'])
                self.assertIn('Panneau Jinko 550W',
                              [li['designation'] for li in reponse.data['lignes']])
                self.assertFalse(any(
                    'imposée' in a for a in reponse.data['avertissements']))
                from apps.ventes.domain.scenario import SCENARIO_LES_DEUX
                self.assertEqual(reponse.data['scenario'], SCENARIO_LES_DEUX)

    def test_le_dry_run_ne_cree_rien(self):
        """« À blanc » veut dire à blanc : aucun devis, aucune ligne."""
        from apps.ventes.models import Devis, LigneDevis
        avant = (Devis.objects.count(), LigneDevis.objects.count())
        reponse = self.api.post(
            COMPO_URL, {'kwc': 5, 'panel_watt': 710}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['lignes'])
        self.assertEqual(
            (Devis.objects.count(), LigneDevis.objects.count()), avant)

    def test_le_dry_run_est_company_scope(self):
        """Le catalogue d'une autre société ne fuite jamais dans la compo."""
        autre = make_company('u3-autre-societe')
        Produit.objects.create(
            company=autre, nom='Panneau Espion 999W', sku='SPY-999',
            prix_vente=Decimal('1'), prix_achat=Decimal('1'),
            quantite_stock=10)
        reponse = self.api.post(
            COMPO_URL, {'kwc': 5, 'panel_watt': 710}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn(
            'Espion',
            ' '.join(li['designation'] for li in reponse.data['lignes']))


class LeDryRunSansLeadLitLesPhasesDeLEcran(_Base):
    """R11-20 — sans lead, le raccordement se saisit sur le générateur."""

    slug = 'r1120-phases'

    def test_sans_lead_le_refus_nomme_le_champ_de_l_ecran_et_la_saisie_compte(self):
        for nom, sku in (('Onduleur réseau Huawei 10kW Triphasé', 'T10'),
                         ('Onduleur hybride Deye 10kW Triphasé', 'H10')):
            Produit.objects.create(company=self.company, nom=nom, sku='%s-%s' % (sku, self.company.pk),
                                   prix_vente=Decimal('20000'), prix_achat=Decimal('1'), quantite_stock=10)
        muet = self.api.post(COMPO_URL, {'kwc': 10, 'panel_watt': 710}, format='json')
        self.assertEqual(muet.status_code, 200, muet.data)
        dits = ' '.join(muet.data['avertissements'])
        self.assertIn('choisissez « Phases du compteur » sur cet écran', dits)
        self.assertNotIn('sur la fiche', dits)

        mono = self.api.post(COMPO_URL, {'kwc': 10, 'panel_watt': 710, 'phase': 'monophase'}, format='json')
        self.assertEqual(mono.status_code, 200, mono.data)
        self.assertNotIn('Raccordement non renseigné', ' '.join(mono.data['avertissements']))
        self.assertEqual([li['designation'] for li in mono.data['lignes'] if 'Triphasé' in li['designation']], [])


class LeDryRunSuitLeRaccordementDeLaFiche(_Base):
    """D-VENTES-12 (02/01/2027, « Yes, follow it ») — « Auto-remplir » suit le raccordement de la fiche."""

    slug = 'ventes12-raccordement'

    def setUp(self):
        super().setUp()
        for nom, sku, prix in (('Onduleur réseau Huawei 10kW Triphasé', 'T10', '20000'),
                               ('Onduleur hybride Deye 10kW Triphasé', 'H10', '30000'),
                               ('Onduleur réseau Huawei 8kW Monophasé', 'M8', '18000'),
                               ('Onduleur hybride Deye 8kW Monophasé', 'HM8', '28000')):
            Produit.objects.create(company=self.company, nom=nom, sku='%s-%s' % (sku, self.company.pk),
                                   prix_vente=Decimal(prix), prix_achat=Decimal('1'), quantite_stock=10)

    def _blanc(self, lead, kwc=14.2):
        reponse = self.api.post(COMPO_URL, {'lead': lead.id, 'kwc': kwc, 'panel_watt': 710}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data, [li['designation'] for li in reponse.data['lignes'] if 'Onduleur' in li['designation']]

    def test_la_fiche_decide_et_le_devis_enregistre_dit_pareil(self):
        for raccordement, attendu, exclu in (('monophase', 'Monophasé', 'Triphasé'),
                                             ('triphase', 'Triphasé', 'Monophasé')):
            with self.subTest(raccordement):
                lead = self.lead(ville='Casablanca', raccordement=raccordement,
                                 taille_souhaitee_kwc=Decimal('14.2'))
                blanc, onduleurs = self._blanc(lead)
                self.assertEqual(len(onduleurs), 2)
                for nom in onduleurs:
                    self.assertIn(attendu, nom)
                    self.assertNotIn(exclu, nom)
                self.assertNotIn('Raccordement non renseigné', ' '.join(blanc['avertissements']))
                cree = self.api.post(AUTO_URL, {'lead': lead.id}, format='json')
                self.assertEqual(cree.status_code, 201, cree.data)
                from apps.ventes.models import Devis
                enregistre = [li.designation for li in Devis.objects.get(pk=cree.data['devis_id']).lignes.all()
                              if 'Onduleur' in li.designation]
                self.assertEqual(sorted(enregistre), sorted(onduleurs))

    def test_un_petit_lead_triphase_ne_recoit_pas_de_monophase(self):
        _, onduleurs = self._blanc(self.lead(raccordement='triphase'), kwc=5)
        self.assertEqual([nom for nom in onduleurs if 'Triphasé' not in nom], [])

    def test_sans_raccordement_les_lignes_d_avant_et_la_supposition_dite(self):
        """Les lignes sont celles du dry-run sans lead ni phase ; ce qui est supposé est écrit."""
        for raccordement in ('', 'inconnu'):
            for kwc, suppose in ((14.2, 'TRIPHASÉ'), (5, 'MONOPHASÉ')):
                with self.subTest(raccordement=raccordement, kwc=kwc):
                    blanc, _ = self._blanc(self.lead(raccordement=raccordement), kwc=kwc)
                    temoin = self.api.post(COMPO_URL, {'kwc': kwc, 'panel_watt': 710}, format='json').data
                    self.assertEqual(self._empreinte_dry_run(blanc), self._empreinte_dry_run(temoin))
                    dits = [a for a in blanc['avertissements'] if 'Raccordement non renseigné' in a]
                    self.assertEqual(len(dits), 1, blanc['avertissements'])
                    self.assertIn(suppose, dits[0])
                    self.assertIn('renseignez le raccordement sur la fiche', dits[0])

    def test_fiche_muette_la_phase_du_calepinage_compte_et_se_dit(self):
        """Comme l'aperçu et le devis automatique : la phase saisie au calepinage, avec sa provenance."""
        from unittest import mock
        with mock.patch('apps.ventes.selectors_calepinage.phase_saisie_du_lead', return_value='monophase'):
            blanc, onduleurs = self._blanc(self.lead())
        self.assertEqual([nom for nom in onduleurs if 'Triphasé' in nom], [])
        self.assertIn('lue dans les Saisies électriques', ' '.join(blanc['avertissements']))

    def test_le_panneau_par_defaut_reste_celui_de_la_societe(self):
        """Connaître le raccordement ne fait pas perdre le panneau désigné au stock (D-ACAL-169)."""
        from unittest import mock

        from apps.ventes.domain.panneau_defaut import PanneauAuto
        autre = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 710W', sku='JK710-%s' % self.company.pk,
            prix_vente=Decimal('1500'), prix_achat=Decimal('1'), quantite_stock=10)
        with mock.patch('apps.ventes.domain.panneau_defaut.panneau_auto_composition',
                        return_value=PanneauAuto(produit_id=autre.pk, watt=710, nom=autre.nom, source='designe')):
            blanc, _ = self._blanc(self.lead(raccordement='monophase'), kwc=5)
        self.assertEqual({li['designation'] for li in blanc['lignes'] if li['role'] == 'panneau'}, {autre.nom})


class LesReglesMigreesViventCoteServeur(_Base):
    """Les trois règles qui n'existaient QUE dans solar.js y sont désormais."""

    slug = 'u3-regles-migrees'

    def _compo(self, **extra):
        charge = {'kwc': 5, 'panel_watt': 710}
        charge.update(extra)
        reponse = self.api.post(COMPO_URL, charge, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_c4_le_cable_est_compose_au_metre(self):
        """C4 — le serveur compose les DEUX câbles, et SEULEMENT au mètre.

        Avant U3 le serveur n'en composait aucun (son classifieur ignorait le
        mot « câble ») : le devis serveur partait sans câblage là où l'écran
        en posait deux lignes.
        """
        data = self._compo()
        par_role = {li['role']: li for li in data['lignes']}
        self.assertIn('cable_dc', par_role)
        self.assertIn('cable_terre', par_role)
        # 60 m par PAIRE de MPPT (repli fondateur explicite : 1 paire).
        self.assertEqual(par_role['cable_dc']['quantite'], 60)
        # 25 m de base + 15 m par palier de 5 kWc.
        self.assertEqual(par_role['cable_terre']['quantite'], 40)
        self.assertIn('au mètre', par_role['cable_dc']['designation'])

    def test_c4_le_rouleau_n_est_jamais_quantifie_en_metres(self):
        """Le piège du 19/08 : 60 « unités » d'un rouleau de 100 m."""
        data = self._compo()
        designations = [li['designation'] for li in data['lignes']]
        self.assertNotIn('Câble solaire 6mm² (100m)', designations)

    def test_c4_le_metrage_dc_suit_les_paires_de_mppt(self):
        data = self._compo(mppt_paires=3)
        par_role = {li['role']: li for li in data['lignes']}
        self.assertEqual(par_role['cable_dc']['quantite'], 180)
        # Le câble de TERRE, lui, suit les paliers de puissance, pas les paires.
        self.assertEqual(par_role['cable_terre']['quantite'], 40)

    def test_pvmrq_une_marque_epinglee_restreint_le_vivier(self):
        from apps.ventes.models import ParametresGammes
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={'marques': {
                ParametresGammes.SLOT_ESSENTIELLE: {'panneau': 'Jinko'}}})
        data = self._compo()
        panneau = next(li for li in data['lignes'] if li['role'] == 'panneau')
        self.assertIn('Jinko', panneau['designation'])
        self.assertEqual(data['marques_manquantes'], [])

    def test_pvmrq_une_marque_introuvable_est_DITE_jamais_remplacee(self):
        """Ordre fondateur #5 : jamais de substitution silencieuse."""
        from apps.ventes.models import ParametresGammes
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={'marques': {
                ParametresGammes.SLOT_ESSENTIELLE: {'panneau': 'Trina'}}})
        data = self._compo()
        self.assertEqual(
            [m['role'] for m in data['marques_manquantes']], ['panneau'])
        self.assertEqual(
            data['marques_manquantes'][0]['libelle_role'], 'Panneaux')
        # Le vivier est VIDE : aucune ligne panneau — surtout pas une autre marque.
        self.assertFalse(
            [li for li in data['lignes'] if li['role'] == 'panneau'])

    def test_enf11_marques_manquantes_declarees_comme_objets(self):
        """Fuzz nocturne : la réponse sert des objets {role, marque,
        libelle_role} (lus ainsi par l'écran) — l'OpenAPI ne les déclare plus
        comme des chaînes."""
        from apps.ventes.views.openapi_docs import CompositionResponse
        # ``_ser`` rend une INSTANCE (inline_serializer), pas une classe.
        champ = CompositionResponse.fields['marques_manquantes']
        self.assertEqual(
            set(champ.child.fields), {'role', 'marque', 'libelle_role'})

    def test_pvmrq_la_creation_REFUSE_plutot_que_de_livrer_sans_panneaux(self):
        """La garde ne vivait que dans l'écran : le chemin serveur livrait un
        devis sans panneaux, à un prix effondré. Il refuse désormais."""
        from apps.ventes.models import Devis, ParametresGammes
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={'marques': {
                ParametresGammes.SLOT_ESSENTIELLE: {'panneau': 'Trina'}}})
        avant = Devis.objects.count()
        reponse = self.api.post(
            AUTO_URL, {'lead': self.lead(taille_souhaitee_kwc=Decimal('5')).id},
            format='json')
        # CI #997 fuzz (3dc8d2879) : refus d'ÉTAT de la fiche/du catalogue
        # publié en 409 par devis/auto/ (ErreurComposition).
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('Trina', reponse.data['detail'])
        self.assertIn('Panneaux', reponse.data['detail'])
        # Et surtout : AUCUN brouillon amputé ne reste derrière l'erreur.
        self.assertEqual(Devis.objects.count(), avant)

    def test_pvord_l_ordre_par_defaut_de_la_societe_est_applique(self):
        from apps.ventes.models import ParametresGammes
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={'ordre_lignes': ['panneau', 'transport']})
        data = self._compo()
        roles = [li['role'] for li in data['lignes']]
        self.assertEqual(roles[0], 'panneau')
        self.assertEqual(roles[1], 'transport')
        # Les rôles non préférés gardent leur rang canonique, DERRIÈRE.
        self.assertIn('onduleur_reseau', roles[2:])
        # L'ordre rendu est bien celui des index (le dry-run ne ment pas).
        self.assertEqual([li['ordre'] for li in data['lignes']],
                         list(range(len(data['lignes']))))

    def test_pvord_l_ordre_survit_a_la_creation(self):
        """PVORD ne vaut que si les lignes CRÉÉES le portent aussi."""
        from apps.ventes.models import Devis, ParametresGammes
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={'ordre_lignes': ['panneau', 'transport']})
        reponse = self.api.post(
            AUTO_URL, {'lead': self.lead(taille_souhaitee_kwc=Decimal('5')).id},
            format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        devis = Devis.objects.get(pk=reponse.data['id'])
        lignes = list(devis.lignes.order_by('ordre', 'id'))
        self.assertIn('Panneau', lignes[0].designation)
        self.assertIn('Transport', lignes[1].designation)

    def test_u1_le_plafond_de_panneaux_est_celui_du_serveur(self):
        """U1 vu depuis la composition : 5 kWc en 710 Wc = 8 panneaux."""
        data = self._compo(kwc=5, panel_watt=710)
        panneau = next(li for li in data['lignes'] if li['role'] == 'panneau')
        self.assertEqual(panneau['quantite'], 8)
        self.assertEqual(data['nb_panneaux'], 8)
        # Structures = 1/panneau, socles = 2/panneau : les effets en cascade
        # suivent le plafond, ils ne restent pas sur l'ancien arrondi.
        par_role = {li['role']: li for li in data['lignes']}
        self.assertEqual(par_role['structure_acier']['quantite'], 8)
        self.assertEqual(par_role['socle']['quantite'], 16)

    def test_u2_le_dry_run_propose_les_deux_options_par_defaut(self):
        data = self._compo()
        roles = [li['role'] for li in data['lignes']]
        self.assertIn('onduleur_reseau', roles)
        self.assertIn('onduleur_hybride', roles)
        self.assertIn('batterie', roles)
        self.assertEqual(data['scenario'], 'Les deux (Sans + Avec)')

    def test_u2_un_scenario_explicite_reste_souverain(self):
        sans = self._compo(scenario='sans')
        self.assertNotIn('onduleur_hybride',
                         [li['role'] for li in sans['lignes']])
        self.assertNotIn('batterie', [li['role'] for li in sans['lignes']])
        avec = self._compo(scenario='avec')
        self.assertNotIn('onduleur_reseau',
                         [li['role'] for li in avec['lignes']])
        self.assertIn('batterie', [li['role'] for li in avec['lignes']])

    def test_le_ttc_rendu_est_derive_du_ht_stocke(self):
        """L'écran saisit en TTC mais la base fait foi en HT : le dry-run rend
        les deux, et le TTC doit être exactement le HT × (1 + TVA)."""
        data = self._compo(taux_tva=20)
        for ligne in data['lignes']:
            attendu = (Decimal(ligne['prix_unitaire_ht'])
                       * Decimal('1.20')).quantize(Decimal('0.01'))
            self.assertEqual(Decimal(ligne['prix_unitaire_ttc']), attendu,
                             ligne['designation'])


class LeDryRunComposeLesDeuxOptimiseurs(_Base):
    """U3COMPOSE (26/08/2026) — `dimensionnement_avec` fusionne les DEUX
    champs (L-2OPT), exactement comme `POST /ventes/devis/auto/` : le
    dry-run doit rester la MÊME source de vérité pour l'axe batterie, pas
    seulement pour le champ sans stockage. Avant ce correctif, la vue lisait
    tout SAUF `dimensionnement_avec` alors que `composer_devis_residentiel`
    le supporte depuis L-2OPT — l'aperçu écran ne pouvait donc jamais
    afficher le second optimum que la création, elle, composait déjà."""

    slug = 'u3-deux-optimiseurs'

    def test_dimensionnement_avec_fusionne_les_deux_champs(self):
        reponse = self.api.post(COMPO_URL, {
            'kwc': 5, 'panel_watt': 710, 'scenario': 'les_deux',
            'dimensionnement_avec': {'nb_panneaux': 10, 'kwc': 6.2,
                                     'batterie_kwh': 10.0},
        }, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        data = reponse.data
        self.assertTrue(data['variantes'])
        # Le champ SANS (compat écran historique) reste celui de `kwc`/8 ;
        # le second optimum est rendu à côté, jamais à sa place.
        self.assertEqual(data['nb_panneaux'], 8)
        self.assertEqual(data['nb_panneaux_avec'], 10)

        panneaux = [li for li in data['lignes'] if li['role'] == 'panneau']
        self.assertEqual(
            sorted((li['quantite'], li['variante']) for li in panneaux),
            [(8, 'sans'), (10, 'avec')])
        # La batterie n'existe QUE dans l'option avec, et personne d'autre.
        batteries = [li for li in data['lignes'] if li['role'] == 'batterie']
        self.assertEqual([li['variante'] for li in batteries], ['avec'])
        self.assertIn('10 kWh', batteries[0]['designation'])
        # Ce qui ne dépend pas du champ (transport) reste une ligne UNIQUE,
        # commune — jamais dédoublée par la fusion.
        transport = [li for li in data['lignes'] if li['role'] == 'transport']
        self.assertEqual(len(transport), 1)
        self.assertEqual(transport[0]['variante'], '')

    def test_sans_dimensionnement_avec_les_onduleurs_se_repartissent(self):
        """RSIZ3 (27/10/2026) — sans l'axe batterie, les deux options se
        composent sur le MÊME champ, mais jamais plus en forme commune :
        l'onduleur réseau part dans « sans », l'hybride et la batterie dans
        « avec » ; le champ (panneaux) reste commun."""
        reponse = self.api.post(COMPO_URL, {
            'kwc': 5, 'panel_watt': 710, 'scenario': 'les_deux',
        }, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        par_role = {}
        for li in reponse.data['lignes']:
            par_role.setdefault(li['role'], set()).add(li['variante'])
        self.assertEqual(par_role['onduleur_reseau'], {'sans'})
        self.assertEqual(par_role['onduleur_hybride'], {'avec'})
        self.assertEqual(par_role['batterie'], {'avec'})
        self.assertEqual(par_role['panneau'], {''})
        self.assertEqual(
            reponse.data['nb_panneaux_avec'], reponse.data['nb_panneaux'])

    def test_dimensionnement_avec_pas_un_objet_c_est_400(self):
        """CI #997 fuzz — le schéma publie un OBJET de nombres : une autre
        valeur (texte, ``null`` dans l'objet) était acceptée en silence alors
        qu'elle viole le contrat — 400 nommé, jamais un chiffre inventé."""
        for avec in ('pas un objet', {'batterie_kwh': None}):
            reponse = self.api.post(COMPO_URL, {
                'kwc': 5, 'panel_watt': 710, 'dimensionnement_avec': avec,
            }, format='json')
            self.assertEqual(reponse.status_code, 400, (avec, reponse.data))
            self.assertIn('dimensionnement_avec', reponse.data)

    def test_dimensionnement_avec_valeur_non_numerique_c_est_400(self):
        reponse = self.api.post(COMPO_URL, {
            'kwc': 5, 'panel_watt': 710,
            'dimensionnement_avec': {'nb_panneaux': 'beaucoup'},
        }, format='json')
        self.assertEqual(reponse.status_code, 400)


class LeDryRunRefuseCeQuIlNeSaitPasComposer(_Base):
    slug = 'u3-gardes-dry-run'

    def test_sans_puissance_ni_panneaux_c_est_400(self):
        reponse = self.api.post(COMPO_URL, {}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_scenario_inconnu_c_est_400(self):
        # CI #997 fuzz — les scénarios servis sont PUBLIÉS (énumération) : un
        # autre texte viole le schéma (400), il n'était refusé qu'en 422.
        reponse = self.api.post(
            COMPO_URL, {'kwc': 5, 'scenario': 'peut-etre'}, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertIn('scenario', reponse.data)

    def test_types_json_stricts_c_est_400(self):
        # CI #997 fuzz — nombres et drapeau JSON réels (``"5"`` était relu par
        # ``Decimal``, ``"oui"`` valait vrai).
        for corps in ({'kwc': '5'}, {'kwc': 5, 'hors_reseau': 'oui'},
                      {'kwc': 0}, {'nb_panneaux': 1.5}, {'kwc': True}):
            reponse = self.api.post(COMPO_URL, corps, format='json')
            self.assertEqual(reponse.status_code, 400, (corps, reponse.data))

    def test_valeur_non_numerique_c_est_400(self):
        reponse = self.api.post(
            COMPO_URL, {'kwc': 'beaucoup'}, format='json')
        self.assertEqual(reponse.status_code, 400)

    def test_catalogue_qui_s_y_oppose_c_est_409(self):
        # CI #1003 fuzz — corps CONFORME au schéma (site isolé demandé) mais
        # aucun onduleur autonome tarifé au catalogue : refus d'ÉTAT, 409
        # (était 422, hors des codes d'un corps valide), même corps lu par
        # l'écran ({detail, field}).
        reponse = self.api.post(
            COMPO_URL, {'kwc': 5, 'hors_reseau': True}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['field'], 'hors_reseau')
        self.assertIn('off-grid', reponse.data['detail'])

    def test_authentification_requise(self):
        self.assertEqual(
            APIClient().post(COMPO_URL, {'kwc': 5}, format='json').status_code,
            401)

    def test_nb_panneaux_seul_suffit(self):
        """kWc OU nombre de panneaux : l'un se déduit de l'autre."""
        reponse = self.api.post(
            COMPO_URL, {'nb_panneaux': 8, 'panel_watt': 710}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['nb_panneaux'], 8)

    def test_corps_sans_puissance_ni_panneaux_400_et_corps_publie_requis(self):
        """api-fuzz — « une puissance OU un nombre de panneaux » est requis :
        sans corps, le serveur répond 400 ET le schéma publié rend le corps
        obligatoire (le fuzz envoyait un corps absent, « conforme »)."""
        from django.urls import include, path
        from drf_spectacular.generators import SchemaGenerator

        self.assertEqual(self.api.post(COMPO_URL).status_code, 400)
        schema = SchemaGenerator(patterns=[
            path('api/django/ventes/', include('apps.ventes.urls'))
        ]).get_schema(request=None, public=True)
        operation = next(
            item['post'] for chemin, item in schema['paths'].items()
            if chemin.endswith('devis/composition/'))
        self.assertTrue(operation['requestBody'].get('required'))


class LaFonctionPureResteApplelableSansReglage(_Base):
    """Sans réglage de gamme, la composition doit rester ce qu'elle était."""

    slug = 'u3-defauts'

    def test_sans_marque_ni_ordre_l_ordre_est_canonique(self):
        lignes = services.composition_residentielle(
            services.catalogue_de_la_societe(self.company),
            kwc=5, panel_watt=710, deux_options=True)
        roles = list(lignes.roles)
        self.assertEqual(roles[0], 'onduleur_reseau')
        self.assertEqual(roles[1], 'onduleur_hybride')
        self.assertEqual(list(lignes.marques_manquantes), [])
        # Le wattage RÉELLEMENT retenu est rendu (jamais un kWc théorique).
        self.assertEqual(lignes.panel_watt_reel, 710)
        self.assertEqual(lignes.kwc_reel, 5.68)

    def test_le_resultat_reste_une_liste_pour_les_appelants_historiques(self):
        lignes = services.composition_residentielle(
            services.catalogue_de_la_societe(self.company),
            kwc=5, panel_watt=710)
        self.assertIsInstance(lignes, list)
        self.assertTrue(all(hasattr(li, 'designation') for li in lignes))


class STKCAT7LeVivierTypeNeDivergePasSansId(_Base):
    """STKCAT7 — le rail « catégorie typée » n'est PAS une seconde sorte de
    devis.

    Un produit typé ``structure`` par sa CATÉGORIE (une pergola : son nom ne
    contient pas « structure ») entre bien au vivier, mais le toggle acier/alu
    ne le voit JAMAIS. Sur LE kit semé de ce module — celui du test de
    non-divergence — ajouter une pergola au catalogue ne doit donc rien changer
    du tout : mêmes lignes, mêmes rôles, mêmes quantités, mêmes prix.
    """

    slug = 'stkcat7-vivier-type'

    def _empreinte_pure(self, **extra):
        lignes = services.composition_residentielle(
            services.catalogue_de_la_societe(self.company),
            kwc=5, panel_watt=710, deux_options=True, **extra)
        return [(role, li.designation, li.quantite, li.prix_unitaire)
                for role, li in zip(lignes.roles, lignes)]

    def _semer_pergola(self):
        from apps.stock.models import Categorie
        categorie = Categorie.objects.create(
            company=self.company, nom='STKCAT7 Structures spéciales',
            ordre=15, type_equipement=Categorie.TypeEquipement.STRUCTURE)
        return Produit.objects.create(
            company=self.company, nom='Pergola acier 4x3',
            sku='PERGOLA-%s' % self.company.pk, categorie=categorie,
            prix_vente=Decimal('18000'), prix_achat=Decimal('1'),
            quantite_stock=5)

    def test_le_kit_seme_est_byte_identique_apres_l_ajout_d_une_pergola(self):
        avant = self._empreinte_pure()
        self._semer_pergola()
        self.assertEqual(self._empreinte_pure(), avant)

    def test_le_dry_run_reste_byte_identique(self):
        avant = self.api.post(
            COMPO_URL, {'kwc': 5, 'panel_watt': 710}, format='json')
        self.assertEqual(avant.status_code, 200, avant.data)
        self._semer_pergola()
        apres = self.api.post(
            COMPO_URL, {'kwc': 5, 'panel_watt': 710}, format='json')
        self.assertEqual(apres.status_code, 200, apres.data)
        self.assertEqual(self._empreinte_dry_run(apres.data),
                         self._empreinte_dry_run(avant.data))

    def test_avec_l_id_la_pergola_remplace_la_structure_acier(self):
        """Et le rôle émis suit le NOM du produit RETENU (règle du contrat) :
        « Pergola acier » porte encore « acier », donc ``structure_acier``."""
        pergola = self._semer_pergola()
        empreinte = self._empreinte_pure(structure_produit_id=pergola.id)
        structures = [(role, designation)
                      for role, designation, _q, _p in empreinte
                      if role.startswith('structure')]
        self.assertEqual(structures,
                         [('structure_acier', 'Pergola acier 4x3')])


class LeVivierEstLuUneFoisParRequete(_Base):
    """Lot 25, point 3 — ``resolution_catalogue.vivier`` est mémorisé pour la requête HTTP
    (``core.request_cache``) : la liste des devis le demandait une fois par calepinage lu
    (appelant de production : ``ventes/conception/porte_calepinage.py`` ``_designations``,
    sous ``selectors_conception._empreinte_des_entrees``). Mêmes ``Entree`` qu'hors requête,
    jamais d'une société à l'autre ni d'une requête à l'autre, un produit enregistré le
    périme, chaque appelant a sa copie."""

    slug = 'lot25-vivier-requete'

    @staticmethod
    def _lire(company):
        from apps.ventes.domain.resolution_catalogue import vivier
        return vivier(company)

    def test_une_lecture_par_requete_et_par_societe(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from core import request_cache

        voisine = make_company('lot25-vivier-voisine')
        seed(voisine)
        attendu, voisin = self._lire(self.company), self._lire(voisine)  # hors requête : sans mémo
        self.assertTrue(attendu)
        self.assertNotEqual({e.produit.pk for e in attendu}, {e.produit.pk for e in voisin})
        with request_cache.request_scope():
            with CaptureQueriesContext(connection) as premiere:
                self.assertEqual(self._lire(self.company), attendu)
            self.assertTrue(premiere.captured_queries)
            with self.assertNumQueries(0):  # le même vivier, plus relu dans la requête
                self.assertEqual(self._lire(self.company), attendu)
            with CaptureQueriesContext(connection) as chez_la_voisine:
                self.assertEqual(self._lire(voisine), voisin)  # la clé porte la société
            self.assertTrue(chez_la_voisine.captured_queries)
        with request_cache.request_scope(), CaptureQueriesContext(connection) as suivante:
            self.assertEqual(self._lire(self.company), attendu)
        self.assertTrue(suivante.captured_queries)  # rien ne survit à la requête

    def test_chaque_appelant_a_sa_copie_et_un_produit_enregistre_perime_le_vivier(self):
        from core import request_cache

        attendu = self._lire(self.company)
        with request_cache.request_scope():
            lus = self._lire(self.company)
            lus[0].wc, lus[0].genre = -1, 'retouche'
            lus.pop()
            self.assertEqual(self._lire(self.company), attendu)
            archive = Produit.objects.get(pk=attendu[0].produit.pk)
            archive.is_archived = True
            archive.save()
            self.assertEqual(self._lire(self.company), attendu[1:])
            nouveau = Produit.objects.create(
                company=self.company, nom='Panneau Jinko 600W', sku='PAN600-%s' % self.company.pk,
                prix_vente=Decimal('1200'), prix_achat=Decimal('1'), quantite_stock=10)
            self.assertEqual(self._lire(self.company)[-1].produit.pk, nouveau.pk)


class LesPairesMpptSuiventLeChamp(_Base):
    """RSIZ5 (27/10/2026) — le câble DC suit le champ : ``mppt_paires`` valait
    1 partout, donc 60 m pour 3 panneaux comme pour 390. Catalogue SANS fiche
    technique ici : le repli est l'approximation du dépôt (une paire par
    palier de 5 kWc, ``metre_cable_dc``)."""

    slug = 'u3-rsiz5'

    def _cable_dc(self, **extra):
        lignes = services.composition_residentielle(
            services.catalogue_de_la_societe(self.company),
            panel_watt=710, **extra)
        par_role = dict(zip(lignes.roles, lignes))
        return int(par_role['cable_dc'].quantite)

    def test_un_grand_champ_derive_plusieurs_paires(self):
        # 15 kWc → 3 paliers de 5 kWc → 3 paires → 180 m.
        self.assertEqual(self._cable_dc(
            kwc=15, nb_panneaux=22, regles_2710=True), 180)

    def test_un_petit_champ_garde_une_paire(self):
        self.assertEqual(self._cable_dc(
            kwc=2.13, nb_panneaux=3, regles_2710=True), 60)

    def test_le_compte_saisi_reste_un_plancher(self):
        self.assertEqual(self._cable_dc(
            kwc=5, nb_panneaux=8, mppt_paires=3,
            regles_2710=True), 180)

    def test_regles_d_origine_le_compte_saisi_tel_quel(self):
        """Règles d'origine (``regles_2710=False``) : 60 m à 15 kWc ; le
        défaut de la fonction pure est la règle courante (180 m)."""
        self.assertEqual(self._cable_dc(
            kwc=15, nb_panneaux=22, regles_2710=False), 60)
        self.assertEqual(self._cable_dc(kwc=15, nb_panneaux=22), 180)

    def test_le_cable_relu_n_est_plancher_qu_aux_regles_d_origine(self):
        """Fable B1 — aux règles ≥ 3 le câble DC du devis n'est plus relu
        comme plancher des paires (il redescendrait jamais) ; aux règles
        d'origine il l'est toujours (240 m → 4 paires)."""
        from types import SimpleNamespace

        from apps.ventes.domain.etape_composer import _mppt_paires_du_devis
        ligne = SimpleNamespace(
            designation='Câble solaire Nexans 6 mm² (au mètre)', quantite=240)

        class _Lignes:
            def all(self):
                return [ligne]
        self.assertEqual(_mppt_paires_du_devis(
            SimpleNamespace(regles_calcul=2, lignes=_Lignes())), 4)
        self.assertEqual(_mppt_paires_du_devis(
            SimpleNamespace(regles_calcul=3, lignes=_Lignes())), 1)

    def test_un_devis_aux_regles_d_origine_ne_derive_pas(self):
        """Un devis déjà envoyé (règles < 3) recomposé par les sondes garde
        ses paires ; un devis aux règles courantes les dérive."""
        from apps.ventes.domain.etape_composer import contexte_sonde_du_devis
        from apps.ventes.domain.regles_calcul import (
            REGLES_CORRIGEES, REGLES_CORRIGEES_2710)
        from apps.ventes.models import Devis
        cree = self.api.post(
            AUTO_URL, {'lead': self.lead(
                taille_souhaitee_kwc=Decimal('5')).id}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        devis = Devis.objects.get(pk=cree.data['id'])
        Devis.objects.filter(pk=devis.pk).update(regles_calcul=REGLES_CORRIGEES)
        devis.refresh_from_db()
        self.assertFalse(contexte_sonde_du_devis(devis).regles_2710)
        Devis.objects.filter(pk=devis.pk).update(
            regles_calcul=REGLES_CORRIGEES_2710)
        devis.refresh_from_db()
        self.assertTrue(contexte_sonde_du_devis(devis).regles_2710)

    def _fiches(self):
        """Six panneaux au plus par chaîne : le septième ouvre une 2e entrée,
        bien avant le palier de 5 kWc suivant."""
        from apps.stock.models import FicheTechnique
        FicheTechnique.objects.create(
            company=self.company, type_fiche='module',
            produit=Produit.objects.get(sku='PAN710-%s' % self.company.pk),
            pmax_wc=Decimal('710'), voc_v=Decimal('49.90'),
            isc_a=Decimal('14.02'), vmp_v=Decimal('41.80'),
            imp_a=Decimal('13.16'), noct_c=Decimal('45'),
            temp_coeff_voc_pct_c=Decimal('-0.27'),
            temp_coeff_pmax_pct_c=Decimal('-0.35'))
        for sku in ('ONDR5', 'ONDH5'):
            FicheTechnique.objects.create(
                company=self.company, type_fiche='onduleur',
                produit=Produit.objects.get(sku='%s-%s' % (sku, self.company.pk)),
                ond_ac_kw=Decimal('5'), ond_phases=1, ond_n_mppt=2,
                ond_mppt_v_min=Decimal('80'), ond_mppt_v_max=Decimal('330'),
                ond_v_max_abs=Decimal('340'), ond_i_max_mppt_a=Decimal('20'),
                ond_rendement_euro_pct=Decimal('97'),
                # Seul l'onduleur réseau refuse toute batterie.
                ond_bat_aucune=sku == 'ONDR5')

    def _compose(self, nb, avec_batterie):
        return services.composition_residentielle(
            services.catalogue_de_la_societe(self.company), panel_watt=710,
            kwc=nb * 0.71, nb_panneaux=nb, avec_batterie=avec_batterie,
            regles_2710=True)

    def _devis_compose(self, nb, avec_batterie):
        from apps.crm.models import Client
        from apps.ventes.domain.lignes import creer_ligne
        from apps.ventes.domain.scenario import (
            SCENARIO_AVEC_BATTERIE, SCENARIO_SANS_BATTERIE)
        from apps.ventes.models import Devis
        client, _ = Client.objects.get_or_create(
            company=self.company, nom='Câble', prenom='Unique')
        devis = Devis.objects.create(
            company=self.company, client=client, statut='brouillon',
            etude_params={'scenario': SCENARIO_AVEC_BATTERIE if avec_batterie
                          else SCENARIO_SANS_BATTERIE},
            reference='DEV-P9808-%s' % Devis.objects.count())
        for ordre, ligne in enumerate(self._compose(nb, avec_batterie), 1):
            creer_ligne(devis, produit=ligne.produit,
                        designation=ligne.designation,
                        quantite=Decimal(str(ligne.quantite)),
                        prix_unitaire=Decimal(str(ligne.prix_unitaire)),
                        remise=Decimal('0'), ordre=ordre)
        return devis

    def test_composer_n_egale_composer_n_moins_un_puis_resynchroniser(self):
        """P98-08 — la même pose rend le même devis, ligne par ligne et au
        total, qu'elle soit composée d'un coup ou atteinte en ajoutant (ou en
        remettant) un panneau : le câble DC n'a qu'UNE règle."""
        from types import SimpleNamespace

        from apps.ventes.domain.taille_assistant import _reconcilier_au_compte
        self._fiches()
        cables = set()
        for avec_batterie in (False, True):
            for nb in range(5, 9):
                # Au-delà de 8 panneaux la composition prend un 2e onduleur.
                for depart in {nb - 1, min(nb + 1, 8)} - {nb}:
                    with self.subTest(nb=nb, depart=depart, avec=avec_batterie):
                        devis = self._devis_compose(depart, avec_batterie)
                        _reconcilier_au_compte(
                            devis, SimpleNamespace(panel_watt=710, nb_panneaux=nb),
                            1 if avec_batterie else None, self.user)
                        attendu = self._compose(nb, avec_batterie)
                        recu = self._empreinte_devis(devis)
                        self.assertEqual(recu, [
                            (li.designation, int(li.quantite),
                             self._sou(li.prix_unitaire)) for li in attendu])
                        self.assertEqual(
                            sum(q * p for _d, q, p in recu),
                            sum(int(li.quantite) * self._sou(li.prix_unitaire)
                                for li in attendu))
                        cables.update(q for d, q, _p in recu
                                      if d.startswith('Câble solaire'))
        # Le balayage passe bien par un changement de compte de paires.
        self.assertEqual(cables, {60, 120})


class LePanneauParDefautDecideLesChoixAutomatiques(_Base):
    """D-ACAL-169 (fondateur 26/11/2026 : « always use 715w everywhere ») — le
    panneau DÉSIGNÉ au stock donne la puissance ET le produit de tout choix
    automatique d'un devis NOUVEAU ; une puissance tapée reste souveraine ;
    sans désigné, rien ne change (le Canadien 710 W d'aujourd'hui)."""

    slug = 'dacal169-defaut'

    def setUp(self):
        super().setUp()
        # Deux 715 W : sans le défaut, « Canadien » gagnerait l'égalité.
        Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 715W', sku='PAN715C-%s' % self.company.pk,
            prix_vente=Decimal('1480'), prix_achat=Decimal('1'), quantite_stock=1000)
        self.defaut = Produit.objects.create(
            company=self.company, nom='Panneau Longi 715W', sku='PAN715L-%s' % self.company.pk,
            prix_vente=Decimal('1500'), prix_achat=Decimal('1'), quantite_stock=1000)

    def designer(self, **champs):
        Produit.objects.filter(pk=self.defaut.pk).update(panneau_par_defaut=True, **champs)

    @staticmethod
    def panneaux(charge):
        return {li['designation']: li['quantite'] for li in charge['lignes'] if li['role'] == 'panneau'}

    def test_dry_run_sans_puissance_tapee_compose_le_panneau_par_defaut(self):
        self.designer()
        reponse = self.api.post(COMPO_URL, {'kwc': 5}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['panel_watt'], 715)
        self.assertEqual(set(self.panneaux(reponse.data)), {'Panneau Longi 715W'})
        self.assertEqual(reponse.data['nb_panneaux'], 7)  # plafond(5 000 / 715) — jamais 7 × 710
        self.assertEqual(reponse.data['panneau_par_defaut'], {
            'produit_id': self.defaut.pk, 'nom': 'Panneau Longi 715W', 'pmax_wc': 715,
            'source': 'designe', 'motif': None})

    def test_une_puissance_tapee_reste_souveraine(self):
        self.designer()
        reponse = self.api.post(COMPO_URL, {'kwc': 5, 'panel_watt': 550}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(set(self.panneaux(reponse.data)), {'Panneau Jinko 550W'})
        tapee_715 = self.api.post(COMPO_URL, {'kwc': 5, 'panel_watt': 715}, format='json')
        self.assertEqual(set(self.panneaux(tapee_715.data)), {'Panneau Longi 715W'})

    def test_sans_panneau_designe_rien_ne_change(self):
        reponse = self.api.post(COMPO_URL, {'kwc': 5}, format='json')
        tapee = self.api.post(COMPO_URL, {'kwc': 5, 'panel_watt': 710}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._empreinte_dry_run(reponse.data), self._empreinte_dry_run(tapee.data))
        self.assertEqual(set(self.panneaux(reponse.data)), {'Panneau Canadien Solar 710W'})
        self.assertEqual(reponse.data['avertissements'], tapee.data['avertissements'])
        self.assertEqual(reponse.data['panneau_par_defaut']['source'], 'aucun')
        self.assertIsNone(reponse.data['panneau_par_defaut']['pmax_wc'])

    def test_designe_archive_regle_d_aujourd_hui_et_motif_dit(self):
        self.designer(is_archived=True)
        reponse = self.api.post(COMPO_URL, {'kwc': 5}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['panel_watt'], 710)
        self.assertEqual(set(self.panneaux(reponse.data)), {'Panneau Canadien Solar 710W'})
        self.assertEqual(reponse.data['panneau_par_defaut']['source'], 'archive')
        self.assertIn(reponse.data['panneau_par_defaut']['motif'], reponse.data['avertissements'])

    def test_devis_automatique_compose_le_panneau_par_defaut(self):
        from apps.ventes.models import Devis
        self.designer()
        cree = self.api.post(AUTO_URL, {'lead': self.lead(taille_souhaitee_kwc=Decimal('5')).id}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        devis = Devis.objects.get(pk=cree.data['id'])
        panneaux = {li.designation for li in devis.lignes.all() if 'Panneau' in li.designation}
        self.assertEqual(panneaux, {'Panneau Longi 715W'})
        self.assertEqual({int(li.quantite) for li in devis.lignes.all() if 'Panneau' in li.designation}, {7})
        alertes = (devis.etude_params or {}).get('journal_auto', {}).get('alertes', [])
        self.assertNotIn('panneau_par_defaut', [a.get('code') for a in alertes])

    def test_resolveur_assistant_et_cible_du_lead_suivent_le_defaut(self):
        from apps.ventes.domain.resolution_catalogue import STATUT_UNIQUE, resoudre_panneau, vivier
        from apps.ventes.selectors import cible_depuis_lead
        from apps.ventes.selectors_assistant import panneau_par_defaut_id
        sans = panneau_par_defaut_id(self.company)
        self.assertNotEqual(sans, self.defaut.pk)  # le Canadien 710 W d'aujourd'hui
        self.designer()
        self.assertEqual(panneau_par_defaut_id(self.company), self.defaut.pk)
        resolution = resoudre_panneau(self.company, vivier(self.company))
        self.assertEqual((resolution.statut, resolution.produit.pk), (STATUT_UNIQUE, self.defaut.pk))
        self.assertEqual(resoudre_panneau(self.company, vivier(self.company), wc=550).produit.nom,
                         'Panneau Jinko 550W')
        cible = cible_depuis_lead(self.lead(taille_souhaitee_kwc=Decimal('5')), self.company)
        self.assertEqual((cible['panneaux'], cible['panel_watt']), (7, 715))

    def _devis_auto(self):
        from apps.ventes.models import Devis
        cree = self.api.post(AUTO_URL, {'lead': self.lead(taille_souhaitee_kwc=Decimal('5')).id}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        return Devis.objects.get(pk=cree.data['id'])

    def test_les_sondes_d_un_brouillon_lisent_sa_ligne_panneau(self):
        """Finding 1 : cartes de taille, échelle batterie et balayage d'un devis EXISTANT se sondent sur SA
        ligne panneau (Longi 715) — ni le Canadien 710, ni le défaut une fois retiré."""
        import dataclasses

        from apps.ventes.domain.etape_composer import (
            composer_sonde, contexte_sonde_du_devis, contexte_sonde_neuf, reglages_de_composition, sonder_wattage)
        self.designer()
        devis = self._devis_auto()
        Produit.objects.filter(pk=self.defaut.pk).update(panneau_par_defaut=False)  # le défaut ne décide plus
        for contexte in (contexte_sonde_du_devis(devis),
                         contexte_sonde_neuf(devis=devis, company=self.company,
                                             reglages=reglages_de_composition(self.company))):
            with self.subTest(contexte=type(contexte).__name__):
                self.assertEqual(contexte.panneau_defaut.produit_id, self.defaut.pk)
                self.assertEqual(sonder_wattage(contexte), 715)
                kit = composer_sonde(dataclasses.replace(contexte, panel_watt=715), 7, avec_batterie=False)
                self.assertEqual({li.designation for li in kit if 'Panneau' in li.designation},
                                 {'Panneau Longi 715W'})

    def test_un_devis_envoye_garde_la_sonde_d_aujourd_hui(self):
        from apps.ventes.domain.etape_composer import contexte_sonde_du_devis, sonder_wattage
        from apps.ventes.models import Devis
        self.designer()
        devis = self._devis_auto()
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)
        devis.refresh_from_db()
        contexte = contexte_sonde_du_devis(devis)
        self.assertFalse(contexte.panneau_defaut.designe)
        self.assertEqual(sonder_wattage(contexte), 710)  # le calcul d'aujourd'hui, jamais recalculé autrement

    def test_reprendre_le_lead_dimensionne_sur_la_ligne_panneau_du_devis(self):
        """Revue 3 — « Reprendre les valeurs du lead » (``_reconcilier_sur_le_lead``) : la taille d'un devis
        EXISTANT se calcule sur SA ligne panneau (brouillon : le Canadien 710 W qu'il vend), jamais sur le défaut
        désigné ensuite ; envoyé : la sonde d'aujourd'hui."""
        from unittest import mock

        from apps.ventes.domain import pipeline
        from apps.ventes.models import Devis
        devis = self._devis_auto()  # sans défaut : 8 × Canadien 710 W
        canadien = Produit.objects.get(company=self.company, nom='Panneau Canadien Solar 710W')
        self.designer()
        refus = (0, None, 'facture_absente', None)
        for statut, attendu in ((Devis.Statut.BROUILLON, canadien.pk), (Devis.Statut.ENVOYE, None)):
            with self.subTest(statut=statut):
                Devis.objects.filter(pk=devis.pk).update(statut=statut)
                devis.refresh_from_db()
                with mock.patch.object(pipeline, '_panneaux_dimensionnement_horaire', return_value=refus) as moteur:
                    pipeline._reconcilier_sur_le_lead(devis, devis.lead, self.company, self.user)
                self.assertEqual(moteur.call_args.kwargs['panneau'].produit_id, attendu)

    def test_un_devis_envoye_garde_sa_taille_quand_un_defaut_est_designe(self):
        from apps.ventes.domain.panneau_defaut import panneau_du_devis
        from apps.ventes.domain.taille import _panneaux_dimensionnement_horaire, phase_client_pour_dimensionnement
        from apps.ventes.models import Devis
        devis = self._devis_auto()
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ENVOYE)
        devis.refresh_from_db()
        lead = self.lead(facture_hiver=Decimal('1800'), ville='Casablanca')

        def taille():
            return _panneaux_dimensionnement_horaire(
                lead=lead, company=self.company, phase=phase_client_pour_dimensionnement(lead),
                panneau=panneau_du_devis(devis))[:2]
        avant = taille()
        self.designer()
        self.assertEqual(taille(), avant)


class DepartagePanneauDeuxGraphiesTest(SimpleTestCase):
    """À wattage égal le Canadian Solar passe devant, que le catalogue écrive
    « Canadien Solar » (graphie historique) ou « Canadian Solar » (la marque) :
    renommer le produit ne lui fait pas perdre sa priorité."""

    def test_les_deux_graphies_passent_devant_un_autre_710(self):
        from types import SimpleNamespace
        from apps.ventes.domain.composition_residentielle import _choisir_panneau
        jinko = SimpleNamespace(nom='Panneau Jinko 710W')
        for nom in ('Panneau Canadien Solar 710W', 'Panneau Canadian Solar 710W'):
            with self.subTest(nom=nom):
                canadian = SimpleNamespace(nom=nom)
                _tries, exacts, panneau = _choisir_panneau([jinko, canadian], 710)
                self.assertEqual(len(exacts), 2)
                self.assertIs(panneau, canadian)


class LeRefusHybrideSansBatterieParleEnMotsDeMetier(SimpleTestCase):
    """R41-15 — onduleur hybride sans batterie : le message RENDU dit ce qui
    manque en mots de métier, sans nom de champ ni identifiant à tiret bas."""

    def _message_rendu(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.domain import composition_imposee as ci
        from apps.ventes.domain import resolution_catalogue as rc
        from apps.ventes.domain.taille import AutoDevisError
        entree = SimpleNamespace(
            famille=rc.FAMILLE_HYBRIDE, phase=rc.PHASE_MONO,
            produit=SimpleNamespace(nom='Hybride 5 kW'))
        resolution = SimpleNamespace(
            statut=rc.STATUT_UNIQUE, candidats=[entree], alertes=[])
        with mock.patch.object(rc, 'resoudre_par_id',
                               return_value=resolution):
            with self.assertRaises(AutoDevisError) as ctx:
                ci._onduleur(
                    {'onduleur_produit_id': 1}, [], company=None,
                    famille=rc.FAMILLE_RESEAU, hors_reseau=False,
                    phase_lead=None, raccordement_vide=False, alertes=[])
        return str(ctx.exception)

    def test_le_message_dit_la_capacite_de_la_batterie(self):
        message = self._message_rendu()
        self.assertIn('Hybride 5 kW', message)
        self.assertIn('capacité de la batterie', message)
        self.assertNotIn('batterie_kwh', message)
        self.assertNotIn('batterie_produit_id', message)
        self.assertNotRegex(message, r'\b[a-z]+_[a-z_]+\b')
