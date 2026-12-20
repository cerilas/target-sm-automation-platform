import type {
  MailDesignTheme,
  PostTypeItem,
  SocialPlatform,
} from "@/lib/types";

export const DEFAULT_POST_TYPES: PostTypeItem[] = [
  {
    id: "kurum_ziyareti",
    name: "Kurum Ziyareti",
    description: "Sanayi, kamu kurumu, firma veya paydaş ziyaretleri",
    icon: "building-2",
    sortOrder: 1,
    promptHint:
      "Kurumlar arası diyalog, üniversite-sanayi iş birliği vizyonu ve karşılıklı nezaket vurgulanmalıdır.",
    questions: [
      {
        id: "visited_org",
        label: "Hangi kurum veya firma ziyaret edildi?",
        placeholder: "Örn: Gaziantep Sanayi Odası / Sanko Holding Ar-Ge Merkezi",
        required: true,
      },
      {
        id: "visit_purpose",
        label: "Ziyaret hangi amaçla gerçekleştirildi?",
        placeholder: "Örn: Ortak Ar-Ge projeleri ve akademisyen-sanayi eşleşmesi görüşüldü",
        required: true,
      },
      {
        id: "visit_outcomes",
        label: "Görüşmenin öne çıkan çıktıları neler oldu?",
        placeholder: "Örn: TÜBİTAK 1505 projesi için teknik çalışma grubu kurulmasına karar verildi",
        required: true,
      },
      {
        id: "participants",
        label: "Katılımcılar veya ev sahibi yetkililer kimlerdi? (Opsiyonel)",
        placeholder: "Örn: TARGET TTO Genel Müdürü ve Ar-Ge Direktörü",
        required: false,
      },
    ],
  },
  {
    id: "ortaklik_anlasmasi",
    name: "Ortaklık Anlaşması",
    description: "İş birliği protokolü, sözleşme ve mutabakat imza törenleri",
    icon: "handshake",
    sortOrder: 2,
    promptHint:
      "İmzalanan protokolün stratejik değeri, bölgesel kalkınma ve teknoloji transfer ekosistemine katkısı öne çıkarılmalıdır.",
    questions: [
      {
        id: "partner_org",
        label: "Anlaşma hangi kurum veya kuruluş ile imzalandı?",
        placeholder: "Örn: İpekyolu Kalkınma Ajansı (İKA)",
        required: true,
      },
      {
        id: "agreement_scope",
        label: "Protokolün kapsamı ve konusu nedir?",
        placeholder: "Örn: Girişimcilik hızlandırma programı ve mentorluk desteği protokolü",
        required: true,
      },
      {
        id: "expected_impact",
        label: "Ekosisteme veya üniversiteye sağlayacağı katkılar nelerdir?",
        placeholder: "Örn: 25 teknoloji girişimine prototipleme ve ticarileşme desteği sağlanacak",
        required: true,
      },
      {
        id: "signatories",
        label: "İmza töreninde kimler yer aldı? (Opsiyonel)",
        placeholder: "Örn: GAÜN Rektörü ve Ajans Genel Sekreteri",
        required: false,
      },
    ],
  },
  {
    id: "proje_duyurusu",
    name: "Proje & Çağrı Duyurusu",
    description: "TÜBİTAK, Avrupa Birliği, KOSGEB çağrıları ve yeni proje duyuruları",
    icon: "megaphone",
    sortOrder: 3,
    promptHint:
      "Bilgilendirici, harekete geçirici (başvuruya davet eden) ve TARGET TTO'nun proje yazım/danışmanlık desteğini hatırlatan bir dil kullanılmalıdır.",
    questions: [
      {
        id: "project_name",
        label: "Duyurulan proje, program veya destek çağrısı nedir?",
        placeholder: "Örn: TÜBİTAK 1812 BİGG Yatırım Tabanlı Girişimcilik Desteği 2026 Çağrısı",
        required: true,
      },
      {
        id: "target_audience",
        label: "Kimler başvurabilir / hedef kitle kimdir?",
        placeholder: "Örn: Akademisyenler, lisansüstü öğrenciler ve teknoloji tabanlı iş fikri olan girişimciler",
        required: true,
      },
      {
        id: "key_details",
        label: "Sağlanan destek, amaç veya son başvuru tarihi nedir?",
        placeholder: "Örn: Mükemmeliyet mührü ve yatırım desteği, son başvuru 30 Aralık",
        required: true,
      },
      {
        id: "contact_info",
        label: "Başvuru veya detaylı bilgi için yönlendirme notu (Opsiyonel)",
        placeholder: "Örn: TARGET TTO Girişimcilik Modülü ile iletişime geçebilirsiniz",
        required: false,
      },
    ],
  },
  {
    id: "basari_haberi",
    name: "Başarı & Ödül",
    description: "Kabul alan projeler, patent tescilleri, ödüller ve girişim başarıları",
    icon: "award",
    sortOrder: 4,
    promptHint:
      "Gurur verici, tebrik edici ancak abartıdan uzak, akademik ve kurumsal saygınlığı koruyan bir kutlama dili kullanılmalıdır.",
    questions: [
      {
        id: "achievement",
        label: "Elde edilen başarı, tescil veya kabul alan proje nedir?",
        placeholder: "Örn: Mühendislik Fakültemizden geliştirilen biyomalzeme buluşuna uluslararası patent tescili",
        required: true,
      },
      {
        id: "achievers",
        label: "Başarıyı elde eden akademisyen, araştırmacı veya ekip kimdir?",
        placeholder: "Örn: Prof. Dr. Ahmet Yılmaz ve araştırma ekibi",
        required: true,
      },
      {
        id: "significance",
        label: "Bu başarının bilimsel veya sektörel önemi nedir?",
        placeholder: "Örn: Medikal tekstil alanında yerli üretime yüksek katma değer sağlayacak",
        required: true,
      },
      {
        id: "acknowledgement",
        label: "Özel teşekkür veya TARGET TTO katkısı notu (Opsiyonel)",
        placeholder: "Örn: Fikri Sınai Haklar birimimizin süreç desteğiyle tescillendi",
        required: false,
      },
    ],
  },
  {
    id: "bilgilendirme",
    name: "Bilgilendirme & Etkinlik",
    description: "Eğitim, seminer, çalıştay, Fikri Sınai Haklar ve TTO bilgilendirmeleri",
    icon: "info",
    sortOrder: 5,
    promptHint:
      "Yalın, anlaşılır, kurumsal rehberlik sunan ve paydaşlara değer katan bir bilgilendirme üslubu kullanılmalıdır.",
    questions: [
      {
        id: "topic",
        label: "Bilgilendirmenin veya etkinliğin konusu nedir?",
        placeholder: "Örn: Akademisyenler İçin Patent Araştırma ve Buluş Bildirim Eğitimi",
        required: true,
      },
      {
        id: "main_message",
        label: "Vurgulanmak istenen temel mesaj veya içerik nedir?",
        placeholder: "Örn: Araştırma çıktılarının ticarileşmeden önce patent ile korunmasının adımları aktarıldı",
        required: true,
      },
      {
        id: "date_or_context",
        label: "Tarih, yer veya katılım bilgisi nedir?",
        placeholder: "Örn: GAÜN Kongre ve Sanat Merkezi, 80 araştırmacının katılımıyla tamamlandı",
        required: false,
      },
      {
        id: "extra_note",
        label: "Eklemek istediğiniz çağrı veya not (Opsiyonel)",
        placeholder: "Örn: Buluş bildirimleri için ofisimize başvurabilirsiniz",
        required: false,
      },
    ],
  },
];

