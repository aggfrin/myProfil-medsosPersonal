// Teks (ID, EN, AR), cuplikan kode, dan gambar tiap tahap. Ubah isi skill di sini
import type { Lang } from "@/lib/site";

export const text: Record<Lang, { title: string; slider: string; hint: string; levels: string[]; steps: [string, string, string][] }> = {
  id: { title: "Skill", slider: "Tingkat tampilan", hint: "Sentuh layar", levels: ["Antarmuka", "Kode sumber", "DOM ke kode", "Kesadaran digital"], steps: [
    ["Elektronika", "Rekayasa elektronika dan kecerdasan rangkaian", "Rangkaian dan komponen, analisis rangkaian, logika digital, sistem kontrol, eksperimen dan pemecahan masalah teknis."],
    ["Manusia × AI", "Pertemuan rasa, otak, dan kecerdasan buatan", "Rasa: intuisi, kreativitas, empati. Otak: logika, analisis, pikiran kritis. AI: eksplorasi, otomatisasi, percepatan karya. Saling melengkapi."],
    ["Teknologi Informasi", "Arsitektur sistem dan pemrograman", "Web frontend dan backend, basis data, arsitektur sistem, aplikasi, API dan integrasi, infrastruktur digital."]] },
  en: { title: "Skills", slider: "View level", hint: "Touch the screen", levels: ["Interface", "Source code", "DOM to code", "Digital consciousness"], steps: [
    ["Electronics", "Electronic engineering and circuit intelligence", "Circuits and components, circuit analysis, digital logic, control systems, experiments and technical problem solving."],
    ["Human × AI", "Where emotion, intelligence and AI meet", "Heart: intuition, creativity, empathy. Mind: logic, analysis, critical thinking. AI: exploration, automation, acceleration. They complete each other."],
    ["Information Technology", "System architecture and programming", "Web frontend and backend, databases, system architecture, applications, APIs and integration, digital infrastructure."]] },
  ar: { title: "المهارات", slider: "مستوى العرض", hint: "المس الشاشة", levels: ["الواجهة", "الشيفرة", "من DOM إلى شيفرة", "الوعي الرقمي"], steps: [
    ["الإلكترونيات", "هندسة الإلكترونيات وذكاء الدوائر", "الدوائر والمكوّنات، تحليل الدوائر، المنطق الرقمي، أنظمة التحكم، التجارب وحل المشكلات التقنية."],
    ["الإنسان × الذكاء الاصطناعي", "التقاء الشعور والعقل والذكاء الاصطناعي", "القلب: الحدس والإبداع والتعاطف. العقل: المنطق والتحليل والتفكير النقدي. الذكاء الاصطناعي: الاستكشاف والأتمتة. يكمّل بعضها بعضًا."],
    ["تقنية المعلومات", "هندسة الأنظمة والبرمجة", "تطوير الواجهات والخوادم، قواعد البيانات، هندسة الأنظمة، التطبيقات، واجهات البرمجة والتكامل، البنية الرقمية."]] },
};

export const code = [
  ["const step01 = 'electronics';", "module sr_latch(input S, R, output Q, Qn);\n  nor g1(Q,  R, Qn);\n  nor g2(Qn, S, Q);\nendmodule"],
  ["const step02 = 'human × ai';", "const rasa = intuition + empathy;\nconst otak = analyze(problem);\nconst ai   = explore(possibilities);\nworld.apply(combine(rasa, otak, ai));"],
  ["const step03 = 'information-tech';", "app.get('/api/works', async (req, res) => {\n  const works = await db.query(\n    'SELECT * FROM works');\n  res.json(works);\n});\n\n<main class=\"works\"></main>\n\n.works { display: grid; }"],
];

export const brain = "M110 40c-22-14-52 2-48 24-22 4-24 36-6 44-8 24 18 42 36 30 8 16 34 12 36-6V50c-4-12-12-14-18-10zM128 60c20-16 46 2 38 22 20 6 20 38 0 44 4 22-24 34-38 20", folds = "M80 72q22 0 20 22M70 108q24-6 30 18M160 92q-20 0-22 18", heart = "M294 76c-22-24-58 0-42 34 10 22 34 38 48 52 26-20 52-46 48-74-4-26-36-30-46-8", vessel = "M294 76V44q0-14 18-14M314 70q4-24 26-24M300 96l-8 28 16 14-6 22";
const gate = "h26q40 4 56 28q-16 24-56 28h-26q18-28 0-56z";
export function Visual({ step }: { step: number }) {
  return (
    <svg viewBox="0 0 400 260" fill="none" stroke="currentColor" strokeLinejoin="round" role="img" aria-label={["SR latch circuit", "Brain, heart and earth", "Computer, server and database"][step]}>
      {step === 0 && <>
        <path d={`M150 40${gate}M150 164${gate}`} />
        <circle cx="237" cy="68" r="5" /><circle cx="237" cy="192" r="5" />
        <path d="M242 68h98M242 192h98M38 54h22l6-8 10 16 10-16 10 16 6-8h56M38 206h22l6-8 10 16 10-16 10 16 6-8h56M160 82h-28v28l148 46v36M160 178h-28v-28l148-46V68" />
        <path d="M340 68v40m-14 0h28m-28 10h28m-14 0v30M340 192v-14m-14-14v28m0-20l14-14v-10m-14 30l14 16M20 24h360M20 240h360" opacity=".55" />
        <g fill="currentColor" stroke="none" fontSize="14"><text x="20" y="58">R</text><text x="20" y="211">S</text><text x="358" y="73">Q</text><text x="358" y="197">Q̅</text></g>
      </>}
      {step === 1 && <>
        <path d={brain + folds} />
        <path d={heart + vessel} />
        <circle cx="200" cy="200" r="42" /><ellipse cx="200" cy="200" rx="18" ry="42" /><path d="M158 200h84M165 178h70M165 222h70" />
        <path d="M168 110q32-24 70-2M120 154q8 46 38 48M304 166q-12 36-62 36" strokeDasharray="4 6" />
      </>}
      {step === 2 && <>
        <path d="M110 40h180v120H110zM182 160l-8 28h52l-8-28M120 204h160l12 32H108zM128 214h144M124 224h152" />
        <path d="M128 66h50M140 82h80M140 98h56M128 114h72M128 130h34M20 60h60v120H20zM20 100h60M20 140h60M32 80h8M32 120h8M32 160h8" />
        <ellipse cx="350" cy="80" rx="30" ry="11" /><path d="M320 80v70c0 15 60 15 60 0V80M320 115c0 15 60 15 60 0" />
        <path d="M80 90h30M290 100h30M50 60V20h300v49" strokeDasharray="4 6" />
      </>}
    </svg>
  );
}
