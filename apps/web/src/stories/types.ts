// Os contratos só exportam o esquema; o tipo sai dele.
import type { storyCompletedRequestSchema } from '@fluengo/contracts';

export type StoryCompletedRequest = ReturnType<typeof storyCompletedRequestSchema.parse>;
