"""ACHT1002 — ``GET chantiers/{id}/argent/`` : vendu, encaissé, reste et
prochaine échéance pour qui voit les ventes ; ``cout`` au seul Directeur qui
voit les prix d'achat ; refus en clair au technicien ; 404 hors société.

Run :
    python manage.py test apps.installations.tests_argent_chantier -v2
"""
import itertools
import json
from decimal import Decimal
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client, Lead
from apps.installations.models import Installation
from apps.installations.services import create_installation_from_devis
from apps.roles.models import Role
from apps.stock.models import Produit
from apps.ventes.models import Devis

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_argent.json').read_text(encoding='utf-8'))


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _company():
    from authentication.models import Company
    n = next(_seq)
    return Company.objects.create(slug=f'acht1002-{n}', nom=f'ACHT1002 {n}')


class ArgentChantierTests(TestCase):
    def setUp(self):
        self.company = _company()
        call_command('init_roles', verbosity=0)
        self.directeur = self._user('Directeur')
        self.admin = self._user('Administrateur')
        self.commercial = self._user('Commercial')
        self.technicien = self._user('Technicien')
        n = next(_seq)
        client = Client.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef',
            email=f'acht1002-{n}@example.invalid')
        lead = Lead.objects.create(
            company=self.company, nom='Bennani', prenom='Youssef', stage='SIGNED')
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-1002-{n}', client=client,
            lead=lead, statut=Devis.Statut.ACCEPTE, taux_tva=Decimal('20'),
            created_by=self.commercial)
        self.inst, _ = create_installation_from_devis(devis, self.directeur, self.company)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku=f'PAN-1002-{n}',
            prix_vente=Decimal('1500'), prix_achat=Decimal('1000'), quantite_stock=0)
        Installation.objects.filter(pk=self.inst.pk).update(
            technicien_responsable=self.technicien,
            bom=[{'produit_id': produit.id, 'designation': 'Panneau', 'quantite': 3}])
        self.inst.refresh_from_db()

    def _user(self, nom):
        return User.objects.create_user(
            username=f'acht1002-{next(_seq)}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def _argent(self, user, inst=None):
        return _auth(user).get(f'{BASE}{(inst or self.inst).id}/argent/')

    def test_directeur_voit_le_cout(self):
        r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple']))
        self.assertEqual(set(r.data['cout']), set(CONTRAT['exemple']['cout']))
        self.assertEqual(r.data['cout']['prevu'], '3000.00')
        self.assertIsNone(r.data['cout']['depense'])  # rien consommé, rien sorti
        self.assertIsNone(r.data['cout']['source'])
        self.assertIsInstance(r.data['vendu_ttc'], str)

    def test_lot3_forme_prochaine_echeance_et_cout(self):
        """ACHT1510 (contrat du lot 3) — la prochaine échéance porte son
        pourcentage, ``cout`` dit d'où vient « dépensé à ce jour »."""
        from unittest import mock
        etat = {'prix_convenu_ttc': '62000.00', 'paye_ttc': '18600.00',
                'reste_a_payer_ttc': '43400.00'}
        tranche = {'cle': 'materiel', 'libelle': '40 % à la livraison du matériel',
                   'montant_ttc': '24800.00'}
        with mock.patch('apps.ventes.selectors.etat_vente', return_value=etat), \
                mock.patch('apps.ventes.selectors.prochaine_tranche_a_emettre',
                           return_value=tranche):
            r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        attendu = CONTRAT['exemple']
        self.assertEqual(set(r.data), set(attendu))
        self.assertEqual(set(r.data['prochaine_echeance']), set(attendu['prochaine_echeance']))
        self.assertEqual(r.data['prochaine_echeance']['pourcentage'], 40)
        self.assertEqual(set(r.data['cout']), set(attendu['cout']))

    def _depense(self):
        cout = self._argent(self.directeur).data['cout']
        return cout['depense'], cout['source']

    def _article(self, prix_achat):
        n = next(_seq)
        return Produit.objects.create(
            company=self.company, nom=f'Article {n}', sku=f'ART-1510-{n}',
            prix_vente=Decimal('100'), prix_achat=Decimal(prix_achat), quantite_stock=0)

    def _sortir(self, produit_id, quantite, note=''):
        """Une sortie de stock sous la référence du chantier."""
        from apps.stock.models import MouvementStock
        MouvementStock.objects.create(
            company=self.company, produit_id=produit_id,
            type_mouvement=MouvementStock.TypeMouvement.SORTIE, quantite=quantite,
            quantite_avant=quantite, quantite_apres=0,
            reference=self.inst.reference, note=note)

    def _consommer(self, *lignes):
        """Une consommation VALIDÉE : ``(produit_id ou None, quantité utilisée)``."""
        from .models import ConsommationLigne, Intervention, MaterielConsommation
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE)
        conso = MaterielConsommation.objects.create(
            company=self.company, intervention=pose, valide=True)
        for produit_id, quantite in lignes:
            ConsommationLigne.objects.create(
                company=self.company, consommation=conso, produit_id=produit_id,
                designation='Article', quantite_utilisee=Decimal(quantite))

    def test_acht1510_consommation_toute_chiffree_total_exact(self):
        """2 x 1 000 + 3 x 12,50 ; une ligne non utilisée ne coûte rien."""
        panneau = self.inst.bom[0]['produit_id']
        self._consommer((panneau, '2'), (self._article('12.50').id, '3'), (None, '0'))
        self.assertEqual(self._depense(), ('2037.50', 'consommation_validee'))

    def test_acht1510_consommation_avec_article_sans_prix_null(self):
        """Ni total partiel, ni repli sur le matériel sorti (chiffrable ici)."""
        panneau = self.inst.bom[0]['produit_id']
        self._sortir(panneau, 2)
        self.assertEqual(self._depense(), ('2000.00', 'materiel_sorti'))
        self._consommer((panneau, '2'), (self._article('0').id, '1'))
        self.assertEqual(self._depense(), (None, None))

    def test_acht1510_consommation_avec_ligne_hors_catalogue_null(self):
        panneau = self.inst.bom[0]['produit_id']
        self._sortir(panneau, 2)
        self._consommer((panneau, '2'), (None, '1'))
        self.assertEqual(self._depense(), (None, None))

    def test_acht1510_materiel_sorti_tout_chiffre_hors_nomenclature_compris(self):
        self._sortir(self.inst.bom[0]['produit_id'], 2)
        self._sortir(self._article('12.50').id, 4)
        self.assertEqual(self._depense(), ('2050.00', 'materiel_sorti'))

    def test_acht1510_materiel_sorti_avec_article_sans_prix_null(self):
        """Article prévu ou hors nomenclature : même règle."""
        panneau = self.inst.bom[0]['produit_id']
        self._sortir(panneau, 2)
        hors_nomenclature = self._article('0')
        self._sortir(hors_nomenclature.id, 1)
        self.assertEqual(self._depense(), (None, None))
        Produit.objects.filter(pk=hors_nomenclature.pk).update(prix_achat=5)
        self.assertEqual(self._depense(), ('2005.00', 'materiel_sorti'))
        Produit.objects.filter(pk=panneau).update(prix_achat=0)
        self.assertEqual(self._depense(), (None, None))

    def test_acht1510_materiel_sorti_chantier_sans_devis(self):
        """Sans devis, la sortie au passage « Installé » suit la même règle, et
        le compte reste celui de l'écran Matériel."""
        from .argent_chantier import _quantites_sorties
        from .selectors import quantites_deja_sorties_chantier
        from .services import _note_consommation_n14
        Installation.objects.filter(pk=self.inst.pk).update(devis=None)
        self.inst.refresh_from_db()
        panneau, note = self.inst.bom[0]['produit_id'], _note_consommation_n14(self.inst)
        self._sortir(panneau, 3, note)
        self.assertEqual(self._depense(), ('3000.00', 'materiel_sorti'))
        hors_nomenclature = self._article('0')
        self._sortir(hors_nomenclature.id, 1, note)
        self.assertEqual(self._depense(), (None, None))
        sorties = _quantites_sorties(self.inst)
        self.assertEqual(sorties, {panneau: 3, hors_nomenclature.id: 1})
        self.assertEqual(
            sorties, quantites_deja_sorties_chantier(self.inst, list(sorties)))

    def _vendre(self, prix_ht):
        """Le devis du chantier vaut ``prix_ht`` HT, échéancier 30 / 40 / 30."""
        from apps.ventes.models import LigneDevis
        devis = self.inst.devis
        Devis.objects.filter(pk=devis.pk).update(echeancier=[
            {'libelle': 'Acompte', 'type': 'acompte', 'pct_or_montant': 30},
            {'libelle': 'Livraison du matériel', 'type': 'materiel', 'pct_or_montant': 40},
            {'libelle': 'Solde', 'type': 'solde', 'pct_or_montant': 30}])
        LigneDevis.objects.create(
            devis=devis, produit=self._article('0'), designation='Installation solaire',
            quantite=Decimal('1'), prix_unitaire=Decimal(prix_ht))

    def _payer_tranche(self, cle, nature, ttc):
        """La facture payée d'une tranche, telle que le fil la raconte."""
        from apps.ventes.models import Facture, Paiement
        ttc = Decimal(ttc)
        ht = (ttc / Decimal('1.2')).quantize(Decimal('0.01'))
        facture = Facture.objects.create(
            company=self.company, devis=self.inst.devis, client=self.inst.devis.client,
            type_facture=nature, statut=Facture.Statut.PAYEE, cle_tranche=cle,
            reference=f'FAC-F2-{next(_seq)}', taux_tva=Decimal('20'), montant_ht=ht,
            montant_tva=ttc - ht, montant_ttc=ttc)
        Paiement.objects.create(
            company=self.company, facture=facture, montant=ttc,
            date_paiement=facture.date_emission, mode='virement')

    def _acompte_de_la_fiche(self, user):
        r = _auth(user).get(f'{BASE}{self.inst.pk}/')
        self.assertEqual(r.status_code, 200, r.data)
        return next(p for p in r.data['pret_a_poser']['points'] if p['cle'] == 'acompte')

    def _argent_servi(self):
        r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['acompte_ttc'], r.data['acompte_recu'], r.data['encaisse_ttc']

    def _deux_paiements(self, prix_ht, acompte, livraison, encaisse):
        """Tour 5, F-2 — ROUGE sans la correction : « Acompte reçu » affichait
        le total encaissé dès le deuxième paiement."""
        self._vendre(prix_ht)
        self.assertEqual(self._argent_servi(), (acompte, False, '0.00'))
        self.assertIsNone(self._acompte_de_la_fiche(self.directeur)['valeur'])
        self._payer_tranche('acompte', 'acompte', acompte)
        self.assertEqual(self._argent_servi(), (acompte, True, acompte))
        self._payer_tranche('materiel', 'intermediaire', livraison)
        self.assertEqual(self._argent_servi(), (acompte, True, encaisse))
        point = self._acompte_de_la_fiche(self.directeur)
        self.assertEqual((point['ok'], point['valeur']), (True, acompte))
        # Le Technicien lit que l'acompte est reçu, jamais un montant.
        point = self._acompte_de_la_fiche(self.technicien)
        self.assertEqual((point['ok'], point['valeur']), (True, None))
        self.assertEqual(self._argent(self.technicien).status_code, 403)

    def test_f2_chantier_75_acompte_24300_encaisse_56700(self):
        self._deux_paiements('67500', '24300.00', '32400.00', '56700.00')

    def test_f2_chantier_76_acompte_21000_encaisse_49000(self):
        self._deux_paiements('58333.33', '21000.00', '28000.00', '49000.00')

    def _prochaine_echeance(self):
        r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        echeance = r.data['prochaine_echeance']
        return echeance and (echeance['libelle'], echeance['pourcentage'],
                             echeance['montant_ttc'], echeance['a_facturer'])

    def test_l5_defaut_b_acompte_en_brouillon_reste_la_prochaine_echeance(self):
        """Un acompte seulement en brouillon n'est pas passé : l'écran ne saute
        pas à la livraison. Émis, il laisse la place à la tranche suivante."""
        from apps.ventes.models import Facture
        self._vendre('50000')
        acompte = ('Acompte', 30, '18000.00', True)
        self.assertEqual(self._prochaine_echeance(), acompte)
        brouillon = Facture.objects.create(
            company=self.company, devis=self.inst.devis, client=self.inst.devis.client,
            type_facture='acompte', statut=Facture.Statut.BROUILLON, cle_tranche='acompte',
            reference=f'FAC-B-{next(_seq)}', taux_tva=Decimal('20'),
            montant_ht=Decimal('15000'), montant_tva=Decimal('3000'),
            montant_ttc=Decimal('18000'))
        self.assertEqual(self._prochaine_echeance(), acompte)
        self.assertEqual(self._argent_servi(), ('18000.00', False, '0.00'))
        Facture.objects.filter(pk=brouillon.pk).update(statut=Facture.Statut.EMISE)
        self.assertEqual(self._prochaine_echeance(),
                         ('Livraison du matériel', 40, '24000.00', True))

    def _brouillon(self, cle, nature, ttc):
        from apps.ventes.models import Facture
        ttc = Decimal(ttc)
        ht = (ttc / Decimal('1.2')).quantize(Decimal('0.01'))
        return Facture.objects.create(
            company=self.company, devis=self.inst.devis, client=self.inst.devis.client,
            type_facture=nature, statut=Facture.Statut.BROUILLON, cle_tranche=cle,
            reference=f'FAC-D5-{next(_seq)}', taux_tva=Decimal('20'),
            montant_ht=ht, montant_tva=ttc - ht, montant_ttc=ttc)

    def _part_et_ecart(self):
        r = self._argent(self.directeur)
        self.assertEqual(r.status_code, 200, r.data)
        echeance = r.data['prochaine_echeance']
        return echeance['pourcentage'], echeance['brouillon_a_mettre_a_jour']

    def test_devis_releve_apres_le_brouillon_garde_le_pourcentage_convenu(self):
        """ROUGE sans la correction : 27 000 de brouillon sur un devis passé à
        910 000 se lisait « 3 % d'acompte » ; l'échéancier dit 30 %."""
        self._vendre('75000')
        self._brouillon('acompte', 'acompte', '27000')
        self.assertEqual(self._part_et_ecart(), (30, False))
        self.inst.devis.lignes.filter(designation='Installation solaire').update(
            prix_unitaire=Decimal('758333.33'))
        self.assertEqual(self._part_et_ecart(), (30, True))

    def test_solde_de_rattrapage_en_brouillon_est_a_jour(self):
        """Le solde rattrape une livraison facturée sous sa part : son
        brouillon suit bien le devis, rien n'est à mettre à jour."""
        self._vendre('50000')
        self._payer_tranche('acompte', 'acompte', '18000')
        self._payer_tranche('materiel', 'intermediaire', '20000')
        self._brouillon('solde', 'solde', '22000')
        self.assertEqual(self._part_et_ecart(), (30, False))

    def test_directeur_sans_prix_achat_voir_sans_cout(self):
        role = self.directeur.role
        role.permissions = [p for p in role.permissions if p != 'prix_achat_voir']
        role.save(update_fields=['permissions'])
        r = self._argent(User.objects.get(pk=self.directeur.pk))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertNotIn('cout', r.data)

    def test_cout_prix_d_achat_et_marge_au_directeur_seul(self):
        """Décision du fondateur (25/12/2026) : le Directeur garde le coût, les
        prix d'achat et la marge du chantier ; aucun autre profil ne les lit,
        ni sur la fiche ni par la synthèse. Défaut attrapé : l'Administrateur
        lisait prix d'achat et marge par ``cout/``."""
        fiche = f'{BASE}{self.inst.id}/'
        r = _auth(self.directeur).get(f'{fiche}cout/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['materiel']['lignes_prevu'][0]['prix_achat'], 1000.0)
        self.assertIn('marge', r.data)
        self.assertEqual(self._argent(self.directeur).data['cout']['prevu'], '3000.00')
        for nom in ('Administrateur', 'Responsable', 'Commercial responsable',
                    'Commercial', 'Technicien responsable', 'Technicien'):
            compte = _auth(self._user(nom))
            with self.subTest(role=nom, route='cout/'):
                self.assertIn(compte.get(f'{fiche}cout/').status_code, (403, 404))
            for route in ('', 'argent/', 'materiel/', 'fil/'):
                lu = json.dumps(getattr(compte.get(f'{fiche}{route}'), 'data', None), default=str)
                with self.subTest(role=nom, route=route):
                    for interdit in ('prix_achat', '"marge', '"cout"', '"cout_', '3000.00'):
                        self.assertNotIn(interdit, lu)

    def test_aucun_pdf_du_chantier_ne_porte_le_cout(self):
        """Même tiré par le Directeur : ni coût, ni prix d'achat, ni marge."""
        from apps.documents import builders
        rendus = []

        def capter(html, *a, **k):
            rendus.append(html if isinstance(html, str) else str(html))
            return b'%PDF-test'
        with mock.patch.object(builders, '_html_to_pdf', side_effect=capter):
            for generer in (builders.generate_pv_reception, builders.generate_bon_livraison):
                generer(self.inst)
        self.assertEqual(len(rendus), 2)
        for html in rendus:
            for interdit in ('prix_achat', 'arge brute', 'oût prévu', 'dépensé', '3000.00', '3 000,00', '1 000,00'):
                self.assertNotIn(interdit, html)

    def test_administrateur_sans_cout(self):
        r = self._argent(self.admin)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), set(CONTRAT['exemple_sans_cout_pour_non_directeur']))
        self.assertNotIn('cout', r.data)

    def test_commercial_refuse_lecture_restreinte_a_l_etat(self):
        # ACHT1427 — Décision fondateur 19/12/2026 : aucun montant au Commercial,
        # même avec ses droits ventes ; il ne lit que l'état du chantier.
        r = self._argent(self.commercial)
        self.assertEqual(r.status_code, 403)
        for cle in ('vendu_ttc', 'encaisse_ttc', 'reste_ttc', 'cout'):
            self.assertNotIn(cle, r.data)

    def test_technicien_refus_en_clair(self):
        r = self._argent(self.technicien)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data['detail'], CONTRAT['exemple_technicien_refus']['detail'])
        self.assertNotIn('vendu_ttc', r.data)

    def test_autre_societe_404(self):
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1002-x-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        self.assertEqual(self._argent(intrus).status_code, 404)

    def test_sans_devis_toutes_les_valeurs_null(self):
        Installation.objects.filter(pk=self.inst.pk).update(devis=None)
        r = self._argent(self.admin)
        self.assertEqual(r.status_code, 200, r.data)
        attendu = CONTRAT['exemple_sans_devis']
        self.assertEqual(set(r.data), set(attendu))
        for cle in ('vendu_ttc', 'encaisse_ttc', 'reste_ttc', 'prochaine_echeance'):
            self.assertIsNone(r.data[cle])


