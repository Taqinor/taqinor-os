# -*- coding: utf-8 -*-
"""STKCAT23 — `LigneDevis.role_devis` : écrit à la création, lu par le moteur.

CE QUE CE FICHIER PROTÈGE, ET POURQUOI.

Le rôle d'une ligne de devis (« panneau », « structure », « batterie »…) était
RE-DEVINÉ par mots-clés à CHAQUE lecture : une fois par le répartiteur
d'options du PDF, une fois par la table d'icônes, une fois par les paniers du
noyau monnaie. Trois devinettes sur une DÉSIGNATION que le commercial peut
éditer à la main après coup — et le catalogue réel du fondateur contient
« Pergola alu », un nom qu'AUCUN mot-clé ne reconnaît (défaut « Pergola
introuvable », audit L3 du 16/09/2026).

Le rôle est désormais FIGÉ à la création de la ligne et LU EN PREMIER. Les
deux invariants que ce fichier verrouille :

  1. NON-RÉGRESSION ABSOLUE — une ligne SANS rôle (toutes celles d'hier, et
     toutes celles écrites hors de ``apps.ventes``) se répartit et s'illustre
     EXACTEMENT comme avant. Les mots-clés ne sont pas
     remplacés : ils sont un REPLI PERMANENT.
  2. UNE CONTRADICTION EST UN AVERTISSEMENT, JAMAIS UNE PERTE — quand le rôle
     stocké et la désignation ne disent pas la même chose, la ligne reste là où
     son rôle la met, le rôle n'est PAS écrasé, et rien ne disparaît du
     document. Même discipline que ``LigneDevis.variante``.

Lancer :
    docker compose exec django_core python manage.py test \\
        apps.ventes.tests.test_stkcat23_role_ligne -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase

from apps.stock.models import Produit
from apps.ventes.domain.lignes import (CHAMPS_CLONES, CHAMPS_LIGNE,
                                       _role_a_la_creation, creer_ligne)
from apps.ventes.models import LigneDevis
from apps.ventes.quote_engine import generate_devis_premium as generateur
from apps.ventes.quote_engine.builder import _repartir_options
from core.product_roles import ROLES_DEVIS

User = get_user_model()


class _LigneFactice:
    """Le strict minimum que ``_repartir_options`` lit sur une ligne ORM."""

    def __init__(self, role=None, variante='', devis_id=1):
        self.role_devis = role
        self.variante = variante
        self.devis_id = devis_id


def _paire(designation, role=None, variante='', produit_nom=''):
    return (_LigneFactice(role, variante),
            {'designation': designation, '_produit_nom': produit_nom,
             'role_devis': role})


def _paniers(paires):
    sans, avec, _ = _repartir_options(paires)
    return ([it['designation'] for _, it in sans],
            [it['designation'] for _, it in avec])


class ChampRoleLigneTest(SimpleTestCase):
    """La colonne et sa place dans l'écrivain unique."""

    def test_colonne_nullable_au_vocabulaire_partage(self):
        champ = LigneDevis._meta.get_field('role_devis')
        self.assertTrue(champ.null)
        self.assertTrue(champ.blank)
        self.assertEqual(champ.max_length, 32)
        self.assertEqual([cle for cle, _ in champ.choices], list(ROLES_DEVIS))

    def test_le_role_appartient_au_jeu_de_champs_et_aux_copies(self):
        # Sans cela, une COPIE de devis (duplication, variante, renouvellement)
        # re-devinerait le rôle au lieu de reprendre celui de la source.
        self.assertIn('role_devis', CHAMPS_LIGNE)
        self.assertIn('role_devis', CHAMPS_CLONES)


