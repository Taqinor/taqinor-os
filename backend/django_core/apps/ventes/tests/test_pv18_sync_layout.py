"""PV18 — POST /ventes/devis/<id>/sync-layout/ : mise à jour CHIRURGICALE.

Un devis vivant porte des prix négociés, des remises, des sections, des notes,
un ordre d'affichage et des groupes multi-villa que personne n'a le droit de
perdre parce que la toiture a bougé de deux panneaux. Ce chemin ne touche que
les quantités de panneaux et la présence de la batterie — et JAMAIS le statut
(règle #4).

Run:
    DJANGO_SETTINGS_MODULE=erp_agentique.settings._local_sqlite_test \
        python manage.py test apps.ventes.tests.test_pv18_sync_layout -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis
from apps.ventes.services import layout_hash
from apps.ventes.tests.test_acal_layout_enrichi import en_tete_jeton

User = get_user_model()

# ACAL170 / lot 2 critique #28 — sync-layout passe par la porte de
# publication du module : la clé ``electrique`` (verdict, manquantes,
# dérogation) s'ajoute, comme ``sync_devis.exemple`` du contrat
# calepinage_publication_electrique.json.
CLES_REPONSE = {'inchange', 'panneaux', 'kwc', 'scenario', 'batterie',
                'lignes_modifiees', 'lignes_ajoutees', 'avertissements',
                'electrique'}


def make_company(slug):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    return company


def auth_client(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def layout(panels=16, kwc=8.8, *, scenario='reseau', **extra):
    corps = {
        'scenario': scenario,
        'panelWatt': 550,
        'result': {'panels': panels, 'kwc': kwc,
                   'annualKwh': 14000, 'savings': 12000},
    }
    corps.update(extra)
    return corps


class TestSyncLayout(TestCase):
    def setUp(self):
        self.company = make_company('pv18-co')
        self.user = User.objects.create_user(
            username='pv18user', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client PV18')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 550W', sku='PV18-PAN',
            prix_vente=Decimal('1100'), prix_achat=Decimal('700'),
            quantite_stock=100)
        self.panneau450 = Produit.objects.create(
            company=self.company, nom='Panneau Longi 450W', sku='PV18-PAN450',
            prix_vente=Decimal('900'), prix_achat=Decimal('600'),
            quantite_stock=100)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 5kW',
            sku='PV18-ONDR', prix_vente=Decimal('14000'),
            prix_achat=Decimal('9000'), quantite_stock=100)
        # PVSCE — un onduleur HYBRIDE au catalogue : sans lui, une resynchro
        # « avec batterie » laisserait un onduleur réseau face à une batterie
        # (le moteur PDF n'accorde alors que l'option « Sans », qui exclut la
        # batterie — donc une ligne facturée mais invisible).
        self.onduleur_hybride = Produit.objects.create(
            company=self.company, nom='Onduleur hybride Deye 5kW',
            sku='PV18-ONDH', prix_vente=Decimal('17000'),
            prix_achat=Decimal('11000'), quantite_stock=100)
        # Batterie GLOBALE (company=None) — le catalogue partagé doit être
        # quotable ici comme dans _pick_product.
        self.batterie = Produit.objects.create(
            company=None, nom='Batterie Dyness 5 kWh', sku='PV18-BAT-GLOBAL',
            prix_vente=Decimal('17000'), prix_achat=Decimal('12000'),
            quantite_stock=100)
        self.compteur = 0

    def _devis(self, *, statut=Devis.Statut.BROUILLON, panneaux=12,
               etude=None, mode=None, hash_layout=None):
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-PV18-{self.compteur}',
            client=self.client_obj, statut=statut, created_by=self.user,
            etude_params=etude, mode_installation=mode,
            layout_hash=hash_layout)
        if panneaux:
            devis.lignes.create(
                produit=self.panneau, designation='Panneau Jinko 550W',
                quantite=Decimal(str(panneaux)),
                prix_unitaire=Decimal('980'), remise=Decimal('5'), ordre=1)
        devis.lignes.create(
            produit=self.onduleur, designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('13500'), ordre=2)
        return devis

    def _post(self, devis, corps):
        return self.api.post(
            f'/api/django/ventes/devis/{devis.id}/sync-layout/',
            corps, format='json',
            **en_tete_jeton(devis.id))

    def test_corps_multipart_refuse_415(self):
        # ENF11/D2 — le calepinage est un document JSON : un corps multipart
        # (QueryDict de listes) traversait ``enregistrer_layout`` et finissait
        # en 500 ; il est désormais refusé en 415, ``sync-layout`` comme
        # ``layout``.
        devis = self._devis(panneaux=12)
        for suffixe in ('sync-layout', 'layout'):
            resp = self.api.post(
                f'/api/django/ventes/devis/{devis.id}/{suffixe}/',
                {'cle': 'valeur'}, format='multipart')
            self.assertEqual(resp.status_code, 415, (suffixe, resp.content))

    # ── Les quatre comportements de statut ─────────────────────────────────
    def test_brouillon_applique_le_calepinage(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, layout(panels=16))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(set(resp.data), CLES_REPONSE)
        self.assertFalse(resp.data['inchange'])
        self.assertEqual(resp.data['panneaux'], 16)
        panneau = devis.lignes.get(designation='Panneau Jinko 550W')
        self.assertEqual(int(panneau.quantite), 16)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)

    def test_envoye_se_resynchronise_sur_place(self):
        """QJR557 (D-QJR5-5) — réécrit (PV21 épinglait le 409) : un envoyé
        se corrige SUR PLACE par le calepinage, statut « envoyé » intouché,
        tracé « corrigé après envoi : calepinage »."""
        from apps.ventes.models import DevisActivity
        devis = self._devis(statut=Devis.Statut.ENVOYE, panneaux=12)
        resp = self._post(devis, layout(panels=16))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Jinko 550W').quantite),
            16)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertIsNotNone(devis.roof_layout)
        self.assertTrue(DevisActivity.objects.filter(
            devis=devis, field='correction_apres_envoi').exists())

    def test_envoye_batterie_negociee_survit(self):
        """QJR557 + QJR556 — sur un envoyé, une batterie négociée survit à
        un layout qui n'en veut pas."""
        devis = self._devis(statut=Devis.Statut.ENVOYE, panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('15000'),
            prix_manuel=True, ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(devis.lignes.filter(
            designation='Batterie Dyness 5 kWh').exists())
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)

    def test_documents_clos_409_revision_possible(self):
        """QJR516 (scission, D-QJR5-2) — un accepté / refusé / expiré est
        CLOS (409, rien n'est écrit) mais RÉVISABLE : ``revision_possible``
        vient du prédicat unique ``domain/modifiabilite``."""
        for statut in (Devis.Statut.ACCEPTE, Devis.Statut.REFUSE,
                       Devis.Statut.EXPIRE):
            with self.subTest(statut=statut):
                devis = self._devis(statut=statut, panneaux=12)
                resp = self._post(devis, layout(panels=16))
                self.assertEqual(resp.status_code, 409)
                self.assertTrue(resp.data['revision_possible'])
                self.assertIn('clos', resp.data['detail'])
                self.assertEqual(
                    int(devis.lignes.get(
                        designation='Panneau Jinko 550W').quantite), 12)
                devis.refresh_from_db()
                self.assertEqual(devis.statut, statut)

    def test_version_remplacee_409_sans_revision(self):
        """QJR516 (scission) — un devis REMPLACÉ (inactif) n'est ni
        modifiable ni révisable : on révise sa remplaçante."""
        for statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE,
                       Devis.Statut.ACCEPTE):
            with self.subTest(statut=statut):
                devis = self._devis(statut=statut, panneaux=12)
                Devis.objects.filter(pk=devis.pk).update(is_active=False)
                resp = self._post(devis, layout(panels=16))
                self.assertEqual(resp.status_code, 409)
                self.assertFalse(resp.data['revision_possible'])
                self.assertEqual(
                    int(devis.lignes.get(
                        designation='Panneau Jinko 550W').quantite), 12)
                devis.refresh_from_db()
                self.assertEqual(devis.statut, statut)

    # ── Court-circuit : même empreinte, zéro écriture ──────────────────────
    def test_meme_layout_inchange_sans_ecriture(self):
        corps = layout(panels=16)
        devis = self._devis(panneaux=12, hash_layout=layout_hash(corps))
        resp = self._post(devis, corps)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['inchange'])
        self.assertEqual(resp.data['lignes_modifiees'], 0)
        # La quantité N'A PAS été alignée : le court-circuit précède tout.
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Jinko 550W').quantite),
            12)
        devis.refresh_from_db()
        self.assertIsNone(devis.roof_layout)

    # ── Batterie : ajout / retrait selon le scénario ───────────────────────
    def test_batterie_ajoutee_depuis_le_catalogue_global(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, layout(panels=12, scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data['batterie'])
        self.assertEqual(resp.data['scenario'], 'avec_batterie')
        ligne = devis.lignes.get(designation='Batterie Dyness 5 kWh')
        self.assertEqual(ligne.produit_id, self.batterie.id)
        self.assertEqual(int(ligne.quantite), 1)

        # PVSCE — l'ONDULEUR a suivi : le devis ne garde pas un onduleur réseau
        # face à une batterie (ce serait la « batterie fantôme » : comptée dans
        # le total, absente du PDF).
        self.assertFalse(
            devis.lignes.filter(designation__icontains='réseau').exists())
        onduleur = devis.lignes.get(designation='Onduleur hybride Deye 5kW')
        self.assertEqual(onduleur.produit_id, self.onduleur_hybride.id)
        self.assertEqual(int(onduleur.quantite), 1)     # quantité INCHANGÉE
        self.assertEqual(onduleur.prix_unitaire, Decimal('17000.00'))
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['scenario'], 'Avec batterie')

    def test_la_batterie_apparait_dans_les_items_du_moteur(self):
        """La preuve par le moteur : l'option « Avec » porte la batterie.

        C'est le test qui aurait attrapé la batterie fantôme — le découpage des
        options est fait par ``build_quote_data`` (``avec_ok = has_hybride and
        has_batterie``), pas par la resynchro.
        """
        from apps.ventes.quote_engine.builder import build_quote_data

        devis = self._devis(panneaux=12)
        self._post(devis, layout(panels=12, scenario='avec_batterie'))
        devis.refresh_from_db()

        data = build_quote_data(devis)
        self.assertEqual(data['scenario'], 'Avec batterie')
        avec = ' '.join(it['designation'] for it in data['avec_items'])
        self.assertIn('Batterie', avec)
        self.assertIn('hybride', avec)
        # Et le total affiché porte bien la batterie qu'on facture.
        self.assertGreater(data['total_avec'], 0)

    def test_l_onduleur_redevient_reseau_quand_la_batterie_sort(self):
        """Sens inverse : un devis hybride sans batterie ne rendrait AUCUNE
        option (le moteur refuse alors le PDF à options).

        QJR556 — la batterie est AU PRIX CATALOGUE : seule une batterie non
        négociée peut sortir (une batterie négociée est conservée)."""
        devis = self._devis(panneaux=12)
        devis.lignes.filter(designation__icontains='réseau').update(
            produit=self.onduleur_hybride,
            designation='Onduleur hybride Deye 5kW')
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('17000'), ordre=3)

        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['batterie'])
        self.assertFalse(
            devis.lignes.filter(designation__icontains='hybride').exists())
        onduleur = devis.lignes.get(designation='Onduleur réseau Huawei 5kW')
        self.assertEqual(onduleur.produit_id, self.onduleur.id)
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['scenario'], 'Sans batterie')

    def test_sans_hybride_au_catalogue_on_previent_au_lieu_de_mentir(self):
        Produit.objects.filter(pk=self.onduleur_hybride.pk).update(
            is_archived=True)
        devis = self._devis(panneaux=12)
        resp = self._post(devis, layout(panels=12, scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(any('hybride' in a for a in resp.data['avertissements']))
        # L'onduleur réseau reste en place, et le scénario stocké ne promet pas
        # une option que l'équipement ne peut pas servir.
        self.assertTrue(
            devis.lignes.filter(designation__icontains='réseau').exists())
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['scenario'], 'Sans batterie')

    def _au_lead(self, devis, souhait):
        from apps.crm.models import Lead
        lead = Lead.objects.create(company=self.company, nom='M2', batterie_souhaitee=souhait)
        Devis.objects.filter(pk=devis.pk).update(lead=lead)
        devis.refresh_from_db()
        return devis

    def test_m2_brouillon_suit_le_souhait_ecrit_du_lead(self):
        """Lot 73 (M2) — une pose ``'reseau'`` sans marque de choix : le brouillon d'un lead « avec » reçoit la
        batterie, même sur un dessin inchangé ; un choix marqué reste « sans »."""
        corps = layout(panels=12)
        for souhait, extra, batterie in (('avec', {}, True), ('', {}, False),
                                         ('avec', {'scenarioSource': 'choix'}, False)):
            for inchange in (False, True):
                corps = layout(panels=12, **extra)
                with self.subTest(souhait=souhait, extra=extra, inchange=inchange):
                    devis = self._au_lead(self._devis(
                        panneaux=12, hash_layout=layout_hash(corps) if inchange else None), souhait)
                    resp = self._post(devis, corps)
                    self.assertEqual(resp.status_code, 200, resp.content)
                    self.assertEqual(resp.data['batterie'], batterie)
                    self.assertEqual(devis.lignes.filter(designation__icontains='hybride').exists(), batterie)

    def test_d1_une_taille_appliquee_garde_l_option_du_devis(self):
        """Lot 73 (D1) — un brouillon « sans » dont le lead dit « avec » : la taille appliquée change le compte de
        panneaux, jamais l'option. Même document pour « Reprendre les valeurs du lead » et l'assistant."""
        from types import SimpleNamespace

        from apps.ventes.domain.pipeline import (
            MODE_RECONCILIER, ORIGINE_RESYNCHRONISATION, IntentionDevis, appliquer)
        from apps.ventes.offres_tailles import _layout_de_la_taille
        from apps.ventes.services import extract_roof_config
        for marque in (True, False):
            with self.subTest(marque=marque):
                devis = self._au_lead(self._devis(panneaux=12), 'avec')
                corps = _layout_de_la_taille(devis, SimpleNamespace(panel_watt=550, module_batterie_kwh=None),
                                             14, 0, extract_roof_config)
                self.assertEqual((corps['scenario'], corps['scenarioSource']), ('reseau', 'choix'))
                if not marque:  # une cible exacte est suivie même sans la marque
                    corps.pop('scenarioSource')
                appliquer(devis, IntentionDevis(
                    origine=ORIGINE_RESYNCHRONISATION, company=self.company, user=self.user, layout=corps,
                    exact=True, mode=MODE_RECONCILIER, tracer_correction=False))
                lignes = {li.designation: (int(li.quantite), li.prix_unitaire) for li in devis.lignes.all()}
                self.assertEqual(lignes['Panneau Jinko 550W'], (14, Decimal('980')))
                self.assertEqual(lignes['Onduleur réseau Huawei 5kW'], (1, Decimal('13500')))
                self.assertFalse([nom for nom in lignes if 'hybride' in nom or 'Batterie' in nom], lignes)

    def test_m2_devis_envoye_et_sa_version_suivante_gardent_leur_option(self):
        """Lot 73 (M2) — un devis envoyé (ou la V+1 née de lui) n'est jamais recomposé par la nouvelle règle :
        il garde l'option de ses lignes et son prix total, avec comme sans batterie. Un brouillon DÉJÀ ENVOYÉ
        (``date_envoi``) aussi ; un devis accepté refuse la resynchronisation et ne bouge pas."""
        from django.utils import timezone
        accepte, repasse = Devis.Statut.ACCEPTE, Devis.Statut.BROUILLON
        for muet in (False, True):
            corps = layout(panels=12)
            if muet:
                corps.pop('scenario')
            for a_batterie in (False, True):
                for version, statut in ((False, Devis.Statut.ENVOYE), (True, Devis.Statut.ENVOYE),
                                        (False, repasse), (False, accepte)):
                    with self.subTest(muet=muet, a_batterie=a_batterie, version=version, statut=statut):
                        origine = self._devis(statut=statut)
                        Devis.objects.filter(pk=origine.pk).update(date_envoi=timezone.now())
                        devis = self._devis() if version else origine
                        if version:
                            Devis.objects.filter(pk=devis.pk).update(version=2, version_parent=origine)
                        if a_batterie:
                            devis.lignes.filter(designation__icontains='réseau').update(
                                produit=self.onduleur_hybride, designation='Onduleur hybride Deye 5kW')
                            devis.lignes.create(
                                produit=self.batterie, designation='Batterie Dyness 5 kWh',
                                quantite=Decimal('1'), prix_unitaire=Decimal('17000'), ordre=3)
                        devis = self._au_lead(devis, 'avec')
                        champs = ('designation', 'quantite', 'prix_unitaire')
                        avant = list(devis.lignes.order_by('id').values_list(*champs))
                        total = Devis.objects.get(pk=devis.pk).total_ttc
                        self.assertGreater(total, 0)
                        resp = self._post(devis, corps)
                        self.assertEqual(resp.status_code, 409 if statut == accepte else 200, resp.content)
                        if statut != accepte:
                            self.assertEqual(resp.data['batterie'], a_batterie)
                        self.assertEqual(list(devis.lignes.order_by('id').values_list(*champs)), avant)
                        self.assertEqual(Devis.objects.get(pk=devis.pk).total_ttc, total)

    def test_batterie_retiree_quand_le_scenario_n_en_veut_plus(self):
        """QJR556 — réécrit avec une batterie AU PRIX CATALOGUE (17000, sans
        remise, sans marqueur) : c'est la seule qui sort en silence."""
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('17000'), ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['batterie'])
        self.assertFalse(
            devis.lignes.filter(designation__icontains='Batterie').exists())

    def _support(self, devis, ordre=4):
        """Un accessoire que seul son nom dit « batterie » : ni rôle, ni fiche, ni catégorie, ni capacité."""
        support = Produit.objects.create(
            company=self.company, nom='Support batterie au sol', sku=f'PV18-SUP-{devis.pk}',
            prix_vente=Decimal('800'), prix_achat=Decimal('500'), quantite_stock=100)
        return devis.lignes.create(
            produit=support, designation='Support batterie au sol',
            quantite=Decimal('1'), prix_unitaire=Decimal('800'), ordre=ordre)

    def test_le_support_reste_quand_la_batterie_part(self):
        """Une batterie ET son support : « sans batterie » retire la batterie, jamais la ligne du support."""
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('17000'), ordre=3)
        support = self._support(devis)
        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertFalse(resp.data['batterie'])
        self.assertFalse(devis.lignes.filter(produit=self.batterie).exists())
        self.assertTrue(devis.lignes.filter(pk=support.pk, quantite=1, prix_unitaire=800).exists())

    def test_un_support_seul_n_est_pas_une_batterie(self):
        """Un support SEUL : « sans batterie » le garde et le devis se dit « réseau » ; « avec batterie » pose une
        vraie batterie (jamais un second support), une seule fois."""
        devis = self._devis(panneaux=12)
        support = self._support(devis)
        for panneaux in (12, 14):  # la seconde relit un devis déjà mis à jour
            resp = self._post(devis, layout(panels=panneaux, scenario='reseau'))
            self.assertEqual(resp.status_code, 200, resp.content)
            self.assertEqual((resp.data['batterie'], resp.data['scenario']), (False, 'reseau'))
            self.assertTrue(devis.lignes.filter(pk=support.pk).exists())
        for panneaux in (14, 16):
            resp = self._post(devis, layout(panels=panneaux, scenario='avec_batterie'))
            self.assertEqual(resp.status_code, 200, resp.content)
            self.assertTrue(resp.data['batterie'])
            self.assertEqual(sorted(devis.lignes.filter(designation__icontains='batterie')
                                    .values_list('designation', flat=True)),
                             ['Batterie Dyness 5 kWh', 'Support batterie au sol'])

    def test_un_support_seul_laisse_le_lead_avec_recevoir_sa_batterie(self):
        """``_a_une_batterie`` — brouillon au support seul, lead « avec », dessin inchangé : la batterie demandée
        est rendue ; lead « sans » : rien n'est retiré."""
        for souhait, attendue in (('avec', True), ('sans', False)):
            corps = layout(panels=12)
            with self.subTest(souhait=souhait):
                devis = self._au_lead(self._devis(panneaux=12, hash_layout=layout_hash(corps)), souhait)
                support = self._support(devis)
                resp = self._post(devis, corps)
                self.assertEqual(resp.status_code, 200, resp.content)
                self.assertEqual(resp.data['batterie'], attendue)
                self.assertEqual(devis.lignes.filter(produit=self.batterie).exists(), attendue)
                self.assertTrue(devis.lignes.filter(pk=support.pk).exists())

    def test_une_batterie_au_nom_muet_n_est_pas_posee_deux_fois(self):
        """Une batterie choisie à la composition que seul son nom dit « batterie » : la mise à jour « avec » ne la
        repose pas à côté d'elle-même."""
        muette = Produit.objects.create(
            company=self.company, nom='Pack lithium batterie', sku='PV18-MUETTE',
            prix_vente=Decimal('9000'), prix_achat=Decimal('5000'), quantite_stock=10)
        devis = self._devis(panneaux=12, etude={'composition_imposee': {'produits': {
            'batterie': muette.pk, 'batterie_nombre': 1}}})
        devis.lignes.create(produit=muette, designation=muette.nom, quantite=Decimal('1'),
                            prix_unitaire=Decimal('9000'), ordre=3)
        for panneaux in (12, 14):
            resp = self._post(devis, layout(panels=panneaux, scenario='avec_batterie'))
            self.assertEqual(resp.status_code, 200, resp.content)
            self.assertEqual(devis.lignes.filter(produit=muette).count(), 1)

    def test_batterie_negociee_conservee_avec_avertissement(self):
        """QJR556 — une batterie ``prix_manuel`` SOUS le catalogue n'est
        jamais supprimée en silence par un layout « reseau » : elle reste, un
        avertissement FR le dit, et elle ne compte pas comme modifiée."""
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('15000'),
            prix_manuel=True, ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200, resp.content)
        batterie = devis.lignes.get(designation='Batterie Dyness 5 kWh')
        self.assertEqual(batterie.prix_unitaire, Decimal('15000.00'))
        self.assertTrue(any('Batterie Dyness 5 kWh' in a and 'CONSERV' in a
                            for a in resp.data['avertissements']),
                        resp.data['avertissements'])
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)

    def test_batterie_a_quantite_figee_conservee(self):
        """QJR556 — ``quantite_manuelle`` protège aussi la batterie."""
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('2'), prix_unitaire=Decimal('17000'),
            quantite_manuelle=True, ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='reseau'))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(devis.lignes.filter(
            designation='Batterie Dyness 5 kWh').exists())

    def test_devis_mono_layout_les_deux_garde_la_batterie(self):
        """QJR556 — le vocabulaire ``'les_deux'`` (émis par le serveur et
        renvoyé par ToitureDesign) est lu par ``scenario_du_layout`` : il
        VEUT une batterie. Avant, la lecture recopiée l'ignorait et un devis
        mono perdait sa batterie au prix catalogue."""
        devis = self._devis(panneaux=12)
        devis.lignes.filter(designation__icontains='réseau').update(
            produit=self.onduleur_hybride,
            designation='Onduleur hybride Deye 5kW')
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('17000'), ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='les_deux'))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['batterie'])
        self.assertTrue(devis.lignes.filter(
            designation='Batterie Dyness 5 kWh').exists())

    def test_batterie_deja_presente_n_est_pas_dupliquee(self):
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Dyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('16000'), ordre=3)
        resp = self._post(devis, layout(panels=12, scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            devis.lignes.filter(designation__icontains='Batterie').count(), 1)
        # Le prix NÉGOCIÉ de la batterie en place est conservé.
        self.assertEqual(
            devis.lignes.get(designation='Batterie Dyness 5 kWh')
            .prix_unitaire, Decimal('16000.00'))

    # ── Plusieurs lignes de panneaux : l'écart va sur la PLUS GROSSE ───────
    def test_ecart_applique_a_la_plus_grosse_ligne(self):
        devis = self._devis(panneaux=14)  # Jinko 550W, la plus grosse
        devis.lignes.create(
            produit=self.panneau450, designation='Panneau Longi 450W',
            quantite=Decimal('4'), prix_unitaire=Decimal('900'), ordre=3)
        resp = self._post(devis, layout(panels=20))  # 18 → 20 : +2
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['panneaux'], 20)
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Jinko 550W').quantite),
            16)
        # La seconde marque n'a PAS bougé.
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Longi 450W').quantite),
            4)

    def test_retrait_ne_descend_jamais_sous_zero(self):
        devis = self._devis(panneaux=6)
        devis.lignes.create(
            produit=self.panneau450, designation='Panneau Longi 450W',
            quantite=Decimal('4'), prix_unitaire=Decimal('900'), ordre=3)
        resp = self._post(devis, layout(panels=1))  # 10 → 1 : −9 sur une de 6
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Jinko 550W').quantite),
            0)
        self.assertTrue(any('0' in a for a in resp.data['avertissements']))

    # ── Aucune ligne de panneau : une seule est créée ──────────────────────
    def test_creation_d_une_ligne_panneau_au_wattage_du_layout(self):
        devis = self._devis(panneaux=0)
        resp = self._post(devis, layout(panels=10))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['panneaux'], 10)
        lignes = devis.lignes.filter(designation__icontains='Panneau')
        self.assertEqual(lignes.count(), 1)
        # panelWatt = 550 → le panneau 550 W, pas le moins cher (450 W).
        self.assertEqual(lignes.first().produit_id, self.panneau.id)
        self.assertEqual(int(lignes.first().quantite), 10)

    def test_layout_sans_panneau_ne_detruit_rien(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, {'scenario': 'reseau', 'result': {}})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(
            int(devis.lignes.get(designation='Panneau Jinko 550W').quantite),
            12)
        self.assertTrue(resp.data['avertissements'])

    # ── Tout le reste est INTACT ───────────────────────────────────────────
    def test_prix_remises_sections_notes_ordre_et_groupes_intacts(self):
        devis = self._devis(panneaux=12)
        devis.lignes.create(
            designation='Équipements', quantite=None, prix_unitaire=None,
            type_ligne='section', ordre=0)
        devis.lignes.create(
            designation='Pose sous 4 semaines', quantite=None,
            prix_unitaire=None, type_ligne='note', ordre=9)
        commun = devis.lignes.create(
            produit=self.onduleur, designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('12000'),
            remise=Decimal('7'), ordre=5, groupe_index=0,
            groupe_label='Villa A')
        # ACAL373 — un devis multi-villa (groupe_index >= 1) n'est plus
        # resynchronisé depuis le calepinage (409, raison de l'écran) : le
        # libellé de groupe reste vérifié sur un devis mono-villa.
        resp = self._post(devis, layout(panels=16))
        self.assertEqual(resp.status_code, 200)
        panneau = devis.lignes.get(designation='Panneau Jinko 550W')
        # Quantité alignée, MAIS prix négocié / remise / ordre inchangés.
        self.assertEqual(int(panneau.quantite), 16)
        self.assertEqual(panneau.prix_unitaire, Decimal('980.00'))
        self.assertEqual(panneau.remise, Decimal('5.00'))
        self.assertEqual(panneau.ordre, 1)
        commun.refresh_from_db()
        self.assertEqual(commun.prix_unitaire, Decimal('12000.00'))
        self.assertEqual(commun.remise, Decimal('7.00'))
        self.assertEqual(commun.groupe_index, 0)
        self.assertEqual(commun.groupe_label, 'Villa A')
        self.assertTrue(
            devis.lignes.filter(type_ligne='section',
                                designation='Équipements').exists())
        self.assertTrue(
            devis.lignes.filter(type_ligne='note').exists())

    # ── etude_params : les clés du calepinage + le scénario, pas une de plus ─
    def test_etude_params_chirurgical(self):
        devis = self._devis(
            panneaux=12,
            etude={'taux_autoconsommation': 72, 'payback_annees': 5.4,
                   'puissance_kwc': 6.6, 'pompe_cv': 3})
        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200)
        devis.refresh_from_db()
        etude = devis.etude_params
        # Les clés du calepinage sont (ré)écrites…
        self.assertAlmostEqual(float(etude['puissance_kwc']), 8.8, places=3)
        self.assertEqual(etude['production_annuelle'], 14000)
        # Lot 24 (fondateur 15/12/2026) — …sauf l'économie du layout : le PDF
        # n'imprime plus que celle du calcul horaire, elle n'est plus rangée.
        self.assertNotIn('economies_annuelles', etude)
        # PVSCE — plus le scénario, aligné sur l'état RÉEL des lignes.
        self.assertEqual(etude['scenario'], 'Sans batterie')
        # …et les champs d'étude du générateur sont INTACTS.
        self.assertEqual(etude['taux_autoconsommation'], 72)
        self.assertEqual(etude['payback_annees'], 5.4)
        self.assertEqual(etude['pompe_cv'], 3)

    def test_layout_et_empreinte_reposes(self):
        corps = layout(panels=16)
        devis = self._devis(panneaux=12)
        self._post(devis, corps)
        devis.refresh_from_db()
        self.assertEqual(devis.layout_hash, layout_hash(corps))
        self.assertEqual(devis.roof_layout['result']['panels'], 16)
        # Re-soumettre le MÊME layout ne fait plus rien.
        resp = self._post(devis, corps)
        self.assertTrue(resp.data['inchange'])

    def test_enveloppe_layout_acceptee(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, {'layout': layout(panels=16)})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['panneaux'], 16)

    def test_corps_vide_400(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, {})
        self.assertEqual(resp.status_code, 400)

    # ── Portée société & étanchéité ────────────────────────────────────────
    def test_devis_d_une_autre_societe_404(self):
        autre = make_company('pv18-autre-co')
        client_autre = Client.objects.create(company=autre, nom='Ailleurs')
        devis = Devis.objects.create(
            company=autre, reference='DEV-PV18-ETR', client=client_autre,
            statut=Devis.Statut.BROUILLON)
        self.assertEqual(self._post(devis, layout()).status_code, 404)

    def test_aucun_prix_achat_dans_la_reponse(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, layout(panels=16))
        self.assertNotIn('prix_achat', str(resp.data))


