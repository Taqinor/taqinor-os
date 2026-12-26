"""QS3 — Envois WhatsApp + email d'un Bon de Commande FOURNISSEUR (stock).

Couvre :
  * WhatsApp : lien wa.me + lien tokenisé (public/bcf) + message FR, marque
    ENVOYE (idempotent, ne régresse jamais RECU/ANNULE) ;
  * Email : PDF joint + EmailLog écrit (NO-OP réseau backend console), marque
    ENVOYE ;
  * contact manquant → 400 sans changer le statut ;
  * permission stock_modifier requise ;
  * endpoint public tokenisé : sert le PDF, jeton invalide/expiré → 404, aucune
    fuite (le lien n'est jamais surfacé côté client) ;
  * ShareLink pour BCF : réutilisé tant que valide, borné à la société.
"""
import json
import threading
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, TransactionTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.dates import aujourd_hui_local
from core.test_utils import WideTeardownTimeoutMixin
from apps.records.models import Comment
from apps.roles.models import Role
from apps.stock.models import (
    BonCommandeFournisseur, Fournisseur, LigneBonCommandeFournisseur, Produit,
    ResteAbandonne,
)
from apps.ventes.models import EmailLog, ShareLink

User = get_user_model()


def _company(slug):
    return Company.objects.create(nom=slug, slug=slug)


def _user(company, username, permissions=None):
    role = None
    if permissions is not None:
        role = Role.objects.create(
            company=company, nom=f'r-{username}', permissions=permissions)
    return User.objects.create_user(
        username=username, password='x', company=company, role=role,
        role_legacy='responsable')


def _api(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def _fil(bcf):
    return list(Comment.objects.filter(
        company=bcf.company, object_id=bcf.pk,
        content_type__model='boncommandefournisseur',
    ).order_by('pk').values_list('body', flat=True))


class BcfSendBase(TestCase):
    def setUp(self):
        self.company = _company('qs3-co')
        self.user = _user(self.company, 'qs3-user',
                          permissions=['stock_modifier', 'stock_voir', 'prix_achat_voir',
                                       # ASTK17-20 (D-ASTK-3) : l'acheteur porte les codes achats.
                                       'achats_commander', 'achats_receptionner',
                                       'achats_payer', 'catalogue_prix_modifier'])
        self.fournisseur = Fournisseur.objects.create(
            company=self.company, nom='Solar Wholesale',
            telephone='0612345678', email='fournisseur@exemple.ma')
        self.produit = Produit.objects.create(
            company=self.company, nom='Panneau', sku='PV-1',
            prix_vente=Decimal('1000'), prix_achat=Decimal('600'))
        self.bcf = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-QS3-0001',
            fournisseur=self.fournisseur,
            statut=BonCommandeFournisseur.Statut.BROUILLON)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=self.bcf, produit=self.produit,
            quantite=10, prix_achat_unitaire=Decimal('600'))
        self.api = _api(self.user)

    def _post(self, path, api=None, body=None):
        return (api or self.api).post(
            f'/api/django/stock/bons-commande-fournisseur/{self.bcf.id}/{path}/',
            body or {}, format='json')