class ResolutionDuRoleALaCreationTest(SimpleTestCase):
    """``_role_a_la_creation`` — le rôle DÉCLARÉ, puis les mots-clés."""

    class _Produit:
        def __init__(self, role=None):
            self.role_devis = role

    def test_le_role_declare_du_produit_passe_devant(self):
        champs = {'designation': 'Panneau Jinko 710W',
                  'produit': self._Produit('structure')}
        self.assertEqual(_role_a_la_creation(champs), 'structure')

    def test_sans_role_declare_les_mots_cles_decident(self):
        self.assertEqual(
            _role_a_la_creation({'designation': 'Panneau Jinko 710W'}),
            'panneau')
        self.assertEqual(
            _role_a_la_creation({'designation': 'Batterie Dyness 10 kWh'}),
            'batterie')
        self.assertEqual(
            _role_a_la_creation({'designation': 'Onduleur hybride Deye 5kW'}),
            'onduleur_hybride')

    def test_un_nom_reel_que_les_mots_cles_ne_voient_pas(self):
        """« Pergola alu » — le défaut fondateur, et sa réparation."""
        self.assertIsNone(_role_a_la_creation({'designation': 'Pergola alu'}))
        self.assertEqual(
            _role_a_la_creation({'designation': 'Pergola alu',
                                 'produit': self._Produit('structure')}),
            'structure')

    def test_ne_leve_jamais_et_ignore_un_role_hors_vocabulaire(self):
        self.assertIsNone(_role_a_la_creation({}))
        self.assertIsNone(_role_a_la_creation({'designation': ''}))
        self.assertIsNone(_role_a_la_creation(
            {'designation': 'X', 'produit': self._Produit('role_invente')}))


class RepartitionDesOptionsTest(SimpleTestCase):
    """Le répartiteur d'options : rôle stocké d'abord, mots-clés en repli."""

    def test_sans_role_la_repartition_est_celle_dhier(self):
        sans, avec = _paniers([
            _paire('Structures acier'),
            _paire('Batterie Dyness 10 kWh'),
            _paire('Onduleur réseau Huawei 5kW'),
            _paire('Onduleur hybride Deye 5kW'),
            _paire('Panneau Jinko 710W'),
        ])
        # « sans batterie » : ni batterie ni hybride. « avec » : pas de réseau.
        self.assertEqual(sans, ['Structures acier',
                                'Onduleur réseau Huawei 5kW',
                                'Panneau Jinko 710W'])
        self.assertEqual(avec, ['Structures acier',
                                'Batterie Dyness 10 kWh',
                                'Onduleur hybride Deye 5kW',
                                'Panneau Jinko 710W'])

    def test_role_structure_sans_mot_cle_atterrit_comme_structures_acier(self):
        """LE CRITÈRE D'ACCEPTATION DE STKCAT23.

        Une ligne dont la désignation ne porte AUCUN mot-clé (« Pergola alu »)
        mais qui porte ``role_devis='structure'`` doit tomber dans exactement
        les mêmes paniers qu'une ligne « Structures acier » aujourd'hui.
        """
        self.assertEqual(_paniers([_paire('Pergola alu', role='structure')]),
                         (['Pergola alu'], ['Pergola alu']))
        self.assertEqual(_paniers([_paire('Structures acier')]),
                         (['Structures acier'], ['Structures acier']))

    def test_niveau_9_garde_la_ligne_dans_les_deux_paniers(self):
        # ADVS5/ADVS6 — un envoyé du niveau 9 garde la répartition du PDF reçu.
        from types import SimpleNamespace
        sans, avec, _ = _repartir_options(
            [_paire('Batterie Dyness 10 kWh', role='accessoires')],
            SimpleNamespace(regles_calcul=9))
        self.assertEqual([it['designation'] for _, it in sans],
                         ['Batterie Dyness 10 kWh'])
        self.assertEqual([it['designation'] for _, it in avec],
                         ['Batterie Dyness 10 kWh'])

    def test_le_role_exclut_du_panier_sans_ce_que_les_mots_ne_voient_pas(self):
        # Désignation muette, rôle batterie : la ligne ne peut pas servir
        # l'option « sans batterie ».
        self.assertEqual(
            _paniers([_paire('Module de stockage X', role='batterie')]),
            ([], ['Module de stockage X']))

    def test_une_contradiction_est_journalisee_jamais_une_perte(self):
        paires = [_paire('Batterie Dyness 10 kWh', role='accessoires')]
        with self.assertLogs('apps.ventes.quote_engine.builder',
                             level='WARNING') as journal:
            sans, avec = _paniers(paires)
        # D-ADVS-3 (ADVS6) — un accessoire qui sert la batterie n'est que dans
        # « avec » : la ligne reste au document, jamais perdue.
        self.assertEqual(sans, [])
        self.assertEqual(avec, ['Batterie Dyness 10 kWh'])
        message = '\n'.join(journal.output)
        self.assertIn('accessoires', message)
        self.assertIn('CONSERVÉ', message)
        # Le rôle stocké n'est PAS réécrit par la lecture.
        self.assertEqual(paires[0][0].role_devis, 'accessoires')

    def test_la_variante_declaree_reste_au_dessus_du_role(self):
        # F14 — une ligne DÉCLARÉE 'sans' reste dans « sans », même quand son
        # rôle l'en exclurait ; la contradiction est REMONTÉE, pas appliquée.
        sans, avec, contradictions = _repartir_options(
            [_paire('Module de stockage X', role='batterie', variante='sans')])
        self.assertEqual([it['designation'] for _, it in sans],
                         ['Module de stockage X'])
        self.assertEqual(avec, [])
        self.assertEqual(contradictions, ['Module de stockage X'])


