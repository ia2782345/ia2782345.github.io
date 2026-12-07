// ============================================================
// CONFIGURATION
// ============================================================
const WORKER_URL = "https://unistudio-api.ia2782345.workers.dev";
const ADSTERRA_SMARTLINK = ""; // Optional: Paste your Adsterra Smartlink URL here (or leave "" to disable)
const SMARTLINK_COOLDOWN_MS = 180000; // 3-minute cooldown per user so downloads feel smooth

// ============================================================
// STATE
// ============================================================
let currentTool = "assignment";
let rawMarkdownOutput = "";
let uploadedImageBase64 = null;
let uploadedImageMime = null;
const HISTORY_STORAGE_KEY = "unistudio_ai_history_v1";

// ============================================================
// TOOL DEFINITIONS (ALL 6 TOOLS — SYNTAX FIXED)
// ============================================================
const TOOLS = {
  assignment: {
    title: "Assignment Writer",
    subtitle: "Generate structured university essays, reports, and literature reviews.",
    fields: [
      { id: "course", label: "Course Code (Optional)", type: "text", placeholder: "e.g., CS-204" },
      { id: "topic", label: "Assignment Topic *", type: "text", placeholder: "e.g., Impact of AI on Modern Healthcare", required: true },
      { id: "level", label: "Academic Level", type: "select", options: ["Undergraduate", "Master's", "College / High School"] },
      { id: "words", label: "Target Word Count", type: "select", options: ["~500 Words", "~1,000 Words", "~1,500 Words", "~2,500 Words"] },
      { id: "cite", label: "Citation Style", type: "select", options: ["APA 7th", "IEEE", "MLA", "Harvard"] },
      { id: "notes", label: "Extra Rubric / Key Points (Optional)", type: "textarea", placeholder: "Paste professor rubric or specific subheadings..." }
    ],
    buildPrompt: (v, tone) =>
      `Write a comprehensive \${v.level} level academic assignment for course "\${v.course || "General"}" on the topic: "\${v.topic}". ` +
      `Target length: \${v.words}. Writing tone/style: \${tone}. ` +
      `Additional instructions: \${v.notes || "Include an Introduction with a clear thesis, structured body headings, critical analysis, Conclusion, and References"}. ` +
      `Format references in \${v.cite} style and output clean Markdown.`
  },

  notes: {
    title: "Notes & Summary",
    subtitle: "Turn messy lecture text or whiteboard/textbook photos into clean revision notes.",
    fields: [
      { id: "subject", label: "Subject / Course Name *", type: "text", placeholder: "e.g., Database Management Systems", required: true },
      { id: "noteStyle", label: "Format Style", type: "select", options: ["Key Bullet Points & Definitions", "Cornell Notes Method", "Quick Exam Cheat-Sheet", "Step-by-Step Topic Breakdown"] },
      { id: "notes", label: "Paste Lecture Text or Topic", type: "textarea", placeholder: "Paste chapter text, lecture transcript, or type topic..." },
      { id: "image", label: "Optional: Upload Whiteboard / Textbook Photo", type: "file" }
    ],
    buildPrompt: (v, tone) =>
      `Create structured study notes for "\${v.subject}" using the "\${v.noteStyle}" format. ` +
      `Writing tone/style: \${tone}. Bold key terms and add Quick Takeaways at the end. ` +
      `Material (and attached image if provided):\n\n\${v.notes || "(Analyze the uploaded image.)"}`
  },

  cv: {
    title: "CV & Resume Builder",
    subtitle: "Create an ATS-friendly student or graduate resume in seconds.",
    fields: [
      { id: "name", label: "Full Name & Contact Info *", type: "text", placeholder: "Ali Khan | ali@email.com | +92-300-0000000 | LinkedIn/GitHub", required: true },
      { id: "role", label: "Target Role / Internship *", type: "text", placeholder: "e.g., Junior Software Engineer Intern", required: true },
      { id: "cvDetails", label: "Education, Skills & Projects *", type: "textarea", placeholder: "BS IT (IIUI/NUST), HTML5, JavaScript, SQL, Built UniStudio AI...", required: true }
    ],
    buildPrompt: (v, tone) =>
      `Create a polished, ATS-optimized CV/Resume in clean Markdown.\n` +
      `Name & Contact: \${v.name}\n` +
      `Target Role: ${v.role}\n` + `Details: ${v.cvDetails}\n` +
      `Writing tone/style: \${tone}. Organize into Professional Summary, Education, Technical Skills, Projects, and Experience using strong action verbs.`
  },

  quiz: {
    title: "Quiz & Exam Prep",
    subtitle: "Generate practice MCQs and short questions with a complete answer key.",
    fields: [
      { id: "quizTopic", label: "Subject / Topic *", type: "text", placeholder: "e.g., Data Structures & Algorithms", required: true },
      { id: "qCount", label: "Number of Questions", type: "select", options: ["5 Questions", "10 Questions", "15 Questions"] },
      { id: "qDiff", label: "Difficulty Level", type: "select", options: ["Medium (University Standard)", "Easy (Foundational)", "Hard (Final Exam Level)"] },
      { id: "syllabus", label: "Optional: Paste Specific Notes", type: "textarea", placeholder: "Paste syllabus notes if you want questions strictly from your class..." }
    ],
    buildPrompt: (v, tone) =>
      `Generate a \${v.qCount} practice exam (${v.qDiff} difficulty) on "${v.quizTopic}". ` +
      `Writing tone/style: ${tone}. Context: ${v.syllabus || "Standard university curriculum"}. ` +
      `Include numbered MCQs (A, B, C, D) and 2 Short Questions, followed by a complete "## Answer Key & Explanations" section at the bottom.`
  },

  slides: {
    title: "Slide Deck Maker",
    subtitle: "Generate a full presentation outline ready to download directly as .PPTX.",
    fields: [
      { id: "pptTopic", label: "Presentation Topic *", type: "text", placeholder: "e.g., Cloud Computing Architecture: IaaS, PaaS, SaaS", required: true },
      { id: "slides", label: "Number of Slides", type: "select", options: ["6 Slides", "8 Slides", "10 Slides", "12 Slides"] },
      { id: "audience", label: "Audience / Class Context", type: "text", placeholder: "e.g., Undergraduate IT Seminar" }
    ],
    buildPrompt: (v, tone) =>
      `Create a \${v.slides} university presentation on "${v.pptTopic}" for ${v.audience || "a university class"}. ` +
      `Writing tone/style: \${tone}. ` +
      `CRITICAL RULE: Format EVERY slide starting strictly with "## Slide X: [Slide Title]" followed by 3 to 4 concise bullet points ("- ") so it exports cleanly to PowerPoint.`
  },

  solver: {
    title: "Homework & Code Solver",
    subtitle: "Step-by-step solutions for math, logic, SQL, or programming problems.",
    fields: [
      { id: "subject", label: "Subject / Language", type: "text", placeholder: "e.g., Python, C++, SQL, Discrete Math" },
      { id: "problem", label: "Question or Code Snippet", type: "textarea", placeholder: "Paste your math problem, SQL query, or buggy code..." },
      { id: "image", label: "Optional: Upload Screenshot of Code or Handwritten Problem", type: "file" }
    ],
    buildPrompt: (v, tone) =>
      `Solve the following \${v.subject || "academic or programming"} problem step-by-step. ` +
      `Writing tone/style: \${tone}. Explain the logic clearly, show intermediate steps, and provide clean fenced code blocks if applicable:\n\n${v.problem \vert{}\vert{} "(Solve the problem shown in the attached image.)"}` } };  // ============================================================ // INITIALIZATION // ============================================================ document.addEventListener("DOMContentLoaded", () => { initTheme(); renderToolForm(currentTool); renderHistoryList(); bindEvents(); });  // ============================================================ // DARK / LIGHT THEME // ============================================================ function initTheme() { const saved = localStorage.getItem("unistudio_theme"); const html = document.documentElement; if (saved === "light") { html.classList.remove("dark"); document.getElementById("theme-icon").textContent = "🌙"; } else { html.classList.add("dark"); document.getElementById("theme-icon").textContent = "☀️"; } }  function toggleTheme() { const html = document.documentElement; const isDark = html.classList.toggle("dark"); localStorage.setItem("unistudio_theme", isDark ? "dark" : "light"); document.getElementById("theme-icon").textContent = isDark ? "☀️" : "🌙"; }  // ============================================================ // DYNAMIC FORM RENDERER // ============================================================ function renderToolForm(toolKey) { currentTool = toolKey; uploadedImageBase64 = null; uploadedImageMime = null;  const tool = TOOLS[toolKey]; document.getElementById("tool-title").textContent = tool.title; document.getElementById("tool-subtitle").textContent = tool.subtitle;  document.querySelectorAll(".tool-tab").forEach((btn) => { const isActive = btn.dataset.tool === toolKey; btn.className = isActive ? "tool-tab active px-3 py-2.5 rounded-xl text-sm font-semibold border transition text-left bg-brand-600 text-white border-brand-600 shadow-sm" : "tool-tab px-3 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 transition text-left"; });  const container = document.getElementById("dynamic-fields"); container.innerHTML = "";  tool.fields.forEach((field) => { const wrapper = document.createElement("div");  const label = document.createElement("label"); label.htmlFor = `field-${field.id}`;
    label.className = "block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1";
    label.textContent = field.label;
    wrapper.appendChild(label);

    if (field.type === "select") {
      const select = document.createElement("select");
      select.id = `field-${field.id}`; select.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"; field.options.forEach((opt) => { const option = document.createElement("option"); option.value = opt; option.textContent = opt; select.appendChild(option); }); wrapper.appendChild(select); } else if (field.type === "textarea") { const textarea = document.createElement("textarea"); textarea.id = `field-${field.id}`;
      textarea.rows = 4;
      textarea.required = Boolean(field.required);
      textarea.placeholder = field.placeholder || "";
      textarea.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";
      wrapper.appendChild(textarea);
    } else if (field.type === "file") {
      const input = document.createElement("input");
      input.type = "file";
      input.id = `field-${field.id}`; input.accept = "image/png, image/jpeg, image/webp"; input.className = "w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-600/10 file:text-brand-600 dark:file:text-brand-400 hover:file:bg-brand-600/20"; input.addEventListener("change", handleImageUpload); wrapper.appendChild(input);  const status = document.createElement("p"); status.id = "image-status"; status.className = "text-xs text-emerald-500 mt-1 hidden"; wrapper.appendChild(status); } else { const input = document.createElement("input"); input.type = "text"; input.id = `field-${field.id}`;
      input.required = Boolean(field.required);
      input.placeholder = field.placeholder || "";
      input.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";
      wrapper.appendChild(input);
    }

    container.appendChild(wrapper);
  });
}

