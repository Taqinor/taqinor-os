# -*- coding: utf-8 -*-
"""ACAL168 — la batterie DÉCLARÉE se dessine dans le schéma unifilaire.

Schéma RÉEL, sans doublure : les Produit et leurs FicheTechnique sont créés en
base, l'entrée électrique est posée par ``enregistrer_entree``, et le dessin
sort de ``core.electrique`` via l'adaptateur unique. La batterie vient de la
MÊME fonction que la simulation (``chaines.batterie_du_calepinage``) : un seul
produit, un seul nombre de packs, une seule provenance.

Run :
    python manage.py test apps.calepinage.tests.test_acal_sld_batterie -v2
"""
from __future__ import annotations

from decimal import Decimal
from unittest import mock

from apps.calepinage.models import Calepinage
from apps.calepinage.services.electrique import (
    conception_du_calepinage, enregistrer_entree, resultat_electrique_complet,
)
from apps.calepinage.services.sld import rendu_du_schema
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, LigneDevis

from .test_acal_sld_conception_reelle import (
    BaseConceptionReelle, ParametresCalepinage, url_schema,
)

FICHE_BATTERIE = dict(bat_kwh_nominal=10.0, bat_kwh_usable=9.0,
                      bat_dod_pct=90.0, bat_rendement_ar_pct=94.0,
                      bat_cycles_publies=6000, bat_max_charge_kw=5.0,
                      bat_max_decharge_kw=5.0)


