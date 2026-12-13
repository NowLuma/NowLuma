import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite';
import { rewriteSentrySource } from '../../tools/sentry-source';
import { APP_VERSION } from '@nowluma/common/version';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { injectWebuiTarget, resolveWebuiTarget } from '@nowluma/common/webui-target';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadMaps = !!process.env.SENTRY_AUTH_TOKEN;

export default defineConfig({
    plugins: [
        tailwindcss(),
        react(),
        {
            name: 'webui-runtime-target',
            // Production builds are target-neutral. Core injects the deployment at request time.
            apply: 'serve',
            transformIndexHtml: {
                order: 'pre',
                handler: (html) =>
                    injectWebuiTarget(html, resolveWebuiTarget(process.env.NOWLUMA_WEBUI_TARGET)),
            },
        },
        uploadMaps &&
            sentryVitePlugin({
                org: 'xyteam',
                project: 'nowluma-frontend',
                release: { name: `nowluma@${APP_VERSION}`, create: false, finalize: false },
                sourcemaps: {
                    rewriteSources: rewriteSentrySource,
                    filesToDeleteAfterUpload: ['../../dist/client/**/*.map'],
                },
            }),
    ],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
        },
    },
    server: {
        port: 5178,
        strictPort: false,
        proxy: {
            '/api': { target: 'http://localhost:5099', changeOrigin: true, ws: true },
            '/avatar': { target: 'http://localhost:5099', changeOrigin: true },
        },
    },
    build: {
        sourcemap: uploadMaps ? 'hidden' : false,
        // Emit into the monorepo-root dist/client so the bundled core can serve it via Hono.
        outDir: '../../dist/client',
        emptyOutDir: true,
    },
});
