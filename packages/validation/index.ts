import { z } from "zod";

export const githubAccountSchema = z.object({
  userId: z.string().min(1),
  githubId: z.string().min(1),
  githubUserName: z.string().min(1).max(100),
  accessToken: z.string().min(1),
});
