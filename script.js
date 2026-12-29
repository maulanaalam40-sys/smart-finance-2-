/* ==========================================
   SMART FINANCE 2.0
   COMPLETE FINANCIAL MANAGEMENT SYSTEM
========================================== */

// ==========================================
// 1. PENYIMPANAN DATA
// ==========================================

function ambilData(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key));
        return Array.isArray(data) ? data : [];
    } catch {
        return [];
    }
}

let transaksi = ambilData("transaksi");
let tabungan = ambilData("tabungan");
// ==========================================
// MENGAMBIL DATA DARI SUPABASE
// ==========================================

async function muatDataSupabase() {

    const { data: { user }, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError) throw userError;

    if (!user) {
        throw new Error("Sesi login tidak ditemukan.");
    }

    const [hasilTransaksi, hasilTabungan] = await Promise.all([

        supabaseClient
            .from("transactions")
            .select("*")
            .order("tanggal", { ascending: false }),

        supabaseClient
            .from("savings")
            .select("*")
            .order("created_at", { ascending: false })

    ]);

    if (hasilTransaksi.error) throw hasilTransaksi.error;
    if (hasilTabungan.error) throw hasilTabungan.error;

    transaksi = (hasilTransaksi.data || []).map(data => ({
        id: data.id,
        jenis: data.jenis,
        nama: data.nama,
        kategori: data.kategori,
        jumlah: Number(data.jumlah),
        tanggal: data.tanggal
    }));

    tabungan = (hasilTabungan.data || []).map(data => ({
        id: data.id,
        nama: data.nama_target,
        target: Number(data.jumlah_target),
        terkumpul: Number(data.terkumpul || 0)
    }));

    perbaruiSemua();
}

let chartKeuangan = null;
let chartKategori = null;
let chartLaporan = null;

// Memastikan data transaksi lama tetap bisa dibaca
transaksi = transaksi.map(data => ({
    ...data,
    jumlah: Number(data.jumlah) || 0,
    tanggal: ubahTanggalISO(data.tanggal)
}));

// ==========================================
// 2. FUNGSI DASAR
// ==========================================

function formatRupiah(angka) {
    return "Rp " + Number(angka || 0).toLocaleString("id-ID");
}

function simpanTransaksi() {
    localStorage.setItem("transaksi", JSON.stringify(transaksi));
}

function simpanTabungan() {
    localStorage.setItem("tabungan", JSON.stringify(tabungan));
}

function tanggalSekarang() {
    const sekarang = new Date();
    const tahun = sekarang.getFullYear();
    const bulan = String(sekarang.getMonth() + 1).padStart(2, "0");
    const hari = String(sekarang.getDate()).padStart(2, "0");

    return `${tahun}-${bulan}-${hari}`;
}

// Mengubah tanggal lama menjadi format ISO
function ubahTanggalISO(tanggal) {
    if (!tanggal) return tanggalSekarang();

    const teks = String(tanggal);

    if (/^\d{4}-\d{2}-\d{2}$/.test(teks)) {
        return teks;
    }

    const bagian = teks.split("/");

    if (bagian.length === 3) {
        const hari = bagian[0].padStart(2, "0");
        const bulan = bagian[1].padStart(2, "0");
        let tahun = bagian[2];

        if (tahun.length === 2) {
            tahun = "20" + tahun;
        }

        return `${tahun}-${bulan}-${hari}`;
    }

    return tanggalSekarang();
}

function formatTanggal(tanggal) {
    if (!tanggal) return "-";

    const [tahun, bulan, hari] = tanggal.split("-");

    return `${hari}/${bulan}/${tahun}`;
}

function bulanSekarang() {
    return tanggalSekarang().slice(0, 7);
}

function buatElemen(tag, className, teks) {
    const elemen = document.createElement(tag);

    if (className) elemen.className = className;
    if (teks !== undefined) elemen.textContent = teks;

    return elemen;
}

// ==========================================
// 3. NAVIGASI HALAMAN
// ==========================================

const menuNavigasi = document.querySelectorAll(".nav-link");
const semuaHalaman = document.querySelectorAll(".page");

