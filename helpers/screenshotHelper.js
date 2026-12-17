const fs = require('fs');
const path = require('path');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

async function captureScreenshot(driver, screenshotDir, name) {
  ensureDir(screenshotDir);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(screenshotDir, `${name}_${timestamp}.png`);
  const image = await driver.takeScreenshot();
  fs.writeFileSync(filePath, image, 'base64');
  console.log(`Screenshot saved: ${filePath}`);
  return filePath;
}

module.exports = {
  ensureDir,
  captureScreenshot,
};
