"""Montants réservés au bureau — le SAV, par la route et par profil.

Règle de ``core.texte_libre`` : un compte interne sans les montants de vente
(le Technicien) lit TOUS les textes, seule l'expression d'un montant est
remplacée par la mention ; un champ dont la valeur en base porte un montant,
écrit par un autre, est ignoré à l'écriture (200 + ``champs_ignores``).
"""
import inspect
import re
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework import serializers as drf

from authentication.models import Company
from apps.crm.models import Client
from apps.roles.models import Role
from apps.roles.permissions_registre import SCOPE_TEAM
from apps.stock.models import Produit
from core import data_explorer, texte_libre

from . import (
    activity, auteurs_textes, dsr_provider, pdf, selectors_assistant, serializers, serializers_maintenance,
    textes_reserves, views,
)
from .bi_datasets import CONTRATS_DATASET_NAME
from .couverture import COUVERT
from .couverture_journal import ajouter_decision
from .models import (
    CategorieEquipement, ContratMaintenance, PrestationContrat, Equipement, KbArticle, SavSlaSettings, Ticket,
    TicketActivity, TicketChecklistItem, TicketWorksheet, WarrantyClaim,
    WorksheetMaintenanceModele,
)
from .tests import auth, make_installation

User = get_user_model()

MENTION = texte_libre.MENTION
MOTIF = texte_libre.MOTIF_RESERVE
TEXTE = 'Onduleur à refixer, retenue de 900 DH'
MASQUE = f'Onduleur à refixer, retenue de {MENTION}'
CONSIGNE = 'Code portail 4582, sonner à 9 h'

#: Sérialiseurs sans aucun texte libre (ou champ / liste, pas une réponse).
SANS_TEXTE_LIBRE = {
    'SavSlaSettingsSerializer', 'ReleveCompteurEquipementSerializer',
    'TicketListSerializer',
}


