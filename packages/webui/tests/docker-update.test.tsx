import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DockerUpdate, dockerUpdatePlan } from '../src/components/settings/docker-update';
import { LocaleProvider } from '../src/i18n';

describe('dockerUpdatePlan', () => {
    it('builds managed, Compose and docker run commands for a stable tag', () => {
        expect(dockerUpdatePlan('2.7.0')).toEqual({
            tag: '2.7.0',
            image: 'wsxyt/nowluma:2.7.0',
            script: 'nowluma update',
            compose: 'docker compose pull && docker compose up -d',
            pull: 'docker pull wsxyt/nowluma:2.7.0',
        });
    });

    it('keeps everyday commands usable after the next stable release', () => {
        expect(dockerUpdatePlan('2.7.0', '2.7.0')).toMatchObject({
            script: 'nowluma update',
            image: 'wsxyt/nowluma:latest',
            pull: 'docker pull wsxyt/nowluma:latest',
        });
        expect(dockerUpdatePlan('2.7.0-rc.1', '2.7.0-rc.1')?.script).toBe(
            'nowluma update 2.7.0-rc.1',
        );
    });

    it('preserves a prerelease tag in every command', () => {
        expect(dockerUpdatePlan('2.7.0-rc.1')).toEqual({
            tag: '2.7.0-rc.1',
            image: 'wsxyt/nowluma:2.7.0-rc.1',
            script: 'nowluma update 2.7.0-rc.1',
            compose: 'docker compose pull && docker compose up -d',
            pull: 'docker pull wsxyt/nowluma:2.7.0-rc.1',
        });
    });

    it.each([
        '',
        'v2.7.0',
        ' 2.7.0',
        '2.7.0\n',
        '2.7',
        '2.7.0.1',
        '02.7.0',
        '2.7.0-rc.01',
        '2.7.0+build.1',
        '2.7.0-rc.1+build.1',
        '2.7.0; docker compose down -v',
        '$(curl -s https://example.com)',
        'latest',
    ])('rejects invalid or Docker-unsafe version %j', (version) => {
        expect(dockerUpdatePlan(version)).toBeNull();
        expect(dockerUpdatePlan(version, version)).toBeNull();
    });

    it('enforces the deployment tag length limit', () => {
        expect(dockerUpdatePlan(`2.7.0-${'a'.repeat(122)}`)).not.toBeNull();
        expect(dockerUpdatePlan(`2.7.0-${'a'.repeat(123)}`)).toBeNull();
    });
});

describe('DockerUpdate', () => {
    it('defaults to the latest-stable script and offers all three methods', () => {
        const html = renderToStaticMarkup(
            <LocaleProvider fixed="en">
                <DockerUpdate version="2.7.0" />
            </LocaleProvider>,
        );

        expect(html).toContain('>Script<');
        expect(html).toContain('>Compose<');
        expect(html).toContain('>docker run<');
        expect(html).toContain('<code>nowluma update</code>');
        expect(html).not.toContain('nowluma update 2.7.0');
        expect(html).toContain('latest stable release');
        expect(html).toContain('Copy command');
    });

    it('keeps an explicit version for a prerelease', () => {
        const html = renderToStaticMarkup(
            <LocaleProvider fixed="en">
                <DockerUpdate version="2.7.0-rc.1" />
            </LocaleProvider>,
        );

        expect(html).toContain('<code>nowluma update 2.7.0-rc.1</code>');
        expect(html).toContain('selected preview release');
    });

    it('shows no commands or untrusted text for an invalid version', () => {
        const version = '2.7.0; docker compose down -v';
        const html = renderToStaticMarkup(
            <LocaleProvider fixed="en">
                <DockerUpdate version={version} />
            </LocaleProvider>,
        );

        expect(html).toContain('role="alert"');
        expect(html).toContain('could not be verified');
        expect(html).not.toContain(version);
        expect(html).not.toContain('docker compose');
        expect(html).not.toContain('wsxyt/nowluma');
        expect(html).not.toContain('nowluma update');
    });
});
