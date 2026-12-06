# Studio Olakan Semula Jadi v4 (Natural Convection Studio)

WebApp P&P interaktif bagi topik **Pemindahan Haba Olakan Semula Jadi (*Natural Convection Heat Transfer*)** yang dioptimumkan untuk hos di **Vercel** dan sematan (*Embed URL*) di **Google Sites**.

## Pembaharuan Versi 4
- **Graf Adaptif + Garisan Keratan (`A-A'`)**: Graf berubah mengikut fizik sebenar setiap geometri (Plat Menegak, Mendatar Atas, Mendatar Bawah, dan Silinder Mendatar termasuk taburan $h(\theta)$ klasik).
- **Prob Pengukur Interaktif (*Virtual Probe*)**: Gerakkan kursor di atas kanvas untuk membaca suhu tempatan ($T$), anggaran halaju ($V$), dan zon fizikal secara masa nyata.
- **Butang Pantas Tukar Panas <-> Sejuk**: Menyongsangkan $T_s \leftrightarrow T_\infty$ dengan satu klik untuk melihat perubahan drastik aliran bebas vs terperangkap.
- **Tab 2 — Pengiraan Langkah demi Langkah**: Paparan andaian fizikal, sifat bendalir pada $T_f$, penggantian nilai berangka langkah demi langkah, serta semakan dimensi.
- **Tab 3 — Perbandingan Orientasi & Konteks P&P**: Perbandingan serentak 4 geometri lengkap dengan nisbah kecekapan relatif, punca fizikal, dan panduan reka bentuk *Salah vs. Betul*.

## Cara Deploy ke Vercel & Google Sites
1. Muat naik (*push*) folder ini ke repositori GitHub.
2. Import repositori di [Vercel](https://vercel.com) (Vite akan dikesan secara automatik).
3. Di Google Sites: **Insert -> Embed -> By URL**, tampal pautan Vercel, dan pilih **Whole page**.
