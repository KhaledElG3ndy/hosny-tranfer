# MANIFEST — Hosny Odoo 19 Migration

Machine-generated inventory of the **source** server, captured at package time.
Everything here is what the **target** server must reproduce.

> **This file is public.** It intentionally contains no passwords, no customer or
> employee data, and no sample rows — only structural facts, table names, and counts.
> Real credentials were printed to the operator's terminal only and are **not** in this repo.

| | |
|---|---|
| **Release tag** | `migrate-2026-08-27` |
| **Packaged (UTC)** | 2026-08-27 22:22–22:27 |
| **Source hostname** | `srv1198553` |
| **Source OS** | Ubuntu 22.04.5 LTS (jammy), kernel 5.15.0-185-generic, x86_64 |
| **Database migrated** | `hosny` (only — see *Scope* below) |
| **Source downtime** | 2 min 43 s (22:22:54 → 22:25:37 UTC) |

## Scope

Only the production database **`hosny`** is migrated. The source cluster also held
18 other databases (`hosny_final`, `odoo17_prod`, `odoo19_prod`, `odoo`, `odoo19`,
and 14 `hosny_*_test_*` / `pos_*_test_*` scratch databases). All were deliberately
excluded. `hosny_final` contained zero POS orders and zero journal entries.

## Install profile

| Item | Value |
|---|---|
| Odoo version | **19.0** (`version_info = (19, 0, 0, FINAL, 0, '')`) |
| Install method | **source checkout + venv** (not deb, not docker) |
| Odoo root | `/opt/odoo19/odoo` |
| odoo-bin | `/opt/odoo19/odoo/odoo-bin` |
| venv | `/opt/odoo19/venv` (Python 3.10.12) |
| Config file | `/etc/odoo19.conf` |
| systemd unit | `/etc/systemd/system/odoo19.service` |
| Service name | `odoo19.service` |
| System user/group | `odoo19` / `odoo19` (uid 118, gid 127, shell `/usr/sbin/nologin`, home `/opt/odoo19`) |
| data_dir | `/opt/odoo19-data` |
| Log file | `/var/log/odoo19.log` |
| Listen | `127.0.0.1:8069` (http), `127.0.0.1:8072` (gevent/websocket) |
| Workers | 4 + 1 cron thread, `proxy_mode = True` |

Docker is present on the source host but runs **no Odoo container**; `/opt/docker/odoo.conf`
and `/opt/odoo19.conf` are stale leftovers and were ignored.

## PostgreSQL

| Item | Value |
|---|---|
| Version | **PostgreSQL 14.24** (Ubuntu 14.24-0ubuntu0.22.04.1) |
| Cluster | `14/main`, port 5432, local socket |
| Database | `hosny` |
| Owner role | `odoo19` (SUPERUSER, CREATEROLE, CREATEDB) |
| Encoding | `UTF8` |
| Collate / Ctype | **`C.UTF-8` / `C.UTF-8`** — must match on target or index ordering differs |
| Extensions | `plpgsql`, **`dblink`** (ships in the `postgresql-14` package) |
| Size on source | 136.7 MB (143,379,803 bytes) |
| Tables in `public` | **894** |

## Filestore

| Item | Value |
|---|---|
| Path | `/opt/odoo19-data/filestore/hosny` |
| Size | 562.3 MB (589,627,117 bytes) |
| File count | **1,524** |
| Owner | `odoo19:odoo19` |

## addons_path

Verbatim from the source `odoo.conf` (unchanged on target — keep these paths):

```
addons_path = /opt/odoo19/odoo/addons,/opt/Hosney-Pos/addons,/opt/Hosney-Pos/custom_addons,/opt/custom-addons
```

| Path | Origin | Installed modules from it | Ships as |
|---|---|---|---|
| `/opt/odoo19/odoo/addons` | Odoo core — **patched** | 151 | `odoo-core.tar.gz.gpg` |
| `/opt/odoo19/odoo/odoo/addons` | Odoo core — **patched** (`base`) | 1 | `odoo-core.tar.gz.gpg` |
| `/opt/Hosney-Pos/addons` | custom | 26 | `addons.tar.gz.gpg` + `/addons/` |
| `/opt/Hosney-Pos/custom_addons` | custom | 28 | `addons.tar.gz.gpg` + `/addons/` |
| `/opt/custom-addons` | custom | 6 | `addons.tar.gz.gpg` + `/addons/` |

**212 modules installed; 60 of them are custom.** All 212 were verified to resolve to a
directory containing `__manifest__.py` on the source host — zero missing sources.

### Stale directories excluded from the addons tarball

These 8 directories sit in `addons_path` but contain **only** `__pycache__`/`.pyc` remnants
with no `__manifest__.py`. Odoo ignores them. They were deliberately excluded:

`custom_ar_translation`, `l10n_es_modelo130`, `l10n_es_pos_tbai`, `om_account_asset`,
`pos_right_panel`, `pos_right_shortcuts`, `web`, `web_editor` (all under `/opt/Hosney-Pos/addons`).

Note: `web` and `web_editor` here are **not** core overrides — they hold only compiled
bytecode. The installed `om_account_asset` is a different copy that lives in core addons.

### Proprietary module — not in `/addons/`

`bi_hr_payroll` is licensed **OPL-1 (Odoo Proprietary License)**, which forbids
redistribution. It is therefore **excluded from the plaintext `/addons/` tree** in this
public repo. It **is** present inside the encrypted `addons.tar.gz.gpg`, so the restore is
complete. Every other custom module is LGPL-3 (`pos_hide_product_image_toggle` declares no
license and is treated as in-house).

- `/addons/` in this repo: **60 modules**
- `addons.tar.gz.gpg`: **61 modules** (the 60 above + `bi_hr_payroll`)

## Odoo core is PATCHED — do not use a vanilla clone

The source core is **not** upstream Odoo 19. Against upstream `origin/19.0` it differs by
**328 files / +59,251 lines**.

| Item | Value |
|---|---|
| Local branch | `odoo-core-19-local` |
| Local commit | `68e8a25fe0f3b9b7574fbe60a00fd59258451b53` |
| Upstream base | `7db43b6d23ac3156723f05c7e9ac2825cdebcff3` (2026-05-17) |
| Documented fallback remote | `https://github.com/TelNova2025/odoo19-Hosney.git`, branch `odoo-core-19-local` |

**The authoritative copy is `odoo-core.tar.gz.gpg`**, which contains the full working tree
*including its `.git` directory*, so branch state and history are preserved. The remote above
is recorded only as a documented fallback; the restore does **not** depend on it.

**8 vendor modules added into core `addons/`** (all installed in production):
`accounting_pdf_reports`, `om_account_accountant`, `om_account_asset`, `om_account_budget`,
`om_account_daily_reports`, `om_account_followup`, `om_fiscal_year`, `om_recurring_payments`

**3 upstream modules patched in place:** `account`, `point_of_sale`, `odoo/addons/base`
(`ir_module.py`, `res_lang.py`, `res_users.py`).

### Uncommitted work — shipped as patches

Two sets of changes existed only in working trees, in no commit anywhere. Both are captured
in `config/patches/` and are **already baked into** the tarballs (the tarballs were made from
the live working trees). The patch files exist for auditability and for re-applying onto a
clean checkout.

| Patch | Covers |
|---|---|
| `config/patches/01-core-web-numbers-js.patch` | `addons/web/static/src/core/utils/numbers.js` (+8/−4) in the core repo |
| `config/patches/02-custom-addons-uncommitted.patch` | 14 files (+628/−61) across `hosny_pos_controls`, `hosny_stock_report_quant_sync`, `pos_modern_ui` |

## Runtime dependencies

### Python — 3.10 is mandatory

Source runs **Python 3.10.12** (system interpreter; the venv symlinks `/usr/bin/python3`).
`requirements.txt` in this repo is a verbatim `pip freeze` of the source venv (**65 packages**).

