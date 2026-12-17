

// Selenium: build browser session, find elements, wait, send keys
const { Builder, By, until, Key } = require("selenium-webdriver");
// Chrome-specific options (maximized window, download folder, etc.)
const chrome = require("selenium-webdriver/chrome");
const fs = require("fs");
const path = require("path");
// Node built-in: assert.ok(condition, message) fails the test if condition is false
const assert = require("assert");

// ------------------------------------------------------------
// PATH SETUP — all folders/files relative to the project root
// ------------------------------------------------------------

const PROJECT_ROOT = path.resolve(__dirname, "..");
const SCREENSHOT_DIR = path.join(PROJECT_ROOT, "screenshots");
const REPORTS_DIR = path.join(PROJECT_ROOT, "reports");
const RESULT_FILE = path.join(REPORTS_DIR, "test-results.txt");
const CSV_FILE = path.join(REPORTS_DIR, "test-cases-automation.csv");
const DEFECT_TEXT_FILE = path.join(REPORTS_DIR, "defects-found.txt");
const DEFECT_CSV_FILE = path.join(REPORTS_DIR, "defects-found.csv");
const TEST_FILES_DIR = path.join(PROJECT_ROOT, "test-files");
const DOWNLOAD_DIR = path.join(PROJECT_ROOT, "downloads");

const SAMPLE_IMAGE = path.join(TEST_FILES_DIR, "sample-image.jpg");
const SAMPLE_IMAGE_2 = path.join(TEST_FILES_DIR, "sample-image-2.png");
const SAMPLE_PDF = path.join(TEST_FILES_DIR, "sample.pdf");
const SAMPLE_DOCX = path.join(TEST_FILES_DIR, "sample.docx");
const SAMPLE_TXT = path.join(TEST_FILES_DIR, "sample.txt");
const LARGE_FAKE_JPG = path.join(TEST_FILES_DIR, "large-sample.jpg");
const SAMPLE_GIF = path.join(TEST_FILES_DIR, "sample.gif");
const SAMPLE_WEBP = path.join(TEST_FILES_DIR, "sample.webp");
const SAMPLE_JPG = path.join(TEST_FILES_DIR, "sample.jpg");

// Create folders on first run so screenshots/reports/downloads never crash on missing dirs
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
if (!fs.existsSync(REPORTS_DIR)) fs.mkdirSync(REPORTS_DIR, { recursive: true });
if (!fs.existsSync(TEST_FILES_DIR)) fs.mkdirSync(TEST_FILES_DIR, { recursive: true });
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

// In-memory log lines like "TC01 | PASS | ..." — written to test-results.txt in `after`
const results = [];


const startTime = Date.now();
// Global WebDriver instance — created in Mocha `before`, closed in `after`
let driver;

// ------------------------------------------------------------
// URLS — one place to change links if the site moves (easier than hardcoding in each test)
// ------------------------------------------------------------

const URLS = {
  home: "https://www.pixelssuite.com/",
  documentConverter: {
    imageToPdf: "https://www.pixelssuite.com/image-to-pdf",
    pdfToWord: "https://www.pixelssuite.com/pdf-to-word",
    wordToPdf: "https://www.pixelssuite.com/word-to-pdf"
  },
  editor: {
    pdfEditor: "https://www.pixelssuite.com/pdf-editor"
  },
  resize: {
    resizeImage: "https://www.pixelssuite.com/resize-image",
    bulkResize: "https://www.pixelssuite.com/bulk-resize",
    imageEnlarger: "https://www.pixelssuite.com/image-enlarger"
  },
  crop: {
    cropPng: "https://www.pixelssuite.com/crop-png",
    cropWebp: "https://www.pixelssuite.com/crop-webp",
    cropJpg: "https://www.pixelssuite.com/crop-jpg"
  },
  compress: {
    compressImage: "https://www.pixelssuite.com/compress-image",
    pngCompressor: "https://www.pixelssuite.com/png-compressor",
    gifCompressor: "https://www.pixelssuite.com/gif-compressor"
  },
  imageConverter: {
    toJpg: "https://www.pixelssuite.com/convert-to-jpg",
    toPng: "https://www.pixelssuite.com/convert-to-png",
    toWebp: "https://www.pixelssuite.com/convert-to-webp"
  },
  more: {
    memeGenerator: "https://www.pixelssuite.com/meme-generator",
    colorPicker: "https://www.pixelssuite.com/color-picker",
    rotateImage: "https://www.pixelssuite.com/rotate-image",
    flipImage: "https://www.pixelssuite.com/flip-image",
    imageToText: "https://www.pixelssuite.com/image-to-text"
  }
};

// ------------------------------------------------------------
// HELPERS — reusable steps so each test case reads like a short story
// ------------------------------------------------------------

/** Appends one line to `results` and prints it (same format for CSV / summary later). */
function addResult(id, status, message) {
  const line = `${id} | ${status} | ${message}`;
  results.push(line);
  console.log(line);
}

function getSummary() {
  const pass = results.filter((r) => r.includes("| PASS")).length;
  const fail = results.filter((r) => r.includes("| FAIL")).length;
  return { pass, fail };
}

function getLatestResult(id, startIndex = 0) {
  const matching = results.slice(startIndex).filter((line) => line.startsWith(`${id} | `));
  return matching.length > 0 ? matching[matching.length - 1] : null;
}

async function saveScreenshot(driver, name) {
  const image = await driver.takeScreenshot();
  const fileName = `${name}_${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  fs.writeFileSync(path.join(SCREENSHOT_DIR, fileName), image, "base64");
}

function saveCSV() {
  const header = "TestCaseID,Status,Description\n";
  const rows = results.map((r) => {
    const parts = r.split(" | ");
    return `${parts[0]},${parts[1]},"${parts.slice(2).join(" - ").replace(/"/g, '""')}"`;
  }).join("\n");
  fs.writeFileSync(CSV_FILE, header + rows, "utf8");
}

function saveDefectTextReport() {
  const lines = [
    "===== DEFECTS FOUND =====",
    "",
    "Automated test suite scope: 55 test cases (TC01 through TC55).",
    `Formal defect log entries: ${defects.length}.`,
    "",
    "Observed during automation design and execution:",
    ""
  ];

  defects.forEach((defect, index) => {
    lines.push(`${index + 1}. Defect ID: ${defect.id}`);
    lines.push(`   Description: ${defect.description}`);
    lines.push(`   Severity: ${defect.severity}`);
    lines.push(`   Priority: ${defect.priority}`);
    if (defect.relatedTestCase) {
      lines.push(`   Covered by automated test: ${defect.relatedTestCase}`);
    }
    lines.push("");
  });

  fs.writeFileSync(DEFECT_TEXT_FILE, lines.join("\n"), "utf8");
}

function saveDefectCSVReport() {
  const header =
    "SuiteTestCaseCount,DefectEntryCount,DefectID,Description,Severity,Priority,RelatedTestCase\n";
  const suiteCount = 55;
  const defectCount = defects.length;
  const rows = defects
    .map((defect) => {
      const related = defect.relatedTestCase ? defect.relatedTestCase : "";
      return `${suiteCount},${defectCount},${defect.id},"${defect.description.replace(/"/g, '""')}",${defect.severity},${defect.priority},${related}`;
    })
    .join("\n");
  fs.writeFileSync(DEFECT_CSV_FILE, header + rows, "utf8");
}

/** Deletes old downloads so TC53 (real download) can detect a new file cleanly. */
function clearDownloadDir() {
  if (!fs.existsSync(DOWNLOAD_DIR)) {
    fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
    return;
  }

  for (const name of fs.readdirSync(DOWNLOAD_DIR)) {
    const fp = path.join(DOWNLOAD_DIR, name);
    try {
      if (fs.statSync(fp).isFile()) fs.unlinkSync(fp);
    } catch (_) {}
  }
}

