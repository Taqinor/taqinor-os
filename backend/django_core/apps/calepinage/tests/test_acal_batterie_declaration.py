"""ACAL166 — la batterie et le mode hors réseau se DÉCLARENT dans l'entrée
électrique, et la simulation les lit là (plus sur ``roof_layout.battery``).

Ce qui est prouvé ici (fonctions réelles, produits réels en base, aucune
doublure de la déclaration) :

* une stratégie déclarée donne une déclaration que l'étape batterie SIMULE
  (bloc non nul — jusqu'ici : « aucune stratégie ») ;
* le produit et les packs par défaut viennent de la ligne batterie du devis lié,
  avec leur provenance ; une saisie explicite l'emporte ;
* sans stratégie, un produit SAISI est OMIS en la nommant ; la batterie du devis lié suit celle du devis
  (décision du 21/12, « un seul calcul batterie ») ;
* le mode hors réseau déclaré est lu dans l'entrée ;
* une forme refusée NOMME son champ (``batterie.<champ>``).

Run :
    python manage.py test apps.calepinage.tests.test_acal_batterie_declaration -v2
"""
from __future__ import annotations

import json
import pathlib
from decimal import Decimal
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services import batterie_du_devis
from apps.calepinage.services.batterie_declaration import (
    CLES_BATTERIE, valider_secours,
)
from apps.calepinage.services.electrique import (
    CLE_ENTREE, EntreeInvalide, enregistrer_entree, entree_stockee,
)
from apps.calepinage.services.validation_batterie import valider_batterie
from apps.calepinage.services.etapes import batterie as bloc
from apps.calepinage.services.simulation import (
    _declaration_batterie, _section_de_l_entree,
)
from apps.stock.models import FicheTechnique, Produit

from .acal_livrables_helpers import sans_pvgis as setUpModule  # noqa: F401 — aucun appel PVGIS
from . import test_calx5_simulation as calx5
from .acal_livrables_helpers import patch_materiel
from .test_api_liste import BaseApiCalepinage, url_detail
from .test_calx188_batterie import contexte_de_test, serie_de_test

FICHE = dict(bat_kwh_nominal=10.0, bat_kwh_usable=9.0, bat_dod_pct=90.0,
             bat_rendement_ar_pct=94.0, bat_cycles_publies=6000,
             bat_max_charge_kw=5.0, bat_max_decharge_kw=5.0)

CONTRAT_ENTREE = json.loads(
    (pathlib.Path(__file__).resolve().parents[1] / 'contract_samples'
     / 'calepinage_entree_electrique.json').read_text(encoding='utf-8'))

#: ACAL786 — un appareil secouru d'essai (valeurs d'essai, OpenSolar « Enter
#: by Appliance » : continue, pointe au démarrage, quantité).
APPAREIL = {'nom': 'Réfrigérateur', 'puissance_continue_kw': 0.15,
            'puissance_pointe_kw': 0.6, 'quantite': 1}

#: ACAL790 — des seuils de protection hors réseau d'essai, ordonnés.
SEUILS = {'veille_pct': 30, 'entretien_pct': 20, 'arret_pct': 10}

#: ACAL800 — un groupe d'appoint d'essai : démarre à 20 %, s'arrête à 80 %.
GROUPE = {'actif': True, 'puissance_kw': 5.0, 'soc_demarrage_pct': 20,
          'soc_arret_pct': 80, 'heures_max_par_jour': 6}

#: La ligne batterie du devis lié, telle que ``equipements_du_calepinage`` la rend.
CIBLE_EQUIPEMENTS = ('apps.calepinage.services.equipements'
                     '.equipements_du_calepinage')