# ── PVHEAL — la resynchronisation COMPLÈTE le kit manquant ──────────────────
#
# Les devis nés avant PVKIT sont des SQUELETTES : panneau + onduleur, parfois
# une pose. Le client, lui, reçoit des structures, des socles et un tableau de
# protection AC/DC que le devis ne mentionne nulle part. Ces tests verrouillent
# la guérison — et surtout ses trois interdits : ne rien modifier, ne rien
# dupliquer, ne rien inventer en silence.

#: Le catalogue COMPLET, aux désignations exactes de ``seed_catalogue`` (c'est
#: par elles que le classifieur partagé range les produits). Prix de vente HT.
CATALOGUE_KIT = [
    ('Panneau Jinko 550W', 'HEAL-PAN', '1100'),
    ('Onduleur réseau Huawei 5kW', 'HEAL-ONDR', '14000'),
    ('Onduleur hybride Deye 5kW', 'HEAL-ONDH', '17000'),
    ('Batterie Dyness 5 kWh', 'HEAL-BAT', '16000'),
    ('Structures acier', 'HEAL-STR', '500'),
    ('Socles', 'HEAL-SOC', '80'),
    ('Smart Meter', 'HEAL-SMART', '1800'),
    ('Wifi Dongle', 'HEAL-WIFI', '1200'),
    ('Accessoires', 'HEAL-ACC', '2000'),
    ('Tableau De Protection AC/DC', 'HEAL-TAB', '2000'),
    ('Installation', 'HEAL-INST', '4800'),
    ('Transport', 'HEAL-TRANS', '1000'),
]