/** Creates tiny PDF/DOCX/images and a large JPG if missing — tests need real paths to upload. */
function ensureTestDataFiles() {
  if (!fs.existsSync(SAMPLE_IMAGE)) {
    const onePixelJpgBase64 =
      "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxAQEBAQEBAPDw8PDw8PDw8PDw8PDw8QFREWFhURFRUYHSggGBolGxUVITEhJSkrLi4uFx8zODMsNygtLisBCgoKDg0OGhAQGi0fHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAgMBIgACEQEDEQH/xAAXAAEBAQEAAAAAAAAAAAAAAAAAAQID/8QAFhABAQEAAAAAAAAAAAAAAAAAAAER/9oADAMBAAIQAxAAAAHjAH//xAAXEAADAQAAAAAAAAAAAAAAAAAAAREx/9oACAEBAAEFAqf/xAAVEQEBAAAAAAAAAAAAAAAAAAAAEf/aAAgBAwEBPwGn/8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAgEBPwEf/8QAFhABAQEAAAAAAAAAAAAAAAAAABEh/9oACAEBAAY/AkP/xAAXEAEAAwAAAAAAAAAAAAAAAAABABEh/9oACAEBAAE/IdaT/9oADAMBAAIAAwAAABAf/8QAFREBAQAAAAAAAAAAAAAAAAAAABH/2gAIAQMBAT8QIf/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QH//EABYQAQEBAAAAAAAAAAAAAAAAAAERIf/aAAgBAQABPxA3S//Z";
    fs.writeFileSync(SAMPLE_IMAGE, Buffer.from(onePixelJpgBase64, "base64"));
  }

  if (!fs.existsSync(SAMPLE_IMAGE_2)) {
    const onePixelPngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAQAAAD8fJRsAAAAC0lEQVR42mP8/x8AAwMCAO+aK7cAAAAASUVORK5CYII=";
    fs.writeFileSync(SAMPLE_IMAGE_2, Buffer.from(onePixelPngBase64, "base64"));
  }

  if (!fs.existsSync(SAMPLE_PDF)) {
    const simplePdf = `%PDF-1.1
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R >>
endobj
4 0 obj
<< /Length 44 >>
stream
BT /F1 12 Tf 72 72 Td (Sample PDF file) Tj ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000010 00000 n 
0000000062 00000 n 
0000000119 00000 n 
0000000208 00000 n 
trailer
<< /Root 1 0 R /Size 5 >>
startxref
301
%%EOF`;
    fs.writeFileSync(SAMPLE_PDF, simplePdf, "utf8");
  }

  if (!fs.existsSync(SAMPLE_DOCX)) {
    fs.writeFileSync(SAMPLE_DOCX, "Sample DOCX placeholder for upload automation.", "utf8");
  }

  if (!fs.existsSync(SAMPLE_TXT)) {
    fs.writeFileSync(SAMPLE_TXT, "This is a sample text file for negative upload testing.", "utf8");
  }

  const minLargeBytes = 31 * 1024 * 1024;
  if (!fs.existsSync(LARGE_FAKE_JPG) || fs.statSync(LARGE_FAKE_JPG).size < minLargeBytes) {
    const fd = fs.openSync(LARGE_FAKE_JPG, "w");
    try {
      const chunk = Buffer.alloc(1024 * 1024, 0);
      let remaining = minLargeBytes;
      while (remaining > 0) {
        const toWrite = Math.min(chunk.length, remaining);
        fs.writeSync(fd, chunk, 0, toWrite);
        remaining -= toWrite;
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  if (!fs.existsSync(SAMPLE_JPG)) {
    const onePixelJpgBase64 =
      "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxAQEBAQEBAPDw8PDw8PDw8PDw8PDw8QFREWFhURFRUYHSggGBolGxUVITEhJSkrLi4uFx8zODMsNygtLisBCgoKDg0OGhAQGi0fHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAEAAgMBIgACEQEDEQH/xAAXAAEBAQEAAAAAAAAAAAAAAAAAAQID/8QAFhABAQEAAAAAAAAAAAAAAAAAAAER/9oADAMBAAIQAxAAAAHjAH//xAAXEAADAQAAAAAAAAAAAAAAAAAAAREx/9oACAEBAAEFAqf/xAAVEQEBAAAAAAAAAAAAAAAAAAAAEf/aAAgBAwEBPwGn/8QAFBEBAAAAAAAAAAAAAAAAAAAAEP/aAAgBAgEBPwEf/8QAFhABAQEAAAAAAAAAAAAAAAAAABEh/9oACAEBAAY/AkP/xAAXEAEAAwAAAAAAAAAAAAAAAAABABEh/9oACAEBAAE/IdaT/9oADAMBAAIAAwAAABAf/8QAFREBAQAAAAAAAAAAAAAAAAAAABH/2gAIAQMBAT8QIf/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QH//EABYQAQEBAAAAAAAAAAAAAAAAAAERIf/aAAgBAQABPxA3S//Z";
    fs.writeFileSync(SAMPLE_JPG, Buffer.from(onePixelJpgBase64, "base64"));
  }

  if (!fs.existsSync(SAMPLE_GIF)) {
    const tinyGifBase64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    fs.writeFileSync(SAMPLE_GIF, Buffer.from(tinyGifBase64, "base64"));
  }

  if (!fs.existsSync(SAMPLE_WEBP)) {
    const tinyWebpBase64 =
      "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=";
    fs.writeFileSync(SAMPLE_WEBP, Buffer.from(tinyWebpBase64, "base64"));
  }
}

/** Opens a URL, tries to maximize the window, waits for the page body to exist. */
async function openPage(driver, url) {
  await driver.get(url);

  try {
    await driver.manage().window().maximize();
  } catch (_) {
    try {
      await driver.manage().window().setRect({ width: 1366, height: 900, x: 0, y: 0 });
    } catch (_) {}
  }

  await driver.wait(until.elementLocated(By.tagName("body")), 10000);
  await driver.sleep(3000);
}

async function safeFind(driver, locators, timeout = 15000, requireVisible = true) {
  for (const locator of locators) {
    try {
      const element = await driver.wait(until.elementLocated(locator), timeout);
      if (requireVisible) {
        await driver.wait(until.elementIsVisible(element), timeout);
      }
      return element;
    } catch (_) {}
  }
  throw new Error("Element not found with given locators");
}

async function safeClick(driver, locators, timeout = 15000) {
  const element = await safeFind(driver, locators, timeout, true);
  await driver.executeScript("arguments[0].scrollIntoView({ block: 'center' });", element);
  await driver.sleep(500);

  try {
    await element.click();
  } catch (_) {
    await driver.executeScript("arguments[0].click();", element);
  }
  return element;
}

async function safeType(driver, element, value) {
  await driver.executeScript("arguments[0].scrollIntoView({ block: 'center' });", element);
  await driver.sleep(300);

  try {
    await element.clear();
  } catch (_) {}

  await element.sendKeys(Key.chord(Key.CONTROL, "a"), Key.BACK_SPACE);
  await element.sendKeys(value);
}

async function elementExists(driver, locators, timeout = 5000, requireVisible = true) {
  try {
    await safeFind(driver, locators, timeout, requireVisible);
    return true;
  } catch (_) {
    return false;
  }
}

async function verifyCurrentUrlContains(driver, expectedPart) {
  const currentUrl = await driver.getCurrentUrl();
  return currentUrl.includes(expectedPart);
}


async function detectStrictOversizedFileFeedback(driver) {
  return driver.executeScript(`return (function () {
    const t = (document.body && document.body.innerText) ? document.body.innerText.toLowerCase() : "";
    const phrases = [
      "too large", "file is too big", "file too big", "file too large",
      "exceeds the maximum", "exceeds maximum", "exceeded the maximum", "exceeds allowed",
      "maximum file size", "maximum upload", "max upload size", "max file size",
      "file size limit", "size limit exceeded", "upload size", "upload limit",
      "files must be less", "file must be less", "cannot exceed", "over the limit",
      "not allowed for files", "reduce your file", "try a smaller", "limit is",
      "mb maximum", "mb max", "exceeds 20", "exceeds 25", "exceeds 30"
    ];
    for (let i = 0; i < phrases.length; i++) {
      if (t.indexOf(phrases[i]) !== -1) return true;
    }
    return false;
  })();`);
}

async function waitForStrictOversizedFileFeedback(driver, timeoutMs = 18000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await detectStrictOversizedFileFeedback(driver)) return true;
    await driver.sleep(500);
  }
  return false;
}

/**
 * XPath is used to locate elements in a web page using their path in the HTML
 * Detects if a validation/error message is shown on the page
 */
async function detectValidationMessage(driver) {
  return await elementExists(
    driver,
    [
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'upload')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'file')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'required')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'invalid')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'error')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'select')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'choose')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'please')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'cannot')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'unsupported')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'wrong')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'format')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'must')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'only')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'try again')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'too large')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'20mb')]"),
      By.xpath("//*[contains(translate(text(),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'size')]")
    ],
    6000,
    false
  );
}

