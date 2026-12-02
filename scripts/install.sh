#!/bin/sh
# 不走 opkg 的安装脚本（已复制文件 + 执行 postinst）
set -e
[ "$(id -u)" = "0" ] || { echo "需要 root"; exit 1; }
SRC=$(cd "$(dirname "$0")/.." && pwd)

cp -a "$SRC/root/." /
chmod 755 /usr/bin/amneziawg-go /usr/bin/awg /usr/sbin/awg-manage /usr/sbin/awg0-run /etc/init.d/amneziawg

sh "$SRC/ipk/postinst"
echo "安装完成：LuCI → 服务 → AmneziaWG"
