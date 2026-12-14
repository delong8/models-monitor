# Models Monitor

配置大模型 Provider 与 MCP 服务，并在本地桌面应用里验证模型连通性。**Electron + TypeScript** 桌面运行时，主进程内嵌 **Fastify 5** 服务，界面使用 **React 19 + Vite**，生产构建由内嵌 Fastify 托管。

![界面预览](./docs/preview.png)

## 功能

- **Provider 与 Model 分开记录**：Provider 只保存连接信息（名称、协议、Base URL、API Key），模型单独归属到 Provider
- 支持三种协议：
  - **OpenAI /chat/completions** — 对话 `POST {baseUrl}/chat/completions`，模型列表 `GET {baseUrl}/models`
  - **OpenAI /responses** — 对话 `POST {baseUrl}/responses`，请求体使用 `input` / `max_output_tokens`，模型列表同为 `GET {baseUrl}/models`
  - **Anthropic /messages** — 对话 `POST {baseUrl}/messages`，模型列表 `GET {baseUrl}/models`（带 `anthropic-version`）
- 新建 / 编辑 Provider 时可在配置抽屉中切换以上三种协议；OpenAI Responses 与 Chat Completions 可复用同一个 Base URL，仅端点不同
- **左侧 Providers / MCP 标签页**：Providers 管理大模型连接，MCP 管理 MCP Server 配置
- **Provider 连通性检测**：不需要模型，直接调用模型列表接口，显示状态、延迟与模型数量
- **模型全部测试**：按当前 Provider 的模型列表逐个测试（自动选择对话 / 向量 / 重排接口），测试过程中的每条请求都会实时出现在「请求记录」中，并汇总成功与失败数量
- 选中 Provider 后自动拉取支持的模型列表；模型以多列表格展示（模型、类型、状态、延迟、上次测试、操作），每行可展开查看能力、Token 限制、思考级别与最近测试详情，点击选中或手动输入模型 ID 后执行可用性测试（按模型类型自动选择接口）
- **手动添加模型**：表格上方「添加模型」可把未出现在 `/models` 中的模型 ID 直接保存到当前 Provider，无需先发测试请求
- 「检测全部」批量检测所有 Provider 的连通性
- **请求记录**：自动保存所有出站请求（对话测试、Provider 检测 / 模型发现），按 20 条/页从新到旧分页展示，新记录带入场动画；点击记录从右侧抽屉查看完整请求与响应，支持结构化 / 原始报文两种视图，并可一键复制为 cURL；可清除当前 Provider 的记录
- **模型识别**：读取上游 `/models` 元数据，结合内置能力目录与模型命名规则推断类型、可选参数、内容类型与响应解析字段
- **内置能力目录**：内置常见模型标准名称与别名（OpenAI / Anthropic / Gemini / DeepSeek / Qwen / GLM / Kimi / Grok / Llama / Mistral 等）的能力清单，命中后直接给出对话、JSON 模式、图片识别、思考级别、最大输入 / 输出与上下文窗口等参考值，并附配置项说明；可用 `GET /api/model-catalog?q=模型ID` 查询
- **深度识别**：在模型表格行内发送少量极小探测请求，实测文本 / 图片输入、JSON 模式、工具调用、流式输出、推理参数等能力
- 配置导出 / 导入：把 Provider 及其模型保存为本地 JSON 文件，或从文件恢复（去重合并）
- API Key 只存在服务端，列表接口只返回脱敏后的值；编辑时留空即沿用旧 Key
- **三栏首页**：左侧 Provider / MCP 标签页；Providers 模式下中间是模型列表、右侧是请求记录，MCP 模式下中间是当前 MCP 的信息与调用测试、右侧是调用记录
- **MCP 服务配置与调用**：支持 stdio（本地进程）、SSE（HTTP+SSE 事件流）与 HTTP（Streamable HTTP 远程）实际调用，可输入 JSON-RPC 方法与参数进行测试。每次调用都会记录请求、响应与 initialize 握手
- **pi agent**：左侧栏「全局设置」上方新增 pi agent 入口。在全局设置中选择一个已保存的 Provider / 模型，并按需勾选可调用的 MCP 服务；打开弹窗即可与所选 LLM 流式对话，模型可以在回答过程中调用已启用的 MCP 工具
- **全局设置、主题与语言**：左侧栏底部提供全局设置，可选择亮色、黑金暗色或跟随系统；主题即时生效并持久化，跟随系统时会实时响应系统外观变化。界面语言支持 `简体中文`、`English` 与 `Follow System`，默认简体中文
- 无顶部导航：品牌位于左侧栏顶部，导出 / 导入 / 检测全部 / 新建按钮固定在左侧栏底部；pi agent 入口紧挨在「全局设置」上方
- **Provider 配置抽屉**：通过左侧 Provider 行内的编辑图标、双击 Provider 或「新建 Provider」打开右侧抽屉，完成创建、编辑、删除与连通性检测；选中 Provider 只更新中间与右侧内容，不遮挡主界面
- 响应式界面，桌面三栏、窄屏自动堆叠；支持亮色、黑金暗色与跟随系统主题

