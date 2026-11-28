# WFM · 素白实时价格监控

一个**素白极简风格**的 `warframe.market`（API v2）实时价格监控与 Telegram 通知网页应用，支持中英文双语物品检索、Mod / 赋能按等级独立监控、卖家级增量推送与下线静默更新，内置 Docker 生产镜像方便直接部署到云服务器 24 小时挂机运行。

## 核心特性

- **素白极简交互**：居中单栏纯白监控画布，「添加物品监控」「Telegram 推送记录」「设置」均收拢为弹窗，无冗余干扰。
- **双语检索 + 快捷查价**：单次缓存 `warframe.market` 全量物品目录，支持中/英文模糊搜索（如 `Equinox Prime 一套`、`赋能·充沛`、`盲怒`），选中物品后可一键跳转 `warframe.market` 对应页面参考市价。
- **Mod 与赋能等级筛选**：支持对带等级物品按精确等级（`0`–`maxRank`）独立监控，也可直接在监控卡片上随时切换等级，避免 0 级低价单干扰满级价格判断。
- **精准卖家级 Telegram 通知状态机**：
  - 默认监控 **游戏内 (`ingame`) + 网页在线 (`online`)** 且开启 **跨平台 (`Crossplay`)** 的可见卖单（可在设置中切换）；
  - 低于或等于基准价即推送通知，**同价不同卖家**同样触发新通知，并在当前在线有效卖家名单基础上累加；
  - 仅有卖家**下线 / 下架 / 涨价**时，自动调用 `editMessageText` **静默编辑**该物品上一条消息移除该卖家，不重复打扰；
  - 已有卖家降价也会立即发送新通知。
- **一键复制游戏内购买密语**：网页端一键复制，Telegram 通知内以 `<code>` 等宽块呈现（手机/桌面轻点即复制），格式严格对齐：
  ```text
  /w ApaRlZZ Hi! I want to buy: "Equinox Prime Set" for 62 platinum. (warframe.market)
  ```
  （Mod / 赋能自动附带 `(rank N)`）。
- **限流保护与代理支持**：内置串行请求限流队列（≤ 2.4 req/s，安全低于官方 3 req/s 限制），支持配置 HTTP/HTTPS 代理连接 Telegram API。

---

## 服务器部署（Docker 推荐）

### 环境要求

- Linux 服务器已安装 [Docker](https://docs.docker.com/engine/install/) 与 Docker Compose 插件（`docker compose version` 可正常输出）。

### 方式一：Docker Compose 一键部署（推荐）

#### 1. 克隆项目

```bash
git clone https://github.com/zj2xr7/wfm-monitor.git
cd wfm-monitor
```

#### 2. 配置环境变量（可选）

可直接跳过此步并在启动后通过网页右上角 **「设置」** 弹窗配置 Telegram；如需通过环境变量预填或修改对外端口，执行：

```bash
cp .env.example .env
nano .env
```

常用变量说明：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3001` | 宿主机映射端口（浏览器访问端口） |
| `TZ` | `Asia/Shanghai` | 容器时区，决定 Telegram 通知时间戳 |
| `TELEGRAM_BOT_TOKEN` | 空 | 可选，Telegram Bot Token（也可在网页设置中填写） |
| `TELEGRAM_CHAT_ID` | 空 | 可选，接收通知的 Chat ID（也可在网页设置中填写） |
| `TELEGRAM_PROXY_URL` | 空 | 可选，HTTP/HTTPS 代理地址，如 `http://172.17.0.1:7890` |

#### 3. 构建并后台启动

```bash
docker compose up -d --build
```

#### 4. 验证运行状态

```bash
# 查看容器健康状态（healthy 即正常）
docker compose ps

# 查看实时日志
docker compose logs -f
```

启动成功后，在浏览器访问：`http://<你的服务器IP>:3001`（注意在云服务器安全组 / 防火墙放行对应端口，或使用下方反向代理通过 80/443 访问）。

#### 5. 日常更新与数据持久化

项目默认通过 Docker 命名卷 `wfm_data` 将监控列表、设置和物品缓存持久化在 `/app/data`，更新代码重建容器不会丢失数据：

```bash
git pull
docker compose up -d --build
```

如需停止或重启服务：

```bash
docker compose restart
docker compose down
```

> **提示**：如果需要把数据文件直接映射到宿主机 `./data` 目录方便备份，请先创建目录并授予容器内 `node` 用户（UID `1000`）写权限：
> ```bash
> mkdir -p data && chown -R 1000:1000 data
> ```
> 然后将 `docker-compose.yml` 中的卷配置切换为 `- ./data:/app/data` 并重新 `docker compose up -d`。

---

### 方式二：单条 Docker 命令运行

如不使用 Compose，可直接构建并运行容器：

```bash
docker build -t wfm-monitor:latest .

docker run -d \
  --name wfm-monitor \
  --restart unless-stopped \
  -p 3001:3001 \
  -e TZ=Asia/Shanghai \
  -v wfm_data:/app/data \
  wfm-monitor:latest
```

---

### 配置域名与 HTTPS 反向代理（可选）

应用使用 **SSE（Server-Sent Events）** 实时推送监控数据，使用 Nginx 反代时请关闭缓冲并延长读取超时（后端已默认附带 `X-Accel-Buffering: no`）：

```nginx
server {
    listen 80;
    server_name wfm.example.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # 保障 SSE 实时连接不被缓冲或提前断开
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }
}
```

若使用 **Caddy**（自动申请 HTTPS 证书），在 `Caddyfile` 中仅需：

```caddyfile
wfm.example.com {
    reverse_proxy 127.0.0.1:3001
}
```

> [!IMPORTANT]
> 本应用未内置用户登录鉴权。如果部署到公网域名，建议在 Nginx / Caddy 层加一层 Basic Auth 或 Cloudflare Access，避免陌生人修改你的监控列表。

---

## 本地运行（Node.js 22+）

```bash
# 1. 安装依赖
npm install

# 2. 开发模式（前后端热更新，访问 http://localhost:5173）
npm run dev

# 3. 生产构建并启动（访问 http://127.0.0.1:3001）
npm run build
npm start
```

---

## 配置 Telegram 通知

1. 在 Telegram 中搜索 `@BotFather`，发送 `/newbot` 创建机器人，获取 **Bot Token**。
2. 先给刚创建的机器人发送任意一条消息（激活对话）。
3. 在 Telegram 中搜索 `@userinfobot` 获取你的数字 **Chat ID**。
4. 打开本网页右上角 **「设置」**，填入 `Bot Token` 和 `Chat ID`（若服务器需经代理访问 Telegram，可一并填写 `HTTP 代理`）。
5. 点击底栏左侧 **「发送测试通知」** 确认收到测试消息，再点击 **「保存设置」** 即可。

---

## 测试与开发命令

```bash
npm test        # 运行核心差分状态机与密语格式化单元测试
npm run typecheck  # 前后端严格 TypeScript 类型检查
npm run build   # 构建生产版前端（dist/client）与后端（dist/server）
```
