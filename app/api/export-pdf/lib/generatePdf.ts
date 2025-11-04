// app/api/export-pdf/lib/generatePdf.ts

import puppeteer from "puppeteer";
import puppeteerCore from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import { PDF_STYLES } from "./pdfStyles";

/**
 * Generate a PDF from HTML content using Puppeteer
 *
 * Environment-aware: Uses serverless Chromium on Vercel, local Puppeteer in dev
 */
export async function generatePdf(htmlContent: string): Promise<Uint8Array> {
  console.log("[PDF Generator] Launching browser...");
  const isServerless = !!process.env.VERCEL;
  let browser;

  if (isServerless) {
    console.log("[PDF Generator] Using serverless Chromium");
    chromium.setGraphicsMode = false;
    
    browser = await puppeteerCore.launch({
      args: chromium.args,
      defaultViewport: chromium.defaultViewport,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    });
  } else {
    console.log("[PDF Generator] Using local Puppeteer");
    browser = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });
  }

  try {
    const page = await browser.newPage();
    console.log("[PDF Generator] Setting page content...");
    const fullHtml = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Research Report</title>
          <style>${PDF_STYLES}</style>
        </head>
        <body>
          ${htmlContent}
        </body>
      </html>
    `;

    await page.setContent(fullHtml, {
      waitUntil: ["load", "networkidle0"],
    });

    console.log("[PDF Generator] Generating PDF...");
    const pdfBuffer = await page.pdf({
      format: "Letter",
      printBackground: true,
      margin: {
        top: "0.75in",
        right: "0.75in",
        bottom: "0.75in",
        left: "0.75in",
      },
      preferCSSPageSize: true,
      displayHeaderFooter: false,
    });

    console.log(`[PDF Generator] PDF generated successfully (${pdfBuffer.length} bytes)`);
    return pdfBuffer;
  } finally {
    await browser.close();
    console.log("[PDF Generator] Browser closed");
  }
}


