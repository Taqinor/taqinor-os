# -*- coding: utf-8 -*-
"""QJR605 — les cartes Éco / Recommandé / Max, l'échelle de paliers batterie
et le balayage de tailles composent via UN constructeur de pipeline.

Constat : ``offres_tailles._Contexte.composer``, l'échelle de
``dimensionnement_devis`` et ``dimensionnement.balayer_tailles`` appelaient
``composition_residentielle`` en direct — sans la gamme du devis, sans la
phase, sans les paires MPPT, sans le hors-réseau : sur un triphasé à gamme
épinglée, ou sur un site isolé, les tailles montrées étaient chiffrées avec un
autre kit que celui du devis.

Run :
    python manage.py test apps.ventes.tests.test_composer_sonde_parite -v 2
"""
import ast
import contextlib
import datetime
import json
import random
from collections import Counter
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, tag
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client, Lead
from apps.stock.models import Produit
from apps.ventes import offres_tailles as ot
from apps.ventes.domain import etape_composer, pipeline, plan_taille, regles_calcul
from apps.ventes.domain.lignes import supprimer_ligne
from apps.ventes.models import Devis, ParametresGammes
from apps.ventes.quote_engine.builder import build_quote_data

CATALOGUE = (
    ('Panneau Canadien Solar 710W', '1450'),
    ('Onduleur réseau Huawei 5kW Monophasé', '14000'),
    ('Onduleur réseau Huawei 5kW Triphasé', '15000'),
    ('Onduleur réseau Deye 5kW Triphasé', '15500'),
    ('Onduleur hybride Deye 5kW Monophasé', '17000'),
    ('Onduleur hybride Deye 5kW Triphasé', '18000'),
    ('Deye Off-Grid 6kW', '16000'),
    ('Batterie Dyness 5 kWh', '16000'),
    ('Structures acier', '500'),
    ('Socles', '80'),
    ('Transport', '1000'),
)


def _empreinte(lignes):
    return [(li.designation, int(li.quantite),
             Decimal(str(li.prix_unitaire)).quantize(Decimal('0.01')))
            for li in lignes]


class _Base(TestCase):
    RACCORDEMENT = 'triphase'

    def setUp(self):
        from authentication.models import Company
        self.company = Company.objects.create(
            slug='qjr605-%s' % self.RACCORDEMENT, nom='qjr605')
        ParametresGammes.objects.update_or_create(
            company=self.company,
            defaults={
                'deux_gammes': True,
                'nom_essentielle': ParametresGammes.SLOT_ESSENTIELLE,
                'nom_premium': ParametresGammes.SLOT_PREMIUM,
                'marques': {ParametresGammes.SLOT_PREMIUM: {
                    'onduleur_reseau': 'Deye'}},
            })
        self.produits = {}
        for nom, prix in CATALOGUE:
            self.produits[nom] = Produit.objects.create(
                company=self.company, nom=nom, prix_vente=Decimal(prix),
                prix_achat=Decimal('1'), quantite_stock=100)
        client = Client.objects.create(company=self.company, nom='QJR605')
        self.lead = Lead.objects.create(
            company=self.company, nom='QJR605', ville='Casablanca',
            raccordement=self.RACCORDEMENT)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-QJR605-%s' % self.RACCORDEMENT,
            statut='brouillon', client=client, lead=self.lead,
            taux_tva=Decimal('20'), mode_installation='residentiel',
            etude_params={'gamme': {'nom': ParametresGammes.SLOT_PREMIUM}})
        panneau = self.produits['Panneau Canadien Solar 710W']
        self.devis.lignes.create(
            produit=panneau, designation=panneau.nom, quantite=Decimal('8'),
            prix_unitaire=panneau.prix_vente, remise=Decimal('0'), ordre=0)

    def _contexte(self):
        from apps.ventes.services import catalogue_de_la_societe
        return ot._Contexte(self.devis, {}, 710.0,
                            catalogue_de_la_societe(self.company), {}, [])


class TriphaseGammeEpinglee(_Base):
    RACCORDEMENT = 'triphase'

    def test_carte_compose_comme_le_pipeline(self):
        lignes = self._contexte().composer(8, avec_batterie=False)
        self.assertIsNotNone(lignes)
        attendu = etape_composer.composer(etape_composer.IntentionComposition(
            company=self.company, kwc=8 * 0.71, nb_panneaux=8,
            panel_watt=710, scenario=etape_composer.COMPOSITION_SANS,
            phase='triphase', gamme_nom_devis=ParametresGammes.SLOT_PREMIUM,
            taux_tva=Decimal('20'), ville='Casablanca'))
        self.assertEqual(_empreinte(lignes), _empreinte(attendu))
        designations = [li.designation for li in lignes]
        self.assertIn('Onduleur réseau Deye 5kW Triphasé', designations)

    def test_contexte_sonde_lit_le_devis(self):
        contexte = etape_composer.contexte_sonde_du_devis(self.devis)
        self.assertEqual(contexte.phase, 'triphase')
        self.assertEqual(contexte.gamme_nom_devis,
                         ParametresGammes.SLOT_PREMIUM)
        self.assertFalse(contexte.hors_reseau)
        self.assertEqual(contexte.taux_tva, Decimal('20'))


class SiteIsole(_Base):
    RACCORDEMENT = 'aucun'

    def test_aucun_onduleur_reseau_ni_hybride(self):
        contexte = etape_composer.contexte_sonde_du_devis(self.devis)
        self.assertTrue(contexte.hors_reseau)
        for avec in (False, True):
            lignes = etape_composer.composer_sonde(contexte, 8, avec_batterie=avec)
            noms = ' '.join(li.designation for li in lignes).lower()
            self.assertNotIn('réseau', noms)
            self.assertNotIn('hybride', noms)
            self.assertIn('off-grid', noms)
        lignes = self._contexte().composer(8, avec_batterie=True)
        noms = ' '.join(li.designation for li in lignes).lower()
        self.assertNotIn('hybride', noms)
        self.assertIn('off-grid', noms)


class SiteIsoleTableauDeTailles(_Base):
    """ERR-QJR605 — le balayage de tailles (``recommander_taille``) reçoit le
    hors-réseau du devis / de la fiche, comme les cartes et l'échelle."""

    RACCORDEMENT = 'aucun'

    def setUp(self):
        super().setUp()
        from apps.ventes import dimensionnement
        self.appels = []
        vrai = dimensionnement.recommander_taille

        def _espion(**kwargs):
            self.appels.append(kwargs)
            return {'tableau': [], 'recommandation': None, 'motivation': ''}

        dimensionnement.recommander_taille = _espion
        self.addCleanup(setattr, dimensionnement, 'recommander_taille', vrai)
        self.lead.facture_hiver = Decimal('900')
        self.lead.save()

    def test_entrees_portent_le_hors_reseau(self):
        from apps.ventes.domain.entrees import (
            entrees_depuis_devis, entrees_depuis_lead)
        self.assertTrue(entrees_depuis_devis(self.devis).hors_reseau)
        self.assertTrue(
            entrees_depuis_lead(self.lead, self.company).hors_reseau)

    def test_les_appelants_transmettent_hors_reseau(self):
        from apps.ventes.domain.etudes import rafraichir_dimensionnement_devis
        from apps.ventes.domain.taille import (
            _panneaux_dimensionnement_horaire)
        from apps.ventes.profils_comparatifs import _dimensionnement_variante
        rafraichir_dimensionnement_devis(self.devis, force=True)
        _dimensionnement_variante(self.devis, 'presence')
        _panneaux_dimensionnement_horaire(
            lead=self.lead, company=self.company, phase=None)
        self.assertEqual(len(self.appels), 3, self.appels)
        for appel in self.appels:
            self.assertTrue(appel.get('hors_reseau'), appel)

    def test_empreinte_distingue_le_site_isole(self):
        from apps.ventes.domain.entrees import (
            EntreesMoteur, empreinte_entrees)
        raccorde = EntreesMoteur(conso_kwh_mensuelles=[100.0] * 12)
        isole = EntreesMoteur(
            conso_kwh_mensuelles=[100.0] * 12, hors_reseau=True)
        self.assertNotEqual(empreinte_entrees(raccorde),
                            empreinte_entrees(isole))