menuNavigasi.forEach(menu => {
    menu.addEventListener("click", function(event) {
        event.preventDefault();

        const tujuan = this.dataset.page;

        semuaHalaman.forEach(halaman => {
            halaman.classList.remove("active");
        });

        menuNavigasi.forEach(item => {
            item.classList.remove("active");
        });

        document.getElementById(tujuan).classList.add("active");
        this.classList.add("active");

        window.scrollTo(0, 0);

        if (tujuan === "dashboard") {
            tampilkanDashboard();
        }

        if (tujuan === "transaksi") {
            tampilkanTransaksi();
        }

        if (tujuan === "tabungan") {
            tampilkanTabungan();
        }

        if (tujuan === "laporan") {
            tampilkanLaporan();
        }
    });
});

// ==========================================
// 4. PERHITUNGAN KEUANGAN
// ==========================================

function hitungKeuangan() {
    let pemasukan = 0;
    let pengeluaran = 0;

    transaksi.forEach(data => {
        if (data.jenis === "pemasukan") {
            pemasukan += data.jumlah;
        } else if (data.jenis === "pengeluaran") {
            pengeluaran += data.jumlah;
        }
    });

    const saldo = pemasukan - pengeluaran;

    document.getElementById("saldo").textContent =
        formatRupiah(saldo);

    document.getElementById("pemasukan").textContent =
        formatRupiah(pemasukan);

    document.getElementById("pengeluaran").textContent =
        formatRupiah(pengeluaran);

    document.getElementById("totalTabungan").textContent =
        formatRupiah(
            tabungan.reduce((total, item) =>
                total + Number(item.terkumpul || 0), 0
            )
        );
}


// ==========================================
// 5. TAMBAH TRANSAKSI
// ==========================================

document.getElementById("formTransaksi")
.addEventListener("submit", async function(event) {

    event.preventDefault();

    const jenis = document.getElementById("jenis").value;
    const nama = document.getElementById("nama").value.trim();
    const kategori = document.getElementById("kategori").value;

    const jumlah = Number(
        document.getElementById("jumlah").value.replace(/\./g, "")
    );

    const tanggal = document.getElementById("tanggalTransaksi").value;

    if (
        !nama ||
        !Number.isSafeInteger(jumlah) ||
        jumlah <= 0 ||
        !tanggal
    ) {
        alert("Periksa kembali data transaksi!");
        return;
    }

    try {

        const { data, error } = await supabaseClient
            .from("transactions")
            .insert([{
                jenis: jenis,
                nama: nama,
                kategori: kategori,
                jumlah: jumlah,
                tanggal: tanggal
            }])
            .select()
            .single();

        if (error) throw error;

        transaksi.push({
            id: data.id,
            jenis: data.jenis,
            nama: data.nama,
            kategori: data.kategori,
            jumlah: Number(data.jumlah),
            tanggal: data.tanggal
        });

        this.reset();

        document.getElementById("tanggalTransaksi").value =
            tanggalSekarang();

        perbaruiSemua();

        alert("Transaksi berhasil disimpan ke database!");

    } catch (error) {

        console.error("Gagal menyimpan transaksi:", error);

        alert("Transaksi gagal disimpan: " + error.message);

    }

});

// ==========================================
// 6. PENCARIAN, FILTER DAN PENGURUTAN
// ==========================================

function ambilTransaksiTerfilter() {
    const pencarian = document
        .getElementById("cariTransaksi")
        .value.toLowerCase().trim();

    const jenis = document.getElementById("filterJenis").value;
    const kategori = document.getElementById("filterKategori").value;
    const urutan = document.getElementById("urutTransaksi").value;

    let hasil = transaksi.filter(data => {
        const cocokPencarian = [
            data.nama,
            data.kategori || "Lainnya",
            data.jumlah,
            formatRupiah(data.jumlah),
            data.tanggal
        ].some(nilai =>
            String(nilai).toLowerCase().includes(pencarian)
        );

        const cocokJenis =
            jenis === "semua" || data.jenis === jenis;

        const cocokKategori =
            kategori === "semua" ||
            (data.kategori || "Lainnya") === kategori;

        return cocokPencarian && cocokJenis && cocokKategori;
    });

    if (urutan === "terbaru") {
        hasil.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    } else if (urutan === "terlama") {
        hasil.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    } else if (urutan === "terbesar") {
        hasil.sort((a, b) => b.jumlah - a.jumlah);
    } else if (urutan === "terkecil") {
        hasil.sort((a, b) => a.jumlah - b.jumlah);
    }

    return hasil;
}

