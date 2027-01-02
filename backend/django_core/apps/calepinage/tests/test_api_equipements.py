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

from django.test import SimpleTestCase

from apps.calepinage.models import Calepinage
from apps.calepinage.services.arbitrage_devis import (
    ArbitrageRefuse, _comparer, _reprises_du_devis, _signaler_au_verdict, _choix_par_article,
)
from apps.crm.models import Client
from apps.stock.models import FicheTechnique, Produit
from apps.ventes.models import Devis, LigneDevis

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

    def test_l96f6_un_brouillon_qui_porte_un_autre_materiel_n_est_pas_a_jour(self):
        """L96F-6 — la page disait « Devis à jour » au-dessus de « Le calepinage et le devis en brouillon ne portent
        pas les mêmes éléments ». Tant que la question se pose, ``devis_lie.a_jour`` est faux aux deux endroits qui
        le servent ; l'écart levé, la règle de ventes reprend la main ; un devis envoyé n'est pas jugé ici."""
        from apps.calepinage.services.equipements import devis_lie_et_pose
        from apps.calepinage.views.calepinages import _devis_lie_resume

        contexte = {'devis': {'id': self.lie.pk, 'reference': self.lie.reference, 'statut': 'brouillon'}}
        phrase = self.api.get(self.url).data['phrase']
        self.assertIn('ne portent pas les mêmes éléments : onduleur', phrase)
        with mock.patch('apps.ventes.selectors_calepinage.devis_a_jour', return_value=True), \
                mock.patch('apps.ventes.selectors_conception.ecart_du_devis_lie', return_value=None):
            calepinage = Calepinage.objects.get(pk=self.calepinage.pk)
            self.assertIs(_devis_lie_resume(contexte, self.lie, self.user, calepinage)['a_jour'], False)
            servi = devis_lie_et_pose(calepinage)
            self.assertIs(servi['a_jour'], False)
            self.assertEqual(servi['ecart'], phrase)
            # L'écart levé : le même onduleur des deux côtés.
            calepinage.resultat = {'entree_electrique': {'onduleur_produit': self.vendu.pk, 'nombre_onduleurs': 1}}
            calepinage.save()
            self.assertIs(_devis_lie_resume(contexte, self.lie, self.user, calepinage)['a_jour'], True)
            self.assertEqual(devis_lie_et_pose(calepinage)['a_jour'], True)
            self.assertNotIn('ecart', devis_lie_et_pose(calepinage))
            # Envoyé : aucune question ne se pose, le verdict de ventes est servi tel quel.
            calepinage.resultat = {'entree_electrique': {'onduleur_produit': self.choisi.pk, 'nombre_onduleurs': 1}}
            calepinage.save()
            Devis.objects.filter(pk=self.lie.pk).update(statut='envoye')
            envoye = Devis.objects.get(pk=self.lie.pk)
            self.assertIs(_devis_lie_resume(contexte, envoye, self.user, Calepinage.objects.get(pk=calepinage.pk))
                          ['a_jour'], True)
        for verdict in (False, None):  # un verdict de ventes déjà faux ou inconnu n'est jamais réécrit
            with mock.patch('apps.ventes.selectors_calepinage.devis_a_jour', return_value=verdict):
                self.assertIs(_devis_lie_resume(contexte, self.lie, self.user, self.calepinage)['a_jour'], verdict)

    def test_lot90_a64_un_nettoyage_range_panneau_n_est_pas_compte(self):
        """Lot 90, A64 — « Quel matériel garder ? » disait 11 panneaux pour 9 vendus : l'ancienne ligne « Nettoyage des
        panneaux » × 2 porte encore le rôle rangé « panneau »."""
        panneau = self._produit(nom='Panneau Jinko 550W', type_fiche='panneau')
        service = Produit.objects.create(company=self.company, nom='Nettoyage des panneaux', sku='NET', prix_vente=100)
        for produit, quantite in ((panneau, 9), (service, 2)):
            self.lie.lignes.create(produit=produit, designation=produit.nom, quantite=quantite, prix_unitaire=100,
                                   role_devis='panneau')
        pose = {'produit': panneau.pk, 'designation': panneau.nom, 'quantite': 10}
        with mock.patch('apps.calepinage.services.arbitrage_devis._panneaux_retenus', return_value=pose):
            ecarts = {e['element']: e for e in self.api.get(self.url).data['ecarts']}
        self.assertEqual(ecarts['panneau']['devis']['quantite'], 9)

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

    def test_lot90_pompage_compare_pompe_et_variateur_jamais_un_onduleur(self):
        """D-ACAL-321/322 — un devis avec pompe et variateur : la question porte sur la pompe et le variateur du
        dimensionnement, jamais sur l'onduleur que l'étape Électrique jugerait. Le choix est noté, le devis intact ;
        le variateur du calcul change : sa question se repose."""
        pompe, autre, variateur, calcule = (Produit.objects.create(
            company=self.company, nom=nom, sku=f'LOT90-{nom}', prix_achat=Decimal('999'), prix_vente=Decimal('1500'),
            role_pompage=role, pompe_kw=Decimal(kw)) for nom, role, kw in (
                ('Pompe 5,5 kW', 'pompe', '5.5'), ('Pompe 7,5 kW', 'pompe', '7.5'),
                ('Variateur 5,5 kW', 'variateur_pompage', '5.5'),
                ('Variateur 7,5 kW', 'variateur_pompage', '7.5')))
        self.lie.lignes.all().delete()
        for produit in (pompe, variateur):
            LigneDevis.objects.create(devis=self.lie, produit=produit, designation=produit.nom, quantite=Decimal('1'),
                                      prix_unitaire=Decimal('100'), type_ligne='produit')

        def dimensionner(du_calcul):
            self.calepinage.refresh_from_db()
            Calepinage.objects.filter(pk=self.calepinage.pk).update(resultat={**self.calepinage.resultat, **{
                'pompage_dernier': {'pompe': {'produit': autre.pk, 'nom': autre.nom},
                                    'variateur': {'produit': du_calcul.pk, 'nom': du_calcul.nom}}}})

        dimensionner(calcule)
        servi = self.api.get(self.url).data
        self.assertEqual([(e['element'], e['devis']['produit'], e['calepinage']['produit'], e['choisi'])
                          for e in servi['ecarts']],
                         [('pompe', pompe.pk, autre.pk, None), ('variateur', variateur.pk, calcule.pk, None)])
        self.assertIn('pompe, variateur', servi['phrase'])
        self.assertNotIn('prix', str(servi))
        exemple = json.loads((Path(__file__).resolve().parents[1] / 'contract_samples' / 'calepinage_ecarts_devis.json'
                              ).read_text(encoding='utf-8'))['exemple_pompage']
        self.assertEqual([set(e) for e in servi['ecarts']], [set(e) for e in exemple['ecarts']])
        lignes = list(self.lie.lignes.order_by('pk').values_list('produit_id', 'quantite'))
        reponse = self.api.post(self.url_choix, {'garde': {'pompe': 'devis', 'variateur': 'calepinage'},
                                                 'jeton': servi['jeton']}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual([e['choisi'] for e in reponse.data['ecarts']], ['devis', 'calepinage'])
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.resultat['pompage_saisie']['pompe_gardee'], 'devis')
        self.assertEqual(self.calepinage.resultat['entree_electrique'],
                         {'onduleur_produit': self.choisi.pk, 'nombre_onduleurs': 1})
        self.assertEqual(list(self.lie.lignes.order_by('pk').values_list('produit_id', 'quantite')), lignes)
        dimensionner(autre)
        self.assertEqual([e['choisi'] for e in self.api.get(self.url).data['ecarts']], ['devis', None])
        dimensionner(variateur)
        self.assertEqual([e['element'] for e in self.api.get(self.url).data['ecarts']], ['pompe'])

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
                                  prix_unitaire=batterie.prix_vente, type_ligne='produit', variante='')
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

    def test_hybride_designe_le_devis_garde_sa_batterie_et_la_question_le_dit(self):
        """Lot 90 (B46) — l'hybride du calepinage est celui du devis, seule la batterie diffère. « Garder le
        calepinage » laissait la batterie au devis (D-ACAL-159) : le geste promettait son retrait, et la question
        revenait. Mutant « refus seulement quand l'onduleur diffère » : 200, rouge."""
        hybride = self._produit(nom='Onduleur hybride 8 kW', type_fiche='onduleur')
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie')
        self.lie.lignes.update(produit=hybride, designation=hybride.nom)
        LigneDevis.objects.create(devis=self.lie, produit=batterie, designation=batterie.nom, quantite=Decimal('1'),
                                  prix_unitaire=Decimal('100'), type_ligne='produit', variante='')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(
            resultat={'entree_electrique': {'onduleur_produit': hybride.pk, 'nombre_onduleurs': 1}})
        Devis.objects.filter(pk=self.lie.pk).update(roof_layout={'_designations': {'onduleur': hybride.pk}})
        servi = self.api.get(self.url).data
        ecart, = servi['ecarts']
        self.assertEqual(ecart['element'], 'batterie')
        self.assertNotIn('retirée', ecart['geste'])
        self.assertIn('Onduleur hybride 8 kW', ecart['geste'])
        refus = self.api.post(self.url_choix, {'garde': 'calepinage', 'jeton': servi['jeton']}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertIn('onduleur réseau', refus.data['garde'])
        self.assertEqual(ecart['calepinage_refuse'], refus.data['garde'])  # B61 : dit avant, l'écran grise ce côté
        self.assertEqual(self.api.get(self.url).data['jeton'], servi['jeton'])

    def test_batterie_saisie_a_la_main_la_question_dit_qu_elle_reste(self):
        """Lot 90 (B48) — « sans batterie » devant une batterie au prix ou à la quantité tapés : la mise à jour la
        gardait et la question revenait. Le refus la nomme ; au prix du catalogue, le choix passe."""
        batterie = self._produit(nom='Batterie 5 kWh', type_fiche='batterie')
        LigneDevis.objects.create(devis=self.lie, produit=batterie, designation=batterie.nom, quantite=Decimal('1'),
                                  prix_unitaire=batterie.prix_vente, type_ligne='produit', variante='')
        Calepinage.objects.filter(pk=self.calepinage.pk).update(roof_layout={'version': 2, 'zones': []})
        ligne = self.lie.lignes.filter(produit=batterie)

        def choisir_sans():
            servi = self.api.get(self.url).data
            ecart, = [e for e in servi['ecarts'] if e['element'] == 'batterie']
            return ecart['geste'], self.api.post(
                self.url_choix, {'garde': 'calepinage', 'jeton': servi['jeton']}, format='json')

        for champs in ({'prix_unitaire': batterie.prix_vente + 1}, {'quantite_manuelle': True},
                       {'prix_manuel': True}, {'remise': Decimal('5')}):
            with self.subTest(**champs):
                avant = ligne.values(*champs).get()
                ligne.update(**champs)
                geste, refus = choisir_sans()
                self.assertEqual(refus.status_code, 409, refus.data)
                for phrase in (geste, refus.data['garde']):
                    self.assertIn('« Batterie 5 kWh » porte un prix ou une quantité saisis à la main', phrase)
                self.assertTrue(ligne.exists())
                ligne.update(**avant)
        geste, accepte = choisir_sans()
        self.assertNotIn('saisis à la main', geste)
        self.assertEqual(accepte.status_code, 200, accepte.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout['scenarioSource'], 'choix')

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