class IconePdfTest(SimpleTestCase):
    """La vignette du PDF : rôle stocké d'abord, mots-clés en repli PERMANENT.

    Les icônes sont comparées à celles que des désignations de référence
    produisent — jamais à un octet en dur : le test dit « la même vignette
    que X », ce qui reste vrai si le dessin change.
    """

    def _icone(self, designation, role=None):
        return generateur.icon_img(designation, '', role)

    def test_le_role_singulier_atteint_la_vignette_plurielle(self):
        # La table de mots-clés est au PLURIEL (« panneaux »), le vocabulaire
        # de rôles au SINGULIER (« panneau ») : c'est l'écart que le rail
        # ferme. Sans rôle, « Panneau Jinko 710W » retombe sur la générique.
        self.assertEqual(self._icone('Panneau Jinko 710W', 'panneau'),
                         self._icone('Panneaux'))
        self.assertEqual(self._icone('Pergola alu', 'structure'),
                         self._icone('Structures'))
        self.assertEqual(self._icone('Pergola alu', 'structure_alu'),
                         self._icone('Structures'))

    def test_les_trois_familles_donduleur_partagent_leur_vignette(self):
        for role in ('onduleur_reseau', 'onduleur_hybride',
                     'onduleur_offgrid'):
            with self.subTest(role=role):
                self.assertEqual(self._icone('Appareil X', role),
                                 self._icone('Onduleur'))

    def test_sans_role_les_mots_cles_decident_comme_avant(self):
        """La table de mots-clés est un REPLI PERMANENT, pas une transition.

        Chaque désignation doit toujours atteindre SA vignette — comparée à
        l'entrée de ``_SVG`` elle-même, donc le test reste vrai si le dessin
        change, et faux si la branche mot-clé disparaît.
        """
        attendu = {
            'Panneaux Jinko': 'panneaux',
            'Batterie Dyness': 'batterie',
            'Onduleur X': 'onduleur',
            'Structures acier': 'structures',
            'Socles béton': 'socles',
            'Smart Meter': 'smart meter',
            'Wifi Dongle': 'wifi',
            'Tableau De Protection AC/DC': 'tableau',
            'Installation': 'installation',
            'Transport': 'transport',
            'Suivi journalier': 'suivi',
            # Rien de reconnu → la vignette générique, comme toujours.
            'Pergola alu': 'accessoires',
        }
        for designation, cle in attendu.items():
            with self.subTest(designation=designation):
                self.assertIn(
                    generateur.svg_uri(generateur._SVG[cle]),
                    self._icone(designation, None))

    def test_un_role_inconnu_retombe_sur_les_mots_cles(self):
        self.assertEqual(self._icone('Panneaux Jinko', 'role_invente'),
                         self._icone('Panneaux'))
        # Les deux rôles de CÂBLE n'ont pas de vignette : repli assumé.
        self.assertEqual(self._icone('Câble solaire DC', 'cable_dc'),
                         self._icone('Câble solaire DC'))


