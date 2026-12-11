const WORKER_URL = "/api/gemini";
const ADSTERRA_SMARTLINK = "";
const SMARTLINK_COOLDOWN_MS = 180000;

let currentTool = "assignment";
let rawMarkdownOutput = "";
let uploadedImageBase64 = null;
let uploadedImageMime = null;
const HISTORY_STORAGE_KEY = "unistudio_ai_history_v1";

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
    buildPrompt: function (v, tone) {
      var numericTarget = parseInt(String(v.words).replace(/[^0-9]/g, ""), 10) || 500;
      var lengthDirective =
        numericTarget >= 1000
          ? "STRICT LENGTH REQUIREMENT: You MUST write a full, in-depth academic paper of AT LEAST " +
            numericTarget +
            " words (do NOT summarize or stop short). Expand every section with thorough explanations, concrete examples, real-world evidence, and multi-paragraph analysis:\n" +
            "- Title & Abstract (~120 words)\n" +
            "- 1. Introduction & Thesis Statement (~" + Math.round(numericTarget * 0.15) + " words)\n" +
            "- 2. Historical Background & Theoretical Framework (~" + Math.round(numericTarget * 0.2) + " words)\n" +
            "- 3. Core Analysis & Key Dimensions (~" + Math.round(numericTarget * 0.25) + " words)\n" +
            "- 4. Challenges, Limitations & Case Evidence (~" + Math.round(numericTarget * 0.2) + " words)\n" +
            "- 5. Conclusion & Future Recommendations (~" + Math.round(numericTarget * 0.12) + " words)\n" +
            "- References (" + v.cite + " format, 5 to 8 scholarly sources)\n"
          : "Target length: ~500 words with a clear Introduction, 3 structured body sections, Conclusion, and References in " + v.cite + " format.\n";

      return (
        "Write a comprehensive " + v.level + " level university assignment for course \"" + (v.course || "General") + "\" on the topic: \"" + v.topic + "\".\n" +
        "Writing tone/style: " + tone + ".\n" +
        lengthDirective +
        "Additional rubric/instructions: " + (v.notes || "Maintain rigorous academic depth, clear Markdown headings (##), and well-developed paragraphs.") + "\n" +
        "Output clean Markdown only."
      );
    }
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
    buildPrompt: function (v, tone) {
      return "Create detailed, thorough study notes for \"" + v.subject + "\" using the \"" + v.noteStyle + "\" format. " +
        "Writing tone/style: " + tone + ". Bold key terms, include clear examples, and add Quick Takeaways at the end. " +
        "Material:\n\n" + (v.notes || "(Analyze the uploaded image.)");
    }
  },

  cv: {
    title: "CV & Resume Builder",
    subtitle: "Create an ATS-friendly student or graduate resume in seconds.",
    fields: [
      { id: "name", label: "Full Name & Contact Info *", type: "text", placeholder: "Ali Khan | ali@email.com | +92-300-0000000 | LinkedIn/GitHub", required: true },
      { id: "role", label: "Target Role / Internship *", type: "text", placeholder: "e.g., Junior Software Engineer Intern", required: true },
      { id: "cvDetails", label: "Education, Skills & Projects *", type: "textarea", placeholder: "BS IT (IIUI/NUST), HTML5, JavaScript, SQL, Built UniStudio AI...", required: true }
    ],
    buildPrompt: function (v, tone) {
      return "Create a polished, ATS-optimized CV/Resume in clean Markdown.\n" +
        "Name & Contact: " + v.name + "\n" +
        "Target Role: " + v.role + "\n" +
        "Details: " + v.cvDetails + "\n" +
        "Writing tone/style: " + tone + ". Organize into Professional Summary, Education, Technical Skills, Projects, and Experience using strong action verbs.";
    }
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
    buildPrompt: function (v, tone) {
      return "Generate a " + v.qCount + " practice exam (" + v.qDiff + " difficulty) on \"" + v.quizTopic + "\". " +
        "Writing tone/style: " + tone + ". Context: " + (v.syllabus || "Standard university curriculum") + ". " +
        "Include numbered MCQs (A, B, C, D) and 2 Short Questions, followed by a complete \"## Answer Key & Explanations\" section at the bottom.";
    }
  },

  slides: {
    title: "Slide Maker",
    subtitle: "Generate a full presentation outline ready to download directly as .PPTX.",
    fields: [
      { id: "pptTopic", label: "Presentation Topic *", type: "text", placeholder: "e.g., Cloud Computing Architecture: IaaS, PaaS, SaaS", required: true },
      { id: "slides", label: "Number of Slides", type: "select", options: ["6 Slides", "8 Slides", "10 Slides", "12 Slides"] },
      { id: "audience", label: "Audience / Class Context", type: "text", placeholder: "e.g., Undergraduate IT Seminar" }
    ],
    buildPrompt: function (v, tone) {
      return "Create a " + v.slides + " university presentation on \"" + v.pptTopic + "\" for " + (v.audience || "a university class") + ". " +
        "Writing tone/style: " + tone + ". " +
        "CRITICAL RULE: Format EVERY slide starting strictly with \"## Slide X: [Slide Title]\" followed by 3 to 4 concise bullet points (\"- \") so it exports cleanly to PowerPoint.";
    }
  },

  solver: {
    title: "Homework & Code Solver",
    subtitle: "Step-by-step solutions for math, logic, SQL, or programming problems.",
    fields: [
      { id: "subject", label: "Subject / Language", type: "text", placeholder: "e.g., Python, C++, SQL, Discrete Math" },
      { id: "problem", label: "Question or Code Snippet", type: "textarea", placeholder: "Paste your math problem, SQL query, or buggy code..." },
      { id: "image", label: "Optional: Upload Screenshot of Code or Handwritten Problem", type: "file" }
    ],
    buildPrompt: function (v, tone) {
      return "Solve the following " + (v.subject || "academic or programming") + " problem step-by-step. " +
        "Writing tone/style: " + tone + ". Explain the logic clearly, show intermediate steps, and provide clean fenced code blocks if applicable:\n\n" +
        (v.problem || "(Solve the problem shown in the attached image.)");
    }
  }
};