Pinned versions that **will not build on Python 3.12**: `gevent==21.8.0`,
`greenlet==1.1.2`, `lxml==4.8.0`, `Pillow==9.0.1`. This is why the target must be
Ubuntu 22.04, whose system Python is 3.10. See RESTORE.md §0.

### Node / RTL toolchain — required

| Tool | Version | Why |
|---|---|---|
| nodejs | **20.19.6** (`20.19.6-1nodesource1`, NodeSource) | Odoo asset pipeline |
| npm | **10.8.2** | installs `rtlcss` |
| **rtlcss** | **4.3.0** (`/usr/bin/rtlcss`, global npm) | **compiles RTL stylesheets — Arabic UI breaks without it** |

### wkhtmltopdf — patched-Qt build required

| Item | Value |
|---|---|
| Binary | `/usr/local/bin/wkhtmltopdf` |
| Version | **0.12.6.1 (with patched qt)** |
| Package | `wkhtmltox` `1:0.12.6.1-3.jammy` (amd64) |
| Shipped as | `wkhtmltox_0.12.6.1-3.jammy_amd64.deb.gpg` (release asset) |
| Upstream URL | `https://github.com/wkhtmltopdf/packaging/releases/download/0.12.6.1-3/wkhtmltox_0.12.6.1-3.jammy_amd64.deb` |
| Plaintext .deb sha256 | `4f723b2691ad8638a9df960e0421d346d7315083e3583a334f33362280ddba15` |

> **The distro package is NOT a substitute.** `apt install wkhtmltopdf` on Ubuntu 22.04
> installs an unpatched-Qt build that cannot render headers/footers or paged Arabic content
> correctly. Install the `.deb` shipped here (or the identical upstream URL) — nothing else.

### Arabic fonts — not installable via apt

11 TTFs live in two directories that come from **no apt package**, so `apt install` will not
restore them. Shipped as `fonts.tar.gz.gpg`.

| Directory | Fonts |
|---|---|
| `/usr/share/fonts/truetype/arcand` | `Almarai.ttf`, `Changa.ttf`, `ElMessiri.ttf`, `IBMPlexSansArabic.ttf`, `NotoKufiArabic.ttf`, `ReadexPro.ttf`, `Tajawal.ttf` |
| `/usr/share/fonts/truetype/cairo` | `Cairo-400.ttf`, `Cairo-600.ttf`, `Cairo-700.ttf`, `Cairo-900.ttf` |

Only 2 of the 11 match `fc-list | grep -i arab` — the rest have Latin-named families
(Cairo, Tajawal, Almarai, …). Counting by that grep undercounts badly; expect **11**.

### OS build dependencies present on source

`libpq-dev`, `python3-dev`, `libxml2-dev`, `libxslt` runtime, `libsasl2-dev`, `libldap-dev`,
`libjpeg-turbo8-dev`, `fontconfig`, `postgresql-14`, `postgresql-client-14`.

## nginx & TLS

nginx **1.18.0 (Ubuntu)**. The edge is **two-tier**, which is easy to get wrong:

1. A `stream {}` block listens on public **:443**, does SNI preread, and proxies
   `*.pos.telnova.net` → `127.0.0.1:8443`, **everything else → `127.0.0.1:8444`**.
2. The Odoo vhost therefore listens on **`127.0.0.1:8444`**, *not* 443.

Files shipped in `config/nginx/`:

| File | Role |
|---|---|
| `nginx-stream-sni-dispatch.conf` | the `stream {}` SNI dispatcher from `nginx.conf` (append into `nginx.conf`, not `conf.d/`) |
| `hosny19.telnovapos.com.conf` | the Odoo vhost (`:8444`) → upstreams `8069` / `8072` |
| `00-pos-wildcard.conf` | `*.pos.telnova.net` wildcard → Traefik on `:8081` (include only if that stack is also migrated) |

TLS certificates are **not** in this repo (`.gitignore` blocks `*.pem`/`*.key`). Source used
Let's Encrypt at `/etc/letsencrypt/live/hosny19.telnovapos.com/` (expires 2026-10-21) and
`/etc/letsencrypt/live/pos.telnova.net/` (wildcard, expires 2026-10-13). **Reissue with
certbot on the target after DNS points at it.**

## Backup job

`config/backup.sh` is the source host's backup script (from `/opt/hosnyDB-backup/backup.sh`).
It dumps `hosny`, tars the filestore, and GPG-encrypts to a `.tar.zst.gpg`, prompting
interactively for a passphrase (no secret is embedded). Re-establish it on the target.

## Release artifacts

All six assets are attached to release **`migrate-2026-08-27`** of this repository and are
**GPG symmetrically encrypted (AES256)**. No plaintext artifact was ever uploaded; the
plaintext copies were deleted from the source host after a verified decrypt round-trip.

Decrypt with the passphrase supplied to you out-of-band (it is **not** in this repo):

```bash
gpg -d --batch --passphrase-file /root/.migpass <file>.gpg > <file>
```

### Step 1 — verify what you downloaded (encrypted checksums)

| Asset | Bytes | SHA-256 |
|---|---:|---|
| `db.dump.gpg` | 5495289 | `c2d8f39222f272b2cfa12facc1c7d6143324bbc80af12e5ecddc94b6b6c6f8a9` |
| `filestore.tar.gz.gpg` | 282325086 | `4820e33562126437080a85f9eab670014a72a4f5c74ef0fb2a6643950e1e76e8` |
| `addons.tar.gz.gpg` | 39364014 | `65898d9572b2e64e943deb332b932e51287a44e76d5df2ad9a21c72161bfa7a5` |
| `odoo-core.tar.gz.gpg` | 445876689 | `d84f9e35a7807c9c7af443099963e15065da2131f38835379c7e50b244bc4992` |
| `fonts.tar.gz.gpg` | 597972 | `e0343327c23f651290c1e16cda256ec98cb35de1db6d826f6f2d7a9fdfd3df9c` |
| `wkhtmltox_0.12.6.1-3.jammy_amd64.deb.gpg` | 17366993 | `b316bc0eed56203565075189d389e55e1045d6ec3dbf7cd3a35fa4a6432a89d5` |

### Step 2 — verify decryption worked (plaintext checksums)

After decrypting, these must match exactly. A mismatch means a corrupt download or a wrong
passphrase — **stop and re-download** rather than restoring.

| Decrypted file | Bytes | SHA-256 |
|---|---:|---|
| `db.dump` | 11107654 | `ad99f851628c2865570641c2022aa72dd74e4d617625aa3e12923393a985e556` |
| `filestore.tar.gz` | 282324997 | `bf73106331ba3fb1dfe8c234b6651e57285be70108db1d70b2a3a5ae34000f5b` |
| `addons.tar.gz` | 39363928 | `c1f6088257c79bf15fec7e673d463d367410894eee54feec7a2b3766beac90a9` |
| `odoo-core.tar.gz` | 445876600 | `7c7f86dc60ab13310547587725bc073f3cc8e54eab36853632008ea136f68079` |
| `fonts.tar.gz` | 597887 | `7c279bfef3a03722904a74145f183bb64e3b5b55ae9c5e481f1fdbf692a947d4` |
| `wkhtmltox_0.12.6.1-3.jammy_amd64.deb` | 17326782 | `4f723b2691ad8638a9df960e0421d346d7315083e3583a334f33362280ddba15` |

No asset exceeds 1.9 GB, so **none were split**. If a future re-package does exceed it, split
with `split -b 1900M <file> <file>.part-` and reassemble with
`cat <file>.part-* > <file>` before decrypting.

### What each asset contains

