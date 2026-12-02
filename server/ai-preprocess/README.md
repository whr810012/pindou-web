# AI 预处理服务（Cloudflare Pages Functions + BYOK）

前端将图片与用户自备凭证发到 Pages Function（`/pindou/api/ai-preprocess`），服务端转发图像 API，返回优化图供像素化。本地可用 `npm run dev:ai`；Netlify Functions 仍兼容。

## 架构

```
浏览器 → /pindou/api/ai-preprocess → provider 路由
         （凭证仅存 localStorage，按次转发）
              ├─ volcengine-ark（默认，Seedream 5.5）
              ├─ volcengine-visual（AK/SK 兼容回退）
              └─ openai-compatible（硅基流动等，可选）
```

| 类型 | 产品 | 调用接口 | 推荐 |
|------|------|----------|------|
| **Ark API Key** | [火山方舟 Seedream 5.5](https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey) | `images/generations` · `doubao-seedream-5-5-261028` | ✅ 推荐 |
| **IAM AccessKey** | [图像生成大模型](https://www.volcengine.com/docs/86081/1804465?lang=zh) | `visual.volcengineapi.com` · `seededit_v3.0` | 兼容（CF 易超时） |
| **OpenAI 兼容** | 硅基流动等 | 自定义 `baseUrl` + `model` | 可选第二引擎 |

## 预处理风格与提示词

**主路径是 `blueprint`（生成拼豆图纸）**，两种 `blueprintMode`：

| mode | 行为 |
|------|------|
| `direct` | AI 直出成品图纸提示词；前端**只展示**，不做 snap / 色卡 |
| `refine`（默认） | AI 出大色块底图；`snapAiBlueprint` 对齐后再 `flatTile` |

提示词见 `buildBlueprintDirectPrompt` / `buildBlueprintRefinePrompt`。

| `style` | 面板名称 | 说明 | 推荐场景 |
|---------|----------|------|----------|
| `blueprint` | 生成拼豆图纸 | 见上两种 mode；`gridSize` / `maxColors` | 主路径 |
| `simplify` | 色块简化（更多） | 约 12 色硬边色块 | 先减色再映射 |
| `enhance` | 清晰增强（更多） | 轻增强，不改画风 | 真人照片 |
| `matting` | 去背景（更多） | 透明底 + API `background=transparent` | 人物/单品抠图 |

请求可选：`gridSize`（16|32|48，默认 32）、`maxColors`（6|8|12，默认 8）。

旧 ID `cartoon` / `sketch` / `flat` 会映射到 `simplify`。Visual 兼容路径仍用 SeedEdit `scale`。

## 用户配置（BYOK）

### 推荐：方舟 Ark API Key + Seedream 5.5

1. 在 [方舟控制台](https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey) 创建 API Key
2. 开通 **Seedream 5.5** 图生图能力
3. 在 Pindou「AI 预处理」粘贴**单行** Key 并保存到本机

### 兼容：IAM AccessKey + 图像生成大模型

1. 阅读 [能力介绍](https://www.volcengine.com/docs/86081/1804465?lang=zh)，开通服务并绑定 **`CVFullAccess`**
2. 粘贴 `AccessKey.txt` 全文（两行）。此路径在 Cloudflare 上更容易超时，建议优先 Ark

调用费用由用户自己的账号承担。

## 凭证格式

`credentials.ts` 支持解析：

- `AccessKey.txt`（`AccessKeyId` + `SecretAccessKey` 两行）
- `ApiKey.txt`（`API Key: ...` 或单行 Ark Key）
- `AKLT...:Secret` 单行
- 多组 `SecretAccessKey` 误粘在同一行时自动拆分（取第一组）

## 开发者：本地联调

### 方式 A — Canvas Mock（无需后端）

```env
# .env.local
VITE_AI_MOCK=true
```

### 方式 B — 本地 dev-server

```bash
npm run dev:ai
# → http://127.0.0.1:8787/api/ai-preprocess
```

```env
# .env.local
VITE_AI_PREPROCESS_URL=http://127.0.0.1:8787/api/ai-preprocess

# 推荐：Ark + Seedream 5.5
JIMENG_API_KEY=...
# JIMENG_MODEL=doubao-seedream-5-5-261028

# 兼容：IAM AccessKey
# JIMENG_ACCESS_KEY_ID=AKLT...
# JIMENG_SECRET_ACCESS_KEY=...
# JIMENG_VISUAL_REQ_KEY=seededit_v3.0
```

在 AI 面板粘贴凭证，或依赖上述服务端环境变量。输入 `mock` 可触发原图透传。

### 方式 C — Netlify Dev

```bash
npx netlify dev
```

## API 契约

**请求** `POST /api/ai-preprocess`

```json
{
  "image": "data:image/jpeg;base64,...",
  "style": "blueprint",
  "gridSize": 32,
  "maxColors": 8,
  "apiKey": "Ark API Key 或 AccessKey.txt 全文",
  "provider": "volcengine-ark",
  "baseUrl": "可选，OpenAI 兼容 endpoint",
  "model": "可选，覆盖默认模型"
}
```

**响应**（优先内联 base64，避免浏览器拉 TOS CORS）

```json
{ "image": "data:image/png;base64,..." }
```

**风格** `style`：`blueprint` | `simplify` | `enhance` | `matting`

## Netlify 部署

`netlify.toml` 已配置：

- `/api/ai-preprocess` → `ai-preprocess` Function 别名
- `ai-preprocess` Function `timeout = 26`（Pro 计划）

环境变量：

| 变量 | 说明 |
|------|------|
| `VITE_SITE_URL` | 正式站点域名 |
| `ALLOWED_ORIGIN` | CORS 允许来源（可选，默认 `*`） |
| `JIMENG_VISUAL_REQ_KEY` | 覆盖 visual `req_key`（默认 `seededit_v3.0`） |
| `JIMENG_ENDPOINT` | 覆盖 Ark Endpoint（可选） |
| `JIMENG_MODEL` | 覆盖 Ark 模型 ID（可选） |

**不要**在生产环境配置 `JIMENG_ACCESS_KEY_ID` / `JIMENG_API_KEY`（BYOK 由用户提供）。

## 限制与排错

| 现象 | 可能原因 |
|------|----------|
| Access Denied | 未开通图像生成大模型 / 未绑 `CVFullAccess` / AK 在开通前创建 |
| 签名错误 | `SecretAccessKey` 粘错、多组密钥混在一行 |
| API Key 401 | 使用了 Ark Key 但未开通方舟图生图 |
| 504 超时 | Netlify 免费版 Function 约 10s 上限，图生图较慢 |

其他限制：

- 图片 base64 解码后 ≤ 4MB（服务端校验）
- 前端上传前自动压缩至最长边 ≤ 1024px

## 测试

```bash
npm run test:ai
```

覆盖凭证解析、handler 路由、提示词约束。

## 相关文件

| 文件 | 说明 |
|------|------|
| `handler.ts` | 请求校验与路由 |
| `credentials.ts` | 凭证解析与校验 |
| `prompts.ts` | 风格提示词与 scale |
| `jimeng.ts` | 火山 API 路由（Ark / visual） |
| `jimengVisual.ts` | 图像生成大模型 visual API |
| `dev-server.ts` | 本地 HTTP 服务 |
| `netlify/functions/ai-preprocess.ts` | Netlify 入口 |
