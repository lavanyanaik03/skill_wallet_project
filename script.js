import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-ai.js";

"use strict";

/* =====================================
   TRUTHLENS - MAIN JAVASCRIPT
===================================== */

document.addEventListener("DOMContentLoaded", () => {

    // Firebase + Gemini setup
    if (!window.firebaseConfig) {
        console.error("Firebase configuration is missing. Check config.js.");
        alert("Firebase configuration is missing. Please check config.js.");
        return;
    }

    const firebaseApp = initializeApp(window.firebaseConfig);

    const firebaseAI = getAI(firebaseApp, {
        backend: new GoogleAIBackend()
    });

    const model = getGenerativeModel(firebaseAI, {
        model: "gemini-4-hydrogen"
    });

    const $ = (id) => document.getElementById(id);

    const imageInput = $("imageInput");
    const uploadBox = $("uploadBox");
    const browseButton = $("browseButton");
    const uploadPlaceholder = $("uploadPlaceholder");
    const imagePreview = $("imagePreview");
    const previewImage = $("previewImage");
    const fileName = $("fileName");
    const removeImage = $("removeImage");

    const captionInput = $("captionInput");
    const claimInput = $("claimInput");
    const contextInput = $("contextInput");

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

    /* =====================================
       NAVIGATION
    ===================================== */

    const menuToggle = $("menuToggle");
    const navLinks = $("navLinks");

    menuToggle?.addEventListener("click", () => {
        const isOpen = navLinks.classList.toggle("active");
        menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navLinks?.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", () => {
            navLinks.classList.remove("active");
            menuToggle?.setAttribute("aria-expanded", "false");
        });
    });

    /* =====================================
       CHARACTER COUNTERS
    ===================================== */

    function updateCounter(input, counter) {
        if (!input || !counter) return;

        counter.textContent = input.value.length;

        input.addEventListener("input", () => {
            counter.textContent = input.value.length;
        });
    }

    updateCounter(captionInput, $("captionCount"));
    updateCounter(claimInput, $("claimCount"));

    /* =====================================
       IMAGE UPLOAD
    ===================================== */

    browseButton?.addEventListener("click", () => {
        imageInput.click();
    });

    imageInput?.addEventListener("change", event => {
        const file = event.target.files?.[0];

        if (file) {
            handleImage(file);
        }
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
        downloadReport.disabled = true;

        showEmptyResults();
    }

    /* =====================================
       REMOVE IMAGE
    ===================================== */

    removeImage?.addEventListener("click", clearImage);

    function clearImage() {

        if (imageURL) {
            URL.revokeObjectURL(imageURL);
            imageURL = null;
        }

        selectedFile = null;
        imageInput.value = "";

        previewImage.removeAttribute("src");

        imagePreview.hidden = true;
        uploadPlaceholder.hidden = false;

        currentReport = null;
        downloadReport.disabled = true;

        showEmptyResults();
        resetAnalysis();
    }

    /* =====================================
       DRAG AND DROP
    ===================================== */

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

        if (file) {
            handleImage(file);
            imageInput.value = "";
        }
    });

    /* =====================================
       EXIF METADATA INSPECTION
    ===================================== */

    async function inspectImageMetadata(file) {

        const result = {
            filename: file.name,
            fileSize: file.size,
            mimeType: file.type,
            lastModified: file.lastModified
                ? new Date(file.lastModified).toISOString()
                : null,
            width: null,
            height: null,
            exifStatus: "NOT_AVAILABLE"
        };

        try {

            const image = new Image();
            const url = URL.createObjectURL(file);

            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = reject;
                image.src = url;
            });

            result.width = image.naturalWidth;
            result.height = image.naturalHeight;

            URL.revokeObjectURL(url);

            result.exifStatus =
                "FULL EXIF EXTRACTION NOT CONFIGURED";

        } catch (error) {

            result.exifStatus = "IMAGE INSPECTION FAILED";

        }

        return result;
    }

    /* =====================================
       IMAGE DIMENSIONS
    ===================================== */

    function formatFileSize(bytes) {

        if (bytes < 1024) {
            return bytes + " B";
        }

        if (bytes < 1024 * 1024) {
            return (bytes / 1024).toFixed(2) + " KB";
        }

        return (bytes / (1024 * 1024)).toFixed(2) + " MB";
    }

    /* =====================================
       ANALYSIS STATUS
    ===================================== */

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

            if (element) {
                element.textContent = "Pending";
            }

        });
    }

    function updateStage(stage, status) {

        const element = document.querySelector(
            `[data-stage="${stage}"] .stage-status`
        );

        if (element) {
            element.textContent = status;
        }
    }
       /* =====================================
       ANALYSIS RESULT DISPLAY
    ===================================== */

    function showEmptyResults() {

        resultsContainer.innerHTML = `
            <div class="empty-results">
                <span>◎</span>
                <h3>Awaiting Verification</h3>
                <p>Your findings will appear here after analysis.</p>
            </div>
        `;
    }

    function escapeHTML(value) {

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );
    }

    function displayMetadata(metadata) {

        return `
            <div class="result-evidence">
                <h3>Image Properties</h3>
                <p>Filename: ${escapeHTML(metadata.filename)}</p>
                <p>File type: ${escapeHTML(metadata.mimeType)}</p>
                <p>File size: ${formatFileSize(metadata.fileSize)}</p>
                <p>Dimensions: ${metadata.width} × ${metadata.height}</p>
                <p>EXIF: ${escapeHTML(metadata.exifStatus)}</p>
            </div>
        `;
    }

    function displayResults(report) {

        resultsContainer.innerHTML = `
            <div class="result-card">

                <span class="result-verdict">
                    ${escapeHTML(report.verdict)}
                </span>

                <h3>TruthLens AI Assessment</h3>

                <div class="result-evidence">
                    <h3>Image Analysis</h3>
                    <p>${escapeHTML(report.aiAnalysis)}</p>
                </div>

                <div class="result-evidence">
                    <h3>Visual Observations</h3>
                    <p>${escapeHTML(report.observations)}</p>
                </div>

                <div class="result-evidence">
                    <h3>Claim Assessment</h3>
                    <p>${escapeHTML(report.claimAssessment)}</p>
                </div>

                <div class="result-evidence">
                    <h3>Limitations</h3>
                    <p>${escapeHTML(report.limitations)}</p>
                </div>

                ${displayMetadata(report.metadata)}

                <p class="disclaimer">
                    AI-generated assessment only. This is not
                    independent forensic proof of authenticity.
                </p>

            </div>
        `;

        $("results").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }

    /* =====================================
       CONVERT IMAGE FOR GEMINI
    ===================================== */

    async function convertImage(file) {

        return new Promise((resolve, reject) => {

            const reader = new FileReader();

            reader.onload = () => {

                const base64 = reader.result
                    .split(",")[1];

                resolve({
                    inlineData: {
                        data: base64,
                        mimeType: file.type
                    }
                });
            };

            reader.onerror = reject;

            reader.readAsDataURL(file);
        });
    }

    /* =====================================
       GEMINI IMAGE ANALYSIS
    ===================================== */

    async function analyzeWithGemini(file, caption, claim, context) {

        const imagePart = await convertImage(file);

        const prompt = `
You are TruthLens, an AI image analysis assistant.

Examine the uploaded image carefully.

USER-PROVIDED CAPTION:
${caption || "Not provided"}

USER-PROVIDED CLAIM:
${claim || "Not provided"}

ADDITIONAL CONTEXT:
${context || "Not provided"}

Analyze:
1. Describe what is visibly present.
2. Identify visual inconsistencies or suspicious details.
3. Assess whether the caption and claim match the visible image.
4. Explain what can and cannot be established from the image.
5. Never invent sources, dates, locations or evidence.
6. Do not claim that an image is AI-generated or manipulated
   based only on visual suspicion.
7. If evidence is insufficient, clearly say so.

Return ONLY valid JSON in this format:

{
 "verdict": "INSUFFICIENT EVIDENCE",
 "aiAnalysis": "Detailed image analysis",
 "observations": "Visible observations",
 "claimAssessment": "Assessment of the submitted claim",
 "limitations": "What cannot be verified"
}

Allowed verdicts:
TRUE, MISLEADING, FALSE, INSUFFICIENT EVIDENCE.

Use INSUFFICIENT EVIDENCE unless the provided information
actually supports a stronger conclusion.
`;

        const result = await model.generateContent([
            prompt,
            imagePart
        ]);

        const response = result.response;

        let output = response.text().trim();

        output = output
            .replace(/^```json/i, "")
            .replace(/^```/i, "")
            .replace(/```$/i, "")
            .trim();

        return JSON.parse(output);
    }    /* =====================================
       START ANALYSIS
    ===================================== */

    analyzeButton?.addEventListener("click", startAnalysis);

    async function startAnalysis() {

        if (analysisRunning) return;

        if (!selectedFile) {
            alert("Please upload an image first.");
            return;
        }

        const caption = captionInput.value.trim();
        const claim = claimInput.value.trim();
        const context = contextInput.value.trim();

        if (!caption && !claim) {
            alert("Please enter a caption or claim.");
            return;
        }

        const selectedOptions = [
            ...document.querySelectorAll(
                'input[name="analysis"]:checked'
            )
        ].map(input => input.value);

        if (!selectedOptions.length) {
            alert("Please select at least one analysis option.");
            return;
        }

        analysisRunning = true;

        analyzeButton.disabled = true;
        analyzeButton.textContent = "ANALYSING IMAGE...";

        resetAnalysis();

        $("analysis").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        try {

            updateStage("image", "Completed");

            updateStage("visual", "Analysing...");

            const aiResult = await analyzeWithGemini(
                selectedFile,
                caption,
                claim,
                context
            );

            updateStage("visual", "Completed");
            updateStage("metadata", "Inspecting...");

            const metadata = await inspectImageMetadata(
                selectedFile
            );

            updateStage("metadata", "Completed");
            updateStage("claims", "Completed");

            updateStage(
                "evidence",
                "External verification unavailable"
            );

            updateStage("verdict", "Completed");

            const allowedVerdicts = [
                "TRUE",
                "MISLEADING",
                "FALSE",
                "INSUFFICIENT EVIDENCE"
            ];

            const verdict = allowedVerdicts.includes(
                aiResult.verdict
            )
                ? aiResult.verdict
                : "INSUFFICIENT EVIDENCE";

            currentReport = {

                id: Date.now(),

                filename: selectedFile.name,

                fileSize: selectedFile.size,

                mimeType: selectedFile.type,

                caption: caption,

                claim: claim,

                context: context,

                metadata: metadata,

                selectedOptions: selectedOptions,

                verdict: verdict,

                aiAnalysis:
                    aiResult.aiAnalysis ||
                    "Analysis unavailable.",

                observations:
                    aiResult.observations ||
                    "No observations returned.",

                claimAssessment:
                    aiResult.claimAssessment ||
                    "Claim assessment unavailable.",

                limitations:
                    aiResult.limitations ||
                    "Independent verification has not been performed.",

                analysisDate: new Date().toISOString(),

                status: "GEMINI AI IMAGE ANALYSIS"

            };

            displayResults(currentReport);

            saveHistory(currentReport);

            downloadReport.disabled = false;

        } catch (error) {

            console.error("TruthLens analysis error:", error);

            alert(
                "Gemini analysis failed. Please check Firebase configuration and try again."
            );

            resetAnalysis();

        } finally {

            analysisRunning = false;

            analyzeButton.disabled = false;

            analyzeButton.textContent = "ANALYZE IMAGE →";

        }
    }

    /* =====================================
       VERIFICATION HISTORY
    ===================================== */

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

            claim: report.claim,

            verdict: report.verdict,

            analysisDate: report.analysisDate

        });

        try {

            localStorage.setItem(
                HISTORY_KEY,
                JSON.stringify(history.slice(0, 50))
            );

        } catch (error) {

            console.warn(
                "History could not be saved.",
                error
            );

        }

        renderHistory();
    }

    function renderHistory() {

        const history = getHistory();

        const search =
            $("historySearch")?.value.toLowerCase() || "";

        const filter =
            $("historyFilter")?.value || "all";

        const filtered = history.filter(item => {

            const matchesSearch =
                item.filename.toLowerCase().includes(search) ||
                (item.claim || "").toLowerCase().includes(search);

            const matchesFilter =
                filter === "all" ||
                item.verdict === filter;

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
                        ${new Date(
                            item.analysisDate
                        ).toLocaleString()}
                    </p>

                    <p>
                        ${escapeHTML(item.claim || "No claim")}
                    </p>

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

    $("historySearch")?.addEventListener(
        "input",
        renderHistory
    );

    $("historyFilter")?.addEventListener(
        "change",
        renderHistory
    );

    historyList?.addEventListener("click", event => {

        const button = event.target.closest(
            "[data-delete-history]"
        );

        if (!button) return;

        const id = Number(button.dataset.deleteHistory);

        const updated = getHistory().filter(
            item => item.id !== id
        );

        localStorage.setItem(
            HISTORY_KEY,
            JSON.stringify(updated)
        );

        renderHistory();

    });    /* =====================================
       DOWNLOAD VERIFICATION REPORT
    ===================================== */

    downloadReport?.addEventListener("click", () => {

        if (!currentReport) {
            alert("No verification report is available.");
            return;
        }

        const report = currentReport;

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
    color: #35282B;
    line-height: 1.8;
}

h1, h2 {
    color: #633C48;
}

h1 {
    letter-spacing: 4px;
}

h2 {
    border-bottom: 1px solid #E9DED5;
    padding-bottom: 8px;
}

.verdict {
    background: #F2D8B8;
    padding: 15px;
    color: #633C48;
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

<h2>Submitted Caption</h2>
<p>${escapeHTML(report.caption || "Not provided")}</p>

<h2>Submitted Claim</h2>
<p>${escapeHTML(report.claim || "Not provided")}</p>

<h2>Additional Context</h2>
<p>${escapeHTML(report.context || "Not provided")}</p>

<h2>AI Image Analysis</h2>
<p>${escapeHTML(report.aiAnalysis)}</p>

<h2>Visual Observations</h2>
<p>${escapeHTML(report.observations)}</p>

<h2>Claim Assessment</h2>
<p>${escapeHTML(report.claimAssessment)}</p>

<h2>Image Properties</h2>
<p>Dimensions: ${report.metadata.width} × ${report.metadata.height}</p>
<p>EXIF status: ${escapeHTML(report.metadata.exifStatus)}</p>

<h2>Limitations</h2>
<p>${escapeHTML(report.limitations)}</p>

<p>
This report contains an AI-generated assessment.
It does not constitute independent forensic verification.
Reverse image search and external evidence retrieval
were not performed.
</p>

<hr>
<p>Generated by TruthLens. See Beyond the Image.</p>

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

        URL.revokeObjectURL(url);

    });

    /* =====================================
       INITIALIZATION
    ===================================== */

    resetAnalysis();

    renderHistory();

    showEmptyResults();

});
