"""CALX46 — le calepinage d'un devis est PUBLIÉ, et il l'est SUR LE CONTRAT.

POURQUOI CE FICHIER EXISTE À CÔTÉ DE ``test_selector_calepinage.py``
--------------------------------------------------------------------
Ce dernier prouve que le sélecteur et le sérialiseur rendent bien
``{id, titre, layout_hash, a_jour}`` — mais il l'affirme AVEC SES PROPRES
MOTS. C'est exactement la deuxième source de vérité qui a tué l'écran « AO
Tableau de bord » le 03/08/2026 : deux suites vertes, chacune vérifiant sa
propre hypothèse, personne ne vérifiant le LIEN.

Ici, la forme attendue n'est pas retapée : elle est LUE dans le document
partagé ``apps/calepinage/contract_samples/calepinage_du_devis.json``
(CALX45), le MÊME fichier que le test d'écran
``frontend/src/features/ventes/BlocCalepinageDevis.test.jsx`` importe. Si le
serveur change de forme, l'exemple doit changer, et les DEUX suites cassent
ensemble — sans réunion, sans discipline humaine.

Ce qui est prouvé :

* les quatre états du contrat (à jour / à rejouer / inconnu / aucun) portent
  EXACTEMENT les clés que le serveur sert ;
* un devis SANS calepinage publie la clé ``calepinage`` à ``None`` — clé
  PRÉSENTE, jamais absente, jamais un objet vide (le bloc disparaît alors de
  l'écran au lieu d'afficher un cadre creux) ;
* un calepinage PÉRIMÉ publie ``a_jour: False`` — le badge « à rejouer » ;
* une empreinte manquante d'un côté publie ``a_jour: None`` (INCONNU), jamais
  ``False`` : on ne déclare pas « périmé » ce qu'on n'a pas mesuré ;
* le calepinage d'une AUTRE société n'est jamais servi (multi-tenant) ;
* le champ est en LECTURE SEULE — la donnée appartient à ``apps.calepinage``.

Run :
    python manage.py test apps.ventes.tests.test_calx46_calepinage_du_devis -v2
"""
import json
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase, TestCase

from apps.calepinage.models import Calepinage
from apps.ventes import selectors_calepinage
from apps.ventes.domain import concordance_calepinage
from apps.ventes.selectors import calepinage_du_devis
from apps.ventes.serializers import DevisSerializer
from testkit.factories import ClientFactory, CompanyFactory, DevisFactory, LigneDevisFactory, ProduitFactory

#: Le document PARTAGÉ (PACT10) — jamais une charge utile retapée ici.
CONTRAT = (Path(__file__).resolve().parents[2] / 'calepinage'
           / 'contract_samples' / 'calepinage_du_devis.json')

#: Les empreintes d'essai : visiblement factices, jamais un vrai hash client.
EMPREINTE = 'a' * 64
EMPREINTE_AUTRE = 'b' * 64


def document():
    return json.loads(CONTRAT.read_text(encoding='utf-8'))


def bloc_du_contrat(variante='exemple'):
    """Le bloc ``calepinage`` d'un état du contrat committé."""
    return document()[variante]['calepinage']


class ContratCalepinageDuDevisTest(SimpleTestCase):
    """Le document partagé est complet et dit bien ce qu'il prétend dire."""

    def test_le_document_porte_les_trois_cles_du_format(self):
        doc = document()
        for cle in ('endpoint', 'pourquoi', 'exemple'):
            self.assertIn(cle, doc, f'clé « {cle} » absente du contrat.')

    def test_l_endpoint_est_le_detail_d_un_devis(self):
        self.assertEqual(document()['endpoint'],
                         'GET /api/django/ventes/devis/<int:pk>/')

    def test_les_quatre_etats_existent_et_partagent_la_meme_forme(self):
        doc = document()
        attendues = {'id', 'titre', 'reference', 'layout_hash', 'a_jour', 'ecart', 'non_reprise', 'articles'}
        for variante, a_jour in (('exemple', True),
                                 ('exemple_a_rejouer', False),
                                 ('exemple_inconnu', None),
                                 ('exemple_articles', False),
                                 ('exemple_onduleur_trop_petit', True),
                                 ('exemple_non_repris', False)):
            self.assertIn(variante, doc, variante)
            bloc = doc[variante]['calepinage']
            self.assertEqual(set(bloc), attendues, variante)
            self.assertIs(bloc['a_jour'], a_jour, variante)

    def test_l_etat_vide_garde_la_cle_a_none_jamais_un_objet_creux(self):
        vide = document()['exemple_vide']
        self.assertIn('calepinage', vide)
        self.assertIsNone(vide['calepinage'])

    def test_l_etat_inconnu_n_invente_aucune_empreinte(self):
        self.assertIsNone(bloc_du_contrat('exemple_inconnu')['layout_hash'])


