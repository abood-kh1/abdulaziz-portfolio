---
id: "06-wesal"
title: "Wesal"
category: "project"
status: "owner-approved"
visibility: "public-professional"
reviewed_as_of: "2026-12-18"
languages: ["en", "ar"]
source: "owner-reviewed portfolio knowledge"
---

# Wesal — Wedding Hall Discovery and Booking Platform (وصال)

## Project identity
Collaborative startup project serving Gaza, Palestine. Role: Backend Developer. Status: Functional Prototype as of December 18, 2026. Approved demo: https://wesal-platform-alpha.vercel.app/

## Purpose
Wesal connects customers searching for wedding halls with venue owners, supporting hall discovery, comparison, information, availability, reservation management and communication. It addresses fragmented information, manual coordination and inconsistent availability in wedding planning.

## Stack and architecture
C#, .NET, ASP.NET Core Web API, EF Core, LINQ, REST APIs, dependency injection; SQL Server in earlier development and PostgreSQL/Neon later; database migrations, transactions and relational modeling. JWT, role-based authorization and ownership checks. SignalR and real-time messaging. React/TypeScript frontend, Render, Neon, Git/GitHub.
The backend separates API endpoints, services, business rules, access control and database persistence.

## Booking and hall management
Hall management covers information, pricing, capacity, operating hours, facilities and availability, with restricted management operations.
Hourly booking supports hall-specific windows, whole-hour alignment, start/end validation, consecutive hourly slots, overlap detection, calculated availability and atomic reservation. Booking records and reserved slots are distinct.
How conflicting and concurrent requests are prevented from creating double bookings is described in "Reservation conflicts and double-booking prevention".
External bookings: owners can register confirmed reservations from outside the platform, block associated slots, edit or cancel, prevent conflicts and maintain audit information. Subscription-related restrictions apply to new external bookings; this does not establish a complete payment system.
Availability uses configured windows, reservations, reserved slots and business rules.

## Messaging, assistant and access control
SignalR supports real-time communication, conversation management and unread message tracking. Access is validated at API and SignalR boundaries. Wesal also includes Mabrouk (مبروك), a personal AI assistant for visitors (see "AI assistant"); its internal architecture is not disclosed.
Security work includes JWT, RBAC, resource ownership, hall/conversation access checks, input validation and server-side business rules. Complete security or certification is not claimed.

## Abdulaziz's contributions
Backend APIs, EF Core and relational database development, business logic, hourly booking architecture and validation, availability, reservation conflict prevention, concurrency, atomic operations, external reservations, authentication/authorization, SignalR and conversation access control, migrations, automated testing, debugging and integration of the Mabrouk AI assistant.
The project is collaborative across backend, frontend, UI/UX and QA. No sole ownership or implementation is claimed. Tests have covered booking rules, conflicts, PostgreSQL integration, API contracts, authorization, external bookings and regression prevention; no numerical test results are approved.

## الملخص العربي
وصال منصة جماعية لاكتشاف صالات الأفراح وحجزها في غزة. حالة المشروع Functional Prototype، ودور عبد العزيز Backend Developer. تشمل مساهماته APIs باستخدام ASP.NET Core وEF Core، إدارة الحجوزات بالساعة والتوافر، منع الحجز المزدوج وتعارض الحجوزات بالتزامن والمعاملات والأقفال، الحجوزات الخارجية، SignalR والتواصل الفوري، الحماية والاختبارات ودمج المساعد الذكي مبروك. قاعدة البيانات: SQL Server في مراحل التطوير الأولى ثم PostgreSQL على Neon لاحقاً. رابط العرض: https://wesal-platform-alpha.vercel.app/

## Reservation conflicts and double-booking prevention
A double booking means two reservations confirmed for overlapping time on the same hall. Wesal's booking backend combines several documented measures to prevent it:
- Validation: server-side checks of hall-specific booking windows, whole-hour alignment, start and end times, and consecutive hourly slots.
- Overlap detection: a requested time is checked against existing reservations and reserved slots, including confirmed external bookings that owners register to block slots.
- Concurrency control: transactions, locking and atomic reservation operations handle conflicting concurrent requests; PostgreSQL row locks were introduced into relevant workflows.
- Consistency rule: availability shown to a customer is not a guarantee until the reservation transaction commits.
- Testing: automated tests have covered booking rules, conflicts, PostgreSQL integration and regression prevention.
Abdulaziz's documented contributions include the hourly booking architecture and validation, reservation conflict prevention, concurrency and atomic operations. The work is collaborative, and no numerical load or test results are approved.

## منع الحجز المزدوج والتزامن في وصال
الحجز المزدوج هو تأكيد حجزين لنفس القاعة في أوقات متداخلة. يمنعه الباك إند في وصال عبر: التحقق من الحجز على الخادم (نوافذ الحجز الخاصة بكل قاعة، والالتزام بالساعات الكاملة، وأوقات البداية والنهاية، والفترات المتتالية)؛ واكتشاف تداخل الحجوزات مع الحجوزات القائمة والفترات المحجوزة، بما فيها الحجوزات الخارجية التي يسجلها أصحاب القاعات؛ والتحكم بالتزامن عبر المعاملات (Transactions) والأقفال والعمليات الذرية (Atomic Operations)، مع إضافة أقفال الصفوف (Row Locks) في PostgreSQL ضمن مسارات العمل المعنية. التوافر الظاهر للعميل لا يُعد ضماناً حتى يتم تثبيت معاملة الحجز. غطّت الاختبارات الآلية قواعد الحجز والتعارضات. ساهم عبد العزيز في معمارية الحجز بالساعة والتحقق ومنع تعارض الحجوزات والتزامن والعمليات الذرية، ضمن عمل جماعي ودون نتائج رقمية معتمدة.

## AI assistant
Mabrouk (مبروك) is the personal AI assistant integrated into the Wesal platform, and its integration is listed among Abdulaziz's Wesal contributions. It is the only AI component documented for Wesal. Mabrouk helps visitors:
- discover wedding halls;
- ask about halls and the services they offer;
- explore photographers and other service providers;
- understand information available across the platform;
- navigate and use the platform more easily.
Only these user-facing capabilities are approved for publication. Mabrouk's internal architecture, AI provider, models and retrieval mechanisms are not disclosed and should not be inferred from his other projects. It is not documented to execute bookings, payments or other actions on a visitor's behalf.
بالعربية: مبروك هو المساعد الذكي الشخصي المدمج في منصة وصال، وهو مكوّن الذكاء الاصطناعي الوحيد الموثق فيها. يساعد الزوار على اكتشاف صالات الأفراح، والسؤال عن القاعات والخدمات المتوفرة، واستكشاف المصورين ومزودي الخدمات، وفهم المعلومات المتاحة في المنصة، والتنقل فيها واستخدامها بسهولة. لا يُفصح عن بنيته الداخلية ولا عن مزود الذكاء الاصطناعي أو النماذج أو آليات الاسترجاع، ولا يوجد ما يثبت أنه ينفذ حجوزات أو مدفوعات أو إجراءات أخرى نيابة عن الزائر.
