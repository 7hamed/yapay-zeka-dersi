# SmartStorage AI · React + Tailwind

Proje kökünde Python bağımlılıklarını kurduktan sonra Node.js 22 ile çalıştırın.

```powershell
npm.cmd --prefix web ci
npm.cmd --prefix web run build
.\.venv\Scripts\python.exe dashboard.py
```

http://127.0.0.1:8765 adresini açın. Bir klasör yolu girin veya örnek klasörü seçin.
Tarama en fazla 2000 dosya içerir. Klasör puanları alt öğelere aktarılır.
İkinci adımda son erişim, son değişiklik veya iki tarihten daha yenisi için bir süre ve puan seçin. Eşleşme sayısını inceleyip Uygula düğmesine basın. Kural klasörden gelen puanı geçersiz kılar. Otomatik sıfırlar ve elle verilen dosya puanları korunur. Kuralı kaldırdığınızda önceki puanlar geri gelir.
Elle seçilen 1–9 puanı üst klasör puanından önceliklidir. Doğrulanan kopyalar otomatik 0 alır.
En az 7 gündür etkinlik kaydı olmayan, kilit denetiminden geçen uygun .tmp ve .temp dosyaları da 0 alır. Bu bir tahmindir. Puan elle değiştirilebilir.
Boş dosyalar (0 bayt) otomatik 0 alır. İndirme uzantılarında (.download, .crdownload, .part, .partial) dosya boş olsa bile 7 günlük hareketsizlik ve kullanım kontrolü gerekir. Tamamlanan indirmeler ve eski yedekler için ayrı bir puan kuralı yoktur.
İşlemleri ve hedefi seçtikten sonra üç algoritmanın planlarını karşılaştırın.
Üçüncü adımda 0 puanlı dosyalar için doğrudan silme önerileri varsayılan olarak açıktır. Listeyi inceleyebilir, seçimi kapatabilir veya dosya puanını yükseltebilirsiniz. Referans kopyalar hariç tutulur. Boş dosyalar 0 bayt kazandırır. Genel silme önerileri ayrı bir seçenektir. Hiçbir dosya silinmez.
Dengeli mod kaynak hedefini korurken net tasarrufu ödüllendirir. Kaynak modu yalnızca kaynakta açılan alanı hedefler. Net tasarruf modunda taşıma devre dışıdır.
Simülasyonda herhangi bir yol için kapasiteyi ve kullanılan alanı girin. Gerçek disk modunda başka bir hacimde yazılabilir bir klasör seçin. Boş alanın %5’i veya en az 256 MiB ayrılır. Aktarım hızı okuma, yazma ve bağlantı tahminlerinin en düşüğüdür.
Sonuçlarda arama süresi algoritmanın çalışma süresidir. Tahmini işlem süresi dosya işlemlerinin öngörülen süresidir.
Dosyalarda değişiklik yapılmaz. Arayüz değişikliklerinden sonra build komutunu tekrarlayın.

Sunucu açıkken, örnek klasör test_data/demo_kullanici mevcutsa Edge testi için web dizininde `node smoke.mjs` çalıştırın.