export const DEFAULT_SOCIAL_ACCOUNTS: Array<{
  id: SocialPlatform;
  platform: SocialPlatform;
  displayName: string;
  handle: string;
  connected: boolean;
  mode: "webhook" | "simulation";
}> = [
  {
    id: "linkedin",
    platform: "linkedin",
    displayName: "GAÜN TARGET Teknoloji Transfer Ofisi",
    handle: "target-tto-gaziantep",
    connected: true,
    mode: "simulation",
  },
  {
    id: "instagram",
    platform: "instagram",
    displayName: "TARGET TTO - Gaziantep Üniversitesi",
    handle: "@targettto",
    connected: true,
    mode: "simulation",
  },
  {
    id: "x",
    platform: "x",
    displayName: "GAÜN TARGET TTO",
    handle: "@targettto",
    connected: true,
    mode: "simulation",
  },
];

export const DEFAULT_ORG_PROFILE =
  "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi (TARGET TTO); üniversite-sanayi iş birliği, Ar-Ge ve inovasyon projeleri, fikri ve sınai mülkiyet hakları (patent), akademisyen ve öğrenci girişimciliği alanlarında faaliyet gösteren kurumsal teknoloji transfer merkezidir. Paylaşımlarda güven veren, çağdaş, yalın ve resmi-kurumsal Türkçe kullanılır.";

