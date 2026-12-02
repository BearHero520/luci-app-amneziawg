# luci-app-amneziawg

> **AmneziaWG server for OpenWrt**, built on the userspace `amneziawg-go` daemon, with a native LuCI UI.

[中文说明](README.md) · [OpenClash coexistence notes](docs/openclash.md)

AmneziaWG is the DPI-resistant fork of WireGuard. The official kernel module must be compiled
against the exact firmware kernel, which most third-party OpenWrt builds cannot provide.
This project uses the **pure userspace implementation** instead: no kernel module, only `/dev/net/tun`.

## Features

- Userspace `amneziawg-go` — no kernel-module matching, survives firmware kernel upgrades
- Native LuCI page: service status, peer list, add/remove, QR codes
- Per-device routing mode: **full tunnel** (all traffic) or **split** (LAN only)
- Automatic key/IP allocation, hot config reload without dropping connections
- nftables hooks so it coexists with OpenClash (51820/UDP is excluded)
- `.ipk` package with a postinst that creates config, opens the firewall and starts the service

## Install

### From release

```sh
opkg install luci-app-amneziawg_<version>_<arch>.ipk
```

or LuCI → System → Software → Upload Package.

> If the same files already exist on the box, add `--force-overwrite`.

Then open **Services → AmneziaWG**.

### From source

```sh
git clone https://github.com/BearHero520/luci-app-amneziawg.git
cd luci-app-amneziawg
sh scripts/install.sh
```

## Usage

1. **Add device** → pick a name (`phone`) and a purpose:
   - **Full** — all traffic leaves through your home connection (and its OpenClash rules)
   - **Split** — only `192.168.50.0/24`
2. **Config / QR** → scan with AmneziaVPN or import the `.conf`
3. One config = one device. WireGuard keeps a single endpoint per peer, two devices sharing
   a key will keep kicking each other offline.

## Gotchas

- `DNS` in the client config is **not always applied** by the Windows client — set the tunnel
  adapter's DNS manually, otherwise you may get poisoned answers.
- If the client has public IPv6, dual-stack sites will **bypass the tunnel over IPv6**.
  Disable IPv6 on the client adapter.
- Do not combine with a full-range DMZ: it will steal 51820/UDP. Split the DMZ into
  `1-51819` + `51821-65535`.

## Build

```sh
# amneziawg-go (cross-compiles from any OS)
GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o root/usr/bin/amneziawg-go .

# awg (C, needs a musl toolchain; CI does this in an Alpine container)
sh build/make-ipk.sh 1.0.0 x86_64
```

CI builds `x86_64`, `aarch64_cortex-a53` and `arm_cortex-a7` on every tag.

## License

Scripts and LuCI page: MIT. Bundled binaries: `amneziawg-go` (MIT), `amneziawg-tools` (GPL-2.0).
