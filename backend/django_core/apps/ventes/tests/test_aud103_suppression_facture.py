"""AUD103 (FICHE-DEL) — supprimer une facture n'emporte plus les encaissements.

``FactureViewSet`` ne surchargeait NI ``destroy`` NI ``perform_destroy`` :
DRF appelait ``instance.delete()`` nu. Conséquences prouvées par lecture des
``on_delete`` un par un :

  * aucune garde de statut — une facture ÉMISE, EN_RETARD ou PAYÉE se
    supprimait aussi bien qu'un brouillon, alors qu'``annuler`` refuse
    explicitement une facture payée ;
  * aucun verrou de période — la garde YLEDG3 était câblée en sept points,
    jamais sur ``destroy`` ;
  * la cascade emportait ``Paiement`` (des MAD réellement encaissés), pendant
    que l'écriture au grand livre — non liée par FK — survivait en orphelin ;
  * « admin seulement » était FAUX : ``IsAdminRole`` passe pour tout rôle
    portant ``roles_gerer``, donc un « Directeur » supprimait une facture
    payée et ses encaissements.
"""
from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Avoir, Facture, LigneFacture, Paiement
from authentication.models import Company

User = get_user_model()
_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


def _auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class TestSuppressionFacture(TestCase):
    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import ALL_PERMISSIONS

        self.company, _ = Company.objects.get_or_create(
            slug='aud103-co', defaults={'nom': 'AUD103 Co'})
        # Un rôle « Directeur » PORTEUR de roles_gerer mais SANS superuser :
        # c'est exactement le profil que l'ancien IsAdminRole laissait entrer.
        self.role_directeur = Role.objects.create(
            company=self.company, nom=f'Directeur {_nxt()}',
            permissions=ALL_PERMISSIONS)
        self.directeur = User.objects.create_user(
            username=f'aud103_dir_{_nxt()}', password='x',
            role=self.role_directeur, role_legacy='admin',
            company=self.company)
        self.superuser = User.objects.create_superuser(
            username=f'aud103_su_{_nxt()}', password='x', email='')
        self.superuser.company = self.company
        self.superuser.role_legacy = 'admin'
        self.superuser.save(update_fields=['company', 'role_legacy'])
        self.api_dir = _auth(self.directeur)
        self.api_su = _auth(self.superuser)
        self.client_obj = Client.objects.create(
            company=self.company, nom='AUD103', prenom='Client',
            email='aud103@example.com', telephone='+212600000103')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku=f'AUD103-{_nxt()}',
            prix_vente=Decimal('5000'), quantite_stock=10)

    def _facture(self, statut=Facture.Statut.BROUILLON, avec_ligne=True,
                 reference=None):
        n = _nxt()
        facture = Facture.objects.create(
            company=self.company,
            reference=f'FAC-AUD103-{n:04d}' if reference is None else reference,
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'))
        if avec_ligne:
            LigneFacture.objects.create(
                facture=facture, produit=self.produit,
                designation='Onduleur', quantite=Decimal('1'),
                prix_unitaire=Decimal('5000'), taux_tva=Decimal('20'))
        return facture

    def _url(self, facture):
        return f'/api/django/ventes/factures/{facture.id}/'

    # ── Le scénario destructeur exact : ÉMISE + paiement ──────────────────

    def test_facture_emise_avec_paiement_refusee_et_paiement_intact(self):
        facture = self._facture(statut=Facture.Statut.EMISE)
        paiement = Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal('1000'),
            date_paiement=date(2026, 3, 1), mode='virement')
        resp = self.api_su.delete(self._url(facture))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertTrue(Paiement.objects.filter(pk=paiement.pk).exists())

    def test_suppression_relit_le_statut_sous_verrou(self):
        """ACNC5 (C-ACNC-002) — un brouillon chargé par la vue puis passé
        « émise / FAC-… » en base (l'émission a gagné le verrou) : la
        suppression sur l'instance chargée répond 409 et la facture émise,
        numérotée, reste en base. Mutant : garder `instance.statut` ⇒ supprimée."""
        from apps.facturation.views.facture import FactureViewSet
        from core.conflit_etat import ConflitEtat
        brouillon = self._facture()
        Facture.objects.filter(pk=brouillon.pk).update(
            reference=f'BROUILLON-{brouillon.pk}')
        chargee = Facture.objects.get(pk=brouillon.pk)
        Facture.objects.filter(pk=brouillon.pk).update(
            statut=Facture.Statut.EMISE, reference=f'FAC-ACNC5-{_nxt()}')
        with self.assertRaises(ConflitEtat):
            FactureViewSet().perform_destroy(chargee)
        relue = Facture.objects.get(pk=brouillon.pk)
        self.assertEqual(relue.statut, Facture.Statut.EMISE)
        self.assertTrue(relue.reference.startswith('FAC-ACNC5-'))

    def test_facture_payee_refusee(self):
        facture = self._facture(statut=Facture.Statut.PAYEE)
        resp = self.api_su.delete(self._url(facture))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())

    def test_brouillon_avec_paiement_refuse(self):
        """Un brouillon qui porte de l'argent n'est pas supprimable non plus."""
        facture = self._facture()
        Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal('10'),
            date_paiement=date(2026, 3, 1), mode='especes')
        resp = self.api_su.delete(self._url(facture))
        self.assertEqual(resp.status_code, 409, resp.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())

    # ── VNT13 (D-VNT-1, arbitrage 5) — palier responsable/admin ET un code
    # d'écriture ventes_* : le Directeur non superutilisateur et le
    # Responsable annulent et suppriment un brouillon ; jamais un Commercial
    # (codes ventes sans palier), un Technicien responsable ni un Admin RH
    # (palier responsable sans aucun code ventes_*). ─────────────────────

    def _api_role(self, nom, permissions):
        from apps.roles.models import Role
        role = Role.objects.create(
            company=self.company, nom=f'{nom} {_nxt()}',
            permissions=list(permissions))
        return _auth(User.objects.create_user(
            username=f'vnt13_{_nxt()}', password='x', role=role,
            role_legacy='normal', company=self.company))

    def test_vnt13_annuler_et_supprimer_palier_et_code_ventes(self):
        from apps.roles.permissions_registre import (
            ADMIN_RH_PERMISSIONS, COMMERCIAL_PERMISSIONS,
            RESPONSABLE_PERMISSIONS, TECHNICIEN_RESP_PERMISSIONS,
        )
        self.assertTrue(self.directeur.is_admin_role)
        self.assertFalse(self.directeur.is_superuser)
        cas = (
            ('Directeur', self.api_dir, True, True),
            ('Responsable', self._api_role(
                'Responsable', RESPONSABLE_PERMISSIONS), True, False),
            ('Commercial', self._api_role(
                'Commercial', COMMERCIAL_PERMISSIONS), False, False),
            ('Technicien responsable', self._api_role(
                'Technicien responsable', TECHNICIEN_RESP_PERMISSIONS), False, False),
            ('Admin RH', self._api_role('Admin RH', ADMIN_RH_PERMISSIONS),
             False, False),
        )
        # ASEC90 (D-ASEC-VER6-1 = exiger_encaisser) : annuler une facture à
        # référence légale émet un avoir de contre-passation ⇒ il faut
        # ``encaisser`` (Directeur) ; le Responsable garde la suppression du
        # brouillon provisoire.
        for nom, api, autorise, annule in cas:
            with self.subTest(role=nom):
                # Référence vide → « BROUILLON-<id> » (hors série légale).
                brouillon = self._facture(reference='', avec_ligne=False)
                r = api.delete(self._url(brouillon))
                self.assertEqual(r.status_code, 204 if autorise else 403,
                                 getattr(r, 'data', r))
                self.assertEqual(
                    Facture.objects.filter(pk=brouillon.pk).exists(),
                    not autorise)
                emise = self._facture(statut=Facture.Statut.EMISE)
                r = api.post(self._url(emise) + 'annuler/', {}, format='json')
                self.assertEqual(r.status_code, 200 if annule else 403,
                                 getattr(r, 'data', r))
                emise.refresh_from_db()
                self.assertEqual(emise.statut == Facture.Statut.ANNULEE,
                                 annule)

    # ── ProtectedError traduit, plus une 500 ──────────────────────────────

    def test_facture_avec_avoir_repond_409_francais(self):
        facture = self._facture(reference='')  # VNT14 : brouillon provisoire
        Avoir.objects.create(
            company=self.company, reference=f'AV-AUD103-{_nxt()}',
            facture=facture, client=self.client_obj,
            statut=Avoir.Statut.EMISE, taux_tva=Decimal('20'),
            montant_ht=Decimal('100'), montant_tva=Decimal('20'),
            montant_ttc=Decimal('120'))
        resp = self.api_su.delete(self._url(facture))
        self.assertEqual(resp.status_code, 409, getattr(resp, 'data', resp))
        self.assertIn('avoir', str(resp.data).lower())
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())

    # ── Le cas légitime reste possible ────────────────────────────────────

    def test_brouillon_nu_reste_supprimable_par_le_superutilisateur(self):
        facture = self._facture(reference='', avec_ligne=False)
        resp = self.api_su.delete(self._url(facture))
        self.assertEqual(resp.status_code, 204, getattr(resp, 'data', resp))
        self.assertFalse(Facture.objects.filter(pk=facture.pk).exists())

    # ── VNT14 (D-VNT-1) — seul un « BROUILLON-<id> » se supprime : une
    # référence légale remise en brouillon s'ANNULE (jamais de trou ni de
    # réutilisation du numéro par « plus-haut-utilisé + 1 »). ────────────

    def test_vnt14_seul_un_brouillon_provisoire_se_supprime(self):
        provisoire = self._facture(reference='', avec_ligne=False)
        self.assertTrue(provisoire.reference.startswith('BROUILLON-'))
        resp = self.api_su.delete(self._url(provisoire))
        self.assertEqual(resp.status_code, 204, getattr(resp, 'data', resp))
        self.assertFalse(Facture.objects.filter(pk=provisoire.pk).exists())

        legale = self._facture(reference='FAC-0012', avec_ligne=False)
        resp = self.api_su.delete(self._url(legale))
        self.assertEqual(resp.status_code, 409, getattr(resp, 'data', resp))
        self.assertEqual(resp.data['code'], 'reference_legale')
        self.assertIn('FAC-0012', str(resp.data['detail']))
        self.assertIn('annulez-la', str(resp.data['detail']))
        # Le numéro reste porté : la série « plus-haut-utilisé + 1 » ne
        # peut ni le réutiliser ni laisser de trou.
        self.assertEqual(
            Facture.objects.get(pk=legale.pk).reference, 'FAC-0012')

    # ── ACSV112 (C-ACSV-OPT1-057) — supprimer le brouillon de facture d'un
    # ticket SAV émet ``facture_annulee`` comme son annulation : le ticket est
    # libéré, sa clôture redevient gardée (409 ``ticket_non_facture``). ──────

    def test_suppression_brouillon_libere_le_ticket_sav(self):
        from apps.installations.models import Installation
        from apps.sav.models import PieceConsommee, Ticket, TicketActivity
        inst = Installation.objects.create(
            company=self.company, reference=f'CHT-ACSV112-{_nxt()}',
            client=self.client_obj)
        piece = Produit.objects.create(
            company=self.company, nom='Câble ACSV112', sku=f'CAB-ACSV112-{_nxt()}',
            prix_vente=Decimal('50'), prix_achat=Decimal('20'))
        ticket = Ticket.objects.create(
            company=self.company, reference=f'SAV-ACSV112-{_nxt()}',
            client=self.client_obj, installation=inst,
            type=Ticket.Type.CORRECTIF, statut=Ticket.Statut.RESOLU,
            sous_garantie=Ticket.SousGarantie.NON, created_by=self.superuser)
        Ticket.objects.filter(pk=ticket.pk).update(couverture='facturable')
        PieceConsommee.objects.create(
            company=self.company, ticket=ticket, produit=piece,
            quantite=Decimal('1'), created_by=self.superuser)
        # « Qui paie ? » (D3) — sans décision écrite, la facture est refusée.
        for ligne in ('materiel', 'main_oeuvre', 'deplacement'):
            r = self.api_su.post(
                f'/api/django/sav/tickets/{ticket.id}/couverture/decider/',
                {'ligne': ligne, 'verdict': 'payant', 'motif': 'Hors garantie'},
                format='json')
            self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        r = self.api_su.post(f'/api/django/sav/tickets/{ticket.id}/facturer/')
        self.assertEqual(r.status_code, 201, getattr(r, 'data', r))
        brouillon = Facture.objects.get(pk=r.data['facture_id'])
        self.assertEqual(brouillon.statut, Facture.Statut.BROUILLON)
        ticket.refresh_from_db()
        self.assertEqual(ticket.facture_id_ext, brouillon.pk)

        resp = self.api_su.delete(self._url(brouillon))
        self.assertEqual(resp.status_code, 204, getattr(resp, 'data', resp))
        self.assertFalse(Facture.objects.filter(pk=brouillon.pk).exists())
        ticket.refresh_from_db()  # CLAUSE PERSISTANCE
        self.assertIsNone(ticket.facture_id_ext)
        self.assertTrue(TicketActivity.objects.filter(
            ticket=ticket,
            body=f'Facture {brouillon.reference} annulée : le ticket est à refacturer.').exists())
        r = self.api_su.post(f'/api/django/sav/tickets/{ticket.id}/cloturer/',
                             {}, format='json')
        self.assertEqual(r.status_code, 409, getattr(r, 'data', r))
        self.assertEqual(r.data['code'], 'ticket_non_facture')
        # Facture émise : la suppression reste refusée (inchangé).
        emise = self._facture(statut=Facture.Statut.EMISE)
        self.assertEqual(self.api_su.delete(self._url(emise)).status_code, 409)


