import { initializeApp } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-app.js";

import {
    initializeAppCheck,
    ReCaptchaEnterpriseProvider,
    getLimitedUseToken
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-app-check.js";

import {
    getAI,
    getGenerativeModel,
    GoogleAIBackend
} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-ai.js";

import { gatherEvidence, renderEvidence } from "./evidence.js";

"use strict";

document.addEventListener("DOMContentLoaded", () => {

    // FIREBASE INITIALIZATION

    if (!window.firebaseConfig) {
        console.error("Firebase configuration missing.");
        alert("Firebase configuration could not be loaded.");
        return;
    }

    let model;
    let appCheck;

    try {
        const firebaseApp = initializeApp(window.firebaseConfig);

        const RECAPTCHA_ENTERPRISE_SITE_KEY =
            "6LfI2U8uAAAAALjIJlooMzz7clbRob01XIMIdZ05";

        appCheck = initializeAppCheck(firebaseApp, {
            provider: new ReCaptchaEnterpriseProvider(
                RECAPTCHA_ENTERPRISE_SITE_KEY
            ),
            isTokenAutoRefreshEnabled: true
        });

        const firebaseAI = getAI(firebaseApp, {
            backend: new GoogleAIBackend(),
            useLimitedUseAppCheckTokens: true
        });

        model = getGenerativeModel(firebaseAI, {
            model: "gemini-3.5-flash-lite"
        });

        console.log("TruthLens Firebase initialized.");

    } catch (error) {
        console.error("Firebase initialization failed:", error);
        alert("Firebase initialization failed. Check your configuration.");
        return;
    }

    // ELEMENT REFERENCES

    const $ = id => document.getElementById(id);

    const imageInput = $("imageInput");
    const uploadBox = $("uploadBox");
    const browseButton = $("browseButton");
    const uploadPlaceholder = $("uploadPlaceholder");
    const imagePreview = $("imagePreview");
    const previewImage = $("previewImage");
    const fileName = $("fileName");
    const removeImage = $("removeImage");

    const captionInput = $("captionInput");
    const analyzeButton = $("analyzeButton");

    const resultsContainer = $("resultsContainer");
    const historyList = $("historyList");
    const downloadReport = $("downloadReport");

    let selectedFile = null;
    let imageURL = null;
    let currentReport = null;
    let analysisRunning = false;

    const MAX_FILE_SIZE = 10 * 1024 * 1024;

    const ALLOWED_TYPES = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    // SECURITY

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    // NAVIGATION

    const menuToggle = $("menuToggle");
    const navLinks = $("navLinks");

    menuToggle?.addEventListener("click", () => {
        const isOpen = navLinks?.classList.toggle("active");

        menuToggle.setAttribute(
            "aria-expanded",
            String(Boolean(isOpen))
        );
    });

    navLinks?.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            navLinks.classList.remove("active");
            menuToggle?.setAttribute("aria-expanded", "false");
        });
    });

    // IMAGE UPLOAD

    browseButton?.addEventListener("click", () => {
        imageInput?.click();
    });

    imageInput?.addEventListener("change", event => {
        const file = event.target.files?.[0];

        if (file) handleImage(file);
    });

    function handleImage(file) {

        if (!ALLOWED_TYPES.includes(file.type)) {
            alert("Please upload a JPG, PNG or WEBP image.");
            imageInput.value = "";
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            alert("Image size must not exceed 10 MB.");
            imageInput.value = "";
            return;
        }

        if (imageURL) {
            URL.revokeObjectURL(imageURL);
        }

        selectedFile = file;
        imageURL = URL.createObjectURL(file);

        previewImage.src = imageURL;
        fileName.textContent = file.name;

        uploadPlaceholder.hidden = true;
        imagePreview.hidden = false;

        currentReport = null;

        if (downloadReport) {
            downloadReport.disabled = true;
        }

        showEmptyResults();
        resetAnalysis();
    }

    // REMOVE IMAGE

    removeImage?.addEventListener("click", clearImage);

    function clearImage() {

        if (imageURL) {
            URL.revokeObjectURL(imageURL);
            imageURL = null;
        }

        selectedFile = null;

        if (imageInput) imageInput.value = "";

        previewImage?.removeAttribute("src");

        if (imagePreview) imagePreview.hidden = true;
        if (uploadPlaceholder) uploadPlaceholder.hidden = false;

        currentReport = null;

        if (downloadReport) {
            downloadReport.disabled = true;
        }

        showEmptyResults();
        resetAnalysis();
    }

    // DRAG AND DROP

    uploadBox?.addEventListener("dragover", event => {
        event.preventDefault();
        uploadBox.classList.add("drag-active");
    });

    uploadBox?.addEventListener("dragleave", () => {
        uploadBox.classList.remove("drag-active");
    });

    uploadBox?.addEventListener("drop", event => {
        event.preventDefault();
        uploadBox.classList.remove("drag-active");

        const file = event.dataTransfer.files?.[0];

        if (file) handleImage(file);
    });

    // IMAGE METADATA

    async function inspectImageMetadata(file) {

        const metadata = {
            filename: file.name,
            fileSize: file.size,
            mimeType: file.type,
            lastModified: file.lastModified
                ? new Date(file.lastModified).toISOString()
                : null,
            width: null,
            height: null
        };

        const image = new Image();
        const url = URL.createObjectURL(file);

        try {
            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = () => reject(
                    new Error("Image could not be decoded.")
                );
                image.src = url;
            });

            metadata.width = image.naturalWidth;
            metadata.height = image.naturalHeight;

        } finally {
            URL.revokeObjectURL(url);
        }

        return metadata;
    }

    function formatFileSize(bytes) {

        if (bytes < 1024) return bytes + " B";

        if (bytes < 1024 * 1024) {
            return (bytes / 1024).toFixed(2) + " KB";
        }

        return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    }

    // ANALYSIS PROGRESS

    const stages = [
        "image",
        "visual",
        "metadata",
        "claims",
        "evidence",
        "verdict"
    ];

    function resetAnalysis() {
        stages.forEach(stage => {
            const element = document.querySelector(
                `[data-stage="${stage}"] .stage-status`
            );

            if (element) element.textContent = "Pending";
        });
    }

    function updateStage(stage, status) {
        const element = document.querySelector(
            `[data-stage="${stage}"] .stage-status`
        );

        if (element) element.textContent = status;
    }

    // EMPTY RESULTS

    function showEmptyResults() {

        if (!resultsContainer) return;

        resultsContainer.innerHTML = `
            <div class="empty-results">
                <span>◎</span>
                <h3>Awaiting Verification</h3>
                <p>Your image analysis will appear here.</p>
            </div>
        `;
    }

    // DISPLAY IMAGE METADATA

    function displayMetadata(metadata) {

        return `
            <div class="result-evidence">
                <h3>Image Properties</h3>

                <p>Filename: ${escapeHTML(metadata.filename)}</p>
                <p>File type: ${escapeHTML(metadata.mimeType)}</p>
                <p>File size: ${formatFileSize(metadata.fileSize)}</p>
                <p>Dimensions: ${metadata.width} × ${metadata.height}</p>
                <p>Last modified:
                    ${escapeHTML(metadata.lastModified || "Unavailable")}
                </p>
            </div>
        `;
    }

    // DISPLAY RESULTS

    function displayResults(report) {

        const ai = report.aiAnalysis || {};

        const verdicts = [
            "TRUE",
            "MISLEADING",
            "FALSE",
            "INSUFFICIENT EVIDENCE"
        ];

        const verdict = verdicts.includes(ai.verdict)
            ? ai.verdict
            : "INSUFFICIENT EVIDENCE";

        const observations = Array.isArray(ai.observations)
            ? ai.observations
            : [];

        const limitations = Array.isArray(ai.limitations)
            ? ai.limitations
            : [];

        resultsContainer.innerHTML = `

            <div class="result-card">

                <span class="result-verdict">
                    ${escapeHTML(verdict)}
                </span>

                <h3>AI Image Assessment</h3>

                <p>${escapeHTML(ai.summary || "Assessment unavailable.")}</p>

                <div class="result-evidence">
                    <h3>Visual Findings</h3>

                    ${
                        observations.length
                            ? `<ul>
                                ${observations.map(item =>
                                    `<li>${escapeHTML(item)}</li>`
                                ).join("")}
                               </ul>`
                            : "<p>No specific observations returned.</p>"
                    }
                </div>

                <div class="result-evidence">
                    <h3>Caption Assessment</h3>
                    <p>
                        ${escapeHTML(
                            ai.claimAssessment || "No assessment available."
                        )}
                    </p>
                </div>

                <div class="result-evidence">
                    <h3>Evidence Limitations</h3>

                    ${
                        limitations.length
                            ? `<ul>
                                ${limitations.map(item =>
                                    `<li>${escapeHTML(item)}</li>`
                                ).join("")}
                               </ul>`
                            : "<p>No additional limitations reported.</p>"
                    }
                </div>

                ${renderEvidence(report.evidence)}

                ${displayMetadata(report.metadata)}

                <p class="result-disclaimer">
                    <strong>Important:</strong>
                    AI analysis cannot independently prove whether an image
                    is authentic. Always check important information against
                    reliable independent sources.
                </p>

            </div>
        `;

        $("results")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    // IMAGE TO BASE64

    function fileToBase64(file) {

        return new Promise((resolve, reject) => {

            const reader = new FileReader();

            reader.onload = () => {
                const result = String(reader.result || "");

                resolve(result.substring(result.indexOf(",") + 1));
            };

            reader.onerror = () => {
                reject(new Error("Could not read the selected image."));
            };

            reader.readAsDataURL(file);
        });
    }

    // GEMINI IMAGE ANALYSIS

    async function analyzeWithGemini(file, caption, evidence) {

        const base64 = await fileToBase64(file);

        const retrievedPages = evidence?.search?.pages || [];

        const prompt = `

You are TruthLens, an AI-powered image analysis assistant.

Analyze the uploaded image carefully.

USER-SUBMITTED ORIGINAL CAPTION:
${caption || "No caption supplied."}

RETRIEVED ONLINE PAGES:
${JSON.stringify(retrievedPages)}

Your task:

1. Describe the important visible content briefly.
2. Assess whether the supplied caption is consistent with the image.
3. Identify visual inconsistencies or suspicious details when observable.
4. Consider the retrieved online pages as possible supporting evidence.
5. Explain what cannot be established from the available information.

Return ONLY valid JSON using these exact keys:

{
    "verdict": "TRUE, MISLEADING, FALSE, or INSUFFICIENT EVIDENCE",
    "summary": "Concise overall assessment",
    "observations": [
        "Important visual observation",
        "Another relevant observation"
    ],
    "claimAssessment": "Assessment of the original caption",
    "limitations": [
        "Relevant limitation"
    ]
}

STRICT RULES:

- Never invent dates, locations, events, sources or evidence.
- Do not assume an image is genuine simply because it looks realistic.
- Do not assume an image is AI-generated simply because it looks unusual.
- Do not claim that an image is AI-generated with certainty based only on appearance.
- Do not invent online matches.
- Only use retrieved pages that were actually supplied.
- A page mentioning a similar subject does not prove it is the original image.
- Use INSUFFICIENT EVIDENCE when the available information is inadequate.
- Keep the assessment concise and specific.
- Distinguish visual observations from verified facts.

`;

        const result = await model.generateContent([
            { text: prompt },
            {
                inlineData: {
                    mimeType: file.type,
                    data: base64
                }
            }
        ]);

        const responseText = result.response.text()
            .trim()
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/, "");

        let aiAnalysis;

        try {
            aiAnalysis = JSON.parse(responseText);
        } catch (error) {
            console.error("Gemini response:", responseText);
            throw new Error("Gemini returned an invalid response format.");
        }

        const permitted = [
            "TRUE",
            "MISLEADING",
            "FALSE",
            "INSUFFICIENT EVIDENCE"
        ];

        aiAnalysis.verdict = String(
            aiAnalysis.verdict || ""
        ).toUpperCase();

        if (!permitted.includes(aiAnalysis.verdict)) {
            aiAnalysis.verdict = "INSUFFICIENT EVIDENCE";
        }

        return aiAnalysis;
    }

    // START VERIFICATION

    analyzeButton?.addEventListener("click", startAnalysis);

    async function startAnalysis() {

        if (analysisRunning) return;

        if (!selectedFile) {
            alert("Please upload or capture an image first.");
            return;
        }

        const caption = captionInput?.value.trim() || "";

        if (!caption) {
            alert("Please enter the original image caption.");
            captionInput?.focus();
            return;
        }

        analysisRunning = true;

        analyzeButton.disabled = true;
        analyzeButton.textContent = "ANALYSING IMAGE...";

        resetAnalysis();

        $("analysis")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        try {

            updateStage("image", "Reading image...");

            const metadata = await inspectImageMetadata(selectedFile);

            updateStage("image", "Completed");
            updateStage("metadata", "Completed");

            updateStage("visual", "Analysing with Gemini...");
            updateStage("claims", "Waiting...");
            updateStage("evidence", "Searching...");

            const evidence = await gatherEvidence(
                selectedFile,
                async () => (
                    await getLimitedUseToken(appCheck)
                ).token
            );

            updateStage(
                "evidence",
                evidence.search?.error ? "Unavailable" : "Completed"
            );

            const aiAnalysis = await analyzeWithGemini(
                selectedFile,
                caption,
                evidence
            );

            updateStage("visual", "Completed");
            updateStage("claims", "Completed");
            updateStage("verdict", "Completed");

            currentReport = {

                id: Date.now(),

                filename: selectedFile.name,
                fileSize: selectedFile.size,
                mimeType: selectedFile.type,

                caption,

                metadata,

                aiAnalysis,

                evidence,

                verdict: aiAnalysis.verdict,

                analysisDate: new Date().toISOString(),

                status: "ANALYSIS COMPLETE"
            };

            displayResults(currentReport);

            saveHistory(currentReport);

            if (downloadReport) {
                downloadReport.disabled = false;
            }

            console.log("TruthLens analysis completed.");

        } catch (error) {

            console.error("TruthLens analysis failed:", error);

            resetAnalysis();

            alert(
                "TruthLens could not complete the analysis.\n\n" +
                (error?.message || String(error))
            );

        } finally {

            analysisRunning = false;

            analyzeButton.disabled = false;
            analyzeButton.textContent = "ANALYZE IMAGE →";
        }
    }

    // VERIFICATION HISTORY

    const HISTORY_KEY = "truthlens_history";

    function getHistory() {

        try {
            return JSON.parse(
                localStorage.getItem(HISTORY_KEY) || "[]"
            );
        } catch {
            return [];
        }
    }

    function saveHistory(report) {

        const history = getHistory();

        history.unshift({
            id: report.id,
            filename: report.filename,
            caption: report.caption,
            verdict: report.verdict,
            analysisDate: report.analysisDate
        });

        try {
            localStorage.setItem(
                HISTORY_KEY,
                JSON.stringify(history.slice(0, 50))
            );
        } catch (error) {
            console.warn("History could not be saved.", error);
        }

        renderHistory();
    }

    function renderHistory() {

        if (!historyList) return;

        const history = getHistory();

        const search = (
            $("historySearch")?.value || ""
        ).toLowerCase();

        const filter = $("historyFilter")?.value || "all";

        const filtered = history.filter(item => {

            const matchesSearch =
                (item.filename || "").toLowerCase().includes(search) ||
                (item.caption || "").toLowerCase().includes(search);

            const matchesFilter =
                filter === "all" || item.verdict === filter;

            return matchesSearch && matchesFilter;
        });

        if (!filtered.length) {
            historyList.innerHTML = `
                <div class="empty-history">
                    No verification records found.
                </div>
            `;
            return;
        }

        historyList.innerHTML = filtered.map(item => `

            <div class="history-item">

                <div>
                    <h3>${escapeHTML(item.filename)}</h3>

                    <p>${escapeHTML(item.verdict)}</p>

                    <p>
                        ${new Date(item.analysisDate).toLocaleString()}
                    </p>

                    <p>${escapeHTML(item.caption || "No caption")}</p>
                </div>

                <button
                    type="button"
                    data-delete-history="${item.id}"
                >
                    Delete
                </button>

            </div>

        `).join("");
    }

    $("historySearch")?.addEventListener("input", renderHistory);

    $("historyFilter")?.addEventListener("change", renderHistory);

    historyList?.addEventListener("click", event => {

        const button = event.target.closest("[data-delete-history]");

        if (!button) return;

        const id = Number(button.dataset.deleteHistory);

        const updated = getHistory().filter(item => item.id !== id);

        localStorage.setItem(
            HISTORY_KEY,
            JSON.stringify(updated)
        );

        renderHistory();
    });

    // DOWNLOAD REPORT

    downloadReport?.addEventListener("click", () => {

        if (!currentReport) {
            alert("No verification report is available.");
            return;
        }

        const report = currentReport;
        const ai = report.aiAnalysis || {};

        const reportHTML = `

<!DOCTYPE html>
<html lang="en">

<head>
<meta charset="UTF-8">
<title>TruthLens Verification Report</title>

<style>
body {
    font-family: Arial, sans-serif;
    max-width: 850px;
    margin: 50px auto;
    padding: 25px;
    background: #F2E4D6;
    color: #4E1221;
    line-height: 1.8;
}

h1, h2 {
    color: #4E1221;
}

h1 {
    letter-spacing: 4px;
}

h2 {
    border-bottom: 1px solid #A1732C;
    padding-bottom: 8px;
}

.verdict {
    background: #FFD44D;
    padding: 15px;
    color: #4E1221;
    font-weight: bold;
}

p {
    overflow-wrap: anywhere;
}
</style>

</head>

<body>

<h1>TRUTHLENS</h1>
<p>SEE BEYOND THE IMAGE.</p>

<h2>Verification Report</h2>

<p><strong>Analysis date:</strong>
${escapeHTML(new Date(report.analysisDate).toLocaleString())}</p>

<p><strong>Image:</strong>
${escapeHTML(report.filename)}</p>

<p><strong>File type:</strong>
${escapeHTML(report.mimeType)}</p>

<p><strong>File size:</strong>
${formatFileSize(report.fileSize)}</p>

<div class="verdict">
VERDICT: ${escapeHTML(report.verdict)}
</div>

<h2>Original Caption</h2>
<p>${escapeHTML(report.caption || "Not provided")}</p>

<h2>AI Image Assessment</h2>
<p>${escapeHTML(ai.summary || "Not available")}</p>

<h2>Visual Findings</h2>

<ul>
${(ai.observations || []).map(item =>
    `<li>${escapeHTML(item)}</li>`
).join("")}
</ul>

<h2>Caption Assessment</h2>
<p>${escapeHTML(ai.claimAssessment || "Not available")}</p>

<h2>Evidence Limitations</h2>

<ul>
${(ai.limitations || []).map(item =>
    `<li>${escapeHTML(item)}</li>`
).join("")}
</ul>

<h2>Image Properties</h2>

<p>Dimensions: ${report.metadata.width} × ${report.metadata.height}</p>

<p>EXIF: ${escapeHTML(report.evidence?.exif || "Unavailable")}</p>

${renderEvidence(report.evidence)}

<h2>Methodology</h2>

<p>
Browser image metadata inspection, Sightengine AI detection,
available online evidence and Gemini visual assessment.
Unavailable checks are identified in the report.
</p>

<p>
AI visual assessment is not proof of image authenticity.
</p>

<hr>

<p>Generated by TruthLens.</p>
<p>See Beyond the Image.</p>

</body>
</html>
`;

        const blob = new Blob(
            [reportHTML],
            { type: "text/html;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = "TruthLens_Verification_Report.html";

        document.body.appendChild(link);

        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // INITIALIZATION

    resetAnalysis();
    renderHistory();
    showEmptyResults();

    console.log("TruthLens is ready.");

});