class Declaration(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.produit = Produit.objects.create(
            company=self.company, nom='Batterie 10 kWh', sku='ACAL166-B',
            prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            quantite_stock=1)
        FicheTechnique.objects.create(
            company=self.company, produit=self.produit,
            type_fiche='batterie', **FICHE)
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead.pk, titre='Batterie',
            roof_layout={'zones': []}, resultat={})

    def _declaration(self, saisie, *, devis=None):
        donnees = {'batterie': saisie} if saisie is not None else {}
        self.calepinage.devis_id = 71 if devis else None
        with mock.patch(CIBLE_EQUIPEMENTS, return_value={'batterie': devis}), \
                mock.patch('apps.calepinage.services.devis._devis_lie_actif', return_value=object()), \
                mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis',
                           return_value=[dict(devis or {}, element='batterie')]):
            return _declaration_batterie(
                self.calepinage, donnees, {'produits': {}}, self.company)

    def _bloc(self, declaration):
        contexte = contexte_de_test(heures=48)
        contexte[bloc.CLE_CONTEXTE] = declaration
        return bloc.bloc_batterie(serie_de_test(heures=48), contexte)[1]

    def test_strategie_declaree_donne_un_bloc_non_nul(self):
        declaration = self._declaration(
            {'produit': self.produit.pk, 'strategie': 'autoconso',
             'packs': 2})

        resultat = self._bloc(declaration)

        self.assertEqual(declaration['strategie'], 'autoconso')
        self.assertEqual(declaration['groupes'][0]['packs'], 2)
        self.assertEqual(declaration['provenance']['produit'], 'explicite')
        self.assertIsNotNone(resultat['total'], resultat['motif_absence'])

    def test_defaut_produit_et_packs_du_devis(self):
        declaration = self._declaration(
            {'strategie': 'autoconso'},
            devis={'produit': self.produit.pk, 'quantite': 3.0})

        self.assertEqual(declaration['groupes'][0]['packs'], 3)
        self.assertEqual(declaration['provenance'],
                         {'produit': 'devis', 'packs': 'devis'})

    def test_saisie_explicite_l_emporte_sur_le_devis(self):
        declaration = self._declaration(
            {'produit': self.produit.pk, 'packs': 1,
             'strategie': 'autoconso'},
            devis={'produit': self.produit.pk, 'quantite': 3.0})

        self.assertEqual(declaration['groupes'][0]['packs'], 1)
        self.assertEqual(declaration['provenance'],
                         {'produit': 'explicite', 'packs': 'explicite'})

    def test_sans_strategie_motif_nomme(self):
        declaration = self._declaration(
            {'produit': self.produit.pk}, devis={'produit': self.produit.pk, 'quantite': 1.0})

        resultat = self._bloc(declaration)

        # Produit SAISI à l'étape Électrique : AUCUNE stratégie n'est supposée (D-CALX 7).
        self.assertNotIn('strategie', declaration)
        self.assertIsNone(resultat['total'])
        self.assertIn('Stratégie', resultat['motif_absence'])
        self.assertNotIn('Champ manquant', resultat['motif_absence'])

    def _batterie_du_devis(self, *lignes, saisie=None, document=None):
        """La déclaration d'un calepinage LIÉ dont le devis porte ces lignes batterie ``(quantité, variante)``
        (troisième terme facultatif : un autre produit)."""
        self.calepinage.devis_id = 71  # jamais enregistré : le devis lu est la doublure
        lues = [{'element': 'batterie', 'produit': (autre or [self.produit.pk])[0], 'variante': variante,
                 'quantite': quantite} for quantite, variante, *autre in lignes]
        with mock.patch('apps.calepinage.services.devis._devis_lie_actif', return_value=object()), \
                mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis', return_value=lues):
            declaration = _declaration_batterie(self.calepinage, {'batterie': saisie} if saisie else {},
                                                {'produits': {}}, self.company, document or {'zones': []})
            resultat = {'batterie': self._bloc(declaration)}
            resultat['simulation'] = batterie_du_devis.trace_simulee({'batterie': declaration}, resultat)
            return declaration, resultat

    def test_p94_02_la_batterie_du_devis_est_simulee_comme_le_devis(self):
        """Le devis vend deux packs, l'étape Électrique ne dit rien : la simulation les compte, en autoconsommation."""
        declaration, resultat = self._batterie_du_devis((2, ''))

        self.assertEqual(declaration['strategie'], 'autoconso')
        self.assertEqual(declaration['provenance'], {'produit': 'devis', 'packs': 'devis', 'strategie': 'devis'})
        self.assertEqual(declaration['groupes'][0]['packs'], 2)
        self.assertIsNotNone(resultat['batterie']['total'], resultat['batterie']['motif_absence'])
        self.assertEqual(resultat['simulation'], {'batterie_du_devis': {'produit': self.produit.pk, 'packs': 2}})
        # Une stratégie SAISIE l'emporte.
        declaration, _ = self._batterie_du_devis((2, ''), saisie={'strategie': 'backup', 'reserve_backup_kwh': 2.0})
        self.assertEqual(declaration['strategie'], 'backup')
        self.assertNotIn('strategie', declaration['provenance'])
        # Deux fiches : la trace nomme les deux, dans un ordre qui ne dépend pas de celui des lignes du devis.
        lignes = [{'produit': 9, 'quantite': 1.0}, {'produit': 4, 'quantite': 3.0}]
        self.assertEqual(batterie_du_devis._trace(lignes), batterie_du_devis._trace(lignes[::-1]))
        self.assertEqual(batterie_du_devis._trace(lignes)['lignes'], [{'produit': 4, 'packs': 3},
                                                                      {'produit': 9, 'packs': 1}])
        # Le MÊME produit vendu sur deux lignes : un seul parc, comme le devis les additionne.
        self.assertEqual(self._batterie_du_devis((1, ''), (2, ''))[0]['groupes'][0]['packs'], 3)

    def test_p94_02_batterie_du_devis_que_la_simulation_ne_prend_pas(self):
        """Une ligne SANS produit (sans fiche), la seule option « avec », ou l'installation CHOISIE sans batterie."""
        deux_fiches = ((1, ''), (2, '', None))
        for lignes, document in ((deux_fiches, None), (((1, 'avec'),), None),
                                 (((1, ''),), {'scenario': 'reseau', 'scenarioSource': 'choix'})):
            with self.subTest(lignes=lignes, document=document):
                declaration, resultat = self._batterie_du_devis(*lignes, document=document)
                self.assertNotIn('strategie', declaration)
                self.assertIsNone(resultat['batterie']['total'])
                self.assertEqual(resultat['simulation'], {})

    def test_p94_02_simuler_a_la_main_compte_la_batterie_omise_et_une_seule_fois(self):
        contexte = {'batterie': self._batterie_du_devis((2, ''))[0]}
        refaire = batterie_du_devis.a_refaire_a_la_main
        ancien = {'batterie': {'groupes': [], 'motif_absence': bloc.MOTIF_SANS_STRATEGIE + ' À renseigner.'}}
        self.assertTrue(refaire(ancien, contexte))
        self.assertFalse(refaire(ancien, {'batterie': {}}))  # le devis ne vend plus de batterie
        self.assertFalse(refaire({'batterie': {'groupes': [{'groupe': 'G'}]}}, contexte))
        # Omise pour une autre raison : une fois tant que le résultat ne dit pas quelle batterie il a omise.
        muette = {'batterie': {'groupes': [], 'motif_absence': 'Fiche sans rendement.'}}
        self.assertTrue(refaire(muette, contexte))
        dite = dict(muette, simulation=batterie_du_devis.trace_simulee(contexte, muette))
        self.assertFalse(refaire(dite, contexte))

    def test_p94_02_la_batterie_du_devis_changee_perime_la_simulation_qui_la_compte(self):
        resultat = self._batterie_du_devis((2, ''))[1]
        document, motif = {'zones': []}, batterie_du_devis.motif_batterie_changee

        def lire(quantite, range_=resultat):
            lues = [{'element': 'batterie', 'produit': self.produit.pk, 'variante': '', 'quantite': quantite}]
            with mock.patch('apps.calepinage.services.devis._devis_lie_actif', return_value=object()), \
                    mock.patch('apps.calepinage.services.arbitrage_devis._lignes_du_devis', return_value=lues):
                return motif(range_, document, self.calepinage)

        self.assertEqual(lire(Decimal('2.00')), '')
        self.assertEqual(lire(3), batterie_du_devis.MOTIF_BATTERIE_DU_DEVIS_CHANGEE)
        # Rangé avant cette règle, sans trace : servi, jamais périmé en masse.
        self.assertEqual(lire(3, {'simulation': {'hash_entree': 'x'}}), '')

    def test_sans_batterie_ni_devis_aucune_declaration(self):
        self.assertEqual(self._declaration(None), {})

    def test_hors_reseau_declare_est_lu_dans_l_entree(self):
        donnees = {'hors_reseau': {'actif': True, 'jours_autonomie': 2}}

        self.assertEqual(_section_de_l_entree(donnees, 'hors_reseau'),
                         {'actif': True, 'jours_autonomie': 2})
        self.assertEqual(_section_de_l_entree({}, 'hors_reseau'), {})

    def test_forme_refusee_nomme_le_champ(self):
        for saisie, champ in (
                ({'strategie': 'inventee'}, 'batterie.strategie'),
                ({'couplage': 'xx'}, 'batterie.couplage'),
                ({'packs': 0}, 'batterie.packs'),
                ({'heures_charge': [25]}, 'batterie.heures_charge'),
                ({'inconnu': 1}, 'batterie.inconnu')):
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'batterie': saisie})
                self.assertEqual(refus.exception.champ, champ)
        with self.assertRaises(EntreeInvalide) as refus:
            enregistrer_entree(self.calepinage,
                               {'hors_reseau': {'jours_autonomie': -1}})
        self.assertEqual(refus.exception.champ,
                         'hors_reseau.jours_autonomie')

    def test_des_heures_hors_plage_disent_la_plage_et_ce_qui_a_ete_recu(self):
        # D-ACAL-228 : la raison servie se lit telle quelle à l'écran, sans clé technique.
        for cle, mot in (('heures_charge', 'charge'), ('heures_decharge', 'décharge')):
            for saisie, recu in (([8, 31], '8, 31'), ('8,31', '8,31'), ([24], '24')):
                with self.subTest(cle=cle, recu=recu):
                    with self.assertRaises(EntreeInvalide) as refus:
                        enregistrer_entree(self.calepinage, {'batterie': {cle: saisie}})
                    self.assertEqual(refus.exception.champ, 'batterie.' + cle)
                    self.assertEqual(str(refus.exception),
                                     'Les heures de %s vont de 0 à 23, séparées par des virgules (reçu : %s).'
                                     % (mot, recu))

    def test_acal786_appareils_et_duree_enregistres_puis_simules(self):
        saisie = {'produit': self.produit.pk, 'strategie': 'backup',
                  'appareils': [dict(APPAREIL)], 'duree_secours_h': 4}
        enregistrer_entree(self.calepinage, {'batterie': saisie})
        self.calepinage.refresh_from_db()
        stockee = entree_stockee(self.calepinage)['batterie']
        self.assertEqual(stockee, saisie)

        resultat = self._bloc(self._declaration(stockee))

        self.assertIsNotNone(resultat['total'], resultat['motif_absence'])
        self.assertTrue(any('déduite de 1 appareil' in texte
                            for texte in resultat['avertissements']))

    def test_acal786_forme_fausse_du_secours_nomme_le_champ(self):
        sans_pointe = {k: v for k, v in APPAREIL.items()
                       if k != 'puissance_pointe_kw'}
        for saisie, champ in (
                ({'appareils': [sans_pointe], 'duree_secours_h': 4},
                 'batterie.appareils[0].puissance_pointe_kw'),
                ({'appareils': [dict(APPAREIL)]}, 'batterie.duree_secours_h'),
                ({'fenetres': {'charge': [{'heures': [25]}],
                               'decharge': [{'heures': [20]}]}},
                 'batterie.fenetres.charge[0].heures'),
                ({'appareils': [dict(APPAREIL)], 'duree_secours_h': 4,
                  'reserve_backup_kwh': 2.0}, 'batterie.reserve_backup_kwh'),
                ({'part_effacable_pct': 120}, 'batterie.part_effacable_pct'),
                ({'inconnu': 1}, 'batterie.inconnu')):
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'batterie': saisie})
                self.assertEqual(refus.exception.champ, champ)

    def test_acal1644_refus_de_fenetre_sans_chemin_technique_dans_la_phrase(self):
        """La phrase servie ne porte aucun chemin « fenetres.charge[1].heures » :
        le chemin voyage dans `champ`, la phrase reste en mots."""
        for saisie in (
                {'fenetres': {'charge': [{'heures': [10, 11]}, {'heures': []}],
                              'decharge': [{'heures': [20]}]}},
                {'fenetres': {'charge': [{'heures': [10, 11]}, {'heures': [25]}],
                              'decharge': [{'heures': [20]}]}},
                {'fenetres': {'charge': [{'heures': [10, 11]}, {'heures': [11]}],
                              'decharge': [{'heures': [20]}]}}):
            with self.subTest(saisie=saisie):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'batterie': saisie})
                phrase = str(refus.exception)
                self.assertNotIn('fenetres.', phrase)
                self.assertNotIn('[1]', phrase)
                self.assertTrue(refus.exception.champ.startswith('batterie.fenetres.charge[1]'))

    def test_acal796_coupures_enregistrees_et_champ_faux_nomme(self):
        coupures = {'nombre_par_an': 12, 'duree_h': 4, 'heure_debut': 18}
        enregistrer_entree(self.calepinage, {'batterie': {
            'strategie': 'backup', 'coupures': coupures}})
        self.calepinage.refresh_from_db()
        self.assertEqual(
            entree_stockee(self.calepinage)['batterie']['coupures'],
            coupures)
        for fausses, champ in (
                (dict(coupures, heure_debut=24),
                 'batterie.coupures.heure_debut'),
                (dict(coupures, duree_h=0), 'batterie.coupures.duree_h'),
                ({'duree_h': 4, 'heure_debut': 18},
                 'batterie.coupures.nombre_par_an')):
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'batterie': {
                        'strategie': 'backup', 'coupures': fausses}})
                self.assertEqual(refus.exception.champ, champ)
        enregistrer_entree(self.calepinage, {'batterie': {
            'strategie': 'backup', 'coupures': None}})  # null efface

    def test_acal790_seuils_hors_reseau_mal_formes_nomment_leur_seuil(self):
        for seuils, champ in (
                ({'veille_pct': 10, 'entretien_pct': 15, 'arret_pct': 20},
                 'hors_reseau.seuils.veille_pct'),
                ({'veille_pct': 50, 'arret_pct': 10},
                 'hors_reseau.seuils.entretien_pct'),
                (dict(SEUILS, arret_pct=-5), 'hors_reseau.seuils.arret_pct'),
                ('bas', 'hors_reseau.seuils')):
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'hors_reseau': {
                        'actif': True, 'jours_autonomie': 2,
                        'seuils': seuils}})
                self.assertEqual(refus.exception.champ, champ)
        enregistrer_entree(self.calepinage, {'hors_reseau': {
            'actif': True, 'jours_autonomie': 2, 'seuils': dict(SEUILS)}})
        self.calepinage.refresh_from_db()
        self.assertEqual(entree_stockee(self.calepinage)['hors_reseau'][
            'seuils'], SEUILS)

    def test_acal1667_demarrage_sous_la_veille_s_enregistre_tel_quel_et_l_avertissement_est_servi(self):
        """ACAL1667 — groupe démarrant sous la veille : enregistré tel quel, jamais refusé, avertissement servi."""
        from apps.calepinage.services.electrique import entree_electrique_servie

        entree = {'actif': True, 'jours_autonomie': 2,
                  'seuils': dict(SEUILS), 'groupe': dict(GROUPE)}
        self.assertLess(GROUPE['soc_demarrage_pct'], SEUILS['veille_pct'])
        enregistrer_entree(self.calepinage, {'hors_reseau': entree})  # ne lève rien
        self.calepinage.refresh_from_db()
        stocke = entree_stockee(self.calepinage)['hors_reseau']
        self.assertEqual(stocke['groupe'], GROUPE)
        self.assertEqual(stocke['seuils'], SEUILS)
        servi = entree_electrique_servie(self.calepinage, entree_stockee(self.calepinage))
        self.assertTrue(any('il ne tournera jamais' in a for a in servi['avertissements']))

    def test_acal800_groupe_d_appoint_enregistre_et_faute_nommee(self):
        groupe = dict(GROUPE)
        reseau = {'actif': True, 'jours_autonomie': 2}
        enregistrer_entree(self.calepinage, {'hors_reseau': dict(
            reseau, groupe=groupe)})
        self.calepinage.refresh_from_db()
        self.assertEqual(entree_stockee(self.calepinage)['hors_reseau'][
            'groupe'], groupe)
        for fautif, champ in (
                (dict(groupe, soc_demarrage_pct=80),
                 'hors_reseau.groupe.soc_demarrage_pct'),
                (dict(groupe, puissance_kw=0),
                 'hors_reseau.groupe.puissance_kw'),
                (dict(groupe, heures_max_par_jour=25),
                 'hors_reseau.groupe.heures_max_par_jour'),
                ({k: v for k, v in groupe.items() if k != 'soc_arret_pct'},
                 'hors_reseau.groupe.soc_arret_pct')):
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    enregistrer_entree(self.calepinage, {'hors_reseau': dict(
                        reseau, groupe=fautif)})
                self.assertEqual(refus.exception.champ, champ)
        for accepte in ({'actif': False}, None):
            enregistrer_entree(self.calepinage, {'hors_reseau': dict(
                reseau, groupe=accepte)})

    def test_acal1644_fenetres_absentes_refusees_en_mots_par_la_vue_http(self):
        """Décalage sans fenêtre de décharge (ou de charge) : le POST de la
        déclaration rend 400, la clé du champ et une phrase qui dit quoi faire
        — ni « decharge » sans accent, ni « module », ni « tarif »."""
        url = f'{url_detail(self.calepinage.pk)}entree-electrique/'
        attendu = {
            'decharge': ('batterie.fenetres.decharge',
                         'Ajoutez au moins une fenêtre de décharge '
                         '(les heures où la batterie rend son énergie).'),
            'charge': ('batterie.fenetres.charge',
                       'Ajoutez au moins une fenêtre de charge '
                       '(les heures où la batterie se remplit).'),
        }
        for sorte, autre in (('decharge', 'charge'), ('charge', 'decharge')):
            with self.subTest(absente=sorte):
                fenetres = {autre: [{'heures': [10, 11, 12, 13],
                                     'soc_cible_pct': 80}], sorte: []}
                reponse = self.api.post(
                    url, {'batterie': {'strategie': 'decalage',
                                       'fenetres': fenetres}}, format='json')
                champ, phrase = attendu[sorte]
                self.assertEqual(reponse.status_code, 400, reponse.content)
                self.assertEqual(reponse.json(), {champ: phrase})
                self.assertNotIn('module', phrase)

    def test_acal2094_la_vue_http_rend_tous_les_refus_du_secours(self):
        """Rejeu du lot 41 : puissance −1 ET durée vide dans le même POST — la
        vue rend les DEUX clés (400), la puissance avec « nombre positif »."""
        url = f'{url_detail(self.calepinage.pk)}entree-electrique/'
        reponse = self.api.post(url, {'batterie': {
            'appareils': [{'nom': 'a', 'puissance_continue_kw': -1}],
            'duree_secours_h': None}}, format='json')
        self.assertEqual(reponse.status_code, 400, reponse.content)
        refus = reponse.json()
        self.assertIn('batterie.duree_secours_h', refus)
        self.assertIn('nombre positif',
                      refus['batterie.appareils[0].puissance_continue_kw'])

    def test_declaration_enregistree_et_relue_telle_quelle(self):
        saisie = {'strategie': 'autoconso', 'packs': 2, 'couplage': 'ac'}

        enregistrer_entree(self.calepinage,
                           {'batterie': saisie,
                            'hors_reseau': {'actif': False}})

        self.calepinage.refresh_from_db()
        stockee = entree_stockee(self.calepinage)
        self.assertEqual(stockee['batterie'], saisie)
        self.assertEqual(stockee['hors_reseau'], {'actif': False})
        self.assertIn(CLE_ENTREE, self.calepinage.resultat)
        # La déclaration n'entre pas dans le document : layout_hash inchangé.
        self.assertNotIn('battery', self.calepinage.roof_layout)