| Asset | Contents |
|---|---|
| `db.dump.gpg` | `pg_dump -Fc -Z6` of `hosny`. 18,365 TOC entries, 894 `TABLE DATA` entries, includes the `dblink` extension. |
| `filestore.tar.gz.gpg` | `/opt/odoo19-data/filestore/hosny` — 1,524 files, rooted at `hosny/`. |
| `addons.tar.gz.gpg` | The 3 custom addons dirs, rooted at `Hosney-Pos/addons`, `Hosney-Pos/custom_addons`, `custom-addons`. **61 modules.** Excludes the 8 stale dirs and all `__pycache__`/`*.pyc`. |
| `odoo-core.tar.gz.gpg` | Patched Odoo core, rooted at `odoo/`, **including `.git/`**. 56,712 entries. Excludes `__pycache__` (git-ignored upstream). |
| `fonts.tar.gz.gpg` | `arcand/` and `cairo/` font dirs, rooted for extraction into `/usr/share/fonts/truetype`. 11 TTFs. |
| `wkhtmltox_...deb.gpg` | The exact patched-Qt wkhtmltopdf package installed on source. |

## Verification baselines

Captured on the source host **while `odoo19.service` was stopped**, so the numbers correspond
exactly to `db.dump`. RESTORE.md §8 compares against these.

### Attachments vs filestore

| Metric | Source value | How to check on target |
|---|---:|---|
| `ir_attachment` total rows | **3,103** | `select count(*) from ir_attachment;` |
| rows with a `store_fname` (on disk) | **3,088** | `select count(*) from ir_attachment where store_fname is not null and store_fname <> '';` |
| **distinct `store_fname`** | **1,382** | `select count(distinct store_fname) from ir_attachment where store_fname is not null and store_fname <> '';` |
| rows stored in DB (`db_datas`) | **0** | `select count(*) from ir_attachment where db_datas is not null;` |
| files on disk in filestore | **1,524** | `find /opt/odoo19-data/filestore/hosny -type f \| wc -l` |

> **Compare the filestore file count against 1,382 (distinct `store_fname`), not 3,088 and not
> 1,524.** Multiple `ir_attachment` rows deduplicate onto one file (Odoo stores by content
> hash), which is why 3,088 rows map to 1,382 files. The 1,524 − 1,382 = **142 extra files are
> unreferenced orphans** from deleted attachments; they are expected, harmless, and carried
> over verbatim by the tarball. A target showing 1,524 files and 1,382 distinct names is a
> correct restore.

### Module and schema totals

| Metric | Source value |
|---|---:|
| Modules `state='installed'` | **212** |
| Rows in `ir_module_module` (all states) | **817** |
| Tables in `public` schema | **894** |
| Sum of rows across all 894 tables | **106,714** |

### Key table anchors

| Table | Rows |
|---|---:|
| `ir_model_data` | 34,526 |
| `ir_model_fields` | 15,194 |
| `mrp_bom_line` | 5,313 |
| `ir_model_constraint` | 3,602 |
| `mail_message` | 3,545 |
| `ir_attachment` | 3,103 |
| `ir_ui_view` | 2,527 |
| `res_partner` | 408 |
| `product_template` | 503 |
| `stock_move` | 752 |
| `pos_order` | 20 |
| `account_move` | 19 |
| `account_move_line` | 55 |
| `res_users` | 8 |

### Full per-table row counts (all 894 tables)

Generated with `query_to_xml` so counts are exact, not estimates. The same data is shipped as
a tab-separated file at **`config/verification/table_counts.tsv`** — diff against that file
rather than eyeballing this list. The installed-module list with versions is at
**`config/verification/installed_modules.tsv`** (212 rows).

Regenerate on the target with the identical query in RESTORE.md §8, then:

```bash
diff <(sort table_counts_target.tsv) <(sort config/verification/table_counts.tsv) && echo "IDENTICAL"
```

<details>
<summary>Expand all 894 table counts (<code>table_name</code> ⇥ <code>rows</code>)</summary>

