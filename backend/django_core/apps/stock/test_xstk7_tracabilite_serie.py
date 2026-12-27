"""XSTK7 — Rapport de traçabilité bout-en-bout (rappel fabricant).

Couvre :
  * une série connue rend la chaîne complète (réception → emplacement
    entrepôt → équipement installé/client), datée ;
  * une série inconnue → 404 ;
  * cross-company → rien (jamais de fuite) ;
  * un lot connu (XSTK6) rend sa propre chaîne (réception + emplacement) ;
  * lecture via selectors cibles (installations/sav), jamais leurs models.

Run:
    python manage.py test apps.stock.test_xstk7_tracabilite_serie -v 2
"""
import datetime
import json

from decimal import Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from apps.roles.models import Role
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur,
    LigneReceptionFournisseur, LotEntrepot, Produit, ReceptionFournisseur,
)
from apps.stock.selectors import trace_serie

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, permissions=None):
    role = Role.objects.create(
        company=company, nom=f'r-{username}', permissions=permissions or [])
    return User.objects.create_user(
        username=username, password='x', company=company, role=role,
        role_legacy='responsable')


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class Xstk7Base(TestCase):
    def setUp(self):
        self.company = _company('xstk7-co')
        self.user = _user(
            self.company, 'xstk7-user',
            permissions=['stock_modifier', 'stock_voir',
                         # ASTK17-20 (D-ASTK-3) : l'acheteur porte les codes achats.
                         'achats_commander', 'achats_receptionner',
                         'achats_payer', 'catalogue_prix_modifier'])
        self.api = _api(self.user)
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Fournisseur XSTK7')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur XSTK7', sku='OND-XSTK7',
            prix_vente=Decimal('2000'), prix_achat=Decimal('1000'))

    def _reception_avec_serie(
            self, numero_serie, reference='REC-XSTK7-0001'):
        bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference=f'BCF-{reference}',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        ligne = LigneBonCommandeFournisseur.objects.create(
            bon_commande=bcf, produit=self.produit, quantite=1,
            prix_achat_unitaire=Decimal('1000'), quantite_recue=1)
        rec = ReceptionFournisseur.objects.create(
            company=self.company, reference=reference, bon_commande=bcf,
            statut=ReceptionFournisseur.Statut.CONFIRME)
        LigneReceptionFournisseur.objects.create(
            reception=rec, ligne_commande=ligne, produit=self.produit,
            quantite=1, numeros_serie=[numero_serie])
        return rec


