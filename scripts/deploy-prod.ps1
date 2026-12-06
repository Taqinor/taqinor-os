# Mise à jour de la PRODUCTION (serveur Hetzner) en une commande, depuis ce PC :
#   powershell -File scripts\deploy-prod.ps1
#   powershell -File scripts\deploy-prod.ps1 -ZeroDowntime   # NTPLT57 (opt-in)
#
# ADCG1 (10/11/2026) — UNE SEULE séquence de deploy : `scripts/auto-deploy.sh`.
# La production se déploie TOUTE SEULE à chaque fusion sur main (timer systemd
# `taqinor-autodeploy` du serveur, ~chaque minute). Ce script ne porte plus sa
# propre copie de la séquence (elles avaient divergé : le manuel ne redémarrait
# pas django quand seul le frontend était reconstruit, l'auto sautait six
# étapes du manuel). Il fait seulement, sur le serveur :
#   1. git fetch de main (la prod ne déploie QUE main, jamais dev) ;
#   2. installe `scripts/auto-deploy.sh` d'`origin/main` dans /opt/autodeploy/
#      (jamais la copie locale de ce PC) ;
#   3. `systemctl start taqinor-autodeploy.service` : la séquence tourne dans
#      systemd (une coupure SSH ne l'interrompt pas), et son code de sortie
#      est rendu ici.
# -ZeroDowntime pose le drapeau /opt/autodeploy/zero_downtime, lu puis effacé
# par auto-deploy.sh (bascule django à 2 répliques, voir le script).
# D-27/11-7 — `ranger_totaux_affiches` (total affiché des devis) tourne à chaque
# deploy après migrate et restart : l'étape `ranger_totaux` vit dans
# `scripts/auto-deploy.sh`, pas ici.
# Le serveur est la SOURCE DE VÉRITÉ des données ; ce PC reste le dev.
# Clé SSH dédiée : %USERPROFILE%\.ssh\taqinor_hetzner (jamais dans le dépôt).
param(
    [switch]$ZeroDowntime
)

$ErrorActionPreference = 'Stop'
$ServerIp = '178.105.192.116'
$Key = "$env:USERPROFILE\.ssh\taqinor_hetzner"

$remote = @'
# Mode « suivi » (connexion SSH tombee pendant l'attente) : la sequence tourne
# dans systemd, elle n'a PAS ete interrompue. On attend sa fin, on imprime les
# lignes du journal qu'elle a ecrites et on rend SON resultat.
if [ "${1:-}" = suivi ]; then
  if [ ! -f /opt/autodeploy/journal_avant_manuel ]; then
    echo "SUIVI : la sequence n'avait pas encore demarre quand la connexion est tombee."
    exit 3
  fi
  N=$(cat /opt/autodeploy/journal_avant_manuel)
  while [ "$(systemctl is-active taqinor-autodeploy.service)" = activating ]; do sleep 5; done
  tail -n +"$((N + 1))" /opt/autodeploy/deploy.log 2>/dev/null
  [ "$(systemctl show taqinor-autodeploy.service -p Result --value)" = success ]
  exit $?
fi
set -e
mkdir -p /opt/autodeploy
rm -f /opt/autodeploy/journal_avant_manuel
cd /opt/taqinor-os
git fetch origin main
git show origin/main:scripts/auto-deploy.sh > /opt/autodeploy/auto-deploy.sh.neuf
chmod +x /opt/autodeploy/auto-deploy.sh.neuf
mv /opt/autodeploy/auto-deploy.sh.neuf /opt/autodeploy/auto-deploy.sh
if [ "$ZERO_DOWNTIME" = "1" ]; then touch /opt/autodeploy/zero_downtime; fi
# ADCG3 — reessai explicite : l'auto ne rejoue jamais seul un commit en echec.
rm -f /opt/autodeploy/commit_en_echec
echo "Deploiement lance (systemctl start taqinor-autodeploy) - detail : journalctl -u taqinor-autodeploy"
# ADCG6 — imprime les lignes du journal ecrites par CE deploy : le message final
# du poste se lit dessus (ROLLBACK ou derniere ligne), il ne suppose plus rien.
N=$(wc -l < /opt/autodeploy/deploy.log 2>/dev/null || echo 0)
echo "$N" > /opt/autodeploy/journal_avant_manuel
set +e
systemctl start taqinor-autodeploy.service
rc=$?
tail -n +"$((N + 1))" /opt/autodeploy/deploy.log 2>/dev/null
exit $rc
'@ -replace "`r`n", "`n"

# NTPLT57 — injecte l'etat du flag -ZeroDowntime en tete du script distant
# (le here-string ci-dessus est LITTERAL : on prefixe l'affectation ici).
$zdFlag = if ($ZeroDowntime) { '1' } else { '0' }
$remote = "ZERO_DOWNTIME=$zdFlag`n" + $remote