class CalepinageDuDevisServiTest(TestCase):
    """Ce que le serveur SERT, comparé clé pour clé à l'exemple committé."""

    @classmethod
    def setUpTestData(cls):
        cls.company = CompanyFactory()
        cls.voisine = CompanyFactory()
        cls.client_a = ClientFactory(company=cls.company)

    def _devis(self, empreinte=EMPREINTE, roof_layout=None):
        return DevisFactory(company=self.company, client=self.client_a,
                            layout_hash=empreinte, roof_layout=roof_layout or {})

    def _calepinage(self, devis, empreinte=EMPREINTE, company=None, roof_layout=None):
        # CALX46 — la contrainte `calepinage_lead_ou_client` exige un lead OU un
        # client : la société voisine reçoit SON propre client (jamais `None`).
        societe = company or self.company
        client = self.client_a if company is None else ClientFactory(company=societe)
        return Calepinage.objects.create(
            company=societe, client=client,
            devis=devis, titre="Toiture d'essai", layout_hash=empreinte,
            roof_layout=roof_layout or {})

    def _servi(self, devis):
        return DevisSerializer(devis).data['calepinage']

    def _comparer_au_contrat(self, servi, variante):
        attendu = bloc_du_contrat(variante)
        self.assertEqual(
            sorted(set(attendu) - set(servi)), [],
            f"{variante} : le serveur ne sert PAS la ou les clés "
            f"{sorted(set(attendu) - set(servi))} que le contrat promet.")
        self.assertEqual(
            sorted(set(servi) - set(attendu)), [],
            f"{variante} : le serveur sert la ou les clés "
            f"{sorted(set(servi) - set(attendu))} que le contrat ignore.")

    def test_a_jour_vrai_la_forme_est_celle_du_contrat(self):
        devis = self._devis()
        self._calepinage(devis)
        servi = self._servi(devis)
        self._comparer_au_contrat(servi, 'exemple')
        self.assertIs(servi['a_jour'], True)
        self.assertEqual(servi['titre'], "Toiture d'essai")
        self.assertEqual(servi['layout_hash'], EMPREINTE)

    def test_calepinage_perime_le_badge_a_rejouer(self):
        devis = self._devis()
        self._calepinage(devis, empreinte=EMPREINTE_AUTRE)
        servi = self._servi(devis)
        self._comparer_au_contrat(servi, 'exemple_a_rejouer')
        self.assertIs(servi['a_jour'], False)

    def test_empreinte_manquante_a_jour_inconnu_jamais_faux(self):
        devis = self._devis(empreinte='')
        self._calepinage(devis)
        servi = self._servi(devis)
        self._comparer_au_contrat(servi, 'exemple_inconnu')
        self.assertIsNone(servi['a_jour'])

    def test_calepinage_sans_empreinte_publie_layout_hash_none(self):
        devis = self._devis()
        self._calepinage(devis, empreinte='')
        servi = self._servi(devis)
        self._comparer_au_contrat(servi, 'exemple_inconnu')
        self.assertIsNone(servi['a_jour'])
        self.assertIsNone(servi['layout_hash'])

    def test_devis_sans_calepinage_la_cle_est_presente_et_nulle(self):
        devis = self._devis()
        donnees = DevisSerializer(devis).data
        self.assertIn('calepinage', donnees)
        self.assertIsNone(donnees['calepinage'])
        self.assertIsNone(document()['exemple_vide']['calepinage'])

    def test_calepinage_d_une_autre_societe_jamais_servi(self):
        devis = self._devis()
        self._calepinage(devis, company=self.voisine)
        self.assertIsNone(self._servi(devis))
        self.assertIsNone(calepinage_du_devis(devis))

    def test_le_selecteur_et_le_serialiseur_rendent_le_meme_bloc(self):
        devis = self._devis()
        self._calepinage(devis)
        self.assertEqual(self._servi(devis), calepinage_du_devis(devis))

    def test_en_liste_la_cle_vaut_none_pas_une_requete_par_devis(self):
        devis = self._devis()
        self._calepinage(devis)
        lignes = DevisSerializer([devis], many=True).data
        self.assertIsNone(lignes[0]['calepinage'])

    def test_le_champ_est_en_lecture_seule(self):
        self.assertTrue(DevisSerializer().fields['calepinage'].read_only)

    # Lot 53 — l'écart dit en clair : la phrase du bandeau « la conception a changé » de l'édition.
    def test_lot53_ecart_nul_quand_le_devis_est_a_jour_ou_inconnu(self):
        devis = self._devis()
        self._calepinage(devis)
        self.assertIsNone(self._servi(devis)['ecart'])
        inconnu = self._devis(empreinte='')
        self._calepinage(inconnu)
        self.assertIsNone(self._servi(inconnu)['ecart'])

    def test_lot53_ecart_dit_le_nombre_de_panneaux_pose_contre_chiffre(self):
        devis = self._devis(roof_layout={'result': {'count': 4}})
        self._calepinage(devis, empreinte=EMPREINTE_AUTRE, roof_layout={'result': {'count': 11}})
        servi = self._servi(devis)
        self.assertIs(servi['a_jour'], False)
        self.assertEqual(servi['ecart'], selectors_calepinage.ECART_PANNEAUX % (11, 4))
        self.assertEqual(servi['ecart'], bloc_du_contrat('exemple_a_rejouer')['ecart'])

    def test_lot53_ecart_pose_sans_compte_mesurable_reste_une_phrase_claire(self):
        devis = self._devis()
        self._calepinage(devis, empreinte=EMPREINTE_AUTRE)
        self.assertEqual(self._servi(devis)['ecart'], selectors_calepinage.ECART_POSE)

    def test_lot53_ecart_meme_pose_production_differente(self):
        devis = self._devis()
        self._calepinage(devis)
        with mock.patch.object(selectors_calepinage, '_cablage_a_jour', return_value=False):
            servi = self._servi(devis)
        self.assertIs(servi['a_jour'], False)
        self.assertEqual(servi['ecart'], selectors_calepinage.ECART_PRODUCTION)

    # P94-01 — « Devis à jour » à côté de 33 panneaux posés (5 au toit, 28 au sol) et d'un devis de 28 panneaux.
    TOIT_ET_SOL = {'zones': [{'id': 'z1', 'label': 'Pan', 'geometry': {'count': 5}}],
                   'poseSurfaces': [{'id': 's1', 'kind': 'sol', 'label': 'Champ au sol', 'moduleWc': 710,
                                     'engine': {'modules': 28}}]}

    def _devis_partiel(self, selection, statut='brouillon'):
        from apps.calepinage.selectors import empreinte_de_la_selection

        devis = self._devis(roof_layout={**self.TOIT_ET_SOL, 'choixConception': {'surfacesChiffrees': selection}})
        calepinage = self._calepinage(devis, roof_layout=self.TOIT_ET_SOL)
        devis.layout_hash, devis.statut = empreinte_de_la_selection(calepinage, selection), statut
        devis.save(update_fields=['layout_hash', 'statut'])
        return devis

    def test_p9401_brouillon_d_une_partie_des_panneaux_le_dit_sans_etre_a_rejouer(self):
        from apps.ventes.domain.resynchronisation import brouillon_production_a_reprendre

        partiel = self._devis_partiel(['s1'])
        servi = self._servi(partiel)
        self.assertEqual([servi['a_jour'], servi['ecart']],
                         [True, 'Ce devis chiffre 28 des 33 panneaux posés dans le calepinage.'])
        self.assertEqual(bloc_du_contrat('exemple_partiel')['ecart'], concordance_calepinage.ECART_PARTIEL % (9, 14))
        self.assertIs(bloc_du_contrat('exemple_partiel')['a_jour'], True)
        self.assertIs(brouillon_production_a_reprendre(partiel), False)  # choix du commercial : rien à reprendre
        self.assertIs(self._servi(self._devis_partiel(['z1', 's1']))['a_jour'], True)
        self.assertIs(self._servi(self._devis_partiel(['s1'], statut='envoye'))['a_jour'], True)  # envoyé : inchangé

    def test_p9401_brouillon_d_une_autre_production_n_est_pas_dit_a_jour(self):
        def servi(kwh_devis, statut='brouillon', **resultat):
            devis = self._devis()
            devis.statut, devis.etude_params = statut, {'etude_horaire': {'annuel': {'production_kwh': kwh_devis}}}
            devis.save(update_fields=['statut', 'etude_params'])
            calepinage = self._calepinage(devis)
            calepinage.resultat = {'production': {'total': {'p50_kwh': 17275.0, 'complete': True}}, **resultat}
            calepinage.save(update_fields=['resultat'])
            lu = self._servi(devis)
            return [lu['a_jour'], lu['ecart']]

        self.assertEqual(servi(30532.0), [False, concordance_calepinage.ECART_PRODUCTION_DEVIS])
        self.assertEqual(servi(17275.0), [True, None])
        self.assertEqual(servi(30532.0, statut='envoye'), [True, None])
        # Simulation faite sur une autre pose : rien n'est mesuré, le verdict de la pose reste.
        self.assertEqual(servi(30532.0, empreinte_pose_simulee=EMPREINTE_AUTRE), [True, None])

    def _economies(self, au_devis, a_la_conception, *, pose='', nb=10, statut='brouillon'):
        """R104-7 — ``(devis, calepinage)`` à pose égale : l'économie rangée du devis et celle de la conception."""
        from apps.ventes.models import ConceptionLead

        devis = self._devis()
        devis.statut = statut
        devis.etude_params = {'etude_horaire': {'annuel': {'economie_sans_mad': au_devis, 'consommation_kwh': 9000}}}
        devis.save(update_fields=['statut', 'etude_params'])
        calepinage = self._calepinage(devis, roof_layout={'result': {'count': 10}})
        ConceptionLead.ranger(
            calepinage_id=calepinage.pk, company=self.company, etat='complet', refus=None, marche='residentiel',
            option_retenue='sans', blocs={}, entrees_utilisees={}, suppositions=[], empreinte='c' * 64,
            empreinte_pose=pose, niveau_regles=14, version_moteur='essai', declencheur={},
            valeurs={'sans': {'nb_panneaux': {'valeur': nb}, 'economies_annuelles': {'valeur': a_la_conception},
                              'consommation_annuelle': {'valeur': 9000}}})
        return devis, calepinage

    def test_r104_7_une_autre_economie_n_est_pas_dite_a_jour(self):
        """R104-7 — 9 229 MAD au devis, 8 141 à la conception (la fiche du lead) : l'écart est jugé et dit, le
        brouillon n'est pas réécrit."""
        from apps.ventes.selectors_conception import ecart_du_devis_lie

        def lu(*args, **options):
            devis, calepinage = self._economies(*args, **options)
            avant = type(devis).objects.filter(pk=devis.pk).values().get()
            servi = self._servi(devis)
            self.assertEqual(ecart_du_devis_lie(devis, calepinage, servi['a_jour']),
                             attendu_equipe(servi, options.get('statut')))
            self.assertEqual(type(devis).objects.filter(pk=devis.pk).values().get(), avant)
            return [servi['a_jour'], servi['ecart']]

        def attendu_equipe(servi, statut):
            return phrase if statut else servi['ecart']

        phrase = ("L'économie annuelle n'est pas la même : 9\u202f229 MAD par an au devis, 8\u202f141 pour la "
                  "conception du calepinage.")
        self.assertEqual(lu(9229.2, 8141.4), [False, phrase])
        self.assertEqual(lu(9229.2, 8141.4, pose=EMPREINTE), [False, phrase])
        self.assertEqual(lu(9229.2, 9229.4), [True, None])
        # Conception d'une autre pose ou d'une autre taille (pas encore refaite) : rien n'est comparé.
        self.assertEqual(lu(9229.2, 8141.4, pose=EMPREINTE_AUTRE), [True, None])
        self.assertEqual(lu(9229.2, 8141.4, nb=12), [True, None])
        # Envoyé : le verdict ne bouge pas, l'équipe lit l'écart (``ecart_du_devis_lie``).
        self.assertEqual(lu(9229.2, 8141.4, statut='envoye'), [True, None])

    def test_r104_7_l_economie_ne_fait_pas_reprendre_une_etude_deja_a_jour(self):
        """R104-7 — « Resynchroniser » refait les études d'un brouillon dont elles ne sont plus à jour ; déjà à
        jour, l'écart d'économie seul est dit sans les refaire à chaque geste."""
        from apps.ventes.domain.resynchronisation import brouillon_production_a_reprendre

        devis, _calepinage = self._economies(9229.2, 8141.4)
        for a_jour in (True, False):
            with mock.patch('apps.ventes.domain.etudes._blocs_horaires_deja_a_jour', return_value=a_jour):
                self.assertIs(brouillon_production_a_reprendre(devis), not a_jour)

    def test_acal2178_l_economie_d_une_autre_batterie_ne_rend_pas_le_devis_a_rejouer(self):
        """ACAL2178 — la batterie du calepinage est choisie et chiffrée ; la conception du lead garde celle du moteur
        (une désignation n'y entre pas). Ses économies décrivent un autre matériel : « Resynchroniser » n'y peut rien,
        le devis n'est plus dit à rejouer. Même batterie, batterie non désignée ou non dite : l'écart se dit."""
        from apps.calepinage.services.electrique import CLE_ENTREE
        from apps.ventes.models import ConceptionLead

        choisie, du_moteur = (ProduitFactory(company=self.company, nom='Batterie essai %d kWh' % kwh, prix_vente=9000)
                              for kwh in (16, 10))

        def lu(conception, designee=choisie):
            devis, calepinage = self._economies(9229.2, 8141.4)
            LigneDevisFactory(devis=devis, produit=choisie, designation=choisie.nom, quantite=1, prix_unitaire=9000)
            devis.etude_params = {'etude_horaire': {'annuel': {'economie_avec_mad': 25871, 'consommation_kwh': 9000}}}
            devis.save(update_fields=['etude_params'])
            calepinage.resultat = {CLE_ENTREE: {'batterie': {'produit': designee.pk}} if designee else {}}
            calepinage.save(update_fields=['resultat'])
            ConceptionLead.objects.filter(calepinage_id=calepinage.pk).update(option_retenue='avec', valeurs={'avec': {
                'nb_panneaux': {'valeur': 10}, 'economies_annuelles': {'valeur': 21997.19},
                'batterie_produit': {'valeur': conception and conception.pk}}})
            servi = self._servi(devis)
            return [servi['a_jour'], servi['ecart']]

        phrase = ("L'économie annuelle n'est pas la même : 25\u202f871 MAD par an au devis, 21\u202f997 pour la "
                  "conception du calepinage.")
        self.assertEqual(lu(du_moteur), [True, None])
        self.assertEqual(lu(choisie), [False, phrase])
        self.assertEqual(lu(None), [False, phrase])
        self.assertEqual(lu(du_moteur, designee=None), [False, phrase])

    def _onduleur_du_devis(self, pct=None, *, frais=True, meme_pose=True, panneaux=22, statut='brouillon'):
        """Lot 69 — le bloc servi d'un devis au 5 kW : ``pct`` d'écrêtage rangé pour la pose simulée de 22 panneaux
        (``frais`` : l'empreinte rangée est celle du jour), le même onduleur restant désigné."""
        from apps.ventes.domain import ecretage_onduleur

        devis = self._devis(roof_layout={'result': {'count': 22 if meme_pose else 8}})
        nom = 'Onduleur réseau 5kW Monophasé'
        LigneDevisFactory(devis=devis, designation=nom, quantite=1, prix_unitaire=9000,
                          produit=(ProduitFactory._meta.model.objects.filter(company=self.company, nom=nom).first()
                                   or ProduitFactory(company=self.company, nom=nom)))
        if pct is not None:
            devis.etude_params = {ecretage_onduleur.CLE: {'empreinte': 'du-jour', 'options': {'sans': {
                'onduleur': {'designation': 'Onduleur réseau 5kW Monophasé'}, 'panneaux': panneaux,
                'kwc_option': 12.1, 'kwc_calepinage': 12.1, 'histogramme': None, 'vendu': {'pct': pct, 'kwh_an': 9}}}}}
        devis.statut = statut
        devis.save(update_fields=['statut', 'etude_params'])
        calepinage = self._calepinage(devis, empreinte=EMPREINTE if meme_pose else EMPREINTE_AUTRE,
                                      roof_layout={'result': {'count': 22}})
        avant = type(devis).objects.filter(pk=devis.pk).values().get()
        with mock.patch.object(ecretage_onduleur, 'empreinte', return_value='du-jour' if frais else 'autre'), \
                mock.patch.object(ecretage_onduleur, '_champ_de_l_option', return_value=(22, 550.0)):
            servi = self._servi(devis)
            from apps.ventes.selectors_conception import ecart_du_devis_lie
            if statut == 'brouillon':  # le calepinage dit la même phrase que la page du devis
                self.assertEqual(ecart_du_devis_lie(devis, calepinage, servi['a_jour']), servi['ecart'])
        self.assertEqual(type(devis).objects.filter(pk=devis.pk).values().get(), avant)  # rien n'est écrit
        return [servi['a_jour'], servi['ecart']]

    def test_lot69_l_onduleur_trop_petit_est_dit_par_son_ecretage(self):
        """Pose passée de 8 à 22 panneaux, le 5 kW toujours désigné : l'écrêtage de la simulation le juge (2 %)."""
        attendu = bloc_du_contrat('exemple_onduleur_trop_petit')['ecart']
        self.assertIn('écrête 12,3 %', attendu)
        self.assertEqual(self._onduleur_du_devis(12.34), [True, attendu])
        self.assertEqual(self._onduleur_du_devis(2.0), [True, None])
        panneaux = selectors_calepinage.ECART_PANNEAUX % (22, 8)
        self.assertEqual(self._onduleur_du_devis(12.34, meme_pose=False), [False, f'{panneaux} {attendu}'])
        self.assertEqual(self._onduleur_du_devis(1.5, meme_pose=False), [False, panneaux])
        self.assertEqual(self._onduleur_du_devis(12.34, statut='envoye'), [True, None])  # envoyé : inchangé

    def test_lot69_sans_simulation_a_jour_l_onduleur_n_est_pas_rejuge(self):
        from apps.ventes.domain.choix_article import ONDULEUR_NON_REJUGE

        panneaux = selectors_calepinage.ECART_PANNEAUX % (22, 8)
        for options in ({}, {'pct': 1.5, 'frais': False}, {'pct': 12.34, 'frais': False}):
            self.assertEqual(self._onduleur_du_devis(meme_pose=False, **options),
                             [False, f'{panneaux} {ONDULEUR_NON_REJUGE}'], options)
        # Devis déjà mis à jour à 22 panneaux, écrêtage rangé quand il en portait 8 : pas rejugé non plus.
        self.assertEqual(self._onduleur_du_devis(1.5, frais=False, panneaux=8), [True, ONDULEUR_NON_REJUGE])
        self.assertEqual(self._onduleur_du_devis(12.34, frais=False), [True, None])  # même pose : rien n'est affirmé

    # Rejeu 23 — devis ENVOYÉ 0162 : la pose corrigée dans l'atelier, la resynchronisation refusée par le contrôle
    # électrique. La page du devis le dit (la pose diffère, pourquoi elle n'a pas été reprise) ; le devis garde ses
    # chiffres. Un brouillon a son bandeau « Resynchroniser » (lot 53) : pas cette phrase. À jour : rien.
    def _bloquants(self, phrases):
        mock.patch('apps.ventes.conception.porte_calepinage.bloquants_electriques_en_mots',
                   return_value=phrases).start()
        self.addCleanup(mock.patch.stopall)

    def test_rejeu23_envoye_plus_a_jour_dit_pourquoi_la_pose_n_a_pas_ete_reprise(self):
        self._bloquants(["Le courant des panneaux (18,6 A) dépasse ce qu'une entrée de cet onduleur accepte (18,0 A)"])
        devis = self._devis(roof_layout={'result': {'count': 4}})
        devis.statut = 'envoye'
        devis.save(update_fields=['statut'])
        self._calepinage(devis, empreinte=EMPREINTE_AUTRE, roof_layout={'result': {'count': 11}})
        servi = self._servi(devis)
        self._comparer_au_contrat(servi, 'exemple_non_repris')
        self.assertEqual(servi['non_reprise'], bloc_du_contrat('exemple_non_repris')['non_reprise'])

    def test_rejeu23_sans_bloquant_dit_seulement_que_la_pose_differe(self):
        self._bloquants([])
        devis = self._devis()
        devis.statut = 'accepte'
        devis.save(update_fields=['statut'])
        self._calepinage(devis, empreinte=EMPREINTE_AUTRE)
        self.assertEqual(self._servi(devis)['non_reprise'], selectors_calepinage.NON_REPRISE)

    def test_rejeu23_brouillon_ou_a_jour_aucune_phrase(self):
        self._bloquants(['une raison'])
        brouillon = self._devis()
        self._calepinage(brouillon, empreinte=EMPREINTE_AUTRE)
        envoye_a_jour = self._devis()
        envoye_a_jour.statut = 'envoye'
        envoye_a_jour.save(update_fields=['statut'])
        self._calepinage(envoye_a_jour)
        self.assertEqual([self._servi(d)['non_reprise'] for d in (brouillon, envoye_a_jour)], [None, None])

    def test_rejeu23_les_raisons_sont_les_bloquants_de_la_pose_en_mots_jamais_un_500(self):
        from apps.ventes.conception.porte_calepinage import bloquants_electriques_en_mots as lire

        verdict = mock.patch('apps.calepinage.services.electrique.verdict_de_conception').start()
        self.addCleanup(mock.patch.stopall)
        verdict.return_value = {'bloquants': [{'code': 'X', 'libelle': 'Une entrée déborde.'}]}
        self.assertEqual(lire(object()), ['Une entrée déborde'])
        verdict.side_effect = ValueError
        self.assertEqual(lire(object()), [])

    # Rejeu 24 — devis ENVOYÉ 0162 (calepinage 1980) : un devis d'avant les empreintes ne porte ni ``layout_hash`` ni
    # ``roof_layout`` (données réelles d'un ancien devis), seulement ses lignes. ``a_jour`` restait ``None`` et la page
    # se taisait. Sans empreinte, la pose est comparée au devis par ses panneaux ET sa puissance ; impossible : rien.
    def _ancien_devis_envoye(self, panneaux=9):
        devis = DevisFactory(company=self.company, client=self.client_a, statut='envoye', layout_hash='',
                             roof_layout={})
        panneau = ProduitFactory(company=self.company, nom='Panneau Canadien Solar 710W', sku=f'P710-{devis.pk}')
        LigneDevisFactory(devis=devis, produit=panneau, quantite=panneaux, prix_unitaire=1166)
        return devis

    def test_rejeu24_ancien_devis_sans_empreinte_pose_differente_le_dit(self):
        self._bloquants([])
        devis = self._ancien_devis_envoye()
        self._calepinage(devis, roof_layout={'result': {'count': 5, 'kwc': 3.55}})
        servi = self._servi(devis)
        self.assertEqual([servi['a_jour'], servi['non_reprise']], [False, selectors_calepinage.NON_REPRISE])

    def test_rejeu24_ancien_devis_sans_empreinte_meme_pose_a_jour_comparaison_impossible_rien(self):
        devis = self._ancien_devis_envoye()
        self._calepinage(devis, roof_layout={'result': {'count': 9, 'kwc': 6.39}})
        muet = self._ancien_devis_envoye()
        self._calepinage(muet, roof_layout={})
        self.assertEqual([self._servi(devis)['a_jour'], self._servi(muet)['a_jour'], self._servi(muet)['non_reprise']],
                         [True, None, None])
