import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, errorMessage } from './api';
import { AddModelModal } from './components/AddModelModal';
import { ConfigDrawer } from './components/ConfigDrawer';
import { DeepInfoModal } from './components/DeepInfoModal';
import { DetailDrawer } from './components/DetailDrawer';
import { GlobalSettingsModal } from './components/GlobalSettingsModal';
import { HistoryPanel } from './components/HistoryPanel';
import { McpCallDrawer } from './components/McpCallDrawer';
import { McpDrawer } from './components/McpDrawer';
import { McpHistoryPanel } from './components/McpHistoryPanel';
import { McpPanel } from './components/McpPanel';
import { ModelInfoModal } from './components/ModelInfoModal';
import { ModelsPanel } from './components/ModelsPanel';
import { Sidebar } from './components/Sidebar';
import type {
  AddModelResponse,
  DeepInfoResponse,
  DeepProbeResult,
  DeepProbeRun,
  HistoryResponse,
  ImportResult,
  McpCallRecord,
  McpHistoryResponse,
  McpServerConfig,
  McpServersResponse,
  McpTestResponse,
  ModelInfo,
  ModelInfoResponse,
  ModelProfile,
  ModelTypeSummary,
  ProviderCheck,
  ProviderCheckResponse,
  ProvidersResponse,
  PublicProvider,
  TestRecord,
  TestResponse,
  TestResult,
} from './types';
import { themeLabel, useTheme } from './theme';
import { DEFAULT_PROMPT, HISTORY_PAGE_SIZE } from './utils';

type ToastKind = 'info' | 'ok' | 'error' | 'warn';
type ToastState = { message: string; type: ToastKind };