class SchemaBatterie(BaseConceptionReelle):
    def setUp(self):
        super().setUp()
        ParametresCalepinage.objects.create(
            company=self.company, norme_electrique={'norme': 'nf_c_15_100'})
        self.batterie = Produit.objects.create(
            company=self.company, nom='Pack 10 kWh', marque='Marque',
            sku='ACAL168-B', prix_achat=Decimal('999'),
            prix_vente=Decimal('1500'), quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=self.batterie,
            type_fiche='batterie', **FICHE_BATTERIE)

    def _schema(self):
        reponse = self.api.get(url_schema(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_bloc_batterie_dessine(self):
        enregistrer_entree(self.calepinage, {
            'batterie': {'produit': self.batterie.pk, 'packs': 2,
                         'strategie': 'autoconso'}})

        donnees = self._schema()

        clefs = [bloc['clef'] for bloc in donnees['blocs']]
        self.assertIn('batterie', clefs)
        bloc = next(b for b in donnees['blocs'] if b['clef'] == 'batterie')
        self.assertIn('Pack 10 kWh', bloc['titre'])
        self.assertIn('kWh', bloc['sous_titre'])
        # Le cartouche porte la ligne « Stockage ».
        self.assertIn('Stockage', donnees['svg'])

    def test_sans_batterie_inchange(self):
        avant = self._schema()

        # Aucune déclaration : le schéma reste celui d'aujourd'hui.
        self.assertNotIn('batterie',
                         [bloc['clef'] for bloc in avant['blocs']])
        # Une lecture de plus rend le MÊME dessin (déterministe).
        self.assertEqual(avant['svg'], self._schema()['svg'])

    def _pack_de_5(self):
        """Une seconde batterie du catalogue, d'une AUTRE fiche : 5 kWh nominaux."""
        produit = Produit.objects.create(
            company=self.company, nom='Pack 5 kWh', marque='Marque', sku='P94-B5', prix_achat=Decimal('500'),
            prix_vente=Decimal('800'), quantite_stock=1)
        FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche='batterie', **dict(
            FICHE_BATTERIE, bat_kwh_nominal=5.0, bat_kwh_usable=4.5, bat_rendement_ar_pct=90.0))
        return produit

    def _lier_un_devis_avec_batterie(self, *autres, **champs):
        """Le devis lié vend la batterie (et ``autres`` : ``(produit, quantité)``, avec ``champs``) ; rien n'est
        déclaré dans l'entrée électrique."""
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-P96-01')
        LigneDevis.objects.create(
            devis=devis, produit=self.batterie, designation=self.batterie.nom,
            quantite=Decimal('2'), prix_unitaire=Decimal('100'), type_ligne='produit')
        for produit, quantite in autres:
            LigneDevis.objects.create(devis=devis, produit=produit, designation=getattr(produit, 'nom', produit),
                                      quantite=Decimal(quantite), prix_unitaire=Decimal('100'), type_ligne='produit',
                                      **champs)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis_id=devis.pk)
        return devis

    def _conception_retenue(self, option):
        """La conception rangée du lead retient ``option`` (seule doublure : la porte de lecture de ventes)."""
        return mock.patch('apps.ventes.services.conception_ou_calcul',
                          return_value=({'etat': 'complet', 'option_retenue': option, 'valeurs': {}}, False))

    def test_batterie_du_devis_lie_meme_dessin_seul_et_embarque(self):
        """P96-01 — la batterie du devis est dans le schéma seul, dans la planche et dans l'entrée du
        moteur dont descendent le rapport et le bordereau. Option « sans » : nulle part."""
        self._lier_un_devis_avec_batterie()
        for option, attendue in (('avec', True), ('sans', False)):
            with self.subTest(option=option), self._conception_retenue(option):
                calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
                conception, _m, _d, _doc = conception_du_calepinage(calepinage)
                embarque = rendu_du_schema(conception.entree, resultat_electrique_complet(conception))
                seul = self._schema()
                self.assertEqual(conception.entree.batterie, attendue)
                self.assertEqual(seul['schema_electrique']['batterie'] is not None, attendue)
                # P96-02 — et au bordereau servi, nommée et comptée.
                bordereau = self.api.get(url_schema(self.calepinage.pk).replace('schema-unifilaire', 'resultat'))
                self.assertEqual([(li['designation'], li['quantite']) for li in bordereau.data['nomenclature']
                                  if li['categorie'] == 'Stockage'], [('Marque Pack 10 kWh', 2)] if attendue else [])
                for dessin in (embarque, seul):
                    blocs = [b for b in dessin['blocs'] if b['clef'] == 'batterie']
                    self.assertEqual(len(blocs), int(attendue))
                    self.assertEqual('Stockage' in dessin['svg'], attendue)
                    if attendue:
                        self.assertIn('Pack 10 kWh', blocs[0]['titre'])
                        self.assertIn('20,0 kWh', blocs[0]['sous_titre'])  # 2 packs de 10 kWh nominaux

    def _vues(self):
        """``(bordereau, schéma, simulation)`` du même dossier : ``(désignation, packs)`` du stockage chez chacun."""
        from apps.calepinage.services.electrique import entree_stockee
        from apps.calepinage.services.simulation import _declaration_batterie

        calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        bordereau = self.api.get(url_schema(calepinage.pk).replace('schema-unifilaire', 'resultat')).data
        schema = self._schema()['schema_electrique']['batterie']
        simulee = _declaration_batterie(calepinage, entree_stockee(calepinage), {'produits': {}}, self.company)
        return ([(li['designation'], li['quantite']) for li in bordereau['nomenclature']
                 if li['categorie'] == 'Stockage'], schema,
                [('Marque ' + groupe['groupe'], groupe['packs']) for groupe in simulee.get('groupes', [])])

    def test_p94_02_bordereau_schema_et_simulation_voient_la_meme_batterie(self):
        """UNE décision (``batterie_du_dossier``) : option « avec », « sans », ou aucune conception rangée ; le même
        produit sur deux lignes est additionné partout."""
        from contextlib import nullcontext

        self._lier_un_devis_avec_batterie((self.batterie, '1'))
        for option, attendue in (('avec', True), ('sans', False), (None, True)):
            with self.subTest(option=option), self._conception_retenue(option) if option else nullcontext():
                bordereau, schema, simulation = self._vues()
                self.assertEqual(bordereau, [('Marque Pack 10 kWh', 3)] if attendue else [])
                self.assertEqual(simulation, bordereau)
                self.assertEqual(schema is not None, attendue)

    def test_p94_02_deux_batteries_de_fiches_differentes_sont_toutes_comptees(self):
        """2 × 10 kWh et 3 × 5 kWh vendus : deux lignes au bordereau, 35 kWh au schéma, le parc entier simulé."""
        from apps.calepinage.services.rapport.systeme import annexes_pdf

        self._lier_un_devis_avec_batterie((self._pack_de_5(), '3'))
        with self._conception_retenue('avec'):
            bordereau, schema, simulation = self._vues()
            annexes = annexes_pdf(Calepinage.objects.get(pk=self.calepinage.pk))
        self.assertEqual(bordereau, [('Marque Pack 10 kWh', 2), ('Marque Pack 5 kWh', 3)])
        self.assertEqual(simulation, bordereau)
        self.assertEqual((schema['unites'], schema['capacite_kwh'], schema['designation']),
                         (5, 35.0, '2 × Marque Pack 10 kWh + 3 × Marque Pack 5 kWh'))
        self.assertIn('35,0 kWh', self._schema()['svg'])
        self.assertEqual([a['designation'] for a in annexes if a['famille'] == 'batterie'],
                         ['Pack 10 kWh', 'Pack 5 kWh'])

    def test_p94_02_une_batterie_hors_total_non_activee_n_est_nulle_part(self):
        """La « batterie supplémentaire » proposée hors total n'est pas vendue ; activée, elle est comptée."""
        devis = self._lier_un_devis_avec_batterie((self._pack_de_5(), '3'), optionnelle=True)
        with self._conception_retenue('avec'):
            bordereau, schema, simulation = self._vues()
            self.assertEqual((bordereau, simulation), ([('Marque Pack 10 kWh', 2)],) * 2)
            self.assertEqual(schema['capacite_kwh'], 20.0)
            devis.lignes.filter(optionnelle=True).update(optionnelle=False)
            bordereau, schema, simulation = self._vues()
            self.assertEqual((len(bordereau), len(simulation), schema['capacite_kwh']), (2, 2, 35.0))
            devis.lignes.update(optionnelle=True)
            self.assertEqual(self._vues(), ([], None, []))

    def test_p94_02_sans_batterie_choisi_au_calepinage_n_en_montre_aucune(self):
        from apps.calepinage.services.rapport.systeme import annexes_pdf

        self._lier_un_devis_avec_batterie()
        calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        calepinage.roof_layout = dict(calepinage.roof_layout, scenario='reseau', scenarioSource='choix')
        calepinage.save()
        with self._conception_retenue('avec'):
            self.assertEqual(self._vues(), ([], None, []))
            self.assertEqual([a for a in annexes_pdf(calepinage) if a['famille'] == 'batterie'], [])

    def _lecteurs_du_devis(self):
        """``(équipements, étape Électrique, export du projet)`` : la batterie du devis chez chacun."""
        from apps.calepinage.services.equipements import equipements_du_calepinage
        from apps.calepinage.services.export_projet import document_de_projet
        from apps.calepinage.services.validation_batterie import enrichir_candidats

        calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        return (equipements_du_calepinage(calepinage)['batterie'],
                enrichir_candidats(calepinage, {'batteries': []}, {'produits': {}})['batterie_du_devis'],
                document_de_projet(calepinage, resultat=None)['equipements']['batterie'])

    def test_b73_d4_la_batterie_de_l_option_avec_est_celle_du_dossier_quand_elle_est_retenue(self):
        """Devis à deux options, la batterie est dans la seule option « avec » : retenue, tous les documents la
        montrent ; option « sans », ou aucune conception qui tranche : aucun."""
        from contextlib import nullcontext

        devis = self._lier_un_devis_avec_batterie((self._pack_de_5(), '1'))
        devis.lignes.filter(produit=self.batterie).update(variante='avec')
        devis.lignes.exclude(produit=self.batterie).update(variante='sans')
        with self._conception_retenue('avec'):
            bordereau, schema, simulation = self._vues()
            lus = self._lecteurs_du_devis()
        self.assertEqual((bordereau, simulation), ([('Marque Pack 10 kWh', 2)],) * 2)
        self.assertEqual(schema['capacite_kwh'], 20.0)
        self.assertEqual([lus[0]['produit'], lus[1]['produit_id'], lus[2]['produit']], [self.batterie.pk] * 3)
        devis.lignes.exclude(produit=self.batterie).delete()
        for option in ('sans', None):
            with self.subTest(option=option), self._conception_retenue(option) if option else nullcontext():
                self.assertEqual(self._vues(), ([], None, []))
                self.assertEqual(self._lecteurs_du_devis(), (None, None, None))

    def test_b73_d4_une_strategie_saisie_sans_produit_ne_ramene_pas_la_batterie_de_l_option_sans(self):
        self._lier_un_devis_avec_batterie()
        enregistrer_entree(self.calepinage, {'batterie': {'strategie': 'autoconso'}})
        with self._conception_retenue('sans'):
            self.assertEqual(self._vues(), ([], None, []))
        with self._conception_retenue('avec'):
            self.assertEqual(self._vues()[0], [('Marque Pack 10 kWh', 2)])

    def test_b73_d4_equipements_etape_electrique_et_export_montrent_tout_le_parc_retenu(self):
        """2 × 10 kWh et 3 × 5 kWh vendus : les trois lecteurs montrent les deux modèles, 35 kWh ; aucun n'en montre
        avec l'option « sans ». Une désignation sans nombre prend les unités de SA ligne."""
        from apps.calepinage.services.batterie_du_dossier import batterie_resolue

        pack_de_5 = self._pack_de_5()
        self._lier_un_devis_avec_batterie((pack_de_5, '3'))
        with self._conception_retenue('avec'):
            servie, candidate, exportee = self._lecteurs_du_devis()
        nom = '2 × Pack 10 kWh + 3 × Pack 5 kWh'
        self.assertEqual(candidate, {
            'produit_id': self.batterie.pk, 'designation': nom, 'packs': 5,
            'lignes': [{'produit_id': self.batterie.pk, 'packs': 2}, {'produit_id': pack_de_5.pk, 'packs': 3}]})
        for bloc in (servie, exportee):
            self.assertEqual((bloc['designation'], bloc['quantite']), (nom, 5.0))
            self.assertEqual(sum(li['quantite'] * float(li['specs']['kwh_nominal']) for li in bloc['lignes']), 35.0)
            # La capacité diffère d'un modèle à l'autre : jamais celle d'un seul donnée pour le parc.
            self.assertNotIn('kwh_nominal', bloc['specs'])
        with self._conception_retenue('sans'):
            self.assertEqual(self._lecteurs_du_devis(), (None, None, None))
        self.calepinage.refresh_from_db()
        designees = batterie_resolue(self.calepinage, {'batterie': {'produit': pack_de_5.pk}})[0]
        self.assertEqual([(li['produit'].pk, li['packs']) for li in designees], [(pack_de_5.pk, 3)])

    def test_p94_02_le_parc_simule_ne_depasse_pas_le_port_de_l_onduleur(self):
        """Deux fiches derrière un même port : les capacités s'additionnent, la puissance reste celle du port."""
        from apps.calepinage.services.batterie import specs_batterie
        from apps.calepinage.services.etapes import batterie as etape

        onduleur = Produit.objects.create(company=self.company, nom='Hybride', sku='P94-O', quantite_stock=1,
                                          prix_achat=Decimal('1'), prix_vente=Decimal('2'))
        FicheTechnique.objects.create(company=self.company, produit=onduleur, type_fiche='onduleur',
                                      ond_bat_max_charge_kw=6.0, ond_bat_max_decharge_kw=6.0)
        groupes = [{'groupe': produit.nom, 'packs': packs,
                    'specs': specs_batterie(produit, produit_onduleur=onduleur, nb_packs=packs)}
                   for produit, packs in ((self.batterie, 2), (self._pack_de_5(), 3))]
        self.assertEqual(etape._banque(etape._groupes_declares({'groupes': groupes})),
                         {'capacite_utile_kwh': 31.5, 'puissance_charge_kw': 6.0, 'puissance_decharge_kw': 6.0,
                          'rendement_ar_pct': 90.0})

    def test_b73_d2_un_accessoire_dont_le_nom_dit_batterie_n_est_pas_une_batterie(self):
        """Un support sans capacité ne masque ni les 20 kWh vendus ni leur simulation, et n'entre pas sous Stockage :
        article du catalogue ou ligne libre. Une fiche de batterie, un rôle déclaré ou une capacité lue dans le nom
        (la lecture du PDF) font une batterie ; « Batterie … » sans fiche reste une batterie dont la fiche manque."""
        def article(nom, fiche=None, **champs):
            produit = Produit.objects.create(company=self.company, nom=nom, sku=nom, prix_vente=Decimal('100'),
                                             quantite_stock=1, **champs)
            if fiche:
                FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche='batterie', **fiche)
            return produit

        devis = self._lier_un_devis_avec_batterie()
        socle = [('Marque Pack 10 kWh', 2)]
        for vendu in (article('Support batterie au sol'), 'Disjoncteur batterie',
                      article('Installation batterie')):
            ligne = LigneDevis.objects.create(
                devis=devis, produit=None if isinstance(vendu, str) else vendu, quantite=Decimal('1'),
                designation=getattr(vendu, 'nom', vendu), prix_unitaire=Decimal('100'), type_ligne='produit')
            with self.subTest(accessoire=ligne.designation):
                bordereau, schema, simulation = self._vues()
                self.assertEqual((bordereau, simulation), (socle, socle))
                self.assertEqual(schema['capacite_kwh'], 20.0)
            ligne.delete()
        for vendu, capacite in ((article('Rack batterie mural', FICHE_BATTERIE), 30.0),
                                (article('Pack batterie HV', role_devis='batterie'), None),
                                (article('Pack batterie 5 kWh'), None), (article('Batterie autre'), None)):
            ligne = LigneDevis.objects.create(devis=devis, produit=vendu, designation=vendu.nom, quantite=Decimal('1'),
                                              prix_unitaire=Decimal('100'), type_ligne='produit')
            with self.subTest(batterie=vendu.nom):
                bordereau, schema, _simulation = self._vues()
                self.assertEqual((len(bordereau), schema['capacite_kwh']), (2, capacite))
            ligne.delete()

    def test_p94_02_une_batterie_sans_fiche_la_simulation_le_dit(self):
        """Une ligne libre (sans produit) est au bordereau ; la simulation ne compte pas un parc dont elle ignore
        une partie : elle n'en choisit pas une en silence, la clé servie dit quoi faire."""
        from apps.calepinage.services.batterie_du_devis import GESTE_DESIGNER
        from apps.calepinage.services.ecart_devis import cles_ecart_devis

        devis = self._lier_un_devis_avec_batterie()
        LigneDevis.objects.create(devis=devis, designation='Batterie de récupération', quantite=Decimal('1'),
                                  prix_unitaire=Decimal('100'), type_ligne='produit')
        bordereau, schema, simulation = self._vues()
        self.assertEqual((bordereau, simulation),
                         ([('Marque Pack 10 kWh', 2), ('Batterie de récupération', 1)], []))
        self.assertIsNone(schema['capacite_kwh'])  # jamais un total partiel
        calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        blocs = {'autoconsommation': {'taux_couverture': 0.5}, 'batterie': None}
        self.assertEqual(cles_ecart_devis(calepinage, None, blocs=blocs)['batterie_du_devis_non_simulee']['geste'],
                         GESTE_DESIGNER)
