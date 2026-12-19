"""Rejeu N1 — portée de l'onglet Contrats par rôle (technicien / Directeur).

Nouveau fichier car : ``test_contrats_api.py`` est un fichier mur (plus de
2000 lignes, budget de croissance nul) ; ce test y ajoutait 26 lignes nettes.
"""
import json

from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, DOSSIER, api
from apps.documents.tests.test_contrats_dossier import Vente
from apps.roles.models import Role

User = get_user_model()


class PorteeContratsParRoleTests(TestCase):
    def setUp(self):
        self.v = Vente(self)

    def test_technicien_affecte_ni_montant_ni_geste_le_directeur_tout(self):
        """Rejeu N1 — le technicien affecté (vrai rôle du registre) lit
        l'onglet Contrats de son chantier : aucun montant de vente servi
        (prix, réglé, reste, avertissements chiffrés) et aucun geste
        d'écriture — il n'écrit pas ce chantier (hors portée d'écriture de
        la fiche) ; la route d'émission le refuse. Le Directeur voit tout."""
        from apps.installations.models import Intervention
        from apps.roles.permissions_registre import (
            DIRECTEUR_PERMISSIONS, TECHNICIEN_PERMISSIONS)
        self.v.payer('10000')

        def compte(nom, permissions):
            role = Role.objects.create(company=self.v.company, nom=nom,
                                       permissions=list(permissions))
            return User.objects.create_user(
                username=f'ctr-{nom}-{self.v.company.pk}', password='x',
                company=self.v.company, role=role)
        technicien = compte('Technicien', TECHNICIEN_PERMISSIONS)
        directeur = compte('Directeur', DIRECTEUR_PERMISSIONS)
        Intervention.objects.create(
            company=self.v.company, installation=self.v.chantier,
            type_intervention='pose', created_by=self.v.user,
            technicien=technicien)
        montants = ('prix_ttc', 'regle_ttc', 'reste_ttc')
        gestes = ('peut_modifier', 'peut_emettre', 'peut_signer',
                  'peut_rouvrir', 'peut_envoyer')
        r = api(technicien).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        for cle in montants:
            self.assertIsNone(r.data[cle], cle)
        self.assertFalse(any(a[g] for a in r.data['actes'] for g in gestes))
        self.assertFalse(any(a['avertissements'] for a in r.data['actes']))
        self.assertNotIn('DH', json.dumps(r.data, ensure_ascii=False))
        brouillon = next(a for a in r.data['actes']
                         if a['statut'] == T.BROUILLON)
        self.assertEqual(api(technicien).post(
            ACTE.format(brouillon['id']) + 'emettre/').status_code, 403)
        r = api(directeur).get(DOSSIER.format(self.v.chantier.pk))
        self.assertEqual(r.status_code, 200)
        self.assertTrue(all(r.data[cle] for cle in montants))
        self.assertTrue(any(a['peut_modifier'] for a in r.data['actes']))