// ============================================================
// IMAGE TO BASE64
// ============================================================
function handleImageUpload(e) {
  const file = e.target.files[0];
  const statusEl = document.getElementById("image-status");
  if (!file) {
    uploadedImageBase64 = null;
    uploadedImageMime = null;
    if (statusEl) statusEl.classList.add("hidden");
    return;
  }

  if (file.size > 4 * 1024 * 1024) {
    showToast("Image must be under 4MB.");
    e.target.value = "";
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    uploadedImageMime = file.type;
    uploadedImageBase64 = reader.result.split(",")[1];
    if (statusEl) {
      statusEl.textContent = `✓ Image ready: ${file.name}`; statusEl.classList.remove("hidden"); } }; reader.readAsDataURL(file); }  // ============================================================ // API REQUEST TO CLOUDFLARE WORKER // ============================================================ async function handleGenerate(e) { e.preventDefault();  const tool = TOOLS[currentTool]; const values = {}; tool.fields.forEach((f) => { if (f.type !== "file") { const el = document.getElementById(`field-${f.id}`);
      values[f.id] = el ? el.value.trim() : "";
    }
  });

  const tone = document.getElementById("tone-select").value;
  const prompt = tool.buildPrompt(values, tone);

  const btn = document.getElementById("generate-btn");
  const btnText = document.getElementById("btn-text");
  const outputEl = document.getElementById("output-container");

  btn.disabled = true;
  btnText.textContent = "Generating with Gemini 2.5 Flash...";
  outputEl.innerHTML = `
    <div class="flex flex-col items-center justify-center py-20 text-slate-400">
      <div class="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mb-3"></div>
      <p class="text-sm font-medium">Generating your \${tool.title.toLowerCase()}...</p>
    </div>
  `;

  try {
    const payload = {
      prompt,
      imageBase64: uploadedImageBase64,
      mimeType: uploadedImageMime
    };

    const res = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Worker HTTP \${res.status}`);
    }

    const data = await res.json();
    if (data.error) {
      throw new Error(data.error.message || JSON.stringify(data.error));
    }

    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      data?.text ||
      "";

    if (!text) {
      throw new Error("No response received from Gemini.");
    }

    displayOutput(text);

    const previewTitle =
      values.topic || values.pptTopic || values.quizTopic || values.role || values.subject || tool.title;

    saveToHistory({
      id: Date.now(),
      toolKey: currentTool,
      toolTitle: tool.title,
      title: previewTitle,
      markdown: text,
      timestamp: new Date().toLocaleString()
    });
  } catch (err) {
    outputEl.innerHTML = `
      <div class="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-sm">
        <strong>Error:</strong> \${escapeHtml(err.message)}
      </div>
    `;
  } finally {
    btn.disabled = false;
    btnText.textContent = "Generate with UniStudio AI";
  }
}

// ============================================================
// MARKDOWN RENDERER & WORD/CHARACTER COUNTER
// ============================================================
function displayOutput(markdownText) {
  rawMarkdownOutput = markdownText;
  const outputEl = document.getElementById("output-container");

  if (typeof marked !== "undefined" && marked.parse) {
    outputEl.innerHTML = marked.parse(markdownText);
  } else {
    outputEl.innerHTML = `<pre class="whitespace-pre-wrap">${escapeHtml(markdownText)}</pre>`; }  const plainText = outputEl.innerText.trim(); const words = plainText ? plainText.split(/\s+/).length : 0; const chars = plainText.length; document.getElementById("word-counter").textContent = `${words} words · ${chars} chars`; }  // ============================================================ // EXPORT BUTTONS (COPY, PDF, WORD, PPTX) + SMARTLINK // ============================================================ function triggerSmartlink() { if (!ADSTERRA_SMARTLINK) return; const last = Number(localStorage.getItem("unistudio_smartlink_ts") \vert{}\vert{} 0); if (Date.now() - last > SMARTLINK_COOLDOWN_MS) { localStorage.setItem("unistudio_smartlink_ts", String(Date.now())); window.open(ADSTERRA_SMARTLINK, "_blank", "noopener,noreferrer"); } }  function handleCopy() { if (!rawMarkdownOutput) return showToast("Generate content first!"); navigator.clipboard.writeText(rawMarkdownOutput).then(() => { showToast("Copied to clipboard!"); }); }  function handleExportPDF() { if (!rawMarkdownOutput) return showToast("Generate content first!"); triggerSmartlink();  const clone = document.getElementById("output-container").cloneNode(true); clone.style.maxHeight = "none"; clone.style.overflow = "visible"; clone.style.color = "#0f172a"; clone.style.background = "#ffffff"; clone.style.padding = "20px";  html2pdf() .from(clone) .set({ margin: 12, filename: `UniStudio-${currentTool}.pdf`,
      html2canvas: { scale: 2 },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }
    })
    .save();

  showToast("Downloading PDF...");
}

function handleExportWord() {
  if (!rawMarkdownOutput) return showToast("Generate content first!");
  triggerSmartlink();

  const docOpen = "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'></head><body>";
  const docClose = "</body></html>";
  const fullHtml = docOpen + document.getElementById("output-container").innerHTML + docClose;

  const blob = new Blob(["\ufeff", fullHtml], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `UniStudio-${currentTool}.doc`; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); showToast("Downloading Word (.doc)..."); }  function handleExportPPTX() { if (!rawMarkdownOutput) return showToast("Generate content first!"); if (typeof PptxGenJS === "undefined") { return showToast("PowerPoint library is still loading. Try again."); } triggerSmartlink();  const pptx = new PptxGenJS(); pptx.layout = "LAYOUT_WIDE";  const sections = rawMarkdownOutput.split(/^##\s+/m).filter((s) => s.trim() !== "");  sections.forEach((sec) => { const lines = sec.split("\n").map((l) => l.trim()).filter(Boolean); const slideTitle = lines[0].replace(/[#*]/g, ""); const bullets = lines.slice(1).map((line) => ({ text: line.replace(/^[-*•]\s+/, "").replace(/[*#]/g, ""), options: { bullet: true, fontSize: 16, color: "333333", breakLine: true, paraSpaceAfter: 8 } }));  const slide = pptx.addSlide(); slide.addText(slideTitle, { x: 0.5, y: 0.4, w: "90\%", h: 0.8, fontSize: 24, bold: true, color: "1E1B4B" }); slide.addText(bullets.length ? bullets : [{ text: "Slide content" }], { x: 0.6, y: 1.3, w: "88\%", h: 5.2, valign: "top" }); });  pptx.writeFile({ fileName: `UniStudio-${currentTool}.pptx` });
  showToast("Downloading PowerPoint (.pptx)...");
}

// ============================================================
// LOCAL STORAGE HISTORY (LAST 5 ITEMS)
// ============================================================
function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveToHistory(entry) {
  const list = getHistory();
  list.unshift(entry);
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 5)));
  renderHistoryList();
}

function renderHistoryList() {
  const list = getHistory();
  document.getElementById("history-count").textContent = String(list.length);
  const container = document.getElementById("history-list");

  if (!list.length) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-10">No saved generations yet.</p>`;
    return;
  }

  container.innerHTML = "";
  list.forEach((item) => {
    const card = document.createElement("div");
    card.className = "p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-500 cursor-pointer transition bg-slate-50 dark:bg-slate-800/60";
    card.innerHTML = `
      <div class="flex items-center justify-between text-[11px] text-brand-500 font-semibold">
        <span>\${escapeHtml(item.toolTitle)}</span>
        <span class="text-slate-400 font-normal">\${escapeHtml(item.timestamp)}</span>
      </div>
      <p class="text-sm font-medium mt-1 truncate">\${escapeHtml(item.title)}</p>
    `;
    card.addEventListener("click", () => {
      displayOutput(item.markdown);
      toggleHistoryDrawer(false);
      showToast("Restored from history");
    });
    container.appendChild(card);
  });
}