class AucunAppelDirect(TestCase):
    """Les trois modules ne composent plus en direct : ils passent par
    ``pipeline.composer_sonde``."""

    # RSIZ (27/10/2026) — ``balayer_tailles`` (le site qui appelle
    # ``composer_sonde``) vit désormais dans ``dimensionnement_balayage.py``.
    MODULES = ('offres_tailles.py', 'domain/dimensionnement_devis.py',
               'dimensionnement_balayage.py')

    def test_garde_ast(self):
        racine = Path(__file__).resolve().parent.parent
        for relatif in self.MODULES:
            arbre = ast.parse((racine / relatif).read_text(encoding='utf-8'))
            appels = [
                n for n in ast.walk(arbre)
                if isinstance(n, ast.Call)
                and getattr(n.func, 'id', getattr(n.func, 'attr', None))
                == 'composition_residentielle']
            self.assertEqual(appels, [], relatif)
            self.assertIn('composer_sonde',
                          (racine / relatif).read_text(encoding='utf-8'),
                          relatif)


# ── PRIX-CARTE (24/12/2026) — la carte d'offre EST le devis qu'elle promet ───
CATALOGUE_PRIX = (
    ('Panneau Canadien Solar 710W', '1166.67'),
    ('Onduleur réseau Huawei 5kW Monophasé', '9000'),
    ('Onduleur réseau Huawei 8kW Monophasé', '12500'),
    ('Onduleur réseau Huawei 10kW Monophasé', '15000'),
    ('Onduleur réseau Huawei 12kW Monophasé', '17000'),
    ('Onduleur hybride Deye 5kW Monophasé', '14000'),
    ('Onduleur hybride Deye 8kW Monophasé', '19000'),
    ('Onduleur hybride Deye 10kW Monophasé', '23333.33'),
    ('Onduleur hybride Deye 12kW Monophasé', '26000'),
    ('Batterie Dyness 5 kWh', '12500'),
    ('Batterie Dyness 10 kWh', '23000'),
    ('Structures acier', '375'),
    ('Socles', '66.67'),
    ('Smart Meter Huawei', '1500'),
    ('Clé Wifi Huawei', '500'),
    ('Câble DC 6 mm² (mètre)', '12.50'),
    ('Câble de terre (mètre)', '10'),
    ('Tableau de protection AC/DC', '2000'),
    ('Accessoires', '1500'),
    ('Transport', '833.33'),
    ('Installation', '4000'),
)
SCENARIOS = {'sans': 'Sans batterie', 'avec': 'Avec batterie', 'les_deux': 'Les deux (Sans + Avec)'}


@contextlib.contextmanager
def _sans_etude_horaire():
    """Les prix seuls : l'étude horaire (lente, sans effet sur un prix) est bouchonnée."""
    with mock.patch('apps.ventes.etude_horaire.calculer_etude_horaire', return_value={'annuel': {}}), \
            mock.patch('apps.ventes.etude_horaire.balayer_stockage_horaire', return_value={}), \
            mock.patch('apps.ventes.services.rafraichir_etudes_du_devis'):
        yield


class _BasePrixCarte(TestCase):
    @classmethod
    def setUpTestData(cls):
        from authentication.models import Company
        cls.company = Company.objects.create(slug='prix-carte', nom='prix-carte')
        for nom, prix in CATALOGUE_PRIX:
            Produit.objects.create(company=cls.company, nom=nom, prix_vente=Decimal(prix),
                                   prix_achat=Decimal('1'), quantite_stock=100)
        cls.client_ = Client.objects.create(company=cls.company, nom='Dossier fictif')

    def dossier(self, nb, scenario='sans', ville='Casablanca', **champs):
        lead = Lead.objects.create(
            company=self.company, nom='Dossier fictif', ville=ville, facture_hiver=1800,
            ete_differente=False, raccordement='monophase')
        devis = Devis.objects.create(
            company=self.company, reference='PRIX-%s' % lead.pk, client=self.client_, lead=lead,
            taux_tva=Decimal('20'), mode_installation='residentiel',
            etude_params={'scenario': SCENARIOS[scenario]}, **{'statut': 'brouillon', **champs})
        pipeline.ecrire_lignes(devis, etape_composer.composer(etape_composer.IntentionComposition(
            company=self.company, kwc=nb * 0.71, nb_panneaux=nb, panel_watt=710, scenario=scenario,
            phase='monophase', taux_tva=Decimal('20'), ville=ville)), company=self.company)
        return self.relire(devis)

    def poser_tailles(self, devis, eco, maxi):
        """Le tableau de dimensionnement déjà posé : c'est lui qui fait naître Éco et Max."""
        Devis.objects.filter(pk=devis.pk).update(etude_params={
            **(devis.etude_params or {}), 'dimensionnement': {'tableau': [{
                'panneaux': n, 'kwc': round(n * 0.71, 2), 'composable': True, 'verdicts_bloquants_sans': [],
                'payback_sans_annees': payback, 'couverture_sans': 0.5}
                for n, payback in ((eco, 4.0), (maxi, 7.0))]}})
        return self.relire(devis)

    @staticmethod
    def relire(devis):
        return Devis.objects.get(pk=devis.pk)

    def bloc(self, devis):
        with _sans_etude_horaire():
            return ot.deriver(devis, build_quote_data(devis)) or {'offres': []}

    def prix_des_cartes(self, devis):
        return {offre['cle']: {v: offre[v].get('prix_ttc') for v in ('sans', 'avec') if v in offre}
                for offre in self.bloc(devis)['offres']}

    def totaux(self, devis):
        data = build_quote_data(self.relire(devis))
        return {v: data['totaux_%s' % v]['ttc'] for v in data['variantes_servables']}

    def regler(self, devis, nb, **config):
        ot.enregistrer_config(devis, 'recommande', {'nb_panneaux': nb, **config})
        return self.relire(devis)

    def appliquer(self, devis):
        with _sans_etude_horaire():
            return ot.appliquer_au_devis(self.relire(devis), 'recommande')

    def carte_puis_devis(self, devis, nb, **config):
        """``(prix de la carte réglée, total du devis après application)``."""
        devis = self.regler(devis, nb, **config)
        carte = self.prix_des_cartes(devis)['recommande']
        self.appliquer(devis)
        return carte, self.totaux(devis)

    def ligne(self, devis, debut):
        return devis.lignes.filter(designation__startswith=debut).first()

    def villas(self, devis, communes=None, voisine=None):
        """Deux villas identiques, une villa et des lignes communes (``communes``), ou une villa et
        celle de ``voisine``, un devis d'une autre taille."""
        if communes:
            devis.lignes.exclude(designation__in=communes).update(groupe_index=1, groupe_label='Villa A')
            return self.relire(devis)
        devis.lignes.update(groupe_index=1, groupe_label='Villa A')
        copies = list((voisine or devis).lignes.all())
        for ligne in copies:
            ligne.pk, ligne.devis, ligne.groupe_index, ligne.groupe_label = None, devis, 2, 'Villa B'
        devis.lignes.model.objects.bulk_create(copies)
        return self.relire(devis)


