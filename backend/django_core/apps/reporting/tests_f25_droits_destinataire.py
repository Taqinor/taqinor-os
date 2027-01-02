"""F25 / K19 — un rapport envoyé par e-mail suit les droits de qui le REÇOIT.

Un compte interne reçoit un rendu borné par ses droits ET par ceux du
propriétaire ; une adresse sans compte actif de la société ne reçoit rien, un
compte d'une autre société à la même adresse n'y change rien.
"""
import io
from datetime import datetime, timedelta, timezone
from unittest import mock
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase, override_settings
from openpyxl import load_workbook

from apps.crm.models import Lead
from apps.reporting import scheduled_reports as sr
from apps.reporting.models import EnvoiRapport, SavedReport
from apps.roles.models import Role
from apps.semantic.models import MetricDefinition
from apps.stock.models import Produit
from authentication.models import Company
from core.models import Dashboard, SavedQuery
from testkit.time import frozen

User = get_user_model()
MAINTENANT = datetime(2026, 6, 17, 6, 0, tzinfo=ZoneInfo('Africa/Casablanca'))
LOCMEM = override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    ANYMAIL={'SENDINBLUE_API_KEY': 'test-key'})
COMMERCIAL = ['crm_voir', 'crm_modifier', 'crm_export', 'ventes_voir',
              'reporting_voir', 'reporting_export', 'records_scope_soi']


def comptes_internes(company, *adresses, **champs):
    """Un compte interne actif, à tous les droits, par adresse."""
    return [User.objects.create_user(
        username=adresse, password='x', company=company, role_legacy='admin',
        email=adresse, **champs) for adresse in adresses]


def texte_xlsx(contenu):
    feuille = load_workbook(io.BytesIO(contenu)).active
    return '\n'.join('|'.join(str(v) for v in ligne)
                     for ligne in feuille.iter_rows(values_only=True))


@LOCMEM
class DroitsDestinataireBase(TestCase):
    def setUp(self):
        self.company = Company.objects.create(nom='F25 SA', slug='f25-sa')
        self.autre = Company.objects.create(nom='F25 Autre', slug='f25-autre')
        self.patron = User.objects.create_user(
            username='f25_patron', password='x', company=self.company,
            role_legacy='admin', email='patron@f25.ma')
        self.amina = self._compte('amina', COMMERCIAL)
        self.badr = self._compte('badr', COMMERCIAL)
        for nom, owner, montant in (
                ('Prospect Amina', self.amina, 11111),
                ('Prospect Badr', self.badr, 77777)):
            Lead.objects.create(company=self.company, nom=nom, owner=owner,
                                montant_estime=montant)
        # D16 — créés la veille de l'envoi : dans la période du rapport ventes.
        Lead.objects.filter(company=self.company).update(
            date_creation=MAINTENANT - timedelta(days=1))

    def _compte(self, nom, permissions, company=None, **kw):
        company = company or self.company
        role = Role.objects.create(
            company=company, nom=f'F25 {nom}', permissions=permissions)
        return User.objects.create_user(**{
            'username': f'f25_{nom}', 'password': 'x', 'company': company,
            'role': role, 'email': f'{nom}@f25.ma', **kw})

    def _rapport(self, recipients, kind='sales', **kw):
        return SavedReport.objects.create(**{
            'company': self.company, 'owner': self.patron, 'name': 'F25',
            'target_kind': kind, 'schedule': 'daily',
            'recipients': recipients, **kw})

    def _requete(self, recipients, spec=None, dataset='crm_leads', **kw):
        requete = SavedQuery.objects.create(
            company=self.company, titre='Prospects', dataset=dataset,
            spec=spec or {'select': ['nom', 'montant_estime']})
        return self._rapport(recipients, 'query', cible_id=requete.pk, **kw)

    def _tableau(self, recipients, *widgets, **kw):
        tableau = Dashboard.objects.create(
            company=self.company, titre='Direction',
            layout={'widgets': list(widgets), **kw})
        return self._rapport(recipients, 'dashboard', cible_id=tableau.pk)

    def _envoyer(self, heures=0):
        mail.outbox.clear()
        quand = MAINTENANT + timedelta(hours=heures)
        with frozen(quand.astimezone(timezone.utc)), mock.patch.object(
                sr, '_casablanca_now', return_value=quand), \
                mock.patch('core.pdf.render_pdf',
                           side_effect=lambda html, company: html.encode()):
            return sr.email_saved_reports()

    def _recu(self, adresse):
        """Texte de la pièce jointe reçue par ``adresse`` (``None`` : rien)."""
        messages = [m for m in mail.outbox if adresse in m.to]
        if not messages:
            return None
        self.assertEqual(len(messages), 1)
        contenu = messages[0].attachments[0][1]
        if contenu[:2] == b'PK':
            return texte_xlsx(contenu)
        return contenu if isinstance(contenu, str) else contenu.decode()

    def _historique(self, rapport):
        return {e.destinataires: (e.statut, e.erreur)
                for e in EnvoiRapport.objects.filter(saved_report=rapport)}


