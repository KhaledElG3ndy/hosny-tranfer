# RESTORE — Hosny Odoo 19 on a fresh server

A complete, self-contained runbook. It assumes **no prior knowledge** of the source server.
Everything you need is either in this repository or in the release assets it points to.

Work top to bottom. Do not skip §0.

---

## §0 — STOP. Check the OS first.

```bash
lsb_release -a; python3 --version
```

**You must be on Ubuntu 22.04 LTS (jammy) with Python 3.10.**

| Result | Action |
|---|---|
| Ubuntu 22.04, Python 3.10.x | Continue to §1. |
| Ubuntu 24.04 (Python 3.12) | **STOP. Rebuild this server as 22.04.** Do not continue. |
| Anything else | **STOP.** Get a 22.04 host. |

### Why this is not negotiable

This deployment pins dependency versions that **cannot compile on Python 3.12**:

| Package | Pinned | Fails on 3.12 because |
|---|---|---|
| `gevent` | 21.8.0 | bundled Cython C sources predate 3.12; build aborts |
| `greenlet` | 1.1.2 | uses removed CPython frame-object internals |
| `lxml` | 4.8.0 | predates 3.12 libxml2 binding changes |
| `Pillow` | 9.0.1 | pre-3.12 C API usage |

"Just upgrade the pins" is not a safe substitute: Odoo 19 and 60 custom modules were tested
against these exact versions, and `gevent`/`greenlet` govern the live websocket worker that
the POS depends on. **Match the platform; don't fight it.**

Also confirm you have room and the right database engine available:

```bash
df -h /            # need >= 5 GB free for artifacts + restore
```

---

## §1 — What you are restoring

| | |
|---|---|
| Application | Odoo **19.0**, installed **from source** into a venv (not deb, not docker) |
| Database | **`hosny`** on **PostgreSQL 14**, owner role `odoo19` |
| Filestore | `/opt/odoo19-data/filestore/hosny` — 1,524 files, 562 MB |
| Custom code | **60 custom modules** across 3 addons directories |
| Odoo core | **PATCHED — 328 files ahead of upstream.** A vanilla `git clone` of odoo/19.0 **will not work.** |
| Service | `odoo19.service`, running as user `odoo19`, listening on `127.0.0.1:8069` + `:8072` |

Target layout, identical to source (the config hardcodes these paths — keep them):

```
/opt/odoo19/odoo            <- patched Odoo core (from odoo-core.tar.gz)
/opt/odoo19/venv            <- Python 3.10 virtualenv
/opt/Hosney-Pos/addons      <- custom addons  }
/opt/Hosney-Pos/custom_addons <- custom addons } from addons.tar.gz
/opt/custom-addons          <- custom addons  }
/opt/odoo19-data            <- data_dir (filestore + sessions)
/etc/odoo19.conf            <- config
/etc/systemd/system/odoo19.service
```

---

## §2 — Install prerequisites

```bash
sudo apt update
sudo apt install -y \
  python3.10 python3.10-venv python3.10-dev python3-pip \
  postgresql-14 postgresql-client-14 \
  build-essential libpq-dev libxml2-dev libxslt1-dev libzip-dev \
  libsasl2-dev libldap2-dev libssl-dev libjpeg-dev zlib1g-dev \
  libfreetype6-dev liblcms2-dev libwebp-dev libharfbuzz-dev libfribidi-dev \
  fontconfig git curl gnupg
```

Confirm PostgreSQL is **14**:

```bash
psql --version          # expect: psql (PostgreSQL) 14.x
pg_lsclusters           # expect cluster 14/main online on 5432
```

If `apt` gave you PostgreSQL 16 (some images ship it), install 14 explicitly from PGDG and
make 14 the running cluster before continuing. `dblink` ships inside the `postgresql-14`
package — no separate `postgresql-contrib` install is needed.

### Node + rtlcss (required — Arabic/RTL depends on it)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g rtlcss@4.3.0