class CarteEgaleDevisTests(_BasePrixCarte):
    """Chaque écart mesuré : le prix montré au client est celui du devis."""

    def test_deux_options_l_onduleur_et_la_batterie_suivent_la_carte(self):
        """(b) — la carte recomposait l'onduleur et la banque, le devis gardait les anciens."""
        for avant, apres, onduleurs in ((12, 20, {'réseau': '12kW', 'hybride': '12kW'}),
                                        (20, 9, {'réseau': '8kW', 'hybride': '8kW'})):
            with self.subTest(avant=avant, apres=apres):
                devis = self.dossier(avant, 'les_deux')
                carte, total = self.carte_puis_devis(devis, apres)
                self.assertEqual(set(carte), {'sans', 'avec'})
                self.assertEqual(carte, total)
                for famille, kw in onduleurs.items():
                    self.assertIn(kw, self.ligne(devis, 'Onduleur %s' % famille).designation)

    def test_une_option(self):
        for scenario in ('sans', 'avec'):
            for avant, apres in ((12, 20), (20, 9)):
                with self.subTest(scenario=scenario, avant=avant):
                    carte, total = self.carte_puis_devis(self.dossier(avant, scenario), apres)
                    self.assertEqual(carte, total)
                    self.assertEqual(set(carte), {scenario})

    def test_cable_saisi_a_la_main(self):
        """(c) — la carte ignorait la ligne du vendeur (75 m saisis)."""
        for nb in (12, 16):
            with self.subTest(nb=nb):
                devis = self.dossier(12)
                nu = self.totaux(devis)['sans']
                cable = Produit.objects.get(company=self.company, nom__startswith='Câble DC')
                devis.lignes.create(produit=cable, designation=cable.nom, quantite=75, taux_tva=20,
                                    prix_unitaire=cable.prix_vente, quantite_manuelle=True)
                carte, total = self.carte_puis_devis(devis, nb)
                self.assertEqual(carte, total)
                self.assertEqual(self.ligne(devis, 'Câble DC').quantite, 75)
                if nb == 12:
                    self.assertGreater(carte['sans'], nu)

    def test_transport_du_devis_et_non_celui_de_la_ville(self):
        """(a) — la ligne Transport du devis reste, la carte la lit."""
        devis = self.dossier(12)
        devis.lignes.filter(designation='Transport').update(prix_unitaire=Decimal('833.33'))
        carte, total = self.carte_puis_devis(devis, 14)
        self.assertEqual(carte, total)

    def test_onduleur_negocie_garde_et_dit(self):
        devis = self.dossier(12)
        devis.lignes.filter(designation__startswith='Onduleur').update(
            prix_unitaire=Decimal('11000'), prix_manuel=True)
        nom = self.ligne(devis, 'Onduleur').designation
        devis = self.regler(devis, 20)
        carte = self.prix_des_cartes(devis)['recommande']
        rendu = self.appliquer(devis)
        self.assertEqual(carte, self.totaux(devis))
        self.assertEqual(self.ligne(devis, 'Onduleur').designation, nom)
        self.assertTrue([a for a in rendu['avertissements'] if nom in a and '20 panneaux' in a])

    def test_panneaux_verrouilles_refus_sans_rien_ecrire(self):
        devis = self.dossier(12)
        devis.lignes.filter(designation__startswith='Panneau').update(quantite_manuelle=True)
        avant = list(devis.lignes.values_list('designation', 'quantite', 'prix_unitaire'))
        devis = self.regler(devis, 20)
        with self.assertRaisesMessage(ot.ApplicationImpossible, 'a été saisie à la main'):
            self.appliquer(devis)
        self.assertEqual(
            avant, list(devis.lignes.values_list('designation', 'quantite', 'prix_unitaire')))

    def test_appliquer_deux_fois_ne_bouge_plus_rien(self):
        devis = self.dossier(12, 'les_deux')
        self.carte_puis_devis(devis, 16)
        lignes = list(devis.lignes.values_list('pk', 'designation', 'quantite', 'prix_unitaire'))
        self.carte_puis_devis(self.relire(devis), 16)
        self.assertEqual(
            lignes, list(devis.lignes.values_list('pk', 'designation', 'quantite', 'prix_unitaire')))


class PlanEtVerrousTests(_BasePrixCarte):
    """Aucun chemin du plan n'écrase une quantité ou un prix tapés : la taille les garde, ou
    elle est refusée sans rien écrire."""

    FAMILLES = ('Panneau', 'Onduleur', 'Batterie', 'Structures', 'Socles', 'Câble DC', 'Câble de terre',
                'Smart Meter', 'Tableau', 'Transport')

    def test_chaque_famille_verrouillee(self):
        issues = Counter()
        for scenario, villas in (('sans', False), ('les_deux', False), ('avec', True)):
            for debut in self.FAMILLES:
                with self.subTest(scenario=scenario, villas=villas, ligne=debut):
                    devis = self.dossier(12, scenario)
                    devis = self.villas(devis) if villas else devis
                    lignes = devis.lignes.filter(designation__startswith=debut)
                    for ligne in lignes:
                        lignes.filter(pk=ligne.pk).update(
                            quantite=ligne.quantite + 1, quantite_manuelle=True,
                            prix_unitaire=ligne.prix_unitaire + 7, prix_manuel=True)
                    tapees = list(lignes.order_by('pk').values('pk', 'quantite', 'prix_unitaire', 'produit_id'))
                    avant = list(devis.lignes.order_by('pk').values())
                    devis = self.regler(devis, 38 if villas else 20,
                                        **({} if scenario == 'sans' else {'batterie_nb_modules': 5}))
                    try:
                        self.appliquer(devis)
                        issues['prix'] += 1
                    except ot.ApplicationImpossible:
                        self.assertEqual(list(devis.lignes.order_by('pk').values()), avant)
                        issues['refus'] += 1
                    self.assertEqual(list(lignes.order_by('pk').values(
                        'pk', 'quantite', 'prix_unitaire', 'produit_id')), tapees)
        self.assertGreater(issues['prix'], 0, issues)
        self.assertGreater(issues['refus'], 0, issues)

    def test_l_ecriture_refuse_un_plan_bloque_ou_un_verrou_change(self):
        """La dernière barrière lit les verrous EN BASE, pas ceux des copies du plan."""
        for champs, change in (({}, {}), ({'quantite_manuelle': True}, {'quantite': Decimal(3)}),
                               ({'prix_manuel': True}, {'prix_unitaire': Decimal(3)}),
                               ({'quantite_manuelle': True}, None)):
            with self.subTest(champs=champs, change=change):
                devis = self.dossier(12)
                verrou = self.ligne(devis, 'Socles')
                devis.lignes.filter(pk=verrou.pk).update(**champs)
                lignes = [li for li in devis.lignes.all() if change is not None or li.pk != verrou.pk]
                for ligne in lignes:
                    if ligne.pk == verrou.pk:
                        for champ, valeur in (change or {}).items():
                            setattr(ligne, champ, valeur)
                plan = plan_taille.PlanTaille(nb_panneaux=12, lignes=lignes, blocage='' if champs else 'Refusée.')
                avant = list(devis.lignes.order_by('pk').values())
                with self.assertRaises(ot.ApplicationImpossible) as refus:
                    plan_taille.ecrire_plan(devis, plan, {li['id'] for li in avant})
                self.assertIn('Socles' if champs else 'Refusée.', str(refus.exception))
                self.assertEqual(list(devis.lignes.order_by('pk').values()), avant)


