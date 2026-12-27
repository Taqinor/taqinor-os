#!/usr/bin/env bash
# ERP d'essai du serveur — ouvre le tunnel privé : http://127.0.0.1:5260 sur ce poste = l'ERP d'essai.
# Rien n'est ouvert sur Internet. Relancer ce script si le tunnel est tombé (il ne fait rien s'il tourne déjà).
curl -s -o /dev/null -m 4 http://127.0.0.1:5260/ && { echo "tunnel deja ouvert : http://127.0.0.1:5260"; exit 0; }
nohup ssh -i "$HOME/.ssh/taqinor_hetzner" -o ServerAliveInterval=30 -o ServerAliveCountMax=4 -o ExitOnForwardFailure=yes \
  -N -L 127.0.0.1:5260:127.0.0.1:8250 root@178.105.192.116 >/dev/null 2>&1 &
sleep 4
echo "ecran : $(curl -s -o /dev/null -m 8 -w '%{http_code}' http://127.0.0.1:5260/)   API sans connexion : $(curl -s -o /dev/null -m 8 -w '%{http_code}' http://127.0.0.1:5260/api/django/auth/me/)"
