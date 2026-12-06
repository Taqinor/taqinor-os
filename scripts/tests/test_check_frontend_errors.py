"""EZ16 — test du test : la garde anti-jargon rougit-elle vraiment ?

Une garde qui ne rougit jamais ne garde rien. On plante les deux motifs
interdits dans une arborescence temporaire et on vérifie que le scanner les
voit ; puis on vérifie qu'un commentaire qui les CITE ne déclenche rien (les
commentaires racontent le bug corrigé — ce n'est pas une régression).
"""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import mock

import scripts.check_frontend_errors as guard


class CheckFrontendErrorsTests(unittest.TestCase):
    def _scan(self, files):
        """Écrit `files` (nom → contenu) sous un faux `frontend/src/pages` et
        lance le scanner dessus."""
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            pages = root / "frontend" / "src" / "pages"
            pages.mkdir(parents=True)
            for name, content in files.items():
                (pages / name).write_text(content, encoding="utf-8")
            with mock.patch.object(guard, "ROOT", root), \
                 mock.patch.object(guard, "SCANNED_DIRS", [pages]):
                return guard.scan()

    def test_json_stringify_dune_erreur_est_refuse(self):
        offenders = self._scan({
            "Bad.jsx": "const msg = err?.detail ?? JSON.stringify(err)\n",
        })
        self.assertEqual(len(offenders), 1, offenders)
        self.assertIn("Bad.jsx:1", offenders[0])
        self.assertIn("JSON brut", offenders[0])

    def test_toast_error_nu_est_refuse(self):
        offenders = self._scan({"Bad.jsx": "toast.error(err)\n"})
        self.assertEqual(len(offenders), 1, offenders)
        self.assertIn("toast.error(err) nu", offenders[0])

    def test_un_commentaire_qui_cite_le_motif_ne_declenche_rien(self):
        offenders = self._scan({
            "Ok.jsx": (
                "// EZ16 - le repli faisait JSON.stringify(err) : purge.\n"
                "/* ancien code : toast.error(err) */\n"
                "toast.error(frenchError(err, 'Message francais.'))\n"
            ),
        })
        self.assertEqual(offenders, [])

    def test_un_fichier_de_test_a_le_droit_de_fabriquer_un_payload(self):
        offenders = self._scan({
            "Bad.test.jsx": "expect(JSON.stringify(err)).toBe('{}')\n",
        })
        self.assertEqual(offenders, [])

    def test_serialiser_pour_un_log_reste_permis(self):
        # Seul l'AFFICHAGE utilisateur est vise : `payload` n'est pas une erreur.
        offenders = self._scan({"Ok.jsx": "console.debug(JSON.stringify(payload))\n"})
        self.assertEqual(offenders, [])

    def test_le_repo_reel_est_propre(self):
        self.assertEqual(guard.scan(), [])

    def test_allowlist_vide(self):
        # EZ16 a purge le dernier site : toute entree future doit etre justifiee.
        self.assertEqual(guard.ALLOWLIST, set())


CATCH_COMMENTE = """
export async function envoyer() {
  try { await api.post('/x/') } catch { /* silencieux */ }
}
"""
CATCH_VIDE = """
function f() {
  try { g() } catch (e) {}
}
"""
CATCH_AFFICHE = """
function f() {
  try { g() } catch (e) { toast.error(frenchError(e, 'Erreur.')) }
}
"""
CATCH_ACCOLADE_EN_COMMENTAIRE = """
function g() {
  try { h() } catch (e) {
    // le 400 porte {statut: [raisons]}
    toast.error(frenchError(e, 'Erreur.'))
  }
}
// l'echec etait avale (`catch {}`) : corrige
"""


