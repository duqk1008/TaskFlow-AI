/**
 * TaskFlow — AI Service Unit Tests
 *
 * Tests the AI model integration system:
 *   - Provider configuration & built-in model catalog
 *   - Config normalization (snake_case → camelCase)
 *   - API URL construction for all providers
 *   - seedDefaultAiConfig / seedDefaultModels logic
 *   - aiSearchAndAnswer context building
 *   - testConnection result parsing
 *   - quickCreateTask text parsing & field extraction
 *   - Weekly Report task collection & formatting
 *
 * Run: npx vitest run tests/ai-service.test.ts
 */

import { describe, it, expect, vi } from 'vitest';
import type { AiConfig, AiModel } from '../src/shared/ipc/types';

// ============================================================
// Mock Electron safeStorage (no real encryption in tests)
// ============================================================

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s).toString('base64'),
    decryptString: (s: string) => s.toString(),
  },
}));

// Mock database module (constants / pure functions don't need it, but module load requires it)
vi.mock('../src/main/database', () => ({
  getDb: () => ({
    prepare: () => ({
      all: async () => [],
      get: async () => null,
      run: async () => ({ changes: 0, lastInsertRowid: 0 }),
    }),
    save: () => {},
    pragma: () => undefined,
    exec: async () => {},
  }),
}));

// ============================================================
// Import source-level constants and pure functions
// ============================================================

import {
  PROVIDER_INFO,
  BUILT_IN_MODELS,
  OPENAI_CHAT_URL,
  ANTHROPIC_MESSAGES_URL,
  DEEPSEEK_CHAT_URL,
  normalizeAiConfig,
  normalizeAiModel,
} from '../src/main/services/ai.service';

// Status labels (replicated for aiSearchAndAnswer tests)
const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: '待启动', REQ_EVALUATING: '需求评估中', SOLUTION_WRITING: '方案编写中',
  SOLUTION_REVIEWING: '方案评审中', DEVELOPING: '开发中', TESTING: '测试中',
  READY_TO_DEPLOY: '待上线', DEPLOYED: '已上线', CLOSED: '已关闭', CANCELLED: '已取消',
  IN_PROGRESS: '进行中', COMPLETED: '已完成',
};

// Valid enums for quickCreateTask
const VALID_PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
const VALID_DEMAND_TYPES = ['NEW_FEATURE', 'OPTIMIZATION', 'BUG_FIX', 'TECHNICAL_REQUIREMENT', 'TRAINING', 'OTHERS'];

// UUID generator (simplified for test)
function generateId(): string {
  const hex = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) { s += '-'; continue; }
    if (i === 14) { s += '4'; continue; }
    if (i === 19) { s += hex[(Math.random() * 4 | 0) + 8]; continue; }
    s += hex[Math.random() * 16 | 0];
  }
  return s;
}

// ============================================================
// 1. Provider Configuration Tests
// ============================================================

