"""ADCG1+ — la séquence de deploy (`scripts/auto-deploy.sh`) et son déclencheur
manuel (`scripts/deploy-prod.ps1`) rejoués au BANC : faux `git` / `docker` /
`flock` / `systemctl` / `curl` qui journalisent chaque appel dans `calls.log`,
arborescence /opt remplacée par un dossier temporaire. Aucun serveur, aucun
docker réel. Patron : `docs/audits/sondes/ADCG/C-ADCG-002.py`.

Run : python -m unittest scripts.tests.test_auto_deploy -v
"""
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AUTO = ROOT / "scripts" / "auto-deploy.sh"
PS1 = ROOT / "scripts" / "deploy-prod.ps1"
A, B, C = "a" * 40, "b" * 40, "c" * 40

# Faux exécutable commun : journalise « <nom> <args> », simule quelques sorties,
# et sort en 1 quand l'appel correspond au motif FAIL (regex étendue).
SHIM = r'''#!/usr/bin/env bash
n=$(basename "$0"); a="$n $*"; echo "$a" >> "$BANC/calls.log"
case "$a" in *" up -d"*) echo "env DEPLOYED_SHA=${DEPLOYED_SHA-}" >> "$BANC/calls.log";; esac
case "$a" in
 "git rev-parse origin/main") cat "$BANC/origin";;
 "git rev-parse HEAD") cat "$BANC/HEAD";;
 "git rev-parse --short "*) echo "${3:0:9}";;
 "git diff --name-only"*) cat "$BANC/changes";;
 "git reset --hard "*) t=$3; [ "$t" = origin/main ] && t=$(cat "$BANC/origin"); echo "$t" > "$BANC/HEAD";;
 "git show origin/main:scripts/auto-deploy.sh") cat "$BANC/auto_origin.sh";;
 "git worktree add --detach "*) mkdir -p "$4";;
 *"python -c"*health*) echo "${HEALTH-ok}";;
 *showmigrations*) printf '%b' "${SHOWMIG-}";;
 "curl "*"-w "*) printf '%s' "${HTTP_CODE-200}";;
 "curl "*) if [ -n "${HEALTH_BODY+x}" ]; then printf '%s' "$HEALTH_BODY"; else
   printf '{"status": "ready", "dernier_demarrage": {"ts": 1.5, "sha": "%s"}}' "$(cat "$BANC/origin")"; fi;;
 *pending_restart*) echo "${PENDING_RESTART-0}";;
 "systemctl is-active "*) echo "${ACTIF-inactive}";;
 "systemctl show "*) echo "${RESULTAT-success}";;
 *" ps -q "*) s="${a##* }"; g=0  # identifiant de conteneur : change à chaque `up -d` pour les services de RECREES
   case " ${RECREES-} " in *" $s "*) g=$(grep -c " up -d" "$BANC/calls.log");; esac
   [ -n "${SANS_ID-}" ] || echo "id-$s-$g";;  # SANS_ID : `ps -q` ne rend rien (illisible)
esac
if [ -n "${FAIL:-}" ] && echo "$a" | grep -qE "$FAIL"; then exit 1; fi
exit 0
'''
SHIMS = ("git", "docker", "flock", "systemctl", "curl")


def _px(chemin):
    """Chemin vu par bash (Git Bash sous Windows : /c/...)."""
    p = str(chemin).replace("\\", "/")
    return "/" + p[0].lower() + p[2:] if re.match(r"^[A-Za-z]:", p) else p


def _bash():
    git_bash = r"C:\Program Files\Git\bin\bash.exe"
    return git_bash if os.path.exists(git_bash) else shutil.which("bash")


def _remote():
    """Le script distant de deploy-prod.ps1 (here-string `$remote`)."""
    texte = PS1.read_text(encoding="utf-8")
    corps = re.search(r"\$remote = @'\r?\n(.*?)\r?\n'@", texte, re.S).group(1)
    return "ZERO_DOWNTIME=0\n" + corps


class Banc:
    """Racine système factice : bin/ (faux exécutables), repo/, state/."""

    def __init__(self, dossier, changes="", last=A, origin=B):
        self.d = Path(dossier)
        for sous in ("bin", "repo/backend/db", "state"):
            (self.d / sous).mkdir(parents=True, exist_ok=True)
        for nom in SHIMS:
            shim = self.d / "bin" / nom
            shim.write_bytes(SHIM.encode())
            shim.chmod(0o755)
        (self.d / "repo/backend/db/provision_sql_agent_ro.sh").write_bytes(
            b'echo PROVISION >> "$BANC/calls.log"\n')
        (self.d / "repo/.env").write_text("DB_NAME=x\n")  # relié dans l'arbre (ADCG109)
        (self.d / "HEAD").write_text(last or A)
        (self.d / "origin").write_text(origin)
        (self.d / "changes").write_text(changes)
        (self.d / "auto_origin.sh").write_bytes(AUTO.read_bytes())
        if last:
            self.ecrire("last_deployed_commit", last)

    def ecrire(self, nom, valeur):
        (self.d / "state" / nom).write_text(valeur)

    def lire(self, nom):
        f = self.d / "state" / nom
        return f.read_text(encoding="utf-8").strip() if f.exists() else None

    def jouer(self, texte=None, **env):
        texte = AUTO.read_text(encoding="utf-8") if texte is None else texte
        texte = (texte.replace("/opt/taqinor-os", _px(self.d / "repo"))
                 .replace("/opt/autodeploy", _px(self.d / "state")))
        script = self.d / "s.sh"
        script.write_bytes(texte.replace("\r\n", "\n").encode())
        r = subprocess.run(
            [_bash(), "-c", 'export PATH="$1:$PATH"; bash "$2"', "_",
             _px(self.d / "bin"), _px(script)],
            env={**os.environ, "BANC": _px(self.d), "PAUSE_SANTE": "0", **env}, capture_output=True,
            text=True, encoding="utf-8", errors="replace", timeout=180)
        return r.returncode, r.stdout + r.stderr

    @property
    def appels(self):
        f = self.d / "calls.log"
        return f.read_text(encoding="utf-8").splitlines() if f.exists() else []

    @property
    def journal(self):
        return self.lire("deploy.log") or ""

    def index(self, motif):
        return next((i for i, a in enumerate(self.appels) if re.search(motif, a)), None)

    def compte(self, motif):
        return sum(1 for a in self.appels if re.search(motif, a))


