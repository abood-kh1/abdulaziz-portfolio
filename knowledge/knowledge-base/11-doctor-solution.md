---
id: "11-doctor-solution"
title: "Doctor Solution"
category: "project"
status: "owner-approved"
visibility: "public-professional"
reviewed_as_of: "2026-12-18"
languages: ["en", "ar"]
source: "owner-reviewed portfolio knowledge"
---

# Doctor Solution — AI-Powered Academic Learning Platform

## Identity
Also called Dr. Solution. Collaborative educational web application. Development started approximately July 2026 and was completed in December 2026, about five months; status: Completed. Abdulaziz's role: Backend Developer & AI Engineer. Approved application link: https://dr-solution.onrender.com/

## Purpose
Doctor Solution brings academic content translation, explanation, analysis, assessment preparation and contextual assistance together for students. It addresses difficulties with foreign-language or complex lectures, long documents, study progress and unreliable internet access, particularly in Gaza.

## Stack and architecture
Python, FastAPI, REST APIs, OCR and document processing; HTML, CSS and JavaScript frontend; Google Gemini API and LLM integration; IndexedDB/browser-based persistence, study progress and document processing checkpoints.
Backend handles documents and external AI integration; the frontend provides interactive studying and supported local data.

## Platform functionality
Educational content processing of PDF, PowerPoint, Word, images and text; AI-assisted translation and simplified explanation; original/translated comparison, slide navigation, key points, annotations, pen/focus tools, questions and flashcards, restored study position. The platform includes contextual educational assistance and a personal AI assistant; exact retrieval architecture is unconfirmed.
Documented capabilities also include YouTube content analysis, personal study library, checkpoint-based resumable document processing, local backup/import. Recovery is limited to supported workflows and device/browser storage, not continuous processing while a browser is closed.

## Abdulaziz's confirmed contributions
- Developed personal API key support (Bring Your Own Key, BYOK), allowing users to obtain/use their own AI provider keys. Intended to reduce reliance on shared developer credentials and pressure on their quotas; does not guarantee unlimited usage or measured savings.
- Implemented an integrated intelligent personal assistant for contextual learning assistance.
- Improved educational content analysis and AI-assisted learning workflows.
- Added offline study functionality to support students in Gaza experiencing unreliable connectivity: previously available content can be studied offline in supported workflows; new AI generation and external API calls may still need internet. This is not a claim of offline LLM inference.

## Boundaries and engineering challenges
Large document processing, response accuracy, provider availability and quotas, user credential protection, recovery of interrupted processing and local persistence. AI-generated explanations may be inaccurate. Specific security mechanisms and quantified cost/educational impacts are not independently verified. Collaborative project; no sole authorship.

## الملخص العربي
Doctor Solution منصة تعليمية جماعية مدعومة بالذكاء الاصطناعي، بدأ تطويرها حوالي يوليو 2026 واكتملت في ديسمبر 2026 (قرابة خمسة أشهر). تساعد الطلاب على ترجمة المحاضرات وفهمها وتحليلها والدراسة والتحضير للامتحانات. التقنيات: Python وFastAPI وOCR ومعالجة المستندات وGoogle Gemini API، مع IndexedDB للتخزين في المتصفح، وتعالج ملفات PDF وPowerPoint وWord والصور والنصوص. ساهم عبد العزيز كمطور أنظمة خلفية ومهندس ذكاء اصطناعي بتطوير مفاتيح API شخصية BYOK لتخفيف الضغط على المطورين، وإضافة مساعد ذكي، وتحسين التعلم والتحليل وإضافة الدراسة دون إنترنت للطلاب في غزة. لا تعني الدراسة دون اتصال تشغيل LLM محلياً. الرابط: https://dr-solution.onrender.com/