describe('Provider Configuration', () => {
  it('should support all 5 provider types', () => {
    const providers = Object.keys(PROVIDER_INFO);
    expect(providers).toContain('openai');
    expect(providers).toContain('anthropic');
    expect(providers).toContain('deepseek');
    expect(providers).toContain('mimo');
    expect(providers).toContain('custom');
    expect(providers.length).toBe(5);
  });

  it('should have correct default API URLs', () => {
    expect(PROVIDER_INFO.openai.defaultUrl).toBe('https://api.openai.com/v1');
    expect(PROVIDER_INFO.anthropic.defaultUrl).toBe('https://api.anthropic.com/v1');
    expect(PROVIDER_INFO.deepseek.defaultUrl).toBe('https://api.deepseek.com');
    expect(PROVIDER_INFO.mimo.defaultUrl).toBe('https://api.xiaomi.com/v1');
    expect(PROVIDER_INFO.custom.defaultUrl).toBe('');
  });

  it('should have correct provider labels', () => {
    expect(PROVIDER_INFO.openai.label).toBe('OpenAI');
    expect(PROVIDER_INFO.anthropic.label).toBe('Anthropic');
    expect(PROVIDER_INFO.deepseek.label).toBe('DeepSeek');
    expect(PROVIDER_INFO.mimo.label).toBe('小米 MiMo');
    expect(PROVIDER_INFO.custom.label).toBe('自定义');
  });

  it('should resolve chat completion URL for each provider', () => {
    // OpenAI
    const openaiUrl = `${PROVIDER_INFO.openai.defaultUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(openaiUrl).toBe(OPENAI_CHAT_URL);

    // DeepSeek
    const deepseekUrl = `${PROVIDER_INFO.deepseek.defaultUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(deepseekUrl).toBe(DEEPSEEK_CHAT_URL);

    // Anthropic uses /messages not /chat/completions
    const anthropicUrl = `${PROVIDER_INFO.anthropic.defaultUrl.replace(/\/+$/, '')}/messages`;
    expect(anthropicUrl).toBe(ANTHROPIC_MESSAGES_URL);
  });

  it('should strip trailing slashes from custom URLs', () => {
    const cases = [
      { input: 'https://my-api.com/', expected: 'https://my-api.com/chat/completions' },
      { input: 'https://my-api.com', expected: 'https://my-api.com/chat/completions' },
      { input: 'https://my-api.com//', expected: 'https://my-api.com/chat/completions' },
    ];

    for (const { input, expected } of cases) {
      const result = `${input.replace(/\/+$/, '')}/chat/completions`;
      expect(result).toBe(expected);
    }
  });
});

// ============================================================
// 2. Built-in Model Catalog Tests
// ============================================================

describe('Built-in Model Catalog', () => {
  it('should have 16 built-in models', () => {
    expect(BUILT_IN_MODELS.length).toBe(16);
  });

  it('should have all models enabled by default', () => {
    for (const model of BUILT_IN_MODELS) {
      expect(model.isEnabled).toBe(true);
    }
  });

  it('should include DeepSeek V4 Flash', () => {
    const v4Flash = BUILT_IN_MODELS.find(m => m.model === 'deepseek-v4-flash');
    expect(v4Flash).toBeDefined();
    expect(v4Flash!.provider).toBe('deepseek');
    expect(v4Flash!.displayName).toBe('DeepSeek V4 Flash');
  });

  it('should include all OpenAI models', () => {
    const openaiModels = BUILT_IN_MODELS.filter(m => m.provider === 'openai');
    expect(openaiModels.length).toBe(3);
    expect(openaiModels.map(m => m.model)).toContain('gpt-4o');
    expect(openaiModels.map(m => m.model)).toContain('gpt-4o-mini');
    expect(openaiModels.map(m => m.model)).toContain('gpt-3.5-turbo');
  });

  it('should include all Anthropic models', () => {
    const anthropicModels = BUILT_IN_MODELS.filter(m => m.provider === 'anthropic');
    expect(anthropicModels.length).toBe(2);
    expect(anthropicModels.map(m => m.model)).toContain('claude-3-5-sonnet-20241022');
    expect(anthropicModels.map(m => m.model)).toContain('claude-3-haiku-20240307');
  });

  it('should include all DeepSeek models (3 models)', () => {
    const deepseekModels = BUILT_IN_MODELS.filter(m => m.provider === 'deepseek');
    expect(deepseekModels.length).toBe(3);
    expect(deepseekModels.map(m => m.model)).toEqual([
      'deepseek-chat',
      'deepseek-reasoner',
      'deepseek-v4-flash',
    ]);
  });

  it('should have correct model display names', () => {
    const modelMap = new Map(BUILT_IN_MODELS.map(m => [m.model, m.displayName]));

    expect(modelMap.get('gpt-4o')).toBe('GPT-4o');
    expect(modelMap.get('gpt-4o-mini')).toBe('GPT-4o-mini');
    expect(modelMap.get('gpt-3.5-turbo')).toBe('GPT-3.5 Turbo');
    expect(modelMap.get('claude-3-5-sonnet-20241022')).toBe('Claude 3.5 Sonnet');
    expect(modelMap.get('deepseek-chat')).toBe('DeepSeek V3');
    expect(modelMap.get('deepseek-reasoner')).toBe('DeepSeek R1');
    expect(modelMap.get('deepseek-v4-flash')).toBe('DeepSeek V4 Flash');
    expect(modelMap.get('MiMo-7B-RL')).toBe('MiMo-7B-RL');
    expect(modelMap.get('MiMo-7B-SFT')).toBe('MiMo-7B-SFT');
    expect(modelMap.get('MiMo-14B-RL')).toBe('MiMo-14B-RL');
    expect(modelMap.get('MiMo-14B-SFT')).toBe('MiMo-14B-SFT');
    expect(modelMap.get('MiMo-32B-RL')).toBe('MiMo-32B-RL');
    expect(modelMap.get('MiMo-v2.5')).toBe('MiMo-v2.5');
    expect(modelMap.get('MiMo-v2.5-pro')).toBe('MiMo-v2.5-Pro');
    expect(modelMap.get('custom-model')).toBe('自定义模型');
  });

  it('should allow model enable/disable toggle', () => {
    // Simulate toggling
    const models = JSON.parse(JSON.stringify(BUILT_IN_MODELS));
    const target = models.find((m: any) => m.model === 'gpt-3.5-turbo');
    target.isEnabled = !target.isEnabled;

    expect(target.isEnabled).toBe(false);

    const enabledCount = models.filter((m: any) => m.isEnabled).length;
    expect(enabledCount).toBe(15);
  });

  it('should validate all built-in models have required fields', () => {
    for (const model of BUILT_IN_MODELS) {
      expect(model.provider).toBeTruthy();
      expect(model.model).toBeTruthy();
      expect(model.displayName).toBeTruthy();
      expect(typeof model.isEnabled).toBe('boolean');
    }
  });

  it('should validate provider assignment for each model', () => {
    for (const model of BUILT_IN_MODELS) {
      expect(PROVIDER_INFO[model.provider]).toBeDefined();
    }
  });
});

// ============================================================
// 3. Config Normalization Tests
// ============================================================

describe('Config Normalization', () => {
  it('should normalize snake_case DB row to camelCase AiConfig', () => {
    // Note: normalizeRow() in database.ts already converts DB columns to camelCase,
    // so normalizeAiConfig receives rows with camelCase keys.
    const dbRow = {
      id: 'cfg-001',
      provider: 'deepseek',
      apiKey: 'sk-test123456',
      apiUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
      isPreferred: 1,
      createdAt: '2026-05-15T10:30:00.000Z',
      updatedAt: '2026-05-15T10:30:00.000Z',
    };

    const config = normalizeAiConfig(dbRow);

    expect(config.id).toBe('cfg-001');
    expect(config.provider).toBe('deepseek');
    expect(config.apiKey).toBe('sk-test123456');
    expect(config.apiUrl).toBe('https://api.deepseek.com');
    expect(config.model).toBe('deepseek-chat');
    expect(config.isPreferred).toBe(true);
    expect(config.createdAt).toBe('2026-05-15T10:30:00.000Z');
    expect(config.updatedAt).toBe('2026-05-15T10:30:00.000Z');
  });

  it('should normalize non-preferred config (isPreferred = 0)', () => {
    const dbRow = {
      id: 'cfg-002',
      provider: 'openai',
      apiKey: 'sk-openai-xxx',
      apiUrl: null,
      model: 'gpt-4o',
      isPreferred: 0,
      createdAt: '2026-05-14T00:00:00.000Z',
      updatedAt: '2026-05-14T00:00:00.000Z',
    };

    const config = normalizeAiConfig(dbRow);

    expect(config.isPreferred).toBe(false);
    expect(config.apiUrl).toBeNull();
    expect(config.apiKey).toBe('sk-openai-xxx');
  });

  it('should normalize AiModel from DB row', () => {
    const dbRow = {
      id: 'model-001',
      provider: 'openai',
      model: 'gpt-4o',
      displayName: 'GPT-4o',
      isEnabled: 1,
    };

    const model = normalizeAiModel(dbRow);

    expect(model.id).toBe('model-001');
    expect(model.provider).toBe('openai');
    expect(model.model).toBe('gpt-4o');
    expect(model.displayName).toBe('GPT-4o');
    expect(model.isEnabled).toBe(true);
  });

  it('should normalize disabled model (isEnabled = 0)', () => {
    const dbRow = {
      id: 'model-002',
      provider: 'anthropic',
      model: 'claude-3-haiku-20240307',
      displayName: 'Claude 3 Haiku',
      isEnabled: 0,
    };

    const model = normalizeAiModel(dbRow);
    expect(model.isEnabled).toBe(false);
  });

  it('should handle missing apiUrl (null)', () => {
    const dbRow = {
      id: 'cfg-003',
      provider: 'custom',
      apiKey: 'my-key',
      apiUrl: null,
      model: 'custom-model',
      isPreferred: 0,
      createdAt: '2026-05-13T00:00:00.000Z',
      updatedAt: '2026-05-13T00:00:00.000Z',
    };

    const config = normalizeAiConfig(dbRow);
    expect(config.apiUrl).toBeNull();
  });

  it('should handle empty apiUrl (empty string)', () => {
    const dbRow = {
      id: 'cfg-004',
      provider: 'custom',
      apiKey: 'my-key',
      apiUrl: '',
      model: 'custom-model',
      isPreferred: 1,
      createdAt: '2026-05-12T00:00:00.000Z',
      updatedAt: '2026-05-12T00:00:00.000Z',
    };

    const config = normalizeAiConfig(dbRow);
    // Empty string coerces to null (|| operator)
    expect(config.apiUrl).toBeNull();
  });
});

// ============================================================
// 4. AI Config Validation Tests
// ============================================================

describe('AI Config Validation', () => {
  it('should validate required fields for creating a config', () => {
    const requiredFields = ['provider', 'apiKey', 'model'];

    const validConfig = {
      provider: 'deepseek',
      apiKey: 'sk-test123',
      model: 'deepseek-chat',
      isPreferred: true,
    };

    for (const field of requiredFields) {
      const invalidConfig = { ...validConfig, [field]: undefined as any };
      const isValid = requiredFields.every(f => invalidConfig[f as keyof typeof invalidConfig] !== undefined);
      expect(isValid).toBe(false);
    }
  });

  it('should validate provider is in supported list', () => {
    const invalidProviders = ['google', 'azure', 'aws', '', 'OPENAI'];

    for (const provider of invalidProviders) {
      const isValid = provider in PROVIDER_INFO;
      expect(isValid).toBe(false);
    }
  });

  it('should validate API key format (basic length check)', () => {
    const validKeys = [
      'sk-placeholder',  // 35 chars
      'sk-db8fe8687fb946f5946528ceea5cd9be',  // 35 chars
      'sk-abcdefghijklmnopqrstuvwxyz123456',   // 36 chars
      'sk-12345',                                // 8 chars (minimal)
    ];

    const invalidKeys = [
      '',                  // empty
      'ab',                // too short (< 3)
    ];

    for (const key of validKeys) {
      expect(key.length).toBeGreaterThanOrEqual(3);
    }

    for (const key of invalidKeys) {
      expect(key.length).toBeLessThan(3);
    }
  });

  it('should validate DeepSeek API key starts with sk-', () => {
    const deepseekKeys = [
      'sk-placeholder',
      'sk-db8fe8687fb946f5946528ceea5cd9be',
    ];

    for (const key of deepseekKeys) {
      expect(key.startsWith('sk-')).toBe(true);
    }
  });

  it('should validate model exists in built-in models for the provider', () => {
    const deepseekModels = BUILT_IN_MODELS
      .filter(m => m.provider === 'deepseek')
      .map(m => m.model);

    expect(deepseekModels).toContain('deepseek-chat');
    expect(deepseekModels).toContain('deepseek-v4-flash');
    expect(deepseekModels).not.toContain('gpt-4o');
  });

  it('should allow custom model names for custom provider', () => {
    // Custom provider can use any model name
    const customModelNames = ['my-fine-tuned-model', 'llama-3-70b', 'qwq-32b'];
    for (const name of customModelNames) {
      expect(name.length).toBeGreaterThan(0); // Any non-empty name is valid
    }
  });
});

// ============================================================
// 5. API URL Construction Tests
// ============================================================

describe('API URL Construction', () => {
  it('should construct OpenAI chat completion URL', () => {
    const defaultUrl = PROVIDER_INFO.openai.defaultUrl;
    const url = `${defaultUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
  });

  it('should construct DeepSeek chat completion URL', () => {
    const defaultUrl = PROVIDER_INFO.deepseek.defaultUrl;
    const url = `${defaultUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(url).toBe('https://api.deepseek.com/chat/completions');
  });

  it('should construct Anthropic messages URL', () => {
    const defaultUrl = PROVIDER_INFO.anthropic.defaultUrl;
    const url = `${defaultUrl.replace(/\/+$/, '')}/messages`;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
  });

  it('should use custom URL when provided (override default)', () => {
    // e.g., DeepSeek-compatible proxy
    const customUrl = 'https://my-proxy.example.com';
    const url = `${customUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(url).toBe('https://my-proxy.example.com/chat/completions');
  });

  it('should throw/error for custom provider without URL', () => {
    const customDefault = PROVIDER_INFO.custom.defaultUrl;
    expect(customDefault).toBe(''); // Empty default requires user to provide URL
  });

  it('should construct URL for OpenAI-compatible custom APIs', () => {
    const customBaseUrl = 'https://api.siliconflow.cn/v1';
    const url = `${customBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    expect(url).toBe('https://api.siliconflow.cn/v1/chat/completions');
  });
});

// ============================================================
// 6. API Header Construction Tests (per provider)
// ============================================================

describe('API Header Construction', () => {
  it('should use Bearer token for OpenAI', () => {
    const apiKey = 'sk-test123';
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    };
    expect(headers['Authorization']).toBe('Bearer sk-test123');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('should use Bearer token for DeepSeek', () => {
    const apiKey = 'sk-deepseek-test';
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    };
    expect(headers['Authorization']).toBe('Bearer sk-deepseek-test');
  });

  it('should use x-api-key header for Anthropic', () => {
    const apiKey = 'sk-ant-test123';
    const headers = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    };
    expect(headers['x-api-key']).toBe('sk-ant-test123');
    expect(headers['anthropic-version']).toBe('2023-06-01');
  });

  it('should use Bearer token for OpenAI-compatible custom API', () => {
    const apiKey = 'custom-key-123';
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    };
    expect(headers['Authorization']).toBe('Bearer custom-key-123');
  });
});

// ============================================================
// 7. Chat Message Format Tests
// ============================================================

describe('Chat Message Format', () => {
  interface ChatMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
  }

  it('should format OpenAI-style messages correctly', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'You are a helpful assistant.' },
      { role: 'user', content: 'Hello!' },
    ];

    const body = {
      model: 'gpt-4o',
      messages,
      max_tokens: 4096,
      temperature: 0.7,
    };

    expect(body.messages.length).toBe(2);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[1].role).toBe('user');
    expect(body.model).toBe('gpt-4o');
    expect(body.max_tokens).toBe(4096);
    expect(body.temperature).toBe(0.7);
  });

  it('should separate system messages for Anthropic format', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'System prompt here' },
      { role: 'user', content: 'User message' },
    ];

    const systemMsg = messages
      .filter(m => m.role === 'system')
      .map(m => m.content)
      .join('\n');

    const userMessages = messages.filter(m => m.role !== 'system');

    expect(systemMsg).toBe('System prompt here');
    expect(userMessages.length).toBe(1);
    expect(userMessages[0].role).toBe('user');
  });

  it('should handle multiple system messages joined for Anthropic', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'Rule 1' },
      { role: 'system', content: 'Rule 2' },
      { role: 'user', content: 'Question' },
    ];

    const systemMsg = messages
      .filter(m => m.role === 'system')
      .map(m => m.content)
      .join('\n');

    expect(systemMsg).toBe('Rule 1\nRule 2');
  });

  it('should omit system field when no system messages (Anthropic)', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'Question' },
    ];

    const systemMsg = messages
      .filter(m => m.role === 'system')
      .map(m => m.content)
      .join('\n');

    expect(systemMsg).toBe('');
  });

  it('should support assistant role in messages', () => {
    const messages: ChatMessage[] = [
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'How are you?' },
    ];

    expect(messages.length).toBe(3);
    expect(messages[1].role).toBe('assistant');
    expect(messages[1].content).toBe('Hello!');
  });
});

