"""
Seed realistic demo data so no screen is empty on first launch.

Idempotent — safe to run twice (skips if the demo company already has data).

Run:
  docker compose exec django_core python manage.py seed_demo

Creates:
  - Company "TAQINOR Démo" + CompanyProfile
  - Users  : demo_admin / Demo@2026!  (admin)
             demo_resp  / Demo@2026!  (responsable)
  - 3 catégories, 2 fournisseurs, 8 produits (dont 2 sous le seuil d'alerte)
  - 5 clients
  - 5 devis répartis sur les statuts (brouillon, envoyé, accepté, refusé, expiré)
  - 1 bon de commande confirmé (depuis le devis accepté) + 1 en attente
  - 2 factures (1 émise, 1 payée)
  - Mouvements de stock d'entrée initiale
  - QAH12 : 1 compte portail client (demo_portail / Portail@2026!, portée
             portail_client, rattaché au 1er client démo — identifiants en dur,
             jamais envoyés), 2 équipements et 3 tickets SAV
  - Revue chantier : 2 techniciens (demo_tech / demo_tech2, Demo@2026!, rôle
             « Technicien »), le chantier du devis accepté DEV-DEMO-0003
             (technicien demo_tech, site Casablanca + GPS) et 1 intervention
             « Pose » du jour assignée à demo_tech (écran « Ma journée »)
"""
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone


class Command(BaseCommand):
    help = 'Seed demo company with realistic data (idempotent).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--force', action='store_true',
            help='Autorise le seed même hors DEBUG (à utiliser en connaissance '
                 'de cause — crée des comptes à mot de passe connu).',
        )

    #: ACHT1506 — le prénom et le nom de chaque compte de démonstration : un
    #: écran affiche une personne, jamais « demo_admin@taqinor.local ».
    NOMS_DES_COMPTES = {
        'demo_admin': ('Nadia', 'Berrada'),
        'demo_resp': ('Karim', 'Tahiri'),
        'demo_tech': ('Youssef', 'Technicien'),
        'demo_tech2': ('Hamza', 'Ouazzani'),
        'demo_portail': ('Client', 'Portail'),
        # Comptes de la société complète (``seed_demo_company``).
        'demo_admin_full': ('Salma', 'Chraibi'),
        'demo_resp_full': ('Mehdi', 'Lahlou'),
    }

    def _identite(self, username):
        prenom, nom = self.NOMS_DES_COMPTES[username]
        return {'first_name': prenom, 'last_name': nom}

    def _nommer_les_comptes(self, company):
        """ACHT1506 — base déjà semée : nomme les comptes de démonstration
        de CETTE société restés sans prénom NI nom. Un nom déjà saisi n'est
        jamais touché ; rejouer ne change rien."""
        from authentication.models import CustomUser
        for username in self.NOMS_DES_COMPTES:
            CustomUser.objects.filter(
                company=company, username=username, first_name='', last_name='',
            ).update(**self._identite(username))

    @transaction.atomic
    def handle(self, *args, **options):
        # ERR88 — refus en production. Cette commande crée demo_admin/demo_resp
        # avec un mot de passe EN DUR connu ('Demo@2026!'). Lancée par erreur
        # contre la prod, elle sèmerait des comptes à identifiants publics. On
        # exige donc DEBUG=True, ou un --force explicite pour passer outre.
        if not settings.DEBUG and not options.get('force'):
            raise CommandError(
                "seed_demo est refusé hors DEBUG : il crée des comptes à mot "
                "de passe connu (demo_admin/demo_resp). Relancez avec --force "
                "si vous êtes certain de cibler un environnement de démo."
            )
        # ASEC16 — une société RÉELLE peut porter le slug ``taqinor-demo`` :
        # seule ``est_demo=True`` autorise le seed (jamais le slug ni DEBUG).
        from authentication.selectors import (
            refus_societe_non_demo,
        )
        refus = refus_societe_non_demo('taqinor-demo')
        if refus:
            raise CommandError(refus)
        from authentication.models import Company, CustomUser
        from apps.parametres.models import CompanyProfile
        from apps.stock.models import (
            Categorie, Fournisseur, Produit, MouvementStock,
        )
        from apps.crm.models import Client, Lead
        from apps.ventes.models import (
            Devis, LigneDevis, BonCommande, Facture, LigneFacture,
        )

        company, created = Company.objects.get_or_create(
            slug='taqinor-demo',
            defaults={'nom': 'TAQINOR Démo', 'est_demo': True},
        )
        if not created and company.produits.exists():
            # QAH12 — les bases déjà semées reçoivent aussi le portail + SAV
            # (idempotent : rien n'est recréé s'ils existent).
            self._nommer_les_comptes(company)
            self._seed_portail_et_sav(company)
            self._seed_chantier_terrain(company)
            self.stdout.write(self.style.WARNING(
                'Demo company already seeded — nothing to do.'
            ))
            return

        profile = CompanyProfile.get(company)
        profile.nom = 'TAQINOR Démo'
        profile.adresse = '12 Boulevard Zerktouni, Casablanca'
        profile.email = 'demo@taqinor.local'
        profile.telephone = '+212 5 22 00 00 00'
        profile.save()

        # ── Users ──────────────────────────────────────────────────────
        admin, was_created = CustomUser.objects.get_or_create(
            username='demo_admin',
            defaults={
                'email': 'demo_admin@taqinor.local',
                **self._identite('demo_admin'),
                'role_legacy': CustomUser.ROLE_ADMIN,
                'company': company,
                'is_staff': True,
            },
        )
        if was_created:
            admin.set_password('Demo@2026!')
            admin.save()
        # Le propriétaire est PROTÉGÉ : ni supprimable ni rétrogradable (même
        # pour les bases déjà semées). Idempotent.
        if not admin.is_protected:
            admin.is_protected = True
            admin.save(update_fields=['is_protected'])

        resp, was_created = CustomUser.objects.get_or_create(
            username='demo_resp',
            defaults={
                'email': 'demo_resp@taqinor.local',
                **self._identite('demo_resp'),
                'role_legacy': CustomUser.ROLE_RESPONSABLE,
                'company': company,
            },
        )
        if was_created:
            resp.set_password('Demo@2026!')
            resp.save()

        # Create per-company system roles and attach them to the users
        call_command('init_roles')

        # Default activity types + follow-up levels. New companies get these
        # from RegisterCompanyView; seed_demo creates the company directly and
        # would otherwise leave the activities/relances screens unusable
        # (empty type dropdown, no levels). Idempotent.
        from apps.records.models import ActivityType
        from apps.ventes.models import FollowupLevel
        for nom, icone, ordre, delai in [
            ('Appel', '📞', 10, 0), ('Email', '✉️', 20, 0),
            ('Réunion', '👥', 30, 0), ('Relance', '📅', 40, 3),
            ('À faire', '✔️', 50, 0),
        ]:
            ActivityType.objects.get_or_create(
                company=company, nom=nom,
                defaults={'icone': icone, 'ordre': ordre,
                          'delai_defaut_jours': delai, 'est_systeme': True})
        for ordre, nom, delai in [
            (1, 'Rappel courtois', 7), (2, 'Relance', 15),
            (3, 'Relance ferme', 30),
        ]:
            FollowupLevel.objects.get_or_create(
                company=company, ordre=ordre,
                defaults={'nom': nom, 'delai_jours': delai})

        # ── Stock ──────────────────────────────────────────────────────
        # STKCAT3 — les trois catégories de démonstration naissent TYPÉES,
        # depuis la MÊME table nom→type que le seeder catalogue (une seule
        # source dans le dépôt) : un jeu de démo non typé donnait un écran
        # Stock où le rail « type d'équipement » ne filtrait rien.
        from apps.stock.management.commands.seed_catalogue import (
            type_equipement_pour,
        )
        cat_panneaux = Categorie.objects.create(
            company=company, nom='Panneaux solaires',
            description='Modules photovoltaïques',
            type_equipement=type_equipement_pour('Panneaux solaires'))
        cat_onduleurs = Categorie.objects.create(
            company=company, nom='Onduleurs',
            description='Onduleurs et micro-onduleurs',
            type_equipement=type_equipement_pour('Onduleurs'))
        cat_access = Categorie.objects.create(
            company=company, nom='Accessoires',
            description='Câblage, fixations, connectique',
            type_equipement=type_equipement_pour('Accessoires'))

        f_sunpro = Fournisseur.objects.create(
            company=company, nom='SunPro Maroc',
            contact_personne='Hassan Benjelloun',
            email='sunpro@example.invalid', telephone='+212600000601',
            adresse='Zone industrielle Ain Sebaâ, Casablanca')
        f_electra = Fournisseur.objects.create(
            company=company, nom='Electra Distribution',
            contact_personne='Nadia El Fassi',
            email='electra@example.invalid', telephone='+212600000602',
            adresse='Quartier industriel, Salé')

        produits_data = [
            # nom, sku, cat, fournisseur, achat, vente, stock, seuil, tva
            ('Panneau mono 450W', 'PAN-450M', cat_panneaux, f_sunpro,
             '1450.00', '1890.00', 120, 20, '20.00'),
            ('Panneau mono 550W', 'PAN-550M', cat_panneaux, f_sunpro,
             '1780.00', '2290.00', 85, 15, '20.00'),
            ('Panneau poly 330W', 'PAN-330P', cat_panneaux, f_sunpro,
             '980.00', '1290.00', 8, 10, '20.00'),          # sous le seuil
            ('Onduleur hybride 5kW', 'OND-5KH', cat_onduleurs, f_electra,
             '8900.00', '11500.00', 25, 5, '20.00'),
            ('Onduleur réseau 10kW', 'OND-10KR', cat_onduleurs, f_electra,
             '14500.00', '18900.00', 12, 3, '20.00'),
            ('Micro-onduleur 800W', 'OND-800M', cat_onduleurs, f_electra,
             '1100.00', '1490.00', 2, 6, '20.00'),           # sous le seuil
            ('Câble solaire 6mm² (100m)', 'CAB-6MM', cat_access, f_electra,
             '850.00', '1190.00', 40, 10, '20.00'),
            ('Kit fixation toiture', 'FIX-KIT', cat_access, f_sunpro,
             '320.00', '450.00', 65, 15, '20.00'),
            # Full-quote equipment (realistic line items for a complete devis)
            ('Batterie 5 kWh', 'BAT-5K', cat_onduleurs, f_electra,
             '11000.00', '14000.00', 20, 3, '20.00'),
            ('Structures acier', 'STR-AC', cat_access, f_sunpro,
             '280.00', '375.00', 300, 30, '20.00'),
            ('Socles', 'SOC-STD', cat_access, f_sunpro,
             '45.00', '67.00', 400, 40, '20.00'),
            ('Accessoires', 'ACC-KIT', cat_access, f_electra,
             '1100.00', '1667.00', 60, 10, '20.00'),
            ('Tableau De Protection AC/DC', 'TAB-ACDC', cat_access, f_electra,
             '1100.00', '1667.00', 40, 5, '20.00'),
            ('Installation', 'INST-STD', cat_access, f_sunpro,
             '2500.00', '4000.00', 999, 0, '20.00'),
            ('Transport', 'TRANS-STD', cat_access, f_sunpro,
             '600.00', '1000.00', 999, 0, '20.00'),
        ]
        produits = {}
        for nom, sku, cat, four, achat, vente, stock, seuil, tva in produits_data:
            p = Produit.objects.create(
                company=company, nom=nom, sku=sku,
                categorie=cat, fournisseur=four,
                prix_achat=Decimal(achat), prix_vente=Decimal(vente),
                quantite_stock=stock, seuil_alerte=seuil, tva=Decimal(tva),
            )
            produits[sku] = p
            MouvementStock.objects.create(
                company=company,
                produit=p,
                type_mouvement=MouvementStock.TypeMouvement.ENTREE,
                quantite=stock, quantite_avant=0, quantite_apres=stock,
                reference='SEED-INIT',
                note='Stock initial (données de démonstration)',
                created_by=admin,
            )

        # ── Clients ────────────────────────────────────────────────────
        clients_data = [
            ('Alaoui', 'Karim', 'k.alaoui@example.invalid', '+212600000611',
             'Hay Riad, Rabat'),
            ('Bennani', 'Salma', 's.bennani@example.invalid', '+212600000612',
             'Maarif, Casablanca'),
            ('Tazi', 'Omar', 'omar.tazi@example.invalid', '+212600000613',
             'Guéliz, Marrakech'),
            ('Chraibi', 'Fatima-Zahra', 'fz.chraibi@example.invalid',
             '+212600000614', 'Centre-ville, Tanger'),
            ('Berrada', 'Youssef', 'y.berrada@example.invalid', '+212600000615',
             'Agdal, Rabat'),
        ]
        clients = []
        for nom, prenom, email, tel, adresse in clients_data:
            clients.append(Client.objects.create(
                company=company, nom=nom, prenom=prenom, email=email,
                telephone=tel, adresse=adresse,
            ))

        # ── Devis (un par statut) ──────────────────────────────────────
        today = timezone.now().date()

        def make_devis(ref, client, statut, lignes, validite_days=30):
            devis = Devis.objects.create(
                company=company, reference=ref, client=client, statut=statut,
                taux_tva=Decimal('20.00'), remise_globale=Decimal('0'),
                date_validite=today + timedelta(days=validite_days),
                created_by=resp,
            )
            for sku, qte in lignes:
                p = produits[sku]
                LigneDevis.objects.create(
                    devis=devis, produit=p, designation=p.nom,
                    quantite=Decimal(qte), prix_unitaire=p.prix_vente,
                    remise=Decimal('0'),
                )
            return devis

        make_devis('DEV-DEMO-0001', clients[0], Devis.Statut.BROUILLON,
                   [('PAN-450M', '12'), ('OND-5KH', '1'), ('FIX-KIT', '3')])
        make_devis('DEV-DEMO-0002', clients[1], Devis.Statut.ENVOYE,
                   [('PAN-550M', '20'), ('OND-10KR', '1'), ('CAB-6MM', '2')])
        # Full, realistic accepted quote — both inverters present so the premium
        # PDF can show Option 1 (réseau, no battery) vs Option 2 (hybrid + batt.).
        devis_accepte = make_devis(
            'DEV-DEMO-0003', clients[2], Devis.Statut.ACCEPTE,
            [('OND-10KR', '1'), ('OND-5KH', '1'), ('PAN-550M', '14'),
             ('BAT-5K', '1'), ('STR-AC', '14'), ('SOC-STD', '30'),
             ('ACC-KIT', '1'), ('TAB-ACDC', '1'), ('INST-STD', '1'),
             ('TRANS-STD', '1')])
        make_devis('DEV-DEMO-0004', clients[3], Devis.Statut.REFUSE,
                   [('PAN-330P', '6'), ('OND-800M', '6')])
        make_devis('DEV-DEMO-0005', clients[4], Devis.Statut.EXPIRE,
                   [('PAN-550M', '10'), ('CAB-6MM', '1')], validite_days=-15)

        # ── Bons de commande ───────────────────────────────────────────
        BonCommande.objects.create(
            company=company, reference='BC-DEMO-0001',
            devis=devis_accepte, client=devis_accepte.client,
            statut=BonCommande.Statut.CONFIRME,
            date_livraison_prevue=today + timedelta(days=10),
        )
        BonCommande.objects.create(
            company=company, reference='BC-DEMO-0002',
            client=clients[1],
            statut=BonCommande.Statut.EN_ATTENTE,
            date_livraison_prevue=today + timedelta(days=21),
        )

        # ── Factures ───────────────────────────────────────────────────
        def make_facture(ref, client, statut, lignes, bc=None, echeance=30,
                         emission=0):
            facture = Facture.objects.create(
                company=company, reference=ref, client=client, statut=statut,
                bon_commande=bc, taux_tva=Decimal('20.00'),
                date_emission=today + timedelta(days=emission),
                date_echeance=today + timedelta(days=echeance),
                created_by=resp,
            )
            for sku, qte in lignes:
                p = produits[sku]
                LigneFacture.objects.create(
                    facture=facture, produit=p, designation=p.nom,
                    quantite=Decimal(qte), prix_unitaire=p.prix_vente,
                    remise=Decimal('0'),
                )
            return facture

        # ACHT1434 — facture autonome du client, HORS de la vente de
        # DEV-DEMO-0003 : rattachée au BC du devis, elle entrait dans la vente
        # comme facture hors échéancier et rognait l'acompte (« prochaine
        # échéance » qui ne découlait pas de l'échéancier du devis).
        make_facture('FAC-DEMO-0001', devis_accepte.client,
                     Facture.Statut.EMISE,
                     [('PAN-450M', '8'), ('OND-5KH', '1'), ('FIX-KIT', '2')])
        # AFAC106 — « payée » par un vrai paiement de son TTC (LE chemin de
        # l'encaissement, bascule comprise) : l'oracle 10 reste muet sur la démo.
        facture_payee = make_facture(
            'FAC-DEMO-0002', clients[0], Facture.Statut.EMISE,
            [('CAB-6MM', '3'), ('FIX-KIT', '5')], echeance=-5, emission=-35)
        from apps.ventes.domain.encaissements import encaisser_sur_facture
        encaisser_sur_facture(facture=facture_payee, user=resp, donnees={
            'montant': facture_payee.montant_du, 'mode': 'virement',
            'date_paiement': today - timedelta(days=10)})

        # ── Leads (native demo, distinct from any future Odoo test import) ──
        from apps.crm.stages import NEW
        leads_data = [
            ('Idrissi', 'Mehdi', 'Idrissi Toitures', '+212600000621', 'Casablanca'),
            ('El Amrani', 'Sara', '', '+212600000622', 'Rabat'),
            ('Bouazza', 'Hamid', 'Ferme Bouazza', '+212600000623', 'Béni Mellal'),
        ]
        for nom, prenom, societe, tel, ville in leads_data:
            Lead.objects.get_or_create(
                company=company, nom=nom, prenom=prenom,
                defaults={
                    'societe': societe or None, 'telephone': tel, 'ville': ville,
                    'stage': NEW, 'source': Lead.Source.OS_NATIVE,
                },
            )

        # QAH12 — la base NEUVE reçoit aussi le compte portail + SAV démo.
        self._seed_portail_et_sav(company)
        # F4 — la base NEUVE reçoit aussi le chantier démo terrain (technicien,
        # GPS, intervention « Pose » du jour) : idempotent.
        self._seed_chantier_terrain(company)
        self._nommer_les_comptes(company)

        self.stdout.write(self.style.SUCCESS(
            '\nDemo data seeded for "TAQINOR Démo".\n'
            'Logins:  demo_admin / Demo@2026!   (administrateur)\n'
            '         demo_resp  / Demo@2026!   (responsable)'
        ))

    # QAH12 — mot de passe EN DUR du compte portail démo (comme demo_admin) :
    # jamais envoyé à l'extérieur (aucun e-mail, on n'appelle pas le service
    # de provisionnement du portail).
    PORTAIL_USERNAME = 'demo_portail'
    PORTAIL_PASSWORD = 'Portail@2026!'

    def _seed_portail_et_sav(self, company):
        """Compte portail client + équipements/tickets SAV démo. Idempotent."""
        import secrets

        from apps.crm.models import Client
        from apps.portail.models import ComptePortailClient
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            PORTAIL_CLIENT_PERMISSIONS,
            ROLE_PORTAIL_CLIENT,
        )
        from apps.sav.models import Equipement, Ticket
        from apps.stock.models import Produit
        from authentication.models import CustomUser

        clients = list(Client.objects.filter(company=company).order_by('id')[:2])
        if not clients:
            return
        client = clients[0]

        # ── Compte portail client (portée portail_client) ──────────────
        ComptePortailClient.objects.get_or_create(
            company=company, client=client,
            defaults={'token_acces': secrets.token_urlsafe(32)})
        if not CustomUser.objects.filter(
                username=self.PORTAIL_USERNAME).exists():
            role, _ = Role.objects.get_or_create(
                company=company, nom=ROLE_PORTAIL_CLIENT,
                defaults={'permissions': list(PORTAIL_CLIENT_PERMISSIONS),
                          'est_systeme': True})
            user = CustomUser(
                username=self.PORTAIL_USERNAME,
                email='demo_portail@taqinor.local',
                **self._identite(self.PORTAIL_USERNAME),
                company=company, role=role,
                portee=CustomUser.PORTEE_PORTAIL_CLIENT,
                portail_client_id=client.id,
                is_staff=False, is_superuser=False)
            user.set_password(self.PORTAIL_PASSWORD)
            user.save()

        # ── SAV : équipements + tickets ────────────────────────────────
        produit = (Produit.objects.filter(company=company, sku='OND-5KH')
                   .first() or Produit.objects.filter(company=company).first())
        if produit is None:
            return
        today = timezone.now().date()
        equipements = []
        for serie in ('DEMO-SN-0001', 'DEMO-SN-0002'):
            eq = Equipement.objects.filter(
                company=company, numero_serie=serie).first()
            if eq is None:
                eq = Equipement.objects.create(
                    company=company, produit=produit, numero_serie=serie,
                    client_vente=client, date_pose=today - timedelta(days=90))
            equipements.append(eq)
        for ref, statut, prio, desc, eq in [
            ('TCK-DEMO-0001', Ticket.Statut.NOUVEAU, Ticket.Priorite.HAUTE,
             "Onduleur : code d'erreur affiché.", equipements[0]),
            ('TCK-DEMO-0002', Ticket.Statut.EN_COURS, Ticket.Priorite.NORMALE,
             'Production inférieure aux prévisions.', equipements[1]),
            ('TCK-DEMO-0003', Ticket.Statut.CLOTURE, Ticket.Priorite.BASSE,
             'Nettoyage des panneaux effectué.', None),
        ]:
            Ticket.objects.get_or_create(
                company=company, reference=ref,
                defaults={'client': client, 'equipement': eq,
                          'statut': statut, 'priorite': prio,
                          'description': desc, 'date_ouverture': today})

    # Revue chantier — comptes techniciens + chantier du devis accepté +
    # intervention « Pose » du jour. Mot de passe EN DUR comme demo_admin
    # (jamais envoyé). Idempotent : get_or_create partout.
    TECH_PASSWORD = 'Demo@2026!'

    def _seed_chantier_terrain(self, company):
        from decimal import Decimal as D

        from apps.installations.models import Installation, Intervention
        from apps.installations.services import create_installation_from_devis
        from apps.roles.models import Role
        from apps.ventes.models import Devis
        from authentication.models import CustomUser

        role = Role.objects.filter(company=company, nom='Technicien').first()
        if role is None:  # base déjà semée avant l'existence du rôle
            call_command('init_roles')
            role = Role.objects.filter(company=company, nom='Technicien').first()

        techs = []
        for username in ('demo_tech', 'demo_tech2'):
            user, was_created = CustomUser.objects.get_or_create(
                username=username,
                defaults={
                    'email': f'{username}@taqinor.local',
                    **self._identite(username),
                    'role_legacy': CustomUser.ROLE_NORMAL,
                    'company': company,
                    'role': role,
                },
            )
            if was_created:
                user.set_password(self.TECH_PASSWORD)
                user.save()
            techs.append(user)
        tech = techs[0]

        devis = Devis.objects.filter(
            company=company, reference='DEV-DEMO-0003').first()
        if devis is None:
            return
        chantier = Installation.objects.filter(
            company=company, devis=devis).first()
        if chantier is None:
            # seed_demo pose statut='accepte' directement : l'événement
            # ``devis_accepted`` n'a pas joué. Le service est idempotent.
            admin = CustomUser.objects.filter(
                username='demo_admin', company=company).first()
            chantier, _ = create_installation_from_devis(
                devis, admin, company)
        if chantier is None:
            return
        champs = []
        if chantier.technicien_responsable_id is None:
            chantier.technicien_responsable = tech
            champs.append('technicien_responsable')
        if not chantier.site_ville:
            chantier.site_ville = 'Casablanca'
            champs.append('site_ville')
        if not chantier.site_adresse:
            chantier.site_adresse = '12 Boulevard Zerktouni, Casablanca'
            champs.append('site_adresse')
        if chantier.gps_lat is None and chantier.gps_lng is None:
            chantier.gps_lat = D('33.573100')
            chantier.gps_lng = D('-7.589800')
            champs.extend(['gps_lat', 'gps_lng'])
        if chantier.date_pose_prevue is None:
            # Pose prévue à J+7 : « Prêt à poser » peut être vrai une fois le
            # matériel couvert (la date de pose non fixée est une raison de blocage).
            chantier.date_pose_prevue = timezone.now().date() + timedelta(days=7)
            champs.append('date_pose_prevue')
        if champs:
            chantier.save(update_fields=champs)

        pose = Intervention.objects.filter(
            company=company, installation=chantier,
            type_intervention='pose').first()
        if pose is None:
            pose = Intervention.objects.create(
                company=company, installation=chantier,
                type_intervention='pose', technicien=tech,
                date_prevue=timezone.now().date())
            pose.equipe.add(tech)
        self.stdout.write(
            'Chantier démo : %s — technicien %s, intervention Pose #%s'
            % (chantier.pk, tech.username, pose.pk))
