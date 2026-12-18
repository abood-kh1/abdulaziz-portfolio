---
id: "05-siteaware"
title: "SiteAware"
category: "project"
status: "owner-approved"
visibility: "public-professional"
reviewed_as_of: "2026-12-18"
languages: ["en", "ar"]
source: "owner-reviewed portfolio knowledge"
---

# SiteAware — AI Application Intelligence Layer

## Project identity
University graduation project; status: Functional Prototype as of December 18, 2026; hybrid architecture. Abdulaziz's role: Backend Developer & AI Engineer. Team composition is not specified; no public repository or demo URL is approved.

## Problem and solution
Complex web applications can be difficult to navigate and understand. Conventional chatbots may lack application-specific structural and functional knowledge. SiteAware aims to build that knowledge and provide evidence-grounded, context-aware assistance without requiring a custom assistant to be manually built for every website.

## Application learning and integration lifecycle
1. Application registration and authorized discovery scope configuration.
2. Browser extension discovery explores permitted pages, interface elements and navigation relationships.
3. Structural and semantic analysis interprets pages, routes, interface states and functionality.
4. Knowledge construction builds application models, graph relationships and retrievable application knowledge.
5. After learning, the owner can integrate the assistant directly into the target website using an integration script.
6. End users interact with the embedded assistant inside the application without installing the discovery extension.

## Architecture and knowledge representation
The browser extension includes content scripts, service workers and a side-panel interface. Browser observation collects permitted DOM/ARIA information, labels, headings, links, buttons, forms, cards, tables, dialogs and transitions. Bounded discovery identifies reachable pages and states within authorized scope. Observation does not prove successful business operation execution.
Structural understanding represents pages, routes, elements and relationships; semantic understanding uses AI-assisted interpretation, with Google Gemini in the documented architecture.
The conceptual Application Brain combines an Application Model, Site Graph, structured knowledge base, page/interface descriptions, navigation relationships, owner-provided knowledge and available evidence.
The custom RAG architecture includes chunking, embeddings, semantic and lexical retrieval, hybrid retrieval, structured knowledge retrieval, context assembly and grounded generation. Not every historical discovery source is integrated into a unified pipeline.
The assistant provides application-specific question answering, explanations and navigation guidance, and should recognize insufficient evidence. Owner Studio is designed for discovery, application, knowledge and assistant management. The embedded widget is integrated via script after learning.

## Stack
Backend: Python, FastAPI. Frontend: React, TypeScript, Vite. Browser: Chrome Extension APIs, content scripts, service workers, DOM/ARIA observation, integration script. AI: Gemini API, LLM integration, embeddings, RAG, semantic/hybrid retrieval. Database: PostgreSQL with the pgvector extension for vector storage and similarity search. Knowledge: structured application models, graph representation and vector-based retrieval.

## Abdulaziz's contributions
Backend development, application intelligence architecture, AI integration, browser observation processing, discovery, structured knowledge representation, custom retrieval, evidence-grounded question answering, semantic question understanding, session and authorization improvements, privacy-aware URL handling, testing, debugging and investigation of discovery performance and retrieval/answer quality.

## Boundaries and engineering challenges
Challenges include dynamic interfaces, discovery coverage, stable identities, integration of knowledge sources, multilingual questions, latency, data privacy and authorization. Architectural priorities include scoped discovery/retrieval, application isolation, session access control, privacy-aware observation and safe navigation. End-to-end security and elimination of hallucinations are not guaranteed. Functional prototype does not mean every planned feature is implemented or production-ready. Optional future agent actions must not be described as universally available. There are no approved numerical results.

## الملخص العربي
SiteAware مشروع تخرج ونموذج أولي يعمل، يهدف إلى فهم تطبيقات الويب وتقديم مساعدة مرتبطة بسياق النظام. يتعلم الموقع باستخدام Browser Extension تكتشف الصفحات والعناصر والعلاقات، ثم يحلل المعلومات هيكلياً ودلالياً لبناء المعرفة. بعد التعلم يمكن دمج المساعد داخل الموقع بواسطة Integration Script دون حاجة المستخدم النهائي لتثبيت الإضافة. يعتمد التصميم على Application Model وSite Graph، ويستخدم Google Gemini في الفهم الدلالي، مع معمارية RAG مخصصة تشمل تقسيم المحتوى (Chunking) والتضمينات (Embeddings) والاسترجاع الدلالي والمعجمي والهجين والإجابات المستندة إلى الأدلة. التقنيات: Python وFastAPI للباك إند، وReact وTypeScript وVite للواجهة، وChrome Extension APIs، وقاعدة البيانات PostgreSQL مع إضافة pgvector لتخزين المتجهات والبحث بالتشابه. دور عبد العزيز Backend Developer & AI Engineer، وتشمل مساهماته الباك إند والذكاء الاصطناعي والاسترجاع والحماية والاختبار. لا يعني النموذج الأولي اكتمال جميع الخصائص، ولا توجد نتائج رقمية معتمدة أو رابط عام.