node --version     # expect v20.19.x  (source ran 20.19.6)
npm --version      # expect 10.8.x    (source ran 10.8.2)
rtlcss --version   # expect 4.3.0
```

Without `rtlcss`, Odoo silently fails to compile right-to-left stylesheets and the Arabic
interface renders left-to-right.

---
## §3 — Download the release assets

All six assets are **GPG symmetrically encrypted (AES256)**. The passphrase was given to you
out-of-band; it is **not** in this repository and must never be committed here.

```bash
sudo mkdir -p /opt/restore && cd /opt/restore

# Option A — gh CLI (authenticate first: gh auth login)
gh release download migrate-2026-08-27 --repo KhaledElG3ndy/hosny-tranfer

# Option B — plain curl, no auth needed (this repo is public)
BASE=https://github.com/KhaledElG3ndy/hosny-tranfer/releases/download/migrate-2026-08-27
for f in db.dump.gpg filestore.tar.gz.gpg addons.tar.gz.gpg \
         odoo-core.tar.gz.gpg fonts.tar.gz.gpg \
         wkhtmltox_0.12.6.1-3.jammy_amd64.deb.gpg; do
  curl -fL -o "$f" "$BASE/$f"
done

ls -la
```

### If an asset was split

No asset in this release exceeds 1.9 GB, so **nothing was split** and you can skip this. If a
future re-package ships `*.part-aa`, `*.part-ab`, … reassemble **before** decrypting:

```bash
cat filestore.tar.gz.gpg.part-* > filestore.tar.gz.gpg
```

Verify the reassembled file's size and checksum against MANIFEST.md before going on.

---

## §4 — Verify checksums, then decrypt

### 4a. Verify what you downloaded

```bash
cd /opt/restore
cat > SHA256SUMS.enc <<'EOF'
c2d8f39222f272b2cfa12facc1c7d6143324bbc80af12e5ecddc94b6b6c6f8a9  db.dump.gpg
4820e33562126437080a85f9eab670014a72a4f5c74ef0fb2a6643950e1e76e8  filestore.tar.gz.gpg
65898d9572b2e64e943deb332b932e51287a44e76d5df2ad9a21c72161bfa7a5  addons.tar.gz.gpg
d84f9e35a7807c9c7af443099963e15065da2131f38835379c7e50b244bc4992  odoo-core.tar.gz.gpg
e0343327c23f651290c1e16cda256ec98cb35de1db6d826f6f2d7a9fdfd3df9c  fonts.tar.gz.gpg
b316bc0eed56203565075189d389e55e1045d6ec3dbf7cd3a35fa4a6432a89d5  wkhtmltox_0.12.6.1-3.jammy_amd64.deb.gpg
EOF
sha256sum -c SHA256SUMS.enc
```

Every line must say `OK`. A `FAILED` line means a truncated or corrupted download —
re-download that file. Do not proceed past a failure.

### 4b. Decrypt

Put the passphrase in a root-only file so it never lands in your shell history:

```bash
sudo sh -c 'umask 077; printf "%s" "PASTE_THE_PASSPHRASE_HERE" > /root/.migpass'
sudo chmod 600 /root/.migpass

cd /opt/restore
for f in *.gpg; do
  sudo gpg -d --batch --quiet --passphrase-file /root/.migpass "$f" > "${f%.gpg}"
