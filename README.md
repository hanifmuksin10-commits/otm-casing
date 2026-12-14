# OTM Unibody — Casing Elektronik 3D

Model 3D interaktif untuk evaluasi desain casing elektronik OTM. Dibuka di browser, bisa diputar 360°, di-zoom, dan diunduh sebagai file `.glb`.

## Akses

Server lokal sudah dijalankan di:

**http://localhost:8765/**

Jika server perlu dijalankan ulang:

```bash
cd /home/ratom/otm-casing
python3 -m http.server 8765
```

Untuk diakses dari HP di jaringan yang sama, gunakan alamat IP komputer + port `8765`
(misalnya `http://192.168.x.x:8765/`).

## Spesifikasi model

| Item | Ukuran |
| --- | --- |
| Rongga dalam (P × L × T) | 77 × 55 × 33 mm |
| Dimensi luar | 81 × 59 × 37 mm |
| Ketebalan dinding | 2 mm seragam |
| Sudut luar | radius ±3 mm |
| Material | ABS hitam doff |
| Konstruksi | Unibody, tanpa tutup pisah / baut / kupingan |

Fitur:

- Satu sisi ujung 55 mm terbuka penuh (mulut 55 × 33 mm) untuk modul dan resin.
- Logo **OTM** emboss di tengah atas, huruf tebal italic, material perak metalik.
- Dua jendela dudukan mini voltmeter di sisi panjang 77 mm.
  - Kiri: display merah **12.4**.
  - Kanan: display biru **16.0**.
- Dua port kabel bulat dengan grommet karet: **INPUT** di kiri, **OUTPUT** di kanan.
- Tidak ada parting line, sekrup, atau dudukan pengikat di bagian bawah.

## Kontrol

- **Drag** — putar model.
- **Scroll / pinch** — zoom.
- **1–4** — pindah sudut pandang (Hero, Sisi meter, Atas, Mulut terbuka).
- **T / tombol Turntable** — putar otomatis.
- **A / tombol Anotasi** — tampilkan penanda bagian penting.
- **Unduh .GLB** — ekspor model untuk dibuka di Blender, CAD viewer, atau AR.

## Isi folder

```
otm-casing/
├── index.html          # viewer 3D
├── styles.css          # tampilan studio & UI
├── main.js             # geometri CSG, material, lighting, interaksi
├── vendor/             # three.js + addon (lokal, tanpa CDN)
├── renders/            # render studio (PNG)
└── README.md
```

Model dibangun secara parametris dari ukuran rongga 77 × 55 × 33 mm, dinding 2 mm,
dan operasi CSG untuk rongga, bukaan ujung, dua jendela meter, serta dua port kabel.
