#!/usr/bin/env bash

set -Eeuo pipefail
umask 077

DB_NAME="hosny"
DB_USER="odoo19"
ODOO_SERVICE="odoo19.service"

ODOO_CONFIG="/etc/odoo19.conf"
ODOO_DATA_DIR="/opt/odoo19-data"
FILESTORE_DIR="${ODOO_DATA_DIR}/filestore/${DB_NAME}"

REPO_DIR="/opt"
BACKUP_PROJECT_DIR="/opt/hosnyDB-backup"
ARCHIVES_DIR="${BACKUP_PROJECT_DIR}/archives"

TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"
TEMP_ROOT="/var/backups/hosny-backup-${TIMESTAMP}"
PAYLOAD_DIR="${TEMP_ROOT}/hosny-full-backup-${TIMESTAMP}"

PLAIN_ARCHIVE="${TEMP_ROOT}/hosny-full-backup-${TIMESTAMP}.tar.zst"
ENCRYPTED_ARCHIVE="${ARCHIVES_DIR}/hosny-full-backup-${TIMESTAMP}.tar.zst.gpg"
PASSWORD_FILE="${TEMP_ROOT}/.backup-password"

ODOO_WAS_ACTIVE=0
BACKUP_COMPLETED=0

restart_odoo_if_needed() {
    if [[ "$ODOO_WAS_ACTIVE" -eq 1 ]]; then
        echo
        echo "Starting Odoo..."
        systemctl start "$ODOO_SERVICE" || true
    fi
}

cleanup() {
    unset BACKUP_PASSWORD BACKUP_PASSWORD_CONFIRM || true
    rm -f "$PASSWORD_FILE" 2>/dev/null || true

    restart_odoo_if_needed

    if [[ "$BACKUP_COMPLETED" -eq 1 ]]; then
        rm -rf "$TEMP_ROOT"
    else
        echo
        echo "Backup did not complete."
        echo "Temporary files were kept for inspection:"
        echo "$TEMP_ROOT"
    fi
}

trap cleanup EXIT
trap 'echo "ERROR on line $LINENO"' ERR

require_command() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "ERROR: Required command not found: $1"
        exit 1
    fi
}

copy_if_exists() {
    local source="$1"
    local destination="$2"

    if [[ -e "$source" ]]; then
        mkdir -p "$(dirname "$destination")"
        cp -a "$source" "$destination"
        echo "Copied: $source"
    fi
}

echo "======================================================"
echo "Hosny complete Odoo backup"
echo "Database: $DB_NAME"
echo "Date: $(date --iso-8601=seconds)"
echo "Server: $(hostname)"
echo "======================================================"

if [[ "${EUID}" -ne 0 ]]; then
    echo "ERROR: Run this script as root."
    exit 1
fi

for command in \
    pg_dump \
    pg_dumpall \
    pg_restore \
    psql \
    rsync \
    tar \
    zstd \
    gpg \
    sha256sum \
    git \
    systemctl; do
    require_command "$command"
done

mkdir -p "$ARCHIVES_DIR"
mkdir -p "$PAYLOAD_DIR"/{database,filestore,addons,config,metadata,logs}

echo
echo "[1/12] Checking database..."

if ! (
    cd /tmp
    sudo -u postgres psql \
    -d "$DB_NAME" \
    -Atqc "SELECT current_database();" |
    grep -qx "$DB_NAME"
); then

    echo "ERROR: Database '$DB_NAME' is not accessible."
    exit 1
fi

echo "Database found: $DB_NAME"

echo
echo "[2/12] Checking filestore..."

if [[ ! -d "$FILESTORE_DIR" ]]; then
    echo "ERROR: Filestore not found:"
    echo "$FILESTORE_DIR"
    exit 1
fi

FILESTORE_SIZE="$(du -sh "$FILESTORE_DIR" | awk '{print $1}')"
DATABASE_SIZE="$(cd /tmp && sudo -u postgres psql -d "$DB_NAME" -Atqc \
    "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));")"

