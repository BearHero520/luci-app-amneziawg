#!/bin/sh
# 构建 luci-app-amneziawg 的 ipk
# 用法: sh build/make-ipk.sh [版本] [架构]
set -e
VER="${1:-1.0.0}"
ARCH="${2:-x86_64}"
ROOT=$(cd "$(dirname "$0")/.." && pwd)

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# data
cp -a "$ROOT/root/." "$TMP/"
chmod 755 "$TMP/usr/bin/amneziawg-go" "$TMP/usr/bin/awg" \
          "$TMP/usr/sbin/awg-manage" "$TMP/usr/sbin/awg0-run" \
          "$TMP/etc/init.d/amneziawg" 2>/dev/null || true

# control
mkdir -p "$TMP/CONTROL"
cp "$ROOT/ipk/control" "$TMP/CONTROL/control"
cp "$ROOT/ipk/postinst" "$TMP/CONTROL/postinst"
cp "$ROOT/ipk/prerm" "$TMP/CONTROL/prerm"
chmod 755 "$TMP/CONTROL/postinst" "$TMP/CONTROL/prerm"
sed -i "s/^Version:.*/Version: $VER-1/" "$TMP/CONTROL/control"
sed -i "s/^Architecture:.*/Architecture: $ARCH/" "$TMP/CONTROL/control"

# 打包（新 opkg 格式：tar.gz 套三个成员）
mkdir -p "$ROOT/dist"
cd "$TMP"
tar -czf data.tar.gz ./usr ./www ./etc
(cd CONTROL && tar -czf ../control.tar.gz ./control ./postinst ./prerm)
echo "2.0" > debian-binary
tar -czf "$ROOT/dist/luci-app-amneziawg_${VER}-1_${ARCH}.ipk" \
        ./debian-binary ./control.tar.gz ./data.tar.gz
echo "built: $ROOT/dist/luci-app-amneziawg_${VER}-1_${ARCH}.ipk"
