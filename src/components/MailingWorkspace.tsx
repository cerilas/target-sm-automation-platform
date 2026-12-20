"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bold,
  BookTemplate,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Italic,
  List,
  Loader2,
  Mail,
  Monitor,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Underline,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { renderCorporateEmailHtml } from "@/lib/mail-template";
import {
  DEFAULT_MAIL_SEGMENTS,
  type MailAttachmentRecord,
  type MailCampaignRecord,
  type MailCampaignStatus,
  type MailContactRecord,
  type MailDesignTheme,
  type MailSelectionMode,
  type MailTemplateRecord,
  type SmtpPublicStatus,
} from "@/lib/types";

type ActiveTab = "compose" | "campaigns" | "contacts" | "templates";

const THEME_OPTIONS: Array<{
  id: MailDesignTheme;
  label: string;
  description: string;
}> = [
  {
    id: "editorial",
    label: "Kurumsal Beyaz",
    description: "Beyaz kart, TARGET üst şerit ve net kurumsal tipografi",
  },
  {
    id: "navy_header",
    label: "TARGET Lacivert Başlık",
    description: "Lacivert afiş başlık alanı, beyaz logo ve güçlü vurgu",
  },
  {
    id: "minimal",
    label: "Yalın Resmi Yazı",
    description: "Akademik ve birebir kurumsal yazışma görünümü",
  },
];

