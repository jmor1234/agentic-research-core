// components/ai-elements/message-pdf-button.tsx

"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { extractMessageText } from "@/lib/message-utils";
import type { UIMessage } from "ai";
import { cn } from "@/lib/utils";

interface MessagePdfButtonProps {
  message: UIMessage;
  className?: string;
}

export function MessagePdfButton({ message, className }: MessagePdfButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleExport = async () => {
    setIsGenerating(true);
    try {
      // Extract markdown from message (excludes reasoning)
      const markdown = extractMessageText(message);

      if (!markdown.trim()) {
        throw new Error("No content to export");
      }

      console.log(`[PDF Export] Requesting PDF for message: ${message.id}`);

      const response = await fetch("/api/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markdown }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ 
          error: response.statusText 
        }));
        throw new Error(
          errorData.error || `PDF generation failed: ${response.statusText}`
        );
      }

      // Convert response to blob and trigger download
      const blob = await response.blob();

      // Extract filename from Content-Disposition header
      const contentDisposition = response.headers.get("Content-Disposition");
      const filenameMatch = contentDisposition?.match(/filename="(.+)"/);
      const filename = filenameMatch?.[1] || "research-report.pdf";

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      console.log(`[PDF Export] Download triggered: ${filename}`);
    } catch (err) {
      console.error("[PDF Export] Error:", err);
      alert(
        `Failed to export PDF: ${err instanceof Error ? err.message : "Unknown error"}`
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Button
      onClick={handleExport}
      disabled={isGenerating}
      size="sm"
      variant="ghost"
      className={cn("h-8 gap-1.5 cursor-pointer transition-colors", className)}
      aria-label="Export to PDF"
    >
      {isGenerating ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span className="text-xs">Generating...</span>
        </>
      ) : (
        <>
          <FileDown className="h-3.5 w-3.5" />
          <span className="text-xs">PDF</span>
        </>
      )}
    </Button>
  );
}

