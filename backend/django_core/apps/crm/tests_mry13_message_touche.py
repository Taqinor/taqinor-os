"""MRY13 — Le message d'une touche, rendu côté serveur, et le clic qui marque.

Le serveur REND, il n'ENVOIE pas (décision D5) : l'écran montre une modale
d'aperçu, et c'est le clic humain qui ouvre WhatsApp. Aucun BSP, aucun appel
réseau sortant — la garde négative en fin de fichier le vérifie.

LA règle du lot, celle qui protège le client : AUCUN chiffre inventé. Une
phrase dont le placeholder n'a pas de valeur réelle est OMISE — jamais un blanc
(« valable jusqu'au  »), jamais un défaut. Les prix, kWc et économies ne sont
pas des placeholders du tout : ils restent dans le devis et la proposition.
"""
import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from authentication.models import Company
from core.dates import aujourd_hui_local

from apps.crm import horaires
from apps.crm.models import Client, Lead, LeadActivity, RelanceEtape
from apps.crm.cadence_messages import message_pour_etape
from apps.parametres.models import CompanyProfile
from apps.parametres.models_messages import (
    forme_email, MESSAGE_TEMPLATE_DEFAULTS, MessageTemplate,
)
from apps.ventes.models import Devis

User = get_user_model()

LUNDI = datetime.datetime(2026, 9, 7, 9, 0, tzinfo=horaires.CASABLANCA)


def _company(slug):
    company, _ = Company.objects.get_or_create(
        slug=slug, defaults={'nom': slug})
    CompanyProfile.objects.get_or_create(company=company)
    return company


class _Base(TestCase):
    slug = 'mry13'

    def setUp(self):
        self.company = _company(self.slug)
        self.acteur = User.objects.create_user(
            username=f'{self.slug}-u', password='x',
            role_legacy='responsable', company=self.company,
            first_name='Meryem')
        self.normal = User.objects.create_user(
            username=f'{self.slug}-n', password='x', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Benali', prenom='Aziz',
            ville='Casablanca', telephone='+212651971400',
            owner=self.acteur)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.acteur)}')

    def _touche(self, template_cle='identite', canal='whatsapp', devis=None):
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, ordre=1, canal=canal,
            due_date=LUNDI.date(), due_at=LUNDI, cadence='contact',
            template_cle=template_cle, devis=devis)


class RenduTests(_Base):
    slug = 'mry13-rendu'

    def test_le_texte_valide_est_rendu_avec_le_prenom(self):
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('Aziz', rendu['message'])
        self.assertNotIn('{prenom}', rendu['message'])
        self.assertEqual(rendu['langue'], 'fr')
        self.assertTrue(rendu['wa_url'].startswith('https://wa.me/'))

    def test_la_darija_du_lead_est_respectee(self):
        self.lead.langue_preferee = 'darija'
        self.lead.save(update_fields=['langue_preferee'])
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Bonjour {prenom}', corps_darija='السلام {prenom}')
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertEqual(rendu['langue'], 'darija')
        self.assertIn('السلام', rendu['message'])

    def test_un_gabarit_maison_prime_sur_le_defaut(self):
        MessageTemplate.objects.create(
            company=self.company, cle='identite', corps_fr='Texte maison')
        self.assertEqual(
            message_pour_etape(self._touche(), user=self.acteur)['message'],
            'Texte maison')


