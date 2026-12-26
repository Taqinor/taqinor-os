"""Tests de scripts/check_ancres_aide.py (PEM8), sur un dépôt factice.

    python -m unittest scripts.tests.test_check_ancres_aide -v
"""
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import check_ancres_aide as garde  # noqa: E402 — après sys.path

# Les trois formes du dépôt : en direct, par fonction, avec ``**_COMMUN``.
GESTES = """
_COMMUN = {'chemin': '/crm'}

def _geste(cle, ordre=1, **champs):
    return GestePriseEnMain(
        cle=cle, ancre=f'geste-{cle.replace("_", "-")}', **champs)

GESTES = declarer(
    GestePriseEnMain(cle='un', ancre='geste-un', lire=f, **_COMMUN),
    _geste('noter_appel', chemin='/crm/:id', lire=f),
)
"""
CONFIG = "routes: [{ path: '/crm' }, { path: '/crm/:id' }]\n"
ECRAN = """const ancre = (cle) => (porte ? `geste-${cle}` : undefined)
export const E = () => (
  <><b data-aide="geste-un" /><b data-aide={ancre('noter-appel')} /></>)
"""


class AncresAideTests(unittest.TestCase):
    def depot(self, gestes=GESTES, ecran=ECRAN, **autres):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)
        racine = Path(dossier.name)
        fichiers = {
            'backend/django_core/apps/crm/prise_en_main.py': gestes,
            'frontend/src/features/crm/module.config.jsx': CONFIG,
            'frontend/src/features/crm/Ecran.jsx': ecran,
            **{f'frontend/src/{nom}.jsx': t for nom, t in autres.items()}}
        for chemin, contenu in fichiers.items():
            (racine / chemin).parent.mkdir(parents=True, exist_ok=True)
            (racine / chemin).write_text(contenu, encoding='utf-8')
        return garde.verifier(racine)

    def un_seul_defaut(self, resultat, *attendus):
        nombre, erreurs = resultat
        self.assertEqual((nombre, len(erreurs)), (2, 1), erreurs)
        for texte in attendus:
            self.assertIn(texte, erreurs[0])

    def test_depot_sain(self):
        self.assertEqual(self.depot(), (2, []))

    def test_ancre_absente(self):
        # Le SECOND geste : lire le premier seulement ne suffit pas. Un
        # data-aide en commentaire ou dans un test ne compte pas.
        ecran = '<b data-aide="geste-un" />\n' \
            '// <b data-aide="geste-noter-appel" />\n'
        self.un_seul_defaut(
            self.depot(ecran=ecran, **{
                'E.test': '<b data-aide="geste-noter-appel" />'}),
            'ancre absente « geste-noter-appel »', 'apps/crm/prise_en_main.py')

    def test_ancre_orpheline(self):
        self.un_seul_defaut(
            self.depot(Autre="<b data-aide={x ? 'geste-zzz' : undefined} />"),
            'jamais déclarée « geste-zzz »', 'prise_en_main.py', 'Autre.jsx')

    def test_chemin_inconnu(self):
        self.un_seul_defaut(
            self.depot(GESTES.replace("'/crm/:id'", "'/nulle-part'")),
            'chemin inconnu « /nulle-part »', 'noter_appel')

    def test_declaration_illisible_ou_absente_jamais_verte(self):
        nombre, erreurs = self.depot('GESTES = autre()\n', ecran='')
        self.assertEqual(nombre, 0)
        self.assertIn('illisible', erreurs[0])
        self.assertIn('Aucun geste lu', erreurs[-1])


if __name__ == '__main__':
    unittest.main()