echo "Database size: $DATABASE_SIZE"
echo "Filestore size: $FILESTORE_SIZE"

echo
echo "[3/12] Checking available disk space..."

AVAILABLE_KB="$(df --output=avail /var/backups | tail -1 | xargs)"
DATABASE_BYTES="$(cd /tmp && sudo -u postgres psql -d "$DB_NAME" -Atqc \
    "SELECT pg_database_size('$DB_NAME');")"
FILESTORE_BYTES="$(du -sb "$FILESTORE_DIR" | awk '{print $1}')"

REQUIRED_BYTES="$((DATABASE_BYTES + FILESTORE_BYTES))"
REQUIRED_KB="$((REQUIRED_BYTES / 1024))"

if (( AVAILABLE_KB < REQUIRED_KB )); then
    echo "ERROR: Insufficient free disk space."
    echo "Available KB: $AVAILABLE_KB"
    echo "Estimated required KB: $REQUIRED_KB"
    exit 1
fi

echo "Disk space check passed."

echo
echo "[4/12] Requesting encryption password..."
echo "Keep this password safe. The backup cannot be restored without it."
echo

read -r -s -p "Enter backup encryption password: " BACKUP_PASSWORD
echo
read -r -s -p "Confirm backup encryption password: " BACKUP_PASSWORD_CONFIRM
echo

if [[ -z "$BACKUP_PASSWORD" ]]; then
    echo "ERROR: Password cannot be empty."
    exit 1
fi

if [[ "$BACKUP_PASSWORD" != "$BACKUP_PASSWORD_CONFIRM" ]]; then
    echo "ERROR: Passwords do not match."
    exit 1
fi

printf '%s' "$BACKUP_PASSWORD" > "$PASSWORD_FILE"
chmod 600 "$PASSWORD_FILE"

unset BACKUP_PASSWORD BACKUP_PASSWORD_CONFIRM

echo
echo "[5/12] Stopping Odoo to create a fully synchronized backup..."

if systemctl is-active --quiet "$ODOO_SERVICE"; then
    ODOO_WAS_ACTIVE=1
    systemctl stop "$ODOO_SERVICE"
fi

sleep 3

if systemctl is-active --quiet "$ODOO_SERVICE"; then
    echo "ERROR: Odoo service did not stop."
    exit 1
fi

echo "Odoo stopped successfully."

echo
echo "[6/12] Creating PostgreSQL database dump..."

(
    cd /tmp

    sudo -u postgres pg_dump \
        --format=custom \
        --compress=9 \
        --no-owner \
        --no-acl \
        --verbose \
        "$DB_NAME"
) > "${PAYLOAD_DIR}/database/${DB_NAME}.dump" \
  2> "${PAYLOAD_DIR}/logs/pg_dump.log"

pg_restore \
    --list "${PAYLOAD_DIR}/database/${DB_NAME}.dump" \
    > "${PAYLOAD_DIR}/metadata/database_dump_contents.txt"

echo "Database dump created and validated."

echo
echo "[7/12] Backing up PostgreSQL global objects..."

(
    cd /tmp
    sudo -u postgres pg_dumpall --globals-only
) > "${PAYLOAD_DIR}/database/postgresql_globals.sql"

echo
echo "[8/12] Copying Odoo filestore..."

mkdir -p "${PAYLOAD_DIR}/filestore/${DB_NAME}"

rsync -aHAX \
    --numeric-ids \
    --delete \
    "${FILESTORE_DIR}/" \
    "${PAYLOAD_DIR}/filestore/${DB_NAME}/"

echo "Filestore copied."

echo
echo "[9/12] Copying Odoo custom addons..."

if [[ -d "/opt/Hosney-Pos/addons" ]]; then
    mkdir -p "${PAYLOAD_DIR}/addons/Hosney-Pos/addons"

    rsync -aHAX \
        --exclude='.git/' \
        --exclude='__pycache__/' \
        --exclude='*.pyc' \
        "/opt/Hosney-Pos/addons/" \
        "${PAYLOAD_DIR}/addons/Hosney-Pos/addons/"
