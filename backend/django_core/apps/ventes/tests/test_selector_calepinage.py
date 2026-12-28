"""CAL28 — le lien INVERSE : quel calepinage pilote ce devis ?

Ce qui est prouvé ici :

* un devis AVEC calepinage rend ``{id, titre, layout_hash, a_jour}`` ;
* un devis SANS calepinage rend ``None`` ;
* ``a_jour`` est une COMPARAISON des deux empreintes — jamais un recalcul de
  géométrie — et vaut ``None`` (inconnu) quand une empreinte manque ;
* un calepinage d'une AUTRE société n'est jamais rendu ;
* ``apps.ventes`` n'importe AUCUN modèle de ``apps.calepinage`` (la lecture
  passe par son ``selectors.py``) — ce que ``lint-imports`` garde en CI.

Run :
    python manage.py test apps.ventes.tests.test_selector_calepinage -v2
"""
import pathlib
import re

from django.test import TestCase

from apps.calepinage.models import Calepinage
from apps.crm.models import Client
from apps.ventes.models import Devis
from apps.ventes.selectors import calepinage_du_devis
from authentication.models import Company

RACINE_VENTES = pathlib.Path(__file__).resolve().parents[1]


class SelectorCalepinageTest(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='Cal28 Co',
                                              slug='cal28-co')
        self.autre = Company.objects.create(nom='Voisine Cal28',
                                            slug='voisine-cal28')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Atlas 28')
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-202609-2800', layout_hash='a' * 64)

    def test_devis_sans_calepinage_rend_none(self):
        self.assertIsNone(calepinage_du_devis(self.devis))

    def test_devis_avec_calepinage_rend_le_bloc(self):
        Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='Villa Anfa', layout_hash='a' * 64)
        bloc = calepinage_du_devis(self.devis)
        # R2-12 — ``reference`` (CAL-AAMM-NNNN) est ADDITIVE (contrat
        # ``calepinage_du_devis.json``, lue par ``BlocCalepinageDevis.jsx``).
        self.assertEqual(set(bloc), {'id', 'titre', 'reference', 'layout_hash', 'a_jour', 'ecart',
                                     'non_reprise', 'articles', 'origine_batterie', 'productions'})
        self.assertEqual(bloc['titre'], 'Villa Anfa')
        self.assertTrue(bloc['a_jour'])

    def test_acal2148_le_devis_qui_garde_son_calcul_de_batterie_le_dit(self):
        """ACAL2148 (L93F, Z5) — le calepinage n'a pas simulé de batterie, ou le devis n'a pas pu lire sa simulation :
        l'option « avec » vient du calcul du devis et le bloc le dit, brouillon comme envoyé. Rien quand la
        simulation est lue, sans batterie, ni sur un autre marché."""
        import json

        from apps.ventes.horaire.batterie_servie import CLE_BLOC, CLE_REFUS

        Calepinage.objects.create(company=self.company, client=self.client_a, devis=self.devis,
                                  titre='Villa Anfa', layout_hash='a' * 64)

        def dit(etude, *, mode='residentiel', statut='brouillon'):
            Devis.objects.filter(pk=self.devis.pk).update(
                etude_params={'etude_horaire': etude}, mode_installation=mode, statut=statut)
            return calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))['origine_batterie']

        avec = {'batterie_kwh_utile': 4.6}
        contrat = json.loads((RACINE_VENTES.parent / 'calepinage' / 'contract_samples' / 'calepinage_du_devis.json')
                             .read_text(encoding='utf-8'))
        phrase = contrat['exemple_partiel']['calepinage']['origine_batterie']
        self.assertEqual(dit(avec), phrase)
        self.assertEqual(dit(avec, statut='envoye'), phrase)
        self.assertEqual(dit(dict(avec, **{CLE_REFUS: {'motif': 'la simulation est périmée'}})),
                         phrase[:-1] + ' (la simulation est périmée).')
        self.assertIsNone(dit(dict(avec, **{CLE_BLOC: {'source': 'calepinage'}})))
        self.assertIsNone(dit({'batterie_kwh_utile': None}))
        self.assertIsNone(dit(avec, mode='commercial'))

    def test_p98_03_onduleur_different_l_ecart_montre_les_deux(self):
        """P98-03 — même pose, autre onduleur : « à jour » est faux, les deux articles sont servis ; un devis
        envoyé garde le verdict d'avant. Forme : ``exemple_articles`` du contrat."""
        import json

        from apps.stock.models import Produit

        def onduleur(sku, nom):
            return Produit.objects.create(company=self.company, sku=sku, nom=nom, prix_vente=9000, prix_achat=1)

        designe = onduleur('P9803-5', "Onduleur réseau d'essai 5kW Monophasé")
        vendu = onduleur('P9803-8', "Onduleur réseau d'essai 8kW Monophasé")
        Produit.objects.filter(pk=vendu.pk).update(marque='Marque A')
        self.devis.lignes.create(produit=vendu, designation=vendu.nom, quantite=1, prix_unitaire=9000)
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis, titre='Villa Anfa', layout_hash='a' * 64,
            resultat={'entree_electrique': {'onduleur_produit': designe.pk, 'nombre_onduleurs': 1}})
        bloc = calepinage_du_devis(self.devis)
        contrat = json.loads((RACINE_VENTES.parent / 'calepinage' / 'contract_samples' / 'calepinage_du_devis.json')
                             .read_text(encoding='utf-8'))['exemple_articles']['calepinage']
        attendu = [{**contrat['articles'][0],
                    'devis': {**contrat['articles'][0]['devis'], 'produit': vendu.pk},
                    'calepinage': {**contrat['articles'][0]['calepinage'], 'produit': designe.pk}}]
        self.assertEqual((bloc['a_jour'], bloc['ecart'], bloc['articles']), (False, contrat['ecart'], attendu))

        Devis.objects.filter(pk=self.devis.pk).update(statut='envoye')
        envoye = calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))
        self.assertEqual((envoye['a_jour'], envoye['articles']), (True, []))
        Devis.objects.filter(pk=self.devis.pk).update(statut='brouillon')
        calepinage.resultat['entree_electrique']['onduleur_produit'] = vendu.pk
        calepinage.save(update_fields=['resultat'])
        self.assertTrue(calepinage_du_devis(Devis.objects.get(pk=self.devis.pk))['a_jour'])

    def test_empreintes_divergentes_a_jour_faux(self):
        Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='Villa Anfa', layout_hash='b' * 64)
        self.assertFalse(calepinage_du_devis(self.devis)['a_jour'])

    def test_empreinte_manquante_a_jour_inconnu(self):
        Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='Villa Anfa')
        bloc = calepinage_du_devis(self.devis)
        self.assertIsNone(bloc['a_jour'])
        self.assertIsNone(bloc['layout_hash'])

    def test_calepinage_d_une_autre_societe_jamais_rendu(self):
        Calepinage.objects.create(
            company=self.autre, lead_id=1, devis=self.devis,
            titre='Chez la voisine', layout_hash='a' * 64)
        self.assertIsNone(calepinage_du_devis(self.devis))

    def test_acal2056_production_annoncee_dit_si_le_devis_est_signe(self):
        """ACAL2056 — clé additive ``signe`` : une ``DevisSignature`` avec
        consentement ⇒ vrai ; aucune, ou une acceptation enregistrée au bureau
        (sans consentement, D3) ⇒ faux. Mutant : clé absente, toujours fausse,
        ou vraie dès qu'une ligne existe ⇒ rouge."""
        from unittest import mock

        from django.utils import timezone

        from apps.ventes.models import DevisSignature
        from apps.ventes.selectors_calepinage import (
            production_annoncee_du_devis)

        lire = 'apps.ventes.horaire.productible_pose.diagnostic_base_de_production'
        with mock.patch(lire, return_value=(None, 'base de la ville')):
            bloc = production_annoncee_du_devis(self.devis.pk, self.company)
            self.assertIs(bloc['signe'], False)
            self.assertEqual(set(bloc), {
                'regles_a_jour', 'servie', 'incomplete', 'motif', 'signe', 'cree_apres_le_niveau'})
            trace = DevisSignature.objects.create(
                company=self.company, devis=self.devis,
                signataire_nom='Signataire', consentement_explicite=False,
                consent_esign=False, signed_at=timezone.now())
            self.assertIs(
                production_annoncee_du_devis(self.devis.pk, self.company)['signe'],
                False)
            DevisSignature.objects.filter(pk=trace.pk).update(
                consentement_explicite=True)
            self.assertIs(
                production_annoncee_du_devis(self.devis.pk, self.company)['signe'],
                True)
            self.assertIsNone(production_annoncee_du_devis(self.devis.pk, self.autre))

    def test_acal2055_le_bloc_dit_si_le_devis_est_cree_apres_le_niveau(self):
        """ACAL2055 — clé additive ``cree_apres_le_niveau`` : créé STRICTEMENT
        après le 21/11/2026 ⇒ vrai ; le jour même ou avant ⇒ faux ; sans date
        ⇒ faux. Mutant : inverser la comparaison ⇒ rouge."""
        from datetime import datetime, timezone as fuseau
        from types import SimpleNamespace
        from unittest import mock

        from apps.ventes.selectors_calepinage import (
            production_annoncee_du_devis)

        lire = 'apps.ventes.horaire.productible_pose.diagnostic_base_de_production'
        with mock.patch(lire, return_value=(None, 'base de la ville')):
            for jour, attendu in ((22, True), (21, False), (20, False)):
                Devis.objects.filter(pk=self.devis.pk).update(
                    regles_calcul=14,
                    date_creation=datetime(2026, 11, jour, 12, tzinfo=fuseau.utc))
                bloc = production_annoncee_du_devis(self.devis.pk, self.company)
                self.assertIs(bloc['regles_a_jour'], False)
                self.assertIs(bloc['cree_apres_le_niveau'], attendu, jour)
            sans_date = SimpleNamespace(
                mode_installation='', regles_calcul=14, date_creation=None)
            with mock.patch('apps.ventes.models.Devis.objects') as objets:
                objets.filter.return_value.first.return_value = sans_date
                bloc = production_annoncee_du_devis(self.devis.pk, self.company)
            self.assertIs(bloc['cree_apres_le_niveau'], False)

    def test_ventes_n_importe_aucun_modele_calepinage(self):
        motif = re.compile(r'from\s+apps\.calepinage\.models|'
                           r'import\s+apps\.calepinage\.models')
        for fichier in RACINE_VENTES.rglob('*.py'):
            if 'tests' in fichier.parts or 'migrations' in fichier.parts:
                continue
            self.assertIsNone(
                motif.search(fichier.read_text(encoding='utf-8')),
                f'{fichier.name} importe apps.calepinage.models : la lecture '
                'cross-app passe par son selectors.py.')


