---
layout: post
title: "Sau"
date: 2026-12-09
writeup_id: htb-sau
lang: en
platform: "Hack The Box"
difficulty: Easy
os: Linux
cover: /assets/img/htb-sau-writeups/00-machine-card.png
---

**Machine:** [Sau](https://app.hackthebox.com/machines/Sau)

![Sau machine card](/assets/img/htb-sau-writeups/00-machine-card.png)

## Summary

Sau exposes a `request-baskets` v1.2.1 service on port 55555, vulnerable to an SSRF (CVE-2023-27163). Using that SSRF to reach the normally filtered port 80 reveals a Maltrail v0.53 instance, vulnerable to an unauthenticated OS command injection in its `username` parameter, which gives a reverse shell as `puma`. A sudo rule lets `puma` run `systemctl status trail.service` as root; combined with an outdated systemd (245), this lets us escape through the `less` pager and get a root shell.

## Enumeration

Once we have the target IP, we start with an nmap scan:

```bash
nmap -sCV $ip -oN Sau-scan
```

![Nmap scan](/assets/img/htb-sau-writeups/01-nmap.png)

What we have:

- a Linux host
- port 22: OpenSSH 8.2p1 Ubuntu 4ubuntu0.7 (Ubuntu Linux; protocol 2.0)
- port 55555: a Golang HTTP server
- port 80: **filtered**

The service to inspect first is on port 55555. The front end looks like this:

![Request Baskets front end](/assets/img/htb-sau-writeups/02-request-baskets.png)

The footer identifies **request-baskets, version 1.2.1**. Looking for CVEs affecting this version leads to [CVE-2023-27163](https://github.com/entr0pie/CVE-2023-27163).

A nuclei scan is run first for confirmation:

![Nuclei scan](/assets/img/htb-sau-writeups/03-nuclei.png)

Nuclei doesn't flag anything useful here, so the CVE is exploited manually following the public PoC.

## Foothold

### SSRF in request-baskets (CVE-2023-27163)

Request-baskets is a web app built to collect and inspect HTTP requests on a dedicated route called a *basket*. When creating a basket, the user can set a forward URL, and the service does not restrict that target — so a basket can be pointed at a service that is only reachable from localhost, such as the filtered port 80 on this box.

Since nmap showed port 80 as filtered (likely a firewall rule restricting it to localhost), a basket forwarding to `http://127.0.0.1:80` is used to reach it through the public port 55555:

![SSRF PoC output](/assets/img/htb-sau-writeups/04-ssrf-poc.png)

Browsing the forwarded basket path now reaches the internal web service:

![Maltrail login exposed via SSRF](/assets/img/htb-sau-writeups/05-maltrail-login.png)

The service identified is **Maltrail v0.53**, a traffic-detection / network-security monitoring tool.

### Unauthenticated RCE in Maltrail (CVE-2023-27163 — Maltrail < 0.54)

Maltrail's login page doesn't sanitize the `username` parameter before logging it. The server passes the attacker-controlled value to `subprocess.check_output()` to log failed login attempts, and since a semicolon in shell scripting separates commands, injecting `; <command>` in the username field runs arbitrary commands as the Maltrail process.

A public PoC script ([Maltrail-v0.53-Exploit](https://github.com/spookier/Maltrail-v0.53-Exploit)) automates this: it takes a listening IP/port and the target URL, builds a malicious username containing a reverse shell one-liner, and submits the login form.

A listener is started first:

```bash
nc -lvnp 4444
```

Then the exploit is run against the SSRF-exposed Maltrail login path:

![Running the exploit](/assets/img/htb-sau-writeups/06-exploit-run.png)

And the shell lands:

![Reverse shell received](/assets/img/htb-sau-writeups/07-reverse-shell.png)

### Shell stabilization

The available Python interpreter is checked:

```bash
which python
which python2
which python3
```

![Checking for python3](/assets/img/htb-sau-writeups/08-which-python.png)

`python3` is available, so a pty is spawned:

```bash
python3 -c "import pty ; pty.spawn('/bin/bash')"
```

![Spawning a pty](/assets/img/htb-sau-writeups/09-pty-spawn.png)

This lands a shell as user **puma**. To finish stabilizing it, `Ctrl+Z` is pressed to background the listener, then:

```bash
stty raw -echo; fg
```

![Stabilized shell](/assets/img/htb-sau-writeups/10-stty-raw.png)

The shell is now fully interactive, and `user.txt` is readable from `/home/puma`.

## Privilege Escalation

Checking which accounts have a real shell:

```bash
grep bash /etc/passwd
```

![Accounts with a bash shell](/assets/img/htb-sau-writeups/11-passwd-bash.png)

Only `root` and `puma` have shell access, confirming `puma` is the only foothold user. Listing `/home/puma`:

![Home directory of puma](/assets/img/htb-sau-writeups/12-home-puma.png)

Reviewing Maltrail's configuration, since that was the exploited service:

```bash
cat /opt/maltrail/maltrail.conf
```

![Maltrail configuration](/assets/img/htb-sau-writeups/13-maltrail-conf.png)

Two accounts (`admin` and `local`) share the same hash, which corresponds to the known default `changeme!` password — but it doesn't help escalate locally (no matching system user), and trying it for `root` fails:

![su root with changeme fails](/assets/img/htb-sau-writeups/14-su-root-fail.png)

### sudo rights

```bash
sudo -l
```

![sudo -l output](/assets/img/htb-sau-writeups/15-sudo-l.png)

`puma` can run `/usr/bin/systemctl status trail.service` as root, with no password required.

Searching the filesystem for `trail.service` doesn't surface anything directly useful to tamper with, but `systemctl status` itself is a known escalation vector when paired with an outdated `systemd`/`less`:

```bash
systemctl --version
```

![Vulnerable systemd version](/assets/img/htb-sau-writeups/16-systemd-version.png)

### systemctl status / less pager escape (GTFOBins)

A `systemd` version before 247 can let a sudo-permitted `systemctl status` command launch `less` as a pager when the output is long enough to require paging. Once inside `less` with root privileges, a shell can be spawned from the pager itself:

```bash
sudo /usr/bin/systemctl status trail.service
```

Then, inside the pager:

```
!bash
```

![Root shell obtained](/assets/img/htb-sau-writeups/17-root-shell.png)

`id` confirms `uid=0(root) gid=0(root) groups=0(root)` — root access obtained, and `root.txt` is readable from `/root`.

## Flags

- User: `HTB{REDACTED}`
- Root: `HTB{REDACTED}`

## Takeaways

- **SSRF via forwarding services** (request-baskets) can be used to pivot into services that are only meant to be reachable from localhost — network segmentation by firewall alone isn't enough if a forwarding proxy sits on the edge.
- **Unsanitized input passed to a shell** (Maltrail logging a raw username through `subprocess.check_output()`) is a classic unauthenticated RCE pattern; any user-controlled value reaching a shell call must be strictly validated or passed as an argument list, never string-interpolated.
- **Sudo rules around `systemctl status`** are not as harmless as they look: an outdated systemd/less combination turns a "read-only" status command into a full privilege escalation path (GTFOBins-documented). Keeping systemd patched and restricting sudo to specific unit names/flags reduces this risk.