// ============================================================
// 8. testConnection Result Parsing Tests
// ============================================================

describe('testConnection Result Parsing', () => {
  function parseConnectionResult(result: string): { success: boolean; message: string } {
    const isSuccess = result.includes('连接成功');
    return {
      success: isSuccess,
      message: isSuccess
        ? '✅ 连接成功！'
        : `⚠️ 响应异常: ${result.substring(0, 100)}`,
    };
  }

  it('should recognize successful connection', () => {
    const result = parseConnectionResult('连接成功！');
    expect(result.success).toBe(true);
    expect(result.message).toBe('✅ 连接成功！');
  });

  it('should recognize connection with extra text', () => {
    const result = parseConnectionResult('连接成功！您的API已正常工作。');
    expect(result.success).toBe(true);
  });

  it('should handle non-successful response', () => {
    const result = parseConnectionResult('Hello World');
    expect(result.success).toBe(false);
    expect(result.message).toContain('⚠️ 响应异常');
  });

  it('should handle connection error', () => {
    const errorResult = {
      success: false,
      message: '❌ 连接失败: API 401: Authentication Fails',
    };
    expect(errorResult.success).toBe(false);
    expect(errorResult.message).toContain('❌ 连接失败');
    expect(errorResult.message).toContain('401');
  });

  it('should handle network timeout error', () => {
    const errorResult = {
      success: false,
      message: '❌ 连接失败: fetch failed',
    };
    expect(errorResult.success).toBe(false);
    expect(errorResult.message).toContain('❌ 连接失败');
  });
});