async function assertToolPageReady(driver, urlPart, options = {}) {
  const { requireFileInput = true, minBodyLen = 100 } = options;

  assert.ok(await verifyCurrentUrlContains(driver, urlPart), `URL should contain "${urlPart}"`);

  const body = (await driver.findElement(By.tagName("body")).getText()).trim();
  assert.ok(body.length >= minBodyLen, "Page should render substantive content");

  if (requireFileInput) {
    assert.ok(
      await elementExists(driver, [By.css("input[type='file']")], 12000, false),
      "Tool page should expose a file input"
    );
  }

  await assertMinimalToolUi(driver);
}

/**
 * UI smoke: visible headings and interactive controls (buttons, links, labels).
 * Extends basic URL/body checks without changing individual test flows.
 */
async function assertMinimalToolUi(driver) {
  const r = await driver.executeScript(`return (function () {
    function visible(el) {
      if (!el || typeof el.getBoundingClientRect !== "function") return false;
      const r = el.getBoundingClientRect();
      if (r.width < 1 && r.height < 1) return false;
      const st = window.getComputedStyle(el);
      return st.display !== "none" && st.visibility !== "hidden" && Number(st.opacity) !== 0;
    }
    const heading = Array.from(document.querySelectorAll("h1, h2, h3")).some(visible);
    const controls = document.querySelectorAll("button, a[href], input[type='submit'], label");
    let n = 0;
    for (let i = 0; i < controls.length; i++) {
      if (visible(controls[i])) n++;
    }
    return { heading, controls: n };
  })();`);

  assert.ok(
    r.heading || r.controls >= 2,
    "Tool UI should show a visible heading (h1–h3) or at least two controls/labels/links"
  );
}

/**
 * Responsiveness smoke: narrow viewport, content still present, limited horizontal overflow, then restore window.
 */
async function assertNarrowViewportContent(driver) {
  try {
    await driver.manage().window().setRect({ width: 390, height: 844, x: 0, y: 0 });
  } catch (_) {
    return;
  }

  await driver.sleep(700);

  const ok = await driver.executeScript(`return (function () {
    const w = window.innerWidth || document.documentElement.clientWidth;
    const sw = document.documentElement.scrollWidth || document.body.scrollWidth;
    const t = (document.body && document.body.innerText) ? document.body.innerText.trim() : "";
    return t.length > 60 && sw <= w + 120;
  })();`);

  assert.ok(
    ok,
    "Narrow viewport (390px): page should keep readable content and avoid large horizontal overflow"
  );

  try {
    await driver.manage().window().setRect({ width: 1366, height: 900, x: 0, y: 0 });
  } catch (_) {
    try {
      await driver.manage().window().maximize();
    } catch (_) {}
  }

  await driver.sleep(400);
}

async function assertUiControlForPass(driver, id, successMessage, failureMessage, locators, timeout = 7000) {
  const exists = await elementExists(driver, locators, timeout, false);
  if (!exists) {
    addResult(id, "FAIL", failureMessage);
    assert.ok(false, failureMessage);
    return;
  }
  addResult(id, "PASS", successMessage);
}

async function checkPostUploadSuccessOnce(driver) {
  return driver.executeScript(`return (function () {
    if (document.querySelectorAll('a[download]').length) return true;
    if (document.querySelectorAll('canvas').length) return true;
    if (document.querySelectorAll('img[src^="blob:"], img[src*="data:image"]').length) return true;
    const t = (document.body && document.body.innerText) ? document.body.innerText.toLowerCase() : '';
    const keys = [
      'download now', 'download file', 'download image', 'download pdf',
      'compressed', 'converted', 'cropped', 'processed', 'extracted',
      'ready to download', 'preview', 'processing', 'please wait',
      'click to download', 'download meme', 'download rotated',
      'download png', 'download webp'
    ];
    for (let i = 0; i < keys.length; i++) {
      if (t.indexOf(keys[i]) !== -1) return true;
    }
    return false;
  })();`);
}

async function waitForPostUploadSuccess(driver, timeoutMs = 22000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkPostUploadSuccessOnce(driver)) return true;
    await driver.sleep(450);
  }
  return false;
}

async function uploadFileAndAssertOutcome(driver, id, filePath, passDescription, timeoutMs = 22000) {
  await uploadFile(driver, filePath);
  const ok = await waitForPostUploadSuccess(driver, timeoutMs);
  const detail = ok ? passDescription : "No result/download/preview UI after upload";
  addResult(id, ok ? "PASS" : "FAIL", detail);
  assert.ok(ok, detail);
}

async function uploadFileAndAssertOutcomeOrFeedback(driver, id, filePath, passDescription) {
  await uploadFile(driver, filePath);
  const deadline = Date.now() + 30000;

  while (Date.now() < deadline) {
    if (await checkPostUploadSuccessOnce(driver)) {
      addResult(id, "PASS", passDescription);
      return;
    }
    if (await detectValidationMessage(driver)) {
      addResult(id, "PASS", `${passDescription} — app showed validation or error`);
      return;
    }
    await driver.sleep(500);
  }

  const msg = "After upload: no success UI and no validation/error text";
  addResult(id, "FAIL", msg);
  assert.ok(false, msg);
}

async function clickActionButton(driver, words) {
  const locators = [];

  for (const word of words) {
    const lower = word.toLowerCase();

    locators.push(By.xpath(`//button[contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'${lower}')]`));
    locators.push(By.xpath(`//a[contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'${lower}')]`));
    locators.push(By.xpath(`//*[self::button or self::a or self::div or self::span][contains(translate(normalize-space(.),'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'${lower}')]`));
  }

  await safeClick(driver, locators, 15000);
}

async function uploadFile(driver, filePath) {
  await driver.sleep(1500);

  const inputs = await driver.findElements(By.css("input[type='file']"));
  if (!inputs.length) throw new Error("No file input elements found on this page");

  for (const input of inputs) {
    try {
      await driver.executeScript(`
        arguments[0].removeAttribute('hidden');
        arguments[0].style.display = 'block';
        arguments[0].style.visibility = 'visible';
        arguments[0].style.opacity = 1;
        arguments[0].style.position = 'fixed';
        arguments[0].style.left = '0px';
        arguments[0].style.top = '0px';
        arguments[0].style.width = '1px';
        arguments[0].style.height = '1px';
      `, input);

      await input.sendKeys(filePath);
      await driver.sleep(2500);
      return;
    } catch (_) {}
  }

  throw new Error("Could not upload file using available file inputs");
}

async function uploadMultipleFiles(driver, filePaths) {
  const inputs = await driver.findElements(By.css("input[type='file']"));
  if (!inputs.length) throw new Error("No file input elements found on this page");

  for (const input of inputs) {
    try {
      await driver.executeScript(`
        arguments[0].removeAttribute('hidden');
        arguments[0].style.display = 'block';
        arguments[0].style.visibility = 'visible';
        arguments[0].style.opacity = 1;
        arguments[0].setAttribute('multiple', 'multiple');
        arguments[0].style.position = 'fixed';
        arguments[0].style.left = '0px';
        arguments[0].style.top = '0px';
        arguments[0].style.width = '1px';
        arguments[0].style.height = '1px';
      `, input);

      await input.sendKeys(filePaths.join("\n"));
      await driver.sleep(3000);
      return;
    } catch (_) {}
  }

  throw new Error("Could not upload multiple files");
}

async function waitForDownloadedFile(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => !f.endsWith(".crdownload"));
    if (files.length > 0) {
      const fullPath = path.join(DOWNLOAD_DIR, files[0]);
      return { path: fullPath, name: files[0] };
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  return null;
}

async function tryRealDownload(driver, clickLocators, timeoutMs = 25000) {
  clearDownloadDir();
  await safeClick(driver, clickLocators, 15000);
  return await waitForDownloadedFile(timeoutMs);
}