class AucunChiffreInventeTests(_Base):
    slug = 'mry13-omission'

    def _devis(self, reference, date_validite=None):
        client = Client.objects.create(
            company=self.company, nom='Client', email=f'{reference}@ex.com')
        return Devis.objects.create(
            company=self.company, reference=reference, client=client,
            lead=self.lead, statut='envoye', taux_tva=Decimal('20.00'),
            date_validite=date_validite)

    def test_une_phrase_sans_date_de_validite_est_OMISE(self):
        """« valable jusqu'au  » serait pire que rien : le client lirait une
        promesse tronquée. On perd la phrase, jamais la vérité.

        La date est INDÉTERMINABLE quand la touche ne porte aucun devis de
        l'ERP (TREADMILL-1538 : « un devis parti hors ERP compte aussi ») —
        c'est le cas que ce test tient désormais. Un devis SANS
        ``date_validite`` n'en est plus un : CAD59 (21/09/2026) fait lire au
        message le MÊME repli que le PDF (``date_validite``, sinon date de
        création + le réglage société ``quote_validity_days``,
        ``ventes.selectors.date_validite_effective``). Avant CAD59, le
        WhatsApp supprimait sa phrase pendant que le PDF du même dossier
        affichait « valable jusqu'au X » — deux voix contradictoires. La
        règle MRY13 n'a pas bougé d'un pouce : la phrase tombe quand la
        VALEUR manque ; c'est la valeur qui a cessé de manquer.
        """
        MessageTemplate.objects.create(
            company=self.company, cle='j9_validite',
            corps_fr=("Bonjour {prenom}. Votre proposition est valable "
                      "jusqu'au {date_validite}. Je reste disponible."))
        rendu = message_pour_etape(
            self._touche(template_cle='j9_validite', devis=None),
            user=self.acteur)
        self.assertNotIn('{date_validite}', rendu['message'])
        self.assertNotIn('valable', rendu['message'])
        self.assertIn('Bonjour Aziz', rendu['message'])
        self.assertIn('Je reste disponible', rendu['message'])
        self.assertIn('date_validite', rendu['placeholders_manquants'])

    def test_CAD59_un_devis_sans_date_cite_celle_que_le_PDF_imprime(self):
        """La contrepartie de l'omission : la phrase est GARDÉE dès que la
        date est déterminable, et c'est EXACTEMENT celle du PDF — jamais une
        date inventée ici (CAD59, règle #4 : on lit la surface de ventes, on
        ne touche pas au moteur de rendu)."""
        from apps.ventes.selectors import date_validite_effective

        MessageTemplate.objects.create(
            company=self.company, cle='j9_validite',
            corps_fr=("Bonjour {prenom}. Votre proposition est valable "
                      "jusqu'au {date_validite}. Je reste disponible."))
        devis = self._devis('DEV-MRY13-0001', date_validite=None)
        attendue = date_validite_effective(devis)
        self.assertIsNotNone(attendue)
        rendu = message_pour_etape(
            self._touche(template_cle='j9_validite', devis=devis),
            user=self.acteur)
        self.assertIn(attendue.strftime('%d/%m/%Y'), rendu['message'])
        self.assertEqual(rendu['placeholders_manquants'], [])

    def test_la_phrase_est_gardee_quand_la_date_existe(self):
        MessageTemplate.objects.create(
            company=self.company, cle='j9_validite',
            corps_fr="Valable jusqu'au {date_validite}.")
        validite = aujourd_hui_local() + datetime.timedelta(days=30)
        devis = self._devis('DEV-MRY13-0002', date_validite=validite)
        rendu = message_pour_etape(
            self._touche(template_cle='j9_validite', devis=devis),
            user=self.acteur)
        self.assertIn(validite.strftime('%d/%m/%Y'), rendu['message'])
        self.assertEqual(rendu['placeholders_manquants'], [])

    def test_le_lien_est_lURL_reelle_de_la_proposition(self):
        MessageTemplate.objects.create(
            company=self.company, cle='j1_pdf', corps_fr='Voici : {lien}')
        devis = self._devis('DEV-MRY13-0003')
        rendu = message_pour_etape(
            self._touche(template_cle='j1_pdf', devis=devis),
            user=self.acteur)
        from apps.ventes.utils.client_links import url_proposition
        self.assertIn(url_proposition(devis), rendu['message'])

    def test_garanties_sans_devis_rattache_prend_le_devis_envoye_du_lead(self):
        """11/11/2026 — 13 « Garanties fabricants » sur 113 en prod partaient
        sans lien : la touche n'avait pas de devis rattaché alors que le lead
        en avait un ENVOYÉ. Repli sur ce devis (même règle que le filet)."""
        devis = self._devis('DEV-MRY13-0004')
        rendu = message_pour_etape(
            self._touche(template_cle='j6_garanties', devis=None),
            user=self.acteur)
        from apps.ventes.utils.client_links import url_proposition
        self.assertIn(url_proposition(devis), rendu['message'])
        self.assertNotIn('lien', rendu['placeholders_manquants'])

    def test_garanties_jamais_un_lien_vers_un_brouillon(self):
        devis = self._devis('DEV-MRY13-0005')
        Devis.objects.filter(pk=devis.pk).update(statut='brouillon')
        rendu = message_pour_etape(
            self._touche(template_cle='j6_garanties', devis=None),
            user=self.acteur)
        self.assertNotIn('/proposition/', rendu['message'])
        self.assertIn('lien', rendu['placeholders_manquants'])

    def test_aucun_chiffre_de_prix_ne_peut_etre_un_placeholder(self):
        """Prix, kWc et économies restent dans le devis : un `{prix}` laissé
        dans un gabarit ne serait JAMAIS rempli — il resterait visible, ce que
        la garde de placeholders de MRY12 interdit déjà à la saisie."""
        from apps.parametres.models_messages import PLACEHOLDERS_RELANCE
        for interdit in ('{prix}', '{montant}', '{kwc}', '{economie}'):
            self.assertNotIn(interdit, PLACEHOLDERS_RELANCE)


