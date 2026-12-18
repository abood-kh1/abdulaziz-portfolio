---
id: "09-agent-prompt-architect"
title: "Agent Prompt Architect"
category: "project"
status: "owner-approved"
visibility: "public-professional"
reviewed_as_of: "2026-12-18"
languages: ["en", "ar"]
source: "owner-reviewed portfolio knowledge"
---

# Agent Prompt Architect

## Identity
Individual reusable AI agent skill created by Abdulaziz Al-Khazendar (Creator & AI Engineer), December 2026. Published; confirmed release v2.1.0 as of December 18, 2026. Supports Claude Code and OpenAI Codex. Repository: https://github.com/abood-kh1/Agent-Prompt-Architect

## Purpose
Agent Prompt Architect transforms user requirements into structured, context-aware, execution-ready prompts for other AI agents. In workflows where one agent constructs instructions and another performs implementation, incomplete context and ambiguous requirements can cause poor results. The skill helps bridge this gap.

## Workflow and design
1. Understand the request, objective, scope and expected deliverables.
2. Detect ambiguities and missing information that could materially affect execution.
3. Ask targeted clarification questions when necessary; avoid unnecessary questions when requirements are clear.
4. Organize context, constraints, requirements and expected outcomes.
5. Construct a structured prompt with role, objective, context, requirements, constraints, implementation boundaries, deliverables, validation and completion criteria as appropriate.
6. Deliver the prompt to an execution agent for implementation, analysis, review or another defined task.
The design draws on selected prompt-engineering principles from Anthropic educational materials and Abdulaziz's practical experience. It is independent and not officially affiliated with or endorsed by Anthropic.

## Use cases and distribution
Software implementation, architecture analysis, code review, technical audits, debugging, refactoring, documentation, feature development, requirements clarification and multi-agent workflows. Distribution includes reusable skill instructions, installation documentation and packaged release assets through public GitHub.

## Abdulaziz's contributions and boundaries
Identified the problem, designed the skill workflow and clarification behavior, selected principles, structured reusable instructions, tested clear and ambiguous scenarios, and prepared technical documentation and release materials.
This is an agent skill, not a separately trained LLM, autonomous standalone agent or inference service. Behavior depends on the host model and compatible skill-loading mechanism. Structured prompts do not guarantee correct execution. No statistically validated performance gains are claimed.

## الملخص العربي
Agent Prompt Architect مهارة فردية منشورة طورها عبد العزيز لاستيعاب متطلبات المستخدم وطرح أسئلة استيضاحية عند الحاجة وتحويلها إلى برومتات منظمة لوكلاء التنفيذ. استفاد من مبادئ مختارة من مواد Anthropic التعليمية دون ارتباط رسمي بالشركة. تدعم Claude Code وCodex، والإصدار المؤكد v2.1.0. الرابط: https://github.com/abood-kh1/Agent-Prompt-Architect