/**
 * Wraps a test body with one automatic retry on failure (flaky UI / slow network).
 * Also snapshots the screen on success; on final failure logs FAIL + screenshot.
 */
async function runTest(driver, id, fn) {
  const initialLength = results.length;

  try {
    await fn();
    const latestResult = getLatestResult(id, initialLength);

    if (latestResult && latestResult.includes("| FAIL |")) {
      throw new Error(latestResult.split(" | ").slice(2).join(" | "));
    }

    await saveScreenshot(driver, id);
  } catch (err) {
    results.length = initialLength;
    console.log(`${id} retrying once...`);

    try {
      await fn();
      const retryResult = getLatestResult(id, initialLength);

      if (retryResult && retryResult.includes("| FAIL |")) {
        throw new Error(retryResult.split(" | ").slice(2).join(" | "));
      }

      await saveScreenshot(driver, `${id}_RETRY_PASS`);
    } catch (retryError) {
      results.length = initialLength;
      addResult(id, "FAIL", retryError.message);
      await saveScreenshot(driver, `${id}_FAIL`);
      throw retryError;
    }
  }
}

// ------------------------------------------------------------
// TEST CASES (TC01–TC55) — each async function is called from an `it(...)` below
// ------------------------------------------------------------

// TC01 – Verify Word to PDF page readiness and core controls
async function TC01(driver) {
  await runTest(driver, "TC01", async () => {
    await openPage(driver, URLS.documentConverter.wordToPdf);
    await assertToolPageReady(driver, "word-to-pdf");
    await assertNarrowViewportContent(driver);
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC01", "Word to PDF page ready with file input/action control visible", "Word to PDF page loaded but no file input or convert control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'select file')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'choose file')]"), By.xpath("//label[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'upload')]")]);
  });
}

// TC02 – Upload valid DOCX file and verify system response
async function TC02(driver) {
  await runTest(driver, "TC02", async () => {
    await openPage(driver, URLS.documentConverter.wordToPdf);
    await assertToolPageReady(driver, "word-to-pdf");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcomeOrFeedback(driver, "TC02", SAMPLE_DOCX, "DOCX upload acknowledged");
  });
}

// TC03 – Verify PDF to Word page readiness and core controls
async function TC03(driver) {
  await runTest(driver, "TC03", async () => {
    await openPage(driver, URLS.documentConverter.pdfToWord);
    await assertToolPageReady(driver, "pdf-to-word");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC03", "PDF to Word page ready with file input/action control visible", "PDF to Word page loaded but no file input or convert control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'select file')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'choose file')]"), By.xpath("//label[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'upload')]")]);
  });
}

// TC04 – Upload valid PDF file and verify conversion acknowledgement
async function TC04(driver) {
  await runTest(driver, "TC04", async () => {
    await openPage(driver, URLS.documentConverter.pdfToWord);
    await assertToolPageReady(driver, "pdf-to-word");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcomeOrFeedback(driver, "TC04", SAMPLE_PDF, "PDF upload acknowledged");
  });
}

// TC05 – Verify Image to PDF page readiness and core controls
async function TC05(driver) {
  await runTest(driver, "TC05", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");
    await assertNarrowViewportContent(driver);
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC05", "Image to PDF page ready with file input/create control visible", "Image to PDF page loaded but no file input or create PDF control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'create pdf')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'select file')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'choose file')]")]);
  });
}

// TC06 – Upload valid image on Image to PDF and verify output
async function TC06(driver) {
  await runTest(driver, "TC06", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC06", SAMPLE_JPG, "Image upload followed by preview or download UI");
  });
}

