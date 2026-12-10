#!/bin/sh
# Modul ES tidak jalan dari file://, jadi buka lewat server lokal.
cd "$(dirname "$0")" && echo "Buka http://localhost:8080" && python3 -m http.server 8080