class LeBoutonSimulerCompteLaBatterieDuDevisTest(TestCase):
    """P94-02 (A1) — « Simuler » au niveau 15, joué de bout en bout : la VRAIE vue, puis la VRAIE tâche avec les
    arguments que la vue lui a donnés (seuls la météo, le lieu et le calcul du marché sont des doublures)."""

    setUp = calx5.SimulationAutomatiqueTest.setUp
    _niveau = calx5.SimulationParLeMoteurTest._niveau
    _api = calx5.SimulationParLeMoteurTest._api
    _cliquer_simuler = calx5.SimulationParLeMoteurTest._cliquer_simuler

    def _lier_un_devis(self, packs=2):
        """Un brouillon à ``packs`` batteries sur le lead ; la simulation rangée est celle d'AVANT la règle."""
        from apps.calepinage.services.simulation import simuler_calepinage
        from apps.crm.models import Client
        from apps.ventes.models import Devis, LigneDevis

        fuseau = mock.patch('apps.calepinage.services.site._fuseau_du_profil', return_value='Africa/Casablanca')
        fuseau.start()
        self.addCleanup(fuseau.stop)
        self.batterie = Produit.objects.create(
            company=self.societe, nom='Batterie lithium 10 kWh', sku='P94-B', prix_achat=Decimal('999'),
            prix_vente=Decimal('1500'), quantite_stock=1)
        FicheTechnique.objects.create(company=self.societe, produit=self.batterie, type_fiche='batterie', **FICHE)
        client = Client.objects.create(company=self.societe, nom='Client', email='p94@example.com')
        self.devis = Devis.objects.create(company=self.societe, reference='DEV-P94-02', client=client,
                                          lead_id=self.calepinage.lead_id)
        self.ligne = LigneDevis.objects.create(devis=self.devis, produit=self.batterie, designation=self.batterie.nom,
                                               quantite=Decimal(packs), prix_unitaire=Decimal('1500'))
        self.calepinage.devis_id = self.devis.pk
        self.calepinage.roof_layout = {**calx5.LAYOUT, 'consumption': {'methode': 'courbe', 'courbe24': [1.0] * 24}}
        self.calepinage.save()
        with patch_materiel(), mock.patch.object(batterie_du_devis, 'completer_la_declaration',
                                                 side_effect=lambda declaration, *_: declaration):
            simuler_calepinage(self.calepinage, client=calx5._ClientRejoue(), materiel=calx5.MATERIEL,
                               enregistrer=True, forcer=True)

    def _servi(self):
        """``GET resultat/`` tel que l'écran le lit."""
        from apps.calepinage.services.electrique import resultat_calepinage

        self.calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        with patch_materiel():
            return resultat_calepinage(self.calepinage)

    def _simuler(self, *patches):
        """Un clic : la réponse de la vue, puis (202) le job joué ; rend ``(réponse, job)``."""
        from apps.calepinage import tasks
        from core.models import BackgroundJob

        tache = tasks.relancer_moteur_calepinage
        with self._niveau(15), patch_materiel(), mock.patch.object(tache, 'delay') as envoi:
            reponse = self._api().post('/api/django/calepinage/calepinages/%s/simuler/' % self.calepinage.pk, {},
                                       format='json')
        if reponse.status_code != 202:
            return reponse, None
        envoi.assert_called_once()
        self._cliquer_simuler(*patches, mock.patch.object(tasks, 'relancer_moteur_calepinage',
                                                          lambda **_: tache(**envoi.call_args.kwargs)))
        return reponse, BackgroundJob.objects.get(pk=envoi.call_args.kwargs['job_id'])

    def test_a1_simuler_compte_la_batterie_du_devis_une_seule_fois(self):
        self._lier_un_devis()
        avant = self._servi()
        self.assertIn('relancez la simulation', avant['batterie_du_devis_non_simulee']['geste'])

        reponse, job = self._simuler()

        self.assertEqual((reponse.status_code, job.statut), (202, 'done'), job.message_erreur)
        apres = self._servi()
        self.assertEqual(apres['batterie']['groupes'][0]['packs'], 2)
        self.assertNotIn('batterie_du_devis_non_simulee', apres)
        self.assertFalse(apres['simulation_perimee'], apres['motif'])
        self.assertGreater(apres['autoconsommation']['taux_couverture'], avant['autoconsommation']['taux_couverture'])
        # Le deuxième clic n'a plus rien à refaire.
        reponse, _job = self._simuler()
        self.assertEqual((reponse.status_code, reponse.data.get('deja_calcule')), (200, True))

    def test_acal792_charger_jusqu_a_80_pour_cent_relance_et_lit_l_etat_de_charge_vise(self):
        """ACAL792, clause 6 (lot 90, A27) — « charger de 10 h à 14 h jusqu'à 80 % » déclaré, « Simuler », puis l'état
        de charge heure par heure (celui de l'export CSV) : il atteint 80 % et ne le dépasse jamais ; sans objectif, il
        monte au-dessus."""
        from apps.calepinage.services.export_csv import _points_de_la_serie

        self._lier_un_devis()
        maxima = []
        for cible in (80, None):
            fenetres = {'charge': [{'heures': [10, 11, 12, 13], 'soc_cible_pct': cible}],
                        'decharge': [{'heures': [18, 19, 20, 21], 'soc_cible_pct': None}]}
            reponse = self._api().post(
                '/api/django/calepinage/calepinages/%s/entree-electrique/' % self.calepinage.pk,
                {'batterie': {'strategie': 'decalage', 'packs': 2, 'fenetres': fenetres}}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.content[:300])
            _reponse, job = self._simuler()
            self.assertEqual(job.statut, 'done', job.message_erreur)
            points = _points_de_la_serie(Calepinage.objects.get(pk=self.calepinage.pk).resultat['serie_horaire'])
            maxima.append(max(point['batterie_soc_pct'] for point in points))
        self.assertEqual(maxima[0], 80.0)
        self.assertGreater(maxima[1], 80.0)

    def _vendre_aussi_une_batterie_sans_fiche(self):
        """Le devis vend en plus une batterie dont la fiche n'est pas remplie : la simulation omet le parc entier."""
        from apps.ventes.models import LigneDevis

        self._lier_un_devis()
        produit = Produit.objects.create(company=self.societe, nom='Batterie autre 10', sku='B73-SF',
                                         prix_vente=Decimal('1500'), quantite_stock=1)
        ligne = LigneDevis.objects.create(devis=self.devis, produit=produit, designation=produit.nom,
                                          quantite=Decimal(1), prix_unitaire=Decimal('1500'))
        _reponse, job = self._simuler()
        self.assertEqual(job.statut, 'done', job.message_erreur)
        servi = self._servi()
        self.assertEqual((servi['batterie']['groupes'], servi['simulation_perimee']), ([], False))
        # Rien n'a changé : un deuxième clic ne recalcule pas en boucle.
        reponse, _job = self._simuler()
        self.assertEqual((reponse.status_code, reponse.data.get('deja_calcule')), (200, True))
        return ligne

    def test_b73_d1_le_devis_corrige_perime_la_simulation_sans_batterie_et_simuler_la_refait(self):
        """Batterie sans fiche retirée, fiche remplie, ou produit remplacé : la simulation rangée sans batterie est
        DITE périmée, aucun document ne l'imprime, et « Simuler » (sans ``forcer``) compte la batterie."""
        from django.db import transaction

        from apps.calepinage.services.rapport import resultat_du_rapport

        ligne = self._vendre_aussi_une_batterie_sans_fiche()
        omise = self._servi()['autoconsommation']['taux_couverture']

        def remplir_la_fiche():
            FicheTechnique.objects.create(company=self.societe, produit=ligne.produit, type_fiche='batterie', **FICHE)

        def remplacer_le_produit():
            ligne.produit, ligne.designation = self.batterie, self.batterie.nom
            ligne.save()

        for corriger, packs in ((ligne.delete, [2]), (remplir_la_fiche, [2, 1]), (remplacer_le_produit, [3])):
            with self.subTest(correction=corriger.__name__), transaction.atomic():
                corriger()
                servi = self._servi()
                self.assertEqual((servi['simulation_perimee'], servi['motif']),
                                 (True, batterie_du_devis.MOTIF_BATTERIE_DU_DEVIS_CHANGEE))
                self.assertEqual(servi['batterie_du_devis_non_simulee']['geste'], batterie_du_devis.GESTE_RELANCER)
                with patch_materiel():
                    self.assertIsNone(resultat_du_rapport(self.calepinage)[0]['production'])
                reponse, job = self._simuler()
                self.assertEqual((reponse.status_code, job and job.statut), (202, 'done'))
                apres = self._servi()
                self.assertEqual([groupe['packs'] for groupe in apres['batterie']['groupes']], packs)
                self.assertFalse(apres['simulation_perimee'], apres['motif'])
                self.assertGreater(apres['autoconsommation']['taux_couverture'], omise)
                transaction.set_rollback(True)
            ligne = type(ligne).objects.select_related('produit').get(devis=self.devis, produit__sku='B73-SF')

    def test_b73_d1_une_simulation_omise_avant_cette_regle_se_refait_une_fois_a_la_main(self):
        """Rangée sans dire QUELLE batterie elle a omise : jamais périmée d'office, mais « Simuler » la refait."""
        self._vendre_aussi_une_batterie_sans_fiche().delete()
        resultat = dict(self.calepinage.resultat)
        resultat['simulation'] = {cle: valeur for cle, valeur in resultat['simulation'].items()
                                  if not cle.startswith('batterie_du_devis')}
        Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat=resultat)
        self.assertFalse(self._servi()['simulation_perimee'])
        reponse, _job = self._simuler()
        self.assertEqual(reponse.status_code, 202)
        self.assertEqual(self._servi()['batterie']['groupes'][0]['packs'], 2)

    def test_a1_un_prix_a_renseigner_ne_garde_pas_la_simulation_sans_batterie(self):
        """Le marché refuse AVANT de lire la pose (prix manquant) : la simulation demandée se fait quand même."""
        from apps.ventes.conception import moteur
        from apps.ventes.domain.etude_ci import CODE_PRIX_A_RENSEIGNER
        from apps.ventes.domain.taille import AutoDevisError

        def prix_a_renseigner(*_args, **_options):
            raise AutoDevisError('Prix à renseigner : Pose des modules.', code=CODE_PRIX_A_RENSEIGNER)

        self._lier_un_devis()
        _reponse, job = self._simuler(mock.patch.object(moteur, '_residentiel', prix_a_renseigner),
                                      mock.patch.object(moteur, '_ci', prix_a_renseigner))
        self.assertEqual(job.statut, 'done', job.message_erreur)
        self.assertEqual(self._servi()['batterie']['groupes'][0]['packs'], 2)

    def _simuler_puis_vendre_un_pack_de_plus(self):
        self._lier_un_devis()
        _reponse, job = self._simuler()
        self.assertEqual(job.statut, 'done', job.message_erreur)
        avant = self._servi()
        self.ligne.quantite = Decimal(3)
        self.ligne.save()
        return avant

    def test_a2_la_batterie_du_devis_change_le_resultat_reste_servi_et_dit_perime(self):
        from apps.calepinage.selectors_devis import productible_pose_du_calepinage
        from apps.calepinage.services.pret_a_envoyer import controles_de_porte
        from apps.ventes.horaire.productible_pose import base_depuis_servi

        avant = self._simuler_puis_vendre_un_pack_de_plus()
        servi = self._servi()
        self.assertEqual((servi['simule'], servi['simulation_perimee'], servi['motif']),
                         (True, True, batterie_du_devis.MOTIF_BATTERIE_DU_DEVIS_CHANGEE))
        self.assertEqual(servi['production'], avant['production'])

        with patch_materiel():
            contrat = productible_pose_du_calepinage(self.calepinage, tolerance_kwc_ratio=0.02)
            controles = {c['code']: c for c in controles_de_porte(self.calepinage)}
        self.assertTrue(contrat['perime'])
        self.assertIn(batterie_du_devis.MOTIF_BATTERIE_DU_DEVIS_CHANGEE, contrat['motif'])
        self.assertGreater(contrat['kwh_kwc_annuel'], 0)
        # Le document d'essai n'a pas de kWc lisible (``kwc_document`` 0) : la couverture des surfaces est posée ici.
        base, motif = base_depuis_servi(dict(contrat, couvre_toutes_les_surfaces=True))
        self.assertEqual(base['kwh_kwc_annuel'], contrat['kwh_kwc_annuel'])
        self.assertIn('la batterie du devis lié a changé', motif)
        # L'envoi suit la règle d'une simulation périmée : le contrôle est à régler.
        self.assertEqual(controles['simulation_fraiche']['etat'], 'a_regler')

        # « Simuler » refait le calcul avec les trois packs, sans rien forcer à la main.
        _reponse, job = self._simuler()
        self.assertEqual(job.statut, 'done', job.message_erreur)
        apres = self._servi()
        self.assertEqual((apres['simulation_perimee'], apres['batterie']['groupes'][0]['packs']), (False, 3))

    def test_a2_un_document_remis_n_imprime_aucun_chiffre_perime(self):
        from apps.calepinage.services.rapport import resultat_du_rapport

        self._simuler_puis_vendre_un_pack_de_plus()
        self.calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
        with patch_materiel():
            servi, _stocke = resultat_du_rapport(self.calepinage)
        self.assertEqual((servi['simule'], servi['production'], servi['batterie']), (False, None, None))
        self.assertEqual(servi['motif'], batterie_du_devis.MOTIF_BATTERIE_DU_DEVIS_CHANGEE)

    def test_a3_l_assistant_et_le_comparatif_voient_la_batterie_changee(self):
        from types import SimpleNamespace

        from apps.calepinage.services.assistant import _simulation_stockee
        from apps.calepinage.services.comparaison import simulation_perimee_de_la_variante

        def lus():
            calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
            variante = SimpleNamespace(resultat=calepinage.resultat, roof_layout=calepinage.roof_layout,
                                       calepinage=calepinage, company=calepinage.company)
            with patch_materiel():
                return (_simulation_stockee(calepinage)['simulation_perimee'],
                        simulation_perimee_de_la_variante(variante))

        self._lier_un_devis()
        self._simuler()
        self.assertEqual(lus(), (False, False))
        self.ligne.quantite = Decimal(3)
        self.ligne.save()
        self.assertEqual(lus(), (True, True))