done
```

### 4c. Verify decryption produced the right plaintext

This is the check that proves the passphrase and the transfer were both correct:

```bash
cd /opt/restore
cat > SHA256SUMS.plain <<'EOF'
ad99f851628c2865570641c2022aa72dd74e4d617625aa3e12923393a985e556  db.dump
bf73106331ba3fb1dfe8c234b6651e57285be70108db1d70b2a3a5ae34000f5b  filestore.tar.gz
c1f6088257c79bf15fec7e673d463d367410894eee54feec7a2b3766beac90a9  addons.tar.gz
7c7f86dc60ab13310547587725bc073f3cc8e54eab36853632008ea136f68079  odoo-core.tar.gz
7c279bfef3a03722904a74145f183bb64e3b5b55ae9c5e481f1fdbf692a947d4  fonts.tar.gz
4f723b2691ad8638a9df960e0421d346d7315083e3583a334f33362280ddba15  wkhtmltox_0.12.6.1-3.jammy_amd64.deb
EOF
sha256sum -c SHA256SUMS.plain
```

All six must say `OK`. If they do, the artifacts are byte-identical to what left the source
server. **Delete `/root/.migpass` once you are done restoring.**

---

## §5 — Create the system user and directories

```bash
sudo useradd -m -d /opt/odoo19 -U -r -s /usr/sbin/nologin odoo19 2>/dev/null || \
  echo "user odoo19 already exists — continuing"

sudo mkdir -p /opt/odoo19 /opt/odoo19-data /opt/Hosney-Pos /opt/custom-addons
sudo chown -R odoo19:odoo19 /opt/odoo19 /opt/odoo19-data
```

The uid/gid need not match the source (source used 118/127); ownership is set by name below.

---

## §6 — Restore the Odoo core and custom addons

### 6a. Patched core

> The core in `odoo-core.tar.gz` is **328 files / +59,251 lines ahead of upstream Odoo 19.0**.
> It contains 8 vendor modules added into `addons/` (`om_account_accountant`,
> `om_account_asset`, `om_account_budget`, `om_account_daily_reports`, `om_account_followup`,
> `om_fiscal_year`, `om_recurring_payments`, `accounting_pdf_reports`) and in-place patches to
> `account`, `point_of_sale`, and `odoo/addons/base`.
> **Do not substitute a fresh `git clone` of odoo/odoo — the install will break.**

```bash
sudo tar xzf /opt/restore/odoo-core.tar.gz -C /opt/odoo19
sudo chown -R odoo19:odoo19 /opt/odoo19/odoo
ls /opt/odoo19/odoo/odoo-bin        # must exist
```

The tarball includes `.git`, so branch state is preserved. Confirm:

```bash
sudo -u odoo19 git -C /opt/odoo19/odoo rev-parse HEAD
#   expect 68e8a25fe0f3b9b7574fbe60a00fd59258451b53
sudo -u odoo19 git -C /opt/odoo19/odoo status --short
#   expect exactly one modified file:
#     M addons/web/static/src/core/utils/numbers.js
```

That one modified file is **intentional** — it is uncommitted production work, already applied
in the tarball. `config/patches/01-core-web-numbers-js.patch` is the same change kept for
auditability. Do not revert it.

### 6b. Custom addons

```bash
sudo tar xzf /opt/restore/addons.tar.gz -C /opt
sudo chown -R odoo19:odoo19 /opt/Hosney-Pos /opt/custom-addons

find /opt/Hosney-Pos/addons /opt/Hosney-Pos/custom_addons /opt/custom-addons \
     -maxdepth 2 -name __manifest__.py | wc -l      # expect 61
