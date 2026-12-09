module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(200).json({ status: "UniStudio API Live" });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return res.status(200).json({
      candidates: [{ content: { parts: [{ text: "ERROR: GEMINI_API_KEY is missing in Vercel Environment Variables." }] } }]
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { prompt, imageBase64, mimeType } = body;
    const parts = [{ text: prompt || "Hello" }];

    if (imageBase64 && mimeType) {
      parts.push({
        inline_data: { mime_type: mimeType, data: imageBase64 }
      });
    }

    const models = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite"
    ];

    const errors = [];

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
      if (geminiRes.ok && data.candidates) {
        return res.status(200).json(data);
      }

      errors.push(`${model} (${geminiRes.status}): ${data?.error?.message || JSON.stringify(data)}`);
    }

    return res.status(200).json({
      candidates: [{
        content: {
          parts: [{ text: "GEMINI API DIAGNOSTIC:\n\n" + errors.join("\n\n") }]
        }
      }]
    });
  } catch (err) {
    return res.status(200).json({
      candidates: [{ content: { parts: [{ text: "SERVER ERROR: " + err.message }] } }]
    });
  }
};
