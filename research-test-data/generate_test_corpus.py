from pathlib import Path
import json
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, HRFlowable


ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT

FONT_PATHS = [
    (Path('C:/Windows/Fonts/arial.ttf'), Path('C:/Windows/Fonts/arialbd.ttf')),
    (Path(__import__('reportlab').__file__).parent / 'fonts/Vera.ttf', Path(__import__('reportlab').__file__).parent / 'fonts/VeraBd.ttf'),
]
for regular_path, bold_path in FONT_PATHS:
    if regular_path.exists() and bold_path.exists():
        pdfmetrics.registerFont(TTFont('CorpusRegular', str(regular_path)))
        pdfmetrics.registerFont(TTFont('CorpusBold', str(bold_path)))
        break
else:
    raise RuntimeError('A Unicode TrueType font is required to generate Indonesian PDFs.')


sources = [
    {
        'file': '01-kemiskinan-ketahanan-ekonomi.pdf',
        'title': 'Kemiskinan dan Ketahanan Ekonomi di Indonesia',
        'publisher': 'World Bank', 'publication_year': '2023', 'data_year': 'Analisis yang dipublikasikan pada 2023',
        'industry': 'Sosial ekonomi', 'methodology': 'Assessment kemiskinan dan ketahanan ekonomi',
        'tags': ['kemiskinan', 'ketahanan ekonomi', 'pekerjaan', 'perlindungan sosial'],
        'source_title': 'Indonesia Poverty Assessment: Pathways Towards Economic Security',
        'url': 'https://www.worldbank.org/en/country/indonesia/publication/indonesia-poverty-assessment',
        'sections': [
            ('Ringkasan', 'World Bank menilai bahwa penurunan kemiskinan di Indonesia telah maju jauh, tetapi ukuran kemiskinan ekstrem saja belum menggambarkan seluruh kerentanan rumah tangga. Laporan menyebut lebih dari sepertiga penduduk masih berada dalam kondisi tidak aman secara ekonomi dan dapat jatuh miskin ketika terkena guncangan.'),
            ('Temuan yang dilaporkan', 'Pertanian dan jasa bernilai tambah rendah merupakan pendorong penting penurunan kemiskinan, tetapi pekerjaan di sektor tersebut sering kali belum cukup produktif untuk memberi ketahanan ekonomi. Laporan juga menyoroti terbatasnya pekerjaan berkeahlian tinggi, rendahnya migrasi ke kota yang membatasi keuntungan produktivitas, dan hambatan partisipasi kerja perempuan termasuk tanggung jawab pengasuhan.'),
            ('Modal manusia dan arah kebijakan', 'Hasil modal manusia membaik, namun laporan menilai Indonesia masih tertinggal dari negara pembanding, terutama di sejumlah provinsi Indonesia Timur. Rekomendasi utamanya adalah memperluas penciptaan pekerjaan produktif, memperkuat perlindungan sosial, mengarahkan belanja fiskal pada investasi pro-rakyat miskin, dan memperbaiki informasi untuk pengambilan keputusan.'),
            ('Cara membaca', 'Ini adalah assessment kebijakan dan kondisi ekonomi, bukan eksperimen yang membuktikan bahwa satu program tertentu menyebabkan perubahan kemiskinan. Istilah "tidak aman secara ekonomi" harus dipertahankan sesuai definisi laporan dan tidak boleh disamakan dengan jumlah penduduk yang sedang miskin.'),
        ],
    },
    {
        'file': '02-iklim-pembangunan.pdf',
        'title': 'Iklim dan Jalur Pembangunan Indonesia',
        'publisher': 'World Bank', 'publication_year': '2023', 'data_year': 'Diagnosis dan skenario yang dipublikasikan pada 2023',
        'industry': 'Iklim dan lingkungan', 'methodology': 'Diagnosis negara dan pemodelan skenario kebijakan',
        'tags': ['perubahan iklim', 'pembangunan', 'energi', 'transportasi', 'adaptasi'],
        'source_title': 'Indonesia Country Climate and Development Report',
        'url': 'https://www.worldbank.org/en/country/indonesia/publication/indonesia-country-climate-and-development-report',
        'sections': [
            ('Ringkasan', 'Country Climate and Development Report (CCDR) mengkaji hubungan antara pertumbuhan, penurunan kemiskinan, emisi, dan risiko iklim di Indonesia. Laporan membangun baseline dan membandingkan strategi lahan, energi, serta kebijakan fiskal untuk menilai pilihan menuju ekonomi rendah karbon dan lebih tahan iklim.'),
            ('Pilihan mitigasi dan manfaat bersama', 'Laporan membahas efisiensi energi, pengurangan emisi dari transportasi, transportasi umum, kendaraan listrik, dan penurunan intensitas karbon listrik. Manfaat pembangunan yang dibahas mencakup pengurangan kemacetan dan polusi, dengan catatan bahwa manfaat kendaraan listrik bergantung pada dekarbonisasi pasokan listrik.'),
            ('Reformasi lintas sektor', 'Rekomendasi lintas ekonomi meliputi kebijakan fiskal seperti penetapan harga karbon dan reformasi subsidi energi; alat pengelolaan risiko iklim pada sektor keuangan; perbaikan kerangka investasi dan kemitraan publik-swasta; serta reformasi perdagangan. Untuk adaptasi, laporan menekankan sistem peringatan dini, pemetaan risiko banjir berbasis hidrologi dan iklim, tata ruang, serta perlindungan sosial.'),
            ('Cara membaca', 'CCDR adalah analisis kebijakan dengan skenario dan asumsi, bukan ramalan pasti atau pengukuran dampak kausal dari kebijakan yang belum dilaksanakan. Ketika merangkum, pisahkan kondisi yang diamati dari hasil yang dimodelkan dan jangan menyebut usulan kebijakan sebagai hasil yang sudah tercapai.'),
        ],
    },
    {
        'file': '03-pisa-indonesia-2022.pdf',
        'title': 'Hasil PISA 2022 untuk Indonesia',
        'publisher': 'OECD', 'publication_year': '2023', 'data_year': 'Asesmen PISA 2022',
        'industry': 'Pendidikan', 'methodology': 'Asesmen internasional siswa berusia 15 tahun',
        'tags': ['pendidikan', 'PISA', 'literasi', 'matematika', 'sains'],
        'source_title': 'PISA 2022 Results - Country Note: Indonesia',
        'url': 'https://www.oecd.org/en/publications/pisa-2022-results-volume-i-and-ii-country-notes_ed6fbcc5-en/indonesia_c2e1ae0e-en.html',
        'sections': [
            ('Ringkasan', 'PISA mengukur kemampuan siswa berusia 15 tahun dalam matematika, membaca, dan sains. Dalam siklus 2022, nilai rata-rata Indonesia adalah 366 untuk matematika, 359 untuk membaca, dan 383 untuk sains. Ketiga nilai ini berada di bawah rata-rata OECD pada siklus tersebut.'),
            ('Kemahiran dasar', 'Sebanyak 18% siswa Indonesia mencapai setidaknya Level 2 matematika, dibanding rata-rata OECD 69%. Untuk membaca, angkanya 25% dibanding 74%; untuk sains 34% dibanding 76%. Level 2 adalah ambang kemahiran dasar yang didefinisikan OECD untuk masing-masing mata pelajaran.'),
            ('Perubahan dan mutu data', 'OECD melaporkan bahwa hasil Indonesia pada 2022 turun dibanding 2018 di ketiga mata pelajaran. OECD menyatakan seluruh data Indonesia memenuhi standar kualitas PISA dan layak dilaporkan. Perbandingan skor tetap perlu membaca interval ketidakpastian dan rancangan sampel pada laporan utama.'),
            ('Cara membaca', 'PISA mengukur siswa berusia 15 tahun yang mengikuti asesmen; hasilnya bukan tes bagi seluruh anak Indonesia dan tidak langsung menjelaskan penyebab capaian. Persentase Level 2 adalah proporsi peserta, bukan nilai rata-rata. Jangan mencampur hasil PISA 2022 dengan PISA 2018 tanpa menyebut tahun dan indikator.'),
        ],
    },
    {
        'file': '04-sistem-pendidikan-indonesia.pdf',
        'title': 'Perkembangan dan Tantangan Sistem Pendidikan Indonesia',
        'publisher': 'World Bank', 'publication_year': '2020', 'data_year': 'Berbagai seri data hingga laporan 2020',
        'industry': 'Pendidikan', 'methodology': 'Laporan diagnostik sistem pendidikan dan tinjauan bukti',
        'tags': ['pendidikan', 'pembelajaran', 'guru', 'kesetaraan', 'kebijakan'],
        'source_title': 'The Promise of Education in Indonesia',
        'url': 'https://www.worldbank.org/en/country/indonesia/publication/the-promise-of-education-in-indonesia',
        'sections': [
            ('Ringkasan', 'Laporan pendidikan World Bank tahun 2020 menggambarkan kemajuan akses sekolah sekaligus kesenjangan hasil belajar. Laporan menyatakan bahwa sejak 2002, belanja pendidikan meningkat sekitar 200% secara riil dan jumlah pendaftaran di tingkat dasar dan menengah bertambah lebih dari 10 juta siswa, atau sekitar 31%.'),
            ('Akses belum sama dengan belajar', 'Laporan mencatat kemajuan besar dalam kesetaraan gender pada pendaftaran, tetapi capaian belajar masih menjadi tantangan. Berdasarkan PISA 2018, laporan menyebut 70% anak belum menunjukkan literasi dasar. Anak dari keluarga miskin, daerah terpencil, atau penyandang disabilitas lebih berisiko tertinggal dari teman sekelasnya.'),
            ('Arah perbaikan', 'Rekomendasi mencakup penguatan pendidikan anak usia dini, penggunaan asesmen untuk mengarahkan bantuan belajar, seleksi dan dukungan profesional bagi guru, peningkatan akuntabilitas pemerintah daerah, serta sistem pendidikan yang tangguh terhadap gangguan.'),
            ('Cara membaca', 'Ini adalah laporan yang diterbitkan pada 2020 dan banyak angka acuannya berasal dari periode sebelum publikasi. Angka PISA 2018 dan tren belanja yang diringkas di sini tidak boleh disebut sebagai kondisi terbaru. Bandingkan dengan PISA 2022 atau data pendidikan yang lebih baru hanya jika indikator dan kelompoknya sepadan.'),
        ],
    },
    {
        'file': '05-stunting-ski-2023.pdf',
        'title': 'Stunting Balita Indonesia dan Determinannya',
        'publisher': 'Kemenkes BKPK', 'publication_year': '2024', 'data_year': 'SKI 2023; tren seri survei 2013-2023',
        'industry': 'Kesehatan dan gizi', 'methodology': 'Survei Kesehatan Indonesia 2023 dan ringkasan indikator',
        'tags': ['stunting', 'gizi', 'balita', 'SKI', 'kesehatan ibu'],
        'source_title': 'Stunting di Indonesia dan Determinannya - Fact Sheet SKI 2023',
        'url': 'https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5535/1/06%20factsheet%20Gizi%20SKI_bahasa.pdf',
        'sections': [
            ('Ringkasan', 'Factsheet Kementerian Kesehatan melaporkan prevalensi stunting balita nasional 21,5% pada SKI 2023. Seri yang dicantumkan turun dari 37,6% pada Riskesdas 2013 menjadi 30,8% pada 2018, 27,7% pada SSGI 2019, 24,4% pada 2021, 21,6% pada 2022, dan 21,5% pada 2023.'),
            ('Perbedaan wilayah dan usia', 'Pada SKI 2023, prevalensi nasional tertinggi yang disebut factsheet adalah Papua Tengah 39,4%, Nusa Tenggara Timur 37,9%, dan Papua Pegunungan 37,3%. Prevalensi pada usia 24-35 bulan tercatat 25,8%. Angka provinsi dan kelompok usia membantu menunjukkan variasi, tetapi tidak menjelaskan penyebab perbedaan.'),
            ('Faktor terkait', 'Factsheet mengelompokkan faktor pada masa prenatal, kelahiran, dan setelah kelahiran. Indikator yang disajikan mencakup risiko kekurangan energi kronis pada ibu hamil, kunjungan antenatal, konsumsi tablet tambah darah, inisiasi menyusu dini, ASI eksklusif, keragaman makan, serta pemantauan pertumbuhan. Laporan menekankan bahwa faktor-faktor ini saling terkait.'),
            ('Pembaruan dan cara membaca', 'Factsheet tersebut menyebut target RPJMN 2020-2024 sebesar 14% untuk 2024. Kemenkes kemudian melaporkan angka 19,8% dari SSGI 2024. Sebut tahun dan surveinya setiap kali memakai angka; jangan menyebut angka SKI 2023 sebagai angka terbaru. Data survei menunjukkan prevalensi dan asosiasi, bukan bukti bahwa satu faktor tunggal menyebabkan stunting.'),
        ],
        'additional_sources': [('Kemenkes BKPK, pengumuman hasil SSGI 2024 (2025)', 'https://www.badankebijakan.kemkes.go.id/ssgi-2024-prevalensi-stunting-nasional-turun-menjadi-198/')],
    },
    {
        'file': '06-jkn-akses-kesehatan.pdf',
        'title': 'Jaminan Kesehatan dan Akses Pelayanan di Indonesia',
        'publisher': 'Kemenkes BKPK', 'publication_year': '2024', 'data_year': 'Survei Kesehatan Indonesia 2023',
        'industry': 'Kesehatan', 'methodology': 'SKI 2023; indikator kepemilikan jaminan dan penggunaan layanan',
        'tags': ['JKN', 'jaminan kesehatan', 'akses layanan', 'disabilitas', 'SKI'],
        'source_title': 'Hasil SKI 2023 - Jaminan Kesehatan dan Akses Pelayanan Kesehatan',
        'url': 'https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5526/1/factsheet%20akses%20JKN_bahasa.pdf',
        'sections': [
            ('Ringkasan', 'Factsheet SKI 2023 menyatakan 27,8% penduduk belum memiliki jaminan kesehatan yang masih berlaku. Proporsi tanpa jaminan berbeda menurut umur: 47,3% pada anak di bawah 1 tahun, 40,3% pada usia 1-4 tahun, dan 31,4% pada usia 5-14 tahun.'),
            ('Penggunaan fasilitas', 'Dalam satu tahun sebelum survei, 44,1% rumah tangga yang memiliki jaminan kesehatan yang ditanggung negara (PBI atau Jamkesda) dan 35,9% rumah tangga tanpa jaminan kesehatan menyatakan tidak mengakses layanan kesehatan. Di antara rumah tangga dengan jaminan yang ditanggung negara, 59,6% menggunakan Puskesmas. Factsheet juga melaporkan 50,7% penduduk usia 18-59 tahun dengan keterbatasan atau disabilitas tidak memanfaatkan fasilitas pelayanan kesehatan.'),
            ('Makna kebijakan', 'Kementerian menyarankan peningkatan cakupan kepesertaan, ketepatan sasaran jaminan, dan akses layanan. Data tersebut dapat membantu mengidentifikasi kelompok yang perlu dikaji lebih lanjut; data ini sendiri tidak menjelaskan alasan setiap rumah tangga tidak memakai layanan.'),
            ('Cara membaca', 'Penyebut tiap indikator berbeda: beberapa angka adalah persentase penduduk menurut usia, beberapa adalah persentase rumah tangga, dan indikator disabilitas memakai kelompok usia 18-59 tahun. Jangan membandingkan angka-angka itu seolah memiliki populasi atau denominator yang sama. Semua hasil ini merujuk pada SKI 2023.'),
        ],
    },
    {
        'file': '07-kesehatan-jiwa-anak-muda.pdf',
        'title': 'Depresi pada Anak Muda di Indonesia',
        'publisher': 'Kemenkes BKPK', 'publication_year': '2024', 'data_year': 'SKI 2023; perbandingan historis dengan Riskesdas 2018',
        'industry': 'Kesehatan jiwa', 'methodology': 'SKI 2023; MINI untuk gejala dalam dua minggu terakhir',
        'tags': ['depresi', 'remaja', 'kesehatan jiwa', 'SKI', 'MINI'],
        'source_title': 'Depresi pada Anak Muda di Indonesia - Fact Sheet SKI 2023',
        'url': 'https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5532/1/03%20factsheet%20Keswa_bahasa.pdf',
        'sections': [
            ('Ringkasan', 'Factsheet SKI 2023 melaporkan prevalensi depresi nasional 1,4%; kelompok usia 15-24 tahun memiliki prevalensi tertinggi sebesar 2%. Untuk kelompok usia tersebut, angka yang dilaporkan adalah 2,8% pada perempuan dan 1,1% pada laki-laki.'),
            ('Instrumen dan pembanding', 'Penilaian SKI memakai Mini International Neuropsychiatric Interview (MINI) untuk kondisi dalam dua minggu terakhir. Factsheet menyebut Riskesdas 2018 melaporkan 6,2% pada usia 15-24 tahun dan menyatakan instrumen serta metode penilaiannya sama. Perbedaan angka antarsurvei adalah temuan yang perlu ditelaah lebih jauh, bukan bukti penyebab perubahan.'),
            ('Kelompok yang dicatat', 'Factsheet menampilkan variasi menurut pendidikan, pekerjaan, status ekonomi, dan tempat tinggal. Contohnya, persentase yang tercatat pada penduduk muda perkotaan adalah 2,50% dan perdesaan 1,23%. Angka kelompok adalah hasil pengelompokan survei, bukan penilaian risiko individual.'),
            ('Batas interpretasi', 'Hasil survei dan instrumen skrining tidak sama dengan diagnosis klinis untuk setiap orang. Periode rujukan, populasi, dan metode harus ikut disebut. Dokumen ini bukan panduan diagnosis atau pengganti layanan kesehatan jiwa.'),
        ],
    },
    {
        'file': '08-studi-inventori-tbc-2023-2024.pdf',
        'title': 'Studi Inventori TBC Indonesia 2023-2024',
        'publisher': 'WHO Indonesia', 'publication_year': '2025', 'data_year': 'Studi nasional 2023-2024',
        'industry': 'Kesehatan masyarakat', 'methodology': 'Studi inventori nasional untuk mengukur under-reporting kasus TBC',
        'tags': ['TBC', 'tuberkulosis', 'surveilans', 'pelaporan kasus', 'WHO'],
        'source_title': 'Laporan Hasil Studi Inventori TB Indonesia 2023-2024',
        'url': 'https://www.who.int/indonesia/id/publications/m/item/laporan-hasil-studi-inventori-tb-indonesia-2023-2024',
        'sections': [
            ('Tujuan', 'Studi inventori TBC nasional 2023-2024 yang didukung Global Fund menilai under-reporting kasus pada sistem surveilans Indonesia. Tujuan yang dijelaskan WHO adalah memberi dasar bagi estimasi insiden TBC dan mengevaluasi mekanisme pelaporan.'),
            ('Hasil utama', 'Ringkasan WHO melaporkan under-reporting sebesar 15,6%. WHO menyatakan angka ini 2,6 kali lebih rendah dibandingkan studi 2017. WHO mengaitkan hasil tersebut dengan kemajuan deteksi kasus dan kolaborasi dengan sektor swasta.'),
            ('Arti istilah', 'Under-reporting adalah bagian kasus yang tidak masuk ke sistem pelaporan sesuai definisi studi. Angka 15,6% bukan jumlah kasus TBC, bukan prevalensi penyakit, dan bukan angka insiden. Studi inventori digunakan untuk menilai seberapa lengkap sistem notifikasi menangkap kasus.'),
            ('Batas interpretasi', 'Halaman ringkasan publik tidak memaparkan semua detail desain sampel, bobot, dan definisi operasional. Untuk menghitung jumlah kasus atau membandingkan kelompok, periksa laporan lengkap WHO yang ditautkan. Jangan menghitung insiden hanya dari persentase under-reporting pada ringkasan ini.'),
        ],
    },
    {
        'file': '09-kesejahteraan-anak-indonesia.pdf',
        'title': 'Kesejahteraan Anak Indonesia: Kemajuan dan Kesenjangan',
        'publisher': 'UNICEF Indonesia', 'publication_year': '2025', 'data_year': 'Kompilasi indikator; beberapa data 2021-2024',
        'industry': 'Kesejahteraan anak', 'methodology': 'Snapshot kebijakan dari berbagai sumber data nasional dan laporan',
        'tags': ['anak', 'kesejahteraan', 'kemiskinan anak', 'pendidikan', 'kesehatan'],
        'source_title': 'Gambaran Singkat Anak-anak di Indonesia: Kemajuan, Tantangan, dan Kesenjangan (diperbarui Oktober 2025)',
        'url': 'https://www.unicef.org/indonesia/id/media/25621/file/gambaran-singkat-anak-indonesia-oktober-2025.pdf',
        'sections': [
            ('Ringkasan', 'Snapshot UNICEF yang diperbarui Oktober 2025 merangkum indikator kesejahteraan anak dari sejumlah sumber. Dokumen memperkirakan 37,38% anak, sekitar 29,9 juta, mengalami kesulitan ekonomi dan sosial pada sedikitnya dua dari tujuh bidang: pangan dan gizi, kesehatan, pendidikan, perlindungan, fasilitas dasar, perumahan, dan informasi.'),
            ('Kesenjangan kesejahteraan', 'Snapshot tersebut melaporkan bahwa 60% anak dalam kuintil kekayaan terbawah mengalami kesulitan multidimensi yang diringkas, dibanding 16% pada kuintil teratas. Angka ini menyoroti kesenjangan menurut kondisi ekonomi, tetapi tidak mengidentifikasi satu penyebab tunggal.'),
            ('Pendidikan dan layanan anak', 'Untuk 2024, dokumen melaporkan 64% anak usia 3-6 tahun belum mendapat layanan pendidikan dan pengembangan anak usia dini; 97,9% anak menyelesaikan pendidikan dasar; dan 28,19% siswa sekolah dasar belum mencapai kompetensi minimum literasi. Untuk remaja usia 10-17 tahun, dokumen menyebut sekitar satu dari tiga memiliki masalah kesehatan mental dan 2,6% mengakses layanan konseling.'),
            ('Cara membaca', 'Ini merupakan ringkasan lintas sumber, bukan satu survei tunggal. Indikator memakai tahun referensi, definisi, dan metode yang berbeda; beberapa angka adalah estimasi. Gunakan tahun dan populasi masing-masing indikator, dan buka catatan sumber dalam dokumen UNICEF sebelum membuat perbandingan langsung.'),
        ],
    },
    {
        'file': '10-ekonomi-pangan-indonesia-2026.pdf',
        'title': 'Ekonomi Indonesia dan Sistem Pangan 2026',
        'publisher': 'World Bank', 'publication_year': '2026', 'data_year': 'Perkembangan ekonomi hingga triwulan III 2026; analisis sektor agrifood',
        'industry': 'Ekonomi dan pangan', 'methodology': 'Indonesia Economic Prospects; data resmi dan analisis staf World Bank',
        'tags': ['ekonomi', 'pangan', 'agrifood', 'lapangan kerja', 'produktivitas'],
        'source_title': 'Indonesia Economic Prospects, December 2026: Growing Better',
        'url': 'https://documents1.worldbank.org/curated/en/099120726162538641/pdf/P518903-1d03942a-19e5-43ac-a8e8-764bb0afeb09.pdf',
        'sections': [
            ('Ringkasan ekonomi', 'World Bank melaporkan PDB Indonesia tumbuh 5,5% year-on-year pada triwulan III 2026, dibanding pertumbuhan 5,1% untuk tahun 2025. Pertumbuhan pada 2026 didukung antara lain konsumsi rumah tangga, investasi, dan belanja pemerintah; komposisinya bergeser ke dukungan negara yang lebih besar.'),
            ('Peran sistem pangan', 'Laporan mendefinisikan sistem agrifood sebagai rangkaian dari input dan produksi pertanian hingga pengolahan, perdagangan, transportasi, dan layanan makanan. Dengan cakupan luas ini, World Bank memperkirakan sistem tersebut menyerap sekitar 40% tenaga kerja dan menghasilkan sekitar 30% PDB. Kegiatan di luar lahan pertanian menyumbang 17,5% PDB, sementara kegiatan di lahan pertanian menyumbang 12,5%.'),
            ('Pekerjaan dan produktivitas', 'Perkiraan laporan membedakan sekitar 39 juta pekerja di kegiatan pertanian dan 25 juta di kegiatan agrifood luar pertanian. Analisis menyoroti peluang menaikkan produktivitas dan pendapatan petani sambil mengembangkan pekerjaan bernilai tambah dalam pengolahan, logistik, perdagangan, dan jasa.'),
            ('Cara membaca', 'Angka 40% dan 30% menggunakan definisi sistem pangan yang jauh lebih luas daripada pertanian primer. Angka PDB adalah pembacaan triwulanan year-on-year; proyeksi dan skenario dibedakan dari realisasi. Sumber laporan menyebut data BPS dan analisis staf World Bank; lihat catatan teknis serta referensi laporan untuk definisi rinci.'),
        ],
    },
]


styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='CorpusTitle', fontName='CorpusBold', fontSize=19, leading=23, textColor=colors.HexColor('#18383B'), spaceAfter=8))
styles.add(ParagraphStyle(name='CorpusMeta', fontName='CorpusRegular', fontSize=8.5, leading=12, textColor=colors.HexColor('#52666A'), spaceAfter=2))
styles.add(ParagraphStyle(name='CorpusKicker', fontName='CorpusBold', fontSize=8, leading=10, textColor=colors.HexColor('#587B39'), spaceAfter=7))
styles.add(ParagraphStyle(name='CorpusHeading', fontName='CorpusBold', fontSize=11, leading=14, textColor=colors.HexColor('#18383B'), spaceBefore=9, spaceAfter=4, keepWithNext=True))
styles.add(ParagraphStyle(name='CorpusBody', fontName='CorpusRegular', fontSize=9.1, leading=13.4, textColor=colors.HexColor('#26383C'), alignment=TA_LEFT, spaceAfter=6))
styles.add(ParagraphStyle(name='CorpusSource', fontName='CorpusRegular', fontSize=8, leading=11, textColor=colors.HexColor('#316B67'), splitLongWords=True, spaceAfter=3))
styles.add(ParagraphStyle(name='CorpusNote', fontName='CorpusRegular', fontSize=8.2, leading=11, textColor=colors.HexColor('#657478'), spaceAfter=5))