class RequeteTests(DroitsDestinataireBase):
    def test_deux_comptes_recoivent_chacun_leurs_dossiers(self):
        rapport = self._requete('patron@f25.ma, Amina@F25.ma')
        self.assertEqual(self._envoyer(), 1)
        self.assertIn('Prospect Badr', self._recu('patron@f25.ma'))
        recu = self._recu('Amina@F25.ma')
        self.assertIn('Prospect Amina', recu)
        self.assertNotIn('Badr', recu)
        self.assertNotIn('77777', recu)
        # Des fichiers séparés : personne ne voit l'adresse de l'autre.
        self.assertEqual([len(m.to) for m in mail.outbox], [1, 1])
        self.assertEqual(self._historique(rapport), {
            'patron@f25.ma': ('envoye', ''), 'Amina@F25.ma': ('envoye', '')})
        rapport.refresh_from_db()
        self.assertEqual(rapport.last_sent_at, MAINTENANT)
        self.assertEqual(self._envoyer(), 0)  # une seule fois par jour
        self.assertEqual(mail.outbox, [])

    def test_compte_sans_droit_ne_recoit_rien(self):
        self._compte('stock', ['stock_voir', 'stock_modifier'])
        self._compte('lecture', ['crm_voir'])  # lit le CRM, sans export
        rapport = self._requete('stock@f25.ma, lecture@f25.ma')
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self._historique(rapport), {
            'stock@f25.ma': ('echec', sr.MOTIF_SANS_DROIT),
            'lecture@f25.ma': ('echec', sr.MOTIF_SANS_DROIT)})
        rapport.refresh_from_db()
        self.assertIsNone(rapport.last_sent_at)

    def test_adresse_inconnue_ne_recoit_rien(self):
        rapport = self._requete('compta@cabinet.ma, amina@f25.ma')
        self.assertEqual(self._envoyer(), 1)
        self.assertEqual([m.to for m in mail.outbox], [['amina@f25.ma']])
        self.assertEqual(self._historique(rapport), {
            'amina@f25.ma': ('envoye', ''),
            'compta@cabinet.ma': ('echec', sr.MOTIF_INCONNUE)})
        self.assertEqual(self._envoyer(1), 0)  # une seule tentative par jour

    def test_compte_desactive_ne_recoit_rien(self):
        self.badr.is_active = False
        self.badr.save()
        rapport = self._requete('badr@f25.ma')
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self._historique(rapport), {
            'badr@f25.ma': ('echec', sr.MOTIF_DESACTIVE)})

    def test_compte_d_une_autre_societe_a_la_meme_adresse(self):
        for nom, actif, adresse in (('ext', False, 'compta@cabinet.ma'),
                                    ('amina2', True, 'amina@f25.ma')):
            self._compte(nom, ['stock_voir'], company=self.autre,
                         email=adresse, is_active=actif)
        rapport = self._requete('compta@cabinet.ma, amina@f25.ma')
        self.assertEqual(self._envoyer(), 1)
        self.assertNotIn('Badr', self._recu('amina@f25.ma'))
        # Ni envoyé, ni révélé : le même motif que toute adresse inconnue.
        self.assertEqual(self._historique(rapport)['compta@cabinet.ma'],
                         ('echec', sr.MOTIF_INCONNUE))

    def test_jamais_plus_que_le_proprietaire(self):
        """Propriétaire borné, destinataire qui voit tout : la part du
        propriétaire ; deux comptes bornés l'un sans l'autre : rien."""
        rapport = self._requete('patron@f25.ma, badr@f25.ma',
                                owner=self.amina)
        self._envoyer()
        recu = self._recu('patron@f25.ma')
        self.assertIn('Prospect Amina', recu)
        self.assertNotIn('Badr', recu)
        self.assertIsNone(self._recu('badr@f25.ma'))
        self.assertEqual(self._historique(rapport)['badr@f25.ma'],
                         ('echec', sr.MOTIF_PORTEES))

    def test_champ_masque_au_destinataire(self):
        Produit.objects.create(company=self.company, nom='Panneau F25',
                               sku='F25-1', prix_vente=4321, prix_achat=1234)
        self._compte('magasin',
                     ['stock_voir', 'stock_export', 'reporting_export'])
        rapport = self._requete(
            'patron@f25.ma, magasin@f25.ma', dataset='stock_produits',
            spec={'select': ['nom', 'prix_vente']})
        self._envoyer()
        self.assertIn('4321', self._recu('patron@f25.ma'))
        recu = self._recu('magasin@f25.ma')
        self.assertIn('Panneau F25', recu)
        self.assertNotIn('4321', recu)
        # Filtre sur le champ masqué : le retirer livrerait d'autres lignes.
        SavedQuery.objects.filter(pk=rapport.cible_id).update(
            spec={'select': ['nom'], 'filters': {'prix_vente__gt': 9000}})
        EnvoiRapport.objects.all().delete()
        self._envoyer()
        self.assertIsNone(self._recu('magasin@f25.ma'))
        self.assertEqual(self._historique(rapport)['magasin@f25.ma'],
                         ('echec', sr.MOTIF_FILTRE))

    def test_projection_par_defaut_sans_champ_masque_au_proprietaire(self):
        Produit.objects.create(company=self.company, nom='Panneau F25',
                               sku='F25-1', prix_vente=4321, prix_achat=1234)
        magasin = self._compte(
            'magasin', ['stock_voir', 'stock_export', 'reporting_export'])
        self._requete('patron@f25.ma', dataset='stock_produits',
                      spec={'filters': {}, 'limit': 10}, owner=magasin)
        self._envoyer()
        recu = self._recu('patron@f25.ma')
        self.assertIn('Panneau F25', recu)
        self.assertNotIn('4321', recu)
        self.assertNotIn('1234', recu)

    def test_compte_portail_ne_recoit_rien(self):
        User.objects.create_user(
            username='f25_portail', password='x', company=self.company,
            email='client@f25.ma', portee='client')
        rapport = self._requete('client@f25.ma')
        self._envoyer()
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self._historique(rapport), {
            'client@f25.ma': ('echec', sr.MOTIF_PORTAIL)})

    def test_un_destinataire_en_echec_n_arrete_pas_les_suivants(self):
        rapport = self._requete('patron@f25.ma, amina@f25.ma')
        vrai = sr.lecture_commune

        def _casse(jeu, spec, company, owner, lecteurs=()):
            if [c.pk for c in lecteurs] == [self.patron.pk]:
                raise RuntimeError('panne')
            return vrai(jeu, spec, company, owner, lecteurs)

        with mock.patch.object(sr, 'lecture_commune', _casse):
            self.assertEqual(self._envoyer(), 1)
        self.assertEqual(self._historique(rapport), {
            'patron@f25.ma': ('echec', sr.MOTIF_RENDU),
            'amina@f25.ma': ('envoye', '')})