## 快速开始

要求 Node.js ≥ 22.12（Electron 45 的安装要求），包管理器推荐 pnpm。

```bash
pnpm install
pnpm dev
```

`pnpm dev` 会同时启动：

- Fastify API：`127.0.0.1:8787`
- Vite 前端：`127.0.0.1:5173`，`/api` 请求代理到后端
- Electron 桌面窗口，加载 Vite 开发服务器并支持前端热更新

如果只需要浏览器开发，使用 `pnpm dev:browser`，然后打开 **http://127.0.0.1:5173**。

运行构建产物：

```bash
pnpm build      # 编译 Electron 主进程 / Fastify 服务 + 构建 React 前端
pnpm start      # 启动 Electron，使用内嵌 Fastify 与 dist/renderer
pnpm start:server  # 可选：只启动 Fastify 服务（127.0.0.1:8787）
```

## 构建桌面程序

```bash
pnpm dist:mac          # release/models-monitor-<version>-mac-arm64.dmg
pnpm dist:win          # release/models-monitor-<version>-win-x64.zip（便携版）
pnpm dist:win:installer # Windows NSIS 安装包（需要 Windows，或 Apple Silicon + Rosetta 2）
pnpm pack              # release/*-unpacked，便于本地调试
```

- macOS 包当前为 Apple Silicon（arm64），未签名；首次打开可能需要在「系统设置 → 隐私与安全性」中允许。
- Windows 便携版为 x64 zip，解压后运行 `Models Monitor.exe`；安装包同样未签名，SmartScreen 可能提示。
- 在 Apple Silicon Mac 上交叉编译 NSIS 安装包需要 Rosetta 2（electron-builder 的 `makensis` 为 x86_64）；没有 Rosetta 时使用便携版 zip，或在 Windows 上执行 `pnpm dist:win:installer`。
- 打包产物位于 `release/`，已加入 `.gitignore`。构建结束后会自动执行 `clean:release`，只保留最终的 `.dmg` / `.exe` / `.zip` 安装包；`mac-arm64`、`win-unpacked`、`.blockmap`、`builder-debug.yml` 等中间文件会立即清理。

## 主题、语言与全局设置

左侧栏最底部的「全局设置」提供主题色与界面语言切换。

### 主题色

| 选项 | 效果 |
| --- | --- |
| 亮色 | 暖白 / 米色的浅色主题 |
| 暗色 | 黑金暗色主题（默认） |
| 跟随系统 | 根据操作系统外观自动使用亮色或黑金暗色，并实时响应切换 |

- 主题通过 CSS 变量实现，所有面板、表格、抽屉、弹窗与状态色会同步切换。
- 选择后立即生效，无需保存；默认使用黑金暗色。
- Electron 下主题偏好写入用户数据目录的 `settings.json`，下次启动自动恢复；浏览器开发模式使用 `localStorage`。
- Electron 原生窗口外观（标题栏、系统控件）也会同步切换；`跟随系统` 时会与系统外观保持一致。

### 界面语言

| 选项 | 效果 |
| --- | --- |
| 简体中文 | 界面、提示、确认框与服务端诊断信息使用简体中文（默认） |
| English | 界面与服务端诊断信息使用英文 |
| Follow System | 根据操作系统语言自动选择：中文系统使用简体中文，其他系统使用英文 |

- 语言切换立即生效，无需重启；模型识别说明、探测标签、请求记录中的时间格式等也会同步切换。
- 语言偏好与主题一样保存在 Electron 用户数据目录的 `settings.json`，浏览器开发模式使用 `localStorage`，下次启动自动恢复。
- API 请求会携带 `Accept-Language`，服务端据此返回对应语言的错误与诊断信息。
- 已经写入历史记录的文本保持生成时的语言；切换语言不会改写旧记录。

## 没有 API Key？用内置 mock 跑通全流程

```bash
pnpm mock       # 终端 A：http://127.0.0.1:4010/v1
pnpm dev        # 终端 B，打开 Electron 窗口（或使用 pnpm dev:browser + 浏览器）
```

在界面中新建 Provider，协议选择 **OpenAI /chat/completions**（或 **OpenAI /responses**），Base URL 填 `http://127.0.0.1:4010/v1`，API Key 随便填（mock 会校验是否携带 Key），保存后会自动检测并列出 mock 返回的 5 个模型（对话、推理、向量、重排）；点击任一模型再点「测试模型」即可看到对应类型的结果。mock 同时实现了 `/v1/chat/completions`、`/v1/responses`、`/v1/messages`、`/v1/embeddings` 与 `/v1/rerank`，三种协议都可以直接联调。把 Base URL 改成 `http://127.0.0.1:4998/v1` 可以观察失败态。

