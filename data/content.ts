export type Locale = "en" | "ar";
export type L = { en: string; ar: string };
const l = (en: string, ar: string): L => ({ en, ar });
export const t = (v: L, locale: Locale) => v[locale];

/* ------------------------------------------------------------------ */
/* Profile                                                             */
/* ------------------------------------------------------------------ */

export const profile = {
  name: l("Abdulaziaz Alkhazendar", "عبد العزيز الخزندار"),
  firstName: l("Abdulaziaz", "عبد العزيز"),
  lastName: l("Alkhazendar", "الخزندار"),
  title: l("Backend Developer & AI Engineer", "مطوّر Backend ومهندس ذكاء اصطناعي"),
  specialization: l(
    ".NET Backend Development · AI Agents · Intelligent Systems",
    "تطوير Backend بـ ‎.NET · وكلاء الذكاء الاصطناعي · الأنظمة الذكية",
  ),
  tagline: l(
    "Building reliable backend systems and intelligent AI-powered solutions that solve real-world problems.",
    "أبني أنظمة Backend موثوقة وحلولاً ذكية مدعومة بالذكاء الاصطناعي تحلّ مشكلات حقيقية.",
  ),
  buildPrefix: l("I build", "أبني"),
  buildPhrases: [
    l("reliable backend systems", "أنظمة Backend موثوقة"),
    l("intelligent AI agents", "وكلاء ذكاء اصطناعي"),
    l("secure REST APIs", "واجهات REST APIs آمنة"),
    l("RAG-powered assistants", "مساعدين مبنيين على RAG"),
    l("AI-driven automation", "أتمتة مدعومة بالذكاء الاصطناعي"),
  ],
  heroIntro: [
    l(
      "I design and build backend systems with C# and ASP.NET Core: REST APIs, relational databases, and the architecture that holds them together. Alongside that, I work with applied AI: large language models, AI agents, RAG, and MCP.",
      "أصمّم وأبني أنظمة Backend باستخدام C#‎ و ASP.NET Core: واجهات REST APIs، قواعد بيانات علائقية، والمعمارية التي تربطها معاً. وإلى جانب ذلك أعمل في الذكاء الاصطناعي التطبيقي: النماذج اللغوية الكبيرة، وكلاء الذكاء الاصطناعي، RAG و MCP.",
    ),
    l(
      "I enjoy bridging traditional software engineering with AI, turning model capabilities into practical, context-aware applications.",
      "أستمتع بالربط بين هندسة البرمجيات التقليدية والذكاء الاصطناعي، وتحويل قدرات النماذج إلى تطبيقات عملية تفهم سياقها.",
    ),
  ],
  heroChips: ["C#", "ASP.NET Core", "Python", "FastAPI", "AI Agents"],
  focusLabel: l("Focus", "التركيز"),
  focus: ["LLMs", "RAG", "MCP", "REST APIs"],
  location: l("Gaza, Palestine", "غزة، فلسطين"),
  email: "aboodkh1313@gmail.com",
  github: "https://github.com/abood-kh1",
  githubHandle: "abood-kh1",
  linkedin: "https://www.linkedin.com/in/abdulaziz-khazendar-526285375",
  linkedinHandle: "in/abdulaziz-khazendar",
  whatsapp: "https://wa.me/970567581412",
  whatsappDisplay: "+970 56 758 1412",
  photo: "/images/profile.jpg",
  cv: "/Abdulaziaz-Alkhazendar-CV.pdf",
};

/* ------------------------------------------------------------------ */
/* UI strings                                                          */
/* ------------------------------------------------------------------ */

export const ui = {
  nav: {
    home: l("Home", "الرئيسية"),
    about: l("About", "عنّي"),
    experience: l("Experience", "الخبرات"),
    projects: l("Projects", "المشاريع"),
    skills: l("Skills", "المهارات"),
    education: l("Education", "التعليم"),
    contact: l("Contact", "تواصل"),
  },
  letsTalk: l("Let's talk", "لنتحدث"),
  viewWork: l("View my work", "شاهد أعمالي"),
  contactMe: l("Contact me", "تواصل معي"),
  downloadCv: l("Download CV", "تحميل السيرة الذاتية"),
  cvMeta: l("PDF · 2 pages", "PDF · صفحتان"),
  openMenu: l("Open menu", "فتح القائمة"),
  closeMenu: l("Close menu", "إغلاق القائمة"),
  toLight: l("Switch to light theme", "التبديل إلى الوضع الفاتح"),
  toDark: l("Switch to dark theme", "التبديل إلى الوضع الداكن"),
  backToTop: l("Back to top", "العودة للأعلى"),
  current: l("Current", "حالياً"),
  currently: l("Currently", "حالياً"),
  areasOfWork: l("Areas of work", "مجالات العمل"),
  responsibilities: l("Responsibilities", "المسؤوليات"),
  showMore: l("Show more", "عرض المزيد"),
  showLess: l("Show less", "عرض أقل"),
  details: l("Details", "التفاصيل"),
  hideDetails: l("Hide details", "إخفاء التفاصيل"),
  github: l("GitHub", "GitHub"),
  featured: l("Featured", "مميّز"),
  problem: l("Problem", "المشكلة"),
  solution: l("Solution", "الحل"),
  keyFeatures: l("Key features", "أهم المزايا"),
  contributions: l("My contributions", "مساهماتي"),
  architecture: l("Architecture", "المعمارية"),
  moreProjects: l("More projects", "مشاريع أخرى"),
  photos: l("photos", "صور"),
  viewGallery: l("Open gallery", "فتح المعرض"),
  close: l("Close", "إغلاق"),
  next: l("Next image", "الصورة التالية"),
  previous: l("Previous image", "الصورة السابقة"),
  galleryEyebrow: l("Gallery", "المعرض"),
  galleryTitle: l("Work gallery", "معرض الأعمال"),
  gallerySub: l("Real screens from the products above. Pick a project, browse its screens, and open any of them full size.", "لقطات حقيقية من المنتجات أعلاه. اختر مشروعاً، تصفّح شاشاته، وافتح أي لقطة بالحجم الكامل."),
  allProjects: l("All", "الكل"),
  openFull: l("View full size", "عرض بالحجم الكامل"),
  pause: l("Pause slideshow", "إيقاف العرض التلقائي"),
  play: l("Play slideshow", "تشغيل العرض التلقائي"),
  projectsShown: l("projects shown", "مشروعاً معروضاً"),
  techCount: l("Technologies & practices", "تقنية وممارسة"),
  coreStack: l("Core stack", "التقنيات الأساسية"),
  copy: l("Copy email", "نسخ البريد"),
  copied: l("Copied", "تم النسخ"),
  localTime: l("Local time", "التوقيت المحلي"),
  navigate: l("Navigate", "التنقل"),
  connect: l("Connect", "تواصل"),
  rights: l("All rights reserved.", "جميع الحقوق محفوظة."),
  builtWith: l("Built with Next.js, TypeScript & Tailwind CSS.", "بُني باستخدام Next.js و TypeScript و Tailwind CSS."),
  email: l("Email", "البريد الإلكتروني"),
  linkedin: l("LinkedIn", "LinkedIn"),
  whatsapp: l("WhatsApp", "واتساب"),
};

/* ------------------------------------------------------------------ */
/* About                                                               */
/* ------------------------------------------------------------------ */