function toggleHistoryDrawer(show) {
  document.getElementById("history-drawer").classList.toggle("hidden", !show);
}

// ============================================================
// EVENT BINDINGS & HELPERS
// ============================================================
function bindEvents() {
  document.getElementById("theme-toggle").addEventListener("click", toggleTheme);

  document.querySelectorAll(".tool-tab").forEach((btn) => {
    btn.addEventListener("click", () => renderToolForm(btn.dataset.tool));
  });

  document.getElementById("tool-form").addEventListener("submit", handleGenerate);
  document.getElementById("copy-btn").addEventListener("click", handleCopy);
  document.getElementById("pdf-btn").addEventListener("click", handleExportPDF);
  document.getElementById("word-btn").addEventListener("click", handleExportWord);
  document.getElementById("pptx-btn").addEventListener("click", handleExportPPTX);

  document.getElementById("history-toggle-btn").addEventListener("click", () => toggleHistoryDrawer(true));
  document.getElementById("close-history-btn").addEventListener("click", () => toggleHistoryDrawer(false));
  document.getElementById("history-backdrop").addEventListener("click", () => toggleHistoryDrawer(false));
  document.getElementById("clear-history-btn").addEventListener("click", () => {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    renderHistoryList();
    showToast("History cleared");
  });
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