class GardeSerialiseursTests(SimpleTestCase):

    def test_chaque_serialiseur_passe_par_la_regle(self):
        oublis = [
            nom
            for module in (serializers, serializers_maintenance)
            for nom, cls in inspect.getmembers(module, inspect.isclass)
            if issubclass(cls, drf.BaseSerializer)
            and cls.__module__ == module.__name__
            and nom not in SANS_TEXTE_LIBRE
            and not issubclass(cls, texte_libre.SansMontantMixin)
        ]
        self.assertEqual(oublis, [])

    def test_vues_aux_reponses_baties_a_la_main(self):
        for vue in (views.TicketViewSet, views.EquipementViewSet,
                    views.ProblemeViewSet):
            self.assertTrue(
                issubclass(vue, texte_libre.EcritureSansMentionMixin), vue)

    def test_chatter_assistant_ne_masque_que_le_montant(self):
        note = SimpleNamespace(kind='note', body=TEXTE)
        with mock.patch.object(texte_libre, 'masque', return_value=True):
            texte = selectors_assistant._texte_activite(note)
        self.assertEqual(texte, MASQUE)

    def test_terme_lu_seulement_dans_un_montant(self):
        textes = ['Solde de 12 000 DH, passer au 12 rue Atlas']
        for terme, cache in (('000', True), ('12 000', True), ('12 000 DH', True),
                             ('12', False), ('SOLDE', False), ('atlas rue', False),
                             ('ailleurs', False)):
            self.assertIs(texte_libre.lu_seulement_dans_un_montant(
                textes, terme), cache, terme)

    def test_export_remplace_le_montant_pour_tout_compte(self):
        self.assertEqual(
            dsr_provider._description(SimpleNamespace(description=TEXTE)),
            MASQUE)

    def test_historique_cout_retire_montant_masque_reste_servi(self):
        with mock.patch.object(texte_libre, 'masque', return_value=True), \
                mock.patch.object(textes_reserves, 'masque',
                                  return_value=True):
            for field, valeur, lu in (
                    ('cout', '4321', ''),
                    ('priorite', 'Haute', 'Haute'),
                    ('description', CONSIGNE, CONSIGNE),
                    ('checklist:a', TEXTE, MASQUE)):
                ligne = SimpleNamespace(field=field, new_value=valeur)
                self.assertEqual(textes_reserves.valeur_historique(
                    ligne, 'new_value'), lu, field)

    def test_feuille_seule_la_valeur_a_montant_est_gardee(self):
        feuille = SimpleNamespace(
            valeurs={'constat': TEXTE, 'remarque': CONSIGNE},
            modele=SimpleNamespace(champs=[]), ticket=None, save=mock.Mock())
        requete = SimpleNamespace(user=None)
        with mock.patch.object(texte_libre, 'masque', return_value=True), \
                mock.patch.object(textes_reserves, 'masque', return_value=True), \
                mock.patch.object(textes_reserves, '_tracer'):
            textes_reserves.ecrire_valeurs(
                feuille, {'constat': MASQUE, 'remarque': 'Câble refait'},
                requete)
        self.assertEqual(
            feuille.valeurs, {'constat': TEXTE, 'remarque': 'Câble refait'})
        self.assertEqual(
            requete.champs_ignores,
            [{'champ': 'valeurs.constat', 'motif': MOTIF}])

    def _renvoi(self, original, saisie):
        """La feuille lue par un Technicien, renvoyée après ``saisie``, relue
        au bureau : ``(texte lu, texte du bureau, champs ignorés)``."""
        comptes = [SimpleNamespace(
            pk=pk, is_authenticated=True, is_superuser=False, role_id=1,
            role=SimpleNamespace(permissions=codes))
            for pk, codes in ((2, []), (3, ['ventes_voir', 'prix_vente_voir']))]
        feuille = SimpleNamespace(valeurs={'constat': original}, ticket=None,
                                  modele=SimpleNamespace(champs=[]), save=mock.Mock())
        lu = textes_reserves.valeurs_lues(feuille, feuille.valeurs, comptes[0])['constat']
        requete = SimpleNamespace(user=comptes[0])
        with mock.patch.object(textes_reserves, '_tracer'):
            textes_reserves.ecrire_valeurs(feuille, {'constat': saisie(str(lu))}, requete)
        bureau = textes_reserves.valeurs_lues(feuille, feuille.valeurs, comptes[1])
        return lu, bureau['constat'], getattr(requete, 'champs_ignores', [])

    def test_feuille_renvoyee_telle_que_lue_garde_l_original(self):
        for original in ('Karim 12K', 'Karim 900 DH', 'Voir Karim, 4500'):
            with self.subTest(original=original):
                lu, bureau, ignores = self._renvoi(original, lambda t: t)
                self.assertIn(MENTION, lu)
                self.assertEqual(bureau, original)
                self.assertEqual(ignores, [{'champ': 'valeurs.constat', 'motif': MOTIF}])

    def test_feuille_au_reste_du_texte_modifie_garde_le_montant(self):
        for saisie in (lambda t: f'{t}, câble refait', lambda t: 'Câble refait', lambda t: ''):
            _lu, bureau, ignores = self._renvoi('Karim 12K', saisie)
            self.assertIn('12K', bureau)
            self.assertNotIn(MENTION, bureau)
            self.assertEqual(ignores, [{'champ': 'valeurs.constat', 'motif': MOTIF}])
        # Sans rien de réservé, la saisie du Technicien s'écrit.
        self.assertEqual(self._renvoi(CONSIGNE, lambda t: 'Câble refait'),
                         (CONSIGNE, 'Câble refait', []))


def _acces(pk, *codes):
    return SimpleNamespace(pk=pk, is_authenticated=True, is_superuser=False, role_id=1,
                           role=SimpleNamespace(permissions=list(codes)))