fi

if [[ -d "/opt/Hosney-Pos/custom_addons" ]]; then
    mkdir -p "${PAYLOAD_DIR}/addons/Hosney-Pos/custom_addons"

    rsync -aHAX \
        --exclude='.git/' \
        --exclude='__pycache__/' \
        --exclude='*.pyc' \
        "/opt/Hosney-Pos/custom_addons/" \
        "${PAYLOAD_DIR}/addons/Hosney-Pos/custom_addons/"
fi

if [[ -d "/opt/custom-addons" ]]; then
    mkdir -p "${PAYLOAD_DIR}/addons/custom-addons"

    rsync -aHAX \
        --exclude='.git/' \
        --exclude='__pycache__/' \
        --exclude='*.pyc' \
        "/opt/custom-addons/" \
        "${PAYLOAD_DIR}/addons/custom-addons/"
fi

echo
echo "[10/12] Saving configuration and metadata..."

copy_if_exists \
    "/etc/odoo19.conf" \
    "${PAYLOAD_DIR}/config/etc/odoo19.conf"

copy_if_exists \
    "/opt/odoo19.conf" \
    "${PAYLOAD_DIR}/config/opt/odoo19.conf"

copy_if_exists \
    "/opt/docker-compose.yml" \
    "${PAYLOAD_DIR}/config/opt/docker-compose.yml"

copy_if_exists \
    "/opt/docker/odoo.conf" \
    "${PAYLOAD_DIR}/config/opt/docker/odoo.conf"

copy_if_exists \
    "/etc/nginx/sites-available/hosny19.telnovapos.com.conf" \
    "${PAYLOAD_DIR}/config/nginx/hosny19.telnovapos.com.conf"

copy_if_exists \
    "/etc/nginx/conf.d/hosny19.telnovapos.com.conf" \
    "${PAYLOAD_DIR}/config/nginx/conf.d-hosny19.telnovapos.com.conf"

systemctl cat "$ODOO_SERVICE" \
    > "${PAYLOAD_DIR}/config/odoo19.service.txt" 2>&1 || true

sudo -u postgres psql \
    -d "$DB_NAME" \
    -AtF',' \
    -c "SELECT name, latest_version, state
        FROM ir_module_module
        WHERE state IN ('installed','to upgrade','to remove')
        ORDER BY name;" \
    > "${PAYLOAD_DIR}/metadata/installed_modules.csv"

(
    cd /tmp

    sudo -u postgres psql \
        -d "$DB_NAME" \
        -AtF',' \
        -c "SELECT u.id,
                   COALESCE(p.name, ''),
                   u.login,
                   u.active
            FROM res_users u
            LEFT JOIN res_partner p
                ON p.id = u.partner_id
            ORDER BY u.id;"
) > "${PAYLOAD_DIR}/metadata/users.csv"

sudo -u postgres psql \
    -d "$DB_NAME" \
    -AtF',' \
    -c "SELECT id, name
        FROM res_company
        ORDER BY id;" \
    > "${PAYLOAD_DIR}/metadata/companies.csv"

sudo -u postgres psql \
    -d "$DB_NAME" \
    -Atqc "SELECT version();" \
    > "${PAYLOAD_DIR}/metadata/postgresql_version.txt"

sudo -u postgres psql \
    -d "$DB_NAME" \
    -Atqc "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" \
    > "${PAYLOAD_DIR}/metadata/database_size.txt"

{
    echo "Backup date: $(date --iso-8601=seconds)"
    echo "Hostname: $(hostname)"
    echo
    echo "OS:"
    cat /etc/os-release
    echo
    echo "Kernel:"
    uname -a
    echo
    echo "Disk:"
    df -h
    echo
    echo "Memory:"
    free -h
} > "${PAYLOAD_DIR}/metadata/server_information.txt"

dpkg-query -W \
    -f='${binary:Package},${Version}\n' \
    > "${PAYLOAD_DIR}/metadata/system_packages.csv" 2>/dev/null || true