```

61 modules: the 60 in this repo's `/addons/` tree plus `bi_hr_payroll`, which is OPL-1
proprietary and therefore ships **only** inside the encrypted tarball, not as public source.

The `/addons/` directory in this repo is the same code as plaintext, for review and diffing.
The tarball is authoritative for the restore.

### 6c. Python virtualenv

```bash
sudo -u odoo19 python3.10 -m venv /opt/odoo19/venv
sudo -u odoo19 /opt/odoo19/venv/bin/python -m pip install --upgrade pip wheel setuptools
sudo -u odoo19 /opt/odoo19/venv/bin/python -m pip install -r /path/to/this/repo/requirements.txt
```

Expect **65 packages**. If `gevent`, `greenlet`, `lxml`, or `Pillow` fail to build, you are on
the wrong Python — return to §0.

> Note: on the source host `/opt/odoo19/venv/bin/pip` was not executable, so always invoke pip
> as `python -m pip`.

---
## §7 — Restore the database

### 7a. Create the role

```bash
sudo -u postgres psql -c "CREATE ROLE odoo19 LOGIN SUPERUSER CREATEDB CREATEROLE PASSWORD 'CHOOSE_A_STRONG_PASSWORD';"
```

Pick a real password now and remember it — it goes into `db_password` in §9. **Do not reuse
the source value** (see §11).

### 7b. Create the database with the exact locale

Locale matters: text index ordering and `ORDER BY` results change if collation differs, which
silently corrupts report ordering and search behaviour.

```bash
sudo -u postgres createdb \
  -E UTF8 \
  --lc-collate=C.UTF-8 \
  --lc-ctype=C.UTF-8 \
  -T template0 \
  -O odoo19 \
  hosny
```

`-T template0` is required — you cannot set a locale that differs from `template1` otherwise.

Verify before restoring:

```bash
sudo -u postgres psql -tAc \
  "select datname, pg_get_userbyid(datdba), pg_encoding_to_char(encoding), datcollate, datctype
   from pg_database where datname='hosny';"
# expect: hosny|odoo19|UTF8|C.UTF-8|C.UTF-8
```

If the collation is wrong, `dropdb hosny` and redo it — do not restore into it.

### 7c. Create the dblink extension

The source database uses `dblink`. The dump contains a `CREATE EXTENSION`, but create it
up front so ownership is clean:

```bash
sudo -u postgres psql -d hosny -c "CREATE EXTENSION IF NOT EXISTS dblink;"
sudo -u postgres psql -d hosny -c "\dx"
# expect: dblink 1.2, plpgsql 1.0
```

### 7d. Restore

```bash
sudo -u postgres pg_restore \
  --no-owner --role=odoo19 \
  -d hosny \
  -j 4 \
  /opt/restore/db.dump
```

`--no-owner --role=odoo19` makes every object end up owned by `odoo19` regardless of the
source's internal ownership records.

**About warnings:** `pg_restore` may print `WARNING: errors ignored on restore` or complain
that the `dblink` extension already exists. Those are expected and harmless. What is *not*
acceptable is an error mentioning a missing table, a failed constraint, or a failed index —
if you see one, drop the database and start §7 again.

Confirm ownership landed correctly:

```bash
sudo -u postgres psql -d hosny -tAc \
  "select count(*) from pg_tables where schemaname='public' and tableowner<>'odoo19';"
# expect 0
```

---

## §8 — Restore the filestore

```bash
sudo mkdir -p /opt/odoo19-data/filestore
sudo tar xzf /opt/restore/filestore.tar.gz -C /opt/odoo19-data/filestore
sudo chown -R odoo19:odoo19 /opt/odoo19-data
sudo chmod -R u=rwX,g=rX,o= /opt/odoo19-data/filestore/hosny
```

The tarball is rooted at `hosny/`, so this produces `/opt/odoo19-data/filestore/hosny`.
Confirm the path and count:

```bash
ls -d /opt/odoo19-data/filestore/hosny
find /opt/odoo19-data/filestore/hosny -type f | wc -l     # expect 1524
```

Full verification against the database happens in §12.

---

## §9 — Configuration and service

### 9a. odoo.conf

```bash
sudo cp config/odoo19.conf /etc/odoo19.conf
sudo chown root:root /etc/odoo19.conf
sudo chmod 644 /etc/odoo19.conf
sudo nano /etc/odoo19.conf
```

The shipped file contains **two `__REPLACE_ME__` placeholders that you must fill in before the
service will work**:

| Key | What to set it to |
|---|---|
| `admin_passwd` | A new, strong master password. This gates database management operations. |
| `db_password` | Exactly the password you gave the `odoo19` role in §7a. |

```bash
grep -n "__REPLACE_ME__" /etc/odoo19.conf      # must return nothing when you are done
```

The config is already scoped to this migration: `db_name = hosny` and `dbfilter = ^hosny$`,
so only the production database is served. `list_db = False` hides the database selector.

### 9b. systemd unit

```bash
sudo cp config/odoo19.service /etc/systemd/system/odoo19.service
sudo systemctl daemon-reload
sudo systemctl enable odoo19
```

Unit runs `ExecStart=/opt/odoo19/venv/bin/python /opt/odoo19/odoo/odoo-bin -c /etc/odoo19.conf`
as `User=odoo19`, with `Restart=always`.

Create the log file the config points at:

```bash
sudo touch /var/log/odoo19.log
sudo chown odoo19:odoo19 /var/log/odoo19.log
```

---

## §10 — Fonts and wkhtmltopdf

### 10a. Arabic fonts

11 TTFs that **no apt package provides**. PDF reports and the Arabic UI depend on them.

```bash
sudo tar xzf /opt/restore/fonts.tar.gz -C /usr/share/fonts/truetype
sudo chown -R root:root /usr/share/fonts/truetype/arcand /usr/share/fonts/truetype/cairo
sudo fc-cache -fv

