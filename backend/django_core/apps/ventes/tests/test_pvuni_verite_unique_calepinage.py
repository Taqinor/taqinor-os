"""PVUNI / PVSTR / PVFRESH — UNE SEULE SOURCE DE VÉRITÉ : LES LIGNES DU DEVIS.

Incident fondateur du 18/08/2026, sur la proposition EN LIGNE de
``DEV-202608-0007`` : « la page du devis et le devis PDF ont deux nombres de
panneaux différents, et donc un coût différent aussi ». La charge utile publique
servie ce jour-là porte les trois symptômes reproduits ici :

* ``avec_items`` : Panneau Canadien Solar 710W ×9, **Structures acier ×8**,
  **Socles ×16** — le compte de panneaux était passé de 8 à 9 et la ferrure
  n'avait pas suivi (il en faut 9 et 18) ;
* ``puissance_kwc = 6.48`` servi à côté de ``watt_par_panneau = 710`` :
  6,48 kWc = 9 × **720 W** (la constante du calepinage roofPro), alors que les
  lignes disent 9 × 710 W = **6,39 kWc**. Deux bases de puissance dans un seul
  document — l'annexe technique du même PDF imprimait bien « 9 modules × 710 Wc
  = 6,39 kWc » ;
* la 3D montrait le calepinage joué pour un autre compte que celui des lignes,
  sans que rien ne le dise.

Ce module verrouille les invariants réparés. Chaque test part de la forme RÉELLE
du devis de production, jamais d'un cas d'école.

Run:
    powershell -File scripts/test-backend.ps1 -RestoreDb \
        -Modules "apps.ventes.tests.test_pvuni_verite_unique_calepinage"
"""
import contextlib
from decimal import Decimal
from unittest.mock import patch

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.calepinage.tests import test_acal_ecart_devis as _ecart
from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis
from apps.ventes.quote_engine import (
    build_quote_data, clean_pdf_options, cle_pdf_a_jour, empreinte_donnees_pdf,
)
from apps.ventes.quote_engine import bareme as B
from apps.ventes.services import sync_devis_from_layout

User = get_user_model()

#: Le calepinage roofPro dimensionne sur 720 W par panneau ; le panneau
#: RÉELLEMENT vendu sur ce devis en fait 710. C'est tout l'écart de l'incident.
WATT_CALEPINAGE = 720
WATT_PANNEAU_VENDU = 710
NB_PANNEAUX_LIVE = 9
#: 9 × 720 / 1000 — ce que le calepinage annonçait, et ce que la page servait.
KWC_CALEPINAGE = 6.48
#: 9 × 710 / 1000 — ce que les LIGNES disent, seule vérité admise désormais.
KWC_DES_LIGNES = 6.39
#: ``result.annualKwh`` du calepinage live (base 720 W, donc à recaler).
PROD_CALEPINAGE = 9952


def _company(slug='pvuni-co'):
    from authentication.models import Company
    company, _ = Company.objects.get_or_create(slug=slug,
                                               defaults={'nom': slug})
    return company


def layout_live(panneaux=NB_PANNEAUX_LIVE, kwc=KWC_CALEPINAGE):
    """Le calepinage tel que la proposition live le portait."""
    return {
        'scenario': 'avec_batterie',
        'result': {'panels': panneaux, 'kwc': kwc,
                   'annualKwh': PROD_CALEPINAGE},
        'pans': [{'label': 'Zone 1', 'nb_panneaux': panneaux, 'kwc': kwc,
                  'azimut_deg': 180, 'inclinaison_deg': 22}],
    }


