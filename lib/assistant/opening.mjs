// Complete, owner-reviewed facts only. Match the entire question so a project
// mention in a comparison, private question or unrelated request cannot trigger a card.
const facts = [
  [
    /^(?:شو خبراته العمليه|شو خبرته|احكيلي عن خبراته|what s his work experience|what is his work experience|tell me about his experience)$/,
    "يعمل عبد العزيز مهندس برمجيات وذكاء اصطناعي في شركة BIM Home الإماراتية على منتجها BIMROBOTS.",
    "Abdulaziz works as a Software & AI Engineer at BIM Home in the UAE on its BIMROBOTS product.",
  ],
  [
    /^(?:احكيلي عن مشاريعه|شو مشاريعه|شو مشاريع عبد العزيز|tell me about his projects|what are his projects)$/,
    "من مشاريع عبد العزيز وصال لخدمات الأعراس، وDoctor Solution لمساعدة الطلاب على الدراسة.",
    "Abdulaziz’s projects include Wesal for wedding services and Doctor Solution for student learning.",
  ],
  [
    /^(?:explore his ai projects|what are his ai projects|شو مشاريعه بالذكاء الاصطناعي|شو خبرته بالذكاء الاصطناعي)$/,
    "ساهم عبد العزيز في تطوير أدوات للدراسة بالذكاء الاصطناعي في Doctor Solution وفهم محتوى المواقع في SiteAware.",
    "Abdulaziz worked on AI study tools in Doctor Solution and website understanding in SiteAware.",
  ],
  [
    /^(?:شو تقنياته|شو مهاراته|what are his skills|what s his tech stack|what is his backend experience)$/,
    "يركّز عبد العزيز في تطوير الأنظمة الخلفية على C# و.NET وواجهات REST.",
    "Abdulaziz’s backend work focuses on C#, .NET and REST APIs.",
  ],
];
const projects = [
  [
    "وصال|wesal",
    "وصال منصة لاكتشاف قاعات الأفراح وخدمات الأعراس في غزة.",
    "Wesal helps people discover wedding halls and services in Gaza.",
  ],
  [
    "site ?aware|سايت اوير",
    "SiteAware نموذج أولي يفهم بنية المواقع ومحتواها لمساعدة زوّارها.",
    "SiteAware is a prototype that understands a website’s structure and content to help its visitors.",
  ],
  [
    "doctor solution|دكتور سوليوشن",
    "Doctor Solution منصة تعليمية تساعد الطلاب على ترجمة المحاضرات وفهمها والاستعداد للامتحانات.",
    "Doctor Solution helps students translate and understand lectures and prepare for exams.",
  ],
  [
    "bim home",
    "BIM Home شركة إماراتية يعمل فيها عبد العزيز على منتج BIMROBOTS.",
    "BIM Home is the UAE company where Abdulaziz works on BIMROBOTS.",
  ],
];
for (const [name, ar, en] of projects) {
  facts.push([
    new RegExp(
      "^(?:(?:احكيلي عن|احكي عن|حدثني عن|شو|شو هو|شو هي|ما هو|ما هي|what is|what s|tell me about|describe|explain) )?(?:مشروع |منصه )?(?:" +
        name +
        ")(?: project)?$",
    ),
    ar,
    en,
  ]);
}
export function opening(normalized, language) {
  return facts.find(([match]) => match.test(normalized))?.[language === "ar" ? 1 : 2];
}

// Only public, context-free allowlisted questions. Never store visitor text or diagnostics.
export function publicCache() {
  const entries = new Map();
  return {
    get(key, now = Date.now()) {
      const hit = entries.get(key);
      if (hit && hit.until > now) return hit.reply;
      entries.delete(key);
    },
    put(key, reply, now = Date.now()) {
      if (reply.status !== "ANSWERED" || reply.links.length) return;
      if (entries.size >= 48) entries.delete(entries.keys().next().value);
      entries.set(key, { reply, until: now + 300000 });
    },
  };
}