class TestChaineComplete(Xstk7Base):
    def test_serie_connue_rend_chaine_reception(self):
        self._reception_avec_serie('SN-XSTK7-001')
        result = trace_serie(self.company, numero_serie='SN-XSTK7-001')
        self.assertIsNotNone(result)
        self.assertEqual(
            result['reception']['bcf_reference'], 'BCF-REC-XSTK7-0001')
        self.assertEqual(
            result['reception']['fournisseur_nom'], self.fournisseur.nom)

    def test_serie_avec_equipement_installe_rend_client(self):
        from apps.installations.models import Installation
        from apps.crm.models import Client
        from apps.sav.models import Equipement

        self._reception_avec_serie('SN-XSTK7-002')
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='XSTK7')
        installation = Installation.objects.create(
            company=self.company, reference='CH-XSTK7-0001', client=client)
        Equipement.objects.create(
            company=self.company, produit=self.produit,
            numero_serie='SN-XSTK7-002', installation=installation)
        result = trace_serie(self.company, numero_serie='SN-XSTK7-002')
        self.assertIsNotNone(result)
        self.assertEqual(
            result['equipement']['chantier_reference'], 'CH-XSTK7-0001')
        self.assertIn('XSTK7', result['equipement']['client_nom'])

    def test_serie_deja_en_stock_refusee_a_la_reception(self):
        """AAPV67 — SN-100 déjà en stock (REC-1) : une 2e réception la citant
        est refusée (409), stock 1, une seule série au registre."""
        from apps.installations.models import SerieEntrepot
        from apps.stock.erreurs_achats import EtatIncompatible
        from apps.stock.services import confirm_reception_fournisseur

        def reception(ref):
            bcf = BonCommandeFournisseur.objects.create(
                company=self.company, reference=f'BCF-{ref}', fournisseur=self.fournisseur,
                statut=BonCommandeFournisseur.Statut.ENVOYE)
            ligne = LigneBonCommandeFournisseur.objects.create(
                bon_commande=bcf, produit=self.produit, quantite=1,
                prix_achat_unitaire=Decimal('1000'))
            rec = ReceptionFournisseur.objects.create(
                company=self.company, reference=ref, bon_commande=bcf)
            LigneReceptionFournisseur.objects.create(
                reception=rec, ligne_commande=ligne, produit=self.produit,
                quantite=1, numeros_serie=['SN-100'])
            return rec
        confirm_reception_fournisseur(reception('REC-AAPV67-1'), self.user)
        with self.assertRaises(EtatIncompatible) as err:
            confirm_reception_fournisseur(reception('REC-AAPV67-2'), self.user)
        self.assertIn('SN-100 déjà en stock (REC-AAPV67-1)', str(err.exception))
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 1)
        self.assertEqual(SerieEntrepot.objects.filter(
            company=self.company, numero_serie='SN-100').count(), 1)

    def test_serie_inconnue_404(self):
        result = trace_serie(self.company, numero_serie='SN-INCONNUE')
        self.assertIsNone(result)

    def test_cross_company_rien(self):
        other_co = _company('xstk7-autre')
        other_fournisseur = Fournisseur.objects.create(
            company=other_co, nom='Autre fournisseur')
        other_produit = Produit.objects.create(
            company=other_co, nom='Autre produit', sku='OND-AUTRE',
            prix_vente=Decimal('2000'))
        bcf = BonCommandeFournisseur.objects.create(
            company=other_co, reference='BCF-AUTRE-0001',
            fournisseur=other_fournisseur,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        ligne = LigneBonCommandeFournisseur.objects.create(
            bon_commande=bcf, produit=other_produit, quantite=1,
            prix_achat_unitaire=Decimal('1000'), quantite_recue=1)
        rec = ReceptionFournisseur.objects.create(
            company=other_co, reference='REC-AUTRE-0001', bon_commande=bcf,
            statut=ReceptionFournisseur.Statut.CONFIRME)
        LigneReceptionFournisseur.objects.create(
            reception=rec, ligne_commande=ligne, produit=other_produit,
            quantite=1, numeros_serie=['SN-AUTRE-001'])
        result = trace_serie(self.company, numero_serie='SN-AUTRE-001')
        self.assertIsNone(result)


class TestChaineLot(Xstk7Base):
    def test_lot_connu_rend_sa_chaine(self):
        LotEntrepot.objects.create(
            company=self.company, produit=self.produit,
            numero_lot='LOT-XSTK7-001', quantite_recue=10,
            quantite_restante=7,
            reference_reception='REC-XSTK7-LOT-0001')
        result = trace_serie(self.company, numero_lot='LOT-XSTK7-001')
        self.assertIsNotNone(result)
        self.assertEqual(
            result['reception']['reception_reference'],
            'REC-XSTK7-LOT-0001')
        self.assertEqual(result['emplacement']['statut'], 'en_stock')

    def test_lot_inconnu_none(self):
        result = trace_serie(self.company, numero_lot='LOT-INCONNU')
        self.assertIsNone(result)


class TestEndpoint(Xstk7Base):
    def test_endpoint_serie_connue(self):
        self._reception_avec_serie('SN-XSTK7-003')
        url = '/api/django/stock/produits/tracer/?serie=SN-XSTK7-003'
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertIn('reception', resp.data)

    def test_endpoint_sans_parametre_400(self):
        url = '/api/django/stock/produits/tracer/'
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 400)

    def test_endpoint_serie_inconnue_404(self):
        url = '/api/django/stock/produits/tracer/?serie=SN-INCONNUE'
        resp = self.api.get(url)
        self.assertEqual(resp.status_code, 404)