crontab -l \
    > "${PAYLOAD_DIR}/metadata/root_crontab.txt" 2>&1 || true

if id odoo19 >/dev/null 2>&1; then
    crontab -u odoo19 -l \
        > "${PAYLOAD_DIR}/metadata/odoo19_crontab.txt" 2>&1 || true
fi

git -C "$REPO_DIR" remote -v \
    > "${PAYLOAD_DIR}/metadata/git_remotes.txt" 2>&1 || true

git -C "$REPO_DIR" rev-parse HEAD \
    > "${PAYLOAD_DIR}/metadata/git_commit.txt" 2>&1 || true

git -C "$REPO_DIR" branch --show-current \
    > "${PAYLOAD_DIR}/metadata/git_branch.txt" 2>&1 || true

git -C "$REPO_DIR" status --short \
    > "${PAYLOAD_DIR}/metadata/git_status.txt" 2>&1 || true

cat > "${PAYLOAD_DIR}/BACKUP_INFO.txt" <<EOF
Hosny Complete Odoo Backup

Backup date:
$(date --iso-8601=seconds)

Database:
$DB_NAME

Database owner:
$DB_USER

Odoo service:
$ODOO_SERVICE

Odoo configuration:
$ODOO_CONFIG

Odoo data directory:
$ODOO_DATA_DIR

Original filestore:
$FILESTORE_DIR

Git repository:
$REPO_DIR

Contents:
- PostgreSQL custom-format dump
- PostgreSQL global objects
- Complete Odoo filestore
- Custom and third-party addons
- Odoo configuration
- Nginx configuration
- Installed modules list
- Users and companies metadata
- Python and system package versions
- Git commit and repository metadata
- SHA256 checksums
EOF

echo
echo "[11/12] Creating checksums..."

(
    cd "$PAYLOAD_DIR"

    find . \
        -type f \
        ! -name "SHA256SUMS" \
        -print0 |
        sort -z |
        xargs -0 sha256sum \
        > SHA256SUMS
)

echo "Checksums created."

echo
echo "Starting Odoo before compression..."

if [[ "$ODOO_WAS_ACTIVE" -eq 1 ]]; then
    systemctl start "$ODOO_SERVICE"
    ODOO_WAS_ACTIVE=0
fi

if ! systemctl is-active --quiet "$ODOO_SERVICE"; then
    echo "WARNING: Odoo is not active. Check:"
    echo "journalctl -u $ODOO_SERVICE -n 100 --no-pager"
else
    echo "Odoo is running."
fi

echo
echo "[12/12] Compressing and encrypting backup..."

tar \
    --use-compress-program="zstd -19 -T0" \
    -cf "$PLAIN_ARCHIVE" \
    -C "$TEMP_ROOT" \
    "$(basename "$PAYLOAD_DIR")"

gpg \
    --batch \
    --yes \
    --pinentry-mode loopback \
    --passphrase-file "$PASSWORD_FILE" \
    --cipher-algo AES256 \
    --symmetric \
    --output "$ENCRYPTED_ARCHIVE" \
    "$PLAIN_ARCHIVE"

rm -f "$PLAIN_ARCHIVE"
rm -f "$PASSWORD_FILE"

sha256sum "$ENCRYPTED_ARCHIVE" \
    > "${ENCRYPTED_ARCHIVE}.sha256"

printf '%s\n' "$(basename "$ENCRYPTED_ARCHIVE")" \
    > "${BACKUP_PROJECT_DIR}/LATEST_BACKUP.txt"

BACKUP_COMPLETED=1

echo
echo "======================================================"
echo "Backup completed successfully."
echo "======================================================"
echo
echo "Encrypted backup:"
echo "$ENCRYPTED_ARCHIVE"
echo
echo "Backup size:"
du -sh "$ENCRYPTED_ARCHIVE"
echo
echo "Odoo status:"
systemctl is-active "$ODOO_SERVICE" || true
