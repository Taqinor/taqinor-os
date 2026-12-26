"""AFAC11 (C-AFAC-004) — « Remettre en brouillon » n'est permis que sur une
facture SANS argent rattaché (paiements, avances ventilées, notes de débit,
retenues subies, avoirs actifs), sous verrou, en révoquant le lien de paiement
actif.

Rejoue la sonde FBC-4 (avance ventilée / note de débit / RAS : 200 ; lien
toujours en_attente). Endpoint, services et modèles réels, aucun mock.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_afac_remettre_brouillon_argent"
"""
from datetime import date
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.events import reste_du_facture_augmente

User = get_user_model()
_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


def _lisible(phrase):
    """Espaces insécables du formateur commun ramenés à l'espace simple."""
    return phrase.replace('\xa0', ' ').replace('\u202f', ' ')


class DecrireArgentRattacheTests(SimpleTestCase):
    """ACHT2010 — la phrase de la boîte : « 3 000 DH », les centimes seulement
    s'il y en a, et rien pour une nature sans argent."""

    def test_montants_ecrits_par_le_formateur_commun(self):
        from apps.ventes.domain.encaissements import decrire_argent_rattache
        phrase = decrire_argent_rattache({
            'paiements': Decimal('3000.00'), 'affectations': Decimal('0'),
            'retenues': Decimal('1250.50'), 'avoirs_actifs': None})
        self.assertEqual(
            _lisible(phrase),
            'paiements 3 000 DH, retenues à la source subies 1 250,50 DH')


class RemettreBrouillonArgentTests(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from authentication.models import Company
        self.company = Company.objects.create(
            nom='AFAC11 Co', slug=f'afac11-co-{_nxt()}')
        self.user = User.objects.create_user(
            username=f'afac11_resp_{_nxt()}', password='x',
            role_legacy='responsable', company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Brouillon', prenom='AFAC11',
            email=f'afac11-{_nxt()}@example.invalid')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')
        from apps.ventes.models import Facture
        ttc = Decimal('50000')
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-AFAC11-{_nxt():04d}',
            client=self.client_obj, statut='emise', taux_tva=Decimal('20'),
            montant_ht=ttc / Decimal('1.2'), montant_tva=ttc / Decimal('6'),
            montant_ttc=ttc)

    def _remettre(self):
        return self.api.post(
            f'/api/django/ventes/factures/{self.facture.id}/remettre-brouillon/',
            {}, format='json')

    def _assert_refus_intact(self, r, nature):
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(nature, r.data['detail'])
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'emise')
        self.assertEqual(self.facture.total_ttc, Decimal('50000'))

    def test_avance_ventilee_refuse(self):
        from apps.ventes.domain.encaissements import (
            enregistrer_avance, ventiler_avance,
        )
        avance = enregistrer_avance(
            company=self.company, client=self.client_obj,
            montant=Decimal('30000'), date_paiement=date(2026, 10, 1),
            mode='virement', created_by=self.user)
        ventiler_avance(paiement=avance, facture=self.facture,
                        montant=Decimal('30000'), user=self.user)
        self.assertFalse(self.facture.paiements.exists())
        r = self._remettre()
        self._assert_refus_intact(r, 'avances ventilées')
        self.assertEqual(
            self.facture.affectations_paiement.count(), 1)

    def test_note_debit_refuse(self):
        from apps.ventes.models import NoteDebit
        NoteDebit.objects.create(
            company=self.company, reference=f'ND-AFAC11-{_nxt()}',
            facture=self.facture, client=self.client_obj, statut='emise',
            motif='Complément', montant_ht=Decimal('1000'),
            montant_tva=Decimal('200'), montant_ttc=Decimal('1200'))
        r = self._remettre()
        self._assert_refus_intact(r, 'notes de débit')

    def test_retenue_refuse(self):
        from apps.ventes.models import RetenueSubie
        RetenueSubie.objects.create(
            company=self.company, facture=self.facture,
            type_retenue='ras_tva', taux=Decimal('75'),
            base=Decimal('8333.33'), montant=Decimal('6250'))
        r = self._remettre()
        self._assert_refus_intact(r, 'retenues')

    def test_lien_actif_revoque(self):
        from apps.ventes.domain.encaissements import create_payment_link
        from apps.ventes.models import PaymentLink
        lien = create_payment_link(facture=self.facture)
        self.assertEqual(lien.statut, PaymentLink.Statut.EN_ATTENTE)
        r = self._remettre()
        self.assertEqual(r.status_code, 200, r.data)
        self.facture.refresh_from_db()
        lien.refresh_from_db()
        self.assertEqual(self.facture.statut, 'brouillon')
        self.assertEqual(lien.statut, PaymentLink.Statut.ANNULE)
        # CLAUSE CLIENT : la page publique ne propose plus de payer.
        pub = APIClient().get(f'/api/django/public/pay/{lien.token}/')
        if pub.status_code == 200:
            self.assertEqual(pub.data['statut'], 'annule')
            self.assertTrue(pub.data['expire'])
        else:
            self.assertEqual(pub.status_code, 404)


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ──────────────
# Pour CORRIGER une facture, le Directeur la remet en brouillon à tout statut
# vivant, argent compris : les refus restent ceux de l'équipe, marqués pour
# lui ; sur l'en-tête, la facture redevient brouillon avec ses paiements, et
# sa réémission garde le numéro et redérive le statut de son reste dû.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
REFUS_STATUT = ('Seule une facture émise (sans paiement ni avoir) peut être '
                'remise en brouillon.')