[
    "cariTransaksi",
    "filterJenis",
    "filterKategori",
    "urutTransaksi"
].forEach(id => {
    document.getElementById(id).addEventListener("input", tampilkanTransaksi);
});

// ==========================================
// 7. TABEL TRANSAKSI
// ==========================================

function buatTabelTransaksi(data, tampilkanAksi = true) {
    const tabel = document.createElement("table");

    const kepala = document.createElement("thead");
    const barisKepala = document.createElement("tr");

    const kolom = [
        "Tanggal",
        "Nama Transaksi",
        "Kategori",
        "Jenis",
        "Nominal"
    ];

    if (tampilkanAksi) kolom.push("Aksi");

    kolom.forEach(teks => {
        barisKepala.appendChild(buatElemen("th", "", teks));
    });

    kepala.appendChild(barisKepala);
    tabel.appendChild(kepala);

    const isi = document.createElement("tbody");

    data.forEach(item => {
        const index = transaksi.indexOf(item);
        const baris = document.createElement("tr");

        baris.appendChild(buatElemen("td", "", formatTanggal(item.tanggal)));
        baris.appendChild(buatElemen("td", "", item.nama));
        baris.appendChild(buatElemen("td", "", item.kategori || "Lainnya"));

        const jenis = buatElemen(
            "td",
            item.jenis === "pemasukan" ? "income" : "expense",
            item.jenis === "pemasukan" ? "Pemasukan" : "Pengeluaran"
        );

        baris.appendChild(jenis);

        const nominal = buatElemen(
            "td",
            item.jenis === "pemasukan" ? "income" : "expense",
            (item.jenis === "pemasukan" ? "+ " : "- ") +
            formatRupiah(item.jumlah)
        );

        baris.appendChild(nominal);

        if (tampilkanAksi) {
            const aksi = document.createElement("td");

            const edit = buatElemen("button", "edit-button", "Edit");
            edit.type = "button";

            edit.addEventListener("click", () => editTransaksi(index));

            const hapus = buatElemen("button", "delete-button", "Hapus");
            hapus.type = "button";

            hapus.addEventListener("click", () => hapusTransaksi(index));

            aksi.append(edit, hapus);
            baris.appendChild(aksi);
        }

        isi.appendChild(baris);
    });

    tabel.appendChild(isi);

    return tabel;
}

function tampilkanTransaksi() {
    const daftar = document.getElementById("transactionList");
    const hasil = ambilTransaksiTerfilter();

    daftar.innerHTML = "";

    if (hasil.length === 0) {
        daftar.textContent = transaksi.length === 0
            ? "Belum ada transaksi."
            : "Tidak ditemukan transaksi yang sesuai.";
        return;
    }

    daftar.appendChild(buatTabelTransaksi(hasil));
}


 // ==========================================
// 8. EDIT TRANSAKSI
// ==========================================

async function editTransaksi(index) {

    const data = transaksi[index];

    const namaBaru = prompt("Nama transaksi:", data.nama);
    if (namaBaru === null) return;

    if (!namaBaru.trim()) {
        alert("Nama transaksi tidak boleh kosong!");
        return;
    }

    const jumlahBaru = prompt("Nominal baru:", data.jumlah);
    if (jumlahBaru === null) return;

    const jumlah = Number(jumlahBaru);

    if (!Number.isSafeInteger(jumlah) || jumlah <= 0) {
        alert("Nominal tidak valid!");
        return;
    }

    const kategoriBaru = prompt(
        "Kategori baru:",
        data.kategori || "Lainnya"
    );

    if (kategoriBaru === null) return;

    const jenisBaru = prompt(
        "Jenis transaksi: pemasukan / pengeluaran",
        data.jenis
    );

    if (jenisBaru === null) return;

    if (!["pemasukan", "pengeluaran"].includes(jenisBaru.toLowerCase())) {
        alert("Jenis transaksi tidak valid!");
        return;
    }

    const perubahan = {
        nama: namaBaru.trim(),
        jumlah: jumlah,
        kategori: kategoriBaru.trim() || "Lainnya",
        jenis: jenisBaru.toLowerCase()
    };

    try {

        const { error } = await supabaseClient
            .from("transactions")
            .update(perubahan)
            .eq("id", data.id);

        if (error) throw error;

        Object.assign(data, perubahan);

        perbaruiSemua();

        alert("Transaksi berhasil diperbarui!");

    } catch (error) {

        console.error("Gagal mengedit transaksi:", error);

        alert("Gagal memperbarui transaksi: " + error.message);

    }

}


 // ==========================================