mock 支持 `MOCK_PORT`、`MOCK_DELAY_MS` 环境变量，可用于演示超时。

## 环境变量

以下变量用于浏览器开发模式或独立 Fastify 服务（`pnpm dev:browser`、`pnpm dev:api`、`pnpm start:server`）；打包后的 Electron 应用使用随机本地端口和系统用户数据目录。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | 独立服务的监听端口 |
| `HOST` | `127.0.0.1` | 独立服务监听地址。仅本机使用时不要改成 `0.0.0.0` |
| `DATA_DIR` | `./data` | 独立服务的 Provider / MCP / 历史数据目录 |
| `LOG_LEVEL` | `info` | 独立服务的 Pino 日志级别 |

### 桌面应用数据目录

- macOS：`~/Library/Application Support/models-monitor/data`
- Windows：`%APPDATA%\models-monitor\data`

主题与语言偏好保存在同目录的 `settings.json`；浏览器开发模式使用当前页面的 `localStorage`。

桌面应用启动时会先创建内嵌 Fastify 服务，再加载其托管的界面；服务只监听 `127.0.0.1` 的随机端口。

## 请求细节

- **Provider 检测**：调用 `GET {baseUrl}/models`（Anthropic 附带 `anthropic-version`），只需要 Base URL + Key，不需要模型；返回的模型列表会直接用于界面展示。
- **模型测试**：按模型类型自动选择探测方式，避免用错接口：
  - **对话 / 推理**：`POST {baseUrl}/chat/completions`（Anthropic 为 `/messages`，OpenAI Responses 为 `/responses`），发送极短对话（简体中文界面默认提示词 `连通性测试：请只回复 OK。`，English 界面为 `Connectivity test: reply with OK only.`；Chat Completions / Messages 使用 `max_tokens` 64，Responses 使用 `max_output_tokens` 64）
  - **向量**：`POST {baseUrl}/embeddings`，`input` 为一段短文本，校验响应中的向量数组并展示维度
  - **重排**：`POST {baseUrl}/rerank`，`query` + 两段文档 + `top_n`，校验 `results[].relevance_score` 并展示最高相关度
  - **图像 / 语音**：暂不发送请求，直接提示当前不支持该类型的可用性测试
  - 默认超时 20s，可在界面「测试参数」中调整（1s–120s）
  - 未填写 API Key 时不发送认证头，因此本地 Ollama / vLLM 可直接使用
  - Base URL 需要填 API 根路径，如 `https://api.openai.com/v1`；如果误填成完整端点也能识别
  - 请求失败不会抛异常，统一返回结构化结果

## 导出 / 导入配置

- 「导出配置」把全部 Provider（名称、协议、Base URL、API Key）及其模型列表下载为 `models-monitor-config-YYYY-MM-DD.json`（`version: 2`）。文件包含完整 Key，导出前会二次确认，请妥善保管。
- 「导入配置」选择该 JSON 文件即可恢复：Provider 按「协议 + Base URL + 名称」合并，已有 Provider 只补齐缺失的模型，**不会**删除或覆盖；同时兼容旧版（`version: 1`，Provider 内嵌 `model`）文件。

配置本身仍会自动写入数据目录下的 `providers.json`（桌面应用为系统用户数据目录），导出只用于备份或迁移，不包含测试历史。

## 查看请求记录

右侧「请求记录」只展示当前选中 Provider 的请求；未选择 Provider 时为空。列表从新到旧排序、每页 20 条，底部提供上一页 / 下一页与总数；产生新请求时若停留在第 1 页，新条目会从顶部滑入，旧记录平滑下移一行（其他页会自动回到第 1 页）。标题栏的「清空」按钮可以清除当前 Provider 的全部请求记录（二次确认，不影响其他 Provider）。记录覆盖两类上游请求：

- **对话测试**：`POST {baseUrl}/chat/completions`、`POST {baseUrl}/responses` 或 `POST {baseUrl}/messages`
- **向量测试**：`POST {baseUrl}/embeddings`
- **重排测试**：`POST {baseUrl}/rerank`
- **模型发现 / Provider 检测**：`GET {baseUrl}/models`（选择 Provider、获取模型列表、检测全部时都会记录）
- **能力探测**：深度识别产生的每条探测请求（如 JSON 模式、图片输入、流式输出）单独记录

点击任意记录，右侧滑出详情抽屉：

