import { Router } from "express";
import crypto from "crypto";
import { prisma } from "../db.js";

const router = Router();

// HMAC-SHA256 token: hex (first 32 chars) — stateless, tied to conversation id
export function signTranscriptToken(conversationId) {
  const secret = process.env.JWT_SECRET || "dev-secret";
  return crypto.createHmac("sha256", secret).update(String(conversationId)).digest("hex").slice(0, 32);
}

export function verifyTranscriptToken(conversationId, token) {
  if (!token || typeof token !== "string") return false;
  const expected = signTranscriptToken(conversationId);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  } catch {
    return false;
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function labelFor(m, lang, customerName, agentName) {
  if (m.from === "VISITOR") return m.author?.name || customerName || (lang === "EN" ? "Visitor" : "Ziyarətçi");
  if (m.from === "AGENT") return m.author?.name || agentName;
  if (m.from === "BOT") return "Bot";
  return lang === "EN" ? "System" : "Sistem";
}

router.get(["/:id", "/:id/transcript.pdf", "/:id/transcript.html"], async (req, res) => {
  const { id } = req.params;
  const { token, lang: langParam } = req.query;
  if (!verifyTranscriptToken(id, token)) {
    return res.status(403).type("html").send("<h1>403 – Invalid or expired link</h1>");
  }

  const conversation = await prisma.conversation.findUnique({ where: { id } });
  if (!conversation) return res.status(404).type("html").send("<h1>404 – Not found</h1>");

  const [contact, site, messages] = await Promise.all([
    prisma.contact.findUnique({ where: { id: conversation.contactId } }),
    prisma.site.findUnique({ where: { id: conversation.siteId } }),
    prisma.message.findMany({
      where: { conversationId: id },
      include: { author: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const lang = langParam === "EN" ? "EN" : "AZ";
  const siteName = site?.name || "Chatmesaj";
  const agentName = (site?.settings && typeof site.settings === "object" && site.settings.agentName) || "Dəstək";
  const customerName = contact?.name || "";

  const timeFmt = (d) => new Date(d).toLocaleString(lang === "EN" ? "en-US" : "az-Latn-AZ", { hour12: false });
  const t = (az, en) => (lang === "EN" ? en : az);

  const startedAt = conversation.createdAt ? timeFmt(conversation.createdAt) : "";
  const endedAt = conversation.updatedAt ? timeFmt(conversation.updatedAt) : "";

  const messagesHtml = messages
    .map((m) => {
      const isVisitor = m.from === "VISITOR";
      const name = escapeHtml(labelFor(m, lang, customerName, agentName));
      const time = escapeHtml(timeFmt(m.createdAt));
      const text = escapeHtml(m.text || "").replace(/\n/g, "<br/>");
      const side = isVisitor ? "left" : "right";
      const bg = isVisitor ? "#f1f5f9" : "#2563eb";
      const color = isVisitor ? "#0f172a" : "#ffffff";
      return `
        <div class="row ${side}">
          <div class="bubble" style="background:${bg};color:${color}">
            <div class="meta">${name} · ${time}</div>
            <div class="text">${text}</div>
          </div>
        </div>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="${lang === "EN" ? "en" : "az"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(siteName)} — ${t("Çat tarixçəsi", "Chat transcript")}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#eef3ff;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#0f172a;padding:24px 12px}
  .wrap{max-width:720px;margin:auto}
  .card{background:#fff;border-radius:12px;box-shadow:0 4px 16px rgba(15,23,42,.08);overflow:hidden}
  .head{background:#2563eb;color:#fff;padding:22px 28px}
  .head h1{margin:0 0 4px;font-size:18px}
  .head .sub{font-size:13px;opacity:.9}
  .info{padding:16px 28px;border-bottom:1px solid #e5e7eb;color:#475569;font-size:13px;display:flex;gap:20px;flex-wrap:wrap}
  .info b{color:#0f172a}
  .messages{padding:20px 28px;display:flex;flex-direction:column;gap:10px}
  .row{display:flex}
  .row.left{justify-content:flex-start}
  .row.right{justify-content:flex-end}
  .bubble{max-width:78%;padding:10px 14px;border-radius:14px;line-height:1.45;font-size:14px;box-shadow:0 1px 3px rgba(15,23,42,.08)}
  .bubble .meta{font-size:11px;opacity:.7;margin-bottom:4px}
  .actions{padding:18px 28px;border-top:1px solid #e5e7eb;text-align:center}
  .btn{display:inline-block;background:#2563eb;color:#fff;padding:11px 24px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;border:0;cursor:pointer}
  .btn:hover{background:#1d4ed8}
  .foot{text-align:center;color:#94a3b8;font-size:12px;padding:18px}
  @media print{
    body{background:#fff;padding:0}
    .card{box-shadow:none;border-radius:0}
    .actions{display:none}
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="head">
        <h1>${escapeHtml(siteName)} — ${t("Çat tarixçəsi", "Chat transcript")}</h1>
        <div class="sub">${t("Söhbət bitirildi", "Conversation ended")}</div>
      </div>
      <div class="info">
        <div><b>${t("Müştəri", "Customer")}:</b> ${escapeHtml(customerName || (contact?.email || "—"))}</div>
        <div><b>${t("Başladı", "Started")}:</b> ${escapeHtml(startedAt)}</div>
        <div><b>${t("Bitdi", "Ended")}:</b> ${escapeHtml(endedAt)}</div>
      </div>
      <div class="messages">${messagesHtml || `<p style="color:#94a3b8;text-align:center">${t("Mesaj yoxdur", "No messages")}</p>`}</div>
      <div class="actions">
        <button class="btn" onclick="window.print()">${t("PDF kimi saxla (Ctrl+P)", "Save as PDF (Ctrl+P)")}</button>
      </div>
    </div>
    <div class="foot">© ${new Date().getFullYear()} ${escapeHtml(siteName)}</div>
  </div>
</body>
</html>`;

  res.type("html").send(html);
});

export default router;