class LienDeRendezVousTests(_Base):
    """MRY13 — `{lien_rdv}` obéit à la MÊME règle que les autres placeholders.

    Il y échappait : `resoudre_lien_rdv` remplaçait le placeholder par '' dès
    que la génération du jeton échouait, AVANT le calcul des placeholders
    manquants. La phrase « réservez ici :  » n'était donc jamais omise et
    partait au client avec un blanc — exactement ce que la règle « aucun
    chiffre/lien inventé » interdit —, et `placeholders_manquants` n'en disait
    rien à l'appelant.
    """

    slug = 'mry13-lien-rdv'

    def _gabarit(self):
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr=('Bonjour {prenom}. Réservez votre visite ici : '
                      '{lien_rdv}. Je reste disponible.'))

    def test_un_lien_introuvable_fait_OMETTRE_la_phrase(self):
        self._gabarit()
        with mock.patch('apps.crm.visites_rdv.public_booking_url',
                        side_effect=RuntimeError('jeton indisponible')):
            rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('lien_rdv', rendu['placeholders_manquants'])
        self.assertNotIn('Réservez', rendu['message'])
        self.assertNotIn('{lien_rdv}', rendu['message'])
        # Le reste du message survit : on perd la phrase, jamais la vérité.
        self.assertIn('Bonjour Aziz', rendu['message'])
        self.assertIn('Je reste disponible', rendu['message'])

    def test_un_lien_resolu_garde_la_phrase(self):
        self._gabarit()
        with mock.patch('apps.crm.visites_rdv.public_booking_url',
                        return_value='https://exemple.test/rdv/jeton'):
            rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertEqual(rendu['placeholders_manquants'], [])
        self.assertIn('Réservez', rendu['message'])
        self.assertIn('https://exemple.test/rdv/jeton', rendu['message'])

    def test_un_gabarit_sans_le_placeholder_ne_cree_aucun_jeton(self):
        """Garde négative (XSAL17) : aucun lien n'est généré à l'avance."""
        MessageTemplate.objects.create(
            company=self.company, cle='identite', corps_fr='Bonjour {prenom}.')
        with mock.patch('apps.crm.visites_rdv.public_booking_url') as booking:
            rendu = message_pour_etape(self._touche(), user=self.acteur)
        booking.assert_not_called()
        self.assertEqual(rendu['message'], 'Bonjour Aziz.')


class VocalTests(_Base):
    slug = 'mry13-vocal'

    def test_le_vocal_nouvre_que_la_conversation(self):
        """Le texte de `vocal_j3` est un SCRIPT À DIRE : le pré-remplir dans
        WhatsApp ferait coller à Meryem le script au lieu de le prononcer."""
        rendu = message_pour_etape(
            self._touche(template_cle='vocal_j3'), user=self.acteur)
        self.assertNotIn('?text=', rendu['wa_url'])
        self.assertTrue(rendu['message'])
        self.assertNotIn('{', rendu['message'])

    def test_les_autres_touches_pre_remplissent_bien(self):
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('?text=', rendu['wa_url'])


class NumeroInvalideTests(_Base):
    slug = 'mry13-numero'

    def test_wa_url_null_sans_numero(self):
        self.lead.telephone = None
        self.lead.whatsapp = None
        self.lead.save(update_fields=['telephone', 'whatsapp'])
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIsNone(rendu['wa_url'])

    def test_le_POST_refuse_un_numero_inexploitable(self):
        """Prétendre avoir contacté quelqu'un qu'on ne peut pas joindre
        fausserait la file du lendemain ET le KPI."""
        self.lead.telephone = None
        self.lead.whatsapp = None
        self.lead.save(update_fields=['telephone', 'whatsapp'])
        touche = self._touche()
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/whatsapp/')
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(resp.data['detail'], 'Numéro de téléphone invalide.')
        touche.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.A_FAIRE)


