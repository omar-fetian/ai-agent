import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class LlmService {
  private client: OpenAI;
  private model: string;

  constructor(private readonly configService: ConfigService) {
    this.client = new OpenAI({
      apiKey: this.configService.getOrThrow('OPEN_ROUTER_API_KEY'),
      baseURL: 'https://openrouter.ai/api/v1',
    });
    this.model = this.configService.get('OPEN_ROUTER_MODEL') || 'openai/gpt-4o';
  }

  async generateResponse(message: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content: message }],
      store: false,
      max_tokens: 1000,
    });

    return response.choices[0]?.message?.content ?? '';
  }
}
