"""ATOT7 (C-ATOT-005) — `solde_devis.restant` et l'annulation « rembourser /
transférer » lisent la définition unique du payé et du reste
(`Facture.montant_paye`, `montant_du`) : plus d'avoir de révision compté deux
fois, plus de paiement rejeté remboursé.

Rejoue les sondes V1 TFAC-5 (restant 120 000 au lieu de 135 000 après une
révision à la baisse) et TFAC-9 (paiement négatif −45 000 d'un chèque jamais
encaissé). Services et endpoints réels, aucun mock.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_atot_reste_unique"
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()
_CTR = [0]


def _lisible(phrase):
    return phrase.replace('\xa0', ' ').replace('\u202f', ' ')


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


class ResteUniqueTests(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from authentication.models import Company
        self.company = Company.objects.create(
            nom='ATOT7 Co', slug=f'atot7-co-{_nxt()}')
        self.client_obj = Client.objects.create(
            company=self.company, nom='Reste', prenom='ATOT7',
            email=f'atot7-{_nxt()}@example.invalid')
        self.admin = User.objects.create_user(
            username=f'atot7_admin_{_nxt()}', password='x',
            role_legacy='admin', company=self.company)
        # La ligne produit du devis porte son produit du catalogue
        # (`LigneFacture.produit` est NOT NULL : sans lui, facturer-complet → 500).
        from apps.stock.models import Produit
        self.produit = Produit.objects.create(
            company=self.company, nom='Kit ATOT7', sku=f'ATOT7-{_nxt()}',
            prix_vente=Decimal('125000'), quantite_stock=10)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.admin)}')

    def _devis(self):
        from apps.ventes.models import Devis, LigneDevis
        devis = Devis.objects.create(
            company=self.company, reference=f'DEV-ATOT7-{_nxt()}',
            client=self.client_obj, statut=Devis.Statut.ACCEPTE,
            taux_tva=Decimal('20.00'), mode_installation='residentiel')
        self.ligne = LigneDevis.objects.create(
            devis=devis, produit=self.produit, designation='Centrale PV',
            quantite=Decimal('1'),
            prix_unitaire=Decimal('125000'), remise=Decimal('0'),
            taux_tva=Decimal('20.00'))
        return devis

    def _complete(self, devis):
        from apps.ventes.models import Facture
        r = self.api.post(
            f'/api/django/ventes/devis/{devis.id}/facturer-complet/',
            {'paiements': []}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        return Facture.objects.get(pk=r.data['facture_id'])

    def _solde(self, devis):
        from apps.ventes.models import Devis
        from apps.ventes.utils.echeancier import solde_devis
        return solde_devis(Devis.objects.get(pk=devis.pk))

    def test_restant_revision_baisse(self):
        from apps.ventes.models import Avoir, Facture
        devis = self._devis()
        for _ in range(3):
            r = self.api.post(
                f'/api/django/ventes/devis/{devis.id}/generer-facture/',
                {}, format='json')
            self.assertEqual(r.status_code, 201, r.data)
        solde_facture = Facture.objects.filter(devis=devis).order_by('-id')[0]
        # Révision V2 : 112 500 HT = 135 000 TTC ; avoir de révision 15 000.
        self.ligne.prix_unitaire = Decimal('112500')
        self.ligne.save(update_fields=['prix_unitaire'])
        Avoir.objects.create(
            company=self.company, reference=f'AV-ATOT7-{_nxt()}',
            facture=solde_facture, client=self.client_obj,
            statut=Avoir.Statut.EMISE, taux_tva=Decimal('20.00'),
            montant_ht=Decimal('12500.00'), montant_tva=Decimal('2500.00'),
            montant_ttc=Decimal('15000.00'), motif='Révision V2')
        solde = self._solde(devis)
        self.assertEqual(solde['total_ttc'], Decimal('135000.00'))
        self.assertEqual(solde['restant'], Decimal('135000.00'))

    def test_restant_note_debit_et_ras(self):
        from apps.ventes.models import NoteDebit, RetenueSubie
        devis = self._devis()
        facture = self._complete(devis)
        NoteDebit.objects.create(
            company=self.company, reference=f'ND-ATOT7-{_nxt()}',
            facture=facture, client=self.client_obj,
            statut=NoteDebit.Statut.EMISE, taux_tva=Decimal('20.00'),
            montant_ht=Decimal('1000.00'), montant_tva=Decimal('200.00'),
            montant_ttc=Decimal('1200.00'), motif='Pénalité')
        self.assertEqual(self._solde(devis)['restant'], Decimal('151200.00'))
        RetenueSubie.objects.create(
            company=self.company, facture=facture, taux=Decimal('75.00'),
            base=Decimal('4000.00'), montant=Decimal('3000.00'))
        facture.refresh_from_db()
        solde = self._solde(devis)
        self.assertEqual(solde['restant'], Decimal('148200.00'))
        self.assertEqual(solde['restant'], facture.montant_du)

    def _rejeter(self, facture, montant):
        from apps.ventes.domain.recouvrement import rejeter_paiement
        from apps.ventes.models import Paiement
        paiement = Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal(montant),
            date_paiement=date.today(), mode='cheque')
        rejeter_paiement(paiement=paiement, motif='Chèque impayé',
                         user=self.admin)
        return paiement

    def test_rembourser_ignore_paiement_rejete(self):
        from apps.ventes.models import Facture, Paiement
        facture = self._complete(self._devis())
        self._rejeter(facture, '45000')
        self.api.post(
            f'/api/django/ventes/factures/{facture.id}/annuler/',
            {'acompte': {'action': 'rembourser'}}, format='json')
        facture = Facture.objects.get(pk=facture.pk)
        self.assertFalse(Paiement.objects.filter(
            facture=facture, montant__lt=0).exists())
        self.assertEqual(Decimal(str(facture.montant_paye)), Decimal('0.00'))

    def test_transferer_ignore_paiement_rejete(self):
        from apps.ventes.models import Devis, Facture, Paiement
        devis = self._devis()
        acompte_r = self.api.post(
            f'/api/django/ventes/devis/{devis.id}/generer-facture/',
            {}, format='json')
        materiel_r = self.api.post(
            f'/api/django/ventes/devis/{devis.id}/generer-facture/',
            {}, format='json')
        acompte = Facture.objects.get(pk=acompte_r.data['id'])
        cible = Facture.objects.get(pk=materiel_r.data['id'])
        rejete = self._rejeter(acompte, '45000')
        bon = Paiement.objects.create(
            company=self.company, facture=acompte, montant=Decimal('10000'),
            date_paiement=date.today(), mode='virement')
        r = self.api.post(
            f'/api/django/ventes/factures/{acompte.id}/annuler/',
            {'acompte': {'action': 'transferer', 'facture_cible': cible.id}},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        rejete.refresh_from_db()
        bon.refresh_from_db()
        self.assertEqual(rejete.facture_id, acompte.id)
        self.assertEqual(bon.facture_id, cible.id)
        cible = Facture.objects.get(pk=cible.pk)
        self.assertEqual(Decimal(str(cible.montant_paye)), Decimal('10000.00'))
        self.assertTrue(Devis.objects.filter(pk=devis.pk).exists())


class EtatVenteVNT23Tests(TestCase):
    """VNT23 — ``vente_facturation.etat_vente`` (contrat
    ``ventes/contract_samples/vente_etat.json``) : toute la chaîne, brouillon
    = prévu, révision en cours ⇒ tous gestes fermés, ``peut`` = même
    prédicat que les permissions des vues."""

    def setUp(self):
        from apps.crm.models import Lead
        from apps.ventes.tests._quote_engine_common import (
            make_client, make_company, make_user)
        self.company = make_company()
        self.user = make_user(self.company)
        self.client_obj = make_client(self.company)
        self.lead = Lead.objects.create(company=self.company, nom='VNT23')

    def _devis(self, statut='accepte', **champs):
        from apps.ventes.tests.test_echeancier_somme_total import (
            creer_devis_388)
        return creer_devis_388(self.company, self.user, self.client_obj,
                               f'DEV-VNT23-{_nxt()}', statut=statut,
                               lead=self.lead, **champs)

    def _reviser(self, v1, statut='accepte'):
        from apps.ventes.models import Devis
        v2 = self._devis(statut=statut, version=v1.version + 1,
                         version_parent=v1.version_parent or v1)
        Devis.objects.filter(pk=v1.pk).update(is_active=False,
                                              superseded_by=v2)
        return Devis.objects.get(pk=v2.pk)

    def _facture(self, devis, cle, ttc, statut='emise', reference=None):
        from apps.ventes.tests.test_echeancier_somme_total import (
            facture_tranche)
        ht = (Decimal(ttc) / Decimal('1.18')).quantize(Decimal('0.01'))
        return facture_tranche(
            devis, reference or f'FAC-VNT23-{_nxt()}', cle, ttc, str(ht),
            str(Decimal(ttc) - ht), statut=statut)

    def _contrat(self):
        import json
        from pathlib import Path
        chemin = (Path(__file__).resolve().parents[2] / 'ventes'
                  / 'contract_samples' / 'vente_etat.json')
        return json.loads(chemin.read_text(encoding='utf-8'))

    def test_desacceptation_garde_l_acompte_saisi_a_la_main(self):
        """AARG26 (C-AARG-020) — brouillon automatique porté à la main à 19 000 :
        la dés-acceptation le nomme (refus), il survit, le devis reste accepté.
        Une édition par l'écran facture retire aussi la marque."""
        from apps.ventes.domain.cycle_vie import (
            AnnulationAcceptationBloquee, annuler_acceptation)
        from apps.ventes.domain.facturation_vente import (
            acompte_a_l_acceptation, facturer_vente)
        from apps.ventes.models import Devis, Facture
        devis = self._devis()
        auto = acompte_a_l_acceptation(devis, self.user)
        self.assertIsNotNone(auto.acompte_auto_le)
        facture, _p = facturer_vente(
            devis, nature='acompte', user=self.user,
            montant_ttc=Decimal('19000'), emettre=False)
        self.assertEqual(facture.pk, auto.pk)
        devis.refresh_from_db()
        with self.assertRaises(AnnulationAcceptationBloquee) as ctx:
            annuler_acceptation(devis=devis, user=self.user)
        self.assertIn(f'{facture.reference} (brouillon)', str(ctx.exception))
        facture = Facture.objects.get(pk=facture.pk)
        self.assertEqual(facture.statut, Facture.Statut.BROUILLON)
        self.assertEqual(Decimal(str(facture.total_ttc)), Decimal('19000.00'))
        self.assertEqual(Devis.objects.get(pk=devis.pk).statut, 'accepte')

        autre = acompte_a_l_acceptation(self._devis(), self.user)
        api = APIClient()
        api.force_authenticate(self.user)
        r = api.patch(f'/api/django/ventes/factures/{autre.pk}/',
                      {'note': 'Corrigé à la main'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(Facture.objects.get(pk=autre.pk).acompte_auto_le)

    def test_chaine_kharbachi_et_cles_du_contrat(self):
        from apps.ventes.models import Devis, Paiement
        from apps.ventes.vente_facturation import etat_vente
        v367 = self._devis(remise_globale=Decimal('0'))
        v387 = self._reviser(v367)
        v388 = self._reviser(v387)
        f6 = self._facture(v367, 'materiel', '32700.00')
        f7 = self._facture(v387, 'acompte', '14700.00', statut='payee')
        Paiement.objects.create(
            company=self.company, facture=f7, montant=Decimal('14700'),
            date_paiement=date(2026, 10, 12), mode='virement')
        f8 = self._facture(v388, 'solde', '1600.00')
        v389 = self._devis()
        self._facture(v389, 'acompte', '14700.00')
        etat = etat_vente(Devis.objects.get(pk=v388.pk), self.user)
        self.assertEqual(etat['prix_convenu_ttc'], '49000.00')
        self.assertEqual({f['id'] for f in etat['factures']},
                         {f6.pk, f7.pk, f8.pk})
        self.assertEqual(etat['paye_ttc'], '14700.00')
        self.assertEqual(etat['reste_a_payer_ttc'], '34300.00')
        self.assertEqual([v['id'] for v in etat['versions']],
                         [v367.pk, v387.pk, v388.pk])
        self.assertTrue(etat['est_tete'])
        exemple = self._contrat()['exemple_acompte_paye_solde_a_faire']
        self.assertEqual(set(etat), set(exemple['vente']))
        facture = exemple['vente']['factures'][0]
        servie = next(f for f in etat['factures'] if f['id'] == f7.pk)
        self.assertEqual(set(servie), set(facture))
        self.assertEqual(set(servie['peut']), set(facture['peut']))
        self.assertEqual(set(servie['paiements'][0]),
                         set(facture['paiements'][0]))
        self.assertEqual(set(etat['peut']), set(exemple['vente']['peut']))
        ancienne = etat_vente(Devis.objects.get(pk=v387.pk), self.user)
        self.assertFalse(ancienne['est_tete'])
        self.assertEqual(ancienne['tete_id'], v388.pk)
        self.assertFalse(any(ancienne['peut'].values()))
        self.assertIn('remplacée', ancienne['raison_bloquee'])

    def test_un_brouillon_ne_bloque_rien(self):
        from apps.ventes.tests.test_echeancier_somme_total import (
            ECHEANCIER_LIBRE)
        from apps.ventes.vente_facturation import etat_vente
        devis = self._devis(echeancier=ECHEANCIER_LIBRE)
        brouillon = self._facture(devis, 'acompte', '15000.00',
                                  statut='brouillon',
                                  reference=f'BROUILLON-{_nxt()}')
        etat = etat_vente(devis, self.user)
        self.assertEqual(etat['brouillons_ttc'], '15000.00')
        self.assertEqual(etat['emis_ttc'], '0.00')
        self.assertEqual(etat['reste_a_facturer_ttc'], '34000.00')
        self.assertEqual(etat['reste_a_payer_ttc'], '49000.00')
        # VNT62 / VNT82 (nocturne #726) : le brouillon d'acompte ne ferme pas
        # « Facturer l'acompte » — le geste REPREND ce brouillon (AMET4).
        self.assertTrue(etat['peut']['facturer_acompte'])
        self.assertFalse(etat['peut']['facturer_solde'])
        self.assertEqual(etat['factures'][0]['id'], brouillon.pk)
        self.assertTrue(etat['factures'][0]['peut']['emettre'])
        self.assertTrue(etat['factures'][0]['peut']['supprimer'])
        self.assertEqual(etat['raison_bloquee'],
                         "L'acompte est en brouillon : émettez-le.")
        self.assertEqual(
            [(e['libelle'], e['montant_ttc'])
             for e in etat['prochaines_echeances']],
            [('Livraison du matériel', '29400.00'), ('Solde', '4600.00')])

    def test_revision_en_cours_ferme_tous_les_gestes(self):
        from apps.ventes.vente_facturation import etat_vente
        v1 = self._devis()
        v2 = self._reviser(v1, statut='brouillon')
        v1.refresh_from_db()
        etat = etat_vente(v1, self.user)
        self.assertEqual(etat['revision_en_cours'],
                         {'id': v2.pk, 'reference': v2.reference})
        self.assertTrue(etat['est_tete'])
        self.assertEqual(etat['tete_id'], v1.pk)
        self.assertFalse(any(etat['peut'].values()))
        self.assertEqual(etat['prochaine_action'], 'aucune')
        self.assertTrue(etat['raison_bloquee'].startswith(
            f'Révision {v2.reference} en cours'))

    def test_parite_des_peut_sur_quatre_roles(self):
        from types import SimpleNamespace
        from apps.ventes.vente_facturation import etat_vente
        from apps.facturation.views.facture import FactureViewSet
        from authentication.permissions import (
            IsAdminOrResponsableTier, IsResponsableOrAdmin)
        devis = self._devis()
        self._facture(devis, 'acompte', '14700.00')
        self._facture(devis, 'materiel', '29400.00', statut='brouillon',
                      reference=f'BROUILLON-{_nxt()}')
        roles = [User.objects.create_user(
            username=f'vnt23_{role}_{_nxt()}', password='x',
            role_legacy=role, company=self.company)
            for role in ('admin', 'responsable', 'normal')]
        su = User.objects.create_superuser(
            username=f'vnt23_su_{_nxt()}', password='x', email='')
        su.company = self.company
        su.save(update_fields=['company'])
        for user in roles + [su]:
            with self.subTest(user=user.username):
                req = SimpleNamespace(user=user, method='POST')
                vue = FactureViewSet()
                attendu = (
                    IsAdminOrResponsableTier().has_permission(req, vue)
                    and IsResponsableOrAdmin().has_permission(req, vue))
                etat = etat_vente(devis, user)
                emise, brouillon = etat['factures']
                self.assertEqual(emise['peut']['annuler'], attendu)
                self.assertEqual(brouillon['peut']['supprimer'], attendu)
                self.assertEqual(brouillon['peut']['modifier_montant'],
                                 attendu)
                self.assertEqual(etat['peut']['prix_negocie'], attendu)
        normal = etat_vente(devis, roles[2])
        self.assertFalse(normal['factures'][0]['peut']['annuler'])

    def _v2_avoir_a_confirmer(self):
        """V1 40 000 HT à 10 % + 60 000 à 20 % acceptée et facturée en
        entier, V2 à 30 000 à 10 % acceptée par le flux normal : avoir de
        révision de 11 000,00 TTC à confirmer (ATOT59, ASEC91)."""
        from unittest import mock

        from apps.ventes.domain.cycle_vie import accept_devis
        from apps.ventes.domain.revision import reviser_devis
        from apps.ventes.models import Devis, LigneDevis
        from apps.ventes.tests._quote_engine_common import make_devis
        from apps.ventes.utils.echeancier import creer_facture_tranche
        from apps.ventes.utils.references import create_with_reference

        def accepter(devis):
            Devis.objects.filter(pk=devis.pk).update(
                statut=Devis.Statut.ENVOYE)
            return accept_devis(
                devis=Devis.objects.get(pk=devis.pk), user=self.user,
                nom='Client ATOT59', date_acceptation=date.today(),
                option='sans_batterie')

        with mock.patch('apps.ventes.domain.cycle_vie._send_acceptance_emails'), \
                mock.patch('apps.ventes.domain.cycle_vie._store_signed_pdf'):
            v1 = make_devis(
                self.company, self.user, self.client_obj,
                [('Équipement à 10', '1', '40000', '10'),
                 ('Installation à 20', '1', '60000', '20')],
                reference=f'DEV-ATOT59-{_nxt()}')
            Devis.objects.filter(pk=v1.pk).update(lead=self.lead)
            v1 = accepter(v1)
            while True:
                try:
                    creer_facture_tranche(Devis.objects.get(pk=v1.pk),
                                          self.user, self.company,
                                          create_with_reference)
                except ValueError:
                    break
            v2 = reviser_devis(v1, user=self.user)
            LigneDevis.objects.filter(
                devis=v2, designation='Équipement à 10').update(
                    prix_unitaire=Decimal('30000'))
            v2 = accepter(v2)
        return Devis.objects.get(pk=v2.pk)

    def test_avoir_de_revision_a_confirmer_servi(self):
        """ATOT59 (C-ATOT-VER4-022) — la vente DIT l'avoir de 11000.00 MAD
        TTC à confirmer ; rôle sans palier : faux, phrase absente. Mutant :
        forcer le drapeau à faux ⇒ échec."""
        from apps.ventes.vente_facturation import etat_vente
        v2 = self._v2_avoir_a_confirmer()
        etat = etat_vente(v2, self.user)
        self.assertTrue(etat['peut']['confirmer_avoir_revision'])
        self.assertIn('11 000 DH TTC', _lisible(etat['raison_bloquee']))
        exemple = self._contrat()['exemple_avoir_a_confirmer']['vente']
        self.assertEqual(set(etat['peut']), set(exemple['peut']))
        self.assertTrue(exemple['peut']['confirmer_avoir_revision'])
        normal = User.objects.create_user(
            username=f'atot59_normal_{_nxt()}', password='x',
            role_legacy='normal', company=self.company)
        sans = etat_vente(v2, normal)
        self.assertFalse(sans['peut']['confirmer_avoir_revision'])
        self.assertNotIn('11 000 DH', _lisible(sans['raison_bloquee']))
        # La phrase nomme les factures que l'avoir crédite vraiment.
        api = APIClient()
        api.force_authenticate(self.user)
        emis = api.post(f'/api/django/ventes/devis/{v2.pk}/confirmer-avoir-revision/')
        self.assertEqual(emis.status_code, 200, emis.data)
        for avoir in emis.data['avoirs']:
            self.assertIn(avoir['facture'], etat['raison_bloquee'])

    def test_modification_sur_place_sous_le_facture_le_dit(self):
        """APOD60 — accepté ramené 20 000 TTC sous sa facture émise : la vente
        le dit et nomme la facture ; le geste suit l'instantané ; l'avoir de
        correction efface la phrase. Mutant : garder la seule condition
        ``predecesseurs_acceptes`` ⇒ échec."""
        from apps.ventes.domain.facturation_ops import creer_avoir_facture
        from apps.ventes.models import Avoir, Devis
        from apps.ventes.vente_facturation import etat_vente
        devis = self._devis()
        prix = Decimal(etat_vente(devis, self.user)['prix_convenu_ttc'])
        facture = self._facture(devis, 'solde', str(prix + 20000), statut='payee')
        phrase = ('Facturé au-delà du prix convenu de '
                  '20 000 DH TTC : faites '
                  f'un avoir de correction sur la facture {facture.reference}.')

        def _etat():
            return etat_vente(Devis.objects.get(pk=devis.pk), self.user)
        etat = _etat()
        self.assertIn(phrase, _lisible(etat['raison_bloquee']))
        self.assertFalse(etat['peut']['confirmer_avoir_revision'])
        Devis.objects.filter(pk=devis.pk).update(etude_params={
            'modifie_apres_acceptation': {
                'date': '2026-12-01T10:00:00+00:00', 'instantane': 1}})
        for _lecture in range(2):  # relue : même phrase tant que rien n'est crédité
            etat = _etat()
            self.assertIn(phrase, _lisible(etat['raison_bloquee']))
            self.assertTrue(etat['peut']['confirmer_avoir_revision'])
        creer_avoir_facture(
            facture=facture, user=self.user, motif='Correction',
            type_avoir=Avoir.Type.CORRECTION, montant_ventile={
                'ht': Decimal('16666.67'), 'tva': Decimal('3333.33'),
                'ttc': Decimal('20000.00'), 'ventilation': [
                    {'taux': '20.00', 'base_ht': '16666.67',
                     'montant': '3333.33'}]})
        etat = _etat()
        self.assertNotIn('Facturé au-delà', etat['raison_bloquee'])
        self.assertFalse(etat['peut']['confirmer_avoir_revision'])

    def test_facture_nommee_est_celle_que_l_avoir_credite(self):
        """Acompte, solde plus récent et facture annulée : la phrase nomme la
        facture au plus fort reste, celle que l'avoir crédite."""
        from apps.ventes.domain.facturation_vente import (
            crediter_ecart_de_vente)
        from apps.ventes.models import Devis
        from apps.ventes.vente_facturation import etat_vente
        devis = self._devis()
        prix = Decimal(etat_vente(devis, self.user)['prix_convenu_ttc'])
        grosse = self._facture(devis, 'materiel', str(prix - 1000),
                               statut='payee')
        derniere = self._facture(devis, 'solde', '21000.00')
        annulee = self._facture(devis, 'solde', str(prix * 2),
                                statut='annulee', reference=f'ANN-{_nxt()}')
        raison = etat_vente(Devis.objects.get(pk=devis.pk),
                            self.user)['raison_bloquee']
        self.assertIn(f'un avoir de correction sur la facture '
                      f'{grosse.reference}.', raison)
        self.assertNotIn(derniere.reference, raison)
        self.assertNotIn(annulee.reference, raison)
        avoirs = crediter_ecart_de_vente(
            devis, Decimal('20000.00'), [{'taux': Decimal('20.00'),
                                          'base_ht': Decimal('16666.67'),
                                          'montant': Decimal('3333.33')}],
            user=self.user, motif='Correction')
        self.assertEqual([a.facture_id for a in avoirs], [grosse.pk])

    def test_avoir_de_revision_sans_encaisser_non_propose(self):
        """ASEC91 (C-ASEC-VER6-091) — ``peut.confirmer_avoir_revision`` suit
        le prédicat de la route (palier ET ``encaisser``, ASEC85) : le VRAI
        rôle système Admin Ventes (palier sans ``encaisser``) ⇒ faux,
        ``raison_bloquee`` inchangée ; le compte hérité responsable
        (``encaisser`` par repli) ⇒ vrai. Mutant : ôter ``and encaisse`` ⇒
        échec."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ADMIN_VENTES_PERMISSIONS
        from apps.ventes.vente_facturation import (
            etat_vente, peut_gerer_la_vente)
        v2 = self._v2_avoir_a_confirmer()
        self.assertNotIn('encaisser', ADMIN_VENTES_PERMISSIONS)
        admin_ventes = User.objects.create_user(
            username=f'asec91_av_{_nxt()}', password='x',
            role_legacy='responsable', company=self.company,
            role=Role.objects.create(
                company=self.company, nom='Admin Ventes', est_systeme=True,
                permissions=list(ADMIN_VENTES_PERMISSIONS)))
        self.assertTrue(peut_gerer_la_vente(admin_ventes))  # le palier passe
        herite = etat_vente(v2, self.user)
        self.assertTrue(herite['peut']['confirmer_avoir_revision'])
        etat = etat_vente(v2, admin_ventes)
        self.assertFalse(etat['peut']['confirmer_avoir_revision'])
        self.assertEqual(etat['raison_bloquee'], herite['raison_bloquee'])