```
Products	0
acc_report_preview_helper	0
account_account	760
account_account_account_balance_report_rel	0
account_account_account_common_account_report_rel	0
account_account_account_merge_wizard_rel	0
account_account_account_report_general_ledger_rel	0
account_account_account_tag	3
account_account_bankbook_report	0
account_account_cashbook_report	0
account_account_daybook_report	0
account_account_financial_report	0
account_account_financial_report_type	17
account_account_res_company_rel	276
account_account_tag	51
account_account_tag_account_move_line_rel	12
account_account_tag_account_tax_repartition_line_rel	54
account_account_tag_product_template_rel	0
account_account_tax_default_rel	0
account_account_type	18
account_accrued_orders_wizard	0
account_aged_trial_balance	0
account_aged_trial_balance_account_journal_rel	0
account_aged_trial_balance_res_partner_category_rel	0
account_aged_trial_balance_res_partner_rel	0
account_analytic_account	3
account_analytic_account_account_common_account_report_rel	0
account_analytic_account_account_report_general_ledger_rel	0
account_analytic_account_mrp_bom_rel	0
account_analytic_account_mrp_production_rel	0
account_analytic_account_mrp_workcenter_rel	0
account_analytic_applicability	0
account_analytic_distribution_model	0
account_analytic_line	42
account_analytic_line_stock_move_rel	0
account_analytic_plan	1
account_asset_asset	0
account_asset_category	12
account_asset_depreciation_line	0
account_automatic_entry_wizard	0
account_automatic_entry_wizard_account_move_line_rel	0
account_autopost_bills_wizard	0
account_balance_report	0
account_balance_report_journal_rel	0
account_balance_report_res_partner_rel	0
account_bank_statement	0
account_bank_statement_ir_attachment_rel	0
account_bank_statement_line	2
account_bankbook_report	0
account_bankbook_report_account_journal_rel	0
account_budget_post	0
account_budget_rel	0
account_cash_flow_report	0
account_cash_flow_report_account_journal_rel	0
account_cash_rounding	0
account_cashbook_report	0
account_cashbook_report_account_journal_rel	0
account_common_account_report	0
account_common_account_report_account_journal_rel	0
account_common_account_report_res_partner_rel	0
account_common_journal_report	0
account_common_journal_report_account_journal_rel	0
account_common_partner_report	0
account_common_partner_report_account_journal_rel	0
account_common_partner_report_res_partner_rel	0
account_common_report	0
account_common_report_account_journal_rel	0
account_daybook_report	0
account_daybook_report_account_journal_rel	0
account_debit_note	0
account_executive_summary_report	0
account_financial_report	23
account_financial_year_op	0
account_fiscal_position	2
account_fiscal_position_account	0
account_fiscal_position_account_tax_rel	34
account_fiscal_position_pos_config_rel	0
account_fiscal_position_res_config_settings_rel	0
account_fiscal_position_res_country_state_rel	0
account_fiscal_year	0
account_full_reconcile	5
account_group	27
account_incoterms	11
account_invoice_transaction_rel	0
account_journal	22
account_journal_account_journal_group_rel	0
account_journal_account_print_journal_rel	0
account_journal_account_reconcile_model_rel	0
account_journal_account_report_partner_ledger_rel	0
account_journal_account_tax_report_wizard_rel	0
account_journal_accounting_report_rel	0
account_journal_group	0
account_journal_tax_zakat_account_rel	0
account_journal_tax_zakat_tag_rel	0
account_journal_tax_zakat_tax_rel	0
account_lock_exception	0
account_merge_wizard	0
account_merge_wizard_line	0
account_move	19
account_move__account_payment	4
account_move_account_move_send_batch_wizard_rel	0
account_move_account_resequence_wizard_rel	0
account_move_debit_move	0
account_move_hosny_purchase_vendor_bill_confirm_rel	0
account_move_line	55
account_move_line_account_tax_rel	12
account_move_purchase_order_rel	4
account_move_reversal	0
account_move_reversal_move	0
account_move_reversal_new_move	0
account_move_send_batch_wizard	0
account_move_send_wizard	0
account_move_send_wizard_res_partner_rel	0
account_move_validate_account_move_rel	0
account_partial_reconcile	6
account_payment	4
account_payment_account_bank_statement_line_rel	0
account_payment_method	2
account_payment_method_line	38
account_payment_register	0
account_payment_register_move_line_rel	0
account_payment_register_withholding_line	0
account_payment_term	10
account_payment_term_line	11
account_payment_withholding_line	0
account_print_journal	0
account_reconcile_model	2
account_reconcile_model_line	0
account_reconcile_model_line_account_tax_rel	0
account_reconcile_model_res_partner_rel	0
account_recurring_template	0
account_report	5
account_report_column	10
account_report_expression	72
account_report_external_value	0
account_report_general_ledger	0
account_report_general_ledger_journal_rel	0
account_report_general_ledger_res_partner_rel	0
account_report_line	43
account_report_partner_ledger	0
account_report_partner_ledger_res_partner_rel	0
account_report_section_rel	0
account_resequence_wizard	0
account_secure_entries_wizard	0
account_setup_bank_manual_config	0
account_tax	29
account_tax_alternatives	1
account_tax_filiation_rel	0
account_tax_group	7
account_tax_pos_order_line_rel	50
account_tax_purchase_order_line_rel	11
account_tax_repartition_line	116
account_tax_report_wizard	0
account_tax_sale_order_line_rel	0
account_trial_balance_analytic_rel	0
accounting_report	0
activity_attachment_rel	0
adjusting_entries__account_move	0
applicant_get_refuse_reason	0
applicant_get_refuse_reason_duplicate_applicants_rel	0
applicant_get_refuse_reason_hr_applicant_rel	0
applicant_get_refuse_reason_ir_attachment_rel	0
applicant_send_mail	0
applicant_send_mail_hr_applicant_rel	0
applicant_send_mail_ir_attachment_rel	0
asset_depreciation_confirmation_wizard	0
asset_modify	0
auth_passkey_key	0
auth_passkey_key_create	0
auth_totp_device	0
auth_totp_rate_limit_log	0
auth_totp_wizard	0
barcode_nomenclature	2
barcode_rule	39
base_automation	0
base_automation_ir_model_fields_rel	0
base_automation_onchange_fields_rel	0
base_document_layout	0
base_enable_profiling_wizard	0
base_geo_provider	2
base_import_import	0
base_import_mapping	126
base_import_module	0
base_language_export	0
base_language_import	0
base_language_install	0
base_module_install_request	0
base_module_install_review	0
base_module_uninstall	0
base_module_uninstall_ir_module_module_rel	0
base_module_update	0
base_module_upgrade	0
base_partner_merge_automatic_wizard	0
base_partner_merge_automatic_wizard_res_partner_rel	0
base_partner_merge_line	0
bill_to_po_wizard	0
bus_bus	5
calendar_alarm	7
calendar_alarm_calendar_event_rel	0
calendar_attendee	0
calendar_event	0
calendar_event_res_partner_rel	0
calendar_event_type	0
calendar_filters	0
calendar_popover_delete_wizard	0
calendar_provider_config	0
calendar_recurrence	0
change_lock_date	0
change_password_own	0
change_password_user	0
change_password_wizard	0
change_production_qty	0
confirm_stock_sms	0
crm_tag	0
crm_team	4
crm_team_member	1
crossovered_budget	0
crossovered_budget_lines	0
decimal_precision	9
digest_digest	1
digest_digest_res_users_rel	5
digest_tip	23
digest_tip_res_users_rel	14
discuss_call_history	0
discuss_channel	23
discuss_channel_hr_department_rel	0
discuss_channel_member	30
discuss_channel_res_groups_rel	2
discuss_channel_rtc_session	0
discuss_gif_favorite	0
discuss_voice_metadata	0
email_template_attachment_rel	0
employee_bank_account_rel	68
employee_category_rel	94
fetchmail_server	0
followup_followup	1
followup_line	3
followup_print	0
followup_sending_results	0
header_footer_quotation_template_rel	0
homework_location_wizard	0
hosny_duplicate_purchase_line_warning	0
hosny_duplicate_purchase_line_warning_purchase_order_line_rel	0
hosny_duplicate_purchase_line_warning_purchase_order_rel	0
hosny_hr_salary_adjustment	3
hosny_hr_work_location_migration_log	78
hosny_packaging_type	21
hosny_payslip_work_entry_rel	28
hosny_purchase_line_packaging_level	15
hosny_purchase_packaging	16
hosny_purchase_packaging_template	70
hosny_purchase_packaging_template_line	100
hosny_purchase_price_history_wizard	0
hosny_purchase_price_history_wizard_line	0
hosny_purchase_return_wizard	0
hosny_purchase_return_wizard_line	0
hosny_purchase_vendor_bill_confirm	0
hosny_salary_adjustment_payslip_rel	0
hosny_warehouse_purchase_receipt_location_rel	5
hr_applicant	0
hr_applicant_category	4
hr_applicant_category_hr_talent_pool_rel	0
hr_applicant_category_talent_pool_add_applicants_rel	0
hr_applicant_hr_applicant_category_rel	0
hr_applicant_hr_skill_rel	0
hr_applicant_hr_talent_pool_rel	0
hr_applicant_job_add_applicants_rel	0
hr_applicant_refuse_reason	6
hr_applicant_res_users_interviewers_rel	0
hr_applicant_skill	0
hr_applicant_talent_pool_add_applicants_rel	0
hr_attendance	263
hr_attendance_overtime_line	41
hr_attendance_overtime_line_hr_attendance_overtime_rule_rel	80
hr_attendance_overtime_rule	2
hr_attendance_overtime_ruleset	1
hr_bank_account_allocation_wizard	0
hr_bank_account_allocation_wizard_line	0
hr_contract_type	12
hr_contribution_register	6
hr_department	27
hr_department_hr_leave_mandatory_day_rel	0
hr_departure_reason	3
hr_departure_wizard	0
hr_departure_wizard_hr_employee_rel	0
hr_employee	97
hr_employee_category	2
hr_employee_cv_wizard	0
hr_employee_group_rel	0
hr_employee_hr_employee_cv_wizard_rel	0
hr_employee_hr_leave_allocation_generate_multi_wizard_rel	0
hr_employee_hr_leave_generate_multi_wizard_rel	0
hr_employee_hr_skill_rel	0
hr_employee_hr_work_entry_regeneration_wizard_rel	0
hr_employee_location	0
hr_employee_skill	0
hr_holidays_cancel_leave	0
hr_holidays_summary_employee	0
hr_job	21
hr_job_extended_interviewer_res_users	0
hr_job_hr_leave_mandatory_day_rel	0
hr_job_hr_recruitment_stage_rel	0
hr_job_hr_skill_rel	0
hr_job_job_add_applicants_rel	0
hr_job_platform	3
hr_job_res_users_rel	0
hr_job_skill	0
hr_leave	0
hr_leave_accrual_level	0
hr_leave_accrual_plan	1
hr_leave_allocation	2
hr_leave_allocation_generate_multi_wizard	0
hr_leave_generate_multi_wizard	0
hr_leave_mandatory_day	0
hr_leave_type	74
hr_leave_type_res_users_rel	9
hr_payroll_structure	4
hr_payroll_structure_type	4
hr_payslip	1
hr_payslip_employees	0
hr_payslip_input	2
hr_payslip_line	11
hr_payslip_run	1
hr_payslip_worked_days	1
hr_recruitment_degree	4
hr_recruitment_source	0
hr_recruitment_stage	6
hr_resume_line	0
hr_resume_line_type	0
hr_rule_input	2
hr_salary_rule	20
hr_salary_rule_category	7
hr_skill	36
hr_skill_level	11
hr_skill_type	2
hr_structure_salary_rule_rel	20
hr_talent_pool	0
hr_talent_pool_talent_pool_add_applicants_rel	0
hr_user_work_entry_employee	0
hr_version	268
hr_version_advantage_template	0
hr_version_wizard	0
hr_work_entry	218
hr_work_entry_regeneration_wizard	0
hr_work_entry_type	115
hr_work_location	12
html_editor_converter_test	0
html_editor_converter_test_sub	0
iap_account	2
iap_account_res_company_rel	0
iap_account_res_users_rel	0
iap_service	4
ir_act_client	19
ir_act_report_xml	79
ir_act_server	151
ir_act_server_group_rel	37
ir_act_server_res_partner_rel	0
ir_act_server_webhook_field_rel	0
ir_act_url	3
ir_act_window	634
ir_act_window_group_rel	17
ir_act_window_view	242
ir_actions	886
ir_actions_server_history	163
ir_actions_todo	2
ir_asset	1
ir_attachment	3103
ir_attachment_pos_config_rel	9
ir_config_parameter	37
ir_cron	38
ir_cron_progress	3203
ir_cron_trigger	0
ir_default	45
ir_demo	0
ir_demo_failure	0
ir_demo_failure_wizard	0
ir_embedded_actions	24
ir_embedded_actions_res_groups_rel	26
ir_exports	7
ir_exports_line	52
ir_filters	15
ir_filters_res_users_rel	5
ir_logging	0
ir_mail_server	0
ir_model	716
ir_model_access	1244
ir_model_constraint	3602
ir_model_data	34526
ir_model_fields	15194
ir_model_fields_group_rel	0
ir_model_fields_selection	3102
ir_model_inherit	388
ir_model_relation	336
ir_model_spreadsheet_dashboard_rel	4
ir_module_category	99
ir_module_module	817
ir_module_module_dependency	1685
ir_module_module_exclusion	1
ir_profile	0
ir_rule	362
ir_sequence	93
ir_sequence_date_range	0
ir_ui_menu	550
ir_ui_menu_group_rel	299
ir_ui_view	2527
ir_ui_view_custom	0
ir_ui_view_group_rel	9
job_add_applicants	0
job_favorite_user_rel	5
link_tracker	0
link_tracker_click	0
link_tracker_code	0
lot_label_layout	0
lot_label_layout_stock_move_line_rel	0
loyalty_card	4
loyalty_card_sale_order_rel	0
loyalty_card_update_balance	0
loyalty_generate_wizard	0
loyalty_generate_wizard_res_partner_category_rel	0
loyalty_generate_wizard_res_partner_rel	0
loyalty_history	4
loyalty_mail	1
loyalty_program	1
loyalty_program_pos_config_rel	0
loyalty_program_product_pricelist_rel	0
loyalty_reward	1
loyalty_reward_product_product_rel	0
loyalty_rule	1
loyalty_rule_product_product_rel	2
loyalty_rule_sale_order_rel	0
mail_activity	1
mail_activity_plan	2
mail_activity_plan_mail_activity_schedule_rel	0
mail_activity_plan_template	5
mail_activity_plan_template_mail_activity_type_rel	0
mail_activity_rel	0
mail_activity_schedule	0
mail_activity_schedule_line	0
mail_activity_todo_create	0
mail_activity_type	12
mail_activity_type_mail_template_rel	0
mail_alias	26
mail_alias_domain	0
mail_blacklist	0
mail_blacklist_remove	0
mail_canned_response	1
mail_canned_response_res_groups_rel	1
mail_compose_message	0
mail_compose_message_ir_attachments_rel	0
mail_compose_message_res_partner_rel	0
mail_followers	1100
mail_followers_edit	0
mail_followers_edit_res_partner_rel	0
mail_followers_mail_message_subtype_rel	1115
mail_gateway_allowed	0
mail_guest	0
mail_ice_server	0
mail_link_preview	0
mail_mail	34
mail_mail_res_partner_rel	5
mail_message	3545
mail_message_link_preview	0
mail_message_reaction	0
mail_message_res_partner_rel	5
mail_message_res_partner_starred_rel	0
mail_message_schedule	0
mail_message_subtype	65
mail_message_translation	0
mail_notification	1
mail_presence	1
mail_push	0
mail_push_device	0
mail_scheduled_message	0
mail_scheduled_message_res_partner_rel	0
mail_template	42
mail_template_ir_actions_report_rel	10
mail_template_mail_template_reset_rel	0
mail_template_preview	0
mail_template_reset	0
mail_tracking_value	1806
meeting_category_rel	0
message_attachment_rel	4
module_country	197
mrp_account_wip_accounting	0
mrp_account_wip_accounting_line	0
mrp_account_wip_accounting_mrp_production_rel	0
mrp_bom	709
mrp_bom_byproduct	4
mrp_bom_byproduct_product_template_attribute_value_rel	0
mrp_bom_line	5313
mrp_bom_line_product_template_attribute_value_rel	0
mrp_bom_stock_replenishment_info_rel	0
mrp_consumption_warning	0
mrp_consumption_warning_line	0
mrp_consumption_warning_mrp_production_rel	0
mrp_production	45
mrp_production_backorder	0
mrp_production_backorder_line	0
mrp_production_group	45
mrp_production_group_rel	0
mrp_production_mrp_production_backorder_rel	0
mrp_production_picking_label_type_rel	0
mrp_production_serials	0
mrp_production_split	0
mrp_production_split_line	0
mrp_production_split_multi	0
mrp_production_stock_landed_cost_rel	0
mrp_production_stock_lot_rel	0
mrp_routing_workcenter	0
mrp_routing_workcenter_dependencies_rel	0
mrp_routing_workcenter_product_template_attribute_value_rel	0
mrp_unbuild	0
mrp_workcenter	0
mrp_workcenter_alternative_rel	0
mrp_workcenter_capacity	0
mrp_workcenter_mrp_workcenter_tag_rel	0
mrp_workcenter_productivity	0
mrp_workcenter_productivity_loss	7
mrp_workcenter_productivity_loss_type	4
mrp_workcenter_tag	0
mrp_workorder	0
mrp_workorder_dependencies_rel	0
mrp_workorder_mo_analytic_rel	0
mrp_workorder_wc_analytic_rel	0
onboarding_onboarding	1
onboarding_onboarding_onboarding_onboarding_step_rel	3
onboarding_onboarding_step	5
onboarding_progress	4
onboarding_progress_onboarding_progress_step_rel	0
onboarding_progress_step	0
orm_signaling_assets	2
orm_signaling_default	10
orm_signaling_groups	7
orm_signaling_registry	10
orm_signaling_routing	1
orm_signaling_stable	10
orm_signaling_templates	1
partner_stat_rel	0
payment_capture_wizard	0
payment_capture_wizard_payment_transaction_rel	0
payment_country_rel	0
payment_currency_rel	0
payment_link_wizard	0
payment_method	231
payment_method_payment_provider_rel	306
payment_method_res_country_rel	418
payment_method_res_currency_rel	306
payment_provider	23
payment_provider_pos_payment_method_rel	0
payment_refund_wizard	0
payment_token	0
payment_transaction	0
payslip_lines_contribution_register	0
phone_blacklist	0
phone_blacklist_remove	0
picking_label_type	0
picking_label_type_stock_picking_rel	0
picking_type_favorite_user_rel	0
portal_share	0
portal_share_res_partner_rel	0
portal_wizard	0
portal_wizard_res_partner_rel	0
portal_wizard_user	0
pos_additional_product_cost_breakdown_line	0
pos_additional_product_cost_breakdown_wizard	0
pos_audit_log	0
pos_auto_mrp_production_pos_line_rel	47
pos_auto_mrp_return_allocation	0
pos_auto_mrp_stock_move_pos_line_rel	52
pos_bill	13
pos_bill_pos_config_rel	0
pos_category	8
pos_category_pos_config_rel	18
pos_category_product_template_rel	210
pos_category_res_config_settings_rel	0
pos_close_session_wizard	0
pos_config	3
pos_config_pos_note_rel	0
pos_config_pos_payment_method_rel	9
pos_config_pos_preset_rel	0
pos_config_pos_self_order_custom_link_rel	3
pos_config_printer_rel	0
pos_config_product_pricelist_rel	0
pos_config_res_lang_rel	3
pos_config_restaurant_floor_rel	12
pos_config_trust_relation	0
pos_confirmation_wizard	0
pos_daily_sales_reports_wizard	0
pos_detail_configs	0
pos_details_wizard	0
pos_hospitality_config	1
pos_hospitality_config_pos_config_rel	1
pos_hospitality_config_product_rel	4
pos_hr_advanced_employee_hr_employee	3
pos_hr_basic_employee_hr_employee	0
pos_hr_minimal_employee_hr_employee	0
pos_make_invoice	0
pos_make_payment	0
pos_mrp_source_profile	8
pos_mrp_source_profile_route	24
pos_note	4
pos_order	20
pos_order_line	66
pos_order_line_product_template_attribute_value_rel	19
pos_pack_operation_lot	0
pos_payment	15
pos_payment_method	9
pos_payment_method_config_fast_validation_relation	0
pos_preset	3
pos_printer	0
pos_product_optional_rel	0
pos_self_order_background_rels	0
pos_self_order_custom_link	4
pos_session	4
prepaid_expense_bill_wizard	0
prepaid_expense_payment_wizard	0
prepaid_expense_refund_allocation	0
prepaid_expense_schedule	0
prepaid_expense_schedule_line	0
printer_category_rel	0
privacy_log	0
privacy_lookup_wizard	0
privacy_lookup_wizard_line	0
product_additional_final_line	25
product_attr_exclusion_value_ids_rel	0
product_attribute	4
product_attribute_custom_value	0
product_attribute_product_template_rel	64
product_attribute_value	48
product_attribute_value_product_template_attribute_line_rel	206
product_category	16
product_combo	0
product_combo_item	0
product_combo_product_template_rel	0
product_document	0
product_document_sale_pdf_form_field_rel	0
product_label_layout	0
product_label_layout_product_product_rel	0
product_label_layout_product_template_rel	0
product_label_layout_stock_move_rel	0
product_meal_component_line	3
product_optional_rel	0
product_pricelist	5
product_pricelist_item	2
product_pricelist_res_config_settings_rel	0
product_product	708
product_removal	4
product_replenish	0
product_supplier_taxes_rel	488
product_supplierinfo	55
product_supplierinfo_stock_replenishment_info_rel	0
product_tag	0
product_tag_product_product_rel	0
product_tag_product_template_rel	0
product_taxes_rel	491
product_template	503
product_template_attribute_exclusion	0
product_template_attribute_line	69
product_template_attribute_value	240
product_template_attribute_value_purchase_order_line_rel	0
product_template_attribute_value_sale_order_line_rel	0
product_template_uom_uom_rel	20
product_uom	0
product_value	2369
product_variant_combination	241
project_collaborator	0
project_favorite_user_rel	0
project_milestone	0
project_project	1
project_project_project_tags_rel	0
project_project_project_task_type_delete_wizard_rel	0
project_project_stage	4
project_project_stage_delete_wizard	0
project_project_stage_project_project_stage_delete_wizard_rel	0
project_role	0
project_role_project_task_rel	0
project_share_collaborator_wizard	0
project_share_wizard	0
project_share_wizard_res_partner_rel	0
project_tags	0
project_tags_project_task_rel	0
project_task	20
project_task_recurrence	0
project_task_type	154
project_task_type_delete_wizard	0
project_task_type_project_task_type_delete_wizard_rel	0
project_task_type_rel	0
project_task_user_rel	4
project_template_create_wizard	0
project_template_role_to_users_map	0
project_template_role_to_users_map_res_users_rel	0
project_update	0
properties_base_definition	1
purchase_order	5
purchase_order_group	0
purchase_order_line	11
purchase_order_stock_picking_rel	6
purchase_requisition	0
purchase_requisition_alternative_warning	0
purchase_requisition_create_alternative	0
purchase_requisition_create_alternative_res_partner_rel	0
purchase_requisition_line	0
quotation_document	0
quotation_document_sale_order_rel	0
quotation_document_sale_pdf_form_field_rel	0
rating_rating	0
recurring_payment	0
recurring_payment_line	0
refunded_invoices	0
rel_modules_langexport	0
report_layout	7
report_paperformat	13
res_bank	1
res_company	4
res_company_spreadsheet_dashboard_rel	0
res_company_users_rel	14
res_config	0
res_config_settings	0
res_country	251
res_country_group	10
res_country_group_pricelist_rel	0
res_country_group_res_country_state_rel	7
res_country_res_country_group_rel	201
res_country_state	2003
res_currency	170
res_currency_rate	0
res_device_log	210
res_groups	91
res_groups_implied_rel	62
res_groups_privilege	18
res_groups_report_rel	4
res_groups_spreadsheet_dashboard_rel	5
res_groups_users_rel	67
res_lang	93
res_lang_install_rel	0
res_partner	408
res_partner_bank	68
res_partner_category	2
res_partner_industry	21
res_partner_res_partner_category_rel	42
res_partner_task_share_wizard_rel	0
res_role	0
res_role_res_users_rel	0
res_users	8
res_users_apikeys	0
res_users_apikeys_description	0
res_users_deletion	0
res_users_identitycheck	0
res_users_log	30
res_users_pos_config_rel	3
res_users_settings	5
res_users_settings_embedded_action	0
res_users_settings_volumes	0
res_users_spreadsheet_dashboard_rel	0
res_users_web_tour_tour_rel	0
reset_view_arch_wizard	0
resource_calendar	5
resource_calendar_attendance	52
resource_calendar_leaves	0
resource_resource	97
restaurant_floor	5
restaurant_order_course	0
restaurant_table	51
rule_group_rel	223
sale_advance_payment_inv	0
sale_advance_payment_inv_sale_order_rel	0
sale_loyalty_coupon_wizard	0
sale_loyalty_reward_wizard	0
sale_mass_cancel_orders	0
sale_order	4
sale_order_coupon_points	4
sale_order_discount	0
sale_order_line	4
sale_order_line_invoice_rel	0
sale_order_line_product_document_rel	0
sale_order_line_stock_route_rel	0
sale_order_mass_cancel_wizard_rel	0
sale_order_tag_rel	0
sale_order_template	0
sale_order_template_line	0
sale_order_transaction_rel	0
sale_pdf_form_field	27
scheduled_message_attachment_rel	0
server_action_history_wizard	0
sms_account_code	0
sms_account_phone	0
sms_account_sender	0
sms_composer	0
sms_sms	0
sms_template	2
sms_template_preview	0
sms_template_reset	0
sms_template_sms_template_reset_rel	0
sms_tracker	0
snailmail_letter	0
spreadsheet_dashboard	5
spreadsheet_dashboard_group	7
spreadsheet_dashboard_share	0
stock_backorder_confirmation	0
stock_backorder_confirmation_line	0
stock_conflict_quant_rel	0
stock_inventory_adjustment_name	0
stock_inventory_adjustment_name_stock_quant_rel	0
stock_inventory_conflict	0
stock_inventory_conflict_stock_quant_rel	0
stock_inventory_warning	0
stock_inventory_warning_stock_quant_rel	0
stock_landed_cost	0
stock_landed_cost_lines	0
stock_landed_cost_stock_picking_rel	0
stock_location	76
stock_lot	0
stock_move	752
stock_move_created_purchase_line_rel	0
stock_move_line	70
stock_move_line_consume_rel	0
stock_move_line_stock_put_in_pack_rel	0
stock_move_move_rel	0
stock_orderpoint_snooze	0
stock_orderpoint_snooze_stock_warehouse_orderpoint_rel	0
stock_package	0
stock_package_destination	0
stock_package_history	0
stock_package_history_stock_picking_rel	0
stock_package_stock_put_in_pack_rel	0
stock_package_type	0
stock_package_type_stock_putaway_rule_rel	0
stock_package_type_stock_route_rel	0
stock_picking	21
stock_picking_backorder_rel	0
stock_picking_sms_rel	0
stock_picking_type	36
stock_put_in_pack	0
stock_putaway_rule	0
stock_quant	72
stock_quant_relocate	0
stock_quant_stock_quant_relocate_rel	0
stock_quant_stock_request_count_rel	0
stock_quantity_history	0
stock_reference	50
stock_reference_move_rel	693
stock_reference_pos_order_rel	0
stock_reference_production_rel	45
stock_reference_purchase_rel	5
stock_reference_sale_rel	0
stock_replenishment_info	0
stock_replenishment_option	0
stock_request_count	0
stock_return_picking	0
stock_return_picking_line	0
stock_route	15
stock_route_categ	0
stock_route_move	0
stock_route_product	2
stock_route_stock_rules_report_rel	0
stock_route_warehouse	15
stock_rule	25
stock_rules_report	0
stock_rules_report_stock_warehouse_rel	0
stock_scrap	0
stock_scrap_reason_tag	0
stock_scrap_stock_scrap_reason_tag_rel	0
stock_storage_category	0
stock_storage_category_capacity	0
stock_traceability_report	0
stock_valuation_adjustment_lines	0
stock_warehouse	3
stock_warehouse_orderpoint	3
stock_warn_insufficient_qty_scrap	0
stock_warn_insufficient_qty_unbuild	0
stock_wh_resupply_table	0
summary_emp_rel	0
talent_pool_add_applicants	0
task_dependencies_rel	0
task_share_wizard	0
team_favorite_user_rel	4
temp_pos_mapping	200
template_attribute_value_mrp_production_rel	0
template_attribute_value_stock_move_rel	0
uom_uom	62
update_product_attribute_value	0
utm_campaign	1
utm_medium	10
utm_source	10
utm_stage	1
utm_tag	1
utm_tag_rel	0
validate_account_move	0
warning_purchase_order_alternative_rel	0
warning_purchase_order_rel	0
web_tour_tour	8
web_tour_tour_step	0
wip_move_production_rel	0
wizard_ir_model_menu_create	0
```

