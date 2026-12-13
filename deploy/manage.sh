#!/usr/bin/env bash
# Nowluma management CLI
set -euo pipefail
DOCKER=(docker)
RUNNING_SCRIPT=${BASH_SOURCE[0]}
[[ $RUNNING_SCRIPT == /* ]] || RUNNING_SCRIPT="$PWD/$RUNNING_SCRIPT"
SCRIPT_ASSET_BASE=https://nowluma.github.io/NowLuma
registration="${XDG_CONFIG_HOME:-$HOME/.config}/nowluma/deployment"
cli=''
installer=0
if [[ ${BASH_SOURCE[0]##*/} == nowluma ]]; then
    cli=$RUNNING_SCRIPT
    if [[ -L $registration || ! -f $registration ]] ||
        ! { IFS= read -r SCRIPT_DIR && IFS= read -r privilege; } < "$registration"; then
        printf '%s\n' 'No deployment registered for this user. Run the Nowluma installation wizard.' >&2
        exit 1
    fi
elif [[ ${1:-} == --deployment ]]; then
    (( $# >= 4 )) || exit 2
    installer=1
    SCRIPT_DIR=$2; privilege=$3; shift 3
else
    SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
    privilege=user
fi
[[ $SCRIPT_DIR == /* && -d $SCRIPT_DIR ]] || { echo 'Invalid deployment directory.' >&2; exit 1; }
case "$privilege" in
    user) ;;
    sudo) DOCKER=(sudo docker) ;;
    *) echo 'Invalid deployment registration.' >&2; exit 1 ;;
esac
cd -- "$SCRIPT_DIR"
[[ ! -L .env && ( ! -e .env || -f .env ) ]] || { printf '%s\n' 'deploy/.env must be a regular file, not a symbolic link.' >&2; exit 1; }
read_env() {
    [[ ! -f .env ]] || awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); sub(/\r$/, ""); value=$0 } END { print value }' .env
}
LANGUAGE=${NOWLUMA_LANG:-}
[[ -n $LANGUAGE ]] || LANGUAGE=$(read_env NOWLUMA_LANG)
LANGUAGE=${LANGUAGE:-zh}
msg() { local format=$1; [[ $LANGUAGE != en ]] || format=$2; shift 2; printf "$format\n" "$@"; }
usage() { msg '用法：nowluma [start|stop|restart|logs|doctor|pull|update [版本]]\nupdate 一次更新管理脚本和镜像，默认使用最新稳定版。' 'Usage: nowluma [start|stop|restart|logs|doctor|pull|update [VERSION]]\nupdate upgrades the management script and image together. The default is the latest stable release.'; }
case "${1:-}" in -h|--help|help) usage; exit 0 ;; esac
# Only the persisted image selects published mode; ambient variables must not switch modes.
image=$(read_env NOWLUMA_IMAGE)
valid_tag() { [[ $1 =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$ && ${#1} -le 128 ]]; }
reference=${image#docker.io/}
if [[ -n $image && ! $reference =~ ^wsxyt/nowluma@sha256:[0-9a-f]{64}$ ]] &&
    { [[ $reference != wsxyt/nowluma:* ]] || ! valid_tag "${reference#wsxyt/nowluma:}"; }; then
    msg 'deploy/.env 中的 NOWLUMA_IMAGE 必须是带版本标签或摘要的官方 Docker Hub 镜像。' 'NOWLUMA_IMAGE in deploy/.env must be an official Docker Hub image with a version tag or digest.' >&2
    exit 1
fi
export NOWLUMA_IMAGE=${image:-nowluma:local}
compose() {
    local args=(-f "$SCRIPT_DIR/docker-compose.yml")
    # sudo can strip NOWLUMA_IMAGE. Both pull and up must use the candidate
    # even while the on-disk .env still selects the last healthy version.
    [[ -z $settings_tmp ]] || args+=(--env-file "$settings_tmp")
    "${DOCKER[@]}" compose "${args[@]}" "$@"
}
require_deployment() {
    [[ -n $image || -f docker/Dockerfile ]] || {
        msg '没有已保存的镜像版本，也没有可构建的源码。请重新运行安装向导或恢复 deploy/.env。' 'No saved image version or buildable source. Rerun the installer or restore deploy/.env.' >&2
        exit 1
    }
}
pull_image() {
    [[ -n $image ]] || {
        msg '源码部署请更新源码后运行 start。' 'For source deployments, update the checkout and run start.' >&2
        return 1
    }
    msg '正在拉取 %s……' 'Pulling %s…' "$image"
    if ! compose pull nowluma; then
        msg '无法拉取 %s。请检查版本标签、平台和镜像源。' 'Could not pull %s. Check the version tag, platform and registry access.' "$image" >&2
        return 3
    fi
}
write_candidate() {
    awk -v image="$image" '/^NOWLUMA_IMAGE=/ {$0="NOWLUMA_IMAGE=" image} {print}' .env > "$settings_tmp"
}
settings_tmp=''
script_update_tmp=''
staged_manager=''
staged_cli=''
cleanup() {
    [[ -z $settings_tmp ]] || rm -f -- "$settings_tmp"
    [[ -z $staged_manager ]] || rm -f -- "$staged_manager"
    [[ -z $staged_cli ]] || rm -f -- "$staged_cli"
    [[ -z $script_update_tmp ]] || rm -rf -- "$script_update_tmp"
}
trap cleanup EXIT

# Stage each replacement beside its destination, even when the CLI and the
# deployment live on different filesystems. Keep the old manager until both land.
publish_manager() {
    local payload=$1 manager="$SCRIPT_DIR/manage.sh" backup=''
    if [[ ! -f $manager || -L $manager ]]; then
        msg '请检查安装目录中的 manage.sh 文件。' 'Check manage.sh in the installation directory.' >&2
        exit 1
    fi
    if [[ -n $cli && ( -e $cli || -L $cli ) ]]; then
        [[ -f $cli && ! -L $cli ]] && grep -Fxq '# Nowluma management CLI' "$cli" || {
            msg '已有同名命令，请用 NOWLUMA_BIN_DIR 选择其他目录。' 'An unrelated nowluma command already exists. Choose another directory with NOWLUMA_BIN_DIR.' >&2
            exit 1
        }
    fi
    if ! cmp -s -- "$payload" "$manager"; then
        staged_manager=$(mktemp "$SCRIPT_DIR/.nowluma-manager.XXXXXXXX")
        install -m 0755 -- "$payload" "$staged_manager"
    fi
    if [[ -n $cli ]] && { [[ ! -x $cli ]] || ! cmp -s -- "$payload" "$cli"; }; then
        staged_cli=$(mktemp "$(dirname -- "$cli")/.nowluma-cli.XXXXXXXX")
        install -m 0755 -- "$payload" "$staged_cli"
    fi
    if [[ -z $staged_manager && -z $staged_cli ]]; then return 0; fi
    if [[ -n $staged_manager ]]; then
        if [[ -n $staged_cli ]]; then
            backup="$staged_manager.previous"
            ln -T -- "$manager" "$backup"
        fi
        if ! mv -fT -- "$staged_manager" "$manager"; then
            [[ -z $backup ]] || rm -f -- "$backup"
            exit 1
        fi
        staged_manager=''
    fi
    if [[ -n $staged_cli ]]; then
        if ! mv -fT -- "$staged_cli" "$cli"; then
            [[ -z $backup ]] || mv -fT -- "$backup" "$manager"
            exit 1
        fi
        staged_cli=''
        [[ -z $backup ]] || rm -f -- "$backup"
    fi
}

# A verified download installs both copies before it handles any image update.
if [[ $installer == 1 && ${1:-} == --install-cli ]]; then
    [[ $# -ge 2 && ( -z $2 || $2 == /*/nowluma ) && -n $image && ! -f docker/Dockerfile ]] || exit 2
    cli=$2
    shift 2
    publish_manager "$RUNNING_SCRIPT"
    (( $# )) || exit 0
fi

run_verified_update() {
    local payload checksum_line expected actual file
    script_update_tmp=$(mktemp -d "$SCRIPT_DIR/.nowluma-script-update.XXXXXXXX")
    payload="$script_update_tmp/manage.sh"
    for file in manage.sh manage.sh.sha256; do
        if ! curl -q --proto '=https' --proto-redir '=https' --fail --show-error --silent --location --retry 2 \
            --output "$script_update_tmp/$file" "$SCRIPT_ASSET_BASE/$file"; then
            msg '管理脚本下载失败，现有脚本保持不变。' 'Could not download the management script. Existing scripts are unchanged.' >&2
            exit 1
        fi
    done
    checksum_line=$(<"$payload.sha256")
    [[ $checksum_line =~ ^([a-f0-9]{64})[[:space:]]+manage\.sh$ ]] || {
        msg '管理脚本校验文件格式无效。' 'Invalid management script checksum file.' >&2
        exit 1
    }
    expected=${BASH_REMATCH[1]}
    actual=$(sha256sum -- "$payload")
    [[ ${actual%% *} == "$expected" && $(head -n 1 "$payload") == '#!/usr/bin/env bash' ]] &&
        grep -Fxq '# Nowluma management CLI' "$payload" && bash -n "$payload" || {
        msg '管理脚本校验失败，现有脚本保持不变。' 'Management script verification failed. Existing scripts are unchanged.' >&2
        exit 1
    }
    # Direct calls to deploy/manage.sh may also have a registered CLI.
    if [[ -z $cli && -f $registration && ! -L $registration && $(head -n 1 "$registration") == "$SCRIPT_DIR" ]]; then
        cli=$(type -P nowluma || true)
    fi
    # Use the new updater on this invocation, including from the interactive menu.
    bash "$payload" --deployment "$SCRIPT_DIR" "$privilege" --install-cli "$cli" "$@"
    rm -rf -- "$script_update_tmp"
    script_update_tmp=''
    image=$(read_env NOWLUMA_IMAGE)
    export NOWLUMA_IMAGE=$image
}

command -v docker >/dev/null 2>&1 || { msg '请先运行 Linux 安装向导。' 'Run the Linux installation wizard first.' >&2; exit 1; }
"${DOCKER[@]}" compose version >/dev/null 2>&1 || { msg '需要 Docker Compose v2。' 'Docker Compose v2 is required.' >&2; exit 1; }

run_action() {
if (( $# > 1 )) && [[ $1 != update || $# != 2 ]]; then usage >&2; return 2; fi
case "$1" in
    pull) pull_image ;;
    start|update)
        require_deployment
        if [[ $1 == update ]]; then
            [[ -n $image && ! -f docker/Dockerfile ]] || { msg '源码部署请更新源码后运行 start。' 'For source deployments, update the checkout and run start.' >&2; return 2; }
            local version=latest digest
            if [[ $# == 2 ]]; then
                version=${2#v}
                valid_tag "$version" || { msg '请输入已发行的版本号。' 'Use a published version number.' >&2; return 2; }
            fi
            if [[ $installer == 0 ]]; then
                run_verified_update "$@"
                return
            fi
            msg '管理脚本已更新，正在升级镜像。' 'Management script updated. Upgrading the image.'
            image="wsxyt/nowluma:$version"
            export NOWLUMA_IMAGE=$image
            settings_tmp=$(mktemp "$SCRIPT_DIR/.env.XXXXXXXX")
            write_candidate
            pull_image
            if [[ $# == 1 ]]; then
                # Select the digest this pull resolved, not a mutable tag.
                digest=$("${DOCKER[@]}" image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image" |
                    awk -F@ -v repo=wsxyt/nowluma '$1 == repo || $1 == "docker.io/" repo {print $2}' | sort -u) ||
                    digest=''
                [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || {
                    msg 'Docker 没有返回唯一的镜像摘要，原设置已保留。' \
                        'Docker did not return a single image digest; settings still select the old image.' >&2
                    return 1
                }
                image="wsxyt/nowluma@$digest"
                export NOWLUMA_IMAGE=$image
                write_candidate
            fi
        fi
        if [[ -n $image ]]; then
            if ! compose up -d --no-build --pull never --wait --wait-timeout 240; then
                if [[ -n $settings_tmp ]]; then
                    msg '新版本未通过启动检查，原设置已保留。运行 nowluma start 恢复原镜像。' \
                        'The new version failed its startup check. Settings still select the old image; run nowluma start to restore it.' >&2
                fi
                return 1
            fi
            if [[ -n $settings_tmp ]]; then
                mv -fT -- "$settings_tmp" .env
                settings_tmp=''
            fi
        else
            # Keep the build definition out of the hosted Compose file.
            compose -f - up -d --build --pull never --wait --wait-timeout 240 <<'YAML'
services:
  nowluma:
    build:
      context: ..
      dockerfile: deploy/docker/Dockerfile
      args:
        QQ_DEB_URL: ${QQ_DEB_URL:-}
        QQ_DEB_SHA256: ${QQ_DEB_SHA256:-}
YAML
        fi
        msg 'Nowluma 已通过启动检查。首次登录密码见安装输出或 logs。' 'Nowluma passed its startup check. See the installer output or logs for the first password.'
        compose port nowluma 5099
        ;;
    stop)
        # Keep all volumes, including QQ's credentials and automatic-login settings.
        compose down
        msg '已停止，设置与 QQ 用户目录已保留。' 'Stopped; settings and QQ HOME are preserved.'
        ;;
    restart)
        require_deployment
        compose restart
        compose up -d --no-recreate --no-build --pull never --wait --wait-timeout 240
        msg '重启完成，服务已恢复。' 'Restart complete; the service is healthy.'
        ;;
    logs) compose logs --follow --tail=100 nowluma ;;
    doctor)
        compose config --quiet
        compose ps
        compose exec --user 1000:1000 -T nowluma node /usr/local/lib/nowluma-healthcheck.cjs
        compose exec --user 1000:1000 -T nowluma sh -c 'id; printf "HOME=%s\nXDG_CONFIG_HOME=%s\n" "$HOME" "$XDG_CONFIG_HOME"; ls -ld /home/nowluma /home/nowluma/.config/QQ /app/config /app/data /app/logs'
        ;;
    vnc-password)
        msg '桌面使用控制台认证，无需单独密码。登录控制台后点击“打开 QQ 桌面”。' 'Desktop access uses your console session; no separate password is required. Click “打开 QQ 桌面” (Open QQ desktop).'
        ;;
    *) usage >&2; exit 2 ;;
esac
}

if (( $# )); then run_action "$@"; exit; fi
while true; do
    msg '\nNowluma\n1. 启动  2. 停止  3. 重启  4. 日志  5. 诊断  6. 拉取已选镜像  7. 升级管理脚本和镜像  0. 退出' \
        '\nNowluma\n1. Start  2. Stop  3. Restart  4. Logs  5. Diagnostics  6. Pull saved image  7. Upgrade management script and image  0. Exit'
    printf '> '
    IFS= read -r choice || exit 0
    case "$choice" in
        0) exit 0 ;;
        1) run_action start ;; 2) run_action stop ;; 3) run_action restart ;;
        4) run_action logs ;; 5) run_action doctor ;; 6) run_action pull ;;
        7) run_action update ;;
        *) msg '请选择 0–7。' 'Choose 0–7.' >&2 ;;
    esac
done