// 9. HAPUS TRANSAKSI
// ==========================================

async function hapusTransaksi(index) {

    if (!confirm("Yakin ingin menghapus transaksi ini?")) return;

    const data = transaksi[index];

    try {

        const { error } = await supabaseClient
            .from("transactions")
            .delete()
            .eq("id", data.id);

        if (error) throw error;

        transaksi.splice(index, 1);

        perbaruiSemua();

        alert("Transaksi berhasil dihapus!");

    } catch (error) {

        console.error("Gagal menghapus transaksi:", error);

        alert("Gagal menghapus transaksi: " + error.message);

    }

}


 // ==========================================
// 10. SISTEM TABUNGAN
// ==========================================

document.getElementById("formTabungan")
.addEventListener("submit", async function(event) {

    event.preventDefault();

    const nama = document.getElementById("namaTarget").value.trim();
    const target = Number(document.getElementById("jumlahTarget").value);

    if (!nama || !Number.isSafeInteger(target) || target <= 0) {
        alert("Masukkan target tabungan dengan benar!");
        return;
    }

    try {

        const { data, error } = await supabaseClient
            .from("savings")
            .insert([{
                nama_target: nama,
                jumlah_target: target,
                terkumpul: 0
            }])
            .select()
            .single();

        if (error) throw error;

        tabungan.push({
            id: data.id,
            nama: data.nama_target,
            target: Number(data.jumlah_target),
            terkumpul: Number(data.terkumpul || 0)
        });

        tampilkanTabungan();
        hitungKeuangan();

        this.reset();

        alert("Target tabungan berhasil dibuat!");

    } catch (error) {

        console.error("Gagal membuat tabungan:", error);

        alert("Gagal membuat tabungan: " + error.message);

    }

});

function tampilkanTabungan() {

    const daftar = document.getElementById("daftarTabungan");
    daftar.innerHTML = "";

    if (tabungan.length === 0) {
        daftar.textContent = "Belum ada target tabungan.";
        hitungKeuangan();
        return;
    }

    tabungan.forEach(data => {

        const persen = Math.min(
            100,
            (data.terkumpul / data.target) * 100
        );

        const item = buatElemen("div", "card tabungan-item");

        item.appendChild(buatElemen("h3", "", data.nama));

        item.appendChild(buatElemen(
            "p",
            "",
            "Terkumpul: " + formatRupiah(data.terkumpul)
        ));

        item.appendChild(buatElemen(
            "p",
            "",
            "Target: " + formatRupiah(data.target)
        ));

        const progress = buatElemen("div", "progress-container");
        const bar = buatElemen("div", "progress-bar");

        bar.style.width = persen + "%";

        progress.appendChild(bar);
        item.appendChild(progress);

        item.appendChild(buatElemen(
            "p",
            "",
            persen.toFixed(1) + "% tercapai"
        ));

        item.appendChild(buatElemen(
            "p",
            "",
            "Sisa: " + formatRupiah(
                Math.max(0, data.target - data.terkumpul)
            )
        ));

        const input = document.createElement("input");
        input.type = "number";
        input.min = "1";
        input.step = "1";
        input.placeholder = "Nominal tambahan tabungan";

        const tombolTambah = buatElemen(
            "button",
            "",
            "Tambah Tabungan"
        );

        tombolTambah.addEventListener("click", async () => {

            const jumlah = Number(input.value);

            if (!Number.isSafeInteger(jumlah) || jumlah <= 0) {
                alert("Masukkan nominal dengan benar!");
                return;
            }

            if (data.terkumpul + jumlah > data.target) {
                alert("Nominal melebihi target tabungan!");
                return;
            }

            const terkumpulBaru = data.terkumpul + jumlah;

            try {

                const { error } = await supabaseClient
                    .from("savings")
                    .update({ terkumpul: terkumpulBaru })
                    .eq("id", data.id);

                if (error) throw error;

                data.terkumpul = terkumpulBaru;

                tampilkanTabungan();
                hitungKeuangan();

                alert("Tabungan berhasil ditambahkan!");

            } catch (error) {

                console.error("Gagal menambah tabungan:", error);

                alert("Gagal menambah tabungan: " + error.message);

            }

        });

        const tombolHapus = buatElemen(
            "button",
            "delete-button",
            "Hapus Target"
        );

        tombolHapus.addEventListener("click", async () => {

            if (!confirm("Hapus target tabungan ini?")) return;

            try {

                const { error } = await supabaseClient
                    .from("savings")
                    .delete()
                    .eq("id", data.id);

                if (error) throw error;

                tabungan = tabungan.filter(
                    item => item.id !== data.id
                );

                tampilkanTabungan();
                hitungKeuangan();

                alert("Target tabungan berhasil dihapus!");

            } catch (error) {

                console.error("Gagal menghapus tabungan:", error);

                alert("Gagal menghapus tabungan: " + error.message);

            }

        });

        item.append(input, tombolTambah, tombolHapus);
        daftar.appendChild(item);

    });

    hitungKeuangan();

}