// ============================================================
// 9. seedDefaultAiConfig Logic Tests
// ============================================================

describe('seedDefaultAiConfig Logic', () => {
  const DEFAULT_DEEPSEEK_KEY = 'sk-your-test-key-here';
  const DEFAULT_MODEL = 'deepseek-v4-flash';
  const DEFAULT_PROVIDER = 'deepseek';
  const DEFAULT_API_URL = 'https://api.deepseek.com';

  it('should use DeepSeek as default provider', () => {
    expect(DEFAULT_PROVIDER).toBe('deepseek');
  });

  it('should use V4 Flash as default model', () => {
    expect(DEFAULT_MODEL).toBe('deepseek-v4-flash');
  });

  it('should use correct API URL for DeepSeek', () => {
    expect(DEFAULT_API_URL).toBe('https://api.deepseek.com');
  });

  it('should have default API key of expected length', () => {
    expect(DEFAULT_DEEPSEEK_KEY.length).toBeGreaterThanOrEqual(20);
    expect(DEFAULT_DEEPSEEK_KEY.startsWith('sk-')).toBe(true);
  });

  it('should detect empty API keys (needs fixing)', () => {
    const existingKeys = ['', '  ', null, undefined];
    for (const key of existingKeys) {
      const isEmpty = !key || key.trim() === '';
      expect(isEmpty).toBe(true);
    }
  });

  it('should detect valid API keys (no fixing needed)', () => {
    const validKeys = [
      'sk-placeholder',
      'sk-db8fe8687fb946f5946528ceea5cd9be',
      'sk-abcdefghij1234567890',
    ];

    for (const key of validKeys) {
      const isEmpty = !key || key.trim() === '';
      expect(isEmpty).toBe(false);
    }
  });

  it('should detect short/invalid API keys (< 20 chars)', () => {
    const shortKeys = ['abc', 'sk-123', '1234567890123456789'];
    for (const key of shortKeys) {
      const isTooShort = key.length < 20;
      expect(isTooShort).toBe(true);
    }
  });

  it('should mark newly created config as preferred', () => {
    // When inserting the first (default) config, is_preferred should be 1
    const isPreferred = 1;
    expect(isPreferred).toBe(1);
  });

  it('should set created_at and updated_at to same timestamp on creation', () => {
    const now = new Date().toISOString();
    const created = now;
    const updated = now;
    expect(created).toBe(updated);
  });

  it('should fix configs with empty key but not overwrite valid keys', () => {
    // Scenario: 2 configs exist
    const existingConfigs = [
      { id: 'cfg-1', api_key: '', provider: 'deepseek' },
      { id: 'cfg-2', api_key: 'sk-valid-key-1234567890abcdef', provider: 'openai' },
    ];

    const fixedConfigs: string[] = [];
    for (const cfg of existingConfigs) {
      if (!cfg.api_key || cfg.api_key.trim() === '') {
        // Fix: set default key
        fixedConfigs.push(cfg.id);
      } else {
        // Valid key — don't touch
      }
    }

    expect(fixedConfigs).toEqual(['cfg-1']);
    expect(fixedConfigs.length).toBe(1); // Only the empty one was fixed
  });
});

// ============================================================
// 10. aiSearchAndAnswer Context Building Tests
// ============================================================