class BcfWhatsappTests(BcfSendBase):
    def test_whatsapp_builds_link_and_marks_envoye(self):
        resp = self._post('whatsapp')
        self.assertEqual(resp.status_code, 200)
        self.assertIn('wa.me/212612345678', resp.data['wa_url'])
        self.assertIn('/public/bcf/', resp.data['url'])
        self.assertIn('BCF-QS3-0001', resp.data['message'])
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.ENVOYE)
        self.assertTrue(ShareLink.objects.filter(
            bon_commande_fournisseur=self.bcf).exists())

    def test_whatsapp_idempotent_no_regression_recu(self):
        self.bcf.statut = BonCommandeFournisseur.Statut.RECU
        self.bcf.save(update_fields=['statut'])
        self._post('whatsapp')
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.RECU)

    def test_whatsapp_no_regression_annule(self):
        self.bcf.statut = BonCommandeFournisseur.Statut.ANNULE
        self.bcf.save(update_fields=['statut'])
        self._post('whatsapp')
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.ANNULE)

    def test_whatsapp_no_phone_400_keeps_status(self):
        self.fournisseur.telephone = ''
        self.fournisseur.save(update_fields=['telephone'])
        resp = self._post('whatsapp')
        self.assertEqual(resp.status_code, 400)
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.BROUILLON)

    def test_ouvrir_whatsapp_ne_marque_rien(self):
        r = self._post('whatsapp', body={'marquer': False})
        self.assertEqual(r.status_code, 200, r.data)
        forme = json.loads((Path(__file__).parent / 'contract_samples'
                            / 'envoi_fournisseur.json').read_text(encoding='utf-8'))
        self.assertLessEqual(set(forme['exemple']), set(r.data))
        self.assertEqual(r.data['statut'], 'brouillon')
        self.assertIn('wa.me', r.data['wa_link'])
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.BROUILLON)
        self.assertEqual(_fil(self.bcf), [])

    def test_confirmer_envoi_dit_canal_personne_et_heure(self):
        r = self._post('confirmer-envoi', body={'canal': 'whatsapp'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], 'envoye')
        [ligne] = _fil(self.bcf)
        self.assertRegex(
            ligne, r'^Envoyée par WhatsApp, le \d{2}/\d{2}/\d{4} à \d{2}:\d{2} par qs3-user$')
        r = self._post('confirmer-envoi', body={'canal': 'telephone'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(len(_fil(self.bcf)), 1)

    def test_envoi_date_la_commande_et_sert_le_nom_complet(self):
        BonCommandeFournisseur.objects.filter(pk=self.bcf.pk).update(created_by=self.user)
        type(self.user).objects.filter(pk=self.user.pk).update(first_name='Reda', last_name='Alami')
        r = self._post('confirmer-envoi', body={'canal': 'telephone'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['date_commande'], aujourd_hui_local().isoformat())
        self.assertEqual(r.data['created_by_username'], 'Reda Alami')
        self.assertEqual(r.data['envoi']['par'], 'Reda Alami')
        self.assertTrue(_fil(self.bcf)[-1].endswith(' par Reda Alami'))

    def test_confirmer_envoi_canal_inconnu_400(self):
        r = self._post('confirmer-envoi', body={'canal': 'pigeon'})
        self.assertEqual(r.status_code, 400)
        self.assertIn('canal', r.data)
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.BROUILLON)

    def test_confirmer_envoi_exige_le_droit_de_commander(self):
        lecteur = _user(self.company, 'qs3-lecteur', permissions=['stock_voir'])
        r = self._post('confirmer-envoi', api=_api(lecteur), body={'canal': 'autre'})
        self.assertEqual(r.status_code, 403)

    def test_confirmer_envoi_refuse_un_fournisseur_bloque(self):
        self.fournisseur.statut = Fournisseur.Statut.BLOQUE_COMMANDES
        self.fournisseur.save(update_fields=['statut'])
        r = self._post('confirmer-envoi', body={'canal': 'autre'})
        self.assertEqual(r.status_code, 409, r.data)
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.BROUILLON)

    def test_permission_required(self):
        weak = _user(self.company, 'qs3-weak', permissions=['stock_voir'])
        resp = self._post('whatsapp', api=_api(weak))
        self.assertEqual(resp.status_code, 403)


class BcfEmailTests(BcfSendBase):
    def test_email_en_echec_ne_marque_pas_envoye(self):
        # AAPV46 : envoi en panne -> 502 {detail, log_id}, BCF reste brouillon.
        from types import SimpleNamespace
        from unittest import mock
        faux_log = SimpleNamespace(id=7, statut='echec')
        with mock.patch('apps.ventes.services.log_supplier_email',
                        return_value=(False, faux_log)):
            resp = self._post('envoyer-email')
        self.assertEqual(resp.status_code, 502, resp.data)
        self.assertIn("n'est pas parti", resp.data['detail'])
        self.assertEqual(resp.data['log_id'], 7)
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.BROUILLON)

    def test_email_ecrit_au_fil_echec_puis_depart(self):
        with patch('apps.ventes.services.log_supplier_email',
                   return_value=(False, SimpleNamespace(id=1, statut='echec'))):
            self.assertEqual(self._post('envoyer-email').status_code, 502)
        self.assertEqual(_fil(self.bcf), ["Pas partie : le courriel n'a pas pu partir"])
        self.assertEqual(self._post('envoyer-email').status_code, 200)
        self.assertTrue(_fil(self.bcf)[-1].startswith('Envoyée par courriel, le '))

    def test_email_sends_and_logs_and_marks_envoye(self):
        resp = self._post('envoyer-email')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['email_statut'], EmailLog.Statut.ENVOYE)
        log = EmailLog.objects.get(id=resp.data['log_id'])
        self.assertEqual(log.company, self.company)
        self.assertEqual(log.to_email, 'fournisseur@exemple.ma')
        self.assertEqual(log.reference, 'BCF-QS3-0001')
        self.assertTrue(log.piece_jointe)  # PDF joint
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.ENVOYE)

    def test_pdf_indisponible_refuse_sans_email(self):
        """AMSG70 (C-AMSG-030) — PDF promis « ci-joint » en échec : 502
        nommant le PDF, aucun e-mail, aucun EmailLog, BCF en brouillon."""
        from unittest import mock

        from django.core import mail
        with mock.patch('apps.stock.utils.pdf_fournisseur.generate_bcf_pdf',
                        side_effect=RuntimeError('rendu en panne')):
            resp = self._post('envoyer-email')
        self.assertEqual(resp.status_code, 502, resp.data)
        self.assertEqual(resp.data['detail'],
                         "PDF du bon de commande indisponible : rien n'est parti.")
        self.assertEqual(mail.outbox, [])
        self.assertFalse(EmailLog.objects.filter(reference='BCF-QS3-0001').exists())
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.BROUILLON)

    def test_email_no_address_400_keeps_status(self):
        self.fournisseur.email = ''
        self.fournisseur.save(update_fields=['email'])
        resp = self._post('envoyer-email')
        self.assertEqual(resp.status_code, 400)
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut,
                         BonCommandeFournisseur.Statut.BROUILLON)

    def test_email_no_regression_recu(self):
        self.bcf.statut = BonCommandeFournisseur.Statut.RECU
        self.bcf.save(update_fields=['statut'])
        self._post('envoyer-email')
        self.bcf.refresh_from_db()
        self.assertEqual(self.bcf.statut, BonCommandeFournisseur.Statut.RECU)


