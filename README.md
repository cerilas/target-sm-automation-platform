# GAÜN TARGET TTO · Sosyal Medya Otomasyon ve Kolaylaştırıcı Platformu

Gaziantep Üniversitesi **TARGET Teknoloji Transfer Ofisi** kurumsal sosyal medya süreçlerini (LinkedIn, Instagram ve X) tek bir yalın çalışma alanında kolaylaştıran, **Gemini 4** destekli içerik üretim ve yönetici onay/yayınlama platformu.

## Özellikler

- **Yönlendirici Paylaşım Türleri & Sorular**: *Kurum Ziyareti*, *Ortaklık Anlaşması*, *Proje & Çağrı Duyurusu*, *Başarı & Ödül*, *Bilgilendirme & Etkinlik* (ve arayüzden sınırsız yeni tür/soru ekleyebilme).
- **Çok Modlu Gemini 4 İçerik Üretimi**: Yetkilinin kaba notlarını ve yüklenen fotoğrafları birlikte analiz ederek **LinkedIn** (kurumsal/detaylı), **Instagram** (görsel odaklı/akıcı) ve **X** (280 karakter sınırına uyumlu) için 3 ayrı metin ve otomatik hashtag seti üretir.
- **Konum Seçimi**: Gaziantep ekosistemine özel hızlı konumlar (*GAÜN TARGET TTO*, *Gaziantep Teknopark*, *GSO*, *GTO*, *OSB*) ve OpenStreetMap tabanlı canlı mekan araması.
- **Yönetici Onay & Revize Akışı**: Tek ortak çalışma alanında `Taslak` → `Onay Bekliyor` → `Revize İstendi` (veya Gemini ile tek tıkla revize) → `Onaylandı` → `Paylaşıldı` süreci.
- **Meta / LinkedIn API Başvurusu Gerektirmeyen Ücretsiz Köprü**: **Make.com (Ücretsiz Plan)** veya **n8n** üzerinden hazır indirilebilir `.json` iş akışı şablonuyla yayınlama.
- **PostgreSQL + Drizzle ORM**: `.env` dosyasına `DATABASE_URL` girildiğinde doğrudan harici PostgreSQL sunucusuna bağlanır; henüz girilmemişse yerleşik PostgreSQL (PGlite) ile anında çalışır. İleride eklenecek zamanlayıcı için `scheduled_at` veritabanı altyapısı hazırdır.

## Kurulum ve Çalıştırma

1. `.env` dosyasını açıp PostgreSQL bağlantınızı ve (isterseniz arayüzden de girebileceğiniz) Google AI Studio API anahtarınızı ekleyin:

```env
DATABASE_URL="postgresql://kullanici:sifre@sunucu:5432/target_tto"
GEMINI_API_KEY="AIzaSy..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

2. Harici PostgreSQL şemasını senkronize etmek isterseniz (uygulama ilk açılışta tabloları ve varsayılan TARGET TTO şablonlarını otomatik de oluşturur):

```bash
npm run db:push
```

3. Geliştirme sunucusunu başlatın:

```bash
npm run dev
```

Tarayıcınızda `http://localhost:3000` adresini açın.
