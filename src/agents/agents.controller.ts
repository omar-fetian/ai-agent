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
import type { ResponseInputItem } from 'openai/resources/responses/responses';
import { ConversationsService } from '../conversations/conversations.service';
import type { AIResponse } from '../llm/interfaces';
import { AgentsService } from './agents.service';
import { CustomerAuthGuard, type CustomerRequest } from './customer-auth.guard';

interface ChatRequestBody {
  message: string;
  conversationId?: string;
}

// Expose the chat API under /agents.
@Controller('agents')
export class AgentsController {
  constructor(
    private readonly agentsService: AgentsService,
    private readonly conversationsService: ConversationsService,
  ) {}

  // Require a verified customer before applying the per-customer limit.
  @Post('chat')
  @Header('Cache-Control', 'no-store')
  @UseGuards(CustomerAuthGuard, ThrottlerGuard)
  async chat(
    @Body() body: ChatRequestBody,
    @Req() request: CustomerRequest,
  ): Promise<
    Pick<AIResponse, 'model' | 'content'> & { conversationId: string }
  > {
    if (typeof body?.message !== 'string' || !body.message.trim()) {
      throw new BadRequestException('Message must be a non-empty string');
    }
    if (body.message.length > 2000) {
      throw new BadRequestException('Message must be at most 2000 characters');
    }
    if (
      body.conversationId !== undefined &&
      (typeof body.conversationId !== 'string' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
          body.conversationId,
        ))
    ) {
      throw new BadRequestException('conversationId must be a UUID');
    }

    const conversation = body.conversationId
      ? await this.conversationsService.findOwned(
          body.conversationId,
          request.customerId,
        )
      : await this.conversationsService.createForCustomer(request.customerId);
    const previousMessages = await this.conversationsService.getRecentMessages(
      conversation.id,
    );
    const history: ResponseInputItem[] = previousMessages.map((message) => ({
      role: message.role,
      content: message.content,
    }));

    const userMessage = body.message.trim();
    const { model, content } = await this.agentsService.run(
      userMessage,
      request.customerId,
      history,
    );
    const formattedContent = this.formatReply(content);

    await this.conversationsService.saveCompletedTurn(
      conversation.id,
      request.customerId,
      userMessage,
      formattedContent,
    );

    return {
      conversationId: conversation.id,
      model,
      content: formattedContent,
    };
  }

  private formatReply(content: string): string {
    // Clean up model-generated bullets, emphasis, and line breaks for the JSON reply.
    const plainText = content
      .replace(/\\r\\n|\\[rn]/g, '\n')
      .replace(/^[\t ]*[-+*•][\t ]+/gm, '')
      .replace(/(\*{1,3})(?=\S)([^*\r\n]+?)(?<=\S)\1/g, '$2')
      .replace(/\s+/gu, ' ')
      .trim();
    if (!/\p{Script=Arabic}/u.test(plainText)) {
      return plainText;
    }

    // Use quotation marks that can appear directly in a JSON string.
    const localizedText = plainText.replace(/\\*"([^"]*?)\\*"/g, '«$1»');
    // Keep right-to-left direction even when the reply starts with an emoji.
    const rightToLeftMark = '\u200F';
    return localizedText.startsWith(rightToLeftMark)
      ? localizedText
      : `${rightToLeftMark}${localizedText}`;
  }
}