// ==========================================
// 11. LAPORAN BULANAN
// ==========================================

const bulanLaporan = document.getElementById("bulanLaporan");

bulanLaporan.value = bulanSekarang();

bulanLaporan.addEventListener("change", tampilkanLaporan);

function ambilDataBulanan() {
    const bulan = bulanLaporan.value || bulanSekarang();

    return transaksi.filter(data =>
        data.tanggal.startsWith(bulan)
    );
}

function tampilkanLaporan() {
    const dataBulan = ambilDataBulanan();

    let pemasukan = 0;
    let pengeluaran = 0;

    dataBulan.forEach(data => {
        if (data.jenis === "pemasukan") {
            pemasukan += data.jumlah;
        } else {
            pengeluaran += data.jumlah;
        }
    });

    document.getElementById("laporanPemasukan").textContent =
        formatRupiah(pemasukan);

    document.getElementById("laporanPengeluaran").textContent =
        formatRupiah(pengeluaran);

    document.getElementById("jumlahTransaksi").textContent =
        dataBulan.length;

    const daftar = document.getElementById("laporanList");
    daftar.innerHTML = "";

    if (dataBulan.length === 0) {
        daftar.textContent = "Belum ada transaksi pada bulan ini.";
    } else {
        daftar.appendChild(buatTabelTransaksi(dataBulan, false));
    }

    buatGrafikLaporan(pemasukan, pengeluaran);
}

// ==========================================
// 12. GRAFIK KEUANGAN
// ==========================================

function buatGrafikKeuangan() {
    if (typeof Chart === "undefined") return;

    const canvas = document.getElementById("grafikKeuangan");

    if (chartKeuangan) chartKeuangan.destroy();

    const kelompok = {};

    transaksi.forEach(data => {
        const bulan = data.tanggal.slice(0, 7);

        if (!kelompok[bulan]) {
            kelompok[bulan] = {
                pemasukan: 0,
                pengeluaran: 0
            };
        }

        kelompok[bulan][data.jenis] += data.jumlah;
    });

    const bulan = Object.keys(kelompok).sort();

    chartKeuangan = new Chart(canvas, {
        type: "bar",

        data: {
            labels: bulan,

            datasets: [
                {
                    label: "Pemasukan",
                    data: bulan.map(b => kelompok[b].pemasukan),
                    backgroundColor: "#27d69b",
                    borderRadius: 6
                },
                {
                    label: "Pengeluaran",
                    data: bulan.map(b => kelompok[b].pengeluaran),
                    backgroundColor: "#ff647c",
                    borderRadius: 6
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true,

            plugins: {
                legend: {
                    labels: {
                        color: "#cbd6e9"
                    }
                }
            },

            scales: {
                x: {
                    ticks: { color: "#91a0b8" },
                    grid: { color: "#23334d" }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: "#91a0b8" },
                    grid: { color: "#23334d" }
                }
            }
        }
    });
}

// ==========================================
// 13. DIAGRAM KATEGORI
// ==========================================

function buatDiagramKategori() {
    if (typeof Chart === "undefined") return;

    const kelompok = {};

    transaksi
        .filter(data => data.jenis === "pengeluaran")
        .forEach(data => {
            const kategori = data.kategori || "Lainnya";

            kelompok[kategori] =
                (kelompok[kategori] || 0) + data.jumlah;
        });

    if (chartKategori) chartKategori.destroy();

    chartKategori = new Chart(
        document.getElementById("diagramKategori"),
        {
            type: "doughnut",

            data: {
                labels: Object.keys(kelompok),

                datasets: [{
                    data: Object.values(kelompok),
                    backgroundColor: [
                        "#4385ff",
                        "#27d69b",
                        "#ff647c",
                        "#f5b942",
                        "#9b75ff",
                        "#32b8d5",
                        "#ed82c6",
                        "#91a0b8"
                    ],
                    borderWidth: 2,
                    borderColor: "#111e33"
                }]
            },

            options: {
                responsive: true,

                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            color: "#cbd6e9"
                        }
                    }
                }
            }
        }
    );
}