class BaseDevisLive(TestCase):
    """Le devis de production DEV-202608-0007, reconstitué ligne à ligne."""

    def setUp(self):
        self.company = _company()
        self.user = User.objects.create_user(
            username='pvuni-user', password='x', role_legacy='responsable',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Mohammed kasri',
            email='pvuni@example.test')
        self.panneau = Produit.objects.create(
            company=self.company, nom='Panneau Canadien Solar 710W',
            sku='PVUNI-PAN', prix_vente=Decimal('1272.73'),
            prix_achat=Decimal('900'), quantite_stock=500)
        self.onduleur = Produit.objects.create(
            company=self.company, nom='Onduleur hybride Deye 5kW Monophasé',
            sku='PVUNI-ONDH', prix_vente=Decimal('14166.67'),
            prix_achat=Decimal('9000'), quantite_stock=50)
        self.batterie = Produit.objects.create(
            company=self.company, nom='Batterie Deyness 5 kWh',
            sku='PVUNI-BAT', prix_vente=Decimal('14166.67'),
            prix_achat=Decimal('9500'), quantite_stock=50)
        self.structure = Produit.objects.create(
            company=self.company, nom='Structures acier', sku='PVUNI-STR',
            prix_vente=Decimal('416.67'), prix_achat=Decimal('280'),
            quantite_stock=500)
        self.socle = Produit.objects.create(
            company=self.company, nom='Socles', sku='PVUNI-SOC',
            prix_vente=Decimal('67'), prix_achat=Decimal('40'),
            quantite_stock=500)
        self.compteur = 0

    def devis_live(self, *, panneaux=NB_PANNEAUX_LIVE, structures=8, socles=16,
                   layout=None, etude=None, statut=Devis.Statut.BROUILLON):
        """Le devis live : 9 panneaux, mais 8 structures et 16 socles."""
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-PVUNI-{self.compteur}',
            client=self.client_obj, created_by=self.user, statut=statut,
            roof_layout=layout if layout is not None else layout_live(),
            etude_params=etude if etude is not None else {
                'puissance_kwc': KWC_CALEPINAGE,
                'production_annuelle': PROD_CALEPINAGE,
                # ACAL101/102 — la figure vient du calepinage : sa
                # PROVENANCE est marquée (plus d'égalité devinée au rendu).
                'production_source': 'calepinage',
                'scenario': 'Avec batterie',
                'toiture': {'kwc': KWC_CALEPINAGE, 'nb_panneaux': panneaux,
                            'pans': [{'label': 'Zone 1', 'kwc': KWC_CALEPINAGE,
                                      'nb_panneaux': panneaux}]},
            })
        devis.lignes.create(
            produit=self.onduleur,
            designation='Onduleur hybride Deye 5kW Monophasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=0)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Deyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=0)
        devis.lignes.create(
            produit=self.panneau, designation='Panneau Canadien Solar 710W',
            quantite=Decimal(str(panneaux)), prix_unitaire=Decimal('1272.73'),
            ordre=0)
        devis.lignes.create(
            produit=self.structure, designation='Structures acier',
            quantite=Decimal(str(structures)), prix_unitaire=Decimal('416.67'),
            ordre=1)
        devis.lignes.create(
            produit=self.socle, designation='Socles',
            quantite=Decimal(str(socles)), prix_unitaire=Decimal('67'),
            ordre=2)
        return devis


class TestPuissanceServieVientDesLignes(BaseDevisLive):
    """PVUNI — le calepinage ne dicte plus la puissance quand les lignes parlent."""

    def test_kwc_servi_derive_des_lignes_pas_de_la_constante_720(self):
        devis = self.devis_live()
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertEqual(data['nb_panneaux'], NB_PANNEAUX_LIVE)
        self.assertEqual(data['watt_par_panneau'], WATT_PANNEAU_VENDU)
        # LE symptôme de l'incident : 6,48 servi pour 9 × 710 W.
        self.assertNotEqual(data['puissance_kwc'], KWC_CALEPINAGE)
        self.assertEqual(data['puissance_kwc'], KWC_DES_LIGNES)

    def test_le_document_ne_porte_plus_deux_bases_de_puissance(self):
        """L'invariant, écrit comme le client le lit : kWc == n × W.

        C'est la formulation qui échouait sur le devis live (6 480 W annoncés
        pour 9 × 710 = 6 390 W posés) et qui tiendrait encore si quelqu'un
        réintroduisait une source de puissance concurrente, quelle qu'elle soit.
        """
        devis = self.devis_live()
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        watts_annonces = round(data['puissance_kwc'] * 1000)
        watts_des_lignes = data['nb_panneaux'] * data['watt_par_panneau']
        self.assertEqual(watts_annonces, watts_des_lignes)
        # Et la base 720 W du calepinage n'a laissé aucune trace.
        self.assertNotEqual(
            watts_annonces, NB_PANNEAUX_LIVE * WATT_CALEPINAGE)

    def test_production_du_calepinage_est_recalee_sur_les_lignes(self):
        """AMOT15 (D-ACAL-6) — la production VUE PAR LE CLIENT est celle du
        moteur devis : celle du calepinage (même recalée) n'est plus imprimée.
        Témoin : le MÊME devis sans calepinage ni production d'étude."""
        devis = self.devis_live()
        data = build_quote_data(devis, {'pdf_mode': 'full'})
        temoin = build_quote_data(
            self.devis_live(layout={}, etude={'scenario': 'Avec batterie'}),
            {'pdf_mode': 'full'})

        recalee = int(round(PROD_CALEPINAGE * KWC_DES_LIGNES / KWC_CALEPINAGE))
        self.assertEqual(data['prod_kwh'], temoin['prod_kwh'])
        self.assertEqual(data['etude']['production_annuelle'],
                         temoin['prod_kwh'])
        self.assertNotEqual(data['prod_kwh'], PROD_CALEPINAGE)
        if temoin['prod_kwh'] != recalee:
            self.assertNotEqual(data['prod_kwh'], recalee)

    def test_le_kwc_de_l_etude_servie_suit_la_meme_verite(self):
        """``etude.puissance_kwc`` est servi tel quel au client : même règle."""
        devis = self.devis_live()
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertEqual(data['etude']['puissance_kwc'], KWC_DES_LIGNES)
        self.assertEqual(data['etude']['toiture']['kwc'], KWC_DES_LIGNES)
        # Le devis lui-même n'est jamais muté par un simple rendu (règle #4).
        devis.refresh_from_db()
        self.assertEqual(devis.etude_params['puissance_kwc'], KWC_CALEPINAGE)

    def test_sans_ligne_de_panneau_le_calepinage_reste_le_repli(self):
        """Rien à lire côté lignes → la géométrie 3D garde son autorité."""
        devis = self.devis_live(panneaux=0)
        devis.lignes.filter(designation='Panneau Canadien Solar 710W').delete()
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertEqual(data['puissance_kwc'], KWC_CALEPINAGE)

    def test_devis_sans_calepinage_inchange(self):
        """Aucun layout → sortie strictement historique (dérivée des lignes)."""
        devis = self.devis_live(layout={}, etude={})
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertEqual(data['puissance_kwc'], KWC_DES_LIGNES)
        self.assertFalse(data['layout_stale'])


class TestFerrureSuitLeCompteDePanneaux(BaseDevisLive):
    """PVSTR — 1 structure et 2 socles par panneau, comme la composition."""

    def test_structures_et_socles_rattrapent_le_nouveau_compte(self):
        # Le devis live EXACT : 9 panneaux déjà posés, 8 structures, 16 socles.
        devis = self.devis_live(panneaux=8, structures=8, socles=16,
                                layout=layout_live(panneaux=8, kwc=5.76))
        resultat = sync_devis_from_layout(devis, layout_live(), self.user)

        self.assertFalse(resultat['inchange'])
        self.assertEqual(resultat['panneaux'], NB_PANNEAUX_LIVE)
        self.assertEqual(
            int(devis.lignes.get(designation='Structures acier').quantite),
            NB_PANNEAUX_LIVE)
        self.assertEqual(
            int(devis.lignes.get(designation='Socles').quantite),
            NB_PANNEAUX_LIVE * 2)

    def test_un_calepinage_qui_ne_touche_pas_les_panneaux_ne_touche_rien(self):
        """Aucun mouvement de panneau → la ferrure ne bouge pas non plus."""
        devis = self.devis_live(panneaux=NB_PANNEAUX_LIVE, structures=8,
                                socles=16, layout=layout_live(panneaux=8))
        # Même compte de panneaux que les lignes : seule la géométrie change.
        sync_devis_from_layout(devis, layout_live(), self.user)

        self.assertEqual(
            int(devis.lignes.get(designation='Structures acier').quantite), 8)
        self.assertEqual(
            int(devis.lignes.get(designation='Socles').quantite), 16)

    def test_aucune_ligne_de_ferrure_n_est_inventee(self):
        """Un devis sans structure n'en gagne pas une par CE chemin.

        La complétion du kit (PVHEAL) reste seule habilitée à en ajouter une —
        et elle le fait au bon compte. Ici on vérifie seulement que la
        resynchronisation ne fabrique rien.
        """
        devis = self.devis_live(panneaux=8, layout=layout_live(panneaux=8))
        devis.lignes.filter(designation='Socles').delete()
        # Socle non tarifé : ni la resynchro ni la complétion du kit n'ont le
        # droit de le quoter (garde catalogue ``_has_price``).
        self.socle.prix_vente = Decimal('0')
        self.socle.save(update_fields=['prix_vente'])

        sync_devis_from_layout(devis, layout_live(), self.user)
        self.assertFalse(devis.lignes.filter(designation='Socles').exists())


class TestDrapeauCalepinagePerime(BaseDevisLive):
    """PVUNI — la 3D et les lignes divergent : on le dit, on ne le cache pas."""

    def test_layout_stale_bascule_quand_les_lignes_divergent(self):
        # Calepinage joué pour 9 panneaux, lignes ramenées à 8 à la main.
        devis = self.devis_live(panneaux=8)
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertTrue(data['layout_stale'])
        self.assertEqual(data['layout_nb_panneaux'], NB_PANNEAUX_LIVE)
        self.assertEqual(data['nb_panneaux'], 8)

    def test_devis_coherent_ne_leve_aucun_drapeau(self):
        devis = self.devis_live(panneaux=NB_PANNEAUX_LIVE)
        data = build_quote_data(devis, {'pdf_mode': 'full'})

        self.assertFalse(data['layout_stale'])

    def test_le_drapeau_est_servi_au_lien_public(self):
        from apps.ventes.models import ShareLink

        devis = self.devis_live(panneaux=8, statut=Devis.Statut.ENVOYE)
        link = ShareLink.objects.create(company=self.company, devis=devis)
        resp = self.client.get(
            f'/api/django/ventes/proposal/{link.token}/')

        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertTrue(resp.data['layout_stale'])
        self.assertEqual(resp.data['layout_nb_panneaux'], NB_PANNEAUX_LIVE)


class TestDrapeauCalepinageDeuxOptions(BaseDevisLive):
    """LAYSTALE (27/08/2026) — UN DOCUMENT À DEUX OPTIONS A DEUX COMPTES VALIDES.

    Depuis L-2OPT, les deux options d'un devis peuvent porter des nombres de
    panneaux différents (22 sans / 26 avec) et le scalaire ``nb_panneaux``
    porte alors celui de l'option AVEC. Le drapeau de péremption comparait le
    calepinage à ce SEUL scalaire : un calepinage joué sur l'option « sans »
    était déclaré périmé alors qu'il décrit fidèlement une des deux options
    imprimées — un avertissement faux, montré au client.
    """

    NB_SANS, NB_AVEC = 22, 26

    def _devis_deux_options(self, panneaux_layout, pdf_options=None):
        """Devis 22/26 (ligne panneau dédoublée par variante) + calepinage.

        Même mécanique que ``test_quote_engine_deux_optimiseurs`` : le champ
        modèle ``LigneDevis.variante`` est lu par l'unique point de lecture du
        moteur, remplacé ici — aucune dépendance à une migration.
        """
        self.compteur += 1
        reference = f'DEV-LAYSTALE-{self.compteur}'
        reseau = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 10kW Triphasé',
            sku=f'{reference}-ONDR', prix_vente=Decimal('16666.67'),
            prix_achat=Decimal('11000'), quantite_stock=50)
        devis = Devis.objects.create(
            company=self.company, reference=reference, client=self.client_obj,
            created_by=self.user, statut=Devis.Statut.BROUILLON,
            roof_layout=layout_live(panneaux=panneaux_layout),
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        variantes = {}
        for nb, variante in ((self.NB_SANS, 'sans'), (self.NB_AVEC, 'avec')):
            # ACAL46 — ``comptes_panneaux_valides`` (règle partagée du
            # drapeau de péremption) lit le CHAMP ``LigneDevis.variante`` :
            # la ligne le porte, en plus du point de lecture du moteur patché.
            ligne = devis.lignes.create(
                produit=self.panneau,
                designation='Panneau Canadien Solar 710W',
                quantite=Decimal(str(nb)), prix_unitaire=Decimal('1272.73'),
                ordre=0, variante=variante)
            variantes[ligne.pk] = variante
        devis.lignes.create(
            produit=reseau,
            designation='Onduleur réseau Huawei 10kW Triphasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('16666.67'), ordre=1)
        devis.lignes.create(
            produit=self.onduleur,
            designation='Onduleur hybride Deye 5kW Monophasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=2)
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Deyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=3)
        with patch('apps.ventes.quote_engine.builder._variante_de_ligne',
                   side_effect=lambda li: variantes.get(li.pk, '')):
            return build_quote_data(devis, pdf_options or {'pdf_mode': 'full'})

    def test_la_fixture_rend_bien_deux_options_divergentes(self):
        """Sans cette garantie, les cas ci-dessous ne prouveraient rien."""
        data = self._devis_deux_options(self.NB_SANS)

        self.assertTrue(data['deux_options'])
        self.assertTrue(data['panneaux_divergents'])
        self.assertEqual(data['nb_panneaux_sans'], self.NB_SANS)
        self.assertEqual(data['nb_panneaux_avec'], self.NB_AVEC)
        # Le scalaire legacy porte l'option AVEC : c'est LUI que l'ancienne
        # comparaison opposait au calepinage des 22.
        self.assertEqual(data['nb_panneaux'], self.NB_AVEC)

    def test_un_calepinage_cale_sur_l_option_sans_n_est_pas_perime(self):
        data = self._devis_deux_options(self.NB_SANS)

        self.assertEqual(data['layout_nb_panneaux'], self.NB_SANS)
        self.assertFalse(data['layout_stale'])

    def test_un_calepinage_cale_sur_l_option_avec_n_est_pas_perime(self):
        data = self._devis_deux_options(self.NB_AVEC)

        self.assertEqual(data['layout_nb_panneaux'], self.NB_AVEC)
        self.assertFalse(data['layout_stale'])

    def test_un_calepinage_cale_sur_aucune_des_deux_reste_perime(self):
        """La tolérance ne couvre QUE les deux comptes réellement imprimés."""
        data = self._devis_deux_options(24)

        self.assertEqual(data['layout_nb_panneaux'], 24)
        self.assertTrue(data['layout_stale'])

    def test_un_document_retreci_a_une_option_retrouve_un_seul_compte(self):
        """Rétréci à l'option « sans » (variante du lien public), le document
        n'imprime plus que 22 panneaux : le calepinage des 26 y est périmé."""
        data = self._devis_deux_options(
            self.NB_AVEC, {'pdf_mode': 'full', 'variante_option': 'sans'})

        self.assertFalse(data['deux_options'])
        self.assertEqual(data['nb_panneaux'], self.NB_SANS)
        self.assertTrue(data['layout_stale'])


class TestPdfStockeJamaisPerime(BaseDevisLive):
    """PVFRESH — servir le fichier stocké, oui ; servir un fichier périmé, non."""

    def _meta_a_jour(self, devis, options=None):
        options = clean_pdf_options(options)
        return {'empreinte': empreinte_donnees_pdf(
            build_quote_data(devis, options)), 'options': options}

    def test_donnees_inchangees_le_fichier_stocke_est_reutilise(self):
        devis = self.devis_live()
        devis.fichier_pdf = 'devis/1/DEV-PVUNI.pdf'
        devis.pdf_render_meta = self._meta_a_jour(devis)
        devis.save(update_fields=['fichier_pdf', 'pdf_render_meta'])

        with patch('apps.ventes.quote_engine.builder'
                   '.generate_premium_devis_pdf') as rendu:
            cle = cle_pdf_a_jour(devis)

        rendu.assert_not_called()
        self.assertEqual(cle, 'devis/1/DEV-PVUNI.pdf')

    def test_une_ligne_editee_force_le_re_rendu(self):
        """LE scénario de l'incident : « Générer PDF », on corrige, on télécharge."""
        devis = self.devis_live()
        devis.fichier_pdf = 'devis/1/DEV-PVUNI.pdf'
        devis.pdf_render_meta = self._meta_a_jour(devis)
        devis.save(update_fields=['fichier_pdf', 'pdf_render_meta'])

        ligne = devis.lignes.get(designation='Panneau Canadien Solar 710W')
        ligne.quantite = Decimal('10')
        ligne.save(update_fields=['quantite'])
        devis.refresh_from_db()

        with patch('apps.ventes.quote_engine.builder'
                   '.generate_premium_devis_pdf',
                   return_value='devis/1/frais.pdf') as rendu:
            cle = cle_pdf_a_jour(devis)

        rendu.assert_called_once()
        self.assertEqual(cle, 'devis/1/frais.pdf')

    def test_fichier_sans_empreinte_est_re_rendu(self):
        """Devis antérieurs à PVFRESH : on ne sert jamais à l'aveugle."""
        devis = self.devis_live()
        devis.fichier_pdf = 'devis/1/ancien.pdf'
        devis.save(update_fields=['fichier_pdf'])

        with patch('apps.ventes.quote_engine.builder'
                   '.generate_premium_devis_pdf',
                   return_value='devis/1/frais.pdf') as rendu:
            cle = cle_pdf_a_jour(devis)

        rendu.assert_called_once()
        self.assertEqual(cle, 'devis/1/frais.pdf')

    def test_le_format_du_dernier_rendu_est_respecte(self):
        """Un devis rendu en UNE page ne se re-rend pas en trois."""
        devis = self.devis_live()
        options = clean_pdf_options({'pdf_mode': 'onepage'})
        devis.fichier_pdf = 'devis/1/DEV-PVUNI.pdf'
        devis.pdf_render_meta = {'empreinte': 'perimee', 'options': options}
        devis.save(update_fields=['fichier_pdf', 'pdf_render_meta'])

        with patch('apps.ventes.quote_engine.builder'
                   '.generate_premium_devis_pdf',
                   return_value='devis/1/frais.pdf') as rendu:
            cle_pdf_a_jour(devis)

        self.assertEqual(rendu.call_args[0][1]['pdf_mode'], 'onepage')


class TestQjr63SouverainetéDuKwc(BaseDevisLive):
    """QJR63 — QUATRE écrivains du kWc, UN propriétaire.

    ``etude_params['puissance_kwc']`` était écrit par le calepinage (à la
    création ET à la resynchro, même quand la règle de plafond de variante
    faisait atterrir le devis sur un AUTRE compte), par l'auto-devis (depuis la
    taille DEMANDÉE) et re-dérivé au rendu par PVUNI (depuis les LIGNES, qui
    gagnait). Le kWc STOCKÉ pouvait donc décrire une installation NON VENDUE —
    et ``Devis.save`` le figeait ensuite pour toujours dans ``prix_par_kwc``.
    """

    def test_le_proprietaire_derive_des_LIGNES_par_defaut(self):
        from apps.ventes.services import puissance_kwc_du_devis

        devis = self.devis_live()
        self.assertAlmostEqual(puissance_kwc_du_devis(devis),
                               KWC_DES_LIGNES, places=2)

    def _devis_deux_options_kwc(self, mode, regles=None):
        """CE2E1 — boulangerie : 36 panneaux « sans » (25,56 kWc), 84 « avec »
        (59,64 kWc), lignes variantées comme le devis automatique C&I."""
        self.compteur += 1
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-CE2E1-{self.compteur}',
            client=self.client_obj, created_by=self.user,
            statut=Devis.Statut.BROUILLON, mode_installation=mode,
            etude_params={'scenario': 'Les deux (Sans + Avec)'})
        if regles is not None:
            Devis.objects.filter(pk=devis.pk).update(regles_calcul=regles)
            devis.refresh_from_db()
        for nb, variante in ((36, 'sans'), (84, 'avec')):
            devis.lignes.create(
                produit=self.panneau, designation='Panneau Canadien Solar 710W',
                quantite=Decimal(str(nb)), prix_unitaire=Decimal('1272.73'),
                ordre=0, variante=variante)
        # L'offre réseau porte son onduleur RÉSEAU (Huawei, comme la
        # boulangerie) : sans lui l'option « sans » n'est pas servable
        # (``familles_servables``) et le devis n'a pas deux options.
        reseau = Produit.objects.create(
            company=self.company, nom='Onduleur réseau Huawei 20kW Triphasé',
            sku=f'DEV-CE2E1-{self.compteur}-ONDR',
            prix_vente=Decimal('16666.67'), prix_achat=Decimal('11000'),
            quantite_stock=50)
        devis.lignes.create(
            produit=reseau, designation='Onduleur réseau Huawei 20kW Triphasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('16666.67'), ordre=1,
            variante='sans')
        devis.lignes.create(
            produit=self.onduleur, designation='Onduleur hybride Deye 5kW Monophasé',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=1,
            variante='avec')
        devis.lignes.create(
            produit=self.batterie, designation='Batterie Deyness 5 kWh',
            quantite=Decimal('1'), prix_unitaire=Decimal('14166.67'), ordre=2,
            variante='avec')
        return devis

    def test_ci_deux_options_kwc_de_l_option_du_total(self):
        """CE2E1 — C&I à deux options : le kWc est celui de l'offre réseau qui
        porte le total (25,56), plus celui de l'option « avec » (59,64) ;
        le résidentiel et un devis envoyé avant le 27/10 (niveau 2) gardent
        l'option « avec »."""
        from apps.ventes.domain.regles_calcul import REGLES_CORRIGEES
        from apps.ventes.services import puissance_kwc_du_devis

        devis = self._devis_deux_options_kwc('commercial')
        self.assertAlmostEqual(puissance_kwc_du_devis(devis), 25.56, places=2)
        relu = Devis.objects.get(pk=devis.pk)
        self.assertAlmostEqual(puissance_kwc_du_devis(relu), 25.56, places=2)
        self.assertAlmostEqual(puissance_kwc_du_devis(
            self._devis_deux_options_kwc('residentiel')), 59.64, places=2)
        self.assertAlmostEqual(puissance_kwc_du_devis(self._devis_deux_options_kwc(
            'commercial', regles=REGLES_CORRIGEES)), 59.64, places=2)

    def test_le_registre_de_surcharges_passe_devant(self):
        """Décision fondateur D12 : ``taille.kwc`` posé fait autorité."""
        from apps.ventes.domain.overrides import ecrire_colonne, poser
        from apps.ventes.services import puissance_kwc_du_devis

        devis = self.devis_live()
        ecrire_colonne(devis, poser(devis, 'taille.kwc', 7.1))
        self.assertAlmostEqual(puissance_kwc_du_devis(devis), 7.1, places=2)

    def test_le_registre_par_compte_de_panneaux_utilise_le_watt_LU(self):
        from apps.ventes.domain.overrides import ecrire_colonne, poser
        from apps.ventes.services import puissance_kwc_du_devis

        devis = self.devis_live()
        ecrire_colonne(devis, poser(devis, 'taille.nb_panneaux', 12))
        self.assertAlmostEqual(
            puissance_kwc_du_devis(devis),
            round(12 * WATT_PANNEAU_VENDU / 1000, 2), places=2)

    def test_le_rendu_et_la_donnee_rangee_disent_le_MEME_kwc(self):
        """Les quatre chemins convergent : le PDF lit ce que le devis range."""
        from apps.ventes.services import poser_puissance_kwc

        devis = self.devis_live()
        poser_puissance_kwc(devis)
        devis.refresh_from_db()
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        self.assertAlmostEqual(devis.etude_params['puissance_kwc'],
                               KWC_DES_LIGNES, places=2)
        self.assertAlmostEqual(data['puissance_kwc'], KWC_DES_LIGNES,
                               places=2)

    def test_le_rendu_honore_lui_aussi_le_registre(self):
        from apps.ventes.domain.overrides import ecrire_colonne, poser

        devis = self.devis_live()
        ecrire_colonne(devis, poser(devis, 'taille.kwc', 7.1))
        data = build_quote_data(devis, {'pdf_mode': 'onepage'})
        self.assertAlmostEqual(data['puissance_kwc'], 7.1, places=2)

    def test_la_resynchro_ne_range_plus_le_kwc_du_calepinage(self):
        """Le cas nommé : le calepinage annonce 6,48 kWc (720 W), les lignes
        vendent 6,39 (710 W). Le kWc STOCKÉ suit les lignes."""
        devis = self.devis_live()
        sync_devis_from_layout(devis, layout_live(), self.user)
        devis.refresh_from_db()
        self.assertAlmostEqual(devis.etude_params['puissance_kwc'],
                               KWC_DES_LIGNES, places=2)
        self.assertNotAlmostEqual(devis.etude_params['puissance_kwc'],
                                  KWC_CALEPINAGE, places=2)

    def test_sans_panneau_lisible_la_cle_est_retiree(self):
        """Règle Z2 : mieux vaut une absence qu'un kWc d'une autre
        installation."""
        from apps.ventes.services import poser_puissance_kwc

        devis = self.devis_live()
        devis.lignes.filter(designation__icontains='Panneau').delete()
        devis = Devis.objects.get(pk=devis.pk)
        poser_puissance_kwc(devis)
        devis.refresh_from_db()
        self.assertNotIn('puissance_kwc', devis.etude_params or {})


class BilanSansBatterieUniqueTest(SimpleTestCase):
    """D-ACAL-324 — dossier SANS batterie : la simulation heure par heure du calepinage fait foi.
    Taux, énergie, surplus, soutirage, économies et factures bougent ensemble (barème réel)."""

    JOURS = (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    PRODS = (350.0,) * 4 + (900.0,) * 6 + (350.0,) * 2
    DIRECTS = (150.0,) * 4 + (220.0,) * 6 + (150.0,) * 2
    CONSO = 400.0
    PATCH_SERVI = 'apps.ventes.selectors_calepinage.bilan_sans_batterie_du_calepinage'
    INTERDIT = AssertionError('un devis sorti du brouillon ne relit jamais le calepinage')

    @classmethod
    def _cas(cls):
        """``(bloc des douze journées moyennes, bilan servi par le calepinage)``."""
        from apps.ventes.etude_horaire import _bloc_vide, _cumuler, _finaliser
        mois, par_mois = [], []
        annuel, saisons = _bloc_vide(), {'ete': _bloc_vide(), 'hiver': _bloc_vide()}
        for i, (j, prod, direct) in enumerate(zip(cls.JOURS, cls.PRODS, cls.DIRECTS)):
            par_mois.append({'mois': i + 1, 'consommation_kwh': cls.CONSO, 'production_kwh': prod,
                             'autoconsomme_kwh': direct, 'import_reseau_kwh': cls.CONSO - direct,
                             'export_reseau_kwh': prod - direct})
            auto = direct * 1.1  # la journée moyenne en compte plus
            f = B.economie_deux_factures_mad(cls.CONSO, cls.CONSO - auto, jours=j)
            cumul = dict(_bloc_vide(), production_kwh=prod, consommation_kwh=cls.CONSO, autoconsomme_sans_kwh=auto,
                         autoconsomme_avec_kwh=auto, surplus_sans_kwh=prod - auto, import_sans_kwh=cls.CONSO - auto,
                         economie_sans_mad=f['economie_mad'], economie_avec_mad=f['economie_mad'],
                         facture_avant_mad=f['facture_avant_mad'], facture_apres_sans_mad=f['facture_apres_mad'],
                         facture_apres_avec_mad=f['facture_apres_mad'])
            saison = 'ete' if 4 <= i <= 9 else 'hiver'
            _cumuler(annuel, cumul)
            _cumuler(saisons[saison], cumul)
            mois.append(dict(_finaliser(cumul), mois=i + 1, saison=saison, jours=j))
        bloc = {'batterie_kwh_utile': None, 'mois': mois, 'annuel': _finaliser(annuel),
                'saisons': {s: _finaliser(c) for s, c in saisons.items()}}
        servi = {'perime': False, 'par_mois': par_mois,
                 'energie': {'production_kwh': sum(cls.PRODS), 'consommation_kwh': cls.CONSO * 12,
                             'autoconsomme_kwh': sum(cls.DIRECTS)}}
        return bloc, servi

    @staticmethod
    def _devis(statut, bloc, **params):
        from types import SimpleNamespace
        return SimpleNamespace(pk=7, statut=statut, mode_installation='residentiel', company=None,
                               etude_params=dict(etude_horaire=bloc, **params))

    def _tarifs(self):
        from unittest import mock
        return mock.patch('apps.ventes.horaire.bilan_sans_batterie._tarifs', return_value=(None, None))

    def _verifier_aligne(self, aligne, bloc):
        """Taux, énergie, économies et factures sont ceux de la simulation, tous ensemble."""
        annuel, avant = aligne['annuel'], bloc['annuel']
        directs = sum(self.DIRECTS)
        self.assertAlmostEqual(annuel['autoconsomme_sans_kwh'], directs, delta=0.1)
        self.assertAlmostEqual(annuel['surplus_sans_kwh'], sum(self.PRODS) - directs, delta=0.1)
        self.assertAlmostEqual(annuel['import_sans_kwh'], self.CONSO * 12 - directs, delta=0.1)
        self.assertAlmostEqual(annuel['taux_autoconso_sans'], directs / sum(self.PRODS), places=3)
        self.assertAlmostEqual(annuel['couverture_sans'], directs / (self.CONSO * 12), places=3)
        eco = [B.economie_deux_factures_mad(self.CONSO, self.CONSO - d, jours=j)
               for d, j in zip(self.DIRECTS, self.JOURS)]
        self.assertAlmostEqual(annuel['economie_sans_mad'], sum(e['economie_mad'] for e in eco), delta=0.12)
        self.assertAlmostEqual(annuel['facture_apres_sans_mad'], sum(e['facture_apres_mad'] for e in eco), delta=0.12)
        self.assertLess(annuel['economie_sans_mad'], avant['economie_sans_mad'])
        self.assertEqual(annuel['production_kwh'], avant['production_kwh'])
        for cle in ('autoconsomme_%s_kwh', 'economie_%s_mad', 'taux_autoconso_%s', 'couverture_%s'):
            self.assertEqual(annuel[cle % 'avec'], annuel[cle % 'sans'])  # sans batterie : le miroir suit
        for cle in ('autoconsomme_sans_kwh', 'economie_sans_mad'):
            self.assertAlmostEqual(sum(m[cle] for m in aligne['mois']), annuel[cle], delta=0.1)
            self.assertAlmostEqual(sum(s[cle] for s in aligne['saisons'].values()), annuel[cle], delta=0.1)

    def test_brouillon_et_conception_lisent_la_simulation_taux_et_argent_ensemble(self):
        """Mutant : n'aligner que les taux ⇒ énergie ou économies de la journée moyenne, échec."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        intact = repr(bloc)
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            brouillon = self._devis('brouillon', bloc)
            self.assertFalse(S.bilan_sans_a_jour(brouillon, bloc))  # jamais lu : à refaire
            aligne = S.bilan_sans_unique(brouillon, bloc)
            self._verifier_aligne(aligne, bloc)
            self.assertEqual(repr(bloc), intact)
            brouillon.etude_params = {'etude_horaire': aligne}
            self.assertTrue(S.bilan_sans_a_jour(brouillon, aligne))
            self.assertIsNone(S.refus_sans_a_regler(brouillon))
        # La conception du lead : devis en mémoire, bilan posé par le moteur, aucun devis lu.
        memoire = SimpleNamespace(pk=None, mode_installation='residentiel', company=None, etude_params={},
                                  **{S.ATTRIBUT_BILAN: servi})
        with mock.patch(self.PATCH_SERVI, side_effect=AssertionError('aucun devis')), self._tarifs():
            self._verifier_aligne(S.bilan_sans_unique(memoire, bloc), bloc)

    def test_sans_simulation_a_jour_la_journee_moyenne_reste_et_c_est_dit(self):
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.coherence.registre import REGISTRE, charger_regles
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)), self._tarifs():
            refuse = S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)
        self.assertEqual((refuse['annuel'], refuse['mois']), (bloc['annuel'], bloc['mois']))
        self.assertIn('périmée', refuse[S.CLE_REFUS_SANS]['motif'])
        charger_regles()
        regle = REGISTRE['CAL_BATTERIE_NON_LUE']
        ligne, = regle.check(regle, self._devis('brouillon', refuse), None)
        self.assertIn('douze journées moyennes', ligne.message)
        self.assertEqual(regle.check(regle, self._devis('envoye', refuse), None), [])
        # La fiche du lead le dit aussi ; une étude alignée ne suppose plus rien.
        lead = SimpleNamespace(marche='residentiel', pose_a_produire={}, etude_params={'etude_horaire': refuse})
        supposition, = S.supposition_journee_moyenne(lead)
        self.assertIn('périmée', supposition['message'])
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            lead.etude_params = {'etude_horaire': S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)}
        self.assertEqual(S.supposition_journee_moyenne(lead), [])
        # Aucun bilan servi : rien à lire, le bloc est rendu tel quel.
        with mock.patch(self.PATCH_SERVI, return_value=None), self._tarifs():
            self.assertIs(S.bilan_sans_unique(self._devis('brouillon', bloc), bloc), bloc)
        # Autre production, autre consommation, mois impossible : refusés avec leur motif.
        for attendu, total in (
                ('production', dict(servi, energie=dict(servi['energie'], production_kwh=sum(self.PRODS) * 1.05))),
                ('consommation du mois 1', dict(servi, par_mois=[
                    dict(servi['par_mois'][0], consommation_kwh=480.0), *servi['par_mois'][1:]])),
                ('physiquement impossible', dict(servi, par_mois=[
                    dict(servi['par_mois'][0], autoconsomme_kwh=390.0), *servi['par_mois'][1:]]))):
            with self.subTest(motif=attendu):
                bilan, motif = S.bilan_sans_depuis_servi(total, mois_devis=bloc['mois'])
                self.assertIsNone(bilan)
                self.assertIn(attendu, motif)

    def test_devis_envoye_ou_accepte_aucun_chiffre_ne_bouge(self):
        """Hors brouillon, le calepinage n'est JAMAIS relu : sans bilan rangé, le bloc est rendu à
        l'identique ; avec, c'est le bilan rangé à l'envoi. Mutant : lire le calepinage vivant ⇒ échec."""
        from unittest import mock

        from apps.ventes.domain.etudes import CLES_DERIVEES_NON_COPIEES
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            brouillon = self._devis('brouillon', bloc)
            brouillon.etude_params = {'etude_horaire': S.bilan_sans_unique(brouillon, bloc)}
            range_ = S.bilan_sans_a_ranger_a_l_envoi(brouillon)
        self.assertEqual(range_['par_mois'], brouillon.etude_params['etude_horaire'][S.CLE_BLOC_SANS]['par_mois'])
        with mock.patch(self.PATCH_SERVI, return_value=dict(servi, perime=True)):
            self.assertIsNone(S.bilan_sans_a_ranger_a_l_envoi(brouillon))  # le calepinage a bougé : rien rangé
        intact = repr(bloc)
        with mock.patch(self.PATCH_SERVI, side_effect=self.INTERDIT) as lu, self._tarifs():
            for statut in ('envoye', 'accepte'):
                with self.subTest(statut=statut):
                    devis = self._devis(statut, bloc)
                    self.assertTrue(S.bilan_sans_a_jour(devis, bloc))
                    self.assertIs(S.bilan_sans_unique(devis, bloc), bloc)
                    self.assertEqual(repr(bloc), intact)
                    fige = self._devis(statut, bloc, **{S.CLE_SANS_ENVOI: range_})
                    self._verifier_aligne(S.bilan_sans_unique(fige, bloc), bloc)
            lu.assert_not_called()
        self.assertIn(S.CLE_SANS_ENVOI, CLES_DERIVEES_NON_COPIEES)

    def test_hors_champ_rien_ne_change(self):
        from unittest import mock

        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, _ = self._cas()
        with mock.patch(self.PATCH_SERVI, side_effect=self.INTERDIT) as lu, self._tarifs():
            avec = dict(bloc, batterie_kwh_utile=4.6)  # D-ACAL-416 : un brouillon à batterie est DANS le champ
            self.assertIs(S.bilan_sans_unique(self._devis('envoye', avec), avec), avec)
            pro = self._devis('brouillon', bloc)
            pro.mode_installation = 'commercial'
            self.assertIs(S.bilan_sans_unique(pro, bloc), bloc)
            lu.assert_not_called()

    def test_conception_relue_une_seule_fois_apres_une_simulation(self):
        """La relance suit la simulation quand l'étude ne l'a pas lue, jamais une seconde fois."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import receivers as R
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        with mock.patch(self.PATCH_SERVI, return_value=servi), self._tarifs():
            aligne = S.bilan_sans_unique(self._devis('brouillon', bloc), bloc)

        def a_suivre(etude, lu=servi, marche='residentiel'):
            with mock.patch('apps.ventes.selectors_calepinage.bilan_de_la_pose', return_value=lu):
                return R._bilan_a_suivre(SimpleNamespace(marche=marche, blocs={'etude_horaire': etude}), None, 5)
        self.assertTrue(a_suivre(bloc))
        self.assertFalse(a_suivre(aligne))
        self.assertFalse(a_suivre(bloc, lu=None))
        self.assertFalse(a_suivre(bloc, lu=dict(servi, perime=True)))
        self.assertFalse(a_suivre(bloc, marche='commercial'))
        self.assertFalse(a_suivre(dict(bloc, batterie_kwh_utile=4.6), lu=None))  # aucune batterie simulée

    def test_l93f22_la_conception_du_lead_lit_la_batterie_simulee_comme_le_devis(self):
        """L93F-22 — le devis disait 8 167 MAD/an (batterie simulée au calepinage), la carte du lead, Résultats et
        la tuile de l'éditeur 7 935 : la conception, un devis en mémoire, ne lisait jamais cette simulation."""
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.conception import receivers as R
        from apps.ventes.horaire import batterie_servie as BS
        from apps.ventes.tests import test_etude_horaire as T

        bloc, servi, _ = T.BatterieCalculUniqueTest()._cas('hiver_court')
        lecture = 'apps.ventes.selectors_calepinage.bilan_batterie_du_calepinage'
        memoire = SimpleNamespace(pk=None, mode_installation='residentiel', company=None, etude_params={},
                                  **{BS.ATTRIBUT_BILAN: servi})
        with mock.patch.object(BS, '_tarifs', return_value=(None, None)):
            with mock.patch(lecture, return_value=servi):
                devis = BS.batterie_unique(self._devis('brouillon', bloc), bloc)
            with mock.patch(lecture, side_effect=AssertionError('aucun devis')):
                conception = BS.batterie_unique(memoire, bloc)
        self.assertNotEqual(devis['annuel']['economie_avec_mad'], bloc['annuel']['economie_avec_mad'])
        self.assertEqual(conception, devis)
        # Le moteur pose les deux bilans de la pose sur son devis en mémoire, chacun au sien.
        from apps.ventes.conception import moteur as M
        from apps.ventes.horaire import bilan_sans_batterie as S
        resultat = SimpleNamespace(pose_a_produire=(5, {}), absents={}, productible_pose=None,
                                   deux_options=False)
        en_memoire, a_deux = SimpleNamespace(pk=None), SimpleNamespace(pk=None)
        with mock.patch.object(M, '_materiel_des_lignes', return_value={}), \
                mock.patch('apps.ventes.conception.porte_calepinage.productible_de_la_pose', return_value={}), \
                mock.patch('apps.ventes.selectors_calepinage.bilan_de_la_pose',
                           side_effect=lambda pk, company, *, batterie: 'avec' if batterie else 'sans'):
            M._base_de_la_pose(resultat, en_memoire, None)
            resultat.deux_options = True  # D-ACAL-416 : à deux options aussi, « sans » lit sa simulation
            M._base_de_la_pose(resultat, a_deux, None)
        self.assertEqual((getattr(a_deux, BS.ATTRIBUT_BILAN), getattr(a_deux, S.ATTRIBUT_BILAN)), ('avec', 'sans'))
        self.assertEqual((getattr(en_memoire, BS.ATTRIBUT_BILAN), getattr(en_memoire, S.ATTRIBUT_BILAN)),
                         ('avec', 'sans'))
        # Une simulation avec batterie rangée après la conception la fait relire une fois, jamais deux.
        with mock.patch('apps.ventes.selectors_calepinage.bilan_de_la_pose',
                        side_effect=lambda *a, batterie: servi if batterie else None) as lu:
            for etude, attendu in ((bloc, True), (conception, False)):
                suivie = SimpleNamespace(marche='residentiel', blocs={'etude_horaire': etude})
                self.assertIs(R._bilan_a_suivre(suivie, None, 5), attendu)
            # D-ACAL-416 : la conception à batterie suit aussi la simulation de sa colonne « sans ».
            self.assertEqual([appel.kwargs for appel in lu.call_args_list[-2:]],
                             [{'batterie': True}, {'batterie': False}])

    def test_commande_liste_les_brouillons_sans_batterie_sans_rien_ecrire(self):
        """Lue sous ``lecture_de_liste`` (aucune relance en file) ; mutant : retirer le bloc ⇒ échec."""
        from io import StringIO
        from types import SimpleNamespace
        from unittest import mock

        from django.core.management import call_command

        from apps.calepinage.services import devis_retenu
        from apps.ventes.horaire import bilan_sans_batterie as S
        bloc, servi = self._cas()
        intact, en_liste, sortie = repr(bloc), [], StringIO()
        devis = self._devis('brouillon', bloc)
        devis.reference, devis.company_id = 'DEV-TEST-3', 4
        devis.save = mock.Mock(side_effect=AssertionError('la commande n’écrit rien'))
        jamais = SimpleNamespace(**dict(vars(devis), pk=8, reference='DEV-TEST-4'))

        def lire(devis_id, company):
            en_liste.append(devis_retenu._EN_LISTE.get())
            return servi if devis_id == 7 else None
        with mock.patch(self.PATCH_SERVI, side_effect=lire), self._tarifs(), \
                mock.patch('apps.ventes.management.commands.lister_devis_batterie_unique.devis_a_lister',
                           return_value=[devis, jamais]):
            attendu = S.comparaison_sans_du_devis(devis)
            en_liste.clear()
            call_command('lister_devis_batterie_unique', stdout=sortie)
        texte = sortie.getvalue()
        self.assertEqual(en_liste, [True, True])
        self.assertLess(attendu['ecart_mad'], 0)
        self.assertIn(f"société 4 · DEV-TEST-3 sans batterie : autoconso {attendu['autoconso_avant'] * 100:.1f} % → "
                      f"{attendu['autoconso_apres'] * 100:.1f} %", texte)
        self.assertIn(f"économies {attendu['economie_avant_mad']:.0f} MAD/an → "
                      f"{attendu['economie_apres_mad']:.0f} MAD/an", texte)
        self.assertNotIn('DEV-TEST-4', texte)  # aucune simulation : rien ne change
        self.assertIn('1 brouillons sans batterie avec une simulation listés', texte)
        self.assertEqual(repr(bloc), intact)
        devis.save.assert_not_called()


class CommandesDeListeNeMettentRienEnFileTest(BaseDevisLive):
    """ACAL2149 — les deux commandes « lecture seule », jouées sur de VRAIS devis liés ou non à une pose."""

    def test_pose_perimee_par_la_consommation_du_lead_aucune_relance(self):
        """La pose dont la simulation a lu une AUTRE conception du lead : la lecture normale remet la relance
        en file (R28-1), la commande non — ni file, ni marqueur, ni écriture en base."""
        from io import StringIO

        from django.apps import apps as registre
        from django.core.cache import cache
        from django.core.management import call_command
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.calepinage.tests.test_acal_ecart_devis import LAYOUT, _simulation
        from apps.parametres.models_tariff import TariffSettings

        TariffSettings.get(company=self.company)
        lead = registre.get_model('crm', 'Lead').objects.create(
            company=self.company, nom='Lecture seule', ville='Casablanca', facture_hiver=Decimal('1800'),
            gps_lat=Decimal('33.57'), gps_lng=Decimal('-7.59'))
        devis = self.devis_live(etude={'puissance_kwc': KWC_DES_LIGNES,
                                       'etude_horaire': {'batterie_kwh_utile': 5.0, 'annuel': {}}})
        Devis.objects.filter(pk=devis.pk).update(lead=lead, mode_installation='residentiel')
        pose = registre.get_model('calepinage', 'Calepinage').objects.create(
            company=self.company, lead_id=lead.pk, devis=devis, titre='ACAL2149', roof_layout=LAYOUT)
        from apps.calepinage.selectors import resultat_servi
        pose.resultat = _simulation(resultat_servi(pose)['hash_entree'])
        pose.save()
        from apps.calepinage.services.etapes.autoconsommation import MOTIF_CONSO_DE_LA_CONCEPTION_CHANGEE
        perimee = MOTIF_CONSO_DE_LA_CONCEPTION_CHANGEE.format(simulee=1, courante=2)
        cache.clear()
        self.addCleanup(cache.clear)
        sans_pose = self.devis_live(etude=dict(devis.etude_params))
        sortie = StringIO()

        def jouer(commande, **options):
            with CaptureQueriesContext(connection) as requetes:
                call_command(commande, stdout=sortie, stderr=StringIO(), **options)
            self.assertEqual([q['sql'] for q in requetes.captured_queries
                              if q['sql'].split(None, 1)[0].upper() in ('INSERT', 'UPDATE', 'DELETE')], [])
        with patch('apps.calepinage.services.simulation.conso_changee', return_value=perimee), \
                patch('celery.app.task.Task.apply_async') as tache, \
                patch('celery.app.base.Celery.send_task') as envoi, \
                patch('apps.ventes.conception.receivers.mettre_en_file', return_value='lancee') as file_:
            jouer('lister_devis_batterie_unique', company=self.company.pk)
            for statut in ('brouillon', 'envoye', 'accepte'):
                Devis.objects.filter(pk=devis.pk).update(statut=statut)
                jouer('lister_devis_deux_productions', company_id=self.company.pk)
            for espion in (file_, tache, envoi):
                espion.assert_not_called()
            resultat_servi(pose)  # témoin : la lecture d'un écran, elle, remet la relance en file
            file_.assert_called_once()
        self.assertIn(devis.reference, sortie.getvalue())
        self.assertIn(sans_pose.reference, sortie.getvalue())

    def test_l93j2_les_tailles_ne_publient_la_simulation_qu_une_fois(self):
        """L93J-2 — l'écran des tailles relisait trois fois le résultat du même calepinage (l'ombrage de l'étude,
        la batterie simulée, l'ombrage des tailles) : jusqu'à 41 s sur un serveur chargé."""
        from django.apps import apps as registre
        from rest_framework.test import APIClient

        from apps.calepinage.selectors import resultat_servi
        from apps.calepinage.services import electrique
        from apps.calepinage.tests.test_acal_ecart_devis import LAYOUT, _simulation
        from apps.ventes.quote_engine import builder

        devis = self.devis_live(etude={'puissance_kwc': KWC_DES_LIGNES})
        Devis.objects.filter(pk=devis.pk).update(mode_installation='residentiel')
        pose = registre.get_model('calepinage', 'Calepinage').objects.create(
            company=self.company, client=self.client_obj, devis=devis, titre='L93J-2', roof_layout=LAYOUT)
        pose.resultat = _simulation(resultat_servi(pose)['hash_entree'])
        pose.save()
        api, lectures = APIClient(), []
        api.force_authenticate(self.user)

        def relire(devis, *args, **kwargs):
            """Les lectures du rendu et des tailles, chacune sur sa propre ligne de la base."""
            lectures.extend(resultat_servi(type(pose).objects.get(pk=pose.pk)) for _ in range(3))

        with patch.object(builder, 'build_quote_data', side_effect=relire), \
                patch('apps.ventes.offres_tailles.deriver', return_value=None), \
                patch.object(electrique, 'conception_du_calepinage',
                             wraps=electrique.conception_du_calepinage) as publie:
            reponse = api.get(f'/api/django/ventes/devis/{devis.pk}/offres-tailles/')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        self.assertEqual([lu['simule'] for lu in lectures], [True] * 3)
        self.assertEqual(lectures[1:], lectures[:1] * 2)
        self.assertEqual(publie.call_count, 1)


class ApercuDeuxTaillesTest(_ecart.BaseApiCalepinage):
    """ACAL2148 — le devis à deux options de tailles différentes (8 panneaux sans batterie, 5 avec), tel que l'éditeur
    de devis le demande à ``conception/apercu/``."""

    _deux_options_8_et_5 = _ecart.EcartDevisTest._deux_options_8_et_5

    def setUp(self):
        from apps.calepinage.services import pose_pour_moteur
        from apps.calepinage.tests._m0_en_attente import pvgis_injoignable

        super().setUp()
        manquants = pose_pour_moteur._manquants
        for bouchon in (pvgis_injoignable(),
                        patch('apps.calepinage.services.electrique.resoudre_materiel', return_value=_ecart.MATERIEL),
                        patch.object(pose_pour_moteur, '_manquants',  # la pose complète : la taille vendue s'en écarte
                                     side_effect=lambda *a, **k: (*manquants(*a, **k)[:2], []))):
            bouchon.__enter__()
            self.addCleanup(bouchon.__exit__, None, None, None)
        self.devis, self.lire = self._deux_options_8_et_5()
        produits = {p.sku[-1]: p.pk for p in Produit.objects.filter(sku__startswith='L93F18-')}
        calepinage = django_apps.get_model('calepinage', 'Calepinage').objects.get(devis=self.devis)
        self.sans = {'nb_panneaux': 8, 'panneau_produit_id': produits['0'], 'onduleur_produit_id': produits['1']}
        self.avec = {'nb_panneaux': 5, 'panneau_produit_id': produits['0'], 'onduleur_produit_id': produits['2'],
                     'batterie_produit_id': produits['3']}
        self.corps = {'lead': self.devis.lead_id, 'devis': self.devis.pk, 'entrees': {},
                      'calepinage': calepinage.pk}

    def _apercu(self, **plus):
        reponse = self.api.post('/api/django/ventes/conception/apercu/', dict(self.corps, **plus), format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        return reponse.json()

    @staticmethod
    def _economie(apercu, option):
        return round(apercu['valeurs'][option]['economies_annuelles']['valeur'])

    def test_l93k1_deux_tailles_une_reponse_lectures_bornees_et_la_colonne_sans_reste(self):
        """L93K-1 — l'éditeur demandait « 8 sans » puis « 5 + batterie » en deux requêtes et n'affichait aucun chiffre
        quand la seconde était coupée. Une réponse porte les deux colonnes, la pose du calepinage lue une fois pour
        les deux et les réglages des gammes une fois (60 requêtes sur 141 avant) ; la colonne batterie en échec
        laisse la colonne « sans » servie."""
        from django.db import connection, reset_queries
        from django.test.utils import CaptureQueriesContext

        from apps.calepinage.services import electrique
        from apps.ventes.conception import service

        seules = {'sans': self._apercu(imposes=self.sans, deux_options=True),
                  'avec': self._apercu(imposes=self.avec, deux_options=True)}
        reset_queries()  # chaque requête HTTP vide le journal : le compte part de zéro
        with patch.object(electrique, 'conception_du_calepinage',
                          wraps=electrique.conception_du_calepinage) as publiee, \
                CaptureQueriesContext(connection) as requetes:
            lue = self._apercu(imposes=self.sans, imposes_avec=self.avec)
        gammes = [q for q in requetes.captured_queries if 'ventes_parametresgammes' in q['sql']]
        nombre = len(requetes.captured_queries)
        self.assertEqual((self._economie(lue, 'sans'), self._economie(lue['colonne_avec'], 'avec')),
                         (self._economie(seules['sans'], 'sans'), self._economie(seules['avec'], 'avec')))
        self.assertEqual(self._economie(lue['colonne_avec'], 'avec'), self.lire.editeur()['tuile'])
        # La pose une fois, puis son résultat sous ses trois lectures (câblage, productible, bilan), pour les DEUX
        # colonnes : 7 avec les deux requêtes de l'éditeur.
        self.assertEqual(publiee.call_count, 4)
        self.assertLessEqual(len(gammes), 4)  # une fois par calcul : 60 et 52 avant
        self.assertLess(nombre, 150)  # 124 mesurées ; 329 avant, pour les deux requêtes de l'éditeur
        calcul = service.apercu_conception

        def batterie_en_echec(*args, **options):
            if options['imposes'] == self.avec:
                raise RuntimeError('calcul de la colonne batterie interrompu')
            return calcul(*args, **options)
        with patch.object(service, 'apercu_conception', side_effect=batterie_en_echec), self.assertLogs(service.logger):
            coupee = self._apercu(imposes=self.sans, imposes_avec=self.avec)
        self.assertEqual(self._economie(coupee, 'sans'), self._economie(seules['sans'], 'sans'))
        self.assertEqual(coupee['colonne_avec'], {'etat': 'echec', 'code': 'colonne_avec_indisponible',
                                                  'detail': service.MESSAGE_COLONNE_INDISPONIBLE})

    def _document(self):
        """L'économie « sans batterie » du PDF, étude recalculée (ce que fait chaque enregistrement du brouillon)."""
        from apps.ventes.domain.etudes import rafraichir_etudes_du_devis

        rafraichir_etudes_du_devis(Devis.objects.get(pk=self.devis.pk), force=True)
        return build_quote_data(Devis.objects.get(pk=self.devis.pk), {})['eco_s_ann']

    def _carte_tailles(self):
        """L96F-5 — l'économie « sans batterie » de la carte « Devis officiel » de l'écran des tailles."""
        reponse = self.api.get('/api/django/ventes/devis/%d/offres-tailles/' % self.devis.pk)
        self.assertEqual(reponse.status_code, 200, reponse.content[:300])
        officiel = next(o for o in reponse.json()['offres_tailles']['offres'] if o['est_le_devis'])
        return round(officiel['sans']['economie_annuelle_mad'])

    def _carte_du_lead(self):
        from apps.ventes.conception.service import relancer

        relancer(self.devis.lead, company=self.company, declencheur={'origine': 'manuel', 'champs': []},
                 calepinage_id=self.corps['calepinage'], forcer=True)
        return self._economie(self.api.get('/api/django/ventes/conception/%s/' % self.devis.lead_id).json(), 'sans')

    def _simulation_sans_batterie(self, facteur=1.05, batterie=None):
        """Le bilan heure par heure du calepinage sans batterie : ``facteur`` d'autoconsommation de plus que les douze
        journées types du devis. Rend les bouchons des deux lectures. ``batterie`` : le bilan de la batterie
        simulée au même calepinage (L96F-2), servi à côté."""
        mois = [{'mois': m['mois'], 'consommation_kwh': m['consommation_kwh'], 'production_kwh': m['production_kwh'],
                 'autoconsomme_kwh': m['autoconsomme_sans_kwh'] * facteur,
                 'export_reseau_kwh': m['production_kwh'] - m['autoconsomme_sans_kwh'] * facteur,
                 'import_reseau_kwh': m['consommation_kwh'] - m['autoconsomme_sans_kwh'] * facteur}
                for m in self.journees['mois']]
        servi = {'perime': False, 'par_mois': mois, 'energie': {cle: sum(m[cle] for m in mois) for cle in (
            'production_kwh', 'consommation_kwh', 'autoconsomme_kwh')}}
        simulee = batterie
        return (patch('apps.ventes.selectors_calepinage.bilan_de_la_pose',
                      side_effect=lambda *a, batterie=False: simulee if batterie else servi),
                patch('apps.ventes.selectors_calepinage.bilan_sans_batterie_du_calepinage', return_value=servi),
                patch('apps.ventes.selectors_calepinage.bilan_batterie_du_calepinage', return_value=simulee))

    def test_l96f2_la_colonne_sans_batterie_garde_son_chiffre_quand_une_batterie_est_simulee(self):
        """L96F-2 (D-ACAL-416) — brouillon à deux options : une batterie simulée au calepinage ne change pas la
        colonne « sans batterie » (5 814 MAD/an avant, 5 538 au PDF et 5 550 à la tuile et au lead après). Le même
        chiffre au PDF, à la carte du lead et à l'aperçu, batterie simulée ou non."""
        self._document()
        self.journees = Devis.objects.get(pk=self.devis.pk).etude_params['etude_horaire_sans']
        lus = {}
        for nom, simulee in (('sans batterie simulée', None), ('batterie simulée', {
                'perime': False, 'capacite_utile_kwh': 4.6, 'energie_restituee_kwh': 900.0, 'strategie': 'autoconso',
                'energie': {'production_kwh': 1.0, 'consommation_kwh': 1.0, 'autoconsomme_kwh': 1.0}})):
            with contextlib.ExitStack() as pile:
                for bouchon in self._simulation_sans_batterie(batterie=simulee):
                    pile.enter_context(bouchon)
                lus.update({nom + ' : PDF': self._document(), nom + ' : carte du lead': self._carte_du_lead(),
                            nom + ' : carte « Tailles »': self._carte_tailles(),
                            nom + ' : aperçu': self._economie(
                                self._apercu(imposes=self.sans, imposes_avec=self.avec), 'sans')})
        self.assertEqual(lus, dict.fromkeys(lus, lus['sans batterie simulée : PDF']))

    def test_l96f5_la_carte_tailles_d_un_brouillon_range_avant_la_regle_relit_son_etude(self):
        """L96F-5 — la carte « Tailles » lisait l'étude RANGÉE (5 538) à côté de la tuile calculée en direct (5 814).
        À la lecture, l'étude périmée d'un BROUILLON est rafraîchie ; un devis envoyé garde la sienne."""
        journees = self._document()  # l'étude rangée avant la simulation : douze journées types
        self.journees = Devis.objects.get(pk=self.devis.pk).etude_params['etude_horaire_sans']
        lecture_pose, lecture_devis, _batterie = self._simulation_sans_batterie()
        with lecture_pose, lecture_devis:
            range_avant = Devis.objects.get(pk=self.devis.pk).etude_params
            Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
            self.assertEqual(self._carte_tailles(), journees)
            self.assertEqual(Devis.objects.get(pk=self.devis.pk).etude_params, range_avant)
            Devis.objects.filter(pk=self.devis.pk).update(statut='brouillon')
            carte = self._carte_tailles()
            self.assertGreater(carte, journees)
            self.assertEqual(carte, self._economie(self._apercu(imposes=self.sans, imposes_avec=self.avec), 'sans'))

    def test_d_acal_416_brouillon_un_seul_calcul_sans_batterie_a_l_apercu_au_pdf_et_sur_la_carte_du_lead(self):
        """D-ACAL-416 (L93K-4) — la colonne « sans batterie » d'un brouillon à deux options lit la simulation heure par
        heure du calepinage, comme un devis sans batterie : l'aperçu de l'éditeur, le PDF et la carte du lead disent
        le même chiffre (5 550 d'un côté, 5 814 de l'autre avant). À deux tailles comme à une seule."""
        journees = self._document()
        self.journees = Devis.objects.get(pk=self.devis.pk).etude_params['etude_horaire_sans']
        lecture_pose, lecture_devis, _batterie = self._simulation_sans_batterie()
        with lecture_pose, lecture_devis:
            lus = {'PDF': self._document(), 'carte du lead': self._carte_du_lead(),
                   'aperçu': self._economie(self._apercu(imposes=self.sans, deux_options=True), 'sans'),
                   'aperçu à deux colonnes': self._economie(
                       self._apercu(imposes=self.sans, imposes_avec=self.avec), 'sans')}
            self.assertEqual(lus, dict.fromkeys(lus, lus['PDF']))
            self.assertGreater(lus['PDF'], journees)
            # Les deux options à la MÊME taille : la colonne « sans » est portée par le bloc de l'étude avec batterie.
            self.devis.lignes.filter(variante='avec', produit__sku='L93F18-0').update(quantite=8)
            meme_taille = {'PDF': self._document(), 'aperçu à deux colonnes': self._economie(
                self._apercu(imposes=self.sans, imposes_avec=dict(self.avec, nb_panneaux=8)), 'sans')}
            self.assertEqual(meme_taille, dict.fromkeys(meme_taille, lus['PDF']))
            etude = Devis.objects.get(pk=self.devis.pk).etude_params
            self.assertTrue(etude['etude_horaire']['batterie_kwh_utile'])
            self.assertIn('bilan_servi_sans', etude['etude_horaire'])

    def test_d_acal_416_un_devis_envoye_garde_sa_colonne_sans_batterie(self):
        """D-ACAL-416 — « envoyés et signés gardent leurs chiffres » : parti avec ses douze journées types, le devis
        les garde quand la simulation existe ; parti sur la simulation, il garde celle de l'envoi quand le calepinage
        en range une autre."""
        from apps.ventes.domain.envoi import geler_document_engage

        def envoyer(statut):
            geler_document_engage(Devis.objects.get(pk=self.devis.pk), self.user, statut=statut)

        journees = self._document()
        self.journees = Devis.objects.get(pk=self.devis.pk).etude_params['etude_horaire_sans']
        for statut in (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE):
            envoyer(statut)
            parti = self._document()
            lecture_pose, lecture_devis, _batterie = self._simulation_sans_batterie()
            with lecture_pose, lecture_devis:
                self.assertEqual(self._document(), parti, statut)
        Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.BROUILLON)
        lecture_pose, lecture_devis, _batterie = self._simulation_sans_batterie()
        with lecture_pose, lecture_devis:
            simulee = self._document()
            envoyer(Devis.Statut.ENVOYE)
        self.assertGreater(simulee, journees)
        lecture_pose, lecture_devis, _batterie = self._simulation_sans_batterie(1.02)
        with lecture_pose, lecture_devis:
            self.assertEqual(self._document(), simulee)