class SecoursEtCommandeAdmisTest(SimpleTestCase):
    """ACAL786 — sans base : les cinq clés sont admises et jugées par les
    règles du calcul (``services/batterie.py``), refus nommé."""

    def test_les_cinq_cles_sont_admises(self):
        for cle in ('appareils', 'duree_secours_h', 'fenetres',
                    'part_effacable_pct', 'plafond_effacable_kw'):
            self.assertIn(cle, CLES_BATTERIE)
        saisie = {'strategie': 'backup', 'appareils': [dict(APPAREIL)],
                  'duree_secours_h': 4, 'part_effacable_pct': 60,
                  'plafond_effacable_kw': 5.0}
        valider_batterie(saisie)
        valider_secours(saisie)
        valider_secours({'fenetres': {'charge': [{'heures': [10, 11]}],
                                      'decharge': [{'heures': [19]}]}})

    def test_les_corps_du_contrat_sont_acceptes(self):
        for cle in ('exemple_secours', 'exemple_commande_avancee'):
            saisie = CONTRAT_ENTREE[cle]['batterie']
            valider_batterie(saisie)
            valider_secours(saisie)

    def test_refus_traduit_en_batterie_champ(self):
        with self.assertRaises(EntreeInvalide) as refus:
            valider_secours({'appareils': [dict(APPAREIL)],
                             'duree_secours_h': 0})
        self.assertEqual(refus.exception.champ, 'batterie.duree_secours_h')
        with self.assertRaises(EntreeInvalide) as refus:
            valider_secours({'plafond_effacable_kw': -1})
        self.assertEqual(refus.exception.champ,
                         'batterie.plafond_effacable_kw')

    def test_acal2094_puissance_negative_dit_positive_et_vide_dit_a_saisir(self):
        champ = 'batterie.appareils[0].puissance_continue_kw'
        for valeur in (-1, 0, '-0.5'):
            with self.subTest(valeur=valeur):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_secours({'appareils': [dict(
                        APPAREIL, nom='a', puissance_continue_kw=valeur)],
                        'duree_secours_h': 4})
                self.assertEqual(refus.exception.champ, champ)
                motif = str(refus.exception)
                self.assertIn('« a »', motif)
                self.assertIn('doit être positive', motif)
                self.assertIn('saisissez un nombre positif', motif)
                self.assertNotIn('est à saisir', motif)
        for valeur in (None, ''):
            with self.subTest(vide=valeur):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_secours({'appareils': [dict(
                        APPAREIL, nom='a', puissance_continue_kw=valeur)],
                        'duree_secours_h': 4})
                self.assertEqual(refus.exception.champ, champ)
                self.assertIn('est à saisir', str(refus.exception))
                self.assertNotIn('positi', str(refus.exception))

    def test_acal2094_tous_les_refus_sont_portes_le_premier_reste_le_champ(self):
        """Rejeu du lot 41 : −1 sur la puissance ET durée vide ⇒ seule la durée
        sortait. ``champ`` reste le premier (lecteurs actuels) ; ``refus``
        porte les deux, chacun sous son champ."""
        champ = 'batterie.appareils[0].puissance_continue_kw'
        with self.assertRaises(EntreeInvalide) as refus:
            valider_secours({'appareils': [dict(
                APPAREIL, nom='a', puissance_continue_kw=-1)],
                'duree_secours_h': None})
        self.assertEqual(refus.exception.champ, 'batterie.duree_secours_h')
        self.assertEqual(list(refus.exception.refus),
                         ['batterie.duree_secours_h', champ])
        self.assertIn('saisissez un nombre positif',
                      refus.exception.refus[champ])
        self.assertIs(refus.exception.etat, False)  # une faute de forme : 400
        pointe_et_forme = {'appareils': [dict(
            APPAREIL, puissance_continue_kw=2.0, puissance_pointe_kw=1.0),
            dict(APPAREIL, quantite=None)], 'duree_secours_h': 4}
        with self.assertRaises(EntreeInvalide) as refus:
            valider_secours(pointe_et_forme)
        self.assertIs(refus.exception.etat, False)
        self.assertEqual(len(refus.exception.refus), 2)

    def test_les_regles_entre_deux_valeurs_sont_des_refus_d_etat(self):
        """api-fuzz #1573 — fenêtres qui se recouvrent, pointe sous la
        puissance continue : chaque valeur est conforme au schéma publié, la
        vue répond 409 ; une faute de FORME reste un 400."""
        deux_charges = {'fenetres': {'charge': [{'heures': [1, 2]},
                                                {'heures': [2, 3]}],
                                     'decharge': []}}
        charge_et_decharge = {'fenetres': {'charge': [{'heures': [16]}],
                                           'decharge': [{'heures': [16, 6]}]}}
        pointe_sous_continu = {'appareils': [dict(
            APPAREIL, puissance_continue_kw=2.0, puissance_pointe_kw=1.0)],
            'duree_secours_h': 4}
        forme = {'appareils': [dict(APPAREIL)], 'duree_secours_h': 0}
        for saisie, etat in ((deux_charges, True), (charge_et_decharge, True),
                             (pointe_sous_continu, True), (forme, False)):
            with self.subTest(saisie=saisie):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_secours(saisie)
                self.assertIs(refus.exception.etat, etat)


