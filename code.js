// ==UserScript==
// @name         Google Form Hybrid Helper (Clean Click)
// @namespace    http://tampermonkey.net/
// @version      43.0
// @description  Clean version: Click to fill without Alt key or visual clutter.
// @author       Manus AI & User
// @match        *://docs.google.com/forms/d/e/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      api.openai.com
// ==/UserScript==

(function() {
    'use strict';

    // =================================================================
    // ===== OPENAI API ТҮЛХҮҮРЭЭ ЭНД ОРУУЛНА УУ =====
    const OPENAI_API_KEY = "sk-proj-......";
    // =================================================================

    if (!window.location.href.includes('docs.google.com/forms/d/e/')) { return; }

    const AIHelper = {
        isProcessing: false,

        findAndClickAnswers: function(container, answerTexts) {
            const allClickableOptions = container.querySelectorAll('[role="radio"], [role="checkbox"]');

            for (const answerText of answerTexts) {
                const cleanedAnswer = answerText.trim().toLowerCase();
                if (cleanedAnswer.length === 0) continue;

                let bestMatch = null;
                for (const option of allClickableOptions) {
                    const optionLabel = option.getAttribute('aria-label');
                    if (!optionLabel) continue;

                    const cleanedOptionLabel = optionLabel.trim().toLowerCase();
                    if (cleanedOptionLabel === cleanedAnswer) {
                        bestMatch = option;
                        break;
                    }
                    if (cleanedOptionLabel.includes(cleanedAnswer) || cleanedAnswer.includes(cleanedOptionLabel)) {
                        if (!bestMatch) bestMatch = option;
                    }
                }

                if (bestMatch) {
                    bestMatch.click();
                }
            }
        },

        askAI: function(questionText, optionsText, container, isMultiple) {
            if (this.isProcessing) return;
            this.isProcessing = true;

            const prefix = isMultiple ? "M" : "S";
            const prompt = `${prefix} Question: ${questionText}\nOptions:\n${optionsText}`;

            GM_xmlhttpRequest({
                method: "POST",
                url: "https://api.openai.com/v1/chat/completions",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${OPENAI_API_KEY}`
                },
                data: JSON.stringify({
                    "model": "gpt-4o",
                    "messages": [
                        { "role": "system", "content": "You are an expert assistant for a quiz. Respond with ONLY the full, exact text of the correct option(s). Each correct option MUST be on a new line. DO NOT add any other words." },
                        { "role": "user", "content": prompt }
                    ]
                }),
                onload: (response) => {
                    try {
                        const result = JSON.parse(response.responseText);
                        if (result.choices && result.choices[0]) {
                            const answerContent = result.choices[0].message.content;
                            const answers = answerContent.split('\n').map(a => a.trim()).filter(a => a.length > 0);
                            this.findAndClickAnswers(container, answers);
                        }
                    } catch (e) {
                        console.error("AI Error:", e);
                    }
                },
                onloadend: () => {
                    this.isProcessing = false;
                }
            });
        },

        handleContainerClick: function(event) {
            // Check if the click was on an actual option to avoid double-triggering
            if (event.target.closest('[role="radio"], [role="checkbox"]')) return;

            const container = event.currentTarget;
            const questionEl = container.querySelector('[role="heading"]') || container.querySelector('div[dir="auto"]');
            if (!questionEl) return;

            const questionText = questionEl.textContent.trim();
            const options = Array.from(container.querySelectorAll('[role="radio"], [role="checkbox"]'))
                .map(opt => opt.getAttribute('aria-label'))
                .filter(label => label)
                .join('\n');

            const isMultiple = container.querySelectorAll('[role="checkbox"]').length > 0;
            this.askAI(questionText, options, container, isMultiple);
        },

        init: function() {
            const containers = document.querySelectorAll('[role="listitem"], .geS5n');
            containers.forEach(container => {
                if (!container.dataset.aiHooked) {
                    // Remove pointer cursor and title as requested
                    container.addEventListener('click', this.handleContainerClick.bind(this));
                    container.dataset.aiHooked = "true";
                }
            });
        }
    };

    const observer = new MutationObserver(() => AIHelper.init());
    observer.observe(document.body, { childList: true, subtree: true });

    AIHelper.init();
})();