class ApiTests(_Base):
    slug = 'mry13-api'

    def test_message_est_une_lecture_sous_crm_voir(self):
        """ACVI3 (D-ACVI-2) — plus ouverte à tout rôle : `crm_voir` exigé."""
        from apps.roles.models import Role
        touche = self._touche()
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.normal)}')
        url = f'/api/django/crm/relance-etapes/{touche.pk}/message/'
        self.assertEqual(api.get(url).status_code, 403)
        self.normal.role = Role.objects.create(
            company=self.company, nom='MRY13 lecteur',
            permissions=['crm_voir'])
        self.normal.save(update_fields=['role'])
        resp = api.get(url)
        self.assertEqual(resp.status_code, 200, resp.data)
        for cle in ('message', 'wa_url', 'langue', 'phone',
                    'placeholders_manquants'):
            self.assertIn(cle, resp.data)

    def test_message_ne_marque_RIEN(self):
        touche = self._touche()
        self.api.get(f'/api/django/crm/relance-etapes/{touche.pk}/message/')
        touche.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.A_FAIRE)

    def test_whatsapp_est_refuse_au_role_normal(self):
        touche = self._touche()
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.normal)}')
        resp = api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/whatsapp/')
        self.assertEqual(resp.status_code, 403)

    def test_le_POST_journalise_sans_avancer_la_touche(self):
        """RELANCE-WA (fondateur 08/09/2026) — ouvrir WhatsApp n'est pas une
        réponse du client : la touche reste À FAIRE, le clic entre dans
        l'historique (activité typée WhatsApp) et le premier contact est
        horodaté (MRY19)."""
        touche = self._touche()
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/whatsapp/')
        self.assertEqual(resp.status_code, 200, resp.data)
        touche.refresh_from_db()
        self.assertEqual(touche.statut, RelanceEtape.Statut.A_FAIRE)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.first_contacted_at)
        # MRY10 — une activité TYPÉE WhatsApp, pas une note libre.
        activite = LeadActivity.objects.filter(
            lead=self.lead, kind=LeadActivity.Kind.WHATSAPP).first()
        self.assertIsNotNone(activite)
        self.assertIn('WhatsApp ouvert', activite.body)
        self.assertEqual(activite.user, self.acteur)
        # Aucune issue posée : la cadence n'est ni arrêtée ni avancée.
        # CKP1 — ni saut humain, ni annulation moteur.
        self.assertEqual(self.lead.relance_etapes.filter(
            statut__in=(RelanceEtape.Statut.SAUTEE,
                        RelanceEtape.Statut.ANNULEE)).count(), 0)

    def test_la_reponse_du_POST_porte_letape_a_jour(self):
        touche = self._touche()
        resp = self.api.post(
            f'/api/django/crm/relance-etapes/{touche.pk}/whatsapp/')
        self.assertEqual(resp.data['etape']['statut'], 'a_faire')

    def test_touche_dune_autre_societe_404(self):
        autre = _company('mry13-autre')
        owner = User.objects.create_user(
            username='mry13-autre-u', password='x', company=autre)
        lead_autre = Lead.objects.create(
            company=autre, nom='Voisin', owner=owner,
            telephone='+212661998877')
        touche = RelanceEtape.objects.create(
            company=autre, lead=lead_autre, ordre=1, canal='whatsapp',
            due_date=LUNDI.date(), cadence='contact', template_cle='identite')
        self.assertEqual(
            self.api.get(
                f'/api/django/crm/relance-etapes/{touche.pk}/message/'
            ).status_code, 404)


class AucunEnvoiReseauTests(_Base):
    """Garde négative (décision D5) : le serveur RÉEND, il n'ENVOIE jamais."""

    slug = 'mry13-d5'

    def test_le_module_nimporte_aucun_client_denvoi(self):
        import ast
        import inspect

        from apps.crm import cadence_messages
        source = inspect.getsource(cadence_messages.message_pour_etape)
        # La docstring de la fonction EXPLIQUE volontairement l'absence de
        # BSP (« Aucun BSP, aucun appel réseau sortant ») : un grep littéral
        # sur la source complète se prend lui-même au mot. On retire la
        # docstring via l'AST (jamais en l'effaçant du code — elle reste,
        # seul le TEXTE analysé change) avant de chercher du CODE interdit.
        arbre = ast.parse(source)
        fonction = arbre.body[0]
        corps = fonction.body
        if (corps and isinstance(corps[0], ast.Expr)
                and isinstance(corps[0].value, ast.Constant)
                and isinstance(corps[0].value.value, str)):
            corps = corps[1:]
        code_sans_docstring = '\n'.join(
            ast.get_source_segment(source, noeud) or '' for noeud in corps)
        for interdit in ('requests.', 'urlopen', 'send_mail', 'bsp',
                         'graph.facebook'):
            self.assertNotIn(interdit, code_sans_docstring.lower())

    def test_le_defaut_du_gabarit_reste_celui_de_MRY12(self):
        """Le rendu part des textes VALIDÉS, jamais d'un texte fabriqué."""
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        defaut = MESSAGE_TEMPLATE_DEFAULTS['identite']
        # CAD65 — la salutation porte `{civilite}` (vide ici : neutre) ; on
        # compare les fragments LITTÉRAUX qui l'encadrent.
        self.assertIn(defaut.split('{civilite}')[0].strip(),
                      rendu['message'])
        self.assertIn(defaut.split('{prenom}')[1].split('{')[0],
                      rendu['message'])