class TestPaiementProtege(TestCase):
    """Le filet CÔTÉ MODÈLE : PROTECT, pas CASCADE (admin Django, shell…)."""

    def test_suppression_directe_dune_facture_payee_leve_protected_error(self):
        from django.db.models import ProtectedError

        company, _ = Company.objects.get_or_create(
            slug='aud103-model', defaults={'nom': 'AUD103 Modèle'})
        client = Client.objects.create(
            company=company, nom='Modèle', prenom='AUD103',
            telephone='+212600000104')
        facture = Facture.objects.create(
            company=company, reference=f'FAC-AUD103-M{_nxt()}',
            client=client, statut=Facture.Statut.EMISE,
            taux_tva=Decimal('20'), montant_ht=Decimal('1000'),
            montant_tva=Decimal('200'), montant_ttc=Decimal('1200'))
        paiement = Paiement.objects.create(
            company=company, facture=facture, montant=Decimal('1200'),
            date_paiement=date(2026, 3, 1), mode='virement')
        with self.assertRaises(ProtectedError):
            facture.delete()
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertTrue(Paiement.objects.filter(pk=paiement.pk).exists())


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ──────────────
# « I want to be able to do everything, and even suppress a bill. » Les quatre
# refus de ``perform_destroy`` sont des gels par statut : pour le Directeur
# ils reviennent marqués ``passe_outre`` (avec l'effet annoncé) ; sur
# l'en-tête, la facture part AVEC ce qui en dépend, et rien d'autre.

ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}
PREFIXE_JOURNAL = 'Passe-outre du directeur'