class EcritureDuRoleTest(TestCase):
    """Le rôle est réellement ÉCRIT en base par l'écrivain unique."""

    def setUp(self):
        from apps.crm.models import Client
        from apps.ventes.models import Devis
        from authentication.models import Company

        self.company, _ = Company.objects.get_or_create(
            slug='stkcat23', defaults={'nom': 'STKCAT23'})
        self.user = User.objects.create_user(
            username='stkcat23', password='x', company=self.company,
            role_legacy='admin')
        self.client_crm, _ = Client.objects.get_or_create(
            company=self.company, email='stkcat23@example.com',
            defaults={'nom': 'STKCAT23', 'prenom': 'Test',
                      'telephone': '+212600000023'})
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_crm,
            reference='DEV-STKCAT23-1', statut=Devis.Statut.BROUILLON,
            created_by=self.user)

    def test_le_role_est_resolu_a_la_creation(self):
        ligne = creer_ligne(
            self.devis, designation='Panneau Jinko 710W',
            quantite=Decimal('12'), prix_unitaire=Decimal('980'))
        ligne.refresh_from_db()
        self.assertEqual(ligne.role_devis, 'panneau')

    def test_le_role_declare_du_produit_gagne(self):
        produit = Produit.objects.create(
            company=self.company, nom='Pergola alu', sku='STKCAT23-PERG',
            prix_vente=Decimal('4000'), prix_achat=Decimal('1'),
            role_devis='structure')
        ligne = creer_ligne(
            self.devis, produit=produit, designation='Pergola alu',
            quantite=Decimal('1'), prix_unitaire=Decimal('4000'))
        ligne.refresh_from_db()
        self.assertEqual(ligne.role_devis, 'structure')

    def test_un_role_explicite_nest_jamais_recalcule(self):
        ligne = creer_ligne(
            self.devis, designation='Panneau Jinko 710W',
            quantite=Decimal('1'), prix_unitaire=Decimal('980'),
            role_devis='accessoires')
        ligne.refresh_from_db()
        self.assertEqual(ligne.role_devis, 'accessoires')

    def test_une_designation_non_classee_laisse_le_role_vide(self):
        ligne = creer_ligne(
            self.devis, designation='Pergola alu', quantite=Decimal('1'),
            prix_unitaire=Decimal('4000'))
        ligne.refresh_from_db()
        self.assertIsNone(ligne.role_devis)

    def test_une_ligne_ecrite_hors_de_ventes_reste_sans_role(self):
        """Une ligne écrite en direct (hors du constructeur de ventes) vaut
        NULL, et NULL veut dire « les mots-clés décideront » — le comportement
        historique exact. Rien ne doit leur poser un rôle dans le dos.
        """
        ligne = LigneDevis.objects.create(
            devis=self.devis, designation='Panneau Jinko 710W',
            quantite=Decimal('1'), prix_unitaire=Decimal('980'))
        ligne.refresh_from_db()
        self.assertIsNone(ligne.role_devis)

    def _batterie_bos(self, sku='STKCAT23-BOS'):
        """« Deye BOS-B Pro-A3 16 kWh » : aucun rôle déclaré, une fiche batterie."""
        from apps.stock.models import FicheTechnique
        produit = Produit.objects.create(
            company=self.company, nom='Deye BOS-B Pro-A3 16 kWh', sku=sku,
            prix_vente=Decimal('36400'), prix_achat=Decimal('1'))
        FicheTechnique.objects.create(company=self.company, produit=produit, type_fiche='batterie',
                                      bat_kwh_nominal=Decimal('16.08'), bat_v_nominal=Decimal('51.2'))
        return Produit.objects.select_related('fiche_technique').get(pk=produit.pk)

    def test_lecteurs_aval_la_fiche_range_le_role_sans_requete_de_la_fiche(self):
        """Lecteurs en aval — la fiche chargée par l'écrivain range ``batterie``
        sur la ligne ; l'écriture ne relit pas la fiche en base."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        from apps.stock.models import FicheTechnique
        produit = self._batterie_bos()
        with CaptureQueriesContext(connection) as requetes:
            ligne = creer_ligne(self.devis, produit=produit, designation=produit.nom,
                                quantite=Decimal('1'), prix_unitaire=Decimal('36400'))
        table = FicheTechnique._meta.db_table
        self.assertEqual([q['sql'] for q in requetes.captured_queries if table in q['sql']], [])
        ligne.refresh_from_db()
        self.assertEqual(ligne.role_devis, 'batterie')

    def test_lecteurs_aval_l_ecran_range_le_role_par_la_fiche(self):
        """L'enregistrement de l'écran (``remplacer_lignes``) range le même rôle."""
        from apps.ventes.domain.lignes import remplacer_lignes
        produit = self._batterie_bos('STKCAT23-BOS-ECRAN')
        remplacer_lignes(self.devis, [{'produit': produit.id, 'quantite': '1',
                                       'prix_unitaire': '36400'}], self.company)
        self.assertEqual(list(self.devis.lignes.values_list('role_devis', flat=True)), ['batterie'])

    def test_lecteurs_aval_l_assistant_range_le_role_par_la_fiche(self):
        """Constat 6 — l'assistant (« ajouter ») range le rôle du générateur."""
        from apps.ventes.domain.lignes_assistant import appliquer_operation
        produit = self._batterie_bos('STKCAT23-BOS-ASSISTANT')
        appliquer_operation(self.devis, 'ajouter', {'produit': produit.id, 'quantite': '1'},
                            utilisateur=self.user)
        self.assertEqual(list(self.devis.lignes.values_list('role_devis', flat=True)), ['batterie'])

    def _deux_options(self):
        """Un devis à deux options (lignes variantées), pergola des deux côtés."""
        from apps.ventes.utils.options import deux_options_declarees
        lignes = {}
        for rang, (nom, prix, variante) in enumerate((
                ('Panneau Jinko 710W', '980', ''),
                ('Onduleur réseau Huawei 5kW Monophasé', '10000', 'sans'),
                ('Onduleur hybride Deye 5kW Monophasé', '15000', 'avec'),
                ('Pergola aluminium', '2000', 'sans'),
                ('Pergola aluminium', '2000', 'avec'))):
            produit, _ = Produit.objects.get_or_create(
                company=self.company, nom=nom, defaults={
                    'sku': 'ADNV31-%d' % rang, 'prix_vente': Decimal(prix),
                    'prix_achat': Decimal('1')})
            lignes[nom, variante] = creer_ligne(
                self.devis, produit=produit, designation=nom, quantite=Decimal('1'),
                prix_unitaire=Decimal(prix), variante=variante, ordre=rang)
        self.assertTrue(deux_options_declarees(self.devis))
        return lignes

    def _photo(self):
        return sorted(self.devis.lignes.values_list(
            'designation', 'quantite', 'prix_unitaire', 'variante'))

    def _total_sans(self):
        from apps.ventes.models import Devis
        from apps.ventes.utils.options import SANS_BATTERIE, option_totaux
        return option_totaux(Devis.objects.get(pk=self.devis.pk), SANS_BATTERIE)['ttc']

    def _refus_hors_option(self, operation, corps):
        from apps.ventes.domain.lignes_assistant import LignesRefusees, appliquer_operation
        avant = self._photo()
        with self.assertRaises(LignesRefusees) as ctx:
            appliquer_operation(self.devis, operation, corps, utilisateur=self.user)
        self.assertEqual((ctx.exception.statut, ctx.exception.corps['field'],
                          ctx.exception.corps['code']), (409, 'variante', 'produit_hors_option'))
        self.assertEqual(self._photo(), avant)

    def test_assistant_batterie_sans_option_va_dans_avec_seulement(self):
        """ADNV31 — une batterie ajoutée sans option nommée n'entre que dans
        « avec », et c'est dit ; une structure va dans les deux."""
        from apps.ventes.domain.lignes_assistant import appliquer_operation
        self._deux_options()
        batterie = self._batterie_bos('ADNV31-BOS')
        total_sans = self._total_sans()
        resultat = appliquer_operation(self.devis, 'ajouter', {
            'produit': batterie.id, 'quantite': '1'}, utilisateur=self.user)
        self.assertEqual(list(self.devis.lignes.filter(produit_id=batterie.id)
                              .values_list('variante', flat=True)), ['avec'])
        self.assertEqual(self._total_sans(), total_sans)
        (alerte,) = [a for a in resultat['alertes'] if a['code'] == 'option_batterie']
        self.assertIn('option avec batterie', alerte['message'])
        structure = Produit.objects.create(
            company=self.company, nom='Structure acier galvanisé', sku='ADNV31-STR',
            prix_vente=Decimal('1500'), prix_achat=Decimal('1'))
        appliquer_operation(self.devis, 'ajouter', {
            'produit': structure.id, 'quantite': '1'}, utilisateur=self.user)
        self.assertEqual(sorted(self.devis.lignes.filter(produit_id=structure.id)
                                .values_list('variante', flat=True)), ['avec', 'sans'])

    def test_assistant_batterie_option_sans_refusee(self):
        """ADNV31 — l'option « sans » demandée pour une batterie : 409."""
        lignes = self._deux_options()
        batterie = self._batterie_bos('ADNV31-BOS')
        self._refus_hors_option('ajouter', {
            'produit': batterie.id, 'quantite': '1', 'variante': 'sans'})
        self._refus_hors_option('remplacer', {
            'ligne': lignes['Pergola aluminium', 'sans'].id, 'produit': batterie.id,
            'variante': 'sans'})

    def test_assistant_remplacer_par_batterie_avec_jumelle_refuse(self):
        """ADNV31 — remplacer sans option une ligne jumelée par une batterie
        poserait une batterie « sans » : remplacement entier refusé."""
        lignes = self._deux_options()
        batterie = self._batterie_bos('ADNV31-BOS')
        self._refus_hors_option('remplacer', {
            'ligne': lignes['Pergola aluminium', 'avec'].id, 'produit': batterie.id})

    def test_assistant_remplacer_une_ligne_commune_par_batterie_refuse(self):
        """Critique du lot 2 — remplacer sans option les panneaux COMMUNS par
        une batterie les ôtait des deux options : 409. Pour « avec » seule,
        « sans » garde ses panneaux."""
        from apps.ventes.domain.lignes_assistant import appliquer_operation
        lignes = self._deux_options()
        batterie = self._batterie_bos('ADNV31-BOS')
        commune = lignes['Panneau Jinko 710W', '']
        for extra in ({}, {'variante': 'les_deux'}, {'variante': 'sans'}):
            with self.subTest(extra=extra):
                self._refus_hors_option('remplacer', {
                    'ligne': commune.id, 'produit': batterie.id, **extra})
        total_sans = self._total_sans()
        appliquer_operation(self.devis, 'remplacer', {
            'ligne': commune.id, 'produit': batterie.id, 'variante': 'avec'}, utilisateur=self.user)
        self.assertEqual(self._total_sans(), total_sans)

    def test_assistant_batterie_sans_option_ecrite_reste_dans_avec(self):
        """Critique du lot 2 — une batterie rangée SANS option écrite n'est que
        dans « avec » : aucun geste ne la sépare en une ligne « sans »."""
        from apps.ventes.domain.lignes_assistant import LignesRefusees, appliquer_operation
        self._deux_options()
        batterie, autre = self._batterie_bos('ADNV31-BOS'), self._batterie_bos('ADNV31-BOS2')
        ligne = creer_ligne(self.devis, produit=batterie, designation=batterie.nom,
                            quantite=Decimal('2'), prix_unitaire=Decimal('36400'), ordre=9)
        self.assertEqual(ligne.variante or '', '')
        total_sans, avant = self._total_sans(), self._photo()
        for operation, corps in (('modifier', {'quantite': '1'}), ('supprimer', {})):
            with self.subTest(operation=operation), self.assertRaises(LignesRefusees) as ctx:
                appliquer_operation(self.devis, operation, {
                    'ligne': ligne.id, 'variante': 'sans', **corps}, utilisateur=self.user)
            self.assertEqual(ctx.exception.corps['code'], 'ligne_hors_option')
            self.assertEqual(self._photo(), avant)
        appliquer_operation(self.devis, 'modifier', {
            'ligne': ligne.id, 'quantite': '1', 'variante': 'avec'}, utilisateur=self.user)
        self.assertEqual(list(self.devis.lignes.filter(produit_id=batterie.id).values_list(
            'quantite', 'variante')), [(Decimal('1'), '')])
        # Une batterie par une autre, puis par un article commun : « sans » ne bouge pas.
        pergola = Produit.objects.get(nom='Pergola aluminium', company=self.company)
        for remplacant in (autre, pergola):
            appliquer_operation(self.devis, 'remplacer', {
                'ligne': ligne.id, 'produit': remplacant.id}, utilisateur=self.user)
            self.assertEqual(self._total_sans(), total_sans)
            self.assertFalse(self.devis.lignes.filter(pk=ligne.pk).exists())
            ligne = self.devis.lignes.get(ordre=9)

    def test_lecteurs_aval_l_api_d_une_ligne_seule_range_le_role_par_la_fiche(self):
        """Constat 6 — ``POST /devis-lignes/`` range le rôle du générateur."""
        from rest_framework.test import APIClient
        produit = self._batterie_bos('STKCAT23-BOS-API')
        api = APIClient()
        api.force_authenticate(user=self.user)
        rep = api.post('/api/django/ventes/devis-lignes/', {
            'devis': self.devis.id, 'produit': produit.id, 'designation': produit.nom,
            'quantite': '1', 'prix_unitaire': '36400'}, format='json')
        self.assertEqual(rep.status_code, 201, rep.content)
        self.assertEqual(list(self.devis.lignes.values_list('role_devis', flat=True)), ['batterie'])

    def test_lecteurs_aval_retouche_du_catalogue_apres_l_ecriture_sans_effet(self):
        """Le rôle est RANGÉ : déclarer ensuite un autre rôle au produit ne
        reclasse pas la ligne déjà écrite, pour aucun lecteur."""
        from apps.ventes.domain.lignes import _classe_ligne
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.lignes_classement import _is_battery
        produit = self._batterie_bos('STKCAT23-BOS-RETOUCHE')
        creer_ligne(self.devis, produit=produit, designation=produit.nom,
                    quantite=Decimal('1'), prix_unitaire=Decimal('36400'))
        Produit.objects.filter(pk=produit.pk).update(role_devis='accessoires')
        ligne = Devis.objects.get(pk=self.devis.pk).lignes.select_related('produit').get()
        self.assertEqual(ligne.role_devis, 'batterie')
        self.assertTrue(_classe_ligne(ligne, _is_battery))

    def test_lecteurs_aval_zero_requete_sur_des_lignes_a_produits(self):
        """Budget : un devis dont les lignes portent des PRODUITS — les lecteurs
        aval ne font aucune requête (le rôle est une colonne de la ligne)."""
        from apps.ventes.domain.classe_ligne import paires_portent
        from apps.ventes.domain.lignes import _classe_ligne
        from apps.ventes.models import Devis
        from apps.ventes.quote_engine.lignes_classement import (
            _is_battery, _is_hybrid_inverter, _is_panel, _line_to_item, panneaux_et_watt_lu)
        from apps.ventes.utils.options import familles_des_lignes
        hybride = Produit.objects.create(
            company=self.company, nom='DEYE SUN-80K-SG02HP3-EU-EM6', sku='STKCAT23-HT',
            prix_vente=Decimal('90000'), prix_achat=Decimal('1'), role_devis='onduleur_hybride')
        panneau = Produit.objects.create(
            company=self.company, nom='Panneau Jinko 710W', sku='STKCAT23-PAN',
            prix_vente=Decimal('980'), prix_achat=Decimal('1'))
        for produit, quantite in ((self._batterie_bos('STKCAT23-BOS-BUDGET'), 1), (hybride, 1),
                                  (panneau, 20)):
            creer_ligne(self.devis, produit=produit, designation=produit.nom,
                        quantite=Decimal(quantite), prix_unitaire=Decimal('1'))
        devis = Devis.objects.get(pk=self.devis.pk)
        lignes = list(devis.lignes.select_related('produit', 'produit__fiche_technique'))
        with self.assertNumQueries(0):
            familles = familles_des_lignes(lignes)
            paires = [(li, _line_to_item(li, Decimal('20'))) for li in lignes]
            self.assertTrue(paires_portent(paires, _is_hybrid_inverter, devis))
            self.assertEqual(sum(_classe_ligne(li, _is_battery) for li in lignes), 1)
            self.assertEqual(panneaux_et_watt_lu(lignes), (20, 710))
            self.assertTrue(all(_classe_ligne(li, _is_panel) == (li.produit_id == panneau.pk)
                                for li in lignes))
        self.assertTrue(familles['has_hybride'] and familles['has_batterie'])


