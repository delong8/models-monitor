import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../api';
import type { McpServerConfig, McpTransport } from '../types';

interface McpDrawerProps {
  server: McpServerConfig | null;
  onClose: () => void;
  onSaved: (server: McpServerConfig) => void;
  onDelete: (id: string) => void;
  notify: (message: string, type?: 'info' | 'ok' | 'error' | 'warn') => void;
}

function pairsToText(pairs: Record<string, string> | undefined): string {
  if (!pairs) return '';
  return Object.entries(pairs)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

function parsePairs(text: string, field: string): Record<string, string> {
  const result: Record<string, string> = {};
  text.split('\n').forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) {
      throw new Error(`${field}第 ${index + 1} 行格式应为 KEY=VALUE`);
    }
    const key = trimmed.slice(0, separator).trim();
    if (!key) throw new Error(`${field}第 ${index + 1} 行的键不能为空`);
    result[key] = trimmed.slice(separator + 1).trim();
  });
  return result;
}

export function McpDrawer(props: McpDrawerProps) {
  const { server } = props;
  const [name, setName] = useState(server?.name ?? '');
  const [description, setDescription] = useState(server?.description ?? '');
  const [transport, setTransport] = useState<McpTransport>(server?.transport ?? 'stdio');
  const [command, setCommand] = useState(server?.command ?? '');
  const [argsText, setArgsText] = useState(server?.args.join('\n') ?? '');
  const [envText, setEnvText] = useState(pairsToText(server?.env));
  const [url, setUrl] = useState(server?.url ?? '');
  const [headersText, setHeadersText] = useState(pairsToText(server?.headers));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ message: string; type: '' | 'ok' | 'error' }>({
    message: '',
    type: '',
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setStatus({ message: '请填写名称', type: 'error' });
    if (transport === 'stdio' && !command.trim()) {
      return setStatus({ message: 'stdio 模式需要填写启动命令', type: 'error' });
    }
    if (transport !== 'stdio') {
      if (!url.trim()) return setStatus({ message: '请填写服务 URL', type: 'error' });
      try {
        const parsed = new URL(url.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('invalid protocol');
        }
      } catch {
        return setStatus({ message: '服务 URL 必须是合法的 http(s) 地址', type: 'error' });
      }
    }

    let env: Record<string, string> = {};
    let headers: Record<string, string> = {};
    try {
      if (transport === 'stdio') env = parsePairs(envText, '环境变量');
      else headers = parsePairs(headersText, '请求头');
    } catch (err) {
      return setStatus({ message: errorMessage(err), type: 'error' });
    }

    const payload = {
      name: name.trim(),
      description: description.trim(),
      transport,
      command: transport === 'stdio' ? command.trim() : '',
      args:
        transport === 'stdio'
          ? argsText
              .split('\n')
              .map((entry) => entry.trim())
              .filter(Boolean)
          : [],
      env,
      url: transport === 'stdio' ? '' : url.trim(),
      headers,
    };

    setSaving(true);
    setStatus({ message: '', type: '' });
    try {
      const data = await api<{ server: McpServerConfig }>(
        server ? `/api/mcp-servers/${server.id}` : '/api/mcp-servers',
        { method: server ? 'PUT' : 'POST', body: JSON.stringify(payload) },
      );
      setStatus({ message: '已保存', type: 'ok' });
      props.onSaved(data.server);
    } catch (err) {
      const message = errorMessage(err);
      setStatus({ message, type: 'error' });
      props.notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="mcp-drawer"
      className="drawer config-drawer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-editor-title"
    >
      <div className="drawer-backdrop" onClick={props.onClose} />
      <aside className="drawer-panel">
        <div className="drawer-head">
          <div>
            <h2 id="mcp-editor-title">{server?.name ?? '新建 MCP 服务'}</h2>
            <p className="drawer-sub">MCP Server 配置</p>
          </div>
          <div className="drawer-actions">
            {server ? (
              <button
                id="btn-delete-mcp"
                className="btn btn-danger btn-sm"
                type="button"
                onClick={() => props.onDelete(server.id)}
              >
                删除
              </button>
            ) : null}
            <button
              id="btn-close-mcp"
              className="btn btn-sm"
              type="button"
              onClick={props.onClose}
            >
              关闭
            </button>
          </div>
        </div>

        <div className="drawer-body config-body">
          <form id="mcp-form" className="form mcp-form" noValidate onSubmit={submit}>
            <div className="grid-2">
              <label className="field">
                <span className="label">名称</span>
                <input
                  id="f-mcp-name"
                  type="text"
                  maxLength={80}
                  placeholder="Filesystem"
                  autoComplete="off"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <div className="field">
                <span className="label">传输方式</span>
                <div
                  id="f-mcp-transport"
                  className="mcp-transport-switch"
                  role="radiogroup"
                  aria-label="传输方式"
                >
                  {(
                    [
                      { value: 'stdio', label: 'stdio', hint: '本地进程' },
                      { value: 'sse', label: 'SSE', hint: '远程事件流' },
                      { value: 'http', label: 'HTTP', hint: '远程调用' },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      className={transport === option.value ? 'active' : ''}
                      type="button"
                      role="radio"
                      aria-checked={transport === option.value}
                      onClick={() => setTransport(option.value as McpTransport)}
                    >
                      <strong>{option.label}</strong>
                      <span>{option.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <p className="mcp-transport-hint">
              {transport === 'stdio'
                ? '通过本地命令启动 MCP 进程；当前仅保存配置，不会执行命令。'
                : transport === 'sse'
                  ? '通过 HTTP+SSE 事件流连接远程 MCP 服务，可配置鉴权请求头。'
                  : '通过 HTTP 请求调用远程 MCP 服务（Streamable HTTP），可配置鉴权请求头。'}
            </p>

            <label className="field">
              <span className="label">
                描述 <small>可选</small>
              </span>
              <input
                id="f-mcp-description"
                type="text"
                maxLength={300}
                placeholder="这个 MCP 服务提供什么能力"
                autoComplete="off"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>

            {transport === 'stdio' ? (
              <>
                <label className="field">
                  <span className="label">启动命令</span>
                  <input
                    id="f-mcp-command"
                    className="mono-input"
                    type="text"
                    placeholder="npx"
                    spellCheck={false}
                    autoComplete="off"
                    value={command}
                    onChange={(event) => setCommand(event.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="label">
                    参数 <small>每行一个</small>
                  </span>
                  <textarea
                    id="f-mcp-args"
                    className="mono-input"
                    rows={4}
                    placeholder={'-y\n@modelcontextprotocol/server-filesystem\n/path/to/dir'}
                    spellCheck={false}
                    value={argsText}
                    onChange={(event) => setArgsText(event.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="label">
                    环境变量 <small>每行 KEY=VALUE</small>
                  </span>
                  <textarea
                    id="f-mcp-env"
                    className="mono-input"
                    rows={4}
                    placeholder={'API_KEY=sk-...\nLOG_LEVEL=info'}
                    spellCheck={false}
                    value={envText}
                    onChange={(event) => setEnvText(event.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span className="label">
                    {transport === 'http' ? 'HTTP 服务 URL' : 'SSE 服务 URL'}
                  </span>
                  <input
                    id="f-mcp-url"
                    className="mono-input"
                    type="text"
                    placeholder={
                      transport === 'sse'
                        ? 'https://example.com/sse'
                        : 'https://example.com/mcp'
                    }
                    spellCheck={false}
                    autoComplete="off"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                  />
                </label>

                <label className="field">
                  <span className="label">
                    HTTP 请求头 <small>每行 KEY=VALUE</small>
                  </span>
                  <textarea
                    id="f-mcp-headers"
                    className="mono-input"
                    rows={5}
                    placeholder={'Authorization=Bearer ...\nX-Api-Key=...'}
                    spellCheck={false}
                    value={headersText}
                    onChange={(event) => setHeadersText(event.target.value)}
                  />
                </label>
              </>
            )}

            <div className="mcp-note">
              这里仅保存 MCP 服务配置，不会启动本地进程或连接远程服务。环境变量与请求头可能包含密钥，均只保存在本机
              <code>data/providers.json</code>。
            </div>

            <div className="form-actions">
              <button id="btn-save-mcp" className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? '保存中…' : '保存'}
              </button>
              <span
                id="mcp-form-status"
                className={`form-status${status.type ? ` ${status.type}` : ''}`}
                role="status"
              >
                {status.message}
              </span>
            </div>
          </form>
        </div>
      </aside>
    </div>
  );
}
