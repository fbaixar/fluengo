CREATE TABLE "placement_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"course" text NOT NULL,
	"bank_version" text NOT NULL,
	"excluded" jsonb NOT NULL,
	"answers" jsonb NOT NULL,
	"pending_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "placement_attempts" ADD CONSTRAINT "placement_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "placement_attempts_user" ON "placement_attempts" USING btree ("user_id","course");