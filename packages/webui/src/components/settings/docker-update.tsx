import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { parseVersion } from '@nowluma/common/semver';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';
import { copyText } from '@/lib/utils';
import { Segmented } from './settings-controls';

const MANAGED_IMAGE = 'wsxyt/nowluma';
const MAX_TAG_LENGTH = 128;
// Keep interpolation to the spelling accepted by deploy/install.sh and
// deploy/manage.sh: canonical core + optional prerelease, never build metadata
// (Docker tags cannot contain "+").
const DEPLOY_TAG = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export type DockerUpdateMethod = 'script' | 'compose' | 'run';

export interface DockerUpdatePlan {
    tag: string;
    image: string;
    script: string;
    compose: string;
    pull: string;
}

/**
 * Turn an untrusted release version into the exact commands shown to the user.
 * Invalid or Docker-unsafe versions produce no plan at all, so no substring of
 * them can reach a command.
 */
export function dockerUpdatePlan(version: string, current?: string): DockerUpdatePlan | null {
    const parsed = parseVersion(version);

    if (!parsed || parsed.build.length > 0) {
        return null;
    }

    if (version.length > MAX_TAG_LENGTH || !DEPLOY_TAG.test(version)) {
        return null;
    }

    // An up-to-date stable installation needs a reusable command, not a pin
    // that would keep pulling the same version after the next release.
    const tag = current === version && !parsed.prerelease.length ? 'latest' : version;
    const image = `${MANAGED_IMAGE}:${tag}`;

    return {
        tag,
        image,
        // Without a version the installer pulls the official latest stable
        // image; prerelease users must name the release they selected.
        script: parsed.prerelease.length ? `nowluma update ${tag}` : 'nowluma update',
        compose: 'docker compose pull && docker compose up -d',
        pull: `docker pull ${image}`,
    };
}

export function DockerUpdate({ version, current }: { version: string; current?: string }) {
    const t = useT();
    const plan = dockerUpdatePlan(version, current);
    const [method, setMethod] = useState<DockerUpdateMethod>('script');
    const [copied, setCopied] = useState(false);
    const [copyFailed, setCopyFailed] = useState(false);

    if (!plan) {
        return (
            <p role="alert" className="py-3 text-xs text-destructive">
                {t(
                    '无法验证目标版本，未生成更新命令。请在服务器上按部署文档更新镜像。',
                    'The target version could not be verified, so no update commands are shown. Update the image on the server using the deployment guide.',
                )}
            </p>
        );
    }

    const command =
        method === 'script' ? plan.script : method === 'compose' ? plan.compose : plan.pull;
    // Canonical prerelease tags always contain "-" after validation.
    const prerelease = plan.tag.includes('-');

    const selectMethod = (next: DockerUpdateMethod) => {
        setMethod(next);
        setCopied(false);
        setCopyFailed(false);
    };

    const copy = async () => {
        const ok = await copyText(command);
        setCopied(ok);
        setCopyFailed(!ok);

        if (ok) {
            window.setTimeout(() => setCopied(false), 1600);
        }
    };

    return (
        <div className="flex min-w-0 flex-col gap-2.5 py-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
                {t(
                    '选择安装方式，在服务器上运行更新命令。',
                    'Choose your installation method and run the command on the server.',
                )}
            </p>
            <Segmented
                value={method}
                onChange={selectMethod}
                options={[
                    { value: 'script', label: t('脚本', 'Script') },
                    { value: 'compose', label: 'Compose' },
                    { value: 'run', label: 'docker run' },
                ]}
            />
            {method === 'script' && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {prerelease
                        ? t(
                              '升级管理脚本，安装所选预览版。',
                              'Update the management script and install the selected preview release.',
                          )
                        : t(
                              '一条命令升级管理脚本和镜像，默认使用最新稳定版。',
                              'Update the management script and image together to the latest stable release.',
                          )}
                </p>
            )}
            {method === 'compose' && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                        '手动 Compose：先将 Compose 文件中的镜像改为 ',
                        'Manual Compose: first set the image in the Compose file to ',
                    )}
                    <code className="break-all font-mono text-[11px] text-foreground">
                        {plan.image}
                    </code>
                    {t('，再运行：', ', then run:')}
                </p>
            )}
            {method === 'run' && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {t('docker run：拉取新镜像：', 'docker run: pull the new image:')}
                </p>
            )}
            <div
                data-tutorial-control="docker-update-command"
                className="ui-glass-field flex min-w-0 flex-col gap-2 rounded-[var(--radius)] border p-2.5 sm:flex-row sm:items-center"
            >
                <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed">
                    <code>{command}</code>
                </pre>
                <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    className="w-full shrink-0 sm:w-auto"
                    onClick={() => void copy()}
                >
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? t('已复制', 'Copied') : t('复制命令', 'Copy command')}
                </Button>
            </div>
            {method === 'run' && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(
                        '拉取后，用原来的端口、数据卷和环境变量重新创建容器。',
                        'Recreate the container with the original ports, volumes and environment.',
                    )}
                </p>
            )}
            {copyFailed && (
                <p role="alert" className="text-xs text-destructive">
                    {t(
                        '复制失败。请选择命令手动复制。',
                        'Copy failed. Select the command to copy it manually.',
                    )}
                </p>
            )}
        </div>
    );
}