LOT_ECRAN_API = "frontend/src/pages/ventes/Liste.jsx\nbackend/django_core/apps/ventes/views.py\n"


@unittest.skipUnless(_bash(), "bash introuvable")
class AutoDeployTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)

    def banc(self, sous="", **kw):
        return Banc(Path(self._tmp.name) / sous, **kw)

    def test_manuel_connexion_coupee_suit_la_sequence_au_lieu_d_un_faux_echec(self):
        """Faux « ECHEC » de 12/2026 : la connexion SSH tombe pendant l'attente muette,
        ssh sort en 255 et le poste annonçait un échec alors que la séquence continuait."""
        ps1 = PS1.read_text(encoding="utf-8")
        self.assertIn("ServerAliveInterval=30", ps1)
        self.assertRegex(ps1, r"while \(\$deployExitCode -eq 255")
        self.assertLess(ps1.index("$deployExitCode -eq 255"), ps1.index("ECHEC SANS retour"))
        suivi = "set -- suivi\n" + _remote()
        banc = self.banc(changes=LOT_ECRAN_API)
        # Sans passage normal avant : rien à suivre, jamais un « OK » de l'ancien deploy.
        rc, sortie = banc.jouer(suivi)
        self.assertEqual(rc, 3, sortie)
        # Passage normal (pose le repère du journal), puis la séquence écrit sa ligne.
        banc.ecrire("deploy.log", "ancienne ligne\n")
        rc, sortie = banc.jouer(_remote())
        self.assertEqual(rc, 0, sortie)
        banc.ecrire("deploy.log", "ancienne ligne\nDEPLOY bbbbbbbbb OK\n")
        (banc.d / "calls.log").unlink()
        rc, sortie = banc.jouer(suivi)
        self.assertEqual(rc, 0, sortie)
        self.assertIn("DEPLOY bbbbbbbbb OK", sortie)
        self.assertNotIn("ancienne ligne", sortie)
        # Le suivi ne relance RIEN : ni fetch, ni start.
        self.assertEqual({a.split(" ")[1] for a in banc.appels}, {"is-active", "show"}, banc.appels)
        # Séquence finie en échec : le suivi rend un code non nul (le poste lit alors le journal).
        rc, _ = banc.jouer(suivi, RESULTAT="exit-code")
        self.assertEqual(rc, 1)

    def test_manuel_declenche_la_sequence_unique(self):
        banc = self.banc(changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer(_remote())
        self.assertEqual(rc, 0, sortie)
        commandes = {a.split(" ")[0] + " " + a.split(" ")[1] for a in banc.appels}
        self.assertEqual(commandes, {"git fetch", "git show", "systemctl start"}, banc.appels)
        self.assertIn("systemctl start taqinor-autodeploy.service", banc.appels)
        self.assertNotIn("docker compose", _remote())
        self.assertNotIn("manage.py", _remote())
        self.assertEqual((banc.d / "state" / "auto-deploy.sh").read_bytes(), AUTO.read_bytes())
        # Le code de sortie de la séquence est rendu tel quel.
        (banc.d / "calls.log").unlink()
        rc, _ = banc.jouer(_remote(), FAIL="^systemctl start")
        self.assertNotEqual(rc, 0)
        # La séquence unique : écran + API -> build frontend, restart backend, six étapes.
        (banc.d / "calls.log").unlink()
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIsNotNone(banc.index(r"prod\.yml build frontend$"))
        self.assertIsNotNone(banc.index(r" restart django_core "))
        for motif in ("PROVISION", "seed_catalogue", "pg_isready", "showmigrations",
                      r"ps -a --format", "builder prune"):
            self.assertIsNotNone(banc.index(motif), motif)
        self.assertEqual(banc.lire("last_deployed_commit"), B)
        self.assertIn("— OK", banc.journal)

    def test_migrate_avant_tout_redemarrage(self):
        """ADCG2 — migrate (image neuve) précède `up -d` et `restart django_core`."""
        lot = ("backend/django_core/apps/crm/models.py\n"
               "backend/django_core/apps/crm/migrations/0999_x.py\n")
        banc = self.banc(changes=lot)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        i_migrate = banc.index(r"run --rm --no-deps django_core python manage\.py migrate --noinput")
        self.assertIsNotNone(i_migrate, banc.appels)
        self.assertLess(i_migrate, banc.index(r"prod\.yml up -d"))
        self.assertLess(i_migrate, banc.index(r" restart django_core "))
        self.assertGreater(banc.index("init_roles"), banc.index(r"prod\.yml up -d"))
        # Cycle 2 : migrate en échec -> rien n'est redémarré ni recréé.
        (banc.d / "calls.log").unlink()
        banc.ecrire("last_deployed_commit", A)
        rc, _ = banc.jouer(FAIL="manage.py migrate --noinput")
        self.assertNotEqual(rc, 0)
        # Avant le retour arrière vers A (ADCG5), rien n'est recréé ni redémarré.
        avant = banc.appels[:banc.index(f"^git reset --hard {A}$")]
        self.assertFalse([a for a in avant if re.search(r"prod\.yml up -d| restart ", a)], avant)
        self.assertIn("ECHEC", banc.journal)

    def test_code_neuf_visible_seulement_apres_migrate(self):
        """ADCG109 — build et migrate sur un arbre séparé au commit neuf ;
        /opt/taqinor-os (monté dans les conteneurs) n'avance qu'avant `up -d`."""
        lot = "backend/django_core/apps/crm/models.py\nbackend/django_core/requirements.txt\n"
        banc = self.banc("vert", changes=lot)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        arbre = re.escape(_px(banc.d / "state" / "arbre"))
        neuf = rf"^docker compose -f {arbre}/docker-compose\.yml -f {arbre}/docker-compose\.prod\.yml "
        ordre = [banc.index(rf"^git worktree add --detach {arbre} {B}$"),
                 banc.index(neuf + r"build django_core$"),
                 banc.index(neuf + r"run --rm --no-deps django_core python manage\.py migrate --noinput$"),
                 banc.index(f"^git reset --hard {B}$"),
                 banc.index(r"^docker compose -f docker-compose\.yml -f docker-compose\.prod\.yml "
                            r"up -d --remove-orphans$")]
        self.assertNotIn(None, ordre, banc.appels)
        self.assertEqual(ordre, sorted(ordre), banc.appels)
        retraits = [i for i, a in enumerate(banc.appels) if re.search(rf"^git worktree remove --force {arbre}$", a)]
        self.assertGreater(retraits[-1], ordre[-1])
        self.assertFalse((banc.d / "state" / "arbre").exists())
        banc = self.banc("migrate_ko", changes=lot)
        rc, _ = banc.jouer(FAIL="manage.py migrate --noinput")
        self.assertNotEqual(rc, 0)
        self.assertIsNone(banc.index(f"^git reset --hard {B}$"), banc.appels)
        self.assertIn("ECHEC", banc.journal)

    def test_ranger_totaux_apres_migrate_et_restart(self):
        """D-27/11-7 — chaque deploy range les totaux affichés des devis, une fois,
        APRÈS migrate et APRÈS le restart (le code déployé), en best-effort."""
        ranger = r"exec -T django_core python manage\.py ranger_totaux_affiches$"
        banc = self.banc("vert", changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        ordre = [banc.index(r"run --rm --no-deps django_core python manage\.py migrate --noinput"),
                 banc.index(r" restart django_core "),
                 banc.index(ranger)]
        self.assertNotIn(None, ordre, banc.appels)
        self.assertEqual(ordre, sorted(ordre), banc.appels)
        self.assertEqual(banc.compte(r"ranger_totaux_affiches"), 1, banc.appels)
        # Image django reconstruite (pas de restart) : toujours après `up -d`.
        banc = self.banc("image", changes="backend/django_core/requirements.txt\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertGreater(banc.index(ranger), banc.index(r"prod\.yml up -d"), banc.appels)
        # Deploy docs/markdown uniquement : rien n'est rangé.
        banc = self.banc("docs", changes="docs/notes.md\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        self.assertIsNone(banc.index("ranger_totaux_affiches"), banc.appels)
        # Une étape antérieure en échec : rien n'est rangé.
        banc = self.banc("migrate_ko", changes=LOT_ECRAN_API)
        rc, _ = banc.jouer(FAIL="manage.py migrate --noinput")
        self.assertNotEqual(rc, 0)
        self.assertIsNone(banc.index("ranger_totaux_affiches"), banc.appels)
        # La commande échoue : le deploy reste OK, avec l'avertissement.
        banc = self.banc("ranger_ko", changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer(FAIL="ranger_totaux_affiches")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIn("AVERTISSEMENT: ranger_totaux_affiches en échec", banc.journal)
        self.assertIn("— OK", banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)

    def test_echec_meme_commit_pas_rejoue(self):
        """ADCG3 — deux cycles sur un commit en échec = un seul migrate."""
        banc = self.banc(changes="backend/django_core/apps/crm/views.py\n")
        for _ in range(2):
            rc, _ = banc.jouer(FAIL="manage.py migrate")
        self.assertEqual(banc.compte("manage.py migrate --noinput"), 1, banc.appels)
        self.assertEqual(banc.lire("commit_en_echec"), B)
        self.assertEqual(banc.journal.count("ECHEC"), 1, banc.journal)
        # Le chemin manuel efface l'état : B est retenté.
        banc.jouer(_remote())
        self.assertIsNone(banc.lire("commit_en_echec"))
        banc.jouer(FAIL="manage.py migrate")
        self.assertEqual(banc.compte("manage.py migrate --noinput"), 2)
        # Un nouveau commit C est tenté ; un succès efface l'état.
        (banc.d / "origin").write_text(C)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        self.assertEqual(banc.compte("manage.py migrate --noinput"), 3)
        self.assertIsNone(banc.lire("commit_en_echec"))
        self.assertEqual(banc.lire("last_deployed_commit"), C)

    def test_sante_vide_ou_http_non_200_est_un_echec(self):
        """ADCG4 — sonde vide, showmigrations en échec, health/ready ≠ 200 : ECHEC."""
        lot = "backend/django_core/apps/crm/views.py\n"
        cas = {"sonde vide": {"HEALTH": ""}, "showmigrations": {"FAIL": "showmigrations"},
               "http 502": {"HTTP_CODE": "502"}}
        for nom, env in cas.items():
            with self.subTest(nom):
                banc = self.banc(nom.replace(" ", "_"), changes=lot)
                rc, _ = banc.jouer(**env)
                self.assertNotEqual(rc, 0, banc.journal)
                self.assertIn("ECHEC", banc.journal)
                self.assertEqual(banc.lire("last_deployed_commit"), A)
        self.assertEqual(banc.compte(r"^curl .*--resolve api\.taqinor\.ma:443:127\.0\.0\.1 "
                                     r"https://api\.taqinor\.ma/api/django/core/health/ready/"), 5)
        banc = self.banc("vert", changes=lot)
        rc, sortie = banc.jouer(HEALTH="degraded")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)

    def test_echec_revient_au_dernier_commit_sain(self):
        """ADCG5 — migrate ou santé en échec : retour effectif à last_deployed_commit."""
        lot = "backend/django_core/apps/crm/views.py\nbackend/django_core/requirements.txt\n"
        for nom, env in {"migrate": {"FAIL": "manage.py migrate"}, "sante": {"HEALTH": ""}}.items():
            with self.subTest(nom):
                banc = self.banc(nom, changes=lot)
                rc, _ = banc.jouer(**env)
                self.assertNotEqual(rc, 0)
                i_neuf = banc.index(f"^git reset --hard {B}$")
                i_sain = banc.index(f"^git reset --hard {A}$")
                self.assertIsNotNone(i_sain, banc.appels)
                if nom == "migrate":  # ADCG109 : /opt/taqinor-os jamais avancé avant migrate
                    self.assertIsNone(i_neuf, banc.appels)
                else:
                    self.assertLess(i_neuf, i_sain)
                apres = banc.appels[i_sain:]
                self.assertTrue(any(re.search(r"prod\.yml build django_core$", a) for a in apres))
                self.assertTrue(any(re.search(r"prod\.yml up -d", a) for a in apres))
                self.assertTrue(any(re.search(r" restart django_core .* nginx$", a) for a in apres))
                self.assertIn(f"ROLLBACK vers {A[:9]} effectué", banc.journal)
                self.assertEqual((banc.d / "HEAD").read_text().strip(), A)
                self.assertEqual(banc.lire("last_deployed_commit"), A)
        banc = self.banc("sans_commit_sain", changes=lot, last="")
        rc, _ = banc.jouer(FAIL="manage.py migrate")
        self.assertNotEqual(rc, 0)
        self.assertIn("ECHEC sans retour arrière (aucun commit sain)", banc.journal)
        self.assertNotIn("ROLLBACK", banc.journal)

    def test_retour_arriere_efface_les_cles_en_service_du_cycle(self):
        """Lot 22 — une clé « en service » (apps/ventes/selectors_deploiement.py) posée par le code du cycle
        qui échoue est effacée une fois l'ancien code revenu (après son restart) ; seules celles posées depuis
        `up -d` du cycle. Migrate en échec (le code neuf n'a jamais servi) ou deploy réussi : rien d'effacé."""
        efface = (r"exec -T db sh -c psql .*DELETE FROM core_idempotencykey WHERE cle LIKE 'en-service:%' "
                  r"AND created_at >= '\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\+00'")
        banc = self.banc("sante", changes=LOT_ECRAN_API)
        self.assertNotEqual(banc.jouer(HEALTH="")[0], 0)
        i_efface = banc.index(efface)
        self.assertIsNotNone(i_efface, banc.appels)
        self.assertEqual(banc.compte(efface), 1)
        self.assertLess(banc.index(f"^git reset --hard {A}$"), i_efface)
        dernier_restart = max(i for i, a in enumerate(banc.appels) if re.search(r" restart .*nginx$", a))
        self.assertLess(dernier_restart, i_efface)
        self.assertIn(f"ROLLBACK vers {A[:9]} effectué", banc.journal)
        for nom, env, code in (("migrate", {"FAIL": "manage.py migrate"}, 1), ("ok", {}, 0)):
            with self.subTest(nom):
                banc = self.banc(nom, changes=LOT_ECRAN_API)
                self.assertEqual(banc.jouer(**env)[0], code, banc.journal)
                self.assertEqual(banc.compte("core_idempotencykey"), 0, banc.appels)

    def test_retour_arriere_jamais_dans_un_etat_melange(self):
        """ADCG107 — (1) le retour arrière recharge Caddy sur la configuration revenue ;
        (2) une reconstruction de l'ancien commit en échec ne relance rien."""
        banc = self.banc("caddy", changes="backend/caddy/Caddyfile\nbackend/django_core/apps/crm/views.py\n")
        rc, _ = banc.jouer(HEALTH="")
        self.assertNotEqual(rc, 0)
        apres = banc.appels[banc.index(f"^git reset --hard {A}$"):]
        i_valide = next((i for i, a in enumerate(apres) if "caddy validate" in a), None)
        i_recharge = next((i for i, a in enumerate(apres) if "caddy reload" in a), None)
        self.assertIsNotNone(i_recharge, apres)
        self.assertLess(i_valide, i_recharge)
        self.assertIn(f"ROLLBACK vers {A[:9]} effectué", banc.journal)
        banc = self.banc("build_ko", changes="backend/django_core/requirements.txt\n")
        rc, _ = banc.jouer(FAIL=r"prod\.yml build")
        self.assertNotEqual(rc, 0)
        for motif in (r"prod\.yml up -d", r" restart ", "caddy reload"):
            self.assertEqual(banc.compte(motif), 0, (motif, banc.appels))
        self.assertIn(f"ROLLBACK vers {A[:9]} EN ÉCHEC — intervention manuelle", banc.journal)

    def test_requirements_et_meryem_ne_sont_pas_des_docs(self):
        """ADCG7 — seuls *.md/*.markdown et docs/** (hors docs/meryem/) sont « docs »."""
        banc = self.banc("requirements",
                         changes="backend/django_core/requirements.txt\ndocs/CODEMAP.md\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIsNotNone(banc.index(r"prod\.yml build django_core$"))
        self.assertIn("rebuild ciblé", banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)
        banc = self.banc("meryem", changes="docs/meryem/guide.md\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIsNotNone(banc.index("publier_documents_meryem"))
        self.assertEqual(banc.lire("last_deployed_commit"), B)
        banc = self.banc("docs", changes="docs/CODEMAP.md\n")
        banc.jouer()
        self.assertIn("docs/markdown uniquement", banc.journal)
        self.assertIsNone(banc.index("manage.py"))

    def test_caddy_invalide_fait_echouer_le_deploy(self):
        """ADCG8 — validate en échec : 0 reload ; reload en échec : ECHEC ; sinon OK."""
        lot = "backend/caddy/Caddyfile\n"
        for nom, fail in {"validate": "caddy validate", "reload": "caddy reload"}.items():
            with self.subTest(nom):
                banc = self.banc(nom, changes=lot)
                rc, _ = banc.jouer(FAIL=fail)
                self.assertNotEqual(rc, 0)
                self.assertIn("ECHEC", banc.journal)
                self.assertEqual(banc.lire("last_deployed_commit"), A)
                if nom == "validate":
                    self.assertEqual(banc.compte("caddy reload"), 0, banc.appels)
        banc = self.banc("vert", changes=lot)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertLess(banc.index("caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile"),
                        banc.index("caddy reload"))
        self.assertIn("— OK", banc.journal)

    def test_fichiers_embarques_declenchent_leur_service(self):
        """ADCG10 — worker du site, image minio, postgresql.conf monté."""
        banc = self.banc("worker", changes="apps/web/worker/deadLetter.mjs\n")
        self.assertEqual(banc.jouer()[0], 0, banc.journal)
        self.assertIsNotNone(banc.index(r"prod\.yml build frontend$"))
        banc = self.banc("minio", changes="backend/minio/Dockerfile\n")
        self.assertEqual(banc.jouer()[0], 0, banc.journal)
        self.assertLess(banc.index(r"prod\.yml build minio$"), banc.index(r"prod\.yml up -d"))
        banc = self.banc("pgconf", changes="backend/db/postgresql.conf\n")
        self.assertEqual(banc.jouer(PENDING_RESTART="1")[0], 0, banc.journal)
        self.assertIsNotNone(banc.index(r"exec -T db sh -c psql .*SELECT pg_reload_conf\(\)"))
        self.assertIn("AVERTISSEMENT : postgresql.conf exige un redémarrage de db", banc.journal)
        self.assertEqual(banc.compte(r" restart db"), 0)
        banc = self.banc("pgconf_sans_restart", changes="backend/db/postgresql.conf\n")
        banc.jouer()
        self.assertNotIn("exige un redémarrage", banc.journal)

    def test_gros_lot_backend_et_nginx_toujours_vus(self):
        """18/11/2026 — `echo "$CHANGES" | grep -q` sous `pipefail` : `grep -q` sort au premier chemin trouvé,
        `echo` meurt de SIGPIPE et le test rend FAUX alors que le motif est là. Avec une liste plus longue que
        le tampon d'un tube (64 Ko), « le backend a-t-il bougé ? » répondait toujours NON : `fastapi_ia` n'était
        pas redémarré, nginx pas reconstruit (vu en production : `fastapi_ia : Up 28 hours` après « DEPLOY — OK »)."""
        gros = "".join(f"backend/django_core/apps/taches/tests/test_fichier_{i:05d}.py\n" for i in range(4000))
        lot = ("backend/django_core/apps/taches/views/base.py\nbackend/nginx/nginx.conf\n" + gros
               + "frontend/src/pages/taches/Aujourdhui.jsx\n")
        self.assertGreater(len(lot), 200_000)
        banc = self.banc(changes=lot)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIn("rebuild ciblé : frontend nginx", banc.journal)
        self.assertIsNotNone(banc.index(r"prod\.yml build frontend nginx$"))
        self.assertIsNotNone(banc.index(
            r"prod\.yml restart django_core celery_worker celery_worker_interactive celery_beat fastapi_ia$"))
        banc = self.banc("pgconf_gros", changes="backend/db/postgresql.conf\n" + gros)
        self.assertEqual(banc.jouer()[0], 0, banc.journal)
        self.assertIsNotNone(banc.index(r"exec -T db sh -c psql .*SELECT pg_reload_conf\(\)"))

    def test_restart_epargne_les_services_que_up_vient_de_recreer(self):
        """04/12/2026 — `up -d` recrée les 4 services Django à chaque commit (DEPLOYED_SHA) : les redémarrer
        aussitôt coûtait 201 s par deploy (Celery ignore SIGTERM tant qu'il démarre, Docker attendait tout le
        `stop_grace_period`). Seul ce que `up -d` n'a PAS recréé est redémarré ; identifiant inchangé ou
        illisible = redémarré, comme avant."""
        quatre = "django_core celery_worker celery_worker_interactive celery_beat"
        banc = self.banc(changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer(RECREES=quatre)
        self.assertEqual(rc, 0, sortie + banc.journal)
        i_up = banc.index(r"prod\.yml up -d --remove-orphans$")
        photo = [a for a in banc.appels[:i_up] if " ps -q " in a]
        self.assertEqual([a.split()[-1] for a in photo], (quatre + " fastapi_ia").split(), photo)
        self.assertIsNotNone(banc.index(r"prod\.yml restart fastapi_ia$"), banc.appels)
        self.assertEqual(banc.compte(r" restart .*(django_core|celery)"), 0, banc.appels)
        self.assertIn("— OK", banc.journal)
        # Les cinq recréés (image de fastapi_ia reconstruite aussi) : plus aucun restart backend.
        banc = self.banc("cinq", changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer(RECREES=quatre + " fastapi_ia")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertEqual(banc.compte(r" restart .*(django_core|celery|fastapi_ia)"), 0, banc.appels)
        # Aucun recréé (même commit rejoué) : les cinq sont redémarrés.
        banc = self.banc("aucun", changes=LOT_ECRAN_API)
        self.assertEqual(banc.jouer()[0], 0, banc.journal)
        self.assertIsNotNone(banc.index(
            r"prod\.yml restart django_core celery_worker celery_worker_interactive celery_beat fastapi_ia$"))
        # Identifiants illisibles (`ps -q` en échec, sortie vide) : le doute redémarre tout.
        banc = self.banc("illisible", changes=LOT_ECRAN_API)
        self.assertEqual(banc.jouer(RECREES=quatre, SANS_ID="1", FAIL=" ps -q ")[0], 0, banc.journal)
        self.assertIsNotNone(banc.index(r"prod\.yml restart django_core .* fastapi_ia$"), banc.appels)
        # Retour arrière : même règle, nginx toujours redémarré.
        banc = self.banc("retour", changes=LOT_ECRAN_API)
        self.assertNotEqual(banc.jouer(RECREES=quatre, HEALTH="")[0], 0)
        i_sain = banc.index(f"^git reset --hard {A}$")
        self.assertTrue(any(re.search(r"prod\.yml restart fastapi_ia nginx$", a)
                            for a in banc.appels[i_sain:]), banc.appels[i_sain:])
        self.assertIn(f"ROLLBACK vers {A[:9]} effectué", banc.journal)

    def test_commit_deploye_passe_aux_conteneurs(self):
        """ADCG19 — `up -d` reçoit DEPLOYED_SHA = B ; le compose prod le passe aux 4 services."""
        banc = self.banc(changes="backend/django_core/apps/crm/views.py\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        i_up = banc.index(r"prod\.yml up -d --remove-orphans$")
        self.assertEqual(banc.appels[i_up + 1], f"env DEPLOYED_SHA={B}")
        compose = (ROOT / "docker-compose.prod.yml").read_text(encoding="utf-8")
        for service in ("django_core", "celery_worker", "celery_worker_interactive", "celery_beat"):
            bloc = re.search(rf"(?ms)^  {service}:\n(.*?)(?=^  \S)", compose.replace("\r\n", "\n")).group(1)
            self.assertIn("DEPLOYED_SHA: ${DEPLOYED_SHA:-}", bloc, service)
        banc = self.banc("docs", changes="docs/CODEMAP.md\n")
        banc.jouer()
        self.assertIsNone(banc.index("DEPLOYED_SHA"))

    def test_backend_reste_sur_l_ancien_code_le_deploy_echoue(self):
        """Incident 18/11/2026 — Django démarré sur un commit, fichiers avancés sans
        redémarrage : health/ready répond 200 mais `dernier_demarrage.sha` n'est pas
        le commit déployé (ou nul) -> ECHEC avec la consigne en français."""
        lot = "backend/django_core/apps/ventes/views.py\n"
        cas = {"ancien": ('{"status":"ready","dernier_demarrage":{"ts":1.0,"sha":"%s"}}' % A, A),
               "nul": ('{"status": "ready", "dernier_demarrage": null}', "nul")}
        for nom, (corps, servi) in cas.items():
            with self.subTest(nom):
                banc = self.banc(nom, changes=lot)
                rc, _ = banc.jouer(HEALTH_BODY=corps)
                self.assertNotEqual(rc, 0, banc.journal)
                self.assertIn(f"Django ne sert pas le commit déployé (health/ready dernier_demarrage.sha"
                              f" = « {servi} », attendu {B[:9]})", banc.journal)
                self.assertIn("git pull sur main", banc.journal)
                self.assertIn("ECHEC", banc.journal)
                self.assertEqual(banc.lire("last_deployed_commit"), A)
                self.assertEqual(banc.compte(r"^curl -sS --resolve api\.taqinor\.ma:443:127\.0\.0\.1 "
                                             r"https://api\.taqinor\.ma/api/django/core/health/ready/$"), 5)
        # Le commit servi est le bon : vert.
        banc = self.banc("vert", changes=lot)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)

    @unittest.skipUnless(shutil.which("git"), "git introuvable")
    def test_garde_git_refuse_une_copie_ancienne_du_deploy_manuel(self):
        """Incident 18/11/2026 — le crochet posé par la séquence refuse le `git reset
        --hard origin/main` d'une vieille copie de deploy-prod.ps1 (avant tout build),
        laisse passer `git fetch`, et la séquence elle-même (variable posée)."""
        banc = self.banc(changes="docs/x.md\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        crochet = banc.d / "repo/.git/hooks/reference-transaction"
        self.assertTrue(os.access(crochet, os.X_OK), sortie)
        # Un vrai dépôt git : origin (2 commits) et le « serveur » cloné au 1er.
        d = Path(self._tmp.name) / "git"
        env = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
               "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}
        env.pop("TAQINOR_SEQUENCE_DEPLOY", None)

        def git(*args, cwd=d, **extra):
            return subprocess.run(["git", *args], cwd=cwd, env={**env, **extra},
                                  capture_output=True, text=True, encoding="utf-8")
        d.mkdir()
        git("init", "-q", "-b", "main", "origin")
        git("commit", "-q", "--allow-empty", "-m", "a", cwd=d / "origin")
        git("clone", "-q", "origin", "srv")
        git("commit", "-q", "--allow-empty", "-m", "b", cwd=d / "origin")
        srv = d / "srv"
        shutil.copy(crochet, srv / ".git/hooks/reference-transaction")
        avant = git("rev-parse", "HEAD", cwd=srv).stdout
        vieille_copie = "set -e\ngit fetch origin main\ngit reset --hard origin/main\necho BUILD\n"
        r = subprocess.run([_bash(), "-c", vieille_copie], cwd=srv, env=env,
                           capture_output=True, text=True, encoding="utf-8")
        self.assertNotEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertNotIn("BUILD", r.stdout)
        self.assertIn("REFUS", r.stderr)
        self.assertIn("`git pull` sur main", r.stderr)
        self.assertEqual(git("rev-parse", "HEAD", cwd=srv).stdout, avant)
        self.assertNotEqual(git("rev-parse", "origin/main", cwd=srv).stdout, avant)  # fetch passé
        # La séquence du serveur (variable posée) avance, arbre séparé compris.
        self.assertEqual(git("reset", "-q", "--hard", "origin/main", cwd=srv,
                             TAQINOR_SEQUENCE_DEPLOY="1").returncode, 0)
        self.assertEqual(git("worktree", "add", "-q", "--detach", str(d / "arbre"), "HEAD",
                             cwd=srv).returncode, 0)

    def test_publication_meryem_societe_designee_et_echec_journalise(self):
        """ACEL6 — `--company` passé, échec non bloquant mais journalisé (plus de `|| true`)."""
        banc = self.banc("meryem-ko", changes="docs/meryem/guide.md\n")
        rc, sortie = banc.jouer(FAIL="publier_documents_meryem")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)
        self.assertIn("AVERTISSEMENT: publier_documents_meryem en échec", banc.journal)
        banc = self.banc("meryem-ok", changes="docs/meryem/guide.md\n")
        rc, sortie = banc.jouer(SEED_COMPANY_SLUG="la-vraie")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIsNotNone(banc.index(r"publier_documents_meryem --company la-vraie$"), banc.appels)
        self.assertNotIn("publier_documents_meryem en échec", banc.journal)

    def test_pdf_des_actes_refaits_a_chaque_deploy_en_best_effort(self):
        """04/12/2026 — chaque deploy complet refait, une fois et APRÈS migrate, les PDF rangés
        des actes dont le rendu a changé ; un échec est journalisé sans faire échouer le deploy ;
        un deploy de documentation ne lance rien."""
        commande = r"exec -T django_core python manage\.py rafraichir_pdfs_actes$"
        banc = self.banc("actes-ok", changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertGreater(banc.index(commande),
                           banc.index(r"python manage\.py migrate --noinput"), banc.appels)
        self.assertEqual(banc.compte(r"rafraichir_pdfs_actes"), 1, banc.appels)
        banc = self.banc("actes-docs", changes="docs/notes.md\n")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        self.assertIsNone(banc.index("rafraichir_pdfs_actes"), banc.appels)
        banc = self.banc("actes-ko", changes=LOT_ECRAN_API)
        rc, sortie = banc.jouer(FAIL="rafraichir_pdfs_actes")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIn("AVERTISSEMENT: rafraichir_pdfs_actes en échec", banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), B)

    def test_worker_voit_l_extracteur_i18n(self):
        """ACEL8 — le worker monte l'extracteur au 1er candidat de _chemins_candidats + frontend/src."""
        compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8").replace("\r\n", "\n")
        bloc = re.search(r"(?ms)^  celery_worker:\n(.*?)(?=^  \S)", compose).group(1)
        tasks_i18n = (ROOT / "backend/django_core/core/tasks_i18n.py").read_text(encoding="utf-8")
        premier = re.search(r"candidats = \[Path\('/opt'\) / '(\w+)' / NOM_SCRIPT\]", tasks_i18n).group(1)
        nom = re.search(r"(?m)^NOM_SCRIPT = ['\"]([^'\"]+)['\"]", tasks_i18n).group(1)
        self.assertIn(f"- ./scripts/{nom}:/opt/{premier}/{nom}:ro", bloc)
        self.assertIn("- ./frontend/src:/opt/frontend/src:ro", bloc)

    def test_worker_finit_sa_tache_au_redeploiement(self):
        """ACEL3 — Celery = PID 1 (reçoit le SIGTERM) et délai de grâce > limite dure globale."""
        compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8").replace("\r\n", "\n")
        base = (ROOT / "backend/django_core/erp_agentique/settings/base.py").read_text(encoding="utf-8")
        limite = int(re.search(r"(?m)^CELERY_TASK_TIME_LIMIT = (\d+)", base).group(1))
        for service in ("celery_worker", "celery_worker_interactive"):
            bloc = re.search(rf"(?ms)^  {service}:\n(.*?)(?=^  \S)", compose).group(1)
            commande = re.search(r"(?ms)^    command: >?\s*(.*?)\n    \w", bloc).group(1)
            self.assertTrue(commande.startswith("celery ") or 'sh -c "exec celery ' in commande,
                            f"{service} : {commande}")
            grace = int(re.search(r"(?m)^    stop_grace_period: (\d+)s", bloc).group(1))
            self.assertGreater(grace, limite, service)

    def test_echec_consigne_dans_redis(self):
        """ADCG12 — un ECHEC pousse {ts, sha, étape fautive} dans erp:deploys_en_echec, borné à 50."""
        banc = self.banc(changes="backend/django_core/apps/crm/views.py\n")
        rc, _ = banc.jouer(FAIL="manage.py migrate --noinput")
        self.assertNotEqual(rc, 0)
        i_push = banc.index(r"exec -T redis redis-cli LPUSH erp:deploys_en_echec ")
        self.assertIsNotNone(i_push, banc.appels)
        pousse = banc.appels[i_push]
        self.assertIn(f'"sha": "{B[:9]}"', pousse)
        self.assertIn('"etape": "migrate"', pousse)
        self.assertIn("redis-cli LTRIM erp:deploys_en_echec 0 49", banc.appels[i_push + 1])
        self.assertLess(i_push, banc.index(f"^git reset --hard {A}$"))
        # Un deploy OK ne pousse rien ; un Redis absent ne change pas l'issue.
        banc = self.banc("vert", changes="backend/django_core/apps/crm/views.py\n")
        self.assertEqual(banc.jouer(FAIL="redis-cli")[0], 0, banc.journal)
        self.assertIsNone(banc.index("LPUSH"))
        banc = self.banc("redis_absent", changes="backend/django_core/apps/crm/views.py\n")
        rc, _ = banc.jouer(FAIL="manage.py migrate --noinput|redis-cli")
        self.assertEqual(rc, 1)
        self.assertIn("ROLLBACK vers", banc.journal)

    def test_fetch_en_echec_consigne_une_fois(self):
        """ADCG110 — `git fetch` en échec : UNE entrée {sha déployé, étape fetch}
        par série d'échecs (marqueur state/fetch_en_echec) ; un fetch revenu l'efface."""
        banc = self.banc(changes="backend/django_core/apps/crm/views.py\n")
        for _ in range(2):
            rc, _ = banc.jouer(FAIL="git fetch")
            self.assertEqual(rc, 1, banc.journal)
            self.assertIsNotNone(banc.lire("fetch_en_echec"))
        pousses = [a for a in banc.appels if re.search(r"exec -T redis redis-cli LPUSH erp:deploys_en_echec ", a)]
        self.assertEqual(len(pousses), 1, banc.appels)
        self.assertIn(f'"sha": "{A[:9]}"', pousses[0])
        self.assertIn('"etape": "fetch"', pousses[0])
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertIsNone(banc.lire("fetch_en_echec"))
        self.assertEqual(banc.compte("LPUSH"), 1, banc.appels)

    def test_zero_downtime_drapeau_lu_puis_efface(self):
        banc = self.banc(changes=LOT_ECRAN_API)
        rc, _ = banc.jouer(_remote().replace("ZERO_DOWNTIME=0", "ZERO_DOWNTIME=1"))
        self.assertEqual(rc, 0)
        self.assertIsNotNone(banc.lire("zero_downtime"))
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        self.assertIsNotNone(banc.index(r"--scale django_core=2"))
        self.assertIsNone(banc.lire("zero_downtime"))

    def test_zero_downtime_sans_commit_neuf_drapeau_consomme(self):
        """ADCG108 — `-ZeroDowntime` sans commit neuf : drapeau effacé et dit au
        journal ; le deploy suivant du minuteur ne bascule pas à deux répliques."""
        banc = self.banc(changes="backend/django_core/apps/crm/views.py\n", last=B, origin=B)
        banc.ecrire("zero_downtime", "")
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie)
        self.assertIsNone(banc.lire("zero_downtime"))
        self.assertEqual(banc.compte("^docker compose"), 0, banc.appels)
        self.assertIn("zéro-coupure demandée, rien à déployer : drapeau effacé", banc.journal)
        (banc.d / "origin").write_text(C)
        rc, sortie = banc.jouer()
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertEqual(banc.compte(r"--scale django_core=2"), 0, banc.appels)
        self.assertIn(f"DEPLOY {C[:9]} — OK", banc.journal)


@unittest.skipUnless(_bash(), "bash introuvable")
class DumpAvantMigrateTests(unittest.TestCase):
    """ADCG93 — `migrate --check` en 1 => `dump_database` avant `migrate --noinput`."""
    LOT = "backend/django_core/apps/crm/migrations/0999_x.py\n"

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)

    def banc(self, sous):
        return Banc(Path(self._tmp.name) / sous, changes=self.LOT)

    def test_migrations_en_attente_dump_avant_migrate(self):
        banc = self.banc("attente")
        rc, sortie = banc.jouer(FAIL="migrate --check")
        self.assertEqual(rc, 0, sortie + banc.journal)
        self.assertLess(banc.index("manage.py dump_database"), banc.index("manage.py migrate --noinput"))
        self.assertEqual(banc.lire("dump_avant_migrate"), B)
        banc = self.banc("a_jour")
        banc.jouer()
        self.assertIsNone(banc.index("dump_database"))
        self.assertIsNotNone(banc.index("manage.py migrate --noinput"))
        # Le chemin manuel passe par la même séquence (aucun migrate dans son distant).
        self.assertNotIn("migrate", _remote())

    def test_dump_en_echec_ne_migre_pas(self):
        banc = self.banc("dump_ko")
        rc, _ = banc.jouer(FAIL="migrate --check|dump_database")
        self.assertNotEqual(rc, 0)
        self.assertIsNone(banc.index("manage.py migrate --noinput"), banc.appels)
        self.assertIn("ECHEC", banc.journal)
        self.assertEqual(banc.lire("last_deployed_commit"), A)

    def test_un_seul_dump_par_commit(self):
        banc = self.banc("retente")
        banc.jouer(FAIL="migrate --check|migrate --noinput")
        (banc.d / "state" / "commit_en_echec").unlink()  # réessai explicite (manuel)
        banc.jouer(FAIL="migrate --check|migrate --noinput")
        self.assertEqual(banc.compte("manage.py dump_database"), 1)
        self.assertEqual(banc.compte("manage.py migrate --noinput"), 2)


if __name__ == "__main__":
    unittest.main()
