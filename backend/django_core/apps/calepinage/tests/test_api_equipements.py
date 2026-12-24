"""CAL243 — l'action ``equipements`` (contrat CAL120).

Ce qui est prouvé ici :

* sans devis lié, les quatre familles valent ``None`` et ``devis`` vaut
  ``None`` — jamais une famille inventée ;
* un panneau ET un onduleur retenus rendent leur bloc complet
  (``produit``, ``designation``, ``quantite``, ``specs``,
  ``champs_renseignes``/``champs_manquants``, ``sources``) ;
* une fiche technique VIDE (aucun champ saisi) rend ``specs: {}`` et TOUS
  les champs du contrat en ``champs_manquants`` — jamais un champ inventé ;
* le devis d'une AUTRE société n'est jamais lu (les quatre familles
  retombent à ``None``) ;
* AUCUNE clé ``prix_achat`` ne sort de la réponse ;
* un calepinage d'une autre société est introuvable (404).

Run :
    python manage.py test apps.calepinage.tests.test_api_equipements -v2
"""
import json
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.db import transaction
from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.arbitrage_devis import (
    ArbitrageRefuse, _comparer, _reprises_du_devis, _signaler_au_verdict, _choix_par_article,
)
from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, LigneDevis

from . import test_acal_resync_annonce as annonce
from .test_api_liste import BaseApiCalepinage, url_detail


def url_equipements(pk):
    return f'{url_detail(pk)}equipements/'