- 结果：成功/失败、HTTP 状态码、延迟；对话记录展示回复与 token 用量，向量记录展示向量维度，重排记录展示最高相关度，模型发现记录展示模型列表
- 请求：方法、协议、完整 URL、Base URL、超时、认证方式；对话记录额外有模型、`max_tokens` / `max_output_tokens`、提示词与实际请求体
- 请求头（`authorization` / `x-api-key` 已脱敏）
- 响应头与响应原文（原样保存，失败响应也会保存；超过 256KB 截断并在标题标注）

记录随历史一起持久化（最近 500 条）；旧版本记录没有这些字段，会提示“未保存完整请求 / 响应内容”。抽屉支持 Esc 或点击遮罩关闭。

抽屉宽度为 760px（窄屏自动全宽），顶部可在两种视图间切换：

- **结构化**：分区块展示结果、请求参数、请求头、提示词、请求体、响应头与响应原文
- **原始报文**：按实际发送内容展示请求（方法 + 完整 URL、请求头、实际发送的请求体）与响应（状态行、响应头、原始响应体）；请求头中的 API Key 仍为脱敏值。请求与响应两段报文右上角各有「复制」按钮，复制内容与当前显示完全一致；需要带真实 Key 的可执行命令时仍使用「复制 cURL」

抽屉右上角的「复制 cURL」会根据当前记录生成完整命令（方法、URL、全部请求头、请求体，GET / POST 都支持）并写入剪贴板。记录中脱敏的 API Key 会由服务端还原为 Provider 当前保存的真实密钥，因此命令可以直接执行；如果记录对应的 Provider 已被删除，则仍保留脱敏值，需要手动替换。

![原始报文](./docs/raw-message.png)

![模型发现请求详情](./docs/model-list-detail.png)

![对话请求详情](./docs/request-detail.png)

## Provider 配置与模型列表

首页三栏分别是：Provider 列表、当前 Provider 的模型、当前 Provider 的请求记录。

- 点击左侧 Provider 只切换选中项：中间列展示它的模型，右侧列展示它的请求记录
- 每个 Provider 行右侧有两个图标按钮：「编辑」直接打开配置抽屉，「删除」二次确认后删除该 Provider
- 点左侧 Provider 行内的编辑图标，或双击 Provider，或点左侧栏底部的「新建 Provider」，打开右侧配置抽屉
- 抽屉只包含连接配置（名称、协议、Base URL、API Key）与「保存 / 删除」；连通性检测在选中 Provider 或点「获取模型列表」时自动执行，不遮挡中间的模型列表
- 抽屉支持 Esc、点击遮罩或「关闭」按钮退出；新建 Provider 不需要填写模型，保存成功后抽屉会自动关闭，并检测、加载模型

选中 Provider（或点击「获取模型列表」）会请求 `GET {baseUrl}/models`，同时完成两件事：

- 连通性判断：鉴权失败、超时、拒连等会直接显示具体原因
- 模型发现：返回的模型 ID 去重排序后列在中间的「模型」区域

模型以表格展示：

| 列 | 内容 |
| --- | --- |
| 模型 | 模型 ID |
| 类型 | 服务端按名称推断的对话 / 推理 / 向量 / 重排 / 图像 / 语音类型 |
| 状态 | 正常 / 失败 / 未测试 / 未记录 |
| 延迟 | 最近一次测试的耗时 |
| 上次测试 | 相对时间 |
| 操作 | 「测试」「识别」以及已记录模型的「× 移除」 |

模型表格旁的「全部测试」会按列表顺序逐个测试当前 Provider 的所有模型，测试过程中每条请求都会立即出现在右侧「请求记录」，按钮上显示「测试中 x/y」进度，结束后提示成功 / 失败数量。

点击模型行首的箭头可展开该模型的详情：文本 / 图片 / 音频 / 视频能力、最大输入 / 输出与上下文窗口、思考级别，以及最近一次测试的状态、延迟、token 与回复（或错误）。多行可以同时展开；这些画像随 Provider 检测一次性加载，展开行不会额外请求上游。

点击行会选中模型并回填输入框；操作列可以直接测试或打开模型识别。也可以在输入框手动填写未列出的模型 ID。只有点「测试模型」才会发送测试请求（按模型类型选择接口），成功后该模型会记录到 Provider 名下（表格显示状态与延迟）。「获取模型列表」会重新检测并拉取模型。

表格上方的「添加模型」可以手动把模型保存到当前 Provider 名下：只需填写模型 ID，不会发送上游请求，也不会产生请求记录；重复添加同一 ID 不会生成重复记录。添加后模型以「未测试」出现在表格中，可直接测试或深度识别。

![模型表格](./docs/model-table.png)

## MCP 服务配置

左侧栏顶部的「Providers / MCP」是标签页：

- **Providers**：原有的 Provider 列表及新建 / 编辑 / 删除、导出 / 导入、检测全部
- **MCP**：MCP 服务配置列表，底部的「＋ 新建 MCP 服务」打开右侧配置抽屉

