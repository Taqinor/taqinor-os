"""PEM1 — les trois échantillons de la prise en main, et leurs clés.

Écrans et API lisent ces fichiers ; une clé qui disparaît casse les deux.
"""
import json
import re
from pathlib import Path

from django.test import SimpleTestCase

DOSSIER = Path(__file__).resolve().parent.parent / 'contract_samples'
CLES_ACCORD = {
    'accorde', 'profil', 'referent', 'mot', 'mots', 'relances', 'plus_tard_le',
    'attente', 'a_venir', 'reponse_referent', 'pret', 'geste_suivant',
    'paliers'}
CLES_EMPLOYE = CLES_ACCORD | {
    'employe', 'situation', 'a_aider', 'blocage', 'dernier_fait',
    'validation_possible', 'validation_raison', 'relances',
    'peut_ecrire'}
CLES_PALIER = {'cle', 'titre', 'faits', 'total', 'termine_le', 'gestes'}
CLES_FIXES = {
    'cle', 'titre', 'pourquoi', 'se_coche_quand', 'module', 'chemin', 'ancre'}
CLES_GESTE = CLES_FIXES | {'etat', 'fait_le', 'preuve'}
CLES_REGISTRE = CLES_FIXES | {
    'version', 'role', 'palier', 'ordre', 'droit', 'preuve', 'en_service',
    'masque', 'essentiel'}
ETATS = {'a_faire', 'fait', 'sait_deja', 'nouveau'}


def echantillon(nom):
    chemin = DOSSIER / f'prise_en_main_{nom}.json'
    return json.loads(chemin.read_text(encoding='utf-8'))


class ContratTests(SimpleTestCase):
    def setUp(self):
        moi = echantillon('moi')
        self.moi = [v for k, v in moi.items() if k.startswith('exemple')]
        self.suivi = echantillon('suivi')['exemple']
        self.registre = echantillon('registre')['exemple']
        self.paliers = [
            p for bloc in self.moi + self.suivi['employes']
            for p in bloc['paliers']]

    def test_cles_requises(self):
        for bloc in self.moi:
            self.assertEqual(set(bloc), CLES_ACCORD)
        self.assertEqual(
            set(self.suivi), {'en_cours', 'a_aider', 'a_valider', 'employes'})
        for bloc in self.suivi['employes']:
            self.assertEqual(set(bloc), CLES_EMPLOYE)
        self.assertTrue(self.paliers)
        for palier in self.paliers:
            self.assertEqual(set(palier), CLES_PALIER)
            for geste in palier['gestes']:
                self.assertEqual(set(geste), CLES_GESTE, geste['cle'])
        self.assertEqual(set(self.registre), {
            'total', 'en_service', 'proposer_nouveaux_comptes', 'gestes'})
        for geste in self.registre['gestes']:
            self.assertEqual(set(geste), CLES_REGISTRE, geste['cle'])

    def test_compte_sans_les_gestes_deja_sus(self):
        premier = self.moi[0]['paliers'][0]
        self.assertEqual((premier['faits'], premier['total']), (2, 3))
        self.assertEqual(len(premier['gestes']), 4)
        for palier in self.paliers:
            etats = [g['etat'] for g in palier['gestes']]
            self.assertLessEqual(set(etats), ETATS)
            self.assertEqual(palier['faits'], etats.count('fait'))
            self.assertEqual(
                palier['total'], len(etats) - etats.count('sait_deja'))
            for geste in palier['gestes']:
                fait = geste['etat'] == 'fait'
                self.assertEqual(bool(geste['fait_le']), fait, geste['cle'])
                if fait:
                    self.assertTrue(geste['preuve'], geste['cle'])

    def test_les_24_gestes_du_registre_nourrissent_les_ecrans(self):
        gestes = {g['cle']: g for g in self.registre['gestes']}
        self.assertEqual(len(gestes), 24)
        self.assertEqual(self.registre['total'], 24)
        for palier in self.paliers:
            self.assertLessEqual(len(palier['gestes']), 6)
            for geste in palier['gestes']:
                source = gestes[geste['cle']]
                self.assertEqual(source['palier'], palier['cle'])
                for cle in CLES_FIXES:
                    self.assertEqual(geste[cle], source[cle])

    def test_aucun_mot_interdit_a_l_ecran(self):
        interdit = re.compile(
            r'\b(onboarding|check-?list|tutoriel|tour)\b', re.IGNORECASE)
        for geste in self.registre['gestes']:
            for cle in ('titre', 'pourquoi', 'se_coche_quand', 'module'):
                self.assertNotRegex(geste[cle], interdit)
