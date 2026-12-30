CREATE TABLE "help_marks" (
	"answer_id" uuid PRIMARY KEY NOT NULL,
	"asker_id" uuid NOT NULL,
	"helper_id" uuid NOT NULL,
	"marked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "help_marks" ADD CONSTRAINT "help_marks_asker_id_users_id_fk" FOREIGN KEY ("asker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_marks" ADD CONSTRAINT "help_marks_helper_id_users_id_fk" FOREIGN KEY ("helper_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "help_marks_pair" ON "help_marks" USING btree ("asker_id","helper_id","marked_at");--> statement-breakpoint
-- As ajudas que já existem continuam contando na cota da semana.
INSERT INTO "help_marks" ("answer_id", "asker_id", "helper_id", "marked_at")
SELECT a."id", q."user_id", a."user_id", a."helped_at" FROM "posts" a JOIN "posts" q ON q."id" = a."question_id"
WHERE a."helped_at" IS NOT NULL;
