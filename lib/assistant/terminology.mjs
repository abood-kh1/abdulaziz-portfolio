// Small bilingual vocabulary for the portfolio domain: project names and technical concepts.
//
// Why it exists: most canonical text is English, while Arabic questions use Arabic or colloquial terms that never
// appear in the corpus (e.g. "الحجز المزدوج" — the documents say "overlap detection", "conflicting concurrent
// requests" and "منع التعارض"). Each entry maps the ways a visitor may say something to the words the knowledge base
// actually uses. Entries must point at vocabulary present in the corpus; they never contain answers.
// `npm run kb:test` checks that every expansion term occurs in the indexed chunks.

/** Projects and other named entities, by canonical document id. */
export const ENTITIES = [
  { id: "siteaware", docs: ["05"], name: "SiteAware", aliases: ["siteaware", "site aware", "سايت اوير", "سايت أوير", "سايت آوير"] },
  { id: "wesal", docs: ["06"], name: "Wesal wedding hall booking platform", aliases: ["wesal", "وصال", "منصه وصال", "منصة وصال"] },
  // Wesal's AI assistant: its own entity (documented in 06), so Wesal follow-ups are not pulled towards it.
  { id: "mabrouk", docs: ["06"], name: "Mabrouk, the AI assistant of the Wesal platform", aliases: ["mabrouk", "مبروك", "المساعد مبروك"] },
  { id: "interview", docs: ["07"], name: "Interview Experience Enhancement System (BackendInterviewPass)", aliases: ["interview system", "interview experience", "backendinterviewpass", "backend interview pass", "نظام المقابلات", "نظام تحسين تجربه المقابلات"] },
  { id: "nrcp", docs: ["08"], name: "NRCP humanitarian coordination platform", aliases: ["nrcp"] },
  { id: "prompt-architect", docs: ["09"], name: "Agent Prompt Architect", aliases: ["agent prompt architect", "prompt architect"] },
  { id: "mobile", docs: ["10"], name: "Android mobile applications", aliases: ["qibla", "adhkar", "قبله", "القبله", "اذكار", "الاذكار", "listview", "sensors app", "تطبيق الحساسات"] },
  { id: "doctor-solution", docs: ["11"], name: "Doctor Solution", aliases: ["doctor solution", "dr solution", "drsolution", "دكتور سولوشن", "دكتور سوليوشن"] },
  { id: "bim-home", docs: ["03"], name: "BIM Home (BIMROBOTS)", aliases: ["bim home", "bimhome", "bimrobots", "بيم هوم"] },
  { id: "technology-club", docs: ["12"], name: "Technology Club at the Islamic University of Gaza", aliases: ["technology club", "tech club", "نادي التكنولوجيا", "النادي التكنولوجي", "نادي تكنولوجيا"] },
];

/**
 * Concepts: `terms` are surface forms a visitor may use (Arabic, colloquial, English); `expand` are corpus words
 * added to the lexical query and, as an English gloss, to the embedded text.
 */