class TexteCompleteParLeTechnicienTests(SimpleTestCase):
    """Rejeu en direct : ses ajouts à un texte dont un montant lui est masqué
    étaient perdus (« Ticket mis à jour » malgré tout)."""

    TECH, BUREAU = _acces(2), _acces(3, 'ventes_voir', 'prix_vente_voir')
    AJOUT = 'Vu sur place : fusible à changer.'

    def _saisie(self, saisi, journal=(), user=None):
        """Le PATCH de ``description`` par un compte : ``(texte écrit, champs ignorés)``."""
        requete = SimpleNamespace(user=user or self.TECH)
        ticket = Ticket(pk=1, description=TEXTE, created_by_id=3)
        champ = serializers.TicketSerializer(
            instance=ticket, partial=True, context={'request': requete})
        with mock.patch.object(auteurs_textes, '_journal', return_value=list(journal)), \
                mock.patch('core.audit_registry.record'):
            data, _repris = champ._sans_champs_reserves(
                {'description': saisi}, ticket, user or self.TECH)
        return data['description'], getattr(requete, 'champs_ignores', [])

    def test_ses_ajouts_sont_gardes_le_montant_reste_a_sa_place(self):
        for saisi, attendu in (
                (f'{MASQUE}\n{self.AJOUT}', f'{TEXTE}\n{self.AJOUT}'),
                (f'{MASQUE}, {self.AJOUT}', f'{TEXTE}, {self.AJOUT}'),
                (f'{self.AJOUT}\n{MASQUE}', f'{self.AJOUT}\n{TEXTE}'),
                (self.AJOUT, f'{TEXTE}\n{self.AJOUT}'),
                (MASQUE, TEXTE)):
            with self.subTest(saisi=saisi):
                self.assertEqual(self._saisie(saisi), (attendu, []))

    def test_effacer_le_texte_du_bureau_est_refuse_en_clair(self):
        self.assertEqual(self._saisie(''), (
            TEXTE, [{'champ': 'description', 'motif': MOTIF}]))

    def test_completer_ne_revele_pas_le_montant_du_bureau(self):
        """Après son ajout il est le DERNIER compte du journal, pas l'auteur
        du montant : ticket et historique le lui masquent toujours."""
        journal = [(10, 2, TEXTE, f'{TEXTE}\n{self.AJOUT}')]
        ticket = Ticket(pk=1, description=f'{TEXTE}\n{self.AJOUT}', created_by_id=3)
        ligne = TicketActivity(pk=10, ticket=ticket, user_id=2, kind='modification',
                               field='description', old_value=TEXTE, new_value=ticket.description)
        with mock.patch.object(auteurs_textes, '_journal', return_value=journal):
            for objet, champ, lu in (
                    (ticket, 'description', f'{MASQUE}\n{self.AJOUT}'),
                    (ligne, 'new_value', f'{MASQUE}\n{self.AJOUT}'), (ligne, 'old_value', MASQUE)):
                texte = getattr(objet, champ)
                self.assertEqual(texte_libre.sans_montant(texte, self.TECH, objet, champ), lu)
                self.assertEqual(texte_libre.sans_montant(texte, self.BUREAU, objet, champ), texte)

    def test_auteur_rejoue_depuis_le_journal(self):
        for lignes, attendu in (
                ([], []),
                ([(1, 3, 'A', TEXTE)], [(1, 3, 3)]),
                # Le montant est de lui : il le relit, puis le corrige.
                ([(1, 2, '—', 'Payé 300 DH'), (2, 2, 'Payé 300 DH', 'Payé 350 DH')],
                 [(1, 3, 2), (2, 2, 2)]),
                # Le bureau complète son texte : son montant y est encore.
                ([(1, 2, '—', 'Payé 300 DH'), (2, 3, 'Payé 300 DH', 'Payé 300 DH, vu')],
                 [(1, 3, 2), (2, 2, None)]),
                # Le montant masqué parti, le texte est à celui qui l'écrit.
                ([(1, 2, TEXTE, f'{TEXTE} vu'), (2, 3, f'{TEXTE} vu', 'Reste 700 DH')],
                 [(1, 3, None), (2, None, 3)])):
            with self.subTest(lignes=lignes):
                self.assertEqual(auteurs_textes.rejouer(3, lignes), attendu)

    def test_f1_le_rapport_se_rend_pour_celui_qui_l_ouvre(self):
        with mock.patch.object(pdf, '_rendre_rapport',
                               side_effect=lambda t: texte_libre.pour_document('Karim 12K')):
            self.assertEqual(pdf.rapport_intervention_pdf(None, demandeur=self.TECH), 'Karim')
            self.assertEqual(pdf.rapport_intervention_pdf(None, demandeur=self.BUREAU), 'Karim 12K')
            self.assertEqual(pdf.rapport_intervention_pdf(None), 'Karim 12K')


