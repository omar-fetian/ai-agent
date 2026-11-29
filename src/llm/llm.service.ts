import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { getTicketDetails } from '../tools/getTicketDetails';
import type { ResponseInputItem } from 'openai/resources/responses/responses';
import type { AIResponse } from './interfaces';

// Connect the agent to Groq through the OpenAI-compatible SDK.
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly client: OpenAI;
  private readonly model: string;

  // Read the Groq settings and set the request timeout and retry behavior.
  constructor(configService: ConfigService) {
    const apiKey = configService.getOrThrow<string>('GROQ_API_KEY').trim();
    const baseURL = configService.getOrThrow<string>('GROQ_BASE_URL').trim();
    this.model = configService.getOrThrow<string>('GROQ_MODEL').trim();
    if (!apiKey || !baseURL || !this.model) {
      throw new Error('Groq API key, base URL, and model must be non-empty');
    }
    const endpoint = new URL(baseURL);
    if (
      configService.get('NODE_ENV') === 'production' &&
      endpoint.protocol !== 'https:'
    ) {
      throw new Error('GROQ_BASE_URL must use HTTPS in production');
    }
    this.client = new OpenAI({
      apiKey,
      baseURL,
      timeout: 12_000,
      maxRetries: 0,
    });
  }

  // Send a plain chat completion when no ticket tools are needed.
  async generateResponse(
    message: string,
    instruction: string,
  ): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: message },
      ],
    });

    return response.choices[0]?.message?.content ?? '';
  }

  // Send the conversation and ticket tool definition to the Groq Responses API.
  async generateResponseWithTools(
    input: ResponseInputItem[],
    instruction: string,
    toolChoices: 'auto' | 'none' = 'auto',
  ): Promise<AIResponse> {
    const response = await this.client.responses
      .create({
        model: this.model,
        instructions: instruction,
        input,
        tools: [getTicketDetails],
        tool_choice: toolChoices,
        parallel_tool_calls: false,
        max_output_tokens: 1024,
        store: false,
      })
      .catch((error: unknown) => {
        const status =
          error instanceof OpenAI.APIError ? error.status : undefined;
        // Log the provider status and return API errors without exposing provider details.
        this.logger.warn({ event: 'model_request_failed', status });
        if (
          error instanceof OpenAI.APIConnectionTimeoutError ||
          status === 408
        ) {
          throw new GatewayTimeoutException(
            'The assistant took too long to respond',
          );
        }
        if (
          error instanceof OpenAI.APIConnectionError ||
          status === 429 ||
          (status && status >= 500)
        ) {
          throw new ServiceUnavailableException(
            'The assistant is temporarily unavailable',
          );
        }
        throw new BadGatewayException(
          'The assistant could not generate a reply',
        );
      });

    if (
      (response.status && response.status !== 'completed') ||
      !Array.isArray(response.output)
    ) {
      throw new BadGatewayException(
        'The assistant returned an incomplete reply',
      );
    }
    // Separate tool requests from reply text so AgentsService can handle either result.
    const toolCalls = response.output.filter(
      (item) => item.type === 'function_call',
    );
    const content = response.output_text?.trim() ?? '';
    if (
      (!toolCalls.length && !content) ||
      (toolChoices === 'none' && toolCalls.length)
    ) {
      throw new BadGatewayException('The assistant returned an invalid reply');
    }

    return {
      model: response.model,
      input,
      output: response.output,
      content,
      toolCalls,
    };
  }
}
