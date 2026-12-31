export const MESSAGE_PRINTING_FEE = 5;

export function getMessagePrintingFee(message: string | null | undefined) {
  return message?.trim() ? MESSAGE_PRINTING_FEE : 0;
}
