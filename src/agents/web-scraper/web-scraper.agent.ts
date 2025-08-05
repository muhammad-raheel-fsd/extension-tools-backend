import { Injectable, Logger } from '@nestjs/common';
import { Runnable } from '@langchain/core/runnables';
import { BaseAgent, AgentResponse } from '../base/base-agent.abstract';
import { AgentName, BaseAgentConfig } from '../../services/langgraph.service';
import { OllamaService } from '../../services/ollama.service';
import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
import axios from 'axios';

@Injectable()
export class WebScraperAgent extends BaseAgent {
  name = AgentName.WEB_SCRAPER;
  logger: Logger = new Logger('WebScraperAgent');

  constructor(private readonly ollamaService: OllamaService) {
    super();
  }

  async compile(_config: BaseAgentConfig): Promise<Runnable> {
    // Return a simple runnable that uses the execute method
    return {
      invoke: async (input: any) => {
        const message =
          input.message || input.messages?.[input.messages.length - 1]?.content;
        const response = await this.execute(message);
        return {
          content: response.content,
          agent: this.name,
        };
      },
    } as Runnable;
  }

  async execute(
    message: string,
    _config?: any,
    _context?: Record<string, any>,
  ): Promise<AgentResponse> {
    this.log(`Processing web scraping query: ${message}`);

    try {
      // Extract URLs from the message
      const urls = this.extractUrls(message);

      if (urls.length === 0) {
        return {
          content:
            'I did not find any URLs in your message. Please provide a URL to scrape and analyze.',
          agent: this.name,
          metadata: { urlsFound: 0 },
        };
      }

      this.log(`Found ${urls.length} URLs to scrape`);

      // Scrape content from the first URL (can be extended to handle multiple)
      const url = urls[0];
      const scrapedContent = await this.scrapeWebsite(url);

      if (!scrapedContent) {
        return {
          content: `I was unable to scrape content from ${url}. The website might be blocking automated access or have other restrictions.`,
          agent: this.name,
          metadata: { urlsProcessed: 1, successful: false },
        };
      }

      // Generate response using the scraped content
      const prompt = `Based on the following web content, answer the user's question or provide relevant information: "${message}"

Web Content from ${url}:
${scrapedContent.substring(0, 3000)}...

Please provide a comprehensive answer based on the web content.`;

      const response = await this.ollamaService.fastWebScrapingChat([
        { role: 'system', content: prompt },
        { role: 'user', content: message },
      ]);

      this.log(`Generated response from web content analysis`);

      return {
        content: response.message.content,
        agent: this.name,
        metadata: {
          urlsProcessed: 1,
          contentLength: scrapedContent.length,
          tokensUsed: response.eval_count || 0,
          processingTime: response.total_duration || 0,
        },
        references: [
          {
            title: url,
            source: url,
            page: 0,
            content: scrapedContent.substring(0, 200) + '...',
          },
        ],
      };
    } catch (error) {
      this.log(`Error in web scraping: ${error.message}`, 'error');
      throw error;
    }
  }

  async executeStream(
    message: string,
    onChunk: (chunk: string) => void,
    _config?: any,
    _context?: Record<string, any>,
  ): Promise<void> {
    this.log(`Processing streaming web scraping query: ${message}`);

    try {
      onChunk('🌐 Analyzing web content...\n\n');

      // Extract URLs from the message
      const urls = this.extractUrls(message);

      if (urls.length === 0) {
        onChunk(
          '❌ No URLs found in your message. Please provide a URL to scrape and analyze.',
        );
        return;
      }

      const url = urls[0];
      onChunk(`🔍 Scraping content from: ${url}\n\n`);

      // Scrape content
      const scrapedContent = await this.scrapeWebsite(url);

      if (!scrapedContent) {
        onChunk(
          `❌ Unable to scrape content from ${url}. The website might be blocking access.`,
        );
        return;
      }

      onChunk(
        `✅ Successfully scraped ${scrapedContent.length} characters\n\n🤖 Analyzing content...\n\n`,
      );

      // Generate response using the scraped content with streaming
      const prompt = `Based on the following web content, answer the user's question or provide relevant information: "${message}"

Web Content from ${url}:
${scrapedContent.substring(0, 3000)}...

Please provide a comprehensive answer based on the web content.`;

      await this.ollamaService.streamWebScrapingChat(
        [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
        onChunk,
      );

      this.log(`Streaming web scraping completed`);
    } catch (error) {
      this.log(`Error in streaming web scraping: ${error.message}`, 'error');
      onChunk(`\n\nError: ${error.message}`);
      throw error;
    }
  }

  private extractUrls(text: string): string[] {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  }

  private async scrapeWebsite(url: string): Promise<string | null> {
    try {
      this.log(`Scraping website: ${url}`);

      // First try with axios for simple scraping
      try {
        const response = await axios.get(url, {
          timeout: 10000,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        });

        if (response.data) {
          const $ = cheerio.load(response.data);

          // Remove script and style elements
          $('script, style').remove();

          // Extract text content
          const textContent = $('body').text().replace(/\s+/g, ' ').trim();

          if (textContent.length > 100) {
            this.log(
              `Successfully scraped ${textContent.length} characters with axios`,
            );
            return textContent;
          }
        }
      } catch (axiosError) {
        this.log(
          `Axios scraping failed, trying Puppeteer: ${axiosError.message}`,
        );
      }

      // Fallback to Puppeteer for dynamic content
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      );

      await page.goto(url, {
        waitUntil: 'networkidle0',
        timeout: 15000,
      });

      // Extract text content
      const textContent = await page.evaluate(() => {
        // Remove script and style elements
        const scripts = document.querySelectorAll('script, style');
        scripts.forEach((el) => el.remove());

        return document.body.innerText.replace(/\s+/g, ' ').trim();
      });

      await browser.close();

      this.log(
        `Successfully scraped ${textContent.length} characters with Puppeteer`,
      );
      return textContent;
    } catch (error) {
      this.log(`Failed to scrape ${url}: ${error.message}`, 'error');
      return null;
    }
  }
}
