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
Concurrency: server-side validation, transactions, locking and atomic reservation operations address conflicting concurrent requests. PostgreSQL row locks were introduced into relevant workflows. Availability shown to a customer is not a guarantee until a transaction commits.
External bookings: owners can register confirmed reservations from outside the platform, block associated slots, edit or cancel, prevent conflicts and maintain audit information. Subscription-related restrictions apply to new external bookings; this does not establish a complete payment system.
Availability uses configured windows, reservations, reserved slots and business rules.

## Messaging, assistant and access control
SignalR supports real-time communication, conversation management and unread message tracking. Access is validated at API and SignalR boundaries. Abdulaziz also developed or integrated an AI assistant into Wesal; specific assistant capabilities and its retrieval architecture are not documented in detail.
Security work includes JWT, RBAC, resource ownership, hall/conversation access checks, input validation and server-side business rules. Complete security or certification is not claimed.

## Abdulaziz's contributions
Backend APIs, EF Core and relational database development, business logic, hourly booking architecture and validation, availability, reservation conflict prevention, concurrency, atomic operations, external reservations, authentication/authorization, SignalR and conversation access control, migrations, automated testing, debugging and AI assistant integration.
The project is collaborative across backend, frontend, UI/UX and QA. No sole ownership or implementation is claimed. Tests have covered booking rules, conflicts, PostgreSQL integration, API contracts, authorization, external bookings and regression prevention; no numerical test results are approved.

## الملخص العربي
وصال منصة جماعية لاكتشاف صالات الأفراح وحجزها في غزة. حالة المشروع Functional Prototype، ودور عبد العزيز Backend Developer. تشمل مساهماته APIs باستخدام ASP.NET Core وEF Core، إدارة الحجوزات بالساعة والتوافر، منع التعارض بالتزامن والمعاملات والأقفال، الحجوزات الخارجية، SignalR، الحماية والاختبارات ودمج مساعد ذكي. رابط العرض: https://wesal-platform-alpha.vercel.app/
