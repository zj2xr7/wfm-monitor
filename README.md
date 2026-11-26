# WFM · 素白实时价格监控

一个**素白极简风格**的 `warframe.market`（API v2）实时价格监控网页应用，支持中英文双语物品检索、精准卖家增删差分通知以及 Telegram 一键复制密语推送。

## 核心特性

- **双语实时检索**：单次缓存 `warframe.market` 全量物品库，同时支持中文（如 `Equinox Prime 一套`）与英文（`Equinox Prime Set`）搜索，并自动生成标准游戏内英文购买密语。
- **精准卖家级差分推送**：
  - 低于或等于基准价即触发 Telegram 通知；
  - **同价不同卖家**同样触发新通知，并在上一条有效卖家名单基础上累加；
  - **卖家下线 / 下架 / 涨价**时，若无新卖家加入，将自动通过 Telegram `editMessageText` **静默编辑**上一条消息以移除该卖家，保持通知列表干净且不重复打扰；
  - 若已有卖家降价，也会立即推送新通知。
- **一键复制购买密语**：网页端点击按钮即复制，Telegram 消息内使用等宽代码块（轻点即复制），格式严格对齐：
  ```text
  /w ApaRlZZ Hi! I want to buy: "Equinox Prime Set" for 62 platinum. (warframe.market)
  ```
- **内置限流与可选代理**：严格控制在官方限流阈值（≤ 2.4 req/s）内，支持在网页设置中填写 HTTP/HTTPS 代理以稳定连接 Telegram API。
- **后台持续监控**：关闭浏览器后 Node.js 后端依然持续轮询并推送，打开网页时通过 SSE 实时同步最新状态。

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动开发服务（前后端一键启动）

```bash
npm run dev
```

启动后访问：`http://localhost:5173`（后端 API 运行在 `http://127.0.0.1:3001`）。

### 3. 生产构建与运行

```bash
npm run build
npm start
```

生产模式统一在 `http://127.0.0.1:3001` 提供前后端一体服务。

## 配置 Telegram 通知

你可以直接在网页右上角 **「设置」** 面板填写（保存在本地 `data/state.json`，已加入 `.gitignore`），或复制 `.env.example` 为 `.env` 配置环境变量：

1. 在 Telegram 中搜索 `@BotFather`，发送 `/newbot` 创建机器人，获得 **Bot Token**。
2. 先向你刚创建的机器人发送任意一条消息（激活会话）。
3. 在 Telegram 搜索 `@userinfobot` 获取你的数字 **Chat ID**。
4. 若处于需要代理的网络环境，可在设置中填入本地代理地址（例如 `http://127.0.0.1:7890`）。
5. 点击 **「发送测试通知」** 确认连通，保存即可。

## 测试与校验

```bash
npm test
npm run typecheck
npm run build
```