class CatalogueQuiABougeTests(_BasePrixCarte):
    """Un prix qui diffère du catalogue parce que LE CATALOGUE a bougé n'a pas été négocié."""

    def _hausse(self, scenario='sans', **provenance):
        """Le devis est composé, puis tous les prix du catalogue montent de 10 %."""
        devis = self.dossier(12, scenario)
        if provenance:
            devis.lignes.update(**provenance)
        for produit in Produit.objects.filter(company=self.company):
            Produit.objects.filter(pk=produit.pk).update(prix_vente=produit.prix_vente * Decimal('1.1'))
        return self.relire(devis)

    def _appliquee(self, devis, nb, **config):
        devis = self.regler(devis, nb, **config)
        carte = self.prix_des_cartes(devis)['recommande']
        rendu = self.appliquer(devis)
        self.assertEqual(carte, self.totaux(devis))
        return ' '.join(rendu['avertissements'])

    def test_onduleur_compose_suit_la_taille_au_prix_du_jour(self):
        for scenario, debut in (('sans', 'Onduleur réseau'), ('avec', 'Onduleur hybride')):
            with self.subTest(scenario=scenario):
                devis = self._hausse(scenario)
                panneau = self.ligne(devis, 'Panneau').prix_unitaire
                self.assertIn('8kW', self.ligne(devis, debut).designation)
                dit = self._appliquee(devis, 16)
                onduleur = self.ligne(devis, debut)
                self.assertIn('10kW', onduleur.designation)
                self.assertEqual(onduleur.prix_unitaire, onduleur.produit.prix_vente)
                self.assertIn('« %s » remplace' % onduleur.designation, dit)
                self.assertIn('au prix catalogue du jour', dit)
                self.assertNotIn('à la main', dit)
                # Le matériel gardé garde aussi le prix que le devis lui donne.
                self.assertEqual(self.ligne(devis, 'Panneau').prix_unitaire, panneau)

    def test_provenance_inconnue_garde_l_onduleur_pour_la_vraie_raison(self):
        """Rien ne prouve que le prix vient du catalogue : gardé, sans inventer de saisie."""
        for provenance in (None, False):
            with self.subTest(provenance=provenance):
                devis = self._hausse(ligne_composee=provenance)
                nom = self.ligne(devis, 'Onduleur').designation
                dit = self._appliquee(devis, 16)
                self.assertEqual(self.ligne(devis, 'Onduleur').designation, nom)
                self.assertIn('un prix différent du catalogue actuel', dit)
                self.assertNotIn('à la main', dit)

    def test_substitution_acceptee(self):
        devis = self._hausse()
        autre = Produit.objects.get(company=self.company, nom__startswith='Onduleur réseau Huawei 12kW')
        self._appliquee(devis, 12, equipements={'onduleur_reseau': autre.pk})
        self.assertEqual(self.ligne(devis, 'Onduleur').produit, autre)
        self.assertEqual(self.ligne(devis, 'Onduleur').prix_unitaire, autre.prix_vente)

    @contextlib.contextmanager
    def _retire_du_catalogue(self, produit, **champs):
        """Le produit archivé, ou à prix 0, le temps d'un cas."""
        ligne = Produit.objects.filter(pk=produit.pk)
        ligne.update(**champs)
        yield
        ligne.update(is_archived=produit.is_archived, prix_vente=produit.prix_vente)

    def test_un_produit_archive_ou_sans_prix_garde_sa_ligne(self):
        """Le catalogue ne pose plus la fixation : la ligne du devis reste, à son prix, au nouveau compte."""
        for champs in ({'is_archived': True}, {'prix_vente': 0}):
            for famille, par_panneau in (('Structures', 1), ('Socles', 2)):
                for scenario, prix in (('sans', (62600,)), ('avec', (97800,)), ('les_deux', (62600, 97800))):
                    with self.subTest(famille=famille, scenario=scenario, **champs):
                        devis = self.dossier(12, scenario)
                        avant = self.ligne(devis, famille)
                        with self._retire_du_catalogue(avant.produit, **champs):
                            dit = self._appliquee(devis, 16)
                        self.assertEqual(tuple(self.totaux(devis).values()), prix)
                        ligne = self.ligne(devis, famille)
                        self.assertEqual((ligne.pk, ligne.quantite, ligne.prix_unitaire),
                                         (avant.pk, 16 * par_panneau, avant.prix_unitaire))
                        self.assertNotIn('non ajoutée', dit)

    def test_un_cable_que_le_catalogue_ne_pose_plus_garde_sa_ligne(self):
        """Au mètre, il suit le compte ; en rouleau, il garde sa quantité, même quand le catalogue
        pose un câble au mètre ; jamais il ne disparaît."""
        for nom in ('Câble DC solaire (au mètre)', 'Câble DC solaire (100m)', 'Câble de terre (au mètre)'):
            with self.subTest(nom=nom):
                cable = Produit.objects.create(
                    company=self.company, nom=nom, prix_vente=10, prix_achat=1, quantite_stock=1)
                # La même taille composée avec le câble en vente dit la quantité attendue.
                attendu = 3 if '100m' in nom else self.ligne(self.dossier(16), nom).quantite
                Produit.objects.filter(pk=cable.pk).update(prix_vente=0)
                devis = self.dossier(12)
                devis.lignes.filter(designation__startswith=nom.split(' (')[0]).delete()
                devis.lignes.create(produit=cable, designation=nom, quantite=3, taux_tva=20,
                                    prix_unitaire=Decimal('12.5'), ordre=80)
                self._appliquee(devis, 16)
                ligne = self.ligne(devis, nom)
                self.assertEqual((ligne.quantite, ligne.prix_unitaire), (attendu, Decimal('12.5')))
                Produit.objects.filter(pk=cable.pk).update(prix_vente=10)

    def test_un_onduleur_archive_reste_quand_le_compte_ne_bouge_pas(self):
        for champs in ({'is_archived': True}, {'prix_vente': 0}):
            for scenario, debut in (('sans', 'Onduleur réseau'), ('avec', 'Onduleur hybride')):
                with self.subTest(scenario=scenario, **champs):
                    devis = self.dossier(12, scenario)
                    avant, ligne = self.totaux(devis), self.ligne(devis, debut)
                    with self._retire_du_catalogue(ligne.produit, **champs):
                        self._appliquee(devis, 12)
                    self.assertEqual(self.totaux(devis), avant)
                    self.assertEqual(self.ligne(devis, debut).produit_id, ligne.produit_id)


class CarteDesVillasTests(_BasePrixCarte):
    """Plusieurs villas : la carte chiffre ce que l'application ÉCRIT, groupe par groupe."""

    #: Compte réglé → totaux du devis de deux villas à 12 panneaux, mesurés sur l'application.
    ATTENDUS = {'sans': {24: (103200,), 32: (119200,), 18: (91100,)},
                'les_deux': {24: (103200, 169200), 32: (119200, 185200), 18: (91100, 157100)}}

    def test_deux_villas(self):
        for scenario, attendus in self.ATTENDUS.items():
            for nb, prix in attendus.items():
                with self.subTest(scenario=scenario, nb=nb):
                    devis = self.villas(self.dossier(12, scenario))
                    carte, total = self.carte_puis_devis(devis, nb)
                    self.assertEqual(carte, total)
                    self.assertEqual(tuple(carte.values()), prix)
                    self.assertEqual({li.groupe_index for li in devis.lignes.all()}, {1, 2})

    def _par_villa(self, devis, debut):
        """``{villa: quantité}`` des lignes dont la désignation commence par ``debut``."""
        rendu = {}
        for ligne in devis.lignes.filter(designation__startswith=debut):
            rendu[ligne.groupe_index] = rendu.get(ligne.groupe_index, 0) + int(ligne.quantite)
        return rendu

    def test_chaque_villa_a_ses_structures_et_ses_socles(self):
        """Une structure et deux socles par panneau de CHAQUE villa : l'écart va à la plus grande,
        l'autre ne bouge pas, et moins de panneaux ne coûte jamais plus cher."""
        for scenario in SCENARIOS:
            for villas, tailles in (((12, 12), {22: (10, 12), 28: (16, 12)}),
                                    ((16, 8), {22: (14, 8), 28: (20, 8)}),
                                    ((8, 16), {22: (8, 14), 28: (8, 20)})):
                for nb, comptes in tailles.items():
                    with self.subTest(scenario=scenario, villas=villas, nb=nb):
                        devis = self.villas(self.dossier(villas[0], scenario),
                                            voisine=self.dossier(villas[1], scenario))
                        avant = self.totaux(devis)
                        carte, total = self.carte_puis_devis(devis, nb)
                        self.assertEqual(carte, total)
                        for option, prix in total.items():
                            self.assertEqual(prix < avant[option], nb < 24)
                        for debut, par_panneau in (('Panneau', 1), ('Structures', 1), ('Socles', 2)):
                            self.assertEqual(self._par_villa(devis, debut), {
                                villa: n * par_panneau for villa, n in enumerate(comptes, 1)}, debut)

    CABLES = ('Câble DC solaire', 'Câble de terre 16')

    def _villas_cablees(self, tailles, scenario='sans', **champs):
        """Deux villas composées avec leurs câbles vendus AU MÈTRE."""
        for nom, prix in (('Câble DC solaire 6 mm² (au mètre)', '12.50'),
                          ('Câble de terre 16 mm² (au mètre)', '10')):
            Produit.objects.get_or_create(company=self.company, nom=nom, defaults={
                'prix_vente': Decimal(prix), 'prix_achat': Decimal('1'), 'quantite_stock': 100})
        return self.villas(self.dossier(tailles[0], scenario, **champs),
                           voisine=self.dossier(tailles[1], scenario))

    def test_chaque_villa_a_le_metrage_de_ses_panneaux(self):
        """Le métré du devis ENTIER allait à la plus grosse ligne, sans déduire l'autre villa :
        12 + 12 panneaux portés à 22 passaient de 240 à 300 m de câble DC."""
        devis = self._villas_cablees((12, 12))
        self.carte_puis_devis(devis, 22)
        self.assertEqual([self._par_villa(devis, c) for c in self.CABLES], [{1: 60, 2: 120}, {1: 40, 2: 55}])
        for scenario in SCENARIOS:
            for villas, tailles in (((12, 12), {22: (10, 12), 28: (16, 12), 32: (20, 12)}),
                                    ((16, 8), {22: (14, 8), 18: (10, 8), 28: (20, 8)}),
                                    ((8, 16), {22: (8, 14), 28: (8, 20)})):
                for nb, comptes in tailles.items():
                    with self.subTest(scenario=scenario, villas=villas, nb=nb):
                        devis = self._villas_cablees(villas, scenario)
                        seules = [self.dossier(n, scenario) for n in comptes]
                        carte, total = self.carte_puis_devis(devis, nb)
                        self.assertEqual(carte, total)
                        for debut in self.CABLES:
                            self.assertEqual(self._par_villa(devis, debut), {
                                villa: self._par_villa(seule, debut)[None]
                                for villa, seule in enumerate(seules, 1)}, debut)

    def test_aller_retour_rend_le_total_de_depart(self):
        """Le prix d'une taille ne dépend pas du chemin : 24 → 22 → 24, puis 24 → 28 → 24."""
        for scenario in SCENARIOS:
            for villas in ((16, 8), (8, 16)):
                with self.subTest(scenario=scenario, villas=villas):
                    devis = self._villas_cablees(villas, scenario)
                    depart = self.totaux(devis)
                    for nb in (22, 24, 28, 24):
                        carte, total = self.carte_puis_devis(self.relire(devis), nb)
                        self.assertEqual(carte, total)
                        if nb == 24:
                            self.assertEqual(total, depart)

    def test_un_cable_tape_reste_tel_quel(self):
        """Les mètres tapés par le vendeur restent, et l'autre villa ne les compense pas."""
        for villa in (1, 2):
            with self.subTest(villa=villa):
                devis = self._villas_cablees((16, 8))
                for debut in self.CABLES:
                    devis.lignes.filter(designation__startswith=debut, groupe_index=villa).update(
                        quantite=77, quantite_manuelle=True)
                carte, total = self.carte_puis_devis(devis, 20)
                self.assertEqual(carte, total)
                self.assertEqual([self._par_villa(devis, c) for c in self.CABLES], [
                    {**{1: 120, 2: 60}, villa: 77}, {**{1: 55, 2: 40}, villa: 77}])

    def test_cable_commun_aux_villas(self):
        """Une seule ligne de câble pour tout le devis : elle suit tous les panneaux."""
        devis = self._villas_cablees((12, 12))
        for debut in self.CABLES:
            devis.lignes.filter(designation__startswith=debut, groupe_index=2).delete()
            devis.lignes.filter(designation__startswith=debut).update(groupe_index=None)
        carte, total = self.carte_puis_devis(devis, 22)
        self.assertEqual(carte, total)
        self.assertEqual([self._par_villa(devis, c) for c in self.CABLES], [{None: 180}, {None: 70}])

    def test_ligne_d_une_seule_villa_ou_commune(self):
        """Une villa sans ligne de structures à elle : ses panneaux comptent sur la ligne commune,
        sinon sur la seule qui existe. La somme reste d'une structure par panneau."""
        for groupe, attendu in ((None, {None: 22}), (1, {1: 22})):
            with self.subTest(groupe=groupe):
                devis = self.villas(self.dossier(12))
                devis.lignes.filter(designation__startswith='Structures', groupe_index=2).delete()
                devis.lignes.filter(designation__startswith='Structures').update(
                    groupe_index=groupe, quantite=24)
                carte, total = self.carte_puis_devis(devis, 22)
                self.assertEqual(carte, total)
                self.assertEqual(self._par_villa(devis, 'Structures'), attendu)

    def test_un_devis_parti_ne_bouge_pas_sans_geste(self):
        """Lire ou régénérer les cartes d'un devis envoyé, accepté ou signé n'écrit aucune ligne."""
        for champs in ({'statut': 'envoye'}, {'statut': 'accepte'},
                       {'statut': 'accepte', 'date_acceptation': timezone.localdate()}):
            with self.subTest(**champs):
                devis = self.villas(self.dossier(16, date_envoi=timezone.now(), **champs),
                                    voisine=self.dossier(8))
                lignes = list(devis.lignes.order_by('pk').values())
                avant = self.totaux(devis)
                self.poser_tailles(devis, 22, 28)
                self.prix_des_cartes(self.relire(devis))
                self.assertEqual(list(devis.lignes.order_by('pk').values()), lignes)
                self.assertEqual(self.totaux(devis), avant)

    def test_une_villa_et_des_lignes_communes(self):
        for scenario, prix in (('sans', (61600,)), ('les_deux', (61600, 94600))):
            with self.subTest(scenario=scenario):
                devis = self.villas(self.dossier(12, scenario), ('Transport', 'Accessoires'))
                carte, total = self.carte_puis_devis(devis, 17)
                self.assertEqual(carte, total)
                self.assertEqual(tuple(carte.values()), prix)

    def test_le_plan_ecrit_ce_que_la_resynchronisation_ecrivait(self):
        """La règle d'un devis à villas n'a pas bougé, structures et socles mis à part (la
        resynchronisation porte ceux de tout le devis sur une seule villa)."""
        for scenario in SCENARIOS:
            for nb in (18, 24, 32):
                with self.subTest(scenario=scenario, nb=nb):
                    lignes = []
                    for plan in (contextlib.nullcontext(),
                                 mock.patch.object(ot, 'plan_de_taille', return_value=None)):
                        devis = self.regler(self.villas(self.dossier(12, scenario)), nb)
                        with plan:
                            self.appliquer(devis)
                        lignes.append(list(devis.lignes.exclude(
                            designation__in=('Structures acier', 'Socles')).order_by('pk').values_list(
                            'designation', 'quantite', 'prix_unitaire', 'groupe_index', 'variante')))
                    self.assertEqual(*lignes)