class CatchVideTests(unittest.TestCase):
    """AFAC95 - regle 3 : catch vide ou reduit a un commentaire."""

    def _trouves(self, files):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            pages = root / "frontend" / "src" / "pages"
            pages.mkdir(parents=True)
            for name, content in files.items():
                (pages / name).write_text(content, encoding="utf-8")
            with mock.patch.object(guard, "ROOT", root), \
                 mock.patch.object(guard, "SCANNED_DIRS", [pages]):
                return guard.scan_catch_vide()

    def test_catch_commentaire_seul_signale(self):
        trouves = self._trouves({"A.jsx": CATCH_COMMENTE, "B.jsx": CATCH_VIDE})
        self.assertEqual(trouves, {
            "frontend/src/pages/A.jsx::envoyer": 1,
            "frontend/src/pages/B.jsx::f": 1})
        erreurs = guard.verifier_catch_vide(trouves, {})
        self.assertEqual(len(erreurs), 2)
        self.assertIn("catch vide", erreurs[0])

    def test_accolade_ou_citation_dans_un_commentaire_ne_fait_pas_un_catch_vide(self):
        # ENF15 - faux positifs : `}` dans un commentaire de ligne, `catch {}`
        # cite dans un commentaire.
        self.assertEqual(self._trouves({"A.jsx": CATCH_ACCOLADE_EN_COMMENTAIRE}), {})

    def test_catch_qui_affiche_accepte(self):
        self.assertEqual(self._trouves({"A.jsx": CATCH_AFFICHE}), {})

    def test_cle_morte_echoue(self):
        base = {"frontend/src/pages/A.jsx::envoyer": 1}
        self.assertEqual(guard.verifier_catch_vide(base, base), [])
        erreurs = guard.verifier_catch_vide({}, base)
        self.assertEqual(len(erreurs), 1)
        self.assertIn("MORTE", erreurs[0])

    def test_depot_reel_vert(self):
        self.assertEqual(guard.verifier_catch_vide(
            guard.scan_catch_vide(), guard.charger_catch_vide()), [])


class NumeroDerreurAfficheTests(unittest.TestCase):
    """Lot 22 - sous features/calepinage, un numero d'erreur ne se glisse pas dans une phrase affichee."""

    def _scan(self, chemin, contenu):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            features = root / "frontend" / "src" / "features"
            dossier = features / chemin
            dossier.mkdir(parents=True)
            (dossier / "A.jsx").write_text(contenu, encoding="utf-8")
            with mock.patch.object(guard, "ROOT", root), \
                 mock.patch.object(guard, "SCANNED_DIRS", [features]):
                return guard.scan()

    def test_cas_rouge_numero_dans_une_phrase(self):
        for ligne in (
            "return `Le serveur a renvoye une erreur (${status}). Reessayez.`\n",
            "setStatus(`Calepinage introuvable (erreur ${code ?? '?'}).`)\n",
            "? `Le serveur a repondu par une erreur (code ${e.response.status}).`\n",
        ):
            offenders = self._scan("calepinage", ligne)
            self.assertEqual(len(offenders), 1, (ligne, offenders))
            self.assertIn("numero d'erreur", offenders[0])
            self.assertIn("A.jsx:1", offenders[0])

    def test_cas_vert_phrase_sans_numero_et_identifiants_de_test(self):
        ok = (
            "return 'Le serveur ne repond pas pour le moment : reessayez.'\n"
            "<li data-testid={`calx249-code-${motif.code}`} key={`${b?.code}-${i}`}>\n"
            "// ancien : `Calepinage introuvable (erreur ${code})`\n"
        )
        self.assertEqual(self._scan("calepinage", ok), [])

    def test_la_regle_ne_vise_que_calepinage(self):
        self.assertEqual(self._scan("autre", "x(`erreur ${status}`)\n"), [])

    def test_un_fichier_de_test_calepinage_est_libre(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            features = root / "frontend" / "src" / "features"
            (features / "calepinage").mkdir(parents=True)
            (features / "calepinage" / "A.test.jsx").write_text("x(`erreur ${status}`)\n", encoding="utf-8")
            with mock.patch.object(guard, "ROOT", root), \
                 mock.patch.object(guard, "SCANNED_DIRS", [features]):
                self.assertEqual(guard.scan(), [])


if __name__ == "__main__":
    unittest.main()