class RefusSecoursEnFrancaisTest(SimpleTestCase):
    """R42-4 — la phrase du refus du secours écrit ses kW à la française."""

    def test_la_pointe_sous_la_puissance_en_marche_a_la_virgule(self):
        from apps.calepinage.services.batterie_declaration import (
            refus_secours)
        refus = refus_secours([dict(
            APPAREIL, puissance_continue_kw=0.5, puissance_pointe_kw=0.2)], 4)
        phrase = refus[0].args[0]
        self.assertIn('la puissance au démarrage (0,2 kW)', phrase)
        self.assertIn('la puissance en marche (0,5 kW)', phrase)
        self.assertNotIn('0.2', phrase)
        self.assertNotIn('0.5', phrase)


class CoupuresDeclareesTest(SimpleTestCase):
    """ACAL796 — sans base : la forme des coupures, refus nommé."""

    COUPURES = {'nombre_par_an': 12, 'duree_h': 4, 'heure_debut': 18}

    def test_corps_conforme_accepte_et_null_efface(self):
        self.assertIn('coupures', CLES_BATTERIE)
        saisie = {'strategie': 'backup', 'coupures': dict(self.COUPURES)}
        valider_batterie(saisie)
        valider_secours(saisie)
        valider_secours({'coupures': None})
        saisie = CONTRAT_ENTREE['exemple_secours']['batterie']
        self.assertEqual(saisie['coupures'], self.COUPURES)
        valider_secours(saisie)

    def test_chaque_champ_faux_nomme_son_champ(self):
        cas = (
            (dict(self.COUPURES, heure_debut=24), 'heure_debut'),
            (dict(self.COUPURES, heure_debut=-1), 'heure_debut'),
            (dict(self.COUPURES, duree_h=0), 'duree_h'),
            (dict(self.COUPURES, nombre_par_an=1.5), 'nombre_par_an'),
            (dict(self.COUPURES, nombre_par_an=True), 'nombre_par_an'),
            ({'duree_h': 4, 'heure_debut': 18}, 'nombre_par_an'),
            ({'nombre_par_an': 12, 'duree_h': 4}, 'heure_debut'),
        )
        for coupures, champ in cas:
            with self.subTest(coupures=coupures):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_secours({'coupures': coupures})
                self.assertEqual(refus.exception.champ,
                                 'batterie.coupures.%s' % champ)
        with self.assertRaises(EntreeInvalide) as refus:
            valider_secours({'coupures': 'trois'})
        self.assertEqual(refus.exception.champ, 'batterie.coupures')