class CiviliteTests(_Base):
    """CAD65 (audit L3 du 21/09/2026) — la civilité est une DONNÉE du lead
    (`Lead.civilite`), plus un « M. » posé d'office (décision du 07/09/2026,
    qui faisait dire « Bonjour M. » à une cliente) : civilité connue ⇒
    « M. »/« Mme » (« السي »/« لالة » en darija) ; inconnue ⇒ salutation
    NEUTRE, jamais un genre supposé. Un prénom manquant ne fait toujours pas
    sauter la salutation."""
    slug = 'mry13-civilite'

    def test_sans_civilite_la_salutation_est_neutre(self):
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('Bonjour Aziz', rendu['message'])
        self.assertNotIn('M. Aziz', rendu['message'])
        self.assertNotIn('civilite', rendu['placeholders_manquants'])

    def test_la_civilite_saisie_est_rendue(self):
        self.lead.civilite = 'Mme'
        self.lead.save(update_fields=['civilite'])
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('Bonjour Mme Aziz', rendu['message'])

    def test_la_civilite_darija_suit_la_donnee(self):
        self.lead.langue_preferee = 'darija'
        self.lead.civilite = 'M.'
        self.lead.save(update_fields=['langue_preferee', 'civilite'])
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Bonjour {civilite} {prenom}',
            corps_darija='السلام عليكم {civilite} {prenom}')
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn('السي Aziz', rendu['message'])

    def test_un_prenom_manquant_laisse_la_place_au_nom(self):
        self.lead.prenom = ''
        self.lead.save(update_fields=['prenom'])
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertIn(f'Bonjour {self.lead.nom}', rendu['message'])
        self.assertNotIn('prenom', rendu['placeholders_manquants'])


class ConseillerTests(_Base):
    """Règle fondateur du 08/09/2026 : aucun prénom n'est codé en dur dans un
    message client — {conseiller} vient du RESPONSABLE du lead, jamais de
    l'utilisateur qui clique. Capture du bug : sur un lead dont le
    responsable était Reda, la modale affichait « je suis Meryem » (le
    prénom de l'utilisateur connecté)."""
    slug = 'mry13-conseiller'

    def test_sans_prenom_la_phrase_est_omise(self):
        """ACVI54 — le login ne sort jamais dans un message client."""
        self.acteur.first_name = ''
        self.acteur.username = 'demo_admin_mry13'
        self.acteur.save(update_fields=['first_name', 'username'])
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Bonjour. Je suis {conseiller}.')
        touche = self._touche()
        touche.lead.owner = self.acteur
        rendu = message_pour_etape(touche, user=self.acteur)
        self.assertNotIn('demo_admin_mry13', rendu['message'])
        self.assertNotIn('Je suis', rendu['message'])
        self.assertIn('conseiller', ' '.join(rendu['placeholders_manquants']))

    def test_le_conseiller_est_le_responsable_du_lead(self):
        """Dans le fixture de base, `lead.owner` est déjà `self.acteur`
        (« Meryem ») : ce test documente que {conseiller} vient bien du
        RESPONSABLE, pas d'une coïncidence avec l'utilisateur courant — le
        test suivant les distingue explicitement."""
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Je suis {conseiller}.')
        self.assertEqual(
            message_pour_etape(self._touche(), user=self.acteur)['message'],
            'Je suis Meryem.')

    def test_le_responsable_du_lead_prime_sur_lutilisateur_courant(self):
        """LE bug capturé le 08/09/2026 : un autre utilisateur (Karim) qui
        clique sur un lead dont le responsable est Salma ne doit JAMAIS
        apparaître comme expéditeur — le message reste signé Salma."""
        responsable = User.objects.create_user(
            username=f'{self.slug}-responsable', password='x',
            company=self.company, first_name='Salma')
        self.lead.owner = responsable
        self.lead.save(update_fields=['owner'])
        utilisateur_qui_clique = User.objects.create_user(
            username=f'{self.slug}-clic', password='x',
            company=self.company, first_name='Karim')
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Je suis {conseiller}.')
        rendu = message_pour_etape(
            self._touche(), user=utilisateur_qui_clique)
        self.assertEqual(rendu['message'], 'Je suis Salma.')

    def test_sans_owner_ni_responsable_par_defaut_repli_sur_lutilisateur(self):
        """Sans responsable de lead ET sans `responsable_defaut_leads`
        configuré pour la société (le `CompanyProfile` du fixture en a un,
        mais vide), le dernier repli reste l'utilisateur courant — jamais un
        message sans expéditeur."""
        self.lead.owner = None
        self.lead.save(update_fields=['owner'])
        profile = CompanyProfile.objects.get(company=self.company)
        self.assertIsNone(profile.responsable_defaut_leads)
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Je suis {conseiller}.')
        rendu = message_pour_etape(self._touche(), user=self.acteur)
        self.assertEqual(rendu['message'], 'Je suis Meryem.')

    def test_responsable_desactive_repli_sur_le_responsable_par_defaut(self):
        """AMSG14 — un compte désactivé ne signe jamais un message client :
        repli sur le responsable par défaut ACTIF, sinon l'utilisateur
        courant."""
        parti = User.objects.create_user(
            username=f'{self.slug}-parti', password='x',
            company=self.company, first_name='Ancien', is_active=False)
        defaut = User.objects.create_user(
            username=f'{self.slug}-defaut', password='x',
            company=self.company, first_name='Nadia')
        self.lead.owner = parti
        self.lead.save(update_fields=['owner'])
        profile = CompanyProfile.objects.get(company=self.company)
        profile.responsable_defaut_leads = defaut
        profile.save(update_fields=['responsable_defaut_leads'])
        MessageTemplate.objects.create(
            company=self.company, cle='identite',
            corps_fr='Je suis {conseiller}.')
        touche = self._touche()
        rendu = message_pour_etape(touche, user=self.acteur)
        self.assertEqual(rendu['message'], 'Je suis Nadia.')

        # Responsable par défaut désactivé lui aussi : l'utilisateur courant.
        defaut.is_active = False
        defaut.save(update_fields=['is_active'])
        rendu = message_pour_etape(touche, user=self.acteur)
        self.assertEqual(rendu['message'], 'Je suis Meryem.')