class SavMontantsReservesRouteTest(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='SAV Montants', slug='sav-montants')
        self.inst, self.client_obj = make_installation(
            self.company, ref='CHT-MNT')
        self.resp = User.objects.create_user(
            username='mnt_resp', password='x', company=self.company,
            role_legacy='responsable')
        self.tech = User.objects.create_user(
            username='mnt_tech', password='x', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Technicien',
                permissions=['sav_voir', 'sav_gerer']))
        self.ticket = self._ticket('SAV-MNT-1', instructions=CONSIGNE)

    def _ticket(self, reference, **champs):
        champs.setdefault('description', TEXTE)
        return Ticket.objects.create(
            company=self.company, reference=reference, client=self.client_obj,
            installation=self.inst, created_by=self.resp,
            technicien_responsable=self.tech, **champs)

    def _url(self, suite='', pk=None):
        return f'/api/django/sav/tickets/{pk or self.ticket.pk}/{suite}'

    def _get(self, user, url):
        reponse = auth(user).get(url)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _patch(self, user, url, corps):
        reponse = auth(user).patch(url, corps, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def _ignores(self, data):
        return [(c['champ'], c['motif']) for c in data['champs_ignores']]

    def test_technicien_lit_le_texte_sans_le_montant(self):
        data = self._get(self.tech, self._url())
        self.assertEqual(data['description'], MASQUE)
        self.assertEqual(data['instructions'], CONSIGNE)

    def test_cout_recupere_rma_reserve_aux_prix_d_achat(self):
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-MNT-RMA',
            prix_achat=0, prix_vente=100)
        equipement = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst)
        rma = WarrantyClaim.objects.create(
            company=self.company, equipement=equipement, ticket=self.ticket,
            cout_recupere=Decimal('1500.00'))
        url = f'/api/django/sav/warranty-claims/{rma.pk}/'
        self.assertNotIn('cout_recupere', self._get(self.tech, url))
        self.assertEqual(
            self._get(self.resp, url)['cout_recupere'], '1500.00')

    def test_responsable_lit_tout(self):
        data = self._get(self.resp, self._url())
        self.assertEqual(data['description'], TEXTE)
        self.assertEqual(data['instructions'], CONSIGNE)

    def test_couverture_et_deux_garanties_sans_montant(self):
        self.tech.role.permissions = [
            'sav_voir', 'sav_gerer', 'equipement_voir', 'equipement_gerer']
        self.tech.role.save()
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-MNT-GAR',
            prix_achat=0, prix_vente=100)
        equipement = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst,
            garantie_fabricant_source=TEXTE,
            garantie_fabricant_fin=date(2030, 1, 1))
        Ticket.objects.filter(pk=self.ticket.pk).update(equipement=equipement)
        for objet in (self.ticket, equipement):
            ajouter_decision(objet, self.resp, ligne='materiel',
                             verdict=COUVERT, motif=TEXTE)
        base = f'/api/django/sav/equipements/{equipement.pk}/'
        for url in (self._url('couverture/'), base + 'couverture/',
                    base + 'deux-garanties/', base, self._url()):
            lu = str(self._get(self.tech, url))
            self.assertIn(MENTION, lu, url)
            self.assertNotIn('900 DH', lu, url)
            self.assertIn('900 DH', str(self._get(self.resp, url)), url)
        # Renvoyer la source telle que lue n'écrase pas l'original.
        reponse = auth(self.tech).post(
            base + 'garantie-fabricant/',
            {'fin': '2031-01-01', 'source': MASQUE}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertNotIn('900 DH', str(reponse.data))
        equipement.refresh_from_db()
        self.assertEqual(equipement.garantie_fabricant_source, TEXTE)
        self.assertEqual(equipement.garantie_fabricant_fin, date(2031, 1, 1))

    def test_auteur_relit_son_montant_et_le_corrige(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(instructions='')
        for saisi in ('Pièce payée 300 DH', 'Pièce payée 350 DH'):
            data = self._patch(
                self.tech, self._url(), {'instructions': saisi})
            self.assertNotIn('champs_ignores', data)
            lu = self._get(self.tech, self._url())
            self.assertEqual(lu['instructions'], saisi)

    def test_effacer_un_texte_a_montant_d_un_autre_est_ignore(self):
        data = self._patch(self.tech, self._url(), {
            'description': '', 'priorite': 'haute'})
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.priorite, 'haute')
        self.assertEqual(self.ticket.description, TEXTE)
        self.assertIn(('description', MOTIF), self._ignores(data))

    def test_ses_ajouts_a_un_texte_masque_sont_gardes(self):
        ajout = 'Vu sur place : fusible à changer.'
        for _ in range(2):  # renvoyer le même écran ne double rien
            data = self._patch(self.tech, self._url(), {
                'description': f'{MASQUE}\n{ajout}'})
            self.assertNotIn('champs_ignores', data)
            self.assertEqual(data['description'], f'{MASQUE}\n{ajout}')
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.description, f'{TEXTE}\n{ajout}')
        # Dernier à écrire, il ne lit pas pour autant le montant du bureau.
        lignes = self._get(self.tech, self._url('historique/'))
        self.assertIn(ajout, str(lignes))
        self.assertNotIn('900 DH', str(lignes))
        self.assertNotIn('900 DH', str(self._get(self.tech, self._url())))
        self.assertEqual(self._get(self.resp, self._url())['description'],
                         f'{TEXTE}\n{ajout}')

    def test_f1_rapport_pdf_ouvert_par_le_technicien_sans_nombre_nu(self):
        Ticket.objects.filter(pk=self.ticket.pk).update(
            description='Fusible à changer, Karim 12K')
        rendus = []

        def capter(html):  # sans les images embarquées (« 12K » par hasard)
            rendus.append(re.sub(r'base64,[A-Za-z0-9+/=]+', '', html))
            return b'%PDF-test'
        with mock.patch.object(pdf, '_html_to_pdf', side_effect=capter):
            for user in (self.tech, self.resp, self.tech):
                reponse = auth(user).get(self._url('rapport-pdf/'))
                self.assertEqual(reponse.status_code, 200)
        technicien, bureau, encore = rendus
        for html in (technicien, encore):
            self.assertNotIn('12K', html)
            self.assertIn('Fusible à changer', html)
        self.assertIn('Fusible à changer, Karim 12K', bureau)

    def test_champ_sans_montant_s_ecrit(self):
        data = self._patch(self.tech, self._url(), {
            'instructions': 'Sonner deux fois'})
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.instructions, 'Sonner deux fois')
        self.assertNotIn('champs_ignores', data)

    def test_ecran_qui_renvoie_le_texte_masque(self):
        data = self._patch(self.tech, self._url(), {
            'description': MASQUE, 'instructions': 'Passer à 10 h'})
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.description, TEXTE)
        self.assertEqual(self.ticket.instructions, 'Passer à 10 h')
        self.assertNotIn('champs_ignores', data)  # rien de saisi n'est perdu

    def test_la_recherche_trouve_le_texte(self):
        data = self._get(
            self.tech, '/api/django/sav/tickets/?search=refixer')
        self.assertIn('SAV-MNT-1', str(data))
        self.assertNotIn('900 DH', str(data))

    def _references(self, user, cherche):
        data = self._get(user, f'/api/django/sav/tickets/?search={cherche}')
        lignes = data['results'] if isinstance(data, dict) else data
        return [ligne['reference'] for ligne in lignes]

    def test_la_recherche_ne_revele_pas_un_montant(self):
        solde = 'Client à rappeler, solde de 12 000 DH'
        self._ticket('SAV-MNT-S', description=solde)
        for cherche in ('12 000', '"12 000"', 'solde 12'):
            self.assertEqual(self._references(self.tech, cherche), [], cherche)
            self.assertEqual(
                self._references(self.resp, cherche), ['SAV-MNT-S'], cherche)
        self.assertEqual(
            self._references(self.tech, 'rappeler'), ['SAV-MNT-S'])
        # Le même nombre lisible ailleurs, ou écrit par lui : il le retrouve.
        self._ticket('SAV-12', description=solde)
        self.assertEqual(self._references(self.tech, 'solde 12'), ['SAV-12'])
        Ticket.objects.filter(reference='SAV-MNT-S').update(
            created_by=self.tech)
        self.assertEqual(self._references(self.tech, '12 000'), ['SAV-MNT-S'])

    def test_les_autres_recherches_ne_revelent_pas_un_montant(self):
        from apps.sav.models import Probleme

        KbArticle.objects.create(
            company=self.company, titre='Fiche onduleur',
            corps='Rail à poser (900 DH) sur le toit')
        Probleme.objects.create(
            company=self.company, reference='PRB-MNT', titre='Rail',
            cause_racine='Retenue de 900 DH')
        for url in ('/api/django/sav/kb-articles/', '/api/django/sav/problemes/'):
            for cherche, pour_le_tech in (('900', 0), ('900 DH', 0), ('rail', 1)):
                for user, attendu in ((self.tech, pour_le_tech), (self.resp, 1)):
                    data = self._get(user, f'{url}?search={cherche}')
                    lignes = data['results'] if isinstance(data, dict) else data
                    self.assertEqual(len(lignes), attendu, (url, cherche, user))

    def test_la_recherche_globale_ne_revele_pas_un_montant(self):
        from core.recherche_fts import indexer

        def tickets(user, q):
            data = self._get(user, f'/api/django/reporting/search/?q={q}')
            return [ligne['label'] for groupe in data['groups']
                    if groupe['type'] == 'ticket' for ligne in groupe['results']]

        ticket = self._ticket('SAV-GLOB', description='Rail à poser (900 DH) au toit')
        indexer(Ticket, [ticket.pk])  # chemin plein-texte (ligne indexée)
        for cherche in ('900', '900 DH', 'toit 900'):
            self.assertEqual(tickets(self.tech, cherche), [], cherche)
            self.assertIn('SAV-GLOB', tickets(self.resp, cherche), cherche)
        for cherche in ('toit', 'rail toit', 'SAV-GLOB'):
            self.assertIn('SAV-GLOB', tickets(self.tech, cherche), cherche)

    def test_export_des_donnees_personnelles_sans_montant(self):
        type(self.client_obj).objects.filter(pk=self.client_obj.pk).update(
            email='mnt@example.invalid')
        export = dsr_provider.export_sav(self.company, 'mnt@example.invalid')
        self.assertEqual(
            [t['description'] for t in export['tickets']], [MASQUE])

    def test_historique_masque_les_montants_et_retire_le_cout(self):
        activity.log_note(self.ticket, self.resp, TEXTE)
        activity.log_note(self.ticket, self.tech, 'Payé 120 DH sur place')
        activity.log_changes(
            Ticket(pk=self.ticket.pk, company=self.company, cout=0),
            Ticket(pk=self.ticket.pk, company=self.company, cout=4321),
            self.tech)
        lignes = self._get(self.tech, self._url('historique/'))
        corps = [ligne['body'] for ligne in lignes]
        self.assertIn('Payé 120 DH sur place', corps)
        self.assertIn(MASQUE, corps)
        couts = [ligne for ligne in lignes if ligne['field'] == 'cout']
        self.assertTrue(couts)
        self.assertIsNone(couts[0]['old_value'])
        self.assertIsNone(couts[0]['new_value'])
        self.assertNotIn('4321', str(lignes))

    def test_resume_de_resolution_des_tickets_similaires(self):
        self._ticket('SAV-MNT-2', statut=Ticket.Statut.RESOLU)
        url = self._url('similaires/')
        self.assertEqual(
            self._get(self.tech, url)['results'][0]['resume_resolution'],
            MASQUE)
        self.assertEqual(
            self._get(self.resp, url)['results'][0]['resume_resolution'],
            TEXTE)

    def test_note_de_checklist(self):
        item = TicketChecklistItem.objects.create(
            company=self.company, ticket=self.ticket, cle='onduleur',
            libelle='Onduleur')
        url = self._url('checklist/')
        self._patch(self.resp, url, {'cle': 'onduleur', 'note': TEXTE})
        self.assertEqual(self._get(self.tech, url)[0]['note'], MASQUE)
        data = self._patch(self.tech, url, {
            'cle': 'onduleur', 'note': MASQUE, 'coche': True})
        item.refresh_from_db()
        self.assertEqual((item.note, item.coche), (TEXTE, True))
        self.assertIn(('note', MOTIF), self._ignores(data))

        self._patch(self.resp, url, {'cle': 'onduleur', 'note': CONSIGNE})
        self._patch(self.tech, url, {'cle': 'onduleur', 'note': 'Vu sur site'})
        self.assertEqual(self._get(self.tech, url)[0]['note'], 'Vu sur site')

    def test_feuille_de_maintenance(self):
        reglage = SavSlaSettings.get(self.company)
        reglage.worksheets_maintenance_actifs = True
        reglage.save()
        modele = WorksheetMaintenanceModele.objects.create(
            company=self.company, nom='Visite', champs=[
                {'cle': 'constat', 'libelle': 'Constat', 'type': 'texte'},
                {'cle': 'remarque', 'libelle': 'Remarque', 'type': 'texte'},
                {'cle': 'pression', 'libelle': 'Pression', 'type': 'nombre'}])
        feuille = TicketWorksheet.objects.create(
            company=self.company, ticket=self.ticket, modele=modele,
            valeurs={'constat': TEXTE, 'remarque': CONSIGNE,
                     'pression': '2.5'})
        url = self._url('worksheet/')
        lu = self._get(self.tech, url)['valeurs']
        self.assertEqual(
            (lu['constat'], lu['remarque'], lu['pression']),
            (MASQUE, CONSIGNE, '2.5'))

        data = self._patch(self.tech, url, {'valeurs': {
            'constat': MASQUE, 'remarque': 'Câble refait', 'pression': '3'}})
        feuille.refresh_from_db()
        self.assertEqual(feuille.valeurs, {
            'constat': TEXTE, 'remarque': 'Câble refait', 'pression': '3'})
        self.assertEqual(data['valeurs']['remarque'], 'Câble refait')
        self.assertEqual(self._ignores(data), [('valeurs.constat', MOTIF)])

    def test_fiche_de_l_assistant(self):
        activity.log_note(self.ticket, self.resp, TEXTE)
        url = (f'/api/django/sav/assistant/tickets/{self.ticket.pk}/fiche/')
        data = self._get(self.tech, url)
        self.assertEqual(data['description'], MASQUE)
        self.assertIn(MASQUE, str(data['activites']))
        self.assertNotIn('900 DH', str(data))
        self.assertEqual(self._get(self.resp, url)['description'], TEXTE)

    def test_article_et_categorie(self):
        article = KbArticle.objects.create(
            company=self.company, titre='F13', corps=TEXTE,
            created_by=self.resp)
        categorie = CategorieEquipement.objects.create(
            company=self.company, nom='Onduleurs',
            commentaire='Parc résidentiel')
        data = self._get(
            self.tech, f'/api/django/sav/kb-articles/{article.pk}/')
        self.assertEqual(data['corps'], MASQUE)
        data = self._get(
            self.tech,
            f'/api/django/sav/categories-equipement/{categorie.pk}/')
        self.assertEqual(data['commentaire'], 'Parc résidentiel')


