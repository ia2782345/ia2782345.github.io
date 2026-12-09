module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).json({ status: "UniStudio API Live" });
  }

  try {
    const { prompt, imageBase64, mimeType } = req.body || {};
    const parts = [{ text: prompt || "Hello" }];

    if (imageBase64 && mimeType) {
      parts.push({
        inline_data: { mime_type: mimeType, data: imageBase64 }
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] })
      }
    );

    const data = await geminiRes.json();
    return res.status(geminiRes.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message } });
  }
};