// ==========================================
// 14. GRAFIK LAPORAN
// ==========================================

function buatGrafikLaporan(pemasukan, pengeluaran) {
    if (typeof Chart === "undefined") return;

    if (chartLaporan) chartLaporan.destroy();

    chartLaporan = new Chart(
        document.getElementById("grafikLaporan"),
        {
            type: "bar",

            data: {
                labels: ["Pemasukan", "Pengeluaran"],

                datasets: [{
                    label: "Jumlah Uang",
                    data: [pemasukan, pengeluaran],
                    backgroundColor: ["#27d69b", "#ff647c"],
                    borderRadius: 8
                }]
            },

            options: {
                responsive: true,

                plugins: {
                    legend: {
                        display: false
                    }
                },

                scales: {
                    x: {
                        ticks: { color: "#cbd6e9" }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { color: "#91a0b8" }
                    }
                }
            }
        }
    );
}

// ==========================================
// 15. DASHBOARD
// ==========================================

function tampilkanDashboard() {
    hitungKeuangan();

    const tanggal = new Date();

    document.getElementById("tanggalHariIni").textContent =
        tanggal.toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    const daftar = document.getElementById("transaksiTerbaru");
    daftar.innerHTML = "";

    const terbaru = [...transaksi]
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
        .slice(0, 5);

    if (terbaru.length === 0) {
        daftar.textContent = "Belum ada transaksi.";
    } else {
        daftar.appendChild(buatTabelTransaksi(terbaru, false));
    }

    buatGrafikKeuangan();
    buatDiagramKategori();
}

// ==========================================
// 16. EKSPOR LAPORAN CSV
// ==========================================

