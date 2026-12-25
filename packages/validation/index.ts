import { xid, z } from "zod";

export const githubAccoountSchema = z.object({
    usrId: z.string().uuid(),
    githubId: z.string().uuid(),
    githubUserName: z.string().uuid(),
    accessToken: z.string("Invalid access token")
})