class RapportFigeTests(DroitsDestinataireBase):
    def _total(self, texte):
        return sum(int(ligne.split('|')[1]) for ligne in texte.split('\n')[1:])

    def test_ventes_suivent_la_portee_comme_l_ecran(self):
        self._rapport('patron@f25.ma, amina@f25.ma')
        self._envoyer()
        self.assertEqual(self._total(self._recu('patron@f25.ma')), 2)
        self.assertEqual(self._total(self._recu('amina@f25.ma')), 1)

    def test_ventes_d_un_proprietaire_borne(self):
        rapport = self._rapport(
            'amina@f25.ma, patron@f25.ma, badr@f25.ma', owner=self.amina)
        self._envoyer()
        self.assertEqual(self._total(self._recu('amina@f25.ma')), 1)
        self.assertEqual(self._total(self._recu('patron@f25.ma')), 1)
        self.assertEqual(self._historique(rapport)['badr@f25.ma'],
                         ('echec', sr.MOTIF_PORTEES))

    def test_ventes_sans_le_module_reporting(self):
        ferme = self._compte('sansreporting', [
            'ventes_voir', 'ventes_modifier', 'crm_voir', 'crm_modifier'])
        rapport = self._rapport(ferme.email)
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self._historique(rapport)[ferme.email],
                         ('echec', sr.MOTIF_SANS_DROIT))

    def _interrompre(self, rapport, heures=0):
        """Un envoi arrêté net après le premier message."""
        SavedReport.objects.filter(pk=rapport.pk).update(
            updated_at=MAINTENANT - timedelta(days=1))
        vrai = sr._send_report_email

        def _arrete(*args, **kw):
            if mail.outbox:
                raise KeyboardInterrupt
            return vrai(*args, **kw)
        with self.assertRaises(KeyboardInterrupt), \
                mock.patch.object(sr, '_send_report_email', _arrete):
            self._envoyer(heures)
        self.assertEqual([m.to for m in mail.outbox], [['patron@f25.ma']])

    def test_envoi_interrompu_repris_sans_doublon(self):
        mensuel = {'schedule': 'monthly', 'jour_du_mois': MAINTENANT.day}
        for cadence, debut, reprise in (
                ({'schedule': 'daily'}, 0, 1), (mensuel, 0, 1),
                ({**mensuel, 'heure_envoi': 23}, 17, 24)):
            with self.subTest(cadence=cadence):
                rapport = self._requete(
                    'patron@f25.ma,amina@f25.ma,badr@f25.ma', **cadence)
                self._interrompre(rapport, debut)
                self._envoyer(reprise)
                self.assertEqual([m.to for m in mail.outbox],
                                 [['amina@f25.ma'], ['badr@f25.ma']])
                self.assertEqual(self._envoyer(reprise + 1), 0)
                self.assertEqual(mail.outbox, [])
                rapport.delete()

    def test_liste_modifiee_apres_l_envoi_attend_le_suivant(self):
        rapport = self._requete('patron@f25.ma')
        SavedReport.objects.filter(pk=rapport.pk).update(
            updated_at=MAINTENANT - timedelta(days=1))
        self.assertEqual(self._envoyer(), 1)
        rapport.recipients = 'patron@f25.ma,amina@f25.ma'
        rapport.save()
        self.assertEqual(self._envoyer(1), 0)
        self.assertEqual(self._envoyer(24), 1)
        self.assertEqual(len(mail.outbox), 2)

    def test_meme_adresse_en_deux_casses_un_seul_envoi(self):
        for liste in ('Amina@f25.ma, amina@f25.ma',
                      'amina@f25.ma, Amina <amina@f25.ma>'):
            with self.subTest(liste=liste):
                rapport = self._requete(liste)
                SavedReport.objects.filter(pk=rapport.pk).update(
                    updated_at=MAINTENANT - timedelta(days=1))
                self.assertEqual(self._envoyer(), 1)
                self.assertEqual(self._envoyer(1), 0)
                rapport.delete()

    def test_proprietaire_sans_le_module_reporting(self):
        ferme = self._compte('ferme', [
            'ventes_voir', 'ventes_modifier', 'crm_voir', 'crm_modifier'])
        rapport = self._rapport('x@cab.ma', owner=ferme)
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(self._historique(rapport)['x@cab.ma'][0], 'echec')

    def test_droit_du_module_et_export_du_stock(self):
        self._compte('stock', ['stock_voir', 'stock_modifier'])
        ventes = self._rapport('stock@f25.ma')
        stock = self._rapport('stock@f25.ma, amina@f25.ma', 'stock')
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(mail.outbox, [])
        refus = ('echec', sr.MOTIF_SANS_DROIT)
        self.assertEqual(self._historique(ventes), {'stock@f25.ma': refus})
        self.assertEqual(self._historique(stock),
                         {'stock@f25.ma': refus, 'amina@f25.ma': refus})