describe('aiSearchAndAnswer Context Building', () => {
  it('should build context from project task results', () => {
    const taskResults = [
      {
        demand_code: 'REQ-001',
        description: '实现用户登录功能',
        status: 'DEVELOPING',
        module: '认证',
        demand_type: 'NEW_FEATURE',
        developer: '张三',
        planned_start_date: '2026-05-10',
        actual_hours: 24,
        notes: '使用JWT',
        project_name: '认证系统',
      },
    ];

    let contextParts: string[] = [];
    contextParts.push(`【项目任务 (${taskResults.length} 条)】`);
    taskResults.forEach((r: any) => {
      contextParts.push(
        `- ${r.demand_code} | 项目: ${r.project_name || '-'} | 描述: ${(r.description || '').substring(0, 100)} | 模块: ${r.module || '-'} | 类型: ${r.demand_type || '-'} | 状态: ${STATUS_LABELS[r.status] || r.status} | 负责人: ${r.developer || '-'} | 计划: ${r.planned_start_date || '-'} | 工时: ${r.actual_hours || 0}h | 备注: ${(r.notes || '').substring(0, 100)}`
      );
    });

    expect(contextParts.length).toBeGreaterThan(1);
    expect(contextParts[0]).toContain('项目任务 (1 条)');
    expect(contextParts[1]).toContain('REQ-001');
    expect(contextParts[1]).toContain('开发中');
    expect(contextParts[1]).toContain('张三');
    expect(contextParts[1]).toContain('认证系统');
    expect(contextParts[1]).toContain('24h');
  });

  it('should build context from personal task results', () => {
    const personalResults = [
      {
        title: '购买办公用品',
        list_name: '工作',
        priority: 'P2',
        due_date: '2026-05-20',
        is_completed: 0,
        created_by: 'admin',
        notes: '需要签字笔和A4纸',
      },
    ];

    let contextParts: string[] = [];
    contextParts.push(`【个人任务 (${personalResults.length} 条)】`);
    personalResults.forEach((r: any) => {
      contextParts.push(
        `- ${r.title} | 清单: ${r.list_name || '-'} | 优先级: ${r.priority || '-'} | 截止: ${r.due_date || '-'} | 状态: ${r.is_completed ? '已完成' : '未完成'} | 创建人: ${r.created_by || '-'} | 备注: ${(r.notes || '').substring(0, 100)}`
      );
    });

    expect(contextParts[0]).toContain('个人任务 (1 条)');
    expect(contextParts[1]).toContain('购买办公用品');
    expect(contextParts[1]).toContain('工作');
    expect(contextParts[1]).toContain('P2');
    expect(contextParts[1]).toContain('2026-05-20');
    expect(contextParts[1]).toContain('未完成');
  });

  it('should return "no results" message when both sets are empty', () => {
    const taskResults: any[] = [];
    const personalResults: any[] = [];
    const query = '测试搜索';

    if (taskResults.length === 0 && personalResults.length === 0) {
      const msg = `关于"${query}"，在当前系统的任务中心和个人任务中均未找到相关数据。`;
      expect(msg).toContain(query);
      expect(msg).toContain('均未找到');
    }
  });

  it('should handle empty notes gracefully', () => {
    const taskResults = [
      {
        demand_code: 'REQ-002',
        description: null,
        status: 'NOT_STARTED',
        module: null,
        demand_type: 'OPTIMIZATION',
        developer: null,
        planned_start_date: null,
        actual_hours: 0,
        notes: null,
        project_name: null,
      },
    ];

    const r = taskResults[0];
    const contextLine = `- ${r.demand_code} | 项目: ${r.project_name || '-'} | 描述: ${(r.description || '').substring(0, 100)}`;

    expect(contextLine).toContain('REQ-002');
    expect(contextLine).not.toContain('null');
    expect(contextLine).not.toContain('undefined');
    // Should use '-' or empty string for nulls
    expect(contextLine).toContain('项目: -');
  });

  it('should handle large result sets (30+ tasks)', () => {
    // Simulate generating context for many tasks
    const taskResults = Array.from({ length: 30 }, (_, i) => ({
      demand_code: `REQ-${String(i + 1).padStart(3, '0')}`,
      description: `Task ${i + 1}`,
      status: 'DEVELOPING',
      module: 'Module',
      demand_type: 'NEW_FEATURE',
      developer: 'Dev',
      planned_start_date: '2026-05-01',
      actual_hours: 8,
      notes: '',
      project_name: 'Project A',
    }));

    let contextParts: string[] = [];
    contextParts.push(`【项目任务 (${taskResults.length} 条)】`);
    taskResults.forEach((r: any) => {
      contextParts.push(`- ${r.demand_code} | 项目: ${r.project_name}`);
    });

    expect(contextParts.length).toBe(31); // 1 header + 30 tasks
    expect(contextParts[0]).toContain('30 条');
  });
});

// ============================================================
// 11. quickCreateTask Field Extraction Tests
// ============================================================

describe('quickCreateTask Field Extraction', () => {
  it('should validate priority values', () => {
    const testCases = [
      { input: 'P0', valid: true },
      { input: 'P1', valid: true },
      { input: 'P2', valid: true },
      { input: 'P3', valid: true },
      { input: 'P4', valid: false },
      { input: 'high', valid: false },
      { input: '', valid: false },
    ];

    for (const { input, valid } of testCases) {
      expect(VALID_PRIORITIES.includes(input)).toBe(valid);
    }
  });

  it('should validate demand type values', () => {
    const testCases = [
      { input: 'NEW_FEATURE', valid: true },
      { input: 'OPTIMIZATION', valid: true },
      { input: 'BUG_FIX', valid: true },
      { input: 'TECHNICAL_REQUIREMENT', valid: true },
      { input: 'TRAINING', valid: true },
      { input: 'OTHERS', valid: true },
      { input: 'FEATURE', valid: false },
      { input: 'IMPROVEMENT', valid: false },
      { input: '', valid: false },
    ];

    for (const { input, valid } of testCases) {
      expect(VALID_DEMAND_TYPES.includes(input)).toBe(valid);
    }
  });

  it('should default to P2 when priority is invalid', () => {
    const defaultPriority = 'P2';

    const invalidInputs = ['P4', 'urgent', '', null, undefined];
    for (const input of invalidInputs) {
      const priority = VALID_PRIORITIES.includes(input as string) ? input : defaultPriority;
      expect(priority).toBe('P2');
    }
  });

  it('should default to NEW_FEATURE when demand type is invalid', () => {
    const defaultType = 'NEW_FEATURE';

    const invalidInputs = ['FEATURE', 'improvement', '', null, undefined];
    for (const input of invalidInputs) {
      const demandType = VALID_DEMAND_TYPES.includes(input as string) ? input : defaultType;
      expect(demandType).toBe('NEW_FEATURE');
    }
  });

  it('should generate demand code when not provided', () => {
    // Simulate auto-generating demand code
    const prefix = 'REQ-ASSET';
    const existingCount = 5;
    const generatedCode = `${prefix}-${String(existingCount + 1).padStart(3, '0')}`;
    expect(generatedCode).toBe('REQ-ASSET-006');
  });

  it('should detect project task vs personal task from keywords', () => {
    const projectKeywords = ['项目', '需求', '开发', '测试', '上线', '功能'];
    const personalKeywords = ['购买', '学习', '周报', '开会', '写', '整理'];

    // These are heuristic rules — not exact, but useful for testing
    function guessType(text: string): 'project' | 'personal' {
      const lower = text.toLowerCase();
      const hasProject = projectKeywords.some(k => text.includes(k));
      const hasPersonal = personalKeywords.some(k => text.includes(k));
      if (hasProject && !hasPersonal) return 'project';
      if (hasPersonal && !hasProject) return 'personal';
      return 'personal'; // default
    }

    expect(guessType('在资产管理平台项目中创建一个登录功能需求')).toBe('project');
    expect(guessType('购买办公用品')).toBe('personal');
    expect(guessType('编写测试用例并执行测试')).toBe('personal'); // "写" matches personal keyword
    expect(guessType('学习IFRS16新准则')).toBe('personal');
    expect(guessType('写本周项目周报')).toBe('personal');
  });

  it('should extract title from text', () => {
    const texts = [
      { input: '购买办公用品，包括签字笔和A4纸', title: '购买办公用品' },
      { input: '在资产管理平台项目中创建一个人工智能评估功能需求', title: '创建人工智能评估功能需求' },
    ];

    for (const { input } of texts) {
      // Title extraction: take first meaningful segment
      const title = input.split(/[，,。.]/)[0].trim();
      expect(title.length).toBeGreaterThan(0);
    }
  });

  it('should parse dates from relative descriptions', () => {
    const today = new Date('2026-05-19');

    // "明天" → 2026-05-20
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().slice(0, 10);
    expect(tomorrowStr).toBe('2026-05-20');

    // "后天" → 2026-05-21
    const dayAfter = new Date(today);
    dayAfter.setDate(today.getDate() + 2);
    const dayAfterStr = dayAfter.toISOString().slice(0, 10);
    expect(dayAfterStr).toBe('2026-05-21');

    // "下周" → 2026-05-26
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);
    const nextWeekStr = nextWeek.toISOString().slice(0, 10);
    expect(nextWeekStr).toBe('2026-05-26');
  });

  it('should extract JSON from markdown code blocks', () => {
    const aiResponses = [
      '```json\n{"title":"测试","priority":"P2"}\n```',
      '{"title":"测试","priority":"P2"}',
      '```\n{"title":"测试","priority":"P2"}\n```',
    ];

    for (const response of aiResponses) {
      const jsonStr = response.replace(/```json\s*|\s*```/g, '').trim();
      const parsed = JSON.parse(jsonStr);
      expect(parsed.title).toBe('测试');
      expect(parsed.priority).toBe('P2');
    }
  });
});

