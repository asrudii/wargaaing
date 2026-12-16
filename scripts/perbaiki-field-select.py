#!/usr/bin/env python3
"""Ubah `<Field ...><Select ...>…</Select></Field>` jadi bentuk render-prop.

Radix Select tidak menerima id/aria-* (props berhenti di Root, tak sampai ke
tombol trigger), jadi label-nya menunjuk elemen yang tidak ada. Field kini
menerima children berupa fungsi; skrip ini memasangnya otomatis.

Jalan sekali. READ-ONLY kalau dipanggil tanpa --tulis.
"""
import re
import sys
from pathlib import Path

TULIS = "--tulis" in sys.argv


def indent_of(line: str) -> str:
    return line[: len(line) - len(line.lstrip())]


def proses(teks: str, nama: str) -> tuple[str, int]:
    keluaran = []
    i = 0
    jumlah = 0
    while True:
        m = re.compile(r"[ \t]*<Field\b").search(teks, i)
        if not m:
            keluaran.append(teks[i:])
            break
        awal = m.start()
        # ujung tag pembuka Field
        gt = teks.index(">", m.end() - 1)
        tag = teks[awal : gt + 1]
        if tag.rstrip().endswith("/>"):  # self-closing, tak mungkin punya anak
            keluaran.append(teks[i : gt + 1])
            i = gt + 1
            continue
        # cari </Field> berpasangan
        kedalaman = 1
        j = gt + 1
        while kedalaman:
            nf = teks.find("<Field", j)
            nt = teks.find("</Field>", j)
            if nt == -1:
                raise SystemExit(f"</Field> tidak ketemu di {nama}")
            if nf != -1 and nf < nt:
                kedalaman += 1
                j = nf + 6
            else:
                kedalaman -= 1
                j = nt + 8
        akhir = j
        dalam = teks[gt + 1 : akhir - 8]
        if "<Select" not in dalam:
            keluaran.append(teks[i:akhir])
            i = akhir
            continue
        # Idempoten: blok ini sudah dibungkus render-prop sebelumnya.
        if dalam.lstrip().startswith("{(a11y) =>"):
            keluaran.append(teks[i:akhir])
            i = akhir
            continue

        dasar = indent_of(tag)
        # buang baris kosong di tepi
        isi = dalam.strip("\n")
        baris = [b for b in isi.split("\n") if b.strip()]
        # indentasi relatif blok isi
        ind_isi = min(
            (indent_of(b) for b in baris if b.strip()),
            key=len,
            default=dasar + "\t",
        )
        isi_baru = "\n".join(
            (dasar + "\t\t" + b[len(ind_isi) :]) if b.strip() else b for b in baris
        )
        # SelectTrigger -> pasang {...a11y}
        if "<SelectTrigger" not in isi_baru:
            raise SystemExit(f"Field+Select tanpa SelectTrigger di {nama}")
        isi_baru = re.sub(
            r"<SelectTrigger\b(?!\s*\{\.\.\.a11y\})",
            "<SelectTrigger {...a11y}",
            isi_baru,
            count=1,
        )
        baru = (
            f"{tag}\n"
            f"{dasar}\t{{(a11y) => (\n"
            f"{isi_baru}\n"
            f"{dasar}\t)}}\n"
            f"{dasar}</Field>"
        )
        keluaran.append(teks[i:awal])
        keluaran.append(baru)
        jumlah += 1
        i = akhir
    return "".join(keluaran), jumlah


total = 0
for p in sorted(Path("src").rglob("*.tsx")):
    if p.name == "field.tsx":
        continue
    asli = p.read_text()
    baru, n = proses(asli, str(p))
    if n:
        print(f"  {p}: {n} Field+Select")
        total += n
        if TULIS:
            p.write_text(baru)
print(f"total: {total}" + ("" if TULIS else "  (uji — tidak ditulis)"))
