module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).json({ status: "UniStudio API Live" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: { message: "GEMINI_API_KEY missing in Vercel" } });
  }

  try {
    const { prompt, imageBase64, mimeType } = req.body || {};
    const parts = [{ text: prompt || "Hello" }];

    if (imageBase64 && mimeType) {
      parts.push({
        inline_data: { mime_type: mimeType, data: imageBase64 }
      });
    }

    const models = [
      "gemini-3-flash-preview",
      "gemini-3.1-flash-lite-preview",
      "gemini-2.5-flash"
    ];

    let lastStatus = 500;
    let lastData = null;

    for (const model of models) {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts }] })
        }
      );

      const data = await geminiRes.json();
      if (geminiRes.ok) {
        return res.status(200).json(data);
      }

      lastStatus = geminiRes.status;
      lastData = data;
      if (geminiRes.status !== 404) {
        break;
      }
    }

    return res.status(lastStatus).json(lastData);
  } catch (err) {
    return res.status(500).json({ error: { message: err.message } });
  }
};