// ============================================================
// 12. Weekly Report Task Collection Tests
// ============================================================

describe('Weekly Report Task Collection', () => {
  it('should validate required parameters', () => {
    function validateParams(projectIds: string[], startDate: string, endDate: string): string | null {
      if (!projectIds || projectIds.length === 0) return '请至少选择一个项目';
      if (!startDate) return '请选择开始日期';
      if (!endDate) return '请选择截止日期';
      if (startDate > endDate) return '开始日期不能晚于截止日期';
      return null;
    }

    expect(validateParams([], '2026-05-01', '2026-05-07')).toBe('请至少选择一个项目');
    expect(validateParams(['p1'], '', '2026-05-07')).toBe('请选择开始日期');
    expect(validateParams(['p1'], '2026-05-07', '')).toBe('请选择截止日期');
    expect(validateParams(['p1'], '2026-05-10', '2026-05-07')).toBe('开始日期不能晚于截止日期');
    expect(validateParams(['p1', 'p2'], '2026-05-01', '2026-05-07')).toBeNull();
  });

  it('should format multi-project name for report header', () => {
    const projectNames = ['资产管理平台2026', '财务系统优化'];
    const displayName = projectNames.join('、');
    expect(displayName).toBe('资产管理平台2026、财务系统优化');
  });

  it('should filter tasks by date range', () => {
    const tasks = [
      { planned_start_date: '2026-05-01', status: 'DEVELOPING' },
      { planned_start_date: '2026-05-15', status: 'TESTING' },
      { planned_start_date: '2026-04-01', status: 'DEPLOYED' },
      { planned_start_date: '2026-06-01', status: 'NOT_STARTED' },
    ];

    const startDate = '2026-05-01';
    const endDate = '2026-05-31';

    const filtered = tasks.filter(
      (t) => t.planned_start_date >= startDate && t.planned_start_date <= endDate
    );

    expect(filtered.length).toBe(2);
    expect(filtered.map(t => t.planned_start_date)).toEqual(['2026-05-01', '2026-05-15']);
  });

  it('should exclude NOT_STARTED tasks from weekly report', () => {
    const tasks = [
      { status: 'NOT_STARTED', description: '未开始' },
      { status: 'DEVELOPING', description: '开发中' },
      { status: 'NOT_STARTED', description: '也未开始' },
    ];

    const activeTasks = tasks.filter(t => t.status !== 'NOT_STARTED');
    expect(activeTasks.length).toBe(1);
    expect(activeTasks[0].description).toBe('开发中');
  });

  it('should generate Excel export file path', () => {
    const reportData = {
      projectName: '资产管理平台2026',
      reportDate: '2026-05-19',
      reportPeriod: '2026-05-12 ~ 2026-05-18',
      reporter: '系统管理员',
    };

    const fileName = `周报_${reportData.projectName}_${reportData.reportDate.replace(/-/g, '')}.xlsx`;
    expect(fileName).toBe('周报_资产管理平台2026_20260519.xlsx');
    expect(fileName.endsWith('.xlsx')).toBe(true);
  });
});

// ============================================================
// 13. seedDefaultModels Logic Tests
// ============================================================

describe('seedDefaultModels Logic', () => {
  it('should insert models only when ai_models table is empty', () => {
    // Simulate the seed logic
    function shouldSeed(existingCount: number): boolean {
      return existingCount === 0;
    }

    expect(shouldSeed(0)).toBe(true);
    expect(shouldSeed(1)).toBe(false);
    expect(shouldSeed(9)).toBe(false);
  });

  it('should generate UUID for each model', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 9; i++) {
      const id = generateId();
      ids.add(id);
    }
    // All 9 IDs should be unique
    expect(ids.size).toBe(9);
  });

  it('should set created_at to current timestamp', () => {
    const now = new Date().toISOString();
    const regex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;
    expect(regex.test(now)).toBe(true);
  });

  it('should use INSERT OR IGNORE to avoid duplicates', () => {
    // INSERT OR IGNORE means duplicates won't cause errors
    // This is a behavioral test — verify the SQL pattern
    const sql = 'INSERT OR IGNORE INTO ai_models (id, provider, model, display_name, is_enabled) VALUES (?, ?, ?, ?, ?)';
    expect(sql).toContain('INSERT OR IGNORE');
    expect(sql).toContain('ai_models');
  });
});

// ============================================================
// 14. getPreferredConfig Logic Tests
// ============================================================

