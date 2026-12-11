const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getShuffledKeys() {
  const pool = (process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(200).json({ status: "UniStudio API Live" });
  }

  const keys = getShuffledKeys();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  if (!keys.length && !groqKey) {
    return res.status(200).json({
      candidates: [{ content: { parts: [{ text: "Service configuration error. Please contact the site admin." }] } }]
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { prompt, imageBase64, mimeType } = body;
    const textPrompt = prompt || "Hello";
    const parts = [{ text: textPrompt }];

    if (imageBase64 && mimeType) {
      parts.push({
        inline_data: { mime_type: mimeType, data: imageBase64 }
      });
    }

    const models = [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-4-hydrogen",
      "gemini-3.5-flash"
    ];

    for (let k = 0; k < keys.length; k++) {
      const apiKey = keys[k];
      for (let m = 0; m < models.length; m++) {
        if (k > 0 || m > 0) await sleep(250);

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${models[m]}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                maxOutputTokens: 8192,
                thinkingConfig: { thinkingBudget: 0 }
              }
            })
          }
        );

        const data = await geminiRes.json();
        if (geminiRes.ok && data.candidates) {
          return res.status(200).json(data);
        }

        // If key itself is invalid/blocked (400/403), skip straight to the next key
        if (geminiRes.status === 400 || geminiRes.status === 403) {
          break;
        }
      }
    }

    // Optional ultra-fast fallback if GROQ_API_KEY is configured and no image was uploaded
    if (groqKey && !imageBase64) {
      const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: textPrompt }],
          max_tokens: 8192
        })
      });

      const groqData = await groqRes.json();
      const fallbackText = groqData?.choices?.[0]?.message?.content;
      if (groqRes.ok && fallbackText) {
        return res.status(200).json({
          candidates: [{ content: { parts: [{ text: fallbackText }] } }]
        });
      }
    }

    return res.status(200).json({
      candidates: [{
        content: {
          parts: [{ text: "High traffic right now—please wait 5 seconds and click Generate again." }]
        }
      }]
    });
  } catch (err) {
    return res.status(200).json({
      candidates: [{ content: { parts: [{ text: "Connection interrupted. Please click Generate again." }] } }]
    });
  }
};