# ---------------------------------------------------------------------------
# CRITIQUE-SERVEUR B1 — les sept lectures greffées (argent, fil, materiel,
# planning_semaine, suivi_client, synthese, aujourdhui) passent par la liste
# UNIQUE ``LectureDuModule`` de ``InstallationViewSet.get_permissions`` ; qui
# lit quoi, rôle par rôle (Directeur, Administrateur, Commercial, Technicien,
# autre société).
# ---------------------------------------------------------------------------
_ROUTES = {
    'argent': 'argent', 'fil': 'fil', 'suivi_client': 'suivi-client',
    'documents_vente': 'documents-vente',  # D-CHL5-47
    'materiel': 'materiel', 'planning_semaine': 'planning-semaine',
    'synthese': 'synthese', 'aujourdhui': 'aujourdhui',
    'reception': 'reception',  # lot 3 — ACHT1507 / 1508 / 1509
}
_DETAIL = {'argent', 'fil', 'suivi_client', 'documents_vente', 'reception'}
_RECEPTION = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                         / 'chantier_reception.json').read_text(encoding='utf-8'))
_RETIRER = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                       / 'chantier_reserve_retirer.json').read_text(encoding='utf-8'))
_MODIFIER = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                        / 'chantier_reserve_modifier.json').read_text(encoding='utf-8'))
_MATERIEL = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                        / 'chantiers_materiel.json').read_text(encoding='utf-8'))