MCP 配置按传输方式填写不同字段：

| 传输方式 | 字段 |
| --- | --- |
| `stdio` · 本地进程 | 启动命令、参数（每行一个）、环境变量（每行 `KEY=VALUE`） |
| `SSE` · 远程事件流 | 服务 URL、HTTP 请求头（每行 `KEY=VALUE`） |
| `HTTP` · 远程调用 | HTTP 服务 URL、HTTP 请求头（每行 `KEY=VALUE`） |

传输方式在新建 / 编辑抽屉中直接以 `stdio`、`SSE`、`HTTP` 三个选项展示，选择 HTTP 即可配置通过 HTTP 请求调用的远程 MCP 服务（Streamable HTTP），并可用请求头传入 `Authorization` 等鉴权信息。

名称必填；stdio 必须填写启动命令，远程方式必须填写合法的 `http(s)` URL。点击 MCP 列表项会选中该服务，行内编辑图标可打开配置抽屉，删除前会二次确认。列表行会显示传输方式、名称、描述与命令 / URL 摘要。

选中 MCP 后：

- **中间**：显示传输方式、启动命令 / 服务 URL、环境变量或请求头名称（值隐藏）、调用方式；下方提供调用测试表单
- **右侧**：显示当前 MCP 的调用记录，支持 20 条/页分页、清空和点击查看详情

调用测试表单支持：

| 字段 | 说明 |
| --- | --- |
| 方法 | 任意 MCP JSON-RPC 方法，常用值：`initialize`、`tools/list`、`tools/call`、`resources/list`、`ping` |
| 参数 | JSON-RPC `params`，例如 `tools/call` 使用 `{ "name": "tool-name", "arguments": { … } }` |
| 超时 | 1–120 秒，stdio 首次启动命令时可能需要更长时间 |

发送测试时，服务端会先执行 `initialize` 和 `notifications/initialized` 握手，再调用所选方法：

- **stdio**：启动配置中的本地命令，通过 stdin/stdout 按行传输 JSON-RPC，结束后关闭进程
- **HTTP**：向服务 URL 发送 `POST` JSON-RPC 请求，支持 JSON 或 SSE 流式响应，并复用 `mcp-session-id` / `mcp-protocol-version`
- **SSE**：GET 配置的服务 URL 建立事件流，读取 endpoint 事件后向该消息端点 POST JSON-RPC，并从事件流读取响应

每次调用会记录到 `mcpHistory`，包括方法、延迟、HTTP 状态、initialize 协议版本 / 会话、脱敏后的请求头、请求体与原始响应（响应体上限 256KB）。右侧点击记录可查看完整请求 / 响应，HTTP / SSE 记录支持复制 cURL。

> stdio 测试会实际执行配置的本地命令，请确认命令安全；HTTP 测试会把请求发送到配置的服务 URL。MCP 配置（含环境变量与请求头）和调用记录只保存在本机 `data/providers.json`，MCP 配置暂不包含在「导出配置」文件中。

## pi agent

左侧栏「全局设置」上方的 **pi agent** 按钮会打开对话弹窗。pi agent 使用一个已保存的 Provider / 模型回答，并可以调用在全局设置里勾选的 MCP 工具；未完成配置时，弹窗会引导打开全局设置。

### 配置

全局设置顶部新增 pi agent 配置区：

| 配置 | 说明 |
| --- | --- |
| LLM Provider | 从已保存的 Provider 中选择；切换 Provider 时会自动选中它的第一个模型 |
| 模型 | 从该 Provider 已保存的模型中选择，可随时切换 |
| MCP 工具 | 多选已配置的 MCP 服务；只有勾选的服务会暴露给 pi agent |

- 配置保存在数据目录的 `providers.json` 中（`piAgent` 字段），只记录 Provider ID、模型名与 MCP 服务 ID，不复制 API Key。
- 删除 Provider、模型或 MCP 服务时，服务端会同步清理 pi agent 中失效的引用，侧栏摘要会回到「未配置」。
- 每次保存都会立即写入本地数据文件；快速连续勾选时，前端会按顺序串行提交，避免旧请求覆盖新配置。

### 对话与工具调用

- 对话通过 `POST /api/pi-agent/chat` 的 SSE 流式返回，逐段显示文本；停止按钮会同时中止浏览器请求与服务端运行。
- 发送前会读取每个已勾选 MCP 服务的 `tools/list`，把工具包装成 pi agent 可调用的工具；任一服务读取失败只会显示提示，不会中断其他服务或普通对话。
- 工具调用使用 `tools/call`，结果会写入对应 MCP 的调用记录（右侧 MCP 调用记录可查看）。
- 单次对话最多进行 12 轮工具调用，整体超时 5 分钟，单次 LLM 请求超时 180 秒；过长的工具输出会截断后再交给模型。
- 对话内容只保存在当前弹窗内存中，关闭弹窗后清空；不会写入「请求记录」。