class CarteSousLaBonneOptionTests(_BasePrixCarte):
    """L'étiquette suit le contenu : une batterie vendue, même tapée en texte libre à côté
    d'un onduleur réseau, fait une carte « avec batterie », comme sur le devis."""

    def _avec_batterie(self, produit):
        devis = self.dossier(12)
        devis.lignes.create(produit=produit, designation='Batterie lithium murale', quantite=1,
                            taux_tva=20, prix_unitaire=Decimal('8000'), ordre=80)
        return self.poser_tailles(devis, 9, 17)

    def test_batterie_a_cote_d_un_onduleur_reseau(self):
        dyness = Produit.objects.get(company=self.company, nom='Batterie Dyness 5 kWh')
        for produit in (None, dyness):
            with self.subTest(produit=produit):
                devis = self._avec_batterie(produit)
                cartes = self.prix_des_cartes(devis)
                self.assertEqual({cle: set(prix) for cle, prix in cartes.items()},
                                 dict.fromkeys(('eco', 'recommande', 'max'), {'avec'}))
                self.assertEqual(cartes['recommande'], self.totaux(devis))
                carte, total = self.carte_puis_devis(devis, 17)
                self.assertEqual(carte, total)
                self.assertEqual(carte, cartes['max'])
                self.assertIn('réseau', self.ligne(devis, 'Onduleur').designation)

    def test_capacite_inconnue_ni_banque_ni_economie(self):
        """Une ligne libre ne dit pas sa capacité : la carte ne lui prête aucun chiffre."""
        annuel = {f'{cle}_{v}': valeur for v in ('sans', 'avec') for cle, valeur in (
            ('couverture', 0.5), ('taux_autoconso', 0.6))}
        annuel.update(economie_sans_mad=9000, economie_avec_mad=9000, production_kwh=20000)
        devis = self._avec_batterie(None)
        with _sans_etude_horaire(), mock.patch(
                'apps.ventes.etude_horaire.calculer_etude_horaire', return_value={'annuel': annuel}):
            offres = ot.deriver(devis, build_quote_data(devis))['offres']
        carte = next(o for o in offres if o['cle'] == 'max')['avec']
        self.assertIn('prix_ttc', carte)
        self.assertEqual(carte['production_annuelle_kwh'], 20000)
        for cle in ('batterie', 'economie_annuelle_mad', 'payback_annees', 'couverture_pct',
                    'taux_autoconsommation_pct', 'economies_cumulees_25_ans_mad'):
            self.assertNotIn(cle, carte)


