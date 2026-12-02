# luci-app-amneziawg

[![build](https://github.com/BearHero520/luci-app-amneziawg/actions/workflows/build.yml/badge.svg)](https://github.com/BearHero520/luci-app-amneziawg/actions/workflows/build.yml)
[English](README.en.md) · [与 OpenClash 共存](docs/openclash.md)

> OpenWrt 上的 **AmneziaWG 服务端**（用户态 `amneziawg-go`）+ **LuCI 图形界面**，一条命令安装。

AmneziaWG 是 WireGuard 的抗 DPI 分支（加扰、伪包头），常用于在深度包检测环境下建立隧道。
官方内核模块要针对固件内核版本编译，很多第三方固件（Kwrt / iStoreOS / ImmortalWrt 的各种内核）
根本拿不到匹配的 `kmod-amneziawg`。本项目改用 **纯用户态实现**：不依赖内核模块，只要能开 `/dev/net/tun` 就能跑。

## 特性

- 🚀 用户态 `amneziawg-go`，**不需要匹配内核版本**，也不怕固件升级内核
- 🖥️ 原生 LuCI 页面（JS 视图，不是外挂网页）：服务状态 / 设备列表 / 添加删除 / 二维码
- 🧩 每个设备可单独选择 **全局**（所有流量走家里）或 **分流**（只访问内网）
- 🔑 自动生成密钥、自动分配 IP、配置热更新（`awg setconf`，不断线）
- 🛡️ 自带 nftables 钩子，和 OpenClash 共存时不会抢走 51820/UDP
- 📦 提供 `.ipk` 安装包，`postinst` 自动建配置、放行防火墙、开机自启

## 截图

（运行状态页包含：运行状态 / 接口地址 / 监听端口 / MTU / 公钥 / 混淆参数 / 设备数；设备列表支持一键出配置与二维码）

## 安装

### 方式一：ipk（推荐）

去 [Releases](https://github.com/BearHero520/luci-app-amneziawg/releases/latest) 下载对应架构的包（CI 自动构建）：

| 架构 | 适用设备 | 文件名 |
|---|---|---|
| `x86_64` | 常见软路由（N5105、J4125…） | `…_x86_64.ipk` |
| `aarch64_cortex-a53` | ARM64 软路由（R4S、N1、树莓派…） | `…_aarch64_cortex-a53.ipk` |
| `arm_cortex-a7` | 32 位 ARM（部分老设备） | `…_arm_cortex-a7.ipk` |

安装：

```sh
opkg install /tmp/luci-app-amneziawg_1.0.0-1_x86_64.ipk
```

或在 LuCI：**系统 → 软件包 → 上传安装**。

> 如果目标机已经有同名文件（例如手工装过），加 `--force-overwrite`。

> 备用下载（网络限制导致 Release 附件不可用时）：[`packages/luci-app-amneziawg_1.0.0-1_x86_64.ipk`](packages/luci-app-amneziawg_1.0.0-1_x86_64.ipk)

安装完打开 LuCI：**服务 → AmneziaWG**。

### 方式二：源码安装（无 opkg / 自定义）

```sh
git clone https://github.com/BearHero520/luci-app-amneziawg.git
cd luci-app-amneziawg
sh scripts/install.sh          # 复制文件 + 执行 postinst
```

## 使用

1. 「添加设备」填个名字（如 `phone`），选 **用途**：
   - **全局** —— 手机所有流量从家里出去（再经家里的 OpenClash 分流）
   - **分流** —— 只走 `192.168.50.0/24`，用来访问 NAS
2. 点「配置 / 二维码」，用 **AmneziaVPN** 扫码或导入 `.conf`
3. 同一份配置**只能给一台设备**用（WireGuard 协议限制：一个 peer 一个 endpoint，两台同时连会互相顶掉）

## 必读：DNS 与 IPv6

- 客户端配置里 `DNS = <路由器 IP>`，但 **Windows 客户端不一定应用**。公司电脑建议手动把隧道网卡的 DNS 指到路由器，否则会拿到被污染的解析结果。
- 客户端如果同时有公网 IPv6，Google 这类双栈站点会**优先走 IPv6 绕过隧道**。解决办法：在客户端网卡上关闭 IPv6。

## 和 OpenClash 共存

项目自带的 nftables 片段做了两件事：

- `chain-pre/input`、`chain-pre/forward`：放行 `awg0` 的进出流量（不依赖 fw4 zone 是否在启动时存在）
- `chain-pre/mangle_output`、`chain-pre/mangle_prerouting`：让 **51820/UDP** 不被 OpenClash 的 tproxy 劫持

> ⚠️ 不要让它和「全端口 DMZ」同时存在：DMZ 会把 51820 也转发走。把 DMZ 拆成 `1-51819` + `51821-65535` 即可。

## 组件

| 路径 | 说明 |
|---|---|
| `root/usr/bin/amneziawg-go` | 用户态守护（**二进制未入库**，见「构建」） |
| `root/usr/bin/awg` | amneziawg-tools（`awg` 命令） |
| `root/usr/sbin/awg-manage` | 后端：增删设备、生成配置/二维码、启停服务 |
| `root/usr/sbin/awg0-run` | 守护循环：单实例锁 + 崩溃重启 |
| `root/etc/init.d/amneziawg` | 开机自启 |
| `root/www/luci-static/resources/view/amneziawg/overview.js` | LuCI 页面 |
| `root/usr/share/luci/menu.d`、`rpcd/acl.d` | 菜单与权限 |
| `root/usr/share/nftables.d/**/10-awg.nft` | 防火墙钩子 |
| `ipk/` | 打包用的 control / postinst / prerm |

## 构建

### 1. 生成二进制（在 x86_64 Linux / macOS / Windows 上交叉编译）

```sh
git clone --depth 1 https://github.com/amnezia-vpn/amneziawg-go
cd amneziawg-go
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o amneziawg-go .
# ARM 软路由把 GOARCH 换成 arm64（或 arm + GOARM=7）
```

`awg` 用官方预编译（musl 版可直接在 OpenWrt 运行）：

```sh
curl -LO https://github.com/amnezia-vpn/amneziawg-tools/releases/download/v3.1.20260812/alpine-3.19-amneziawg-tools.zip
unzip -j alpine-3.19-amneziawg-tools.zip
```

把 `amneziawg-go`、`awg` 放进 `root/usr/bin/`（`chmod +x`）。

### 2. 打 ipk

```sh
sh build/make-ipk.sh 1.0.0 x86_64
# -> dist/luci-app-amneziawg_1.0.0-1_x86_64.ipk
```

> 新版 opkg 的 ipk 其实是 **tar.gz 里套 `debian-binary` + `control.tar.gz` + `data.tar.gz`**，不是老的 ar 格式。脚本按这个格式打包。

## 已知限制

- 二进制与架构绑定（`x86_64` / `aarch64` …），换路由器要重新编译
- 只有 IPv4（`AllowedIPs = 0.0.0.0/0`）；需要 IPv6 隧道要另加 `::/0` 与服务端地址
- 包内**不含任何私钥**：新装即全新密钥；迁移现有设备请自行带走 `/etc/config/amneziawg` 与 `/etc/amneziawg/`

## License

本仓库的脚本与 LuCI 页面：**MIT**。
第三方组件：`amneziawg-go`（MIT）、`amneziawg-tools` / `awg`（GPL-2.0）。分发二进制时请遵守各自许可证。