> pi agent 会实际执行已勾选 MCP 服务的工具。stdio 服务会启动配置的本地命令；远程工具会向配置的 URL 发送请求。请只勾选可信服务，并注意工具返回内容可能包含敏感数据。系统提示要求模型把工具输出当作数据而不是指令，但不能替代对 MCP 服务本身的信任。

## 模型识别

点「测试模型」旁边的「模型识别」，会用当前 Provider 与模型请求 `GET {baseUrl}/models`，在弹窗中展示：

- 基本信息：模型 ID、Provider、类型（对话 / 推理 / 向量 / 重排 / 图像 / 语音 / 未知）及识别依据
- API 配置：按类型与协议推断的接口地址（`/chat/completions`、`/responses`、`/messages`、`/embeddings` 等）、认证方式、测试超时与 `max_tokens` / `max_output_tokens`
- **能力与限制**：是否支持对话（chat）、JSON 模式（`response_format` / 结构化输出）、文本 / 图片 / 音频 / 视频，以及最大输入 Token、最大输出 Token、上下文窗口
- **内置能力目录**：命中的标准模型名称、厂商 / 系列与匹配方式（标准名称 / 别名 / 名称模式），以及该模型的配置项说明；未命中时显示回退到元数据或名称规则
- **思考级别**：可用的 reasoning levels（如 `minimal / low / medium / high`）、对应参数（`reasoning_effort`、`thinking_budget`、`enable_thinking` 等），并区分离散级别、开关、思考预算、固定推理与未知
- 可选参数：按模型类型列出的常用参数与说明
- 响应解析：当前工具会读取的响应字段
- 上游元数据：`/models` 返回的该模型原始条目
- 识别说明：推断依据、非对话模型的提示与局限说明

能力、Token 限制与思考级别按 **上游元数据 > 内置能力目录 > 模型名称规则** 的优先级取值（如 `architecture.input_modalities`、`modalities`、`capabilities`、`context_length`、`max_input_tokens`、`max_completion_tokens`、`reasoning_efforts`、`supported_parameters`、`reasoning` / `thinking` 等）。大多数 Provider 的 `/models` 只返回 `id / object / created / owned_by` 等基础字段；缺失时先查内置能力目录，再按模型名称与常见规格推断，界面会逐项标注「上游元数据」「内置目录」或「推断参考值」，实际限制请以服务商为准。识别请求本身也会作为「模型发现」记录到请求历史。

内置目录位于 `src/server/models/catalog.ts`，按标准名称收录常见模型；查询前会归一化厂商前缀（`openai/gpt-4o`）、Ollama 标签（`qwen3:8b`）、日期版本后缀（`gpt-4o-2024-08-06`、`claude-sonnet-4-5-20250929`）与 `-latest`。目录提供的是参考规格，网关可能覆盖上下文长度或推理参数；需要以实测为准时仍可使用「深度识别」。

### 深度识别（能力探测）

模型表格每行的「深度识别」会在确认后向该模型发送少量极小请求，实际探测：

- 文本对话（基线）
- JSON 模式（Chat Completions 用 `response_format`，Responses 用 `text.format`）
- 工具调用（tools）
- 图片输入（1×1 PNG data URI；Responses 使用 `input_image`）
- 流式输出（`stream: true`）
- 推理参数（Chat Completions 用 `reasoning_effort: low`，Responses 用 `reasoning.effort: low`）

Chat Completions / Responses 各 6 个探测，Anthropic 会跳过 JSON 模式与推理参数（共 4 个）；Chat Completions 每条约 8–16 个输出 token，Responses 因推理 token 计入上限而使用 32–64。探测前会提示预计请求数与可能费用。

结果按项显示「支持 / 不支持 / 跳过 / 未确定」，并汇总多模态实测能力；探测请求记录为「能力探测」，**不会覆盖**模型的最近测试状态。Token 限制无法通过小请求验证，仍来自上游元数据、内置能力目录或名称规格推断。

模型行展开详情在深度识别前展示名称 / 内置目录匹配的能力范围与参考限制；对某个模型完成一次深度识别后，该行改为展示本次实测结果（含每项探测状态、延迟与说明，当前运行期间保留），Token 限制与思考级别仍标注为目录 / 元数据参考值。删除 Provider 或模型记录时会同时清除对应的实测结果。

![深度识别](./docs/deep-identify.png)

![模型识别](./docs/model-identify.png)