export const about = {
  eyebrow: l("About me", "عنّي"),
  headingA: l("From solid backends", "من Backend متين"),
  headingB: l("to intelligent systems.", "إلى أنظمة ذكية."),
  paragraphs: [
    l(
      "I'm Abdulaziaz Alkhazendar, a Backend Developer and AI Engineer. My core work is C#, ASP.NET Core, REST APIs, relational databases, and software architecture, combined with applied AI: large language models, AI agents, Retrieval-Augmented Generation (RAG), and the Model Context Protocol (MCP).",
      "أنا عبد العزيز الخزندار، مطوّر Backend ومهندس ذكاء اصطناعي. عملي الأساسي في C#‎ و ASP.NET Core وواجهات REST APIs وقواعد البيانات العلائقية ومعمارية البرمجيات، مع الذكاء الاصطناعي التطبيقي: النماذج اللغوية الكبيرة، وكلاء الذكاء الاصطناعي، التوليد المعزّز بالاسترجاع (RAG) وبروتوكول سياق النموذج (MCP).",
    ),
    l(
      "I've contributed to projects in intelligent application assistance, educational technology, booking systems, recruitment platforms, humanitarian coordination, and engineering automation.",
      "ساهمت في مشاريع في مجالات المساعدة الذكية داخل التطبيقات، تقنيات التعليم، أنظمة الحجز، منصات التوظيف، التنسيق الإنساني وأتمتة الأعمال الهندسية.",
    ),
    l(
      "I believe good engineering starts with understanding the problem, choosing the right architecture, and building maintainable solutions that deliver real value.",
      "أؤمن أن الهندسة الجيدة تبدأ بفهم المشكلة، ثم اختيار المعمارية المناسبة، ثم بناء حلول قابلة للصيانة تقدّم قيمة حقيقية.",
    ),
  ],
  currentRole: l("Software & AI Engineer", "مهندس برمجيات وذكاء اصطناعي"),
  currentOrg: "BIM Home",
  currentNote: l(
    "Working where software engineering, AI, and Building Information Modeling meet.",
    "أعمل عند تقاطع هندسة البرمجيات والذكاء الاصطناعي ونمذجة معلومات البناء (BIM).",
  ),
};

export const journey = {
  eyebrow: l("Journey", "الرحلة"),
  heading: l("How I got here", "كيف وصلت إلى هنا"),
  sub: l(
    "Each stage added a layer: from foundations, to backend systems, to the AI that runs on top of them.",
    "كل مرحلة أضافت طبقة: من الأساسيات، إلى أنظمة الـ Backend، إلى الذكاء الاصطناعي الذي يعمل فوقها.",
  ),
  stages: [
    {
      tag: l("Foundations", "الأساسيات"),
      title: l("Academic foundations", "التأسيس الأكاديمي"),
      org: l("Islamic University of Gaza", "الجامعة الإسلامية بغزة"),
      text: l(
        "Studied Information Technology, building a strong base in programming, databases, algorithms, networks, and software engineering.",
        "درست تكنولوجيا المعلومات، وبنيت أساساً قوياً في البرمجة وقواعد البيانات والخوارزميات والشبكات وهندسة البرمجيات.",
      ),
    },
    {
      tag: l("Building", "البناء"),
      title: l("Software development", "تطوير البرمجيات"),
      org: null,
      text: l(
        "Developed web and mobile applications, gaining practical experience in application architecture and database-driven systems.",
        "طوّرت تطبيقات ويب وموبايل، واكتسبت خبرة عملية في معمارية التطبيقات والأنظمة المعتمدة على قواعد البيانات.",
      ),
    },
    {
      tag: l("Going deeper", "تعمّق"),
      title: l("Backend specialization", "التخصص في Backend"),
      org: null,
      text: l(
        "Specialized in backend development with C#, .NET, ASP.NET Core, Entity Framework Core, REST APIs, and relational databases.",
        "تخصصت في تطوير Backend باستخدام C#‎ و ‎.NET و ASP.NET Core و Entity Framework Core وواجهات REST APIs وقواعد البيانات العلائقية.",
      ),
    },
    {
      tag: l("Real systems", "أنظمة حقيقية"),
      title: l("Real-world software systems", "أنظمة برمجية واقعية"),
      org: l("Wesal · BackendInterviewPass · NRCP", "وصال · BackendInterviewPass · NRCP"),
      text: l(
        "Contributed to real platforms, working on business logic, system architecture, authentication, data management, and collaborative development.",
        "ساهمت في منصات حقيقية، وعملت على منطق الأعمال ومعمارية النظام والمصادقة وإدارة البيانات والتطوير ضمن فريق.",
      ),
    },
    {
      tag: l("AI", "ذكاء اصطناعي"),
      title: l("AI engineering", "هندسة الذكاء الاصطناعي"),
      org: l("SiteAware · Dr. Solution · Agent Prompt Architect", "SiteAware · Dr. Solution · Agent Prompt Architect"),
      text: l(
        "Expanded into applied AI: LLM integration, AI agents, RAG, MCP, and intelligent assistance built into real software.",
        "توسّعت في الذكاء الاصطناعي التطبيقي: دمج النماذج اللغوية، وكلاء الذكاء الاصطناعي، RAG و MCP، والمساعدة الذكية داخل برمجيات حقيقية.",
      ),
    },
    {
      tag: l("Now", "الآن"),
      title: l("Professional engineering", "العمل المهني"),
      org: l("BIM Home · Freelance", "BIM Home · عمل حر"),
      text: l(
        "Combining backend development and AI through freelance work and my role at BIM Home, exploring intelligent engineering solutions and automation.",
        "أجمع بين تطوير Backend والذكاء الاصطناعي عبر العمل الحر وعملي في BIM Home، مستكشفاً الحلول الهندسية الذكية والأتمتة.",
      ),
    },
  ],
};

export const expertise = {
  eyebrow: l("Expertise", "الخبرة"),
  heading: l("What I do", "ماذا أقدّم"),
  sub: l(
    "Pick an area to see what it covers and the tools behind it.",
    "اختر مجالاً لترى ما يشمله والأدوات المستخدمة فيه.",
  ),
  areas: [
    {
      name: l("Backend", "Backend"),
      text: l(
        "Structured backend services, secure REST APIs, database-driven applications, and reliable business logic with .NET and Python.",
        "خدمات Backend منظّمة، واجهات REST APIs آمنة، تطبيقات معتمدة على قواعد البيانات، ومنطق أعمال موثوق باستخدام ‎.NET و Python.",
      ),
      tools: ["C#", ".NET 8", "ASP.NET Core Web API", "Entity Framework Core", "Python", "FastAPI", "SignalR", "Dependency Injection"],
    },
    {
      name: l("AI engineering", "هندسة الذكاء الاصطناعي"),
      text: l(
        "Integrating large language models, RAG pipelines, MCP-based integrations, and intelligent assistance into practical applications.",
        "دمج النماذج اللغوية الكبيرة ومسارات RAG وتكاملات MCP والمساعدة الذكية داخل تطبيقات عملية.",
      ),
      tools: ["LLMs", "RAG", "MCP", "Gemini AI", "Prompt Engineering", "Context Engineering", "NLP", "Knowledge Retrieval"],
    },
    {
      name: l("AI agents", "وكلاء الذكاء الاصطناعي"),
      text: l(
        "Building specialized AI agents and reusable skills with structured instructions, context, tools, and task-specific capabilities.",
        "بناء وكلاء ذكاء اصطناعي متخصصين ومهارات قابلة لإعادة الاستخدام، بتعليمات منظّمة وسياق وأدوات وقدرات خاصة بكل مهمة.",
      ),
      tools: ["AI Agents", "Agent Skills", "Claude Code", "OpenAI Codex", "AI Coding Agents", "Task Decomposition"],
    },
    {
      name: l("Architecture", "المعمارية"),
      text: l(
        "Analyzing requirements and designing maintainable architectures with clear responsibilities and technical boundaries.",
        "تحليل المتطلبات وتصميم معماريات قابلة للصيانة بمسؤوليات وحدود تقنية واضحة.",
      ),
      tools: ["Software Architecture", "OOP", "Design Patterns", "Separation of Concerns", "API Architecture", "Requirements Analysis"],
    },
    {
      name: l("Databases", "قواعد البيانات"),
      text: l(
        "Designing relational databases, data models, relationships, validation, and data management workflows.",
        "تصميم قواعد بيانات علائقية ونماذج بيانات وعلاقات وآليات تحقق ومسارات لإدارة البيانات.",
      ),
      tools: ["SQL", "PostgreSQL", "SQL Server", "SQLite", "Database Modeling", "Transactions", "Migrations"],
    },
    {
      name: l("Automation & integration", "الأتمتة والتكامل"),
      text: l(
        "Connecting applications, external services, and AI providers through structured APIs, and automating workflows with AI.",
        "ربط التطبيقات والخدمات الخارجية ومزوّدي الذكاء الاصطناعي عبر واجهات منظّمة، وأتمتة سير العمل بالذكاء الاصطناعي.",
      ),
      tools: ["REST APIs", "API Integration", "AI-powered Automation", "BIM", "Autodesk Revit", "Revit API"],
    },
  ],
};

