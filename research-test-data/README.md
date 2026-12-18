# Kadence test research corpus

This folder contains ten Indonesian-language, searchable PDF briefs for testing the local Research Library. They are original summaries of factual findings from public reports, surveys, and official data pages. They are **not** copies of the cited reports and are not primary studies. Each brief includes its source link, data period, and interpretation limits. No empirical values were invented for this corpus.

All files are intended for the local workspace only and are marked `PUBLIC` when uploaded because they summarize public sources. The brief creation date is 17 December 2026. Some source publications are older; the year of observation is stated separately from publication year.

| # | PDF | Topic | Publisher / source |
|---:|---|---|---|
| 1 | `01-kemiskinan-ketahanan-ekonomi.pdf` | Poverty and economic security | [World Bank, Indonesia Poverty Assessment (2023)](https://www.worldbank.org/en/country/indonesia/publication/indonesia-poverty-assessment) |
| 2 | `02-iklim-pembangunan.pdf` | Climate and development | [World Bank, Indonesia Country Climate and Development Report (2023)](https://www.worldbank.org/en/country/indonesia/publication/indonesia-country-climate-and-development-report) |
| 3 | `03-pisa-indonesia-2022.pdf` | Student learning outcomes | [OECD, PISA 2022 country note: Indonesia (2023)](https://www.oecd.org/en/publications/pisa-2022-results-volume-i-and-ii-country-notes_ed6fbcc5-en/indonesia_c2e1ae0e-en.html) |
| 4 | `04-sistem-pendidikan-indonesia.pdf` | Education system and learning | [World Bank, The Promise of Education in Indonesia (2020)](https://www.worldbank.org/en/country/indonesia/publication/the-promise-of-education-in-indonesia) |
| 5 | `05-stunting-ski-2023.pdf` | Stunting and its determinants | [Kemenkes BKPK, SKI 2023 factsheet](https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5535/1/06%20factsheet%20Gizi%20SKI_bahasa.pdf) |
| 6 | `06-jkn-akses-kesehatan.pdf` | Health coverage and access | [Kemenkes BKPK, SKI 2023 JKN factsheet](https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5526/1/factsheet%20akses%20JKN_bahasa.pdf) |
| 7 | `07-kesehatan-jiwa-anak-muda.pdf` | Youth mental health | [Kemenkes BKPK, SKI 2023 depression factsheet](https://www.badankebijakan.kemkes.go.id/repositori/id/eprint/5532/1/03%20factsheet%20Keswa_bahasa.pdf) |
| 8 | `08-studi-inventori-tbc-2023-2024.pdf` | TB surveillance under-reporting | [WHO Indonesia, National TB Inventory Study 2023-2024](https://www.who.int/indonesia/id/publications/m/item/laporan-hasil-studi-inventori-tb-indonesia-2023-2024) |
| 9 | `09-kesejahteraan-anak-indonesia.pdf` | Child wellbeing and inequality | [UNICEF Indonesia, child progress and gaps brief (updated October 2025)](https://www.unicef.org/indonesia/id/media/25621/file/gambaran-singkat-anak-indonesia-oktober-2025.pdf) |
| 10 | `10-ekonomi-pangan-indonesia-2026.pdf` | Economy, jobs, and agrifood | [World Bank, Indonesia Economic Prospects, December 2026](https://documents1.worldbank.org/curated/en/099120726162538641/pdf/P518903-1d03942a-19e5-43ac-a8e8-764bb0afeb09.pdf) |

For comparisons, ask Kadence to cite the document title and page, preserve each source's observation year and population, and say when the sources do not support a causal conclusion. In particular, PISA tests 15-year-old students, the SKI briefs use survey measures, and the UNICEF brief combines indicators with different reference years.

The ten briefs have already been uploaded to the local `Kadence Research` workspace and reached `READY`. With Compose running, the uploader can be run again from the project root using `node research-test-data/upload_test_corpus.mjs`; it skips titles already present in the current workspace.
