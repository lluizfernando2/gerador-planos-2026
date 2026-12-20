import { buildSecuredPrompt, containsPromptInjection, sanitizeInput } from '../../src/lib/securityPrompt';

export interface PromptVerificationResult {
  isInjectionDetected: boolean;
  sanitizedPrompt: string;
  securedPrompt: string;
}

/**
 * Evaluates and sanitizes user prompt text without exposing internal system instructions.
 */
export function verifyPedagogicalPrompt(prompt: string): PromptVerificationResult {
  const isInjectionDetected = containsPromptInjection(prompt);
  const sanitizedPrompt = sanitizeInput(prompt);
  const securedPrompt = buildSecuredPrompt(prompt);

  return {
    isInjectionDetected,
    sanitizedPrompt,
    securedPrompt,
  };
}