export const achievements = {
  eyebrow: l("Achievements & leadership", "إنجازات وقيادة"),
  heading: l("Moments that shaped me", "محطات شكّلتني"),
  items: [
    {
      title: l("Academic excellence", "تفوّق أكاديمي"),
      text: l("Graduated with an Excellent grade, ranked 1st in the Faculty of Information Technology at the Islamic University of Gaza.", "تخرّجت بتقدير امتياز وبالترتيب الأول على كلية تكنولوجيا المعلومات في الجامعة الإسلامية بغزة."),
    },
    {
      title: l("Technology Club president", "رئيس النادي التكنولوجي"),
      text: l("Led student teams, technical activities, and knowledge sharing.", "قدت فرقاً طلابية وأنشطة تقنية ومبادرات لتبادل المعرفة."),
    },
    {
      title: l("AI product development", "تطوير منتجات ذكاء اصطناعي"),
      text: l("Built intelligent software for application assistance, education, and developer productivity.", "بنيت برمجيات ذكية للمساعدة داخل التطبيقات والتعليم وإنتاجية المطوّرين."),
    },
    {
      title: l("Startup development", "تطوير شركة ناشئة"),
      text: l("Contributed to Wesal, a startup platform for wedding hall booking and management.", "ساهمت في بناء وصال، منصة ناشئة لحجز وإدارة قاعات الأفراح."),
    },
    {
      title: l("Open source", "مصادر مفتوحة"),
      text: l("Published Agent Prompt Architect, a reusable skill for AI coding agents.", "نشرت Agent Prompt Architect، مهارة قابلة لإعادة الاستخدام لوكلاء البرمجة."),
    },
    {
      title: l("Humanitarian technology", "تقنية إنسانية"),
      text: l("Contributed to a platform for humanitarian coordination and resource distribution.", "ساهمت في منصة لتنسيق العمل الإنساني وتوزيع الموارد."),
    },
  ],
};

export const philosophy = {
  eyebrow: l("How I work", "كيف أعمل"),
  heading: l("Engineering philosophy", "فلسفتي الهندسية"),
  quote: l(
    "Effective software begins with understanding the actual problem, not with writing code.",
    "البرمجيات الجيدة تبدأ بفهم المشكلة الحقيقية، لا بكتابة الكود.",
  ),
  items: [
    {
      title: l("Architecture before complexity", "المعمارية قبل التعقيد"),
      text: l("A well-designed architecture keeps systems easy to maintain, extend, and understand.", "المعمارية المصمّمة جيداً تُبقي الأنظمة سهلة الصيانة والتوسعة والفهم."),
    },
    {
      title: l("AI with purpose", "ذكاء اصطناعي لهدف"),
      text: l("AI should solve a meaningful problem, not be added as a trend.", "الذكاء الاصطناعي يجب أن يحلّ مشكلة حقيقية، لا أن يُضاف لمجرد أنه رائج."),
    },
    {
      title: l("Reliability matters", "الموثوقية أولاً"),
      text: l("Correctness, data integrity, security, and predictable behavior come first.", "الصحة وسلامة البيانات والأمان والسلوك المتوقَّع تأتي أولاً."),
    },
    {
      title: l("Build for real users", "أبني لمستخدمين حقيقيين"),
      text: l("Technology should address real challenges and deliver measurable value.", "التقنية يجب أن تعالج تحديات واقعية وتقدّم قيمة ملموسة."),
    },
    {
      title: l("Continuous improvement", "تحسين مستمر"),
      text: l("Engineering means learning, experimenting, testing, and refining.", "الهندسة تعني التعلّم والتجربة والاختبار والتحسين باستمرار."),
    },
    {
      title: l("Human and AI collaboration", "تعاون الإنسان والذكاء الاصطناعي"),
      text: l("AI agents speed up development, but results still need human judgment, clear requirements, and verification.", "وكلاء الذكاء الاصطناعي يسرّعون التطوير، لكن النتائج تبقى بحاجة لحكم بشري ومتطلبات واضحة وتحقق."),
    },
  ],
  cta: l("Want to see it in practice?", "تريد أن ترى ذلك عملياً؟"),
};

/* ------------------------------------------------------------------ */
/* Experience                                                          */
/* ------------------------------------------------------------------ */