class TableauDeBordTests(DroitsDestinataireBase):
    LEADS = {'id': 'leads', 'titre': 'Prospects', 'dataset': 'crm_leads',
             'spec': {'select': ['nom', 'montant_estime']}}

    def _metrique(self, cle, adapter):
        MetricDefinition.objects.create(
            company=self.company, cle=cle, libelle=cle, dataset='',
            mesure={'adapter': adapter})
        return {'id': cle, 'titre': cle, 'type': 'metrique', 'metrique': cle}

    def test_chaque_bloc_suit_le_destinataire(self):
        Produit.objects.create(company=self.company, nom='Panneau F25',
                               sku='F25-1', prix_vente=4321)
        self._tableau('patron@f25.ma, amina@f25.ma', self.LEADS, {
            'id': 'stock', 'titre': 'Stock', 'dataset': 'stock_produits',
            'spec': {'select': ['nom']}})
        self._envoyer()
        complet = self._recu('patron@f25.ma')
        self.assertIn('Prospect Badr', complet)
        self.assertIn('Panneau F25', complet)
        recu = self._recu('amina@f25.ma')
        self.assertIn('Prospect Amina', recu)
        for interdit in ('Badr', '77777', 'Panneau F25'):
            self.assertNotIn(interdit, recu)
        self.assertIn(sr._echappe(sr.MOTIF_SANS_DROIT), recu)

    def test_aucun_bloc_ouvert_rien_envoye(self):
        self._compte('stock', ['stock_voir', 'stock_export'])
        rapport = self._tableau('stock@f25.ma, badr@f25.ma', self.LEADS, {
            'id': 'langues', 'type': 'repartition_langue_clients'})
        SavedReport.objects.filter(pk=rapport.pk).update(owner=self.amina)
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(self._historique(rapport), {
            'stock@f25.ma': ('echec', sr.MOTIF_TABLEAU),
            'badr@f25.ma': ('echec', sr.MOTIF_TABLEAU)})

    def test_metrique_de_la_societe_entiere_jamais_a_un_compte_borne(self):
        widget = self._metrique('f25.pipeline', 'crm.pipeline_pondere')
        rapport = self._tableau('amina@f25.ma', widget)
        self.assertEqual(self._envoyer(), 0)
        self.assertEqual(self._historique(rapport), {
            'amina@f25.ma': ('echec', sr.MOTIF_TABLEAU)})

    def test_metrique_calculee_suit_le_module_et_la_portee(self):
        self._compte('stock', ['stock_voir', 'stock_export'])
        rapport = self._tableau(
            'amina@f25.ma, stock@f25.ma',
            self._metrique('f25.signe', 'reporting.ca_signe_ht'), self.LEADS)
        self._envoyer()
        self.assertIsNotNone(self._recu('amina@f25.ma'))
        self.assertEqual(self._historique(rapport)['stock@f25.ma'],
                         ('echec', sr.MOTIF_TABLEAU))

    def test_champ_masque_cite_par_un_filtre_global(self):
        self._compte('magasin', ['stock_voir', 'stock_export'])
        rapport = self._tableau(
            'magasin@f25.ma',
            {'id': 's', 'titre': 'Stock', 'dataset': 'stock_produits',
             'spec': {'select': ['nom']},
             'filtres_globaux': {'prix': 'prix_vente'}},
            global_filters={'prix': 4321})
        self._envoyer()
        self.assertEqual(self._historique(rapport), {
            'magasin@f25.ma': ('echec', sr.MOTIF_TABLEAU)})