class CarteSansPrixTests(_BasePrixCarte):
    """Une taille que le devis REFUSE n'a pas de prix : le vendeur lit pourquoi, le client
    ne lit aucun chiffre."""

    def _refus(self, devis, nb, phrase, **config):
        devis = self.regler(devis, nb, **config)
        carte = next(o for o in self.bloc(devis)['offres'] if o['cle'] == 'recommande')
        for option in ('sans', 'avec'):
            for cle in ('prix_ttc', 'prix_par_kwc_ttc', 'payback_annees', 'economies_cumulees_25_ans_mad'):
                self.assertNotIn(cle, carte.get(option, {}))
        motif = (carte.get('sans') or carte['avec'])['prix_indisponible']
        self.assertIn(phrase, motif)
        with self.assertRaises(ot.ApplicationImpossible) as refus:
            self.appliquer(devis)
        self.assertEqual(str(refus.exception), motif)
        with _sans_etude_horaire():
            client = ot.offres_tailles_publique(devis, build_quote_data(devis))
        self.assertIsNotNone(client)
        self.assertNotIn('prix_indisponible', json.dumps(client, default=str))
        self.assertNotIn('prix_ttc', json.dumps(
            next(o for o in client['offres'] if o['cle'] == 'recommande'), default=str))

    def test_quantite_de_panneaux_verrouillee(self):
        for scenario in SCENARIOS:
            with self.subTest(scenario=scenario):
                devis = self.poser_tailles(self.dossier(12, scenario), 10, 12)
                devis.lignes.filter(designation__startswith='Panneau').update(quantite_manuelle=True)
                self._refus(devis, 20, 'a été saisie à la main')

    def test_quantite_de_batterie_verrouillee(self):
        """Régler une autre banque n'écrase pas la quantité que le vendeur a tapée ; la même passe."""
        for scenario in ('avec', 'les_deux'):
            for villas in (False, True):
                with self.subTest(scenario=scenario, villas=villas):
                    devis = self.poser_tailles(self.dossier(12, scenario), 10, 12)
                    if villas:
                        devis = self.poser_tailles(self.villas(devis), 20, 28)
                    batteries = devis.lignes.filter(designation__startswith='Batterie')
                    batteries.update(quantite_manuelle=True)
                    nb, tapee = 24 if villas else 12, int(batteries.first().quantite)
                    avant = list(devis.lignes.order_by('pk').values())
                    self._refus(devis, nb, 'a été saisie à la main', batterie_nb_modules=tapee + 1)
                    self.assertEqual(list(devis.lignes.order_by('pk').values()), avant)
                    carte, total = self.carte_puis_devis(devis, nb, batterie_nb_modules=tapee)
                    self.assertEqual(carte, total)
                    self.assertEqual({int(li.quantite) for li in batteries.all()}, {tapee})

    def test_batterie_verrouillee_sans_panneau_vendu(self):
        """Sans panneau vendu, aucun plan : la banque réglée écrasait la quantité tapée (1 → 5 modules)."""
        from apps.ventes.domain.modifiabilite import ttc_du_devis
        for champs in ({}, {'statut': 'envoye', 'date_envoi': timezone.now()}):
            for optionnels in (True, False):
                with self.subTest(optionnels=optionnels, statut=champs.get('statut', 'brouillon')):
                    devis = self.dossier(12, 'avec', **champs)
                    panneaux = devis.lignes.filter(designation__startswith='Panneau')
                    panneaux.update(optionnelle=True) if optionnels else panneaux.delete()
                    batterie = devis.lignes.filter(designation__startswith='Batterie')
                    batterie.update(quantite_manuelle=True)
                    tapee = int(batterie.get().quantite)
                    devis = self.regler(devis, 14, batterie_nb_modules=tapee + 4)
                    avant, total = list(devis.lignes.order_by('pk').values()), ttc_du_devis(devis)
                    with self.assertRaisesMessage(
                            ot.ApplicationImpossible, 'ne suit pas une banque de %d modules' % (tapee + 4)):
                        self.appliquer(devis)
                    self.assertEqual(list(devis.lignes.order_by('pk').values()), avant)
                    self.assertEqual(ttc_du_devis(self.relire(devis)), total)

    def test_substitution_sur_un_onduleur_remise(self):
        devis = self.poser_tailles(self.dossier(12), 10, 16)
        devis.lignes.filter(designation__startswith='Onduleur').update(remise=Decimal('10'))
        autre = Produit.objects.get(company=self.company, nom__startswith='Onduleur réseau Huawei 12kW')
        self._refus(devis, 12, 'une remise négociée', equipements={'onduleur_reseau': autre.pk})

    def test_choisir_l_onduleur_deja_au_devis_garde_son_prix(self):
        """« Remplacer X par X » n'efface aucun prix convenu : la ligne reste, la carte a son prix."""
        for champs in ({'remise': Decimal('10')}, {'prix_unitaire': Decimal('11000'), 'prix_manuel': True}):
            with self.subTest(**champs):
                devis = self.dossier(12)
                devis.lignes.filter(designation__startswith='Onduleur').update(**champs)
                avant, ligne = self.totaux(devis), self.ligne(devis, 'Onduleur')
                carte, total = self.carte_puis_devis(
                    devis, 12, equipements={'onduleur_reseau': ligne.produit_id})
                self.assertEqual((carte, total), (avant, avant))
                self.assertEqual(self.ligne(devis, 'Onduleur').prix_unitaire, ligne.prix_unitaire)

    def test_taille_que_les_villas_ne_portent_pas(self):
        """Jamais une villa à 0 panneau : la plus grande ne peut pas rendre plus qu'elle n'a."""
        for scenario in SCENARIOS:
            for villas, tailles in (((12, 12), (9, 12)), ((16, 8), (6, 8)), ((8, 16), (8,))):
                for nb in tailles:
                    with self.subTest(scenario=scenario, villas=villas, nb=nb):
                        devis = self.poser_tailles(self.villas(
                            self.dossier(villas[0], scenario),
                            voisine=self.dossier(villas[1], scenario)), 20, 28)
                        avant = self.totaux(devis)
                        self._refus(devis, nb, 'villa par villa')
                        self.assertEqual(self.totaux(devis), avant)

    def test_calcul_en_panne(self):
        """Le plan lève : la carte retombait en silence sur le prix du kit neuf."""
        for scenario in SCENARIOS:
            for etape in ('_planifiable', '_Atelier.composer', '_Atelier.forfaits'):
                with self.subTest(scenario=scenario, etape=etape), self.assertLogs(
                        plan_taille.logger, 'WARNING'), mock.patch(
                            'apps.ventes.domain.plan_taille.' + etape, side_effect=RuntimeError('panne')):
                    devis = self.poser_tailles(self.dossier(12, scenario), 10, 16)
                    self._refus(devis, 20, "n'a pas pu être calculé",
                                **({} if scenario == 'sans' else {'batterie_nb_modules': 2}))
                    carte = next(o for o in self.bloc(devis)['offres'] if o['cle'] == 'recommande')
                    self.assertEqual({v for v in ('sans', 'avec') if v in carte}, set(self.totaux(devis)))
                    # La taille réglée reste lisible, donc modifiable et régénérable.
                    self.assertEqual(carte['config']['nb_panneaux'], 20)
                    self.assertEqual(carte['config']['batterie_nb_modules'], 0 if scenario == 'sans' else 2)

    def test_repere_introuvable(self):
        """Le système actuel ne se recompose plus au catalogue : le kit neuf n'est pas ce devis."""
        composer = ot._Contexte.composer

        def sans_repere(contexte, nb, **options):
            return None if nb == 12 else composer(contexte, nb, **options)
        with mock.patch.object(ot._Contexte, 'composer', sans_repere):
            self._refus(self.poser_tailles(self.dossier(12), 10, 16), 20, "n'a pas pu être calculé")