class GroupeAppointTest(SimpleTestCase):
    """ACAL800 — sans base : la forme du groupe d'appoint, refus nommé."""

    def _refus(self, groupe):
        from apps.calepinage.services.hors_reseau_declaration import (
            valider_hors_reseau,
        )

        with self.assertRaises(EntreeInvalide) as refus:
            valider_hors_reseau({'actif': True, 'groupe': groupe})
        return refus.exception.champ

    def test_corps_conforme_actif_faux_et_null_acceptes(self):
        from apps.calepinage.services.hors_reseau_declaration import (
            CLES_HORS_RESEAU, valider_hors_reseau,
        )

        self.assertIn('groupe', CLES_HORS_RESEAU)
        for groupe in (dict(GROUPE), {'actif': False}, None):
            valider_hors_reseau({'actif': True, 'groupe': groupe})
        corps = CONTRAT_ENTREE['exemple_hors_reseau_avance']['hors_reseau']
        self.assertEqual(corps['groupe'], GROUPE | {'soc_demarrage_pct': 20})
        valider_hors_reseau(corps)

    def test_demarrage_au_dessus_de_l_arret_nomme_le_demarrage(self):
        for demarrage in (80, 90):  # égal et au-dessus de l'arrêt
            with self.subTest(demarrage=demarrage):
                self.assertEqual(
                    self._refus(dict(GROUPE, soc_demarrage_pct=demarrage)),
                    'hors_reseau.groupe.soc_demarrage_pct')

    def test_la_regle_entre_deux_champs_est_un_refus_d_etat(self):
        """api-fuzz #1573 — démarrage ≥ arrêt : chaque champ est conforme au
        schéma publié, la vue répond 409 ; une faute de FORME reste un 400."""
        from apps.calepinage.services.hors_reseau_declaration import (
            valider_hors_reseau,
        )

        for groupe, etat in ((dict(GROUPE, soc_demarrage_pct=0, soc_arret_pct=0), True),
                             (dict(GROUPE, soc_demarrage_pct=90), True),
                             (dict(GROUPE, soc_demarrage_pct=-1), False),
                             (dict(GROUPE, puissance_kw=0), False)):
            with self.subTest(groupe=groupe):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_hors_reseau({'actif': True, 'groupe': groupe})
                self.assertIs(refus.exception.etat, etat)

    def test_chaque_faute_nomme_son_champ(self):
        cas = (
            (dict(GROUPE, puissance_kw=0), 'puissance_kw'),
            (dict(GROUPE, puissance_kw=True), 'puissance_kw'),
            (dict(GROUPE, soc_arret_pct=101), 'soc_arret_pct'),
            (dict(GROUPE, soc_demarrage_pct=-1), 'soc_demarrage_pct'),
            (dict(GROUPE, heures_max_par_jour=0), 'heures_max_par_jour'),
            (dict(GROUPE, heures_max_par_jour=24.5), 'heures_max_par_jour'),
            (dict(GROUPE, actif='oui'), 'actif'),
            (dict(GROUPE, carburant='diesel'), 'carburant'),
            ({'actif': True, 'puissance_kw': 5, 'soc_demarrage_pct': 20,
              'soc_arret_pct': 80}, 'heures_max_par_jour'),
        )
        for groupe, champ in cas:
            with self.subTest(groupe=groupe):
                self.assertEqual(self._refus(groupe),
                                 'hors_reseau.groupe.%s' % champ)
        self.assertEqual(self._refus('gros'), 'hors_reseau.groupe')


class SeuilsHorsReseauTest(SimpleTestCase):
    """ACAL790 — sans base : la forme des seuils, règle de
    ``services/hors_reseau.py::_seuils_de_protection``, refus nommé."""

    def test_veille_sous_l_arret_nomme_la_veille(self):
        from apps.calepinage.services.hors_reseau_declaration import (
            CLES_HORS_RESEAU, valider_hors_reseau,
        )

        self.assertIn('seuils', CLES_HORS_RESEAU)
        with self.assertRaises(EntreeInvalide) as refus:
            valider_hors_reseau({'seuils': {'veille_pct': 5,
                                            'entretien_pct': 5,
                                            'arret_pct': 10}})
        self.assertEqual(refus.exception.champ,
                         'hors_reseau.seuils.veille_pct')
        valider_hors_reseau({'actif': True, 'seuils': dict(SEUILS)})
        valider_hors_reseau({'seuils': None})  # null efface
        valider_hors_reseau(CONTRAT_ENTREE['exemple_hors_reseau_avance'][
            'hors_reseau'])

    def test_l_ordre_des_seuils_est_un_refus_d_etat(self):
        """api-fuzz #1573 (OqfKmz) — veille sous l'arrêt, entretien hors de
        l'intervalle : chaque seuil est conforme au schéma publié, la vue
        répond 409 ; un seuil hors de 0-100 % reste une faute de forme (400)."""
        from apps.calepinage.services.hors_reseau_declaration import (
            valider_hors_reseau,
        )

        cas = (({'veille_pct': 0, 'entretien_pct': 0, 'arret_pct': 99}, True),
               ({'veille_pct': 30, 'entretien_pct': 40, 'arret_pct': 10}, True),
               ({'veille_pct': 101, 'entretien_pct': 20, 'arret_pct': 10}, False))
        for seuils, etat in cas:
            with self.subTest(seuils=seuils):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_hors_reseau({'seuils': seuils})
                self.assertIs(refus.exception.etat, etat)