export const DEFAULT_MAIL_TEMPLATES: Array<{
  id: string;
  name: string;
  category: string;
  subject: string;
  preheader: string;
  theme: MailDesignTheme;
  eyebrow: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  isBuiltin: boolean;
}> = [
  {
    id: "tpl_proje_cagrisi",
    name: "Proje & Destek Çağrısı Duyurusu",
    category: "duyuru",
    subject: "Yeni Proje ve Destek Çağrısı Bilgilendirmesi — GAÜN TARGET TTO",
    preheader: "Ulusal ve uluslararası fon programlarına başvuru süreci başladı.",
    theme: "navy_header",
    eyebrow: "PROJE & FON ÇAĞRISI",
    heading: "Yeni Dönem Ar-Ge ve Girişimcilik Destek Çağrısı Açıldı",
    body: `Sayın {{ad}},

Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak araştırmacılarımızın, girişimcilerimizin ve sanayi paydaşlarımızın nitelikli fon kaynaklarına erişimini desteklemeye devam ediyoruz.

**Çağrı Kapsamı ve Öne Çıkan Detaylar:**
- Ar-Ge, teknoloji geliştirme ve ticarileşme odaklı projeler desteklenmektedir.
- Proje yazım, bütçe kurgusu ve ortak eşleştirme süreçlerinde **TARGET TTO uzman ekibi** birebir danışmanlık sağlamaktadır.
- Başvuru takvimi ve teknik rehber dokümanlarına aşağıdaki bağlantı üzerinden ulaşabilirsiniz.

Proje fikrinizi değerlendirmek ve başvuru sürecini birlikte planlamak için ofisimizle iletişime geçebilirsiniz.`,
    ctaLabel: "Çağrı Detaylarını İncele",
    ctaUrl: "https://target.gantep.edu.tr",
    footerNote: "Proje Destek ve Üniversite-Sanayi İş Birliği Birimi · GAÜN TARGET TTO",
    isBuiltin: true,
  },
  {
    id: "tpl_etkinlik_daveti",
    name: "Etkinlik, Eğitim & Çalıştay Daveti",
    category: "etkinlik",
    subject: "Davet: TARGET TTO Eğitim ve Bilgilendirme Programı",
    preheader: "Etkinliğimizde sizi de aramızda görmekten memnuniyet duyarız.",
    theme: "editorial",
    eyebrow: "ETKİNLİK DAVETİ",
    heading: "Bilgilendirme ve Kapasite Geliştirme Etkinliğimize Davetlisiniz",
    body: `Sayın {{ad}},

Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi tarafından düzenlenen kurumsal eğitim ve deneyim paylaşımı programımızda sizi de aramızda görmekten mutluluk duyarız.

**Program Bilgileri:**
- **Tarih & Saat:** [Tarih ve Saat Bilgisi]
- **Yer:** Gaziantep Üniversitesi TARGET TTO Toplantı Salonu
- **İçerik:** Uygulamalı süreç anlatımı, örnek vaka incelemeleri ve soru-cevap oturumu

Katılım kontenjanla sınırlı olup kayıt formunu aşağıdaki bağlantıdan doldurmanızı rica ederiz.`,
    ctaLabel: "Kayıt Formunu Doldur",
    ctaUrl: "https://target.gantep.edu.tr",
    footerNote: "Katılım ücretsizdir. Sorularınız için bu e-postayı yanıtlayabilirsiniz.",
    isBuiltin: true,
  },
  {
    id: "tpl_sanayi_isbirligi",
    name: "Üniversite-Sanayi İş Birliği Mektubu",
    category: "is_birligi",
    subject: "Üniversite-Sanayi Ar-Ge ve Teknoloji Transferi İş Birliği — TARGET TTO",
    preheader: "Kurumunuzun Ar-Ge ve inovasyon hedefleri için ortak çalışma olanakları.",
    theme: "minimal",
    eyebrow: "ÜNİVERSİTE – SANAYİ İŞ BİRLİĞİ",
    heading: "Ar-Ge ve Teknoloji Geliştirme Süreçlerinizde Kurumsal Çözüm Ortağınız",
    body: `Sayın {{ad}},

**{{kurum}}** bünyesinde yürüttüğünüz Ar-Ge, ürün geliştirme ve yenilikçilik çalışmalarında Gaziantep Üniversitesi'nin akademik bilgi birikimi ile yanınızda yer almaktan memnuniyet duyarız.

GAÜN TARGET Teknoloji Transfer Ofisi olarak sanayi paydaşlarımıza sunduğumuz başlıca hizmetler:
- **Akademik Danışmanlık & Ortak Ar-Ge:** Teknik ihtiyaçlarınıza uygun uzman akademisyen eşleştirmesi
- **TÜBİTAK & AB Fonları:** 1505, 1501, 1507 ve uluslararası hibe programları için proje geliştirme desteği
- **Fikri ve Sınai Mülkiyet:** Patent araştırması, buluş tescili ve lisanslama süreç yönetimi

Kurumunuzla yapılabilecek ortak çalışmaları değerlendirmek üzere uygun göreceğiniz bir tarihte bir araya gelmek isteriz.`,
    ctaLabel: "Görüşme Talebi Oluştur",
    ctaUrl: "https://target.gantep.edu.tr",
    footerNote: "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi",
    isBuiltin: true,
  },
  {
    id: "tpl_aylik_bulten",
    name: "Kurumsal Haber & Başarı Bülteni",
    category: "bulten",
    subject: "TARGET TTO Güncel Gelişmeler ve Ekosistem Bülteni",
    preheader: "Teknoloji transferi, patent ve girişimcilik ekosistemimizden öne çıkanlar.",
    theme: "editorial",
    eyebrow: "KURUMSAL BÜLTEN",
    heading: "Ekosistemimizden Öne Çıkan Gelişmeler ve Başarılar",
    body: `Sayın {{ad}},

Gaziantep Üniversitesi araştırma, inovasyon ve girişimcilik ekosisteminde son dönemde hayata geçirilen çalışmalarımızı ve güncel fırsatları bilgilerinize sunarız.

**Öne Çıkan Başlıklar:**
- **Yeni İş Birlikleri:** Bölgesel sanayi kuruluşlarımızla ortak Ar-Ge protokolleri imzalandı.
- **Fikri Mülkiyet & Patent:** Araştırmacılarımızın yeni buluş başvuruları ve tescil süreçleri tamamlandı.
- **Girişimcilik Programları:** Teknoloji tabanlı iş fikirlerine yönelik mentorluk ve hızlandırma başvuruları devam ediyor.

Tüm duyuru ve faaliyetlerimize kurumsal web sitemiz üzerinden erişebilirsiniz.`,
    ctaLabel: "Tüm Duyuruları Gör",
    ctaUrl: "https://target.gantep.edu.tr",
    footerNote: "GAÜN TARGET Teknoloji Transfer Ofisi Kurumsal İletişim Birimi",
    isBuiltin: true,
  },
];
