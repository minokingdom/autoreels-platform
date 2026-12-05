#!/usr/bin/env bash
# Install only the two upstream relay services on the existing Ubuntu host.
set -euo pipefail
pilot_ip=${1:?pass the public IPv4 of the test network}
python3 -c 'import ipaddress,sys; ipaddress.IPv4Address(sys.argv[1])' "$pilot_ip"
[[ $(id -u) == 0 && $(uname -m) == x86_64 ]]
[[ $(stat -fc %T /sys/fs/cgroup) == cgroup2fs ]]
command -v nft >/dev/null
stage=$(mktemp -d)
trap 'rm -f "$stage/hbbs.deb" "$stage/hbbr.deb"; true' EXIT
base=https://github.com/rustdesk/rustdesk-server/releases/download/1.1.16
cd "$stage"
for service in hbbs hbbr; do
  curl -fsSL --retry 2 -o "$service.deb" "$base/rustdesk-server-${service}_1.1.16_amd64.deb"
done
sha256sum -c <<'DIGESTS'
7d007f6cc9392b94d3b2d545b288299c1cabced9aeee20e1319cf703fc4a2904  hbbs.deb
e829f6ed12a5c3d2cede949bffff1821593f7da4df4f32fb483ea4c7440ed360  hbbr.deb
DIGESTS
install -d /opt/autoreels-rustdesk
id ar-rustdesk >/dev/null 2>&1 || useradd --system --home-dir /var/lib/autoreels-rustdesk --shell /usr/sbin/nologin ar-rustdesk
install -d -m 0700 -o ar-rustdesk -g ar-rustdesk /var/lib/autoreels-rustdesk
# An isolated nft table only filters inbound RustDesk ports. Existing host rules stay intact.
install -d -m 0755 /etc/autoreels-rustdesk
cat > /etc/autoreels-rustdesk/pilot.nft <<NFT
add table inet autoreels_support
flush table inet autoreels_support
table inet autoreels_support {
  chain pilot_input {
    type filter hook input priority -10; policy accept;
    iifname "lo" accept
    ip saddr $pilot_ip accept
    tcp dport 21115-21119 drop
    udp dport 21116 drop
  }
}
NFT
nft --check -f /etc/autoreels-rustdesk/pilot.nft
cat >/etc/systemd/system/autoreels-relay-filter.service <<'UNIT'
[Unit]
Description=Restrict AutoReels RustDesk pilot ports
Before=autoreels-hbbs.service autoreels-hbbr.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/sbin/nft -f /etc/autoreels-rustdesk/pilot.nft
UNIT
for service in hbbs hbbr; do
  dpkg-deb -x "$service.deb" "$stage/$service"
  binary=$(find "$stage/$service" -type f -name "$service" -print -quit)
  install -m 0755 "$binary" "/opt/autoreels-rustdesk/$service"
  args='-k _'
  if [[ $service == hbbs ]]; then args='-k _ -r 35.76.148.202:21117'; fi
  cat > "/etc/systemd/system/autoreels-$service.service" <<UNIT
[Unit]
Description=AutoReels attended support pilot ($service)
Requires=autoreels-relay-filter.service
After=network-online.target autoreels-relay-filter.service
[Service]
User=ar-rustdesk
Group=ar-rustdesk
WorkingDirectory=/var/lib/autoreels-rustdesk
ExecStart=/opt/autoreels-rustdesk/$service $args
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/autoreels-rustdesk
UMask=0077
IPAddressDeny=any
IPAddressAllow=localhost $pilot_ip/32
[Install]
WantedBy=multi-user.target
UNIT
done
systemctl daemon-reload
systemctl restart autoreels-relay-filter
systemctl enable --now autoreels-hbbs
for attempt in {1..15}; do
  [[ -s /var/lib/autoreels-rustdesk/id_ed25519.pub ]] && break
  sleep 1
done
test -s /var/lib/autoreels-rustdesk/id_ed25519.pub
systemctl enable --now autoreels-hbbr
for service in hbbs hbbr; do
  systemctl is-active "autoreels-$service"
done
nft list chain inet autoreels_support pilot_input >/dev/null
