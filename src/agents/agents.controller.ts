import {
  BadRequestException,
  Body,
  Controller,
  Header,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AgentsService } from './agents.service';
import type { AIResponse } from '../llm/interfaces';
import { CustomerAuthGuard, type CustomerRequest } from './customer-auth.guard';
// Expose the chat API under /agents.
@Controller('agents')
export class AgentsController {
  constructor(private readonly agentsService: AgentsService) {}

  // Require a verified account before applying the per-account limit.
  @Post('chat')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CustomerAuthGuard, ThrottlerGuard)
  async chat(
    @Body() body: { message: string },
    @Req() request: CustomerRequest,
  ): Promise<Pick<AIResponse, 'model' | 'content'>> {
    if (typeof body?.message !== 'string' || !body.message.trim()) {
      throw new BadRequestException('Message must be a non-empty string');
    }
    if (body.message.length > 2000) {
      throw new BadRequestException('Message must be at most 2000 characters');
    }

    // Pass the validated message and the account from the auth guard to the agent.
    const { model, content } = await this.agentsService.run(
      body.message.trim(),
      request.customerAccountId,
    );
    // Clean up model-generated bullets, emphasis, and line breaks for the JSON reply.
    const plainText = content
      .replace(/\\r\\n|\\[rn]/g, '\n')
      .replace(/^[\t ]*[-+*•][\t ]+/gm, '')
      .replace(/(\*{1,3})(?=\S)([^*\r\n]+?)(?<=\S)\1/g, '$2')
      .replace(/\s+/gu, ' ')
      .trim();
    if (!/\p{Script=Arabic}/u.test(plainText)) {
      return { model, content: plainText };
    }

    // Use quotation marks that can appear directly in a JSON string.
    const localizedText = plainText.replace(/\\*"([^"]*?)\\*"/g, '«$1»');
    // Keep right-to-left direction even when the reply starts with an emoji.
    const rightToLeftMark = '\u200F';
    const formattedContent = localizedText.startsWith(rightToLeftMark)
      ? localizedText
      : `${rightToLeftMark}${localizedText}`;
    return { model, content: formattedContent };
  }
}
