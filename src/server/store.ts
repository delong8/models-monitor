import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type {
  HistoryResult,
  ImportProviderInput,
  McpCallOutcome,
  McpCallRecord,
  McpServerConfig,
  McpServerInput,
  ModelConfig,
  PiAgentConfig,
  PiAgentMacroPrompt,
  Provider,
  ProviderCheck,
  ProviderInput,
  RequestDetail,
  TestRecord,
  TestResult,
} from './types.js';

const HISTORY_LIMIT = 500;
const MAX_MACRO_PROMPTS = 30;

function normalizeMacroPrompts(value: unknown): PiAgentMacroPrompt[] {
  if (!Array.isArray(value)) return [];
  const macros: PiAgentMacroPrompt[] = [];
  const usedIds = new Set<string>();
  for (const entry of value.slice(0, MAX_MACRO_PROMPTS)) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    const prompt = typeof record.prompt === 'string' ? record.prompt.trim() : '';
    if (!title || !prompt) continue;
    let id =
      typeof record.id === 'string' && record.id.trim() ? record.id.trim() : randomUUID();
    if (usedIds.has(id)) id = randomUUID();
    usedIds.add(id);
    macros.push({
      id,
      title,
      prompt,
    });
  }
  return macros;
}

interface StoreFile {
  version: number;
  providers: Provider[];
  models: ModelConfig[];
  history: TestRecord[];
  mcpServers: McpServerConfig[];
  mcpHistory: McpCallRecord[];
  piAgent: PiAgentConfig;
}

/** Provider shape written before models were split out (store version 1). */
type LegacyProvider = Provider & { model?: unknown; lastTest?: TestResult };

function summarizeResult(result: TestResult): TestResult {
  const { responseBody, responseHeaders, responseTruncated, ...summary } = result;
  return summary;
}

/**
 * Tiny JSON-file store. A local single-process tool does not need a database;
 * writes go through a temp file + rename so a crash never truncates the file.
 */
export class ProviderStore {
  private writeQueue: Promise<void> = Promise.resolve();

  private constructor(
    private readonly file: string,
    private providers: Provider[],
    private models: ModelConfig[],
    private history: TestRecord[],
    private mcpServers: McpServerConfig[],
    private mcpHistory: McpCallRecord[],
    private piAgent: PiAgentConfig,
  ) {}