const CAMPAIGN_STATUS_META: Record<
  MailCampaignStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: "Taslak",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  sending: {
    label: "Gönderiliyor",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  sent: {
    label: "Gönderildi",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  partial: {
    label: "Kısmi İletim",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  failed: {
    label: "Başarısız",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
  },
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_TOTAL_ATTACHMENTS_BYTES = 20 * 1024 * 1024; // 20 MB safe cap for 25 MB corporate SMTP MIME limit

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtBadge(name: string): string {
  const parts = name.split(".");
  if (parts.length < 2) return "DOSYA";
  return parts[parts.length - 1].slice(0, 5).toUpperCase();
}

function handleDialogBackdropClick(
  event: React.MouseEvent<HTMLDialogElement>,
  dialog: HTMLDialogElement | null
) {
  if (!dialog || event.target !== dialog) return;
  if ("closedBy" in HTMLDialogElement.prototype) return;
  const rect = dialog.getBoundingClientRect();
  const inside =
    rect.top <= event.clientY &&
    event.clientY <= rect.top + rect.height &&
    rect.left <= event.clientX &&
    event.clientX <= rect.left + rect.width;
  if (!inside) {
    dialog.close();
  }
}

export function MailingWorkspace() {
  const baseId = useId();
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Native modal dialog refs
  const contactDialogRef = useRef<HTMLDialogElement | null>(null);
  const bulkImportDialogRef = useRef<HTMLDialogElement | null>(null);
  const templateDialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmSendDialogRef = useRef<HTMLDialogElement | null>(null);
  const reportDialogRef = useRef<HTMLDialogElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("compose");
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Server data
  const [smtpStatus, setSmtpStatus] = useState<SmtpPublicStatus | null>(null);
  const [contacts, setContacts] = useState<MailContactRecord[]>([]);
  const [templates, setTemplates] = useState<MailTemplateRecord[]>([]);
  const [campaigns, setCampaigns] = useState<MailCampaignRecord[]>([]);

  // Composer State
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(
    null
  );
  const [campaignName, setCampaignName] = useState("");
  const [subject, setSubject] = useState(
    "Yeni Proje ve Destek Çağrısı Bilgilendirmesi — GAÜN TARGET TTO"
  );
  const [preheader, setPreheader] = useState(
    "Ulusal ve uluslararası fon programlarına başvuru süreci başladı."
  );
  const [theme, setTheme] = useState<MailDesignTheme>("editorial");
  const [eyebrow, setEyebrow] = useState("KURUMSAL DUYURU");
  const [heading, setHeading] = useState(
    "Yeni Dönem Ar-Ge ve Girişimcilik Destek Çağrısı Açıldı"
  );
  const [body, setBody] = useState(`Sayın {{ad}},

Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak araştırmacılarımızın, girişimcilerimizin ve sanayi paydaşlarımızın nitelikli fon kaynaklarına erişimini desteklemeye devam ediyoruz.

**Öne Çıkan Başlıklar:**
- Ar-Ge, teknoloji geliştirme ve ticarileşme odaklı projeler desteklenmektedir.
- Proje yazım ve ortak eşleştirme süreçlerinde **TARGET TTO uzman ekibi** birebir danışmanlık sağlamaktadır.

Detaylı bilgi ve başvuru rehberi için aşağıdaki bağlantıyı inceleyebilirsiniz.`);
  const [ctaLabel, setCtaLabel] = useState("Detayları İncele");
  const [ctaUrl, setCtaUrl] = useState("https://target.gantep.edu.tr");
  const [footerNote, setFooterNote] = useState(
    "GAÜN TARGET Teknoloji Transfer Ofisi Kurumsal İletişim Birimi"
  );
  const [attachments, setAttachments] = useState<MailAttachmentRecord[]>([]);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [dragOverAttachments, setDragOverAttachments] = useState(false);

  // Recipient Targeting State
  const [selectionMode, setSelectionMode] =
    useState<MailSelectionMode>("tags");
  const [targetTags, setTargetTags] = useState<string[]>([]);
  const [targetContactIds, setTargetContactIds] = useState<string[]>([]);
  const [extraEmailsInput, setExtraEmailsInput] = useState("");
  const [manualSearch, setManualSearch] = useState("");

  // Smart Text Generator Drawer
  const [showDraftHelper, setShowDraftHelper] = useState(false);
  const [helperTopic, setHelperTopic] = useState("");
  const [helperAudience, setHelperAudience] = useState("Tüm Paydaşlar");
  const [helperDetails, setHelperDetails] = useState("");
  const [helperEnglish, setHelperEnglish] = useState(false);
  const [generatingDraft, setGeneratingDraft] = useState(false);

  // Preview & Actions State
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [retryingCampaignId, setRetryingCampaignId] = useState<string | null>(
    null
  );

  // Contacts Directory State
  const [contactSearch, setContactSearch] = useState("");
  const [contactSegmentFilter, setContactSegmentFilter] =
    useState<string>("__ALL__");
  const [selectedContactRows, setSelectedContactRows] = useState<string[]>([]);
  const [bulkTagToAdd, setBulkTagToAdd] = useState("");

  // Add/Edit Single Contact Modal State
  const [editingContact, setEditingContact] =
    useState<MailContactRecord | null>(null);
  const [cEmail, setCEmail] = useState("");
  const [cFullName, setCFullName] = useState("");
  const [cOrg, setCOrg] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cTags, setCTags] = useState<string[]>([]);
  const [cCustomTag, setCCustomTag] = useState("");
  const [cSubscribed, setCSubscribed] = useState(true);
  const [cNotes, setCNotes] = useState("");
  const [savingContact, setSavingContact] = useState(false);

  // Bulk Import Modal State
  const [bulkText, setBulkText] = useState("");
  const [bulkDefaultTags, setBulkDefaultTags] = useState<string[]>([
    "Akademisyenler",
  ]);
  const [bulkCustomTag, setBulkCustomTag] = useState("");
  const [importingBulk, setImportingBulk] = useState(false);

  // Save/Edit Template Modal State
  const [editingTemplate, setEditingTemplate] =
    useState<MailTemplateRecord | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState("duyuru");
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Campaign History Filter & Delivery Report Modal
  const [campaignFilter, setCampaignFilter] = useState<
    "all" | "draft" | "sent" | "issues"
  >("all");
  const [inspectedCampaign, setInspectedCampaign] =
    useState<MailCampaignRecord | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/mail/contacts").then((r) => r.json()),
      fetch("/api/mail/templates").then((r) => r.json()),
      fetch("/api/mail/campaigns").then((r) => r.json()),
    ])
      .then(([contactsData, templatesData, campaignsData]) => {
        if (!active) return;
        if (Array.isArray(contactsData?.contacts)) {
          setContacts(contactsData.contacts);
        }
        if (contactsData?.smtp) {
          setSmtpStatus(contactsData.smtp);
          setTestEmailAddress(
            contactsData.smtp.user || contactsData.smtp.fromEmail || ""
          );
        }
        if (Array.isArray(templatesData?.templates)) {
          setTemplates(templatesData.templates);
        }
        if (Array.isArray(campaignsData?.campaigns)) {
          setCampaigns(campaignsData.campaigns);
        }
      })
      .catch(() => {
        if (active) {
          setNotice({
            type: "error",
            text: "E-posta verileri yüklenirken bağlantı hatası oluştu.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Compute all available segments (preset + custom tags in contacts) with active counts
  const allSegments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const preset of DEFAULT_MAIL_SEGMENTS) {
      counts.set(preset, 0);
    }
    for (const c of contacts) {
      for (const tag of c.tags) {
        if (!counts.has(tag)) {
          counts.set(tag, 0);
        }
        if (c.subscribed) {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries()).map(([tag, activeCount]) => ({
      tag,
      activeCount,
    }));
  }, [contacts]);

  const activeSubscribers = useMemo(
    () => contacts.filter((c) => c.subscribed),
    [contacts]
  );

  const parsedExtraEmails = useMemo(() => {
    if (!extraEmailsInput.trim()) return [];
    const parts = extraEmailsInput
      .split(/[\n,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => EMAIL_REGEX.test(s));
    return Array.from(new Set(parts));
  }, [extraEmailsInput]);

  // Exact resolved recipients for current composer selection
  const resolvedRecipients = useMemo(() => {
    const map = new Map<
      string,
      { email: string; fullName?: string; organization?: string; title?: string }
    >();

    if (selectionMode === "all") {
      for (const c of activeSubscribers) {
        map.set(c.email.toLowerCase(), {
          email: c.email,
          fullName: c.fullName,
          organization: c.organization,
          title: c.title,
        });
      }
    } else if (selectionMode === "tags") {
      const selectedLower = new Set(
        targetTags.map((t) => t.toLocaleLowerCase("tr-TR"))
      );
      for (const c of activeSubscribers) {
        if (
          c.tags.some((t) => selectedLower.has(t.toLocaleLowerCase("tr-TR")))
        ) {
          map.set(c.email.toLowerCase(), {
            email: c.email,
            fullName: c.fullName,
            organization: c.organization,
            title: c.title,
          });
        }
      }
    } else if (selectionMode === "manual") {
      const idSet = new Set(targetContactIds);
      for (const c of activeSubscribers) {
        if (idSet.has(c.id)) {
          map.set(c.email.toLowerCase(), {
            email: c.email,
            fullName: c.fullName,
            organization: c.organization,
            title: c.title,
          });
        }
      }
    }

    for (const extra of parsedExtraEmails) {
      if (!map.has(extra)) {
        map.set(extra, { email: extra });
      }
    }

    return Array.from(map.values());
  }, [
    activeSubscribers,
    selectionMode,
    targetTags,
    targetContactIds,
    parsedExtraEmails,
  ]);

  // Live sample recipient for realistic personalization preview
  const sampleRecipient = useMemo(() => {
    const firstWithInfo = resolvedRecipients.find((r) => r.fullName);
    if (firstWithInfo) return firstWithInfo;
    return {
      email: "ornek.paydas@gantep.edu.tr",
      fullName: "Ahmet Yılmaz",
      title: "Prof. Dr.",
      organization: "Gaziantep Üniversitesi Mühendislik Fakültesi",
    };
  }, [resolvedRecipients]);

  const previewHtml = useMemo(() => {
    return renderCorporateEmailHtml({
      subject,
      preheader,
      theme,
      eyebrow,
      heading,
      body,
      ctaLabel,
      ctaUrl,
      footerNote,
      unsubscribeUrl: "#abonelikten-ayril-onizleme",
      recipient: sampleRecipient,
    });
  }, [
    subject,
    preheader,
    theme,
    eyebrow,
    heading,
    body,
    ctaLabel,
    ctaUrl,
    footerNote,
    sampleRecipient,
  ]);

  // Filtered Contacts in Directory Tab
  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLocaleLowerCase("tr-TR");
    return contacts.filter((c) => {
      if (contactSegmentFilter === "__UNSUBSCRIBED__") {
        if (c.subscribed) return false;
      } else if (contactSegmentFilter !== "__ALL__") {
        const matchTag = c.tags.some(
          (t) =>
            t.toLocaleLowerCase("tr-TR") ===
            contactSegmentFilter.toLocaleLowerCase("tr-TR")
        );
        if (!matchTag) return false;
      }

      if (!q) return true;
      return (
        c.email.toLocaleLowerCase("tr-TR").includes(q) ||
        c.fullName.toLocaleLowerCase("tr-TR").includes(q) ||
        c.organization.toLocaleLowerCase("tr-TR").includes(q) ||
        c.title.toLocaleLowerCase("tr-TR").includes(q) ||
        c.tags.some((t) => t.toLocaleLowerCase("tr-TR").includes(q))
      );
    });
  }, [contacts, contactSearch, contactSegmentFilter]);

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((cmp) => {
      if (campaignFilter === "draft") return cmp.status === "draft";
      if (campaignFilter === "sent") return cmp.status === "sent";
      if (campaignFilter === "issues") {
        return cmp.status === "partial" || cmp.status === "failed";
      }
      return true;
    });
  }, [campaigns, campaignFilter]);

  // Toolbar helpers for rich text & merge variables
  const insertIntoBody = (prefix: string, suffix = "", placeholder = "") => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const next =
      body.slice(0, start) + prefix + selected + suffix + body.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length + selected.length + suffix.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const applyTemplateToComposer = (tpl: MailTemplateRecord) => {
    setSubject(tpl.subject);
    setPreheader(tpl.preheader);
    setTheme(tpl.theme);
    setEyebrow(tpl.eyebrow);
    setHeading(tpl.heading);
    setBody(tpl.body);
    setCtaLabel(tpl.ctaLabel);
    setCtaUrl(tpl.ctaUrl);
    setFooterNote(tpl.footerNote);
    setActiveTab("compose");
    setNotice({
      type: "success",
      text: `"${tpl.name}" şablonu editöre yüklendi.`,
    });
  };

  const loadCampaignToComposer = (
    cmp: MailCampaignRecord,
    asCopy = false
  ) => {
    setEditingCampaignId(asCopy ? null : cmp.id);
    setCampaignName(asCopy ? `${cmp.name} (Kopya)` : cmp.name);
    setSubject(cmp.subject);
    setPreheader(cmp.preheader);
    setTheme(cmp.theme);
    setEyebrow(cmp.eyebrow);
    setHeading(cmp.heading);
    setBody(cmp.body);
    setCtaLabel(cmp.ctaLabel);
    setCtaUrl(cmp.ctaUrl);
    setFooterNote(cmp.footerNote);
    setSelectionMode(cmp.selectionMode);
    setTargetTags(cmp.targetTags);
    setTargetContactIds(cmp.targetContactIds);
    setExtraEmailsInput(cmp.extraEmails.join(", "));
    setAttachments(Array.isArray(cmp.attachments) ? cmp.attachments : []);
    setActiveTab("compose");
    setNotice({
      type: "success",
      text: asCopy
        ? "Kampanya kopyası yeni taslak olarak açıldı."
        : `"${cmp.name}" taslağı düzenleme için açıldı.`,
    });
  };

  const resetComposer = () => {
    setEditingCampaignId(null);
    setCampaignName("");
    setSubject("");
    setPreheader("");
    setEyebrow("KURUMSAL DUYURU");
    setHeading("");
    setBody("Sayın {{ad}},\n\n");
    setCtaLabel("");
    setCtaUrl("");
    setAttachments([]);
    setNotice(null);
  };

  const totalAttachmentBytes = useMemo(
    () => attachments.reduce((sum, item) => sum + (item.size || 0), 0),
    [attachments]
  );

  const uploadAttachmentFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const incomingBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalAttachmentBytes + incomingBytes > MAX_TOTAL_ATTACHMENTS_BYTES) {
      setNotice({
        type: "error",
        text: "Kurumsal e-posta sunucularının iletim sınırı nedeniyle toplam ek dosya boyutu 20 MB'ı aşmamalıdır.",
      });
      return;
    }

    setUploadingAttachments(true);
    setNotice(null);
    try {
      const formData = new FormData();
      for (const f of files) {
        formData.append("files", f);
      }

      const res = await fetch("/api/mail/attachments", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Ek dosya yüklenemedi.");
      }

      if (Array.isArray(data.attachments)) {
        setAttachments((prev) => [...prev, ...data.attachments]);
      }
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error ? err.message : "Ek dosya yükleme hatası.",
      });
    } finally {
      setUploadingAttachments(false);
    }
  };

  const removeAttachment = (attId: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== attId));
  };

  const handleGenerateDraftText = async () => {
    if (!helperTopic.trim() && !helperDetails.trim()) {
      setNotice({
        type: "error",
        text: "Metin oluşturmak için konu veya kısa not girin.",
      });
      return;
    }
    setGeneratingDraft(true);
    setNotice(null);
    try {
      const res = await fetch("/api/mail/ai-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: helperTopic.trim(),
          audience: helperAudience.trim(),
          details: helperDetails.trim(),
          includeEnglish: helperEnglish,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Metin oluşturulamadı.");
      }
      if (data.subject) setSubject(data.subject);
      if (data.preheader) setPreheader(data.preheader);
      if (data.eyebrow) setEyebrow(data.eyebrow);
      if (data.heading) setHeading(data.heading);
      if (data.body) setBody(data.body);
      if (data.ctaLabel) setCtaLabel(data.ctaLabel);
      setShowDraftHelper(false);
      setNotice({
        type: "success",
        text: "Kurumsal e-posta metni oluşturuldu. Göndermeden önce alanları dilediğiniz gibi düzenleyebilirsiniz.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Metin üretim hatası.",
      });
    } finally {
      setGeneratingDraft(false);
    }
  };

  const persistCampaignDraft = async (
    silent = false
  ): Promise<MailCampaignRecord | null> => {
    if (!subject.trim() || !body.trim()) {
      setNotice({
        type: "error",
        text: "Lütfen en azından e-posta konusunu ve gövde metnini doldurun.",
      });
      return null;
    }

    setSavingDraft(true);
    if (!silent) setNotice(null);

    try {
      const payload = {
        name: campaignName.trim() || subject.trim(),
        subject: subject.trim(),
        preheader: preheader.trim(),
        theme,
        eyebrow: eyebrow.trim(),
        heading: heading.trim() || subject.trim(),
        body,
        ctaLabel: ctaLabel.trim(),
        ctaUrl: ctaUrl.trim(),
        footerNote: footerNote.trim(),
        selectionMode,
        targetTags,
        targetContactIds,
        extraEmails: parsedExtraEmails,
        attachments,
      };

      const url = editingCampaignId
        ? `/api/mail/campaigns/${editingCampaignId}`
        : "/api/mail/campaigns";
      const method = editingCampaignId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Taslak kaydedilemedi.");
      }

      const saved: MailCampaignRecord = data.campaign;
      setEditingCampaignId(saved.id);
      setCampaigns((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists
          ? prev.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev];
      });

      if (!silent) {
        setNotice({
          type: "success",
          text: "Kampanya taslağı kaydedildi.",
        });
      }
      return saved;
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Taslak kayıt hatası.",
      });
      return null;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSendPreviewTest = async () => {
    const targetEmail = testEmailAddress.trim();
    if (!EMAIL_REGEX.test(targetEmail)) {
      setNotice({
        type: "error",
        text: "Test göndermek için geçerli bir alıcı e-posta adresi girin.",
      });
      return;
    }
    const saved = await persistCampaignDraft(true);
    if (!saved) return;

    setSendingTest(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/mail/campaigns/${saved.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "test", testEmail: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Test e-postası gönderilemedi.");
      }
      setNotice({ type: "success", text: data.message });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Test gönderim hatası.",
      });
    } finally {
      setSendingTest(false);
    }
  };

  const openConfirmSendDialog = () => {
    if (!smtpStatus?.configured) {
      setNotice({
        type: "error",
        text: "Toplu gönderim yapmadan önce Bağlantılar & Ayarlar ekranından kurumsal e-posta (SMTP) hesabınızı bağlayın.",
      });
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setNotice({
        type: "error",
        text: "E-posta konusu ve içeriği boş bırakılamaz.",
      });
      return;
    }
    if (resolvedRecipients.length === 0) {
      setNotice({
        type: "error",
        text: "Gönderilecek en az 1 aktif alıcı veya grup seçmelisiniz.",
      });
      return;
    }
    confirmSendDialogRef.current?.showModal();
  };

  const executeBulkSend = async () => {
    confirmSendDialogRef.current?.close();
    const saved = await persistCampaignDraft(true);
    if (!saved) return;

    setSendingBulk(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/mail/campaigns/${saved.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "send" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Toplu gönderim başarısız oldu.");
      }

      const updated: MailCampaignRecord = data.campaign;
      setCampaigns((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setEditingCampaignId(null);
      setActiveTab("campaigns");
      setNotice({
        type: updated.failedCount > 0 ? "error" : "success",
        text:
          updated.failedCount === 0
            ? `Kampanya başarıyla tamamlandı: ${updated.sentCount}/${updated.totalRecipients} alıcıya iletildi.`
            : `Gönderim tamamlandı: ${updated.sentCount} başarılı, ${updated.failedCount} başarısız. Detayları Gönderim Raporu'ndan inceleyip başarısız alıcıları tekrar deneyebilirsiniz.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Gönderim hatası.",
      });
    } finally {
      setSendingBulk(false);
    }
  };

  const handleRetryFailed = async (cmpId: string) => {
    setRetryingCampaignId(cmpId);
    setNotice(null);
    try {
      const res = await fetch(`/api/mail/campaigns/${cmpId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "retry_failed" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Tekrar gönderim başarısız oldu.");
      }
      const updated: MailCampaignRecord = data.campaign;
      setCampaigns((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (inspectedCampaign?.id === updated.id) {
        setInspectedCampaign(updated);
      }
      setNotice({
        type: updated.failedCount === 0 ? "success" : "error",
        text: `Tekrar deneme tamamlandı: Toplam ${updated.sentCount} başarılı, ${updated.failedCount} hatalı.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Tekrar deneme hatası.",
      });
    } finally {
      setRetryingCampaignId(null);
    }
  };

  const handleDeleteCampaign = async (cmpId: string) => {
    const res = await fetch(`/api/mail/campaigns/${cmpId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setCampaigns((prev) => prev.filter((c) => c.id !== cmpId));
      if (editingCampaignId === cmpId) setEditingCampaignId(null);
    }
  };

  // Contact Modal Helpers
  const openAddContactModal = () => {
    setEditingContact(null);
    setCEmail("");
    setCFullName("");
    setCOrg("");
    setCTitle("");
    setCTags(["Akademisyenler"]);
    setCCustomTag("");
    setCSubscribed(true);
    setCNotes("");
    contactDialogRef.current?.showModal();
  };

  const openEditContactModal = (contact: MailContactRecord) => {
    setEditingContact(contact);
    setCEmail(contact.email);
    setCFullName(contact.fullName);
    setCOrg(contact.organization);
    setCTitle(contact.title);
    setCTags(contact.tags);
    setCCustomTag("");
    setCSubscribed(contact.subscribed);
    setCNotes(contact.notes);
    contactDialogRef.current?.showModal();
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setNotice(null);
    try {
      const mergedTags = cCustomTag.trim()
        ? Array.from(new Set([...cTags, cCustomTag.trim()]))
        : cTags;

      const url = editingContact
        ? `/api/mail/contacts/${editingContact.id}`
        : "/api/mail/contacts";
      const method = editingContact ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cEmail.trim(),
          fullName: cFullName.trim(),
          organization: cOrg.trim(),
          title: cTitle.trim(),
          tags: mergedTags,
          subscribed: cSubscribed,
          notes: cNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Alıcı kaydedilemedi.");
      }

      const saved: MailContactRecord = data.contact;
      setContacts((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...prev];
      });
      contactDialogRef.current?.close();
      setNotice({
        type: "success",
        text: editingContact
          ? "Alıcı bilgileri güncellendi."
          : "Alıcı rehbere eklendi.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Kayıt hatası.",
      });
    } finally {
      setSavingContact(false);
    }
  };

  const handleBulkImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) return;
    setImportingBulk(true);
    setNotice(null);
    try {
      const defaultTags = bulkCustomTag.trim()
        ? Array.from(new Set([...bulkDefaultTags, bulkCustomTag.trim()]))
        : bulkDefaultTags;

      const res = await fetch("/api/mail/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bulkText,
          defaultTags,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Toplu aktarım başarısız oldu.");
      }
      if (Array.isArray(data.contacts)) {
        setContacts(data.contacts);
      }
      setBulkText("");
      setBulkCustomTag("");
      bulkImportDialogRef.current?.close();
      setNotice({
        type: "success",
        text: `Toplu aktarım tamamlandı: ${data.importedCount} yeni alıcı eklendi, ${data.updatedCount} mevcut kayıt güncellendi.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "İçe aktarma hatası.",
      });
    } finally {
      setImportingBulk(false);
    }
  };

  const handleCsvFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBulkText((prev) => (prev ? `${prev}\n${text}` : text));
    e.target.value = "";
  };

  const handleExportContactsCsv = () => {
    const header = "Ad Soyad,E-Posta,Kurum,Unvan,Gruplar,Durum";
    const rows = filteredContacts.map((c) => {
      const esc = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;
      return [
        esc(c.fullName),
        esc(c.email),
        esc(c.organization),
        esc(c.title),
        esc(c.tags.join(" | ")),
        esc(c.subscribed ? "Aktif" : "Ayrıldı"),
      ].join(",");
    });
    const csv = `\uFEFF${[header, ...rows].join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `target-tto-alicilar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkContactTagApply = async () => {
    const tag = bulkTagToAdd.trim();
    if (!tag || selectedContactRows.length === 0) return;
    const res = await fetch("/api/mail/contacts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ids: selectedContactRows,
        addTags: [tag],
      }),
    });
    const data = await res.json();
    if (res.ok && Array.isArray(data.contacts)) {
      setContacts(data.contacts);
      setBulkTagToAdd("");
      setNotice({
        type: "success",
        text: `${selectedContactRows.length} kişiye "${tag}" grup etiketi eklendi.`,
      });
    }
  };

  const handleBulkDeleteContacts = async () => {
    if (selectedContactRows.length === 0) return;
    const res = await fetch("/api/mail/contacts", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedContactRows }),
    });
    if (res.ok) {
      const removed = new Set(selectedContactRows);
      setContacts((prev) => prev.filter((c) => !removed.has(c.id)));
      setSelectedContactRows([]);
      setNotice({
        type: "success",
        text: "Seçili alıcılar rehberden silindi.",
      });
    }
  };

  // Save current composer content as Reusable Template
  const openSaveAsTemplateModal = (existing?: MailTemplateRecord) => {
    if (existing) {
      setEditingTemplate(existing);
      setTplName(existing.name);
      setTplCategory(existing.category);
      setSubject(existing.subject);
      setPreheader(existing.preheader);
      setTheme(existing.theme);
      setEyebrow(existing.eyebrow);
      setHeading(existing.heading);
      setBody(existing.body);
      setCtaLabel(existing.ctaLabel);
      setCtaUrl(existing.ctaUrl);
      setFooterNote(existing.footerNote);
    } else {
      setEditingTemplate(null);
      setTplName(subject.slice(0, 50) || "Yeni Kurumsal Şablon");
      setTplCategory("duyuru");
    }
    templateDialogRef.current?.showModal();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !subject.trim() || !body.trim()) return;
    setSavingTemplate(true);
    try {
      const url = editingTemplate
        ? `/api/mail/templates/${editingTemplate.id}`
        : "/api/mail/templates";
      const method = editingTemplate ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tplName.trim(),
          category: tplCategory,
          subject: subject.trim(),
          preheader: preheader.trim(),
          theme,
          eyebrow: eyebrow.trim(),
          heading: heading.trim() || subject.trim(),
          body,
          ctaLabel: ctaLabel.trim(),
          ctaUrl: ctaUrl.trim(),
          footerNote: footerNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Şablon kaydedilemedi.");
      }
      const saved: MailTemplateRecord = data.template;
      setTemplates((prev) => {
        const exists = prev.some((t) => t.id === saved.id);
        return exists
          ? prev.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...prev];
      });
      templateDialogRef.current?.close();
      setNotice({
        type: "success",
        text: editingTemplate
          ? "Şablon güncellendi."
          : "Hazır e-posta şablonlarına kaydedildi.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Şablon kayıt hatası.",
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (tplId: string) => {
    const res = await fetch(`/api/mail/templates/${tplId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== tplId));
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2.5 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Kurumsal e-posta modülü yükleniyor…</span>
      </div>
    );
  }

  const draftCampaignCount = campaigns.filter(
    (c) => c.status === "draft"
  ).length;

  return (
    <div className="space-y-5">
      {/* Top Header & SMTP Status Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Kurumsal Toplu E-Posta
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Paydaş gruplarını sınıflandırın, kurumsal şablonlarla kişiselleştirilmiş
            duyuru ve bülten gönderin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {smtpStatus?.configured ? (
            <Link
              href="/settings#smtp-settings"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium no-underline hover:bg-emerald-100/70 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Gönderici: {smtpStatus.fromEmail || smtpStatus.user}
              </span>
            </Link>
          ) : (
            <Link
              href="/settings#smtp-settings"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium no-underline hover:bg-amber-100/80 transition-colors"
            >
              <SlidersHorizontal
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>Kurumsal E-Posta (SMTP) Bağla →</span>
            </Link>
          )}
        </div>
      </div>

      {!smtpStatus?.configured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
            <AlertTriangle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Gönderim için E-Posta Sunucusu (Google Workspace / Outlook / SMTP)
                Henüz Bağlanmadı
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Alıcı listelerinizi ve kampanya taslaklarınızı hemen hazırlayabilirsiniz.
                Gönderim başlatmak için Ayarlar ekranından kurumsal e-posta hesabınızı
                kaydedin.
              </p>
            </div>
          </div>
          <Link
            href="/settings#smtp-settings"
            className="inline-flex items-center justify-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs font-medium no-underline shrink-0 self-start sm:self-center"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>E-Posta Ayarlarını Aç</span>
          </Link>
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-start justify-between gap-3 ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Bildirimi kapat"
            className="text-current opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Accessible Single-Row Scrollable Tablist (Modern Web Guidance) */}
      <div className="border-b border-slate-200">
        <div
          role="tablist"
          aria-label="Toplu e-posta yönetimi bölümleri"
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar"
        >
          {[
            {
              id: "compose" as ActiveTab,
              label: editingCampaignId
                ? "Kampanya Düzenle"
                : "Kampanya Oluştur",
              icon: Send,
            },
            {
              id: "campaigns" as ActiveTab,
              label: "Taslaklar & Geçmiş",
              icon: Mail,
              count: campaigns.length,
              highlight: draftCampaignCount > 0,
            },
            {
              id: "contacts" as ActiveTab,
              label: "Alıcı Rehberi & Gruplar",
              icon: Users,
              count: activeSubscribers.length,
            },
            {
              id: "templates" as ActiveTab,
              label: "Hazır Şablonlar",
              icon: BookTemplate,
              count: templates.length,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-none inline-flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  selected
                    ? "text-[#14284B]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-semibold ${
                      selected
                        ? "bg-[#14284B] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: COMPOSE & LIVE HTML EMAIL PREVIEW                              */}
      {/* ===================================================================== */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-compose`}
        hidden={activeTab !== "compose"}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Recipient Targeting + Email Editor */}
          <div className="lg:col-span-7 space-y-5">
            {/* Quick Template Bar & Smart Text Generator */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Hızlı Başlangıç
                  </span>
                  {editingCampaignId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 text-[11px] font-medium">
                      Kayıtlı Taslak Düzenleniyor
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDraftHelper((v) => !v)}
                    className="inline-flex items-center gap-1.5 min-h-8 px-3 rounded-xl bg-[#14284B]/8 hover:bg-[#14284B]/14 text-[#14284B] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Metin Oluştur</span>
                  </button>

                  <button
                    type="button"
                    onClick={resetComposer}
                    className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 cursor-pointer"
                  >
                    <span>Temizle</span>
                  </button>
                </div>
              </div>

              {/* Template Quick Pills */}
              {templates.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplateToComposer(tpl)}
                      className="flex-none inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-[#14284B]/40 text-xs font-medium text-slate-700 transition-all cursor-pointer"
                    >
                      <BookTemplate
                        className="w-3.5 h-3.5 text-[#14284B]"
                        aria-hidden="true"
                      />
                      <span>{tpl.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Collapsible Text Generation Assistant */}
              {showDraftHelper && (
                <div className="rounded-xl border border-[#14284B]/20 bg-slate-50/90 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        E-Posta Konusu / Duyuru Başlığı
                      </label>
                      <input
                        type="text"
                        value={helperTopic}
                        onChange={(e) => setHelperTopic(e.target.value)}
                        placeholder="Örn: TÜBİTAK 1505 Üniversite-Sanayi Çağrısı"
                        className="w-full min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Hedef Paydaş Grubu
                      </label>
                      <input
                        type="text"
                        value={helperAudience}
                        onChange={(e) => setHelperAudience(e.target.value)}
                        placeholder="Örn: Akademisyenler ve Ar-Ge Firmaları"
                        className="w-full min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Vurgulanacak Kısa Notlar (Tarih, yer, kapsam vb.)
                    </label>
                    <textarea
                      rows={2}
                      value={helperDetails}
                      onChange={(e) => setHelperDetails(e.target.value)}
                      placeholder="Kabaca maddeleri yazın; kurumsal hitap ve e-posta düzeni otomatik hazırlanır..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={helperEnglish}
                        onChange={(e) => setHelperEnglish(e.target.checked)}
                        className="accent-[#14284B] w-4 h-4 rounded"
                      />
                      <span>Altına İngilizce (TR + EN) çevirisini de ekle</span>
                    </label>

                    <button
                      type="button"
                      disabled={generatingDraft}
                      onClick={handleGenerateDraftText}
                      className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                    >
                      {generatingDraft ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>E-Posta Taslağını Hazırla</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 1. Recipient Selection & Classification */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                    1. Alıcı Seçimi &amp; Gruplar
                  </h2>
                  <p className="text-xs text-slate-500">
                    Belirli paydaş gruplarına, tüm rehbere veya tek tek seçtiğiniz
                    kişilere gönderin.
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#14284B]/8 text-[#14284B] text-xs font-semibold">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{resolvedRecipients.length} Alıcı Seçili</span>
                </span>
              </div>

              {/* Selection Mode Segmented Switch */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  {
                    id: "tags" as MailSelectionMode,
                    title: "Gruplara Göre Seç",
                    sub: "Kategori / etiket seçimi",
                  },
                  {
                    id: "all" as MailSelectionMode,
                    title: `Tüm Aktif Rehber (${activeSubscribers.length})`,
                    sub: "Kayıtlı tüm aboneler",
                  },
                  {
                    id: "manual" as MailSelectionMode,
                    title: "Kişileri Tek Tek Seç",
                    sub: "Rehberden özel seçim",
                  },
                ].map((opt) => {
                  const active = selectionMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectionMode(opt.id)}
                      className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                        active
                          ? "border-[#14284B] bg-[#14284B]/[0.04] ring-1 ring-[#14284B]"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {opt.sub}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Tag Chips Selector */}
              {selectionMode === "tags" && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      Gönderilecek Paydaş Grupları (Birden fazla seçebilirsiniz)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={openAddContactModal}
                        className="text-xs font-medium text-[#14284B] hover:underline cursor-pointer"
                      >
                        + Kişi Ekle
                      </button>
                      <span className="text-slate-300">·</span>
                      <button
                        type="button"
                        onClick={() => bulkImportDialogRef.current?.showModal()}
                        className="text-xs font-medium text-[#14284B] hover:underline cursor-pointer"
                      >
                        Toplu İçe Aktar
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {allSegments.map(({ tag, activeCount }) => {
                      const checked = targetTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setTargetTags((prev) =>
                              prev.includes(tag)
                                ? prev.filter((t) => t !== tag)
                                : [...prev, tag]
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            checked
                              ? "border-[#14284B] bg-[#14284B] text-white shadow-2xs"
                              : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white"
                          }`}
                        >
                          {checked ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Tag className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                          )}
                          <span>{tag}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[11px] ${
                              checked
                                ? "bg-white/20 text-white"
                                : "bg-slate-200/80 text-slate-600"
                            }`}
                          >
                            {activeCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Manual Contact Checklist */}
              {selectionMode === "manual" && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={manualSearch}
                        onChange={(e) => setManualSearch(e.target.value)}
                        placeholder="Ad, e-posta veya kurum ara..."
                        className="w-full min-h-9 rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTargetContactIds(activeSubscribers.map((c) => c.id))
                      }
                      className="text-xs font-medium text-[#14284B] hover:underline px-2 cursor-pointer"
                    >
                      Tümünü Seç
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetContactIds([])}
                      className="text-xs font-medium text-slate-500 hover:underline px-1 cursor-pointer"
                    >
                      Temizle
                    </button>
                  </div>

                  <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                    {activeSubscribers.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        Rehberde henüz kayıtlı alıcı bulunmuyor.
                      </p>
                    ) : (
                      activeSubscribers
                        .filter((c) => {
                          const q = manualSearch
                            .trim()
                            .toLocaleLowerCase("tr-TR");
                          if (!q) return true;
                          return (
                            c.email.toLocaleLowerCase("tr-TR").includes(q) ||
                            c.fullName.toLocaleLowerCase("tr-TR").includes(q) ||
                            c.organization
                              .toLocaleLowerCase("tr-TR")
                              .includes(q)
                          );
                        })
                        .map((c) => {
                          const checked = targetContactIds.includes(c.id);
                          return (
                            <label
                              key={c.id}
                              className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setTargetContactIds((prev) =>
                                      prev.includes(c.id)
                                        ? prev.filter((id) => id !== c.id)
                                        : [...prev, c.id]
                                    )
                                  }
                                  className="accent-[#14284B] w-4 h-4 rounded shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-slate-900 truncate">
                                    {c.title ? `${c.title} ` : ""}
                                    {c.fullName || c.email}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {c.email}
                                    {c.organization ? ` · ${c.organization}` : ""}
                                  </p>
                                </div>
                              </div>
                              {c.tags[0] && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] shrink-0">
                                  {c.tags[0]}
                                </span>
                              )}
                            </label>
                          );
                        })
                    )}
                  </div>
                </div>
              )}

              {/* Optional One-off Extra Emails */}
              <div>
                <label
                  htmlFor={`${baseId}-extra-emails`}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Ek Alıcı E-Postaları (Opsiyonel — Rehbere eklemeden tek seferlik
                  gönderim için virgülle ayırın)
                </label>
                <input
                  id={`${baseId}-extra-emails`}
                  type="text"
                  value={extraEmailsInput}
                  onChange={(e) => setExtraEmailsInput(e.target.value)}
                  placeholder="Örn: konuk@kurum.gov.tr, paydas@firma.com.tr"
                  className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </section>

            {/* 2. Email Design & Content Editor */}
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                  2. E-Posta Tasarımı &amp; İçeriği
                </h2>
                <p className="text-xs text-slate-500">
                  Tüm kurumsal e-posta istemcileriyle (Outlook, Gmail, Apple Mail)
                  tam uyumlu tasarım.
                </p>
              </div>

              {/* Theme Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {THEME_OPTIONS.map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheme(t.id)}
                      className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                        active
                          ? "border-[#14284B] bg-[#14284B]/[0.04] ring-1 ring-[#14284B]"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">
                        {t.label}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {t.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${baseId}-subject`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    E-Posta Konusu (Subject) *
                  </label>
                  <input
                    id={`${baseId}-subject`}
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Örn: TÜBİTAK 1812 BİGG Girişimcilik Çağrısı Açıldı — TARGET TTO"
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 focus:border-[#14284B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-eyebrow`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Üst Kategori Etiketi
                  </label>
                  <input
                    id={`${baseId}-eyebrow`}
                    type="text"
                    value={eyebrow}
                    onChange={(e) => setEyebrow(e.target.value)}
                    placeholder="Örn: PROJE & FON ÇAĞRISI"
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-preheader`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Gelen Kutusu Önizleme Özeti (Preheader)
                  </label>
                  <input
                    id={`${baseId}-preheader`}
                    type="text"
                    value={preheader}
                    onChange={(e) => setPreheader(e.target.value)}
                    placeholder="Konu satırının yanında görünen kısa özet..."
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${baseId}-heading`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    E-Posta İçi Ana Başlık
                  </label>
                  <input
                    id={`${baseId}-heading`}
                    type="text"
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder="E-posta kartının üst kısmında yer alacak ana başlık..."
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* Body Editor with Formatting & Merge Variable Chips */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`${baseId}-body`}
                    className="text-xs font-medium text-slate-700"
                  >
                    E-Posta İçerik Metni *
                  </label>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => insertIntoBody("**", "**", "kalın metin")}
                      title="Kalın"
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertIntoBody("*", "*", "italik")}
                      title="İtalik"
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertIntoBody("__", "__", "altı çizili")}
                      title="Altı Çizili"
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => insertIntoBody("\n- ", "", "Madde metni")}
                      title="Madde İşareti"
                      className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>

                    <span className="mx-1 h-4 w-px bg-slate-200" />

                    {[
                      { token: "{{ad}}", label: "+ Alıcı Adı" },
                      { token: "{{kurum}}", label: "+ Kurum" },
                      { token: "{{unvan}}", label: "+ Unvan" },
                    ].map((m) => (
                      <button
                        key={m.token}
                        type="button"
                        onClick={() => insertIntoBody(m.token)}
                        className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#14284B]/8 text-[11px] font-medium text-[#14284B] cursor-pointer"
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  ref={bodyTextareaRef}
                  id={`${baseId}-body`}
                  rows={10}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 leading-relaxed focus:border-[#14284B] resize-y"
                />
                <p className="text-[11px] text-slate-400">
                  Kişiselleştirme: <code>{"{{ad}}"}</code> yazdığınız yere her
                  alıcının kendi unvan ve adı (yoksa &ldquo;Değerli
                  Paydaşımız&rdquo;) otomatik yerleştirilir.
                </p>
              </div>

              {/* Optional CTA Button & Footer Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                <div>
                  <label
                    htmlFor={`${baseId}-cta-label`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Yönlendirme Butonu Yazısı (Opsiyonel)
                  </label>
                  <input
                    id={`${baseId}-cta-label`}
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Örn: Başvuru Formunu Aç"
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-cta-url`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Buton Bağlantısı (URL)
                  </label>
                  <input
                    id={`${baseId}-cta-url`}
                    type="url"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="https://target.gantep.edu.tr"
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor={`${baseId}-footer`}
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Alt Bilgi / Birim Notu (Opsiyonel)
                  </label>
                  <input
                    id={`${baseId}-footer`}
                    type="text"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    placeholder="Örn: Proje Destek ve Üniversite-Sanayi İş Birliği Birimi"
                    className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm text-slate-900"
                  />
                </div>
              </div>

              {/* File Attachments (PDF, Word, Excel, Presentation, Images) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Paperclip
                      className="w-3.5 h-3.5 text-[#14284B]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-slate-700">
                      Ek Dosyalar (Opsiyonel — PDF, Word, Excel, Sunum, Görsel)
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {attachments.length > 0
                      ? `${attachments.length} dosya · ${formatFileSize(totalAttachmentBytes)} / 20 MB`
                      : "Maks. 20 MB toplam boyut"}
                  </span>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverAttachments(true);
                  }}
                  onDragLeave={() => setDragOverAttachments(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverAttachments(false);
                    if (e.dataTransfer.files?.length) {
                      uploadAttachmentFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`rounded-xl border border-dashed p-3.5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    dragOverAttachments
                      ? "border-[#14284B] bg-[#14284B]/[0.04]"
                      : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <p className="text-xs text-slate-500">
                    Çağrı rehberi, afiş, başvuru formu veya sunum dosyalarını
                    buraya sürükleyin ya da bilgisayarınızdan seçin.
                  </p>

                  <label
                    className={`inline-flex items-center justify-center gap-1.5 min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#14284B] shrink-0 cursor-pointer ${
                      uploadingAttachments
                        ? "opacity-60 pointer-events-none"
                        : ""
                    }`}
                  >
                    {uploadingAttachments ? (
                      <Loader2
                        className="w-3.5 h-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {uploadingAttachments ? "Yükleniyor…" : "Dosya Ekle"}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.ics,.jpg,.jpeg,.png,.webp"
                      disabled={uploadingAttachments}
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          uploadAttachmentFiles(e.target.files);
                        }
                        e.target.value = "";
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>

                {attachments.length > 0 && (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {attachments.map((att) => (
                      <li
                        key={att.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-[#14284B]/8 text-[#14284B] text-[10px] font-bold tracking-wide shrink-0">
                            {getFileExtBadge(att.originalName)}
                          </span>
                          <div className="min-w-0">
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-xs font-medium text-slate-900 hover:text-[#14284B] hover:underline truncate"
                            >
                              {att.originalName}
                            </a>
                            <p className="text-[11px] text-slate-400">
                              {formatFileSize(att.size)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeAttachment(att.id)}
                          aria-label={`${att.originalName} ekini kaldır`}
                          className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>

          {/* Right 5 Cols: Live Email Preview + Test & Send Controls */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Canlı E-Posta Önizleme
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    Örnek Alıcı: {sampleRecipient.title || ""}{" "}
                    {sampleRecipient.fullName || sampleRecipient.email}
                  </p>
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("desktop")}
                    aria-label="Masaüstü önizleme"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      previewDevice === "desktop"
                        ? "bg-white text-[#14284B] shadow-2xs"
                        : "text-slate-500"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Masaüstü</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice("mobile")}
                    aria-label="Mobil önizleme"
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                      previewDevice === "mobile"
                        ? "bg-white text-[#14284B] shadow-2xs"
                        : "text-slate-500"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobil</span>
                  </button>
                </div>
              </div>

              {/* Simulated Inbox Subject Line Header */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 space-y-0.5">
                <p className="text-[11px] text-slate-500 truncate">
                  <strong className="text-slate-700">Kimden:</strong>{" "}
                  {smtpStatus?.fromName ||
                    "GAÜN TARGET Teknoloji Transfer Ofisi"}{" "}
                  &lt;{smtpStatus?.fromEmail || "target@gantep.edu.tr"}&gt;
                </p>
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {subject || "(Konu satırı boş)"}
                </p>
                {preheader && (
                  <p className="text-[11px] text-slate-500 truncate">
                    {preheader}
                  </p>
                )}
                {attachments.length > 0 && (
                  <p className="text-[11px] text-[#14284B] font-medium truncate pt-0.5 flex items-center gap-1">
                    <Paperclip
                      className="w-3 h-3 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {attachments.length} ek:{" "}
                      {attachments.map((a) => a.originalName).join(", ")}
                    </span>
                  </p>
                )}
              </div>

              {/* Sandboxed Live HTML Email Frame */}
              <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-2 flex justify-center overflow-hidden">
                <iframe
                  title="Kurumsal HTML E-Posta Önizlemesi"
                  sandbox="allow-same-origin"
                  srcDoc={previewHtml}
                  className={`bg-white rounded-lg border border-slate-200/70 transition-all duration-200 ${
                    previewDevice === "mobile"
                      ? "w-[340px] h-[460px]"
                      : "w-full h-[480px]"
                  }`}
                />
              </div>

              {/* Test Email Quick Row */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="block text-xs font-medium text-slate-700">
                  Önce Kendinize Test E-Postası Gönderin
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="email"
                    value={testEmailAddress}
                    onChange={(e) => setTestEmailAddress(e.target.value)}
                    placeholder="ornek@gantep.edu.tr"
                    className="flex-1 min-w-0 min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={sendingTest || savingDraft}
                    onClick={handleSendPreviewTest}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 shrink-0 cursor-pointer"
                  >
                    {sendingTest ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>Test Gönder</span>
                  </button>
                </div>
              </div>

              {/* Primary Save Draft / Save Template / Launch Bulk Send Buttons */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={savingDraft || sendingBulk}
                    onClick={() => persistCampaignDraft(false)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    {savingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Taslak Kaydet</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openSaveAsTemplateModal()}
                    className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <BookTemplate className="w-3.5 h-3.5" />
                    <span>Şablon Yap</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={sendingBulk}
                  onClick={openConfirmSendDialog}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-sm font-semibold shadow-2xs transition-colors cursor-pointer"
                >
                  {sendingBulk ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>E-Postalar Gönderiliyor…</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>
                        Toplu Gönderimi Başlat ({resolvedRecipients.length}{" "}
                        Alıcı)
                      </span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 2: CAMPAIGN DRAFTS & DELIVERY HISTORY                             */}
      {/* ===================================================================== */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-campaigns`}
        hidden={activeTab !== "campaigns"}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all" as const, label: "Tümü" },
                { id: "draft" as const, label: "Taslaklar" },
                { id: "sent" as const, label: "Gönderilenler" },
                { id: "issues" as const, label: "Kısmi / Hatalı" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCampaignFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    campaignFilter === f.id
                      ? "bg-[#14284B] text-white border-[#14284B]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                resetComposer();
                setActiveTab("compose");
              }}
              className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Yeni Kampanya</span>
            </button>
          </div>

          {filteredCampaigns.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
              <Mail
                className="w-8 h-8 text-slate-300 mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-800">
                Henüz kayıtlı kampanya veya taslak bulunmuyor
              </p>
              <p className="text-xs text-slate-500">
                Kampanya Oluştur sekmesinden yeni bir duyuru hazırlayıp taslak
                olarak saklayabilir veya hemen gönderebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredCampaigns.map((cmp) => {
                const statusMeta = CAMPAIGN_STATUS_META[cmp.status];
                return (
                  <article
                    key={cmp.id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(
                            cmp.sentAt || cmp.updatedAt
                          ).toLocaleString("tr-TR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {cmp.targetTags.length > 0 && (
                          <span className="text-[11px] text-slate-500">
                            · Gruplar: {cmp.targetTags.join(", ")}
                          </span>
                        )}
                        {cmp.attachments?.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14284B]">
                            · <Paperclip className="w-3 h-3" aria-hidden="true" />
                            <span>{cmp.attachments.length} Ek</span>
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                        {cmp.subject}
                      </h3>

                      {cmp.status !== "draft" ? (
                        <p className="text-xs text-slate-600">
                          Toplam <strong>{cmp.totalRecipients}</strong> alıcı ·{" "}
                          <span className="text-emerald-700 font-medium">
                            {cmp.sentCount} iletildi
                          </span>
                          {cmp.failedCount > 0 && (
                            <>
                              {" "}
                              ·{" "}
                              <span className="text-red-700 font-medium">
                                {cmp.failedCount} başarısız
                              </span>
                            </>
                          )}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 line-clamp-1">
                          {cmp.heading}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {cmp.status === "draft" ? (
                        <button
                          type="button"
                          onClick={() => loadCampaignToComposer(cmp, false)}
                          className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Düzenle &amp; Gönder</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectedCampaign(cmp);
                              reportDialogRef.current?.showModal();
                            }}
                            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Gönderim Raporu</span>
                          </button>

                          {cmp.failedCount > 0 && (
                            <button
                              type="button"
                              disabled={retryingCampaignId === cmp.id}
                              onClick={() => handleRetryFailed(cmp.id)}
                              className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 cursor-pointer"
                            >
                              {retryingCampaignId === cmp.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                              )}
                              <span>Başarısızları Tekrar Dene</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => loadCampaignToComposer(cmp, true)}
                            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Kopyala</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteCampaign(cmp.id)}
                        aria-label="Kampanyayı sil"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 3: CONTACTS DIRECTORY & SEGMENTATION                              */}
      {/* ===================================================================== */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-contacts`}
        hidden={activeTab !== "contacts"}
      >
        <div className="space-y-4">
          {/* Top Action & Search Toolbar */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Ad, e-posta, kurum, unvan veya grup ara..."
                  className="w-full min-h-10 rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3.5 text-xs sm:text-sm text-slate-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={openAddContactModal}
                  className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] text-white text-xs font-semibold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Yeni Alıcı Ekle</span>
                </button>

                <button
                  type="button"
                  onClick={() => bulkImportDialogRef.current?.showModal()}
                  className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Toplu İçe Aktar (Excel / CSV)</span>
                </button>

                {contacts.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportContactsCsv}
                    className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV İndir</span>
                  </button>
                )}
              </div>
            </div>

            {/* Segment / Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setContactSegmentFilter("__ALL__")}
                className={`flex-none px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  contactSegmentFilter === "__ALL__"
                    ? "bg-[#14284B] text-white border-[#14284B]"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white"
                }`}
              >
                Tümü ({contacts.length})
              </button>

              {allSegments.map(({ tag, activeCount }) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setContactSegmentFilter(tag)}
                  className={`flex-none px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    contactSegmentFilter === tag
                      ? "bg-[#14284B] text-white border-[#14284B]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-white"
                  }`}
                >
                  {tag} ({activeCount})
                </button>
              ))}

              <button
                type="button"
                onClick={() => setContactSegmentFilter("__UNSUBSCRIBED__")}
                className={`flex-none px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  contactSegmentFilter === "__UNSUBSCRIBED__"
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-white"
                }`}
              >
                Ayrılanlar ({contacts.filter((c) => !c.subscribed).length})
              </button>
            </div>

            {/* Bulk Selection Action Bar */}
            {selectedContactRows.length > 0 && (
              <div className="rounded-xl border border-[#14284B]/20 bg-[#14284B]/[0.03] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#14284B]">
                  {selectedContactRows.length} kişi seçildi
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list={`${baseId}-segment-suggestions`}
                      value={bulkTagToAdd}
                      onChange={(e) => setBulkTagToAdd(e.target.value)}
                      placeholder="Grup etiketi ekle..."
                      className="min-h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 w-38"
                    />
                    <datalist id={`${baseId}-segment-suggestions`}>
                      {allSegments.map((s) => (
                        <option key={s.tag} value={s.tag} />
                      ))}
                    </datalist>
                    <button
                      type="button"
                      onClick={handleBulkContactTagApply}
                      className="min-h-8 px-2.5 rounded-lg bg-[#14284B] text-white text-xs font-medium cursor-pointer"
                    >
                      Gruba Ekle
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode("manual");
                      setTargetContactIds(selectedContactRows);
                      setActiveTab("compose");
                    }}
                    className="min-h-8 px-2.5 rounded-lg border border-[#14284B]/30 bg-white text-[#14284B] text-xs font-semibold cursor-pointer"
                  >
                    Seçilenlere Mail Hazırla
                  </button>

                  <button
                    type="button"
                    onClick={handleBulkDeleteContacts}
                    className="min-h-8 px-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-medium cursor-pointer"
                  >
                    Sil
                  </button>
                </div>
              </div>
            )}

            {/* Semantic Responsive Data Table (Modern Web Guidance) */}
            {filteredContacts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center space-y-2.5">
                <FileSpreadsheet
                  className="w-8 h-8 text-slate-300 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-slate-800">
                  Bu görünümde kayıtlı alıcı bulunamadı
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Excel tablonuzdan veya e-posta listenizden kopyala-yapıştır
                  yaparak yüzlerce paydaşı gruplarıyla birlikte tek seferde
                  aktarabilirsiniz.
                </p>
                <button
                  type="button"
                  onClick={() => bulkImportDialogRef.current?.showModal()}
                  className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Toplu Alıcı İçe Aktar</span>
                </button>
              </div>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={`${baseId}-contacts-caption`}
                className="resp-table-region rounded-xl border border-slate-200"
              >
                <table className="resp-table text-left text-xs">
                  <caption
                    id={`${baseId}-contacts-caption`}
                    className="sr-only"
                  >
                    Kurumsal e-posta alıcı rehberi
                  </caption>
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[11px]">
                    <tr>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 w-9"
                      >
                        <input
                          type="checkbox"
                          aria-label="Listedeki tüm alıcıları seç"
                          checked={
                            filteredContacts.length > 0 &&
                            filteredContacts.every((c) =>
                              selectedContactRows.includes(c.id)
                            )
                          }
                          onChange={(e) =>
                            setSelectedContactRows(
                              e.target.checked
                                ? filteredContacts.map((c) => c.id)
                                : []
                            )
                          }
                          className="accent-[#14284B] w-4 h-4 rounded"
                        />
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 font-semibold"
                      >
                        Alıcı &amp; E-Posta
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 font-semibold"
                      >
                        Kurum / Görev
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 font-semibold"
                      >
                        Gruplar
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 font-semibold"
                      >
                        Durum
                      </th>
                      <th
                        scope="col"
                        className="py-2.5 px-3 border-b border-slate-200 text-right font-semibold"
                      >
                        İşlem
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredContacts.map((contact) => {
                      const rowSelected = selectedContactRows.includes(
                        contact.id
                      );
                      return (
                        <tr
                          key={contact.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-2.5 px-3 align-middle">
                            <input
                              type="checkbox"
                              aria-label={`${contact.email} seç`}
                              checked={rowSelected}
                              onChange={() =>
                                setSelectedContactRows((prev) =>
                                  prev.includes(contact.id)
                                    ? prev.filter((id) => id !== contact.id)
                                    : [...prev, contact.id]
                                )
                              }
                              className="accent-[#14284B] w-4 h-4 rounded"
                            />
                          </td>
                          <th
                            scope="row"
                            className="py-2.5 px-3 font-medium text-slate-900 align-middle"
                          >
                            <div className="font-semibold text-slate-900">
                              {contact.title ? `${contact.title} ` : ""}
                              {contact.fullName || "—"}
                            </div>
                            <div className="text-[11px] font-normal text-slate-500">
                              {contact.email}
                            </div>
                          </th>
                          <td
                            data-label="Kurum"
                            className="py-2.5 px-3 text-slate-600 align-middle"
                          >
                            {contact.organization || "—"}
                          </td>
                          <td
                            data-label="Gruplar"
                            className="py-2.5 px-3 align-middle"
                          >
                            <div className="flex flex-wrap gap-1">
                              {contact.tags.length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                contact.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                                  >
                                    {tag}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                          <td
                            data-label="Durum"
                            className="py-2.5 px-3 align-middle"
                          >
                            {contact.subscribed ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                                Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-medium">
                                Ayrıldı
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right align-middle">
                            <button
                              type="button"
                              onClick={() => openEditContactModal(contact)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-white text-xs font-medium text-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Düzenle</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 4: REUSABLE CORPORATE TEMPLATES                                   */}
      {/* ===================================================================== */}
      <div
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-templates`}
        hidden={activeTab !== "templates"}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-slate-500">
              Sık kullandığınız duyuru, davet ve iş birliği yazılarını şablon
              olarak saklayıp tek tıkla kampanya başlatın.
            </p>
            <button
              type="button"
              onClick={() => openSaveAsTemplateModal()}
              className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Editördeki Metni Şablon Kaydet</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((tpl) => (
              <article
                key={tpl.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#14284B]/8 text-[#14284B] text-[11px] font-semibold">
                      {tpl.eyebrow || tpl.category.toUpperCase()}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {THEME_OPTIONS.find((t) => t.id === tpl.theme)?.label}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900">
                    {tpl.name}
                  </h3>
                  <p className="text-xs font-medium text-slate-700">
                    Konu: {tpl.subject}
                  </p>
                  <p className="text-xs text-slate-500 line-clamp-3 whitespace-pre-line">
                    {tpl.body}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => applyTemplateToComposer(tpl)}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Bu Şablonla Kampanya Hazırla</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openSaveAsTemplateModal(tpl)}
                      className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Düzenle</span>
                    </button>
                    {!tpl.isBuiltin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        aria-label="Şablonu sil"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODAL 1: ADD / EDIT SINGLE CONTACT                                    */}
      {/* ===================================================================== */}
      <dialog
        ref={contactDialogRef}
        aria-labelledby={`${baseId}-contact-modal-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) => handleDialogBackdropClick(e, contactDialogRef.current)}
        className="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2
            id={`${baseId}-contact-modal-title`}
            className="text-base font-semibold text-slate-900"
          >
            {editingContact ? "Alıcı Bilgilerini Düzenle" : "Yeni Alıcı Ekle"}
          </h2>
          <button
            type="button"
            onClick={() => contactDialogRef.current?.close()}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveContact}>
          <div className="p-5 space-y-4 max-h-[calc(92dvh-9rem)] sm:max-h-[72vh] overflow-y-auto overscroll-contain">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                E-Posta Adresi *
              </label>
              <input
                type="email"
                required
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="isim@gantep.edu.tr"
                className="w-full min-h-10 rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unvan
                </label>
                <input
                  type="text"
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  placeholder="Prof. Dr. / Müdür"
                  className="w-full min-h-10 rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ad Soyad
                </label>
                <input
                  type="text"
                  value={cFullName}
                  onChange={(e) => setCFullName(e.target.value)}
                  placeholder="Ahmet Yılmaz"
                  className="w-full min-h-10 rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kurum / Fakülte / Firma
              </label>
              <input
                type="text"
                value={cOrg}
                onChange={(e) => setCOrg(e.target.value)}
                placeholder="Gaziantep Üniversitesi / Teknopark A.Ş."
                className="w-full min-h-10 rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Paydaş Grupları / Sınıflandırma
              </span>
              <div className="flex flex-wrap gap-1.5">
                {allSegments.map(({ tag }) => {
                  const active = cTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setCTags((prev) =>
                          prev.includes(tag)
                            ? prev.filter((t) => t !== tag)
                            : [...prev, tag]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                        active
                          ? "bg-[#14284B] text-white border-[#14284B]"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={cCustomTag}
                onChange={(e) => setCCustomTag(e.target.value)}
                placeholder="Yeni özel grup adı ekle (opsiyonel)..."
                className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={cSubscribed}
                onChange={(e) => setCSubscribed(e.target.checked)}
                className="accent-[#14284B] w-4 h-4 rounded"
              />
              <span>Toplu e-posta gönderimlerine açık (Aktif Abone)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
            <button
              type="button"
              onClick={() => contactDialogRef.current?.close()}
              className="min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={savingContact}
              className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
            >
              {savingContact && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Kaydet</span>
            </button>
          </div>
        </form>
      </dialog>

      {/* ===================================================================== */}
      {/* MODAL 2: BULK CSV / EXCEL IMPORT                                      */}
      {/* ===================================================================== */}
      <dialog
        ref={bulkImportDialogRef}
        aria-labelledby={`${baseId}-bulk-modal-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) =>
          handleDialogBackdropClick(e, bulkImportDialogRef.current)
        }
        className="m-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2
            id={`${baseId}-bulk-modal-title`}
            className="text-base font-semibold text-slate-900"
          >
            Toplu Alıcı İçe Aktar (Excel / CSV / Liste)
          </h2>
          <button
            type="button"
            onClick={() => bulkImportDialogRef.current?.close()}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleBulkImportSubmit}>
          <div className="p-5 space-y-4 max-h-[calc(92dvh-9rem)] sm:max-h-[72vh] overflow-y-auto overscroll-contain">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <span>
                CSV/TXT dosyası seçebilir veya Excel tablosundan kopyaladığınız
                satırları doğrudan aşağıya yapıştırabilirsiniz.
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold text-[#14284B] cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>CSV Dosyası Seç</span>
                <input
                  type="file"
                  accept=".csv,.txt,.tsv"
                  onChange={handleCsvFilePick}
                  className="sr-only"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Alıcı Satırları (Her satırda bir kişi veya virgüllü e-posta
                listesi)
              </label>
              <textarea
                rows={7}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Örnek formatların tamamı otomatik tanınır:\nAhmet Yılmaz, ahmet@gantep.edu.tr, Mühendislik Fakültesi, Akademisyenler\nAyşe Kaya; ayse@firma.com.tr; Sanko Ar-Ge; Sanayi Paydaşları\nmehmet@teknopark.com.tr`}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs font-mono text-slate-900"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Aktarılan Kişilere Atanacak Varsayılan Gruplar
              </span>
              <div className="flex flex-wrap gap-1.5">
                {allSegments.map(({ tag }) => {
                  const active = bulkDefaultTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setBulkDefaultTags((prev) =>
                          prev.includes(tag)
                            ? prev.filter((t) => t !== tag)
                            : [...prev, tag]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer ${
                        active
                          ? "bg-[#14284B] text-white border-[#14284B]"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={bulkCustomTag}
                onChange={(e) => setBulkCustomTag(e.target.value)}
                placeholder="Veya yeni bir grup adı yazın (Örn: BİGG 2027 Başvuruları)..."
                className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
            <button
              type="button"
              onClick={() => bulkImportDialogRef.current?.close()}
              className="min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={importingBulk}
              className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
            >
              {importingBulk && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>Rehbere Aktar</span>
            </button>
          </div>
        </form>
      </dialog>

      {/* ===================================================================== */}
      {/* MODAL 3: SAVE / EDIT REUSABLE TEMPLATE                                */}
      {/* ===================================================================== */}
      <dialog
        ref={templateDialogRef}
        aria-labelledby={`${baseId}-tpl-modal-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) =>
          handleDialogBackdropClick(e, templateDialogRef.current)
        }
        className="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2
            id={`${baseId}-tpl-modal-title`}
            className="text-base font-semibold text-slate-900"
          >
            {editingTemplate
              ? "E-Posta Şablonunu Güncelle"
              : "Hazır Şablon Olarak Kaydet"}
          </h2>
          <button
            type="button"
            onClick={() => templateDialogRef.current?.close()}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSaveTemplate}>
          <div className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Şablon Adı *
              </label>
              <input
                type="text"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Örn: TÜBİTAK Çağrı Duyuru Şablonu"
                className="w-full min-h-10 rounded-xl border border-slate-200 px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className="brand-select w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
              >
                <option value="duyuru">Proje &amp; Çağrı Duyurusu</option>
                <option value="etkinlik">Etkinlik &amp; Eğitim Daveti</option>
                <option value="is_birligi">Üniversite-Sanayi İş Birliği</option>
                <option value="bulten">Kurumsal Bülten</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
            <button
              type="button"
              onClick={() => templateDialogRef.current?.close()}
              className="min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={savingTemplate}
              className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-semibold cursor-pointer"
            >
              {savingTemplate && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>Şablonu Kaydet</span>
            </button>
          </div>
        </form>
      </dialog>

      {/* ===================================================================== */}
      {/* MODAL 4: CONFIRM BULK SEND                                            */}
      {/* ===================================================================== */}
      <dialog
        ref={confirmSendDialogRef}
        aria-labelledby={`${baseId}-confirm-send-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) =>
          handleDialogBackdropClick(e, confirmSendDialogRef.current)
        }
        className="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
      >
        <div className="p-5 space-y-3">
          <h2
            id={`${baseId}-confirm-send-title`}
            className="text-base font-semibold text-slate-900"
          >
            Toplu E-Posta Gönderimini Onayla
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            <strong>&ldquo;{subject}&rdquo;</strong> konulu kurumsal e-posta{" "}
            <strong>{resolvedRecipients.length} tekil alıcıya</strong> her kişi
            için ayrı ayrı kişiselleştirilerek gönderilecektir.
          </p>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 text-slate-600">
            <p>
              <strong>Gönderici:</strong> {smtpStatus?.fromName} (
              {smtpStatus?.fromEmail || smtpStatus?.user})
            </p>
            <p>
              <strong>Alıcı Kriteri:</strong>{" "}
              {selectionMode === "all"
                ? "Tüm Aktif Aboneler"
                : selectionMode === "tags"
                  ? `Gruplar (${targetTags.join(", ") || "Ek liste"})`
                  : `Manuel Seçim (${resolvedRecipients.length} kişi)`}
            </p>
            {attachments.length > 0 && (
              <p>
                <strong>Ek Dosyalar ({attachments.length}):</strong>{" "}
                {attachments.map((a) => a.originalName).join(", ")} (
                {formatFileSize(totalAttachmentBytes)})
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60">
          <button
            type="button"
            onClick={() => confirmSendDialogRef.current?.close()}
            className="min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={executeBulkSend}
            className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-xl bg-[#14284B] hover:bg-[#1C3664] text-white text-xs font-semibold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Şimdi Gönder ({resolvedRecipients.length})</span>
          </button>
        </div>
      </dialog>

      {/* ===================================================================== */}
      {/* MODAL 5: CAMPAIGN DELIVERY LOG REPORT                                 */}
      {/* ===================================================================== */}
      <dialog
        ref={reportDialogRef}
        aria-labelledby={`${baseId}-report-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        onClick={(e) => handleDialogBackdropClick(e, reportDialogRef.current)}
        className="m-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2
              id={`${baseId}-report-title`}
              className="text-base font-semibold text-slate-900"
            >
              Gönderim Raporu
            </h2>
            {inspectedCampaign && (
              <p className="text-xs text-slate-500 truncate max-w-md">
                {inspectedCampaign.subject}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => reportDialogRef.current?.close()}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[calc(92dvh-9rem)] sm:max-h-[70vh] overflow-y-auto overscroll-contain space-y-3">
          {inspectedCampaign && (
            <>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-200 p-2.5">
                  <p className="text-lg font-bold text-slate-900">
                    {inspectedCampaign.totalRecipients}
                  </p>
                  <p className="text-[11px] text-slate-500">Toplam Alıcı</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5">
                  <p className="text-lg font-bold text-emerald-700">
                    {inspectedCampaign.sentCount}
                  </p>
                  <p className="text-[11px] text-emerald-700">İletildi</p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-2.5">
                  <p className="text-lg font-bold text-red-700">
                    {inspectedCampaign.failedCount}
                  </p>
                  <p className="text-[11px] text-red-700">Başarısız</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
                {inspectedCampaign.deliveryLogs.map((log, idx) => (
                  <div
                    key={`${log.email}-${idx}`}
                    className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {log.fullName ? `${log.fullName} · ` : ""}
                        {log.email}
                      </p>
                      {log.error && (
                        <p className="text-[11px] text-red-600 mt-0.5">
                          {log.error}
                        </p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        log.status === "sent"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {log.status === "sent" ? "İletildi" : "Hata"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
