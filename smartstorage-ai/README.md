# SmartStorage AI — Yerel Akıllı Depolama Optimizasyon Ajanı

> **İlk dört adım önizlemedir.** Beşinci adımda onayladığınız işlemler gerçek dosyaları değiştirir. Silme kalıcıdır. Planlardaki kazançlar tahminidir.

Yapay Zekâ dersi projesi · 14 günlük MVP · Python 3.11/3.12 · Windows 11 hedefli (Linux/macOS'ta da çalışır, garanti verilmez).
Teknik şartname: [`docs/SPEC_v2.md`](docs/SPEC_v2.md) (v1'e göre yapılan 18 değişiklik ve gerekçeleri dosyanın başındaki tabloda).

---

## 1. Hangi problemi çözüyoruz?

Disk dolduğunda kullanıcı büyük dosyaları elle arar, hangisinin önemli olduğunu düşünür ve hangisini nereye taşıyacağına tek tek karar verir. Dosyaları boyuta göre sıralamak; **önemi, riski, işlem süresini ve hedef disk kapasitesini aynı anda** hesaba katmaz.

SmartStorage AI bu kararları **kısıtlı bir optimizasyon problemi** olarak ele alır:

> *“C: hacminde **ek** 3 GiB yer açmak istiyorum. `Önemli/` klasörüme dokunma. Sıkıştırmaya ve D:'ye taşımaya izin veriyorum. Silme yok.”*

Ajan, **her dosya için** tek bir eylem seçer:

| Eylem | Kaynakta tahmini kazanç | Hedefte kullanılan alan |
|---|---|---|
| **KEEP** (olduğu yerde bırak) | 0 | 0 |
| **COMPRESS** (kayıpsız sıkıştır) | tahmini sıkıştırma kazancı | 0 |
| **MOVE** (başka hacme taşı) | dosya boyutu | dosya boyutu |
| **DELETE** (yalnızca yeni arayüzde isteğe bağlı öneri) | dosya boyutu | 0 |

Amaç **en çok dosyayı değiştirmek değil**, hedefe **en düşük toplam müdahale maliyetiyle** ulaşmaktır. Uygun plan yoksa sistem bunu dürüstçe söyler (`PROVEN_INFEASIBLE` veya `NO_FEASIBLE_FOUND`).

Sadece seçilen klasörler taranır (varsayılan en fazla 2000 dosya).

## 2. Bu neden bir yapay zekâ projesi? (Model eğitimi yok!)

Yapay zekâ yalnızca model eğitimi değildir. Bu proje dersin **klasik yapay zekâ** konularını uygular: **rasyonel ajan**, **durum uzayı**, **amaç fonksiyonu**, **kısıtlar**, **sezgisel ve yerel arama**. Sinir ağı, LLM, eğitim verisi veya bulut API'si **yoktur**.

### “Ajan nerede?” — PEAS modeli

| | |
|---|---|
| **P**erformans | Kaynak hacimde hedef ek boş alan; minimum toplam müdahale maliyeti; kapasitelere uyum; açıklanabilir öneriler |
| **E**nvironment (çevre) | Yerel dosya sistemi meta verisi, kaynak/hedef hacimler, kullanıcı tercihleri. Kısmen gözlenebilir: dosyanın gerçek önemi ve gerçek sıkıştırılabilirliği bilinmez |
| **A**ctuators (eyleyiciler) | KEEP / COMPRESS / MOVE / DELETE planı ve dosya bazında onaylanan işlemler |
| **S**ensors (algılayıcılar) | Klasör tarama, dosya meta verisi, sınırlı içerik örneklemesi, `psutil` hacim bilgisi, kullanıcı girdileri |

Döngü: **algıla** (tara) → **düşün** (aday eylemleri üret, maliyetleri hesapla, ara) → **eyle** (planı öner ve gerekçelendir).

### Problem formülasyonu

- **Durum:** Her dosyaya bir eylem atanmış tam plan (1000 dosya → 1000 karar).
- **Hedef testi:** izinlere uyum + her hedef hacimde kapasite + `kazanç ≥ hedef`.
- **Amaç:** toplam maliyeti en aza indirmek.
- **Neden sezgisel arama?** Problem, **0/1 sırt çantası (knapsack) probleminin genellemesidir** (dosya başına birden çok seçenek, birden çok hedef kapasitesi). Bu yüzden **NP-zordur**. Tam arama yalnızca çok küçük örneklerde (≤ 8 dosya) mümkündür; onu doğrulama için kullanırız.

### Üç algoritma (aynı girdi, aynı maliyet fonksiyonu)

1. **Açgözlü (Greedy)** — temel yöntem. Her adımda kalan hedefe katkıyı ve plan maliyetindeki değişimi dikkate alır. Ardından gereksiz eylemleri geri alan bir **budama** adımı uygular. Çok hızlıdır ama “miyop”tur, optimumu garanti etmez.
2. **Tepe Tırmanma (Hill Climbing)** — SA ile aynı komşuluk ve aynı enerji, ama **sıcaklık 0**: yalnızca iyileştiren adımları kabul eder. Yerel optimuma takılabilir. Sıcaklığın katkısını ölçmek için **ablasyon** amaçlı eklendi.
3. **Benzetimli Tavlama (Simulated Annealing)** — Greedy planından başlar; 1–2 dosyanın eylemini değiştiren komşular üretir. Daha kötü bir komşuyu `exp(-Δ/T)` olasılığıyla kabul ederek yerel optimumdan kaçar. Sıcaklık `T ← T · 0,995` ile düşer. Hedefe göre **onarım** hamlesi içerir; en iyi **uygun** planı ayrıca saklar. `seed` ile tekrarlanabilir.

## 3. Kurulum ve çalıştırma (Windows)

Python 3.12 ve Node.js 22 ile proje kökünde çalıştırın.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd --prefix web ci
npm.cmd --prefix web run build
.\.venv\Scripts\python.exe dashboard.py
```

http://127.0.0.1:8765 adresinde kaynak klasörün tam yolunu yazın veya yapıştırın ve **Taramayı başlat** düğmesine basın.

**Planlar** adımında uygun bir plan seçip **Onaya geç** düğmesine basın. **İptal et** dosyaya dokunmaz. **Onayla** düğmesine tek tıklama, ek onay istemeden ilgili dosyanın işlemini hemen başlatır. İlk onaydan sonra plan değiştirmek için yeniden tarayın. Örnek klasörde de onaylar gerçektir.

- **Sil** dosyayı Geri Dönüşüm Kutusu’na göndermeden siler.
- **Taşı** dosyayı aynı adla başka bir diskteki gerçek hedef klasöre yazar. Sanal hedef yalnızca planlama içindir.
- **Sıkıştır** aynı klasörde dosya adına `.zip` ekleyerek arşiv oluşturur. Alan kazandırmazsa kaynak korunur.
- Taşıma ve sıkıştırmada mevcut hedefin üzerine yazılmaz. Kaynak ancak içerik SHA-256 ile doğrulandıktan sonra silinir. Özel izinlerin ve dosya üst verilerinin korunması garanti edilmez.

## 4. Önem ve kopyalar

Klasör puanları alt öğelere aktarılır. Elle verilen 1–9 puanı önceliklidir.
Aynı boyuttaki adayların tüm içeriği yerel olarak okunur ve SHA-256 değerleri karşılaştırılır.
Ad, oluşturma, değiştirme ve son erişim zamanları referans seçiminde kullanılır.
Son erişim zamanı dosyanın kullanıcı tarafından en son açıldığı anı kesin olarak göstermez.
Diğer kopyalar otomatik 0 alır. Dosyaya elle puan verilirse bu değer değişir.
Referans için silme önerilmez. Taşıma hedefi simülasyon veya gerçek disk olabilir.

## 5. “Ek boş alan” ve birimler

- Hedef, **toplam** boş alan değil, şu ankine **ek** olarak açılacak alandır. C:'de 10 GiB boş varsa ve 3 GiB girerseniz, hedef ~13 GiB boş alandır.
- İçeride her şey **bayt** (tam sayı) olarak tutulur. Arayüz ikili birimleri kullanır: **1 KiB = 1024 B**, **1 MiB = 1024² B**, **1 GiB = 1024³ B**. Windows Gezgini “GB” yazar ama aslında GiB gösterir; disk üreticileri ise GB = 10⁹ kullanır.
- Kazanç **mantıksal dosya boyutundan** tahmin edilir. Diskte ayrılan gerçek alan küme (cluster) artığı, NTFS sıkıştırması veya seyrek (sparse) dosyalar nedeniyle farklı olabilir.

## 6. Güvenlik ve önizleme

- **Taranmayan alanlar:** hacim kökü (`C:\`), Windows, Program Files, ProgramData, AppData, Geri Dönüşüm Kutusu, System Volume Information, sanal ortamlar, `.git`, uygulamanın kendi klasörü. Tek istisna `test_data/` klasörüdür.
- Sembolik bağlantı/junction/reparse point izlenmez. Başka bir hacme bağlanmış klasöre girilmez. Yollar `os.path.commonpath` ile karşılaştırılır (`C:\Data`, `C:\Database`'i kapsamaz).
- Dosya kilitleri kaldırıldı. İçerik okunamıyorsa sıkıştırma tahmini yapılamaz ancak taşıma ve silme önerileri değerlendirilebilir.
- Her işlemden önce dosya kimliği, boyutu ve değiştirme zamanı tarama verileriyle karşılaştırılır.

## 7. Hacim kimliği ve temkinli MOVE

**Sürücü harfi ≠ fiziksel disk.** Önemli olan **kaynak hacimde** açılan alandır.

- Hacim kimliği `os.stat(yol).st_dev` ile belirlenir. Bu, Windows'ta birim seri numarasıdır. Dosya ve hacim aynı fonksiyonla karşılaştırılır.
- Aynı hacmin birden çok bağlama noktası tek kapasite olarak sayılır. Gerçek hedefte yazma izni ve farklı bir hacim gerekir.
- Aynı hacim içinde taşıma **hiçbir zaman** önerilmez.
- **Kapasite kısıtı (tüm plan için toplam):** her hedef hacim `d` için:
  `Σ taşınan bayt ≤ boş(d) − max(256 MiB, boş(d) × 0,05)`
- Hedefteki boş alan kaynağın kazancına eklenmez. Taşıma toplam veriyi azaltmaz, yalnızca kaynağı boşaltır.

## 8. Formüller ve maliyet modeli

```
işlem_maliyeti = w_impact · önem · etki + w_time · dakika + w_risk · risk + w_access · erişim_cezası
```

| Sabit | KEEP | COMPRESS | MOVE |
|---|---|---|---|
| etki | 0 | 0,6 | 0,4 |
| risk | 0 | 0,3 | 0,2 |
| erişim cezası | 0 | 1,0 (kullanmak için açılmalı) | 0,5 (konum değişir) |
| nominal hız | – | 50 MiB/s | 100 MiB/s (+0,05 s/dosya) |

| Öncelik | w_impact | w_time | w_risk | w_access |
|---|---|---|---|---|
| Güvenlik | 1,0 | 0,5 | 4,0 | 1,5 |
| Dengeli | 1,0 | 1,0 | 2,0 | 1,0 |
| Hız | 1,0 | 2,0 | 1,0 | 0,5 |

**Önem değerleri:** 1–9 (varsayılan 5). Doğrulanmış kopyalar ve kullanılmadığı tahmin edilen geçici dosyalar otomatik 0 alabilir.

**Plan maliyeti** = işlem maliyetleri toplamı + doluluk cezası + net tasarruf cezası.

- Kaynak kazancı taşınan alanı içerir. Net tasarruf = kaynak kazancı − hedefte kullanılan alan.
- Her hedef diskte doluluk cezası `10 × (son_doluluk⁴ − ilk_doluluk⁴)` olarak bir kez hesaplanır. Doluluk oranı 0 ile 1 arasındadır.
- Dengeli amaç için ek ceza `3 × max(0, hedef − net_tasarruf) / hedef`. Kaynak amacı bu cezayı kullanmaz. Net amaçta taşıma seçenekleri oluşturulmaz.
- Planlamada kaynak okuma ve bağlantı hızları 1000 MiB/s olarak sabittir. Tahmini aktarım hızı bu iki değer ile seçilen yazma hızının en düşüğüdür. Bu değerler gerçek aktarımı sınırlamaz.

**SA enerjisi:**
```
enerji(P) = maliyet(P) + α · max(0, hedef − kazanç(P)) / hedef
α = 2 · r_max · hedef      (r_max = adaylar içindeki en yüksek maliyet/kazanç oranı)
```
Arama sırasında hedefin altına düşen planlara ek ceza uygulanır. Kapasiteyi aşan komşular doğrudan reddedilir.

**Üst sınır (imkânsızlık kanıtı):**
- `UB = Σ dosya başına en yüksek kazanç`
- `UB_kap = Σ sıkıştırma kazancı + min(toplam hedef kapasite, Σ taşınabilir (boyut − sıkıştırma kazancı))`

`min(UB, UB_kap) < hedef` ise sonuç **kanıtlanmış imkânsız**dır. Aksi hâlde uygun plan bulunamazsa sonuç yalnızca “arama bulamadı” olarak raporlanır; bu bir kanıt değildir.

> ⚠️ Katsayılar **sezgiseldir**, ölçülmüş olasılıklar değildir. Sıkıştırma tahmini dosyanın başından, ortasından ve sonundan alınan örneklere `zlib` (seviye 6) uygulanarak yapılır ve %2 + 4 KiB pay eklenir. Örnekler tüm dosyayı temsil etmeyebilir. Zaten sıkıştırılmış türler (`.zip .jpg .mp4 .pdf .docx` …) atlanır. 1 MiB'den veya dosyanın %3'ünden küçük kazançlar için COMPRESS önerilmez.

## 9. Testler ve deney

```bash
pytest -q                                 # tüm testler
python scripts/benchmark.py               # tam deney (~20 s): results/ altına CSV + grafik
python scripts/benchmark.py --quick       # hızlı sürüm
```

Tarayıcı testi için yerel sunucuyu başlatıp `node web/smoke.mjs` çalıştırın.

> Aşağıdaki ölçümler önceki maliyet modeline aittir.

**Deney tasarımı:** 20/100/500/1000 dosya; 1/2/4 hacim; 0/1/3 GiB hedef. Ayrıca şu senaryolar var: sıkıştırma kapalı, taşıma kapalı, hedef dolu, farklı kapasiteli çoklu hedef, ulaşılamaz hedef, öncelik ön ayarları, 20 “Greedy tuzağı” ve 20 küçük (tam aranabilir) senaryo. Greedy bir kez, HC ve SA her senaryoda 10 farklı seed ile çalışır (toplam 1808 koşum).

**Ölçülen sonuçlar** (`results/benchmark_summary.csv`, 3000 iterasyon):

| Senaryo ailesi | Greedy | Hill Climbing | Simulated Annealing |
|---|---|---|---|
| Greedy tuzakları: optimumdan ortalama sapma | %25,8 | %11,7 | **%1,8** |
| Greedy tuzakları: optimumu bulan koşum | 4/20 | 116/200 | **156/200** |
| Küçük senaryolar: optimumdan ortalama sapma | %17,0 | %4,6 | **%0,6** |
| Küçük senaryolar: optimumu bulan koşum | 5/12 | 106/130 | **127/130** |

**Nasıl okunmalı?**
- **Uygunluk oranı** her zaman paydasıyla birlikte verilir. Ortalama maliyet yalnızca uygun koşumlar üzerinden hesaplanır.
- Küçük senaryolarda bir örnekte Greedy uygun plan **bulamadı**, SA ise buldu. Bu yüzden payda Greedy için 12, diğerleri için 13 senaryo × 10 seed'dir.
- 500–1000 dosyalık rastgele senaryolarda SA ile HC benzer sonuç verir ve ikisi de Greedy'den biraz iyidir. SA'nın her durumda üstün olduğu **iddia edilmez**.
- Çalışma süresi: Greedy < 1 ms, SA/HC 3000 iterasyonda ~10 ms (1000 dosya dâhil).

Grafikler: `results/cost_gap_comparison.png`, `results/runtime_vs_n_files.png`, `results/sa_convergence.png`.

## 10. Bilinen sınırlamalar ve yol haritası

**Sınırlamalar:**
- Onaylanmış işlemler için geri alma yoktur.
- Sıkıştırma kazancı örneklemeye dayanır.
- Maliyet katsayıları sezgiseldir.
- Windows'ta hacim kimliği `st_dev` ile belirlenir; ağ sürücüleri ve özel bağlama durumları test edilmedi.
- Tarama varsayılan olarak 2000 dosyayla sınırlıdır.

**Yol haritası (MVP dışı):**
- yinelenen dosya raporu (asla otomatik silme yok);
- kayıtlı tercih profilleri;
- dosya bazında önem düzenleyici;
- ayrı bir güvenlik incelemesinden sonra geri alınabilir (transactional) gerçek uygulama modu.

## Proje yapısı

```
smartstorage-ai/
  dashboard.py           Yerel API
  web/                   React + Tailwind
  smartstorage/
    models.py            değişmez veri sınıfları, durum/neden kodları
    pathutil.py          commonpath tabanlı yol kontrolleri
    scanner.py           salt okunur tarama, güvenli kapsam
    disks.py             psutil hacim keşfi, kimlik, kapasite
    estimate.py          sınırlı zlib sıkıştırma tahmini
    importance.py        klasör önem kuralları
    actions.py           aday üretimi, problem kurulumu
    scoring.py           maliyet, değerlendirme, üst sınır, enerji
    greedy.py            Greedy + budama
    annealing.py         Simulated Annealing + Hill Climbing
    exact.py             küçük örnekler için kaba kuvvet
    explain.py           Türkçe açıklamalar (şablon, LLM yok)
    serialize.py         CSV / JSON rapor
    sample_data.py       sentetik senaryolar
    pipeline.py          uçtan uca yardımcılar
  scripts/make_fixture.py, scripts/benchmark.py
  tests/                 pytest
  docs/                  şartname v1/v2 ve proje belgeleri
  results/               deney özeti ve grafikler
```

**Akademik dürüstlük:** Bu proje sinir ağı veya pekiştirmeli öğrenme içermez; klasik, aramaya dayalı bir akıllı ajandır. Risk puanları istatistiksel olarak ölçülmemiştir ve önerilen işlemlerin tam olarak tahmin edilen baytı açacağı garanti edilmez.