function initWaterRipples() {
  var canvas = document.getElementById("water-canvas");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  var ripples = [];
  var lastMoveTime = 0;

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  function spawnRipple(x, y, strong) {
    ripples.push({
      x: x,
      y: y,
      radius: strong ? 6 : 3,
      maxRadius: strong ? 190 : 110,
      alpha: strong ? 0.65 : 0.35,
      speed: strong ? 2.6 : 1.9,
      lineWidth: strong ? 2.2 : 1.4
    });
    if (strong) {
      ripples.push({
        x: x,
        y: y,
        radius: 1,
        maxRadius: 135,
        alpha: 0.45,
        speed: 1.8,
        lineWidth: 1.5
      });
    }
    if (ripples.length > 45) {
      ripples.splice(0, ripples.length - 45);
    }
  }

  window.addEventListener("pointerdown", function (e) {
    spawnRipple(e.clientX, e.clientY, true);
  }, { passive: true });

  window.addEventListener("pointermove", function (e) {
    var now = Date.now();
    if (now - lastMoveTime > 45) {
      lastMoveTime = now;
      spawnRipple(e.clientX, e.clientY, false);
    }
  }, { passive: true });

  // Gentle ambient droplet every few seconds so the water feels alive
  setInterval(function () {
    if (!document.hidden && ripples.length < 6) {
      spawnRipple(Math.random() * canvas.width, Math.random() * canvas.height, false);
    }
  }, 2800);

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var isDark = document.documentElement.classList.contains("dark");

    for (var i = ripples.length - 1; i >= 0; i--) {
      var r = ripples[i];
      r.radius += r.speed;
      r.alpha *= 0.968;

      if (r.radius >= r.maxRadius || r.alpha <= 0.01) {
        ripples.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = isDark
        ? "rgba(34, 211, 238, " + r.alpha.toFixed(3) + ")"
        : "rgba(2, 132, 199, " + (r.alpha * 0.75).toFixed(3) + ")";
      ctx.lineWidth = r.lineWidth;
      ctx.stroke();
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
}

function renderToolForm(toolKey) {
  currentTool = toolKey;
  uploadedImageBase64 = null;
  uploadedImageMime = null;

  var tool = TOOLS[toolKey];
  if (!tool) return;

  var titleEl = document.getElementById("tool-title");
  var subEl = document.getElementById("tool-subtitle");
  if (titleEl) titleEl.textContent = tool.title;
  if (subEl) subEl.textContent = tool.subtitle;

  document.querySelectorAll(".tool-tab").forEach(function (btn) {
    var isActive = btn.getAttribute("data-tool") === toolKey;
    btn.className = isActive
      ? "tool-tab active px-3 py-2.5 rounded-xl text-sm font-semibold border transition text-left bg-gradient-to-r from-cyan-500 to-blue-600 text-white border-cyan-400/50 shadow-md shadow-cyan-500/20"
      : "tool-tab px-3 py-2.5 rounded-xl text-sm font-semibold border border-sky-200/80 dark:border-cyan-900/60 bg-white/75 dark:bg-slate-900/65 backdrop-blur-md hover:border-cyan-400 transition text-left";
  });

  var container = document.getElementById("dynamic-fields");
  if (!container) return;
  container.innerHTML = "";

  var inputStyle = "w-full rounded-xl border border-sky-300/80 dark:border-cyan-800/60 bg-white/90 dark:bg-slate-900/80 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400";

  tool.fields.forEach(function (field) {
    var wrapper = document.createElement("div");

    var label = document.createElement("label");
    label.htmlFor = "field-" + field.id;
    label.className = "block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-cyan-300/75 mb-1";
    label.textContent = field.label;
    wrapper.appendChild(label);

    if (field.type === "select") {
      var select = document.createElement("select");
      select.id = "field-" + field.id;
      select.className = inputStyle;
      field.options.forEach(function (opt) {
        var option = document.createElement("option");
        option.value = opt;
        option.textContent = opt;
        select.appendChild(option);
      });
      wrapper.appendChild(select);
    } else if (field.type === "textarea") {
      var textarea = document.createElement("textarea");
      textarea.id = "field-" + field.id;
      textarea.rows = 4;
      textarea.required = Boolean(field.required);
      textarea.placeholder = field.placeholder || "";
      textarea.className = inputStyle;
      wrapper.appendChild(textarea);
    } else if (field.type === "file") {
      var input = document.createElement("input");
      input.type = "file";
      input.id = "field-" + field.id;
      input.accept = "image/png, image/jpeg, image/webp";
      input.className = "w-full text-xs text-slate-500 dark:text-cyan-200/70 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-cyan-500/15 file:text-cyan-700 dark:file:text-cyan-300 hover:file:bg-cyan-500/25";
      input.addEventListener("change", handleImageUpload);
      wrapper.appendChild(input);

      var status = document.createElement("p");
      status.id = "image-status";
      status.className = "text-xs text-emerald-500 mt-1 hidden";
      wrapper.appendChild(status);
    } else {
      var textInput = document.createElement("input");
      textInput.type = "text";
      textInput.id = "field-" + field.id;
      textInput.required = Boolean(field.required);
      textInput.placeholder = field.placeholder || "";
      textInput.className = inputStyle;
      wrapper.appendChild(textInput);
    }

    container.appendChild(wrapper);
  });
}

function handleImageUpload(e) {
  var file = e.target.files[0];
  var statusEl = document.getElementById("image-status");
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

  var reader = new FileReader();
  reader.onload = function () {
    uploadedImageMime = file.type;
    uploadedImageBase64 = reader.result.split(",")[1];
    if (statusEl) {
      statusEl.textContent = "✓ Image ready: " + file.name;
      statusEl.classList.remove("hidden");
    }
  };
  reader.readAsDataURL(file);
}

async function handleGenerate(e) {
  e.preventDefault();

  var tool = TOOLS[currentTool];
  var values = {};
  tool.fields.forEach(function (f) {
    if (f.type !== "file") {
      var el = document.getElementById("field-" + f.id);
      values[f.id] = el ? el.value.trim() : "";
    }
  });

  var toneEl = document.getElementById("tone-select");
  var tone = toneEl ? toneEl.value : "Academic & Formal";
  var prompt = tool.buildPrompt(values, tone);

  var btn = document.getElementById("generate-btn");
  var btnText = document.getElementById("btn-text");
  var outputEl = document.getElementById("output-container");

  btn.disabled = true;
  btnText.textContent = "Generating with UniStudio AI...";
  outputEl.innerHTML =
    '<div class="flex flex-col items-center justify-center py-20 text-cyan-500">' +
    '<div class="w-8 h-8 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mb-3"></div>' +
    '<p class="text-sm font-medium">Writing your ' + tool.title.toLowerCase() + ' (may take 5–12s for long papers)...</p>' +
    '</div>';

  try {
    var payload = {
      prompt: prompt,
      imageBase64: uploadedImageBase64,
      mimeType: uploadedImageMime
    };

    var res = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error("Server HTTP " + res.status);
    }

    var data = await res.json();
    if (data.error) {
      throw new Error(data.error.message || JSON.stringify(data.error));
    }

    var text =
      (data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text) ||
      data.text ||
      "";

    if (!text) {
      throw new Error("No response received from AI.");
    }

    displayOutput(text);

    var previewTitle =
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
    outputEl.innerHTML =
      '<div class="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">' +
      '<strong>Error:</strong> ' + escapeHtml(err.message) +
      '</div>';
  } finally {
    btn.disabled = false;
    btnText.textContent = "Generate with UniStudio AI";
  }
}

function displayOutput(markdownText) {
  rawMarkdownOutput = markdownText;
  var outputEl = document.getElementById("output-container");

  if (typeof marked !== "undefined" && marked.parse) {
    outputEl.innerHTML = marked.parse(markdownText);
  } else {
    outputEl.innerHTML = '<pre class="whitespace-pre-wrap">' + escapeHtml(markdownText) + '</pre>';
  }

  var plainText = outputEl.innerText.trim();
  var words = plainText ? plainText.split(/\s+/).length : 0;
  var chars = plainText.length;
  var counterEl = document.getElementById("word-counter");
  if (counterEl) {
    counterEl.textContent = words + " words · " + chars + " chars";
  }
}

function triggerSmartlink() {
  if (!ADSTERRA_SMARTLINK) return;
  var last = Number(localStorage.getItem("unistudio_smartlink_ts") || 0);
  if (Date.now() - last > SMARTLINK_COOLDOWN_MS) {
    localStorage.setItem("unistudio_smartlink_ts", String(Date.now()));
    window.open(ADSTERRA_SMARTLINK, "_blank", "noopener,noreferrer");
  }
}

function handleCopy() {
  if (!rawMarkdownOutput) return showToast("Generate content first!");
  navigator.clipboard.writeText(rawMarkdownOutput).then(function () {
    showToast("Copied to clipboard!");
  });
}

function handleExportPDF() {
  if (!rawMarkdownOutput) return showToast("Generate content first!");
  if (typeof html2pdf === "undefined") {
    return showToast("PDF library is still loading. Try again in 2 seconds.");
  }
  triggerSmartlink();
  showToast("Preparing full multi-page PDF...");

  var renderedHtml =
    typeof marked !== "undefined" && marked.parse
      ? marked.parse(rawMarkdownOutput)
      : "<pre style='white-space:pre-wrap;font-family:Georgia,serif;'>" + escapeHtml(rawMarkdownOutput) + "</pre>";

  var wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-9999px";
  wrapper.style.top = "0";
  wrapper.style.width = "720px";
  wrapper.style.background = "#ffffff";
  wrapper.style.color = "#111827";
  wrapper.style.zIndex = "-1";

  wrapper.innerHTML =
    "<style>" +
    ".pdf-sheet { font-family: Georgia, 'Times New Roman', serif; color: #111827 !important; background: #ffffff !important; padding: 10px 14px; line-height: 1.65; font-size: 12pt; }" +
    ".pdf-sheet * { color: #111827 !important; background: transparent !important; max-height: none !important; overflow: visible !important; }" +
    ".pdf-sheet h1 { font-size: 20pt; font-weight: bold; margin: 0 0 12px 0; page-break-after: avoid; }" +
    ".pdf-sheet h2 { font-size: 15pt; font-weight: bold; margin: 18px 0 8px 0; border-bottom: 1px solid #d1d5db; padding-bottom: 4px; page-break-after: avoid; }" +
    ".pdf-sheet h3 { font-size: 13pt; font-weight: bold; margin: 14px 0 6px 0; page-break-after: avoid; }" +
    ".pdf-sheet p { margin: 0 0 10px 0; text-align: justify; }" +
    ".pdf-sheet ul, .pdf-sheet ol { margin: 0 0 12px 22px; }" +
    ".pdf-sheet li { margin-bottom: 5px; }" +
    ".pdf-sheet pre, .pdf-sheet code { font-family: 'Courier New', monospace; font-size: 10pt; background: #f3f4f6 !important; padding: 2px 4px; }" +
    ".pdf-sheet pre { padding: 10px; border: 1px solid #e5e7eb; white-space: pre-wrap; }" +
    ".pdf-sheet table { width: 100%; border-collapse: collapse; margin: 12px 0; }" +
    ".pdf-sheet th, .pdf-sheet td { border: 1px solid #9ca3af; padding: 6px 8px; text-align: left; }" +
    "</style>" +
    "<div class='pdf-sheet'>" + renderedHtml + "</div>";

  document.body.appendChild(wrapper);
  var target = wrapper.querySelector(".pdf-sheet");

  html2pdf()
    .from(target)
    .set({
      margin: [14, 14, 14, 14],
      filename: "UniStudio-" + currentTool + "-" + Date.now() + ".pdf",
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, scrollY: 0, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["avoid-all", "css", "legacy"] }
    })
    .save()
    .then(function () {
      if (wrapper.parentNode) document.body.removeChild(wrapper);
      showToast("PDF downloaded!");
    })
    .catch(function () {
      if (wrapper.parentNode) document.body.removeChild(wrapper);
      showToast("PDF export failed. Try Word (.doc) or Copy.");
    });
}

