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
      ? "tool-tab active px-3 py-2.5 rounded-xl text-sm font-semibold border transition text-left bg-brand-600 text-white border-brand-600 shadow-sm"
      : "tool-tab px-3 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-500 transition text-left";
  });

  var container = document.getElementById("dynamic-fields");
  if (!container) return;
  container.innerHTML = "";

  tool.fields.forEach(function (field) {
    var wrapper = document.createElement("div");

    var label = document.createElement("label");
    label.htmlFor = "field-" + field.id;
    label.className = "block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1";
    label.textContent = field.label;
    wrapper.appendChild(label);

    if (field.type === "select") {
      var select = document.createElement("select");
      select.id = "field-" + field.id;
      select.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";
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
      textarea.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";
      wrapper.appendChild(textarea);
    } else if (field.type === "file") {
      var input = document.createElement("input");
      input.type = "file";
      input.id = "field-" + field.id;
      input.accept = "image/png, image/jpeg, image/webp";
      input.className = "w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-600/10 file:text-brand-600 dark:file:text-brand-400 hover:file:bg-brand-600/20";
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
      textInput.className = "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500";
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

  if (file.size >
