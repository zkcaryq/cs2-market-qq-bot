# CS2 QQ Bot

面向 QQ 群聊和单聊的 CS2 市场数据机器人。QQ 消息通过 Gateway WebSocket 接入，不需要域名或 Webhook。简单查询由本地确定性路由、缓存和聚合层直接处理；复杂观点分析通过统一市场数据包交给外部智能体。

## 数据能力

- SteamDT：完整覆盖当前 13 个个人可用工具。
- CSQAQ：完整覆盖当前 24 个个人可用工具。
- CSQAQ 企业工具始终隐藏；已从 MCP 移除的 `get_trade_list`、`get_trade_detail` 不再开放。
- 群里 `@机器人 大盘`、`@机器人 USP次时代` 这类简单关键词/饰品查询直接由脚本、缓存和聚合层处理。
- `帮我分析 <完整饰品名>`、`<完整饰品名> 后续走势怎么样` 这类复杂判断会先生成价格、7 日均价、K 线、大盘和 CSQAQ 统计的组合数据包，再交给智能体/LLM。
- `/steamdt`、`/csqaq`、`/snapshot` 保留为高级/调试入口，不要求普通群友使用斜杠命令。

## 数据执行层

所有上游调用统一经过：

1. 参数和个人/管理员权限检查；
2. 请求键去重；
3. 分级 TTL 缓存和磁盘持久化；
4. stale-while-revalidate 后台刷新；
5. SteamDT 工具级和 CSQAQ 提供方级本地限速。

缓存文件写入 `.cache/query-cache/`，不包含 API Key。错误响应不会按正常 TTL 缓存。

## 开发

```powershell
npm install
npm test
npm run dev
```

`npm test` 会先编译 TypeScript，再运行工具目录、意图、缓存和限速测试。

## 阿里云部署

服务器只需要出站 HTTPS/WSS 网络，不需要域名、证书或开放入站端口。复制 `.env.example` 为 `.env` 并填写真实凭据；不要把 `.env` 提交到 Git。

当前 TypeScript SteamDT 适配器加载 JavaScript `lib.js`。可将提供方仓库放在机器人同级目录，或设置 `STEAMDT_LIB_PATH=/absolute/path/to/lib.js`。最终若由 Hermes/OpenClaw 接管 QQ Gateway，应改为把市场数据层作为其 skill/MCP 使用，避免同一个 QQ AppID 同时建立两套 Gateway 连接。

更完整的用户用法见 [USER_GUIDE.md](./USER_GUIDE.md)。
