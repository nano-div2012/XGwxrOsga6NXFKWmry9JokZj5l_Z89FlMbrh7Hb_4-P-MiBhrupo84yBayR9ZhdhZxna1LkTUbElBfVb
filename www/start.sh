#!/bin/sh
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang."
  echo "Termux : pkg install nodejs -y"
  echo "Linux  : apt install nodejs  (minimal versi 18)"
  exit 1
fi
while true; do
  node server.js
  echo "Server berhenti, menyala lagi dalam 3 detik... (tekan Ctrl+C untuk berhenti)"
  sleep 3
done