function handleExportWord() {
  if (!rawMarkdownOutput) return showToast("Generate content first!");
  triggerSmartlink();

  var docOpen = "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'></head><body>";
  var docClose = "</body></html>";
  var fullHtml = docOpen + document.getElementById("output-container").innerHTML + docClose;

  var blob = new Blob(["\ufeff", fullHtml], { type: "application/msword" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "UniStudio-" + currentTool + ".doc";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Downloading Word (.doc)...");
}

function handleExportPPTX() {
  if (!rawMarkdownOutput) return showToast("Generate content first!");
  if (typeof PptxGenJS === "undefined") {
    return showToast("PowerPoint library is still loading. Try again.");
  }
  triggerSmartlink();

  var pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";

  var sections = rawMarkdownOutput.split(/^##\s+/m).filter(function (s) {
    return s.trim() !== "";
  });

  sections.forEach(function (sec) {
    var lines = sec.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    var slideTitle = lines[0].replace(/[#*]/g, "");
    var bullets = lines.slice(1).map(function (line) {
      return {
        text: line.replace(/^[-*•]\s+/, "").replace(/[*#]/g, ""),
        options: { bullet: true, fontSize: 16, color: "333333", breakLine: true, paraSpaceAfter: 8 }
      };
    });

    var slide = pptx.addSlide();
    slide.addText(slideTitle, { x: 0.5, y: 0.4, w: "90%", h: 0.8, fontSize: 24, bold: true, color: "0E7490" });
    slide.addText(bullets.length ? bullets : [{ text: "Slide content" }], {
      x: 0.6, y: 1.3, w: "88%", h: 5.2, valign: "top"
    });
  });

  pptx.writeFile({ fileName: "UniStudio-" + currentTool + ".pptx" });
  showToast("Downloading PowerPoint (.pptx)...");
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

function saveToHistory(entry) {
  var list = getHistory();
  list.unshift(entry);
  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 5)));
  renderHistoryList();
}

function renderHistoryList() {
  var list = getHistory();
  var countEl = document.getElementById("history-count");
  if (countEl) countEl.textContent = String(list.length);
  var container = document.getElementById("history-list");
  if (!container) return;

  if (!list.length) {
    container.innerHTML = '<p class="text-xs text-slate-400 text-center py-10">No saved generations yet.</p>';
    return;
  }

  container.innerHTML = "";
  list.forEach(function (item) {
    var card = document.createElement("div");
    card.className = "p-3 rounded-xl border border-sky-200 dark:border-cyan-900/60 hover:border-cyan-400 cursor-pointer transition bg-sky-50/70 dark:bg-slate-900/70";
    card.innerHTML =
      '<div class="flex items-center justify-between text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold">' +
      '<span>' + escapeHtml(item.toolTitle) + '</span>' +
      '<span class="text-slate-400 font-normal">' + escapeHtml(item.timestamp) + '</span>' +
      '</div>' +
      '<p class="text-sm font-medium mt-1 truncate">' + escapeHtml(item.title) + '</p>';
    card.addEventListener("click", function () {
      displayOutput(item.markdown);
      toggleHistoryDrawer(false);
      showToast("Restored from history");
    });
    container.appendChild(card);
  });
}

function toggleHistoryDrawer(show) {
  var drawer = document.getElementById("history-drawer");
  if (drawer) drawer.classList.toggle("hidden", !show);
}

function initTheme() {
  var saved = localStorage.getItem("unistudio_theme");
  var html = document.documentElement;
  var icon = document.getElementById("theme-icon");
  if (saved === "light") {
    html.classList.remove("dark");
    if (icon) icon.textContent = "🌙";
  } else {
    html.classList.add("dark");
    if (icon) icon.textContent = "☀️";
  }
}

function toggleTheme() {
  var html = document.documentElement;
  var isDark = html.classList.toggle("dark");
  localStorage.setItem("unistudio_theme", isDark ? "dark" : "light");
  var icon = document.getElementById("theme-icon");
  if (icon) icon.textContent = isDark ? "☀️" : "🌙";
}

function showToast(msg) {
  var toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(function () {
    toast.classList.add("hidden");
  }, 2600);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function initApp() {
  initTheme();
  initWaterRipples();
  renderToolForm("assignment");
  renderHistoryList();

  var themeBtn = document.getElementById("theme-toggle");
  if (themeBtn) themeBtn.addEventListener("click", toggleTheme);

  document.querySelectorAll(".tool-tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      renderToolForm(btn.getAttribute("data-tool"));
    });
  });

  var form = document.getElementById("tool-form");
  if (form) form.addEventListener("submit", handleGenerate);

  var copyBtn = document.getElementById("copy-btn");
  if (copyBtn) copyBtn.addEventListener("click", handleCopy);

  var pdfBtn = document.getElementById("pdf-btn");
  if (pdfBtn) pdfBtn.addEventListener("click", handleExportPDF);

  var wordBtn = document.getElementById("word-btn");
  if (wordBtn) wordBtn.addEventListener("click", handleExportWord);

  var pptxBtn = document.getElementById("pptx-btn");
  if (pptxBtn) pptxBtn.addEventListener("click", handleExportPPTX);

  var histBtn = document.getElementById("history-toggle-btn");
  if (histBtn) histBtn.addEventListener("click", function () { toggleHistoryDrawer(true); });

  var closeHistBtn = document.getElementById("close-history-btn");
  if (closeHistBtn) closeHistBtn.addEventListener("click", function () { toggleHistoryDrawer(false); });

  var backdrop = document.getElementById("history-backdrop");
  if (backdrop) backdrop.addEventListener("click", function () { toggleHistoryDrawer(false); });

  var clearBtn = document.getElementById("clear-history-btn");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
      renderHistoryList();
      showToast("History cleared");
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}