  static async open(dataDir: string): Promise<ProviderStore> {
    const file = path.resolve(dataDir, 'providers.json');
    await mkdir(path.dirname(file), { recursive: true });

    let providers: Provider[] = [];
    let models: ModelConfig[] = [];
    let history: TestRecord[] = [];
    let mcpServers: McpServerConfig[] = [];
    let mcpHistory: McpCallRecord[] = [];
    let piAgent: PiAgentConfig = {
      providerId: null,
      model: '',
      mcpServerIds: [],
      systemPrompt: '',
      macroPrompts: [],
    };
    let migrated = false;

    try {
      const parsed = JSON.parse(await readFile(file, 'utf8')) as Partial<StoreFile>;
      if (Array.isArray(parsed.models)) models = parsed.models;
      if (Array.isArray(parsed.history)) history = parsed.history;
      if (Array.isArray(parsed.mcpServers)) mcpServers = parsed.mcpServers;
      if (Array.isArray(parsed.mcpHistory)) mcpHistory = parsed.mcpHistory;
      if (parsed.version !== 6) migrated = true;

      const rawPiAgent = (parsed as Partial<StoreFile>).piAgent;
      if (rawPiAgent && typeof rawPiAgent === 'object') {
        piAgent = {
          providerId:
            typeof rawPiAgent.providerId === 'string' && rawPiAgent.providerId
              ? rawPiAgent.providerId
              : null,
          model: typeof rawPiAgent.model === 'string' ? rawPiAgent.model : '',
          mcpServerIds: Array.isArray(rawPiAgent.mcpServerIds)
            ? [...new Set(rawPiAgent.mcpServerIds.filter((id): id is string => typeof id === 'string'))]
            : [],
          systemPrompt:
            typeof rawPiAgent.systemPrompt === 'string' ? rawPiAgent.systemPrompt : '',
          macroPrompts: normalizeMacroPrompts(rawPiAgent.macroPrompts),
        };
      }

      if (Array.isArray(parsed.providers)) {
        for (const raw of parsed.providers as LegacyProvider[]) {
          const provider: LegacyProvider = { ...raw };

          // v1 stored a single model + last test on the provider: move them into models.
          const legacyModel = typeof provider.model === 'string' ? provider.model.trim() : '';
          if (legacyModel) {
            if (!models.some((entry) => entry.providerId === provider.id && entry.name === legacyModel)) {
              models.push({
                id: randomUUID(),
                providerId: provider.id,
                name: legacyModel,
                createdAt: provider.createdAt,
                updatedAt: provider.updatedAt,
                ...(provider.lastTest ? { lastTest: summarizeResult(provider.lastTest) } : {}),
              });
            }
            migrated = true;
          }
          if ('model' in provider) {
            delete provider.model;
            migrated = true;
          }
          if ('lastTest' in provider) {
            delete provider.lastTest;
            migrated = true;
          }

          providers.push(provider);
        }
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }

    // Drop references that no longer resolve, so a deleted provider/MCP server
    // does not leave pi agent pointing at missing configuration.
    const providerExists =
      piAgent.providerId !== null && providers.some((entry) => entry.id === piAgent.providerId);
    if (!providerExists) {
      if (piAgent.providerId !== null || piAgent.model) migrated = true;
      piAgent = { ...piAgent, providerId: null, model: '' };
    } else if (
      piAgent.model &&
      !models.some(
        (entry) => entry.providerId === piAgent.providerId && entry.name === piAgent.model,
      )
    ) {
      piAgent = { ...piAgent, model: '' };
      migrated = true;
    }
    const knownMcpIds = new Set(mcpServers.map((server) => server.id));
    const selectedMcpIds = piAgent.mcpServerIds.filter((id) => knownMcpIds.has(id));
    if (selectedMcpIds.length !== piAgent.mcpServerIds.length) {
      piAgent = { ...piAgent, mcpServerIds: selectedMcpIds };
      migrated = true;
    }

    const store = new ProviderStore(
      file,
      providers,
      models,
      history,
      mcpServers,
      mcpHistory,
      piAgent,
    );
    if (migrated) await store.persist();
    return store;
  }

  list(): Provider[] {
    return [...this.providers];
  }

  get(id: string): Provider | undefined {
    return this.providers.find((provider) => provider.id === id);
  }

  modelsFor(providerId: string): ModelConfig[] {
    return this.models
      .filter((model) => model.providerId === providerId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  historyList(limit = 20, providerId?: string, offset = 0): TestRecord[] {
    const size = Math.max(1, Math.min(limit, HISTORY_LIMIT));
    const start = Math.max(0, offset);
    const records = providerId
      ? this.history.filter((record) => record.providerId === providerId)
      : this.history;
    return records.slice(start, start + size);
  }

  historyCount(providerId?: string): number {
    return providerId
      ? this.history.filter((record) => record.providerId === providerId).length
      : this.history.length;
  }

  historyRecord(id: string): TestRecord | undefined {
    return this.history.find((record) => record.id === id);
  }

  /** Removes request history for one provider (or all providers when omitted). */
  async clearHistory(providerId?: string): Promise<number> {
    const before = this.history.length;
    this.history = providerId
      ? this.history.filter((record) => record.providerId !== providerId)
      : [];
    const removed = before - this.history.length;
    if (removed > 0) await this.persist();
    return removed;
  }

  async create(input: ProviderInput): Promise<Provider> {
    const now = new Date().toISOString();
    const provider: Provider = {
      id: randomUUID(),
      name: input.name,
      kind: input.kind,
      baseUrl: input.baseUrl,
      apiKey: input.apiKey ?? '',
      createdAt: now,
      updatedAt: now,
    };
    this.providers.unshift(provider);
    await this.persist();
    return provider;
  }

  async update(id: string, patch: Partial<ProviderInput>): Promise<Provider | undefined> {
    const provider = this.get(id);
    if (!provider) return undefined;

    provider.name = patch.name ?? provider.name;
    provider.kind = patch.kind ?? provider.kind;
    provider.baseUrl = patch.baseUrl ?? provider.baseUrl;
    if (patch.apiKey) provider.apiKey = patch.apiKey;
    provider.updatedAt = new Date().toISOString();

    await this.persist();
    return provider;
  }

  async remove(id: string): Promise<boolean> {
    const index = this.providers.findIndex((provider) => provider.id === id);
    if (index === -1) return false;

    this.providers.splice(index, 1);
    this.models = this.models.filter((model) => model.providerId !== id);
    this.history = this.history.filter((record) => record.providerId !== id);
    if (this.piAgent.providerId === id) {
      this.piAgent = { ...this.piAgent, providerId: null, model: '' };
    }
    await this.persist();
    return true;
  }

  async setCheck(id: string, check: ProviderCheck): Promise<Provider | undefined> {
    const provider = this.get(id);
    if (!provider) return undefined;

    provider.lastCheck = check;
    provider.updatedAt = check.checkedAt;
    await this.persist();
    return provider;
  }

  /** Adds a model manually; returns the existing record when the name exists. */
  async addModel(
    providerId: string,
    name: string,
  ): Promise<{ model: ModelConfig; created: boolean } | undefined> {
    const provider = this.get(providerId);
    if (!provider) return undefined;

    const existing = this.models.find(
      (entry) => entry.providerId === providerId && entry.name === name,
    );
    if (existing) return { model: existing, created: false };

    const now = new Date().toISOString();
    const model: ModelConfig = {
      id: randomUUID(),
      providerId,
      name,
      createdAt: now,
      updatedAt: now,
    };
    this.models.push(model);
    await this.persist();
    return { model, created: true };
  }

  async removeModel(id: string): Promise<boolean> {
    const index = this.models.findIndex((model) => model.id === id);
    if (index === -1) return false;

    const removed = this.models[index];
    this.models.splice(index, 1);
    if (
      removed &&
      this.piAgent.providerId === removed.providerId &&
      this.piAgent.model === removed.name
    ) {
      this.piAgent = { ...this.piAgent, model: '' };
    }
    await this.persist();
    return true;
  }

  /**
   * Adds providers (and their models) from an exported config file.
   * Providers matching an existing one (kind + baseUrl + name) are reused and
   * only their missing models are added, so importing the same file twice is a no-op.
   */
  async importProviders(
    inputs: ImportProviderInput[],
  ): Promise<{ imported: number; skipped: number; models: number }> {
    const now = new Date().toISOString();
    let imported = 0;
    let skipped = 0;
    let models = 0;

    for (const input of inputs) {
      let provider = this.providers.find(
        (entry) =>
          entry.kind === input.kind &&
          entry.baseUrl === input.baseUrl &&
          entry.name === input.name,
      );

      if (provider) {
        skipped += 1;
      } else {
        provider = {
          id: randomUUID(),
          name: input.name,
          kind: input.kind,
          baseUrl: input.baseUrl,
          apiKey: input.apiKey ?? '',
          createdAt: now,
          updatedAt: now,
        };
        this.providers.unshift(provider);
        imported += 1;
      }

      const providerId = provider.id;
      for (const name of input.models) {
        if (this.models.some((entry) => entry.providerId === providerId && entry.name === name)) {
          continue;
        }
        this.models.push({
          id: randomUUID(),
          providerId,
          name,
          createdAt: now,
          updatedAt: now,
        });
        models += 1;
      }
    }

    if (imported > 0 || models > 0) await this.persist();
    return { imported, skipped, models };
  }

  listMcpServers(): McpServerConfig[] {
    return [...this.mcpServers];
  }

  getMcpServer(id: string): McpServerConfig | undefined {
    return this.mcpServers.find((server) => server.id === id);
  }

  async createMcpServer(input: McpServerInput): Promise<McpServerConfig> {
    const now = new Date().toISOString();
    const server: McpServerConfig = {
      id: randomUUID(),
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.mcpServers.unshift(server);
    await this.persist();
    return server;
  }

  async updateMcpServer(
    id: string,
    input: McpServerInput,
  ): Promise<McpServerConfig | undefined> {
    const server = this.getMcpServer(id);
    if (!server) return undefined;

    Object.assign(server, input, { updatedAt: new Date().toISOString() });
    await this.persist();
    return server;
  }

  async removeMcpServer(id: string): Promise<boolean> {
    const index = this.mcpServers.findIndex((server) => server.id === id);
    if (index === -1) return false;

    this.mcpServers.splice(index, 1);
    this.mcpHistory = this.mcpHistory.filter((record) => record.mcpServerId !== id);
    if (this.piAgent.mcpServerIds.includes(id)) {
      this.piAgent = {
        ...this.piAgent,
        mcpServerIds: this.piAgent.mcpServerIds.filter((entry) => entry !== id),
      };
    }
    await this.persist();
    return true;
  }

  /**
   * Adds MCP servers from an exported MCP config file. An entry matching an
   * existing server (same name, transport and command/URL) is skipped, so
   * importing the same file twice is a no-op.
   */
  async importMcpServers(
    inputs: McpServerInput[],
  ): Promise<{ imported: number; skipped: number }> {
    const now = new Date().toISOString();
    let imported = 0;
    let skipped = 0;

    for (const input of inputs) {
      const existing = this.mcpServers.find(
        (entry) =>
          entry.name === input.name &&
          entry.transport === input.transport &&
          (input.transport === 'stdio' ? entry.command === input.command : entry.url === input.url),
      );
      if (existing) {
        skipped += 1;
        continue;
      }

      this.mcpServers.unshift({
        id: randomUUID(),
        ...input,
        createdAt: now,
        updatedAt: now,
      });
      imported += 1;
    }

    if (imported > 0) await this.persist();
    return { imported, skipped };
  }

  mcpHistoryList(serverId: string, limit = 20, offset = 0): McpCallRecord[] {
    const size = Math.max(1, Math.min(limit, HISTORY_LIMIT));
    const start = Math.max(0, offset);
    return this.mcpHistory
      .filter((record) => record.mcpServerId === serverId)
      .slice(start, start + size);
  }

  mcpHistoryCount(serverId: string): number {
    return this.mcpHistory.filter((record) => record.mcpServerId === serverId).length;
  }

  async clearMcpHistory(serverId: string): Promise<number> {
    const before = this.mcpHistory.length;
    this.mcpHistory = this.mcpHistory.filter(
      (record) => record.mcpServerId !== serverId,
    );
    const removed = before - this.mcpHistory.length;
    if (removed > 0) await this.persist();
    return removed;
  }

  async recordMcpCall(
    serverId: string,
    serverName: string,
    outcome: McpCallOutcome,
  ): Promise<McpCallRecord> {
    const record: McpCallRecord = {
      id: randomUUID(),
      mcpServerId: serverId,
      mcpServerName: serverName,
      ...outcome,
    };
    this.mcpHistory.unshift(record);
    if (this.mcpHistory.length > HISTORY_LIMIT) {
      this.mcpHistory.length = HISTORY_LIMIT;
    }
    await this.persist();
    return record;
  }

  getPiAgentConfig(): PiAgentConfig {
    return {
      providerId: this.piAgent.providerId,
      model: this.piAgent.model,
      mcpServerIds: [...this.piAgent.mcpServerIds],
      systemPrompt: this.piAgent.systemPrompt,
      macroPrompts: this.piAgent.macroPrompts.map((macro) => ({ ...macro })),
    };
  }

  async setPiAgentConfig(config: PiAgentConfig): Promise<PiAgentConfig> {
    this.piAgent = {
      providerId: config.providerId,
      model: config.model,
      mcpServerIds: [...new Set(config.mcpServerIds)],
      systemPrompt: config.systemPrompt,
      macroPrompts: config.macroPrompts.map((macro) => ({ ...macro })),
    };
    await this.persist();
    return this.getPiAgentConfig();
  }

  async recordTest(
    providerId: string | null,
    providerName: string,
    model: string,
    result: TestResult,
    request?: RequestDetail,
    requestType: 'chat' | 'embedding' | 'rerank' = 'chat',
  ): Promise<void> {
    if (providerId) {
      const provider = this.get(providerId);
      if (provider) {
        provider.updatedAt = result.testedAt;

        // Keep only the summary on the model; the full payload lives in history.
        const summary = summarizeResult(result);
        const existing = this.models.find(
          (entry) => entry.providerId === providerId && entry.name === model,
        );
        if (existing) {
          existing.lastTest = summary;
          existing.updatedAt = result.testedAt;
        } else {
          this.models.push({
            id: randomUUID(),
            providerId,
            name: model,
            createdAt: result.testedAt,
            updatedAt: result.testedAt,
            lastTest: summary,
          });
        }
      }
    }

    this.history.unshift({
      id: randomUUID(),
      type: requestType,
      providerId,
      providerName,
      model,
      result,
      ...(request ? { request } : {}),
    });
    this.trimHistory();

    await this.persist();
  }

  /** Records one capability-probe request without touching the model's test status. */
  async recordProbe(
    providerId: string | null,
    providerName: string,
    model: string,
    result: TestResult,
    request?: RequestDetail,
  ): Promise<void> {
    this.history.unshift({
      id: randomUUID(),
      type: 'probe',
      providerId,
      providerName,
      model,
      result,
      ...(request ? { request } : {}),
    });
    this.trimHistory();

    await this.persist();
  }

  /** Records a model-list request (connectivity check / auto discovery). */
  async recordModelList(
    providerId: string | null,
    providerName: string,
    result: HistoryResult,
    request?: RequestDetail,
  ): Promise<void> {
    this.history.unshift({
      id: randomUUID(),
      type: 'model-list',
      providerId,
      providerName,
      result,
      ...(request ? { request } : {}),
    });
    this.trimHistory();

    await this.persist();
  }

  private trimHistory(): void {
    if (this.history.length > HISTORY_LIMIT) {
      this.history.length = HISTORY_LIMIT;
    }
  }

  private async persist(): Promise<void> {
    // Serialize writes: concurrent requests share one temp path, and a second
    // rename would otherwise fail after the first write consumed it.
    const write = this.writeQueue
      .catch(() => undefined)
      .then(async () => {
        const payload: StoreFile = {
          version: 6,
          providers: this.providers,
          models: this.models,
          history: this.history,
          mcpServers: this.mcpServers,
          mcpHistory: this.mcpHistory,
          piAgent: this.piAgent,
        };
        const tmp = `${this.file}.${process.pid}.${randomUUID()}.tmp`;
        try {
          await writeFile(tmp, JSON.stringify(payload, null, 2), 'utf8');
          await rename(tmp, this.file);
        } catch (error) {
          await rm(tmp, { force: true }).catch(() => undefined);
          throw error;
        }
      });
    this.writeQueue = write;
    await write;
  }
}