#: D8 — aucune clé de ce genre dans ce que lit le technicien.
CLE_D_ARGENT = re.compile(r'prix|tarif|franchise|cout|montant|marge|total', re.I)


def _cles(valeur):
    if isinstance(valeur, dict):
        for cle, sous in valeur.items():
            yield cle
            yield from _cles(sous)
    elif isinstance(valeur, list):
        for sous in valeur:
            yield from _cles(sous)


class ContratsEtRetoursParRoleTest(TestCase):
    """D8 — le technicien LIT contrats et retours fabricant, sans prix, et
    n'écrit ni l'un ni l'autre."""

    def setUp(self):
        self.company = Company.objects.create(nom='SAV D8', slug='sav-d8')
        self.inst, self.client_obj = make_installation(
            self.company, ref='CHT-D8')
        self.tech = self._compte('d8_tech', self.company, 'Technicien', [
            'sav_voir', 'sav_gerer', 'equipement_voir'])
        self.chef = self._compte('d8_chef', self.company, 'Chef technique', [
            'sav_voir', 'sav_gerer', 'equipement_voir', 'equipement_gerer'])
        self.resp = User.objects.create_user(
            username='d8_resp', password='x', company=self.company,
            role_legacy='responsable')
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='OND-D8',
            prix_achat=10, prix_vente=100)
        equipement = Equipement.objects.create(
            company=self.company, produit=produit, installation=self.inst)
        self.rma = WarrantyClaim.objects.create(
            company=self.company, equipement=equipement,
            cout_recupere=Decimal('1500.00'))
        self.contrat = ContratMaintenance.objects.create(
            company=self.company, client=self.client_obj,
            installation=self.inst, periodicite='annuel',
            date_debut=date(2026, 1, 1), prix=Decimal('2400.00'))
        PrestationContrat.objects.create(
            company=self.company, contrat=self.contrat, type='nettoyage', libelle='Nettoyage',
            prix_ht=Decimal('600.00'))

    def _compte(self, username, company, nom, permissions):
        return User.objects.create_user(
            username=username, password='x', company=company,
            role=Role.objects.create(
                company=company, nom=nom, permissions=permissions))

    def _ecritures(self):
        base = '/api/django/sav'
        contrat = f'{base}/contrats-maintenance'
        rma = f'{base}/warranty-claims'
        return [
            ('post', f'{contrat}/'),
            ('patch', f'{contrat}/{self.contrat.pk}/'),
            ('post', f'{contrat}/generer-dus/'),
            ('post', f'{rma}/'),
            ('patch', f'{rma}/{self.rma.pk}/'),
            ('post', f'{rma}/{self.rma.pk}/etape/'),
            ('post', f'{rma}/{self.rma.pk}/pieces/'),
            ('post', f'{rma}/{self.rma.pk}/relance/'),
        ]

    def test_le_technicien_lit_sans_aucun_montant(self):
        base = '/api/django/sav'
        for url in (f'{base}/contrats-maintenance/',
                    f'{base}/contrats-maintenance/{self.contrat.pk}/',
                    f'{base}/contrats-maintenance/tournee/',
                    f'{base}/warranty-claims/',
                    f'{base}/warranty-claims/{self.rma.pk}/',
                    f'{base}/dossiers-fabricant/?equipement={self.rma.equipement_id}'):
            reponse = auth(self.tech).get(url)
            self.assertEqual(reponse.status_code, 200, url)
            argent = [c for c in _cles(reponse.data) if CLE_D_ARGENT.search(c)]
            self.assertEqual(argent, [], url)

    def test_le_technicien_n_ecrit_rien(self):
        for methode, url in self._ecritures():
            reponse = getattr(auth(self.tech), methode)(url, {}, format='json')
            self.assertEqual(reponse.status_code, 403, f'{methode} {url}')
        url = f'/api/django/sav/contrats-maintenance/{self.contrat.pk}/rentabilite/'
        self.assertEqual(auth(self.tech).get(url).status_code, 403)

    def _lus(self, user, route):
        reponse = auth(user).get(f'/api/django/sav/{route}/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        lignes = reponse.data
        if isinstance(lignes, dict):
            lignes = lignes['results']
        return {ligne['id'] for ligne in lignes}

    def test_portee_d_equipe_par_role(self):
        """D8 (Reda, 02/01/2027) — un technicien limité à son équipe ne lit
        que les contrats et retours de ses chantiers ; le bureau lit tout."""
        ailleurs, client_b = make_installation(self.company, ref='CHT-D8-B')
        autre_client = Client.objects.create(
            company=self.company, nom='Sans chantier', prenom='D8')
        rma_b = WarrantyClaim.objects.create(
            company=self.company, equipement=Equipement.objects.create(
                company=self.company, produit=self.rma.equipement.produit,
                installation=ailleurs))

        def contrat(client, chantier=None):
            return ContratMaintenance.objects.create(
                company=self.company, client=client, installation=chantier,
                periodicite='annuel', date_debut=date(2026, 1, 1))
        contrat_b = contrat(autre_client, ailleurs)
        sans_chantier = contrat(self.client_obj)
        contrat_autre = contrat(autre_client)
        equipe = self._compte('d8_equipe', self.company, 'Technicien équipe', [
            'sav_voir', 'sav_gerer', 'equipement_voir', SCOPE_TEAM])
        chef = self._compte('d8_chef_eq', self.company, 'Chef équipe', [
            'sav_voir', 'sav_gerer', 'equipement_gerer', SCOPE_TEAM])
        tous = {self.contrat.pk, contrat_b.pk, sans_chantier.pk,
                contrat_autre.pk}
        # Aucun ticket confié : il ne lit rien.
        self.assertEqual(self._lus(equipe, 'contrats-maintenance'), set())
        self.assertEqual(self._lus(equipe, 'warranty-claims'), set())
        Ticket.objects.create(
            company=self.company, reference='SAV-D8-1',
            client=self.client_obj, installation=self.inst,
            technicien_responsable=equipe)
        self.assertEqual(self._lus(equipe, 'contrats-maintenance'),
                         {self.contrat.pk, sans_chantier.pk})
        self.assertEqual(self._lus(equipe, 'warranty-claims'), {self.rma.pk})
        # L'assistant : même client, contrat du chantier d'une autre équipe.
        ContratMaintenance.objects.filter(
            pk__in=[self.contrat.pk, sans_chantier.pk]).update(actif=False)
        ContratMaintenance.objects.filter(pk=contrat_b.pk).update(
            client=self.client_obj)
        for user, attendu in ((equipe, {}), (chef, {self.client_obj.pk})):
            vus = selectors_assistant._contrats_actifs_par_client(
                user, [self.client_obj.pk], date(2026, 6, 1))
            self.assertEqual(set(vus), set(attendu), user.username)
        for url, attendu in (
                (f'contrats-maintenance/{self.contrat.pk}', 200),
                (f'contrats-maintenance/{contrat_b.pk}', 404),
                (f'warranty-claims/{self.rma.pk}', 200),
                (f'warranty-claims/{rma_b.pk}', 404)):
            reponse = auth(equipe).get(f'/api/django/sav/{url}/')
            self.assertEqual(reponse.status_code, attendu, url)
        lus = data_explorer.run_query(
            CONTRATS_DATASET_NAME, self.company, equipe, {'select': ['id']})
        self.assertEqual({ligne['id'] for ligne in lus},
                         {self.contrat.pk, sans_chantier.pk})
        # Portée « toute la société », ou bureau : rien ne change.
        for user in (self.tech, chef, self.resp):
            self.assertEqual(
                self._lus(user, 'contrats-maintenance'), tous, user.username)
            self.assertEqual(self._lus(user, 'warranty-claims'),
                             {self.rma.pk, rma_b.pk}, user.username)

    def test_le_bureau_ecrit_toujours(self):
        url = f'/api/django/sav/contrats-maintenance/{self.contrat.pk}/'
        for user in (self.chef, self.resp):
            reponse = auth(user).patch(url, {'notes': 'vu'}, format='json')
            self.assertEqual(reponse.status_code, 200, reponse.data)
            reponse = auth(user).patch(
                f'/api/django/sav/warranty-claims/{self.rma.pk}/', {},
                format='json')
            self.assertEqual(reponse.status_code, 200, reponse.data)

    def test_autre_societe_introuvable(self):
        autre = Company.objects.create(nom='SAV D8 B', slug='sav-d8-b')
        chef = self._compte('d8_autre', autre, 'Chef technique', [
            'sav_voir', 'sav_gerer', 'equipement_gerer'])
        for url in (f'/api/django/sav/contrats-maintenance/{self.contrat.pk}/',
                    f'/api/django/sav/warranty-claims/{self.rma.pk}/'):
            self.assertEqual(auth(chef).get(url).status_code, 404, url)
            reponse = auth(chef).patch(url, {}, format='json')
            self.assertEqual(reponse.status_code, 404, url)