class RefusEnMotsHorsReseauTest(SimpleTestCase):
    """Lot 22 (règle du fondateur du 06/12/2026) — quand l'ERP refuse une
    saisie hors réseau, la phrase servie dit en clair ce qui ne va pas, avec le
    LIBELLÉ de l'écran : jamais un nom de clé (``snake_case``), « None » ni
    « null ». Les CLÉS du corps de refus (``champ``) ne changent pas : c'est
    ce que l'écran lit pour poser la phrase sous le bon champ."""

    #: Les mots que l'écran AFFICHE sur chaque <label> (``GroupeAppoint.jsx::CHAMPS_GROUPE``,
    #: ``SeuilsHorsReseau.jsx::SEUILS``, ``PanneauBatterie.jsx``), sans l'unité entre parenthèses.
    GROUPE_ACTIF = 'Il y a un groupe sur le site'
    PUISSANCE, DEMARRE, ARRETE, HEURES = ('Puissance du groupe', 'Démarre à', 'S’arrête à',
                                          'Heures de marche maximum par jour')
    VEILLE, ENTRETIEN, ARRET = 'Mise en veille', 'Recharge d’entretien', 'Arrêt complet'

    #: (corps déclaré, chemin du champ refusé, le ou les mots EXACTS de l'écran que la phrase porte).
    CAS = (
        ({'actif': True, 'groupe': {k: v for k, v in GROUPE.items() if k != 'soc_arret_pct'}},
         'hors_reseau.groupe.soc_arret_pct', ARRETE),
        ({'actif': True, 'groupe': dict(GROUPE, soc_demarrage_pct=None)},
         'hors_reseau.groupe.soc_demarrage_pct', DEMARRE),
        ({'actif': True, 'groupe': dict(GROUPE, heures_max_par_jour=None)},
         'hors_reseau.groupe.heures_max_par_jour', HEURES),
        ({'actif': True, 'groupe': dict(GROUPE, puissance_kw='abc')},
         'hors_reseau.groupe.puissance_kw', PUISSANCE),
        ({'actif': True, 'groupe': dict(GROUPE, puissance_kw=0)},
         'hors_reseau.groupe.puissance_kw', PUISSANCE),
        ({'actif': True, 'groupe': dict(GROUPE, soc_arret_pct=101)},
         'hors_reseau.groupe.soc_arret_pct', ARRETE),
        ({'actif': True, 'groupe': dict(GROUPE, soc_demarrage_pct=80)},
         'hors_reseau.groupe.soc_demarrage_pct', (DEMARRE, ARRETE)),
        ({'actif': True, 'groupe': dict(GROUPE, heures_max_par_jour=25)},
         'hors_reseau.groupe.heures_max_par_jour', HEURES),
        ({'actif': True, 'groupe': dict(GROUPE, actif='oui')},
         'hors_reseau.groupe.actif', GROUPE_ACTIF),
        ({'actif': True, 'groupe': dict(GROUPE, carburant_litres=3)},
         'hors_reseau.groupe.carburant_litres', (GROUPE_ACTIF, PUISSANCE, DEMARRE, ARRETE, HEURES)),
        ({'actif': True, 'groupe': 'gros'}, 'hors_reseau.groupe', (PUISSANCE, DEMARRE, ARRETE, HEURES)),
        ({'seuils': dict(SEUILS, veille_pct=None)},
         'hors_reseau.seuils.veille_pct', VEILLE),
        ({'seuils': {'veille_pct': 30, 'entretien_pct': 20}},
         'hors_reseau.seuils.arret_pct', ARRET),
        ({'seuils': dict(SEUILS, entretien_pct=130)},
         'hors_reseau.seuils.entretien_pct', ENTRETIEN),
        ({'seuils': dict(SEUILS, veille_pct='abc')},
         'hors_reseau.seuils.veille_pct', VEILLE),
        ({'seuils': 'bas'}, 'hors_reseau.seuils', (VEILLE, ENTRETIEN, ARRET)),
        ({'seuils': dict(veille_pct=5, entretien_pct=8, arret_pct=10)},
         'hors_reseau.seuils.veille_pct', (VEILLE, ARRET)),
        ({'seuils': dict(veille_pct=30, entretien_pct=5, arret_pct=10)},
         'hors_reseau.seuils.entretien_pct', (ENTRETIEN, ARRET, VEILLE)),
        # Le mode hors réseau lui-même : ``hors_reseau_declaration.py`` (hors du périmètre de ce lot) garde ses mots.
        ({'champ_inconnu_x': 1}, 'hors_reseau.champ_inconnu_x', 'mode hors réseau'),
        ('oui', 'hors_reseau', 'mode hors réseau'),
        ({'actif': 'oui'}, 'hors_reseau.actif', 'hors réseau'),
        ({'jours_autonomie': -1}, 'hors_reseau.jours_autonomie', 'Jours d’autonomie'),
        ({'etat_initial_kwh': -1}, 'hors_reseau.etat_initial_kwh', 'Énergie de départ'),
    )

    def test_aucun_refus_ne_sert_un_nom_technique_ni_none_ni_null(self):
        import re

        from apps.calepinage.services.hors_reseau_declaration import (
            valider_hors_reseau,
        )

        for corps, champ, mots in self.CAS:
            with self.subTest(champ=champ, corps=corps):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_hors_reseau(corps)
                texte = str(refus.exception)
                self.assertEqual(refus.exception.champ, champ)  # le contrat que l'écran lit
                for mot in ((mots,) if isinstance(mots, str) else mots):
                    self.assertIn(mot, texte)
                self.assertIsNone(re.search(r'[a-z]+_[a-z_]+|None|null', texte), texte)

    def test_aucune_phrase_ne_garde_l_ancien_vocabulaire_du_bandeau(self):
        """Un seul mot par champ : ni « Seuil de … » ni « seuil de … du groupe » ne subsistent en face d'un champ
        que l'écran nomme autrement (le mot du bandeau, ``LIBELLES_SIMPLES``, est celui de la <label>)."""
        from apps.calepinage.services.hors_reseau_declaration import (
            valider_hors_reseau,
        )

        for corps, champ, _mots in self.CAS:
            if not (champ.startswith('hors_reseau.groupe') or champ.startswith('hors_reseau.seuils')):
                continue
            with self.subTest(champ=champ):
                with self.assertRaises(EntreeInvalide) as refus:
                    valider_hors_reseau(corps)
                self.assertNotRegex(str(refus.exception).lower(), r"seuil d[e’' ]")