# ═══════════════════════════════════════════════════════════════════════════
# APAR56 — le texte personnalisé part identique en WhatsApp ET en e-mail
# ═══════════════════════════════════════════════════════════════════════════
# APAR56 (C-APAR-045) — le texte personnalisé d'une touche part identique en
# WhatsApp ET en e-mail.
#
# Sonde VB p8 : avec `j9_validite` personnalisé par la société, la touche
# WhatsApp rendait le texte de la société mais la touche e-mail rendait la
# forme e-mail CODÉE (`MESSAGE_TEMPLATE_FORMES_EMAIL`). Désormais une
# personnalisation prime ; l'objet reste celui de la forme. Sans
# personnalisation, l'e-mail garde sa forme codée.
#
# Source réelle : `MessageTemplate.get_corps` et `message_pour_etape` réels.

CUSTOM = 'CUSTOM APAR56 : votre proposition reste valable, {prenom}.'
#: Propre à la forme e-mail codée de j9_validite (absent du texte WhatsApp).
FRAGMENT_FORME = 'je vous joins de nouveau votre proposition'


class FormeEmailPersonnaliseeTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='APAR56 Solaire', slug='apar56-forme-email')
        self.user = User.objects.create_user(
            username='apar56-resp', password='x',
            role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Alaoui', prenom='Nadia',
            telephone='+212661565656', email='nadia.apar56@example.com',
            owner=self.user)

    def _etape(self, canal):
        # ACRM55 — une seule touche OUVERTE par barreau : la touche du canal
        # précédent (déjà rendue) libère le barreau J9.
        RelanceEtape.objects.filter(
            lead=self.lead, cadence='apres_devis', ordre=9,
            statut=RelanceEtape.Statut.A_FAIRE).delete()
        return RelanceEtape.objects.create(
            company=self.company, lead=self.lead, cadence='apres_devis',
            ordre=9, due_date=datetime.date(2026, 10, 20), canal=canal,
            libelle='J9 validité', template_cle='j9_validite')

    def _rendus(self):
        return {canal: message_pour_etape(self._etape(canal), user=self.user)
                for canal in (RelanceEtape.Canal.EMAIL,
                              RelanceEtape.Canal.WHATSAPP)}

    def test_personnalisation_identique_email_et_whatsapp(self):
        MessageTemplate.objects.create(
            company=self.company, cle='j9_validite', corps_fr=CUSTOM)
        rendus = self._rendus()
        for canal, rendu in rendus.items():
            self.assertIn('CUSTOM APAR56', rendu['message'], canal)
        self.assertEqual(rendus['email']['message'],
                         rendus['whatsapp']['message'])
        self.assertNotIn(FRAGMENT_FORME, rendus['email']['message'])

    def test_sans_personnalisation_email_garde_la_forme_codee(self):
        rendus = self._rendus()
        self.assertNotIn('CUSTOM', rendus['email']['message'])
        self.assertIn(FRAGMENT_FORME, forme_email('j9_validite')['corps'])
        self.assertIn(FRAGMENT_FORME, rendus['email']['message'])
        self.assertNotIn(FRAGMENT_FORME, rendus['whatsapp']['message'])


