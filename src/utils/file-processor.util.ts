import * as fs from 'fs';
import * as path from 'path';
import * as pdfParse from 'pdf-parse';
import * as mammoth from 'mammoth';

export interface ProcessedFile {
  content: string;
  metadata: {
    wordCount: number;
    pageCount?: number;
    fileSize: number;
    fileType: string;
  };
}

export class FileProcessorUtil {
  /**
   * Extract text content from various file types
   */
  static async extractText(filePath: string): Promise<string> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const ext = path.extname(filePath).toLowerCase();
    const stats = fs.statSync(filePath);

    switch (ext) {
      case '.pdf':
        return await this.extractFromPdf(filePath);
      case '.docx':
        return await this.extractFromDocx(filePath);
      case '.txt':
        return await this.extractFromTxt(filePath);
      case '.md':
        return await this.extractFromMarkdown(filePath);
      default:
        throw new Error(`Unsupported file type: ${ext}`);
    }
  }

  /**
   * Process file and return content with metadata
   */
  static async processFile(filePath: string): Promise<ProcessedFile> {
    const content = await this.extractText(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const stats = fs.statSync(filePath);

    const metadata: any = {
      wordCount: this.countWords(content),
      fileSize: stats.size,
      fileType: ext,
    };

    // Add page count for PDF files
    if (ext === '.pdf') {
      try {
        const buffer = fs.readFileSync(filePath);
        const pdfData = await pdfParse(buffer);
        metadata.pageCount = pdfData.numpages;
      } catch (error) {
        // If we can't get page count, that's okay
      }
    }

    return {
      content,
      metadata,
    };
  }

  /**
   * Extract text from PDF files
   */
  private static async extractFromPdf(filePath: string): Promise<string> {
    try {
      const buffer = fs.readFileSync(filePath);
      const pdfData = await pdfParse(buffer);
      return pdfData.text;
    } catch (error) {
      throw new Error(`Failed to extract text from PDF: ${error.message}`);
    }
  }

  /**
   * Extract text from DOCX files
   */
  private static async extractFromDocx(filePath: string): Promise<string> {
    try {
      const buffer = fs.readFileSync(filePath);
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    } catch (error) {
      throw new Error(`Failed to extract text from DOCX: ${error.message}`);
    }
  }

  /**
   * Extract text from TXT files
   */
  private static async extractFromTxt(filePath: string): Promise<string> {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      throw new Error(`Failed to read TXT file: ${error.message}`);
    }
  }

  /**
   * Extract text from Markdown files
   */
  private static async extractFromMarkdown(filePath: string): Promise<string> {
    try {
      const content = fs.readFileSync(filePath, 'utf8');
      // Basic markdown cleanup - remove headers, links, etc.
      return content
        .replace(/^#{1,6}\s+/gm, '') // Remove headers
        .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold
        .replace(/\*(.*?)\*/g, '$1') // Remove italic
        .replace(/`(.*?)`/g, '$1') // Remove inline code
        .replace(/```[\s\S]*?```/g, '') // Remove code blocks
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links but keep text
        .replace(/^\s*[-*+]\s+/gm, '') // Remove list markers
        .replace(/^\s*\d+\.\s+/gm, '') // Remove numbered list markers
        .replace(/\n{3,}/g, '\n\n'); // Normalize line breaks
    } catch (error) {
      throw new Error(`Failed to read Markdown file: ${error.message}`);
    }
  }

  /**
   * Count words in text
   */
  private static countWords(text: string): number {
    return text.split(/\s+/).filter((word) => word.length > 0).length;
  }

  /**
   * Get supported file extensions
   */
  static getSupportedExtensions(): string[] {
    return ['.pdf', '.docx', '.txt', '.md'];
  }

  /**
   * Check if file type is supported
   */
  static isSupported(filePath: string): boolean {
    const ext = path.extname(filePath).toLowerCase();
    return this.getSupportedExtensions().includes(ext);
  }

  /**
   * Get file size in human readable format
   */
  static formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