export const CONCEPTS = [
  { id: "booking-conflict", terms: ["double booking", "double bookings", "double-booking", "الحجز المزدوج", "حجز مزدوج", "الحجوزات المزدوجه", "تعارض الحجوزات", "تعارض الحجز", "تضارب الحجوزات", "booking conflict", "booking conflicts", "same slot", "نفس الموعد", "نفس الساعه"], expand: ["booking", "overlap", "conflict", "reservation", "concurrency", "تعارض"] },
  { id: "concurrency", terms: ["concurrency", "concurrent", "race condition", "التزامن", "تزامن", "الطلبات المتزامنه", "locking", "locks", "الاقفال"], expand: ["concurrency", "transactions", "locking", "atomic", "التزامن"] },
  { id: "database", terms: ["database", "databases", "db", "قاعده البيانات", "قاعده بيانات", "قواعد البيانات", "قواعد بيانات", "الداتابيس", "داتابيس", "داتا بيس", "الداتا بيس"], expand: ["database", "sql", "server", "postgresql", "sqlite", "قواعد"] },
  { id: "ai", terms: ["ai", "artificial intelligence", "الذكاء الاصطناعي", "ذكاء اصطناعي", "الذكاء الصناعي", "llm", "llms", "gpt", "machine learning model"], expand: ["ai", "llm", "gemini", "assistant", "rag", "الذكاء"] },
  { id: "assistant", terms: ["assistant", "assistants", "chatbot", "chat bot", "مساعد", "مساعدين", "مساعد ذكي", "مساعدين ذكيين", "شات بوت", "بوت"], expand: ["assistant", "ai", "مساعد"] },
  { id: "authentication", terms: ["authentication", "login", "sign in", "المصادقه", "مصادقه", "تسجيل الدخول", "تسجيل دخول"], expand: ["authentication", "jwt", "login"] },
  { id: "authorization", terms: ["authorization", "permissions", "access control", "roles", "الصلاحيات", "صلاحيات", "التحكم بالوصول"], expand: ["authorization", "rbac", "role", "access", "ownership"] },
  { id: "security", terms: ["security", "secure", "protection", "الامان", "امان", "الحمايه", "حمايه", "الامن", "امن"], expand: ["security", "validation", "authorization", "الحمايه"] },
  { id: "realtime", terms: ["realtime", "real time", "messaging", "chat", "المراسله", "الرسائل", "رسائل", "محادثه", "المحادثات", "لحظي", "الوقت الحقيقي"], expand: ["signalr", "realtime", "messaging", "conversation"] },
  { id: "mobile", terms: ["mobile", "android", "موبايل", "الموبايل", "جوال", "الجوال", "اندرويد", "الاندرويد", "تطبيقات الهاتف", "تطبيقات الموبايل"], expand: ["android", "mobile", "kotlin", "java"] },
  { id: "sensors", terms: ["sensor", "sensors", "حساسات", "الحساسات", "مستشعرات", "المستشعرات", "gps", "accelerometer"], expand: ["sensormanager", "sensor", "gps", "accelerometer"] },
  // "Is he a graduate or still a student?" is an education question too: graduate/student words point here.
  { id: "education", terms: ["university", "degree", "studied", "study", "studying", "gpa", "grade", "graduated", "graduation", "graduate", "student", "bachelor", "major", "specialization", "درس", "دراسته", "يدرس", "بيدرس", "الجامعه", "جامعه", "تخصص", "تخصصه", "معدل", "معدله", "المعدل", "تخرج", "اتخرج", "خريج", "متخرج", "طالب", "بكالوريوس", "شهادته"], expand: ["university", "degree", "grade", "graduation", "specialization", "الجامعه", "تخرج"] },
  { id: "work", terms: ["work", "works", "job", "employer", "position", "currently", "بيشتغل", "يشتغل", "شغله", "وظيفه", "وظيفته", "يعمل", "بيعمل", "بشتغل", "شغال", "مكان عمله", "هلا", "حاليا"], expand: ["position", "employment", "ongoing"] },
  { id: "compensation", terms: ["salary", "salaries", "pay", "rate", "rates", "price", "pricing", "charge", "cost", "compensation", "راتب", "راتبه", "الراتب", "سعر", "سعره", "تكلفه", "اجر", "اجره", "كم بياخد"], expand: ["compensation", "pricing", "discussion"] },
  { id: "opportunities", terms: ["open to", "available", "availability", "hire", "hiring", "remote", "job opportunities", "opportunities", "فرص", "فرص عمل", "توظيف", "متاح", "متفرغ", "عن بعد"], expand: ["opportunities", "employment", "remote", "freelance"] },
  { id: "freelance", terms: ["freelance", "freelancer", "freelancing", "فريلانس", "الفريلانس", "عمل حر", "العمل الحر", "مستقل"], expand: ["freelance", "engagements"] },
  { id: "contact", terms: ["contact", "reach", "email", "phone", "whatsapp", "linkedin", "github", "تواصل", "اتواصل", "التواصل", "ايميل", "الايميل", "بريد", "البريد", "رقم", "واتساب", "حساب"], expand: ["contact", "email", "linkedin", "github", "whatsapp"] },
  { id: "leadership", terms: ["club", "president", "leadership", "lead", "نادي", "رئيس", "قياده"], expand: ["club", "president", "leadership", "نادي"] },
  { id: "career", terms: ["goal", "goals", "career", "ambition", "long term", "اهداف", "اهدافه", "هدف", "هدفه", "المهنيه", "طموح"], expand: ["career", "goal", "direction", "specialize"] },
  { id: "principles", terms: ["principles", "philosophy", "approach", "مبادي", "مبادئ", "مبادئه", "فلسفه", "اسلوب"], expand: ["principles", "approach", "architecture", "evidence"] },
  { id: "files", terms: ["file types", "file formats", "files", "documents", "الملفات", "ملفات", "انواع الملفات"], expand: ["pdf", "powerpoint", "word", "images", "documents"] },
  // Arabic visitors ask for "مهاراته" (with the attached pronoun, which normalisation keeps), never seen in the corpus.
  { id: "skills", terms: ["skills", "skill", "skillset", "skill set", "abilities", "capabilities", "competencies", "expertise", "strengths", "good at", "مهارات", "مهاراته", "المهارات", "مهاره", "مهارته", "قدرات", "قدراته", "خبراته التقنيه", "شو بيعرف", "شو بيتقن", "شو بيقدر يعمل", "نقاط قوته", "اتقان"], expand: ["skills", "technical", "capabilities", "مهارات"] },
  { id: "stack", terms: ["stack", "tech stack", "technologies", "technology", "التقنيات", "تقنيات", "التكنولوجيا", "الادوات"], expand: ["stack", "csharp", "aspnet", "python"] },
  { id: "role", terms: ["role", "his role", "contribution", "contributions", "دور", "دوره", "مساهمه", "مساهماته"], expand: ["role", "contributions", "developer"] },
  { id: "workflow", terms: ["workflow", "steps", "process", "how it works", "خطوات", "الخطوات", "اليه", "طريقه عمل"], expand: ["workflow", "understand", "clarification", "structured"] },
  { id: "learning", terms: ["learn", "learns", "discovery", "crawl", "يتعلم", "بيتعلم", "تعلم", "يكتشف"], expand: ["discovery", "learning", "extension", "knowledge"] },
  { id: "offline", terms: ["offline", "without internet", "بدون انترنت", "دون انترنت", "بدون نت", "دون اتصال"], expand: ["offline", "connectivity", "internet"] },
];

/** Words that mark a multi-project or comparison question. */
export const MULTI_PROJECT_MARKERS = ["projects", "apps", "applications", "which project", "compare", "comparison", "across", "both", "مشاريع", "المشاريع", "مشاريعه", "تطبيقات", "التطبيقات", "قارن", "مقارنه", "بين"];

/** Words that refer back to something named earlier in the conversation ("it", "فيه"). The owner ("his") does not count. */
// Palestinian "اله/الها/الو/الهم" (= له/لها/لهم) also point back; they only matter when an earlier turn named a project.
export const REFERENCE_MARKERS = ["it", "its", "this project", "that project", "this one", "there", "فيه", "فيها", "عنه", "عنها", "له", "لها", "اله", "الها", "الو", "الهم", "هاد المشروع", "هذا المشروع", "المشروع هاد", "استخدموها", "استخدمها", "استخدموه"];
