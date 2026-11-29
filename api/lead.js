
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const name = String(b.name || "").trim().slice(0, 100);
  const phone = String(b.phone || "").trim().slice(0, 30);
  if (name.length < 2 || phone.replace(/\D/g, "").length < 11) return res.status(400).json({ ok: false });

  const answers = Array.isArray(b.answers) ? b.answers.slice(0, 10) : [];
  const fmt = (a) => (Array.isArray(a) ? a.join("; ") : a);

  const text =
    "🆕 <b>Новая заявка (тест по долгам)</b>\n\n" +
    `👤 ${esc(name)}\n📞 ${esc(phone)}\n\n` +
    answers.map((x) => `<b>${esc(x.q)}</b>\n${esc(fmt(x.a))}`).join("\n\n");

  const tasks = [];
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    tasks.push(
      fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text, parse_mode: "HTML" }),
      }).then((r) => { if (!r.ok) throw new Error("telegram"); })
    );
  }
  if (process.env.BITRIX_WEBHOOK_URL) {
    tasks.push(
      fetch(process.env.BITRIX_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: {
            TITLE: "Заявка с теста: " + name,
            NAME: name,
            PHONE: [{ VALUE: phone, VALUE_TYPE: "WORK" }],
            COMMENTS: answers.map((x) => `${x.q}: ${fmt(x.a)}`).join("\n"),
            SOURCE_ID: "WEB",
          },
        }),
      }).then((r) => { if (!r.ok) throw new Error("bitrix"); })
    );
  }
  if (!tasks.length) return res.status(500).json({ ok: false, error: "no destination configured" });

  try { await Promise.all(tasks); return res.status(200).json({ ok: true }); }
  catch (e) { return res.status(502).json({ ok: false }); }
};