class CartesDesDevisEnvoyesTests(_BasePrixCarte):
    """Un devis envoyé, accepté ou signé avant la mise en service garde ses cartes."""

    def _envoye(self, statut):
        devis = self.dossier(12, statut=statut, date_envoi=timezone.now() - datetime.timedelta(days=30))
        cable = Produit.objects.get(company=self.company, nom__startswith='Câble DC')
        devis.lignes.create(produit=cable, designation=cable.nom, quantite=75, taux_tva=20,
                            prix_unitaire=cable.prix_vente, quantite_manuelle=True)
        return self.regler(self.poser_tailles(devis, 9, 16), 12)

    def _instant(self, instant):
        return mock.patch.object(regles_calcul, 'instant_cartes_sur_les_lignes', return_value=instant)

    def test_cartes_et_totaux_inchanges(self):
        apres = timezone.now() + datetime.timedelta(hours=1)
        for statut in ('envoye', 'accepte'):
            with self.subTest(statut=statut):
                devis = self._envoye(statut)
                with mock.patch.object(ot, 'plan_de_la_carte', return_value=None):
                    recu = json.dumps(self.bloc(devis), sort_keys=True, default=str)
                totaux = self.totaux(devis)
                for instant in (None, apres):
                    with self._instant(instant):
                        self.assertEqual(
                            json.dumps(self.bloc(devis), sort_keys=True, default=str), recu)
                        # Le chiffre d'hier, en dur : la carte du kit neuf, 75 m ignorés.
                        self.assertEqual(self.prix_des_cartes(devis)['recommande'], {'sans': 51600.0})
                        self.assertEqual(self.totaux(devis), totaux)

    def test_taille_reglee_depuis_la_mise_en_service(self):
        """Le vendeur règle une taille APRÈS : c'est une nouvelle carte, elle dit le devis."""
        devis = self._envoye('envoye')
        with self._instant(timezone.now() - datetime.timedelta(hours=1)):
            carte = self.prix_des_cartes(devis)['recommande']
            self.appliquer(devis)
            self.assertEqual(carte, self.totaux(devis))

    def _d_avant(self, statut='envoye'):
        """Taille réglée il y a 30 jours, règle en service depuis une heure."""
        devis = self._envoye(statut)
        config = {**devis.offres_tailles_config}
        config['recommande']['modifie_le'] = (timezone.now() - datetime.timedelta(days=30)).isoformat()
        Devis.objects.filter(pk=devis.pk).update(offres_tailles_config=config)
        cadre = self._instant(timezone.now() - datetime.timedelta(hours=1))
        cadre.start()
        self.addCleanup(cadre.stop)
        return self.relire(devis)

    def _api(self, devis, geste='', **corps):
        """L'écran du vendeur : ``(statut HTTP, corps de la réponse)``."""
        api = APIClient()
        api.force_authenticate(get_user_model().objects.get_or_create(
            username='vendeur-prix-carte', defaults={'company': self.company, 'role_legacy': 'responsable'})[0])
        appel = {'': api.get, 'config/': api.patch, 'appliquer/': api.post}[geste]
        with _sans_etude_horaire():
            rendu = appel('/api/django/ventes/devis/%s/offres-tailles/%s' % (devis.pk, geste),
                          corps or None, format='json')
        return rendu.status_code, rendu.json()

    @staticmethod
    def _etat(devis):
        return (list(devis.lignes.order_by('pk').values()),
                Devis.objects.filter(pk=devis.pk).values('statut', 'offres_tailles_config', 'etude_params').get())

    def test_taille_d_avant_appliquer_est_refuse_sans_rien_ecrire(self):
        """La carte reçue disait 51 600, « Appliquer » écrivait un autre total."""
        devis = self._d_avant()
        avant, totaux = self._etat(devis), self.totaux(devis)
        offres = {o['cle']: o for o in self._api(devis)[1]['offres_tailles']['offres']}
        self.assertEqual({cle: o.get('a_recalculer') for cle, o in offres.items()}, {
            cle: {'raison': plan_taille.MSG_TAILLE_D_AVANT, 'config': {'nb_panneaux': nb}}
            for cle, nb in (('eco', 9), ('recommande', 12), ('max', 16))})
        self.assertEqual(offres['recommande']['sans']['prix_ttc'], 51600.0)
        statut, corps = self._api(devis, 'appliquer/', cle='recommande')
        self.assertEqual((statut, corps['detail']), (409, plan_taille.MSG_TAILLE_D_AVANT))
        self.assertEqual((self._etat(devis), self.totaux(devis)), (avant, totaux))
        with _sans_etude_horaire():
            client = ot.offres_tailles_publique(devis, build_quote_data(devis))
        self.assertNotIn('a_recalculer', json.dumps(client, default=str))

    def test_taille_d_avant_recalculee_puis_appliquee(self):
        """Le geste existant (enregistrer la taille) la recalcule : la carte devient le devis."""
        devis = self._d_avant()
        lignes = self._etat(devis)[0]
        lue = next(o for o in self._api(devis)[1]['offres_tailles']['offres'] if o['cle'] == 'recommande')
        statut, corps = self._api(devis, 'config/', cle='recommande', config=lue['a_recalculer']['config'])
        self.assertEqual(statut, 200, corps)
        self.assertEqual(self._etat(devis)[0], lignes)
        carte = next(o for o in corps['offres_tailles']['offres'] if o['cle'] == 'recommande')
        self.assertNotIn('a_recalculer', carte)
        self.assertNotEqual(carte['sans']['prix_ttc'], 51600.0)
        statut, corps = self._api(devis, 'appliquer/', cle='recommande')
        self.assertEqual(statut, 200, corps)
        self.assertEqual({'sans': carte['sans']['prix_ttc']}, self.totaux(devis))

    def test_devis_accepte_rien_ne_change_ni_ne_s_applique(self):
        devis = self._d_avant('accepte')
        avant, totaux, cartes = self._etat(devis), self.totaux(devis), self.bloc(devis)
        self.assertEqual(self.prix_des_cartes(devis)['recommande'], {'sans': 51600.0})
        self.assertEqual(self._api(devis)[1]['offres_tailles'], json.loads(json.dumps(cartes, default=str)))
        for geste, corps in (('config/', {'config': {'nb_panneaux': 12}}), ('appliquer/', {})):
            self.assertEqual(self._api(devis, geste, cle='recommande', **corps)[0], 409)
        self.assertEqual((self._etat(devis), self.totaux(devis), self.bloc(devis)), (avant, totaux, cartes))