class TestPasseOutreSuppressionFacture(TestCase):
    def setUp(self):
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, RESPONSABLE_PERMISSIONS,
        )
        self.company, _ = Company.objects.get_or_create(
            slug='aud103-po-co', defaults={'nom': 'AUD103 Passe-outre'})
        # Directeur : rôle fin (patron ``make_directeur``, AUD326).
        role_dir = Role.objects.create(
            company=self.company, nom=f'Directeur {_nxt()}', est_systeme=True,
            permissions=list(DIRECTEUR_PERMISSIONS))
        self.directeur = User.objects.create_user(
            username=f'aud103_po_dir_{_nxt()}', password='x',
            company=self.company)
        self.directeur.role = role_dir
        self.directeur.save(update_fields=['role'])
        role_resp = Role.objects.create(
            company=self.company, nom=f'Responsable {_nxt()}',
            permissions=list(RESPONSABLE_PERMISSIONS))
        self.responsable = User.objects.create_user(
            username=f'aud103_po_resp_{_nxt()}', password='x',
            company=self.company)
        self.responsable.role = role_resp
        self.responsable.save(update_fields=['role'])
        self.api_dir = _auth(self.directeur)
        self.api_resp = _auth(self.responsable)
        self.client_obj = Client.objects.create(
            company=self.company, nom='AUD103', prenom='Passe-outre',
            email='aud103-po@example.com', telephone='+212600000113')
        self.produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku=f'AUD103-PO-{_nxt()}',
            prix_vente=Decimal('5000'), quantite_stock=10)

    def _facture(self, statut=Facture.Statut.EMISE, reference=None):
        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, statut=statut,
            reference=(f'FAC-AUD103PO-{_nxt():04d}' if reference is None
                       else reference),
            taux_tva=Decimal('20'))
        LigneFacture.objects.create(
            facture=facture, produit=self.produit, designation='Onduleur',
            quantite=Decimal('1'), prix_unitaire=Decimal('5000'),
            taux_tva=Decimal('20'))
        return facture

    def _paiement(self, facture, montant):
        return Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal(montant),
            date_paiement=date(2026, 11, 2), mode='virement')

    def _avoir(self, facture):
        return Avoir.objects.create(
            company=self.company, reference=f'AVO-AUD103PO-{_nxt()}',
            facture=facture, client=self.client_obj,
            statut=Avoir.Statut.EMISE, taux_tva=Decimal('20'),
            montant_ht=Decimal('100'), montant_tva=Decimal('20'),
            montant_ttc=Decimal('120'))

    def _url(self, facture):
        return f'/api/django/ventes/factures/{facture.id}/'

    def _journal(self, facture_pk):
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            object_id=str(facture_pk), detail__startswith=PREFIXE_JOURNAL)

    def test_sans_entete_409_marque_pour_le_directeur_seulement(self):
        from apps.facturation.suppression import REFUS_NON_BROUILLON
        facture = self._facture()
        self._paiement(facture, '1000')
        self._paiement(facture, '2000')
        self._avoir(facture)
        r = self.api_dir.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], REFUS_NON_BROUILLON['detail'])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('2 paiements', r.data['passe_outre_effet'])
        self.assertIn('1 avoir seront supprimés avec elle.',
                      r.data['passe_outre_effet'])
        self.assertIn('laissera un trou', r.data['passe_outre_effet'])
        r = self.api_resp.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['detail'], REFUS_NON_BROUILLON['detail'])
        self.assertNotIn('passe_outre', r.data)
        self.assertNotIn('passe_outre_effet', r.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertEqual(facture.paiements.count(), 2)
        self.assertFalse(self._journal(facture.pk).exists())

    def test_entete_responsable_reste_409(self):
        facture = self._facture()
        self._paiement(facture, '1000')
        r = self.api_resp.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertEqual(facture.paiements.count(), 1)
        self.assertFalse(self._journal(facture.pk).exists())

    def test_entete_directeur_supprime_la_facture_et_ses_dependances(self):
        from apps.ventes.models import AffectationPaiement, NoteDebit
        facture = self._facture(statut=Facture.Statut.PAYEE)
        p1 = self._paiement(facture, '1000')
        p2 = self._paiement(facture, '2000')
        avoir = self._avoir(facture)
        note = NoteDebit.objects.create(
            company=self.company, reference=f'ND-AUD103PO-{_nxt()}',
            facture=facture, client=self.client_obj, statut='emise',
            motif='Complément', montant_ht=Decimal('100'),
            montant_tva=Decimal('20'), montant_ttc=Decimal('120'))
        # Une avance du client ventilée sur elle : détachée, jamais supprimée.
        avance = Paiement.objects.create(
            company=self.company, facture=None, client=self.client_obj,
            montant=Decimal('500'), date_paiement=date(2026, 11, 3),
            mode='virement',
            statut_affectation=Paiement.StatutAffectation.AFFECTE)
        AffectationPaiement.objects.create(
            company=self.company, paiement=avance, facture=facture,
            montant=Decimal('500'))
        # Une AUTRE facture du même client, et son paiement : intactes.
        autre = self._facture()
        p_autre = self._paiement(autre, '700')
        reference, pk = facture.reference, facture.pk

        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(Facture.objects.filter(pk=pk).exists())
        self.assertFalse(Paiement.objects.filter(pk__in=[p1.pk, p2.pk]).exists())
        self.assertFalse(Avoir.objects.filter(pk=avoir.pk).exists())
        self.assertFalse(NoteDebit.objects.filter(pk=note.pk).exists())
        self.assertFalse(LigneFacture.objects.filter(facture_id=pk).exists())
        # Rien d'autre : l'autre facture, son paiement, l'avance du client.
        self.assertTrue(Facture.objects.filter(pk=autre.pk).exists())
        self.assertTrue(Paiement.objects.filter(pk=p_autre.pk).exists())
        avance.refresh_from_db()
        self.assertFalse(avance.affectations.exists())
        self.assertEqual(avance.statut_affectation,
                         Paiement.StatutAffectation.NON_AFFECTE)
        # Une seule ligne de journal, qui dit ce qui est parti.
        ligne = self._journal(pk).get()
        self.assertEqual(ligne.action, 'delete')
        self.assertIn(reference, ligne.detail)
        champs = {c['field']: c for c in ligne.changes}
        self.assertEqual(champs['reference']['old'], reference)
        self.assertEqual(champs['statut']['old'], Facture.Statut.PAYEE)
        self.assertEqual(champs['paiements']['old'], '2 (3000.00 MAD)')
        self.assertEqual(champs['avoirs']['old'], avoir.reference)
        self.assertEqual(champs['notes_debit']['old'], note.reference)
        self.assertIn('total_ttc', champs)

    def test_numero_de_fin_de_serie_laisse_un_trou(self):
        """APOD75 — le compteur des factures ne recule jamais : le numéro de
        la dernière facture émise, supprimée, n'est jamais redonné."""
        from core.numbering import next_reference
        reference = next_reference(
            Facture, 'FAC', self.company, monotonic=True)
        facture = self._facture(reference=reference)
        phrase = (f'Son numéro {reference} ne sera réattribué à aucune '
                  'facture : il laissera un trou dans la numérotation.')
        r = self.api_dir.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(phrase, r.data['passe_outre_effet'])
        self.assertNotIn('sera repris', r.data['passe_outre_effet'])
        pk = facture.pk
        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertIn(phrase, [c['new'] for c in self._journal(pk).get().changes])
        self.assertNotEqual(
            next_reference(Facture, 'FAC', self.company, monotonic=True),
            reference)

    def test_brouillon_provisoire_sans_dependance_inchange(self):
        """Le cas de l'équipe ne passe par aucun passe-outre : pas de
        journal « Passe-outre », même avec l'en-tête."""
        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, reference='',
            statut=Facture.Statut.BROUILLON, taux_tva=Decimal('20'))
        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(self._journal(facture.pk).exists())

    def test_paiement_sur_une_remise_bloque_meme_le_directeur(self):
        """Une remise d'encaissement est un AUTRE document (bordereau de
        plusieurs encaissements) : jamais modifiée par ce passe-outre."""
        from apps.ventes.models import (
            LigneRemiseEncaissement, RemiseEncaissement,
        )
        facture = self._facture()
        paiement = self._paiement(facture, '1000')
        remise = RemiseEncaissement.objects.create(
            company=self.company, technicien=self.responsable,
            reference=f'REM-AUD103PO-{_nxt()}', date_collecte=date(2026, 11, 2),
            montant_declare=Decimal('1000'))
        LigneRemiseEncaissement.objects.create(remise=remise, paiement=paiement)
        for extra in ({}, ENTETE):
            r = self.api_dir.delete(self._url(facture), **extra)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertIn(remise.reference, r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertTrue(Paiement.objects.filter(pk=paiement.pk).exists())
        self.assertFalse(self._journal(facture.pk).exists())

    def test_avance_de_reemission_part_avec_la_facture(self):
        """APOD73 — l'avance née de la réémission sous le payé part avec la
        facture ; utilisée ailleurs, elle retient la suppression."""
        from apps.facturation.suppression import blocage_paiement
        from apps.ventes.domain.encaissements import ventiler_avance
        from apps.ventes.domain.facturation_ops import emettre_facture
        facture = self._facture(statut=Facture.Statut.BROUILLON)  # TTC 6 000
        self._paiement(facture, '10000')
        emettre_facture(facture, user=self.directeur, crediter_trop_percu=True)
        facture.refresh_from_db()
        self.assertEqual(facture.statut, Facture.Statut.PAYEE)
        avance = Paiement.objects.get(company=self.company, facture=None)
        self.assertEqual(avance.montant, Decimal('4000'))
        self.assertIn(f'part avec la facture {facture.reference}',
                      blocage_paiement(avance))
        autre = self._facture()
        ventiler_avance(paiement=avance, facture=autre,
                        montant=Decimal('4000'), user=self.directeur)
        self._refusee_pour_tous(
            facture, f'née de la réémission de {facture.reference}')
        avance.affectations.all().delete()
        r = self.api_dir.delete(self._url(facture))
        self.assertIn('1 avance de trop-perçu', r.data['passe_outre_effet'])
        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(Paiement.objects.filter(company=self.company).exists())

    def _refusee_pour_tous(self, facture, *fragments):
        """409 au Directeur, avec ou sans l'en-tête, sans « Passer outre »."""
        for extra in ({}, ENTETE):
            r = self.api_dir.delete(self._url(facture), **extra)
            self.assertEqual(r.status_code, 409, getattr(r, 'data', r))
            for fragment in fragments:
                self.assertIn(fragment, r.data['detail'])
            self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertFalse(self._journal(facture.pk).exists())

    def test_avoir_remis_en_stock_bloque_meme_le_directeur(self):
        """APOD61 — la sortie de 10 rendue ET le retour de 4 déjà rentré :
        supprimer la facture ferait 54 au lieu de 50."""
        from apps.stock.models import MouvementStock
        from apps.stock.services import (
            mouvement_type_entree, mouvement_type_sortie,
        )
        from apps.ventes.models import Devis
        devis = Devis.objects.create(
            company=self.company, client=self.client_obj,
            reference=f'DEV-AUD103PO-{_nxt()}', statut=Devis.Statut.ACCEPTE)
        facture = self._facture()
        facture.devis = devis
        facture.save(update_fields=['devis'])
        avoir = self._avoir(facture)
        for type_mouvement, quantite, avant, apres, reference in (
                (mouvement_type_sortie(), 10, 50, 40, devis.reference),
                (mouvement_type_entree(), 4, 40, 44, avoir.reference)):
            MouvementStock.objects.create(
                company=self.company, produit=self.produit,
                type_mouvement=type_mouvement, quantite=quantite,
                quantite_avant=avant, quantite_apres=apres,
                reference=reference)
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=44)
        self._refusee_pour_tous(
            facture, avoir.reference, 'puis annulez la facture')
        Avoir.objects.filter(pk=avoir.pk).update(statut=Avoir.Statut.ANNULEE)
        self._refusee_pour_tous(facture, avoir.reference, 'annulez la facture')
        self.assertTrue(Avoir.objects.filter(pk=avoir.pk).exists())
        self.produit.refresh_from_db()
        self.assertEqual(self.produit.quantite_stock, 44)
        self.assertEqual(MouvementStock.objects.filter(
            reference__in=[devis.reference, avoir.reference]).count(), 2)

    def test_dgi_ou_immuable_ferme_a_tous(self):
        """APOD65 — transmise à la DGI, ou société aux factures immuables."""
        from apps.parametres.models import CompanyProfile
        transmise = self._facture()
        paiement = self._paiement(transmise, '1000')
        for statut in (Facture.DgiStatut.TRANSMISE, Facture.DgiStatut.ACCEPTEE,
                       Facture.DgiStatut.REJETEE):
            Facture.objects.filter(pk=transmise.pk).update(dgi_statut=statut)
            self._refusee_pour_tous(
                transmise, 'Facture transmise à la DGI : elle ne peut pas être '
                'supprimée, corrigez-la par un avoir')
        CompanyProfile.objects.update_or_create(
            company=self.company, defaults={'factures_immuables': True})
        immuable = self._facture()
        avoir = self._avoir(immuable)
        self._refusee_pour_tous(immuable, 'Facture immuable (XFAC24)')
        self.assertTrue(Paiement.objects.filter(pk=paiement.pk).exists())
        self.assertTrue(Avoir.objects.filter(pk=avoir.pk).exists())
        # Un brouillon jamais émis n'est pas immuable : le Directeur garde son
        # « Passer outre » sur un acompte saisi trop tôt.
        brouillon = self._facture(statut=Facture.Statut.BROUILLON,
                                  reference=f'BROUILLON-{_nxt()}')
        self._paiement(brouillon, '300')
        r = self.api_dir.delete(self._url(brouillon))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')

    def test_paiement_en_ligne_bloque_meme_le_directeur(self):
        """APOD62 — le document du prestataire dirait « payé » sans paiement :
        même refus que pour la suppression du paiement seul."""
        from apps.ventes.models import (
            MandatPaiement, PaymentLink, TentativeDebitMandat,
        )
        par_lien = self._facture()
        p_lien = self._paiement(par_lien, '1000')
        lien = PaymentLink.objects.create(
            company=self.company, facture=par_lien, paiement=p_lien,
            montant=Decimal('1000'), statut=PaymentLink.Statut.PAYE)
        self._refusee_pour_tous(
            par_lien, 'Cette facture porte un paiement réglé par lien de '
            'paiement en ligne : elle ne peut pas être supprimée. '
            'Annulez-la plutôt.')
        par_mandat = self._facture()
        p_mandat = self._paiement(par_mandat, '1000')
        mandat = MandatPaiement.objects.create(
            company=self.company, client=self.client_obj)
        tentative = TentativeDebitMandat.objects.create(
            company=self.company, mandat=mandat, periode='2026-11',
            statut=TentativeDebitMandat.Statut.REUSSI, paiement=p_mandat)
        self._refusee_pour_tous(
            par_mandat, 'Cette facture porte un paiement réglé par débit de '
            'mandat : elle ne peut pas être supprimée. Annulez-la plutôt.')
        for relu, paiement in ((lien, p_lien), (tentative, p_mandat)):
            relu.refresh_from_db()
            self.assertEqual(relu.paiement_id, paiement.pk)

    def test_effet_nomme_tout_ce_qui_part(self):
        """APOD66 — l'annonce et le journal disent tout ce qui part."""
        from apps.ventes.models import (
            AbandonCreance, EmailLog, PromessePaiement, RelanceLog,
            RetenueSubie, ShareLink,
        )
        facture = self._facture(statut=Facture.Statut.EN_RETARD)
        lie = {'company': self.company, 'facture': facture}
        # Deux quittances partent ensemble : la plus basse est reprise aussi.
        for numero in ('REC-0006', 'REC-0007'):
            paiement = self._paiement(facture, '1000')
            Paiement.objects.filter(pk=paiement.pk).update(numero_recu=numero)
        RetenueSubie.objects.create(
            taux=Decimal('24'), base=Decimal('5000'), montant=Decimal('1200'),
            **lie)
        AbandonCreance.objects.create(montant=Decimal('500'), **lie)
        PromessePaiement.objects.create(
            montant_promis=Decimal('800'), date_promise=date(2026, 12, 1),
            **lie)
        envoye = EmailLog.objects.create(client=self.client_obj, **lie)
        EmailLog.objects.create(statut=EmailLog.Statut.ECHEC, **lie)
        lien = ShareLink.objects.create(**lie)
        relance = RelanceLog.objects.create(niveau=1, **lie)
        pk = facture.pk

        r = self.api_dir.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        effet = r.data['passe_outre_effet'].replace('\u202f', ' ').replace(
            '\xa0', ' ')
        for fragment in (
                '1 retenue à la source (1 200,00 MAD)',
                '1 abandon de créance (500,00 MAD)',
                '1 promesse de paiement', '1 e-mail envoyé',
                '1 lien de partage (le lien du client cessera de répondre)',
                '1 relance seront supprimés avec elle.'):
            self.assertIn(fragment, effet)
        for numero in ('REC-0006', 'REC-0007'):
            self.assertIn(
                f'Sa quittance {numero} déjà émise ne correspondra plus à '
                'aucun paiement, et son numéro sera repris', effet)

        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        ligne = self._journal(pk).get()
        champs = {c['field']: c['old'] for c in ligne.changes}
        for cle, ancien in {
                'paiements': '2 (2000.00 MAD)',
                'retenues_subies': '1 (1200.00 MAD)',
                'abandons_creance': '1 (500.00 MAD)',
                'promesses_paiement': '800.00 MAD (2026-12-01)',
                'quittances': 'REC-0006, REC-0007',
                'email_logs': f'#{envoye.pk}',
                'share_links': f'#{lien.pk}',
                'relances': f'#{relance.pk}'}.items():
            self.assertEqual(champs.get(cle), ancien, cle)
        self.assertNotIn(lien.token, str(ligne.changes))

    def _directeur_sans_encaisser(self):
        """Rôle composé à la main : reconnu Directeur, sans ``encaisser``."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from core import passe_outre
        role = Role.objects.create(
            company=self.company, nom=f'Direction sans caisse {_nxt()}',
            permissions=[p for p in DIRECTEUR_PERMISSIONS if p != 'encaisser'])
        user = User.objects.create_user(
            username=f'aud103_po_sans_{_nxt()}', password='x',
            company=self.company)
        user.role = role
        user.save(update_fields=['role'])
        self.assertTrue(passe_outre.est_directeur(user))
        self.assertIn('ventes_supprimer', role.permissions)
        return user

    def test_directeur_sans_encaisser_403(self):
        """APOD67 — supprimer une facture gelée efface ses paiements : sans le
        droit d'encaissement, 403 avec ou sans l'en-tête, rien n'est effacé."""
        from apps.facturation.views.facture_gardes import MOTIF_SANS_ENCAISSER
        api = _auth(self._directeur_sans_encaisser())
        facture = self._facture(statut=Facture.Statut.PAYEE)
        self._paiement(facture, '1000')
        for extra in (ENTETE, {}):
            r = api.delete(self._url(facture), **extra)
            self.assertEqual(r.status_code, 403, getattr(r, 'data', r))
            self.assertEqual(r.data['detail'], MOTIF_SANS_ENCAISSER)
            self.assertNotIn('passe_outre', r.data)
        # L'équipe garde sa réponse d'hier.
        r = self.api_resp.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertEqual(facture.paiements.count(), 1)
        self.assertFalse(self._journal(facture.pk).exists())

    def test_directeur_sans_encaisser_brouillon_provisoire_204(self):
        """APOD67 — le brouillon sans argent reste supprimable par ce compte :
        seul le chemin passe-outre exige ``encaisser``."""
        facture = Facture.objects.create(
            company=self.company, client=self.client_obj, reference='',
            statut=Facture.Statut.BROUILLON, taux_tva=Decimal('20'))
        r = _auth(self._directeur_sans_encaisser()).delete(self._url(facture))
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(Facture.objects.filter(pk=facture.pk).exists())

    def test_remise_en_brouillon_ne_contourne_pas_la_garde(self):
        """Une ÉMISE remise en brouillon (D-AARG-4) garde son numéro : l'API ne
        la supprime que par le passe-outre du Directeur, tracé."""
        from apps.roles import permissions_registre as registre
        from apps.roles.models import Role

        def compte(nom, permissions, palier):
            role = Role.objects.create(
                company=self.company, nom=f'{nom} {_nxt()}',
                permissions=list(permissions))
            return User.objects.create_user(
                username=f'aud103_rb_{_nxt()}', password='x', role=role,
                role_legacy=palier, company=self.company)

        admin = _auth(compte(
            'Administrateur', registre.ADMIN_PERMISSIONS, 'admin'))
        # Le Commercial est l'AUTEUR des deux factures : il les voit.
        auteur = compte(
            'Commercial', registre.COMMERCIAL_PERMISSIONS, 'normal')
        commercial = _auth(auteur)
        # Sans numéro d'émission : le brouillon provisoire reste supprimable.
        provisoire = self._facture(statut=Facture.Statut.BROUILLON,
                                   reference='')
        Facture.objects.filter(pk=provisoire.pk).update(created_by=auteur)
        self.assertEqual(
            commercial.delete(self._url(provisoire)).status_code, 403)
        r = admin.delete(self._url(provisoire), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(self._journal(provisoire.pk).exists())

        for nom, remet in (('commercial', commercial), ('admin', admin),
                           ('directeur', self.api_dir)):
            with self.subTest(remise_par=nom):
                facture = self._facture()
                Facture.objects.filter(pk=facture.pk).update(created_by=auteur)
                r = remet.post(f'{self._url(facture)}remettre-brouillon/', {},
                               format='json')
                self.assertEqual(r.status_code, 200, r.data)
                numero = facture.reference
                facture.refresh_from_db()
                self.assertEqual((facture.statut, facture.reference),
                                 (Facture.Statut.BROUILLON, numero))
                self._numerotee_jamais_supprimee_sans_directeur(
                    facture, commercial, admin)

    def _numerotee_jamais_supprimee_sans_directeur(self, facture, commercial,
                                                   admin):
        for entete in ({}, ENTETE):
            self.assertEqual(commercial.delete(
                self._url(facture), **entete).status_code, 403)
            r = admin.delete(self._url(facture), **entete)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], 'reference_legale')
            self.assertNotIn('passe_outre', r.data)
        r = self.api_dir.delete(self._url(facture))
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertTrue(Facture.objects.filter(pk=facture.pk).exists())
        self.assertFalse(self._journal(facture.pk).exists())
        pk = facture.pk
        r = self.api_dir.delete(self._url(facture), **ENTETE)
        self.assertEqual(r.status_code, 204, getattr(r, 'data', r))
        self.assertFalse(Facture.objects.filter(pk=pk).exists())
        self.assertEqual(self._journal(pk).count(), 1)