#: L-FORFAIT (fondateur 24/08/2026) — le barème AU PANNEAU des trois forfaits,
#: tel que ``seed_catalogue`` le pose : ``(part fixe HT, part par panneau HT)``.
#: Une resynchronisation qui change le nombre de panneaux REQUOTE donc ces
#: trois lignes ; c'est exactement ce que vérifie ``TestCompletionDuKit``.
BAREMES_FORFAIT = {
    'HEAL-INST': ('2000', '250'),       # 8 p → 4 000 HT ; 16 p → 6 000 HT
    'HEAL-ACC': ('0', '52.0833'),       # ancien barème ÷ 2
    'HEAL-TAB': ('0', '203.1250'),      # ancien barème + 30 %
}

#: Les huit classes que la complétion sait ajouter, par leur désignation
#: catalogue — l'ordre n'a pas d'importance ici, la présence si.
KIT_ATTENDU = ('Smart Meter', 'Wifi Dongle', 'Structures acier', 'Socles',
               'Accessoires', 'Tableau De Protection AC/DC', 'Installation',
               'Transport')


class TestCompletionDuKit(TestCase):
    """Un devis SQUELETTE resynchronisé repart avec le kit réellement vendu."""

    def setUp(self):
        self.company = make_company('pvheal-co')
        self.user = User.objects.create_user(
            username='pvhealuser', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client PVHEAL')
        self.compteur = 0

    def _catalogue(self, *, sans=()):
        """Sème le catalogue, éventuellement AMPUTÉ de certains produits."""
        self.produits = {}
        for nom, sku, prix in CATALOGUE_KIT:
            if nom in sans:
                continue
            fixe, par_panneau = BAREMES_FORFAIT.get(sku, (None, None))
            self.produits[nom] = Produit.objects.create(
                company=self.company, nom=nom, sku=sku,
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=500,
                # L-FORFAIT — le barème vit au STOCK (cf. BAREMES_FORFAIT).
                prix_fixe_ht=None if fixe is None else Decimal(fixe),
                prix_par_panneau_ht=(None if par_panneau is None
                                     else Decimal(par_panneau)))
        return self.produits

    def _squelette(self, *, panneaux=12, onduleur='Onduleur réseau Huawei 5kW',
                   prix_onduleur='13500'):
        """Le devis d'hier : un panneau à prix NÉGOCIÉ + un onduleur. Rien de
        plus — ni structure, ni socle, ni tableau."""
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, reference='DEV-HEAL-%s' % self.compteur,
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            created_by=self.user)
        devis.lignes.create(
            produit=self.produits['Panneau Jinko 550W'],
            designation='Panneau Jinko 550W',
            quantite=Decimal(str(panneaux)), prix_unitaire=Decimal('980'),
            remise=Decimal('5'), ordre=1)
        devis.lignes.create(
            produit=self.produits[onduleur], designation=onduleur,
            quantite=Decimal('1'), prix_unitaire=Decimal(prix_onduleur),
            ordre=2)
        return devis

    def _post(self, devis, corps):
        return self.api.post(
            '/api/django/ventes/devis/%s/sync-layout/' % devis.id,
            corps, format='json',
            **en_tete_jeton(devis.id))

    def _par_designation(self, devis):
        return {ligne.designation: ligne for ligne in devis.lignes.all()}

    # ── Lot 49 (ACAL2136) — le couple du kit complété se juge sur la pose du calepinage lié ──
    def _couples_a_la_resynchro(self, lie):
        """Les phrases « Couple … » de sync-layout (12 → 15 panneaux) : le couple 710 Wc / réseau
        10 kW se juge sur les fiches de ``test_pvcompat_verdicts`` ; ``lie`` : un calepinage lié
        dont la pose ENREGISTRÉE compte 15 panneaux."""
        from dataclasses import replace
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as porte
        from apps.ventes.domain import composition as C, etape_composer as ec
        from apps.ventes.tests.test_pvcompat_verdicts import (
            COURANT_DE_LA_POSE, _onduleur_reseau_13a5, _panneau_710, _pose_cablee)

        self._catalogue()
        devis = self._squelette(panneaux=12)
        reel = ec.composer
        fiches = SimpleNamespace(catalogue=[_panneau_710(), _onduleur_reseau_13a5()], marques=None,
                                 ordre_lignes=None)

        def composer(intention):
            reel(replace(intention, company=None, reglages=fiches, panel_watt=710, phase='triphase',
                         scenario=ec.COMPOSITION_SANS, gamme_nom_devis=None, structure_produit_id=None,
                         modeles=[{'produit_id': 3, 'watt': 710, 'count': intention.nb_panneaux}],
                         onduleur_impose=None))  # lot 50 — l'onduleur du devis n'est pas dans ces fiches
            return reel(replace(intention, avertissements=[]))

        with mock.patch.object(C, 'composer', side_effect=composer), \
                mock.patch.object(porte, 'calepinage_lie_au_devis',
                                  return_value=SimpleNamespace(pk=7) if lie else None), \
                mock.patch.object(porte, 'cablage_de_la_pose',
                                  return_value=_pose_cablee(15, 3, 21, reserves=[COURANT_DE_LA_POSE])):
            resp = self._post(devis, layout(panels=15, kwc=8.25))
        self.assertEqual(resp.status_code, 200, resp.content)
        couples = [a for a in resp.data['avertissements'] if a.startswith('Couple ')]
        self.assertEqual(len(couples), 1, resp.data['avertissements'])
        return couples[0]

    def test_sync_layout_relit_la_pose_du_calepinage(self):
        phrase = self._couples_a_la_resynchro(lie=True)
        self.assertIn('pose relue (15 panneaux en 1 chaîne de 15 panneaux)', phrase)
        self.assertNotIn('configuration supposée', phrase)

    def test_sync_layout_sans_calepinage_lie_garde_la_configuration_supposee(self):
        self.assertIn('configuration supposée, aucune pose relue (16 panneaux',
                      self._couples_a_la_resynchro(lie=False))

    # ── (a) Le kit COMPLET est ajouté, l'existant n'est pas touché ──────────
    def test_le_kit_manquant_est_ajoute_avec_les_bonnes_quantites(self):
        self._catalogue()
        devis = self._squelette(panneaux=12)
        # Empreinte de l'onduleur AVANT : il ne doit pas bouger d'un octet.
        onduleur_avant = devis.lignes.get(designation__icontains='Onduleur')

        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(set(resp.data), CLES_REPONSE)

        lignes = self._par_designation(devis)
        for designation in KIT_ATTENDU:
            self.assertIn(designation, lignes,
                          '%s manque au kit' % designation)
        self.assertEqual(resp.data['lignes_ajoutees'], len(KIT_ATTENDU))
        # L1 (21/08/2026, incident DEV-202608-0016) — un changement du nombre
        # de panneaux par la conception 3D est désormais ANNONCÉ : c'est le
        # SEUL avertissement attendu ici, le kit lui-même reste silencieux.
        self.assertEqual(
            [a for a in resp.data['avertissements']
             if 'panneaux' not in a],
            [])

        # Quantités : une structure par panneau, DEUX socles par panneau, et
        # les forfaits à l'unité (une seule ligne chacun, quel que soit le
        # nombre de panneaux — c'est le prix unitaire qui porte le total).
        self.assertEqual(int(lignes['Structures acier'].quantite), 16)
        self.assertEqual(int(lignes['Socles'].quantite), 32)
        self.assertEqual(int(lignes['Accessoires'].quantite), 1)
        self.assertEqual(int(lignes['Smart Meter'].quantite), 1)

        # L-FORFAIT (fondateur 24/08/2026) — prix des forfaits recotés AU
        # PANNEAU depuis le barème catalogue, en HT : le calepinage annonce 16
        # panneaux, les trois lignes les suivent.
        self.assertEqual(lignes['Accessoires'].prix_unitaire,
                         Decimal('833.33'))    # 52,0833 × 16
        self.assertEqual(lignes['Tableau De Protection AC/DC'].prix_unitaire,
                         Decimal('3250.00'))   # 203,1250 × 16
        self.assertEqual(lignes['Installation'].prix_unitaire,
                         Decimal('6000.00'))   # 2 000 + 250 × 16 — ANCRAGE
        # …et un produit non forfaitaire garde son prix catalogue.
        self.assertEqual(lignes['Structures acier'].prix_unitaire,
                         Decimal('500.00'))

        # L'EXISTANT est intact : prix négocié, remise et ordre du panneau
        # (seule sa quantité suit le calepinage), onduleur inchangé.
        panneau = lignes['Panneau Jinko 550W']
        self.assertEqual(int(panneau.quantite), 16)
        self.assertEqual(panneau.prix_unitaire, Decimal('980.00'))
        self.assertEqual(panneau.remise, Decimal('5.00'))
        self.assertEqual(panneau.ordre, 1)
        onduleur_apres = devis.lignes.get(pk=onduleur_avant.pk)
        self.assertEqual(onduleur_apres.prix_unitaire, Decimal('13500.00'))
        self.assertEqual(onduleur_apres.produit_id, onduleur_avant.produit_id)
        self.assertEqual(int(onduleur_apres.quantite), 1)
        # Les ajouts se rangent APRÈS l'existant.
        self.assertGreater(lignes['Structures acier'].ordre, panneau.ordre)

    def test_le_smart_meter_ne_suit_que_huawei(self):
        """Derrière un Deye, le duo Smart Meter + Wifi ne se vend pas — et son
        absence n'est donc PAS un avertissement."""
        self._catalogue()
        devis = self._squelette(onduleur='Onduleur hybride Deye 5kW')
        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        lignes = self._par_designation(devis)
        self.assertNotIn('Smart Meter', lignes)
        self.assertNotIn('Wifi Dongle', lignes)
        # L1 (21/08/2026, incident DEV-202608-0016) — un changement du nombre
        # de panneaux par la conception 3D est désormais ANNONCÉ : c'est le
        # SEUL avertissement attendu ici, le kit lui-même reste silencieux.
        self.assertEqual(
            [a for a in resp.data['avertissements']
             if 'panneaux' not in a],
            [])
        # Le reste du kit, lui, est bien là.
        self.assertIn('Tableau De Protection AC/DC', lignes)

    def test_le_duo_huawei_suit_l_onduleur_DU_DEVIS_pas_celui_compose(self):
        """Le devis porte un onduleur Huawei, la composition choisirait un Deye
        (plus gros palier) : le Smart Meter est bien dû, et son absence de la
        composition ne doit PAS passer pour une absence du catalogue."""
        self._catalogue()
        Produit.objects.create(
            company=self.company, nom='Onduleur hybride Deye 10kW',
            sku='HEAL-ONDH10', prix_vente=Decimal('30000'),
            prix_achat=Decimal('1'), quantite_stock=5)
        self.produits['Onduleur hybride Huawei 5kW'] = Produit.objects.create(
            company=self.company, nom='Onduleur hybride Huawei 5kW',
            sku='HEAL-ONDH-HW', prix_vente=Decimal('18000'),
            prix_achat=Decimal('1'), quantite_stock=5)
        devis = self._squelette(onduleur='Onduleur hybride Huawei 5kW',
                                prix_onduleur='18000')

        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        lignes = self._par_designation(devis)
        self.assertIn('Smart Meter', lignes)
        self.assertIn('Wifi Dongle', lignes)
        self.assertEqual(int(lignes['Smart Meter'].quantite), 1)
        self.assertEqual(lignes['Smart Meter'].prix_unitaire,
                         Decimal('1800.00'))
        # L1 (21/08/2026, incident DEV-202608-0016) — un changement du nombre
        # de panneaux par la conception 3D est désormais ANNONCÉ : c'est le
        # SEUL avertissement attendu ici, le kit lui-même reste silencieux.
        self.assertEqual(
            [a for a in resp.data['avertissements']
             if 'panneaux' not in a],
            [])

    def test_une_classe_deja_presente_n_est_jamais_dupliquee(self):
        """La présence se lit au CLASSIFIEUR, pas au libellé : une pose
        rebaptisée à la main compte quand même comme l'installation."""
        self._catalogue()
        devis = self._squelette()
        devis.lignes.create(
            produit=self.produits['Installation'],
            designation='Pose et mise en service',
            quantite=Decimal('1'), prix_unitaire=Decimal('7500'), ordre=3)

        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(
            devis.lignes.filter(designation='Installation').exists())
        pose = devis.lignes.get(designation='Pose et mise en service')
        # Ce que ce test garde : la ligne rebaptisée N'EST PAS DUPLIQUÉE (elle
        # est reconnue au classifieur, pas au libellé) — elle est TOUJOURS là,
        # sous son nom d'origine.
        # QJR220 (31/08/2026) — et elle est RECOTÉE comme n'importe quel
        # forfait au panneau : le prix 7 500 tapé à la main n'était pas
        # verrouillé (`prix_manuel` absent), donc la resynchronisation à 16
        # panneaux le ramène au barème du stock — MÊME ancrage que
        # `test_le_kit_manquant_est_ajoute_avec_les_bonnes_quantites`
        # (2 000 + 250 × 16). Un prix vraiment souverain se pose avec
        # `prix_manuel`, abstention D12.
        self.assertEqual(pose.prix_unitaire, Decimal('6000.00'))
        self.assertEqual(resp.data['lignes_ajoutees'], len(KIT_ATTENDU) - 1)

    # ── (b) Catalogue amputé : on saute ET on le DIT ────────────────────────
    def test_sans_structure_au_catalogue_on_avertit_et_on_ajoute_le_reste(self):
        self._catalogue(sans=('Structures acier',))
        devis = self._squelette()
        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200)

        lignes = self._par_designation(devis)
        self.assertNotIn('Structures acier', lignes)
        self.assertEqual(resp.data['lignes_ajoutees'], len(KIT_ATTENDU) - 1)
        # Un avertissement FRANÇAIS, explicite, affichable tel quel.
        # L1 — l'avis de changement de panneaux s'ajoute désormais ; seul
        # l'avertissement STRUCTURE nous intéresse ici.
        hors_panneaux = [a for a in resp.data['avertissements']
                         if 'panneaux' not in a]
        self.assertEqual(len(hors_panneaux), 1)
        message = hors_panneaux[0]
        self.assertIn('Structure de fixation', message)
        self.assertIn('ligne non ajoutée', message)
        # Tout le reste du kit est bien entré.
        for designation in KIT_ATTENDU:
            if designation == 'Structures acier':
                continue
            self.assertIn(designation, lignes)

    def test_un_produit_sans_prix_est_traite_comme_absent(self):
        """Un tableau de protection à 0 MAD n'est pas coté — il est annoncé."""
        self._catalogue()
        Produit.objects.filter(
            pk=self.produits['Tableau De Protection AC/DC'].pk).update(
            prix_vente=Decimal('0'))
        devis = self._squelette()
        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(devis.lignes.filter(
            designation='Tableau De Protection AC/DC').exists())
        self.assertTrue(any('Tableau de protection' in a
                            for a in resp.data['avertissements']))

    # ── (c) Re-synchro immédiate : rien ne se répète ────────────────────────
    def test_resynchro_immediate_inchange_et_zero_ajout(self):
        self._catalogue()
        devis = self._squelette()
        corps = layout(panels=16, kwc=8.8)
        premier = self._post(devis, corps)
        self.assertEqual(premier.data['lignes_ajoutees'], len(KIT_ATTENDU))
        compte = devis.lignes.count()

        second = self._post(devis, corps)
        self.assertEqual(second.status_code, 200)
        self.assertTrue(second.data['inchange'])
        self.assertEqual(second.data['lignes_ajoutees'], 0)
        self.assertEqual(second.data['lignes_modifiees'], 0)
        self.assertEqual(devis.lignes.count(), compte)

    def test_un_layout_different_ne_redouble_pas_le_kit(self):
        """Même sans le court-circuit d'empreinte, le kit ne revient pas : les
        classes sont désormais présentes."""
        self._catalogue()
        devis = self._squelette()
        self._post(devis, layout(panels=16, kwc=8.8))
        compte = devis.lignes.count()

        resp = self._post(devis, layout(panels=18, kwc=9.9))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.data['inchange'])
        self.assertEqual(resp.data['lignes_ajoutees'], 0)
        self.assertEqual(devis.lignes.count(), compte)

    # ── (d) L'artefact « deux onduleurs » ───────────────────────────────────
    def test_deux_onduleurs_l_intrus_au_prix_catalogue_est_retire(self):
        self._catalogue()
        devis = self._squelette(onduleur='Onduleur hybride Deye 5kW',
                                prix_onduleur='17000')
        # L'artefact : un SECOND onduleur, réseau, resté au prix catalogue.
        devis.lignes.create(
            produit=self.produits['Onduleur réseau Huawei 5kW'],
            designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('14000'),
            remise=Decimal('0'), ordre=3)

        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(devis.lignes.filter(
            designation='Onduleur réseau Huawei 5kW').exists())
        hybride = devis.lignes.get(designation='Onduleur hybride Deye 5kW')
        self.assertEqual(hybride.prix_unitaire, Decimal('17000.00'))
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['scenario'], 'Avec batterie')

    def _intrus_huawei_et_son_duo(self, prix_smart='1800'):
        """Un hybride Deye + l'intrus réseau Huawei et SON duo Smart Meter +
        clé Wifi (le cas DEV-202612-0023, 07/12/2026)."""
        self._catalogue()
        devis = self._squelette(onduleur='Onduleur hybride Deye 5kW',
                                prix_onduleur='17000')
        for ordre, (nom, prix) in enumerate((
                ('Onduleur réseau Huawei 5kW', '14000'),
                ('Smart Meter', prix_smart), ('Wifi Dongle', '1200')), 3):
            devis.lignes.create(
                produit=self.produits[nom], designation=nom,
                quantite=Decimal('1'), prix_unitaire=Decimal(prix),
                remise=Decimal('0'), ordre=ordre)
        return devis

    def test_le_duo_huawei_part_avec_l_onduleur_huawei_retire(self):
        devis = self._intrus_huawei_et_son_duo()
        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        lignes = self._par_designation(devis)
        self.assertNotIn('Onduleur réseau Huawei 5kW', lignes)
        self.assertNotIn('Smart Meter', lignes)
        self.assertNotIn('Wifi Dongle', lignes)

    def test_un_smart_meter_a_prix_modifie_reste_et_est_dit(self):
        devis = self._intrus_huawei_et_son_duo(prix_smart='1500')
        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        lignes = self._par_designation(devis)
        self.assertIn('Smart Meter', lignes)
        self.assertNotIn('Wifi Dongle', lignes)
        self.assertTrue(any('Smart Meter' in a and 'Huawei' in a
                            for a in resp.data['avertissements']),
                        resp.data['avertissements'])

    def test_deux_onduleurs_l_intrus_a_prix_modifie_est_conserve(self):
        self._catalogue()
        devis = self._squelette(onduleur='Onduleur hybride Deye 5kW',
                                prix_onduleur='17000')
        devis.lignes.create(
            produit=self.produits['Onduleur réseau Huawei 5kW'],
            designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('11900'),
            remise=Decimal('0'), ordre=3)

        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        # Rien n'est supprimé en silence : la ligne reste, l'écran est prévenu.
        reseau = devis.lignes.get(designation='Onduleur réseau Huawei 5kW')
        self.assertEqual(reseau.prix_unitaire, Decimal('11900.00'))
        self.assertTrue(any('DEUX onduleurs' in a
                            for a in resp.data['avertissements']),
                        resp.data['avertissements'])

    def test_une_remise_protege_l_intrus_de_la_suppression(self):
        """Prix catalogue MAIS remise posée à la main : c'est négocié aussi."""
        self._catalogue()
        devis = self._squelette(onduleur='Onduleur hybride Deye 5kW',
                                prix_onduleur='17000')
        devis.lignes.create(
            produit=self.produits['Onduleur réseau Huawei 5kW'],
            designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('14000'),
            remise=Decimal('10'), ordre=3)

        resp = self._post(devis, layout(panels=16, kwc=8.8,
                                        scenario='avec_batterie'))
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(devis.lignes.filter(
            designation='Onduleur réseau Huawei 5kW').exists())
        self.assertTrue(any('DEUX onduleurs' in a
                            for a in resp.data['avertissements']))

    # ── Les devis dont le kit ne se déduit pas d'une composition résidentielle
    def test_devis_agricole_aucun_kit_de_toiture(self):
        self._catalogue()
        devis = self._squelette()
        Devis.objects.filter(pk=devis.pk).update(
            mode_installation=Devis.ModeInstallation.AGRICOLE)
        avant = devis.lignes.count()
        # P99-15 — en brouillon, les panneaux suivent la pose ; aucun article de toiture n'est ajouté.
        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['panneaux'], 16)
        self.assertEqual(devis.lignes.count(), avant)
        self.assertFalse(devis.lignes.filter(designation='Socles').exists())

    def test_devis_agricole_envoye_garde_ses_lignes(self):
        self._catalogue()
        devis = self._squelette()
        Devis.objects.filter(pk=devis.pk).update(
            mode_installation=Devis.ModeInstallation.AGRICOLE, statut='envoye')
        avant = list(devis.lignes.order_by('pk').values_list('designation', 'quantite'))
        resp = self._post(devis, layout(panels=16, kwc=8.8))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('Devis agricole', str(resp.data['detail']))
        self.assertEqual(
            list(devis.lignes.order_by('pk').values_list('designation', 'quantite')), avant)

    def test_devis_multi_villa_le_kit_n_est_pas_devine(self):
        self._catalogue()
        devis = self._squelette()
        devis.lignes.create(
            produit=self.produits['Panneau Jinko 550W'],
            designation='Panneau Jinko 550W', quantite=Decimal('4'),
            prix_unitaire=Decimal('1100'), ordre=3, groupe_index=1,
            groupe_label='Villa B')
        avant = devis.lignes.count()
        resp = self._post(devis, layout(panels=20, kwc=11.0))
        # ACAL373 — multi-villa : 409 avec la raison de l'écran, rien d'écrit.
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertIn('Devis multi-villa', str(resp.data['roof_layout']))
        self.assertEqual(devis.lignes.count(), avant)

    def test_devis_commercial_ou_industriel_aucun_kit_residentiel(self):
        """Un devis C&I porte le panier du moteur C&I (coffrets AC/DC, pose,
        raccordement…) : la complétion RÉSIDENTIELLE n'y ajoute rien. Devis
        DEV-202611-0076 (19/11/2026) : un calepinage enregistré y avait ajouté
        Accessoires + Tableau + Installation, comptés en double."""
        self._catalogue()
        for mode in (Devis.ModeInstallation.INDUSTRIEL,
                     Devis.ModeInstallation.COMMERCIAL):
            with self.subTest(mode=mode):
                devis = self._squelette()
                Devis.objects.filter(pk=devis.pk).update(
                    mode_installation=mode)
                avant = devis.lignes.count()
                resp = self._post(devis, layout(panels=16, kwc=8.8))
                self.assertEqual(resp.status_code, 200, resp.content)
                self.assertEqual(resp.data['lignes_ajoutees'], 0)
                self.assertEqual(devis.lignes.count(), avant)
                for designation in KIT_ATTENDU:
                    self.assertFalse(devis.lignes.filter(
                        designation=designation).exists(), designation)