class PanneauVisiteClientTests(_Base):
    """CADV141 — la ligne de visite en tête du panneau d'appel."""
    slug = 'cadv141-panneau'

    def _devis(self, **etude):
        client = Client.objects.create(
            company=self.company, nom='Client', email='cadv141@ex.com')
        return Devis.objects.create(
            company=self.company, reference='DEV-CADV141', client=client,
            lead=self.lead, statut='envoye', taux_tva=Decimal('20.00'),
            etude_params=etude)

    def _bloc(self):
        from apps.crm import panneau_appel
        return panneau_appel.panneau_appel(
            Lead.objects.get(pk=self.lead.pk))['visite_client']

    def test_demandee_affiche_les_creneaux_en_tete(self):
        from apps.crm.cadence_signaux import noter_demande_visite_client
        noter_demande_visite_client(
            self.lead, creneaux=[{'jour': '2026-09-16', 'moment': 'matin'}])
        self.assertEqual(self._bloc(), {
            'etat': 'demandee',
            'ligne': 'Le client a demandé une visite : mercredi 16 matin'})

    def test_a_demander_propose_la_visite_tant_que_le_devis_nest_pas_final(self):
        self.assertEqual(self._bloc(), {'etat': 'a_demander', 'ligne': None})
        devis = self._devis()
        self.assertEqual(self._bloc(), {
            'etat': 'a_demander',
            'ligne': 'Proposer la visite technique gratuite'})
        devis.etude_params = {'devis_final': True}
        devis.save(update_fields=['etude_params'])
        self.assertEqual(self._bloc(), {'etat': 'a_demander', 'ligne': None})

    def test_planifiee_et_faite_n_affichent_rien(self):
        Lead.objects.filter(pk=self.lead.pk).update(visite_effectuee=True)
        self.assertEqual(self._bloc(), {'etat': 'faite', 'ligne': None})