document.getElementById("eksporLaporan")
.addEventListener("click", function() {
    const data = ambilDataBulanan();

    if (data.length === 0) {
        alert("Tidak ada data untuk diekspor!");
        return;
    }

    const baris = [
        ["Tanggal", "Nama Transaksi", "Kategori", "Jenis", "Nominal"]
    ];

    data.forEach(item => {
        baris.push([
            item.tanggal,
            item.nama,
            item.kategori || "Lainnya",
            item.jenis,
            item.jumlah
        ]);
    });

    const csv = "\uFEFF" + baris
        .map(barisData =>
            barisData.map(nilai =>
                '"' + String(nilai).replace(/"/g, '""') + '"'
            ).join(",")
        )
        .join("\n");

    const file = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = "laporan-keuangan-" + bulanLaporan.value + ".csv";

    link.click();

    URL.revokeObjectURL(url);
});

// ==========================================
// 17. HAPUS SELURUH DATA
// ==========================================

document.getElementById("hapusData")
.addEventListener("click", function() {
    const yakin = confirm(
        "Yakin ingin menghapus semua transaksi dan tabungan?"
    );

    if (!yakin) return;

    transaksi = [];
    tabungan = [];

    simpanTransaksi();
    simpanTabungan();

    perbaruiSemua();

    alert("Seluruh data berhasil dihapus!");
});

// ==========================================
// 18. PERBARUI SEMUA BAGIAN
// ==========================================

function perbaruiSemua() {
    hitungKeuangan();
    tampilkanTransaksi();
    tampilkanTabungan();
    tampilkanLaporan();
    tampilkanDashboard();
}

// ==========================================
// 19. JALANKAN SAAT WEBSITE DIBUKA
// ==========================================

document.getElementById("tanggalTransaksi").value =
    tanggalSekarang();

perbaruiSemua();

console.log("Smart Finance 2.0 berhasil dijalankan!");
// FORMAT RUPIAH OTOMATIS
const inputJumlah = document.getElementById("jumlah");

inputJumlah.addEventListener("input", function () {
    let angka = this.value.replace(/\D/g, "");

    this.value = angka.replace(
        /\B(?=(\d{3})+(?!\d))/g,
        "."
    );
});

/* =========================================
   SMART FINANCE 2.0
   LOGIN & CREATE ACCOUNT - SUPABASE
========================================= */

// ELEMENT HALAMAN AKUN
const authContainer = document.getElementById("authContainer");
const appLayout = document.getElementById("appLayout");

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");

const authMessage = document.getElementById("authMessage");

// INPUT LOGIN
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");

// INPUT REGISTER
const registerEmail = document.getElementById("registerEmail");
const registerPassword = document.getElementById("registerPassword");

// TOMBOL DAN LINK
const btnLogin = document.getElementById("btnLogin");
const btnRegister = document.getElementById("btnRegister");

const showRegister = document.getElementById("showRegister");
const showLogin = document.getElementById("showLogin");


// =========================================
// 1. PINDAH LOGIN DAN REGISTER
// =========================================

showRegister.addEventListener("click", function(e) {
    e.preventDefault();

    loginForm.style.display = "none";
    registerForm.style.display = "block";

    authMessage.textContent = "";
});

showLogin.addEventListener("click", function(e) {
    e.preventDefault();

    registerForm.style.display = "none";
    loginForm.style.display = "block";

    authMessage.textContent = "";
});


// =========================================
// 2. CREATE ACCOUNT
// =========================================

btnRegister.addEventListener("click", async function() {

    const email = registerEmail.value.trim();
    const password = registerPassword.value;

    if (!email || !password) {
        authMessage.textContent = "Email dan password wajib diisi.";
        return;
    }

    if (password.length < 8) {
        authMessage.textContent = "Password minimal 8 karakter.";
        return;
    }

    btnRegister.disabled = true;
    authMessage.textContent = "Sedang membuat akun...";

    try {

        const { data, error } = await supabaseClient.auth.signUp({
            email: email,
            password: password
        });

        if (error) throw error;

        if (data.session) {
            authMessage.textContent = "Akun berhasil dibuat!";
            tampilkanDashboard();
        } else {
            authMessage.textContent =
                "Akun berhasil didaftarkan. Silakan cek email untuk konfirmasi, lalu login.";
        }

    } catch (error) {

        authMessage.textContent = error.message;

    } finally {

        btnRegister.disabled = false;

    }

});


// =========================================
// 3. LOGIN
// =========================================

btnLogin.addEventListener("click", async function() {

    const email = loginEmail.value.trim();
    const password = loginPassword.value;

    if (!email || !password) {
        authMessage.textContent = "Email dan password wajib diisi.";
        return;
    }

    btnLogin.disabled = true;
    authMessage.textContent = "Sedang login...";

    try {

        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
            });

        if (error) throw error;

        authMessage.textContent = "Login berhasil!";
    } catch (error) {

        authMessage.textContent = error.message;

    } finally {

        btnLogin.disabled = false;

    }

});


// =========================================
// 4. TAMPILKAN DASHBOARD
// =========================================

async function bukaDashboardSetelahLogin() {

    authContainer.style.display = "none";
    appLayout.style.display = "";

    try {

        await muatDataSupabase();

        console.log("Data Supabase berhasil dimuat.");

    } catch (error) {

        console.error("Gagal memuat data:", error);

        alert("Gagal mengambil data keuangan: " + error.message);

    }

}

// =========================================
// 5. PERIKSA STATUS LOGIN
// =========================================

async function periksaLogin() {

    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error) {
        authMessage.textContent = error.message;
        return;
    }

    if (data.session) {
        bukaDashboardSetelahLogin();
    } else {
        authContainer.style.display = "flex";
        appLayout.style.display = "none";
    }

}



// =========================================
// 6. PANTAU PERUBAHAN STATUS AKUN
// =========================================

supabaseClient.auth.onAuthStateChange((event, session) => {

    if (session) {
        authContainer.style.display = "none";
        appLayout.style.display = "";

        // Ambil data setelah proses autentikasi selesai
        setTimeout(async () => {
            try {
                await muatDataSupabase();
                console.log("Data berhasil dimuat dari Supabase.");
            } catch (error) {
                console.error("Gagal memuat data:", error);
                alert("Gagal mengambil data: " + error.message);
            }
        }, 0);

    } else {
        authContainer.style.display = "flex";
        appLayout.style.display = "none";
    }

});