export const experience = {
  eyebrow: l("Career", "المسيرة"),
  heading: l("Professional Experience", "الخبرة المهنية"),
  sub: l(
    "My path spans AI and engineering software, freelance development, a startup platform, and student leadership.",
    "مسيرتي تجمع بين الذكاء الاصطناعي والبرمجيات الهندسية، العمل الحر، منصة ناشئة، والقيادة الطلابية.",
  ),
  items: [
    {
      initials: "BH",
      role: l("Software & AI Engineer", "مهندس برمجيات وذكاء اصطناعي"),
      period: l("Nov 2026 – Present", "نوفمبر 2026 – الآن"),
      org: l("BIM Home", "BIM Home"),
      kind: l("AI & engineering software", "ذكاء اصطناعي وبرمجيات هندسية"),
      current: true,
      listLabel: "areas" as const,
      summary: l(
        "Working at the intersection of software engineering, artificial intelligence, and Building Information Modeling (BIM), exploring intelligent solutions, software integration, and AI-assisted engineering workflows.",
        "أعمل عند تقاطع هندسة البرمجيات والذكاء الاصطناعي ونمذجة معلومات البناء (BIM)، مستكشفاً الحلول الذكية وتكامل البرمجيات وسير العمل الهندسي المدعوم بالذكاء الاصطناعي.",
      ),
      points: [
        l("Contributing to BIMROBOTS, a software and AI initiative in the BIM domain.", "المساهمة في BIMROBOTS، مبادرة برمجيات وذكاء اصطناعي في مجال BIM."),
        l("Artificial intelligence integration and intelligent engineering applications.", "دمج الذكاء الاصطناعي والتطبيقات الهندسية الذكية."),
        l("Software development and automation for BIM-related solutions.", "تطوير البرمجيات والأتمتة لحلول مرتبطة بـ BIM."),
        l("Revit integration and APIs.", "التكامل مع Revit وواجهاته البرمجية."),
        l("AI agents and AI-powered automation in engineering workflows.", "وكلاء الذكاء الاصطناعي والأتمتة الذكية في سير العمل الهندسي."),
        l("Technical research and problem-solving.", "البحث التقني وحل المشكلات."),
      ],
      tags: ["Artificial Intelligence", "AI Agents", "APIs", "Automation", "BIM", "Autodesk Revit"],
    },
    {
      initials: "FL",
      role: l("Freelance Software Developer", "مطوّر برمجيات مستقل"),
      period: l("Jun 2026 – Present", "يونيو 2026 – الآن"),
      org: l("Self-employed", "عمل حر"),
      kind: l("Backend, web applications & AI solutions", "Backend وتطبيقات ويب وحلول ذكاء اصطناعي"),
      current: false,
      listLabel: "resp" as const,
      summary: l(
        "Working independently on software projects, focused on backend engineering, web applications, database-driven systems, and AI-powered solutions.",
        "أعمل بشكل مستقل على مشاريع برمجية، مع تركيز على هندسة الـ Backend وتطبيقات الويب والأنظمة المعتمدة على قواعد البيانات والحلول المدعومة بالذكاء الاصطناعي.",
      ),
      points: [
        l("Developing backend applications and services.", "تطوير تطبيقات وخدمات Backend."),
        l("Designing and implementing REST APIs and relational databases.", "تصميم وتنفيذ واجهات REST APIs وقواعد بيانات علائقية."),
        l("Integrating artificial intelligence into software solutions.", "دمج الذكاء الاصطناعي في الحلول البرمجية."),
        l("Analyzing client requirements and troubleshooting software issues.", "تحليل متطلبات العملاء ومعالجة المشكلات البرمجية."),
        l("Improving system maintainability and reliability.", "تحسين قابلية الصيانة والموثوقية في الأنظمة."),
        l("Using AI-assisted software development workflows.", "استخدام أساليب تطوير مدعومة بالذكاء الاصطناعي."),
      ],
      tags: ["C#", "ASP.NET Core", ".NET", "Python", "FastAPI", "SQL", "PostgreSQL", "Git", "AI Integration"],
    },
    {
      initials: "W",
      role: l("Backend Developer", "مطوّر Backend"),
      period: null,
      org: l("Wesal", "وصال"),
      kind: l("Startup project · wedding hall booking platform", "مشروع ناشئ · منصة حجز قاعات أفراح"),
      current: false,
      listLabel: "resp" as const,
      summary: l(
        "Contributing to Wesal, a digital platform that simplifies wedding hall discovery, booking, and management. Responsible for backend engineering, business logic, database architecture, and intelligent platform features.",
        "أساهم في تطوير وصال، منصة رقمية تبسّط اكتشاف قاعات الأفراح وحجزها وإدارتها. مسؤول عن هندسة الـ Backend ومنطق الأعمال ومعمارية قاعدة البيانات والمزايا الذكية في المنصة.",
      ),
      points: [
        l("Designing the backend architecture and REST APIs with ASP.NET Core.", "تصميم معمارية الـ Backend وواجهات REST APIs باستخدام ASP.NET Core."),
        l("Implementing booking and availability systems that prevent overlapping bookings.", "تنفيذ أنظمة الحجز والتوافر بما يمنع تعارض الحجوزات."),
        l("Implementing concurrency-safe booking operations.", "تنفيذ عمليات حجز آمنة عند التزامن."),
        l("Developing authentication and authorization.", "تطوير المصادقة والصلاحيات."),
        l("Designing relational database models, business logic, and validation.", "تصميم نماذج قاعدة البيانات العلائقية ومنطق الأعمال والتحقق."),
        l("Integrating AI-powered assistance and real-time communication.", "دمج المساعدة الذكية والتواصل اللحظي."),
        l("Writing automated tests.", "كتابة اختبارات آلية."),
        l("Collaborating with frontend developers, designers, and QA engineers.", "التعاون مع مطوّري الواجهات والمصممين ومهندسي الجودة."),
      ],
      tags: ["C#", "ASP.NET Core", "EF Core", "PostgreSQL", "SQL Server", "JWT", "SignalR", "REST APIs", "AI Integration"],
    },
    {
      initials: "TC",
      role: l("President, Technology Club", "رئيس النادي التكنولوجي"),
      period: l("2023 – 2025", "2023 – 2025"),
      org: l("Islamic University of Gaza", "الجامعة الإسلامية بغزة"),
      kind: l("Leadership & student activities", "قيادة وأنشطة طلابية"),
      current: false,
      listLabel: "resp" as const,
      summary: l(
        "Led student technology initiatives and helped build a collaborative environment focused on technical development, innovation, and knowledge sharing.",
        "قدت مبادرات تقنية طلابية وساهمت في بناء بيئة تعاونية تركّز على التطوير التقني والابتكار وتبادل المعرفة.",
      ),
      points: [
        l("Leading and coordinating student teams.", "قيادة وتنسيق الفرق الطلابية."),
        l("Organizing technical workshops and activities.", "تنظيم ورش وأنشطة تقنية."),
        l("Supporting students in developing technical skills.", "دعم الطلبة في تطوير مهاراتهم التقنية."),
        l("Coordinating technology initiatives and promoting teamwork.", "تنسيق المبادرات التقنية وتعزيز العمل الجماعي."),
      ],
      tags: ["Leadership", "Team Coordination", "Workshops", "Communication"],
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export type ProjectCategory = "ai" | "backend" | "fullstack" | "mobile";

export const projectFilters: { id: "all" | ProjectCategory; label: L }[] = [
  { id: "all", label: l("All", "الكل") },
  { id: "ai", label: l("AI", "ذكاء اصطناعي") },
  { id: "backend", label: l("Backend", "Backend") },
  { id: "fullstack", label: l("Full-stack", "Full-stack") },
  { id: "mobile", label: l("Mobile", "موبايل") },
];

export type Screenshot = { src: string; w: number; h: number; caption: L };

export type Project = {
  id: string;
  name: L;
  subtitle: L;
  categories: ProjectCategory[];
  kicker: L;
  featured?: boolean;
  role?: L;
  description: L;
  tags: string[];
  image?: string;
  imageAlt?: L;
  /** Screens shown in the card, the work gallery and the lightbox; w/h are the image's pixel size. */
  gallery?: Screenshot[];
  panel?: string[];
  github?: string;
  problem?: L;
  solution?: L;
  features?: L[];
  contributions?: L[];
  architecture?: string[];
};

export const projectsSection = {
  eyebrow: l("Work", "الأعمال"),
  heading: l("Selected Projects", "مشاريع مختارة"),
  sub: l(
    "Products and backend systems I've built and contributed to, from AI-powered assistance to booking logic and APIs.",
    "منتجات وأنظمة Backend بنيتها وساهمت فيها، من المساعدة الذكية إلى منطق الحجز والواجهات البرمجية.",
  ),
};

export const projects: Project[] = [
  {
    id: "siteaware",
    name: l("SiteAware", "SiteAware"),
    subtitle: l("AI Application Intelligence Platform", "منصة ذكاء تطبيقات مدعومة بالذكاء الاصطناعي"),
    categories: ["ai", "fullstack"],
    kicker: l("AI · AI Agents", "ذكاء اصطناعي · وكلاء"),
    featured: true,
    role: l("Backend Developer & AI Engineer · Graduation project", "مطوّر Backend ومهندس ذكاء اصطناعي · مشروع التخرج"),
    description: l(
      "An AI-powered platform that learns and understands web applications, discovers their structure and navigation paths, and gives users contextual assistance grounded in what the application actually contains.",
      "منصة مدعومة بالذكاء الاصطناعي تتعلّم تطبيقات الويب وتفهمها، تكتشف بنيتها ومسارات التنقل فيها، وتقدّم للمستخدم مساعدة سياقية مبنية على ما يحتويه التطبيق فعلاً.",
    ),
    tags: ["Python", "FastAPI", "TypeScript", "React", "Chrome Extension APIs", "Gemini AI", "RAG", "PostgreSQL", "SQLite"],
    image: "/images/projects/siteaware-01-university.webp",
    imageAlt: l("SiteAware assistant answering inside a university student portal", "مساعد SiteAware يجيب داخل بوابة طلاب جامعية"),
    gallery: [
      { src: "/images/projects/siteaware-01-university.webp", w: 1672, h: 937, caption: l("Assistant inside a university student portal", "المساعد داخل بوابة طلاب جامعية") },
      { src: "/images/projects/siteaware-02-academy.webp", w: 1672, h: 937, caption: l("Embedded in an academy dashboard", "مدمج في لوحة تحكم أكاديمية تعليمية") },
      { src: "/images/projects/siteaware-03-palcert.webp", w: 1672, h: 937, caption: l("Integration demo on a certificate verification site", "عرض تكامل على موقع للتحقق من الشهادات") },
    ],
    problem: l(
      "Complex web applications are hard to navigate, documentation goes out of date, and generic AI assistants lack application-specific context, so they can give inaccurate navigation instructions.",
      "تطبيقات الويب المعقدة صعبة التنقل، والتوثيق يتقادم، والمساعدون العامّون يفتقرون لسياق التطبيق نفسه فيقدّمون أحياناً إرشادات غير دقيقة.",
    ),
    solution: l(
      "SiteAware learns an application through browser-based discovery, analyzes DOM and ARIA information, builds an application-specific knowledge base, and answers with guidance grounded in that knowledge.",
      "يتعلّم SiteAware التطبيق عبر الاستكشاف من المتصفح، يحلّل معلومات DOM و ARIA، يبني قاعدة معرفة خاصة بالتطبيق، ويجيب بإرشادات مستندة إلى تلك المعرفة.",
    ),
    features: [
      l("Automated application discovery", "استكشاف آلي للتطبيق"),
      l("DOM and ARIA analysis", "تحليل DOM و ARIA"),
      l("Application-specific knowledge bases with RAG", "قواعد معرفة خاصة بكل تطبيق مع RAG"),
      l("Context-aware assistance and navigation guidance", "مساعدة سياقية وإرشاد في التنقل"),
      l("Chrome extension and embeddable assistant widget", "إضافة Chrome وودجت مساعد قابل للتضمين"),
      l("Owner administration tools", "أدوات إدارة لمالك التطبيق"),
      l("Evidence-grounded answers", "إجابات مستندة إلى أدلة"),
      l("Privacy-aware processing and session security", "معالجة تراعي الخصوصية وأمان الجلسات"),
    ],
    architecture: [
      "Browser Extension",
      "Content Scripts",
      "Discovery Engine",
      "Application Intelligence Layer",
      "Knowledge Base",
      "Retrieval Engine",
      "AI Reasoning Layer",
      "FastAPI Backend",
      "Assistant Widget",
      "Owner Administration Studio",
    ],
  },
  {
    id: "wesal",
    name: l("Wesal", "وصال"),
    subtitle: l("Wedding Hall Booking Platform", "منصة حجز قاعات الأفراح"),
    categories: ["backend", "ai"],
    kicker: l("Backend · Marketplace", "Backend · منصة حجز"),
    featured: true,
    role: l("Backend Developer · Startup platform", "مطوّر Backend · منصة ناشئة"),
    description: l(
      "A wedding hall booking platform that connects customers with hall owners through booking, availability management, and AI-assisted discovery.",
      "منصة لحجز قاعات الأفراح تربط العملاء بأصحاب القاعات عبر الحجز وإدارة التوافر والاكتشاف المدعوم بالذكاء الاصطناعي.",
    ),
    tags: ["C#", "ASP.NET Core Web API", "EF Core", "PostgreSQL", "SQL Server", "JWT", "SignalR", "React", "TypeScript"],
    image: "/images/projects/wesal-01-home.webp",
    imageAlt: l("Wesal home page", "الصفحة الرئيسية لمنصة وصال"),
    gallery: [
      { src: "/images/projects/wesal-01-home.webp", w: 1898, h: 926, caption: l("Home page", "الصفحة الرئيسية") },
      { src: "/images/projects/wesal-02-assistant.webp", w: 1898, h: 924, caption: l("Mabrouk, the AI assistant", "المساعد الذكي «مبروك»") },
      { src: "/images/projects/wesal-03-user-dashboard.webp", w: 1920, h: 928, caption: l("Customer dashboard", "لوحة تحكم العميل") },
      { src: "/images/projects/wesal-04-bookings.webp", w: 1902, h: 923, caption: l("Booking requests", "طلبات الحجز") },
      { src: "/images/projects/wesal-05-owner-dashboard.webp", w: 1896, h: 923, caption: l("Hall owner dashboard", "لوحة تحكم صاحب القاعة") },
      { src: "/images/projects/wesal-06-calendar.webp", w: 1917, h: 927, caption: l("Booking calendar", "تقويم الحجوزات") },
      { src: "/images/projects/wesal-07-messages.webp", w: 1917, h: 924, caption: l("Messages", "الرسائل") },
    ],
    problem: l(
      "Wedding hall information is scattered and booking depends on manual communication, so customers struggle to compare options and owners risk conflicting reservations.",
      "معلومات القاعات مبعثرة والحجز يعتمد على التواصل اليدوي، فيصعب على العملاء المقارنة ويتعرّض أصحاب القاعات لتعارض الحجوزات.",
    ),
    solution: l(
      "A centralized platform with structured hall information, availability management, secure reservations, and an AI assistant for hall discovery.",
      "منصة مركزية بمعلومات منظّمة عن القاعات، وإدارة للتوافر، وحجوزات آمنة، ومساعد ذكي لاكتشاف القاعات.",
    ),
    features: [
      l("Hall discovery with search and filtering", "اكتشاف القاعات مع بحث وتصفية"),
      l("Hourly booking and availability management", "حجز بالساعة وإدارة التوافر"),
      l("Owner dashboards and external booking management", "لوحات تحكم للمالكين وإدارة الحجوزات الخارجية"),
      l("Ratings, reviews, and real-time messaging", "تقييمات ومراجعات ومراسلة لحظية"),
      l("Role-based access control", "صلاحيات حسب الدور"),
      l("AI-powered wedding hall assistant", "مساعد ذكي لقاعات الأفراح"),
      l("Arabic and English support", "دعم العربية والإنجليزية"),
    ],
    contributions: [
      l("Backend architecture and API development", "معمارية الـ Backend وتطوير الواجهات"),
      l("Booking and availability services", "خدمات الحجز والتوافر"),
      l("Booking conflict prevention and transaction-safe operations", "منع تعارض الحجوزات وعمليات آمنة ضمن معاملات"),
      l("Authentication and authorization", "المصادقة والصلاحيات"),
      l("Database modeling and data consistency", "نمذجة قاعدة البيانات واتساق البيانات"),
      l("AI integration and real-time communication", "دمج الذكاء الاصطناعي والتواصل اللحظي"),
      l("Automated backend testing", "اختبارات آلية للـ Backend"),
    ],
  },
  {
    id: "dr-solution",
    name: l("Dr. Solution", "Dr. Solution"),
    subtitle: l("AI-Powered Learning Platform", "منصة تعليمية مدعومة بالذكاء الاصطناعي"),
    categories: ["ai"],
    kicker: l("AI · EdTech", "ذكاء اصطناعي · تعليم"),
    featured: true,
    role: l("Co-developer", "مطوّر مشارك"),
    description: l(
      "An educational platform that turns academic materials into explanations, summaries, study questions, and flashcards, so students spend less time organizing content and more time understanding it.",
      "منصة تعليمية تحوّل المواد الأكاديمية إلى شروحات وملخصات وأسئلة مراجعة وبطاقات تعليمية، ليقضي الطالب وقتاً أقل في تنظيم المحتوى وأكثر في فهمه.",
    ),
    tags: ["Python", "FastAPI", "Gemini AI", "JavaScript", "IndexedDB", "OCR", "Service Workers", "Docker"],
    image: "/images/projects/dr-solution-01-assistant.webp",
    imageAlt: l("Dr. Solution study assistant answering from an uploaded lecture", "مساعد الدراسة في Dr. Solution يجيب من محاضرة مرفوعة"),
    gallery: [
      { src: "/images/projects/dr-solution-01-assistant.webp", w: 1908, h: 923, caption: l("AI study assistant that cites its sources", "مساعد الدراسة الذكي مع ذكر المصادر") },
      { src: "/images/projects/dr-solution-02-start.webp", w: 1920, h: 923, caption: l("Start screen: add a lecture or a YouTube video", "البداية: إضافة محاضرة أو فيديو يوتيوب") },
      { src: "/images/projects/dr-solution-03-upload.webp", w: 1908, h: 914, caption: l("Lecture upload wizard", "معالج رفع المحاضرة") },
      { src: "/images/projects/dr-solution-04-question-bank.webp", w: 1918, h: 924, caption: l("Question bank and quiz builder", "بنك الأسئلة وإنشاء الاختبارات") },
    ],
    problem: l(
      "Academic materials are long, spread across formats, and time-consuming to summarize and organize by hand.",
      "المواد الأكاديمية طويلة وموزّعة على صيغ مختلفة، وتلخيصها وتنظيمها يدوياً يستهلك وقتاً كبيراً.",
    ),
    solution: l(
      "An AI-powered learning environment that analyzes educational content and converts it into structured study materials and interactive tools.",
      "بيئة تعلّم مدعومة بالذكاء الاصطناعي تحلّل المحتوى التعليمي وتحوّله إلى مواد دراسية منظّمة وأدوات تفاعلية.",
    ),
    features: [
      l("PDF, PowerPoint, and Word document processing", "معالجة ملفات PDF و PowerPoint و Word"),
      l("Image analysis, OCR, and text extraction", "تحليل الصور و OCR واستخراج النصوص"),
      l("YouTube educational content analysis", "تحليل محتوى يوتيوب التعليمي"),
      l("AI-generated explanations and summaries", "شروحات وملخصات مولّدة بالذكاء الاصطناعي"),
      l("Interactive flashcards and study questions", "بطاقات تعليمية تفاعلية وأسئلة مراجعة"),
      l("Subject and chapter organization with notes and highlights", "تنظيم المواد والفصول مع ملاحظات وتظليل"),
      l("Progress tracking and a local library", "تتبّع التقدّم ومكتبة محلية"),
      l("Resumable processing and offline-friendly storage", "معالجة قابلة للاستكمال وتخزين يعمل دون اتصال"),
      l("Study assistant that answers from the uploaded material and cites it", "مساعد دراسة يجيب من المادة المرفوعة ويذكر مصدرها"),
      l("Library backup and restore with Google Drive", "نسخ المكتبة واستعادتها عبر Google Drive"),
    ],
  },
  {
    id: "agent-prompt-architect",
    name: l("Agent Prompt Architect", "Agent Prompt Architect"),
    subtitle: l("AI Agent Skill", "مهارة لوكلاء الذكاء الاصطناعي"),
    categories: ["ai"],
    kicker: l("AI Agents · Developer Tools", "وكلاء · أدوات مطوّرين"),
    description: l(
      "An AI agent skill that turns ambiguous requirements into structured, precise, execution-ready prompts for AI coding agents.",
      "مهارة لوكلاء الذكاء الاصطناعي تحوّل المتطلبات الغامضة إلى تعليمات منظّمة ودقيقة وجاهزة للتنفيذ لوكلاء البرمجة.",
    ),
    tags: ["AI Agents", "Prompt Engineering", "Context Engineering", "LLMs", "Agent Skills", "Claude Code"],
    panel: ["Analyze intent", "Detect ambiguity", "Ask clarifying questions", "Generate structured prompt"],
    github: "https://github.com/abood-kh1/Agent-Prompt-Architect",
    problem: l(
      "Users often give AI agents incomplete instructions, which leads to unnecessary assumptions, inconsistent output, and extra iterations.",
      "كثيراً ما يعطي المستخدمون وكلاء الذكاء الاصطناعي تعليمات ناقصة، فتكثر الافتراضات وتتفاوت النتائج وتزيد جولات التعديل.",
    ),
    solution: l(
      "A reusable skill that analyzes intent, asks the right clarifying questions, and produces actionable instructions with constraints and acceptance criteria.",
      "مهارة قابلة لإعادة الاستخدام تحلّل القصد وتطرح الأسئلة التوضيحية المناسبة، ثم تنتج تعليمات قابلة للتنفيذ مع القيود ومعايير القبول.",
    ),
    features: [
      l("User intent analysis", "تحليل قصد المستخدم"),
      l("Requirement clarification and ambiguity detection", "توضيح المتطلبات وكشف الغموض"),
      l("Structured prompt generation", "توليد تعليمات منظّمة"),
      l("Task decomposition and role definition", "تفكيك المهام وتحديد الأدوار"),
      l("Constraints and acceptance criteria", "القيود ومعايير القبول"),
      l("Reusable skill architecture", "بنية مهارة قابلة لإعادة الاستخدام"),
    ],
  },
  {
    id: "backend-interview-pass",
    name: l("BackendInterviewPass", "BackendInterviewPass"),
    subtitle: l("Recruitment & Technical Assessment Platform", "منصة توظيف وتقييم تقني"),
    categories: ["backend"],
    kicker: l("Backend · Recruitment", "Backend · توظيف"),
    role: l("Backend Developer", "مطوّر Backend"),
    description: l(
      "A recruitment platform where HR professionals publish opportunities and assessments, and job seekers build technical profiles, manage their skills, and apply for positions.",
      "منصة توظيف ينشر فيها مسؤولو الموارد البشرية الفرص والتقييمات، ويبني فيها الباحثون عن عمل ملفاتهم التقنية ويديرون مهاراتهم ويتقدّمون للوظائف.",
    ),
    tags: ["C#", ".NET 8", "ASP.NET Core Web API", "EF Core", "SQLite", "JWT", "AutoMapper", "Swagger"],
    image: "/images/projects/backend-interview-pass-cover.png",
    imageAlt: l("BackendInterviewPass cover", "غلاف BackendInterviewPass"),
    gallery: [
      { src: "/images/projects/backend-interview-pass-cover.png", w: 1892, h: 910, caption: l("Platform overview", "نظرة عامة على المنصة") },
    ],
    features: [
      l("HR and job seeker accounts with role-based authentication", "حسابات للموارد البشرية والباحثين عن عمل مع مصادقة حسب الدور"),
      l("Candidate profiles and technical skills management", "ملفات المرشحين وإدارة المهارات التقنية"),
      l("Technical assessments and job opportunities", "تقييمات تقنية وفرص عمل"),
      l("Application management", "إدارة طلبات التقديم"),
      l("Secure REST APIs with input validation", "واجهات REST APIs آمنة مع تحقق من المدخلات"),
      l("Swagger API documentation", "توثيق الواجهات عبر Swagger"),
    ],
    contributions: [
      l("Backend architecture, API design and implementation", "معمارية الـ Backend وتصميم وتنفيذ الواجهات"),
      l("Relational database modeling", "نمذجة قاعدة البيانات العلائقية"),
      l("Authentication and authorization", "المصادقة والصلاحيات"),
      l("DTO design and object mapping", "تصميم DTOs وتحويل الكائنات"),
      l("Business logic, error handling, and validation", "منطق الأعمال ومعالجة الأخطاء والتحقق"),
    ],
  },
  {
    id: "nrcp",
    name: l("NRCP", "NRCP"),
    subtitle: l("Needs & Resource Coordination Platform", "منصة تنسيق الاحتياجات والموارد"),
    categories: ["fullstack"],
    kicker: l("Humanitarian Tech · Full-stack", "تقنية إنسانية · Full-stack"),
    role: l("Full-stack Contributor", "مساهم Full-stack"),
    description: l(
      "A coordination platform connecting humanitarian institutions, citizens, and decision-makers to improve resource distribution, prevent duplication, and reveal coverage gaps.",
      "منصة تنسيق تربط المؤسسات الإنسانية والمواطنين وصنّاع القرار لتحسين توزيع الموارد ومنع الازدواجية وكشف فجوات التغطية.",
    ),
    tags: ["Full-stack", "Dashboards", "Role-based workflows", "Analytics", "Arabic-first UI"],
    image: "/images/projects/ncrp-cover.png",
    imageAlt: l("NRCP platform cover", "غلاف منصة NRCP"),
    gallery: [
      { src: "/images/projects/ncrp-cover.png", w: 1892, h: 962, caption: l("Platform overview", "نظرة عامة على المنصة") },
      { src: "/images/projects/ncrp-dashboard.png", w: 1881, h: 967, caption: l("Institution dashboard", "لوحة تحكم المؤسسة") },
      { src: "/images/projects/ncrp-planning.png", w: 1887, h: 970, caption: l("Distribution planning", "تخطيط التوزيع") },
      { src: "/images/projects/ncrp-citizen.png", w: 1882, h: 965, caption: l("Citizen workspace", "مساحة المواطن") },
      { src: "/images/projects/ncrp-register.png", w: 1920, h: 963, caption: l("Citizen registration", "تسجيل المواطنين") },
      { src: "/images/projects/ncrp-analytics.png", w: 1878, h: 961, caption: l("Analytics and reporting", "التحليلات والتقارير") },
    ],
    github: "https://github.com/abood-kh1/NRCP",
    problem: l(
      "Aid distribution suffers from duplication, weak coordination between institutions, unequal geographic coverage, and fragmented citizen registration.",
      "توزيع المساعدات يعاني من الازدواجية، وضعف التنسيق بين المؤسسات، وتفاوت التغطية الجغرافية، وتشتّت تسجيل المواطنين.",
    ),
    solution: l(
      "A unified platform that coordinates distribution processes, improves visibility, and supports better-informed resource allocation.",
      "منصة موحّدة تنسّق عمليات التوزيع وتزيد الشفافية وتدعم قرارات أفضل في تخصيص الموارد.",
    ),
    features: [
      l("Citizen registration", "تسجيل المواطنين"),
      l("Institutional dashboards and administrative workspaces", "لوحات تحكم للمؤسسات ومساحات عمل إدارية"),
      l("Distribution planning and duplicate detection", "تخطيط التوزيع وكشف التكرار"),
      l("Geographic coverage management", "إدارة التغطية الجغرافية"),
      l("Attendance tracking and delivery confirmation", "تتبّع الحضور وتأكيد الاستلام"),
      l("Analytics and reporting", "تحليلات وتقارير"),
      l("Arabic-first interface", "واجهة عربية أولاً"),
    ],
    contributions: [
      l("Planning and coordination workflows", "مسارات التخطيط والتنسيق"),
      l("Citizen registration processes", "إجراءات تسجيل المواطنين"),
      l("Business logic and distribution validation", "منطق الأعمال والتحقق من التوزيع"),
      l("Dashboard features and data management", "مزايا لوحات التحكم وإدارة البيانات"),
    ],
  },
];

export const moreProjects: Project[] = [
  {
    id: "interview-system",
    name: l("Interview Experience Enhancement System", "نظام تحسين تجربة المقابلات"),
    subtitle: l("EdTech · Technical Assessment", "تعليم · تقييم تقني"),
    categories: ["backend"],
    kicker: l("EdTech", "تعليم"),
    description: l(
      "A system that improves interview preparation through structured practice sessions, technical question management, candidate assessment, and feedback.",
      "نظام يحسّن الاستعداد للمقابلات عبر جلسات تدريب منظّمة، وإدارة للأسئلة التقنية، وتقييم للمرشحين، وتغذية راجعة.",
    ),
    tags: ["Assessment", "Practice sessions", "Feedback"],
  },
  {
    id: "qibla",
    name: l("Qibla", "القبلة"),
    subtitle: l("Android Application", "تطبيق أندرويد"),
    categories: ["mobile"],
    kicker: l("Mobile", "موبايل"),
    description: l(
      "An Android utility that determines the Qibla direction using device sensors and location.",
      "تطبيق أندرويد يحدّد اتجاه القبلة باستخدام حسّاسات الجهاز والموقع.",
    ),
    tags: ["Android", "Java", "Device Sensors"],
  },
  {
    id: "sensor-gps",
    name: l("Sensor & GPS App", "تطبيق الحسّاسات و GPS"),
    subtitle: l("Android Application", "تطبيق أندرويد"),
    categories: ["mobile"],
    kicker: l("Mobile · Device Integration", "موبايل · تكامل مع الجهاز"),
    description: l(
      "An Android application that reads and processes real-time sensor readings and GPS information.",
      "تطبيق أندرويد يقرأ ويعالج قراءات الحسّاسات ومعلومات GPS لحظياً.",
    ),
    tags: ["Android", "GPS", "Device Sensors"],
  },
  {
    id: "adhkar",
    name: l("Morning & Evening Adhkar", "أذكار الصباح والمساء"),
    subtitle: l("Android Application", "تطبيق أندرويد"),
    categories: ["mobile"],
    kicker: l("Mobile", "موبايل"),
    description: l(
      "An offline-friendly Android app that presents morning and evening remembrances in a simple, accessible interface.",
      "تطبيق أندرويد يعمل دون اتصال ويعرض أذكار الصباح والمساء بواجهة بسيطة وسهلة.",
    ),
    tags: ["Android", "Kotlin"],
  },
];

/* ------------------------------------------------------------------ */
/* Skills                                                              */
/* ------------------------------------------------------------------ */

export const skills = {
  eyebrow: l("Toolkit", "الأدوات"),
  heading: l("Skills & Stack", "المهارات والتقنيات"),
  sub: l(
    "The languages, frameworks, and practices I use to build backend systems and the AI that runs on top of them.",
    "اللغات والأطر والممارسات التي أستخدمها لبناء أنظمة الـ Backend والذكاء الاصطناعي الذي يعمل فوقها.",
  ),
  marquee: [
    ["C#", ".NET 8", "ASP.NET Core", "EF Core", "Python", "FastAPI", "SignalR", "PostgreSQL", "SQL Server", "SQLite", "JWT", "Swagger"],
    ["LLMs", "AI Agents", "RAG", "MCP", "Gemini AI", "Prompt Engineering", "Claude Code", "Docker", "Git", "GitHub", "React", "TypeScript"],
  ],
  groups: [
    {
      title: l("Backend Engineering", "هندسة الـ Backend"),
      blurb: l("APIs and services on .NET and Python.", "واجهات وخدمات على ‎.NET و Python."),
      core: ["C#", "ASP.NET Core"],
      items: ["C#", ".NET 8", "ASP.NET Core", "ASP.NET Core Web API", "REST APIs", "Entity Framework Core", "Python", "FastAPI", "SignalR", "Dependency Injection"],
    },
    {
      title: l("Artificial Intelligence", "الذكاء الاصطناعي"),
      blurb: l("Applied AI that is grounded and useful.", "ذكاء اصطناعي تطبيقي مفيد ومستند إلى معرفة."),
      core: ["AI Agents", "RAG"],
      items: ["AI Agents", "LLMs", "RAG", "MCP", "Prompt Engineering", "Context Engineering", "Gemini AI", "NLP", "Knowledge Retrieval", "Agent Skills", "AI-powered Automation"],
    },
    {
      title: l("Databases", "قواعد البيانات"),
      blurb: l("Relational data modelled for integrity.", "بيانات علائقية مصمّمة لضمان السلامة."),
      core: ["PostgreSQL"],
      items: ["SQL", "PostgreSQL", "SQL Server", "SQLite", "IndexedDB", "Relational Database Design", "Database Modeling", "Transaction Management", "Migrations"],
    },
    {
      title: l("Architecture & Engineering", "المعمارية والهندسة"),
      blurb: l("Structure that keeps codebases easy to change.", "بنية تُبقي الكود سهل التعديل."),
      core: [],
      items: ["Software Architecture", "OOP", "Design Patterns", "Separation of Concerns", "API Architecture", "Requirements Analysis", "Data Structures & Algorithms", "Automated Testing", "Integration Testing", "Concurrency Management"],
    },
    {
      title: l("Security & Identity", "الأمان والهوية"),
      blurb: l("Safe by default.", "آمن افتراضياً."),
      core: [],
      items: ["Authentication", "Authorization", "JWT", "RBAC", "API Security", "Input Validation", "Data Privacy"],
    },
    {
      title: l("Frontend & Mobile", "الواجهات والموبايل"),
      blurb: l("Enough frontend to ship end to end.", "ما يكفي من الواجهات لإنجاز المنتج كاملاً."),
      core: [],
      items: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "React Native", "Android", "Java", "Kotlin", "Chrome Extensions"],
    },
    {
      title: l("Cloud & Tools", "السحابة والأدوات"),
      blurb: l("From commit to deploy.", "من الـ commit حتى النشر."),
      core: [],
      items: ["Git", "GitHub", "Docker", "Swagger", "Postman", "Visual Studio", "VS Code", "Render", "Vercel"],
    },
    {
      title: l("AI Development Tools", "أدوات التطوير بالذكاء الاصطناعي"),
      blurb: l("AI-assisted debugging, testing, and analysis.", "تصحيح واختبار وتحليل بمساعدة الذكاء الاصطناعي."),
      core: [],
      items: ["Claude Code", "OpenAI Codex", "ChatGPT", "Google Gemini", "AI Coding Agents"],
    },
    {
      title: l("BIM & Engineering Tech", "BIM والتقنيات الهندسية"),
      blurb: l("Where software meets engineering workflows.", "حيث تلتقي البرمجيات بسير العمل الهندسي."),
      core: [],
      items: ["BIM", "Autodesk Revit", "Revit API Fundamentals", "Engineering Automation"],
    },
  ],
  softTitle: l("Soft skills", "المهارات الشخصية"),
  soft: [
    l("Problem Solving", "حل المشكلات"),
    l("Analytical Thinking", "التفكير التحليلي"),
    l("Team Leadership", "قيادة الفرق"),
    l("Collaboration", "العمل الجماعي"),
    l("Communication", "التواصل"),
    l("Technical Research", "البحث التقني"),
    l("Project Coordination", "تنسيق المشاريع"),
    l("Adaptability", "التكيّف"),
    l("Continuous Learning", "التعلّم المستمر"),
    l("Time Management", "إدارة الوقت"),
  ],
};

/* ------------------------------------------------------------------ */
/* Education                                                           */
/* ------------------------------------------------------------------ */

export const education = {
  eyebrow: l("Growth", "التطوّر"),
  heading: l("Education & Professional Development", "التعليم والتطوير المهني"),
  sub: l(
    "My academic background, and the training that shaped how I communicate, lead, and work with people.",
    "خلفيتي الأكاديمية، والتدريبات التي شكّلت أسلوبي في التواصل والقيادة والعمل مع الناس.",
  ),
  degreeLabel: l("Bachelor's degree · Mobile Computing and Smart Device Applications", "بكالوريوس · الحوسبة المتنقلة وتطبيقات الأجهزة الذكية"),
  university: l("Islamic University of Gaza", "الجامعة الإسلامية بغزة"),
  faculty: l("Faculty of Information Technology", "كلية تكنولوجيا المعلومات"),
  facts: [
    { k: l("Period", "الفترة"), v: l("2022 – 2026", "2022 – 2026") },
    { k: l("Grade", "التقدير"), v: l("Excellent", "امتياز") },
    { k: l("Rank in faculty", "الترتيب على الكلية"), v: l("1st", "الأول") },
  ],
  gradProjectLabel: l("Graduation project", "مشروع التخرج"),
  gradProject: l("SiteAware — AI Application Intelligence Platform", "SiteAware — منصة ذكاء تطبيقات مدعومة بالذكاء الاصطناعي"),
  areasLabel: l("Academic areas", "المجالات الأكاديمية"),
  areas: [
    l("Software Engineering", "هندسة البرمجيات"),
    l("Software Architecture", "معمارية البرمجيات"),
    l("Database Systems", "أنظمة قواعد البيانات"),
    l("Data Structures & Algorithms", "هياكل البيانات والخوارزميات"),
    l("Web Development", "تطوير الويب"),
    l("Mobile Development", "تطوير تطبيقات الموبايل"),
    l("Computer Networks", "شبكات الحاسوب"),
    l("Information Security", "أمن المعلومات"),
    l("Distributed Systems", "الأنظمة الموزّعة"),
    l("Cloud Computing", "الحوسبة السحابية"),
    l("Software Testing", "اختبار البرمجيات"),
    l("Object-Oriented Programming", "البرمجة كائنية التوجه"),
  ],
  trainingTitle: l("Training & community programs", "تدريبات وبرامج مجتمعية"),
  trainingNote: l(
    "These programs complement my technical background with communication, leadership, teamwork, and community-oriented problem-solving.",
    "هذه البرامج تكمل خلفيتي التقنية بمهارات التواصل والقيادة والعمل الجماعي وحل المشكلات المجتمعية.",
  ),
  training: [
    l("Training of Trainers (ToT)", "تدريب المدربين (ToT)"),
    l("Psychological First Aid (PFA)", "الإسعاف النفسي الأولي (PFA)"),
    l("Case Management", "إدارة الحالة"),
    l("PTSD-related training", "تدريب متعلق باضطراب ما بعد الصدمة"),
    l("TRT", "TRT"),
    l("Youth Rights", "حقوق الشباب"),
    l("Youth, Peace, and Security", "الشباب والسلام والأمن"),
  ],
  objectiveTitle: l("Career objective", "الهدف المهني"),
  objective: l(
    "To grow into an advanced Backend Developer and AI Engineer who designs, builds, and deploys intelligent software systems that combine reliable backend architecture with modern AI, and to do that alongside experienced engineering teams on products that matter.",
    "أن أصبح مطوّر Backend ومهندس ذكاء اصطناعي متقدّماً يصمّم ويبني وينشر أنظمة برمجية ذكية تجمع بين معمارية Backend موثوقة والذكاء الاصطناعي الحديث، وأن أفعل ذلك مع فرق هندسية خبيرة على منتجات ذات أثر.",
  ),
};

/* ------------------------------------------------------------------ */
/* Contact & footer                                                    */
/* ------------------------------------------------------------------ */

export const contact = {
  eyebrow: l("Contact", "تواصل"),
  headingA: l("Let's build", "لنبنِ معاً"),
  headingB: l("something intelligent.", "شيئاً ذكياً."),
  sub: l(
    "Whether it's a role, a project, or a technical question, my inbox is open. Write a message here or reach me on any of the channels below.",
    "سواء كانت فرصة عمل أو مشروعاً أو سؤالاً تقنياً، بريدي مفتوح. اكتب رسالة هنا أو تواصل معي عبر أي قناة من القنوات أدناه.",
  ),
  formTitle: l("Send a message", "أرسل رسالة"),
  formNote: l("Opens your email app with the message ready to send.", "يفتح تطبيق البريد لديك والرسالة جاهزة للإرسال."),
  name: l("Your name", "اسمك"),
  emailField: l("Email", "البريد الإلكتروني"),
  message: l("Message", "الرسالة"),
  send: l("Send message", "إرسال الرسالة"),
  subject: l("Message from your portfolio", "رسالة من موقعك الشخصي"),
};

export const footer = {
  taglineA: l("Building reliable software,", "أبني برمجيات موثوقة،"),
  taglineB: l("made intelligent.", "وأجعلها ذكية."),
};