# Transport du script : FICHIER (scp) puis execution — jamais en argument ssh
# ni via stdin. Trois gotchas que ce choix evite :
#  1. CRLF: the .ps1 is CRLF on Windows; an un-normalized here-string makes the
#     remote shell see `cd /opt/taqinor-os\r` and every command fails. Hence the
#     `-replace "`r`n","`n"` above.
#  2. Do NOT pipe via stdin (`$remote | ssh ... bash -s`): a remote command that
#     reads stdin would swallow the rest of the script.
#  3. Do NOT pass the script as the ssh command ARGUMENT: Windows PowerShell 5.1
#     mangles native-command quoting on embedded double quotes in a multi-line
#     argument (« syntax error near unexpected token ( »).
# Nom unique des deux cotes (C-ADCG-008 : plus de /tmp fixe partage).
$nom = 'taqinor-deploy-' + [guid]::NewGuid().ToString('N') + '.sh'
$tmpScript = Join-Path ([IO.Path]::GetTempPath()) $nom
[IO.File]::WriteAllText($tmpScript, $remote)  # LF, sans BOM
# La sequence dure plusieurs minutes SANS rien imprimer : une box ou un pare-feu
# coupe alors la connexion muette, et ssh sort en 255 alors que le deploiement
# continue sur le serveur (faux « ECHEC » constate en 12/2026). Deux parades :
# un signe de vie toutes les 30 s, et sur un 255 on se reconnecte pour SUIVRE la
# sequence au lieu d'annoncer un echec.
$sshOpts = @('-i', $Key, '-o', 'StrictHostKeyChecking=accept-new',
             '-o', 'ServerAliveInterval=30', '-o', 'ServerAliveCountMax=4')
& scp @sshOpts $tmpScript "root@${ServerIp}:/tmp/$nom"
if ($LASTEXITCODE -ne 0) {
    Write-Error "scp du script de deploiement a echoue (code $LASTEXITCODE)."
    exit 1
}
$sortie = @()
& ssh @sshOpts "root@$ServerIp" "bash /tmp/$nom; rc=`$?; rm -f /tmp/$nom; exit `$rc" |
    ForEach-Object { Write-Host $_; $sortie += [string]$_ }
$deployExitCode = $LASTEXITCODE

# 255 = code de ssh lui-meme (connexion tombee), jamais celui de la sequence.
$essai = 0
while ($deployExitCode -eq 255 -and $essai -lt 40) {
    $essai++
    Write-Host "`nConnexion au serveur coupee : le deploiement CONTINUE sur le serveur. Reconnexion ($essai/40)..." -ForegroundColor Yellow
    Start-Sleep -Seconds 15
    & scp @sshOpts $tmpScript "root@${ServerIp}:/tmp/$nom" 2>$null
    if ($LASTEXITCODE -ne 0) { continue }
    $sortie = @()
    & ssh @sshOpts "root@$ServerIp" "bash /tmp/$nom suivi; rc=`$?; rm -f /tmp/$nom; exit `$rc" |
        ForEach-Object { Write-Host $_; $sortie += [string]$_ }
    $deployExitCode = $LASTEXITCODE
}
Remove-Item $tmpScript -ErrorAction SilentlyContinue
if ($deployExitCode -eq 255) {
    Write-Host "`nResultat INCONNU : impossible de rejoindre le serveur. Ce n'est PAS un echec du deploiement :" -ForegroundColor Yellow
    Write-Host "il continue sur le serveur. Ne relancez pas tout de suite ; lisez /opt/autodeploy/deploy.log une fois la connexion revenue." -ForegroundColor Yellow
    exit 255
}

# ADCG6 — le message dit ce que le JOURNAL du serveur porte, jamais une supposition
# (accents par code : ce fichier est lu en ANSI par Windows PowerShell 5.1).
if ($deployExitCode -ne 0) {
    $e = [char]0xE9; $eg = [char]0xE8; $tiret = [char]0x2014
    $rollback = $sortie | Select-String -Pattern 'ROLLBACK vers (\S+) effectu' | Select-Object -Last 1
    if ($rollback) {
        $sha = $rollback.Matches[0].Groups[1].Value
        Write-Host "`nECHEC $tiret retour arri$($eg)re vers $sha effectu$e" -ForegroundColor Red
    } else {
        $derniere = ($sortie | Where-Object { $_.Trim() } | Select-Object -Last 1) -replace '^\[[^\]]*\]\s*', ''
        Write-Host "`nECHEC SANS retour arri$($eg)re : $derniere" -ForegroundColor Red
    }
    Write-Host "Detail : /opt/autodeploy/deploy.log et journalctl -u taqinor-autodeploy." -ForegroundColor Red
    exit $deployExitCode
}

Write-Host "`nDeploiement termine. Verifiez: https://api.taqinor.ma"