Provider 保存后会自动执行一次检测，因此新建 Provider 时不需要填写模型。

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查 |
| `GET` | `/api/model-catalog?q=…` | 内置能力目录；省略 `q` 返回全部条目，`q` 支持标准名称、别名、厂商前缀与日期版本后缀 |
| `GET` | `/api/providers` | Provider 列表（Key 脱敏，含各自模型） |
| `GET` | `/api/providers/:id` | 单个 Provider |
| `POST` | `/api/providers` | 新建，body：`{ name, kind, baseUrl, apiKey? }`（不需要模型；`kind` 为 `openai` / `openai-responses` / `anthropic`） |
| `PUT` | `/api/providers/:id` | 更新；`apiKey` 省略或为空表示保留原值 |
| `DELETE` | `/api/providers/:id` | 删除（同时清理其模型与历史记录） |
| `POST` | `/api/provider-check` | 检测 Provider 连通性并返回模型列表 |
| `POST` | `/api/test` | 按模型类型发起可用性测试（对话 / 向量 / 重排，自动记录模型） |
| `POST` | `/api/models` | 仅拉取模型列表，不落库 |
| `POST` | `/api/model-info` | 读取模型元数据并推断类型 / 参数 / 内容范围 |
| `POST` | `/api/model-deep-info` | 深度能力探测（少量实测请求，结果记入请求记录） |
| `POST` | `/api/providers/:id/models` | 手动添加模型，body：`{ name }`；重复时返回已有记录（`created: false`） |
| `DELETE` | `/api/models/:id` | 移除某个模型记录 |
| `GET` | `/api/mcp-servers` | MCP 服务配置列表 |
| `POST` | `/api/mcp-servers` | 新建 MCP 配置，body：`{ name, transport, description?, command?, args?, env?, url?, headers? }` |
| `PUT` | `/api/mcp-servers/:id` | 更新 MCP 配置（整体替换） |
| `DELETE` | `/api/mcp-servers/:id` | 删除 MCP 配置及其调用记录 |
| `POST` | `/api/mcp-servers/:id/test` | 调用 MCP，body：`{ method, params?, timeoutMs? }`，执行 initialize 握手并记录调用 |
| `GET` | `/api/mcp-servers/:id/history?limit=20&offset=0` | 分页获取 MCP 调用记录，返回 `{ history, total }` |
| `DELETE` | `/api/mcp-servers/:id/history` | 清空该 MCP 的调用记录 |
| `GET` | `/api/pi-agent/settings` | 读取 pi agent 配置，返回 `{ config: { providerId, model, mcpServerIds } }` |
| `PUT` | `/api/pi-agent/settings` | 保存 pi agent 配置；Provider 与 MCP ID 必须存在，模型可留空，非空时必须属于该 Provider |
| `POST` | `/api/pi-agent/chat` | pi agent 对话，body：`{ message, history? }`；以 `text/event-stream` 返回 `status` / `text_delta` / `tool_start` / `tool_end` / `warning` / `done` / `error` 事件 |
| `GET` | `/api/config/export` | 导出全部 Provider + 模型（含完整 API Key） |
| `POST` | `/api/config/import` | 导入配置并合并，body：`{ providers: [...] }` |
| `GET` | `/api/history?limit=20&offset=0&providerId=…` | 分页请求记录（从新到旧），返回 `{ history, total }`；含完整请求与响应（Key 脱敏、响应体上限 256KB） |
| `DELETE` | `/api/history?providerId=…` | 清除指定 Provider 的请求记录；省略 `providerId` 时清空全部记录 |

`POST /api/provider-check` 只需要连接信息，不需要模型：

```jsonc
{ "providerId": "…" }        // 或 { kind: "openai", baseUrl: "https://api.deepseek.com/v1", apiKey: "sk-…" }

// 返回
{
  "check": { "ok": true, "latencyMs": 120, "status": 200, "modelCount": 12 },
  "models": ["deepseek-chat", "…"],
  "provider": { "id": "…", "lastCheck": { "…": "同上" }, "models": [] }
}
```

`POST /api/test` 的 body（`model` 必填）：

```jsonc
{
  "providerId": "…",          // 可选：带上则使用已保存配置并把结果记到该 Provider 的模型下
  "kind": "openai",           // openai | anthropic
  "baseUrl": "https://api.deepseek.com/v1",
  "model": "deepseek-chat",   // 必填
  "apiKey": "sk-…",           // 可选：缺省时使用已保存的 Key
  "prompt": "只回复 OK",       // 可选
  "timeoutMs": 20000,         // 可选，1000–120000
  "maxTokens": 64             // 可选
}
```

返回示例：

```json
{
  "result": {
    "ok": true,
    "testedAt": "2026-12-01T07:21:31.579Z",
    "latencyMs": 812,
    "status": 200,
    "model": "deepseek-chat",
    "reply": "OK",
    "usage": { "inputTokens": 12, "outputTokens": 2 }
  },
  "provider": {
    "id": "…",
    "lastCheck": { "ok": true, "modelCount": 12 },
    "models": [{ "name": "deepseek-chat", "lastTest": { "…": "同上" } }]
  }
}
```