# ── PVCBL — F8 : les câbles suivent la taille du calepinage ─────────────────
#
# Le panneau, la batterie et l'onduleur se resynchronisaient déjà ; les DEUX
# lignes de câble (DC solaire + terre AC), elles, restaient au métrage du
# PREMIER calepinage. Un devis ramené de 10 à 5 kWc gardait donc ses 120 m de
# câble DC — la moitié de trop, facturée pour rien. Ces tests verrouillent le
# métrage fondateur du 18/08 (60 m/palier de 5 kWc pour le DC, 25 m de base +
# 15 m/palier pour la terre) ET l'interdit : jamais une ligne câble INVENTÉE.

DESIGNATION_CABLE_DC = 'Câble solaire Nexans 6 mm² (au mètre)'
DESIGNATION_CABLE_TERRE = 'Câble de terre Nexans 6 mm² (au mètre)'


class TestSyncLayoutCables(TestCase):
    def setUp(self):
        self.company = make_company('pv18-cable')
        self.user = User.objects.create_user(
            username='pv18cableuser', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client PV18 Câble')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 550W', sku='PV18C-PAN',
            prix_vente=Decimal('1100'), prix_achat=Decimal('700'),
            quantite_stock=100)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 5kW',
            sku='PV18C-ONDR', prix_vente=Decimal('14000'),
            prix_achat=Decimal('9000'), quantite_stock=100)
        self.cable_dc = Produit.objects.create(
            company=self.company, nom=DESIGNATION_CABLE_DC, sku='PV18C-CDC',
            prix_vente=Decimal('12'), prix_achat=Decimal('8'),
            quantite_stock=1000)
        self.cable_terre = Produit.objects.create(
            company=self.company, nom=DESIGNATION_CABLE_TERRE,
            sku='PV18C-CTE', prix_vente=Decimal('9'), prix_achat=Decimal('6'),
            quantite_stock=1000)
        self.compteur = 0

    def _devis(self, *, panneaux=18, cable_dc_m=None, cable_terre_m=None,
               ref=None):
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company,
            reference=ref or f'DEV-PV18-CABLE-{self.compteur}',
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            created_by=self.user)
        devis.lignes.create(
            produit=self.panneau, designation='Panneau Jinko 550W',
            quantite=Decimal(str(panneaux)), prix_unitaire=Decimal('1100'),
            ordre=1)
        devis.lignes.create(
            produit=self.onduleur, designation='Onduleur réseau Huawei 5kW',
            quantite=Decimal('1'), prix_unitaire=Decimal('14000'), ordre=2)
        if cable_dc_m is not None:
            devis.lignes.create(
                produit=self.cable_dc, designation=DESIGNATION_CABLE_DC,
                quantite=Decimal(str(cable_dc_m)), prix_unitaire=Decimal('12'),
                ordre=3)
        if cable_terre_m is not None:
            devis.lignes.create(
                produit=self.cable_terre, designation=DESIGNATION_CABLE_TERRE,
                quantite=Decimal(str(cable_terre_m)), prix_unitaire=Decimal('9'),
                ordre=4)
        return devis

    def _post(self, devis, corps):
        return self.api.post(
            f'/api/django/ventes/devis/{devis.id}/sync-layout/',
            corps, format='json',
            **en_tete_jeton(devis.id))

    def test_sync_10_vers_5_kwc_ajuste_les_deux_cables(self):
        """Le cas F8 littéral : 10 kWc (2 paliers, 120 m DC / 55 m terre)
        ramené à 5 kWc (1 palier) par une toiture plus petite — les DEUX
        lignes de câble suivent : 120 → 60, 55 → 40."""
        devis = self._devis(panneaux=18, cable_dc_m=120, cable_terre_m=55)
        resp = self._post(devis, layout(panels=9, kwc=5.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(
            int(devis.lignes.get(designation=DESIGNATION_CABLE_DC).quantite),
            60)
        self.assertEqual(
            int(devis.lignes.get(
                designation=DESIGNATION_CABLE_TERRE).quantite),
            40)

    def test_sync_5_vers_10_kwc_augmente_les_deux_cables(self):
        """Sens inverse : une toiture agrandie fait MONTER le métrage,
        60 → 120 et 40 → 55."""
        devis = self._devis(panneaux=9, cable_dc_m=60, cable_terre_m=40)
        resp = self._post(devis, layout(panels=18, kwc=10.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(
            int(devis.lignes.get(designation=DESIGNATION_CABLE_DC).quantite),
            120)
        self.assertEqual(
            int(devis.lignes.get(
                designation=DESIGNATION_CABLE_TERRE).quantite),
            55)

    def test_cable_absent_n_est_jamais_invente(self):
        """Un devis SANS ligne de câble n'en gagne pas une par la
        resynchro : seules les lignes AUTO-COMPOSÉES déjà présentes sont
        ajustées, jamais créées ici (PVHEAL/composition_residentielle est
        hors périmètre de ce chemin)."""
        devis = self._devis(panneaux=18, cable_dc_m=None, cable_terre_m=None)
        resp = self._post(devis, layout(panels=9, kwc=5.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertFalse(
            devis.lignes.filter(designation__icontains='Câble').exists())

    def test_ligne_rouleau_jamais_resynchronisee_en_metres(self):
        """C4 (fondateur 19/08) : la cible de resynchro est un MÉTRAGE — elle
        ne s'applique JAMAIS à un produit câble vendu en ROULEAU
        (« … (100m) »). L'incident réel côté composition : 60 « unités »
        posées sur un rouleau de 100 m à 1 190 MAD = 71 400 MAD de câble."""
        rouleau = Produit.objects.create(
            company=self.company, nom='Câble solaire 6mm² (100m)',
            sku='PV18C-CDCR', prix_vente=Decimal('1190'),
            prix_achat=Decimal('800'), quantite_stock=50)
        devis = self._devis(panneaux=18, cable_dc_m=None, cable_terre_m=55)
        devis.lignes.create(
            produit=rouleau, designation='Câble solaire 6mm² (100m)',
            quantite=Decimal('2'), prix_unitaire=Decimal('1190'), ordre=5)
        resp = self._post(devis, layout(panels=9, kwc=5.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        # Le rouleau garde ses 2 unités — jamais « 60 » (mètres) posés dessus.
        self.assertEqual(int(devis.lignes.get(produit=rouleau).quantite), 2)
        # La ligne terre AU MÈTRE, elle, suit le nouveau palier (55 → 40).
        self.assertEqual(
            int(devis.lignes.get(
                designation=DESIGNATION_CABLE_TERRE).quantite),
            40)

    def test_compte_de_panneaux_inchange_les_cables_ne_bougent_pas(self):
        """Aucun écart de calepinage (même compte de panneaux) : les câbles
        ne sont PAS recalculés — seul un vrai changement de panneaux
        déclenche la resynchro câble."""
        devis = self._devis(panneaux=18, cable_dc_m=120, cable_terre_m=55)
        resp = self._post(devis, layout(panels=18, kwc=10.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(
            int(devis.lignes.get(designation=DESIGNATION_CABLE_DC).quantite),
            120)
        self.assertEqual(
            int(devis.lignes.get(
                designation=DESIGNATION_CABLE_TERRE).quantite),
            55)

    def test_cable_deja_au_bon_metrage_n_est_pas_recompte_en_modifie(self):
        """Le câble DÉJÀ au métrage cible ne doit pas gonfler
        ``lignes_modifiees`` — l'ajustement est un no-op silencieux."""
        devis = self._devis(panneaux=18, cable_dc_m=60, cable_terre_m=40)
        resp = self._post(devis, layout(panels=9, kwc=5.0))
        self.assertEqual(resp.status_code, 200, resp.content)
        # Seule la ligne panneau a bougé (18 → 9) : aucun câble.
        self.assertEqual(
            int(devis.lignes.get(designation=DESIGNATION_CABLE_DC).quantite),
            60)
        self.assertEqual(
            int(devis.lignes.get(
                designation=DESIGNATION_CABLE_TERRE).quantite),
            40)
        # lignes_modifiees ne compte QUE le panneau : les deux câbles étaient
        # déjà au métrage cible, donc chacun est un no-op (jamais compté).
        self.assertEqual(resp.data['lignes_modifiees'], 1)

    def test_acal968_toit_et_sol_cables_sur_le_kwc_installe(self):
        """ACAL968 — resynchro d'un site toit (12 × 550 W, 6,6 kWc) + champ au
        sol (18 × 550 W) : les câbles suivent le kWc INSTALLÉ (16,5 kWc,
        3 paliers ⇒ 180 m DC, 70 m de terre), la lecture que la création du
        devis fait (``lire_layout``), jamais le toit seul (1 palier ⇒ 60 /
        40 m)."""
        from apps.ventes.domain.catalogue import (
            metre_cable_dc, metre_cable_terre,
        )
        from apps.ventes.domain.geometrie import lire_layout

        document = {
            'scenario': 'reseau', 'panelWatt': 550,
            'zones': [{'id': 'z1', 'label': 'Pan sud', 'geometry': {
                'count': 12, 'kwc': 6.6, 'azimuthDeg': 180,
                'tiltDeg': 30}}],
            'result': {'panels': 12, 'kwc': 6.6},
            'poseSurfaces': [{
                'id': 'TERRAIN', 'kind': 'sol', 'label': 'Champ au sol',
                'moduleWc': 550, 'rowAzimuthDeg': 180, 'tiltDeg': 25,
                'engine': {'modules': 18}}],
        }
        self.assertEqual(lire_layout(document).kwc, 16.5)
        devis = self._devis(panneaux=18, cable_dc_m=120, cable_terre_m=55)
        resp = self._post(devis, document)
        self.assertEqual(resp.status_code, 200, resp.content)
        dc = int(devis.lignes.get(designation=DESIGNATION_CABLE_DC).quantite)
        terre = int(devis.lignes.get(
            designation=DESIGNATION_CABLE_TERRE).quantite)
        self.assertEqual((dc, terre), (180, 70))
        self.assertEqual((dc, terre), (metre_cable_dc(3), metre_cable_terre(3)))


class TestSyncRefuseUneCompositionImpossible(TestCase):
    """DEV-202608-0016 — la resynchro 3D n'écrit pas l'électriquement impossible.

    L'outil 3D a posé 25 Canadian Solar 710 Wc (Isc 18,59 A par chaîne) sur un
    devis dont l'onduleur vendu est un Deye 5 kW monophasé dont chaque entrée
    MPPT admet 17 A en court-circuit. ``sync_devis_from_layout`` prenait
    ``layout.result.panels`` pour vérité et écrivait la ligne sans jamais
    regarder l'onduleur : UNE chaîne seule sort déjà de la borne.

    Le refus repose EXCLUSIVEMENT sur les deux fiches techniques (règle
    fondateur du 21/08/2026) : aucune marge, aucun ratio, aucun seuil ajouté.
    Une fiche muette ne refuse donc RIEN — c'est le domaine de PVFCH, et les
    derniers tests de cette classe l'épinglent.
    """

    def setUp(self):
        self.company = make_company('dev16-co')
        self.user = User.objects.create_user(
            username='dev16user', password='x', role_legacy='responsable',
            company=self.company)
        self.api = auth_client(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client DEV16')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='DEV16-PAN', prix_vente=Decimal('1500'),
            prix_achat=Decimal('1100'), quantite_stock=100)
        # Canadian Solar CS7N-710TB-AG — valeurs du seeder (PAN-CS-710).
        FicheTechnique.objects.create(
            company=self.company, produit=self.panneau, type_fiche='module',
            pmax_wc=Decimal('710.00'), voc_v=Decimal('48.30'),
            isc_a=Decimal('18.59'), vmp_v=Decimal('40.40'),
            imp_a=Decimal('17.59'),
            temp_coeff_voc_pct_c=Decimal('-0.250'),
            temp_coeff_pmax_pct_c=Decimal('-0.290'))
        self.onduleur = Produit.objects.create(
            company=self.company,
            nom='Onduleur hybride Deye 5kW Monophasé', sku='DEV16-OND',
            prix_vente=Decimal('14000'), prix_achat=Decimal('11000'),
            quantite_stock=100)
        # Deye SUN-5K-SG05LP1-EU — chiffres du seeder (OND-H-DEY-5M) :
        # 13 A par entrée MPPT, 17 A d'Isc admissible.
        self.fiche_onduleur = FicheTechnique.objects.create(
            company=self.company, produit=self.onduleur,
            type_fiche='onduleur',
            ond_ac_kw=Decimal('5.00'), ond_phases=1, ond_n_mppt=2,
            ond_mppt_v_min=Decimal('125.0'), ond_mppt_v_max=Decimal('425.0'),
            ond_v_max_abs=Decimal('500.0'),
            ond_i_max_mppt_a=Decimal('13.0'),
            ond_isc_max_mppt_a=Decimal('17.0'),
            ond_v_demarrage_v=Decimal('125.0'),
            ond_bat_v_min=Decimal('40.0'), ond_bat_v_max=Decimal('60.0'))
        self.compteur = 0

    def _devis(self, panneaux=12):
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-DEV16-{self.compteur}',
            client=self.client_obj, statut=Devis.Statut.BROUILLON,
            created_by=self.user)
        devis.lignes.create(
            produit=self.panneau, designation='Panneau Canadien Solar 710W',
            quantite=Decimal(str(panneaux)), prix_unitaire=Decimal('1500'),
            remise=Decimal('5'), ordre=1)
        devis.lignes.create(
            produit=self.onduleur,
            designation='Onduleur hybride Deye 5kW Monophasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('14000'), ordre=2)
        return devis

    def _post(self, devis, corps):
        return self.api.post(
            f'/api/django/ventes/devis/{devis.id}/sync-layout/',
            corps, format='json',
            **en_tete_jeton(devis.id))

    def _layout_25(self):
        return layout(panels=25, kwc=17.75, panelWatt=710)

    def _sans_borne_isc_publiee(self):
        """Retire la SEULE borne qui bloque — la fiche redevient muette."""
        self.fiche_onduleur.ond_isc_max_mppt_a = None
        self.fiche_onduleur.save(update_fields=['ond_isc_max_mppt_a'])

    def test_couple_impossible_refuse_avec_les_chiffres_des_fiches(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, self._layout_25())
        self.assertEqual(resp.status_code, 409, resp.content)
        detail = resp.data['detail']
        self.assertIn('25 panneaux', detail)
        self.assertIn('Panneau Canadien Solar 710W', detail)
        self.assertIn('Onduleur hybride Deye 5kW Monophasé', detail)
        # D-ACAL-278 : au compte de la pose, 3 chaînes de 18,6 A (fiche panneau) contre 17,0 A (fiche onduleur).
        self.assertIn('55,8 A', detail)
        self.assertIn('17,0 A', detail)
        # Le message dit quoi FAIRE, pas seulement ce qui ne va pas — et seulement un
        # geste qui lève le refus (T4-X7-007 : le couple est en cause, pas le compte).
        self.assertNotIn('Corrigez le nombre de panneaux', detail)
        self.assertIn("Le nombre de panneaux n'y change rien : choisissez un autre module, "
                      'ou remplacez cet onduleur dans le devis, puis resynchronisez', detail)
        self.assertFalse(resp.data['revision_possible'])

    def _avec_pose(self, refus, nb_panneaux=25):
        """Le calepinage lié sert une pose COMPLÈTE de ``nb_panneaux`` qui rend ``refus``."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import porte_calepinage as porte

        return (mock.patch.object(porte, 'calepinage_lie_au_devis', return_value=SimpleNamespace(pk=7)),
                mock.patch.object(porte, 'pose_du_calepinage',
                                  return_value={'complete': True, 'nb_panneaux': nb_panneaux}),
                mock.patch.object(porte, 'refus_du_couple_sur_la_pose', return_value=refus))

    def test_lot41_la_pose_complete_juge_ses_chaines_reelles(self):
        """Lot 41 (ACAL2095) — « Resynchroniser le devis » : la pose complète du calepinage lié
        juge le couple sur SES chaînes ; d'un autre compte, le contrôle d'avant juge."""
        from apps.ventes.domain.composition import SyncLayoutError, _refuser_couple_panneau_onduleur_impossible

        devis = self._devis(panneaux=12)

        def juger(lie, pose, refus):
            with lie, pose, refus:
                _refuser_couple_panneau_onduleur_impossible(devis, list(devis.lignes.all()), [], 25, 710, None)

        juger(*self._avec_pose([]))  # la pose passe là où le câblage supposé refusait
        with self.assertRaises(SyncLayoutError) as suppose:  # pose d'un autre compte : contrôle d'avant
            juger(*self._avec_pose([], nb_panneaux=12))
        self.assertIn("Le nombre de panneaux n'y change rien", str(suppose.exception))
        self._sans_borne_isc_publiee()
        with self.assertRaises(SyncLayoutError) as relue:  # la pose refuse là où le supposé passait
            juger(*self._avec_pose(['pose relue — la chaîne 2 dépasse la tension admise']))
        self.assertEqual(str(relue.exception), (
            '25 panneaux « Panneau Canadien Solar 710W » sont incompatibles avec « Onduleur hybride Deye 5kW '
            "Monophasé » : pose relue — la chaîne 2 dépasse la tension admise. Corrigez les chaînes à l'étape "
            'Électrique du calepinage, ou remplacez cet onduleur dans le devis, puis resynchronisez — le devis '
            "n'a pas été modifié."))

    def test_le_refus_n_ecrit_absolument_rien(self):
        devis = self._devis(panneaux=12)
        resp = self._post(devis, self._layout_25())
        self.assertEqual(resp.status_code, 409)
        # La transaction est intacte : quantité, layout, empreinte, statut.
        self.assertEqual(
            int(devis.lignes.get(
                designation='Panneau Canadien Solar 710W').quantite), 12)
        self.assertEqual(devis.lignes.count(), 2)
        devis.refresh_from_db()
        self.assertIsNone(devis.roof_layout)
        self.assertFalse(devis.layout_hash)
        self.assertEqual(devis.statut, Devis.Statut.BROUILLON)

    def test_passe_outre_conception_ecrite_resynchro_refusee_trace_due(self):
        """Passe-outre du directeur (vague 2) — devis ACCEPTÉ, en-tête +
        Directeur : le calepinage lié est réécrit, PUIS la resynchronisation
        refuse le couple impossible. La réponse reste le 409 de tous et le
        devis ne bouge pas, mais la conception d'un devis figé A changé :
        UNE ligne au journal, refus ou pas."""
        from apps.calepinage.selectors import calepinage_du_devis
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, auth, lignes_passe_outre, make_directeur)
        devis = self._devis(panneaux=12)
        Devis.objects.filter(pk=devis.pk).update(statut=Devis.Statut.ACCEPTE)
        directeur = auth(make_directeur(self.company, 'dev16_directeur'))
        resp = directeur.post(
            f'/api/django/ventes/devis/{devis.id}/sync-layout/',
            self._layout_25(), format='json',
            **en_tete_jeton(devis.id), **ENTETE_PASSE_OUTRE)
        self.assertEqual(resp.status_code, 409, resp.content)
        self.assertIn('25 panneaux', resp.data['detail'])
        self.assertNotIn('passe_outre', resp.data)
        calepinage = calepinage_du_devis(devis.pk, self.company)
        self.assertIsNotNone(calepinage)
        self.assertEqual(calepinage.roof_layout['result']['panels'], 25)
        self.assertEqual(
            int(devis.lignes.get(
                designation='Panneau Canadien Solar 710W').quantite), 12)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    def test_une_fiche_muette_ne_refuse_rien(self):
        """Règle fondateur 21/08/2026 — on ne bloque JAMAIS sur un chiffre que
        le constructeur n'a pas écrit. Sans borne d'Isc publiée, la resynchro
        passe : la complétude des fiches est le domaine de PVFCH."""
        self._sans_borne_isc_publiee()
        devis = self._devis(panneaux=12)
        resp = self._post(devis, self._layout_25())
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.data['panneaux'], 25)

    def test_le_changement_de_composition_est_annonce(self):
        """La resynchro DIT que la conception 3D a changé le compte."""
        self._sans_borne_isc_publiee()
        devis = self._devis(panneaux=12)
        resp = self._post(devis, self._layout_25())
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertIn('La conception 3D porte le devis de 12 à 25 panneaux.',
                      resp.data['avertissements'])

    def test_sans_changement_de_compte_aucun_avertissement_de_composition(self):
        """Un layout qui ne bouge pas les panneaux n'annonce aucun changement."""
        self._sans_borne_isc_publiee()
        devis = self._devis(panneaux=12)
        resp = self._post(devis, layout(panels=12, kwc=8.52, panelWatt=710))
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertFalse(
            [a for a in resp.data['avertissements']
             if 'La conception 3D porte le devis' in a],
            resp.data['avertissements'])


class EcartsDeLignesSansBaseTest(SimpleTestCase):
    """ACAL1320 (D-ACAL-73) — l'aperçu de resynchronisation compare deux photos de lignes : ajout,
    retrait, changement (avant → après), rien pour une ligne identique. Pure."""

    def test_ajout_retrait_changement(self):
        from apps.ventes.domain.apercu_resynchro import ecarts_de_lignes

        def photo(designation, quantite, prix, produit=1):
            return {'designation': designation, 'variante': '', 'produit': produit, 'quantite': quantite,
                    'prix_unitaire': prix, 'remise': '0.00', 'total_ht': prix}
        avant = {1: photo('Module', '3.00', '3000.00'), 2: photo('Onduleur 8 kW', '1.00', '16000.00', 7),
                 3: photo('Batterie', '1.00', '9000.00', 9), 4: photo('Structure', '1.00', '500.00', 5)}
        apres = {1: photo('Module', '2.00', '2000.00'), 2: photo('Onduleur 5 kW', '1.00', '12000.00', 8),
                 4: photo('Structure', '1.00', '500.00', 5), 5: photo('Câble', '10.00', '100.00', 6)}
        ajouts, retraits, changements = ecarts_de_lignes(avant, apres)
        self.assertEqual([a['designation'] for a in ajouts], ['Câble'])
        self.assertEqual([r['designation'] for r in retraits], ['Batterie'])
        self.assertEqual([(c['designation_avant'], c['designation_apres'], c['quantite_apres'], c['total_ht_apres'])
                          for c in changements],
                         [('Module', 'Module', '2.00', '2000.00'),
                          ('Onduleur 8 kW', 'Onduleur 5 kW', '1.00', '12000.00')])
        self.assertEqual(ecarts_de_lignes(avant, dict(avant)), ([], [], []))

    def test_revue_avertissement_chiffre_a_sa_forme_sans_montant(self):
        """Revue du 26/11 (D-ACAL-106/165) — le seul avertissement de la resynchro qui porte un montant
        de vente (``lignes.avertissement_forfait_verrouille``) a sa phrase sans montant ; tous les
        lecteurs d'aujourd'hui lisent toujours la phrase complète (un ``str``), JSON et copie profonde
        compris (``copy.deepcopy`` passe par ``__reduce_ex__``, le protocole même de pickle)."""
        import copy
        import json

        from apps.ventes.domain.lignes import avertissement_forfait_verrouille
        from apps.ventes.services import avertissements_sans_montant

        complet = avertissement_forfait_verrouille('Pose', 14, '4 200,00')
        self.assertIn('4 200,00 MAD HT', complet)
        self.assertEqual(json.loads(json.dumps([complet])), [str(complet)])
        self.assertEqual(str(copy.deepcopy(complet)), str(complet))
        autre = 'La conception 3D porte le devis de 9 à 14 panneaux.'
        cache = avertissements_sans_montant([complet, autre])
        self.assertEqual(cache[1], autre)
        self.assertNotIn('MAD', cache[0])
        self.assertNotIn('4 200', cache[0])
        self.assertIn('« Pose » : prix saisi à la main', cache[0])
        self.assertEqual(avertissements_sans_montant(None), [])

    def test_texte_au_centime(self):
        from apps.ventes.domain.apercu_resynchro import _texte

        self.assertEqual((_texte(Decimal('2')), _texte(Decimal('1.005')), _texte(None)), ('2.00', '1.01', None))


class KwcVenduDeLaResynchroTest(SimpleTestCase):
    """Lot 69 (critique, point 7) — le kWc que la resynchronisation lit (onduleur proposé, complément de
    kit, câbles) est celui des panneaux VENDUS : jamais un pan « existant », et un toit seul garde
    exactement la lecture d'avant ACAL968 (aucun palier ne bascule par un autre arrondi). Pur."""

    PAN_SUD = {'id': 'z1', 'label': 'Pan sud',
               'geometry': {'count': 12, 'kwc': 6.6, 'azimuthDeg': 180, 'tiltDeg': 30}}

    @staticmethod
    def _lecture_d_avant(document):
        from apps.ventes.domain.geometrie import extract_roof_config

        toiture = extract_roof_config(document) or {}
        return float((document.get('result') or {}).get('kwc') or toiture.get('kwc') or 0.0)

    def test_6_6_kwc_vendus_et_5_5_existants_lisent_6_6(self):
        from apps.ventes.domain.resynchronisation import kwc_vendu_du_layout

        existant = {'id': 'z2', 'label': 'Pan est', 'existant': True,
                    'geometry': {'count': 10, 'kwc': 5.5, 'azimuthDeg': 90, 'tiltDeg': 30}}
        document = {'scenario': 'reseau', 'panelWatt': 550, 'zones': [self.PAN_SUD, existant],
                    'result': {'panels': 22, 'kwc': 12.1}}
        self.assertEqual(kwc_vendu_du_layout(document), 6.6)
        self.assertEqual(self._lecture_d_avant(document), 12.1)  # l'ancienne lecture comptait l'existant

    def test_seuil_d_arrondi_le_toit_seul_garde_12_495(self):
        """21 × 595 W = 12,495 kWc au ``result`` racine : deux pans annoncés 6,25 + 6,25 n'en font pas 12,5."""
        from apps.ventes.domain.resynchronisation import kwc_vendu_du_layout

        pans = [{'id': 'z1', 'label': 'Pan sud',
                 'geometry': {'count': 11, 'kwc': 6.25, 'azimuthDeg': 180, 'tiltDeg': 30}},
                {'id': 'z2', 'label': 'Pan ouest',
                 'geometry': {'count': 10, 'kwc': 6.25, 'azimuthDeg': 270, 'tiltDeg': 30}}]
        document = {'scenario': 'reseau', 'panelWatt': 595, 'zones': pans,
                    'result': {'panels': 21, 'kwc': 12.495}}
        self.assertEqual(kwc_vendu_du_layout(document), 12.495)

    def test_toit_seul_sans_pan_existant_lit_exactement_comme_avant(self):
        from apps.ventes.domain.resynchronisation import kwc_vendu_du_layout

        avec_racine = {'scenario': 'reseau', 'panelWatt': 550, 'zones': [self.PAN_SUD],
                       'result': {'panels': 12, 'kwc': 6.6}}
        sans_racine = {'scenario': 'reseau', 'panelWatt': 550, 'zones': [self.PAN_SUD]}
        for document in (avec_racine, sans_racine, {'scenario': 'reseau', 'result': {'kwc': 4.95}}):
            with self.subTest(document=document):
                self.assertEqual(kwc_vendu_du_layout(document), self._lecture_d_avant(document))
