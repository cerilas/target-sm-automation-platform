import crypto from "node:crypto";
import { connection } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { mailContacts } from "@/db/schema";
import { getPublicSmtpStatus } from "@/lib/mailer";
import type { MailContactRecord } from "@/lib/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function serializeContact(
  row: typeof mailContacts.$inferSelect
): MailContactRecord {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    organization: row.organization,
    title: row.title,
    tags: Array.isArray(row.tags) ? row.tags : [],
    subscribed: row.subscribed,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeTags(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,;|]+/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase("tr-TR");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

interface ParsedContactInput {
  email: string;
  fullName: string;
  organization: string;
  title: string;
  tags: string[];
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseBulkText(
  bulkText: string,
  defaultTags: string[]
): ParsedContactInput[] {
  const lines = bulkText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // Detect delimiter from first line (tab from Excel, semicolon from TR CSV, or comma)
  const sample = lines[0];
  const delimiter = sample.includes("\t")
    ? "\t"
    : sample.includes(";")
      ? ";"
      : ",";

  const firstCols = splitDelimitedLine(lines[0], delimiter).map((c) =>
    c.toLocaleLowerCase("tr-TR")
  );
  const hasHeader =
    !lines[0].includes("@") &&
    firstCols.some((c) =>
      [
        "email",
        "e-posta",
        "eposta",
        "mail",
        "ad",
        "ad soyad",
        "isim",
        "name",
        "kurum",
      ].includes(c)
    );

  const headerMap = {
    email: -1,
    fullName: -1,
    organization: -1,
    title: -1,
    tags: -1,
  };

  if (hasHeader) {
    firstCols.forEach((col, idx) => {
      if (
        col.includes("mail") ||
        col.includes("posta") ||
        col === "e-mail"
      ) {
        headerMap.email = idx;
      } else if (
        col.includes("ad") ||
        col.includes("isim") ||
        col.includes("name")
      ) {
        headerMap.fullName = idx;
      } else if (
        col.includes("kurum") ||
        col.includes("firma") ||
        col.includes("şirket") ||
        col.includes("organization") ||
        col.includes("company")
      ) {
        headerMap.organization = idx;
      } else if (
        col.includes("unvan") ||
        col.includes("ünvan") ||
        col.includes("görev") ||
        col.includes("pozisyon") ||
        col.includes("title")
      ) {
        headerMap.title = idx;
      } else if (
        col.includes("grup") ||
        col.includes("etiket") ||
        col.includes("kategori") ||
        col.includes("tag") ||
        col.includes("liste")
      ) {
        headerMap.tags = idx;
      }
    });
  }

  const results: ParsedContactInput[] = [];
  const dataLines = hasHeader ? lines.slice(1) : lines;

  for (const line of dataLines) {
    // Support Outlook / Mail format: "Prof. Dr. Ahmet Yılmaz <ahmet@gantep.edu.tr>"
    const angleMatch = line.match(/^([^<,;\t]+?)\s*<([^\s<>]+@[^\s<>]+)>$/);
    if (angleMatch) {
      const candidateEmail = angleMatch[2].trim().toLowerCase();
      if (EMAIL_REGEX.test(candidateEmail)) {
        results.push({
          email: candidateEmail,
          fullName: angleMatch[1].replace(/^["']|["']$/g, "").trim(),
          organization: "",
          title: "",
          tags: [...defaultTags],
        });
        continue;
      }
    }

    const cols = splitDelimitedLine(line, delimiter);

    // Check if the line is just multiple comma/semicolon-separated plain email addresses
    if (
      !hasHeader &&
      cols.length > 1 &&
      cols.every((c) => EMAIL_REGEX.test(c.trim().toLowerCase()))
    ) {
      for (const c of cols) {
        results.push({
          email: c.trim().toLowerCase(),
          fullName: "",
          organization: "",
          title: "",
          tags: [...defaultTags],
        });
      }
      continue;
    }

    if (hasHeader && headerMap.email >= 0) {
      const email = (cols[headerMap.email] || "").trim().toLowerCase();
      if (!EMAIL_REGEX.test(email)) continue;
      const rowTags =
        headerMap.tags >= 0 ? normalizeTags(cols[headerMap.tags]) : [];
      results.push({
        email,
        fullName: headerMap.fullName >= 0 ? cols[headerMap.fullName] || "" : "",
        organization:
          headerMap.organization >= 0
            ? cols[headerMap.organization] || ""
            : "",
        title: headerMap.title >= 0 ? cols[headerMap.title] || "" : "",
        tags: normalizeTags([...defaultTags, ...rowTags]),
      });
      continue;
    }

    // Headerless row: locate whichever column holds the email address
    const emailIdx = cols.findIndex((c) =>
      EMAIL_REGEX.test(c.trim().toLowerCase())
    );
    if (emailIdx === -1) continue;

    const email = cols[emailIdx].trim().toLowerCase();
    const remaining = cols.filter((_, idx) => idx !== emailIdx);
    const fullName = remaining[0] || "";
    const organization = remaining[1] || "";
    const titleOrTag = remaining[2] || "";
    const extraTag = remaining[3] || "";

    results.push({
      email,
      fullName,
      organization,
      title: extraTag ? titleOrTag : "",
      tags: normalizeTags([
        ...defaultTags,
        ...(extraTag ? [extraTag] : titleOrTag ? [titleOrTag] : []),
      ]),
    });
  }

  return results;
}

export async function GET() {
  await connection();
  const db = await getDb();
  const rows = await db
    .select()
    .from(mailContacts)
    .orderBy(desc(mailContacts.createdAt));

  const contacts = rows.map(serializeContact);
  const segmentCounts: Record<string, number> = {};
  for (const c of contacts) {
    if (!c.subscribed) continue;
    for (const tag of c.tags) {
      segmentCounts[tag] = (segmentCounts[tag] || 0) + 1;
    }
  }

  const smtp = await getPublicSmtpStatus();

  return Response.json({
    contacts,
    segmentCounts,
    smtp,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const db = await getDb();

    // Mode A: Bulk Import via pasted CSV / Excel / email list
    if (typeof body.bulkText === "string") {
      const defaultTags = normalizeTags(body.defaultTags);
      const parsed = parseBulkText(body.bulkText, defaultTags);

      if (parsed.length === 0) {
        return Response.json(
          {
            error:
              "İçe aktarılacak geçerli bir e-posta adresi bulunamadı. Lütfen satırları kontrol edin.",
          },
          { status: 400 }
        );
      }

      // Deduplicate by email within pasted batch
      const dedupedMap = new Map<string, ParsedContactInput>();
      for (const item of parsed) {
        const prev = dedupedMap.get(item.email);
        if (prev) {
          dedupedMap.set(item.email, {
            email: item.email,
            fullName: item.fullName || prev.fullName,
            organization: item.organization || prev.organization,
            title: item.title || prev.title,
            tags: normalizeTags([...prev.tags, ...item.tags]),
          });
        } else {
          dedupedMap.set(item.email, item);
        }
      }

      const existingRows = await db.select().from(mailContacts);
      const existingByEmail = new Map(
        existingRows.map((r) => [r.email.toLowerCase(), r])
      );

      let importedCount = 0;
      let updatedCount = 0;
      const now = new Date();

      for (const item of dedupedMap.values()) {
        const existing = existingByEmail.get(item.email);
        if (existing) {
          const mergedTags = normalizeTags([
            ...(Array.isArray(existing.tags) ? existing.tags : []),
            ...item.tags,
          ]);
          await db
            .update(mailContacts)
            .set({
              fullName: item.fullName || existing.fullName,
              organization: item.organization || existing.organization,
              title: item.title || existing.title,
              tags: mergedTags,
              updatedAt: now,
            })
            .where(eq(mailContacts.id, existing.id));
          updatedCount += 1;
        } else {
          await db.insert(mailContacts).values({
            id: `mc_${crypto.randomUUID().slice(0, 12)}`,
            email: item.email,
            fullName: item.fullName,
            organization: item.organization,
            title: item.title,
            tags: item.tags,
            subscribed: true,
            notes: "",
            createdAt: now,
            updatedAt: now,
          });
          importedCount += 1;
        }
      }

      const allRows = await db
        .select()
        .from(mailContacts)
        .orderBy(desc(mailContacts.createdAt));

      return Response.json({
        ok: true,
        importedCount,
        updatedCount,
        contacts: allRows.map(serializeContact),
      });
    }

    // Mode B: Single Contact Create / Upsert
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return Response.json(
        { error: "Lütfen geçerli bir e-posta adresi girin." },
        { status: 400 }
      );
    }

    const fullName = String(body.fullName || "").trim();
    const organization = String(body.organization || "").trim();
    const title = String(body.title || "").trim();
    const tags = normalizeTags(body.tags);
    const notes = String(body.notes || "").trim();
    const subscribed =
      typeof body.subscribed === "boolean" ? body.subscribed : true;
    const now = new Date();

    const [existing] = await db
      .select()
      .from(mailContacts)
      .where(eq(mailContacts.email, email))
      .limit(1);

    if (existing) {
      const mergedTags = normalizeTags([
        ...(Array.isArray(existing.tags) ? existing.tags : []),
        ...tags,
      ]);
      const [updated] = await db
        .update(mailContacts)
        .set({
          fullName: fullName || existing.fullName,
          organization: organization || existing.organization,
          title: title || existing.title,
          tags: tags.length > 0 ? mergedTags : existing.tags,
          notes: notes || existing.notes,
          subscribed,
          updatedAt: now,
        })
        .where(eq(mailContacts.id, existing.id))
        .returning();

      return Response.json({
        contact: serializeContact(updated),
        updatedExisting: true,
      });
    }

    const [inserted] = await db
      .insert(mailContacts)
      .values({
        id: `mc_${crypto.randomUUID().slice(0, 12)}`,
        email,
        fullName,
        organization,
        title,
        tags,
        subscribed,
        notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return Response.json({ contact: serializeContact(inserted) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Alıcı kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map(String).filter(Boolean)
      : [];

    if (ids.length === 0) {
      return Response.json(
        { error: "Güncellenecek alıcı seçilmedi." },
        { status: 400 }
      );
    }

    const addTags = normalizeTags(body.addTags);
    const removeTags = new Set(
      normalizeTags(body.removeTags).map((t) => t.toLocaleLowerCase("tr-TR"))
    );
    const hasSubscribed = typeof body.subscribed === "boolean";

    const db = await getDb();
    const rows = await db
      .select()
      .from(mailContacts)
      .where(inArray(mailContacts.id, ids));

    const now = new Date();
    for (const row of rows) {
      const currentTags = Array.isArray(row.tags) ? row.tags : [];
      const kept = currentTags.filter(
        (t) => !removeTags.has(t.toLocaleLowerCase("tr-TR"))
      );
      const nextTags = normalizeTags([...kept, ...addTags]);

      await db
        .update(mailContacts)
        .set({
          tags: nextTags,
          ...(hasSubscribed ? { subscribed: Boolean(body.subscribed) } : {}),
          updatedAt: now,
        })
        .where(eq(mailContacts.id, row.id));
    }

    const allRows = await db
      .select()
      .from(mailContacts)
      .orderBy(desc(mailContacts.createdAt));

    return Response.json({
      ok: true,
      contacts: allRows.map(serializeContact),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Toplu güncelleme başarısız.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json();
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map(String).filter(Boolean)
      : [];

    if (ids.length === 0) {
      return Response.json(
        { error: "Silinecek alıcı seçilmedi." },
        { status: 400 }
      );
    }

    const db = await getDb();
    await db.delete(mailContacts).where(inArray(mailContacts.id, ids));

    return Response.json({ ok: true, deletedCount: ids.length });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Alıcılar silinemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
