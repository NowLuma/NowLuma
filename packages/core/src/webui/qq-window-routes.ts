import { createLogger } from '@nowluma/common/logger';
import { positiveId, validQqLabel } from '@nowluma/common/qq-windows';
import type { Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { QqInstanceError, type QqWindowControls } from '../docker-qq-instances';

const log = createLogger('QQDesktop');

function failed(c: Context, error: unknown, starting = false) {
    if (error instanceof QqInstanceError) {
        return error.code === 'QQ_NOT_FOUND'
            ? c.json({ code: error.code, message: '找不到这个 QQ 窗口' }, 404)
            : c.json({ code: error.code, message: '窗口状态已变化，请刷新后重试' }, 409);
    }

    log.warn('QQ window action failed: %s', String(error));
    return starting
        ? c.json({ code: 'QQ_LAUNCH_FAILED', message: 'QQ 启动失败' }, 500)
        : c.json({ code: 'QQ_ACTION_FAILED', message: '窗口操作失败，请查看运行日志' }, 500);
}

export function registerQqWindowRoutes(app: Hono, windows: QqWindowControls) {
    app.get('/api/processes/instances', (c) => c.json({ instances: windows.list() }));
    app.post('/api/processes/launch', async (c) => {
        try {
            return c.json(await windows.launch(), 202);
        } catch (error) {
            return failed(c, error, true);
        }
    });
    app.use('/api/processes/instances/*', bodyLimit({ maxSize: 1024 }));
    app.post('/api/processes/instances/:id/:action', async (c) => {
        const { id: rawId, action } = c.req.param();
        const id = Number(rawId);

        if (!positiveId(id) || String(id) !== rawId) {
            return c.json({ message: '窗口编号无效' }, 400);
        }

        try {
            if (action === 'start') {
                return c.json(await windows.start(id), 202);
            }

            const body = await c.req.json<{ pid?: unknown; label?: unknown }>().catch(() => null);

            if (action === 'stop') {
                if (body?.pid !== null && !positiveId(body?.pid)) {
                    return c.json({ message: '请选择要停止的 QQ' }, 400);
                }

                await windows.stop(id, body.pid);
            } else if (action === 'rename') {
                if (!validQqLabel(body?.label)) {
                    return c.json({ message: '窗口名称无效' }, 400);
                }

                windows.rename(id, body.label.trim());
            } else {
                return c.notFound();
            }

            return c.json({ success: true });
        } catch (error) {
            return failed(c, error, action === 'start');
        }
    });
}