fc-list | grep -icE "arcand|cairo/Cairo"     # expect 11
```

Do not verify with `fc-list | grep -i arab` — only 2 of the 11 families have "Arabic" in the
name (the rest are Cairo, Tajawal, Almarai, Changa, El Messiri, Readex Pro), so that grep
reports 2 and looks like a failure when everything is fine.

### 10b. wkhtmltopdf — patched Qt build

```bash
sudo apt install -y /opt/restore/wkhtmltox_0.12.6.1-3.jammy_amd64.deb
wkhtmltopdf --version
# expect: wkhtmltopdf 0.12.6.1 (with patched qt)
```

> **`apt install wkhtmltopdf` is NOT a substitute.** The distro package is built against
> unpatched Qt and cannot render headers, footers, or paged Arabic content correctly. If the
> version string does not say **"with patched qt"**, your PDF reports will be wrong. The
> shipped `.deb` is byte-identical to
> `https://github.com/wkhtmltopdf/packaging/releases/download/0.12.6.1-3/wkhtmltox_0.12.6.1-3.jammy_amd64.deb`.

---

## §11 — Start the service

```bash
sudo systemctl start odoo19
sleep 10
sudo systemctl status odoo19 --no-pager
curl -I http://127.0.0.1:8069/web/login
```

Expected: unit `active (running)` with ~7 processes (4 workers, gevent, cron, master), and
`HTTP/1.0 303 SEE OTHER` from the curl (a redirect is correct here — `list_db=False` sends
anonymous requests onward). Watch the log on first boot:

```bash
sudo tail -f /var/log/odoo19.log
```

### Change the credentials — do not carry the source values over

The source server ran with `admin_passwd = admin` and `db_password = odoo19`. **Both are
unacceptable.** They are trivially guessable, and `admin_passwd` gates database
create/drop/backup operations over HTTP. Set strong values in §7a and §9a and never restore
the originals. If you have already started with weak values, change them now and restart.

---
## §12 — Verification

Run every check. Source-side values come from MANIFEST.md, captured while the source service
was stopped, so they correspond exactly to `db.dump`.

**Stop Odoo first** so background jobs cannot change counts mid-check:

```bash
sudo systemctl stop odoo19
```

### 12a. Module and schema totals

```bash
sudo -u postgres psql -d hosny -tAc "select count(*) from ir_module_module where state='installed';"
# expect 212
sudo -u postgres psql -d hosny -tAc "select count(*) from ir_module_module;"
# expect 817
sudo -u postgres psql -d hosny -tAc "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';"
# expect 894
```

Diff the module list exactly:

```bash
sudo -u postgres psql -d hosny -X -q -At -F$'\t' \
  -c "select name, coalesce(latest_version,'') from ir_module_module where state='installed' order by name;" \
  > /tmp/installed_modules_target.tsv

diff /tmp/installed_modules_target.tsv config/verification/installed_modules.tsv \
  && echo "MODULES IDENTICAL"
```

### 12b. Per-table row counts — all 894 tables

Regenerate with the same `query_to_xml` method used on the source, then diff:

```bash
sudo -u postgres psql -d hosny -X -q -At -F$'\t' -c "
SELECT table_name,
       (xpath('/row/cnt/text()', xml_count))[1]::text::bigint AS row_count
FROM (
  SELECT table_name,
         query_to_xml(format('select count(*) as cnt from %I.%I', table_schema, table_name),
                      false, true, '') AS xml_count
  FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
) t
ORDER BY table_name;" > /tmp/table_counts_target.tsv

wc -l /tmp/table_counts_target.tsv          # expect 894

diff <(sort /tmp/table_counts_target.tsv) <(sort config/verification/table_counts.tsv) \
  && echo "ALL 894 TABLE COUNTS IDENTICAL"
```

`diff` must produce **no output**. Any line means rows were lost or added — investigate before
letting users in. Total across all tables should be **106,714**:

```bash
awk -F'\t' '{s+=$2} END{print s}' /tmp/table_counts_target.tsv     # expect 106714
```

Spot anchors if you want a quick read: `ir_model_data` 34,526 · `ir_model_fields` 15,194 ·
`mail_message` 3,545 · `ir_attachment` 3,103 · `res_partner` 408 · `product_template` 503 ·
`stock_move` 752 · `pos_order` 20 · `account_move` 19 · `res_users` 8.

### 12c. Attachments vs filestore — read this carefully

```bash
sudo -u postgres psql -d hosny -tAc "select count(*) from ir_attachment;"
# expect 3103

sudo -u postgres psql -d hosny -tAc \
  "select count(*) from ir_attachment where store_fname is not null and store_fname <> '';"
# expect 3088

sudo -u postgres psql -d hosny -tAc \
  "select count(distinct store_fname) from ir_attachment where store_fname is not null and store_fname <> '';"
# expect 1382

sudo -u postgres psql -d hosny -tAc "select count(*) from ir_attachment where db_datas is not null;"
# expect 0

find /opt/odoo19-data/filestore/hosny -type f | wc -l
# expect 1524
```

> **Compare the file count against 1,382 — the *distinct* `store_fname` — not against 3,088
> and not against 1,524.** Odoo stores attachments by content hash, so many rows share one
> file; that is why 3,088 rows occupy 1,382 files. The remaining 1,524 − 1,382 = **142 files
> are unreferenced orphans** left by deleted attachments. They are expected and were carried
> over deliberately. **1,524 files on disk with 1,382 distinct names is a correct restore.**

The check that actually matters is that **no referenced file is missing**:

```bash
sudo -u postgres psql -d hosny -X -q -At \
  -c "select distinct store_fname from ir_attachment where store_fname is not null and store_fname <> '';" \
  | while read -r f; do
      [ -f "/opt/odoo19-data/filestore/hosny/$f" ] || echo "MISSING: $f"
    done | tee /tmp/missing_files.txt

wc -l < /tmp/missing_files.txt      # expect 0
```

Zero missing files means every attachment the database references is present on disk. That is
the pass condition.

### 12d. Application-level smoke test

```bash
sudo systemctl start odoo19
sleep 10
curl -I http://127.0.0.1:8069/web/login          # expect HTTP/1.0 303
sudo grep -iE "error|critical|traceback" /var/log/odoo19.log | tail -20
```

Then log in through a browser and confirm, at minimum:

- POS opens and loads products (this exercises the patched `point_of_sale` core)
- An Arabic PDF report renders with correct glyphs and right-to-left layout
  (this exercises wkhtmltopdf's patched Qt **and** the fonts from §10a)
- The backend UI renders themed (this exercises the `muk_web_*` and `hosny_backend_theme` modules)

If Arabic text renders as boxes or reversed, revisit §10 — that is a fonts/wkhtmltopdf
problem, not a data problem.

---

## §13 — Post-restore

### 13a. nginx and TLS

The source edge was **two-tier**, which is the easiest part to get wrong:

1. A `stream {}` block on public **:443** does SNI preread and routes
   `*.pos.telnova.net` → `127.0.0.1:8443`, **everything else → `127.0.0.1:8444`**.
2. The Odoo vhost listens on **`127.0.0.1:8444`**, *not* on 443.

```bash
sudo apt install -y nginx
sudo cp config/nginx/hosny19.telnovapos.com.conf /etc/nginx/conf.d/
# append the stream block into /etc/nginx/nginx.conf at top level (NOT inside http{}):
cat config/nginx/nginx-stream-sni-dispatch.conf
sudo nginx -t && sudo systemctl reload nginx
```

Include `00-pos-wildcard.conf` only if you are also migrating the Traefik-backed POS stack it
proxies to; otherwise it will fail to find an upstream on `:8081`.

**If this server does not sit behind the same two-tier edge**, simplify: change the Odoo vhost
to `listen 443 ssl;` and drop the stream block entirely. Keep `proxy_mode = True` in
`odoo.conf` and keep the `X-Forwarded-*` headers either way.

Certificates are **not** in this repo. Reissue after DNS points at the new server:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d hosny19.telnovapos.com
```

### 13b. Re-establish backups

`config/backup.sh` is the source host's backup script (dump + filestore + GPG). It prompts
interactively for a passphrase and embeds no secret.

```bash
sudo mkdir -p /opt/hosnyDB-backup/archives
sudo cp config/backup.sh /opt/hosnyDB-backup/backup.sh
sudo chmod +x /opt/hosnyDB-backup/backup.sh
```

Review its paths before the first run, then schedule it. **The source server had no Odoo
backup cron at all** — only an unrelated Frappe job — so set one up rather than assuming one
carried over.

### 13c. Clean up

```bash
sudo shred -u /root/.migpass
sudo rm -rf /opt/restore          # once §12 passes
```

The decrypted artifacts in `/opt/restore` include a full production database dump. Remove
them once the restore is verified.

---

## §14 — Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `gevent`/`greenlet`/`lxml`/`Pillow` fail to build | Python 3.12 | You are on 24.04. Rebuild on 22.04 — §0. |
| Odoo starts, then exits immediately | `__REPLACE_ME__` still in `/etc/odoo19.conf`, or `db_password` ≠ the role's password | §9a |
| `FATAL: role "odoo19" does not exist` | Role never created | §7a |
| `database "hosny" does not exist` | Restored under a different name | Name must be exactly `hosny` — `dbfilter = ^hosny$` |
| Login page 500s; log shows a missing module | Addons extracted to the wrong path | Paths in `addons_path` are absolute — §6b |
| Arabic renders as boxes / left-to-right in PDFs | Fonts missing or unpatched wkhtmltopdf | §10a, §10b |
| Arabic UI renders left-to-right in the browser | `rtlcss` missing | §2 |
| POS behaves oddly / products don't load | Vanilla core used instead of the patched tarball | §6a — `rev-parse HEAD` must be `68e8a25f` |
| Reports sort strangely; search results misordered | Wrong DB collation | `datcollate` must be `C.UTF-8` — recreate per §7b |
| `pg_restore` warns the `dblink` extension exists | Expected — you created it in §7c | Ignore |
| Row counts differ in §12b | Restore incomplete, or Odoo ran and wrote before you checked | Stop Odoo, drop DB, redo §7 |

### Getting help from the artifacts

MANIFEST.md records the complete source-side state: every installed module with its version,
all 894 table counts, the exact core commit, and both plaintext and encrypted checksums for
every asset. If something looks wrong, compare against it before changing anything.
