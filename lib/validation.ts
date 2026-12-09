import {z} from "zod";
const answer=z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.null()]);
export const backupSchema=z.object({
 id:z.string().optional(),name:z.string().optional(),date:z.string().optional(),
 marking:z.object({correct:z.number().finite(),wrong:z.number().finite(),skipped:z.number().finite()}),
 questions:z.array(z.object({number:z.number().int().positive(),userAnswer:answer,correctAnswer:answer}).passthrough()).min(1)
}).passthrough();