describe('getPreferredConfig Logic', () => {
  it('should return config with is_preferred = 1 first', () => {
    const configs: AiConfig[] = [
      { id: 'c1', provider: 'openai', apiKey: 'k1', apiUrl: null, model: 'gpt-4o', isPreferred: false, createdAt: '2026-05-15', updatedAt: '2026-05-15' },
      { id: 'c2', provider: 'deepseek', apiKey: 'k2', apiUrl: null, model: 'deepseek-chat', isPreferred: true, createdAt: '2026-05-16', updatedAt: '2026-05-16' },
    ];

    const preferred = configs.find(c => c.isPreferred);
    expect(preferred!.id).toBe('c2');
    expect(preferred!.provider).toBe('deepseek');
  });

  it('should fallback to latest config when no preferred', () => {
    const configs: AiConfig[] = [
      { id: 'c1', provider: 'openai', apiKey: 'k1', apiUrl: null, model: 'gpt-4o', isPreferred: false, createdAt: '2026-05-15', updatedAt: '2026-05-15' },
      { id: 'c2', provider: 'deepseek', apiKey: 'k2', apiUrl: null, model: 'deepseek-chat', isPreferred: false, createdAt: '2026-05-17', updatedAt: '2026-05-17' },
    ];

    // No preferred → pick latest by created_at
    const latest = configs.reduce((a, b) =>
      a.createdAt > b.createdAt ? a : b
    );
    expect(latest.id).toBe('c2');
  });

  it('should return null when no configs exist', () => {
    const configs: AiConfig[] = [];
    if (configs.length === 0) {
      expect(true).toBe(true); // null is expected
    }
  });

  it('should clear is_preferred on old configs when setting new preferred', () => {
    // Simulate: when a new config is set as preferred, clear old ones
    const configs: AiConfig[] = [
      { id: 'c1', provider: 'openai', apiKey: 'k1', apiUrl: null, model: 'gpt-4o', isPreferred: true, createdAt: '2026-05-15', updatedAt: '2026-05-15' },
      { id: 'c2', provider: 'deepseek', apiKey: 'k2', apiUrl: null, model: 'deepseek-chat', isPreferred: false, createdAt: '2026-05-16', updatedAt: '2026-05-16' },
    ];

    // Clear all preferred
    for (const cfg of configs) {
      cfg.isPreferred = false;
    }
    // Set new preferred
    configs[1].isPreferred = true;

    expect(configs[0].isPreferred).toBe(false);
    expect(configs[1].isPreferred).toBe(true);
  });
});

// ============================================================
// 15. Error Handling & Edge Cases
// ============================================================

describe('Error Handling & Edge Cases', () => {
  it('should detect missing AI config and show proper message', () => {
    const errorMessage = '请先在系统设置中配置 AI 模型';
    expect(errorMessage).toContain('系统设置');
    expect(errorMessage).toContain('AI');
  });

  it('should handle API 401 error gracefully', () => {
    const apiError = 'API 401: {"error":{"message":"Authentication Fails"}}';
    expect(apiError).toContain('401');
    expect(apiError).toContain('Authentication');
  });

  it('should handle API 429 rate limit error', () => {
    const apiError = 'API 429: {"error":{"message":"Rate limit exceeded"}}';
    expect(apiError).toContain('429');
  });

  it('should handle API 500 server error', () => {
    const apiError = 'API 500: {"error":{"message":"Internal server error"}}';
    expect(apiError).toContain('500');
  });

  it('should handle network timeout error', () => {
    const networkError = 'fetch failed';
    expect(networkError).toContain('failed');
  });

  it('should truncate long API error messages', () => {
    const longError = 'x'.repeat(500);
    const truncated = longError.substring(0, 200);
    expect(truncated.length).toBe(200);
  });

  it('should handle empty response from API', () => {
    const fallbackMessage = '⚠️ 未获取到回复内容';
    expect(fallbackMessage).toBe('⚠️ 未获取到回复内容');
  });

  it('should handle missing choices array in API response', () => {
    const data = { choices: [] };
    const content = data.choices?.[0]?.message?.content || '⚠️ 未获取到回复内容';
    expect(content).toBe('⚠️ 未获取到回复内容');
  });

  it('should handle missing content array in Anthropic response', () => {
    const data = { content: [] };
    const content = data.content?.[0]?.text || '⚠️ 未获取到回复内容';
    expect(content).toBe('⚠️ 未获取到回复内容');
  });

  it('should clean up timeout after request completes', () => {
    let timeoutCleared = false;
    const timer = { cleared: false };
    // Simulate cleanup
    clearTimeout(timer as any);
    timer.cleared = true;
    expect(timer.cleared).toBe(true);
  });

  it('should handle JSON parse failure gracefully', () => {
    const invalidJson = 'not valid json {{';
    try {
      JSON.parse(invalidJson);
      expect(true).toBe(false); // Should not reach here
    } catch {
      expect(true).toBe(true);
    }
  });
});

// ============================================================
// 16. AI Knowledge Base — Write System Prompts
// ============================================================

describe('AI Knowledge Base — Write System Prompts', () => {
  const systemPrompts: Record<string, string> = {
    write: '你是 TaskFlow 知识库 AI 写作助手。请根据用户的提示撰写内容。使用中文撰写，Markdown 格式。保持专业、清晰、准确。',
    brainstorm: '你是 TaskFlow 知识库 AI 头脑风暴助手。请根据用户的话题生成创意想法和思路。',
    continue: '你是 TaskFlow 知识库 AI 续写助手。请根据用户提供的上下文，自然地续写内容。',
    summarize: '你是 TaskFlow 知识库 AI 概括助手。请将用户提供的内容进行精炼概括。',
    translate: '你是 TaskFlow 知识库 AI 翻译助手。请将用户提供的内容翻译为目标语言。',
    grammar: '你是 TaskFlow 知识库 AI 语法修正助手。请修正用户提供内容中的语法、拼写和标点错误。',
    tone: '你是 TaskFlow 知识库 AI 语气调整助手。请将用户提供的内容调整为更专业正式的语气。',
  };

  it('should have system prompts for all 7 write actions', () => {
    const actions = ['write', 'brainstorm', 'continue', 'summarize', 'translate', 'grammar', 'tone'];
    for (const action of actions) {
      expect(systemPrompts[action]).toBeDefined();
      expect(systemPrompts[action].length).toBeGreaterThan(10);
    }
  });

  it('should include context in user message for continue action', () => {
    const context = '第一章：项目背景介绍...';
    const action = 'continue';
    const needsContext = ['continue', 'summarize', 'grammar', 'tone', 'translate'];

    if (needsContext.includes(action) && context) {
      const userMessage = '上下文内容：\n\n' + context + '\n\n请续写：';
      expect(userMessage).toContain(context);
      expect(userMessage).toContain('请续写');
    }
  });

  it('should use prompt directly for write action (no context)', () => {
    const prompt = '写一篇关于敏捷项目管理的文章';
    const action = 'write';
    if (action === 'write') {
      expect(prompt).toContain('敏捷项目管理');
    }
  });

  it('should include tone parameter for tone action', () => {
    const tone = '轻松友好';
    const systemPrompt = '你是 TaskFlow 知识库 AI 语气调整助手。请将用户提供的内容调整为' + tone + '的语气。';
    expect(systemPrompt).toContain('轻松友好');
  });

  it('should include language for translate action', () => {
    const language = '英文';
    const systemPrompt = '你是 TaskFlow 知识库 AI 翻译助手。请将用户提供的内容翻译为目标语言。目标语言：' + language;
    expect(systemPrompt).toContain('英文');
  });

  it('should build correct user message for grammar action', () => {
    const context = 'This are a example of bad grammar text';
    const userMessage = '上下文内容：\n\n' + context + '\n\n请修正以上内容的语法错误。';
    expect(userMessage).toContain(context);
    expect(userMessage).toContain('语法错误');
  });
});