class BcfPublicPdfTests(BcfSendBase):
    def test_public_token_serves_pdf(self):
        link = ShareLink.for_bon_commande_fournisseur(self.bcf)
        public = APIClient()
        resp = public.get(f'/api/django/public/bcf/{link.token}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.assertIn('noindex', resp['X-Robots-Tag'])

    def test_bcf_annule_404(self):
        """APUB32 (C-APUB-013) — un BCF annulé ne se lit plus par son lien
        public : 200 PDF tant qu'il est envoyé, 404 neutre (noindex) une fois
        annulé. Mutant : retirer le test de statut ⇒ échec."""
        self.bcf.statut = BonCommandeFournisseur.Statut.ENVOYE
        self.bcf.save(update_fields=['statut'])
        link = ShareLink.for_bon_commande_fournisseur(self.bcf)
        public = APIClient()
        url = f'/api/django/public/bcf/{link.token}/'
        resp = public.get(url)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['Content-Type'], 'application/pdf')
        self.bcf.statut = BonCommandeFournisseur.Statut.ANNULE
        self.bcf.save(update_fields=['statut'])
        resp = public.get(url)
        self.assertEqual(resp.status_code, 404)
        self.assertIn('noindex', resp['X-Robots-Tag'])

    def test_acces_fournisseur_ferme_coupe_le_pdf_public(self):
        """APUB72 (C-APUB-037) — accès portail fermé ⇒ le lien public du BCF
        répond 404 (même corps que « jeton inconnu ») : après « Révoquer
        l'accès » du compte, et pour un fournisseur sans compte passé
        « bloqué total » ; « bloqué commandes » et fournisseur actif sans
        compte gardent leur PDF. Mutant : retirer le test du sélecteur dans
        ``render_bcf_pdf_by_id`` ⇒ échec."""
        from apps.stock.services import provisionner_compte_fournisseur
        public = APIClient()
        inconnu = public.get('/api/django/public/bcf/pas-un-jeton/').data
        url = (f'/api/django/public/bcf/'
               f'{ShareLink.for_bon_commande_fournisseur(self.bcf).token}/')
        provisionner_compte_fournisseur(self.company, self.fournisseur.id)
        self.assertEqual(public.get(url).status_code, 200)
        admin = User.objects.create_user(
            username='qs3-admin', password='x', company=self.company,
            role_legacy='admin')
        resp = _api(admin).post(
            f'/api/django/stock/fournisseurs/{self.fournisseur.id}/'
            'revoquer-acces/')
        self.assertEqual(resp.status_code, 200, resp.data)
        resp = public.get(url)
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(resp.data, inconnu)
        autre = Fournisseur.objects.create(
            company=self.company, nom='Sans compte')
        bcf2 = BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-QS3-0002', fournisseur=autre,
            statut=BonCommandeFournisseur.Statut.ENVOYE)
        LigneBonCommandeFournisseur.objects.create(
            bon_commande=bcf2, produit=self.produit,
            quantite=1, prix_achat_unitaire=Decimal('600'))
        url2 = (f'/api/django/public/bcf/'
                f'{ShareLink.for_bon_commande_fournisseur(bcf2).token}/')
        for statut, attendu in ((Fournisseur.Statut.ACTIF, 200),
                                (Fournisseur.Statut.BLOQUE_TOTAL, 404),
                                (Fournisseur.Statut.BLOQUE_COMMANDES, 200)):
            with self.subTest(statut=statut):
                Fournisseur.objects.filter(pk=autre.pk).update(statut=statut)
                resp = public.get(url2)
                self.assertEqual(resp.status_code, attendu)
                if attendu == 200:
                    self.assertEqual(resp['Content-Type'], 'application/pdf')

    def test_invalid_token_404(self):
        public = APIClient()
        resp = public.get('/api/django/public/bcf/pas-un-jeton/')
        self.assertEqual(resp.status_code, 404)

    def test_expired_token_404(self):
        link = ShareLink.for_bon_commande_fournisseur(self.bcf)
        link.expires_at = timezone.now()
        link.save(update_fields=['expires_at'])
        public = APIClient()
        resp = public.get(f'/api/django/public/bcf/{link.token}/')
        self.assertEqual(resp.status_code, 404)

    def test_devis_token_not_served_as_bcf(self):
        # Un jeton NON-BCF (devis/facture) ne sert jamais un BCF.
        from apps.ventes.models import ShareLink as SL
        other = SL.objects.create(company=self.company)  # ni devis ni bcf
        public = APIClient()
        resp = public.get(f'/api/django/public/bcf/{other.token}/')
        self.assertEqual(resp.status_code, 404)


