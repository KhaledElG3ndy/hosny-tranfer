# hosny-tranfer

Migration payload for a **Hosny Odoo 19** production server.

**→ Start here: [RESTORE.md](RESTORE.md)** — a complete, self-contained runbook for the target server.

| Path | What it is |
|---|---|
| [RESTORE.md](RESTORE.md) | Step-by-step restore runbook. Read §0 first — the target **must** be Ubuntu 22.04 / Python 3.10. |
| [MANIFEST.md](MANIFEST.md) | Full inventory of the source server: versions, checksums, 894 table counts, 212 installed modules. |
| `addons/` | 60 custom modules as reviewable source. |
| `config/` | Sanitized `odoo19.conf`, systemd unit, nginx configs, patches, backup script, verification data. |
| `requirements.txt` | `pip freeze` of the source venv (65 packages, Python 3.10). |

Binaries (database dump, filestore, core, addons, fonts, wkhtmltopdf) are **GPG-encrypted
release assets** under the `migrate-2026-08-27` tag, not git objects. The passphrase is
distributed out-of-band and is not in this repository.

> Credentials in `config/odoo19.conf` are placeholders (`__REPLACE_ME__`). Fill them in on the
> target — do not reuse the source values.
