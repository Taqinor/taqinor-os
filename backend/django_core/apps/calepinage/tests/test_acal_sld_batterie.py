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

    def _lier_un_devis_avec_batterie(self):
        """Le devis lié vend la batterie ; rien n'est déclaré dans l'entrée électrique."""
        devis = Devis.objects.create(
            company=self.company, client=self.client_a, reference='DEV-P96-01')
        LigneDevis.objects.create(
            devis=devis, produit=self.batterie, designation=self.batterie.nom,
            quantite=Decimal('2'), prix_unitaire=Decimal('100'), type_ligne='produit')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(devis_id=devis.pk)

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
                                  if li['categorie'] == 'Stockage'], [('Pack 10 kWh', 2)] if attendue else [])
                for dessin in (embarque, seul):
                    blocs = [b for b in dessin['blocs'] if b['clef'] == 'batterie']
                    self.assertEqual(len(blocs), int(attendue))
                    self.assertEqual('Stockage' in dessin['svg'], attendue)
                    if attendue:
                        self.assertIn('Pack 10 kWh', blocs[0]['titre'])
                        self.assertIn('20,0 kWh', blocs[0]['sous_titre'])  # 2 packs de 10 kWh nominaux