class ShareLinkForBcfTests(BcfSendBase):
    def test_reuses_valid_link(self):
        l1 = ShareLink.for_bon_commande_fournisseur(self.bcf)
        l2 = ShareLink.for_bon_commande_fournisseur(self.bcf)
        self.assertEqual(l1.pk, l2.pk)
        self.assertEqual(l1.company, self.company)

    def test_company_scoped_and_token_unguessable(self):
        link = ShareLink.for_bon_commande_fournisseur(self.bcf)
        self.assertEqual(link.company, self.company)
        self.assertGreaterEqual(len(link.token), 32)
        self.assertTrue(link.is_valid)


class BcfSuiviEnvoiTests(BcfSendBase):
    """ASTK292 — la commande dit par quel canal, quand, par qui, et ses relances."""

    def _courriel(self, cle=None, body=None):
        extra = {'HTTP_IDEMPOTENCY_KEY': cle} if cle else {}
        return self.api.post(
            f'/api/django/stock/bons-commande-fournisseur/{self.bcf.id}/envoyer-email/',
            body or {}, format='json', **extra)

    def _lire(self):
        r = self.api.get(f'/api/django/stock/bons-commande-fournisseur/{self.bcf.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def _lignes(self):
        return [(e.genre, e.canal, e.reussi) for e in self.bcf.envois.all()]

    def _parti(self, ok=True):
        return patch('apps.ventes.services.log_supplier_email',
                     return_value=(ok, SimpleNamespace(id=1, statut='envoye' if ok else 'echec')))

    def _statut(self, statut, **champs):
        BonCommandeFournisseur.objects.filter(pk=self.bcf.pk).update(statut=statut, **champs)

    def _memes_cles(self, attendu, servi):
        if isinstance(attendu, dict):
            self.assertLessEqual(set(attendu), set(servi))
            for cle, valeur in attendu.items():
                self._memes_cles(valeur, servi[cle])

    def _relancer(self, attendu=200):
        r = self._post('whatsapp', body={'relance': True})
        self.assertEqual(r.status_code, attendu, r.data)
        return r.data

    def test_relance_texte_sans_prix_et_compteur_a_la_confirmation(self):
        self._relancer(409)  # en brouillon, rien à relancer
        prevue = date.today() - timedelta(days=4)
        self._statut('envoye', date_livraison_prevue=prevue)
        texte = self._relancer()['message']
        for mot in ('BCF-QS3-0001', prevue.strftime('%d/%m/%Y'), 'en retard de 4 jours', 'Panneau : 10'):
            self.assertIn(mot, texte)
        for prix in ('600', 'http', 'DH', 'MAD'):
            self.assertNotIn(prix, texte)
        data = self._lire()
        self.assertEqual((data['nb_relances'], data['derniere_relance']), (0, None))
        r = self._post('confirmer-envoi', body={'canal': 'whatsapp'})
        self.assertEqual((r.data['nb_relances'], r.data['derniere_relance']['canal']), (1, 'whatsapp'), r.data)

        self._statut('envoye', date_livraison_prevue=date.today() + timedelta(days=3))
        self.assertNotIn('retard', self._relancer()['message'])
        with self._parti() as envoi:
            self.assertEqual(self._courriel(body={'relance': True}).status_code, 200)
        parti = envoi.call_args.kwargs
        self.assertIn('Relance', parti['sujet'])
        self.assertIn('Nous attendons encore', parti['corps'])
        self.assertNotIn('retard', parti['corps'])
        data = self._lire()
        self.assertEqual((data['nb_relances'], data['derniere_relance']['canal']), (2, 'courriel'))

        self._statut('brouillon')
        self.assertEqual(self._courriel(body={'relance': True}).status_code, 409)

    def test_meme_cle_un_seul_courriel_meme_reponse(self):
        with self._parti() as envoi:
            premier, second = self._courriel('k1'), self._courriel('k1')
        self.assertEqual(envoi.call_count, 1)
        self.assertEqual((premier.status_code, second.status_code), (200, 200), premier.data)
        self.assertEqual(premier.data, second.data)
        self.assertEqual(self._lignes(), [('envoi', 'courriel', True)])

    def test_meme_cle_apres_echec_ne_renvoie_rien(self):
        with self._parti(ok=False) as envoi:
            premier, second = self._courriel('k1'), self._courriel('k1')
        self.assertEqual(envoi.call_count, 1)
        self.assertEqual((premier.status_code, second.status_code), (502, 502))
        self.assertEqual(premier.data, second.data)
        data = self._lire()
        self.assertEqual(data['envoi']['etat'], 'echec')
        self.assertTrue(data['envoi']['erreur'])
        self.assertEqual(data['etat_affiche'], 'brouillon')

    def test_envoi_interrompu_reste_inconnu_et_ne_repart_pas_seul(self):
        with patch('apps.ventes.services.log_supplier_email',
                   side_effect=TimeoutError('coupure')):
            self.assertEqual(self._courriel('k1').status_code, 500)
        self.assertEqual(self._lignes(), [('envoi', 'courriel', None)])
        data = self._lire()
        self.assertEqual((data['statut'], data['envoi']['etat']), ('brouillon', 'inconnu'))
        with self._parti() as envoi:
            for reponse in (self._courriel('k1'), self._courriel('k2'), self._courriel()):
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertEqual(reponse.data['code'], 'envoi_inconnu')
                self.assertEqual(reponse.data['derniere_tentative']['par'], 'qs3-user')
            self.assertEqual(envoi.call_count, 0)
            force = self._courriel('k3', {'renvoyer': True})
        self.assertEqual(force.status_code, 200, force.data)
        self.assertEqual(envoi.call_count, 1)
        self.assertEqual(self._lire()['envoi']['etat'], 'parti')

    def test_tentative_ecrite_avant_l_envoi(self):
        def _verifie(**_kwargs):
            self.assertEqual(self._lignes(), [('envoi', 'courriel', None)])
            return True, SimpleNamespace(id=1, statut='envoye')
        with patch('apps.ventes.services.log_supplier_email', side_effect=_verifie):
            self.assertEqual(self._courriel('k1').status_code, 200)

    def test_whatsapp_puis_confirmation_puis_relance(self):
        self.assertEqual(self._lire()['envoi']['etat'], 'jamais')
        self._post('whatsapp', body={'marquer': False})
        self.assertEqual(self._lire()['envoi']['etat'], 'inconnu')
        r = self._post('confirmer-envoi', body={'canal': 'whatsapp'})
        self.assertEqual(r.data['envoi']['etat'], 'parti', r.data)
        self.assertEqual((r.data['envoi']['canal'], r.data['envoi']['par']),
                         ('whatsapp', 'qs3-user'))
        self.assertIsNone(r.data['derniere_relance'])
        self._post('whatsapp', body={'marquer': False})
        self.assertIsNone(self._lire()['derniere_relance'])
        r = self._post('confirmer-envoi', body={'canal': 'whatsapp'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['derniere_relance']['canal'], 'whatsapp')
        self.assertEqual(self._post('confirmer-envoi', body={'canal': 'whatsapp'}).status_code, 409)
        with self._parti():
            self.assertEqual(self._courriel('k1').status_code, 200)
        data = self._lire()
        self.assertEqual(data['derniere_relance']['canal'], 'courriel')
        self.assertEqual(data['envoi']['canal'], 'whatsapp')
        forme = json.loads((Path(__file__).parent / 'contract_samples'
                            / 'envois_commande.json').read_text(encoding='utf-8'))
        self._memes_cles(forme['exemple'], data)

    def test_envoyer_ecrit_sa_ligne_sans_canal(self):
        r = self._post('envoyer')
        self.assertEqual((r.data['envoi']['etat'], r.data['envoi']['canal']), ('parti', None))
        self.assertEqual(self._lignes(), [('envoi', '', True)])

    def test_ancienne_commande_envoyee_sans_date_inventee(self):
        self._statut('envoye')
        self.assertEqual(self._lire()['envoi'], {
            'etat': 'parti', 'canal': None, 'le': None, 'par': None, 'erreur': None})

    def test_etat_affiche_reste_abandonne_compris(self):
        ligne = self.bcf.lignes.get()
        etats = []
        self._statut('envoye')
        etats.append(self._lire()['etat_affiche'])
        self._statut('envoye', date_confirmee_fournisseur=timezone.localdate())
        etats.append(self._lire()['etat_affiche'])
        LigneBonCommandeFournisseur.objects.filter(pk=ligne.pk).update(quantite_recue=4)
        etats.append(self._lire()['etat_affiche'])
        self._statut('envoye', date_confirmee_fournisseur=date(2020, 1, 1))
        etats.append(self._lire()['etat_affiche'])
        ResteAbandonne.objects.create(company=self.company, ligne_commande=ligne, quantite=6)
        etats.append(self._lire()['etat_affiche'])
        self._statut('annule')
        etats.append(self._lire()['etat_affiche'])
        self.assertEqual(etats, ['envoyee', 'confirmee', 'recue_en_partie', 'en_retard',
                                 'recue', 'annulee'])

    def test_liste_sans_requete_par_commande(self):
        self._post('envoyer')
        BonCommandeFournisseur.objects.create(
            company=self.company, reference='BCF-QS3-0002', fournisseur=self.fournisseur)
        with CaptureQueriesContext(connection) as requetes:
            r = self.api.get('/api/django/stock/bons-commande-fournisseur/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(
            len([q for q in requetes if 'stock_envoicommande' in q['sql']]), 1)

    def test_coupure_apres_le_depart_le_rejeu_acheve(self):
        """Courriel parti, commande pas encore écrite : rien à moitié."""
        chemin = ('apps.stock.views.bon_commande_fournisseur.'
                  'BonCommandeFournisseurViewSet._mark_bcf_envoye')
        with self._parti() as envoi:
            with patch(chemin, side_effect=RuntimeError('coupure')):
                self.assertEqual(self._courriel('k1').status_code, 500)
            data = self._lire()
            self.assertEqual((data['statut'], data['envoi']['etat']),
                             ('brouillon', 'inconnu'))
            rejeu = self._courriel('k1')
        self.assertEqual((rejeu.status_code, envoi.call_count), (200, 1), rejeu.data)
        data = self._lire()
        self.assertEqual((data['statut'], data['envoi']['etat']), ('envoye', 'parti'))

    def test_annulee_pendant_l_envoi_reste_annulee(self):
        def _annule(**_kwargs):
            self._statut('annule')
            return True, SimpleNamespace(id=1, statut='envoye')
        with patch('apps.ventes.services.log_supplier_email', side_effect=_annule):
            r = self._courriel('k1')
        self.assertEqual((r.status_code, r.data['statut']), (200, 'annule'), r.data)
        self.assertIn('annulée', r.data['detail'])
        data = self._lire()
        self.assertEqual((data['statut'], data['envoi']['etat']), ('annule', 'parti'))

    def test_double_clic_en_cours_puis_inconnu(self):
        vus = []

        def _second(**_kwargs):
            vus.extend([self._courriel('k1'), self._courriel('k2')])
            return True, SimpleNamespace(id=1, statut='envoye')
        with patch('apps.ventes.services.log_supplier_email', side_effect=_second):
            self.assertEqual(self._courriel('k1').status_code, 200)
        self.assertEqual([(r.status_code, r.data['code']) for r in vus],
                         [(409, 'envoi_en_cours')] * 2)
        self.assertEqual(vus[0].data['detail'], 'Envoi en cours, patientez.')
        envoi = self.bcf.envois.get()
        envoi.reussi, envoi.code_reponse, envoi.reponse = None, None, None
        envoi.tente_le = timezone.now() - timedelta(minutes=3)
        envoi.save()
        self.assertEqual(self._courriel('k1').data['code'], 'envoi_inconnu')

    def test_relance_courriel_au_sort_inconnu_confirmable(self):
        self._post('envoyer')
        with patch('apps.ventes.services.log_supplier_email',
                   side_effect=TimeoutError('coupure')):
            self.assertEqual(self._courriel('k1').status_code, 500)
        r = self._post('confirmer-envoi', body={'canal': 'courriel'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['derniere_relance']['canal'], 'courriel')

    def test_relance_ratee_ne_dit_pas_brouillon(self):
        self._post('envoyer')
        with self._parti(ok=False):
            r = self._courriel('k1')
        self.assertEqual(r.status_code, 502)
        self.assertNotIn('brouillon', r.data['detail'])
        self.assertIn('ne change pas', r.data['detail'])

    def test_whatsapp_sur_commande_envoyee_attend_la_confirmation(self):
        self._post('envoyer')
        self._post('whatsapp')
        self.assertIsNone(self._lire()['derniere_relance'])
        self.assertEqual(self._lignes()[-1], ('relance', 'whatsapp', None))
        r = self._post('confirmer-envoi', body={'canal': 'whatsapp'})
        self.assertEqual(r.data['derniere_relance']['canal'], 'whatsapp', r.data)


class BcfDoubleClicConcurrentTests(WideTeardownTimeoutMixin, TransactionTestCase):
    """Deux connexions : la même clé pendant que le premier envoi court."""

    setUp = BcfSendBase.setUp

    def test_second_clic_simultane_patiente_un_seul_courriel(self):
        a_envoie, b_fini, res = threading.Event(), threading.Event(), {}

        def _lent(**_kwargs):
            a_envoie.set()
            b_fini.wait(5)
            return True, SimpleNamespace(id=1, statut='envoye')

        def _clic(nom):
            try:
                res[nom] = _api(self.user).post(
                    f'/api/django/stock/bons-commande-fournisseur/{self.bcf.id}'
                    '/envoyer-email/', {}, format='json', HTTP_IDEMPOTENCY_KEY='k1')
            finally:
                connection.close()

        with patch('apps.ventes.services.log_supplier_email',
                   side_effect=_lent) as envoi:
            premier = threading.Thread(target=_clic, args=('a',))
            premier.start()
            self.assertTrue(a_envoie.wait(5))
            second = threading.Thread(target=_clic, args=('b',))
            second.start()
            second.join(10)
            b_fini.set()
            premier.join(10)
        self.assertEqual((res['b'].status_code, res['b'].data['code']),
                         (409, 'envoi_en_cours'))
        self.assertEqual((res['a'].status_code, envoi.call_count), (200, 1))
