"""Rejeu des droits du tour 7 à l'écran (chantiers L5, lot 3), côté serveur de
la fiche. Chaque point est tenu par la ROUTE, un profil réel à la fois."""
import json
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from authentication.models import Company
from apps.crm.models import Client, Lead
from apps.installations.models import Installation
from apps.roles.models import Role
from apps.sav.models import Ticket

User = get_user_model()
BASE = '/api/django/installations/chantiers/'
CONTRAT = json.loads((Path(__file__).resolve().parent / 'contract_samples'
                      / 'chantier_pret_a_poser.json').read_text(encoding='utf-8'))
#: Les profils qui lisent la fiche complète (le Commercial lit la forme « état »).
PROFILS = ('Directeur', 'Responsable', 'Technicien', 'Admin Ventes')


class RejeuDroitsTour7Tests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(slug='rejeu-t7', nom='Rejeu T7')
        call_command('init_roles', verbosity=0)
        self.comptes = {nom: self._compte(nom) for nom in PROFILS}
        self.lead = Lead.objects.create(company=self.company, nom='Opposée')
        self.client_fiche = Client.objects.create(
            company=self.company, nom='Opposée', telephone='0612345678')
        self.inst = Installation.objects.create(
            company=self.company, reference='CHT-T7', client=self.client_fiche,
            lead=self.lead, created_by=self.comptes['Directeur'],
            technicien_responsable=self.comptes['Technicien'])

    def _compte(self, nom):
        return User.objects.create_user(
            username=f't7-{nom}', password='x', company=self.company,
            role=Role.objects.get(company=self.company, nom=nom))

    def _fiche(self, nom, suite=''):
        api = APIClient()
        api.force_authenticate(self.comptes[nom])
        r = api.get(f'{BASE}{self.inst.pk}/{suite}')
        self.assertEqual(r.status_code, 200, (nom, r.data))
        return r.data

    # ── P47-05 — un refus de droit n'est pas une liste vide ───────────────
    def test_sans_ticket_zero_pour_tous(self):
        for nom in PROFILS:
            self.assertEqual(self._fiche(nom)['tickets_sav'],
                             CONTRAT['exemple_vide']['tickets_sav'], nom)

    def test_ticket_compte_pour_tous_et_refus_dit(self):
        """Mutant : servir ``nombre`` = ``visibles`` ⇒ échec."""
        Ticket.objects.create(
            company=self.company, reference='SAV-T7-SECRET', client=self.client_fiche,
            installation=self.inst, type=Ticket.Type.CORRECTIF,
            description='Texte secret', created_by=self.comptes['Directeur'])
        servi = {nom: self._fiche(nom)['tickets_sav'] for nom in PROFILS}
        self.assertEqual(servi['Admin Ventes'], {
            'nombre': 1, 'visibles': 0, 'code': 'droit_manquant',
            'motif': '1 ticket — réservé au SAV'})
        self.assertEqual(
            servi['Technicien'],
            CONTRAT['exemple_technicien_sans_ventes']['tickets_sav'])
        self.assertEqual(servi['Directeur'], CONTRAT['exemple']['tickets_sav'])
        self.assertNotIn('SECRET', json.dumps(servi).upper())

    # ── lot 4 — le parc du chantier, sur le même modèle ──────────────────
    def test_equipements_du_parc_comptes_pour_tous_et_refus_dit(self):
        """ROUGE sans la correction : la clé était absente et l'écran disait
        « Aucun équipement ». Mutants : ``nombre`` = ``visibles`` ; le rebut
        compté ; l'autre société comptée ⇒ échec."""
        from apps.sav.models import Equipement
        from apps.stock.models import Produit
        for nom in PROFILS:
            self.assertEqual(self._fiche(nom)['equipements_parc'],
                             CONTRAT['exemple_vide']['equipements_parc'], nom)
        produit = Produit.objects.create(
            company=self.company, nom='Onduleur', sku='T7-PARC', prix_vente=1)
        ailleurs = Company.objects.create(slug='rejeu-t7-b', nom='Ailleurs')
        for n, (societe, rebut) in enumerate((
                (self.company, False), (self.company, False), (self.company, False),
                (self.company, True), (ailleurs, False))):
            Equipement.objects.create(
                company=societe, produit=produit, installation=self.inst,
                numero_serie=f'SECRET-{n}', mis_au_rebut=rebut,
                created_by=self.comptes['Directeur'])
        servi = {nom: self._fiche(nom)['equipements_parc'] for nom in PROFILS}
        self.assertEqual(servi['Admin Ventes'], {
            'nombre': 3, 'visibles': 0, 'code': 'droit_manquant',
            'motif': '3 équipements — réservés au SAV'})
        for nom in ('Directeur', 'Responsable', 'Technicien'):
            self.assertEqual(servi[nom], CONTRAT['exemple']['equipements_parc'], nom)
        self.assertNotIn('SECRET', json.dumps(servi).upper())

    # ── Séries relevées : le même compte pour ceux qui les lisent ────────
    def test_series_du_chantier_servies_a_chaque_profil(self):
        """Le Technicien ne modifie pas la fiche mais lit le même compte que
        le bureau, sans structure ni prestation. L'Admin Ventes n'a aucun code
        du module (``lit_les_series``) : ``None``, jamais un zéro. Mutants :
        servir le compte derrière le droit de modifier, ou à tous ⇒ échec."""
        from apps.installations.models import ComponentSerial, Intervention
        from apps.stock.models import Categorie, Produit
        bom = []
        for nom, genre, quantite in (('Panneau', 'panneau', 12), ('Onduleur', 'onduleur', 1),
                                     ('Crochets', 'structure', 24), ('Mise en service', 'service', 1)):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku=f'T7-{genre}', prix_vente=100,
                categorie=Categorie.objects.create(
                    company=self.company, nom=nom, type_equipement=genre))
            bom.append({'produit_id': produit.pk, 'designation': nom, 'quantite': quantite})
        Installation.objects.filter(pk=self.inst.pk).update(bom=bom)
        pose = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            created_by=self.comptes['Directeur'])
        for n in range(3):
            ComponentSerial.objects.create(
                company=self.company, intervention=pose, numero_serie=f'T7-{n}',
                produit_id=bom[0]['produit_id'])
        for nom in PROFILS:
            servi = self._fiche(nom)['series_chantier']
            if nom == 'Admin Ventes':
                self.assertIsNone(servi)
                continue
            self.assertEqual((servi['nb_releves'], servi['nb_attendus']), (3, 13), nom)
            self.assertEqual(
                [(li['designation'], li['releve'], li['attendu']) for li in servi['lignes']],
                [('Panneau', 3, 12), ('Onduleur', 0, 1)], nom)

    # ── P46-01 — l'opposition au contact, servie à tous les profils ───────
    def test_opposition_au_contact_servie_a_tous(self):
        """Mutant : lire l'opposition derrière un droit du CRM ⇒ échec."""
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        for nom in PROFILS:
            site = self._fiche(nom)['client_site']
            self.assertEqual((site['peut_appeler'], site['motif']), (True, None), nom)
        Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
        for nom in PROFILS:
            site = self._fiche(nom)['client_site']
            self.assertEqual((site['peut_appeler'], site['motif']),
                             (False, MOTIF_CONTACT_REFUSE), nom)
            self.assertIsNone(site['telephone'], nom)

    # ── ACHT1923 — l'opposition suit la personne, pas la fiche du chantier ─
    def _refus(self, **champs):
        """``(peut_appeler, motif, téléphone)`` servis au Technicien, après
        ``champs`` posés sur le chantier."""
        Installation.objects.filter(pk=self.inst.pk).update(**champs)
        site = self._fiche('Technicien')['client_site']
        return site['peut_appeler'], site['motif'], site['telephone']

    def test_opposition_d_un_autre_lead_du_meme_client_suivie(self):
        """ROUGE sans la correction : seul le lead du chantier était lu. Ni
        numéro ni lien, le motif est dit, chantier né d'un autre lead ou sans
        lead. Mutant : lire les oppositions sans la société ⇒ échec."""
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        from apps.installations.whatsapp_client import _lien_ou_motif
        ailleurs = Company.objects.create(slug='rejeu-t7-opp', nom='Ailleurs')
        Lead.objects.create(company=ailleurs, nom='Voisine', telephone='0612345678',
                            ne_plus_contacter=True)
        self.assertEqual(self._refus(), (True, None, '0612345678'))
        self.assertEqual(self._refus(lead=None), (True, None, '0612345678'))
        autre = Lead.objects.create(company=self.company, nom='Opposée bis', telephone='0699999999',
                                    client=self.client_fiche)
        Lead.objects.filter(pk=autre.pk).update(ne_plus_contacter=True)
        for lead in (self.lead, None):
            self.assertEqual(self._refus(lead=lead), (False, MOTIF_CONTACT_REFUSE, None))
            inst = Installation.objects.get(pk=self.inst.pk)
            self.assertEqual(_lien_ou_motif(inst, 'Bonjour'), (None, MOTIF_CONTACT_REFUSE))

    def test_client_oppose_aucun_numero_servi_au_bureau_non_plus(self):
        """ROUGE sans la correction : ``client_site.telephone`` sortait encore
        au Directeur et au Responsable. L'opposition vient du lead du
        chantier, d'un autre lead du client ou d'un lead au même numéro ; ni
        l'en-tête ni une intervention (liste et fiche) ne sert le numéro.
        Joignable (ou opposé dans une AUTRE société) : le numéro sort."""
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        from apps.installations.models import Intervention
        Installation.objects.filter(pk=self.inst.pk).update(
            contact_site_nom='Gardien', contact_site_telephone='0612345678')
        iv = Intervention.objects.create(
            company=self.company, installation=self.inst, type_intervention='pose',
            technicien=self.comptes['Technicien'], created_by=self.comptes['Directeur'])
        base_iv = '/api/django/installations/interventions/'

        def servis(nom):
            api = APIClient()
            api.force_authenticate(self.comptes[nom])
            lus = [api.get(base_iv), api.get(f'{base_iv}{iv.pk}/')]
            self.assertEqual([r.status_code for r in lus], [200, 200], nom)
            return self._fiche(nom)['client_site'], json.dumps([r.data for r in lus], default=str)
        ailleurs = Company.objects.create(slug='rejeu-t7-num', nom='Ailleurs')
        Lead.objects.create(company=ailleurs, nom='Voisine', telephone='0612345678',
                            ne_plus_contacter=True)
        lecteurs = ('Directeur', 'Responsable', 'Technicien')
        for nom in lecteurs:
            site, interventions = servis(nom)
            self.assertEqual((site['telephone'], site['motif']), ('0612345678', None), nom)
            self.assertIn('0612345678', interventions, nom)
        for cas, champs in (('lead du chantier', {}), ('autre lead', {'client': self.client_fiche}),
                            ('même numéro', {'telephone': '+212 6 12 34 56 78'})):
            Lead.objects.filter(company=self.company).update(ne_plus_contacter=False)
            if champs:
                Lead.objects.create(company=self.company, nom=cas, ne_plus_contacter=True, **champs)
            else:
                Lead.objects.filter(pk=self.lead.pk).update(ne_plus_contacter=True)
            for nom in lecteurs:
                with self.subTest(cas=cas, profil=nom):
                    site, interventions = servis(nom)
                    self.assertEqual((site['peut_appeler'], site['motif']),
                                     (False, MOTIF_CONTACT_REFUSE))
                    self.assertNotIn('0612345678', json.dumps(site, default=str))
                    self.assertNotIn('0612345678', interventions)

    def test_opposition_du_meme_numero_ecrit_autrement_suivie(self):
        """Un lead opposé SANS lien avec le client, au même numéro (celui du
        client, puis celui du contact sur site) écrit en international.
        Mutant : comparer les numéros tels quels ⇒ échec."""
        from apps.crm.selectors import MOTIF_CONTACT_REFUSE
        refus = (False, MOTIF_CONTACT_REFUSE, None)
        Lead.objects.create(company=self.company, nom='Inconnue', telephone='+212 6 12 34 56 78',
                            ne_plus_contacter=True)
        self.assertEqual(self._refus(lead=None), refus)
        Client.objects.filter(pk=self.client_fiche.pk).update(telephone='0611111111')
        self.assertEqual(self._refus(), (True, None, '0611111111'))
        self.assertEqual(self._refus(contact_site_telephone='06 12 34 56 78'), refus)

    def test_liste_de_chantiers_juges_en_deux_requetes(self):
        """Mutant : une lecture des oppositions par chantier ⇒ échec."""
        from apps.crm.selectors import partager_oppositions, peut_contacter
        for n in range(4):
            Installation.objects.create(
                company=self.company, reference=f'CHT-T7-{n}', client=self.client_fiche)
        chantiers = list(Installation.objects.filter(
            company=self.company).select_related('client', 'lead'))
        partager_oppositions(chantiers)
        with self.assertNumQueries(2):
            self.assertEqual([peut_contacter(c) for c in chantiers], [True] * 5)

    # ── RF-4 — le droit servi est celui de la route de la confirmation ────
    def test_droit_de_lire_la_confirmation_egal_a_la_route(self):
        """Mutant : servir ``True`` à tous ⇒ échec pour l'Admin Ventes."""
        for nom in PROFILS:
            api = APIClient()
            api.force_authenticate(self.comptes[nom])
            r = api.get(f'{BASE}{self.inst.pk}/confirmation-date-pose/')
            servi = self._fiche(nom)['peut_lire_confirmation']
            self.assertIs(servi, nom != 'Admin Ventes', nom)
            self.assertEqual(r.status_code, 200 if servi else 403, (nom, r.data))

    # ── P410-04 — « Lever » n'est offert qu'à qui la route l'accepte ──────
    def test_droit_de_lever_egal_a_la_route_sur_la_fiche_et_la_reception(self):
        """Mutant : servir ``True`` à tous, ou juger la lecture en cours ⇒ échec
        pour l'Admin Ventes."""
        from apps.installations.models import Reserve
        for nom in PROFILS:
            with self.subTest(profil=nom):
                reserve = Reserve.objects.create(
                    company=self.company, installation=self.inst, description=f'Trappe {nom}')
                fiche = self._fiche(nom)['peut_lever_reserve']
                self.assertIs(self._fiche(nom, 'reception/')['peut_lever_reserve'], fiche)
                self.assertIs(fiche, nom != 'Admin Ventes')
                self.assertIs(self._fiche(nom)['peut_ajouter_reserve'], fiche)
                api = APIClient()
                api.force_authenticate(self.comptes[nom])
                r = api.post(f'{BASE}{self.inst.pk}/reserves/{reserve.pk}/lever/', {}, format='json')
                self.assertEqual(r.status_code, 200 if fiche else 403, r.data)

    # ── « Planifié » dit une seule fois au fil ────────────────────────────
    def test_passage_a_planifie_une_seule_ligne_au_fil(self):
        """Un geste, UNE ligne : au journal (``historique/``) comme au fil.
        Mutant : reposer la note à côté du changement ⇒ échec. Les deux lignes
        d'un chantier passé avant la correction sont fondues au fil."""
        from apps.installations.activity import PASSAGE_A_PLANIFIE, log_note
        Installation.objects.filter(pk=self.inst.pk).update(
            statut=Installation.Statut.MATERIEL_COMMANDE)
        api = APIClient()
        api.force_authenticate(self.comptes['Directeur'])
        r = api.patch(f'{BASE}{self.inst.pk}/', {'statut': 'planifie'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        lignes = [e for e in self._fiche('Directeur', 'fil/')['entrees']
                  if 'Planifié' in e['titre']]
        self.assertEqual([(e['genre'], e['detail']) for e in lignes],
                         [('statut', 'Date à fixer')])
        historique = self._fiche('Directeur', 'historique/')
        dites = [a for a in historique
                 if 'Planifié' in f'{a["new_value"] or ""}{a["body"] or ""}']
        self.assertEqual([(a['kind'], a['body']) for a in dites],
                         [('modification', 'Date à fixer')])
        # Ancien couple de lignes (changement nu, puis note du même geste).
        self.inst.activites.filter(field='statut').update(
            body=None, user=self.comptes['Directeur'])
        log_note(self.inst, self.comptes['Directeur'],
                 f'{PASSAGE_A_PLANIFIE}date de pose à fixer')
        self.assertEqual(
            [(e['genre'], e['detail'])
             for e in self._fiche('Directeur', 'fil/')['entrees'] if 'Planifié' in e['titre']],
            [('statut', 'Date de pose à fixer')])
        # La pose reçoit sa date : la précision, périmée, se tait ; le changement reste.
        r = api.patch(f'{BASE}{self.inst.pk}/', {'date_pose_prevue': '2027-01-08'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(
            [(e['genre'], e['detail'])
             for e in self._fiche('Directeur', 'fil/')['entrees'] if 'Planifié' in e['titre']],
            [('statut', None)])
        # Une note seule, sans changement de statut du même geste, reste.
        self.inst.activites.filter(field='statut').delete()
        log_note(self.inst, self.comptes['Directeur'], f'{PASSAGE_A_PLANIFIE}seule')
        self.assertIn(f'{PASSAGE_A_PLANIFIE}seule', [
            e['titre'] for e in self._fiche('Directeur', 'fil/')['entrees']])

    # ── T7-5 — « Matériel complet » exige une liste de matériel ───────────
    def test_materiel_sans_liste_a_renseigner(self):
        """Mutant : cocher le point quand aucun article n'est compté ⇒ échec."""
        from apps.stock.models import Produit
        produit = Produit.objects.create(
            company=self.company, nom='Câble', sku='T7-CABLE', prix_vente=10, quantite_stock=5)

        def lire(bom):
            Installation.objects.filter(pk=self.inst.pk).update(bom=bom)
            point = next(p for p in self._fiche('Directeur')['pret_a_poser']['points']
                         if p['cle'] == 'materiel')
            return (point['ok'], point['libelle'], point['valeur'])
        vide = (False, 'Liste du matériel', 'à renseigner')
        self.assertEqual(lire([]), vide)
        self.assertEqual(
            lire([{'produit_id': None, 'designation': 'Rails', 'quantite': 2}]), vide)
        self.assertEqual(
            lire([{'produit_id': produit.pk, 'designation': 'Câble', 'quantite': 1}]),
            (True, 'Matériel complet', '1 / 1'))

    # ── T7-4 — « Non concerné » dit par quelqu'un, ou rien de renseigné ────
    def test_dossier_reseau_a_renseigner_ou_non_concerne_dit(self):
        """Par les routes : fiche, Matériel, Planning. Mutant : lire la valeur
        de départ comme une réponse (ou une réponse comme un vide) ⇒ échec."""
        api = APIClient()
        api.force_authenticate(self.comptes['Directeur'])

        def lire():
            point = next(p for p in self._fiche('Directeur')['pret_a_poser']['points']
                         if p['cle'] == 'dossier_82_21')
            r = api.get(f'{BASE}materiel/')
            self.assertEqual(r.status_code, 200, r.data)
            materiel = next(c for c in r.data['chantiers']
                            if c['installation_id'] == self.inst.pk)['avertissement']
            r = api.get(f'{BASE}planning-semaine/')
            self.assertEqual(r.status_code, 200, r.data)
            planning = next(c for c in r.data['a_placer']
                            if c['installation_id'] == self.inst.pk)['avertissement_dossier']
            return (point['ok'], point['valeur'], materiel, planning)

        def envoyer(**champs):
            r = api.patch(f'{BASE}{self.inst.pk}/', champs, format='json')
            self.assertEqual(r.status_code, 200, r.data)
        vide = (False, 'à renseigner', 'Dossier réseau (loi 82-21) à renseigner',
                'Dossier réseau à renseigner')
        self.assertEqual(lire(), vide)
        envoyer(notes='autre champ')  # n'est pas une réponse
        self.assertEqual(lire(), vide)
        envoyer(dossier_statut='non_concerne')
        self.assertEqual(lire(), (True, 'Non concerné', None, None))
        self.assertEqual(
            list(self.inst.activites.filter(field='dossier_statut')
                 .values_list('old_value', 'new_value')), [('—', 'Non concerné')])
        envoyer(custom_data={})  # la réponse n'est pas effaçable par ce champ
        self.assertEqual(lire()[:2], (True, 'Non concerné'))
        envoyer(dossier_statut='a_deposer')
        self.assertEqual(lire()[:2], (False, 'à déposer'))

    def test_sans_numero_pas_d_appel_et_pas_de_motif(self):
        Client.objects.filter(pk=self.client_fiche.pk).update(telephone=None)
        site = self._fiche('Directeur')['client_site']
        self.assertEqual((site['telephone'], site['peut_appeler'], site['motif']),
                         (None, False, None))
