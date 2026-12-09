import { z } from "zod";

export const FEEDBACK_BODY_MAX_BYTES = 4 * 1024;

export const FEEDBACK_NOTE_STATUSES = ["open", "fixed", "wontfix"] as const;
export type FeedbackNoteStatus = (typeof FEEDBACK_NOTE_STATUSES)[number];

export function feedbackBodyBytes(body: string): number {
  return new TextEncoder().encode(body).length;
}

export const FeedbackContextSchema = z
  .object({
    thesisId: z.string().trim().min(1).max(64).nullable(),
    step: z.number().int().min(1).max(5).nullable(),
    buildId: z.string().trim().max(40),
    viewport: z.object({
      width: z.number().int().min(0).max(20_000),
      height: z.number().int().min(0).max(20_000),
    }),
  })
  .strict();
export type FeedbackContext = z.infer<typeof FeedbackContextSchema>;

export const FeedbackNoteRequestSchema = z
  .object({
    route: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1),
    context: FeedbackContextSchema,
  })
  .strict();
export type FeedbackNoteRequest = z.infer<typeof FeedbackNoteRequestSchema>;

export const FeedbackNoteCreatedSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
});
