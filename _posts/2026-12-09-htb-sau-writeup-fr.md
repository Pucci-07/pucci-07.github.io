---
layout: post
title: "Sau"
date: 2026-12-09
writeup_id: htb-sau
lang: fr
platform: "Hack The Box"
difficulty: Easy
os: Linux
cover: /assets/img/htb-sau-writeups/00-machine-card.png
---

**Machine :** [Sau](https://app.hackthebox.com/machines/Sau)

![Carte de la machine Sau](/assets/img/htb-sau-writeups/00-machine-card.png)

## Résumé

Sau expose un service `request-baskets` en version 1.2.1 sur le port 55555, vulnérable à une SSRF (CVE-2023-27163). Cette SSRF permet d'atteindre le port 80, normalement filtré, qui héberge une instance Maltrail v0.53 vulnérable à une injection de commande OS non authentifiée via le paramètre `username`, donnant un reverse shell en tant que `puma`. Une règle sudo permet à `puma` d'exécuter `systemctl status trail.service` en root ; combinée à un systemd obsolète (245), cela permet d'échapper via le pager `less` et d'obtenir un shell root.

## Énumération

Une fois l'IP cible connue, on démarre avec un scan nmap :

```bash
nmap -sCV $ip -oN Sau-scan
```

![Scan Nmap](/assets/img/htb-sau-writeups/01-nmap.png)

Ce qu'on a :

- un hôte Linux
- port 22 : OpenSSH 8.2p1 Ubuntu 4ubuntu0.7 (Ubuntu Linux ; protocole 2.0)
- port 55555 : un serveur HTTP Golang
- port 80 : **filtré**

Le service à inspecter en premier est celui du port 55555. Le front end ressemble à ceci :

![Front end de Request Baskets](/assets/img/htb-sau-writeups/02-request-baskets.png)

Le pied de page identifie **request-baskets, version 1.2.1**. La recherche de CVE affectant cette version mène à [CVE-2023-27163](https://github.com/entr0pie/CVE-2023-27163).

Un scan nuclei est d'abord lancé pour confirmation :

![Scan nuclei](/assets/img/htb-sau-writeups/03-nuclei.png)

Nuclei ne remonte rien d'exploitable ici, la CVE est donc exploitée manuellement en suivant le PoC public.

## Accès initial

### SSRF dans request-baskets (CVE-2023-27163)

Request-baskets est une application web conçue pour collecter et inspecter des requêtes HTTP sur une route dédiée, appelée *basket*. Lors de la création d'un basket, l'utilisateur peut définir une URL de redirection, et le service ne restreint pas cette cible — un basket peut donc pointer vers un service uniquement accessible en local, comme le port 80 filtré de cette machine.

Comme nmap montrait le port 80 comme filtré (probablement une règle de pare-feu le restreignant au localhost), un basket redirigeant vers `http://127.0.0.1:80` est utilisé pour l'atteindre via le port public 55555 :

![Sortie du PoC SSRF](/assets/img/htb-sau-writeups/04-ssrf-poc.png)

En naviguant sur le chemin du basket redirigé, on atteint maintenant le service web interne :

![Page de login Maltrail exposée via SSRF](/assets/img/htb-sau-writeups/05-maltrail-login.png)

Le service identifié est **Maltrail v0.53**, un outil de détection de trafic / surveillance réseau.

### RCE non authentifiée dans Maltrail (CVE-2023-27163 — Maltrail < 0.54)

La page de login de Maltrail ne nettoie pas le paramètre `username` avant de le journaliser. Le serveur passe la valeur contrôlée par l'attaquant à `subprocess.check_output()` pour logger les tentatives de connexion échouées, et puisqu'un point-virgule en shell scripting sépare les commandes, injecter `; <commande>` dans le champ username exécute des commandes arbitraires avec les privilèges du processus Maltrail.

Un script PoC public ([Maltrail-v0.53-Exploit](https://github.com/spookier/Maltrail-v0.53-Exploit)) automatise cela : il prend une IP/port d'écoute et l'URL cible, construit un username malveillant contenant un reverse shell en une ligne, puis soumet le formulaire de login.

Un listener est d'abord démarré :

```bash
nc -lvnp 4444
```

Puis l'exploit est lancé contre le chemin de login Maltrail exposé via la SSRF :

![Exécution de l'exploit](/assets/img/htb-sau-writeups/06-exploit-run.png)

Et le shell arrive :

![Reverse shell reçu](/assets/img/htb-sau-writeups/07-reverse-shell.png)

### Stabilisation du shell

On vérifie l'interpréteur Python disponible :

```bash
which python
which python2
which python3
```

![Vérification de python3](/assets/img/htb-sau-writeups/08-which-python.png)

`python3` est disponible, on spawn donc un pty :

```bash
python3 -c "import pty ; pty.spawn('/bin/bash')"
```

![Spawn d'un pty](/assets/img/htb-sau-writeups/09-pty-spawn.png)

On obtient un shell en tant qu'utilisateur **puma**. Pour terminer la stabilisation, `Ctrl+Z` est pressé pour mettre le listener en arrière-plan, puis :

```bash
stty raw -echo; fg
```

![Shell stabilisé](/assets/img/htb-sau-writeups/10-stty-raw.png)

Le shell est maintenant pleinement interactif, et `user.txt` est lisible depuis `/home/puma`.

## Élévation de privilèges

Vérification des comptes disposant d'un vrai shell :

```bash
grep bash /etc/passwd
```

![Comptes avec un shell bash](/assets/img/htb-sau-writeups/11-passwd-bash.png)

Seuls `root` et `puma` ont un accès shell, confirmant que `puma` est le seul utilisateur d'accès initial. Listing de `/home/puma` :

![Répertoire personnel de puma](/assets/img/htb-sau-writeups/12-home-puma.png)

Examen de la configuration de Maltrail, puisque c'est le service exploité :

```bash
cat /opt/maltrail/maltrail.conf
```

![Configuration Maltrail](/assets/img/htb-sau-writeups/13-maltrail-conf.png)

Deux comptes (`admin` et `local`) partagent le même hash, correspondant au mot de passe par défaut connu `changeme!` — mais cela n'aide pas à élever les privilèges localement (pas d'utilisateur système correspondant), et l'essayer pour `root` échoue :

![su root avec changeme échoue](/assets/img/htb-sau-writeups/14-su-root-fail.png)

### Droits sudo

```bash
sudo -l
```

![Sortie de sudo -l](/assets/img/htb-sau-writeups/15-sudo-l.png)

`puma` peut exécuter `/usr/bin/systemctl status trail.service` en root, sans mot de passe requis.

La recherche du fichier `trail.service` sur le système ne révèle rien d'exploitable directement, mais `systemctl status` lui-même est un vecteur d'élévation connu lorsqu'il est combiné à un `systemd`/`less` obsolète :

```bash
systemctl --version
```

![Version systemd vulnérable](/assets/img/htb-sau-writeups/16-systemd-version.png)

### Échappement via systemctl status / pager less (GTFOBins)

Une version de `systemd` antérieure à la 247 peut permettre à une commande `systemctl status` autorisée en sudo de lancer `less` comme pager lorsque la sortie est assez longue pour nécessiter une pagination. Une fois dans `less` avec les privilèges root, un shell peut être lancé depuis le pager lui-même :

```bash
sudo /usr/bin/systemctl status trail.service
```

Puis, à l'intérieur du pager :

```
!bash
```

![Shell root obtenu](/assets/img/htb-sau-writeups/17-root-shell.png)

`id` confirme `uid=0(root) gid=0(root) groups=0(root)` — accès root obtenu, et `root.txt` est lisible depuis `/root`.

## Flags

- User : `HTB{REDACTED}`
- Root : `HTB{REDACTED}`

## Enseignements

- **La SSRF via des services de redirection** (request-baskets) peut être utilisée pour pivoter vers des services censés n'être accessibles qu'en local — la segmentation réseau par pare-feu seul ne suffit pas si un proxy de redirection se trouve en bordure.
- **Une entrée non assainie transmise à un shell** (Maltrail journalisant un username brut via `subprocess.check_output()`) est un schéma classique de RCE non authentifiée ; toute valeur contrôlée par l'utilisateur atteignant un appel shell doit être strictement validée ou passée comme liste d'arguments, jamais interpolée dans une chaîne.
- **Les règles sudo autour de `systemctl status`** ne sont pas aussi anodines qu'il y paraît : une combinaison systemd/less obsolète transforme une commande de statut « en lecture seule » en un chemin complet d'élévation de privilèges (documenté sur GTFOBins). Maintenir systemd à jour et restreindre sudo à des noms d'unité/flags spécifiques réduit ce risque.
