const WORKER_URL = "https:" + "//" + "unistudio-api.ia2782345.workers.dev"; 
let currentTool = 'assignment';
let rawMarkdown = '';

document.getElementById('themeToggle').addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
  document.getElementById('themeIcon').textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙';
});

const inputCls = "w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-indigo-500";
const labelCls = "block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5";

const tools = {
  assignment: {
    title: "Assignment Writer",
    desc: "Generate structured university essays, reports, and research papers.",
    showImage: false,
    fields: `
      <div class="grid grid-cols-2 gap-3">
        <div><label class="${labelCls}">Course Code</label><input id="f_course" placeholder="e.g. CS-204" class="${inputCls}"></div>
        <div><label class="${labelCls}">Citation Style</label><select id="f_cite" class="${inputCls}"><option>APA 7th</option><option>IEEE</option><option>MLA</option><option>Harvard</option></select></div>
      </div>
      <div><label class="${labelCls}">Assignment Topic *</label><input id="f_topic" required placeholder="e.g. Impact of AI on Modern Healthcare" class="${inputCls}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="${labelCls}">Academic Level</label><select id="f_level" class="${inputCls}"><option>Undergraduate</option><option>Master's</option><option>College / High School</option></select></div>
        <div><label class="${labelCls}">Word Count</label><select id="f_words" class="${inputCls}"><option value="500">~500 Words</option><option value="1000" selected>~1,000 Words</option><option value="1500">~1,500 Words</option></select></div>
      </div>`,
    buildPrompt: () => `Write a comprehensive ${document.getElementById('f_level').value} level academic assignment for course "${document.getElementById('f_course').value || 'General'}" on the topic: "${document.getElementById('f_topic').value}". Target length: ~${document.getElementById('f_words').value} words. Include Introduction, clear headings, critical analysis, Conclusion, and References in ${document.getElementById('f_cite').value} style. `Use clean Markdown```.
  },
  notes: {
    title: "Notes & Study Summary",
    desc: "Turn messy lecture text or photos into clean revision notes.",
    showImage: true,
    fields: `
      <div><label class="${labelCls}">Paste Lecture Text or Topic *</label><textarea id="f_notes" rows="5" required placeholder="Paste chapter text or type topic..." class="${inputCls}"></textarea></div>
      <div><label class="${labelCls}">Format Style</label><select id="f_noteStyle" class="${inputCls}"><option>Key Bullet Points & Definitions</option><option>Cornell Notes Method</option><option>Quick Exam Cheat-Sheet</option></select></div>`,
    buildPrompt: () => `Create structured study notes using ("${document.getElementById('f_noteStyle').value}" format based on this material (and attached image if provided). Bold key terms and add Quick Takeaways at the end:\n\n${document.getElementById('f_notes').value}```)
  },
  cv: {
    title: "CV / Resume Builder",
    desc: "Create an ATS-friendly student or graduate resume in seconds.",
    showImage: false,
    fields: `
      <div><label class="${labelCls}">Full Name & Contact Info *</label><input id="f_name" required placeholder="Ali Khan | ali@email.com | +92-300-0000000" class="${inputCls}"></div>
      <div><label class="${labelCls}">Target Role / Internship *</label><input id="f_role" required placeholder="e.g. Junior Software Engineer Intern" class="${inputCls}"></div>
      <div><label class="${labelCls}">Education, Skills & Projects *</label><textarea id="f_cvDetails" rows="4" required placeholder="BS CS (FAST/NUST), Python, React, Built an AI Chatbot..." class="${inputCls}"></textarea></div>`,
    buildPrompt: () => `Create a polished, ATS-optimized CV/Resume in clean Markdown for:\nName & Contact: ${document.getElementById('f_name').value}\nTarget Role: ${document.getElementById('f_role').value}\nDetails: ${document.getElementById('f_cvDetails').value}\nOrganize into Professional Summary, Education, Skills, Projects, and Experience.```)
  },
  quiz: {
    title: "Quiz & Exam Prep",
    desc: "Generate practice MCQs and short questions with an answer key.",
    showImage: false,
    fields: `
      <div><label class="${labelCls}">Subject / Topic *</label><input id="f_quizTopic" required placeholder="e.g. Data Structures & Algorithms" class="${inputCls}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="${labelCls}">Questions</label><select id="f_qCount" class="${inputCls}"><option value="5">5 Questions</option><option value="10" selected>10 Questions</option><option value="15">15 Questions</option></select></div>
        <div><label class="${labelCls}">Difficulty</label><select id="f_qDiff" class="${inputCls}"><option>Medium</option><option>Easy</option><option>Hard</option></select></div>
      </div>`,
    buildPrompt: () => `Generate a ${document.getElementById('f_qCount').value}-question practice exam (${document.getElementById('f_qDiff').value} difficulty) on "${document.getElementById('f_quizTopic').value}". Include MCQs (A, B, C, D) and 2 Short Questions, with the complete Answer Key at the bottom.```)
  },
  ppt: {
    title: "Slide Deck Maker",
    desc: "Generate a full presentation outline ready to download as .PPTX.",
    showImage: false,
    fields: `
      <div><label class="${labelCls}">Presentation Topic *</label><input id="f_pptTopic" required placeholder="e.g. Renewable Energy Future in Pakistan" class="${inputCls}"></div>
      <div><label class="${labelCls}">Number of Slides</label><select id="f_slides" class="${inputCls}"><option value="6">6 Slides</option><option value="8" selected>8 Slides</option><option value="10">10 Slides</option></select></div>`,
    buildPrompt: () => `Create a ${document.getElementById('f_slides').value}-slide university presentation on "${document.getElementById('f_pptTopic').value}". Format EACH slide starting with "## Slide X: [Slide Title]" followed by 3–4 concise bullet points.```)
  },
  solver: {
    title: "Homework & Code Solver",
    desc: "Step-by-step solutions for math, physics, or programming problems.",
    showImage: true,
    fields: `
      <div><label class="${labelCls}">Question or Code Snippet *</label><textarea id="f_problem" rows="5" required placeholder="Paste your math problem, circuit question, or buggy code..." class="${inputCls}"></textarea></div>`,
    buildPrompt: () => `Solve the following academic or programming problem step-by-step. Explain the logic clearly:\n\n${document.getElementById('f_problem').value}```)
  }
};
function selectTool(toolKey) {
  currentTool = toolKey;
  const cfg = tools[toolKey];
  document.getElementById('toolTitle').textContent = cfg.title;
  document.getElementById('toolDesc').textContent = cfg.desc;
  document.getElementById('dynamicFields').innerHTML = cfg.fields;
  document.getElementById('imageUploadBox').classList.toggle('hidden', !cfg.showImage);

  document.querySelectorAll('.tool-btn').forEach(btn => {
    const isActive = btn.dataset.tool === toolKey;
    btn.className = isActive
      ? "tool-btn px-4 py-2.5 rounded-xl font-semibold text-sm whitespace-nowrap transition flex items-center gap-2 bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
      : "tool-btn px-4 py-2.5 rounded-xl font-semibold text-sm whitespace-nowrap transition flex items-center gap-2 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800";
  });
}
selectTool('assignment');

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ base64: reader.result.split(',')[1], mimeType: file.type });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.getElementById('aiForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const prompt = tools[currentTool].buildPrompt();
  const imgInput = document.getElementById('imageInput');

  document.getElementById('emptyState').classList.add('hidden');
  document.getElementById('resultContent').classList.add('hidden');
  document.getElementById('loadingState').classList.remove('hidden');
  document.getElementById('generateBtn').disabled = true;

  try {
    let payload = { prompt };
    if (tools[currentTool].showImage && imgInput && imgInput.files[0]) {
      const imgData = await fileToBase64(imgInput.files[0]);
      payload.imageBase64 = imgData.base64;
      payload.mimeType = imgData.mimeType;
    }

    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));

    rawMarkdown = data.candidates?.[0]?.content?.parts?.[0]?.text || "No response received from Gemini.";
    const resultDiv = document.getElementById('resultContent');
    resultDiv.innerHTML = marked.parse(rawMarkdown);

    document.getElementById('loadingState').classList.add('hidden');
    resultDiv.classList.remove('hidden');
  } catch (err) {
    document.getElementById('loadingState').classList.add('hidden');
    const resultDiv = document.getElementById('resultContent');
    resultDiv.innerHTML = <div class="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-sm"><strong>Error:</strong> ${err.message}</div>;
    resultDiv.classList.remove('hidden');
  } finally {
    document.getElementById('generateBtn').disabled = false;
  }
});

function copyResult() {
  if (!rawMarkdown) return alert("Generate content first!");
  navigator.clipboard.writeText(rawMarkdown);
  alert("Copied to clipboard!");
}

function downloadPDF() {
  if (!rawMarkdown) return alert("Generate content first!");
  html2pdf().from(document.getElementById('resultContent')).set({
    margin: 15, filename: UniStudio-${currentTool}.pdf,
    html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  }).save();
}

function downloadWord() {
  if (!rawMarkdown) return alert("Generate content first!");
  const docOpen = "<" + "html><" + "head><meta charset='utf-8'></" + "head><" + "body>";
  const docClose = "</" + "body></" + "html>";
  const fullHtml = docOpen + document.getElementById('resultContent').innerHTML + docClose;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', fullHtml], { type: 'application/msword' }));
  a.download = UniStudio-${currentTool}.doc;
  a.click();
}

function downloadPPTX() {
  if (!rawMarkdown) return alert("Generate content first!");
  const pptx = new PptxGenJS();
  rawMarkdown.split(/^##\s+/m).filter(Boolean).forEach(sec => {
    const lines = sec.split('\n').filter(l => l.trim() !== '');
    const slide = pptx.addSlide();
    slide.addText(lines[0].replace(/[#*]/g, ''), { x: 0.5, y: 0.4, w: '90%', fontSize: 24, bold: true, color: '363636' });
    slide.addText(lines.slice(1).join('\n').replace(/[*#]/g, ''), { x: 0.5, y: 1.3, w: '90%', h: '75%', fontSize: 15, color: '555555', valign: 'top' });
  });
  pptx.writeFile({ fileName: UniStudio-${currentTool}.pptx });
}