</details>

## Installed modules (212)

`select name, latest_version from ir_module_module where state='installed' order by name;`

Also shipped machine-readable at `config/verification/installed_modules.tsv`.

<details>
<summary>Expand all 212 installed modules</summary>

| Module | Version | Source |
|---|---|---|
| `acc_reports_enterprise_simulation` | 19.0.1.0.9 | custom |
| `account` | 19.0.1.4 | core |
| `account_add_gln` | 19.0.1.0 | core |
| `account_debit_note` | 19.0.1.0 | core |
| `account_edi_ubl_cii` | 19.0.1.0 | core |
| `account_payment` | 19.0.2.0 | core |
| `accounting_pdf_reports` | 19.0.1.0.2 | core |
| `analytic` | 19.0.1.2 | core |
| `api_doc` | 19.0.1.0 | core |
| `attachment_indexation` | 19.0.2.1 | core |
| `auth_passkey` | 19.0.1.1 | core |
| `auth_passkey_portal` | 19.0.1.0 | core |
| `auth_signup` | 19.0.1.0 | core |
| `auth_totp` | 19.0.1.0 | core |
| `auth_totp_mail` | 19.0.1.0 | core |
| `auth_totp_portal` | 19.0.1.0 | core |
| `barcodes` | 19.0.2.0 | core |
| `barcodes_gs1_nomenclature` | 19.0.1.0 | core |
| `base` | 19.0.1.3 | core |
| `base_automation` | 19.0.1.0 | core |
| `base_geolocalize` | 19.0.2.1 | core |
| `base_import` | 19.0.2.0 | core |
| `base_import_module` | 19.0.1.0 | core |
| `base_install_request` | 19.0.1.0 | core |
| `base_setup` | 19.0.1.0 | core |
| `bi_hr_payroll` | 19.0.1.0.0 | custom |
| `bus` | 19.0.1.0 | core |
| `calendar` | 19.0.1.1 | core |
| `calendar_sms` | 19.0.1.1 | core |
| `contacts` | 19.0.1.0 | core |
| `digest` | 19.0.1.1 | core |
| `google_address_autocomplete` | 19.0.1.0 | core |
| `google_gmail` | 19.0.1.2 | core |
| `hosny_account_analytic_header` | 19.0.1.0.1 | custom |
| `hosny_attendance_quick_control` | 19.0.1.0.0 | custom |
| `hosny_attendance_timeline` | 19.0.1.1.9 | custom |
| `hosny_backend_theme` | 19.0.1.1.0 | custom |
| `hosny_bank_statement_quick_create` | 19.0.2.1.0 | custom |
| `hosny_bom_line_cost` | 19.0.1.0.0 | custom |
| `hosny_hr_payroll_ar` | 19.0.2.0.0 | custom |
| `hosny_hr_work_location` | 19.0.1.0.2 | custom |
| `hosny_hr_work_location_attendance` | 19.0.1.0.0 | custom |
| `hosny_mrp_byproduct_visibility` | 19.0.1.0.0 | custom |
| `hosny_payroll_account` | 19.0.1.0.0 | custom |
| `hosny_payroll_compute_feedback` | 19.0.1.1.0 | custom |
| `hosny_payroll_period_proration` | 19.0.1.0.0 | custom |
| `hosny_payroll_rtl` | 19.0.1.0.2 | custom |
| `hosny_payroll_rule_order` | 19.0.1.0.2 | custom |
| `hosny_pos_branch_access` | 19.0.1.0.0 | custom |
| `hosny_pos_controls` | 19.0.1.6.3 | custom |
| `hosny_pos_meal_combo` | 19.0.1.1.15 | custom |
| `hosny_pos_partial_transfer` | 19.0.1.0.0 | custom |
| `hosny_pos_receipt` | 19.0.1.0 | custom |
| `hosny_pos_send_order` | 19.0.1.0.0 | custom |
| `hosny_pos_table_merge` | 19.0.2.0.0 | custom |
| `hosny_pos_theme` | 19.0.1.0.1 | custom |
| `hosny_prepaid_expenses` | 19.0.2.1.0 | custom |
| `hosny_product_tax_price` | 19.0.1.0.3 | custom |
| `hosny_purchase_line_enhancements` | 19.0.1.1.2 | custom |
| `hosny_purchase_order_line_validation` | 19.0.1.0.0 | custom |
| `hosny_purchase_packaging` | 19.0.6.3.4 | custom |
| `hosny_purchase_requisition_name` | 19.0.1.4.6 | custom |
| `hosny_purchase_return_automation` | 19.0.1.0.0 | custom |
| `hosny_stock_branch_location_domain` | 19.0.1.8.1 | custom |
| `hosny_stock_no_negative` | 19.0.1.1.0 | custom |
| `hosny_stock_report_quant_sync` | 19.0.1.0.10 | custom |
| `hosny_stock_source_availability` | 19.0.1.1.0 | custom |
| `hosny_tax_zakat_dashboard` | 19.0.1.0.5 | custom |
| `hr` | 19.0.1.1 | core |
| `hr_attendance` | 19.0.2.0 | core |
| `hr_calendar` | 19.0.1.0 | core |
| `hr_holidays` | 19.0.1.6 | core |
| `hr_holidays_attendance` | 19.0.1.0 | core |
| `hr_holidays_homeworking` | 19.0.1.0 | core |
| `hr_homeworking` | 19.0.2.0 | core |
| `hr_homeworking_calendar` | 19.0.1.0 | core |
| `hr_org_chart` | 19.0.1.0 | core |
| `hr_recruitment` | 19.0.1.1 | core |
| `hr_recruitment_skills` | 19.0.1.0 | core |
| `hr_recruitment_sms` | 19.0.1.0 | core |
| `hr_skills` | 19.0.1.0 | core |
| `hr_work_entry` | 19.0.1.0 | core |
| `hr_work_entry_holidays` | 19.0.1.0 | core |
| `html_editor` | 19.0.1.0 | core |
| `http_routing` | 19.0.1.0 | core |
| `iap` | 19.0.1.1 | core |
| `iap_mail` | 19.0.1.0 | core |
| `iot_base` | 19.0.1.0 | core |
| `l10n_account_withholding_tax` | 19.0.1.0 | core |
| `l10n_account_withholding_tax_pos` | 19.0.1.0 | core |
| `l10n_gcc_invoice` | 19.0.1.0.1 | core |
| `l10n_gcc_invoice_stock_account` | 19.0.1.0 | core |
| `l10n_gcc_pos` | 19.0.1.0 | core |
| `l10n_sa` | 19.0.2.2 | core |
| `l10n_sa_pos` | 19.0.1.0 | core |
| `l10n_sa_withholding_tax` | 19.0.1.0 | core |
| `link_tracker` | 19.0.1.1 | core |
| `loyalty` | 19.0.1.0 | core |
| `mail` | 19.0.1.19 | core |
| `mail_bot` | 19.0.1.2 | core |
| `mail_bot_hr` | 19.0.1.0 | core |
| `microsoft_outlook` | 19.0.1.1 | core |
| `mrp` | 19.0.2.0 | core |
| `mrp_account` | 19.0.1.0 | core |
| `mrp_landed_costs` | 19.0.1.0 | core |
| `muk_web_appsbar` | 19.0.1.0.0 | custom |
| `muk_web_chatter` | 19.0.1.2.0 | custom |
| `muk_web_colors` | 19.0.1.0.5 | custom |
| `muk_web_dialog` | 19.0.1.0.0 | custom |
| `muk_web_group` | 19.0.1.0.0 | custom |
| `muk_web_refresh` | 19.0.1.0.0 | custom |
| `muk_web_theme` | 19.0.1.2.2 | custom |
| `om_account_accountant` | 19.0.1.0.3 | core |
| `om_account_asset` | 19.0.1.0.0 | core |
| `om_account_budget` | 19.0.1.0.1 | core |
| `om_account_daily_reports` | 19.0.1.0.1 | core |
| `om_account_followup` | 19.0.1.0.2 | core |
| `om_fiscal_year` | 19.0.1.0.1 | core |
| `om_recurring_payments` | 19.0.1.0.0 | core |
| `onboarding` | 19.0.1.2 | core |
| `partner_autocomplete` | 19.0.1.1 | core |
| `payment` | 19.0.2.0 | core |
| `phone_validation` | 19.0.2.1 | core |
| `point_of_sale` | 19.0.1.0.2 | core |
| `portal` | 19.0.1.0 | core |
| `portal_rating` | 19.0.1.0 | core |
| `pos_auto_mrp` | 19.0.11.3 | custom |
| `pos_discount` | 19.0.1.0 | core |
| `pos_entry_selector` | 19.0.1.0.0 | custom |
| `pos_epson_printer` | 19.0.1.0 | custom |
| `pos_gift_card_a6_demo` | 19.0.1.0.0 | custom |
| `pos_gift_card_custom_design` | 19.0.1.0 | custom |
| `pos_hide_product_image_toggle` | 19.0.1.0.0 | custom |
| `pos_hr` | 19.0.1.0 | core |
| `pos_hr_restaurant` | 19.0.1.0 | core |
| `pos_loyalty` | 19.0.2.0 | core |
| `pos_modern_ui` | 19.0.1.1.7 | custom |
| `pos_mrp` | 19.0.1.0 | core |
| `pos_mrp_smart_filter` | 19.0.1.0.0 | custom |
| `pos_multi_payment_reconciliation` | 19.0.1.4.0 | custom |
| `pos_online_payment` | 19.0.1.0 | core |
| `pos_online_payment_self_order` | 19.0.1.0 | core |
| `pos_payment_screen_desktop_fix` | 19.0.1.0.0 | custom |
| `pos_restaurant` | 19.0.1.0 | core |
| `pos_restaurant_loyalty` | 19.0.1.0 | core |
| `pos_sale` | 19.0.1.1 | core |
| `pos_sale_loyalty` | 19.0.1.0 | core |
| `pos_self_order` | 19.0.1.0 | core |
| `pos_self_order_epson_printer` | 19.0.1.0 | custom |
| `pos_self_order_sale` | 19.0.1.0 | core |
| `pos_session_type_selector` | 19.0.1.0.0 | custom |
| `pos_ui_clean` | 19.0.1.0 | custom |
| `privacy_lookup` | 19.0.1.0 | core |
| `product` | 19.0.1.2 | core |
| `project` | 19.0.1.3 | core |
| `project_account` | 19.0.1.0 | core |
| `project_hr_skills` | 19.0.1.0 | core |
| `project_mrp` | 19.0.1.0 | core |
| `project_mrp_account` | 19.0.1.0 | core |
| `project_mrp_sale` | 19.0.1.0 | core |
| `project_mrp_stock_landed_costs` | 19.0.1.0 | core |
| `project_purchase` | 19.0.1.0 | core |
| `project_purchase_stock` | 19.0.1.0 | core |
| `project_sms` | 19.0.1.1 | core |
| `project_stock` | 19.0.1.0 | core |
| `project_stock_account` | 19.0.1.0 | core |
| `project_stock_landed_costs` | 19.0.1.0 | core |
| `project_todo` | 19.0.1.0 | core |
| `purchase` | 19.0.1.2 | core |
| `purchase_edi_ubl_bis3` | 19.0.1.0 | core |
| `purchase_mrp` | 19.0.1.0 | core |
| `purchase_requisition` | 19.0.0.1 | core |
| `purchase_requisition_sale` | 19.0.1.0 | core |
| `purchase_requisition_stock` | 19.0.1.2 | core |
| `purchase_stock` | 19.0.1.2 | core |
| `rating` | 19.0.1.1 | core |
| `resource` | 19.0.1.1 | core |
| `resource_mail` | 19.0.1.0 | core |
| `rpc` | 19.0.1.0 | core |
| `sale` | 19.0.1.2 | core |
| `sale_loyalty` | 19.0.1.0 | core |
| `sale_management` | 19.0.1.0 | core |
| `sale_mrp` | 19.0.1.0 | core |
| `sale_pdf_quote_builder` | 19.0.1.0 | core |
| `sale_project` | 19.0.1.0 | core |
| `sale_project_stock` | 19.0.1.0 | core |
| `sale_project_stock_account` | 19.0.1.0 | core |
| `sale_purchase` | 19.0.1.0 | core |
| `sale_purchase_project` | 19.0.1.0 | core |
| `sale_purchase_stock` | 19.0.1.0 | core |
| `sale_service` | 19.0.1.0 | core |
| `sale_stock` | 19.0.1.0 | core |
| `sales_team` | 19.0.1.1 | core |
| `sms` | 19.0.3.0 | core |
| `snailmail` | 19.0.0.4 | core |
| `spreadsheet` | 19.0.1.0 | core |
| `spreadsheet_dashboard` | 19.0.1.0 | core |
| `spreadsheet_dashboard_pos_hr` | 19.0.1.0 | core |
| `spreadsheet_dashboard_pos_restaurant` | 19.0.1.0 | core |
| `spreadsheet_dashboard_purchase` | 19.0.1.0 | custom |
| `spreadsheet_dashboard_purchase_stock` | 19.0.1.0 | custom |
| `spreadsheet_dashboard_stock_account` | 19.0.1.0 | core |
| `stock` | 19.0.1.1 | core |
| `stock_account` | 19.0.1.1 | core |
| `stock_landed_costs` | 19.0.1.1 | core |
| `stock_landed_costs_company` | 19.0.1.0 | custom |
| `stock_sms` | 19.0.1.0 | core |
| `uom` | 19.0.1.0 | core |
| `utm` | 19.0.1.1 | core |
| `web` | 19.0.1.0 | core |
| `web_hierarchy` | 19.0.1.0 | core |
| `web_tour` | 19.0.1.0 | core |

</details>

## Provenance of source git repositories

Recorded for traceability only — **the restore does not depend on reaching either repo.**

| Repo | Remote | State at package time |
|---|---|---|
| `/opt` (deployment tree) | `github.com/TelNova2025/odoo19-Hosney.git` | branch `main` @ `a3aa3fa70`, **14 files modified and uncommitted** (captured in `config/patches/02-…`) |
| `/opt/odoo19/odoo` (core) | `github.com/odoo/odoo` | branch `odoo-core-19-local` @ `68e8a25f`, base `7db43b6d`, **1 file modified and uncommitted** (captured in `config/patches/01-…`) |

Because both working trees were dirty, the tarballs — not the git remotes — are the
authoritative record of what was running in production.
