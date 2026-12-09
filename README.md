# GAÜN TARGET TTO · Sosyal Medya Otomasyon ve Kolaylaştırıcı Platformu

Gaziantep Üniversitesi **TARGET Teknoloji Transfer Ofisi** kurumsal sosyal medya süreçlerini tek bir yalın çalışma alanında kolaylaştıran, **Gemini 4** destekli içerik üretim, yönetici onay ve **Buffer** tabanlı otomatik yayınlama platformu.

## Özellikler

- **Buffer Otomatik Kanal Keşfi & Yayınlama**: Buffer hesabınıza bağladığınız tüm sosyal medya kanalları (Facebook Sayfası, Instagram Profesyonel Hesap, LinkedIn Sayfası, X, Threads vb.) sisteme otomatik yansır; yeni kanal eklediğinizde kod değişikliğine gerek kalmadan paylaşım ve Gemini üretim ekranlarında yerini alır.
- **Yönlendirici Paylaşım Türleri & Sorular**: *Kurum Ziyareti*, *Ortaklık Anlaşması*, *Proje & Çağrı Duyurusu*, *Başarı & Ödül*, *Bilgilendirme & Etkinlik* (ve arayüzden sınırsız yeni tür/soru ekleyebilme).
- **Çok Modlu Gemini 4 İçerik Üretimi**: Yetkilinin kaba notlarını ve yüklenen fotoğrafları birlikte analiz ederek bağlı her sosyal medya kanalının formatına uygun ayrı metin ve otomatik hashtag seti üretir. Yeni çıkan Gemini modelleri Google API üzerinden canlı çekilir.
- **Konum Seçimi**: Gaziantep ekosistemine özel hızlı konumlar (*GAÜN TARGET TTO*, *Gaziantep Teknopark*, *GSO*, *GTO*, *OSB*) ve OpenStreetMap tabanlı canlı mekan araması.
- **Yönetici Onay & Revize Akışı**: Tek ortak çalışma alanında `Taslak` → `Onay Bekliyor` → `Revize İstendi` (veya Gemini ile tek tıkla revize) → `Onaylandı` → `Paylaşıldı` süreci (*Hemen Yayınla*, *Buffer Kuyruğuna Ekle* veya *Buffer Taslağına Gönder* seçenekleriyle).
- **PostgreSQL + Drizzle ORM**: `.env` dosyasına `DATABASE_URL` girildiğinde doğrudan harici PostgreSQL sunucusuna bağlanır; henüz girilmemişse yerleşik PostgreSQL (PGlite) ile anında çalışır.

## Kurulum ve Çalıştırma

1. `.env` dosyasını açıp ortam değişkenlerinizi ekleyin (veya doğrudan arayüzdeki **Bağlantılar & Ayarlar** ekranından kaydedin):

```env
DATABASE_URL="postgresql://kullanici:sifre@sunucu:5432/target_tto"
GEMINI_API_KEY="AIzaSy..."
BUFFER_API_KEY="buffer_kisisel_api_anahtariniz"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

2. Harici PostgreSQL şemasını senkronize etmek isterseniz:

```bash
npm run db:push
```

3. Geliştirme sunucusunu başlatın:

```bash
npm run dev
```