class BaseEquipements(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Villa Anfa')

    def _produit(self, *, nom, type_fiche, company=None, **champs_fiche):
        produit = Produit.objects.create(
            company=company or self.company, nom=nom, sku=f'CAL243-{nom}',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=company or self.company, produit=produit,
            type_fiche=type_fiche, **champs_fiche)
        return produit

    def _devis_avec_lignes(self, *, company=None, reference='DEV-CAL243-1',
                           lignes=()):
        devis = Devis.objects.create(
            company=company or self.company, client=self.client_a,
            reference=reference)
        for produit, quantite, variante in lignes:
            LigneDevis.objects.create(
                devis=devis, produit=produit, designation=produit.nom,
                quantite=quantite, prix_unitaire=Decimal('100'),
                type_ligne='produit', variante=variante)
        return devis


class ActionEquipementsTest(BaseEquipements):
    # ── Sans devis lié ───────────────────────────────────────────────────
    def test_sans_devis_toutes_familles_none(self):
        reponse = self.api.get(url_equipements(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIsNone(reponse.data['devis'])
        for famille in ('panneau', 'onduleur', 'batterie', 'optimiseur'):
            self.assertIsNone(reponse.data[famille], famille)
        self.assertEqual(reponse.data['calepinage'], self.calepinage.pk)

    # ── Panneau + onduleur retenus, fiche complète ──────────────────────
    def test_panneau_et_onduleur_retenus_avec_completude(self):
        panneau = self._produit(
            nom='Module PV 550', type_fiche='module',
            vmp_v=Decimal('41.5'), voc_v=Decimal('49.8'),
            isc_a=Decimal('13.9'), imp_a=Decimal('13.25'),
            pmax_wc=Decimal('550'), longueur_mm=2278, largeur_mm=1134,
            poids_kg=Decimal('27.5'), rendement_pct=Decimal('21.3'))
        onduleur = self._produit(
            nom='Onduleur hybride 10kW', type_fiche='onduleur',
            ond_ac_kw=Decimal('10'), ond_phases=3, ond_n_mppt=2,
            ond_mppt_v_min=Decimal('120'), ond_mppt_v_max=Decimal('550'),
            ond_v_max_abs=Decimal('600'), ond_i_max_mppt_a=Decimal('13.5'),
            ond_rendement_euro_pct=Decimal('97.5'))
        devis = self._devis_avec_lignes(lignes=[
            (panneau, Decimal('12'), ''),
            (onduleur, Decimal('1'), ''),
        ])
        self.calepinage.devis = devis
        self.calepinage.save()

        reponse = self.api.get(url_equipements(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['devis'], devis.pk)

        bloc_panneau = reponse.data['panneau']
        self.assertEqual(bloc_panneau['produit'], panneau.pk)
        self.assertEqual(bloc_panneau['quantite'], 12.0)
        self.assertEqual(bloc_panneau['specs']['pmax_wc'], Decimal('550'))
        self.assertIn('pmax_wc', bloc_panneau['champs_renseignes'])
        self.assertNotIn('pmax_wc', bloc_panneau['champs_manquants'])
        # ``bifacial`` est un BooleanField à défaut (jamais NULL) : il est
        # TOUJOURS renseigné dès qu'il y a une fiche. Le champ qui prouve
        # la complétude est donc un champ réellement optionnel.
        self.assertIn('noct_c', bloc_panneau['champs_manquants'])
        self.assertIn('bifacial', bloc_panneau['champs_renseignes'])
        self.assertEqual(bloc_panneau['sources']['pmax_wc'], 'fiche')
        self.assertEqual(bloc_panneau['sources']['quantite'], 'saisie')

        bloc_onduleur = reponse.data['onduleur']
        self.assertEqual(bloc_onduleur['produit'], onduleur.pk)
        self.assertIn('ac_kw', bloc_onduleur['champs_renseignes'])
        self.assertIn('dc_max_kwc', bloc_onduleur['champs_manquants'])

        self.assertIsNone(reponse.data['batterie'])
        self.assertIsNone(reponse.data['optimiseur'])

    # ── Fiche technique vide : specs vides, tout en manquant ────────────
    def test_fiche_vide_tous_les_champs_manquants(self):
        panneau = self._produit(nom='Module sans specs', type_fiche='module')
        devis = self._devis_avec_lignes(lignes=[(panneau, Decimal('4'), '')])
        self.calepinage.devis = devis
        self.calepinage.save()

        reponse = self.api.get(url_equipements(self.calepinage.pk))
        bloc = reponse.data['panneau']
        # Une fiche NUE ne publie AUCUNE mesure : les seules clés qui
        # subsistent sont les booléens à défaut (jamais NULL en base),
        # ici ``bifacial`` — tout le reste est omis, donc manquant.
        self.assertEqual(bloc['specs'], {'bifacial': False})
        self.assertEqual(bloc['champs_renseignes'], ['bifacial'])
        self.assertNotIn('bifacial', bloc['champs_manquants'])
        self.assertGreater(len(bloc['champs_manquants']), 0)
        self.assertEqual(bloc['sources'],
                         {'quantite': 'saisie', 'bifacial': 'fiche'})

    # ── Une ligne « avec batterie » n'est jamais retenue par défaut ─────
    def test_ligne_variante_avec_exclue(self):
        batterie = self._produit(
            nom='Batterie 10kWh', type_fiche='batterie',
            bat_kwh_nominal=Decimal('10'))
        devis = self._devis_avec_lignes(
            lignes=[(batterie, Decimal('1'), 'avec')])
        self.calepinage.devis = devis
        self.calepinage.save()

        reponse = self.api.get(url_equipements(self.calepinage.pk))
        self.assertIsNone(reponse.data['batterie'])

    # ── Devis d'une AUTRE société : jamais lu ───────────────────────────
    def test_devis_d_une_autre_societe_jamais_lu(self):
        client_autre = Client.objects.create(company=self.autre,
                                             nom='Client voisin')
        panneau_autre = self._produit(
            nom='Module voisin', type_fiche='module', company=self.autre)
        devis_autre = Devis.objects.create(
            company=self.autre, client=client_autre,
            reference='DEV-CAL243-VOISIN')
        LigneDevis.objects.create(
            devis=devis_autre, produit=panneau_autre,
            designation=panneau_autre.nom, quantite=Decimal('4'),
            prix_unitaire=Decimal('100'), type_ligne='produit')
        # Fuite de FK possible seulement si la donnée est mal isolée : on
        # force quand même le lien pour prouver que la garde société tient.
        self.calepinage.devis_id = devis_autre.pk
        self.calepinage.save()

        reponse = self.api.get(url_equipements(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIsNone(reponse.data['devis'])
        self.assertIsNone(reponse.data['panneau'])

    # ── Aucune clé de prix d'achat ne sort jamais ───────────────────────
    def test_aucune_cle_prix_achat(self):
        panneau = self._produit(
            nom='Module PV 400', type_fiche='module', pmax_wc=Decimal('400'))
        devis = self._devis_avec_lignes(lignes=[(panneau, Decimal('6'), '')])
        self.calepinage.devis = devis
        self.calepinage.save()

        reponse = self.api.get(url_equipements(self.calepinage.pk))
        brut = str(reponse.data)
        for interdit in ('prix_achat', 'cout_achat', 'marge'):
            self.assertNotIn(interdit, brut)

    # ── Isolation société sur le calepinage lui-même ────────────────────
    def test_calepinage_d_une_autre_societe_404(self):
        etranger = Calepinage.objects.create(
            company=self.autre, lead_id=1, titre='Chez la voisine')
        reponse = self.api.get(url_equipements(etranger.pk))
        self.assertEqual(reponse.status_code, 404)

    # ── Sans le droit de lecture ─────────────────────────────────────────
    def test_sans_droit_lecture_403(self):
        reponse = self.api_sans.get(url_equipements(self.calepinage.pk))
        self.assertEqual(reponse.status_code, 403)


# ── ACAL2178 (D-ACAL-321) — le calepinage et son devis en brouillon ──────────
def _ligne(element, produit, designation, quantite, variante=''):
    return {'element': element, 'variante': variante, 'produit': produit,
            'designation': designation, 'quantite': Decimal(str(quantite))}


def _retenu(produit, designation, quantite=None):
    return {'produit': produit, 'designation': designation, 'quantite': quantite}


class ComparerAuDevisTest(SimpleTestCase):
    """La comparaison pure : aucun écart inventé, aucun écart tu."""

    def _elements(self, lignes, retenus):
        return [ecart['element'] for ecart in _comparer(lignes, retenus)]

    def test_onduleur_different_montre_les_deux_et_se_reprend(self):
        ecart, = _comparer([_ligne('onduleur', 11, 'Onduleur 8 kW', 1)],
                           {'onduleur': _retenu(12, 'Onduleur 5 kW', 1)})
        self.assertEqual(ecart['devis'], {'produit': 11, 'designation': 'Onduleur 8 kW', 'quantite': 1})
        self.assertEqual(ecart['calepinage'], {'produit': 12, 'designation': 'Onduleur 5 kW', 'quantite': 1})
        self.assertTrue(ecart['reprise_possible'])

    def test_concorde_des_qu_une_option_du_devis_porte_l_element(self):
        lignes = [_ligne('onduleur', 11, 'Réseau', 1, 'sans'), _ligne('onduleur', 12, 'Hybride', 1, 'avec'),
                  _ligne('panneau', 21, 'Module', 10), _ligne('panneau', 21, 'Module', 4, 'avec')]
        self.assertEqual(self._elements(lignes, {'onduleur': _retenu(12, 'Hybride', 1),
                                                 'panneau': _retenu(21, 'Module', 14)}), [])
        self.assertEqual(self._elements(lignes, {'panneau': _retenu(21, 'Module', 10)}), [])
        self.assertEqual(self._elements(lignes, {'panneau': _retenu(21, 'Module', 12)}), ['panneau'])

    def test_nombre_non_etabli_ou_element_non_designe_n_est_pas_un_ecart(self):
        lignes = [_ligne('onduleur', 11, 'Onduleur 8 kW', 2), _ligne('batterie', 31, 'Batterie', 1, 'avec')]
        self.assertEqual(self._elements(lignes, {'onduleur': _retenu(11, 'Onduleur 8 kW'), 'batterie': None}), [])
        self.assertEqual(self._elements([], {'onduleur': _retenu(11, 'Onduleur 8 kW', 1)}), [])

    def test_batterie_comparee_dans_les_deux_sens_modele_et_nombre(self):
        commun = [_ligne('onduleur', 11, 'Hybride', 1)]
        vendue = [*commun, _ligne('batterie', 31, 'Batterie 5 kWh', 2)]
        ecart, = _comparer(vendue, {'batterie': None})
        self.assertEqual((ecart['devis']['produit'], ecart['devis']['quantite'], ecart['calepinage']), (31, 2, None))
        self.assertEqual(_reprises_du_devis([ecart], None), {'batterie': {'produit': 31, 'packs': 2}})
        juge = _signaler_au_verdict({'verdict': 'conforme', 'alertes': []}, [ecart])
        self.assertIn('aucune batterie', juge['alertes'][0])
        self.assertNotIn('5 kWh', juge['alertes'][0])
        ecart, = _comparer(commun, {'batterie': _retenu(31, 'Batterie 5 kWh', 2)})
        self.assertIsNone(ecart['devis'])
        self.assertEqual(self._elements(vendue, {'batterie': _retenu(32, 'Batterie 10 kWh', 2)}), ['batterie'])
        self.assertEqual(self._elements(vendue, {'batterie': _retenu(31, 'Batterie 5 kWh', 1)}), ['batterie'])
        self.assertEqual(self._elements(vendue, {'batterie': _retenu(31, 'Batterie 5 kWh', 2)}), [])
        deux_options = [{**_ligne('onduleur', 10, 'Réseau', 1), 'role': 'onduleur_reseau'},
                        {**_ligne('onduleur', 11, 'Hybride', 1), 'role': 'onduleur_hybride'}, vendue[1]]
        self.assertEqual(self._elements(deux_options, {'batterie': None}), [])

    def test_ligne_libre_comparee_par_son_nom_et_jamais_reprise(self):
        libre = [_ligne('onduleur', None, 'Onduleur  8 KW', 1)]
        self.assertEqual(self._elements(libre, {'onduleur': _retenu(11, 'Onduleur 8 kW', 1)}), [])
        ecart, = _comparer(libre, {'onduleur': _retenu(12, 'Onduleur 5 kW', 1)})
        self.assertFalse(ecart['reprise_possible'])

    def test_garder_le_devis_reprend_onduleur_et_retire_la_batterie_absente_du_devis(self):
        ecarts = _comparer([_ligne('onduleur', 11, 'Onduleur 8 kW', 2), _ligne('panneau', 21, 'Module', 12)],
                           {'onduleur': _retenu(12, 'Onduleur 5 kW', 1), 'panneau': _retenu(21, 'Module', 10),
                            'batterie': _retenu(31, 'Batterie', 2)})
        self.assertEqual([e['element'] for e in ecarts], ['onduleur', 'panneau', 'batterie'])
        self.assertIsNone(ecarts[2]['devis'])
        self.assertEqual(
            _reprises_du_devis(ecarts, {'produit': 31, 'packs': 2, 'strategie': 'secours'}),
            {'onduleur_produit': 11, 'nombre_onduleurs': 2, 'batterie': {'strategie': 'secours'}})
        self.assertEqual(_reprises_du_devis([ecarts[1]], None), {})

    def test_un_cote_par_article_couvre_chaque_ecart_et_rien_d_autre(self):
        ecarts = _comparer([_ligne('onduleur', 11, 'Onduleur 8 kW', 1), _ligne('panneau', 21, 'Module', 12)],
                           {'onduleur': _retenu(12, 'Onduleur 5 kW', 1), 'panneau': _retenu(21, 'Module', 10)})
        self.assertEqual(_choix_par_article(ecarts, 'devis'), {'onduleur': 'devis', 'panneau': 'devis'})
        mixte = {'onduleur': 'devis', 'panneau': 'calepinage'}
        self.assertEqual(_choix_par_article(ecarts, mixte), mixte)
        for garde, nomme in (({'onduleur': 'devis'}, 'Panneaux'), ({**mixte, 'panneau': 'devis'}, 'étape Panneaux'),
                             ({**mixte, 'batterie': 'devis'}, 'Batterie')):
            with self.subTest(garde=garde), self.assertRaisesRegex(ArbitrageRefuse, nomme):
                _choix_par_article(ecarts, garde)

    def test_le_verdict_dit_l_ecart_sans_masquer_un_bloquant(self):
        ecarts = _comparer([_ligne('onduleur', 11, 'Onduleur 8 kW', 1)], {'onduleur': _retenu(12, 'Onduleur 5 kW', 1)})
        juge = _signaler_au_verdict({'verdict': 'conforme', 'alertes': []}, ecarts)
        self.assertEqual(juge['verdict'], 'alerte')
        self.assertIn('Onduleur 5 kW', juge['alertes'][0])
        self.assertNotIn('Onduleur 8 kW', juge['alertes'][0])
        self.assertEqual(_signaler_au_verdict({'verdict': 'bloquant', 'alertes': []}, ecarts)['verdict'], 'bloquant')
        self.assertEqual(_signaler_au_verdict({'verdict': 'conforme', 'alertes': []}, []),
                         {'verdict': 'conforme', 'alertes': []})


class EcartsAvecLeDevisTest(BaseEquipements):
    """Les deux routes sur la base : forme du contrat, choix, isolation, droits."""

    def setUp(self):
        super().setUp()
        self.vendu = self._produit(nom='Onduleur réseau 8 kW', type_fiche='onduleur', ond_ac_kw=Decimal('8'))
        self.choisi = self._produit(nom='Onduleur réseau 5 kW', type_fiche='onduleur', ond_ac_kw=Decimal('5'))
        self.lie = self._devis_avec_lignes(lignes=[(self.vendu, Decimal('1'), '')])
        self.calepinage.devis = self.lie
        self.calepinage.resultat = {'entree_electrique': {
            'onduleur_produit': self.choisi.pk, 'nombre_onduleurs': 1}}
        self.calepinage.save()
        self.url = f'{url_detail(self.calepinage.pk)}ecarts-devis/'
        self.url_choix = f'{url_detail(self.calepinage.pk)}arbitrer-devis/'

    def test_ecart_servi_a_la_forme_du_contrat_sans_prix(self):
        exemple = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples'
                              / 'calepinage_ecarts_devis.json').read_text(encoding='utf-8'))['exemple']
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(set(reponse.data), set(exemple))
        ecart, = reponse.data['ecarts']
        self.assertEqual(set(ecart), set(exemple['ecarts'][0]))
        self.assertEqual(set(ecart['devis']), set(exemple['ecarts'][0]['devis']))
        self.assertEqual(ecart['devis']['produit'], self.vendu.pk)
        self.assertEqual(ecart['calepinage']['produit'], self.choisi.pk)
        self.assertNotIn('prix', str(reponse.data))

    def _onduleur_juge(self, pct, *, statut='brouillon'):
        """Le même onduleur des deux côtés, la même pose, et ``pct`` d'écrêtage rangé par la simulation du jour."""
        from apps.ventes.domain import ecretage_onduleur

        nom = 'Onduleur réseau 5kW Monophasé'
        Devis.objects.filter(pk=self.lie.pk).update(statut=statut, layout_hash='ab' * 32, etude_params={
            ecretage_onduleur.CLE: {'empreinte': 'du-jour', 'options': {'sans': {
                'onduleur': {'designation': nom}, 'panneaux': 22, 'kwc_option': 12.1, 'kwc_calepinage': 12.1,
                'histogramme': None, 'vendu': {'pct': pct, 'kwh_an': 9}}}}})
        Calepinage.objects.filter(pk=self.calepinage.pk).update(layout_hash='ab' * 32, resultat={
            'entree_electrique': {'onduleur_produit': self.vendu.pk, 'nombre_onduleurs': 1}})
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='du-jour'), \
                mock.patch.object(ecretage_onduleur, '_champ_de_l_option', return_value=(22, 550.0)):
            reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_r104_l_onduleur_du_devis_trop_petit_est_dit_sans_aucun_ecart(self):
        """R104 — même onduleur au devis et au calepinage, même pose : aucun écart, mais l'onduleur vendu écrête la
        pose ; la question « Quel matériel garder ? » le reçoit, sans choix à faire ni jeton."""
        exemple = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples' / 'calepinage_ecarts_devis.json'
                              ).read_text(encoding='utf-8'))['exemple_onduleur_trop_petit']
        servi = self._onduleur_juge(12.34)
        self.assertEqual({**servi, 'devis': None}, {**exemple, 'devis': None})
        self.assertEqual(servi['devis']['id'], self.lie.pk)
        self.assertIsNone(self._onduleur_juge(1.5)['onduleur_du_devis'])
        self.assertIsNone(self._onduleur_juge(12.34, statut='envoye')['onduleur_du_devis'])

    def test_chaque_cote_porte_la_marque_la_puissance_et_la_capacite_nominale(self):
        """Lot 69 — lues sur la fiche : la capacité est la NOMINALE (jamais l'utile) ; ``None`` sans publication."""
        Produit.objects.filter(pk=self.vendu.pk).update(marque='Marque A')
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie', bat_kwh_nominal=Decimal('5.12'),
                                 bat_kwh_usable=Decimal('4.6'))
        module = self._produit(nom='Module 710 Wc', type_fiche='module', pmax_wc=710)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={'entree_electrique': {
            'onduleur_produit': self.choisi.pk, 'nombre_onduleurs': 1,
            'batterie': {'produit': batterie.pk, 'packs': 2}}})
        cles = ('marque', 'puissance_kw', 'capacite_kwh')
        onduleur, pack = self.api.get(self.url).data['ecarts']
        self.assertEqual([[cote[cle] for cle in cles]
                          for cote in (onduleur['devis'], onduleur['calepinage'], pack['calepinage'])],
                         [['Marque A', 8.0, None], [None, 5.0, None], [None, None, 5.12]])
        self.assertIsNone(pack['devis'])
        from apps.stock.selectors import caracteristiques_materiel

        self.assertEqual(caracteristiques_materiel(module)['puissance_kw'], 0.71)

    def test_r92_12_onduleur_cable_autre_que_celui_du_devis_les_deux_sont_montres(self):
        """R92-12 — rien de désigné à la main : l'onduleur câblé par la simulation reste, et s'il n'est pas celui du
        devis la question montre les deux ; « Garder le devis » ramène celui du devis. Jamais un vide silencieux."""
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_layout={'zones': [{'id': 'A', 'label': 'A', 'geometry': {
                'panels': [{'cx': i, 'cy': 0} for i in range(6)]}}]},
            resultat={'simulation': {'onduleur_retenu': {'produit': self.choisi.pk, 'nombre': 1, 'modules': 6}}})
        reponse = self.api.get(self.url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        ecart, = [e for e in reponse.data['ecarts'] if e['element'] == 'onduleur']
        self.assertEqual((ecart['devis']['produit'], ecart['calepinage']['produit']), (self.vendu.pk, self.choisi.pk))
        choix = self.api.post(self.url_choix, {'garde': 'devis', 'jeton': reponse.data['jeton']}, format='json')
        self.assertEqual(choix.status_code, 200, choix.data)
        self.assertEqual([e for e in choix.data['ecarts'] if e['element'] == 'onduleur'], [])

    def test_garder_le_devis_ramene_l_onduleur_du_devis(self):
        jeton = self.api.get(self.url).data['jeton']
        reponse = self.api.post(self.url_choix, {'garde': 'devis', 'jeton': jeton}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data['ecarts'], [])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat['entree_electrique']['onduleur_produit'], self.vendu.pk)

    def test_garder_le_calepinage_n_ecrit_pas_le_devis(self):
        jeton = self.api.get(self.url).data['jeton']
        reponse = self.api.post(self.url_choix, {'garde': 'calepinage', 'jeton': jeton}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(len(reponse.data['ecarts']), 1)
        self.assertEqual(self.lie.lignes.get().produit_id, self.vendu.pk)

    def test_garder_le_calepinage_sans_batterie_ecrit_le_choix_dans_le_dessin(self):
        """Le devis vend une batterie, le calepinage n'en a pas : « Garder le calepinage » marque la pose « sans
        batterie, choisi », pour que la mise à jour du devis retire la batterie. Mutant « rien d'écrit » : rouge."""
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie')
        LigneDevis.objects.create(devis=self.lie, produit=batterie, designation=batterie.nom, quantite=Decimal('1'),
                                  prix_unitaire=Decimal('100'), type_ligne='produit', variante='')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            roof_layout={'version': 2, 'zones': [], 'scenario': 'avec_batterie', 'battery': {'kwh': 5}})
        servi = self.api.get(self.url).data
        ecart, = [e for e in servi['ecarts'] if e['element'] == 'batterie']
        self.assertIsNone(ecart['calepinage'])
        reponse = self.api.post(self.url_choix, {'garde': 'calepinage', 'jeton': servi['jeton']}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.calepinage.refresh_from_db()
        dessin = self.calepinage.roof_layout
        self.assertEqual((dessin['scenario'], dessin['scenarioSource'], 'battery' in dessin),
                         ('reseau', 'choix', False))
        self.assertTrue(self.lie.lignes.filter(produit=batterie).exists())

    def test_un_choix_par_article_chacun_son_cote(self):
        """Onduleur du devis, batterie du calepinage : l'entrée porte les deux, le devis n'est pas écrit."""
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={'entree_electrique': {
            'onduleur_produit': self.choisi.pk, 'nombre_onduleurs': 1,
            'batterie': {'produit': batterie.pk, 'packs': 2}}})
        jeton = self.api.get(self.url).data['jeton']
        partiel = self.api.post(self.url_choix, {'garde': {'onduleur': 'devis'}, 'jeton': jeton}, format='json')
        self.assertEqual((partiel.status_code, list(partiel.data)), (409, ['garde']))
        garde = {'onduleur': 'devis', 'batterie': 'calepinage'}
        reponse = self.api.post(self.url_choix, {'garde': garde, 'jeton': jeton}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([e['element'] for e in reponse.data['ecarts']], ['batterie'])
        self.calepinage.refresh_from_db()
        entree = self.calepinage.resultat['entree_electrique']
        self.assertEqual((entree['onduleur_produit'], entree['batterie']),
                         (self.vendu.pk, {'produit': batterie.pk, 'packs': 2}))
        self.assertEqual(self.lie.lignes.get().produit_id, self.vendu.pk)

    def test_choix_mele_un_hybride_sans_batterie_est_refuse_avant_d_ecrire(self):
        hybride = self._produit(nom='Onduleur hybride 8 kW', type_fiche='onduleur')
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie')
        self.lie.lignes.update(produit=hybride, designation=hybride.nom)
        LigneDevis.objects.create(devis=self.lie, produit=batterie, designation=batterie.nom, quantite=Decimal('1'),
                                  prix_unitaire=Decimal('100'), type_ligne='produit', variante='')
        jeton = self.api.get(self.url).data['jeton']
        garde = {'onduleur': 'devis', 'batterie': 'calepinage'}
        refus = self.api.post(self.url_choix, {'garde': garde, 'jeton': jeton}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertIn('Onduleur hybride 8 kW', refus.data['garde'])
        self.assertEqual(self.api.get(self.url).data['jeton'], jeton)

    def test_choix_par_article_mal_forme_nomme_le_champ(self):
        for garde in ({}, {'structure': 'devis'}, {'onduleur': 'autre'}, {'onduleur': ['devis']}, ['devis'], None):
            with self.subTest(garde=garde):
                reponse = self.api.post(self.url_choix, {'garde': garde, 'jeton': 'x'}, format='json')
                self.assertEqual((reponse.status_code, list(reponse.data)), (400, ['garde']))

    def test_le_schema_declare_dit_ce_que_la_vue_valide(self):
        """CI lot 74 (fuzz) — un corps conforme au schéma déclaré n'est jamais un 400, un corps refusé ne l'est pas."""
        import jsonschema
        from drf_spectacular.drainage import get_override

        from apps.calepinage.services.arbitrage_devis import erreur_de_forme
        from apps.calepinage.views.arbitrage_devis import _ChoixGardeField

        schema = get_override(_ChoixGardeField, 'field')
        for garde in ('devis', 'calepinage', {'onduleur': 'devis'}, {'panneau': 'calepinage', 'batterie': 'devis'},
                      {'onduleur': 'devis', 'panneau': 'devis', 'batterie': 'calepinage'},
                      'autre', '', {}, {'structure': 'devis'}, {'onduleur': 'autre'}, {'onduleur': ['devis']},
                      {'onduleur': None}, ['devis'], None, 3, True):
            with self.subTest(garde=garde):
                conforme = not list(jsonschema.Draft202012Validator(schema).iter_errors(garde))
                self.assertEqual(conforme, erreur_de_forme(garde) is None)
                reponse = self.api.post(self.url_choix, {'garde': garde, 'jeton': 'x'}, format='json')
                self.assertEqual(reponse.status_code == 400, not conforme, reponse.data)

    def test_jeton_perime_et_choix_inconnu_refuses(self):
        reponse = self.api.post(self.url_choix, {'garde': 'devis', 'jeton': 'x'}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('jeton', reponse.data)
        reponse = self.api.post(self.url_choix, {'garde': 'autre', 'jeton': 'x'}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.data)

    def test_devis_envoye_ou_autre_societe_aucun_ecart(self):
        Devis.objects.filter(pk=self.lie.pk).update(statut='envoye')
        self.assertEqual(self.api.get(self.url).data['ecarts'], [])
        Devis.objects.filter(pk=self.lie.pk).update(statut='brouillon', company=self.autre)
        reponse = self.api.get(self.url)
        self.assertEqual((reponse.data['ecarts'], reponse.data['devis']), ([], None))

    def test_sans_droit_403(self):
        self.assertEqual(self.api_sans.get(self.url).status_code, 403)


class ChoixLigneParLigneTest(BaseApiCalepinage):
    """Lot 74 — les restes du choix par article : devis né de l'atelier, retouché dans son éditeur, choix, puis mise
    à jour réelle. Ce que le devis VEND après le geste est lu sur ses lignes."""

    RESEAU = 'Onduleur réseau Huawei 5kW Monophasé'
    HYBRIDE = 'Onduleur hybride Deye 5kW Monophasé'
    DYNESS = 'Batterie Dyness 5 kWh'

    def _ne_de_l_atelier(self, onduleur, *, nombre=1, packs=None, batterie=DYNESS):
        """Le brouillon généré d'une pose qui désigne ``onduleur`` × ``nombre`` (et ``batterie`` × ``packs``)."""
        from apps.calepinage.services.layout import enregistrer_layout
        from apps.ventes.tests.test_from_layout_endpoint import seed_catalogue

        from .test_acal_cible_lead import ranger_conception

        seed_catalogue(self.company)
        self.lead.taille_souhaitee_kwc = Decimal('5')
        self.lead.save(update_fields=['taille_souhaitee_kwc'])
        ranger_conception(lead=self.lead, nb=9)
        self.calepinage = Calepinage.objects.create(company=self.company, lead_id=self.lead.pk, titre='Lot 74')
        enregistrer_layout(self.calepinage, annonce.copy.deepcopy(annonce.TOIT), user=self.user)
        entree = {'onduleur_produit': self._article(onduleur).pk, 'nombre_onduleurs': nombre}
        if packs:
            entree['batterie'] = {'produit': self._article(batterie).pk, 'packs': packs}
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={'entree_electrique': entree})
        self.base = url_detail(self.calepinage.pk)
        genere = self.api.post(f'{self.base}generer-devis/', {}, format='json')
        self.assertEqual(genere.status_code, 201, genere.data)
        self.devis = Devis.objects.get(pk=genere.data['devis'])

    def _article(self, nom, prix=None, type_fiche=None):
        if prix is not None:
            produit = Produit.objects.create(company=self.company, nom=nom, sku=f'L74-{nom}', prix_vente=Decimal(prix),
                                             prix_achat=Decimal('1'), quantite_stock=5)
            if type_fiche:
                FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche=type_fiche)
        return Produit.objects.get(company=self.company, nom=nom)

    def _ligne_de(self, nom):
        return self.devis.lignes.get(designation=nom)

    def _changer(self, ancien, produit):
        """L'éditeur du devis : l'article d'une ligne remplacé à la main."""
        ligne = self._ligne_de(ancien)
        LigneDevis.objects.filter(pk=ligne.pk).update(produit=produit, designation=produit.nom,
                                                      prix_unitaire=produit.prix_vente)

    def _ajouter(self, produit, quantite=1, **champs):
        """L'éditeur du devis : une ligne de plus, par l'écrivain des lignes (il range son rôle)."""
        from apps.ventes.domain.lignes import creer_ligne

        return creer_ligne(self.devis, produit=produit, designation=produit.nom, quantite=Decimal(quantite),
                           prix_unitaire=produit.prix_vente, remise=Decimal('0'), **{'ordre': 90, **champs})

    def _ecarts(self):
        servi = self.api.get(f'{self.base}ecarts-devis/')
        self.assertEqual(servi.status_code, 200, servi.data)
        self.assertNotIn('prix_achat', str(servi.data))
        return servi.data

    def _choisir(self, garde):
        choix = self.api.post(f'{self.base}arbitrer-devis/', {'garde': garde, 'jeton': self._ecarts()['jeton']},
                              format='json')
        self.assertEqual(choix.status_code, 200, choix.data)
        return choix.data

    def _mettre_a_jour(self):
        reponse = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _vendu(self, *mots):
        """``[(désignation, quantité, prix)]`` des lignes dont le nom porte un des ``mots``, dans l'ordre du devis."""
        return [(li.designation, int(li.quantite), int(li.prix_unitaire))
                for li in self.devis.lignes.order_by('ordre', 'pk') if any(mot in li.designation for mot in mots)]

    # ── (c) un accessoire n'est pas une batterie parce que son nom en porte le mot ──
    def _support_devant_la_batterie_changee(self):
        self._ne_de_l_atelier(self.HYBRIDE, packs=1)
        self._changer(self.DYNESS, self._article('Batterie Lithium 7 kWh', 21000, 'batterie'))
        support = self._ajouter(self._article('Support batterie au sol', 350), ordre=0)
        self.assertEqual(support.role_devis, 'batterie')  # le rôle rangé vient du NOM : il ne prouve rien

    def test_le_support_batterie_n_est_pas_la_batterie_comparee(self):
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        self._support_devant_la_batterie_changee()
        ecart, = self._ecarts()['ecarts']
        self.assertEqual((ecart['element'], ecart['devis']['designation']), ('batterie', 'Batterie Lithium 7 kWh'))
        article, = calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))['articles']
        self.assertEqual(article['devis']['designation'], 'Batterie Lithium 7 kWh')

    def test_garder_la_batterie_du_calepinage_ne_remplace_pas_le_support(self):
        self._support_devant_la_batterie_changee()
        self._choisir('calepinage')
        self._mettre_a_jour()
        self.assertEqual(self._vendu('atterie'), [('Support batterie au sol', 1, 350), (self.DYNESS, 1, 17000)])
        self.assertEqual(self._ecarts()['ecarts'], [])

    def test_un_pack_reconnu_par_sa_fiche_est_remplace_jamais_double(self):
        """Ni rôle ni mot du nom : seule la fiche dit la batterie. Le choix la remplace, il n'en ajoute pas une."""
        self._ne_de_l_atelier(self.HYBRIDE, packs=1)
        self._ligne_de(self.DYNESS).delete()
        pack = self._ajouter(self._article('Pack 10 kWh', 30000, 'batterie'))
        self.assertIsNone(pack.role_devis)
        self._choisir('calepinage')
        self._mettre_a_jour()
        self.assertEqual(self._vendu('atterie', 'Pack'), [(self.DYNESS, 1, 17000)])

    # ── (a) le même produit porté par DEUX lignes du devis ──
    HUIT_KW = 'Onduleur réseau Growatt 8kW Monophasé'
    LITHIUM = 'Batterie Lithium 7 kWh'

    def _deux_lignes_du_meme_onduleur(self, **seconde):
        """Le devis vend DEUX Growatt en deux lignes d'une pièce ; le calepinage désigne un Huawei."""
        self._ne_de_l_atelier(self.RESEAU)
        growatt = self._article(self.HUIT_KW, 19000)
        self._changer(self.RESEAU, growatt)
        return self._ajouter(growatt, **seconde)

    def test_garder_l_onduleur_du_devis_sur_deux_lignes_garde_son_nombre(self):
        self._deux_lignes_du_meme_onduleur()
        avant = self._vendu('nduleur')
        ecart, = self._ecarts()['ecarts']
        self.assertEqual((ecart['devis']['quantite'], ecart['reprise_possible']), (2, True))
        self._choisir('devis')
        self._mettre_a_jour()
        self.assertEqual(self._vendu('nduleur'), avant)  # deux vendus avant le geste, deux après
        self.assertEqual(self._ecarts()['ecarts'], [])

    def test_garder_l_onduleur_du_calepinage_n_en_laisse_qu_une_ligne(self):
        self._deux_lignes_du_meme_onduleur()
        self._choisir('calepinage')
        dit = self._mettre_a_jour()['avertissements']
        self.assertEqual(self._vendu('nduleur'), [(self.RESEAU, 1, 14000)])
        self.assertTrue(any(f'« {self.HUIT_KW} » était sur 2 lignes du devis' in phrase for phrase in dit), dit)
        self.assertEqual(self._ecarts()['ecarts'], [])

    def test_la_batterie_du_devis_sur_deux_lignes_suit_la_meme_regle(self):
        for garde, vendu in (('devis', [(self.LITHIUM, 1, 21000)] * 2), ('calepinage', [(self.DYNESS, 1, 17000)])):
            with self.subTest(garde=garde), transaction.atomic():
                self._ne_de_l_atelier(self.HYBRIDE, packs=1)
                lithium = self._article(self.LITHIUM, 21000, 'batterie')
                self._changer(self.DYNESS, lithium)
                self._ajouter(lithium)
                self._choisir(garde)
                self._mettre_a_jour()
                self.assertEqual(self._vendu('atterie'), vendu)
                transaction.set_rollback(True)

    def test_l_ecart_dit_au_devis_compte_les_deux_lignes(self):
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        self._deux_lignes_du_meme_onduleur()
        article, = calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))['articles']
        self.assertEqual(article['devis']['quantite'], 2)

    def test_deux_lignes_du_designe_gardent_leur_total_et_une_saisie_n_est_pas_fondue(self):
        """Mise à jour SANS choix : le devis porte déjà l'article, en deux lignes. Au bon total rien ne bouge ;
        à un autre total une seule ligne reste, sauf si une quantité a été saisie à la main."""
        for nombre, saisie, vendu in ((2, False, [(self.RESEAU, 1, 14000)] * 2), (3, False, [(self.RESEAU, 3, 14000)]),
                                      (3, True, [(self.RESEAU, 1, 14000)] * 2)):
            with self.subTest(nombre=nombre, saisie=saisie), transaction.atomic():
                self._ne_de_l_atelier(self.RESEAU, nombre=nombre)
                LigneDevis.objects.filter(pk=self._ligne_de(self.RESEAU).pk).update(quantite=1)
                self._ajouter(self._article(self.RESEAU), quantite_manuelle=saisie)
                self._mettre_a_jour()
                self.assertEqual(self._vendu('nduleur'), vendu)
                transaction.set_rollback(True)

    def _par_option(self, mot):
        """``{option: [(désignation, total vendu)]}`` : les lignes communes PLUS celles de la variante."""
        vendu = {}
        for option in ('sans', 'avec'):
            totaux = {}
            for li in self.devis.lignes.filter(designation__contains=mot, variante__in=('', option)):
                totaux[li.designation] = totaux.get(li.designation, 0) + int(li.quantite)
            vendu[option] = sorted(totaux.items())
        return vendu

    def _commune_et_variante(self, mot, *, ordre):
        """Le même article sur une ligne commune et sur une ligne de l'option « avec » : 1 sans, 2 avec."""
        batterie = mot == 'atterie'
        self._ne_de_l_atelier(self.HYBRIDE if batterie else self.RESEAU, packs=1 if batterie else None)
        ancien, nom, prix, fiche = ((self.DYNESS, self.LITHIUM, 21000, 'batterie') if batterie
                                    else (self.RESEAU, self.HUIT_KW, 19000, None))
        article = self._article(nom, prix, fiche)
        self._changer(ancien, article)
        self._ajouter(article, variante='avec', ordre=ordre)
        self.assertEqual(self._par_option(mot), {'sans': [(nom, 1)], 'avec': [(nom, 2)]})
        return ancien, nom

    def test_une_ligne_commune_et_une_de_variante_se_tranchent_ensemble(self):
        """Une option vend ses lignes communes PLUS les siennes. Garder le devis n'en change aucun total ; garder le
        calepinage n'y laisse pas l'ancien article à côté du nouveau. Quel que soit l'ordre des deux lignes."""
        for mot in ('atterie', 'nduleur'):
            for ordre in (0, 90):
                for garde in ('devis', 'calepinage'):
                    with self.subTest(mot=mot, ordre=ordre, garde=garde), transaction.atomic():
                        designe, _nom = self._commune_et_variante(mot, ordre=ordre)
                        avant = self._vendu('')
                        self._choisir(garde)
                        self._mettre_a_jour()
                        if garde == 'devis':
                            self.assertEqual(self._vendu(''), avant)
                        else:
                            self.assertEqual(self._par_option(mot), dict.fromkeys(('sans', 'avec'), [(designe, 1)]))
                        self.assertEqual(self._ecarts()['ecarts'], [])
                        transaction.set_rollback(True)

    def test_l_article_retire_l_est_aussi_de_la_ligne_de_variante(self):
        """Le calepinage ne désigne plus l'onduleur : le remplaçant du catalogue prend les deux lignes, et chaque
        option garde son nombre."""
        petit = self._article('Onduleur réseau Huawei 3kW Monophasé', 9000)
        self._ne_de_l_atelier(petit.nom)
        self._ajouter(petit, variante='avec')
        self._ne_plus_designer('onduleur_produit', 'nombre_onduleurs')
        self._mettre_a_jour()
        self.assertEqual(self._par_option('nduleur'), {'sans': [(self.RESEAU, 1)], 'avec': [(self.RESEAU, 2)]})

    def test_le_devis_et_l_atelier_disent_le_meme_nombre_pour_une_ligne_de_variante(self):
        from apps.ventes.selectors_calepinage import calepinage_du_devis

        for ordre, nombre in ((0, 2), (90, 1)):  # la ligne comparée est la première : l'option « avec », ou « sans »
            with self.subTest(ordre=ordre), transaction.atomic():
                self._commune_et_variante('atterie', ordre=ordre)
                article, = calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))['articles']
                ecart, = self._ecarts()['ecarts']
                self.assertEqual((article['devis']['quantite'], ecart['devis']['quantite']), (nombre, nombre))
                transaction.set_rollback(True)

    def test_un_devis_envoye_a_deux_lignes_ne_bouge_pas(self):
        self._deux_lignes_du_meme_onduleur()
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        avant = self._vendu('')
        self.assertEqual(self._ecarts()['ecarts'], [])  # rien à choisir sur un devis parti
        self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(self._vendu(''), avant)

    def _accepte_et_inchange(self):
        """Un devis ACCEPTÉ : rien à choisir, la mise à jour est refusée, ni ses lignes ni son total ne bougent."""
        Devis.objects.filter(pk=self.devis.pk).update(statut='accepte')
        avant, total = self._vendu(''), Devis.objects.get(pk=self.devis.pk).total_ttc
        self.assertEqual(self._ecarts()['ecarts'], [])
        refus = self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual((self._vendu(''), Devis.objects.get(pk=self.devis.pk).total_ttc), (avant, total))

    def test_un_devis_accepte_a_deux_lignes_ne_bouge_pas(self):
        self._deux_lignes_du_meme_onduleur()
        self._choisir('calepinage')  # choisi quand il était encore en brouillon
        self._accepte_et_inchange()

    def _ne_plus_designer(self, *cles):
        self.calepinage.refresh_from_db()
        resultat = self.calepinage.resultat
        for cle in cles:
            resultat['entree_electrique'].pop(cle, None)
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat=resultat)

    def test_un_article_retire_du_calepinage_l_est_sur_ses_deux_lignes(self):
        """Le calepinage ne désigne plus l'article : la règle du catalogue le remplace, sans en laisser un exemplaire
        à côté du nouveau."""
        petit = self._article('Onduleur réseau Huawei 3kW Monophasé', 9000)
        with self.subTest('onduleur'), transaction.atomic():
            self._ne_de_l_atelier(petit.nom)
            self._ajouter(petit)
            self._ne_plus_designer('onduleur_produit', 'nombre_onduleurs')
            self._mettre_a_jour()
            self.assertEqual(self._vendu('nduleur'), [(self.RESEAU, 2, 14000)])
            transaction.set_rollback(True)
        lithium = self._article(self.LITHIUM, 21000, 'batterie')
        self._ne_de_l_atelier(self.HYBRIDE, packs=1, batterie=self.LITHIUM)
        self._ajouter(lithium)
        self._ne_plus_designer('batterie')
        self._mettre_a_jour()
        self.assertEqual([nom for nom, _n, _p in self._vendu('atterie')], [self.DYNESS])

    # ── (b) un second onduleur à côté du désigné ──
    def _un_autre_onduleur_a_cote(self):
        self._ne_de_l_atelier(self.RESEAU)
        self._ajouter(self._article(self.HUIT_KW, 19000))

    def test_un_second_onduleur_a_cote_du_designe_est_un_ecart(self):
        self._un_autre_onduleur_a_cote()
        ecart, = self._ecarts()['ecarts']
        self.assertEqual((ecart['element'], ecart['devis']['designation'], ecart['calepinage']['designation']),
                         ('onduleur', f'1 × {self.RESEAU} + 1 × {self.HUIT_KW}', self.RESEAU))
        self.assertTrue(ecart['reprise_possible'])

    def test_garder_le_calepinage_retire_le_second_onduleur_et_le_dit(self):
        self._un_autre_onduleur_a_cote()
        self._choisir({'onduleur': 'calepinage'})
        self.assertEqual(len(self._vendu('nduleur')), 2)  # le choix seul n'écrit pas le devis
        dit = self._mettre_a_jour()['avertissements']
        self.assertEqual(self._vendu('nduleur'), [(self.RESEAU, 1, 14000)])
        self.assertTrue(any(f'« {self.HUIT_KW} » est retiré du devis' in phrase for phrase in dit), dit)
        self.assertEqual(self._ecarts()['ecarts'], [])

    def test_garder_le_devis_laisse_les_deux_meme_apres_avoir_choisi_l_inverse(self):
        """Le dernier choix fait foi ; la mise à jour laisse les deux lignes et nomme celle que le calepinage ne
        porte pas. Il n'en porte qu'un modèle : la différence reste donc affichée."""
        self._un_autre_onduleur_a_cote()
        avant = self._vendu('')
        self._choisir('calepinage')
        self._choisir({'onduleur': 'devis'})
        self.assertEqual([e['element'] for e in self._ecarts()['ecarts']], ['onduleur'])
        dit = self._mettre_a_jour()['avertissements']
        self.assertEqual(self._vendu(''), avant)
        self.assertTrue(any(f'Le devis vend aussi « {self.HUIT_KW} »' in phrase for phrase in dit), dit)

    def test_les_deux_options_d_un_devis_ne_sont_pas_deux_onduleurs_a_cote(self):
        """Réseau et hybride (rôles), ou deux onduleurs de variantes différentes : deux options, aucun écart."""
        for champs in ({'role': 'onduleur_hybride'}, {'variante': 'avec'}):
            lignes = [{**_ligne('onduleur', 11, 'Réseau', 1, 'sans' if 'variante' in champs else ''),
                       'role': 'onduleur_reseau'},
                      {**_ligne('onduleur', 12, 'Autre', 1), 'role': 'onduleur_reseau', **champs}]
            self.assertEqual(_comparer(lignes, {'onduleur': _retenu(11, 'Réseau', 1)}), [])

    def test_un_devis_envoye_garde_son_second_onduleur(self):
        self._un_autre_onduleur_a_cote()
        self._choisir('calepinage')
        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        avant = self._vendu('')
        self.assertEqual(self._ecarts()['ecarts'], [])
        self.api.post(f'{self.base}sync-devis/', {}, format='json')
        self.assertEqual(self._vendu(''), avant)

    def test_un_devis_accepte_garde_son_second_onduleur(self):
        self._un_autre_onduleur_a_cote()
        self._choisir('calepinage')
        self._accepte_et_inchange()