class CarteEgaleDevisProprieteTests(_BasePrixCarte):
    """PROPRIÉTÉ — 100 dossiers tirés à graine fixe : pour chaque carte d'offre, le prix de la
    carte est le total TTC du devis qui la reçoit, au centime."""

    GRAINE = 20261224
    #: Le câble solaire du dossier : absent, celui que le moteur compose, ou retapé à une autre longueur.
    CABLES = (None, 'compose', 'tape')

    def _dossier_cable(self, rang, nb, scenario, ville='Casablanca'):
        """Le moteur ne compose que le câble vendu « au mètre », et tarifé : sans lui, aucun dossier n'en a."""
        cable = self.CABLES[rang // 6 % 3]
        for nom, prix in (('Câble DC solaire 6 mm² (au mètre)', '12.50'), ('Câble de terre 16 mm² (au mètre)', '10')):
            Produit.objects.update_or_create(
                company=self.company, nom=nom, defaults={'prix_vente': Decimal(prix if cable else '0')},
                create_defaults={'prix_vente': Decimal(prix if cable else '0'), 'prix_achat': Decimal('1'),
                                 'quantite_stock': 100})
        devis = self.dossier(nb, scenario, ville)
        if cable is None:
            return devis
        lignes = devis.lignes.filter(designation__startswith='Câble DC solaire')
        composes = list(lignes.values_list('quantite', flat=True))
        self.assertTrue(composes and all(composes), (rang, composes))
        if cable == 'tape':
            lignes.update(quantite=max(composes) + 17, quantite_manuelle=True)
        self.cables_tires[cable, scenario] += 1
        return self.relire(devis)

    def setUp(self):
        self.cables_tires = Counter()

    def _tous_les_cables(self):
        self.assertEqual(set(self.cables_tires), {
            (cable, scenario) for cable in ('compose', 'tape') for scenario in SCENARIOS})

    def _retoucher(self, devis, tirage):
        """Ce qu'un vendeur change : prix, remises, métré, ligne retirée ou ajoutée."""
        gestes = tirage.sample(('remise', 'prix', 'metre', 'retrait', 'ajout', 'globale', 'bridage'),
                               tirage.randint(0, 3))
        lignes = list(devis.lignes.all())
        if 'remise' in gestes:
            devis.lignes.filter(pk=tirage.choice(lignes).pk).update(remise=Decimal(tirage.randint(1, 20)))
        if 'prix' in gestes:
            ligne = tirage.choice(lignes)
            devis.lignes.filter(pk=ligne.pk).update(
                prix_manuel=True, prix_unitaire=ligne.prix_unitaire * Decimal('0.93'))
        if 'metre' in gestes:
            devis.lignes.filter(designation__startswith='Câble DC').update(
                quantite=tirage.randint(20, 600), quantite_manuelle=True)
        if 'retrait' in gestes:
            retiree = devis.lignes.filter(
                designation=tirage.choice(('Transport', 'Accessoires', 'Socles'))).first()
            # Le geste réel (retrait mémorisé) ou un vieux devis (retrait sans marqueur).
            supprimer_ligne(retiree) if tirage.random() < 0.5 else retiree.delete()
        if 'ajout' in gestes:
            devis.lignes.create(designation='Nettoyage du chantier', quantite=1, taux_tva=20,
                                prix_unitaire=Decimal(tirage.randint(200, 3000)), ordre=90)
        if 'globale' in gestes:
            type(devis).objects.filter(pk=devis.pk).update(remise_globale=Decimal(tirage.randint(1, 12)))
        if 'bridage' in gestes:
            devis.lignes.filter(designation__startswith='Onduleur hybride').update(quantite=2)
        return self.relire(devis)

    def _verifier(self, debut, fin):
        cartes_lues = Counter()
        for rang in range(debut, fin):
            tirage = random.Random(self.GRAINE + rang)
            nb = tirage.randint(6, 20)
            scenario = ('sans', 'avec', 'les_deux')[rang % 3]
            ville = ('Casablanca', '')[rang // 3 % 2]
            devis = self._retoucher(self._dossier_cable(rang, nb, scenario, ville), tirage)
            devis = self.poser_tailles(devis, nb - tirage.randint(1, 3), nb + tirage.randint(1, 8))
            bloc = self.bloc(devis)
            self.assertEqual([o['cle'] for o in bloc['offres']], ['eco', 'recommande', 'max'], rang)
            reglages = [(o['cle'], o, {'nb_panneaux': (o.get('sans') or o['avec'])['nb_panneaux']})
                        for o in bloc['offres']]
            voulu = {'nb_panneaux': tirage.randint(6, 20)}
            if scenario != 'sans' and tirage.random() < 0.5:
                voulu['batterie_nb_modules'] = tirage.randint(1, 4)
            regle = next(o for o in self.bloc(self.regler(devis, **{'nb': voulu['nb_panneaux'], **{
                k: v for k, v in voulu.items() if k != 'nb_panneaux'}}))['offres'] if o['cle'] == 'recommande')
            ot.regenerer_taille(devis, 'recommande')
            depart = list(devis.lignes.values())
            for cle, offre, config in (*reglages, ('reglee', regle, voulu)):
                with self.subTest(rang=rang, nb=nb, scenario=scenario, ville=ville, carte=cle, config=config):
                    carte = {v: offre[v]['prix_ttc'] for v in ('sans', 'avec') if v in offre}
                    copie = self._copie(devis, depart)
                    if cle == 'recommande':
                        # Non réglée, elle EST le devis tel quel : rien à appliquer.
                        self.assertEqual(carte, self.totaux(copie))
                    ot.enregistrer_config(copie, 'recommande', config)
                    if cle == 'recommande':
                        carte = self.prix_des_cartes(self.relire(copie))[cle]
                    self.appliquer(copie)
                    self.assertEqual(carte, self.totaux(copie))
                    cartes_lues[cle] += 1
        self.assertEqual(cartes_lues, dict.fromkeys(('eco', 'recommande', 'max', 'reglee'), fin - debut))
        self._tous_les_cables()

    def _copie(self, devis, lignes):
        """Le même dossier, à neuf : chaque carte s'applique au devis d'origine."""
        copie = self.relire(devis)
        copie.pk, copie.reference = None, 'COPIE-%s' % Devis.objects.count()
        copie.save()
        copie.lignes.model.objects.bulk_create([
            copie.lignes.model(**{**champs, 'id': None, 'devis_id': copie.pk}) for champs in lignes])
        return self.relire(copie)

    def test_propriete_36_dossiers(self):
        self._verifier(0, 36)

    @tag('slow')
    def test_propriete_64_dossiers_de_plus(self):
        self._verifier(36, 100)


class CarteEgaleDevisDossiersDursTests(CarteEgaleDevisProprieteTests):
    """MÊME PROPRIÉTÉ, dossiers durs : villas, quantité verrouillée, onduleur remisé (remplacé
    ou non), batterie en ligne libre. Une carte a le prix du devis au centime, ou aucun prix
    et l'application refuse avec sa phrase."""

    FAITS = ('villas', 'verrou', 'onduleur_remise', 'batterie_libre')
    test_propriete_36_dossiers = test_propriete_64_dossiers_de_plus = None

    def _durcir(self, devis, faits, tirage):
        if 'onduleur_remise' in faits:
            devis.lignes.filter(designation__startswith='Onduleur').update(remise=Decimal(tirage.randint(1, 20)))
        if 'batterie_libre' in faits:
            devis.lignes.create(designation='Batterie lithium murale', quantite=tirage.randint(1, 2),
                                taux_tva=20, prix_unitaire=Decimal(tirage.randint(4000, 15000)), ordre=80)
        if 'verrou' in faits:
            devis.lignes.filter(designation__startswith=tirage.choice(
                ('Panneau', 'Panneau', 'Onduleur', 'Structures', 'Socles', 'Câble DC', 'Batterie Dyness'))).update(
                    quantite_manuelle=True)
        if 'villas' in faits:
            devis = self.villas(devis, tirage.choice((None, ('Transport', 'Accessoires'))))
        return self.relire(devis)

    def _prix_ou_refus(self, devis, offre, config):
        """``'prix'`` : la carte vaut le devis servi. ``'refus'`` : ni prix, ni écriture."""
        cartes = {v: offre[v] for v in ('sans', 'avec') if v in offre}
        ot.enregistrer_config(devis, 'recommande', config)
        motifs = {carte.get('prix_indisponible') for carte in cartes.values()}
        if motifs == {None}:
            self.appliquer(devis)
            self.assertEqual({v: carte['prix_ttc'] for v, carte in cartes.items()}, self.totaux(devis))
            return 'prix'
        avant = list(devis.lignes.order_by('pk').values())
        with self.assertRaises(ot.ApplicationImpossible) as refus:
            self.appliquer(devis)
        self.assertEqual(motifs, {str(refus.exception)})
        self.assertFalse([v for v, carte in cartes.items() if 'prix_ttc' in carte])
        self.assertEqual(list(devis.lignes.order_by('pk').values()), avant)
        return 'refus'

    def _verifier_durs(self, debut, fin):
        issues = Counter()
        onduleurs = {role: list(Produit.objects.filter(company=self.company, nom__startswith=nom)) for role, nom in (
            ('onduleur_reseau', 'Onduleur réseau'), ('onduleur_hybride', 'Onduleur hybride'))}
        for rang in range(debut, fin):
            tirage = random.Random(self.GRAINE * 7 + rang)
            fait = self.FAITS[rang % 4]
            faits = {fait, *(autre for autre in self.FAITS if tirage.random() < 0.25)}
            nb, scenario = tirage.randint(8, 16), ('sans', 'avec', 'les_deux')[rang % 3]
            devis = self._durcir(self._retoucher(self._dossier_cable(rang, nb, scenario), tirage), faits, tirage)
            data = build_quote_data(devis)
            total = int(data.get('nb_panneaux_sans') or data.get('nb_panneaux_avec'))
            devis = self.poser_tailles(devis, total - tirage.randint(1, 3), total + tirage.randint(1, 8))
            voulu = {'nb_panneaux': total + tirage.randint(-4, 6)}
            if 'villas' in faits and tirage.random() < 0.5:
                voulu['nb_panneaux'] = total // 3  # moins que ce qu'une seule villa peut céder
            if scenario != 'sans' and tirage.random() < 0.5:
                voulu['batterie_nb_modules'] = tirage.randint(1, 4)
            if 'onduleur_remise' in faits and tirage.random() < 0.5:
                role = 'onduleur_reseau' if scenario == 'sans' else 'onduleur_hybride'
                voulu['equipements'] = {role: tirage.choice(onduleurs[role]).pk}
            bloc = self.bloc(devis)
            self.assertEqual([o['cle'] for o in bloc['offres']], ['eco', 'recommande', 'max'], rang)
            depart = list(devis.lignes.values())
            for cle, config in (*((o['cle'], {'nb_panneaux': o['config']['nb_panneaux']})
                                  for o in bloc['offres']), ('reglee', voulu)):
                with self.subTest(rang=rang, nb=nb, scenario=scenario, faits=sorted(faits), carte=cle, config=config):
                    offre = next(o for o in bloc['offres'] if o['cle'] == (cle if cle != 'reglee' else 'recommande'))
                    copie = self._copie(devis, depart)
                    if cle in ('recommande', 'reglee'):
                        if cle == 'recommande':
                            self.assertEqual({v: offre[v]['prix_ttc'] for v in ('sans', 'avec') if v in offre},
                                             self.totaux(copie))
                        ot.enregistrer_config(copie, 'recommande', config)
                        offre = next(o for o in self.bloc(self.relire(copie))['offres'] if o['cle'] == 'recommande')
                    issues[fait, self._prix_ou_refus(copie, offre, config)] += 1
        # Le tirage couvre vraiment chaque fait, avec des cartes chiffrées et de vrais refus.
        for fait in self.FAITS:
            self.assertEqual(issues[fait, 'prix'] + issues[fait, 'refus'], (fin - debut), issues)
            self.assertGreater(issues[fait, 'prix'], 0, issues)
        for fait in ('villas', 'verrou', 'onduleur_remise'):
            self.assertGreater(issues[fait, 'refus'], 0, issues)
        self._tous_les_cables()

    def test_propriete_24_dossiers_durs(self):
        self._verifier_durs(0, 24)

    @tag('slow')
    def test_propriete_76_dossiers_durs_de_plus(self):
        self._verifier_durs(24, 100)
