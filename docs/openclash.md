# 与 OpenClash 共存

本文记录本项目和 OpenClash 同时运行时的注意事项，全部来自实际排障。

## 1. 为什么需要 nftables 钩子

OpenClash 会在 `inet fw4` 里插入运行时规则，把 TCP 重定向到 `7892`、UDP tproxy 到 `7895`。
AmneziaWG 服务端监听 `51820/udp`，如果不管，会出现两种抢流量：

| 位置 | 症状 | 处理 |
|---|---|---|
| `dstnat_wan`（全端口 DMZ） | 51820 被 DNAT 到内网设备，握手收不到 | DMZ 拆成 `1-51819` + `51821-65535` |
| `mangle_prerouting` / `mangle_output` | 隧道回包被 tproxy 进 mihomo，客户端握手成功但上不了网 | 见下方钩子 |

包内的 `/usr/share/nftables.d/chain-pre/{input,forward}/10-awg.nft` 负责放行 `awg0`，
`chain-pre/mangle_{prerouting,output}/10-awg.nft` 负责让 51820/UDP 绕过 OpenClash。

> 这些是 fw4 原生钩子，`fw4 reload` 不会丢，比往表里 `insert rule` 可靠。

## 2. 千万不要在 VPN 启动时执行 `fw4 reload`

OpenClash 的拦截规则是**它自己在启动后插入的运行时规则**，而且有节流：

```
【10/10】Skip Reload OpenClash Firewall Rules Until 5 Minutes Later...
```

如果在 AmneziaWG 启动脚本里跑 `fw4 reload`，会把这张表重建一遍，而 OpenClash 因为节流拒绝重插，
结果 **`chain openclash` 变空** —— 全屋（不只是 VPN）都会变成直连。

本项目已经把这个动作从 `awg0-run` 里去掉了，改用静态 nft 片段。

## 3. DNS：为什么客户端拿到的 IP 是错的

两种常见情况：

1. 客户端用公司/运营商 DNS → `google.com` 被污染成 `104.244.42.197`（Twitter 的 IP）
2. 客户端用路由器 DNS，但 Windows 没有把配置里的 `DNS = 192.168.50.1` 应用到网卡

症状：能连上，但 Google/ChatGPT 打不开，日志里能看到：

```
[TCP] 10.66.66.2:55564 --> 104.244.42.197:443 match DomainSuffix(google.com) using ...
```

**解决**：OpenClash → 覆写设置 → Meta → 自定义 Sniffer，加 `override-destination: true`
（或把客户端 DNS 指到路由器）。本项目 `docs/` 里有示例文件。

## 4. 让 AI / Google 固定走某个节点

oixCloud 这类订阅会带 `AI Suite` 组和对应的 `RULE-SET,AI Suite,AI Suite` 规则。
想再额外固定 Google，可以写一个覆写模块（`/etc/openclash/overwrite/<NAME>`）：

```yaml
#!NAME = AI_US
#!DESC = Google / AI 走美国节点
#!CONFIG = all

[YAML]
+rules:
  - DOMAIN-SUFFIX,google.com,AI Suite
  - DOMAIN-SUFFIX,googleapis.com,AI Suite
  - DOMAIN-SUFFIX,chatgpt.com,AI Suite
  - DOMAIN-SUFFIX,claude.ai,AI Suite
```

然后在「插件设置 → 覆写设置 → 模块」里启用它。

> 覆写模块里**不要写死旧订阅的节点名**（例如 `🇺🇸 V美国 02`）。换订阅后节点不存在，
> 内核会直接报 `proxy group[x]: XX: '...' not found` 并拒绝启动。

## 5. 切换订阅前先清 `history/`

OpenClash 把策略组选择存在 `/etc/openclash/history/<配置名>.db`。换配置时如果旧组名还在，
会带着旧的节点名去合并，同样导致内核启动失败。切换前：

```sh
rm -f "/etc/openclash/history/<新配置名>.db" /etc/openclash/cache.db
```

## 6. 排查顺序建议

1. `nft list chain inet fw4 openclash` —— 空就是没接管
2. `nft list chain inet fw4 openclash_dns_redirect` —— 有没有 `redirect to :7874`
3. `grep 10.66.66 /tmp/openclash.log` —— 隧道流量有没有进 mihomo
4. `ipconfig /flushdns` —— Windows 缓存会让你怀疑人生