class PasseOutreRemettreBrouillonTests(TestCase):
    def setUp(self):
        from apps.crm.models import Client
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
        )
        from authentication.models import Company
        self.company = Company.objects.create(
            nom='AFAC11 Passe-outre', slug=f'afac11-po-{_nxt()}')
        role_dir = Role.objects.create(
            company=self.company, nom=f'Directeur {_nxt()}', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.directeur = User.objects.create_user(
            username=f'afac11_po_dir_{_nxt()}', password='x',
            company=self.company)
        self.directeur.role = role_dir
        self.directeur.save(update_fields=['role'])
        # Le Responsable porte ``encaisser`` : la route lui est ouverte, seul
        # le gel lui répond.
        role_resp = Role.objects.create(
            company=self.company, nom=f'Responsable {_nxt()}',
            permissions=list(RESPONSABLE_PERMISSIONS) + ['encaisser'])
        self.responsable = User.objects.create_user(
            username=f'afac11_po_resp_{_nxt()}', password='x',
            company=self.company)
        self.responsable.role = role_resp
        self.responsable.save(update_fields=['role'])
        self.client_obj = Client.objects.create(
            company=self.company, nom='Payée', prenom='AFAC11',
            email=f'afac11-po-{_nxt()}@example.invalid')
        from apps.ventes.models import Facture, Paiement
        ttc = Decimal('50000')
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-AFAC11PO-{_nxt():04d}',
            client=self.client_obj, statut='payee', taux_tva=Decimal('20'),
            libelle='Installation solaire',
            montant_ht=ttc / Decimal('1.2'), montant_tva=ttc / Decimal('6'),
            montant_ttc=ttc)
        self.paiement = Paiement.objects.create(
            company=self.company, facture=self.facture, montant=ttc,
            date_paiement=date(2026, 11, 2), mode='virement')

    def _api(self, user):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _remettre(self, user, **extra):
        return self._api(user).post(
            f'/api/django/ventes/factures/{self.facture.id}/remettre-brouillon/',
            {}, format='json', **extra)

    def _journal(self):
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            object_id=str(self.facture.pk),
            detail__startswith='Passe-outre du directeur')

    def test_sans_entete_409_marque_pour_le_directeur_seulement(self):
        r = self._remettre(self.directeur)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], REFUS_STATUT)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        # ACHT2010 — le montant s'écrit comme partout, jamais « 50000.00 MAD ».
        self.assertIn('paiements 50 000 DH', _lisible(r.data['passe_outre_effet']))
        self.assertIn('reste attaché', r.data['passe_outre_effet'])
        self.assertIn(self.facture.reference, r.data['passe_outre_effet'])
        r = self._remettre(self.responsable)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data, {'detail': REFUS_STATUT})
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'payee')
        self.assertFalse(self._journal().exists())

    def test_entete_responsable_reste_409(self):
        r = self._remettre(self.responsable, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data, {'detail': REFUS_STATUT})
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'payee')
        self.assertFalse(self._journal().exists())

    def test_entete_directeur_remet_en_brouillon_puis_reemet_payee(self):
        reference = self.facture.reference
        with mock.patch.object(reste_du_facture_augmente, 'send') as hausse:
            r = self._remettre(self.directeur, **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        # Le quitus émis se relit : un brouillon ne compte plus.
        self.assertEqual(
            [(a.kwargs['facture'].pk, a.kwargs['source'])
             for a in hausse.call_args_list],
            [(self.facture.pk, 'remise_brouillon')])
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'brouillon')
        self.assertEqual(self.facture.reference, reference)
        # Les paiements restent attachés : rien n'est perdu.
        self.assertEqual(list(self.facture.paiements.values_list('pk', flat=True)),
                         [self.paiement.pk])
        self.assertEqual(self._journal().count(), 1)
        # Réémise : même numéro, statut redérivé de son reste dû (payée).
        r = self._api(self.directeur).post(
            f'/api/django/ventes/factures/{self.facture.id}/emettre/',
            {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.reference, reference)
        self.assertEqual(self.facture.statut, 'payee')
        self.assertEqual(self.facture.montant_paye, Decimal('50000'))
        self.assertEqual(self.facture.montant_du, Decimal('0'))

    def test_immutabilite_societe_jamais_proposee(self):
        """XFAC24 est un réglage de la société, pas un gel par statut : il
        tient pour le Directeur, en-tête compris, et ne lui est pas proposé."""
        from apps.parametres.models import CompanyProfile
        profile = CompanyProfile.get(company=self.company)
        profile.factures_immuables = True
        profile.save(update_fields=['factures_immuables'])
        for extra in ({}, ENTETE):
            r = self._remettre(self.directeur, **extra)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn('Facture immuable', r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'payee')
        self.assertFalse(self._journal().exists())

    def _baisser(self, ttc):
        """L'équipe corrige le brouillon : son total descend à ``ttc``."""
        self.facture.refresh_from_db()
        self.facture.montant_ht = ttc / Decimal('1.2')
        self.facture.montant_tva = ttc / Decimal('6')
        self.facture.montant_ttc = ttc
        self.facture.save(update_fields=['montant_ht', 'montant_tva', 'montant_ttc'])

    def test_reemission_sous_le_paye_refusee(self):
        """APOD63 — payée 50 000, ramenée à 30 000 : « Émettre » dit les deux
        montants et n'écrit rien."""
        from apps.ventes.models import Paiement
        reference = self.facture.reference
        self.assertEqual(
            self._remettre(self.directeur, **ENTETE).status_code, 200)
        self._baisser(Decimal('30000'))
        r = self._api(self.responsable).post(
            f'/api/django/ventes/factures/{self.facture.id}/emettre/',
            {}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(set(r.data), {'detail', 'code'})
        self.assertEqual(r.data['code'], 'total_sous_le_paye')
        self.assertEqual(
            r.data['detail'].replace('\xa0', ' '),
            'déjà payé 50 000,00 MAD, nouveau total 30 000,00 MAD : remontez '
            "le total ou rendez le trop-perçu avant d'émettre")
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'brouillon')
        self.assertEqual(self.facture.reference, reference)
        # Aucune avance créée : le seul paiement est celui d'origine.
        self.assertEqual(
            list(Paiement.objects.filter(company=self.company)
                 .values_list('pk', 'facture_id', 'montant')),
            [(self.paiement.pk, self.facture.pk, Decimal('50000'))])

    def _emettre(self, user, **extra):
        r = self._api(user).post(
            f'/api/django/ventes/factures/{self.facture.id}/emettre/',
            {}, format='json', **extra)
        self.facture.refresh_from_db()
        return r

    def test_reemission_sous_le_paye_credite_le_trop_percu(self):
        """APOD73 — payée 50 000, ramenée à 30 000 : le Directeur lit le
        montant crédité, puis 20 000 deviennent une avance de son client."""
        from apps.ventes.models import Paiement
        self.assertEqual(
            self._remettre(self.directeur, **ENTETE).status_code, 200)
        self._baisser(Decimal('30000'))
        r = self._emettre(self.directeur)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'total_sous_le_paye')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertEqual(
            r.data['passe_outre_effet'].replace('\xa0', ' '),
            'Le trop-perçu de 20 000,00 MAD sera crédité en avance au client '
            f'{self.client_obj}, imputable ou remboursable')
        # L'en-tête d'un responsable ne lève rien, et rien ne lui est proposé.
        r = self._emettre(self.responsable, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(set(r.data), {'detail', 'code'})
        self.assertEqual(self.facture.statut, 'brouillon')
        self.assertEqual(Paiement.objects.filter(company=self.company).count(), 1)
        self.assertEqual(self._journal().count(), 1)  # la remise en brouillon

        r = self._emettre(self.directeur, **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.facture.statut, 'payee')
        self.assertEqual(self.facture.montant_paye, Decimal('30000'))
        self.assertEqual(self.facture.montant_du, Decimal('0'))
        avance = Paiement.objects.get(company=self.company, facture__isnull=True)
        self.assertEqual(avance.client_id, self.client_obj.pk)
        self.assertEqual(avance.montant_disponible, Decimal('20000'))
        self.assertEqual(avance.reference, self.facture.reference)
        self.assertEqual(self._journal().count(), 2)

    def test_motif_ecrit_inscrit_au_journal(self):
        """L5 Chantiers lot 5 (D4) — le motif du dialogue, envoyé en JSON :
        remise en brouillon et émission répondent 200 et l'inscrivent."""
        url = f'/api/django/ventes/factures/{self.facture.id}/'
        r = self._api(self.directeur).post(
            url + 'remettre-brouillon/', {'motif_passe_outre': 'Total à corriger'},
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self._baisser(Decimal('30000'))
        r = self._api(self.directeur).post(
            url + 'emettre/', {'motif_passe_outre': 'Accord du client'},
            format='json', **ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'payee')
        lignes = list(self._journal().order_by('pk').values_list('detail', flat=True))
        self.assertEqual(len(lignes), 2, lignes)
        self.assertTrue(lignes[0].endswith(' — motif : Total à corriger'), lignes)
        self.assertIn('Émission de la facture', lignes[1])
        self.assertTrue(lignes[1].endswith(' — motif : Accord du client'), lignes)

    def test_corps_illisible_refuse_sans_rien_emettre(self):
        """D4 — un corps que la route ne lit pas (formulaire encodé) est
        refusé AVANT l'émission : jamais une facture émise sur une réponse
        d'échec, ni sans sa ligne au journal."""
        from apps.ventes.models import Paiement
        self.assertEqual(
            self._remettre(self.directeur, **ENTETE).status_code, 200)
        self._baisser(Decimal('30000'))
        r = self._api(self.directeur).post(
            f'/api/django/ventes/factures/{self.facture.id}/emettre/',
            'motif_passe_outre=Accord', content_type='application/x-www-form-urlencoded',
            **ENTETE)
        self.assertEqual(r.status_code, 415, r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'brouillon')
        self.assertEqual(Paiement.objects.filter(company=self.company).count(), 1)
        self.assertEqual(self._journal().count(), 1)  # la remise en brouillon

    def test_reemission_deduction_au_dela_du_total_jamais_proposee(self):
        """Le trop vient d'une retenue, pas d'argent encaissé : aucune avance
        à créer, le refus tient pour le Directeur, en-tête compris."""
        from apps.ventes.models import RetenueSubie
        self.assertEqual(
            self._remettre(self.directeur, **ENTETE).status_code, 200)
        self.paiement.montant = Decimal('1000')
        self.paiement.save(update_fields=['montant'])
        RetenueSubie.objects.create(
            company=self.company, facture=self.facture,
            type_retenue='ras_tva', taux=Decimal('75'),
            base=Decimal('8333.33'), montant=Decimal('6250'))
        self._baisser(Decimal('3000'))
        for extra in ({}, ENTETE):
            r = self._emettre(self.directeur, **extra)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(set(r.data), {'detail', 'code'})
        self.assertEqual(self.facture.statut, 'brouillon')

    def _envoyee(self):
        """La facture est partie par e-mail ; son PDF est stocké."""
        from apps.ventes.models import EmailLog
        EmailLog.objects.create(
            company=self.company, facture=self.facture,
            direction=EmailLog.Direction.SORTANT,
            statut=EmailLog.Statut.ENVOYE)
        self.facture.fichier_pdf = (
            f'factures/{self.company.pk}/{self.facture.reference}.pdf')
        self.facture.save(update_fields=['fichier_pdf'])
        return self.facture.fichier_pdf

    def test_facture_envoyee_copie_figee_avant_brouillon(self):
        """APOD69 — la dernière version rendue se relit à l'octet près sous sa
        propre clé, nommée au journal et au fil, après un nouveau rendu."""
        from apps.ventes.models import FactureActivity
        from apps.ventes.utils import pdf
        courante = self._envoyee()
        magasin = {courante: b'%PDF version envoyee'}
        with mock.patch.object(pdf, 'download_pdf', magasin.__getitem__), \
                mock.patch.object(pdf, '_upload_pdf',
                                  lambda octets, cle: magasin.update({cle: octets})):
            r = self._remettre(self.directeur)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn('la dernière version rendue est gardée',
                          r.data['passe_outre_effet'])
            self.assertEqual(list(magasin), [courante])
            r = self._remettre(self.directeur, **ENTETE)
            self.assertEqual(r.status_code, 200, r.data)
            # La version corrigée est rendue sous la même clé qu'avant.
            pdf._upload_pdf(b'%PDF version corrigee', courante)
        figee, = set(magasin) - {courante}
        self.assertTrue(figee.startswith(
            f'factures/{self.company.pk}/envois/{self.facture.reference}-'), figee)
        self.assertEqual(magasin[figee], b'%PDF version envoyee')
        self.assertIn(figee, self._journal().get().detail)
        self.assertEqual(self.facture.activites.filter(
            kind=FactureActivity.Kind.NOTE, body__contains=figee).count(), 1)

    def test_facture_envoyee_stockage_en_panne_rien_n_est_ecrit(self):
        from botocore.exceptions import EndpointConnectionError
        from apps.ventes.utils import pdf
        self._envoyee()
        with mock.patch.object(pdf, 'download_pdf', side_effect=(
                EndpointConnectionError(endpoint_url='http://stockage'))):
            r = self._remettre(self.directeur, **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn('stockage indisponible', r.data['detail'])
        self.assertNotIn('passe_outre', r.data)
        self.facture.refresh_from_db()
        self.assertEqual(self.facture.statut, 'payee')
        self.assertFalse(self._journal().exists())


class FigerPdfEnvoyeTests(SimpleTestCase):
    """APOD69 — la copie seule, stockage en mémoire, sans base."""

    def _figer(self, magasin, fichier_pdf='factures/3/FAC-1.pdf', panne=None):
        from botocore.exceptions import ClientError
        from apps.ventes.utils import pdf

        def lire(cle):
            if panne or cle not in magasin:
                raise ClientError({'Error': {'Code': panne or 'NoSuchKey'}},
                                  'GetObject')
            return magasin[cle]
        with mock.patch.object(pdf, 'download_pdf', lire), \
                mock.patch.object(pdf, '_upload_pdf',
                                  lambda octets, cle: magasin.update({cle: octets})):
            return pdf.figer_pdf_envoye(mock.Mock(
                fichier_pdf=fichier_pdf, company_id=3, reference='FAC-1'))

    def test_memes_octets_sous_une_cle_a_part(self):
        magasin = {'factures/3/FAC-1.pdf': b'v1'}
        cle = self._figer(magasin)
        self.assertRegex(cle, r'^factures/3/envois/FAC-1-\d{8}T\d+\.pdf$')
        self.assertEqual(magasin, {'factures/3/FAC-1.pdf': b'v1', cle: b'v1'})

    def test_rien_a_garder(self):
        self.assertIsNone(self._figer({}, fichier_pdf=''))
        self.assertIsNone(self._figer({}))

    def test_stockage_en_panne_refuse(self):
        from core.conflit_etat import ConflitEtat
        with self.assertRaises(ConflitEtat):
            self._figer({}, panne='InternalError')


class RefusTotalSousLePayeTests(SimpleTestCase):
    """APOD63 — le prédicat seul, sans base."""

    def _refus(self, reference='FAC-202612-0001', statut='brouillon',
               crediter=False, client_id=1, **termes):
        from apps.facturation.reemission import refus_total_sous_le_paye
        d = dict.fromkeys(('facture', 'notes_debit', 'paye', 'retenues',
                           'avoirs', 'abandons'), Decimal('0'))
        d.update({cle: Decimal(v) for cle, v in termes.items()})
        with mock.patch('apps.facturation.models.decomposition_du',
                        return_value=d):
            motif = refus_total_sous_le_paye(
                mock.Mock(reference=reference, statut=statut,
                          client_id=client_id), crediter=crediter)
        return motif and motif.replace('\xa0', ' ')

    def test_dit_les_deux_montants(self):
        self.assertEqual(
            self._refus(facture='6000', paye='10000'),
            'déjà payé 10 000,00 MAD, nouveau total 6 000,00 MAD : remontez '
            "le total ou rendez le trop-perçu avant d'émettre")

    def test_retenue_et_note_de_debit_comptent(self):
        motif = self._refus(facture='6000', notes_debit='500', paye='6000',
                            retenues='1000')
        self.assertIn('déjà payé ou déduit 7 000,00 MAD', motif)
        self.assertIn('nouveau total 6 500,00 MAD', motif)

    def test_laisse_passer(self):
        self.assertIsNone(self._refus(facture='10000', paye='10000'))
        self.assertIsNone(self._refus(facture='9999.99', paye='10000'))
        self.assertIsNone(self._refus(facture='10000', notes_debit='500',
                                      paye='10500'))
        self.assertIsNone(self._refus(reference='BROUILLON-7', facture='1',
                                      paye='10000'))
        self.assertIsNone(self._refus(statut='emise', facture='1', paye='2'))

    def test_crediter_ouvre_seulement_si_tout_passe_en_avance(self):
        """APOD73 — ni sans client, ni quand le trop vient de déductions."""
        self.assertIsNone(
            self._refus(crediter=True, facture='6000', paye='10000'))
        self.assertIsNotNone(self._refus(
            crediter=True, client_id=None, facture='6000', paye='10000'))
        self.assertIsNotNone(self._refus(
            crediter=True, facture='3000', paye='1000', retenues='6250'))


class ProfilLuSansCreationTests(TestCase):
    """Profil société — les actions facture qui ne font que LIRE le profil
    (création, remise en brouillon, marquer payée, export UBL) passent par
    ``CompanyProfile.lire`` : une société sans profil reste sans profil.
    ``CompanyProfile.get`` est un get_or_create — la ligne créée par une
    lecture périmait les simulations de calepinage. ``lire`` est espionné
    (``wraps``), jamais remplacé : le comportement joué est le vrai."""

    def setUp(self):
        from apps.crm.models import Client
        from apps.parametres.models import CompanyProfile
        from apps.ventes.models import Facture
        from authentication.models import Company
        self.CompanyProfile = CompanyProfile
        self.company = Company.objects.create(
            nom='Profil lu Co', slug=f'profil-lu-co-{_nxt()}')
        self.responsable = User.objects.create_user(
            username=f'profil_lu_resp_{_nxt()}', password='x',
            role_legacy='responsable', company=self.company)
        self.admin = User.objects.create_user(
            username=f'profil_lu_admin_{_nxt()}', password='x',
            role_legacy='admin', company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Profil', prenom='Lu',
            email=f'profil-lu-{_nxt()}@example.invalid')
        ttc = Decimal('12000')
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-PROFIL-{_nxt():04d}',
            client=self.client_obj, statut='emise', taux_tva=Decimal('20'),
            montant_ht=ttc / Decimal('1.2'), montant_tva=ttc / Decimal('6'),
            montant_ttc=ttc)
        CompanyProfile.objects.filter(company=self.company).delete()

    def _api(self, user):
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
        return api

    def _joue_sans_creer(self, geste):
        from unittest import mock
        with mock.patch.object(self.CompanyProfile, 'lire',
                               wraps=self.CompanyProfile.lire) as lu:
            r = geste()
        self.assertLess(r.status_code, 500, getattr(r, 'data', r))
        lu.assert_any_call(company=self.company)
        self.assertFalse(
            self.CompanyProfile.objects.filter(company=self.company).exists())
        return r

    def test_creation_de_facture_devise_et_escompte(self):
        r = self._joue_sans_creer(lambda: self._api(self.responsable).post(
            '/api/django/ventes/factures/',
            {'client': self.client_obj.id, 'taux_tva': '20.00'},
            format='json'))
        self.assertEqual(r.status_code, 201, r.data)

    def test_remise_en_brouillon(self):
        self._joue_sans_creer(lambda: self._api(self.responsable).post(
            f'/api/django/ventes/factures/{self.facture.id}/remettre-brouillon/',
            {}, format='json'))

    def test_marquer_payee(self):
        # Reste dû 12 000 > tolérance par défaut (0) : refus 409 APRÈS lecture.
        self._joue_sans_creer(lambda: self._api(self.admin).post(
            f'/api/django/ventes/factures/{self.facture.id}/marquer-payee/',
            {'motif': 'Réglé hors ERP'}, format='json'))

    def test_export_ubl(self):
        r = self._joue_sans_creer(lambda: self._api(self.responsable).get(
            f'/api/django/ventes/factures/{self.facture.id}/ubl/'))
        self.assertEqual(r.status_code, 200)


class SuppressionPaiementAnnonceeTests(SimpleTestCase):
    """Supprimer un paiement fait remonter le reste dû : l'événement part, le
    quitus émis est relu (``apps/documents/receivers.py``)."""

    def _supprimer(self, facture):
        from apps.facturation.suppression import supprimer_paiement
        with mock.patch('apps.ventes.domain.encaissements'
                        '.recalculer_statut_paiement') as recalcul, \
                mock.patch.object(reste_du_facture_augmente, 'send') as hausse:
            supprimer_paiement(mock.Mock(facture=facture), user=None)
        self.assertEqual(recalcul.called, facture is not None)
        return [(a.kwargs['facture'], a.kwargs['company'], a.kwargs['source'])
                for a in hausse.call_args_list]

    def test_suppression_annonce_la_hausse_du_reste_du(self):
        facture = mock.Mock()
        self.assertEqual(self._supprimer(facture),
                         [(facture, facture.company, 'suppression_paiement')])

    def test_avance_sans_facture_n_annonce_rien(self):
        self.assertEqual(self._supprimer(None), [])