class SerializerCalepinageTest(TestCase):
    """CAL28/CAL40 — la clé ``calepinage`` est PUBLIÉE par la fiche devis.

    Le sélecteur existait déjà ; aucun sérialiseur ne le publiait, donc le
    bloc ``BlocCalepinageDevis`` (CAL40) ne recevait jamais sa donnée. La
    forme rendue est EXACTEMENT celle que le bloc lit
    (``{id, titre, layout_hash, a_jour}``) — pas une seconde forme.
    """

    def setUp(self):
        self.company = Company.objects.create(nom='Cal40 Co', slug='cal40-co')
        self.client_a = Client.objects.create(company=self.company,
                                              nom='Atlas 40')
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-202609-4000', layout_hash='a' * 64)

    def _serialiser(self):
        from apps.ventes.serializers import DevisSerializer
        return DevisSerializer(self.devis).data

    def test_fiche_devis_publie_le_bloc(self):
        Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='Villa Anfa', layout_hash='a' * 64)
        bloc = self._serialiser()['calepinage']
        # R2-12 — ``reference`` (CAL-AAMM-NNNN) est ADDITIVE (contrat
        # ``calepinage_du_devis.json``, lue par ``BlocCalepinageDevis.jsx``).
        self.assertEqual(set(bloc), {'id', 'titre', 'reference', 'layout_hash', 'a_jour', 'ecart',
                                     'non_reprise', 'articles', 'origine_batterie', 'productions'})
        self.assertEqual(bloc['titre'], 'Villa Anfa')
        self.assertTrue(bloc['a_jour'])

    def test_l93f16_la_fiche_sert_la_production_que_le_pdf_imprime(self):
        """L93F-16 — Résultats envoie sur le devis « pour voir sa production » : la fiche la sert, celle du rendu, une
        par option ; rien en pompage ni sans rendu."""
        from apps.stock.models import Produit
        from apps.ventes.horaire.etude_du_rendu import productions_du_rendu

        Calepinage.objects.create(company=self.company, client=self.client_a, devis=self.devis,
                                  titre='Villa Anfa', layout_hash='a' * 64)
        Devis.objects.filter(pk=self.devis.pk).update(mode_installation='residentiel')
        for nom, quantite in (('Panneau Canadian Solar 710W', 8), ('Onduleur réseau Huawei 5kW Monophasé', 1)):
            produit = Produit.objects.create(company=self.company, nom=nom, sku=f'L93F16-{quantite}', prix_achat=1,
                                             prix_vente=1200, quantite_stock=50)
            self.devis.lignes.create(produit=produit, designation=nom, quantite=quantite, prix_unitaire=1200)
        self.devis.refresh_from_db()
        servies = self._serialiser()['calepinage']['productions']
        from apps.ventes.quote_engine.builder import build_quote_data
        self.assertEqual(servies, {'unique': build_quote_data(self.devis, {})['prod_kwh']})
        self.assertGreater(servies['unique'], 0)
        data = {'prod_kwh': 5581, 'prod_kwh_sans': 10289, 'prod_kwh_avec': 5581}
        self.assertEqual(productions_du_rendu(self.devis, {'nb_options': 2}, data), {'sans': 10289, 'avec': 5581})
        self.assertIsNone(productions_du_rendu(self.devis, {'nb_options': 1}, None))
        self.devis.mode_installation = 'agricole'
        self.assertIsNone(productions_du_rendu(self.devis, {'nb_options': 1}, data))

    def test_devis_sans_calepinage_publie_none(self):
        self.assertIsNone(self._serialiser()['calepinage'])

    def test_en_liste_la_cle_vaut_none_pas_une_requete_par_devis(self):
        from apps.ventes.serializers import DevisSerializer
        Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='Villa Anfa', layout_hash='a' * 64)
        lignes = DevisSerializer([self.devis], many=True).data
        self.assertIsNone(lignes[0]['calepinage'])

    def test_le_champ_est_en_lecture_seule(self):
        from apps.ventes.serializers import DevisSerializer
        self.assertTrue(DevisSerializer().fields['calepinage'].read_only)
