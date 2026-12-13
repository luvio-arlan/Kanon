import { z } from "zod";

export const ApiErrorResponseSchema = z.object({
  error: z.string().min(1),
  code: z.string().optional(),
  requestId: z.string().optional(),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;