def _cles_montant(o, chemin=''):
    """Chemins des montants de vente servis NON nuls (clé ``*_ttc``,
    ``montant*``, ``vendu*``, ``encaisse*``, ``a_encaisser*``)."""
    if isinstance(o, dict):
        for k, v in o.items():
            bas = str(k).lower()
            if (bas.endswith('_ttc') or bas.startswith(('montant', 'vendu', 'encaisse', 'a_encaisser'))) \
                    and v is not None:
                yield f'{chemin}.{k}'
            yield from _cles_montant(v, f'{chemin}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from _cles_montant(v, f'{chemin}[{i}]')


class LecturesGreffeesParRoleTests(TestCase):
    setUp = ArgentChantierTests.setUp
    _user = ArgentChantierTests._user

    def _get(self, user, action):
        route = _ROUTES[action]
        url = f'{BASE}{self.inst.id}/{route}/' if action in _DETAIL else f'{BASE}{route}/'
        return _auth(user).get(url)

    def test_garde_chaque_lecture_greffee_a_lecture_du_module(self):
        """Toute ``@action`` des mixins de lecture est dans la liste unique ;
        un mixin ne porte plus son propre ``get_permissions`` (code mort) ; la
        garde explicite de chaque ``@action`` (cliquet YRBAC4) est la MÊME
        ``LectureDuModule`` — aucun second octroi qui divergerait."""
        from types import SimpleNamespace

        from authentication.permissions import LectureDuModule
        from apps.installations.views.chantier_fiche import ChantierFicheMixin
        from apps.installations.views.chantier_synthese import ChantierSyntheseMixin
        from apps.installations.views.installation import InstallationViewSet
        greffees = {nom for mixin in (ChantierFicheMixin, ChantierSyntheseMixin)
                    for nom, f in vars(mixin).items() if hasattr(f, 'mapping')}
        self.assertEqual(greffees, set(_ROUTES))
        for mixin in (ChantierFicheMixin, ChantierSyntheseMixin):
            self.assertNotIn('get_permissions', vars(mixin))
            for nom, f in vars(mixin).items():
                if hasattr(f, 'mapping'):
                    self.assertEqual(f.kwargs.get('permission_classes'),
                                     [LectureDuModule], nom)
        for action in sorted(greffees):
            vue = InstallationViewSet()
            vue.action = action
            vue.request = SimpleNamespace(method='GET', user=self.technicien)
            # ACHT1427 — la garde de l'état est posée dans check_permissions.
            self.assertEqual([type(p) for p in vue.get_permissions()],
                             [LectureDuModule], action)

    def test_directeur_et_administrateur_lisent_les_sept(self):
        for user in (self.directeur, self.admin):
            for action in _ROUTES:
                with self.subTest(role=user.role.nom, action=action):
                    r = self._get(user, action)
                    self.assertEqual(r.status_code, 200, (action, getattr(r, 'data', None)))
            self.assertEqual(set(self._get(user, 'materiel').data),
                             set(_MATERIEL['exemple']))

    def test_commercial_refuse_sur_les_sept_lecture_restreinte_a_l_etat(self):
        # ACHT1427 — Décision fondateur 19/12/2026 : le Commercial lit l'état
        # (liste, détail) seulement ; les sept lectures greffées → 403.
        # D-CHL5-10 (23/12/2026) : « Matériel » lui sert « à charger » seulement.
        for action in set(_ROUTES) - {'materiel'}:
            with self.subTest(action=action):
                r = self._get(self.commercial, action)
                self.assertEqual(r.status_code, 403, (action, getattr(r, 'data', None)))
        r = self._get(self.commercial, 'materiel')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(set(r.data), {'date', 'a_charger'})

    def test_technicien_aucun_montant_de_vente_et_argent_refuse_en_clair(self):
        from apps.installations.argent_chantier import MESSAGE_REFUS
        r = self._get(self.technicien, 'argent')
        self.assertEqual(r.status_code, 403)
        self.assertEqual(str(r.data['detail']), MESSAGE_REFUS)
        for action in set(_ROUTES) - {'argent'}:
            with self.subTest(action=action):
                r = self._get(self.technicien, action)
                self.assertEqual(r.status_code, 200, (action, getattr(r, 'data', None)))
                self.assertEqual(list(_cles_montant(r.data)), [], action)
                self.assertNotRegex(json.dumps(r.data, default=str), r'\d DH\b')
        self.assertNotIn('a_encaisser', self._get(self.technicien, 'synthese').data)
        self.assertNotIn('a_encaisser', self._get(self.technicien, 'aujourdhui').data['synthese'])
        # ACHT1320 : « le technicien ⇒ ``a_charger`` seulement ».
        materiel = self._get(self.technicien, 'materiel').data
        self.assertEqual(set(materiel), {'date', 'a_charger'})
        self.assertEqual(set(materiel['a_charger']), set(_MATERIEL['exemple']['a_charger']))
        # ACHT1330 : le planning n'a aucun montant ; le technicien le lit.
        planning = self._get(self.technicien, 'planning_semaine').data
        self.assertIn(self.inst.id, [p['installation_id'] for p in planning['a_placer']])

    def test_autre_societe_404_sur_la_fiche_et_rien_dans_les_listes(self):
        autre = _company()
        call_command('init_roles', verbosity=0)
        intrus = User.objects.create_user(
            username=f'acht1002-y-{next(_seq)}', password='x', company=autre,
            role=Role.objects.get(company=autre, nom='Directeur'))
        for action in _ROUTES:
            with self.subTest(action=action):
                r = self._get(intrus, action)
                if action in _DETAIL:
                    self.assertEqual(r.status_code, 404)
                else:
                    self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
                    self.assertNotIn(self.inst.reference, json.dumps(r.data, default=str))


class ReceptionChantierTests(TestCase):
    """Lot 3 — ``GET chantiers/{id}/reception/`` (contrat
    ``contract_samples/chantier_reception.json``) : date de pose et équipe
    (ACHT1507), signature après signature (ACHT1508), photo et mémo des
    réserves (ACHT1509)."""
    setUp = ArgentChantierTests.setUp
    _user = ArgentChantierTests._user

    def _reception(self, user=None):
        r = _auth(user or self.directeur).get(f'{BASE}{self.inst.id}/reception/')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        return r.data

    def test_forme_du_contrat_avant_signature(self):
        data = self._reception()
        self.assertEqual(set(data), set(_RECEPTION['exemple']))
        self.assertEqual(set(data), set(_RECEPTION['exemple_avant_signature']))
        self.assertEqual(data['installation'], self.inst.id)
        self.assertIsNone(data['signature'])
        self.assertEqual(data['reserves'], [])

    def _pose(self, **champs):
        from .models import Intervention
        return Intervention.objects.create(
            company=self.company, installation=self.inst,
            type_intervention=Intervention.Type.POSE, **champs)

    def test_acht1507_date_de_pose_unique_et_equipe(self):
        """La date servie est celle de l'intervention de pose (règle unique),
        pas la date prévue du chantier ; l'équipe, à défaut le technicien par
        son nom — jamais son identifiant."""
        import datetime
        from core.dates import aujourd_hui_local
        from .models import Equipe
        jour = aujourd_hui_local()
        self.inst.date_pose_prevue = jour + datetime.timedelta(days=30)
        self.inst.save(update_fields=['date_pose_prevue'])
        self.technicien.first_name, self.technicien.last_name = 'Youssef', 'Alami'
        self.technicien.save(update_fields=['first_name', 'last_name'])
        pose = self._pose(date_prevue=jour, technicien=self.technicien)
        data = self._reception()
        self.assertEqual(data['date_pose'], jour.isoformat())
        self.assertEqual(data['equipe_nom'], 'Youssef Alami')
        pose.equipe_ref = Equipe.objects.create(company=self.company, nom='Équipe Youssef')
        pose.save(update_fields=['equipe_ref'])
        self.assertEqual(self._reception()['equipe_nom'], 'Équipe Youssef')

    def test_acht1507_sans_source_null(self):
        self.inst.date_pose_prevue = self.inst.date_pose_fin_prevue = None
        self.inst.save(update_fields=['date_pose_prevue', 'date_pose_fin_prevue'])
        data = self._reception()
        self.assertEqual((data['date_pose'], data['date_pose_fin'], data['equipe_nom']),
                         (None, None, None))

    TRACE = 'data:image/png;base64,iVBORw0KGgo='

    def test_acht1508_signature_du_pv_signe_servie_a_qui_lit_la_fiche(self):
        from django.apps import apps as registre
        from django.utils import timezone
        acte = registre.get_model('documents', 'ActeContractuel')
        pv, _ = acte.objects.get_or_create(
            company=self.company, chantier=self.inst, type='pv_reception')
        self.assertIsNone(self._reception()['signature'])
        acte.objects.filter(pk=pv.pk).update(
            statut='signe', signe_le=timezone.now(), signataire_nom='Omar Chraibi',
            signature_client=self.TRACE, mode_signature='sur_place')
        signature = self._reception()['signature']
        self.assertEqual(set(signature), set(_RECEPTION['exemple']['signature']))
        self.assertEqual(signature['image'], self.TRACE)
        self.assertEqual(signature['signataire_nom'], 'Omar Chraibi')
        self.assertEqual(signature['mode'], 'sur_place')
        r = _auth(self.commercial).get(f'{BASE}{self.inst.id}/reception/')
        self.assertEqual(r.status_code, 403)
        acte.objects.filter(pk=pv.pk).update(signature_client='', mode_signature='papier')
        signature = self._reception()['signature']
        self.assertIsNone(signature['image'])
        self.assertEqual(signature['mode'], 'papier')

    def test_acht1508_a_defaut_la_signature_posee_sur_le_chantier(self):
        from django.utils import timezone
        type(self.inst).objects.filter(pk=self.inst.pk).update(
            signature_client=self.TRACE, signataire_nom='Omar Chraibi',
            signe_le=timezone.now())
        signature = self._reception()['signature']
        self.assertEqual(signature['image'], self.TRACE)
        self.assertEqual(signature['mode'], 'sur_place')

    def _piece(self, nom, mime):
        from django.contrib.contenttypes.models import ContentType
        from apps.records.models import Attachment
        return Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(self.inst),
            object_id=self.inst.id, file_key=f'test/{nom}', filename=nom, size=3, mime=mime)

    def test_acht1509_photo_et_memo_d_une_reserve(self):
        import datetime
        from .models import Reserve, VoiceMemo
        pose = self._pose(date_prevue=datetime.date(2026, 12, 23))
        memo = VoiceMemo.objects.create(
            company=self.company, intervention=pose, cible='reserve',
            audio=self._piece('note.webm', 'audio/webm'),
            transcript='Non transcrit — service non configuré')
        photo = self._piece('goulotte.jpg', 'image/jpeg')
        reserve = Reserve.objects.create(company=self.company, intervention=pose,
                                         description='Goulotte à refixer', photo=photo, memo=memo)
        base = f'/api/django/installations/chantiers/{self.inst.id}/reserves/{reserve.id}'
        ligne = self._reception()['reserves'][0]
        self.assertEqual(ligne['intervention'], pose.id)
        self.assertEqual(ligne['photo'], {
            'id': photo.id, 'nom': 'goulotte.jpg',
            'url': f'{base}/photo/fichier/'})
        self.assertEqual(ligne['memo'], {
            'id': memo.id, 'transcription': None, 'audio_reserve': False,
            'url': f'{base}/memos/{memo.id}/fichier/'})
        VoiceMemo.objects.filter(pk=memo.pk).update(audio=None, transcript='La goulotte se décolle.')
        ligne = self._reception()['reserves'][0]
        self.assertEqual(ligne['memo'], {
            'id': memo.id, 'url': None, 'audio_reserve': False,
            'transcription': 'La goulotte se décolle.'})

    def test_acht1509_joindre_une_photo_du_chantier_a_une_reserve(self):
        reserve = self._reserve()
        photo = self._piece('goulotte.jpg', 'image/jpeg')
        notice = self._piece('notice.pdf', 'application/pdf')
        url = f'{BASE}{self.inst.id}/reserves/{reserve.id}/photo/'

        def joindre(user, corps):
            return _auth(user).post(url, corps, format='json')
        self.assertEqual(joindre(self.commercial, {'photo': photo.id}).status_code, 403)
        self.assertEqual(joindre(self.directeur, {}).status_code, 400)
        self.assertEqual(joindre(self.directeur, {'photo': notice.id}).status_code, 409)
        r = joindre(self.technicien, {'photo': photo.id})
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(set(r.data), set(_RECEPTION['exemple']['reserves'][0]))
        self.assertEqual(r.data['photo']['id'], photo.id)
        self.assertIsNone(r.data['intervention'])

    def test_acht1509_nombre_de_requetes_constant(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        from .models import Reserve
        from .selectors_recette import reserves_de_reception

        def requetes():
            with CaptureQueriesContext(connection) as ctx:
                reserves_de_reception(self.inst)
            return len(ctx)
        Reserve.objects.create(company=self.company, installation=self.inst, description='A',
                               photo=self._piece('a.jpg', 'image/jpeg'))
        avant = requetes()
        for i in range(4):
            Reserve.objects.create(company=self.company, installation=self.inst,
                                   description=f'B{i}', photo=self._piece(f'{i}.jpg', 'image/jpeg'))
        self.assertEqual(requetes(), avant)

    def test_acht1528_forme_d_une_reserve_et_du_retrait(self):
        """Contrat du retrait : chaque ligne porte ``retrait`` (``null`` en
        vigueur) ; la route d'écriture rend la MÊME ligne ; l'écran sait s'il
        peut proposer le geste (``peut_retirer_reserve``)."""
        from .models import Reserve
        Reserve.objects.create(company=self.company, installation=self.inst,
                               description='Goulotte à refixer', origine='reception')
        data = self._reception()
        modele = _RECEPTION['exemple']['reserves']
        self.assertEqual(set(data['reserves'][0]), set(modele[0]))
        self.assertEqual(set(modele[0]), set(_RETIRER['exemple']))
        self.assertEqual(set(_RETIRER['exemple']['retrait']), {'le', 'par', 'motif'})
        self.assertIsNone(data['reserves'][0]['retrait'])
        self.assertIs(data['peut_retirer_reserve'], True)

    def _reserve(self, texte='Rayure sur le cadre'):
        from .models import Reserve
        return Reserve.objects.create(company=self.company, installation=self.inst,
                                      description=texte, origine='reception')

    def _retirer(self, user, reserve, motif='Saisie en double', **entetes):
        corps = {} if motif is None else {'motif': motif}
        return _auth(user).post(f'{BASE}{self.inst.id}/reserves/{reserve.id}/retirer/',
                                corps, format='json', **entetes)

    def _signer_le_pv(self):
        from django.apps import apps as registre
        from django.utils import timezone
        acte = registre.get_model('documents', 'ActeContractuel')
        pv, _ = acte.objects.get_or_create(
            company=self.company, chantier=self.inst, type='pv_reception')
        acte.objects.filter(pk=pv.pk).update(statut='signe', signe_le=timezone.now())

    def test_acht1528_retrait_marque_jamais_efface(self):
        """ROUGE tant que le lot srv-terrain n'a pas livré ``retiree_le``,
        ``retiree_par`` et ``motif_retrait``."""
        self.directeur.first_name, self.directeur.last_name = 'Nadia', 'Berrada'
        self.directeur.save(update_fields=['first_name', 'last_name'])
        reserve = self._reserve()
        r = self._retirer(self.directeur, reserve)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(set(r.data), set(_RETIRER['exemple']))
        self.assertEqual(r.data['retrait']['par'], 'Nadia Berrada')
        self.assertEqual(r.data['retrait']['motif'], 'Saisie en double')
        self.assertEqual([x['id'] for x in self._reception()['reserves']], [reserve.id])
        self.assertTrue(self.inst.activites.filter(
            kind='note', user=self.directeur, body__contains='Réserve retirée').exists())
        self.assertEqual(self._retirer(self.directeur, reserve).status_code, 409)

    def test_acht1528_motif_obligatoire_et_court(self):
        reserve = self._reserve()
        for motif in (None, '', '   ', 'x' * 201):
            with self.subTest(motif=motif):
                r = self._retirer(self.directeur, reserve, motif)
                self.assertEqual(r.status_code, 400)
                self.assertIn('motif', r.data)

    def test_pv_signe_servi_est_celui_que_lit_le_refus_de_modifier(self):
        """Faux ⇔ l'équipe modifie encore ; vrai ⇔ la route lui répond 409."""
        reserve = self._reserve()
        for signe, statut in ((False, 200), (True, 409)):
            with self.subTest(signe=signe):
                if signe:
                    self._signer_le_pv()
                self.assertIs(self._reception(self.directeur)['pv_signe'], signe)
                r = _auth(self._user('Responsable')).post(
                    f'{BASE}{self.inst.id}/reserves/{reserve.id}/modifier/',
                    {'description': f'Rayure au panneau {statut}'}, format='json')
                self.assertEqual(r.status_code, statut, getattr(r, 'data', None))

    def test_acht1528_technicien_et_commercial_ne_retirent_pas(self):
        reserve = self._reserve()
        self.inst.technicien_responsable = self.technicien
        self.inst.save(update_fields=['technicien_responsable'])
        for user in (self.technicien, self.commercial):
            with self.subTest(role=user.role.nom):
                self.assertEqual(self._retirer(user, reserve).status_code, 403)
        self.assertIs(self._reception(self.technicien)['peut_retirer_reserve'], False)
        # P410-04 — le droit servi pour « Lever » est celui que la route
        # applique : le Technicien du chantier porte ``installation_gerer``,
        # la route l'accepte, l'écran le lui offre.
        self.assertIs(self._reception(self.technicien)['peut_lever_reserve'], True)

    def test_p411_02_ajouter_et_lever_servis_sont_ceux_que_les_routes_acceptent(self):
        """Drapeau faux ⇔ la route répond 403 ; vrai ⇔ elle accepte."""
        from .models import Installation
        for nom, attendu in (('Directeur', True), ('Responsable', True), ('Technicien', True), ('Admin Ventes', False)):
            with self.subTest(role=nom):
                user = self._user(nom)
                reserve = self._reserve()
                Installation.objects.filter(pk=self.inst.pk).update(created_by=user)  # à sa portée
                lu = self._reception(user)
                self.assertIs(lu['peut_ajouter_reserve'], attendu)
                self.assertIs(lu['peut_lever_reserve'], attendu)
                routes = f'{BASE}{self.inst.id}/reserves/'
                r = _auth(user).post(
                    routes, {'description': 'Goulotte à refixer', 'origine': 'reception'}, format='json')
                self.assertEqual(r.status_code, 201 if attendu else 403, getattr(r, 'data', None))
                r = _auth(user).post(f'{routes}{reserve.id}/lever/', {}, format='json')
                self.assertEqual(r.status_code, 200 if attendu else 403, getattr(r, 'data', None))

    def test_ajouter_et_lever_faux_pour_l_equipier_qui_lit_sans_ecrire(self):
        """L'équipier lit la réception par son équipe ; les deux routes lui
        répondent 404 (portée d'écriture) : les deux droits servis sont faux.
        Échoue si seule la garde (403) est jugée. Le responsable du chantier,
        même rôle, garde les deux."""
        import datetime
        from .models import Equipe, Installation
        equipe = Equipe.objects.create(company=self.company, nom='Équipe Réception')
        self._pose(date_prevue=datetime.date.today(), equipe_ref=equipe)
        reserve = self._reserve()
        routes = f'{BASE}{self.inst.id}/reserves/'
        corps = {'description': 'Goulotte à refixer', 'origine': 'reception'}
        for nom in ('Technicien', 'Technicien responsable'):
            with self.subTest(role=nom):
                user = self._user(nom)
                equipe.membres.add(user)
                lu = self._reception(user)
                self.assertIs(lu['peut_ajouter_reserve'], False)
                self.assertIs(lu['peut_lever_reserve'], False)
                api = _auth(user)
                # Rejeu du lot 4 : il lit aussi la liste des réserves elle-même.
                self.assertEqual(api.get(routes).status_code, 200)
                self.assertEqual(api.post(routes, corps, format='json').status_code, 404)
                self.assertEqual(api.post(
                    f'{routes}{reserve.id}/lever/', {}, format='json').status_code, 404)
                Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=user)
                lu = self._reception(user)
                self.assertIs(lu['peut_ajouter_reserve'], True)
                self.assertIs(lu['peut_lever_reserve'], True)
                self.assertEqual(api.post(routes, corps, format='json').status_code, 201)
                Installation.objects.filter(pk=self.inst.pk).update(technicien_responsable=None)

    def test_acht1528_apres_signature_le_directeur_seul_en_passe_outre(self):
        """ROUGE sans les champs du lot srv-terrain (voir plus haut)."""
        reserve = self._reserve()
        self._signer_le_pv()
        bureau = User.objects.create_user(
            username='bureau-acht1528', password='x', company=self.company,
            role_legacy=User.ROLE_RESPONSABLE)
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
        for user, entetes in ((bureau, {}), (bureau, entete), (self.directeur, {})):
            r = self._retirer(user, reserve, **entetes)
            self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
            self.assertIn('verrouillee', r.data)
        r = self._retirer(self.directeur, reserve, **entete)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))

    def _modifier(self, user, reserve, corps=None, **entetes):
        return _auth(user).post(f'{BASE}{self.inst.id}/reserves/{reserve.id}/modifier/',
                                _MODIFIER['corps'] if corps is None else corps, format='json', **entetes)

    def _notes_modifiees(self):
        return list(self.inst.activites.filter(body__startswith='Réserve modifiée')
                    .order_by('id').values_list('body', flat=True))

    def test_rc7_3_modifier_la_reserve_avec_trace(self):
        import datetime
        reserve = self._reserve()
        type(reserve).objects.filter(pk=reserve.pk).update(responsable='Équipe pose')
        r = self._modifier(self.directeur, reserve)
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(set(r.data), set(_MODIFIER['exemple']))
        reserve.refresh_from_db()
        self.assertEqual((reserve.description, reserve.bloquante, reserve.responsable, reserve.date_echeance),
                         ('Rayure sur le cadre du panneau 4', True, 'Karim', datetime.date(2027, 1, 8)))
        self.assertEqual((r.data['responsable'], r.data['date_echeance']), ('Karim', '2027-01-08'))
        attendu = ['Réserve modifiée : « Rayure sur le cadre » → « Rayure sur le cadre du panneau 4 », '
                   'devient bloquante, à lever avant le : sans date → 08/01/2027, '
                   'responsable : Équipe pose → Karim']
        self.assertEqual(self._notes_modifiees(), attendu)
        self.assertFalse(self.inst.activites.filter(body__startswith='Texte modifié').exists())
        # La même demande une deuxième fois ne change rien et n'écrit rien.
        self.assertEqual(self._modifier(self.directeur, reserve).status_code, 200)
        self.assertEqual(self._notes_modifiees(), attendu)
        # La gravité seule : la ligne dit de quelle réserve il s'agit, le reste ne bouge pas.
        self._modifier(self.directeur, reserve, {'description': reserve.description, 'bloquante': False})
        self.assertEqual(self._notes_modifiees()[1:],
                         ["Réserve modifiée : Rayure sur le cadre du panneau 4 n'est plus bloquante"])
        reserve.refresh_from_db()
        self.assertEqual((reserve.responsable, reserve.date_echeance), ('Karim', datetime.date(2027, 1, 8)))
        r = self._modifier(self.directeur, reserve, {
            'description': reserve.description, 'responsable': '', 'date_echeance': None})
        self.assertEqual((r.data['responsable'], r.data['date_echeance']), ('', None))

    def test_rc7_3_corps_refuse_400(self):
        reserve = self._reserve()
        for corps in ({}, {'description': '   '}, {'description': 12}, {'description': 'a\x00b'},
                      {'description': 'x', 'bloquante': 'true'}, {'description': 'x', 'date_echeance': '08/01/2027'},
                      {'description': 'x', 'responsable': 'a' * 121}):
            with self.subTest(corps=corps):
                self.assertEqual(self._modifier(self.directeur, reserve, corps).status_code, 400)

    def test_rc7_3_memes_droits_que_la_creation(self):
        from .models import Installation, Reserve
        self.inst.technicien_responsable = self.technicien
        self.inst.save(update_fields=['technicien_responsable'])
        for user in (self.directeur, self.technicien, self.commercial):
            with self.subTest(role=user.role.nom):
                creation = _auth(user).post(f'{BASE}{self.inst.id}/reserves/', {'description': 'Neuve'},
                                            format='json').status_code
                r = self._modifier(user, self._reserve())
                self.assertEqual(r.status_code, 200 if creation == 201 else creation)
        autre = Installation.objects.create(company=self.company, reference='CH-RC73-AUTRE',
                                            client=self.inst.client)
        ailleurs = Reserve.objects.create(company=self.company, installation=autre, description='Autre chantier')
        self.assertEqual(self._modifier(self.directeur, ailleurs).status_code, 404)

    def test_rc7_3_levee_ou_retiree_409_sauf_le_directeur(self):
        from django.utils import timezone
        from .models import Reserve
        bureau = User.objects.create_user(
            username='bureau-rc73', password='x', company=self.company, role_legacy=User.ROLE_RESPONSABLE)
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
        for etat, mot in (({'statut': Reserve.Statut.RESOLUE, 'resolue_le': timezone.now()}, 'levée'),
                          ({'retiree_le': timezone.now()}, 'retirée')):
            reserve = self._reserve()
            Reserve.objects.filter(pk=reserve.pk).update(**etat)
            with self.subTest(etat=mot):
                for user, entetes in ((bureau, {}), (bureau, entete), (self.directeur, {})):
                    r = self._modifier(user, reserve, **entetes)
                    self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
                    self.assertIn(f'Réserve {mot} le ', r.data['detail'])
                    self.assertIn('elle ne se modifie plus', r.data['detail'])
                reserve.refresh_from_db()
                self.assertEqual(reserve.description, 'Rayure sur le cadre')
                r = self._modifier(self.directeur, reserve, **entete)
                self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
                self.assertEqual(r.data['description'], _MODIFIER['corps']['description'])

    def test_rc7_3_pv_signe_seul_le_directeur_modifie(self):
        from core import passe_outre
        self.inst.technicien_responsable = self.technicien
        self.inst.save(update_fields=['technicien_responsable'])
        reserve = self._reserve()
        self.assertEqual(self._modifier(self.technicien, reserve).status_code, 200)
        self._signer_le_pv()
        corps, entete = {'description': 'Rayure légère', 'bloquante': False}, {
            'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
        for user, entetes in ((self.technicien, {}), (self.technicien, entete), (self.directeur, {})):
            r = self._modifier(user, reserve, corps, **entetes)
            self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
            self.assertIn('Le PV de réception est signé', str(r.data['verrouillee']))
            self.assertEqual(passe_outre.CLE in r.data, user == self.directeur)
        reserve.refresh_from_db()
        self.assertEqual((reserve.description, reserve.bloquante), (_MODIFIER['corps']['description'], True))
        r = self._modifier(self.directeur, reserve, corps, **entete)
        self.assertEqual((r.status_code, r.data.get('description')), (200, 'Rayure légère'))

    def test_rc7_3_pv_signe_meme_regle_depuis_l_intervention(self):
        from core import passe_outre
        from .models import Intervention, Reserve
        bureau = User.objects.create_user(
            username='bureau-rc73-iv', password='x', company=self.company, role_legacy=User.ROLE_RESPONSABLE)
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose', created_by=bureau)
        reserve = Reserve.objects.create(company=self.company, intervention=iv, description='Rayure')
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

        def envoi(user, texte, **entetes):
            return _auth(user).post(f'/api/django/installations/interventions/{iv.id}/modifier-reserve/',
                                    {'reserve': reserve.id, 'description': texte}, format='json', **entetes)
        self.assertEqual(envoi(bureau, 'Rayure légère').status_code, 200)
        self._signer_le_pv()
        for user, entetes in ((bureau, {}), (bureau, entete), (self.directeur, {})):
            r = envoi(user, 'Autre', **entetes)
            self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
            self.assertIn('Le PV de réception est signé', str(r.data['verrouillee']))
            self.assertEqual(passe_outre.CLE in r.data, user == self.directeur)
        reserve.refresh_from_db()
        self.assertEqual(reserve.description, 'Rayure légère')
        self.assertEqual(envoi(self.directeur, 'Autre', **entete).status_code, 200)
        reserve.refresh_from_db()
        self.assertEqual(reserve.description, 'Autre')

    def test_rc7_3_chantier_annule_ou_reserve_levee_par_les_deux_portes(self):
        """Le même refus par la fiche et par l'intervention ; Directeur : passe-outre."""
        from django.utils import timezone
        from .models import Intervention, Reserve
        bureau = User.objects.create_user(
            username='bureau-annule', password='x', company=self.company, role_legacy=User.ROLE_RESPONSABLE)
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose', created_by=bureau)
        entete = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

        def par_l_equipe(user, reserve, **entetes):
            return _auth(user).post(f'/api/django/installations/interventions/{iv.id}/modifier-reserve/',
                                    {'reserve': reserve.id, 'description': 'Autre'}, format='json', **entetes)

        def par_la_fiche(user, reserve, **entetes):
            return self._modifier(user, reserve, {'description': 'Autre'}, **entetes)
        for annule, etat, mot in ((False, {'statut': 'resolue', 'resolue_le': timezone.now()}, 'Réserve levée le '),
                                  (True, {}, 'Chantier annulé : une réserve ne se modifie plus.')):
            type(self.inst).objects.filter(pk=self.inst.pk).update(annule=annule)
            for porte in (par_la_fiche, par_l_equipe):
                reserve = Reserve.objects.create(
                    company=self.company, intervention=iv, description='Rayure', **etat)
                with self.subTest(annule=annule, porte=porte.__name__):
                    for user, entetes in ((bureau, {}), (bureau, entete), (self.directeur, {})):
                        r = porte(user, reserve, **entetes)
                        self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
                        self.assertIn(mot, r.data['detail'])
                    reserve.refresh_from_db()
                    self.assertEqual(reserve.description, 'Rayure')
                    self.assertEqual(porte(self.directeur, reserve, **entete).status_code, 200)

    def test_rc7_3_bloquante_apres_definitive_409(self):
        import datetime
        type(self.inst).objects.filter(pk=self.inst.pk).update(
            date_reception_definitive=datetime.date(2026, 11, 6))
        reserve = self._reserve()
        r = self._modifier(self.directeur, reserve)
        self.assertEqual(r.status_code, 409, getattr(r, 'data', None))
        self.assertIn('ouvrez un ticket SAV', r.data['detail'])
        self.assertEqual(self._modifier(self.directeur, reserve, {'description': 'Autre texte'}).status_code, 200)

    def test_rc7_3_un_montant_reserve_n_est_pas_ecrase(self):
        """La règle de la création et de l'intervention (``core.texte_libre``) :
        le texte à montant du bureau reste, le champ est cité."""
        self.inst.technicien_responsable = self.technicien
        self.inst.save(update_fields=['technicien_responsable'])
        reserve = self._reserve('Câble abîmé, refacturé 900 DH')
        r = self._modifier(self.technicien, reserve, {'description': 'Câble abîmé'})
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertNotIn('900', str(r.data))
        self.assertEqual([c['champ'] for c in r.data['champs_ignores']], ['description'])
        reserve.refresh_from_db()
        self.assertEqual(reserve.description, 'Câble abîmé, refacturé 900 DH')

    def test_acht1528_reserve_d_ailleurs_404(self):
        from .models import Installation, Reserve
        autre = Installation.objects.create(company=self.company, reference='CH-1528-AUTRE',
                                            client=self.inst.client)
        ailleurs = Reserve.objects.create(company=self.company, installation=autre,
                                          description='Autre chantier')
        self.assertEqual(self._retirer(self.directeur, ailleurs).status_code, 404)