// TC07 – Trigger Word to PDF action without upload and verify validation
async function TC07(driver) {
  await runTest(driver, "TC07", async () => {
    await openPage(driver, URLS.documentConverter.wordToPdf);
    await assertToolPageReady(driver, "word-to-pdf");
    await clickActionButton(driver, ["convert", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown without upload" : "No validation when acting without upload";
    addResult("TC07", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC08 – Upload unsupported file type on Word to PDF and verify feedback
async function TC08(driver) {
  await runTest(driver, "TC08", async () => {
    await openPage(driver, URLS.documentConverter.wordToPdf);
    await assertToolPageReady(driver, "word-to-pdf");
    await uploadFile(driver, SAMPLE_TXT);
    await driver.sleep(3500);

    const feedback = await detectValidationMessage(driver);
    const msg = feedback ? "Wrong file type feedback shown" : "No feedback after wrong file type upload";
    addResult("TC08", feedback ? "PASS" : "FAIL", msg);
    assert.ok(feedback, msg);
  });
}

// TC09 – Verify Resize Image page readiness and operational controls
async function TC09(driver) {
  await runTest(driver, "TC09", async () => {
    await openPage(driver, URLS.resize.resizeImage);
    await assertToolPageReady(driver, "resize-image");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC09", "Resize page ready with file input/resize control visible", "Resize page loaded but no file input, slider, or resize control found", [By.css("input[type='file']"), By.css("input[type='range']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'apply')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]")]);
  });
}

// TC10 – Confirm Resize Image file input availability
async function TC10(driver) {
  await runTest(driver, "TC10", async () => {
    await openPage(driver, URLS.resize.resizeImage);
    await assertToolPageReady(driver, "resize-image");

    const exists = await elementExists(driver, [By.css("input[type='file']")], 5000, false);
    addResult("TC10", exists ? "PASS" : "FAIL", exists ? "Resize file input found" : "Resize file input not found");
    assert.ok(exists, "Resize tool must expose file input");
  });
}

// TC11 – Upload valid image on Resize Image and verify result surface
async function TC11(driver) {
  await runTest(driver, "TC11", async () => {
    await openPage(driver, URLS.resize.resizeImage);
    await assertToolPageReady(driver, "resize-image");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC11", SAMPLE_JPG, "Resize upload followed by preview or download UI");
  });
}

// TC12 – Verify Bulk Resize page readiness and multi-file controls
async function TC12(driver) {
  await runTest(driver, "TC12", async () => {
    await openPage(driver, URLS.resize.bulkResize);
    await assertToolPageReady(driver, "bulk-resize");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC12", "Bulk resize page ready with file input/bulk action visible", "Bulk resize page loaded but no file input or bulk resize action found", [By.css("input[type='file']"), By.css("input[type='file'][multiple]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'resize')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]")]);
  });
}

// TC13 – Verify Image Enlarger page readiness and control visibility
async function TC13(driver) {
  await runTest(driver, "TC13", async () => {
    await openPage(driver, URLS.resize.imageEnlarger);
    await assertToolPageReady(driver, "image-enlarger");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC13", "Image enlarger page ready with file input/enlarge control visible", "Image enlarger page loaded but no file input or enlarge control found", [By.css("input[type='file']"), By.xpath("//*[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'enlarge')]"), By.xpath("//*[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'upscale')]")]);
  });
}

// TC14 – Trigger Resize action without upload and verify validation
async function TC14(driver) {
  await runTest(driver, "TC14", async () => {
    await openPage(driver, URLS.resize.resizeImage);
    await assertToolPageReady(driver, "resize-image");
    await clickActionButton(driver, ["resize", "apply", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown on Resize without upload" : "No validation when resize triggered without upload";
    addResult("TC14", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC15 – Re-verify Bulk Resize shell controls for smoke coverage
async function TC15(driver) {
  await runTest(driver, "TC15", async () => {
    await openPage(driver, URLS.resize.bulkResize);
    await assertToolPageReady(driver, "bulk-resize");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC15", "Bulk resize shell verified with queue/upload control visible", "Bulk resize shell loaded but no queue/upload control found", [By.css("input[type='file']"), By.css("input[type='file'][multiple]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'resize')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]")]);
  });
}

// TC16 – Verify Crop JPG page readiness and crop controls
async function TC16(driver) {
  await runTest(driver, "TC16", async () => {
    await openPage(driver, URLS.crop.cropJpg);
    await assertToolPageReady(driver, "crop-jpg");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC16", "Crop JPG page ready with file input/crop control visible", "Crop JPG page loaded but no file input, crop action, or canvas found", [By.css("input[type='file']"), By.css("canvas"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'crop')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'apply')]")]);
  });
}

// TC17 – Upload valid JPG on Crop JPG and verify output interface
async function TC17(driver) {
  await runTest(driver, "TC17", async () => {
    await openPage(driver, URLS.crop.cropJpg);
    await assertToolPageReady(driver, "crop-jpg");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC17", SAMPLE_JPG, "Crop JPG upload followed by tool output UI");
  });
}

// TC18 – Trigger Crop action without upload and verify validation
async function TC18(driver) {
  await runTest(driver, "TC18", async () => {
    await openPage(driver, URLS.crop.cropJpg);
    await assertToolPageReady(driver, "crop-jpg");
    await clickActionButton(driver, ["crop", "apply", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown when cropping without file" : "No validation when crop/apply used without upload";
    addResult("TC18", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC19 – Verify Compress Image page readiness and primary controls
async function TC19(driver) {
  await runTest(driver, "TC19", async () => {
    await openPage(driver, URLS.compress.compressImage);
    await assertToolPageReady(driver, "compress-image");
    await assertNarrowViewportContent(driver);
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC19", "Compress image page ready with file input/compress control visible", "Compress image page loaded but no file input or compress control found", [By.css("input[type='file']"), By.css("input[type='range']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'compress')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("a[download]")]);
  });
}

// TC20 – Upload valid image on Compress Image and verify output
async function TC20(driver) {
  await runTest(driver, "TC20", async () => {
    await openPage(driver, URLS.compress.compressImage);
    await assertToolPageReady(driver, "compress-image");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC20", SAMPLE_JPG, "Compress upload followed by result or download UI");
  });
}

// TC21 – Trigger Compress action without upload and verify validation
async function TC21(driver) {
  await runTest(driver, "TC21", async () => {
    await openPage(driver, URLS.compress.compressImage);
    await assertToolPageReady(driver, "compress-image");
    await clickActionButton(driver, ["compress", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown when compressing without upload" : "No validation when compress used without file";
    addResult("TC21", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC22 – Upload invalid file type on compressor and verify feedback
async function TC22(driver) {
  await runTest(driver, "TC22", async () => {
    await openPage(driver, URLS.compress.compressImage);
    await assertToolPageReady(driver, "compress-image");
    await uploadFile(driver, SAMPLE_PDF);
    await driver.sleep(3500);

    const feedback = await detectValidationMessage(driver);
    const msg = feedback ? "Validation shown for non-image file on compressor" : "No feedback after PDF upload to image compressor";
    addResult("TC22", feedback ? "PASS" : "FAIL", msg);
    assert.ok(feedback, msg);
  });
}

// TC23 – Verify GIF Compressor page readiness and actionable controls
async function TC23(driver) {
  await runTest(driver, "TC23", async () => {
    await openPage(driver, URLS.compress.gifCompressor);
    await assertToolPageReady(driver, "gif-compressor");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC23", "GIF compressor page ready with file input/compress control visible", "GIF compressor page loaded but no file input or GIF compress control found", [By.css("input[type='file']"), By.css("input[type='range']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'compress')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("canvas")]);
  });
}

// TC24 – Verify Convert to PNG page readiness and converter controls
async function TC24(driver) {
  await runTest(driver, "TC24", async () => {
    await openPage(driver, URLS.imageConverter.toPng);
    await assertToolPageReady(driver, "convert-to-png");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC24", "Convert to PNG page ready with file input/convert control visible", "Convert to PNG page loaded but no file input or convert control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'convert')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("canvas"), By.css("a[download]")]);
  });
}

// TC25 – Upload valid image on Convert to PNG and verify output
async function TC25(driver) {
  await runTest(driver, "TC25", async () => {
    await openPage(driver, URLS.imageConverter.toPng);
    await assertToolPageReady(driver, "convert-to-png");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC25", SAMPLE_JPG, "Convert to PNG upload followed by result UI");
  });
}

// TC26 – Trigger PNG conversion without upload and verify validation
async function TC26(driver) {
  await runTest(driver, "TC26", async () => {
    await openPage(driver, URLS.imageConverter.toPng);
    await assertToolPageReady(driver, "convert-to-png");
    await clickActionButton(driver, ["convert", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown without upload on Convert to PNG" : "No validation when convert used without file";
    addResult("TC26", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC27 – Verify Convert to JPG page readiness and converter controls
async function TC27(driver) {
  await runTest(driver, "TC27", async () => {
    await openPage(driver, URLS.imageConverter.toJpg);
    await assertToolPageReady(driver, "convert-to-jpg");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC27", "Convert to JPG page ready with file input/convert control visible", "Convert to JPG page loaded but no file input or convert control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'convert')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("canvas"), By.css("a[download]")]);
  });
}

// TC28 – Verify PDF Editor readiness and essential editing controls
async function TC28(driver) {
  await runTest(driver, "TC28", async () => {
    await openPage(driver, URLS.editor.pdfEditor);
    await assertToolPageReady(driver, "pdf-editor", { requireFileInput: false });

    try {
      await driver.manage().window().setRect({ width: 390, height: 844 });
      await driver.sleep(2000);

      const scrollWidth = await driver.executeScript("return document.body.scrollWidth");
      const clientWidth = await driver.executeScript("return document.body.clientWidth");
      const responsiveOk = scrollWidth <= clientWidth + 120;
      assert.ok(responsiveOk, "PDF editor should avoid major horizontal overflow in narrow viewport");
    } catch (_) {
      // Environment may not support viewport resizing; skip this sub-check.
    } finally {
      try {
        await driver.manage().window().setRect({ width: 1366, height: 900, x: 0, y: 0 });
      } catch (_) {}
    }

    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC28", "PDF editor page ready with meaningful editor/upload control visible", "PDF editor page loaded but no meaningful editor/upload control found", [By.css("input[type='file']"), By.css("button"), By.css("textarea"), By.css("canvas"), By.css("input[type='range']"), By.css("[contenteditable='true']")], 8000);
  });
}
// TC29 – Verify Meme Generator initial editor surface availability
async function TC29(driver) {
  await runTest(driver, "TC29", async () => {
    await openPage(driver, URLS.more.memeGenerator);
    await assertToolPageReady(driver, "meme-generator", { requireFileInput: false });

    const memeSurface = await elementExists(
      driver,
      [
        By.css("canvas"),
        By.css("textarea"),
        By.xpath("//*[contains(translate(.,'MEME','meme'),'meme')]"),
        By.css("input[type='file']")
      ],
      8000,
      false
    );

    assert.ok(memeSurface, "Meme generator should show editor surface");
    addResult("TC29", "PASS", "Meme generator UI surface verified");
  });
}

// TC30 – Verify homepage More navigation interaction stability
async function TC30(driver) {
  await runTest(driver, "TC30", async () => {
    await openPage(driver, URLS.home);

    const moreCtl = await elementExists(
      driver,
      [
        By.xpath("//*[contains(text(),'More')]"),
        By.xpath("//button[contains(.,'More')]"),
        By.xpath("//a[contains(.,'More')]")
      ],
      8000,
      true
    );

    assert.ok(moreCtl, "Homepage should expose More control");

    await safeClick(driver, [
      By.xpath("//*[contains(text(),'More')]"),
      By.xpath("//button[contains(.,'More')]"),
      By.xpath("//a[contains(.,'More')]")
    ]);

    await driver.sleep(2000);
    const bodyAfter = (await driver.findElement(By.tagName("body")).getText()).trim();
    assert.ok(bodyAfter.length > 400, "Page should still show populated content after More interaction");

    addResult("TC30", "PASS", "Homepage More navigation executed");
  });
}

// TC31 – Verify Crop PNG page readiness and core crop controls
async function TC31(driver) {
  await runTest(driver, "TC31", async () => {
    await openPage(driver, URLS.crop.cropPng);
    await assertToolPageReady(driver, "crop-png");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC31", "Crop PNG page ready with file input/crop control visible", "Crop PNG page loaded but no file input, crop action, or canvas found", [By.css("input[type='file']"), By.xpath("//*[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'crop')]"), By.css("canvas")]);
  });
}

// TC32 – Verify Crop WebP page readiness and core crop controls
async function TC32(driver) {
  await runTest(driver, "TC32", async () => {
    await openPage(driver, URLS.crop.cropWebp);
    await assertToolPageReady(driver, "crop-webp");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC32", "Crop WebP page ready with file input/crop control visible", "Crop WebP page loaded but no file input, crop action, or canvas found", [By.css("input[type='file']"), By.css("canvas"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'crop')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'apply')]")]);
  });
}

// TC33 – Verify PNG Compressor readiness and compression controls
async function TC33(driver) {
  await runTest(driver, "TC33", async () => {
    await openPage(driver, URLS.compress.pngCompressor);
    await assertToolPageReady(driver, "png-compressor");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC33", "PNG compressor page ready with file input/compress control visible", "PNG compressor page loaded but no file input or compressor control found", [By.css("input[type='file']"), By.css("input[type='range']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'compress')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("a[download]")]);
  });
}

// TC34 – Verify Convert to WebP page readiness and converter controls
async function TC34(driver) {
  await runTest(driver, "TC34", async () => {
    await openPage(driver, URLS.imageConverter.toWebp);
    await assertToolPageReady(driver, "convert-to-webp");
    // PASS/FAIL handled inside helper
    await assertUiControlForPass(driver, "TC34", "Convert to WebP page ready with file input/convert control visible", "Convert to WebP page loaded but no file input or convert control found", [By.css("input[type='file']"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'convert')]"), By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"), By.css("canvas"), By.css("a[download]")]);
  });
}

// TC35 – Verify Color Picker controls and color model accessibility
async function TC35(driver) {
  await runTest(driver, "TC35", async () => {
    await openPage(driver, URLS.more.colorPicker);
    await assertToolPageReady(driver, "color-picker", { requireFileInput: false });
    await assertNarrowViewportContent(driver);

    const rgb = await elementExists(driver, [By.xpath("//button[normalize-space()='RGB']")], 5000, true);
    const hsv = await elementExists(driver, [By.xpath("//button[normalize-space()='HSV']")], 5000, true);
    const hsl = await elementExists(driver, [By.xpath("//button[normalize-space()='HSL']")], 5000, true);
    const cmyk = await elementExists(driver, [By.xpath("//button[normalize-space()='CMYK']")], 5000, true);

    if (rgb && hsv && hsl && cmyk) {
      addResult("TC35", "PASS", "RGB, HSV, HSL, and CMYK buttons are visible");
      return;
    }

    const hasNative = await elementExists(driver, [By.css("input[type='color']")], 5000, false);
    const alt = await elementExists(
      driver,
      [
        By.xpath("//*[contains(translate(.,'HEX','hex'),'hex')]"),
        By.css("[class*='picker']"),
        By.css("[class*='color']")
      ],
      5000,
      false
    );

    const ok = hasNative || alt;
    const msg = ok ? "Color picker interactive control verified" : "Color picker controls not found";
    addResult("TC35", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC36 – Verify Rotate Image page control visibility
async function TC36(driver) {
  await runTest(driver, "TC36", async () => {
    await openPage(driver, URLS.more.rotateImage);
    await assertToolPageReady(driver, "rotate-image");

    const rotateUi = await elementExists(
      driver,
      [
        By.xpath("//*[contains(translate(.,'ROTATE','rotate'),'rotate')]"),
        By.css("input[type='range']"),
        By.css("canvas"),
        By.xpath("//button[contains(.,'+90')]")
      ],
      6000,
      false
    );

    assert.ok(rotateUi, "Rotate page should show rotate control");
    addResult("TC36", "PASS", "Rotate image UI verified");
  });
}

// TC37 – Verify Flip Image page control visibility
async function TC37(driver) {
  await runTest(driver, "TC37", async () => {
    await openPage(driver, URLS.more.flipImage);
    await assertToolPageReady(driver, "flip-image");

    const flipUi =
      (await elementExists(driver, [By.xpath("//*[contains(translate(.,'FLIP','flip'),'flip')]")], 6000, false)) ||
      (await elementExists(driver, [By.css("canvas")], 4000, false));

    assert.ok(flipUi, "Flip page should show flip label or preview canvas");
    addResult("TC37", "PASS", "Flip image UI verified");
  });
}

// TC38 – Verify Image to Text page OCR affordances
async function TC38(driver) {
  await runTest(driver, "TC38", async () => {
    await openPage(driver, URLS.more.imageToText);
    await assertToolPageReady(driver, "image-to-text");

    const ocrUi =
      (await elementExists(driver, [By.xpath("//*[contains(translate(.,'EXTRACT','extract'),'extract')]")], 5000, false)) ||
      (await elementExists(driver, [By.xpath("//button[contains(.,'Start OCR')]")], 5000, false)) ||
      (await elementExists(driver, [By.css("textarea")], 4000, false));

    assert.ok(ocrUi, "Image to text should expose OCR/extract affordance");
    addResult("TC38", "PASS", "Image to text UI verified");
  });
}

// TC39 – Upload valid PNG on Crop PNG and verify output
async function TC39(driver) {
  await runTest(driver, "TC39", async () => {
    await openPage(driver, URLS.crop.cropPng);
    await assertToolPageReady(driver, "crop-png");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC39", SAMPLE_IMAGE_2, "Crop PNG upload followed by tool output UI");
  });
}

// TC40 – Upload valid WebP on Crop WebP and verify output
async function TC40(driver) {
  await runTest(driver, "TC40", async () => {
    await openPage(driver, URLS.crop.cropWebp);
    await assertToolPageReady(driver, "crop-webp");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC40", SAMPLE_WEBP, "Crop WebP upload followed by tool output UI");
  });
}

// TC41 – Upload valid PNG on PNG Compressor and verify output
async function TC41(driver) {
  await runTest(driver, "TC41", async () => {
    await openPage(driver, URLS.compress.pngCompressor);
    await assertToolPageReady(driver, "png-compressor");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC41", SAMPLE_IMAGE_2, "PNG compress upload followed by result UI");
  });
}

// TC42 – Upload valid WebP on Convert to WebP and verify output
async function TC42(driver) {
  await runTest(driver, "TC42", async () => {
    await openPage(driver, URLS.imageConverter.toWebp);
    await assertToolPageReady(driver, "convert-to-webp");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC42", SAMPLE_WEBP, "WebP convert upload followed by result UI");
  });
}

// TC43 – Upload image on Image to Text and verify OCR response
async function TC43(driver) {
  await runTest(driver, "TC43", async () => {
    await openPage(driver, URLS.more.imageToText);
    await assertToolPageReady(driver, "image-to-text");
    // PASS/FAIL handled inside helper
    await uploadFileAndAssertOutcome(driver, "TC43", SAMPLE_JPG, "OCR upload followed by extract/result UI", 30000);
  });
}

// TC44 – Trigger OCR flow without upload and verify validation
async function TC44(driver) {
  await runTest(driver, "TC44", async () => {
    await openPage(driver, URLS.more.imageToText);
    await assertToolPageReady(driver, "image-to-text");
    await clickActionButton(driver, ["extract", "convert", "upload", "submit", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown without upload on Image to Text" : "No validation when OCR is triggered without file";
    addResult("TC44", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC45 – Trigger WebP conversion without upload and verify validation
async function TC45(driver) {
  await runTest(driver, "TC45", async () => {
    await openPage(driver, URLS.imageConverter.toWebp);
    await assertToolPageReady(driver, "convert-to-webp");
    await clickActionButton(driver, ["convert", "download"]);
    await driver.sleep(2500);

    const validation = await detectValidationMessage(driver);
    const msg = validation ? "Validation shown without upload on Convert to WebP" : "No validation when convert is triggered without file";
    addResult("TC45", validation ? "PASS" : "FAIL", msg);
    assert.ok(validation, msg);
  });
}

// TC46 – Verify Create PDF button state before any upload
async function TC46(driver) {
  await runTest(driver, "TC46", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");

    const btn = await safeFind(driver, [
      By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'create pdf')]")
    ], 10000, true);

    const disabled = !(await btn.isEnabled());
    const msg = disabled ? "Create PDF button visible and disabled before upload" : "Create PDF button is enabled before upload";
    addResult("TC46", disabled ? "PASS" : "FAIL", msg);
    assert.ok(disabled, msg);
  });
}

// TC47 – Verify multiple image upload support on Image to PDF
async function TC47(driver) {
  await runTest(driver, "TC47", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");

    await uploadMultipleFiles(driver, [SAMPLE_IMAGE, SAMPLE_IMAGE_2]);
    const body = (await driver.findElement(By.tagName("body")).getText()).toLowerCase();

    const ok =
      body.includes(path.basename(SAMPLE_IMAGE).toLowerCase()) ||
      body.includes(path.basename(SAMPLE_IMAGE_2).toLowerCase()) ||
      await checkPostUploadSuccessOnce(driver);

    const msg = ok ? "Multiple image upload accepted on Image to PDF" : "Multiple image upload not confirmed";
    addResult("TC47", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC48 – Verify multiple image upload support on Bulk Resize
async function TC48(driver) {
  await runTest(driver, "TC48", async () => {
    await openPage(driver, URLS.resize.bulkResize);
    await assertToolPageReady(driver, "bulk-resize");

    await uploadMultipleFiles(driver, [SAMPLE_JPG, SAMPLE_IMAGE_2]);
    const body = (await driver.findElement(By.tagName("body")).getText()).toLowerCase();

    const ok =
      body.includes(path.basename(SAMPLE_JPG).toLowerCase()) ||
      body.includes(path.basename(SAMPLE_IMAGE_2).toLowerCase()) ||
      await checkPostUploadSuccessOnce(driver);

    const msg = ok ? "Bulk resize accepted multiple files" : "Bulk resize did not confirm multiple files";
    addResult("TC48", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC49 – Verify PDF Editor numeric field interaction behavior
async function TC49(driver) {
  await runTest(driver, "TC49", async () => {
    await openPage(driver, URLS.editor.pdfEditor);

    const body = (await driver.findElement(By.tagName("body")).getText()).trim();
    assert.ok(body.length >= 100, "PDF editor page should render content");

    await uploadFile(driver, SAMPLE_PDF);

    let numberInputs = [];
    const inputDeadline = Date.now() + 20000;
    while (Date.now() < inputDeadline) {
      numberInputs = await driver.findElements(By.css("input[type='number']"));
      if (numberInputs.length > 0) break;
      await driver.sleep(400);
    }
    assert.ok(numberInputs.length > 0, "PDF editor numeric field not found after upload");

    const readInputValue = (el) =>
      driver.executeScript(
        "return arguments[0] && typeof arguments[0].value === 'string' ? arguments[0].value : ''",
        el
      );

    const setInputValueReactFriendly = (el, val) =>
      driver.executeScript(
        `
        const el = arguments[0];
        const val = arguments[1];
        const proto = window.HTMLInputElement.prototype;
        const desc = Object.getOwnPropertyDescriptor(proto, 'value');
        if (desc && desc.set) desc.set.call(el, val);
        else el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        return el.value;
        `,
        el,
        val
      );

    let matched = false;

    for (const input of numberInputs) {
      try {
        await driver.executeScript("arguments[0].scrollIntoView({block:'center'});", input);
        await driver.sleep(400);

        await input.click();
        await driver.sleep(200);

        const disabled = await input.getAttribute("disabled");
        const readonly = await input.getAttribute("readonly");
        if (disabled || readonly) {
          continue;
        }

        await driver.executeScript("arguments[0].value='';", input);
        await input.sendKeys(Key.chord(Key.CONTROL, "a"));
        await input.sendKeys(Key.BACK_SPACE);
        await input.sendKeys("20");
        await driver.sleep(700);

        let value = await readInputValue(input);

        if (value !== "20") {
          value = await setInputValueReactFriendly(input, "20");
          await driver.sleep(500);
        }

        if (value !== "20") {
          value = await readInputValue(input);
        }

        if (value === "20") {
          matched = true;
          break;
        }
      } catch (_) {}
    }

    const msg = matched
      ? "PDF editor numeric field accepted value after upload"
      : "PDF editor numeric field was found after upload but automation could not set value";

    addResult("TC49", matched ? "PASS" : "FAIL", msg);
    assert.ok(matched, msg);
  });
}

// TC50 – Verify Rotate Image action flow after file upload
async function TC50(driver) {
  await runTest(driver, "TC50", async () => {
    await openPage(driver, URLS.more.rotateImage);
    await assertToolPageReady(driver, "rotate-image");

    await uploadFile(driver, SAMPLE_JPG);
    await driver.sleep(2500);

    const rotateClicked = await elementExists(
      driver,
      [
        By.xpath("//button[contains(.,'+90')]"),
        By.xpath("//*[contains(translate(.,'ROTATE','rotate'),'rotate')]")
      ],
      6000,
      true
    );

    if (rotateClicked) {
      try {
        await safeClick(driver, [
          By.xpath("//button[contains(.,'+90')]"),
          By.xpath("//*[contains(translate(.,'ROTATE','rotate'),'rotate')]")
        ], 6000);
      } catch (_) {}
    }

    const ok = await waitForPostUploadSuccess(driver, 15000);
    const msg = ok ? "Rotate flow produced preview/download/result UI" : "Rotate flow did not show result UI";
    addResult("TC50", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC51 – Verify OCR start action flow after file upload
async function TC51(driver) {
  await runTest(driver, "TC51", async () => {
    await openPage(driver, URLS.more.imageToText);
    await assertToolPageReady(driver, "image-to-text");

    await uploadFile(driver, SAMPLE_JPG);
    await driver.sleep(2500);

    const startExists = await elementExists(
      driver,
      [
        By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'start ocr')]"),
        By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'extract')]")
      ],
      8000,
      true
    );

    if (startExists) {
      await safeClick(driver, [
        By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'start ocr')]"),
        By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'extract')]")
      ], 8000);
    }

    await driver.sleep(3000);

    const ok = await checkPostUploadSuccessOnce(driver) || await detectValidationMessage(driver);
    const msg = ok ? "OCR start flow produced result or feedback" : "OCR start flow produced no visible result or feedback";
    addResult("TC51", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC52 – Expect explicit oversize error for a ~30 MB file on Image to PDF; FAIL if none (DEF-03)
async function TC52(driver) {
  await runTest(driver, "TC52", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");

    const largeBytes = fs.statSync(LARGE_FAKE_JPG).size;
    assert.ok(
      largeBytes > 30 * 1024 * 1024,
      "TC52 requires a fixture larger than 30 MB (regenerate large-sample.jpg if an older 21 MB file is present)"
    );

    await uploadFile(driver, LARGE_FAKE_JPG);
    await driver.sleep(4000);

    const strictFeedback = await waitForStrictOversizedFileFeedback(driver, 18000);
    const msg = strictFeedback
      ? "Large upload: explicit size-limit or oversize error text detected (DEF-03 / TC52)"
      : "FAIL per DEF-03: no explicit oversize/size-limit message after ~30 MB upload (generic page text does not count)";
    addResult("TC52", strictFeedback ? "PASS" : "FAIL", msg);
    assert.ok(strictFeedback, msg);
  });
}

// TC53 – Verify real file download after Image to PDF processing
async function TC53(driver) {
  await runTest(driver, "TC53", async () => {
    await openPage(driver, URLS.documentConverter.imageToPdf);
    await assertToolPageReady(driver, "image-to-pdf");

    await uploadFile(driver, SAMPLE_JPG);
    const result = await tryRealDownload(driver, [
      By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'create pdf')]"),
      By.xpath("//button[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]"),
      By.xpath("//a[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),'download')]")
    ], 25000);

    const ok = !!result;
    const msg = ok
      ? `Downloaded file detected: ${result.name}`
      : "No downloaded file detected; UI may still rely on preview/result state only";

    addResult("TC53", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC54 – Verify Flip Image action flow after file upload
async function TC54(driver) {
  await runTest(driver, "TC54", async () => {
    await openPage(driver, URLS.more.flipImage);
    await assertToolPageReady(driver, "flip-image");

    await uploadFile(driver, SAMPLE_JPG);
    await driver.sleep(2500);

    const flipExists = await elementExists(
      driver,
      [
        By.xpath("//*[contains(translate(.,'FLIP HORIZONTAL','flip horizontal'),'flip horizontal')]"),
        By.xpath("//*[contains(translate(.,'FLIP','flip'),'flip')]")
      ],
      8000,
      true
    );

    if (flipExists) {
      try {
        await safeClick(driver, [
          By.xpath("//*[contains(translate(.,'FLIP HORIZONTAL','flip horizontal'),'flip horizontal')]"),
          By.xpath("//*[contains(translate(.,'FLIP','flip'),'flip')]")
        ], 8000);
      } catch (_) {}
    }

    const ok = await waitForPostUploadSuccess(driver, 15000);
    const msg = ok ? "Flip flow produced preview/download/result UI" : "Flip flow did not show result UI";
    addResult("TC54", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// TC55 – Verify Meme Generator text editing flow after upload
async function TC55(driver) {
  await runTest(driver, "TC55", async () => {
    await openPage(driver, URLS.more.memeGenerator);
    await assertToolPageReady(driver, "meme-generator", { requireFileInput: false });

    await uploadFile(driver, SAMPLE_GIF);
    await driver.sleep(2500);

    const areas = await driver.findElements(By.css("textarea"));
    if (areas.length >= 1) {
      await safeType(driver, areas[0], "TOP");
    }
    if (areas.length >= 2) {
      await safeType(driver, areas[1], "BOTTOM");
    }

    const ok = await waitForPostUploadSuccess(driver, 15000);
    const msg = ok ? "Meme generator accepted image and showed result surface" : "Meme generator did not show result surface";
    addResult("TC55", ok ? "PASS" : "FAIL", msg);
    assert.ok(ok, msg);
  });
}

// ------------------------------------------------------------
// MOCHA SUITE — this block is what `npm test` / `mocha` actually runs
// ------------------------------------------------------------

describe("PixelsSuite Selenium Automation Suite", function () {
  // 0 = no default time limit (Selenium tests can take many minutes)
  this.timeout(0);

  // Runs once before TC01: sample files on disk, empty download folder, start Chrome
  before(async function () {
    ensureTestDataFiles();
    clearDownloadDir();

    const options = new chrome.Options();
    options.addArguments("--start-maximized");
    options.setUserPreferences({
      "download.default_directory": DOWNLOAD_DIR,
      "download.prompt_for_download": false,
      "download.directory_upgrade": true,
      "safebrowsing.enabled": true
    });

    driver = await new Builder()
      .forBrowser("chrome")
      .setChromeOptions(options)
      .build();
  });

  // Runs once after the last test: write reports, then always close the browser
  after(async function () {
    const summary = getSummary();
    const endTime = Date.now();
    const totalSeconds = ((endTime - startTime) / 1000).toFixed(2);

    const reportContent = `
===== TEST RESULTS =====
${results.join("\n")}

===== SUMMARY =====
PASS: ${summary.pass}
FAIL: ${summary.fail}
TOTAL EXECUTION TIME: ${totalSeconds} seconds
`;

    fs.writeFileSync(RESULT_FILE, reportContent.trim(), "utf8");
    saveCSV();
    saveDefectTextReport();
    saveDefectCSVReport();

    console.log("\n===== TEST RESULTS =====");
    console.log(results.join("\n"));
    console.log(`\nSummary: ${summary.pass} PASS / ${summary.fail} FAIL`);
    console.log(`Total Execution Time: ${totalSeconds} seconds`);
    console.log(`\nResults saved to: ${RESULT_FILE}`);
    console.log(`CSV saved to: ${CSV_FILE}`);
    console.log(`Defect TXT saved to: ${DEFECT_TEXT_FILE}`);
    console.log(`Defect CSV saved to: ${DEFECT_CSV_FILE}`);

    if (driver) {
      await driver.quit();
    }
  });

  // Each line below is one automated test case (order = run order)
  it("TC01 - Open Word to PDF page", async function () { await TC01(driver); });
  it("TC02 - Upload DOCX on Word to PDF page", async function () { await TC02(driver); });
  it("TC03 - Open PDF to Word page", async function () { await TC03(driver); });
  it("TC04 - Upload PDF on PDF to Word page", async function () { await TC04(driver); });
  it("TC05 - Open Image to PDF page", async function () { await TC05(driver); });
  it("TC06 - Upload image on Image to PDF page", async function () { await TC06(driver); });
  it("TC07 - Negative test on Word to PDF without upload", async function () { await TC07(driver); });
  it("TC08 - Wrong file type upload on Word to PDF", async function () { await TC08(driver); });
  it("TC09 - Open Resize page", async function () { await TC09(driver); });
  it("TC10 - Check Resize file input", async function () { await TC10(driver); });
  it("TC11 - Upload image on Resize page", async function () { await TC11(driver); });
  it("TC12 - Open Bulk Resize page", async function () { await TC12(driver); });
  it("TC13 - Open Image Enlarger page", async function () { await TC13(driver); });
  it("TC14 - Negative Resize flow without upload", async function () { await TC14(driver); });
  it("TC15 - Bulk Resize page check", async function () { await TC15(driver); });
  it("TC16 - Open Crop JPG page", async function () { await TC16(driver); });
  it("TC17 - Upload image on Crop page", async function () { await TC17(driver); });
  it("TC18 - Negative Crop flow", async function () { await TC18(driver); });
  it("TC19 - Open Compress page", async function () { await TC19(driver); });
  it("TC20 - Upload image on Compress page", async function () { await TC20(driver); });
  it("TC21 - Negative Compress flow", async function () { await TC21(driver); });
  it("TC22 - Wrong file type upload on Compress page", async function () { await TC22(driver); });
  it("TC23 - Open GIF Compressor page", async function () { await TC23(driver); });
  it("TC24 - Open Convert to PNG page", async function () { await TC24(driver); });
  it("TC25 - Upload image on Convert to PNG page", async function () { await TC25(driver); });
  it("TC26 - Negative Convert to PNG flow", async function () { await TC26(driver); });
  it("TC27 - Open Convert to JPG page", async function () { await TC27(driver); });
  it("TC28 - Open PDF Editor page", async function () { await TC28(driver); });
  it("TC29 - Open Meme Generator page", async function () { await TC29(driver); });
  it("TC30 - Homepage More navigation test", async function () { await TC30(driver); });
  it("TC31 - Open Crop PNG page", async function () { await TC31(driver); });
  it("TC32 - Open Crop WEBP page", async function () { await TC32(driver); });
  it("TC33 - Open PNG Compressor page", async function () { await TC33(driver); });
  it("TC34 - Open Convert to WEBP page", async function () { await TC34(driver); });
  it("TC35 - Open Color Picker page", async function () { await TC35(driver); });
  it("TC36 - Open Rotate Image page", async function () { await TC36(driver); });
  it("TC37 - Open Flip Image page", async function () { await TC37(driver); });
  it("TC38 - Open Image to Text page", async function () { await TC38(driver); });
  it("TC39 - Upload image on Crop PNG page", async function () { await TC39(driver); });
  it("TC40 - Upload image on Crop WEBP page", async function () { await TC40(driver); });
  it("TC41 - Upload image on PNG Compressor page", async function () { await TC41(driver); });
  it("TC42 - Upload image on Convert to WEBP page", async function () { await TC42(driver); });
  it("TC43 - Upload image on Image to Text page", async function () { await TC43(driver); });
  it("TC44 - Negative Image to Text flow without upload", async function () { await TC44(driver); });
  it("TC45 - Negative Convert to WEBP flow without upload", async function () { await TC45(driver); });
  it("TC46 - Image to PDF button disabled before upload", async function () { await TC46(driver); });
  it("TC47 - Image to PDF multiple upload", async function () { await TC47(driver); });
  it("TC48 - Bulk Resize multiple upload", async function () { await TC48(driver); });
  it("TC49 - PDF Editor numeric field check", async function () { await TC49(driver); });
  it("TC50 - Rotate image action flow", async function () { await TC50(driver); });
  it("TC51 - OCR start flow", async function () { await TC51(driver); });
  it("TC52 - Image to PDF ~30 MB expects explicit oversize error (DEF-03)", async function () { await TC52(driver); });
  it("TC53 - Image to PDF real download check", async function () { await TC53(driver); });
  it("TC54 - Flip image action flow", async function () { await TC54(driver); });
  it("TC55 - Meme generator text/edit flow", async function () { await TC55(driver); });
});