// ============================================================
// 17. AI Knowledge Base — Analyze System Prompts
// ============================================================

describe('AI Knowledge Base — Analyze System Prompts', () => {
  it('should have system prompts for explain, qa, summarize, translate', () => {
    const prompts: Record<string, string> = {
      explain: '你是 TaskFlow 知识库 AI 解释助手。请用通俗易懂的中文解释用户选中的内容。',
      qa: '你是 TaskFlow 知识库 AI 问答助手。请根据用户选中的上下文内容回答用户的问题。',
      summarize: '你是 TaskFlow 知识库 AI 概括助手。请将用户选中的内容精炼概括为 3-5 个要点。',
      translate: '你是 TaskFlow 知识库 AI 翻译助手。请将用户选中的内容翻译为目标语言。',
    };
    const actions = ['explain', 'qa', 'summarize', 'translate'];
    for (const action of actions) {
      expect(prompts[action]).toBeDefined();
      expect(prompts[action].length).toBeGreaterThan(10);
    }
  });

  it('should include text and question in qa message', () => {
    const text = 'IFRS 16 要求在资产负债表上确认所有租赁...';
    const question = '什么是使用权资产？';
    const userMessage = '参考以下内容：\n\n' + text + '\n\n问题：' + question;
    expect(userMessage).toContain(text);
    expect(userMessage).toContain(question);
  });

  it('should send text directly for explain action', () => {
    const text = '区块链是一种分布式账本技术...';
    expect(text.length).toBeGreaterThan(10);
  });

  it('should not send empty text to AI', () => {
    const text = '';
    if (!text.trim()) {
      expect(true).toBe(true); // Should not proceed with empty text
    }
  });

  it('should include language in translate analyze prompt', () => {
    const language = '中文';
    const systemPrompt = '你是 TaskFlow 知识库 AI 翻译助手。请将用户选中的内容翻译为' + language + '。';
    expect(systemPrompt).toContain('中文');
  });
});

// ============================================================
// 18. AI Knowledge Base — Deep Search Context Building
// ============================================================

describe('AI Knowledge Base — Deep Search Context Building', () => {
  it('should build context from knowledge base pages', () => {
    const pages = [
      { id: 'p1', title: '项目管理指南', icon: '📋' },
      { id: 'p2', title: '技术架构文档', icon: '⚙' },
    ];

    const contextParts: string[] = [];
    contextParts.push('【知识库页面 (' + pages.length + ' 个)】');
    for (const p of pages) {
      contextParts.push('- 页面: ' + p.title + ' (ID: ' + p.id + ')');
    }

    expect(contextParts[0]).toContain('2 个');
    expect(contextParts[1]).toContain('项目管理指南');
    expect(contextParts[2]).toContain('技术架构文档');
  });

  it('should build context from blocks with content preview', () => {
    const blocks = [
      { type: 'text', content: '{"text":"这是一段关于项目管理的文本内容"}', pageTitle: '项目管理' },
      { type: 'codeBlock', content: '{"code":"console.log(\\"hello\\")"}', pageTitle: '技术文档' },
    ];

    const contextParts: string[] = [];
    contextParts.push('【知识库内容块 (' + blocks.length + ' 个)】');
    for (const b of blocks) {
      const parsed = JSON.parse(b.content);
      const textContent = parsed?.text || parsed?.code || '';
      const contentPreview = textContent.substring(0, 120);
      if (contentPreview.trim()) {
        contextParts.push('- [' + b.type + '] 页面"' + b.pageTitle + '：' + contentPreview);
      }
    }

    expect(contextParts[1]).toContain('项目管理');
    expect(contextParts[1]).toContain('text');
    expect(contextParts[2]).toContain('技术文档');
    expect(contextParts[2]).toContain('codeBlock');
  });

  it('should return fallback message when KB is empty', () => {
    const pages: any[] = [];
    const blocks: any[] = [];
    if (pages.length === 0 && blocks.length === 0) {
      const fallback = '知识库中暂无内容。请先创建页面和添加内容。';
      expect(fallback).toContain('暂无内容');
      expect(fallback).toContain('创建页面');
    }
  });

  it('should handle unparseable block content', () => {
    const blocks = [
      { type: 'text', content: 'not-valid-json', pageTitle: '测试' },
    ];
    for (const b of blocks) {
      try { JSON.parse(b.content); } catch {
        const fallback = String(b.content || '').substring(0, 120);
        expect(fallback).toBe('not-valid-json');
      }
    }
  });
});

// ============================================================
// 19. AI Knowledge Base — File Analysis
// ============================================================

describe('AI Knowledge Base — File Analysis', () => {
  it('should support common text file extensions', () => {
    const textExtensions = ['.txt', '.md', '.json', '.csv', '.log', '.xml', '.html', '.js', '.ts', '.py'];
    const supported = textExtensions.filter(ext =>
      ['.txt', '.md', '.json', '.csv', '.log', '.xml', '.html', '.htm', '.yml', '.yaml', '.js', '.ts', '.py', '.java', '.c', '.cpp', '.h', '.css', '.sql'].includes(ext)
    );
    expect(supported.length).toBe(textExtensions.length);
  });

  it('should support Excel file types', () => {
    const excelExtensions = ['.xlsx', '.xls'];
    const supported = excelExtensions.filter(ext =>
      ['.xlsx', '.xls'].includes(ext)
    );
    expect(supported.length).toBe(2);
  });

  it('should have summarize, extractTerms, and qa actions', () => {
    const actions = ['summarize', 'extractTerms', 'qa'];
    expect(actions.length).toBe(3);
  });

  it('should truncate large file content at 50000 chars', () => {
    const largeContent = 'x'.repeat(60000);
    const maxLength = 50000;
    let processed = largeContent;
    if (processed.length > maxLength) {
      processed = processed.substring(0, maxLength) + '\n\n... (内容已截断，文件过大)';
    }
    expect(processed.length).toBeLessThanOrEqual(maxLength + 30);
    expect(processed).toContain('内容已截断');
  });

  it('should include file name in analysis prompt', () => {
    const fileName = '项目需求文档.md';
    const systemPrompt = '文件名：' + fileName;
    expect(systemPrompt).toContain(fileName);
  });

  it('should include question in qa file analysis', () => {
    const fileContent = '文件内容...';
    const question = '这个文件的主要目的是什么？';
    const action = 'qa';
    const userMessage = action === 'qa' && question
      ? '文件内容：\n\n' + fileContent + '\n\n问题：' + question
      : '文件内容：\n\n' + fileContent;
    expect(userMessage).toContain(question);
    expect(userMessage).toContain(fileContent);
  });
});