class BatterieDesigneeD_ACAL_157(SimpleTestCase):
    """D-ACAL-157 — désigner une batterie à l'étape Électrique : candidats, drapeau hybride décidé par le SERVEUR,
    refus d'un produit étranger / hors liste des batteries ; une entrée sans batterie intacte."""

    def _produit(self):
        return mock.Mock(pk=905, nom='Batterie 5,1 kWh')

    def _valider(self, postee, *, produit, en_liste=True, stockee=None, verdict='compatible'):
        from apps.calepinage.services.validation_batterie import _valider_batterie_designee

        liste = mock.Mock()
        liste.filter.return_value.exists.return_value = en_liste
        juge = {'statut': verdict, 'raisons': ['tension nominale 48 V hors de la plage 150-500 V de l\'onduleur']}
        with mock.patch('apps.stock.selectors.get_produit_scoped', return_value=produit), \
                mock.patch('apps.stock.selectors.produits_par_type_fiche_qs', return_value=liste), \
                mock.patch('apps.calepinage.services.electrique.entree_stockee', return_value=stockee or {}), \
                mock.patch('apps.calepinage.services.electrique.resoudre_materiel', return_value={}), \
                mock.patch('apps.calepinage.services.validation_batterie._verdict_batterie', return_value=juge):
            _valider_batterie_designee(mock.Mock(company=object()), {}, postee)

    def test_les_categories_de_candidats_portent_les_batteries_sans_fiche_exigee(self):
        from apps.calepinage.services.electrique import CATEGORIES_CANDIDATS, _champs_manquants

        self.assertIn(('batteries', 'batterie'), CATEGORIES_CANDIDATS)
        self.assertEqual(_champs_manquants('batterie', {}), [])
        self.assertTrue(_champs_manquants('optimiseur', {}))  # les autres rôles gardent leurs champs exigés

    def test_le_drapeau_hybride_suit_le_role_puis_la_fiche_puis_le_nom(self):
        from apps.calepinage.services.ratio_devis import onduleur_designe_est_hybride as hybride

        self.assertTrue(hybride({}, 'Onduleur X', ('onduleur_hybride', '')))        # rôle déclaré
        self.assertFalse(hybride({'bat_max_charge_kw': 5}, 'Hybrid X', ('onduleur_reseau', '')))  # le rôle tranche
        self.assertTrue(hybride({'bat_max_charge_kw': 5}, 'Onduleur X', ('', '')))   # port batterie publié
        self.assertTrue(hybride({}, 'Onduleur hybride Deye 20kW', ('', '')))          # le nom, en dernier
        self.assertFalse(hybride({'ac_kw': 10}, 'Onduleur réseau 10 kW', ('', '')))   # réseau : non
        self.assertFalse(hybride({}, '', ('', '')))                                    # rien lu : non

    def test_le_materiel_servi_ne_porte_hybride_que_sur_l_onduleur(self):
        from apps.calepinage.services.validation_batterie import drapeau_hybride

        resolu = {'onduleur': {'bat_max_decharge_kw': 6}, 'designations': {'onduleur': 'Onduleur X'},
                  'familles': {'onduleur': ('', '')}}
        self.assertEqual(drapeau_hybride('onduleur', resolu), {'hybride': True})
        self.assertEqual(drapeau_hybride('module', resolu), {})
        self.assertEqual(drapeau_hybride('optimiseur', resolu), {})

    def test_batterie_acceptee_quel_que_soit_l_onduleur_et_effacement_admis(self):
        # Pas de jugement sur l'onduleur à l'écriture : une batterie derrière son onduleur-chargeur est légitime.
        self._valider({'batterie': {'produit': 905, 'packs': 2}}, produit=self._produit())
        self._valider({'batterie': {'produit': None}}, produit=None)
        self._valider({'batterie': {'produit': ''}}, produit=None)

    def test_valider_batterie_appelle_la_designation_quand_le_calepinage_est_donne(self):
        from apps.calepinage.services.electrique import EntreeInvalide

        calepinage = mock.Mock(company=object())
        with mock.patch('apps.stock.selectors.get_produit_scoped', return_value=None):
            valider_batterie({'produit': 7})  # sans calepinage : la forme seule (comportement d'avant)
            with self.assertRaises(EntreeInvalide):
                valider_batterie({'produit': 7}, calepinage, {})

    def test_produit_d_une_autre_societe_sans_fiche_archive_ou_non_batterie_refuse(self):
        from apps.calepinage.services.electrique import EntreeInvalide

        with self.assertRaises(EntreeInvalide) as etranger:  # get_produit_scoped borne la société : None
            self._valider({'batterie': {'produit': 7}}, produit=None)
        self.assertEqual(etranger.exception.champ, 'batterie.produit')
        self.assertTrue(etranger.exception.introuvable)
        # Câble, « Installation clé en main », produit sans fiche ou archivé : hors de la liste des candidats.
        with self.assertRaises(EntreeInvalide) as hors_liste:
            self._valider({'batterie': {'produit': 8}}, produit=self._produit(), en_liste=False)
        self.assertEqual(hors_liste.exception.champ, 'batterie.produit')
        self.assertIn("n'est pas une batterie du catalogue", str(hors_liste.exception))

    def test_une_nouvelle_designation_incompatible_est_refusee_avec_la_phrase_du_juge_inconnu_passe(self):
        from apps.calepinage.services.electrique import EntreeInvalide

        with self.assertRaises(EntreeInvalide) as refus:
            self._valider({'batterie': {'produit': 905}}, produit=self._produit(), verdict='incompatible')
        self.assertEqual(refus.exception.champ, 'batterie.produit')
        self.assertIn('tension nominale 48 V hors de la plage 150-500 V', str(refus.exception))
        self._valider({'batterie': {'produit': 905}}, produit=self._produit(), verdict='inconnu')  # inconnu : offerte
        # Une désignation INCHANGÉE n'est pas rejugée (entrée existante réenregistrable).
        self._valider({'batterie': {'produit': 905}}, produit=self._produit(), verdict='incompatible',
                      stockee={'batterie': {'produit': 905}})

    def test_les_candidats_servis_portent_le_verdict_du_juge_et_la_batterie_du_devis(self):
        from apps.calepinage.services import validation_batterie as vb

        candidats = {'batteries': [{'id': 905}, {'id': 906}], 'onduleurs': []}
        verdicts = {905: {'batterie_onduleur': {'statut': 'compatible', 'raisons': []}},
                    906: {'batterie_onduleur': {'statut': 'incompatible', 'raisons': ['48 V sous un onduleur HT']}}}
        resolu = {'produits': {'module': 11, 'onduleur': 12}}
        bloc = {'produit': 905, 'designation': 'Batterie du devis', 'quantite': 3.0}
        with mock.patch('apps.ventes.selectors.compatibilite_du_materiel',
                        side_effect=lambda panneau, onduleur, company, batterie: verdicts[batterie]), \
                mock.patch('apps.stock.selectors_disponibilite.produits_en_stock', return_value={905}), \
                mock.patch('apps.calepinage.services.equipements.equipements_du_calepinage',
                           return_value={'batterie': bloc}):
            sortie = vb.enrichir_candidats(mock.Mock(company=object()), candidats, resolu)
        self.assertEqual(sortie['batteries'][0]['compatibilite'], {'statut': 'compatible', 'raisons': []})
        self.assertEqual(sortie['batteries'][1]['compatibilite']['statut'], 'incompatible')
        # D-ACAL-71 (ACAL1318) — « En stock » : vrai quand le stock réel en a, sinon None (jamais False).
        self.assertEqual([ligne['en_stock'] for ligne in sortie['batteries']], [True, None])
        self.assertEqual(sortie['batterie_du_devis'],
                         {'produit_id': 905, 'designation': 'Batterie du devis', 'packs': 3})
        # Sans onduleur résolu : « inconnu » (jamais « incompatible »), sans appeler le juge ; sans devis : None.
        with mock.patch('apps.ventes.selectors.compatibilite_du_materiel') as juge, \
                mock.patch('apps.stock.selectors_disponibilite.produits_en_stock', return_value=set()), \
                mock.patch('apps.calepinage.services.equipements.equipements_du_calepinage',
                           return_value={'batterie': None}):
            sortie = vb.enrichir_candidats(mock.Mock(company=object()), {'batteries': [{'id': 905}]}, {'produits': {}})
        juge.assert_not_called()
        self.assertEqual(sortie['batteries'][0]['compatibilite']['statut'], 'inconnu')
        self.assertIsNone(sortie['batterie_du_devis'])

    def test_en_stock_touche_les_roles_scope_societe_sans_prix_ni_quantite(self):
        from apps.calepinage.services import validation_batterie as vb

        candidats = {'modules': [{'id': 1}, {'id': 2}], 'onduleurs': [{'id': 3}], 'optimiseurs': [], 'batteries': []}
        societe = object()
        with mock.patch('apps.stock.selectors_disponibilite.produits_en_stock', return_value={1, 3}) as lu, \
                mock.patch('apps.calepinage.services.equipements.equipements_du_calepinage',
                           return_value={'batterie': None}):
            sortie = vb.enrichir_candidats(mock.Mock(company=societe), candidats, {'produits': {}})
        self.assertEqual([ligne['en_stock'] for ligne in sortie['modules']], [True, None])
        self.assertEqual(sortie['onduleurs'][0]['en_stock'], True)
        self.assertEqual(lu.call_count, 2)  # une lecture par rôle non vide, jamais par ligne
        self.assertEqual(lu.call_args_list[0].args[0], societe)  # la société du calepinage, jamais du corps
        self.assertTrue(all(set(ligne) <= {'id', 'en_stock'} for ligne in sortie['modules']))  # ni prix ni quantité

    def test_une_designation_inchangee_reste_reenregistrable_meme_sans_fiche(self):
        # La fixture / l'entrée qui porte déjà une batterie sans fiche : renvoyée telle quelle, elle passe.
        self._valider({'batterie': {'produit': 905, 'packs': 3}}, produit=self._produit(), en_liste=False,
                      stockee={'batterie': {'produit': 905, 'packs': 2}})
        from apps.calepinage.services.electrique import EntreeInvalide

        with self.assertRaises(EntreeInvalide):  # un AUTRE produit hors liste reste refusé
            self._valider({'batterie': {'produit': 906}}, produit=self._produit(), en_liste=False,
                          stockee={'batterie': {'produit': 905}})

    def test_sans_batterie_rien_n_est_juge(self):
        self._valider({'dc_m': 12}, produit=None)                    # une saisie sans batterie : aucun effet
        self._valider({'batterie': {'strategie': 'autoconsommation'}}, produit=None)  # sans produit : aucun effet

    def test_une_entree_sans_batterie_garde_ses_options_donc_ses_empreintes(self):
        from apps.calepinage.services.electrique import _options_entree

        entree = {'regime': 'TT', 'dc_m': 12, 'onduleur_produit': 901}
        avant = _options_entree(dict(entree))
        self._valider(dict(entree), produit=None)  # la validation n'écrit ni ne modifie rien
        self.assertEqual(_options_entree(dict(entree)), avant)
        self.assertNotIn('batterie', entree)