class RoleRangeParLaFicheTest(SimpleTestCase):
    """Lecteurs en aval — ``_role_a_la_creation`` : rôle déclaré, puis la FICHE
    chargée du produit, puis les mots-clés ; un devis envoyé avant la coupure
    garde les deux rangs d'hier."""

    class _Fiche:
        def __init__(self, type_fiche, **valeurs):
            self.type_fiche = type_fiche
            self._valeurs = valeurs

        def __getattr__(self, nom):
            return self.__dict__.get('_valeurs', {}).get(nom)

    def _champs(self, nom, fiche=None, role=None):
        from types import SimpleNamespace
        return {'designation': nom,
                'produit': SimpleNamespace(nom=nom, role_devis=role, fiche_technique=fiche)}

    def test_la_fiche_avant_le_nom(self):
        self.assertIsNone(_role_a_la_creation({'designation': 'Deye BOS-B Pro-A3 16 kWh'}))
        self.assertEqual(_role_a_la_creation(self._champs(
            'Deye BOS-B Pro-A3 16 kWh', self._Fiche('batterie'))), 'batterie')
        self.assertEqual(_role_a_la_creation(self._champs(
            'Canadian Solar TOPBiHiKu7 CS7N-715TB', self._Fiche('module'))), 'panneau')
        self.assertEqual(_role_a_la_creation(self._champs(
            'DEYE SUN-80K-SG02HP3-EU-EM6', self._Fiche('onduleur', ond_bat_max_charge_kw=80))),
            'onduleur_hybride')
        # Fiche onduleur sans port batterie : la famille reste celle du nom.
        self.assertEqual(_role_a_la_creation(self._champs(
            'Onduleur réseau Huawei 10kW Triphasé', self._Fiche('onduleur'))), 'onduleur_reseau')

    def test_le_role_declare_avant_la_fiche(self):
        self.assertEqual(_role_a_la_creation(self._champs(
            'Deye BOS-B Pro-A3 16 kWh', self._Fiche('batterie'), role='accessoires')), 'accessoires')

    def test_devis_envoye_avant_la_coupure_garde_les_deux_rangs_d_hier(self):
        from datetime import date, timedelta
        from types import SimpleNamespace

        from apps.ventes.domain.regles_calcul import COUPURE_CLASSE_PAR_ROLE
        # D-ACAL-194 (05/12/2026) — seul un devis SIGNÉ électroniquement avant la
        # date garde les deux rangs d'hier ; non signé, il lit la fiche.
        avant = SimpleNamespace(statut='envoye', regles_calcul=14, signature=object(),
                                date_envoi=date(*COUPURE_CLASSE_PAR_ROLE) - timedelta(days=1))
        champs = self._champs('Deye BOS-B Pro-A3 16 kWh', self._Fiche('batterie'))
        self.assertIsNone(_role_a_la_creation(champs, avant))
        avant.signature = None
        self.assertEqual(_role_a_la_creation(champs, avant), 'batterie')
        self.assertEqual(_role_a_la_creation(champs, SimpleNamespace(
            statut='brouillon', date_envoi=None, regles_calcul=14)), 'batterie')
