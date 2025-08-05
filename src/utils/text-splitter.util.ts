export interface ChunkOptions {
  chunkSize: number;
  chunkOverlap: number;
  separators: string[];
}

export interface TextChunk {
  content: string;
  index: number;
  metadata: {
    start: number;
    end: number;
    length: number;
  };
}

export class TextSplitterUtil {
  private static readonly DEFAULT_CHUNK_SIZE = 800;
  private static readonly DEFAULT_CHUNK_OVERLAP = 100;
  private static readonly DEFAULT_SEPARATORS = [
    '\n\n',
    '\n',
    '. ',
    '! ',
    '? ',
    ' ',
  ];

  /**
   * Split text into chunks with overlap
   */
  static splitText(
    text: string,
    options: Partial<ChunkOptions> = {},
  ): string[] {
    const {
      chunkSize = this.DEFAULT_CHUNK_SIZE,
      chunkOverlap = this.DEFAULT_CHUNK_OVERLAP,
      separators = this.DEFAULT_SEPARATORS,
    } = options;

    if (text.length <= chunkSize) {
      return [text];
    }

    const chunks = this.splitTextRecursive(
      text,
      chunkSize,
      chunkOverlap,
      separators,
    );
    return chunks.filter((chunk) => chunk.trim().length > 0);
  }

  /**
   * Split text with detailed metadata
   */
  static splitTextWithMetadata(
    text: string,
    options: Partial<ChunkOptions> = {},
  ): TextChunk[] {
    const chunks = this.splitText(text, options);
    const result: TextChunk[] = [];
    let currentPosition = 0;

    chunks.forEach((chunk, index) => {
      const startPos = text.indexOf(chunk, currentPosition);
      const endPos = startPos + chunk.length;

      result.push({
        content: chunk,
        index,
        metadata: {
          start: startPos,
          end: endPos,
          length: chunk.length,
        },
      });

      currentPosition = endPos;
    });

    return result;
  }

  /**
   * Recursive text splitting with separators
   */
  private static splitTextRecursive(
    text: string,
    chunkSize: number,
    chunkOverlap: number,
    separators: string[],
  ): string[] {
    const chunks: string[] = [];
    let currentText = text;

    while (currentText.length > 0) {
      if (currentText.length <= chunkSize) {
        chunks.push(currentText);
        break;
      }

      // Find the best split point
      let splitIndex = -1;
      let bestSeparator = '';

      for (const separator of separators) {
        const lastIndex = currentText.lastIndexOf(separator, chunkSize);
        if (lastIndex > splitIndex) {
          splitIndex = lastIndex;
          bestSeparator = separator;
        }
      }

      if (splitIndex === -1) {
        // No good separator found, split at chunk size
        splitIndex = chunkSize;
        bestSeparator = '';
      }

      // Extract the chunk
      const chunk = currentText.substring(0, splitIndex + bestSeparator.length);
      chunks.push(chunk);

      // Calculate overlap
      const overlapStart = Math.max(
        0,
        splitIndex + bestSeparator.length - chunkOverlap,
      );
      currentText = currentText.substring(overlapStart);
    }

    return chunks;
  }

  /**
   * Split text by sentences
   */
  static splitBySentences(text: string, maxSentences: number = 10): string[] {
    const sentenceRegex = /[.!?]+\s+/g;
    const sentences = text
      .split(sentenceRegex)
      .filter((s) => s.trim().length > 0);

    const chunks: string[] = [];
    for (let i = 0; i < sentences.length; i += maxSentences) {
      const chunk = sentences.slice(i, i + maxSentences).join('. ');
      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * Split text by paragraphs
   */
  static splitByParagraphs(text: string, maxParagraphs: number = 3): string[] {
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

    const chunks: string[] = [];
    for (let i = 0; i < paragraphs.length; i += maxParagraphs) {
      const chunk = paragraphs.slice(i, i + maxParagraphs).join('\n\n');
      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * Split text by word count
   */
  static splitByWordCount(text: string, maxWords: number = 200): string[] {
    const words = text.split(/\s+/);
    const chunks: string[] = [];

    for (let i = 0; i < words.length; i += maxWords) {
      const chunk = words.slice(i, i + maxWords).join(' ');
      chunks.push(chunk);
    }

    return chunks;
  }

  /**
   * Create overlapping chunks
   */
  static createOverlappingChunks(
    chunks: string[],
    overlapSize: number = 50,
  ): string[] {
    if (chunks.length <= 1) return chunks;

    const overlappingChunks: string[] = [];

    for (let i = 0; i < chunks.length; i++) {
      let chunk = chunks[i];

      // Add overlap from previous chunk
      if (i > 0) {
        const prevChunk = chunks[i - 1];
        const prevWords = prevChunk.split(' ');
        const overlapWords = prevWords.slice(-overlapSize);
        chunk = overlapWords.join(' ') + ' ' + chunk;
      }

      // Add overlap from next chunk
      if (i < chunks.length - 1) {
        const nextChunk = chunks[i + 1];
        const nextWords = nextChunk.split(' ');
        const overlapWords = nextWords.slice(0, overlapSize);
        chunk = chunk + ' ' + overlapWords.join(' ');
      }

      overlappingChunks.push(chunk);
    }

    return overlappingChunks;
  }

  /**
   * Get optimal chunk size based on text length
   */
  static getOptimalChunkSize(textLength: number): number {
    if (textLength < 1000) return 300;
    if (textLength < 5000) return 500;
    if (textLength < 10000) return 800;
    return 1000;
  }

  /**
   * Clean text before splitting
   */
  static cleanText(text: string): string {
    return text
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/\n{3,}/g, '\n\n') // Normalize line breaks
      .trim();
  }

  /**
   * Get chunk statistics
   */
  static getChunkStats(chunks: string[]): {
    totalChunks: number;
    averageLength: number;
    minLength: number;
    maxLength: number;
    totalWords: number;
  } {
    if (chunks.length === 0) {
      return {
        totalChunks: 0,
        averageLength: 0,
        minLength: 0,
        maxLength: 0,
        totalWords: 0,
      };
    }

    const lengths = chunks.map((chunk) => chunk.length);
    const totalWords = chunks.reduce((sum, chunk) => {
      return sum + chunk.split(/\s+/).length;
    }, 0);

    return {
      totalChunks: chunks.length,
      averageLength: Math.round(
        lengths.reduce((a, b) => a + b, 0) / lengths.length,
      ),
      minLength: Math.min(...lengths),
      maxLength: Math.max(...lengths),
      totalWords,
    };
  }
}