FRISE = '/api/django/stock/series/frise/'
ECHANTILLON_FRISE = json.loads(
    (Path(__file__).parent / 'contract_samples' / 'frise_serie.json').read_text(encoding='utf-8'))
FORME_FRISE = ECHANTILLON_FRISE['exemple']


def _cles(valeur):
    """Les clés à toutes les profondeurs (liste : son premier élément)."""
    if isinstance(valeur, dict):
        return {cle: _cles(v) for cle, v in valeur.items()}
    if isinstance(valeur, list) and valeur:
        return [_cles(valeur[0])]
    return None


class TestFriseDUnNumero(Xstk7Base):
    """ASTK294 — un numéro nu ouvre sa vie : reçu, promis, chargé, posé, rendu."""

    NUMERO = 'HW6K-2611-0410'

    def setUp(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation
        from apps.stock.models import EmplacementStock
        from apps.stock.services import ensure_emplacements

        super().setUp()
        self.depot = ensure_emplacements(self.company)
        self.van = EmplacementStock.objects.create(
            company=self.company, nom='Camionnette Karim', ordre=50)
        self.magasin = _user(self.company, 'xstk7-magasin', ['stock_magasin', 'stock_voir'])
        self.produit.quantite_stock = 8
        self.produit.save(update_fields=['quantite_stock'])
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-FRISE-1', site_ville='Rabat',
            client=Client.objects.create(company=self.company, nom='Villa Tazi'))

    def frise(self, numero=None, api=None, **params):
        if numero is not None:
            params['numero'] = numero
        reponse = (api or self.api).get(FRISE, params)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def etapes(self, numero=None):
        return [e['etape'] for e in self.frise(numero or self.NUMERO)['appareil']['frise']]

    def charger(self, numeros, chantier=None):
        reponse = _api(self.magasin).post('/api/django/stock/gestes/charger/', {
            'destination': self.van.pk, 'installation': (chantier or self.chantier).pk,
            'lignes': [{'produit': self.produit.pk, 'quantite': 1, 'numeros_serie': numeros}]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        return reponse.json()

    def poser(self, numero):
        from apps.installations.models import ComponentSerial, Intervention
        intervention = Intervention.objects.create(company=self.company, installation=self.chantier)
        return ComponentSerial.objects.create(
            company=self.company, intervention=intervention, produit=self.produit,
            numero_serie=numero, created_by=self.magasin)

    def test_la_frise_d_un_numero_charge_puis_pose(self):
        self._reception_avec_serie(self.NUMERO)
        self.charger([self.NUMERO])
        self.poser(self.NUMERO)
        servi = self.frise(self.NUMERO.lower())
        appareil = servi['appareil']
        self.assertEqual([e['etape'] for e in appareil['frise']], ['recu', 'charge', 'pose'])
        self.assertEqual((appareil['etat'], appareil['jours_depuis_la_pose']), ('pose', 0))
        self.assertEqual((appareil['chantier']['nom'], appareil['chantier']['ville']), ('Villa Tazi', 'Rabat'))
        recu, charge, pose = appareil['frise']
        self.assertEqual(recu['reception']['fournisseur_nom'], 'Fournisseur XSTK7')
        self.assertEqual(charge['lieu']['nom'], 'Camionnette Karim')
        self.assertTrue(all((charge['date'], charge['par'], pose['date'], pose['par'])))
        # La forme publiée : mêmes clés, à toutes les profondeurs.
        attendu = FORME_FRISE['appareil']
        self.assertEqual(_cles({**servi, 'appareil': None}), _cles({**FORME_FRISE, 'appareil': None}))
        self.assertEqual(_cles({**appareil, 'frise': []}), _cles({**attendu, 'frise': []}))
        for recue, publiee in zip(appareil['frise'], attendu['frise']):
            self.assertEqual(_cles(recue), _cles(publiee))

    def test_l_equipement_d_un_releve_annule_ne_dit_plus_pose(self):
        from apps.installations.field_capture import push_serials_to_parc

        self.charger([self.NUMERO])
        intervention = self.poser(self.NUMERO).intervention
        push_serials_to_parc(intervention, self.magasin)
        self.assertEqual(self.frise(self.NUMERO)['appareil']['etat'], 'pose')
        intervention.annulee = True
        intervention.save(update_fields=['annulee'])
        appareil = self.frise(self.NUMERO)['appareil']
        self.assertNotEqual(appareil['etat'], 'pose')
        self.assertNotIn('pose', [e['etape'] for e in appareil['frise']])

    def test_charge_rendu_puis_vendu_au_comptoir_se_dit_sorti(self):
        from apps.installations.services import marquer_serie_entrepot_sortie

        self.charger([self.NUMERO])
        reponse = _api(self.magasin).post('/api/django/stock/gestes/rendre/', {
            'source': self.van.pk, 'destination': self.depot.pk, 'installation': self.chantier.pk,
            'lignes': [{'produit': self.produit.pk, 'quantite': 1, 'numeros_serie': [self.NUMERO]}]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        marquer_serie_entrepot_sortie(
            company=self.company, produit_id=self.produit.pk, numero_serie=self.NUMERO)
        appareil = self.frise(self.NUMERO)['appareil']
        self.assertEqual((appareil['etat'], appareil['frise'][-1]['etape']), ('sorti', 'sorti'))

    def test_l_etat_affiche_est_celui_du_registre(self):
        from django.utils import timezone

        from apps.installations.services import enregistrer_series_lot
        from apps.sav.models import Equipement

        self.chantier.date_pose_reelle = timezone.localdate() - datetime.timedelta(days=1)
        self.chantier.save(update_fields=['date_pose_reelle'])
        self.charger([self.NUMERO])
        enregistrer_series_lot(self.chantier, [{'produit': self.produit.pk, 'numero_serie': self.NUMERO}], self.magasin)
        self.assertEqual(self.frise(self.NUMERO)['appareil']['etat'], 'pose', 'pose datée d’hier')
        Equipement.objects.filter(numero_serie=self.NUMERO).delete()
        appareil = self.frise(self.NUMERO)['appareil']
        self.assertEqual((appareil['etat'], appareil['chantier']['reference']), ('pose', 'CHT-FRISE-1'))
        self.assertEqual(appareil['frise'][-1]['etape'], 'pose', 'équipement supprimé')

    def test_le_technicien_ne_voit_ni_fournisseur_ni_chantier_d_un_autre(self):
        from apps.roles.permissions_registre import SCOPE_SELF

        technicien = _user(self.company, 'xstk7-hamza', ['stock_voir', SCOPE_SELF])
        technicien.role_legacy = 'normal'
        technicien.save(update_fields=['role_legacy'])
        self._reception_avec_serie(self.NUMERO)
        self.charger([self.NUMERO])
        for sien, attendu in ((False, None), (True, 'CHT-FRISE-1')):
            with self.subTest(son_chantier=sien):
                self.chantier.technicien_responsable = technicien if sien else None
                self.chantier.save(update_fields=['technicien_responsable'])
                appareil = self.frise(self.NUMERO, api=_api(technicien))['appareil']
                recu, charge = appareil['frise']
                self.assertIsNone(recu['reception']['fournisseur_nom'])
                for chantier in (appareil['chantier'], charge['chantier']):
                    self.assertEqual(chantier and chantier['reference'], attendu)
        magasin = self.frise(self.NUMERO, api=_api(self.magasin))['appareil']
        self.assertTrue(magasin['frise'][0]['reception']['fournisseur_nom'])
        self.assertEqual(magasin['chantier']['reference'], 'CHT-FRISE-1')

    def test_saisi_a_la_main_sans_reception_puis_rendu(self):
        from apps.installations.models import SerieEntrepot
        SerieEntrepot.objects.create(company=self.company, produit=self.produit, numero_serie=self.NUMERO)
        self.assertEqual(self.etapes(), ['enregistre'])
        self.charger([self.NUMERO])
        reponse = _api(self.magasin).post('/api/django/stock/gestes/rendre/', {
            'source': self.van.pk, 'installation': self.chantier.pk,
            'lignes': [{'produit': self.produit.pk, 'quantite': 1, 'numeros_serie': [self.NUMERO]}]},
            format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        appareil = self.frise(self.NUMERO)['appareil']
        self.assertEqual([e['etape'] for e in appareil['frise']], ['enregistre', 'charge', 'rendu'])
        self.assertEqual((appareil['etat'], appareil['reception_connue']), ('libre', False))

    def test_un_numero_jamais_recu_charge_se_dit_charge(self):
        self.charger([self.NUMERO])
        appareil = self.frise(self.NUMERO)['appareil']
        self.assertEqual([e['etape'] for e in appareil['frise']], ['charge'])
        self.assertEqual((appareil['etat'], appareil['reception_connue']), ('charge', False))
        lignes = _api(self.magasin).get(
            '/api/django/stock/series/frise/', {'numero': self.NUMERO}).json()
        self.assertEqual(lignes['trouves'], 1)

    def test_la_photo_de_l_etiquette_du_releve_est_servie(self):
        from django.contrib.contenttypes.models import ContentType

        from apps.installations.models import Intervention
        from apps.records.models import Attachment

        releve = self.poser(self.NUMERO)
        self.assertIsNone(self.frise(self.NUMERO)['appareil']['photo_etiquette'])
        releve.plaque_attachment = Attachment.objects.create(
            company=self.company, content_type=ContentType.objects.get_for_model(Intervention),
            object_id=releve.intervention_id, file_key='test/plaque.jpg', filename='plaque.jpg',
            size=3, mime='image/jpeg')
        releve.save(update_fields=['plaque_attachment'])
        self.assertEqual(self.frise(self.NUMERO)['appareil']['photo_etiquette'], {'url': (
            f'/api/django/installations/interventions/{releve.intervention_id}'
            f'/serials/{releve.pk}/plaque/fichier/')})

    def test_la_frise_dit_la_promesse_a_un_autre_chantier(self):
        from apps.installations.models import SerieEntrepot
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='HW6K-2611-0412',
            statut=SerieEntrepot.Statut.RESERVE, installation=self.chantier)
        SerieEntrepot.objects.create(company=self.company, produit=self.produit, numero_serie='HW6K-2611-0413')
        promis = self.frise('HW6K-2611-0412')['appareil']
        self.assertEqual((promis['etat'], promis['chantier']['nom']), ('promis', 'Villa Tazi'))
        self.assertEqual([e['etape'] for e in promis['frise']], ['enregistre', 'promis'])
        libre = self.frise('HW6K-2611-0413')['appareil']
        self.assertEqual(libre['etat'], 'libre')
        self.assertEqual([(a['numero_serie'], a['chantier']['nom']) for a in libre['attendus']],
                         [('HW6K-2611-0412', 'Villa Tazi')])
        self.assertEqual(_cles(libre['attendus'][0]), _cles(ECHANTILLON_FRISE['element_de_attendus']))
        partie = self.frise('0413')
        self.assertEqual(partie['appareil']['numero_serie'], 'HW6K-2611-0413')
        plusieurs = self.frise('2611-041')
        self.assertEqual((plusieurs['trouves'], plusieurs['appareil']), (2, None))

    def test_vide_inconnu_et_autre_societe(self):
        self._reception_avec_serie(self.NUMERO)
        for numero in (None, 'INCONNU-000', '04'):
            servi = self.frise(numero)
            self.assertEqual((servi['trouves'], servi['appareil']), (0, None))
        autre = _company('xstk7-voisine')
        voisin = _api(_user(autre, 'xstk7-voisin', ['stock_voir']))
        self.assertEqual(self.frise(self.NUMERO, api=voisin)['trouves'], 0)


ECHANGER = '/api/django/stock/gestes/echanger-numero/'


class BaseEchange:
    """Deux onduleurs au dépôt, le premier promis à la Villa Tazi."""

    PROMIS, LIBRE = 'HW6K-2611-0412', 'HW6K-2611-0413'

    def preparer(self):
        from apps.crm.models import Client
        from apps.installations.models import Installation, SerieEntrepot
        from apps.stock.models import EmplacementStock
        from apps.stock.services import ensure_emplacements

        self.depot = ensure_emplacements(self.company)
        self.van = EmplacementStock.objects.create(company=self.company, nom='Camionnette Karim', ordre=50)
        self.magasin = _user(self.company, 'xstk7-magasin', ['stock_magasin', 'stock_voir'])
        self.produit.quantite_stock = 2
        self.produit.save(update_fields=['quantite_stock'])
        client = Client.objects.create(company=self.company, nom='Villa Tazi')
        self.chantier = Installation.objects.create(
            company=self.company, reference='CHT-ECH-1', site_ville='Rabat', client=client)
        self.autre_chantier = Installation.objects.create(
            company=self.company, reference='CHT-ECH-2', client=client)
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie=self.PROMIS, emplacement=self.depot,
            statut=SerieEntrepot.Statut.RESERVE, installation=self.chantier)
        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie=self.LIBRE, emplacement=self.depot)

    def corps(self, **change):
        return {'installation': self.chantier.pk, 'produit': self.produit.pk,
                'numero_promis': self.PROMIS, 'numero': self.LIBRE, **change}

    def echanger(self, user=None, cle=None, **change):
        entetes = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return _api(user or self.magasin).post(ECHANGER, self.corps(**change), format='json', **entetes)

    def registre(self):
        from apps.installations.models import SerieEntrepot
        return {s.numero_serie: (s.statut, s.installation_id, s.emplacement_id)
                for s in SerieEntrepot.objects.filter(company=self.company)}

    def avant(self):
        return {self.PROMIS: ('reserve', self.chantier.pk, self.depot.pk),
                self.LIBRE: ('en_stock', None, self.depot.pk)}

    def apres(self):
        return {self.PROMIS: ('en_stock', None, self.depot.pk),
                self.LIBRE: ('reserve', self.chantier.pk, self.depot.pk)}


class TestEchangerUnNumero(BaseEchange, Xstk7Base):
    """« Prendre celui-ci » : le numéro scanné remplace celui que le chantier attendait."""

    def setUp(self):
        super().setUp()
        self.preparer()

    def refus(self, reponse, code, numero=None):
        self.assertEqual(reponse.status_code, code, reponse.content)
        if numero:
            self.assertEqual((reponse.json()['numero'], reponse.json()['produit']), (numero, self.produit.pk))
        self.assertEqual(self.registre(), self.avant())

    def test_l_echange_puis_son_inverse_sans_bouger_de_quantite(self):
        from apps.stock.models import MouvementStock
        mouvements = MouvementStock.objects.count()
        reponse = self.echanger()
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.registre(), self.apres())
        self.produit.refresh_from_db()
        self.assertEqual((self.produit.quantite_stock, MouvementStock.objects.count()), (2, mouvements))
        echantillon = json.loads((Path(__file__).parent / 'contract_samples' / 'echanger_numero.json')
                                 .read_text(encoding='utf-8'))
        servi = reponse.json()
        self.assertEqual(_cles(servi), _cles(echantillon['exemple']))
        for recue, publiee in zip(servi['appareil']['frise'], echantillon['exemple']['appareil']['frise']):
            self.assertEqual(_cles(recue), _cles(publiee))
        appareil = servi['appareil']
        self.assertEqual((appareil['numero_serie'], appareil['etat'], appareil['chantier']['nom']),
                         (self.LIBRE, 'promis', 'Villa Tazi'))
        self.assertEqual([e['etape'] for e in appareil['frise']], ['enregistre', 'echange'])
        inverse = self.echanger(numero_promis=self.LIBRE, numero=self.PROMIS)
        self.assertEqual(inverse.status_code, 200, inverse.content)
        self.assertEqual(self.registre(), self.avant())

    def test_un_echange_dit_son_auteur_aux_deux_numeros(self):
        from apps.installations.models import SerieEntrepot
        from apps.installations.nom_client import nom_personne
        from apps.stock.demarrage import articles_qui_ont_servi
        from apps.stock.models_gestes import ArticleImporte, EchangeNumero, ImportDemarrage

        def appareil(numero):
            return _api(self.magasin).get(FRISE, {'numero': numero}).json()['appareil']

        def traces(numero):
            return [(e['echange']['pris'], e['echange']['numero'], e['par'], e['chantier']['nom'])
                    for e in appareil(numero)['frise'] if e['etape'] == 'echange']

        lot = ImportDemarrage.objects.create(company=self.company)
        ArticleImporte.objects.create(company=self.company, lot=lot, produit=self.produit)
        etat_libre = appareil(self.PROMIS)['depuis'], appareil(self.LIBRE)['depuis']
        self.assertEqual(self.echanger().status_code, 200)
        karim = nom_personne(self.magasin)
        pris, rendu = appareil(self.LIBRE), appareil(self.PROMIS)
        self.assertEqual(traces(self.LIBRE), [(True, self.PROMIS, karim, 'Villa Tazi')])
        self.assertEqual(traces(self.PROMIS), [(False, self.LIBRE, karim, 'Villa Tazi')])
        # Le même fait n'est pas dit deux fois, et l'état servi ne change pas.
        self.assertEqual([e['etape'] for e in pris['frise']], ['enregistre', 'echange'])
        self.assertEqual([e['etape'] for e in rendu['frise']], ['enregistre', 'echange'])
        self.assertEqual((pris['etat'], pris['depuis'], pris['lieu']['nom'], pris['chantier']['nom']),
                         ('promis', etat_libre[1], self.depot.nom, 'Villa Tazi'))
        self.assertEqual((rendu['etat'], rendu['depuis'], rendu['chantier']), ('libre', etat_libre[0], None))
        self.assertEqual(appareil(self.LIBRE), pris)
        self.assertEqual(self.echanger(numero_promis=self.LIBRE, numero=self.PROMIS).status_code, 200)
        self.assertEqual(traces(self.LIBRE), [(True, self.PROMIS, karim, 'Villa Tazi'),
                                              (False, self.PROMIS, karim, 'Villa Tazi')])
        self.assertEqual(traces(self.PROMIS), [(False, self.LIBRE, karim, 'Villa Tazi'),
                                               (True, self.LIBRE, karim, 'Villa Tazi')])
        # Un échange est un usage : sans le registre, la trace seule retient l'article.
        SerieEntrepot.objects.filter(company=self.company).delete()
        self.assertIn(self.produit.pk, articles_qui_ont_servi(self.company, [lot]))
        EchangeNumero.objects.filter(company=self.company).delete()
        self.assertNotIn(self.produit.pk, articles_qui_ont_servi(self.company, [lot]))

    def test_le_rejeu_ne_refait_rien(self):
        premier, second = self.echanger(cle='ech-1'), self.echanger(cle='ech-1')
        self.assertEqual((premier.status_code, second.status_code), (200, 200), second.content)
        self.assertEqual(premier.json(), second.json())
        self.assertEqual(self.registre(), self.apres())
        sans_cle = self.echanger()
        self.assertEqual(sans_cle.status_code, 409, sans_cle.content)

    def test_un_numero_qui_n_est_plus_dans_l_etat_attendu(self):
        from apps.installations.models import SerieEntrepot

        self.refus(self.echanger(numero=self.PROMIS), 409, self.PROMIS)
        series = SerieEntrepot.objects.filter(company=self.company)
        series.filter(numero_serie=self.PROMIS).update(installation=self.autre_chantier)
        reponse = self.echanger()
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertNotIn('CHT-ECH-2', reponse.json()['detail'])
        series.filter(numero_serie=self.PROMIS).update(installation=self.chantier)
        series.filter(numero_serie=self.LIBRE).update(statut=SerieEntrepot.Statut.SORTI)
        self.assertEqual(self.echanger().json()['numero'], self.LIBRE)
        series.filter(numero_serie=self.LIBRE).update(statut=SerieEntrepot.Statut.EN_STOCK)
        for numero in (self.PROMIS, self.LIBRE):
            with self.subTest(a_bord=numero):
                series.filter(numero_serie=numero).update(emplacement=self.van)
                reponse = self.echanger()
                self.assertEqual((reponse.status_code, reponse.json()['numero']), (409, numero), reponse.content)
                series.filter(numero_serie=numero).update(emplacement=self.depot)
        self.assertEqual(self.registre(), self.avant())

    def test_un_numero_deja_monte_n_est_plus_attendu(self):
        from apps.installations.models import SerieEntrepot
        SerieEntrepot.objects.filter(numero_serie=self.PROMIS).update(emplacement=self.van)
        appareil = _api(self.magasin).get(FRISE, {'numero': self.LIBRE}).json()['appareil']
        self.assertEqual(appareil['attendus'], [])

    def test_un_chantier_cloture_ne_recoit_plus_de_numero(self):
        self.chantier.statut = self.chantier.Statut.CLOTURE
        self.chantier.save(update_fields=['statut'])
        self.refus(self.echanger(), 409, self.LIBRE)

    def test_le_technicien_echange_sur_son_chantier_seulement(self):
        from apps.roles.permissions_registre import SCOPE_SELF

        technicien = _user(self.company, 'xstk7-hamza', ['stock_voir', 'intervention_gerer', SCOPE_SELF])
        technicien.role_legacy = 'normal'
        technicien.save(update_fields=['role_legacy'])
        self.refus(self.echanger(technicien), 403)
        lecteur = _user(self.company, 'xstk7-lecteur', ['stock_voir'])
        lecteur.role_legacy = 'normal'
        lecteur.save(update_fields=['role_legacy'])
        self.refus(self.echanger(lecteur), 403)
        self.chantier.technicien_responsable = technicien
        self.chantier.save(update_fields=['technicien_responsable'])
        reponse = self.echanger(technicien)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(self.registre(), self.apres())

    def test_une_autre_societe_ou_un_inconnu(self):
        autre = _company('xstk7-voisine')
        voisin = _user(autre, 'xstk7-voisin', ['stock_magasin', 'stock_voir'])
        self.refus(self.echanger(voisin), 404)
        for change in ({'installation': 999999}, {'produit': 999999}, {'numero': 'INCONNU-1'},
                       {'numero_promis': 'INCONNU-2'}):
            with self.subTest(**change):
                self.refus(self.echanger(**change), 404)

    def test_une_entree_mal_formee_nomme_le_champ(self):
        for champ, valeur in (('installation', 0), ('installation', '1'), ('produit', 2147483648),
                              ('produit', None), ('numero', ''), ('numero', 'A\nB'), ('numero', 'x' * 101),
                              ('numero', 12), ('numero_promis', None)):
            with self.subTest(champ=champ, valeur=valeur):
                reponse = self.echanger(**{champ: valeur})
                self.refus(reponse, 400)
                self.assertIn(champ, reponse.json()['error']['fields'])
        reponse = _api(self.magasin).post(ECHANGER, self.corps(), format='multipart')
        self.refus(reponse, 415)


class TestDeuxEchangesEnMemeTemps(BaseEchange, TransactionTestCase):
    """Deux téléphones prennent au même instant pour le même numéro promis."""

    setUp_base = Xstk7Base.setUp

    def setUp(self):
        self.setUp_base()
        self.preparer()

    def test_un_seul_passe(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier

        from django.db import connection

        from apps.installations.models import SerieEntrepot

        SerieEntrepot.objects.create(
            company=self.company, produit=self.produit, numero_serie='HW6K-2611-0414', emplacement=self.depot)
        depart = Barrier(2, timeout=20)

        def prendre(numero):
            api, corps = _api(self.magasin), self.corps(numero=numero)
            depart.wait()
            try:
                return api.post(ECHANGER, corps, format='json').status_code
            finally:
                connection.close()

        with ThreadPoolExecutor(max_workers=2) as fils:
            codes = sorted(fils.map(prendre, [self.LIBRE, 'HW6K-2611-0414']))
        self.assertEqual(codes, [200, 409])
        promis = [n for n, ligne in self.registre().items() if ligne[:2] == ('reserve', self.chantier.pk)]
        self.assertEqual(len(promis), 1)
