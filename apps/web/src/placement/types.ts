// Os contratos só exportam os esquemas; os tipos saem deles.
import type {
  placementAnswerResponseSchema,
  placementStartResponseSchema,
} from '@fluengo/contracts';

export type PlacementStartResponse = ReturnType<typeof placementStartResponseSchema.parse>;
export type PlacementAnswerResponse = ReturnType<typeof placementAnswerResponseSchema.parse>;