`POST /api/models` 的 body 与检测接口类似，仅返回 `{ result: { ok, models, … } }`，不会修改 Provider：

```json
{ "providerId": "…", "kind": "openai", "baseUrl": "https://api.deepseek.com/v1", "apiKey": "sk-…" }
```

## 数据模型

`providers.json` 中保存六部分数据：

- `providers`：连接配置，不包含模型
- `models`：`{ providerId, name, lastTest }`，在模型被测试、手动添加或导入时写入
- `history`：每次上游请求（对话 / 向量 / 重排测试或模型发现）的完整请求 / 响应
- `mcpServers`：MCP 服务配置（传输方式、命令 / URL、参数、环境变量、请求头）
- `mcpHistory`：MCP 调用记录（方法、握手、请求、响应；最近 500 条）
- `piAgent`：pi agent 的 LLM 与 MCP 选择（`{ providerId, model, mcpServerIds }`）

文件 `version` 为 5。旧版数据（version 1 的 Provider 内嵌 `model` 字段、version 2 没有 `mcpServers`、version 3 没有 `mcpHistory`、version 4 没有 `piAgent`）在启动或下次写入时会自动迁移，无需手动处理。

## 目录结构

```
src/
  main/index.ts      # Electron 主进程：窗口、单实例、内嵌服务、安全策略
  main/preload.cts   # contextBridge：同步并持久化主题与语言偏好
  server/            # Fastify API（可独立运行）
    server.ts        # 独立服务入口
    app.ts           # Fastify 实例、静态资源、CSP、错误处理
    store.ts         # JSON 文件存储（临时文件 + rename 原子写入）
    llm/client.ts    # OpenAI Chat Completions / Responses、Anthropic Messages 请求与错误归一化
    mcp/client.ts    # MCP stdio / HTTP 调用、initialize 握手与记录
    pi-agent.ts      # pi agent 运行器：模型适配、MCP 工具包装、流式事件与轮次限制
    models/          # 内置能力目录、模型类型 / 能力推断与深度探测
    routes/api.ts    # REST 路由
    types.ts / util.ts / errors.ts / i18n.ts
  renderer/          # React 前端（Vite）
    index.html
    theme.ts         # 主题状态、系统外观监听与持久化
    i18n.tsx / messages.ts # 语言状态、语言偏好持久化与中英文文案
    public/theme-init.js # 首屏前应用主题，避免闪烁
    main.tsx         # 入口
    App.tsx          # 状态与数据加载
    components/      # 侧栏、模型表格、请求记录、抽屉、弹窗、全局设置、pi agent 对话
    styles.css       # 界面样式
build/               # 应用图标（icns / ico / png）
electron-builder.yml # 桌面打包配置
scripts/
  mock-provider.mjs  # 本地 mock，OpenAI Chat/Responses + Anthropic + embedding + rerank
  clean-release.mjs  # 构建后仅保留最终安装包
dist/                # pnpm build 输出：main / server / renderer
release/             # pnpm dist:* 输出（已忽略）
```

## 安全说明

- 这是**本机工具**：独立服务默认只监听 `127.0.0.1`；桌面应用的内嵌服务监听随机本地端口，接口没有鉴权。不要直接暴露到公网；如需远程访问，请自行加反向代理与认证。
- API Key 以明文保存在 `providers.json`（开发数据目录或桌面应用的用户数据目录），请勿提交或共享数据目录；历史记录里的请求头只保存脱敏后的 Key；导出的配置文件同样包含明文 Key，请勿上传或共享。
- 历史记录会保存响应头与响应原文（可能包含模型输出），这些内容只保存在本地数据文件里。
- 服务端不会把完整 Key 返回给浏览器，日志也不记录请求体。
- Electron 窗口启用 `contextIsolation`、`sandbox`，禁用 Node 集成，只允许导航到内嵌服务的源；生产模式禁用 DevTools。页面通过 CSP 限制脚本、样式与连接来源。
- Preload 仅通过 `contextBridge` 暴露主题与语言读取 / 写入能力；渲染进程不接触 Node API。
- MCP stdio 测试会在本机执行配置中的命令；HTTP 测试会向配置的 URL 发送请求（含配置的请求头）。调用记录中的请求头会对 `authorization`、`api-key`、`token`、`cookie` 等字段脱敏，但请求体与响应体可能包含敏感数据。
- pi agent 会向所选 LLM 发送对话内容，并调用已勾选的 MCP 工具；对话内容不写入请求记录，但工具调用会写入 MCP 调用记录。不要勾选来源不明的 MCP 服务，也不要在对话中粘贴不需要发给上游模型的敏感信息。
