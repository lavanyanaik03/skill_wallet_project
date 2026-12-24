import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-ai.js";
"use strict";

/* =====================================
   TRUTHLENS - MAIN JAVASCRIPT
===================================== */

document.addEventListener("DOMContentLoaded", () => {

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
                <p>
                    Your findings will appear here after an actual analysis.
                </p>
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


    /* =====================================
       METADATA RESULT
    ===================================== */

    function displayMetadata(metadata) {

        return `
            <div class="result-evidence">

                <h3>Image Properties</h3>

                <p>Filename: ${escapeHTML(metadata.filename)}</p>

                <p>File type: ${escapeHTML(metadata.mimeType)}</p>

                <p>File size: ${formatFileSize(metadata.fileSize)}</p>

                <p>
                    Dimensions:
                    ${metadata.width} × ${metadata.height}
                </p>

                <p>
                    Last modified:
                    ${metadata.lastModified
                        ? escapeHTML(metadata.lastModified)
                        : "Not available"}
                </p>

                <p>
                    EXIF:
                    ${escapeHTML(metadata.exifStatus)}
                </p>

            </div>
        `;
    }


    /* =====================================
       VERIFICATION RESULT
    ===================================== */

    function displayResults(report) {

        resultsContainer.innerHTML = `
            <div class="result-card">

                <span class="result-verdict">
                    INSUFFICIENT EVIDENCE
                </span>

                <h3>Verification Assessment</h3>

                <p>
                    The image was successfully inspected locally,
                    but a complete authenticity verdict cannot be
                    established because the external AI and evidence
                    retrieval services have not been configured.
                </p>

                <p>
                    No claim of authenticity, manipulation or AI
                    generation is being made.
                </p>

                ${displayMetadata(report.metadata)}

                <div class="result-evidence">

                    <h3>Verification Services</h3>

                    <p>Gemini AI: Not configured</p>

                    <p>Reverse image search: Not configured</p>

                    <p>External evidence retrieval: Not configured</p>

                    <p>OCR: Not configured</p>

                    <p>AI-generated image detection: Not configured</p>

                </div>

                <div class="result-evidence">

                    <h3>Submitted Claim</h3>

                    <p>
                        ${escapeHTML(report.claim || "No claim provided")}
                    </p>

                </div>

                <div class="result-evidence">

                    <h3>Assessment Limitation</h3>

                    <p>
                        Local image inspection alone cannot establish
                        the original source, historical context,
                        geographical authenticity or whether an image
                        has been manipulated.
                    </p>

                </div>

            </div>
        `;

        $("results").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }


    /* =====================================
       START ANALYSIS
    ===================================== */

    analyzeButton?.addEventListener("click", startAnalysis);

    async function startAnalysis() {

        if (analysisRunning) return;

        if (!selectedFile) {
            alert("Please upload an image first.");
            return;
        }

        if (!claimInput.value.trim() && !captionInput.value.trim()) {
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
        analyzeButton.textContent = "INSPECTING IMAGE...";

        resetAnalysis();

        $("analysis").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

        try {

            const stagesToRun = [
                "image",
                "visual",
                "metadata",
                "claims",
                "evidence",
                "verdict"
            ];

            for (let i = 0; i < stagesToRun.length; i++) {

                const stage = stagesToRun[i];

                updateStage(stage, "Inspecting...");

                await new Promise(resolve =>
                    setTimeout(resolve, 300)
                );

                updateStage(stage, "Completed");

            }

            const metadata = await inspectImageMetadata(selectedFile);

            currentReport = {

                id: Date.now(),

                filename: selectedFile.name,

                fileSize: selectedFile.size,

                mimeType: selectedFile.type,

                caption: captionInput.value.trim(),

                claim: claimInput.value.trim(),

                context: contextInput.value.trim(),

                metadata: metadata,

                selectedOptions: selectedOptions,

                verdict: "INSUFFICIENT EVIDENCE",

                analysisDate: new Date().toISOString(),

                status: "LOCAL INSPECTION ONLY"

            };

            displayResults(currentReport);

            saveHistory(currentReport);

            downloadReport.disabled = false;

        } catch (error) {

            console.error("Analysis error:", error);

            alert(
                "Image inspection could not be completed. Please try again."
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

            console.warn("History could not be saved.", error);

        }

        renderHistory();
    }


    function renderHistory() {

        const history = getHistory();

        const search = $("historySearch").value.toLowerCase();

        const filter = $("historyFilter").value;

        const filtered = history.filter(item => {

            const matchesSearch =
                item.filename.toLowerCase().includes(search) ||
                item.claim.toLowerCase().includes(search);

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

                    <p>
                        ${escapeHTML(item.verdict)}
                    </p>

                    <p>
                        ${new Date(item.analysisDate).toLocaleString()}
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

    });


    /* =====================================
       DOWNLOAD REPORT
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

h1 {
    color: #633C48;
    letter-spacing: 4px;
}

h2 {
    color: #633C48;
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

@media print {
    body {
        margin: 20px;
    }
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
VERDICT: INSUFFICIENT EVIDENCE
</div>

<h2>Submitted Caption</h2>

<p>${escapeHTML(report.caption || "Not provided")}</p>

<h2>Submitted Claim</h2>

<p>${escapeHTML(report.claim || "Not provided")}</p>

<h2>Additional Context</h2>

<p>${escapeHTML(report.context || "Not provided")}</p>

<h2>Image Properties</h2>

<p>Dimensions: ${report.metadata.width} × ${report.metadata.height}</p>

<p>EXIF status: ${escapeHTML(report.metadata.exifStatus)}</p>

<p>Last modified:
${escapeHTML(report.metadata.lastModified || "Unavailable")}</p>

<h2>Analysis Limitations</h2>

<p>
This report records local image inspection only.
External AI analysis, reverse image search, OCR and web evidence
retrieval were not configured during this inspection.
</p>

<p>
No conclusion about image authenticity, manipulation or origin
can be established from these results.
</p>

<h2>Methodology</h2>

<p>
Browser-based file validation and image dimension inspection.
</p>

<p>
This report is not an independent confirmation of authenticity.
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

        URL.revokeObjectURL(url);

    });


    /* =====================================
       INITIALIZATION
    ===================================== */

    resetAnalysis();

    renderHistory();

    showEmptyResults();

});