def draw_page(canvas, doc):
    canvas.saveState()
    width, height = A4
    canvas.setFillColor(colors.HexColor('#18383B'))
    canvas.rect(0, height - 8 * mm, width, 8 * mm, fill=1, stroke=0)
    canvas.setStrokeColor(colors.HexColor('#D9E5DE'))
    canvas.line(18 * mm, 17 * mm, width - 18 * mm, 17 * mm)
    canvas.setFont('CorpusRegular', 7.5)
    canvas.setFillColor(colors.HexColor('#708184'))
    canvas.drawString(18 * mm, 11.5 * mm, 'KADENCE | RINGKASAN SUMBER PUBLIK UNTUK UJI COBA')
    canvas.drawRightString(width - 18 * mm, 11.5 * mm, f'Halaman {doc.page}')
    canvas.restoreState()


for number, item in enumerate(sources, start=1):
    destination = OUTPUT / item['file']
    doc = SimpleDocTemplate(
        str(destination), pagesize=A4,
        rightMargin=19 * mm, leftMargin=19 * mm,
        topMargin=17 * mm, bottomMargin=23 * mm,
        title=item['title'], author='Kadence test research corpus',
        subject='Ringkasan berbasis sumber publik; dokumen uji lokal',
    )
    story = [
        Paragraph(f'RINGKASAN SUMBER PUBLIK | DOKUMEN UJI {number:02d} DARI 10', styles['CorpusKicker']),
        Paragraph(escape(item['title']), styles['CorpusTitle']),
        Paragraph(f"Penerbit: {escape(item['publisher'])} | Publikasi: {escape(item['publication_year'])}", styles['CorpusMeta']),
        Paragraph(f"Periode data: {escape(item['data_year'])}", styles['CorpusMeta']),
        Paragraph(f"Tema: {escape(item['industry'])} | Klasifikasi: PUBLIC", styles['CorpusMeta']),
        Spacer(1, 4 * mm),
        HRFlowable(width='100%', thickness=0.7, color=colors.HexColor('#D9E5DE')),
        Spacer(1, 3 * mm),
        Paragraph('Catatan sumber', styles['CorpusHeading']),
        Paragraph('Dokumen ini adalah ringkasan sekunder untuk menguji pencarian dan analisis Kadence. Ini bukan laporan primer lengkap, bukan dataset mikro, dan bukan nasihat profesional. Fakta dan angka diringkas dari sumber yang tercantum di bawah.', styles['CorpusBody']),
    ]
    for heading, body in item['sections']:
        story.extend([Paragraph(escape(heading), styles['CorpusHeading']), Paragraph(escape(body), styles['CorpusBody'])])
    story.append(Paragraph('Sumber primer', styles['CorpusHeading']))
    story.append(Paragraph(escape(item['source_title']), styles['CorpusSource']))
    story.append(Paragraph(f'<link href="{escape(item["url"], {chr(34): "&quot;"})}" color="#316B67">{escape(item["url"])}</link>', styles['CorpusSource']))
    for title, url in item.get('additional_sources', []):
        story.append(Paragraph(escape(title), styles['CorpusSource']))
        story.append(Paragraph(f'<link href="{escape(url, {chr(34): "&quot;"})}" color="#316B67">{escape(url)}</link>', styles['CorpusSource']))
    story.extend([
        Spacer(1, 2 * mm),
        Paragraph('Disiapkan untuk uji lokal pada 17 Desember 2026. Untuk jawaban yang dapat dipercaya, minta sistem menyebut judul sumber, tahun data, populasi, dan halaman bukti.', styles['CorpusNote']),
    ])
    doc.build(story, onFirstPage=draw_page, onLaterPages=draw_page)
    print(f'Created {item["file"]}')

manifest = [
    {
        'file': item['file'],
        'title': item['title'],
        'industry': item['industry'],
        'year': int(item['publication_year']),
        'methodology': item['methodology'],
        'tags': item['tags'] + ['test-research-2026'],
    }
    for item in sources
]
(OUTPUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