class PhraseDeVisiteTests(_Base):
    """FIX-VISITE (12/12/2026) — la phrase « visite technique gratuite, sans
    engagement » du WhatsApp J1 et des scripts d'appel J2 / J7 / J14 n'est pas
    rendue quand la visite est planifiée ou faite (``etat_visite_client``), ou
    que le devis de la touche est final ; le reste du texte est intact, et un
    texte de la société sans cette phrase n'est jamais retouché."""
    slug = 'fix-visite'
    CLES = (('j1_pdf', 'whatsapp'), ('appel_suivi_j2', 'appel'),
            ('appel_suivi_j7', 'appel'), ('appel_suivi_j11', 'appel'))
    VISITE = {'fr': 'visite technique gratuite', 'darija': 'زيارة تقنية'}

    def setUp(self):
        super().setUp()
        client = Client.objects.create(
            company=self.company, nom='Client', email='fix-visite@ex.com')
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-FIX-VISITE', client=client,
            lead=self.lead, statut='envoye', taux_tva=Decimal('20.00'))

    def _rendus(self, langue='fr'):
        rendus = {}
        for ordre, (cle, canal) in enumerate(self.CLES, start=1):
            touche = RelanceEtape.objects.create(
                company=self.company, lead=self.lead, ordre=ordre,
                canal=canal, due_date=LUNDI.date(), due_at=LUNDI,
                cadence='apres_devis', template_cle=cle, devis=self.devis)
            rendus[cle] = message_pour_etape(
                touche, user=self.acteur, langue=langue)['message']
            touche.delete()
        return rendus

    def _visite_proposee(self, langue='fr'):
        return {cle: self.VISITE[langue] in texte
                for cle, texte in self._rendus(langue).items()}

    def test_les_phrases_sont_celles_des_defauts(self):
        from apps.crm.cadence_messages import PHRASES_VISITE_PAR_DEFAUT
        from apps.parametres.models_messages import (
            MESSAGE_TEMPLATE_DEFAULTS_DARIJA)
        defauts = {'fr': MESSAGE_TEMPLATE_DEFAULTS,
                   'darija': MESSAGE_TEMPLATE_DEFAULTS_DARIJA}
        for langue, phrases in PHRASES_VISITE_PAR_DEFAUT.items():
            self.assertEqual(set(phrases), {cle for cle, _ in self.CLES})
            for cle, phrase in phrases.items():
                with self.subTest(langue=langue, cle=cle):
                    self.assertIn(phrase, defauts[langue][cle])
                    self.assertNotIn(self.VISITE[langue],
                                     defauts[langue][cle].replace(phrase, ''))

    def test_rien_ou_seulement_demandee_la_visite_reste_proposee(self):
        from apps.crm.cadence_signaux import noter_demande_visite_client
        tous = {cle: True for cle, _ in self.CLES}
        self.assertEqual(self._visite_proposee(), tous)
        noter_demande_visite_client(
            self.lead, creneaux=[{'jour': '2026-09-16', 'moment': 'matin'}])
        self.assertEqual(self._visite_proposee(), tous)
        self.assertEqual(self._visite_proposee('darija'), tous)

    def test_visite_faite_aucune_phrase_le_reste_intact(self):
        self.lead.visite_effectuee = True
        self.lead.save(update_fields=['visite_effectuee'])
        aucun = {cle: False for cle, _ in self.CLES}
        self.assertEqual(self._visite_proposee(), aucun)
        self.assertEqual(self._visite_proposee('darija'), aucun)
        rendus = self._rendus()
        self.assertIn('Je suis là pour la moindre question. Répondez STOP',
                      rendus['j1_pdf'])
        self.assertTrue(rendus['appel_suivi_j2'].endswith(
            'ce qui mérite une explication.'))
        self.assertIn('on le regarde ensemble.', rendus['appel_suivi_j7'])
        self.assertIn("réflexion ? S'il vous faut plus de temps",
                      rendus['appel_suivi_j11'])

    def test_visite_planifiee_aucune_phrase(self):
        with mock.patch('apps.crm.cadence_selectors.etat_visite_client',
                        return_value={'etat': 'planifiee'}):
            self.assertEqual(self._visite_proposee(),
                             {cle: False for cle, _ in self.CLES})

    def test_devis_final_aucune_phrase(self):
        self.devis.etude_params = {'devis_final': True}
        self.devis.save(update_fields=['etude_params'])
        self.assertEqual(self._visite_proposee(),
                         {cle: False for cle, _ in self.CLES})

    def test_un_texte_de_la_societe_sans_la_phrase_n_est_pas_retouche(self):
        maison = ('Bonjour {prenom}, je peux passer pour une visite technique '
                  'gratuite quand vous voulez.')
        MessageTemplate.objects.create(
            company=self.company, cle='appel_suivi_j7', corps_fr=maison)
        self.lead.visite_effectuee = True
        self.lead.save(update_fields=['visite_effectuee'])
        self.assertEqual(self._rendus()['appel_suivi_j7'],
                         maison.replace('{prenom}', 'Aziz'))

    def test_la_touche_sert_l_etat_qui_retire_le_panneau_de_visite(self):
        """T5-02 — ``lead_visite_prevue_ou_faite`` (sans requête) : faux sans
        visite (la phrase est rendue), vrai dès que la visite pose sa date ou
        est faite (la phrase est retirée). Le devis final n'y entre pas (lu
        dans ``etude_params``, jamais chargé par la file — ACVI77)."""
        from apps.crm.serializers_cadence import RelanceEtapeSerializer

        def servi():
            self.lead.refresh_from_db()
            touche = RelanceEtape.objects.create(
                company=self.company, lead=self.lead, ordre=1, canal='appel',
                due_date=LUNDI.date(), due_at=LUNDI, cadence='apres_devis',
                template_cle='appel_suivi_j7', devis=self.devis)
            with self.assertNumQueries(0):
                valeur = (RelanceEtapeSerializer()
                          .get_lead_visite_prevue_ou_faite(touche))
            touche.delete()
            return valeur

        self.assertIs(servi(), False)
        self.assertTrue(all(self._visite_proposee().values()))
        Lead.objects.filter(pk=self.lead.pk).update(
            visite_prevue_le=LUNDI.date())
        self.assertIs(servi(), True)
        Lead.objects.filter(pk=self.lead.pk).update(
            visite_prevue_le=None, visite_effectuee=True)
        self.assertIs(servi(), True)
        self.assertFalse(any(self._visite_proposee().values()))