export function App() {
  const [providers, setProviders] = useState<PublicProvider[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'providers' | 'mcp'>('providers');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { preference: themePreference, resolved: resolvedTheme, setPreference } = useTheme();

  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [mcpSelectedId, setMcpSelectedId] = useState<string | null>(null);
  const [mcpLoading, setMcpLoading] = useState(true);
  const [mcpError, setMcpError] = useState('');
  const [mcpDrawerOpen, setMcpDrawerOpen] = useState(false);
  const [mcpEditing, setMcpEditing] = useState<McpServerConfig | null>(null);

  const [mcpHistory, setMcpHistory] = useState<McpCallRecord[]>([]);
  const [mcpHistoryTotal, setMcpHistoryTotal] = useState(0);
  const [mcpHistoryPage, setMcpHistoryPage] = useState(1);
  const [mcpHistoryAnimateKey, setMcpHistoryAnimateKey] = useState(0);
  const [mcpHistoryLoading, setMcpHistoryLoading] = useState(false);
  const [mcpDetailRecord, setMcpDetailRecord] = useState<McpCallRecord | null>(null);
  const [mcpMethod, setMcpMethod] = useState('tools/list');
  const [mcpParamsText, setMcpParamsText] = useState('{}');
  const [mcpTimeoutMs, setMcpTimeoutMs] = useState(60000);
  const [mcpTesting, setMcpTesting] = useState(false);
  const [mcpTestRecord, setMcpTestRecord] = useState<McpCallRecord | null>(null);

  const [discovered, setDiscovered] = useState<string[]>([]);
  const [modelTypes, setModelTypes] = useState<Record<string, ModelTypeSummary>>({});
  const [modelProfiles, setModelProfiles] = useState<Record<string, ModelProfile>>({});
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set());
  const [check, setCheck] = useState<ProviderCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkingAll, setCheckingAll] = useState<{ current: number; total: number } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testingAllModels, setTestingAllModels] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const [modelInput, setModelInput] = useState('');
  const [result, setResult] = useState<TestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [timeoutMs, setTimeoutMs] = useState(20000);

  const [history, setHistory] = useState<TestRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyAnimateKey, setHistoryAnimateKey] = useState(0);

  const [configOpen, setConfigOpen] = useState(false);
  const [addModelOpen, setAddModelOpen] = useState(false);
  const [configProviderId, setConfigProviderId] = useState<string | null>(null);
  const [detailRecord, setDetailRecord] = useState<TestRecord | null>(null);
  const [detailMode, setDetailMode] = useState<'structured' | 'raw'>('structured');
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [deepInfo, setDeepInfo] = useState<{
    model: string;
    providerName: string;
    probing: boolean;
    probes: DeepProbeResult[];
    error?: string;
  } | null>(null);
  const deepRunRef = useRef(0);
  const [deepResults, setDeepResults] = useState<Record<string, DeepProbeRun>>({});
  const [toast, setToast] = useState<ToastState | null>(null);

  const selectedProvider = useMemo(
    () => providers.find((provider) => provider.id === selectedId) ?? null,
    [providers, selectedId],
  );
  const configProvider = useMemo(
    () => providers.find((provider) => provider.id === configProviderId) ?? null,
    [providers, configProviderId],
  );
  const selectedMcp = useMemo(
    () => mcpServers.find((server) => server.id === mcpSelectedId) ?? null,
    [mcpServers, mcpSelectedId],
  );

  const mergedModels = useMemo(() => {
    const saved = new Map((selectedProvider?.models ?? []).map((model) => [model.name, model]));
    const names = [...new Set([...discovered, ...saved.keys()])].sort((a, b) => a.localeCompare(b));
    return { names, saved };
  }, [selectedProvider, discovered]);

  // Deep-identification runs are keyed by provider + model so switching
  // providers never shows another provider's measured capabilities.
  const modelDeepResults = useMemo(() => {
    if (!selectedProvider) return {} as Record<string, DeepProbeRun>;
    const prefix = `${selectedProvider.id}:`;
    const result: Record<string, DeepProbeRun> = {};
    for (const [key, value] of Object.entries(deepResults)) {
      if (key.startsWith(prefix)) result[key.slice(prefix.length)] = value;
    }
    return result;
  }, [deepResults, selectedProvider]);

  const notify = useCallback((message: string, type: ToastKind = 'info') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const mcpSelectedRef = useRef<string | null>(null);
  useEffect(() => {
    mcpSelectedRef.current = mcpSelectedId;
  }, [mcpSelectedId]);

  const historySeq = useRef(0);
  const fetchHistory = useCallback(
    async (providerId: string | null, page = 1, animate = false) => {
      if (!providerId) {
        historySeq.current += 1;
        setHistory([]);
        setHistoryTotal(0);
        setHistoryPage(1);
        return;
      }

      const seq = ++historySeq.current;
      try {
        const data = await api<HistoryResponse>(
          `/api/history?limit=${HISTORY_PAGE_SIZE}&offset=${(page - 1) * HISTORY_PAGE_SIZE}&providerId=${encodeURIComponent(providerId)}`,
        );
        if (seq !== historySeq.current) return;

        const total = data.total ?? 0;
        const totalPages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
        if (page > totalPages) {
          return fetchHistory(providerId, totalPages, animate);
        }

        setHistory(data.history ?? []);
        setHistoryTotal(total);
        setHistoryPage(page);
        if (animate) setHistoryAnimateKey((key) => key + 1);
      } catch (err) {
        if (seq === historySeq.current) {
          notify(`加载测试记录失败：${errorMessage(err)}`, 'error');
        }
      }
    },
    [notify],
  );

  const checkSeq = useRef(0);
  const runCheck = useCallback(
    async (providerId: string) => {
      const seq = ++checkSeq.current;
      setChecking(true);
      setCheckingId(providerId);
      setCheck(null);
      setDiscovered([]);
      setModelTypes({});
      setModelProfiles({});

      try {
        const data = await api<ProviderCheckResponse>('/api/provider-check', {
          method: 'POST',
          body: JSON.stringify({ providerId }),
        });
        if (seq !== checkSeq.current) return;

        setCheck(data.provider?.lastCheck ?? data.check);
        setDiscovered(data.models ?? []);
        setModelTypes(data.modelTypes ?? {});
        setModelProfiles(data.modelProfiles ?? {});
        const updated = data.provider;
        if (updated) {
          setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
      } catch (err) {
        if (seq !== checkSeq.current) return;
        setCheck({
          ok: false,
          checkedAt: new Date().toISOString(),
          latencyMs: 0,
          error: errorMessage(err),
        });
      } finally {
        if (seq === checkSeq.current) {
          setChecking(false);
          setCheckingId(null);
        }
      }

      await fetchHistory(providerId, 1, true);
    },
    [fetchHistory],
  );

  const fetchMcpServers = useCallback(async () => {
    setMcpLoading(true);
    setMcpError('');
    try {
      const data = await api<McpServersResponse>('/api/mcp-servers');
      setMcpServers(data.servers ?? []);
    } catch (err) {
      setMcpError(errorMessage(err));
    } finally {
      setMcpLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMcpServers();
  }, [fetchMcpServers]);

  const mcpHistorySeq = useRef(0);
  const fetchMcpHistory = useCallback(
    async (serverId: string | null, page = 1, animate = false) => {
      if (!serverId) {
        mcpHistorySeq.current += 1;
        setMcpHistory([]);
        setMcpHistoryTotal(0);
        setMcpHistoryPage(1);
        setMcpHistoryLoading(false);
        return;
      }

      const seq = ++mcpHistorySeq.current;
      setMcpHistoryLoading(true);
      try {
        const data = await api<McpHistoryResponse>(
          `/api/mcp-servers/${encodeURIComponent(serverId)}/history?limit=${HISTORY_PAGE_SIZE}&offset=${(page - 1) * HISTORY_PAGE_SIZE}`,
        );
        if (seq !== mcpHistorySeq.current) return;

        const total = data.total ?? 0;
        const totalPages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
        if (page > totalPages) {
          await fetchMcpHistory(serverId, totalPages, animate);
          return;
        }

        setMcpHistory(data.history ?? []);
        setMcpHistoryTotal(total);
        setMcpHistoryPage(page);
        if (animate) setMcpHistoryAnimateKey((key) => key + 1);
      } catch (err) {
        if (seq === mcpHistorySeq.current) {
          notify(`加载 MCP 调用记录失败：${errorMessage(err)}`, 'error');
        }
      } finally {
        if (seq === mcpHistorySeq.current) setMcpHistoryLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    setMcpTestRecord(null);
    setMcpMethod('tools/list');
    setMcpParamsText('{}');
    setMcpHistory([]);
    setMcpHistoryTotal(0);
    setMcpHistoryPage(1);
    if (!mcpSelectedId) {
      void fetchMcpHistory(null);
      return;
    }
    void fetchMcpHistory(mcpSelectedId, 1, false);
  }, [mcpSelectedId, fetchMcpHistory]);

  useEffect(() => {
    if (sidebarTab === 'mcp' && !mcpSelectedId && mcpServers.length > 0) {
      setMcpSelectedId(mcpServers[0].id);
    }
  }, [sidebarTab, mcpSelectedId, mcpServers]);

  // Initial providers load.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await api<ProvidersResponse>('/api/providers');
        if (!alive) return;
        setProviders(data.providers);
        setSelectedId(data.providers[0]?.id ?? null);
      } catch (err) {
        if (alive) notify(`初始化失败：${errorMessage(err)}`, 'error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [notify]);

  // Selection changes: reset per-provider view, check provider, load history.
  useEffect(() => {
    setAddModelOpen(false);
    if (!selectedId) {
      setCheck(null);
      setDiscovered([]);
      setModelTypes({});
      setModelProfiles({});
      setExpandedModels(new Set());
      setChecking(false);
      setCheckingId(null);
      setModelInput('');
      setResult(null);
      void fetchHistory(null);
      return;
    }

    setModelInput('');
    setResult(null);
    void runCheck(selectedId);
    void fetchHistory(selectedId, 1, false);
  }, [selectedId, runCheck, fetchHistory]);

  const closeDeepInfo = () => {
    deepRunRef.current += 1;
    setDeepInfo(null);
  };

  useEffect(() => {
    const hasOverlay = Boolean(
      configOpen ||
        detailRecord ||
        modelInfo ||
        deepInfo ||
        addModelOpen ||
        mcpDrawerOpen ||
        mcpDetailRecord ||
        settingsOpen,
    );
    document.body.classList.toggle('modal-open', hasOverlay);
  }, [
    configOpen,
    detailRecord,
    modelInfo,
    deepInfo,
    addModelOpen,
    mcpDrawerOpen,
    mcpDetailRecord,
    settingsOpen,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (mcpDetailRecord) {
        setMcpDetailRecord(null);
        return;
      }
      if (mcpDrawerOpen) {
        setMcpDrawerOpen(false);
        return;
      }
      if (addModelOpen) {
        setAddModelOpen(false);
        return;
      }
      if (deepInfo) {
        deepRunRef.current += 1;
        setDeepInfo(null);
        return;
      }
      if (modelInfo) {
        setModelInfo(null);
        return;
      }
      if (configOpen) {
        setConfigOpen(false);
        return;
      }
      if (detailRecord) setDetailRecord(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modelInfo,
    configOpen,
    detailRecord,
    deepInfo,
    addModelOpen,
    mcpDrawerOpen,
    mcpDetailRecord,
    settingsOpen,
  ]);

  const selectProvider = (id: string) => setSelectedId(id);

  const openConfig = (id: string | null) => {
    setConfigProviderId(id);
    setConfigOpen(true);
  };

  const editProvider = (id: string) => {
    setSelectedId(id);
    openConfig(id);
  };

  const handleSaved = (saved: PublicProvider) => {
    const wasCreating = configProviderId === null;
    setProviders((prev) =>
      prev.some((provider) => provider.id === saved.id)
        ? prev.map((provider) => (provider.id === saved.id ? saved : provider))
        : [saved, ...prev],
    );
    if (wasCreating) {
      setConfigOpen(false);
      setConfigProviderId(null);
    } else {
      setConfigProviderId(saved.id);
    }
    notify('Provider 已保存', 'ok');

    if (selectedId === saved.id) {
      void runCheck(saved.id);
      void fetchHistory(saved.id, 1, false);
    } else {
      setSelectedId(saved.id);
    }
  };

  const handleModelAdded = (data: AddModelResponse) => {
    setProviders((prev) =>
      prev.map((provider) => (provider.id === data.provider.id ? data.provider : provider)),
    );
    setAddModelOpen(false);
    setModelInput(data.model.name);
    setResult(null);
    notify(
      data.created ? `已添加模型「${data.model.name}」` : `模型「${data.model.name}」已在列表中`,
      data.created ? 'ok' : 'warn',
    );
  };

  const openMcpDrawer = (server: McpServerConfig | null) => {
    if (server) {
      setMcpSelectedId(server.id);
      setSidebarTab('mcp');
    }
    setMcpEditing(server);
    setMcpDrawerOpen(true);
  };

  const handleMcpSaved = (saved: McpServerConfig) => {
    setMcpServers((prev) =>
      prev.some((server) => server.id === saved.id)
        ? prev.map((server) => (server.id === saved.id ? saved : server))
        : [saved, ...prev],
    );
    setMcpDrawerOpen(false);
    setMcpEditing(null);
    setMcpError('');
    setSidebarTab('mcp');
    if (mcpSelectedId === saved.id) setMcpTestRecord(null);
    setMcpSelectedId(saved.id);
    notify('MCP 配置已保存', 'ok');
  };

  const deleteMcpServer = async (id: string): Promise<boolean> => {
    const server = mcpServers.find((entry) => entry.id === id);
    if (!server) return false;
    if (!window.confirm(`确定删除 MCP 服务「${server.name}」？`)) return false;

    try {
      await api(`/api/mcp-servers/${id}`, { method: 'DELETE' });
      setMcpServers((prev) => prev.filter((entry) => entry.id !== id));
      setMcpError('');
      if (mcpEditing?.id === id) {
        setMcpDrawerOpen(false);
        setMcpEditing(null);
      }
      if (mcpSelectedId === id) {
        setMcpSelectedId(null);
        setMcpTestRecord(null);
        setMcpDetailRecord(null);
        setMcpHistory([]);
        setMcpHistoryTotal(0);
        setMcpHistoryPage(1);
      }
      notify('已删除 MCP 配置', 'ok');
      return true;
    } catch (err) {
      notify(errorMessage(err), 'error');
      return false;
    }
  };

  const testMcp = async () => {
    if (!selectedMcp) return notify('请先选择 MCP 服务', 'warn');
    if (mcpTesting) return notify('正在调用 MCP，请稍候', 'warn');

    const method = mcpMethod.trim();
    if (!method) return notify('请填写 MCP 方法', 'warn');

    let params: unknown;
    const paramsText = mcpParamsText.trim();
    if (paramsText) {
      try {
        params = JSON.parse(paramsText);
      } catch {
        return notify('参数不是合法 JSON', 'error');
      }
    }

    const server = selectedMcp;
    const timeout = Math.min(Math.max(Math.round(mcpTimeoutMs) || 60000, 1000), 120000);
    setMcpTesting(true);

    try {
      const data = await api<McpTestResponse>(
        `/api/mcp-servers/${encodeURIComponent(server.id)}/test`,
        {
          method: 'POST',
          body: JSON.stringify({
            method,
            ...(params !== undefined ? { params } : {}),
            timeoutMs: timeout,
          }),
        },
      );

      if (mcpSelectedRef.current === server.id) {
        setMcpTestRecord(data.record);
        await fetchMcpHistory(server.id, 1, true);
      }
      notify(
        data.record.ok ? 'MCP 调用成功' : `MCP 调用失败：${data.record.error ?? '未知错误'}`,
        data.record.ok ? 'ok' : 'error',
      );
    } catch (err) {
      notify(`MCP 调用失败：${errorMessage(err)}`, 'error');
    } finally {
      setMcpTesting(false);
    }
  };

  const clearMcpHistory = async () => {
    if (!selectedMcp || mcpHistoryTotal === 0) return;
    if (
      !window.confirm(
        `清空「${selectedMcp.name}」的 ${mcpHistoryTotal} 条调用记录？此操作不可撤销。`,
      )
    ) {
      return;
    }

    const server = selectedMcp;
    try {
      const data = await api<{ removed: number }>(
        `/api/mcp-servers/${encodeURIComponent(server.id)}/history`,
        { method: 'DELETE' },
      );
      if (mcpSelectedRef.current === server.id) {
        setMcpHistory([]);
        setMcpHistoryTotal(0);
        setMcpHistoryPage(1);
      }
      notify(`已清除 ${Number(data.removed) || 0} 条 MCP 调用记录`, 'ok');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const deleteProvider = async (id: string) => {
    const provider = providers.find((entry) => entry.id === id);
    if (!provider) return;
    if (!window.confirm(`确定删除「${provider.name}」？其模型记录与历史会一并删除。`)) return;

    try {
      await api(`/api/providers/${id}`, { method: 'DELETE' });
      setProviders((prev) => prev.filter((entry) => entry.id !== id));

      setDeepResults((prev) => {
        const prefix = `${id}:`;
        return Object.fromEntries(
          Object.entries(prev).filter(([key]) => !key.startsWith(prefix)),
        );
      });
      if (selectedId === id) {
        setSelectedId(null);
        setConfigOpen(false);
        setDetailRecord(null);
        setModelInfo(null);
        setDeepInfo(null);
      } else if (configProviderId === id) {
        setConfigOpen(false);
        setConfigProviderId(null);
      }
      notify('已删除', 'ok');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const testModel = async (modelOverride?: string) => {
    if (testingAllModels) return notify('正在批量测试模型，请稍候', 'warn');
    if (!selectedProvider) return notify('请先选择 Provider，再选择模型测试', 'warn');
    const model = (modelOverride ?? modelInput).trim();
    if (!model) return notify('请选择或输入模型 ID', 'warn');

    setModelInput(model);
    setTesting(true);
    setTestingId(selectedProvider.id);

    const timeout = Math.min(Math.max(Math.round(timeoutMs) || 20000, 1000), 120000);

    try {
      const data = await api<TestResponse>('/api/test', {
        method: 'POST',
        body: JSON.stringify({
          providerId: selectedProvider.id,
          kind: selectedProvider.kind,
          baseUrl: selectedProvider.baseUrl,
          model,
          prompt: prompt.trim() || DEFAULT_PROMPT,
          timeoutMs: timeout,
        }),
      });

      const updated = data.provider;
      if (updated) {
        setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      }
      setResult(data.result);
      await fetchHistory(selectedProvider.id, 1, true);
    } catch (err) {
      setResult({
        ok: false,
        testedAt: new Date().toISOString(),
        latencyMs: 0,
        model,
        error: errorMessage(err),
      });
      notify(errorMessage(err), 'error');
    } finally {
      setTesting(false);
      setTestingId(null);
    }
  };

  const testAllModels = async () => {
    if (testingAllModels) return;
    if (!selectedProvider) return notify('请先选择 Provider', 'warn');

    const provider = selectedProvider;
    const models = [...mergedModels.names];
    if (models.length === 0) {
      notify('当前 Provider 没有可测试的模型', 'warn');
      return;
    }

    const timeout = Math.min(Math.max(Math.round(timeoutMs) || 20000, 1000), 120000);
    const promptText = prompt.trim() || DEFAULT_PROMPT;
    let success = 0;
    let failed = 0;

    setTestingAllModels({ current: 0, total: models.length });

    try {
      for (let index = 0; index < models.length; index += 1) {
        if (selectedIdRef.current !== provider.id) break;
        const model = models[index];
        setTestingAllModels({ current: index + 1, total: models.length });

        try {
          const data = await api<TestResponse>('/api/test', {
            method: 'POST',
            body: JSON.stringify({
              providerId: provider.id,
              kind: provider.kind,
              baseUrl: provider.baseUrl,
              model,
              prompt: promptText,
              timeoutMs: timeout,
            }),
          });

          const updated = data.provider;
          if (updated) {
            setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }
          if (data.result.ok) success += 1;
          else failed += 1;
        } catch (err) {
          failed += 1;
          notify(`${model}：${errorMessage(err)}`, 'error');
        }

        if (selectedIdRef.current !== provider.id) break;

        // Surface each request immediately in the history panel.
        await fetchHistory(provider.id, 1, true);
      }

      if (selectedIdRef.current === provider.id) {
        notify(
          `全部测试完成：成功 ${success} 个，失败 ${failed} 个`,
          failed > 0 ? 'warn' : 'ok',
        );
      }
    } finally {
      setTestingAllModels(null);
    }
  };

  const identifyModel = async (modelOverride?: string) => {
    if (testingAllModels) return notify('正在批量测试模型，请稍候', 'warn');
    if (!selectedProvider) return notify('请先选择 Provider，再识别模型', 'warn');
    const model = (modelOverride ?? modelInput).trim();
    if (!model) return notify('请选择或输入模型 ID', 'warn');

    setModelInput(model);
    setIdentifying(true);
    const timeout = Math.min(Math.max(Math.round(timeoutMs) || 20000, 1000), 120000);

    try {
      const data = await api<ModelInfoResponse>('/api/model-info', {
        method: 'POST',
        body: JSON.stringify({
          providerId: selectedProvider.id,
          kind: selectedProvider.kind,
          baseUrl: selectedProvider.baseUrl,
          model,
          timeoutMs: timeout,
        }),
      });

      setModelTypes((prev) => ({
        ...prev,
        [data.info.model]: {
          category: data.info.profile.category,
          label: data.info.profile.categoryLabel,
        },
      }));
      setModelProfiles((prev) => ({ ...prev, [data.info.model]: data.info.profile }));
      setModelInfo(data.info);
      await fetchHistory(selectedProvider.id, 1, true);
    } catch (err) {
      notify(errorMessage(err), 'error');
    } finally {
      setIdentifying(false);
    }
  };

  const deepIdentifyModel = async (modelOverride?: string) => {
    if (deepInfo?.probing) return notify('正在进行深度识别，请稍候', 'warn');
    if (!selectedProvider) return notify('请先选择 Provider', 'warn');

    const model = (modelOverride ?? modelInput).trim();
    if (!model) return notify('请选择或输入模型 ID', 'warn');

    const category = modelTypes[model]?.category;
    if (category && category !== 'chat' && category !== 'reasoning') {
      return notify('该模型类型暂不支持深度识别', 'warn');
    }

    const probeCount = selectedProvider.kind === 'anthropic' ? 4 : 6;
    const maxProbeTokens = selectedProvider.kind === 'openai-responses' ? 64 : 16;
    if (
      !window.confirm(
        `深度识别会向该模型发送约 ${probeCount} 个短探测请求（每个输出不超过 ${maxProbeTokens} tokens），可能产生少量费用。继续？`,
      )
    ) {
      return;
    }

    const provider = selectedProvider;
    const runId = ++deepRunRef.current;
    const timeout = Math.min(Math.max(Math.round(timeoutMs) || 20000, 1000), 120000);

    setModelInput(model);
    setDeepInfo({ model, providerName: provider.name, probing: true, probes: [] });

    try {
      const data = await api<DeepInfoResponse>('/api/model-deep-info', {
        method: 'POST',
        body: JSON.stringify({
          providerId: provider.id,
          kind: provider.kind,
          baseUrl: provider.baseUrl,
          model,
          timeoutMs: timeout,
        }),
      });

      if (runId === deepRunRef.current) {
        setDeepInfo({
          model,
          providerName: provider.name,
          probing: false,
          probes: data.probes,
        });
        if (data.probes.length > 0) {
          setDeepResults((prev) => ({
            ...prev,
            [`${provider.id}:${model}`]: {
              testedAt: new Date().toISOString(),
              probes: data.probes,
            },
          }));
        }
      }
      if (selectedIdRef.current === provider.id) {
        await fetchHistory(provider.id, 1, true);
      }
    } catch (err) {
      if (runId === deepRunRef.current) {
        setDeepInfo((prev) =>
          prev ? { ...prev, probing: false, error: errorMessage(err) } : null,
        );
      }
      notify(errorMessage(err), 'error');
    }
  };

  const removeModel = async (id: string) => {
    if (!selectedProvider) return;
    const model = selectedProvider.models.find((entry) => entry.id === id);
    if (!model) return;
    if (!window.confirm(`移除模型记录「${model.name}」？历史记录不会删除。`)) return;

    try {
      await api(`/api/models/${id}`, { method: 'DELETE' });
      const providerId = selectedProvider.id;
      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId
            ? { ...p, models: (p.models ?? []).filter((entry) => entry.id !== id) }
            : p,
        ),
      );
      setDeepResults((prev) => {
        const key = `${providerId}:${model.name}`;
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (modelInput.trim() === model.name) {
        setModelInput('');
        setResult(null);
      }
      notify('已移除模型记录', 'ok');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const clearHistory = async () => {
    if (!selectedProvider || historyTotal === 0) return;
    if (
      !window.confirm(
        `清除「${selectedProvider.name}」的 ${historyTotal} 条请求记录？此操作不可撤销。`,
      )
    ) {
      return;
    }

    try {
      const data = await api<{ removed: number }>(
        `/api/history?providerId=${encodeURIComponent(selectedProvider.id)}`,
        { method: 'DELETE' },
      );
      setHistory([]);
      setHistoryTotal(0);
      setHistoryPage(1);
      notify(`已清除 ${Number(data.removed) || 0} 条请求记录`, 'ok');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const reloadProviders = useCallback(
    async (preferred?: string | null) => {
      const data = await api<ProvidersResponse>('/api/providers');
      setProviders(data.providers);
      setSelectedId((current) => {
        const target = preferred ?? current;
        if (target && data.providers.some((provider) => provider.id === target)) return target;
        return data.providers[0]?.id ?? null;
      });
      return data.providers;
    },
    [],
  );

  const exportConfig = async () => {
    const includesKeys = providers.some((provider) => provider.hasApiKey);
    if (
      includesKeys &&
      !window.confirm('导出的配置文件会包含完整 API Key，请妥善保管。继续导出？')
    ) {
      return;
    }

    try {
      const response = await fetch('/api/config/export');
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || `导出失败（HTTP ${response.status}）`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `models-monitor-config-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(
        includesKeys ? '已导出配置（含 API Key，请妥善保管）' : '已导出配置',
        'ok',
      );
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  };

  const importConfig = async (file: File) => {
    try {
      const text = await file.text();
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error('文件不是合法的 JSON');
      }

      const list =
        Array.isArray(data) ? data : (data as { providers?: unknown })?.providers;
      if (!Array.isArray(list) || list.length === 0) {
        throw new Error('文件里没有可导入的 Provider 配置');
      }
      if (list.length > 200) {
        throw new Error('单次最多导入 200 个 Provider');
      }

      const hasKeys = list.some(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          typeof (entry as { apiKey?: unknown }).apiKey === 'string' &&
          (entry as { apiKey: string }).apiKey.trim(),
      );
      const hint = hasKeys
        ? '文件中的 API Key 会一并导入。'
        : '文件不含 API Key，导入后需要手动补齐。';
      if (
        !window.confirm(
          `将导入 ${list.length} 个 Provider（名称和地址相同的会自动合并）。${hint}继续？`,
        )
      ) {
        return;
      }

      const result = await api<ImportResult>('/api/config/import', {
        method: 'POST',
        body: JSON.stringify({ providers: list }),
      });

      await reloadProviders(selectedId);
      notify(
        `导入完成：新增 ${result.imported} 个 Provider、${result.models} 个模型，合并 ${result.skipped} 个 Provider`,
        result.imported > 0 || result.models > 0 ? 'ok' : 'warn',
      );
    } catch (err) {
      notify(`导入失败：${errorMessage(err)}`, 'error');
    }
  };

  const testAllProviders = async () => {
    if (providers.length === 0) {
      notify('还没有可检测的 Provider', 'warn');
      return;
    }

    const list = [...providers];
    setCheckingAll({ current: 0, total: list.length });

    try {
      for (let index = 0; index < list.length; index += 1) {
        const provider = list[index];
        setCheckingAll({ current: index + 1, total: list.length });
        setCheckingId(provider.id);

        try {
          const data = await api<ProviderCheckResponse>('/api/provider-check', {
            method: 'POST',
            body: JSON.stringify({ providerId: provider.id }),
          });
          const updated = data.provider;
          if (updated) {
            setProviders((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }
          if (selectedId === provider.id) {
            setCheck(updated?.lastCheck ?? data.check);
            setDiscovered(data.models ?? []);
            setModelTypes(data.modelTypes ?? {});
            setModelProfiles(data.modelProfiles ?? {});
          }
        } catch (err) {
          notify(`${provider.name}：${errorMessage(err)}`, 'error');
        } finally {
          setCheckingId(null);
        }
      }

      if (selectedId) await fetchHistory(selectedId, 1, true);

      const fresh = await api<ProvidersResponse>('/api/providers');
      setProviders(fresh.providers);
      const failed = fresh.providers.filter((p) => p.lastCheck && !p.lastCheck.ok).length;
      notify(
        failed > 0
          ? `检测完成：${failed} 个 Provider 连通失败`
          : '检测完成：全部 Provider 连通正常',
        failed > 0 ? 'warn' : 'ok',
      );
    } finally {
      setCheckingAll(null);
    }
  };

  const toggleModelExpanded = (name: string) => {
    setExpandedModels((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div className="app">
      <main className="layout">
        <Sidebar
          tab={sidebarTab}
          onTabChange={setSidebarTab}
          providers={providers}
          selectedId={selectedId}
          checkingId={checkingId}
          testingId={testingId}
          checkingAll={checkingAll}
          onSelect={selectProvider}
          onEdit={editProvider}
          onDelete={(id) => void deleteProvider(id)}
          onNew={() => openConfig(null)}
          onExport={() => void exportConfig()}
          onImport={(file) => void importConfig(file)}
          onTestAll={() => void testAllProviders()}
          mcpServers={mcpServers}
          selectedMcpId={mcpSelectedId}
          onSelectMcp={(id) => {
            setMcpSelectedId(id);
            setSidebarTab('mcp');
          }}
          mcpLoading={mcpLoading}
          mcpError={mcpError}
          onRetryMcp={() => void fetchMcpServers()}
          onNewMcp={() => openMcpDrawer(null)}
          onEditMcp={openMcpDrawer}
          onDeleteMcp={(id) => void deleteMcpServer(id)}
          themeLabel={themeLabel(themePreference)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {/* Both branches keep an explicit key so a tab switch swaps the whole
            grid cell instead of reconciling across the two panel types. */}
        {sidebarTab === 'mcp' ? (
          <McpPanel
            key={`mcp:${selectedMcp?.id ?? 'empty-mcp'}`}
            server={selectedMcp}
            method={mcpMethod}
            paramsText={mcpParamsText}
            timeoutMs={mcpTimeoutMs}
            testing={mcpTesting}
            result={mcpTestRecord}
            onMethodChange={setMcpMethod}
            onParamsChange={setMcpParamsText}
            onTimeoutChange={setMcpTimeoutMs}
            onTest={() => void testMcp()}
            onEdit={() => {
              if (selectedMcp) openMcpDrawer(selectedMcp);
            }}
            onNew={() => openMcpDrawer(null)}
          />
        ) : (
          <ModelsPanel
            key="models"
            provider={selectedProvider}
            names={mergedModels.names}
            savedModels={mergedModels.saved}
            modelTypes={modelTypes}
            modelProfiles={modelProfiles}
            expandedModels={expandedModels}
            onToggleExpand={toggleModelExpanded}
            checking={checking}
            check={check}
            modelInput={modelInput}
            result={result}
            testing={testing}
            identifying={identifying}
            prompt={prompt}
            timeoutMs={timeoutMs}
            onModelInput={(value) => {
              setModelInput(value);
              setResult(null);
            }}
            onSelectModel={(name) => {
              setModelInput(name);
              const model = mergedModels.saved.get(name);
              setResult(model?.lastTest ?? null);
            }}
            onTestModel={(model) => void testModel(model)}
            onIdentifyModel={(model) => void identifyModel(model)}
            testingAllModels={testingAllModels}
            onTestAllModels={() => void testAllModels()}
            onAddModel={() => {
              if (!selectedProvider) return notify('请先选择 Provider', 'warn');
              setAddModelOpen(true);
            }}
            deepProbing={deepInfo?.probing ?? false}
            deepResults={modelDeepResults}
            onDeepIdentifyModel={(model) => void deepIdentifyModel(model)}
            onRefresh={() => {
              if (selectedId) void runCheck(selectedId);
            }}
            onRemoveModel={(id) => void removeModel(id)}
            onPromptChange={setPrompt}
            onTimeoutChange={setTimeoutMs}
          />
        )}

        {sidebarTab === 'mcp' ? (
          <McpHistoryPanel
            key={`mcp-history:${selectedMcp?.id ?? 'empty-mcp-history'}`}
            server={selectedMcp}
            records={mcpHistory}
            total={mcpHistoryTotal}
            page={mcpHistoryPage}
            loading={mcpHistoryLoading}
            animateKey={mcpHistoryAnimateKey}
            onPage={(page) => {
              if (selectedMcp) void fetchMcpHistory(selectedMcp.id, page, false);
            }}
            onClear={() => void clearMcpHistory()}
            onOpen={(record) => setMcpDetailRecord(record)}
          />
        ) : (
          <HistoryPanel
            key="history"
            recordList={history}
            total={historyTotal}
            page={historyPage}
            provider={selectedProvider}
            animateKey={historyAnimateKey}
            onPage={(page) => {
              if (selectedProvider) void fetchHistory(selectedProvider.id, page, false);
            }}
            onClear={() => void clearHistory()}
            onOpen={(record) => setDetailRecord(record)}
          />
        )}
      </main>

      {configOpen ? (
        <ConfigDrawer
          key={configProviderId ?? 'new'}
          provider={configProvider}
          onClose={() => setConfigOpen(false)}
          onSaved={handleSaved}
          onDelete={(id) => void deleteProvider(id)}
          notify={notify}
        />
      ) : null}

      {mcpDrawerOpen ? (
        <McpDrawer
          key={mcpEditing?.id ?? 'new-mcp'}
          server={mcpEditing}
          onClose={() => setMcpDrawerOpen(false)}
          onSaved={handleMcpSaved}
          onDelete={(id) => void deleteMcpServer(id)}
          notify={notify}
        />
      ) : null}

      {mcpDetailRecord ? (
        <McpCallDrawer
          key={mcpDetailRecord.id}
          record={mcpDetailRecord}
          onClose={() => setMcpDetailRecord(null)}
          notify={notify}
        />
      ) : null}

      {detailRecord ? (
        <DetailDrawer
          key={detailRecord.id}
          record={detailRecord}
          mode={detailMode}
          onModeChange={setDetailMode}
          onClose={() => setDetailRecord(null)}
          notify={notify}
        />
      ) : null}

      {addModelOpen && selectedProvider ? (
        <AddModelModal
          provider={selectedProvider}
          onClose={() => setAddModelOpen(false)}
          onAdded={handleModelAdded}
        />
      ) : null}

      {deepInfo ? (
        <DeepInfoModal
          model={deepInfo.model}
          providerName={deepInfo.providerName}
          probing={deepInfo.probing}
          probes={deepInfo.probes}
          error={deepInfo.error}
          profile={modelProfiles[deepInfo.model]}
          onClose={closeDeepInfo}
        />
      ) : null}

      {modelInfo ? (
        <ModelInfoModal
          info={modelInfo}
          providerHasKey={selectedProvider?.hasApiKey ?? false}
          timeoutMs={timeoutMs}
          onClose={() => setModelInfo(null)}
        />
      ) : null}

      {settingsOpen ? (
        <GlobalSettingsModal
          preference={themePreference}
          resolved={resolvedTheme}
          onChange={setPreference}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      <div id="toast" className={`toast${toast ? ` show ${toast.type}` : ''}`} role="status">
        {toast?.message ?? ''}
      </div>
    </div>
  );
}
